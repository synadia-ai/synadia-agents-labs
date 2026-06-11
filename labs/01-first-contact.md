# Lab 01 · First contact — an agent is just a NATS service

> Goal: see with your own eyes that an "AI agent" here is an ordinary NATS
> micro-service, and that prompting it is an ordinary request.

The instructor has started an agent on *their* machine. You can see it from
*yours*, because everyone shares one NATS system:

```sh
nats micro list
```

Now prompt it raw — no SDK, just a request on its subject (`<presenter>` is
the instructor's handle, posted in chat):

```sh
nats req 'agents.prompt.echo.<presenter>.main' 'hello' --replies=3 --timeout=3s
```

**Expected — three frames come back:**

| Frame | Meaning |
| --- | --- |
| `{"type":"status","data":"ack"}` | the agent took your prompt |
| `{"type":"response","data":"echo: hello"}` | the answer — LLM agents stream *many* of these |
| *(empty message)* | the terminator: "I'm done" |

That stream of frames **is** the agent protocol. Everything else today is
convenience on top of it.

*Self-study?* Start the agent yourself first:
`cd typescript/agent/01-echo && npm install && npm start` (in another
terminal, with your env sourced), then use your own handle in the subject.

**Next:** [Lab 02 · Echo](02-echo.md) — run your own.
