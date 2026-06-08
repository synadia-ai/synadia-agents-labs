# infra/ — the workshop dev container

A Docker setup that bundles **everything** the examples in this repo need —
Node, Bun, Python + uv, Go, and a NATS server + CLI — so you can run the whole
course **without installing any of it** on your laptop.

**No LLM is bundled** (no Ollama, no multi-gigabyte model download). The
LLM-powered examples reach *out* to [OpenRouter](https://openrouter.ai) (an API
key) or a host-side [Ollama](https://ollama.com). The entire core protocol tier
— the echo agent, the whole client ladder, the plain-NATS responders — needs no
LLM at all.

---

## TL;DR

```sh
# from the repo root
cp infra/.env.example infra/.env          # then put your OPENROUTER_API_KEY in it
docker compose -f infra/docker-compose.yml up -d        # build image + start NATS

docker compose -f infra/docker-compose.yml exec dev bash # a shell in the container
doctor                                                   # check toolchain + NATS
```

You're now in `/workspace` — *your repo*, edited live on the host. Run any
example exactly as its README says (`npm install && npm start`, `uv run python
agent.py`, `go run .`).

> **Tip:** add a shell alias so you don't type the long path —
> `alias labs='docker compose -f infra/docker-compose.yml'` — then it's
> `labs up -d`, `labs exec dev bash`, `labs down`.

---

## Prerequisites

- **[Docker Desktop](https://www.docker.com/products/docker-desktop/)** (macOS /
  Windows) or **Docker Engine + the Compose plugin** (Linux). That's the only
  thing you install.
- A few GB of disk for the image (full toolchain, but no model).
- Network access for the first build (downloads the toolchain) and for the LLM
  examples (OpenRouter, or your host Ollama).

---

## How you edit and run

The repo is **bind-mounted** into the container at `/workspace`. So:

- **Edit on the host** with whatever editor you like (VS Code, vim, IntelliJ…).
  Changes are visible inside the container instantly — it's the same files.
- **Run inside the container**, where the toolchain lives.

The container stays running (`sleep infinity`), so you open a **new shell per
terminal** — which is exactly how the lessons are structured (*"run the agent in
one terminal, the client in another"*):

```sh
# terminal 1 — the agent
docker compose -f infra/docker-compose.yml exec dev bash
cd typescript/agent/01-echo && npm install && npm start

# terminal 2 — a client against it
docker compose -f infra/docker-compose.yml exec dev bash
cd typescript/client/01-discover && npm install && npm start   # → finds echo/<owner>/main
```

Both shells share the one container and connect to the same NATS, so the agent
and client find each other. (Prefer one terminal? `tmux` is installed.)

---

## Use it from VS Code (Dev Containers)

If you use VS Code, this is the smoothest path — editing, terminals, and
debugging all happen *inside* the container.

1. Install the **Dev Containers** extension (`ms-vscode-remote.remote-containers`).
2. Open this repo, then **“Reopen in Container”** (Command Palette, or the popup).
   VS Code reads [`.devcontainer/devcontainer.json`](../.devcontainer/devcontainer.json),
   which reuses this same `docker-compose.yml` — one source of truth, no second image.
3. The integrated terminal is now *in* the container. Open as many as you like
   (each is a shell into the `dev` service); run `doctor` to confirm. Recommended
   Python/Go/ESLint/Bun extensions install automatically.

`.env` is read the same way, so set your `OPENROUTER_API_KEY` there first.

---

## Configure the LLM (no model is bundled)

Pick **one** in `infra/.env`:

- **OpenRouter (recommended for workshops)** — one key, works everywhere, no
  local compute:
  ```sh
  OPENROUTER_API_KEY=sk-or-...
  # OPENROUTER_MODEL=openai/gpt-oss-20b   # optional; a tool-capable model for tool examples
  ```
- **Host-side Ollama** — if you already run Ollama on your laptop, point the
  container at it (the compose file wires `host.docker.internal` on all
  platforms, Linux included):
  ```sh
  OLLAMA_URL=http://host.docker.internal:11434
  OLLAMA_MODEL=llama3.1:8b
  ```

`doctor` tells you which (if any) is configured. The core examples don't need
either.

---

## Choose your NATS

Two ways to connect, resolved exactly as the examples do (`NATS_CONTEXT` wins,
else `NATS_URL`):

- **Local server (default).** The compose file runs a `nats` service with
  JetStream on, reachable as `nats://nats:4222` inside the container and
  `nats://localhost:4222` from your host. Zero setup, fully offline, and it's
  what `04-memory`'s JetStream KV needs. The monitoring UI is at
  <http://localhost:8222>.

- **Synadia Cloud (or any remote) via a NATS context.** If the workshop uses a
  shared server, use a [NATS CLI context](https://docs.nats.io/using-nats/nats-tools/nats_cli/nats_contexts):
  1. On your **host**, make sure the context + its `.creds` live under
     `~/.config/nats` (e.g. `nats context add synadia-cloud --server tls://... --creds /path/to.creds`).
  2. In `infra/docker-compose.yml`, **uncomment** the read-only mount:
     ```yaml
     - ${HOME}/.config/nats:/home/dev/.config/nats:ro
     ```
  3. In `infra/.env`, set `NATS_CONTEXT=synadia-cloud`.
  4. `docker compose -f infra/docker-compose.yml up -d` and `doctor`.

  On a shared server, also set a unique **`NATS_AGENT_OWNER`** in `.env` so your
  agents don't collide with other attendees (subjects are `<agent>/<owner>/<name>`).

---

## Run the test harness inside the container

The verification harness ([`tests/`](../tests/README.md)) runs here too — it
boots its **own** isolated `nats-server` on `:4399`, so it doesn't touch the
`nats` service on `:4222`:

```sh
docker compose -f infra/docker-compose.yml exec dev bash -lc 'bash tests/run-all.sh --core'
```

`--core` skips the LLM tier (no model needed). Drop it (or use `--tools`) once an
LLM is configured.

### Verify the container itself

To check the **container** (rather than the examples) — image builds, the whole
toolchain is present, NATS is healthy, and one example of each runtime (TS, Python,
Go) completes a roundtrip — run the bundled smoke test. Handy after editing the
`Dockerfile` or bumping a tool version:

```sh
bash infra/tests/smoke.sh          # build → up → checks → down
KEEP_UP=1 bash infra/tests/smoke.sh   # …and leave the stack running afterwards
```

It copies the examples into the container's `/tmp`, so your working tree is never
touched, and it exits non-zero if anything fails.

---

## Performance & caches

- **Named cache volumes** are mounted for npm, uv, Go (module + build), and Bun,
  so the *second* `npm install` / `uv run` / `go build` is fast even though
  `node_modules` and `.venv` live on the (slower) bind mount.
- **macOS:** bind mounts go through a virtualization layer, so per-folder
  installs aren't instant. The caches above absorb most of the repeat cost. VS
  Code Dev Containers users who want maximum speed can instead use the "Clone in
  Container Volume" mode (workspace lives in a Linux volume) — at the cost of
  editing through VS Code rather than a host GUI editor.
- **Windows:** use the **WSL2** backend and keep the repo *inside* the WSL
  filesystem (e.g. `~/code/...`), **not** under `/mnt/c`, or installs crawl.

---

## What's installed

| Tool | Version | Why |
|---|---|---|
| Node.js + npm | 22.x | TypeScript examples (`tsx`) |
| Bun | current | the alternative TS runtime the READMEs offer |
| Python (via uv) | 3.11+ | Python ladder; uv builds per-folder venvs |
| uv | current | Python project/venv manager |
| Go | 1.25.0 | polyglot responders + the edge-sensor capstone |
| nats-server | 2.14.0 | the local `nats` service / ad-hoc servers |
| nats CLI | 0.4.0 | discovery, KV inspection, `rtt` |

Plus `git`, `jq`, `tmux`, `curl`, and a non-root `dev` user. Pin overrides are
build args (e.g. `--build-arg GO_VERSION=1.25.1`).

---

## Publishing the image (optional — registry-agnostic)

By default everyone **builds locally** (`docker compose up` builds the image).
That needs no registry and is actually the safest choice for a workshop room —
anonymous Docker Hub pulls are rate-limited per IP, so 30 people behind one
router can hit the limit, whereas a local build can't.

If you'd rather pre-build once and have attendees **pull** (faster, but needs a
registry you control — **not** required, and no ghcr involved):

```sh
# build for both arches and push to your registry of choice
docker buildx build --platform linux/amd64,linux/arm64 \
  -t <your-registry>/synadia-agents-labs:dev --push infra

# then attendees set this and skip the local build:
#   IMAGE=<your-registry>/synadia-agents-labs:dev
# and change docker-compose.yml's dev service to `image: ${IMAGE}` (drop `build:`)
```

[Quay.io](https://quay.io) is a good free public option without aggressive pull
limits; a private registry works too. Have attendees `docker compose ... pull`
**before** the workshop, off the venue wifi.

---

## Troubleshooting

- **`doctor` says NATS unreachable.** Is the server up?
  `docker compose -f infra/docker-compose.yml ps` — the `nats` service should be
  `healthy`. Using a context? Check the `~/.config/nats` mount is uncommented and
  `NATS_CONTEXT` is set.
- **`esbuild`/`tsx` errors about the wrong platform.** You installed
  `node_modules` on the **host** first. Install *inside* the container:
  `rm -rf node_modules && npm install` from a container shell. (Rule of thumb:
  never run `npm install`/`uv run` on the host for code you'll run in here.)
- **Slow installs on macOS/Windows.** Expected on bind mounts — see Performance
  above; the second install is fast.
- **Start fresh.** `docker compose -f infra/docker-compose.yml down -v` removes
  the containers *and* the cache/JetStream volumes; `up -d --build` rebuilds.

---

## Files here

```
infra/
├── Dockerfile            the full-toolchain image (multi-arch, no LLM)
├── docker-compose.yml    nats service + dev service, caches, env wiring
├── .env.example          copy to .env — OpenRouter key, owner, connection
├── .dockerignore         keeps the build context tiny
├── scripts/
│   ├── doctor.sh         → `doctor`: toolchain + NATS + LLM check
│   └── motd.sh           the shell welcome banner
└── README.md             this file
```

The VS Code entry point is [`../.devcontainer/devcontainer.json`](../.devcontainer/devcontainer.json),
which points back at this `docker-compose.yml`.
