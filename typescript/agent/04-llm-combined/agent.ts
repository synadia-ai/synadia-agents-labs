// 04 · LLM agent (combined) — answers prompts with Ollama OR OpenRouter.
//
// The "best" of the LLM agent examples, and the reusable base the later agents
// build on. It defers all model access to ./llm.ts, which auto-selects a backend
// from the environment:
//
//   OPENROUTER_API_KEY set  → OpenRouter (OPENROUTER_MODEL)
//   otherwise               → local Ollama (OLLAMA_MODEL, OLLAMA_URL)
//
// The agent itself is unchanged from 01-echo's shape — connect, construct,
// onPrompt, start — except the handler streams LLM tokens instead of an echo.
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient } from "./llm";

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
    agent: "llm",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `LLM agent — answers prompts via ${llm.label}`,
  });

  // Wrap the prompt as a single user message and stream the model's reply. This
  // handler is the only thing the tool-calling project changes later.
  service.onPrompt(async (envelope, response) => {
    for await (const token of llm.chatStream([{ role: "user", content: envelope.prompt }])) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`llm agent listening on ${service.subject.prompt}`);
  console.log(`backend: ${llm.label}`);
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
  console.error("llm agent failed:", err);
  process.exit(1);
});
