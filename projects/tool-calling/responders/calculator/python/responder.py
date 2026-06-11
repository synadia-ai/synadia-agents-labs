# responder.py — a plain-NATS calculator service. NOT the agent SDK: just
# request/reply on "tools.calculator". A tool-calling agent's tool reaches this
# subject; the responder can be in any language (see ../typescript, ../go).
#
# request: {"a": number, "op": "+|-|*|/", "b": number}
# reply:   the result as a string, e.g. "437"  (or "error: …")
#
# Connection: $NATS_URL (default nats://127.0.0.1:4222).

import asyncio
import json
import os

import nats


def calculate(a: float, op: str, b: float) -> str:
    if op == "+":
        return num(a + b)
    if op == "-":
        return num(a - b)
    if op == "*":
        return num(a * b)
    if op == "/":
        return "error: division by zero" if b == 0 else num(a / b)
    return f"error: unknown operator '{op}'"


def num(n: float) -> str:
    # Print whole numbers without a trailing ".0" (e.g. 437, not 437.0).
    return str(int(n)) if n == int(n) else str(n)


async def main() -> None:
    url = os.environ.get("NATS_URL", "nats://127.0.0.1:4222")
    nc = await nats.connect(url, name="calculator-responder")

    async def handler(msg) -> None:
        out = "error: bad request"
        try:
            r = json.loads(msg.data.decode())
            out = calculate(r["a"], r["op"], r["b"])
        except Exception:
            pass
        await msg.respond(out.encode())
        # In a fleet, this line shows WHICH member served the request.
        print(f"served: {msg.data.decode()} -> {out}", flush=True)

    # Every calculator responder joins the 'calculators' queue group, so NATS
    # delivers each request to exactly ONE member. With a single responder
    # nothing changes; start several (any mix of languages, any machines) and
    # they form a load-balanced fleet — kill one and the others keep serving.
    await nc.subscribe("tools.calculator", queue="calculators", cb=handler)
    # flush=True so the message shows promptly even when stdout is piped/redirected.
    print(f"calculator responder (Python) answering 'tools.calculator' on {url} (queue 'calculators')", flush=True)
    print("press Ctrl+C to stop", flush=True)
    await asyncio.Event().wait()  # block forever


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
