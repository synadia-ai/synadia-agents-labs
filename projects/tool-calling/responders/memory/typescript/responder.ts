// responder.ts — a JetStream KV-backed memory service. NOT the agent SDK: plain
// NATS + a JetStream KV bucket, fronting three subjects so a tool-calling agent
// can remember, recall, and list facts.
//
// This is the headline NATS-native example: the agent's "memory" is a real KV
// bucket. It persists across agent restarts and is shared by every agent
// instance — with no database to run and no state kept in the agent itself.
//
// Subjects / contract:
//   tools.memory.set   {"key": "...", "value": "..."}  → "stored '<key>'"
//   tools.memory.get   {"key": "..."}                  → the value (or "not found: '<key>'")
//   tools.memory.list  (none)                          → "key = value" lines (or "(memory is empty)")
//
// Requires JetStream — run the server with `nats-server -js`.
// Connection resolution (same as every example in this repo):
//   $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222
// (Plain NATS on the wire — the agent SDK is used only to read your `nats`
// CLI context, e.g. to pick up the creds of a cloud server.)

import { connect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { Kvm } from "@nats-io/kv";

const BUCKET = "agent_memory";

async function main(): Promise<void> {
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await connect(opts);

  // Open (creating if needed) the KV bucket. This is the only JetStream-specific
  // call; everything below is ordinary request/reply. The size cap matters on
  // managed servers (e.g. Synadia Cloud): accounts there REQUIRE max_bytes on
  // stream creation — without it the bucket cannot be created.
  const kvm = new Kvm(nc);
  const kv = await kvm.create(BUCKET, { max_bytes: 1024 * 1024 });

  async function listAll(): Promise<string> {
    const lines: string[] = [];
    for await (const key of await kv.keys()) {
      const entry = await kv.get(key);
      if (entry && entry.operation === "PUT") lines.push(`${key} = ${entry.string()}`);
    }
    return lines.length > 0 ? lines.join("\n") : "(memory is empty)";
  }

  // One async loop per subject. Each decodes its request, touches the bucket,
  // and replies with a short string the LLM can use.
  void (async () => {
    for await (const msg of nc.subscribe("tools.memory.set")) {
      let out = "error: bad request";
      try {
        const { key, value } = JSON.parse(msg.string()) as { key: string; value: string };
        await kv.put(key, value);
        out = `stored '${key}'`;
      } catch {
        /* leave error */
      }
      msg.respond(out);
    }
  })();

  void (async () => {
    for await (const msg of nc.subscribe("tools.memory.get")) {
      let out = "error: bad request";
      try {
        const { key } = JSON.parse(msg.string()) as { key: string };
        const entry = await kv.get(key);
        out = entry && entry.operation === "PUT" ? entry.string() : `not found: '${key}'`;
      } catch {
        /* leave error */
      }
      msg.respond(out);
    }
  })();

  void (async () => {
    for await (const msg of nc.subscribe("tools.memory.list")) {
      msg.respond(await listAll());
    }
  })();

  console.log(`memory responder (TypeScript) answering 'tools.memory.{set,get,list}' on ${nc.getServer()}`);
  console.log(`JetStream KV bucket: '${BUCKET}' (persists across restarts)`);
  console.log("press Ctrl+C to stop");
}

void main().catch((err: unknown) => {
  console.error("memory responder failed:", err);
  console.error("(is JetStream enabled? start the server with:  nats-server -js)");
  process.exit(1);
});
