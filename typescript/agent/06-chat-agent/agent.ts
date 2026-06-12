// 06 · Chat agent — 05-system-prompt plus ONE idea: the conversation ACCUMULATES.
//
// Until now every prompt stood alone. This agent keeps a history: each turn
// sends [system, …history, user] to the model and appends the exchange
// afterwards, so "and what did I ask you before?" actually works. The natural
// caller is client/06-chat — that REPL strings prompts into a conversation, and
// THIS is the agent that genuinely remembers it.
//
// Deliberate simplification: ONE history per running process, shared by every
// caller. On a shared server that's a feature you can feel — prompt a
// colleague's chat agent and you join the same conversation their other callers
// are in. (Per-session histories keyed by envelope metadata are the natural
// next step; kept out to keep this example small.)
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient, type ChatMessage } from "./llm";

// 👇 EDIT THIS — the persona, exactly as in 05-system-prompt.
const SYSTEM_PROMPT =
  process.env["AGENT_SYSTEM_PROMPT"] ??
  "You are a friendly workshop assistant. Answer briefly and clearly.";

// Keep the last N exchanges (user + assistant pairs), so a long-running agent
// doesn't grow its model context without bound.
const MAX_EXCHANGES = 20;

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
    agent: "chat",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `Chat agent (${llm.label}) — remembers the conversation; persona: "${SYSTEM_PROMPT.slice(0, 60)}"`,
  });

  // The whole upgrade over 05 lives in these few lines: prepend the history,
  // collect the streamed reply, append the exchange when the turn completes.
  const history: ChatMessage[] = [];
  service.onPrompt(async (envelope, response) => {
    const messages: ChatMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      ...history,
      { role: "user", content: envelope.prompt },
    ];
    let reply = "";
    for await (const token of llm.chatStream(messages)) {
      reply += token;
      await response.send(token);
    }
    history.push({ role: "user", content: envelope.prompt }, { role: "assistant", content: reply });
    while (history.length > MAX_EXCHANGES * 2) history.splice(0, 2);
    console.log(`turn ${history.length / 2}: ${envelope.prompt.slice(0, 60)}`);
  });

  await service.start();
  console.log(`chat agent listening on ${service.subject.prompt}`);
  console.log(`backend: ${llm.label}`);
  console.log(`persona: "${SYSTEM_PROMPT}"`);
  console.log("press Ctrl+C to stop (the conversation lives in memory — gone on restart)");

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
  console.error("chat agent failed:", err);
  process.exit(1);
});
