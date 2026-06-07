// 03 · LLM agent (OpenRouter) — forward each prompt to OpenRouter, stream the reply.
//
// Same shape as 02-llm-ollama, but the backend is the hosted, OpenAI-compatible
// OpenRouter API instead of a local Ollama. Needs an API key; no GPU required.
//
// Prerequisites: an OpenRouter API key (https://openrouter.ai/keys):
//   export OPENROUTER_API_KEY=sk-or-...
//   # optional: export OPENROUTER_MODEL=openai/gpt-4o-mini
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { connect as natsConnect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";
import { AgentService } from "@synadia-ai/agent-service";

const API_KEY = process.env["OPENROUTER_API_KEY"];
const MODEL = process.env["OPENROUTER_MODEL"] ?? "openai/gpt-4o-mini";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

// Stream a chat completion from OpenRouter, yielding each token as it arrives.
// OpenRouter speaks the OpenAI SSE format: lines of `data: {json}` (plus keep-
// alive comments), ending with `data: [DONE]`. Each JSON frame carries the next
// fragment at choices[0].delta.content.
async function* openRouterTokens(prompt: string): AsyncGenerator<string> {
  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: "user", content: prompt }],
      stream: true,
    }),
  });
  if (!res.ok || res.body === null) {
    throw new Error(`OpenRouter request failed: ${res.status} ${res.statusText}`);
  }
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const bytes of res.body) {
    buffer += decoder.decode(bytes as Uint8Array, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue; // skip SSE keep-alive comments
      const data = trimmed.slice(5).trim();
      if (data === "" || data === "[DONE]") continue;
      try {
        const token =
          (JSON.parse(data) as { choices?: { delta?: { content?: string } }[] }).choices?.[0]
            ?.delta?.content ?? "";
        if (token) yield token;
      } catch {
        /* ignore the rare non-JSON keep-alive line */
      }
    }
  }
}

async function main(): Promise<void> {
  if (!API_KEY) {
    console.error("OPENROUTER_API_KEY is not set — get one at https://openrouter.ai/keys");
    process.exit(1);
  }

  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await natsConnect(opts);

  const service = new AgentService({
    nc,
    agent: "openrouter",
    owner: process.env["NATS_AGENT_OWNER"] ?? process.env["USER"] ?? "anon",
    name: process.env["NATS_AGENT_NAME"] ?? "main",
    heartbeatIntervalS: Number(process.env["NATS_AGENT_HEARTBEAT_INTERVAL"]) || undefined,
    description: `LLM agent — answers prompts with OpenRouter '${MODEL}'`,
  });

  service.onPrompt(async (envelope, response) => {
    for await (const token of openRouterTokens(envelope.prompt)) {
      await response.send(token);
    }
  });

  await service.start();
  console.log(`openrouter agent listening on ${service.subject.prompt}`);
  console.log(`prompting model '${MODEL}' via OpenRouter`);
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
  console.error("openrouter agent failed:", err);
  process.exit(1);
});
