// responder.ts — LIVE temperature responder on `tools.temperature`, backed by
// the real Open-Meteo API (free, no API key). Same contract as the mock sibling
// (../../mock) — swap one for the other and the agent never knows. THIS is the
// payoff of the stub↔real split: a tool's backend can become a real service
// without the agent changing a line.
//
// request : {"location": "Berlin"}
// reply   : the current temperature, e.g. "18.3°C"   (or "error: …")
//
// It geocodes the place name, then fetches the current temperature — two plain
// HTTPS calls, no key.
// Connection resolution (same as every example in this repo):
//   $NATS_CONTEXT → $NATS_URL → nats://127.0.0.1:4222
// (Plain NATS on the wire — the agent SDK is used only to read your `nats`
// CLI context, e.g. to pick up the creds of a cloud server.)

import { connect } from "@nats-io/transport-node";
import { loadContextOptions, parseNatsUrl } from "@synadia-ai/agents";

const SUBJECT = "tools.temperature";
const GEO = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST = "https://api.open-meteo.com/v1/forecast";

async function currentTemperature(location: string): Promise<string> {
  // 1. geocode the place name → latitude/longitude
  const geoRes = await fetch(`${GEO}?name=${encodeURIComponent(location)}&count=1`);
  if (!geoRes.ok) return `error: geocoding failed (${geoRes.status})`;
  const geo = (await geoRes.json()) as { results?: { latitude: number; longitude: number }[] };
  const place = geo.results?.[0];
  if (!place) return `error: unknown location '${location}'`;

  // 2. fetch the current temperature at that point
  const wxRes = await fetch(
    `${FORECAST}?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m`,
  );
  if (!wxRes.ok) return `error: weather lookup failed (${wxRes.status})`;
  const wx = (await wxRes.json()) as { current?: { temperature_2m?: number } };
  const t = wx.current?.temperature_2m;
  return typeof t === "number" ? `${t}°C` : `error: no temperature for '${location}'`;
}

async function main(): Promise<void> {
  const opts = process.env["NATS_CONTEXT"]
    ? await loadContextOptions(process.env["NATS_CONTEXT"])
    : process.env["NATS_URL"]
      ? parseNatsUrl(process.env["NATS_URL"])
      : { servers: "nats://127.0.0.1:4222" };
  const nc = await connect(opts);
  const sub = nc.subscribe(SUBJECT);
  console.log(`temperature responder (TypeScript, LIVE via Open-Meteo) answering '${SUBJECT}' on ${nc.getServer()}`);
  console.log("press Ctrl+C to stop");

  for await (const msg of sub) {
    let out = "error: bad request";
    try {
      const { location } = JSON.parse(msg.string()) as { location: string };
      out = await currentTemperature(location);
    } catch {
      /* leave the error string */
    }
    msg.respond(out);
  }
}

void main().catch((err: unknown) => {
  console.error("temperature responder failed:", err);
  process.exit(1);
});
