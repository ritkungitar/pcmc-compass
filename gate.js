/* Private preview gate.
   Only visitors with the shared link (?k=TOKEN) or who entered it once can see the site.
   Others are sent to private.html. No server is needed (works on GitHub Pages).
   Note: this hides the site from normal visitors, but the files are still public in the repo. */
(function () {
  var TOKEN = "pcmc-751db2862e79";
  var STORE_KEY = "pcmc-pass";
  var script = document.currentScript;
  var privateUrl = new URL("private.html", script ? script.src : location.href).href;

  function allow() {
    try { localStorage.setItem(STORE_KEY, TOKEN); } catch (e) {}
    // Remove the token from the address bar after it is saved.
    try {
      if (location.search.indexOf("k=") !== -1) {
        var url = new URL(location.href);
        url.searchParams.delete("k");
        history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
    } catch (e) {}
  }

  var saved = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch (e) {}
  if (saved === TOKEN) {
    window.__PCMC_ALLOWED__ = true;
    return;
  }
  var params = new URLSearchParams(location.search);
  if (params.get("k") === TOKEN) {
    allow();
    window.__PCMC_ALLOWED__ = true;
    return;
  }
  // Locked: stop the page and go to the private-preview notice.
  window.__PCMC_LOCKED__ = true;
  try { document.documentElement.innerHTML = ""; } catch (e) {}
  location.replace(privateUrl);
})();
