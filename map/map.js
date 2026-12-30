import { translate } from "../i18n.js?v=14";

const LANG_KEY = "pcmc-compass-lang";
const SAVED_KEY = "pcmc-compass-saved";
const COORDS_URL = "../data/city_coords.json";
const CURATED_URL = "../colleges.json";
const SUPABASE_URL = "https://dwpafsdjzfbereljsgon.supabase.co";
const SUPABASE_ANON = "sb_publishable_Rbfr0nBG3M7UgIs5WjyhDw_U3TZq86u";

const $ = (sel) => document.querySelector(sel);

let lang = localStorage.getItem(LANG_KEY) || "en";
function t(key, vars) { return translate(lang, key, vars); }

const stateCentroids = {
  "Andhra Pradesh": [15.9129, 79.74],
  "Arunachal Pradesh": [28.218, 94.7278],
  Assam: [26.2006, 92.9376],
  Bihar: [25.0961, 85.3131],
  Chhattisgarh: [21.2787, 81.8661],
  Goa: [15.2993, 74.124],
  Gujarat: [22.2587, 71.1924],
  Haryana: [29.0588, 76.0856],
  "Himachal Pradesh": [31.1048, 77.1734],
  "Jammu and Kashmir": [33.7782, 76.5762],
  Jharkhand: [23.6102, 85.2799],
  Karnataka: [15.3173, 75.7139],
  Kerala: [10.8505, 76.2711],
  "Madhya Pradesh": [22.9734, 78.6569],
  Maharashtra: [19.7515, 75.7139],
  Manipur: [24.6637, 93.9063],
  Meghalaya: [25.467, 91.3662],
  Mizoram: [23.1645, 92.9376],
  Nagaland: [26.1584, 94.5624],
  Odisha: [20.9517, 85.0985],
  Punjab: [31.1471, 75.3412],
  Rajasthan: [27.0238, 74.2179],
  Sikkim: [27.533, 88.5122],
  "Tamil Nadu": [11.1271, 78.6569],
  Telangana: [18.1124, 79.0193],
  Tripura: [23.9408, 91.9882],
  "Uttar Pradesh": [26.8467, 80.9462],
  Uttarakhand: [30.0668, 79.0193],
  "West Bengal": [22.9868, 87.855],
  Delhi: [28.7041, 77.1025],
  Chandigarh: [30.7333, 76.7794],
  "Puducherry": [11.9416, 79.8083],
  Ladakh: [34.1526, 77.577],
  "Jammu & Kashmir": [33.7782, 76.5762],
};

function feeBandRupees(band) {
  // returns [min,max] in rupees or null
  if (band === "u25k") return [0, 25000];
  if (band === "25k-1l") return [25001, 100000];
  if (band === "1l-3l") return [100001, 300000];
  if (band === "3l+") return [300001, Infinity];
  return null;
}

let map, clusterLayer, aicteLayer;
let allColleges = []; // normalized
let filtered = [];
let coords = {};
function loadSavedSet() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
    const list = Array.isArray(raw?.college) ? raw.college : [];
    return new Set(list.map(String));
  } catch {
    return new Set();
  }
}
let saved = loadSavedSet();

function normalizeCurated(list) {
  return list.map((c) => {
    const feeL = c.feeL != null ? Number(c.feeL) : null;
    const fee = feeL != null ? Math.round(feeL * 100000) : (c.annual_fee_min || null);
    return {
      id: c.id || c.slug,
      name: c.name,
      city: c.city || "",
      state: c.state || "",
      type: c.cat || c.type || "",
      typeGroup: collegeTypeGroup(c.cat || c.type || ""),
      fee,
      streams: Array.isArray(c.streams) ? c.streams : [],
      exams: Array.isArray(c.exams) ? c.exams : [],
      link: c.link || "",
      curated: true,
      meta: c,
    };
  });
}

function collegeTypeGroup(t) {
  const s = String(t || "").toLowerCase();
  if (/iit|nit|iiit|gfti|govt|government/i.test(s) && /iit|nit|iiit|gfti/i.test(s)) return "govt-top";
  if (/government|govt/i.test(s)) return "state";
  // heuristic: curated 'cat' values: IIT, NIT, IIIT, Government, Private, Autonomous
  if (/iit/i.test(s) || /nit/i.test(s) || /iiit/i.test(s) || /gfti/i.test(s)) return "govt-top";
  if (/autonomous/i.test(s)) return "autonomous";
  if (/private|deemed/i.test(s)) return "private";
  if (/government|govt|state/i.test(s)) return "state";
  return "private";
}

function normalizeAicte(row) {
  const meta = row.meta || {};
  const streams = Array.isArray(meta.streams) ? meta.streams : [];
  const fee = row.annual_fee_min != null ? Number(row.annual_fee_min) : null;
  return {
    id: row.slug || row.id,
    name: row.name,
    city: row.city || "",
    state: row.state || "",
    type: row.type || "Private",
    typeGroup: aicteTypeGroup(row.type),
    fee,
    streams,
    exams: Array.isArray(row.exam_accepted) ? row.exam_accepted : [],
    link: row.official_url || "",
    curated: false,
    meta: row,
  };
}

function aicteTypeGroup(t) {
  const s = String(t || "").toLowerCase();
  if (/government|govt/i.test(s)) return "state";
  if (/autonomous/i.test(s)) return "autonomous";
  return "private";
}

function getCoords(c) {
  const key = `${c.city}|${c.state}`;
  if (coords[key]) return coords[key];
  // try city-only match
  for (const k of Object.keys(coords)) {
    if (k.split("|")[0].toLowerCase() === c.city.toLowerCase() && coords[k]) return coords[k];
  }
  const cen = stateCentroids[c.state];
  if (cen) return { lat: cen[0], lng: cen[1], approx: true };
  return null;
}

async function loadCoords() {
  try {
    const res = await fetch(COORDS_URL);
    coords = await res.json();
  } catch (e) {
    coords = {};
  }
}

async function loadCurated() {
  const res = await fetch(CURATED_URL);
  const data = await res.json();
  const list = Array.isArray(data) ? data : data.colleges || [];
  return normalizeCurated(list);
}

async function loadAicte() {
  // cache in localStorage for 24h
  const cacheKey = "pcmc-map-aicte-v1";
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (cached && Date.now() - cached.ts < 24 * 3600 * 1000 && Array.isArray(cached.rows)) {
      return cached.rows.map(normalizeAicte);
    }
  } catch {}
  const rows = [];
  let offset = 0;
  const limit = 1000;
  while (true) {
    const url = `${SUPABASE_URL}/rest/v1/colleges?select=slug,name,city,state,type,annual_fee_min,annual_fee_max,official_url,is_curated,exam_accepted,meta&is_curated=eq.false&limit=${limit}&offset=${offset}`;
    const res = await fetch(url, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` } });
    if (!res.ok) break;
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    offset += batch.length;
    if (batch.length < limit) break;
  }
  try { localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), rows })); } catch {}
  return rows.map(normalizeAicte);
}

function streamOptions() {
  // collect unique streams across all colleges
  const set = new Set();
  for (const c of allColleges) for (const s of c.streams) set.add(s);
  return [...set].sort();
}

function streamLabel(id) {
  const map = {
    cse: "CSE", ai: "AI/ML", cyber: "Cyber", robotics: "Robotics", aero: "Aerospace",
    bio: "Bio", chem: "Chemical", civil: "Civil", mech: "Mechanical", energy: "Energy",
    math: "Maths", ee: "Electrical", ece: "ECE",
  };
  return map[id] || id.toUpperCase();
}

function populateStreams() {
  const sel = $("#map-stream");
  // reset to avoid duplicates when called again after AICTE load
  while (sel.options.length > 1) sel.remove(1);
  for (const s of streamOptions()) {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = streamLabel(s);
    sel.appendChild(opt);
  }
}

function populateStates() {
  const sel = $("#map-state");
  while (sel.options.length > 1) sel.remove(1);
  const states = [...new Set(allColleges.map((c) => c.state).filter(Boolean))].sort();
  for (const s of states) {
    const opt = document.createElement("option");
    opt.value = s;
    opt.textContent = s;
    sel.appendChild(opt);
  }
}

function passesFilters(c) {
  const stream = $("#map-stream").value;
  if (stream !== "all" && !c.streams.includes(stream)) return false;
  const type = $("#map-type").value;
  if (type !== "all" && c.typeGroup !== type) return false;
  const state = $("#map-state").value;
  if (state !== "all" && c.state !== state) return false;
  const feeBand = $("#map-fee").value;
  if (feeBand !== "all") {
    const range = feeBandRupees(feeBand);
    if (c.fee == null) {
      const includeUnverified = document.getElementById("include-unverified");
      if (includeUnverified && !includeUnverified.checked) return false;
    } else {
      if (c.fee < range[0] || c.fee > range[1]) return false;
    }
  }
  if ($("#map-curated-only").checked && !c.curated) return false;
  if (!$("#map-show-aicte").checked && !c.curated) return false;
  const q = ($("#map-search").value || "").trim().toLowerCase();
  if (q) {
    const blob = `${c.name} ${c.city} ${c.state}`.toLowerCase();
    if (!blob.includes(q)) return false;
  }
  return true;
}

function markerIcon(curated) {
  const color = curated ? "#0e7a57" : "#8a8f98";
  return L.divIcon({
    className: "map-pin",
    html: `<span style="display:block;width:12px;height:12px;border-radius:50%;background:${color};border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.3)"></span>`,
    iconSize: [12, 12],
    iconAnchor: [6, 6],
  });
}

function renderMarkers() {
  if (!clusterLayer) return;
  clusterLayer.clearLayers();
  if (aicteLayer) aicteLayer.clearLayers();
  const curatedMarkers = [];
  const aicteMarkers = [];
  let shown = 0;
  let noCoord = 0;
  for (const c of allColleges) {
    if (!passesFilters(c)) continue;
    const coord = getCoords(c);
    if (!coord) { noCoord++; continue; }
    shown++;
    const m = L.marker([coord.lat, coord.lng], { icon: markerIcon(c.curated) });
    m.bindPopup(popupHtml(c), { maxWidth: 260 });
    m.on("click", () => selectCollege(c));
    if (c.curated) curatedMarkers.push(m); else aicteMarkers.push(m);
  }
  // curated on top-level cluster, aicte on their own cluster
  const curatedCluster = L.markerClusterGroup({ maxClusterRadius: 40 });
  curatedCluster.addLayers(curatedMarkers);
  clusterLayer.addLayer(curatedCluster);
  if (aicteMarkers.length) {
    const aicteCluster = L.markerClusterGroup({ maxClusterRadius: 50, disableClusteringAtZoom: 12 });
    aicteCluster.addLayers(aicteMarkers);
    clusterLayer.addLayer(aicteCluster);
  }
  $("#map-count").textContent = t("mapCount", { n: shown });
  if (noCoord > 0) $("#map-note").textContent = t("mapNoCoords");
  else $("#map-note").textContent = "";
}

function popupHtml(c) {
  const fee = c.fee != null ? "₹" + c.fee.toLocaleString("en-IN") + "/yr" : "—";
  const streams = c.streams.length ? c.streams.map(streamLabel).join(", ") : "—";
  const link = c.link ? `<a href="${esc(c.link)}" target="_blank" rel="noopener">${t("mapOpenPage")}</a>` : "";
  const saveBtn = `<button type="button" data-save="${esc(c.id)}">${saved.has(String(c.id)) ? t("mapSaved") : t("mapSave")}</button>`;
  const compareBtn = `<button type="button" class="compare-toggle-btn" data-compare-toggle="${esc(c.id)}" data-compare-name="${esc(c.name)}">${lang === "hi" ? "+ तुलना" : "+ Compare"}</button>`;
  return `<div data-college-json='${JSON.stringify(c).replace(/'/g, "&#39;")}'>
    <div class="pname">${esc(c.name)}</div>
    <div class="pmeta">${esc(c.city)}, ${esc(c.state)} · ${esc(c.type || "")}</div>
    <div class="pmeta">${t("feePerYear") || "Fee/yr"}: ${fee}</div>
    <div class="pmeta">${streams}</div>
    <div class="pactions">${link}${saveBtn}${compareBtn}</div>
  </div>`;
}

function esc(s) { return String(s || "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])); }

function selectCollege(c) {
  const panel = $("#map-selected");
  panel.hidden = false;
  const fee = c.fee != null ? "₹" + c.fee.toLocaleString("en-IN") + "/yr" : "—";
  const streams = c.streams.length ? c.streams.map(streamLabel).join(", ") : "—";
  const exams = c.exams.length ? c.exams.join(", ") : "—";
  const hi = lang === "hi";
  $("#map-selected-body").innerHTML = `
    <div class="row"><strong>${hi ? "नाम" : "Name"}</strong> ${esc(c.name)}</div>
    <div class="row"><strong>${hi ? "शहर" : "City"}</strong> ${esc(c.city)}, ${esc(c.state)}</div>
    <div class="row"><strong>${hi ? "प्रकार" : "Type"}</strong> ${esc(c.type || "")}</div>
    <div class="row"><strong>${hi ? "फीस/वर्ष" : "Fee/yr"}</strong> ${fee}</div>
    <div class="row"><strong>${hi ? "स्ट्रीम" : "Streams"}</strong> ${streams}</div>
    <div class="row"><strong>${hi ? "एग्ज़ाम" : "Exams"}</strong> ${exams}</div>
    <div class="actions">
      ${c.link ? `<a class="btn btn-primary btn-sm" href="${esc(c.link)}" target="_blank" rel="noopener">${t("mapOpenPage")}</a>` : ""}
      <button class="btn btn-ghost btn-sm" id="map-save-btn" type="button">${saved.has(String(c.id)) ? t("mapSaved") : t("mapSave")}</button>
    </div>
  `;
  const btn = $("#map-save-btn");
  if (btn) btn.addEventListener("click", () => toggleSave(c.id));
}

function toggleSave(id) {
  id = String(id);
  if (saved.has(id)) saved.delete(id); else saved.add(id);
  // persist in the same shape the rest of the site uses
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
    const obj = (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {};
    obj.exam = Array.isArray(obj.exam) ? obj.exam : [];
    obj.college = [...saved];
    obj.stream = Array.isArray(obj.stream) ? obj.stream : [];
    obj.course = Array.isArray(obj.course) ? obj.course : [];
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(obj)); } catch (e) {}
  } catch {
    try { localStorage.setItem(SAVED_KEY, JSON.stringify({ exam: [], college: [...saved], stream: [], course: [] })); } catch (e) {}
  }
  renderMarkers();
  // update selected button label if present
  const b = $("#map-save-btn");
  if (b) b.textContent = saved.has(id) ? t("mapSaved") : t("mapSave");
}

// delegate popup save clicks
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-save]");
  if (btn) {
    toggleSave(btn.dataset.save);
  }
});

function setupLangToggle() {
  const btn = $("#lang-toggle");
  if (!btn) return;
  btn.textContent = lang === "en" ? "हिन्दी" : "English";
  btn.addEventListener("click", () => {
    lang = lang === "en" ? "hi" : "en";
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
    btn.textContent = lang === "en" ? "हिन्दी" : "English";
    applyLanguage();
    renderMarkers();
  });
}

function applyLanguage() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-ph]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPh);
  });
  // update static strings
  const title = $("#map-title"); if (title) title.textContent = t("mapTitle");
  const sub = $("#map-sub"); if (sub) sub.textContent = t("mapSub");
  const sidebarTitle = document.querySelector(".map-sidebar-title"); if (sidebarTitle) sidebarTitle.textContent = t("mapFilters");
}

function setupTheme() {
  const btn = $("#theme-toggle");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const cur = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("pcmc-compass-theme", next); } catch (e) {}
  });
}

async function init() {
  setupLangToggle();
  setupTheme();
  applyLanguage();

  await loadCoords();
  const curated = await loadCurated();
  allColleges = [...curated];

  // show loading
  $("#map-count").textContent = t("mapLoading");

  // load AICTE in background
  loadAicte().then((rows) => {
    allColleges = allColleges.concat(rows);
    populateStreams();
    populateStates();
    renderMarkers();
  }).catch(() => {
    populateStreams();
    populateStates();
    renderMarkers();
  });

  // initial render with curated only
  populateStreams();
  populateStates();

  map = L.map("map", { zoomControl: true }).setView([22.5, 78.9], 5);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  clusterLayer = L.layerGroup().addTo(map);

  renderMarkers();

  // filters
  ["map-stream", "map-fee", "map-type", "map-state"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("change", renderMarkers);
  });
  ["map-curated-only", "map-show-aicte"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("change", renderMarkers);
  });
  const search = $("#map-search");
  if (search) {
    let timer;
    search.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(renderMarkers, 200); });
  }
  const locate = $("#map-locate");
  if (locate) locate.addEventListener("click", () => {
    if (!navigator.geolocation) { alert("Geolocation not supported."); return; }
    locate.textContent = "Locating…";
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        map.flyTo([latitude, longitude], 9);
        L.marker([latitude, longitude]).addTo(map).bindPopup("You are here").openPopup();
        locate.textContent = "Locate me";
      },
      () => { locate.textContent = "Locate me"; alert("Could not get location."); },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });
  const reset = $("#map-reset");
  if (reset) reset.addEventListener("click", () => {
    $("#map-stream").value = "all";
    $("#map-fee").value = "all";
    $("#map-type").value = "all";
    $("#map-state").value = "all";
    $("#map-curated-only").checked = false;
    $("#map-show-aicte").checked = true;
    $("#map-search").value = "";
    renderMarkers();
  });
}

init().catch((e) => { console.error(e); $("#map-count").textContent = "Failed to load map."; });