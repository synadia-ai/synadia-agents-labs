# 01 · Discover (TypeScript)

> List every agent reachable on the NATS system and print what each one
> advertises. The caller-side "hello world" and a quick sanity check for a new
> environment.

## What this shows

- Constructing the caller API: `new Agents({ nc })` from `@synadia-ai/agents`
- `agents.discover()` — asking the bus which agents are present
- Reading an agent's advertised metadata (subjects, protocol version, limits)

## Prerequisites

- **Node 20+** (or Bun). Self-contained folder.
- **A NATS server** — local by default, or point it anywhere with the variables
  below.
- **At least one agent running**, or discovery finds nothing. The easiest is
  [`../../agent/01-echo`](../../agent/01-echo) — start it in another terminal first.

## Configuration

All configuration is via environment variables; none are required. The names are
the same across every example — full list in the
[repo README](../../../README.md#environment-variables). This example reads:

| Variable       | Default                 | Purpose |
| -------------- | ----------------------- | ------- |
| `NATS_CONTEXT` | _(unset)_               | Connect via a named [NATS CLI context](https://docs.nats.io/using-nats/nats-tools/nats_cli/nats_contexts). Wins when set. |
| `NATS_URL`     | `nats://127.0.0.1:4222` | Connect via a raw URL; credentials in the userinfo are honored. |

```sh
# discover agents on a synadia-cloud context:
NATS_CONTEXT=synadia-cloud npm start
```

## Run

```sh
# Terminal 1 — an agent to discover (if you don't already have one):
cd ../../agent/01-echo && npm install && npm start

# Terminal 2 — this client:
npm install      # or: bun install
npm start        # or: bun client.ts
```

Expected (with the echo agent running):

```
found 1 agent(s):

  echo/<you>/main
    instance_id:      ...
    protocol_version: 0.3
    version:          ...
    description:      Echo agent — replies with the prompt prefixed by 'echo: '
    prompt subject:   agents.prompt.echo.<you>.main
    max_payload:      ...
    attachments_ok:   ...
```

If you see `no agents found`, start an agent first.

## How it works

1. **Connect** to NATS (context → URL → localhost).
2. **`new Agents({ nc })`** creates the caller-side client.
3. **`agents.discover()`** returns one entry per reachable agent; we print the
   metadata each advertises — including the `prompt subject` you'd send to.
4. **Clean up** — `agents.close()` then `nc.close()`.

## Next

- [`../02-prompt-text`](../02-prompt-text) — actually prompt an agent and stream the reply
- agent side: [`../../agent/01-echo`](../../agent/01-echo) — the agent you just discovered
