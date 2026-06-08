# reference-agent (TypeScript)

> The SDK's own spec-compliant agent, ready to run — no handler to write. Use it
> as a reliable target for the client examples, or as a wire-compatibility
> yardstick.

## What this shows

- `ReferenceAgent` from `@synadia-ai/agent-service/testing` — the canonical,
  spec-complete agent the SDK ships for testing
- The contrast with [`01-echo`](../01-echo): there you *build* an agent from
  `AgentService`; here you *import* the ready-made reference one

It echoes each prompt back and heartbeats every 5s by default (snappier than the
30s production default), so [`../../client/05-liveness`](../../client/05-liveness)
is lively immediately.

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).

## Configuration

| Variable                               | Default          | Purpose |
| -------------------------------------- | ---------------- | ------- |
| `NATS_CONTEXT` / `NATS_URL`            | localhost        | NATS connection (see [repo README](../../../README.md#environment-variables)). |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME` | `$USER` / `main` | Agent identity in the subject. |
| `NATS_AGENT_HEARTBEAT_INTERVAL`        | `5`              | Heartbeat cadence (seconds). (`0` is treated as unset → the 5s default.) |

## Run

```sh
npm install
npm start
```

```
reference agent listening on agents.prompt.reference.<you>.main
press Ctrl+C to stop
```

Then drive it from another terminal with any client example — e.g.
[`../../client/01-discover`](../../client/01-discover) or
[`../../client/02-prompt-text`](../../client/02-prompt-text).

## How it works

Construct `new ReferenceAgent({ nc, agent, owner, name, ... })` and call
`start()`. We pass a `promptHandler` that decodes the prompt envelope, streams
one `response` chunk, and sends the empty terminator. Everything else —
discovery, status, heartbeats — is handled by the SDK.

## Next

- [`../01-echo`](../01-echo) — build the same kind of agent yourself, from `AgentService`
- the caller side: [`../../client/`](../../client)
