# 02 · LLM agent — Ollama (Python)

> The echo agent, but the reply is written by a **local LLM**. Each prompt is
> forwarded to [Ollama](https://ollama.com) and streamed back. Python mirror of
> [`typescript/agent/02-llm-ollama`](../../../typescript/agent/02-llm-ollama).

## What this shows

- The same `AgentService` shape as `01-echo` — only the handler body changes
- Streaming an LLM response chunk-by-chunk with `stream.send(token)`
- Talking to Ollama's `/api/generate` with `httpx`

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+).
- **A NATS server** (see Configuration).
- **[Ollama](https://ollama.com) running**, with a model pulled: `ollama pull llama3.2`.

## Configuration

Full list in the [repo README](../../../README.md#environment-variables). Reads:
`NATS_CONTEXT` / `NATS_URL`, `NATS_AGENT_OWNER` / `NATS_AGENT_NAME`,
`NATS_AGENT_HEARTBEAT_INTERVAL` (`0` = unset → 30s default), plus `OLLAMA_URL`
(default `http://localhost:11434`) and `OLLAMA_MODEL` (default `llama3.2`).

## Run

```sh
uv run python agent.py                              # uses llama3.2
OLLAMA_MODEL=llama3.1:8b uv run python agent.py     # or any model you've pulled
```

Then prompt it from another terminal — e.g.
[`../../client/02-prompt-text`](../../client/02-prompt-text).

## How it works

`ollama_tokens()` POSTs to Ollama's `/api/generate` with `stream: true` and reads
the newline-delimited JSON via `httpx.aiter_lines()`, yielding each `response`
fragment. `handler` forwards those straight to `stream.send(...)`.

## Next

- [`../03-llm-openrouter`](../03-llm-openrouter) — same, but a hosted LLM (OpenRouter)
- [`../04-llm-combined`](../04-llm-combined) — Ollama **or** OpenRouter; the reusable base
