# 04 · Query / reply — answer an agent's mid-stream questions.
#
# Some agents pause mid-response to ask a clarifying question. This caller listens
# for those Query events and answers them interactively, then the agent continues.
# Run a query-capable agent — a plain echo/LLM agent that never asks won't trigger
# the interactive path (the prompt just streams).
#
# Usage:
#   uv run python client.py "plan the migration"
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import os
import sys

import nats
from synadia_ai.agents import (
    Agents,
    Query,
    ResponseChunk,
    StatusChunk,
    load_context_options,
    parse_nats_url,
)


def connect_opts() -> dict[str, object]:
    if os.environ.get("NATS_CONTEXT"):
        return load_context_options(os.environ["NATS_CONTEXT"])
    if os.environ.get("NATS_URL"):
        return parse_nats_url(os.environ["NATS_URL"])
    return {"servers": "nats://127.0.0.1:4222"}


async def _ask(prompt: str) -> str:
    # Read one line from stdin without blocking the event loop.
    return await asyncio.to_thread(input, f"{prompt} ")


async def _handle_query(q: Query) -> None:
    sys.stdout.write(f"\n[agent asks: {q.prompt}]\n")
    sys.stdout.flush()
    answer = await _ask(">")
    await q.reply(answer)


async def main() -> None:
    text = sys.argv[1] if len(sys.argv) > 1 else "plan the migration"
    nc = await nats.connect(**connect_opts())
    agents = Agents(nc=nc)
    try:
        found = await agents.discover()
        if not found:
            print("no agents found.", file=sys.stderr)
            sys.exit(2)
        agent = found[0]
        async for msg in agent.prompt(text):
            if isinstance(msg, ResponseChunk):
                sys.stdout.write(msg.text)
                sys.stdout.flush()
            elif isinstance(msg, Query):
                await _handle_query(msg)
            elif isinstance(msg, StatusChunk):
                if msg.status == "done":
                    sys.stdout.write("\n[done]\n")
                    sys.stdout.flush()
    finally:
        await agents.close()
        await nc.close()


if __name__ == "__main__":
    asyncio.run(main())
