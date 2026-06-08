#!/usr/bin/env bash
# infra/tests/smoke.sh — verify the workshop dev CONTAINER (image + compose + toolchain).
#
# This is NOT the example harness — that's tests/run-all.sh, which verifies the
# examples and already runs in CI. This checks the container itself: the image
# builds, `doctor` is happy, and one example of EACH runtime completes a protocol
# roundtrip (TypeScript, Python, Go) against the local `nats` service. The example
# copies happen inside the container's /tmp, so your host tree is never touched.
#
#   bash infra/tests/smoke.sh             # build → up → checks → down
#   KEEP_UP=1 bash infra/tests/smoke.sh   # leave the stack running afterwards
set -euo pipefail

cd "$(dirname "$0")/../.."          # repo root
C=(docker compose -f infra/docker-compose.yml)

echo "==> build image";        "${C[@]}" build dev
echo "==> up (nats + dev)";    "${C[@]}" up -d
trap '[ -n "${KEEP_UP:-}" ] || "${C[@]}" down' EXIT

echo "==> doctor";             "${C[@]}" exec -T dev doctor
echo "==> runtime checks";     "${C[@]}" exec -T dev bash /workspace/infra/tests/in-container.sh
echo "==> container smoke OK"
