# Lab 05 · Queue groups — many workers, one subject (Python track 🐍)

> The Python twin of [Lab 05](05-queue-groups.md). Act 1 is pure `nats` CLI
> (identical for everyone); in act 2 your fleet member is the **Python**
> calculator responder — joining the *same* queue group as everyone's
> TypeScript and Go ones. The fleet is polyglot and doesn't know it.

## Act 1 — raw request/reply, no agents

Run (note: **no** `--queue` flag — `nats reply` joins a *default* queue group,
and that default is this lab's lesson):

```sh
nats reply 'workshop.tasks' 'done by <your-handle>'
```

The instructor fires requests at `workshop.tasks`. Each request is answered by
**exactly one** member of the room. In a workshop: if *your* terminal shows
the request — say so in the chat! Ctrl-C when act 1 is done.

## Act 2 — the same mechanism, behind an agent

Start the **Python** calculator responder (it joins queue group `calculators`
in code — same group as the TS and Go responders):

```sh
source ws-env.sh
cd projects/tool-calling/responders/calculator/python
uv run python responder.py
```

The instructor now prompts *their* tool-calling agent. Watch your terminal for:

```
served: {"a":...} -> ...
```

**Expected:** whoever logs it just did the math for the instructor's agent —
in whatever language their responder happens to speak. Half the room Ctrl-Cs,
the instructor prompts again — **nothing breaks**. A self-healing, polyglot
worker fleet, zero config.

*Self-study?* Start the Python, TypeScript, and Go responders in three
terminals and fire `nats req tools.calculator '{"a":6,"op":"*","b":7}'`
repeatedly — watch `served:` hop across languages. More in
["Run a responder fleet"](../projects/tool-calling/README.md#run-a-responder-fleet--queue-groups).

**Next:** [Lab 06 · Human tool](06-human-tool.md) *(the responder there is
you — no language required)*
