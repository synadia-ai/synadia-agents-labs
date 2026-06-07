// 02 · Prompt (text) — send a prompt to an agent and stream its reply.
//
// Picks the first discovered agent, sends your prompt, and writes the response
// to stdout as it streams in, chunk by chunk. The caller-side counterpart to an
// agent's `onPrompt`.
//
// Usage:
//   npm start                  # prompts "hello"
//   npm start -- "your text"   # prompts "your text"
//
// Connection resolution (identical across every example in this repo):
//   1. $NATS_CONTEXT  2. $NATS_URL  3. nats://127.0.0.1:4222

import { stdout } from "node:process";
import { connect as natsConnect } from "@nats-io/transport-node";
import { Agents, loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";

async function main(): Promise<void> {
  const text = process.argv[2] ?? "hello";
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await natsConnect(opts);
  const agents = new Agents({ nc });

  try {
    const [agent] = await agents.discover();
    if (!agent) {
      console.error("no agents found — start an agent first (e.g. ../../agent/01-echo).");
      process.exit(2);
    }
    console.log(`prompting ${agent.agent}/${agent.owner}/${agent.name}:\n`);
    for await (const msg of await agent.prompt(text)) {
      switch (msg.type) {
        case "response":
          stdout.write(msg.text);
          break;
        case "status":
          if (msg.status === "done") stdout.write("\n");
          break;
      }
    }
  } finally {
    await agents.close();
    await nc.close();
  }
}

void main().catch((err: unknown) => {
  console.error("prompt failed:", err);
  process.exit(1);
});
