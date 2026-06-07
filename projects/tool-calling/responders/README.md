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
| temperature (mock; live coming)  | `tools.temperature` | [`temperature/`](temperature/) |
| *(coming)* inventory             | `tools.inventory`   | —                              |
| *(coming)* memory (JetStream KV) | `tools.memory.*`    | —                              |

All read `NATS_URL` (default `nats://127.0.0.1:4222`); they don't read
`NATS_CONTEXT` (that's an SDK convenience). Point `NATS_URL` at your server.
