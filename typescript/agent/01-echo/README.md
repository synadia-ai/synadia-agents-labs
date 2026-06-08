# 01 · Echo agent (TypeScript)

> The smallest possible agent that speaks the
> [Synadia Agent Protocol for NATS](https://github.com/synadia-ai/synadia-agent-sdk-docs):
> it replies to every prompt with `echo: <your text>`.

## What this shows

- Standing up an agent with `AgentService` from `@synadia-ai/agent-service`
- The prompt handler — `onPrompt(envelope, response)` — and streaming a reply
- Connecting to NATS three ways (context / URL / localhost fallback)

No LLM, no state — nothing to distract from the agent's shape.

## Prerequisites

- **Node 20+** (or Bun). This folder is self-contained — no repo-wide install.
- **A NATS server to talk to** — local by default, or point it anywhere with the
  variables below.

## Configuration

All configuration is via environment variables; none are required (the defaults
connect to a local server). The names are the same across every example — full
list in the [repo README](../../../README.md#environment-variables). This
example reads:

| Variable                        | Default                    | Purpose |
| ------------------------------- | -------------------------- | ------- |
| `NATS_CONTEXT`                  | _(unset)_                  | Connect via a named [NATS CLI context](https://docs.nats.io/using-nats/nats-tools/nats_cli/nats_contexts). Wins when set. |
| `NATS_URL`                      | `nats://127.0.0.1:4222`    | Connect via a raw URL; credentials in the userinfo are honored. |
| `NATS_AGENT_OWNER`              | your `$USER` (else `anon`) | The `owner` in `agents.prompt.echo.<owner>.<name>`. Set it so several people running this against one server don't collide. |
| `NATS_AGENT_NAME`               | `main`                     | The instance `name` in the subject. Use different names to run several at once. |
| `NATS_AGENT_HEARTBEAT_INTERVAL` | `30`                       | Heartbeat cadence in **seconds**. Lower it (e.g. `2`) for a livelier `05-liveness` demo. (`0` is treated as unset → the 30s default.) |

```sh
# local default:
npm start
# against a synadia-cloud context, as a uniquely-named instance:
NATS_CONTEXT=synadia-cloud NATS_AGENT_OWNER=alice NATS_AGENT_NAME=demo npm start
# fast heartbeats, to make the liveness demo lively:
NATS_AGENT_HEARTBEAT_INTERVAL=2 npm start
```

## Run

```sh
npm install      # or: bun install
npm start        # or: bun agent.ts
```

Expected:

```
echo agent listening on agents.prompt.echo.<you>.main
press Ctrl+C to stop
```

Leave it running and drive it from another terminal (next section).

## Try it

**With the NATS CLI** — send a raw prompt to the agent's subject:

```sh
nats req agents.prompt.echo.${NATS_AGENT_OWNER:-$USER}.main "hello!" \
  --replies=0 --reply-timeout=30s --timeout=60s
```

```
{"type":"status","data":"ack"}
{"type":"response","data":"echo: hello!"}
(empty terminator)
```

(The owner defaults to your `$USER` unless you set `NATS_AGENT_OWNER`.)

**With the SDK** — run the caller-side
[`../../client/01-discover`](../../client/01-discover) to see this agent appear
on the bus.

## How it works

1. **Connect.** Resolve options (context → URL → localhost) and open a NATS
   connection.
2. **Construct the service.** `new AgentService({ nc, agent, owner, name, ... })`
   registers the agent and derives its subjects (e.g.
   `agents.prompt.echo.<owner>.main`). The SDK handles discovery, status, and
   heartbeats for you.
3. **Handle prompts.** `onPrompt` runs for every prompt; `response.send(...)`
   streams a chunk back to the caller.
4. **Start & stop cleanly.** `service.start()` begins serving; `SIGINT`/`SIGTERM`
   stop the service and close the connection.

## Next

- [`../02-llm-ollama`](../02-llm-ollama) — same shape, but a local LLM writes the reply
- [`../../client/01-discover`](../../client/01-discover) — find this agent from the caller side
