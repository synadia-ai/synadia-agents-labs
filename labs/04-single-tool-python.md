# Lab 04 · Single tool — your agent, someone else's responder (Python track 🐍)

> The Python twin of [Lab 04](04-single-tool.md). The tool's whole body is
> still **one NATS request** — in Python it reads
> `await nc.request("tools.calculator", …)`.

In the workshop, the **instructor** runs the one calculator responder.
You run only the agent:

```sh
source ws-env.sh
cd projects/tool-calling/python/01-single-tool
uv run python agent.py
```

(`llm.py` reads the same `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` from your
`ws-env.sh` — or a local Ollama if the key is unset.)

Prompt **your** agent (`calculator/<your-handle>/main`) on the web UI:

```
What is 4823 times 7919?
```

**Expected:** `38193337` — but the math did **not** happen in your process.
Your Python agent published a request; the instructor's responder (TypeScript,
as it happens) answered it. Cross-language, and neither side knows nor cares.

Keep this agent running for the next lab.

*Self-study?* Be your own responder — in any language:
`cd projects/tool-calling/responders/calculator/python && uv run python responder.py`
(or the TS/Go siblings). Deeper walkthrough:
[`projects/tool-calling`](../projects/tool-calling).

**Next:** [Lab 05 · Queue groups](05-queue-groups.md) — or its
[Python track](05-queue-groups-python.md)
