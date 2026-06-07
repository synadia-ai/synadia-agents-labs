# 03 · Prompt — attachment (Python)

> Send a file alongside your prompt — and see the SDK guard you *locally* before
> any bytes hit the wire. Python mirror of
> [`typescript/client/03-prompt-attachment`](../../../typescript/client/03-prompt-attachment).

## What this shows

- `agent.prompt(text, attachments=[Attachment.from_path(p)])`
- Local pre-flight validation (no NATS traffic on failure):
  `AttachmentsNotSupportedError`, `PayloadTooLargeError`
- Reading any attachments the agent sends back

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+).
- **A NATS server** (see Configuration).
- **An agent running** — [`../../agent/01-echo`](../../agent/01-echo) accepts attachments.

## Configuration

Environment variables, none required — full list in the
[repo README](../../../README.md#environment-variables): `NATS_CONTEXT`, `NATS_URL`.

## Run

```sh
uv run python client.py ./path/to/any/file.jpg
```

You'll see the chosen agent's limits, then the streamed reply. Try a file larger
than the agent's `max_payload` to trigger `PayloadTooLargeError` *before* any
network traffic.

## How it works

1. **Connect** and `discover()`; print the agent's `max_payload` / `attachments_ok`.
2. **`Attachment.from_path(...)`** + `prompt(text, attachments=[...])` — the SDK
   base64-encodes the file and validates size/support locally first.
3. **Stream** the typed chunks; handle `ResponseChunk`, `StatusChunk`, `Query`.

## Next

- [`../04-query-reply`](../04-query-reply) — answer an agent's mid-stream questions
- [`../02-prompt-text`](../02-prompt-text) — the plain-text version
