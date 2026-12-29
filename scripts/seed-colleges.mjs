#!/usr/bin/env node
/**
 * PCMC Compass — seed script for the Supabase `colleges` table.
 *
 * Step 1: Upsert all 138 curated colleges from site/colleges.json with is_curated = true.
 *         The original record is stored in `meta` exactly as it is.
 * Step 2 (optional): Add engineering/technical colleges from:
 *         --source api     AICTE-sourced Indian Colleges dataset
 *                          (https://indian-colleges-list.vercel.app/api/institutions), fetched
 *                          state by state so every row gets the correct state.
 *         --extra <file>   a local JSON/CSV snapshot of the same kind of data.
 *         Rows are deduplicated against the curated 138 and each other, written in
 *         batches of 500 with retries, and saved with is_curated = false.
 *
 * Secrets: reads SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the shell or from a
 * local `.env` file in the project root. The service role key is a secret. Never put
 * it in website files.
 *
 * Usage:
 *   node scripts/seed-colleges.mjs --source api
 *   node scripts/seed-colleges.mjs --extra local-snapshot.json
 *   node scripts/seed-colleges.mjs --dry-run --source api
 *
 * Options:
 *   --curated <file>   curated JSON (default: site/colleges.json)
 *   --extra <file>     local .json or .csv of extra colleges
 *   --source api       fetch the all-India dataset from the public API
 *   --cache <file>     cache file for the fetched dataset (default: .cache/aicte-institutions.json)
 *   --refresh          ignore the cache and download again
 *   --dry-run          build and print the rows, do not write to Supabase
 *   --batch <n>        batch size (default 500)
 */

import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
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

/* ---------- load .env (never printed) ---------- */

function loadEnvFile() {
  const envPath = resolve(ROOT, ".env");
  if (!existsSync(envPath)) return;
  const text = readFileSync(envPath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] == null) process.env[key] = value;
  }
}
loadEnvFile();

const DRY_RUN = flag("--dry-run");
const BATCH = Math.max(1, Number(opt("--batch", "500")) || 500);
const CURATED_FILE = resolve(ROOT, opt("--curated", "site/colleges.json"));
const EXTRA_FILE = opt("--extra", "");
const USE_API = opt("--source", "") === "api";
const CACHE_FILE = resolve(ROOT, opt("--cache", ".cache/aicte-institutions.json"));
const TABLE = "colleges";
const API_BASE = "https://indian-colleges-list.vercel.app";
const PAGE_RETRIES = 3;
const BATCH_RETRIES = 3;

const SUPABASE_URL = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

if (!DRY_RUN) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
    console.error("Set both in the shell or in a .env file in the project root, or use --dry-run.");
    process.exit(1);
  }
  if (SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_publishable_")) {
    console.error("That is the publishable key. Use the secret key (starts with sb_secret_) or the legacy service_role key.");
    process.exit(1);
  }
}

/* ---------- small helpers ---------- */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const slugify = (text) =>
  String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);

const normName = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/\b(the|of|and|for)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "")
    .trim();

function titleCase(text) {
  const small = new Set(["of", "and", "for", "the", "at", "in", "on", "to"]);
  return String(text || "")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, i) => {
      if (/^[a-z]\.([a-z]\.)+$/.test(word)) return word.toUpperCase(); // b.r. -> B.R.
      const match = word.match(/^([^\p{L}\p{N}]*)(.*)$/u);
      const lead = match ? match[1] : "";
      const core = match ? match[2] : word;
      if (!core) return word; // punctuation only (e.g. "-")
      if (i > 0 && small.has(core)) return lead + core;
      return lead + core.charAt(0).toUpperCase() + core.slice(1);
    })
    .join(" ");
}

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

/* ---------- curated rows (the 138 entries) ---------- */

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
      // Heuristic: government colleges are assumed TFW/scholarship friendly.
      // The UI tells students to verify on the official site.
      tfw_available: c.type === "Government",
      scholarship_friendly: c.type === "Government",
      official_url: c.link || null,
      is_curated: true,
      meta: c,
    };
  });
}

/* ---------- public AICTE-sourced dataset ---------- */

async function fetchJsonWithRetry(url, label) {
  let lastErr;
  for (let attempt = 0; attempt < PAGE_RETRIES; attempt++) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 45000);
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: { Accept: "application/json", "User-Agent": "PCMCCompassSeed/1.0" },
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await sleep(1000 * (attempt + 1));
    }
  }
  throw new Error(`${label} failed: ${lastErr?.message || lastErr}`);
}

async function fetchApiDataset() {
  if (!flag("--refresh") && existsSync(CACHE_FILE)) {
    try {
      const cached = JSON.parse(readFileSync(CACHE_FILE, "utf8"));
      if (Array.isArray(cached) && cached.length > 0) {
        console.log(`Using cached dataset: ${cached.length} institutions (${CACHE_FILE}).`);
        return cached;
      }
    } catch {
      /* ignore broken cache and fetch again */
    }
  }

  console.log("Fetching state list from indian-colleges-list.vercel.app …");
  let states = [];
  try {
    const payload = await fetchJsonWithRetry(`${API_BASE}/api/institutions/states`, "state list");
    states = payload.states || [];
  } catch (err) {
    console.warn(err.message);
  }

  const records = [];
  if (states.length > 0) {
    for (let i = 0; i < states.length; i++) {
      const st = states[i];
      process.stdout.write(`  [${i + 1}/${states.length}] ${st.name} … `);
      try {
        const payload = await fetchJsonWithRetry(
          `${API_BASE}/api/institutions/states/${encodeURIComponent(st.slug)}`,
          `state ${st.name}`
        );
        const list = Array.isArray(payload.data) ? payload.data : [];
        for (const rec of list) records.push({ ...rec, state: rec.state || payload.state || st.name });
        console.log(`${list.length} rows`);
      } catch (err) {
        console.log(`skipped (${err.message})`);
      }
      await sleep(120);
    }
  }

  if (records.length === 0) {
    console.log("State-by-state fetch returned nothing. Trying the single all-India endpoint …");
    const payload = await fetchJsonWithRetry(`${API_BASE}/api/institutions`, "all-India dataset");
    for (const rec of Array.isArray(payload.data) ? payload.data : []) records.push(rec);
    console.log(`Fetched ${records.length} rows from the single endpoint.`);
  } else {
    console.log(`Fetched ${records.length} rows across ${states.length} states/UTs.`);
  }

  if (records.length > 0) {
    try {
      mkdirSync(dirname(CACHE_FILE), { recursive: true });
      writeFileSync(CACHE_FILE, JSON.stringify(records));
      console.log(`Saved dataset cache: ${CACHE_FILE}`);
    } catch {
      /* cache is optional */
    }
  }
  return records;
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
  if (n > 0 && n < 100) n *= 100000;
  return Math.round(n);
}

function guessType(row, name) {
  const raw = String(row.institution_type || row.type || row.ownership || row.management || row.college_type || "").toLowerCase();
  const combined = [raw, row.category, name].filter(Boolean).join(" ").toLowerCase();
  if (/private|self[- ]?financ|deemed.*pvt|state private/.test(combined)) return "Private";
  if (raw) {
    if (/government|govt|university|public|central/.test(raw)) return "Government";
  }
  if (/^government|^govt/.test(String(name || "").toLowerCase())) return "Government";
  return row.type || null;
}

function isEngineeringRecord(rec) {
  const programmes = Array.isArray(rec.programmes) ? rec.programmes : [];
  if (programmes.length) {
    return programmes.some((p) => ENGINEERING_RE.test(String(p?.programme || "")));
  }
  const blob = [
    rec.institute_name || rec.name,
    rec.type,
    rec.ownership,
    rec.college_type,
    rec.category,
    rec.courses,
    rec.stream,
    rec.degree,
  ]
    .filter(Boolean)
    .join(" ");
  return ENGINEERING_RE.test(String(blob));
}

// Repair common AICTE name problems: serial numbers, lowercase after commas, lowercase dotted initials.
function cleanCollegeName(raw) {
  let text = String(raw || "").trim().replace(/\s+/g, " ");
  if (!text) return text;
  const parts = text.split(",").map((x) => x.trim()).filter(Boolean);
  // Drop a leading serial code like "122," only when a real name follows.
  if (parts.length > 1 && /^\d{1,4}[.)]?$/.test(parts[0])) parts.shift();
  const fixed = parts.map((part) =>
    part
      .replace(/(^|[\s\-\/(])([a-z])/g, (m, pre, ch) => pre + ch.toUpperCase())
      .replace(/\b([a-z])\.(?=[a-z]\.)/gi, (m, ch) => ch.toUpperCase() + ".")
      .replace(/\b([a-z])\.(\s|$)/g, (m, ch, tail) => ch.toUpperCase() + "." + tail)
  );
  return fixed.join(", ");
}

// Derive stream ids from course names. Keep in sync with site/script.js and scripts/backfill-streams.mjs.
function streamsForCourse(name) {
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

function deriveStreamsFromCourses(courses) {
  const out = new Set();
  for (const c of Array.isArray(courses) ? courses : []) {
    const name = typeof c === "string" ? c : c?.name || "";
    for (const id of streamsForCourse(name)) out.add(id);
  }
  return [...out];
}

function recordToRow(rec, stateNameFromPayload) {
  const name = first(rec, ["name", "college_name", "college", "institute_name", "institution_name"]);
  if (!name) return null;
  if (!isEngineeringRecord(rec)) return null;

  const rawState = first(rec, ["state", "state_name"]) || stateNameFromPayload;
  const city = first(rec, ["city", "district", "location"]);
  const district = first(rec, ["district", "city"]);
  const fee =
    parseFee(first(rec, ["annual_fee", "fee", "fees", "tuition_fee", "annual_fee_min", "course_fee"])) ??
    parseFee(first(rec, ["fee_min", "min_fee"]));
  const feeMax = parseFee(first(rec, ["annual_fee_max", "fee_max", "max_fee"])) ?? fee;

  const rawName = String(name);
  const cleanName = /[a-z]/.test(rawName) ? cleanCollegeName(rawName) : cleanCollegeName(titleCase(rawName));
  const cleanCity = city ? titleCase(String(city)) : null;
  const cleanDistrict = district ? titleCase(String(district)) : null;
  const cleanState = rawState ? titleCase(String(rawState)) : null;

  const baseSlug = slugify(cleanName) || "college";
  const placeSlug = slugify([cleanCity, cleanState].filter(Boolean).join("-"));
  const aicteId = first(rec, ["aicte_id", "id", "slug"]);
  const slug = [baseSlug, placeSlug, aicteId ? slugify(String(aicteId)) : ""].filter(Boolean).join("-").slice(0, 120);

  // Richer meta: keep every useful AICTE field (courses, degree level, approved intake).
  const programmeNames = Array.isArray(rec.programmes)
    ? [...new Set(rec.programmes.map((p) => String(p?.programme || "").trim()).filter(Boolean))]
    : [];
  const levelLabel = (raw) => {
    const u = String(raw || "").trim().toUpperCase();
    if (u === "UNDER GRADUATE" || u === "UG") return "UG";
    if (u === "POST GRADUATE" || u === "PG") return "PG";
    if (u === "DIPLOMA") return "Diploma";
    if (!u) return "";
    return titleCase(String(raw));
  };
  const courseMap = new Map();
  let ugSeats = 0;
  let pgSeats = 0;
  let diplomaSeats = 0;
  for (const p of Array.isArray(rec.programmes) ? rec.programmes : []) {
    const rawCourse = String(p?.course || "").trim();
    const prog = String(p?.programme || "").toUpperCase();
    if (!rawCourse || rawCourse === "1st Shift" || !/ENGINEERING|TECHNOLOGY|ARCHITECTURE|PLANNING|COMPUTER|DESIGN/.test(prog)) continue;
    const level = levelLabel(p?.level);
    const intake = Number(String(p?.intake ?? "").replace(/[^0-9.]/g, ""));
    const n = Number.isFinite(intake) && intake > 0 ? intake : 0;
    if (level === "UG") ugSeats += n;
    else if (level === "PG") pgSeats += n;
    else if (level === "Diploma") diplomaSeats += n;
    const courseName = /[a-z]/.test(rawCourse) ? rawCourse : titleCase(rawCourse.replace(/\s+/g, " "));
    const key = `${courseName}|${level}`;
    const prev = courseMap.get(key);
    if (prev) prev.intake = (prev.intake || 0) + n;
    else courseMap.set(key, { name: courseName, level, intake: n || null });
  }
  const levelOrder = { UG: 0, PG: 1, Diploma: 2, Integrated: 3 };
  const courses = [...courseMap.values()]
    .sort((a, b) => (levelOrder[a.level] ?? 9) - (levelOrder[b.level] ?? 9) || (b.intake || 0) - (a.intake || 0))
    .slice(0, 30);
  const levels = [...new Set(courses.map((c) => c.level).filter(Boolean))];
  const streams = deriveStreamsFromCourses(courses);
  const seats = {};
  if (ugSeats > 0) seats.ug = ugSeats;
  if (pgSeats > 0) seats.pg = pgSeats;
  if (diplomaSeats > 0) seats.diploma = diplomaSeats;
  const meta = {
    source: Array.isArray(rec.programmes) || rec.aicte_id ? "aicte" : "extra",
    source_note: "AICTE approved institutes dataset (Oct 2025)",
    aicte_id: rec.aicte_id ?? null,
    address: rec.address ?? null,
    institution_type: rec.institution_type ?? rec.type ?? null,
    women: rec.women ?? null,
    minority: rec.minority ?? null,
    university: rec.university ?? null,
    programmes: programmeNames,
    courses,
    levels,
    streams,
    seats,
  };

  const collegeType = guessType(rec, String(name));
  const isGovt = collegeType === "Government";
  return {
    slug,
    name: cleanName,
    city: cleanCity,
    district: cleanDistrict,
    state: cleanState,
    type: collegeType,
    exam_accepted: splitList(first(rec, ["exam_accepted", "exams", "entrance_exam", "entrance_exams"])),
    status: "check_official",
    annual_fee_min: fee,
    annual_fee_max: feeMax,
    hostel_fee_est: parseFee(first(rec, ["hostel_fee", "hostel_fee_est", "hostel"])),
    category_support: [],
    // Heuristic: government colleges are assumed TFW/scholarship friendly.
    tfw_available: isGovt,
    scholarship_friendly: isGovt,
    official_url: first(rec, ["official_url", "website", "url", "link"]),
    is_curated: false,
    meta,
  };
}

function extraRowsFromFile(file) {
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
    records = Array.isArray(parsed) ? parsed : parsed.data || parsed.colleges || [];
  }
  const rows = [];
  for (const rec of records) {
    if (!rec || typeof rec !== "object") continue;
    const row = recordToRow(rec);
    if (row) rows.push(row);
  }
  return rows;
}

/* ---------- dedupe + clean extra rows ---------- */

function buildExtraRows(records, sourceLabel) {
  const curated = curatedRows();
  const curatedSlugs = new Set(curated.map((r) => r.slug));
  const curatedNames = new Set(curated.map((r) => `${normName(r.name)}|${normName(r.state || "")}`));

  const seenSlugs = new Set(curatedSlugs);
  const rows = [];
  let skipped = 0;
  let duplicate = 0;

  for (const rec of records) {
    if (!rec || typeof rec !== "object") {
      skipped++;
      continue;
    }
    const row = recordToRow(rec, rec.state);
    if (!row) {
      skipped++;
      continue;
    }
    // Deduplicate against the curated 138 by normalized name + state, or by slug.
    const key = `${normName(row.name)}|${normName(row.state || "")}`;
    if (curatedNames.has(key) || curatedSlugs.has(row.slug)) {
      duplicate++;
      continue;
    }
    if (seenSlugs.has(row.slug)) {
      // Same college listed again (same name/place). Skip the repeat.
      duplicate++;
      continue;
    }
    seenSlugs.add(row.slug);
    rows.push(row);
  }
  console.log(
    `${sourceLabel}: ${rows.length} engineering/technical rows kept, ${duplicate} duplicates skipped, ${skipped} non-engineering/invalid skipped.`
  );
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
  let lastErr;
  for (let attempt = 0; attempt < BATCH_RETRIES; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(rows),
      });
      if (res.ok) return;
      const body = await res.text();
      if (res.status === 401) {
        throw new Error(
          `${label} failed (401): ${body.slice(0, 300)}. Hint: use the secret key (sb_secret_... or legacy service_role) from the same project as SUPABASE_URL.`
        );
      }
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`${label} failed (${res.status}): ${body.slice(0, 200)}`);
        await sleep(1500 * (attempt + 1));
        continue;
      }
      throw new Error(`${label} failed (${res.status}): ${body.slice(0, 300)}`);
    } catch (err) {
      if (String(err.message).includes("(401)")) throw err;
      lastErr = err;
      await sleep(1500 * (attempt + 1));
    }
  }
  throw lastErr;
}

async function writeAll(rows, label) {
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    await upsertBatch(batch, `${label} batch ${Math.floor(i / BATCH) + 1}`);
    console.log(`${label}: wrote ${Math.min(i + BATCH, rows.length)} / ${rows.length}`);
    if (i + BATCH < rows.length) await sleep(200);
  }
}

async function countTable(filter = "") {
  const url = `${SUPABASE_URL}/rest/v1/${TABLE}?select=id${filter ? "&" + filter : ""}`;
  const res = await fetch(url, {
    method: "HEAD",
    headers: { apikey: SUPABASE_SERVICE_ROLE_KEY, Prefer: "count=exact" },
  });
  const range = res.headers.get("content-range") || "";
  const total = Number(range.split("/").pop());
  return Number.isFinite(total) ? total : null;
}

/* ---------- main ---------- */

async function main() {
  const curated = curatedRows();
  console.log(`Curated rows: ${curated.length}`);

  let extras = [];
  if (USE_API) {
    const records = await fetchApiDataset();
    extras = buildExtraRows(records, "AICTE dataset");
  }
  if (EXTRA_FILE) {
    const fileRows = extraRowsFromFile(EXTRA_FILE);
    console.log(`Extra file: ${fileRows.length} engineering rows kept.`);
    extras = extras.concat(fileRows);
  }

  if (DRY_RUN) {
    console.log(`Dry run: ${curated.length} curated + ${extras.length} extra = ${curated.length + extras.length} rows would be written.`);
    if (curated[0]) console.log("Sample curated row:\n" + JSON.stringify(curated[0], null, 2).slice(0, 700));
    if (extras[0]) console.log("Sample extra row:\n" + JSON.stringify(extras[0], null, 2).slice(0, 700));
    return;
  }

  await writeAll(curated, "Curated");
  if (extras.length) await writeAll(extras, "Extra");

  const total = await countTable();
  const curatedCount = await countTable("is_curated=eq.true");
  const importedCount = await countTable("is_curated=eq.false");
  console.log(`Done. Upserted ${curated.length} curated and ${extras.length} extra rows.`);
  console.log(`Colleges table now has: total=${total ?? "?"} (curated=${curatedCount ?? "?"}, imported=${importedCount ?? "?"}).`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
