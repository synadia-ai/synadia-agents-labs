# tests/ — verification harness

A local "does it all still run?" harness. It boots an **isolated** NATS server,
runs the examples end-to-end (both TypeScript and Python), prints each prompt and
the **actual reply**, and writes the whole transcript to `tests/logs/`. Hand that
log to Claude Code (or read it yourself) to verify everything works.

> This is **not** a CI gate — it talks to a real local LLM and is meant for
> hands-on verification and teaching. The push-time gate is
> [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) (static checks + a
> no-LLM protocol smoke).

## What it checks

Two tiers, each across **both languages**:

- **CORE** (no LLM) — `discover`, `prompt-text`, `06-chat` (multi-turn),
  `prompt-attachment`, `liveness`, driven against the `01-echo` and
  `reference-agent` hosts.
- **TOOLS** (needs Ollama) — the `tool-calling` agents: `01-single-tool` (calc),
  `02-multi-tool` (routing), `03-tool-loop` (chained), `04-memory` (JetStream KV
  write verified against ground truth + recall). The Python agents call the same
  TS/Go/Python responders — so a green run is also a cross-language interop proof.

## Prerequisites

- **`nats-server`** on `PATH` (`brew install nats-server`). The harness runs it
  on an isolated port (`4399` by default, JetStream on) — it never touches a real
  server.
- **Node 20+** and **[uv](https://docs.astral.sh/uv/)** (it installs each
  example's deps on first run).
- **Ollama** (optional) — only for the TOOLS tier; if it's not reachable, that
  tier is skipped with a note. The CORE tier needs no model.
- **`nats` CLI** (optional) — used only to read the KV bucket in the memory test.

## Run

```sh
bash tests/run-all.sh           # everything (TOOLS auto-skips if no Ollama)
bash tests/run-all.sh --core    # no-LLM tier only (fast, no model needed)
bash tests/run-all.sh --tools   # tool-calling tier only (needs Ollama)
bash tests/run-all.sh --py      # Python only      (--ts for TypeScript only)
```

Each run tees a timestamped transcript to `tests/logs/run-<timestamp>.log`
(gitignored). Exit code is non-zero if anything failed.

```sh
# verify the latest run at a glance, or hand the whole thing to Claude:
sed -n '/SUMMARY/,$p' "$(ls -t tests/logs/run-*.log | head -1)"
```

## Notes

- **LLM tool-routing is probabilistic.** A small local model occasionally answers
  without calling a tool (or omits the number). The TOOLS tier retries each check
  up to `TOOL_RETRIES` (default 3) and passes on any hit — only an all-attempts
  miss is a real failure. Use a capable model for the chain/loop test:
  the harness prefers `gpt-oss` when present, else `llama3.1:8b`.
- **One agent at a time.** Between tests the harness stops the current agent
  (graceful SIGTERM, then a SIGKILL backstop) so a leaked agent can't poison the
  next test's discovery.
- **Knobs:** `NATS_TEST_PORT` (default 4399), `TOOL_RETRIES` (default 3),
  `CLIENT_MAX_S` (per-client watchdog, default 180), `OLLAMA_URL`/`OLLAMA_MODEL`.

## Files

- `run-all.sh` — entrypoint: starts NATS, runs the tiers, writes the transcript.
- `lib.sh` — helpers (process lifecycle, readiness waits, assertions, retries).
- `logs/` — transcripts + per-process logs (gitignored).
