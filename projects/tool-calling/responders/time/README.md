# time responder

Answers `tools.time` — the simplest possible tool backend. It takes **no
arguments** and returns the **current UTC time**, something an LLM cannot know on
its own. Pick **one** language; the three are interchangeable.

**Contract**

```
request : (ignored)
reply   : current UTC time, ISO-8601, e.g. "2026-06-07T19:30:00Z"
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
nats req tools.time ""        # → 2026-06-07T19:30:00Z
```

Used by the [`02-multi-tool`](../../typescript/02-multi-tool) agent as the
`get_current_time` tool.
