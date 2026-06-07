# 03 · LLM agent — OpenRouter (Python)

> The same LLM agent as `02`, but powered by the hosted, OpenAI-compatible
> [OpenRouter](https://openrouter.ai) API. Needs an API key; no GPU. Python
> mirror of [`typescript/agent/03-llm-openrouter`](../../../typescript/agent/03-llm-openrouter).

## What this shows

- Swapping the LLM backend without changing the agent's shape
- Streaming OpenRouter's OpenAI-style **SSE** with `httpx.aiter_lines()`

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+).
- **A NATS server** (see Configuration).
- **An [OpenRouter API key](https://openrouter.ai/keys).**

## Configuration

Full list in the [repo README](../../../README.md#environment-variables): the
`NATS_*` vars, plus `OPENROUTER_API_KEY` (required) and `OPENROUTER_MODEL`
(default `openai/gpt-4o-mini`).

## Run

```sh
export OPENROUTER_API_KEY=sk-or-...
uv run python agent.py
# or pick a model:
OPENROUTER_MODEL=anthropic/claude-3.5-haiku uv run python agent.py
```

Prompt it like `02` — its subject is `agents.prompt.openrouter.<you>.main`.

## How it works

`openrouter_tokens()` POSTs to `/api/v1/chat/completions` with `stream: true`,
then parses the SSE lines — skipping keep-alive comments and `[DONE]` — yielding
`choices[0].delta.content`. Otherwise identical to `02-llm-ollama`.

## Next

- [`../04-llm-combined`](../04-llm-combined) — auto-select Ollama **or** OpenRouter; the reusable base
- [`../02-llm-ollama`](../02-llm-ollama) — the local-model version
