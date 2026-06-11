// 01 · Echo agent — the smallest Synadia Agent Protocol agent.
//
// It replies to every prompt with `echo: <prompt text>`. No LLM, no state —
// just enough to show the shape of an agent built on `AgentService`: connect to
// NATS, construct the service, handle prompts, start, shut down cleanly.
//
// Use it as a smoke target while building a caller, or as the starting shape
// for your own agent. Every other agent in this repo is this, plus more.
//
// Connection resolution (identical across every example in this repo):
//   1. $NATS_CONTEXT — a NATS CLI context under ~/.config/nats/context/
//   2. $NATS_URL     — a raw URL (credentials in the userinfo are honored)
//   3. nats://127.0.0.1:4222 — localhost fallback

import { connect as natsConnect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";

async function main(): Promise<void> {
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await natsConnect(opts);

  // Identity → subject `agents.prompt.echo.<owner>.<name>`. Owner and name are
  // overridable (NATS_AGENT_OWNER / NATS_AGENT_NAME) so several people can run
  // this against one server without colliding; `agent` ("echo") is what this
  // example *is*, so it stays fixed. NATS_AGENT_HEARTBEAT_INTERVAL (seconds)
  // tunes the heartbeat cadence — unset falls back to the SDK default (30s).
  const service = new AgentService({
    nc,
    agent: "echo",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    // `Number(undefined)` is NaN, and `NaN || undefined` is undefined → the SDK
    // applies its 30s default. A set value like "2" parses to the number 2.
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: "Echo agent — replies with the prompt prefixed by 'echo: '",
  });

  // The whole agent. Every incoming prompt runs this handler; whatever we
  // `response.send(...)` is streamed back to the caller. Here we send one
  // chunk — an LLM agent would send many, token by token. The log line makes
  // incoming traffic visible — handy when several people share one server.
  service.onPrompt(async (envelope, response) => {
    console.log(`prompt: ${envelope.prompt}`);
    await response.send(`echo: ${envelope.prompt}`);
  });

  await service.start();
  console.log(`echo agent listening on ${service.subject.prompt}`);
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
  console.error("echo agent failed:", err);
  process.exit(1);
});
