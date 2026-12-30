import {
  examStatus,
  sortExams,
  buildAlerts,
  nextActionable,
  fmtDate,
  toDay,
  dayOf,
  diffDays,
} from "./status.js?v=9";
import { translate } from "./i18n.js?v=17";

/* ============================================================
   API KEYS — fill these before deploying to your domain
   ============================================================ */
const SUPABASE_URL = "https://dwpafsdjzfbereljsgon.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Rbfr0nBG3M7UgIs5WjyhDw_U3TZq86u";
const WEB3FORMS_ACCESS_KEY = "4875bfa8-7378-401b-87f2-1369c09d7c96";

const FEEDBACK_TO_EMAIL = "ritvikkunjur@gmail.com";
const SAVED_KEY = "pcmc-compass-saved";
const THEME_KEY = "pcmc-compass-theme";
const LANG_KEY = "pcmc-compass-lang";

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
  collegeType: "all",
  collegeState: "all",
  collegeBudget: "all",
  collegeCategory: "all",
  collegeExam: "all",
  collegeQuery: "",
  collegeSort: "default",
  collegePage: 1,
  quickEntry: null,
  pinnedCollege: null,
  allStates: [],
  includeUnverified: true, // ON by default so imported colleges with null fees are never hidden
  showHostel: false,
  tfwOnly: false,
  scholarshipOnly: false,
  remoteColleges: { active: false, rows: [], total: 0, loading: false, disabled: false },
  saved: { exam: [], college: [], stream: [], course: [] },
  savedHydrated: [],
  savedHydrateTried: new Set(),
  user: null,
  profile: null,
  userProfile: null,
  lang: "en",
  supabase: null,
  authView: "login",
  feedbackCat: "Bug",
  toastTimer: null,
  liveUpdates: null,
  costMode: false,
  compare: [],
  pred: { active: false, exam: "jeemain", score: null, cat: "General", state: "Other", filter: "all" },
};

/* ---------- Offline / fallback snapshot (used only if every fetch fails) ---------- */
const FALLBACK_DATA = {
  exams: {
    meta: { verified: "2026-12-29" },
    exams: [
      { id: "jee-main-s2", name: "JEE Main 2027 — Session 2", body: "National Testing Agency (NTA)", category: "national", for: "NITs, IIITs and other government colleges. Also the gateway to JEE Advanced.", goesTo: "NITs, IIITs and GFTIs (via JoSAA); gateway to JEE Advanced.", link: "https://jeemain.nta.nic.in/", regStart: "2027-01-05", regEnd: "2027-02-03", regText: "5 Jan – 3 Feb 2027 (late fee 4–7 Feb 2027)", examStart: "2027-04-02", examText: "2 Apr 2027", fee: "₹1,000 (General, per paper, approx.)", note: "Check the official NTA site for the latest notice.", regStatus: "announced", examStatus: "announced" },
      { id: "bitsat-s1", name: "BITSAT 2027 — Session 1", body: "BITS Pilani", category: "private", for: "BITS Pilani, Goa and Hyderabad campuses.", goesTo: "BITS campuses only.", link: "https://admissions.bits-pilani.ac.in/", regStart: "2026-12-28", regEnd: "2027-03-23", regText: "28 Dec 2026 – 23 Mar 2027", examStart: "2027-04-20", examText: "20 Apr 2027", fee: "₹3,700 (approx.)", note: "Check the official BITS site.", regStatus: "announced", examStatus: "announced" },
      { id: "gujcet", name: "GUJCET 2027", body: "Gujarat Secondary and Higher Secondary Education Board", category: "state", for: "Admission to engineering and pharmacy colleges in Gujarat.", goesTo: "Gujarat state colleges.", link: "https://gujcet.gseb.org/", regStart: "2026-12-16", regEnd: "2026-12-30", regText: "16–30 Dec 2026", examStart: "2027-03-28", examText: "28 Mar 2027", fee: "₹1,000 (approx.)", note: "Check the official GSEB site.", regStatus: "announced", examStatus: "announced" },
    ],
  },
  colleges: {
    meta: { verified: "2026-12-29" },
    colleges: [
      { id: "iit-madras", name: "IIT Madras", city: "Chennai", state: "Tamil Nadu", cat: "IIT", type: "Government", exams: ["JEE Advanced"], streams: ["cse", "ai", "ece", "mech"], fee: "≈₹2.6–3.2L/yr (with hostel)", feeL: 2.9, pkg: "Not published as one overall average", pkgL: null, note: "Top placements. Known for CSE, core branches and Aerospace.", link: "https://www.iitm.ac.in/" },
      { id: "nit-trichy", name: "NIT Tiruchirappalli", city: "Tiruchirappalli", state: "Tamil Nadu", cat: "NIT", type: "Government", exams: ["JEE Main"], streams: ["cse", "ai", "ece", "ee", "mech", "civil", "chem"], fee: "≈₹1.8L/yr", feeL: 1.8, pkg: "₹14–16 LPA (reported)", pkgL: 15, note: "Top NIT with strong placements.", link: "https://www.nitt.edu/" },
      { id: "bits-pilani", name: "BITS Pilani", city: "Pilani", state: "Rajasthan", cat: "Private", type: "Private", exams: ["BITSAT"], streams: ["cse", "ai", "ece", "mech", "chem"], fee: "≈₹5.5L/yr (with hostel)", feeL: 5.5, pkg: "₹18–20 LPA (reported)", pkgL: 19, note: "Top private university with strong placements.", link: "https://www.bits-pilani.ac.in/" },
    ],
  },
  streams: {
    meta: { verified: "2026-12-29" },
    streams: [
      { id: "cse", name: "Computer Science & IT", short: "CSE / IT", kind: "core", blurb: "Software, algorithms, systems and networks. The most popular engineering stream.", exams: "JEE Main, JEE Advanced, state CETs, BITSAT, VITEEE, SRMJEEE, MET, COMEDK", roles: "Software engineer, developer, data engineer, DevOps engineer", salary: "₹4–12 LPA (₹20 LPA+ in top IITs and NITs)" },
      { id: "ai", name: "AI & Machine Learning", short: "AI / ML", kind: "new", blurb: "Machine learning, data and intelligent systems.", exams: "JEE Main, JEE Advanced, state CETs, BITSAT, VITEEE, SRMJEEE", roles: "ML engineer, data scientist, AI engineer", salary: "₹6–15 LPA (₹25 LPA+ in top colleges)" },
    ],
  },
  courses: {
    meta: { verified: "2026-12-29" },
    courses: [
      { name: "B.Tech in Computer Science & Engineering (CSE)", duration: "4 years", entrance: "JEE Main, JEE Advanced, state CETs, BITSAT, VITEEE, SRMJEEE", fees: "₹2–8 lakh total in government colleges; ₹4–16 lakh total in private colleges", salary: "₹4–12 LPA (₹20 LPA+ in top IITs and NITs)", careers: "Software engineer, data engineer, developer", next: "M.Tech, MS, MBA or jobs", tag: "Tech" },
    ],
  },
  liveUpdates: { meta: { lastChecked: "2026-12-29T18:00:00+05:30", verified: "2026-12-29" }, portals: [], circulars: [] },
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const TABS = ["exams", "colleges", "courses", "saved"];

/* ---------- Language (English | हिन्दी) ---------- */

function t(key, vars) {
  return translate(state.lang, key, vars);
}

function setupLanguage() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "hi" || saved === "en") state.lang = saved;
  } catch {
    /* ignore */
  }
}

function applyLanguage() {
  document.documentElement.lang = state.lang === "hi" ? "hi" : "en";
  $$("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  $$("[data-i18n-ph]").forEach((el) => {
    el.setAttribute("placeholder", t(el.dataset.i18nPh));
  });
  $$("[data-i18n-aria]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.i18nAria));
  });
  const langBtn = $("#lang-toggle");
  if (langBtn) {
    langBtn.setAttribute("aria-label", t("langSwitchAria"));
    langBtn.setAttribute("aria-pressed", state.lang === "hi" ? "true" : "false");
    langBtn.innerHTML =
      `<span class="lang-opt ${state.lang === "en" ? "on" : ""}">EN</span>` +
      `<span class="lang-sep" aria-hidden="true">|</span>` +
      `<span class="lang-opt ${state.lang === "hi" ? "on" : ""}">हिं</span>`;
  }
  if (typeof refreshWizardText === "function") refreshWizardText();
  const authLabel = $("#auth-btn-label");
  if (authLabel && !state.user) authLabel.textContent = t("studentLogin");
  // Re-render dynamic views so card labels and helper text follow the language.
  renderColleges();
  renderExams(new Date());
  renderStreams();
  renderCourses();
  renderSaved();
  const compareModal = $("#compare-modal");
  if (compareModal && !compareModal.hidden) renderCompareModal();
  populateDashboard();
  if (typeof renderGuardrail === "function") renderGuardrail();
}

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

/* ---------- Data load (resilient: timeout, retry, CDN fallback, offline snapshot) ---------- */

async function fetchJson(path, validate) {
  const urls = [
    path,
    "https://cdn.jsdelivr.net/gh/ritkungitar/pcmc-compass@main/" + path,
  ];
  for (const url of urls) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 6000);
        const res = await fetch(url, { signal: ctrl.signal, cache: attempt === 0 ? "default" : "reload" });
        clearTimeout(timer);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const data = await res.json();
        if (validate && !validate(data)) throw new Error("Unexpected data shape");
        return data;
      } catch {
        // try next attempt / next source
      }
    }
  }
  return null;
}

async function load() {
  const [examsR, collegesR, streamsR, coursesR, liveR] = await Promise.allSettled([
    fetchJson("exams.json", (d) => Array.isArray(d?.exams) && d.exams.length > 0),
    fetchJson("colleges.json", (d) => Array.isArray(d?.colleges) && d.colleges.length > 0),
    fetchJson("streams.json", (d) => Array.isArray(d?.streams) && d.streams.length > 0),
    fetchJson("courses.json", (d) => Array.isArray(d?.courses) && d.courses.length > 0),
    fetchJson("data/live_updates.json", (d) => Array.isArray(d?.circulars) || Array.isArray(d?.portals)),
  ]);
  const pick = (r, fallback) => (r.status === "fulfilled" && r.value ? r.value : fallback);
  let fellBack = false;
  const useFallback = (r, fallback) => {
    const v = pick(r, fallback);
    if (v === fallback) fellBack = true;
    return v;
  };
  const exams = useFallback(examsR, FALLBACK_DATA.exams);
  const colleges = useFallback(collegesR, FALLBACK_DATA.colleges);
  const streams = useFallback(streamsR, FALLBACK_DATA.streams);
  const courses = useFallback(coursesR, FALLBACK_DATA.courses);
  const live = pick(liveR, FALLBACK_DATA.liveUpdates);

  state.exams = exams.exams;
  state.colleges = colleges.colleges.map((c) => ({ ...c, isCurated: true }));
  state.streams = streams.streams;
  state.courses = courses.courses;
  state.liveUpdates = live;
  state.streamById = new Map(state.streams.map((s) => [s.id, s]));
  const verified = exams.meta?.verified;
  if (verified) {
    const el = $("#verified-date");
    if (el) el.textContent = fmtDate(verified);
  }
  if (fellBack) {
    // Use console.warn (not error) and tell the user softly.
    console.warn("Some data files could not be loaded. Showing the built-in snapshot.");
    setTimeout(() => toast("Live data was slow to load. Showing a basic snapshot.", "info"), 400);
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
  // Reveal anything that is on screen now. Watch anything else, so newly added
  // elements (filter changes, tab switches) never stay hidden below the fold.
  $$(".reveal:not(.in)").forEach((el) => {
    if (!revealObserver) {
      el.classList.add("in");
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      el.classList.add("in");
      revealObserver.unobserve(el);
    } else {
      revealObserver.observe(el);
    }
  });
}

function updateBento() {
  // Always show the real numbers right away. No scroll or async dependency.
  const values = {
    exams: state.exams.length,
    colleges: state.colleges.length,
    streams: state.streams.length,
    states: new Set(state.colleges.map((c) => c.state).filter(Boolean)).size,
  };
  const els = $$("[data-counter]");
  els.forEach((el, i) => {
    const key = el.dataset.metric || Object.keys(values)[i];
    const target = values[key];
    if (target == null) return;
    el.dataset.counter = String(target);
    el.dataset.done = "1";
    el.textContent = target > 0 ? String(target) : "–";
  });
}

function setupCounters() {
  // Kept for compatibility: numbers are already final, so nothing waits on scroll.
  updateBento();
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
  const setStat = (sel, value) => {
    const el = $(sel);
    if (el) el.textContent = value;
  };
  setStat("#stat-open", open.length);
  setStat("#stat-soon", closingSoon.length);
  setStat("#stat-check", checkNow.length);
  setStat("#stat-total", state.exams.length);
  const todayEl = $("#panel-today");
  if (todayEl) {
    todayEl.textContent = now.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  }

  const next = nextActionable(state.exams, now);
  const nextEl = $("#next-action");
  if (!nextEl) return;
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

// Upcoming admission timeline built only from official dates already in exams.json.
function examTimelineEvents(now) {
  const today = dayOf(now);
  const events = [];
  for (const exam of state.exams) {
    const add = (dateIso, kind, label) => {
      if (!dateIso) return;
      const ms = toDay(dateIso);
      if (ms == null || !Number.isFinite(ms) || ms < today) return;
      events.push({ date: dateIso, ms, kind, label, exam, days: diffDays(today, ms) });
    };
    add(exam.regStart, "open", "Applications open");
    add(exam.regEnd, "close", "Last date to apply");
    add(exam.examStart, "exam", "Exam starts");
  }
  events.sort((a, b) => a.ms - b.ms || a.exam.name.localeCompare(b.exam.name));
  return events;
}

function renderExamTimeline(now) {
  const list = $("#timeline-list");
  const panel = $("#exam-timeline");
  if (!list || !panel) return;
  const events = examTimelineEvents(now).slice(0, 10);
  panel.hidden = !events.length;
  if (!events.length) {
    list.innerHTML = "";
    return;
  }
  const kindIcon = { open: "▶", close: "⏳", exam: "📝" };
  list.innerHTML = events
    .map((ev) => {
      const when = ev.days === 0 ? "Today" : ev.days === 1 ? "Tomorrow" : `in ${ev.days} days`;
      const d = new Date(ev.ms);
      const dayNum = d.getUTCDate();
      const mon = d.toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" });
      return `
        <li class="timeline-item kind-${ev.kind}">
          <span class="timeline-date" aria-hidden="true"><strong>${dayNum}</strong><span>${esc(mon)}</span></span>
          <span class="timeline-copy">
            <span class="timeline-kind">${kindIcon[ev.kind] || "•"} ${esc(ev.label)} · <strong>${esc(when)}</strong></span>
            <a class="timeline-exam" href="#exam-${esc(ev.exam.id)}" data-exam-jump="${esc(ev.exam.id)}">${esc(ev.exam.name)}</a>
            <span class="small muted">${esc(ev.kind === "exam" ? ev.exam.examText : ev.exam.regText)}</span>
          </span>
          <button class="link-btn timeline-add" type="button" data-ics="${esc(ev.exam.id)}">+ Calendar</button>
        </li>`;
    })
    .join("");
  list.querySelectorAll("[data-ics]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const exam = state.exams.find((e) => e.id === btn.dataset.ics);
      if (exam) downloadIcs([exam], `${exam.id}.ics`);
    });
  });
  list.querySelectorAll("[data-exam-jump]").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const el = document.getElementById(`exam-${link.dataset.examJump}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.classList.add("flash");
        setTimeout(() => el.classList.remove("flash"), 1600);
      }
    });
  });
}

function setupTimelineCalendar() {
  $("#timeline-ics")?.addEventListener("click", () => {
    const events = examTimelineEvents(new Date());
    const ids = [...new Set(events.map((ev) => ev.exam.id))];
    const exams = state.exams.filter((e) => ids.includes(e.id));
    if (exams.length) downloadIcs(exams, "pcmc-compass-upcoming-dates.ics");
  });
}

function renderExams(now) {
  renderExamTimeline(now);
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
      <article class="exam-card ${isOpen ? "is-open" : ""}" id="exam-${esc(exam.id)}">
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
  const count = state.remoteColleges.active
    ? state.remoteColleges.total || 0
    : state.colleges.filter((c) => c.streams.includes(s.id)).length;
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

/* ---------- College predictor (indicative chances) ---------- */

function hash01(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

const PRED_EXAMS = {
  jeemain: { label: "Percentile (0–100)", placeholder: "e.g. 98.5", min: 0, max: 100, step: 0.01, better: "high" },
  kcet: { label: "KCET rank", placeholder: "e.g. 12000", min: 1, max: 250000, step: 1, better: "low" },
  comedk: { label: "COMEDK rank", placeholder: "e.g. 15000", min: 1, max: 250000, step: 1, better: "low" },
  bitsat: { label: "BITSAT score (out of 390)", placeholder: "e.g. 275", min: 0, max: 390, step: 1, better: "high" },
};

function acceptsPredExam(c, key) {
  const ex = (c.exams || []).join(" ").toLowerCase();
  if (key === "jeemain") return ex.includes("jee main");
  if (key === "bitsat") return ex.includes("bitsat") || /^bits\b/i.test(c.name);
  if (key === "kcet") return ex.includes("kcet") || (c.state === "Karnataka" && c.cat !== "IIT");
  if (key === "comedk") return ex.includes("comedk") || (c.state === "Karnataka" && c.type === "Private" && c.cat !== "IIT");
  return false;
}

// Approximate closing threshold for a college under the chosen exam.
// Returns a percentile (higher is better), a rank (lower is better) or a BITSAT score.
function predThreshold(c, key, cat, homeState) {
  const h = hash01(c.id);
  const pkg = c.pkgL || 0;
  const relax = { General: 0, EWS: 1, "OBC-NCL": 1, "SC/ST": 2 }[cat] || 0;
  const sameState = homeState && homeState === c.state;

  if (key === "jeemain") {
    if (c.cat === "IIT") return null; // IITs take JEE Advanced, not JEE Main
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

  if (key === "bitsat") {
    if (!acceptsPredExam(c, "bitsat")) return null;
    let base = 205 + 110 * h;
    base -= { General: 0, EWS: 8, "OBC-NCL": 12, "SC/ST": 30 }[cat] || 0;
    return base;
  }
  return null;
}

function chanceFor(c) {
  if (!state.pred.active || state.pred.score == null) return null;
  const key = state.pred.exam;
  const req = predThreshold(c, key, state.pred.cat, state.pred.state);
  if (req == null) return null;
  const score = state.pred.score;
  let label;
  if (PRED_EXAMS[key].better === "high") {
    const margin = key === "jeemain" ? score - req : score - req;
    const band = key === "bitsat" ? 15 : 0.8;
    label = margin >= band ? "Safe" : margin >= -band ? "Target" : "Reach";
  } else {
    const ratio = score / req;
    label = ratio <= 0.85 ? "Safe" : ratio <= 1.2 ? "Target" : "Reach";
  }
  return { label, tone: label.toLowerCase() };
}

/* ---------- Cost view helpers (parent mode) ---------- */

const HOSTEL_MESS_TOTAL = 3.0; // ₹ lakh over 4 years (approx.)

function fourYearTotal(feeL) {
  if (feeL == null) return null;
  return feeL * 4 + HOSTEL_MESS_TOTAL;
}

function roiRatio(feeL, pkgL) {
  if (feeL == null || pkgL == null) return null;
  const total = fourYearTotal(feeL);
  if (!total) return null;
  return pkgL / total;
}

function fmtLakh(n) {
  return "₹" + (Math.round(n * 10) / 10).toFixed(1) + "L";
}

const COLLEGE_PAGE_SIZE = 24;
const COLLEGE_COLUMNS =
  "id,slug,name,city,district,state,type,exam_accepted,annual_fee_min,annual_fee_max,hostel_fee_est,category_support,tfw_available,scholarship_friendly,official_url,is_curated,meta";

function feeRupees(c) {
  if (typeof c.feeMin === "number") return c.feeMin;
  if (c.feeL != null) return Number(c.feeL) * 100000;
  return null;
}

function matchesBudget(c, bucket, includeUnverified) {
  if (bucket === "all") return true;
  const fee = feeRupees(c);
  if (fee == null) return Boolean(includeUnverified);
  if (bucket === "u25k") return fee < 25000;
  if (bucket === "25k-1l") return fee >= 25000 && fee < 100000;
  if (bucket === "1l-3l") return fee >= 100000 && fee <= 300000;
  if (bucket === "3l+") return fee > 300000;
  return true;
}

const normText = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

function examMatches(exams, chip) {
  if (chip === "all") return true;
  // A "|" value matches any of the listed exams (used by homepage quick-entry cards).
  const wants = String(chip).split("|").map(normText).filter(Boolean);
  if (!wants.length) return true;
  return (exams || []).some((e) => {
    const n = normText(e);
    return wants.some((w) => n.includes(w));
  });
}

// Search link for colleges whose official website is not linked yet.
// Bing is used because Google often shows a captcha ("sorry") page to visitors.
function officialSearchUrl(c) {
  const place = [c.city, c.state].filter(Boolean).join(" ");
  const q = [c.name, place, "official website"].filter(Boolean).join(" ");
  return `https://www.bing.com/search?q=${encodeURIComponent(q)}`;
}

// Scholarship / TFW flags. Government colleges are assumed scholarship/TFW friendly
// (AICTE TFW scheme and NSP/state scholarships). Always check the official site.
function hasTfw(c) {
  if (typeof c.tfw === "boolean" && c.tfw) return true;
  return c.tfw == null && c.type === "Government";
}

function hasScholarship(c) {
  if (typeof c.scholarshipFriendly === "boolean" && c.scholarshipFriendly) return true;
  return c.scholarshipFriendly == null && c.type === "Government";
}

function matchesType(c, typeChip) {
  if (typeChip === "all") return true;
  const cat = c.cat || "";
  const topGovt = ["IIT", "NIT", "IIIT", "GFTI"];
  if (typeChip === "govt-top") return topGovt.includes(cat);
  if (typeChip === "state") {
    return cat === "State" || cat === "Autonomous" || (c.type === "Government" && !topGovt.includes(cat));
  }
  if (typeChip === "autonomous") return c.type === "Autonomous" || cat === "Autonomous" || Boolean(c.autonomous);
  if (typeChip === "private") return c.type === "Private" || cat === "Private" || cat === "Deemed";
  return true;
}

function matchesCategory(c, category) {
  if (category === "all") return true;
  const support = c.categorySupport || [];
  if (!support.length) return true; // support not confirmed yet: keep it visible
  const norm = support.map(normText);
  if (norm.includes("all") || norm.includes("general")) return true;
  return norm.includes(normText(category));
}

function matchesCommonFilters(c) {
  if (state.collegeType !== "all" && !matchesType(c, state.collegeType)) return false;
  if (!matchesBudget(c, state.collegeBudget, state.includeUnverified)) return false;
  if (!matchesCategory(c, state.collegeCategory)) return false;
  if (!examMatches(c.exams, state.collegeExam)) return false;
  if (state.tfwOnly && !hasTfw(c)) return false;
  if (state.scholarshipOnly && !hasScholarship(c)) return false;
  return true;
}

function fmtRupees(n) {
  if (n == null) return "Check official site";
  if (n >= 100000) return Math.round(n / 10000) / 10 + "L";
  if (n >= 1000) return Math.round(n / 1000) + "k";
  return String(n);
}

function feeTextFor(c) {
  if (c.fee) return c.fee;
  const min = c.feeMin;
  const max = c.feeMax;
  if (min == null && max == null) return t("notHere");
  if (min != null && max != null && min !== max) return `≈₹${fmtRupees(min)}–${fmtRupees(max)}/yr`;
  return `≈₹${fmtRupees(min ?? max)}/yr`;
}

// Derive stream ids from course names when an imported college has no streams array yet.
// Keep this in sync with scripts/backfill-streams.mjs.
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
  const list = Array.isArray(courses) ? courses : [];
  const out = new Set();
  for (const c of list) {
    const name = typeof c === "string" ? c : c?.name || "";
    for (const id of streamsForCourse(name)) out.add(id);
  }
  return [...out];
}

function collegeFromRow(r) {
  const m = r.meta || {};
  const rowStreams = Array.isArray(m.streams) && m.streams.length ? m.streams : deriveStreamsFromCourses(m.courses);
  return {
    id: r.slug || m.id || String(r.id),
    name: r.name || m.name || "College",
    city: r.city || m.city || "",
    state: r.state || m.state || "",
    cat: m.cat || (r.type === "Government" ? "GFTI" : r.type === "Private" ? "Private" : r.type || ""),
    type: m.type || r.type || "",
    exams: Array.isArray(r.exam_accepted) && r.exam_accepted.length ? r.exam_accepted : m.exams || [],
    streams: rowStreams,
    fee: m.fee || "",
    feeL: typeof m.feeL === "number" ? m.feeL : r.annual_fee_min != null ? r.annual_fee_min / 100000 : null,
    feeMin: r.annual_fee_min,
    feeMax: r.annual_fee_max,
    hostel: r.hostel_fee_est,
    pkg: m.pkg || "",
    pkgL: typeof m.pkgL === "number" ? m.pkgL : null,
    note: m.note || "",
    link: r.official_url || m.link || "",
    categorySupport: r.category_support || [],
    tfw: Boolean(r.tfw_available),
    scholarshipFriendly: Boolean(r.scholarship_friendly),
    isCurated: Boolean(r.is_curated),
    courses: Array.isArray(m.courses) ? m.courses : [],
    levels: Array.isArray(m.levels) ? m.levels : [],
    seats: m.seats || null,
    university: m.university || "",
    address: m.address || "",
    sourceNote: m.source_note || "",
  };
}

// Short course summary for cards and compare (UG/PG branches first, diploma last).
function courseSummary(c, max = 4) {
  const courses = Array.isArray(c.courses) ? c.courses : [];
  if (!courses.length) return "";
  const degree = [...new Set(courses.filter((x) => x.level !== "Diploma").map((x) => x.name))];
  const diploma = [...new Set(courses.filter((x) => x.level === "Diploma").map((x) => x.name))];
  const list = degree.length ? degree : diploma;
  const more = list.length > max ? ` +${list.length - max}` : "";
  return list.slice(0, max).join(", ") + more + (degree.length && diploma.length ? " (+ diploma)" : "");
}

function findCollege(id) {
  const key = String(id);
  return (
    state.remoteColleges.rows.find((c) => String(c.id) === key) ||
    state.colleges.find((c) => String(c.id) === key) ||
    null
  );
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

function localFilteredColleges() {
  const q = state.collegeQuery.trim().toLowerCase();
  return state.colleges.filter((c) => {
    if (state.collegeStream !== "all" && !c.streams.includes(state.collegeStream)) return false;
    if (state.collegeState !== "all" && c.state !== state.collegeState) return false;
    if (!matchesCommonFilters(c)) return false;
    if (state.pred.active && state.pred.filter === "tagged" && !chanceFor(c)) return false;
    if (!q) return true;
    const streamNames = c.streams.map((id) => state.streamById.get(id)?.name || id).join(" ");
    return [c.name, c.city, c.state, c.cat, c.type, c.note, (c.exams || []).join(" "), streamNames]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
}

function hasCollegeFilter() {
  return (
    Boolean(state.collegeQuery.trim()) ||
    state.collegeStream !== "all" ||
    state.collegeType !== "all" ||
    state.collegeState !== "all" ||
    state.collegeBudget !== "all" ||
    state.collegeCategory !== "all" ||
    state.collegeExam !== "all" ||
    state.tfwOnly ||
    state.scholarshipOnly ||
    (state.pred.active && state.pred.filter === "tagged") ||
    state.collegeSort !== "default"
  );
}

function collegeCardHtml(c) {
  const streams = Array.isArray(c.streams) ? c.streams : [];
  const streamTags = streams
    .map((id) => `<span class="stream-tag">${esc(state.streamById.get(id)?.short || id)}</span>`)
    .join("");
  const extraTags =
    (hasTfw(c) ? '<span class="stream-tag waiver">TFW</span>' : "") +
    (hasScholarship(c) ? '<span class="stream-tag waiver">Scholarship-friendly</span>' : "");
  const chance = chanceFor(c);
  const total = fourYearTotal(c.feeL);
  const roi = roiRatio(c.feeL, c.pkgL);
  const compared = state.compare.includes(String(c.id));
  const feeText = feeTextFor(c);
  const pkgText = c.pkg || t("notHere");
  const examText = (c.exams || []).length ? c.exams.join(", ") : t("notPublished");
  const hostelText = c.hostel != null ? `≈₹${fmtRupees(c.hostel)}/yr` : "≈₹0.75L/yr (est.)";
  const facts = state.costMode
    ? `
          <div class="fact"><span>${esc(t("annualTuition"))}</span><strong>${esc(feeText)}</strong></div>
          <div class="fact"><span>${esc(t("fourYrTotal"))}</span><strong>${total != null ? fmtLakh(total) : esc(t("checkOfficial"))}</strong></div>
          <div class="fact"><span>${esc(t("medianPackage"))}</span><strong>${esc(pkgText)}</strong></div>
          <div class="fact"><span>${esc(t("placementRoi"))}</span><strong>${roi != null ? roi.toFixed(2) + "× package / cost" : esc(t("notAvailable"))}</strong></div>
          ${state.showHostel ? `<div class="fact"><span>${esc(t("hostelEst"))}</span><strong>${esc(hostelText)}</strong></div>` : ""}
          <div class="fact fact-wide"><span>${esc(t("entranceExam"))}</span><strong>${esc(examText)}</strong></div>`
    : `
          <div class="fact"><span>${esc(t("feePerYear"))}</span><strong>${esc(feeText)}</strong></div>
          <div class="fact"><span>${esc(t("packageReported"))}</span><strong>${esc(pkgText)}</strong></div>
          ${state.showHostel ? `<div class="fact"><span>${esc(t("hostelEst"))}</span><strong>${esc(hostelText)}</strong></div>` : ""}
          <div class="fact fact-wide"><span>${esc(t("entranceExam"))}</span><strong>${esc(examText)}</strong></div>`;
  const moreBtn = streams.length
    ? `<button class="link-btn" type="button" data-stream-jump="${esc(streams[0])}">${esc(t("moreIn"))} ${esc(state.streamById.get(streams[0])?.short || streams[0])}</button>`
    : "";
  const siteLink = c.link
    ? `<a class="link-btn" href="${esc(c.link)}" target="_blank" rel="noopener">${esc(t("officialSite"))} ↗</a>`
    : `<a class="link-btn" href="${esc(officialSearchUrl(c))}" target="_blank" rel="noopener">${esc(t("searchOfficial"))}</a>`;
  const courseText = courseSummary(c, 4);
  const seatBits = [];
  if (c.seats && c.seats.ug) seatBits.push(`UG ${c.seats.ug}`);
  if (c.seats && c.seats.pg) seatBits.push(`PG ${c.seats.pg}`);
  if (c.seats && !c.seats.ug && !c.seats.pg && c.seats.diploma) seatBits.push(`Diploma ${c.seats.diploma}`);
  const courseLine = courseText
    ? `<p class="college-extra small muted"><strong>${esc(t("coursesLabel"))}:</strong> ${esc(courseText)}${
        seatBits.length ? ` · ${esc(t("intakeLabel"))} ${esc(seatBits.join(", "))}` : ""
      }</p>`
    : "";
  const uniClean = ["", "NONE", "NULL", "-", "NA", "N/A"].includes(String(c.university || "").trim().toUpperCase())
    ? ""
    : c.university;
  const uniLine = uniClean
    ? `<p class="college-extra small muted"><strong>${esc(t("universityLabel"))}:</strong> ${esc(uniClean)}</p>`
    : "";
  const addressLine = c.address
    ? `<p class="college-extra small muted"><strong>${esc(t("addressLabel"))}:</strong> ${esc(c.address)}</p>`
    : "";
  const noLinkLine = c.link ? "" : `<p class="college-extra small muted">${esc(t("noLinkNote"))}</p>`;
  const sourceLine = c.isCurated
    ? `<p class="college-extra college-source small muted">${esc(t("curatedSource"))}</p>`
    : c.sourceNote
      ? `<p class="college-extra college-source small muted">${esc(t("sourceLabel"))}: ${esc(c.sourceNote)}</p>`
      : "";
  const reportBtn = `<button class="link-btn" type="button" data-report-data="${esc(c.name)}">${esc(t("reportData"))}</button>`;
  const shareBtn = `<button class="link-btn" type="button" data-share-college="${esc(c.id)}">${esc(t("shareCollege"))}</button>`;
  const sendSiteBtn = c.link
    ? ""
    : `<button class="link-btn" type="button" data-send-site="${esc(c.name)}">${esc(t("sendSite"))}</button>`;
  return `
      <article class="college-card ${chance ? "has-chance" : ""}" id="college-${esc(c.id)}" data-college-json='${esc(JSON.stringify(c))}'>
        <div class="college-head">
          <h3>${esc(c.name)}</h3>
          <div class="college-badges">
            ${chance ? `<span class="chance-badge ${chance.tone}" title="Indicative chance for ${esc(state.pred.exam.toUpperCase())}">${chance.label}</span>` : ""}
            ${
              c.isCurated
                ? `<span class="stream-tag verified">${esc(t("verifiedChecked"))}</span>`
                : `<span class="stream-tag listed">${esc(t("aicteListed"))}</span>`
            }
            <span class="cat-pill ${c.type === "Private" ? "private" : ""}">${esc(c.cat === "GFTI" ? "Govt" : c.cat || "College")}</span>
          </div>
        </div>
        <p class="college-loc">${esc(c.city)}${c.city && c.state ? ", " : ""}${esc(c.state)}${c.type ? ` · ${esc(c.type === "Government" ? "Government" : c.type === "Private" ? "Private" : c.type)}` : ""}</p>
        <div class="college-facts">${facts}</div>
        ${courseLine}${uniLine}${addressLine}${noLinkLine}
        <div class="college-streams">${streamTags}${extraTags}</div>
        ${c.note ? `<p class="college-note">${esc(c.note)}</p>` : ""}
        <div class="college-foot">
          ${siteLink}
          ${sendSiteBtn}
          ${shareBtn}
          <button class="compare-toggle-btn" type="button" data-compare-toggle="${esc(c.id)}" data-compare-name="${esc(c.name)}">+ Compare</button>
          ${reportBtn}
          ${moreBtn}
          <label class="compare-check ${compared ? "on" : ""}" title="Add to compare (max 3)">
            <input type="checkbox" data-compare="${esc(c.id)}" aria-label="Compare ${esc(c.name)}" ${compared ? "checked" : ""} />
            <span class="compare-box" aria-hidden="true"></span>
            <span>${esc(t("compare"))}</span>
          </label>
          ${bookmarkBtn("college", c.id)}
        </div>
        ${sourceLine}
      </article>`;
}

function renderColleges() {
  const listEl = $("#college-list");
  const remote = state.remoteColleges.active;
  const activeStream = state.collegeStream !== "all" ? state.streamById.get(state.collegeStream) : null;

  let rows;
  let total;
  let loaded;
  if (remote) {
    rows = state.remoteColleges.rows.filter((c) => {
      if (state.collegeStream !== "all" && !(c.streams || []).includes(state.collegeStream)) return false;
      if (!matchesCommonFilters(c)) return false;
      if (state.pred.active && state.pred.filter === "tagged" && !chanceFor(c)) return false;
      return true;
    });
    if (state.collegeSort !== "default") rows = sortColleges(rows);
    total = Math.max(state.remoteColleges.total || 0, state.remoteColleges.rows.length);
    loaded = state.remoteColleges.rows.length;
  } else {
    rows = sortColleges(localFilteredColleges());
    total = rows.length;
    rows = rows.slice(0, state.collegePage * COLLEGE_PAGE_SIZE);
    loaded = rows.length;
  }

  $("#college-reset").hidden = !hasCollegeFilter();
  const pinned = state.pinnedCollege && !rows.some((r) => String(r.id) === String(state.pinnedCollege.id)) ? state.pinnedCollege : null;
  const displayRows = pinned ? [pinned, ...rows] : rows;
  const shown = displayRows.length;
  const totalText = Math.max(total, shown).toLocaleString("en-IN");
  const countText = t("showingOf", { shown, total: totalText });
  $("#college-count").textContent = activeStream ? `${countText} · ${activeStream.name}` : countText;
  $("#college-empty").hidden = rows.length !== 0;

  const heading = $("#college-heading");
  if (heading && !hasCollegeFilter()) {
    heading.textContent = `${total.toLocaleString("en-IN")} engineering colleges across India`;
  }
  const quickNote = $("#quick-filter-note");
  if (quickNote) {
    const quickKeys = {
      lowfee: "quickNoteLowFee",
      jee: "quickNoteJee",
      state: "quickNoteState",
      support: "quickNoteSupport",
    };
    if (state.quickEntry && quickKeys[state.quickEntry]) {
      quickNote.hidden = false;
      quickNote.textContent = t(quickKeys[state.quickEntry]);
    } else {
      quickNote.hidden = true;
      quickNote.textContent = "";
    }
  }

  renderStreamInfo();
  listEl.innerHTML = displayRows.map(collegeCardHtml).join("");

  listEl.querySelectorAll("[data-stream-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setCollegeStream(btn.dataset.streamJump);
    });
  });
  listEl.querySelectorAll("[data-compare]").forEach((box) => {
    box.addEventListener("change", () => toggleCompare(box.dataset.compare, box.checked));
  });
  wireBookmarks(listEl);

  const moreBtn = $("#college-load-more");
  const moreStatus = $("#college-load-status");
  if (moreBtn) {
    const hasMore = remote ? loaded < total : rows.length < total;
    moreBtn.hidden = !hasMore;
    moreBtn.disabled = remote && state.remoteColleges.loading;
    moreBtn.textContent = remote && state.remoteColleges.loading ? t("loadMoreLoading") : t("loadMore");
  }
  if (moreStatus) {
    moreStatus.hidden = loaded === 0 || !moreBtn || moreBtn.hidden;
    moreStatus.textContent = t("showingMore", { shown: loaded, total: total.toLocaleString("en-IN") });
  }
  revealVisible();
}

async function loadRemoteColleges({ append = false } = {}) {
  const rc = state.remoteColleges;
  if (!state.supabase || rc.disabled || rc.loading) return;
  rc.loading = true;
  const page = append ? state.collegePage + 1 : 1;
  const from = (page - 1) * COLLEGE_PAGE_SIZE;
  const to = from + COLLEGE_PAGE_SIZE - 1; // range is zero-based and inclusive
  try {
    let q = state.supabase.from("colleges").select(COLLEGE_COLUMNS, { count: "exact" });
    if (state.collegeState !== "all") q = q.eq("state", state.collegeState);
    if (state.collegeStream !== "all") q = q.contains("meta", { streams: [state.collegeStream] });
    if (state.collegeBudget !== "all") {
      if (state.collegeBudget === "u25k") q = q.lt("annual_fee_min", 25000);
      else if (state.collegeBudget === "25k-1l") q = q.gte("annual_fee_min", 25000).lt("annual_fee_min", 100000);
      else if (state.collegeBudget === "1l-3l") q = q.gte("annual_fee_min", 100000).lte("annual_fee_min", 300000);
      else if (state.collegeBudget === "3l+") q = q.gt("annual_fee_min", 300000);
      if (!state.includeUnverified) q = q.not("annual_fee_min", "is", null);
    }
    if (state.tfwOnly) q = q.eq("tfw_available", true);
    if (state.scholarshipOnly) q = q.eq("scholarship_friendly", true);
    const rawQ = state.collegeQuery.trim().replace(/[,()%]/g, " ").trim();
    if (rawQ) q = q.or(`name.ilike.%${rawQ}%,city.ilike.%${rawQ}%,state.ilike.%${rawQ}%`);
    const { data, error, count } = await q
      .order("is_curated", { ascending: false })
      .order("name", { ascending: true })
      .range(from, to);
    if (error) throw error;
    const mapped = (data || []).map(collegeFromRow);
    const unfiltered = !hasCollegeFilter();
    if (!append && mapped.length === 0 && unfiltered) {
      // Empty table: keep the built-in 138 curated colleges.
      rc.active = false;
      rc.rows = [];
      rc.total = 0;
      rc.loading = false;
      renderColleges();
      return;
    }
    rc.active = true;
    rc.rows = append ? rc.rows.concat(mapped) : mapped;
    rc.total = typeof count === "number" ? count : rc.rows.length;
    state.collegePage = page;
    rc.loading = false;
    const homeStat = $("#home-stat-colleges");
    if (homeStat && rc.total > 0) homeStat.textContent = rc.total.toLocaleString("en-IN");
    renderColleges();
  } catch {
    // Any error: fall back to the built-in 138 curated colleges.
    rc.disabled = true;
    rc.active = false;
    rc.rows = [];
    rc.total = 0;
    rc.loading = false;
    state.collegePage = 1;
    renderColleges();
  }
}

function refreshColleges({ resetPage = true } = {}) {
  if (resetPage) state.collegePage = 1;
  const rc = state.remoteColleges;
  if (state.supabase && !rc.disabled) loadRemoteColleges({ append: false });
  else renderColleges();
}

function resetCollegeFilters({ render = true } = {}) {
  state.pinnedCollege = null;
  state.quickEntry = null;
  state.collegeStream = "all";
  state.collegeType = "all";
  state.collegeState = "all";
  state.collegeBudget = "all";
  state.collegeCategory = "all";
  state.collegeExam = "all";
  state.collegeQuery = "";
  state.collegeSort = "default";
  state.collegePage = 1;
  state.includeUnverified = true;
  state.showHostel = false;
  state.tfwOnly = false;
  state.scholarshipOnly = false;
  const set = (sel, value) => {
    const el = $(sel);
    if (el) el.value = value;
  };
  const setChecked = (sel, value) => {
    const el = $(sel);
    if (el) el.checked = value;
  };
  set("#college-stream", "all");
  set("#college-state", "all");
  set("#college-sort", "default");
  set("#college-search", "");
  setChecked("#include-unverified", true);
  setChecked("#hostel-toggle", false);
  setChecked("#tfw-toggle", false);
  setChecked("#scholarship-toggle", false);
  const chip = (container, attr, value) => {
    $$(`${container} .chip`).forEach((c) => c.classList.toggle("active", c.dataset[attr] === value));
  };
  chip("#college-type", "type", "all");
  chip("#college-budget", "budget", "all");
  chip("#college-category", "category", "all");
  chip("#college-exam", "exam", "all");
  if (render) refreshColleges();
}

// Homepage quick-entry cards: apply a filter, open the filter panel and go to the directory.
function applyQuickEntry(key) {
  resetCollegeFilters({ render: false });
  state.quickEntry = key;
  if (key === "lowfee") {
    state.collegeBudget = "u25k";
    $$("#college-budget .chip").forEach((c) => c.classList.toggle("active", c.dataset.budget === "u25k"));
  } else if (key === "jee") {
    state.collegeExam = "JEE Main|JEE Advanced";
    $$("#college-exam .chip").forEach((c) => c.classList.remove("active"));
  } else if (key === "state") {
    state.collegeExam = "KCET|MHT-CET|WBJEE|TNEA";
    $$("#college-exam .chip").forEach((c) => c.classList.remove("active"));
  } else if (key === "support") {
    state.tfwOnly = true;
    state.scholarshipOnly = true;
    const tfw = $("#tfw-toggle");
    if (tfw) tfw.checked = true;
    const sch = $("#scholarship-toggle");
    if (sch) sch.checked = true;
  }
  const panel = $("#college-filters");
  if (panel) panel.open = true;
  refreshColleges();
  activateTab("colleges");
}

/* ---------- Guided shortlist wizard (homepage, idea 2) ---------- */

const wizard = { step: 1, active: false, budget: "all", state: "all", category: "all", goal: "lowfee" };

function populateWizardStates() {
  const sel = $("#wizard-state");
  if (!sel) return;
  const local = state.colleges.map((c) => c.state).filter(Boolean);
  const all = [...new Set([...(state.allStates || []), ...local])].sort((a, b) => a.localeCompare(b));
  sel.innerHTML =
    `<option value="all">${esc(t("allStates"))}</option>` +
    all.map((st) => `<option value="${esc(st)}">${esc(st)}</option>`).join("");
  sel.value = all.includes(wizard.state) ? wizard.state : "all";
  if (sel.value !== wizard.state) wizard.state = sel.value;
}

function wizardStep(n) {
  wizard.step = Math.max(1, Math.min(4, n));
  wizard.active = true;
  $$(".wizard-step").forEach((el) => {
    el.hidden = Number(el.dataset.wstep) !== wizard.step;
  });
  $$("#wizard-progress span").forEach((el, i) => el.classList.toggle("on", i < wizard.step));
  const back = $("#wizard-back");
  if (back) back.hidden = wizard.step <= 1;
  const res = $("#wizard-result");
  if (res) res.hidden = true;
}

function wizardPool() {
  const remote = state.remoteColleges.active ? state.remoteColleges.rows : [];
  const names = new Set(remote.map((c) => c.name));
  return remote.concat(state.colleges.filter((c) => !names.has(c.name)));
}

function wizardShortlist() {
  let list = wizardPool().filter((c) => {
    if (wizard.budget !== "all" && !matchesBudget(c, wizard.budget, false)) return false;
    if (wizard.state !== "all" && c.state !== wizard.state) return false;
    if (wizard.category !== "all" && !matchesCategory(c, wizard.category)) return false;
    return true;
  });
  const fee = (c) => (c.feeL != null ? c.feeL : Infinity);
  if (wizard.goal === "govt") {
    list.sort(
      (a, b) =>
        (a.type === "Government" ? 0 : 1) - (b.type === "Government" ? 0 : 1) ||
        fee(a) - fee(b) ||
        a.name.localeCompare(b.name)
    );
  } else if (wizard.goal === "lowfee") {
    list.sort((a, b) => fee(a) - fee(b) || a.name.localeCompare(b.name));
  } else if (wizard.goal === "placement") {
    list.sort((a, b) => (b.pkgL ?? -1) - (a.pkgL ?? -1) || fee(a) - fee(b) || a.name.localeCompare(b.name));
  } else {
    const score = (c) => (hasTfw(c) ? 1 : 0) + (hasScholarship(c) ? 1 : 0);
    list = list
      .slice()
      .sort((a, b) => score(b) - score(a) || fee(a) - fee(b) || a.name.localeCompare(b.name));
  }
  return list.slice(0, 3);
}

function wizardWhy() {
  const map = {
    lowfee: "wizWhyLowFee",
    govt: "wizWhyGovt",
    placement: "wizWhyPlacement",
    support: "wizWhySupport",
  };
  return t(map[wizard.goal] || "wizWhyLowFee");
}

function renderWizardResult() {
  const res = $("#wizard-result");
  if (!res) return;
  const top = wizardShortlist();
  const why = wizardWhy();
  const picks = top
    .map((c) => {
      const place = [c.city, c.state].filter(Boolean).join(", ");
      const extra = [c.type || "", feeTextFor(c), c.pkg || ""].filter((x) => x && x !== t("notHere")).join(" · ");
      return (
        `<div class="wizard-pick"><strong>${esc(c.name)}</strong>` +
        `<span class="small muted">${esc(place)}${extra ? " · " + esc(extra) : ""}</span>` +
        `<span class="small">${esc(why)}</span></div>`
      );
    })
    .join("");
  res.innerHTML =
    `<h3>${esc(t("wizardResultTitle"))}</h3>` +
    (top.length ? picks : `<p class="small muted">${esc(t("wizardNoMatch"))}</p>`) +
    `<div class="wizard-result-actions">` +
    `<button class="btn btn-primary btn-sm" id="wizard-open" type="button">${esc(t("wizardOpenDir"))}</button>` +
    `<button class="link-btn" id="wizard-restart" type="button">${esc(t("wizardRestart"))}</button>` +
    `</div>`;
  res.hidden = false;
  $("#wizard-open")?.addEventListener("click", wizardApplyToDirectory);
  $("#wizard-restart")?.addEventListener("click", () => {
    wizard.budget = "all";
    wizard.state = "all";
    wizard.category = "all";
    wizard.goal = "lowfee";
    $$(".wizard-opt").forEach((b) => b.classList.remove("chosen"));
    populateWizardStates();
    wizardStep(1);
  });
}

function wizardApplyToDirectory() {
  resetCollegeFilters({ render: false });
  state.quickEntry = null;
  state.collegeBudget = wizard.budget;
  state.collegeState = wizard.state;
  state.collegeCategory = wizard.category;
  const sortMap = { lowfee: "fee", placement: "pkg" };
  state.collegeSort = sortMap[wizard.goal] || "default";
  if (wizard.goal === "support") {
    state.tfwOnly = true;
    state.scholarshipOnly = true;
  }
  if (wizard.budget !== "all") state.includeUnverified = false;
  const stateSel = $("#college-state");
  if (stateSel) {
    if (wizard.state !== "all" && ![...stateSel.options].some((o) => o.value === wizard.state)) {
      const o = document.createElement("option");
      o.value = wizard.state;
      o.textContent = wizard.state;
      stateSel.appendChild(o);
    }
    stateSel.value = wizard.state;
  }
  const sortSel = $("#college-sort");
  if (sortSel) sortSel.value = state.collegeSort;
  const chip = (container, attr, value) =>
    $$(`${container} .chip`).forEach((c) => c.classList.toggle("active", c.dataset[attr] === value));
  chip("#college-budget", "budget", wizard.budget);
  chip("#college-category", "category", wizard.category);
  const inc = $("#include-unverified");
  if (inc) inc.checked = state.includeUnverified;
  const tfw = $("#tfw-toggle");
  if (tfw) tfw.checked = state.tfwOnly;
  const sch = $("#scholarship-toggle");
  if (sch) sch.checked = state.scholarshipOnly;
  const panel = $("#college-filters");
  if (panel) panel.open = true;
  refreshColleges();
  activateTab("colleges");
}

function refreshWizardText() {
  populateWizardStates();
  const res = $("#wizard-result");
  if (wizard.active && res && !res.hidden) renderWizardResult();
}

function setupWizard() {
  if (!$("#wizard")) return;
  populateWizardStates();
  $$("[data-wbudget]").forEach((btn) => {
    btn.addEventListener("click", () => {
      wizard.budget = btn.dataset.wbudget;
      $$("[data-wbudget]").forEach((b) => b.classList.toggle("chosen", b === btn));
      populateWizardStates();
      wizardStep(2);
    });
  });
  $("#wizard-state-next")?.addEventListener("click", () => {
    wizard.state = $("#wizard-state")?.value || "all";
    wizardStep(3);
  });
  $$("[data-wcategory]").forEach((btn) => {
    btn.addEventListener("click", () => {
      wizard.category = btn.dataset.wcategory;
      $$("[data-wcategory]").forEach((b) => b.classList.toggle("chosen", b === btn));
      wizardStep(4);
    });
  });
  $$("[data-wgoal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      wizard.goal = btn.dataset.wgoal;
      $$("[data-wgoal]").forEach((b) => b.classList.toggle("chosen", b === btn));
      renderWizardResult();
    });
  });
  $("#wizard-back")?.addEventListener("click", () => wizardStep(wizard.step - 1));
  wizardStep(1);
}

// Live homepage stats: total colleges and states from Supabase (with safe local fallback).
async function loadHomeStats() {
  const set = (sel, value) => {
    const el = $(sel);
    if (el && value != null) el.textContent = String(value);
  };
  if (state.exams?.length) set("#home-stat-exams", state.exams.length);
  const localCount = state.colleges.length || 138;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/colleges?select=id&limit=1`, {
      headers: { apikey: SUPABASE_ANON_KEY, Prefer: "count=estimated" },
    });
    const range = res.headers.get("content-range") || "";
    const total = Number(range.split("/").pop());
    set("#home-stat-colleges", Number.isFinite(total) && total > 0 ? total.toLocaleString("en-IN") : localCount);
  } catch {
    set("#home-stat-colleges", localCount);
  }
  const localStates = new Set(state.colleges.map((c) => c.state).filter(Boolean)).size || 29;
  try {
    const cached = JSON.parse(sessionStorage.getItem("pcmc-home-states-v2") || "null");
    if (cached && cached.n) {
      if (Array.isArray(cached.states)) state.allStates = cached.states;
      set("#home-stat-states", cached.n);
      populateWizardStates();
      return;
    }
    // Supabase caps a single request at 1000 rows, so fetch the precomputed state list instead.
    const res = await fetch("data/state_counts.json", { cache: "default" });
    if (!res.ok) throw new Error("states fetch failed");
    const data = await res.json();
    const raw = Array.isArray(data.states) ? data.states.map((s) => s.state).filter(Boolean) : [];
    const list = [...new Set(raw)].sort((a, b) => a.localeCompare(b));
    state.allStates = list;
    populateWizardStates();
    const n = (data.meta && Number(data.meta.states)) || list.length;
    if (n > 0) {
      set("#home-stat-states", n);
      try {
        sessionStorage.setItem("pcmc-home-states-v2", JSON.stringify({ n, states: list }));
      } catch {
        /* ignore */
      }
    } else {
      set("#home-stat-states", localStates);
    }
  } catch {
    set("#home-stat-states", localStates);
  }
}

/* ---------- Compare tray & modal ---------- */

function toggleCompare(id, on) {
  id = String(id);
  if (on) {
    if (state.compare.includes(id)) return;
    if (state.compare.length >= 3) {
      toast("You can compare up to 3 colleges at a time.", "info");
      renderColleges();
      return;
    }
    state.compare.push(id);
  } else {
    state.compare = state.compare.filter((x) => x !== id);
  }
  updateCompareDock();
  // Sync all visible checkboxes without a full re-render.
  $$("[data-compare]").forEach((box) => {
    const cid = String(box.dataset.compare);
    box.checked = state.compare.includes(cid);
    box.closest(".compare-check")?.classList.toggle("on", box.checked);
  });
}

function updateCompareDock() {
  const dock = $("#compare-dock");
  if (!dock) return;
  const ids = state.compare;
  dock.hidden = ids.length === 0;
  const chips = $("#compare-chips");
  if (chips) {
    chips.innerHTML = ids
      .map((id) => {
        const c = findCollege(id);
        return `<span class="compare-chip">${esc(c ? c.name : id)}<button type="button" data-compare-remove="${esc(id)}" aria-label="Remove ${esc(c ? c.name : id)}">×</button></span>`;
      })
      .join("");
    chips.querySelectorAll("[data-compare-remove]").forEach((btn) => {
      btn.addEventListener("click", () => toggleCompare(btn.dataset.compareRemove, false));
    });
  }
  const openBtn = $("#compare-open");
  if (openBtn) openBtn.textContent = `Compare now (${ids.length})`;
}

function setupCompare() {
  $("#compare-open").addEventListener("click", () => {
    if (state.compare.length < 2) {
      toast("Pick at least 2 colleges to compare.", "info");
      return;
    }
    renderCompareModal();
    openOverlay($("#compare-modal"));
  });
  $("#compare-clear").addEventListener("click", () => {
    state.compare = [];
    updateCompareDock();
    renderColleges();
  });
  $("#compare-close").addEventListener("click", () => closeOverlay($("#compare-modal")));
  $("#compare-snapshot")?.addEventListener("click", async () => {
    if (state.compare.length < 2) return;
    const text = snapshotCompareText();
    await shareSnapshotText(text, t("snapshotTitle") || "PCMC Compass snapshot");
  });
  $("#compare-modal").addEventListener("click", (e) => {
    if (e.target === $("#compare-modal")) closeOverlay($("#compare-modal"));
  });
}

function supportText(c) {
  const chips = [];
  if (c.tfw) chips.push("TFW");
  if (c.scholarshipFriendly) chips.push(t("scholarshipFriendly"));
  const support = (c.categorySupport || []).filter((s) => s && s !== "All");
  if (support.length) chips.push(support.join(", "));
  return chips.length ? chips.join(" · ") : t("supportCheck");
}

function renderCompareModal() {
  const cols = state.compare.map((id) => findCollege(id)).filter(Boolean);
  const rows = [
    { label: t("cmpAnnualTuition"), get: (c) => feeTextFor(c) },
    {
      label: t("cmpFourYr"),
      get: (c) => {
        const total = fourYearTotal(c.feeL);
        return total != null ? `${fmtLakh(total)} (incl. ≈₹${HOSTEL_MESS_TOTAL.toFixed(1)}L hostel + mess)` : t("notPublished");
      },
    },
    { label: t("cmpExams"), get: (c) => ((c.exams || []).length ? c.exams.join(", ") : t("notPublished")) },
    { label: t("cmpStateCity"), get: (c) => [c.city, c.state].filter(Boolean).join(", ") || t("notPublished") },
    { label: t("cmpCourses"), get: (c) => courseSummary(c, 6) || t("notPublished") },
    { label: t("cmpType"), get: (c) => `${c.cat === "GFTI" ? "Govt" : c.cat || "–"} · ${c.type || "–"}` },
    { label: t("cmpPackage"), get: (c) => c.pkg || t("notHere") },
    {
      label: t("cmpRoi"),
      get: (c) => {
        const r = roiRatio(c.feeL, c.pkgL);
        return r != null ? `${r.toFixed(2)}× (package ÷ 4-yr cost)` : t("notAvailable");
      },
    },
    { label: t("cmpSupport"), get: (c) => supportText(c) },
    {
      label: t("cmpOfficial"),
      html: true,
      get: (c) =>
        c.link
          ? `<a class="link-btn" href="${esc(c.link)}" target="_blank" rel="noopener">${esc(t("cmpOpen"))}</a>`
          : `<a class="link-btn" href="${esc(officialSearchUrl(c))}" target="_blank" rel="noopener">${esc(t("searchOfficial"))}</a>`,
    },
  ];
  $("#compare-table").innerHTML = `
    <table class="compare-table">
      <thead><tr><th></th>${cols.map((c) => `<th>${esc(c.name)}</th>`).join("")}</tr></thead>
      <tbody>
        ${rows
          .map(
            (r) =>
              `<tr><th>${esc(r.label)}</th>${cols
                .map((c) => `<td>${r.html ? r.get(c) : esc(r.get(c) || "–")}</td>`)
                .join("")}</tr>`
          )
          .join("")}
      </tbody>
    </table>`;
}

/* ---------- Predictor wiring ---------- */

function setupPredictor() {
  const examSel = $("#pred-exam");
  const scoreIn = $("#pred-score");
  const labelEl = $("#pred-score-label");
  const stateSel = $("#pred-state");
  if (!examSel || !scoreIn) return;

  const states = [...new Set(state.colleges.map((c) => c.state))].sort((a, b) => a.localeCompare(b));
  for (const st of states) {
    const o = document.createElement("option");
    o.value = st;
    o.textContent = st;
    stateSel.appendChild(o);
  }

  const syncExam = () => {
    const cfg = PRED_EXAMS[examSel.value];
    labelEl.textContent = cfg.label;
    scoreIn.placeholder = cfg.placeholder;
    scoreIn.min = cfg.min;
    scoreIn.max = cfg.max;
    scoreIn.step = cfg.step;
  };
  examSel.addEventListener("change", syncExam);
  syncExam();

  const run = () => {
    const raw = parseFloat(scoreIn.value);
    const cfg = PRED_EXAMS[examSel.value];
    if (!Number.isFinite(raw) || raw < cfg.min || raw > cfg.max) {
      toast(`Enter a valid ${cfg.label.toLowerCase()} between ${cfg.min} and ${cfg.max}.`, "error");
      scoreIn.focus();
      return;
    }
    state.pred = {
      active: true,
      exam: examSel.value,
      score: raw,
      cat: $("#pred-cat").value,
      state: stateSel.value,
      filter: state.pred.filter || "all",
    };
    scoreIn.value = String(raw);
    $("#pred-clear").hidden = false;
    $("#pred-filter").hidden = false;
    renderPredictionSummary();
    renderColleges();
  };
  $("#pred-run").addEventListener("click", run);
  scoreIn.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      run();
    }
  });
  $("#pred-clear").addEventListener("click", () => {
    state.pred.active = false;
    state.pred.score = null;
    state.pred.filter = "all";
    $("#pred-clear").hidden = true;
    $("#pred-filter").hidden = true;
    $("#pred-result").hidden = true;
    $$("#pred-filter .chip").forEach((c) => c.classList.toggle("active", c.dataset.pred === "all"));
    renderColleges();
  });
  $("#pred-filter").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn || !state.pred.active) return;
    state.pred.filter = btn.dataset.pred;
    $$("#pred-filter .chip").forEach((c) => c.classList.toggle("active", c === btn));
    renderColleges();
  });
}

function renderPredictionSummary() {
  const box = $("#pred-result");
  if (!box || !state.pred.active) return;
  let safe = 0, target = 0, reach = 0;
  for (const c of state.colleges) {
    const ch = chanceFor(c);
    if (!ch) continue;
    if (ch.label === "Safe") safe++;
    else if (ch.label === "Target") target++;
    else reach++;
  }
  const cfg = PRED_EXAMS[state.pred.exam];
  const valueText = state.pred.exam === "jeemain" ? `${state.pred.score} percentile` : state.pred.exam === "bitsat" ? `${state.pred.score} score` : `rank ${state.pred.score}`;
  box.hidden = false;
  box.innerHTML = `
    <div class="pred-summary-main">Showing chances for <strong>${esc(valueText)}</strong> · ${esc(state.pred.cat)} · Home state: ${esc(state.pred.state)}</div>
    <div class="pred-counts">
      <span class="chance-badge safe">${safe} Safe</span>
      <span class="chance-badge target">${target} Target</span>
      <span class="chance-badge reach">${reach} Reach</span>
      <span class="small muted">${safe + target + reach} colleges accept ${esc(cfg.label.split("(")[0].trim())}</span>
    </div>
    <p class="small muted">These tags are estimates from past cutoff ranges, not official offers. Use them to shortlist, then check the official counselling cutoff.</p>
    <div class="pred-tools"><button class="btn btn-ghost btn-sm" id="pred-snapshot" type="button" data-i18n="predSnapshot">${esc(t("predSnapshot") || "Share snapshot")}</button></div>`;
  const snapBtn = $("#pred-snapshot");
  if (snapBtn) snapBtn.addEventListener("click", async () => {
    const text = snapshotPredictorText(safe, target, reach);
    await shareSnapshotText(text, t("snapshotTitle") || "PCMC Compass snapshot");
  });
}

/* ---------- Live circulars & sync pill ---------- */

function fmtChecked(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

function renderLiveUpdates() {
  const live = state.liveUpdates || {};
  const meta = live.meta || {};
  const stamp = fmtChecked(meta.lastChecked) || fmtDate(meta.verified || "");
  const pillText = $("#live-pill-text");
  if (pillText) pillText.textContent = `Auto-synced via Official Portals · Last checked: ${stamp}`;

  const circulars = Array.isArray(live.circulars) ? live.circulars : [];
  const list = $("#circulars-list");
  const updated = $("#circulars-updated");
  if (updated) {
    const ok = (live.portals || []).filter((p) => p.status === "ok").length;
    updated.textContent = stamp ? `Last synced ${stamp}${ok ? ` · ${ok} official portals reachable` : ""}` : "Not synced yet";
  }
  if (!list) return;
  if (!circulars.length) {
    list.innerHTML = `<p class="small muted">No circulars yet. Portal headlines appear here after the next sync.</p>`;
    return;
  }
  list.innerHTML = circulars
    .map((c) => {
      const date = c.date ? fmtDate(c.date) : "";
      return `
      <a class="circular-card" href="${esc(c.url)}" target="_blank" rel="noopener">
        <div class="circular-top">
          <span class="circular-portal">${esc(c.portal || "Official")}</span>
          ${c.verified ? '<span class="circular-verified">Verified</span>' : '<span class="circular-new">New</span>'}
        </div>
        <p class="circular-title">${esc(c.title)}</p>
        <div class="circular-foot"><span>${esc(date)}</span><span>Open official portal ${ICONS.arrow}</span></div>
      </a>`;
    })
    .join("");
}


function setCollegeStream(id) {
  state.collegeStream = id;
  $("#college-stream").value = id;
  state.collegePage = 1;
  refreshColleges();
  const top = $("#colleges");
  if (top) top.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- Streams & courses ---------- */

function renderStreams() {
  $("#stream-list").innerHTML = state.streams
    .map((s) => {
      const count = state.colleges.filter((c) => c.streams.includes(s.id)).length;
      return `
      <article class="stream-card" id="stream-${esc(s.id)}">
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
      <article class="course-card" id="course-${i}">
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
    const c = findCollege(id) || state.savedHydrated.find((x) => String(x.id) === String(id));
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
  const toolsEl = $("#saved-tools");
  if (toolsEl) toolsEl.hidden = items.length === 0;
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
  hydrateSavedColleges().then((changed) => {
    if (changed) renderSaved();
  });
}

// Saved AICTE colleges can be on any directory page. Fetch the ones that are not loaded yet.
async function hydrateSavedColleges() {
  const savedIds = state.saved.college || [];
  if (!savedIds.length) return false;
  const missing = savedIds.filter(
    (id) =>
      !findCollege(id) &&
      !state.savedHydrated.some((c) => String(c.id) === String(id)) &&
      !state.savedHydrateTried.has(String(id))
  );
  if (!missing.length) return false;
  let waited = 0;
  while (!state.supabase && !state.remoteColleges.disabled && waited < 6000) {
    await new Promise((r) => setTimeout(r, 250));
    waited += 250;
  }
  missing.forEach((id) => state.savedHydrateTried.add(String(id)));
  if (!state.supabase || state.remoteColleges.disabled) return false;
  try {
    const { data } = await state.supabase.from("colleges").select(COLLEGE_COLUMNS).in("slug", missing);
    const rows = data || [];
    if (!rows.length) return false;
    const known = new Set(state.savedHydrated.map((c) => String(c.id)));
    for (const row of rows) {
      const c = collegeFromRow(row);
      if (c && !known.has(String(c.id))) state.savedHydrated.push(c);
    }
    return true;
  } catch {
    return false;
  }
}

/* ---------- Shortlist export (copy, CSV, print) ---------- */

function savedExportRows() {
  const rows = [];
  for (const type of Object.keys(state.saved)) {
    for (const id of state.saved[type]) {
      const meta = savedItemMeta(type, id);
      if (meta) rows.push(meta);
    }
  }
  return rows;
}

function sharedCollegeUrl(id) {
  return `${location.origin}${location.pathname}${location.search}#college-${encodeURIComponent(id)}`;
}

function shortlistText(rows) {
  const lines = [`${t("savedPrintTitle")} (${rows.length})`, ""];
  for (const m of rows) {
    lines.push(`- [${m.badge}] ${m.title}`);
    lines.push(`  ${m.sub}`);
    if (m.link) lines.push(`  Official: ${m.link}`);
    if (m.type === "college") lines.push(`  ${sharedCollegeUrl(m.id)}`);
  }
  lines.push("", t("savedPrintNote"));
  return lines.join("\n");
}

async function shareSnapshotText(text, title) {
  let shared = false;
  try {
    if (navigator.share) {
      await navigator.share({ title: title || "PCMC Compass", text });
      shared = true;
    }
  } catch {
    /* fall through to copy */
  }
  if (shared) {
    toast(t("snapshotShared") || "Snapshot shared", "success");
    return;
  }
  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch {
    /* try fallback */
  }
  if (!copied) copied = copyTextFallback(text);
  toast(copied ? (t("snapshotCopied") || "Snapshot copied") : `${t("shareCopyFail") || "Copy failed"}\n${text}`, copied ? "success" : "info");
}

function snapshotShortlistText() {
  const rows = savedExportRows();
  const title = t("snapshotTitle") || "PCMC Compass snapshot";
  const lines = [title, t("snapshotShortlist"), ""];
  const colleges = rows.filter((r) => r.type === "college");
  // Safe/Target/Reach split if predictor active
  let safe = 0, target = 0, reach = 0;
  if (state.pred && state.pred.active) {
    for (const c of state.colleges) {
      const ch = (typeof chanceFor === "function") ? chanceFor(c) : null;
      if (!ch) continue;
      if (ch.label === "Safe") safe++;
      else if (ch.label === "Target") target++;
      else reach++;
    }
  }
  // top picks
  lines.push(t("snapshotTopPicks") + ":");
  for (const m of rows.slice(0, 8)) {
    lines.push(`- [${m.badge}] ${m.title}`);
    if (m.sub) lines.push(`  ${m.sub}`);
  }
  if (rows.length > 8) lines.push(`  ...and ${rows.length - 8} more`);
  lines.push("");
  if (state.pred && state.pred.active) {
    lines.push(`${t("snapshotSafeTargetReach")}: ${safe} / ${target} / ${reach}`);
    lines.push("");
  }
  // estimated 4-year cost range
  const feeLs = colleges.map((m) => {
    const c = findCollege(m.id);
    return c && Number.isFinite(c.feeL) ? c.feeL : null;
  }).filter((x) => x !== null);
  if (feeLs.length) {
    const min4 = Math.min(...feeLs) * 4;
    const max4 = Math.max(...feeLs) * 4;
    lines.push(`${t("snapshotCostRange")}: ₹${min4.toFixed(1)}–${max4.toFixed(1)} L`);
    lines.push("");
  }
  lines.push(t("snapshotDisclaimer") || "Verified / Estimated — figures are indicative. Confirm on official portals.");
  return lines.join("\n");
}

function snapshotPredictorText(safe, target, reach) {
  const title = t("snapshotTitle") || "PCMC Compass snapshot";
  const examName = { jeemain: "JEE Main", kcet: "KCET", comedk: "COMEDK", bitsat: "BITSAT" }[state.pred.exam] || state.pred.exam;
  const valueText = state.pred.exam === "jeemain" ? `${state.pred.score} percentile` : state.pred.exam === "bitsat" ? `${state.pred.score} score` : `rank ${state.pred.score}`;
  const lines = [title, t("snapshotChance"), ""];
  lines.push(`Exam: ${examName} ${valueText}`);
  lines.push(`Category: ${state.pred.cat} · Home state: ${state.pred.state}`);
  lines.push("");
  lines.push(`${t("snapshotSafe")}: ${safe} · ${t("snapshotTarget")}: ${target} · ${t("snapshotReach")}: ${reach}`);
  lines.push("");
  // top safe colleges
  const safeCols = state.colleges.filter((c) => {
    const ch = (typeof chanceFor === "function") ? chanceFor(c) : null;
    return ch && ch.label === "Safe";
  }).slice(0, 6);
  if (safeCols.length) {
    lines.push(t("snapshotTopSafe") + ":");
    for (const c of safeCols) lines.push(`- ${c.name} (${c.city})`);
    lines.push("");
  }
  lines.push(t("snapshotDisclaimer") || "Verified / Estimated — figures are indicative. Confirm on official portals.");
  return lines.join("\n");
}

function snapshotCompareText() {
  const title = t("snapshotTitle") || "PCMC Compass snapshot";
  const cols = state.compare.map((id) => findCollege(id)).filter(Boolean);
  const lines = [title, t("snapshotCompare"), ""];
  for (const c of cols) {
    lines.push(`- ${c.name} (${c.city}, ${c.state})`);
    lines.push(`  ${t("snapshotFee")}: ${c.fee || "—"} · ${c.cat || ""}`);
    if (Number.isFinite(c.feeL)) lines.push(`  ~4-${t("snapshotYr")}: ₹${(c.feeL * 4).toFixed(1)} L`);
  }
  lines.push("");
  const feeLs = cols.map((c) => c.feeL).filter((x) => Number.isFinite(x));
  if (feeLs.length) {
    lines.push(`${t("snapshotCostRange")}: ₹${(Math.min(...feeLs) * 4).toFixed(1)}–${(Math.max(...feeLs) * 4).toFixed(1)} L`);
    lines.push("");
  }
  lines.push(t("snapshotDisclaimer") || "Verified / Estimated — figures are indicative. Confirm on official portals.");
  return lines.join("\n");
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function shortlistCsv(rows) {
  const head = ["Type", "Title", "Details", "Badge", "Official link", "Compass link"];
  const lines = [head.map(csvCell).join(",")];
  for (const m of rows) {
    lines.push(
      [m.type, m.title, m.sub, m.badge, m.link || "", m.type === "college" ? sharedCollegeUrl(m.id) : ""]
        .map(csvCell)
        .join(",")
    );
  }
  return "\uFEFF" + lines.join("\r\n");
}

function copyTextFallback(text) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function buildPrintSheet(rows) {
  const el = $("#print-sheet");
  if (!el) return;
  const items = rows
    .map((m) => {
      const link = m.link ? `<p>Official site: ${esc(m.link)}</p>` : "";
      const share = m.type === "college" ? `<p>Compass link: ${esc(sharedCollegeUrl(m.id))}</p>` : "";
      return `<div class="print-item"><h2>${esc(m.title)}</h2><p>${esc(m.sub)}</p>${link}${share}</div>`;
    })
    .join("");
  el.innerHTML = `<h1>${esc(t("savedPrintTitle"))}</h1><p>${rows.length} · ${esc(t("savedPrintNote"))}</p>${items}`;
}

function encodeShortlist(saved) {
  try {
    const json = JSON.stringify({ exam: saved.exam || [], college: saved.college || [], stream: saved.stream || [], course: saved.course || [] });
    return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  } catch {
    return "";
  }
}

function decodeShortlist(code) {
  try {
    let b64 = String(code || "").replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const json = decodeURIComponent(escape(atob(b64)));
    const data = JSON.parse(json);
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

// Merge a shared shortlist (#shortlist=...) into the local saved items.
function openShortlistFromHash() {
  const m = /^#shortlist=(.+)$/.exec(location.hash || "");
  if (!m) return;
  let code = m[1];
  try {
    code = decodeURIComponent(code);
  } catch {
    /* keep raw */
  }
  const data = decodeShortlist(code);
  if (data) {
    let added = 0;
    for (const type of ["exam", "college", "stream", "course"]) {
      const list = Array.isArray(data[type]) ? data[type] : [];
      for (const raw of list.slice(0, 200)) {
        const id = String(raw).slice(0, 200);
        if (id && !state.saved[type].includes(id)) {
          state.saved[type].push(id);
          added += 1;
        }
      }
    }
    if (added) {
      persistSavedLocal();
      updateSavedBadge();
    }
    activateTab("saved", { updateHash: true, scroll: true });
    renderSaved();
    if (added) toast(t("savedSharedToast"), "success");
  } else {
    history.replaceState(null, "", `${location.pathname}${location.search}#saved`);
  }
}

function setupSavedTools() {
  const copyBtn = $("#saved-copy");
  const csvBtn = $("#saved-csv");
  const printBtn = $("#saved-print");
  const shareBtn = $("#saved-share");
  const snapshotBtn = $("#saved-snapshot");
  copyBtn?.addEventListener("click", async () => {
    const text = shortlistText(savedExportRows());
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      /* try the old way below */
    }
    if (!copied) copied = copyTextFallback(text);
    toast(copied ? t("savedCopied") : `${t("savedCopyFail")}\n${text}`, copied ? "success" : "info");
  });
  csvBtn?.addEventListener("click", () => {
    const rows = savedExportRows();
    if (!rows.length) return;
    try {
      const blob = new Blob([shortlistCsv(rows)], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "pcmc-compass-shortlist.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast(t("savedCsvDone"), "success");
    } catch {
      toast(t("savedCopyFail"), "error");
    }
  });
  printBtn?.addEventListener("click", () => {
    const rows = savedExportRows();
    if (!rows.length) return;
    buildPrintSheet(rows);
    document.body.classList.add("print-shortlist");
    window.print();
    document.body.classList.remove("print-shortlist");
  });
  shareBtn?.addEventListener("click", async () => {
    if (!totalSaved()) return;
    const code = encodeShortlist(state.saved);
    if (!code) return;
    const url = `${location.origin}${location.pathname}${location.search}#shortlist=${code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: t("savedShareTitle") || "PCMC Compass shortlist", text: t("savedShareText") || "My engineering college shortlist", url });
        toast(t("savedShareDone"), "success");
      } catch (e) {
        /* user cancelled or share failed; do not fall back to copying */
      }
      return;
    }
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      /* try the old way below */
    }
    if (!copied) copied = copyTextFallback(url);
    toast(copied ? t("savedShareCopied") : `${t("shareCopyFail")} ${url}`, copied ? "success" : "info");
  });
  snapshotBtn?.addEventListener("click", async () => {
    if (!totalSaved()) return;
    const text = snapshotShortlistText();
    await shareSnapshotText(text, t("snapshotTitle") || "PCMC Compass snapshot");
  });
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
        resetCollegeFilters({ render: false });
        state.collegeQuery = c.name;
        $("#college-search").value = c.name;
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

// Smart search: acronym + intent aliases (client-side only).
const SEARCH_ALIASES = {
  nit: ["national institute of technology"],
  iit: ["indian institute of technology"],
  iiit: ["indian institute of information technology"],
  gfti: ["government funded technical institute"],
  bits: ["birla institute of technology and science"],
  iisc: ["indian institute of science"],
  rvce: ["rv college of engineering"],
  bms: ["bms college of engineering"],
  msrit: ["ms ramaiah institute of technology"],
  pes: ["pes university"],
  vit: ["vellore institute of technology"],
  srm: ["srm institute of science and technology"],
  dtu: ["delhi technological university"],
  nsut: ["netaji subhas university of technology"],
  coep: ["college of engineering pune"],
  vjti: ["veermata jijabai technological institute"],
  jadavpur: ["jadavpur university"],
  cse: ["computer science", "computer science and engineering"],
  cs: ["computer science"],
  ece: ["electronics and communication", "electronics & communication"],
  eee: ["electrical and electronics", "electrical"],
  mech: ["mechanical"],
  it: ["information technology"],
  jee: ["joint entrance examination", "jee main", "jee advanced"],
  kcet: ["karnataka common entrance test"],
  comedk: ["comedk uget"],
  mhtcet: ["mht cet", "maharashtra cet"],
  ews: ["economically weaker section"],
  tfw: ["tuition fee waiver"],
  obc: ["other backward class"],
  hs: ["home state"],
  os: ["other state"],
};
const ACRONYM_FILTERS = new Set(Object.keys(SEARCH_ALIASES).filter((k) => /^[a-z]{2,5}$/.test(k)));
function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const cur = new Array(b.length + 1);
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}
function normalizeSearch(s) {
  return String(s || "").toLowerCase().replace(/[\s\-_.]+/g, "");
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

  let remoteTimer = null;
  let remoteSeq = 0;

  const remoteCollegeItem = (r) => ({
    type: "College",
    title: r.name,
    sub: [r.city, r.state, r.type].filter(Boolean).join(" · "),
    go: () => {
      close();
      activateTab("colleges");
      resetCollegeFilters({ render: false });
      state.collegeQuery = r.name;
      const cs = $("#college-search");
      if (cs) cs.value = r.name;
      refreshColleges();
    },
  });

  const SEARCH_STOP = new Set([
    "college", "colleges", "government", "govt", "engineering", "institute", "institutes",
    "university", "technology", "technical", "of", "and", "the", "for", "in", "at", "a", "an",
  ]);
  const fetchRemoteColleges = async (rawQuery) => {
    const clean = rawQuery.replace(/[(),%*\\]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    if (clean.length < 2 || !/^https:\/\//.test(SUPABASE_URL)) return [];
    const tokens = clean.split(" ").filter(Boolean);
    const keyTokens = tokens.filter((w) => w.length >= 3 && !SEARCH_STOP.has(w));
    // Anchor on the last distinctive word (usually the city or branch), then keep rows that match every word.
    const anchor = (keyTokens.length ? keyTokens : tokens).slice().reverse().find((w) => w.length >= 2) || clean;
    const seq = ++remoteSeq;
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/colleges?select=slug,name,city,state,type,is_curated&or=(name.ilike.*${encodeURIComponent(anchor)}*,city.ilike.*${encodeURIComponent(anchor)}*)&order=is_curated.desc,name.asc&limit=80`,
        { headers: { apikey: SUPABASE_ANON_KEY } }
      );
      if (!res.ok) return [];
      const rows = await res.json();
      if (seq !== remoteSeq || !Array.isArray(rows)) return [];
      const hay = (r) => `${r.name || ""} ${r.city || ""} ${r.state || ""}`.toLowerCase();
      const allMatch = rows.filter((r) => tokens.every((w) => hay(r).includes(w)));
      const exact = allMatch.length > 0;
      const picked = (exact ? allMatch : rows).slice(0, 4);
      return picked.map((r) => Object.assign(remoteCollegeItem(r), { exact }));
    } catch {
      return [];
    }
  };

  const render = (q) => {
    const query = q.trim().toLowerCase();
    if (!query) {
      renderResults([], input.value);
      return;
    }
    const words = query.split(/\s+/).filter(Boolean);
    const normQuery = normalizeSearch(query);
    const aliasKey = normQuery;
    const aliasExpansion = (SEARCH_ALIASES[aliasKey] || []).join(" ");
    const expandedQuery = [query, aliasExpansion].join(" ").trim();
    const expandedWords = expandedQuery.split(/\s+/).filter(Boolean);

    const synthetic = [];
    if (ACRONYM_FILTERS.has(aliasKey)) {
      const full = (SEARCH_ALIASES[aliasKey] || [aliasKey])[0] || aliasKey;
      synthetic.push({
        type: "Filter",
        group: "institutes",
        title: `${aliasKey.toUpperCase()} — ${full.replace(/\b\w/g, (c) => c.toUpperCase())}`,
        sub: t("searchGroupInstitutes"),
        hay: `${aliasKey} ${full}`.toLowerCase(),
        go: () => {
          close();
          activateTab("colleges");
          resetCollegeFilters({ render: false });
          state.collegeQuery = aliasKey.toUpperCase();
          const cs = $("#college-search");
          if (cs) cs.value = aliasKey.toUpperCase();
          refreshColleges();
        },
      });
    }
    if (/predict|rank|chance/.test(query))
      synthetic.push({ type: "Shortcut", group: "shortcuts", title: t("searchJumpPredictor"), sub: "", hay: "predictor rank chance", go: () => { close(); window.location.href = "predictor/"; } });
    if (/\bmap\b/.test(query))
      synthetic.push({ type: "Shortcut", group: "shortcuts", title: t("searchJumpMap"), sub: "", hay: "map college map", go: () => { close(); window.location.href = "map/"; } });
    if (/compare/.test(query))
      synthetic.push({ type: "Shortcut", group: "shortcuts", title: t("searchJumpCompare"), sub: "", hay: "compare", go: () => { close(); window.location.href = "compare/"; } });

    const scored = [];
    for (const item of searchIndex) {
      let score = 0;
      const titleL = item.title.toLowerCase();
      const titleNorm = normalizeSearch(item.title);
      const hayL = item.hay;
      const hayNorm = normalizeSearch(item.hay);
      if (titleL.startsWith(query)) score += 6;
      else if (titleL.includes(query)) score += 4;
      if (hayL.includes(query)) score += 2;
      if (titleNorm.includes(normQuery)) score += 3;
      if (hayNorm.includes(normQuery)) score += 2;
      for (const w of words) if (hayL.includes(w)) score += 1;
      for (const w of expandedWords) if (hayL.includes(w)) score += 1;
      if (score === 0 && query.length >= 3) {
        const hayWords = hayL.split(/\s+/);
        for (const hw of hayWords) {
          if (editDistance(normQuery, normalizeSearch(hw)) <= 2) {
            score += 2;
            break;
          }
        }
      }
      if (score > 0) scored.push({ item, score });
    }
    scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
    const mapped = scored.slice(0, 8).map((x) => x.item);
    for (const it of mapped) {
      if (!it.group) {
        if (it.type === "Exam") it.group = "exams";
        else if (it.type === "College") it.group = "colleges";
        else if (it.type === "Stream") it.group = "branches";
        else if (it.type === "Course") it.group = "courses";
        else it.group = "colleges";
      }
    }
    current = synthetic.concat(mapped).slice(0, 10);
    active = current.length ? 0 : -1;
    renderResults(current, q);

    // Also search the full 5,981-college Supabase directory (debounced).
    clearTimeout(remoteTimer);
    if (query.length < 2) return;
    remoteTimer = setTimeout(async () => {
      const remoteItems = await fetchRemoteColleges(q);
      if (!remoteItems.length || input.value.trim() !== q.trim() || resultsEl.hidden) return;
      const seen = new Set(current.map((it) => it.title.toLowerCase()));
      const fresh = remoteItems.filter((it) => !seen.has(it.title.toLowerCase()));
      const exactRemote = fresh.filter((it) => it.exact);
      const merged = (exactRemote.length ? exactRemote.concat(current, fresh.filter((it) => !it.exact)) : current.concat(fresh)).slice(0, 10);
      current = merged;
      active = current.length ? 0 : -1;
      renderResults(current, q);
    }, 280);
  };

  const GROUP_ORDER = ["shortcuts", "institutes", "exams", "branches", "colleges", "courses"];
  const groupLabel = (g) => {
    const key =
      g === "shortcuts" ? "searchGroupShortcuts" :
      g === "institutes" ? "searchGroupInstitutes" :
      g === "exams" ? "searchGroupExams" :
      g === "branches" ? "searchGroupBranches" :
      g === "courses" ? "searchGroupCourses" :
      "searchGroupColleges";
    return t(key);
  };
  const renderResults = (items, q) => {
    if (!items.length) {
      resultsEl.innerHTML = q.trim()
        ? `<p class="search-empty">${esc(t("searchEmpty"))}</p>`
        : "";
      resultsEl.hidden = !q.trim();
      return;
    }
    const ordered = items.slice().sort((a, b) => {
      const ga = GROUP_ORDER.indexOf(a.group || "colleges");
      const gb = GROUP_ORDER.indexOf(b.group || "colleges");
      if (ga !== gb) return ga - gb;
      return 0;
    });
    let html = "";
    let currentGroup = null;
    ordered.forEach((it, i) => {
      if (it.group !== currentGroup) {
        currentGroup = it.group;
        html += `<div class="search-group">${esc(groupLabel(currentGroup))}</div>`;
      }
      const idx = items.indexOf(it);
      html += `
        <button class="search-item ${idx === active ? "sel" : ""}" type="button" data-idx="${idx}">
          <span class="search-type">${esc(it.type)}</span>
          <span class="search-text"><strong>${esc(it.title)}</strong><span class="small muted">${esc(it.sub || "")}</span></span>
        </button>`;
    });
    resultsEl.innerHTML = html;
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
    // Try the Supabase `colleges` table first. If it is missing, empty, or errors,
    // loadRemoteColleges() falls back to the built-in 138 curated colleges.
    refreshColleges();
    const { data } = await client.auth.getSession();
    if (data?.session?.user) await handleUser(data.session.user);
    client.auth.onAuthStateChange(async (event, session) => {
      if (event === "SIGNED_OUT") {
        state.user = null;
        state.profile = null;
        state.userProfile = null;
        updateAuthUI();
        populateDashboard();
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
  state.userProfile = await ensureUserProfile(user);
  await mergeSavedWithRemote();
  updateAuthUI();
  renderAllBookmarkStates();
  renderSaved();
  populateDashboard();
  // Apply saved dashboard preferences once on login.
  const prof = state.userProfile || {};
  if (prof.home_state || prof.category || prof.budget_range) applyDashboardPrefs(false);
}

/* ---------- Student dashboard (profiles table) ---------- */

function fillDashStateOptions() {
  const sel = $("#dash-state");
  if (!sel || sel.dataset.filled === "1") return;
  const base = Array.isArray(state.allStates) && state.allStates.length ? state.allStates : state.colleges.map((c) => c.state);
  const states = [...new Set(base.filter(Boolean))].sort((a, b) => a.localeCompare(b));
  for (const st of states) {
    const o = document.createElement("option");
    o.value = st;
    o.textContent = st;
    sel.appendChild(o);
  }
  sel.dataset.filled = "1";
}

async function ensureUserProfile(user) {
  if (!state.supabase || !user) return null;
  const meta = user.user_metadata || {};
  const base = {
    id: user.id,
    email: user.email || null,
    full_name: state.profile?.full_name || meta.full_name || (user.email ? user.email.split("@")[0] : "Student"),
  };
  try {
    const { data, error } = await state.supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
    if (error) return null;
    if (data) return data;
    const { data: inserted, error: insErr } = await state.supabase
      .from("profiles")
      .upsert({ ...base, updated_at: new Date().toISOString() }, { onConflict: "id" })
      .select("*")
      .maybeSingle();
    if (insErr) return base;
    return inserted || base;
  } catch {
    return null;
  }
}

function populateDashboard() {
  fillDashStateOptions();
  const prof = state.userProfile || {};
  const setVal = (sel, value) => {
    const el = $(sel);
    if (el) el.value = value;
  };
  setVal("#dash-state", prof.home_state || "");
  setVal("#dash-category", prof.category || "");
  setVal("#dash-budget", prof.budget_range || "");
  const plus = $("#plus-badge");
  if (plus) plus.hidden = !prof.is_pro;
  renderDashDeadlines();
}

function renderDashDeadlines() {
  const list = $("#dash-deadlines");
  if (!list) return;
  const now = new Date();
  const items = (state.saved.exam || [])
    .map((id) => state.exams.find((e) => String(e.id) === String(id)))
    .filter(Boolean)
    .map((e) => ({ e, st: examStatus(e, now) }))
    .sort((a, b) => (toDay(a.e.regEnd) ?? 9e15) - (toDay(b.e.regEnd) ?? 9e15));
  if (!items.length) {
    list.innerHTML = `<li class="muted small">${esc(t("dashNoDeadlines"))}</li>`;
    return;
  }
  list.innerHTML = items
    .map(
      ({ e, st }) =>
        `<li><strong>${esc(e.name)}</strong><span class="small muted">${esc(st.label)}${e.regEnd ? ` · ${esc(fmtDate(e.regEnd))}` : ""}</span></li>`
    )
    .join("");
}

function applyDashboardPrefs(notify = true) {
  const prof = state.userProfile || {};
  if (!(prof.home_state || prof.category || prof.budget_range)) {
    if (notify) toast(t("noPrefs"), "info");
    return false;
  }
  state.collegeStream = "all";
  state.collegeState = prof.home_state || "all";
  state.collegeCategory = prof.category || "all";
  state.collegeBudget = prof.budget_range || "all";
  state.collegePage = 1;
  const stateSel = $("#college-state");
  if (stateSel) stateSel.value = state.collegeState;
  const chip = (container, attr, value) =>
    $$(`${container} .chip`).forEach((c) => c.classList.toggle("active", c.dataset[attr] === value));
  chip("#college-category", "category", state.collegeCategory);
  chip("#college-budget", "budget", state.collegeBudget);
  refreshColleges();
  if (notify) {
    activateTab("colleges");
    closeOverlay($("#auth-modal"));
    toast(t("prefsApplied"), "success");
  }
  return true;
}

async function submitDashboardForm(e) {
  e.preventDefault();
  if (!state.user || !state.supabase) return;
  const btn = $("#dash-save");
  const patch = {
    id: state.user.id,
    email: state.user.email || null,
    home_state: $("#dash-state").value || null,
    category: $("#dash-category").value || null,
    budget_range: $("#dash-budget").value || null,
    updated_at: new Date().toISOString(),
  };
  btn.disabled = true;
  btn.textContent = "…";
  try {
    const { error } = await state.supabase.from("profiles").upsert(patch, { onConflict: "id" });
    if (error) {
      toast("Could not save preferences: " + error.message, "error");
    } else {
      state.userProfile = { ...(state.userProfile || {}), ...patch };
      populateDashboard();
      toast(t("prefsSaved"), "success");
    }
  } catch {
    toast("Network problem. Try again.", "error");
  } finally {
    btn.disabled = false;
    btn.textContent = t("dashSave");
  }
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
    if (label) label.textContent = t("studentLogin");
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
    populateDashboard();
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
  const raf = (typeof window !== "undefined" && window.requestAnimationFrame) || ((fn) => setTimeout(fn, 0));
  raf(() => el.classList.add("open"));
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

/* ---------- Counselling & documents guardrail (localStorage only) ---------- */
const GUARD_KEY = "pcmc-compass-guardrail";
const GUARD_ITEMS = Array.from({ length: 12 }, (_, i) => `guardItem${i + 1}`);
function loadGuardChecked() {
  try {
    const raw = JSON.parse(localStorage.getItem(GUARD_KEY) || "[]");
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch {
    return [];
  }
}
function saveGuardChecked(list) {
  try {
    localStorage.setItem(GUARD_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}
function updateGuardProgress() {
  const el = $("#guard-progress-count");
  if (!el) return;
  el.textContent = `${loadGuardChecked().length}/${GUARD_ITEMS.length}`;
}
function renderGuardrail() {
  const ul = $("#guard-checklist");
  if (!ul) return;
  const checked = new Set(loadGuardChecked());
  ul.innerHTML = GUARD_ITEMS.map((key, i) => {
    const is = checked.has(String(i));
    return `<li class="guard-item"><label class="guard-check"><input type="checkbox" data-guard="${i}" ${is ? "checked" : ""} /><span>${esc(t(key))}</span></label></li>`;
  }).join("");
  updateGuardProgress();
}
function setupGuardrail() {
  const ul = $("#guard-checklist");
  if (ul) {
    ul.addEventListener("click", (e) => {
      const cb = e.target && e.target.closest ? e.target.closest("input[data-guard]") : null;
      if (!cb) return;
      const idx = String(cb.dataset.guard);
      const set = new Set(loadGuardChecked());
      if (cb.checked) set.add(idx);
      else set.delete(idx);
      saveGuardChecked([...set]);
      updateGuardProgress();
    });
  }
  const reset = $("#guard-reset");

  if (reset) {
    reset.addEventListener("click", () => {
      try {
        localStorage.removeItem(GUARD_KEY);
      } catch {
        /* ignore */
      }
      renderGuardrail();

    });
  }
  renderGuardrail();
}

async function init() {
  // Private preview gate redirected this visitor; do not start the app.
  if (window.__PCMC_LOCKED__) return;
  setupLanguage();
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
  setupGuardrail();
  fillStreamSelect();

  const now = new Date();
  renderSummary(now);
  updateBento();
  loadHomeStats();
  setupWizard();
  renderLiveUpdates();
  renderExams(now);
  renderColleges();
  renderStreams();
  renderCourses();
  renderSaved();
  searchIndex = buildSearchIndex();
  setupNotifyButton();
  setupTimelineCalendar();
  setupPredictor();
  setupCompare();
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
    state.userProfile = null;
    updateAuthUI();
    populateDashboard();
    closeOverlay($("#auth-modal"));
    renderSaved();
    toast("Logged out.", "info");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!$("#auth-modal").hidden) closeOverlay($("#auth-modal"));
      if (!$("#feedback-modal").hidden) closeOverlay($("#feedback-modal"));
      if (!$("#compare-modal").hidden) closeOverlay($("#compare-modal"));
    }
  });

  const costToggle = $("#cost-toggle");
  if (costToggle) {
    costToggle.checked = state.costMode;
    costToggle.addEventListener("change", () => {
      state.costMode = costToggle.checked;
      renderColleges();
    });
  }
  setupFeedback();
  initSupabase();

  // "Know the official site? Send it to us" buttons on college cards.
  document.addEventListener("click", (e) => {
    if (!e.target.closest) return;
    const siteBtn = e.target.closest("[data-send-site]");
    const reportBtnEl = e.target.closest("[data-report-data]");
    if (!siteBtn && !reportBtnEl) return;
    openFeedback();
    // Pick the Content category for data and link fixes.
    const contentChip = $('#feedback-cats .chip[data-cat="Content"]');
    if (contentChip) {
      state.feedbackCat = "Content";
      $$("#feedback-cats .chip").forEach((c) => c.classList.toggle("active", c === contentChip));
    }
    const msg = $("#feedback-message");
    if (msg) {
      msg.value = siteBtn
        ? t("feedbackPrefill").replace("{name}", siteBtn.dataset.sendSite)
        : t("feedbackPrefillData").replace("{name}", reportBtnEl.dataset.reportData);
      setTimeout(() => {
        msg.focus();
        msg.scrollIntoView({ block: "center", behavior: "smooth" });
      }, 250);
    }
  });

  // Share a college: copy a direct link (#college-<slug>) that opens the directory on that college.
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest && e.target.closest("[data-share-college]");
    if (!btn) return;
    const slug = btn.dataset.shareCollege;
    const url = `${location.origin}${location.pathname}${location.search}#college-${encodeURIComponent(slug)}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: t("shareCollegeTitle") || "PCMC Compass college", text: t("shareCollegeText") || "College details on PCMC Compass", url });
        toast(t("shareDone"), "success");
      } catch (e) {
        /* user cancelled or share failed; do not fall back to copying */
      }
      return;
    }
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      /* try the old way below */
    }
    if (!copied) {
      try {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand("copy");
        ta.remove();
      } catch {
        copied = false;
      }
    }
    toast(copied ? t("shareCopied") : `${t("shareCopyFail")} ${url}`, copied ? "success" : "info");
  });

  // Deep link: /?k=...#college-<slug> opens that college's card.
  async function openCollegeFromHash() {
    const m = /^#college-(.+)$/.exec(location.hash || "");
    if (!m) return;
    let slug = m[1];
    try {
      slug = decodeURIComponent(slug);
    } catch {
      /* keep raw */
    }
    activateTab("colleges", { updateHash: false, scroll: false });
    resetCollegeFilters({ render: false });
    let target =
      state.colleges.find((c) => String(c.id) === slug) ||
      state.remoteColleges.rows.find((c) => String(c.id) === slug) ||
      null;
    if (!target) {
      // Fresh page load: the Supabase client is imported asynchronously. Wait for it.
      let waited = 0;
      while (!state.supabase && !state.remoteColleges.disabled && waited < 8000) {
        await new Promise((r) => setTimeout(r, 250));
        waited += 250;
      }
      if (state.supabase && !state.remoteColleges.disabled) {
        try {
          const { data } = await state.supabase.from("colleges").select(COLLEGE_COLUMNS).eq("slug", slug).maybeSingle();
          if (data) target = collegeFromRow(data);
        } catch {
          /* not found */
        }
      }
    }
    if (!target) return;
    state.collegeQuery = target.name;
    state.pinnedCollege = target;
    const cs = $("#college-search");
    if (cs) cs.value = target.name;
    const heading = $("#college-heading");
    if (heading) heading.textContent = target.name;
    renderColleges();
    // If the first directory request is still loading, let it finish, then reload with this college's name.
    let waited2 = 0;
    while (state.remoteColleges.loading && waited2 < 5000) {
      await new Promise((r) => setTimeout(r, 150));
      waited2 += 150;
    }
    refreshColleges();
    let tries = 0;
    const reveal = () => {
      const el = document.getElementById(`college-${target.id}`);
      if (el && !state.remoteColleges.loading) {
        el.classList.add("pinned-card");
        el.scrollIntoView({ block: "center" });
        return;
      }
      if (tries++ < 25) setTimeout(reveal, 300);
    };
    setTimeout(reveal, 400);
  }
  // Deep link from /states/: /#state-<State name> opens the directory with that state filter.
  async function openStateFromHash() {
    const m = /^#state-(.+)$/.exec(location.hash || "");
    if (!m) return;
    let name = m[1];
    try {
      name = decodeURIComponent(name);
    } catch {
      /* keep raw */
    }
    name = name.trim();
    if (!name) return;
    activateTab("colleges", { updateHash: false, scroll: false });
    resetCollegeFilters({ render: false });
    const stateSel = $("#college-state");
    if (stateSel) {
      const has = [...stateSel.options].some((o) => o.value === name);
      if (!has) {
        const o = document.createElement("option");
        o.value = name;
        o.textContent = name;
        stateSel.appendChild(o);
      }
      stateSel.value = name;
    }
    state.collegeState = name;
    const heading = $("#college-heading");
    if (heading) heading.textContent = `Colleges in ${name}`;
    refreshColleges();
    const wrap = $(".tabs-wrap");
    if (wrap) setTimeout(() => wrap.scrollIntoView({ block: "start" }), 350);
  }
  // Deep link from /guides/ branch cards: /#stream-<id> opens the directory with that stream filter.
  function openStreamFromHash() {
    const m = /^#stream-([a-z0-9-]+)$/.exec(location.hash || "");
    if (!m) return;
    const id = m[1];
    const stream = state.streamById.get(id);
    if (!stream) return;
    activateTab("colleges", { updateHash: false, scroll: false });
    resetCollegeFilters({ render: false });
    state.collegeStream = id;
    const sel = $("#college-stream");
    if (sel) sel.value = id;
    const heading = $("#college-heading");
    if (heading) heading.textContent = `Colleges for ${stream.name}`;
    refreshColleges();
    const wrap = $(".tabs-wrap");
    if (wrap) setTimeout(() => wrap.scrollIntoView({ block: "start" }), 350);
  }
  window.addEventListener("hashchange", () => {
    if (/^#college-/.test(location.hash || "")) openCollegeFromHash();
    else if (/^#state-/.test(location.hash || "")) openStateFromHash();
    else if (/^#stream-/.test(location.hash || "")) openStreamFromHash();
    else if (/^#shortlist=/.test(location.hash || "")) openShortlistFromHash();
  });
  openCollegeFromHash();
  openStateFromHash();
  openStreamFromHash();
  openShortlistFromHash();

  // Homepage CTAs: jump straight into the full colleges directory.
  $$("[data-explore]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      activateTab("colleges");
    });
  });
  // Homepage quick-entry cards: pre-apply a filter and open the directory.
  $$("[data-quick]").forEach((btn) => {
    btn.addEventListener("click", () => applyQuickEntry(btn.dataset.quick));
  });

  // Language toggle (English | हिन्दी)
  const langBtn = $("#lang-toggle");
  if (langBtn) {
    langBtn.addEventListener("click", () => {
      state.lang = state.lang === "hi" ? "en" : "hi";
      try {
        localStorage.setItem(LANG_KEY, state.lang);
      } catch {
        /* ignore */
      }
      applyLanguage();
    });
  }
  // Dashboard form (profiles table)
  const dashForm = $("#dash-form");
  if (dashForm) dashForm.addEventListener("submit", submitDashboardForm);
  const dashApply = $("#dash-apply");
  if (dashApply) dashApply.addEventListener("click", () => applyDashboardPrefs(true));

  // Filter panel starts closed on phones and open on larger screens.
  const filtersPanel = $("#college-filters");
  if (filtersPanel && window.matchMedia && window.matchMedia("(max-width: 760px)").matches) {
    filtersPanel.open = false;
  }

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

  // 150ms debounced search so typing stays smooth on mobile.
  let collegeSearchTimer = null;
  $("#college-search").addEventListener("input", (e) => {
    state.pinnedCollege = null;
    state.collegeQuery = e.target.value;
    clearTimeout(collegeSearchTimer);
    collegeSearchTimer = setTimeout(() => refreshColleges(), 150);
  });
  $("#college-stream").addEventListener("change", (e) => {
    state.collegeStream = e.target.value;
    state.collegePage = 1;
    refreshColleges();
  });
  $("#college-state").addEventListener("change", (e) => {
    state.collegeState = e.target.value;
    refreshColleges();
  });
  const chipGroup = (sel, attr, handler) => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      $$(`${sel} .chip`).forEach((c) => c.classList.toggle("active", c === btn));
      handler(btn.dataset[attr], btn);
    });
  };
  chipGroup("#college-type", "type", (value) => {
    state.collegeType = value;
    state.collegePage = 1;
    renderColleges();
  });
  chipGroup("#college-budget", "budget", (value) => {
    state.collegeBudget = value;
    refreshColleges();
  });
  chipGroup("#college-category", "category", (value) => {
    state.collegeCategory = value;
    state.collegePage = 1;
    renderColleges();
  });
  chipGroup("#college-exam", "exam", (value) => {
    state.collegeExam = value;
    state.collegePage = 1;
    renderColleges();
  });
  $("#include-unverified").addEventListener("change", (e) => {
    state.includeUnverified = e.target.checked;
    refreshColleges();
  });
  $("#hostel-toggle").addEventListener("change", (e) => {
    state.showHostel = e.target.checked;
    renderColleges();
  });
  $("#tfw-toggle").addEventListener("change", (e) => {
    state.tfwOnly = e.target.checked;
    refreshColleges();
  });
  $("#scholarship-toggle").addEventListener("change", (e) => {
    state.scholarshipOnly = e.target.checked;
    refreshColleges();
  });
  $("#college-sort").addEventListener("change", (e) => {
    state.collegeSort = e.target.value;
    state.collegePage = 1;
    renderColleges();
  });
  $("#college-load-more").addEventListener("click", () => {
    const rc = state.remoteColleges;
    if (rc.active && state.supabase && !rc.disabled) loadRemoteColleges({ append: true });
    else {
      state.collegePage += 1;
      renderColleges();
    }
  });
  $("#college-reset").addEventListener("click", () => resetCollegeFilters());
  $("#ics-all").addEventListener("click", () => downloadIcs(state.exams, "pcmc-exam-dates.ics"));
  setupSavedTools();

  // Apply the saved language and reveal elements that are already on screen.
  applyLanguage();
  revealVisible();
}

init().catch((err) => {
  console.error(err);
  const next = document.querySelector("#next-action");
  if (next) next.textContent = "Could not load the data. Open the site with a web server, not as a local file.";
});
