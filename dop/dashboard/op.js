// dop · the dashboards of the operators (#op/<type>/<source>[/<tab>]): Ward, FinOps, SKT, the store's own page and
// the other operators' views, opened from Settings → Infrastructure → Operators. A part of the page loaded when its
// address opens (UI_PARTS in shell.js); it uses the page's helpers, read when it runs.
'use strict';
function envChip(sub) {
  if (!sub || !sub.env) return null;
  return h('span', { class: `envchip ${sub.env}`, 'data-env-chip': sub.env, title: `${sub.env}: ${sub.from}` }, sub.env === 'production' ? 'prod' : sub.env);
}
/** Who makes the data of a dashboard: an operator of ours, or a Prometheus Alertmanager. */
const dashMaker = (type) => (type === 'alertmanager' ? 'Prometheus Alertmanager' : `${opOf(type)[1]} Operator`);
/** Tiles: a value of null is shown as "–" and says it was not reported. */
const odTiles = (tiles) => h('div', { class: 'od-tiles', 'data-tiles': '' }, tiles.map((t) => h('div', { class: `od-tile ${t.v === null ? 'none' : t.cls || ''}`, 'data-tile': t.l }, h('b', {}, t.v === null ? '–' : String(t.v)), h('span', {}, t.l), h('small', {}, t.v === null ? NOT_YET : t.s || ''))));
const odBar = (part, cls) => h('span', { class: `od-bar ${cls || ''}` }, h('i', { style: `width:${clamp(part * 100).toFixed(1)}%` }));
const ciText = (c) => (c ? `[${sign(c[0])}, ${sign(c[1])}]` : '');
const when = (ms) => (ms ? ago(ms) : 'never');
let opT;
async function viewOp(arg) {
  const [type, source, tab] = (arg || '').split('/');
  if (type === 'kurwadb') return viewKurwa(source, route().q);
  if (!hasDash(type) || !source) { location.hash = OPS_HOME; return; }
  const settings = tab === 'settings';
  const r = await api('GET', `/api/operators/${encodeURIComponent(source)}/${settings ? 'settings' : 'dashboard'}`);
  if (r.type !== type) { location.hash = dashHref(r.type, source, tab); return; }
  // Ward groups by cluster and node: their environments (code only, $0), the chip on each group
  if ((type === 'ward' || type === 'finops') && !settings) { const pe = await api('GET', '/api/prod?subjects=1').catch(() => null); if (pe && pe.subjects) fleetEnv = new Map(pe.subjects.map((x) => [x.key, x])); }
  clearTimeout(opT);
  opT = setTimeout(() => { if (route().view === 'op' && route().arg === arg && !document.hidden && !document.querySelector('[data-draft]')) refresh(true); }, 60e3);
  const read = r.read;
  const status = !r.enabled ? ['', 'off'] : !read ? ['wt', 'not read yet'] : read.stale ? ['warn', 'no push'] : read.ok ? ['ok', 'live data'] : ['bad', 'not read'];
  const head = h('div', { class: 'od-head' },
    badge(type, true), h('div', {}, h('h1', {}, DASH[type]), h('div', { class: 'muted' }, `${source} · ${dashMaker(type)}`)),
    h('span', { class: `od-live ${status[0]}`, 'data-status': status[1] }, h('i'), status[1]),
    h('span', { class: 'muted od-sync' }, type === 'alertmanager' ? amSync(r) : read ? `read ${ago(read.at)}${read.ok ? ` · ${many(read.objects, 'object')}` : ''}` : ''),
    type === 'alertmanager' ? amWhere(r) : null,
    h('div', { class: 'sp' }),
    h('nav', { class: 'od-tabs', 'aria-label': 'Operator pages' },
      h('a', { href: dashHref(type, source), class: settings ? '' : 'on', 'aria-current': settings ? null : 'page' }, 'Dashboard'),
      h('a', { href: dashHref(type, source, 'settings'), class: settings ? 'on' : '', 'aria-current': settings ? 'page' : null, 'data-settings-tab': '' }, 'Settings'),
      h('a', { href: opHref(source), 'data-op-back': source }, 'Operators')));
  const notes = [!r.enabled ? h('div', { class: 'od-banner' }, `${source} is off in Settings → Infrastructure → Operators: nothing is read, so every panel is empty.`) : null,
    read && read.note ? h('div', { class: `od-banner${read.ok ? '' : ' bad'}` }, read.note) : null,
    read && read.stale ? h('div', { class: 'od-banner', 'data-stale': '' }, `${cap(read.stale)}. Its alerts stay as they were until a push says otherwise.`) : null,
    r.enabled && !r.listedAt && type !== 'skt' && type !== 'alertmanager' ? h('div', { class: 'od-banner' }, type === 'finops' || type === 'ward' ? 'Its objects have not been read yet: in the cluster dop runs in (inCluster: true), or in the clusters it names through their DOP Cluster Agent.' : 'Its objects have not been read: dop reads operators only in the cluster it runs in (inCluster: true).') : null];
  const body = type === 'alertmanager' ? (settings ? amSettings(r) : amDash(r.dashboard)) : settings ? opSettings(r, type, source)
    : type === 'finops' ? finopsDash(r.dashboard, r, source) : type === 'ward' ? wardDash(r.dashboard, source, r)
    : [opFindings(r, type), type === 'skt' ? sktDash(r.dashboard) : type === 'alert' ? alertDash(r.dashboard) : subnetDash(r.dashboard)];
  shell(h('div', { class: 'od', style: `--acc:var(--o-${opOf(type)[2]})`, 'data-op-dash': type, 'data-source': source }, head, notes, body,
    settings ? null : h('p', { class: 'od-foot' }, type === 'alertmanager' ? `The alerts this Alertmanager ${r.dashboard.mode === 'push' ? 'pushed here' : 'answered when dop read it'}, as the findings they became. Silenced and inhibited alerts are not read; nothing here is simulated.` : `The panels of ${opOf(type)[1]} Operator's own dashboard, filled with what dop read of its objects${type === 'skt' ? ' and of the reports of its machines' : ''}. Nothing here is simulated; a panel without data says so.`)));
}
/** The store's metrics of this profile; never another's (profiles are isolated from each other's data). */
const kwFetch = (range) => api('GET', `/api/store/metrics?${range ? `range=${range}` : 'series=0'}`);
const kwPill = (cls, text, attrs) => h('span', { class: `od-pill ${cls || ''}`, ...(attrs || {}) }, text);

/**
 * The store cluster (DOP_STORE=kurwa), as its health only: replicas answering, the leader, the voters, each replica in
 * step or behind, where the pods run and how this core reaches it. Profiles share the cluster, each in its own
 * namespace, and never see each other's data: no log index, snapshot, term or count of the cluster (they grow with every
 * profile's writes) is on a profile's page. From the worker's look at every replica, never a wait of core.
 */
function kwClusterCard(c) {
  const pl = c.placement;
  return h('section', { class: 'od-card', 'data-kw-card': 'cluster', 'data-kw-cluster': c.leader === null ? 'no-leader' : 'ok' },
    h('h4', {}, 'Store cluster', h('span', { class: 'od-count' }, `${c.reachable}/${c.addrs}`)),
    h('p', { class: 'od-sub' }, 'The data of this profile is in the store cluster, in a namespace of its own: every write is committed by a majority of the replicas before it is answered.'),
    h('div', { class: 'od-tw' }, h('table', { class: 't kw-kv' },
      h('tr', { 'data-kw-leader': c.leader === null ? 'none' : String(c.leader) }, h('td', { class: 'key' }, 'Leader'), h('td', {}, c.leader === null ? kwPill('bad', 'none reachable') : `replica ${c.leader}`)),
      h('tr', {}, h('td', { class: 'key' }, 'Voters'), h('td', {}, c.voters.length ? c.voters.join(', ') : '—')),
      h('tr', { 'data-kw-placement': pl ? String(pl.nodes) : 'unknown' }, h('td', { class: 'key' }, 'Placement'), h('td', {}, pl ? (pl.error ? h('span', { class: 'muted' }, pl.error) : [`${pl.ready} of ${pl.pods} replicas ready, on ${many(pl.nodes, 'node')}`, pl.nodes < 2 && pl.pods > 1 ? [' ', h('span', { class: 'muted' }, '(one node: no protection from losing it)')] : null]) : h('span', { class: 'muted' }, 'not read (set DOP_STORE_CLUSTER_PODS)'))),
      h('tr', { 'data-kw-client': c.client ? `${c.client.tls ? 'tls' : 'plain'}${c.client.token ? '+token' : ''}` : 'unknown' }, h('td', { class: 'key' }, 'Connection'), h('td', {}, c.client ? [
        kwPill(c.client.tls ? 'ok' : 'warn', c.client.tls ? 'mutual TLS' : 'no TLS'), ' ', kwPill(c.client.token ? 'ok' : 'warn', c.client.token ? 'client token' : 'no token'),
        !c.client.tls ? h('span', { class: 'muted' }, ' the network policy is the only boundary') : null] : h('span', { class: 'muted' }, 'not reported'))),
      c.down ? h('tr', { 'data-kw-down': '' }, h('td', { class: 'key' }, 'Away'), h('td', {}, kwPill('bad', `since ${ago(c.down.since)}`), ` ${c.down.why}`)) : null)),
    odTable(['Replica', 'Id', 'State'], c.replicas.map((r) => h('tr', { 'data-kw-replica': r.addr, 'data-ok': r.ok ? 'yes' : 'no' },
      h('td', { class: 'key' }, r.addr), h('td', {}, r.id === undefined ? '—' : String(r.id)),
      h('td', {}, !r.ok ? kwPill('bad', 'unreachable') : r.lag === null ? kwPill('warn', 'not known') : r.lag > 1000 ? kwPill('bad', 'far behind') : r.lag > 0 ? kwPill('warn', 'catching up') : kwPill('ok', 'in step')))), 'No replica looked at yet.'),
    c.at ? h('p', { class: 'muted' }, `Looked at ${ago(c.at)}.`) : null);
}

const kwMs = (v) => (v === null ? '–' : v < 10 ? `${v.toFixed(v < 1 ? 2 : 1)} ms` : v < 10_000 ? `${Math.round(v)} ms` : `${(v / 1000).toFixed(0)} s`);
const kwCount = (n) => n.toLocaleString('en-US');
/**
 * One measure per hour: bars of a count, or a line of a level or a time; an hour without data is a gap, never a zero.
 * The pointer or the arrow keys give the hour and its exact numbers (`tip`), as the sparklines do.
 */
function kwChart(key, title, big, sub, at, values, o) {
  const n = values.length, W = 600, H = 96;
  const known = values.filter((v) => v !== null);
  const week = n > 24;
  const hour = (i) => `${week ? `${new Date(at[i]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ` : ''}${hm(at[i])}`;
  const head = [h('h5', {}, title), h('p', { class: 'kw-big' }, h('b', {}, big), ' ', h('span', { class: 'muted' }, sub))];
  if (!known.length) return h('div', { class: 'kw-ch', 'data-kw-chart': key, 'data-points': '0' }, head, h('p', { class: 'kw-none muted' }, o.none || 'Nothing counted yet: the first numbers come within a minute.'));
  const hi = Math.max(...known), low = Math.min(...known);
  // a level (records) is drawn between its own ends, so a small change shows; a count or a time starts at zero
  const span = o.level ? Math.max(hi - low, Math.max(1, hi * 0.01)) : hi || 1, base = o.level ? Math.max(0, (hi + low) / 2 - span / 2) : 0;
  const slot = W / n, X = (i) => (i + 0.5) * slot, Y = (v) => H - 2 - ((v - base) / span) * (H - 8);
  const parts = [];
  if (o.bars) values.forEach((v, i) => { if (v) { const y = Math.min(Y(v), H - 3), gap = Math.min(2, slot * 0.25); parts.push(sv('rect', { class: 'b', x: i * slot + gap / 2, width: slot - gap, y, height: H - y, 'data-i': i })); } });
  else {
    let run = [];
    const end = () => { if (run.length > 1) parts.push(sv('path', { class: 'ln', d: `M${run.map((i) => `${X(i).toFixed(1)} ${Y(values[i]).toFixed(1)}`).join('L')}` })); else if (run.length) parts.push(sv('path', { class: 'ln one', d: `M${(X(run[0]) - slot * 0.3).toFixed(1)} ${Y(values[run[0]]).toFixed(1)}h${(slot * 0.6).toFixed(1)}` })); run = []; };
    values.forEach((v, i) => { if (v === null) end(); else run.push(i); });
    end();
  }
  const gd = sv('line', { class: 'gd', x1: 0, x2: 0, y1: 0, y2: H });
  const tip = h('span', { class: 'vtip', 'aria-hidden': 'true', 'data-kw-tip': key });
  const last = values.findLastIndex((v) => v !== null);
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'spk kw-svg', role: 'img', tabindex: '0', 'aria-label': `${title}, per hour, last ${week ? '7 days' : '24 hours'}: ${big} ${sub}` },
    o.level ? null : sv('line', { class: 'ax', x1: 0, x2: W, y1: H - 0.5, y2: H - 0.5 }), parts, gd);
  let cur = -1;
  const show = (i) => {
    cur = i;
    svg.classList.toggle('hov', i >= 0);
    if (i < 0) { vtipAt(tip, 0, null); return; }
    gd.setAttribute('x1', X(i)); gd.setAttribute('x2', X(i));
    vtipAt(tip, X(i) / W, [h('b', {}, hour(i)), ` ${values[i] === null ? 'not counted' : o.tip(i)}`]);
  };
  svg.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(); show(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left) / Math.max(1, r.width)) * n)))); });
  svg.addEventListener('pointerleave', () => { if (document.activeElement !== svg) show(-1); });
  svg.addEventListener('focus', () => show(cur >= 0 ? cur : last));
  svg.addEventListener('blur', () => show(-1));
  svg.addEventListener('keydown', (e) => {
    const to = { ArrowLeft: Math.max(0, cur - 1), ArrowRight: Math.min(n - 1, cur + 1), Home: 0, End: n - 1, Escape: -1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); show(to);
  });
  return h('div', { class: 'kw-ch', 'data-kw-chart': key, 'data-points': String(known.length) }, head,
    h('div', { class: 'vwrap kw-plot' }, h('span', { class: 'kw-max', 'aria-hidden': 'true' }, o.level && low < hi ? `${o.fmt(low)} – ${o.fmt(hi)}` : o.fmt(hi)), svg, tip),
    h('div', { class: 'kw-x', 'aria-hidden': 'true' }, h('span', {}, hour(0)), h('span', {}, hour(n - 1))));
}
/** The history of the store: what was written and how fast, what was searched, how it grows. */
function kwActivity(s) {
  const tot = (xs) => xs.reduce((a, v) => a + (v || 0), 0);
  const mean = (xs, ns) => { const n = tot(ns); return n ? xs.reduce((a, v, i) => a + (v || 0) * (ns[i] || 0), 0) / n : null; };
  const peak = Math.max(0, ...s.maxMs.map((v) => v || 0));
  const bad = tot(s.problems), rec = s.records.filter((v) => v !== null);
  const grow = rec.length > 1 ? rec.at(-1) - rec[0] : 0;
  const words = s.range === '7d' ? 'in 7 days' : 'in 24 hours';
  const sAvg = mean(s.searchMs, s.searches), wAvg = mean(s.avgMs, s.txns);
  return h('section', { class: 'od-card kw-wide', 'data-kw-card': 'activity', 'data-range': s.range }, h('h4', {}, 'Activity'),
    h('p', { class: 'od-sub' }, `Per hour, kept for 7 days${s.since && s.since > s.at[0] ? `; counted since ${new Date(s.since).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${hm(s.since)}` : ''}. A gap is an hour nobody counted (core was off).`),
    h('div', { class: 'kw-charts' },
      kwChart('writes', 'Changes written', kwCount(tot(s.ops)), `${words}${bad ? ` · ${many(bad, 'conflict or failure', 'conflicts or failures')}` : ' · no conflict, no failure'}`, s.at, s.ops, { bars: true, fmt: kwCount, tip: (i) => `${kwCount(s.ops[i])} changes in ${kwCount(s.txns[i])} transactions${s.problems[i] ? ` · ${many(s.problems[i], 'conflict or failure', 'conflicts or failures')}` : ''}` }),
      kwChart('time', 'Time of a write', kwMs(wAvg), `on average · slowest ${peak ? kwMs(peak) : '–'}`, s.at, s.avgMs, { fmt: kwMs, none: 'No write in this time.', tip: (i) => `${kwMs(s.avgMs[i])} on average · slowest ${kwMs(s.maxMs[i])}` }),
      kwChart('searches', 'Knowledge searches', kwCount(tot(s.searches)), `${words}${sAvg === null ? '' : ` · ${kwMs(sAvg)} on average`}`, s.at, s.searches, { bars: true, fmt: kwCount, tip: (i) => `${kwCount(s.searches[i])} searches${s.searchMs[i] === null ? '' : ` · ${kwMs(s.searchMs[i])} on average`}` }),
      kwChart('records', 'Records kept', rec.length ? kwCount(rec.at(-1)) : '–', rec.length > 1 ? `${grow > 0 ? '+' : grow < 0 ? '−' : ''}${kwCount(Math.abs(grow))} ${words}` : 'now', s.at, s.records, { level: true, fmt: kwCount, tip: (i) => `${kwCount(s.records[i])} records` })));
}
/** What the embedded store of this profile reports of itself; a number it does not report has no line (a store cluster's are every profile's together: never shown). */
function kwEngine(e) {
  const kv = (k, v, note) => h('tr', { 'data-kw-engine-row': k }, h('td', { class: 'key' }, k), h('td', {}, v, note ? h('span', { class: 'muted' }, ` ${note}`) : null));
  const has = (k) => typeof e[k] === 'number';
  return h('section', { class: 'od-card', 'data-kw-card': 'engine', 'data-scope': e.scope }, h('h4', {}, 'Engine'),
    h('p', { class: 'od-sub' }, 'What the store of this profile reports of itself.'),
    h('table', { class: 't kw-kv' },
      has('docs') ? kv('Records', kwCount(e.docs)) : null,
      has('vectors') ? kv('Vectors', e.vectors ? kwCount(e.vectors) : 'none', e.vectors ? 'for search by meaning' : 'search is by words only') : null,
      has('vectorBytes') && e.vectors ? kv('Vectors in memory', kwBytes(e.vectorBytes)) : null,
      has('vectorExactBytes') && e.vectors ? kv('Finer copies on disk', kwBytes(e.vectorExactBytes), 'the best results are scored again with them') : null,
      has('vectorGraphs') && e.vectorGraphs ? kv('Vector graphs', `${e.graphsUsed || 0} of ${e.vectorGraphs} in use`, e.graphsUsed && has('graphRecall') ? `${Math.round(e.graphRecall * 1000) / 10}% of the exact answers found at the lowest` : '') : null,
      has('walBytes') ? kv('Write log', kwBytes(e.walBytes), 'since the last snapshot') : null,
      has('chainRows') ? kv('Audit chain', `${kwCount(e.chainRows)} rows`, has('chainBytes') ? kwBytes(e.chainBytes) : '') : null),
    h('p', { class: 'muted' }, `Asked ${ago(e.at)}.`));
}

/**
 * What core's store reports, as on Health: the cluster whole, the writer lease, the newest backup against its gate, the
 * writes and the tables.
 */
function kwRecordBody(m) {
  const b = m.backup || {}, tx = m.txns || {}, cl = m.cluster;
  const sb = storeBackup(b), bOk = sb.level === 'ok';
  const tables = m.tables || [];
  const cached = tables.filter((t) => t.mode === 'cache').length;
  const tiles = odTiles([
    cl ? { l: 'Replicas', v: `${cl.reachable}/${cl.addrs}`, cls: cl.reachable === cl.addrs ? 'ok' : 'bad', s: `leader ${cl.leader === null ? 'none' : cl.leader}` } : null,
    { l: 'Last backup', v: b.lastOkAt ? ago(b.lastOkAt) : 'none', cls: bOk ? 'ok' : sb.level === 'late' ? 'warn' : 'bad', s: bOk ? [sb.period, sb.next].filter(Boolean).join(' · ') : (b.why || 'too old') },
    { l: 'Writes', v: tx.count, s: `${tx.ops} changes · ${tx.avgMs} ms each` },
    { l: 'Conflicts / failed', v: `${tx.conflicts} / ${tx.failures}`, cls: tx.failures ? 'bad' : 'ok', s: `${tx.readBacks} read back` },
    { l: 'Tables', v: tables.length, s: `${cached} in memory, ${tables.length - cached} read by index` }].filter(Boolean));
  const banner = m.status === 'healthy' ? null : h('div', { class: `od-banner${m.status === 'down' ? ' bad' : ''}`, 'data-kw-record': m.status }, m.status === 'down' ? `The store cannot be written: ${m.why}.` : `Degraded: ${m.why}.`);
  const kv = (k, v, attrs) => h('tr', attrs || {}, h('td', { class: 'key' }, k), h('td', {}, v));
  const rec = h('section', { class: 'od-card', 'data-kw-card': 'record' },
    h('h4', {}, 'The store'), h('p', { class: 'od-sub' }, 'Every part of the state and of the config of this profile is kept in it.'),
    h('table', { class: 't kw-kv' },
      m.readOnly ? kv('Mode', kwPill('warn', `reads only: ${m.readOnly}`)) : kv('Mode', kwPill('ok', 'writing')),
      m.lease ? kv('Writer lease', m.lease.held ? `held${m.lease.fence !== undefined ? ` · fence ${m.lease.fence}` : ''}` : `not held${m.lease.owner ? ` (${m.lease.owner})` : ''}`, { 'data-kw-rec-lease': m.lease.held ? 'held' : 'not held' }) : null,
      kv('Backup', b.lastOkAt ? [kwPill(bOk ? 'ok' : sb.level === 'late' ? 'warn' : 'bad', sb.word), ` ${sb.period} · last good ${ago(b.lastOkAt)}${b.target ? ` · ${b.target}` : ''}${sb.next ? ` · ${sb.next}` : ''}${bOk ? '' : ` · ${b.why || 'too old'}`}`] : [kwPill(b.accepted ? 'warn' : 'bad', 'none'), ` ${b.why || 'no backup reported'}`], { 'data-kw-rec-backup': b.accepted ? 'accepted' : sb.level }),
      kv('Opened', `${ago(m.opened.at)} in ${m.opened.ms} ms · ${m.opened.rows} rows`),
      kv('Writes', `${tx.count} transactions, ${tx.ops} changes · ${tx.avgMs} ms each · ${tx.conflicts} conflicts · ${tx.readBacks} read back · ${tx.failures} failed`),
      m.roundTrips !== undefined ? kv('Calls to the cluster', String(m.roundTrips)) : null));
  const recs = m.records || {};
  const nOf = (t) => (typeof recs[t.name] === 'number' ? recs[t.name] : t.rows);
  const most = Math.max(1, ...tables.map((t) => nOf(t) || 0));
  const sorted = [...tables].sort((x, y) => (nOf(y) || 0) - (nOf(x) || 0) || x.name.localeCompare(y.name));
  const tbl = h('section', { class: 'od-card kw-wide', 'data-kw-card': 'tables' }, h('h4', {}, 'Tables', h('span', { class: 'od-count' }, String(tables.length))),
    h('p', { class: 'od-sub' }, 'In memory: kept whole in core and written through; by index: read from the store by their indexes.'),
    odTable(['Table', 'Records', 'Part', 'Read'], sorted.map((t) => h('tr', { 'data-kw-table': t.name, 'data-records': nOf(t) === null ? '' : String(nOf(t)) }, h('td', { class: 'key' }, t.name), h('td', { class: 'kw-n' }, h('span', {}, nOf(t) === null ? '—' : kwCount(nOf(t))), nOf(t) ? odBar(nOf(t) / most) : null), h('td', {}, t.part), h('td', {}, t.mode === 'cache' ? 'in memory' : 'by index')))));
  return [banner, tiles, m.series ? kwActivity(m.series) : null, h('div', { class: 'od-grid' }, cl ? [kwClusterCard(cl), h('div', { class: 'kw-col' }, rec, m.engine && m.engine.scope !== 'cluster' ? kwEngine(m.engine) : null)] : [rec, m.engine && m.engine.scope !== 'cluster' ? kwEngine(m.engine) : null], tbl)];
}

async function viewKurwa(profile, q) {
  const range = new URLSearchParams((q || '').replace(/^\?/, '')).get('range') === '7d' ? '7d' : '24h';
  const href = (r) => `${kwHref(me.workspace)}${r === '7d' ? '?range=7d' : ''}`;
  // this profile's page only: another profile in the address (typed or kept from elsewhere) is this one's
  if (profile !== me.workspace) { location.replace(href(range)); return; }
  clearTimeout(opT);
  opT = setTimeout(() => { if (route().view === 'op' && route().arg === `kurwadb/${profile}` && !document.hidden) refresh(true); }, 60e3);
  let r = null, err = null;
  try { r = await kwFetch(range); } catch (e) { if (e.message === 'sign in') throw e; err = e.message; }
  const m = r && r.store;
  const rec = !!m && m.mode === 'record';
  const [hcls, word] = rec ? KW_RECORD[m.status] || KW_RECORD.down : ['off', 'not read'];
  const cl = rec && m.backend === 'kurwa' ? m.cluster : null;
  const sub = `${profile} · ${rec && m.backend === 'kurwa' ? `store cluster${cl ? ` of ${many(cl.addrs, 'replica')}` : ''}` : 'embedded store'}: the data of dop core`;
  const head = h('div', { class: 'od-head' },
    badge('kurwadb', true), h('div', {}, h('h1', {}, 'KurwaDB'), h('div', { class: 'muted', 'data-kw-backend': rec && m.backend === 'kurwa' ? 'cluster' : 'embedded' }, sub)),
    h('span', { class: `od-live ${hcls === 'off' ? '' : hcls}`, 'data-status': rec ? m.status : 'unread', 'data-kw-status': '' }, h('i'), word),
    h('div', { class: 'sp' }),
    h('nav', { class: 'od-tabs', 'aria-label': 'KurwaDB pages' },
      h('a', { href: kwHref(profile), class: 'on', 'aria-current': 'page' }, 'Dashboard'),
      h('a', { href: KW_SETTINGS, 'data-settings-tab': '' }, 'Settings'),
      h('a', { href: OPS_HOME, 'data-op-back': 'kurwadb' }, 'Operators')));
  const ctl = h('div', { class: 'kw-ctl' },
    h('div', { class: 'opd-chips', role: 'group', 'aria-label': 'Period of the charts' }, h('span', { class: 'muted' }, 'Charts'),
      [['24h', '24 hours'], ['7d', '7 days']].map(([k, t]) => h('a', { class: 'chip', href: href(k), 'aria-current': k === range ? 'true' : null, 'data-kw-range': k }, t))));
  const wrap = (...body) => shell(h('div', { class: 'od kw', style: '--acc:var(--o-kw)', 'data-op-dash': 'kurwadb', 'data-source': profile }, head, ctl, body));
  if (err) return wrap(h('div', { class: 'od-banner bad', 'data-kw-error': '' }, `The metrics of ${profile} cannot be read: ${err}.`));
  return wrap(rec ? kwRecordBody(m) : h('div', { class: 'od-banner', 'data-kw-off': '' }, `The core of ${profile} does not report its store.`));
}

/** The findings of an operator as recommendations with Mute, Ticket and Fix (SPEC §5.11.5); `only` keeps some of them. */
function opFindings(r, type, only, title) {
  const cards = (r.cards || []).filter((f) => !only || only(f));
  const muted = (r.cardsMuted || []).filter((f) => !only || only(f));
  if (!cards.length && !muted.length) return null;
  return odCard(title || 'Findings', String(cards.length), `What ${opOf(type)[1]} Operator found that is worth a look. Mute what can wait (with a reason), file a ticket in the repository of its service, or let dop propose the fix as a pull request.`,
    findingList(cards, muted, `op-${type}`));
}

// ---- FinOps (owner 2026-12-22 "the same grouping as Ward: servers may be many, and so may the infrastructure"): one
// compact flip tile per cluster (the monthly cost and its trend, the idle share, the split compute · storage · network ·
// idle as one bar, the top saving), then the cost grouped cluster → namespace → workload, or cluster → node → namespace
// → workload ("Group by node"). A group is one line: its cost a month, how much of its requests is used, its idle or
// over-requested money and its recommendations as pills by the size of the saving; open when it holds a large saving.
// A row is one workload (or one node): its cost, CPU and memory requested → used, its recommendation in one line; a
// click shows why, the figures and Mute · Ticket · Fix. Filters, the grouping, the sort and the groups opened by hand
// live in the address (#op/finops/<source>?cluster=…&kind=…&min=…), like Ward. The money is the report's currency,
// never converted, never model spend.
const missingBanner = (d) => (d.missing && d.missing.length ? h('div', { class: 'od-banner bad', 'data-missing': '' }, d.missing.map((x) => `cluster ${x.cluster}: ${x.error}`).join(' · ')) : null);
/** The clusters' FinOps findings by cluster: the own one has none named. */
const clusterOf = (f) => (f.data && f.data.cluster) || null;
/** @type {[string, number, string][]} Saving sizes (a month, in the report's currency) and what they are called on a pill. */
const FO_TIERS = [['large', 100, 'sv-high'], ['medium', 20, 'sv-medium'], ['small', 0.005, 'sv-low'], ['other', -Infinity, 'sv-info']];
const foTier = (r) => (r.monthly > 0 ? FO_TIERS.find((t) => r.monthly >= t[1])[0] : 'other');
const FO_KIND = { 'right-size': 'Right-size', 'idle-bare-metal': 'Idle server', consolidate: 'Consolidate', spot: 'Spot', 'instance-type': 'Instance type', arm: 'ARM', unpriced: 'No price', idle: 'Idle capacity', placement: 'Placement' };
const foKindName = (k) => FO_KIND[k] || cap(String(k || 'other').replace(/-/g, ' '));
/** @type {GKField[]} The filter of the page, in the address (GK). */
const FO_Q = [['cluster', 'list'], ['ns', 'list'], ['kind', 'list'], ['min', 'num'], ['fresh', 'flag', 'new'], ['rec', 'flag'], ['muted', 'off'], ['by', 'one', 'by', ['namespace', 'node']], ['sort', 'one', 'sort', ['cost', 'saving']], ['q', 'str'], ['g', 'str'], ['t', 'list']];
const foF = GK.blank(FO_Q);
let foLast = null;
const foRowOpen = new Set();
const foMore = new Map();
const foPick = new Map();
let foNsAll = false;
const foHref = (source, f = {}) => `${dashHref('finops', source)}${GK.query(FO_Q, { ...GK.blank(FO_Q), ...f })}`;
/** "ns/Kind/name" (FinOps) or "Kind ns/name": the workload a right-size candidate names. */
function foTarget(t) {
  const s = String(t || '');
  let m = /^([^/\s]+)\/([A-Z][A-Za-z]+)\/(.+)$/.exec(s);
  if (m) return { namespace: m[1], kind: m[2], name: m[3] };
  m = /^([A-Z][A-Za-z]+)\s+([^/\s]+)\/(.+)$/.exec(s);
  if (m) return { namespace: m[2], kind: m[1], name: m[3] };
  return null;
}
const foPct = (u, r) => (typeof u === 'number' && typeof r === 'number' && r > 0 ? Math.round((u / r) * 100) : null);
const foNum = (v, d = 2) => (typeof v === 'number' ? (Math.round(v * 10 ** d) / 10 ** d).toString() : '–');
/**
 * Every row of the page: a workload (its cost, requests and usage when the report lists them), a node, or the cluster
 * itself (its idle share, its unpriced nodes), each with its recommendations: FinOps' savings candidates and what dop
 * derives, matched to the dop findings made of them (open or muted), if any.
 */
function foEntries(d, r) {
  const own = d.clusters.find((x) => x.own);
  const clOf = (f) => clusterOf(f) || (own ? own.cluster : '');
  const out = [];
  const used = new Set();
  const cards = [...(r.cards || []).map((f) => [f, false]), ...(r.cardsMuted || []).map((f) => [f, true])].filter(([f]) => clusterOf(f) !== '(all)');
  const cardFor = (cl, kind, target) => cards.find(([f]) => !used.has(f.id) && clOf(f) === cl && f.data && f.data.saving === kind && f.data.target === target);
  for (const x of d.clusters) {
    const c = x.cost;
    const cur = c ? c.currency : '';
    const trend = (x.trend || []).filter((p) => typeof p.monthly === 'number');
    const prevAt = trend.length > 1 ? trend[trend.length - 2].at : null;
    const rec = (o, pair) => {
      const [f, muted] = pair || [];
      if (f) used.add(f.id);
      return { ...o, cluster: x.cluster, currency: cur, card: f && !muted ? f : null, muted: f && muted ? f : null, fresh: !!(f && prevAt && f.first > prevAt) };
    };
    const items = new Map();
    const item = (k, o) => { if (!items.has(k)) items.set(k, { key: `${x.cluster}/${k}`, cluster: x.cluster, own: x.own, x, currency: cur, recs: [], monthly: null, ...o }); return items.get(k); };
    item('c', { type: 'cluster', name: `Cluster ${x.cluster}` });
    if (c) {
      for (const n of c.nodes) item(`node:${n.name}`, { type: 'node', name: n.name, node: n.name, monthly: n.source === 'unpriced' ? null : n.monthly, n });
      for (const w of c.workloads || []) item(`w:${w.namespace}/${w.kind}/${w.name}`, { type: 'workload', ns: w.namespace, wkind: w.kind, name: w.name, node: w.node, monthly: w.monthly, w });
      for (const v of c.savings) {
        const t = foTarget(v.target);
        const it = t ? item(`w:${t.namespace}/${t.kind}/${t.name}`, { type: 'workload', ns: t.namespace, wkind: t.kind, name: t.name, node: '', w: null })
          : items.has(`node:${v.target}`) ? items.get(`node:${v.target}`) : item(`node:${v.target}`, { type: 'node', name: v.target, node: v.target, n: null });
        it.recs.push(rec({ kind: v.kind, target: v.target, monthly: v.monthly, risk: v.risk, reason: v.reason, title: `${foKindName(v.kind)}: save ${infraMoney(v.monthly, cur)} a month` }, cardFor(x.cluster, v.kind, v.target)));
      }
    }
    // dop findings of this cluster without a candidate read now: idle share, unpriced nodes, or a candidate past the rows read
    for (const pair of cards.filter(([f]) => !used.has(f.id) && clOf(f) === x.cluster)) {
      const [f] = pair;
      const fd = f.data || {};
      const kind = fd.saving || (fd.unpriced ? 'unpriced' : fd.share !== undefined || fd.idle !== undefined ? 'idle' : 'other');
      const t = fd.saving ? foTarget(fd.target) : null;
      const it = t ? item(`w:${t.namespace}/${t.kind}/${t.name}`, { type: 'workload', ns: t.namespace, wkind: t.kind, name: t.name, node: '', w: null })
        : fd.saving && fd.target ? item(`node:${fd.target}`, { type: 'node', name: fd.target, node: fd.target, n: null }) : items.get('c');
      it.recs.push(rec({ kind, target: fd.target || '', monthly: typeof fd.monthly === 'number' ? fd.monthly : kind === 'idle' && typeof fd.idle === 'number' ? fd.idle : 0, risk: fd.risk || '', reason: fd.reason || (kind === 'idle' && fd.share !== undefined ? `${fd.share}% of what the nodes cost is not requested by any workload${fd.topNamespace ? ` (the costliest namespace: ${fd.topNamespace})` : ''}` : kind === 'unpriced' && fd.nodes ? `no price for ${fd.nodes.slice(0, 5).join(', ')}${fd.nodes.length > 5 ? ` and ${fd.nodes.length - 5} more` : ''}` : f.title), title: f.title }, pair));
    }
    out.push(...items.values());
  }
  return out;
}
const foLive = (rc) => !rc.muted;
/** The recommendations of a row the filters keep (kind, smallest saving, new, muted shown). */
const foRecPass = (rc) => (!foF.kind.length || foF.kind.includes(rc.kind)) && (!foF.min || rc.monthly >= foF.min) && (!foF.fresh || rc.fresh) && (foF.muted || !rc.muted);
const foRecFilter = () => foF.kind.length || foF.min || foF.fresh || foF.rec;
function foPass(e) {
  if (foF.cluster.length && !foF.cluster.includes(e.cluster) && !(e.own && foF.cluster.includes('own'))) return false;
  if (foF.ns.length && !(e.type === 'workload' && foF.ns.includes(e.ns))) return false;
  if (foRecFilter() && !e.recs.some(foRecPass)) return false;
  const q = foF.q.toLowerCase();
  return !q || `${e.type} ${e.name} ${e.ns || ''} ${e.wkind || ''} ${e.node || ''} ${e.recs.map((rc) => `${rc.kind} ${rc.title} ${rc.reason}`).join(' ')}`.toLowerCase().includes(q);
}
const foSave = (list) => list.reduce((a, e) => a + e.recs.filter((rc) => foLive(rc) && foRecPass(rc)).reduce((b, rc) => b + (rc.monthly > 0 ? rc.monthly : 0), 0), 0);
const foTierCounts = (list) => { const t = {}; for (const e of list) for (const rc of e.recs) if (foLive(rc) && foRecPass(rc)) t[foTier(rc)] = (t[foTier(rc)] || 0) + 1; return t; };
const foPills = (list) => { const t = foTierCounts(list); return FO_TIERS.filter(([k]) => t[k]).map(([k, , cls]) => GK.pill(cls, `${t[k]} ${k}`, `${t[k]} recommendation${t[k] === 1 ? '' : 's'}${k === 'other' ? ' without an amount' : ` saving ${k === 'small' ? 'under 20' : `${FO_TIERS.find((x) => x[0] === k)[1]} or more`} a month`}`, { 'data-save-count': k })); };
const foWorst = (list) => { const t = foTierCounts(list); return (FO_TIERS.find(([k]) => t[k]) || ['none'])[0]; };
const FO_EDGE = { large: 'var(--sv-high)', medium: 'var(--sv-medium)', small: 'var(--sv-low)', other: 'var(--sv-info)', none: 'var(--line)' };
/** CPU and memory: used of what is requested, summed over the workloads that report both. */
function foUse(list) {
  let cr = 0, cu = 0, mr = 0, mu = 0, n = 0;
  for (const e of list) { const w = e.w; if (!w) continue; if (typeof w.cpu.request === 'number' && typeof w.cpu.usage === 'number') { cr += w.cpu.request; cu += w.cpu.usage; n++; } if (typeof w.memory.request === 'number' && typeof w.memory.usage === 'number') { mr += w.memory.request; mu += w.memory.usage; } }
  return n ? { cpu: foPct(cu, cr), mem: foPct(mu, mr) } : null;
}
/** One group of the page: its header shows the cost a month, the requests used, the idle money and the pills. */
function foGroup(id, depth, kind, name, list, body, o = {}) {
  const worst = foWorst(list);
  const open = GK.isOpen(foF, id, depth === 0 || !!foF.q || (worst === 'large' && foAuto-- > 0));
  const cur = o.cur !== undefined ? o.cur : list[0] ? list[0].currency : '';
  const facts = [o.cost !== undefined && o.cost !== null ? h('span', { class: 'fo-gc', 'data-group-cost': String(o.cost) }, `${infraMoney(o.cost, cur)}/mo`) : null,
    o.use ? h('span', { class: 'fo-gu', 'data-group-use': `${o.use.cpu},${o.use.mem}` }, `CPU ${o.use.cpu === null ? '–' : `${o.use.cpu}%`} · mem ${o.use.mem === null ? '–' : `${o.use.mem}%`} used`) : null,
    o.idle ? h('span', { class: 'fo-gi', 'data-group-idle': String(o.idle[1]) }, `${o.idle[0]} ${infraMoney(o.idle[1], cur)}`) : null];
  const pills = foPills(list);
  return GK.group({ id, depth, kind, kindLabel: o.kindLabel, name, open, edge: FO_EDGE[worst], attrs: { 'data-worst': worst, ...(o.attrs || {}) }, env: o.env, sub: o.sub, onToggle: () => { GK.flip(foF, id); foApply(`[data-wg-toggle="${CSS.escape(id)}"]`); }, body,
    extra: h('span', { class: 'fo-gf' }, facts), pills: pills.length ? pills : h('span', { class: 'wd-none' }, 'no recommendation') });
}
/** A row: the tick for bulk actions, then one line (name, cost, requested → used, the recommendation); a click opens it. */
function foRow(e) {
  const recs = e.recs.filter(foRecPass);
  const live = recs.filter(foLive);
  const cards = live.map((rc) => rc.card).filter(Boolean);
  const open = foRowOpen.has(e.key);
  const top = [...live].sort((a, b) => b.monthly - a.monthly)[0] || recs[0];
  const w = e.w;
  const el = h('div', { class: `wr fo-r${open ? ' open' : ''}`, 'data-fo-row': e.key, 'data-type': e.type, ...(cards.length ? { 'data-fid': cards.map((c) => c.id).join(',') } : {}) },
    GK.tick(cards, foPick, `${e.name}${top ? ` · ${top.title}` : ''}`),
    h('button', { type: 'button', class: 'wr-l', 'aria-expanded': String(open), 'data-wr-toggle': e.key, onclick: () => {
      if (foRowOpen.has(e.key)) foRowOpen.delete(e.key); else foRowOpen.add(e.key);
      const n = foRow(e); el.replaceWith(n); n.querySelector('[data-wr-toggle]').focus({ preventScroll: true });
    } },
      h('span', { class: 'wr-t fo-n' }, e.type === 'workload' ? [h('span', { class: 'wr-id' }, e.wkind), ` ${e.name}`] : e.type === 'node' ? [h('span', { class: 'wr-id' }, 'node'), ` ${e.name}`] : 'About the cluster'),
      e.type !== 'cluster' ? h('span', { class: 'fo-c', 'data-cost': e.monthly === null ? '' : String(e.monthly) }, e.monthly === null ? (e.type === 'node' ? 'unpriced' : 'cost –') : `${infraMoney(e.monthly, e.currency)}/mo`) : null,
      w ? h('span', { class: 'wr-o fo-u', title: 'CPU cores and memory GiB: requested → used now' }, `CPU ${foNum(w.cpu.request)}→${foNum(w.cpu.usage)} · ${foNum(w.memory.request, 1)}→${foNum(w.memory.usage, 1)} GiB`)
        : e.type === 'node' && e.n ? h('span', { class: 'wr-o fo-u' }, `${e.n.allocatedPercent}% allocated · ${e.n.instanceType || e.n.provider || '–'}`) : null,
      top ? h('span', { class: `wd-pill ${(FO_TIERS.find((t) => t[0] === foTier(top)) || [])[2] || 'sv-info'} fo-rec`, 'data-rec': top.kind }, h('i', { 'aria-hidden': 'true' }), `${foKindName(top.kind)}${top.monthly > 0 ? ` −${infraMoney(top.monthly, top.currency)}` : ''}`) : null,
      top && foOver(e, top) ? h('span', { class: 'fo-over', 'data-saving-over': '', title: 'The saving is more than this workload costs: check the report' }, 'check') : null,
      recs.length > 1 ? h('span', { class: 'wr-id' }, `+${recs.length - 1}`) : null,
      recs.some((rc) => rc.fresh) ? h('span', { class: 'wr-new', title: 'first seen since the reading before the last one' }, 'new') : null),
    open ? foDetails(e, recs) : null);
  return el;
}
/** A saving larger than the workload's own monthly cost: a figure of the report to check, not money to count on. */
const foOver = (e, rc) => e.type === 'workload' && e.monthly !== null && rc.monthly > e.monthly + 0.005;
/** Who suggested a recommendation: FinOps Operator's own candidate, or dop's reading of its figures. */
const foFrom = (rc) => { const f = rc.card || rc.muted; return f && f.data && f.data.derived === 'dop' ? 'suggested by dop from FinOps data' : rc.kind === 'idle' || rc.kind === 'unpriced' ? 'suggested by dop from FinOps data' : 'FinOps Operator'; };
function foDetails(e, recs) {
  const kv = (t, ...v) => [h('dt', {}, t), h('dd', {}, ...v)];
  const w = e.w, n = e.n;
  return h('div', { class: 'wr-d', 'data-wr-details': e.key },
    h('dl', { class: 'wr-kv' },
      e.type === 'workload' ? kv('Where', `cluster ${e.cluster} · namespace ${e.ns}${e.node ? ` · node ${e.node}` : ''}${w && w.pods ? ` · ${many(w.pods, 'pod')}` : ''}`) : null,
      w ? kv('Requested → used', `CPU ${foNum(w.cpu.request)} → ${foNum(w.cpu.usage)} cores (${foPct(w.cpu.usage, w.cpu.request) ?? '–'}%) · memory ${foNum(w.memory.request, 1)} → ${foNum(w.memory.usage, 1)} GiB (${foPct(w.memory.usage, w.memory.request) ?? '–'}%)`) : e.type === 'workload' ? kv('Requested → used', 'Not in this CostReport (it lists no workloads): the figure comes with a FinOps Operator that writes them.') : null,
      e.type !== 'cluster' ? kv('Cost', e.monthly === null ? 'not known' : `${infraMoney(e.monthly, e.currency)} a month`) : null,
      n ? kv('Node', `${n.provider || '–'} · ${n.instanceType || '–'} · price from ${n.source}${n.bareMetal ? ' · bare metal' : ''} · ${n.allocatedPercent}% allocated`) : null),
    recs.length ? recs.map((rc) => h('div', { class: 'fo-rd', 'data-rec-detail': rc.kind },
      h('dl', { class: 'wr-kv' }, kv('Recommendation', rc.title), foOver(e, rc) ? kv('Check', h('span', { class: 'fo-over', 'data-saving-over-note': '' }, `This saving (${infraMoney(rc.monthly, rc.currency)}) exceeds the workload's cost (${infraMoney(e.monthly, e.currency)} a month): check the report before acting on it.`)) : null, kv('Why', rc.reason || '–'), rc.card || rc.muted ? kv('How', (rc.card || rc.muted).proposal || '–') : null,
        rc.risk ? kv('Risk', rc.risk) : null, kv('From', h('span', { class: 'fsrc', 'data-from': foFrom(rc) }, foFrom(rc)))),
      rc.muted ? h('div', { class: 'wr-note', 'data-muted': rc.muted.key }, `Muted by ${rc.muted.muted.by} ${ago(rc.muted.muted.at)} · ${untilText(rc.muted.muted)} · “${rc.muted.muted.reason}” `,
        (() => { const un = h('button', { type: 'button', class: 'btn ghost', 'data-unmute': rc.muted.id, onclick: () => act(un, () => findingAct('unmute', [rc.muted.id]), 'Unmuted: it is back in the list') }, 'Unmute'); return un; })())
        : rc.card ? findingActions(rc.card, { compact: true })
          : h('p', { class: 'wr-note', 'data-no-actions': '' }, rc.monthly > 0 ? 'dop makes a finding of it at its next read: Mute, Ticket and Fix come with it.' : 'No amount to save: nothing to act on here.')))
      : h('p', { class: 'wr-note', 'data-no-rec': '' }, 'No recommendation: its requests are near its usage, or FinOps has no figure for it.'));
}
/** The rows of a group, the bulk bar over them, a page at a time. */
function foRows(id, list) {
  const sorted = [...list].sort((a, b) => (foF.sort === 'saving' ? foSave([b]) - foSave([a]) : 0) || (b.monthly ?? -1) - (a.monthly ?? -1) || foSave([b]) - foSave([a]) || a.name.localeCompare(b.name));
  const root = GK.rows(id, sorted, foRow, foMore);
  root.setAttribute('data-wg-bulk-root', id);
  const can = sorted.flatMap((e) => e.recs.filter((rc) => foLive(rc) && foRecPass(rc) && rc.card).map((rc) => rc.card));
  return [GK.bulk(root, can, foPick), root];
}
const foGroupOrder = (a, b) => (foF.sort === 'saving' ? b.save - a.save || (b.cost ?? -1) - (a.cost ?? -1) : (b.cost ?? -1) - (a.cost ?? -1) || b.save - a.save) || a.name.localeCompare(b.name);
/** One cluster: its own rows (idle, unpriced), then by namespace, or by node then namespace; workloads in rows. */
// a group with a large saving opens by itself, the first FO_AUTO of a cluster only (as Ward)
const FO_AUTO = 8;
let foAuto = FO_AUTO;
function foCluster(x, list) {
  foAuto = FO_AUTO;
  const c = x.cost;
  const cur = c ? c.currency : '';
  const id0 = x.cluster;
  const nsCost = new Map(c ? c.namespaces.map((n) => [n.name, n.monthly]) : []);
  const env = envChip(wardEnvOf(x));
  const all = foLast.all.filter((e) => e.cluster === x.cluster);
  return foGroup(id0, 0, 'cluster', `Cluster ${x.cluster}`, list, () => {
    if (!c) return h('p', { class: 'wd-none', 'data-empty': '' }, 'No CostReport with a sample yet.');
    const out = [];
    if (!c.priced) out.push(h('div', { class: 'od-banner', 'data-unpriced': '' }, `No node of this cluster has a price (${c.coverage.unpriced} of ${c.coverage.nodes}): every amount here is 0. Add a PriceBook with the machines' monthly price.`));
    if (!(c.workloads || []).length) out.push(h('p', { class: 'muted small od-note', 'data-finops-gap': '' }, 'This CostReport lists no workloads (FinOps Operator 0.1 writes namespaces, nodes and savings): the workloads here are its right-size candidates, without their cost or requests.'));
    const self = list.filter((e) => e.type === 'cluster' && e.recs.some(foRecPass));
    if (self.length) out.push(...foRows(`${id0}/c`, self));
    const wl = list.filter((e) => e.type === 'workload');
    const nodes = list.filter((e) => e.type === 'node');
    if (!list.length) return [...out, h('p', { class: 'wd-none', 'data-empty': '' }, 'Nothing matches the filters.')];
    const byNs = (rowsOf, pre, depth) => {
      const m = new Map();
      for (const e of rowsOf) { if (!m.has(e.ns)) m.set(e.ns, []); m.get(e.ns).push(e); }
      // namespaces with a cost but no workload listed are groups too (unfiltered), so the costs add up
      if (!foRecFilter() && !foF.q && depth === 1 && !foF.ns.length) for (const n of c.namespaces) if (n.name !== '(idle)' && !m.has(n.name)) m.set(n.name, []);
      if (foF.ns.length) for (const k of [...m.keys()]) if (!foF.ns.includes(k)) m.delete(k);
      return [...m.entries()].map(([ns, rs]) => ({ ns, rs, name: ns, cost: depth === 1 ? nsCost.get(ns) ?? (rs.some((e) => e.monthly !== null) ? rs.reduce((a, e) => a + (e.monthly || 0), 0) : null) : rs.some((e) => e.monthly !== null) ? rs.reduce((a, e) => a + (e.monthly || 0), 0) : null, save: foSave(rs) }))
        .sort(foGroupOrder).map((g) => {
          const id = `${pre}/ns:${g.ns}`;
          const over = g.rs.reduce((a, e) => a + e.recs.filter((rc) => rc.kind === 'right-size' && foLive(rc)).reduce((b, rc) => b + rc.monthly, 0), 0);
          return foGroup(id, depth, 'namespace', g.ns, g.rs, () => (g.rs.length ? foRows(id, g.rs) : h('p', { class: 'wd-none' }, 'No workload of it is listed: the CostReport has its cost only.')),
            { cur, cost: g.cost, use: foUse(g.rs), idle: over > 0 ? ['over-requested', over] : null, attrs: { 'data-fo-ns': g.ns } });
        });
    };
    if (foF.by === 'node') {
      const m = new Map(nodes.map((e) => [e.name, { e, rs: [] }]));
      const loose = [];
      for (const e of wl) { if (e.node && m.has(e.node)) m.get(e.node).rs.push(e); else if (e.node && !foF.ns.length) { m.set(e.node, { e: null, rs: [e] }); } else loose.push(e); }
      // a filter that keeps a node's workloads keeps its group, without its own row when that row did not pass
      if (foF.ns.length || foRecFilter() || foF.q) for (const n of c.nodes) if (!m.has(n.name)) { const rs = wl.filter((e) => e.node === n.name); if (rs.length) m.set(n.name, { e: null, rs }); }
      const groups = [...m.entries()].map(([name, g]) => ({ name, g, cost: g.e ? g.e.monthly : null, save: foSave([...(g.e ? [g.e] : []), ...g.rs]) })).filter((x2) => x2.g.e || x2.g.rs.length).sort(foGroupOrder);
      // 100 nodes: 50 groups at a time
      out.push(GK.rows(`${id0}/by-node`, groups, ({ name, g, cost }) => {
        const id = `${id0}/node:${name}`;
        const n = g.e && g.e.n;
        const mine = [...(g.e ? [g.e] : []), ...g.rs];
        return foGroup(id, 1, 'node', name, mine, () => [g.e ? foRows(`${id}/self`, [g.e]) : null, ...byNs(g.rs, id, 2)],
          { cur, cost, use: foUse(g.rs), idle: n && n.source !== 'unpriced' && n.allocatedPercent < 100 ? ['idle', n.monthly * (1 - n.allocatedPercent / 100)] : null, env: envChip(fleetEnv.get(`server:${name}`)), sub: n ? `${n.allocatedPercent}% allocated` : '', attrs: { 'data-fo-node': name } });
      }, foMore));
      if (loose.length) out.push(foGroup(`${id0}/node:?`, 1, 'node', 'node not reported', loose, () => byNs(loose, `${id0}/node:?`, 2), { cur, use: foUse(loose) }));
    } else {
      out.push(...byNs(wl, id0, 1));
      if (nodes.length) {
        const id = `${id0}/nodes`;
        const cost = nodes.some((e) => e.monthly !== null) ? nodes.reduce((a, e) => a + (e.monthly || 0), 0) : null;
        out.push(foGroup(id, 1, 'nodes', `${many(nodes.length, 'node')}`, nodes, () => foRows(id, nodes), { cur, kindLabel: 'servers', cost, idle: c.priced ? ['idle', c.monthly.idle] : null, attrs: { 'data-fo-nodes': '' } }));
      }
    }
    if (c.groups.length && !foRecFilter() && !foF.q) {
      const dims = [...new Set(c.groups.map((g) => g.dimension).filter(Boolean))];
      out.push(h('details', { class: 'mutedf wg-muted', 'data-fo-labels': x.cluster }, h('summary', {}, `By label: ${dims.join(', ') || 'groups'} (${c.groups.length})`),
        odTable(['Group', 'Name', 'Monthly'], c.groups.map((g) => h('tr', { 'data-group': `${g.dimension || ''}/${g.name}` }, h('td', { class: 'muted' }, g.dimension || '–'), h('td', { class: 'odm' }, g.name), h('td', { class: 'odm' }, infraMoney(g.monthly, cur)))))));
    }
    return out;
  }, { cur, env, sub: x.own ? 'this cluster' : 'through its agent', cost: c && c.priced ? c.monthly.total : null, use: foUse(all.filter((e) => e.type === 'workload')), idle: c && c.priced ? ['idle', c.monthly.idle] : null, attrs: { 'data-fo-cluster': x.cluster } });
}
/** The monthly cost's trend for a tile: scaled to its own readings, so a move of a few euros shows. */
const foSpark = (pts, label) => GK.spark(pts.map((p) => ({ at: p.at, v: p.monthly })), { label, min: 0, minSpan: 0.01, color: 'var(--o-fo)', attrs: { 'data-cost-trend': String(pts.length) } });
/** The split of a cluster's monthly cost: compute in use, storage, network (load balancers), idle; in proportion. */
function foSplit(c, label) {
  const used = Math.max(0, c.monthly.compute - c.monthly.idle);
  /** @type {[string, number, string][]} */
  const parts = [['fo-s-compute', used, 'compute in use'], ['fo-s-storage', c.monthly.storage, 'storage'], ['fo-s-network', c.monthly.loadBalancer, 'network'], ['fo-s-idle', c.monthly.idle, 'idle']]
    .map(([k, v, l]) => [k, Math.round(v * 100) / 100, l]);
  return GK.seg(parts, label, { 'data-cost-split': parts.map((p) => p[1]).join(',') });
}
function foTile(x, source) {
  const c = x.cost;
  const m = (n) => infraMoney(n, c ? c.currency : '');
  const pts = (x.trend || []).filter((p) => typeof p.monthly === 'number' && (!c || !p.currency || p.currency === c.currency));
  const share = c && c.monthly.total ? Math.round((c.monthly.idle / c.monthly.total) * 100) : null;
  const was = pts.length > 1 ? pts[0].monthly : null;
  const name = `Cluster ${x.cluster}`;
  const top = c ? [...c.savings].sort((a, b) => b.monthly - a.monthly)[0] : null;
  const line = !c ? 'No CostReport with a sample yet' : !c.priced ? `no node has a price (${c.coverage.unpriced} of ${c.coverage.nodes})`
    : `idle ${share}% · ${m(c.monthly.idle)}${was !== null && Math.abs(was - c.monthly.total) >= 0.01 ? ` · ${c.monthly.total > was ? 'up' : 'down'} from ${m(was)}` : ''}`;
  const tone = !c ? 'wt' : !c.priced ? 'you' : share >= 30 ? 'you' : 'ok';
  const spark = c && c.priced ? foSpark(pts, `monthly cost of ${x.cluster}, last ${pts.length} readings: ${pts.map((p) => m(p.monthly)).join(', ')}`) : null;
  return flipCard({ key: `kpi:fo-${x.cluster}`, label: name, cls: 'wd-tile', attrs: { 'data-kpi': `fo-${x.cluster}`, 'data-fo-tile': x.cluster },
    front: [h('div', { class: 'wd-tf' },
      h('div', { class: 'wd-tl' }, h('div', { class: 'wd-tn' }, name, envChip(wardEnvOf(x))),
        h('div', { class: 'wd-ts', 'data-fo-total': c ? String(c.monthly.total) : '' }, c && c.priced ? [(Math.round(c.monthly.total * 100) / 100).toFixed(2), h('small', {}, `${c.currency}/mo`)] : '–'),
        h('div', { class: 'wd-tt' }, h('i', { class: `wd-tdot ${tone}`, 'aria-hidden': 'true' }), h('span', { title: line, 'data-fo-idle': share === null ? '' : String(share) }, line))),
      spark ? h('div', { class: 'wd-tsp' }, spark) : null),
    c ? h('div', { class: 'wd-tb' }, foSplit(c, `cost of ${x.cluster} a month`),
      h('div', { class: 'wd-tpills fo-top', 'data-fo-top': top ? top.kind : '' }, top && top.monthly > 0 ? h('span', { class: 'wd-none', title: `${top.kind} ${top.target}: ${top.reason}` }, `top saving ${m(top.monthly)}`) : h('span', { class: 'wd-none' }, 'no saving found'))) : null],
    back: c ? fbBack(name, null,
      fbList([['Compute', m(c.monthly.compute)], ['Storage', m(c.monthly.storage)], ['Network', m(c.monthly.loadBalancer)], ['Idle', m(c.monthly.idle)], ['This period', m(c.period.total)]], { key: `fo-${x.cluster}`, max: 5 }),
      h('p', { class: 'fb-none', style: 'margin:0', 'data-finops-facts': '' }, `${c.coverage.priced} of ${c.coverage.nodes} nodes priced · ${c.currency}${c.fxRate ? ` · 1 USD = ${c.fxRate} ${c.currency} (${c.fxSource || 'source unknown'})` : ''} · usage ${c.usageSource || 'unknown'} · last sample ${c.lastSample ? ago(c.lastSample) : 'never'}`))
      : [h('div', { class: 'fb-h' }, h('b', {}, name)), h('p', { class: 'fb-none', style: 'margin:0' }, line)],
    open: { href: foHref(source, { cluster: [x.own ? 'own' : x.cluster] }), text: 'Only this cluster' } });
}
/** The filter chips: cluster, namespace (the costliest first, the rest behind "+N more"), kind; the saving's floor; new. */
function foChips(all, d) {
  const n = (p) => all.filter(p).length;
  const tog = (k, v) => { foF[k] = foF[k].includes(v) ? foF[k].filter((x) => x !== v) : [...foF[k], v]; foApply(`[data-wf-${k}="${CSS.escape(v)}"]`); };
  const recs = all.flatMap((e) => e.recs);
  const kinds = [...new Set(recs.map((rc) => rc.kind))].sort();
  const nsCost = new Map();
  for (const e of all) if (e.type === 'workload') nsCost.set(e.ns, (nsCost.get(e.ns) || 0) + (e.monthly || 0) + foSave([e]) / 1000);
  const nss = [...nsCost.keys()].sort((a, b) => nsCost.get(b) - nsCost.get(a) || a.localeCompare(b));
  const any = foF.cluster.length || foF.ns.length || foF.kind.length || foF.min || foF.fresh || foF.rec || !foF.muted || foF.q;
  const min = h('input', { type: 'number', min: '0', step: '1', inputmode: 'decimal', class: 'fo-min', value: foF.min ? String(foF.min) : '', placeholder: '0', 'aria-label': 'Smallest saving a month', 'data-wf-min': '',
    onchange: (e) => { const v = Number(e.target.value); const n = Number.isFinite(v) && v > 0 ? v : 0; if (n === foF.min) return; foF.min = n; foApply('[data-wf-min]'); } });
  return h('div', { class: 'wf-rows', 'data-fo-chips': '' },
    GK.chips('Group by', [GK.chip({ 'data-wf-by': 'namespace' }, foF.by === 'namespace', 'namespace', null, () => { foF.by = 'namespace'; foF.t = []; foApply('[data-wf-by=namespace]'); }),
      GK.chip({ 'data-wf-by': 'node' }, foF.by === 'node', 'node', null, () => { foF.by = 'node'; foF.t = []; foApply('[data-wf-by=node]'); })]),
    GK.chips('Sort', [GK.chip({ 'data-wf-sort': 'cost' }, foF.sort === 'cost', 'cost', null, () => { foF.sort = 'cost'; foApply('[data-wf-sort=cost]'); }),
      GK.chip({ 'data-wf-sort': 'saving' }, foF.sort === 'saving', 'saving', null, () => { foF.sort = 'saving'; foApply('[data-wf-sort=saving]'); })]),
    d.clusters.length > 1 ? GK.chips('Cluster', d.clusters.map((x) => GK.chip({ 'data-wf-cluster': x.cluster }, foF.cluster.includes(x.cluster) || (x.own && foF.cluster.includes('own')), x.cluster, n((e) => e.cluster === x.cluster && e.type === 'workload'),
      () => { if (x.own && foF.cluster.includes('own')) { foF.cluster = foF.cluster.filter((c) => c !== 'own' && c !== x.cluster); foApply(); } else tog('cluster', x.cluster); })), { key: 'cluster' }) : null,
    nss.length > 1 ? GK.chips('Namespace', nss.map((ns) => GK.chip({ 'data-wf-ns': ns }, foF.ns.includes(ns), ns, n((e) => e.type === 'workload' && e.ns === ns), () => tog('ns', ns))), { key: 'ns', max: 12, open: () => foNsAll, onMore: () => { foNsAll = true; foApply('[data-wf-group=ns] .chip'); } }) : null,
    kinds.length ? GK.chips('Recommendation', kinds.map((k) => GK.chip({ 'data-wf-kind': k }, foF.kind.includes(k), foKindName(k), recs.filter((rc) => rc.kind === k).length, () => tog('kind', k))), { key: 'kind' }) : null,
    h('div', { class: 'wf-g', role: 'group', 'aria-label': 'Show' }, h('span', { class: 'wf-l' }, 'Show'),
      h('label', { class: 'chip fo-minl' }, 'saving ≥', min, h('span', {}, all[0] ? all[0].currency || '' : '')),
      GK.chip({ 'data-wf-rec': '' }, foF.rec, 'With a recommendation', n((e) => e.recs.length > 0 && e.type !== 'cluster'), () => { foF.rec = !foF.rec; foApply('[data-wf-rec]'); }),
      GK.chip({ 'data-wf-new': '' }, foF.fresh, 'New since last report', recs.filter((rc) => rc.fresh).length, () => { foF.fresh = !foF.fresh; foApply('[data-wf-new]'); }),
      GK.chip({ 'data-wf-muted': foF.muted ? 'shown' : 'hidden', title: 'Recommendations muted in dop' }, foF.muted, foF.muted ? 'Muted shown' : 'Muted hidden', recs.filter((rc) => rc.muted).length, () => { foF.muted = !foF.muted; foApply('[data-wf-muted]'); })),
    any ? h('button', { type: 'button', class: 'btn ghost small', 'data-wf-clear': '', onclick: () => { Object.assign(foF, { cluster: [], ns: [], kind: [], min: 0, fresh: false, rec: false, muted: true, q: '' }); const s = document.querySelector('[data-fo-q]'); if (s) s.value = ''; foApply(); } }, 'Clear filters') : null);
}
const foShownText = (shown, all) => { const w = (l) => l.filter((e) => e.type === 'workload').length; const r = (l) => l.reduce((a, e) => a + e.recs.filter(foRecPass).length, 0); return shown.length === all.length ? `${many(w(all), 'workload')} · ${many(r(all), 'recommendation')}` : `${w(shown)} of ${many(w(all), 'workload')} · ${many(r(shown), 'recommendation')}`; };
let foApplying = false;
function foApply(focus) {
  // a field that loses the focus while it is replaced fires its change again: one redraw at a time
  if (foApplying) return;
  foApplying = true;
  try { foDraw(focus); } finally { foApplying = false; }
}
function foDraw(focus) {
  GK.write(FO_Q, foF);
  const sec = document.querySelector('[data-fo-findings]');
  if (!sec || !foLast) return;
  const { all, d } = foLast;
  const shown = all.filter(foPass);
  sec.querySelector('[data-fo-chips]').replaceWith(foChips(all, d));
  sec.querySelector('[data-fo-shown]').textContent = foShownText(shown, all);
  sec.querySelector('[data-fo-groups]').replaceWith(foGroups(d, shown));
  if (focus) { const el = sec.querySelector(focus); if (el) el.focus({ preventScroll: true }); }
}
function foGroups(d, shown) {
  const clusters = d.clusters.filter((x) => !foF.cluster.length || foF.cluster.includes(x.cluster) || (x.own && foF.cluster.includes('own')));
  return h('div', { class: 'wd-groups', 'data-fo-groups': '' }, clusters.map((x) => h('div', { 'data-finops-cluster': x.cluster }, foCluster(x, shown.filter((e) => e.cluster === x.cluster)))));
}
function finopsDash(d, r = {}, source = '') {
  GK.read(FO_Q, foF);
  const placement = opFindings(r, 'finops', (f) => clusterOf(f) === '(all)', 'Across clusters');
  if (!d.clusters.length) return [missingBanner(d), opFindings(r, 'finops'), odEmpty('No CostReport has been read yet.')];
  const all = foEntries(d, r);
  foLast = { all, d, source };
  const live = new Set(all.flatMap((e) => e.recs.filter((rc) => rc.card).map((rc) => rc.card.id)));
  for (const k of [...foPick.keys()]) if (!live.has(k)) foPick.delete(k);
  const shown = all.filter(foPass);
  return [missingBanner(d),
    h('div', { class: 'wd-tiles', role: 'group', 'aria-label': 'Cost of each cluster', 'data-fo-tiles': '' }, d.clusters.map((x) => foTile(x, source))),
    placement,
    h('section', { class: 'wd-find', 'data-fo-findings': '', 'aria-label': 'Cost by cluster, namespace or node, and workload' },
      h('div', { class: 'wf' }, GK.head({ F: foF, title: 'Cost and savings', shown: foShownText(shown, all), shownAttr: 'data-fo-shown', placeholder: 'search: workload, namespace, node…', searchLabel: 'Search the workloads', qAttr: 'data-fo-q', apply: () => foApply() }),
        foChips(all, d)),
      foGroups(d, shown)),
    h('p', { class: 'muted', 'data-finops-note': '' }, 'Infrastructure cost as FinOps Operator reports it, in its currency (rate × 730 h a month); never model spend. Saving sizes: large 100 or more a month, medium 20 or more, small under 20. ',
      h('a', { href: '#inbox' }, 'New and changed findings are in the Inbox'), ` · source ${source}`)];
}
/** Severities dop makes a finding of (Mute · Ticket · Fix); low and info are counted by Ward only. */
const WARD_ACTED = ['critical', 'high', 'medium'];
const sevRank = (l) => { const i = WARD_SEV.indexOf(l); return i < 0 ? WARD_SEV.length : i; };
const wardF = GK.blank(WARD_Q);
/** What the page last drew from, so a filter redraws the findings in place (no new read). */
let wardLast = null;
const wardRowOpen = new Set();
const wardMutedOpen = new Set();
/** Rows shown in each group past the first page ("Show more"), by group id: kept through redraws. */
const wardMore = new Map();
/** Findings ticked for a bulk action, by finding id: kept through redraws, dropped when acted on. */
const wardPick = new Map();
const wardRead = () => GK.read(WARD_Q, wardF);
const wardQuery = (f = wardF) => GK.query(WARD_Q, f);
const wardWrite = () => GK.write(WARD_Q, wardF);
/** "Kind namespace/name" or "Kind name" (the one-line subject) in parts, for a finding without them. */
function wardSplit(s) {
  const m = /^(\S+)\s+(?:([^/\s]+)\/)?(.+)$/.exec(s || '');
  return m ? { kind: m[1], namespace: m[2] || '', name: m[3] } : { kind: '', namespace: '', name: s || '' };
}
/** Every finding of the page as one entry: Ward's row with the dop finding made of it (open, filed or muted), if any. */
function wardEntries(d, r) {
  const own = d.clusters.find((x) => x.own);
  const clOf = (f) => clusterOf(f) || (own ? own.cluster : '');
  const k = (cl, name) => `${cl}\n${name}`;
  const open = new Map(), muted = new Map(), other = [];
  for (const f of r.cards || []) if (f.data && f.data.ward) open.set(k(clOf(f), f.data.ward), f); else other.push([f, null]);
  for (const f of r.cardsMuted || []) if (f.data && f.data.ward) muted.set(k(clOf(f), f.data.ward), f); else other.push([null, f]);
  const out = [];
  const entry = (x, row, card, m, prevAt) => {
    const f = card || m || {};
    const fd = f.data || {};
    const subject = row ? row.subject : fd.subject || '';
    const where = row && row.where && row.where.kind ? row.where : wardSplit(subject);
    const level = row ? row.level : WARD_SEV.includes(fd.level) ? fd.level : f.severity === 'high' ? 'high' : f.severity === 'medium' ? 'medium' : 'low';
    return { key: `${x.cluster}/${row ? row.name : `f${f.id}`}`, cluster: x.cluster, own: x.own, row, card, muted: m, level, check: row ? row.checkID : fd.checkID || '',
      title: row ? row.title : f.title || '', category: (row ? row.category : fd.category) || 'other', where, subject, suppressed: !!(row && row.suppressed),
      fresh: !!(row && row.firstSeen && prevAt && row.firstSeen > prevAt) };
  };
  for (const x of d.clusters) {
    const pts = (x.trend || []).filter((p) => typeof p.score === 'number');
    // "new since the last scan": first seen after the reading before the last one
    const prevAt = pts.length > 1 ? pts[pts.length - 2].at : null;
    for (const row of x.security ? x.security.findings : []) {
      const key = k(x.cluster, row.name);
      out.push(entry(x, row, open.get(key) || null, muted.get(key) || null, prevAt));
      open.delete(key); muted.delete(key);
    }
  }
  // a dop finding without a row (past the rows read, or of a cluster not read now): kept, in the group of what it names
  const byName = new Map(d.clusters.map((x) => [x.cluster, x]));
  const at = (f) => byName.get(clOf(f)) || { cluster: clOf(f) || '?', own: !clusterOf(f) };
  for (const f of open.values()) out.push(entry(at(f), null, f, null, null));
  for (const f of muted.values()) out.push(entry(at(f), null, null, f, null));
  for (const [c, m] of other) out.push(entry(at(c || m), null, c, m, null));
  return out;
}
/** Where an entry is grouped below its cluster: [key, name, kind of group]. */
function wardPlace(e) {
  const w = e.where;
  if (!w.kind) return ['o', 'about this source', 'other'];
  if (w.kind === 'Node') return [`node:${w.name}`, w.name, 'node'];
  const ns = w.namespace || (w.kind === 'Namespace' ? w.name : '');
  return ns ? [`ns:${ns}`, ns, 'namespace'] : ['cs', 'cluster-scoped', 'cluster-scoped'];
}
const wardPass = (e) => {
  const q = wardF.q.toLowerCase();
  return (!wardF.cluster.length || wardF.cluster.includes(e.cluster) || (e.own && wardF.cluster.includes('own')))
    && (!wardF.sev.length || wardF.sev.includes(e.level)) && (!wardF.cat.length || wardF.cat.includes(e.category))
    && (!wardF.fresh || e.fresh) && (wardF.muted || !(e.muted || e.suppressed))
    && (!q || `${e.check} ${e.title} ${e.subject} ${e.level} ${e.category} ${e.row ? `${e.row.message} ${e.row.remediation}` : ''}`.toLowerCase().includes(q));
};
const wardIsMuted = (e) => !!(e.muted || e.suppressed);
const wardCounts = (list) => { const c = {}; for (const e of list) c[e.level] = (c[e.level] || 0) + 1; return c; };
const wardWorst = (list) => list.reduce((w, e) => (sevRank(e.level) < sevRank(w) ? e.level : w), 'none');
const wardEnvOf = (x) => fleetEnv.get(`cluster:${x.own ? 'own' : x.cluster}`) || fleetEnv.get(`cluster:${x.cluster}`);
/** The score's trend for a tile: scaled to its own readings (± 5 points), so a move of a few points shows; stretched to the box. */
function wardSpark(pts, label) {
  return GK.spark(pts.map((p) => ({ at: p.at, v: p.score })), { label, pad: 5, min: 0, max: 100, minSpan: 1, color: 'var(--o-wd)', attrs: { 'data-score-trend': String(pts.length) } });
}
/**
 * One cluster's flip tile, compact (coordinator 2026-12-22: at most 140 px): the name, the score and its move on the
 * left, the score's trend wide on the right, the bar of severities with their counts right below. The back (the counts,
 * the checks, "Only this cluster") scrolls inside the front's height.
 */
function wardTile(x, source) {
  const s = x.security;
  const c = s ? s.counts : null;
  const pts = (x.trend || []).filter((p) => typeof p.score === 'number');
  const was = pts.length > 1 ? pts[0].score : null;
  const move = !s ? 'Ward has written no SecurityReport here yet' : s.error ? `last scan failed: ${s.error}`
    : `${was !== null && s.score !== null && was !== s.score ? `${s.score > was ? 'up' : 'down'} from ${was} in ${pts.length} readings` : '100 = no reachable risk'} · ${s.generatedAt ? `scan ${ago(s.generatedAt)}` : 'no scan time'}`;
  const tone = !s ? 'wt' : s.error ? 'bad' : scoreCls(s.score) === 'warn' ? 'you' : scoreCls(s.score);
  const spark = s ? wardSpark(pts, `security score of ${x.cluster}, last ${pts.length} readings: ${pts.map((p) => p.score).join(', ')}`) : null;
  const name = `Cluster ${x.cluster}`;
  return flipCard({ key: `kpi:wd-${x.cluster}`, label: name, cls: 'wd-tile', attrs: { 'data-kpi': `wd-${x.cluster}`, 'data-ward-tile': x.cluster },
    front: [h('div', { class: 'wd-tf' },
      h('div', { class: 'wd-tl' }, h('div', { class: 'wd-tn' }, name, envChip(wardEnvOf(x))),
        h('div', { class: 'wd-ts' }, s && s.score !== null ? [String(s.score), h('small', {}, '/100')] : '–'),
        h('div', { class: 'wd-tt' }, h('i', { class: `wd-tdot ${tone}`, 'aria-hidden': 'true' }), h('span', { title: move }, move))),
      spark ? h('div', { class: 'wd-tsp' }, spark) : null),
    c ? h('div', { class: 'wd-tb' }, wardSeg(c, `findings of ${x.cluster}`), h('div', { class: 'wd-tpills' }, wardPills(c).length ? wardPills(c) : h('span', { class: 'wd-none' }, 'no finding'))) : null],
    back: c ? fbBack(name, null,
      fbList([['Critical and high', String(c.critical + c.high)], ['Medium', String(c.medium)], ['Low and info', String(c.low + c.info)], ['Suppressed in the cluster', String(c.suppressed)]], { key: `wd-${x.cluster}`, max: 4 }),
      h('p', { class: 'fb-none', style: 'margin:0', 'data-ward-tile-facts': '' }, `${s.checks} checks · ${Object.entries(s.byCategory || {}).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, v]) => `${n} ${v}`).join(', ') || 'no category'} · ${x.own ? 'this cluster' : 'through its DOP Cluster Agent'}`))
      : [h('div', { class: 'fb-h' }, h('b', {}, name)), h('p', { class: 'fb-none', style: 'margin:0' }, move)],
    open: { href: wardHref(source, { cluster: [x.own ? 'own' : x.cluster] }), text: 'Only this cluster' } });
}
/** Is a group open: a cluster always (it is the page); below it, only what holds a critical or high finding (or a search). */
// a critical or high group opens by itself, the first WARD_AUTO of a cluster only (a cluster of 100 nodes with a
// critical finding each would open them all); a person's toggle still opens or closes any of them
const WARD_AUTO = 8;
let wardAuto = WARD_AUTO;
const wardOpen = (id, worst, depth) => GK.isOpen(wardF, id, depth === 0 || !!wardF.q || ((worst === 'critical' || worst === 'high') && wardAuto-- > 0));
function wardToggle(id) {
  GK.flip(wardF, id);
  wardApply(`[data-wg-toggle="${CSS.escape(id)}"]`);
}
/** One group: a one-line header (a button) with its counts, its worst severity as the left edge; its body when open. */
function wardGroup(id, depth, kind, name, list, body, o = {}) {
  const live = list.filter((e) => !wardIsMuted(e));
  const worst = wardWorst(live);
  return GK.group({ id, depth, kind, name, open: wardOpen(id, worst, depth), edge: `var(--sv-${worst})`, attrs: { 'data-worst': worst }, env: o.env, sub: o.sub, onToggle: () => wardToggle(id), body,
    pills: live.length ? wardPills(wardCounts(live)) : h('span', { class: 'wd-none' }, list.length ? 'all muted' : 'no finding') });
}
/** A row: the box for bulk actions, then one line (severity, check, title, object); a click shows the details. */
function wardRow(e) {
  const c = e.card;
  const pick = GK.tick(c && !wardIsMuted(e) ? c : null, wardPick, `${e.title} · ${e.subject}`);
  const open = wardRowOpen.has(e.key);
  const obj = e.where.kind ? `${e.where.kind} ${e.where.name}` : '';
  const el = h('div', { class: `wr${open ? ' open' : ''}`, 'data-ward-finding': e.row ? e.row.name : e.key, 'data-level': e.level, ...(c ? { 'data-fid': String(c.id) } : {}), style: `--sv:var(--sv-${e.level})` },
    pick,
    h('button', { type: 'button', class: 'wr-l', 'aria-expanded': String(open), 'data-wr-toggle': e.key, onclick: () => {
      if (wardRowOpen.has(e.key)) wardRowOpen.delete(e.key); else wardRowOpen.add(e.key);
      const n = wardRow(e); el.replaceWith(n); n.querySelector('[data-wr-toggle]').focus({ preventScroll: true });
    } },
      h('span', { class: `wd-pill sv-${e.level} wr-sev`, 'data-severity': e.level }, h('i', { 'aria-hidden': 'true' }), e.level),
      h('code', { class: 'wr-id' }, e.check || '–'), h('span', { class: 'wr-t' }, e.title),
      e.fresh ? h('span', { class: 'wr-new', title: 'first seen since the scan before the last one' }, 'new') : null,
      obj ? h('span', { class: 'wr-o' }, obj) : null),
    open ? wardDetails(e) : null);
  return el;
}
function wardDetails(e) {
  const r = e.row;
  const f = e.card || e.muted;
  const kv = (t, ...v) => [h('dt', {}, t), h('dd', {}, ...v)];
  return h('div', { class: 'wr-d', 'data-wr-details': e.key },
    h('dl', { class: 'wr-kv' },
      kv('Why', (r && r.message) || (f && f.title) || '–'),
      kv('How to fix', (r && r.remediation) || (f && f.proposal) || '–'),
      r && r.evidence && r.evidence.length ? kv('Evidence', h('ul', { class: 'wr-ev' }, r.evidence.map((x) => h('li', {}, h('code', {}, x.path), x.value ? ` = ${x.value}` : '')))) : null,
      kv('Where', `${e.own ? `${e.cluster} (this cluster)` : `cluster ${e.cluster}`} · ${e.subject || '–'}`),
      r ? kv('Ranked', `rank ${r.rank || '–'} · exposure ${r.exposure || '–'} · ${e.category}${r.system ? ' · system workload' : ''}`) : null,
      r && r.controls && r.controls.length ? kv('Controls', r.controls.join(', ')) : null,
      r && r.firstSeen ? kv('First seen', ago(r.firstSeen)) : null),
    e.suppressed ? h('p', { class: 'wr-note', 'data-suppressed': '' }, 'Suppressed in the cluster (Ward\'s ignore annotation): counted there, not acted on here.')
      : e.muted ? h('div', { class: 'wr-note', 'data-muted': e.muted.key }, `Muted by ${e.muted.muted.by} ${ago(e.muted.muted.at)} · ${untilText(e.muted.muted)} · “${e.muted.muted.reason}” `,
        (() => { const un = h('button', { type: 'button', class: 'btn ghost', 'data-unmute': e.muted.id, onclick: () => act(un, () => findingAct('unmute', [e.muted.id]), 'Unmuted: it is back in the list') }, 'Unmute'); return un; })())
        : e.card ? findingActions(e.card, { compact: true })
          : h('p', { class: 'wr-note', 'data-no-actions': '' }, WARD_ACTED.includes(e.level) ? 'dop makes a finding of it at its next read: Mute, Ticket and Fix come with it.' : `${cap(e.level)} findings are counted by Ward only: there is nothing to mute, file or fix here.`));
}
/** Bulk actions inside one group: select all, then Mute… or Ticket each; on the ticked ones of this group only. */
const wardBulk = (root, list) => GK.bulk(root, list.filter((e) => e.card && !wardIsMuted(e)).map((e) => e.card), wardPick);
/** The findings of one cluster: by node or namespace, then by workload when it has more than one. */
function wardCluster(x, list) {
  const places = new Map();
  for (const e of list) { const [k, name, kind] = wardPlace(e); if (!places.has(k)) places.set(k, { k, name, kind, list: [] }); places.get(k).list.push(e); }
  const order = (a, b) => sevRank(wardWorst(a.list.filter((e) => !wardIsMuted(e)))) - sevRank(wardWorst(b.list.filter((e) => !wardIsMuted(e)))) || b.list.length - a.list.length || a.name.localeCompare(b.name);
  const byRank = (a, b) => sevRank(a.level) - sevRank(b.level) || ((a.row && a.row.rank) || 1e9) - ((b.row && b.row.rank) || 1e9) || a.key.localeCompare(b.key);
  const id0 = x.cluster;
  return wardGroup(id0, 0, 'cluster', `Cluster ${x.cluster}`, list, () => {
    if (!list.length) return h('p', { class: 'wd-none', 'data-empty': '' }, x.security ? 'No finding matches the filters.' : 'Ward has written no SecurityReport here yet.');
    wardAuto = WARD_AUTO;
    // the nodes and namespaces of a cluster, 50 at a time too
    return GK.rows(`${id0}/places`, [...places.values()].sort(order), (p) => {
      const id = `${x.cluster}/${p.k}`;
      const env = p.kind === 'node' ? envChip(fleetEnv.get(`server:${p.name}`)) : null;
      return wardGroup(id, 1, p.kind, p.name, p.list, () => {
        const live = p.list.filter((e) => !wardIsMuted(e)).sort(byRank), quiet = p.list.filter(wardIsMuted).sort(byRank);
        const loads = new Map();
        for (const e of live) { const w = e.where.kind ? `${e.where.kind}/${e.where.name}` : e.key; if (!loads.has(w)) loads.set(w, []); loads.get(w).push(e); }
        const seenW = new Set();
        const items = [];
        for (const e of live) {
          const w = e.where.kind ? `${e.where.kind}/${e.where.name}` : e.key;
          const mates = loads.get(w);
          // a node's or a namespace's own findings are the group itself: no workload group inside it
          const self = (p.kind === 'node' && e.where.kind === 'Node') || (p.kind === 'namespace' && e.where.kind === 'Namespace');
          if (mates.length < 2 || self) { items.push([e]); continue; }
          if (seenW.has(w)) continue;
          seenW.add(w);
          items.push([e, w, mates]);
        }
        // at most a page of rows at first (a namespace of 500 findings): "Show more" adds the next ones in place
        const root = GK.rows(id, items, ([e, w, mates]) => (w ? wardGroup(`${id}/${w}`, 2, 'workload', `${e.where.kind} ${e.where.name}`, mates, () => GK.rows(`${id}/${w}`, mates, wardRow, wardMore)) : wardRow(e)), wardMore);
        root.setAttribute('data-wg-bulk-root', id);
        const bulk = wardBulk(root, live);
        return [bulk, root, quiet.length ? h('details', { class: 'mutedf wg-muted', 'data-ward-muted': id, open: wardMutedOpen.has(id) ? '' : null, ontoggle: (ev) => { if (ev.target.open) wardMutedOpen.add(id); else wardMutedOpen.delete(id); } },
          h('summary', {}, `Muted (${quiet.length})`), h('div', { class: 'wg-rows' }, quiet.map(wardRow))) : null];
      }, { env });
    }, wardMore);
  }, { env: envChip(wardEnvOf(x)), sub: x.own ? 'this cluster' : 'through its agent' });
}
/** The filter chips: severity, category, cluster, new since the last scan, muted shown or hidden; with their counts. */
function wardChips(all, d) {
  const chip = (attrs, on, label, n, click) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), ...attrs, onclick: click }, label, n !== null ? h('b', {}, String(n)) : null);
  const tog = (k, v) => { wardF[k] = wardF[k].includes(v) ? wardF[k].filter((x) => x !== v) : [...wardF[k], v]; wardApply(`[data-wf-${k}="${CSS.escape(v)}"]`); };
  const n = (p) => all.filter(p).length;
  const cats = [...new Set(all.map((e) => e.category))].sort();
  const grp = (label, kids) => (kids.length ? h('div', { class: 'wf-g', role: 'group', 'aria-label': label }, h('span', { class: 'wf-l' }, label), kids) : null);
  const any = wardF.sev.length || wardF.cat.length || wardF.cluster.length || wardF.fresh || !wardF.muted || wardF.q;
  return h('div', { class: 'wf-rows', 'data-ward-chips': '' },
    grp('Severity', WARD_SEV.filter((l) => n((e) => e.level === l)).map((l) => chip({ 'data-wf-sev': l }, wardF.sev.includes(l), [h('i', { class: `wd-dot sv-${l}`, 'aria-hidden': 'true' }), l], n((e) => e.level === l), () => tog('sev', l)))),
    grp('Category', cats.length > 1 ? cats.map((c) => chip({ 'data-wf-cat': c }, wardF.cat.includes(c), c, n((e) => e.category === c), () => tog('cat', c))) : []),
    grp('Cluster', d.clusters.length > 1 ? d.clusters.map((x) => chip({ 'data-wf-cluster': x.cluster }, wardF.cluster.includes(x.cluster) || (x.own && wardF.cluster.includes('own')), x.cluster, n((e) => e.cluster === x.cluster),
      () => { if (x.own && wardF.cluster.includes('own')) { wardF.cluster = wardF.cluster.filter((c) => c !== 'own' && c !== x.cluster); wardApply(); } else tog('cluster', x.cluster); })) : []),
    grp('Show', [
      chip({ 'data-wf-new': '' }, wardF.fresh, 'New since last scan', n((e) => e.fresh), () => { wardF.fresh = !wardF.fresh; wardApply('[data-wf-new]'); }),
      chip({ 'data-wf-muted': wardF.muted ? 'shown' : 'hidden', title: 'Muted in dop or suppressed in the cluster: in a "Muted (n)" fold at the end of each group' }, wardF.muted, wardF.muted ? 'Muted shown' : 'Muted hidden', n(wardIsMuted), () => { wardF.muted = !wardF.muted; wardApply('[data-wf-muted]'); })]),
    any ? h('button', { type: 'button', class: 'btn ghost small', 'data-wf-clear': '', onclick: () => { Object.assign(wardF, { sev: [], cat: [], cluster: [], fresh: false, muted: true, q: '' }); const s = document.querySelector('[data-ward-q]'); if (s) s.value = ''; wardApply(); } }, 'Clear filters') : null);
}
/** Draw the chips and the groups again from what was read (a filter, a fold); `focus`: where the focus goes back. */
function wardApply(focus) {
  wardWrite();
  const sec = document.querySelector('[data-ward-findings]');
  if (!sec || !wardLast) return;
  const { all, d } = wardLast;
  const shown = all.filter(wardPass);
  sec.querySelector('[data-ward-chips]').replaceWith(wardChips(all, d));
  sec.querySelector('[data-ward-shown]').textContent = shown.length === all.length ? `${all.length} findings` : `${shown.length} of ${all.length} findings`;
  sec.querySelector('[data-ward-groups]').replaceWith(wardGroups(d, shown));
  if (focus) { const el = sec.querySelector(focus); if (el) el.focus({ preventScroll: true }); }
}
function wardGroups(d, shown) {
  const clusters = d.clusters.filter((x) => !wardF.cluster.length || wardF.cluster.includes(x.cluster) || (x.own && wardF.cluster.includes('own')));
  return h('div', { class: 'wd-groups', 'data-ward-groups': '' }, clusters.map((x) => h('div', { 'data-ward-cluster': x.cluster }, wardCluster(x, shown.filter((e) => e.cluster === x.cluster)))),
    // dop findings of a cluster this page did not read now
    [...new Set(shown.map((e) => e.cluster))].filter((c) => !d.clusters.some((x) => x.cluster === c)).map((c) => h('div', { 'data-ward-cluster': c }, wardCluster({ cluster: c, own: false, security: null, trend: [] }, shown.filter((e) => e.cluster === c)))));
}
function wardDash(d, source, r = {}) {
  wardRead();
  if (!d.clusters.length && !(r.cards || []).length) return [missingBanner(d), odEmpty('No SecurityReport has been read yet.')];
  const all = wardEntries(d, r);
  wardLast = { all, d, source };
  // a tick on what is muted, filed away or gone now is dropped
  const live = new Set(all.filter((e) => e.card && !wardIsMuted(e)).map((e) => e.card.id));
  for (const k of [...wardPick.keys()]) if (!live.has(k)) wardPick.delete(k);
  const shown = all.filter(wardPass);
  let qt;
  const search = h('input', { type: 'search', placeholder: 'search: check, object, text…', value: wardF.q, 'aria-label': 'Search the findings', 'data-ward-q': '', maxlength: '200',
    oninput: (e) => { clearTimeout(qt); qt = setTimeout(() => { wardF.q = e.target.value.trim(); wardApply(); }, 150); } });
  const fold = (g) => { wardF.g = g; wardF.t = []; wardApply(`[data-wg-${g === 'all' ? 'expand' : 'collapse'}]`); };
  return [missingBanner(d),
    d.clusters.filter((x) => x.security && x.security.error).map((x) => h('div', { class: 'od-banner bad', 'data-scan-error': x.cluster }, `Cluster ${x.cluster}: the last scan failed: ${x.security.error}`)),
    h('div', { class: 'wd-tiles', role: 'group', 'aria-label': 'Security of each cluster', 'data-ward-tiles': '' }, d.clusters.map((x) => wardTile(x, source))),
    h('section', { class: 'wd-find', 'data-ward-findings': '', 'aria-label': 'Findings by cluster, node or namespace, and workload' },
      h('div', { class: 'wf' },
        h('div', { class: 'wf-act' }, h('h2', {}, 'Findings'), h('span', { class: 'wd-shown', 'data-ward-shown': '' }, shown.length === all.length ? `${all.length} findings` : `${shown.length} of ${all.length} findings`), search,
          h('button', { type: 'button', class: 'btn ghost small', 'data-wg-expand': '', onclick: () => fold('all') }, 'Expand all'),
          h('button', { type: 'button', class: 'btn ghost small', 'data-wg-collapse': '', onclick: () => fold('none') }, 'Collapse all')),
        wardChips(all, d)),
      wardGroups(d, shown)),
    h('p', { class: 'muted' }, 'Ward ranks by severity and reachability (exposure × privilege × access). Medium and up are dop findings: Mute, Ticket or Fix them here. ',
      h('a', { href: '#inbox' }, 'New and changed findings are in the Inbox'), ` · source ${source}`)];
}

// ---- SKT
const PHASE_PILL = { Canary: 'warn', Evaluating: 'warn', Done: 'ok', RolledBack: 'bad', AwaitingApproval: 'you', AwaitingRollout: 'you', RollingOut: 'warn', Inconclusive: 'wt', Proposed: 'wt' };
const VERDICT_PILL = { improved: 'ok', regressed: 'bad', neutral: 'wt', inconclusive: 'wt' };
let sktQ = '';
let sktDet = '';
function sktDash(d) {
  const t = d.tiles;
  const watched = t.nodes + t.machines;
  const nodes = d.nodes.filter((n) => (!sktDet || n.symptoms.some((s) => s.split(' ')[0] === sktDet)) && (!sktQ || [n.name, n.policy, n.kernel, n.mode, ...n.applied.map((a) => a.key)].join(' ').toLowerCase().includes(sktQ.toLowerCase())));
  const gains = odCard('Gains from applied tuning', 'canary vs control · kept values', 'What the applied values buy, per resource. Only measured results count: an experiment that ended improved, or a value a machine kept because it helped.',
    h('div', { class: 'od-gauges', 'data-gains': '' }, d.gains.map((g) => h('div', { class: `od-gcard${g.best ? '' : ' idle'}`, 'data-area': g.area },
      h('div', { class: 'od-ghead' }, h('span', { class: 'od-gicon' }, g.area.toUpperCase()), h('b', {}, g.name)),
      g.best ? odGauge(Math.min(100, g.best.delta), g.best.ci ? g.best.ci[0] : null, g.best.ci ? g.best.ci[1] : null) : odGauge(null),
      h('div', { class: 'od-gval' }, g.best ? [`${g.best.delta.toFixed(1)}%`, h('small', {}, 'better')] : '–'),
      g.best ? [h('p', { class: 'od-gwhat' }, g.best.what), h('p', { class: 'od-gwhy' }, `${g.best.ci ? `95% CI ${ciText(g.best.ci)} · ` : ''}${g.best.where}${g.best.more ? ` · +${g.best.more} more` : ''}`)] : h('p', { class: 'od-gwhy' }, g.why),
      g.live ? h('p', { class: 'od-glive' }, h('i'), `Live canary, not counted: ${g.live}`) : null))));
  const tiles = odTiles([
    { v: watched || null, l: 'Nodes watched', s: `${t.nodes ? many(t.nodes, 'node') : ''}${t.nodes && t.machines ? ' and ' : ''}${t.machines ? many(t.machines, 'plain machine') : ''}${t.noBtf ? ` · ${t.noBtf} counters-only (no BTF)` : ''}` },
    { v: watched ? t.withSymptoms : null, l: 'With symptoms', s: 'a kernel limit hit right now', cls: t.withSymptoms ? 'warn' : 'ok' },
    { v: t.canary ? (t.canary.delta !== null ? sign(t.canary.delta) : '…') : null, l: 'Canary p99', s: t.canary ? `${t.canary.name}${t.canary.ci ? ` · CI ${ciText(t.canary.ci)}` : ', no comparison yet'}` : '', cls: 'warn' },
    { v: t.improved, l: 'Improved', s: 'experiments and kept values', cls: t.improved ? 'ok' : '' },
    { v: t.rolledBack, l: 'Rolled back', s: 'by the guard, or by hand', cls: t.rolledBack ? 'bad' : '' },
    { v: t.waiting, l: 'Waiting', s: 'for a yes in the cluster', cls: t.waiting ? 'warn' : '' }]);
  const pools = d.policies.length ? odCard('Pools', `${d.policies.length} TuningPolicy`, 'One TuningPolicy per pool of nodes: its mode, and what its nodes report.',
    odTable(['Policy', 'Mode', 'Approval', 'Nodes', 'Symptoms', 'Experiment', 'Status'], d.policies.map((p) => h('tr', { 'data-policy': p.name },
      h('td', { class: 'odm' }, p.name), h('td', {}, odPill(p.mode === 'observe' ? 'wt' : p.mode === 'canary' ? 'warn' : 'ok', p.mode)), h('td', {}, p.approval),
      h('td', {}, p.nodes === null ? '–' : `${p.nodes}${p.nodesWithoutAgent ? ` (${p.nodesWithoutAgent} without agent)` : ''}`),
      h('td', {}, p.symptoms.map((s) => `${s.detector} on ${s.nodes}`).join(', ') || 'none'), h('td', {}, p.activeExperiment || (p.lastVerdict ? `last: ${p.lastVerdict}` : '–')), h('td', { class: 'muted' }, p.ready || '–'))))) : null;
  const groups = [[1, 'Network stack', 'v1'], [2, 'Memory, files, hugepages, NUMA', 'v2'], [3, 'NIC, interrupts, block devices', 'v3'], [0, 'Other detectors', '']];
  const detectors = odCard('Kernel symptoms', 'now · all nodes and machines', 'What the agent reads from the kernel on every node and machine. A symptom is a limit being hit, not a guess. SKT reports each one as on or off, not as a rate over time, so there is no curve here. Pick one to filter the nodes.',
    groups.map(([rel, title, tag]) => { const ds = d.detectors.filter((x) => x.release === rel); return ds.length ? h('div', { class: 'od-detgroup' }, h('h5', {}, title, tag ? h('span', { class: 'od-count' }, `${tag} · ${ds.length} detectors`) : null),
      h('div', { class: 'od-dets' }, ds.map((x) => { const n = x.nodes.length + x.pools.reduce((k, p) => k + p.nodes, 0); const lv = n ? (n > 2 ? 'bad' : 'warn') : 'ok';
        return h('button', { type: 'button', class: `od-det ${lv}`, 'aria-pressed': String(sktDet === x.id), 'data-detector': x.id, onclick: () => { sktDet = sktDet === x.id ? '' : x.id; refresh(); } },
          h('div', { class: 'od-dettop' }, h('span', { class: `od-chip ${lv}` }, x.short), h('b', {}, x.name), h('em', {}, n ? `${n} hit` : 'healthy')),
          h('small', {}, x.nodes.length ? x.nodes.slice(0, 4).join(', ') + (x.nodes.length > 4 ? ` +${x.nodes.length - 4}` : '') : x.pools.length ? x.pools.map((p) => `${p.nodes} in ${p.policy}`).join(', ') : 'not seen on any node')); }))) : null; }));
  const e = d.running;
  const running = odCard('Running now', e ? e.name : null, e ? e.hypothesis || `${e.detector} in ${e.policy}` : 'No experiment is running: nothing is being tried on a canary node.',
    e ? [h('div', { class: 'od-legend' }, h('span', {}, h('i', { class: 's0' }), `canary ${e.canaryNodes.join(', ') || '–'}`), h('span', {}, h('i', { class: 's1' }), `control: ${e.controlNodes.length} nodes`), odPill(PHASE_PILL[e.phase] || 'wt', e.phase)),
      odTable(['Metric', 'Control', 'Canary', 'Delta', '95% CI'], e.slo.map((s) => h('tr', {}, h('td', {}, s.metric), h('td', { class: 'odm' }, s.control || '–'), h('td', { class: 'odm' }, s.canary || '–'), h('td', {}, s.delta !== null ? h('b', { class: s.delta < 0 ? 'okc' : '' }, sign(s.delta)) : '–'), h('td', { class: 'odm' }, ciText(s.ci) || '–'))), 'The controller has not compared canary and control yet.'),
      h('dl', { class: 'kv od-kv' }, h('dt', {}, 'Guard rails'), h('dd', {}, `${e.badWindows} bad window${e.badWindows === 1 ? '' : 's'} in a row`),
        h('dt', {}, 'Window'), h('dd', {}, e.windowStart ? `${hm(e.windowStart)} – ${e.windowEnd ? hm(e.windowEnd) : 'now'}` : 'not started'),
        e.symptom ? [h('dt', {}, e.symptom.metric || 'Symptom'), h('dd', {}, `${e.symptom.before || '?'} → ${e.symptom.after || '?'}`)] : null),
      h('p', { class: 'od-sub' }, 'The p99 curve of canary against control is in the operator\'s Prometheus, not in its objects: not shown here.')] : null,
    d.history.length ? (() => {
      // at most 12 lines (500 machines are no chart): the ones that gain least now, named in the heading
      const last = (x) => (x.points.length ? x.points[x.points.length - 1].improvement : Infinity);
      const hs = d.history.length > 12 ? [...d.history].sort((a, b) => last(a) - last(b) || a.node.localeCompare(b.node)).slice(0, 12) : d.history;
      const of = Math.max(d.historyMachines || 0, d.history.length);
      return [h('h5', {}, `Plain machines: improvement, last 24 h${hs.length < of ? ` · the ${hs.length} of ${of} that gain least now` : ''}`),
        odLines(hs.map((x) => ({ name: x.node, points: x.points.map((p) => ({ at: p.at, v: p.improvement })) })), 'Improvement of each machine over the last 24 hours')];
    })() : null);
  const events = odCard('Events', String(d.events.length), 'What the experiments\' status and the machines\' reports say happened. The Kubernetes Events of the agent and the controller are not read by devops-operator.',
    d.events.length ? h('ol', { class: 'od-events' }, d.events.slice(0, 14).map((x) => h('li', { class: x.level }, h('i'), h('span', {}, x.text), h('time', {}, ago(x.at))))) : odEmpty());
  const exps = odCard('Experiments', String(d.experiments.length), 'Every change is a TuningExperiment: a hypothesis, a canary against control nodes in the same window, and a verdict with a 95% confidence interval.',
    odTable(['Experiment', 'Change', 'Phase', 'p99 vs control', 'Verdict'], d.experiments.map((x) => h('tr', { 'data-exp': x.name },
      h('td', {}, h('b', { class: 'odm' }, x.name), h('div', { class: 'muted' }, `policy ${x.policy || '–'} · ${x.detector || '–'}`)),
      h('td', { class: 'odm' }, x.changes.map((c) => h('div', {}, `${c.key} ${c.from || '?'} → `, h('b', {}, c.to)))),
      h('td', {}, odPill(PHASE_PILL[x.phase] || 'wt', x.phase)),
      h('td', {}, x.slo[0] && x.slo[0].delta !== null ? [h('b', {}, sign(x.slo[0].delta)), h('div', { class: 'muted' }, ciText(x.slo[0].ci))] : h('span', { class: 'muted' }, 'not measured')),
      h('td', {}, x.verdict ? odPill(VERDICT_PILL[x.verdict] || 'wt', x.verdict) : '–'))), 'No TuningExperiment: SKT has not proposed a change.'));
  const nodeRow = (n) => h('tr', { 'data-node': n.name, class: n.stale ? 'od-stale' : '' },
    h('td', {}, h('details', {}, h('summary', {}, h('b', { class: 'odm' }, n.name), h('span', { class: 'muted' }, n.kind === 'machine' ? ' · plain machine' : '')),
      odTable(['Parameter', 'Default', 'Tuned', 'Gain', 'State'], n.applied.map((a) => h('tr', { 'data-param': a.key }, h('td', { class: 'odm' }, a.key, a.disk ? ` (${a.disk})` : ''), h('td', { class: 'odm' }, a.original === null ? h('span', { class: 'muted' }, 'no snapshot') : a.original), h('td', { class: 'odm' }, h('b', {}, a.value)),
        h('td', {}, a.gain === null ? h('span', { class: 'muted' }, 'not measured') : h('b', { class: a.gain > 0 ? 'okc' : 'badc' }, sign(a.gain))), h('td', { class: 'muted' }, a.phase || a.experiment || (a.since ? `since ${ago(a.since)}` : '')))), 'Holds nothing: every parameter has its default value.'),
      n.recommendations.length ? [h('h5', {}, 'Suggested'), h('ul', { class: 'od-list' }, n.recommendations.map((x) => h('li', {}, h('code', {}, `${x.key}: ${x.from} → ${x.to}`), ` ${x.reason}`)))] : null,
      n.conflicts.length || n.rejected.length ? [h('h5', {}, 'Not managed'), h('ul', { class: 'od-list' }, [...n.conflicts, ...n.rejected].map((x) => h('li', {}, x)))] : null,
      n.fault ? h('p', { class: 'badc' }, `Fault: ${n.fault}`) : null)),
    h('td', {}, n.kind === 'machine' ? `mode ${n.disabled ? 'off' : n.mode}${n.improvement !== null ? ` · ${Math.round(n.improvement)}% better` : ''}` : n.policy || '–'),
    h('td', { class: 'odm' }, n.kernel || '–', n.btf === false ? h('div', { class: 'muted' }, 'no BTF') : null),
    h('td', {}, n.symptoms.length ? n.symptoms.map((s) => h('span', { class: 'od-chip warn' }, s)) : h('span', { class: 'muted' }, n.stale ? `no news since ${when(n.lastSample)}` : 'none')),
    h('td', { class: 'odm' }, n.applied.length ? n.applied.slice(0, 3).map((a) => h('div', {}, `${a.key} = ${a.value}`, a.original !== null ? h('span', { class: 'muted' }, ` (was ${a.original})`) : null, a.gain !== null ? h('b', { class: a.gain > 0 ? 'okc' : 'badc' }, ` ${sign(a.gain)}`) : null)) : h('span', { class: 'muted' }, 'defaults'), n.applied.length > 3 ? h('div', { class: 'muted' }, `+${n.applied.length - 3} more`) : null));
  // 500 machines: 50 rows at first, "Show more" adds the next ones in place (the search reads them all)
  const nodeTable = odTable(['Node', 'Pool · policy / mode', 'Kernel', 'Symptoms now', 'Applied (default → tuned)'], nodes.length ? [h('tr')] : [], d.nodes.length ? 'No node matches.' : 'No node or machine has reported: no NodeTuningState, and no machine sends its report here.', { 'data-nodes': '' });
  if (nodes.length) { const tb = nodeTable.querySelector('tbody'); tb.replaceChildren(); GK.list(tb, nodes, nodeRow, { key: 'skt-nodes', page: 50, wrap: (b) => h('tr', { class: 'od-more' }, h('td', { colspan: '5' }, b)) }); }
  const table = odCard('Nodes', d.nodes.length === nodes.length ? String(d.nodes.length) : `${nodes.length} of ${d.nodes.length}`, 'One NodeTuningState per node, and one report per plain machine: what it reads, what it holds, and the value each parameter had before (its default). Open a node for its parameters.',
    h('div', { class: 'od-filters' }, h('input', { type: 'search', placeholder: 'Search node, policy, kernel, sysctl', 'aria-label': 'Search nodes', value: sktQ, oninput: (ev) => { sktQ = ev.target.value; clearTimeout(sktT); sktT = setTimeout(() => refresh().then(() => { const i = document.querySelector('.od-filters input'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }), 250); } }),
      sktDet || sktQ ? h('button', { class: 'btn', onclick: () => { sktDet = ''; sktQ = ''; refresh(); } }, 'Clear') : null),
    nodeTable);
  return [gains, tiles, pools, detectors, h('div', { class: 'od-split' }, running, events), exps, table];
}
let sktT;
let alQ = '';
let alF = '';
function alertDash(d) {
  const t = d.tiles;
  const none = !d.scopes.length && !d.rules.length;
  const scopes = d.scopes.length ? h('div', { class: 'od-scopes' }, d.scopes.map((s) => h('div', { class: 'od-card od-scope', 'data-scope': s.name },
    h('div', { class: 'od-scope-top' }, h('b', {}, `AlertScope ${s.name}`), s.ready ? odPill(s.ready.ok ? 'ok' : 'bad', `${s.ready.ok ? 'Ready' : 'Not ready'}${s.ready.reason ? ` · ${s.ready.reason}` : ''}`) : odPill('wt', 'no status')),
    h('div', { class: 'odm muted' }, s.prometheus || 'no Prometheus named'),
    h('dl', {}, [['Rules', s.total], ['Loaded', s.loaded], ['Findings', s.findings], ['Window', s.effectiveWindow ? `${s.effectiveWindow}${s.window && s.window !== s.effectiveWindow ? ` of ${s.window}` : ''}` : null], ['Last sync', s.lastSync ? ago(s.lastSync) : null]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v === null || v === undefined ? '–' : String(v))))),
    s.ready && !s.ready.ok && s.ready.message ? h('p', { class: 'od-sub badc' }, s.ready.message) : null,
    s.alertmanager ? null : h('p', { class: 'od-sub' }, 'No Alertmanager in this scope, so AlwaysSilenced is not evaluated.')))) : odCard('AlertScopes', '0', null, odEmpty('No AlertScope: Alert Operator has nothing to read yet.'));
  const tiles = odTiles([
    { v: none ? null : t.rules, l: 'Alerting rules', s: `${t.loaded} loaded by Prometheus` },
    { v: none ? null : t.notLoaded, l: 'Not loaded', s: 'defined, but Prometheus never runs them', cls: t.notLoaded ? 'bad' : '' },
    { v: none ? null : t.critical, l: 'Rules with a critical finding', s: 'NotLoaded or LoadError', cls: t.critical ? 'bad' : '' },
    { v: none ? null : t.findings, l: 'Findings', s: `on ${t.withFindings} rules` },
    { v: none ? null : t.clean, l: 'Rules without findings', s: `${Math.round(t.clean * 100 / Math.max(1, t.clean + t.withFindings))}% of the rules`, cls: 'ok' }]);
  const fmax = Math.max(1, ...d.findings.map((f) => f.rules));
  const findings = odCard('Findings', null, 'Rules with each finding, from status.findings. Pick one to filter the list.',
    none ? odEmpty() : h('div', { class: 'od-frows' }, d.findings.map((f) => h('button', { type: 'button', class: `od-frow${f.rules ? '' : ' zero'}`, 'aria-pressed': String(alF === f.type), 'data-finding-type': f.type, onclick: () => { alF = alF === f.type ? '' : f.type; refresh(); } },
      h('span', { class: `od-chip ${SEV[f.severity] || 'wt'}` }, f.severity), h('span', { class: 'odm' }, f.type), odBar(f.rules / fmax, SEV[f.severity]), h('b', {}, String(f.rules))))));
  const tmax = Math.max(1, ...d.teams.map((x) => Math.max(x.rules, x.findings)));
  const teams = odCard('Teams', null, 'Rules and findings per owner, from status.teams of the scope.',
    d.teams.length ? [h('div', { class: 'od-legend' }, h('span', {}, h('i', { class: 's0' }), 'Rules'), h('span', {}, h('i', { class: 's2' }), 'Findings')),
      d.teams.map((x) => h('div', { class: 'od-team', 'data-team': x.team }, h('span', { class: x.team === '<none>' ? 'muted' : '' }, x.team === '<none>' ? 'no team' : x.team), h('span', { class: 'od-bars2' }, odBar(x.rules / tmax, 's0'), odBar(x.findings / tmax, 's2')), h('b', {}, `${x.rules} · ${x.findings}`)))] : odEmpty(),
    h('h5', {}, 'Noisiest rules'), h('p', { class: 'od-sub' }, 'Activations in the window (status.quality.activations).'),
    d.noisy.length ? h('ol', { class: 'od-noisy' }, d.noisy.map((x) => h('li', {}, h('span', { class: 'odm' }, x.alert), h('span', { class: 'muted' }, `${x.team}${x.perDay !== null ? ` · ${x.perDay}/day` : ''}`), h('b', {}, String(x.activations))))) : odEmpty(none ? NOT_YET : 'No rule fired in the window.'));
  const rows = d.rules.filter((r) => (!alF || r.findings.some((f) => f.type === alF)) && (!alQ || [r.alert, r.namespace, r.expr, r.team].join(' ').toLowerCase().includes(alQ.toLowerCase())));
  const list = odCard('Alerting rules', rows.length === d.rules.length ? String(d.rules.length) : `${rows.length} of ${d.rules.length}`, 'One AlertRule per rule, in the namespace of its PrometheusRule. Open a rule for its details.',
    h('div', { class: 'od-filters' }, h('input', { type: 'search', placeholder: 'Search alert, namespace, expression', 'aria-label': 'Search rules', value: alQ, oninput: (ev) => { alQ = ev.target.value; clearTimeout(sktT); sktT = setTimeout(() => refresh().then(() => { const i = document.querySelector('.od-filters input'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }), 250); } }),
      alF || alQ ? h('button', { class: 'btn', onclick: () => { alF = ''; alQ = ''; refresh(); } }, 'Clear') : null),
    pagedTable(['Alert', 'Namespace', 'Team', 'Fired', 'Last fired', 'Findings'], rows, 'alert-rules', (r) => h('tr', { 'data-rule': r.name },
      h('td', {}, h('details', {}, h('summary', {}, h('b', {}, r.alert), h('div', { class: 'odm muted' }, r.name)),
        h('pre', {}, r.expr || '(no expression)'), r.for ? h('div', { class: 'muted' }, `for: ${r.for}`) : null,
        h('dl', { class: 'kv od-kv' }, Object.entries(r.labels).map(([k, v]) => [h('dt', {}, k), h('dd', { class: 'odm' }, v)]), Object.entries(r.annotations).map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
        r.findings.length ? h('ul', { class: 'od-list' }, r.findings.map((f) => h('li', {}, h('span', { class: `od-chip ${SEV[f.severity] || 'wt'}` }, f.type), ` ${f.message}`))) : null,
        !r.loaded && r.notLoadedReason ? h('p', { class: 'badc' }, r.notLoadedReason) : null,
        h('p', { class: 'od-sub' }, `Activations per day over the window, and the silences of this rule: ${NOT_YET.toLowerCase()}`))),
      h('td', { class: 'odm' }, r.namespace), h('td', { class: r.team === '<none>' ? 'muted' : '' }, r.team === '<none>' ? 'no team' : r.team),
      h('td', {}, r.loaded ? (r.activations === null ? '–' : String(r.activations)) : h('span', { class: 'badc' }, 'not loaded')),
      h('td', {}, r.lastFired ? ago(r.lastFired) : h('span', { class: 'muted' }, 'never')),
      h('td', {}, r.findings.length ? r.findings.map((f) => h('span', { class: `od-chip ${SEV[f.severity] || 'wt'}` }, f.type)) : h('span', { class: 'muted' }, 'none'))), d.rules.length ? 'No rule matches.' : 'No AlertRule: the operator has listed no alerting rule.', { 'data-rules': '' }),
    d.more ? h('p', { class: 'od-sub' }, `${d.more} more rules are not listed here: kubectl get alertrules -A shows them all.`) : null);
  return [scopes, tiles, h('div', { class: 'od-grid' }, findings, teams), list];
}

// ---- Prometheus Alertmanager (a Source, not an operator of ours): its alerts as the findings they became
let amSev = '';
let amHost = '';
let amGroup = 'severity';
const LEVEL_TEXT = { critical: 'Critical', warning: 'Warning', info: 'Info' };
/** How long ago it started, as "for 2 h 5 min". */
const forText = (iso) => { const t = Date.parse(iso || ''); return Number.isFinite(t) && t <= Date.now() ? `for ${lasted(t)}` : ''; };
function amSync(r) {
  const x = r.read;
  if (!x) return '';
  if (x.pushedAt || x.stale) return x.pushedAt ? `last push ${ago(x.pushedAt)} · ${many(x.firing || 0, 'alert')} firing` : 'no push yet';
  return `read ${ago(x.at)}${x.ok ? ` · ${many(x.objects, 'alert')} active` : ''}`;
}
/** Where the alerts come from: a link to the Alertmanager's own page when the source names its address; a pushed one has none. */
function amWhere(r) {
  const d = r.dashboard || r.settings || {};
  if (d.mode === 'push') return h('span', { class: 'muted od-ext', 'data-am-push': '' }, 'pushes here (webhook)');
  return d.url ? h('a', { class: 'od-ext', href: d.url, target: '_blank', rel: 'noopener noreferrer', 'data-am-ui': '' }, 'Open Alertmanager ↗') : null;
}
function amFindingLink(a) {
  return [h('a', { href: `${FD_HOME}/${encodeURIComponent(a.key)}`, 'data-am-finding': a.key }, a.status === 'resolved' ? 'finding (resolved)' : a.status === 'dismissed' ? 'finding (dismissed)' : 'finding'),
    a.task ? [' · ', h('a', { href: `#task/${encodeURIComponent(a.task)}`, 'data-am-task': a.task }, `task ${a.task}`)] : null,
    a.ticket && !a.task ? [' · ', a.ticketUrl ? h('a', { href: a.ticketUrl, target: '_blank', rel: 'noopener noreferrer' }, `ticket ${a.ticket}`) : h('span', {}, `ticket ${a.ticket}`)] : null];
}
function amRow(a, resolved) {
  return h('tr', { 'data-am-alert': a.key, 'data-level': a.level },
    h('td', {}, h('details', {}, h('summary', {}, h('b', {}, a.alert), a.group ? h('div', { class: 'muted' }, a.group) : null),
      a.description ? h('p', {}, a.description) : null,
      h('dl', { class: 'kv od-kv', 'data-am-labels': '' }, Object.entries(a.labels).map(([k, v]) => [h('dt', {}, k), h('dd', { class: 'odm' }, v)])),
      a.runbook ? h('p', {}, h('a', { href: a.runbook, target: '_blank', rel: 'noopener noreferrer' }, 'Runbook')) : null)),
    h('td', {}, odPill(SEV[a.level], a.severity || 'none')),
    h('td', { class: 'odm' }, a.host ? h('a', { href: serverHref(a.host) }, a.host) : h('span', { class: 'muted' }, 'no host')),
    h('td', {}, resolved ? [h('div', {}, `resolved ${sinceText(a.resolvedAt)}`), a.since ? h('div', { class: 'muted' }, `fired ${sinceText(a.since)}`) : null]
      : a.since ? [h('div', {}, sinceText(a.since)), h('div', { class: 'muted' }, forText(a.since))] : '–'),
    h('td', {}, a.summary || (a.description ? '' : h('span', { class: 'muted' }, 'no summary'))),
    h('td', {}, amFindingLink(a)));
}
function amDash(d) {
  const t = d.tiles;
  const sevs = ['critical', 'warning', 'info'];
  if (amHost && !d.hosts.some((x) => x.host === amHost)) amHost = '';
  const rows = d.firing.filter((a) => (!amSev || a.level === amSev) && (!amHost || (a.host || '(no host)') === amHost));
  const tiles = odTiles([
    { v: t.firing, l: 'Firing', s: d.mode === 'push' ? 'pushed here, not resolved yet' : 'active, not silenced', cls: t.firing ? 'warn' : 'ok' },
    { v: t.critical, l: 'Critical', s: 'severity critical, page, error…', cls: t.critical ? 'bad' : '' },
    { v: t.warning, l: 'Warning', s: 'severity warning', cls: t.warning ? 'warn' : '' },
    { v: t.info, l: 'Info and other', s: 'any other severity', cls: '' },
    { v: t.hosts, l: 'Hosts', s: 'with an alert now' },
    { v: t.resolved24h, l: 'Resolved', s: 'in the last 24 hours', cls: t.resolved24h ? 'ok' : '' }]);
  const pick = (v) => { amSev = amSev === v ? '' : v; refresh(); };
  const bar = h('div', { class: 'am-bar' },
    h('span', { class: 'am-sev', role: 'group', 'aria-label': 'Severity' },
      h('button', { type: 'button', 'aria-pressed': String(!amSev), 'data-am-sev': '', onclick: () => { amSev = ''; refresh(); } }, `All ${t.firing}`),
      sevs.map((s) => h('button', { type: 'button', 'aria-pressed': String(amSev === s), 'data-am-sev': s, onclick: () => pick(s) }, `${LEVEL_TEXT[s]} ${t[s]}`))),
    dd({ ariaLabel: 'Host', value: amHost, attrs: { 'data-am-host': '' }, onChange: (v) => { amHost = v; refresh(); },
      options: [{ value: '', label: 'All hosts' }, ...d.hosts.map((x) => ({ value: x.host, label: x.host }))] }),
    h('label', { class: 'muted small' }, 'Group by ', dd({ ariaLabel: 'Group by', value: amGroup, attrs: { 'data-am-group': '' }, onChange: (v) => { amGroup = v; refresh(); },
      options: [['severity', 'severity'], ['host', 'host'], ['', 'nothing']] })),
    amSev || amHost ? h('button', { class: 'btn', onclick: () => { amSev = ''; amHost = ''; refresh(); } }, 'Clear') : null);
  const head = ['Alert', 'Severity', 'Host', 'Since', 'Summary', 'In dop'];
  let body = rows.map((a) => amRow(a, false));
  if (amGroup && rows.length) {
    const key = (a) => (amGroup === 'host' ? a.host || '(no host)' : a.level);
    const groups = [...new Set(rows.map(key))];
    if (amGroup === 'severity') groups.sort((a, b) => sevs.indexOf(a) - sevs.indexOf(b));
    else groups.sort((a, b) => (d.hosts.findIndex((x) => x.host === a)) - (d.hosts.findIndex((x) => x.host === b)));
    body = groups.flatMap((g) => { const of = rows.filter((a) => key(a) === g);
      return [h('tr', { class: 'am-grp', 'data-am-group-row': g }, h('th', { colspan: String(head.length) }, amGroup === 'severity' ? `${LEVEL_TEXT[g]} (${of.length})` : `${g} (${of.length})`)), ...of.map((a) => amRow(a, false))]; });
  }
  const firing = odCard('Firing alerts', rows.length === d.firing.length ? String(d.firing.length) : `${rows.length} of ${d.firing.length}`,
    'Each firing alert is a finding in Inbox → Findings, one per alert: file it as a ticket or dismiss it there. Open an alert for its description and labels.',
    bar, amGroup ? odTable(head, body, d.firing.length ? 'No alert matches.' : 'Nothing fires now.', { class: 'od-t am-t', 'data-am-firing': '' })
      : pagedTable(head, rows, 'am-firing', (a) => amRow(a, false), d.firing.length ? 'No alert matches.' : 'Nothing fires now.', { class: 'od-t am-t', 'data-am-firing': '' }),
    d.more ? h('p', { class: 'od-sub', 'data-am-more': '' }, `${d.more} more firing alerts are counted above but not listed: filter by host or severity in Alertmanager itself.`) : null);
  const hmax = Math.max(1, ...d.hosts.map((x) => x.critical + x.warning + x.info));
  const hosts = odCard('By host', String(d.hosts.length), 'Where the alerts fire. Pick a host to filter the list; its Status tab in Knowledge joins what every source knows of it.',
    d.hosts.length ? GK.list(h('div', { class: 'am-hosts' }), d.hosts, (x) => h('button', { type: 'button', class: 'am-host', 'aria-pressed': String(amHost === x.host), 'data-am-host-pick': x.host, onclick: () => { amHost = amHost === x.host ? '' : x.host; refresh(); } },
      h('span', {}, x.host), h('div', {}, sevs.filter((s) => x[s]).map((s) => h('span', { class: `od-chip ${SEV[s]}` }, `${x[s]} ${s}`)), odBar((x.critical + x.warning + x.info) / hmax, x.critical ? 'bad' : x.warning ? 'warn' : 'wt'))), { key: 'am-hosts', page: 30 }) : odEmpty('No host has an alert now.'));
  const resolved = odCard('Recently resolved', String(d.resolved.length), 'Alerts that stopped firing in the last 7 days. One that fires again opens its finding again.',
    odTable(['Alert', 'Severity', 'Host', 'When', 'Summary', 'In dop'], d.resolved.map((a) => amRow(a, true)), 'Nothing resolved in the last 7 days.', { class: 'od-t am-t', 'data-am-resolved': '' }));
  return [tiles, firing, h('div', { class: 'od-grid' }, hosts, resolved)];
}
/** The settings of an Alertmanager source: what its Source says. It is changed in Settings like any resource. */
function amSettings(r) {
  const s = r.settings;
  const kv = (k, v) => [h('dt', {}, k), h('dd', {}, v)];
  const matchers = (m) => Object.entries(m).map(([k, v]) => `${k}=~"${v}"`).join(', ');
  return [odCard('Source', r.source, 'How dop gets the alerts of this Alertmanager. Change it in Settings: the change follows the rules of the profile like any other.',
    h('dl', { class: 'kv od-kv', 'data-am-settings': s.mode }, kv('Mode', s.mode === 'push' ? 'pushes here: its webhook sends the alerts' : 'read: dop asks its API (GET only)'),
      s.mode === 'push' ? [kv('Address it sends to', h('code', {}, `https://<this dashboard>/${s.path}`)), kv('Stale after', `${s.staleAfter} without a push`)]
        : [kv('Address', s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.url) : h('span', { class: 'muted' }, s.credential ? 'in the stored connection; shown here after the first read' : 'none set')), kv('Read every', s.pollEvery)],
      s.credential ? kv('Credential', h('a', { href: `#config/Credential/${encodeURIComponent(s.credential)}` }, s.credential)) : null,
      kv('Only alerts matching', Object.keys(s.match).length ? h('code', {}, matchers(s.match)) : 'all'),
      kv('Left out', s.exclude.length ? h('ul', { class: 'od-list' }, s.exclude.map((x) => h('li', {}, h('code', {}, matchers(x))))) : 'nothing')),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('a', { class: 'btn', href: `#config/Source/${encodeURIComponent(r.source)}`, 'data-edit-source': r.source }, 'Edit the Source'),
      s.mode === 'push' ? h('a', { href: '#settings/access/tokens/webhooks' }, 'Its webhook token: Settings') : null))];
}

// ---- Subnet Operator
function subnetDash(d) {
  const t = d.tiles;
  const fmt = (n) => (n === null ? '–' : n.toLocaleString('en-US'));
  const none = !d.targets.length && !t.subnets;
  const used = (u) => (u === null ? '–' : `${Math.round(u * 100)}%`);
  const ucls = (u) => (u >= 0.9 ? 'bad' : u >= 0.8 ? 'warn' : 'ok');
  const tiles = odTiles([
    { v: none ? null : fmt(t.subnets), l: 'Subnets tracked' }, { v: none ? null : t.free === null ? null : fmt(t.free), l: 'Free IPv4 addresses' },
    { v: none ? null : t.hot, l: 'At 80% or more', cls: t.hot ? 'warn' : 'ok' }, { v: none ? null : t.missing, l: 'Missing required tags', cls: t.missing ? 'warn' : 'ok' },
    { v: none ? null : t.overlapping, l: `Networks with overlapping ranges${t.peered ? `, ${t.peered} peered` : ''}`, cls: t.overlapping ? 'bad' : 'ok' },
    { v: none ? null : t.down, l: 'Unreachable targets', cls: t.down ? 'bad' : 'ok' }]);
  const envs = odCard('IPv4 utilization by environment', null, 'Share of usable addresses in use, by the environment tag. Alert at 80%.',
    d.envs.length ? d.envs.map((e) => h('div', { class: 'od-team', 'data-env': e.env }, h('span', {}, e.env), odBar(e.used, ucls(e.used)), h('b', {}, used(e.used)))) : odEmpty(none ? NOT_YET : 'No subnet reports its addresses yet.'));
  const targets = odCard('Accounts, projects, subscriptions and regions', null, 'Discovery state per NetworkScope target.',
    odTable(['Account / project / subscription', 'Region', 'State', 'Subnets'], d.targets.map((x) => h('tr', {}, h('td', { class: 'odm' }, x.account, h('div', { class: 'muted' }, `scope ${x.scope}${x.provider ? ` · ${x.provider}` : ''}`)), h('td', {}, x.region || 'global'),
      h('td', { title: x.error || null }, x.error ? odPill('bad', 'error') : odPill(x.synced ? 'ok' : 'wt', x.synced ? 'synced' : 'waiting')), h('td', {}, fmt(x.subnets)))), 'No NetworkScope has synced a target yet.'));
  const fullest = odCard('Fullest subnets', null, 'The subnets closest to running out of addresses.',
    odTable(['Subnet', 'Owner', 'Used', 'Free', 'Tags'], d.fullest.map((s) => h('tr', { 'data-subnet': s.id }, h('td', { class: 'odm' }, s.id, h('div', { class: 'muted' }, [s.name || 'no name', s.account, s.region, s.cidr].filter(Boolean).join(' · '))),
      h('td', {}, s.owner || odPill('warn', 'no owner')), h('td', {}, h('span', { class: 'od-use' }, odBar(s.used || 0, ucls(s.used || 0)), used(s.used))), h('td', {}, fmt(s.free)),
      h('td', {}, s.missing.length ? odPill('warn', s.missing.join(', ')) : odPill('ok', 'ok')))), 'No subnets to show yet.'));
  const unmanaged = odCard('Unmanaged resources', d.unmanaged.length ? `${d.unmanaged.length} found` : d.unmanagedCount ? `${d.unmanagedCount} counted` : none ? '' : 'all managed', 'Discovered, but outside every scope\'s tag selector. dop only reads: import one with a ResourceImport, or in Subnet Operator\'s own dashboard.',
    d.unmanaged.length ? odTable(['Kind', 'Resource', 'Scope', 'Import'], d.unmanaged.map((r) => h('tr', { 'data-unmanaged': r.id }, h('td', {}, odPill('wt', r.kind)), h('td', { class: 'odm' }, r.id, h('div', { class: 'muted' }, `${r.account} · ${r.region || 'global'}`)), h('td', {}, r.scope), h('td', {}, r.importing ? `import ${r.importing.toLowerCase()}` : h('span', { class: 'muted' }, 'not imported'))))) : odEmpty(d.unmanagedCount ? `The scopes count ${d.unmanagedCount} but do not list them: this operator version reports no unmanagedIDs.` : none ? NOT_YET : 'Everything discovery can see is managed.'));
  const claims = odCard('Subnet claims', d.claims ? String(d.claims.length) : null, 'Capacity teams asked for, and how far the operator got.',
    d.claims === null ? odEmpty('Not read: this Subnet Operator has no SubnetClaim objects, or dop may not list them.') : odTable(['Claim', 'Allocations', 'State'], d.claims.map((c) => h('tr', {}, h('td', { class: 'odm' }, c.name, h('div', { class: 'muted' }, `${c.owner} · ${c.network} · /${c.prefix} · ${c.mode}`)),
      h('td', {}, c.allocations.map((a) => h('div', {}, odPill(a.state === 'Created' ? 'ok' : a.state === 'Failed' ? 'bad' : 'warn', a.cidr || a.state), h('span', { class: 'muted' }, ` ${a.zone || ''} ${a.subnet || a.state.toLowerCase()}`)))),
      h('td', {}, odPill(c.ready === 'True' ? 'ok' : 'warn', c.ready === 'True' ? 'ready' : c.ready ? `Ready=${c.ready}` : 'pending'), c.message ? h('div', { class: 'muted' }, c.message) : null))), 'No SubnetClaims.'));
  const imports = odCard('Recent imports', null, 'ResourceImports, newest first: who created them, and for whom.',
    d.imports === null ? odEmpty('Not read: this Subnet Operator has no ResourceImport objects, or dop may not list them.') : odTable(['Resource', 'Created by', 'State'], d.imports.map((i) => h('tr', {}, h('td', { class: 'odm' }, i.resource, h('div', { class: 'muted' }, i.name)), h('td', {}, i.createdBy, i.requestedBy && i.requestedBy !== i.createdBy ? h('div', { class: 'muted' }, `for ${i.requestedBy}`) : null),
      h('td', { title: i.error || null }, odPill(i.state === 'Applied' ? 'ok' : i.state === 'Failed' ? 'bad' : 'warn', i.dryRun ? `${i.state} · dry run` : i.state)))), 'No ResourceImports.'));
  const cost = odCard('Network cost', null, 'Cost by account, by team and by environment, and free addresses by account over time, come from the cloud bill and the operator\'s metrics, not from its objects.', odEmpty());
  return [tiles, h('div', { class: 'od-grid' }, envs, targets), fullest, unmanaged, h('div', { class: 'od-grid' }, claims, imports), cost];
}

// ---- settings: the operator's own configuration objects, and a change proposed through the cluster-changes path
const SKT_KEYS = [['Network', ['net.core.somaxconn', 'net.ipv4.tcp_max_syn_backlog', 'net.netfilter.nf_conntrack_max', 'net.core.netdev_max_backlog', 'net.core.netdev_budget', 'net.ipv4.ip_local_port_range', 'net.ipv4.tcp_tw_reuse', 'net.ipv4.tcp_rmem', 'net.ipv4.tcp_wmem', 'net.ipv4.tcp_mem', 'net.core.rmem_max', 'net.core.wmem_max']],
  ['Memory', ['vm.dirty_background_bytes', 'vm.dirty_bytes', 'vm.min_free_kbytes', 'vm.max_map_count']], ['Files and processes', ['fs.inotify.max_user_watches', 'fs.inotify.max_user_instances', 'fs.file-max', 'kernel.pid_max']],
  ['Disk', ['queue/scheduler', 'queue/read_ahead_kb', 'queue/nr_requests']]];
const FORMS = {
  TuningPolicy: [['mode', 'Mode', 'select', ['observe', 'canary', 'rollout'], 'observe: detectors and suggestions only, nothing is written; canary: one node tries a change up to a verdict; rollout: an improved change may reach the whole pool'],
    ['approval', 'Approval', 'select', ['manual', 'auto'], 'manual: a person sets approved on each experiment'], ['allow', 'Parameters SKT may change', 'allow'],
    ['canary.nodes', 'Canary nodes', 'number'], ['canary.percent', 'Canary percent of the pool', 'number'], ['canary.minDuration', 'Shortest canary', 'text', null, 'e.g. 30m'],
    ['rollback.consecutiveWindows', 'Guard: bad windows in a row before a roll back', 'number'], ['rollback.window', 'Guard: window', 'text', null, 'e.g. 1m'], ['slo.latency.maxRegressionPercent', 'Guard: p99 may get worse by at most (%)', 'number']],
  AlertScope: [['prometheus.url', 'Prometheus', 'text'], ['alertmanager.url', 'Alertmanager', 'text', null, 'without it AlwaysSilenced is not judged'], ['quality.window', 'History window', 'text', null, 'e.g. 30d'], ['quality.resyncInterval', 'Read again every', 'text'],
    ['quality.noisy.firingsAbove', 'Noisy above (activations in the window)', 'number'], ['quality.flapping.activationsPerDayAbove', 'Flapping above (activations a day)', 'number'], ['quality.flapping.medianDurationBelow', 'Flapping: median firing time below', 'text'],
    ['quality.neverFired.after', 'NeverFired after', 'text'], ['quality.alwaysSilenced.silencedFractionAbove', 'AlwaysSilenced above (share of firing time)', 'number'], ['ownership.requireRunbook', 'A runbook is required', 'bool']],
};
const getPath = (o, p) => p.split('.').reduce((x, k) => (x && typeof x === 'object' ? x[k] : undefined), o);
function setPath(o, p, v) {
  const ks = p.split('.'); let x = o;
  for (const k of ks.slice(0, -1)) { if (!x[k] || typeof x[k] !== 'object') { if (v === undefined) return; x[k] = {}; } x = x[k]; }
  if (v === undefined) delete x[ks[ks.length - 1]]; else x[ks[ks.length - 1]] = v;
}
/** The plain fields of a spec nobody wrote a form for: strings, numbers and switches, three levels deep. */
function plainFields(spec, pre, out) {
  for (const [k, v] of Object.entries(spec || {})) {
    const p = pre ? `${pre}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) { if (p.split('.').length < 3) plainFields(v, p, out); } else if (['string', 'number', 'boolean'].includes(typeof v) && out.length < 30) out.push([p, p, typeof v === 'number' ? 'number' : typeof v === 'boolean' ? 'bool' : 'text']);
  }
  return out;
}
/**
 * The allow-list of a TuningPolicy as a picker: the parameters by group, each a card (key, what it does, the value now,
 * the one a detector proposes, the default, the risk), "Select all" and a tri-state box per group, a filter.
 * Writes spec.allow: entries already there keep their form (`sysctl:key`), new ones are plain keys.
 */
const SKT_GROUP_NAMES = [['network', 'Network'], ['cpu', 'CPU and interrupts'], ['memory', 'Memory'], ['disk', 'Disk'], ['files', 'Files and processes'], ['other', 'Other']];
function sktAllowPicker(ed, params, touch) {
  const fromKeys = SKT_KEYS.flatMap(([g, ks]) => ks.map((key) => ({ key, group: { Network: 'network', Memory: 'memory', Disk: 'disk' }[g] || 'files', meaning: '', def: '', risk: '' })));
  const cat = params && params.length ? params : fromKeys;
  const strip = (k) => String(k).replace(/^(sysctl|sysfs):/, '');
  const cur = () => (Array.isArray(getPath(ed.spec, 'allow')) ? getPath(ed.spec, 'allow') : []);
  const known = new Set(cat.map((p) => p.key));
  const all = [...cat, ...cur().map(strip).filter((k) => !known.has(k)).map((key) => ({ key, group: 'other', meaning: 'Not in the catalogue this dashboard knows', def: '', risk: '' }))];
  let words = [];
  const shown = (p) => words.every((w) => `${p.key} ${p.meaning}`.toLowerCase().includes(w));
  const box = (attrs) => h('input', { type: 'checkbox', class: 'pk-ck', ...attrs });
  function setKeys(keys, on) {
    let a = [...cur()];
    if (on) { for (const k of keys) if (!a.some((x) => strip(x) === k)) a.push(k); } else a = a.filter((x) => !keys.includes(strip(x)));
    setPath(ed.spec, 'allow', a);
    touch(); sync();
  }
  const cards = all.map((p) => {
    const ck = box({ 'data-allow': p.key, 'aria-describedby': `pk-${p.key.replace(/\W/g, '-')}` });
    ck.addEventListener('change', () => setKeys([p.key], ck.checked));
    const vals = [
      p.now ? h('span', { class: 'pk-v', title: `set by SKT on ${p.now.on} of ${p.now.of} nodes and machines` }, 'now ', h('code', {}, p.now.value), h('span', { class: 'pk-of' }, ` ${p.now.on}/${p.now.of}`)) : null,
      p.proposed ? h('span', { class: 'pk-v pk-to', title: p.proposed.why || null }, '→ ', h('code', {}, p.proposed.value), ' proposed') : null,
      p.def ? h('span', { class: 'pk-v' }, 'default ', h('code', {}, p.def)) : null,
      p.original && p.original !== p.def ? h('span', { class: 'pk-v' }, 'before SKT ', h('code', {}, p.original)) : null].filter(Boolean);
    const el = h('label', { class: 'pk-card', 'data-param': p.key }, ck,
      h('span', { class: 'pk-body', id: `pk-${p.key.replace(/\W/g, '-')}` },
        h('span', { class: 'pk-top' }, h('code', { class: 'pk-key' }, p.key), p.risk ? h('span', { class: `pk-risk ${p.risk}`, title: `What can go wrong when it is set badly: ${p.risk}` }, `${p.risk} risk`) : null),
        p.meaning ? h('span', { class: 'pk-m' }, p.meaning) : null,
        vals.length ? h('span', { class: 'pk-vals' }, vals) : null));
    return { p, ck, el };
  });
  const groups = SKT_GROUP_NAMES.filter(([g]) => all.some((p) => p.group === g)).map(([g, name]) => {
    const mine = cards.filter((c) => c.p.group === g);
    const gb = box({ 'data-allow-group': g, 'aria-label': `All of ${name}` });
    gb.addEventListener('change', () => setKeys(mine.filter((c) => shown(c.p)).map((c) => c.p.key), gb.checked));
    const n = h('span', { class: 'pk-n' });
    const sec = h('section', { class: 'pk-sec', 'data-allow-sec': g, 'aria-label': name }, h('div', { class: 'pk-gh' }, h('label', { class: 'pk-gl' }, gb, h('b', {}, name)), n), h('div', { class: 'pk-grid' }, mine.map((c) => c.el)));
    return { mine, gb, n, sec };
  });
  const allBox = box({ 'data-allow-all': '', 'aria-label': 'Select all parameters' });
  allBox.addEventListener('change', () => setKeys(cards.filter((c) => shown(c.p)).map((c) => c.p.key), allBox.checked));
  const total = h('span', { class: 'pk-n', 'data-allow-count': '' });
  const filter = h('input', { type: 'text', class: 'pk-q', placeholder: 'Filter: key or what it does', 'aria-label': 'Filter parameters', 'data-allow-filter': '', autocomplete: 'off', spellcheck: 'false' });
  filter.addEventListener('input', () => { words = filter.value.toLowerCase().split(/\s+/).filter(Boolean); sync(); });
  const none = h('div', { class: 'pk-none', hidden: true }, 'No parameter matches.');
  const tri = (b, list, on) => { const k = list.filter(on).length; b.checked = list.length > 0 && k === list.length; b.indeterminate = k > 0 && k < list.length; };
  function sync() {
    const on = new Set(cur().map(strip));
    const isOn = (c) => on.has(c.p.key);
    for (const c of cards) { c.ck.checked = isOn(c); c.el.classList.toggle('on', isOn(c)); c.el.hidden = !shown(c.p); }
    for (const g of groups) {
      const vis = g.mine.filter((c) => shown(c.p));
      tri(g.gb, vis, isOn);
      g.n.textContent = `${g.mine.filter(isOn).length} of ${g.mine.length}`;
      g.sec.hidden = !vis.length;
    }
    const vis = cards.filter((c) => shown(c.p));
    tri(allBox, vis, isOn);
    allBox.nextSibling.textContent = words.length ? ' Select all shown' : ' Select all';
    total.textContent = `${cards.filter(isOn).length} of ${cards.length} allowed`;
    none.hidden = vis.length > 0;
  }
  const out = h('div', { class: 'pk', 'data-field': 'allow' },
    h('div', { class: 'pk-head' }, h('b', {}, 'Parameters SKT may change'), h('span', { class: 'pk-sub' }, 'Empty: SKT may change no parameter. A disk parameter is written on the disks of the role a change names.')),
    h('div', { class: 'pk-bar' }, h('label', { class: 'pk-all' }, allBox, ' Select all'), total, filter),
    groups.map((g) => g.sec), none);
  sync();
  return out;
}
function settingsForm(o, ed, params) {
  const fields = FORMS[o.kind] || plainFields(o.spec, '', []);
  if (!fields.length) return h('p', { class: 'od-sub' }, 'No plain field to edit here: change it in YAML.');
  const touch = () => { ed.src = 'form'; ed.box.setAttribute('data-draft', ''); };
  return h('div', { class: 'form od-form' }, fields.map(([path, label, kind, opts, hint]) => {
    const v = getPath(ed.spec, path);
    if (kind === 'allow') return sktAllowPicker(ed, params, touch);
    const set = (raw) => { setPath(ed.spec, path, raw); touch(); };
    const input = kind === 'select' ? dd({ value: v === undefined ? '' : v, attrs: { 'data-field': path }, onChange: (x) => set(x || undefined), options: [{ value: '', label: '(not set)' }, ...opts] })
      : kind === 'bool' ? h('input', { type: 'checkbox', 'data-field': path, checked: v === true, onchange: (e) => set(e.target.checked) })
        : h('input', { type: kind === 'number' ? 'number' : 'text', 'data-field': path, value: v === undefined || v === null ? '' : String(v), oninput: (e) => { const s = e.target.value.trim(); set(s === '' ? undefined : kind === 'number' ? Number(s) : s); } });
    return h('label', {}, label, hint ? h('span', {}, hint) : null, input);
  }));
}
// "changes are off for this cluster: no kubernetes tool server has spec.changes" → the reason alone
const offWhy = (ch) => ch.why.replace(/^changes are off for this cluster:\s*/, '');
// proposals made from this page, so a redraw still shows them: "source/kind/name" → { task, fourEyes, tier }
const settingsProposed = new Map();
const TASK_STATE_TEXT = { AwaitingApproval: 'waits for approval', Executing: 'being sent', Verifying: 'being checked', Done: 'done', Failed: 'failed', Blocked: 'blocked' };
function proposedBanner(r) {
  const st = h('span', { class: 'od-pill wt', 'data-proposed-state': '' }, '…');
  api('GET', `/api/tasks/${encodeURIComponent(r.task)}`).then((v) => { const x = v.task.state; st.textContent = TASK_STATE_TEXT[x] || x; st.className = `od-pill ${x === 'Done' ? 'ok' : x === 'Failed' || x === 'Blocked' ? 'bad' : 'warn'}`; st.setAttribute('data-proposed-state', x); }).catch(() => { st.textContent = 'state not known'; });
  return h('div', { class: 'od-banner ok', 'data-proposed': r.task }, 'Proposed as ', h('a', { href: `#task/${encodeURIComponent(r.task)}` }, r.task), ' ', st,
    ` It waits for ${r.fourEyes ? 'a second person' : 'approval'} (${r.tier || 'W1'}); nothing is written to the cluster until then. The task shows each step.`);
}
function settingsObject(o, source, ch, params) {
  const ed = { spec: JSON.parse(JSON.stringify(o.spec)), src: 'form', yaml: o.yaml, box: null };
  const out = h('div', { class: 'od-plan', 'aria-live': 'polite' });
  const made = settingsProposed.get(`${source}/${o.kind}/${o.name}`);
  if (made) out.append(proposedBanner(made));
  const body = () => ({ kind: o.kind, name: o.name, ...(o.namespace ? { namespace: o.namespace } : {}), ...(ed.src === 'yaml' ? { yaml: ed.yaml } : { spec: ed.spec }) });
  async function plan(btn) {
    btn.disabled = true;
    try {
      const p = await api('POST', `/api/operators/${encodeURIComponent(source)}/settings/plan`, body());
      out.replaceChildren(...[
        h('div', { class: `od-banner${p.allowed ? ' calm' : p.diff.length ? '' : ' calm'}`, 'data-plan': p.allowed ? 'allowed' : 'refused' }, p.diff.length
          ? (p.allowed ? `Saving makes this a proposal, not a change: a second person approves it (${p.tier}), then dop sends it to the cluster, a dry run first. ${cap(p.reason)}.` : p.reason) : 'Nothing would change.'),
        p.diff.length ? [h('h5', {}, `What will be proposed for ${o.kind} ${o.name} (${p.diff.length} ${p.diff.length === 1 ? 'line' : 'lines'})`), h('pre', { class: 'diff', 'data-diff': '' }, p.diff.map((l) => h('div', { class: /: − /.test(l) ? 'del' : 'add' }, l))),
          h('details', {}, h('summary', {}, 'The whole spec after the change'), h('pre', {}, p.after))] : null,
        p.allowed ? h('div', { class: 'row' }, h('input', { type: 'text', placeholder: 'Why (for the approver)', 'aria-label': 'Why', 'data-why': '' }),
          h('button', { class: 'btn pri', 'data-propose': '', onclick: (e) => propose(e.target) }, 'Save as a proposal')) : null].flat());
    } catch (e) { out.replaceChildren(h('div', { class: 'od-banner bad' }, e.message)); } finally { btn.disabled = false; }
  }
  async function propose(btn) {
    btn.disabled = true;
    try {
      const why = (out.querySelector('[data-why]') || {}).value;
      const r = await api('POST', `/api/operators/${encodeURIComponent(source)}/settings/propose`, { ...body(), ...(why ? { why } : {}) });
      ed.box.removeAttribute('data-draft');
      // stay here: the proposal, where it is and what it waits for (kept across redraws of the page)
      settingsProposed.set(`${source}/${o.kind}/${o.name}`, r);
      out.replaceChildren(proposedBanner(r));
      toast(`Proposed as ${r.task}`);
    } catch (e) { out.prepend(h('div', { class: 'od-banner bad' }, e.message)); } finally { btn.disabled = false; }
  }
  const off = !ch.on;
  const yaml = h('textarea', { class: 'od-yaml', spellcheck: 'false', readonly: off, 'aria-label': `YAML of ${o.name}`, 'data-yaml': o.name, oninput: (e) => { ed.yaml = e.target.value; ed.src = 'yaml'; ed.box.setAttribute('data-draft', ''); } }, o.yaml);
  // changes off: every control is shown as it is set and cannot be changed; the reason is on each of them
  const fs = h('fieldset', { class: 'od-fs', disabled: off, title: off ? `Read-only: ${offWhy(ch)}` : null, 'data-readonly-form': off ? '' : null }, settingsForm(o, ed, params));
  ed.box = h('div', { class: 'od-card od-setting', 'data-setting': `${o.kind}/${o.name}` },
    h('div', { class: 'od-scope-top' }, h('b', {}, `${o.kind} ${o.namespace ? `${o.namespace}/` : ''}${o.name}`), o.spec.mode ? odPill(o.spec.mode === 'observe' ? 'wt' : 'warn', `mode ${o.spec.mode}`) : null, off ? odPill('wt', 'read-only') : null),
    fs,
    h('details', {}, h('summary', {}, off ? 'YAML (spec, read-only)' : 'YAML (spec)'), off ? null : h('p', { class: 'od-sub' }, 'Edit the spec here instead of the form: what you change last is what is checked.'), yaml),
    off ? null : h('div', { class: 'row' }, h('button', { class: 'btn pri', 'data-plan-btn': '', onclick: (e) => plan(e.target) }, 'Review and save'), h('button', { class: 'btn', onclick: () => refresh() }, 'Reset')),
    out);
  return ed.box;
}
function opSettings(r, type, source) {
  const s = r.settings;
  const ch = s.changes;
  const kinds = s.kinds.map((k) => {
    const objs = s.objects.filter((o) => o.kind === k.kind);
    if (!k.editable) return odCard(`${k.kind} objects`, k.count === null ? null : String(k.count), k.note,
      k.count === null ? odEmpty('Not read yet.') : odTable(['Name', 'Spec'], objs.map((o) => h('tr', { 'data-readonly': o.name }, h('td', { class: 'odm' }, `${o.namespace ? `${o.namespace}/` : ''}${o.name}`), h('td', {}, h('details', {}, h('summary', {}, 'YAML'), h('pre', {}, o.yaml))))), `No ${k.kind}.`),
      k.count > k.shown ? h('p', { class: 'od-sub' }, `The first ${k.shown} of ${k.count}.`) : null);
    return odCard(k.kind, k.count === null ? null : String(k.count), k.note, k.count === null ? odEmpty(s.machines.length ? 'No cluster read for this source: its settings are on the machines, below.' : 'Its cluster has not been read yet: nothing to show.') : objs.length ? objs.map((o) => settingsObject(o, source, ch, s.params)) : odEmpty(`No ${k.kind} yet.`));
  });
  return [ch.on ? h('div', { class: 'od-banner ok', 'data-changes': 'on' }, `${cap(ch.why)}. Saving a change makes a proposal with one W1 step: a second person approves it, then dop sends it (a dry run first), only into a namespace its changes allow.`)
    : h('div', { class: 'od-banner calm', 'data-changes': 'off', role: 'status' }, h('b', {}, 'Changes are off for this cluster: dop only reads it. '), `Turning them on needs a person: ${offWhy(ch)}. Until then the settings below are shown as they are and cannot be changed here.`),
    kinds,
    s.machines.length ? odCard('Plain machines', String(s.machines.length), 'skt-agent on a machine without Kubernetes keeps its settings in a file there. dop only reads the reports: there is no way to write the file from here.',
      odTable(['Machine', 'Mode', 'Settings file', 'How it is changed'], s.machines.map((m) => h('tr', { 'data-machine-config': m.node }, h('td', { class: 'odm' }, m.node), h('td', {}, m.mode), h('td', { class: 'odm' }, m.file), h('td', { class: 'muted' }, m.note))))) : null];
}
