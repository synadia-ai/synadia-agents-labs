# responder.py — a plain-NATS temperature service on "tools.temperature". NOT
# the agent SDK. This is the MOCK variant: a deterministic lookup table, fully
# offline. The live sibling (../live) answers the same subject from a real
# weather API.
#
# request: {"location": "Berlin"}
# reply:   the temperature as a string, e.g. "19°C"  (or "error: …")
#
# Connection resolution (same as every example in this repo):
#   $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222
# (Plain NATS on the wire — the agent SDK is used only to read your `nats`
# CLI context, e.g. to pick up the creds of a cloud server.)

import asyncio
import json
import os

import nats
from synadia_ai.agents import load_context_options, parse_nats_url

SUBJECT = "tools.temperature"

TABLE = {
    "berlin": 19, "tokyo": 27, "reykjavik": 4, "cairo": 34,
    "oslo": 8, "london": 15, "new york": 22, "sydney": 25,
}


def lookup(location: str) -> str:
    t = TABLE.get(location.strip().lower())
    return f"{t}°C" if t is not None else f"error: unknown location '{location}'"


async def main() -> None:
    if os.environ.get("NATS_CONTEXT"):
        opts = load_context_options(os.environ["NATS_CONTEXT"])
    elif os.environ.get("NATS_URL"):
        opts = parse_nats_url(os.environ["NATS_URL"])
    else:
        opts = {"servers": "nats://127.0.0.1:4222"}
    nc = await nats.connect(**opts, name="temperature-responder")

    async def handler(msg) -> None:
        out = "error: bad request"
        try:
            r = json.loads(msg.data.decode())
            out = lookup(r["location"])
        except Exception:
            pass
        await msg.respond(out.encode())

    await nc.subscribe(SUBJECT, cb=handler)
    print(f"temperature responder (Python, mock) answering '{SUBJECT}' on {nc.connected_url.netloc}", flush=True)
    print("press Ctrl+C to stop", flush=True)
    await asyncio.Event().wait()  # block forever


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
