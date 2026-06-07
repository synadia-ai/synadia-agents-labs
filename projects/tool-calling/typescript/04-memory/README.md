# 04 · Memory agent — persistent JetStream KV (TypeScript) ⭐

> Give the LLM a memory that actually persists. The agent is **stateless** — each
> prompt is an independent turn — yet it remembers facts across prompts and
> across restarts, because its memory lives in a **NATS JetStream KV** bucket,
> reached through three tools. This is a headline reason to build agents on NATS.

## Why this matters

Most "agent memory" lives inside the agent process: lose the process, lose the
memory; run two copies, get two diverging memories. Here the memory is a **KV
bucket on NATS**:

- **Persistent** — restart the agent (or the responder); the facts are still there.
- **Shared** — every agent instance, and any other client, sees the same bucket.
- **Zero extra infrastructure** — it's just NATS. No database to deploy.
- **Inspectable** — read or watch it with the `nats` CLI (`nats kv watch agent_memory`).

The agent embeds none of this. It calls `tools.memory.*`; the
[memory responder](../../responders/memory) owns the bucket.

## What this shows

- Three tools — `remember`, `recall`, `list_memories` — each a single `nc.request`
- State that outlives a **stateless** agent, because it's in JetStream KV
- The same multi-tool `llm-multitool.ts` as `02` (copied forward)

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server with JetStream**: `nats-server -js`. (NGS / synadia-cloud has it.)
- **The memory responder** running — [`../../responders/memory`](../../responders/memory).
- **A tool-capable LLM**: local Ollama `llama3.1:8b`, or an `OPENROUTER_API_KEY`.

## Configuration

Same scheme as every agent — full list in the
[repo README](../../../../README.md#environment-variables):

| Variable                                  | Default                          | Purpose |
| ----------------------------------------- | -------------------------------- | ------- |
| `NATS_CONTEXT` / `NATS_URL`               | localhost                        | NATS connection |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME`    | `$USER` / `main`                 | agent identity |
| `NATS_AGENT_HEARTBEAT_INTERVAL`           | `30`                             | heartbeat cadence (s) |
| `OLLAMA_URL` / `OLLAMA_MODEL`             | localhost / `llama3.1:8b`        | Ollama backend (tool-capable) |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | _(unset)_ / `openai/gpt-4o-mini` | OpenRouter backend |

## Run

```sh
# 0. a JetStream-enabled server (if you don't already have one):
nats-server -js

# 1. the memory responder:
( cd ../../responders/memory/typescript && npm install && npm start )

# 2. this agent:
npm install && npm start

# 3. talk to it — these are SEPARATE prompts; the memory persists between them:
cd ../../../../typescript/client/02-prompt-text
npm start -- "Remember that my favorite color is blue."
npm start -- "What's my favorite color?"           # → blue  (recalled from KV)
npm start -- "Also remember my cat is named Mochi."
npm start -- "What do you know about me?"           # → lists what's stored
```

Then **restart the agent** and ask "what's my favorite color?" again — it still
knows, because the memory is in the bucket, not the agent.

## How it works

1. Each tool's `run` is one `nc.request("tools.memory.<op>", …)`.
2. The [responder](../../responders/memory) opens a JetStream KV bucket
   (`agent_memory`) and maps `set` / `get` / `list` onto `kv.put` / `kv.get` /
   `kv.keys`.
3. Because the agent keeps no state, "memory" = whatever is in the bucket. Run a
   second agent instance against the same NATS and it shares the same memory.

> **Model matters.** `remember` and `recall` work even on a small local model
> (`llama3.1:8b`). The no-argument `list_memories` is harder for small models to
> invoke — they may insist "I have no memory" even though the bucket is full. For
> reliable listing use a capable model — `OLLAMA_MODEL=gpt-oss` locally, or
> OpenRouter (the workshop default). The `nats` CLI always shows the ground
> truth: `nats kv ls` · `nats kv get agent_memory <key>`.

## Next

- *(coming)* [`../03-tool-loop`](../03-tool-loop) — multi-step tool orchestration
- inspect the bucket live while you chat: `nats kv watch agent_memory`
