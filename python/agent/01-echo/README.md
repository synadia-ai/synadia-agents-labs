# 01 · Echo agent (Python)

> The smallest possible agent: it replies to every prompt with
> `echo: <your text>`. Python mirror of
> [`typescript/agent/01-echo`](../../../typescript/agent/01-echo).

## What this shows

- Standing up an agent with `AgentService` from `synadia_ai.agent_service`
- The prompt handler — `on_prompt(handler)` / `handler(envelope, stream)` — and `stream.send(...)`
- Connecting to NATS three ways (context / URL / localhost fallback)

> Python note: the 5th subject token is the **`session_name`** (not `name`). The
> `NATS_AGENT_NAME` env var maps to it, so the env scheme stays identical to TS.

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+).
- **A NATS server to talk to** — local by default, or point it anywhere with the
  variables below.

## Configuration

Environment variables, none required — full list in the
[repo README](../../../README.md#environment-variables). This example reads:

| Variable                        | Default                    | Purpose |
| ------------------------------- | -------------------------- | ------- |
| `NATS_CONTEXT` / `NATS_URL`     | localhost                  | NATS connection. |
| `NATS_AGENT_OWNER`              | your `$USER` (else `anon`) | The `owner` token of the subject. |
| `NATS_AGENT_NAME`               | `main`                     | The `session_name` (5th) token. |
| `NATS_AGENT_HEARTBEAT_INTERVAL` | `30`                       | Heartbeat cadence (seconds). (`0` is treated as unset → the 30s default.) |

## Run

```sh
uv run python agent.py
# → echo agent listening on agents.prompt.echo.<you>.main
```

Drive it from another terminal with any client — e.g.
[`../../client/01-discover`](../../client/01-discover),
[`../../client/02-prompt-text`](../../client/02-prompt-text), or the TypeScript
clients (they're wire-compatible).

## How it works

1. **Connect** (context → URL → localhost).
2. **`AgentService(agent, owner, session_name, nc, …)`** registers the agent and
   derives its subjects; the SDK handles discovery, status, and heartbeats.
3. **`on_prompt(handler)`** runs for every prompt; `stream.send(...)` streams a
   chunk back.
4. **Start & stop** — `await service.start()`; `SIGINT`/`SIGTERM` stop cleanly.

## Next

- [`../02-llm-ollama`](../02-llm-ollama) — same shape, but a local LLM writes the reply
- [`../../client/01-discover`](../../client/01-discover) — find this agent from the caller side
