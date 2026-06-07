# 03 · Prompt — attachment (TypeScript)

> Send a file alongside your prompt — and see the SDK guard you *locally*
> before any bytes hit the wire.

## What this shows

- `agent.prompt(text, { attachments: [path] })`
- Local pre-flight validation (no NATS traffic on failure):
  - `AttachmentsNotSupportedError` — the agent set `attachments_ok: false`
  - `PayloadTooLargeError` — prompt + attachment exceed the agent's `max_payload`
- Reading any attachments the agent sends back

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **An agent running** — [`../../agent/01-echo`](../../agent/01-echo) accepts
  attachments (it just echoes the prompt text).

## Configuration

Environment variables, none required — full list in the
[repo README](../../../README.md#environment-variables). This example reads:

| Variable       | Default                 | Purpose |
| -------------- | ----------------------- | ------- |
| `NATS_CONTEXT` | _(unset)_               | Connect via a named NATS CLI context (wins when set). |
| `NATS_URL`     | `nats://127.0.0.1:4222` | Connect via a raw URL (credentials in userinfo honored). |

## Run

```sh
npm install
npm start -- ./path/to/any/file.jpg
```

You'll see the chosen agent's limits, then the streamed reply. Try a file larger
than the agent's `max_payload` to trigger `PayloadTooLargeError` *before* any
network traffic.

## How it works

1. **Connect** and `discover()`; print the agent's `max_payload` /
   `attachments_ok`.
2. **`prompt(text, { attachments })`** — the SDK base64-encodes the file and
   validates size/support locally first.
3. **Stream** the typed chunks; handle `response`, `status`, and `query`.

## Next

- [`../04-query-reply`](../04-query-reply) — answer an agent's mid-stream questions
- [`../02-prompt-text`](../02-prompt-text) — the plain-text version
