# 02 · Prompt (text) — send a prompt to an agent and stream its reply.
#
# Picks the first discovered agent, sends your prompt, and writes the response to
# stdout as it streams in. The caller-side counterpart to an agent's on_prompt.
#
# Usage:
#   uv run python client.py                  # prompts "hello"
#   uv run python client.py "your text"      # prompts "your text"
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import os
import sys

import nats
from synadia_ai.agents import Agents, ResponseChunk, StatusChunk, load_context_options, parse_nats_url


def connect_opts() -> dict[str, object]:
    if os.environ.get("NATS_CONTEXT"):
        return load_context_options(os.environ["NATS_CONTEXT"])
    if os.environ.get("NATS_URL"):
        return parse_nats_url(os.environ["NATS_URL"])
    return {"servers": "nats://127.0.0.1:4222"}


async def main() -> None:
    text = sys.argv[1] if len(sys.argv) > 1 else "hello"
    nc = await nats.connect(**connect_opts())
    agents = Agents(nc=nc)
    try:
        found = await agents.discover()
        if not found:
            print("no agents found — start an agent first (e.g. ../../agent/01-echo).", file=sys.stderr)
            sys.exit(2)
        agent = found[0]
        print(f"prompting {agent.agent}/{agent.owner}/{agent.session_name}:\n")
        async for msg in agent.prompt(text):
            if isinstance(msg, ResponseChunk):
                sys.stdout.write(msg.text)
                sys.stdout.flush()
            elif isinstance(msg, StatusChunk):
                if msg.status == "done":
                    sys.stdout.write("\n")
                    sys.stdout.flush()
    finally:
        await agents.close()
        await nc.close()


if __name__ == "__main__":
    asyncio.run(main())
