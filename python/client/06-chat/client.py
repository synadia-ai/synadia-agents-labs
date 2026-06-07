# 06 · Chat — an interactive multi-turn REPL against the first discovered agent.
#
# A thin REPL: ONE NATS connection and ONE Agent, many prompt() calls. Each turn
# is still an independent protocol request — but because one chat = one session =
# one subject (under v0.3 the 5th subject token IS the session), repeated prompts
# to the same agent read as a conversation. Point it at a stateful agent (e.g.
# ../../agent/reference-agent) and it actually remembers earlier turns.
#
# Dependency-light: standard library only. `readline` is imported purely for its
# side effect — arrow-key history and line editing at the prompt.
#
# Commands:  /help · /clear · /quit  (also /q, /exit, or Ctrl-D)
#
# Usage:
#   uv run python client.py
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import os
import readline  # noqa: F401 — imported for the side effect: history/editing on input()
import sys

import nats
from synadia_ai.agents import (
    Agent,
    Agents,
    Query,
    ResponseChunk,
    StatusChunk,
    load_context_options,
    parse_nats_url,
)

HELP = "commands:  /help · /clear · /quit  (also /q, /exit, or Ctrl-D)"


def connect_opts() -> dict[str, object]:
    if os.environ.get("NATS_CONTEXT"):
        return load_context_options(os.environ["NATS_CONTEXT"])
    if os.environ.get("NATS_URL"):
        return parse_nats_url(os.environ["NATS_URL"])
    return {"servers": "nats://127.0.0.1:4222"}


async def run_turn(agent: Agent, text: str) -> None:
    """Send one prompt and stream the reply to stdout. Ctrl-C cancels just this turn."""
    printed = False
    async for msg in agent.prompt(text):
        if isinstance(msg, ResponseChunk):
            sys.stdout.write(msg.text)
            sys.stdout.flush()
            printed = True
        elif isinstance(msg, StatusChunk):
            pass  # informational (leading ack / keep-alive / done)
        elif isinstance(msg, Query):
            # A chat REPL isn't the place for interactive queries — send a safe
            # default so the agent's stream can finish. For real query handling,
            # see ../04-query-reply.
            sys.stdout.write(f"\n[agent asked: {msg.prompt}; replying 'ok']\n")
            sys.stdout.flush()
            await msg.reply("ok")
    if printed:
        sys.stdout.write("\n")
        sys.stdout.flush()


async def main() -> None:
    nc = await nats.connect(**connect_opts())
    agents = Agents(nc=nc)
    try:
        found = await agents.discover()
        if not found:
            print("no agents found — start an agent first (e.g. ../../agent/reference-agent).", file=sys.stderr)
            sys.exit(2)
        agent = found[0]
        print(f"chatting with {agent.agent}/{agent.owner}/{agent.session_name}")
        print(HELP + "\n")

        turns = 0
        while True:
            try:
                raw = await asyncio.to_thread(input, "❯ ")
            except (EOFError, KeyboardInterrupt):
                print()
                break

            line = raw.strip()
            if not line:
                continue
            if line.startswith("/"):
                cmd = line.lstrip("/").lower()
                if cmd in ("quit", "q", "exit"):
                    break
                if cmd == "clear":
                    sys.stdout.write("\033[2J\033[H")  # ANSI clear; harmless if unsupported
                    sys.stdout.flush()
                    continue
                print(HELP)  # /help and any unknown command
                continue

            try:
                await run_turn(agent, line)
            except (asyncio.CancelledError, KeyboardInterrupt):
                print("\n[turn cancelled]")  # Ctrl-C mid-stream — stay in the REPL
                continue
            turns += 1

        print(f"chat ended — {turns} turn(s).")
    finally:
        await agents.close()
        await nc.close()


if __name__ == "__main__":
    asyncio.run(main())
