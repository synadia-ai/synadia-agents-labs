# reference-agent — a fuller spec echo with per-session conversation memory.
#
# Python's canonical reference agent (ported from the SDK's _reference_agent.py).
# Unlike 01-echo (minimal), this is a STATEFUL AgentService handler: it echoes
# each prompt, remembers recent turns, and notes any attachments. A handy, fully
# spec-compliant target for the client examples.
#
# Heartbeats default to a snappy 5s (vs the 30s production default) so the
# liveness demo (../../client/05-liveness) is lively immediately.
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import os
import signal
from collections import deque

import nats
from synadia_ai.agents import Envelope, load_context_options, parse_nats_url
from synadia_ai.agent_service import AgentService, PromptStream

HISTORY_CAP = 20  # per-session turn cap — in-process, dies with the agent


def connect_opts() -> dict[str, object]:
    if os.environ.get("NATS_CONTEXT"):
        return load_context_options(os.environ["NATS_CONTEXT"])
    if os.environ.get("NATS_URL"):
        return parse_nats_url(os.environ["NATS_URL"])
    return {"servers": "nats://127.0.0.1:4222"}


def heartbeat_interval(default: int = 5) -> int:
    raw = os.environ.get("NATS_AGENT_HEARTBEAT_INTERVAL")
    value = int(raw) if raw else default
    # The SDK requires a positive interval; treat 0 (like unset) as the default.
    return value if value > 0 else default


async def main() -> None:
    nc = await nats.connect(**connect_opts())
    history: deque[str] = deque(maxlen=HISTORY_CAP)

    service = AgentService(
        agent="reference",
        owner=os.environ.get("NATS_AGENT_OWNER") or os.environ.get("USER") or "anon",
        session_name=os.environ.get("NATS_AGENT_NAME", "main"),
        nc=nc,
        description="Reference agent — echoes prompts and remembers recent turns",
        heartbeat_interval_s=heartbeat_interval(),
    )

    async def handler(envelope: Envelope, stream: PromptStream) -> None:
        prior = list(history)
        history.append(envelope.prompt)
        echoed = f"echo: {envelope.prompt}"
        if prior:
            recap = "; ".join(f'"{t}"' for t in prior)
            echoed += f" (turn {len(history)}; you previously said: {recap})"
        if envelope.attachments:
            names = ", ".join(a.filename for a in envelope.attachments)
            echoed += f" [received {len(envelope.attachments)} attachment(s): {names}]"
        await stream.send(echoed)

    service.on_prompt(handler)
    await service.start()
    print(f"reference agent listening on {service.subject.prompt}")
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
