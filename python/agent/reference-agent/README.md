# reference-agent (Python)

> A fuller spec echo with **per-session conversation memory** — Python's
> canonical reference agent (ported from the SDK's `_reference_agent.py`). Unlike
> [`01-echo`](../01-echo) (minimal), this is a *stateful* `AgentService` handler.
> Counterpart to [`typescript/agent/reference-agent`](../../../typescript/agent/reference-agent).

## What this shows

- A stateful prompt handler: it remembers recent turns (a per-session `deque`)
- Reading `envelope.attachments` (it notes their names)
- A snappy 5s heartbeat default, so [`../../client/05-liveness`](../../client/05-liveness) is lively

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+).
- **A NATS server** (see Configuration).

## Configuration

Full list in the [repo README](../../../README.md#environment-variables):
`NATS_CONTEXT` / `NATS_URL`, `NATS_AGENT_OWNER` / `NATS_AGENT_NAME`,
`NATS_AGENT_HEARTBEAT_INTERVAL` (default **5** here; `0` = unset → that default).

## Run

```sh
uv run python agent.py
# → reference agent listening on agents.prompt.reference.<you>.main
```

Drive it from any client — it echoes your prompt and, from the second turn on,
recaps what you said earlier.

## How it works

A `deque(maxlen=20)` holds recent prompts; the handler echoes the new prompt and,
if there's history, appends a recap. Everything else — discovery, status,
heartbeats — is handled by `AgentService`.

## Next

- [`../01-echo`](../01-echo) — the minimal version
- the caller side: [`../../client/`](../../client)
