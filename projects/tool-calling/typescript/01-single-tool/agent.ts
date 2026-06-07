// 01 · Tool-calling agent (single tool) — give the LLM ONE tool, backed by NATS.
//
// The agent holds only an LLM and a NATS connection. When the model needs to
// compute something it calls the `calculate` tool, whose ENTIRE body is a single
// `nc.request("tools.calculator", …)`. A separately-started responder answers
// that subject — and it can be written in ANY language (see ../../responders/).
// The agent never knows or cares where the answer comes from.
//
// Backend + models live in llm.ts (copied from agent/04-llm-combined and
// extended with `runWithTool`): OPENROUTER_API_KEY set → OpenRouter, else a
// local, tool-capable Ollama (default llama3.1:8b).
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect, type NatsConnection } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient, type Tool } from "./llm";

const CALCULATOR_SUBJECT = "tools.calculator";

// The one tool. Its whole body is a NATS request; a responder does the work.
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
    run: async (args) => {
      const reply = await nc.request(CALCULATOR_SUBJECT, JSON.stringify(args), { timeout: 5000 });
      return reply.string();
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

  const calculator = calculatorTool(nc);

  const service = new AgentService({
    nc,
    agent: "calculator",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `Tool-calling agent — a 'calculate' tool over NATS, via ${llm.label}`,
  });

  service.onPrompt(async (envelope, response) => {
    for await (const token of llm.runWithTool(envelope.prompt, calculator)) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`tool-calling agent listening on ${service.subject.prompt}`);
  console.log(`backend: ${llm.label}; tool subject: ${CALCULATOR_SUBJECT}`);
  console.log("(start a responder from ../../responders/calculator — any language)");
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
  console.error("tool-calling agent failed:", err);
  process.exit(1);
});
