# Project · crowd-poll — one tool call, a whole room of answers

> [`human-tool`](../human-tool) made **one person** a tool. This project makes
> **the whole room** a tool: the agent's `ask_the_room` tool does a NATS
> **scatter-gather** (`requestMany`) on a shared subject, collects every human
> answer that arrives within 10 seconds, and hands the pile to the LLM to
> summarize. Thirty-five people, one tool call, one delightful answer.

```
agent ──ask_the_room──▶ requestMany("room.poll") ──▶ 🧑🧑🧑…  (every `nats reply` answers)
                                   ◀── 35 replies ──┘
```

## TL;DR

**Joining the room** is one command (your NATS context, any terminal):

```sh
nats reply --queue '' 'room.poll' 'Berlin, coffee, team Vim'
```

> The `--queue ''` is **load-bearing**: by default `nats reply` joins a queue
> group, and queue-group members *load-balance* — only one of you would answer
> each poll. Empty queue = plain subscriber = the **whole room** answers. (The
> responder fleet in [`tool-calling`](../tool-calling) is the same mechanism
> switched **on** on purpose — fleet vs. crowd is one flag.)

**Running the poll** (usually one person — the presenter):

```sh
cd typescript && npm install && npm start     # needs an LLM (OpenRouter key or Ollama)
# then prompt it, e.g.:
cd ../../typescript/client/02-prompt-text && npm install \
  && npm start -- "Ask the room where everyone is joining from today, and summarize the geography."
```

> 🎤 **Live-session tips**
>
> - The poll collects for **10 seconds**. Have your
>   `nats reply --queue '' 'room.poll' '…'` line **typed and ready** before the
>   poll goes out — then you only press **Enter** when the presenter says go.
> - `nats reply` keeps answering until you **Ctrl-C** it. So between questions:
>   Ctrl-C, edit your answer text, run it again. (Leaving the old one running is
>   also fine — you'll just give the same answer to every poll, which has its
>   own comedy value.)
> - Your answer can be anything — honest, funny, or both. Short answers
>   summarize best.

## Presenter prompts — a ready-made set

The agent polls whenever the prompt asks for the room's input. Prompts that
work well, in escalating order of fun:

1. `"Ask the room where in the world everyone is joining from today, and summarize the geography."`
2. `"Poll the room: coffee or tea? Declare a winner with appropriate drama."`
3. `"Ask the room: tabs or spaces? Settle this debate once and for all."`
4. `"Ask the room what their favorite programming language is, then gently roast the most popular answer."`
5. `"Ask the room: in exactly one word, how does AI make you feel? Find the theme."`
6. `"Ask the room for the weirdest bug they ever debugged. Pick a winner and award an imaginary trophy."`

Between each: give the room ~5 seconds to re-arm their `nats reply` with a new
answer, then fire the next prompt.

## What this shows

- **Scatter-gather as a tool.** `requestMany` publishes once and collects many
  replies — a core NATS pattern, surfaced as a single LLM tool
- **The subject is shared on purpose.** Unlike `human-tool`'s per-owner expert
  line, `room.poll` is one room for everyone — any participant can also run the
  pollster and poll the others
- **LLM as aggregator.** The model receives N raw one-liners and produces the
  count, the trends, and the best outlier — summarization is where an LLM
  genuinely earns its keep in this pipeline
- **Graceful empty room.** Zero replies is a valid tool result, not an error

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder (`typescript/`).
- **A NATS server** shared with the people you're polling (synadia-cloud via
  `NATS_CONTEXT` is the natural fit).
- **A tool-capable LLM** — an `OPENROUTER_API_KEY`, or a local
  [Ollama](https://ollama.com) with e.g. `llama3.1:8b`.
- The **[`nats` CLI](https://github.com/nats-io/natscli)** for everyone
  answering.

## Configuration

| Variable                                  | Default                          | Purpose |
| ----------------------------------------- | -------------------------------- | ------- |
| `POLL_SUBJECT`                            | `room.poll`                      | The shared room subject. Change it to run parallel rooms. |
| `POLL_WINDOW_S`                           | `10`                             | How long one poll collects answers (seconds). |
| `NATS_CONTEXT` / `NATS_URL`               | localhost                        | NATS connection (see [repo README](../../README.md#environment-variables)). |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME`    | `$USER` / `main`                 | Agent identity. |
| `NATS_AGENT_HEARTBEAT_INTERVAL`           | `30`                             | Heartbeat cadence (seconds). |
| `OLLAMA_URL` / `OLLAMA_MODEL`             | localhost / `llama3.1:8b`        | Ollama backend (must be tool-capable). |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | _(unset)_ / `openai/gpt-4o-mini` | OpenRouter backend. |

## How it works

1. [`agent.ts`](typescript/agent.ts) defines `ask_the_room`, whose `run` is
   `nc.requestMany(POLL_SUBJECT, question, { strategy: "timer", maxWait: 10_000 })`
   — the `"timer"` strategy keeps collecting until the window closes instead of
   stopping at the first reply. Every reply (capped at 500) becomes one bullet
   in the tool result.
2. Every `nats reply --queue '' 'room.poll' '…'` is a full-fledged responder:
   NATS delivers the question to **all** of them, and each reply finds its way
   back to the one requestor. No registration, no list of participants —
   whoever is listening *is* the room. (Without `--queue ''` the repliers
   would form a queue group and load-balance — one answer per poll instead of
   a roomful.)
3. [`llm-multitool.ts`](typescript/llm-multitool.ts) is copied forward from
   `tool-calling/02-multi-tool`; its system prompt now casts the model as a
   live-event pollster: count, summarize, surface the funniest outlier.
4. The agent's console logs each answer as it lands — worth keeping on screen
   while the window runs.

## Next

- [`../human-tool`](../human-tool) — the single-human version of this idea,
  with a per-owner subject
- [`../agent-of-agents`](../agent-of-agents) — stop polling humans and start
  interviewing *agents*
- Replace a human: write a 10-line `responder.ts` that answers `room.poll`
  programmatically — the agent can't tell the difference, which is the whole
  point of this repo
