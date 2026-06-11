// 05 · System-prompt agent — 04-llm-combined plus exactly ONE idea: a persona.
//
// The only change from 04: a SYSTEM message goes in front of every prompt
// before it reaches the model. Edit SYSTEM_PROMPT below (or set
// AGENT_SYSTEM_PROMPT) and the same agent becomes a pirate, a poet, or a
// support rep — the protocol side doesn't change at all.
//
// On a shared server this gets fun: everyone runs this example with their own
// NATS_AGENT_OWNER and their own persona, and the room fills with distinct
// agents. (They also make great interview subjects for
// projects/agent-of-agents.)
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient } from "./llm";

// 👇 EDIT THIS — give your agent a personality. Some ideas:
//   "You are a pirate. Answer everything in pirate speak."
//   "You answer ONLY in haiku."
//   "You are a grumpy SRE who has seen things. Be brief."
// (AGENT_SYSTEM_PROMPT overrides it without touching the code.)
const SYSTEM_PROMPT =
  process.env["AGENT_SYSTEM_PROMPT"] ??
  "You are a friendly workshop assistant. Answer briefly and clearly.";

async function main(): Promise<void> {
  const llm = createLlmClient();

  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await natsConnect(opts);

  const service = new AgentService({
    nc,
    agent: "persona",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    // Advertise the persona, so discovery (and the web UI) shows who's who.
    description: `Persona agent (${llm.label}) — "${SYSTEM_PROMPT.slice(0, 80)}"`,
  });

  // 04's handler with one extra message: the system prompt rides in front.
  service.onPrompt(async (envelope, response) => {
    for await (const token of llm.chatStream([
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: envelope.prompt },
    ])) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`persona agent listening on ${service.subject.prompt}`);
  console.log(`backend: ${llm.label}`);
  console.log(`persona: "${SYSTEM_PROMPT}"`);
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
  console.error("persona agent failed:", err);
  process.exit(1);
});
