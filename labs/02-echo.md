# Lab 02 · Echo — your first agent

> Goal: run your own agent on the shared system, find it among everyone
> else's, and prompt a stranger's.
>
> 🐍 *Python track: [02-echo-python](02-echo-python.md).*

## 1 · Start your agent

Terminal 1:

```sh
source ws-env.sh
cd typescript/agent/01-echo
npm install && npm start
```

(bun: `bun install && bun agent.ts`)

Find yourself on the web UI (link in chat): `echo/<your-handle>/main`.
In a workshop: post your handle in the chat when you see yourself.

## 2 · Prompt someone else's agent

Pick the handle posted **above yours** in the chat. Terminal 2:

```sh
source ws-env.sh
nats req 'agents.prompt.echo.<their-handle>.main' 'hi from <your-handle>' --replies=3 --timeout=3s
```

**Expected:**

- you get *their* echo back, and
- your terminal 1 logs strangers' greetings arriving (`prompt: hi from …`).

Same code, dozens of agents, no collisions — identity comes from
`NATS_AGENT_OWNER`. Any client can reach any agent; nothing was wired
together. That's discovery.

Keep the agent running until the persona lab.

*Self-study?* Run the agent twice with two different `NATS_AGENT_OWNER`
values (two terminals) and cross-prompt them — the point survives without a
crowd. See also [`typescript/agent/01-echo`](../typescript/agent/01-echo) for
the code walkthrough.

**Next:** [Lab 03 · Personas](03-personas.md)
