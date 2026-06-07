# temperature responder

Answers `tools.temperature` — given a location, return the current temperature.
Two variants answer the **same subject**, so you can swap them without touching
the agent:

- **[`mock/`](mock/)** — a deterministic lookup table, fully **offline**. Best
  for workshops and reliable demos. (TS/Go/Python.)
- **[`live/`](live/)** — calls a real weather API ([Open-Meteo](https://open-meteo.com),
  **no API key**): geocode the place name, then fetch the current temperature.
  (TypeScript; needs internet.)

> This is the lesson: a tool's backend can be a stub today and a real service
> tomorrow; the agent calls `tools.temperature` either way.

**Contract**

```
request : {"location": "Berlin"}
reply   : the temperature as a string, e.g. "19°C"   (or "error: …")
```

**Run the mock** (pick one language; set `NATS_URL` if not localhost):

```sh
cd mock/typescript && npm install && npm start
# …or:  cd mock/go && go run .
# …or:  cd mock/python && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt \
#         && .venv/bin/python responder.py
```

**Run the live (Open-Meteo) version** instead — same subject, real data, no key:

```sh
cd live/typescript && npm install && npm start
```

**Test it without an agent:**

```sh
nats req tools.temperature '{"location":"Berlin"}'      # → 19°C
nats req tools.temperature '{"location":"Reykjavik"}'   # → 4°C
nats req tools.temperature '{"location":"Atlantis"}'    # → error: unknown location 'Atlantis'
```

The mock knows: Berlin, Tokyo, Reykjavik, Cairo, Oslo, London, New York, Sydney.
Used by the [`02-multi-tool`](../../typescript/02-multi-tool) agent as the
`get_temperature` tool.
