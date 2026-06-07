// 03 · Prompt (attachment) — send a file alongside a prompt, with local guards.
//
// Before any NATS traffic, the SDK validates locally:
//   - if the agent declared attachments_ok: false  → AttachmentsNotSupportedError
//   - if prompt + attachment exceed max_payload     → PayloadTooLargeError
// Otherwise the prompt is JSON-encoded with the attachment base64'd and
// streamed to the agent; the response arrives as typed chunks.
//
// Usage (start an agent first, e.g. ../../agent/01-echo):
//   npm start -- ./some-file.jpg
//
// Connection resolution: $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222

import { argv, exit, stdout } from "node:process";
import { connect as natsConnect } from "@nats-io/transport-node";
import {
  Agents,
  AttachmentsNotSupportedError,
  NatsAgentError,
  PayloadTooLargeError,
  loadContextOptions,
  parseNatsUrl,
  type ResponseAttachment,
} from "@synadia-ai/agents";

async function main(): Promise<void> {
  const attachmentPath = argv[2];
  if (!attachmentPath) {
    console.error("usage: npm start -- <path-to-file>");
    exit(1);
  }

  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await natsConnect(opts);
  const agents = new Agents({ nc });

  try {
    const found = await agents.discover();
    if (found.length === 0) {
      console.error("no agents reachable — start an agent first (e.g. ../../agent/01-echo)");
      exit(2);
    }

    const chosen = found[0]!;
    console.log(
      `prompting ${chosen.agent}/${chosen.owner}/${chosen.name} (max_payload=${
        chosen.promptEndpoint.maxPayloadBytes ?? "unspecified"
      }, attachments_ok=${chosen.promptEndpoint.attachmentsOk ?? "unspecified"})`,
    );

    try {
      const stream = await chosen.prompt("describe this file", { attachments: [attachmentPath] });
      for await (const msg of stream) {
        switch (msg.type) {
          case "response":
            stdout.write(msg.text);
            if (msg.attachments) {
              const names = msg.attachments.map((a: ResponseAttachment) => a.filename).join(", ");
              console.log(`\n  [agent returned ${msg.attachments.length} attachment(s): ${names}]`);
            }
            break;
          case "status":
            if (msg.status === "done") console.log("\n[done]");
            break;
          case "query":
            console.log(`\n[agent asks: ${msg.prompt}]`);
            await msg.reply("ok");
            break;
        }
      }
    } catch (err) {
      if (err instanceof AttachmentsNotSupportedError) {
        console.error("\nthis agent does not accept attachments (attachments_ok=false)");
        exit(3);
      }
      if (err instanceof PayloadTooLargeError) {
        console.error(`\npayload is too large: ${err.actual} bytes > agent's ${err.limit} byte limit`);
        exit(4);
      }
      throw err;
    }
  } finally {
    await agents.close();
    await nc.close();
  }
}

void main().catch((err: unknown) => {
  if (err instanceof NatsAgentError) {
    console.error("demo failed:", err.name, err.message);
  } else {
    console.error("demo failed:", err);
  }
  exit(99);
});
