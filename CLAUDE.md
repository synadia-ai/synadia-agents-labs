# CLAUDE.md

Orientation for Claude Code (and any new contributor) working in this repo.
Read this first; it assumes you know nothing about the project.

## What this repo is

**`synadia-agents-labs`** is standalone **courseware** — small, runnable,
heavily-commented examples for the **Synadia Agent Protocol for NATS** SDKs. It
accompanies Synadia workshops and trainings, and doubles as a self-study ground.

It is deliberately **independent** of the SDK *source*: every example depends on
the **published** packages (`@synadia-ai/agents` + `@synadia-ai/agent-service`
from npm; `synadia-ai-agents` + `synadia-ai-agent-service` from PyPI). There is
**no link back** to the SDK monorepo — no `file:` deps, no submodules, no
relative imports into another repo. You can develop here without the SDK source
checked out.

- **User-facing overview:** [`README.md`](README.md) — layout, conventions, the
  environment-variable reference, quickstart. Keep it in sync when you change
  user-visible surface.
- **The protocol spec** (source of truth for wire shape) is **not vendored**:
  <https://github.com/synadia-ai/synadia-agent-sdk-docs>. Link to it; don't copy
  it.
- **The SDK source** lives in the separate `synadia-ai/synadia-agents` monorepo.
  It's a *reference*, not a dependency. (On this machine it's typically a sibling
  dir: `../synadia-agents`.)

## The protocol in 30 seconds

An **agent** is a NATS micro-service identified by a triple
`<agent>/<owner>/<name>` (e.g. `echo/alice/main`). From it the SDK derives
subjects:

- `agents.prompt.<agent>.<owner>.<name>` — send a prompt, stream a reply
- `agents.status.<agent>.<owner>.<name>` — status endpoint
- `agents.hb.<agent>.<owner>.<name>` — heartbeats (liveness)

A reply is a stream of typed frames: `{"type":"status","data":"ack"}` →
`{"type":"response","data":"…"}` (one or many) → an **empty terminator**.
**Callers** (`@synadia-ai/agents`) discover agents and prompt them; **agents**
(`@synadia-ai/agent-service`) host the endpoints. Wire **protocol version is
`0.3`**; the published package version is currently `0.5.2` (different axes —
don't conflate).

## Layout

```
typescript/
  client/   01-discover 02-prompt-text 03-prompt-attachment 04-query-reply 05-liveness
  agent/    01-echo 02-llm-ollama 03-llm-openrouter 04-llm-combined reference-agent
python/     (planned — full parity with the TypeScript ladder)
projects/   (planned — bigger, self-contained, often multi-language)
infra/      (planned — dev container + docker-compose: nats-cli, go, python, bun, npm)
docs/       (optional deeper docs, referenced from here / README)
```

Two tiers: the **ladder** (small, single-language lessons under `typescript/` &
`python/`, split into `client/` callers and `agent/` hosts) and **`projects/`**
(bigger, self-contained demos, sometimes multi-language — e.g. tool-calling with
polyglot responders, the edge-sensor capstone).

## Conventions — treat these as rules

1. **Every example is self-contained.** Its own `package.json` (TS) /
   `pyproject.toml` (Py), its own `tsconfig.json`, its own README, all of its
   code in the folder. You can copy a single example folder out of the repo and
   it still runs. We **accept duplication** as the price of clarity — a learner
   should see *exactly* what an example uses without chasing imports.
2. **Pinned, published SDKs.** Depend on `@synadia-ai/agents` etc. by semver
   from npm/PyPI — never a path back to the SDK source. Current pin: `^0.5.2`.
   To bump, change each example's `package.json` (there is no shared manifest by
   design).
3. **Role-based filenames.** The runnable file is named for its protocol role:
   `agent.ts` (a host), `client.ts` (a caller), `responder.ts` (a plain-NATS
   tool backend, in projects). Shared-but-copied helpers get a plain name like
   `llm.ts`.
4. **Reuse is copy-forward, not import.** When a later example builds on an
   earlier one, it carries its **own copy** of the shared file with a comment
   pointing back to the original. The keystone case: `agent/04-llm-combined/llm.ts`
   (a backend-agnostic chat client) is the base the tool-calling project copies
   and extends. Locality beats DRY in a teaching repo.
5. **Clients and agents are decoupled.** Any client works against any agent —
   that's what discovery is for. Don't wire them together in code; the READMEs
   narrate "run agent X in one terminal, client Y in another."
6. **Uniform connection resolution**, inlined in every example (it's just SDK
   calls — keep it visible, don't extract):
   `NATS_CONTEXT` → `NATS_URL` → `nats://127.0.0.1:4222`.

## Environment variables

Full table in [`README.md`](README.md#environment-variables). The scheme:

- **Our** connection/agent config carries a **`NATS_` prefix**: `NATS_CONTEXT`,
  `NATS_URL`, `NATS_AGENT_OWNER` (default `$USER`), `NATS_AGENT_NAME` (default
  `main`), `NATS_AGENT_HEARTBEAT_INTERVAL` (seconds).
- **Third-party tool** variables keep their **conventional, un-prefixed names**
  so they interoperate with what users already have: `OLLAMA_URL`,
  `OLLAMA_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`.
- Agent examples honor `NATS_AGENT_OWNER`/`NATS_AGENT_NAME` so many people can
  run the same example against one shared server (e.g. synadia-cloud) without
  subject collisions. The `<agent>` token is fixed per example.

## Running an example

Each folder is independent:

```sh
cd typescript/agent/01-echo
npm install        # or: bun install
npm start          # or: bun agent.ts   (scripts use tsx; Node 20+ or Bun)
npm run typecheck  # tsc --noEmit
```

Agents and clients pair across two terminals — e.g. start `agent/01-echo`, then
run `client/01-discover`. LLM agents (`02-llm-*`) need either a local
[Ollama](https://ollama.com) or an `OPENROUTER_API_KEY`; `04-llm-combined`
auto-selects (key present → OpenRouter, else Ollama) and logs the choice.

## Verifying changes

- **Typecheck** is the cheap gate: `npm run typecheck` in the changed folder.
  Examples are written against the *published* SDK, so typecheck catches API
  drift a local SDK checkout would hide.
- **Runtime smoke test** needs a NATS server. Pattern that works headless:
  start `nats-server` on an **isolated port** (e.g. `-p 4299`) so you never
  touch a real server, wait for readiness by **grepping the server log** for
  `"Server is ready"` (don't rely on `/dev/tcp` — the dev shell is zsh, which
  lacks it), run the example via its local
  `./node_modules/.bin/tsx <abs-path>`, then kill everything. Foreground
  `sleep` may be unavailable; use `perl -e 'select(undef,undef,undef,0.1)'` for
  short waits.
- **Heads-up:** the production `AgentService` heartbeat defaults to **30s** (only
  the testing `ReferenceAgent` uses a shorter default). So `05-liveness` shows
  `no heartbeat yet` for up to 30s — that's expected. Use
  `NATS_AGENT_HEARTBEAT_INTERVAL=2` for a livelier demo.

## Adding a new example

1. Copy the nearest existing example folder (don't scaffold from scratch).
2. Keep it self-contained: own `package.json`/`tsconfig`, pin the published SDK,
   role-based filename, inline the connection resolution.
3. If it builds on an earlier example, **copy** the shared file in and add a
   comment pointing to the origin (copy-forward).
4. Write a README with the standard sections: *What this shows · Prerequisites ·
   Configuration · Run · How it works · Next*.
5. Update [`README.md`](README.md): the layout tree (`✅`/`🚧`) and the learning
   path.
6. Verify: `npm run typecheck`, then a runtime smoke test if feasible.

## Roadmap (what's planned)

- **Python parity** — mirror the full TS ladder. Note the upstream Python
  agent-sdk lacks echo/LLM examples, so those are authored fresh here.
- **`projects/tool-calling`** — agents whose tool body is a single
  `nc.request(subject)`, answered by **polyglot responders** (TS/Go/Python,
  plain NATS, *not* our SDK). Agents copy `04-llm-combined/llm.ts` forward and
  add a tool. Scenarios: calculator, temperature.
- **`projects/edge-sensor`** — cross-domain capstone (TS agent + Go bridge +
  mock sensor).
- **`infra/`** — a dev container + docker-compose (nats-server + Ollama + a
  small tool-capable model) for zero-setup runs.
- **Exercises** — fill-in-the-blank starters + solutions, layered on later so
  the repo works for self-study after a workshop.

## Conventions for commits & PRs

- Prefer PRs once a remote exists; keep commits scoped and descriptive.
- Don't commit `node_modules` or lockfiles (see `.gitignore`; lockfiles are
  intentionally ignored — each example installs independently).
- License is Apache-2.0.
