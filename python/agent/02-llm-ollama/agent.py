# 02 · LLM agent (Ollama) — forward each prompt to a local Ollama, stream the reply.
#
# Step 2 of the ladder: take 01-echo and swap the one-line `echo:` reply for a
# real LLM round-trip. The agent shape is identical — only the handler body
# changes. Python mirror of typescript/agent/02-llm-ollama.
#
# Prerequisites: a local Ollama (https://ollama.com) with a model pulled:
#   ollama pull llama3.2
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import json
import os
import signal
from collections.abc import AsyncGenerator

import httpx
import nats
from synadia_ai.agents import Envelope, load_context_options, parse_nats_url
from synadia_ai.agent_service import AgentService, PromptStream

OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434")
MODEL = os.environ.get("OLLAMA_MODEL", "llama3.2")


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


async def ollama_tokens(prompt: str) -> AsyncGenerator[str, None]:
    # Ollama's /api/generate returns newline-delimited JSON — one object per line,
    # each carrying the next `response` fragment. httpx.aiter_lines() hands us
    # those lines as they arrive, so tokens flow out as the model produces them.
    async with httpx.AsyncClient(timeout=None) as client:
        async with client.stream(
            "POST",
            f"{OLLAMA_URL}/api/generate",
            json={"model": MODEL, "prompt": prompt, "stream": True},
        ) as resp:
            resp.raise_for_status()
            async for line in resp.aiter_lines():
                if not line.strip():
                    continue
                # A rare malformed line shouldn't crash the stream — skip it.
                try:
                    token = json.loads(line).get("response", "")
                except json.JSONDecodeError:
                    continue
                if token:
                    yield token


async def main() -> None:
    nc = await nats.connect(**connect_opts())

    service = AgentService(
        agent="ollama",
        owner=os.environ.get("NATS_AGENT_OWNER") or os.environ.get("USER") or "anon",
        session_name=os.environ.get("NATS_AGENT_NAME", "main"),
        nc=nc,
        description=f"LLM agent — answers prompts with the local Ollama '{MODEL}' model",
        heartbeat_interval_s=heartbeat_interval(),
    )

    # Same handler shape as the echo agent: instead of one reply, we send each
    # token as Ollama emits it.
    async def handler(envelope: Envelope, stream: PromptStream) -> None:
        async for token in ollama_tokens(envelope.prompt):
            await stream.send(token)

    service.on_prompt(handler)
    await service.start()
    print(f"ollama agent listening on {service.subject.prompt}")
    print(f"prompting model '{MODEL}' at {OLLAMA_URL}")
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
