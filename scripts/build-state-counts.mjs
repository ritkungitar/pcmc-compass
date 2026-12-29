/**
 * Build site/data/state_counts.json from the Supabase `colleges` table.
 *
 * Usage: bun scripts/build-state-counts.mjs
 * Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the workspace .env file.
 * The key is never printed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");

function readEnv() {
  const out = {};
  try {
    const text = readFileSync(resolve(ROOT, ".env"), "utf8");
    for (const line of text.split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
      if (!m) continue;
      out[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    /* fall back to process env */
  }
  return { ...out, ...process.env };
}

const env = readEnv();
const url = env.SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}

const PAGE = 1000;
const rows = [];
for (let from = 0; ; from += PAGE) {
  const res = await fetch(
    `${url}/rest/v1/colleges?select=state,type,is_curated&order=state.asc,name.asc`,
    {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Range: `${from}-${from + PAGE - 1}`,
        "Range-Unit": "items",
      },
    }
  );
  if (!res.ok) {
    console.error("Supabase request failed:", res.status);
    process.exit(1);
  }
  const batch = await res.json();
  rows.push(...batch);
  if (batch.length < PAGE) break;
}

const byState = new Map();
for (const r of rows) {
  const name = String(r.state || "").trim();
  if (!name) continue;
  const cur = byState.get(name) || { state: name, total: 0, government: 0, checked: 0 };
  cur.total += 1;
  if (r.is_curated) cur.checked += 1;
  const t = String(r.type || "").toLowerCase();
  if (t.includes("government") || t.includes("central") || t.includes("state")) cur.government += 1;
  byState.set(name, cur);
}

const states = [...byState.values()].sort((a, b) => a.state.localeCompare(b.state));
const out = {
  meta: {
    generated: new Date().toISOString().slice(0, 10),
    total: rows.length,
    states: states.length,
    source: "AICTE approved institutes dataset (Oct 2025) and curated list",
  },
  states,
};
const dest = resolve(ROOT, "site/data/state_counts.json");
writeFileSync(dest, JSON.stringify(out, null, 2) + "\n");
console.log(`Wrote ${dest}: ${states.length} states, ${rows.length} colleges, ${out.meta.generated}`);
