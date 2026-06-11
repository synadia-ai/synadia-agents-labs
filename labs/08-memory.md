# Lab 08 · Memory — watch an agent remember (JetStream KV)

> Goal: persistent agent state with no database. The agent's memory is a NATS
> JetStream KV bucket — and you can watch it change, live.

The instructor runs the memory agent
([`projects/tool-calling/typescript/04-memory`](../projects/tool-calling)).
You watch its memory — one command:

```sh
nats kv watch agent_memory
```

The instructor asks the agent to remember a few things, then **kills the agent,
restarts it**, and asks what it remembers.

**Expected:**

- every write appears in *your* terminal the instant it happens
  (`favorite_color = blue` popping up on 35 screens at once), and
- the restarted agent still knows everything.

The agent is **stateless** — the *state* lives in NATS. Memory survives
restarts, is shared by every instance, and you just watched every write go by.

*Self-study?* Run the whole thing yourself (needs JetStream:
`nats-server -js` locally, or any JetStream-enabled server):

```sh
# terminal A — the KV-backed memory responder:
cd projects/tool-calling/responders/memory/typescript && npm install && npm start
# terminal B — the agent:
cd projects/tool-calling/typescript/04-memory && npm install && npm start
# terminal C — watch:
nats kv watch agent_memory
```

Then prompt it: `Please remember that my favorite color is blue.` → restart
the agent → `What do you remember about me?`

**Next:** [Lab 09 · Agents interviewing agents](09-agent-of-agents.md)
