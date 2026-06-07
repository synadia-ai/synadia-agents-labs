# 03 · Tool-loop agent — multi-step orchestration (Python)

> The "agent loop": the model calls a tool, looks at the result, decides to call
> **another**, and so on, until it can answer. Where `02` does a single round,
> this iterates. Python mirror of
> [`typescript/03-tool-loop`](../../typescript/03-tool-loop); see the
> [project README](../../README.md) for the big picture.

## What this shows

- A multi-**step** tool loop in `llm_multitool.py` (copied forward from `02` and
  upgraded to iterate up to `MAX_STEPS` times)
- Chaining tools: the output of one becomes the input to the next
- A safety cap so a confused model can't loop forever

## Example chains

- **"How much warmer is Berlin than Reykjavik?"** → `get_temperature(Berlin)`,
  `get_temperature(Reykjavik)`, then `calculate(19 - 4)`, then answers "15 °C".
- **"What's the total value of 12 units of SKU-42?"** → `lookup_inventory(SKU-42)`
  (unit price $19), then `calculate(12 * 19)`, then answers "$228".

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+). Self-contained folder.
- **A NATS server** (see Configuration).
- **Responders** running: [`calculator`](../../responders/calculator),
  [`temperature`](../../responders/temperature),
  [`inventory`](../../responders/inventory).
- **A capable tool model.** Multi-step chaining is harder than single-round
  selection — use `OLLAMA_MODEL=gpt-oss` locally, or OpenRouter (the workshop
  default). `llama3.1:8b` manages simple chains but isn't reliable.

## Configuration

Same scheme as every agent — full list in the
[repo README](../../../../README.md#environment-variables):

| Variable                                  | Default                          | Purpose |
| ----------------------------------------- | -------------------------------- | ------- |
| `NATS_CONTEXT` / `NATS_URL`               | localhost                        | NATS connection |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME`    | `$USER` / `main`                 | agent identity |
| `NATS_AGENT_HEARTBEAT_INTERVAL`           | `30`                             | heartbeat cadence (s) |
| `OLLAMA_URL` / `OLLAMA_MODEL`             | localhost / `llama3.1:8b`        | Ollama backend (use `gpt-oss` for chains) |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | _(unset)_ / `openai/gpt-4o-mini` | OpenRouter backend |

## Run

```sh
# responders (separate terminals) — Python where available:
( cd ../../responders/calculator/python       && uv run python responder.py )
( cd ../../responders/temperature/mock/python && uv run python responder.py )
( cd ../../responders/inventory/typescript    && npm install && npm start )   # TS only

# this agent (gpt-oss recommended locally for reliable chaining):
OLLAMA_MODEL=gpt-oss uv run python agent.py

# prompt it:
cd ../../../../python/client/02-prompt-text
uv run python client.py "How much warmer is Berlin than Reykjavik?"
uv run python client.py "What's the total value of 12 units of SKU-42?"
```

## How it works

`run_with_tools` loops: each step asks the model (with the tools) for its next
move. If it requests tools, the agent runs them, appends the results, and loops
again. When the model stops requesting tools (or `MAX_STEPS` is hit), the final
answer is streamed back. Each tool's `run` is still just one `nc.request`.

## Next

- [`../04-memory`](../04-memory) — persistent JetStream KV memory
- [`../02-multi-tool`](../02-multi-tool) — the single-round version this builds on
