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

/* ============================================================
   API KEYS — fill these before deploying to your domain
   ============================================================ */
const SUPABASE_URL = "https://dwpafsdjzfbereljsgon.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Rbfr0nBG3M7UgIs5WjyhDw_U3TZq86u";
const WEB3FORMS_ACCESS_KEY = "4875bfa8-7378-401b-87f2-1369c09d7c96";

const FEEDBACK_TO_EMAIL = "ritvikkunjur@gmail.com";
const SAVED_KEY = "pcmc-compass-saved";
const THEME_KEY = "pcmc-compass-theme";

const hasSupabase = () =>
  Boolean(SUPABASE_URL && SUPABASE_ANON_KEY) &&
  !SUPABASE_URL.startsWith("YOUR_") &&
  !SUPABASE_ANON_KEY.startsWith("YOUR_");
const hasWeb3Forms = () =>
  Boolean(WEB3FORMS_ACCESS_KEY) && !WEB3FORMS_ACCESS_KEY.startsWith("YOUR_");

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
  collegeState: "all",
  collegeFee: "all",
  collegeQuery: "",
  collegeSort: "default",
  saved: { exam: [], college: [], stream: [], course: [] },
  user: null,
  profile: null,
  supabase: null,
  authView: "login",
  feedbackCat: "Bug",
  toastTimer: null,
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const TABS = ["exams", "colleges", "courses", "saved"];

const ICONS = {
  bookmark: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 4h12a1 1 0 011 1v15l-7-4-7 4V5a1 1 0 011-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  bookmarkFill: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 4h12a1 1 0 011 1v15l-7-4-7 4V5a1 1 0 011-1z" fill="currentColor"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 17L17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toast(message, kind = "info") {
  const wrap = $("#toast-wrap");
  if (!wrap) return;
  wrap.innerHTML = `<div class="toast ${kind}">${esc(message)}</div>`;
  wrap.firstElementChild.classList.add("show");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    const el = wrap.querySelector(".toast");
    if (el) el.classList.remove("show");
  }, 3200);
}

/* ---------- Skeleton loaders ---------- */

function skeletons(count, lines = 3) {
  return Array.from({ length: count })
    .map(
      () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="sk sk-title"></div>
      ${Array.from({ length: lines }).map(() => '<div class="sk sk-line"></div>').join("")}
      <div class="sk sk-pill"></div>
    </div>`
    )
    .join("");
}

/* ---------- Data load ---------- */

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
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* ignore */
    }
  });
}

/* ---------- Tabs ---------- */

function activateTab(name, opts = {}) {
  if (!TABS.includes(name)) name = "exams";
  for (const pane of $$(".tabpane")) {
    pane.hidden = pane.dataset.pane !== name;
  }
  for (const btn of $$(".tab")) {
    const on = btn.dataset.tab === name;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  }
  if (opts.updateHash !== false) history.replaceState(null, "", `#${name}`);
  if (name === "saved") renderSaved();
  if (opts.scroll !== false) {
    const wrap = $(".tabs-wrap");
    if (wrap) wrap.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  revealVisible();
}

function setupTabs() {
  for (const btn of $$(".tab")) {
    btn.addEventListener("click", () => activateTab(btn.dataset.tab));
  }
  for (const el of $$("[data-goto]")) {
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

/* ---------- Scroll reveal + counters ---------- */

let revealObserver = null;

function setupReveal() {
  if (!("IntersectionObserver" in window)) {
    $$(".reveal").forEach((el) => el.classList.add("in"));
    return;
  }
  revealObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          revealObserver.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );
  $$(".reveal").forEach((el) => revealObserver.observe(el));
  setupCounters();
}

function revealVisible() {
  // Reveal anything that became visible after a tab switch.
  $$(".reveal:not(.in)").forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) el.classList.add("in");
  });
}

function setupCounters() {
  const els = $$("[data-counter]");
  if (!els.length) return;
  const run = (el) => {
    if (el.dataset.done) return;
    el.dataset.done = "1";
    const target = Number(el.dataset.counter);
    const start = performance.now();
    const dur = 1100;
    const tick = (t) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if (!("IntersectionObserver" in window)) {
    els.forEach(run);
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          run(e.target);
          io.unobserve(e.target);
        }
      }
    },
    { threshold: 0.4 }
  );
  els.forEach((el) => io.observe(el));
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
  const todayEl = $("#panel-today");
  if (todayEl) {
    todayEl.textContent = now.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }

  const next = nextActionable(state.exams, now);
  const nextEl = $("#next-action");
  if (next) {
    const d = diffDays(dayOf(now), next.ms);
    const when = d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`;
    nextEl.textContent = `${next.text} on ${fmtDate(next.date)} (${when}).`;
  } else {
    nextEl.textContent = "No registration dates coming up. Check the list below.";
  }
}

/* ---------- Bookmarks (localStorage + Supabase sync) ---------- */

function loadSavedLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "{}");
    const out = { exam: [], college: [], stream: [], course: [] };
    for (const k of Object.keys(out)) {
      if (Array.isArray(raw[k])) out[k] = raw[k].map(String);
    }
    return out;
  } catch {
    return { exam: [], college: [], stream: [], course: [] };
  }
}

function persistSavedLocal() {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(state.saved));
  } catch {
    /* ignore */
  }
}

function isSaved(type, id) {
  return state.saved[type]?.includes(String(id));
}

function totalSaved() {
  return Object.values(state.saved).reduce((n, list) => n + list.length, 0);
}

function updateSavedBadge() {
  const badge = $("#saved-count");
  const n = totalSaved();
  if (badge) {
    badge.textContent = String(n);
    badge.hidden = n === 0;
  }
  const profCount = $("#profile-saved-count");
  if (profCount) profCount.textContent = `${n} saved item${n === 1 ? "" : "s"}`;
  updateProfileBadge();
}

function updateProfileBadge() {
  const badge = $("#profile-badge");
  if (!badge) return;
  const n = totalSaved();
  badge.textContent = n >= 8 ? "Top Planner" : n >= 3 ? "Shortlist Builder" : n >= 1 ? "Explorer" : "New Explorer";
}

async function toggleSaved(type, id, ev) {
  id = String(id);
  const list = state.saved[type] || (state.saved[type] = []);
  const idx = list.indexOf(id);
  const adding = idx === -1;
  if (adding) list.push(id);
  else list.splice(idx, 1);
  persistSavedLocal();
  updateSavedBadge();

  // Update all bookmark buttons for this item.
  $$(`[data-bookmark][data-type="${type}"][data-id="${CSS.escape(id)}"]`).forEach((btn) => {
    btn.classList.toggle("active", adding);
    btn.setAttribute("aria-pressed", adding ? "true" : "false");
    btn.innerHTML = `${adding ? ICONS.bookmarkFill : ICONS.bookmark}<span>${adding ? "Saved" : "Save"}</span>`;
  });
  if (ev && adding) {
    const btn = ev.currentTarget;
    if (btn) {
      btn.classList.remove("pop");
      void btn.offsetWidth;
      btn.classList.add("pop");
    }
  }
  toast(adding ? "Saved to your shortlist" : "Removed from saved", adding ? "success" : "info");
  if (!document.querySelector("#saved").hidden) renderSaved();
  await syncSavedItem(type, id, adding);
}

async function syncSavedItem(type, id, adding) {
  if (!state.user || !state.supabase) return;
  try {
    if (adding) {
      await state.supabase
        .from("saved_items")
        .upsert({ user_id: state.user.id, item_type: type, item_id: id }, { onConflict: "user_id,item_type,item_id" });
    } else {
      await state.supabase.from("saved_items").delete().eq("user_id", state.user.id).eq("item_type", type).eq("item_id", id);
    }
  } catch {
    /* offline or RLS issue; local copy still kept */
  }
}

async function mergeSavedWithRemote() {
  if (!state.user || !state.supabase) return;
  try {
    const { data, error } = await state.supabase.from("saved_items").select("item_type,item_id").eq("user_id", state.user.id);
    if (error) return;
    const remote = { exam: [], college: [], stream: [], course: [] };
    for (const row of data || []) {
      if (remote[row.item_type]) remote[row.item_type].push(String(row.item_id));
    }
    // Union local + remote so nothing is lost.
    for (const k of Object.keys(remote)) {
      const merged = new Set([...(state.saved[k] || []), ...remote[k]]);
      state.saved[k] = [...merged];
    }
    persistSavedLocal();
    // Push any local-only items up.
    for (const k of Object.keys(state.saved)) {
      for (const id of state.saved[k]) {
        if (!remote[k].includes(id)) await syncSavedItem(k, id, true);
      }
    }
  } catch {
    /* ignore */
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

function bookmarkBtn(type, id, label = "Save") {
  const on = isSaved(type, id);
  return `<button class="bookmark-btn ${on ? "active" : ""}" type="button" data-bookmark data-type="${type}" data-id="${esc(id)}" aria-pressed="${on ? "true" : "false"}" aria-label="${on ? "Remove from saved" : "Save to shortlist"}">${on ? ICONS.bookmarkFill : ICONS.bookmark}<span>${on ? "Saved" : label}</span></button>`;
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
      <article class="exam-card reveal ${isOpen ? "is-open" : ""}" id="exam-${esc(exam.id)}">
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
          ${bookmarkBtn("exam", exam.id)}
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
  wireBookmarks(listEl);
  revealVisible();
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

  const stateSel = $("#college-state");
  const states = [...new Set(state.colleges.map((c) => c.state))].sort((a, b) => a.localeCompare(b));
  for (const st of states) {
    const o = document.createElement("option");
    o.value = st;
    o.textContent = st;
    stateSel.appendChild(o);
  }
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

function matchesFee(feeL, bucket) {
  if (bucket === "all") return true;
  if (feeL == null) return false;
  if (bucket === "low") return feeL < 1;
  if (bucket === "mid") return feeL >= 1 && feeL <= 3;
  if (bucket === "high") return feeL > 3;
  return true;
}

function sortColleges(rows) {
  if (state.collegeSort === "pkg") {
    return rows.slice().sort((a, b) => {
      const pa = a.pkgL ?? -1;
      const pb = b.pkgL ?? -1;
      if (pb !== pa) return pb - pa;
      return a.name.localeCompare(b.name);
    });
  }
  if (state.collegeSort === "fee") {
    return rows.slice().sort((a, b) => {
      const fa = a.feeL ?? 1e9;
      const fb = b.feeL ?? 1e9;
      if (fa !== fb) return fa - fb;
      return a.name.localeCompare(b.name);
    });
  }
  if (state.collegeSort === "name") return rows.slice().sort((a, b) => a.name.localeCompare(b.name));
  return rows;
}

function renderColleges() {
  const listEl = $("#college-list");
  const q = state.collegeQuery.trim().toLowerCase();
  const activeStream = state.collegeStream !== "all" ? state.streamById.get(state.collegeStream) : null;

  const filtered = state.colleges.filter((c) => {
    if (state.collegeStream !== "all" && !c.streams.includes(state.collegeStream)) return false;
    if (state.collegeCat !== "all" && c.cat !== state.collegeCat) return false;
    if (state.collegeType !== "all" && c.type !== state.collegeType) return false;
    if (state.collegeState !== "all" && c.state !== state.collegeState) return false;
    if (!matchesFee(c.feeL, state.collegeFee)) return false;
    if (!q) return true;
    const streamNames = c.streams.map((id) => state.streamById.get(id)?.name || id).join(" ");
    return [c.name, c.city, c.state, c.cat, c.type, c.note, c.exams.join(" "), streamNames].join(" ").toLowerCase().includes(q);
  });

  const rows = sortColleges(filtered);

  const hasFilter =
    Boolean(q) ||
    state.collegeStream !== "all" ||
    state.collegeCat !== "all" ||
    state.collegeType !== "all" ||
    state.collegeState !== "all" ||
    state.collegeFee !== "all" ||
    state.collegeSort !== "default";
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
      <article class="college-card reveal" id="college-${esc(c.id)}">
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
          ${bookmarkBtn("college", c.id)}
        </div>
      </article>`;
    })
    .join("");

  listEl.querySelectorAll("[data-stream-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setCollegeStream(btn.dataset.streamJump);
    });
  });
  wireBookmarks(listEl);
  revealVisible();
}

function setCollegeStream(id) {
  state.collegeStream = id;
  $("#college-stream").value = id;
  renderColleges();
  const top = $("#colleges");
  if (top) top.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- Streams & courses ---------- */

function renderStreams() {
  $("#stream-list").innerHTML = state.streams
    .map((s) => {
      const count = state.colleges.filter((c) => c.streams.includes(s.id)).length;
      return `
      <article class="stream-card reveal" id="stream-${esc(s.id)}">
        <span class="course-tag ${s.kind === "new" ? "new" : ""}">${s.kind === "new" ? "New-age stream" : "Core stream"}</span>
        <h3>${esc(s.name)}</h3>
        <p class="stream-desc">${esc(s.blurb)}</p>
        <div class="meta-list">
          <div><span>Exams</span><span>${esc(s.exams)}</span></div>
          <div><span>Jobs</span><span>${esc(s.roles)}</span></div>
          <div><span>Start pay</span><span>${esc(s.salary)}</span></div>
          <div><span>Colleges</span><span>${count} in the list</span></div>
        </div>
        <div class="card-foot">
          <button class="link-btn" type="button" data-stream-go="${esc(s.id)}">See colleges</button>
          ${bookmarkBtn("stream", s.id)}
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
  wireBookmarks($("#stream-list"));
  revealVisible();
}

function renderCourses() {
  $("#course-list").innerHTML = state.courses
    .map(
      (c, i) => `
      <article class="course-card reveal" id="course-${i}">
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
        <div class="card-foot">
          ${bookmarkBtn("course", "course-" + i)}
        </div>
      </article>`
    )
    .join("");
  wireBookmarks($("#course-list"));
  revealVisible();
}

/* ---------- Saved tab ---------- */

function savedItemMeta(type, id) {
  if (type === "exam") {
    const exam = state.exams.find((e) => String(e.id) === String(id));
    if (!exam) return null;
    const st = examStatus(exam, new Date());
    return {
      type,
      id,
      title: exam.name,
      sub: st.label,
      badge: st.tone === "open" ? "OPEN" : st.state === "closed" ? "CLOSED" : "TRACKED",
      link: exam.link,
      jump: "exams",
    };
  }
  if (type === "college") {
    const c = state.colleges.find((x) => String(x.id) === String(id));
    if (!c) return null;
    return {
      type,
      id,
      title: c.name,
      sub: `${c.city}, ${c.state} · Fee ${c.fee}`,
      badge: c.cat === "GFTI" ? "Govt" : c.cat,
      link: c.link,
      jump: "colleges",
    };
  }
  if (type === "stream") {
    const s = state.streamById.get(String(id));
    if (!s) return null;
    return {
      type,
      id,
      title: s.name,
      sub: s.blurb,
      badge: s.kind === "new" ? "New-age" : "Core",
      link: "",
      jump: "courses",
    };
  }
  if (type === "course") {
    const idx = Number(String(id).replace("course-", ""));
    const c = state.courses[idx];
    if (!c) return null;
    return {
      type,
      id,
      title: c.name,
      sub: `${c.duration} · ${c.salary}`,
      badge: c.tag,
      link: "",
      jump: "courses",
    };
  }
  return null;
}

function renderSaved() {
  const listEl = $("#saved-list");
  const emptyEl = $("#saved-empty");
  if (!listEl || !emptyEl) return;
  const items = [];
  for (const type of Object.keys(state.saved)) {
    for (const id of state.saved[type]) {
      const meta = savedItemMeta(type, id);
      if (meta) items.push(meta);
    }
  }
  const noteEl = $("#saved-sync-note");
  if (noteEl) {
    if (state.user) {
      noteEl.hidden = false;
      noteEl.innerHTML = `<span class="dot-ok" aria-hidden="true"></span> Synced to <strong>${esc(state.profile?.full_name || state.user.email)}</strong>${state.profile?.grade ? ` · ${esc(state.profile.grade)}` : ""}`;
    } else {
      noteEl.hidden = true;
    }
  }

  emptyEl.hidden = items.length !== 0;
  listEl.innerHTML = items
    .map(
      (m) => `
      <article class="saved-card reveal">
        <div class="saved-card-top">
          <span class="badge waiting">${esc(m.badge)}</span>
          <button class="icon-remove" type="button" data-remove-saved="${esc(m.type)}:${esc(m.id)}" aria-label="Remove ${esc(m.title)}">×</button>
        </div>
        <h3>${esc(m.title)}</h3>
        <p class="small muted">${esc(m.sub)}</p>
        <div class="saved-card-foot">
          <button class="link-btn" type="button" data-saved-jump="${esc(m.jump)}">Open in list</button>
          ${m.link ? `<a class="link-btn" href="${esc(m.link)}" target="_blank" rel="noopener">Official site ↗</a>` : ""}
        </div>
      </article>`
    )
    .join("");

  listEl.querySelectorAll("[data-remove-saved]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const [type, ...rest] = btn.dataset.removeSaved.split(":");
      const id = rest.join(":");
      const list = state.saved[type] || [];
      const idx = list.indexOf(id);
      if (idx !== -1) list.splice(idx, 1);
      persistSavedLocal();
      updateSavedBadge();
      renderSaved();
      await syncSavedItem(type, id, false);
      renderExams(new Date());
      renderColleges();
      renderStreams();
      renderCourses();
    });
  });
  listEl.querySelectorAll("[data-saved-jump]").forEach((btn) => {
    btn.addEventListener("click", () => activateTab(btn.dataset.savedJump));
  });
  updateSavedBadge();
  revealVisible();
}

function wireBookmarks(root) {
  root.querySelectorAll("[data-bookmark]").forEach((btn) => {
    if (btn.dataset.wired) return;
    btn.dataset.wired = "1";
    btn.addEventListener("click", (ev) => toggleSaved(btn.dataset.type, btn.dataset.id, ev));
  });
}

/* ---------- Global search ---------- */

function buildSearchIndex() {
  const index = [];
  for (const e of state.exams) {
    index.push({
      type: "Exam",
      title: e.name,
      sub: e.body,
      hay: [e.name, e.body, e.for, e.goesTo, e.note, e.category].join(" ").toLowerCase(),
      go: () => {
        activateTab("exams");
        const el = document.getElementById(`exam-${e.id}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("flash");
          setTimeout(() => el.classList.remove("flash"), 1600);
        }
      },
    });
  }
  for (const c of state.colleges) {
    const streamNames = c.streams.map((id) => state.streamById.get(id)?.name || id).join(" ");
    index.push({
      type: "College",
      title: c.name,
      sub: `${c.city}, ${c.state} · ${c.cat === "GFTI" ? "Govt" : c.cat}`,
      hay: [c.name, c.city, c.state, c.cat, c.type, c.note, c.exams.join(" "), streamNames].join(" ").toLowerCase(),
      go: () => {
        activateTab("colleges");
        state.collegeQuery = c.name;
        state.collegeStream = "all";
        state.collegeCat = "all";
        state.collegeType = "all";
        state.collegeState = "all";
        state.collegeFee = "all";
        $("#college-search").value = c.name;
        $("#college-stream").value = "all";
        $("#college-cat").value = "all";
        $("#college-state").value = "all";
        $$("#college-type .chip").forEach((ch) => ch.classList.toggle("active", ch.dataset.type === "all"));
        $$("#college-fee .chip").forEach((ch) => ch.classList.toggle("active", ch.dataset.fee === "all"));
        renderColleges();
        const el = document.getElementById(`college-${c.id}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("flash");
          setTimeout(() => el.classList.remove("flash"), 1600);
        }
      },
    });
  }
  for (const s of state.streams) {
    index.push({
      type: "Stream",
      title: s.name,
      sub: s.blurb,
      hay: [s.name, s.short, s.blurb, s.exams, s.roles, s.salary].join(" ").toLowerCase(),
      go: () => {
        activateTab("courses");
        const el = document.getElementById(`stream-${s.id}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("flash");
          setTimeout(() => el.classList.remove("flash"), 1600);
        }
      },
    });
  }
  state.courses.forEach((c, i) => {
    index.push({
      type: "Course",
      title: c.name,
      sub: c.tag,
      hay: [c.name, c.tag, c.duration, c.entrance, c.careers, c.next].join(" ").toLowerCase(),
      go: () => {
        activateTab("courses");
        const el = document.getElementById(`course-${i}`);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("flash");
          setTimeout(() => el.classList.remove("flash"), 1600);
        }
      },
    });
  });
  return index;
}

let searchIndex = [];

function setupSearch() {
  const input = $("#global-search");
  const resultsEl = $("#search-results");
  let active = -1;
  let current = [];

  const close = () => {
    resultsEl.hidden = true;
    resultsEl.innerHTML = "";
    active = -1;
    current = [];
  };

  const render = (q) => {
    const query = q.trim().toLowerCase();
    if (!query) {
      renderResults([], input.value);
      return;
    }
    const words = query.split(/\s+/);
    const scored = [];
    for (const item of searchIndex) {
      let score = 0;
      if (item.title.toLowerCase().startsWith(query)) score += 6;
      else if (item.title.toLowerCase().includes(query)) score += 4;
      if (item.hay.includes(query)) score += 2;
      for (const w of words) if (item.hay.includes(w)) score += 1;
      if (score > 0) scored.push({ item, score });
    }
    scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
    current = scored.slice(0, 8).map((x) => x.item);
    active = current.length ? 0 : -1;
    renderResults(current, q);
  };

  const renderResults = (items, q) => {
    if (!items.length) {
      resultsEl.innerHTML = q.trim()
        ? `<p class="search-empty">No match for “${esc(q.trim())}”. Try "JEE", "CSE" or a city name.</p>`
        : "";
      resultsEl.hidden = !q.trim();
      return;
    }
    resultsEl.innerHTML = items
      .map(
        (it, i) => `
        <button class="search-item ${i === active ? "sel" : ""}" type="button" data-idx="${i}">
          <span class="search-type">${esc(it.type)}</span>
          <span class="search-text"><strong>${esc(it.title)}</strong><span class="small muted">${esc(it.sub)}</span></span>
        </button>`
      )
      .join("");
    resultsEl.hidden = false;
    resultsEl.querySelectorAll("[data-idx]").forEach((btn) => {
      btn.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const item = current[Number(btn.dataset.idx)];
        if (item) {
          close();
          item.go();
        }
      });
    });
  };

  const highlight = () => {
    resultsEl.querySelectorAll(".search-item").forEach((el, i) => el.classList.toggle("sel", i === active));
  };

  input.addEventListener("input", () => render(input.value));
  input.addEventListener("focus", () => {
    if (input.value.trim()) render(input.value);
  });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      close();
      input.blur();
    } else if (e.key === "ArrowDown" && current.length) {
      e.preventDefault();
      active = (active + 1) % current.length;
      highlight();
    } else if (e.key === "ArrowUp" && current.length) {
      e.preventDefault();
      active = (active - 1 + current.length) % current.length;
      highlight();
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = current[active];
      if (item) {
        close();
        input.blur();
        item.go();
      }
    }
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".hero-search")) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) {
      e.preventDefault();
      $("#hero").scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => input.focus(), 250);
    }
  });
  $("#search-focus-btn")?.addEventListener("click", () => {
    $("#hero").scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => input.focus(), 250);
  });
  $$(".quick-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      input.value = chip.dataset.q;
      input.focus();
      render(input.value);
    });
  });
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

/* ---------- Supabase student portal ---------- */

async function initSupabase() {
  if (!hasSupabase()) return;
  try {
    const mod = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    const client = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    state.supabase = client;
    const { data } = await client.auth.getSession();
    if (data?.session?.user) await handleUser(data.session.user);
    client.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_OUT") {
        state.user = null;
        state.profile = null;
        updateAuthUI();
        renderSaved();
      } else if (session?.user && event !== "INITIAL_SESSION" && event !== "TOKEN_REFRESHED") {
        await handleUser(session.user);
      }
    });
  } catch {
    // CDN blocked or offline: the site still works as a guest.
    state.supabase = null;
  }
}

async function ensureProfile(user) {
  if (!state.supabase || !user) return null;
  const meta = user.user_metadata || {};
  const fallbackName = meta.full_name || (user.email ? user.email.split("@")[0] : "Student");
  const base = {
    id: user.id,
    email: user.email,
    full_name: fallbackName,
    grade: meta.grade || "Class 12 (2027 admission)",
    interest: meta.interest || "Still exploring",
  };
  try {
    const { data } = await state.supabase.from("students").select("*").eq("id", user.id).maybeSingle();
    if (data) return data;
    const { data: inserted, error } = await state.supabase
      .from("students")
      .upsert({ ...base, updated_at: new Date().toISOString() }, { onConflict: "id" })
      .select("*")
      .maybeSingle();
    if (error) return base;
    return inserted || base;
  } catch {
    return base;
  }
}

async function handleUser(user) {
  state.user = user;
  state.profile = await ensureProfile(user);
  await mergeSavedWithRemote();
  updateAuthUI();
  renderAllBookmarkStates();
  renderSaved();
}

function updateAuthUI() {
  const label = $("#auth-btn-label");
  const avatar = $("#auth-avatar");
  const greeting = $("#greeting");
  if (state.user) {
    const name = state.profile?.full_name || state.user.email || "Student";
    if (label) label.textContent = String(name).split(" ")[0];
    if (avatar) {
      avatar.hidden = false;
      avatar.textContent = String(name).trim().charAt(0).toUpperCase();
    }
    if (greeting) {
      greeting.hidden = false;
      greeting.innerHTML = `<span class="hello-dot" aria-hidden="true"></span> Welcome back, <strong>${esc(String(name).split(" ")[0])}</strong> · your shortlist is synced.`;
    }
  } else {
    if (label) label.textContent = "Student login";
    if (avatar) avatar.hidden = true;
    if (greeting) {
      greeting.hidden = true;
      greeting.innerHTML = "";
    }
  }
  updateProfileBadge();
}

function openAuth(view = "login") {
  if (state.user && (view === "login" || view === "profile")) {
    // Logged in: open profile view.
    view = "profile";
  }
  setAuthView(view);
  openOverlay($("#auth-modal"));
}

function setAuthView(view) {
  state.authView = view;
  const loggedIn = Boolean(state.user);
  const showProfile = loggedIn && (view === "profile" || view === "login");
  $("#auth-body").hidden = showProfile;
  $("#profile-body").hidden = !showProfile;

  if (showProfile) {
    const p = state.profile || {};
    $("#profile-greet").textContent = (p.full_name || state.user.email || "Student").split(" ")[0];
    $("#profile-name").value = p.full_name || "";
    $("#profile-email").value = state.user.email || "";
    $("#profile-grade").value = p.grade || "Class 12 (2027 admission)";
    $("#profile-interest").value = p.interest || "Still exploring";
    updateSavedBadge();
    return;
  }

  // Logged out auth views.
  $$(".auth-tab").forEach((t) => t.classList.toggle("active", t.dataset.authView === view));
  const notices = $("#auth-notice");
  notices.hidden = true;
  notices.className = "auth-notice";

  const nameField = $("#auth-name")?.closest(".field");
  $$(".signup-only").forEach((el) => (el.hidden = view !== "signup"));
  if (nameField) nameField.hidden = view !== "signup";

  const pwField = $("#auth-password-field");
  if (pwField) pwField.hidden = view === "reset";
  const pwInput = $("#auth-password");
  if (pwInput) pwInput.autocomplete = view === "signup" ? "new-password" : "current-password";

  const submit = $("#auth-submit");
  const forgot = $("#auth-forgot");
  if (view === "login") {
    $("#auth-title").textContent = "Welcome back";
    $("#auth-sub").textContent = "Log in to sync your saved items across devices.";
    submit.textContent = "Log in";
    if (forgot) forgot.hidden = false;
  } else if (view === "signup") {
    $("#auth-title").textContent = "Create your free profile";
    $("#auth-sub").textContent = "Save colleges and exams, and get a verification email.";
    submit.textContent = "Create account";
    if (forgot) forgot.hidden = true;
  } else {
    $("#auth-title").textContent = "Reset your password";
    $("#auth-sub").textContent = "Enter your email and we will send a reset link.";
    submit.textContent = "Send reset link";
    if (forgot) forgot.hidden = true;
  }
  if (!hasSupabase()) {
    showAuthNotice("Student portal is not configured yet. Add your Supabase keys in script.js.", "warn");
  }
}

function showAuthNotice(text, kind = "info") {
  const notices = $("#auth-notice");
  notices.hidden = false;
  notices.className = `auth-notice ${kind}`;
  notices.textContent = text;
}

async function submitAuthForm(e) {
  e.preventDefault();
  const view = state.authView;
  const email = $("#auth-email").value.trim();
  const password = $("#auth-password").value;
  const name = $("#auth-name").value.trim();
  const grade = $("#auth-grade").value;
  const interest = $("#auth-interest").value;

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showAuthNotice("Enter a valid email address.", "error");
    return;
  }
  if (!hasSupabase()) {
    showAuthNotice("Student portal is not configured yet. Add your Supabase keys in script.js.", "warn");
    return;
  }
  if (view === "signup") {
    if (!name) {
      showAuthNotice("Enter your full name.", "error");
      return;
    }
    if (password.length < 6) {
      showAuthNotice("Use a password with at least 6 characters.", "error");
      return;
    }
  } else if (view === "login") {
    if (!password) {
      showAuthNotice("Enter your password.", "error");
      return;
    }
  }

  const submit = $("#auth-submit");
  submit.disabled = true;
  submit.textContent = "Please wait…";
  try {
    if (view === "signup") {
      const { data, error } = await state.supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name, grade, interest },
          emailRedirectTo: window.location.origin + window.location.pathname,
        },
      });
      if (error) {
        showAuthNotice(error.message, "error");
      } else if (data?.session?.user) {
        await handleUser(data.session.user);
        closeOverlay($("#auth-modal"));
        toast("Account created. Welcome to PCMC Compass!", "success");
      } else {
        showAuthNotice("Check your inbox. We sent a verification link to " + email + ".", "success");
        $("#auth-form").reset();
      }
    } else if (view === "login") {
      const { data, error } = await state.supabase.auth.signInWithPassword({ email, password });
      if (error) {
        showAuthNotice(error.message, "error");
      } else if (data?.user) {
        await handleUser(data.user);
        closeOverlay($("#auth-modal"));
        toast("Logged in. Your shortlist is synced.", "success");
      }
    } else {
      const { error } = await state.supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname,
      });
      if (error) showAuthNotice(error.message, "error");
      else showAuthNotice("Password reset link sent. Check your email.", "success");
    }
  } catch {
    showAuthNotice("Network problem. Check your connection and try again.", "error");
  } finally {
    submit.disabled = false;
    submit.textContent = view === "signup" ? "Create account" : view === "reset" ? "Send reset link" : "Log in";
  }
}

async function submitProfileForm(e) {
  e.preventDefault();
  if (!state.user || !state.supabase) return;
  const btn = $("#profile-save");
  const patch = {
    id: state.user.id,
    email: state.user.email,
    full_name: $("#profile-name").value.trim() || "Student",
    grade: $("#profile-grade").value,
    interest: $("#profile-interest").value,
    updated_at: new Date().toISOString(),
  };
  btn.disabled = true;
  btn.textContent = "Saving…";
  try {
    const { error } = await state.supabase.from("students").upsert(patch, { onConflict: "id" });
    if (error) {
      toast("Could not save profile: " + error.message, "error");
    } else {
      state.profile = { ...(state.profile || {}), ...patch };
      const meta = state.user.user_metadata || {};
      await state.supabase.auth.updateUser({
        data: {
          ...meta,
          full_name: patch.full_name,
          grade: patch.grade,
          interest: patch.interest,
        },
      });
      $("#profile-greet").textContent = patch.full_name.split(" ")[0];
      updateAuthUI();
      renderSaved();
      toast("Profile updated.", "success");
    }
  } catch {
    toast("Network problem. Try again.", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Save changes";
  }
}

function renderAllBookmarkStates() {
  renderExams(new Date());
  renderColleges();
  renderStreams();
  renderCourses();
}

/* ---------- Overlay helpers ---------- */

function openOverlay(el) {
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add("open"));
  document.body.classList.add("no-scroll");
}

function closeOverlay(el) {
  el.classList.remove("open");
  document.body.classList.remove("no-scroll");
  setTimeout(() => {
    if (!document.querySelector(".overlay.open")) el.hidden = true;
  }, 220);
}

/* ---------- Feedback drawer (Web3Forms) ---------- */

function openFeedback() {
  const modal = $("#feedback-modal");
  $("#feedback-form-wrap").hidden = false;
  $("#feedback-success").hidden = true;
  $("#feedback-modal").querySelector(".drawer").scrollTop = 0;
  openOverlay(modal);
}

function setupFeedback() {
  ["#feedback-fab", "#alerts-feedback-btn", "#footer-feedback-btn"].forEach((sel) => {
    $(sel)?.addEventListener("click", openFeedback);
  });
  $("#feedback-close").addEventListener("click", () => closeOverlay($("#feedback-modal")));
  $("#feedback-modal").addEventListener("click", (e) => {
    if (e.target === $("#feedback-modal")) closeOverlay($("#feedback-modal"));
  });
  $("#feedback-again").addEventListener("click", () => {
    $("#feedback-form").reset();
    $("#feedback-form-wrap").hidden = false;
    $("#feedback-success").hidden = true;
  });
  $$("#feedback-cats .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      state.feedbackCat = chip.dataset.cat;
      $$("#feedback-cats .chip").forEach((c) => c.classList.toggle("active", c === chip));
    });
  });

  $("#feedback-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("#feedback-name").value.trim();
    const email = $("#feedback-email").value.trim();
    const message = $("#feedback-message").value.trim();
    const btn = $("#feedback-submit");
    if (message.length < 5) {
      toast("Write a few more words in your message.", "error");
      $("#feedback-message").focus();
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast("That email looks wrong. Fix it or leave it empty.", "error");
      return;
    }
    if (!hasWeb3Forms()) {
      toast("Feedback form is not set up yet. Add your Web3Forms key in script.js.", "error");
      return;
    }
    btn.disabled = true;
    btn.textContent = "Sending…";
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: WEB3FORMS_ACCESS_KEY,
          subject: `[PCMC Compass · ${state.feedbackCat}] ${name || (email ? email : "New feedback")}`.slice(0, 120),
          from_name: name || "PCMC Compass visitor",
          email: email || FEEDBACK_TO_EMAIL,
          replyto: email || undefined,
          category: state.feedbackCat,
          message: message,
          page: window.location.href,
          botcheck: false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        throw new Error(data.message || "Could not send feedback");
      }
      $("#feedback-form").reset();
      $$("#feedback-cats .chip").forEach((c) => c.classList.toggle("active", c.dataset.cat === "Bug"));
      state.feedbackCat = "Bug";
      $("#feedback-form-wrap").hidden = true;
      $("#feedback-success").hidden = false;
    } catch {
      toast("Could not send feedback. Check your connection and try again.", "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "Send feedback";
    }
  });
}

/* ---------- Wire up ---------- */

async function init() {
  setupTheme();
  $("#exam-list").innerHTML = skeletons(6, 4);
  $("#college-list").innerHTML = skeletons(6, 3);
  $("#stream-list").innerHTML = skeletons(4, 3);
  $("#course-list").innerHTML = skeletons(4, 3);

  await load();
  state.saved = loadSavedLocal();
  updateSavedBadge();
  setupTabs();
  setupReveal();
  setupSearch();
  fillStreamSelect();

  const now = new Date();
  renderSummary(now);
  renderExams(now);
  renderColleges();
  renderStreams();
  renderCourses();
  renderSaved();
  searchIndex = buildSearchIndex();
  setupNotifyButton();
  runBrowserAlerts();

  // Portal wiring
  $("#auth-open-btn").addEventListener("click", () => openAuth(state.user ? "profile" : "login"));
  $("#alerts-auth-btn").addEventListener("click", () => openAuth(state.user ? "profile" : "signup"));
  $("#auth-close").addEventListener("click", () => closeOverlay($("#auth-modal")));
  $("#auth-modal").addEventListener("click", (e) => {
    if (e.target === $("#auth-modal")) closeOverlay($("#auth-modal"));
  });
  $$(".auth-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.authView = tab.dataset.authView;
      setAuthView(state.authView);
    });
  });
  $("#auth-form").addEventListener("submit", submitAuthForm);
  $("#profile-form").addEventListener("submit", submitProfileForm);
  $("#auth-forgot").addEventListener("click", () => {
    state.authView = "reset";
    setAuthView("reset");
  });
  $("#auth-logout").addEventListener("click", async () => {
    if (state.supabase) await state.supabase.auth.signOut();
    state.user = null;
    state.profile = null;
    updateAuthUI();
    closeOverlay($("#auth-modal"));
    renderSaved();
    toast("Logged out.", "info");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!$("#auth-modal").hidden) closeOverlay($("#auth-modal"));
      if (!$("#feedback-modal").hidden) closeOverlay($("#feedback-modal"));
    }
  });
  setupFeedback();
  initSupabase();

  // Filters
  $("#exam-filters").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.examFilter = btn.dataset.filter;
    $$("#exam-filters .chip").forEach((c) => c.classList.toggle("active", c === btn));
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
  $("#college-state").addEventListener("change", (e) => {
    state.collegeState = e.target.value;
    renderColleges();
  });
  $("#college-type").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.collegeType = btn.dataset.type;
    $$("#college-type .chip").forEach((c) => c.classList.toggle("active", c === btn));
    renderColleges();
  });
  $("#college-fee").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.collegeFee = btn.dataset.fee;
    $$("#college-fee .chip").forEach((c) => c.classList.toggle("active", c === btn));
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
    state.collegeState = "all";
    state.collegeFee = "all";
    state.collegeQuery = "";
    state.collegeSort = "default";
    $("#college-stream").value = "all";
    $("#college-cat").value = "all";
    $("#college-state").value = "all";
    $("#college-sort").value = "default";
    $("#college-search").value = "";
    $$("#college-type .chip").forEach((c) => c.classList.toggle("active", c.dataset.type === "all"));
    $$("#college-fee .chip").forEach((c) => c.classList.toggle("active", c.dataset.fee === "all"));
    renderColleges();
  });
  $("#ics-all").addEventListener("click", () => downloadIcs(state.exams, "pcmc-exam-dates.ics"));

  // Reveal elements that are already on screen.
  revealVisible();
}

init().catch((err) => {
  console.error(err);
  const next = document.querySelector("#next-action");
  if (next) next.textContent = "Could not load the data. Open the site with a web server, not as a local file.";
});
