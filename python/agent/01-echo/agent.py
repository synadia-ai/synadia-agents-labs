# 01 · Echo agent — the smallest Synadia Agent Protocol agent (Python).
#
# It replies to every prompt with `echo: <prompt text>`. No LLM, no state — just
# enough to show the shape of an agent built on AgentService: connect to NATS,
# construct the service, handle prompts, start, shut down. Python mirror of
# typescript/agent/01-echo.
#
# Identity → subject agents.prompt.echo.<owner>.<session_name>. Owner and the
# session name are overridable (NATS_AGENT_OWNER / NATS_AGENT_NAME) so several
# people can run this against one server without colliding.
#
# Connection resolution (identical across every example in this repo):
#   1. $NATS_CONTEXT  2. $NATS_URL  3. nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import os
import signal

import nats
from synadia_ai.agents import Envelope, load_context_options, parse_nats_url
from synadia_ai.agent_service import AgentService, PromptStream


def connect_opts() -> dict[str, object]:
    if os.environ.get("NATS_CONTEXT"):
        return load_context_options(os.environ["NATS_CONTEXT"])
    if os.environ.get("NATS_URL"):
        return parse_nats_url(os.environ["NATS_URL"])
    return {"servers": "nats://127.0.0.1:4222"}


def heartbeat_interval(default: int = 30) -> int:
    raw = os.environ.get("NATS_AGENT_HEARTBEAT_INTERVAL")
    value = int(raw) if raw else default
    # The SDK requires a positive interval; treat 0 (like unset) as the default.
    return value if value > 0 else default


async def main() -> None:
    nc = await nats.connect(**connect_opts())

    service = AgentService(
        agent="echo",
        owner=os.environ.get("NATS_AGENT_OWNER") or os.environ.get("USER") or "anon",
        session_name=os.environ.get("NATS_AGENT_NAME", "main"),
        nc=nc,
        description="Echo agent — replies with the prompt prefixed by 'echo: '",
        heartbeat_interval_s=heartbeat_interval(),
    )

    # The whole agent. Every incoming prompt runs this handler; whatever we
    # stream.send(...) is the reply. Here we send one chunk; an LLM agent would
    # send many, token by token. The log line makes incoming traffic visible —
    # handy when several people share one server.
    async def handler(envelope: Envelope, stream: PromptStream) -> None:
        print(f"prompt: {envelope.prompt}", flush=True)
        await stream.send(f"echo: {envelope.prompt}")

    service.on_prompt(handler)
    await service.start()
    print(f"echo agent listening on {service.subject.prompt}")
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
