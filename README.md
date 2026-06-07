# synadia-agents-labs

Hands-on, runnable examples for the **Synadia Agent Protocol for NATS** — learn
the SDKs by reading and running small, self-contained programs.

This repo is **courseware**: it accompanies Synadia workshops and trainings, and
it also stands on its own as a self-study ground. It is deliberately
**independent** of the SDK source — every example pins the **published** SDK
packages from npm / PyPI, so nothing here depends on a local checkout.

> The protocol **spec** lives in
> [`synadia-ai/synadia-agent-sdk-docs`](https://github.com/synadia-ai/synadia-agent-sdk-docs).
> That's the source of truth for wire shape; these labs show how to *use* it.

## What's inside

```
synadia-agents-labs/
├── typescript/
│   ├── client/                  # caller side — programs that USE agents
│   │   ├── 01-discover/         ✅ find agents on the bus
│   │   ├── 02-prompt-text/      ✅ stream a text reply
│   │   ├── 03-prompt-attachment/✅ send a file with a prompt
│   │   ├── 04-query-reply/      ✅ answer an agent's mid-stream question
│   │   └── 05-liveness/         ✅ watch agent heartbeats
│   └── agent/                   # host side — programs that ARE agents
│       ├── 01-echo/             ✅ the smallest possible agent
│       ├── 02-llm-ollama/       ✅ answer with a local LLM (Ollama)
│       ├── 03-llm-openrouter/   ✅ answer with a hosted LLM (OpenRouter)
│       ├── 04-llm-combined/     ✅ Ollama OR OpenRouter — the reusable base
│       └── reference-agent/     ✅ spec reference agent (a target for clients)
├── python/                      🚧 full parity with the TypeScript ladder
├── projects/                    # bigger, self-contained, sometimes multi-language
│   ├── tool-calling/            ✅ tools over NATS: calc/time/weather/inventory/KV-memory; single·multi·loop
│   └── edge-sensor/             ✅ cross-domain tool call (TS agent + Go bridge + mock)
├── infra/                       🚧 one-command local NATS + LLM
└── docs/                        🚧 protocol primer & deeper guides
```

✅ available today · 🚧 planned

## How it's organized

- **`typescript/` and `python/`** — the **ladder**: small, single-language
  lessons, split by protocol role into `client/` (callers) and `agent/` (hosts).
  Start here.
- **`projects/`** — bigger, self-contained demos that combine pieces, sometimes
  across languages (e.g. an agent whose tool is answered by a Go program).
- **`infra/`** — *(coming)* a one-command local environment (NATS + an LLM) so
  the LLM examples run with zero external setup.

## Conventions (read once)

These shape every folder:

1. **Every example is self-contained.** Its own `package.json` /
   `pyproject.toml`, its own README, all of its code in the folder. Copy one
   example out of this repo and it still runs. We accept a little duplication as
   the price of clarity — you can always see *exactly* what an example uses.
2. **Pinned, published SDKs.** Examples depend on `@synadia-ai/agents` &
   friends from npm — never a relative path back to the SDK source. (Current
   pin: `^0.5.2`.)
3. **Role-based filenames.** The runnable file is named for its protocol role:
   `agent.ts` (a host), `client.ts` (a caller), later `responder.ts` (a
   plain-NATS tool backend). Open the file whose name matches what you're
   learning.
4. **Connection resolution is identical everywhere**, in precedence order:
   1. `NATS_CONTEXT` — a [NATS CLI context](https://docs.nats.io/using-nats/nats-tools/nats_cli) name
   2. `NATS_URL` — a raw URL (credentials in the userinfo are honored)
   3. `nats://127.0.0.1:4222` — localhost fallback
5. **Clients and agents are decoupled.** Any client works against any agent —
   that's what discovery is *for*. The READMEs tell you which agent to start in
   another terminal; nothing is wired together in code.
6. **Reuse is copy-forward.** When a later example builds on an earlier one
   (e.g. the tool-calling agent builds on the combined-LLM agent), it carries
   its *own copy* of the shared file with a note pointing back. Locality beats
   DRY in a teaching repo: one folder, one complete program to read.

## Environment variables

Configuration is by environment variable. Our connection and agent variables
share a **`NATS_` prefix**; third-party tool variables (Ollama, OpenRouter) keep
their **conventional, un-prefixed names** so they interoperate with whatever you
already have configured. Nothing is required — the defaults connect to a local
server. Each example's README lists the subset it reads.

**Connection** — every example:

| Variable       | Default                 | Purpose |
| -------------- | ----------------------- | ------- |
| `NATS_CONTEXT` | _(unset)_               | Connect via a named [NATS CLI context](https://docs.nats.io/using-nats/nats-tools/nats_cli/nats_contexts). Takes precedence when set. |
| `NATS_URL`     | `nats://127.0.0.1:4222` | Connect via a raw URL; credentials in the userinfo (`nats://user:pass@host`) are honored. Used when `NATS_CONTEXT` is unset. |

**Agent identity & heartbeat** — agent examples. The subject is `agents.prompt.<agent>.<owner>.<name>`:

| Variable                        | Default                    | Purpose |
| ------------------------------- | -------------------------- | ------- |
| `NATS_AGENT_OWNER`              | your `$USER` (else `anon`) | The `owner` token — set it so several people running the same example against one server don't collide. |
| `NATS_AGENT_NAME`               | `main`                     | The instance `name` token — give each instance a different name to run several at once. |
| `NATS_AGENT_HEARTBEAT_INTERVAL` | `30`                       | Heartbeat cadence in **seconds** (the SDK/spec default is 30). Lower it (e.g. `2`) for a livelier `05-liveness` demo. |

The `<agent>` token (e.g. `echo`) is fixed per example; it's what the example *is*.

**LLM backend** — the LLM-powered agent examples (`02-llm-*` onward). These keep
their conventional, un-prefixed names:

| Variable             | Default                  | Purpose |
| -------------------- | ------------------------ | ------- |
| `OLLAMA_URL`         | `http://localhost:11434` | Base URL of a local [Ollama](https://ollama.com). |
| `OLLAMA_MODEL`       | _(per example)_          | Ollama model name. |
| `OPENROUTER_API_KEY` | _(unset)_                | API key for [OpenRouter](https://openrouter.ai) — required by the OpenRouter examples. |
| `OPENROUTER_MODEL`   | _(per example)_          | OpenRouter model name. |

## Prerequisites

- **Node.js 20+** — examples run via [`tsx`](https://github.com/privatenumber/tsx).
  **Bun** also works (`bun agent.ts`).
- **A NATS server to connect to.** Any of: a `nats` CLI context, a URL (e.g.
  NGS / synadia-cloud), or a local `nats-server` on `127.0.0.1:4222`.
- The **[`nats` CLI](https://github.com/nats-io/natscli)** is handy for poking
  at agents directly.
- LLM examples additionally need **Ollama** (local) and/or an **OpenRouter API
  key** — documented per example.

## Quickstart

Run your first agent and discover it — two terminals:

```sh
# Terminal 1 — start the echo agent
cd typescript/agent/01-echo
npm install && npm start
# → echo agent listening on agents.prompt.echo.<you>.main

# Terminal 2 — discover what's on the bus
cd typescript/client/01-discover
npm install && npm start
# → found 1 agent(s):  echo/<you>/main ...
```

Both default to `nats://127.0.0.1:4222`; set `NATS_CONTEXT` or `NATS_URL` to
point elsewhere (e.g. your synadia-cloud context).

## License

[Apache-2.0](LICENSE).
