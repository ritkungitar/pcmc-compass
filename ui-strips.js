(function () {
  const LANG_KEY = "pcmc-compass-lang";
  function lang() { return localStorage.getItem(LANG_KEY) || "en"; }
  function isHi() { return lang() === "hi"; }

  const glossary = {
    "Cutoff": { en: "The score or rank at which a college stops admitting in a round.", hi: "वह स्कोर या रैंक जिस पर एक कॉलेज एक राउंड में एडमिशन बंद कर देता है।" },
    "Closing Rank": { en: "The last rank admitted in a round for a branch.", hi: "एक ब्रांच में एक राउंड में एडमिट हुआ आखिरी रैंक।" },
    "HS Quota": { en: "Home State quota: seats reserved for students from that state.", hi: "होम स्टेट कोटा: उस राज्य के छात्रों के लिए आरक्षित सीटें।" },
    "OS Quota": { en: "Other State quota: seats for students from other states.", hi: "अन्य राज्य कोटा: अन्य राज्यों के छात्रों के लिए सीटें।" },
    "AI Quota": { en: "All India quota: open to all students nationwide.", hi: "ऑल इंडिया कोटा: देश भर के सभी छात्रों के लिए खुला।" },
    "Category/EWS": { en: "Reserved seats for SC/ST/OBC/EWS categories.", hi: "SC/ST/OBC/EWS वर्गों के लिए आरक्षित सीटें।" },
    "Median vs CTC": { en: "Median is the middle salary; CTC is total cost to company.", hi: "मीडियन मध्य वेतन है; CTC कंपनी का कुल खर्च है।" },
    "Net Cost": { en: "Total 4-year cost after waivers and hostel.", hi: "वेतन माफी और हॉस्टल के बाद 4 साल का कुल खर्च।" },
    "EMI Moratorium": { en: "No EMI during study; repayment starts after course.", hi: "पढ़ाई के दौरान कोई EMI नहीं; रिपेमेंट कोर्स के बाद शुरू।" },
    "Refund Window": { en: "Period to cancel admission and get fee refund.", hi: "एडमिशन रद्द करके फीस वापस लेने का समय।" },
  };

  const howto = {
    home: { en: ["Search or filter colleges by stream, fee, type, state.", "Save colleges to your shortlist.", "Share or export your shortlist."], hi: ["स्ट्रीम, फीस, टाइप, राज्य से कॉलेज खोजें या फ़िल्टर करें।", "कॉलेज अपनी शॉर्टलिस्ट में सेव करें।", "अपनी शॉर्टलिस्ट शेयर या एक्सपोर्ट करें।"] },
    predictor: { en: ["Pick your exam and enter your score.", "Read Safe/Target/Reach tags.", "Save or export predicted colleges."], hi: ["अपना एग्ज़ाम चुनें और स्कोर डालें।", "Safe/Target/Reach टैग पढ़ें।", "प्रेडिक्टेड कॉलेज सेव या एक्सपोर्ट करें।"] },
    compare: { en: ["Add up to 4 colleges with + Compare.", "Adjust income, living, and loan sliders.", "Read net cost and ROI, then export parent brief."], hi: ["+ Compare से 4 तक कॉलेज जोड़ें।", "आय, रहने और लोन स्लाइडर एडजस्ट करें।", "नेट कॉस्ट और ROI पढ़ें, फिर पैरेंट ब्रीफ एक्सपोर्ट करें।"] },
    choices: { en: ["Import from saved shortlist.", "Reorder rows and set branch/quota/exam.", "Export CSV or print worksheet."], hi: ["सेव शॉर्टलिस्ट से इम्पोर्ट करें।", "रो रीऑर्डर करें और ब्रांच/कोटा/एग्ज़ाम सेट करें।", "CSV एक्सपोर्ट या वर्कशीट प्रिंट करें।"] },
    map: { en: ["Filter by stream, fee, type, state.", "Click a pin for details.", "Save colleges you like."], hi: ["स्ट्रीम, फीस, टाइप, राज्य से फ़िल्टर करें।", "डिटेल्स के लिए पिन क्लिक करें।", "पसंदीदा कॉलेज सेव करें।"] },
    finance: { en: ["Read loan options from official banks.", "Use the EMI calculator.", "Compare interest and tenure."], hi: ["ऑफिशियल बैंकों के लोन ऑप्शन पढ़ें।", "EMI कैलकुलेटर इस्तेमाल करें।", "ब्याज और अवधि तुलना करें।"] },
    guides: { en: ["Pick a guide by topic.", "Follow steps in order.", "Use links to official sources."], hi: ["टॉपिक से गाइड चुनें।", "क्रम में स्टेप फॉलो करें।", "ऑफिशियल स्रोत लिंक इस्तेमाल करें।"] },
  };

  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));}

  // Inject how-to strip
  function injectHowto() {
    const main = document.querySelector("main");
    if (!main) return;
    const key = main.dataset.howto;
    if (!key || !howto[key]) return;
    const existingHowto = document.getElementById("howto-strip");
    if (existingHowto) existingHowto.remove();
    const steps = isHi() ? howto[key].hi : howto[key].en;
    const strip = document.createElement("div");
    strip.id = "howto-strip";
    strip.className = "howto-strip";
    strip.innerHTML = `<details><summary>How to use (30s)</summary><ol>${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></details>`;
    main.insertBefore(strip, main.firstChild);
  }

  // Inject legend bar
  function injectLegend() {
    let host = document.getElementById("legend-bar");
    if (!host) {
      const main = document.querySelector("main");
      if (!main) return;
      host = document.createElement("div");
      host.id = "legend-bar";
      main.insertBefore(host, main.firstChild);
    }
    const L = isHi();
  const items = [
      { cls: "safe", label: L ? "सेफ" : "Safe" },
      { cls: "target", label: L ? "टारगेट" : "Target" },
      { cls: "reach", label: L ? "रीच" : "Reach" },
      { cls: "tier", label: "IIT" }, { cls: "tier", label: "NIT" }, { cls: "tier", label: "IIIT" },
      { cls: "tier", label: L ? "सरकारी" : "Govt" },
      { cls: "tier", label: L ? "AICTE प्राइवेट" : "AICTE Private" },
      { cls: "trust", label: L ? "ऑफिशियल रेफ" : "Official Ref" },
      { cls: "trust", label: L ? "बेंचमार्क" : "Benchmark" },
      { cls: "trust", label: L ? "अनुमानित टियर" : "Est. Tier" },
    ];
    host.innerHTML = `<div class="legend-bar">${items.map((it) => `<span class="legend-pill ${it.cls}">${esc(it.label)}</span>`).join("")}</div>`;
  }

  // Glossary popover delegation
  function setupGlossary() {
    document.addEventListener("click", (e) => {
      const term = e.target.closest("[data-glossary]");
      if (!term) {
        document.querySelectorAll(".glossary-popover").forEach((p) => p.remove());
        return;
      }
      e.stopPropagation();
      document.querySelectorAll(".glossary-popover").forEach((p) => p.remove());
      const key = term.dataset.glossary;
      const g = glossary[key];
      if (!g) return;
      const pop = document.createElement("div");
      pop.className = "glossary-popover";
      pop.textContent = isHi() ? g.hi : g.en;
      document.body.appendChild(pop);
      const r = term.getBoundingClientRect();
      pop.style.top = (window.scrollY + r.bottom + 6) + "px";
      pop.style.left = (window.scrollX + r.left) + "px";
    });
  }

  function injectStyles() {
    if (document.getElementById("ui-strips-styles")) return;
    const s = document.createElement("style");
    s.id = "ui-strips-styles";
    s.textContent = `
      .howto-strip { margin: 12px 0; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); padding: 8px 12px; }
      .howto-strip summary { cursor: pointer; font-weight: 600; color: var(--ink); }
      .howto-strip ol { margin: 8px 0 0 18px; color: var(--muted); font-size: 13px; line-height: 1.6; }
      .legend-bar { display: flex; gap: 6px; flex-wrap: wrap; padding: 8px 0; }
      .legend-pill { font-size: 11px; padding: 3px 9px; border-radius: 9999px; border: 1px solid var(--line); background: var(--surface); color: var(--ink); }
      .legend-pill.safe { background: rgba(13,148,136,0.12); color: #0D9488; border-color: transparent; }
      .legend-pill.target { background: rgba(217,119,6,0.12); color: #D97706; border-color: transparent; }
      .legend-pill.reach { background: rgba(225,29,72,0.12); color: #E11D48; border-color: transparent; }
      .glossary-popover { position: absolute; max-width: 260px; padding: 8px 12px; border-radius: 10px; background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow-md); font-size: 13px; color: var(--ink); z-index: 100; }
      [data-glossary] { cursor: help; text-decoration: underline dotted; }
    `;
    document.head.appendChild(s);
  }

  function translateNav() {
    const L = isHi();
    document.querySelectorAll(".nav-more-btn").forEach((b) => { b.textContent = L ? "अधिक ▾" : "More ▾"; });
    document.querySelectorAll(".nav-more-menu a").forEach((a) => {
      const href = a.getAttribute("href") || "";
      if (href.indexOf("choices") !== -1) a.textContent = L ? "चॉइस फिलिंग" : "Choice Filling";
      else if (href.indexOf("finance") !== -1) a.textContent = L ? "फ़ाइनेंस और लोन" : "Finance & Loans";
    });
  }

  function refreshStrips() {
    injectHowto();
    injectLegend();
    translateNav();
  }

  function setupLangWatch() {
    const btn = document.getElementById("lang-toggle");
    if (!btn) return;
    btn.addEventListener("click", () => setTimeout(refreshStrips, 0));
  }

  function init() {
    injectStyles();
    const start = () => { run(); setupLangWatch(); };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }
  function closeAllNavMore() {
    document.querySelectorAll(".nav-more.open").forEach((wrap) => {
      wrap.classList.remove("open");
      const btn = wrap.querySelector(".nav-more-btn");
      if (btn) btn.setAttribute("aria-expanded", "false");
    });
  }
  function positionNavMenu(wrap) {
    const btn = wrap.querySelector(".nav-more-btn");
    const menu = wrap.querySelector(".nav-more-menu");
    if (!btn || !menu) return;
    if (!window.matchMedia("(max-width: 1280px)").matches) return;
    const r = btn.getBoundingClientRect();
    const mw = menu.offsetWidth || 200;
    let left = Math.min(r.left, window.innerWidth - mw - 8);
    if (left < 8) left = 8;
    menu.style.position = "fixed";
    menu.style.top = (r.bottom + 6) + "px";
    menu.style.left = left + "px";
    menu.style.right = "auto";
    menu.style.zIndex = "1200";
  }
  function setupNavMore() {
    document.querySelectorAll(".nav-more").forEach((wrap) => {
      const btn = wrap.querySelector(".nav-more-btn");
      const menu = wrap.querySelector(".nav-more-menu");
      if (!btn) return;
      btn.setAttribute("aria-expanded", wrap.classList.contains("open") ? "true" : "false");
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const willOpen = !wrap.classList.contains("open");
        closeAllNavMore();
        if (willOpen) {
          wrap.classList.add("open");
          btn.setAttribute("aria-expanded", "true");
          positionNavMenu(wrap);
        }
      });
      if (menu) {
        menu.addEventListener("click", (e) => { e.stopPropagation(); });
      }
    });
    document.addEventListener("click", (e) => {
      if (e.target.closest(".nav-more")) return;
      closeAllNavMore();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllNavMore();
    });
    window.addEventListener("resize", () => {
      closeAllNavMore();
      document.querySelectorAll(".nav-more-menu").forEach((m) => {
        m.style.position = ""; m.style.top = ""; m.style.left = ""; m.style.right = ""; m.style.zIndex = "";
      });
    });
  }

  function run() {
    refreshStrips();
    setupGlossary();
    setupNavMore();
  }
  init();
})();
