# 06 · Chat — interactive multi-turn REPL (TypeScript)

> A tiny chat loop over one agent: type a line, watch the reply stream back, type
> another. One connection, one agent, many `prompt()` calls — and because
> **one chat = one session = one subject**, the turns read as a real
> conversation. Counterpart to [`python/client/06-chat`](../../../python/client/06-chat).

## What this shows

- A multi-turn REPL built on the same `agent.prompt(text)` you met in
  [`02-prompt-text`](../02-prompt-text) — just called in a loop
- Why repeated prompts to one agent form a conversation: under v0.3 the 5th
  subject token **is** the session, so a stateful agent (e.g.
  [`reference-agent`](../../agent/reference-agent)) remembers earlier turns
- Slash commands and clean exit, with **zero UI dependencies** (Node's built-in
  `readline`)

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** (see Configuration).
- **An agent running** — for the "it remembers" effect use
  [`../../agent/reference-agent`](../../agent/reference-agent); any agent works.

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
npm start
```

Against the reference agent (which remembers recent turns):

```
chatting with reference/<you>/main
commands:  /help · /clear · /quit  (also /q, /exit, or Ctrl-D)

❯ hello
echo: hello
❯ what did I just say?
echo: what did I just say? (turn 2; you previously said: "hello")
❯ /quit
chat ended — 2 turn(s).
```

## How it works

1. **Connect** (context → URL → localhost), `new Agents({ nc })`, `discover()`,
   take the first agent.
2. **Loop**: read a line with `readline`; `/`-prefixed lines are commands,
   everything else is a prompt.
3. **Each prompt** calls `agent.prompt(line)` and streams `response` chunks to
   stdout. A mid-stream `query` is auto-answered `"ok"` so the turn can finish
   (for real query handling, see [`../04-query-reply`](../04-query-reply)).

## Next

- [`../04-query-reply`](../04-query-reply) — answer an agent's mid-stream questions
- [`../../agent/reference-agent`](../../agent/reference-agent) — the stateful agent that makes the chat feel alive
