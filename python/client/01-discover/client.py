# 01 · Discover — list every agent reachable on the NATS system.
#
# The caller-side "hello world": connect, ask the bus "who's there?", and print
# what each agent advertises. A good first sanity check for a new environment.
#
# Connection resolution (identical across every example in this repo):
#   1. $NATS_CONTEXT — a NATS CLI context under ~/.config/nats/context/
#   2. $NATS_URL     — a raw URL (credentials in the userinfo are honored)
#   3. nats://127.0.0.1:4222 — localhost fallback

from __future__ import annotations

import asyncio
import os

import nats
from synadia_ai.agents import Agents, load_context_options, parse_nats_url


def connect_opts() -> dict[str, object]:
    if os.environ.get("NATS_CONTEXT"):
        return load_context_options(os.environ["NATS_CONTEXT"])
    if os.environ.get("NATS_URL"):
        return parse_nats_url(os.environ["NATS_URL"])
    return {"servers": "nats://127.0.0.1:4222"}


async def main() -> None:
    nc = await nats.connect(**connect_opts())
    agents = Agents(nc=nc)
    try:
        found = await agents.discover()
        if not found:
            print("no agents found — is one running? Try ../../agent/01-echo.")
            return
        print(f"found {len(found)} agent(s):\n")
        for a in found:
            ep = a.prompt_endpoint
            print(f"  {a.agent}/{a.owner}/{a.session_name}")
            print(f"    instance_id:      {a.instance_id}")
            print(f"    protocol_version: {a.protocol_version or 'unspecified'}")
            print(f"    version:          {a.version or 'unspecified'}")
            print(f"    description:      {a.description}")
            print(f"    prompt subject:   {ep.subject}")
            mp = ep.max_payload_bytes if ep.max_payload_bytes is not None else "unspecified"
            ao = ep.attachments_ok if ep.attachments_ok is not None else "unspecified"
            print(f"    max_payload:      {mp}")
            print(f"    attachments_ok:   {ao}")
            print()
    finally:
        await agents.close()
        await nc.close()


if __name__ == "__main__":
    asyncio.run(main())
