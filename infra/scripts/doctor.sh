#!/usr/bin/env bash
# doctor — a quick "is my setup OK?" check for the workshop dev container.
# Prints every toolchain version, then tests the NATS connection and LLM config
# exactly the way the examples resolve them (NATS_CONTEXT → NATS_URL).
set -u

bold() { printf '\033[1m%s\033[0m\n' "$1"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; }
bad()  { printf '  \033[31m✗\033[0m %s\n' "$1"; }

tool_version() {
  # Go is the odd one out — `go version`, not `go --version`.
  case "$1" in
    go) go version 2>&1 ;;
    *)  "$1" --version 2>&1 ;;
  esac
}

bold "synadia-agents-labs · toolchain"
for t in node npm bun uv python3 go nats-server nats; do
  if command -v "$t" >/dev/null 2>&1; then
    ok "$(printf '%-12s %s' "$t" "$(tool_version "$t" | head -1)")"
  else
    bad "$(printf '%-12s MISSING' "$t")"
  fi
done

echo
bold "NATS connectivity"
if [ -n "${NATS_CONTEXT:-}" ]; then
  if nats --context "$NATS_CONTEXT" rtt >/dev/null 2>&1; then
    ok "reachable via context '$NATS_CONTEXT'"
  else
    bad "cannot reach context '$NATS_CONTEXT' (is it mounted? see infra/README.md)"
  fi
else
  url="${NATS_URL:-nats://nats:4222}"
  if nats --server "$url" rtt >/dev/null 2>&1; then
    ok "reachable at $url"
  else
    bad "cannot reach $url (is the nats service up? 'docker compose ps')"
  fi
fi

echo
bold "LLM (for the llm-* and tool-calling agents)"
if [ -n "${OPENROUTER_API_KEY:-}" ]; then
  ok "OpenRouter key set${OPENROUTER_MODEL:+ (model $OPENROUTER_MODEL)}"
elif [ -n "${OLLAMA_URL:-}" ]; then
  ok "Ollama at $OLLAMA_URL${OLLAMA_MODEL:+ (model $OLLAMA_MODEL)}"
else
  bad "no LLM configured — set OPENROUTER_API_KEY in infra/.env (core examples still work without one)"
fi
