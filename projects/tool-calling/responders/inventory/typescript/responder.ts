// responder.ts — a plain-NATS inventory service on `tools.inventory`. NOT the
// agent SDK. This is the "your business data becomes a tool" example: the agent
// embeds none of this — it just asks `tools.inventory` and a service answers.
// Swap this stub for one backed by your real database and the agent never changes.
//
// request : {"sku": "SKU-42"}
// reply   : a stock line, e.g. "SKU-42 (Widget): 128 in stock, $19.00 each"
//           (or "error: unknown SKU '…'")
//
// Connection resolution (same as every example in this repo):
//   $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222
// (Plain NATS on the wire — the agent SDK is used only to read your `nats`
// CLI context, e.g. to pick up the creds of a cloud server.)

import { connect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";

const SUBJECT = "tools.inventory";

interface Item {
  name: string;
  qty: number;
  price: number;
}

// Stand-in catalog. In a real deployment this service would query a database.
const CATALOG: Record<string, Item> = {
  "sku-1": { name: "Hex Bolt M6", qty: 5000, price: 0.2 },
  "sku-42": { name: "Widget", qty: 128, price: 19.0 },
  "sku-7": { name: "Gizmo", qty: 0, price: 5.5 },
  "sku-99": { name: "Premium Sprocket", qty: 12, price: 149.99 },
};

function lookup(sku: string): string {
  const item = CATALOG[sku.trim().toLowerCase()];
  if (!item) return `error: unknown SKU '${sku}'`;
  const stock = item.qty === 0 ? "out of stock" : `${item.qty} in stock`;
  return `${sku.toUpperCase()} (${item.name}): ${stock}, $${item.price.toFixed(2)} each`;
}

async function main(): Promise<void> {
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await connect(opts);
  const sub = nc.subscribe(SUBJECT);
  console.log(`inventory responder (TypeScript) answering '${SUBJECT}' on ${nc.getServer()}`);
  console.log("press Ctrl+C to stop");

  for await (const msg of sub) {
    let out = "error: bad request";
    try {
      const { sku } = JSON.parse(msg.string()) as { sku: string };
      out = lookup(sku);
    } catch {
      /* leave the error string */
    }
    msg.respond(out);
  }
}

void main().catch((err: unknown) => {
  console.error("inventory responder failed:", err);
  process.exit(1);
});
