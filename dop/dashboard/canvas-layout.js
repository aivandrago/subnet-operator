// dop · Canvas: the layout model (SPEC §11.4). Pure: dop's data in, one territory out, the same data always gives the
// same map. No DOM, no fetch, no clock: the browser (canvas.js) and the unit tests (canvas-layout.test.ts) both use it.
//   teams (Knowledge OrgUnits)  -> districts, their services -> buildings inside them
//   clusters, worker pools, learned hosts/clusters -> infrastructure areas below, their nodes as small tiles
//   sources -> pipes entering from the left edge into the dop core, coloured by their state
//   what needs a person -> numbered pins on the exact service (on the core when no service is known)
//   running jobs and agents -> named cursors on the service they work on
// World units are CSS pixels at zoom 1.
(() => {
  'use strict';
  const BW = 156, BH = 66, GAP = 14, PAD = 16, HEAD = 34; // a building, the gap between, a district's padding and title band
  const ROW = 1640;     // a row of districts wraps after this width
  const X0 = 460;       // the territory starts right of the core
  const CORE_X = 320, CORE_R = 54;
  const SRC_GAP = 32;   // vertical distance of two pipes
  const HUES = ['plat', 'store', 'pay', 'amber', 'rose', 'green', 'sky', 'sand'];
  const RANK = { crit: 3, warn: 2, ok: 1, idle: 0 };
  const worst = (a, b) => (RANK[a] >= RANK[b] ? a : b);
  const byName = (a, b) => String(a).localeCompare(String(b));

  /** A short stable hash (FNV-1a), for the hue of a team and the drift of a cursor. */
  function hash(s) {
    let x = 2166136261;
    for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
    return x >>> 0;
  }

  /** The source states of the Sources page in three pipe colours: flowing ok, silent/paused/never amber or quiet, failing red. */
  const PIPE = { flowing: 'ok', silent: 'warn', failing: 'crit', paused: 'off', never: 'off' };

  /**
   * @param {object} d
   *   nodes, edges: GET /api/knowledge/map (may be empty)
   *   clusters:     GET /api/fleet/clusters .clusters
   *   pools:        GET /api/workers .pools
   *   sources:      [{ name, kind, type, state }]  (state as on Sources: flowing | silent | failing | paused | never)
   *   needs:        [{ id, kind, title, service?, task?, step?, tier?, env?, since? }]  in the order to number them
   *   agents:       [{ id, label, service?, task?, step?, kind? }]
   */
  function build(d) {
    const nodes = d.nodes || [];
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const services = nodes.filter((n) => n.kind === 'service');
    const svcNames = new Set(services.map((s) => s.name));
    const needs = (d.needs || []).map((x, i) => ({ ...x, n: i + 1, service: x.service && svcNames.has(x.service) ? x.service : null }));
    const agents = (d.agents || []).map((x) => ({ ...x, service: x.service && svcNames.has(x.service) ? x.service : null }));

    // a service's team: its `team` field (a team node's name), else its parent in the tree when that is a team
    const teamOf = (s) => {
      if (s.team) { const t = nodes.find((n) => n.kind === 'team' && (n.name === s.team || n.id === s.team)); if (t) return t; }
      const p = s.parent ? byId.get(s.parent) : null;
      return p && p.kind === 'team' ? p : null;
    };
    const deptOf = (t) => { let p = t && t.parent ? byId.get(t.parent) : null; while (p && p.kind !== 'department' && p.kind !== 'company') p = p.parent ? byId.get(p.parent) : null; return p && p.kind === 'department' ? p : null; };

    // ---- districts: one per team that has services (and one for services of no team), in department order
    const groups = new Map();
    for (const s of services) {
      const t = teamOf(s);
      const key = t ? t.id : 'team:none';
      if (!groups.has(key)) groups.set(key, { team: t, list: [] });
      groups.get(key).list.push(s);
    }
    const order = [...groups.values()].sort((a, b) => {
      const da = a.team ? (deptOf(a.team) || {}).title || '' : '\uffff', db = b.team ? (deptOf(b.team) || {}).title || '' : '\uffff';
      return byName(da, db) || byName(a.team ? a.team.title || a.team.name : '\uffff', b.team ? b.team.title || b.team.name : '\uffff');
    });
    const needsOn = (name) => needs.filter((x) => x.service === name);
    const health = (s) => {
      const on = needsOn(s.name);
      if (on.some((x) => x.kind === 'blocked')) return 'crit';
      if (on.length) return 'warn';
      return s.used && (s.used.calls7 || s.used.tasks30) ? 'ok' : 'idle';
    };

    const districts = [], buildings = [];
    let x = X0, y = 0, rowH = 0, hueN = 0;
    for (const g of order) {
      const list = g.list.slice().sort((a, b) => byName(a.title || a.name, b.title || b.name));
      const cols = Math.max(1, Math.min(6, Math.ceil(Math.sqrt(list.length * 1.4))));
      const rows = Math.ceil(list.length / cols);
      const w = PAD * 2 + cols * BW + (cols - 1) * GAP;
      const h = HEAD + PAD + rows * BH + (rows - 1) * GAP;
      if (x > X0 && x + w > X0 + ROW) { x = X0; y += rowH + 40; rowH = 0; }
      const id = g.team ? `district:${g.team.name}` : 'district:none';
      const dept = g.team ? deptOf(g.team) : null;
      const hue = g.team ? HUES[hueN++ % HUES.length] : 'none';
      const dist = { id, team: g.team ? g.team.name : null, label: g.team ? g.team.title || g.team.name : 'No team', sub: dept ? dept.title || dept.name : '', hue, x, y, w, h, health: 'idle', services: [] };
      list.forEach((s, i) => {
        const bx = x + PAD + (i % cols) * (BW + GAP), by = y + HEAD + Math.floor(i / cols) * (BH + GAP);
        const b = {
          id: `svc:${s.name}`, name: s.name, title: s.title || s.name, district: id, hue, x: bx, y: by, w: BW, h: BH, health: health(s),
          facts: (s.total && s.total.confirmed) || 0, review: (s.total && s.total.proposed) || 0, top: s.top || [],
          deps: (s.dependsOn || []).map((x) => (typeof x === 'string' ? x : x.name)).filter((n) => svcNames.has(n) && n !== s.name),
          used: s.used || null, description: s.description || null, learned: !!s.learned, owners: (s.owners || []).filter((o) => typeof o === 'string' && o),
        };
        buildings.push(b);
        dist.services.push(b.id);
        dist.health = worst(dist.health, b.health);
      });
      districts.push(dist);
      x += w + 40; rowH = Math.max(rowH, h);
    }
    let bottom = districts.length ? y + rowH : 0;

    // ---- infrastructure areas: dop's clusters, the worker pools, clusters and hosts the knowledge learned
    const areas = [];
    const AREA_NODE_W = 112, AREA_NODE_H = 34;
    const addArea = (id, label, kind, state, list, note) => {
      const ns = list.slice(0, 24);
      const cols = Math.max(2, Math.min(4, Math.ceil(Math.sqrt(ns.length || 1))));
      const rows = Math.max(1, Math.ceil(ns.length / cols));
      areas.push({ id, label, kind, state, note: note || '', w: PAD * 2 + cols * AREA_NODE_W + (cols - 1) * 8, h: HEAD + PAD + rows * AREA_NODE_H + (rows - 1) * 8,
        nodes: ns.map((n, i) => ({ name: n.name, state: n.state, col: i % cols, row: Math.floor(i / cols) })), more: Math.max(0, list.length - ns.length) });
    };
    const CL = { ok: 'ok', attention: 'warn', fault: 'crit', unread: 'off' };
    const NODE = (s) => (s === 'error' ? 'crit' : s === 'symptom' || s === 'silent' ? 'warn' : s ? 'ok' : 'off');
    for (const c of (d.clusters || []).slice().sort((a, b) => (a.name === 'own' ? -1 : b.name === 'own' ? 1 : byName(a.name, b.name)))) {
      addArea(`cluster:${c.name}`, c.title || c.name, 'cluster', CL[c.state] || 'off', (c.nodes || []).map((n) => ({ name: n.name, state: NODE(n.state) })), c.why);
    }
    for (const p of (d.pools || []).slice().sort((a, b) => byName(a.name, b.name))) {
      addArea(`pool:${p.name}`, p.name, 'pool', !p.link || !p.link.ok ? 'crit' : p.capacity && !p.capacity.accept ? 'warn' : 'ok',
        (p.nodes || []).map((n) => ({ name: n.name, state: n.ready ? 'ok' : 'crit' })), p.link && !p.link.ok ? (p.link.error || 'link down') : `${p.used || 0} of ${p.max || 0} tasks`);
    }
    const learnedInfra = nodes.filter((n) => (n.kind === 'cluster' || n.kind === 'host') && !areas.some((a) => a.label === (n.title || n.name)));
    if (learnedInfra.length) addArea('known:infra', 'Known hosts and clusters', 'known', 'off', learnedInfra.map((n) => ({ name: n.title || n.name, state: 'off' })), 'from the knowledge');
    // in rows below the districts
    let ax = X0, ay = bottom + (districts.length ? 70 : 0), aRow = 0;
    for (const a of areas) {
      if (ax > X0 && ax + a.w > X0 + ROW) { ax = X0; ay += aRow + 30; aRow = 0; }
      a.x = ax; a.y = ay;
      for (const n of a.nodes) { n.x = ax + PAD + n.col * (AREA_NODE_W + 8); n.y = ay + HEAD + n.row * (AREA_NODE_H + 8); n.w = AREA_NODE_W; n.h = AREA_NODE_H; delete n.col; delete n.row; }
      ax += a.w + 30; aRow = Math.max(aRow, a.h);
    }
    if (areas.length) bottom = ay + aRow;

    // ---- the core and the source pipes, centred on the territory's height
    const midY = Math.max(140, bottom / 2);
    const core = { x: CORE_X, y: midY, r: CORE_R };
    const srcs = (d.sources || []).slice();
    const top0 = midY - ((srcs.length - 1) * SRC_GAP) / 2;
    const pipes = srcs.map((s, i) => {
      const py = top0 + i * SRC_GAP, x0 = 190;
      return { id: `source:${s.kind || 'Source'}:${s.name}`, name: s.name, kind: s.kind || 'Source', type: s.type || '', state: s.state || 'never', tone: PIPE[s.state] || 'off', x: 16, y: py - 13, w: 170, h: 26,
        path: `M${x0} ${py.toFixed(1)} C${x0 + 70} ${py.toFixed(1)} ${CORE_X - CORE_R - 70} ${midY.toFixed(1)} ${CORE_X - CORE_R} ${midY.toFixed(1)}` };
    });

    // ---- wires: a service's dependsOn, building edge to building edge
    const bAt = new Map(buildings.map((b) => [b.name, b]));
    const wires = [];
    for (const b of buildings) for (const t of b.deps) {
      const o = bAt.get(t);
      const ax1 = b.x + b.w / 2, ay1 = b.y + b.h, bx1 = o.x + o.w / 2, by1 = o.y;
      wires.push({ from: b.id, to: o.id, path: `M${ax1} ${ay1} C${ax1} ${ay1 + 40} ${bx1} ${by1 - 40} ${bx1} ${by1}` });
    }

    // ---- pins: at a building's top-right corner, stacked to the left when there are several; else on the core
    const pinCount = new Map();
    const pins = needs.map((x) => {
      const b = x.service ? bAt.get(x.service) : null;
      const k = b ? b.id : 'core';
      const i = pinCount.get(k) || 0;
      pinCount.set(k, i + 1);
      return b ? { n: x.n, id: x.id, target: b.id, x: b.x + b.w - 14 - i * 26, y: b.y - 4, need: x }
        : { n: x.n, id: x.id, target: 'core', x: core.x + core.r * 0.55 + i * 26, y: core.y - core.r * 0.75, need: x };
    });
    // ---- cursors: on the building they work on, fanned out; else beside the core
    const curCount = new Map();
    const cursors = agents.map((a) => {
      const b = a.service ? bAt.get(a.service) : null;
      const k = b ? b.id : 'core';
      const i = curCount.get(k) || 0;
      curCount.set(k, i + 1);
      const hsh = hash(a.id);
      return b ? { id: a.id, label: a.label, target: b.id, x: b.x + 24 + (i % 3) * 38, y: b.y + b.h - 18 + Math.floor(i / 3) * 22, hue: HUES[hsh % HUES.length], agent: a }
        : { id: a.id, label: a.label, target: 'core', x: core.x - core.r + (i % 3) * 40, y: core.y + core.r + 10 + Math.floor(i / 3) * 24, hue: HUES[hsh % HUES.length], agent: a };
    });
    for (const b of buildings) { b.needs = pins.filter((p) => p.target === b.id).map((p) => p.id); b.agents = cursors.filter((c) => c.target === b.id).map((c) => c.id); }

    // ---- bounds of everything (with a margin), for zoom-to-fit and the minimap
    let minX = 0, minY = Math.min(0, ...pipes.map((p) => p.y)), maxX = core.x + core.r, maxY = Math.max(bottom, core.y + core.r + 40, ...pipes.map((p) => p.y + p.h));
    for (const r of [...districts, ...areas]) { maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h); minY = Math.min(minY, r.y); }
    const M = 40;
    return { districts, buildings, areas, core, pipes, wires, pins, cursors, bounds: { x: minX - M, y: minY - M - 20, w: maxX - minX + 2 * M, h: maxY - minY + 2 * M + 20 } };
  }

  /** Where everything is, for the search (Ctrl/Cmd-K): one entry per place, with the words it is found by. */
  function places(m) {
    return [
      ...m.buildings.map((b) => ({ id: b.id, kind: 'service', label: b.title, sub: (m.districts.find((x) => x.id === b.district) || {}).label || '', words: `${b.title} ${b.name}`.toLowerCase(), x: b.x, y: b.y, w: b.w, h: b.h })),
      ...m.districts.map((x) => ({ id: x.id, kind: 'team', label: x.label, sub: x.sub, words: `${x.label} ${x.team || ''} ${x.sub}`.toLowerCase(), x: x.x, y: x.y, w: x.w, h: x.h })),
      ...m.areas.map((a) => ({ id: a.id, kind: a.kind, label: a.label, sub: a.note, words: `${a.label} ${a.nodes.map((n) => n.name).join(' ')}`.toLowerCase(), x: a.x, y: a.y, w: a.w, h: a.h })),
      ...m.pipes.map((p) => ({ id: p.id, kind: 'source', label: p.name, sub: p.state, words: `${p.name} ${p.type} source`.toLowerCase(), x: p.x, y: p.y, w: p.w, h: p.h })),
      ...m.pins.map((p) => ({ id: `pin:${p.id}`, kind: 'needs you', label: `${p.n}. ${p.need.title}`, sub: p.need.task || '', words: `${p.need.title} ${p.need.task || ''} ${p.need.step || ''}`.toLowerCase(), x: p.x - 40, y: p.y - 40, w: 80, h: 80 })),
    ];
  }

  /** The camera that shows a rectangle in a viewport of w × h (with a margin), zoom clamped. */
  function fit(r, w, h, min = 0.15, max = 2.5, margin = 0.08) {
    const z = Math.max(min, Math.min(max, Math.min(w / (r.w * (1 + margin * 2)), h / (r.h * (1 + margin * 2)))));
    return { z, x: w / 2 - (r.x + r.w / 2) * z, y: h / 2 - (r.y + r.h / 2) * z };
  }

  /** Zoom by `k` around the screen point (px, py), keeping that point still. */
  function zoomAt(cam, k, px, py, min = 0.15, max = 2.5) {
    const z = Math.max(min, Math.min(max, cam.z * k));
    const f = z / cam.z;
    return { z, x: px - (px - cam.x) * f, y: py - (py - cam.y) * f };
  }

  // ---- layers (SPEC §11.4 phase 2): Health (the states above), Cost (model spend), Owners (who owns each service)
  /** The Cost layer's bins, in US dollars: none, under $0.10, under $1, under $10, $10 or more. Fixed, so a colour means the same every day. */
  const COST_BINS = [0.1, 1, 10];
  const costLevel = (usd) => (!(usd > 0) ? 0 : 1 + COST_BINS.filter((b) => usd >= b).length);
  /**
   * Who owns a building: its first owner (a person or a group named on the service), else its team; with a stable hue
   * and the initials an avatar shows. Every owner of a service is in `all`.
   */
  function ownerOf(b, dist) {
    const name = b.owners && b.owners[0];
    if (name) return { kind: 'person', name, label: name, hue: HUES[hash(`o:${name}`) % HUES.length], initials: initials(name), all: b.owners };
    if (dist && dist.team) return { kind: 'team', name: dist.team, label: dist.label, hue: dist.hue, initials: initials(dist.label), all: [] };
    return { kind: 'none', name: '', label: 'no owner', hue: 'none', initials: '?', all: [] };
  }
  /** Two letters for an avatar: "Anna Berg" → AB, "platform-team" → PT, "anna" → AN. */
  function initials(s) {
    const w = String(s).replace(/^@/, '').split(/[\s._-]+/).filter(Boolean);
    return ((w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)) || '?').toUpperCase();
  }

  /** Semantic zoom: far shows a heat map per district, mid the services, near their details. */
  const level = (z) => (z < 0.45 ? 'far' : z > 1.35 ? 'near' : 'mid');

  const api = { build, places, fit, zoomAt, level, hash, HUES, COST_BINS, costLevel, ownerOf, initials };
  globalThis.dopCanvasLayout = api;
})();
