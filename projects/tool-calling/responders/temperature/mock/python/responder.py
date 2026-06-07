# responder.py — a plain-NATS temperature service on "tools.temperature". NOT
# the agent SDK. This is the MOCK variant: a deterministic lookup table, fully
# offline. The live sibling (../live) answers the same subject from a real
# weather API.
#
# request: {"location": "Berlin"}
# reply:   the temperature as a string, e.g. "19°C"  (or "error: …")
#
# Connection: $NATS_URL (default nats://127.0.0.1:4222).

import asyncio
import json
import os

import nats

SUBJECT = "tools.temperature"

TABLE = {
    "berlin": 19, "tokyo": 27, "reykjavik": 4, "cairo": 34,
    "oslo": 8, "london": 15, "new york": 22, "sydney": 25,
}


def lookup(location: str) -> str:
    t = TABLE.get(location.strip().lower())
    return f"{t}°C" if t is not None else f"error: unknown location '{location}'"


async def main() -> None:
    url = os.environ.get("NATS_URL", "nats://127.0.0.1:4222")
    nc = await nats.connect(url, name="temperature-responder")

    async def handler(msg) -> None:
        out = "error: bad request"
        try:
            r = json.loads(msg.data.decode())
            out = lookup(r["location"])
        except Exception:
            pass
        await msg.respond(out.encode())

    await nc.subscribe(SUBJECT, cb=handler)
    print(f"temperature responder (Python, mock) answering '{SUBJECT}' on {url}", flush=True)
    print("press Ctrl+C to stop", flush=True)
    await asyncio.Event().wait()  # block forever


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
