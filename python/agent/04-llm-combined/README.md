# 04 · LLM agent — combined (Python)

> Answers with **either** a local Ollama **or** OpenRouter, chosen automatically.
> Model access is factored into [`llm.py`](llm.py) — the **reusable base** later
> agents copy. Python mirror of
> [`typescript/agent/04-llm-combined`](../../../typescript/agent/04-llm-combined).

## Backend selection

| Condition | Backend |
| --- | --- |
| `OPENROUTER_API_KEY` is set | **OpenRouter** (`OPENROUTER_MODEL`, default `openai/gpt-4o-mini`) |
| otherwise | **local Ollama** (`OLLAMA_MODEL`, default `llama3.2`; `OLLAMA_URL`) |

The chosen backend is printed on startup (`backend: ollama/llama3.2`).

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+).
- **A NATS server** (see Configuration).
- **Either** a running [Ollama](https://ollama.com) **or** an `OPENROUTER_API_KEY`.

## Configuration

Full list in the [repo README](../../../README.md#environment-variables): the
`NATS_*` connection/identity vars, plus `OLLAMA_URL`/`OLLAMA_MODEL` and
`OPENROUTER_API_KEY`/`OPENROUTER_MODEL`.

## Run

```sh
uv run python agent.py                          # local Ollama
OPENROUTER_API_KEY=sk-or-... uv run python agent.py   # OpenRouter
```

## How it works

- **`llm.py`** exposes `create_llm_client()`, returning a client with a single
  `chat_stream(messages)` async generator. It picks OpenRouter when
  `OPENROUTER_API_KEY` is present, else Ollama — both reduced to the same chat
  shape (Ollama `/api/chat`, OpenRouter `/v1/chat/completions`).
- **`agent.py`** is `01-echo` with the handler streaming
  `llm.chat_stream([{"role": "user", "content": prompt}])`.

## Next

- the agent examples are complete — see the caller side in [`../../client/`](../../client)
- next: the **tool-calling** project, which copies `llm.py` and gives the LLM a tool
