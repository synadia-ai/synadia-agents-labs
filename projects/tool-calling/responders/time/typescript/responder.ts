// responder.ts — a plain-NATS time service on `tools.time`. NOT the agent SDK.
// The simplest possible tool backend: it takes NO arguments and returns the
// current UTC time — something an LLM genuinely cannot know on its own.
//
// request : (ignored)
// reply   : current UTC time, ISO-8601, e.g. "2026-06-07T19:30:00.000Z"
//
// Connection: $NATS_URL (default nats://127.0.0.1:4222).

import { connect } from "@nats-io/transport-node";

const SUBJECT = "tools.time";

async function main(): Promise<void> {
  const nc = await connect({ servers: process.env["NATS_URL"] ?? "nats://127.0.0.1:4222" });
  const sub = nc.subscribe(SUBJECT);
  console.log(`time responder (TypeScript) answering '${SUBJECT}' on ${nc.getServer()}`);
  console.log("press Ctrl+C to stop");

  for await (const msg of sub) {
    msg.respond(new Date().toISOString());
  }
}

void main().catch((err: unknown) => {
  console.error("time responder failed:", err);
  process.exit(1);
});
