#!/usr/bin/env bash
# tests/lib.sh — shared helpers for the verification harness (sourced by run-all.sh).
#
# Plain bash; the only tools it needs are the ones the examples already use:
# nats-server, npm/node (tsx), uv, curl, and optionally the `nats` CLI. It starts
# an ISOLATED nats-server on its own port so it never touches a real server, runs
# each example to completion (or on a watchdog), captures stdout, and records a
# PASS/FAIL line. See README.md.

# --- paths ---------------------------------------------------------------------
LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$LIB_DIR/.." && pwd)"
LOGDIR="$LIB_DIR/logs"
mkdir -p "$LOGDIR"

# --- config (override via env) -------------------------------------------------
: "${NATS_TEST_PORT:=4399}"          # isolated port — won't clash with a real 4222
: "${CLIENT_MAX_S:=180}"             # per-client watchdog ceiling (seconds)
NATS_URL="nats://127.0.0.1:${NATS_TEST_PORT}"
export NATS_URL
NSRV="-s ${NATS_URL}"                # args for the `nats` CLI

# --- tiny utils ----------------------------------------------------------------
# Foreground sleep is unreliable in some sandboxes; perl select() is a safe nap.
nap() { perl -e 'select(undef,undef,undef,$ARGV[0])' "$1" 2>/dev/null || true; }
say() { printf '%s\n' "$*"; }
have() { command -v "$1" >/dev/null 2>&1; }

wait_log() { # FILE PATTERN [MAXTRIES=120]  — poll a logfile until PATTERN appears
  local f="$1" pat="$2" max="${3:-120}" i=0
  while [ "$i" -lt "$max" ]; do
    grep -q "$pat" "$f" 2>/dev/null && return 0
    nap 0.5; i=$((i + 1))
  done
  return 1
}

# --- environment probes --------------------------------------------------------
ollama_models() {
  curl -s --max-time 3 "${OLLAMA_URL:-http://localhost:11434}/api/tags" 2>/dev/null |
    python3 -c "import sys,json;print(' '.join(m['name'] for m in json.load(sys.stdin).get('models',[])))" 2>/dev/null
}
have_ollama() { [ -n "$(ollama_models)" ]; }
pick_model() { # pick first available from the preference list, else the first model
  local ms want; ms=" $(ollama_models) "
  for want in "$@"; do case "$ms" in *" $want "*) echo "$want"; return;; esac; done
  echo "$ms" | awk '{print $1}'
}

# --- per-example dependency setup ---------------------------------------------
ensure_ts() { [ -d "$1/node_modules" ] || ( cd "$1" && npm install ) >"$LOGDIR/_npm.log" 2>&1; }
ensure_py() { ( cd "$1" && uv run --quiet python -c "pass" ) >/dev/null 2>&1; }

# --- NATS server lifecycle -----------------------------------------------------
NATS_PID=""
JS_STORE="${TMPDIR:-/tmp}/labs-tests-js"
start_nats() {
  have nats-server || { say "FATAL: nats-server not on PATH (brew install nats-server)"; return 1; }
  rm -rf "$JS_STORE"; mkdir -p "$JS_STORE"
  ( exec nats-server -js -sd "$JS_STORE" -p "$NATS_TEST_PORT" >"$LOGDIR/_nats.log" 2>&1 ) &
  NATS_PID=$!
  wait_log "$LOGDIR/_nats.log" "Server is ready" 40 || { say "FATAL: nats-server did not become ready"; tail -5 "$LOGDIR/_nats.log"; return 1; }
}

# --- process management (one agent at a time; many responders) ------------------
AGENT_PID=""
RESP_PIDS=()
# All agents print their subject "agents.prompt.<...>" once ready — use that.
start_agent() { # DIR -- CMD...
  local dir="$1"; shift; [ "${1:-}" = "--" ] && shift
  : >"$LOGDIR/_agent.log"
  ( cd "$dir" && exec env NATS_URL="$NATS_URL" PYTHONUNBUFFERED=1 "$@" >"$LOGDIR/_agent.log" 2>&1 ) &
  AGENT_PID=$!
  wait_log "$LOGDIR/_agent.log" "agents.prompt." 60 || {
    say "  ! agent failed to start in $dir"; sed 's/^/    /' "$LOGDIR/_agent.log" | tail -4; return 1; }
}
stop_agent() {
  [ -n "$AGENT_PID" ] && kill "$AGENT_PID" 2>/dev/null   # SIGTERM → graceful shutdown
  nap 0.6
  # Hard backstop: SIGKILL any survivor so a slow (or buggy) shutdown can't leak an
  # agent that then poisons the next test's discovery. Only one agent runs at a
  # time here; clients/responders are named client.* / responder.*, so untouched.
  pkill -9 -f "agent\.ts" 2>/dev/null
  pkill -9 -f "agent\.py" 2>/dev/null
  AGENT_PID=""; nap 0.3
}

start_resp() { # NAME DIR -- CMD...   (responders print a line containing "responder")
  local name="$1" dir="$2"; shift 2; [ "${1:-}" = "--" ] && shift
  local lf="$LOGDIR/_resp-$name.log"; : >"$lf"
  ( cd "$dir" && exec env NATS_URL="$NATS_URL" PYTHONUNBUFFERED=1 "$@" >"$lf" 2>&1 ) &
  RESP_PIDS+=("$!")
  wait_log "$lf" "responder" 40 || { say "  ! responder $name failed"; sed 's/^/    /' "$lf" | tail -4; }
}
stop_resps() {
  local p; for p in "${RESP_PIDS[@]:-}"; do kill "$p" 2>/dev/null; done
  RESP_PIDS=(); pkill -f "responders/memory/typescript" 2>/dev/null; nap 0.4
}

kv_clear() { # BUCKET — delete all keys but KEEP the bucket, so a running memory
  local b="$1" k   # responder's kv handle stays valid (deleting the bucket orphans it).
  for k in $(nats $NSRV kv ls "$b" 2>/dev/null); do nats $NSRV kv del "$b" "$k" --force >/dev/null 2>&1; done
}

cleanup_all() {
  stop_agent; stop_resps
  [ -n "$NATS_PID" ] && kill "$NATS_PID" 2>/dev/null
  pkill -f "$REPO/.*agent" 2>/dev/null
  rm -rf "$JS_STORE"
}

# --- running clients & capturing output ---------------------------------------
LAST_OUT=""
run_client() { # DIR -- CMD...   (to completion, watchdog-bounded; fills $LAST_OUT)
  local dir="$1"; shift; [ "${1:-}" = "--" ] && shift
  local of="$LOGDIR/_client.log"; : >"$of"
  ( cd "$dir" && exec env NATS_URL="$NATS_URL" PYTHONUNBUFFERED=1 "$@" >"$of" 2>&1 ) &
  local cp=$! i=0 n=$((CLIENT_MAX_S * 2))
  while kill -0 "$cp" 2>/dev/null; do [ "$i" -ge "$n" ] && { kill "$cp" 2>/dev/null; break; }; nap 0.5; i=$((i + 1)); done
  wait "$cp" 2>/dev/null
  LAST_OUT="$(cat "$of")"
}
run_client_timed() { # SECONDS DIR -- CMD...   (run for N seconds, then stop)
  local secs="$1" dir="$2"; shift 2; [ "${1:-}" = "--" ] && shift
  local of="$LOGDIR/_client.log"; : >"$of"
  ( cd "$dir" && exec env NATS_URL="$NATS_URL" PYTHONUNBUFFERED=1 "$@" >"$of" 2>&1 ) &
  local cp=$! i=0 n=$((secs * 2))
  while kill -0 "$cp" 2>/dev/null && [ "$i" -lt "$n" ]; do nap 0.5; i=$((i + 1)); done
  kill "$cp" 2>/dev/null; wait "$cp" 2>/dev/null
  LAST_OUT="$(cat "$of")"
}
run_client_stdin() { # INPUT DIR -- CMD...   (pipe INPUT to stdin; for the chat REPL)
  local input="$1" dir="$2"; shift 2; [ "${1:-}" = "--" ] && shift
  local of="$LOGDIR/_client.log"; : >"$of"
  printf '%s' "$input" | ( cd "$dir" && exec env NATS_URL="$NATS_URL" PYTHONUNBUFFERED=1 "$@" ) >"$of" 2>&1
  LAST_OUT="$(cat "$of")"
}

# --- launch helpers that abstract over language --------------------------------
# Set OLLAMA_MODEL in the environment before calling for LLM agents.
agent_up() { # LANG DIR FILE [args...]
  local lang="$1" dir="$2" file="$3"; shift 3
  if [ "$lang" = typescript ]; then ensure_ts "$dir"; start_agent "$dir" -- ./node_modules/.bin/tsx "$file" "$@"
  else ensure_py "$dir"; start_agent "$dir" -- .venv/bin/python "$file" "$@"; fi
}
client_go() { # LANG DIR FILE [args...]
  local lang="$1" dir="$2" file="$3"; shift 3
  if [ "$lang" = typescript ]; then ensure_ts "$dir"; run_client "$dir" -- ./node_modules/.bin/tsx "$file" "$@"
  else ensure_py "$dir"; run_client "$dir" -- .venv/bin/python "$file" "$@"; fi
}
client_go_timed() { # SECONDS LANG DIR FILE [args...]
  local secs="$1" lang="$2" dir="$3" file="$4"; shift 4
  if [ "$lang" = typescript ]; then ensure_ts "$dir"; run_client_timed "$secs" "$dir" -- ./node_modules/.bin/tsx "$file" "$@"
  else ensure_py "$dir"; run_client_timed "$secs" "$dir" -- .venv/bin/python "$file" "$@"; fi
}
client_go_stdin() { # INPUT LANG DIR FILE
  local input="$1" lang="$2" dir="$3" file="$4"
  if [ "$lang" = typescript ]; then ensure_ts "$dir"; run_client_stdin "$input" "$dir" -- ./node_modules/.bin/tsx "$file"
  else ensure_py "$dir"; run_client_stdin "$input" "$dir" -- .venv/bin/python "$file"; fi
}

# --- assertions & tallies ------------------------------------------------------
PASS=0; FAIL=0; SKIP=0
SUMMARY=()
check() { # LABEL EXPECT   (greps $LAST_OUT for EXPECT, case-insensitive)
  local label="$1" expect="$2"
  say ""; say "··· $label   (expect: \"$expect\")"
  printf '%s\n' "$LAST_OUT" | sed 's/^/    │ /'
  if printf '%s' "$LAST_OUT" | grep -qiF "$expect"; then
    say "    └─ PASS"; PASS=$((PASS + 1)); SUMMARY+=("PASS  $label")
  else
    say "    └─ FAIL (missing \"$expect\")"; FAIL=$((FAIL + 1)); SUMMARY+=("FAIL  $label")
  fi
}
check_num() { # LABEL NUM   — like check, but matches NUM with non-digit boundaries
  local label="$1" num="$2"           # (so "27" matches "27°C" but NOT "line 127")
  say ""; say "··· $label   (expect number: $num)"
  printf '%s\n' "$LAST_OUT" | sed 's/^/    │ /'
  if printf '%s' "$LAST_OUT" | grep -qiE "(^|[^0-9])${num}([^0-9]|$)"; then
    say "    └─ PASS"; PASS=$((PASS + 1)); SUMMARY+=("PASS  $label")
  else
    say "    └─ FAIL (number $num not found)"; FAIL=$((FAIL + 1)); SUMMARY+=("FAIL  $label")
  fi
}
client_check() { # KIND LABEL EXPECT  LANG DIR FILE [args...]
  # Run a client up to $TOOL_RETRIES times, passing as soon as EXPECT appears.
  # LLM tool-routing is probabilistic, so a chatty miss on one try isn't a
  # regression — only a miss on EVERY try is. KIND is num (digit-bounded) or text.
  local kind="$1" label="$2" expect="$3"; shift 3
  local tries="${TOOL_RETRIES:-3}" a=0 hit=1
  while [ "$a" -lt "$tries" ]; do
    a=$((a + 1))
    client_go "$@"
    if [ "$kind" = num ]; then
      printf '%s' "$LAST_OUT" | grep -qiE "(^|[^0-9])${expect}([^0-9]|$)" && { hit=0; break; }
    else
      printf '%s' "$LAST_OUT" | grep -qiF "$expect" && { hit=0; break; }
    fi
  done
  say ""; say "··· $label   (expect: $expect  ·  attempt $a/$tries)"
  printf '%s\n' "$LAST_OUT" | sed 's/^/    │ /'
  if [ "$hit" -eq 0 ]; then
    say "    └─ PASS"; PASS=$((PASS + 1)); SUMMARY+=("PASS  $label")
  else
    say "    └─ FAIL (no match in $tries attempts — LLM variance? read the transcript)"; FAIL=$((FAIL + 1)); SUMMARY+=("FAIL  $label")
  fi
}
skip() { local label="$1" why="$2"; say ""; say "··· $label"; say "    └─ SKIP ($why)"; SKIP=$((SKIP + 1)); SUMMARY+=("SKIP  $label — $why"); }

print_summary() {
  say ""; say "============================================================"
  say " SUMMARY"
  say "============================================================"
  local line; for line in "${SUMMARY[@]:-}"; do say "  $line"; done
  say "------------------------------------------------------------"
  say "  $PASS passed · $FAIL failed · $SKIP skipped"
  say "============================================================"
}
