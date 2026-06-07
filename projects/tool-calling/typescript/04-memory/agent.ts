// 04 · Memory agent — give the LLM a PERSISTENT memory backed by JetStream KV.
//
// The headline NATS-native example. The agent is STATELESS — each prompt is an
// independent turn with no built-in conversation history — yet it remembers facts
// across prompts and even across restarts, because its memory lives in a NATS
// JetStream KV bucket reached through three tools whose bodies are single
// nc.request calls. No database to run, no state in the agent: the KV bucket IS
// the memory, shared by every agent instance.
//
// Tools → subjects (answered by ../../responders/memory, which needs `nats-server -js`):
//   remember(key, value) → tools.memory.set
//   recall(key)          → tools.memory.get
//   list_memories()      → tools.memory.list
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect, type NatsConnection } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient, type Tool } from "./llm-multitool";

function rememberTool(nc: NatsConnection): Tool {
  return {
    name: "remember",
    description:
      "Save a fact to long-term memory under a short key. Use a stable snake_case " +
      "key, e.g. remember('favorite_color', 'blue').",
    parameters: {
      type: "object",
      properties: {
        key: { type: "string", description: "a short snake_case key naming the fact" },
        value: { type: "string", description: "the value to store" },
      },
      required: ["key", "value"],
    },
    run: async (args) => (await nc.request("tools.memory.set", JSON.stringify(args), { timeout: 5000 })).string(),
  };
}

function recallTool(nc: NatsConnection): Tool {
  return {
    name: "recall",
    description: "Look up a previously-remembered fact by its key, e.g. recall('favorite_color').",
    parameters: {
      type: "object",
      properties: { key: { type: "string", description: "the key the fact was stored under" } },
      required: ["key"],
    },
    run: async (args) => (await nc.request("tools.memory.get", JSON.stringify(args), { timeout: 5000 })).string(),
  };
}

function listMemoriesTool(nc: NatsConnection): Tool {
  return {
    name: "list_memories",
    description:
      "List every fact currently stored in your persistent memory (all keys and " +
      "values). You DO have long-term memory — whenever the user asks what you " +
      "know, remember, or have stored about them, call this instead of assuming " +
      "the conversation just started.",
    parameters: { type: "object", properties: {} },
    run: async () => (await nc.request("tools.memory.list", "", { timeout: 5000 })).string(),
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

  const tools = [rememberTool(nc), recallTool(nc), listMemoriesTool(nc)];

  const service = new AgentService({
    nc,
    agent: "memory",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `Agent with persistent JetStream KV memory, via ${llm.label}`,
  });

  service.onPrompt(async (envelope, response) => {
    for await (const token of llm.runWithTools(envelope.prompt, tools)) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`memory agent listening on ${service.subject.prompt}`);
  console.log(`backend: ${llm.label}; tools: remember, recall, list_memories`);
  console.log("(start ../../responders/memory, and run the server with: nats-server -js)");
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
  console.error("memory agent failed:", err);
  process.exit(1);
});
