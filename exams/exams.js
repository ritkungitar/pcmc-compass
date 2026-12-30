const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const KEY = "pcmc-compass-exams";
const DATA_URL = "../exams_2027.json";

let data = null;
let selected = []; // exam ids

function escapeHtml(s){return String(s==null?"":s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}
function isHi(){return (localStorage.getItem("pcmc-compass-lang")||"en")==="hi";}

function loadSelected() {
  try { const raw = JSON.parse(localStorage.getItem(KEY) || "null"); if (Array.isArray(raw)) selected = raw; } catch {}
  if (!selected.length) selected = data.exams.map((e) => e.id); // default all
}

function saveSelected() { try { localStorage.setItem(KEY, JSON.stringify(selected)); } catch (e) {} }

function isSelected(id) { return selected.includes(id); }

function toggleExam(id) {
  if (isSelected(id)) selected = selected.filter((x) => x !== id);
  else selected.push(id);
  if (!selected.length) selected = data.exams.map((e) => e.id);
  saveSelected();
  render();
}

function parseDate(s) { if (!s) return null; const d = new Date(s + "T00:00:00"); return isNaN(d) ? null : d; }

function daysBetween(a, b) { return Math.round((b - a) / (1000 * 60 * 60 * 24)); }

function today() { const d = new Date(); d.setHours(0,0,0,0); return d; }

function countdownText(date) {
  const hi = isHi();
  if (!date) return hi ? "अनुमानित — ऑफिशियल पोर्टल पर सत्यापित करें" : "Tentative — verify on official portal";
  const d = daysBetween(today(), date);
  if (d < 0) return hi ? `${Math.abs(d)} दिन पहले` : `${Math.abs(d)} days ago`;
  if (d === 0) return hi ? "आज" : "Today";
  if (d === 1) return hi ? "1 दिन में" : "In 1 day";
  return hi ? `${d} दिन में` : `In ${d} days`;
}

function groupOf(m, date) {
  if (m.is_tentative || !date) return "tentative";
  const d = daysBetween(today(), date);
  if (d >= 0 && d <= 14) return "soon";
  return "upcoming";
}

function icsDate(d) {
  if (!d) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function makeIcs(milestone, exam) {
  const start = parseDate(milestone.start) || parseDate(milestone.end);
  if (!start) return null;
  const end = parseDate(milestone.end) || start;
  const uid = `${milestone.id}@pcmc-compass`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PCMC Compass//Exam//EN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTART;VALUE=DATE:${icsDate(start)}`,
    `DTEND;VALUE=DATE:${icsDate(new Date(end.getTime() + 86400000))}`,
    `SUMMARY:${exam.name} — ${milestone.title}`,
    `DESCRIPTION:${exam.name} ${milestone.title}. Verify on official portal: ${milestone.official_url || exam.link}`,
    `URL:${milestone.official_url || exam.link}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.join("\r\n");
}

function downloadIcs(filename, content) {
  const blob = new Blob([content], { type: "text/calendar" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function renderChips() {
  const row = $("#exam-chips");
  row.innerHTML = data.exams.map((e) => `
    <button class="chip ${isSelected(e.id) ? "active" : ""}" data-exam="${escapeHtml(e.id)}" type="button">${escapeHtml(e.name)}</button>
  `).join("");
  row.querySelectorAll(".chip").forEach((b) => {
    b.addEventListener("click", () => toggleExam(b.dataset.exam));
  });
  const allBtn = $("#toggle-all");
  if (allBtn) {
    const allSelected = selected.length === data.exams.length;
    allBtn.textContent = allSelected ? (isHi() ? "सभी 14 एग्ज़ाम" : "All 14 exams") : (isHi() ? "सभी चुनें" : "Select all");
    allBtn.onclick = () => {
      selected = data.exams.map((e) => e.id);
      saveSelected();
      render();
    };
  }
}

function overlapAlerts() {
  const box = $("#overlap-alerts");
  const msgs = [];
  const selExams = data.exams.filter((e) => isSelected(e.id));
  const dates = [];
  for (const e of selExams) {
    for (const m of e.milestones) {
      const d = parseDate(m.start || m.end);
      if (d) dates.push({ exam: e.name, milestone: m.title, date: d });
    }
  }
  for (let i = 0; i < dates.length; i++) {
    for (let j = i + 1; j < dates.length; j++) {
      if (dates[i].exam === dates[j].exam) continue;
      const diff = Math.abs(daysBetween(dates[i].date, dates[j].date));
      if (diff <= 7) {
        msgs.push(isHi()
      ? `ओवरलैप अलर्ट: ${dates[i].exam} (${dates[i].milestone}) और ${dates[j].exam} (${dates[j].milestone}) ${diff} दिन के भीतर हैं। योजना बनाएं।`
      : `Overlap Alert: ${dates[i].exam} (${dates[i].milestone}) and ${dates[j].exam} (${dates[j].milestone}) are within ${diff} day(s). Plan carefully.`);
      }
    }
  }
  // dedupe
  const uniq = [...new Set(msgs)];
  box.innerHTML = uniq.map((m) => `<div class="warning amber">${escapeHtml(m)}</div>`).join("");
}

function renderGroups() {
  const container = $("#milestone-groups");
  const selExams = data.exams.filter((e) => isSelected(e.id));
  const soon = [], upcoming = [], tentative = [];
  for (const e of selExams) {
    for (const m of e.milestones) {
      const d = parseDate(m.start || m.end);
      const g = groupOf(m, d);
      const item = { exam: e, m, date: d };
      if (g === "soon") soon.push(item);
      else if (g === "upcoming") upcoming.push(item);
      else tentative.push(item);
    }
  }
  function sortArr(arr) { arr.sort((a, b) => (a.date || new Date(8640000000000000)) - (b.date || new Date(8640000000000000))); }
  sortArr(soon); sortArr(upcoming); sortArr(tentative);

  function renderCard(item) {
    const { exam, m, date } = item;
    const badgeClass = m.is_tentative ? "tentative" : (groupOf(m, date) === "soon" ? "soon" : "");
    const badgeText = m.is_tentative ? (isHi() ? "अनुमानित" : "Tentative") : countdownText(date);
    const dateText = date ? `${m.start || ""}${m.end && m.end !== m.start ? " – " + m.end : ""}` : (isHi() ? "तिथि शीघ्र" : "Date TBA");
    const ics = makeIcs(m, exam);
    return `<div class="milestone-card">
      <div class="mhead">
        <span class="mtitle">${escapeHtml(exam.name)} — ${escapeHtml(m.title)}</span>
        <span class="mbadge ${badgeClass}">${escapeHtml(badgeText)}</span>
      </div>
      <div class="mdates">${escapeHtml(dateText)}</div>
      <div class="mactions">
        ${m.official_url ? `<a href="${escapeHtml(m.official_url)}" target="_blank" rel="noopener">${isHi() ? "ऑफिशियल पोर्टल" : "Official portal"}</a>` : ""}
        ${ics ? `<button type="button" data-ics="${escapeHtml(m.id)}" data-exam="${escapeHtml(exam.id)}">${isHi() ? "कैलेंडर में जोड़ें" : "Add to Calendar"}</button>` : ""}
      </div>
    </div>`;
  }

  function groupHtml(title, arr) {
    if (!arr.length) return "";
    return `<div class="milestone-group"><h2>${title}</h2><div class="milestone-list">${arr.map(renderCard).join("")}</div></div>`;
  }

  container.innerHTML =
    groupHtml(isHi() ? "जल्द कार्रवाई जरूरी" : "Action required soon", soon) +
    groupHtml(isHi() ? "आगामी" : "Upcoming", upcoming) +
    groupHtml(isHi() ? "अनुमानित 2027 विंडो" : "Tentative 2027 window", tentative);

  // wire ics buttons
  container.querySelectorAll("[data-ics]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mid = btn.dataset.ics;
      const eid = btn.dataset.exam;
      const exam = data.exams.find((e) => e.id === eid);
      const m = exam.milestones.find((x) => x.id === mid);
      const ics = makeIcs(m, exam);
      if (ics) downloadIcs(`${eid}-${mid}.ics`, ics);
    });
  });
}

function exportAllIcs() {
  const selExams = data.exams.filter((e) => isSelected(e.id));
  const events = [];
  for (const e of selExams) {
    for (const m of e.milestones) {
      const ics = makeIcs(m, e);
      if (!ics) continue;
      // extract VEVENT block
      const match = ics.match(/BEGIN:VEVENT[\s\S]*END:VEVENT/);
      if (match) events.push(match[0]);
    }
  }
  const cal = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PCMC Compass//Exam//EN", ...events, "END:VCALENDAR"].join("\r\n");
  downloadIcs("pcm-exams-2027.ics", cal);
}

function render() {
  renderChips();
  overlapAlerts();
  renderGroups();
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
    render();
  });
}

async function init() {
  setupTheme();
  setupLangToggle();
  const res = await fetch(DATA_URL);
  data = await res.json();
  loadSelected();
  render();
  $("#export-ics").addEventListener("click", exportAllIcs);
}

init().catch((e) => console.error(e));
