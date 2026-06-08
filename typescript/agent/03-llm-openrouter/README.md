# 03 · LLM agent — OpenRouter (TypeScript)

> The same LLM agent as `02`, but powered by the hosted, OpenAI-compatible
> [OpenRouter](https://openrouter.ai) API instead of a local model. Needs an
> API key; no GPU required.

## What this shows

- Swapping the LLM backend without changing the agent's shape
- Streaming OpenRouter's OpenAI-style **SSE** (`data: {json}` … `data: [DONE]`)

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **An [OpenRouter API key](https://openrouter.ai/keys).**

## Configuration

| Variable                               | Default              | Purpose |
| -------------------------------------- | -------------------- | ------- |
| `NATS_CONTEXT` / `NATS_URL`            | localhost            | NATS connection (see [repo README](../../../README.md#environment-variables)). |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME` | `$USER` / `main`     | Agent identity in the subject. |
| `NATS_AGENT_HEARTBEAT_INTERVAL`        | `30`                 | Heartbeat cadence (seconds). (`0` is treated as unset → the 30s default.) |
| `OPENROUTER_API_KEY`                   | _(required)_         | Your OpenRouter key. |
| `OPENROUTER_MODEL`                     | `openai/gpt-4o-mini` | Any [OpenRouter model](https://openrouter.ai/models). |

## Run

```sh
npm install
export OPENROUTER_API_KEY=sk-or-...
npm start
# or pick a model:
OPENROUTER_MODEL=anthropic/claude-3.5-haiku npm start
```

Prompt it the same way as `02` — its subject is
`agents.prompt.openrouter.${NATS_AGENT_OWNER:-$USER}.main`.

## How it works

`openRouterTokens()` POSTs to `/api/v1/chat/completions` with `stream: true`,
then parses the SSE lines — skipping keep-alive comments and `[DONE]` — yielding
`choices[0].delta.content` from each data frame. The agent shape is otherwise
identical to `02-llm-ollama`.

## Next

- [`../04-llm-combined`](../04-llm-combined) — auto-select Ollama **or** OpenRouter; the reusable base
- [`../02-llm-ollama`](../02-llm-ollama) — the local-model version
