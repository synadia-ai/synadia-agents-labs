# Lab 09 · Agents interviewing agents — the finale

> Goal: agents composing agents, with no framework. A "reporter" agent's tools
> are the caller SDK itself — `list_agents` (discovery) and `ask_agent`
> (prompt) — the same two calls every client used today.

**Your part:** make sure your persona agent from [Lab 03](03-personas.md) is
still running. That's it — *you're about to be interviewed.*

The instructor runs the reporter
([`projects/agent-of-agents`](../projects/agent-of-agents)) and prompts it:

```
Interview three different agents about who they are. Quote them, name who said what, and file a short report.
```

**Expected:** the reporter discovers the room, interviews a few personas (its
console logs every interview live), and files a report quoting them by name —
maybe yours. The protocol composes: an agent can be a client of other agents
because discovery + prompt are just NATS.

After that, the web UI shows the other direction: a multi-agent session with
several personas in one conversation.

*Self-study?* Run it all yourself: start 2–3 persona agents with different
`AGENT_SYSTEM_PROMPT` + `NATS_AGENT_NAME` values, then
`cd projects/agent-of-agents/typescript && npm install && npm start` and send
the prompt above (via the web UI or any client). Walkthrough:
[`projects/agent-of-agents`](../projects/agent-of-agents).

**Where to go next:** the [agent examples](../typescript/agent) you worked
through have more steps you haven't run (`06-chat-agent` — conversation memory), the
[tool-calling project](../projects/tool-calling) has multi-tool and tool-loop
variants, and [`edge-sensor`](../projects/edge-sensor) crosses NATS domains.
Every folder's README starts with a TL;DR. Break it, tweak it.
