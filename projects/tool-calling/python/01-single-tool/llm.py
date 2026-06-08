# llm.py — copied from python/agent/04-llm-combined/llm.py and extended with
# SINGLE-tool calling (run_with_tool). Deliberately simple — ONE tool, one round —
# so the single-tool example stays uncluttered. The multi-tool examples use a
# richer llm_multitool.py instead. Python mirror of
# typescript/01-single-tool/llm.ts.
#
#   OPENROUTER_API_KEY set?  → OpenRouter (OPENROUTER_MODEL, default openai/gpt-4o-mini)
#   otherwise                → local Ollama (OLLAMA_MODEL, default llama3.1:8b — must be
#                              TOOL-CAPABLE; OLLAMA_URL)
#
# run_with_tool(prompt, tool):
#   1. ask the model (non-streamed) with the tool's schema;
#   2. if it calls the tool, run it and feed the result back;
#   3. ask again (streamed) and yield the answer token by token.

from __future__ import annotations

import json
import os
from collections.abc import AsyncGenerator, Awaitable, Callable
from dataclasses import dataclass

import httpx

ChatMessage = dict[str, object]  # {"role": ..., "content": ..., maybe tool fields}


@dataclass
class Tool:
    """A tool the model can call. Here, every `run` body is a single NATS request."""

    name: str  # function name the model calls
    description: str  # what it does — the model reads this to decide whether to call
    parameters: dict[str, object]  # JSON Schema for the arguments object
    run: Callable[[dict[str, object]], Awaitable[str]]  # args → result string


def _schema(tool: Tool) -> list[dict[str, object]]:
    # Both backends accept the OpenAI "tools" schema.
    return [
        {
            "type": "function",
            "function": {
                "name": tool.name,
                "description": tool.description,
                "parameters": tool.parameters,
            },
        }
    ]


class OllamaClient:
    def __init__(self) -> None:
        self.url = os.environ.get("OLLAMA_URL", "http://localhost:11434")
        self.model = os.environ.get("OLLAMA_MODEL", "llama3.1:8b")
        self.label = f"ollama/{self.model}"

    async def _stream(self, messages: list[ChatMessage]) -> AsyncGenerator[str, None]:
        # /api/chat returns newline-delimited JSON, each line `{message: {content}}`.
        async with httpx.AsyncClient(timeout=None) as client:
            async with client.stream(
                "POST", f"{self.url}/api/chat",
                json={"model": self.model, "messages": messages, "stream": True},
            ) as resp:
                resp.raise_for_status()
                async for line in resp.aiter_lines():
                    if not line.strip():
                        continue
                    # A rare malformed line shouldn't crash the stream — skip it.
                    try:
                        token = (json.loads(line).get("message") or {}).get("content", "")
                    except json.JSONDecodeError:
                        continue
                    if token:
                        yield token

    async def run_with_tool(self, prompt: str, tool: Tool) -> AsyncGenerator[str, None]:
        messages: list[ChatMessage] = [{"role": "user", "content": prompt}]
        # Round 1 — non-streamed, for a clean tool_calls array.
        async with httpx.AsyncClient(timeout=None) as client:
            resp = await client.post(
                f"{self.url}/api/chat",
                json={"model": self.model, "messages": messages, "tools": _schema(tool), "stream": False},
            )
            resp.raise_for_status()
            msg = resp.json().get("message") or {}
        calls = msg.get("tool_calls") or []
        if not calls:
            if msg.get("content"):
                yield msg["content"]  # answered without the tool
            return
        messages.append({"role": "assistant", "content": msg.get("content", ""), "tool_calls": calls})
        for call in calls:
            fn = call.get("function") or {}
            # Ollama gives arguments as an object already (no JSON string to parse).
            if fn.get("name") == tool.name:
                result = await tool.run(fn.get("arguments") or {})
            else:
                result = f"error: unknown tool '{fn.get('name')}'"
            messages.append({"role": "tool", "content": result})
        # Round 2 — stream the final answer.
        async for token in self._stream(messages):
            yield token


class OpenRouterClient:
    def __init__(self, api_key: str) -> None:
        self.api_key = api_key
        self.model = os.environ.get("OPENROUTER_MODEL", "openai/gpt-4o-mini")
        self.label = f"openrouter/{self.model}"
        self._endpoint = "https://openrouter.ai/api/v1/chat/completions"
        self._headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}

    async def _stream(self, messages: list[ChatMessage]) -> AsyncGenerator[str, None]:
        # OpenAI SSE: `data: {json}` lines (+ keep-alive comments), then `data: [DONE]`.
        async with httpx.AsyncClient(timeout=None) as client:
            async with client.stream(
                "POST", self._endpoint, headers=self._headers,
                json={"model": self.model, "messages": messages, "stream": True},
            ) as resp:
                resp.raise_for_status()
                async for raw in resp.aiter_lines():
                    line = raw.strip()
                    if not line.startswith("data:"):
                        continue
                    data = line[len("data:"):].strip()
                    if data in ("", "[DONE]"):
                        continue
                    try:
                        token = json.loads(data)["choices"][0]["delta"].get("content")
                    except (json.JSONDecodeError, KeyError, IndexError):
                        continue
                    if token:
                        yield token

    async def run_with_tool(self, prompt: str, tool: Tool) -> AsyncGenerator[str, None]:
        messages: list[ChatMessage] = [{"role": "user", "content": prompt}]
        async with httpx.AsyncClient(timeout=None) as client:
            resp = await client.post(
                self._endpoint, headers=self._headers,
                json={"model": self.model, "messages": messages, "tools": _schema(tool), "stream": False},
            )
            resp.raise_for_status()
            msg = (resp.json().get("choices") or [{}])[0].get("message") or {}
        calls = msg.get("tool_calls") or []
        if not calls:
            if msg.get("content"):
                yield msg["content"]
            return
        messages.append({"role": "assistant", "content": msg.get("content", ""), "tool_calls": calls})
        for call in calls:
            fn = call.get("function") or {}
            # OpenAI gives arguments as a JSON STRING — parse it.
            try:
                args = json.loads(fn.get("arguments") or "{}")
            except json.JSONDecodeError:
                args = {}
            if fn.get("name") == tool.name:
                result = await tool.run(args)
            else:
                result = f"error: unknown tool '{fn.get('name')}'"
            messages.append({"role": "tool", "tool_call_id": call.get("id"), "content": result})
        async for token in self._stream(messages):
            yield token


LlmClient = OllamaClient | OpenRouterClient


def create_llm_client() -> LlmClient:
    """Pick a backend from the environment: OpenRouter if a key is present, else Ollama."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    return OpenRouterClient(api_key) if api_key else OllamaClient()
