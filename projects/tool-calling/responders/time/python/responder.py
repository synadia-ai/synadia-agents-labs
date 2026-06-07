# responder.py — a plain-NATS time service on "tools.time". NOT the agent SDK.
# The simplest tool backend: no arguments in, the current UTC time out —
# something an LLM genuinely cannot know on its own.
#
# request: (ignored)
# reply:   current UTC time, ISO-8601, e.g. "2026-06-07T19:30:00+00:00"
#
# Connection: $NATS_URL (default nats://127.0.0.1:4222).

import asyncio
import os
from datetime import datetime, timezone

import nats


async def main() -> None:
    url = os.environ.get("NATS_URL", "nats://127.0.0.1:4222")
    nc = await nats.connect(url, name="time-responder")

    async def handler(msg) -> None:
        await msg.respond(datetime.now(timezone.utc).isoformat().encode())

    await nc.subscribe("tools.time", cb=handler)
    print("time responder (Python) answering 'tools.time' on " + url, flush=True)
    print("press Ctrl+C to stop", flush=True)
    await asyncio.Event().wait()  # block forever


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
