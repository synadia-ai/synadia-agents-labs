# 02 · Multi-tool agent — selection (Python)

> Give the LLM several tools and let it **choose**. This agent offers four —
> `calculate`, `get_current_time`, `get_temperature`, `lookup_inventory` — each
> backed by a NATS subject. The model picks the right one per prompt (or none).
> Python mirror of [`typescript/02-multi-tool`](../../typescript/02-multi-tool);
> see the [project README](../../README.md) for the big picture.

## What this shows

- Handing the model a **list** of tools and letting it route to the right one
- Knowing **when not to call** a tool (e.g. "hi" → it just answers)
- The multi-tool flow in `llm_multitool.py` — copied forward from
  [`01-single-tool`](../01-single-tool)'s `llm.py` and generalised to many tools

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+). Self-contained folder.
- **A NATS server** (see Configuration).
- **Responders** for the tools you'll exercise, each in its own terminal:
  - [`../../responders/calculator`](../../responders/calculator) → `tools.calculator`
  - [`../../responders/time`](../../responders/time) → `tools.time`
  - [`../../responders/temperature`](../../responders/temperature) → `tools.temperature`
  - [`../../responders/inventory`](../../responders/inventory) → `tools.inventory` (TypeScript only)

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
# start one or more responders (separate terminals) — Python where available:
( cd ../../responders/calculator/python       && uv run python responder.py )
( cd ../../responders/time/python             && uv run python responder.py )
( cd ../../responders/temperature/mock/python && uv run python responder.py )
( cd ../../responders/inventory/typescript    && npm install && npm start )   # TS only

# this agent:
uv run python agent.py

# prompt it — the model picks the tool:
cd ../../../../python/client/02-prompt-text
uv run python client.py "What is 19 times 23?"          # → calculate
uv run python client.py "How warm is it in Tokyo?"      # → get_temperature
uv run python client.py "What time is it?"              # → get_current_time
uv run python client.py "How many SKU-42 are in stock?" # → lookup_inventory
uv run python client.py "Hi, how are you?"              # → no tool, just answers
```

## How it works

`llm.run_with_tools(prompt, tools)` sends every tool's schema to the model. If the
model requests one (or several) in its first turn, the agent runs each via its
NATS request, feeds the results back, and streams the final answer. Each tool's
`run` is just an `nc.request(subject, args)` — the responder does the work, in
whatever language it's written.

## Next

- [`../03-tool-loop`](../03-tool-loop) — multi-**step** orchestration (call, observe, call again)
- [`../04-memory`](../04-memory) — persistent tools backed by JetStream KV
- [`../01-single-tool`](../01-single-tool) — the one-tool version this builds on
