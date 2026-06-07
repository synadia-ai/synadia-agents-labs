# 02 · Prompt — text (TypeScript)

> Send a prompt to an agent and stream its reply to your terminal, chunk by
> chunk. The caller-side counterpart to an agent's `onPrompt`.

## What this shows

- `agent.prompt(text)` and iterating the streamed response
- The chunk types you get back: `response` (text) and `status` (`done` ends it)
- Picking the first discovered agent

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **An agent running** — e.g. [`../../agent/01-echo`](../../agent/01-echo) in another terminal.

## Configuration

Environment variables, none required — full list in the
[repo README](../../../README.md#environment-variables). This example reads:

| Variable       | Default                 | Purpose |
| -------------- | ----------------------- | ------- |
| `NATS_CONTEXT` | _(unset)_               | Connect via a named NATS CLI context (wins when set). |
| `NATS_URL`     | `nats://127.0.0.1:4222` | Connect via a raw URL (credentials in userinfo honored). |

## Run

```sh
npm install
npm start                              # prompts "hello"
npm start -- "say hi in five words"    # your own prompt
```

Against the echo agent:

```
prompting echo/<you>/main:

echo: say hi in five words
```

## How it works

1. **Connect** (context → URL → localhost) and `new Agents({ nc })`.
2. **`agents.discover()`** → take the first agent.
3. **`agent.prompt(text)`** returns an async iterator of typed chunks; write
   each `response` chunk and stop when `status` is `done`.

## Next

- [`../03-prompt-attachment`](../03-prompt-attachment) — send a file with the prompt
- [`../01-discover`](../01-discover) — list agents before prompting
