#!/usr/bin/env node
/**
 * PCMC Compass — seed script for the Supabase `colleges` table.
 *
 * Step 1: Upsert all curated colleges from site/colleges.json with is_curated = true.
 *         The original record is stored in `meta` exactly as it is.
 * Step 2 (optional): Read a local JSON or CSV file of extra colleges
 *         (e.g. an AICTE-sourced snapshot), keep engineering/technical rows only,
 *         and insert them in batches of 500 with is_curated = false and null fees
 *         when the source has no fee data.
 *
 * Usage:
 *   SUPABASE_URL="https://<project>.supabase.co" \
 *   SUPABASE_SERVICE_ROLE_KEY="<service-role-key>" \
 *   node scripts/seed-colleges.mjs
 *
 * Options:
 *   --curated <file>   path to curated JSON (default: site/colleges.json)
 *   --extra <file>     optional .json or .csv of extra colleges
 *   --dry-run          build and print the rows, do not write to Supabase
 *   --batch <n>        batch size for extra rows (default 500)
 *
 * The service role key is a secret. Never put it in the website files.
 * It is only needed for this script, not for the browser.
 */

import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : fallback;
};

const DRY_RUN = flag("--dry-run");
const BATCH = Math.max(1, Number(opt("--batch", "500")) || 500);
const CURATED_FILE = resolve(ROOT, opt("--curated", "site/colleges.json"));
const EXTRA_FILE = opt("--extra", "");
const TABLE = "colleges";

const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

if (!DRY_RUN) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
    console.error("Set both in the shell before running, or use --dry-run to test.");
    process.exit(1);
  }
  if (SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_publishable_")) {
    console.error("That is the publishable key. Use the secret key (starts with sb_secret_) or the legacy service_role key.");
    process.exit(1);
  }
}

/* ---------- helpers ---------- */

const slugify = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);

const toRupees = (lakhValue) => {
  const n = Number(lakhValue);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100000);
};

const splitList = (value) => {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (value == null) return [];
  return String(value)
    .split(/[;,|]/)
    .map((v) => v.trim())
    .filter(Boolean);
};

/* ---------- curated rows ---------- */

function curatedRows() {
  if (!existsSync(CURATED_FILE)) {
    console.error(`Curated file not found: ${CURATED_FILE}`);
    process.exit(1);
  }
  const raw = JSON.parse(readFileSync(CURATED_FILE, "utf8"));
  const list = Array.isArray(raw) ? raw : raw.colleges || [];
  if (!list.length) {
    console.error("Curated file has no colleges.");
    process.exit(1);
  }
  return list.map((c) => {
    const feeRupees = toRupees(c.feeL);
    return {
      slug: slugify(c.id || c.name),
      name: c.name,
      city: c.city || null,
      district: c.district || null,
      state: c.state || null,
      type: c.type || null,
      exam_accepted: splitList(c.exams),
      status: "check_official",
      annual_fee_min: feeRupees,
      annual_fee_max: feeRupees,
      hostel_fee_est: null,
      category_support: [],
      tfw_available: false,
      scholarship_friendly: false,
      official_url: c.link || null,
      is_curated: true,
      meta: c,
    };
  });
}

/* ---------- extra (AICTE / Kaggle style) rows ---------- */

const ENGINEERING_RE = /engineer|technology|technical|polytechnic|b\.?\s?tech|m\.?\s?tech/i;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  if (!rows.length) return [];
  const header = rows.shift().map((h) => h.trim().toLowerCase());
  return rows
    .filter((r) => r.some((v) => v.trim() !== ""))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()])));
}

function first(obj, keys) {
  for (const k of keys) {
    if (obj[k] != null && String(obj[k]).trim() !== "") return obj[k];
  }
  return null;
}

function parseFee(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = String(value).replace(/,/g, "");
  const match = text.match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  let n = Number(match[0]);
  if (!Number.isFinite(n)) return null;
  if (/lakh|lac/i.test(text)) n *= 100000;
  else if (/\bk\b/i.test(text)) n *= 1000;
  // Treat very small numbers as lakh (some datasets store fee in lakhs).
  if (n > 0 && n < 100) n *= 100000;
  return Math.round(n);
}

function guessType(row, name) {
  const combined = [
    row.type,
    row.ownership,
    row.management,
    row.category,
    row.college_type,
    name,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  if (/private|self[- ]?financ|deemed|trust|society/.test(combined)) return "Private";
  if (/government|govt|public|state|central|municipal/.test(combined)) return "Government";
  return row.type || null;
}

function extraRows(file) {
  const abs = resolve(ROOT, file);
  if (!existsSync(abs)) {
    console.error(`Extra file not found: ${abs}`);
    process.exit(1);
  }
  const text = readFileSync(abs, "utf8");
  let records;
  if (extname(abs).toLowerCase() === ".csv") {
    records = parseCsv(text);
  } else {
    const parsed = JSON.parse(text);
    records = Array.isArray(parsed) ? parsed : parsed.colleges || parsed.data || [];
  }
  const rows = [];
  let skipped = 0;
  const seen = new Set();
  for (const rec of records) {
    if (!rec || typeof rec !== "object") continue;
    const name = first(rec, ["name", "college_name", "college", "institute_name", "institution_name"]);
    if (!name) {
      skipped++;
      continue;
    }
    const searchBlob = [
      name,
      first(rec, ["type", "ownership", "college_type", "category", "courses", "stream", "degree"]),
    ]
      .filter(Boolean)
      .join(" ");
    if (!ENGINEERING_RE.test(String(searchBlob))) {
      skipped++;
      continue;
    }
    const city = first(rec, ["city", "district", "location"]);
    const state = first(rec, ["state", "state_name"]);
    const district = first(rec, ["district", "city"]);
    const fee =
      parseFee(first(rec, ["annual_fee", "fee", "fees", "tuition_fee", "annual_fee_min", "course_fee"])) ??
      parseFee(first(rec, ["fee_min", "min_fee"]));
    const feeMax =
      parseFee(first(rec, ["annual_fee_max", "fee_max", "max_fee"])) ?? fee;
    const slug = slugify(first(rec, ["slug", "id"]) || `${name}-${city || ""}-${state || ""}`);
    if (!slug || seen.has(slug)) {
      skipped++;
      continue;
    }
    seen.add(slug);
    rows.push({
      slug,
      name: String(name),
      city: city ? String(city) : null,
      district: district ? String(district) : null,
      state: state ? String(state) : null,
      type: guessType(rec, String(name)),
      exam_accepted: splitList(first(rec, ["exam_accepted", "exams", "entrance_exam", "entrance_exams"])),
      status: "check_official",
      annual_fee_min: fee,
      annual_fee_max: feeMax,
      hostel_fee_est: parseFee(first(rec, ["hostel_fee", "hostel_fee_est", "hostel"])),
      category_support: [],
      tfw_available: false,
      scholarship_friendly: false,
      official_url: first(rec, ["official_url", "website", "url", "link"]),
      is_curated: false,
      meta: rec,
    });
  }
  console.log(`Extra file: ${rows.length} engineering rows kept, ${skipped} rows skipped.`);
  return rows;
}

/* ---------- Supabase write ---------- */

function authHeaders() {
  const headers = {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    "Content-Type": "application/json",
    Prefer: "resolution=merge-duplicates,return=minimal",
  };
  // New sb_secret_ keys are not JWTs and must only go on the apikey header.
  // Legacy service_role keys are JWTs and also work on Authorization: Bearer.
  if (SUPABASE_SERVICE_ROLE_KEY.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`;
  }
  return headers;
}

async function upsertBatch(rows, label) {
  const url = `${SUPABASE_URL}/rest/v1/${TABLE}?on_conflict=slug`;
  const res = await fetch(url, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const body = await res.text();
    let hint = "";
    if (res.status === 401 || /invalid api key/i.test(body)) {
      hint =
        " Hint: paste the full secret key (sb_secret_... or legacy service_role JWT) from the same project as SUPABASE_URL. Do not use the publishable key.";
    }
    throw new Error(`${label} failed (${res.status}): ${body.slice(0, 400)}${hint}`);
  }
}

async function writeAll(rows, label) {
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await upsertBatch(batch, `${label} batch ${i / BATCH + 1}`);
    console.log(`${label}: wrote ${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
  }
}

/* ---------- main ---------- */

async function main() {
  const curated = curatedRows();
  console.log(`Curated rows: ${curated.length}`);
  const extras = EXTRA_FILE ? extraRows(EXTRA_FILE) : [];
  console.log(`Extra rows: ${extras.length}`);

  if (DRY_RUN) {
    console.log("Dry run. Sample curated row:");
    console.log(JSON.stringify(curated[0], null, 2).slice(0, 900));
    if (extras.length) {
      console.log("Sample extra row:");
      console.log(JSON.stringify(extras[0], null, 2).slice(0, 900));
    }
    console.log(`Would upsert ${curated.length + extras.length} rows to ${SUPABASE_URL || "<SUPABASE_URL>"}/${TABLE}.`);
    return;
  }

  await writeAll(curated, "Curated");
  if (extras.length) await writeAll(extras, "Extra");
  console.log(`Done. Upserted ${curated.length} curated and ${extras.length} extra rows.`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
