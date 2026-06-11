# Responders

Plain-NATS request/reply services that answer the **tool subjects** the
tool-calling agents reach. They are **not** built on the agent SDK — they're
ordinary NATS programs, deliberately written in **TypeScript, Go, and Python**
to make one point:

> a tool's backend can be in any language; the agent calls a subject and doesn't
> care what answers.

For each scenario the implementations are **interchangeable** — run exactly one.

| Scenario                         | Subject             | Folder                         |
| -------------------------------- | ------------------- | ------------------------------ |
| calculator                       | `tools.calculator`  | [`calculator/`](calculator/)   |
| time                             | `tools.time`        | [`time/`](time/)               |
| temperature (mock + live)        | `tools.temperature` | [`temperature/`](temperature/) |
| inventory (TypeScript only)      | `tools.inventory`   | [`inventory/`](inventory/)     |
| memory (TS only, JetStream KV)   | `tools.memory.*`    | [`memory/`](memory/)           |

All resolve the connection the same way as every example in this repo:
`NATS_CONTEXT` → `NATS_URL` → `nats://127.0.0.1:4222`. The responders stay
plain NATS on the wire — the context is only read (via the SDK helper in
TS/Python, via the CLI's context file in Go) so they can reach a creds-secured
server, e.g. Synadia Cloud, with the same env vars as the agents.
