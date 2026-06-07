# 02 · Prompt — text (Python)

> Send a prompt to an agent and stream its reply, chunk by chunk. Python mirror
> of [`typescript/client/02-prompt-text`](../../../typescript/client/02-prompt-text).

## What this shows

- `agent.prompt(text)` and iterating the streamed response with `async for`
- The chunk types: `ResponseChunk` (`.text`) and `StatusChunk` (`.status == "done"`)

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+).
- **A NATS server** (see Configuration).
- **An agent running** — e.g. [`../../agent/01-echo`](../../agent/01-echo).

## Configuration

Environment variables, none required — full list in the
[repo README](../../../README.md#environment-variables). This example reads:

| Variable       | Default                 | Purpose |
| -------------- | ----------------------- | ------- |
| `NATS_CONTEXT` | _(unset)_               | Connect via a named NATS CLI context (wins when set). |
| `NATS_URL`     | `nats://127.0.0.1:4222` | Connect via a raw URL (credentials in userinfo honored). |

## Run

```sh
uv run python client.py                          # prompts "hello"
uv run python client.py "say hi in five words"   # your own prompt
```

Against the echo agent:

```
prompting echo/<you>/main:

echo: say hi in five words
```

## How it works

1. **Connect** (context → URL → localhost) and `Agents(nc=nc)`.
2. **`await agents.discover()`** → take the first agent.
3. **`agent.prompt(text)`** yields typed chunks; write each `ResponseChunk.text`
   and stop when a `StatusChunk` reports `done`.

## Next

- [`../03-prompt-attachment`](../03-prompt-attachment) — send a file with the prompt
- [`../01-discover`](../01-discover) — list agents before prompting
