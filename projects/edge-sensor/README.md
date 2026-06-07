# Project · edge-sensor

> An LLM agent in the **cloud** reads a temperature sensor on a **separate edge
> network** — by calling a tool that bridges two different NATS systems. The
> agent holds one NATS connection and no idea where the data comes from.

```
   ┌─────────────────────────────┐
   │  agent (LLM + 1 tool)       │   connection: CLOUD NATS (e.g. NGS)
   └──────────────┬──────────────┘
                  │  read_chip_temp → nc.request("sensors.chip_temp")
                  ▼
          ☁  CLOUD NATS  ☁
                  ▲
                  │  serves sensors.chip_temp
   ┌──────────────┴──────────────┐
   │  bridge (Go microservice)   │   TWO connections: cloud + edge
   └──────────────┬──────────────┘
                  │  nc.request("ionode-01.hal.chip_temp")
                  ▼
          🖥  EDGE NATS  🖥
                  ▲
                  │  answers ionode-01.hal.chip_temp → "45.0"
   ┌──────────────┴──────────────┐
   │  mock-sensor (Go)           │   stands in for real hardware
   └─────────────────────────────┘
```

The agent never knows the sensor lives on a different NATS domain — it just calls
a subject. **That separation is the whole point:** your existing edge
infrastructure becomes an agent capability without the agent embedding any of it.

## What's here

| Path | What it is |
| ---- | ---------- |
| `agent/typescript/` | The tool-calling agent (published SDK). Connects to the **cloud** only. |
| `bridge/go/` | The Go microservice — **two** connections: serves `sensors.chip_temp` on the cloud, reads the sensor on the edge. |
| `mock-sensor/go/` | A stand-in sensor so the demo runs with no hardware. Answers on the **edge**. |

The Go programs are reused from the `nats-agent-edge-sensor` demo (Go where it
already exists, per the repo convention; the agent side is TypeScript).

## Run (two local NATS = "cloud" + "edge")

Six terminals. For the demo, two local servers stand in for the two domains:

```sh
# 1. CLOUD nats
nats-server -p 4222

# 2. EDGE nats
nats-server -p 4223

# 3. mock sensor (on the edge)
cd mock-sensor/go && go run .

# 4. bridge (cloud 4222 + edge 4223)
cd bridge/go && go run .

# 5. agent (on the cloud; tool-capable model — gpt-oss locally, or OpenRouter)
cd agent/typescript && npm install && OLLAMA_MODEL=gpt-oss npm start

# 6. prompt it
cd ../../../../typescript/client/02-prompt-text
npm start -- "What's the chip temperature, and is it overheating?"
```

Watch terminal 4 (the bridge) log `chip_temp -> 45.0` as the request crosses
domains. To make the chip "heat up", run the mock with
`MOCK_TEMP=70 MOCK_RISE_C_PER_S=2 go run .` and ask again — the agent's verdict
flips.

## The real topology

In production the two NATS systems are genuinely separate: the **cloud** is
NGS / synadia-cloud, and the **edge** is a NATS on your local network (or a leaf
node) where devices live. Point the agent and the bridge's cloud side at your
cloud context (`NATS_CONTEXT=…`, or `NATS_URL` + `NATS_CREDS`), and the bridge's
edge side (`EDGE_NATS_URL`) plus the sensor at the edge. Nothing else changes —
that's the lesson.

## Configuration

| Component       | Cloud connection                                   | Edge connection                  | Other |
| --------------- | -------------------------------------------------- | -------------------------------- | ----- |
| **agent**       | `NATS_CONTEXT` → `NATS_URL` → `localhost:4222`     | —                                | `OLLAMA_MODEL` / `OPENROUTER_API_KEY` |
| **bridge**      | `NATS_URL` (+`NATS_CREDS`) or `NATS_CONTEXT`, else `localhost:4222` | `EDGE_NATS_URL` (def `localhost:4223`) | — |
| **mock-sensor** | —                                                  | `NATS_URL` (def `localhost:4223`) | `MOCK_TEMP`, `MOCK_RISE_C_PER_S` |
