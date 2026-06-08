# 01 · Tool-calling agent (single tool) — give the LLM ONE tool, backed by NATS.
# Python mirror of typescript/01-single-tool.
#
# The agent holds only an LLM and a NATS connection. When the model needs to
# compute something it calls the `calculate` tool, whose ENTIRE body is a single
# nc.request("tools.calculator", …). A separately-started responder answers that
# subject — and it can be written in ANY language (see ../../responders/). The
# agent never knows or cares where the answer comes from.
#
# Backend + models live in llm.py (copied from agent/04-llm-combined and extended
# with run_with_tool): OPENROUTER_API_KEY set → OpenRouter, else a local,
# tool-capable Ollama (default llama3.1:8b).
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

from llm import Tool, create_llm_client

CALCULATOR_SUBJECT = "tools.calculator"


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


# The one tool. Its whole body is a NATS request; a responder does the work.
def calculator_tool(nc: NatsClient) -> Tool:
    async def run(args: dict[str, object]) -> str:
        reply = await nc.request(CALCULATOR_SUBJECT, json.dumps(args).encode(), timeout=5)
        return reply.data.decode()

    return Tool(
        name="calculate",
        description="Compute a basic arithmetic operation (add, subtract, multiply, divide).",
        parameters={
            "type": "object",
            "properties": {
                "a": {"type": "number", "description": "the first operand"},
                "op": {"type": "string", "enum": ["+", "-", "*", "/"], "description": "the operator"},
                "b": {"type": "number", "description": "the second operand"},
            },
            "required": ["a", "op", "b"],
        },
        run=run,
    )


async def main() -> None:
    llm = create_llm_client()
    nc = await nats.connect(**connect_opts())

    calculator = calculator_tool(nc)

    service = AgentService(
        agent="calculator",
        owner=os.environ.get("NATS_AGENT_OWNER") or os.environ.get("USER") or "anon",
        session_name=os.environ.get("NATS_AGENT_NAME", "main"),
        nc=nc,
        description=f"Tool-calling agent — a 'calculate' tool over NATS, via {llm.label}",
        heartbeat_interval_s=heartbeat_interval(),
    )

    async def handler(envelope: Envelope, stream: PromptStream) -> None:
        async for token in llm.run_with_tool(envelope.prompt, calculator):
            await stream.send(token)

    service.on_prompt(handler)
    await service.start()
    print(f"tool-calling agent listening on {service.subject.prompt}")
    print(f"backend: {llm.label}; tool subject: {CALCULATOR_SUBJECT}")
    print("(start a responder from ../../responders/calculator — any language)")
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
