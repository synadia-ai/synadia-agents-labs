# 06 · Chat agent (TypeScript)

> [`05-system-prompt`](../05-system-prompt) plus exactly **one idea**: the
> conversation **accumulates**. Each prompt is answered with the full history in
> context, so *"and what did I ask you before?"* actually works. Pair it with
> [`client/06-chat`](../../client/06-chat) — that REPL strings prompts into a
> conversation, and this is the agent that genuinely remembers it.

## TL;DR

```sh
npm install
npm start
```

Then, from another terminal, chat with it:

```sh
cd ../../client/06-chat && npm install && npm start
❯ My name is Ada and I love trains.
❯ What do I love?            # → "Trains!" — it remembered
```

## What this shows

- **Multi-turn memory in ~6 lines**: prepend the history, stream the reply,
  append the exchange — `[system, …history, user]` every turn
- A **bounded** history (`MAX_EXCHANGES`) so a long-running agent doesn't grow
  its model context forever
- The protocol didn't change: each turn is still an ordinary prompt → streamed
  reply; the *agent* chooses to remember

## One history, shared — on purpose

This example keeps a **single history per running process**: everyone who prompts
this agent joins the **same conversation**. On a shared server you can feel
that — ask a colleague's chat agent *"what were we talking about?"* and it
answers with someone else's topic. That's a deliberate simplification (and a
fun demo); per-session histories are the natural next step, left out to keep
this example small. Restarting the agent clears the memory — for memory that
*survives* restarts, see
[`projects/tool-calling/04-memory`](../../../projects/tool-calling) (JetStream
KV).

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **Either** a running [Ollama](https://ollama.com) **or** an
  [OpenRouter API key](https://openrouter.ai/keys).

## Configuration

| Variable                                  | Default                          | Purpose |
| ----------------------------------------- | -------------------------------- | ------- |
| `AGENT_SYSTEM_PROMPT`                     | a friendly assistant             | The persona (same as `05-system-prompt`). |
| `NATS_CONTEXT` / `NATS_URL`               | localhost                        | NATS connection (see [repo README](../../../README.md#environment-variables)). |
| `NATS_AGENT_OWNER` / `NATS_AGENT_NAME`    | `$USER` / `main`                 | Agent identity in the subject. |
| `NATS_AGENT_HEARTBEAT_INTERVAL`           | `30`                             | Heartbeat cadence (seconds). |
| `OLLAMA_URL` / `OLLAMA_MODEL`             | localhost / `llama3.2`           | Ollama backend (used when no OpenRouter key). |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | _(unset)_ / `openai/gpt-4o-mini` | OpenRouter backend (used when the key is set). |

## Run

```sh
npm install
npm start
```

Its subject is `agents.prompt.chat.${NATS_AGENT_OWNER:-$USER}.main` — any
client (or the `nats` CLI, or the web UI) can talk to it; the REPL in
`client/06-chat` is just the most natural fit.

## How it works

1. `history` is a plain in-memory `ChatMessage[]`.
2. `onPrompt` sends `[{system}, …history, {user: prompt}]` to
   `llm.chatStream(...)`, streaming tokens to the caller **and** collecting
   them into `reply`.
3. When the stream ends, the `user`/`assistant` pair is appended; the oldest
   pair is dropped once `MAX_EXCHANGES` is exceeded.
4. [`llm.ts`](llm.ts) is **byte-for-byte** `04-llm-combined`'s —
   `chatStream(messages)` already takes a whole conversation.

## Next

- [`../../client/06-chat`](../../client/06-chat) — the interactive REPL made
  for this agent
- [`../../../projects/tool-calling`](../../../projects/tool-calling) — tools
  (and, in `04-memory`, persistence that survives restarts)
