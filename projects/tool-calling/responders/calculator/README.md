# calculator responder

Answers `tools.calculator` — a single binary arithmetic operation. Pick **one**
language; the three are interchangeable.

All three join the **queue group `calculators`**, so you can also run **many at
once**: NATS delivers each request to exactly one member, load-balancing the
fleet. See ["Run a responder fleet"](../../README.md#run-a-responder-fleet--queue-groups)
in the project README.

**Contract**

```
request : {"a": number, "op": "+" | "-" | "*" | "/", "b": number}
reply   : the result as a string, e.g. "437"   (or "error: …")
```

**Run** (set `NATS_URL` first if your server isn't on localhost):

```sh
# TypeScript
cd typescript && npm install && npm start

# Go
cd go && go run .

# Python (uv)
cd python && uv run python responder.py
```

**Test it without an agent** — any NATS client works:

```sh
nats req tools.calculator '{"a":23,"op":"*","b":19}'     # → 437
nats req tools.calculator '{"a":10,"op":"/","b":0}'      # → error: division by zero
```

Each responder logs `served: {"a":23,…} -> 437` for every request it answers —
with several running, that's how you see who got the work.
