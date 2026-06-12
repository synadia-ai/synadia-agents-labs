# 04 · LLM agent (combined) — answers prompts with Ollama OR OpenRouter (Python).
#
# The "best" of the LLM agent examples, and the reusable base later agents build
# on. It defers all model access to llm.py, which auto-selects a backend from the
# environment. Python mirror of typescript/agent/04-llm-combined.
#
#   OPENROUTER_API_KEY set  → OpenRouter (OPENROUTER_MODEL)
#   otherwise               → local Ollama (OLLAMA_MODEL, OLLAMA_URL)
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import os
import signal

import nats
from synadia_ai.agents import Envelope, load_context_options, parse_nats_url
from synadia_ai.agent_service import AgentService, PromptStream

from llm import create_llm_client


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


async def main() -> None:
    llm = create_llm_client()
    nc = await nats.connect(**connect_opts())

    service = AgentService(
        agent="llm",
        owner=os.environ.get("NATS_AGENT_OWNER") or os.environ.get("USER") or "anon",
        session_name=os.environ.get("NATS_AGENT_NAME", "main"),
        nc=nc,
        description=f"LLM agent — answers prompts via {llm.label}",
        heartbeat_interval_s=heartbeat_interval(),
    )

    async def handler(envelope: Envelope, stream: PromptStream) -> None:
        async for token in llm.chat_stream([{"role": "user", "content": envelope.prompt}]):
            await stream.send(token)

    service.on_prompt(handler)
    await service.start()
    print(f"llm agent listening on {service.subject.prompt}")
    print(f"backend: {llm.label}")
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
