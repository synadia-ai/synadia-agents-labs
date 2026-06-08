// 02 · LLM agent (Ollama) — forward each prompt to a local Ollama, stream the reply.
//
// Step 2 of the ladder: take 01-echo and swap the one-line `echo:` reply for a
// real LLM round-trip. The agent shape is identical — only the onPrompt body
// changes. Tokens stream back to the caller as they arrive.
//
// Prerequisites: a local Ollama (https://ollama.com) with a model pulled:
//   ollama pull llama3.2
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";

const OLLAMA_URL = process.env["OLLAMA_URL"] ?? "http://localhost:11434";
const MODEL = process.env["OLLAMA_MODEL"] ?? "llama3.2";

// Stream a completion from Ollama, yielding each token as it arrives. Ollama's
// /api/generate returns newline-delimited JSON — one object per line, each with
// the next `response` fragment until a final `done`. A network read may split
// mid-line, so we keep the trailing partial in `buffer`.
async function* ollamaTokens(prompt: string): AsyncGenerator<string> {
  const res = await fetch(`${OLLAMA_URL}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, prompt, stream: true }),
  });
  if (!res.ok || res.body === null) {
    throw new Error(`Ollama request failed: ${res.status} ${res.statusText}`);
  }
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const bytes of res.body) {
    buffer += decoder.decode(bytes as Uint8Array, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (line.trim() === "") continue;
      // Tolerate a rare malformed line instead of throwing out of the
      // generator (matches the OpenRouter branch).
      try {
        const token = (JSON.parse(line) as { response?: string }).response ?? "";
        if (token) yield token;
      } catch {
        /* skip malformed line */
      }
    }
  }
}

async function main(): Promise<void> {
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await natsConnect(opts);

  const service = new AgentService({
    nc,
    agent: "ollama",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `LLM agent — answers prompts with the local Ollama '${MODEL}' model`,
  });

  // Same handler shape as the echo agent: instead of one reply, we send each
  // token as Ollama emits it. The SDK closes the stream when we return.
  service.onPrompt(async (envelope, response) => {
    for await (const token of ollamaTokens(envelope.prompt)) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`ollama agent listening on ${service.subject.prompt}`);
  console.log(`prompting model '${MODEL}' at ${OLLAMA_URL}`);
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
  console.error("ollama agent failed:", err);
  process.exit(1);
});
