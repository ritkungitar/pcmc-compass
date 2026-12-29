// Shared status logic. Used by the web page and by the email alert script.
const MS_DAY = 86400000;

export function toDay(iso) {
  if (!iso) return null;
  const parts = String(iso).split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

export function dayOf(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

export function diffDays(fromMs, toMs) {
  return Math.round((toMs - fromMs) / MS_DAY);
}

export function fmtDate(iso, opts) {
  const ms = toDay(iso);
  if (ms == null) return "";
  const d = new Date(ms);
  const base = { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
  return d.toLocaleDateString("en-IN", Object.assign(base, opts || {}));
}

export function fmtRange(startIso, endIso) {
  if (!startIso && !endIso) return "";
  if (startIso === endIso || !endIso) return fmtDate(startIso);
  if (!startIso) return fmtDate(endIso);
  const a = toDay(startIso);
  const b = toDay(endIso);
  const ya = new Date(a).getUTCFullYear();
  const yb = new Date(b).getUTCFullYear();
  if (ya === yb) {
    return `${fmtDate(startIso, { year: undefined })} – ${fmtDate(endIso)}`;
  }
  return `${fmtDate(startIso)} – ${fmtDate(endIso)}`;
}

export function monthKey(date) {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${date.getFullYear()}-${m}`;
}

export function monthName(ym) {
  if (!ym) return "";
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function days(n) {
  return `${n} day${n === 1 ? "" : "s"}`;
}

// Returns one main state for the card and alerts.
export function examStatus(exam, now = new Date()) {
  const today = dayOf(now);
  const regStart = toDay(exam.regStart);
  const regEnd = toDay(exam.regEnd);
  const examStart = toDay(exam.examStart);
  const examEnd = toDay(exam.examEnd);

  let state;
  let tone;
  let label;

  if (regEnd != null && today > regEnd) {
    state = "closed";
    tone = "closed";
    label = `Registration closed (${fmtDate(exam.regEnd)})`;
  } else if (regStart != null && today < regStart) {
    const d = diffDays(today, regStart);
    if (d <= 14) {
      state = "opens_soon";
      tone = "soon";
      label = `Opens ${fmtDate(exam.regStart)} (in ${days(d)})`;
    } else {
      state = "upcoming";
      tone = "waiting";
      label = `Registration opens ${fmtDate(exam.regStart)} (in ${days(d)})`;
    }
  } else if (regStart != null && regEnd != null && today >= regStart && today <= regEnd) {
    const d = diffDays(today, regEnd);
    state = "open";
    tone = "open";
    label =
      d === 0
        ? `OPEN NOW · last day today (${fmtDate(exam.regEnd)})`
        : `OPEN NOW · closes ${fmtDate(exam.regEnd)} (${days(d)} left)`;
  } else if (regStart == null && regEnd != null && today <= regEnd && exam.regStatus === "announced") {
    const d = diffDays(today, regEnd);
    state = "open";
    tone = "open";
    label =
      d === 0
        ? `OPEN NOW · last day today (${fmtDate(exam.regEnd)})`
        : `OPEN NOW · closes ${fmtDate(exam.regEnd)} (${days(d)} left)`;
  } else if (regStart != null && regEnd == null && today >= regStart) {
    state = "open";
    tone = "open";
    label = `OPEN NOW · last date not announced yet (opened ${fmtDate(exam.regStart)})`;
  } else if (exam.expectedMonth && exam.expectedMonth === monthKey(now)) {
    state = "check_now";
    tone = "soon";
    label = `Expected this month (${monthName(exam.expectedMonth)}) — check the official site`;
  } else {
    state = "waiting";
    tone = "waiting";
    label = exam.regText || "Registration dates not announced yet";
  }

  let examDays = null;
  if (examStart != null) {
    const d = diffDays(today, examStart);
    if (d >= 0) examDays = d;
  }

  return { state, tone, label, examDays };
}

export function sortExams(exams, now = new Date()) {
  const order = { open: 0, opens_soon: 1, check_now: 2, upcoming: 3, waiting: 4, closed: 5 };
  return exams
    .map((e) => ({ exam: e, st: examStatus(e, now) }))
    .sort((a, b) => {
      const o = order[a.st.state] - order[b.st.state];
      if (o !== 0) return o;
      const da = toDay(a.exam.regEnd) ?? toDay(a.exam.regStart) ?? toDay(a.exam.examStart) ?? 9e15;
      const db = toDay(b.exam.regEnd) ?? toDay(b.exam.regStart) ?? toDay(b.exam.examStart) ?? 9e15;
      return da - db;
    });
}

// Builds alert objects. `seen` is a Set of keys already sent.
export function buildAlerts(exams, now = new Date(), seen = new Set()) {
  const today = dayOf(now);
  const alerts = [];
  const add = (key, kind, exam, text, when) => {
    if (seen.has(key)) return;
    alerts.push({ key, kind, examId: exam.id, examName: exam.name, text, when, link: exam.link });
  };

  for (const exam of exams) {
    const st = examStatus(exam, now);
    const regStart = toDay(exam.regStart);
    const regEnd = toDay(exam.regEnd);
    const examStart = toDay(exam.examStart);

    if (st.state === "open") {
      add(`open:${exam.id}:${exam.regEnd || "na"}`, "open", exam, st.label, 1);
      if (regEnd != null) {
        const left = diffDays(today, regEnd);
        if (left <= 7) {
          add(
            `closing:${exam.id}:${exam.regEnd}`,
            "closing",
            exam,
            left === 0 ? "Last day to apply is TODAY." : `Last date to apply is ${fmtDate(exam.regEnd)} (${days(left)} left).`,
            0
          );
        }
      }
    }

    if (st.state === "opens_soon" && regStart != null) {
      const d = diffDays(today, regStart);
      if (d <= 7) {
        add(
          `soon:${exam.id}:${exam.regStart}`,
          "opens_soon",
          exam,
          `Registration opens ${fmtDate(exam.regStart)} (in ${days(d)}). Get your documents ready.`,
          d === 0 ? 0 : 2
        );
      }
    }

    if (st.state === "check_now") {
      add(
        `check:${exam.id}:${monthKey(now)}`,
        "check_now",
        exam,
        `Dates were expected this month (${monthName(exam.expectedMonth)}). Check the official site for the notice.`,
        3
      );
    }

    if (examStart != null && st.examDays != null && st.examDays <= 7) {
      add(
        `exam:${exam.id}:${exam.examStart}`,
        "exam_soon",
        exam,
        `Exam is ${st.examDays === 0 ? "TODAY" : `in ${days(st.examDays)}`} (${exam.examText}). Download your admit card.`,
        1
      );
    }
  }

  alerts.sort((a, b) => a.when - b.when || a.examName.localeCompare(b.examName));
  return alerts;
}

export function nextActionable(exams, now = new Date()) {
  const today = dayOf(now);
  const items = [];
  for (const exam of exams) {
    const st = examStatus(exam, now);
    if (st.state === "open") {
      const end = toDay(exam.regEnd);
      if (end != null) items.push({ ms: end, text: `${exam.name} registration closes`, date: exam.regEnd, id: exam.id });
    } else if (st.state === "opens_soon" || st.state === "upcoming") {
      const start = toDay(exam.regStart);
      if (start != null && start >= today) items.push({ ms: start, text: `${exam.name} registration opens`, date: exam.regStart, id: exam.id });
    }
  }
  items.sort((a, b) => a.ms - b.ms);
  return items[0] || null;
}
