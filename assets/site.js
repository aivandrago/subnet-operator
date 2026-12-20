/* Hypersurgery: the small shared script of every page.
   - light/dark switch in the header (remembered in localStorage "hs-theme"; the first paint is set by a line in <head>:
     Dusk, the dark theme, is the default for everyone; the light theme only when the visitor chose it here)
   - a breadcrumb next to the brand
   - the Products menu closes on an outside click or Escape
   The pages work without it. */
(function () {
  "use strict";
  var d = document, de = d.documentElement;
  var path = location.pathname.replace(/index\.html$/, "");
  var NAMES = {
    "/devops-operator/": "DOP Operator", "/devops-operator/install/": "DOP Operator · Install", "/skt-operator/": "SKT Operator",
    "/skt-operator/gpu/": "SKT Operator for GPUs", "/subnet-operator/": "Subnet Operator", "/alert-operator/": "Alert Operator",
    "/team-network/": "Team Network", "/ward-operator/": "Ward Operator", "/finops-operator/": "FinOps Operator",
    "/articles/": "Articles", "/docs/": "Install Subnet Operator", "/article/": "Subnet Operator article"
  };
  function setTheme(t) {
    de.classList.toggle("dark", t === "dark");
    try { localStorage.setItem("hs-theme", t); } catch (e) {}
    [].forEach.call(d.querySelectorAll(".hs-theme"), function (b) { b.setAttribute("aria-pressed", t === "dark" ? "true" : "false"); });
    var m = d.querySelector('meta[name="theme-color"]'); if (m) m.content = t === "dark" ? "#464B52" : "#E4E7EA";
  }
  function init() {
    var tc = d.querySelector('meta[name="theme-color"]'); if (tc) tc.content = de.classList.contains("dark") ? "#464B52" : "#E4E7EA";
    var links = d.querySelector("nav .nav-links");
    if (links && !d.querySelector(".hs-theme")) {
      var b = d.createElement("button");
      b.type = "button"; b.className = "hs-theme"; b.setAttribute("aria-label", "Dark theme");
      b.setAttribute("aria-pressed", de.classList.contains("dark") ? "true" : "false");
      b.innerHTML = '<svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>' +
        '<svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
      b.addEventListener("click", function () { setTheme(de.classList.contains("dark") ? "light" : "dark"); });
      links.appendChild(b);
    }
    var brand = d.querySelector("nav .brand");
    var name = NAMES[path] || (/^\/articles\/./.test(path) ? "Articles" : "");
    if (brand && name && !brand.querySelector(".crumb")) { var s = d.createElement("span"); s.className = "crumb"; s.textContent = name; brand.appendChild(s); }
  }
  d.addEventListener("click", function (e) { [].forEach.call(d.querySelectorAll(".nav-menu[open]"), function (m) { if (!m.contains(e.target)) m.open = false; }); });
  d.addEventListener("keydown", function (e) { if (e.key === "Escape") [].forEach.call(d.querySelectorAll(".nav-menu[open]"), function (m) { m.open = false; var s = m.querySelector("summary"); if (s) s.focus(); }); });
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", init); else init();
})();
