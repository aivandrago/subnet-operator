// dop · Knowledge (#knowledge[/<tab>…]): To review, the tree and its nodes, the map, what dop learned, the knowledge
// from git. A part of the page loaded when its address opens (UI_PARTS in shell.js); it uses the page's helpers,
// read when it runs.
'use strict';
const lookKey = () => `${document.documentElement.dataset.theme}/${document.documentElement.dataset.skin || ''}`;
/** "Ask about this" on a node of the sphere or an entity page: its conversation in a drawer beside the page (a sheet on a phone). */
async function askAbout(node) {
  const ctx = `node:${node}`;
  if (drawerChat && drawerChat.ctx === ctx) { drawerChat.open(true); drawerChat.focus(); return; }
  if (drawerChat) { drawerChat.el.remove(); document.body.classList.remove('kchat-on'); }
  const d = await api('GET', '/api/chat').catch(() => ({ agent: null, chats: [] }));
  const p = chatPanel(d, { mode: 'drawer', context: ctx, fixed: true, noAgentOk: true, onShow: (on) => document.body.classList.toggle('kchat-on', on),
    onClose: () => { p.el.remove(); document.body.classList.remove('kchat-on'); if (drawerChat === p) drawerChat = null; } });
  p.ctx = ctx;
  p.el.setAttribute('data-kchat', node);
  drawerChat = p;
  document.body.append(p.el);
  requestAnimationFrame(() => p.open(true));
  await p.start();
  p.focus();
}
// ---------------------------------------------------------------- maps (Fleet, Knowledge): one look, one set of helpers
/** The colours of a map canvas, read from the page's theme (light or dark) when the map is drawn. */
function mapColours() {
  const css = getComputedStyle(document.documentElement);
  const col = (n) => css.getPropertyValue(n).trim() || '#888';
  return { sk: col('--o-sk'), al: col('--o-al'), am: col('--o-am'), sn: col('--o-sn'), ot: col('--o-ot'), do: col('--o-do'), fo: col('--o-fo'), wd: col('--o-wd'), kw: col('--o-kw'), ink: col('--ink2'), ink1: col('--ink'), mute: col('--faint'), line: col('--line'), you: col('--you'), bad: col('--bad'), ok: col('--ok'), wt: col('--wt'), focus: col('--focus'), panel: col('--panel'), run: col('--run'), teal: col('--blk-teal'), bg: col('--bg'), pri: col('--pri'), sans: col('--sans') };
}
/**
 * The full-screen button of a map: the Fullscreen API on the map's box, or, where it is missing or refused (iPhone
 * Safari), a fixed overlay over the page. The same button or Esc leaves. The canvas follows its new size by itself
 * (a ResizeObserver redraws it at the screen's pixel ratio).
 */
function mapFullButton(box) {
  const b = h('button', { type: 'button', 'aria-label': 'Full screen', title: 'Full screen', 'aria-pressed': 'false', 'data-map-full': '' }, '⛶');
  const on = () => document.fullscreenElement === box || box.classList.contains('mapover');
  const sync = () => {
    if (!box.isConnected) { document.removeEventListener('fullscreenchange', sync); document.removeEventListener('keydown', esc); document.body.classList.remove('mapfull-on'); return; }
    const v = on(); box.classList.toggle('isfull', v); b.setAttribute('aria-pressed', String(v));
    b.setAttribute('aria-label', v ? 'Leave full screen' : 'Full screen'); b.title = v ? 'Leave full screen (Esc)' : 'Full screen'; b.textContent = v ? '✕' : '⛶';
    document.body.classList.toggle('mapfull-on', v);
  };
  const esc = (e) => { if (e.key === 'Escape' && box.classList.contains('mapover')) { box.classList.remove('mapover'); sync(); } };
  b.addEventListener('click', async () => {
    if (on()) { if (document.fullscreenElement === box) await document.exitFullscreen().catch(() => undefined); box.classList.remove('mapover'); }
    else if (box.requestFullscreen && document.fullscreenEnabled !== false) { try { await box.requestFullscreen(); } catch { box.classList.add('mapover'); } }
    else box.classList.add('mapover');
    // drawn anew meanwhile (a live redraw with new data made a new map): the map on screen now goes full screen
    if (!box.isConnected) {
      const a = [...box.attributes].find((x) => x.name.startsWith('data-'));
      const next = a ? document.querySelector(`[${a.name}] [data-map-full]`) : null;
      if (next && next !== b && next.getAttribute('aria-pressed') !== 'true') next.click();
    }
    sync();
  });
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('keydown', esc);
  // a map drawn anew while it was full screen comes back as the overlay (a new full screen needs a click)
  b.overlay = () => { box.classList.add('mapover'); sync(); };
  return b;
}
/** The buttons in the corner of a map: [text, label, onclick]. */
const mapZoomBar = (btns) => h('div', { class: 'fmap-z' }, btns.map(([t, label, fn]) => h('button', { type: 'button', 'aria-label': label, title: label, onclick: fn }, t)));
function fib(n, i) { const y = n === 1 ? 0 : 1 - (2 * (i + 0.5)) / n; const r = Math.sqrt(1 - y * y); const a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; }
const PT_STATE = { ok: 'ok', symptom: 'warn', error: 'bad', silent: 'wt', unread: 'wt' };
/** A cluster's Status: { el, sig }, or the line that dop reads nothing of it. */
async function clusterStatus(name) {
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  const [cl, f, pe] = await Promise.all([api('GET', '/api/fleet/clusters'), api('GET', '/api/fleet').catch(soft), api('GET', '/api/prod?subjects=1').catch(soft)]);
  if (pe && pe.subjects) fleetEnv = new Map(pe.subjects.map((x) => [x.key, x]));
  const c = cl.clusters.find((x) => x.name === name || x.title === name);
  if (!c) return { sig: 'none', el: h('div', { class: 'stbox', 'data-status': 'none' }, h('p', { class: 'muted', 'data-cluster-missing': '' }, `dop reads no cluster ${name} in this profile: no operator reads it and no DOP Cluster Agent joined from it. `, h('a', { href: SRV_HOME }, 'Servers & clusters'), ' has + Add cluster.')) };
  const a = c.agent;
  const src = new Map(((f && f.operators) || []).filter((o) => o.kind === 'Source').map((o) => [o.name, o]));
  const seen = Math.max(a && a.lastSeen ? a.lastSeen : 0, ...c.operators.map((o) => { const s = src.get(o.source); return s && s.read && s.read.at ? s.read.at : 0; }));
  const st = a && a.state !== 'connected' ? [a.state === 'waiting' ? 'wt' : 'warn', `agent ${AGENT_STATE[a.state]}`] : CL_STATE[c.state] || ['', c.state];
  const bad = c.nodes.filter((x) => x.state !== 'ok').length;
  const firing = c.operators.reduce((n, o) => { const s = src.get(o.source); return n + (s && s.type === 'alertmanager' && s.read ? s.read.firing || 0 : 0); }, 0);
  const now = statusNow([
    ['State', [odPill(st[0] === 'you' ? 'warn' : st[0], st[1]), c.why ? h('span', { class: 'muted' }, ` ${c.why}`) : null], 'state'],
    ['Nodes', c.nodes.length ? `${c.nodes.length}${bad ? ` · ${bad} not fine` : ' · all fine'}` : 'none reported', 'nodes'],
    ['Alerts firing', c.hosts.length || firing ? `${firing || '?'}${c.hosts.length ? ` · hosts with alerts: ${c.hosts.join(', ')}` : ''}` : 'none', 'alerts'],
    a && a.counts ? ['Workloads', `${many(a.counts.workloads, 'workload')} · ${a.counts.notReady ? `${a.counts.notReady} pods not ready` : 'all pods ready'} · ${many(a.counts.warnings, 'warning')} in the last hour`, 'load'] : null,
    ['Last read by dop', seen ? h('time', { datetime: new Date(seen).toISOString(), title: when24(seen) }, ago(seen)) : 'not read yet', 'seen'],
    ['Access', [h('b', {}, 'read-only'), a ? ' · Kubernetes through the DOP Cluster Agent: get, list, watch; never Secrets, exec or port-forward' : c.name === 'own' ? ' · Kubernetes: the cluster dop runs in, by its service account' : ' · Kubernetes: what its operators\' sources read'], 'access'],
    ['Source', a ? `DOP Cluster Agent${a.agent ? ` ${a.agent}` : ''}${a.namespaces && a.namespaces.length ? ` · namespaces ${a.namespaces.join(', ')}` : ''}` : c.operators.length ? c.operators.map((o, i) => [i ? ', ' : '', h('a', { href: hasDash(o.type) ? dashHref(o.type, o.source) : opHref(o.source), 'data-status-src': o.source }, o.source)]) : 'no source reads it', 'source'],
  ]);
  const env = envBox('cluster', c.name);
  const readNow = h('div', { class: 'stnow ckbox', 'data-check-box': c.name }, h('div', { class: 'ckhead' }, h('h3', {}, 'Read'), clusterReadButton(c, a), h('span', { class: 'muted small', 'data-check-why': 'cluster' }, clusterReadWhy(c, a))));
  const fact = (x, k) => (x.facts.find((y) => y[0] === k) || [])[1] || '–';
  const parts = a ? agentClusterParts(c) : [
    c.read ? null : h('div', { class: 'od-banner' }, c.why),
    odCard('Operators here', String(c.operators.length), 'The sources that read this cluster, or would.',
      odTable(['Source', 'Operator', 'State', ''], c.operators.map((o) => h('tr', { 'data-cluster-op': o.source }, h('td', { class: 'odm' }, o.source), h('td', {}, badge(o.type), ' ', opOf(o.type)[1]),
        h('td', {}, o.read ? odPill('ok', 'read') : [odPill('wt', 'not read'), o.note ? h('div', { class: 'muted' }, o.note) : null]),
        h('td', {}, hasDash(o.type) ? h('a', { href: dashHref(o.type, o.source) }, 'Open dashboard') : h('a', { href: opHref(o.source) }, 'Its card')))))),
    odCard('Nodes', String(c.nodes.length), 'What the SKT agent on every node reports (its NodeTuningState): kernel, agent, what it holds, its last sample.',
      pagedTable(['Node', 'State', 'Kernel', 'Agent', 'Holds', 'Last sample'], c.nodes.slice().sort((p, q) => (p.state === 'ok') - (q.state === 'ok')), `nodes:${c.name}`, (x) => h('tr', { 'data-node': x.name },
        h('td', { class: 'odm' }, x.server ? h('a', { href: serverHref(x.server) }, x.name) : x.name, h('div', { class: 'muted' }, x.source)),
        h('td', {}, odPill(PT_STATE[x.state] || 'wt', (MAP_STATE[x.state] || ['', x.state])[1]), fact(x, 'Fault') !== '–' ? h('div', { class: 'badc' }, fact(x, 'Fault')) : null),
        h('td', { class: 'odm' }, fact(x, 'Kernel')), h('td', { class: 'odm' }, fact(x, 'Agent')), h('td', { class: 'odm' }, fact(x, 'Held')), h('td', { class: 'muted' }, fact(x, 'Last sample'))),
      c.read ? 'No NodeTuningState: SKT is not read here, or its agent runs on no node.' : 'Not read: nothing is known of its nodes.')),
    c.scopes.length ? odCard('Scopes', String(c.scopes.length), 'The scopes of the Alert and Subnet Operators in this cluster.',
      odTable(['Scope', 'Operator', 'State', 'Facts'], c.scopes.map((x) => h('tr', { 'data-scope': x.name }, h('td', { class: 'odm' }, x.name), h('td', {}, badge(x.type), ' ', x.source), h('td', {}, odPill(PT_STATE[x.state] || 'wt', (MAP_STATE[x.state] || ['', x.state])[1])),
        h('td', { class: 'muted' }, x.facts.map(([k, v]) => `${k}: ${v}`).join(' · ')))))) : null,
    c.hosts.length ? odCard('Hosts with alerts', String(c.hosts.length), 'Hosts whose alerts carry this cluster\'s name (the cluster or monitor label of Prometheus).',
      h('div', {}, c.hosts.map((x) => h('a', { class: 'chip', href: serverHref(x), style: 'margin:0 6px 6px 0' }, x)))) : null];
  return { sig: JSON.stringify([c, firing, (fleetEnv.get(`cluster:${c.name}`) || {}).env || '']),
    el: h('div', { class: 'stbox od', 'data-status': 'cluster', 'data-cluster-page': c.name }, now, readNow, env, clusterSecCost(c, true), ...parts.filter(Boolean)) };
}
/** A score history as a small line: 0 at the bottom, 100 at the top; one point is a dot. */
function scoreSpark(trend, w, hgt, label) {
  const pts = (trend || []).filter((p) => typeof p.score === 'number');
  if (!pts.length) return null;
  const t0 = pts[0].at, t1 = pts[pts.length - 1].at;
  const x = (t) => (t1 === t0 ? w - 2 : 2 + ((t - t0) / (t1 - t0)) * (w - 4));
  const y = (v) => 2 + (1 - v / 100) * (hgt - 4);
  const last = pts[pts.length - 1];
  return svgEl('svg', { width: w, height: hgt, viewBox: `0 0 ${w} ${hgt}`, role: 'img', 'aria-label': label || `security score, last ${pts.length} readings: ${pts.map((p) => p.score).join(', ')}`, 'data-score-trend': String(pts.length), class: 'score-spark' },
    pts.length > 1 ? svgEl('polyline', { points: pts.map((p) => `${x(p.at).toFixed(1)},${y(p.score).toFixed(1)}`).join(' '), fill: 'none', stroke: 'var(--o-wd)', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }) : null,
    svgEl('circle', { cx: x(last.at).toFixed(1), cy: y(last.score).toFixed(1), r: 2.4, fill: 'var(--o-wd)' }));
}
/** Ward's score with its trend and FinOps's cost of a cluster, on its Fleet card and page. */
function clusterSecCost(c, big) {
  const sc = c.security, co = c.cost;
  if (!sc && !co) return null;
  return h('div', { class: 'fops', 'data-cluster-extras': c.name },
    sc ? h('a', { class: 'chip', href: dashHref('ward', sc.source), 'data-cluster-score': String(sc.score), title: `${sc.counts.critical} critical, ${sc.counts.high} high, ${sc.counts.medium} medium findings` },
      badge('ward'), h('span', { class: `od-pill ${scoreCls(sc.score)}` }, `security ${sc.score === null ? '?' : sc.score}/100`), scoreSpark(sc.trend, big ? 160 : 64, big ? 36 : 16)) : null,
    // the same bar and pills as the Ward page; the link opens it on this cluster, grouped by node and namespace
    sc && sc.counts ? h('div', { class: 'wd-fleet', 'data-cluster-ward': c.name }, wardSeg(sc.counts, `Ward findings of ${c.name}`),
      h('span', { class: 'wd-tpills' }, wardPills(sc.counts).length ? wardPills(sc.counts) : h('span', { class: 'wd-none' }, 'no finding')),
      h('a', { href: wardHref(sc.source, { cluster: [c.name] }), 'data-cluster-ward-link': '' }, 'Findings by node and namespace →')) : null,
    co ? h('a', { class: 'chip', href: dashHref('finops', co.source), 'data-cluster-cost': co.priced ? String(co.monthly) : 'unpriced', title: 'Infrastructure cost from FinOps Operator (not model spend)' },
      badge('finops'), co.priced ? `infra ${infraMoney(co.monthly, co.currency)} a month · idle ${infraMoney(co.idle, co.currency)}` : `infra cost unknown: ${co.unpriced} node${co.unpriced === 1 ? '' : 's'} without a price`) : null);
}
/** The parts of a cluster page that come from its DOP Cluster Agent. */
function agentClusterParts(c) {
  const a = c.agent;
  const disconnect = h('button', { type: 'button', class: 'btn ghost', 'data-cluster-disconnect': '' }, 'Disconnect');
  disconnect.onclick = async () => {
    if (!confirm(`Disconnect cluster ${c.name}? Its agent stops at its next call; remove it there with kubectl delete namespace dop-cluster-agent.`)) return;
    try { await api('DELETE', `/api/clusters/${encodeURIComponent(c.name)}`); toast(`${c.name} disconnected`); location.hash = SRV_HOME; } catch (e) { toast(e.message); }
  };
  const rotate = h('button', { type: 'button', class: 'btn ghost', 'data-cluster-rotate': '' }, 'New session key');
  rotate.onclick = () => act(rotate, () => api('POST', `/api/clusters/${encodeURIComponent(c.name)}/rotate`, {}), 'the agent makes a new session key at its next poll');
  const pill = a.state === 'connected' ? 'ok' : a.state === 'waiting' ? 'wt' : 'warn';
  return [
    odCard('Cluster agent', null, 'Read-only: get, list and watch on a fixed list of kinds; never Secrets, exec or port-forward. It connects out to dop; every read an agent of dop makes there is in the audit (cluster.query).',
      h('dl', { class: 'kv', 'data-cluster-agent-facts': '' },
        h('dt', {}, 'State'), h('dd', {}, odPill(pill, AGENT_STATE[a.state]), a.codeUntil ? h('span', { class: 'muted' }, ` · code valid until ${hm(a.codeUntil)}`) : null),
        h('dt', {}, 'Last call'), h('dd', {}, a.lastSeen ? ago(a.lastSeen) : 'never'),
        h('dt', {}, 'Agent'), h('dd', { class: 'odm' }, a.agent ? `${a.agent}${a.platform ? ` (${a.platform})` : ''}` : '–'),
        h('dt', {}, 'Kubernetes'), h('dd', { class: 'odm' }, a.kubernetes || '–'),
        h('dt', {}, 'Reads'), h('dd', {}, a.namespaces.length ? `namespaces ${a.namespaces.join(', ')}` : 'all namespaces'),
        h('dt', {}, 'Joined'), h('dd', {}, `${ago(a.created)} by ${a.by}${a.firstHello ? ` · first hello ${ago(a.firstHello)}` : ''}`),
        a.partial ? [h('dt', {}, 'Not read'), h('dd', { class: 'badc' }, a.partial.join('; '))] : null),
      h('div', { class: 'od-links' }, rotate, disconnect)),
    odCard('Nodes', String(c.nodes.length), 'From the agent\'s inventory, every minute.',
      // 100 nodes: the ones in trouble first, 50 rows at a time (so too the workloads and the pods not ready)
      pagedTable(['Node', 'State', 'CPU', 'Memory', 'Kubelet', 'Roles'], c.nodes.slice().sort((p, q) => (p.state === 'ok') - (q.state === 'ok')), `agent-nodes:${c.name}`, (x) => {
        const f = (k) => (x.facts.find((y) => y[0] === k) || [])[1] || '–';
        return h('tr', { 'data-node': x.name }, h('td', { class: 'odm' }, x.name), h('td', {}, odPill(PT_STATE[x.state] || 'wt', (MAP_STATE[x.state] || ['', x.state])[1]), f('Fault') !== '–' ? h('div', { class: 'badc' }, f('Fault')) : null),
          h('td', { class: 'odm' }, f('CPU')), h('td', { class: 'odm' }, f('Memory')), h('td', { class: 'odm' }, f('Kubelet')), h('td', { class: 'muted' }, f('Roles')));
      }, a.state === 'waiting' ? 'Nothing yet: the agent has not connected.' : 'No node reported.')),
    odCard('Workloads', String(a.workloads.length), `Deployments, stateful sets and daemon sets · ${many(a.services, 'service')} · ${many(a.pods, 'pod')}${a.ingresses.length ? ` · hosts ${a.ingresses.slice(0, 6).join(', ')}` : ''}`,
      pagedTable(['Namespace', 'Kind', 'Name', 'Ready', 'Images'], a.workloads.slice(0, 300), `agent-loads:${c.name}`, (w) => h('tr', { 'data-workload': `${w.namespace}/${w.name}` },
        h('td', { class: 'odm' }, w.namespace), h('td', {}, w.kind), h('td', { class: 'odm' }, w.name), h('td', {}, odPill(w.ready >= w.desired ? 'ok' : 'warn', `${w.ready}/${w.desired}`)), h('td', { class: 'odm muted' }, w.images.join(', '))), 'No workload reported.')),
    a.notReady.length ? odCard('Pods not ready', String(a.notReady.length), 'Pods that are not Ready (finished jobs left out).',
      odTable(['Pod', 'Phase', 'Why', 'Restarts', 'Node'], a.notReady.map((x) => h('tr', { 'data-not-ready': `${x.namespace}/${x.name}` }, h('td', { class: 'odm' }, `${x.namespace}/${x.name}`), h('td', {}, x.phase), h('td', {}, x.reason || '–'), h('td', {}, String(x.restarts)), h('td', { class: 'odm muted' }, x.node || '–'))))) : null,
    odCard('Recent warnings', String(a.warnings.length), 'Warning events the agent sent, newest first (Kubernetes keeps events about an hour).',
      a.warnings.length ? h('ol', { class: 'od-events', 'data-cluster-warnings': '' }, a.warnings.slice(0, 30).map((e) => h('li', { class: 'bad' }, h('i'), h('span', {}, `${e.reason} · ${e.kind} ${e.namespace ? `${e.namespace}/` : ''}${e.name}: ${e.message}`), h('time', {}, sinceText(e.at))))) : odEmpty('No warning.')),
  ];
}
/** Kinds drawn and listed as leaves of the tree, as services are: services and the infrastructure the learn step found. */
const KLEAF = ['service', 'host', 'cluster', 'runner'];
const kleaf = (n) => KLEAF.includes(n.kind);
/** Knowledge templates: the start of the tree (company) or one more service of a team. */
const TO_FILL = /\[to fill\b[^\]]*\]/i;
// ---------------------------------------------------------------- knowledge export and import (docs/knowledge-export.md)
/** The documents a person imported (Knowledge → Import) sit under a service key of their own. */
const KDOCS_IMPORT = '.dop:import';
const kdocLabel = (f) => (f.service === KDOCS_IMPORT ? `${f.path} (import ${f.repo.replace(/^import:/, '')})` : `${f.repo.replace(/^[a-z]+:/, '')} ${f.path}`);
// ---------------------------------------------------------------- knowledge map: the tree on a sphere (or on rings)
// The sphere is the Fleet map's: the company at the north pole, then latitude bands of departments, teams and services,
// each team's services below it. Rings (a flat radial tree) stay as the other shape, for those who want every node at once.
const KMAP_LEVEL = { company: 'ink1', department: 'teal', team: 'al', service: 'run', repo: 'ot', env: 'ot', cloud: 'ot', host: 'do', cluster: 'do', runner: 'al' };
const KMAP_SAT = ['repo', 'env', 'cloud'];
const DAY_MS = 86_400_000;
/** Back: to the page before (the map as it was left, or another entity), else the map. */
const KNODE_REL = [['all', 'All'], ['parent', 'Above'], ['child', 'Below'], ['sat', 'Repositories and environments'], ['depends-on', 'Depends on'], ['needed-by', 'Needed by'], ['learned', 'Learned links']];
const KNODE_FILTERS = [['all', 'All'], ['confirmed', 'Confirmed'], ['proposed', 'To review'], ['learned', 'Learned'], ['stale', 'Not checked for a while'], ['doubt', 'In doubt'], ['archived', 'Archived']];
/**
 * The right-hand part of a node is tabs (owner 2026-12-26): Facts · Findings · Tasks · Docs. The tab and a section of
 * the facts are in the address (?tab=…&sec=…, on #knowledge/node/… and on #knowledge/tree/<id>), so a live redraw,
 * Back and Forward keep them; an old link without ?tab opens Facts, and so does a link into one fact (?fact=).
 */
const KNODE_TABS = [['status', 'Status'], ['facts', 'Facts'], ['findings', 'Findings'], ['tasks', 'Tasks'], ['docs', 'Docs']];
/** The kinds with a Status tab (owner 2026-12-26: what was the Fleet page of a server or a cluster): first, and their default tab. */
const KNODE_LIVE = new Set(['host', 'cluster']);
/** The kind of the node the address names (#knowledge/node/<kind>/…, #knowledge/tree/<kind>:…), or ''. */
const knodeKindNow = () => { const a = route().arg || ''; const m = /^node\/([a-z]+)\//.exec(a) || /^tree\/([a-z]+):/.exec(a); return m ? m[1] : ''; };
// the sections of the facts, as core groups them (FACT_GROUPS); another word in &sec= is no section
const KNODE_SEC = /^(identity|architecture|runbook|environments|decisions|learned)$/;
/** In "All" each section shows its first facts; "N more →" opens the rest in place. */
const KNODE_FOLD = 3;
function knodeWant(kind = knodeKindNow()) {
  const q = new URLSearchParams(route().q.replace(/^\?/, ''));
  const t = q.get('tab');
  const live = KNODE_LIVE.has(kind);
  const tab = q.get('fact') ? 'facts' : KNODE_TABS.some(([k]) => k === t) && (t !== 'status' || live) ? t : live ? 'status' : 'facts';
  const sec = KNODE_SEC.test(q.get('sec') || '') ? q.get('sec') : '';
  return { tab, sec: tab === 'facts' ? sec : '', asked: t === tab };
}
/** The tab to show: a learned host or cluster dop reads nothing live of now opens on Facts unless ?tab=status asks. */
const knodeFirst = (w) => (w.tab === 'status' && !w.asked && knode.noLive ? 'facts' : w.tab);
/** The address of a tab (and a section of the facts) of the node on screen: the address now, its ?tab and &sec set. */
function knodeTabHref(tab, sec) {
  const raw = location.hash || '#'; const i = raw.indexOf('?');
  const q = new URLSearchParams(i < 0 ? '' : raw.slice(i + 1));
  for (const k of ['tab', 'sec', 'fact', 'edit', 'gaps']) q.delete(k);
  q.set('tab', tab);
  if (tab === 'facts' && sec) q.set('sec', sec);
  return `${i < 0 ? raw : raw.slice(0, i)}?${q.toString()}`;
}
/** A tab or a section picked: a step of its own in the history, turned to at once (the page is not loaded again). */
function knodeGo(want) {
  if (want === location.hash) return;
  location.hash = want;
  knode.synced = want;
  knodeSync();
}
/** The tab and the section of the address onto the node on screen (a tab click, Back, Forward): no new load. */
function knodeSync() {
  const el = document.querySelector('[data-knode]');
  if (!el || !el.knodeTab) return;
  const w = knodeWant();
  knode.at = JSON.stringify(w);
  el.knodeTab(knodeFirst(w));
  if (w.tab === 'facts' && w.sec !== knode.sec) { knode.sec = w.sec; knode.limit = 50; knode.offset = 0; if (knode.reload) knode.reload(); }
}
const knodeQuery = () => {
  const p = new URLSearchParams();
  if (knode.below) p.set('below', '1');
  if (knode.q.trim()) p.set('q', knode.q.trim());
  if (knode.filter !== 'all') p.set('filter', knode.filter);
  if (knode.env) p.set('env', knode.env);
  if (knode.sec) p.set('group', knode.sec);
  p.set('limit', String(knode.limit));
  if (knode.offset) p.set('offset', String(knode.offset));
  return p.toString();
};
/**
 * The body of an entity page: { el } to show, { same: true } when a live redraw would change nothing, or { el, d }.
 * `o.pane`: drawn beside the Knowledge Tree (no Back button; the sphere folded; a link to the page on its own).
 */
async function knodeBody(kind, id, o = {}) {
  const key = `${kind}/${id}`;
  if (knode.key !== key) Object.assign(knode, { key, below: false, q: '', filter: 'all', env: '', sec: '', open: new Set(), limit: 50, offset: 0, last: '' });
  const want = knodeWant(kind);
  if (want.tab === 'facts') knode.sec = want.sec;
  const url = () => `/api/knowledge/node/${kind}/${encodeURIComponent(id)}?${knodeQuery()}`;
  // a host's and a cluster's live state (the Status tab), read beside its knowledge
  const stP = KNODE_LIVE.has(kind) ? (kind === 'host' ? serverStatus(id) : clusterStatus(id)).catch((e) => { if (e.message === 'sign in') throw e; return { sig: `err:${e.message}`, el: h('p', { class: 'err', 'data-status': 'error' }, e.message) }; }) : null;
  let d;
  try { d = await api('GET', url()); } catch (e) {
    if (e.message === 'sign in') throw e;
    // a server or a cluster dop reads but has learned nothing of yet: a small page of its own, its Status only
    const st = stP ? await stP : null;
    if (st && st.sig !== 'none') return knodeLiveOnly(kind, id, st, o);
    return { el: [o.pane ? null : crumbTrail(['Knowledge', '#knowledge'], ['Tree', '#knowledge/tree']),
      h('div', { class: 'zero', 'data-knode-missing': '' }, h('h3', {}, 'Nothing known here yet'), h('p', {}, e.message), h('p', { class: 'muted' }, 'dop learns hosts, clusters and services from finished work; add a Service or OrgUnit to put one on the tree yourself.'), h('a', { class: 'btn', href: '#knowledge' }, 'Open the map'))] };
  }
  const status = stP ? await stP : null;
  // a learned host or cluster dop reads nothing live of now: Facts first, its Status tab says why when opened
  knode.noLive = !!(status && status.sig === 'none');
  // a live event redraws only when something here changed: the sphere's turn, the search and the open fold are kept
  const sig = JSON.stringify([status ? status.sig : '', d.counts, d.facts.items.map((f) => [f.id, f.status, f.updated]), d.children.length, d.related.length, d.findings.map((f) => f.id), d.tasks.map((t) => t.task + t.at), d.lastLearned]);
  if (live && sig === knode.last && document.querySelector(`[data-knode="${CSS.escape(d.entity.id)}"]`)) return { same: true };
  knode.last = sig;
  const e = d.entity;
  // beside the Tree (o.pane): the path only, no Back and no "Knowledge" (the page around it is Knowledge)
  const crumbs = h(o.pane ? 'div' : 'nav', { class: 'kcrumb', ...(o.pane ? { role: 'navigation' } : {}), 'aria-label': 'Where it is in the tree', 'data-knode-crumbs': '' },
    o.pane ? null : h('a', { href: '#knowledge', 'data-crumb': 'map' }, 'Knowledge'),
    d.ancestors.map((a, i) => [o.pane && !i ? null : h('span', { class: 'sep', 'aria-hidden': 'true' }, '›'), h('a', { href: o.pane ? `#knowledge/tree/${encodeURIComponent(a.id)}` : knodeHref(a), 'data-crumb': a.id }, a.title)]),
    o.pane && !d.ancestors.length ? null : h('span', { class: 'sep', 'aria-hidden': 'true' }, '›'), h('b', { 'aria-current': 'page' }, e.title));
  const head = h('div', { class: 'knode-h' }, h('span', { class: 'kdot', style: `--c:${mapColours()[KMAP_LEVEL[e.kind]] || mapColours().ot}` }),
    h('div', {}, h('h1', {}, e.title), h('div', { class: 'muted' }, `${cap(KIND_LABEL[e.kind] || e.kind)}${e.title !== e.name ? ` · ${e.name}` : ''}${e.description ? ` · ${e.description}` : ''}`,
      e.learned ? [' · ', h('span', { class: 'klearn' }, 'learned'), ` ${ago(e.learned.at)}, ${Math.round(e.learned.confidence * 100)}% sure`] : null)),
    // the main row: the things done often, and Delete; the rare ones (uploads, repository docs, export, settings) in ⋯ at its end
    h('div', { class: 'row', 'data-knode-acts': e.id },
      o.pane ? h('button', { type: 'button', class: 'btn', 'data-knode-add': '', onclick: () => o.onAdd && o.onAdd() }, '+ Fact')
        : h('a', { class: 'btn', href: `#knowledge/tree/${encodeURIComponent(e.id)}?add=1`, 'data-knode-add': '' }, '+ Fact'),
      d.chat && d.chat.on ? h('button', { type: 'button', class: 'btn pri', 'data-knode-ask': e.id, onclick: () => askAbout(e.id), title: 'Chat about it: answers from what dop knows, with references; facts change only when you confirm' }, 'Ask about this') : null,
      e.kind === 'task' ? null : h('button', { type: 'button', class: 'btn', 'data-ksrc-open': e.id, title: 'A link, a file in a repository or an uploaded .md/.txt: dop reads it, proposes its facts, and reads it again every day', onclick: (ev) => knodeSourcesPanel(e, ev.currentTarget) }, 'Add a source'),
      branchBtn(e, d),
      // Delete (owner 2026-12-31: a plain button, not hidden): quiet, at the end; on a phone it folds into ⋯
      KNODE_ARCHIVABLE.has(e.kind) ? h('button', { type: 'button', class: 'btn ghost bad kdel', 'data-knode-delete': e.id, title: `Delete ${e.title} and its facts: Undo, or restore it from Settings → Recently deleted`, onclick: (ev) => knodeArchiveDialog(e, d, null, ev.currentTarget) }, 'Delete') : null,
      knodeMore(e, d)));
  const facts = knodeFacts(d, url);
  const earlier = d.chat && d.chat.earlier.length ? blk('knode-earlier', 'indigo', `Earlier questions about this (${d.chat.earlier.length})`,
    h('ul', { class: 'knode-list', 'data-knode-earlier': '' }, d.chat.earlier.map((q) => h('li', {}, h('button', { type: 'button', class: 'linkish', onclick: () => askAbout(e.id) }, q.text), h('span', { class: 'muted' }, ` · ${ago(q.at)}`))))) : null;
  // an open Confirm all or Add a source panel stays open over a live redraw (it is moved into the new page)
  const kept = knodePanel && knodePanel.dataset.node === e.id ? knodePanel : null;
  if (!kept) knodePanel = null;
  const headBox = h('div', { class: 'knode-hbox' }, head, kept);
  const tabs = knodeTabs(d, facts, status);
  // an Add a source panel opened in the Docs tab goes back there
  if (kept && kept.dataset.at === 'docs') { tabs.docs.append(kept); headBox.replaceChildren(head); }
  knode.at = JSON.stringify(want);
  const firstTab = knodeFirst(want);
  const el = o.pane ? knodePane(d, crumbs, headBox, tabs.el, earlier)
    : h('div', { class: 'knode', 'data-knode': e.id, 'data-kind': e.kind },
      crumbs, headBox, knodeTiles(d),
      h('div', { class: 'knode-grid' }, knodeSphere(d), tabs.el),
      h('div', { class: 'knode-more' }, earlier, knodeGaps(d)));
  el.dataset.kkey = key;
  el.knodeTab = tabs.show;
  tabs.show(firstTab);
  return { d, el };
}
/**
 * A server or a cluster dop reads with no node in Knowledge yet (nothing learned of it): a small page of its own with
 * the path, its name and its Status tab only; it becomes the whole node page once dop learns something about it.
 */
function knodeLiveOnly(kind, id, st, o = {}) {
  const sig = `bare:${st.sig}`;
  if (live && knode.last === sig && document.querySelector(`[data-knode="${CSS.escape(`${kind}:${id}`)}"]`)) return { same: true };
  knode.last = sig;
  const crumbs = o.pane ? null : h('nav', { class: 'kcrumb', 'aria-label': 'Where it is', 'data-knode-crumbs': '' }, h('a', { href: '#knowledge', 'data-crumb': 'map' }, 'Knowledge'),
    h('span', { class: 'sep', 'aria-hidden': 'true' }, '›'), h('a', { href: SRV_HOME, 'data-crumb': 'places' }, 'Servers & clusters'), h('span', { class: 'sep', 'aria-hidden': 'true' }, '›'), h('b', { 'aria-current': 'page' }, id));
  const head = h('div', { class: 'knode-h' }, h('span', { class: 'kdot', style: `--c:${mapColours()[KMAP_LEVEL[kind]] || mapColours().ot}` }),
    h('div', {}, h('h1', {}, id), h('div', { class: 'muted', 'data-knode-bare-why': '' }, `${cap(KIND_LABEL[kind] || kind)} · dop reads it, but has learned no fact about it yet: facts come from finished work and from the sources you add`)));
  const tab = h('a', { href: knodeTabHref('status'), role: 'tab', id: 'ktab-status', 'aria-controls': 'kpanel-status', 'aria-selected': 'true', tabindex: '0', class: 'on', 'data-knode-tab': 'status' }, 'Status');
  const box = h('section', { class: 'knode-tabs', 'data-knode-tabbox': '', 'data-tab': 'status' },
    h('div', { class: 'itabs ktabs', role: 'tablist', 'aria-label': `About ${id}`, 'data-knode-tabs': '' }, tab),
    h('div', { class: 'knode-panel', role: 'tabpanel', id: 'kpanel-status', 'aria-labelledby': 'ktab-status', 'data-knode-panel': 'status' }, st.el));
  const el = h('div', { class: `knode${o.pane ? ' kpane' : ''}`, 'data-knode': `${kind}:${id}`, 'data-kind': kind, 'data-knode-bare': '' }, crumbs, head, box);
  el.dataset.kkey = `${kind}/${id}`;
  el.knodeTab = () => undefined;
  return { el };
}
/**
 * The tabs of a node (owner 2026-12-26, "одна длинная колонка" → tabs): Facts (N) · Findings (N) · Tasks (N) · Docs (N).
 * A tab with nothing is hidden (Facts always stays); a dot marks the one where something waits for a person (a fact
 * to review, an open finding). `show(tab)` turns to a tab (an empty one turns to Facts).
 */
function knodeTabs(d, facts, status) {
  const e = d.entity, c = d.counts;
  const nDocs = d.docs.length + d.sources.length;
  const tasks = d.tasks.length ? h('ul', { class: 'knode-list', 'data-knode-tasks': '' }, d.tasks.map((t) => h('li', {}, h('a', { href: `#task/${encodeURIComponent(t.task)}` }, t.task), ' ', h('span', {}, t.title), h('span', { class: 'muted' }, ` · ${t.state || ''} · ${t.why} · ${ago(t.at)}`))))
    : h('p', { class: 'muted' }, 'No task touched it in 90 days.');
  const addSrc = e.kind === 'task' ? null : h('button', { type: 'button', class: 'btn', 'data-ksrc-docs': e.id, title: 'A link, a file in a repository or an uploaded .md/.txt; the sources it has, with Read again', onclick: (ev) => { knodeSourcesPanel(e, ev.currentTarget); if (knodePanel) knodePanel.dataset.at = 'docs'; } }, 'Add a source or read again');
  const docs = h('div', { class: 'knode-tdocs' }, knodeDocs(d), addSrc ? h('div', { class: 'row' }, addSrc) : null);
  const panels = {
    status: status ? status.el : null,
    facts,
    findings: h('div', {}, findingList(d.findings, null, 'knode', { empty: 'No open finding is about it.' }),
      h('p', { class: 'muted small knode-all' }, h('a', { href: FD_HOME, 'data-knode-allfindings': '' }, 'All findings →'))),
    tasks: h('div', {}, tasks),
    docs,
  };
  const live = status && status.el && status.el.querySelector ? status.el.querySelector('[data-status-row=state] .od-pill') : null;
  const defs = { status: [null, !!live && /\b(bad|warn)\b/.test(live.className), 'something needs a look'], facts: [d.facts.all, c.proposed > 0, `${c.proposed} to review`], findings: [d.findings.length, d.findings.length > 0, 'open: they wait for a person'], tasks: [d.tasks.length, false], docs: [nDocs, false] };
  const tabEls = {};
  const bar = h('div', { class: 'itabs ktabs', role: 'tablist', 'aria-label': `About ${e.title}`, 'data-knode-tabs': '' }, KNODE_TABS.filter(([k]) => k !== 'status' || status).map(([k, label]) => {
    const [n, dot, why] = defs[k];
    const a = h('a', { href: knodeTabHref(k, k === 'facts' ? knode.sec : ''), role: 'tab', id: `ktab-${k}`, 'aria-controls': `kpanel-${k}`, 'data-knode-tab': k, hidden: k !== 'facts' && k !== 'status' && !n ? true : null,
      onclick: (ev) => { if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey) return; ev.preventDefault(); knodeGo(knodeTabHref(k, k === 'facts' ? knode.sec : '')); } },
    label, n === null ? null : h('span', { class: 'ktn', 'data-knode-tab-n': k }, `(${n})`), dot ? h('span', { class: 'kdotw', title: why, 'aria-label': why, 'data-knode-tab-dot': k }) : null);
    tabEls[k] = a;
    return a;
  }));
  const box = h('section', { class: 'knode-tabs', 'data-knode-tabbox': '' }, bar, KNODE_TABS.filter(([k]) => k !== 'status' || status).map(([k]) => {
    const p = panels[k];
    return h('div', { class: 'knode-panel', role: 'tabpanel', id: `kpanel-${k}`, 'aria-labelledby': `ktab-${k}`, 'data-knode-panel': k }, p);
  }));
  const show = (want) => {
    const tab = tabEls[want] && !tabEls[want].hidden ? want : tabEls.status ? 'status' : 'facts';
    for (const [k, a] of Object.entries(tabEls)) { const on = k === tab; a.classList.toggle('on', on); a.setAttribute('aria-selected', String(on)); a.setAttribute('tabindex', on ? '0' : '-1'); }
    for (const p of box.querySelectorAll('[data-knode-panel]')) p.hidden = p.dataset.knodePanel !== tab;
    box.dataset.tab = tab;
  };
  // ← and → between the tabs (a tab list), Enter follows the link
  bar.addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    const vis = Object.values(tabEls).filter((a) => !a.hidden);
    const i = vis.indexOf(document.activeElement);
    if (i < 0) return;
    const nx = vis[(i + (ev.key === 'ArrowRight' ? 1 : vis.length - 1)) % vis.length];
    nx.focus(); nx.click(); ev.preventDefault();
  });
  return { el: box, show, docs };
}
/**
 * "Add a source" on a node (SPEC §5.6.18): the sources it has (what each gave, when it was read, what it no longer
 * says with Retire and Keep) and the form: a link on an allowed doc site, a file in one of the Services' repositories,
 * or an uploaded .md/.txt. dop reads it and proposes its facts for review; links and repository files every day again.
 */
/** The Confirm all or Add a source panel open on a node page, kept over live redraws. */
let knodePanel = null;
async function knodeSourcesPanel(e, btn) {
  const old = document.querySelector('[data-ksrc-panel]');
  if (old) { old.remove(); knodePanel = null; if (old.dataset.ksrcPanel === e.id) return; }
  document.querySelector('[data-branch-panel]')?.remove();
  const panel = h('div', { class: 'card branchp', 'data-ksrc-panel': e.id, 'data-node': e.id, role: 'dialog', 'aria-label': `Sources of ${e.title}` });
  knodePanel = panel;
  (btn.closest('.knode-h') || btn.parentNode).after(panel);
  let timer = 0;
  const draw = async (kind) => {
    clearTimeout(timer);
    let d;
    try { d = await api('GET', `/api/knowledge/sources?node=${encodeURIComponent(e.id)}`); } catch (x) { panel.replaceChildren(h('p', { class: 'err' }, x.message)); return; }
    if (!panel.isConnected) return;
    const reading = d.sources.some((x) => !x.lastRead);
    const list = d.sources.length ? h('ul', { class: 'branch-list', 'data-ksrc-list': '' }, d.sources.map((x) => h('li', { 'data-ksrc': x.id, 'data-state': !x.lastRead ? 'reading' : x.lastRead.ok ? 'ok' : 'failed' },
      h('div', {}, h('b', {}, x.title), h('span', { class: 'muted small' }, ` · ${x.kind === 'url' ? 'link' : x.kind === 'repo' ? 'repository file' : 'uploaded file'}`)),
      h('div', { class: 'muted small', 'data-ksrc-line': '' }, !x.lastRead ? 'dop reads it…'
        : x.lastRead.ok ? `read ${ago(x.lastRead.at)} · ${many(x.facts, 'fact')} from it${x.lastRead.proposed ? ` · ${x.lastRead.proposed} new to review` : ''}${x.lastRead.changed ? ` · ${x.lastRead.changed} changed` : ''}${x.kind === 'upload' ? '' : ' · read again every day'}`
        : `could not read it ${ago(x.lastRead.at)}: ${x.lastRead.why || 'unknown'}`),
      x.gone.map((g) => h('div', { class: 'kwarn small', 'data-ksrc-gone': g.id }, `No longer in the source: F${g.id} “${g.text}” `,
        h('button', { type: 'button', class: 'linkish', 'data-ksrc-retire': g.id, onclick: (ev) => act(ev.currentTarget, async () => { await api('POST', `/api/knowledge/sources/${x.id}/gone`, { fact: g.id, action: 'retire' }); draw(kind); }, `F${g.id} retired`, { redraw: false }) }, 'Retire'), ' · ',
        h('button', { type: 'button', class: 'linkish', 'data-ksrc-keep': g.id, onclick: (ev) => act(ev.currentTarget, async () => { await api('POST', `/api/knowledge/sources/${x.id}/gone`, { fact: g.id, action: 'keep' }); draw(kind); }, `F${g.id} kept`, { redraw: false }) }, 'Keep'))),
      h('div', { class: 'row small' }, x.kind === 'upload' ? null : h('button', { type: 'button', class: 'linkish', 'data-ksrc-read': x.id, onclick: (ev) => act(ev.currentTarget, async () => { await api('POST', `/api/knowledge/sources/${x.id}/read`, {}); draw(kind); }, 'Read again', { redraw: false }) }, 'Read now'),
        h('button', { type: 'button', class: 'linkish', 'data-ksrc-remove': x.id, onclick: (ev) => act(ev.currentTarget, async () => { await api('POST', `/api/knowledge/sources/${x.id}/remove`, {}); draw(kind); }, 'Removed: it is not read again; its facts stay', { redraw: false }) }, 'Remove')))))
      : h('p', { class: 'muted', 'data-ksrc-none': '' }, 'No source yet.');
    const kinds = [['url', 'A link'], ['repo', 'A file in a repository'], ['upload', 'Upload .md or .txt']];
    const tabs = h('div', { class: 'row', role: 'tablist' }, kinds.map(([k, l]) => h('button', { type: 'button', role: 'tab', class: `btn${k === kind ? ' pri' : ''}`, 'aria-selected': String(k === kind), 'data-ksrc-kind': k, onclick: () => draw(k) }, l)));
    let fields, body;
    if (kind === 'url') {
      const u = h('input', { type: 'url', class: 'grow', placeholder: d.sites.length ? `https://${d.sites[0]}/…` : 'no doc site is allowed yet', 'aria-label': 'Link', 'data-ksrc-url': '' });
      fields = [u, h('div', { class: 'muted small' }, d.sites.length ? `Allowed sites: ${d.sites.join(', ')}` : 'Allow doc sites under Settings → AI → Knowledge settings first.')];
      body = () => ({ kind: 'url', url: u.value });
    } else if (kind === 'repo') {
      const r = h('select', { 'aria-label': 'Repository', 'data-ksrc-repo': '' }, d.repos.map((x) => h('option', { value: x.repo }, `${x.repo} (${x.service})`)));
      const pth = h('input', { type: 'text', class: 'grow', placeholder: 'docs/runbook.md', 'aria-label': 'Path in the repository', 'data-ksrc-path': '' });
      fields = d.repos.length ? [h('div', { class: 'row' }, r, pth)] : [h('p', { class: 'muted small' }, 'No Service lists a repository yet: dop reads only the repositories of the Services, with their credential.')];
      body = () => ({ kind: 'repo', repo: r.value, path: pth.value });
    } else {
      const f = h('input', { type: 'file', accept: '.md,.markdown,.txt,text/markdown,text/plain', 'aria-label': 'File', 'data-ksrc-file': '' });
      fields = [f, h('div', { class: 'muted small' }, 'Read once, up to 256 KB.')];
      body = async () => { const x = f.files && f.files[0]; if (!x) throw new Error('choose a file'); return { kind: 'upload', name: x.name, text: await x.text() }; };
    }
    const go = h('button', { type: 'button', class: 'btn pri', 'data-ksrc-add': '', onclick: (ev) => act(ev.currentTarget, async () => { await api('POST', '/api/knowledge/sources', { node: e.id, ...(await body()) }); draw(kind); }, 'Added: dop reads it and proposes its facts for review', { redraw: false }) }, 'Add and read');
    panel.replaceChildren(h('div', { class: 'hd' }, h('b', {}, `Sources of ${e.title}`), h('span', { class: 'muted small' }, ' · its facts wait for review; nothing is confirmed by itself')),
      list, h('div', { class: 'ksrc-form' }, tabs, fields, h('div', { class: 'row' }, go, h('button', { type: 'button', class: 'btn', 'data-ksrc-close': '', onclick: () => { panel.remove(); knodePanel = null; } }, 'Close'))));
    if (reading) timer = setTimeout(() => draw(kind), 1500);
  };
  await draw('url');
}
/** Kinds of node a person archives from its page (a repository, an environment, a host… go with their service). */
const KNODE_ARCHIVABLE = new Set(['company', 'department', 'team', 'service']);
/** ⋯ at the end of a node's row: Upload files, Docs from its repositories, Move knowledge, Settings of this node; Delete on a phone (the same menu as elsewhere). */
function knodeMore(e, d) {
  const q = `?node=${encodeURIComponent(e.id)}`;
  const items = [
    // Upload files: the Import page, where a Markdown or text file, or a zip of them, becomes documents and proposed facts
    h('a', { href: `#knowledge/transfer/import${q}`, 'data-kx-import': '' }, 'Upload files (Markdown, zip)…', h('small', {}, 'read your own docs into this node: facts are proposed, files kept as documents')),
    // the docs dop reads from the service's own git repositories (Settings → its Service: repos with docsPath)
    e.kind === 'service' && !e.learned ? h('a', { href: `#knowledge/service/${encodeURIComponent(e.name)}`, 'data-knode-docs-page': '' }, 'Docs from its repositories…', h('small', {}, 'what dop reads from this service\'s git repositories, and Import now')) : null,
    h('a', { href: `#knowledge/transfer/export${q}`, 'data-kx-export': '' }, 'Move knowledge to another profile or file…', h('small', {}, 'export this node\'s knowledge, or import a dop export')),
    // the Service or OrgUnit it is made of, in Settings (a node only the learn step knows has none)
    d.config ? h('a', { href: `#config/${d.config.kind}/${encodeURIComponent(d.config.name)}${d.config.shared ? '/shared' : ''}`, 'data-knode-settings': `${d.config.kind}/${d.config.name}` }, 'Settings of this node…', h('small', {}, `its ${d.config.kind}${d.config.shared ? ', shared with other profiles' : ''}: title, parent, owners, repositories`)) : null,
    // the row's Delete, in here on a narrow screen only (app.css .kdel-m)
    KNODE_ARCHIVABLE.has(e.kind) ? h('button', { type: 'button', class: 'bad kdel-m', 'data-knode-archive': e.id, onclick: (ev) => knodeArchiveDialog(e, d, ev.currentTarget.closest('details')) }, 'Delete', h('small', {}, 'it and its facts leave the tree; Undo, or restore it later')) : null,
  ];
  return moreMenu(items, { label: `More for ${e.title}`, attrs: { 'data-kx-menu': e.id, 'data-knode-more': e.id } });
}
/**
 * Archive a node (knowledge-node-archive.ts): what goes with it (its facts), refused while nodes hang under it (archive
 * those first). Undo in the toast; later from Settings → Recently deleted, or Knowledge → Tree's archived nodes.
 */
async function knodeArchiveDialog(e, d, menu, btn) {
  if (menu) menu.open = false;
  const from = menu ? menu.querySelector('summary') : btn || null;
  let p;
  try { p = await api('GET', `/api/knowledge/nodes/archive?node=${encodeURIComponent(e.id)}`); } catch (x) { failed(x); return; }
  const go = h('button', { type: 'button', class: 'btn bad', 'data-knode-archive-go': e.id }, 'Delete');
  const cancel = h('button', { type: 'button', class: 'btn', 'data-knode-archive-cancel': '' }, 'Cancel');
  const stop = p.children.length ? `${p.children.length === 1 ? 'A node hangs' : `${p.children.length} nodes hang`} under it: ${p.children.slice(0, 5).map((c) => c.title).join(', ')}${p.children.length > 5 ? ', …' : ''}. Delete ${p.children.length === 1 ? 'it' : 'them'} first.` : p.why || '';
  if (stop) go.disabled = true;
  const dlg = h('dialog', { class: 'killdlg kadlg', 'data-knode-archive-dialog': e.id, 'aria-labelledby': 'kattl', 'aria-describedby': 'katxt' },
    h('h2', { id: 'kattl' }, `Delete ${e.title}?`),
    h('p', { id: 'katxt', 'data-knode-archive-what': '' }, p.facts ? `Its ${many(p.facts, 'fact')} ${p.facts === 1 ? 'goes' : 'go'} with it. ` : 'It has no facts. ',
      'It leaves the Tree, search and what steps get; the history keeps it. ', p.backing === 'learned' ? 'Undo in the next seconds puts it back.' : 'You can restore it from Settings → Recently deleted.'),
    stop ? h('p', { class: 'err', 'data-knode-archive-stop': '' }, stop) : null,
    h('div', { class: 'row' }, go, cancel));
  cancel.addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { dlg.remove(); if (from && from.isConnected) from.focus(); });
  go.addEventListener('click', async () => {
    go.disabled = true;
    try {
      const r = await api('POST', '/api/knowledge/nodes/archive', { node: e.id });
      dlg.close();
      toast(`${e.title} deleted${r.facts ? ` with its ${many(r.facts, 'fact')}` : ''}`, async () => {
        try { await api('POST', '/api/knowledge/nodes/restore', { archive: r.archive }); toast(`${e.title} restored`); } catch (x) { failed(x); }
        refresh();
      });
      // the node is gone: back to the tree (beside it, its drawer closes by itself)
      if (!/^#knowledge\/tree/.test(location.hash)) location.hash = '#knowledge/tree';
      refresh();
    } catch (x) { go.disabled = false; failed(x); }
  });
  document.body.append(dlg);
  dlg.showModal();
  (stop ? cancel : go).focus();
}
/**
 * "Confirm all on <node>" (SPEC §5.6.16): the facts that wait for review on it (and, ticked, below it), one preview with
 * a box per fact (a correction of a person's fact is marked), one Confirm; Undo in the toast. A person only.
 */
function branchBtn(e, d) {
  const c = d.counts || {};
  const sat = (d.children || []).filter((x) => ['repo', 'env', 'cloud'].includes(x.kind)).reduce((a, x) => a + ((x.counts && x.counts.proposed) || 0), 0);
  const own = Math.max(0, ((c.here && c.here.proposed) || 0) - sat);
  const below = (c.below && c.below.proposed) || 0;
  if (!own && !below) return null;
  return h('button', { type: 'button', class: 'btn', 'data-branch-open': e.id, title: `Confirm the facts that wait for review on ${e.title}${below > own ? `, ${below} with everything below it` : ''}: one preview, one confirm, Undo`,
    onclick: (ev) => branchPreview(e, ev.currentTarget, !own) }, own ? `Confirm all (${own})` : `Confirm all below (${below})`);
}
async function branchPreview(e, btn, below) {
  document.querySelector('[data-branch-panel]')?.remove();
  document.querySelector('[data-ksrc-panel]')?.remove();
  const panel = h('div', { class: 'card branchp', 'data-branch-panel': e.id, 'data-node': e.id, role: 'dialog', 'aria-label': `Confirm all on ${e.title}` });
  knodePanel = panel;
  (btn.closest('.knode-h') || btn.parentNode).after(panel);
  const draw = async (withBelow) => {
    let p;
    try { p = await api('GET', `/api/knowledge/branch?node=${encodeURIComponent(e.id)}${withBelow ? '&below=1' : ''}`); } catch (x) { panel.replaceChildren(h('p', { class: 'err' }, x.message)); return; }
    const boxes = p.items.map((it) => h('input', { type: 'checkbox', checked: true, 'data-branch-pick': it.id, 'aria-label': `Confirm F${it.id}` }));
    const count = h('span', { 'data-branch-count': '' });
    const go = h('button', { type: 'button', class: 'btn pri', 'data-branch-confirm': '' });
    const sync = () => { const n = boxes.filter((b) => b.checked).length; go.textContent = `Confirm ${n} of ${p.items.length}`; go.disabled = !n; count.textContent = `${n} ticked`; };
    boxes.forEach((b) => b.addEventListener('change', sync));
    const belowBox = h('input', { type: 'checkbox', 'data-branch-below': '', ...(withBelow ? { checked: true } : {}) });
    belowBox.addEventListener('change', () => draw(belowBox.checked));
    go.addEventListener('click', () => act(go, async () => {
      const items = p.items.filter((_, i) => boxes[i].checked).map((it) => ({ id: it.id, stamp: it.stamp }));
      const r = await api('POST', '/api/knowledge/branch/confirm', { node: e.id, below: withBelow, items });
      panel.remove(); knodePanel = null;
      toast(`Confirmed ${many(r.confirmed.length, 'fact')} on ${p.where}${r.skipped.length ? ` · ${r.skipped.length} skipped (${r.skipped[0].why})` : ''}`, async () => { try { const u = await api('POST', '/api/knowledge/branch/undo', { batch: r.id }); toast(u.undone && u.undone.left.length ? `Undone: ${many(u.undone.facts.length, 'fact')} wait for review again · ${u.undone.left.length} changed since, left as they are` : 'Undone: the facts wait for review again'); refresh(); } catch (x) { failed(x); } });
    }, null));
    panel.replaceChildren(...[
      h('div', { class: 'hd' }, h('b', {}, `Confirm all on ${p.where}`), h('span', { class: 'muted small' }, ' · each as your decision, Undo for 7 days')),
      h('label', { class: 'small' }, belowBox, ' with everything below it'),
      p.items.length ? h('ul', { class: 'branch-list', 'data-branch-items': '' }, p.items.map((it, i) => h('li', { 'data-branch-item': it.id, ...(it.person ? { 'data-person': '' } : {}) },
        h('label', {}, boxes[i], ' ', h('span', {}, it.text)),
        h('div', { class: 'muted small' }, `F${it.id} · ${it.where} · ${it.source}${it.confidence !== null ? ` · ${Math.round(it.confidence * 100)}% sure` : ''}`),
        it.replaces ? h('div', { class: it.person ? 'kwarn small' : 'muted small' }, `${it.person ? 'Replaces a fact a person confirmed: ' : 'Replaces '}F${it.replaces.id} “${it.replaces.text}”`) : null)))
        : h('p', { class: 'muted' }, 'Nothing waits for review here.'),
      p.skipped.length ? h('p', { class: 'muted small', 'data-branch-skipped': '' }, `Left out: ${p.skipped.map((x) => `F${x.id} (${x.why})`).join(' · ')}`) : null,
      h('div', { class: 'row' }, go, h('button', { type: 'button', class: 'btn', 'data-branch-cancel': '', onclick: () => { panel.remove(); knodePanel = null; } }, 'Cancel'), count)].filter(Boolean));
    sync();
  };
  await draw(below);
}
/**
 * The node beside the Tree, calm (owner 2026-12-22): one slim line of numbers instead of the tiles, the links and the
 * sphere folded under "Links", the facts, and only the sections that have something; the empty ones are one line.
 */
function knodePane(d, crumbs, head, tabs, earlier) {
  const e = d.entity, c = d.counts;
  const who = e.owners;
  const line = h('p', { class: 'kpane-line', 'data-knode-line': '' },
    [many(c.facts, 'fact'), many(c.docs.files, 'doc'), many(c.findings, 'open finding'), d.lastLearned ? `learned ${shortAgo(d.lastLearned) === 'now' ? 'now' : `${shortAgo(d.lastLearned)} ago`}` : 'nothing learned yet',
      who.length ? `${who.length === 1 ? 'owner' : 'owners'} ${who.join(', ')}` : 'no owner listed'].join(' · '));
  const links = d.related.length + d.children.length;
  const fold = h('details', { class: 'kpane-links', 'data-knode-links': '' }, h('summary', {}, `Links (${links})`), knodeSphere(d));
  const g = d.gaps || { asked: 0 };
  // findings, tasks and docs are tabs (hidden while empty); the empty ones are said in one line under them
  const parts = [['gaps', !!g.asked], ['findings', d.findings.length > 0], ['recent tasks', d.tasks.length > 0], ['docs', d.docs.length + d.sources.length > 0]];
  const none = parts.filter((x) => !x[1]).map((x) => x[0]);
  const said = none.length ? h('p', { class: 'muted small', 'data-knode-none': '' }, `No ${none.length > 1 ? `${none.slice(0, -1).join(', ')} or ${none[none.length - 1]}` : none[0]}.`) : null;
  return h('div', { class: 'knode kpane', 'data-knode': e.id, 'data-kind': e.kind }, crumbs, head, line, fold, tabs,
    h('div', { class: 'knode-more' }, earlier, g.asked ? knodeGaps(d) : null, said));
}
/**
 * Gaps (SPEC §5.6.13): the questions tasks had to ask people about it, the open ones first, each with "Add fact": a
 * fact written here answers it for the next task.
 */
function knodeGaps(d) {
  const g = d.gaps || { asked: 0, open: 0, recent: [] };
  if (!g.asked) return blk('knode-gaps', 'amber', 'Gaps (0)', h('p', { class: 'muted', 'data-knode-gaps': '0' }, 'No task had to ask a person about it.'));
  const items = g.recent.slice().sort((a, b) => Number(a.answered) - Number(b.answered) || b.at - a.at);
  return blk('knode-gaps', 'amber', `Gaps (${g.open} open of ${g.asked} asked)`, h('p', { class: 'muted small' }, 'Questions tasks had to ask a person about it: what the knowledge did not say. A fact added here answers it for the next task.'),
    h('ul', { class: 'knode-list', 'data-knode-gaps': String(g.open) }, items.map((x) => {
      const add = h('button', { type: 'button', class: 'btn small', 'data-gap-add': x.ask }, '+ Add fact');
      const li = h('li', { 'data-gap': x.ask, 'data-open': String(!x.answered) }, h('span', {}, x.text), ' ', h('span', { class: 'muted' }, '· '), h('a', { href: `#task/${encodeURIComponent(x.task)}` }, x.task), h('span', { class: 'muted' }, ` · ${ago(x.at)} · `),
        x.answered ? h('span', { class: 'pill ok' }, x.fact ? `answered: F${x.fact}` : 'answered') : h('span', { class: 'pill you' }, 'open'), ' ', x.answered ? null : add);
      add.addEventListener('click', () => {
        add.disabled = true;
        const t = h('textarea', { rows: 2, 'aria-label': `Fact for: ${x.text}`, 'data-gap-text': x.ask }, `${x.text.replace(/[?\s]+$/, '')}: `);
        const save = h('button', { type: 'button', class: 'btn pri small', 'data-gap-save': x.ask }, 'Save fact');
        save.addEventListener('click', () => act(save, async () => { await api('POST', '/api/knowledge/facts', { node: d.entity.id, text: t.value }); knode.last = ''; }, 'fact added'));
        li.append(h('div', { class: 'row kfe' }, t, save)); t.focus();
      });
      return li;
    })));
}
/** The five flip tiles: facts, docs and sources, open work, last learned, owners and people. */
function knodeTiles(d) {
  const c = d.counts;
  const factsT = kpi({ 'data-kpi': 'kn-facts' }, 'Facts', [String(c.facts), h('small', {}, d.query.below ? 'with all below' : 'here')],
    [kdot(c.proposed ? 'you' : c.facts ? 'ok' : ''), h('span', {}, `${c.byPeople} confirmed by people · ${c.learned} learned${c.proposed ? ` · ${c.proposed} to review` : ''}`)], null, null,
    fbBack('By group', null, fbList(d.groups.filter((g) => g.count).map((g) => [g.label, String(g.count)]), { key: 'kn-groups', max: 6, empty: 'No fact yet.' }),
      !d.query.below && c.below.confirmed + c.below.proposed > c.facts ? h('p', { class: 'fb-none', style: 'margin:0' }, `${c.below.confirmed + c.below.proposed} with everything below it`) : null));
  const docsT = kpi({ 'data-kpi': 'kn-docs' }, 'Docs and sources', [String(c.docs.files), h('small', {}, `${many(c.docs.chunks, 'chunk')}`)],
    [kdot(c.docs.failed ? 'bad' : c.docs.files ? 'ok' : ''), h('span', {}, `${many(c.docs.repos, 'repository', 'repositories')}${c.docs.failed ? `, ${c.docs.failed} failed` : ''} · ${many(c.docs.sources, 'source')} of facts`)], null, null,
    fbBack('Biggest docs', null, fbList(d.docs.map((f) => [kdocLabel(f), many(f.chunks, 'chunk')]), { key: 'kn-docs', empty: 'No document imported.' })));
  const workT = kpi({ 'data-kpi': 'kn-work' }, 'Open findings and tasks', [String(c.findings), h('small', {}, `${many(c.tasks, 'task')}`)],
    [kdot(c.findings ? 'you' : 'ok'), h('span', {}, c.findings ? `${many(c.findings, 'finding')} to act on` : 'no open finding')], null, null,
    fbBack('Open findings', null, fbList(d.findings.map((f) => [f.title, f.severity || '']), { key: 'kn-findings', empty: 'Nothing open.' })));
  const learnedT = kpi({ 'data-kpi': 'kn-learned' }, 'Last learned', d.lastLearned ? shortAgo(d.lastLearned) : '–',
    [kdot(d.lastLearned && Date.now() - d.lastLearned < 7 * DAY_MS ? 'ok' : ''), h('span', {}, d.lastLearned ? `${many(c.learned, 'learned fact')}${c.stale ? ` · ${c.stale} not checked for a while` : ''}` : 'nothing learned here yet')], null, null,
    fbBack('Learned from', null, fbList(d.sources.map((s) => [s.title || s.ref, s.kind, s.href]), { key: 'kn-sources', empty: 'No task taught it anything yet.' })));
  const who = d.entity.owners;
  const peopleT = kpi({ 'data-kpi': 'kn-people' }, 'Owners and people', String(who.length || c.people),
    [kdot(who.length ? 'ok' : 'you'), h('span', {}, who.length ? `${who.join(', ')}${d.entity.ownersFrom ? ` (of ${d.entity.ownersFrom.title})` : ''}` : 'no owner listed')], null, null,
    fbBack('People', null, fbList([...who.map((x) => [x, 'owner']), ...d.people.filter((x) => !who.includes(x)).map((x) => [x, 'confirmed facts'])], { key: 'kn-people', max: 6, empty: 'Nobody confirmed a fact here yet.' })));
  return h('div', { class: 'ctl knode-tiles', role: 'group', 'aria-label': 'This entity in numbers', 'data-knode-tiles': '' }, factsT, docsT, workT, learnedT, peopleT);
}
/** Docs of its services and the work its facts came from. */
function knodeDocs(d) {
  return [d.docs.length ? h('table', { class: 't', 'data-knode-docs': '' }, h('tr', {}, h('th', {}, 'Document'), h('th', {}, 'Service'), h('th', { class: 'n' }, 'Chunks'), h('th', { class: 'n' }, 'Tokens')),
    d.docs.map((f) => h('tr', { 'data-kdoc': `${f.repo}/${f.path}` }, h('td', {}, h('a', { href: f.service === KDOCS_IMPORT ? '#knowledge/transfer/import' : `#knowledge/service/${encodeURIComponent(f.service)}` }, kdocLabel(f))), h('td', {}, f.service === KDOCS_IMPORT ? 'your import' : f.service), h('td', { class: 'n' }, String(f.chunks)), h('td', { class: 'n' }, kilo(f.tokens)))))
    : h('p', { class: 'muted' }, d.services.length ? 'No document imported from its repositories yet.' : 'No service here keeps docs.'),
  d.sources.length ? h('p', { class: 'muted', 'data-knode-sources': '' }, 'Facts came from: ', d.sources.map((s, i) => [i ? ', ' : '', h('a', { href: s.href }, s.title && s.title !== s.ref ? `${s.ref} ${s.title}` : s.ref)])) : null];
}
/** Who said it, since when, what it rests on (each ground: holds or not), and its doubt. */
function knodeClaim(f) {
  const c = f.claim;
  if (!c) return null;
  const head = [c.said ? `said by ${c.said}` : null, c.from ? `true from ${c.from}` : null, c.sure ? `still true on ${new Date(c.sure.at).toISOString().slice(0, 10)}, by ${c.sure.by}` : null].filter(Boolean).join(' · ');
  if (!head && !c.doubt && !c.basis.length) return null;
  return h('div', { class: 'small', 'data-fact-claimed': f.id }, c.doubt ? h('p', { style: 'margin:4px 0' }, h('span', { class: 'pill warn', 'data-fact-doubt': f.id }, 'in doubt'), ` ${c.doubt.why}`) : null, head ? h('div', { class: 'muted' }, head) : null,
    c.basis.length ? h('details', {}, h('summary', { class: 'muted' }, `Rests on ${many(c.basis.length, 'ground')}`), h('ul', { style: 'margin:4px 0' }, c.basis.map((g) => h('li', { 'data-ground': g.kind, 'data-ok': g.ok === undefined ? 'unchecked' : String(g.ok) }, g.text, h('span', { class: 'muted' }, g.ok === undefined ? ' · kept as text' : g.ok ? ' · holds' : ''))))) : null);
}
/** Archive a confirmed fact: the toast's Undo restores it as it was (`knowledge.fact.restored`, linked to the archive). */
function factArchive(btn, id) {
  return act(btn, async () => {
    const r = await api('POST', `/api/knowledge/facts/${id}`, { action: 'retire' });
    toast(`F${id} archived: kept in the history, no step gets it`, async () => {
      try { await api('POST', `/api/knowledge/facts/${id}`, { action: 'restore', archive: r.archive }); toast(`F${id} restored`); } catch (x) { failed(x); }
      refresh();
    });
  });
}
/** Restore an archived fact from its history (its latest archive). */
function factRestore(btn, id) { return act(btn, () => api('POST', `/api/knowledge/facts/${id}`, { action: 'restore' }), `F${id} restored`); }
/** One fact as a row: its text, where it came from, who stands behind it, and the actions dop has for facts. */
function knodeFactRow(f, here) {
  const post = (b, body, msg) => act(b, () => api('POST', `/api/knowledge/facts/${f.id}`, body), msg);
  const btns = [];
  if (f.status === 'proposed' && TO_FILL.test(f.text)) btns.push(h('a', { class: 'btn', href: `#knowledge/review/details/F${f.id}`, 'data-knode-fill': f.id }, 'Fill in'));
  else if (f.status === 'proposed') {
    const ok = h('button', { type: 'button', class: 'btn pri', 'data-fact-confirm': f.id, onclick: () => post(ok, { action: 'confirm' }, `F${f.id} confirmed`) }, 'Confirm');
    const no = h('button', { type: 'button', class: 'btn', 'data-fact-reject': f.id, onclick: () => post(no, { action: 'reject' }, `F${f.id} rejected`) }, 'Reject');
    btns.push(ok, no);
  }
  const row = h('li', { class: `kfr${f.stale ? ' stale' : ''}`, 'data-knode-fact': f.id, 'data-group': f.group, 'data-status': f.status, onclick: (ev) => {
    if (ev.target.closest('button, a, textarea')) return;
    for (const r of document.querySelectorAll('.kfr.hi')) if (r !== row) r.classList.remove('hi');
    row.classList.toggle('hi', !!(knode.hi && knode.hi(row.classList.contains('hi') ? null : f)));
  } });
  const ed = h('button', { type: 'button', class: 'btn ghost', 'data-fact-edit': f.id, onclick: () => {
    const t = h('textarea', { rows: 2, 'aria-label': `Text of F${f.id}` }, f.text);
    const save = h('button', { type: 'button', class: 'btn pri' }, 'Save');
    save.addEventListener('click', () => post(save, { action: 'edit', text: t.value }, `F${f.id} saved`));
    row.append(h('div', { class: 'row kfe' }, t, save)); ed.disabled = true; t.focus();
  } }, 'Edit');
  if (f.status !== 'retired') btns.push(ed);
  // in doubt (SPEC §5.6.22): nothing code can check holds it any more; a person says how it is
  if (f.status === 'confirmed' && f.claim && f.claim.doubt) for (const [action, label, title, done] of [['still', 'Still true', 'It holds on your word; the grounds that no longer do are dropped', 'is still true'], ['ended', 'No longer true', 'It was true until today: kept in the past, no step gets it', 'ended today'], ['never', 'Never true', 'It was wrong all along: out of the past as well', 'was never true']]) {
    const b = h('button', { type: 'button', class: `btn${action === 'still' ? ' pri' : ''}`, 'data-fact-claim': action, title, onclick: () => post(b, { action }, `F${f.id} ${done}`) }, label);
    btns.push(b);
  }
  if (f.status === 'confirmed') { const rt = h('button', { type: 'button', class: 'btn ghost', 'data-fact-retire': f.id, title: 'Archive it: kept in the history, no step gets it; Undo puts it back', onclick: () => factArchive(rt, f.id) }, 'Archive'); btns.push(rt); }
  // an archived fact (the Archived filter): Restore puts it back as it was before its archive
  if (f.status === 'retired') { const rs = h('button', { type: 'button', class: 'btn', 'data-fact-restore': f.id, title: 'Back as it was before it was archived', onclick: () => factRestore(rs, f.id) }, 'Restore'); btns.push(rs); }
  const s = f.source;
  const from = f.origin ? h('a', { href: f.origin.href, 'data-fact-origin': f.origin.ref }, f.origin.ref) : null;
  const src = s.kind === 'learned' ? ['learned', from ? [' from ', from] : null] : s.kind === 'agent' ? [`proposed by ${s.by}`, from ? [' in ', from] : null] : s.kind === 'import' && /^src:/.test(s.note || '') ? ['from the source ', (s.evidence && s.evidence[0]) || s.why || ''] : s.kind === 'import' ? 'starter fact' : `${s.kind === 'chat' ? 'said in the chat' : 'added'} by ${s.by}`;
  row.append(h('div', { class: 'kft' }, f.text),
    h('div', { class: 'kfm' }, h('span', { class: 'key' }, `F${f.id}`),
      f.status === 'proposed' ? h('span', { class: 'pill you' }, 'to review') : null, f.always ? h('span', { class: 'pill', title: 'every step under it gets it' }, 'always given') : null,
      f.stale ? h('span', { class: 'pill', 'data-stale': '', title: 'neither changed nor found still true by a check for a long while (Settings: spec.context.recheck.staleDays, 90 days by default)' }, 'not checked for a while') : null, f.expired ? h('span', { class: 'pill bad' }, 'expired') : null,
      f.checked && f.checked.verdict === 'same' ? h('span', { class: 'pill', 'data-checked': 'same', title: 'dop looked with read-only means and found the same' }, `checked ${new Date(f.checked.at).toISOString().slice(0, 10)}, by ${f.checked.by.join(', ')}`) : null,
      f.checked && f.checked.verdict === 'different' ? h('span', { class: 'pill warn', 'data-checked': 'different', title: `${f.checked.by.join(', ')} says otherwise` }, `checked ${new Date(f.checked.at).toISOString().slice(0, 10)}: ${f.checked.by.join(', ')} says otherwise`, f.checked.correction ? [' · ', h('a', { href: `#knowledge/review/details/F${f.checked.correction}` }, `F${f.checked.correction}`)] : null) : null,
      f.envs.map((x) => h('span', { class: 'chip env', 'data-env': x }, x)),
      h('span', { class: 'muted' }, f.node !== here ? `on ${f.where} · ` : '', src, f.confirmedBy ? ` · confirmed by ${f.confirmedBy}` : '', ` · ${f.updated !== f.created ? 'changed' : f.learned ? 'learned' : 'added'} ${ago(f.updated)}`, f.pr ? h('span', { 'data-fact-pr': `${f.pr.repo}#${f.pr.number}` }, ' · proposed in ', h('a', { href: f.pr.url, target: '_blank', rel: 'noopener' }, `${f.pr.repo}#${f.pr.number}`)) : null,
        f.confidence !== null ? ` · ${Math.round(f.confidence * 100)}% sure` : '')),
    // a fact without a claim has nothing here (DOM append would write "null")
    ...[knodeClaim(f)].filter(Boolean), h('div', { class: 'kfa' }, btns));
  return row;
}
/** The fact list: search, filters, the environments, "with everything below", grouped rows, Show more. Only the list redraws. */
/** A fact folded away under "N more →": its section opened (a link into it, a fact changed from the chat). */
function knodeUnfold(row) {
  if (!row.hidden) return;
  const sec = row.closest('[data-knode-group]');
  if (!sec) { row.hidden = false; return; }
  knode.open.add(sec.dataset.knodeGroup);
  for (const r of sec.querySelectorAll('[data-knode-fact][hidden]')) r.hidden = false;
  delete sec.dataset.folded;
  sec.querySelector('[data-knode-fold]')?.remove();
}
function knodeFacts(d, url) {
  const box = h('section', { class: 'knode-facts', 'data-knode-facts': '', 'aria-label': 'Facts' });
  const list = h('div', { 'data-knode-factlist': '' });
  let t;
  const reload = async () => {
    try { const nd = await api('GET', url()); knode.last = ''; fill(nd); } catch (e) { toast(e.message); }
  };
  // a fact changed from the chat: the list again, the changed facts lit
  knode.reload = reload;
  const q = h('input', { type: 'search', value: knode.q, placeholder: 'Search the facts', 'aria-label': 'Search the facts', 'data-knode-search': '' });
  q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { knode.q = q.value; knode.limit = 50; knode.offset = 0; reload(); }, 220); });
  const chips = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show', 'data-knode-filters': '' }, KNODE_FILTERS.map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(knode.filter === k), 'data-knode-filter': k, onclick: (ev) => {
    knode.filter = k; knode.limit = 50; knode.offset = 0;
    for (const b of chips.children) b.setAttribute('aria-pressed', String(b === ev.currentTarget));
    reload();
  } }, label)));
  const below = h('input', { type: 'checkbox', 'data-knode-below': '', checked: knode.below ? true : null });
  below.addEventListener('change', () => { knode.below = below.checked; knode.limit = 50; knode.offset = 0; reload(); });
  const hasBelow = d.children.some((c) => !['repo', 'env', 'cloud'].includes(c.kind));
  const envBox = h('div', { class: 'seg knode-envs', role: 'group', 'aria-label': 'Environment', 'data-knode-envs': '' });
  // the sections with their counts (of what the search and the filters keep): All, or one section with all its facts
  const secs = h('div', { class: 'seg knode-secs', role: 'group', 'aria-label': 'Section', 'data-knode-secs': '' });
  const toSec = (k) => knodeGo(knodeTabHref('facts', k));
  const fill = (nd) => {
    const here = nd.entity.id;
    const shown = nd.groups.filter((g) => g.count || g.key === knode.sec);
    secs.replaceChildren(...[['', 'All', nd.facts.total], ...shown.map((g) => [g.key, g.label, g.count])].map(([k, label, n]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(knode.sec === k), 'data-knode-sec': k || 'all', onclick: () => toSec(k) }, label, h('b', {}, String(n)))));
    // the count on the Facts tab follows "with everything below"
    const tn = box.closest('[data-knode]')?.querySelector('[data-knode-tab-n=facts]');
    if (tn) tn.textContent = `(${nd.facts.all})`;
    envBox.replaceChildren(...(nd.envs.length ? [h('span', { class: 'muted small' }, 'Environment'), ...['', ...nd.envs].map((x) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(knode.env === x), 'data-knode-env': x || 'all', onclick: () => { knode.env = knode.env === x ? '' : x; knode.limit = 50; knode.offset = 0; reload(); } }, x || 'any'))] : []));
    envBox.hidden = !nd.envs.length;
    const items = nd.facts.items;
    const groups = nd.groups.filter((g) => items.some((f) => f.group === g.key));
    const more = nd.facts.next !== null ? h('button', { type: 'button', class: 'btn', 'data-knode-more': '', onclick: () => {
      if (knode.limit < 200) knode.limit = Math.min(200, knode.limit + 50); else knode.offset = nd.facts.next;
      reload();
    } }, knode.limit < 200 ? `Show more (${nd.facts.total - nd.facts.offset - items.length} left)` : 'Next page') : null;
    list.replaceChildren(...[
      h('p', { class: 'muted small', 'data-knode-count': `${nd.facts.total}/${nd.facts.all}` }, nd.facts.total === nd.facts.all ? `${many(nd.facts.all, 'fact')}${nd.query.below ? ' here and below' : ''}` : `${nd.facts.total} of ${many(nd.facts.all, 'fact')} match`,
        knode.offset ? [' · ', h('button', { type: 'button', class: 'linkish', 'data-knode-first': '', onclick: () => { knode.offset = 0; reload(); } }, 'back to the first page')] : null),
      items.length ? groups.map((g) => {
        const rows = items.filter((f) => f.group === g.key).map((f) => knodeFactRow(f, here));
        // in All a section shows its first facts and "N more →": the rest in place (or the section, when the rest is on a later page)
        const fold = !knode.sec && !knode.open.has(g.key) && g.count > KNODE_FOLD;
        if (fold) for (const r of rows.slice(KNODE_FOLD)) r.hidden = true;
        const sec = h('section', { class: 'kgrp', 'data-knode-group': g.key, 'data-folded': fold ? '' : null },
          h('h3', {}, g.label, h('span', { class: 'muted' }, ` ${g.count}`)),
          h('ul', { class: 'kfacts' }, rows));
        if (fold) {
          const more = h('button', { type: 'button', class: 'linkish kmore', 'data-knode-fold': g.key, 'aria-label': `${g.count - KNODE_FOLD} more in ${g.label}` }, `${g.count - KNODE_FOLD} more →`);
          more.addEventListener('click', () => {
            if (rows.length < g.count) return toSec(g.key);
            knode.open.add(g.key);
            for (const r of rows) r.hidden = false;
            delete sec.dataset.folded; more.remove();
            if (rows[KNODE_FOLD]) rows[KNODE_FOLD].querySelector('button, a')?.focus({ preventScroll: true });
          });
          sec.append(more);
        }
        return sec;
      })
        : h('div', { class: 'empty', 'data-knode-nofacts': '' }, nd.facts.all ? 'No fact matches: try fewer words or another filter.' : `No fact here yet.${hasBelow && !knode.below ? ' Tick "with everything below" for the facts of its teams and services.' : ''}`),
      more].flat().filter(Boolean));
    // facts just changed from the chat stay lit for a few seconds, over the redraws that follow
    if (knode.lit && Date.now() - knode.litAt < 8000) for (const id of knode.lit) { const r = list.querySelector(`[data-knode-fact="${id}"]`); if (r) { knodeUnfold(r); r.classList.add('hi', 'kchanged'); if (!knode.litShown) { knode.litShown = true; r.scrollIntoView({ block: 'nearest' }); } } }
  };
  fill(d);
  box.append(secs, h('div', { class: 'knode-fbar' }, q, chips, hasBelow ? h('label', { class: 'muted', title: 'also the facts of the teams and services below it' }, below, ' with everything below') : null, envBox), list);
  return box;
}
/**
 * Its own sphere: the entity in the middle facing you, its parent above, its children below, what it depends on and
 * what needs it at the sides; drag turns it, the wheel or + and − zoom, a click opens a small card with "Open →", a
 * double click goes there. Chips show one kind of link only. On a phone the sphere folds away behind a button.
 */
function knodeSphere(d) {
  const e = d.entity;
  const view = knode.views.get(knode.key) || { yaw: 0, pitch: 0.1, zoom: 1, rel: 'all', sel: null, open: false };
  knode.views.set(knode.key, view);
  const relOf = (r) => (r.rel === 'parent' || r.rel === 'depends-on' || r.rel === 'needed-by' ? r.rel : 'learned');
  const seen = new Set([e.id]);
  const items = [];
  for (const r of d.related) if (!seen.has(r.id)) { seen.add(r.id); items.push({ ...r, rel: relOf(r), how: r.rel === 'parent' ? 'above it' : r.dir === 'in' ? `${r.rel} it` : r.rel }); }
  for (const c of d.children) if (!seen.has(c.id)) { seen.add(c.id); items.push({ ...c, rel: ['repo', 'env', 'cloud'].includes(c.kind) ? 'sat' : 'child', how: 'below it', dir: 'out' }); }
  for (const g of d.grandchildren || []) if (!seen.has(g.id) && seen.has(g.via)) { seen.add(g.id); items.push({ ...g, rel: 'child', how: `under ${(d.children.find((c) => c.id === g.via) || {}).title || ''}`, dir: 'out', deep: true }); }
  const shown = items.slice(0, 60);
  // where each one sits: δ from the centre, θ around it (up = π/2); parent on top, children along the bottom
  const spread = (xs, a0, a1, dl) => xs.forEach((x, i) => { x.th = xs.length === 1 ? (a0 + a1) / 2 : a0 + ((a1 - a0) * i) / (xs.length - 1); x.dl = xs.length > 9 && i % 2 ? dl + 0.42 : dl; });
  const by = (k) => shown.filter((x) => x.rel === k);
  spread(by('parent'), Math.PI / 2, Math.PI / 2, 0.85);
  spread([...by('depends-on'), ...shown.filter((x) => x.rel === 'learned' && x.dir === 'out')], Math.PI * 0.68, Math.PI * 1.02, 0.95);
  spread([...by('needed-by'), ...shown.filter((x) => x.rel === 'learned' && x.dir === 'in')], -Math.PI * 0.02, Math.PI * 0.32, 0.95);
  spread([...by('child').filter((x) => !x.deep), ...by('sat')], Math.PI * 1.12, Math.PI * 1.88, 0.8);
  // the level below the children: further out, near the child it hangs under
  for (const x of shown.filter((y) => y.deep)) { const p = shown.find((y) => y.id === x.via); const sib = shown.filter((y) => y.deep && y.via === x.via); const i = sib.indexOf(x);
    x.th = (p ? p.th : Math.PI * 1.5) + (i - (sib.length - 1) / 2) * 0.22; x.dl = (p ? p.dl : 0.8) + 0.55; }
  for (const x of shown) x.v = [Math.sin(x.dl) * Math.cos(x.th), Math.sin(x.dl) * Math.sin(x.th), Math.cos(x.dl)];
  const centre = { ...e, v: [0, 0, 1], rel: 'self', counts: { confirmed: d.counts.confirmed, proposed: d.counts.proposed } };
  const all = [centre, ...shown];
  const byId = new Map(all.map((x) => [x.id, x]));
  const visible = (x) => x === centre || view.rel === 'all' || x.rel === view.rel;
  let C = mapColours(), theme = lookKey();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cv = h('canvas', { tabindex: '0', role: 'img', 'aria-label': `${e.title} in the middle, ${many(shown.length, 'linked node')} around it. Drag to turn, the wheel or + and − to zoom, Enter on a node in the list below opens it.` });
  const tip = h('div', { class: 'fmap-tip', hidden: true });
  const pop = h('div', { class: 'kpop', hidden: true, role: 'dialog', 'aria-label': 'Node', 'data-knode-pop': '' });
  const legend = h('div', { class: 'fmap-lg' }, h('span', {}, h('i', { style: `background:${C.focus}` }), 'this'), h('span', {}, h('b', { style: `color:${C.do}` }, '→'), ' depends on'), d.related.some((r) => relOf(r) === 'learned') ? h('span', {}, h('b', { style: `color:${C.ok}` }, '⇢'), ' learned link') : null);
  const zoomBy = (f) => { view.zoom = Math.max(0.6, Math.min(2.6, view.zoom * f)); dirty = true; };
  const stage = h('div', { class: 'fmap-s knode-stage' }, cv, tip, pop, legend, mapZoomBar([['+', 'Closer', () => zoomBy(1.25)], ['−', 'Farther', () => zoomBy(1 / 1.25)], ['⟲', 'Back to the start', () => { Object.assign(view, { yaw: 0, pitch: 0.1, zoom: 1 }); showPop(null); dirty = true; }]]));
  const chips = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show links', 'data-knode-rel': '' }, KNODE_REL.filter(([k]) => k === 'all' || shown.some((x) => x.rel === k)).map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(view.rel === k), 'data-knode-rel-chip': k, onclick: (ev) => {
    view.rel = k; for (const b of chips.children) b.setAttribute('aria-pressed', String(b === ev.currentTarget));
    if (view.sel && !visible(byId.get(view.sel))) showPop(null);
    for (const a of listEl.querySelectorAll('[data-knode-node]')) a.hidden = !visible(byId.get(a.dataset.knodeNode));
    dirty = true;
  } }, label, k === 'all' ? null : h('b', {}, ` ${shown.filter((x) => x.rel === k).length}`))));
  const listEl = h('div', { class: 'fmap-l knode-l', role: 'group', 'aria-label': 'Linked nodes', 'data-knode-list': '' },
    shown.length ? shown.map((x) => h('a', { href: knodeHref(x), 'data-knode-node': x.id, hidden: visible(x) ? null : true, title: `${KIND_LABEL[x.kind] || x.kind}, ${x.how}`, onfocus: () => { hover = x.id; dirty = true; }, onblur: () => { hover = null; dirty = true; } },
      h('i', { class: 'kd', style: `--c:${C[KMAP_LEVEL[x.kind]] || C.ot}` }), x.title, h('span', { class: 'muted' }, ` ${x.how}`))) : h('span', { class: 'muted' }, 'Nothing linked to it yet.'),
    items.length > shown.length ? h('span', { class: 'muted' }, `+${items.length - shown.length} more in the tree`) : null);
  let W = 0, H = 0, dpr = 1, dirty = true, drag = null, hover = null, vel = [0, 0];
  const ctx = cv.getContext('2d');
  const fit = () => { const r = cv.getBoundingClientRect(); dpr = window.devicePixelRatio || 1; W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); dirty = true; };
  new ResizeObserver(fit).observe(cv);
  const proj = (v) => {
    const cy = Math.cos(view.yaw), sy = Math.sin(view.yaw), cp = Math.cos(view.pitch), sp = Math.sin(view.pitch);
    const x1 = v[0] * cy + v[2] * sy, z1 = -v[0] * sy + v[2] * cy;
    const y2 = v[1] * cp - z1 * sp, z2 = v[1] * sp + z1 * cp;
    const Rs = Math.min(W, H) * 0.36 * view.zoom, f = 3.2, k = f / (f - z2);
    return [W / 2 + x1 * Rs * k, H / 2 - y2 * Rs * k, z2, k];
  };
  const front = (q) => (q[2] + 1) / 2;
  const size = (x) => (x === centre ? 15 : Math.min(13, 5 + 1.6 * Math.sqrt((x.counts ? x.counts.confirmed + x.counts.proposed + (x.counts.chunks || 0) : 0))));
  const R = (x, q) => size(x) * q[3] * (0.6 + 0.4 * front(q)) * Math.min(1.5, view.zoom);
  const dust = Array.from({ length: 240 }, (_, i) => fib(240, i));
  const slerp = (a, b, t) => { const dd2 = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])); const w = Math.acos(dd2); if (w < 1e-4) return a; const s0 = Math.sin((1 - t) * w) / Math.sin(w), s1 = Math.sin(t * w) / Math.sin(w); return [0, 1, 2].map((i) => a[i] * s0 + b[i] * s1); };
  const arc = (a, b, lift) => Array.from({ length: 15 }, (_, i) => { const t = i / 14; const v = slerp(a, b, t); const l = 1 + lift * Math.sin(Math.PI * t); return proj(v.map((z) => z * l)); });
  cv.knodeAt = (id) => { const x = byId.get(id); if (!x || !W) return null; const q = proj(x.v); return { x: q[0], y: q[1], z: q[2] }; };
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const focus = hover || lit || view.sel;
    const R0 = Math.min(W, H) * 0.36 * view.zoom * 3.2 / Math.sqrt(3.2 * 3.2 - 1);
    ctx.globalAlpha = 0.5; ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(W / 2, H / 2, R0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = C.mute;
    for (const v of dust) { const q = proj(v); ctx.globalAlpha = 0.06 + 0.25 * front(q); ctx.beginPath(); ctx.arc(q[0], q[1], 0.5 + 0.5 * front(q), 0, Math.PI * 2); ctx.fill(); }
    // the links: the tree as thin grey arcs, depends on / needed by violet and lifted, learned ones dashed green
    for (const x of shown) {
      if (!visible(x)) continue;
      const dep = x.rel === 'depends-on' || x.rel === 'needed-by' || x.rel === 'learned';
      const col = x.rel === 'learned' ? C.ok : dep ? C.do : C.mute;
      const from = x.deep && byId.has(x.via) ? byId.get(x.via) : centre;
      if (x.deep && !visible(from)) continue;
      const pts = x.dir === 'in' ? arc(x.v, from.v, dep ? 0.14 : 0) : arc(from.v, x.v, dep ? 0.14 : 0);
      const on = focus === x.id;
      ctx.setLineDash(x.rel === 'learned' ? [5, 4] : []); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = on ? 2.2 : dep ? 1.5 : 1;
      for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; ctx.globalAlpha = (focus && !on ? 0.25 : dep ? 0.8 : 0.55) * (0.2 + 0.8 * (front(a) + front(b)) / 2); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      if (dep) {
        const to = x.dir === 'in' ? centre : x; const qb = proj(to.v); const r = R(to, qb) + 3;
        let i = pts.length - 1; while (i > 1 && Math.hypot(pts[i][0] - qb[0], pts[i][1] - qb[1]) < r) i--;
        const [ex, ey] = pts[i], [px, py] = pts[i - 1]; const an = Math.atan2(ey - py, ex - px);
        ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 7 * Math.cos(an - 0.4), ey - 7 * Math.sin(an - 0.4)); ctx.lineTo(ex - 7 * Math.cos(an + 0.4), ey - 7 * Math.sin(an + 0.4)); ctx.closePath(); ctx.fill();
      }
      ctx.setLineDash([]);
    }
    const order = all.filter(visible).map((x) => ({ x, q: proj(x.v) })).sort((a, b) => a.q[2] - b.q[2]);
    for (const { x, q } of order) {
      const r = R(x, q), depth = 0.3 + 0.7 * front(q);
      const c = x === centre ? C.focus : C[KMAP_LEVEL[x.kind]] || C.ot;
      const hollow = x !== centre && x.counts && !(x.counts.confirmed + x.counts.proposed + (x.counts.chunks || 0));
      ctx.globalAlpha = (focus && focus !== x.id && x !== centre ? 0.55 : 1) * depth;
      ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2);
      if (hollow) { ctx.fillStyle = C.panel; ctx.fill(); ctx.setLineDash([2.5, 2]); ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); } else { ctx.fillStyle = c; ctx.fill(); }
      if (x === centre) { ctx.globalAlpha = 0.25 * depth; ctx.beginPath(); ctx.arc(q[0], q[1], r + 7, 0, Math.PI * 2); ctx.fillStyle = C.focus; ctx.fill(); }
      if (x.id === view.sel || x.id === hover || x.id === lit) { ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(q[0], q[1], r + 5, 0, Math.PI * 2); ctx.strokeStyle = C.focus; ctx.lineWidth = 2; ctx.stroke(); }
      if (q[2] < -0.1 && x.id !== view.sel && x.id !== hover) continue;
      ctx.globalAlpha = Math.max(0.45, depth);
      ctx.fillStyle = x === centre ? C.ink1 : C.ink;
      ctx.font = x === centre ? '600 13px system-ui,sans-serif' : kleaf(x) || KMAP_SAT.includes(x.kind) ? '11.5px ui-monospace,Menlo,monospace' : '600 12px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(x === centre || !(kleaf(x) || KMAP_SAT.includes(x.kind)) ? x.title : x.name, q[0], x.th !== undefined && Math.sin(x.th) < -0.2 ? q[1] + r + 14 : q[1] - r - 7);
    }
    ctx.globalAlpha = 1;
    cv.dataset.drawn = String(order.length);
    placePop();
  }
  function showPop(x) {
    view.sel = x ? x.id : null;
    if (!x) { pop.hidden = true; dirty = true; return; }
    const n = x.counts ? x.counts.confirmed + x.counts.proposed : null;
    pop.replaceChildren(h('div', { class: 'kph' }, h('b', {}, x.title), h('button', { type: 'button', class: 'kpx', 'aria-label': 'Close', onclick: () => showPop(null) }, '×')),
      h('div', { class: 'muted' }, `${cap(KIND_LABEL[x.kind] || x.kind)}${x === centre ? ' · this page' : ` · ${x.how}`}${n !== null ? ` · ${many(n, 'fact')}` : ''}`),
      h('div', { class: 'row' }, x === centre ? null : h('a', { class: 'btn pri', href: knodeHref(x), 'data-knode-pop-open': x.id }, 'Open →'),
        h('button', { type: 'button', class: 'btn', 'data-knode-pop-ask': x.id, onclick: () => askAbout(x.id) }, 'Ask about this')));
    pop.hidden = false; dirty = true;
  }
  function placePop() {
    if (pop.hidden || !view.sel) return;
    const x = byId.get(view.sel); if (!x) return;
    const q = proj(x.v);
    const r = R(x, q), up = q[1] - r - 10 - pop.offsetHeight >= 4;
    pop.classList.toggle('below', !up);
    pop.style.left = `${Math.max(100, Math.min(W - 100, q[0]))}px`; pop.style.top = `${up ? q[1] - r - 10 : q[1] + r + 10}px`;
  }
  const nodeAt = (ev) => {
    const r = cv.getBoundingClientRect(); const px = ev.clientX - r.left, py = ev.clientY - r.top;
    let best = null, bd = Infinity;
    for (const x of all) { if (!visible(x)) continue; const q = proj(x.v); if (q[2] < -0.2) continue; const dd2 = Math.hypot(q[0] - px, q[1] - py); if (dd2 <= Math.max(11, R(x, q) + 4) && dd2 < bd) { bd = dd2; best = x; } }
    return best;
  };
  const go = (x) => { if (x && x !== centre) location.hash = knodeHref(x); };
  cv.addEventListener('pointerdown', (ev) => { drag = { x: ev.clientX, y: ev.clientY, moved: 0 }; cv.setPointerCapture(ev.pointerId); cv.classList.add('drag'); vel = [0, 0]; });
  cv.addEventListener('pointermove', (ev) => {
    if (drag) { const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = ev.clientX; drag.y = ev.clientY; tip.hidden = true;
      view.yaw += dx * 0.008; view.pitch = Math.max(-1.35, Math.min(1.35, view.pitch + dy * 0.008)); vel = still ? [0, 0] : [dx * 0.008, dy * 0.008]; dirty = true; return; }
    const x = nodeAt(ev); const id = x ? x.id : null;
    if (id !== hover) { hover = id; dirty = true; }
    if (!x) { tip.hidden = true; cv.style.cursor = ''; return; }
    const q = proj(x.v); cv.style.cursor = 'pointer'; tip.hidden = false;
    tip.textContent = `${x.title} · ${KIND_LABEL[x.kind] || x.kind}${x.counts ? ` · ${many(x.counts.confirmed + x.counts.proposed, 'fact')}` : ''}`; tip.style.left = `${q[0]}px`; tip.style.top = `${q[1] - R(x, q)}px`;
  });
  cv.addEventListener('pointerup', (ev) => { cv.classList.remove('drag'); const moved = drag ? drag.moved : 99; drag = null; if (moved < 5) { vel = [0, 0]; showPop(nodeAt(ev)); } });
  cv.addEventListener('pointerleave', () => { tip.hidden = true; if (hover) { hover = null; dirty = true; } });
  cv.addEventListener('dblclick', (ev) => go(nodeAt(ev)));
  cv.addEventListener('wheel', (ev) => { ev.preventDefault(); zoomBy(ev.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
  cv.addEventListener('keydown', (ev) => {
    const k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[ev.key];
    if (k) { ev.preventDefault(); view.yaw += k[0]; view.pitch = Math.max(-1.35, Math.min(1.35, view.pitch + k[1])); dirty = true; }
    if (ev.key === '+' || ev.key === '=') zoomBy(1.25);
    if (ev.key === '-') zoomBy(1 / 1.25);
    if (ev.key === 'Escape') showPop(null);
    if (ev.key === 'Enter' && view.sel) go(byId.get(view.sel));
  });
  function frame() {
    if (!cv.isConnected) return;
    requestAnimationFrame(frame);
    if (!W) fit();
    if (lookKey() !== theme) { theme = lookKey(); C = mapColours(); dirty = true; }
    if (!drag && Math.abs(vel[0]) + Math.abs(vel[1]) > 0.0004) { view.yaw += vel[0]; view.pitch = Math.max(-1.35, Math.min(1.35, view.pitch + vel[1])); vel = vel.map((v) => v * 0.92); dirty = true; }
    if (dirty && W) { dirty = false; draw(); }
  }
  let lit = null;
  knode.hi = (f) => {
    if (!f) { lit = null; dirty = true; return false; }
    const words = f.text.toLowerCase();
    const x = (f.node !== e.id && byId.get(f.node)) || shown.find((y) => y.name.length > 2 && new RegExp(`(^|[^a-z0-9-])${y.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9-])`).test(words)) || null;
    lit = x ? x.id : null; dirty = true;
    cv.dataset.lit = lit || '';
    return true;
  };
  if (view.sel && byId.has(view.sel)) showPop(byId.get(view.sel));
  requestAnimationFrame(frame);
  // on a phone the sphere folds away: the list of linked nodes stays, the button shows the sphere
  const wrap = h('section', { class: `knode-sph${view.open ? ' open' : ''}`, 'data-knode-sphere': '', 'aria-label': 'Its place on the tree' });
  const toggle = h('button', { type: 'button', class: 'btn ghost knode-tog', 'aria-expanded': String(!!view.open), 'data-knode-sphere-toggle': '', onclick: () => { view.open = !view.open; wrap.classList.toggle('open', view.open); toggle.setAttribute('aria-expanded', String(view.open)); toggle.textContent = view.open ? 'Hide the sphere' : 'Show the sphere'; fit(); } }, view.open ? 'Hide the sphere' : 'Show the sphere');
  const box = h('div', { class: 'kmap knode-map' }, h('div', { class: 'kmap-bar' }, chips, toggle), stage, listEl);
  const full = mapFullButton(box);
  stage.querySelector('.fmap-z').append(full);
  wrap.append(box);
  return wrap;
}
let knowFile = null;
let knowChunkFocused = '';
const TOPIC_LABEL = Object.fromEntries(FACT_TOPICS);

// ---------------------------------------------------------------- starter facts: fill in the blanks in place
/** What was typed into blanks, kept across redraws of the page: "<fact id>:<blank>" → text. */
const fillDraft = new Map();
/** The text of a fact cut into its words and its [to fill: …] parts: [{ text } | { hint }]. */
function fillParts(text) {
  const out = [];
  const re = /\[to fill\b[^\]]*\]/gi;
  let at = 0, m;
  while ((m = re.exec(text))) { if (m.index > at) out.push({ text: text.slice(at, m.index) }); out.push({ hint: m[0].replace(/^\[to fill\b:?\s*/i, '').replace(/\]$/, '').trim() }); at = m.index + m[0].length; }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
/** Which of the known names may fill a blank, by its hint; only what dop already knows (Policy, intakes, tool servers). */
function fillChoices(hint, sg) {
  if (!sg) return [];
  const x = hint.toLowerCase();
  if (/approv|\bok of\b|contact or role/.test(x)) return sg.approvers;
  if (/channel|queue|tracker|incident/.test(x)) return [...sg.channels, ...sg.trackers];
  if (/pipeline|deploy/.test(x)) return sg.tools;
  return [];
}
/**
 * The sentence of a starter fact with an input in place of each blank (the hint is its placeholder). `onChange` hears
 * every keystroke; Enter moves to the next blank and, in the last one, calls `onLast`. Each blank lists what dop knows
 * that may fit it (a datalist) and, with `chips`, as buttons under the sentence.
 */
function fillSentence(f, o) {
  const inputs = [];
  const choices = [];
  const kids = fillParts(f.text).map((p) => {
    if (p.text !== undefined) return p.text;
    const i = inputs.length;
    const key = `${f.id}:${i}`;
    const known = fillChoices(p.hint, o.suggestions);
    const list = known.length ? `kfl-${f.id}-${i}` : null;
    const inp = h('input', { type: 'text', class: 'kblank', placeholder: p.hint, 'aria-label': `Fill in: ${p.hint}`, 'data-blank': i, autocomplete: 'off', ...(list ? { list } : {}) });
    // the blank grows with what is typed (up to a line), so the answer stays readable in the sentence
    const fit = () => { inp.size = Math.max(10, Math.min(60, Math.max(p.hint.length, inp.value.length + 2))); inp.classList.toggle('done', !!inp.value.trim()); };
    inp.value = fillDraft.get(key) || '';
    // a value the AI suggested keeps its mark until the person changes it
    const ai = fillAiValue.get(key);
    if (ai && ai.value === inp.value) { inp.dataset.ai = ai.confidence; inp.title = `Suggested with AI (${ai.confidence} confidence): check it, then Save and confirm`; }
    fit();
    inp.addEventListener('input', () => {
      fillDraft.set(key, inp.value); fit(); o.onChange();
      if (inp.dataset.ai && inp.value !== (fillAiValue.get(key) || {}).value) { delete inp.dataset.ai; inp.removeAttribute('title'); fillAiValue.delete(key); }
    });
    inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      const next = inputs[i + 1];
      if (next) next.focus(); else o.onLast();
    });
    inputs.push(inp);
    if (known.length) choices.push({ hint: p.hint, known, inp, list });
    return [inp, list ? h('datalist', { id: list }, known.map((k) => h('option', { value: k }))) : null];
  });
  const chipRows = o.chips ? choices.map((c) => h('div', { class: 'ksugg', 'data-suggest': c.inp.dataset.blank }, h('span', { class: 'muted' }, `Known here for “${c.hint}”:`),
    c.known.map((k) => h('button', { type: 'button', class: 'chip', tabindex: '-1', 'data-suggest-value': k, onclick: () => { c.inp.value = k; c.inp.dispatchEvent(new Event('input')); c.inp.focus(); } }, k)))) : [];
  const aiBox = h('div', { class: 'kai-box', 'data-ai-note': f.id, 'aria-live': 'polite' });
  const s = { f, el: h('div', { class: 'kfill', 'data-fill-text': f.id }, kids), aiBox, inputs, chipRows, answers: () => inputs.map((x) => x.value.trim()), filled: () => inputs.every((x) => x.value.trim()), any: () => inputs.some((x) => x.value.trim()),
    clear: () => inputs.forEach((_, i) => { fillDraft.delete(`${f.id}:${i}`); fillAiValue.delete(`${f.id}:${i}`); }) };
  if (fillAi.has(f.id)) aiShow(s, fillAi.get(f.id), false);
  return s;
}

/**
 * Suggest with AI (SPEC §5.6): the answer for one fact. High and medium values go into empty blanks (never over what
 * the person typed), each with the evidence it came from; low ones are shown greyed with Use, never filled in; "not
 * found" leaves the blank empty. Saving and confirming stays the person's action.
 */
const fillAi = new Map();
const fillAiValue = new Map();
function aiShow(s, res, fresh) {
  fillAi.set(s.f.id, res);
  if (fresh) for (const b of res.blanks) {
    const inp = s.inputs[b.index];
    if (!inp || b.status !== 'suggested' || inp.value.trim()) continue;
    const key = `${s.f.id}:${b.index}`;
    fillAiValue.set(key, { value: b.value, confidence: b.confidence });
    inp.value = b.value;
    inp.dispatchEvent(new Event('input'));
    inp.dataset.ai = b.confidence;
    inp.title = `Suggested with AI (${b.confidence} confidence): check it, then Save and confirm`;
  }
  const ev = (e) => e.link ? h('a', { class: 'kev', href: e.link, title: `from ${e.label}` }, e.label) : h('span', { class: 'kev', title: `from ${e.label}` }, e.label);
  const one = (b) => {
    const hint = s.inputs.length > 1 ? `“${b.hint}”: ` : '';
    if (b.status === 'not-found') return h('div', { class: 'kai nf', 'data-ai-blank': b.index, 'data-ai-status': 'not-found' }, `✨ ${hint}not found${b.why ? ` (${b.why})` : ''}; left empty.`);
    const inp = s.inputs[b.index];
    const use = b.status === 'low' ? h('button', { type: 'button', class: 'chip', 'data-ai-use': `${s.f.id}:${b.index}`, onclick: () => { inp.value = b.value; inp.dispatchEvent(new Event('input')); inp.focus(); } }, 'Use') : null;
    return h('div', { class: `kai${b.status === 'low' ? ' low' : ''}`, 'data-ai-blank': b.index, 'data-ai-status': b.status },
      `✨ ${hint}`, b.status === 'low' ? 'maybe ' : '', h('b', {}, b.value), h('span', { class: 'kai-c', 'data-ai-confidence': b.confidence }, b.status === 'low' ? 'low confidence, not filled in' : `${b.confidence} confidence`), use,
      h('div', { 'data-ai-evidence': b.index }, h('span', { class: 'muted' }, 'from '), b.evidence.map(ev)), b.why ? h('div', { class: 'muted' }, b.why) : null);
  };
  s.aiBox.replaceChildren(...(res.stopped ? [h('div', { class: 'kai nf' }, `✨ Not asked: ${res.stopped}.`)] : res.blanks.map(one)),
    res.stopped ? '' : h('div', { class: 'kai-cost', 'data-ai-cost': res.costUsd }, `$${res.costUsd.toFixed(4)}${res.model ? ` · ${res.model}` : ''} · check each value before Save and confirm`));
}
/** The ✨ button of one fact: asks for its blanks alone (its own small budget). */
function aiFactButton(s, sg, skipTab) {
  if (!sg) return null;
  const b = h('button', { type: 'button', class: 'btn kai-btn', 'data-suggest-fact': s.f.id, ...(skipTab ? { tabindex: '-1' } : {}), 'aria-label': `Suggest with AI for F${s.f.id}`, title: sg.on ? `Suggest with AI: values from what dop can read here, with their evidence (at most $${sg.perFactUsd.toFixed(2)})` : `Suggest with AI is off: ${sg.why}` }, '✨');
  if (!sg.on) b.disabled = true;
  b.addEventListener('click', async () => {
    b.disabled = true;
    s.aiBox.replaceChildren(h('div', { class: 'kai nf' }, '✨ Looking…'));
    try { aiShow(s, await api('POST', `/api/knowledge/facts/${s.f.id}/suggest`, {}), true); } catch (e) { s.aiBox.replaceChildren(h('div', { class: 'kai nf' }, `✨ ${e.message}`)); } finally { b.disabled = false; }
  });
  return b;
}
function factRow(f, opts = {}) {
  const btns = [];
  const ref = `F${f.id}`;
  const toFill = f.status === 'proposed' && TO_FILL.test(f.text);
  // a starter fact: its blanks are inputs in the sentence; one button saves the text and confirms it (one person, both in the history)
  const fill = toFill ? fillSentence(f, { suggestions: opts.suggestions, chips: true, onChange: () => { save.disabled = !fill.filled(); }, onLast: () => { if (fill.filled()) save.click(); } }) : null;
  const save = toFill ? h('button', { class: 'btn pri', 'data-fact-fill': f.id }, 'Save and confirm') : null;
  if (toFill) {
    save.disabled = !fill.filled();
    save.addEventListener('click', () => act(save, async () => { await api('POST', `/api/knowledge/facts/${f.id}`, { action: 'fill', answers: fill.answers() }); fill.clear(); }, `F${f.id} saved and confirmed: the next steps there get it`));
    const no = h('button', { class: 'btn', 'data-fact-reject': f.id, title: 'Not a fact here: it is retired and kept in the history' }, 'Not needed');
    no.addEventListener('click', () => act(no, async () => { await api('POST', `/api/knowledge/facts/${f.id}`, { action: 'reject' }); fill.clear(); }, `F${f.id} set aside`));
    btns.push(save, no);
    const ai = aiFactButton(fill, opts.ai);
    if (ai) { ai.textContent = '✨ Suggest with AI'; btns.push(ai); }
  } else if (f.status === 'proposed') {
    const ok = h('button', { class: 'btn pri', 'data-fact-confirm': f.id }, 'Confirm');
    ok.addEventListener('click', () => act(ok, () => api('POST', `/api/knowledge/facts/${f.id}`, { action: 'confirm' }), `F${f.id} confirmed`));
    const no = h('button', { class: 'btn', 'data-fact-reject': f.id }, 'Reject');
    no.addEventListener('click', () => act(no, () => api('POST', `/api/knowledge/facts/${f.id}`, { action: 'reject' }), `F${f.id} rejected`));
    btns.push(ok, no);
  }
  if (f.status === 'retired') { const rs = h('button', { class: 'btn', 'data-fact-restore': f.id, title: 'Back as it was before it was retired' }, 'Restore'); rs.addEventListener('click', () => factRestore(rs, f.id)); btns.push(rs); }
  if (f.status !== 'retired') {
    const ed = h('button', { class: 'btn', 'data-fact-edit': f.id }, 'Edit');
    ed.addEventListener('click', () => {
      const t = h('textarea', { rows: 2, style: 'width:100%' }, f.text);
      const save = h('button', { class: 'btn pri' }, 'Save');
      save.addEventListener('click', () => act(save, () => api('POST', `/api/knowledge/facts/${f.id}`, { action: 'edit', text: t.value }), `F${f.id} saved`));
      ed.closest('[data-fact]').append(h('div', { class: 'row' }, t, save));
      ed.disabled = true;
    });
    btns.push(ed);
    const al = h('button', { class: 'btn', 'data-fact-always-toggle': f.id }, f.always ? 'Only when found' : 'Always give it');
    al.addEventListener('click', () => act(al, () => api('POST', `/api/knowledge/facts/${f.id}`, { action: 'edit', always: !f.always }), `F${f.id} saved`));
    if (f.status === 'confirmed') btns.push(al);
    if (f.status === 'confirmed') {
      const rt = h('button', { class: 'btn', 'data-fact-retire': f.id }, 'Retire');
      rt.addEventListener('click', () => factArchive(rt, f.id));
      btns.push(rt);
    }
  }
  const src = f.source.kind === 'agent' ? `proposed by ${f.source.by}${f.source.task ? ` in ${f.source.task}` : ''}` : f.source.kind === 'import' ? `starter fact from ${f.source.by}` : f.source.kind === 'learned' ? `learned${f.source.confidence !== undefined ? ` (${Math.round(f.source.confidence * 100)}% sure)` : ''}` : `${f.source.kind === 'chat' ? 'said in the chat' : 'added'} by ${f.source.by}`;
  const origin = f.source.kind === 'learned' && f.source.origin ? learnedOrigin(f.source.origin) : null;
  return h('div', { class: 'card', 'data-fact': f.id, ...(opts.select ? { 'data-review-item': ref } : {}) },
    h('div', { class: 'hd' }, opts.select ? reviewCheck(ref) : null, h('span', { class: 'key' }, `F${f.id}`), h('span', { class: `pill ${f.status === 'confirmed' ? 'ok' : f.status === 'proposed' ? 'you' : ''}` }, f.status), toFill ? h('span', { class: 'pill bad', 'data-to-fill': '' }, 'to fill') : null, f.source.topic ? h('span', { class: 'pill', 'data-topic': f.source.topic }, TOPIC_LABEL[f.source.topic] || f.source.topic) : null, f.always ? h('span', { class: 'pill', 'data-always': '' }, 'always given') : null, f.expired ? h('span', { class: 'pill bad' }, 'expired') : null,
      f.source.kind === 'learned' ? h('span', { class: 'klearn', 'data-fact-learned': f.id, title: 'found by the learn step in finished work' }, 'learned') : null,
      h('span', { class: 'muted' }, ` ${f.where} · ${src}`, origin ? [' from ', origin] : null, ` · read ${f.reads} ${f.reads === 1 ? 'time' : 'times'}`)),
    f.source.kind === 'learned' && f.source.why && f.status === 'proposed' ? h('div', { class: 'small muted', 'data-learned-why': '' }, `Waits because ${f.source.why}.`) : null,
    toFill ? [h('div', { class: 'khint', 'data-fill-hint': '' }, 'Fill in the blanks, then Save and confirm.'), fill.el, fill.aiBox, fill.chipRows] : h('div', { style: 'white-space:pre-wrap;margin:6px 0' }, f.text),
    opts.side ? opts.side : null,
    btns.length ? h('div', { class: 'row' }, btns) : null,
    opts.select ? draftPanel(ref, opts.draft, opts.review) : null);
}
async function viewKnowledgeAddService(team) {
  const list = await loadTemplateList(true);
  shell([knowledgeTabs('', knowledgeCount),
    crumbTrail(['Knowledge', '#knowledge'], ['Tree', '#knowledge/tree'], `A new service of ${team}`),
    h('div', { class: 'conns', 'data-service-templates': '' }, list.knowledge.filter((t) => t.scope === 'team').map((t) => knowledgeTplCard(t, team)),
      h('a', { class: 'card conn tpl blank', href: '#config/new/t/org-service', 'data-blank': 'Service' }, h('div', { class: 'body' }, h('div', { class: 'ti' }, 'Blank service'), h('div', { class: 'muted' }, 'Only the service, no starter facts.'))))]);
}
/**
 * One knowledge template: what the top node needs (the company's name, or the service's), then "Add more now
 * (optional)" folded with the rest, part by part; what it makes (resources and starter facts), then the result. A part
 * left empty makes nothing (owner 2026-12-31: "I only wanted to create the company").
 */
async function viewKnowledgeTemplate(id, team) {
  const [list, v] = await Promise.all([loadTemplateList(true), api('GET', '/api/knowledge')]);
  const t = list.knowledge.find((x) => x.id === id);
  if (!t) { shell([h('div', { class: 'kill' }, `No knowledge template ${id}.`)]); return; }
  const values = Object.fromEntries(t.inputs.map((i) => [i.name, i.default]));
  if (team && t.inputs.some((i) => i.name === 'team')) values.team = team;
  const units = v.nodes.filter((n) => ['company', 'department', 'team'].includes(n.kind)).map((n) => n.name);
  const refs = (kind) => (kind === 'OrgUnit' ? units : []);
  const top = t.inputs.filter((i) => !i.section);
  const sections = [];
  for (const i of t.inputs.filter((x) => x.section)) {
    const s = sections.find(([n]) => n === i.section);
    if (s) s[1].push(i); else sections.push([i.section, [i]]);
  }
  const more = sections.length ? h('details', { class: 'ktpl-more', 'data-ktpl-more': '' }, h('summary', {}, 'Add more now (optional)'),
    h('p', { class: 'muted small' }, 'Each part left empty makes nothing. You can add all of it later from the Tree.'),
    sections.map(([name, inputs]) => h('div', { class: 'ktpl-part', 'data-ktpl-part': name }, h('h4', {}, name), inputForm(inputs, values, () => schedule(), refs)))) : null;
  const formBox = h('div', { class: 'card form2', id: 'ktplform' }, inputForm(top, values, () => schedule(), refs), more);
  // "Fill this in." waits until the field was touched: an empty form is not a list of errors
  const touched = new Set();
  formBox.addEventListener('input', (e) => { if (e.target.dataset && e.target.dataset.input) touched.add(e.target.dataset.input); });
  const summary = h('div', { 'data-summary': '' });
  const head = top.find((i) => i.name === 'companyTitle');
  const save = h('button', { class: 'btn pri', 'data-knowledge-make': '', disabled: true }, t.scope === 'team' ? 'Add the service' : `Create ${head ? head.label.replace(/ name$/i, '').toLowerCase() : 'the tree'}`);
  const note = h('span', { class: 'muted small', 'data-ktpl-note': '' });
  const factList = (facts, results) => h('ul', { class: 'plan', 'data-starter-facts': '' }, facts.map((f, i) => {
    const r = results ? results[i] : null;
    return h('li', { 'data-starter-fact': f.node, 'data-action': r ? r.status : 'proposed' },
      h('span', { class: `pill ${r && r.status === 'failed' ? 'bad' : 'you'}` }, r ? (r.status === 'failed' ? 'Not made' : `F${r.id} to review`) : 'To review'), ' ',
      f.always ? h('span', { class: 'pill' }, 'always given') : null, ' ', h('span', { class: 'muted' }, f.node), h('div', {}, f.text),
      r && r.why ? h('div', { class: 'small muted' }, r.why) : null);
  }));
  let timer; let seq = 0;
  async function update() {
    const mine = ++seq;
    try {
      const p = await api('POST', '/api/templates/knowledge/plan', { id, inputs: values });
      if (mine !== seq) return;   // an answer to older inputs
      const shown = Object.fromEntries(Object.entries(p.problems).filter(([k, m]) => touched.has(k) || m !== 'Fill this in.'));
      markInputs(formBox, shown);
      if (more && Object.keys(shown).some((k) => more.querySelector(`[data-fieldbox="${k}"]`))) more.open = true;
      const bad = Object.keys(p.problems).length;
      const make = p.items.filter((i) => ['create', 'propose', 'after'].includes(i.action)).length;
      save.disabled = !!bad || p.items.some((i) => i.action === 'error') || (!make && !p.facts.length);
      const missing = t.inputs.filter((i) => p.problems[i.name] === 'Fill this in.' && !shown[i.name]).map((i) => i.label);
      note.textContent = Object.keys(shown).length ? 'Fix the fields marked above.' : missing.length ? `Fill in the ${missing[0].toLowerCase()} to go on.` : p.items.some((i) => i.action === 'error') ? 'Something would not load: see the list.'
        : p.facts.length ? 'The tree is in force when made. The starter facts wait under To review: fill in each [to fill: …] part, then confirm it.' : 'It is in force when made. Add the rest later from the Tree.';
      summary.replaceChildren(h('h3', {}, 'Resources'), planList(p.items),
        ...(p.facts.length ? [h('h3', {}, `Starter facts (${p.facts.length})`), factList(p.facts),
          h('p', { class: 'muted small' }, 'Starter facts are placeholders, never facts: no step gets one until a person has filled it in and confirmed it.')] : []));
    } catch (e) { summary.replaceChildren(h('div', { class: 'err' }, e.message)); }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(update, 250); }
  save.addEventListener('click', () => making(save, async () => {
    const r = await api('POST', '/api/templates/knowledge/apply', { id, inputs: values });
    tplCache = null;
    shell([knowledgeTabs('', knowledgeCount + r.facts.filter((f) => f.status === 'proposed').length), h('h2', { 'data-blk': 'done' }, `${t.title}: what happened`), planList(r.results),
      ...(r.facts.length ? [h('h3', {}, 'Starter facts'), factList(r.facts, r.facts)] : []),
      h('div', { class: 'row', style: 'margin-top:14px' }, r.facts.length ? h('a', { class: 'btn pri', href: '#knowledge/review/details', 'data-fill-facts': '' }, 'Fill in the starter facts') : null,
        h('a', { class: `btn${r.facts.length ? '' : ' pri'}`, href: '#knowledge/tree', 'data-see-tree': '' }, 'See the tree'))]);
  }));
  shell([knowledgeTabs('', knowledgeCount),
    crumbTrail(['Knowledge', '#knowledge'], ['Tree', '#knowledge/tree'], team ? ['Service templates', `#knowledge/add-service/${encodeURIComponent(team)}`] : null),
    h('h2', { 'data-tone': 'green', 'data-blk': 'knowledge-template' }, t.title), h('p', { class: 'muted' }, t.description),
    formBox, h('div', { class: 'row savebar' }, save, note), h('h2', { 'data-blk': 'what-will-be-created' }, 'What will be created'), summary]);
  update();
}
async function viewKnowledge(arg) {
  const [sub, ...rest] = (arg || '').split('/');
  if (sub === 'service' && rest.length) return viewKnowledgeService(rest.join('/'));
  if (sub === 'node' && rest.length >= 2) return viewKnowledgeNode(rest[0], rest.slice(1).join('/'));
  if (sub === 'template' && rest.length) return viewKnowledgeTemplate(rest[0], rest[1] ? decodeURIComponent(rest[1]) : undefined);
  if (sub === 'add-service' && rest.length) return viewKnowledgeAddService(decodeURIComponent(rest[0]));
  if (sub === 'review' && !rest.length) return window.dopDesk.view();
  if (sub === 'review') return viewKnowledgeReview(rest[0] === 'all');
  if (sub === 'tree') return viewKnowledgeTree();
  if (sub === 'kb') return viewKnowledgeKb();
  // what a task gets is the Context of its job now (owner 2026-12-22); old links land there
  if (sub === 'preview') { location.replace(rest.length && rest.join('/') ? jobCtxHref(rest.join('/')) : '#inbox/tasks'); return; }
  // Patterns moved to Fleet → Findings (owner 2026-12-22), now Inbox → Findings (2026-12-26): the old addresses land there, the finding and the filter kept
  if (sub === 'patterns') { location.replace(`${FD_HOME}${rest.length ? `/${rest.map(encodeURIComponent).join('/')}` : ''}${route().q}`); return; }
  // Recently learned, newest first (it was a panel beside the map until 2026-12-22)
  if (sub === 'learned') return viewKnowledgeLearned();
  // Export / Import (docs/knowledge-export.md): #knowledge/transfer[/export|/import][?node=<id>]
  if (sub === 'transfer') return viewKnowledgeTransfer(rest[0] === 'import' ? 'import' : rest[0] === 'export' ? 'export' : '');
  // the Overview: the map (#knowledge and #knowledge/map); old anchors of the side panel land on its page
  if (sub === 'recently-learned' || /recently-learned/.test(location.search + location.hash.split('?')[1])) { location.replace('#knowledge/learned'); return; }
  return viewKnowledgeMap();
}
/** The page's choices, kept while it redraws: what to export, the file picked, its plan, the person's changes to it. */
const kx = { at: '', node: '', scope: '', format: 'json', history: false, enc: 'none', file: null, plan: null, keep: false, map: {}, include: new Set(), done: null, auto: false, layout: 'folders', root: '', extract: false, find: true, parts: {} };
const KX_PLAN = { new: ['new', 'ok'], changed: ['changed', 'you'], same: ['the same', ''], duplicate: ['duplicate', 'run'], conflict: ['conflict', 'bad'], invalid: ['invalid', 'bad'], skipped: ['left out', ''] };
// a person's own Markdown (not a dop export) goes as documents: folders as nodes or one node, read by the model on asking
const kxBody = () => ({ file: kx.file.b64, name: kx.file.name, ...(kx.file.age ? (kx.file.pass ? { passphrase: kx.file.pass } : { identity: kx.file.ident }) : {}), keepStatus: kx.keep, map: kx.map, include: [...kx.include],
  layout: kx.layout, ...(kx.root || kx.node ? { root: kx.root || kx.node } : {}), extract: kx.extract, find: kx.find, parts: kx.parts });
/** The largest file an import takes (GET /api/knowledge/imports maxBytes; 25 MB before a core said it). */
let kxMax = 25 * 1024 * 1024;
const kxMb = (n) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)} KB` : `${Math.round((n / 1024 / 1024) * 10) / 10} MB`);
/**
 * An import call whose 413 says what to do: core's own (the file is over the limit) as it is; a proxy's (dop never saw
 * the upload) with the limit and where the real cap is, so a file under the limit is not a mystery.
 */
async function kxSend(path, body) {
  try { return await api('POST', path, body); } catch (e) {
    if (e && e.status === 413) {
      const size = kx.file && kx.file.size ? ` (${kxMb(kx.file.size)})` : '';
      e.message = e.proxy
        ? `The upload${size} was refused as too large by the server in front of dop (HTTP 413), before it reached dop. An import takes files up to ${kxMb(kxMax)}: the proxy's body limit for this address is lower (for nginx: client_max_body_size). Ask whoever runs it, or import a smaller file.`
        : `${e.message}. Split it, or zip it (Markdown packs small).`;
    }
    throw e;
  }
}
async function kxReplan() {
  kx.plan = await kxSend('/api/knowledge/import/plan', kxBody());
  if (kx.plan.kind === 'documents') return;
  // opened from a node's menu: the branch of the file goes under that node, once
  if (kx.node && !kx.auto && kx.plan.scope && kx.plan.scope.node !== kx.node && !(kx.plan.scope.node in kx.map)) {
    kx.auto = true; kx.map[kx.plan.scope.node] = kx.node;
    kx.plan = await kxSend('/api/knowledge/import/plan', kxBody());
  }
}
/** The import plan: what each node and fact becomes; the person may map nodes, leave them out, bring duplicates in. */
function kxPlanView(pl, nodes) {
  const c = pl.counts;
  const chips = h('div', { class: 'row', 'data-kx-counts': '' }, ['new', 'changed', 'same', 'duplicate', 'conflict', 'invalid', 'skipped'].map((k) => (c[k] ? h('span', { class: `pill ${KX_PLAN[k][1]}`, 'data-kx-count': k }, `${c[k]} ${KX_PLAN[k][0]}`) : null)),
    c.masked ? h('span', { class: 'pill bad', 'data-kx-count': 'masked' }, `${c.masked} secret${c.masked === 1 ? '' : 's'} masked`) : null,
    c.create ? h('span', { class: 'pill you', 'data-kx-count': 'create' }, `${c.create} node${c.create === 1 ? '' : 's'} to create`) : null,
    c.learned ? h('span', { class: 'pill', 'data-kx-count': 'learned' }, `${c.learned} learned node${c.learned === 1 ? '' : 's'} and links`) : null);
  const re = (btn) => act(btn, kxReplan, undefined, { redraw: true });
  const odd = pl.nodes.filter((n) => n.status !== 'known' || n.action !== 'use');
  const nodeRows = odd.length ? h('div', { 'data-kx-nodes': '' }, h('h3', {}, 'Nodes not on this tree as they are'),
    h('ul', { class: 'plist' }, odd.map((n) => {
      const pick = dd({ ariaLabel: `Where ${n.path.join(' › ')} goes`, value: kx.map[n.id] || (n.action === 'create' ? 'create' : n.action === 'skip' ? 'skip' : n.to), attrs: { 'data-kx-map': n.id }, minWidth: 220,
        options: [n.status === 'unknown' && n.action !== 'skip' || kx.map[n.id] === 'create' ? { value: 'create', label: 'Create it here' } : null, { value: 'skip', label: 'Leave it out' }, ...factNodes(nodes).map((x) => ({ value: x.id, label: `Put it on ${x.label}` }))] });
      pick.addEventListener('change', () => { kx.map[n.id] = pick.value; re(pick); });
      return h('li', { 'data-kx-node': n.id, 'data-action': n.action }, h('span', { class: `pill ${n.action === 'create' ? 'you' : n.action === 'skip' ? '' : 'run'}` }, n.action === 'create' ? 'create' : n.action === 'skip' ? 'left out' : 'mapped'), ' ',
        h('b', {}, n.path.join(' › ')), h('span', { class: 'muted' }, ` · ${n.kind}`), ' ', pick, n.why ? h('div', { class: 'muted small' }, n.why) : null);
    }))) : null;
  const order = ['conflict', 'duplicate', 'changed', 'new', 'invalid', 'same', 'skipped'];
  const groups = order.map((k) => [k, pl.facts.filter((f) => f.plan === k || (k === 'duplicate' && f.plan === 'new' && kx.include.has(f.ref) && f.existing))]).filter(([, l]) => l.length);
  const factRow = (f) => {
    const can = f.plan === 'duplicate' || f.plan === 'conflict' || (kx.include.has(f.ref) && f.existing);
    const inc = can ? h('label', { class: 'muted small' }, h('input', { type: 'checkbox', checked: kx.include.has(f.ref) ? '' : null, 'data-kx-include': f.ref, onchange: (e) => { if (e.target.checked) kx.include.add(f.ref); else kx.include.delete(f.ref); re(e.target); } }), ' bring it in anyway') : null;
    return h('li', { 'data-kx-fact': f.ref, 'data-plan': f.plan },
      h('span', { class: `pill ${KX_PLAN[f.plan][1]}` }, KX_PLAN[f.plan][0]), ' ', h('span', { class: 'key' }, f.ref), ' ', h('span', { class: 'muted' }, f.to || f.node), f.becomes && (f.plan === 'new' || f.plan === 'changed') ? h('span', { class: 'muted' }, ` → ${f.becomes}`) : null,
      h('div', {}, f.text), f.existing && f.plan !== 'new' ? h('div', { class: 'muted small', 'data-kx-existing': f.existing.id }, `Here, F${f.existing.id} (${f.existing.status}): ${f.existing.text}`) : null,
      f.why ? h('div', { class: 'muted small' }, f.why) : null, f.masked ? h('div', { class: 'fix small' }, `Masked: ${f.masked.join(', ')}`) : null, inc);
  };
  const lists = groups.map(([k, l]) => h('details', { open: ['same', 'skipped'].includes(k) ? null : '', 'data-kx-group': k }, h('summary', {}, `${cap(KX_PLAN[k][0])} (${l.length})`), h('ul', { class: 'plist' }, l.slice(0, 300).map(factRow)), l.length > 300 ? h('p', { class: 'muted small' }, `… ${l.length - 300} more`) : null));
  const n = c.new + c.changed;
  const nothing = !(n + c.create + c.learned);
  const go = h('button', { class: 'btn pri', 'data-kx-apply': '', disabled: nothing ? '' : null }, n ? `Import ${many(n, 'fact')}` : 'Import');
  go.addEventListener('click', () => act(go, async () => {
    const r = await kxSend('/api/knowledge/import', kxBody());
    kxDone(r);
  }));
  const ks = pl.keepStatus;
  return h('div', { class: 'card', 'data-kx-plan': '' },
    h('div', { class: 'row', style: 'margin-top:0' }, h('b', { 'data-kx-from': pl.from }, pl.from && pl.from !== '?' ? `dop export of ${pl.from}, into ${pl.name}` : `dop Markdown without its README, into ${pl.name}`),
      h('span', { class: 'muted' }, [`${pl.format === 'md' ? 'Markdown' : 'JSON'}${pl.encrypted ? ', encrypted' : ''}`, pl.exportedBy ? `exported by ${pl.exportedBy}${pl.exportedAt ? ` on ${pl.exportedAt.slice(0, 10)}` : ''}` : null, pl.scope ? pl.scope.path.join(' › ') : null].filter(Boolean).join(' · '))),
    pl.digest !== 'ok' ? h('div', { class: 'fix', 'data-kx-edited': '' }, pl.from && pl.from !== '?' ? 'The file was edited after export (its digest does not match): edits show as changes below; read them before you import.' : 'This file has no README with its digest: read the plan before you import.') : null,
    nothing ? h('div', { class: 'empty', 'data-kx-nothing': '' }, c.same ? `Nothing new in this file: ${many(c.same, 'fact')} ${c.same === 1 ? 'is' : 'are'} here already${c.skipped ? `, ${c.skipped} left out` : ''}.` : c.skipped || c.invalid ? `Nothing to import: ${c.skipped ? `${c.skipped} left out` : ''}${c.skipped && c.invalid ? ', ' : ''}${c.invalid ? `${c.invalid} invalid` : ''} (see below).` : 'No dop facts or nodes in this file. Your own notes? Pick the Markdown or text file itself (or a zip of them): they come in as documents.') : null,
    chips, nodeRows, lists,
    h('p', { class: 'muted small', 'data-kx-status-note': '' }, ks.asked ? (ks.allowed ? 'Statuses as in the file: confirmed facts stay confirmed. This is your own export of this profile, and the import is in the audit.' : `Keep their status: refused. ${ks.why}`) : 'Facts come in as proposed: they wait under To review (and auto-apply, if it is on), as any proposal.'),
    h('div', { class: 'row' }, go, h('span', { class: 'muted small' }, 'One batch: Undo takes it all back.')));
}
function kxDone(r) {
  kx.done = r; kx.plan = null; kx.file = null; kx.include = new Set(); kx.map = {}; kx.extract = false; kx.parts = {};
  const c = r.batch.counts;
  toast(`Import ${r.batch.id}: ${many(c.facts, 'fact')}${c.docs ? `, ${many(c.docs, 'document')}` : ''}${c.nodes ? `, ${many(c.nodes, 'node')} created` : ''}${r.failed.length ? `; not imported: ${r.failed.length}` : ''}`);
}
const KX_DOC = { new: ['new', 'ok'], same: ['the same', ''], duplicate: ['duplicate', 'run'], invalid: ['invalid', 'bad'] };
const kxUsd = (n) => `$${(Math.round(n * 1000) / 1000).toFixed(n && n < 0.01 ? 3 : 2)}`;
/**
 * The plan of a person's own documents (not a dop export): where each file goes, what reading them costs, the facts the
 * model found once asked; then the import (facts to review and the files as documents) or the files as documents only.
 */
function kxDocsView(pl, nodes) {
  const c = pl.counts, ai = pl.ai;
  const re = (el) => act(el, kxReplan, undefined, { redraw: true });
  const folders = pl.files.some((f) => f.path.includes('/'));
  const layout = folders ? h('div', { role: 'radiogroup', 'aria-label': 'Where the files go', class: 'apr', 'data-kx-layout': pl.layout },
    ...[['folders', 'Folders become nodes', 'each folder a node of the tree (an existing one by its name, else a new one)'], ['one', 'All on one node', 'every file on the node picked below']].map(([v, label, small]) =>
      h('label', { class: 'apr-opt' }, h('input', { type: 'radio', name: 'kxlayout', value: v, checked: pl.layout === v ? '' : null, 'data-kx-layout-opt': v, onchange: (e) => { kx.layout = v; re(e.target); } }), h('span', {}, h('b', {}, label), h('small', {}, small))))) : null;
  const root = dd({ ariaLabel: folders ? 'The node the folders go under' : 'The node the file goes on', value: pl.root, attrs: { 'data-kx-root': '' }, minWidth: 260, options: factNodes(nodes).map((x) => ({ value: x.id, label: x.label })) });
  root.addEventListener('change', () => { kx.root = root.value; re(root); });
  const nodeRows = pl.nodes.length ? h('div', { 'data-kx-nodes': '' }, h('h3', {}, 'Folders'), h('ul', { class: 'plist' }, pl.nodes.map((n) => {
    const pick = dd({ ariaLabel: `Where the folder ${n.folder} goes`, value: kx.map[n.folder] || (n.action === 'create' ? 'create' : n.action === 'skip' ? 'skip' : n.to), attrs: { 'data-kx-map': n.folder }, minWidth: 220,
      options: [{ value: 'create', label: 'A new node' }, { value: 'skip', label: 'Leave it out' }, ...factNodes(nodes).map((x) => ({ value: x.id, label: `Put it on ${x.label}` }))] });
    pick.addEventListener('change', () => { kx.map[n.folder] = pick.value; re(pick); });
    return h('li', { 'data-kx-folder': n.folder, 'data-action': n.action }, h('span', { class: `pill ${n.action === 'create' ? 'you' : n.action === 'skip' ? '' : 'run'}` }, n.action === 'create' ? 'new node' : n.action === 'skip' ? 'left out' : 'on'), ' ',
      h('b', {}, n.folder), n.action === 'use' && n.to ? h('span', { class: 'muted' }, ` → ${n.to}`) : null, ' ', pick, n.why ? h('div', { class: 'muted small' }, n.why) : null);
  }))) : null;
  const parts = pl.parts || [];
  const label = (id) => { const x = nodes.find((m) => m.id === id); return x ? (x.kind === 'service' ? x.name : x.title) : (pl.nodes.find((m) => m.to === id) || parts.find((m) => m.node === id) || {}).title || id; };
  const fileRows = h('details', { open: pl.files.length <= 12 ? '' : null, 'data-kx-files': '' }, h('summary', {}, `Files (${pl.files.length})`), h('ul', { class: 'plist' }, pl.files.slice(0, 300).map((f) =>
    h('li', { 'data-kx-docfile': f.path, 'data-action': f.action }, h('span', { class: `pill ${f.action === 'use' ? 'ok' : ''}` }, f.action === 'use' ? 'document' : 'left out'), ' ', h('b', {}, f.path), f.node ? h('span', { class: 'muted' }, ` → ${label(f.node)}`) : null,
      h('div', { class: 'muted small' }, [f.title !== f.path ? f.title : null, many(f.sections, 'section'), `${kilo(Math.ceil(f.chars / 4))} tokens`, f.encoding !== 'utf-8' ? `read as ${f.encoding}` : null, f.why].filter(Boolean).join(' · '))))),
    pl.files.length > 300 ? h('p', { class: 'muted small' }, `… ${pl.files.length - 300} more`) : null);
  const skipped = pl.skipped.length ? h('details', { 'data-kx-skipped': '' }, h('summary', {}, `Not taken (${pl.skipped.length})`), h('ul', { class: 'plist' }, pl.skipped.slice(0, 100).map((x) => h('li', {}, h('b', {}, x.path), h('span', { class: 'muted' }, ` · ${x.why}`))))) : null;
  // the knowledge model: what it would cost, or why it cannot read them now
  const readBtn = h('button', { class: 'btn', 'data-kx-extract': '' }, `Extract facts (at most ${kxUsd(ai.estimateUsd)})`);
  readBtn.addEventListener('click', () => { kx.extract = true; act(readBtn, kxReplan); });
  const aiBox = h('div', { class: ai.on || ai.extracted ? 'card' : 'fix', 'data-kx-ai': ai.extracted ? 'extracted' : ai.on ? 'on' : 'off' },
    ai.extracted ? h('div', {}, h('b', {}, `Read by ${ai.model || 'the knowledge model'}: ${many(pl.facts.length, 'fact')} found`), h('span', { class: 'muted' }, ` · spent ${kxUsd(ai.costUsd || 0)}${ai.unread ? ` · ${many(ai.unread, 'part')} not read (the cap of one import or today's budget): they are still stored as documents` : ''}${ai.dropped && ai.dropped.length ? ` · ${ai.dropped.length} dropped by the checks` : ''}`))
      : ai.on ? [h('div', {}, `The knowledge model (${ai.model}) can read ${many(ai.calls, 'part')} of about 20 000 characters and propose the facts they state, each with the file and heading it rests on. `,
        h('span', { class: 'muted' }, `Estimate: at most ${kxUsd(ai.estimateUsd)} (${kxUsd(ai.usdPerCall)} a part; cap of one import ${kxUsd(ai.capUsd)}; learning budget left today ${kxUsd(ai.leftUsd)}).${ai.unread ? ` ${many(ai.unread, 'part')} more stay documents only.` : ''}`)), h('div', { class: 'row' }, readBtn)]
      : h('div', {}, h('b', {}, 'The knowledge model cannot read them now'), `: ${ai.why || 'no model'}. `,
        ai.connect ? [h('a', { class: 'btn small pri', href: ai.connect, 'data-kx-connect': '' }, 'Connect Claude →'), ' '] : null,
        /learning budget/.test(ai.why || '') ? [h('a', { class: 'btn small', href: `${BUDGETS_HASH}/learning`, 'data-kx-raise-budget': '' }, 'Raise the learning budget'), ' '] : null,
        'You can store the files as documents: they are searchable, and tasks on their nodes are given the parts that fit.'));
  // the services and teams the text names: the new ones to rename, merge, move or leave out; the facts each node here gets
  const findSw = h('label', { class: 'row muted', 'data-kx-find': kx.find ? 'on' : 'off', title: 'Off: every fact goes on its file\'s node, as the folders say. Turning it on after a read without it reads the files again.' },
    h('input', { type: 'checkbox', checked: kx.find ? '' : null, 'data-kx-find-sw': '', onchange: (e) => { kx.find = e.target.checked; re(e.target); } }), ' Find services and teams in the text');
  const edit = (key, patch) => { kx.parts[key] = { ...(kx.parts[key] || {}), ...patch }; };
  const orgs = nodes.filter((n) => ['company', 'department', 'team'].includes(n.kind));
  const partRow = (p) => {
    const name = h('input', { type: 'text', value: p.title, 'aria-label': `Name of ${p.name}`, 'data-kx-part-title': p.key, style: 'min-width:160px' });
    name.addEventListener('change', () => { edit(p.key, { title: name.value.trim() }); re(name); });
    const kind = dd({ ariaLabel: `Kind of ${p.name}`, value: p.kind, attrs: { 'data-kx-part-kind': p.key }, minWidth: 130, options: ['service', 'team', 'department', 'host', 'cluster'].map((k) => ({ value: k, label: KIND_LABEL[k] || k })) });
    kind.addEventListener('change', () => { edit(p.key, { kind: kind.value }); re(kind); });
    const what = dd({ ariaLabel: `What ${p.name} becomes`, value: p.action === 'merge' ? p.node : p.action, attrs: { 'data-kx-part-action': p.key }, minWidth: 220,
      options: [{ value: 'create', label: 'A new node, to review' }, { value: 'skip', label: 'Leave it out (facts on their file\'s node)' }, ...factNodes(nodes).map((x) => ({ value: x.id, label: `Merge into ${x.label}` }))] });
    what.addEventListener('change', () => { const v = what.value; edit(p.key, v === 'create' ? { skip: false, to: '' } : v === 'skip' ? { skip: true, to: '' } : { skip: false, to: v }); re(what); });
    const up = p.action === 'create' ? dd({ ariaLabel: `Where ${p.name} hangs`, value: p.parent || '', attrs: { 'data-kx-part-parent': p.key }, minWidth: 200,
      options: [...factNodes(orgs).map((x) => ({ value: x.id, label: `under ${x.label}` })), ...parts.filter((x) => x.action === 'create' && x.key !== p.key && x.kind !== 'service').map((x) => ({ value: x.node, label: `under ${x.kind} ${x.title} (new)` }))] }) : null;
    if (up) up.addEventListener('change', () => { edit(p.key, { parent: up.value }); re(up); });
    return h('li', { 'data-kx-part': p.key, 'data-action': p.action }, h('span', { class: `pill ${p.action === 'create' ? 'you' : p.action === 'skip' ? '' : 'run'}` }, p.action === 'create' ? `new ${p.kind}` : p.action === 'skip' ? 'left out' : 'merged'), ' ',
      h('b', {}, p.title), p.action === 'create' && p.node ? h('span', { class: 'muted' }, ` · ${p.node}`) : null, h('span', { class: 'muted', 'data-kx-part-facts': p.facts }, ` · ${many(p.facts, 'fact')}`),
      h('div', { class: 'row' }, name, kind, up, what),
      p.sample && p.sample.length ? h('ul', { class: 'muted small', 'data-kx-part-sample': '' }, p.sample.map((x) => h('li', {}, x))) : null,
      h('div', { class: 'muted small' }, [p.evidence && p.evidence.length ? `from ${p.evidence.slice(0, 3).join(', ')}${p.evidence.length > 3 ? ` and ${p.evidence.length - 3} more` : ''}` : null, p.why].filter(Boolean).join(' · ')));
  };
  const partRows = parts.length ? h('div', { 'data-kx-parts': parts.length }, h('h3', {}, `New parts found (${parts.length})`),
    h('p', { class: 'muted small' }, 'Services and teams the text names that are not on this tree. A new one comes in to review (Review learned knowledge) with its facts proposed on it; rename it, merge it into a node here, change its kind or where it hangs, or leave it out.'),
    h('ul', { class: 'plist' }, parts.map(partRow))) : null;
  const onRows = (pl.onNodes || []).length ? h('div', { 'data-kx-on': '' }, h('h3', {}, 'Facts on nodes here'), h('ul', { class: 'plist' }, pl.onNodes.map((x) =>
    h('li', { 'data-kx-on-node': x.node }, h('b', {}, label(x.node) || x.title), ' ', h('span', { class: 'pill ok' }, `+${many(x.facts, 'fact')}`))))) : null;
  const groups = ['new', 'duplicate', 'invalid', 'same'].map((k) => [k, pl.facts.filter((f) => f.plan === k || (k === 'duplicate' && f.plan === 'new' && kx.include.has(f.ref) && f.existing))]).filter(([, l]) => l.length);
  const factRow = (f) => {
    const can = f.plan === 'duplicate' && f.existing || (kx.include.has(f.ref) && f.existing);
    const inc = can ? h('label', { class: 'muted small' }, h('input', { type: 'checkbox', checked: kx.include.has(f.ref) ? '' : null, 'data-kx-include': f.ref, onchange: (e) => { if (e.target.checked) kx.include.add(f.ref); else kx.include.delete(f.ref); re(e.target); } }), ' bring it in anyway') : null;
    return h('li', { 'data-kx-fact': f.ref, 'data-plan': f.plan }, h('span', { class: `pill ${KX_DOC[f.plan][1]}` }, KX_DOC[f.plan][0]), ' ', h('span', { class: 'key' }, f.ref), ' ', h('span', { class: 'muted' }, label(f.node)), f.plan === 'new' ? h('span', { class: 'muted' }, ' → proposed') : null,
      h('div', {}, f.text), h('div', { class: 'muted small', 'data-kx-source': '' }, `${f.file}${f.heading ? ` › ${f.heading}` : ''}: “${f.quote}”`),
      f.existing && f.plan !== 'new' ? h('div', { class: 'muted small', 'data-kx-existing': f.existing.id }, `Here, F${f.existing.id} (${f.existing.status}): ${f.existing.text}`) : null,
      f.why ? h('div', { class: 'muted small' }, f.why) : null, f.masked ? h('div', { class: 'fix small' }, `Masked: ${f.masked.join(', ')}`) : null, inc);
  };
  const lists = groups.map(([k, l]) => h('details', { open: k === 'same' ? null : '', 'data-kx-group': k }, h('summary', {}, `${cap(KX_DOC[k][0])} (${l.length})`), h('ul', { class: 'plist' }, l.slice(0, 300).map(factRow))));
  const chips = h('div', { class: 'row', 'data-kx-counts': '' }, h('span', { class: 'pill ok', 'data-kx-count': 'files' }, many(c.files, 'document')), h('span', { class: 'pill', 'data-kx-count': 'sections' }, many(c.sections, 'section')),
    ...['new', 'duplicate', 'same', 'invalid'].map((k) => (c[k] ? h('span', { class: `pill ${KX_DOC[k][1]}`, 'data-kx-count': k }, `${c[k]} ${KX_DOC[k][0]}`) : null)),
    c.masked ? h('span', { class: 'pill bad', 'data-kx-count': 'masked' }, `${c.masked} secret${c.masked === 1 ? '' : 's'} masked`) : null,
    c.create ? h('span', { class: 'pill you', 'data-kx-count': 'create' }, `${many(c.create, 'node')} to create`) : null,
    c.parts ? h('span', { class: 'pill you', 'data-kx-count': 'parts' }, `${many(c.parts, 'new part')} to review`) : null);
  const facts = c.new;
  const go = h('button', { class: 'btn pri', 'data-kx-apply': 'facts', disabled: pl.empty ? '' : null }, `Import ${many(facts, 'fact')} and ${many(c.files, 'document')}`);
  go.addEventListener('click', () => act(go, async () => kxDone(await kxSend('/api/knowledge/import', { ...kxBody(), extract: true, mode: 'facts' }))));
  const docsOnly = h('button', { class: ai.extracted && facts ? 'btn' : 'btn pri', 'data-kx-apply': 'documents', disabled: pl.empty ? '' : null }, ai.extracted ? 'Store as documents only' : `Store ${many(c.files, 'file')} as documents only`);
  docsOnly.addEventListener('click', () => act(docsOnly, async () => kxDone(await kxSend('/api/knowledge/import', { ...kxBody(), extract: false, mode: 'documents' }))));
  return h('div', { class: 'card', 'data-kx-plan': '', 'data-kx-kind': 'documents' },
    h('div', { class: 'row', style: 'margin-top:0' }, h('b', { 'data-kx-foreign': '' }, pl.format === 'zip' ? 'Your own documents (not a dop export)' : pl.format === 'txt' ? 'Your own text (not a dop export)' : 'Your own Markdown (not a dop export)'),
      h('span', { class: 'muted' }, `${pl.file}${pl.encrypted ? ', encrypted' : ''} · into ${pl.name}`)),
    pl.empty ? h('div', { class: 'empty', 'data-kx-nothing': '' }, `Nothing to import: ${pl.empty}.`) : null,
    chips, layout, h('div', { class: 'row' }, h('span', {}, folders && pl.layout === 'folders' ? 'Under' : 'On'), root), nodeRows, fileRows, skipped, findSw, aiBox, partRows, onRows, lists,
    h('p', { class: 'muted small' }, 'The files are kept as documents on their nodes, to quote and search. Facts come in as proposed: they wait under To review. Secrets are masked in both.'),
    h('div', { class: 'row' }, ai.extracted && facts ? go : null, docsOnly, h('span', { class: 'muted small' }, 'One batch: Undo takes it all back.')));
}
async function viewKnowledgeTransfer(mode) {
  const q = new URLSearchParams(route().q.replace(/^\?/, ''));
  const node = q.get('node') || '';
  if (kx.at !== `${mode}|${node}`) Object.assign(kx, { at: `${mode}|${node}`, node, scope: node, plan: null, file: null, done: null, map: {}, include: new Set(), keep: false, auto: false, layout: 'folders', root: '', extract: false, find: true, parts: {} });
  const [k, imps] = await Promise.all([api('GET', '/api/knowledge'), api('GET', '/api/knowledge/imports').catch((e) => { if (e.message === 'sign in') throw e; return { imports: [], error: e.message }; })]);
  const nodes = k.nodes || [];
  if (imps && imps.maxBytes > 0) kxMax = imps.maxBytes;
  // export: the whole profile or a branch, JSON or Markdown, with or without the history, optionally encrypted
  const scope = dd({ ariaLabel: 'What to export', value: kx.scope, attrs: { 'data-kx-scope': '' }, minWidth: 260, options: [{ value: '', label: 'The whole knowledge base' }, ...factNodes(nodes).map((x) => ({ value: x.id, label: `${x.label} and below` }))] });
  scope.addEventListener('change', () => { kx.scope = scope.value; });
  const radio = (name, v, label, cur, set, small) => h('label', { class: 'apr-opt' }, h('input', { type: 'radio', name, value: v, checked: cur === v ? '' : null, [`data-kx-${name}`]: v, onchange: () => set(v) }), h('span', {}, h('b', {}, label), small ? h('small', {}, small) : null));
  const p1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'passphrase (12 characters or more)', 'data-kx-pass': '', 'aria-label': 'Passphrase', hidden: kx.enc === 'pass' ? null : '' });
  const p2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'the same again', 'data-kx-pass2': '', 'aria-label': 'Passphrase again', hidden: kx.enc === 'pass' ? null : '' });
  const rc = h('input', { type: 'text', placeholder: 'age1…', spellcheck: 'false', 'data-kx-recipient': '', 'aria-label': 'age recipient', hidden: kx.enc === 'age' ? null : '' });
  const setEnc = (v) => { kx.enc = v; p1.hidden = p2.hidden = v !== 'pass'; rc.hidden = v !== 'age'; };
  const hist = h('input', { type: 'checkbox', 'data-kx-history': '', checked: kx.history ? '' : null, onchange: (e) => { kx.history = e.target.checked; } });
  const exp = h('button', { class: 'btn pri', 'data-kx-go-export': '' }, 'Export');
  exp.addEventListener('click', () => {
    if (kx.enc === 'pass' && p1.value !== p2.value) { toast('The two passphrases differ'); return; }
    act(exp, async () => {
      const r = await api('POST', '/api/knowledge/export', { ...(kx.scope ? { node: kx.scope } : {}), format: kx.format, history: kx.history, ...(kx.enc === 'pass' ? { passphrase: p1.value } : kx.enc === 'age' ? { recipient: rc.value.trim() } : {}) });
      p1.value = p2.value = '';
      saveFile(r.filename, b64bytes(r.file), r.encrypted ? 'application/octet-stream' : r.format === 'md' ? 'application/zip' : 'application/json');
      toast(`Exported ${many(r.counts.facts, 'fact')} and ${r.counts.learned} learned${r.masked.length ? `; ${many(r.masked.length, 'secret')} masked` : ''}: ${r.filename}`);
    }, undefined, { redraw: false });
  });
  const exportCard = h('div', { class: 'card', 'data-kx-export-card': '' }, h('h3', { style: 'margin-top:0' }, 'Export'),
    h('p', { class: 'muted small' }, 'Knowledge only: facts with who wrote and confirmed them, their sources and stamps, learned nodes and links. No settings. Secrets are never in it: what looks like one is masked, and listed.'),
    h('div', { class: 'row' }, h('span', {}, 'What'), scope),
    h('div', { role: 'radiogroup', 'aria-label': 'Format', class: 'apr' }, radio('format', 'json', 'JSON', kx.format, (v) => { kx.format = v; }, 'everything, to bring back as it was'), radio('format', 'md', 'Markdown', kx.format, (v) => { kx.format = v; }, 'a zip, one file a node: read and edit it, then import it')),
    h('div', { class: 'row' }, h('label', {}, hist, ' with the history (and retired facts)')),
    h('div', { role: 'radiogroup', 'aria-label': 'Encryption', class: 'apr' }, radio('enc', 'none', 'Not encrypted', kx.enc, setEnc), radio('enc', 'pass', 'A passphrase', kx.enc, setEnc), radio('enc', 'age', 'An age public key', kx.enc, setEnc)),
    h('div', { class: 'row' }, p1, p2, rc, exp));
  // import: a file, its plan, then one batch
  const fileIn = h('input', { type: 'file', accept: '.json,.zip,.age,.md,.markdown,.txt', 'data-kx-file': '' });
  const ipass = h('input', { type: 'password', autocomplete: 'off', placeholder: 'passphrase of the file', 'data-kx-ipass': '', 'aria-label': 'Passphrase of the file', hidden: kx.file && kx.file.age ? null : '' });
  const ident = h('textarea', { rows: '2', placeholder: 'or the identity: AGE-SECRET-KEY-1…', spellcheck: 'false', 'data-kx-identity': '', 'aria-label': 'age identity', hidden: kx.file && kx.file.age ? null : '' });
  const keep = h('input', { type: 'checkbox', 'data-kx-keep': '', checked: kx.keep ? '' : null, onchange: (e) => { kx.keep = e.target.checked; if (kx.plan) re(e.target); } });
  const re = (el) => act(el, kxReplan);
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files && fileIn.files[0];
    kx.plan = null; kx.done = null; kx.map = {}; kx.include = new Set(); kx.auto = false; kx.extract = false; kx.root = ''; kx.layout = 'folders'; kx.find = true; kx.parts = {};
    if (!f) { kx.file = null; return; }
    // the limit is said beside the picker; a larger file is refused here, before it is sent
    if (f.size > kxMax) { toast(`${f.name} is ${kxMb(f.size)}: an import takes files up to ${kxMb(kxMax)}. Split it, or zip it (Markdown packs small).`); kx.file = null; fileIn.value = ''; return; }
    const u = new Uint8Array(await f.arrayBuffer());
    const age = new TextDecoder().decode(u.subarray(0, 22)) === 'age-encryption.org/v1\n';
    kx.file = { name: f.name, b64: bytesB64(u), age, size: f.size };
    ipass.hidden = ident.hidden = !age;
  });
  const planBtn = h('button', { class: 'btn', 'data-kx-planbtn': '' }, 'Show the plan');
  planBtn.addEventListener('click', () => {
    if (!kx.file) { toast('Pick a file first: a dop export, or your own Markdown, text or a zip of them'); return; }
    if (kx.file.age) { kx.file.pass = ipass.value; kx.file.ident = ident.value; }
    act(planBtn, kxReplan);
  });
  const done = kx.done ? h('div', { class: 'card', 'data-kx-done': kx.done.batch.id }, h('b', {}, `Import ${kx.done.batch.id} stored`), ' ',
    h('span', { class: 'muted' }, `${many(kx.done.batch.counts.facts, 'fact')} (${kx.done.batch.counts.confirmed} confirmed, ${kx.done.batch.counts.facts - kx.done.batch.counts.confirmed} to review)${kx.done.batch.counts.docs ? `, ${many(kx.done.batch.counts.docs, 'document')}` : ''}, ${kx.done.batch.counts.learned} learned, ${many(kx.done.batch.counts.nodes, 'node')} created${kx.done.batch.counts.found ? ` (${many(kx.done.batch.counts.found, 'new part')} to review)` : ''}`),
    kx.done.failed.length ? h('div', { class: 'fix small' }, `Not imported: ${kx.done.failed.slice(0, 5).join('; ')}`) : null,
    h('div', { class: 'row' }, h('a', { class: 'btn', href: '#knowledge/review' }, 'Review them'))) : null;
  const importCard = h('div', { class: 'card', 'data-kx-import-card': '' }, h('h3', { style: 'margin-top:0' }, kx.node ? `Import into ${kx.node}` : 'Import'),
    claudeSlot('import'),
    h('p', { class: 'muted small' }, 'A knowledge export (JSON, a Markdown zip, or either encrypted), or your own notes: a Markdown or text file, or a zip of them (folders become nodes). You see the plan first: what is new, the same, a duplicate of a fact here, or in conflict. Nothing is stored until you import.'),
    h('div', { class: 'row' }, fileIn, ipass, planBtn), h('div', { class: 'muted small', 'data-kx-limit': String(kxMax) }, `Files up to ${kxMb(kxMax)}: a zip, an export or a Markdown or text file.`), ident,
    h('label', { class: 'row muted', title: 'Only for your own export of this same profile: confirmed facts stay confirmed (audited)' }, keep, ' Keep their confirmed status (my own export of this profile)'),
    done, kx.plan ? (kx.plan.kind === 'documents' ? kxDocsView(kx.plan, nodes) : kxPlanView(kx.plan, nodes)) : null);
  const list = (imps.imports || []).slice(0, 20);
  const impRow = (b) => {
    const undo = h('button', { class: 'btn small', 'data-kx-undo': b.id }, 'Undo');
    undo.addEventListener('click', () => { if (!confirm(`Undo import ${b.id}? Its ${b.counts.facts} facts are retired${b.counts.docs ? `, its ${many(b.counts.docs, 'document')} removed` : ''}, its learned nodes and links rejected, and the facts it replaced come back.`)) return; act(undo, () => api('POST', `/api/knowledge/imports/${b.id}/undo`, {}), `Import ${b.id} undone`); });
    return h('li', { 'data-kx-batch': b.id }, h('span', { class: 'key' }, b.id), ` · ${ago(b.at)} · ${b.by} · from ${b.from} · ${many(b.counts.facts, 'fact')}${b.counts.docs ? `, ${many(b.counts.docs, 'document')}` : ''}${b.counts.nodes ? `, ${many(b.counts.nodes, 'node')}` : ''}${b.keepStatus ? ' · statuses kept' : ''} `,
      b.undone ? h('span', { class: 'muted' }, `undone by ${b.undone.by} ${ago(b.undone.at)}${b.undone.left.length ? ` (left: ${b.undone.left.join(', ')})` : ''}`) : undo);
  };
  const cards = mode === 'import' ? [importCard, exportCard] : [exportCard, importCard];
  shell([knowledgeTabs('', knowledgeCount), crumbTrail(['Knowledge', '#knowledge'], 'Export / Import'),
    h('h2', { 'data-blk': 'knowledge-transfer', 'data-tone': 'indigo' }, 'Export and import'), h('div', { class: 'kxgrid' }, cards),
    list.length ? [h('h2', { 'data-blk': 'knowledge-imports', 'data-tone': 'teal' }, `Recent imports (${list.length})`), h('ul', { class: 'plist', 'data-kx-imports': '' }, list.map(impRow))] : null]);
}
/** #knowledge/learned: what the learn step added lately, newest first, each with its source; the learn step's state. */
async function viewKnowledgeLearned() {
  const [d, learned] = await Promise.all([api('GET', '/api/knowledge/map').catch(() => null), api('GET', '/api/knowledge/learned')]);
  learned.recent.sort((a, b) => (b.at || 0) - (a.at || 0));
  shell([knowledgeTabs('map', d ? d.waiting : 0), learnedSide(learned)]);
}
/**
 * The Tree tab (also the Overview while there is no tree yet: it offers the templates): knowledge-tree.js draws it.
 * #knowledge/tree/<node id> selects that node (its page in the drawer beside the tree); ?add=1 puts the cursor in "Add a fact" there.
 */
const viewKnowledgeTree = (tab) => window.dopKTree.view(tab);
const KMAP_HEAT = [['', 'Level'], ['use7', 'Use, 7 days'], ['use30', 'Use, 30 days'], ['age', 'Docs age']];
const KMAP_START = { yaw: 0.6, pitch: 0.5, zoom: 1 };
/** The ring of a node the learn step added in the last day: a green halo, so new knowledge is seen at a glance. */
function kmapFresh(ctx, x, y, r, a, C) {
  ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = C.ok; ctx.lineWidth = 2.2; ctx.setLineDash([3, 2.5]);
  ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = a * 0.18; ctx.fillStyle = C.ok; ctx.beginPath(); ctx.arc(x, y, r + 8, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
/** Where every node goes: a single company in the centre, then rings of departments, teams and services; repositories, environments and cloud accounts as satellites just outside their service. */
function kmapLayout(nodes, withSat) {
  const byId = new Map(nodes.map((n) => [n.id, { ...n, kids: [], w: 0 }]));
  for (const n of byId.values()) if (n.parent && byId.has(n.parent)) byId.get(n.parent).kids.push(n);
  const isSat = (n) => KMAP_SAT.includes(n.kind);
  const order = (xs) => xs.filter((k) => !isSat(k)).sort((a, b) => kleaf(a) - kleaf(b) || a.title.localeCompare(b.title));
  const weight = (n) => (n.w ||= kleaf(n) ? 1 : Math.max(1, order(n.kids).reduce((s, k) => s + weight(k), 0)));
  const roots = order([...byId.values()].filter((n) => !n.parent || !byId.has(n.parent)));
  const centre = roots.length === 1 && roots[0].kind === 'company' ? roots[0] : null;
  const top = centre ? order(centre.kids) : roots;
  const leaves = top.reduce((s, k) => s + weight(k), 0) || 1;
  const outer = Math.max(260, (leaves * 52) / (2 * Math.PI));
  const RING = { company: centre ? 0 : 0.2, department: 0.42, team: 0.7, service: 1 };
  const polar = (r, a) => [Math.cos(a) * r, Math.sin(a) * r];
  const place = (n, a0, a1) => {
    n.a = (a0 + a1) / 2; n.r = (RING[n.kind] ?? 1) * outer; [n.x, n.y] = polar(n.r, n.a);
    let a = a0;
    for (const k of order(n.kids)) { const span = ((a1 - a0) * weight(k)) / weight(n); place(k, a, a + span); a += span; }
    const sats = withSat ? n.kids.filter(isSat) : [];
    sats.forEach((k, i) => { k.r = n.r + 42; k.a = n.a + ((i - (sats.length - 1) / 2) * 16) / k.r; [k.x, k.y] = polar(k.r, k.a); });
  };
  if (centre) { centre.a = 0; centre.r = 0; centre.x = 0; centre.y = 0; }
  let a = -Math.PI / 2;
  for (const n of top) { const span = (2 * Math.PI * weight(n)) / leaves; place(n, a, a + span); a += span; }
  const placed = [...byId.values()].filter((n) => n.x !== undefined);
  return { nodes: placed, byId, outer: outer + (withSat ? 60 : 20), centre };
}
const kmapSize = (n) => (n.kind === 'company' ? 13 : n.kind === 'department' ? 10 : n.kind === 'team' ? 8 : kleaf(n) ? Math.min(17, 5 + 2.2 * Math.sqrt(n.total.confirmed + n.total.chunks)) : 3.5);
const kmapEmpty = (n) => !(n.total.confirmed + n.total.chunks + n.total.proposed);
/** How the docs of a service are: [heat bucket, words]. */
function kmapDocs(n, now) {
  const d = n.docs;
  if (!d || !d.repos) return ['none', 'no repository listed'];
  if (d.failed) return ['bad', `${many(d.failed, 'repository', 'repositories')} failed to import`];
  if (d.oldest === null) return ['bad', d.synced ? `${d.synced} of ${d.repos} repositories imported` : 'never imported'];
  const days = (now - d.oldest) / DAY_MS;
  return [days < 1 ? 'fresh' : days < 7 ? 'days' : days < 30 ? 'stale' : 'bad', `imported ${ago(d.oldest)}`];
}
const KMAP_AGE = { fresh: ['ok', 'less than a day'], days: ['teal', 'within a week'], stale: ['al', 'over a week'], bad: ['bad', 'over a month, failed or never'], none: ['wt', 'no repository'] };
/** Mixes two #rrggbb colours (t from 0 to 1). */
function kmapMix(a, b, t) {
  const p = (c) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c.trim()); return m ? m.slice(1).map((x) => parseInt(x, 16)) : [136, 136, 136]; };
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
}
/** A colour of the theme (#rgb, #rrggbb or rgb()) as [r, g, b]; anything else is grey. */
function kmapRgb(c) {
  const s = String(c).trim();
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) return [...m[1]].map((x) => parseInt(x + x, 16));
  m = /^#([0-9a-f]{6})/i.exec(s);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s);
  return m ? m.slice(1, 4).map(Number) : [136, 136, 136];
}
const kmapRgba = (c, a) => `rgba(${kmapRgb(c).join(',')},${a})`;
/** The relative luminance of a colour (WCAG). */
const kmapLum = (c) => { const v = kmapRgb(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
/**
 * The Orbit look of the Knowledge sphere (owner 2026-12-27, "A · Orbit"), from the theme: a soft radial background
 * from a lighter middle to the page colour, a halo and a rim round the sphere. A light theme draws its glows as
 * translucent colour over the page (source-over); a dark one adds light (lighter). Labels sit on a halo of `shade`.
 */
function orbitLook(C) {
  const dark = kmapLum(C.bg) < 0.2;
  const mid = dark ? C.panel : kmapMix(C.panel, '#ffffff', 0.3);
  return { dark, mid, edge: C.bg, halo: dark ? kmapRgba(C.pri, 0.1) : kmapRgba(mid, 0.55), rim: kmapRgba(C.pri, dark ? 0.3 : 0.35), shade: kmapRgba(mid, 0.88),
    glow: dark ? 'lighter' : 'source-over', sans: C.sans && C.sans !== '#888' ? C.sans : 'system-ui,sans-serif', labelAlpha: 0.8 };
}
/**
 * What the Knowledge stats row needs besides the tree (Overview and Tree both draw it, owner 2026-12-30): what was
 * learned, the last 14 days of it, the recurring themes, the gaps of tasks, and the To review count. Each part that
 * fails is left out (its tile is not drawn).
 */
async function knowledgeStatsData() {
  const [learned, l14, imp, gaps] = await Promise.all([api('GET', '/api/knowledge/learned').catch(() => null), api('GET', '/api/knowledge/learned?days=14').catch(() => null),
    api('GET', `/api/improve?days=${localStorage.getItem('dop-days') || '30'}`).catch(() => null), api('GET', '/api/knowledge/gaps').catch(() => null), loadKnowledgeCount()]);
  return { learned, l14, imp, gaps, per: l14 ? l14.perDay || perDayOf(l14.recent || [], 14) : null };
}
/** The Knowledge stats row of `d` (a tree: nodes with their totals) with the data of knowledgeStatsData: the same row on Overview and Tree. */
const knowledgeStats = (d, s) => knowledgeTiles({ ...d, waiting: knowledgeCount }, s.per, s.l14, s.learned, s.imp, s.gaps);
async function viewKnowledgeMap() {
  const [d, s] = await Promise.all([api('GET', '/api/knowledge/map'), knowledgeStatsData()]);
  const { learned, gaps } = s;
  // an answer without the map (an older core, an empty profile): drawn as a profile with no tree yet, never a crash
  if (!d || !Array.isArray(d.nodes)) return viewKnowledgeTree('map');
  if (!Array.isArray(d.edges)) d.edges = [];
  d.waiting = knowledgeCount; // the desk's number, not the server's narrower one
  d.gaps = gaps && Array.isArray(gaps.nodes) ? gaps.nodes : []; // the open questions of tasks: a red pulse on the sphere
  // the map on the page stays (its canvas, pan, zoom, the open card); only a change of its data is drawn into it
  const sig = JSON.stringify(d.nodes) + JSON.stringify(d.edges);
  const changed = sig !== kmap.last;
  kmap.last = sig;
  const back = kmap.view && kmap.view.box.isConnected ? handsOn.spot(kmap.view.box) : () => undefined;
  // no tree yet: the Overview offers the templates that start one
  if (!d.nodes.length) return viewKnowledgeTree('map');
  // the stats row first under the tabs (as on Fleet → Overview), then the map
  shell([knowledgeTabs('map', d.waiting), knowledgeStats(d, s), // the map's legend words are in its info box
    learned ? h('a', { class: 'klearn-link', href: '#knowledge/learned', 'data-learned-link': String(learned.recent.length) }, h('span', { class: 'klearn' }, 'learned'), ` Recently learned · ${learned.recent.length} →`) : null,
    blk('map', 'slate', `Map (${many(d.nodes.filter((n) => n.kind === 'service').length, 'service')})`, knowledgeMap(d, changed))]); // a fact is added from + Add (A fact) or a node's + Fact on Tree (owner 2026-12-22)
  back(); // held or gave way: the map goes back on the page that stays
}
/** Knowledge in three flip tiles: the services and their facts, what was learned lately, what waits for a person. */
function knowledgeTiles(d, per, l14, learned, imp, gaps) {
  const svc = d.nodes.filter((n) => n.kind === 'service');
  const facts = (n) => (n.total ? n.total.confirmed : 0);
  const all = svc.reduce((a, n) => a + facts(n), 0);
  const hollow = svc.filter((n) => !facts(n)).length;
  const services = kpi({ 'data-kpi': 'k-services' }, 'Services', [String(svc.length), h('small', {}, `${num(all)} facts`)],
    [kdot(hollow ? 'you' : 'ok'), h('span', {}, hollow ? `${hollow} know nothing yet` : 'every one has facts')], null,
    { href: '#knowledge/tree', openText: 'Open the tree', 'aria-label': `${many(svc.length, 'service')}, ${num(all)} facts. Open the tree` },
    fbBack('Facts per service', null, fbList(svc.slice().sort((a, b) => facts(b) - facts(a)).map((n) => [n.title || n.name, many(facts(n), 'fact'), `#knowledge/tree/${encodeURIComponent(n.id)}`]), { key: 'k-services', empty: 'No service yet.' }),
      hollow ? h('p', { class: 'fb-none', style: 'margin:0' }, `${hollow} without a fact: ${svc.filter((n) => !facts(n)).slice(0, 3).map((n) => n.name).join(', ')}${hollow > 3 ? ', …' : ''}`) : null));
  const tot = per ? per.reduce((a, b) => a + b, 0) : 0;
  const learnedTile = per ? kpi({ 'data-kpi': 'k-learned' }, 'Learned', [String(tot), h('small', {}, `in ${per.length} days`)],
    [kdot(per[per.length - 1] ? 'ok' : ''), h('span', {}, per[per.length - 1] ? `${per[per.length - 1]} today` : 'nothing today')],
    spk(per, { key: 'k-learned-front', label: `Learned per day, last ${per.length} days: ${tot} in all`, color: 'var(--ok)', tip: (i) => [h('b', {}, i === per.length - 1 ? 'Today' : dayName(Date.now() - (per.length - 1 - i) * 86_400_000)), ` ${per[i]} learned`] }),
    { href: '#knowledge/learned', openText: 'Recently learned', 'aria-label': `${tot} learned in ${per.length} days. Open Recently learned` },
    fbBack('Learned and kept', fbChart({ key: 'k-learned', label: 'Learned', series: per, unit: 'learned', color: 'var(--ok)' }),
      fbList(((learned && learned.recent) || []).map((x) => [x.kind === 'fact' ? x.text : x.ref, shortAgo(x.at)]), { key: 'k-learned', empty: 'Nothing learned lately.' }))) : null;
  const waiting = d.waiting || 0;
  const review = kpi({ 'data-kpi': 'k-review', title: TO_REVIEW_MEANS }, 'To review', String(waiting), [kdot(waiting ? 'you' : 'ok'), h('span', {}, waiting ? 'facts and learned items to confirm or drop' : 'nothing waits')], null,
    { href: '#knowledge/review/details', openText: 'Review them', 'aria-label': `${waiting} to review. Open the review desk` },
    fbBack('Waiting for a person', null, fbList(((learned && learned.review) || []).map((x) => [x.kind === 'fact' ? x.text : x.title || x.ref, x.confidence !== null && x.confidence !== undefined ? `${Math.round(x.confidence * 100)}%` : '', '#knowledge/review']), { key: 'k-review', empty: d.waiting ? `${many(d.waiting, 'quick question')} under To review.` : 'Nothing waits.' })));
  // what keeps coming back (the Patterns tab), when core answered
  const cloud = imp && imp.cloud ? imp.cloud.slice().sort((a, b) => b.count - a.count) : null;
  const themes = cloud ? kpi({ 'data-kpi': 'k-themes' }, 'Recurring themes', String(cloud.length),
    [kdot(cloud.length ? 'run' : 'ok'), h('span', {}, cloud.length ? `most often: ${cloud[0].label}` : 'nothing comes back yet')], null,
    { href: FD_HOME, openText: 'Open Findings', 'aria-label': `${many(cloud.length, 'recurring theme')}. Open Inbox → Findings` },
    fbBack('Most often', null, fbList(cloud.map((t) => [t.label, String(t.count), patternsHref({ tag: t.key })]), { key: 'k-themes', max: 5, empty: 'No themes yet.' }))) : null;
  // what tasks had to ask people (SPEC §5.6.13): the open questions per node, the biggest first
  const gapsTile = gaps ? kpi({ 'data-kpi': 'k-gaps' }, 'Gaps', [String(gaps.open), h('small', {}, `of ${gaps.total} asked`)],
    [kdot(gaps.open ? 'you' : 'ok'), h('span', {}, gaps.open ? `${many(gaps.nodes.filter((g) => g.open).length, 'place')} where tasks wait for people` : gaps.total ? 'every question answered' : 'no task had to ask')], null,
    { href: '#inbox/needs', openText: 'Answer in Needs you', 'aria-label': `${gaps.open} open questions of tasks. Open Needs you` },
    fbBack('Asked by tasks', null, fbList(gaps.nodes.map((g) => [g.where, `${g.open} open · ${g.asked} asked`, /^task:/.test(g.node) ? `#task/${encodeURIComponent(g.node.slice(5))}` : `#knowledge/tree/${encodeURIComponent(g.node)}`]), { key: 'k-gaps', max: 6, empty: 'No task had to ask a person.' }))) : null;
  const tiles = [services, learnedTile, review, themes, gapsTile];
  // one low row of one size on Overview and Tree (owner 2026-12-31): label, number, one line (clamped); the number is the
  // link to its view, the rest of the tile turns for the details (the chart and the lists are on the back)
  for (const t of tiles.filter(Boolean)) {
    const a = t.querySelector('[data-flip-open]');
    const kv = t.querySelector('.face.front .kv');
    if (a && kv) kv.replaceWith(h('a', { class: 'kv', href: a.getAttribute('href'), 'data-kstat-open': t.dataset.kpi, 'aria-label': a.getAttribute('aria-label') }, ...kv.childNodes));
  }
  return statsRow('knowledge', 'Knowledge in numbers', tiles, { class: 'ctl stats-row kstats', 'data-knowledge-tiles': '' });
}
/**
 * The map's box: made once and kept on the page while it redraws (the same canvas and its drawing loop, pan, zoom, the
 * open card and the search); new data is drawn into it. Made anew for another shape or with satellites switched.
 */
function knowledgeMap(d, changed) {
  // repositories and environments live in the service's card, not on the map (owner 2026-12-26: the checkbox is gone)
  const withSat = false;
  const v = kmap.view;
  if (v && v.box.isConnected && v.shape === kmap.shape && v.sat === withSat) { if (changed) v.setData(d); return v.box; }
  // the sphere: the same tree in latitude bands, the company at the north pole; each team's services sit below it,
  // in the same longitudes (the rings' angles), so a team and its services stay one cluster
  const sphere = kmap.shape !== 'rings';
  const LAT = { company: 1.2, department: 0.78, team: 0.38, service: -0.1 };
  const vec = (lat, lon) => [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
  let L, byId, nodes, edges, near, services, pulses, rings, gapIds;
  /** The layout of `dd` on the map: where every node goes, its links, what lights with it. */
  const layout = (dd) => {
    d = dd;
    L = kmapLayout(d.nodes, withSat);
    byId = L.byId;
    nodes = L.nodes;
    edges = d.edges.filter((e) => byId.get(e.from)?.x !== undefined && byId.get(e.to)?.x !== undefined);
    near = new Map(nodes.map((n) => [n.id, new Set([n.id])]));
    for (const e of edges) { near.get(e.from)?.add(e.to); near.get(e.to)?.add(e.from); }
    services = nodes.filter(kleaf);
    [...services].sort((a, b) => a.a - b.a).forEach((n, i) => { n.lat = LAT.service - (services.length > 36 && i % 2 ? 0.24 : 0); });
    for (const n of nodes) if (!KMAP_SAT.includes(n.kind)) { n.lat ??= n === L.centre ? Math.PI / 2 : LAT[n.kind] ?? LAT.service; n.v = vec(n.lat, n.a); }
    for (const n of nodes) if (KMAP_SAT.includes(n.kind)) { n.lat = (byId.get(n.parent).lat ?? LAT.service) - 0.3; n.v = vec(n.lat, n.a); }
    for (const n of nodes) n.lvl = { company: 0, department: 1, team: 2 }[n.kind] ?? 3;
    // a pulse on every edge of the tree, the company's first (the first ones are drawn when there are too many)
    pulses = edges.filter((e) => e.kind === 'parent').map((e, i) => ({ a: byId.get(e.from), b: byId.get(e.to), t: (i * 0.137) % 1 })).sort((x, y) => x.a.lvl - y.a.lvl);
    rings = [...new Set(nodes.filter((n) => n !== L.centre && n.lat !== undefined && n.lat < 1.5).map((n) => Math.round(n.lat * 1000) / 1000))];
    gapIds = new Set((d.gaps || []).filter((g) => g.open).map((g) => g.node));
  };
  layout(d);
  if (kmap.yaw === undefined) {
    let kept = null;
    try { kept = JSON.parse(sessionStorage.getItem('dop-kmap-view') || 'null'); } catch { kept = null; }
    // the turn and zoom always; the selected node only when coming back from an entity page (not on a fresh load)
    if (kept && !/^#knowledge\/node\//.test(prevHash)) delete kept.sel;
    Object.assign(kmap, KMAP_START, kept && typeof kept.yaw === 'number' ? kept : {});
  }
  const maxUse = (k) => Math.max(0, ...services.map((n) => n.used[k]));
  let still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let C = mapColours(), theme = lookKey(), look = orbitLook(C);
  const colourOf = (n) => {
    if (!kmap.heat || n.kind !== 'service') return C[KMAP_LEVEL[n.kind]] || C.ot;
    if (kmap.heat === 'age') return C[KMAP_AGE[kmapDocs(n, d.at)[0]][0]];
    const k = kmap.heat === 'use7' ? 'calls7' : 'calls30', top = maxUse(k);
    return n.used[k] && top ? kmapMix(C.line, C.am, 0.3 + 0.7 * (n.used[k] / top)) : C.wt;
  };
  const hollow = (n) => (kmap.heat && n.kind === 'service' ? (kmap.heat === 'age' ? kmapDocs(n, d.at)[0] === 'none' : !n.used[kmap.heat === 'use7' ? 'calls7' : 'calls30']) : kmapEmpty(n));

  // the parts of the page: search, heat, satellites; the stage; the card; the list for the keyboard
  const cvLabel = () => `Map of the knowledge tree: ${many(nodes.length, 'node')}. ${sphere ? 'Drag to turn the sphere' : 'Drag to move it'}, the wheel or + and − to zoom; the list under the map selects a node with the keyboard.`;
  const cv = h('canvas', { tabindex: '0', role: 'img', 'aria-label': cvLabel() });
  const tip = h('div', { class: 'fmap-tip', hidden: true });
  const card = h('aside', { class: 'fmap-i', 'aria-live': 'polite', 'data-kmap-card': '' });
  // a click on a node (or Enter) opens a small card at the node: name, kind, facts, Open →; a double click goes there
  const pop = h('div', { class: 'kpop', hidden: true, role: 'dialog', 'aria-label': 'Node', 'data-kmap-pop': '' });
  const nameOpts = () => nodes.filter((n) => !KMAP_SAT.includes(n.kind)).map((n) => h('option', { value: n.title }));
  const names = h('datalist', { id: 'kmap-names' }, nameOpts());
  const find = h('input', { type: 'search', list: 'kmap-names', placeholder: 'Find a team or service', 'aria-label': 'Find a node on the map', 'data-kmap-search': '' });
  const match = (q) => { q = q.trim().toLowerCase(); if (!q) return null; const xs = nodes.filter((n) => !KMAP_SAT.includes(n.kind)); return xs.find((n) => n.title.toLowerCase() === q || n.name.toLowerCase() === q) || xs.find((n) => n.title.toLowerCase().startsWith(q) || n.name.toLowerCase().startsWith(q)) || xs.find((n) => `${n.title} ${n.name}`.toLowerCase().includes(q)) || null; };
  find.addEventListener('input', () => { const n = match(find.value); kmap.hot = n ? n.id : null; if (n) centreOn(n); find.setAttribute('aria-invalid', String(!!find.value.trim() && !n)); wake(); });
  find.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const n = match(find.value); if (n) { select(n.id, true); showPop(n); } } if (e.key === 'Escape') { find.value = ''; kmap.hot = null; wake(); } });
  const heat = h('div', { class: 'seg kmap-heat', role: 'group', 'aria-label': 'Colour by' }, KMAP_HEAT.map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(kmap.heat === k), 'data-kmap-heat': k || 'level', onclick: (e) => {
    kmap.heat = k; localStorage.setItem('dop-kmap-heat', k);
    for (const b of heat.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
    legend.replaceChildren(...legendKids()); wake();
  } }, label)));
  const again = () => { kmap.reFull = !!document.querySelector('.kmap.isfull'); kmap.last = ''; refresh(); };
  const shape = h('div', { class: 'seg kmap-shape', role: 'group', 'aria-label': 'Shape' }, [['sphere', 'Sphere'], ['rings', 'Rings']].map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String((kmap.shape || 'sphere') === k), 'data-kmap-shape': k, onclick: () => {
    if ((kmap.shape || 'sphere') === k) return;
    kmap.shape = k; localStorage.setItem('dop-kmap-shape', k); again();
  } }, label)));
  const bar = h('div', { class: 'kmap-bar' }, find, names, shape, heat);
  const dot = (c, ring) => h('i', { style: ring ? `border:2px solid ${c}` : `background:${c}` });
  const legendKids = () => kmap.heat === 'age' ? Object.values(KMAP_AGE).map(([c, t]) => h('span', {}, dot(C[c]), t))
    : kmap.heat ? [h('span', {}, dot(C.wt), 'not used'), h('span', {}, dot(kmapMix(C.line, C.am, 0.35)), 'a little'), h('span', {}, dot(C.am), `most (${maxUse(kmap.heat === 'use7' ? 'calls7' : 'calls30')} calls)`)]
    : [['company', 'ink1'], ['department', 'teal'], ['team', 'al'], ['service', 'run']].filter(([k]) => nodes.some((n) => n.kind === k)).map(([k, c]) => h('span', {}, dot(C[c]), k)).concat(
      h('span', {}, dot(C.wt, true), 'nothing known yet'), edges.some((e) => e.kind === 'depends') ? h('span', {}, h('b', { style: `color:${C.do}` }, '→'), ' depends on') : [],
      edges.some((e) => e.kind === 'learned') ? h('span', { 'data-kmap-legend-learned': '' }, h('b', { style: `color:${C.ok}` }, '⇢'), ' learned link') : [],
      nodes.some((n) => n.learned && n.learned.fresh) ? h('span', { 'data-kmap-legend-fresh': '' }, dot(C.ok, true), 'learned in the last day') : [],
      sphere && nodes.some((n) => n.total.proposed) ? h('span', { 'data-kmap-legend-review': '' }, dot(C.you, true), 'to review') : [],
      sphere && nodes.some((n) => gapIds.has(n.id)) ? h('span', { 'data-kmap-legend-gap': '' }, dot(C.bad, true), 'open question') : []);
  const legend = h('div', { class: 'fmap-lg', 'data-kmap-legend': '' }, legendKids());
  const zoomAt = (f, px, py) => { if (sphere) { kmap.zoom = Math.max(0.6, Math.min(3, kmap.zoom * f)); kmap.touched = performance.now(); wake(); return; } const ns = Math.max(fitS() * 0.5, Math.min(fitS() * 8, kmap.s * f)); const k = ns / kmap.s; kmap.x = px - (px - kmap.x) * k; kmap.y = py - (py - kmap.y) * k; kmap.s = ns; wake(); };
  const stage = h('div', { class: 'fmap-s' }, cv, tip, pop, legend, mapZoomBar([['+', 'Closer', () => zoomAt(1.3, 0, 0)], ['−', 'Farther', () => zoomAt(1 / 1.3, 0, 0)], ['⟲', 'Back to the start', () => { kmap.s = fitS(); kmap.x = 0; kmap.y = 0; Object.assign(kmap, KMAP_START); target = null; select(null); wake(); }]]));
  const buttons = new Map();
  const nb = (n) => { const b = h('button', { type: 'button', 'aria-pressed': 'false', 'data-kmap-node': n.id, ...(n.learned && n.learned.fresh ? { 'data-kmap-fresh': '' } : {}), onclick: () => { if (kmap.sel === n.id) { select(null); return; } select(n.id, true); showPop(byId.get(n.id)); } }, n.title, n.learned && n.learned.fresh ? h('span', { class: 'klearn', style: 'margin-left:5px', title: 'learned in the last day' }, 'new') : null, n.total.proposed ? h('span', { class: 'kq', title: `${n.total.proposed} to review` }, String(n.total.proposed)) : null); buttons.set(n.id, b); return b; };
  // the list: each org unit with its services, in the order of the tree
  const listKids = () => {
    const groups = [];
    buttons.clear();
    const walk = (n) => { if (KMAP_SAT.includes(n.kind) || kleaf(n)) return; const svc = n.kids.filter(kleaf).sort((a, b) => a.title.localeCompare(b.title)); groups.push(h('div', { 'data-kmap-group': n.id }, nb(n), svc.map(nb))); n.kids.filter((k) => !kleaf(k)).sort((a, b) => a.title.localeCompare(b.title)).forEach(walk); };
    const roots = [...byId.values()].filter((n) => !n.parent || !byId.has(n.parent));
    roots.filter((n) => !kleaf(n)).forEach(walk);
    const loose = roots.filter(kleaf);
    if (loose.length) groups.push(h('div', { 'data-kmap-group': '' }, h('b', {}, 'No team'), loose.map(nb)));
    return groups;
  };
  const list = h('div', { class: 'fmap-l', 'data-kmap-list': '', role: 'group', 'aria-label': 'Nodes of the map' }, listKids());

  // the card of a node
  const pick = (id, label) => h('button', { type: 'button', class: 'linkish', 'data-kmap-go': id, onclick: () => select(id, true) }, label);
  const ancestors = (n) => { const out = []; let p = n.parent && byId.get(n.parent); while (p && !out.includes(p)) { out.unshift(p); p = p.parent && byId.get(p.parent); } return out; };
  function cardOf(n) {
    if (!n) {
      card.classList.remove('open');
      return card.replaceChildren(h('h3', {}, 'Knowledge map'), h('p', { class: 'muted' }, `${many(nodes.length, 'node')}, ${many(services.length, 'service')}. Click a node, or pick one in the list under the map, to read what is known there.`),
        h('p', { class: 'muted', 'data-kmap-about': '' }, `The same tree as a picture: the company ${kmap.shape === 'rings' ? 'in the centre, then rings of' : 'at the top of the sphere, then bands of'} departments, teams and services. A service is bigger the more facts and doc chunks it has; a hollow node knows nothing yet; an orange dot counts the facts that wait for review. ${kmap.shape === 'rings' ? 'Grey lines are the tree' : 'Lines are the tree, small dots running down them are knowledge flowing from the company to every service; a pulsing ring marks facts to review (amber), open questions of tasks (red) or something learned in the last day (green)'}, arrows are the services' dependencies.`),
        h('p', { class: 'muted' }, kmap.heat === 'age' ? 'Colour: how long ago the docs of each service were imported.' : kmap.heat ? `Colour: how many model calls of tasks used each service's knowledge in the last ${kmap.heat === 'use7' ? 7 : 30} days.` : 'Colour: the level in the tree. "Colour by" shows instead how much tasks used each service, or how old its docs are.'));
    }
    const svc = n.kind === 'service';
    const close = h('button', { type: 'button', class: 'kmap-x', 'aria-label': 'Close the card', 'data-kmap-close': '', onclick: () => select(null) }, '×');
    const docs = svc ? kmapDocs(n, d.at) : null;
    const sats = n.kids.filter((k) => KMAP_SAT.includes(k.kind));
    // a service's owners are those of its team
    const team = !n.owners && n.parent ? byId.get(n.parent) : null;
    const owners = n.owners || (team && team.owners) || [];
    const preview = svc && n.tasks.length ? jobCtxHref(n.tasks[0].task) : null;
    // + Fact: a quick add for this node, right in the card
    const addBox = h('div', { 'data-kmap-add': n.id, hidden: true, style: 'margin-top:10px' });
    const addBtn = h('button', { type: 'button', class: 'btn', 'data-kmap-add-fact': n.id, 'aria-expanded': 'false', onclick: () => {
      const open = addBox.hidden;
      addBox.hidden = !open;
      addBtn.setAttribute('aria-expanded', String(open));
      if (open) addBox.replaceChildren(factForm([{ id: n.id, label: `${KIND_LABEL[n.kind] || n.kind} ${n.kind === 'service' ? n.name : n.title}` }, ...factNodes(nodes.filter((x) => x.id !== n.id))], n.id, { focus: true, placeholder: `A fact about ${n.title}` }));
      else addBox.replaceChildren();
    } }, '+ Fact');
    card.classList.add('open');
    card.replaceChildren(...[
      h('div', { class: 'fh' }, h('span', { class: 'kdot', style: `--c:${C[KMAP_LEVEL[n.kind]] || C.ot}` }), h('div', {}, h('h3', {}, n.title), h('div', { class: 'muted' }, `${KIND_LABEL[n.kind] || n.kind}${n.title !== n.name ? ` · ${n.name}` : ''}`)), n.total.proposed ? h('a', { class: 'pill you', href: '#knowledge/review', 'data-kmap-review': '' }, `${n.total.proposed} to review`) : null, close),
      svc && n.description ? h('p', { class: 'muted', style: 'margin:8px 0 0' }, n.description) : null,
      h('dl', {},
        ancestors(n).length ? [h('dt', {}, 'Under'), h('dd', {}, ancestors(n).map((a, i) => [i ? ' → ' : '', pick(a.id, a.title)]))] : null,
        owners.length ? [h('dt', {}, 'Owners'), h('dd', {}, owners.join(', '), n.owners ? '' : h('span', { class: 'muted' }, ` (of ${team.title})`))] : null,
        n.learned ? [h('dt', {}, 'Learned'), h('dd', { 'data-kmap-learned': n.learned.id }, h('span', { class: 'klearn' }, 'learned'), ' ', ago(n.learned.at), ' from ', n.learned.sources.map((x, i) => [i ? ', ' : '', h('a', { href: x.link }, x.kind === 'task' ? x.ref : x.title)]), h('span', { class: 'muted' }, ` · confidence ${Math.round(n.learned.confidence * 100)}%`))] : null,
        [h('dt', {}, 'Facts'), h('dd', { 'data-kmap-facts': `${n.total.confirmed}/${n.total.proposed}` }, n.kind === 'service' || n.total.confirmed === n.own.confirmed ? String(n.total.confirmed) : `${n.own.confirmed} here, ${n.total.confirmed} with all below`)],
        n.total.chunks ? [h('dt', {}, 'Doc chunks'), h('dd', {}, String(n.total.chunks))] : null,
        svc ? [h('dt', {}, 'Docs'), h('dd', { 'data-kmap-docs': docs[0] }, docs[1])] : null,
        n.kind === 'repo' ? [h('dt', {}, 'Docs'), h('dd', {}, n.docs ? `${n.docs.ok ? 'imported' : 'failed'} ${ago(n.docs.at)}, ${many(n.docs.files, 'file')}` : 'not imported yet')] : null,
        svc ? [h('dt', {}, 'Used'), h('dd', { 'data-kmap-used': `${n.used.calls7}/${n.used.calls30}` }, n.used.calls30 ? `${many(n.used.calls7, 'call')} in 7 days, ${n.used.calls30} in 30 (${many(n.used.tasks30, 'task')})` : 'by no task in 30 days')] : null,
        svc && n.dependsOn.length ? [h('dt', {}, 'Depends on'), h('dd', {}, n.dependsOn.map((x, i) => [i ? ', ' : '', x.known ? pick(`service:${x.name}`, x.name) : h('span', { class: 'muted', title: 'not a service of this profile' }, `${x.name}?`)]))] : null,
        svc && n.neededBy.length ? [h('dt', {}, 'Needed by'), h('dd', {}, n.neededBy.map((x, i) => [i ? ', ' : '', pick(`service:${x}`, x)]))] : null,
        d.edges.some((e) => e.kind === 'learned' && (e.from === n.id || e.to === n.id)) ? [h('dt', {}, 'Learned links'), h('dd', { 'data-kmap-links': '' }, d.edges.filter((e) => e.kind === 'learned' && (e.from === n.id || e.to === n.id)).map((e, i) => [i ? '; ' : '', e.from === n.id ? [e.rel, ' ', pick(e.to, byId.get(e.to)?.title || e.to)] : [pick(e.from, byId.get(e.from)?.title || e.from), ' ', e.rel, ' this']]))] : null,
        sats.length ? [h('dt', {}, 'Holds'), h('dd', {}, sats.map((k, i) => [i ? ', ' : '', byId.get(k.id).x !== undefined ? pick(k.id, k.name) : k.name]))] : null),
      n.top.length ? [h('p', { class: 'kmap-h' }, n.kind === 'service' ? 'Best facts' : 'Best facts here'), h('ul', { class: 'kmap-facts', 'data-kmap-top': '' }, n.top.map((f) => h('li', {}, h('span', { class: 'key' }, `F${f.id}`), ' ', f.text.length > 160 ? `${f.text.slice(0, 160)}…` : f.text, f.always ? h('span', { class: 'muted' }, ' · always given') : null)))] : h('p', { class: 'muted', style: 'margin:10px 0 0' }, 'No fact here yet.'),
      svc && n.tasks.length ? [h('p', { class: 'kmap-h' }, 'Used by recent tasks'), h('ul', { class: 'kmap-facts', 'data-kmap-tasks': '' }, n.tasks.map((t) => h('li', {}, h('a', { href: `#task/${encodeURIComponent(t.task)}` }, t.task), ' ', h('span', { class: 'muted' }, `${t.title} · ${many(t.steps, 'call')} · ${ago(t.at)}`))))] : null,
      h('div', { class: 'row', style: 'margin-top:12px' },
        h('a', { class: 'btn pri', href: knodeHref(n), 'data-kmap-open': n.name, onclick: kmapKeep }, 'Open'),
        svc && !n.learned ? h('a', { class: 'btn', href: `#knowledge/service/${encodeURIComponent(n.name)}`, 'data-kmap-docs-page': n.name }, 'Docs') : null,
        preview ? h('a', { class: 'btn', href: preview, 'data-kmap-preview': '' }, 'What its last task gets') : null,
        addBtn),
      addBox].flat(Infinity).filter(Boolean));
  }
  function showPop(n) {
    kmap.pop = n ? n.id : null;
    if (!n) { pop.hidden = true; return; }
    const facts = n.total.confirmed + n.total.proposed;
    pop.replaceChildren(h('div', { class: 'kph' }, h('b', {}, n.title), h('button', { type: 'button', class: 'kpx', 'aria-label': 'Close', onclick: () => showPop(null) }, '×')),
      h('div', { class: 'muted' }, `${cap(KIND_LABEL[n.kind] || n.kind)} · ${many(facts, 'fact')}${n.total.proposed ? `, ${n.total.proposed} to review` : ''}`),
      h('div', { class: 'row' }, h('a', { class: 'btn pri', href: knodeHref(n), 'data-kmap-pop-open': n.id, onclick: kmapKeep }, 'Open →'),
        h('button', { type: 'button', class: 'btn', 'data-kmap-pop-ask': n.id, onclick: () => askAbout(n.id) }, 'Ask about this')));
    pop.hidden = false; wake();
  }
  function placePop() {
    if (pop.hidden || !kmap.pop) return;
    const n = byId.get(kmap.pop); if (!n || n.x === undefined) return;
    const q = P(n);
    // above the node, or below it when there is no room above (the stage cuts what sticks out)
    const r = R(n, q), up = q[1] - r - 10 - pop.offsetHeight >= 4;
    pop.classList.toggle('below', !up);
    pop.style.left = `${Math.max(100, Math.min(W - 100, q[0]))}px`; pop.style.top = `${up ? q[1] - r - 10 : q[1] + r + 10}px`;
    pop.classList.toggle('far', q[2] < -0.15);
  }
  kmap.focusNode = (id) => { let x = id; while (x && !byId.get(x)) x = x.includes('/') ? x.slice(0, x.lastIndexOf('/')) : null; if (!x) return false; select(x, true); showPop(byId.get(x)); return true; };
  function select(id, centre) {
    kmap.sel = id && byId.get(id)?.x !== undefined ? id : null;
    for (const [k, b] of buttons) b.setAttribute('aria-pressed', String(k === kmap.sel));
    const n = kmap.sel ? byId.get(kmap.sel) : null;
    if (!n || (kmap.pop && kmap.pop !== n.id)) showPop(null);
    cardOf(n);
    if (n && centre) centreOn(n);
    wake();
  }

  // drawing: world → screen, pan and zoom kept in kmap across redraws
  let W = 0, H = 0, dpr = 1, dirty = true, target = null, vel = [0, 0], drag = null, hover = null;
  const ctx = cv.getContext('2d');
  const fitS = () => Math.max(0.05, Math.min(W, H) / (2 * L.outer + 40));
  const fit = () => { const r = cv.getBoundingClientRect(); dpr = window.devicePixelRatio || 1; W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); if (!kmap.s && W) kmap.s = fitS(); wake(); };
  new ResizeObserver(fit).observe(cv);
  // the sphere's projection is the Fleet map's: yaw, then pitch, a little perspective
  const proj = (v) => {
    const cy = Math.cos(kmap.yaw), sy = Math.sin(kmap.yaw), cp = Math.cos(kmap.pitch), sp = Math.sin(kmap.pitch);
    const x1 = v[0] * cy + v[2] * sy, z1 = -v[0] * sy + v[2] * cy;
    const y2 = v[1] * cp - z1 * sp, z2 = v[1] * sp + z1 * cp;
    const Rs = Math.min(W, H) * 0.38 * kmap.zoom, f = 3.2, k = f / (f - z2);
    return [W / 2 + x1 * Rs * k, H / 2 - y2 * Rs * k, z2, k];
  };
  /** A node on the screen: [x, y, depth (-1 far … 1 near), scale]. */
  const P = (n) => (sphere ? proj(n.v) : [W / 2 + kmap.x + n.x * kmap.s, H / 2 + kmap.y + n.y * kmap.s, 1, 1]);
  const front = (q) => (q[2] + 1) / 2;
  const R = (n, q = P(n)) => (sphere ? kmapSize(n) * 0.8 * q[3] * (0.55 + 0.45 * front(q)) * Math.min(1.5, kmap.zoom) : kmapSize(n) * Math.min(1.6, Math.max(0.5, Math.sqrt(kmap.s))));
  function centreOn(n) {
    let to;
    if (sphere) {
      const [x, y, z] = n.v; const dy = Math.atan2(-x, z) - kmap.yaw;
      to = { yaw: kmap.yaw + ((((dy + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI, pitch: Math.max(-1.35, Math.min(1.35, Math.atan2(y, Math.hypot(x, z)))) };
    } else to = { x: -n.x * kmap.s, y: -n.y * kmap.s };
    if (still) { Object.assign(kmap, to); target = null; } else target = to;
    vel = [0, 0]; kmap.touched = performance.now(); wake();
  }
  // for the browser tests: where a node is on the screen, and how near
  // and the colours the labels are drawn with on its background (the contrast checks of every theme)
  cv.kmapLook = () => ({ mid: look.mid, edge: look.edge, shade: look.shade, ink: C.ink1, ink2: C.ink, dark: look.dark, labelAlpha: look.labelAlpha });
  cv.kmapAt = (id) => { const n = byId.get(id); if (!n || n.x === undefined) return null; const [x, y, z] = P(n); return { x, y, z }; };
  function arrow(x0, y0, cx, cy, x1, y1, r) {
    const t = 1 - Math.min(0.45, (r + 3) / (Math.hypot(x1 - cx, y1 - cy) || 1));
    const ex = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, ey = (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx + (ex - x1) * 0.3, cy + (ey - y1) * 0.3, ex, ey); ctx.stroke();
    const a = Math.atan2(ey - cy, ex - cx);
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 7 * Math.cos(a - 0.4), ey - 7 * Math.sin(a - 0.4)); ctx.lineTo(ex - 7 * Math.cos(a + 0.4), ey - 7 * Math.sin(a + 0.4)); ctx.closePath(); ctx.fill();
  }
  function draw(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    if (sphere) return drawSphere(now || performance.now());
    const focus = hover || kmap.sel || kmap.hot;
    const lit = focus ? near.get(focus) : null;
    const alpha = (id) => (!lit || lit.has(id) ? 1 : 0.18);
    // the rings: faint guides of the levels
    const o = P({ x: 0, y: 0 });
    ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.globalAlpha = 0.7;
    for (const k of ['department', 'team', 'service']) { const n = nodes.find((x) => x.kind === k && x.r); if (n) { ctx.beginPath(); ctx.arc(o[0], o[1], n.r * kmap.s, 0, Math.PI * 2); ctx.stroke(); } }
    // the tree: soft curves from a parent out to its children
    for (const e of edges.filter((x) => x.kind === 'parent')) {
      const a = byId.get(e.from), b = byId.get(e.to); const [x0, y0] = P(a), [x1, y1] = P(b);
      const rm = (a.r + b.r) / 2 * kmap.s;
      ctx.globalAlpha = lit ? (lit.has(e.from) && lit.has(e.to) && (e.from === focus || e.to === focus) ? 0.9 : 0.12) : 0.45;
      ctx.strokeStyle = C.mute; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, y0);
      if (a.r === 0 || KMAP_SAT.includes(b.kind)) ctx.lineTo(x1, y1);
      else ctx.bezierCurveTo(o[0] + Math.cos(a.a) * rm, o[1] + Math.sin(a.a) * rm, o[0] + Math.cos(b.a) * rm, o[1] + Math.sin(b.a) * rm, x1, y1);
      ctx.stroke();
    }
    // dependencies: arrows bent towards the centre
    for (const e of edges.filter((x) => x.kind === 'depends' || x.kind === 'learned')) {
      const a = byId.get(e.from), b = byId.get(e.to); const [x0, y0] = P(a), [x1, y1] = P(b);
      const on = focus && (e.from === focus || e.to === focus);
      const col = e.kind === 'learned' ? C.ok : C.do;
      ctx.setLineDash(e.kind === 'learned' ? [5, 4] : []);
      ctx.globalAlpha = lit ? (on ? 1 : 0.1) : 0.7; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = on ? 2.2 : e.fresh ? 2 : 1.5;
      const k = 0.45;
      arrow(x0, y0, o[0] + ((x0 + x1) / 2 - o[0]) * k, o[1] + ((y0 + y1) / 2 - o[1]) * k, x1, y1, R(b));
      ctx.setLineDash([]);
    }
    // the nodes
    let shown = 0;
    for (const n of nodes) {
      const [x, y] = P(n); const r = R(n);
      shown++;
      ctx.globalAlpha = alpha(n.id) * (hollow(n) ? 0.75 : 1);
      const c = colourOf(n);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      if (hollow(n)) { ctx.fillStyle = C.panel; ctx.fill(); ctx.setLineDash([2.5, 2]); ctx.strokeStyle = c === C.wt || kmap.heat ? C.wt : c; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); }
      else { ctx.fillStyle = c; ctx.fill(); }
      if (n.id === kmap.sel || n.id === kmap.hot) { ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2); ctx.strokeStyle = C.focus; ctx.lineWidth = 2; ctx.stroke(); }
      if (n.learned && n.learned.fresh) kmapFresh(ctx, x, y, r, alpha(n.id), C);
      // facts that wait for review: an orange dot with the count
      if (n.total.proposed && !KMAP_SAT.includes(n.kind)) {
        const bx = x + r * 0.75, by = y - r * 0.75, br = r > 7 ? 6.5 : 4.5;
        ctx.globalAlpha = alpha(n.id); ctx.fillStyle = C.you; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        if (br > 5) { ctx.fillStyle = '#fff'; ctx.font = '600 9px ui-monospace,Menlo,monospace'; ctx.textAlign = 'center'; ctx.fillText(n.total.proposed > 9 ? '9+' : String(n.total.proposed), bx, by + 3); }
      }
    }
    // labels: the org units always, the services when there is room, every node near the focus
    const room = 52 * kmap.s > 12;
    for (const n of nodes) {
      const sat = KMAP_SAT.includes(n.kind);
      const want = (lit && lit.has(n.id)) || n.id === kmap.sel || n.id === kmap.hot || (!sat && (!kleaf(n) || room) && (!lit || alpha(n.id) === 1)) || (sat && kmap.s > 1.3);
      if (!want) continue;
      const [x, y] = P(n); const r = R(n);
      if (x < -60 || y < -20 || x > W + 60 || y > H + 20) continue;
      ctx.globalAlpha = alpha(n.id) === 1 ? 1 : 0.3;
      ctx.fillStyle = kleaf(n) || sat ? C.ink : C.ink1;
      ctx.font = kleaf(n) || sat ? `${sat ? 10 : 11.5}px ui-monospace,Menlo,monospace` : '600 12px system-ui,sans-serif';
      const text = kleaf(n) || sat ? n.name : n.title;
      if (n.r === 0) { ctx.textAlign = 'center'; ctx.fillText(text, x, y + r + 14); continue; }
      if (!kleaf(n) && !sat) { ctx.textAlign = 'center'; ctx.fillText(text, x, y - r - 6); continue; }
      // services and satellites: along the ray from the centre, never upside down; a service with satellites outside
      // keeps its name on the inner side, so the two never overlap
      const out = sat || !n.kids.some((k) => KMAP_SAT.includes(k.kind) && k.x !== undefined);
      const right = Math.cos(n.a) >= 0;
      ctx.save(); ctx.translate(x, y); ctx.rotate(right ? n.a : n.a + Math.PI);
      ctx.textAlign = right === out ? 'left' : 'right'; ctx.fillText(text, right === out ? r + 5 : -r - 5, 4);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    cv.dataset.drawn = String(shown);
  }
  const slerp = (a, b, t) => { const d = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])); const w = Math.acos(d); if (w < 1e-4) return a; const s0 = Math.sin((1 - t) * w) / Math.sin(w), s1 = Math.sin(t * w) / Math.sin(w); return [0, 1, 2].map((i) => a[i] * s0 + b[i] * s1); };
  /** A path on the sphere from one node to another (lifted off it for a dependency), as screen points. */
  const arc = (a, b, lift) => Array.from({ length: 17 }, (_, i) => { const t = i / 16; const v = slerp(a, b, t); const l = 1 + lift * Math.sin(Math.PI * t); return proj(v.map((x) => x * l)); });
  // the Orbit look (owner 2026-12-27): faint specks on a soft background, a glowing sphere with latitude rings per level,
  // pulses of knowledge running from the company down every edge, glowing nodes, a pulsing ring on a node with news
  const specks = Array.from({ length: 110 }, (_, i) => [((i * 0.6180339) % 1), ((i * 0.7548776 + 0.31) % 1), 0.6 + ((i * 7) % 10) / 10, i * 1.7]);
  const glows = new Map();
  /** A soft round glow of colour `c`, drawn once and scaled: hundreds of nodes, no gradient per node per frame. */
  const glowOf = (c) => {
    let g = glows.get(c);
    if (g) return g;
    if (glows.size > 160) glows.clear();
    g = document.createElement('canvas'); g.width = g.height = 64;
    const x = g.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, kmapRgba(c, look.dark ? 0.55 : 0.4)); gr.addColorStop(1, kmapRgba(c, 0));
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); glows.set(c, g);
    return g;
  };
  /** The node and every node above it up to the company, top first. */
  const pathOf = (id) => { const out = []; let n = byId.get(id); while (n && !out.includes(n)) { out.unshift(n); n = n.parent && byId.get(n.parent); } return out; };
  /** What a node has to say: open questions of tasks (bad), facts to review (you), learned in the last day (ok). */
  // (a team's facts to review are its own: the ones below ring at their service, not on every node above it)
  const statusOf = (n) => (gapIds.has(n.id) ? 'bad' : (n.own && typeof n.own.proposed === 'number' ? n.own.proposed : n.total.proposed) && !KMAP_SAT.includes(n.kind) ? 'you' : n.learned && n.learned.fresh ? 'ok' : null);
  const PULSES = 150;
  function drawSphere(now) {
    const focus = hover || kmap.sel || kmap.hot;
    const lit = focus ? near.get(focus) : null;
    const path = focus ? pathOf(focus) : [];
    const onPath = new Set(path.map((n) => n.id));
    const alpha = (id) => (!lit || lit.has(id) || onPath.has(id) ? 1 : 0.35);
    const O = look, cx = W / 2, cy = H / 2, moving = !still;
    const R0 = Math.min(W, H) * 0.38 * kmap.zoom * 3.2 / Math.sqrt(3.2 * 3.2 - 1);
    // the background: a lighter middle fading to the page colour, faint specks, the sphere's halo and rim
    const bg = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.05, cx, cy, Math.hypot(W, H) * 0.6);
    bg.addColorStop(0, O.mid); bg.addColorStop(1, O.edge); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = C.mute;
    for (const s of specks) { ctx.globalAlpha = (O.dark ? 0.2 : 0.09) + (moving ? (O.dark ? 0.14 : 0.05) * Math.sin(now / 900 + s[3]) : 0); ctx.fillRect(s[0] * W, s[1] * H, s[2], s[2]); }
    ctx.globalAlpha = 1;
    const halo = ctx.createRadialGradient(cx, cy, R0 * 0.8, cx, cy, R0 * 1.35);
    halo.addColorStop(0, O.halo); halo.addColorStop(1, kmapRgba(O.dark ? C.pri : O.mid, 0));
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, R0 * 1.35, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = O.rim; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R0 * 1.01, 0, Math.PI * 2); ctx.stroke();
    // a faint latitude ring for every level of the tree, brighter on the near side
    ctx.strokeStyle = C.pri;
    for (const la of rings) {
      const pts = Array.from({ length: 65 }, (_, i) => { const lo = (i / 64) * Math.PI * 2; return proj([Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo)]); });
      for (let i = 0; i < 64; i += 8) {
        let z = 0; ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]);
        for (let j = i + 1; j <= i + 8; j++) { ctx.lineTo(pts[j][0], pts[j][1]); z += pts[j][2]; }
        ctx.globalAlpha = (O.dark ? 0.08 : 0.07) + 0.14 * Math.max(0, z / 8); ctx.stroke();
      }
    }
    // the tree: great-circle arcs in the accent, paler with depth; the path of the focus up to the company thicker.
    // Dependencies: arcs lifted off the sphere with an arrow at the end (violet; learned ones green and dashed)
    const qs = new Map(nodes.map((n) => [n.id, P(n)]));
    for (const e of edges) {
      const a = byId.get(e.from), b = byId.get(e.to); const dep = e.kind === 'depends' || e.kind === 'learned';
      const way = !dep && onPath.has(e.from) && onPath.has(e.to);
      const touch = focus && (e.from === focus || e.to === focus);
      const pts = arc(a.v, b.v, dep ? 0.16 : 0);
      const z = pts.reduce((s, q) => s + q[2], 0) / pts.length;
      const col = e.kind === 'learned' ? C.ok : dep ? C.do : C.pri;
      ctx.setLineDash(e.kind === 'learned' ? [5, 4] : []);
      ctx.strokeStyle = col; ctx.fillStyle = col;
      ctx.lineWidth = way ? 2.4 : dep ? (touch ? 2.2 : e.fresh ? 2 : 1.4) : touch ? 1.5 : 1;
      const depth = 0.14 + 0.36 * Math.max(0, z + 0.3);
      ctx.globalAlpha = way ? 0.95 : lit ? (touch ? 0.8 : 0.4 * depth) : dep ? 0.3 + depth : depth;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.stroke();
      ctx.setLineDash([]);
      if (dep) {
        const qb = qs.get(b.id); const r = R(b, qb) + 3;
        let i = pts.length - 1; while (i > 1 && Math.hypot(pts[i][0] - qb[0], pts[i][1] - qb[1]) < r) i--;
        const [ex, ey] = pts[i], [px, py] = pts[i - 1]; const an = Math.atan2(ey - py, ex - px);
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex - 7 * Math.cos(an - 0.4), ey - 7 * Math.sin(an - 0.4)); ctx.lineTo(ex - 7 * Math.cos(an + 0.4), ey - 7 * Math.sin(an + 0.4)); ctx.closePath(); ctx.fill();
      }
    }
    // pulses of knowledge: small dots with short trails running from the company down each edge (never with reduced
    // motion); at most PULSES at a time, along edges on the near side, the focus's path first
    let np = 0;
    if (moving) {
      ctx.globalCompositeOperation = O.glow;
      const order = onPath.size ? [...pulses.filter((p) => onPath.has(p.b.id)), ...pulses.filter((p) => !onPath.has(p.b.id))] : pulses;
      for (const p of order) {
        if (np >= PULSES) break;
        if (qs.get(p.a.id)[2] < -0.35 && qs.get(p.b.id)[2] < -0.35) continue;
        np++;
        const st = statusOf(p.b); ctx.fillStyle = st ? C[st] : C.pri;
        const dim = lit && !onPath.has(p.b.id) ? 0.4 : 1;
        for (let k = 0; k < 6; k++) {
          const tt = p.t - k * 0.025; if (tt < 0) continue;
          const q = proj(slerp(p.a.v, p.b.v, tt)); if (q[2] < -0.35) continue;
          ctx.globalAlpha = dim * (1 - k / 6) * (0.45 + 0.55 * Math.max(0, q[2]));
          ctx.beginPath(); ctx.arc(q[0], q[1], (2.6 - k * 0.3) * q[3] * Math.min(1.4, kmap.zoom), 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    cv.dataset.pulses = String(np);
    // the nodes, far ones first: a soft glow, a disc sized by level (a service by what it knows), paler with depth
    const drawn = nodes.map((n) => ({ n, q: qs.get(n.id) })).sort((a, b) => a.q[2] - b.q[2]);
    const jobs = [];
    for (const { n, q } of drawn) {
      const [x, y] = q; const r = R(n, q); const depth = 0.3 + 0.7 * front(q);
      const c = colourOf(n), on = onPath.has(n.id) || n.id === hover;
      if (!hollow(n)) {
        ctx.globalCompositeOperation = O.glow;
        ctx.globalAlpha = alpha(n.id) * depth * (on ? 0.9 : 0.45);
        ctx.drawImage(glowOf(c), x - r * 4, y - r * 4, r * 8, r * 8);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = alpha(n.id) * depth * (hollow(n) ? 0.8 : 1);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      if (hollow(n)) { ctx.fillStyle = O.mid; ctx.fill(); ctx.setLineDash([2.5, 2]); ctx.strokeStyle = c === C.wt || kmap.heat ? C.wt : c; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]); }
      else { ctx.fillStyle = c; ctx.fill(); }
      if (n.id === kmap.sel || n.id === kmap.hot) { ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2); ctx.strokeStyle = C.focus; ctx.lineWidth = 2; ctx.stroke(); }
      // news: an expanding ring (a still one with reduced motion)
      const st = q[2] > -0.2 ? statusOf(n) : null;
      if (st) {
        ctx.strokeStyle = C[st]; ctx.lineWidth = 1.5;
        if (moving) { const ph = (now / 1400 + (n.a || 0) / (2 * Math.PI) + 1) % 1; ctx.globalAlpha = alpha(n.id) * depth * (1 - ph) * 0.8; ctx.beginPath(); ctx.arc(x, y, r + 3 + ph * 20, 0, Math.PI * 2); ctx.stroke(); }
        else { ctx.globalAlpha = alpha(n.id) * depth * 0.7; ctx.beginPath(); ctx.arc(x, y, r + 6, 0, Math.PI * 2); ctx.stroke(); }
      }
      if (n.total.proposed && !KMAP_SAT.includes(n.kind) && q[2] > -0.2) {
        const bx = x + r * 0.75, by = y - r * 0.75, br = r > 7 ? 6.5 : 4.5;
        ctx.globalAlpha = alpha(n.id) * depth; ctx.fillStyle = C.you; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        if (br > 5) { ctx.fillStyle = '#fff'; ctx.font = '600 9px ui-monospace,Menlo,monospace'; ctx.textAlign = 'center'; ctx.fillText(n.total.proposed > 9 ? '9+' : String(n.total.proposed), bx, by + 3); }
      }
      // labels: the focus's path and neighbours; else the org units on the near half, services well in front
      const sat = KMAP_SAT.includes(n.kind), lv = n.lvl;
      const must = n.id === kmap.sel || n.id === kmap.hot || onPath.has(n.id) || (lit && lit.has(n.id));
      const want = must || (!lit && (sat ? kmap.zoom > 1.6 && q[2] > 0.15 : lv < 3 ? q[2] > -0.2 : q[2] > 0.35 || (n.learned && n.learned.fresh && q[2] > -0.2)));
      if (want) jobs.push({ n, q, r, must: must || (!lit && lv < 2 && q[2] > -0.2), on: onPath.has(n.id) });
    }
    // labels last, with no overlaps: the lit path first, then by level, then the nearest; a label that finds no room
    // is left out (one that must show is drawn where it belongs)
    ctx.globalAlpha = 1;
    jobs.sort((a, b) => (b.on - a.on) || (b.must - a.must) || (a.n.lvl - b.n.lvl) || (b.q[2] - a.q[2]));
    const placed = [];
    ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = O.shade; ctx.textAlign = 'left';
    for (const { n, q, r, must } of jobs) {
      const sat = KMAP_SAT.includes(n.kind), lv = n.lvl;
      const text = sat ? n.name : n.title;
      ctx.font = `${lv === 0 ? '600 14px' : lv === 1 ? '600 12.5px' : lv === 2 ? '500 12px' : sat ? '400 10.5px' : '400 11.5px'} ${O.sans}`;
      const w = ctx.measureText(text).width, x = q[0] + r + 6, y = q[1] + 4;
      let at = null;
      for (const dy of [0, -13, 13, -26, 26]) {
        const box = [x - 2, y + dy - 12, w + 4, 15];
        if (!placed.some((p) => box[0] < p[0] + p[2] && p[0] < box[0] + box[2] && box[1] < p[1] + p[3] && p[1] < box[1] + box[3])) { at = y + dy; placed.push(box); break; }
      }
      if (at === null) { if (!must) continue; at = y; }
      ctx.globalAlpha = q[2] > 0.1 || must ? 1 : O.labelAlpha;
      ctx.strokeText(text, x, at);
      ctx.fillStyle = lv === 3 ? C.ink : C.ink1; ctx.fillText(text, x, at);
    }
    ctx.globalAlpha = 1;
    cv.dataset.lit = path.map((n) => n.id).join('>');
    cv.dataset.drawn = String(drawn.length);
  }
  // the drawing loop runs only while something moves: a turn to a node, inertia, a drag, or (motion allowed, the map on
  // the screen and the tab in front) the slow turn and the pulses; else it stops and a change wakes it (`wake`)
  let raf = 0, last = 0, lastDraw = 0, seen = true;
  function wake() { dirty = true; if (!raf) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    if (!cv.isConnected) return;
    cv.kmapFrames = (cv.kmapFrames || 0) + 1;
    if (!W) fit();
    if (lookKey() !== theme) { theme = lookKey(); C = mapColours(); look = orbitLook(C); glows.clear(); legend.replaceChildren(...legendKids()); select(kmap.sel); }
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    const [a, b] = sphere ? ['yaw', 'pitch'] : ['x', 'y'];
    let busy = false;
    if (target) { busy = true; kmap[a] += (target[a] - kmap[a]) * 0.14; kmap[b] += (target[b] - kmap[b]) * 0.14; if (Math.abs(target[a] - kmap[a]) + Math.abs(target[b] - kmap[b]) < (sphere ? 0.002 : 0.5)) { kmap[a] = target[a]; kmap[b] = target[b]; target = null; } dirty = true; }
    else if (!drag && (Math.abs(vel[0]) + Math.abs(vel[1]) > (sphere ? 0.0004 : 0.05))) { busy = true; kmap[a] += vel[0]; kmap[b] += vel[1]; if (sphere) kmap.pitch = Math.max(-1.35, Math.min(1.35, kmap.pitch)); vel = vel.map((v) => v * (sphere ? 0.94 : 0.9)); dirty = true; }
    const ambient = sphere && !still && seen && !document.hidden;
    if (ambient) {
      // the sphere turns slowly by itself while nobody looks at a node; the pulses run on
      if (!busy && !drag && !kmap.sel && !hover && !kmap.hot && performance.now() - (kmap.touched || 0) > 4000) kmap.yaw += 0.08 * dt;
      for (const p of pulses) p.t = (p.t + dt * 0.35 * (1 + p.a.lvl * 0.2)) % 1;
      // ~30 frames a second for this (~20 for a big tree): a turn, a drag or a change draws at once
      if (now - lastDraw >= (nodes.length > 300 ? 48 : 31)) dirty = true;
    }
    if (dirty && W) { dirty = false; lastDraw = now; draw(now); placePop(); }
    // (a wake during this frame may have asked for the next one already: never two loops)
    if ((busy || ambient) && !raf) raf = requestAnimationFrame(frame); else if (!busy && !ambient) last = 0;
  }
  // wake on what changes the picture from outside: the theme or skin, the tab coming back, the map scrolled into view,
  // the reduced-motion setting; all let go once this map has been replaced by another
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const gone = () => { if (cv.isConnected || (kmap.view && kmap.view.box === box)) return false; mo.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', onVis); motion.removeEventListener('change', onMotion); return true; };
  const mo = new MutationObserver(() => { if (!gone()) wake(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] });
  const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (!gone() && seen) wake(); });
  io.observe(cv);
  const onVis = () => { if (!gone() && !document.hidden) wake(); };
  document.addEventListener('visibilitychange', onVis);
  const onMotion = () => { if (gone()) return; still = motion.matches; vel = [0, 0]; wake(); };
  motion.addEventListener('change', onMotion);
  const nodeAt = (e) => {
    const r = cv.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top;
    let best = null, bd = Infinity;
    for (const n of nodes) { const q = P(n); if (q[2] < -0.15) continue; const dd = Math.hypot(q[0] - x, q[1] - y) - (sphere ? q[2] * 3 : 0); if (dd <= Math.max(10, R(n, q) + 4) && dd < bd) { bd = dd; best = n; } }
    return best;
  };
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; cv.setPointerCapture(e.pointerId); cv.classList.add('drag'); target = null; vel = [0, 0]; });
  cv.addEventListener('pointermove', (e) => {
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; tip.hidden = true; wake(); kmap.touched = performance.now();
      if (sphere) { const v = [dx * 0.008, dy * 0.008]; kmap.yaw += v[0]; kmap.pitch = Math.max(-1.35, Math.min(1.35, kmap.pitch + v[1])); vel = still ? [0, 0] : v; }
      else { kmap.x += dx; kmap.y += dy; vel = still ? [0, 0] : [dx, dy]; }
      return; }
    const n = nodeAt(e); const id = n ? n.id : null;
    if (id !== hover) { hover = id; wake(); }
    if (!n) { tip.hidden = true; cv.style.cursor = ''; return; }
    const q = P(n); const [x, y] = q;
    cv.style.cursor = 'pointer'; tip.hidden = false; tip.textContent = `${sphere ? pathOf(n.id).map((x) => x.title).join(' › ') : n.title} · ${KIND_LABEL[n.kind] || n.kind} · ${many(n.total.confirmed, 'fact')}${n.total.proposed ? `, ${n.total.proposed} to review` : ''}`; tip.style.left = `${x}px`; tip.style.top = `${y - R(n, q)}px`;
  });
  cv.addEventListener('pointerup', (e) => { cv.classList.remove('drag'); const moved = drag ? drag.moved : 99; drag = null; wake(); if (moved < 5) { vel = [0, 0]; const n = nodeAt(e); select(n ? n.id : null, sphere); showPop(n); } });
  cv.addEventListener('dblclick', (e) => { const n = nodeAt(e); if (n) { kmapKeep(); location.hash = knodeHref(n); } });
  cv.addEventListener('pointerleave', () => { tip.hidden = true; if (hover) { hover = null; wake(); } });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left - W / 2, e.clientY - r.top - H / 2); }, { passive: false });
  cv.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] }[e.key];
    if (k) { e.preventDefault(); target = null; kmap.touched = performance.now(); if (sphere) { kmap.yaw -= k[0] * 0.003; kmap.pitch = Math.max(-1.35, Math.min(1.35, kmap.pitch - k[1] * 0.003)); } else { kmap.x += k[0]; kmap.y += k[1]; } wake(); }
    if (e.key === '+' || e.key === '=') zoomAt(1.3, 0, 0);
    if (e.key === '-') zoomAt(1 / 1.3, 0, 0);
    if (e.key === 'Escape') select(null);
    // Enter: the card of the node in view (selected or found), Enter again opens its page
    if (e.key === 'Enter') { const n = byId.get(kmap.sel || kmap.hot); if (n && n.x !== undefined) { if (kmap.pop === n.id) { kmapKeep(); location.hash = knodeHref(n); } else { select(n.id, false); showPop(n); } } }
  });
  select(kmap.sel);
  if (kmap.pop && byId.get(kmap.pop)?.x !== undefined) showPop(byId.get(kmap.pop));
  wake();
  const box = h('div', { class: 'kmap' }, bar, h('div', { class: 'fmap', 'data-knowledge-map': '' }, stage, card, list));
  const full = mapFullButton(box);
  stage.querySelector('.fmap-z').append(full);
  if (kmap.reFull) { kmap.reFull = false; requestAnimationFrame(() => full.overlay()); }
  /** New data into the same map: the layout, the list, the names to find, the legend, the open card and node card. */
  const setData = (dd) => {
    layout(dd);
    const focusOn = list.contains(document.activeElement) ? document.activeElement.getAttribute('data-kmap-node') : null;
    list.replaceChildren(...listKids());
    if (focusOn) { const b = buttons.get(focusOn); if (b) b.focus({ preventScroll: true }); }
    names.replaceChildren(...nameOpts());
    legend.replaceChildren(...legendKids());
    cv.setAttribute('aria-label', cvLabel());
    if (kmap.hot && !byId.has(kmap.hot)) kmap.hot = null;
    if (hover && !byId.has(hover)) hover = null;
    const pop0 = kmap.pop;
    select(kmap.sel);
    if (pop0 && byId.get(pop0)?.x !== undefined) showPop(byId.get(pop0));
    wake();
  };
  kmap.view = { box, setData, shape: kmap.shape, sat: withSat };
  return box;
}
async function viewKnowledgeService(name) {
  // ?doc=<repo>&path=<file>&chunk=<id> (from a job's Context): that file open, the chunk scrolled to and highlighted
  const sq = new URLSearchParams(route().q.replace(/^\?/, ''));
  const wantChunk = sq.get('chunk') && knowChunkFocused !== location.hash ? sq.get('chunk') : null;
  if (wantChunk && sq.get('doc') && sq.get('path')) knowFile = { service: name, repo: sq.get('doc'), path: sq.get('path') };
  const [s, sugg] = await Promise.all([api('GET', `/api/knowledge/services/${encodeURIComponent(name)}`), api('GET', '/api/knowledge/suggestions').catch(() => null)]);
  const sync = h('button', { class: 'btn pri', 'data-sync': name }, 'Import the docs now');
  sync.addEventListener('click', () => act(sync, async () => { const r = await api('POST', '/api/knowledge/sync', { service: name }); if (r.errors.length) throw new Error(r.errors[0]); }, `${name}: docs imported`));
  const st = (r) => !r.state ? h('span', { class: 'pill' }, r.sync ? 'not read yet' : 'import off') : h('span', { class: `pill ${r.state.ok ? 'ok' : 'bad'}` }, r.state.ok ? 'ok' : 'failed');
  // the file whose chunks are open stays open across live redraws
  const open = knowFile && knowFile.service === name && s.files.find((f) => f.repo === knowFile.repo && f.path === knowFile.path);
  const list = open ? await api('GET', `/api/knowledge/chunks?service=${encodeURIComponent(name)}&repo=${encodeURIComponent(open.repo)}&path=${encodeURIComponent(open.path)}`) : [];
  const chunksOf = open ? h('div', { 'data-chunks': open.path }, h('h3', {}, `${open.repo.replace(/^[a-z]+:/, '')} ${open.path}`), list.map((c) => h('div', { class: 'card', 'data-chunk': c.id }, h('div', { class: 'hd' }, h('span', { class: 'key' }, `D${c.id}`), h('span', { class: 'muted' }, ` ${c.heading || '(top)'} · ${c.tokens} tokens · read ${c.reads} ${c.reads === 1 ? 'time' : 'times'} · ${(c.commit || '').slice(0, 10)}`)), h('pre', { class: 'kpre' }, c.text)))) : null;
  const showFile = (f) => { knowFile = { service: name, repo: f.repo, path: f.path }; refresh(); };
  shell([knowledgeTabs('', knowledgeCount),
    h('p', { class: 'sub' }, h('a', { href: '#knowledge/tree' }, 'The tree'), ' › ', s.ancestors.length ? s.ancestors.slice().reverse().map((a) => [h('a', { href: `#knowledge/node/${a.label.split(' ')[0]}/${encodeURIComponent(a.id.replace(/^[a-z]+:/, ''))}`, 'data-crumb': a.id }, a.label), ' → ']) : 'no team → ', h('b', {}, s.title), s.description ? ` · ${s.description}` : '',
      ' · ', h('a', { href: `#knowledge/node/service/${encodeURIComponent(s.name)}`, 'data-knode-all': s.name }, 'All its knowledge →')),
    h('h2', { 'data-tone': 'slate', 'data-blk': 'service' }, `Service ${s.name}`),
    h('dl', { class: 'kv', 'data-service': s.name },
      h('dt', {}, 'Depends on'), h('dd', {}, s.dependsOn.length ? s.dependsOn.map((d, i) => [i ? ', ' : '', h('a', { href: `#knowledge/service/${encodeURIComponent(d)}` }, d)]) : 'nothing listed'),
      h('dt', {}, 'Tool servers'), h('dd', { 'data-toolservers': '' }, s.toolServers.length ? `${s.toolServers.join(', ')}: a step of its tasks gets only these of its agent's tools` : "none listed: a step gets all of its agent's tools"),
      h('dt', {}, 'Environments'), h('dd', {}, s.environments.join(', ') || '–'),
      h('dt', {}, 'Tasks come here by'), h('dd', {}, [s.match.projects && `project ${s.match.projects.join(', ')}`, s.match.repos && `repository ${s.match.repos.join(', ')}`, s.match.labels && `label ${s.match.labels.join(', ')}`, s.match.alerts && `alert ${Object.entries(s.match.alerts).map(([k, x]) => `${k}=~${x}`).join(', ')}`, s.repos.length && 'its repositories'].filter(Boolean).join('; ') || 'nothing yet: set match')),
    h('h2', { 'data-tone': 'teal', 'data-blk': 'docs-import' }, `Repositories and their docs (${s.repos.length})`),
    s.repos.length ? [h('table', { class: 't', 'data-repos': '' }, h('tr', {}, h('th', {}, 'Repository'), h('th', {}, 'Folder'), h('th', {}, 'State'), h('th', {}, 'Last import'), h('th', {}, 'Commit'), h('th', { class: 'n' }, 'Files'), h('th', { class: 'n' }, 'Chunks'), h('th', {}, 'Skipped, errors')),
      s.repos.map((r) => h('tr', { 'data-repo': r.repo }, h('td', { class: 'key' }, `${r.repo} (${r.host})`), h('td', {}, r.docsPath || '(all)'), h('td', {}, st(r)), h('td', { class: 'muted' }, r.state ? ago(r.state.at) : '–'), h('td', { class: 'muted' }, r.state && r.state.commit ? r.state.commit.slice(0, 10) : '–'),
        h('td', { class: 'n' }, r.state ? String(r.state.files) : '–'), h('td', { class: 'n' }, r.state ? String(r.state.chunks) : '–'),
        h('td', { class: 'muted' }, r.state ? [...r.state.errors.map((e) => h('div', { class: 'err' }, e)), ...r.state.skipped.slice(0, 5).map((x) => h('div', {}, `${x.path}: ${x.why}`)), r.state.skipped.length > 5 ? h('div', {}, `and ${r.state.skipped.length - 5} more`) : null] : '')))),
      h('div', { class: 'row', style: 'margin-top:8px' }, sync, h('span', { class: 'muted' }, 'Only files whose content changed are read again; each repository is looked at once an hour by default (spec.docs.every).'))] : h('div', { class: 'empty' }, 'No repository: add repos to the Service, and the Markdown of their docs/ folder is imported.'),
    h('h2', { 'data-tone': 'green', 'data-blk': 'facts' }, `Facts (${s.facts.length})`),
    factForm(s.nodes, `service:${s.name}`), quickHint(),
    s.facts.length ? s.facts.map((f) => factRow(f, { suggestions: sugg })) : h('div', { class: 'empty' }, 'No fact yet.'),
    s.retired.length ? h('details', {}, h('summary', { class: 'muted' }, `Retired (${s.retired.length})`), s.retired.map((f) => factRow(f))) : null,
    h('h2', { 'data-tone': 'slate', 'data-blk': 'documents' }, `Documents (${s.files.length} files)`),
    s.files.length ? [h('table', { class: 't', 'data-files': '' }, h('tr', {}, h('th', {}, 'File'), h('th', { class: 'n' }, 'Chunks'), h('th', { class: 'n' }, 'Tokens')),
      s.files.map((f) => h('tr', { 'data-file': f.path }, h('td', {}, h('a', { href: '#', onclick: (e) => { e.preventDefault(); showFile(f); } }, `${f.repo.replace(/^[a-z]+:/, '')} ${f.path}`)), h('td', { class: 'n' }, String(f.chunks)), h('td', { class: 'n' }, kilo(f.tokens))))), chunksOf] : h('div', { class: 'empty' }, 'Nothing imported yet.'),
    h('h2', { 'data-tone': 'teal', 'data-blk': 'used-by' }, `Tasks that used it (${s.tasks.length})`),
    s.tasks.length ? h('table', { class: 't', 'data-used': '' }, h('tr', {}, h('th', {}, 'Task'), h('th', { class: 'n' }, 'Calls'), h('th', {}, 'What went in'), h('th', {}, 'When')),
      s.tasks.map((u) => h('tr', {}, h('td', { class: 'key' }, h('a', { href: `#task/${encodeURIComponent(u.task)}` }, u.task)), h('td', { class: 'n' }, String(u.steps)), h('td', { class: 'muted' }, u.refs.join(' ') || 'nothing'), h('td', { class: 'muted' }, ago(u.at))))) : h('div', { class: 'empty' }, 'No task of this service has run a step yet.'),
  ]);
  if (wantChunk) {
    const el = document.querySelector(`[data-chunk="${CSS.escape(wantChunk)}"]`);
    knowChunkFocused = location.hash;
    if (el) { el.classList.add('kfocus'); el.scrollIntoView({ block: 'center' }); } else toast(`D${wantChunk} is not in this document any more: it was imported again`);
  }
}
/** Leaving the map for an entity page: its turn, zoom and selection are kept (also over a reload), so Back finds them. */
function kmapKeep() {
  try { sessionStorage.setItem('dop-kmap-view', JSON.stringify({ yaw: kmap.yaw, pitch: kmap.pitch, zoom: kmap.zoom, x: kmap.x, y: kmap.y, s: kmap.s, sel: kmap.sel })); } catch { /* private mode: kept in this page only */ }
  kmap.pop = null;
}
async function viewKnowledgeNode(kind, id) {
  // another tab or section of the page on screen (a tab click, Back, Forward): turned to in place, the scroll kept
  const on = document.querySelector('[data-knode]:not(.kpane)');
  if (!live && on && on.knodeTab && on.dataset.kkey === `${kind}/${id}` && (knode.synced === location.hash || knode.at !== JSON.stringify(knodeWant()))) {
    knode.synced = '';
    const y = scrollY;
    knodeSync();
    nav.drawn();
    if (!nav.restoring()) window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    if (knode.d) knodeFocus(knode.d);
    return;
  }
  const r = await knodeBody(kind, id);
  if (r.same) return;
  // a node's page: its own ⋯ has Move knowledge for its branch; the whole base's Export / Import stays on the other tabs
  const tabs = knowledgeTabs('', knowledgeCount);
  tabs[0].querySelector('[data-kx-menu=""]')?.remove();
  shell([tabs, r.el]);
  if (r.d) { knode.d = r.d; knodeFocus(r.d); }
}
/**
 * ?fact=<id> (from a job's Context): that fact scrolled to and highlighted, once per address; &edit=1 opens its editor.
 * A fact further down the paged list is fetched with a longer page first.
 */
let knodeFocused = '';
function knodeFocus(d) {
  const q = new URLSearchParams(route().q.replace(/^\?/, ''));
  if (q.get('gaps') === '1' && knodeFocused !== location.hash) { const g = document.querySelector('[data-blk=knode-gaps]'); if (g) { knodeFocused = location.hash; g.scrollIntoView({ block: 'start' }); g.classList.add('kfocus'); } return; }
  const id = q.get('fact');
  if (!id || !/^\d+$/.test(id) || knodeFocused === location.hash) return;
  const row = document.querySelector(`[data-knode-fact="${id}"]`);
  if (!row) {
    if (knode.limit < 1000 && d.facts.total > d.facts.items.length) { knode.limit = 1000; knode.last = ''; setTimeout(() => refresh(), 0); }
    else { knodeFocused = location.hash; toast(`F${id} is not among the facts here: it may have moved or been retired`); }
    return;
  }
  knodeFocused = location.hash;
  knodeUnfold(row);
  row.classList.add('kfocus', 'hi');
  row.scrollIntoView({ block: 'center' });
  if (q.get('edit') === '1') { const ed = row.querySelector('[data-fact-edit]'); if (ed && !ed.disabled) ed.click(); }
}
let suggestOnOpen = false;
// ---------------------------------------------------------------- learned knowledge (SPEC §5.6.5)
/** The work a learned item came from, as a link: the task, the chat or the work board. */
function learnedOrigin(o) {
  const href = o.kind === 'task' ? `#task/${encodeURIComponent(o.ref)}` : o.kind === 'chat' ? `#chat/${encodeURIComponent(o.ref)}` : o.kind === 'cluster' ? clusterHref(o.ref) : '#inbox/work';
  return h('a', { href, 'data-learned-origin': `${o.kind}:${o.ref}`, title: o.title }, o.kind === 'task' ? o.ref : o.kind === 'chat' ? `chat “${o.title.length > 40 ? `${o.title.slice(0, 40)}…` : o.title}”` : o.kind === 'cluster' ? `cluster agent of ${o.ref}` : `work “${o.title.length > 40 ? `${o.title.slice(0, 40)}…` : o.title}”`);
}
const learnedWhat = (x) => (x.kind === 'fact' ? x.text : x.kind === 'edge' ? x.title : `${KIND_LABEL[x.type] || x.type} ${x.title}`);
/** "Recently learned": beside the map, the newest learned nodes, links and facts with their source; and the learn step's state. */
function learnedSide(l) {
  const st = l.state;
  const row = (x) => h('li', { 'data-learned': x.ref, ...(x.fresh ? { 'data-learned-fresh': '' } : {}) },
    h('span', { class: 'klearn' }, x.kind === 'fact' ? 'fact' : x.kind === 'edge' ? 'link' : 'node'),
    h('span', { class: 'sp' }, x.kind === 'fact' ? h('span', {}, h('span', { class: 'key' }, x.ref), ' ', x.text.length > 140 ? `${x.text.slice(0, 140)}…` : x.text, h('span', { class: 'muted' }, ` · ${x.where}`)) : learnedWhat(x),
      h('div', { class: 'small muted' }, ago(x.at), x.origin ? [' · from ', learnedOrigin(x.origin)] : null, x.confidence !== null ? ` · ${Math.round(x.confidence * 100)}%` : '')));
  const why = st && !st.on ? h('p', { class: 'small muted', 'data-learn-off': '' }, `Learning is paused: ${st.why}.`) : null;
  // the learn step's state as chips at the top (owner 2026-12-30), as Tree's Budget chip; what it learns from is in Help → Knowledge
  const cost = st ? h('div', { class: 'row kt-intro', 'data-learn-state': '' },
    h('span', { class: 'pill', 'data-learn-model': st.model }, st.model),
    h('a', { class: 'pill', href: `${BUDGETS_HASH}/learning`, 'data-learn-spend': String(st.spentToday), 'data-learn-budget-of': String(st.usdPerDay), title: `${st.costPerRun !== null ? `About $${st.costPerRun.toFixed(4)} a piece of work. ` : ''}Change the learning budget` }, `Today $${st.spentToday.toFixed(3)} of $${st.usdPerDay}`),
    h('span', { class: 'pill', 'data-learn-min': String(st.minConfidence), title: 'Items this sure go in at once; the rest wait for review' }, `At once from ${Math.round(st.minConfidence * 100)}%`)) : null;
  return blk('recently-learned', 'green', h('h2', {}, `Recently learned (${l.recent.length})`), cost,
    l.recent.length ? h('ul', { class: 'klearn-list', 'data-learned-recent': '' }, l.recent.map(row)) : h('div', { class: 'empty', 'data-learned-empty': '' }, 'Nothing learned in the last 7 days yet. When a task ends (done, blocked or failed), dop reads what happened and adds what the next task should know.'),
    why);
}
/** A review item's checkbox (bulk Accept / Reject). */
function reviewCheck(ref) {
  return h('input', { type: 'checkbox', class: 'kcheck', 'data-review-select': ref, 'aria-label': `Select ${ref}`, onclick: (e) => e.stopPropagation() });
}
/** Evidence chips: where a drafted value comes from. */
const fromChips = (labels, sources) => labels.map((l) => { const s = (sources || []).find((x) => x.label === l); return s && s.link ? h('a', { class: 'kfrom', href: s.link }, l) : h('span', { class: 'kfrom' }, l); });
const FIELD_LABEL = { text: 'Text', where: 'Where', title: 'Title', parent: 'Team' };
/**
 * dop's draft of a review item: each field pre-filled with where it came from, or "needs you" with a hint. Accept
 * saves the fields as they stand (edit them first if needed). Without a draft: a button to make one.
 */
function draftPanel(ref, d, rv) {
  const st = rv && rv.state;
  if (!d) {
    if (!st) return null;
    const mk = h('button', { class: 'btn', 'data-draft-make': ref, ...(st.on ? {} : { disabled: '', title: `Drafts are off: ${st.why}` }) }, '✨ Draft it');
    mk.addEventListener('click', () => act(mk, () => api('POST', `/api/knowledge/review/${ref}/draft`, {}), `${ref}: dop drafted it`));
    return h('div', { class: 'kdraft', 'data-draft-none': ref }, h('div', { class: 'row muted small' }, mk, `dop fills it from the graph, known facts, docs and the work it came from (about $${(st.usdPerItem / 4).toFixed(3)}).`));
  }
  const inputs = {};
  const rows = d.fields.map((f) => {
    const inp = f.name === 'text' ? h('textarea', { rows: 2, 'data-draft-input': f.name }, f.value) : h('input', { type: 'text', 'data-draft-input': f.name, value: f.value });
    inputs[f.name] = inp;
    return h('div', { class: 'kf', 'data-draft-field': f.name, 'data-status': f.status }, h('span', { class: 'muted small' }, FIELD_LABEL[f.name] || f.name),
      h('div', {}, inp, h('div', { class: 'small' }, f.status === 'needs-you' ? [h('span', { class: 'kneed', 'data-needs-you': f.name }, 'needs you'), ' ', h('span', { class: 'muted' }, f.hint || '')] : f.sources.length ? [h('span', { class: 'muted' }, 'from '), fromChips(f.sources, d.sources)] : h('span', { class: 'muted' }, 'as it was'))));
  });
  const ok = h('button', { class: 'btn pri', 'data-draft-accept': ref }, 'Accept draft');
  ok.addEventListener('click', () => act(ok, () => api('POST', `/api/knowledge/review/${ref}`, { action: 'accept', fields: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, v.value])) }), `${ref} accepted: the next tasks get it`));
  const verdict = d.verdict === 'reject' ? h('span', { class: 'pill bad', 'data-draft-verdict': 'reject' }, 'dop would reject it') : d.verdict === 'accept' ? h('span', { class: 'pill ok', 'data-draft-verdict': 'accept' }, 'ready to accept') : h('span', { class: 'pill you', 'data-draft-verdict': 'edit' }, 'needs a person');
  return h('div', { class: 'kdraft', 'data-draft': ref },
    h('div', { class: 'row small' }, h('b', {}, '✨ dop’s draft'), verdict, d.why ? h('span', { class: 'muted' }, d.why) : null, h('span', { class: 'muted' }, ` · ${ago(d.at)} · $${d.costUsd.toFixed(4)}`)),
    rows, d.fields.length ? h('div', { class: 'row' }, ok) : null);
}
/** The diff of the merged text against the one kept: added words green, dropped ones struck through. */
function mergeDiff(base, merged) {
  return wordDiffUi(base, merged).map((p) => (p.op === '+' ? h('ins', {}, p.text) : p.op === '-' ? h('del', {}, p.text) : p.text));
}
function wordDiffUi(a, b) {
  const x = a.split(/(\s+)/), y = b.split(/(\s+)/), n = x.length, m = y.length;
  if (n * m > 250000) return [{ op: '-', text: a }, { op: '+', text: b }];
  const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  const push = (op, t) => { const l = out[out.length - 1]; if (l && l.op === op) l.text += t; else out.push({ op, text: t }); };
  let i = 0, j = 0;
  while (i < n && j < m) { if (x[i] === y[j]) { push('=', x[i]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) push('-', x[i++]); else push('+', y[j++]); }
  while (i < n) push('-', x[i++]);
  while (j < m) push('+', y[j++]);
  return out;
}
/** One "Possible duplicate" or "Conflict" card: the items side by side, the suggested merge with its diff, the actions. */
function dupCard(g) {
  const items = g.members.map((m) => m.ref);
  const keep = g.members.find((m) => m.ref === g.keep) || g.members[0];
  const newest = Math.max(...g.members.map((m) => m.at));
  const surest = Math.max(...g.members.map((m) => m.confidence ?? 0));
  const member = (m) => h('div', { class: `kdupm${m.ref === g.keep ? ' keep' : ''}`, 'data-dup-member': m.ref },
    h('div', { class: 'row small' }, h('span', { class: 'key' }, m.ref.length > 12 ? m.ref.replace(/^[a-z]+:/, '') : m.ref), h('span', { class: `pill ${m.status === 'confirmed' || m.status === 'accepted' || m.status === 'configured' ? 'ok' : 'you'}` }, m.status), m.learned ? h('span', { class: 'klearn' }, 'learned') : null),
    h('div', { style: 'margin:4px 0' }, m.text),
    h('div', { class: 'small muted' }, m.where, m.at ? ` · ${ago(m.at)}` : '', m.confidence !== null && m.status !== 'configured' ? ` · ${Math.round(m.confidence * 100)}% sure` : '', m.origin ? [' · from ', learnedOrigin(m.origin)] : null),
    h('div', { class: 'tags' }, m.ref === g.keep ? h('span', { class: 'pill ok', 'data-dup-suggested': '' }, g.kind === 'conflict' ? 'suggested winner' : 'kept') : null,
      g.members.length > 1 && m.at === newest && m.at ? h('span', { class: 'pill', 'data-dup-newer': '' }, 'newer') : null,
      g.members.length > 1 && (m.confidence ?? 0) === surest && g.members.some((x) => (x.confidence ?? 0) < surest) ? h('span', { class: 'pill', 'data-dup-surer': '' }, 'more sure') : null));
  const isFact = g.members.every((m) => m.kind === 'fact');
  const merged = isFact ? (g.merged || keep.text) : null;
  let text = merged;
  const box = isFact ? h('div', { class: 'kmerge', 'data-dup-merged': '' }, mergeDiff(keep.text, merged)) : null;
  const post = (body, msg) => api('POST', '/api/knowledge/review/group', { items, ...body }).then((r) => { toast(msg, r && r.id ? () => api('POST', `/api/knowledge/combines/${r.id}/undo`, {}).then(() => { toast('Undone'); refresh(); }) : undefined); refresh(); });
  const btn = (label, attrs, fn, pri) => { const b = h('button', { class: `btn${pri ? ' pri' : ''}`, ...attrs }, label); b.addEventListener('click', () => { b.disabled = true; fn().catch((e) => toast(e.message)).finally(() => { b.disabled = false; }); }); return b; };
  const acts = [
    btn(isFact ? 'Merge' : `Keep ${keep.ref.replace(/^[a-z]+:/, '')}`, { 'data-dup-merge': g.key }, () => post({ action: 'merge', keep: g.keep, ...(isFact ? { text } : {}) }, isFact ? `Merged into ${g.keep}: both sources kept` : `${g.keep} kept, the twin set aside`), true),
    btn('Keep both', { 'data-dup-distinct': g.key, title: 'They are not the same: never asked again for these' }, () => post({ action: 'distinct' }, 'Kept both: not asked again')),
    ...(isFact ? g.members.map((m) => btn(`Keep ${m.ref}`, { 'data-dup-keep': m.ref }, () => post({ action: 'keep', keep: m.ref }, `${m.ref} kept, the rest set aside`))) : []),
  ];
  if (isFact) {
    const ed = btn('Edit', { 'data-dup-edit': g.key }, async () => {
      const t = h('textarea', { rows: 3, style: 'width:100%', 'data-dup-text': g.key }, text);
      t.addEventListener('input', () => { text = t.value; box.replaceChildren(...mergeDiff(keep.text, text)); });
      box.after(t); ed.remove();
    });
    acts.push(ed);
  }
  return h('div', { class: 'card', 'data-dup-group': g.key, 'data-dup-kind': g.kind },
    h('div', { class: 'row small' }, h('span', { class: `pill ${g.kind === 'conflict' ? 'bad' : 'you'}` }, g.kind === 'conflict' ? 'Conflict' : 'Possible duplicate'), h('span', { class: 'muted' }, `${g.why || ''}${g.how === 'model' ? ` · ${Math.round(g.confidence * 100)}% sure` : ''}`)),
    h('div', { class: 'kdupg' }, g.members.map(member)),
    isFact ? [h('div', { class: 'small muted' }, g.kind === 'conflict' ? 'Suggested (the winner, as it would read):' : 'Suggested merge (green: added to the kept one; struck: left out):'), box] : null,
    h('div', { class: 'row' }, acts));
}
/** How the vacuum runs at night, in words: "Nightly: report only", "Nightly: cleans up", "Nightly: off". */
const vacuumMode = (s) => (!s ? '' : !s.enabled ? 'Nightly: off' : s.dryRun ? 'Nightly: report only' : 'Nightly: cleans up');
/**
 * The knowledge vacuum: how it runs at night, the last run and its report (each item links to it in the review queue;
 * Undo one or all), Check now (always a report only), Clean up now, its settings (saved in the Policy).
 */
function vacuumPanel(v) {
  const s = v.settings;
  const last = v.runs[0];
  const at = (t) => new Date(t).toISOString().slice(0, 16).replace('T', ' ');
  const btn = (label, attrs, fn, done, pri) => { const b = h('button', { class: `btn${pri ? ' pri' : ''}`, ...attrs }, label); b.addEventListener('click', () => act(b, fn, done)); return b; };
  const busy = v.running ? { disabled: '' } : {};
  // owner 2026-12-22: "Check now" is always read-only; cleaning up is said as such
  const check = btn('Check now', { 'data-vacuum-check': '', title: 'Only reports what it would merge or archive; changes nothing', ...busy }, () => api('POST', '/api/knowledge/vacuum/run', { dry: true }), 'The vacuum checks: a report only, nothing changes', !!s.dryRun);
  const clean = btn(s.dryRun ? 'Clean up now (once)' : 'Clean up now', { 'data-vacuum-clean': '', title: s.dryRun ? 'This once, do what the report says (each action can be undone); nightly it stays report only' : 'Merge and archive now, as at night (each action can be undone)', ...busy },
    () => api('POST', '/api/knowledge/vacuum/run', { dry: false }), s.dryRun ? 'The vacuum cleans up this once' : 'The vacuum cleans up', !s.dryRun);
  const undoable = last && !last.dry ? last.actions.filter((a) => a.combine !== undefined && !a.undone) : [];
  const undoRun = undoable.length ? btn(`Undo this run (${undoable.length})`, { 'data-vacuum-undo-run': last.run }, () => api('POST', '/api/knowledge/vacuum/undo', { run: last.run }), 'The run is undone: everything as it was') : null;
  // a report item leads to what it is about in the review queue: the group, the fact, or the vacuum's archive suggestion
  const refOf = (a) => (a.kind === 'archive' ? `A:${a.items[0]}` : a.keep && a.items.length ? `G:${[a.keep, ...a.items].sort((x, y) => Number(x.slice(1)) - Number(y.slice(1))).join(',')}` : a.items[0]);
  const action = (a) => h('li', { 'data-vacuum-action': a.combine ?? '', ...(a.undone ? { 'data-undone': '' } : {}) },
    h('span', { class: `pill ${a.kind === 'merge' ? 'you' : ''}` }, a.kind === 'merge' ? (last.dry ? 'would merge' : 'merged') : (last.dry ? 'would archive' : 'archived')),
    h('span', { class: 'sp' }, a.keep ? `${a.items.join(', ')} → ${a.keep}` : a.items.join(', '), h('span', { class: 'muted' }, ` · ${a.why}`), a.text ? h('div', { class: 'small muted' }, `as: ${a.text}`) : null),
    last.dry ? h('a', { class: 'small', href: rvHref(refOf(a), { g: 'node', kind: [], src: [] }), 'data-vacuum-review': refOf(a) }, 'Review →') : null,
    a.undone ? h('span', { class: 'muted small' }, 'undone') : a.combine !== undefined ? btn('Undo', { 'data-vacuum-undo': a.combine }, () => api('POST', '/api/knowledge/vacuum/undo', { combine: a.combine }), 'Undone') : null);
  const summary = last ? h('p', { class: 'small', 'data-vacuum-last': last.run }, h('b', {}, last.dry ? 'Last check ' : 'Last clean-up '), `${ago(last.at)} (${last.trigger === 'schedule' ? 'nightly' : last.trigger === 'now' ? `by ${last.by}` : last.trigger === 'learned' ? 'much was learned' : 'many duplicates'}): `,
    `${last.dry ? 'would merge' : 'merged'} ${last.merged}, ${last.dry ? 'would archive' : 'archived'} ${last.archived}, ${last.left} left for a person · $${last.costUsd.toFixed(4)}${last.stopped ? ` · stopped: ${last.stopped}` : ''}`) : h('p', { class: 'small muted', 'data-vacuum-never': '' }, 'It has not run yet.');
  // settings: saved in the Policy (a config change, kept in its history)
  const f = {
    enabled: h('input', { type: 'checkbox', 'data-vacuum-set': 'enabled', ...(s.enabled ? { checked: '' } : {}) }),
    dryRun: h('input', { type: 'checkbox', 'data-vacuum-set': 'dryRun', ...(s.dryRun ? { checked: '' } : {}) }),
    at: h('input', { type: 'text', size: 5, 'data-vacuum-set': 'at', value: s.at }),
    quiet: h('input', { type: 'text', size: 11, 'data-vacuum-set': 'quiet', value: s.quiet || '', placeholder: '21:30-00:30' }),
    newLearned: h('input', { type: 'number', min: 1, 'data-vacuum-set': 'newLearned', value: s.newLearned, style: 'width:70px' }),
    dupRatio: h('input', { type: 'number', min: 0.01, max: 1, step: 0.01, 'data-vacuum-set': 'dupRatio', value: s.dupRatio, style: 'width:70px' }),
    autoMerge: h('input', { type: 'number', min: 0.5, max: 1, step: 0.01, 'data-vacuum-set': 'autoMerge', value: s.autoMerge, style: 'width:70px' }),
    staleDays: h('input', { type: 'number', min: 7, 'data-vacuum-set': 'staleDays', value: s.staleDays, style: 'width:70px' }),
    usdPerDay: h('input', { type: 'number', min: 0, step: 0.01, 'data-vacuum-set': 'usdPerDay', value: s.usdPerDay, style: 'width:70px' }),
  };
  const row = (label, el, hint) => h('label', { class: 'row small' }, el, h('span', {}, label), hint ? h('span', { class: 'muted' }, hint) : null);
  const save = btn('Save settings', { 'data-vacuum-save': '' }, async () => {
    if (!s.policy) throw new Error('no Policy to keep the settings in');
    const res = await api('GET', `/api/config/resources/Policy/${encodeURIComponent(s.policy.name)}${s.policy.workspace ? `?workspace=${encodeURIComponent(s.policy.workspace)}` : ''}`);
    const doc = JSON.parse(JSON.stringify(res.doc));
    const vac = { enabled: f.enabled.checked, dryRun: f.dryRun.checked, at: f.at.value.trim() || '03:00', ...(f.quiet.value.trim() ? { quiet: f.quiet.value.trim() } : {}), newLearned: Number(f.newLearned.value), dupRatio: Number(f.dupRatio.value), autoMerge: Number(f.autoMerge.value), staleDays: Number(f.staleDays.value), usdPerDay: Number(f.usdPerDay.value) };
    doc.spec = { ...doc.spec, context: { ...(doc.spec.context || {}), vacuum: vac } };
    const r = await api('POST', '/api/config/save', { doc, why: 'knowledge vacuum settings', ...(s.policy.workspace ? {} : { shared: true }) });
    toast(r && r.status === 'proposed' ? 'Vacuum settings saved as a change: it waits for an approval (Inbox → Needs you)' : `Vacuum settings saved (${r && r.status ? r.status : 'done'})`);
  });
  return blk('vacuum', 'teal', h('h2', {}, 'Vacuum'),
    h('div', { class: 'row small vac-mode' }, h('span', { class: `pill ${s.enabled ? (s.dryRun ? 'you' : 'ok') : ''}`, 'data-vacuum-mode': s.enabled ? (s.dryRun ? 'dry' : 'auto') : 'off' }, vacuumMode(s)),
      h('span', { class: 'muted', 'data-vacuum-next': v.next || '', title: v.next && !v.running ? localWhenTitle(v.next) : null }, v.running ? 'Running now…' : v.next ? `next ${localWhen(v.next)}` : ''), h('span', { class: 'muted' }, ` · today $${v.spentToday.toFixed(3)} of $${s.usdPerDay}`)),
    h('div', { class: 'row vac-acts' }, check, clean, undoRun),
    h('p', { class: 'small muted' }, 'Like a database’s autovacuum: nightly, and early when much was learned or many facts repeat. Alone it merges only exact duplicates and near ones the model is very sure of (a person’s fact only ever as the one kept), and archives stale learned facts a newer one says and learned links whose end is gone. Conflicts and the less sure wait under To review. Every action can be undone.'),
    summary,
    last && last.actions.length ? h('details', { ...(last.dry ? { open: '' } : {}), 'data-vacuum-report': '' }, h('summary', { class: 'small' }, `${last.dry ? 'What a clean-up would do' : 'What it did'} (${last.actions.length})`), h('ul', { class: 'klearn-list' }, last.actions.map(action))) : null,
    h('details', { 'data-vacuum-settings': '' }, h('summary', { class: 'small' }, 'Settings'),
      h('div', { class: 'kvac-set' }, row('on', f.enabled), row('nightly: report only (no changes)', f.dryRun), row('nightly at (UTC)', f.at, utcHmLocal(s.at) ? `${utcHmLocal(s.at)} your time (${localZone()})` : ''), row('never in (UTC)', f.quiet, 'a maintenance window'),
        row('early after this many learned items', f.newLearned), row('early when this share of facts repeats', f.dupRatio), row('merge alone from this model confidence', f.autoMerge),
        row('archive learned facts unread for days', f.staleDays), row('model budget a day, USD', f.usdPerDay), h('div', { class: 'row' }, save))));
}
// ---------------------------------------------------------------- the review desk (owner 2026-12-22)
/**
 * Knowledge → To review → Details as a desk: the queue on the left (grouped by node, source or kind; filters, search,
 * counts, keys, bulk per group), the item on the right with all a person needs to decide: the proposed text (edited in
 * place), the diff when it changes a fact, where it goes (the node path, clickable), the evidence with links (the task
 * at its step, the person's answer, the doc, the imported file, the vacuum run), the facts beside it on the node, the
 * tasks that would get it, and Accept, Reject with a reason, Move to another node, Merge with another fact. The item
 * and the filters are in the address (#knowledge/review/details/F12?g=source&kind=new), so Back and Forward return to
 * them; j/k move with replaceState (no history entry per key), a click on the queue is a step of its own.
 */
const RV_KINDS = [['new', 'New fact'], ['edit', 'Edit'], ['duplicate', 'Duplicate'], ['conflict', 'Conflict'], ['archive', 'Archive'], ['node', 'New node'], ['link', 'New link'], ['second', 'Second opinion']];
const RV_KIND = Object.fromEntries(RV_KINDS);
const RV_SRCS = [['task', 'Task'], ['answer', 'Person'], ['chat', 'Chat'], ['doc', 'Doc'], ['import', 'Import'], ['vacuum', 'Vacuum'], ['work', 'Work board'], ['cluster', 'Cluster agent'], ['second', 'Second opinion']];
const RV_SRC = Object.fromEntries(RV_SRCS);
const RV_AGES = [['', 'Any age'], ['1d', 'Last day'], ['7d', 'Last 7 days'], ['old', 'Older than 7 days']];
const RV_CONFS = [['', 'Any confidence'], ['low', 'Under 60% sure'], ['mid', '60–85% sure'], ['high', '85% or more'], ['none', 'Not scored']];
const RV_REASONS = ['wrong', 'out of date', 'a duplicate', 'too vague', 'not for this node', 'holds a secret'];
const RV_GROUPS = [['node', 'Node'], ['source', 'Source'], ['kind', 'Kind']];
/** Moves the address without a history entry (a filter, j/k) and draws the desk again from what it has. */
function rvMove(ref, f) {
  const want = rvHref(ref, f);
  if (want !== location.hash) history.replaceState(history.state, '', want);
  rvDraw();
}
const rvArch = new Map();
const rvPick = new Set();
const rvKeptKey = 'dop-rv-kept';
const rvKept = () => { try { return new Set(JSON.parse(sessionStorage.getItem(rvKeptKey) || '[]')); } catch { return new Set(); } };
const originSrc = (o) => (o ? { task: 'task', chat: 'chat', work: 'work', cluster: 'cluster' }[o.kind] || 'task' : 'task');
/** A file named in an import's note ("memory file ~/notes/deploys.md"): shown as the file it came from. */
const rvImportFile = (s) => { const m = /((?:~|\.{0,2})?\/?[\w.-]+(?:\/[\w.-]+)+\.(?:md|txt|json|ya?ml|toml))\b/.exec(`${s.note || ''} ${s.by || ''}`); return m ? m[1] : null; };
/** Every item that waits, in one shape: the proposed facts, the learned nodes and links, the possible duplicates and conflicts, the vacuum's archive suggestions. */
function rvItems(d) {
  const out = [];
  const rvi = (ref) => (d.rv ? d.rv.items.find((i) => i.ref === ref) : null);
  for (const f of d.list) {
    const ref = `F${f.id}`, s = f.source;
    const src = s.kind === 'agent' ? 'task' : s.kind === 'learned' ? originSrc(s.origin) : s.kind === 'import' ? (/\bdocs?\b/i.test(`${s.by} ${s.note || ''}`) && !rvImportFile(s) ? 'doc' : 'import') : 'answer';
    out.push({ ref, type: 'fact', kind: f.replaces ? 'edit' : 'new', src, node: f.node, where: f.where, text: f.text, at: f.created, conf: typeof s.confidence === 'number' ? s.confidence : null, toFill: TO_FILL.test(f.text), fact: f, draft: (rvi(ref) || {}).draft || null });
  }
  for (const x of d.graph) {
    const it = rvi(x.ref) || {};
    out.push({ ref: x.ref, type: 'learned', kind: x.kind === 'edge' ? 'link' : 'node', src: originSrc(x.origin), node: it.parent || it.node || null, where: x.where, text: learnedWhat(x), at: x.at, conf: x.confidence ?? null, learned: x, item: it, draft: it.draft || null });
  }
  for (const g of d.rv ? d.rv.groups : []) {
    const m0 = g.members.map((m) => rvi(m.ref)).find(Boolean);
    out.push({ ref: `G:${g.key}`, type: 'group', kind: g.kind === 'conflict' ? 'conflict' : 'duplicate', src: 'vacuum', node: m0 ? m0.node : null, where: g.members[0].where, text: g.members[0].text, at: Math.max(0, ...g.members.map((m) => m.at || 0)), conf: g.how === 'model' ? g.confidence : null, group: g });
  }
  const last = d.vac && d.vac.runs[0];
  const kept = rvKept();
  if (last && last.dry) for (const a of last.actions) {
    if (a.kind !== 'archive') continue;
    for (const r of a.items) if (/^F\d+$/.test(r) && !kept.has(`${last.run}:${r}`) && !out.some((x) => x.ref === r)) out.push({ ref: `A:${r}`, type: 'archive', kind: 'archive', src: 'vacuum', node: null, where: '', text: rvArch.get(r) || `${r}: ${a.why}`, at: last.at, conf: null, action: a, run: last });
  }
  // the second opinion disagrees with a decision whose items left the desk: the disagreement is an item of its own
  // (one still on the desk carries it as an amber line instead)
  const onDesk = new Set(out.flatMap((x) => (x.type === 'group' ? x.group.members.map((m) => m.ref) : [x.ref.replace(/^A:/, '')])));
  for (const c of (d.sv && d.sv.cards) || []) {
    if (c.verdict !== 'disagree' || c.undone || !(c.state === 'open' || c.state === 'discuss')) continue;
    if ((c.refs || []).some((r) => onDesk.has(r))) continue;
    out.push({ ref: `S:${String(c.decision).replace(/\//g, '~')}`, type: 'second', kind: 'second', src: 'second', node: null, where: '', text: `${c.decided}: ${c.question}`, at: c.at || c.decidedAt || 0, conf: typeof c.score === 'number' ? c.score : null, card: c });
  }
  return out;
}
function rvMatch(it, f, nodes) {
  if (f.kind.length && !f.kind.includes(it.kind)) return false;
  if (f.src.length && !f.src.includes(it.src)) return false;
  if (f.node) { let n = it.node, ok = false; for (let i = 0; n && i < 20; i++) { if (n === f.node) { ok = true; break; } n = (nodes.get(n) || {}).parent; } if (!ok) return false; }
  const age = Date.now() - it.at;
  if (f.age === '1d' && age > DAY_MS) return false;
  if (f.age === '7d' && age > 7 * DAY_MS) return false;
  if (f.age === 'old' && age <= 7 * DAY_MS) return false;
  const c = it.conf;
  if (f.conf === 'none' && c !== null) return false;
  if (f.conf === 'low' && !(c !== null && c < 0.6)) return false;
  if (f.conf === 'mid' && !(c !== null && c >= 0.6 && c < 0.85)) return false;
  if (f.conf === 'high' && !(c !== null && c >= 0.85)) return false;
  if (f.q) { const hay = `${it.ref} ${it.text} ${it.where}`.toLowerCase(); if (!f.q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false; }
  return true;
}
/** The path of a node, the company first: [{ id, kind, name, title }]. */
function rvPath(id, nodes) {
  const out = [];
  for (let n = nodes.get(id), i = 0; n && i < 20; n = nodes.get(n.parent), i++) out.unshift(n);
  return out;
}
const rvNodeName = (n) => (n.kind === 'service' ? n.name : n.title || n.name);
function rvGroups(items, f, nodes) {
  const groups = new Map();
  for (const it of items) {
    let key, label, sub = '';
    if (f.g === 'source') { key = it.src; label = RV_SRC[it.src] || it.src; }
    else if (f.g === 'kind') { key = it.kind; label = RV_KIND[it.kind] || it.kind; }
    else {
      key = it.node || `where:${it.where || '–'}`;
      const n = it.node && nodes.get(it.node);
      label = n ? rvNodeName(n) : it.where || (it.type === 'archive' ? 'Vacuum: archive' : 'Somewhere');
      sub = n ? KIND_LABEL[n.kind] || n.kind : '';
    }
    if (!groups.has(key)) groups.set(key, { key, label, sub, items: [] });
    groups.get(key).items.push(it);
  }
  const order = f.g === 'source' ? RV_SRCS.map((x) => x[0]) : f.g === 'kind' ? RV_KINDS.map((x) => x[0]) : null;
  return [...groups.values()].sort((a, b) => (order ? order.indexOf(a.key) - order.indexOf(b.key) : b.items.length - a.items.length || a.label.localeCompare(b.label)));
}
const rvFoldKey = 'dop-rv-fold';
const rvFolds = () => { try { return new Set(JSON.parse(sessionStorage.getItem(rvFoldKey) || '[]')); } catch { return new Set(); } };
const rvPct = (c) => `${Math.round(c * 100)}%`;
/** One line of the queue: the box, then the kind, the text in two lines, and where, from what, how sure, how old. */
function rvRow(it, on) {
  const box = h('input', { type: 'checkbox', class: 'kcheck', 'data-review-select': it.ref, 'aria-label': `Select ${it.ref}`, ...(rvPick.has(it.ref) ? { checked: '' } : {}),
    onchange: (e) => { if (e.target.checked) rvPick.add(it.ref); else rvPick.delete(it.ref); rvBulkBar(); } });
  return h('div', { class: `rvq-r${on ? ' on' : ''}`, 'data-rv-row': it.ref, 'data-review-item': it.ref, 'data-kind': it.kind, 'data-src': it.src, ...(it.toFill ? { 'data-to-fill': '' } : {}) },
    it.type === 'fact' || it.type === 'learned' ? box : h('span', { 'aria-hidden': 'true' }),
    h('a', { href: rvHref(it.ref), 'aria-current': on ? 'true' : null, 'data-rv-open': it.ref },
      h('span', { class: 'rvq-t' }, h('span', { class: `rvk k-${it.kind}` }, RV_KIND[it.kind]), ' ', it.toFill ? h('span', { class: 'rvk k-fill' }, 'to fill') : null, it.toFill ? ' ' : null, it.text),
      h('span', { class: 'rvq-m' }, h('span', { class: 'key' }, it.ref.replace(/^[GA]:/, '')), h('span', {}, RV_SRC[it.src] || it.src), it.conf !== null ? h('span', { 'data-rv-conf': '' }, `${rvPct(it.conf)} sure`) : null, h('span', {}, ago(it.at)), it.draft ? h('span', { title: 'dop drafted it' }, '✨ drafted') : null)));
}
function rvBulkBar() {
  const bar = document.querySelector('[data-rv-bulk]');
  if (!bar) return;
  const n = [...rvPick].filter((r) => document.querySelector(`[data-rv-row="${CSS.escape(r)}"]`)).length;
  bar.hidden = !n;
  const c = bar.querySelector('[data-rv-bulk-n]');
  if (c) c.textContent = `${n} selected`;
}
function rvBulk(action, refs, reason) {
  return api('POST', '/api/knowledge/review/bulk', { refs, action, ...(reason ? { reason } : {}) }).then((r) => {
    for (const x of r.done) rvPick.delete(x);
    toast(r.failed.length ? `${r.done.length} ${action === 'accept' ? 'accepted' : 'rejected'}; ${r.failed.map((x) => `${x.ref}: ${x.why}`).join('; ')}` : `${r.done.length} ${action === 'accept' ? 'accepted: the next tasks get them' : 'rejected: kept in the history'}`);
  });
}
/** The left side: the bulk bar, the vacuum line, the groups with their rows. */
function rvQueue(d, shown, sel, f) {
  const folds = rvFolds();
  const bulkBtn = (action) => {
    const b = h('button', { type: 'button', class: `btn${action === 'accept' ? ' pri' : ''}`, 'data-review-bulk': action }, action === 'accept' ? 'Accept' : 'Reject');
    b.addEventListener('click', () => {
      const refs = [...rvPick].filter((r) => /^[FL]\d+$/.test(r) && document.querySelector(`[data-rv-row="${CSS.escape(r)}"]`));
      if (!refs.length) { toast('Select some first (x, or the boxes)'); return; }
      act(b, () => rvBulk(action, refs));
    });
    return b;
  };
  const clear = h('button', { type: 'button', class: 'btn ghost', 'data-rv-bulk-clear': '', onclick: () => { rvPick.clear(); document.querySelectorAll('[data-review-select]').forEach((c) => { c.checked = false; }); rvBulkBar(); } }, 'Clear');
  const bar = h('div', { class: 'rvq-bulk', 'data-rv-bulk': '', hidden: '' }, h('b', { 'data-rv-bulk-n': '' }, ''), bulkBtn('accept'), bulkBtn('reject'), clear);
  const vs = d.vac ? d.vac.settings : null;
  const vac = d.vac ? h('div', { class: `rvq-r rvq-vac${sel === 'vacuum' ? ' on' : ''}`, 'data-rv-row': 'vacuum' }, h('span', { 'aria-hidden': 'true' }),
    h('a', { href: rvHref('vacuum'), 'aria-current': sel === 'vacuum' ? 'true' : null, 'data-rv-open': 'vacuum' },
      h('span', { class: 'rvq-t' }, h('span', { class: 'rvk k-archive' }, 'Vacuum'), ' ', vacuumMode(vs)),
      h('span', { class: 'rvq-m' }, d.vac.running ? h('span', {}, 'running now…') : d.vac.runs[0] ? h('span', {}, `last ${d.vac.runs[0].dry ? 'check' : 'clean-up'} ${ago(d.vac.runs[0].at)}`) : h('span', {}, 'not run yet'), d.vac.runs[0] && d.vac.runs[0].actions.length ? h('span', {}, `${d.vac.runs[0].actions.length} in its report`) : null))) : null;
  const groups = rvGroups(shown, f, d.nodes).map((g) => {
    const id = `${f.g}:${g.key}`;
    const open = !folds.has(id);
    const pickable = g.items.filter((it) => it.type === 'fact' || it.type === 'learned');
    const all = h('input', { type: 'checkbox', class: 'kcheck', 'data-rv-gsel': g.key, 'aria-label': `Select all of ${g.label}`, ...(pickable.length && pickable.every((it) => rvPick.has(it.ref)) ? { checked: '' } : {}), ...(pickable.length ? {} : { disabled: '' }),
      onchange: (e) => { for (const it of pickable) { if (e.target.checked) rvPick.add(it.ref); else rvPick.delete(it.ref); const c = document.querySelector(`[data-review-select="${CSS.escape(it.ref)}"]`); if (c) c.checked = e.target.checked; } rvBulkBar(); } });
    const tog = h('button', { type: 'button', class: 'rvq-gt', 'aria-expanded': String(open), 'data-rv-fold': id, onclick: () => { const s = rvFolds(); if (s.has(id)) s.delete(id); else s.add(id); sessionStorage.setItem(rvFoldKey, JSON.stringify([...s])); rvDraw(); } },
      h('span', { class: 'wg-chev', 'aria-hidden': 'true' }), g.sub ? h('span', { class: 'wg-k' }, g.sub) : null, h('b', { class: 'wg-n' }, g.label), h('span', { class: 'rvq-n', 'data-rv-gn': String(g.items.length) }, String(g.items.length)));
    return h('div', { class: 'rvq-g', 'data-rv-group': g.key }, h('div', { class: 'rvq-gh' }, all, tog), open ? g.items.map((it) => rvRow(it, it.ref === sel)) : null);
  });
  return h('div', { class: 'rvq', role: 'navigation', 'aria-label': 'Items to review', 'data-rv-queue': '', 'data-nav-scroll': 'rv-queue' }, bar, vac,
    shown.length ? groups : h('div', { class: 'empty', 'data-review-empty': '' }, d.items.length ? 'Nothing matches these filters.' : 'Nothing waits.'));
}
/** The filters over the desk: search, group by, kind chips with counts, source, node, age, confidence. */
function rvToolbar(d, f) {
  const set = (patch) => rvMove(rvSelected(), { ...f, ...patch });
  const search = h('input', { type: 'search', class: 'rv-search', placeholder: 'Search the queue  ( / )', 'aria-label': 'Search the queue', 'data-rv-search': '', value: f.q });
  let t = 0;
  search.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { rvRefocus = [search.selectionStart, search.selectionEnd]; set({ q: search.value }); }, 180); });
  const seg = h('div', { class: 'qmode rv-seg', role: 'group', 'aria-label': 'Group by' }, h('span', { class: 'muted small', style: 'padding:5px 6px' }, 'By'), RV_GROUPS.map(([k, label]) => h('a', { href: rvHref(rvSelected(), { ...f, g: k }), class: f.g === k ? 'on' : '', 'data-rv-g': k, 'aria-pressed': String(f.g === k), onclick: (e) => { e.preventDefault(); set({ g: k }); } }, label)));
  const counts = Object.fromEntries(RV_KINDS.map(([k]) => [k, d.items.filter((it) => it.kind === k).length]));
  const chips = h('div', { class: 'rv-chips', role: 'group', 'aria-label': 'Kind' }, RV_KINDS.filter(([k]) => counts[k] || f.kind.includes(k)).map(([k, label]) => h('button', { type: 'button', class: 'chip', 'data-rv-kind': k, 'aria-pressed': String(f.kind.includes(k)), onclick: () => set({ kind: f.kind.includes(k) ? f.kind.filter((x) => x !== k) : [...f.kind, k] }) }, label, h('b', {}, String(counts[k])))));
  const sel = (name, label, opts, value) => {
    const s = h('select', { class: 'rv-sel', 'aria-label': label, [`data-rv-${name}`]: '' }, opts.map(([v, l]) => h('option', { value: v, ...(v === value ? { selected: '' } : {}) }, l)));
    s.addEventListener('change', () => set({ [name === 'src' ? 'src' : name]: name === 'src' ? (s.value ? [s.value] : []) : s.value }));
    return s;
  };
  const srcCounts = Object.fromEntries(RV_SRCS.map(([k]) => [k, d.items.filter((it) => it.src === k).length]));
  const nodeIds = [...new Set(d.items.map((it) => it.node).filter(Boolean))];
  const anc = new Set(nodeIds.flatMap((id) => rvPath(id, d.nodes).map((n) => n.id)));
  const nodeOpts = [['', 'Any node'], ...[...anc].map((id) => d.nodes.get(id)).filter(Boolean).sort((a, b) => rvPath(a.id, d.nodes).map(rvNodeName).join('/').localeCompare(rvPath(b.id, d.nodes).map(rvNodeName).join('/'))).map((n) => [n.id, `${'  '.repeat(Math.max(0, rvPath(n.id, d.nodes).length - 1))}${KIND_LABEL[n.kind] || n.kind} ${rvNodeName(n)}`])];
  const active = f.kind.length + f.src.length + (f.node ? 1 : 0) + (f.age ? 1 : 0) + (f.conf ? 1 : 0) + (f.q ? 1 : 0);
  const reset = active ? h('a', { href: rvHref(rvSelected(), { g: f.g, kind: [], src: [] }), class: 'small', 'data-rv-reset': '', onclick: (e) => { e.preventDefault(); set({ kind: [], src: [], node: '', age: '', conf: '', q: '' }); } }, `Clear filters (${active})`) : null;
  return h('div', { class: 'rv-bar', 'data-rv-toolbar': '' },
    h('div', { class: 'rv-bar1' }, search, seg),
    h('div', { class: 'rv-bar2' }, chips,
      sel('src', 'Source', [['', 'Any source'], ...RV_SRCS.filter(([k]) => srcCounts[k] || f.src.includes(k)).map(([k, l]) => [k, `${l} (${srcCounts[k]})`])], f.src[0] || ''),
      sel('node', 'Node', nodeOpts, f.node), sel('age', 'Age', RV_AGES, f.age), sel('conf', 'Confidence', RV_CONFS, f.conf), reset));
}
let rvRefocus = null;
/**
 * A moment in the viewer's own time zone, said the short way: "tonight 04:00", "today 14:10", "tomorrow 09:00", else
 * "Dec 24 04:00". The title (localWhenTitle) has the full date, the zone and UTC.
 */
function localWhen(ms) {
  const t = new Date(ms), now = new Date();
  const hm = t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(t) - day(now)) / 864e5);
  if (diff === 0) return `${t.getHours() >= 21 ? 'tonight' : 'today'} ${hm}`;
  if (diff === 1) return `${t.getHours() < 6 ? 'tonight' : 'tomorrow'} ${hm}`;
  if (diff === -1) return `yesterday ${hm}`;
  return `${t.toLocaleDateString('en', { month: 'short', day: 'numeric' })} ${hm}`;
}
const localZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time'; } catch { return 'local time'; } };
const localWhenTitle = (ms) => `${new Date(ms).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} ${localZone()} · ${new Date(ms).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
/** "HH:MM" in UTC (a setting) as the viewer's own clock time. */
const utcHmLocal = (hm) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || '').trim()); if (!m) return ''; const d = new Date(); d.setUTCHours(Number(m[1]), Number(m[2]), 0, 0); return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }); };
/** The item in the address, or (on a wide screen) the first one shown. */
function rvSelected() {
  const a = route().arg || '';
  const m = /^review\/details\/(.+)$/.exec(a);
  return m ? m[1] : '';
}
/** The item a ref names: F12, L5, G:F1,F2 (or the group's key alone, as Quick answers sends it), A:F7, vacuum. */
function rvFind(items, ref) {
  if (!ref) return null;
  const hit = items.find((x) => x.ref === ref) || items.find((x) => x.ref === `G:${ref}`);
  if (hit) return hit;
  // a vacuum report's pair: the group with one of them, else the one that waits
  const refs = ref.replace(/^[GA]:/, '').split(',');
  return items.find((x) => x.type === 'group' && x.group.members.some((m) => refs.includes(m.ref))) || items.find((x) => refs.includes(x.ref)) || null;
}
/** After a decision: the next item of the queue (as shown) comes up, in place of the one decided. */
function rvNext(ref) {
  const rows = [...document.querySelectorAll('[data-rv-row]')].map((e) => e.dataset.rvRow).filter((r) => r !== 'vacuum');
  const i = rows.indexOf(ref);
  return i < 0 ? '' : rows[i + 1] || rows[i - 1] || '';
}
function rvAfter(ref) {
  const next = rvNext(ref);
  const want = rvHref(next);
  if (want !== location.hash) history.replaceState(history.state, '', want);
}
/** The node path as links: Company › Team › Service. */
function rvCrumb(it, nodes) {
  const path = it.node ? rvPath(it.node, nodes) : [];
  if (!path.length) return it.where ? h('div', { class: 'rv-crumb', 'data-rv-crumb': '' }, h('span', { class: 'muted' }, it.where)) : null;
  return h('div', { class: 'rv-crumb', role: 'navigation', 'aria-label': 'Where it goes', 'data-rv-crumb': it.node }, path.map((n, i) => [i ? h('span', { class: 'sep', 'aria-hidden': 'true' }, '›') : null,
    h('a', { href: rvNodeHref(n), 'data-rv-node': n.id }, h('span', { class: 'wg-k' }, KIND_LABEL[n.kind] || n.kind), ' ', rvNodeName(n))]));
}
/** Where an item came from, each with its link: the task at its step, the person's answer, the doc, the imported file, the vacuum run, dop's draft. */
function rvEvidence(it, d) {
  const rows = [];
  const row = (kind, label, ...body) => rows.push(h('li', { 'data-rv-ev': kind }, h('span', { class: 'rv-evk' }, label), h('span', { class: 'rv-evb' }, body)));
  if (it.type === 'fact') {
    const f = it.fact, s = f.source;
    if (s.kind === 'agent') row('task', 'Task', `Proposed by ${s.by} in `, s.task ? h('a', { href: taskStepHref(s.task, s.step), 'data-rv-ev-link': 'task' }, `${s.task}${s.step ? ` · step ${s.step}` : ''}`) : 'a task');
    if (s.kind === 'learned') {
      const o = s.origin;
      if (o && o.kind === 'task') row('task', 'Task', 'Learned from ', h('a', { href: taskStepHref(o.ref, s.step), 'data-rv-ev-link': 'task', title: o.title }, o.ref), o.title ? h('span', { class: 'muted' }, ` · ${o.title}`) : null, s.step ? h('span', { class: 'muted' }, ` · step ${s.step}`) : null);
      else if (o) row(o.kind, RV_SRC[originSrc(o)] || o.kind, 'Learned from ', learnedOrigin(o));
      else if (s.task) row('task', 'Task', 'Learned from ', h('a', { href: taskStepHref(s.task, s.step), 'data-rv-ev-link': 'task' }, s.task));
      for (const e of s.evidence || []) row('shown', 'Shown by', e);
      if (s.why) row('why', 'Waits', s.why);
    }
    if (s.kind === 'import') {
      const file = rvImportFile(s);
      if (file) row('file', 'File', /memory/i.test(`${s.note || ''} ${s.by}`) ? 'Memory file ' : 'Imported from ', h('code', { 'data-rv-ev-file': file }, file), h('span', { class: 'muted' }, ` · imported by ${s.by}`));
      else row(it.src === 'doc' ? 'doc' : 'import', it.src === 'doc' ? 'Doc' : 'Import', s.by === 'template' ? 'A starter fact of a knowledge template' : `Imported by ${s.by}`, s.note ? h('span', { class: 'muted' }, ` · ${s.note}`) : null);
    }
    if (s.kind === 'person' || s.kind === 'chat') {
      const ask = /^ask:(.+)$/.exec(s.note || '');
      row('answer', 'Person', ask ? `${s.by}'s answer to a question` : s.kind === 'chat' ? `Said in the chat by ${s.by}` : `Added by ${s.by}`, s.task ? [' in ', h('a', { href: taskStepHref(s.task, s.step), 'data-rv-ev-link': 'task' }, `${s.task}${s.step ? ` · step ${s.step}` : ''}`)] : null);
    }
    if (f.replaces) row('replaces', 'Replaces', h('span', { class: 'key' }, `F${f.replaces}`), ' ', f.replacing || '(retired)');
    for (const m of s.merged || []) row('merged', 'Merged', h('span', { class: 'key' }, m.ref), ' ', m.text);
  }
  if (it.type === 'learned') {
    const x = it.learned;
    if (x.origin) row(x.origin.kind, RV_SRC[originSrc(x.origin)] || x.origin.kind, 'Learned from ', x.origin.kind === 'task' ? h('a', { href: taskStepHref(x.origin.ref), 'data-rv-ev-link': 'task', title: x.origin.title }, x.origin.ref) : learnedOrigin(x.origin), x.origin.title && x.origin.kind === 'task' ? h('span', { class: 'muted' }, ` · ${x.origin.title}`) : null);
    for (const e of x.evidence || []) row('shown', 'Shown by', e);
    if (x.why) row('why', 'Waits', x.why);
  }
  if (it.type === 'group') for (const m of it.group.members) if (m.origin) row(m.origin.kind, m.ref, 'From ', m.origin.kind === 'task' ? h('a', { href: taskStepHref(m.origin.ref), 'data-rv-ev-link': 'task', title: m.origin.title }, m.origin.ref) : learnedOrigin(m.origin));
  // the vacuum: its last run said something about this item
  const run = d.vac && d.vac.runs[0];
  const refs = it.type === 'group' ? it.group.members.map((m) => m.ref) : [it.ref.replace(/^A:/, '')];
  const va = run ? run.actions.filter((a) => a.items.some((r) => refs.includes(r)) || refs.includes(a.keep)) : [];
  for (const a of va) row('vacuum', 'Vacuum', h('a', { href: rvHref('vacuum'), 'data-rv-ev-link': 'vacuum' }, `${run.dry ? 'Check' : 'Clean-up'} ${ago(run.at)}`), `: ${a.kind === 'merge' ? (run.dry ? 'would merge' : 'merged') : (run.dry ? 'would archive' : 'archived')} ${a.keep ? `${a.items.join(', ')} → ${a.keep}` : a.items.join(', ')} · ${a.why}`);
  // dop's draft: what it read
  const dr = it.draft;
  if (dr && dr.sources && dr.sources.length) row('draft', 'Draft read', fromChips(dr.sources.map((x) => x.label), dr.sources));
  return rows.length ? h('ul', { class: 'rv-ev', 'data-rv-evidence': String(rows.length) }, rows) : h('p', { class: 'small muted', 'data-rv-evidence': '0' }, 'No evidence was kept with it.');
}
/** The node's page, loaded once per node: the facts beside the item and the tasks that read this node's knowledge. */
function rvNodeInfo(id, nodes) {
  if (!id || !nodes.get(id)) return null;
  if (!rvInfo.has(id)) {
    const n = nodes.get(id);
    rvInfo.set(id, { p: api('GET', `/api/knowledge/node/${n.kind}/${encodeURIComponent(id)}?filter=confirmed&limit=12`).then((v) => { rvInfo.get(id).v = v; if (/^#knowledge\/review\/details/.test(location.hash)) rvFillSide(); }).catch((e) => { rvInfo.get(id).err = e.message; rvFillSide(); }) });
  }
  return rvInfo.get(id);
}
/** Fills the parts that wait for the node's page, where they are on the page now. */
function rvFillSide() {
  for (const box of document.querySelectorAll('[data-rv-side]')) {
    const info = rvInfo.get(box.dataset.rvSide);
    if (!info || (!info.v && !info.err)) continue;
    box.replaceChildren(...rvSideParts(info, box.dataset.rvSelf, box.dataset.rvService));
    box.removeAttribute('aria-busy');
  }
}
function rvSideParts(info, self, kindName) {
  if (info.err) return [h('p', { class: 'small muted' }, `Could not load the node: ${info.err}`)];
  const v = info.v;
  const facts = v.facts.items.filter((f) => `F${f.id}` !== self).slice(0, 8);
  const href = rvNodeHref(v.entity);
  return [
    h('div', { class: 'rv-sh' }, h('h3', {}, `On this node (${v.counts.confirmed} confirmed)`), h('a', { class: 'small', href, 'data-rv-node-open': v.entity.id }, 'All its knowledge →')),
    facts.length ? h('ul', { class: 'rv-rel', 'data-rv-related': String(facts.length) }, facts.map((f) => h('li', { 'data-rv-rel': f.id }, h('span', { class: 'key' }, `F${f.id}`), ' ', f.text, h('span', { class: 'muted small' }, f.always ? ' · always given' : ` · read ${f.reads}×`)))) : h('p', { class: 'small muted', 'data-rv-related': '0' }, 'Nothing confirmed here yet: this would be the first fact.'),
    h('div', { class: 'rv-sh' }, h('h3', {}, 'What tasks would get this')),
    v.tasks.length ? [h('p', { class: 'small muted' }, `Steps of these tasks read ${kindName || 'this node'}'s knowledge; once accepted, the next steps there get it (when it fits their budget).`),
      h('ul', { class: 'rv-rel', 'data-rv-tasks': String(v.tasks.length) }, v.tasks.slice(0, 6).map((t) => h('li', { 'data-rv-task': t.task }, h('a', { href: `#task/${encodeURIComponent(t.task)}` }, t.task), ` ${t.title}`, h('span', { class: 'muted small' }, ` · ${t.why}`), ' ', h('a', { class: 'small', href: jobCtxHref(t.task), 'data-rv-preview': t.task }, 'its context →'))))]
      : h('p', { class: 'small muted', 'data-rv-tasks': '0' }, 'No task read this node in the last 90 days. The next task matched to it gets it.'),
  ].flat();
}
function rvSide(it, d) {
  const info = rvNodeInfo(it.node, d.nodes);
  if (!info) return null;
  const n = d.nodes.get(it.node);
  const box = h('div', { class: 'rv-side', 'data-rv-side': it.node, 'data-rv-self': it.ref, 'data-rv-service': `${KIND_LABEL[n.kind] || n.kind} ${rvNodeName(n)}`, 'aria-busy': 'true' });
  if (info.v || info.err) { box.replaceChildren(...rvSideParts(info, it.ref, box.dataset.rvService)); box.removeAttribute('aria-busy'); }
  else box.append(h('p', { class: 'small muted' }, 'Loading the node…'));
  return box;
}
/** Reject with a reason: the reasons as chips, or one's own words; Enter rejects, Esc closes. */
function rvRejectBox(it, go, label = 'Reject') {
  const why = h('input', { type: 'text', class: 'rv-why', placeholder: 'Why (optional): kept in the history', 'aria-label': `Why it is ${label === 'Drop' ? 'dropped' : 'rejected'}`, 'data-rv-reason': '' });
  const ok = h('button', { type: 'button', class: 'btn bad', 'data-rv-reject-go': it.ref }, label);
  const box = h('div', { class: 'rv-rej', 'data-rv-reject-box': it.ref, hidden: '' },
    h('div', { class: 'rv-chips' }, RV_REASONS.map((r) => h('button', { type: 'button', class: 'chip', 'data-rv-why': r, onclick: () => { why.value = r; why.focus(); } }, r))),
    h('div', { class: 'row' }, why, ok, h('button', { type: 'button', class: 'btn ghost', onclick: () => { box.hidden = true; } }, 'Cancel')));
  ok.addEventListener('click', () => act(ok, () => go(why.value.trim())));
  why.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } else if (e.key === 'Escape') { box.hidden = true; } });
  return box;
}
function rvHead(it) {
  const dr = it.draft;
  return h('div', { class: 'rv-hd' }, h('span', { class: `rvk k-${it.kind}` }, RV_KIND[it.kind]), h('span', { class: 'key' }, it.ref.replace(/^[GA]:/, '')),
    h('span', { class: 'muted' }, RV_SRC[it.src] || it.src), it.conf !== null ? h('span', { class: 'rv-conf', 'data-rv-conf': rvPct(it.conf), title: 'how sure the learn step or the model was' }, h('i', { style: `--w:${Math.round(it.conf * 100)}%` }), `${rvPct(it.conf)} sure`) : null,
    h('span', { class: 'muted' }, ago(it.at)), dr ? h('span', { class: 'muted', 'data-rv-cost': dr.costUsd }, `✨ draft $${dr.costUsd.toFixed(4)}`) : null);
}
/** dop's draft, short: its verdict and why (Fill all drafts every item; the text is already in the box when dop would accept it). */
function rvDraftLine(it, d) {
  const dr = it.draft, st = d.rv && d.rv.state;
  if (!dr) {
    if (!st) return null;
    const mk = h('button', { type: 'button', class: 'btn small', 'data-draft-make': it.ref, ...(st.on ? {} : { disabled: '', title: `Drafts are off: ${st.why}` }) }, '✨ Draft it');
    mk.addEventListener('click', () => act(mk, () => api('POST', `/api/knowledge/review/${it.ref}/draft`, {}), `${it.ref}: dop drafted it`));
    return h('div', { class: 'rv-draft small', 'data-draft-none': it.ref }, mk, h('span', { class: 'muted' }, ` dop fills it from the graph, known facts, docs and the work it came from (about $${(st.usdPerItem / 4).toFixed(3)}).`));
  }
  const verdict = dr.verdict === 'reject' ? h('span', { class: 'pill bad', 'data-draft-verdict': 'reject' }, 'dop would reject it') : dr.verdict === 'accept' ? h('span', { class: 'pill ok', 'data-draft-verdict': 'accept' }, 'dop: ready to accept') : h('span', { class: 'pill you', 'data-draft-verdict': 'edit' }, 'dop: needs a person');
  const need = dr.fields.filter((x) => x.status === 'needs-you');
  return h('div', { class: 'rv-draft small', 'data-draft': it.ref }, verdict, dr.why ? h('span', { class: 'muted' }, ` ${dr.why}`) : null,
    need.map((x) => [' ', h('span', { class: 'kneed', 'data-needs-you': x.name }, `${FIELD_LABEL[x.name] || x.name}: needs you`), x.hint ? h('span', { class: 'muted' }, ` ${x.hint}`) : null]));
}
/** A proposed fact: the text in a box (dop's draft when it would accept), the diff, where it goes, the actions. */
function rvFactDetail(it, d) {
  const f = it.fact, dr = it.draft;
  const drText = dr && dr.verdict !== 'reject' ? (dr.fields.find((x) => x.name === 'text' && x.status === 'filled' && x.value) || {}).value : undefined;
  const drWhere = dr && dr.verdict !== 'reject' ? (dr.fields.find((x) => x.name === 'where' && x.status === 'filled' && x.value) || {}).value : undefined;
  const start = drText || f.text;
  const ta = h('textarea', { rows: Math.min(8, Math.max(3, Math.ceil(start.length / 80))), class: 'rv-text', 'data-rv-text': it.ref, 'aria-label': 'The fact, as it will be kept' }, start);
  const diffBox = h('div', { class: 'kmerge', 'data-rv-diff': '', hidden: '' });
  const base = f.replaces ? f.replacing : null;
  const label = h('div', { class: 'small muted', 'data-rv-diff-label': '' });
  const showDiff = () => {
    const against = base !== null && base !== undefined ? base : ta.value.trim() !== f.text.trim() ? f.text : null;
    diffBox.hidden = against === null; label.hidden = against === null;
    if (against === null) return;
    label.textContent = base ? `Changes F${f.replaces} (green: added, struck: dropped):` : drText && ta.value === drText ? 'dop’s draft against what was proposed:' : 'Your edit against what was proposed:';
    diffBox.replaceChildren(...mergeDiff(against, ta.value));
  };
  const opts = factNodes([...d.nodes.values()]);
  const where = h('select', { class: 'rv-sel', 'aria-label': 'Where it goes (move to another node)', 'data-rv-where': it.ref }, opts.map((o) => h('option', { value: o.id, ...(o.id === (drWhere || f.node) ? { selected: '' } : {}) }, o.label)));
  const acc = h('button', { type: 'button', class: 'btn pri', 'data-rv-accept': it.ref }, 'Accept');
  const relabel = () => { acc.textContent = ta.value.trim() !== f.text.trim() || where.value !== f.node ? (where.value !== f.node ? 'Save, move and accept' : 'Save and accept') : 'Accept'; };
  ta.addEventListener('input', () => { showDiff(); relabel(); });
  where.addEventListener('change', relabel);
  showDiff(); relabel();
  acc.addEventListener('click', () => act(acc, async () => { await api('POST', `/api/knowledge/review/${it.ref}`, { action: 'accept', fields: { text: ta.value.trim(), where: where.value } }); rvAfter(it.ref); }, `${it.ref} accepted: the next tasks get it`));
  const rej = rvRejectBox(it, async (reason) => { await api('POST', `/api/knowledge/review/${it.ref}`, { action: 'reject', ...(reason ? { reason } : {}) }); rvAfter(it.ref); toast(`${it.ref} rejected${reason ? ` (${reason})` : ''}: kept in the history`); });
  const rb = h('button', { type: 'button', class: 'btn', 'data-rv-reject': it.ref, onclick: () => { rej.hidden = !rej.hidden; if (!rej.hidden) rej.querySelector('[data-rv-reason]').focus(); } }, 'Reject…');
  // Merge with…: a possible duplicate (shown beside it) or another fact on the node
  const cands = f.similar.map((x) => ({ ref: `F${x.id}`, text: x.text }));
  const info = rvInfo.get(f.node);
  if (info && info.v) for (const x of info.v.facts.items) if (`F${x.id}` !== it.ref && !cands.some((c) => c.ref === `F${x.id}`)) cands.push({ ref: `F${x.id}`, text: x.text });
  const mergeSel = cands.length ? h('select', { class: 'rv-sel', 'aria-label': 'Merge with', 'data-rv-merge-with': it.ref }, cands.map((c) => h('option', { value: c.ref }, `${c.ref} ${c.text.length > 60 ? `${c.text.slice(0, 60)}…` : c.text}`))) : null;
  const mergeBtn = mergeSel ? h('button', { type: 'button', class: 'btn', 'data-rv-merge': it.ref }, 'Merge into it') : null;
  if (mergeBtn) mergeBtn.addEventListener('click', () => act(mergeBtn, async () => {
    const r = await api('POST', '/api/knowledge/review/group', { items: [it.ref, mergeSel.value], action: 'merge', keep: mergeSel.value });
    rvAfter(it.ref);
    toast(`${it.ref} merged into ${mergeSel.value}: both sources kept`, r && r.id ? () => api('POST', `/api/knowledge/combines/${r.id}/undo`, {}).then(() => { toast('Undone'); refresh(); }) : undefined);
  }));
  return [
    h('div', { class: 'rv-lab' }, h('label', { for: `rvt-${it.ref}` }, base ? 'Proposed text (changes a fact)' : 'Proposed text'), h('span', { class: 'small muted' }, 'edit it in place (', h('kbd', {}, 'e'), ')')),
    Object.assign(ta, { id: `rvt-${it.ref}` }), label, diffBox,
    f.similar.length ? h('div', { class: 'rv-dups', 'data-similar': f.similar.length }, f.similar.map((x) => h('div', { class: 'fix', 'data-dup': x.id }, h('b', {}, `Possible duplicate F${x.id}: `), x.text))) : null,
    rvDraftLine(it, d),
    h('div', { class: 'rv-acts' }, acc, rb, h('label', { class: 'rv-move' }, h('span', { class: 'small muted' }, 'Node'), where), mergeSel ? h('span', { class: 'rv-move' }, mergeSel, mergeBtn) : null),
    rej,
  ];
}
/** A learned node or link: its title (a node's can be edited), Accept, Reject with a reason. */
function rvLearnedDetail(it, d) {
  const x = it.learned;
  const ta = x.kind === 'node' ? h('input', { type: 'text', class: 'rv-text', value: x.title, 'data-rv-text': it.ref, 'aria-label': 'Its name' }) : null;
  const acc = h('button', { type: 'button', class: 'btn pri', 'data-rv-accept': it.ref }, 'Accept');
  acc.addEventListener('click', () => act(acc, async () => { await api('POST', `/api/knowledge/review/${it.ref}`, { action: 'accept', ...(ta && ta.value.trim() !== x.title ? { fields: { title: ta.value.trim() } } : {}) }); rvAfter(it.ref); }, `${it.ref} accepted: it is in the tree`));
  const rej = rvRejectBox(it, async (reason) => { await api('POST', `/api/knowledge/review/${it.ref}`, { action: 'reject', ...(reason ? { reason } : {}) }); rvAfter(it.ref); toast(`${it.ref} rejected: kept in the history`); });
  const rb = h('button', { type: 'button', class: 'btn', 'data-rv-reject': it.ref, onclick: () => { rej.hidden = !rej.hidden; if (!rej.hidden) rej.querySelector('[data-rv-reason]').focus(); } }, 'Reject…');
  return [
    h('div', { class: 'rv-lab' }, h('b', {}, x.kind === 'edge' ? 'A link the learn step found' : `A ${KIND_LABEL[x.type] || x.type} the learn step found`)),
    ta || h('div', { class: 'rv-quote' }, learnedWhat(x)), rvDraftLine(it, d), h('div', { class: 'rv-acts' }, acc, rb), rej,
  ];
}
/** The vacuum's archive suggestion: the fact, why, Archive it or keep it (kept until the next check). */
function rvArchiveDetail(it) {
  const r = it.ref.slice(2);
  if (!rvArch.has(r)) api('GET', `/api/knowledge/facts/${r.slice(1)}/history`).then((hs) => { const list = Array.isArray(hs) ? hs : hs.history || []; const last = list[list.length - 1]; rvArch.set(r, last && last.text ? last.text : r); if (rvSelected() === it.ref) rvDraw(); }).catch(() => rvArch.set(r, r));
  const arc = h('button', { type: 'button', class: 'btn pri', 'data-rv-archive': r }, 'Archive it');
  arc.addEventListener('click', () => act(arc, async () => { await api('POST', `/api/knowledge/facts/${r.slice(1)}`, { action: 'retire' }); rvAfter(it.ref); }, `${r} archived: kept in the history, no step gets it`));
  const keep = h('button', { type: 'button', class: 'btn', 'data-rv-keep': r, onclick: () => { const s = rvKept(); s.add(`${it.run.run}:${r}`); sessionStorage.setItem(rvKeptKey, JSON.stringify([...s])); rvAfter(it.ref); rvDraw(); toast(`${r} kept: the next check may suggest it again`); } }, 'Keep it');
  return [h('div', { class: 'rv-lab' }, h('b', {}, `The vacuum would archive ${r}`)), h('div', { class: 'rv-quote', 'data-rv-arch-text': r }, rvArch.get(r) || '…'), h('p', { class: 'small muted' }, it.action.why), h('div', { class: 'rv-acts' }, arc, keep)];
}
/** The right side: one item, or the vacuum. */
function rvDetail(it, d, gone) {
  if (!it) return h('section', { class: 'rv-item rv-none', 'data-rv-item': '' }, d.items.length ? h('div', { class: 'empty' }, gone ? `${gone} is no longer waiting.` : 'Pick an item from the list (All).')
    : [h('div', { class: 'empty rv-empty', 'data-review-empty': '' }, h('b', {}, 'Nothing to review'), h('p', { class: 'muted' }, 'Every proposal is decided. New ones come from tasks, chats, imports and the learn step.')), rvLastLine()]);
  const back = null;
  if (it === 'vacuum') return h('section', { class: 'rv-item', 'data-rv-item': 'vacuum' }, back, d.vac ? vacuumPanel(d.vac) : h('p', { class: 'muted' }, 'The vacuum is not set up in this install.'));
  const calm = (it.type === 'fact' && !it.toFill) || it.type === 'learned' || it.type === 'second';
  const body = it.type === 'fact' ? (it.toFill ? [factRow(it.fact, { suggestions: d.sugg, ai: d.ai })] : rvCalmFact(it, d)) : it.type === 'learned' ? rvCalmLearned(it, d) : it.type === 'second' ? rvCalmSecond(it) : it.type === 'group' ? [dupCard(it.group)] : rvArchiveDetail(it);
  if (calm) return h('section', { class: 'rv-item rv-calm', 'data-rv-item': it.ref, 'data-kind': it.kind, 'aria-label': `Item ${it.ref}`, ...(rvSelected() && !gone ? { 'data-quick-focus': '' } : {}) },
    gone ? h('p', { class: 'small muted', 'data-rv-gone': gone }, `${gone} is no longer waiting; the next one is open.`) : null, body,
    h('p', { class: 'rv-hint small muted' }, ...(it.type === 'second' ? [h('kbd', {}, 'K'), ' keep my decision · ', it.card.suggest ? [h('kbd', {}, 'F'), ' apply correction · '] : null, h('kbd', {}, 'D'), ' discuss · ', h('kbd', {}, 'C'), ' check again · ']
      : [h('kbd', {}, 'K'), ' keep · ', h('kbd', {}, 'F'), ' fix wording · ', h('kbd', {}, 'D'), ' drop · ']), h('kbd', {}, '←'), ' ', h('kbd', {}, '→'), ' previous, next'));
  // (data-quick-focus: the item an address named, as Quick answers' Edit… opens it)
  return h('section', { class: 'rv-item', 'data-rv-item': it.ref, 'data-kind': it.kind, 'aria-label': `Item ${it.ref}`, ...(rvSelected() && !gone ? { 'data-quick-focus': '' } : {}) },
    back, gone ? h('p', { class: 'small muted', 'data-rv-gone': gone }, `${gone} is no longer waiting; the next one is open.`) : null,
    rvHead(it), rvCrumb(it, d.nodes), body,
    h('div', { class: 'rv-sh' }, h('h3', {}, 'Evidence')), rvEvidence(it, d),
    rvSide(it, d));
}

// ---------------------------------------------------------------- the calm desk: one item at a time (owner 2026-12-22)
/** The last decision made here (kept in this browser): what an empty desk says it ended with. */
const RV_LAST = 'dop-rv-last';
function rvRemember(ref, what, verb) { try { localStorage.setItem(RV_LAST, JSON.stringify({ ref, what: String(what || '').slice(0, 140), verb, at: Date.now() })); } catch { /* none */ } }
function rvLastLine() {
  let x = null;
  try { x = JSON.parse(localStorage.getItem(RV_LAST) || 'null'); } catch { x = null; }
  return x ? h('p', { class: 'muted', 'data-rv-last': x.ref }, `Last reviewed: ${x.ref} ${x.verb} · ${ago(x.at)}`, x.what ? h('span', { class: 'rv-last-what' }, ` · ${x.what}`) : null) : null;
}
/** Why dop thinks so: the first two evidence lines; "more" folds the rest. */
function rvWhy(it, d) {
  const ev = rvEvidence(it, d);
  const rows = ev.tagName === 'UL' ? [...ev.children] : [];
  if (rows.length <= 2) return h('div', { class: 'rv-why-box', 'data-rv-why-box': String(rows.length) }, ev);
  const first = h('ul', { class: 'rv-ev', 'data-rv-evidence': String(rows.length) }, rows.slice(0, 2));
  const rest = h('details', { class: 'rv-ev-more', 'data-rv-ev-more': String(rows.length - 2) }, h('summary', {}, `more (${rows.length - 2})`), h('ul', { class: 'rv-ev' }, rows.slice(2)));
  return h('div', { class: 'rv-why-box', 'data-rv-why-box': String(rows.length) }, first, rest);
}
/** A disagreement about a decision already made: what was decided, why the second opinion disagrees,
 * and Keep my decision · Apply correction · Discuss on the same keys (K / F / D). */
function rvCalmSecond(it) {
  const c = it.card;
  const what = `“${c.decided}: ${c.question}”`;
  const post = (action) => api('POST', '/api/knowledge/quick/second/act', { decision: c.decision, action });
  const done = (verb) => { if (window.dopAuto && window.dopAuto.forget) window.dopAuto.forget(); rvRemember(it.ref, what, verb); rvAfter(it.ref); };
  // 2 of 3 agree to apply (the arbiter, surely): the correction is the main button
  const two = !!(c.suggest && c.arbiter && c.arbiter.at >= c.at && c.arbiter.side === 'second' && c.arbiter.confidence >= 0.75);
  const keep = h('button', { type: 'button', class: `btn ${two ? '' : 'pri '}rv-big`, 'data-rv-act': 'keep', 'data-so-desk-keep': c.decision, title: 'Keep the decision as it was made (K)' }, 'Keep my decision');
  keep.addEventListener('click', () => act(keep, async () => { await post('keep'); done('kept as decided'); }, 'Kept as decided'));
  const fix = c.suggest ? h('button', { type: 'button', class: `btn ${two ? 'pri ' : ''}rv-big`, 'data-rv-act': 'fix', 'data-so-desk-correct': c.decision, title: `${c.suggestLabel ? `It would answer: ${c.suggestLabel}. ` : ''}Undo the decision, then its answer (F)` }, 'Apply correction') : null;
  if (fix) fix.addEventListener('click', () => act(fix, async () => {
    const r = await post('correct'); done('corrected');
    setTimeout(() => toast('Corrected', async () => { await api('POST', '/api/knowledge/quick/undo', { batch: r.batch }).catch((e) => toast(e.message)); refresh(); }), 0);
  }));
  const talk = h('button', { type: 'button', class: 'btn rv-big', 'data-rv-act': 'drop', 'data-so-desk-discuss': c.decision, title: 'Talk it over in the chat (D)' }, 'Discuss');
  talk.addEventListener('click', () => { if (window.dopAuto && window.dopAuto.discuss) window.dopAuto.discuss(c); });
  return [h('p', { class: 'rv-say', 'data-rv-say': it.ref }, h('span', { class: 'rv-say-k' }, `Decided by ${c.decidedBy} · ${ago(c.decidedAt)}`), `dop's second opinion disagrees with ${what}`),
    h('p', { class: 'rv-so-why', 'data-rv-so-why': '', title: c.reason }, c.reason),
    window.dopAuto && window.dopAuto.arbiterBadge && window.dopAuto.arbiterBadge(c) ? h('p', { class: 'rv-arb' }, window.dopAuto.arbiterBadge(c), h('span', { class: 'muted small' }, ` ${c.arbiter.reason}`)) : null,
    h('div', { class: 'rv-three', role: 'group', 'aria-label': 'Decide' }, keep, fix, talk, window.dopAuto && window.dopAuto.recheckBtn ? window.dopAuto.recheckBtn(c, { cls: 'btn ghost rv-big' }) : null, window.dopAuto && window.dopAuto.arbiterBtn ? window.dopAuto.arbiterBtn(c, { cls: 'btn ghost rv-big' }) : null, window.dopAuto && window.dopAuto.checkedLine ? window.dopAuto.checkedLine(c) : null),
    h('details', { class: 'rv-details', 'data-rv-details': it.ref }, h('summary', {}, 'Details'),
      h('div', { class: 'rv-details-b' }, c.suggestLabel ? h('p', {}, h('b', {}, 'It would answer: '), c.suggestLabel) : null,
        c.evidence && c.evidence.length ? h('p', { class: 'small' }, 'Evidence: ', c.evidence.map((e) => (e.link ? h('a', { href: e.link, style: 'margin-right:8px' }, e.label) : h('span', { style: 'margin-right:8px' }, e.label)))) : null,
        h('p', { class: 'small muted' }, `${Math.round((c.score || 0) * 100)}% sure${c.model ? ` · ${c.model}` : ''}${c.state === 'discuss' ? ' · being discussed' : ''}`)))];
}
/** The second opinion's open disagreement about this item, as one amber line (nothing when it agrees). */
function rvSecond(it, d) { return window.dopAuto && window.dopAuto.disagreeLine ? window.dopAuto.disagreeLine(d.sv, it.ref) : null; }
/** Keep · Fix wording · Drop, the same three for every fact, node and link (K / F / D). */
function rvThree(it, o) {
  const keep = h('button', { type: 'button', class: 'btn pri rv-big', 'data-rv-act': 'keep', 'data-rv-accept': it.ref, title: 'Keep it as it is (K)' }, 'Keep');
  keep.addEventListener('click', () => act(keep, async () => { await o.keep(); rvRemember(it.ref, o.what, 'kept'); rvAfter(it.ref); }, `${it.ref} kept: the next tasks get it`));
  const fix = o.fix ? h('button', { type: 'button', class: 'btn rv-big', 'data-rv-act': 'fix', 'data-rv-fix': it.ref, title: 'Change the words, then keep it (F)' }, 'Fix wording') : null;
  const drop = h('button', { type: 'button', class: 'btn rv-big', 'data-rv-act': 'drop', 'data-rv-drop': it.ref, title: 'Drop it: kept in the history, no task gets it (D)' }, 'Drop');
  drop.addEventListener('click', () => act(drop, async () => { await api('POST', `/api/knowledge/review/${it.ref}`, { action: 'reject' }); rvRemember(it.ref, o.what, 'dropped'); rvAfter(it.ref); }, `${it.ref} dropped: kept in the history`));
  let box = null;
  if (fix) {
    const ta = h('textarea', { rows: Math.min(6, Math.max(2, Math.ceil(o.start.length / 80))), class: 'rv-text', 'data-rv-text': it.ref, 'aria-label': 'The words, as they will be kept' }, o.start);
    const diff = h('div', { class: 'kmerge', 'data-rv-diff': '', hidden: '' });
    const show = () => { const ch = ta.value.trim() !== o.what.trim(); diff.hidden = !ch; if (ch) diff.replaceChildren(...mergeDiff(o.what, ta.value)); };
    ta.addEventListener('input', show); show();
    const save = h('button', { type: 'button', class: 'btn pri', 'data-rv-save': it.ref }, 'Save and keep');
    save.addEventListener('click', () => act(save, async () => { await o.fix(ta.value.trim()); rvRemember(it.ref, ta.value.trim(), 'fixed and kept'); rvAfter(it.ref); }, `${it.ref} kept with your words`));
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save.click(); } else if (e.key === 'Escape') { box.hidden = true; fix.focus(); } });
    box = h('div', { class: 'rv-fix', 'data-rv-fix-box': it.ref, hidden: '' }, ta, diff, h('div', { class: 'row' }, save, h('button', { type: 'button', class: 'btn ghost', onclick: () => { box.hidden = true; } }, 'Cancel'), h('span', { class: 'small muted' }, 'Ctrl+Enter saves')));
    fix.addEventListener('click', () => { box.hidden = !box.hidden; if (!box.hidden) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } });
  }
  return [h('div', { class: 'rv-three', role: 'group', 'aria-label': 'Decide' }, keep, fix, drop), box];
}
/** Everything else about an item, folded and closed: scores, the draft, duplicates, moving, merging, a reason, the node's facts and tasks. */
function rvDetailsFold(it, d, parts) {
  return h('details', { class: 'rv-details', 'data-rv-details': it.ref }, h('summary', {}, 'Details'),
    h('div', { class: 'rv-details-b' }, rvHead(it), parts, h('div', { class: 'rv-sh' }, h('h3', {}, 'All evidence')), rvEvidence(it, d), rvSide(it, d)));
}
/** A proposed fact, one at a time: the sentence, where it applies, why, and Keep · Fix wording · Drop. */
function rvCalmFact(it, d) {
  const f = it.fact, dr = it.draft;
  const drText = dr && dr.verdict !== 'reject' ? (dr.fields.find((x) => x.name === 'text' && x.status === 'filled' && x.value) || {}).value : undefined;
  const post = (fields) => api('POST', `/api/knowledge/review/${it.ref}`, { action: 'accept', fields: { text: f.text, where: f.node, ...fields } });
  const three = rvThree(it, { what: f.text, start: drText || f.text, keep: () => post({}), fix: (text) => post({ text }) });
  // in Details: what changes, dop's draft, possible duplicates, another node, merging, a reason to drop
  const base = f.replaces ? f.replacing : null;
  const opts = factNodes([...d.nodes.values()]);
  const where = h('select', { class: 'rv-sel', 'aria-label': 'Move to another node', 'data-rv-where': it.ref }, opts.map((o) => h('option', { value: o.id, ...(o.id === f.node ? { selected: '' } : {}) }, o.label)));
  const move = h('button', { type: 'button', class: 'btn', 'data-rv-move': it.ref }, 'Move and keep');
  move.addEventListener('click', () => act(move, async () => { await post({ where: where.value }); rvRemember(it.ref, f.text, 'moved and kept'); rvAfter(it.ref); }, `${it.ref} kept at its new place`));
  const cands = f.similar.map((x) => ({ ref: `F${x.id}`, text: x.text }));
  const info = rvInfo.get(f.node);
  if (info && info.v) for (const x of info.v.facts.items) if (`F${x.id}` !== it.ref && !cands.some((c) => c.ref === `F${x.id}`)) cands.push({ ref: `F${x.id}`, text: x.text });
  const mergeSel = cands.length ? h('select', { class: 'rv-sel', 'aria-label': 'Merge with', 'data-rv-merge-with': it.ref }, cands.map((c) => h('option', { value: c.ref }, `${c.ref} ${c.text.length > 60 ? `${c.text.slice(0, 60)}…` : c.text}`))) : null;
  const mergeBtn = mergeSel ? h('button', { type: 'button', class: 'btn', 'data-rv-merge': it.ref }, 'Merge into it') : null;
  if (mergeBtn) mergeBtn.addEventListener('click', () => act(mergeBtn, async () => {
    const r = await api('POST', '/api/knowledge/review/group', { items: [it.ref, mergeSel.value], action: 'merge', keep: mergeSel.value });
    rvRemember(it.ref, f.text, `merged into ${mergeSel.value}`); rvAfter(it.ref);
    toast(`${it.ref} merged into ${mergeSel.value}: both sources kept`, r && r.id ? () => api('POST', `/api/knowledge/combines/${r.id}/undo`, {}).then(() => { toast('Undone'); refresh(); }) : undefined);
  }));
  const rej = rvRejectBox(it, async (reason) => { await api('POST', `/api/knowledge/review/${it.ref}`, { action: 'reject', ...(reason ? { reason } : {}) }); rvRemember(it.ref, f.text, 'dropped'); rvAfter(it.ref); toast(`${it.ref} dropped${reason ? ` (${reason})` : ''}: kept in the history`); }, 'Drop');
  rej.hidden = false;
  const fold = rvDetailsFold(it, d, [
    base ? [h('div', { class: 'small muted' }, `Changes F${f.replaces} (green: added, struck: dropped):`), h('div', { class: 'kmerge', 'data-rv-replaces-diff': '' }, mergeDiff(base, f.text))] : null,
    drText && drText.trim() !== f.text.trim() ? [h('div', { class: 'small muted', 'data-rv-diff-label': '' }, 'dop’s draft against what was proposed (Fix wording starts from it):'), h('div', { class: 'kmerge', 'data-rv-draft-diff': '' }, mergeDiff(f.text, drText))] : null,
    rvDraftLine(it, d),
    f.similar.length ? h('div', { class: 'rv-dups', 'data-similar': f.similar.length }, f.similar.map((x) => h('div', { class: 'fix', 'data-dup': x.id }, h('b', {}, `Possible duplicate F${x.id}: `), x.text))) : null,
    h('div', { class: 'rv-acts' }, h('label', { class: 'rv-move' }, h('span', { class: 'small muted' }, 'Node'), where), move, mergeSel ? h('span', { class: 'rv-move' }, mergeSel, mergeBtn) : null),
    h('div', { class: 'small muted' }, 'Drop with a reason:'), rej,
  ]);
  return [h('p', { class: 'rv-say', 'data-rv-say': it.ref }, f.text), rvCrumb(it, d.nodes), rvWhy(it, d), rvSecond(it, d), three, fold];
}
/** A learned node or link, the same way: what it is, where, why, Keep · Fix wording (a node's name) · Drop. */
function rvCalmLearned(it, d) {
  const x = it.learned;
  const what = x.kind === 'node' ? x.title : learnedWhat(x);
  const post = (fields) => api('POST', `/api/knowledge/review/${it.ref}`, { action: 'accept', ...(fields ? { fields } : {}) });
  const three = rvThree(it, { what, start: what, keep: () => post(null), fix: x.kind === 'node' ? (title) => post({ title }) : null });
  const rej = rvRejectBox(it, async (reason) => { await api('POST', `/api/knowledge/review/${it.ref}`, { action: 'reject', ...(reason ? { reason } : {}) }); rvRemember(it.ref, what, 'dropped'); rvAfter(it.ref); toast(`${it.ref} dropped: kept in the history`); }, 'Drop');
  rej.hidden = false;
  const kindWord = x.kind === 'edge' ? 'A link' : `A ${(KIND_LABEL[x.type] || x.type).toLowerCase()}`;
  return [h('p', { class: 'rv-say', 'data-rv-say': it.ref }, h('span', { class: 'rv-say-k' }, `${kindWord} the learn step found: `), what), rvCrumb(it, d.nodes), rvWhy(it, d), rvSecond(it, d), three,
    rvDetailsFold(it, d, [rvDraftLine(it, d), h('div', { class: 'small muted' }, 'Drop with a reason:'), rej])];
}
/** The slim counter on top: "3 of 7", Previous and Next, and "All 7" that opens the list. */
function rvCounter(ordered, selRef, n) {
  const d0n = n;
  const refs = ordered.map((x) => x.ref);
  const i = refs.indexOf(selRef);
  const at = i < 0 ? 0 : i + 1;
  const prev = i > 0 ? refs[i - 1] : '', next = i >= 0 && i < refs.length - 1 ? refs[i + 1] : '';
  const go = (ref) => (e) => { e.preventDefault(); if (ref) rvMove(ref); };
  // an empty desk says so in its card; All 0 still opens the drawer (the last batches and their Undo live there)
  if (!refs.length && !n) return h('div', { class: 'rv-count', 'data-rv-count': '0/0' }, h('b', { 'data-rv-pos': '' }, 'Nothing to review'),
    h('button', { type: 'button', class: 'btn small', 'data-rv-all': '0', 'aria-expanded': String(rvDrawerOpen), onclick: () => rvDrawer(!rvDrawerOpen) }, 'All 0'));
  return h('div', { class: 'rv-count', 'data-rv-count': `${at}/${refs.length}`, title: `${d0n} to review: ${TO_REVIEW_MEANS}` },
    h('b', { 'data-rv-pos': '' }, refs.length ? `${at} of ${refs.length}` : 'Nothing to review'),
    h('a', { href: prev ? rvHref(prev) : '#', class: `btn small${prev ? '' : ' off'}`, 'data-rv-prev': prev, 'aria-disabled': prev ? null : 'true', onclick: go(prev), title: 'Previous (←)' }, '← Previous'),
    h('a', { href: next ? rvHref(next) : '#', class: `btn small${next ? '' : ' off'}`, 'data-rv-next': next, 'aria-disabled': next ? null : 'true', onclick: go(next), title: 'Next (→)' }, 'Next →'),
    h('button', { type: 'button', class: 'btn small', 'data-rv-all': String(n), 'aria-expanded': String(rvDrawerOpen), onclick: () => rvDrawer(!rvDrawerOpen) }, `All ${n}`));
}
function rvDrawer(open) {
  rvDrawerOpen = open;
  const dr = document.querySelector('[data-rv-drawer]');
  if (dr) dr.hidden = !open;
  document.querySelector('[data-rv-all]')?.setAttribute('aria-expanded', String(open));
  if (open) { const s = dr && dr.querySelector('[data-rv-row].on a, [data-rv-search]'); s?.focus(); }
}
/** Loads what the desk shows (or takes what it loaded a moment ago) and draws it. */
async function viewReviewDesk() {
  // the tab's number is the list's (Knowledge → To review), the same here
  await loadKnowledgeCount();
  if (!rvData || live || Date.now() - rvData.at > 20_000) {
    const [list, v, sugg, ai, learned, rv, vac, sv] = await Promise.all([api('GET', '/api/knowledge/proposals'), api('GET', '/api/knowledge'), api('GET', '/api/knowledge/suggestions').catch(() => null), api('GET', '/api/knowledge/suggest').catch(() => null), api('GET', '/api/knowledge/learned').catch(() => null), api('GET', '/api/knowledge/review').catch(() => null), api('GET', '/api/knowledge/vacuum').catch(() => null), api('GET', '/api/knowledge/quick/second').catch(() => null),
      window.dopAuto && window.dopAuto.ready ? window.dopAuto.ready().catch(() => null) : null]);
    const d = { list, v, sugg, ai, rv, vac, sv, graph: learned ? learned.review.filter((x) => x.kind !== 'fact') : [], nodes: new Map(v.nodes.map((n) => [n.id, n])) };
    d.items = rvItems(d);
    rvData = { at: Date.now(), d };
  }
  rvDraw();
  const d = rvData.d;
  if ((d.rv && d.rv.fill && d.rv.fill.running) || (d.vac && d.vac.running)) setTimeout(() => { if (/^#knowledge\/review\/details/.test(location.hash)) refresh(true); }, 2500);
}
function rvDraw() {
  if (!rvData || !/^#knowledge\/review\/details/.test(location.hash)) return;
  const d = rvData.d;
  const f = rvFilters();
  d.items = rvItems(d);
  const shown = d.items.filter((it) => rvMatch(it, f, d.nodes));
  const ordered = rvGroups(shown, f, d.nodes).flatMap((g) => (rvFolds().has(`${f.g}:${g.key}`) ? [] : g.items));
  const want = rvSelected();
  const wide = matchMedia('(min-width: 761px)').matches;
  let it = want === 'vacuum' ? 'vacuum' : rvFind(d.items, want);
  const gone = want && !it ? want : '';
  if (!it) it = ordered[0] || shown[0] || null;
  const selRef = it === 'vacuum' ? 'vacuum' : it ? it.ref : '';
  // the desk's own count is "All N" (snoozed ones too); the tab shows the one number, the list's
  const waiting = knowledgeCount;
  const blanks = d.list.filter((x) => TO_FILL.test(x.text));
  const st = d.rv && d.rv.state;
  const without = d.rv ? d.rv.items.filter((x) => !x.draft).length : 0;
  const fill = st ? h('button', { type: 'button', class: 'btn', 'data-review-fill': '', ...(st.on && without && !(d.rv.fill && d.rv.fill.running) ? {} : { disabled: '' }), title: st.on ? `dop drafts every item and looks for duplicates with ${st.model}: about $${(st.usdPerItem / 4).toFixed(3)} an item, at most $${st.runUsd.toFixed(2)} a run. It never saves on its own: you accept.` : `Drafts are off: ${st.why}` }, d.rv.fill && d.rv.fill.running ? `Drafting… ${d.rv.fill.done}/${d.rv.fill.total}` : `✨ Draft all (${without})`) : null;
  if (fill) fill.addEventListener('click', () => act(fill, () => api('POST', '/api/knowledge/review/fill', {}), 'dop drafts them one by one: the list fills in as they come'));
  const fr = d.rv && d.rv.fill;
  const state = fr ? h('span', { class: 'small muted', 'data-review-fill-state': fr.running ? 'running' : 'done' }, fr.running ? `Drafting ${fr.done} of ${fr.total} · $${fr.spent.toFixed(3)} so far` : `Last Draft all: ${fr.drafted} drafted, ${fr.groups} duplicate groups, $${fr.spent.toFixed(3)}${fr.stopped ? ` · stopped: ${fr.stopped}` : ''}`) : null;
  const budget = st ? h('span', { class: 'small muted rv-spend', 'data-review-budget': '', title: 'model spend on drafts and duplicate checks today, of the daily budget' }, `AI today $${st.spentToday.toFixed(3)} of $${st.usdPerDay}`) : null;
  const blanksBtn = blanks.length > 1 ? h('a', { class: 'btn', href: '#knowledge/review/all', 'data-fill-all': 'on', title: 'every starter fact as a sentence with blanks; Tab from blank to blank' }, `Fill blanks (${blanks.length})`) : null;
  const ai = d.ai;
  const suggestAll = blanks.length && ai ? h('a', { class: 'btn', href: '#knowledge/review/all', 'data-suggest-all-open': '', ...(ai.on ? {} : { 'aria-disabled': 'true', title: `Suggest with AI is off: ${ai.why}` }),
    onclick: (e) => { if (!ai.on) { e.preventDefault(); toast(`Suggest with AI is off: ${ai.why}`); return; } suggestOnOpen = true; } }, `✨ Suggest all (${blanks.length})`) : null;
  const undo = d.rv ? d.rv.combines.filter((c) => !c.undone).slice(0, 3).map((c) => {
    const b = h('button', { type: 'button', class: 'btn small', 'data-combine-undo': c.id }, 'Undo');
    b.addEventListener('click', () => act(b, () => api('POST', `/api/knowledge/combines/${c.id}/undo`, {}), 'Undone: as it was before'));
    return h('span', { class: 'rv-undo small', 'data-combine': c.id }, h('span', { class: 'muted' }, `${c.action === 'merge' ? 'Merged' : 'Kept'} ${c.keep} ${c.action === 'merge' ? '←' : 'over'} ${c.items.join(', ')} · ${c.by} · ${ago(c.at)}`), b);
  }) : [];
  const pick = factNodes(d.v.nodes);
  const add = pick.length ? h('details', { class: 'rv-add', 'data-rv-add': '' }, h('summary', {}, 'Add a fact yourself'), factForm(pick, it && it !== 'vacuum' && it.node ? it.node : companyNode(d.v.nodes)), quickHint()) : null;
  const qWas = document.querySelector('[data-rv-queue]')?.scrollTop || 0;
  const n = shown.length;
  // Draft all, Fill blanks and Suggest all: one ✨ menu (they cost model time; the person reaches for them now and then)
  const aiItems = [fill, blanksBtn, suggestAll].filter(Boolean);
  const aiMenu = aiItems.length ? h('details', { class: 'rv-ai', 'data-rv-ai': '' }, h('summary', { class: 'btn', title: 'Draft every item, fill blanks, suggest with AI' }, '✨ AI ▾'), h('div', { class: 'rv-ai-menu', role: 'menu' }, aiItems)) : null;
  const drawer = h('aside', { class: 'rv-drawer', 'data-rv-drawer': '', 'aria-label': 'Everything to review', ...(rvDrawerOpen ? {} : { hidden: '' }) },
    h('div', { class: 'rv-drawer-h' }, h('b', {}, `All ${n}`), h('button', { type: 'button', class: 'btn small ghost', 'data-rv-close': '', onclick: () => rvDrawer(false) }, 'Close')),
    h('div', { class: 'rv-top', 'data-rv-top': '' }, window.dopAuto ? window.dopAuto.slot() : null, aiMenu, state, undo.length ? h('span', { 'data-combines': '' }, undo) : null, budget),
    rvToolbar(d, f), rvQueue(d, shown, selRef, f), add);
  const desk = h('div', { class: 'rvd rv-one', 'data-review-desk': '', 'data-blk': 'review-desk' }, rvDetail(it, d, gone));
  shell([knowledgeTabs('review', waiting),
    h('div', { class: 'rv-bar-top' }, reviewModes('details'), rvCounter(ordered, selRef, n)),
    afterSlot(), drawer, desk]);
  rvBulkBar();
  if (rvRefocus) { const s = document.querySelector('[data-rv-search]'); if (s) { s.focus(); try { s.setSelectionRange(rvRefocus[0], rvRefocus[1]); } catch { /* none */ } } rvRefocus = null; }
  // the queue stays where it was scrolled (a selection or a filter draws the desk anew)
  const qNow = document.querySelector('[data-rv-queue]');
  if (qNow && qWas && !nav.restoring()) qNow.scrollTop = qWas;
  const row = selRef && document.querySelector(`[data-rv-row="${CSS.escape(selRef)}"]`);
  if (row && !nav.restoring() && !live) { const q = row.closest('[data-rv-queue]'); const r = row.getBoundingClientRect(), qr = q.getBoundingClientRect(); if (r.top < qr.top || r.bottom > qr.bottom) row.scrollIntoView({ block: 'nearest' }); }
  bindDeskKeys();
}
/** j / k move in the queue, x selects, a accepts, e edits, r rejects (with a reason), / searches. */
let deskKeys = null;
function bindDeskKeys() {
  if (deskKeys) return;
  deskKeys = (e) => {
    if (!/^#knowledge\/review\/details/.test(location.hash)) { document.removeEventListener('keydown', deskKeys); deskKeys = null; return; }
    if (e.key === 'Escape' && rvDrawerOpen && !document.activeElement?.closest?.('[data-rv-fix-box]')) { e.preventDefault(); rvDrawer(false); document.querySelector('[data-rv-all]')?.focus(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName) || document.activeElement?.closest?.('.dd') || document.activeElement?.isContentEditable) return;
    const rows = [...document.querySelectorAll('[data-rv-row]')];
    const cur = document.querySelector('[data-rv-item]')?.getAttribute('data-rv-item') || '';
    const i = rows.findIndex((r) => r.dataset.rvRow === cur);
    const item = document.querySelector('[data-rv-item]');
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (k === 'Escape' && rvDrawerOpen) { e.preventDefault(); rvDrawer(false); return; }
    if (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'n' || k === 'p' || k === 'j') {
      e.preventDefault();
      const n = rows.filter((r) => r.dataset.rvRow !== 'vacuum')[Math.max(0, i < 0 ? 0 : rows.filter((r) => r.dataset.rvRow !== 'vacuum').findIndex((r) => r.dataset.rvRow === cur) + (k === 'ArrowLeft' || k === 'p' ? -1 : 1))];
      if (n) rvMove(n.dataset.rvRow);
    } else if (k === 'x' && cur) { e.preventDefault(); const c = document.querySelector(`[data-review-select="${CSS.escape(cur)}"]`); if (c) { c.checked = !c.checked; c.dispatchEvent(new Event('change')); } }
    else if (k === 'k' && item) { e.preventDefault(); item.querySelector('[data-rv-act=keep],[data-rv-archive],[data-dup-merge],[data-fact-fill]:not([disabled])')?.click(); }
    else if (k === 'c' && item && item.querySelector('[data-so-recheck]')) { e.preventDefault(); item.querySelector('[data-so-recheck]:not([disabled])')?.click(); }
    else if (k === 'd' && item) { e.preventDefault(); item.querySelector('[data-rv-act=drop],[data-rv-keep],[data-fact-reject]')?.click(); }
    else if (k === 'f' && item) { const t = item.querySelector('[data-rv-act=fix],[data-blank],[data-dup-edit]'); if (t) { e.preventDefault(); if (t.matches('[data-blank]')) t.focus(); else t.click(); } }
    else if (k === '/') { e.preventDefault(); rvDrawer(true); document.querySelector('[data-rv-search]')?.focus(); }
  };
  document.addEventListener('keydown', deskKeys);
}
async function viewKnowledgeReview(all) {
  if (!all) return viewReviewDesk();
  const [list, v, sugg, ai] = await Promise.all([api('GET', '/api/knowledge/proposals'), api('GET', '/api/knowledge'), api('GET', '/api/knowledge/suggestions').catch(() => null), api('GET', '/api/knowledge/suggest').catch(() => null)]);
  await loadKnowledgeCount();
  const blanks = list.filter((f) => TO_FILL.test(f.text));
  const pick = factNodes(v.nodes);
  const quick = pick.length ? [h('h2', { 'data-tone': 'green', 'data-blk': 'add-fact' }, 'Add a fact'), factForm(pick, companyNode(v.nodes)), quickHint()] : null;
  const fillAll = blanks.length > 1 ? h('a', { class: `btn${all ? '' : ' pri'}`, href: all ? '#knowledge/review/details' : '#knowledge/review/all', 'data-fill-all': all ? 'off' : 'on' }, all ? 'One by one' : `Fill all (${blanks.length})`) : null;
  // Suggest all: open Fill all and start Suggest with AI there at once (one run, its own budget)
  const suggestAll = !all && blanks.length && ai ? h('a', { class: 'btn', href: '#knowledge/review/all', 'data-suggest-all-open': '', ...(ai.on ? {} : { 'aria-disabled': 'true', title: `Suggest with AI is off: ${ai.why}` }),
    onclick: (e) => { if (!ai.on) { e.preventDefault(); toast(`Suggest with AI is off: ${ai.why}`); return; } suggestOnOpen = true; } }, `✨ Suggest all (${blanks.length})`) : null;
  // what a proposal and a starter fact are is in Help → Knowledge (owner 2026-12-30: no intro sentence)
  const intro = null;
  if (all && blanks.length) {
    shell([knowledgeTabs('review', knowledgeCount), intro, h('h2', { 'data-tone': 'amber', 'data-blk': 'fill-all' }, `Fill all (${blanks.length})`), fillAllList(blanks, sugg, fillAll, ai), quick]);
    // started once Fill all is on screen (a draw that gave way leaves the wish for the next one)
    const go = suggestOnOpen ? document.querySelector('[data-fill-all-list] [data-suggest-all]:not([disabled])') : null;
    if (go) { suggestOnOpen = false; go.click(); }
    return;
  }
  location.replace('#knowledge/review/details'); // nothing to fill: the desk
}
/** Fill all: every starter fact as a sentence with blanks, Tab from blank to blank, one button for all filled ones. */
function fillAllList(facts, sugg, back, ai) {
  const count = h('span', { class: 'kcount', 'data-fill-count': '', 'aria-live': 'polite' });
  const save = h('button', { class: 'btn pri', 'data-fill-save': '' }, 'Save and confirm all filled');
  const rows = facts.map((f) => {
    const s = fillSentence(f, { suggestions: sugg, onChange: () => paint(), onLast: () => {
      // Enter in the last blank of a fact: on to the next fact's first blank, or save at the end
      const k = rows.indexOf(row);
      const next = rows.slice(k + 1).find((r) => r.s.inputs.length);
      if (next) next.s.inputs[0].focus(); else save.click();
    } });
    const row = { f, s, el: h('div', { class: 'kfrow', 'data-fill-row': f.id }, h('div', { class: 'kfrow-h' }, h('span', { class: 'muted' }, `F${f.id} · ${f.where}`), aiFactButton(s, ai, true)), s.el, s.aiBox) };
    return row;
  });
  // Suggest with AI for every fact with an empty blank, one fact at a time: progress, cost, Cancel
  const aiRun = ai ? aiRunBar(rows, ai) : null;
  const done = () => rows.filter((r) => r.s.filled()).length;
  function paint() {
    const n = done();
    count.textContent = `${n} of ${rows.length} filled`;
    count.dataset.fillCount = `${n}/${rows.length}`;
    save.disabled = !n;
  }
  save.addEventListener('click', () => act(save, async () => {
    const ready = rows.filter((r) => r.s.filled());
    if (!ready.length) throw new Error('fill in a fact first');
    const r = await api('POST', '/api/knowledge/facts/fill', { items: ready.map((x) => ({ id: x.f.id, answers: x.s.answers() })) });
    for (const x of ready) if (r.confirmed.includes(x.f.id)) x.s.clear();
    if (r.skipped.length) return toast(`${many(r.confirmed.length, 'fact')} saved and confirmed; not saved: ${r.skipped.map((x) => `F${x.id} (${x.why})`).join(', ')}`);
    toast(`${many(r.confirmed.length, 'fact')} saved and confirmed${rows.length - ready.length ? `; ${rows.length - ready.length} left to fill` : ''}`);
  }));
  paint();
  return h('div', { class: 'card kfillall', 'data-fill-all-list': '' },
    h('div', { class: 'khint', 'data-fill-hint': '' }, 'Fill in the blanks, then Save and confirm. Tab moves to the next blank; facts left empty are skipped.'),
    aiRun, rows.map((r) => r.el),
    h('div', { class: 'row', style: 'margin-top:10px' }, save, count, back));
}
/** What the Suggest with AI run of Fill all says now: a Fill all drawn again while it runs shows it too. */
let aiRunSaid = null;
/** The Suggest with AI bar of Fill all: one run (its own budget), a fact at a time, "6 suggested, 4 not found", Cancel. */
function aiRunBar(rows, ai) {
  const go = h('button', { type: 'button', class: 'btn', 'data-suggest-all': '', title: ai.on ? `Values from what dop can read for this profile, each with its evidence; at most $${ai.perRunUsd.toFixed(2)} a run` : `Suggest with AI is off: ${ai.why}` }, '✨ Suggest with AI');
  const stop = h('button', { type: 'button', class: 'btn', 'data-suggest-cancel': '', hidden: '' }, 'Cancel');
  const prog = h('span', { class: 'muted small', 'data-ai-progress': '', 'aria-live': 'polite' }, ai.on ? `Suggests values for empty blanks from what dop can read here (settings, docs, repository files, recent tasks), with evidence. You check and confirm.` : `Off: ${ai.why}.`);
  if (!ai.on) go.disabled = true;
  if (aiRunSaid && aiRunSaid.end && Date.now() - aiRunSaid.end > 10_000) aiRunSaid = null; // an old run is not news
  if (aiRunSaid) { prog.textContent = aiRunSaid.text; prog.dataset.aiProgress = aiRunSaid.at; if (!aiRunSaid.end) go.disabled = true; }
  let run = null;
  stop.addEventListener('click', async () => {
    if (!run) return;
    run.cancelled = true;
    stop.disabled = true;
    try { await api('POST', `/api/knowledge/suggest/${run.id}/cancel`, {}); } catch { /* it stops on this side anyway */ }
  });
  go.addEventListener('click', async () => {
    const todo = rows.filter((r) => !r.s.filled());
    if (!todo.length) { toast('Every blank is filled in already'); return; }
    go.disabled = true;
    const card = go.closest('[data-fill-all-list]');
    card?.setAttribute('data-draft', ''); // the page does not redraw by itself while the run goes on
    const n = { done: 0, suggested: 0, low: 0, nf: 0, usd: 0, errors: 0 };
    let started;
    try { started = await api('POST', '/api/knowledge/suggest', { ids: todo.map((r) => r.f.id) }); } catch (e) { toast(e.message); go.disabled = false; card?.removeAttribute('data-draft'); return; }
    run = { id: started.run, cancelled: false };
    stop.hidden = false; stop.disabled = false;
    const total = started.ids.length;
    // the page may draw Fill all again while it runs (an address on its way, an action): every bar on screen says it
    const say = (end) => {
      aiRunSaid = { text: `${end ? `${end} ` : `Looking at ${many(total, 'fact')}… `}${n.done} of ${total} done: ${n.suggested} suggested, ${n.nf} not found${n.low ? `, ${n.low} unsure (not filled in)` : ''}${n.errors ? `, ${n.errors} failed` : ''} · $${n.usd.toFixed(4)} of $${started.capUsd.toFixed(2)}`, at: `${n.done}/${total}`, end: end ? Date.now() : 0 };
      for (const x of new Set([prog, ...document.querySelectorAll('[data-fill-all-list] [data-ai-progress]')])) { x.textContent = aiRunSaid.text; x.dataset.aiProgress = aiRunSaid.at; }
      for (const x of document.querySelectorAll('[data-fill-all-list] [data-suggest-all]')) if (x !== go) x.disabled = !end;
    };
    say();
    let end = 'Done.';
    for (const id of started.ids) {
      if (run.cancelled) { end = 'Cancelled.'; break; }
      const r = rows.find((x) => x.f.id === id);
      r.s.aiBox.replaceChildren(h('div', { class: 'kai nf' }, '✨ Looking…'));
      try {
        const res = await api('POST', `/api/knowledge/facts/${id}/suggest`, { run: run.id });
        if (run.cancelled && !res.costUsd) { r.s.aiBox.replaceChildren(); end = 'Cancelled.'; break; }
        aiShow(r.s, res, true);
        n.usd += res.costUsd;
        if (res.stopped) { end = `Stopped: ${res.stopped}.`; break; }
        n.done++;
        if (res.blanks.some((b) => b.status === 'suggested')) n.suggested++; else if (res.blanks.some((b) => b.status === 'low')) n.low++; else n.nf++;
      } catch (e) {
        r.s.aiBox.replaceChildren(h('div', { class: 'kai nf' }, `✨ ${e.message}`));
        n.done++; n.errors++;
        if (/kill switch|dry-run|budget|at most|stopped/.test(e.message)) { end = `Stopped: ${e.message}.`; break; }
      }
      say();
    }
    say(end);
    stop.hidden = true; go.disabled = false; run = null;
    card?.removeAttribute('data-draft');
  });
  return h('div', { class: 'kai-run', 'data-ai-run': '' }, go, stop, prog);
}
// ---------------------------------------------------------------- Connections → Repositories (SPEC §5.20.5)
/** Every repository dop reads: Connected, Code & repositories (owner 2026-12-30; a view of its own until then). */
const REPOS_HOME = '#connections?f=code';
/** The source the Knowledge bases tab shows (?source=), from the address. */
const kbSourceQ = () => new URLSearchParams(location.hash.split('?')[1] || '').get('source') || '';
let kbConnect = null;
/** The folder a person typed, as a path inside the repository ('' = the whole repository). */
function kbFolder(x) {
  const f = String(x || '').trim().replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '').replace(/\/+$/, '');
  if (f.split('/').some((p) => p === '..' || p === '.')) throw new Error('The folder is a path inside the repository, such as docs or handbook/teams');
  return f;
}
/** What one sign-in's token can see (the same list as Connections → Repositories → Add): { list, error }. */
async function kbConnectList(s) {
  try { return { list: (await api('GET', `/api/repositories/available?credential=${encodeURIComponent(s.credential)}`)).repos, error: '' }; } catch (e) { if (e.message === 'sign in') throw e; return { list: [], error: e.message }; }
}
const KB_GH_TYPES = ['github-token', 'github-app'];
/**
 * The sign-ins Connect a repository reads with, by host: each Gitea intake's (else each gitea-token credential), then
 * each GitHub credential (a token or a GitHub App). A component: Connections reuses it.
 */
function kbConnectSources(v, d) {
  const mine = (r) => !r.workspace || r.workspace === me.workspace;
  const gitea = v.connections.filter((c) => c.credential && (c.host || 'gitea') === 'gitea');
  const out = gitea.map((c) => ({ host: 'gitea', intake: c.name, shared: c.shared, credential: c.credential, label: gitea.length > 1 ? `${c.credential} (Intake ${c.name})` : c.credential }));
  if (!out.length) for (const r of d.rows) if (r.kind === 'Credential' && (d.spec(r) || {}).type === 'gitea-token' && mine(r)) out.push({ host: 'gitea', intake: '', credential: r.name, label: r.name });
  for (const r of d.rows) if (r.kind === 'Credential' && KB_GH_TYPES.includes((d.spec(r) || {}).type) && mine(r) && !out.some((x) => x.host === 'github' && x.credential === r.name)) {
    out.push({ host: 'github', credential: r.name, label: `${r.name}${(d.spec(r) || {}).type === 'github-app' ? ' (GitHub App)' : ''}` });
  }
  return out;
}
/** Connect a repository: every Gitea and GitHub sign-in dop has, and what each one sees. */
async function kbConnectOpen() {
  const [v, d] = await Promise.all([api('GET', '/api/repositories'), resourceData()]);
  const sources = kbConnectSources(v, d);
  const lists = await Promise.all(sources.map(kbConnectList));
  kbConnect = { sources, lists, repo: '', folder: '', waiting: null, have: v.repos.filter((x) => x.roles.includes('knowledge-base')).map((x) => `${x.host}:${x.repo.toLowerCase()}`) };
}
/** The options of the repository picker, grouped by sign-in with the host's icon; value → { at, repo }. */
function kbConnectOptions(st) {
  const by = new Map();
  const opts = [];
  st.sources.forEach((s, at) => {
    const group = `${REPO_HOSTS[s.host] || s.host} · ${s.label}`;
    for (const r of (st.lists[at] || {}).list || []) {
      // the bare name when it is the first of that name (what a person types), else the sign-in's index before it
      const value = by.has(r.repo) ? `${at}|${r.repo}` : r.repo;
      by.set(value, { at, repo: r.repo });
      const have = st.have.includes(`${s.host}:${r.repo.toLowerCase()}`);
      opts.push({ value, label: r.repo, group, groupIcon: () => kbHostIcon(s.host), ...(!r.allowed || have ? { disabled: true, hint: have ? 'already connected' : 'its sign-in may not read it' } : {}) });
    }
  });
  return { opts, by };
}
async function kbConnectSave(st) {
  if (!st.sources.length) throw new Error('dop has no Gitea or GitHub sign-in yet');
  const typed = st.repo.trim();
  const hit = kbConnectOptions(st).by.get(typed);
  const repo = hit ? hit.repo : typed;
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error('Pick a repository');
  // a typed name: the first sign-in (the only list there is when none lists anything)
  const s = st.sources[hit ? hit.at : 0];
  const folder = kbFolder(st.folder);
  const know = folder ? { include: [`${folder}/**/*.md`, `${folder}/**/*.markdown`] } : null;
  const out = await kbSaveRole(s, repo, know, `knowledge base ${repo}${folder ? ` (folder ${folder})` : ''}`);
  kbConnect = out && out.status === 'proposed' ? { ...st, repo, waiting: out.id } : null;
}
/** The small picker under Connect a repository: one repository of any sign-in, an optional folder, Save. A component. */
function kbConnectBox(st) {
  const close = h('button', { class: 'btn small', 'data-kb-connect-cancel': '', onclick: () => { kbConnect = null; viewKnowledgeKb(); } }, st.waiting ? 'OK' : 'Cancel');
  if (st.waiting) {
    return h('div', { class: 'card kb-connect', 'data-kb-connect-wait': String(st.waiting) }, h('b', {}, 'Saved: it waits for approval'),
      h('p', { class: 'small' }, `Change #${st.waiting} needs an approver. dop reads ${st.repo} as soon as it is approved.`), close);
  }
  const noGithub = !st.sources.some((s) => s.host === 'github');
  const ghLink = h('a', { class: 'small', href: '#connections/add/github', 'data-kb-connect-github': '' }, 'Connect GitHub');
  if (!st.sources.length) {
    return h('div', { class: 'card kb-connect', 'data-kb-connect-none': '' }, h('p', { class: 'small' }, 'dop cannot read a Gitea or GitHub repository yet. Connect one first, then come back here.'),
      h('div', { class: 'row' }, h('a', { class: 'btn small pri', href: '#connections/add/github', 'data-kb-connect-github': '' }, 'Connect GitHub'), h('a', { class: 'btn small', href: '#connections/add/gitea' }, 'Connect Gitea'), close));
  }
  const { opts } = kbConnectOptions(st);
  const errs = st.sources.map((s, i) => ((st.lists[i] || {}).error ? `${REPO_HOSTS[s.host]} ${s.label}: ${st.lists[i].error}` : '')).filter(Boolean);
  const repo = opts.length
    ? dd({ ariaLabel: 'Repository', value: st.repo, attrs: { 'data-kb-connect-repo': '' }, minWidth: 260, onChange: (x) => { st.repo = x; },
      options: [{ value: '', label: 'Pick a repository…' }, ...opts] })
    : h('input', { type: 'text', 'data-kb-connect-repo': '', placeholder: 'owner/name', value: st.repo, 'aria-label': 'Repository', oninput: (e) => { st.repo = e.target.value; } });
  const hosts = [...new Set(st.sources.map((s) => s.host))];
  const save = h('button', { class: 'btn pri small', 'data-kb-connect-save': '', onclick: (e) => act(e.currentTarget, () => kbConnectSave(st)) }, 'Save');
  return h('div', { class: 'card kb-connect', 'data-kb-connect-box': '', 'data-kb-connect-hosts': hosts.join(',') },
    h('div', { class: 'kb-fields' },
      h('label', { class: 'kb-field' }, h('span', { class: 'muted small' }, 'Repository'), repo),
      h('label', { class: 'kb-field' }, h('span', { class: 'muted small' }, 'Folder (optional)'),
        h('input', { type: 'text', 'data-kb-connect-folder': '', placeholder: 'the whole repository', value: st.folder, oninput: (e) => { st.folder = e.target.value; } }))),
    errs.length ? h('p', { class: 'why small', 'data-kb-connect-error': '' }, `Could not list the repositories (${errs.join('; ')}). Type its name instead.`)
      : !opts.length ? h('p', { class: 'muted small' }, 'The sign-in lists no repository. Type its name.') : null,
    noGithub ? h('p', { class: 'muted small', 'data-kb-connect-nogithub': '' }, 'Your knowledge is on GitHub? ', ghLink, ' first (a token or an App with Contents: read).') : null,
    h('div', { class: 'row' }, save, close));
}
/** One knowledge base on From git: its name, when it was last read, files taken and flagged, Read now. */
function kbMini(c) {
  const read = h('button', { class: 'btn small', 'data-kb-mini-read': c.name, onclick: (e) => act(e.currentTarget, async () => {
    const r = await api('POST', '/api/knowledge/kb/read', { source: c.name });
    toast(r.ok ? `Read ${c.name}: ${many(r.read, 'file')} read, ${many(r.files, 'file')} in all${r.flagged ? `, ${r.flagged} flagged` : ''}` : `Could not read ${c.name}: ${(r.errors || [])[0] || 'see Connections → Code & repositories'}`);
  }) }, 'Read now');
  return h('section', { class: 'card kb-mini', 'data-kb-mini': c.name },
    h('div', { class: 'kb-top' }, h('a', { href: `#knowledge/kb?source=${encodeURIComponent(c.name)}`, class: 'key' }, c.name),
      c.label === 'internal' ? h('span', { class: 'pill warn' }, 'internal') : null,
      kbHost(c.host), h('span', { class: 'muted small' }, c.repository), h('span', { style: 'flex:1' }), read),
    h('div', { class: 'small kb-mini-line' },
      c.at ? h('span', { 'data-kb-mini-at': '' }, 'Read ', ago(c.at), c.ok ? null : [' ', h('span', { class: 'pill bad' }, 'error')]) : h('span', { class: 'muted', 'data-kb-mini-at': '' }, 'Not read yet'),
      h('span', { 'data-kb-mini-files': String(c.files) }, ` · ${many(c.files, 'file')} taken`),
      c.flagged.length ? h('span', { class: 'why', 'data-kb-mini-flagged': String(c.flagged.length) }, ` · ${c.flagged.length} flagged`) : null,
      c.errors.length ? h('span', { class: 'why' }, ` · ${many(c.errors.length, 'error')}`) : null,
      h('a', { class: 'muted', href: REPOS_HOME, style: 'margin-left:6px' }, 'Details →')));
}
/** How it works, folded: what a person needs only once. */
const kbHow = () => h('details', { class: 'kb-how', 'data-kb-how': '' }, h('summary', { class: 'small' }, 'How it works'),
  h('ul', { class: 'kb-list' },
    h('li', {}, 'The whole repository (or the folder you pick) is read. A service\'s own repository is different: give it Docs in Connections → Code & repositories, and dop reads its docs/ into that service.'),
    h('li', {}, 'Each file goes where its front matter says (node:, service:, team:), else where a folder rule puts it.'),
    h('li', {}, 'A file nothing places waits in Needs a place until a person picks where it belongs.'),
    h('li', {}, 'dop reads again when the branch moves, only what changed, and never writes to the repository. A file with a secret-looking string is not stored: it shows as flagged.')));
/**
 * Knowledge → From git: one line, How it works folded; no knowledge base yet: Connect a repository; else a card per
 * knowledge base, Needs a place when a file waits, the files of the source picked.
 */
async function viewKnowledgeKb() {
  const [kb, v] = await Promise.all([api('GET', '/api/knowledge/kb').catch((e) => { if (e.message === 'sign in') throw e; return { sources: [], queue: [], internal: false }; }), api('GET', '/api/knowledge')]);
  const src = kb.sources.some((c) => c.name === kbSourceQ()) ? kbSourceQ() : '';
  const files = src ? await api('GET', `/api/knowledge/kb/files?source=${encodeURIComponent(src)}`) : null;
  const nodes = factNodes(v.nodes || []);
  const queue = kb.queue.filter((u) => !src || u.source === src);
  const filter = kb.sources.length ? h('label', { class: 'muted small' }, 'Source ', dd({ ariaLabel: 'Source', value: src, attrs: { 'data-kb-source': '' }, minWidth: 200,
    onChange: (x) => { location.hash = `#knowledge/kb${x ? `?source=${encodeURIComponent(x)}` : ''}`; },
    options: [{ value: '', label: 'All knowledge bases' }, ...kb.sources.map((c) => ({ value: c.name, label: `${c.name} (${many(c.files, 'file')})` }))] })) : null;
  const place = (u, node, btn) => act(btn, async () => {
    await api('POST', '/api/knowledge/kb/place', { source: u.source, path: u.path, node });
    toast(`${u.path} is on ${(nodes.find((n) => n.id === node) || {}).label || node} now`);
    viewKnowledgeKb();
  });
  const row = (u) => {
    const sel = dd({ ariaLabel: `Where ${u.path} goes`, value: (u.suggest && u.suggest.node) || u.node, attrs: { 'data-kb-pick': u.path }, minWidth: 200, options: nodes.map((n) => ({ value: n.id, label: n.label })) });
    return h('div', { class: 'kb-q', 'data-kb-q': u.path },
      h('div', {}, h('b', {}, u.title), u.internal ? h('span', { class: 'pill warn', style: 'margin-left:6px' }, 'internal') : null,
        h('div', { class: 'muted small' }, h('code', {}, u.path), ` · ${u.source} · now on ${(nodes.find((n) => n.id === u.node) || {}).label || u.node} (the default)`),
        u.suggest ? h('div', { class: 'small', 'data-kb-suggest': u.suggest.node }, 'Suggested: ', h('b', {}, u.suggest.label), h('span', { class: 'muted' }, ` (${u.suggest.why})`)) : h('div', { class: 'muted small' }, 'No suggestion: pick where it belongs.'),
        u.unknown ? h('div', { class: 'why small' }, u.unknown) : null),
      h('div', { class: 'kb-acts' }, u.suggest ? h('button', { class: 'btn small pri', 'data-kb-accept': u.path, onclick: (e) => place(u, u.suggest.node, e.currentTarget) }, 'Place there') : null,
        sel, h('button', { class: 'btn small', 'data-kb-place': u.path, onclick: (e) => place(u, sel.value, e.currentTarget) }, 'Place')));
  };
  const list = files ? h('div', { class: 'card', style: 'padding:6px 8px;overflow-x:auto' }, h('table', { class: 't', 'data-kb-files': String(files.length) },
    h('thead', {}, h('tr', {}, ['File', 'Where', 'Chunks', 'Commit'].map((x) => h('th', {}, x)))),
    h('tbody', {}, files.map((f) => h('tr', { 'data-kb-file': f.path }, h('td', {}, h('b', {}, f.title), f.internal ? h('span', { class: 'pill warn', style: 'margin-left:6px' }, 'internal') : null, h('div', { class: 'muted small' }, h('code', {}, f.path))),
      h('td', { 'data-node': f.node }, f.nodeLabel), h('td', {}, num(f.chunks)), h('td', {}, h('code', {}, f.commit.slice(0, 8)))))))) : null;
  // Connect a repository: the one action of an empty page; a smaller one under the cards
  const connect = (small) => h('button', { class: `btn ${small ? 'small' : 'pri'}`, 'data-kb-connect': '', onclick: (e) => act(e.currentTarget, kbConnectOpen) }, small ? '+ Connect a repository' : 'Connect a repository');
  const orThere = h('a', { class: 'small', href: REPOS_HOME, 'data-kb-connect-elsewhere': '' }, 'or set it in Connections → Code & repositories');
  const empty = h('div', { class: 'kb-empty', 'data-kb-none': '' }, h('p', {}, 'No knowledge base yet.'),
    kbConnect ? kbConnectBox(kbConnect) : h('div', { class: 'row' }, connect(false), orThere));
  shell([knowledgeTabs('kb', knowledgeCount),
    kbHow(),
    !kb.sources.length ? empty : [
      h('div', { 'data-kb-minis': String(kb.sources.length) }, kb.sources.map(kbMini),
        kbConnect ? kbConnectBox(kbConnect) : h('div', { class: 'row', style: 'margin:4px 0 16px' }, connect(true))),
      queue.length ? blk('kb-queue', 'amber', h('h2', {}, `Needs a place (${queue.length})`), h('div', { 'data-kb-queue': String(queue.length) }, queue.map(row))) : null,
      h('div', { class: 'row', style: 'margin-top:18px' }, filter, kb.internal ? null : h('span', { class: 'muted small', 'data-kb-internal-note': '' }, 'Files labelled internal are not shown to you.')),
      src ? [h('h2', {}, `Files of ${src}`), list] : h('p', { class: 'muted small', 'data-kb-pick-source': '' }, 'Pick a source to see its files and where each one sits.')]]);
}
/**
 * One big-number tile, a flip card (owner 2026-12-20): the front its label, number, one line of context and a tiny
 * chart; the back `back` (a chart of 7 or 30 days, the breakdown, the top three) and "Open →" (`go`: the link that
 * used to cover the whole tile). Without a back the context line in full is shown there.
 */
/**
 * The stats row (owner 2026-12-22): one row of flip tiles at the top of an Overview (Knowledge, Fleet), first under
 * the tabs; it wraps on a small screen. Each tile is a `kpi` (number, label, a tiny chart); a click turns it to its
 * extra values, Esc or a click turns it back, and its side is kept across live redraws (by its key).
 */
function statsRow(key, label, tiles, attrs = {}) {
  return h('div', { class: 'ctl stats-row', role: 'group', 'aria-label': label, 'data-stats-row': key, ...attrs }, tiles.filter(Boolean));
}
