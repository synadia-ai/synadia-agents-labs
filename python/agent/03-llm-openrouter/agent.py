# 03 · LLM agent (OpenRouter) — forward each prompt to OpenRouter, stream the reply.
#
# Same shape as 02-llm-ollama, but the backend is the hosted, OpenAI-compatible
# OpenRouter API instead of a local Ollama. Requires an API key; no GPU needed.
# Python mirror of typescript/agent/03-llm-openrouter.
#
# Prerequisites: an OpenRouter API key (https://openrouter.ai/keys):
#   export OPENROUTER_API_KEY=sk-or-...
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import json
import os
import signal
import sys
from collections.abc import AsyncGenerator

import httpx
import nats
from synadia_ai.agents import Envelope, load_context_options, parse_nats_url
from synadia_ai.agent_service import AgentService, PromptStream

API_KEY = os.environ.get("OPENROUTER_API_KEY")
MODEL = os.environ.get("OPENROUTER_MODEL", "openai/gpt-4o-mini")
ENDPOINT = "https://openrouter.ai/api/v1/chat/completions"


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


async def openrouter_tokens(prompt: str) -> AsyncGenerator[str, None]:
    # OpenAI SSE: `data: {json}` lines (+ keep-alive comments), then `data: [DONE]`.
    headers = {"Authorization": f"Bearer {API_KEY}", "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=None) as client:
        async with client.stream(
            "POST", ENDPOINT, headers=headers,
            json={"model": MODEL, "messages": [{"role": "user", "content": prompt}], "stream": True},
        ) as resp:
            resp.raise_for_status()
            async for raw in resp.aiter_lines():
                line = raw.strip()
                if not line.startswith("data:"):
                    continue
                data = line[len("data:"):].strip()
                if data in ("", "[DONE]"):
                    continue
                try:
                    token = json.loads(data)["choices"][0]["delta"].get("content")
                except (json.JSONDecodeError, KeyError, IndexError):
                    continue
                if token:
                    yield token


async def main() -> None:
    if not API_KEY:
        print("OPENROUTER_API_KEY is not set — get one at https://openrouter.ai/keys", file=sys.stderr)
        sys.exit(1)

    nc = await nats.connect(**connect_opts())

    service = AgentService(
        agent="openrouter",
        owner=os.environ.get("NATS_AGENT_OWNER") or os.environ.get("USER") or "anon",
        session_name=os.environ.get("NATS_AGENT_NAME", "main"),
        nc=nc,
        description=f"LLM agent — answers prompts with OpenRouter '{MODEL}'",
        heartbeat_interval_s=heartbeat_interval(),
    )

    async def handler(envelope: Envelope, stream: PromptStream) -> None:
        async for token in openrouter_tokens(envelope.prompt):
            await stream.send(token)

    service.on_prompt(handler)
    await service.start()
    print(f"openrouter agent listening on {service.subject.prompt}")
    print(f"prompting model '{MODEL}' via OpenRouter")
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
