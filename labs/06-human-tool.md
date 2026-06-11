# Lab 06 · Human tool — the tool is YOU

> Goal: a tool call is a NATS request — and nothing says the responder must be
> software. Your agent consults a human expert: you.

## 1 · Start your agent

Terminal 1 (it prints your personal expert subject on startup):

```sh
source ws-env.sh
cd projects/human-tool/typescript
npm install && npm start
```

(bun: `bun install && bun agent.ts`)

## 2 · Become the tool

Terminal 2 — **pre-type your answer now**, press Enter when you're ready to be
consulted:

```sh
source ws-env.sh
nats reply 'tools.expert.<your-handle>' '<your prepared answer>'
```

Example expert answers (or invent your own):

- `The mood is excellent, but we need more coffee.`
- `42. It is always 42.`
- `As the local expert I can confirm: it works on my machine.`
- `Strong opinion: tabs. I will not elaborate.`

## 3 · Consult yourself

Prompt **your** oracle (`oracle/<your-handle>/main`) on the web UI:

```
Please ask the expert: what's the mood in the room right now?
```

**Expected:** the agent pauses (it waits up to 15s for the human), your reply
fires, and your own words come back through the LLM — quoted and credited.
**You were the tool.** Human-in-the-loop, no extra infrastructure.

Also worth trying once: prompt with *no* `nats reply` running and count to 15 —
the agent admits the expert was unavailable and answers alone.

**Bonus:** answer a *neighbor's* expert line instead
(`nats reply 'tools.expert.<their-handle>' '…'`) — you become the brain behind
*their* agent.

*Self-study?* This one needs no room at all — you are both the agent's owner
and its expert. Walkthrough: [`projects/human-tool`](../projects/human-tool).

**Next:** [Lab 07 · Crowd poll](07-crowd-poll.md) — one human is nice; a whole
room is better.
