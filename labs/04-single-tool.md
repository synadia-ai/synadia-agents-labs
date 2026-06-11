# Lab 04 · Single tool — your agent, someone else's responder

> Goal: tool calling, reduced to its essence. A tool = a name, a JSON schema,
> and a `run()` whose **whole body is one NATS request**:
> `nc.request("tools.calculator", …)`.
>
> 🐍 *Python track: [04-single-tool-python](04-single-tool-python.md).*

In the workshop, the **instructor** runs the one calculator responder.
You run only the agent:

```sh
source ws-env.sh
cd projects/tool-calling/typescript/01-single-tool
npm install && npm start
```

(bun: `bun install && bun agent.ts`)

Prompt **your** agent (`calculator/<your-handle>/main`) on the web UI:

```
What is 4823 times 7919?
```

**Expected:** `38193337` — but the math did **not** happen in your process.
Your agent published a request; the instructor's responder answered it. Your
agent neither knows nor cares where the answer came from.

> Tool calls are NATS requests. Remember that — the next three labs take that
> idea somewhere fun.

Keep this agent running for the next lab.

*Self-study?* Be your own responder: in another terminal,
`cd projects/tool-calling/responders/calculator/typescript && npm install && npm start`
— or run the **Go** or **Python** responder instead and notice the agent
can't tell the difference. Deeper walkthrough:
[`projects/tool-calling`](../projects/tool-calling).

**Next:** [Lab 05 · Queue groups](05-queue-groups.md)
