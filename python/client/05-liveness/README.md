# 05 · Liveness (Python)

> Watch every reachable agent's heartbeats in real time, plus a rolling
> online/offline snapshot. Python mirror of
> [`typescript/client/05-liveness`](../../../typescript/client/05-liveness).

## What this shows

- `await agents.start_tracking()` — subscribe to heartbeats on `agents.hb.*.*.*`
  (before `discover()`)
- `agents.on_heartbeat(instance_id, cb)` and `agents.liveness(instance_id)`

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+).
- **A NATS server** (see Configuration).
- **An agent running** — e.g. [`../../agent/01-echo`](../../agent/01-echo); it heartbeats automatically.

## Configuration

Environment variables, none required — full list in the
[repo README](../../../README.md#environment-variables): `NATS_CONTEXT`, `NATS_URL`.

## Run

```sh
uv run python client.py          # runs until Ctrl+C
```

Snapshots print every 5 seconds. **Heartbeats default to every 30 seconds**, so
the first one appears after ~30s; until then snapshots read `no heartbeat yet`.
That's expected — start the agent with `NATS_AGENT_HEARTBEAT_INTERVAL=2` for a
livelier demo.

## How it works

1. **Connect**, then **`start_tracking()`** to subscribe to heartbeats *before*
   discovering (so none are missed).
2. **`discover()`**, then register an `on_heartbeat` handler per agent.
3. A 5s loop prints `liveness(instance_id)` (last-seen + online) for each.

## Next

- [`../06-chat`](../06-chat) — chain prompts into an interactive multi-turn chat
- the agent side: [`../../agent/01-echo`](../../agent/01-echo) → [`reference-agent`](../../agent/reference-agent)
