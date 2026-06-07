# memory responder (JetStream KV)

Gives a tool-calling agent a **persistent memory** — backed by a real
[NATS JetStream KV](https://docs.nats.io/nats-concepts/jetstream/key-value-store)
bucket. This is the headline reason to build agents on NATS:

> The agent stays **stateless**. Its memory is a KV bucket, so it **persists
> across restarts** and is **shared by every agent instance** — no database to
> run, no state baked into the agent. Point a second agent (or a dashboard, or
> the `nats` CLI) at the same bucket and they all see the same memory.

It fronts three subjects, all answered from one bucket (`agent_memory`):

```
tools.memory.set    {"key": "...", "value": "..."}   → "stored '<key>'"
tools.memory.get    {"key": "..."}                    → the value (or "not found: '<key>'")
tools.memory.list   (none)                            → "key = value" lines (or "(memory is empty)")
```

> TypeScript only. Uses `@nats-io/kv` + `@nats-io/jetstream` (plus
> `@nats-io/transport-node`) — **not** the agent SDK.

## Requires JetStream

Start your server with JetStream enabled:

```sh
nats-server -js
```

(On NGS / synadia-cloud, JetStream is already available.)

## Run

```sh
cd typescript && npm install && npm start
```

## Test it without an agent

```sh
nats req tools.memory.set  '{"key":"favorite_color","value":"blue"}'   # → stored 'favorite_color'
nats req tools.memory.get  '{"key":"favorite_color"}'                  # → blue
nats req tools.memory.list ''                                          # → favorite_color = blue
```

Now restart the responder and `get` again — the value is still there. That
persistence is the whole point. Used by the
[`04-memory`](../../typescript/04-memory) agent as the `remember` / `recall` /
`list_memories` tools.

## Inspect the bucket directly

Because it's a normal KV bucket, the `nats` CLI can read it too:

```sh
nats kv ls                      # → agent_memory
nats kv get agent_memory favorite_color
nats kv watch agent_memory      # live view as the agent writes
```
