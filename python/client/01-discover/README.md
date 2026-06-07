# 01 · Discover (Python)

> List every agent reachable on the NATS system and print what each one
> advertises. The caller-side "hello world". Python mirror of
> [`typescript/client/01-discover`](../../../typescript/client/01-discover).

## What this shows

- Constructing the caller API: `Agents(nc=nc)` from `synadia_ai.agents`
- `await agents.discover()` — asking the bus which agents are present
- Reading an agent's advertised metadata (subjects, protocol version, limits)

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (and Python 3.11+ — uv will fetch one if needed).
- **A NATS server** (see Configuration).
- **At least one agent running**, or discovery finds nothing — the easiest is
  [`../../agent/01-echo`](../../agent/01-echo), or the TypeScript
  [`typescript/agent/01-echo`](../../../typescript/agent/01-echo).

## Configuration

Environment variables, none required — full list in the
[repo README](../../../README.md#environment-variables). This example reads:

| Variable       | Default                 | Purpose |
| -------------- | ----------------------- | ------- |
| `NATS_CONTEXT` | _(unset)_               | Connect via a named NATS CLI context (wins when set). |
| `NATS_URL`     | `nats://127.0.0.1:4222` | Connect via a raw URL (credentials in userinfo honored). |

## Run

```sh
uv run python client.py
# against a synadia-cloud context:
NATS_CONTEXT=synadia-cloud uv run python client.py
```

`uv` creates the virtualenv and installs `synadia-ai-agents` on first run.

## How it works

1. **Connect** to NATS (context → URL → localhost), then `Agents(nc=nc)`.
2. **`await agents.discover()`** returns one entry per reachable agent; we print
   the metadata each advertises — including the `prompt subject` you'd send to.
3. **Clean up** — `agents.close()` then `nc.close()`.

## Next

- [`../02-prompt-text`](../02-prompt-text) — actually prompt an agent and stream the reply
