// responder.ts — a plain-NATS calculator service. NOT the agent SDK: just a
// request/reply responder on `tools.calculator`. This is the kind of program a
// tool-calling agent's tool reaches; it can be in ANY language (see the ../go
// and ../python siblings) — the agent doesn't care.
//
// Wire contract:
//   request : {"a": number, "op": "+|-|*|/", "b": number}
//   reply   : the result as a string, e.g. "437"  (or "error: …")
//
// Connection resolution (same as every example in this repo):
//   $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222
// (Plain NATS on the wire — the agent SDK is used only to read your `nats`
// CLI context, e.g. to pick up the creds of a cloud server.)

import { connect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";

const SUBJECT = "tools.calculator";
// Every calculator responder joins this queue group, so NATS delivers each
// request to exactly ONE member. With a single responder nothing changes; start
// several (any mix of languages, any machines) and they form a load-balanced
// fleet — kill one and the others keep serving.
const QUEUE = "calculators";

function calculate(a: number, op: string, b: number): string {
  switch (op) {
    case "+":
      return String(a + b);
    case "-":
      return String(a - b);
    case "*":
      return String(a * b);
    case "/":
      return b === 0 ? "error: division by zero" : String(a / b);
    default:
      return `error: unknown operator '${op}'`;
  }
}

async function main(): Promise<void> {
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await connect(opts);
  const sub = nc.subscribe(SUBJECT, { queue: QUEUE });
  console.log(`calculator responder (TypeScript) answering '${SUBJECT}' on ${nc.getServer()} (queue '${QUEUE}')`);
  console.log("press Ctrl+C to stop");

  for await (const msg of sub) {
    let out = "error: bad request";
    try {
      const { a, op, b } = JSON.parse(msg.string()) as { a: number | string; op: string; b: number | string };
      // LLMs sometimes pass numbers as strings — Number() accepts both (and
      // coercing keeps "+" from concatenating two strings).
      const [na, nb] = [Number(a), Number(b)];
      if (Number.isFinite(na) && Number.isFinite(nb)) out = calculate(na, op, nb);
    } catch {
      /* leave the error string */
    }
    msg.respond(out);
    // In a fleet, this line shows WHICH member served the request.
    console.log(`served: ${msg.string()} -> ${out}`);
  }
}

void main().catch((err: unknown) => {
  console.error("calculator responder failed:", err);
  process.exit(1);
});
