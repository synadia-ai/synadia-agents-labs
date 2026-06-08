# llm_multitool.py — copied forward from 02-multi-tool/llm_multitool.py and
# upgraded from a SINGLE round of tool calls to a multi-STEP LOOP: the model can
# call tools, see the results, then call more tools, and so on, until it has
# enough to answer. This is the classic "agent loop". Backend-agnostic over Ollama
# and OpenRouter. Python mirror of typescript/03-tool-loop/llm-multitool.ts.
#
#   OPENROUTER_API_KEY set?  → OpenRouter (OPENROUTER_MODEL, default openai/gpt-4o-mini)
#   otherwise                → local Ollama (OLLAMA_MODEL, default llama3.1:8b — TOOL-CAPABLE)
#
# Multi-step chaining is more demanding than single-round selection — use a
# capable model (gpt-oss locally, or OpenRouter) for reliable results.

from __future__ import annotations

import json
import os
from collections.abc import AsyncGenerator, Awaitable, Callable
from dataclasses import dataclass

import httpx

ChatMessage = dict[str, object]

# Cap on tool-calling steps, so a confused model can't loop forever.
MAX_STEPS = 6


@dataclass
class Tool:
    """A tool the model can call. Here, every `run` body is a single NATS request."""

    name: str
    description: str
    parameters: dict[str, object]
    run: Callable[[dict[str, object]], Awaitable[str]]


SYSTEM_PROMPT = (
    "You are a helpful assistant with access to tools. When a tool can help, call "
    "it — and you may call tools several times in sequence, using earlier results "
    "to decide the next call. For greetings or general chat, just reply naturally. "
    "Never mention the tools, their names, or JSON to the user."
)


def _schema(tools: list[Tool]) -> list[dict[str, object]]:
    return [
        {"type": "function", "function": {"name": t.name, "description": t.description, "parameters": t.parameters}}
        for t in tools
    ]


async def _run_tool(tools: list[Tool], name: str, args: dict[str, object]) -> str:
    for t in tools:
        if t.name == name:
            return await t.run(args)
    return f"error: unknown tool '{name}'"


class OllamaClient:
    def __init__(self) -> None:
        self.url = os.environ.get("OLLAMA_URL", "http://localhost:11434")
        self.model = os.environ.get("OLLAMA_MODEL", "llama3.1:8b")
        self.label = f"ollama/{self.model}"

    async def _stream(self, messages: list[ChatMessage]) -> AsyncGenerator[str, None]:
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

    async def run_with_tools(self, prompt: str, tools: list[Tool]) -> AsyncGenerator[str, None]:
        messages: list[ChatMessage] = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ]
        # Tool loop: keep letting the model call tools until it stops asking.
        async with httpx.AsyncClient(timeout=None) as client:
            for _step in range(MAX_STEPS):
                resp = await client.post(
                    f"{self.url}/api/chat",
                    json={"model": self.model, "messages": messages, "tools": _schema(tools), "stream": False},
                )
                resp.raise_for_status()
                msg = resp.json().get("message") or {}
                calls = msg.get("tool_calls") or []
                if not calls:
                    break  # model is done calling tools
                messages.append({"role": "assistant", "content": msg.get("content", ""), "tool_calls": calls})
                for call in calls:
                    fn = call.get("function") or {}
                    result = await _run_tool(tools, fn.get("name", ""), fn.get("arguments") or {})
                    messages.append({"role": "tool", "content": result})
        # Final answer — streamed, no tools, so the model composes from the results.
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

    async def run_with_tools(self, prompt: str, tools: list[Tool]) -> AsyncGenerator[str, None]:
        messages: list[ChatMessage] = [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ]
        async with httpx.AsyncClient(timeout=None) as client:
            for _step in range(MAX_STEPS):
                resp = await client.post(
                    self._endpoint, headers=self._headers,
                    json={"model": self.model, "messages": messages, "tools": _schema(tools), "stream": False},
                )
                resp.raise_for_status()
                msg = (resp.json().get("choices") or [{}])[0].get("message") or {}
                calls = msg.get("tool_calls") or []
                if not calls:
                    break
                messages.append({"role": "assistant", "content": msg.get("content", ""), "tool_calls": calls})
                for call in calls:
                    fn = call.get("function") or {}
                    try:
                        args = json.loads(fn.get("arguments") or "{}")
                    except json.JSONDecodeError:
                        args = {}
                    result = await _run_tool(tools, fn.get("name", ""), args)
                    messages.append({"role": "tool", "tool_call_id": call.get("id"), "content": result})
        async for token in self._stream(messages):
            yield token


LlmClient = OllamaClient | OpenRouterClient


def create_llm_client() -> LlmClient:
    """Pick a backend from the environment: OpenRouter if a key is present, else Ollama."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    return OpenRouterClient(api_key) if api_key else OllamaClient()
