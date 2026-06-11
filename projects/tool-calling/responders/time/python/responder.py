# responder.py — a plain-NATS time service on "tools.time". NOT the agent SDK.
# The simplest tool backend: no arguments in, the current UTC time out —
# something an LLM genuinely cannot know on its own.
#
# request: (ignored)
# reply:   current UTC time, ISO-8601, e.g. "2026-06-07T19:30:00+00:00"
#
# Connection resolution (same as every example in this repo):
#   $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222
# (Plain NATS on the wire — the agent SDK is used only to read your `nats`
# CLI context, e.g. to pick up the creds of a cloud server.)

import asyncio
import os
from datetime import datetime, timezone

import nats
from synadia_ai.agents import load_context_options, parse_nats_url


async def main() -> None:
    if os.environ.get("NATS_CONTEXT"):
        opts = load_context_options(os.environ["NATS_CONTEXT"])
    elif os.environ.get("NATS_URL"):
        opts = parse_nats_url(os.environ["NATS_URL"])
    else:
        opts = {"servers": "nats://127.0.0.1:4222"}
    nc = await nats.connect(**opts, name="time-responder")

    async def handler(msg) -> None:
        await msg.respond(datetime.now(timezone.utc).isoformat().encode())

    await nc.subscribe("tools.time", cb=handler)
    print("time responder (Python) answering 'tools.time' on " + nc.connected_url.netloc, flush=True)
    print("press Ctrl+C to stop", flush=True)
    await asyncio.Event().wait()  # block forever


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
