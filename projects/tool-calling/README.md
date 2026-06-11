# Project · tool-calling

> Give an LLM agent a **tool**, and make that tool's whole body a single NATS
> request. A separate **responder** — in any language — answers it. The agent
> never knows where the answer comes from; that separation is the point.

```
agent (LLM)  ──calls tool──▶  nc.request("tools.calculator", …)  ──▶  responder (TS / Go / Python)
```

## What's here

- **`typescript/01-single-tool/`** — an agent with ONE tool (`calculate`). The
  tool body is one `nc.request(...)`. Uses a simple single-tool `llm.ts`.
- **`typescript/02-multi-tool/`** — an agent with four tools (calculator, time,
  temperature, inventory); the model **chooses**. Uses `llm-multitool.ts`.
- **`typescript/03-tool-loop/`** — an agent that chains tools across **multiple
  steps** (call, observe, call again, answer). Uses a looping `llm-multitool.ts`.
- **`typescript/04-memory/`** ⭐ — an agent with a **persistent JetStream KV
  memory** (remember / recall / list). State that outlives the stateless agent.
- **`python/01-single-tool/` … `04-memory/`** — the **same four agents in
  Python** (uv), mirroring the TypeScript set one-for-one. Identical tool names
  and subjects, so they talk to the **very same responders** — a Python agent
  happily calls a Go or TypeScript responder, and vice-versa.
- **`responders/`** — plain-NATS request/reply services that answer the tool
  subjects. `calculator`, `time`, `temperature` ship in **TypeScript, Go, and
  Python** (the "any language" showcase); `inventory` and `memory` are
  TypeScript-only (`memory` is backed by JetStream KV). Not the agent SDK — just
  NATS. Interchangeable: run **any one** per subject.

## The idea

The agent holds only an LLM and a NATS connection. When the model decides to use
a tool, the agent makes a single `nc.request(subject, args)`. Whatever is
listening on that subject answers — a TypeScript script, a Go binary, a Python
process, or a microservice three data-centres away. Swap the responder's
language and the agent doesn't change a line.

The LLM plumbing — the two-round-trip tool flow, backend-agnostic over Ollama
and OpenRouter — lives in the agent's `llm.ts` (`llm.py` in Python), **copied
forward** from
[`../../typescript/agent/04-llm-combined`](../../typescript/agent/04-llm-combined)
and extended with `runWithTools` / `run_with_tools`.

## Run it (calculator)

Three terminals, all pointing at the same NATS:

```sh
# 1. a responder — pick ONE language:
cd responders/calculator/typescript && npm install && npm start
#   …or:  cd responders/calculator/go && go run .
#   …or:  cd responders/calculator/python && uv run python responder.py

# 2. the agent (tool-capable LLM: local Ollama llama3.1:8b, or set OPENROUTER_API_KEY):
cd typescript/01-single-tool && npm install && npm start

# 3. prompt it:
cd ../../../typescript/client/02-prompt-text && npm install \
  && npm start -- "What is 23 times 19?"
```

The agent calls `calculate(23, "*", 19)`, the responder replies `437`, and the
agent answers in words.

> **Prefer Python?** Swap steps 2–3 for the uv equivalents — same subjects, same
> result: `cd python/01-single-tool && uv run python agent.py`, then
> `cd python/client/02-prompt-text && uv run python client.py "What is 23 times 19?"`.

## Subjects (the tool contract)

| Subject             | Request                                       | Reply                       |
| ------------------- | --------------------------------------------- | --------------------------- |
| `tools.calculator`  | `{"a": number, "op": "+ - * /", "b": number}` | result string, e.g. `"437"` |
| `tools.time`        | (none)                                        | UTC time, e.g. `"2026-…Z"`  |
| `tools.temperature` | `{"location": string}`                        | e.g. `"19°C"`               |
| `tools.inventory`   | `{"sku": string}`                             | e.g. `"SKU-42 (Widget): 128 in stock, $19.00 each"` |
| `tools.memory.set`  | `{"key": string, "value": string}`            | `"stored '<key>'"`          |
| `tools.memory.get`  | `{"key": string}`                             | the value (or `"not found"`) |
| `tools.memory.list` | (none)                                        | `"key = value"` lines        |

## Run a responder fleet — queue groups

The calculator responders (all three languages) join the **queue group
`calculators`**. A queue group tells NATS: *deliver each request to exactly ONE
member*. With a single responder nothing changes — but start several and they
become a **load-balanced fleet**, with zero configuration:

```sh
# start a few, in any mix of languages, on any machines that share the server:
cd responders/calculator/typescript && npm start     # terminal A
cd responders/calculator/go && go run .              # terminal B
cd responders/calculator/python && uv run python responder.py   # terminal C

# now fire requests — each lands on exactly one member, roughly round-robin:
nats req tools.calculator '{"a":23,"op":"*","b":19}'
nats req tools.calculator '{"a":6,"op":"*","b":7}'
```

Every responder logs `served: … -> …` when it answers, so you can watch the
work spread. Then kill one (Ctrl-C) and keep firing — **nothing breaks**; the
others absorb the load. The agent never knew the fleet existed: it still makes
the same one `nc.request("tools.calculator", …)`.

That's horizontally scaled, relocatable tool execution for free — no load
balancer, no service registry, no health checks. With several people running
responders against one shared server, each tool call lands on a random
participant's machine.

> 🎤 **Running this with a group?** Have everyone start a responder, then fire
> a few requests and ask: *"whoever's terminal just logged `served:` — say so
> in the chat!"* Then have half the room Ctrl-C and watch the requests keep
> flowing.

## Notes

- Responders are **plain NATS** on the wire — no agent SDK in the protocol
  path. They resolve the connection like every example in this repo
  (`NATS_CONTEXT` → `NATS_URL` → localhost), so they work against a
  creds-secured server with the same env vars as the agents.
- The agent does a **single round** of tool calls (call tools, then answer) —
  enough to show the pattern; multi-step agentic loops are out of scope here.
- The local Ollama model must be **tool-capable** (e.g. `llama3.1:8b`); some
  small models won't emit tool calls reliably.
