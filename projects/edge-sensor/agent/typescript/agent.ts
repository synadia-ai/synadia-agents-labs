// agent.ts — a tool-calling agent whose ONE tool reads a chip-temperature sensor
// that lives on a DIFFERENT NATS system. The agent connects only to the "cloud"
// NATS. Its read_chip_temp tool makes a single nc.request("sensors.chip_temp");
// a Go bridge answers there and, to do so, reaches down to a separate "edge"
// NATS where a mock sensor lives. The agent never knows the sensor is elsewhere —
// that separation is the whole point.
//
//   agent (cloud) ──tool──▶ sensors.chip_temp ──▶ bridge ──▶ edge: ionode-01.hal.chip_temp ──▶ sensor
//
// Connection resolution (the CLOUD NATS): $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect, type NatsConnection } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient, type Tool } from "./llm";

// The cloud subject the bridge serves. The tool calls this; the bridge turns it
// into a read of the sensor on the edge NATS.
const SENSOR_SUBJECT = "sensors.chip_temp";

function readChipTempTool(nc: NatsConnection): Tool {
  return {
    name: "read_chip_temp",
    description:
      "Read the current chip temperature from the hardware sensor, in °C. Call " +
      "this for any question about the sensor or how hot/cold the chip is — you " +
      "cannot know the live value otherwise.",
    parameters: { type: "object", properties: {} },
    run: async () => {
      const reply = await nc.request(SENSOR_SUBJECT, "", { timeout: 5000 });
      return `${reply.string()}°C`;
    },
  };
}

async function main(): Promise<void> {
  const llm = createLlmClient();

  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await natsConnect(opts);

  const tool = readChipTempTool(nc);

  const service = new AgentService({
    nc,
    agent: "edge-sensor",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `Agent that reads a chip-temp sensor across NATS systems, via ${llm.label}`,
  });

  service.onPrompt(async (envelope, response) => {
    for await (const token of llm.runWithTool(envelope.prompt, tool)) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`edge-sensor agent listening on ${service.subject.prompt}`);
  console.log(`tool subject '${SENSOR_SUBJECT}' (answered by the bridge); backend: ${llm.label}`);
  console.log("press Ctrl+C to stop");

  const shutdown = async (): Promise<void> => {
    console.log("\nshutting down…");
    await service.stop();
    await nc.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

void main().catch((err: unknown) => {
  console.error("edge-sensor agent failed:", err);
  process.exit(1);
});
