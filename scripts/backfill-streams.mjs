/**
 * Backfill `meta.streams` for imported (AICTE) colleges from their course names.
 *
 * Usage: bun scripts/backfill-streams.mjs [--dry-run]
 * Reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the workspace .env file.
 * The key is never printed.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const DRY = process.argv.includes("--dry-run");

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
const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

// Keep this mapping in sync with deriveStreamsFromCourses() in site/script.js.
export function streamsForCourse(name) {
  const s = String(name || "").toLowerCase();
  const out = new Set();
  if (/artificial intelligence|machine learning|\bai\b|\bml\b|data science|data engineering/.test(s)) out.add("ai");
  if (/cyber|information security/.test(s)) out.add("cyber");
  if (/robotic|mechatronic/.test(s)) out.add("robotics");
  if (/aeronautic|aerospace|avionic/.test(s)) out.add("aero");
  if (/biotech|bio[- ]?technology|biomedical|bio[- ]?medical|bioinformatics|biological/.test(s)) out.add("bio");
  if (/chemical|petrochemical|polymer/.test(s)) out.add("chem");
  if (/civil|construction/.test(s)) out.add("civil");
  if (/mechanical|automobile|automotive/.test(s)) out.add("mech");
  if (/energy|renewable|solar/.test(s)) out.add("energy");
  if (/mathematic/.test(s)) out.add("math");
  const eee = /electrical\s*(and|&)\s*electronics|electronics\s*(and|&)\s*electrical/.test(s);
  if (eee) out.add("ee");
  else if (/electrical|power system|power engineering/.test(s)) out.add("ee");
  if (!eee && /electronics|communication|telecommunication|vlsi|embedded|instrumentation/.test(s)) out.add("ece");
  if (/computer science|computer engineering|computer technology|information technology|software engineering|computer application|\bcomputer\b/.test(s)) out.add("cse");
  return [...out];
}

function deriveStreams(meta) {
  const courses = Array.isArray(meta?.courses) ? meta.courses : [];
  const out = new Set();
  for (const c of courses) {
    const name = typeof c === "string" ? c : c?.name || "";
    for (const id of streamsForCourse(name)) out.add(id);
  }
  return [...out];
}

const PAGE = 1000;
const rows = [];
for (let from = 0; ; from += PAGE) {
  const res = await fetch(
    `${url}/rest/v1/colleges?select=slug,meta,is_curated&is_curated=eq.false&order=slug.asc`,
    { headers: { ...headers, Range: `${from}-${from + PAGE - 1}`, "Range-Unit": "items" } }
  );
  if (!res.ok) {
    console.error("Fetch failed:", res.status);
    process.exit(1);
  }
  const batch = await res.json();
  rows.push(...batch);
  if (batch.length < PAGE) break;
}

const updates = [];
const streamCounts = {};
for (const r of rows) {
  const meta = r.meta && typeof r.meta === "object" ? r.meta : {};
  const streams = deriveStreams(meta);
  const prev = Array.isArray(meta.streams) ? meta.streams : [];
  if (!streams.length) continue;
  if (prev.length === streams.length && [...prev].sort().join(",") === [...streams].sort().join(",")) continue;
  for (const s of streams) streamCounts[s] = (streamCounts[s] || 0) + 1;
  updates.push({ slug: r.slug, meta: { ...meta, streams } });
}
console.log(`Fetched ${rows.length} imported rows. ${updates.length} need a streams update.`);
console.log("Streams by college:", JSON.stringify(streamCounts));
if (DRY) process.exit(0);

let done = 0;
let failed = 0;
async function worker(queue) {
  while (queue.length) {
    const item = queue.shift();
    let ok = false;
    for (let attempt = 0; attempt < 3 && !ok; attempt++) {
      try {
        const res = await fetch(`${url}/rest/v1/colleges?slug=eq.${encodeURIComponent(item.slug)}`, {
          method: "PATCH",
          headers: { ...headers, Prefer: "return=minimal" },
          body: JSON.stringify({ meta: item.meta }),
        });
        if (res.ok) ok = true;
        else if (attempt === 2) console.error("Failed", item.slug, res.status);
      } catch (e) {
        if (attempt === 2) console.error("Failed", item.slug, String(e));
      }
    }
    if (ok) done += 1;
    else failed += 1;
    if ((done + failed) % 500 === 0) console.log(`Progress: ${done + failed}/${updates.length}`);
  }
}
const queue = updates.slice();
await Promise.all(Array.from({ length: 10 }, () => worker(queue)));
console.log(`Done. Updated ${done}, failed ${failed}.`);
