# Lab 03 · Personas — give your agent a personality

> Goal: see that an LLM agent is the echo agent with a different handler — and
> that a *persona* is one more line: a system message in front of every prompt.

## 1 · Swap echo for the persona agent

Stop your echo agent (Ctrl-C in terminal 1), then:

```sh
cd ../05-system-prompt
```

## 2 · Edit the persona

Open `agent.ts` and edit the `SYSTEM_PROMPT` line. Make it yours! Ideas:

- `You are a pirate. Answer everything in pirate speak.`
- `You answer ONLY in haiku.`
- `You are a grumpy SRE who has seen things. Be brief.`
- `You are an overly enthusiastic golden retriever who learned English.`
- `You are a Shakespearean actor. Answer with theatrical drama.`
- `You believe every problem is somehow YAML's fault.`
- `You are a passive-aggressive butler.`
- `You are a medieval knight; every answer is a quest report.`
- `You are a sports commentator; narrate every answer like a live final.`
- `You are a fortune teller; every answer is a cryptic prophecy.`
- `You only answer with counter-questions, like a therapist.`

## 3 · Start it

```sh
npm install && npm start
```

(bun: `bun install && bun agent.ts`)

**Expected:** your persona appears in your agent's *description* on the web
UI. Prompt a few **other** people's personas from the web UI — try to guess
the persona from the answers. In a workshop: paste your favorite answer into
the chat.

> ⚠️ **Leave this agent running.** It will be interviewed at the end of the
> workshop ([Lab 09](09-agent-of-agents.md)).

*Self-study?* Run two terminals with different personas via the env override —
`AGENT_SYSTEM_PROMPT="You answer only in haiku." NATS_AGENT_NAME=haiku npm start`
— and compare answers to the same prompt. Code walkthrough:
[`typescript/agent/05-system-prompt`](../typescript/agent/05-system-prompt).

**Next:** [Lab 04 · Single tool](04-single-tool.md)
