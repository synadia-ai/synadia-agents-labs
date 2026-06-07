// 04 · Query / reply — answer an agent's mid-stream questions.
//
// Some agents pause mid-response to ask a clarifying question. This caller
// listens for those `query` events and answers them interactively, then the
// agent continues. Run a query-capable agent — a plain echo/LLM agent that
// never asks won't trigger the interactive path (the prompt just streams).
//
// Usage:
//   npm start -- "plan the migration"
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { connect as natsConnect } from "@nats-io/transport-node";
import { Agents, loadContextOptions, parseNatsUrl, type QueryEvent } from "@synadia-ai/agents";

async function ask(prompt: string): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    return await rl.question(`${prompt} `);
  } finally {
    rl.close();
  }
}

async function handleQuery(q: QueryEvent): Promise<void> {
  stdout.write(`\n[agent asks: ${q.prompt}]\n`);
  const answer = await ask(">");
  await q.reply(answer);
}

async function main(): Promise<void> {
  const text = process.argv[2] ?? "plan the migration";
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
      console.error("no agents found.");
      process.exit(2);
    }
    for await (const msg of await agent.prompt(text)) {
      switch (msg.type) {
        case "response":
          stdout.write(msg.text);
          break;
        case "query":
          await handleQuery(msg);
          break;
        case "status":
          if (msg.status === "done") stdout.write("\n[done]\n");
          break;
      }
    }
  } finally {
    await agents.close();
    await nc.close();
  }
}

void main().catch((err: unknown) => {
  console.error("query demo failed:", err);
  process.exit(1);
});
