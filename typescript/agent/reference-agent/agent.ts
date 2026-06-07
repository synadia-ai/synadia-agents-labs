// reference-agent — boot the SDK's own spec-compliant agent; no handler to write.
//
// Unlike 01-echo (which BUILDS an agent from `AgentService`), this IMPORTS the
// ready-made `ReferenceAgent` from `@synadia-ai/agent-service/testing` — the
// SDK's canonical, spec-complete implementation. Handy as a reliable target for
// the client examples, or as a wire-compatibility yardstick.
//
// It echoes each prompt back, and heartbeats every 5s by default (snappier than
// the 30s production default) so ../../client/05-liveness is lively immediately.
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { ReferenceAgent } from "@synadia-ai/agent-service/testing";

async function main(): Promise<void> {
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await natsConnect(opts);

  const agent = new ReferenceAgent({
    nc,
    agent: "reference",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    description: "Spec reference agent — echoes prompts; a target for the client examples",
    attachmentsOk: true,
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || 5,
    // `msg` is typed as a NATS service message via contextual typing (no import
    // needed). Decode the prompt envelope, stream one response chunk, then send
    // the empty terminator that ends the stream.
    promptHandler: (msg) => {
      let prompt = "";
      try {
        prompt = (JSON.parse(new TextDecoder().decode(msg.data)) as { prompt?: string }).prompt ?? "";
      } catch {
        /* non-JSON payload — echo empty */
      }
      const enc = new TextEncoder();
      msg.respond(
        enc.encode(JSON.stringify({ type: "response", data: `reference agent echoes: ${prompt}` })),
      );
      msg.respond(""); // empty terminator
    },
  });

  await agent.start();
  console.log(`reference agent listening on ${agent.promptSubject}`);
  console.log("press Ctrl+C to stop");

  const shutdown = async (): Promise<void> => {
    console.log("\nshutting down…");
    await agent.stop();
    await nc.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

void main().catch((err: unknown) => {
  console.error("reference agent failed:", err);
  process.exit(1);
});
