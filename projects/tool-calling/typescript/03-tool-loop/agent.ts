// 03 · Tool-loop agent — multi-STEP tool orchestration (the "agent loop").
//
// Same tools as before, but the model can chain them: call a tool, look at the
// result, then call another, until it can answer. The loop lives in
// llm-multitool.ts (copied forward from 02 and upgraded to iterate).
//
// Example chains:
//   "How much warmer is Berlin than Reykjavik?"  → get_temperature(Berlin),
//      get_temperature(Reykjavik), then calculate(difference), then answer.
//   "What's the total value of 12 units of SKU-42?" → lookup_inventory(SKU-42),
//      then calculate(12 * unit_price), then answer.
//
// Tools → subjects (start the matching responders under ../../responders/):
//   calculate        → tools.calculator
//   get_temperature  → tools.temperature
//   lookup_inventory → tools.inventory
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect, type NatsConnection } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient, type Tool } from "./llm-multitool";

function calculatorTool(nc: NatsConnection): Tool {
  return {
    name: "calculate",
    description: "Compute a basic arithmetic operation (add, subtract, multiply, divide).",
    parameters: {
      type: "object",
      properties: {
        a: { type: "number", description: "the first operand" },
        op: { type: "string", enum: ["+", "-", "*", "/"], description: "the operator" },
        b: { type: "number", description: "the second operand" },
      },
      required: ["a", "op", "b"],
    },
    run: async (args) => (await nc.request("tools.calculator", JSON.stringify(args), { timeout: 5000 })).string(),
  };
}

function temperatureTool(nc: NatsConnection): Tool {
  return {
    name: "get_temperature",
    description: "Get the current temperature in °C for a city or location.",
    parameters: {
      type: "object",
      properties: { location: { type: "string", description: "the city or place name" } },
      required: ["location"],
    },
    run: async (args) => (await nc.request("tools.temperature", JSON.stringify(args), { timeout: 5000 })).string(),
  };
}

function inventoryTool(nc: NatsConnection): Tool {
  return {
    name: "lookup_inventory",
    description: "Look up stock level and unit price for a product SKU (e.g. SKU-42).",
    parameters: {
      type: "object",
      properties: { sku: { type: "string", description: "the product SKU, e.g. SKU-42" } },
      required: ["sku"],
    },
    run: async (args) => (await nc.request("tools.inventory", JSON.stringify(args), { timeout: 5000 })).string(),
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

  const tools = [calculatorTool(nc), temperatureTool(nc), inventoryTool(nc)];

  const service = new AgentService({
    nc,
    agent: "reasoner",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `Multi-step tool-loop agent (calculator, temperature, inventory) via ${llm.label}`,
  });

  service.onPrompt(async (envelope, response) => {
    for await (const token of llm.runWithTools(envelope.prompt, tools)) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`tool-loop agent listening on ${service.subject.prompt}`);
  console.log(`backend: ${llm.label}; tools: calculate, get_temperature, lookup_inventory`);
  console.log("(start the matching responders under ../../responders/)");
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
  console.error("tool-loop agent failed:", err);
  process.exit(1);
});
