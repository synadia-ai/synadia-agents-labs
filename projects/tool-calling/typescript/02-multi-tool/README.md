# 02 · Multi-tool agent — selection (TypeScript)

> Give the LLM several tools and let it **choose**. This agent offers four —
> `calculate`, `get_current_time`, `get_temperature`, `lookup_inventory` — each
> backed by a NATS subject. The model picks the right one per prompt (or none).
> See the [project README](../../README.md) for the big picture.

## What this shows

- Handing the model an **array** of tools and letting it route to the right one
- Knowing **when not to call** a tool (e.g. "hi" → it just answers)
- The multi-tool flow in `llm-multitool.ts` — copied forward from
  [`01-single-tool`](../01-single-tool)'s `llm.ts` and generalised to many tools

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **Responders** for the tools you'll exercise, each in its own terminal:
  - [`../../responders/calculator`](../../responders/calculator) → `tools.calculator`
  - [`../../responders/time`](../../responders/time) → `tools.time`
  - [`../../responders/temperature`](../../responders/temperature) → `tools.temperature`
  - [`../../responders/inventory`](../../responders/inventory) → `tools.inventory`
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
# start one or more responders (separate terminals):
( cd ../../responders/calculator/typescript       && npm install && npm start )
( cd ../../responders/time/typescript             && npm install && npm start )
( cd ../../responders/temperature/mock/typescript && npm install && npm start )
( cd ../../responders/inventory/typescript        && npm install && npm start )

# this agent:
npm install && npm start

# prompt it — the model picks the tool:
cd ../../../../typescript/client/02-prompt-text
npm start -- "What is 19 times 23?"                 # → calculate
npm start -- "How warm is it in Tokyo?"            # → get_temperature
npm start -- "What time is it?"                     # → get_current_time
npm start -- "How many SKU-42 are in stock?"       # → lookup_inventory
npm start -- "Hi, how are you?"                     # → no tool, just answers
```

## How it works

`llm.runWithTools(prompt, tools)` sends every tool's schema to the model. If the
model requests one (or several) in its first turn, the agent runs each via its
NATS request, feeds the results back, and streams the final answer. Each tool's
`run` is just an `nc.request(subject, args)` — the responder does the work, in
whatever language it's written.

## Next

- [`../03-tool-loop`](../03-tool-loop) — multi-**step** orchestration (call, observe, call again)
- [`../04-memory`](../04-memory) — persistent tools backed by JetStream KV
- [`../01-single-tool`](../01-single-tool) — the one-tool version this builds on
