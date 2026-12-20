/* SKT for GPU nodes dashboard (the GPU module of the SKT Operator): a live demo of what the module is
   meant to show for a cluster, drawn from made-up TuningPolicy, TuningExperiment and
   NodeTuningState.status.gpu objects (data.js). It makes no requests of its own; the "live" numbers
   are simulated in the page.

   window.SktGpuDashboard.mount(container, { onTheme }) renders it into container.
   Links and screenshots: #gpu=<node>/gpu<n> or #exp=<name> opens details, ?pool=train,
   ?detector=GD1, ?q=<text>, ?style=graphite|console|paper|light|dark (or ?theme=), ?paused=1. */
(function (global) {
  'use strict';

  var THEME_KEY = 'skt-gpu-dashboard-style2';
  // Default: the site's Dusk theme, unless the visitor chose the light one with the site's header switch.
  function siteTheme() { var t = null; try { t = localStorage.getItem('hs-theme'); } catch (e) { /* private mode */ } return t === 'light' ? 'light' : 'dark'; }

  var DEFAULT_STYLE = 'light';
  // Styles: id, label, dark?, page background (for the host page around the app).
  var STYLES = [
    ['light', 'Classic light', false, '#E4E7EA'],
    ['paper', 'Paper', false, '#f4f1ea'],
    ['graphite', 'Graphite', true, '#0d0f12'],
    ['console', 'Console', true, '#05070a'],
    ['dark', 'Dusk', true, '#464B52']
  ];
  function styleOf(id) { for (var i = 0; i < STYLES.length; i++) if (STYLES[i][0] === id) return STYLES[i]; return null; }
  var TICK_MS = 2000;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ago(t, now) {
    var s = Math.max(0, Math.round((now - t) / 1000));
    if (s < 60) return s + ' s ago';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' d ago';
  }
  function dur(ms) {
    var m = Math.round(ms / 60000);
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
  }
  function params() {
    try { return new URLSearchParams(location.search); } catch (e) { return { get: function () { return null; } }; }
  }
  function hashArg(kind) {
    var m = new RegExp('[#&]' + kind + '=([^&]+)').exec(location.hash);
    return m ? decodeURIComponent(m[1]) : null;
  }
  function money(v) { return '$' + Math.round(v).toLocaleString('en-US'); }

  // A sparkline / line chart as inline SVG. series: [{values, cls}], fixed viewBox, stretches to width.
  function chart(series, w, h, opts) {
    opts = opts || {};
    var all = [];
    series.forEach(function (s) { all = all.concat(s.values); });
    var max = Math.max.apply(null, all.concat([opts.min || 0.0001]));
    var min = opts.zero === false ? Math.min.apply(null, all) : 0;
    if (opts.zero === false) { var pad = (max - min) * 0.15 || 1; max += pad; min = Math.max(0, min - pad); }
    var n = Math.max(1, (series[0] ? series[0].values.length : 1) - 1);
    function pts(vals) {
      return vals.map(function (v, i) {
        return (i / n * w).toFixed(1) + ',' + (h - 2 - (v - min) / (max - min || 1) * (h - 4)).toFixed(1);
      }).join(' ');
    }
    var out = '<svg class="skt-spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true">';
    if (opts.grid) for (var g = 1; g < 4; g++) out += '<line class="grid" x1="0" x2="' + w + '" y1="' + (h * g / 4) + '" y2="' + (h * g / 4) + '"/>';
    series.forEach(function (s) {
      if (opts.fill) out += '<polygon class="fill ' + s.cls + '" points="0,' + h + ' ' + pts(s.values) + ' ' + w + ',' + h + '"/>';
      out += '<polyline class="line ' + s.cls + '" points="' + pts(s.values) + '"/>';
    });
    return out + '</svg>';
  }

  var ICON_CLOSE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  var ICON_GPU = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2"/><rect x="7" y="9" width="6" height="6" rx="1"/><path d="M16 9.5h2M16 12h2M16 14.5h2M6 18v2M10 18v2M14 18v2M18 18v2"/></svg>';
  var ICON_SEARCH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

  var PHASE = {
    Proposed: ['wait', 'Proposed'], AwaitingApproval: ['wait', 'Awaiting approval'], Canary: ['warn', 'Canary'],
    Evaluating: ['warn', 'Evaluating'], RollingOut: ['ok', 'Rolling out'], Done: ['ok', 'Done'], RolledBack: ['bad', 'Rolled back']
  };
  var VERDICT = { running: ['warn', 'live'], evaluating: ['warn', 'computing'], improved: ['ok', 'improved'], regressed: ['bad', 'regressed'],
    neutral: ['wait', 'neutral'], inconclusive: ['wait', 'inconclusive'], pending: ['wait', 'no verdict yet'] };
  var MODE = { observe: 'wait', canary: 'warn', rollout: 'ok' };
  var LEVEL_TXT = { ok: 'no finding', warn: 'finding', bad: 'fault', na: 'insufficient signal (no DCGM profiling fields)' };

  var TEMPLATE =
    '<div class="skt-head">' +
      '<div class="skt-title"><span class="skt-logo">' + ICON_GPU + '</span><h3>GPU tuning</h3></div>' +
      '<span class="skt-badge"><i></i>Demo · simulated data</span>' +
      '<button type="button" class="skt-live" data-el="live" aria-pressed="true" title="Pause or resume the live updates"><i></i><span>Live</span></button>' +
      '<span class="skt-ctx" data-el="ctx"></span>' +
      '<div class="skt-tools">' +
        '<label class="skt-style"><span>Style</span><select data-el="themes" aria-label="Dashboard style">' +
          STYLES.map(function (x) { return '<option value="' + x[0] + '">' + x[1] + '</option>'; }).join('') + '</select></label>' +
        '<button class="skt-install" type="button" data-el="install" hidden>Install app</button>' +
      '</div>' +
    '</div>' +
    '<div class="skt-body">' +
      '<section class="skt-card skt-gains"><h4>Gains from applied tuning <span class="skt-count">canary vs control · 95% CI</span></h4>' +
        '<p class="sub">Only measured results count: a gauge moves when an experiment ends <b>improved</b> and its 95% confidence interval excludes 0. A running canary is shown as live, not counted. Simulated numbers.</p>' +
        '<div class="skt-gauges sktg-gauges" data-el="gains"></div></section>' +
      '<div class="skt-tiles" data-el="tiles"></div>' +
      '<section class="skt-card">' +
        '<h4>GPU detectors <span class="skt-count">GD1–GD9 · all GPUs</span></h4>' +
        '<p class="sub">What the GPU agent reads per GPU and per pod from NVML, the DCGM exporter when it runs, and the kubelet PodResources API. A GPU without DCGM profiling fields says <b>insufficient signal</b> instead of guessing. Pick one to filter the GPUs.</p>' +
        '<div class="skt-detectors sktg-dets" data-el="detectors"></div>' +
      '</section>' +
      '<div class="skt-split">' +
        '<section class="skt-card" data-el="running"></section>' +
        '<section class="skt-card">' +
          '<h4>Events <span class="skt-count" data-el="evcount"></span></h4>' +
          '<p class="sub">Kubernetes Events written by the GPU agent and the controller.</p>' +
          '<ol class="skt-events" data-el="events"></ol>' +
        '</section>' +
      '</div>' +
      '<section class="skt-card">' +
        '<h4>Experiments <span class="skt-count" data-el="expcount"></span></h4>' +
        '<p class="sub">Every change is a <code>TuningExperiment</code>: one parameter, a canary against control nodes in the same window (or A/B rounds in time for multi-node training), and a verdict decided by the pool\'s goal, with a 95% confidence interval. Pick one for its details.</p>' +
        '<div class="skt-list" role="table" aria-label="Tuning experiments">' +
          '<div class="skt-row skt-row-head skt-exp" role="row"><span role="columnheader">Experiment</span><span role="columnheader">Change</span>' +
            '<span role="columnheader">Phase</span><span role="columnheader">Goal metric vs control</span><span role="columnheader">Verdict</span></div>' +
          '<div data-el="exps"></div>' +
        '</div>' +
      '</section>' +
      '<section class="skt-card">' +
        '<h4>GPU pool <span class="skt-count" data-el="count"></span></h4>' +
        '<p class="sub">Every node pool with its policy and goal, every node with its GPUs. Each GPU shows SM activity, power against its limit, and a chip for every detector that fires on it. Pick a GPU for all nine detectors, what is applied and its health.</p>' +
        '<div class="skt-filters">' +
          '<label class="skt-search">' + ICON_SEARCH + '<input type="search" data-el="q" placeholder="Search node, GPU, pod, product" aria-label="Search GPUs"></label>' +
          '<select data-el="pool" aria-label="Node pool"><option value="">All pools</option></select>' +
          '<select data-el="detector" aria-label="Detector"><option value="">All GPUs</option><option value="any">Any finding</option></select>' +
          '<button type="button" class="skt-clear" data-el="clear">Clear</button>' +
        '</div>' +
        '<div class="skt-legend sktg-legend"><span><i class="skt-chip warn">GD</i>finding</span><span><i class="skt-chip bad">GD</i>fault</span><span><i class="skt-chip na">GD</i>insufficient signal</span><span><i class="sktg-swatch"></i>power vs limit</span><span>canary / control: the node\'s role in the running experiment</span></div>' +
        '<div class="sktg-pools" data-el="pools"></div>' +
      '</section>' +
      '<section class="skt-card">' +
        '<h4>Idle allocations <span class="skt-count" data-el="idlecount"></span></h4>' +
        '<p class="sub">GD1 → report GR1: GPUs a pod holds but hardly uses, the GPU-hours lost in a week and what they cost at the demo price list (in the module: a ConfigMap you fill, never a cloud pricing API). Recommend-only: the module does not move pods or change requests.</p>' +
        '<div class="skt-tablewrap sktg-scroll" data-el="idle"></div>' +
        '<p class="skt-note" data-el="prices"></p>' +
      '</section>' +
      '<section class="skt-card">' +
        '<h4>Health <span class="skt-count" data-el="healthcount"></span></h4>' +
        '<p class="sub">GD8 and GD6: XID errors (application or hardware), row remapping, PCIe links trained below their maximum under load, thermal slowdown. Never tuned; a GPU with a hardware fault is gated: no write, never canary or control.</p>' +
        '<div class="skt-tablewrap sktg-scroll" data-el="health"></div>' +
      '</section>' +
    '</div>' +
    '<div class="skt-foot">Demo with simulated data: a fictional cluster of 14 GPU nodes with 84 GPUs (H100, A100, L40S). The numbers move in the page: ' +
      'nothing is measured and nothing is sent anywhere, and the prices are a made-up list. Objects, detectors, phases and verdicts follow the ' +
      'specification of the GPU module of the SKT Operator (System Kernel Tuning), a product in design: nothing is released yet.</div>' +
    '<div class="skt-drawer-back" data-el="back" hidden></div>' +
    '<aside class="skt-drawer" data-el="drawer" role="dialog" aria-modal="true" aria-label="Details" hidden></aside>';

  function mount(container, options) {
    options = options || {};
    var D = global.SktGpuDemoData;
    var data = D.build();
    container.classList.add('skt', 'sktg');
    container.innerHTML = TEMPLATE;
    var el = {};
    Array.prototype.forEach.call(container.querySelectorAll('[data-el]'), function (n) { el[n.getAttribute('data-el')] = n; });

    var q = params();
    var state = { q: q.get('q') || '', pool: q.get('pool') || '', detector: q.get('detector') || '', open: null, paused: q.get('paused') === '1' };
    var reduced = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // theme: ?theme= / ?style=, then the saved choice, then Light
    var theme = q.get('theme');
    if (!styleOf(theme)) theme = q.get('style');
    if (!styleOf(theme)) { try { theme = localStorage.getItem(THEME_KEY); } catch (e) { theme = null; } }
    if (!styleOf(theme)) theme = siteTheme();
    function applyTheme(t) {
      var st = styleOf(t);
      theme = t;
      [container, el.drawer].forEach(function (n) {
        n.setAttribute('data-skt-theme', t);
        n.setAttribute('data-skt-tone', st[2] ? 'dark' : 'light');
      });
      el.themes.value = t;
      try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* private mode */ }
      if (options.onTheme) options.onTheme(st[2] ? 'dark' : 'light', { style: t, background: st[3] });
    }
    el.themes.addEventListener('change', function () { applyTheme(el.themes.value); });
    applyTheme(theme);

    var deferred = null;
    global.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; el.install.hidden = false; });
    el.install.addEventListener('click', function () { if (deferred) { deferred.prompt(); deferred = null; el.install.hidden = true; } });

    el.ctx.textContent = 'cluster ' + data.cluster + ' · ' + data.nodes.length + ' GPU nodes · ' + data.gpus.length + ' GPUs · ' + data.policies.length + ' TuningPolicies · skt.hypersurgery.dev/v1alpha1';
    el.pool.innerHTML += data.pools.map(function (p) { return '<option value="' + p.name + '">' + p.name + ' (' + data.products[p.product].short + ', ' + p.mode + ')</option>'; }).join('');
    el.detector.innerHTML += data.detectors.map(function (d) { return '<option value="' + d.id + '">' + d.id + ' · ' + esc(d.name) + '</option>'; }).join('');

    function gpu(id) { for (var i = 0; i < data.gpus.length; i++) if (data.gpus[i].id === id) return data.gpus[i]; return null; }
    function node(n) { for (var i = 0; i < data.nodes.length; i++) if (data.nodes[i].name === n) return data.nodes[i]; return null; }
    function exp(name) { for (var i = 0; i < data.experiments.length; i++) if (data.experiments[i].name === name) return data.experiments[i]; return null; }
    function policy(pool) { for (var i = 0; i < data.policies.length; i++) if (data.policies[i].pool === pool) return data.policies[i]; return null; }
    function prod(g) { return data.products[g.product]; }
    function hits(g) { return data.detectors.filter(function (d) { return g.det[d.id] === 'warn' || g.det[d.id] === 'bad'; }); }
    function worst(g) { var w = 'ok'; data.detectors.forEach(function (d) { var l = g.det[d.id]; if (l === 'bad') w = 'bad'; else if (l === 'warn' && w !== 'bad') w = 'warn'; }); return w; }
    function running() { return data.experiments.filter(function (e) { return e.verdict === 'running'; })[0]; }

    function matches(g) {
      if (state.pool && g.pool !== state.pool) return false;
      if (state.detector === 'any' && !hits(g).length) return false;
      if (state.detector && state.detector !== 'any' && g.det[state.detector] !== 'warn' && g.det[state.detector] !== 'bad') return false;
      if (state.q) {
        var hay = [g.id, g.uuid, g.pool, g.pod || '', g.ns, prod(g).name, prod(g).short].join(' ').toLowerCase();
        if (hay.indexOf(state.q.toLowerCase()) < 0) return false;
      }
      return true;
    }

    // ---- gains: one gauge per outcome, from experiment verdicts
    function gauge(v, lo, hi, cls) {
      function seg(r, a, b) {
        var len = Math.PI * r;
        a = Math.max(0, Math.min(100, a)); b = Math.max(0, Math.min(100, b));
        return 'd="M' + (50 - r) + ' 50 A' + r + ' ' + r + ' 0 0 1 ' + (50 + r) + ' 50" stroke-dasharray="' + (len * (b - a) / 100).toFixed(2) +
          ' ' + len.toFixed(2) + '" stroke-dashoffset="' + (-len * a / 100).toFixed(2) + '"';
      }
      return '<svg class="skt-gauge ' + cls + '" viewBox="0 0 100 56" aria-hidden="true">' +
        '<path class="track" ' + seg(40, 0, 100) + '/>' +
        (v != null ? '<path class="val" ' + seg(40, 0, v) + '/>' : '') +
        (lo != null ? '<path class="ci" ' + seg(31, lo, hi) + '/>' : '') +
        '</svg>';
    }
    // An improvement: lower is better for energy and latency, higher for throughput; the whole CI on the good side.
    function better(area, r) { return area === 'throughput' ? r.ci[0] > 0 : r.ci[1] < 0; }
    function areaGains(area) {
      var done = [];
      data.experiments.forEach(function (e) {
        if (e.verdict === 'improved') (e.slo || []).forEach(function (r) { if (r.area === area && !r.cost && better(area, r)) done.push({ e: e, r: r }); });
      });
      done.sort(function (a, b) { return Math.abs(b.r.delta) - Math.abs(a.r.delta); });
      return done;
    }
    var GAINS = [
      { id: 'energy', name: 'Energy per token', icon: 'J/TOK', word: 'less' },
      { id: 'throughput', name: 'Throughput', icon: 'TOK/S', word: 'more' },
      { id: 'latency', name: 'p99 latency', icon: 'TTFT', word: 'lower' }
    ];
    function renderGains() {
      var run = running(), html = GAINS.map(function (a) {
        var g = areaGains(a.id), top = g[0], liveTxt = '';
        if (run && a.id === 'energy') {
          var st = D.stats(run.live.canary, run.live.control);
          liveTxt = '<div class="skt-glive"><div><i class="skt-dot" aria-hidden="true"></i>Live canary, not counted</div>' +
            '<div><b>' + esc(run.name) + '</b></div><div>energy per token <b>' + D.fmtPct(st.delta) + '</b> <span>[' + D.fmtPct(st.ci[0]) + ', ' + D.fmtPct(st.ci[1]) + ']</span></div></div>';
        }
        if (a.id === 'throughput' && run) {
          var tp = D.stats(run.live.tpsC, run.live.tpsK);
          liveTxt = '<div class="skt-glive"><div><i class="skt-dot" aria-hidden="true"></i>Held on the live canary</div>' +
            '<div>tokens/s <b>' + D.fmtPct(tp.delta) + '</b> <span>[' + D.fmtPct(tp.ci[0]) + ', ' + D.fmtPct(tp.ci[1]) + '] · bound −3%</span></div></div>';
        }
        if (!top) {
          return '<div class="skt-gcard idle"><div class="skt-ghead"><span class="skt-gicon">' + a.icon + '</span><b>' + a.name + '</b></div>' +
            gauge(null, null, null, 'idle') + '<div class="skt-gval">–</div><p class="skt-gwhy">No improved experiment yet</p>' + liveTxt + '</div>';
        }
        var lo = Math.min(Math.abs(top.r.ci[0]), Math.abs(top.r.ci[1])), hi = Math.max(Math.abs(top.r.ci[0]), Math.abs(top.r.ci[1]));
        var more = g.length > 1 ? ' · +' + (g.length - 1) + ' more' : '';
        return '<div class="skt-gcard">' +
          '<div class="skt-ghead"><span class="skt-gicon">' + a.icon + '</span><b>' + a.name + '</b></div>' +
          gauge(Math.abs(top.r.delta) * 3, lo * 3, hi * 3, 'ok') +
          '<div class="skt-gval">' + Math.abs(top.r.delta).toFixed(1) + '%<small>' + a.word + '</small></div>' +
          '<p class="skt-gwhat">' + esc(top.r.metric) + ': ' + esc(top.r.control) + ' → ' + esc(top.r.canary) + '</p>' +
          '<p class="skt-gwhy">95% CI ' + lo.toFixed(1) + '–' + hi.toFixed(1) + '% · pool ' + esc(top.e.pool) + ' · ' +
            '<button type="button" class="skt-linkbtn" data-exp="' + esc(top.e.name) + '">' + esc(top.e.name) + '</button>' + more + '</p>' +
          liveTxt + '</div>';
      });
      // Idle GPU-hours recovered: GR1 recommendations their owners applied, measured before and after.
      var rec = 0, recMoney = 0;
      data.recovered.forEach(function (x) { rec += x.gpuHours; recMoney += x.gpuHours * data.products[x.product].price; });
      var still = 0; data.gpus.forEach(function (g) { still += D.idleHours(g); });
      var share = rec / (rec + still) * 100;
      html.push('<div class="skt-gcard"><div class="skt-ghead"><span class="skt-gicon">GPU-H</span><b>Idle GPU-hours recovered</b></div>' +
        gauge(share, null, null, 'ok') +
        '<div class="skt-gval">' + rec + '<small>GPU-hours a week · ≈ ' + money(recMoney) + '</small></div>' +
        '<p class="skt-gwhat">' + data.recovered.length + ' GR1 recommendations applied by their owners</p>' +
        '<p class="skt-gwhy">Allocation measured before and after, not an experiment. Still idle: ' + Math.round(still) + ' GPU-hours a week.</p></div>');
      el.gains.innerHTML = html.join('');
    }

    // ---- tiles
    function renderTiles() {
      var withF = data.gpus.filter(function (g) { return hits(g).length; }).length;
      var run = running(), st = D.stats(run.live.canary, run.live.control);
      var nvmlOnly = data.nodes.filter(function (n) { return !n.dcgm; }).length;
      var improved = data.experiments.filter(function (e) { return e.verdict === 'improved'; });
      var back = data.experiments.filter(function (e) { return e.phase === 'RolledBack'; });
      var waiting = data.experiments.filter(function (e) { return e.phase === 'Proposed' || e.phase === 'AwaitingApproval'; });
      var idleCost = 0; data.gpus.forEach(function (g) { idleCost += D.idleHours(g) * prod(g).price; });
      var tiles = [
        { v: data.gpus.length, l: 'GPUs watched', s: data.nodes.length + ' nodes · ' + nvmlOnly + ' NVML-only (no DCGM)' },
        { v: withF, l: 'With findings', s: 'a detector fires right now', cls: withF ? 'warn' : 'ok', f: 'any' },
        { v: D.fmtPct(st.delta), l: 'Canary energy per token', s: run.name + ', live', cls: st.ci[1] < 0 ? 'ok' : 'warn', live: true },
        { v: improved.length, l: 'Improved', s: improved.map(function (e) { return e.name; }).join(', '), cls: 'ok' },
        { v: back.length, l: 'Rolled back', s: back.map(function (e) { return e.name; }).join(', ') + ': throughput −6.2%, in 34 s', cls: 'bad' },
        { v: money(idleCost), l: 'Idle allocations / week', s: data.gpus.filter(function (g) { return g.idle; }).length + ' GPUs · demo prices', cls: 'warn', f: 'GD1' }
      ];
      el.tiles.innerHTML = tiles.map(function (t) {
        var btn = t.f !== undefined;
        var open = btn ? '<button type="button" class="skt-tile ' + (t.cls || '') + '" data-detector="' + t.f + '" aria-pressed="' + (state.detector === t.f) + '">' : '<div class="skt-tile ' + (t.cls || '') + '">';
        return open + '<b>' + t.v + (t.live ? '<i class="skt-dot" aria-hidden="true"></i>' : '') + '</b><span>' + esc(t.l) + '</span><small>' + esc(t.s) + '</small>' + (btn ? '</button>' : '</div>');
      }).join('');
    }

    // ---- detectors: one panel per detector, GPUs firing and a sparkline of their SM activity
    function renderDetectors() {
      el.detectors.innerHTML = data.detectors.map(function (d) {
        var fire = data.gpus.filter(function (g) { return g.det[d.id] === 'warn' || g.det[d.id] === 'bad'; });
        var na = data.gpus.filter(function (g) { return g.det[d.id] === 'na'; }).length;
        var lv = fire.some(function (g) { return g.det[d.id] === 'bad'; }) ? 'bad' : fire.length ? 'warn' : 'ok';
        var series = [];
        (fire.length ? fire : data.gpus).forEach(function (g) { g.series.sm.forEach(function (v, i) { series[i] = (series[i] || 0) + v; }); });
        series = series.map(function (v) { return v / (fire.length || data.gpus.length); });
        return '<button type="button" class="skt-det ' + lv + '" data-detector="' + d.id + '" aria-pressed="' + (state.detector === d.id) + '">' +
          '<div class="skt-dettop"><span class="skt-chip ' + lv + '">' + d.id + '</span><b>' + esc(d.name) + '</b><em>' + fire.length + ' GPU' + (fire.length === 1 ? '' : 's') + '</em></div>' +
          chart([{ values: series, cls: lv }], 200, 40, { fill: true, min: 10 }) +
          '<small>tier ' + esc(d.tier) + ' · ' + esc(d.action) + (na ? ' · ' + na + ' GPUs: insufficient signal' : '') + '</small></button>';
      }).join('');
    }

    // ---- the running experiment, live
    function renderRunning() {
      var e = running();
      var st = D.stats(e.live.canary, e.live.control), tp = D.stats(e.live.tpsC, e.live.tpsK);
      var elapsed = data.now - e.started;
      var prog = Math.min(100, elapsed / e.minDuration * 100);
      var sig = st.ci[1] < 0, held = tp.ci[0] > -3;
      var cn = node(e.canary[0]), avgC = 0, avgK = 0, nk = 0;
      cn.gpus.forEach(function (g) { avgC += g.power; }); avgC /= cn.gpus.length;
      e.control.forEach(function (n) { node(n).gpus.forEach(function (g) { avgK += g.power; nk++; }); }); avgK /= nk;
      var all = e.live.control.concat(e.live.canary);
      el.running.innerHTML =
        '<h4>Running now <span class="skt-count">' + esc(e.name) + '</span><span class="skt-pill warn">Canary</span></h4>' +
        '<p class="sub">' + esc(e.hypothesis) + '</p>' +
        '<div class="skt-legend2"><span><i class="sw canary"></i>canary ' + esc(e.canary.join(', ')) + ' (560 W)</span>' +
          '<span><i class="sw control"></i>control: ' + e.control.length + ' nodes (630 W)</span><span class="skt-dim">energy per token, J · last 3 min</span></div>' +
        '<div class="skt-chart">' + chart([{ values: e.live.control, cls: 'control' }, { values: e.live.canary, cls: 'canary' }], 600, 150, { grid: true, zero: false }) +
          '<div class="skt-yaxis"><span>' + Math.max.apply(null, all).toFixed(3) + '</span><span>' + Math.min.apply(null, all).toFixed(3) + '</span></div></div>' +
        '<div class="skt-kvs skt-kvs3">' +
          '<div class="skt-kv"><span>Energy per token vs control</span><span><b class="' + (sig ? 'okc' : '') + '">' + D.fmtPct(st.delta) + '</b> · ' + st.canary.toFixed(3) + ' vs ' + st.control.toFixed(3) + ' J</span></div>' +
          '<div class="skt-kv"><span>95% CI (bootstrap)</span><span class="mono">[' + D.fmtPct(st.ci[0]) + ', ' + D.fmtPct(st.ci[1]) + ']' + (sig ? ' · excludes 0' : ' · includes 0') + '</span></div>' +
          '<div class="skt-kv"><span>Tokens/s vs control</span><span><b>' + D.fmtPct(tp.delta) + '</b> <span class="mono">[' + D.fmtPct(tp.ci[0]) + ', ' + D.fmtPct(tp.ci[1]) + ']</span> · ' + (held ? 'within' : 'outside') + ' the 3% bound</span></div>' +
          '<div class="skt-kv"><span>Average power per GPU</span><span class="mono">' + Math.round(avgC) + ' W vs ' + Math.round(avgK) + ' W</span></div>' +
          '<div class="skt-kv"><span>Guard rails</span><span>' + e.live.windows + '/' + e.live.windows + ' windows passed · throughput −3%, p99 TTFT +10%, new XID, new thermal slowdown</span></div>' +
          '<div class="skt-kv"><span>Requests on canary</span><span class="mono">' + e.live.requests.toLocaleString('en-US') + ' (min ' + e.minRequests.toLocaleString('en-US') + ')</span></div>' +
          '<div class="skt-kv"><span>Observation</span><span>' + dur(elapsed) + ' of ' + dur(e.minDuration) + '</span></div>' +
        '</div>' +
        '<div class="skt-progress" role="progressbar" aria-label="Minimum observation time" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(prog) + '"><i style="width:' + prog.toFixed(1) + '%"></i></div>' +
        '<p class="skt-note">Goal <code>efficiency</code>: improved only when the energy per token CI is below 0 <b>and</b> the tokens/s CI stays above −3%. <code>approval: manual</code>: the rollout to the other 3 nodes waits for a person.</p>' +
        '<button type="button" class="skt-linkbtn" data-exp="' + esc(e.name) + '">Experiment details →</button>';
    }

    // ---- events
    function renderEvents() {
      el.evcount.textContent = data.events.length;
      el.events.innerHTML = data.events.slice(0, 14).map(function (ev) {
        var html = '<li class="' + ev.level + (ev.fresh && !reduced ? ' fresh' : '') + '"><i></i><span>' + esc(ev.text) + '</span><time>' + ago(ev.t, data.now) + '</time></li>';
        ev.fresh = false;
        return html;
      }).join('');
    }

    // ---- experiments table
    function goalRow(e) {
      if (!e.slo) return null;
      var area = e.goal === 'efficiency' ? 'energy' : e.goal === 'latency' ? 'latency' : 'throughput';
      for (var i = 0; i < e.slo.length; i++) if (e.slo[i].area === area) return e.slo[i];
      return e.slo[0];
    }
    function result(e) {
      if (e.verdict === 'running') { var st = D.stats(e.live.canary, e.live.control); return '<b>' + D.fmtPct(st.delta) + '</b><small>energy per token · live · CI [' + D.fmtPct(st.ci[0]) + ', ' + D.fmtPct(st.ci[1]) + ']</small>'; }
      if (e.prelim) return '<b>' + D.fmtPct(e.prelim.delta) + '</b><small>' + esc(e.prelim.metric) + ' · preliminary</small>';
      var s = goalRow(e);
      if (!s) return '<b class="skt-dim">–</b><small>not started</small>';
      return '<b>' + D.fmtPct(s.delta) + '</b><small>' + esc(s.metric) + ' · CI [' + D.fmtPct(s.ci[0]) + ', ' + D.fmtPct(s.ci[1]) + ']</small>';
    }
    function renderExps() {
      el.expcount.textContent = data.experiments.length;
      el.exps.innerHTML = data.experiments.map(function (e) {
        var ph = PHASE[e.phase], v = VERDICT[e.verdict];
        return '<button type="button" class="skt-row skt-exp' + (state.open === 'exp:' + e.name ? ' on' : '') + '" data-exp="' + esc(e.name) + '" role="row">' +
          '<span class="c-name"><b>' + esc(e.name) + '</b><small>pool ' + esc(e.pool) + ' · ' + e.detector + ' · goal ' + esc(e.goal) + '</small></span>' +
          '<span class="c-change mono">' + e.changes.map(function (c) { return '<span>' + esc(c[0].replace(/^nvml:\{gpu: all\}\//, '')) + ' ' + esc(c[1]) + ' → <b>' + esc(c[2]) + '</b></span>'; }).join('') + '</span>' +
          '<span><span class="skt-pill ' + ph[0] + '">' + ph[1] + '</span></span>' +
          '<span class="c-p99">' + result(e) + '</span>' +
          '<span><span class="skt-pill ' + v[0] + '">' + v[1] + '</span></span></button>';
      }).join('');
    }

    // ---- GPU pool
    function chipsOf(g, all) {
      return data.detectors.map(function (d) {
        var l = g.det[d.id];
        if (!all && (l === 'ok' || (l === 'na' && state.detector !== d.id))) return '';
        return '<i class="skt-chip ' + l + '" title="' + d.id + ' ' + esc(d.name) + ': ' + LEVEL_TXT[l] + '">' + d.id + '</i>';
      }).join('');
    }
    function gpuTile(g) {
      var w = worst(g), pr = Math.min(100, g.power / g.limit * 100);
      var applied = g.applied.length ? (g.clocks ? g.clocks + ' MHz' : g.limit + ' W') : '';
      return '<button type="button" class="sktg-gpu ' + w + (state.open === 'gpu:' + g.id ? ' on' : '') + (g.gated ? ' gated' : '') + '" data-gpu="' + esc(g.id) + '" title="' + esc(g.id) + ' · ' + esc(prod(g).name) + (g.pod ? ' · ' + esc(g.pod) : ' · not allocated') + '">' +
        '<span class="t"><b>GPU ' + g.index + '</b><span>' + (g.pod ? Math.round(g.sm) + '% SM' : 'free') + '</span></span>' +
        '<span class="bar" aria-hidden="true"><i style="width:' + pr.toFixed(0) + '%"></i></span>' +
        '<span class="p">' + Math.round(g.power) + '/' + g.limit + ' W · ' + Math.round(g.temp) + ' °C' + '</span>' +
        '<span class="chips">' + chipsOf(g, false) + (g.gated ? '<i class="sktg-gate">gated</i>' : '') + (applied && !hits(g).length ? '<i class="sktg-applied" title="applied by the module">' + esc(applied) + '</i>' : '') + '</span>' +
        '</button>';
    }
    function renderPools() {
      var shown = 0;
      var html = data.pools.map(function (p) {
        if (state.pool && state.pool !== p.name) return '';
        var pol = policy(p.name), pr = data.products[p.product];
        var nodes = data.nodes.filter(function (n) { return n.pool === p.name; }).map(function (n) {
          var gs = n.gpus.filter(matches);
          if (!gs.length) return '';
          shown += gs.length;
          return '<div class="sktg-node"><div class="sktg-nhead"><b class="mono">' + esc(n.name) + '</b>' +
            (n.role ? '<span class="skt-tag">' + n.role + '</span>' : '') +
            '<small>' + esc(n.zone) + ' · driver ' + esc(n.driver) + ' · ' + (n.dcgm ? 'DCGM + NVML' : 'NVML only') + '</small></div>' +
            '<div class="sktg-gpus">' + gs.map(gpuTile).join('') + '</div></div>';
        }).join('');
        if (!nodes) return '';
        return '<div class="sktg-pool"><div class="sktg-phead"><b>' + esc(p.name) + '</b>' +
          '<span class="skt-pill mode">' + esc(pr.short) + ' · ' + p.nodes + '×' + p.gpus + '</span>' +
          '<span class="skt-pill ' + MODE[p.mode] + '">' + esc(p.mode) + '</span>' +
          (pol.goal ? '<span class="skt-tag">goal ' + esc(pol.goal) + '</span>' : '<span class="skt-tag">observe only</span>') +
          '<small>' + esc(p.workload) + (pol.allow.length ? ' · allows ' + pol.allow.map(function (k) { return k.replace(/^nvml:\{gpu: all\}\//, ''); }).join(', ') : '') + '</small></div>' +
          '<div class="sktg-nodes">' + nodes + '</div></div>';
      }).join('');
      el.pools.innerHTML = html || '<p class="skt-empty">No GPU matches. <button type="button" class="skt-linkbtn" data-act="clear">Clear the filters</button></p>';
      el.count.textContent = shown === data.gpus.length ? data.gpus.length + ' GPUs' : shown + ' of ' + data.gpus.length + ' GPUs';
    }
    function renderFilters() {
      el.q.value = state.q; el.pool.value = state.pool; el.detector.value = state.detector;
    }

    // ---- idle allocations (GR1)
    function migFit(g) {
      var p = prod(g), peak = p.mem * g.idle.memPeak / 100;
      if (!p.mig) return 'time-slicing or MPS with another pod; or a smaller GPU type';
      var prof = peak <= 10 ? '1g.10gb' : peak <= 20 ? '2g.20gb' : peak <= 40 ? '3g.40gb' : '4g.40gb';
      return 'MIG ' + prof + ' (peak ' + peak.toFixed(1) + ' GB), or time-slicing';
    }
    function renderIdle() {
      var rows = data.gpus.filter(function (g) { return g.idle; }).map(function (g) { return { g: g, h: D.idleHours(g), usd: D.idleHours(g) * prod(g).price }; });
      rows.sort(function (a, b) { return b.usd - a.usd; });
      var sumH = 0, sumU = 0; rows.forEach(function (x) { sumH += x.h; sumU += x.usd; });
      el.idlecount.textContent = rows.length + ' GPUs · ' + money(sumU) + ' / week';
      el.idle.innerHTML = '<table class="skt-table"><thead><tr><th>Pod</th><th>GPU</th><th>SM active</th><th>Memory peak</th><th>Idle GPU-h / week</th><th>Price / GPU-h</th><th>Cost / week</th><th>Recommendation (GR1)</th></tr></thead><tbody>' +
        rows.map(function (x) {
          var g = x.g;
          return '<tr><td class="mono">' + esc(g.ns) + '/' + esc(g.pod) + '</td>' +
            '<td><button type="button" class="skt-linkbtn" data-gpu="' + esc(g.id) + '">' + esc(g.id) + '</button><br><span class="skt-dim">' + esc(prod(g).short) + '</span></td>' +
            '<td class="mono">' + Math.round(g.sm) + '%</td><td class="mono">' + g.idle.memPeak + '%</td>' +
            '<td class="mono">' + x.h.toFixed(0) + '</td><td class="mono">$' + prod(g).price.toFixed(2) + '</td>' +
            '<td class="mono"><b>' + money(x.usd) + '</b></td><td class="why">' + esc(migFit(g)) + '</td></tr>';
        }).join('') +
        '<tr class="sktg-sum"><td colspan="4"><b>Total</b></td><td class="mono"><b>' + sumH.toFixed(0) + '</b></td><td></td><td class="mono"><b>' + money(sumU) + '</b></td><td class="why skt-dim">recommend-only: the owner decides</td></tr>' +
        '</tbody></table>';
      el.prices.innerHTML = 'Demo price list, USD per GPU-hour (made up): ' + Object.keys(data.products).map(function (k) { var p = data.products[k]; return esc(p.short) + ' $' + p.price.toFixed(2); }).join(' · ') +
        '. In the module the prices come from the ConfigMap <code>skt-gpu-prices</code> that you fill per product or instance type.';
    }

    // ---- health
    function renderHealth() {
      var rows = [];
      data.gpus.forEach(function (g) {
        g.xid.forEach(function (x) {
          rows.push({ g: g, lv: x.kind === 'hardware' ? 'bad' : 'warn', what: 'XID ' + x.code + ' · ' + x.text, cls: x.kind, t: ago(x.t, data.now),
            eff: x.kind === 'hardware' ? 'health gate: no writes, never canary or control' : 'reported to the pod owner; no gate' });
        });
        if (g.remapPending) rows.push({ g: g, lv: 'bad', what: 'Row remapping pending', cls: 'hardware', t: 'now', eff: 'gated until a GPU reset by the node owner (the module never resets a GPU)' });
        if (g.pcie !== prod(g).pcie) rows.push({ g: g, lv: 'bad', what: 'PCIe link ' + g.pcie + ' of ' + prod(g).pcie + ' under load · ' + g.replays.toLocaleString('en-US') + ' replays', cls: 'hardware', t: '4 h ago', eff: 'report: reseat or replace; excluded from experiments' });
        if (g.thermal) rows.push({ g: g, lv: 'warn', what: 'Thermal slowdown ' + g.thermal + '% of busy time · ' + Math.round(g.temp) + ' °C', cls: 'cooling', t: 'live', eff: 'report: cooling or placement; train-thermal-1 awaits approval' });
      });
      var gated = data.gpus.filter(function (g) { return g.gated; }).length;
      el.healthcount.textContent = rows.length + ' findings · ' + gated + ' GPUs gated';
      el.health.innerHTML = '<table class="skt-table"><thead><tr><th></th><th>GPU</th><th>Finding</th><th>Class</th><th>Since</th><th>What the module does</th></tr></thead><tbody>' +
        rows.map(function (x) {
          return '<tr><td><i class="skt-chip ' + x.lv + '">' + (x.what.indexOf('PCIe') === 0 ? 'GD6' : x.what.indexOf('Thermal') === 0 ? 'GD3' : 'GD8') + '</i></td>' +
            '<td><button type="button" class="skt-linkbtn" data-gpu="' + esc(x.g.id) + '">' + esc(x.g.id) + '</button></td>' +
            '<td>' + esc(x.what) + '</td><td>' + esc(x.cls) + '</td><td class="mono">' + esc(x.t) + '</td><td class="why">' + esc(x.eff) + '</td></tr>';
        }).join('') + '</tbody></table>';
    }

    // ---- drawer
    function kv(rows) {
      return '<div class="skt-kvs">' + rows.map(function (r) {
        return '<div class="skt-kv"><span>' + esc(r[0]) + '</span><span' + (r[2] ? ' class="mono"' : '') + '>' + r[1] + '</span></div>';
      }).join('') + '</div>';
    }
    function drawerHead(kicker, title, tags) {
      return '<div class="skt-dhead"><div><div class="skt-dkicker mono">' + kicker + '</div><h3>' + esc(title) + '</h3>' +
        '<div class="skt-dtags">' + tags + '</div></div>' +
        '<button type="button" class="skt-close" data-act="close" aria-label="Close the details">' + ICON_CLOSE + '</button></div>';
    }
    function gpuDets(g) {
      return '<div class="skt-ndets">' + data.detectors.map(function (d) {
        var l = g.det[d.id];
        return '<div class="skt-ndet ' + (l === 'na' ? 'wait' : l) + '"><div><span class="skt-chip ' + l + '">' + d.id + '</span><b>' + esc(d.name) + '</b><em>' + esc(LEVEL_TXT[l].split(' (')[0]) + '</em></div>' +
          '<small>' + esc(d.what) + '</small></div>';
      }).join('') + '</div>';
    }
    function gpuBody(g) {
      var p = prod(g), n = node(g.node), pol = policy(g.pool);
      var live = '<section><h5>Live readings</h5><div class="sktg-live">' +
        '<div><span>SM active</span><b data-live="sm">' + Math.round(g.sm) + '%</b>' + chart([{ values: g.series.sm, cls: 'ok' }], 200, 34, { fill: true, min: 10 }) + '</div>' +
        '<div><span>Power / limit</span><b data-live="power">' + Math.round(g.power) + ' / ' + g.limit + ' W</b>' + chart([{ values: g.series.power, cls: 'warn' }], 200, 34, { fill: true, min: 50 }) + '</div>' +
        '</div>' + kv([
          ['SM clock', '<span data-live="clock">' + Math.round(g.clock) + ' MHz</span>' + (g.clocks ? ' · locked at ' + g.clocks + ' MHz' : ' · not locked'), true],
          ['Temperature', '<span data-live="temp">' + Math.round(g.temp) + ' °C</span>', true],
          ['Memory used', (g.memGB).toFixed(1) + ' of ' + p.mem + ' GB', true],
          ['PCIe link', esc(g.pcie) + ' (max ' + esc(p.pcie) + ')' + (g.replays ? ' · ' + g.replays.toLocaleString('en-US') + ' replays' : ''), true]
        ]) + '</section>';
      var dets = '<section><h5>Detectors GD1–GD9 · live</h5>' + gpuDets(g) + '</section>';
      var applied = '<section><h5>Applied by the module</h5>' + (g.applied.length ?
        '<div class="skt-tablewrap"><table class="skt-table"><thead><tr><th>Key</th><th>Original (snapshot)</th><th>Now</th><th>Experiment</th></tr></thead><tbody>' +
        g.applied.map(function (a) { return '<tr><td class="mono">' + esc(a.key) + '</td><td class="mono">' + esc(a.from) + '</td><td class="mono"><b>' + esc(a.to) + '</b></td><td><button type="button" class="skt-linkbtn" data-exp="' + esc(a.experiment) + '">' + esc(a.experiment) + '</button></td></tr>'; }).join('') +
        '</tbody></table></div>' : '<p>Nothing: power limit and clocks are at the driver defaults.</p>') + '</section>';
      var health = '<section><h5>Health</h5>' + (g.xid.length || g.remapPending || g.gated ?
        kv([['XID', g.xid.length ? g.xid.map(function (x) { return 'XID ' + x.code + ' (' + x.kind + ') · ' + esc(x.text) + ' · ' + ago(x.t, data.now); }).join('<br>') : 'none'],
          ['Row remapping', g.remapPending ? '<b class="skt-badline">pending</b>' : 'none'],
          ['Health gate', g.gated ? '<b class="skt-badline">on</b>: no writes, never canary or control' : 'off']]) :
        '<p class="skt-okline">No XID in 24 h, no row remapping pending, link at its maximum. Eligible for experiments.</p>') + '</section>';
      var meta = '<section><h5>NodeTuningState.status.gpu</h5>' + kv([
        ['Product', esc(p.name) + ' · ' + esc(p.arch), false],
        ['UUID', esc(g.uuid), true],
        ['Allocated to', g.pod ? esc(g.ns) + '/' + esc(g.pod) + ' (PodResources)' : '<span class="skt-dim">not allocated</span>'],
        ['Power limit range', p.floorW + '–' + p.defaultW + ' W · hard bounds: 0.6 × default to the default', true],
        ['Pool · policy', esc(g.pool) + ' · TuningPolicy <b>' + esc(pol.name) + '</b> (' + esc(pol.mode) + (pol.goal ? ', goal ' + esc(pol.goal) : '') + ')'],
        ['Driver · CUDA', esc(n.driver) + ' · ' + esc(n.cuda) + ' · ' + (n.dcgm ? 'DCGM exporter present' : 'NVML only'), true],
        ['Snapshot', 'sha256:' + esc(n.snapshot) + '… · /var/lib/skt/gpu-state.json', true]
      ]) + '<pre class="skt-cmd"><span class="p">$</span> kubectl get nodetuningstate ' + esc(g.node) + ' -o yaml</pre></section>';
      return live + dets + applied + health + meta;
    }
    function expBody(e) {
      var out = '<section><h5>Hypothesis</h5><p>' + esc(e.hypothesis) + '</p>' +
        '<div class="skt-tablewrap"><table class="skt-table"><thead><tr><th>Key</th><th>From</th><th>To</th><th>Note</th></tr></thead><tbody>' +
        e.changes.map(function (c) { return '<tr><td class="mono">' + esc(c[0]) + '</td><td class="mono">' + esc(c[1]) + '</td><td class="mono"><b>' + esc(c[2]) + '</b></td><td>' + esc(c[3]) + '</td></tr>'; }).join('') +
        '</tbody></table></div></section>';
      var goalTxt = { efficiency: 'improved when the energy per unit CI is below 0 and the throughput CI stays above −3%',
        latency: 'improved when the p99 latency CI is below 0; throughput loss over 3% rolls back',
        throughput: 'improved when the throughput CI is above 0; p99 and errors are guard rails' }[e.goal];
      out += '<section><h5>Groups and goal</h5>' + kv([
        ['Goal', '<code>' + esc(e.goal) + '</code>: ' + esc(goalTxt)],
        ['Canary', e.canary.map(esc).join(', '), true], ['Control', e.control.map(esc).join(', '), true],
        ['Started', e.started ? ago(e.started, data.now) : '<span class="skt-dim">not yet</span>'],
        ['Finished', e.finished ? ago(e.finished, data.now) + ' · after ' + dur(e.finished - e.started) : '<span class="skt-dim">–</span>']
      ]) + '</section>';
      if (e.verdict === 'running') {
        var st = D.stats(e.live.canary, e.live.control), tp = D.stats(e.live.tpsC, e.live.tpsK);
        out += '<section><h5>Live result</h5>' + kv([
          ['Energy per token', '<b data-live="delta">' + D.fmtPct(st.delta) + '</b>'],
          ['95% CI', '<span data-live="ci">[' + D.fmtPct(st.ci[0]) + ', ' + D.fmtPct(st.ci[1]) + ']</span>', true],
          ['Tokens/s', '<span data-live="tps">' + D.fmtPct(tp.delta) + ' [' + D.fmtPct(tp.ci[0]) + ', ' + D.fmtPct(tp.ci[1]) + ']</span>', true],
          ['Windows passed', '<span data-live="windows">' + e.live.windows + '</span>'],
          ['Requests on canary', '<span data-live="req">' + e.live.requests.toLocaleString('en-US') + '</span>', true]
        ]) + '</section>';
      }
      if (e.prelim) out += '<section><h5>Preliminary</h5>' + kv([[e.prelim.metric, D.fmtPct(e.prelim.delta) + ' <span class="mono">[' + D.fmtPct(e.prelim.ci[0]) + ', ' + D.fmtPct(e.prelim.ci[1]) + ']</span> · not a verdict yet']]) + '</section>';
      if (e.slo) {
        out += '<section><h5>Canary vs control</h5><div class="skt-tablewrap"><table class="skt-table"><thead><tr><th>Metric</th><th>Control</th><th>Canary</th><th>Δ</th><th>95% CI</th><th></th></tr></thead><tbody>' +
          e.slo.map(function (s) {
            return '<tr><td>' + esc(s.metric) + '</td><td class="mono">' + esc(s.control) + '</td><td class="mono">' + esc(s.canary) + '</td><td class="mono"><b>' + D.fmtPct(s.delta) + '</b></td><td class="mono">[' + D.fmtPct(s.ci[0]) + ', ' + D.fmtPct(s.ci[1]) + ']</td><td class="why">' + esc(s.bound || (s.cost ? 'the cost, reported' : '')) + '</td></tr>';
          }).join('') + '</tbody></table></div>' + (e.power ? '<p class="skt-note">Average power: ' + esc(e.power) + '.</p>' : '') + '</section>';
      }
      if (e.rollback) out += '<section><h5>Rollback</h5><p class="skt-badline">' + esc(e.rollback) + '</p></section>';
      if (e.note) out += '<section><h5>Note</h5><p>' + esc(e.note) + '</p></section>';
      if (e.phase === 'AwaitingApproval') out += '<section><h5>Approve</h5><p>The policy says <code>approval: manual</code>. A person starts it:</p>' +
        '<pre class="skt-cmd"><span class="p">$</span> kubectl annotate tuningexperiment ' + esc(e.name) + ' skt.hypersurgery.dev/approved=true</pre></section>';
      out += '<section><h5>In the cluster</h5><pre class="skt-cmd"><span class="p">$</span> kubectl get tuningexperiment ' + esc(e.name) + ' -o yaml</pre></section>';
      return out;
    }

    function openDetail(kind, name, push) {
      var html;
      if (kind === 'gpu') {
        var g = gpu(name); if (!g) return;
        var pol = policy(g.pool), w = worst(g);
        html = drawerHead('GPU ' + g.index + ' of ' + esc(g.node) + ' · ' + esc(prod(g).name), name,
          '<span class="skt-pill mode">pool ' + esc(g.pool) + '</span><span class="skt-pill ' + MODE[pol.mode] + '">' + esc(pol.mode) + '</span>' +
          '<span class="skt-pill ' + (w === 'ok' ? 'ok' : w) + '">' + (w === 'ok' ? 'no findings' : hits(g).length + ' finding' + (hits(g).length > 1 ? 's' : '')) + '</span>' +
          (node(g.node).role ? '<span class="skt-tag">' + node(g.node).role + '</span>' : '') + (g.gated ? '<span class="skt-tag">health gate</span>' : '')) +
          '<div class="skt-dbody">' + gpuBody(g) + '</div>';
      } else {
        var e = exp(name); if (!e) return;
        var ph = PHASE[e.phase], v = VERDICT[e.verdict];
        html = drawerHead('TuningExperiment ' + esc(name) + ' · pool ' + esc(e.pool), name,
          '<span class="skt-pill ' + ph[0] + '">' + ph[1] + '</span><span class="skt-pill ' + v[0] + '">' + v[1] + '</span><span class="skt-tag">detector ' + esc(e.detector) + '</span>') +
          '<div class="skt-dbody">' + expBody(e) + '</div>';
      }
      state.open = kind + ':' + name;
      el.drawer.innerHTML = html;
      el.drawer.hidden = false; el.back.hidden = false;
      renderExps(); renderPools();
      if (push !== false) {
        try { history.replaceState(null, '', location.pathname + location.search + '#' + kind + '=' + encodeURIComponent(name)); } catch (er) { /* file: */ }
      }
      var btn = el.drawer.querySelector('[data-act="close"]');
      if (btn && push !== false) btn.focus({ preventScroll: true });
      el.drawer.scrollTop = 0;
    }
    function closeDetail() {
      if (!state.open) return;
      var kind = state.open.split(':')[0], name = state.open.slice(kind.length + 1);
      state.open = null;
      el.drawer.hidden = true; el.back.hidden = true;
      renderExps(); renderPools();
      if (hashArg('gpu') || hashArg('exp')) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* file: */ } }
      var row = container.querySelector('[data-' + kind + '="' + (global.CSS && CSS.escape ? CSS.escape(name) : name) + '"]');
      if (row) row.focus({ preventScroll: true });
    }
    // Keep the open drawer's live numbers current without re-rendering it (focus and scroll stay).
    function refreshDrawer() {
      if (!state.open) return;
      var kind = state.open.split(':')[0], name = state.open.slice(kind.length + 1);
      var set = function (k, v) { var x = el.drawer.querySelector('[data-live="' + k + '"]'); if (x) x.textContent = v; };
      if (kind === 'gpu') {
        var g = gpu(name);
        set('sm', Math.round(g.sm) + '%'); set('power', Math.round(g.power) + ' / ' + g.limit + ' W');
        set('clock', Math.round(g.clock) + ' MHz'); set('temp', Math.round(g.temp) + ' °C');
        var lv = el.drawer.querySelector('.sktg-live');
        if (lv) {
          var sp = lv.querySelectorAll('.skt-spark');
          if (sp[0]) sp[0].outerHTML = chart([{ values: g.series.sm, cls: 'ok' }], 200, 34, { fill: true, min: 10 });
          if (sp[1]) sp[1].outerHTML = chart([{ values: g.series.power, cls: 'warn' }], 200, 34, { fill: true, min: 50 });
        }
      } else {
        var e = exp(name);
        if (e.verdict !== 'running') return;
        var st = D.stats(e.live.canary, e.live.control), tp = D.stats(e.live.tpsC, e.live.tpsK);
        set('delta', D.fmtPct(st.delta)); set('ci', '[' + D.fmtPct(st.ci[0]) + ', ' + D.fmtPct(st.ci[1]) + ']');
        set('tps', D.fmtPct(tp.delta) + ' [' + D.fmtPct(tp.ci[0]) + ', ' + D.fmtPct(tp.ci[1]) + ']');
        set('windows', e.live.windows); set('req', e.live.requests.toLocaleString('en-US'));
      }
    }

    // ---- events from the user
    el.drawer.addEventListener('click', function (e) {
      if (e.target.closest('[data-act="close"]')) { closeDetail(); return; }
      var x = e.target.closest('[data-exp]'); if (x) openDetail('exp', x.getAttribute('data-exp'));
    });
    el.back.addEventListener('click', closeDetail);
    container.addEventListener('click', function (e) {
      if (el.drawer.contains(e.target)) return;
      var g = e.target.closest('[data-gpu]'); if (g) { openDetail('gpu', g.getAttribute('data-gpu')); return; }
      var x = e.target.closest('[data-exp]'); if (x) { openDetail('exp', x.getAttribute('data-exp')); return; }
      var d = e.target.closest('[data-detector]');
      if (d) { var v = d.getAttribute('data-detector'); state.detector = state.detector === v ? '' : v; renderAll(); return; }
      if (e.target.closest('[data-act="clear"]')) { state.q = state.pool = state.detector = ''; renderAll(); }
    });
    el.q.addEventListener('input', function () { state.q = el.q.value; renderPools(); });
    el.pool.addEventListener('change', function () { state.pool = el.pool.value; renderAll(); });
    el.detector.addEventListener('change', function () { state.detector = el.detector.value; renderAll(); });
    el.clear.addEventListener('click', function () { state.q = state.pool = state.detector = ''; renderAll(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && state.open) { e.stopPropagation(); closeDetail(); } }, true);
    global.addEventListener('hashchange', function () {
      var g = hashArg('gpu'), x = hashArg('exp');
      if (g && state.open !== 'gpu:' + g) openDetail('gpu', g, false);
      else if (x && state.open !== 'exp:' + x) openDetail('exp', x, false);
      else if (!g && !x && state.open) closeDetail();
    });

    function setLive(on) {
      state.paused = !on;
      el.live.setAttribute('aria-pressed', String(on));
      el.live.querySelector('span').textContent = on ? 'Live' : 'Paused';
      container.classList.toggle('skt-paused', !on);
    }
    el.live.addEventListener('click', function () { setLive(state.paused); });
    setLive(!state.paused);

    function renderAll() { renderGains(); renderTiles(); renderDetectors(); renderRunning(); renderEvents(); renderExps(); renderFilters(); renderPools(); renderIdle(); renderHealth(); }

    // The live loop: one tick every 2 s while visible and not paused. The GPU pool re-renders every
    // third tick only, and not while the pointer is over it, so it does not jump under a click.
    var hover = false, timer = null;
    el.pools.addEventListener('pointerenter', function () { hover = true; });
    el.pools.addEventListener('pointerleave', function () { hover = false; });
    function step() {
      if (state.paused || document.hidden || !container.isConnected || container.offsetParent === null) return;
      D.tick(data);
      renderGains(); renderTiles(); renderDetectors(); renderRunning(); renderEvents();
      if (data.tickCount % 3 === 0) { renderExps(); renderHealth(); if (!hover) renderPools(); }
      refreshDrawer();
    }
    timer = setInterval(step, TICK_MS);

    renderAll();
    var first = hashArg('gpu') ? ['gpu', hashArg('gpu')] : hashArg('exp') ? ['exp', hashArg('exp')] : null;
    if (first) openDetail(first[0], first[1], false);

    return {
      isDetailOpen: function () { return !!state.open; }, closeDetail: closeDetail,
      openGpu: function (n) { openDetail('gpu', n); }, openExperiment: function (n) { openDetail('exp', n); },
      stop: function () { clearInterval(timer); }
    };
  }

  global.SktGpuDashboard = { mount: mount };
})(window);
