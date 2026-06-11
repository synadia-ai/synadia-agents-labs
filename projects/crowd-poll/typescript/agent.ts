// Crowd-poll agent — ONE tool call fans out to a WHOLE ROOM of humans.
//
// human-tool showed a tool that is one person on one subject. This agent's
// ask_the_room tool uses NATS scatter-gather instead: requestMany() publishes
// the question on a SHARED subject (default `room.poll`) and then collects
// every reply that arrives within the window (default 10s). Each participant is
// one shell command:
//
//   nats reply --queue '' 'room.poll' 'my answer'
//
// All replies land in the tool result, and the LLM turns 35 one-liners into a
// summary. The subject is deliberately NOT per-owner — one room, one poll;
// everybody answers everybody's polls.
//
// The --queue '' matters: by default `nats reply` joins a queue group
// (NATS-RPLY-22), and queue-group members LOAD-BALANCE — only one would answer
// each poll. An empty queue makes every replier a plain subscriber, so the
// whole room answers. (Same mechanism as the responder fleet in
// projects/tool-calling — there it's switched ON on purpose.)
//
// LLM plumbing lives in llm-multitool.ts (copied forward from
// projects/tool-calling/02-multi-tool; system prompt tuned for summarizing).
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect, type NatsConnection } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient, type Tool } from "./llm-multitool";

const POLL_SUBJECT = process.env["POLL_SUBJECT"] ?? "room.poll";
// Humans need a moment: collect for a full 10s by default.
const POLL_WINDOW_S = Number(process.env["POLL_WINDOW_S"]) || 10;

function askTheRoomTool(nc: NatsConnection): Tool {
  return {
    name: "ask_the_room",
    description:
      "Broadcast a question to every human in the room and collect their live " +
      "answers. Use this whenever the user wants to poll, survey, or ask the audience.",
    parameters: {
      type: "object",
      properties: {
        question: { type: "string", description: "the question to put to the room" },
      },
      required: ["question"],
    },
    run: async (args) => {
      const question = String(args["question"] ?? "");
      console.log(`→ polling '${POLL_SUBJECT}' (${POLL_WINDOW_S}s): ${question}`);
      const replies: string[] = [];
      try {
        // Scatter-gather: one request, MANY replies. strategy "timer" keeps
        // collecting until maxWait — we want the whole window, not the first answer.
        const answers = await nc.requestMany(POLL_SUBJECT, question, {
          strategy: "timer",
          maxWait: POLL_WINDOW_S * 1000,
          maxMessages: 500,
        });
        for await (const msg of answers) {
          replies.push(msg.string());
          console.log(`← ${msg.string()}`);
        }
      } catch {
        // No responders on the subject ends the iterator early; whatever was
        // collected still counts.
      }
      if (replies.length === 0) {
        return "Nobody in the room answered within the window. Say so, gently.";
      }
      return `${replies.length} answer(s) came back from the room:\n${replies.map((r) => `- ${r}`).join("\n")}`;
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

  const askTheRoom = askTheRoomTool(nc);

  const service = new AgentService({
    nc,
    agent: "pollster",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `Pollster agent — ask_the_room scatter-gathers '${POLL_SUBJECT}' (via ${llm.label})`,
  });

  service.onPrompt(async (envelope, response) => {
    for await (const token of llm.runWithTools(envelope.prompt, [askTheRoom])) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`pollster agent listening on ${service.subject.prompt}`);
  console.log(`backend: ${llm.label}`);
  console.log(`poll subject: ${POLL_SUBJECT}  (collects for ${POLL_WINDOW_S}s)`);
  console.log("join the room from any terminal (--queue '' so EVERYONE answers, not just one):");
  console.log(`  nats reply --queue '' '${POLL_SUBJECT}' 'your answer here'`);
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
  console.error("pollster agent failed:", err);
  process.exit(1);
});
