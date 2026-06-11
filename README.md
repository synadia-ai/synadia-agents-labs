# synadia-agents-labs

Hands-on, runnable examples for the **Synadia Agent Protocol for NATS** — learn
the SDKs by reading and running small, self-contained programs.

> **Everything here runs on your machine.** Point an agent at a local
> [Ollama](https://ollama.com) model, or at [OpenRouter](https://openrouter.ai)
> with an API key — *same code, one env var*. No cloud required (though it all
> works against NGS / synadia-cloud too). All examples in TypeScript and Python
> (the newest additions land in TypeScript first).

> **Zero setup? Use the container.** A bundled [Docker dev container](infra/README.md)
> has the whole toolchain (Node, Bun, Python, Go, NATS) ready to run. It **mounts
> your checkout**, so you edit locally in your editor of choice and run inside the
> container — one click in VS Code, too. Great for a quick try or an easy demo.

An **agent** is a service on NATS that answers prompts; a **client** discovers
and prompts agents; replies **stream** back over NATS. This repo covers both
sides — from a five-line echo agent to LLM agents that **call tools**,
**remember** things in JetStream KV, and reach **sensors across NATS domains**.

It's courseware: independent of the SDK source, pinning the **published** SDK
packages, so every folder is something you can copy out and run.

**Learn by doing.** Every file is heavily commented, and every folder has its own
README that walks through *how it works*. The idea is simple: **read it, run it,
then tweak it.**

> The prompts and answers shown below are **real** — captured running these
> examples locally against Ollama (`llama3.1:8b` / `gpt-oss`).

**New here? Climb the ladder.** Start with `agent/01-echo` + `client/01-discover`,
then go up the agent ladder one rung at a time — each rung adds exactly one new
idea — and finish in `projects/`, where everything comes together.

**Prefer a guided track?** [`labs/`](labs/) is the step-by-step workshop
course (00 → 09): the same material as a sequence of short lab sheets, usable
live in a workshop or for self-study.

## Concepts you'll learn

A one-glance map of what these examples teach:

- **Discovery** — find every agent on the bus and what it advertises
- **Streaming** — replies arrive token by token
- **Attachments** — send files, with local `max_payload` / `attachments_ok` guards
- **Mid-stream queries** — the agent asks, the caller answers, the agent continues
- **Liveness** — heartbeats and online/offline tracking
- **Building agents** — `AgentService` and the `onPrompt` handler
- **LLM integration** — stream from **Ollama** *or* **OpenRouter** with the same code
- **Personas** — one system prompt turns *an* agent into *your* agent
- **Conversation memory** — a chat agent that accumulates turns
- **Tool-calling** — a tool that's just an `nc.request`: one tool, many (the model *chooses*), and multi-step *chains*
- **Polyglot backends** — tool responders in TypeScript, Go, and Python — interchangeable
- **Human-in-the-loop** — a tool whose responder is a *person* with `nats reply`
- **Scatter-gather** — one tool call (`requestMany`) collects a whole room's answers
- **Queue groups** — responders form a load-balanced *fleet*, zero config
- **Agents calling agents** — discovery + prompt, used as tools *inside* an agent
- **Persistent state** — agent memory in a **JetStream KV** bucket (survives restarts)
- **Cross-domain** — a tool call that bridges two separate NATS systems

Difficulty hints below: **beginner** · **intermediate** · **advanced**.

---

## What's inside — a guided tour

Two sides of the protocol — **clients** (callers) and **agents** (hosts) — plus
**responders**: ordinary NATS programs (any language) that back agent tools.

### 🧑‍💻 Client ladder — the caller side

`typescript/client/` and `python/client/` — the same small numbered steps in
both languages; any client works against any agent.

| # | Example | Level | What it does |
|---|---------|-------|--------------|
| 01 | **discover** | beginner | list every agent on the bus and the metadata it advertises |
| 02 | **prompt-text** | beginner | send a prompt, stream the reply token by token |
| 03 | **prompt-attachment** | intermediate | send a file with a prompt; the SDK enforces `max_payload` / `attachments_ok` *before* any bytes leave |
| 04 | **query-reply** | intermediate | answer an agent's clarifying question mid-stream |
| 05 | **liveness** | intermediate | watch agents' heartbeats and online/offline status |
| 06 | **chat** | intermediate | an interactive multi-turn REPL — string prompts into a conversation |

*Together these are the whole caller API: discover → prompt → attach → answer queries → track liveness → chat.*

### 🤖 Agent ladder — the host side

`typescript/agent/` and `python/agent/` — each is the one before it, plus a
little more (the same ladder in both languages).

| # | Example | Level | What it does |
|---|---------|-------|--------------|
| 01 | **echo** | beginner | the smallest possible agent — replies `echo: <your text>` |
| 02 | **llm-ollama** | beginner | stream a **local** model's answer (Ollama) |
| 03 | **llm-openrouter** | beginner | stream a **hosted** model's answer (OpenRouter) |
| 04 | **llm-combined** | intermediate | auto-pick Ollama **or** OpenRouter — the reusable base later agents build on |
| 05 | **system-prompt** | beginner | give the agent a **persona** — edit one string, get a pirate *(TS only for now)* |
| 06 | **chat-agent** | intermediate | the conversation **accumulates** — multi-turn memory in a few lines *(TS only for now)* |
| — | **reference-agent** | beginner | the SDK's own spec-compliant agent, ready to run as a target |

*The lesson hiding in this ladder: the **shape never changes** — an agent is just
a function from a prompt to a streamed reply (`onPrompt`); only the body differs.
`04-llm-combined` factors model access into `llm.ts` (`llm.py` in Python), which
the tool-calling agents then **copy and extend**.*

A taste — the echo agent, driven by `02-prompt-text` or the `nats` CLI:

```
"say hi in five words"   →   echo: say hi in five words
```

Swap in `02-llm-ollama` and a real model writes the reply instead.

---

## 🛠️ Project: tool-calling — give an LLM tools, backed by NATS

The heart of the repo. An agent gets **tools**; each tool's whole body is a
single `nc.request(subject)`. A separate **responder** answers — and it can be in
any language. Swap the responder's language, or swap a stub for a real API, and
**the agent never changes a line**.

**The tools** (`projects/tool-calling/responders/`):

| Tool · subject | Backend | Returns |
|---|---|---|
| **calculator** · `tools.calculator` | TS · Go · Python | arithmetic the LLM shouldn't trust itself with |
| **time** · `tools.time` | TS · Go · Python | the current UTC time (the model can't know it) |
| **temperature** · `tools.temperature` | mock: TS·Go·Python — **live: TS** | °C for a city: a deterministic stub **or** real [Open-Meteo](https://open-meteo.com) (no key) |
| **inventory** · `tools.inventory` | TS | stock + price for a SKU — *your business data as a tool* |
| **memory** · `tools.memory.*` | TS + **JetStream KV** | persistent remember / recall / list |

**The agents** are a deliberate progression — one tool → **many** tools (the
model chooses) → many **steps** (it chains them) → **state** (it remembers) — in
both `projects/tool-calling/typescript/` and `projects/tool-calling/python/`:

#### 01 · single tool

*intermediate · agent with one tool*

The simplest flow — one tool. A multiplication too big for the model to fake:

> **"What's 4823 × 7919?"** → calls `calculate` → **38 193 337** ✅
> *(the responder did the math — TypeScript, Go, and Python responders all give the same answer)*

#### 02 · multi-tool — the model *chooses*

*intermediate · the model selects among tools*

Four tools; the model routes to the right one, or none:

| Ask it… | It calls | Answer |
|---|---|---|
| "What is 19 × 23?" | `calculate` | **437** |
| "How warm is it in Tokyo?" | `get_temperature` | **27 °C** |
| "What time is it?" | `get_current_time` | **"It's 8:20 PM on June 7, 2026"** |
| "How many SKU-42 are in stock?" | `lookup_inventory` | **128, at $19.00 each** |
| "Hi, how are you?" | *(nothing)* | just chats back |

#### 03 · tool loop — *multi-step* chaining

*advanced · multi-step tool chaining*

The model calls a tool, reads the result, calls another, then answers:

| Ask it… | It chains | Answer |
|---|---|---|
| "How much warmer is Berlin than Reykjavík?" | `temperature`(Berlin)=19, `temperature`(Reykjavík)=4, `calculate`(19−4) | **"Berlin is about 15 °C warmer."** |
| "What's the total value of 12 units of SKU-42?" | `inventory`(SKU-42)→$19, `calculate`(12×19) | **"$228.00"** |

#### 04 · persistent memory (JetStream KV) ⭐

*advanced · agent + JetStream KV*

Combine KV with an agent. The agent is **stateless**, but its memory is a NATS **KV bucket** —
it survives restarts and is shared by every agent instance. No database to run.

```
"Remember that my favorite color is blue."     →  stored
"What's my favorite color?"   (a new prompt)   →  blue            ← recalled from KV
"List everything you remember about me."       →  favorite_color = blue
                                                  city_of_residence = Berlin
```

Restart the agent and ask again — it still knows. Watch the bucket live with
`nats kv watch agent_memory`, or read it with `nats kv get agent_memory <key>`.

---

## 🌉 Project: edge-sensor — a tool that crosses NATS systems

*advanced · agent + Go bridge spanning two NATS systems*

An agent on a **cloud** NATS reads a sensor on a **separate edge** NATS, through
a Go microservice that bridges the two. The agent holds one connection and no
idea where the data lives.

```
agent (cloud NATS) ──read_chip_temp──▶ bridge ──▶ sensor (edge NATS)
```

> **"What's the chip temperature, and is it overheating?"**
> → **"It's about 45 °C — below the 80 °C limit, so it isn't overheating."**
> *(meanwhile the bridge logs `chip_temp -> 45.0` as the read crosses domains)*

Make the chip heat up (`MOCK_RISE_C_PER_S=2`) and the verdict flips. The point:
your existing edge infrastructure becomes an agent capability with **zero
coupling** — the agent just calls a subject.

---

## 🎪 Projects: the room is the infrastructure

Three projects built for a *shared* server (a workshop, a team cluster) — they
get better the more people are connected. All three reuse the tool-calling
pattern; what changes is **who answers the request**.

### 🧑 human-tool — the tool is a person

*intermediate · human-in-the-loop in one shell command*

The agent's `ask_expert` tool is one `nc.request("tools.expert.<owner>")` — and
the responder is **you**, typing `nats reply 'tools.expert.<owner>' '…'` in a
terminal. The agent waits up to 15s, quotes the human, and degrades gracefully
if nobody picks up.

> **"Ask the expert: should we take a coffee break?"**
> → *(a human types)* → **"The expert says: absolutely — they've earned it."**

### 🗳️ crowd-poll — the tool is the whole room

*intermediate · scatter-gather (`requestMany`) as a tool*

One tool call broadcasts a question on `room.poll` and collects **every** reply
that arrives within 10s; the LLM turns 35 one-liners into a summary with a
winner and a punchline. Joining the poll is one command:
`nats reply 'room.poll' 'tabs, obviously'`.

### 📰 agent-of-agents — a reporter that interviews agents

*advanced · the caller SDK as tools, inside an agent*

Its tools are `list_agents` (discovery) and `ask_agent` (prompt) — the same two
calls every client makes, used *by an agent*. Ask it to interview the room and
it discovers whoever is online, questions a few, and files a report quoting
them by name. Agents composing agents, no framework required.

---

## Learn by doing

These aren't just demos — they're starting points. A few things to try:

- **Swap a responder's language** — run the Go calculator instead of the TypeScript one; the agent can't tell the difference.
- **Swap a stub for reality** — replace the mock temperature with the live Open-Meteo one (same subject, real data).
- **Add your own tool** — copy a responder, then give an agent a new tool whose body is a single `nc.request`.
- **Change the model** — set `OPENROUTER_API_KEY` and the same agent talks to a hosted model instead of Ollama.
- **Watch the bus** — run `nats micro ls` while a tool agent is up, or `nats kv watch agent_memory` while it remembers.

Every example's README has a **"How it works"** section that walks through the code.

---

## Run it yourself

**Prerequisites**

- **Node.js 20+** — TypeScript examples run via [`tsx`](https://github.com/privatenumber/tsx); **Bun** also works.
- **[uv](https://docs.astral.sh/uv/)** — for the Python examples (`uv run python …`); it builds a per-folder venv automatically.
- **A NATS server** — a local `nats-server`, a `nats` CLI context, or a URL (NGS / synadia-cloud).
  The JetStream memory example needs `nats-server -js`.
- **For LLM examples** — a local [Ollama](https://ollama.com) (a tool-capable
  model like `llama3.1:8b` for tool-calling) **or** an `OPENROUTER_API_KEY`.
- The **[`nats` CLI](https://github.com/nats-io/natscli)** is handy for poking at agents and KV buckets.

> **Don't want to install any of that?** The whole toolchain — Node, Bun, Python,
> uv, Go, and a NATS server — is bundled in a Docker dev container (with VS Code
> support). 
> See [`infra/`](infra/README.md). 

**Your first agent + a client** — two terminals:

```sh
# terminal 1 — start the echo agent
cd typescript/agent/01-echo     && npm install && npm start

# terminal 2 — discover it on the bus
cd typescript/client/01-discover && npm install && npm start   # → finds echo/<you>/main
```

> **Python?** The same two steps with uv: `cd python/agent/01-echo && uv run python agent.py`,
> then `cd python/client/01-discover && uv run python client.py`.

Every example folder has its own README with run steps and a "try it" section.

## How it's organized

- **`typescript/`** and **`python/`** — the **ladder** in each language: small,
  single-language lessons, split by role into `client/` (callers) and `agent/`
  (hosts). The two are kept at parity, one-for-one.
- **`projects/`** — bigger, self-contained demos (`tool-calling`, `edge-sensor`),
  sometimes multi-language.
- **`labs/`** — the **guided track**: numbered lab sheets that sequence the
  ladder and projects into a workshop (or self-study) course.
- **`responders/`** (inside a project) — plain-NATS tool backends; **not** the
  SDK, deliberately polyglot.

## Conventions (read once)

1. **Every example is self-contained.** Its own `package.json` /
   `pyproject.toml`, its own README, all of its code in the folder — copy one out
   and it still runs. A little duplication is the price of clarity.
2. **Pinned, published SDKs.** Examples depend on `@synadia-ai/agents` & friends
   from npm (TS) and `synadia-ai-agents` & friends from PyPI (Python) — never a
   path back to the SDK source. (Current pins: npm `^0.5.2`; PyPI
   `synadia-ai-agents>=0.7`, `synadia-ai-agent-service>=0.4`.)
3. **Role-based filenames.** `agent.{ts,py}` (a host), `client.{ts,py}` (a
   caller), `responder.{ts,py}` (a plain-NATS tool backend), `llm.{ts,py}` (the
   model client).
4. **Reuse is copy-forward.** A later example carries its *own copy* of a shared
   file (e.g. `llm.ts`) with a note pointing back — locality beats DRY in a
   teaching repo.
5. **Clients and agents are decoupled.** Any client works against any agent —
   that's what discovery is for.
6. **Uniform connection resolution**, everywhere: `NATS_CONTEXT` → `NATS_URL` →
   `nats://127.0.0.1:4222`.

## Environment variables

Configuration is by environment variable. Our connection and agent variables
share a **`NATS_` prefix**; third-party tool variables (Ollama, OpenRouter) keep
their **conventional, un-prefixed names** so they interoperate with whatever you
already have configured. Nothing is required — the defaults connect to a local
server. Each example's README lists the subset it reads.

**Connection** — every example:

| Variable       | Default                 | Purpose |
| -------------- | ----------------------- | ------- |
| `NATS_CONTEXT` | _(unset)_               | Connect via a named [NATS CLI context](https://docs.nats.io/using-nats/nats-tools/nats_cli/nats_contexts). Takes precedence when set. |
| `NATS_URL`     | `nats://127.0.0.1:4222` | Connect via a raw URL; credentials in the userinfo (`nats://user:pass@host`) are honored. Used when `NATS_CONTEXT` is unset. |

**Agent identity & heartbeat** — agent examples. The subject is `agents.prompt.<agent>.<owner>.<name>`:

| Variable                        | Default                    | Purpose |
| ------------------------------- | -------------------------- | ------- |
| `NATS_AGENT_OWNER`              | your `$USER` (else `anon`) | The `owner` token — set it so several people running the same example against one server don't collide. |
| `NATS_AGENT_NAME`               | `main`                     | The instance `name` token — give each instance a different name to run several at once. |
| `NATS_AGENT_HEARTBEAT_INTERVAL` | `30`                       | Heartbeat cadence in **seconds** (the SDK/spec default is 30). Lower it (e.g. `2`) for a livelier `05-liveness` demo. |

The `<agent>` token (e.g. `echo`) is fixed per example; it's what the example *is*.

**LLM backend** — the LLM-powered agent examples. These keep their conventional,
un-prefixed names:

| Variable             | Default                  | Purpose |
| -------------------- | ------------------------ | ------- |
| `OLLAMA_URL`         | `http://localhost:11434` | Base URL of a local [Ollama](https://ollama.com). |
| `OLLAMA_MODEL`       | _(per example)_          | Ollama model name (use a tool-capable model — e.g. `llama3.1:8b`, `gpt-oss` — for tool examples). |
| `OPENROUTER_API_KEY` | _(unset)_                | API key for [OpenRouter](https://openrouter.ai) — required by the OpenRouter examples. |
| `OPENROUTER_MODEL`   | _(per example)_          | OpenRouter model name. |

## Repository layout

```
synadia-agents-labs/
├── typescript/
│   ├── client/   01-discover · 02-prompt-text · 03-prompt-attachment · 04-query-reply · 05-liveness · 06-chat
│   └── agent/    01-echo · 02-llm-ollama · 03-llm-openrouter · 04-llm-combined · 05-system-prompt · 06-chat-agent · reference-agent
├── python/                      ✅ parity with the TypeScript ladder (🚧 agent 05–06 coming)
│   ├── client/   01-discover · 02-prompt-text · 03-prompt-attachment · 04-query-reply · 05-liveness · 06-chat
│   └── agent/    01-echo · 02-llm-ollama · 03-llm-openrouter · 04-llm-combined · reference-agent
├── labs/                        ✅ guided workshop track — lab sheets 00-setup … 09-agent-of-agents
├── projects/
│   ├── tool-calling/
│   │   ├── typescript/  01-single-tool · 02-multi-tool · 03-tool-loop · 04-memory
│   │   ├── python/      01-single-tool · 02-multi-tool · 03-tool-loop · 04-memory
│   │   └── responders/  calculator(fleet-ready) · time · temperature(mock+live) · inventory · memory(JetStream KV)
│   ├── human-tool/      ✅ the tool is a PERSON — `nats reply` as a tool backend (TS)
│   ├── crowd-poll/      ✅ scatter-gather a room of humans in one tool call (TS)
│   ├── agent-of-agents/ ✅ a reporter agent that interviews other agents (TS)
│   └── edge-sensor/     agent (TS) · bridge (Go) · mock-sensor (Go)
├── infra/                       ✅ Docker dev container (full toolchain) — see infra/README.md
└── docs/                        🚧 protocol primer & deeper guides
```

> The **protocol spec** lives in
> [`synadia-ai/synadia-agent-sdk-docs`](https://github.com/synadia-ai/synadia-agent-sdk-docs)
> — the source of truth for wire shape; these labs show how to *use* it.

## License

[Apache-2.0](LICENSE).
