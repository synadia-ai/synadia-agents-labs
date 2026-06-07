// 02 · Multi-tool agent — give the LLM SEVERAL tools and let it choose.
//
// Same idea as 01-single-tool, but the agent offers THREE tools — calculator,
// current-time, and temperature — each backed by a NATS subject. The model picks
// the right one (or none) per prompt. All the multi-tool LLM plumbing lives in
// llm-multitool.ts (copied forward from 01's llm.ts, generalised to an array).
//
// Tools (start a responder for each subject you want to exercise):
//   calculate        → tools.calculator    (../../responders/calculator)
//   get_current_time → tools.time          (../../responders/time)
//   get_temperature  → tools.temperature   (../../responders/temperature)
//   lookup_inventory → tools.inventory     (../../responders/inventory)
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect, type NatsConnection } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient, type Tool } from "./llm-multitool";

// Each tool's whole body is a NATS request; a responder (any language) answers.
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

function timeTool(nc: NatsConnection): Tool {
  return {
    name: "get_current_time",
    description:
      "Get the current real-world date and time (UTC). Call this for ANY question " +
      "about the current time, date, or day — you cannot know it otherwise.",
    parameters: { type: "object", properties: {} },
    run: async () => (await nc.request("tools.time", "", { timeout: 5000 })).string(),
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

  const tools = [calculatorTool(nc), timeTool(nc), temperatureTool(nc), inventoryTool(nc)];

  const service = new AgentService({
    nc,
    agent: "assistant",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `Multi-tool assistant (calculator, time, temperature) via ${llm.label}`,
  });

  service.onPrompt(async (envelope, response) => {
    for await (const token of llm.runWithTools(envelope.prompt, tools)) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`multi-tool agent listening on ${service.subject.prompt}`);
  console.log(`backend: ${llm.label}; tools: calculate, get_current_time, get_temperature, lookup_inventory`);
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
  console.error("multi-tool agent failed:", err);
  process.exit(1);
});
