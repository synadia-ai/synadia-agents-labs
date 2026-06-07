# 01 · Tool-calling agent — single tool (Python)

> An LLM agent with ONE tool, `calculate`, whose entire body is a single
> `nc.request("tools.calculator", …)`. A separately-started responder (any
> language) answers it. Python mirror of
> [`typescript/01-single-tool`](../../typescript/01-single-tool); see the
> [project README](../../README.md) for the big picture.

## What this shows

- Defining a `Tool` (name, description, JSON-Schema params, and a `run` that is
  just a NATS request) and handing it to the LLM
- The two-round-trip tool flow, backend-agnostic (Ollama **or** OpenRouter),
  living in `llm.py` — copied forward from
  [`agent/04-llm-combined`](../../../../python/agent/04-llm-combined) and
  extended with `run_with_tool`

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+). Self-contained folder.
- **A NATS server** (see Configuration).
- **A responder** for `tools.calculator` running — see
  [`../../responders/calculator`](../../responders/calculator).
- **A tool-capable LLM**: a local [Ollama](https://ollama.com) with e.g.
  `llama3.1:8b` (`ollama pull llama3.1:8b`), **or** an `OPENROUTER_API_KEY`.

## Configuration

| Variable                                  | Default                          | Purpose |
| ----------------------------------------- | -------------------------------- | ------- |
| `NATS_CONTEXT` / `NATS_URL`               | localhost                        | NATS connection (see [repo README](../../../../README.md#environment-variables)). |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME`    | `$USER` / `main`                 | Agent identity. |
| `NATS_AGENT_HEARTBEAT_INTERVAL`           | `30`                             | Heartbeat cadence (seconds). |
| `OLLAMA_URL` / `OLLAMA_MODEL`             | localhost / `llama3.1:8b`        | Ollama backend (must be tool-capable). |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | _(unset)_ / `openai/gpt-4o-mini` | OpenRouter backend. |

## Run

Three terminals, all on the same NATS:

```sh
# 1. a responder (pick one language):
cd ../../responders/calculator/python && uv run python responder.py

# 2. this agent:
cd ../../python/01-single-tool && uv run python agent.py

# 3. prompt it:
cd ../../../../python/client/02-prompt-text \
  && uv run python client.py "What is 23 times 19?"
```

The agent calls `calculate(23, "*", 19)`, the responder replies `437`, and the
agent answers in words.

## How it works

1. `calculator_tool(nc)` returns a `Tool` whose `run(args)` does
   `nc.request("tools.calculator", json.dumps(args).encode())` and returns the reply.
2. `on_prompt` calls `llm.run_with_tool(prompt, tool)`, which asks the model
   (with the tool schema), runs any tool call, feeds the result back, and
   streams the final answer.
3. A responder — in any language — actually computes. Swap it freely.

## Next

- [`../02-multi-tool`](../02-multi-tool) — several tools the model chooses between
- [`agent/04-llm-combined`](../../../../python/agent/04-llm-combined) — the `llm.py` this copied & extended
