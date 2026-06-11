# Lab 00 · Setup — Python track 🐍

> The Python twin of [Lab 00](00-setup.md): same connection, same labs — your
> agents just run with **uv** instead of npm. Mix freely: the protocol doesn't
> care which language an agent speaks.

## You need

- **git**, **[uv](https://docs.astral.sh/uv/)** (it manages Python for you),
  and the [`nats` CLI](https://github.com/nats-io/natscli)
  (e.g. `brew install nats-io/nats-tools/nats`)
- No local toolchain? The repo's **Docker dev container** has uv preinstalled
  too — see [`infra/README.md`](../infra/README.md).

## 1 · Clone and enter the repo

```sh
git clone https://github.com/synadia-ai/synadia-agents-labs.git
cd synadia-agents-labs
```

## 2 · Verify the toolchain, warm the cache

This builds the first example's virtualenv — proving uv works and fetching the
packages, so every later `uv run` today starts fast:

```sh
cd python/agent/01-echo && uv sync && cd ../../..
```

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

## Which labs have a Python track?

| Lab | Python variant |
| --- | --- |
| [02 · Echo](02-echo-python.md) | ✅ `python/agent/01-echo` |
| [04 · Single tool](04-single-tool-python.md) | ✅ `projects/tool-calling/python/01-single-tool` |
| [05 · Queue groups](05-queue-groups-python.md) | ✅ the Python calculator responder |
| 01 · 07 · 08 | nothing to swap — those are pure `nats` CLI |
| 03 · 06 · 09 | TypeScript-only for now (the examples have no Python port yet) — run the TS version, the lesson is identical |

*Self-study?* Any NATS server works: skip step 3 and put
`export NATS_URL=nats://127.0.0.1:4222` in `ws-env.sh` instead of
`NATS_CONTEXT`. No OpenRouter key? A local [Ollama](https://ollama.com) works —
leave the key unset.

**Next:** [Lab 01 · First contact](01-first-contact.md) (pure CLI — same for
everyone)
