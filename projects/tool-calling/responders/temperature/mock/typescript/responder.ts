// responder.ts — a plain-NATS temperature service on `tools.temperature`. NOT
// the agent SDK. This is the MOCK variant: a small, deterministic lookup table,
// fully offline. Its live sibling (../live) answers the SAME subject by calling
// a real weather API — swap one for the other and the agent never knows.
//
// request : {"location": "Berlin"}
// reply   : the temperature as a string, e.g. "19°C"  (or "error: …")
//
// Connection: $NATS_URL (default nats://127.0.0.1:4222).

import { connect } from "@nats-io/transport-node";

const SUBJECT = "tools.temperature";

// A few cities with deliberately distinct values (handy for "compare" demos).
const TABLE: Record<string, number> = {
  berlin: 19,
  tokyo: 27,
  reykjavik: 4,
  cairo: 34,
  oslo: 8,
  london: 15,
  "new york": 22,
  sydney: 25,
};

function lookup(location: string): string {
  const t = TABLE[location.trim().toLowerCase()];
  return t === undefined ? `error: unknown location '${location}'` : `${t}°C`;
}

async function main(): Promise<void> {
  const nc = await connect({ servers: process.env["NATS_URL"] ?? "nats://127.0.0.1:4222" });
  const sub = nc.subscribe(SUBJECT);
  console.log(`temperature responder (TypeScript, mock) answering '${SUBJECT}' on ${nc.getServer()}`);
  console.log("press Ctrl+C to stop");

  for await (const msg of sub) {
    let out = "error: bad request";
    try {
      const { location } = JSON.parse(msg.string()) as { location: string };
      out = lookup(location);
    } catch {
      /* leave the error string */
    }
    msg.respond(out);
  }
}

void main().catch((err: unknown) => {
  console.error("temperature responder failed:", err);
  process.exit(1);
});
