# 04 · Query / reply (Python)

> Answer an agent's clarifying questions mid-stream. Python mirror of
> [`typescript/client/04-query-reply`](../../../typescript/client/04-query-reply).

## What this shows

- Handling the `Query` chunk during a streamed response
- Replying with `await query.reply(answer)` (here, read from the terminal)

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+).
- **A NATS server** (see Configuration).
- **A query-capable agent.** A plain echo/LLM agent that never asks won't trigger
  the interactive path — the prompt just streams. (The tool-calling project
  includes an agent that asks.)

## Configuration

Environment variables, none required — full list in the
[repo README](../../../README.md#environment-variables): `NATS_CONTEXT`, `NATS_URL`.

## Run

```sh
uv run python client.py "plan the migration"
```

When the agent asks, type your answer at the `>` prompt and press Enter.

## How it works

1. **Connect**, `discover()`, take the first agent.
2. **`agent.prompt(text)`** → iterate chunks. On a `Query`, prompt the user (via
   `asyncio.to_thread(input, …)`) and `await query.reply(answer)`; the agent resumes.

## Next

- [`../05-liveness`](../05-liveness) — watch agent heartbeats
- [`../03-prompt-attachment`](../03-prompt-attachment) — send a file
