# 06 · Chat — interactive multi-turn REPL (Python)

> A tiny chat loop over one agent: type a line, watch the reply stream back, type
> another. One connection, one agent, many `prompt()` calls — and because
> **one chat = one session = one subject**, the turns read as a real
> conversation. Python mirror of
> [`typescript/client/06-chat`](../../../typescript/client/06-chat).

## What this shows

- A multi-turn REPL built on the same `agent.prompt(text)` you met in
  [`02-prompt-text`](../02-prompt-text) — just called in a loop
- Why repeated prompts to one agent form a conversation: under v0.3 the 5th
  subject token **is** the session, so a stateful agent (e.g.
  [`reference-agent`](../../agent/reference-agent)) remembers earlier turns
- Slash commands and clean exit, with **zero UI dependencies** (the standard
  library's `readline` gives arrow-key history)

## Prerequisites

- **[uv](https://docs.astral.sh/uv/)** (Python 3.11+). Self-contained folder.
- **A NATS server** (see Configuration).
- **An agent running** — for the "it remembers" effect use
  [`../../agent/reference-agent`](../../agent/reference-agent); any agent works.

## Configuration

Environment variables, none required — full list in the
[repo README](../../../README.md#environment-variables): `NATS_CONTEXT`, `NATS_URL`.

## Run

```sh
uv run python client.py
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

1. **Connect** (context → URL → localhost), `Agents(nc=nc)`, `discover()`, take
   the first agent.
2. **Loop**: read a line with `input()` (off the event loop via
   `asyncio.to_thread`); `/`-prefixed lines are commands, everything else is a
   prompt.
3. **Each prompt** calls `agent.prompt(line)` and streams `ResponseChunk`s to
   stdout. A mid-stream `Query` is auto-answered `"ok"` so the turn can finish
   (for real query handling, see [`../04-query-reply`](../04-query-reply)).

## Next

- [`../04-query-reply`](../04-query-reply) — answer an agent's mid-stream questions
- [`../../agent/reference-agent`](../../agent/reference-agent) — the stateful agent that makes the chat feel alive
