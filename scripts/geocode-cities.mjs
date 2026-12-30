#!/usr/bin/env node
/**
 * Geocode distinct (city, state) pairs from the Supabase `colleges` table using
 * Nominatim (OpenStreetMap, free, no API key). Writes site/data/city_coords.json
 * as { "City|State": { lat, lng } }.
 *
 * Usage:
 *   node scripts/geocode-cities.mjs            # resume; skip already cached
 *   node scripts/geocode-cities.mjs --refresh  # redo all
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = resolve(ROOT, "site/data/city_coords.json");
const ENV_PATH = resolve(ROOT, ".env");

function loadEnv() {
  if (!existsSync(ENV_PATH)) return;
  const text = readFileSync(ENV_PATH, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 1) continue;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (process.env[key] == null) process.env[key] = val;
  }
}
loadEnv();

const args = process.argv.slice(2);
const REFRESH = args.includes("--refresh");
const SUPABASE_URL = (process.env.SUPABASE_URL || "https://dwpafsdjzfbereljsgon.supabase.co").trim().replace(/\/+$/, "");
const KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "sb_publishable_Rbfr0nBG3M7UgIs5WjyhDw_U3TZq86u").trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchDistinctCities() {
  // Paginate through colleges selecting city,state.
  const seen = new Set();
  const pairs = [];
  let offset = 0;
  const limit = 1000;
  while (true) {
    const url = `${SUPABASE_URL}/rest/v1/colleges?select=city,state&limit=${limit}&offset=${offset}`;
    const res = await fetch(url, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
    if (!res.ok) throw new Error(`fetch colleges ${res.status}: ${await res.text()}`);
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) break;
    for (const r of rows) {
      const city = (r.city || "").trim();
      const state = (r.state || "").trim();
      if (!city || !state) continue;
      const k = `${city}|${state}`;
      if (seen.has(k)) continue;
      seen.add(k);
      pairs.push({ city, state });
    }
    offset += rows.length;
    if (rows.length < limit) break;
  }
  return pairs;
}

async function geocodeOne(city, state) {
  const q = encodeURIComponent(`${city}, ${state}, India`);
  const url = `https://nominatim.openstreetmap.org/search?q=${q}&format=json&limit=1&countrycodes=in`;
  const res = await fetch(url, { headers: { "User-Agent": "pcmc-compass-geocoder/1.0 (ritvikkunjur@gmail.com)", Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) return null;
  const lat = Number(data[0].lat);
  const lng = Number(data[0].lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

async function main() {
  mkdirSync(dirname(OUT), { recursive: true });
  let cache = {};
  if (existsSync(OUT) && !REFRESH) {
    try { cache = JSON.parse(readFileSync(OUT, "utf8")); } catch { cache = {}; }
  }
  console.log("Fetching distinct cities from Supabase…");
  const pairs = await fetchDistinctCities();
  console.log(`Distinct city/state pairs: ${pairs.length}. Cached: ${Object.keys(cache).length}.`);

  let done = 0, found = 0, missing = 0;
  for (const { city, state } of pairs) {
    const key = `${city}|${state}`;
    if (cache[key] && !REFRESH) { done++; continue; }
    try {
      const r = await geocodeOne(city, state);
      if (r) { cache[key] = r; found++; }
      else { cache[key] = null; missing++; }
    } catch (e) {
      console.warn(`  fail ${key}: ${e.message}`);
      cache[key] = null; missing++;
    }
    done++;
    if (done % 25 === 0) {
      writeFileSync(OUT, JSON.stringify(cache));
      console.log(`  progress ${done}/${pairs.length} (found ${found}, missing ${missing})`);
    }
    await sleep(1100); // Nominatim policy: max 1 req/sec
  }
  writeFileSync(OUT, JSON.stringify(cache));
  const nonNull = Object.values(cache).filter(Boolean).length;
  console.log(`Done. ${nonNull}/${Object.keys(cache).length} cities geocoded. Written ${OUT}.`);
}

main().catch((e) => { console.error(e.message || e); process.exit(1); });
