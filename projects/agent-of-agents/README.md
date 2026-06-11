# Project · agent-of-agents — a reporter that interviews other agents

> Every agent in this repo *answers* prompts. This one also **sends** them. The
> reporter's two tools are the **caller SDK itself** — `list_agents` wraps
> discovery, `ask_agent` wraps `prompt()` — so "agents calling agents" turns
> out to need no orchestration framework at all: it's the same two calls every
> client in this repo makes, made *from inside* an agent. That's how well the
> protocol composes.

```
you ──prompt──▶ reporter ──list_agents──▶ discovery
                        ──ask_agent────▶ persona/alice/main  ──▶ "Arr, I be a pirate!"
                        ──ask_agent────▶ persona/bob/main    ──▶ "An agent? Haiku says…"
                        ◀── files a report quoting them all
```

## TL;DR

```sh
# 0. you need agents worth interviewing — best: several people running
#    typescript/agent/05-system-prompt, each with their own persona

# 1. the reporter (needs an LLM: OPENROUTER_API_KEY, or local Ollama):
cd typescript && npm install && npm start

# 2. prompt it:
cd ../../typescript/client/02-prompt-text && npm install \
  && npm start -- "Who is online right now? Interview three of them about who they are, and file a short report."
```

The reporter's console logs every interview as it happens — keep it visible;
that's the demo.

## Prompts that work well

1. `"List every agent that's online right now and tell me what kinds you see."`
2. `"Interview three different agents about who they are. Quote them, name who said what, and file a short report."`
3. `"Ask echo/<owner>/main something and explain what kind of agent it must be, judging by the reply."`
4. `"Survey the persona agents: ask each for a one-line motto, then rank the mottos."`

## What this shows

- **Composition for free.** Because agents are addressable NATS services with
  uniform discovery, an agent can be a *client* of other agents with zero
  extra infrastructure — `discover()` + `prompt()`, used as LLM tools
- **One connection, both roles.** The process hosts an `AgentService` *and* an
  `Agents` caller over the same `nc` — it serves the network it consumes
- **The multi-step tool loop earning its keep**: list (one call), choose,
  interview several (one call each), then write — exactly the
  [`tool-calling/03-tool-loop`](../tool-calling) pattern with the network as
  the tool
- **A guard worth reading:** the reporter refuses to interview *itself* —
  prompting yourself while you're busy answering a prompt is a deadlock with
  extra steps

> ⚠️ **Heads-up:** this is a fun, instructive pattern — and deliberately
> minimal. Real agent-to-agent workflows (delegation, sessions, capability
> negotiation) are an evolving part of the Synadia agent protocol; treat this
> project as a taste of how naturally the pieces compose, not as the blessed
> A2A architecture.

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder (`typescript/`).
- **A NATS server with other agents on it** — any rung of the agent ladder
  works as an interviewee; persona agents
  ([`typescript/agent/05-system-prompt`](../../typescript/agent/05-system-prompt))
  are the most entertaining.
- **A tool-capable LLM** — an `OPENROUTER_API_KEY`, or a local
  [Ollama](https://ollama.com) with a capable model (multi-step tool use:
  `gpt-oss` class works; small models struggle).

## Configuration

| Variable                                  | Default                          | Purpose |
| ----------------------------------------- | -------------------------------- | ------- |
| `NATS_CONTEXT` / `NATS_URL`               | localhost                        | NATS connection (see [repo README](../../README.md#environment-variables)). |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME`    | `$USER` / `main`                 | The reporter's identity. |
| `NATS_AGENT_HEARTBEAT_INTERVAL`           | `30`                             | Heartbeat cadence (seconds). |
| `OLLAMA_URL` / `OLLAMA_MODEL`             | localhost / `llama3.1:8b`        | Ollama backend (use a capable, tool-strong model). |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | _(unset)_ / `openai/gpt-4o-mini` | OpenRouter backend. |

## How it works

1. [`agent.ts`](typescript/agent.ts) builds two `Tool`s around one
   `Agents` instance: `list_agents` formats `discover()` as
   `agent/owner/name — description` lines (marking the reporter itself
   *do-not-interview*); `ask_agent` re-discovers, finds the target triple,
   streams `target.prompt(question)` to completion, and returns the collected
   text (truncated to ~1500 chars so interviews don't flood the model).
2. Interviewees that ask a clarifying question mid-stream get a safe `"ok"`
   (the same convention as [`client/06-chat`](../../typescript/client/06-chat)).
3. [`llm-multitool.ts`](typescript/llm-multitool.ts) is copied forward from
   `tool-calling/03-tool-loop` — the multi-step loop — with a reporter system
   prompt and a raised `MAX_STEPS` (a round of interviews is several calls).
4. Interview latency is real: each `ask_agent` waits for a whole LLM-backed
   agent to answer. A three-interview report takes ~half a minute. That's not
   slowness, that's journalism.

## Next

- [`../../typescript/agent/05-system-prompt`](../../typescript/agent/05-system-prompt)
  — populate the room with personalities worth quoting
- [`../crowd-poll`](../crowd-poll) — the human equivalent: scatter-gather a
  room of people instead of interviewing agents one by one
