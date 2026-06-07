# calculator responder

Answers `tools.calculator` — a single binary arithmetic operation. Pick **one**
language; the three are interchangeable.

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

# Python
cd python && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt \
  && .venv/bin/python responder.py
```

**Test it without an agent** — any NATS client works:

```sh
nats req tools.calculator '{"a":23,"op":"*","b":19}'     # → 437
nats req tools.calculator '{"a":10,"op":"/","b":0}'      # → error: division by zero
```
