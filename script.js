import {
  examStatus,
  sortExams,
  buildAlerts,
  nextActionable,
  fmtDate,
  toDay,
  dayOf,
  diffDays,
} from "./status.js";

const state = {
  exams: [],
  colleges: [],
  streams: [],
  courses: [],
  streamById: new Map(),
  examFilter: "all",
  examCategory: "all",
  collegeStream: "all",
  collegeCat: "all",
  collegeType: "all",
  collegeQuery: "",
  collegeSort: "default",
};

const $ = (sel) => document.querySelector(sel);
const TABS = ["exams", "colleges", "courses"];

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function load() {
  const [exams, colleges, streams, courses] = await Promise.all([
    fetch("exams.json").then((r) => r.json()),
    fetch("colleges.json").then((r) => r.json()),
    fetch("streams.json").then((r) => r.json()),
    fetch("courses.json").then((r) => r.json()),
  ]);
  state.exams = exams.exams;
  state.colleges = colleges.colleges;
  state.streams = streams.streams;
  state.courses = courses.courses;
  state.streamById = new Map(state.streams.map((s) => [s.id, s]));
  const verified = exams.meta?.verified;
  if (verified) {
    const el = $("#verified-date");
    if (el) el.textContent = fmtDate(verified);
  }
}

/* ---------- Theme ---------- */

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const btn = $("#theme-toggle");
  if (!btn) return;
  const label = btn.querySelector(".theme-label");
  if (label) label.textContent = theme === "dark" ? "Light" : "Dark";
  btn.setAttribute("aria-label", theme === "dark" ? "Switch to light mode" : "Switch to dark mode");
}

function setupTheme() {
  const current = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  applyTheme(current);
  $("#theme-toggle").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
      localStorage.setItem("pcmc-compass-theme", next);
    } catch {
      /* ignore */
    }
  });
}

/* ---------- Tabs ---------- */

function activateTab(name, opts = {}) {
  if (!TABS.includes(name)) name = "exams";
  for (const pane of document.querySelectorAll(".tabpane")) {
    pane.hidden = pane.dataset.pane !== name;
  }
  for (const btn of document.querySelectorAll(".tab")) {
    const on = btn.dataset.tab === name;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  }
  if (opts.updateHash !== false) {
    history.replaceState(null, "", `#${name}`);
  }
  if (opts.scroll !== false) {
    const wrap = document.querySelector(".tabs-wrap");
    if (wrap) wrap.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function setupTabs() {
  for (const btn of document.querySelectorAll(".tab")) {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  }
  for (const el of document.querySelectorAll("[data-goto]")) {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      activateTab(el.dataset.goto);
    });
  }
  const fromHash = () => {
    const h = (location.hash || "").replace("#", "");
    if (TABS.includes(h)) activateTab(h, { updateHash: false, scroll: false });
  };
  fromHash();
  window.addEventListener("hashchange", fromHash);
}

/* ---------- Summary ---------- */

function renderSummary(now) {
  const statuses = state.exams.map((e) => ({ exam: e, st: examStatus(e, now) }));
  const open = statuses.filter((x) => x.st.state === "open");
  const closingSoon = open.filter((x) => {
    const end = toDay(x.exam.regEnd);
    return end != null && diffDays(dayOf(now), end) <= 7;
  });
  const checkNow = statuses.filter((x) => x.st.state === "check_now");
  $("#stat-open").textContent = open.length;
  $("#stat-soon").textContent = closingSoon.length;
  $("#stat-check").textContent = checkNow.length;
  $("#stat-total").textContent = state.exams.length;

  const next = nextActionable(state.exams, now);
  const nextEl = $("#next-action");
  if (next) {
    const d = diffDays(dayOf(now), next.ms);
    const when = d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`;
    nextEl.textContent = `Next: ${next.text} on ${fmtDate(next.date)} (${when}).`;
  } else {
    nextEl.textContent = "No registration dates coming up. Check the list below.";
  }
}

/* ---------- Exams ---------- */

function matchesExamFilter(st, filter) {
  if (filter === "all") return true;
  if (filter === "open") return st.state === "open";
  if (filter === "soon") return st.state === "opens_soon" || st.state === "check_now" || st.state === "upcoming";
  if (filter === "waiting") return st.state === "waiting";
  if (filter === "closed") return st.state === "closed";
  return true;
}

function renderExams(now) {
  const listEl = $("#exam-list");
  const sorted = sortExams(state.exams, now);
  const items = sorted.filter(
    (x) =>
      matchesExamFilter(x.st, state.examFilter) &&
      (state.examCategory === "all" || x.exam.category === state.examCategory)
  );

  if (!items.length) {
    listEl.innerHTML = `<p class="muted">No exam matches this filter.</p>`;
    return;
  }

  listEl.innerHTML = items
    .map(({ exam, st }) => {
      const isOpen = st.state === "open";
      const examLine =
        exam.examDays != null && st.state !== "closed"
          ? `${esc(exam.examText)}${st.examDays <= 30 ? ` · in ${st.examDays} day${st.examDays === 1 ? "" : "s"}` : ""}`
          : esc(exam.examText);
      const badge = st.state === "open" ? "OPEN" : st.state === "closed" ? "CLOSED" : st.state === "waiting" ? "NEXT" : "SOON";
      return `
      <article class="exam-card ${isOpen ? "is-open" : ""}">
        <div class="exam-top">
          <h3>${esc(exam.name)}</h3>
          <span class="badge ${st.tone}">${badge}</span>
        </div>
        <p class="exam-body">${esc(exam.body)}</p>
        <p class="exam-status ${st.tone}">${esc(st.label)}</p>
        <dl class="exam-rows">
          <dt>Apply</dt><dd>${esc(exam.regText)}</dd>
          <dt>Exam</dt><dd>${examLine}</dd>
          <dt>For</dt><dd>${esc(exam.for)}</dd>
          ${exam.goesTo ? `<dt>Leads to</dt><dd>${esc(exam.goesTo)}</dd>` : ""}
          <dt>Fee</dt><dd>${esc(exam.fee)}</dd>
        </dl>
        <p class="exam-note">${esc(exam.note)}</p>
        <div class="exam-actions">
          <a class="link-btn" href="${esc(exam.link)}" target="_blank" rel="noopener">Official site ↗</a>
          <button class="link-btn" type="button" data-ics="${esc(exam.id)}">Add to calendar</button>
        </div>
      </article>`;
    })
    .join("");

  listEl.querySelectorAll("[data-ics]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const exam = state.exams.find((e) => e.id === btn.dataset.ics);
      if (exam) downloadIcs([exam], `${exam.id}.ics`);
    });
  });
}

/* ---------- Colleges ---------- */

function fillStreamSelect() {
  const sel = $("#college-stream");
  const core = state.streams.filter((s) => s.kind !== "new");
  const newer = state.streams.filter((s) => s.kind === "new");
  const group = (label, list) => {
    const g = document.createElement("optgroup");
    g.label = label;
    for (const s of list) {
      const o = document.createElement("option");
      o.value = s.id;
      o.textContent = s.name;
      g.appendChild(o);
    }
    return g;
  };
  sel.appendChild(group("Core streams", core));
  sel.appendChild(group("New-age streams", newer));
}

function renderStreamInfo() {
  const info = $("#stream-info");
  if (state.collegeStream === "all") {
    info.hidden = true;
    info.innerHTML = "";
    return;
  }
  const s = state.streamById.get(state.collegeStream);
  if (!s) {
    info.hidden = true;
    return;
  }
  const count = state.colleges.filter((c) => c.streams.includes(s.id)).length;
  info.innerHTML = `
    <h3>${esc(s.name)}</h3>
    <p class="stream-blurb">${esc(s.blurb)}</p>
    <dl class="stream-facts">
      <div><dt>Entrance exams</dt><dd>${esc(s.exams)}</dd></div>
      <div><dt>Jobs</dt><dd>${esc(s.roles)}</dd></div>
      <div><dt>Starting pay</dt><dd>${esc(s.salary)}</dd></div>
      <div><dt>Colleges in list</dt><dd>${count} colleges offer this stream</dd></div>
    </dl>`;
  info.hidden = false;
}

function collegeSortValue(a, b) {
  if (state.collegeSort === "pkg") {
    const pa = a.pkgL ?? -1;
    const pb = b.pkgL ?? -1;
    if (pb !== pa) return pb - pa;
    return a.name.localeCompare(b.name);
  }
  if (state.collegeSort === "fee") {
    const fa = a.feeL ?? 1e9;
    const fb = b.feeL ?? 1e9;
    if (fa !== fb) return fa - fb;
    return a.name.localeCompare(b.name);
  }
  if (state.collegeSort === "name") return a.name.localeCompare(b.name);
  return 0;
}

function renderColleges() {
  const listEl = $("#college-list");
  const q = state.collegeQuery.trim().toLowerCase();
  const activeStream = state.collegeStream !== "all" ? state.streamById.get(state.collegeStream) : null;

  let rows = state.colleges.filter((c) => {
    if (state.collegeStream !== "all" && !c.streams.includes(state.collegeStream)) return false;
    if (state.collegeCat !== "all" && c.cat !== state.collegeCat) return false;
    if (state.collegeType !== "all" && c.type !== state.collegeType) return false;
    if (!q) return true;
    const streamNames = c.streams.map((id) => state.streamById.get(id)?.name || id).join(" ");
    return [c.name, c.city, c.state, c.cat, c.type, c.note, c.exams.join(" "), streamNames].join(" ").toLowerCase().includes(q);
  });

  if (state.collegeSort !== "default") rows = rows.slice().sort(collegeSortValue);

  const hasFilter = Boolean(q) || state.collegeStream !== "all" || state.collegeCat !== "all" || state.collegeType !== "all" || state.collegeSort !== "default";
  $("#college-reset").hidden = !hasFilter;
  $("#college-count").textContent = activeStream
    ? `Showing ${rows.length} of ${state.colleges.length} colleges · ${activeStream.name}`
    : `Showing ${rows.length} of ${state.colleges.length} colleges`;
  $("#college-empty").hidden = rows.length !== 0;

  renderStreamInfo();

  listEl.innerHTML = rows
    .map((c) => {
      const streamTags = c.streams
        .map((id) => `<span class="stream-tag">${esc(state.streamById.get(id)?.short || id)}</span>`)
        .join("");
      return `
      <article class="college-card">
        <div class="college-head">
          <h3>${esc(c.name)}</h3>
          <span class="cat-pill ${c.type === "Private" ? "private" : ""}">${esc(c.cat === "GFTI" ? "Govt" : c.cat)}</span>
        </div>
        <p class="college-loc">${esc(c.city)}, ${esc(c.state)} · ${esc(c.type === "Government" ? "Government" : "Private")}</p>
        <div class="college-facts">
          <div class="fact"><span>Fee / year</span><strong>${esc(c.fee)}</strong></div>
          <div class="fact"><span>Package (reported)</span><strong>${esc(c.pkg)}</strong></div>
          <div class="fact fact-wide"><span>Entrance exam</span><strong>${esc(c.exams.join(", "))}</strong></div>
        </div>
        <div class="college-streams">${streamTags}</div>
        <p class="college-note">${esc(c.note)}</p>
        <div class="college-foot">
          <a class="link-btn" href="${esc(c.link)}" target="_blank" rel="noopener">Official site ↗</a>
          <button class="link-btn" type="button" data-stream-jump="${esc(c.streams[0])}">More in ${esc(state.streamById.get(c.streams[0])?.short || c.streams[0])}</button>
        </div>
      </article>`;
    })
    .join("");

  listEl.querySelectorAll("[data-stream-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setCollegeStream(btn.dataset.streamJump);
    });
  });
}

function setCollegeStream(id) {
  state.collegeStream = id;
  $("#college-stream").value = id;
  renderColleges();
  const top = $("#colleges");
  if (top) top.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- Streams (Courses tab) ---------- */

function renderStreams() {
  $("#stream-list").innerHTML = state.streams
    .map((s) => {
      const count = state.colleges.filter((c) => c.streams.includes(s.id)).length;
      return `
      <article class="stream-card">
        <span class="course-tag ${s.kind === "new" ? "new" : ""}">${s.kind === "new" ? "New-age stream" : "Core stream"}</span>
        <h3>${esc(s.name)}</h3>
        <p class="stream-desc">${esc(s.blurb)}</p>
        <div class="meta-list">
          <div><span>Exams</span><span>${esc(s.exams)}</span></div>
          <div><span>Jobs</span><span>${esc(s.roles)}</span></div>
          <div><span>Start pay</span><span>${esc(s.salary)}</span></div>
          <div><span>Colleges</span><span>${count} in the list</span></div>
        </div>
        <div class="hero-actions" style="margin-bottom:0">
          <button class="link-btn" type="button" data-stream-go="${esc(s.id)}">See colleges</button>
        </div>
      </article>`;
    })
    .join("");

  $("#stream-list").querySelectorAll("[data-stream-go]").forEach((btn) => {
    btn.addEventListener("click", () => {
      activateTab("colleges");
      setCollegeStream(btn.dataset.streamGo);
    });
  });
}

/* ---------- Courses ---------- */

function renderCourses() {
  $("#course-list").innerHTML = state.courses
    .map(
      (c) => `
      <article class="course-card">
        <span class="course-tag">${esc(c.tag)}</span>
        <h3>${esc(c.name)}</h3>
        <div class="course-meta">
          <div><span>Duration</span><span>${esc(c.duration)}</span></div>
          <div><span>Admission</span><span>${esc(c.entrance)}</span></div>
          <div><span>Fees</span><span>${esc(c.fees)}</span></div>
          <div><span>Starting salary</span><span>${esc(c.salary)}</span></div>
          <div><span>Jobs</span><span>${esc(c.careers)}</span></div>
          <div><span>After that</span><span>${esc(c.next)}</span></div>
        </div>
      </article>`
    )
    .join("");
}

/* ---------- Calendar (.ics) ---------- */

function icsDate(iso) {
  return iso.replace(/-/g, "");
}

function icsEscape(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

function buildIcs(exams, now) {
  const today = dayOf(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PCMC Compass//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:PCMC Compass — entrance exam dates",
  ];
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const addEvent = (uid, dateIso, summary, description) => {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid}@pcmc-compass`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${icsDate(dateIso)}`,
      `DTEND;VALUE=DATE:${icsDate(dateIso)}`,
      `SUMMARY:${icsEscape(summary)}`,
      `DESCRIPTION:${icsEscape(description)}`,
      "BEGIN:VALARM",
      "TRIGGER:-P1D",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsEscape(summary)}`,
      "END:VALARM",
      "END:VEVENT"
    );
  };

  for (const exam of exams) {
    if (exam.regStart && toDay(exam.regStart) >= today) {
      addEvent(`${exam.id}-open`, exam.regStart, `Apply opens: ${exam.name}`, `${exam.regText}. Official site: ${exam.link}`);
    }
    if (exam.regEnd && toDay(exam.regEnd) >= today) {
      addEvent(`${exam.id}-close`, exam.regEnd, `Last date to apply: ${exam.name}`, `${exam.regText}. Official site: ${exam.link}`);
    }
    if (exam.examStart && toDay(exam.examStart) >= today) {
      addEvent(`${exam.id}-exam`, exam.examStart, `Exam: ${exam.name}`, `${exam.examText}. Official site: ${exam.link}`);
    }
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

function downloadIcs(exams, filename) {
  const blob = new Blob([buildIcs(exams, new Date())], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Browser alerts ---------- */

function seenKey() {
  return "pcmc-compass-seen";
}

function loadSeen() {
  try {
    return new Set(JSON.parse(localStorage.getItem(seenKey()) || "[]"));
  } catch {
    return new Set();
  }
}

function saveSeen(set) {
  try {
    localStorage.setItem(seenKey(), JSON.stringify([...set].slice(-300)));
  } catch {
    /* ignore */
  }
}

function runBrowserAlerts() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const now = new Date();
  const seen = loadSeen();
  const alerts = buildAlerts(state.exams, now, seen);
  if (!alerts.length) return;
  const fresh = alerts.slice(0, 3);
  for (const a of fresh) {
    new Notification(`PCMC Compass: ${a.examName}`, { body: a.text, tag: a.key });
    seen.add(a.key);
  }
  saveSeen(seen);
}

function setupNotifyButton() {
  const btn = $("#notify-btn");
  const status = $("#notify-status");
  if (!("Notification" in window)) {
    btn.disabled = true;
    status.textContent = "This browser does not support notifications.";
    return;
  }
  const refresh = () => {
    if (Notification.permission === "granted") {
      status.textContent = "Browser alerts are on for this device.";
      btn.textContent = "Send a test alert";
    } else if (Notification.permission === "denied") {
      status.textContent = "Browser alerts are blocked. Allow notifications in browser settings.";
      btn.disabled = true;
    }
  };
  refresh();
  btn.addEventListener("click", async () => {
    if (Notification.permission === "granted") {
      new Notification("PCMC Compass", { body: "Browser alerts work. You will see a pop-up when an exam opens or a deadline is near." });
      return;
    }
    const perm = await Notification.requestPermission();
    refresh();
    if (perm === "granted") runBrowserAlerts();
  });
}

/* ---------- Wire up ---------- */

async function init() {
  setupTheme();
  await load();
  setupTabs();
  fillStreamSelect();

  const now = new Date();
  renderSummary(now);
  renderExams(now);
  renderColleges();
  renderStreams();
  renderCourses();
  setupNotifyButton();
  runBrowserAlerts();

  $("#exam-filters").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.examFilter = btn.dataset.filter;
    $("#exam-filters").querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
    renderExams(new Date());
  });
  $("#exam-category").addEventListener("change", (e) => {
    state.examCategory = e.target.value;
    renderExams(new Date());
  });

  $("#college-search").addEventListener("input", (e) => {
    state.collegeQuery = e.target.value;
    renderColleges();
  });
  $("#college-stream").addEventListener("change", (e) => {
    state.collegeStream = e.target.value;
    renderColleges();
  });
  $("#college-cat").addEventListener("change", (e) => {
    state.collegeCat = e.target.value;
    renderColleges();
  });
  $("#college-type").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.collegeType = btn.dataset.type;
    $("#college-type").querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
    renderColleges();
  });
  $("#college-sort").addEventListener("change", (e) => {
    state.collegeSort = e.target.value;
    renderColleges();
  });
  $("#college-reset").addEventListener("click", () => {
    state.collegeStream = "all";
    state.collegeCat = "all";
    state.collegeType = "all";
    state.collegeQuery = "";
    state.collegeSort = "default";
    $("#college-stream").value = "all";
    $("#college-cat").value = "all";
    $("#college-sort").value = "default";
    $("#college-search").value = "";
    $("#college-type").querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.type === "all"));
    renderColleges();
  });
  $("#ics-all").addEventListener("click", () => downloadIcs(state.exams, "pcmc-exam-dates.ics"));
}

init().catch((err) => {
  console.error(err);
  const next = document.querySelector("#next-action");
  if (next) next.textContent = "Could not load the data. Open the site with a web server, not as a local file.";
});
