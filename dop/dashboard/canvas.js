// dop · Canvas (SPEC §11.4): the whole profile as one zoomable territory. Teams are districts, services buildings,
// clusters and worker pools areas, sources pipes into the dop core, what needs you numbered pins on the exact service,
// running jobs named cursors. The layout is canvas-layout.js (pure); this file draws it and wires it to the page's
// helpers (h, api, act, decideRow, feedState, killed, me, …), which it reads when it runs, never when it loads.
// On or off per person (Settings → Appearance, kept in this browser); the profile's default comes from /api/me ui.canvas.
(() => {
  'use strict';
  const L = () => globalThis.dopCanvasLayout;
  const PKEY = () => `dop-canvas:${me ? me.workspace : ''}:${me ? me.name : ''}`;
  /** This person's choice in this browser: 'on', 'off' or '' (the profile's default). */
  const personal = () => { try { const v = localStorage.getItem(PKEY()); return v === 'on' || v === 'off' ? v : ''; } catch { return ''; } };
  const enabled = () => !!me && (personal() ? personal() === 'on' : !!(me.ui && me.ui.canvas));
  const setPersonal = (v) => { try { if (v) localStorage.setItem(PKEY(), v); else localStorage.removeItem(PKEY()); } catch { /* private mode */ } };

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = () => matchMedia('(max-width: 640px)').matches;
  const svgNS = 'http://www.w3.org/2000/svg';
  const S = { cam: null, model: null, data: null, sel: null, open: null, list: false, sheet: 'peek', sheetTab: 'needs', el: null, fitted: false, facts: new Map(), svc: new Map(), pal: null, chat: null };
  // per person in this browser, like the switch itself: the layer and where the chat sits
  const kept = (name, def) => { try { const v = JSON.parse(localStorage.getItem(`dop-canvas-${name}:${me ? me.workspace : ''}:${me ? me.name : ''}`) || 'null'); return v === null ? def : v; } catch { return def; } };
  const keep = (name, v) => { try { localStorage.setItem(`dop-canvas-${name}:${me ? me.workspace : ''}:${me ? me.name : ''}`, JSON.stringify(v)); } catch { /* private mode */ } };
  const LAYERS = [['health', 'Health'], ['cost', 'Cost'], ['owners', 'Owners']];
  const layer = () => { const v = kept('layer', 'health'); return LAYERS.some(([k]) => k === v) ? v : 'health'; };
  const costDays = () => (kept('cost-days', 1) === 30 ? 30 : 1);
  const soft = (v) => (e) => { if (e && e.message === 'sign in') throw e; return v; };
  const enc = encodeURIComponent;

  // ------------------------------------------------------------------ data: only the page's existing API
  /** The service a task is about (Knowledge → task-service), kept a minute; a tie between candidates is no service. */
  async function servicesOf(tasks) {
    const now = Date.now();
    const want = [...new Set(tasks)].filter((t) => { const c = S.svc.get(t); return !c || now - c.at > 60e3; }).slice(0, 30);
    await Promise.all(want.map(async (t) => {
      try {
        const r = await api('GET', `/api/knowledge/task-service?task=${enc(t)}`);
        const c = r.candidates || [];
        const guess = c.length && (!c[1] || c[1].score < c[0].score) ? c[0].service : null;
        S.svc.set(t, { at: now, name: r.service || guess || null, sure: !!r.service });
      } catch (e) { if (e.message === 'sign in') throw e; S.svc.set(t, { at: now, name: null }); }
    }));
    return (t) => (S.svc.get(t) || {}).name || null;
  }

  async function load() {
    const [map, ib, fl, cls, wk, ops, pl, cost, infra] = await Promise.all([
      api('GET', '/api/knowledge/map').catch(soft({ nodes: [], edges: [] })),
      api('GET', '/api/inbox'),
      api('GET', '/api/fleet'),
      api('GET', '/api/fleet/clusters').catch(soft({ clusters: [] })),
      api('GET', '/api/workers').catch(soft({ pools: [], workers: [] })),
      api('GET', '/api/settings/operators').catch(soft({ operators: [] })),
      api('GET', '/api/pollers?range=24h').catch(soft(null)),
      // the Cost layer reads the spend only while it is shown
      layer() === 'cost' ? api('GET', `/api/usage/services?days=${costDays()}`).catch(soft(null)) : Promise.resolve(null),
      // and the infrastructure cost of FinOps Operator: when a node has a price, the layer shows that instead
      layer() === 'cost' ? api('GET', '/api/costs').catch(soft(null)) : Promise.resolve(null),
    ]);
    killed = ib.killed;
    inboxCount = needOf(ib);
    needFirst = needsOf(ib)[0] || null;
    const outbox = ib.outbox || [];
    const svcOf = await servicesOf([...ib.approvals.map((a) => a.task), ...ib.blocked.map((b) => b.task), ...fl.workers.map((w) => w.task), ...outbox.map((d) => d.task).filter(Boolean)]);
    const names = new Set((map.nodes || []).filter((n) => n.kind === 'service').map((n) => n.name));
    const byWords = (...xs) => { for (const x of xs.flat()) { if (!x) continue; const k = String(x).toLowerCase().split('/').pop(); if (names.has(k)) return k; } return null; };
    const needs = pinsOf(ib, svcOf, byWords);
    // every kind of the Inbox's list (NEED_KINDS) is a pin, so the pins are the Inbox count; anything left over is said
    const elsewhere = Math.max(0, needOf(ib) - needs.length);
    const work = (ib.work && ib.work.active) || [];
    const agents = [
      ...fl.workers.map((w) => ({ id: `job:${w.task}`, kind: 'job', label: (w.agent || 'worker').toUpperCase(), task: w.task, sub: w.title, state: w.state, since: w.since, service: svcOf(w.task) })),
      ...work.filter((w) => w.status !== 'waiting-owner').slice(0, 12).map((w) => ({ id: `work:${w.id}`, kind: 'work', label: (w.kind || 'work').toUpperCase(), sub: w.title, progress: w.progress || '', status: w.status, service: byWords(w.product, w.repo) })),
    ];
    const sources = (ops.operators || []).map((o) => ({ name: o.name, kind: o.kind, type: o.type, state: feedState(o, feedPoller(pl, o.kind, o.name)) }));
    const notes = [];
    if (knowledgeCount) notes.push({ cls: 'kn', title: `Knowledge: ${many(knowledgeCount, 'fact')} to review`, sub: 'confirm or reject', href: '#knowledge/review' });
    for (const w of ((ib.work && ib.work.ended) || []).slice(0, 4)) notes.push({ cls: w.status === 'failed' ? 'bad' : 'res', title: `${w.status === 'failed' ? 'Failed' : 'Done'}: ${w.title}`, sub: w.progress || '', href: `#inbox/jobs/work-${w.id}` });
    const toSend = (ib.outbox || []).length + ib.asks.length;
    if (toSend) notes.push({ cls: '', title: `To send: ${many(toSend, 'message')}`, sub: 'nothing goes out before you press Send', href: '#inbox' });
    for (const d of (ib.decided || []).slice(0, 3)) notes.push({ cls: '', title: `Decided: ${d.title}`, sub: d.answer ? String(d.answer.label || d.answer.text || '') : '', href: '#inbox/decisions' });
    if (ib.decisionsOthers) notes.push({ cls: '', title: `${many(ib.decisionsOthers, 'decision')} for others`, sub: 'open in Decisions', href: '#inbox/decisions' });
    return { map, ib, fl, clusters: cls.clusters || [], pools: wk.pools || [], sources, needs, agents, notes, elsewhere, cost, infra };
  }

  /**
   * What needs you as pins, kind by kind in the order of the Inbox's Needs you (NEED_KINDS): one pin per item the Inbox
   * counts, so the numbers match. Each sits on the service it is about when that is known (a task's service, a decision's
   * product or tags, the host, repository or database named), else on the core.
   */
  const KIND_WORD = { decision: 'decision', knowledge: 'knowledge', approval: 'approval', ssh: 'command', issue: 'issue', sql: 'SQL change', profile: 'profile change', config: 'settings change', blocked: 'blocked job', outbox: 'message to send', ask: 'Slack reply', security: 'security finding' };
  function pinsOf(ib, svcOf, byWords) {
    const oldest = (a, b) => (a.since || a.at || a.created || 0) - (b.since || b.at || b.created || 0);
    const U = ['critical', 'high', 'medium', 'low'];
    const by = {
      decisions: () => (ib.decisions || []).slice().sort((a, b) => U.indexOf(a.urgency) - U.indexOf(b.urgency) || a.created - b.created)
        .map((d) => ({ id: `d:${d.id}`, kind: 'decision', title: `Decide: ${d.title}`, sub: d.question || '', since: d.created, service: byWords(d.product, d.tags || []), raw: d })),
      knowledge: () => (ib.knowledgeQuick ? [{ id: 'k:quick', kind: 'knowledge', title: `Knowledge: ${many(ib.knowledgeQuick, 'quick question')}`, sub: 'answer them on Knowledge → Review', service: null, raw: { n: ib.knowledgeQuick } }] : []),
      approvals: () => ib.approvals.slice().sort(oldest).map((a) => ({ id: `a:${a.task}/${a.step}`, kind: 'approval', title: `Approve “${a.step}”`, sub: a.title, task: a.task, step: a.step, tier: a.tier, env: a.env, since: a.since, service: svcOf(a.task), raw: a })),
      ssh: () => (ib.sshCommands || []).map((c) => ({ id: `s:${c.id}`, kind: 'ssh', title: `Run on ${c.host}: ${(c.argv || []).join(' ')}`, sub: c.why || '', tier: c.tier, since: c.at, service: byWords(c.host), raw: c })),
      issues: () => (ib.issues || []).map((c) => ({ id: `i:${c.id}`, kind: 'issue', title: `Create the issue “${c.title}”`, sub: c.where || '', since: c.at, service: byWords(c.where), raw: c })),
      // one pin for Ward's new critical and high findings, as the Inbox counts them: the most urgent one's card
      security: () => { const hot = (ib.security || []).filter(isHotFinding); const c = hot[0]; return c ? [{ id: `w:${c.id}`, kind: 'security', title: hot.length > 1 ? `Security: ${hot.length} new critical/high` : `Security: ${c.title}`, sub: c.proposal || '', since: c.changedAt, service: byWords(String(c.subject || '').split(' ').pop()), raw: c }] : []; },
      sql: () => (ib.sql || []).map((c) => ({ id: `q:${c.id}`, kind: 'sql', title: `SQL ${c.kind || 'change'} on ${c.server}${c.database ? `/${c.database}` : ''}`, sub: c.sql || '', since: c.at, service: byWords(c.database, c.server), raw: c })),
      profiles: () => Array.from({ length: ib.profiles || 0 }, (_, i) => ({ id: `p:${i + 1}`, kind: 'profile', title: 'A profile change to approve', sub: 'Settings → Profiles', service: null, raw: {} })),
      config: () => (ib.config || []).map((c) => ({ id: `c:${c.id}`, kind: 'config', title: `Settings: ${c.kind}/${c.name}`, sub: c.why || '', since: c.at, service: byWords(c.name), raw: c })),
      blocked: () => ib.blocked.slice().sort(oldest).map((b) => ({ id: `b:${b.task}/${b.step}`, kind: 'blocked', title: `Blocked at “${b.step}”`, sub: b.title, task: b.task, step: b.step, since: b.since, service: svcOf(b.task), raw: b })),
      outbox: () => [...(ib.outbox || []).map((d) => ({ id: `o:${d.id}`, kind: 'outbox', title: `Send: ${d.title || (d.where && d.where.label) || d.target || 'a message'}`, sub: d.where && d.where.label ? `${d.target || ''} · ${d.where.label}` : d.target || '', task: d.task, since: d.created, service: d.task ? svcOf(d.task) : null, raw: d })),
        ...(ib.asks || []).map((a) => ({ id: `m:${a.id}`, kind: 'ask', title: `Reply in Slack${a.groups && a.groups.length ? ` to @${a.groups.join(', @')}` : ''}`, sub: String(a.text || '').slice(0, 120), since: a.created, service: null, raw: a }))],
    };
    return NEED_KINDS.flatMap(([sec]) => (by[sec] ? by[sec]() : []));
  }

  // ------------------------------------------------------------------ the camera
  const stageBox = () => { const s = S.el && S.el.querySelector('.cv-stage'); return s ? s.getBoundingClientRect() : { width: innerWidth, height: innerHeight, left: 0, top: 0 }; };
  let camRaf = 0;
  function apply() {
    if (camRaf) return;
    camRaf = requestAnimationFrame(() => {
      camRaf = 0;
      if (!S.el || !S.cam) return;
      const w = S.el.querySelector('.cv-world');
      const { x, y, z } = S.cam;
      w.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${z.toFixed(4)})`;
      // the inverse zoom keeps pins and cursors their size; set only when the zoom changed (it restyles the whole world)
      const iz = (1 / z).toFixed(4);
      if (w.dataset.iz !== iz) { w.dataset.iz = iz; w.style.setProperty('--iz', iz); }
      const lv = L().level(z);
      if (S.el.dataset.level !== lv) S.el.dataset.level = lv;
      const zt = S.el.querySelector('[data-cv-zoom]');
      if (zt) zt.textContent = `${Math.round(z * 100)}%`;
      mini();
      placeBubble();
    });
  }
  function setCam(c, animate) {
    if (!animate || reduced() || !S.cam) { S.cam = c; apply(); return; }
    const a = { ...S.cam }, t0 = performance.now(), T = 380;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / T), e = 1 - (1 - k) ** 3;
      S.cam = { x: a.x + (c.x - a.x) * e, y: a.y + (c.y - a.y) * e, z: a.z + (c.z - a.z) * e };
      apply();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /** Zoom to fit: the whole territory in the free part of the screen (beside the rail, above the toolbar; above the sheet on a phone). */
  const fitAll = (animate) => {
    const b = stageBox();
    if (!S.model) return;
    const top = phone() ? 64 : 72, right = phone() ? 56 : 360, bottom = phone() ? sheetH() : 76;
    const c = L().fit(S.model.bounds, b.width - right, b.height - top - bottom);
    setCam({ ...c, y: c.y + top }, animate);
  };
  /**
   * The first view: everything when it fits readably; else (a big profile, too small to read) 75 % around the first pin,
   * or around the territory's middle. `0` always fits everything.
   */
  function home() {
    fitAll(false);
    if (phone() || S.cam.z >= 0.7) return;
    const m = S.model, p = m.pins[0], b = stageBox();
    const at = p ? { x: p.x, y: p.y } : { x: m.bounds.x + m.bounds.w / 2, y: m.bounds.y + m.bounds.h / 2 };
    const z = 0.75;
    S.cam = { z, x: (b.width - 360) / 2 - at.x * z, y: (b.height + 72 - 76) / 2 - at.y * z };
    apply();
  }
  const zoomBy = (k, px, py) => { const b = stageBox(); setCam(L().zoomAt(S.cam, k, px ?? b.width / 2, py ?? b.height / 2)); };
  const sheetH = () => { const s = S.el && S.el.querySelector('.cv-sheet'); return s ? s.getBoundingClientRect().height : 0; };
  /** Flies to a rectangle of the world (a service, a pin), zoomed at least to `zmin`. */
  function flyTo(r, zmin = 0.9) {
    const b = stageBox();
    const h = b.height - (phone() ? sheetH() : 0);
    const z = Math.max(S.cam.z, Math.min(1.4, zmin));
    setCam({ z, x: b.width / 2 - (r.x + r.w / 2) * z - (phone() ? 0 : 120), y: h / 2 - (r.y + r.h / 2) * z }, true);
  }

  // ------------------------------------------------------------------ drawing
  const node = (tag, attrs, ...kids) => {
    const e = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) e.setAttribute(k, String(v));
    e.append(...kids);
    return e;
  };
  const box = (r) => `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
  const HEALTH_TEXT = { crit: 'blocked work on it', warn: 'waits for you', ok: 'in use, nothing waits', idle: 'quiet' };
  const STATE_TEXT = { ok: 'healthy', warn: 'needs attention', crit: 'failing', off: 'not read' };

  /** A small glyph per kind of pin (12 × 12, drawn with the pin's ink): the number says which, the glyph what. */
  const GLYPH = {
    approval: 'M2.5 6.2l2.4 2.4 4.6-5', blocked: 'M6 2.2v4.6M6 9.2v.4', decision: 'M6 1.6l4.4 4.4L6 10.4 1.6 6z',
    knowledge: 'M2 2.6h3.2c.5 0 .8.3.8.8v6.2c0-.4-.3-.7-.8-.7H2zM10 2.6H6.8c-.5 0-.8.3-.8.8v6.2c0-.4.3-.7.8-.7H10z', ssh: 'M2.2 3.2L5 6 2.2 8.8M6.4 9h3.4',
    issue: 'M6 2a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM6 5.6v.8', sql: 'M2.4 3.2c0-1.4 7.2-1.4 7.2 0v5.6c0 1.4-7.2 1.4-7.2 0zM2.4 3.2c0 1.4 7.2 1.4 7.2 0',
    profile: 'M6 2.2a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 1 0 0-3.8zM2.4 10c0-2.4 7.2-2.4 7.2 0', config: 'M2 3.6h8M2 8.4h8M4.4 2.2v2.8M7.6 7v2.8',
    outbox: 'M1.8 3h8.4v6H1.8zM1.8 3.2L6 6.4l4.2-3.2', ask: 'M2 2.6h8v5.2H5.2L3 9.8V7.8H2z',
  };
  const glyph = (kind) => node('svg', { class: 'gl', width: 12, height: 12, viewBox: '0 0 12 12', 'aria-hidden': 'true' }, node('path', { d: GLYPH[kind] || GLYPH.approval, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  const money = (usd) => (usd >= 100 ? `$${usd.toFixed(0)}` : usd >= 0.01 ? `$${usd.toFixed(2)}` : usd > 0 ? '< $0.01' : '$0');
  /** The spend of a service in the Cost layer's data, or null when that layer is not loaded. */
  const spendOf = (d, name) => {
    if (infraOn(d)) { const x = d.infra.services.find((s) => s.service === name); return { service: name, infra: true, usd: x ? x.monthly : 0, currency: x ? x.currency : d.infra.currencies[0] }; }
    if (!d.cost) return null; return d.cost.services.find((x) => x.service === name) || { service: name, usd: 0, tokens: 0, tasks: 0 };
  };
  const COST_TEXT = ['no model spend', 'under $0.10', 'under $1', 'under $10', '$10 or more'];
  /** The Cost layer shows real infrastructure cost (FinOps Operator) once some node has a price; model spend otherwise. */
  const infraOn = (d) => !!(d.infra && d.infra.present);
  /** Its bins a month, in the report's currency: none, under 10, under 100, under 1000, 1000 or more. */
  const INFRA_BINS = [10, 100, 1000];
  const infraLevel = (n) => (!(n > 0) ? 0 : 1 + INFRA_BINS.filter((b) => n >= b).length);
  const infraText = (cur) => [`no infra cost`, `under 10 ${cur}`, `under 100 ${cur}`, `under 1000 ${cur}`, `1000 ${cur} or more`];
  const infraMoney = (n, cur) => `${n >= 100 ? n.toFixed(0) : n.toFixed(2)} ${cur}`;
  const levelOf = (sp) => (sp.infra ? infraLevel(sp.usd) : L().costLevel(sp.usd));

  function world(m, d) {
    const wires = node('svg', { class: 'cv-wires', width: 1, height: 1, 'aria-hidden': 'true' },
      ...m.pipes.map((p) => node('path', { d: p.path, class: `pipe ${p.tone}` })),
      ...m.pipes.filter((p) => p.tone === 'ok' || p.tone === 'warn').map((p) => node('path', { d: p.path, class: `pipe flow ${p.tone}` })),
      ...m.wires.map((w) => node('path', { d: w.path, class: 'dep' })));
    const pin = (p) => {
      const x = p.need;
      const el = h('button', { type: 'button', class: `cv-pin${x.kind === 'blocked' ? ' bad' : ''}${S.open === p.id ? ' on' : ''}`, style: `left:${p.x}px;top:${p.y}px`, 'data-pin': p.id, 'data-n': String(p.n), 'data-kind': x.kind,
        'aria-label': `Needs you ${p.n}, ${KIND_WORD[x.kind]}: ${x.title}${x.task ? `, task ${x.task}` : ''}${x.service ? `, service ${x.service}` : ', no service known'}`, 'aria-expanded': S.open === p.id ? 'true' : 'false' },
      h('span', { class: 'p', 'aria-hidden': 'true' }, String(p.n), h('span', { class: 'g' }, glyph(x.kind))), h('span', { class: 'pl', 'aria-hidden': 'true' }, x.title, x.task ? h('em', {}, ` · ${x.task}`) : null));
      el.addEventListener('click', (e) => { e.stopPropagation(); openPin(p.id, false); });
      el.addEventListener('focus', () => keepVisible(p));
      return el;
    };
    const ly = layer();
    const bld = (b) => {
      const sp = ly === 'cost' ? spendOf(d, b.name) : null;
      const lv = sp ? levelOf(sp) : 0;
      const ow = ly === 'owners' ? L().ownerOf(b, m.districts.find((q) => q.id === b.district)) : null;
      const say = sp ? (sp.infra ? `infrastructure cost ${infraMoney(sp.usd, sp.currency)} a month` : `model spend ${d.cost.days === 30 ? 'in 30 days' : 'today'} ${money(sp.usd)}`) : ow ? (ow.kind === 'person' ? `owned by ${ow.all.join(', ')}` : ow.kind === 'team' ? `owned by the team ${ow.label}` : 'no owner set') : HEALTH_TEXT[b.health];
      const el = h('button', { type: 'button', tabindex: '-1', class: `cv-bld${S.sel === b.id ? ' sel' : ''}`, style: `${box(b)};--tc:var(--cv-${b.hue})${ow ? `;--oc:var(--cv-${ow.hue})` : ''}`, 'data-h': b.health, 'data-id': b.id, 'data-svc': b.name,
        ...(sp ? { 'data-cost': String(lv), 'data-usd': String(sp.usd), ...(sp.infra ? { 'data-infra': sp.currency } : {}) } : {}), ...(ow ? { 'data-owner': ow.kind === 'none' ? '' : `${ow.kind}:${ow.name}` } : {}),
        'aria-label': `Service ${b.title}: ${say}${sp ? '' : ow ? '' : b.facts ? `, ${many(b.facts, 'fact')}` : ''}` },
      h('span', { class: 'n' }, h('i', { 'aria-hidden': 'true' }), b.title),
      ow && ow.kind !== 'none' ? h('span', { class: 'av', 'aria-hidden': 'true' }, (ow.kind === 'person' ? ow.all.slice(0, 2) : [ow.label]).map((o, i) => h('span', { class: `a${ow.kind === 'team' ? ' team' : ''}`, style: `--oc:var(--cv-${i ? L().ownerOf({ owners: [o] }).hue : ow.hue})`, title: o }, L().initials(o)))) : null,
      h('span', { class: 'm' }, sp ? h('b', { 'data-spend': '' }, sp.infra ? `${infraMoney(sp.usd, sp.currency)} / month · infra` : `${money(sp.usd)} ${d.cost.days === 30 ? '· 30 days' : 'today'}`) : ow ? (ow.kind === 'person' ? ow.all.join(', ') : ow.kind === 'team' ? `team ${ow.label}` : 'no owner set')
        : b.needs.length ? h('b', {}, `${b.needs.length} waiting`) : b.agents.length ? `${many(b.agents.length, 'job')} here` : b.used && b.used.calls7 ? `${b.used.calls7} reads this week` : HEALTH_TEXT[b.health]),
      h('span', { class: 'near' }, b.facts ? `${many(b.facts, 'fact')}` : 'no facts yet', b.review ? ` · ${b.review} to review` : '', b.deps.length ? ` · needs ${b.deps.join(', ')}` : ''));
      el.addEventListener('click', (e) => { e.stopPropagation(); select(b.id); });
      return el;
    };
    const area = (a) => h('div', { class: 'cv-area', style: box(a), 'data-h': a.state, 'data-id': a.id },
      h('button', { type: 'button', tabindex: '-1', class: 'ah', onclick: (e) => { e.stopPropagation(); select(a.id); } }, h('b', {}, a.label), h('span', { class: 'sub' }, a.kind === 'pool' ? 'worker pool' : a.kind === 'known' ? 'learned' : `cluster · ${many(a.nodes.length + a.more, 'node')}`),
        h('span', { class: 'hb' }, STATE_TEXT[a.state] || a.state)),
      a.nodes.map((n) => h('span', { class: 'cv-node', style: `left:${n.x - a.x}px;top:${n.y - a.y}px;width:${n.w}px;height:${n.h}px`, 'data-h': n.state }, h('i', { 'aria-hidden': 'true' }), n.name)),
      a.note ? h('span', { class: 'foot' }, a.note) : null);
    const dcost = (x) => { if (ly !== 'cost' || (!d.cost && !infraOn(d))) return null; const sum = x.services.reduce((a, sid) => a + (spendOf(d, sid.slice(4)) || { usd: 0 }).usd, 0); return infraOn(d) ? infraLevel(sum) : L().costLevel(sum); };
    const dist = (x) => h('div', { class: `cv-dist${S.sel === x.id ? ' sel' : ''}`, style: `${box(x)};--tc:var(--cv-${x.hue})`, 'data-h': x.health, 'data-id': x.id, ...(dcost(x) !== null ? { 'data-cost': String(dcost(x)) } : {}) },
      h('button', { type: 'button', tabindex: '-1', class: 'tl', onclick: (e) => { e.stopPropagation(); select(x.id); } }, x.label, x.sub ? h('small', {}, ` · ${x.sub}`) : null),
      h('span', { class: 'far', 'aria-hidden': 'true' }, h('b', {}, x.label), h('span', {}, `${many(x.services.length, 'service')}${x.health === 'crit' ? ' · blocked' : x.health === 'warn' ? ' · waits for you' : ''}`)));
    const src = (p) => h('button', { type: 'button', tabindex: '-1', class: `cv-src ${p.tone}`, style: box(p), 'data-id': p.id, 'data-source': p.name, onclick: (e) => { e.stopPropagation(); select(p.id); }, 'aria-label': `Source ${p.name}: ${p.state}` },
      h('i', { 'aria-hidden': 'true' }), h('span', { class: 'sn' }, p.name), p.tone !== 'ok' ? h('em', {}, ` · ${p.state}`) : null);
    const cur = (c) => h('div', { class: 'cv-cur', style: `left:${c.x}px;top:${c.y}px;--cc:var(--cv-${c.hue});--dx:${(L().hash(c.id) % 22) - 11}px;--dy:${(L().hash(`${c.id}y`) % 14) - 7}px;--dur:${5 + (L().hash(c.id) % 5)}s`, 'data-cursor': c.id, 'aria-hidden': 'true' },
      h('div', { class: 'cv-cur-i' }, curSvg(), h('span', { class: 'tag' }, c.label, c.agent.task ? h('small', {}, c.agent.task) : null)));
    const core = h('button', { type: 'button', tabindex: '-1', class: 'cv-core', style: `left:${m.core.x - m.core.r}px;top:${m.core.y - m.core.r}px;width:${m.core.r * 2}px;height:${m.core.r * 2}px`, 'data-id': 'core', onclick: (e) => { e.stopPropagation(); select('core'); }, 'aria-label': 'The dop core' },
      h('b', {}, 'dop'), h('span', {}, `${many(m.pipes.length, 'source')} in`));
    const empty = !m.buildings.length ? h('div', { class: 'cv-empty', style: `left:460px;top:${Math.max(0, m.core.y - 70)}px`, 'data-cv-empty': '' },
      h('b', {}, 'No services on the map yet'), h('p', {}, 'Districts and buildings come from Knowledge: teams and their services. Clusters, worker pools and sources are drawn already.'),
      h('a', { class: 'btn', href: '#knowledge/tree' }, 'Add teams and services')) : null;
    return h('div', { class: 'cv-world', 'aria-hidden': 'false' }, wires, m.districts.map(dist), m.areas.map(area), m.pipes.map(src), core, m.buildings.map(bld), empty, m.cursors.map(cur), m.pins.map(pin));
  }
  function curSvg() {
    const s = node('svg', { width: 18, height: 20, viewBox: '0 0 18 20', 'aria-hidden': 'true' }, node('path', { d: 'M1 1l15 7-6.5 2L7 18z', fill: 'var(--cc)', stroke: 'var(--cv-bg)', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
    return s;
  }

  // ------------------------------------------------------------------ chrome: crumbs, rail, tray, minimap, tools
  function crumbs() {
    const pages = [['inbox', 'Inbox', inboxCount], ['sources', 'Sources'], ['knowledge', 'Knowledge', knowledgeCount], ['settings', 'Settings']];
    const menu = h('details', { class: 'cv-pages', 'data-cv-pages': '' }, h('summary', { 'aria-label': 'Pages' }, 'Pages'),
      h('nav', { 'aria-label': 'Pages' }, pages.map(([v, label, n]) => h('a', { href: `#${v}`, 'data-cv-page': v }, label, n ? h('span', { class: 'n' }, String(n)) : null))));
    return h('div', { class: 'cv-float cv-crumbs', role: 'banner' },
      h('div', { class: 'brand' }, h('i', { 'aria-hidden': 'true' }), 'dop'), switcher(),
      h('span', { class: 'sep', 'aria-hidden': 'true' }, '/'), h('h1', { class: 'cur-c' }, 'Canvas'),
      h('button', { type: 'button', class: 'kbtn', 'data-cv-jump': '', onclick: palette, 'aria-keyshortcuts': 'Control+K Meta+K' }, 'Jump to…', h('kbd', {}, navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl K')),
      menu,
      h('div', { class: 'live', title: evOpen ? 'live' : 'offline' }, h('span', { class: `dot ${evOpen ? 'on' : ''}`, id: 'livedot', 'aria-hidden': 'true' }), h('span', { id: 'livetxt', class: 'sr' }, evOpen ? 'live' : 'offline')),
      h('button', { class: 'btn', title: 'theme', 'aria-label': 'Light or dark theme', onclick: () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('dop-theme', t); } }, '◐'),
      userMenu());
  }
  const ageOf = (since) => (since ? ago(since) : '');
  function needRow(p) {
    const x = p.need;
    return h('button', { type: 'button', class: `att${S.open === p.id ? ' on' : ''}`, 'data-att': p.id, 'data-kind': x.kind, onclick: () => openPin(p.id, true) },
      h('span', { class: `num${x.kind === 'blocked' ? ' bad' : ''}`, 'aria-hidden': 'true' }, String(p.n), h('span', { class: 'g' }, glyph(x.kind))),
      h('span', { class: 't' }, x.title, h('span', { class: 'vh' }, `, ${KIND_WORD[x.kind]}${x.task ? `, task ${x.task}` : ''}`)),
      h('span', { class: 's' }, h('span', { class: 'chip' }, x.service || 'no service'), x.task ? h('span', { class: 'key' }, x.task) : null, x.tier || x.env ? h('span', {}, [x.tier, x.env].filter(Boolean).join(' · ')) : null, x.since ? h('span', {}, ageOf(x.since)) : null));
  }
  function agentRow(c) {
    const a = c.agent;
    return h('button', { type: 'button', class: 'job', 'data-agent': c.id, style: `--cc:var(--cv-${c.hue})`, onclick: () => { const t = target(c.target); if (t) { flyTo(t); if (c.target !== 'core') select(c.target); } } },
      h('i', { 'aria-hidden': 'true' }), h('span', { class: 'jt' }, a.sub || a.label), h('span', { class: 'jp' }, a.task || a.status || ''),
      h('span', { class: 'js' }, `${a.label.toLowerCase()}${a.service ? ` · on ${a.service}` : ''}${a.progress ? ` · ${a.progress}` : ''}`));
  }
  function sourceChips(m) {
    const by = { ok: [], warn: [], crit: [], off: [] };
    for (const p of m.pipes) by[p.tone].push(p);
    const chip = (tone, label) => (by[tone].length ? h('a', { class: `chip ${tone}`, href: '#sources', 'data-src-chip': tone, title: by[tone].map((p) => p.name).join(', ') }, h('i', { 'aria-hidden': 'true' }), `${by[tone].length} ${label}`) : null);
    return h('div', { class: 'srcsum' }, chip('ok', 'flowing'), chip('warn', 'silent'), chip('crit', 'failing'), chip('off', 'off'),
      ...by.crit.slice(0, 3).map((p) => h('a', { class: 'chip crit', href: '#sources', 'data-src-failing': p.name }, h('i', { 'aria-hidden': 'true' }), p.name)),
      m.pipes.length ? null : h('a', { class: 'chip', href: '#sources' }, 'Connect a source'));
  }
  function rail(m, d) {
    if (S.sel) return h('aside', { class: 'cv-float cv-rail', 'aria-label': 'Inspector', 'data-cv-inspector': S.sel }, inspector(S.sel, m, d));
    return h('aside', { class: 'cv-float cv-rail', 'aria-label': 'Needs you, agents and sources' },
      h('div', { class: 'rh' }, h('h2', {}, 'Needs you'), h('span', { class: 'cnt', 'data-cv-need': String(m.pins.length) }, String(m.pins.length)), m.pins.length ? h('span', { class: 'hint' }, `press 1–${Math.min(9, m.pins.length)} to fly`) : null),
      h('div', { class: 'rail-scroll' },
        m.pins.length ? m.pins.map(needRow) : h('p', { class: 'muted pad', 'data-cv-clear': '' }, 'Nothing waits for you on the map.'),
        d.elsewhere ? h('a', { class: 'more', href: '#inbox', 'data-cv-elsewhere': String(d.elsewhere) }, `${many(d.elsewhere, 'more item')} in the Inbox (decisions, messages, settings) →`) : null,
        h('div', { class: 'sect' }, h('div', { class: 'rh' }, h('h2', {}, 'Agents at work'), h('span', { class: 'hint' }, 'cursors on the map')),
          m.cursors.length ? m.cursors.map(agentRow) : h('p', { class: 'muted pad' }, 'No job runs now.')),
        h('div', { class: 'sect' }, h('div', { class: 'rh' }, h('h2', {}, 'Sources'), h('span', { class: 'hint' }, 'pipes on the left edge')), sourceChips(m))));
  }
  function tray(d) {
    return h('section', { class: 'cv-float cv-tray', 'aria-label': 'Inbox tray' },
      h('div', { class: 'th' }, h('h2', {}, 'Inbox tray'), h('span', { class: 'n2' }, String(d.notes.length)), h('a', { href: '#inbox', class: 'all' }, 'Inbox →')),
      d.notes.length ? h('div', { class: 'stack' }, d.notes.slice(0, 5).map((n, i) => h('a', { class: `note ${n.cls}`, href: n.href, style: `--i:${i};top:${i * 30}px`, 'data-note': '' }, h('b', {}, n.title), n.sub ? h('small', {}, n.sub) : null)))
        : h('p', { class: 'muted' }, 'Nothing to read.'));
  }
  function miniSvg(m) {
    const b = m.bounds;
    const s = node('svg', { viewBox: `${b.x} ${b.y} ${b.w} ${b.h}`, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': 'Minimap: click to move the view there' },
      ...m.districts.map((x) => node('rect', { x: x.x, y: x.y, width: x.w, height: x.h, rx: 12, class: `md ${x.health}` })),
      ...m.areas.map((a) => node('rect', { x: a.x, y: a.y, width: a.w, height: a.h, rx: 12, class: `ma ${a.state}` })),
      node('circle', { cx: m.core.x, cy: m.core.y, r: m.core.r, class: 'mc' }),
      ...m.pins.map((p) => node('circle', { cx: p.x, cy: p.y, r: Math.max(10, b.w / 120), class: 'mp' })),
      node('rect', { class: 'mv', x: 0, y: 0, width: 10, height: 10, rx: 6 }));
    s.addEventListener('click', (e) => {
      const r = s.getBoundingClientRect(), k = Math.max(b.w / r.width, b.h / r.height);
      const wx = b.x + (e.clientX - r.left - (r.width - b.w / k) / 2) * k, wy = b.y + (e.clientY - r.top - (r.height - b.h / k) / 2) * k;
      const sb = stageBox();
      setCam({ z: S.cam.z, x: sb.width / 2 - wx * S.cam.z, y: sb.height / 2 - wy * S.cam.z }, true);
    });
    return h('div', { class: 'cv-float cv-mini' }, h('span', { class: 'ml', 'aria-hidden': 'true' }, 'Map'), s);
  }
  function mini() {
    const v = S.el && S.el.querySelector('.cv-mini .mv');
    if (!v || !S.cam) return;
    const b = stageBox();
    v.setAttribute('x', String(-S.cam.x / S.cam.z)); v.setAttribute('y', String(-S.cam.y / S.cam.z));
    v.setAttribute('width', String(b.width / S.cam.z)); v.setAttribute('height', String(b.height / S.cam.z));
  }
  function tools() {
    const tb = (label, text, fn, attrs) => h('button', { type: 'button', class: 'tb', 'aria-label': label, title: label, onclick: fn, ...(attrs || {}) }, text);
    return h('div', { class: 'cv-tools' },
      h('div', { class: 'cv-float isl', role: 'toolbar', 'aria-label': 'View' },
        tb('Zoom out', '−', () => zoomBy(1 / 1.25), { 'data-cv-zoom-out': '', 'aria-keyshortcuts': '-' }),
        h('span', { class: 'tb zv', 'data-cv-zoom': '', 'aria-live': 'off' }, S.cam ? `${Math.round(S.cam.z * 100)}%` : ''),
        tb('Zoom in', '+', () => zoomBy(1.25), { 'data-cv-zoom-in': '', 'aria-keyshortcuts': '+' }),
        tb('Zoom to fit', 'Fit', () => fitAll(true), { 'data-cv-fit': '', 'aria-keyshortcuts': '0' }),
        h('span', { class: 'vsep', 'aria-hidden': 'true' }),
        tb('Show the map as a list', 'List', () => { S.list = !S.list; redraw(); const l = S.el.querySelector('.cv-list'); if (S.list && l) l.focus(); }, { 'aria-pressed': String(S.list), 'data-cv-list-toggle': '' }),
        h('span', { class: 'vsep wide', 'aria-hidden': 'true' }),
        h('span', { class: 'seg wide', role: 'group', 'aria-label': 'Layer (L cycles)' }, LAYERS.map(([k, label]) => tb(`Layer: ${label}`, label, () => setLayer(k), { 'aria-pressed': String(layer() === k), 'data-cv-layer': k, 'aria-keyshortcuts': 'L' }))),
        h('span', { class: 'vsep wide', 'aria-hidden': 'true' }),
        tb('Chat with the agent', 'Chat', () => toggleChat(), { class: 'tb wide', 'aria-expanded': String(chatOpen()), 'data-cv-chat-toggle': '', 'aria-keyshortcuts': 'C' })),
      h('div', { class: 'cv-float isl freeze-isl' }, freezeButton()));
  }

  // ------------------------------------------------------------------ layers: Health, Cost, Owners (L cycles)
  function setLayer(k) {
    if (k === layer()) return;
    keep('layer', k);
    toast(`Layer: ${LAYERS.find(([x]) => x === k)[1]}`);
    // the Cost layer needs the spend: read once now, then with the map
    if (k === 'cost' && S.data && !S.data.cost) { refreshData(); return; }
    redraw();
  }
  const cycleLayer = () => { const i = LAYERS.findIndex(([k]) => k === layer()); setLayer(LAYERS[(i + 1) % LAYERS.length][0]); };
  async function refreshData() { S.loadedAt = 0; await view(false); }
  /** The small legend of the layer shown: what each colour means, always in words too. */
  function legend(m, d) {
    const ly = layer();
    const sw = (cls, text, attrs) => h('span', { class: 'li', ...(attrs || {}) }, h('i', { class: cls, 'aria-hidden': 'true' }), text);
    let body;
    if (ly === 'cost' && infraOn(d)) {
      const ic = d.infra;
      const cur = ic.currencies.join(', ');
      const total = ic.clusters.filter((c) => c.priced);
      body = [h('b', { 'data-cv-cost-kind': 'infra' }, 'Infrastructure cost'),
        ...[0, 1, 2, 3, 4].map((i) => sw(`c${i}`, infraText(ic.currencies[0] || '')[i])),
        h('span', { class: 'lnote', 'data-cv-infra-total': '' }, total.map((c) => `${c.cluster} ${infraMoney(c.monthly, c.currency)} a month`).join(' · ')),
        h('span', { class: 'lnote' }, `From FinOps Operator's CostReports (${cur}), by the namespaces each service names; a month. Not model spend: that is in Settings → Tokens.`)];
    } else if (ly === 'cost') {
      const c = d.cost;
      const days = costDays();
      const pick = (n, label) => h('button', { type: 'button', class: `dd${days === n ? ' on' : ''}`, 'aria-pressed': String(days === n), 'data-cv-cost-days': String(n), onclick: () => { keep('cost-days', n); refreshData(); } }, label);
      body = [h('b', {}, 'Model spend'), h('span', { class: 'dds', role: 'group', 'aria-label': 'Period' }, pick(1, 'Today'), pick(30, '30 days')),
        ...[0, 1, 2, 3, 4].map((i) => sw(`c${i}`, COST_TEXT[i])),
        c ? h('span', { class: 'lnote', 'data-cv-cost-total': String(c.total.usd) }, `${money(c.total.usd)} in all · ${money(c.unassigned.usd)} not on a service`) : h('span', { class: 'lnote' }, 'Spend could not be read.'),
        h('span', { class: 'lnote' }, d.infra && d.infra.clusters.length ? 'From the model calls of tasks, by the service each is about. FinOps Operator is read, but no node has a price yet: its cost shows here once one has.' : 'From the model calls of tasks, by the service each is about. No cloud bill is connected.')];
    } else if (ly === 'owners') {
      const seen = new Map();
      for (const b of m.buildings) {
        const o = L().ownerOf(b, m.districts.find((q) => q.id === b.district));
        const k = `${o.kind}:${o.name}`;
        const x = seen.get(k) || { o, n: 0 };
        x.n++; seen.set(k, x);
      }
      const all = [...seen.values()].sort((a, b) => (a.o.kind === 'person' ? 0 : 1) - (b.o.kind === 'person' ? 0 : 1) || b.n - a.n || a.o.label.localeCompare(b.o.label));
      body = [h('b', {}, 'Owners'), ...all.slice(0, 8).map(({ o, n }) => h('span', { class: 'li', 'data-cv-owner': `${o.kind}:${o.name}` }, h('span', { class: `a${o.kind === 'team' ? ' team' : ''}`, style: `--oc:var(--cv-${o.hue})`, 'aria-hidden': 'true' }, o.initials), `${o.kind === 'team' ? `team ${o.label}` : o.label} · ${n}`)),
        all.length > 8 ? h('span', { class: 'lnote' }, `and ${all.length - 8} more`) : null,
        all.some((x) => x.o.kind !== 'person') ? h('span', { class: 'lnote' }, 'A service with no owner set shows its team (square).') : null,
        !m.buildings.length ? h('span', { class: 'lnote' }, 'No services yet.') : null];
    } else {
      body = [h('b', {}, 'Health'), sw('hc', 'blocked work on it'), sw('hw', 'waits for you'), sw('ho', 'in use'), sw('hi', 'quiet')];
    }
    const name = LAYERS.find(([k]) => k === ly)[1];
    const next = h('button', { type: 'button', class: 'next', 'data-cv-layer-next': '', 'aria-label': `Layer: ${name}. Show the next layer`, onclick: cycleLayer }, `${name} ▸`);
    body[0] = [next, body[0]];
    return h('div', { class: 'cv-float cv-legend', role: 'note', 'aria-label': `Legend: ${LAYERS.find(([k]) => k === ly)[1]} layer`, 'data-cv-legend': ly }, body);
  }

  // ------------------------------------------------------------------ the chat: the page's own chat, floating over the map
  // Desktop: a panel to drag by its title, docked to the left or right edge, resized from its corner; Esc minimises it.
  // Where it sits is kept per person in this browser. On a phone it is a tab of the bottom sheet.
  const CHAT_W = 380;
  const chatUI = () => ({ open: false, dock: 'float', x: null, y: null, w: CHAT_W, h: 520, ...(kept('chat', {}) || {}) });
  const chatOpen = () => !!chatUI().open;
  const saveChat = (patch) => keep('chat', { ...chatUI(), ...patch });
  async function ensureChat() {
    if (S.chat) return S.chat;
    const d = await api('GET', '/api/chat').catch(soft({ agent: null, chats: [] }));
    if (S.chat) return S.chat;
    const panel = chatPanel(d, { mode: 'float' });
    panel.open(true);
    const min = h('button', { type: 'button', class: 'tb', 'aria-label': 'Minimise the chat (Esc)', title: 'Minimise (Esc)', 'data-cv-chat-min': '' }, '–');
    const dock = h('button', { type: 'button', class: 'tb', 'data-cv-chat-dock': '' });
    const grip = h('div', { class: 'cvh', 'data-cv-chat-grip': '', title: 'Drag to move; to an edge to dock' }, h('span', { class: 'ti' }, 'Chat'), h('span', { class: 'dk muted', 'data-cv-chat-where': '' }), dock, min);
    const wrap = h('section', { class: 'cv-float cv-chat', 'data-cv-chat': '', 'aria-label': 'Chat with the agent' }, grip, panel.el);
    min.addEventListener('click', () => minimiseChat(true));
    dock.addEventListener('click', () => { const u = chatUI(); saveChat({ dock: u.dock === 'float' ? 'left' : u.dock === 'left' ? 'right' : 'float' }); placeChat(); });
    // Esc minimises it, from its title bar or from inside (in the sheet too); a menu inside closes first (it takes the key)
    const esc = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopPropagation(); minimiseChat(true); } };
    panel.el.addEventListener('keydown', esc);
    grip.addEventListener('keydown', esc);
    // drag by the title bar; near an edge it docks there
    let g = null;
    grip.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || e.target.closest('button') || phone()) return;
      const r = wrap.getBoundingClientRect(), b = stageBox();
      g = { dx: e.clientX - r.left, dy: e.clientY - r.top, b, w: r.width, h: r.height };
      grip.setPointerCapture?.(e.pointerId);
      wrap.classList.add('drag');
      e.preventDefault();
    });
    grip.addEventListener('pointermove', (e) => {
      if (!g) return;
      const x = Math.max(8, Math.min(e.clientX - g.b.left - g.dx, g.b.width - g.w - 8)), y = Math.max(8, Math.min(e.clientY - g.b.top - g.dy, g.b.height - 60));
      wrap.dataset.dock = 'float';
      Object.assign(wrap.style, { left: `${x}px`, top: `${y}px`, right: '', bottom: '', width: `${g.w}px`, height: `${g.h}px` });
      wrap.dataset.snap = x <= 20 ? 'left' : x + g.w >= g.b.width - 20 ? 'right' : '';
    });
    const drop = () => {
      if (!g) return;
      const snap = wrap.dataset.snap;
      const r = wrap.getBoundingClientRect();
      saveChat(snap ? { dock: snap } : { dock: 'float', x: r.left - g.b.left, y: r.top - g.b.top, w: r.width, h: r.height });
      g = null; wrap.classList.remove('drag'); delete wrap.dataset.snap;
      placeChat();
    };
    grip.addEventListener('pointerup', drop);
    grip.addEventListener('pointercancel', drop);
    // the corner resizes a floating chat; its size is kept when the person lets go
    const ro = new ResizeObserver(() => { clearTimeout(S.chatRz); S.chatRz = setTimeout(() => { if (wrap.dataset.dock === 'float' && !g && wrap.isConnected && !phone()) { const r = wrap.getBoundingClientRect(); if (r.width && r.height) saveChat({ w: Math.round(r.width), h: Math.round(r.height) }); } }, 300); });
    ro.observe(wrap);
    S.chat = { panel, wrap, dock, d, started: false };
    return S.chat;
  }
  /** Puts the chat where this person left it (clamped into the screen); hidden while minimised. */
  function placeChat() {
    const c = S.chat;
    if (!c || !S.el) return;
    const u = chatUI(), b = stageBox();
    S.el.dataset.chat = u.open && !phone() ? u.dock : 'off';
    c.wrap.hidden = !u.open || phone();
    c.wrap.dataset.dock = u.dock;
    c.dock.textContent = u.dock === 'float' ? 'Dock' : 'Float';
    c.dock.setAttribute('aria-label', u.dock === 'float' ? 'Dock the chat to the left edge' : u.dock === 'left' ? 'Dock the chat to the right, beside the rail' : 'Let the chat float');
    c.wrap.querySelector('[data-cv-chat-where]').textContent = u.dock === 'float' ? '' : `docked ${u.dock}`;
    if (u.dock === 'float') {
      const w = Math.max(300, Math.min(u.w || CHAT_W, b.width - 32)), hh = Math.max(280, Math.min(u.h || 520, b.height - 100));
      const x = u.x === null || u.x === undefined ? 16 : Math.max(8, Math.min(u.x, b.width - w - 8));
      const y = u.y === null || u.y === undefined ? 76 : Math.max(8, Math.min(u.y, b.height - 80));
      Object.assign(c.wrap.style, { left: `${x}px`, top: `${y}px`, right: '', bottom: '', width: `${w}px`, height: `${hh}px` });
    } else Object.assign(c.wrap.style, { left: '', top: '', right: '', bottom: '', width: '', height: '' });
    const t = S.el.querySelector('[data-cv-chat-toggle]');
    if (t) t.setAttribute('aria-expanded', String(!!u.open));
  }
  /** Opens the chat (about `context`, a task's `task:<key>`, when given); `quiet` when it only comes back after a reload. */
  async function openChat(context, quiet) {
    const c = await ensureChat();
    saveChat({ open: true });
    if (phone()) { S.sheetTab = 'chat'; if (S.sheet === 'min') S.sheet = 'peek'; redraw(); } else mountChat();
    if (!c.started) { c.started = true; await (context ? c.panel.openContext(context) : c.panel.start()); } else if (context) await c.panel.openContext(context);
    if (!quiet) c.panel.focus();
  }
  function minimiseChat(refocus) {
    saveChat({ open: false });
    if (phone()) { S.sheetTab = 'needs'; redraw(); } else placeChat();
    if (refocus) S.el?.querySelector('[data-cv-chat-toggle]')?.focus();
  }
  const toggleChat = () => (chatOpen() && (!phone() || S.sheetTab === 'chat') ? minimiseChat(false) : openChat());
  /** The chat goes into its panel on a desktop, into the sheet's Chat tab on a phone; its draft, scroll and focus stay. */
  function mountChat() {
    const c = S.chat;
    if (!c || !S.el) return;
    chatDraw = () => { if (c.panel.el.isConnected) c.panel.draw(); };
    const f = c.panel.el.contains(document.activeElement) ? document.activeElement : null;
    const sel = f && f === c.panel.box ? [f.selectionStart, f.selectionEnd] : null;
    const top = c.panel.log.scrollTop;
    const slot = phone() ? S.el.querySelector('[data-cv-sheet-chat]') : c.wrap;
    if (slot && c.panel.el.parentNode !== slot) slot.append(c.panel.el);
    if (!c.wrap.isConnected) S.el.append(c.wrap);
    placeChat();
    c.panel.log.scrollTop = top;
    if (f && f.isConnected && document.activeElement !== f) { f.focus({ preventScroll: true }); if (sel) f.setSelectionRange(...sel); }
  }

  // ------------------------------------------------------------------ Freeze world: the kill switch, hold 1.5 s, a reason first
  const HOLD = 1500;
  function holdable(btn, done) {
    let t0 = 0, raf = 0, fired = false;
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / HOLD);
      btn.style.setProperty('--hold', k.toFixed(3));
      if (k >= 1) { fired = true; stop(); done(); return; }
      raf = requestAnimationFrame(tick);
    };
    const start = () => { if (btn.disabled || t0) return; fired = false; t0 = performance.now(); raf = requestAnimationFrame(tick); };
    const stop = () => { cancelAnimationFrame(raf); t0 = 0; if (!fired) btn.style.setProperty('--hold', '0'); };
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); start(); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, stop);
    btn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } else if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); });
    btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stop(); });
    btn.addEventListener('click', (e) => e.preventDefault());
    return btn;
  }
  function freezeButton() {
    if (killed) {
      const thaw = h('button', { type: 'button', class: 'cv-freeze thaw', 'data-cv-thaw': '', 'aria-label': 'Thaw the world: hold for 1.5 seconds (Space or Enter) to turn the kill switch off' },
        h('span', {}, 'Thaw'), h('small', {}, ' hold'));
      return holdable(thaw, () => act(thaw, async () => { killed = (await api('POST', '/api/kill', { on: false })).killed; }, 'kill switch off: the world runs again'));
    }
    const open = h('button', { type: 'button', class: 'cv-freeze', 'data-cv-freeze': '', 'aria-haspopup': 'dialog', 'aria-expanded': 'false',
      title: 'Freeze world: the kill switch. No command runs and no credential is minted until it is thawed; reads go on.' }, h('span', { 'aria-hidden': 'true' }, '✳'), h('span', {}, 'Freeze world'));
    open.addEventListener('click', () => freezePop(open));
    return open;
  }
  function freezePop(from) {
    const old = document.querySelector('[data-cv-freeze-pop]');
    if (old) { old.remove(); from.setAttribute('aria-expanded', 'false'); return; }
    const reason = h('textarea', { id: 'cv-why', rows: '2', 'aria-required': 'true', placeholder: 'what goes wrong', 'data-kill-reason': '' });
    const go = h('button', { type: 'button', class: 'cv-freeze go', disabled: '', 'data-cv-freeze-hold': '', 'aria-label': 'Freeze world: hold for 1.5 seconds (Space or Enter)' }, h('span', {}, 'Hold to freeze'));
    const cancel = h('button', { type: 'button', class: 'btn', 'data-cv-freeze-cancel': '' }, 'Cancel');
    const pop = h('div', { class: 'cv-float cv-pop', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'cv-fz-t', 'data-cv-freeze-pop': '', 'data-cv-hold': '' },
      h('h2', { id: 'cv-fz-t' }, 'Freeze the world?'),
      h('p', {}, 'The kill switch: jobs pause, no command runs and no credential is minted until someone thaws it. Reads go on.'),
      h('label', { for: 'cv-why' }, 'Reason (needed, kept in the history)'), reason, h('div', { class: 'row' }, go, cancel));
    const close = () => { pop.remove(); from.setAttribute('aria-expanded', 'false'); if (from.isConnected) from.focus(); else S.el?.querySelector('[data-cv-thaw]')?.focus(); };
    reason.addEventListener('input', () => { go.disabled = !reason.value.trim(); });
    pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    cancel.addEventListener('click', close);
    holdable(go, () => act(go, async () => { killed = (await api('POST', '/api/kill', { on: true, reason: reason.value.trim() })).killed; pop.remove(); }, 'kill switch on: the world is frozen'));
    from.setAttribute('aria-expanded', 'true');
    S.el.append(pop);
    reason.focus();
  }

  // ------------------------------------------------------------------ pins: the bubble with the Inbox's own approve flow
  const target = (id) => {
    const m = S.model;
    if (!m) return null;
    if (id === 'core') return { x: m.core.x - m.core.r, y: m.core.y - m.core.r, w: m.core.r * 2, h: m.core.r * 2 };
    return m.buildings.find((b) => b.id === id) || m.districts.find((x) => x.id === id) || m.areas.find((a) => a.id === id) || m.pipes.find((p) => p.id === id) || null;
  };
  function keepVisible(p) {
    const b = stageBox(), z = S.cam.z;
    const sx = S.cam.x + p.x * z, sy = S.cam.y + p.y * z;
    if (sx < 40 || sy < 70 || sx > b.width - 60 || sy > b.height - 60) flyTo({ x: p.x - 20, y: p.y - 20, w: 40, h: 40 }, S.cam.z);
  }
  function openPin(id, fly) {
    const p = S.model && S.model.pins.find((x) => x.id === id);
    if (!p) return;
    S.open = S.open === id && !fly ? null : id;
    if (S.open && fly) flyTo({ x: p.x - 140, y: p.y - 40, w: 280, h: 200 }, 0.9);
    if (S.open && phone()) S.sheet = 'peek';
    redraw();
    const b = S.el.querySelector('[data-cv-bubble] button, [data-cv-bubble] a');
    if (S.open && b && !phone()) b.focus();
  }
  function closePin() {
    if (!S.open) return false;
    const id = S.open;
    S.open = null;
    redraw();
    S.el.querySelector(`[data-pin="${CSS.escape(id)}"]`)?.focus();
    return true;
  }
  /** The body of a pin: the approve flow of the Inbox (Approve, Reject asks why), or a blocked job with Retry. */
  function needBody(x) {
    const a = x.raw;
    const head = (label, extra) => h('div', { class: `bh k-${x.kind}` }, h('span', { class: 'g', 'aria-hidden': 'true' }, glyph(x.kind)), label, ...(extra || []), x.since ? h('span', { class: 'age' }, ageOf(x.since)) : null);
    // the Inbox's own cards, so each kind is decided here exactly as there
    const card = (el) => h('div', { class: 'cv-card', 'data-cv-card': x.kind }, el);
    const inInbox = (label) => h('div', { class: 'row' }, h('a', { class: 'btn', href: '#inbox', 'data-cv-inbox': x.id }, label || 'Open in the Inbox'));
    if (x.kind === 'decision') return [head('Decide', [a.urgency ? h('span', { class: 'env' }, a.urgency) : null]), card(decisionCard(a))];
    if (x.kind === 'knowledge') return [head('Knowledge'), h('h3', {}, x.title), h('p', { class: 'meta' }, 'Plain questions with prepared answers: what dop learned and wants a person to say yes or no to.'),
      h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#knowledge/review', 'data-cv-quick': '' }, 'Answer them'))];
    if (x.kind === 'ssh') return [head('Command', [a.tier ? h('span', { class: 'tier' }, a.tier) : null]), card(sshCard({ ssh: a, sshState: 'waiting' }, a.chat, null))];
    if (x.kind === 'issue') return [head('Issue'), card(issueApproval(a, a.chat, { state: 'waiting' }, null))];
    if (x.kind === 'sql') return [head('SQL change'), card(sqlCard(a))];
    if (x.kind === 'security') return [head('Security', [a.level ? h('span', { class: 'env' }, a.level) : null]), card(securityCard(a))];
    if (x.kind === 'profile') return [head('Profile change'), h('h3', {}, 'A change to profiles waits'), h('p', { class: 'meta' }, `It waits for ${twoPersonOff() ? 'approval' : 'a second person'}.`),
      h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#settings/workspace/profiles' }, 'Settings → Profiles'))];
    if (x.kind === 'config') {
      const mine = me && a.by === me.name;
      const ok = h('button', { class: 'btn pri', 'data-cv-approve': x.id }, 'Approve');
      ok.addEventListener('click', () => act(ok, () => api('POST', `/api/settings/proposals/${a.id}/approve`, {}), `${a.kind}/${a.name} is in force`));
      return [head('Settings change', [h('span', { class: 'tier' }, a.anyone ? 'anyone' : 'W1')]), h('h3', {}, `${a.kind}/${a.name}`), h('p', { class: 'meta' }, `v${a.version} by ${a.by}: ${a.why}`),
        a.changes && a.changes.length ? h('p', { class: 'fix' }, a.changes.join(' · ')) : null,
        a.diff && a.diff.length ? h('pre', { class: 'diff' }, a.diff.map((l) => `${l.op === '=' ? ' ' : l.op} ${l.text}`).join('\n')) : null,
        mine && !a.anyone ? (soloYou() ? soloApprove(a.name, (confirm) => api('POST', `/api/settings/proposals/${a.id}/approve`, { solo: true, confirm }), `${a.kind}/${a.name} is in force (self-approved, solo owner)`) : h('p', { class: 'meta' }, 'Waiting for a second person: you cannot approve your own change.'))
          : decideRow(ok, (comment) => api('POST', `/api/settings/proposals/${a.id}/reject`, { comment }), 'proposal rejected', `${a.kind}/${a.name}`),
        h('div', { class: 'row' }, h('a', { class: 'btn', href: cfgHref(a) }, 'Open the resource'))];
    }
    if (x.kind === 'outbox') return [head('To send', [a.target ? h('span', { class: 'env' }, a.target) : null]), card(outboxCard(a, {}))];
    if (x.kind === 'ask') return [head('Slack'), h('h3', {}, x.title), h('pre', { class: 'diff' }, String(a.text || '')), inInbox('Reply in the Inbox')];
    if (x.kind === 'approval') {
      const ok = h('button', { class: 'btn pri cv-ok', 'data-cv-approve': x.id }, 'Approve');
      ok.addEventListener('click', () => act(ok, () => api('POST', `/api/tasks/${enc(a.task)}/approve`, { step: a.step }), `${a.task}/${a.step} approved`));
      return [
        h('div', { class: 'bh' }, a.tier ? h('span', { class: 'tier' }, a.tier) : null, 'Needs you', a.env ? h('span', { class: 'env' }, a.env) : null, h('span', { class: 'age' }, ageOf(a.since))),
        h('h3', {}, `Approve the step “${a.step}”`),
        h('p', { class: 'meta' }, h('a', { class: 'key', href: `#task/${enc(a.task)}` }, a.task), ` · ${a.title}`),
        a.does ? h('p', { class: 'meta' }, a.does) : null,
        a.change ? h('pre', { class: 'diff', 'data-change': a.change.action }, a.change.diff.join('\n')) : null,
        a.change && a.requester ? h('p', { class: 'meta' }, `proposed by ${a.requester}${a.tier === 'W1' && !twoPersonOff() ? ', who cannot approve it' : ''}`) : null,
        anyoneYou() && a.fourEyes && a.requester === me.name ? selfNote() : null,
        decideRow(ok, (comment) => api('POST', `/api/tasks/${enc(a.task)}/reject`, { step: a.step, comment }), `${a.task}/${a.step} rejected`, `${a.task} ${a.step}`),
        h('div', { class: 'row' }, discussBtn(a.task)),
        !anyoneYou() && soloYou() && a.fourEyes && a.requester === me.name ? soloApprove(a.step, (confirm) => api('POST', `/api/tasks/${enc(a.task)}/approve`, { step: a.step, solo: true, confirm }), `${a.task}/${a.step} self-approved (solo owner)`) : null,
      ];
    }
    const retry = h('button', { class: 'btn pri', 'data-cv-retry': x.id }, 'Retry step');
    retry.addEventListener('click', () => act(retry, () => api('POST', `/api/tasks/${enc(a.task)}/retry`, { step: a.step }), `${a.task}: retrying ${a.step}`));
    return [
      h('div', { class: 'bh bad' }, 'Blocked', h('span', { class: 'age' }, a.since ? `for ${lasted(a.since)}` : '')),
      h('h3', {}, `${a.task}: ${a.step}`),
      h('p', { class: 'meta' }, a.title),
      h('p', { class: 'meta' }, a.cause ? `${a.cause} (${a.system})` : a.outcome || a.reason || ''),
      a.fix ? h('p', { class: 'fix' }, a.fix) : null,
      h('div', { class: 'row' }, a.retry ? retry : null, h('a', { class: 'btn', href: `#task/${enc(a.task)}` }, 'Open the task'), discussBtn(a.task)),
    ];
  }
  const discussBtn = (task) => h('button', { type: 'button', class: 'btn', 'data-cv-discuss': task, onclick: () => openChat(`task:${task}`) }, 'Discuss');
  function bubble(m) {
    const p = S.open && m.pins.find((x) => x.id === S.open);
    if (!p) return null;
    return h('div', { class: `cv-float cv-bubble${p.need.kind === 'blocked' ? ' bad' : ''}`, role: 'dialog', 'aria-label': `Needs you ${p.n}: ${p.need.title}`, 'data-cv-bubble': p.id },
      h('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: closePin }, '×'), needBody(p.need),
      p.need.service ? h('p', { class: 'meta small' }, 'on ', h('button', { type: 'button', class: 'linkish', onclick: () => select(`svc:${p.need.service}`) }, p.need.service)) : h('p', { class: 'meta small' }, 'No service is known for it: pinned on the dop core.'));
  }
  function placeBubble() {
    const el = S.el && S.el.querySelector('.cv-stage + .cv-bubble, .cv-bubble');
    const p = el && S.model && S.model.pins.find((x) => x.id === S.open);
    if (!el || !p || phone()) return;
    const b = stageBox();
    let x = S.cam.x + p.x * S.cam.z + 26, y = S.cam.y + p.y * S.cam.z - 12;
    x = Math.max(12, Math.min(x, b.width - el.offsetWidth - (S.sel || !phone() ? 350 : 12)));
    y = Math.max(70, Math.min(y, b.height - el.offsetHeight - 80));
    el.style.left = `${x}px`; el.style.top = `${y}px`;
  }

  // ------------------------------------------------------------------ inspector: what a selected place is, with links to its page
  function select(id) {
    S.sel = id;
    if (phone()) S.sheet = 'peek';
    redraw();
    const t = target(id);
    if (t && id !== 'core') flyTo(t, Math.max(S.cam.z, 0.8));
    S.el.querySelector('[data-cv-inspector] h2')?.focus();
  }
  /** What is known about a service: its facts (a person's, or learned from work: marked so), and what the learn step found about it lately. */
  function facts(name, box) {
    const c = S.facts.get(name);
    const mine = (node) => node === `service:${name}` || String(node || '').startsWith(`service:${name}/`);
    const fill = (v, l) => {
      const conf = v.facts.filter((f) => f.status !== 'proposed');
      const prop = v.facts.filter((f) => f.status === 'proposed').length;
      const learned = l ? [...l.recent, ...l.review].filter((x) => x.kind !== 'fact' && mine(x.node)).slice(0, 5) : [];
      box.replaceChildren(...[
        conf.length ? h('ul', { class: 'facts', 'data-cv-facts': name }, conf.slice(0, 8).map((f) => h('li', {}, f.text, f.source && f.source.kind === 'learned' ? h('span', { class: 'lt', title: 'learned from work' }, ' learned') : null))) : h('p', { class: 'muted' }, 'Nothing known about it yet.'),
        conf.length > 8 ? h('p', { class: 'muted small' }, `and ${conf.length - 8} more on the service page`) : null,
        learned.length ? [h('h3', {}, 'Learned lately'), h('ul', { class: 'facts', 'data-cv-learned': name }, learned.map((x) => h('li', {}, x.title || '', x.status === 'review' ? h('span', { class: 'lt' }, ' to review') : null)))] : null,
        prop ? h('p', { class: 'muted small' }, `${prop} more to review: `, h('a', { href: '#knowledge/review' }, 'Knowledge → To review')) : null].flat().filter(Boolean));
    };
    if (c && Date.now() - c.at < 30e3) { fill(c.v, c.l); return; }
    box.replaceChildren(h('p', { class: 'muted' }, 'Reading what is known…'));
    Promise.all([api('GET', `/api/knowledge/services/${enc(name)}`), api('GET', '/api/knowledge/learned?days=30').catch(soft(null))])
      .then(([v, l]) => { S.facts.set(name, { at: Date.now(), v, l }); if (box.isConnected) fill(v, l); })
      .catch((e) => { if (box.isConnected) box.replaceChildren(h('p', { class: 'muted' }, e.message)); });
  }
  function inspector(id, m, d) {
    // the card is in the rail's (the sheet's) place: "Needs you › Service" goes back to it, as Esc does (no "← Back", owner 2026-12-23)
    const back = () => { S.sel = null; redraw(); S.el.querySelector('.cv-stage')?.focus(); };
    const what = id === 'core' ? 'dop core' : m.buildings.some((x) => x.id === id) ? 'Service' : m.districts.some((x) => x.id === id) ? 'Team'
      : m.areas.some((x) => x.id === id) ? (m.areas.find((x) => x.id === id).kind === 'pool' ? 'Worker pool' : 'Cluster') : m.pipes.some((x) => x.id === id) ? 'Source' : null;
    const head = (title, sub) => [panelCrumb(['Needs you', back, { 'data-cv-back': '', title: 'Back to what needs you (Esc)' }], what), h('h2', { tabindex: '-1' }, title), sub ? h('p', { class: 'muted' }, sub) : null];
    const b = m.buildings.find((x) => x.id === id);
    if (b) {
      const dist = m.districts.find((x) => x.id === b.district);
      const box = h('div', { 'data-cv-facts-box': '' });
      facts(b.name, box);
      const pins = m.pins.filter((p) => p.target === b.id), curs = m.cursors.filter((c) => c.target === b.id);
      return [head(b.title, `${dist ? dist.label : ''}${dist && dist.sub ? ` · ${dist.sub}` : ''} · ${HEALTH_TEXT[b.health]}`),
        b.description ? h('p', {}, b.description) : null,
        pins.length ? [h('h3', {}, 'Needs you here'), pins.map(needRow)] : null,
        curs.length ? [h('h3', {}, 'At work here'), curs.map(agentRow)] : null,
        h('h3', {}, 'What is known'), box,
        b.deps.length ? h('p', { class: 'muted' }, `Needs: ${b.deps.join(', ')}`) : null,
        h('div', { class: 'row' }, h('a', { class: 'btn', href: `#knowledge/service/${enc(b.name)}`, 'data-cv-open': 'service' }, 'Open the service page'))];
    }
    const x = m.districts.find((q) => q.id === id);
    if (x) return [head(x.label, x.sub ? `Team · ${x.sub}` : 'Team'), h('ul', { class: 'plain' }, x.services.map((sid) => { const s = m.buildings.find((q) => q.id === sid); return h('li', {}, h('button', { type: 'button', class: 'linkish', onclick: () => select(sid) }, s.title), h('span', { class: 'muted' }, ` · ${HEALTH_TEXT[s.health]}`)); })),
      x.team ? h('div', { class: 'row' }, h('a', { class: 'btn', href: `#knowledge/tree/${enc(`team:${x.team}`)}` }, 'Open in Knowledge')) : null];
    const a = m.areas.find((q) => q.id === id);
    if (a) return [head(a.label, `${a.kind === 'pool' ? 'Worker pool' : a.kind === 'known' ? 'Learned by the knowledge' : 'Cluster'} · ${STATE_TEXT[a.state]}${a.note ? ` · ${a.note}` : ''}`),
      h('ul', { class: 'plain' }, a.nodes.map((n) => h('li', {}, h('span', { class: `dotc ${n.state}`, 'aria-hidden': 'true' }), n.name, h('span', { class: 'muted' }, ` · ${STATE_TEXT[n.state]}`)))), a.more ? h('p', { class: 'muted' }, `and ${a.more} more`) : null,
      h('div', { class: 'row' }, h('a', { class: 'btn', href: a.kind === 'pool' ? '#settings/infrastructure/workers' : a.kind === 'known' ? '#knowledge' : `#knowledge/node/cluster/${enc(a.id.slice('cluster:'.length))}?tab=status` }, a.kind === 'pool' ? 'Open Settings → Workers' : a.kind === 'known' ? 'Open Knowledge' : 'Open the cluster page'))];
    const p = m.pipes.find((q) => q.id === id);
    if (p) return [head(p.name, `${p.kind === 'Source' ? 'Operator source' : p.kind} · ${p.type} · ${p.state}`), h('p', {}, p.tone === 'ok' ? 'Data flows in.' : p.tone === 'crit' ? 'Its last look failed: open Sources for the reason.' : p.tone === 'warn' ? 'On, but nothing was heard lately.' : 'Switched off.'),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '#sources' }, 'Open Sources'))];
    if (id === 'core') return [head('dop core', `${many(m.pipes.length, 'source')} flow in · ${many(d.fl.workers.length, 'job')} running${d.fl.wip ? ` of ${d.fl.wip} at a time` : ''}`),
      m.pins.filter((q) => q.target === 'core').length ? [h('h3', {}, 'Needs you, no service known'), m.pins.filter((q) => q.target === 'core').map(needRow)] : null,
      m.cursors.filter((c) => c.target === 'core').length ? [h('h3', {}, 'At work, no service known'), m.cursors.filter((c) => c.target === 'core').map(agentRow)] : null,
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '#settings/infrastructure/workers' }, 'Settings → Workers'), h('a', { class: 'btn', href: '#inbox' }, 'Inbox'))];
    return [head('Not on the map any more'), h('p', { class: 'muted' }, 'It was removed or renamed.')];
  }

  // ------------------------------------------------------------------ the list: the same map for screen readers and as a view
  function list(m, d) {
    const sec = (title, ...kids) => h('section', {}, h('h2', {}, title), ...kids);
    return h('section', { class: S.list ? 'cv-list on' : 'cv-list sr', tabindex: '-1', 'aria-label': 'The canvas as a list', 'data-cv-list': '' },
      sec(`Needs you (${m.pins.length})`, m.pins.length ? h('ol', {}, m.pins.map((p) => h('li', {}, h('button', { type: 'button', class: 'linkish', 'data-list-pin': p.id, onclick: () => { S.list = false; openPin(p.id, true); } }, p.need.title), ` · task ${p.need.task} · ${p.need.service ? `service ${p.need.service}` : 'no service known'}${p.need.since ? ` · ${ago(p.need.since)}` : ''}`)))
        : h('p', {}, 'Nothing waits for you.'), d.elsewhere ? h('p', {}, h('a', { href: '#inbox' }, `${many(d.elsewhere, 'more item')} in the Inbox`)) : null),
      sec(`Teams and services (${m.buildings.length})`, m.districts.length ? m.districts.map((x) => h('div', {}, h('h3', {}, x.label, x.sub ? ` · ${x.sub}` : ''),
        h('ul', {}, x.services.map((sid) => { const s = m.buildings.find((q) => q.id === sid); return h('li', {}, h('button', { type: 'button', class: 'linkish', 'data-list-svc': s.name, onclick: () => { S.list = false; select(sid); } }, s.title), ` · ${HEALTH_TEXT[s.health]}${s.needs.length ? ` · ${many(s.needs.length, 'item')} waiting` : ''}${s.agents.length ? ` · ${many(s.agents.length, 'job')} running` : ''}`); }))))
        : h('p', {}, 'No services yet: add teams and services in ', h('a', { href: '#knowledge/tree' }, 'Knowledge'), '.')),
      sec(`Clusters and worker pools (${m.areas.length})`, m.areas.length ? h('ul', {}, m.areas.map((a) => h('li', {}, h('button', { type: 'button', class: 'linkish', onclick: () => { S.list = false; select(a.id); } }, a.label), ` · ${STATE_TEXT[a.state]} · ${many(a.nodes.length + a.more, 'node')}`))) : h('p', {}, 'None read yet.')),
      sec(`Agents at work (${m.cursors.length})`, m.cursors.length ? h('ul', {}, m.cursors.map((c) => h('li', {}, `${c.agent.sub || c.label} · ${c.label.toLowerCase()}${c.agent.task ? ` · ${c.agent.task}` : ''}${c.agent.service ? ` · on ${c.agent.service}` : ''}`))) : h('p', {}, 'No job runs now.')),
      sec(`Sources (${m.pipes.length})`, m.pipes.length ? h('ul', {}, m.pipes.map((p) => h('li', {}, h('a', { href: '#sources' }, p.name), ` · ${p.state}`))) : h('p', {}, h('a', { href: '#sources' }, 'Connect a source'))),
      sec(`Inbox tray (${d.notes.length})`, d.notes.length ? h('ul', {}, d.notes.map((n) => h('li', {}, h('a', { href: n.href }, n.title), n.sub ? ` · ${n.sub}` : ''))) : h('p', {}, 'Nothing to read.')));
  }

  // ------------------------------------------------------------------ the phone: a map with a bottom sheet
  function sheet(m, d) {
    const states = ['min', 'peek', 'full'];
    const handle = h('button', { type: 'button', class: 'grab', 'aria-label': `Sheet: ${S.sheet === 'full' ? 'make smaller' : 'make larger'}`, 'data-cv-sheet-handle': S.sheet,
      onclick: () => { S.sheet = states[(states.indexOf(S.sheet) + 1) % 3]; redraw(); } }, h('span', { 'aria-hidden': 'true' }));
    let y0 = null;
    handle.addEventListener('pointerdown', (e) => { y0 = e.clientY; handle.setPointerCapture?.(e.pointerId); });
    handle.addEventListener('pointerup', (e) => {
      if (y0 === null) return;
      const dy = e.clientY - y0; y0 = null;
      if (Math.abs(dy) < 24) return;
      e.preventDefault();
      S.sheet = states[Math.max(0, Math.min(2, states.indexOf(S.sheet) + (dy < 0 ? 1 : -1)))];
      redraw();
    });
    handle.addEventListener('click', (e) => { if (e.defaultPrevented) e.stopImmediatePropagation(); }, true);
    const card = (p) => {
      const x = p.need;
      const openIt = S.open === p.id;
      return h('div', { class: `scard${openIt ? ' on' : ''}${x.kind === 'blocked' ? ' bad' : ''}`, 'data-scard': p.id },
        h('div', { class: 'sch' }, h('span', { class: `num${x.kind === 'blocked' ? ' bad' : ''}`, 'aria-hidden': 'true' }, String(p.n)), h('span', { class: 'chip' }, x.service || 'no service'), h('span', { class: 'muted' }, [x.task || KIND_WORD[x.kind], ageOf(x.since)].filter(Boolean).join(' · ')),
          h('button', { type: 'button', class: 'btn sm', 'data-scard-map': p.id, onclick: () => { const t = S.model.pins.find((q) => q.id === p.id); S.sheet = 'min'; S.open = p.id; redraw(); flyTo({ x: t.x - 60, y: t.y - 40, w: 120, h: 120 }, 0.7); } }, 'Map')),
        needBody(x).slice(1));
    };
    const chatTab = S.sheetTab === 'chat' && chatOpen();
    const tab = (k, label, n) => h('button', { type: 'button', role: 'tab', class: 'stab', 'aria-selected': String((k === 'chat') === chatTab), 'data-cv-sheet-tab': k,
      onclick: () => { if (k === 'chat') openChat(); else { S.sheetTab = 'needs'; redraw(); } } }, label, n !== undefined ? h('span', { class: 'cnt' }, String(n)) : null);
    const body = chatTab ? [h('div', { class: 'sheet-chat', 'data-cv-sheet-chat': '' })] : S.sel ? inspector(S.sel, m, d) : [
      m.pins.length ? m.pins.map(card) : h('p', { class: 'muted pad', 'data-cv-clear': '' }, 'Nothing waits for you.'),
      d.elsewhere ? h('a', { class: 'more', href: '#inbox' }, `${many(d.elsewhere, 'more item')} in the Inbox →`) : null,
      h('h3', {}, 'Agents at work'), m.cursors.length ? m.cursors.map(agentRow) : h('p', { class: 'muted' }, 'No job runs now.'),
      h('h3', {}, 'Inbox tray'), d.notes.length ? h('div', { class: 'notes-row' }, d.notes.map((n) => h('a', { class: `note ${n.cls}`, href: n.href }, h('b', {}, n.title), n.sub ? h('small', {}, n.sub) : null))) : h('p', { class: 'muted' }, 'Nothing to read.'),
      h('h3', {}, 'Sources'), sourceChips(m)];
    return h('section', { class: `cv-sheet${chatTab ? ' chat' : ''}`, 'data-sheet': S.sheet, 'aria-label': 'Needs you and what is going on' }, handle,
      h('div', { class: 'shh' }, h('h2', { class: 'vh' }, 'Needs you'), h('div', { class: 'stabs', role: 'tablist', 'aria-label': 'Sheet' }, tab('needs', 'Needs you', m.pins.length), tab('chat', 'Chat')), freezeButton()),
      h('div', { class: 'shb' }, body));
  }

  // ------------------------------------------------------------------ search (Ctrl/Cmd-K)
  function palette() {
    if (!S.model || document.querySelector('[data-cv-palette]')) return;
    const all = L().places(S.model);
    const back = document.activeElement;
    const input = h('input', { type: 'search', placeholder: 'Jump to a service, team, cluster, source or pin…', 'aria-label': 'Jump to', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'cv-pal-list', 'aria-autocomplete': 'list', 'data-cv-pal-input': '' });
    const ul = h('ul', { id: 'cv-pal-list', role: 'listbox', 'aria-label': 'Places' });
    let hits = [], at = 0;
    const show = () => {
      const q = input.value.trim().toLowerCase();
      // the exact name first, then names that start with it, then the rest in map order
      const rank = (p) => { const l = p.label.toLowerCase(); return l === q ? 0 : l.startsWith(q) ? 1 : 2; };
      hits = (q ? all.filter((p) => q.split(/\s+/).every((w) => p.words.includes(w))).map((p, i) => [rank(p), i, p]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2])
        : all.filter((p) => p.kind === 'needs you' || p.kind === 'team')).slice(0, 12);
      at = Math.min(at, Math.max(0, hits.length - 1));
      ul.replaceChildren(...hits.map((p, i) => { const li = h('li', { role: 'option', id: `cv-pal-${i}`, 'aria-selected': String(i === at), class: i === at ? 'sel' : '', 'data-pal-hit': p.id }, h('span', {}, p.label), h('small', {}, p.kind, p.sub ? ` · ${p.sub}` : '')); li.addEventListener('mousedown', (e) => { e.preventDefault(); go(i); }); return li; }),
        ...(hits.length ? [] : [h('li', { class: 'none' }, 'Nothing matches.')]));
      input.setAttribute('aria-activedescendant', hits.length ? `cv-pal-${at}` : '');
    };
    const close = (refocus) => { wrap.remove(); if (refocus && back && back.isConnected) back.focus(); };
    const go = (i) => {
      const p = hits[i];
      if (!p) return;
      close(false);
      if (p.id.startsWith('pin:')) openPin(p.id.slice(4), true);
      else select(p.id);
    };
    input.addEventListener('input', () => { at = 0; show(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); at = Math.min(hits.length - 1, at + 1); show(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, at - 1); show(); }
      else if (e.key === 'Enter') { e.preventDefault(); go(at); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    });
    const wrap = h('div', { class: 'cv-pal', 'data-cv-palette': '', 'data-cv-hold': '', onmousedown: (e) => { if (e.target === wrap) close(true); } },
      h('div', { class: 'palb', role: 'dialog', 'aria-label': 'Jump to' }, input, ul));
    S.el.append(wrap);
    show();
    input.focus();
  }

  // ------------------------------------------------------------------ input: pan, zoom, keys
  function wire(stage) {
    const pts = new Map();
    let last = null, pinch = null, moved = 0;
    // a drag may start anywhere on the ground, on a building or a district too (a click without a move still opens it);
    // not on a pin, a link or the bubble. The pointer is captured only once it moved, so a plain click reaches its target.
    stage.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || e.target.closest('.cv-pin,a,input,textarea,.cv-bubble')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      last = { x: e.clientX, y: e.clientY }; moved = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: S.cam.z }; }
      stage.classList.add('panning');
    });
    stage.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch) {
        const [a, b] = [...pts.values()], r = stage.getBoundingClientRect();
        const dd = Math.hypot(a.x - b.x, a.y - b.y);
        S.cam = L().zoomAt(S.cam, (pinch.z * dd / pinch.d) / S.cam.z, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
        apply();
        return;
      }
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY }; moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 4 && !stage.hasPointerCapture?.(e.pointerId)) stage.setPointerCapture?.(e.pointerId);
      S.cam = { ...S.cam, x: S.cam.x + dx, y: S.cam.y + dy };
      apply();
    });
    const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) stage.classList.remove('panning'); if (pts.size === 1) last = [...pts.values()][0]; };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    // after a drag no click goes through; a click on empty ground closes the bubble
    stage.addEventListener('click', (e) => { if (moved > 4) { e.stopPropagation(); e.preventDefault(); moved = 0; } }, true);
    stage.addEventListener('click', (e) => { if (!e.target.closest('button,a,.cv-bubble') && S.open) closePin(); });
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) { S.cam = L().zoomAt(S.cam, Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, e.clientY - r.top); }
      else S.cam = { ...S.cam, x: S.cam.x - e.deltaX, y: S.cam.y - e.deltaY };
      apply();
    }, { passive: false });
  }
  let keysOn = false;
  function keys() {
    if (keysOn) return;
    keysOn = true;
    document.addEventListener('keydown', (e) => {
      if (!S.el || !S.el.isConnected || route().view !== 'canvas') return;
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); palette(); return; }
      const t = e.target;
      if (t.closest && (t.closest('input,textarea,select,[contenteditable],dialog,[data-cv-palette],.dd-pop,[role=menu]'))) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const step = e.shiftKey ? 240 : 60;
      const pan = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      // arrows pan where they would not move a menu or a list
      if (pan && !(t.closest && t.closest('.cv-rail,.cv-sheet,.cv-list.on,nav,.cv-chat,.cv-bubble'))) { e.preventDefault(); S.cam = { ...S.cam, x: S.cam.x + pan[0], y: S.cam.y + pan[1] }; apply(); return; }
      if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.25); return; }
      if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(1 / 1.25); return; }
      if (e.key === '0') { e.preventDefault(); fitAll(true); return; }
      if (e.key === '/' || e.key === ':') { e.preventDefault(); palette(); return; }
      if (e.key === 'l' || e.key === 'L') { e.preventDefault(); cycleLayer(); return; }
      if ((e.key === 'c' || e.key === 'C') && !(t.closest && t.closest('.cv-chat'))) { e.preventDefault(); openChat(); return; }
      if (/^[1-9]$/.test(e.key) && S.model) { const p = S.model.pins[Number(e.key) - 1]; if (p) { e.preventDefault(); openPin(p.id, true); } return; }
      if (e.key === 'Escape') { if (document.querySelector('[data-cv-freeze-pop]')) return; if (closePin()) { e.preventDefault(); return; } if (S.sel) { e.preventDefault(); S.sel = null; redraw(); S.el.querySelector('.cv-stage')?.focus(); } }
    });
    addEventListener('resize', () => { if (S.el && S.el.isConnected) apply(); });
  }

  // ------------------------------------------------------------------ mount and redraw
  function redraw() {
    if (!S.el || !S.data) return;
    const m = S.model, d = S.data;
    // what had the focus, found again after the redraw (a pin, a rail row, a button of the chrome)
    const f = document.activeElement;
    const key = f && f.closest && (f.closest('[data-pin]') ? `[data-pin="${CSS.escape(f.closest('[data-pin]').dataset.pin)}"]` : f.closest('[data-att]') ? `[data-att="${CSS.escape(f.closest('[data-att]').dataset.att)}"]`
      : f.matches('.cv-stage') ? '.cv-stage' : f.matches('[data-cv-list-toggle],[data-cv-fit],[data-cv-zoom-in],[data-cv-zoom-out],[data-cv-freeze],[data-cv-thaw],[data-cv-sheet-handle]') ? [...f.attributes].find((a) => a.name.startsWith('data-cv-'))?.name : null);
    const stage = S.el.querySelector('.cv-stage');
    stage.replaceChildren(world(m, d));
    S.el.dataset.frozen = killed ? 'true' : 'false';
    S.el.dataset.layer = layer();
    const parts = [crumbs(), rail(m, d), tray(d), miniSvg(m), tools(), legend(m, d), bubble(m), sheet(m, d), list(m, d),
      killed ? h('div', { class: 'cv-frozenbar', role: 'status', 'data-killed': '' }, h('b', {}, 'World frozen'), h('span', {}, `${killed.reason}. Jobs paused, no command runs, no credential is minted; reads go on.`)) : null];
    // keep the freeze popover and the palette while the page redraws
    const keepEls = [...S.el.querySelectorAll('[data-cv-freeze-pop],[data-cv-palette]'), ...(S.chat ? [S.chat.wrap] : [])];
    // the chat in the sheet is moved, not made again (on a phone): taken out first, so it outlives the old sheet
    const ae = document.activeElement;
    const cf = S.chat && S.chat.panel.el.contains(ae) ? { el: ae, sel: ae === S.chat.panel.box ? [ae.selectionStart, ae.selectionEnd] : null, top: S.chat.panel.log.scrollTop } : null;
    if (S.chat && phone() && S.chat.panel.el.closest('.cv-sheet')) S.chat.wrap.append(S.chat.panel.el);
    for (const c of [...S.el.children]) if (c !== stage && !keepEls.includes(c)) c.remove();
    S.el.append(...parts.filter(Boolean));
    for (const k of keepEls) S.el.append(k);
    if (S.chat && chatOpen()) mountChat(); else if (S.chat) placeChat();
    if (cf && cf.el.isConnected) { cf.el.focus({ preventScroll: true }); if (cf.sel) cf.el.setSelectionRange(...cf.sel); S.chat.panel.log.scrollTop = cf.top; }
    apply();
    if (key) { const g = S.el.querySelector(key.startsWith('data-') ? `[${key}]` : key); if (g) g.focus({ preventScroll: true }); }
  }
  /** A bubble or a sheet card with text typed and not sent (an outbox draft, a decision's answer): the map waits. */
  const typingHere = () => !!S.el && [...S.el.querySelectorAll('.cv-bubble textarea, .cv-bubble input[type=text], .cv-sheet [data-scard] textarea, .cv-sheet [data-scard] input[type=text]')].some((e) => e.value !== e.defaultValue);
  async function view(byItself) {
    if (byItself && (held() || typingHere())) return;
    // live updates: at most one reload of the map every 4 s; what a person does redraws at once
    const since = Date.now() - (S.loadedAt || 0);
    if (byItself && since < 4000 && S.el && S.el.isConnected) {
      clearTimeout(S.later);
      S.later = setTimeout(() => { if (route().view === 'canvas') refresh(true); }, 4000 - since);
      return;
    }
    S.loadedAt = Date.now();
    const d = await load();
    if (route().view !== 'canvas') return; // the person went elsewhere while it loaded
    if (byItself && (held() || typingHere())) return;
    S.data = d;
    S.model = L().build({ nodes: d.map.nodes, edges: d.map.edges, clusters: d.clusters, pools: d.pools, sources: d.sources, needs: d.needs, agents: d.agents });
    if (S.open && !S.model.pins.some((p) => p.id === S.open)) S.open = null;
    if (S.sel && !target(S.sel)) S.sel = null;
    document.title = inboxCount ? `(${inboxCount}) Canvas · dop` : 'Canvas · dop';
    if (!S.el || !S.el.isConnected) {
      const stage = h('div', { class: 'cv-stage', tabindex: '0', role: 'region', 'aria-roledescription': 'canvas', 'aria-label': 'Map of this profile. Arrows pan, plus and minus zoom, 0 fits all, 1 to 9 open a pin, Ctrl+K or / jumps. Tab reaches the pins.', 'data-cv-stage': '' });
      S.el = h('div', { class: 'cv', 'data-canvas': '', 'data-level': 'mid' }, stage);
      $app.replaceChildren(S.el);
      if (S.chat) S.chat.wrap.remove();
      wire(stage);
      keys();
      S.fitted = false;
    }
    redraw();
    if (!S.fitted) { S.fitted = true; S.cam = S.cam || { x: 0, y: 0, z: 1 }; home(); }
    // the chat as this person left it: open again where it was
    if (chatOpen() && !S.chat) openChat(undefined, true).catch(() => undefined);
  }
  /** For the tests: the camera now. */
  const camera = () => (S.cam ? { ...S.cam } : null);

  window.dopCanvas = { view, enabled, personal, setPersonal, camera, layer };
})();
