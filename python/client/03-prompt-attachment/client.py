# 03 · Prompt (attachment) — send a file alongside a prompt, with local guards.
#
# Before any NATS traffic, the SDK validates locally:
#   - if the agent declared attachments_ok: false  → AttachmentsNotSupportedError
#   - if prompt + attachment exceed max_payload     → PayloadTooLargeError
# Otherwise the prompt is sent with the attachment base64'd; the response arrives
# as typed chunks.
#
# Usage (start an agent first, e.g. ../../agent/01-echo):
#   uv run python client.py ./some-file.jpg
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import os
import sys
from pathlib import Path

import nats
from synadia_ai.agents import (
    Agents,
    Attachment,
    AttachmentsNotSupportedError,
    NatsAgentError,
    PayloadTooLargeError,
    Query,
    ResponseChunk,
    StatusChunk,
    load_context_options,
    parse_nats_url,
)


def connect_opts() -> dict[str, object]:
    if os.environ.get("NATS_CONTEXT"):
        return load_context_options(os.environ["NATS_CONTEXT"])
    if os.environ.get("NATS_URL"):
        return parse_nats_url(os.environ["NATS_URL"])
    return {"servers": "nats://127.0.0.1:4222"}


async def main() -> None:
    if len(sys.argv) < 2:
        print("usage: uv run python client.py <path-to-file>", file=sys.stderr)
        sys.exit(1)
    path = Path(sys.argv[1])
    if not path.is_file():
        print(f"no such file: {path}", file=sys.stderr)
        sys.exit(1)

    nc = await nats.connect(**connect_opts())
    agents = Agents(nc=nc)
    try:
        found = await agents.discover()
        if not found:
            print("no agents reachable — start an agent first (e.g. ../../agent/01-echo)", file=sys.stderr)
            sys.exit(2)
        chosen = found[0]
        ep = chosen.prompt_endpoint
        mp = ep.max_payload_bytes if ep.max_payload_bytes is not None else "unspecified"
        ao = ep.attachments_ok if ep.attachments_ok is not None else "unspecified"
        print(f"prompting {chosen.agent}/{chosen.owner}/{chosen.session_name} (max_payload={mp}, attachments_ok={ao})")

        attachment = Attachment.from_path(path)
        try:
            async for msg in chosen.prompt("describe this file", attachments=[attachment]):
                if isinstance(msg, ResponseChunk):
                    sys.stdout.write(msg.text)
                    sys.stdout.flush()
                    if msg.attachments:
                        names = ", ".join(a.filename for a in msg.attachments)
                        print(f"\n  [agent returned {len(msg.attachments)} attachment(s): {names}]")
                elif isinstance(msg, StatusChunk):
                    if msg.status == "done":
                        print("\n[done]")
                elif isinstance(msg, Query):
                    print(f"\n[agent asks: {msg.prompt}]")
                    await msg.reply("ok")
        except AttachmentsNotSupportedError:
            print("\nthis agent does not accept attachments (attachments_ok=false)", file=sys.stderr)
            sys.exit(3)
        except PayloadTooLargeError as err:
            print(f"\npayload is too large: {err.actual} bytes > agent's {err.limit} byte limit", file=sys.stderr)
            sys.exit(4)
    except NatsAgentError as err:
        print(f"demo failed: {type(err).__name__}: {err}", file=sys.stderr)
        sys.exit(99)
    finally:
        await agents.close()
        await nc.close()


if __name__ == "__main__":
    asyncio.run(main())
