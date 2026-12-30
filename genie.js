import { translate } from "./i18n.js?v=17";

const LANG_KEY = "pcmc-compass-lang";
const STORE_KEY = "pcmc-genie-chat-v2";
const SAVED_KEY = "pcmc-compass-saved";

function lang() { try { return localStorage.getItem(LANG_KEY) || "en"; } catch (e) { return "en"; } }
function t(key, vars) { return translate(lang(), key, vars) || key; }
function isHi() { return lang() === "hi"; }

function el(id) { return document.getElementById(id); }

function openDrawer() {
  const d = el("genie-drawer");
  if (!d) return;
  d.hidden = false;
  d.style.display = "flex";
}
function closeDrawer() {
  const d = el("genie-drawer");
  if (!d) return;
  d.hidden = true;
  d.style.display = "none";
}

function saveChat() {
  try {
    const body = el("genie-body");
    if (body) sessionStorage.setItem(STORE_KEY, body.innerHTML);
  } catch (e) {}
}
function loadChat() {
  try {
    const html = sessionStorage.getItem(STORE_KEY);
    if (html) { const b = el("genie-body"); if (b) b.innerHTML = html; }
  } catch (e) {}
}

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function formatBotText(text) {
  const lines = String(text).split(/\n/);
  let html = "";
  let inList = false;
  lines.forEach((raw) => {
    const line = raw.trim();
    if (!line) { if (inList) { html += "</ul>"; inList = false; } return; }
    if (/^[-•*]\s+/.test(line)) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += "<li>" + escapeHtml(line.replace(/^[-•*]\s+/, "")) + "</li>";
      return;
    }
    if (inList) { html += "</ul>"; inList = false; }
    // bold **text**
    let safe = escapeHtml(line).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    html += "<p>" + safe + "</p>";
  });
  if (inList) html += "</ul>";
  return html || escapeHtml(text);
}

function addMsg(text, role, chips, actions) {
  const body = el("genie-body");
  if (!body) return;
  const div = document.createElement("div");
  div.className = "genie-msg " + (role === "user" ? "user" : "bot");
  if (role === "user") {
    div.textContent = text;
  } else {
    div.innerHTML = formatBotText(text);
  }
  body.appendChild(div);
  if (chips && chips.length) {
    const chipWrap = document.createElement("div");
    chipWrap.className = "genie-chips";
    chips.forEach((c) => {
      const btn = document.createElement("button");
      btn.className = "genie-chip";
      btn.textContent = t(c);
      btn.addEventListener("click", () => handleChip(c));
      chipWrap.appendChild(btn);
    });
    body.appendChild(chipWrap);
  }
  if (actions && actions.length) {
    const actWrap = document.createElement("div");
    actWrap.className = "genie-actions";
    actions.forEach((a) => {
      const btn = document.createElement("button");
      btn.className = "genie-action-btn";
      btn.textContent = t(a.label);
      btn.addEventListener("click", () => handleAction(a.id));
      actWrap.appendChild(btn);
    });
    body.appendChild(actWrap);
  }
  body.scrollTop = body.scrollHeight;
  saveChat();
}

function handleAction(id) {
  if (id === "openPredictor") { highlight("#predictor, .predictor"); return; }
  if (id === "openMap") { window.location.href = "map/"; return; }
  if (id === "openCompare") { const b = document.querySelector("#compare-open"); if (b) b.click(); return; }
  if (id === "openFinance") { window.location.href = "finance/"; return; }
  if (id === "openTimeline") { highlight("#timeline, .timeline"); return; }
  if (id === "openLegend") { const lb = document.getElementById("legend-bar"); if (lb) lb.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
  if (id === "openGlossary") { showGlossary(); return; }
  if (id === "openDocs") { highlight("#guardrail, .guardrail"); return; }
  if (id === "openChoices") { window.location.href = "choices/"; return; }
  if (id === "openExams") { highlight("#exams, .exams"); return; }
  if (id === "openPrint") { window.print(); return; }
  if (id === "startStudentFlow") { startFlow("student"); return; }
  if (id === "startParentFlow") { startFlow("parent"); return; }
  if (id === "startTeacherFlow") { startFlow("teacher"); return; }
  if (id === "resetGenie") { resetGenie(); return; }
  if (id && id.startsWith("glossaryTerm:")) { handleGlossaryTerm(id.slice(13)); return; }
}

function highlight(sel) {
  const e = document.querySelector(sel);
  if (e) { e.scrollIntoView({ behavior: "smooth", block: "center" }); e.classList.add("genie-highlight"); setTimeout(() => e.classList.remove("genie-highlight"), 1500); }
}

function showGlossary() {
  const terms = ["Cutoff", "Closing Rank", "HS Quota", "Net Cost", "EMI Moratorium", "Refund Window"];
  addMsg(t("genieGlossaryIntro"), "bot", [], terms.map((term) => ({ id: "glossaryTerm:" + term, label: term })));
}

function handleGlossaryTerm(term) {
  const g = (window.__GENIE_GLOSSARY__ && window.__GENIE_GLOSSARY__[term]) || null;
  const text = g ? (isHi() ? g.hi : g.en) : term;
  addMsg(term + ": " + text, "bot");
}

// Flows
const FLOWS = {
  student: {
    steps: [
      { q: "genieFlowStudentQ1", chips: ["genieChipJee", "genieChipKcet", "genieChipComedk", "genieChipBitsat", "genieChipState"] },
      { q: "genieFlowStudentQ2", chips: ["genieChipLowFee", "genieChipPlacement", "genieChipLocation", "genieChipBalance"] },
    ],
    result: (answers) => ({
      text: t("genieFlowStudentResult"),
      actions: [{ id: "openPredictor", label: "genieActPredictor" }, { id: "openMap", label: "genieActMap" }, { id: "openCompare", label: "genieActCompare" }],
    }),
  },
  parent: {
    steps: [
      { q: "genieFlowParentQ1", chips: ["genieChipCost", "genieChipLoan", "genieChipDocs"] },
    ],
    result: () => ({
      text: t("genieFlowParentResult"),
      actions: [{ id: "openFinance", label: "genieActFinance" }, { id: "openCompare", label: "genieActCompare" }, { id: "openDocs", label: "genieActDocs" }],
    }),
  },
  teacher: {
    steps: [
      { q: "genieFlowTeacherQ1", chips: ["genieChipEligibility", "genieChipChoices", "genieChipHandout"] },
    ],
    result: () => ({
      text: t("genieFlowTeacherResult"),
      actions: [{ id: "openChoices", label: "genieActChoices" }, { id: "openExams", label: "genieActExams" }, { id: "openPrint", label: "genieActPrint" }],
    }),
  },
};

let flow = null;
let flowAnswers = [];

function startFlow(type) {
  flow = FLOWS[type];
  flowAnswers = [];
  if (!flow) return;
  const step = flow.steps[0];
  addMsg(t(step.q), "bot", step.chips, []);
}

function handleChip(chip) {
  addMsg(t(chip), "user");
  if (flow) {
    flowAnswers.push(chip);
    const idx = flowAnswers.length;
    if (idx < flow.steps.length) {
      const step = flow.steps[idx];
      setTimeout(() => addMsg(t(step.q), "bot", step.chips, []), 200);
    } else {
      const r = flow.result(flowAnswers);
      setTimeout(() => addMsg(r.text, "bot", [], r.actions), 200);
      flow = null;
    }
    return;
  }
  // quick-reply chips map to flows/actions
  const map = {
    genieChipStudent: () => startFlow("student"),
    genieChipParent: () => startFlow("parent"),
    genieChipTeacher: () => startFlow("teacher"),
    genieChipGlossary: () => showGlossary(),
  };
  if (map[chip]) setTimeout(map[chip], 200);
  else handleAction(chip);
}

// Keyword matching
const KEYWORDS = [
  { keys: ["kcet", "karnataka"], reply: "genieKwKcet", chips: ["genieChipGlossary"], actions: [{ id: "openExams", label: "genieActExams" }] },
  { keys: ["jee", "main", "advanced"], reply: "genieKwJee", chips: ["genieChipGlossary"], actions: [{ id: "openPredictor", label: "genieActPredictor" }] },
  { keys: ["fee", "fees", "cost", "lakh", "फीस"], reply: "genieKwFee", chips: ["genieChipCost"], actions: [{ id: "openCompare", label: "genieActCompare" }] },
  { keys: ["compare"], reply: "genieKwCompare", chips: [], actions: [{ id: "openCompare", label: "genieActCompare" }] },
  { keys: ["map", "location", "near"], reply: "genieKwMap", chips: [], actions: [{ id: "openMap", label: "genieActMap" }] },
  { keys: ["loan", "emi", "finance"], reply: "genieKwLoan", chips: ["genieChipLoan"], actions: [{ id: "openFinance", label: "genieActFinance" }] },
  { keys: ["cutoff", "rank", "closing"], reply: "genieKwCutoff", chips: ["genieChipGlossary"], actions: [{ id: "openPredictor", label: "genieActPredictor" }] },
  { keys: ["document", "refund", "docs"], reply: "genieKwDocs", chips: ["genieChipDocs"], actions: [{ id: "openDocs", label: "genieActDocs" }] },
  { keys: ["timeline", "date", "deadline"], reply: "genieKwTimeline", chips: [], actions: [{ id: "openTimeline", label: "genieActTimeline" }] },
  { keys: ["legend"], reply: "genieKwLegend", chips: [], actions: [{ id: "openLegend", label: "genieActLegend" }] },
  { keys: ["glossary"], reply: "genieKwGlossary", chips: [], actions: [{ id: "openGlossary", label: "genieActGlossary" }] },
  { keys: ["choice", "choices", "filling"], reply: "genieKwChoices", chips: ["genieChipChoices"], actions: [{ id: "openChoices", label: "genieActChoices" }] },
  { keys: ["exam", "exams"], reply: "genieKwExams", chips: [], actions: [{ id: "openExams", label: "genieActExams" }] },
];

function matchKeyword(q) {
  const lower = q.toLowerCase();
  for (const k of KEYWORDS) {
    if (k.keys.some((w) => lower.includes(w))) return k;
  }
  return null;
}

function fallbackSuggestions() {
  return ["Cutoff", "Net Cost", "Refund Window"];
}

function doSend() {
  const input = el("genie-input");
  if (!input) return;
  const q = input.value.trim();
  if (!q) return;
  input.value = "";
  addMsg(q, "user");
  const k = matchKeyword(q);
  if (k) {
    setTimeout(() => addMsg(t(k.reply), "bot", k.chips, k.actions), 200);
  } else {
    const suggestions = fallbackSuggestions();
    setTimeout(() => addMsg(t("genieFallback"), "bot", [], suggestions.map((s) => ({ id: "glossaryTerm:" + s, label: s }))), 200);
  }
}

function savedCount() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
    const arr = Array.isArray(raw.college) ? raw.college : [];
    return arr.length;
  } catch (e) { return 0; }
}

function greeting() {
  const n = savedCount();
  if (n > 0) return t("genieGreetingSaved", { n: n });
  return t("genieGreeting");
}

function resetGenie() {
  const body = el("genie-body");
  if (body) body.innerHTML = "";
  try { sessionStorage.removeItem(STORE_KEY); } catch (e) {}
  addMsg(greeting(), "bot", ["genieChipStudent", "genieChipParent", "genieChipTeacher", "genieChipGlossary"], []);
}

function init() {
  const pill = el("genie-pill");
  if (pill) pill.addEventListener("click", () => {
    const d = el("genie-drawer");
    if (d && !d.hidden) closeDrawer(); else openDrawer();
  });
  const closeBtn = el("genie-close");
  if (closeBtn) closeBtn.addEventListener("click", closeDrawer);
  const resetBtn = el("genie-reset");
  if (resetBtn) resetBtn.addEventListener("click", resetGenie);
  const sendBtn = el("genie-send");
  if (sendBtn) sendBtn.addEventListener("click", doSend);
  const input = el("genie-input");
  if (input) input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doSend(); } });

  // expose glossary
  if (!window.__GENIE_GLOSSARY__) {
    window.__GENIE_GLOSSARY__ = {
      "Cutoff": { en: "The score or rank at which a college stops admitting in a round.", hi: "वह स्कोर या रैंक जिस पर एक कॉलेज एक राउंड में एडमिशन बंद कर देता है।" },
      "Closing Rank": { en: "The last rank admitted in a round for a branch.", hi: "एक ब्रांच में एक राउंड में एडमिट हुआ आखिरी रैंक।" },
      "HS Quota": { en: "Home State quota: seats reserved for students from that state.", hi: "होम स्टेट कोटा: उस राज्य के छात्रों के लिए आरक्षित सीटें।" },
      "Net Cost": { en: "Total 4-year cost after waivers and hostel.", hi: "वेतन माफी और हॉस्टल के बाद 4 साल का कुल खर्च।" },
      "EMI Moratorium": { en: "No EMI during study; repayment starts after course.", hi: "पढ़ाई के दौरान कोई EMI नहीं; रिपेमेंट कोर्स के बाद शुरू।" },
      "Refund Window": { en: "Period to cancel admission and get fee refund.", hi: "एडमिशन रद्द करके फीस वापस लेने का समय।" },
    };
  }

  loadChat();
  const body = el("genie-body");
  if (!body || !body.innerHTML.trim()) resetGenie();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
