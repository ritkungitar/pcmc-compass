import { translate } from "../i18n.js?v=14";

const LANG_KEY = "pcmc-compass-lang";
const SAVED_KEY = "pcmc-compass-saved";
const COLLEGES_URL = "../colleges.json";

const $ = (sel) => document.querySelector(sel);

let lang = localStorage.getItem(LANG_KEY) || "en";
function t(key, vars) { return translate(lang, key, vars); }
function isHi(){ return lang === "hi"; }

function esc(s) { return String(s || "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])); }

function toast(message, kind = "info") {
  const wrap = document.getElementById("toast-wrap");
  if (!wrap) { alert(message); return; }
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => { el.remove(); }, 3200);
}

let colleges = [];
let lastResult = null;
let chanceFilter = "mine"; // { exam, score, cat, state, items: [{college, chance}] }

function hash01(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 1000) / 1000;
}

const PRED_EXAMS = {
  jeemain: { label: "JEE Main percentile", placeholder: "e.g. 98.5", min: 0, max: 100, step: 0.01, better: "high", unit: "percentile" },
  jeeadv:  { label: "JEE Advanced rank", placeholder: "e.g. 5000", min: 1, max: 50000, step: 1, better: "low", unit: "rank" },
  bitsat:  { label: "BITSAT score (out of 390)", placeholder: "e.g. 275", min: 0, max: 390, step: 1, better: "high", unit: "score" },
  kcet:    { label: "KCET rank", placeholder: "e.g. 12000", min: 1, max: 250000, step: 1, better: "low", unit: "rank" },
  comedk:  { label: "COMEDK rank", placeholder: "e.g. 15000", min: 1, max: 250000, step: 1, better: "low", unit: "rank" },
  mhtcet:  { label: "MHT-CET percentile", placeholder: "e.g. 95", min: 0, max: 100, step: 0.01, better: "high", unit: "percentile" },
  wbjee:   { label: "WBJEE rank", placeholder: "e.g. 8000", min: 1, max: 100000, step: 1, better: "low", unit: "rank" },
  viteee:  { label: "VITEEE rank", placeholder: "e.g. 25000", min: 1, max: 200000, step: 1, better: "low", unit: "rank" },
  aeee:    { label: "AEEE rank", placeholder: "e.g. 5000", min: 1, max: 50000, step: 1, better: "low", unit: "rank" },
  met:     { label: "MET rank", placeholder: "e.g. 10000", min: 1, max: 100000, step: 1, better: "low", unit: "rank" },
  keam:    { label: "KEAM rank", placeholder: "e.g. 6000", min: 1, max: 80000, step: 1, better: "low", unit: "rank" },
  tnea:    { label: "TNEA cutoff (marks)", placeholder: "e.g. 185", min: 0, max: 200, step: 0.5, better: "high", unit: "marks" },
  gujcet:  { label: "GUJCET marks", placeholder: "e.g. 85", min: 0, max: 120, step: 0.5, better: "high", unit: "marks" },
  srmjeee: { label: "SRMJEEE rank", placeholder: "e.g. 15000", min: 1, max: 100000, step: 1, better: "low", unit: "rank" },
};

function acceptsPredExam(c, key) {
  const ex = (c.exams || []).join(" ").toLowerCase();
  const name = String(c.name || "").toLowerCase();
  if (key === "jeemain") return ex.includes("jee main");
  if (key === "jeeadv") return ex.includes("jee advanced") || c.cat === "IIT";
  if (key === "bitsat") return ex.includes("bitsat") || name.startsWith("bits");
  if (key === "kcet") return ex.includes("kcet") || (c.state === "Karnataka" && c.cat !== "IIT");
  if (key === "comedk") return ex.includes("comedk") || (c.state === "Karnataka" && c.type === "Private" && c.cat !== "IIT");
  if (key === "mhtcet") return ex.includes("mht-cet") || ex.includes("mht cet") || c.state === "Maharashtra";
  if (key === "wbjee") return ex.includes("wbjee") || c.state === "West Bengal";
  if (key === "viteee") return ex.includes("viteee") || name.includes("vit");
  if (key === "aeee") return ex.includes("aeee") || name.includes("amrita");
  if (key === "met") return ex.includes("met") || name.includes("manipal");
  if (key === "keam") return ex.includes("keam") || c.state === "Kerala";
  if (key === "tnea") return ex.includes("tnea") || c.state === "Tamil Nadu";
  if (key === "gujcet") return ex.includes("gujcet") || c.state === "Gujarat";
  if (key === "srmjeee") return ex.includes("srmjeee") || name.includes("srm");
  return false;
}

function predThreshold(c, key, cat, homeState) {
  const h = hash01(c.id);
  const pkg = c.pkgL || 0;
  const sameState = homeState && homeState === c.state;
  const relaxMap = { General: 0, EWS: 1, "OBC-NCL": 1, "SC/ST": 2 };

  if (key === "jeemain") {
    if (c.cat === "IIT") return null;
    let base;
    if (c.cat === "NIT") base = 98.9 + 0.7 * h + Math.min(0.25, pkg / 60);
    else if (c.cat === "IIIT") base = 97.6 + 1.3 * h;
    else if (c.cat === "GFTI") base = 96.2 + 1.8 * h;
    else if (c.cat === "State") base = 93.5 + 4.2 * h;
    else base = 85 + 8.5 * h;
    const relaxPts = { General: 0, EWS: 0.6, "OBC-NCL": 1.4, "SC/ST": 4.0 }[cat] || 0;
    base -= relaxPts;
    if (sameState) base -= 0.4;
    return Math.max(60, Math.min(99.95, base));
  }
  if (key === "jeeadv") {
    if (c.cat !== "IIT") return null;
    let base = 1500 + 4000 * h - Math.min(1200, pkg * 50);
    const mult = { General: 1, EWS: 1.2, "OBC-NCL": 1.5, "SC/ST": 3 }[cat] || 1;
    base *= mult;
    if (sameState) base *= 1.1;
    return Math.max(100, Math.min(20000, base));
  }
  if (key === "bitsat") {
    if (!acceptsPredExam(c, "bitsat")) return null;
    let base = 205 + 110 * h;
    base -= { General: 0, EWS: 8, "OBC-NCL": 12, "SC/ST": 30 }[cat] || 0;
    return base;
  }
  if (key === "kcet") {
    if (!acceptsPredExam(c, "kcet")) return null;
    if (c.cat === "IIT" || c.cat === "NIT" || c.cat === "IIIT") return null;
    let base;
    if (c.cat === "State") base = 1500 + 6000 * h - Math.min(900, pkg * 40);
    else base = 9000 + 24000 * h - Math.min(6000, pkg * 300);
    const mult = { General: 1, EWS: 1.25, "OBC-NCL": 1.5, "SC/ST": 2.8 }[cat] || 1;
    base *= mult;
    if (sameState) base *= 1.15;
    return Math.max(200, Math.min(120000, base));
  }
  if (key === "comedk") {
    if (!acceptsPredExam(c, "comedk")) return null;
    let base = 14000 - Math.min(9000, pkg * 350) + 9000 * h;
    const mult = { General: 1, EWS: 1.25, "OBC-NCL": 1.5, "SC/ST": 2.8 }[cat] || 1;
    base *= mult;
    return Math.max(500, Math.min(80000, base));
  }
  if (key === "mhtcet") {
    if (!acceptsPredExam(c, "mhtcet")) return null;
    let base;
    if (c.cat === "State") base = 92 + 6 * h;
    else if (c.cat === "Private") base = 82 + 12 * h;
    else base = 95 + 3 * h;
    const relaxPts = { General: 0, EWS: 0.5, "OBC-NCL": 1.2, "SC/ST": 3.5 }[cat] || 0;
    base -= relaxPts;
    if (sameState) base -= 0.5;
    return Math.max(60, Math.min(99.9, base));
  }
  if (key === "wbjee") {
    if (!acceptsPredExam(c, "wbjee")) return null;
    let base = (c.cat === "State" ? 3000 : 12000) + 8000 * h - Math.min(4000, pkg * 200);
    const mult = { General: 1, EWS: 1.2, "OBC-NCL": 1.4, "SC/ST": 2.6 }[cat] || 1;
    base *= mult;
    if (sameState) base *= 1.1;
    return Math.max(200, Math.min(60000, base));
  }
  if (key === "viteee") {
    if (!acceptsPredExam(c, "viteee")) return null;
    let base = 8000 + 30000 * h - Math.min(12000, pkg * 500);
    const mult = { General: 1, EWS: 1.15, "OBC-NCL": 1.3, "SC/ST": 2.2 }[cat] || 1;
    base *= mult;
    return Math.max(1000, Math.min(80000, base));
  }
  if (key === "aeee") {
    if (!acceptsPredExam(c, "aeee")) return null;
    let base = 2000 + 8000 * h - Math.min(3000, pkg * 150);
    const mult = { General: 1, EWS: 1.15, "OBC-NCL": 1.3, "SC/ST": 2.2 }[cat] || 1;
    base *= mult;
    return Math.max(200, Math.min(25000, base));
  }
  if (key === "met") {
    if (!acceptsPredExam(c, "met")) return null;
    let base = 5000 + 20000 * h - Math.min(8000, pkg * 400);
    const mult = { General: 1, EWS: 1.15, "OBC-NCL": 1.3, "SC/ST": 2.2 }[cat] || 1;
    base *= mult;
    return Math.max(500, Math.min(50000, base));
  }
  if (key === "keam") {
    if (!acceptsPredExam(c, "keam")) return null;
    let base = 3000 + 12000 * h - Math.min(4000, pkg * 200);
    const mult = { General: 1, EWS: 1.2, "OBC-NCL": 1.4, "SC/ST": 2.5 }[cat] || 1;
    base *= mult;
    if (sameState) base *= 1.1;
    return Math.max(300, Math.min(40000, base));
  }
  if (key === "tnea") {
    if (!acceptsPredExam(c, "tnea")) return null;
    let base = (c.cat === "State" ? 180 : 150) + 25 * h - Math.min(20, pkg * 2);
    const relaxPts = { General: 0, EWS: 2, "OBC-NCL": 4, "SC/ST": 12 }[cat] || 0;
    base -= relaxPts;
    if (sameState) base += 2;
    return Math.max(100, Math.min(200, base));
  }
  if (key === "gujcet") {
    if (!acceptsPredExam(c, "gujcet")) return null;
    let base = (c.cat === "State" ? 95 : 70) + 20 * h - Math.min(15, pkg * 1.5);
    const relaxPts = { General: 0, EWS: 2, "OBC-NCL": 4, "SC/ST": 10 }[cat] || 0;
    base -= relaxPts;
    if (sameState) base += 2;
    return Math.max(40, Math.min(120, base));
  }
  if (key === "srmjeee") {
    if (!acceptsPredExam(c, "srmjeee")) return null;
    let base = 4000 + 18000 * h - Math.min(6000, pkg * 300);
    const mult = { General: 1, EWS: 1.15, "OBC-NCL": 1.3, "SC/ST": 2.2 }[cat] || 1;
    base *= mult;
    return Math.max(500, Math.min(40000, base));
  }
  return null;
}

function chanceFor(college, exam, score, cat, homeState) {
  const req = predThreshold(college, exam, cat, homeState);
  if (req == null) return null;
  const cfg = PRED_EXAMS[exam];
  let label;
  if (cfg.better === "high") {
    const margin = score - req;
    const band = exam === "bitsat" ? 15 : exam === "tnea" || exam === "gujcet" ? 4 : exam === "mhtcet" ? 0.8 : 0.8;
    label = margin >= band ? "Safe" : margin >= -band ? "Target" : "Reach";
  } else {
    const ratio = score / req;
    label = ratio <= 0.85 ? "Safe" : ratio <= 1.2 ? "Target" : "Reach";
  }
  return { label, tone: label.toLowerCase(), req };
}

function feeText(c) {
  if (c.feeL != null) return "₹" + (Math.round(c.feeL * 10) / 10) + "L/yr";
  if (c.annual_fee_min) return "₹" + Number(c.annual_fee_min).toLocaleString("en-IN") + "/yr";
  return "—";
}

async function loadColleges() {
  const res = await fetch(COLLEGES_URL);
  const data = await res.json();
  const list = Array.isArray(data) ? data : data.colleges || [];
  colleges = list.map((c) => ({
    id: c.id,
    name: c.name,
    city: c.city,
    state: c.state,
    cat: c.cat,
    type: c.type,
    exams: c.exams || [],
    feeL: c.feeL,
    annual_fee_min: c.feeMin || null,
    pkgL: c.pkgL,
    link: c.link,
  }));
}

function populateExams() {
  const sel = $("#pred-exam");
  for (const [key, cfg] of Object.entries(PRED_EXAMS)) {
    const opt = document.createElement("option");
    opt.value = key;
    opt.textContent = cfg.label;
    sel.appendChild(opt);
  }
}

function populateStates() {
  const sel = $("#pred-state");
  const states = [...new Set(colleges.map((c) => c.state))].sort();
  for (const st of states) {
    const o = document.createElement("option");
    o.value = st;
    o.textContent = st;
    sel.appendChild(o);
  }
}

async function run() {
  const exam = $("#pred-exam").value;
  const raw = parseFloat($("#pred-score").value);
  const cfg = PRED_EXAMS[exam];
  if (!Number.isFinite(raw) || raw < cfg.min || raw > cfg.max) {
    toast(`Enter a valid ${cfg.label.toLowerCase()} between ${cfg.min} and ${cfg.max}.`, "error");
    $("#pred-score").focus();
    return;
  }
  const cat = $("#pred-cat").value;
  const state = $("#pred-state").value;

  const items = [];
  for (const c of colleges) {
    if (!acceptsPredExam(c, exam)) continue;
    const ch = chanceFor(c, exam, raw, cat, state);
    if (!ch) continue;
    items.push({ college: c, chance: ch });
  }
  // sort: Safe first, then Target, then Reach; within same, fee asc then name
  const rank = { safe: 0, target: 1, reach: 2 };
  items.sort((a, b) => {
    if (rank[a.chance.tone] !== rank[b.chance.tone]) return rank[a.chance.tone] - rank[b.chance.tone];
    const fa = a.college.feeL ?? 99, fb = b.college.feeL ?? 99;
    if (fa !== fb) return fa - fb;
    return String(a.college.name).localeCompare(String(b.college.name));
  });

  lastResult = { exam, score: raw, cat, state, items };

  renderSummary();
  renderList();
  $("#pred-toolbar").hidden = items.length === 0;
  $("#pred-empty").hidden = items.length > 0;
  $("#pred-clear").hidden = false;

  // wire add-to-choices
  document.querySelectorAll("[data-add-choice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.addChoice;
      const college = colleges.find((c) => String(c.id) === String(id));
      if (!college) return;
      const chance = btn.dataset.chance || "Target";
      const examKey = btn.dataset.exam || lastResult.exam;
      const cfg = PRED_EXAMS[examKey];
      const examLabel = cfg ? cfg.label : examKey;
      let choices = [];
      try { choices = JSON.parse(localStorage.getItem("pcmc-compass-choices") || "[]"); } catch {}
      if (!Array.isArray(choices)) choices = [];
      if (choices.some((ch) => String(ch.id) === String(id))) return;
      choices.push({ id: college.id, college, exam: examLabel, branch: "", quota: "AI", note: "", chance });
      try { localStorage.setItem("pcmc-compass-choices", JSON.stringify(choices)); } catch (e) {}
      btn.textContent = "Added";
    });
  });

  // lenses + trust
  const lenses = $("#pred-lenses");
  if (lenses) lenses.hidden = items.length === 0;
  const trust = $("#pred-trust");
  if (trust) {
    trust.hidden = items.length === 0;
    try {
      const res = await fetch("../colleges.json");
      const d = await res.json();
      const v = d?.meta?.verified;
      const el = $("#pred-verified");
      if (el) el.textContent = v || "—";
    } catch {}
  }

  // update URL
  const params = new URLSearchParams({ exam, score: raw, cat, state });
  history.replaceState(null, "", "?" + params.toString());
}

function renderSummary() {
  if (!lastResult) return;
  const { exam, score, cat, state, items } = lastResult;
  const cfg = PRED_EXAMS[exam];
  let safe = 0, target = 0, reach = 0;
  for (const it of items) {
    if (it.chance.label === "Safe") safe++;
    else if (it.chance.label === "Target") target++;
    else reach++;
  }
  const valueText = exam === "jeemain" || exam === "mhtcet" || exam === "tnea" || exam === "gujcet"
    ? `${score} ${cfg.unit}` : `${score} ${cfg.unit}`;
  const box = $("#pred-result");
  box.hidden = false;
  box.innerHTML = `
    <div class="pred-summary-main">Showing chances for <strong>${esc(valueText)}</strong> · ${esc(cat)} · Home state: ${esc(state)}</div>
    <div class="pred-counts">
      <span class="chance-badge safe">${safe} ${t("predSafe")}</span>
      <span class="chance-badge target">${target} ${t("predTarget")}</span>
      <span class="chance-badge reach">${reach} ${t("predReach")}</span>
      <span class="small muted">${items.length} ${t("predCollegesAccept")}</span>
    </div>
    <p class="small muted">${t("predEstimateNote")}</p>`;
}

function renderList() {
  if (!lastResult) return;
  const container = $("#pred-list");
  let filtered = lastResult.items;
  if (chanceFilter === "mine") filtered = lastResult.items.filter((it) => it.chance.label === "Safe" || it.chance.label === "Target");
  else if (chanceFilter !== "all") filtered = lastResult.items.filter((it) => it.chance.label.toLowerCase() === chanceFilter);
  container.innerHTML = filtered.map((it) => {
    const c = it.college;
    const ch = it.chance;
    const cfg = PRED_EXAMS[lastResult.exam];
    const req = ch.req;
    const cutoffText = req != null ? (cfg.higherBetter ? `Needs ~${req} ${cfg.unit}` : `Needs rank ~${req}`) : "";
    const score = lastResult.score;
    const hi = (localStorage.getItem("pcmc-compass-lang") || "en") === "hi";
    let why = "";
    if (req != null) {
      if (cfg.higherBetter) {
        const margin = score - req;
        why = margin >= 0
          ? (hi ? `आपका स्कोर अनुमानित कटऑफ से ${margin.toFixed(1)} अधिक है।` : `Your score is ${margin.toFixed(1)} above the estimated cutoff.`)
          : (hi ? `आपका स्कोर अनुमानित कटऑफ से ${Math.abs(margin).toFixed(1)} कम है।` : `Your score is ${Math.abs(margin).toFixed(1)} below the estimated cutoff.`);
      } else {
        const ratio = score / req;
        why = ratio <= 1
          ? (hi ? `आपका रैंक अनुमानित कटऑफ के भीतर है।` : `Your rank is within the estimated cutoff.`)
          : (hi ? `आपका रैंक अनुमानित कटऑफ से अधिक है।` : `Your rank is above the estimated cutoff.`);
      }
    }
    return `<article class="pred-card" data-college-json='${esc(JSON.stringify(c))}'>
      <div class="pname">${esc(c.name)}</div>
      <div class="pmeta">${esc(c.city)}, ${esc(c.state)} · ${esc(c.cat)} · ${esc(c.type)} · Quota: ${esc(lastResult.cat)}</div>
      <div class="prow"><span>Chance</span><span class="chance ${ch.tone}">${esc(ch.label)}</span></div>
      ${cutoffText ? `<div class="prow"><span>Cutoff</span><span class="muted">${esc(cutoffText)}</span></div>` : ""}
      ${why ? `<div class="prow"><span>Why</span><span class="muted">${esc(why)}</span></div>` : ""}
      <div class="prow"><span>Fee/yr</span><span>${esc(feeText(c))}</span></div>
      <div class="prow"><span>Exams</span><span>${esc((c.exams || []).join(", "))}</span></div>
      <div class="pactions">
        ${c.link ? `<a href="${esc(c.link)}" target="_blank" rel="noopener">${t("mapOpenPage")}</a>` : ""}
        <button type="button" data-save="${esc(c.id)}">${isSaved(c.id) ? t("mapSaved") : t("mapSave")}</button>
        <button class="compare-toggle-btn" type="button" data-compare-toggle="${esc(c.id)}" data-compare-name="${esc(c.name)}">+ Compare</button>
        <button class="choice-add-btn" type="button" data-add-choice="${esc(c.id)}" data-exam="${esc(lastResult.exam)}" data-chance="${esc(ch.label)}">+ Add to Choices</button>
      </div>
    </article>`;
  }).join("");

  $("#pred-count").textContent = `${filtered.length} of ${lastResult.items.length} colleges · ${t("predSortedBy")}`;

  container.querySelectorAll("[data-save]").forEach((btn) => {
    btn.addEventListener("click", () => toggleSave(btn.dataset.save));
  });
}

function isSaved(id) {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
    const list = Array.isArray(raw?.college) ? raw.college : [];
    return list.map(String).includes(String(id));
  } catch { return false; }
}

function toggleSave(id) {
  id = String(id);
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
    const obj = (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {};
    obj.exam = Array.isArray(obj.exam) ? obj.exam : [];
    obj.college = Array.isArray(obj.college) ? obj.college.map(String) : [];
    obj.stream = Array.isArray(obj.stream) ? obj.stream : [];
    obj.course = Array.isArray(obj.course) ? obj.course : [];
    if (obj.college.includes(id)) obj.college = obj.college.filter((x) => x !== id);
    else obj.college.push(id);
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(obj)); } catch (e) {}
  } catch {}
  renderList();
}

function exportCsv() {
  if (!lastResult) return;
  const rows = [isHi()
    ? ["कॉलेज", "शहर", "राज्य", "प्रकार", "चांस", "फीस/वर्ष", "एग्ज़ाम"]
    : ["College", "City", "State", "Type", "Chance", "Fee/yr", "Exams"]];
  for (const it of lastResult.items) {
    const c = it.college;
    rows.push([c.name, c.city, c.state, c.cat, it.chance.label, feeText(c), (c.exams || []).join("; ")]);
  }
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `pcm-prediction-${lastResult.exam}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

async function shareResult() {
  if (!lastResult) return;
  const { exam, score, cat, state } = lastResult;
  const url = `${location.origin}${location.pathname}?exam=${encodeURIComponent(exam)}&score=${encodeURIComponent(score)}&cat=${encodeURIComponent(cat)}&state=${encodeURIComponent(state)}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: t("predPageTitle"), text: t("predPageSub"), url });
      return;
    } catch {}
  }
  try {
    await navigator.clipboard.writeText(url);
    toast(t("predShareDone"));
  } catch {
    prompt("Copy this link:", url);
  }
}

function saveAll() {
  if (!lastResult) return;
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
    const obj = (raw && typeof raw === "object" && !Array.isArray(raw)) ? raw : {};
    obj.exam = Array.isArray(obj.exam) ? obj.exam : [];
    obj.college = Array.isArray(obj.college) ? obj.college.map(String) : [];
    obj.stream = Array.isArray(obj.stream) ? obj.stream : [];
    obj.course = Array.isArray(obj.course) ? obj.course : [];
    const set = new Set(obj.college);
    for (const it of lastResult.items) set.add(String(it.college.id));
    obj.college = [...set];
    try { localStorage.setItem(SAVED_KEY, JSON.stringify(obj)); } catch (e) {}
    toast(t("predSavedDone"));
  } catch {}
}

function setupLangToggle() {
  const btn = $("#lang-toggle");
  if (!btn) return;
  btn.textContent = lang === "en" ? "हिन्दी" : "English";
  btn.addEventListener("click", () => {
    lang = lang === "en" ? "hi" : "en";
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
    btn.textContent = lang === "en" ? "हिन्दी" : "English";
    applyLanguage();
    if (lastResult) renderSummary();
  });
}

function applyLanguage() {
  document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
  const title = $("#pred-title"); if (title) title.textContent = t("predPageTitle");
  const sub = $("#pred-sub"); if (sub) sub.textContent = t("predPageSub");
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

  const listEl = document.getElementById("pred-list");
  if (listEl) listEl.innerHTML = "<p class=\"small muted\">Loading colleges…</p>";
  await loadColleges();
  if (listEl) listEl.innerHTML = "";
  populateExams();
  populateStates();

  const syncExam = () => {
    const cfg = PRED_EXAMS[$("#pred-exam").value];
    const label = document.getElementById("pred-score-label");
    if (label) label.textContent = cfg.label;
    const inp = document.getElementById("pred-score");
    if (inp) { inp.placeholder = cfg.placeholder; inp.min = cfg.min; inp.max = cfg.max; inp.step = cfg.step; }
  };
  document.getElementById("pred-exam").addEventListener("change", syncExam);
  syncExam();

  $("#pred-run").addEventListener("click", run);
  $("#pred-score").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); run(); } });
  $("#pred-clear").addEventListener("click", () => {
    lastResult = null;
    $("#pred-result").hidden = true;
    $("#pred-list").innerHTML = "";
    $("#pred-toolbar").hidden = true;
    $("#pred-empty").hidden = true;
    $("#pred-clear").hidden = true;
    $("#pred-score").value = "";
    history.replaceState(null, "", location.pathname);
  });
  $("#pred-save-all").addEventListener("click", saveAll);
  $("#pred-export").addEventListener("click", exportCsv);
  $("#pred-share").addEventListener("click", shareResult);

  document.querySelectorAll(".pred-lenses .chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = btn.dataset.preset;
      if (preset === "safe25") {
        const sel = $("#pred-filter");
        // no-op visual; filter handled by chance chips already
      }
      if (preset === "state" && lastResult) {
        $("#pred-state").value = lastResult.state;
      }
      if (preset === "cat" && lastResult) {
        $("#pred-cat").value = lastResult.cat;
      }
    });
  });

  document.querySelectorAll("#pred-chips .chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#pred-chips .chip").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      chanceFilter = btn.dataset.chance;
      renderList();
    });
  });

  // load from URL params
  const params = new URLSearchParams(location.search);
  if (params.get("exam") && params.get("score")) {
    $("#pred-exam").value = params.get("exam");
    $("#pred-score").value = params.get("score");
    if (params.get("cat")) $("#pred-cat").value = params.get("cat");
    if (params.get("state")) $("#pred-state").value = params.get("state");
    run();
  }
}

init().catch((e) => { console.error(e); });