# 04 · Query / reply (TypeScript)

> Answer an agent's clarifying questions mid-stream. Some agents pause their
> response to ask something; this caller replies, and the agent continues.

## What this shows

- Handling the `query` chunk type during a streamed response
- Replying with `query.reply(answer)` (here, read from the terminal)

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **A query-capable agent.** A plain echo/LLM agent that never asks won't
  trigger the interactive path — the prompt just streams to completion. (The
  tool-calling project will include an agent that asks.)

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
npm start -- "plan the migration"
```

When the agent asks, type your answer at the `>` prompt and press Enter.

## How it works

1. **Connect**, `discover()`, take the first agent.
2. **`agent.prompt(text)`** → iterate chunks. On a `query` chunk, prompt the
   user with readline and `await query.reply(answer)`; the agent resumes.

## Next

- [`../05-liveness`](../05-liveness) — watch agent heartbeats
- [`../03-prompt-attachment`](../03-prompt-attachment) — send a file
