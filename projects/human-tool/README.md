# Project · human-tool — the tool is a person

> In [`tool-calling`](../tool-calling) you saw that a tool's whole body is one
> `nc.request(subject)`, answered by a program in any language. Here's the
> punchline: **nothing in that contract says the responder has to be
> software.** This agent's `ask_expert` tool sends a NATS request — and a
> *human* answers it from a terminal, live. Decoupling tool *calls* from tool
> *execution* doesn't get more vivid than this.

```
you ──prompt──▶ agent (LLM) ──ask_expert──▶ nc.request("tools.expert.<you>") ──▶ 🧑 a human typing
```

## TL;DR

Two terminals, same NATS (your context is fine):

```sh
# terminal 1 — the agent (needs an LLM: OPENROUTER_API_KEY, or local Ollama):
cd typescript && npm install && npm start
#   …it prints your personal expert subject, e.g. tools.expert.alice

# terminal 2 — YOU are the tool. Type an answer, keep it ready:
nats reply 'tools.expert.alice' 'Forty-two, obviously.'

# terminal 3 (or the web UI) — prompt the agent:
cd ../../typescript/client/02-prompt-text && npm install \
  && npm start -- "Please ask the expert: what is the answer to everything?"
```

The agent pauses, your `nats reply` terminal fires, and your words come back
through the LLM, quoted and credited. **You were the tool.**

> 🎤 **Live-session tip:** the agent waits **15 seconds** for the human (vs.
> the 5s machine responders get). Have your `nats reply …` line *typed and
> ready* before the prompt goes out — then you only press **Enter**. Note that
> `nats reply` keeps answering until you Ctrl-C it: leave it running and it
> serves every question; restart it with new text to change your answer.

## What this shows

- **A tool call is just a NATS request** — so the "tool" can be a calculator,
  a Go service, a system three datacenters away… or a person
- **Human-in-the-loop, for free.** No webhook, no UI, no queue infrastructure:
  request/reply *is* the escalation path
- **Graceful timeout.** If no human answers within `EXPERT_TIMEOUT_S`, the tool
  returns a "nobody picked up" result and the LLM says so honestly — a slow
  human is a teaching moment, not a crash
- **Per-owner subjects.** The expert line is `tools.expert.<owner>`, so on a
  shared server every participant's agent has their *own* human — and you can
  deliberately answer a **neighbor's** line, becoming the brain behind *their*
  agent

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder (`typescript/`).
- **A NATS server** — local, or a shared one (synadia-cloud) via `NATS_CONTEXT`.
- **A tool-capable LLM** — an `OPENROUTER_API_KEY`, or a local
  [Ollama](https://ollama.com) with e.g. `llama3.1:8b`.
- The **[`nats` CLI](https://github.com/nats-io/natscli)** for the human side.

## Configuration

| Variable                                  | Default                          | Purpose |
| ----------------------------------------- | -------------------------------- | ------- |
| `EXPERT_TIMEOUT_S`                        | `15`                             | How long the tool waits for the human (seconds). Raise it for relaxed typists. |
| `NATS_CONTEXT` / `NATS_URL`               | localhost                        | NATS connection (see [repo README](../../README.md#environment-variables)). |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME`    | `$USER` / `main`                 | Agent identity — the owner is also baked into the expert subject. |
| `NATS_AGENT_HEARTBEAT_INTERVAL`           | `30`                             | Heartbeat cadence (seconds). |
| `OLLAMA_URL` / `OLLAMA_MODEL`             | localhost / `llama3.1:8b`        | Ollama backend (must be tool-capable). |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | _(unset)_ / `openai/gpt-4o-mini` | OpenRouter backend. |

## Run

See the TL;DR. Good prompts to try (anything that *needs* a human works):

1. `"Ask the expert: what's the mood in the room right now?"`
2. `"Consult the expert on whether we should take a coffee break."`
3. `"What's the weather like where the expert is sitting?"`
4. `"Ask the expert for one piece of advice for new NATS users."`

And the failure path is worth demoing on purpose: prompt it with **no**
`nats reply` running, count to 15, and watch the agent admit the expert was
unavailable and answer alone.

## How it works

1. [`agent.ts`](typescript/agent.ts) defines one `Tool`, `ask_expert`, whose
   `run` is `nc.request("tools.expert.<owner>", question, { timeout: 15_000 })`
   — identical in shape to every tool in `projects/tool-calling`, just slower
   and warmer on the other end. On timeout it returns a "did not answer"
   result instead of throwing, so the LLM can react.
2. [`llm-multitool.ts`](typescript/llm-multitool.ts) is copied forward from
   `tool-calling/02-multi-tool`; only its system prompt changed — it now tells
   the model to *prefer asking the human over guessing* and to quote them
   faithfully.
3. `nats reply` is a complete, production-grade tool backend in one shell
   command. That's the point.

## Next

- [`../crowd-poll`](../crowd-poll) — one human answering is nice; **a whole
  room** answering at once is better (scatter-gather)
- [`../tool-calling`](../tool-calling) — the machine-backed tools this project
  riffs on, including the queue-group **responder fleet**
