// Agent-of-agents — a REPORTER whose tools are the caller SDK itself.
//
// Every other agent in this repo answers prompts. This one also SENDS them: its
// two tools wrap the caller side of the protocol —
//
//   list_agents() → Agents.discover()        (who is online?)
//   ask_agent()   → agent.prompt(question)   (interview one of them)
//
// Because agents are addressable NATS services, "agents calling agents" needs
// no orchestration framework: discovery + prompt, the same two calls every
// client in this repo makes. Point the reporter at a room full of persona
// agents (typescript/agent/05-system-prompt) and ask it to interview the room.
//
// LLM plumbing lives in llm-multitool.ts (copied forward from
// projects/tool-calling/03-tool-loop — the multi-STEP loop, so the model can
// list, then interview several agents, then file its report).
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect } from "@nats-io/transport-node";
import { Agents, loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";
import { createLlmClient, type Tool } from "./llm-multitool";

// How much of an interviewee's answer the reporter keeps (model context is finite).
const MAX_QUOTE_CHARS = 1500;

// The reporter's own identity — needed so it can refuse to interview itself
// (prompting yourself while you're busy answering a prompt never ends well).
interface Identity {
  agent: string;
  owner: string;
  name: string;
}

function listAgentsTool(agents: Agents, self: Identity): Tool {
  return {
    name: "list_agents",
    description: "List every agent currently online, as 'agent/owner/name — description'.",
    parameters: { type: "object", properties: {} },
    run: async () => {
      const found = await agents.discover();
      if (found.length === 0) return "no agents online";
      return found
        .map((a) => {
          const me = a.agent === self.agent && a.owner === self.owner && a.name === self.name;
          return `${a.agent}/${a.owner}/${a.name}${me ? " (that's you — do not interview)" : ""} — ${a.description}`;
        })
        .join("\n");
    },
  };
}

function askAgentTool(agents: Agents, self: Identity): Tool {
  return {
    name: "ask_agent",
    description:
      "Send a prompt to one specific agent (by agent, owner, and optional name) " +
      "and return its full reply.",
    parameters: {
      type: "object",
      properties: {
        agent: { type: "string", description: "the agent token, e.g. 'persona'" },
        owner: { type: "string", description: "the owner token, e.g. 'alice'" },
        name: { type: "string", description: "the instance name (default 'main')" },
        question: { type: "string", description: "the question to ask it" },
      },
      required: ["agent", "owner", "question"],
    },
    run: async (args) => {
      const agent = String(args["agent"] ?? "");
      const owner = String(args["owner"] ?? "");
      const name = String(args["name"] ?? "main");
      const question = String(args["question"] ?? "");
      if (agent === self.agent && owner === self.owner && name === self.name) {
        return "error: that is you, reporter — interviewing yourself would loop forever; pick someone else";
      }
      const found = await agents.discover();
      const target = found.find((a) => a.agent === agent && a.owner === owner && a.name === name);
      if (!target) return `error: agent ${agent}/${owner}/${name} not found (try list_agents)`;

      console.log(`→ interviewing ${agent}/${owner}/${name}: ${question}`);
      let text = "";
      for await (const msg of await target.prompt(question)) {
        if (msg.type === "response") text += msg.text;
        // If an interviewee asks a clarifying question back, give a safe default
        // so its stream can finish (see client/04-query-reply).
        else if (msg.type === "query") await msg.reply("ok");
      }
      text = text.trim();
      if (text.length > MAX_QUOTE_CHARS) text = `${text.slice(0, MAX_QUOTE_CHARS)} …[truncated]`;
      console.log(`← ${agent}/${owner}/${name} answered (${text.length} chars)`);
      return text || "(the agent sent no text back)";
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

  // The caller SDK and the service SDK share one NATS connection: this process
  // is a client of the very network it serves.
  const agents = new Agents({ nc });
  const self: Identity = {
    agent: "reporter",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
  };
  const tools = [listAgentsTool(agents, self), askAgentTool(agents, self)];

  const service = new AgentService({
    nc,
    agent: self.agent,
    owner: self.owner,
    name: self.name,
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `Reporter agent — discovers and interviews other agents (via ${llm.label})`,
  });

  service.onPrompt(async (envelope, response) => {
    for await (const token of llm.runWithTools(envelope.prompt, tools)) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`reporter agent listening on ${service.subject.prompt}`);
  console.log(`backend: ${llm.label}; tools: list_agents, ask_agent`);
  console.log("(interviews are logged here as they happen)");
  console.log("press Ctrl+C to stop");

  const shutdown = async (): Promise<void> => {
    console.log("\nshutting down…");
    await service.stop();
    await agents.close();
    await nc.close();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

void main().catch((err: unknown) => {
  console.error("reporter agent failed:", err);
  process.exit(1);
});
