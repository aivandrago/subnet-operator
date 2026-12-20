/* Hypersurgery · the small interactive examples ("control panels") of hypersurgery.dev.
   Every panel is a <div class="hp" data-demo="NAME"> that this file fills; all numbers are example data and
   every panel says so. Plain script, no libraries. Motion: bars grow once when a panel comes into view, hover lifts
   a segment, the tooltip fades; prefers-reduced-motion turns all of it off (see .hp-* in canvas.css). */
(function () {
  "use strict";
  var d = document;
  var RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var $ = function (root, s) { return root.querySelector(s); };
  var $$ = function (root, s) { return [].slice.call(root.querySelectorAll(s)); };
  var pct = function (v, lo, hi) { return ((v - lo) / (hi - lo) * 100).toFixed(2) + "%"; };
  var later = function (fn, ms) { return setTimeout(fn, RM ? 0 : ms); };
  var bar = function (title, sub) {
    return '<div class="hp-bar"><b>' + title + '</b>' + (sub ? '<span class="hp-sub">' + sub + '</span>' : '') +
      '<span class="sp"></span><span class="hp-ex">example data</span></div>';
  };

  /* ---- one tooltip per panel: anything with data-tip shows it on hover or focus ---- */
  function tooltips(p) {
    var t = d.createElement("div"); t.className = "hp-tip"; t.setAttribute("aria-hidden", "true"); p.appendChild(t);
    function show(el) {
      if (!t.isConnected) p.appendChild(t);
      t.innerHTML = el.getAttribute("data-tip"); t.classList.add("on");
      var pr = p.getBoundingClientRect(), r = el.getBoundingClientRect();
      var w = t.offsetWidth, h = t.offsetHeight;
      var x = Math.max(6, Math.min(pr.width - w - 6, r.left - pr.left + r.width / 2 - w / 2));
      var y = r.top - pr.top - h - 8; if (y < 4) y = r.bottom - pr.top + 8;
      t.style.left = x + "px"; t.style.top = y + "px";
    }
    function hide() { t.classList.remove("on"); }
    p.addEventListener("pointerover", function (e) { var el = e.target.closest && e.target.closest("[data-tip]"); if (el && p.contains(el)) show(el); else hide(); });
    p.addEventListener("pointerleave", hide);
    p.addEventListener("focusin", function (e) { var el = e.target.closest("[data-tip]"); if (el) show(el); });
    p.addEventListener("focusout", hide);
  }

  /* ---- a sparkline as bars or a line; each point has a hover target ---- */
  function spark(vals, o) {
    o = o || {};
    var W = o.w || 120, H = o.h || 30, n = vals.length, mx = Math.max.apply(null, vals.concat(o.max || 0)), mn = o.min != null ? o.min : 0;
    var step = W / n, s = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(o.label || "trend, example data") + '">';
    if (o.bars) {
      vals.forEach(function (v, i) {
        var bh = Math.max(1.5, (v - mn) / ((mx - mn) || 1) * (H - 2));
        s += '<rect class="hp-grow-y" x="' + (i * step + 1).toFixed(1) + '" y="' + (H - bh).toFixed(1) + '" width="' + Math.max(1, step - 2).toFixed(1) +
          '" height="' + bh.toFixed(1) + '" rx="1.5" fill="' + (o.color && o.color(i, v) || "var(--bar-1)") + '"' +
          (RM ? "" : ' style="transition-delay:' + (i * 18) + 'ms"') + (o.tip ? ' data-tip="' + esc(o.tip(i, v)) + '"' : "") + "/>";
      });
    } else {
      var pts = vals.map(function (v, i) { return [(i / (n - 1)) * W, H - 2 - (v - mn) / ((mx - mn) || 1) * (H - 4)]; });
      var line = pts.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" ");
      s += '<polygon points="0,' + H + " " + line + " " + W + "," + H + '" fill="var(--bar-1)" opacity=".12"/>';
      s += '<polyline class="hp-draw" style="--len:' + Math.round(W * 1.6) + '" pathLength="' + Math.round(W * 1.6) + '" points="' + line + '" fill="none" stroke="var(--bar-1)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>';
      if (o.tip) vals.forEach(function (v, i) { s += '<rect x="' + Math.max(0, pts[i][0] - step / 2).toFixed(1) + '" y="0" width="' + step.toFixed(1) + '" height="' + H + '" fill="transparent" data-tip="' + esc(o.tip(i, v)) + '"/>'; });
    }
    return s + "</svg>";
  }
  var seeded = function (seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; };

  var DEMOS = {};

  /* ================= Home: the control panel ================= */
  DEMOS.home = function (p) {
    var SRC = [["Kubernetes prod-eu", "ok"], ["Kubernetes prod-us", "ok"], ["GitHub", "ok"], ["Terraform state", "ok"], ["Slack", "ok"], ["Alertmanager", "ok"], ["Linear", "ok"],
      ["Prometheus", "warn", "degraded: 2 of 3 replicas answer, queries slower"], ["Jira", "bad", "auth failed at 13:52: the token expired; reads paused"]];
    var JOBS = [["PLAT-21 · red CI on api", 70, "step 3 of 4: fix PR opened, CI running"], ["PLAT-19 · access for a contractor", 40, "step 2 of 5: waiting for the team lead's yes"],
      ["PLAT-23 · disk 81% on worker-3", 85, "step 4 of 5: old images pruned, checking"], ["PLAT-24 · slow query on orders", 20, "step 1 of 4: reading the plan"]];
    var H24 = [0, 0, 1, 0, 0, 0, 1, 1, 2, 1, 0, 2, 1, 3, 1, 0, 1, 2, 0, 1, 0, 0, 0, 0];
    var NEED = [{ t: "Roll back billing v4.13.0 → v4.12.3", e: "prod-eu", why: "Error rate 4.8% since the deploy at 14:02; v4.12.3 ran clean for 9 days.", cmd: "kubectl -n billing rollout undo deploy/billing --to-revision=41", after: "error rate 0.3% after 2 min" },
      { t: "Scale api 6 → 9 replicas", e: "prod-us", why: "p95 latency 640 ms against an SLO of 400 ms; the nodes have room for 3 more.", cmd: "kubectl -n api scale deploy/api --replicas=9", after: "p95 410 ms after 4 min" },
      { t: "Renew TLS certificate shop.example", e: "edge", why: "Expires in 2 days; automatic renewal failed on a stale DNS record.", cmd: "cert renew shop.example --dns-01", after: "new certificate served, valid 90 days" }];
    var st, sel, busy, audit, flip = [false, false, false, false];
    function reset() { st = NEED.map(function () { return "needs"; }); sel = 0; busy = false; audit = 4180; flip = [false, false, false, false]; render(); }
    function applied() { return H24.reduce(function (a, b) { return a + b; }, 0) + st.filter(function (s) { return s === "ok"; }).length; }
    function render() {
      var open = st.filter(function (s) { return s === "needs"; }).length, ok = SRC.filter(function (s) { return s[1] === "ok"; }).length;
      var h = H24.slice(); h[23] += st.filter(function (s) { return s === "ok"; }).length;
      p.innerHTML = bar("Control panel", "one DOP Operator, an afternoon") +
        '<div class="hp-body"><div class="hk-tiles">' + tiles(open, ok, h) + "</div>" +
        '<div><div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 12px;margin-bottom:6px"><span class="hp-l">Pollers · today</span><span class="hp-sub"><b style="color:var(--text-c)">1,240</b> checks by code, $0.00 · <b style="color:var(--text-c)">3</b> woke a model, $0.42</span></div>' + pollStrip(1240, 3, "0.42") + "</div>" +
        '<div><div class="hp-l" style="margin-bottom:6px">Needs you</div><ul class="hp-rows">' +
        NEED.map(function (n, i) {
          var s = st[i], tag = s === "needs" ? '<span class="hp-tier W1">W1</span>' : s === "ok" ? '<span class="hp-st ok">applied</span>' : '<span class="hp-st bad">rejected</span>';
          return '<li><button type="button" class="hp-row" style="grid-template-columns:minmax(0,1fr) auto" data-sel="' + i + '" aria-expanded="' + (i === sel) + '"><span class="n">' + esc(n.t) + ' <span class="hp-sub">· ' + n.e + "</span></span>" + tag + "</button></li>";
        }).join("") + "</ul></div>" + detail() + "</div>" +
        '<div class="hp-foot"><span>Agents can’t press Approve. Only a person can.</span><span class="sp"></span><button type="button" class="hp-btn sm" data-reset>Reset</button><a href="/devops-operator/">Try the full Inbox →</a></div>';
      bind();
    }
    /* Big-number tiles, like the Dusk overview: front = the number, one line of context, a status mark and words, a sparkline;
       back = the details. The "Details" button turns a tile over (Enter or Space); the hidden face is inert. */
    function tile(k, lab, v, ctx, stc, stt, sp, backTitle, back) {
      var on = flip[k];
      return '<div class="hk-tile' + (on ? " on" : "") + '" data-k="' + k + '"><div class="hk-in">' +
        '<div class="hk-face hk-front"' + (on ? " inert" : "") + '><span class="hk-lab">' + lab + '</span><span class="hk-v">' + v + '</span><span class="hk-c">' + ctx + "</span>" +
        '<span class="hp-st ' + stc + '">' + stt + "</span>" + sp +
        '<button type="button" class="hk-turn" data-turn="' + k + '" aria-expanded="false" aria-label="' + esc(lab) + ': show details">Details <span aria-hidden="true">↻</span></button></div>' +
        '<div class="hk-face hk-back"' + (on ? "" : " inert") + ' role="group" aria-label="' + esc(lab) + ', details"><span class="hk-lab">' + backTitle + "</span>" + back +
        '<button type="button" class="hk-turn" data-turn="' + k + '" aria-expanded="true" aria-label="' + esc(lab) + ': back to the number">Back <span aria-hidden="true">↺</span></button></div>' +
        "</div></div>";
    }
    function tiles(open, ok, h) {
      var WAIT = [0, 1, 1, 0, 1, 2, 1, 2, 3, 2, 3, open];
      var stName = function (s) { return s === "needs" ? '<span class="hp-st warn">waits</span>' : s === "ok" ? '<span class="hp-st ok">applied</span>' : '<span class="hp-st bad">rejected</span>'; };
      var srcBar = '<svg class="hk-spark" viewBox="0 0 120 30" preserveAspectRatio="none" role="img" aria-label="Sources: ' + ok + " ok, 1 degraded, 1 error, example data" + '">' +
        SRC.map(function (s, i) { var w = 120 / SRC.length; return '<rect class="hp-grow-y" x="' + (i * w + 1).toFixed(1) + '" y="' + (s[1] === "ok" ? 6 : s[1] === "warn" ? 14 : 20) + '" width="' + (w - 2).toFixed(1) + '" height="' + (s[1] === "ok" ? 24 : s[1] === "warn" ? 16 : 10) + '" rx="2" fill="var(--bar-' + s[1] + ')"/>'; }).join("") + "</svg>";
      var jobBar = '<svg class="hk-spark" viewBox="0 0 120 30" preserveAspectRatio="none" role="img" aria-label="Progress of the 4 jobs, example data">' +
        JOBS.map(function (j, i) { return '<rect x="0" y="' + (i * 7.5 + 1) + '" width="120" height="5" rx="2.5" fill="var(--track)"/><rect class="hp-grow" x="0" y="' + (i * 7.5 + 1) + '" width="' + (j[1] * 1.2) + '" height="5" rx="2.5" fill="var(--bar-1)"/>'; }).join("") + "</svg>";
      return tile(0, "Needs you", open, open ? "production steps wait for a person" : "nothing waits for you", open ? "warn" : "ok", open ? "W1 · to decide" : "all decided",
          spark(WAIT, { w: 120, h: 30, min: 0, max: 3, label: "Steps waiting for a person over the afternoon, example data" }),
          "Waiting for a person", "<ul>" + NEED.map(function (n, i) { return "<li><span>" + esc(n.t) + "</span>" + stName(st[i]) + "</li>"; }).join("") + "</ul>") +
        tile(1, "Sources", ok + "<small>of " + SRC.length + " ok</small>", "connected and reading", "bad", "Jira error · Prometheus slow", srcBar,
          "Sources, read by pollers", "<ul>" + SRC.filter(function (s) { return s[1] !== "ok"; }).map(function (s) { return "<li><span>" + esc(s[0]) + '</span><span class="hp-st ' + s[1] + '">' + (s[1] === "warn" ? "degraded" : "error") + "</span></li>"; }).join("") +
          '<li><span>' + ok + ' others</span><span class="hp-st ok">ok · 1 min</span></li></ul><span class="hk-c">' + esc(SRC[8][2]) + "</span>") +
        tile(2, "Jobs running", JOBS.length, "one agent per ticket", "info", "1 waits on you", jobBar,
          "One agent per ticket", "<ul>" + JOBS.map(function (j) { return "<li><span>" + esc(j[0]) + "</span><span>" + j[1] + "%</span></li>"; }).join("") + "</ul>") +
        tile(3, "Applied · 24 h", applied(), "0 rolled back · every one approved", "ok", "all verified",
          spark(h, { bars: true, w: 120, h: 30, max: 3, label: "Changes applied per hour, last 24 hours, example data" }),
          "The last 24 hours", "<ul><li><span>Approved by a person</span><span>" + applied() + " of " + applied() + "</span></li><li><span>Busiest hour</span><span>13:00 · 3</span></li><li><span>Rolled back</span><span>0</span></li><li><span>Verified after apply</span><span>all</span></li></ul>");
    }
    function detail() {
      var n = NEED[sel], s = st[sel];
      if (!n) return "";
      var out = '<div class="hp-more" id="hk-det"><p style="margin:0 0 8px">' + esc(n.why) + '</p><p style="margin:0 0 10px"><span class="hp-tier W1">W1</span> <code>' + esc(n.cmd) + "</code></p>";
      if (s === "needs") out += '<div class="hp-acts"><button type="button" class="hp-btn ok" data-ok' + (busy ? " disabled" : "") + '>Approve</button><button type="button" class="hp-btn no" data-no' + (busy ? " disabled" : "") + ">Reject</button></div>";
      out += '<ol class="hp-log" id="hk-log" style="margin-top:8px"></ol></div>';
      return out;
    }
    function log(t, c) { var l = $(p, "#hk-log"); if (!l) return; var li = d.createElement("li"); if (c) li.className = c; li.innerHTML = '<span class="tm">14:' + (11 + l.children.length) + "</span><span>" + t + "</span>"; l.appendChild(li); }
    function bind() {
      $$(p, "[data-turn]").forEach(function (b) {
        b.addEventListener("click", function () {
          var k = +b.dataset.turn, t = $(p, '.hk-tile[data-k="' + k + '"]'); flip[k] = !flip[k];
          t.classList.toggle("on", flip[k]);
          var f = $(t, ".hk-front"), bk = $(t, ".hk-back");
          if (flip[k]) { f.setAttribute("inert", ""); bk.removeAttribute("inert"); } else { bk.setAttribute("inert", ""); f.removeAttribute("inert"); }
          var to = $(flip[k] ? bk : f, "[data-turn]"); if (to) to.focus({ preventScroll: true });
        });
      });
      $$(p, "[data-sel]").forEach(function (b) { b.addEventListener("click", function () { if (busy) return; sel = +b.dataset.sel; render(); var f = $(p, '[data-sel="' + sel + '"]'); if (f) f.focus(); }); });
      var ok = $(p, "[data-ok]"), no = $(p, "[data-no]"), rs = $(p, "[data-reset]");
      if (ok) ok.addEventListener("click", function () {
        var i = sel, n = NEED[i]; busy = true; ok.disabled = no.disabled = true;
        var steps = ["Approved by you. Core checks: W1, a person, not an agent.", "core runs <code>" + esc(n.cmd) + "</code> · exit 0", "verify: " + esc(n.after), "audit #" + (++audit) + " written, chained to the last row"];
        (function next(k) { if (k < steps.length) { log(steps[k], k === 3 ? "audit" : ""); later(function () { next(k + 1); }, 480); } else { st[i] = "ok"; busy = false; var keep = $(p, "#hk-log").innerHTML; render(); $(p, "#hk-log").innerHTML = keep; } })(0);
      });
      if (no) no.addEventListener("click", function () { st[sel] = "no"; render(); log("Rejected by you. Nothing ran; the agent re-plans with your reason.", "bad"); });
      if (rs) rs.addEventListener("click", reset);
    }
    reset();
  };

  /* ================= DOP Operator: the Inbox ================= */
  DEMOS.dop = function (p) {
    var DATA = [
      { id: "rb", t: "Roll back billing v4.13.0 → v4.12.3", env: "prod-eu", agent: "triage", ticket: "PLAT-7", asked: "3 min ago",
        why: "Error rate 4.8% since the deploy at 14:02. Two config keys changed in v4.13.0; v4.12.3 ran clean for 9 days.",
        sp: [0.3, 0.4, 0.3, 0.35, 0.3, 0.4, 0.3, 0.3, 3.9, 4.6, 4.8, 4.5, 4.9, 4.8], spl: ["13:30", "5xx %", "14:09"],
        steps: [["R", "Read 5xx rate and the deploy diff", "triage"], ["W0", "Open incident note on PLAT-7 (draft)", "triage"], ["W1", "<code>kubectl -n billing rollout undo deploy/billing --to-revision=41</code>", "core"]],
        apply: ["core: credential minted for step 3 · <code>billing-deployer</code> · expires in 10 min", "core: <code>rollout undo</code> · exit 0 · 21 s", "verify: rollout status ok · error rate 0.3% after 2 min", "core: credential revoked"],
        draft: "Rolled billing back to v4.12.3 at 14:11. Errors are back to 0.3%. The two changed config keys are in the incident note; a fix PR comes next.",
        looked: ["5xx rate for billing, last 60 min", "the diff between v4.13.0 and v4.12.3: 2 config keys", "deploy history of billing in prod-eu", "runbook “billing rollback” from the knowledge tree"] },
      { id: "sc", t: "Scale api 6 → 9 replicas", env: "prod-us", agent: "capacity", ticket: "PLAT-12", asked: "11 min ago",
        why: "p95 latency 640 ms against an SLO of 400 ms. CPU per pod at 88%; the nodes have room for 3 more.",
        sp: [310, 330, 320, 350, 380, 420, 470, 520, 560, 600, 620, 640, 630, 640], spl: ["13:30", "p95 ms", "14:09"],
        steps: [["R", "Read p95 latency, CPU per pod, node headroom", "capacity"], ["W0", "Prepare HPA min change as a PR", "capacity"], ["W1", "<code>kubectl -n api scale deploy/api --replicas=9</code>", "core"]],
        apply: ["core: credential minted for step 3 · <code>api-scaler</code> · expires in 10 min", "core: <code>scale</code> · exit 0 · 3 s", "verify: 9/9 ready · p95 410 ms after 4 min", "core: credential revoked"],
        draft: "Scaled api in prod-us from 6 to 9 replicas. p95 went from 640 ms to 410 ms. The PR that raises the HPA minimum waits for review.",
        looked: ["p95 latency and CPU per pod for api, last 60 min", "node allocatable in prod-us: room for 3 pods", "HPA settings of api", "the last 3 scaling tickets for api"] },
      { id: "tls", t: "Renew TLS certificate shop.example", env: "edge", agent: "certs", ticket: "PLAT-15", asked: "1 h ago",
        why: "The certificate expires in 2 days. Automatic renewal failed: the DNS challenge record was left from last time.",
        sp: [30, 28, 26, 24, 22, 20, 18, 16, 14, 12, 10, 8, 4, 2], spl: ["30 d", "days left", "now"],
        steps: [["R", "Read the certificate and the failed renewal log", "certs"], ["W0", "Remove the stale challenge record in staging DNS", "certs"], ["W1", "<code>cert renew shop.example --dns-01</code> and reload edge", "core"]],
        apply: ["core: credential minted for step 3 · <code>dns-acme-edge</code> · expires in 10 min", "core: <code>cert renew</code> · exit 0 · 48 s", "verify: new certificate served, valid for 90 days", "core: credential revoked"],
        draft: "Renewed the certificate for shop.example; it is valid for 90 days. Renewal failed because of an old DNS record, which is now removed.",
        looked: ["the served certificate of shop.example", "the failed renewal log from yesterday", "DNS records under _acme-challenge", "edge reload history"] }];
    var S, sel, busy, auditN, prev;
    function hash(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } var o = ""; for (var k = 0; k < 2; k++) { h = Math.imul(h ^ (h >>> 13), 2246822519) >>> 0; o += ("00000000" + h.toString(16)).slice(-8); } return o; }
    function fresh() { S = DATA.map(function (x) { return { st: "needs", log: [], draft: null, chat: [], rej: false }; }); sel = 0; busy = false; auditN = 4180; prev = "31b07c2e"; }
    function audit(what) { auditN++; var h = hash(prev + what + auditN); var r = "audit #" + auditN + " · " + what + " · <code>sha256 " + h.slice(0, 8) + "…</code> ← prev <code>" + prev.slice(0, 8) + "…</code>"; prev = h; return r; }
    function render() {
      var need = S.filter(function (s) { return s.st === "needs"; }).length;
      p.innerHTML = bar("dop · Inbox", "profile prod") +
        '<div class="hp-body" style="gap:12px"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span class="hp-l">Needs you</span><span class="hp-st ' + (need ? "warn" : "ok") + '">' + need + " of 3 waiting</span></div>" +
        '<ul class="hp-rows" aria-label="Approvals">' + DATA.map(function (x, i) {
          var s = S[i], tag = s.st === "needs" ? '<span class="hp-tier W1">W1</span>' : s.st === "ok" ? '<span class="hp-st ok">applied</span>' : '<span class="hp-st bad">rejected</span>';
          return '<li><button type="button" class="hp-row" style="grid-template-columns:minmax(0,1fr) auto" data-i="' + i + '" aria-expanded="' + (i === sel) + '"><span class="n">' + esc(x.t) + ' <span class="hp-sub">· ' + x.env + " · " + x.asked + "</span></span>" + tag + "</button></li>";
        }).join("") + "</ul>" + detail() + "</div>" +
        '<div class="hp-foot"><span>Sources 9 · Prometheus degraded · Jira auth failed</span><span class="sp"></span><button type="button" class="hp-btn sm" data-reset>Reset demo</button></div>';
      bind();
    }
    function detail() {
      var x = DATA[sel], s = S[sel];
      var v = x.sp, mx = Math.max.apply(null, v), mn = Math.min.apply(null, v);
      var out = '<div class="hp-more" style="display:grid;gap:12px;background:var(--plate-2)">' +
        '<div><span class="hp-tier W1">W1 · ' + (s.st === "ok" ? "approved by you" : s.st === "no" ? "rejected by you" : "needs a person") + '</span><h3 style="margin:8px 0 2px;font-size:18px">' + esc(x.t) + '</h3><div class="hp-sub">' + x.ticket + " · " + x.env + " · agent " + x.agent + "</div></div>" +
        '<div style="display:grid;grid-template-columns:minmax(0,1fr) 150px;gap:12px;align-items:center"><p style="color:var(--text-c)">' + esc(x.why) + "</p><div>" +
        spark(v, { w: 150, h: 40, min: mn, max: mx, label: x.spl[1] + " from " + x.spl[0] + " to " + x.spl[2] + ", example data", tip: function (i, val) { return x.spl[1] + ": <b>" + val + "</b>"; } }) +
        '<div class="hp-l" style="display:flex;justify-content:space-between"><span>' + x.spl[0] + "</span><span>" + x.spl[1] + "</span><span>" + x.spl[2] + "</span></div></div></div>" +
        '<ol class="hp-rows" aria-label="The exact plan" style="gap:2px">' + x.steps.map(function (st, i) {
          var done = i < 2 || s.st === "ok"; var who = i < 2 ? "by " + st[2] : s.st === "ok" ? "run by core" : s.st === "no" ? "not run" : "waits for you";
          return '<li class="hp-row hp-step" style="grid-template-columns:34px minmax(0,1fr) auto;background:var(--plate)"><span class="hp-tier ' + st[0] + '">' + st[0] + "</span><span>" + st[1] + '</span><span class="hp-sub">' + (done ? "✓ " : "") + who + "</span></li>";
        }).join("") + "</ol>";
      if (s.st === "needs") out += '<div class="hp-acts"><button type="button" class="hp-btn ok" data-ok' + (busy ? " disabled" : "") + '>Approve</button><button type="button" class="hp-btn no" data-no' + (busy ? " disabled" : "") + '>Reject</button><button type="button" class="hp-btn" data-ask' + (busy ? " disabled" : "") + '>Ask</button><span class="hp-sub" style="margin-left:auto">Agents can’t press this button.</span></div>';
      if (s.rej && s.st === "needs") out += '<div class="hp-acts" role="group" aria-label="Why reject? The agent gets this and re-plans"><span class="hp-l" style="width:100%">Why reject? The agent re-plans with it</span>' + ["Wrong version", "Not now, after 18:00", "Need more evidence"].map(function (r) { return '<button type="button" class="hp-btn sm" data-r="' + r + '">' + r + "</button>"; }).join("") + "</div>";
      if (s.log.length) out += '<ol class="hp-log" aria-label="What ran">' + s.log.map(function (l) { return '<li class="' + (l.c || "") + '"><span class="tm">' + l.tm + "</span><span>" + l.t + "</span></li>"; }).join("") + "</ol>";
      if (s.draft) out += '<div style="border:1px dashed var(--faint-c);border-radius:10px;padding:10px 12px;display:grid;gap:8px"><span class="hp-l">Draft reply to ' + x.ticket + " · " + (s.draft.sent ? "sent by you" : "waits for your Send") + "</span><p>" + esc(s.draft.t) + "</p>" + (s.draft.sent ? "" : '<div class="hp-acts"><button type="button" class="hp-btn sm ok" data-send>Send</button><button type="button" class="hp-btn sm" data-short>Shorter</button></div>') + "</div>";
      if (s.chat.length) out += '<div style="display:grid;gap:6px">' + s.chat.map(function (m) { return '<div style="padding:8px 12px;border-radius:10px;max-width:92%;' + (m.me ? "justify-self:end;background:var(--acc-t)" : "background:var(--plate)") + '">' + m.t + "</div>"; }).join("") + "</div>";
      return out + "</div>";
    }
    function now(k) { return "14:" + ("0" + (10 + k)).slice(-2); }
    function bind() {
      $$(p, "[data-i]").forEach(function (b) { b.addEventListener("click", function () { if (busy) return; sel = +b.dataset.i; render(); var f = $(p, '[data-i="' + sel + '"]'); if (f) f.focus(); }); });
      var on = function (q, fn) { var b = $(p, q); if (b) b.addEventListener("click", fn); };
      on("[data-ok]", function () {
        var s = S[sel], x = DATA[sel]; busy = true; render();
        var steps = [{ t: "Approved by you. Policy check: W1, the approver is a person, not the author, not an agent." }].concat(x.apply.map(function (t) { return { t: t }; }), [{ t: audit("approval + apply"), c: "audit" }]);
        (function next(k) { if (k < steps.length) { s.log.push({ tm: now(s.log.length), t: steps[k].t, c: steps[k].c }); render(); later(function () { next(k + 1); }, 480); } else { busy = false; s.st = "ok"; s.draft = { t: x.draft, sent: false }; render(); } })(0);
      });
      on("[data-no]", function () { S[sel].rej = !S[sel].rej; render(); var c = $(p, "[data-r]"); if (c) c.focus(); });
      $$(p, "[data-r]").forEach(function (b) { b.addEventListener("click", function () { var s = S[sel]; s.rej = false; s.st = "no"; s.log.push({ tm: now(s.log.length), t: "Rejected by you: “" + esc(b.dataset.r) + "”. Nothing ran; the agent re-plans with your reason.", c: "bad" }); s.log.push({ tm: now(s.log.length), t: audit("rejection"), c: "audit" }); render(); }); });
      on("[data-ask]", function () { var s = S[sel]; if (!s.chat.length) { s.chat.push({ me: true, t: "What did you look at?" }); s.chat.push({ t: "I looked at:<ul style=\"margin:4px 0 0;padding-left:18px\">" + DATA[sel].looked.map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + '</ul><span class="hp-sub">Read-only (R). I changed nothing; every read is in the audit.</span>' }); } render(); });
      on("[data-send]", function () { var s = S[sel]; s.draft.sent = true; s.log.push({ tm: now(s.log.length), t: audit("message sent by a person"), c: "audit" }); render(); });
      on("[data-short]", function () { var s = S[sel]; s.draft.t = s.draft.t.split(". ")[0] + ". Details are in the ticket."; render(); });
      on("[data-reset]", function () { fresh(); render(); });
    }
    p.addEventListener("keydown", function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey || /input|textarea/i.test(e.target.tagName)) return;
      var k = e.key.toLowerCase(), b = k === "a" ? "[data-ok]" : k === "r" ? "[data-no]" : k === "q" ? "[data-ask]" : null;
      if (b && $(p, b)) { e.preventDefault(); $(p, b).click(); }
    });
    fresh(); render();
  };

  /* ================= SKT: gain with its confidence interval ================= */
  function forest(p, cfg) {
    var LO = cfg.lo, HI = cfg.hi, ex = cfg.rows;
    var verdict = function (r) { return r.l > 0 ? ["ok", "better"] : r.h < 0 ? ["bad", "worse"] : ["mute", "no effect"]; };
    var ticks = cfg.ticks;
    p.innerHTML = bar(cfg.title, cfg.sub) + '<div class="hp-body">' +
      '<p class="hp-sub" style="color:var(--muted-c)">' + cfg.note + "</p>" +
      '<div class="hp-chart" role="group" aria-label="' + esc(cfg.aria) + '">' +
      '<div class="hp-fh"><span></span><div style="position:relative;height:16px">' +
      ticks.map(function (t) { return '<span class="hp-l" style="position:absolute;left:' + pct(t, LO, HI) + ';transform:translateX(-50%)">' + (t > 0 ? "+" : t < 0 ? "−" : "") + Math.abs(t) + "%</span>"; }).join("") + '</div><span class="hp-l">verdict</span></div>' +
      '<ul class="hp-rows">' + ex.map(function (r, i) {
        var v = verdict(r);
        var tip = "<b>" + esc(r.n) + "</b><br>" + esc(r.m) + " · gain " + (r.g > 0 ? "+" : "") + r.g + "% [" + r.l + ", " + r.h + "]<br>" + (v[1] === "better" ? "Better: the whole interval is above 0." : v[1] === "worse" ? "Worse: the whole interval is below 0." : "No effect: the interval crosses 0.");
        return '<li><button type="button" class="hp-row hp-fr" data-k="' + i + '" aria-expanded="false" data-tip="' + esc(tip) + '"><span class="n" style="font:600 13px/1.3 var(--mono)">' + esc(r.n) + "</span>" +
          '<span class="hp-fc" style="position:relative;height:22px;display:block"><span style="position:absolute;top:0;bottom:0;left:' + pct(0, LO, HI) + ';border-left:1.5px dashed var(--faint-c)"></span>' +
          '<span class="hp-b hp-grow ' + v[0] + '" style="position:absolute;top:6px;height:10px;border-radius:5px;left:' + pct(r.l, LO, HI) + ";width:calc(" + pct(r.h, LO, HI) + " - " + pct(r.l, LO, HI) + ');opacity:.55"></span>' +
          '<span style="position:absolute;top:3px;width:16px;height:16px;margin-left:-8px;border-radius:50%;left:' + pct(r.g, LO, HI) + ';background:var(--text-c);border:3px solid var(--plate)"></span></span>' +
          '<span class="hp-st ' + (v[0] === "mute" ? "" : v[0]) + '">' + v[1] + "</span></button></li>";
      }).join("") + '</ul></div><div class="hp-legend"><span><i class="ok"></i>better</span><span><i class="mute"></i>no effect</span><span><i class="bad"></i>worse</span><span>dot = measured gain · band = 95% interval · right of the dashed line is better</span></div>' +
      '<div class="hp-more" data-det>' + cfg.hint + "</div></div>";
    $$(p, "[data-k]").forEach(function (b) {
      b.addEventListener("click", function () {
        var r = ex[+b.dataset.k], v = verdict(r);
        $$(p, "[data-k]").forEach(function (x) { x.setAttribute("aria-expanded", x === b ? "true" : "false"); });
        $(p, "[data-det]").innerHTML = "<b>" + esc(r.n) + "</b> · " + esc(r.phase) + " · " + v[1] + "<br>" + r.what;
      });
    });
  }
  DEMOS.skt = function (p) {
    forest(p, { title: "SKT · tuning experiments", sub: "canary vs control", lo: -6, hi: 28, ticks: [0, 10, 20],
      note: "Each experiment changes kernel settings on a canary node and compares it with control nodes of the same pool.",
      aria: "Gain of five tuning experiments with a 95% interval, example data",
      hint: "Hover a row for its numbers; choose one to see what was changed.",
      rows: [
        { n: "ingress-conntrack-1", m: "p99 latency −21.4%", g: 21.4, l: 17.6, h: 25, phase: "done, rolled out to the pool", what: "<code>net.netfilter.nf_conntrack_max</code> 262144 → 1048576. Dropped connections went to zero." },
        { n: "api-listen-queue-1", m: "p99 latency −14.4%", g: 14.4, l: 9.8, h: 18.9, phase: "canary, still evaluating", what: "<code>net.core.somaxconn</code> 4096 → 16384 and <code>net.ipv4.tcp_max_syn_backlog</code> 4096 → 16384 on one node." },
        { n: "batch-ports-1", m: "connect errors −3.1%", g: 3.1, l: -1.8, h: 7.9, phase: "done, not rolled out", what: "<code>net.ipv4.ip_local_port_range</code> widened. The interval crosses 0, so nothing is claimed and the pool keeps its defaults." },
        { n: "data-retrans-1", m: "p99 latency −1.2%", g: 1.2, l: -1.7, h: 4, phase: "done, not rolled out", what: "TCP buffer sizes raised. No effect that the measurement can tell apart from noise." },
        { n: "api-softnet-0", m: "p99 latency +1.5%", g: -1.5, l: -2.7, h: -0.4, phase: "rolled back on the SLO", what: "<code>net.core.netdev_budget</code> 300 → 600 made p99 worse; the canary went back to its old value by itself." }] });
  };
  DEMOS.gpu = function (p) {
    forest(p, { title: "SKT for GPUs · experiments", sub: "simulated numbers", lo: -10, hi: 18, ticks: [-5, 0, 5, 10, 15],
      note: "The goal metric of each pool, canary GPUs against control GPUs. Never above the default power limit.",
      aria: "Gain of four GPU tuning experiments with a 95% interval, simulated example data",
      hint: "Hover a row for its numbers; choose one to see what was changed. Simulated numbers: no result is claimed yet.",
      rows: [
        { n: "chat-clocks-1", m: "p99 latency −12.6%", g: 12.6, l: 9.1, h: 16, phase: "done", what: "Application clocks locked for the chat pool." },
        { n: "llm-serve-power-1", m: "energy per token −9.4%", g: 9.4, l: 6.6, h: 12.1, phase: "done", what: "Power limit lowered below the default; tokens per second unchanged within the interval." },
        { n: "embed-power-1", m: "energy per item −1.1%", g: 1.1, l: -2.4, h: 4.3, phase: "evaluating", what: "Power limit lowered a little; the interval still crosses 0." },
        { n: "chat-clocks-0", m: "tokens/s −6.2%", g: -6.2, l: -8.8, h: -3.5, phase: "rolled back", what: "A lower clock lock cost throughput; the canary went back to defaults." }] });
  };

  /* ================= Subnet Operator: IP space per VPC ================= */
  DEMOS.subnet = function (p) {
    var V = [
      { n: "vpc-prod-eu", c: "10.20.0.0/16", size: 65536, s: [["10.20.0.0/20", 4096, 19, "team-web", "eu-central-1a"], ["10.20.16.0/20", 4096, 87, "team-payments", "eu-central-1b"], ["10.20.32.0/20", 4096, 0, "", "eu-central-1c"], ["10.20.48.0/19", 8192, 46, "team-data", "eu-central-1a"]] },
      { n: "vpc-prod-us", c: "10.30.0.0/18", size: 16384, s: [["10.30.0.0/20", 4096, 72, "team-api", "us-east-1a"], ["10.30.16.0/20", 4096, 91, "team-workers", "us-east-1b"], ["10.30.32.0/21", 2048, 12, "team-batch", "us-east-1c"]] },
      { n: "vpc-shared", c: "100.64.0.0/20", size: 4096, s: [["100.64.0.0/22", 1024, 6, "team-data", "eu-west-1a"], ["100.64.4.0/22", 1024, 38, "team-ml", "eu-west-1b"], ["100.64.8.0/22", 1024, 22, "team-ml", "eu-west-1c"], ["100.64.12.0/22", 1024, 64, "", "eu-west-1a"]] }];
    var cls = function (s) { return !s[3] ? "bad" : s[2] >= 80 ? "warn" : ""; };
    p.innerHTML = bar("Subnet Operator · IP space", "3 VPCs") + '<div class="hp-body">' +
      '<div class="hp-kpis k3"><div class="hp-k"><span class="hp-l">Subnets</span><span class="hp-kv">11</span><span class="hp-kc">in 3 VPCs, 2 clouds</span></div>' +
      '<div class="hp-k"><span class="hp-l">Above 80%</span><span class="hp-kv">2</span><span class="hp-st warn">running out</span></div><div class="hp-k"><span class="hp-l">No owner</span><span class="hp-kv">2</span><span class="hp-st bad">tag missing</span></div></div>' +
      V.map(function (v, vi) {
        var used = v.s.reduce(function (a, s) { return a + s[1]; }, 0);
        return '<div><div style="display:flex;justify-content:space-between;gap:10px;font-size:14px;margin-bottom:5px"><b>' + v.n + ' <span class="hp-sub" style="font-family:var(--mono)">' + v.c + '</span></b><span class="hp-sub">' + Math.round(used / v.size * 100) + "% allocated</span></div>" +
          '<div class="hp-stack" style="height:26px;background:var(--track);border-radius:6px;padding:3px;gap:3px">' + v.s.map(function (s, si) {
            var tip = "<b>" + s[0] + "</b> · " + s[4] + "<br>" + s[2] + "% used · " + Math.round(s[1] * (1 - s[2] / 100)) + " IPs free<br>" + (s[3] ? "owner " + s[3] : "no owner: the hs/owner tag is missing");
            return '<button type="button" class="hp-seg hp-grow" data-v="' + vi + "-" + si + '" aria-pressed="false" style="flex:' + s[1] + " " + s[1] + " 0;background:var(--plate);position:relative;overflow:hidden;" + (cls(s) === "bad" ? "box-shadow:inset 0 0 0 2px var(--bar-bad)" : "") + '" aria-label="' + s[0] + ", " + s[2] + "% used, " + (s[3] || "no owner") + '" data-tip="' + esc(tip) + '">' +
              '<span style="position:absolute;inset:0 auto 0 0;width:' + s[2] + "%;background:" + (cls(s) === "warn" ? "var(--bar-warn)" : "var(--bar-1)") + ';opacity:.9"></span></button>';
          }).join("") + '<span style="flex:' + (v.size - used) + " " + (v.size - used) + ' 0" title="unallocated"></span></div></div>';
      }).join("") +
      '<div class="hp-legend"><span><i></i>used IPs</span><span><i class="warn"></i>above 80%</span><span><i class="bad"></i>outline: no owner</span><span>grey: not allocated yet</span></div>' +
      '<div class="hp-more" data-det>Hover a subnet for its numbers; choose one to see what the operator reports.</div></div>';
    $$(p, "[data-v]").forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.dataset.v.split("-"), v = V[+k[0]], s = v.s[+k[1]];
        $$(p, "[data-v]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
        $(p, "[data-det]").innerHTML = "<b>" + s[0] + "</b> in " + v.n + " · " + s[4] + " · " + s[2] + "% used. " +
          (!s[3] ? "Finding <code>MissingOwnerTag</code>: nobody is paged when it fills up." : s[2] >= 80 ? "Finding <code>LowFreeIPs</code>: alert fires below 15% free, owner " + s[3] + "." : "Healthy, owner " + s[3] + ".");
      });
    });
  };

  /* ================= Alert Operator: 24 hours of firing alerts ================= */
  DEMOS.alert = function (p) {
    var R = [
      { n: "PaymentsProviderTimeouts", sev: "warning", f: "Noisy, Flapping", sp: [[1, 1.4], [3, 3.3], [5.5, 6], [8, 8.2], [9, 9.5], [11, 11.3], [13, 13.6], [14.1, 14.7], [16, 16.4], [18, 18.2], [20, 20.6], [22, 22.3]] },
      { n: "PaymentsHighLatency", sev: "warning", f: "Noisy, NoRunbook", sp: [[2, 3], [7, 8.5], [12.5, 14], [19, 20]] },
      { n: "PaymentsErrorRateHigh", sev: "critical", f: "ok", sp: [[14.05, 14.6]] },
      { n: "PaymentsWebhookBacklog", sev: "info", f: "ok", sp: [[4, 6], [15, 17]] },
      { n: "PaymentsLedgerLag", sev: "critical", f: "NeverFired", sp: [] }];
    var C = { critical: "bad", warning: "warn", info: "mute" }, on = { critical: true, warning: true, info: true };
    var hh = function (h) { var m = Math.round(h * 60); return ("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + m % 60).slice(-2); };
    function draw() {
      var cnt = { critical: 0, warning: 0, info: 0 }; R.forEach(function (r) { cnt[r.sev] += r.sp.length; });
      p.innerHTML = bar("Alert Operator · last 24 hours", "team-payments") + '<div class="hp-body">' +
        '<div class="hp-acts" role="group" aria-label="Show severities">' + ["critical", "warning", "info"].map(function (s) { return '<button type="button" class="hp-btn sm" data-sev="' + s + '" aria-pressed="' + on[s] + '"><span class="hp-st ' + (C[s] === "mute" ? "" : C[s]) + '">' + s + " · " + cnt[s] + "</span></button>"; }).join("") + "</div>" +
        '<div class="hp-chart"><div class="hp-ah"><span></span><div style="position:relative;height:16px">' +
        [0, 6, 12, 18, 24].map(function (t) { return '<span class="hp-l" style="position:absolute;left:' + pct(t, 0, 24) + ";transform:translateX(" + (t === 24 ? "-100%" : t ? "-50%" : "0") + ')">' + ("0" + t).slice(-2) + ":00</span>"; }).join("") + "</div></div>" +
        '<ul class="hp-rows">' + R.map(function (r, i) {
          return '<li class="hp-row hp-ar"><span><span class="n" style="display:block;font:600 12.5px/1.3 var(--mono)">' + r.n + '</span><span class="hp-sub">' + (r.f === "ok" ? "no finding" : r.f) + " · fired " + r.sp.length + "×</span></span>" +
            '<span class="hp-track" style="height:18px;border-radius:5px;' + (on[r.sev] ? "" : "opacity:.35") + '">' + r.sp.map(function (s, k) {
              return '<span class="hp-b hp-grow ' + C[r.sev] + '" tabindex="0" style="position:absolute;top:2px;bottom:2px;border-radius:3px;left:' + pct(s[0], 0, 24) + ";width:max(4px," + ((s[1] - s[0]) / 24 * 100).toFixed(2) + "%)" + (RM ? "" : ";transition-delay:" + k * 30 + "ms") + '" data-tip="<b>' + r.n + "</b> · " + r.sev + "<br>" + hh(s[0]) + "–" + hh(s[1]) + " · " + Math.round((s[1] - s[0]) * 60) + ' min"></span>';
            }).join("") + (r.sp.length ? "" : '<span class="hp-sub" style="position:absolute;left:8px;top:0;line-height:18px">never fired in 30 days: is the expression right?</span>') + "</span></li>";
        }).join("") + "</ul></div>" +
        '<div class="hp-more">Verdicts come from 30 days of history: <b>Noisy</b> fires often and resolves alone, <b>Flapping</b> resolves and fires again within minutes, <b>NeverFired</b> may be a broken rule. Read-only: no rule, route or silence is changed.</div></div>';
      $$(p, "[data-sev]").forEach(function (b) { b.addEventListener("click", function () { on[b.dataset.sev] = !on[b.dataset.sev]; draw(); p.classList.add("in"); var f = $(p, '[data-sev="' + b.dataset.sev + '"]'); if (f) f.focus(); }); });
    }
    draw();
  };

  /* ================= Team Network: teams and their VPN access ================= */
  DEMOS.team = function (p) {
    var T = [["analytics", "mute", "WaitingForRoute", "2 subnets · 2 nodes · route not covered yet"], ["checkout", "bad", "MarkersMissing", "2 subnets · 4 nodes · route markers missing"], ["data", "ok", "Granted", "2 subnets · 8 nodes · connector"],
      ["identity", "ok", "Granted", "2 subnets · 2 nodes"], ["ml", "ok", "InPolicy", "3 subnets · tag-only nodes"], ["payments", "warn", "Proposed", "2 subnets · 3 nodes · grant waits for approval"], ["risk", "mute", "Waiting", "1 of 2 subnets · allocating"], ["search", "ok", "Granted", "2 subnets · 5 nodes"]];
    var W = 520, H = 300, cx = W / 2, cy = H / 2, rx = 200, ry = 112;
    var col = { ok: "var(--bar-ok)", warn: "var(--bar-warn)", bad: "var(--bar-bad)", mute: "var(--bar-2)" };
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Eight teams around the VPN, each line coloured by its access state, example data">';
    T.forEach(function (t, i) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / T.length, x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
      t.x = x; t.y = y;
      s += '<line class="hp-draw" style="--len:260" pathLength="260" x1="' + cx + '" y1="' + cy + '" x2="' + x.toFixed(1) + '" y2="' + y.toFixed(1) + '" stroke="' + col[t[1]] + '" stroke-width="' + (t[1] === "ok" ? 3 : 2.5) + '"' + (t[1] === "ok" ? "" : ' stroke-dasharray="' + (t[1] === "bad" ? "2 5" : "7 5") + '"') + "/>";
    });
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="34" fill="var(--acc)"/><text x="' + cx + '" y="' + (cy + 5) + '" text-anchor="middle" style="fill:var(--acc-ink);font:700 13px var(--sans)">VPN</text>';
    T.forEach(function (t, i) {
      var tip = "<b>" + t[0] + "</b> · " + t[2] + "<br>" + t[3];
      s += '<g class="hp-node" data-t="' + i + '" tabindex="0" role="button" aria-label="' + t[0] + ": " + t[2] + '" data-tip="' + esc(tip) + '" style="cursor:pointer"><rect x="' + (t.x - 46).toFixed(1) + '" y="' + (t.y - 15).toFixed(1) + '" width="92" height="30" rx="15" fill="var(--plate-2)" stroke="' + col[t[1]] + '" stroke-width="2"/>' +
        '<text x="' + t.x.toFixed(1) + '" y="' + (t.y + 4.5).toFixed(1) + '" text-anchor="middle" style="fill:var(--text-c);font:600 12.5px var(--sans)">' + t[0] + "</text></g>";
    });
    s += "</svg>";
    p.innerHTML = bar("Team Network · access", "8 teams") + '<div class="hp-body"><div style="display:flex;gap:10px 18px;flex-wrap:wrap;align-items:baseline"><span class="hp-kv" style="font:560 30px/1 var(--sans)">4<small style="font-size:15px;color:var(--muted-c)"> / 8 ready</small></span><span class="hp-st warn">1 grant waits for approval</span><span class="hp-st bad">1 broken</span></div>' +
      '<div class="hp-chart">' + s + "</div>" +
      '<div class="hp-legend"><span><i class="ok"></i>granted (solid)</span><span><i class="warn"></i>proposed</span><span><i class="bad"></i>markers missing</span><span><i class="mute"></i>waiting</span></div>' +
      '<div class="hp-more" data-det>Hover or choose a team to see its state.</div></div>';
    $$(p, "[data-t]").forEach(function (g) {
      var go = function () { var t = T[+g.dataset.t]; $(p, "[data-det]").innerHTML = "<b>" + t[0] + "</b> · <code>" + t[2] + "</code> · " + t[3] + "." + (t[1] === "warn" ? " A person approves the grant; nothing is opened before." : ""); };
      g.addEventListener("click", go); g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    });
  };

  /* ================= Ward Operator: findings ranked by reachability ================= */
  DEMOS.ward = function (p) {
    var F = [["privileged-behind-lb", "payments", .87, [.95, .96, .95], "A privileged pod is reachable from the internet through a load balancer.", "Drop privileged; add a NetworkPolicy in front of it."],
      ["sa-reads-all-secrets", "ci", .79, [.8, .99, 1], "The CI service account can read every secret in the cluster.", "Scope its Role to the ci namespace."],
      ["db-password-in-env", "orders", .58, [.8, .73, 1], "A database password sits in a plain environment variable.", "Move it to a Secret mounted as a file."],
      ["ingress-without-netpol", "marketing", .56, [.9, .7, .89], "An exposed service has no NetworkPolicy at all.", "Add a default-deny policy for the namespace."],
      ["hostpath-runtime-socket", "monitoring", .51, [.6, .95, .9], "A pod mounts the container runtime socket from the host.", "Use the metrics endpoint instead of the socket."]];
    var BANDS = [["high", 5, "bad"], ["medium", 31, "warn"], ["low", 178, "mute"]];
    p.innerHTML = bar("Ward Operator · findings", "ranked by reach") + '<div class="hp-body">' +
      '<div><div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:6px"><span><span class="hp-kv" style="font:560 30px/1 var(--sans)">5</span> <span class="hp-sub">ranked high, of 214 findings</span></span><span class="hp-st">observe mode</span></div>' +
      '<div class="hp-stack" style="height:16px" role="group" aria-label="Findings by band">' + BANDS.map(function (b) { return '<button type="button" class="hp-seg hp-grow ' + b[2] + '" style="flex:' + b[1] + " " + b[1] + ' 0" data-band="' + b[0] + '" aria-pressed="false" aria-label="' + b[0] + ": " + b[1] + '" data-tip="<b>' + b[1] + " " + b[0] + '</b> · ' + (b[0] === "high" ? "reachable, privileged, near data" : b[0] === "medium" ? "two of the three factors" : "a CVE nobody can reach") + '"></button>'; }).join("") + "</div></div>" +
      '<div><div class="hp-l" style="margin-bottom:4px">Top 5 · reach = exposure × privilege × data</div><ul class="hp-rows">' + F.map(function (f, i) {
        var tip = "<b>" + f[0] + "</b> · " + f[1] + "<br>exposure " + f[3][0] + " · privilege " + f[3][1] + " · data " + f[3][2];
        return '<li><button type="button" class="hp-row" data-f="' + i + '" aria-expanded="false" data-tip="' + esc(tip) + '"><span class="n" style="font:600 12.5px/1.3 var(--mono)">' + (i + 1) + ". " + f[0] + '</span><span class="hp-track"><span class="hp-fill hp-grow" style="width:' + f[2] * 100 + "%;background:" + (f[2] > .7 ? "var(--bar-bad)" : "var(--bar-warn)") + (RM ? "" : ";transition-delay:" + i * 60 + "ms") + '"></span></span><span class="v">' + f[2].toFixed(2) + "</span></button></li>";
      }).join("") + "</ul></div>" +
      '<div class="hp-more" data-det>Choose a finding to see why it ranks there and the fix. The 178 low ones wait.</div></div>';
    $$(p, "[data-f]").forEach(function (b) {
      b.addEventListener("click", function () {
        var f = F[+b.dataset.f]; $$(p, "[data-f]").forEach(function (x) { x.setAttribute("aria-expanded", x === b ? "true" : "false"); });
        $(p, "[data-det]").innerHTML = "<b>" + f[0] + "</b> in " + f[1] + ". " + f[4] + "<br>Fix: " + f[5];
      });
    });
    $$(p, "[data-band]").forEach(function (b) {
      b.addEventListener("click", function () {
        var on = b.getAttribute("aria-pressed") !== "true"; $$(p, "[data-band]").forEach(function (x) { x.setAttribute("aria-pressed", "false"); }); b.setAttribute("aria-pressed", on ? "true" : "false");
        var k = b.dataset.band; $(p, "[data-det]").innerHTML = k === "high" ? "<b>5 high</b>: the list above. Fix these first." : k === "medium" ? "<b>31 medium</b>: two of exposure, privilege and data access. Worth a sprint." : "<b>178 low</b>: findings on workloads nobody can reach. Kept, counted, not paged.";
      });
    });
  };

  /* ================= FinOps Operator: cost per team, idle apart ================= */
  DEMOS.finops = function (p) {
    var T = [["payments", 3120, 18], ["data", 2640, 34], ["web", 1780, 22], ["ml", 1610, 38], ["platform", 760, 12]];
    var total = 9910, mx = 3120;
    var rnd = seeded(7);
    var trend = function (base) { var a = []; for (var i = 0; i < 30; i++) a.push(Math.round(base / 30 * (0.9 + i * 0.006 + rnd() * 0.1 + (i % 7 > 4 ? -0.06 : 0)))); return a; };
    var TR = { all: trend(total) }; T.forEach(function (t) { TR[t[0]] = trend(t[1]); });
    var sel = "all";
    var eur = function (v) { return "€" + String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ","); };
    function draw() {
      var tr = TR[sel];
      p.innerHTML = bar("FinOps Operator · this month", "5 teams") + '<div class="hp-body">' +
        '<div class="hp-kpis k3"><div class="hp-k"><span class="hp-l">Cost / month</span><span class="hp-kv">€9.9k</span><span class="hp-kc">cloud and bare metal</span></div>' +
        '<div class="hp-k"><span class="hp-l">Idle</span><span class="hp-kv">26%</span><span class="hp-st warn">paid, not used</span></div><div class="hp-k"><span class="hp-l">Savings</span><span class="hp-kv">€1.3k</span><span class="hp-st ok">per month, to approve</span></div></div>' +
        '<div><div class="hp-l" style="margin-bottom:4px">Cost per team · used and idle</div><ul class="hp-rows">' + T.map(function (t, i) {
          var used = Math.round(t[1] * (1 - t[2] / 100)), idle = t[1] - used;
          var tip = "<b>" + t[0] + "</b> · " + eur(t[1]) + " a month<br>used " + eur(used) + " · idle " + eur(idle) + " (" + t[2] + "%)";
          return '<li><button type="button" class="hp-row" data-team="' + t[0] + '" aria-pressed="' + (sel === t[0]) + '" data-tip="' + esc(tip) + '"><span class="n">' + t[0] + '</span><span class="hp-track" style="background:transparent"><span class="hp-grow" style="display:flex;gap:2px;height:100%;width:' + (t[1] / mx * 100).toFixed(1) + "%" + (RM ? "" : ";transition-delay:" + i * 60 + "ms") + '"><span style="flex:' + used + ';background:var(--bar-1);border-radius:4px 0 0 4px"></span><span style="flex:' + idle + ';background:var(--bar-warn);border-radius:0 4px 4px 0;opacity:.85"></span></span></span><span class="v">' + eur(t[1]) + "</span></button></li>";
        }).join("") + '</ul><div class="hp-legend" style="margin-top:6px"><span><i></i>used</span><span><i class="warn"></i>idle</span></div></div>' +
        '<div><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><span class="hp-l">Daily cost · 30 days · ' + (sel === "all" ? "all teams" : sel) + "</span>" + (sel === "all" ? "" : '<button type="button" class="hp-btn sm" data-team="all">All teams</button>') + "</div>" +
        '<div class="hp-chart" style="height:64px;margin-top:4px">' + spark(tr, { w: 300, h: 64, min: Math.min.apply(null, tr) * 0.9, label: "Daily cost for 30 days, " + (sel === "all" ? "all teams" : sel) + ", example data", tip: function (i, v) { return "day " + (i + 1) + " · <b>" + eur(v) + "</b>"; } }) + "</div></div></div>";
      $$(p, "[data-team]").forEach(function (b) { b.addEventListener("click", function () { sel = b.dataset.team === sel ? "all" : b.dataset.team; draw(); p.classList.add("in"); var f = $(p, '[data-team="' + b.dataset.team + '"]') || $(p, '[data-team="all"]'); if (f) f.focus(); }); });
      var svg = $(p, ".hp-chart svg"); if (svg) { svg.style.height = "64px"; }
    }
    draw();
  };

  /* ================= DOP: pollers, watching by code ================= */
  var POLL = [["Jira intake", "tickets and comments, every 60 s", 480, 1, "a new ticket went to triage"], ["CI checks", "watches on pull requests", 360, 1, "a check finished red and woke its task"],
    ["Alertmanager", "pushed alerts", 220, 1, "a new alert became a finding for triage"], ["Operator reads", "objects of the other operators", 120, 0, ""], ["HTTP and DNS", "watches that wait", 60, 0, ""]];
  function pollStrip(checks, wakes, cost) {
    return '<div class="hp-stack" style="height:16px" role="group" aria-label="Checks settled by code against items handed to a model">' +
      '<button type="button" class="hp-seg hp-grow ok" style="flex:' + checks + " " + checks + ' 0" aria-pressed="false" data-ps="code" aria-label="' + checks + ' checks settled by code, no model call" data-tip="<b>' + checks.toLocaleString("en-US") + ' checks</b> settled by code<br>model calls 0 · model cost $0.00"></button>' +
      '<button type="button" class="hp-seg hp-grow warn" style="flex:0 0 22px" aria-pressed="false" data-ps="model" aria-label="' + wakes + ' items woke a model" data-tip="<b>' + wakes + ' items</b> woke a model<br>model cost $' + cost + ' (example)"></button></div>';
  }
  DEMOS.pollers = function (p) {
    var total = POLL.reduce(function (a, x) { return a + x[2]; }, 0), wakes = POLL.reduce(function (a, x) { return a + x[3]; }, 0), mx = 480;
    p.innerHTML = bar("Pollers · today", "one DOP Operator") + '<div class="hp-body">' +
      '<div class="hp-kpis k3"><div class="hp-k"><span class="hp-l">Checks by code</span><span class="hp-kv">' + total.toLocaleString("en-US") + '</span><span class="hp-st ok">$0.00 in model calls</span></div>' +
      '<div class="hp-k"><span class="hp-l">Woke a model</span><span class="hp-kv">' + wakes + '</span><span class="hp-st warn">$0.42, on real work</span></div>' +
      '<div class="hp-k"><span class="hp-l">Settled by code</span><span class="hp-kv">99.8<small>%</small></span><span class="hp-kc">of everything read</span></div></div>' +
      pollStrip(total, wakes, "0.42") +
      '<ul class="hp-rows">' + POLL.map(function (x, i) {
        var tip = "<b>" + x[0] + "</b> · " + x[1] + "<br>" + x[2] + " checks by code · " + (x[3] ? x[3] + " handed on: " + x[4] : "nothing handed on");
        return '<li><button type="button" class="hp-row" data-pl="' + i + '" aria-expanded="false" data-tip="' + esc(tip) + '"><span class="n">' + x[0] + '</span><span class="hp-track"><span class="hp-fill hp-grow" style="width:' + (x[2] / mx * 100).toFixed(1) + "%;background:var(--bar-ok)" + (RM ? "" : ";transition-delay:" + i * 60 + "ms") + '"></span></span><span class="v">' + x[2] + (x[3] ? ' <span class="hp-tier W1" title="woke a model">+' + x[3] + "</span>" : "") + "</span></button></li>";
      }).join("") + "</ul>" +
      '<div class="hp-more" data-det>Choose a poller to see what it read and what it handed on.</div></div>';
    var det = $(p, "[data-det]");
    $$(p, "[data-pl]").forEach(function (b) {
      b.addEventListener("click", function () {
        var x = POLL[+b.dataset.pl]; $$(p, "[data-pl]").forEach(function (y) { y.setAttribute("aria-expanded", y === b ? "true" : "false"); });
        det.innerHTML = "<b>" + x[0] + "</b> · " + x[1] + ". " + x[2] + " checks today, settled by code. " + (x[3] ? "Handed on: " + x[4] + "." : "Nothing needed the model.");
      });
    });
    $$(p, "[data-ps]").forEach(function (b) {
      b.addEventListener("click", function () {
        $$(p, "[data-ps]").forEach(function (y) { y.setAttribute("aria-pressed", y === b ? "true" : "false"); });
        det.innerHTML = b.dataset.ps === "code" ? "<b>" + total.toLocaleString("en-US") + " checks</b> settled by plain code: no prompt, no tokens, no model bill." : "<b>" + wakes + " items</b> woke a model: a new ticket, a red CI check, a new alert. That is where the model budget goes.";
      });
    });
  };

  /* ================= DOP: fleet size against model spend ================= */
  DEMOS.scale = function (p) {
    var S = [[10, 1200, 2, 0.3], [50, 6000, 3, 0.45], [100, 12000, 4, 0.6], [500, 60000, 7, 1.05], [1000, 120000, 9, 1.35]];
    var mxc = 120000, mxm = 1.35;
    var col = function (title, k, mx, cls, fmt, tipf) {
      return '<div><div class="hp-l" style="margin-bottom:6px">' + title + '</div><div class="pl-cols">' + S.map(function (s, i) {
        return '<div class="pl-col" tabindex="0" data-tip="' + esc(tipf(s)) + '"><span class="pl-cv">' + fmt(s[k]) + '</span><span class="pl-bar hp-grow-y ' + cls + '" style="height:' + Math.max(3, s[k] / mx * 100).toFixed(1) + "%" + (RM ? "" : ";transition-delay:" + i * 70 + "ms") + '"></span><span class="hp-l">' + s[0] + "</span></div>";
      }).join("") + "</div></div>";
    };
    var k = function (v) { return v >= 10000 ? Math.round(v / 1000) + "k" : v >= 1000 ? (v / 1000).toFixed(1) + "k" : String(v); };
    p.innerHTML = bar("Fleet size vs model spend", "per day") + '<div class="hp-body"><div class="pl-two">' +
      col("Checks by code · services watched", 1, mxc, "ok", k, function (s) { return "<b>" + s[0] + " services</b><br>" + s[1].toLocaleString("en-US") + " checks by code · $0.00"; }) +
      col("Model spend · follows incidents", 3, mxm * 4, "warn", function (v) { return "$" + v.toFixed(2); }, function (s) { return "<b>" + s[0] + " services</b><br>" + s[2] + " incidents became tasks · $" + s[3].toFixed(2) + " model spend"; }) +
      '</div><p class="hp-sub" style="color:var(--muted-c)">Watching grows with the fleet at no model cost; model spend grows with the incidents that became tasks. Each chart has its own scale.</p></div>';
  };

  /* ---- the mini metric on each product card of the home page ---- */
  function minis() {
    $$(d, "[data-mini]").forEach(function (m) {
      var v = m.getAttribute("data-mini").split(",").map(Number), kind = m.getAttribute("data-kind") || "line";
      var lab = m.getAttribute("aria-label") || "trend, example data";
      if (kind === "segs") {
        var cls = (m.getAttribute("data-cls") || "").split(",");
        m.innerHTML = '<div class="hp-stack" style="height:10px">' + v.map(function (x, i) { return '<span class="hp-seg hp-grow ' + (cls[i] || "") + '" style="flex:' + x + " " + x + ' 0;cursor:default"></span>'; }).join("") + "</div>";
      } else m.innerHTML = spark(v, { bars: kind === "bars", w: 140, h: 28, min: kind === "line" ? Math.min.apply(null, v) * 0.9 : 0, label: lab });
    });
  }

  function init() {
    var io = "IntersectionObserver" in window && !RM ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }); }, { threshold: 0.2 }) : null;
    minis();
    $$(d, "[data-demo]").forEach(function (p) {
      var fn = DEMOS[p.getAttribute("data-demo")]; if (!fn) return;
      try { fn(p); } catch (e) { return; }
      tooltips(p);
      if (io) io.observe(p); else p.classList.add("in");
    });
    var prods = d.querySelector(".prods"); if (prods) { if (io) io.observe(prods); else prods.classList.add("in"); }
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", init); else init();
})();
