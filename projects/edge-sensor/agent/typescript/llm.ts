// llm.ts — the single-tool LLM client (same shape as
// projects/tool-calling/01-single-tool/llm.ts), with a short system prompt to
// help the model reliably call the no-argument sensor tool. Backend-agnostic
// over Ollama and OpenRouter; one tool, one round.
//
//   OPENROUTER_API_KEY set?  → OpenRouter (OPENROUTER_MODEL, default openai/gpt-4o-mini)
//   otherwise                → local Ollama (OLLAMA_MODEL, default llama3.1:8b — TOOL-CAPABLE)

export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  run: (args: Record<string, unknown>) => Promise<string>;
}

export interface LlmClient {
  readonly label: string;
  runWithTool(prompt: string, tool: Tool): AsyncGenerator<string>;
}

export function createLlmClient(): LlmClient {
  const apiKey = process.env["OPENROUTER_API_KEY"];
  return apiKey ? openRouter(apiKey) : ollama();
}

const SYSTEM_PROMPT =
  "You are a helpful assistant with a tool that reads a live hardware sensor. When " +
  "the user asks about the sensor, the chip, or its temperature, call the tool — " +
  "you cannot know the live reading otherwise. Otherwise answer naturally. Never " +
  "mention the tool or JSON to the user.";

interface Msg {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: unknown;
  tool_call_id?: string;
}

function schema(tool: Tool): unknown[] {
  return [{ type: "function", function: { name: tool.name, description: tool.description, parameters: tool.parameters } }];
}

// --- Ollama -----------------------------------------------------------------
interface OllamaMsg {
  content?: string;
  tool_calls?: { function: { name: string; arguments?: Record<string, unknown> } }[];
}

function ollama(): LlmClient {
  const url = process.env["OLLAMA_URL"] ?? "http://localhost:11434";
  const model = process.env["OLLAMA_MODEL"] ?? "llama3.1:8b";

  async function* stream(messages: Msg[]): AsyncGenerator<string> {
    const res = await fetch(`${url}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages, stream: true }),
    });
    if (!res.ok || res.body === null) throw new Error(`Ollama chat failed: ${res.status} ${res.statusText}`);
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
          const token = (JSON.parse(line) as { message?: { content?: string } }).message?.content ?? "";
          if (token) yield token;
        } catch {
          /* skip malformed line */
        }
      }
    }
  }

  return {
    label: `ollama/${model}`,
    async *runWithTool(prompt, tool) {
      const messages: Msg[] = [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ];
      const res = await fetch(`${url}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages, tools: schema(tool), stream: false }),
      });
      if (!res.ok) throw new Error(`Ollama chat failed: ${res.status} ${res.statusText}`);
      const msg = ((await res.json()) as { message?: OllamaMsg }).message;
      const calls = msg?.tool_calls ?? [];
      if (calls.length === 0) {
        if (msg?.content) yield msg.content;
        return;
      }
      messages.push({ role: "assistant", content: msg?.content ?? "", tool_calls: calls });
      for (const call of calls) {
        const result =
          call.function.name === tool.name
            ? await tool.run(call.function.arguments ?? {})
            : `error: unknown tool '${call.function.name}'`;
        messages.push({ role: "tool", content: result });
      }
      yield* stream(messages);
    },
  };
}

// --- OpenRouter (OpenAI-compatible) -----------------------------------------
interface OpenAiMsg {
  content?: string;
  tool_calls?: { id: string; function: { name: string; arguments: string } }[];
}

function openRouter(apiKey: string): LlmClient {
  const model = process.env["OPENROUTER_MODEL"] ?? "openai/gpt-4o-mini";
  const endpoint = "https://openrouter.ai/api/v1/chat/completions";
  const headers = { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };

  async function* stream(messages: Msg[]): AsyncGenerator<string> {
    const res = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify({ model, messages, stream: true }) });
    if (!res.ok || res.body === null) throw new Error(`OpenRouter chat failed: ${res.status} ${res.statusText}`);
    const decoder = new TextDecoder();
    let buffer = "";
    for await (const bytes of res.body) {
      buffer += decoder.decode(bytes as Uint8Array, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice(5).trim();
        if (data === "" || data === "[DONE]") continue;
        try {
          const token = (JSON.parse(data) as { choices?: { delta?: { content?: string } }[] }).choices?.[0]?.delta?.content ?? "";
          if (token) yield token;
        } catch {
          /* keep-alive */
        }
      }
    }
  }

  return {
    label: `openrouter/${model}`,
    async *runWithTool(prompt, tool) {
      const messages: Msg[] = [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ];
      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ model, messages, tools: schema(tool), stream: false }),
      });
      if (!res.ok) throw new Error(`OpenRouter chat failed: ${res.status} ${res.statusText}`);
      const msg = ((await res.json()) as { choices?: { message?: OpenAiMsg }[] }).choices?.[0]?.message;
      const calls = msg?.tool_calls ?? [];
      if (calls.length === 0) {
        if (msg?.content) yield msg.content;
        return;
      }
      messages.push({ role: "assistant", content: msg?.content ?? "", tool_calls: calls });
      for (const call of calls) {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
        } catch {
          /* leave {} */
        }
        const result =
          call.function.name === tool.name ? await tool.run(args) : `error: unknown tool '${call.function.name}'`;
        messages.push({ role: "tool", tool_call_id: call.id, content: result });
      }
      yield* stream(messages);
    },
  };
}
