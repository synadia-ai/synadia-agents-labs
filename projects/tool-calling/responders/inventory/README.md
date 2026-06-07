# inventory responder

Answers `tools.inventory` — look up stock level and unit price for a product SKU.
This is the **"your business data becomes a tool"** example: the agent embeds
none of it. Swap this stub for a service backed by your real database and the
agent never changes a line.

> TypeScript only (the polyglot point is made by the `calculator`, `time`, and
> `temperature` responders).

**Contract**

```
request : {"sku": "SKU-42"}
reply   : "SKU-42 (Widget): 128 in stock, $19.00 each"   (or "error: unknown SKU '…'")
```

**Run** (set `NATS_URL` first if your server isn't on localhost):

```sh
cd typescript && npm install && npm start
```

**Test it without an agent:**

```sh
nats req tools.inventory '{"sku":"SKU-42"}'   # → SKU-42 (Widget): 128 in stock, $19.00 each
nats req tools.inventory '{"sku":"SKU-7"}'    # → SKU-7 (Gizmo): out of stock, $5.50 each
```

Known SKUs: `SKU-1`, `SKU-7`, `SKU-42`, `SKU-99`. Used by the
[`02-multi-tool`](../../typescript/02-multi-tool) agent as the `lookup_inventory`
tool (and great for the upcoming tool-loop demo: "what's the total value of N
units of SKU-42?").
