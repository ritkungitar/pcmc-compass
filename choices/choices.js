const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const KEY = "pcmc-compass-choices";
const SAVED_KEY = "pcmc-compass-saved";
const COLLEGES_URL = "../colleges.json";
const EXAMS = ["JEE Main JoSAA", "KCET", "COMEDK", "MHT-CET", "BITSAT", "WBJEE", "VITEEE", "AEEE", "MET", "KEAM", "TNEA", "GUJCET", "SRMJEEE", "JEE Advanced"];
const QUOTAS = ["AI", "HS", "Category"];

let colleges = [];
let choices = [];
let dragIndex = null;

function escapeHtml(s){return String(s==null?"":s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}
function isHi(){return (localStorage.getItem("pcmc-compass-lang")||"en")==="hi";}

async function loadColleges() {
  const res = await fetch(COLLEGES_URL);
  const data = await res.json();
  const list = Array.isArray(data) ? data : data.colleges || [];
  colleges = list.map((c) => ({ id: c.id, name: c.name, city: c.city, state: c.state, cat: c.cat, type: c.type, feeL: c.feeL, exams: c.exams || [] }));
}

function loadChoices() {
  try { const raw = JSON.parse(localStorage.getItem(KEY) || "[]"); choices = Array.isArray(raw) ? raw : []; } catch { choices = []; }
  // url override
  const params = new URLSearchParams(location.search);
  if (params.get("choices")) {
    try {
      const dec = JSON.parse(atob(params.get("choices")));
      if (Array.isArray(dec)) choices = dec;
    } catch {}
  }
}

function saveChoices() {
  try { localStorage.setItem(KEY, JSON.stringify(choices)); } catch (e) {}
}

function chanceColor(ch) {
  const l = (ch || "").toLowerCase();
  if (l === "safe") return "safe";
  if (l === "target") return "target";
  if (l === "reach") return "reach";
  return "target";
}

function render() {
  const list = $("#choices-list");
  const empty = $("#choices-empty");
  if (!choices.length) { list.innerHTML = ""; empty.hidden = false; updateBalance(); return; }
  empty.hidden = true;
  list.innerHTML = choices.map((ch, i) => `
    <div class="choice-card" draggable="true" data-index="${i}">
      <div class="choice-head">
        <span class="choice-prio">#${i + 1}</span>
        <span class="choice-name">${escapeHtml(ch.college?.name || ch.collegeName || ch.id)}</span>
        <span class="chance-badge ${chanceColor(ch.chance)}">${escapeHtml(ch.chance || "Target")}</span>
      </div>
      <div class="choice-meta">${escapeHtml(ch.college?.city || "")}${ch.college?.state ? ", " + escapeHtml(ch.college.state) : ""} · ${escapeHtml(ch.college?.cat || "")}</div>
      <div class="choice-fields">
        <label>Branch
          <select data-field="branch" data-index="${i}">
            <option value="">Any</option>
            ${(ch.college?.streams || []).map((s) => `<option value="${escapeHtml(s)}" ${ch.branch === s ? "selected" : ""}>${escapeHtml(s.toUpperCase())}</option>`).join("")}
            <option value="CSE" ${ch.branch === "CSE" ? "selected" : ""}>CSE</option>
            <option value="ECE" ${ch.branch === "ECE" ? "selected" : ""}>ECE</option>
            <option value="ME" ${ch.branch === "ME" ? "selected" : ""}>ME</option>
          </select>
        </label>
        <label>Quota
          <select data-field="quota" data-index="${i}">
            ${QUOTAS.map((q) => `<option value="${q}" ${ch.quota === q ? "selected" : ""}>${q}</option>`).join("")}
          </select>
        </label>
        <label>Exam / counseling
          <select data-field="exam" data-index="${i}">
            ${EXAMS.map((e) => `<option value="${escapeHtml(e)}" ${ch.exam === e ? "selected" : ""}>${escapeHtml(e)}</option>`).join("")}
          </select>
        </label>
      </div>
      <textarea class="choice-note" data-field="note" data-index="${i}" placeholder="Personal note">${escapeHtml(ch.note || "")}</textarea>
      <div class="choice-actions">
        <button type="button" data-action="up" data-index="${i}">↑ Up</button>
        <button type="button" data-action="down" data-index="${i}">↓ Down</button>
        <button type="button" data-action="remove" data-index="${i}">Remove</button>
      </div>
    </div>
  `).join("");

  // wire fields
  list.querySelectorAll("[data-field]").forEach((el) => {
    el.addEventListener("change", (e) => {
      const i = parseInt(el.dataset.index, 10);
      const field = el.dataset.field;
      choices[i][field] = el.value;
      saveChoices();
    });
    if (el.tagName === "TEXTAREA") {
      el.addEventListener("input", (e) => {
        const i = parseInt(el.dataset.index, 10);
        choices[i].note = el.value;
        saveChoices();
      });
    }
  });
  list.querySelectorAll("[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const i = parseInt(btn.dataset.index, 10);
      const action = btn.dataset.action;
      if (action === "up" && i > 0) { [choices[i-1], choices[i]] = [choices[i], choices[i-1]]; }
      if (action === "down" && i < choices.length - 1) { [choices[i], choices[i+1]] = [choices[i+1], choices[i]]; }
      if (action === "remove") { choices.splice(i, 1); }
      saveChoices();
      render();
    });
  });

  // drag and drop
  list.querySelectorAll(".choice-card").forEach((card) => {
    card.addEventListener("dragstart", (e) => { dragIndex = parseInt(card.dataset.index, 10); card.style.opacity = "0.5"; });
    card.addEventListener("dragend", () => { card.style.opacity = "1"; dragIndex = null; });
    card.addEventListener("dragover", (e) => { e.preventDefault(); });
    card.addEventListener("drop", (e) => {
      e.preventDefault();
      const to = parseInt(card.dataset.index, 10);
      if (dragIndex == null || dragIndex === to) return;
      const [moved] = choices.splice(dragIndex, 1);
      choices.splice(to, 0, moved);
      saveChoices();
      render();
    });
  });

  updateBalance();
}

function updateBalance() {
  let safe = 0, target = 0, reach = 0;
  for (const ch of choices) {
    const l = (ch.chance || "target").toLowerCase();
    if (l === "safe") safe++;
    else if (l === "reach") reach++;
    else target++;
  }
  const total = choices.length || 1;
  const sb = $("#seg-safe"), tb = $("#seg-target"), rb = $("#seg-reach");
  if (sb) sb.style.width = (safe / total * 100) + "%";
  if (tb) tb.style.width = (target / total * 100) + "%";
  if (rb) rb.style.width = (reach / total * 100) + "%";
  $("#cnt-safe").textContent = safe;
  $("#cnt-target").textContent = target;
  $("#cnt-reach").textContent = reach;

  const warnings = $("#warnings");
  const msgs = [];
  if (choices.length && safe / total < 0.25) {
    msgs.push({ type: "danger", text: "Safety Warning: Fewer than 25% of your choices are Safe—add backup options before locking." });
  }
  // order tip: safe above a reach/target
  for (let i = 0; i < choices.length - 1; i++) {
    const cur = (choices[i].chance || "target").toLowerCase();
    const next = (choices[i+1].chance || "target").toLowerCase();
    if (cur === "safe" && (next === "reach" || next === "target")) {
      msgs.push({ type: "tip", text: "Order Tip: You placed a Safe college above a higher-demand Reach/Target option—double-check your true preference." });
      break;
    }
  }
  warnings.innerHTML = msgs.map((m) => `<div class="warning ${m.type}">${escapeHtml(m.text)}</div>`).join("");
}

function getSavedColleges() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
    const ids = Array.isArray(raw?.college) ? raw.college : [];
    return ids.map((id) => colleges.find((c) => String(c.id) === String(id))).filter(Boolean);
  } catch { return []; }
}

function openImport() {
  const modal = $("#import-modal");
  const list = $("#import-list");
  const saved = getSavedColleges();
  if (!saved.length) { list.innerHTML = "<p class='small muted'>No saved colleges. Save some first.</p>"; modal.hidden = false; return; }
  list.innerHTML = saved.map((c) => `
    <div class="import-row">
      <input type="checkbox" data-id="${escapeHtml(c.id)}" />
      <span style="flex:1 1 auto">${escapeHtml(c.name)} <span class="small muted">(${escapeHtml(c.city)})</span></span>
      <select data-exam="${escapeHtml(c.id)}">
        ${EXAMS.map((e) => `<option value="${escapeHtml(e)}">${escapeHtml(e)}</option>`).join("")}
      </select>
    </div>
  `).join("");
  modal.hidden = false;
}

function doImport() {
  const modal = $("#import-modal");
  const rows = $$("#import-list .import-row");
  for (const row of rows) {
    const cb = row.querySelector("input[type=checkbox]");
    if (!cb || !cb.checked) continue;
    const id = cb.dataset.id;
    const college = colleges.find((c) => String(c.id) === String(id));
    const examSel = row.querySelector("select");
    const exam = examSel ? examSel.value : EXAMS[0];
    if (!college) continue;
    if (choices.some((ch) => String(ch.id) === String(id))) continue;
    choices.push({ id: college.id, college, exam, branch: "", quota: "AI", note: "", chance: "Target" });
  }
  saveChoices();
  modal.hidden = true;
  render();
}

function exportCsv() {
  const rows = [isHi()
    ? ["प्राथमिकता", "कॉलेज", "शहर", "राज्य", "ब्रांच", "एग्ज़ाम/काउंसलिंग", "चांस", "कोटा", "नोट"]
    : ["Priority", "College", "City", "State", "Branch", "Exam/Counseling", "Chance", "Quota", "Note"]];
  choices.forEach((ch, i) => {
    rows.push([i + 1, ch.college?.name || "", ch.college?.city || "", ch.college?.state || "", ch.branch || "", ch.exam || "", ch.chance || "", ch.quota || "", (ch.note || "").replace(/\n/g, " ")]);
  });
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "pcm-choice-filling.csv"; a.click();
  URL.revokeObjectURL(url);
}

function printWorksheet() { window.print(); }

function copyShareUrl() {
  const encoded = btoa(JSON.stringify(choices.map((ch) => ({ id: ch.id, exam: ch.exam, branch: ch.branch, quota: ch.quota, note: ch.note, chance: ch.chance }))));
  const url = `${location.origin}${location.pathname}?choices=${encodeURIComponent(encoded)}`;
  navigator.clipboard.writeText(url).then(() => {
    const btn = $("#share-btn");
    if (btn) { const t = btn.textContent; btn.textContent = "Copied!"; setTimeout(() => btn.textContent = t, 1500); }
  }).catch(() => { prompt("Copy this URL:", url); });
}

function setupTheme() {
  const btn = document.querySelector("#theme-toggle");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const cur = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("pcmc-compass-theme", next); } catch (e) {}
  });
}

function setupLangToggle() {
  const btn = document.querySelector("#lang-toggle");
  if (!btn) return;
  btn.textContent = isHi() ? "English" : "हिन्दी";
  btn.addEventListener("click", () => {
    const next = isHi() ? "en" : "hi";
    try { localStorage.setItem("pcmc-compass-lang", next); } catch (e) {}
    btn.textContent = next === "hi" ? "English" : "हिन्दी";
    applyLangLabels();
    render();
  });
}

function applyLangLabels() {
  const hi = isHi();
  const csv = document.querySelector("#export-csv"); if (csv) csv.textContent = hi ? "CSV एक्सपोर्ट" : "Export CSV";
  const pr = document.querySelector("#print-btn"); if (pr) pr.textContent = hi ? "वर्कशीट प्रिंट" : "Print worksheet";
  const imp = document.querySelector("#import-btn"); if (imp) imp.textContent = hi ? "शॉर्टलिस्ट से इम्पोर्ट" : "Import from shortlist";
}

// init
async function init() {
  setupTheme();
  setupLangToggle();
  applyLangLabels();
  await loadColleges();
  loadChoices();
  // resolve college objects
  choices = choices.map((ch) => {
    const c = colleges.find((x) => String(x.id) === String(ch.id));
    return { ...ch, college: c || ch.college };
  });
  render();

  $("#import-btn").addEventListener("click", openImport);
  $("#add-row-btn").addEventListener("click", () => {
    const c = colleges[0];
    choices.push({ id: c.id, college: c, exam: EXAMS[0], branch: "", quota: "AI", note: "", chance: "Target" });
    saveChoices(); render();
  });
  $("#import-confirm").addEventListener("click", doImport);
  $("#import-cancel").addEventListener("click", () => { $("#import-modal").hidden = true; });
  $("#export-csv").addEventListener("click", exportCsv);
  $("#print-btn").addEventListener("click", printWorksheet);
  $("#share-btn").addEventListener("click", copyShareUrl);
}

init().catch((e) => console.error(e));
