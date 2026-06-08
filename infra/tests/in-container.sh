#!/usr/bin/env bash
# Container-side smoke checks — run INSIDE the dev service by infra/tests/smoke.sh.
#
# Proves all three runtimes and a protocol roundtrip against the local `nats`
# service. Examples are copied into the container's /tmp (and node_modules/.venv
# dropped) so the host working tree is never touched and there's no host↔linux
# binary mismatch. Exits non-zero if any check fails.
set -uo pipefail

fail=0
note() { printf '\n\033[1m== %s ==\033[0m\n' "$1"; }
ok()   { printf '  \033[32mPASS\033[0m %s\n' "$1"; }
bad()  { printf '  \033[31mFAIL\033[0m %s\n' "$1"; fail=1; }

wait_for() { # file regex [timeout_s]
  local f="$1" pat="$2" n="${3:-40}" i=0
  while [ "$i" -lt "$n" ]; do
    grep -qiE "$pat" "$f" 2>/dev/null && return 0
    sleep 1; i=$((i+1))
  done
  return 1
}

SRC=/workspace
W=/tmp/labs-smoke
rm -rf "$W"; mkdir -p "$W"

note "TypeScript — echo agent + discover client"
cp -r "$SRC/typescript/agent/01-echo"      "$W/ts-echo"
cp -r "$SRC/typescript/client/01-discover" "$W/ts-discover"
rm -rf "$W"/ts-echo/node_modules "$W"/ts-discover/node_modules
( cd "$W/ts-echo"     && npm install --no-audit --no-fund --silent )
( cd "$W/ts-discover" && npm install --no-audit --no-fund --silent )
( cd "$W/ts-echo" && exec ./node_modules/.bin/tsx agent.ts ) >/tmp/ts-echo.log 2>&1 &
TS=$!
if wait_for /tmp/ts-echo.log "listening" 30; then ok "echo agent up"; else bad "echo agent did not start"; sed -n '1,15p' /tmp/ts-echo.log; fi
# Capture then grep — never `… | grep -q` here: grep -q short-circuits, SIGPIPEs
# the upstream tsx, and pipefail would surface that as a false failure.
( cd "$W/ts-discover" && timeout 30 ./node_modules/.bin/tsx client.ts ) >/tmp/ts-disc.log 2>&1 || true
if grep -q "echo/" /tmp/ts-disc.log; then
  ok "discovered $(grep -oE 'echo/[^ ]+' /tmp/ts-disc.log | head -1)"
else bad "discover found no agent"; sed -n '1,15p' /tmp/ts-disc.log; fi
kill "$TS" 2>/dev/null; pkill -f "tsx agent.ts" 2>/dev/null; sleep 1

note "Python — echo agent (uv) discovered by the TS client (cross-language)"
cp -r "$SRC/python/agent/01-echo" "$W/py-echo"; rm -rf "$W"/py-echo/.venv
( cd "$W/py-echo" && exec env PYTHONUNBUFFERED=1 uv run python agent.py ) >/tmp/py-echo.log 2>&1 &
PY=$!
if wait_for /tmp/py-echo.log "listening" 90; then ok "echo agent up (uv built the venv)"; else bad "echo agent did not start"; sed -n '1,20p' /tmp/py-echo.log; fi
( cd "$W/ts-discover" && timeout 30 ./node_modules/.bin/tsx client.ts ) >/tmp/py-disc.log 2>&1 || true
if grep -q "echo/" /tmp/py-disc.log; then
  ok "TS client discovered the Python agent"
else bad "TS client did not discover the Python agent"; sed -n '1,15p' /tmp/py-disc.log; fi
kill "$PY" 2>/dev/null; pkill -f "agent.py" 2>/dev/null; sleep 1

note "Go 1.25 — compile a responder module"
if ( cd "$SRC/projects/tool-calling/responders/calculator/go" && go build -o /tmp/calc . ); then
  ok "go build → /tmp/calc ($(stat -c%s /tmp/calc) bytes)"
else bad "go build"; fi

echo
if [ "$fail" -eq 0 ]; then echo "container smoke: ALL PASS"; else echo "container smoke: FAILURES ABOVE"; fi
exit "$fail"
