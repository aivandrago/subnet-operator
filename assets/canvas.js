/* Hypersurgery · Spatial Canvas: the small shared script of every page.
   - light/dark switch in the header (remembered in localStorage "hs-theme"; the first paint is set by a line in <head>)
   - Ctrl/Cmd-K (or "/") jump palette: products, pages, articles and the frames of the current page
   - frame labels above sections and a floating frame bar at the bottom (wide screens only)
   - a breadcrumb next to the brand
   The pages work without it; it only adds navigation. */
(function () {
  "use strict";
  var d = document, de = d.documentElement;
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || d).querySelectorAll(s)); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var path = location.pathname.replace(/index\.html$/, "");

  var PRODUCTS = [
    ["DOP Operator", "/devops-operator/", "An AI DevOps engineer for your ticket queue", "var(--a1)"],
    ["Hyperhands", "https://hyperhands.dev", "Solved DevOps problems, as a service", "var(--a6)"],
    ["SKT Operator", "/skt-operator/", "System Kernel Tuning for nodes and GPUs", "var(--a3)"],
    ["Subnet Operator", "/subnet-operator/", "Cloud network inventory", "var(--a2)"],
    ["Alert Operator", "/alert-operator/", "Prometheus alert rule inventory", "var(--a5)"],
    ["Team Network", "/team-network/", "Team subnets, nodes and VPN access", "var(--a4)"],
    ["Ward Operator", "/ward-operator/", "Kubernetes security, ranked by reachability", "var(--a8)"],
    ["FinOps Operator", "/finops-operator/", "Cost per team and savings you can approve", "var(--a7)"]
  ];
  var PAGES = [
    ["Home", "/", "The whole canvas"],
    ["Articles", "/articles/", "Everything we wrote"],
    ["Install Subnet Operator", "/docs/", "Install guide"],
    ["Install DOP Operator", "/devops-operator/install/", "Install guide"],
    ["SKT Operator for GPUs", "/skt-operator/gpu/", "Experimental"],
    ["Subnet Operator article", "/article/", "The long read"],
    ["Charts", "https://charts.hypersurgery.dev", "Helm repository"],
    ["Contact", "mailto:hello@hypersurgery.dev", "hello@hypersurgery.dev"]
  ];
  var ARTICLES = [
    ["Service-as-a-Software: why Hyperhands sells solved DevOps problems", "/articles/hyperhands-service-as-a-software/"],
    ["Tiers instead of trust: how DOP decides what an AI agent may run", "/articles/dop-tiers-instead-of-trust/"],
    ["From ticket to change: one incident through DOP", "/articles/dop-from-ticket-to-change/"],
    ["Knowledge an agent can use: the knowledge tree, starter facts and AI suggestions", "/articles/dop-knowledge-an-agent-can-use/"],
    ["Kernel tuning with proof: canary, control and a rollback on new symptoms", "/articles/skt-kernel-tuning-with-proof/"],
    ["Tuning GPUs without breaking them: power limits, clock locks and a health gate", "/articles/skt-gpu-tuning-without-breaking-gpus/"]
  ];

  /* ---------- theme ---------- */
  function setTheme(t) {
    de.classList.toggle("dark", t === "dark");
    try { localStorage.setItem("hs-theme", t); } catch (e) {}
    $$(".hs-theme").forEach(function (b) { b.setAttribute("aria-pressed", t === "dark" ? "true" : "false"); });
    var m = $('meta[name="theme-color"]'); if (m) m.content = t === "dark" ? "#121417" : "#F3EFE7";
  }
  var ICON_THEME = '<svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>' +
    '<svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var ICON_JUMP = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>';
  var mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

  function tools() {
    var links = $("nav .nav-links");
    if (!links || $(".hs-tools")) return;
    var w = d.createElement("span"); w.className = "hs-tools";
    w.innerHTML = '<button type="button" class="hs-jump" title="Jump to a page">' + ICON_JUMP + "<span>Jump to…</span><kbd>" + (mac ? "⌘" : "Ctrl ") + "K</kbd></button>" +
      '<button type="button" class="hs-theme" aria-label="Dark theme" aria-pressed="' + (de.classList.contains("dark") ? "true" : "false") + '">' + ICON_THEME + "</button>";
    links.appendChild(w);
  }
  d.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest(".hs-theme, .hs-jump");
    if (!t) return;
    if (t.classList.contains("hs-theme")) setTheme(de.classList.contains("dark") ? "light" : "dark");
    else openPal();
  });

  /* ---------- breadcrumb ---------- */
  function crumb() {
    var b = $("nav .brand");
    if (!b || $(".crumb", b) || path === "/") return;
    var name = "";
    PRODUCTS.concat(PAGES).forEach(function (p) { if (p[1] === path) name = p[0]; });
    if (!name && /^\/articles\/./.test(path)) name = "Articles";
    if (!name && /^\/devops-operator\/install\//.test(path)) name = "DOP Operator · Install";
    if (!name) return;
    var s = d.createElement("span"); s.className = "crumb"; s.textContent = name; b.appendChild(s);
  }

  /* ---------- frames: labels + bottom bar ---------- */
  var frames = [];
  function frameName(sec) {
    var h = $("h1, h2", sec);
    var t = h ? h.textContent.replace(/\s+/g, " ").trim() : (sec.getAttribute("aria-label") || sec.id || "");
    return t.length > 46 ? t.slice(0, 44).replace(/\s+\S*$/, "") + "…" : t;
  }
  function framesInit() {
    if (path === "/") return;
    var list = $$("header.hero, main > section, body > section, header.art-head, article.body, header.idx-head").filter(function (s) { return s.offsetHeight > 60; });
    var n = 0;
    list.forEach(function (sec) {
      var box = $(":scope > .wrap, :scope > .col", sec);
      n++;
      var name = sec.classList.contains("intro-more") ? "Overview" : sec.tagName === "ARTICLE" ? "Article" : frameName(sec);
      frames.push({ el: sec, name: name, n: n });
      if (box && innerWidth >= 1000 && !sec.classList.contains("art-head") && !sec.classList.contains("idx-head") || (box && sec.tagName === "ARTICLE" && innerWidth >= 900)) {
        box.classList.add("hs-framed");
        var l = d.createElement("div"); l.className = "flabel"; l.setAttribute("aria-hidden", "true");
        l.innerHTML = "<i>#</i>Frame " + n + " — " + esc(name);
        box.insertBefore(l, box.firstChild);
      }
    });
    if (frames.length < 3) return;
    var bar = d.createElement("div"); bar.className = "hs-bar";
    bar.innerHTML = '<div class="hs-isl" role="navigation" aria-label="Frames on this page">' +
      '<button type="button" data-k="-1" aria-label="Previous frame">↑</button><span class="hs-z" aria-hidden="true">1/' + frames.length + "</span>" +
      '<button type="button" data-k="1" aria-label="Next frame">↓</button><span class="sep"></span><span class="hs-cur" aria-live="off"></span></div>' +
      '<div class="hs-isl"><button type="button" class="hs-jump-b">' + (mac ? "⌘" : "Ctrl ") + "K · Jump</button></div>";
    d.body.appendChild(bar);
    var cur = $(".hs-cur", bar), z = $(".hs-z", bar), idx = 0;
    bar.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.classList.contains("hs-jump-b")) return openPal();
      var i = Math.max(0, Math.min(frames.length - 1, idx + (+b.dataset.k)));
      frames[i].el.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "start" });
    });
    var tick = false;
    function upd() {
      tick = false;
      var best = 0, mid = innerHeight * 0.35;
      frames.forEach(function (f, i) { if (f.el.getBoundingClientRect().top <= mid) best = i; });
      idx = best; cur.textContent = frames[best].name; z.textContent = (best + 1) + "/" + frames.length;
    }
    addEventListener("scroll", function () { if (!tick) { tick = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  }

  /* ---------- palette ---------- */
  var pal, inp, ul, items = [], sel = 0, lastFocus;
  function allItems() {
    var out = [];
    frames.forEach(function (f) { if (f.el.id) out.push({ t: f.name, u: "#" + f.el.id, k: "This page" }); });
    PRODUCTS.forEach(function (p) { out.push({ t: p[0], u: p[1], k: "Product", s: p[2], c: p[3] }); });
    PAGES.forEach(function (p) { out.push({ t: p[0], u: p[1], k: "Page", s: p[2] }); });
    ARTICLES.forEach(function (p) { out.push({ t: p[0], u: p[1], k: "Article" }); });
    if (window.HS_EXTRA) out = window.HS_EXTRA.concat(out);
    return out;
  }
  function build() {
    pal = d.createElement("div"); pal.className = "hs-pal"; pal.setAttribute("role", "dialog"); pal.setAttribute("aria-modal", "true"); pal.setAttribute("aria-label", "Jump to");
    pal.innerHTML = '<div class="box"><input type="text" role="combobox" aria-expanded="true" aria-controls="hs-pal-list" aria-autocomplete="list" placeholder="Jump to a product, page or article…" autocomplete="off" spellcheck="false">' +
      '<ul id="hs-pal-list" role="listbox"></ul><div class="hint">↑ ↓ to move · Enter to open · Esc to close</div></div>';
    d.body.appendChild(pal);
    inp = $("input", pal); ul = $("ul", pal);
    pal.addEventListener("click", function (e) { if (e.target === pal) closePal(); });
    inp.addEventListener("input", function () { sel = 0; render(); });
    inp.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); render(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); sel = Math.max(0, sel - 1); render(); }
      else if (e.key === "Enter") { e.preventDefault(); if (items[sel]) go(items[sel]); }
      else if (e.key === "Escape") { e.preventDefault(); closePal(); }
      else if (e.key === "Tab") { e.preventDefault(); }
    });
    ul.addEventListener("click", function (e) { var a = e.target.closest("a"); if (!a) return; e.preventDefault(); go(items[+a.dataset.i]); });
  }
  function render() {
    var q = inp.value.trim().toLowerCase(), all = allItems();
    items = !q ? all : all.filter(function (x) { return (x.t + " " + (x.s || "") + " " + x.k).toLowerCase().indexOf(q) >= 0 || q.split(/\s+/).every(function (w) { return (x.t + " " + (x.s || "")).toLowerCase().indexOf(w) >= 0; }); });
    ul.innerHTML = items.length ? items.slice(0, 40).map(function (x, i) {
      return '<li role="presentation"><a role="option" id="hs-o' + i + '" data-i="' + i + '" href="' + esc(x.u) + '" aria-selected="' + (i === sel) + '"' + (x.c ? ' style="--c:' + x.c + '"' : "") + "><i></i><span>" + esc(x.t) + "</span><small>" + esc(x.k) + "</small></a></li>";
    }).join("") : '<li class="empty">Nothing found. Try “DOP”, “alerts” or “kernel”.</li>';
    inp.setAttribute("aria-activedescendant", items.length ? "hs-o" + sel : "");
    var a = $("#hs-o" + sel, ul); if (a && a.scrollIntoView) a.scrollIntoView({ block: "nearest" });
  }
  function go(x) {
    closePal();
    if (x.fn) return x.fn();
    if (x.u.charAt(0) === "#") { var t = d.getElementById(x.u.slice(1)); if (t) { t.scrollIntoView({ behavior: RM ? "auto" : "smooth" }); history.replaceState(null, "", x.u); return; } }
    location.href = x.u;
  }
  function openPal() {
    if (!pal) build();
    lastFocus = d.activeElement; pal.classList.add("open"); inp.value = ""; sel = 0; render(); inp.focus();
  }
  function closePal() { if (!pal) return; pal.classList.remove("open"); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  window.HSPalette = { open: openPal, close: closePal };
  d.addEventListener("keydown", function (e) {
    var k = e.key && e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && k === "k") { e.preventDefault(); if (pal && pal.classList.contains("open")) closePal(); else openPal(); return; }
    var tag = (e.target.tagName || "").toLowerCase();
    if (k === "/" && !e.metaKey && !e.ctrlKey && tag !== "input" && tag !== "textarea" && !e.target.isContentEditable) { e.preventDefault(); openPal(); }
  });

  /* ---------- menu: close on outside click / Escape (pages without their own handler) ---------- */
  d.addEventListener("click", function (e) { $$(".nav-menu[open]").forEach(function (m) { if (!m.contains(e.target)) m.open = false; }); });

  function init() { tools(); crumb(); framesInit(); }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", init); else init();
})();
