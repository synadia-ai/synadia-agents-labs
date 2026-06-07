# 05 · Liveness (TypeScript)

> Watch every reachable agent's heartbeats in real time, plus a rolling
> online/offline snapshot. Useful for confirming an agent is alive and beating
> at its expected cadence.

## What this shows

- `agents.startTracking()` — subscribe to heartbeats on `agents.hb.*.*.*`
  (before `discover()`)
- `agents.onHeartbeat(instanceId, cb)` and `agents.liveness(instanceId)`

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **An agent running** — e.g. [`../../agent/01-echo`](../../agent/01-echo); it
  heartbeats automatically.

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
npm start          # runs until Ctrl+C
```

Snapshots print every 5 seconds. **Heartbeats default to every 30 seconds**
(`AgentService`'s spec default), so the first heartbeat line — and the first
`online=true` — appears after ~30s; until then snapshots read `no heartbeat
yet`. That's expected, not a hang. You'll then see:

```
[2026-…Z] echo/<you>: interval=30s, online=true

--- status snapshot ---
  echo/main: last_seen=2026-…Z, online=true
-----------------------
```

**Tip:** don't want to wait 30s? Start the agent with a faster cadence —
`NATS_AGENT_HEARTBEAT_INTERVAL=2 npm start` in
[`../../agent/01-echo`](../../agent/01-echo) — and you'll see beats every 2s.

## How it works

1. **Connect**, then **`startTracking()`** to subscribe to heartbeats *before*
   discovering (so none are missed).
2. **`discover()`**, then register an `onHeartbeat` handler per agent.
3. A 5s timer prints `liveness(instanceId)` (last-seen + online) for each.

## Next

- [`../06-chat`](../06-chat) — chain prompts into an interactive multi-turn chat
- the agent side: [`../../agent/01-echo`](../../agent/01-echo) → [`reference-agent`](../../agent/reference-agent)
