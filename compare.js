/* PCMC Compass — shared compare helpers + floating dock */
(function () {
  const KEY = "pcmc-compass-compare";
  function get() {
    try { const raw = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(raw) ? raw : []; } catch { return []; }
  }
  function set(list) { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 4))); } catch (e) {} updateDock(); }
  function has(id) { return get().some((c) => String(c.id) === String(id)); }
  function toggle(college) {
    const list = get();
    const idx = list.findIndex((c) => String(c.id) === String(college.id));
    if (idx >= 0) { list.splice(idx, 1); }
    else if (list.length < 4) { list.push(college); }
    set(list);
    return idx < 0 && list.length <= 4;
  }
  function clear() { set([]); }

  function updateDock() {
    let dock = document.getElementById("compare-dock");
    const list = get();
    if (!list.length) { if (dock) dock.hidden = true; return; }
    if (!dock) {
      dock = document.createElement("div");
      dock.id = "compare-dock";
      dock.className = "compare-dock";
      document.body.appendChild(dock);
    }
    dock.hidden = false;
    const chips = list.map((c) => `<span class="compare-chip">${escapeHtml(c.name)}<button type="button" data-remove="${escapeHtml(c.id)}" aria-label="Remove">×</button></span>`).join("");
    dock.innerHTML = `
      <div class="compare-dock-inner">
        <span class="compare-dock-count">${list.length} selected</span>
        <div class="compare-dock-chips">${chips}</div>
        <a class="btn btn-primary compare-now" href="compare/?compare=${encodeURIComponent(list.map((c) => c.id).join(","))}">Compare Now →</a>
        <button type="button" class="btn btn-ghost compare-clear">Clear</button>
      </div>`;
    dock.querySelectorAll("[data-remove]").forEach((b) => {
      b.addEventListener("click", () => {
        const id = b.dataset.remove;
        set(get().filter((c) => String(c.id) !== String(id)));
      });
    });
    const clr = dock.querySelector(".compare-clear");
    if (clr) clr.addEventListener("click", clear);
  }

  function escapeHtml(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }

  // Sync toggles: update button labels
  function syncToggles() {
    document.querySelectorAll("[data-compare-toggle]").forEach((btn) => {
      const id = btn.dataset.compareToggle;
      const on = has(id);
      btn.textContent = on ? "✓ Compare" : "+ Compare";
      btn.classList.toggle("is-on", on);
    });
  }

  // Delegated click handler for compare toggles
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-compare-toggle]");
    if (!btn) return;
    e.preventDefault();
    const id = btn.dataset.compareToggle;
    // find college object from data attributes or nearest card
    let college = null;
    try {
      const card = btn.closest("[data-college-json]");
      if (card) college = JSON.parse(card.dataset.collegeJson);
    } catch {}
    if (!college) {
      college = { id, name: btn.dataset.compareName || id };
    }
    toggle(college);
    syncToggles();
  });

  window.PCMC_COMPARE = { get, set, has, toggle, clear, syncToggles };

  // init
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { updateDock(); syncToggles(); });
  else { updateDock(); syncToggles(); }
})();
