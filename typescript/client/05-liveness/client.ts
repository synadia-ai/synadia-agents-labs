// 05 · Liveness — watch every reachable agent's heartbeats in real time.
//
// Agents publish heartbeats on `agents.hb.*.*.*`. This caller subscribes,
// prints each heartbeat as it arrives, and every 5s prints a snapshot of who's
// online. Handy for confirming an agent is alive and beating at its cadence.
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect } from "@nats-io/transport-node";
import { Agents, loadContextOptions, parseNatsUrl, type HeartbeatPayload } from "@synadia-ai/agents";

async function main(): Promise<void> {
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await natsConnect(opts);
  const agents = new Agents({ nc });

  // Start the heartbeat wildcard subscription BEFORE discover().
  await agents.startTracking();
  const found = await agents.discover();

  console.log(`tracking ${found.length} agent(s). Press Ctrl+C to stop.\n`);
  for (const a of found) {
    agents.onHeartbeat(a.instanceId, (hb: HeartbeatPayload) => {
      const liveness = agents.liveness(hb.instanceId);
      console.log(
        `[${hb.ts}] ${hb.agent}/${hb.owner}: interval=${hb.intervalS}s, online=${liveness?.isOnline ?? "unknown"}`,
      );
    });
  }

  // Print a summary every 5 seconds.
  const interval = setInterval(() => {
    console.log("\n--- status snapshot ---");
    for (const a of found) {
      const l = agents.liveness(a.instanceId);
      console.log(
        `  ${a.agent}/${a.name}: ` +
          (l ? `last_seen=${l.lastSeen.toISOString()}, online=${l.isOnline}` : "no heartbeat yet"),
      );
    }
    console.log("-----------------------\n");
  }, 5_000);

  process.on("SIGINT", () => {
    clearInterval(interval);
    void agents
      .close()
      .then(() => nc.close())
      .then(() => process.exit(0));
  });
}

void main().catch((err: unknown) => {
  console.error("liveness demo failed:", err);
  process.exit(1);
});
