# 05 · Liveness — watch every reachable agent's heartbeats in real time.
#
# Agents publish heartbeats on agents.hb.*.*.*. This caller subscribes, prints
# each heartbeat as it arrives, and every 5s prints a snapshot of who's online.
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import contextlib
import os
import signal
from collections.abc import Callable

import nats
from synadia_ai.agents import Agents, HeartbeatPayload, load_context_options, parse_nats_url


def connect_opts() -> dict[str, object]:
    if os.environ.get("NATS_CONTEXT"):
        return load_context_options(os.environ["NATS_CONTEXT"])
    if os.environ.get("NATS_URL"):
        return parse_nats_url(os.environ["NATS_URL"])
    return {"servers": "nats://127.0.0.1:4222"}


def _make_listener(identity: str) -> Callable[[HeartbeatPayload], None]:
    def _listener(payload: HeartbeatPayload) -> None:
        print(f"[{payload.ts}] {identity}: interval={payload.interval_s}s")

    return _listener


async def main() -> None:
    nc = await nats.connect(**connect_opts())
    agents = Agents(nc=nc)
    # add_signal_handler is the asyncio-safe way to wake the stop wait;
    # signal.signal + Event.set() does NOT reliably notify the running loop.
    loop = asyncio.get_running_loop()
    stop = asyncio.Event()
    for _sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(_sig, stop.set)

    # Heartbeat wildcard subscription BEFORE discover().
    await agents.start_tracking()
    unsubscribers: list[Callable[[], None]] = []
    try:
        found = await agents.discover()
        print(f"tracking {len(found)} agent(s). Press Ctrl+C to stop.\n")
        for a in found:
            identity = f"{a.agent}/{a.owner}/{a.session_name}"
            unsubscribers.append(agents.on_heartbeat(a.instance_id, _make_listener(identity)))

        while not stop.is_set():
            with contextlib.suppress(TimeoutError):
                await asyncio.wait_for(stop.wait(), timeout=5.0)
            print("\n--- liveness snapshot ---")
            for a in found:
                liveness = agents.liveness(a.instance_id)
                identity = f"{a.agent}/{a.owner}/{a.session_name}"
                if liveness is None:
                    print(f"  {identity}: no heartbeat yet")
                else:
                    print(f"  {identity}: last_seen={liveness.last_seen.isoformat()}, online={liveness.is_online}")
            print("-------------------------\n")
    finally:
        for unsub in unsubscribers:
            with contextlib.suppress(Exception):
                unsub()
        await agents.close()
        await nc.close()


if __name__ == "__main__":
    asyncio.run(main())
