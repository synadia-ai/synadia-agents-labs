// Human-tool agent — an LLM agent whose ONE tool is answered by a HUMAN.
//
// In projects/tool-calling, a tool's whole body is a single nc.request and a
// *program* answers it. This project makes the same point more sharply: nothing
// in that contract says the responder has to be software. Here the request goes
// to `tools.expert.<owner>` — and a person answers it from a terminal:
//
//   nats reply 'tools.expert.<owner>' 'your answer here'
//
// The agent waits up to EXPERT_TIMEOUT_S (default 15s — humans type slower than
// responders) and degrades gracefully if nobody picks up. The subject is
// per-owner so that on a shared server every participant's agent has their OWN
// expert line — and answering a *neighbor's* line is exactly the kind of thing
// this repo encourages.
//
// LLM plumbing lives in llm-multitool.ts (copied forward from
// projects/tool-calling/02-multi-tool; system prompt tuned for the expert).
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect, type NatsConnection } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient, type Tool } from "./llm-multitool";

// Humans need longer than the 5s the machine responders get.
const EXPERT_TIMEOUT_S = Number(process.env["EXPERT_TIMEOUT_S"]) || 15;

// The one tool. Same shape as every tool in projects/tool-calling — only the
// responder is a person.
function askExpertTool(nc: NatsConnection, subject: string): Tool {
  return {
    name: "ask_expert",
    description:
      "Ask a real human expert and get their live answer. Use this for opinions, " +
      "facts about the room or the event, or anything you cannot know yourself.",
    parameters: {
      type: "object",
      properties: {
        question: { type: "string", description: "the question to put to the human" },
      },
      required: ["question"],
    },
    run: async (args) => {
      const question = String(args["question"] ?? "");
      console.log(`→ asking the expert on '${subject}': ${question}`);
      try {
        const reply = await nc.request(subject, question, { timeout: EXPERT_TIMEOUT_S * 1000 });
        console.log(`← expert answered: ${reply.string()}`);
        return `The human expert answered: "${reply.string()}"`;
      } catch {
        console.log("← no answer from the expert");
        return (
          "The human expert did not answer within the time window. " +
          "Tell the user that, then answer as best you can yourself."
        );
      }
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

  const owner = process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon";
  const expertSubject = `tools.expert.${owner}`;
  const expert = askExpertTool(nc, expertSubject);

  const service = new AgentService({
    nc,
    agent: "oracle",
    owner,
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `Oracle agent — its ask_expert tool is a HUMAN on '${expertSubject}' (via ${llm.label})`,
  });

  service.onPrompt(async (envelope, response) => {
    for await (const token of llm.runWithTools(envelope.prompt, [expert])) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`oracle agent listening on ${service.subject.prompt}`);
  console.log(`backend: ${llm.label}`);
  console.log(`expert line: ${expertSubject}  (waits ${EXPERT_TIMEOUT_S}s)`);
  console.log("be the expert from another terminal:");
  console.log(`  nats reply '${expertSubject}' 'your answer here'`);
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
  console.error("oracle agent failed:", err);
  process.exit(1);
});
