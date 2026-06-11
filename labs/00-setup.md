# Lab 00 · Setup

> Goal: a working toolchain, a NATS connection to the shared workshop server,
> and your environment in one sourceable file.
>
> 🐍 *Prefer Python? Follow [Lab 00 · Python track](00-setup-python.md)
> instead — same connection, `uv` instead of npm.*

## You need

- **git**, **Node 20+** (or **Bun**), and the
  [`nats` CLI](https://github.com/nats-io/natscli)
  (e.g. `brew install nats-io/nats-tools/nats`)
- No local toolchain? The repo ships a **Docker dev container** with everything
  preinstalled (Node, Bun, Go, nats CLI) — see [`infra/README.md`](../infra/README.md).
  Ideally built *before* the workshop; put the workshop `.creds` file inside the repo
  folder so the container can see it (the repo folder is what gets mounted).

## 1 · Clone and enter the repo

```sh
git clone https://github.com/synadia-ai/synadia-agents-labs.git
cd synadia-agents-labs
```

## 2 · Verify the toolchain, warm the package cache

This *first* install fetches the packages — every later install today takes
seconds:

```sh
cd typescript/agent/01-echo && npm install && cd ../../..
```

(Prefer Bun? `bun install` works too — and later, `bun agent.ts` runs any
example directly.)

## 3 · Save the workshop NATS context

Everyone shares **one** workshop `.creds` file (in a workshop: it comes from
the instructor, via the chat). What separates you from the rest of the room is
your *handle* in the next step — not the account. Adjust the path:

```sh
nats context save workshop --server tls://connect.ngs.global --creds ~/Downloads/workshop.creds
nats context select workshop
```

## 4 · Create your env file

Edit the `<...>` values first — in a workshop, the key and model are posted in
the chat. Your handle: lowercase, no spaces, unique in the room — it is **your
namespace** today.

```sh
cat > ws-env.sh <<'EOF'
export NATS_CONTEXT=workshop
export NATS_AGENT_OWNER=<your-handle>
export OPENROUTER_API_KEY=<key-from-chat>
export OPENROUTER_MODEL=<model-from-chat>
EOF
source ws-env.sh
```

> **Important:** run `source ws-env.sh` in **every** new terminal you open today.

## 5 · Verify

```sh
nats server check connection
```

**Expected:** a line starting with `OK Connection`, including connect and
round-trip timings.
In a workshop: type a ✅ in the chat when this works.

*Self-study?* Any NATS server works: skip step 3 and put
`export NATS_URL=nats://127.0.0.1:4222` in `ws-env.sh` instead of
`NATS_CONTEXT` (run a local `nats-server`). No OpenRouter key? A local
[Ollama](https://ollama.com) works for every LLM lab — leave the key unset.

**Next:** [Lab 01 · First contact](01-first-contact.md)
