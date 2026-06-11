# Lab 05 · Queue groups — many workers, one subject

> Goal: NATS load-balancing in two acts — first raw, then hiding behind an
> agent's tool call. You become a member of a compute fleet.
>
> 🐍 *Python track: [05-queue-groups-python](05-queue-groups-python.md) — the
> fleet is polyglot; mixed languages share one queue group.*

## Act 1 — raw request/reply, no agents

Run (note: **no** `--queue` flag — `nats reply` joins a *default* queue group,
and that default is this lab's lesson):

```sh
nats reply 'workshop.tasks' 'done by <your-handle>'
```

The instructor fires requests at `workshop.tasks`. Each request is answered by
**exactly one** member of the room — that's what a queue group does:
load-balancing, zero configuration.

In a workshop: if *your* terminal shows the request — say so in the chat!
Ctrl-C when act 1 is done.

## Act 2 — the same mechanism, behind an agent

Start the calculator responder (it joins queue group `calculators` in code):

```sh
source ws-env.sh
cd projects/tool-calling/responders/calculator/typescript
npm install && npm start
```

(bun: `bun install && bun responder.ts`)

The instructor now prompts *their* tool-calling agent. Watch your terminal for:

```
served: {"a":...} -> ...
```

**Expected:** whoever logs it just did the math for the instructor's agent —
say so in the chat! Then, on signal, half the room Ctrl-Cs their responder,
the instructor prompts again — and **nothing breaks**. A self-healing worker
fleet, for free. The agent never changed a line.

*Self-study?* Start the responder in 2–3 terminals and fire
`nats req tools.calculator '{"a":6,"op":"*","b":7}'` repeatedly — watch the
`served:` lines hop between terminals; kill one and keep firing. More in
["Run a responder fleet"](../projects/tool-calling/README.md#run-a-responder-fleet--queue-groups).

**Next:** [Lab 06 · Human tool](06-human-tool.md) — where the queue group
lesson gets a twist.
