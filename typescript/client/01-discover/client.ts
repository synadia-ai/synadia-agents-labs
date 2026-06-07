// 01 · Discover — list every agent reachable on the NATS system.
//
// The caller-side counterpart to the echo agent. It connects, asks the bus
// "who's there?", and prints what each agent advertises. A good first sanity
// check when bringing up a new environment.
//
// Connection resolution (identical across every example in this repo):
//   1. $NATS_CONTEXT — a NATS CLI context under ~/.config/nats/context/
//   2. $NATS_URL     — a raw URL (credentials in the userinfo are honored)
//   3. nats://127.0.0.1:4222 — localhost fallback

import { connect as natsConnect } from "@nats-io/transport-node";
import { Agents, loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";

async function main(): Promise<void> {
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await natsConnect(opts);
  const agents = new Agents({ nc });

  try {
    const found = await agents.discover();
    if (found.length === 0) {
      console.log("no agents found — is one running? Try ../../agent/01-echo.");
      return;
    }
    console.log(`found ${found.length} agent(s):\n`);
    for (const a of found) {
      console.log(`  ${a.agent}/${a.owner}/${a.name}`);
      console.log(`    instance_id:      ${a.instanceId}`);
      console.log(`    protocol_version: ${a.protocolVersion}`);
      console.log(`    version:          ${a.version}`);
      console.log(`    description:      ${a.description}`);
      console.log(`    prompt subject:   ${a.promptEndpoint.subject}`);
      console.log(`    max_payload:      ${a.promptEndpoint.maxPayloadBytes ?? "unspecified"}`);
      console.log(`    attachments_ok:   ${a.promptEndpoint.attachmentsOk ?? "unspecified"}`);
      console.log();
    }
  } finally {
    await agents.close();
    await nc.close();
  }
}

void main().catch((err: unknown) => {
  console.error("discover failed:", err);
  process.exit(1);
});
