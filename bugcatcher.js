(function () {
  "use strict";
  var KEY = "pcmc-bug-report";
  var MAX = 10;
  function lang() {
    try { return localStorage.getItem("pcmc-compass-lang") || "en"; } catch (e) { return "en"; }
  }
  function load() {
    try { var r = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(r) ? r : []; } catch (e) { return []; }
  }
  function save(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch (e) {}
  }
  function push(err) {
    try {
      var list = load();
      var sig = (err.type || "") + "|" + (err.msg || "") + "|" + (err.src || "");
      if (list.some(function (x) { return x.sig === sig; })) return;
      list.unshift({
        sig: sig,
        type: err.type || "error",
        msg: String(err.msg || "").slice(0, 300),
        src: String(err.src || "").slice(0, 200),
        route: location.pathname + location.search + location.hash,
        size: window.innerWidth + "x" + window.innerHeight,
        lang: lang(),
        ts: new Date().toISOString(),
      });
      save(list);
    } catch (e) {}
  }

  window.addEventListener("error", function (e) {
    push({ type: "js", msg: e.message, src: e.filename + ":" + e.lineno });
  });
  window.addEventListener("unhandledrejection", function (e) {
    var msg = e.reason && e.reason.message ? e.reason.message : String(e.reason);
    push({ type: "promise", msg: msg, src: "unhandledrejection" });
  });

  // Failed JSON/data loads
  var origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function () {
      var url = (arguments[0] && arguments[0].url) ? arguments[0].url : String(arguments[0] || "");
      return origFetch.apply(this, arguments).then(function (res) {
        if (!res.ok && /\.json(\?|$)/.test(url)) {
          push({ type: "fetch", msg: "HTTP " + res.status, src: url });
        }
        return res;
      }).catch(function (err) {
        if (/\.json(\?|$)/.test(url)) push({ type: "fetch", msg: String(err && err.message || err), src: url });
        throw err;
      });
    };
  }

  // Horizontal overflow check
  function checkOverflow() {
    try {
      var sw = document.documentElement.scrollWidth;
      var cw = document.documentElement.clientWidth;
      if (sw > cw + 2) {
        push({ type: "overflow", msg: "scrollWidth " + sw + " > clientWidth " + cw, src: "layout" });
      }
    } catch (e) {}
  }
  window.addEventListener("load", function () { setTimeout(checkOverflow, 1000); });
  window.addEventListener("resize", checkOverflow);

  // Copy Bug Report
  function buildReport() {
    var list = load();
    if (!list.length) return lang() === "hi" ? "कोई बग रिकॉर्ड नहीं।" : "No bugs recorded.";
    var lines = ["# PCMC Compass Bug Report", "", "Route: " + (location.pathname + location.search + location.hash), "Lang: " + lang(), "Size: " + window.innerWidth + "x" + window.innerHeight, "", "## Errors", ""];
    list.forEach(function (e, i) {
      lines.push((i + 1) + ". **" + e.type + "** — " + e.msg);
      if (e.src) lines.push("   - src: " + e.src);
      lines.push("   - when: " + e.ts);
    });
    return lines.join("\n");
  }
  function copyReport() {
    var text = buildReport();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { alert(lang() === "hi" ? "बग रिपोर्ट कॉपी हो गई।" : "Bug report copied."); }).catch(function () { fallback(text); });
    } else {
      fallback(text);
    }
  }
  function fallback(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      alert(lang() === "hi" ? "बग रिपोर्ट कॉपी हो गई।" : "Bug report copied.");
    } catch (e) { alert(text); }
  }

  // Wire footer issue link if present
  function wire() {
    var el = document.getElementById("footer-feedback-btn") || document.getElementById("footer-issue-btn");
    if (el) {
      // add a subtle copy bug report button next to it
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "link-btn";
      btn.textContent = lang() === "hi" ? "बग रिपोर्ट कॉपी करें" : "Copy Bug Report";
      btn.style.marginLeft = "8px";
      btn.addEventListener("click", copyReport);
      if (el.parentNode) el.parentNode.insertBefore(btn, el.nextSibling);
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
  else wire();

  // expose for manual use
  window.copyBugReport = copyReport;
})();
