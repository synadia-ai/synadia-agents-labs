# Lab 02 · Echo — your first agent (Python track 🐍)

> The Python twin of [Lab 02](02-echo.md). Same agent, same subject, same web
> UI — `uv` instead of npm. Nobody on the bus can tell which language you
> picked; that's rather the point.

## 1 · Start your agent

Terminal 1:

```sh
source ws-env.sh
cd python/agent/01-echo
uv run python agent.py
```

Find yourself on the web UI (link in chat): `echo/<your-handle>/main`.
In a workshop: post your handle in the chat when you see yourself.

## 2 · Prompt someone else's agent

Pick the handle posted **above yours** in the chat. Terminal 2:

```sh
source ws-env.sh
nats req 'agents.prompt.echo.<their-handle>.main' 'hi from <your-handle>' --replies=3 --timeout=3s
```

**Expected:**

- you get *their* echo back — whether their agent is Python or TypeScript, and
- your terminal 1 logs strangers' greetings arriving (`prompt: hi from …`).

Same protocol, dozens of agents, mixed languages, no collisions — identity
comes from `NATS_AGENT_OWNER`. Any client can reach any agent.

Keep the agent running until the persona lab.

*Self-study?* Run the Python and the TypeScript echo side by side (two
terminals, two `NATS_AGENT_OWNER` values) and cross-prompt them. Code
walkthrough: [`python/agent/01-echo`](../python/agent/01-echo).

**Next:** [Lab 03 · Personas](03-personas.md) *(TypeScript-only for now — the
lesson is one edited line, identical in spirit)*
