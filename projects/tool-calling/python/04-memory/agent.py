# 04 · Memory agent — give the LLM a PERSISTENT memory backed by JetStream KV.
# Python mirror of typescript/04-memory.
#
# The headline NATS-native example. The agent is STATELESS — each prompt is an
# independent turn with no built-in conversation history — yet it remembers facts
# across prompts and even across restarts, because its memory lives in a NATS
# JetStream KV bucket reached through three tools whose bodies are single
# nc.request calls. No database to run, no state in the agent: the KV bucket IS
# the memory, shared by every agent instance.
#
# Tools → subjects (answered by ../../responders/memory, which needs `nats-server -js`):
#   remember(key, value) → tools.memory.set
#   recall(key)          → tools.memory.get
#   list_memories()      → tools.memory.list
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import json
import os
import signal

import nats
from nats.aio.client import Client as NatsClient
from synadia_ai.agents import Envelope, load_context_options, parse_nats_url
from synadia_ai.agent_service import AgentService, PromptStream

from llm_multitool import Tool, create_llm_client


def connect_opts() -> dict[str, object]:
    if os.environ.get("NATS_CONTEXT"):
        return load_context_options(os.environ["NATS_CONTEXT"])
    if os.environ.get("NATS_URL"):
        return parse_nats_url(os.environ["NATS_URL"])
    return {"servers": "nats://127.0.0.1:4222"}


def heartbeat_interval(default: int = 30) -> int:
    raw = os.environ.get("NATS_AGENT_HEARTBEAT_INTERVAL")
    value = int(raw) if raw else default
    # The SDK requires a positive interval; treat 0 (like unset) as the default.
    return value if value > 0 else default


def remember_tool(nc: NatsClient) -> Tool:
    async def run(args: dict[str, object]) -> str:
        return (await nc.request("tools.memory.set", json.dumps(args).encode(), timeout=5)).data.decode()

    return Tool(
        name="remember",
        description=(
            "Save a fact to long-term memory under a short key. Use a stable snake_case "
            "key, e.g. remember('favorite_color', 'blue')."
        ),
        parameters={
            "type": "object",
            "properties": {
                "key": {"type": "string", "description": "a short snake_case key naming the fact"},
                "value": {"type": "string", "description": "the value to store"},
            },
            "required": ["key", "value"],
        },
        run=run,
    )


def recall_tool(nc: NatsClient) -> Tool:
    async def run(args: dict[str, object]) -> str:
        return (await nc.request("tools.memory.get", json.dumps(args).encode(), timeout=5)).data.decode()

    return Tool(
        name="recall",
        description="Look up a previously-remembered fact by its key, e.g. recall('favorite_color').",
        parameters={
            "type": "object",
            "properties": {"key": {"type": "string", "description": "the key the fact was stored under"}},
            "required": ["key"],
        },
        run=run,
    )


def list_memories_tool(nc: NatsClient) -> Tool:
    async def run(_args: dict[str, object]) -> str:
        return (await nc.request("tools.memory.list", b"", timeout=5)).data.decode()

    return Tool(
        name="list_memories",
        description=(
            "List every fact currently stored in your persistent memory (all keys and "
            "values). You DO have long-term memory — whenever the user asks what you "
            "know, remember, or have stored about them, call this instead of assuming "
            "the conversation just started."
        ),
        parameters={"type": "object", "properties": {}},
        run=run,
    )


async def main() -> None:
    llm = create_llm_client()
    nc = await nats.connect(**connect_opts())

    tools = [remember_tool(nc), recall_tool(nc), list_memories_tool(nc)]

    service = AgentService(
        agent="memory",
        owner=os.environ.get("NATS_AGENT_OWNER") or os.environ.get("USER") or "anon",
        session_name=os.environ.get("NATS_AGENT_NAME", "main"),
        nc=nc,
        description=f"Agent with persistent JetStream KV memory, via {llm.label}",
        heartbeat_interval_s=heartbeat_interval(),
    )

    async def handler(envelope: Envelope, stream: PromptStream) -> None:
        async for token in llm.run_with_tools(envelope.prompt, tools):
            await stream.send(token)

    service.on_prompt(handler)
    await service.start()
    print(f"memory agent listening on {service.subject.prompt}")
    print(f"backend: {llm.label}; tools: remember, recall, list_memories")
    print("(start ../../responders/memory, and run the server with: nats-server -js)")
    print("press Ctrl+C to stop")

    # add_signal_handler is the asyncio-safe way to wake `await stop.wait()`;
    # signal.signal + Event.set() does NOT reliably notify the running loop.
    loop = asyncio.get_running_loop()
    stop = asyncio.Event()
    for _sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(_sig, stop.set)
    try:
        await stop.wait()
    finally:
        print("\nshutting down…")
        await service.stop()
        await nc.close()


if __name__ == "__main__":
    asyncio.run(main())
