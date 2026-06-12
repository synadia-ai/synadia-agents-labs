# 04 · LLM agent — combined (TypeScript)

> The best of the LLM agent examples: it answers with **either** a local Ollama
> **or** OpenRouter, chosen automatically. Model access is factored into
> [`llm.ts`](llm.ts) — and that file is the **reusable base** later agents
> (e.g. the tool-calling project) copy and build on.

## What this shows

- A small backend-agnostic chat client (`llm.ts`) behind one `chatStream` API
- Auto-selecting the backend from the environment, logged on startup
- Why we factor it out: the next agents start from this exact file (copy-forward)

## Backend selection

| Condition | Backend |
| --- | --- |
| `OPENROUTER_API_KEY` is set | **OpenRouter** (`OPENROUTER_MODEL`, default `openai/gpt-4o-mini`) |
| otherwise | **local Ollama** (`OLLAMA_MODEL`, default `llama3.2`; `OLLAMA_URL`) |

The chosen backend is printed on startup, e.g. `backend: ollama/llama3.2`.

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **Either** a running [Ollama](https://ollama.com) **or** an
  [OpenRouter API key](https://openrouter.ai/keys).

## Configuration

| Variable                                  | Default                          | Purpose |
| ----------------------------------------- | -------------------------------- | ------- |
| `NATS_CONTEXT` / `NATS_URL`               | localhost                        | NATS connection (see [repo README](../../../README.md#environment-variables)). |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME`    | `$USER` / `main`                 | Agent identity in the subject. |
| `NATS_AGENT_HEARTBEAT_INTERVAL`           | `30`                             | Heartbeat cadence (seconds). (`0` is treated as unset → the 30s default.) |
| `OLLAMA_URL` / `OLLAMA_MODEL`             | localhost / `llama3.2`           | Ollama backend (used when no OpenRouter key). |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | _(unset)_ / `openai/gpt-4o-mini` | OpenRouter backend (used when the key is set). |

## Run

```sh
npm install
# local Ollama:
npm start
# OpenRouter:
OPENROUTER_API_KEY=sk-or-... npm start
```

Prompt it like the others; its subject is
`agents.prompt.llm.${NATS_AGENT_OWNER:-$USER}.main`.

## How it works

- **`llm.ts`** exposes `createLlmClient()`, returning an `LlmClient` with a
  single `chatStream(messages)` method. It picks OpenRouter when
  `OPENROUTER_API_KEY` is present, else Ollama — both reduced to the same chat
  shape (Ollama `/api/chat`, OpenRouter `/v1/chat/completions`).
- **`agent.ts`** is `01-echo` with the handler streaming
  `llm.chatStream([{ role: "user", content: prompt }])`.

## Next

- the agent examples are complete — see the caller side in [`../../client/`](../../client)
- next up: the **tool-calling** project, which copies `llm.ts` and gives the LLM a tool *(coming soon)*
