# 04 · LLM agent (combined) — answers prompts with Ollama OR OpenRouter (Python).
#
# The "best" LLM agent in the ladder, and the reusable base later agents build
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
from types import FrameType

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
    return int(raw) if raw else default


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

    stop = asyncio.Event()

    def _on_signal(_sig: int, _frame: FrameType | None) -> None:
        stop.set()

    signal.signal(signal.SIGINT, _on_signal)
    signal.signal(signal.SIGTERM, _on_signal)
    try:
        await stop.wait()
    finally:
        print("\nshutting down…")
        await service.stop()
        await nc.close()


if __name__ == "__main__":
    asyncio.run(main())
