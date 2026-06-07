#!/usr/bin/env bash
# tests/run-all.sh — run the examples end-to-end and write a transcript you can
# read (or hand to Claude Code) to verify everything still works.
#
#   bash tests/run-all.sh                # everything (skips the LLM tier if no Ollama)
#   bash tests/run-all.sh --core         # only the no-LLM tier (fast, no model needed)
#   bash tests/run-all.sh --tools        # only the tool-calling tier (needs Ollama)
#   bash tests/run-all.sh --py           # Python only   (--ts for TypeScript only)
#
# It boots an ISOLATED nats-server (port 4399 by default, JetStream on), runs each
# example, prints the prompt + the actual reply + PASS/FAIL, and tees the whole
# transcript to tests/logs/run-<timestamp>.log. Nothing here is a CI gate — it's a
# local "does it all still run?" check and a teaching artifact.
set -u

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=tests/lib.sh
source "$HERE/lib.sh"

# --- args ----------------------------------------------------------------------
TIERS="all"; LANGS="typescript python"
while [ $# -gt 0 ]; do
  case "$1" in
    --core)  TIERS="core";  shift ;;
    --tools) TIERS="tools"; shift ;;
    --all)   TIERS="all";   shift ;;
    --ts)    LANGS="typescript"; shift ;;
    --py)    LANGS="python";     shift ;;
    -h|--help)
      grep '^#' "$HERE/run-all.sh" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) say "unknown arg: $1 (try --help)"; exit 2 ;;
  esac
done

ext_of() { [ "$1" = typescript ] && echo ts || echo py; }

# --- tiers ---------------------------------------------------------------------
SAMPLE="$LOGDIR/sample.txt"; printf 'hello from the verification harness\n' >"$SAMPLE"
CHAT_IN=$'hello\nwhat did I just say?\n/quit\n'

core_tier() {
  local lang="$1" ext; ext="$(ext_of "$lang")"
  say ""; say "##################### CORE · $lang (no LLM) #####################"

  # echo agent → discover + prompt
  if agent_up "$lang" "$REPO/$lang/agent/01-echo" "agent.$ext"; then
    client_go "$lang" "$REPO/$lang/client/01-discover" "client.$ext"
    check "[$lang] 01-discover" "echo"
    client_go "$lang" "$REPO/$lang/client/02-prompt-text" "client.$ext" "hello world"
    check "[$lang] 02-prompt-text" "echo: hello world"
    stop_agent
  else
    skip "[$lang] 01-discover / 02-prompt-text" "echo agent did not start"
  fi

  # reference agent (snappy heartbeat) → chat + attachment + liveness.
  # Chat runs first so the Python reference-agent's turn-2 recap is clean in the
  # transcript. Assertions stay client-level / cross-language: the TS SDK
  # ReferenceAgent is a plain echo, while the Python labs reference-agent also
  # recaps history and notes attachments — so we assert what BOTH produce.
  export NATS_AGENT_HEARTBEAT_INTERVAL=2
  if agent_up "$lang" "$REPO/$lang/agent/reference-agent" "agent.$ext"; then
    client_go_stdin "$CHAT_IN" "$lang" "$REPO/$lang/client/06-chat" "client.$ext"
    check "[$lang] 06-chat (multi-turn REPL)" "2 turn(s)"
    client_go "$lang" "$REPO/$lang/client/03-prompt-attachment" "client.$ext" "$SAMPLE"
    check "[$lang] 03-prompt-attachment" "describe this file"
    client_go_timed 10 "$lang" "$REPO/$lang/client/05-liveness" "client.$ext"
    check "[$lang] 05-liveness" "online=true"
    stop_agent
  else
    skip "[$lang] reference-agent tests" "reference-agent did not start"
  fi
  unset NATS_AGENT_HEARTBEAT_INTERVAL
}

tools_setup() {
  local R="$REPO/projects/tool-calling/responders"
  ensure_py "$R/calculator/python";       start_resp calc "$R/calculator/python"       -- .venv/bin/python responder.py
  ensure_py "$R/time/python";             start_resp time "$R/time/python"             -- .venv/bin/python responder.py
  ensure_py "$R/temperature/mock/python"; start_resp temp "$R/temperature/mock/python" -- .venv/bin/python responder.py
  ensure_ts "$R/memory/typescript";       start_resp memory "$R/memory/typescript"     -- npm start
}

tools_tier() {
  local lang="$1" ext; ext="$(ext_of "$lang")"
  local TC="$REPO/projects/tool-calling/$lang" CLIENT="$REPO/$lang/client/02-prompt-text"
  say ""; say "############ TOOLS · $lang (fast=$MODEL_FAST loop=$MODEL_LOOP) ############"

  export OLLAMA_MODEL="$MODEL_FAST"
  if agent_up "$lang" "$TC/01-single-tool" "agent.$ext"; then
    client_check num "[$lang] tools/01-single-tool (calculator)" 437 \
      "$lang" "$CLIENT" "client.$ext" "What is 23 times 19?"; stop_agent
  else skip "[$lang] tools/01-single-tool" "agent did not start"; fi

  if agent_up "$lang" "$TC/02-multi-tool" "agent.$ext"; then
    client_check num "[$lang] tools/02-multi-tool (temperature route)" 27 \
      "$lang" "$CLIENT" "client.$ext" "How warm is it in Tokyo right now? Give the number in °C."; stop_agent
  else skip "[$lang] tools/02-multi-tool" "agent did not start"; fi

  export OLLAMA_MODEL="$MODEL_LOOP"
  if agent_up "$lang" "$TC/03-tool-loop" "agent.$ext"; then
    client_check num "[$lang] tools/03-tool-loop (chained)" 15 \
      "$lang" "$CLIENT" "client.$ext" "How much warmer is Berlin than Reykjavik? Answer in °C."; stop_agent
  else skip "[$lang] tools/03-tool-loop" "agent did not start"; fi

  export OLLAMA_MODEL="$MODEL_FAST"
  if agent_up "$lang" "$TC/04-memory" "agent.$ext"; then
    # remember: retry until the KV bucket actually holds the value (the tool call is probabilistic)
    local a=0 kv=""
    while [ "$a" -lt "${TOOL_RETRIES:-3}" ]; do
      a=$((a + 1)); kv_clear agent_memory
      client_go "$lang" "$CLIENT" "client.$ext" "Please remember that my favorite color is blue."
      kv="$(nats $NSRV kv ls agent_memory 2>/dev/null | while read -r k; do nats $NSRV kv get agent_memory "$k" --raw 2>/dev/null; done | tr '\n' ' ')"
      case "$kv" in *blue*) break ;; esac
    done
    LAST_OUT="KV bucket 'agent_memory' now holds: ${kv:-(empty)}   (attempt $a/${TOOL_RETRIES:-3})"
    check "[$lang] tools/04-memory (KV write, ground truth)" "blue"
    client_check text "[$lang] tools/04-memory (recall)" blue \
      "$lang" "$CLIENT" "client.$ext" "What is my favorite color?"
    stop_agent
  else skip "[$lang] tools/04-memory" "agent did not start"; fi
  unset OLLAMA_MODEL
}

# --- run -----------------------------------------------------------------------
LOG="$LOGDIR/run-$(date +%Y%m%d-%H%M%S).log"
exec > >(tee "$LOG") 2>&1
trap 'cleanup_all; nap 0.2' EXIT INT TERM

say "============================================================"
say " synadia-agents-labs · verification harness"
say " $(date)"
say "============================================================"
say " repo:        $REPO"
say " nats-server: $(nats-server --version 2>/dev/null || echo MISSING)  (isolated port $NATS_TEST_PORT, JetStream)"
say " ollama:      $(have_ollama && ollama_models || echo 'not reachable — TOOLS tier will be skipped')"
say " languages:   $LANGS"
say " transcript:  $LOG"

start_nats || exit 1

if [ "$TIERS" = all ] || [ "$TIERS" = core ]; then
  for L in $LANGS; do core_tier "$L"; done
fi

if [ "$TIERS" = all ] || [ "$TIERS" = tools ]; then
  if have_ollama; then
    MODEL_FAST="$(pick_model llama3.1:8b llama3.2 qwen2.5:latest)"
    MODEL_LOOP="$(pick_model gpt-oss:latest gpt-oss llama3.1:8b)"
    tools_setup
    for L in $LANGS; do tools_tier "$L"; done
    stop_resps
  else
    skip "TOOLS tier" "no Ollama on ${OLLAMA_URL:-http://localhost:11434} (set OLLAMA_URL or start Ollama)"
  fi
fi

print_summary
[ "$FAIL" -eq 0 ]
