# 05 · System-prompt agent (TypeScript)

> [`04-llm-combined`](../04-llm-combined) plus exactly **one idea**: a **system
> prompt**. Edit one string and the same agent becomes a pirate, a poet, or a
> support rep — the protocol side doesn't change at all. This is where an agent
> stops being "an LLM on NATS" and starts being *your* agent.

## TL;DR

```sh
npm install
npm start                       # friendly default persona
# …or pick a persona without touching the code:
AGENT_SYSTEM_PROMPT="You are a pirate. Answer everything in pirate speak." npm start
```

Then prompt it like any other agent — its subject is
`agents.prompt.persona.${NATS_AGENT_OWNER:-$USER}.main`.

## What this shows

- A **system message** rides in front of every user prompt — one line in the
  handler, and the agent has a personality, a role, and rules
- The persona is **advertised in the agent's description**, so discovery (and
  the agent web UI) shows who's who at a glance
- Everything else — `llm.ts`, the service shape, the subjects — is unchanged
  from `04-llm-combined`

> **Workshop favorite:** everyone runs this with their own `NATS_AGENT_OWNER`
> and their own one-line persona, and the room fills with distinct agents. They
> also make great interview subjects for
> [`projects/agent-of-agents`](../../../projects/agent-of-agents).

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **Either** a running [Ollama](https://ollama.com) **or** an
  [OpenRouter API key](https://openrouter.ai/keys).

## Configuration

| Variable                                  | Default                          | Purpose |
| ----------------------------------------- | -------------------------------- | ------- |
| `AGENT_SYSTEM_PROMPT`                     | a friendly assistant             | The persona. Overrides the `SYSTEM_PROMPT` constant in `agent.ts` — but editing the constant is the point of the exercise. |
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

Try the difference live: prompt it, stop it, change one line, start it again —

```sh
cd ../../client/02-prompt-text && npm install
npm start -- "Explain NATS subjects in one sentence."
# → a friendly one-liner

# now edit SYSTEM_PROMPT in agent.ts to the pirate line, restart the agent…
npm start -- "Explain NATS subjects in one sentence."
# → "Arr! A subject be the name o' the channel yer message sails on, matey!"
```

## How it works

- `SYSTEM_PROMPT` is a constant at the top of [`agent.ts`](agent.ts)
  (`AGENT_SYSTEM_PROMPT` overrides it for no-edit experiments).
- The `onPrompt` handler from 04 gains one element:
  `[{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: prompt }]`.
- [`llm.ts`](llm.ts) is **byte-for-byte** `04-llm-combined`'s — a system prompt
  is just another chat message, so the model client needs no change.
- The persona is baked into the service `description`, so
  `client/01-discover` and the web UI display it.

## Next

- [`../06-chat-agent`](../06-chat-agent) — same idea **plus memory**: the agent
  accumulates conversation turns
- [`../../../projects/agent-of-agents`](../../../projects/agent-of-agents) — a
  reporter agent that discovers and interviews your personas
