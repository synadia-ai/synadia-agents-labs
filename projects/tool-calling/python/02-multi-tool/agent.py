# 02 · Multi-tool agent — give the LLM SEVERAL tools and let it choose.
# Python mirror of typescript/02-multi-tool.
#
# Same idea as 01-single-tool, but the agent offers FOUR tools — calculator,
# current-time, temperature, and inventory — each backed by a NATS subject. The
# model picks the right one (or none) per prompt. All the multi-tool LLM plumbing
# lives in llm_multitool.py (copied forward from 01's llm.py, generalised to a list).
#
# Tools (start a responder for each subject you want to exercise):
#   calculate        → tools.calculator    (../../responders/calculator)
#   get_current_time → tools.time          (../../responders/time)
#   get_temperature  → tools.temperature   (../../responders/temperature)
#   lookup_inventory → tools.inventory     (../../responders/inventory — TS only)
#
# Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

from __future__ import annotations

import asyncio
import json
import os
import signal

import nats
from nats.aio.client import Client as NatsClient
from synadia_ai.agents import Envelope, load_context_options, parse_nats_url
from synadia_ai.agent_service import AgentService, PromptStream

from llm_multitool import Tool, create_llm_client


def connect_opts() -> dict[str, object]:
    if os.environ.get("NATS_CONTEXT"):
        return load_context_options(os.environ["NATS_CONTEXT"])
    if os.environ.get("NATS_URL"):
        return parse_nats_url(os.environ["NATS_URL"])
    return {"servers": "nats://127.0.0.1:4222"}


def heartbeat_interval(default: int = 30) -> int:
    raw = os.environ.get("NATS_AGENT_HEARTBEAT_INTERVAL")
    value = int(raw) if raw else default
    # The SDK requires a positive interval; treat 0 (like unset) as the default.
    return value if value > 0 else default


# Each tool's whole body is a NATS request; a responder (any language) answers.
def calculator_tool(nc: NatsClient) -> Tool:
    async def run(args: dict[str, object]) -> str:
        return (await nc.request("tools.calculator", json.dumps(args).encode(), timeout=5)).data.decode()

    return Tool(
        name="calculate",
        description="Compute a basic arithmetic operation (add, subtract, multiply, divide).",
        parameters={
            "type": "object",
            "properties": {
                "a": {"type": "number", "description": "the first operand"},
                "op": {"type": "string", "enum": ["+", "-", "*", "/"], "description": "the operator"},
                "b": {"type": "number", "description": "the second operand"},
            },
            "required": ["a", "op", "b"],
        },
        run=run,
    )


def time_tool(nc: NatsClient) -> Tool:
    async def run(_args: dict[str, object]) -> str:
        return (await nc.request("tools.time", b"", timeout=5)).data.decode()

    return Tool(
        name="get_current_time",
        description=(
            "Get the current real-world date and time (UTC). Call this for ANY question "
            "about the current time, date, or day — you cannot know it otherwise."
        ),
        parameters={"type": "object", "properties": {}},
        run=run,
    )


def temperature_tool(nc: NatsClient) -> Tool:
    async def run(args: dict[str, object]) -> str:
        return (await nc.request("tools.temperature", json.dumps(args).encode(), timeout=5)).data.decode()

    return Tool(
        name="get_temperature",
        description="Get the current temperature in °C for a city or location.",
        parameters={
            "type": "object",
            "properties": {"location": {"type": "string", "description": "the city or place name"}},
            "required": ["location"],
        },
        run=run,
    )


def inventory_tool(nc: NatsClient) -> Tool:
    async def run(args: dict[str, object]) -> str:
        return (await nc.request("tools.inventory", json.dumps(args).encode(), timeout=5)).data.decode()

    return Tool(
        name="lookup_inventory",
        description="Look up stock level and unit price for a product SKU (e.g. SKU-42).",
        parameters={
            "type": "object",
            "properties": {"sku": {"type": "string", "description": "the product SKU, e.g. SKU-42"}},
            "required": ["sku"],
        },
        run=run,
    )


async def main() -> None:
    llm = create_llm_client()
    nc = await nats.connect(**connect_opts())

    tools = [calculator_tool(nc), time_tool(nc), temperature_tool(nc), inventory_tool(nc)]

    service = AgentService(
        agent="assistant",
        owner=os.environ.get("NATS_AGENT_OWNER") or os.environ.get("USER") or "anon",
        session_name=os.environ.get("NATS_AGENT_NAME", "main"),
        nc=nc,
        description=f"Multi-tool assistant (calculator, time, temperature, inventory) via {llm.label}",
        heartbeat_interval_s=heartbeat_interval(),
    )

    async def handler(envelope: Envelope, stream: PromptStream) -> None:
        async for token in llm.run_with_tools(envelope.prompt, tools):
            await stream.send(token)

    service.on_prompt(handler)
    await service.start()
    print(f"multi-tool agent listening on {service.subject.prompt}")
    print(f"backend: {llm.label}; tools: calculate, get_current_time, get_temperature, lookup_inventory")
    print("(start the matching responders under ../../responders/)")
    print("press Ctrl+C to stop")

    # add_signal_handler is the asyncio-safe way to wake `await stop.wait()`;
    # signal.signal + Event.set() does NOT reliably notify the running loop.
    loop = asyncio.get_running_loop()
    stop = asyncio.Event()
    for _sig in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(_sig, stop.set)
    try:
        await stop.wait()
    finally:
        print("\nshutting down…")
        await service.stop()
        await nc.close()


if __name__ == "__main__":
    asyncio.run(main())
