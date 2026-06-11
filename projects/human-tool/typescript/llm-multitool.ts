// llm-multitool.ts — copied forward from
// projects/tool-calling/typescript/02-multi-tool/llm-multitool.ts (single round
// of tool calls, backend-agnostic over Ollama and OpenRouter; depends only on
// `fetch`). The ONLY change here is the SYSTEM_PROMPT, tuned so the model
// reliably consults the human expert instead of guessing.
//
//   OPENROUTER_API_KEY set?  → OpenRouter (OPENROUTER_MODEL, default openai/gpt-4o-mini)
//   otherwise                → local Ollama (OLLAMA_MODEL, default llama3.1:8b — TOOL-CAPABLE)

export interface Tool {
  /** Function name the model calls. */
  name: string;
  /** What the tool does — the model reads this to decide whether to call it. */
  description: string;
  /** JSON Schema for the arguments object. */
  parameters: Record<string, unknown>;
  /** Runs the tool with the model's parsed arguments; returns a string result. */
  run: (args: Record<string, unknown>) => Promise<string>;
}

export interface LlmClient {
  readonly label: string;
  /** Prompt → (optionally call any of `tools`) → stream the final answer. */
  runWithTools(prompt: string, tools: Tool[]): AsyncGenerator<string>;
}

export function createLlmClient(): LlmClient {
  const apiKey = process.env["OPENROUTER_API_KEY"];
  return apiKey ? openRouter(apiKey) : ollama();
}

// Tuned for THIS project: the one tool reaches a real human, and the model
// should prefer asking them over guessing. Quote, don't paraphrase away.
const SYSTEM_PROMPT =
  "You are an assistant with one special tool: ask_expert reaches a REAL HUMAN " +
  "sitting at a terminal. Call it for anything you cannot know yourself — " +
  "opinions, facts about the room or the event, current local details — and " +
  "whenever the user asks to consult the expert. Weave the expert's words into " +
  "your answer faithfully and credit them. If the expert does not answer, say so " +
  "honestly and do your best alone. Never mention tool names or JSON.";

interface Msg {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: unknown;
  tool_call_id?: string;
}

// Both backends accept the OpenAI "tools" schema.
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
      // Round 1 — non-streamed, for a clean tool_calls array.
      const res = await fetch(`${url}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages, tools: toolSchema(tools), stream: false }),
      });
      if (!res.ok) throw new Error(`Ollama chat failed: ${res.status} ${res.statusText}`);
      const msg = ((await res.json()) as { message?: OllamaMsg }).message;
      const calls = msg?.tool_calls ?? [];
      if (calls.length === 0) {
        if (msg?.content) yield msg.content; // answered without a tool
        return;
      }
      messages.push({ role: "assistant", content: msg?.content ?? "", tool_calls: calls });
      for (const call of calls) {
        const result = await runTool(tools, call.function.name, call.function.arguments ?? {});
        messages.push({ role: "tool", content: result });
      }
      // Round 2 — stream the final answer with the tool results in context.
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
      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ model, messages, tools: toolSchema(tools), stream: false }),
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
        const result = await runTool(tools, call.function.name, args);
        messages.push({ role: "tool", tool_call_id: call.id, content: result });
      }
      yield* stream(messages);
    },
  };
}
