// llm-multitool.ts — copied forward from 02-multi-tool/llm-multitool.ts and
// upgraded from a SINGLE round of tool calls to a multi-STEP LOOP: the model can
// call tools, see the results, then call more tools, and so on, until it has
// enough to answer. This is the classic "agent loop". Backend-agnostic over
// Ollama and OpenRouter.
//
//   OPENROUTER_API_KEY set?  → OpenRouter (OPENROUTER_MODEL, default openai/gpt-4o-mini)
//   otherwise                → local Ollama (OLLAMA_MODEL, default llama3.1:8b — TOOL-CAPABLE)
//
// Multi-step chaining is more demanding than single-round selection — use a
// capable model (gpt-oss locally, or OpenRouter) for reliable results.

export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  run: (args: Record<string, unknown>) => Promise<string>;
}

export interface LlmClient {
  readonly label: string;
  runWithTools(prompt: string, tools: Tool[]): AsyncGenerator<string>;
}

export function createLlmClient(): LlmClient {
  const apiKey = process.env["OPENROUTER_API_KEY"];
  return apiKey ? openRouter(apiKey) : ollama();
}

// Cap on tool-calling steps, so a confused model can't loop forever.
const MAX_STEPS = 6;

const SYSTEM_PROMPT =
  "You are a helpful assistant with access to tools. When a tool can help, call " +
  "it — and you may call tools several times in sequence, using earlier results " +
  "to decide the next call. For greetings or general chat, just reply naturally. " +
  "Never mention the tools, their names, or JSON to the user.";

interface Msg {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: unknown;
  tool_call_id?: string;
}

function toolSchema(tools: Tool[]): unknown[] {
  return tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));
}

async function runTool(tools: Tool[], name: string, args: Record<string, unknown>): Promise<string> {
  const tool = tools.find((t) => t.name === name);
  if (!tool) return `error: unknown tool '${name}'`;
  return tool.run(args);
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
    async *runWithTools(prompt, tools) {
      const messages: Msg[] = [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ];
      // Tool loop: keep letting the model call tools until it stops asking.
      for (let step = 0; step < MAX_STEPS; step++) {
        const res = await fetch(`${url}/api/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model, messages, tools: toolSchema(tools), stream: false }),
        });
        if (!res.ok) throw new Error(`Ollama chat failed: ${res.status} ${res.statusText}`);
        const msg = ((await res.json()) as { message?: OllamaMsg }).message;
        const calls = msg?.tool_calls ?? [];
        if (calls.length === 0) break; // model is done calling tools
        messages.push({ role: "assistant", content: msg?.content ?? "", tool_calls: calls });
        for (const call of calls) {
          const result = await runTool(tools, call.function.name, call.function.arguments ?? {});
          messages.push({ role: "tool", content: result });
        }
      }
      // Final answer — streamed, no tools, so the model composes from the results.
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
    async *runWithTools(prompt, tools) {
      const messages: Msg[] = [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ];
      for (let step = 0; step < MAX_STEPS; step++) {
        const res = await fetch(endpoint, {
          method: "POST",
          headers,
          body: JSON.stringify({ model, messages, tools: toolSchema(tools), stream: false }),
        });
        if (!res.ok) throw new Error(`OpenRouter chat failed: ${res.status} ${res.statusText}`);
        const msg = ((await res.json()) as { choices?: { message?: OpenAiMsg }[] }).choices?.[0]?.message;
        const calls = msg?.tool_calls ?? [];
        if (calls.length === 0) break;
        messages.push({ role: "assistant", content: msg?.content ?? "", tool_calls: calls });
        for (const call of calls) {
          let args: Record<string, unknown> = {};
          try {
            args = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
          } catch {
            /* leave {} */
          }
          const result = await runTool(tools, call.function.name, args);
          messages.push({ role: "tool", tool_call_id: call.id, content: result });
        }
      }
      yield* stream(messages);
    },
  };
}
