# 02 · LLM agent — Ollama (TypeScript)

> Step 2 of the agent ladder: the echo agent, but the reply is written by a
> **local LLM**. Each prompt is forwarded to [Ollama](https://ollama.com) and
> the answer streams back token by token.

## What this shows

- The same `AgentService` shape as `01-echo` — only the `onPrompt` body changes
- Streaming an LLM response chunk-by-chunk with `response.send(token)`
- Talking to Ollama's `/api/generate` over plain `fetch`

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **[Ollama](https://ollama.com) running**, with a model pulled:
  ```sh
  ollama pull llama3.2
  ```

## Configuration

| Variable                               | Default                  | Purpose |
| -------------------------------------- | ------------------------ | ------- |
| `NATS_CONTEXT` / `NATS_URL`            | localhost                | NATS connection (see [repo README](../../../README.md#environment-variables)). |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME` | `$USER` / `main`         | Agent identity in the subject. |
| `NATS_AGENT_HEARTBEAT_INTERVAL`        | `30`                     | Heartbeat cadence (seconds). (`0` is treated as unset → the 30s default.) |
| `OLLAMA_URL`                           | `http://localhost:11434` | Where Ollama is listening. |
| `OLLAMA_MODEL`                         | `llama3.2`               | Which model to prompt. |

## Run

```sh
npm install
npm start                           # uses llama3.2
OLLAMA_MODEL=llama3.1:8b npm start  # or any model you've pulled
```

Then prompt it from another terminal — the caller-side
[`../../client/02-prompt-text`](../../client/02-prompt-text), or the NATS CLI:

```sh
nats req agents.prompt.ollama.${NATS_AGENT_OWNER:-$USER}.main "Say hi in five words." \
  --replies=0 --reply-timeout=30s --timeout=60s
```

You'll see one `response` chunk per token, then the terminator.

## How it works

`ollamaTokens()` POSTs to Ollama's `/api/generate` with `stream: true` and reads
the newline-delimited JSON body, yielding each `response` fragment. `onPrompt`
forwards those fragments straight to `response.send(...)`. Compared to
`01-echo`, only the handler body changed.

## Next

- [`../03-llm-openrouter`](../03-llm-openrouter) — same, but a hosted LLM (OpenRouter)
- [`../04-llm-combined`](../04-llm-combined) — Ollama **or** OpenRouter; the reusable base
