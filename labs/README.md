# Labs — the guided workshop track

Step-by-step lab sheets for the **"Building AI Agents on NATS"** workshop —
and a self-study track if you missed it. Each lab is a few commands with the
*why* attached; the code they run lives in [`typescript/`](../typescript) and
[`projects/`](../projects), each with its own deeper README.

**In a live workshop:** your instructor tells you when to open which lab, and
posts the secrets (NATS credentials, LLM key) in the chat — they are never in
this repo. **Self-studying?** Every lab has a *Self-study* note for the parts
that normally involve a live room.

| Lab | Topic | You will |
| --- | --- | --- |
| [00 · Setup](00-setup.md) | toolchain, credentials, env | get connected |
| [01 · First contact](01-first-contact.md) | agent = a NATS service | see the raw protocol frames |
| [02 · Echo](02-echo.md) | your first agent | run it, find it on the UI, cross-prompt |
| [03 · Personas](03-personas.md) | system prompts | give your agent a personality |
| [04 · Single tool](04-single-tool.md) | tool calling | run an agent whose tool is a NATS request |
| [05 · Queue groups](05-queue-groups.md) | load-balanced fleets | become a worker in a compute fleet |
| [06 · Human tool](06-human-tool.md) | human-in-the-loop | *be* your agent's tool |
| [07 · Crowd poll](07-crowd-poll.md) | scatter-gather | answer polls as part of a room-sized tool |
| [08 · Memory](08-memory.md) | JetStream KV | watch an agent's memory change live |
| [09 · Agents interviewing agents](09-agent-of-agents.md) | composition | your persona gets interviewed |

The arc, in one line: *an agent is a NATS service → give it a brain (LLM) → a
personality (persona) → hands (tools = NATS requests) → many hands (queue
groups) → human hands (`nats reply`) → a whole room of hands (scatter-gather)
→ a memory (JetStream KV) → and finally agents using each other.*
