// i18n loaded globally; t may be available
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const SUPABASE_ANON = "sb_publishable_Rbfr0nBG3M7UgIs5WjyhDw_U3TZq86u";
const SUPABASE_URL = "https://dwpafsdjzfbereljsgon.supabase.co";

let colleges = []; // loaded
let selected = []; // college objects
let income = 2; // 1..4
let living = "hostel";
let loanPct = 0;

function escapeHtml(s){return String(s==null?"":s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}
function isHi(){return (localStorage.getItem("pcmc-compass-lang")||"en")==="hi";}

async function loadColleges() {
  const res = await fetch("../colleges.json");
  const data = await res.json();
  const list = Array.isArray(data) ? data : data.colleges || [];
  colleges = list.map((c) => ({
    id: c.id, name: c.name, city: c.city, state: c.state, cat: c.cat, type: c.type,
    exams: c.exams || [], feeL: c.feeL, annual_fee_min: c.feeMin || null,
    pkgL: c.pkgL, link: c.link, aicte: false,
  }));
}

async function fetchAICTE(ids) {
  const missing = ids.filter((id) => !colleges.find((c) => String(c.id) === String(id)));
  if (!missing.length) return;
  try {
    const url = `${SUPABASE_URL}/rest/v1/colleges?id=in.(${missing.map(encodeURIComponent).join(",")})&select=*`;
    const res = await fetch(url, { headers: { apikey: SUPABASE_ANON, Authorization: `Bearer ${SUPABASE_ANON}` } });
    const rows = await res.json();
    if (Array.isArray(rows)) {
      for (const r of rows) {
        colleges.push({
          id: r.id, name: r.name, city: r.city, state: r.state, cat: r.cat, type: r.type,
          exams: r.exams || [], feeL: r.feeL || null, annual_fee_min: r.feeMin || null,
          pkgL: r.pkgL || null, link: r.link, aicte: true,
        });
      }
    }
  } catch (e) { console.warn("aicte fetch failed", e); }
}

function isGovt(c) {
  const t = (c.type || "").toLowerCase();
  const cat = (c.cat || "").toLowerCase();
  return t.includes("gov") || t.includes("state") || cat === "iit" || cat === "nit" || cat === "iiit" || cat === "gfti";
}

function tier(c) { return isGovt(c) ? "govt" : "private"; }

function tuitionAnnual(c) {
  if (c.feeL != null) return { val: c.feeL * 100000, est: false };
  if (c.annual_fee_min) return { val: c.annual_fee_min, est: false };
  const t = tier(c);
  return { val: (t === "govt" ? 0.8 : 1.5) * 100000, est: true };
}

function hostelAnnual(c) {
  const t = tier(c);
  return { val: (t === "govt" ? 0.9 : 1.2) * 100000, est: true };
}

function packageAnnual(c) {
  if (c.pkgL != null) return { val: c.pkgL * 100000, est: false };
  const t = tier(c);
  return { val: (t === "govt" ? 6 : 4) * 100000, est: true };
}

function waiverFactor(c, incomeBracket) {
  const cat = (c.cat || "").toLowerCase();
  const isIITNIT = cat === "iit" || cat === "nit" || cat === "iiit";
  if (isIITNIT) {
    if (incomeBracket === 1) return 1.0;
    if (incomeBracket === 2) return 0.66;
    return 0;
  }
  if (cat === "gfti" || (c.type || "").toLowerCase().includes("state") || (c.type || "").toLowerCase().includes("gov")) {
    if (incomeBracket === 1) return 0.5;
    if (incomeBracket === 2) return 0.25;
    return 0;
  }
  return 0;
}

function compute(c) {
  const tu = tuitionAnnual(c);
  const ho = hostelAnnual(c);
  const pk = packageAnnual(c);
  const wf = waiverFactor(c, income);
  const tuitionAfterWaiver = tu.val * (1 - wf);
  const hostelCost = living === "hostel" ? ho.val : 0;
  const total4 = (tuitionAfterWaiver + hostelCost) * 4;
  const loanAmt = total4 * (loanPct / 100);
  const r = 0.085 / 12;
  const n = 84;
  const emi = loanAmt > 0 ? (loanAmt * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : 0;
  const payback = pk.val > 0 ? total4 / pk.val : null;
  const roiScore = (pk.val > 0 && total4 > 0) ? Math.min(100, Math.round((pk.val / (total4 / 4)) * 10)) : 0;
  const estFlags = [];
  if (tu.est) estFlags.push("tuition");
  if (ho.est) estFlags.push("hostel");
  if (pk.est) estFlags.push("package");
  if (wf > 0) estFlags.push("waiver");
  return { tuition: tu, hostel: ho, package: pk, waiver: wf, tuitionAfterWaiver, hostelCost, total4, loanAmt, emi, payback, roiScore, est: estFlags };
}

function fmtINR(n) {
  if (n == null || isNaN(n)) return "—";
  if (n >= 100000) return "₹" + (n / 100000).toFixed(1) + "L";
  return "₹" + Math.round(n).toLocaleString("en-IN");
}

function fmtNum(n) { return (n == null || isNaN(n)) ? "—" : (Math.round(n * 10) / 10); }

function renderMatrix() {
  const wrap = $("#compare-matrix-wrap");
  const empty = $("#compare-empty");
  if (!selected.length) { wrap.hidden = true; empty.hidden = false; return; }
  empty.hidden = true; wrap.hidden = false;

  const rows = [];
  const computed = selected.map((c) => ({ c, m: compute(c) }));

  // header
  let html = "<thead><tr><th></th>";
  for (const { c } of computed) {
    html += `<th>${escapeHtml(c.name)}<br><span class="small muted">${escapeHtml(c.city)}, ${escapeHtml(c.state)}</span></th>`;
  }
  html += "</tr></thead><tbody>";

  // Institute Type
  html += `<tr><td>${isHi() ? "संस्थान प्रकार" : "Institute type"}</td>`;
  for (const { c } of computed) html += `<td>${escapeHtml(c.cat)} · ${escapeHtml(c.type)}</td>`;
  html += "</tr>";

  // State & City
  html += `<tr><td>${isHi() ? "राज्य और शहर" : "State &amp; city"}</td>`;
  for (const { c } of computed) html += `<td>${escapeHtml(c.city)}, ${escapeHtml(c.state)}</td>`;
  html += "</tr>";

  // Accepted exams & cutoff
  html += `<tr><td>${isHi() ? "स्वीकृत एग्ज़ाम" : "Accepted exams"}</td>`;
  for (const { c } of computed) html += `<td>${escapeHtml((c.exams || []).join(", ")) || "—"}</td>`;
  html += "</tr>";

  // Annual tuition
  html += `<tr><td>${isHi() ? "वार्षिक ट्यूशन" : "Annual tuition"}</td>`;
  for (const { c, m } of computed) {
    const label = m.tuition.est ? (c.aicte ? ' <span class="badge-est">Est. range (AICTE tier)</span>' : ' <span class="badge-est">Est.</span>') : "";
    const waiverNote = m.waiver > 0 ? ` <br><span class="small muted">waiver applied</span>` : "";
    html += `<td>${fmtINR(m.tuition.val)}${label}${waiverNote}</td>`;
  }
  html += "</tr>";

  // 4-year hostel/mess
  html += `<tr><td>${isHi() ? "अनुमानित 4-साल हॉस्टल/मेस" : "Est. 4-yr hostel/mess"}</td>`;
  for (const { c, m } of computed) {
    const h = m.hostelCost * 4;
    const hlabel = m.hostel.est ? (c.aicte ? ' <span class="badge-est">Est. range (AICTE tier)</span>' : ' <span class="badge-est">Est.</span>') : "";
    html += `<td>${living === "hostel" ? fmtINR(h) + hlabel : "—"}</td>`;
  }
  html += "</tr>";

  // Net 4-year total cost
  const totals = computed.map((x) => x.m.total4);
  const minTotal = Math.min(...totals);
  html += `<tr><td>${isHi() ? "नेट 4-साल कुल लागत" : "Net 4-year total cost"}</td>`;
  for (const { m } of computed) {
    const best = m.total4 === minTotal ? "best" : "";
    html += `<td class="${best}">${fmtINR(m.total4)}${best ? ` <span class="badge-est">${isHi() ? "सबसे कम लागत" : "Lowest cost"}</span>` : ""}</td>`;
  }
  html += "</tr>";

  // Median package
  html += `<tr><td>${isHi() ? "अनुमानित मीडियन पैकेज" : "Est. median package"}</td>`;
  for (const { c, m } of computed) {
    const plabel = m.package.est ? (c.aicte ? ' <span class="badge-est">Est. range (AICTE tier)</span>' : ' <span class="badge-est">Est.</span>') : "";
    html += `<td>${fmtINR(m.package.val)}${plabel}</td>`;
  }
  html += "</tr>";

  // Monthly EMI (loan %)
  html += `<tr><td>${isHi() ? "मासिक EMI (लोन %)" : "Monthly EMI (loan %)"}</td>`;
  for (const { m } of computed) html += `<td>${fmtINR(m.emi)}</td>`;
  html += "</tr>";

  // Moratorium & refund note
  html += `<tr><td>${isHi() ? "मोरेटोरियम और रिफंड" : "Moratorium &amp; refund"}</td>`;
  for (const { c } of computed) html += `<td class="small muted">No EMI during study; refund window per college policy.</td>`;
  html += "</tr>";

  // Payback
  html += `<tr><td>${isHi() ? "पेबैक अवधि (साल)" : "Payback period (yrs)"}</td>`;
  for (const { m } of computed) html += `<td>${m.payback == null ? "—" : fmtNum(m.payback)}</td>`;
  html += "</tr>";

  // ROI score
  const rois = computed.map((x) => x.m.roiScore);
  const maxRoi = Math.max(...rois);
  html += `<tr><td>${isHi() ? "ROI स्कोर" : "ROI score"}</td>`;
  for (const { m } of computed) {
    const best = m.roiScore === maxRoi && maxRoi > 0 ? "best" : "";
    html += `<td class="${best}">${m.roiScore}${best ? ` <span class="badge-est">${isHi() ? "सर्वश्रेष्ठ ROI" : "Best ROI"}</span>` : ""}</td>`;
  }
  html += "</tr>";

  html += "</tbody>";
  $("#compare-table").innerHTML = html;

  // EMI note
  // (loan EMI shown in parent brief)
}

function renderParentBrief() {
  const box = $("#parent-brief");
  box.hidden = false;
  const lang = localStorage.getItem("pcmc-compass-lang") || "en";
  const hi = lang === "hi";
  let html = `<h2>${hi ? "पैरेंट ब्रीफ" : "Parent Brief"}</h2>`;
  html += `<p class="small muted">${hi ? "अनुमानित आंकड़े। आधिकारिक स्रोत से सत्यापित करें।" : "Estimated figures. Verify with official sources."}</p>`;
  for (const c of selected) {
    const m = compute(c);
    html += `<div class="brief-card">
      <h3>${escapeHtml(c.name)}</h3>
      <ul>
        <li>${hi ? "शहर/राज्य" : "City/State"}: ${escapeHtml(c.city)}, ${escapeHtml(c.state)}</li>
        <li>${hi ? "प्रकार" : "Type"}: ${escapeHtml(c.cat)} · ${escapeHtml(c.type)}</li>
        <li>${hi ? "4 साल कुल लागत" : "4-yr total cost"}: ${fmtINR(m.total4)}</li>
        <li>${hi ? "मासिक EMI" : "Monthly EMI"}: ${fmtINR(m.emi)}</li>
        <li>${hi ? "पेबैक" : "Payback"}: ${m.payback == null ? "—" : fmtNum(m.payback) + " yrs"}</li>
        <li>${hi ? "ROI स्कोर" : "ROI score"}: ${m.roiScore}</li>
      </ul>
    </div>`;
  }
  box.innerHTML = html;
  window.print();
}

function renderTeacherHandout() {
  const box = $("#parent-brief");
  box.hidden = false;
  const lang = localStorage.getItem("pcmc-compass-lang") || "en";
  const hi = lang === "hi";
  let html = `<h2>${hi ? "टीचर हैंडआउट" : "Teacher Handout"}</h2>`;
  html += `<p class="small muted">${hi ? "प्रोफ़ाइल, शॉर्टलिस्ट, Safe/Target/Reach बैलेंस, अगली डेडलाइन।" : "Profile, shortlist, Safe/Target/Reach balance, next deadlines."}</p>`;
  // profile from saved
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem("pcmc-compass-saved") || "[]"); } catch {}
  if (!Array.isArray(saved)) saved = [];
  const safe = selected.filter((c) => true).length;
  html += `<div class="brief-card"><h3>${hi ? "बैलेंस" : "Balance"}</h3><ul>`;
  html += `<li>${hi ? "चुने गए" : "Selected"}: ${selected.length}</li>`;
  html += `<li>${hi ? "शॉर्टलिस्ट" : "Shortlist"}: ${saved.length}</li>`;
  html += `</ul></div>`;
  for (const c of selected) {
    const m = compute(c);
    html += `<div class="brief-card">
      <h3>${escapeHtml(c.name)}</h3>
      <ul>
        <li>${hi ? "शहर/राज्य" : "City/State"}: ${escapeHtml(c.city)}, ${escapeHtml(c.state)}</li>
        <li>${hi ? "4 साल कुल लागत" : "4-yr total cost"}: ${fmtINR(m.total4)}</li>
        <li>${hi ? "मासिक EMI" : "Monthly EMI"}: ${fmtINR(m.emi)}</li>
        <li>${hi ? "ROI स्कोर" : "ROI score"}: ${m.roiScore}</li>
      </ul>
    </div>`;
  }
  html += `<p class="small muted">${hi ? "अगली डेडलाइन: एग्ज़ाम और काउंसलिंग टाइमलाइन देखें।" : "Next deadlines: see exam and counseling timeline."}</p>`;
  box.innerHTML = html;
  window.print();
}

// init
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
    renderMatrix();
    renderParentBrief();
  });
}

function applyLangLabels() {
  const hi = isHi();
  const pb = document.querySelector("#parent-brief-btn"); if (pb) pb.textContent = hi ? "पैरेंट ब्रीफ बनाएं" : "Generate Parent Brief";
  const th = document.querySelector("#teacher-handout-btn"); if (th) th.textContent = hi ? "टीचर हैंडआउट" : "Teacher Handout";
  const cl = document.querySelector("#clear-compare"); if (cl) cl.textContent = hi ? "सभी हटाएं" : "Clear all";
}

async function init() {
  setupTheme();
  await loadColleges();

  // read ids
  const params = new URLSearchParams(location.search);
  let ids = [];
  if (params.get("compare")) ids = params.get("compare").split(",").filter(Boolean);
  else {
    try { const raw = JSON.parse(localStorage.getItem("pcmc-compass-compare") || "[]"); ids = raw.map((c) => c.id); } catch {}
  }
  await fetchAICTE(ids);
  selected = ids.map((id) => colleges.find((c) => String(c.id) === String(id))).filter(Boolean);

  // income pills
  document.querySelectorAll("#income-pills .chip").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#income-pills .chip").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      income = parseInt(b.dataset.income, 10);
      renderMatrix();
    });
  });
  document.querySelectorAll("#living-pills .chip").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll("#living-pills .chip").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      living = b.dataset.living;
      renderMatrix();
    });
  });
  const slider = $("#loan-slider");
  const val = $("#loan-val");
  if (slider) slider.addEventListener("input", () => { loanPct = parseInt(slider.value, 10); if (val) val.textContent = loanPct + "%"; renderMatrix(); });

  $("#clear-compare")?.addEventListener("click", () => {
    localStorage.removeItem("pcmc-compass-compare");
    selected = [];
    renderMatrix();
  });
  $("#parent-brief-btn")?.addEventListener("click", renderParentBrief);
  $("#teacher-handout-btn")?.addEventListener("click", renderTeacherHandout);
  setupLangToggle();
  applyLangLabels();

  renderMatrix();
}

init().catch((e) => console.error(e));
