// responder.ts — a plain-NATS time service on `tools.time`. NOT the agent SDK.
// The simplest possible tool backend: it takes NO arguments and returns the
// current UTC time — something an LLM genuinely cannot know on its own.
//
// request : (ignored)
// reply   : current UTC time, ISO-8601, e.g. "2026-06-07T19:30:00.000Z"
//
// Connection resolution (same as every example in this repo):
//   $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222
// (Plain NATS on the wire — the agent SDK is used only to read your `nats`
// CLI context, e.g. to pick up the creds of a cloud server.)

import { connect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";

const SUBJECT = "tools.time";

async function main(): Promise<void> {
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await connect(opts);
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
