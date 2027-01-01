// dop · Settings (#settings/<group>/<item>…): the items of the six groups, drawn in the settings frame of the shell.
// A part of the page loaded when its address opens (UI_PARTS in shell.js); it uses the page's helpers, read when it
// runs.
'use strict';
/** Settings → Health: the credentials file (Lock now, the idle lock) and a native dop's sandbox. */
function credsFileHealth(hl, cf) {
  if (!cf) return null;
  const lock = h('button', { class: 'btn small', 'data-credsfile-lock': cf.name, disabled: cf.locked ? '' : null, onclick: (e) => act(e.currentTarget, async () => { await api('POST', '/api/creds-file/lock', {}); await meAgain(); }, 'locked: the values are forgotten') }, 'Lock now');
  const idle = h('select', { 'data-credsfile-idle': '', 'aria-label': 'lock by itself after', onchange: (e) => act(e.currentTarget, () => api('POST', '/api/creds-file/settings', { idleMinutes: Number(e.target.value) }), 'saved') },
    [[0, 'never (default)'], [15, '15 minutes idle'], [60, '1 hour idle'], [240, '4 hours idle'], [1440, '1 day idle']].map(([m, t]) => h('option', { value: String(m), selected: cf.idleMinutes === m ? '' : null }, t)));
  return h('p', { class: `card ownline${cf.locked ? ' bad' : ''}`, 'data-health-credsfile': cf.locked ? 'locked' : 'unlocked' },
    h('b', {}, `Credentials file ${cf.name}: ${cf.locked ? 'locked' : `unlocked${cf.unlockedBy ? ` by ${cf.unlockedBy}` : ''}${cf.unlockedAt ? ` ${ago(cf.unlockedAt)}` : ''}`}`), ` · ${many(cf.count, 'sign-in')} · `,
    cf.locked ? h('a', { href: '#inbox/needs' }, 'Unlock in the Inbox') : lock, ' · Lock by itself: ', idle);
}
/** Settings → Health: what the whole home gives agents (information), its last change, the warnings as notes. */
function wholeHomeHealth(wh) {
  if (!wh || !wh.items) return null;
  const ch = wh.lastChange;
  return h('details', { class: 'card ownline', 'data-health-wholehome-list': String(wh.items.length) },
    h('summary', {}, h('b', {}, `Whole home of ${wh.user}: ${many(wh.items.length, 'sign-in or key', 'sign-ins and keys')} read-only in each worker`),
      wh.confirm ? ' · a person confirms each change (Policy spec.wholeHome.confirm)' : ' · information, nothing waits',
      ch ? h('span', { class: 'muted', 'data-health-wholehome-changed': '' }, ` · changed ${ago(ch.at)}${ch.added.length ? `, new: ${ch.added.join(', ')}` : ''}${ch.gone.length ? `, gone: ${ch.gone.join(', ')}` : ''}`) : null),
    wh.warnings && wh.warnings.length ? h('ul', { class: 'why small', 'data-wholehome-warnings': String(wh.warnings.length) }, wh.warnings.map((w) => h('li', {}, w))) : null,
    ...wholeHomeList(wh.items, ch ? new Set(ch.added) : null));
}
function nativeHealth(hl) {
  const n = hl && hl.native;
  if (!n) return null;
  const line = h('p', { class: `card ownline${n.sandbox.on ? '' : ' bad'}`, 'data-health-native': n.sandbox.on ? 'on' : 'off' },
    h('b', {}, n.sandbox.on ? 'Sandbox agents: on' : 'Sandbox agents: off'), n.sandbox.on ? ` · native core, workers in ${n.sandbox.engine}` : ` · ${n.sandbox.why}`,
    n.wholeHome && n.wholeHome.waiting ? h('span', { class: 'why', 'data-health-wholehome': '' }, ` · ${n.wholeHome.waiting}`) : null);
  const list = n.wholeHome ? wholeHomeHealth(n.wholeHome) : null;
  return list ? h('div', {}, line, list) : line;
}
const fdot = (cls, label) => h('span', { class: `fdot ${cls}`, title: label, 'aria-label': label, role: 'img' });

/** What a source reads, in a few words. */
function readsOf(o) {
  if (o.type === 'alertmanager') return o.read && (o.read.pushedAt || o.read.stale) ? 'Alertmanager webhook: the alerts it pushes' : 'Alertmanager API: firing alerts';
  const m = o.read && o.read.machines;
  if (m) return `skt-agent reports of ${many(m.length, 'machine')}${o.read.objects ? ' and its objects in this cluster' : ''}`;
  return `its objects in the cluster (${opOf(o.type)[3] || o.type})`;
}
function infraShell(item, sub, ...body) { infraShellWith(item, null, sub, ...body); }
/** infraShell with the page's own actions in its head, right of its title. */
function infraShellWith(item, acts, sub, ...body) {
  // { n, meta }: the quiet head (owner 2026-12-30); anything else is a line under it (a worker's crumbs)
  const head = sub && !Array.isArray(sub) && !(sub instanceof Node) && typeof sub === 'object' ? sub : null;
  shell([settingsTabs(`infrastructure/${item}`, acts, head), sub && !head ? h('p', { class: 'sub', 'data-infra-sub': item }, sub) : null, ...body]);
}
/**
 * In a row of Cloud accounts and Workers (owner 2026-12-26: what the Fleet card backs had): the environment as one
 * select, the same choice and API as the Status tab's (POST /api/prod/env, kept with who, audited), in its colour.
 */
function envInline(kind, name) {
  const key = `${kind}:${name}`;
  const sub = fleetEnv.get(key);
  const cur = sub && sub.env ? sub.env : '';
  const sel = h('select', { class: `envsel${cur ? ` ${cur}` : ''}`, 'aria-label': `Environment of ${name}`, 'data-env-pick': key, 'data-env': cur, title: cur ? `${cur}: ${sub.from}` : 'environment not known: pick one' },
    h('option', { value: '' }, sub && sub.env && !sub.set ? `as read: ${sub.env}` : 'as read (none)'),
    [...new Set([...ENV_CHOICES, ...(sub && sub.set ? [sub.set.env] : [])])].map((e) => h('option', { value: e, ...(sub && sub.set && sub.set.env === e ? { selected: '' } : {}) }, e)));
  sel.addEventListener('change', async () => {
    sel.disabled = true;
    const t0 = Date.now();
    try {
      await api('POST', '/api/prod/env', { subject: key, env: sel.value || null });
      await loadProd();
      toast(sel.value ? `${name}: ${sel.value}` : `${name}: as dop reads it`);
      refresh(undefined, t0);
    } catch (e) { failed(e); } finally { sel.disabled = false; }
  });
  return sel;
}
/** The environments of every place, for a page that shows them (soft: a page without them still draws). */
async function loadEnvs() {
  const pe = await api('GET', '/api/prod?subjects=1').catch((e) => { if (e.message === 'sign in') throw e; return null; });
  if (pe && pe.subjects) fleetEnv = new Map(pe.subjects.map((x) => [x.key, x]));
}
const INFRA_KINDS = [['all', 'All'], ['server', 'Servers'], ['cluster', 'Clusters'], ['cloud', 'Clouds'], ['attention', 'Needs attention']];
/** Its "+ Add server" and "+ Add cluster": an ssh tool server; a join code for the DOP Cluster Agent (in a panel). */
function infraAddButtons(panel) {
  const srv = h('a', { class: 'btn pri', href: '#connections/add/ssh', 'data-infra-add': 'server', title: 'Servers over SSH: Connect a system, dop runs a task\'s commands there after approval' }, '+ Add server');
  const cl = h('button', { type: 'button', class: 'btn', 'data-infra-add': 'cluster', title: 'A join code and one kubectl command for the DOP Cluster Agent', 'aria-expanded': String(!panel.hidden && !!panel.querySelector('[data-add-cluster]')) });
  cl.textContent = '+ Add cluster';
  cl.addEventListener('click', () => {
    const open = !panel.hidden && panel.querySelector('[data-add-cluster]');
    if (open) { panel.hidden = true; panel.replaceChildren(); cl.setAttribute('aria-expanded', 'false'); return; }
    panel.replaceChildren(addClusterCard()); panel.hidden = false; cl.setAttribute('aria-expanded', 'true'); panel.querySelector('input').focus();
  });
  return [srv, cl];
}
/**
 * The credential checks a place's access rests on: the credential of its ssh tool server, and the credentials of the
 * systems (connections) its tool server and its sources read through, matched by name. "ok · checked 5m ago", "failing",
 * "not checked"; '—' when no check covers it (a cluster agent, a host nothing signs in to).
 */
function accessCheck(names, probes) {
  const want = new Set(names.filter(Boolean));
  const ps = (probes || []).filter((p) => want.has(p.credential));
  if (!ps.length) return { state: 'none', text: '—', title: 'No credential check covers how dop reaches it' };
  const bad = ps.filter((p) => !p.ok && p.checked !== 'none');
  const state = bad.length ? 'failing' : ps.every((p) => p.checked === 'none') ? 'unchecked' : 'ok';
  const at = Math.max(0, ...ps.map((p) => p.at || 0));
  const word = { ok: 'ok', failing: 'failing', unchecked: 'not checked' }[state];
  return { state, text: at ? `${word} · checked ${ago(at)}` : word, at, title: ps.map((p) => `${p.credential}: ${p.ok ? 'ok' : p.cause || p.error || 'failed'}`).join('; ') };
}
/** The check of a cloud account in the same words: read-only proven, failing, or not checked. */
function cloudCheck(a) {
  const st = cloudState(a);
  const at = (a.check && a.check.at) || a.checkedAt || 0;
  const state = st[0] === 'ok' ? 'ok' : st[0] === 'bad' ? 'failing' : 'unchecked';
  const word = { ok: 'ok', failing: 'failing', unchecked: 'not checked' }[state];
  return { state, text: at && state !== 'unchecked' ? `${word} · checked ${ago(at)}` : word, at, title: `${a.name}: ${st[1]}` };
}
/** The credentials each tool server and source reads through, from the systems (/api/services): name → credential names. */
function credsByUse(svc) {
  const m = new Map();
  for (const s of (svc && svc.services) || []) {
    const creds = s.items.filter((i) => i.kind === 'Credential').map((i) => i.name);
    if (!creds.length) continue;
    for (const i of s.items) if (i.kind !== 'Credential') m.set(i.name, [...(m.get(i.name) || []), ...creds]);
  }
  return m;
}
/**
 * Every place dop knows, one row each (owner 2026-12-26: a compact table, not flip cards): name, kind, environment,
 * access (ssh, Kubernetes or a cloud; read-only or write) with its credential check, when dop last read it, its open
 * findings. The servers the sources report, the hosts only reached over ssh, the clusters, the cloud accounts (one page
 * for places, owner 2026-12-26); `src` the Sources of /api/fleet by name.
 */
function placeRows(f, sv, cl, ssh, more = {}) {
  const probes = more.probes || [];
  const via = more.via || new Map();
  const credsOf = (names) => names.flatMap((n) => [n, ...(via.get(n) || [])]);
  const src = new Map(f.operators.filter((o) => o.kind === 'Source').map((o) => [o.name, o]));
  const readAt = (names) => Math.max(0, ...names.map((n) => { const o = src.get(n); return o && o.enabled && o.read && o.read.at ? o.read.at : 0; }));
  const byName = new Map();
  for (const s of sv.servers) for (const n of [s.name, ...s.aliases]) byName.set(n.toLowerCase(), s);
  const sshOf = new Map(), sshOnly = [];
  for (const x of ssh || []) { const s = byName.get(String(x.name).toLowerCase()) || byName.get(String(x.address).toLowerCase()); if (s) sshOf.set(s.name, x); else sshOnly.push(x); }
  const sshAccess = (x) => ({ how: 'ssh', mode: 'write', text: `ssh · ${x.server}`, note: x.production ? 'write: every command needs an approval' : 'write: a task\'s commands, after approval', href: toolHref(x),
    check: accessCheck([x.credential, ...credsOf([x.server])], probes) });
  const rows = [];
  for (const s of sv.servers) {
    const x = sshOf.get(s.name);
    const ids = new Set([...s.alerts.map((a) => a.finding), ...s.findings.map((y) => y.id)]);
    rows.push({ kind: 'server', name: s.name, also: s.aliases, state: SRV_STATE[s.status] || ['', s.status], attn: s.status !== 'ok',
      env: (fleetEnv.get(`server:${s.name}`) || {}).env || (x && x.environment) || '',
      access: x ? sshAccess(x) : { how: s.machine ? 'agent' : 'reports', mode: 'read-only', text: s.machine ? 'skt-agent' : 'reports', note: `read-only: ${s.sources.join(', ') || 'its sources'} report it`, check: accessCheck(credsOf(s.sources), probes) },
      seen: Math.max(s.machine ? s.machine.at : 0, readAt(s.sources)), findings: ids.size });
  }
  for (const x of sshOnly) rows.push({ kind: 'server', name: x.name, also: [x.address], state: ['ok', 'reached over ssh'], attn: !(x.hostKeys && x.hostKeys.length), ssh: true,
    env: (fleetEnv.get(`server:${x.name}`) || {}).env || x.environment || (x.production ? 'production' : ''), access: sshAccess(x), seen: 0, findings: 0 });
  for (const c of cl.clusters) {
    const a = c.agent;
    const st = a && a.state !== 'connected' ? [a.state === 'waiting' ? 'wt' : 'you', `agent ${AGENT_STATE[a.state]}`] : CL_STATE[c.state] || ['', c.state];
    const sc = c.security && c.security.counts ? Object.values(c.security.counts).reduce((n, v) => n + (typeof v === 'number' ? v : 0), 0) : 0;
    const check = accessCheck(a ? [] : credsOf([c.name, ...c.operators.map((o) => o.source)]), probes);
    rows.push({ kind: 'cluster', name: c.name, title: c.title, also: [c.title], state: st, attn: c.state !== 'ok' || (a && a.state !== 'connected'), c,
      env: (fleetEnv.get(`cluster:${c.name}`) || {}).env || '',
      access: a ? { how: 'k8s', mode: 'read-only', text: 'k8s · cluster agent', note: 'read-only: get, list, watch; never Secrets', check }
        : c.name === 'own' ? { how: 'k8s', mode: 'read-only', text: 'k8s · in-cluster', note: 'read-only: the cluster dop runs in', check }
          : { how: 'k8s', mode: 'read-only', text: 'k8s · operators', note: `read-only: ${c.operators.map((o) => o.source).join(', ') || 'no source reads it yet'}`, check },
      seen: Math.max(a && a.lastSeen ? a.lastSeen : 0, readAt(c.operators.map((o) => o.source))), findings: sc });
  }
  for (const a of more.clouds || []) {
    const st = cloudState(a);
    rows.push({ kind: 'cloud', name: a.name, title: a.title, also: [a.title, a.target, CLOUD_NAME[a.provider] || a.provider], state: [st[0] || 'wt', st[1]], attn: st[0] === 'bad' || !!a.readError, a,
      env: (fleetEnv.get(`cloud:${a.name}`) || {}).env || '',
      access: { how: 'cloud', mode: 'read-only', text: `${CLOUD_NAME[a.provider] || a.provider} · federation`, note: 'read-only: no key stored', href: CLOUD_SIGNIN, check: cloudCheck(a) },
      seen: a.inventory ? a.inventory.at : 0, findings: 0 });
  }
  return rows;
}
const infraMatch = (r, kind, q) => (kind === 'all' || (kind === 'attention' ? r.attn : r.kind === kind))
  && (!q || [r.name, ...(r.also || []), r.kind, r.env, r.access.text].join(' ').toLowerCase().includes(q.toLowerCase()));
/** A cloud account's Check (read-only proven?) and Read now. */
function cloudActs(a) {
  const check = h('button', { type: 'button', class: 'btn small', 'data-cloud-check': a.name, disabled: a.enabled ? null : '' }, 'Check');
  const read = h('button', { type: 'button', class: 'btn small', 'data-cloud-read': a.name, disabled: a.enabled ? null : '' }, 'Read now');
  check.addEventListener('click', () => act(check, async () => { const x = await api('POST', `/api/cloud/accounts/${encodeURIComponent(a.name)}/check`, {}); toast(x.ok ? `${a.name}: read-only ✓` : `${a.name}: ${x.readOnly === 'no' ? 'writes are allowed' : x.error || 'not proven read-only'}`); }));
  read.addEventListener('click', () => act(read, () => api('POST', `/api/cloud/accounts/${encodeURIComponent(a.name)}/read`, {}), `${a.name} read`));
  return [check, read];
}
/** The Clouds chip of Servers & clusters (Settings → Cloud accounts until 2026-12-26): one row per account, as it was. */
function cloudTable(accts) {
  const what = (a) => { const v = a.inventory; return !v ? h('span', { class: 'muted' }, 'not read yet') : v.provider === 'aws' ? `${many(v.totals.ec2, 'EC2 instance')} · ${many(v.totals.eks, 'EKS cluster')} · ${many(v.totals.rds, 'RDS database')}` : `${v.instances ? many(v.instances.total, 'instance') : '– instances'} · ${v.gke ? many(v.gke.length, 'GKE cluster') : '– GKE clusters'}`; };
  const row = (a) => {
    const st = cloudState(a);
    const ck = cloudCheck(a);
    return h('tr', { 'data-cloud': a.name, 'data-provider': a.provider },
      h('td', {}, h('span', { class: 'iname' }, fdot(st[0] || 'wt', st[1]), h('a', { href: CLOUD_SIGNIN, title: `${a.name}: its credential, in Connections → Every sign-in` }, a.title || a.name))),
      h('td', {}, CLOUD_NAME[a.provider] || a.provider, h('div', { class: 'muted small odm' }, a.provider === 'aws' ? `account ${a.target}` : `project ${a.target}`)),
      h('td', { 'data-l': 'access' }, odPill(st[0] || 'wt', st[1]), h('div', { class: 'muted small', 'data-access-check': ck.state, title: ck.title }, ck.text), a.readError ? h('div', { class: 'badc small', title: a.readError.error }, 'last read failed') : null),
      h('td', { class: 'ienv' }, envInline('cloud', a.name)),
      h('td', { class: 'w-hide', 'data-l': 'read' }, what(a), a.inventory ? h('div', { class: 'muted small' }, `read ${ago(a.inventory.at)} · $0`) : null),
      h('td', { class: 'w-hide odm', 'data-l': 'signs as' }, a.role || a.serviceAccount || 'federated identity'),
      h('td', { class: 'iact' }, h('div', { class: 'row' }, cloudActs(a))));
  };
  return odTable(['Account', 'Cloud', 'Access', 'Environment', 'What it read', 'Signs as', ''], accts.map(row), 'No cloud account yet. Add one with + Add cloud account.', { 'data-infra-table': 'clouds' });
}
let infraT;
/**
 * #settings/infrastructure/servers[?kind=server|cluster|cloud|attention]: every place in one table, its chips (kind; the
 * chip is kept in the address) and its search; the adds in the page head: + Add server, + Add cluster, and on the Clouds
 * chip + Add cloud account.
 */
async function infraServersTab(q) {
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  const want = new URLSearchParams((q || '').replace(/^\?/, '')).get('kind');
  // the address names the chip (a chip pressed writes it there); without it the chip stays as it was (an old #fleet
  // address, Back), but Clouds is always in the address, so an address without it is not Clouds
  if (want && INFRA_KINDS.some(([k]) => k === want)) infraKind = want;
  else if (!want && infraKind === 'cloud') infraKind = 'all';
  // the agents' gauges change without an event: read again every minute while the table is open
  clearTimeout(infraT);
  infraT = setTimeout(() => { if (/^#settings\/infrastructure\/servers/.test(location.hash) && !document.hidden) refresh(true); }, 60e3);
  const [f, sv, cl, ssh, pe, cloud, probes, svc] = await Promise.all([api('GET', '/api/fleet'), api('GET', '/api/fleet/servers'), api('GET', '/api/fleet/clusters'), sshHosts().catch(soft), api('GET', '/api/prod?subjects=1').catch(soft),
    api('GET', '/api/cloud').catch(soft), api('GET', '/api/credentials').catch(soft), api('GET', '/api/services').catch(soft)]);
  fleetEnv = new Map(((pe && pe.subjects) || []).map((x) => [x.key, x]));
  const accts = (cloud && cloud.accounts) || [];
  const rows = placeRows(f, sv, cl, ssh, { clouds: accts, probes: probes || [], via: credsByUse(svc) }).sort((a, b) => (b.attn - a.attn) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  // Run check on a row: whether it can run, for the servers reached over ssh (a handful); the others have no SSH
  const checks = new Map(await Promise.all(rows.filter((r) => r.kind === 'server' && r.access.how === 'ssh').slice(0, 30).map(async (r) => [r.name, await api('GET', checkHref(r.name)).catch(soft)])));
  const panel = h('div', { class: 'fl-panel-box', 'data-infra-panel': '', hidden: '' });
  const box = h('div', { 'data-infra-places': '' });
  const head = ['Name', 'Kind', 'Environment', 'Access', 'Last seen by dop', 'Open findings', ''];
  const placeHref = (r) => (r.kind === 'cluster' ? clusterHref(r.name) : r.kind === 'cloud' ? CLOUD_SIGNIN : serverHref(r.name));
  const row = (r) => h('tr', { 'data-place': `${r.kind}:${r.name}`, 'data-kind': r.kind, 'data-attn': r.attn ? '1' : '0' },
    h('td', {}, h('span', { class: 'iname' }, fdot(r.state[0], r.state[1]), h('a', { href: placeHref(r), 'data-place-link': r.name, title: r.kind === 'cloud' ? `${r.name}: ${r.state[1]}. Its credential in Connections → Every sign-in` : `${r.name}: ${r.state[1]}. Its status and what dop knows of it` }, r.title && r.title !== r.name ? r.title : r.name)),
      r.also && r.also.filter((x) => x && x !== r.name && x !== r.title).length ? h('div', { class: 'muted small' }, `also ${r.also.filter((x) => x && x !== r.name && x !== r.title).join(', ')}`) : null),
    h('td', { class: 'ikind' }, r.kind), h('td', { class: 'w-hide ienv' }, r.kind === 'cloud' ? envInline('cloud', r.name) : r.env ? h('span', { class: `envchip ${r.env}`, 'data-env-chip': r.env }, r.env === 'production' ? 'prod' : r.env) : h('span', { class: 'muted' }, '–')),
    h('td', { 'data-access': `${r.access.how}:${r.access.mode}`, 'data-l': 'access' }, r.access.href ? h('a', { href: r.access.href }, r.access.text) : r.access.text, h('div', { class: 'muted small' }, r.access.note),
      h('div', { class: `small acheck ${r.access.check.state}`, 'data-access-check': r.access.check.state, title: r.access.check.title }, r.access.check.text)),
    h('td', { class: 'w-hide', 'data-seen': r.seen ? String(r.seen) : '', 'data-l': 'last seen' }, r.seen ? h('time', { datetime: new Date(r.seen).toISOString(), title: when24(r.seen) }, ago(r.seen)) : h('span', { class: 'muted' }, r.ssh ? 'never read: ssh only' : '–')),
    h('td', { class: 'n', 'data-l': 'open findings' }, r.findings ? h('a', { href: `${FD_HOME}?q=${encodeURIComponent(r.name)}`, 'data-place-findings': String(r.findings), title: `The open findings about ${r.name} in Inbox → Findings` }, String(r.findings)) : h('span', { class: 'muted', 'data-place-findings': '0' }, '0')),
    h('td', { class: 'iact', 'data-place-actions': '' }, r.kind === 'cluster' ? clusterReadButton(r.c, r.c.agent, true) : r.kind === 'cloud' ? cloudActs(r.a)[0] : checkButton(r.name, checks.get(r.name) || null, true)));
  const keep = (k) => {
    // the chip is part of the address (a Clouds link lands on it), the rest of the query stays
    const [path, qs = ''] = location.hash.split('?');
    const p = new URLSearchParams(qs);
    if (k === 'all') p.delete('kind'); else p.set('kind', k);
    const to = `${path}${p.toString() ? `?${p.toString()}` : ''}`;
    if (to !== location.hash) { history.replaceState(history.state, '', to); pageAt = location.hash; }
  };
  const chips = INFRA_KINDS.map(([k, label]) => h('button', { type: 'button', class: 'chip', 'data-infra-kind': k, 'aria-pressed': String(infraKind === k), onclick: () => { infraKind = k; keep(k); draw(); } }, label, h('span', { class: 'n', 'data-n': '' })));
  const find = h('input', { type: 'search', placeholder: 'Search places', 'aria-label': 'Search servers, clusters and cloud accounts', 'data-infra-search': '', value: infraFind, oninput: () => { infraFind = find.value.trim(); draw(); } });
  const [srvAdd, clAdd] = infraAddButtons(panel);
  const cloudAdd = h('a', { class: 'btn', href: CLOUD_SIGNIN, 'data-infra-add': 'cloud', title: 'A cloud account, read-only by federation: no key is stored' }, '+ Add cloud account');
  const draw = () => {
    for (const b of chips) { const k = b.dataset.infraKind; b.setAttribute('aria-pressed', String(infraKind === k)); b.querySelector('[data-n]').textContent = String(rows.filter((r) => infraMatch(r, k, infraFind)).length); }
    cloudAdd.hidden = infraKind !== 'cloud';
    box.dataset.kind = infraKind;
    if (infraKind === 'cloud') {
      const fq = infraFind.toLowerCase();
      box.replaceChildren(cloudTable(accts.filter((a) => !fq || [a.name, a.title, a.target, a.provider, CLOUD_NAME[a.provider]].join(' ').toLowerCase().includes(fq))));
      return;
    }
    const shown = rows.filter((r) => infraMatch(r, infraKind, infraFind));
    box.replaceChildren(pagedTable(head, shown, `infra-places:${infraKind}:${infraFind}`, row,
      rows.length ? 'Nothing matches.' : 'Nothing known yet: no server reports, no cluster is read, no ssh host or cloud account is set. Add one with + Add server, + Add cluster or + Add cloud account.', { 'data-infra-table': 'places' }));
  };
  draw();
  // the counts are on the chips; how to read the page is in Help (owner 2026-12-30: no intro sentence)
  shell([settingsTabs('infrastructure/servers', [srvAdd, clAdd, cloudAdd], { meta: h('a', { href: '#knowledge/map', 'data-infra-map': '' }, 'Map on Knowledge →') }),
    h('div', { class: 'fl-bar', role: 'group', 'aria-label': 'Show' }, chips, find), panel, box]);
}
/** #settings/infrastructure/workers: the worker pools (each with its nodes and task pods), the workers now, their history. */
async function infraWorkersTab() {
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  const [wk, hist] = await Promise.all([api('GET', '/api/workers').catch(soft), api('GET', '/api/sessions?limit=30').catch(soft), loadEnvs()]);
  const pools = (wk && wk.pools) || [];
  const panel = h('div', { 'data-infra-panel': '', hidden: '' });
  const help = h('button', { type: 'button', class: 'btn', 'data-infra-add': 'pool', 'aria-expanded': 'false', onclick: (e) => { const on = panel.hidden; panel.replaceChildren(...(on ? [poolHelp()] : [])); panel.hidden = !on; e.currentTarget.setAttribute('aria-expanded', String(on)); } }, 'Worker pool settings');
  // quiet counts by the title (owner 2026-12-30: no sentence): pools, then slots in use and the workers running now
  const run = (wk && wk.workers.length) || 0;
  infraShellWith('workers', help, { n: pools.length, meta: [pools.length ? h('span', { 'data-infra-slots': '' }, `slots ${pools.reduce((a, p) => a + p.used, 0)}/${pools.reduce((a, p) => a + p.max, 0)}`) : null, h('span', { 'data-infra-running': String(run) }, `${run} running`)] },
    panel,
    blk('pools', 'teal', `Worker pools (${pools.length})`, pools.length ? h('div', { class: 'pools', 'data-infra-pools': String(pools.length) }, pools.map(poolCard))
      : h('div', { class: 'empty', 'data-infra-pools': '0' }, 'No worker pool is set: every task pod runs in the cluster dop runs in. Worker pool settings says how to add one.')),
    workerLists(wk, hist));
}
function poolHelp() {
  return h('div', { class: 'fl-panel', 'data-pool-help': '' }, h('h3', { style: 'margin:0 0 6px' }, 'Worker pool settings'),
    h('p', { style: 'margin:0 0 6px' }, 'A worker pool is a second cluster where task pods run when this one is full. It is set where dop runs, not here: --remote-workers <dir> with the files server, token (and reader-token, ca.crt), the pool\'s name and how many tasks it takes at a time. With DOP_REMOTE_WORKERS_CLUSTER its nodes and pods are read through that cluster\'s DOP Cluster Agent.'),
    h('p', { class: 'muted', style: 'margin:0' }, 'The pool says itself whether it takes tasks now: the capacity flag (a ConfigMap in its namespace). When it does not, new tasks run in this cluster.'));
}
/**
 * The history's first line while no worker runs: when one last ran, and the tasks since then that ended before a
 * worker started (they leave no session, so the list alone looks stuck); "why" opens them with the reason of their
 * last move. Nothing when the server does not say (an older core).
 */
function workerSince(hist) {
  const s = hist && hist.since;
  if (!s) return null;
  const last = s.lastRun ? h('span', {}, 'Last worker run: ', h('time', { datetime: new Date(s.lastRun).toISOString(), title: when24(s.lastRun) }, ago(s.lastRun)), ` (${when24(s.lastRun)})`)
    : h('span', {}, `No worker run in the last ${many(hist.keepDays || 30, 'day')}`);
  const bits = [last,
    s.endedCount ? ` · ${many(s.endedCount, 'task')} since then ended before a worker started` : '',
    s.waiting ? ` · ${s.waiting} ${s.waiting === 1 ? 'waits' : 'wait'} for an answer, an approval or a slot` : ''];
  if (!s.endedCount) return h('p', { class: 'muted', 'data-sessions-since': '' }, bits);
  return h('details', { class: 'wk-since', 'data-sessions-since': '' },
    h('summary', { class: 'muted' }, bits, ' — ', h('span', { class: 'lnk' }, 'why →')),
    h('ul', { 'data-ended-early': '' }, s.ended.map((t) => h('li', { 'data-ended-task': t.key },
      h('a', { href: `#task/${encodeURIComponent(t.key)}` }, h('b', {}, t.key)), ' ', t.title || '', ' · ',
      h('span', { class: `pill ${t.state === 'Done' ? 'ok' : 'bad'}` }, t.state), ` ${when24(t.at)}`,
      h('div', { class: 'muted' }, t.reason ? cap(t.reason) : 'no reason recorded'))),
      s.endedCount > s.ended.length ? h('li', { class: 'muted' }, `and ${s.endedCount - s.ended.length} earlier`) : null));
}
/** The workers running now and the sessions of the last days (each opens its screen). */
function workerLists(w, hist) {
  const card = (x, live) => h('a', { class: 'wk', href: workerHref(x.task), 'data-worker': x.task },
    h('div', {}, h('b', {}, x.task), ' ', h('span', {}, x.title || ''), h('div', { class: 'pod' }, x.worker || 'no worker container: commands run on the core host'),
      h('div', { class: 'muted' }, live
        ? [x.step ? `step ${x.step}` : 'starting', x.agent ? ` · ${x.agent}` : '', x.model ? ` (${x.model})` : '', ` · started ${hm(x.started)} · `, h('span', { 'data-since': x.started }, dur(Date.now() - x.started))]
        : [`${many(x.steps.length, 'step')}${x.steps.length ? ` (${x.steps.slice(0, 4).join(', ')}${x.steps.length > 4 ? ', …' : ''})` : ''}`, ` · ${many(x.commands, 'command')}${x.failed ? `, ${x.failed} failed` : ''}`, ` · took ${dur((x.ended || x.updated) - x.started)} · ${ago(x.ended || x.updated)}`])),
    h('div', {}, live ? (x.state ? h('span', { class: `pill ${STATE[x.state] ?? ''}`, title: x.state }, cap(STAGE_WORDS[x.state] || x.state)) : null) : h('span', { class: `pill ${/^Done/.test(x.outcome || '') ? 'ok' : /^(Failed|Blocked)/.test(x.outcome || '') ? 'bad' : ''}`, title: x.outcome || '' }, (x.outcome || 'ended').split(':')[0])));
  return h('div', { 'data-fleet-workers': '' },
    blk('running', 'teal', `Workers running now${w ? ` (${w.workers.length}${w.wip ? ` of ${w.wip} slots` : ''})` : ''}`, w && w.workers.length ? h('div', { class: 'wks', 'data-workers': '' }, w.workers.map((x) => card(x, true))) : h('div', { class: 'empty', 'data-workers': '' }, 'No worker runs now.')),
    hist ? blk('history', 'teal', 'Worker history', w && w.workers.length ? null : workerSince(hist), hist.sessions.length ? histPanel(hist.sessions.map((x) => ({ at: x.ended || x.updated || x.started,
      state: /^Done/.test(x.outcome || '') ? 'done' : /^Failed/.test(x.outcome || '') ? 'failed' : /^Blocked/.test(x.outcome || '') ? 'blocked' : x.outcome ? 'waiting' : '', body: card(x, false) })), { name: 'workers', attrs: { 'data-sessions': '' } }) : h('div', { class: 'empty', 'data-sessions': '' }, 'No finished session yet.'),
      w ? h('p', { class: 'muted' }, `Each one opens its screen: what the worker and its agent do, live. Screens of finished work are kept ${many(w.keepDays, 'day')}.`) : null) : null);
}

/**
 * Settings → Infrastructure → Operators, the one home of the operators and alerts (owner 2026-12-22: Sources only names
 * them; 2026-12-26: out of the gone Fleet into Settings, the cards as they were): the tiles
 * and their drawer (health, version and update, clusters, objects, events, alerts, the feed with its switch, what it
 * reads, what waits for it, its findings, its page and settings), grouped by kind or cluster on a chip, a search past
 * OPS_MANY; under them a Source only proposed and the operators to connect or install.
 */
async function infraOperatorsTab(sel) {
  const nul = (e) => { if (e.message === 'sign in') throw e; return null; };
  const [f, sum, fd, cat, kw] = await Promise.all([api('GET', '/api/fleet'), api('GET', '/api/operators/summary').catch(nul), feedsData().catch(nul), operatorCatalog().catch(nul), api('GET', '/api/store/metrics?series=0').catch(nul)]);
  const sources = f.operators.filter((o) => o.kind === 'Source');
  const known = (n) => n === 'devops' || sources.some((o) => o.name === n);
  const unknown = sel && !known(sel);
  const watched = fd ? fd.feeds.filter((x) => x.r.kind === 'Source') : [];
  const fresh = fd ? fd.fresh.filter((p) => p.kind === 'Source') : [];
  const connect = h('a', { class: 'btn pri', href: '#config/new/for/connect', 'data-infra-add': 'operator', title: 'Connect another system: an operator, a cluster, an Alertmanager' }, '+ Connect an operator');
  // a quiet count of those on by the title, the ones off and an unknown address as chips (owner 2026-12-30: no sentence)
  const off = sources.filter((o) => !o.enabled).length;
  infraShellWith('operators', connect, { n: sources.filter((o) => o.enabled).length + 1, meta: [off ? h('span', { class: 'pill', 'data-infra-off': String(off) }, `${off} off`) : null, unknown ? h('span', { class: 'pill warn', 'data-infra-unknown': sel }, `no operator ${sel} in this profile`) : null] },
    opsBlock(f, sum, { fleet: true, store: kw && kw.store, feeds: new Map(watched.map((x) => [x.r.name, { st: x.st, how: x.how, pending: !!(x.o && x.o.pending), el: () => fd.row(x) }])),
      after: [fresh.map(fd.proposedRow), cat] }));
  // #settings/infrastructure/operators/<name> (and the old #fleet/operators/<name>, #fleet/<source>, #sources/operators/<name>) opens its details
  // only while the address still asks for it: a slow read that ends after the person moved on opens nothing
  if (sel && !unknown && !live && opsOpen !== sel && opsArg() === sel) opsShow(sel);
}
/** Fleet → Clusters → Add a cluster: a one-time code and the one command that installs the DOP Cluster Agent (SPEC §5.10.16). */
function addClusterCard() {
  const name = h('input', { type: 'text', placeholder: 'prod-eu', 'aria-label': 'Cluster name', pattern: '[a-z0-9-]{1,32}', 'data-add-cluster-name': '', style: 'width:14em' });
  const ns = h('input', { type: 'text', placeholder: 'all namespaces', 'aria-label': 'Only these namespaces (comma separated)', 'data-add-cluster-ns': '', style: 'width:16em' });
  const out = h('div', { 'data-add-cluster-out': '' });
  const btn = h('button', { type: 'button', class: 'btn', 'data-add-cluster': '' }, 'Make the install command');
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      const r = await api('POST', '/api/clusters', { name: name.value.trim(), namespaces: ns.value.split(',').map((x) => x.trim()).filter(Boolean) });
      const copy = h('button', { type: 'button', class: 'btn ghost', onclick: async () => { try { await navigator.clipboard.writeText(r.command); toast('copied'); } catch { toast('copy it by hand'); } } }, 'Copy');
      out.replaceChildren(h('p', {}, `Run this once with kubectl on cluster `, h('b', {}, r.name), `. The code works once, until ${hm(r.until)}; the card below turns to "connected" when the agent says hello.`),
        h('pre', { class: 'odm', 'data-install-command': '', style: 'white-space:pre-wrap;word-break:break-all' }, r.command), copy);
      refresh(true);
    } catch (e) { toast(e.message); } finally { btn.disabled = false; }
  };
  return odCard('Add a cluster', null, 'The DOP Cluster Agent reads another cluster for dop: inventory, events, and the reads an agent asks for (get, list, describe, logs). It only reads (get, list, watch; never Secrets), connects out to dop over HTTPS, and needs no open port. Same command again for a cluster that exists: a new key.',
    h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, name, ns, btn), out);
}
/**
 * The model budget this profile is held to: the Policy it follows (its Workspace's spec.policy, the profile's own
 * Policy of that name first, then the shared one), with its spec.budgets. Null when it cannot be read.
 */
async function budgetData() {
  if (!me || !me.workspace) return null;
  const ws = await api('GET', `/api/config/resources/Workspace/${encodeURIComponent(me.workspace)}`).catch((e) => { if (e.message === 'sign in') throw e; return null; });
  const name = (ws && ws.doc && ws.doc.spec && ws.doc.spec.policy) || 'default';
  const pol = await api('GET', `/api/config/resources/Policy/${encodeURIComponent(name)}?workspace=${encodeURIComponent(me.workspace)}`).catch((e) => { if (e.message === 'sign in') throw e; return null; });
  return pol && pol.doc && !pol.proposedOnly ? pol : null;
}
/**
 * Settings → Finance → Spend & budget: what is spent, by day, task and model. The budgets are on Settings → Budgets
 * (owner 2026-12-31): here one line with today's spend against the day budget, and the way there.
 */
function budgetCard(pol, spentToday) {
  const b = (pol && pol.doc.spec && pol.doc.spec.budgets) || {};
  return h('div', { class: 'card', 'data-budget-card': pol ? pol.name : 'none', id: 'budget' },
    h('div', { class: 'row sec-meta', 'data-budget-meta': '' },
      h('b', {}, 'Budgets'),
      spentToday !== null && spentToday !== undefined ? h('span', { class: 'pill', 'data-budget-today': String(spentToday) }, `Today ${usd(spentToday)}${b.usdPerDay !== undefined ? ` of $${b.usdPerDay}` : ''}`) : null,
      b.usdPerTask !== undefined ? h('span', { class: 'pill' }, `$${b.usdPerTask} a task`) : null,
      h('a', { href: BUDGETS_HASH, 'data-budget-link': 'spend' }, 'Every budget: Settings → Budgets →')));
}
async function viewUsage() {
  const days = localStorage.getItem('dop-usage') || '7';
  const [u, kb, ic, pol] = await Promise.all([api('GET', `/api/usage?days=${days}`), api('GET', `/api/knowledge/context?days=${days}`).catch(() => null), api('GET', '/api/costs').catch(() => null), budgetData().catch((e) => { if (e.message === 'sign in') throw e; return null; })]);
  const s = u.slack;
  shell([settingsTabs('tokens'),
    budgetCard(pol, u.today ? u.today.usd : null),
    infraBlock(ic),
    segButtons(days, [['1', '24 hours'], ['7', '7 days'], ['30', '30 days']], 'usage'),
    h('h2', { 'data-total': String(u.total.tokens) }, u.total.calls ? `${kilo(u.total.tokens)} tokens in ${u.total.calls} ${u.total.calls === 1 ? 'call' : 'calls'}, about ${usd(u.total.usd)}` : 'No tokens used'),
    u.own && u.own.calls ? h('p', { 'data-own-total': String(u.own.tokens) }, `Of these, own model: ${kilo(u.own.tokens)} tokens in ${u.own.calls} ${u.own.calls === 1 ? 'call' : 'calls'} · ${u.own.usd ? usd(u.own.usd) : '$0 (self-hosted)'}.`) : null,
    u.total.calls ? stageTable(u) : h('div', { class: 'empty' }, 'The model was not called in this time.'),
    u.total.calls ? h('p', { class: 'muted' }, 'The price is an estimate at API rates. With a Claude subscription it is not a bill.') : null,
    kb ? [h('h2', { 'data-tone': 'teal', 'data-blk': 'context-parts' }, 'What the calls were given'),
      kb.calls ? h('table', { class: 't', 'data-breakdown': '' }, h('tr', {}, h('th', {}, 'Call'), h('th', { class: 'n' }, 'Calls'), ...['Instructions', 'Ticket', 'Knowledge', 'Tools', 'History', 'Total'].map((x) => h('th', { class: 'n' }, x)), h('th', { class: 'n' }, 'Over budget')),
        [...kb.roles, { role: 'all', ...kb }].map((r) => h('tr', { 'data-breakdown-row': r.role }, h('td', {}, r.role === 'all' ? h('b', {}, 'All') : STAGE[r.role === 'execute' ? 'work' : r.role] || r.role), h('td', { class: 'n' }, String(r.calls)),
          ...['instructions', 'ticket', 'knowledge', 'tools', 'history', 'total'].map((k) => h('td', { class: 'n' }, kilo(r[k]))), h('td', { class: 'n' }, r.over ? h('span', { class: 'pill bad' }, String(r.over)) : '0')))) : h('div', { class: 'empty' }, 'No call was recorded in this time.'),
      h('p', { class: 'muted', 'data-knowledge-budget': String(kb.budget) }, `Knowledge per call: up to ${kb.budget} tokens (spec.context.knowledgeTokens of the Workspace, or of the Policy, which wins). Estimates: about 4 characters a token. `, h('a', { href: `#config/Workspace/${encodeURIComponent(me.workspace)}/shared`, 'data-knowledge-budget-link': '' }, 'Change the knowledge budget'), ' · ', h('a', { href: '#knowledge' }, 'Knowledge'))] : null,
    h('h2', {}, 'Slack messages'),
    s.messages ? h('p', { 'data-slack': '' }, `${s.messages} read: ${s.byCode} sorted without the model, ${s.byModel} passed to it in batches.`) : h('div', { class: 'empty' }, 'No Slack message was read.'),
    u.tasks.length ? [h('h2', {}, 'Most expensive tickets'), h('table', { class: 't' }, h('tr', {}, h('th', {}, 'Ticket'), h('th', {}, 'Title'), h('th', { class: 'n' }, 'Tokens'), h('th', { class: 'n' }, 'Estimate')),
      u.tasks.map((t) => h('tr', {}, h('td', { class: 'key' }, h('a', { href: `#task/${encodeURIComponent(t.task)}` }, t.task)), h('td', {}, t.title), h('td', { class: 'n' }, kilo(t.tokens)), h('td', { class: 'n' }, usd(t.usd)))))] : null,
    u.models.length ? [h('h2', {}, 'Models'), h('table', { class: 't' }, h('tr', {}, h('th', {}, 'Model'), h('th', { class: 'n' }, 'Calls'), h('th', { class: 'n' }, 'Tokens'), h('th', { class: 'n' }, 'Estimate')),
      u.models.map((t) => h('tr', { 'data-usage-model': t.model }, h('td', {}, t.model, t.provider ? h('span', { class: 'muted', 'data-own-model': '' }, ` · own model · ${t.usd ? usd(t.usd) : '$0'}`) : null), h('td', { class: 'n' }, String(t.calls)), h('td', { class: 'n' }, kilo(t.tokens)), h('td', { class: 'n' }, usd(t.usd)))))] : null]);
}

/** Spend: the infrastructure cost FinOps Operator reports, by cluster and by Service; kept apart from model spend. */
function infraBlock(ic) {
  if (!ic || !ic.clusters.length) return null;
  return [h('h2', { 'data-blk': 'infra-cost', 'data-infra': ic.present ? 'priced' : 'unpriced' }, 'Infrastructure cost (FinOps Operator)'),
    h('p', { class: 'muted' }, 'What the clusters cost as FinOps Operator reports it: a month, in each report\'s own currency. This is not model spend and is not added to it.'),
    h('table', { class: 't', 'data-infra-clusters': '' }, h('tr', {}, h('th', {}, 'Cluster'), h('th', {}, 'Source'), h('th', { class: 'n' }, 'Monthly'), h('th', { class: 'n' }, 'Idle'), h('th', {}, 'Priced nodes'), h('th', {}, 'Last sample')),
      ic.clusters.map((c) => h('tr', { 'data-infra-cluster': c.cluster }, h('td', {}, c.cluster, c.own ? h('span', { class: 'muted' }, ' · this cluster') : null), h('td', {}, h('a', { href: dashHref('finops', c.source) }, c.source)),
        h('td', { class: 'n' }, c.priced ? infraMoney(c.monthly, c.currency) : '–'), h('td', { class: 'n' }, c.priced ? infraMoney(c.idle, c.currency) : '–'),
        h('td', {}, c.coverage.unpriced ? h('span', { class: 'pill warn' }, `${c.coverage.priced} of ${c.coverage.nodes}`) : `${c.coverage.priced} of ${c.coverage.nodes}`), h('td', { class: 'muted' }, c.lastSample ? ago(c.lastSample) : 'never')))),
    ic.present ? null : h('p', { class: 'muted', 'data-infra-unpriced': '' }, 'No node has a price yet, so every amount is 0: add a PriceBook with the machines\' monthly price (bare metal, VMs, rented servers).'),
    ic.services.length ? h('table', { class: 't', 'data-infra-services': '' }, h('tr', {}, h('th', {}, 'Service'), h('th', {}, 'Cluster'), h('th', {}, 'Namespaces'), h('th', { class: 'n' }, 'Monthly')),
      ic.services.map((x) => h('tr', { 'data-infra-service': x.service }, h('td', {}, x.service), h('td', {}, x.cluster), h('td', { class: 'muted' }, x.namespaces.join(', ')), h('td', { class: 'n' }, infraMoney(x.monthly, x.currency))))) : null];
}

/** Fleet → Workers: the workers running now (each opens its screen), and the sessions of the last days. */
/** A remote worker pool (a second cluster that runs task pods): link, capacity flag, node load, its task pods. */
function poolCard(p) {
  const gib = (b) => `${(b / 1024 ** 3).toFixed(1)} GiB`;
  const bar = (used, total, label) => used === undefined || !total ? h('span', { class: 'muted' }, 'no metrics') : h('div', {}, `${label} ${label === 'CPU' ? `${used.toFixed(2)} of ${total} cores` : `${gib(used)} of ${gib(total)}`}`,
    h('div', { class: `meter${used / total > .8 ? ' warn' : ''}`, role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(100 * used / total)), 'aria-label': `${p.name}: ${label}` }, h('i', { style: `width:${Math.min(100, 100 * used / total).toFixed(1)}%` })));
  const c = p.capacity;
  return h('div', { class: 'pool', 'data-pool': p.name },
    h('div', { class: 'ph' }, h('span', { class: 'nm' }, p.name), envInline('pool', p.name),
      h('span', { class: `pill ${p.link.ok ? 'ok' : 'bad'}`, 'data-pool-link': p.link.ok ? 'up' : 'down', title: p.link.error || '' }, p.link.ok ? `link up · ${p.link.ms} ms` : 'link down'),
      c ? h('span', { class: `pill ${c.accept ? 'ok' : 'you'}`, 'data-pool-capacity': c.accept ? 'accept' : 'no' }, c.accept ? 'accepting tasks' : 'not accepting') : h('span', { class: 'pill' }, 'no capacity flag'),
      c ? h('span', {}, c.reason, c.updated ? ` · updated ${ago(Date.parse(c.updated))}` : '') : null,
      h('span', {}, 'tasks here ', h('b', {}, `${p.used} of ${p.max}`)), h('span', { class: 'muted' }, 'when it does not accept, new tasks run in this cluster'),
      p.via ? h('a', { href: clusterHref(p.via), class: 'muted', 'data-pool-via': p.via }, `read through the cluster agent of ${p.via}`) : null),
    !p.link.ok ? h('div', { class: 'muted' }, p.link.error || 'the pool does not answer') : [
      ...p.nodes.map((n) => h('div', { class: 'nd', 'data-pool-node': n.name }, h('span', {}, h('b', {}, n.name), ' ', h('span', { class: `pill ${n.ready ? 'ok' : 'bad'}` }, n.ready ? 'Ready' : 'not ready')), bar(n.cpu.used, n.cpu.cores, 'CPU'), bar(n.memory.used, n.memory.bytes, 'RAM'))),
      h('div', { class: 'pp', 'data-pool-pods': '' }, p.pods.length ? p.pods.map((x) => h('span', {}, x.task ? h('a', { href: workerHref(x.task) }, x.task) : '(no task)', ` ${x.name} · ${x.phase}${x.started ? ` · ${ago(Date.parse(x.started))}` : ''}`)) : 'no task pod there now')]);
}

/** Settings → Infrastructure → Workers → a worker's screen (#settings/infrastructure/workers/<task>): what the worker and its agent do, live, read-only. */
async function infraWorkerScreen(task) {
  {
    const scr = screenOf(task);
    await scr.loaded;
    let v = null;
    try { v = await api('GET', `/api/tasks/${encodeURIComponent(task)}`); } catch (e) { if (e.message === 'sign in') throw e; }
    const s = scr.session;
    return infraShell('workers', [crumbTrail(['Workers', WK_HOME], task), ' · ', h('a', { href: `#task/${encodeURIComponent(task)}` }, 'the task'), ' · read-only: nothing can be typed into a worker from here'],
      h('h2', { 'data-sec': 'screen', 'data-tone': 'slate' }, h('span', { class: 'key' }, task), ' ', v ? v.task.title : ''),
      h('div', { class: 'wkh', 'data-worker-head': task }, v ? pill(v.task.state) : null, s && s.worker ? h('span', {}, 'worker ', h('b', {}, s.worker)) : null, s && s.step ? h('span', {}, 'step ', h('b', {}, s.step)) : null,
        s && s.agent ? h('span', {}, 'agent ', h('b', {}, s.agent), s.model ? ` (${s.model})` : '') : null, s ? h('span', {}, 'started ', h('b', {}, new Date(s.started).toLocaleString())) : null,
        s ? (s.running ? h('span', {}, 'running for ', h('b', { 'data-since': s.started }, dur(Date.now() - s.started))) : h('span', {}, 'took ', h('b', {}, dur((s.ended || s.updated) - s.started)))) : null),
      scr.el);
  }
}

// ---------------------------------------------------------------- health
/** Settings → Health: the store with every part of the state and the config. */
function storeTile(st) {
  if (!st || st.mode !== 'record') return null;
  const line = (k, v, attr) => h('tr', attr || {}, h('td', { class: 'key' }, k), h('td', {}, v));
  const b = st.backup || {}, sb = storeBackup(b);
  const bad = !st.open || !!st.error || (!b.ok && !b.accepted) || (st.lease && !st.lease.held && !st.readOnly);
  const title = st.backend === 'kurwa' ? 'Store cluster' : 'Embedded store';
  const tx = st.txns || {};
  const cached = (st.tables || []).filter((t) => t.mode === 'cache').length;
  // the store cluster as core's client last saw it (every few seconds): replicas, leader, voters, lag, on how many nodes
  const cl = st.cluster;
  const pl = cl && cl.placement && !cl.placement.error ? cl.placement : null;
  const clusterRow = cl ? line('Cluster', [h('span', { class: `pill ${cl.reachable === 0 ? 'bad' : cl.reachable < cl.addrs ? 'warn' : 'ok'}` }, `${cl.reachable} of ${cl.addrs} replicas`),
    ` · leader ${cl.leader === null ? 'none' : cl.leader}`, cl.voters.length ? ` · voters ${cl.voters.join(', ')}` : '',
    cl.replicas.length ? ` · lag ${cl.replicas.map((r) => `${r.id === undefined ? r.addr : r.id}: ${r.lag === null ? 'away' : r.lag}`).join(', ')}` : '',
    pl ? ` · on ${many(pl.nodes, 'node')}${pl.nodes === 1 && cl.addrs > 1 ? ' (one node: no protection from losing it)' : ''}` : '',
    cl.client ? ` · ${cl.client.tls ? 'mutual TLS' : 'no TLS'}${cl.client.token ? ' + token' : ''}` : '',
    cl.down ? ` · away since ${ago(cl.down.since)}: ${cl.down.why}` : ''], { 'data-store-cluster': cl.reachable === 0 ? 'away' : cl.reachable < cl.addrs ? 'some-away' : 'ok' }) : null;
  return blk('store', bad || (cl && cl.reachable === 0) ? 'rose' : sb.level === 'late' ? 'amber' : 'green', title, h('div', { class: 'card', 'data-health-store': 'record' },
    h('p', { style: 'margin:0 0 6px' }, h('span', { class: `pill ${bad ? 'bad' : 'ok'}`, 'data-store-record': bad ? 'bad' : 'ok' }, st.open ? (st.readOnly ? 'reads only' : 'writing') : 'closed'),
      ' ', h('span', { class: 'muted' }, st.readOnly || st.error || 'every part of the state is kept in it'), ' · ', h('a', { href: kwHref(), 'data-kw-page': '' }, 'its page →')),
    h('table', { class: 't' },
      clusterRow,
      st.lease ? line('Writer lease', st.lease.held ? `held${st.lease.fence !== undefined ? ` · fence ${st.lease.fence}` : ''}` : `not held${st.lease.owner ? ` (${st.lease.owner})` : ''}`, { 'data-store-lease': st.lease.held ? 'held' : 'not' }) : null,
      line('Backup', b.lastOkAt ? [sb.level === 'ok' ? '' : h('span', { class: `pill ${sb.level === 'late' ? 'warn' : 'bad'}` }, sb.word), `${sb.level === 'ok' ? '' : ' '}${sb.period} · last good ${ago(b.lastOkAt)}${b.target ? ` · ${b.target}` : ''}${sb.next ? ` · ${sb.next}` : ''}${sb.level === 'ok' ? '' : ` · ${b.why || 'too old'}`}`] : (b.accepted ? 'none: started without one on purpose' : (b.why || 'none')), { 'data-store-backup': b.accepted ? 'accepted' : sb.level }),
      line('Opened', `${ago(st.opened.at)} in ${st.opened.ms} ms · ${st.opened.rows} rows`),
      line('Writes', `${tx.count} transactions, ${tx.ops} changes · ${tx.avgMs} ms each · ${tx.conflicts} conflicts · ${tx.readBacks} read back · ${tx.failures} failed`),
      st.roundTrips !== undefined ? line('Calls to the cluster', String(st.roundTrips)) : null,
      line('Tables', `${(st.tables || []).length} · ${cached} in memory, ${(st.tables || []).length - cached} read by index`))));
}

/**
 * The pollers that are on, by their last run: read fine, failed, stale (the last good run is older than three of its
 * periods, at least 15 min), never ran (no run recorded); idle: stale or never with nothing to read now (a watch with
 * nothing waiting, comments with no open ticket), so their silence is expected.
 */
function pollerCounts(comps, now) {
  const on = comps.filter((c) => c.on);
  const failed = on.filter((c) => c.last && !c.last.ok);
  const never = on.filter((c) => !c.last);
  const stale = on.filter((c) => c.last && c.last.ok && c.everyMs && now - c.last.at > Math.max(3 * c.everyMs, 15 * 60_000));
  const fine = on.filter((c) => c.last && c.last.ok && !stale.includes(c));
  const idle = [...stale, ...never].filter((c) => c.why === 'nothing waits' || c.why === 'no ticket of it is open');
  return { on, failed, never, stale, fine, idle };
}
function pollerCountText(pc) {
  if (!pc.on.length) return '';
  if (pc.fine.length === pc.on.length) return ', all read fine last time';
  return [`, ${pc.fine.length} read fine last time`, pc.failed.length ? `, ${pc.failed.length} failed last time` : '', pc.stale.length ? `, ${pc.stale.length} stale` : '', pc.never.length ? `, ${pc.never.length} never ran` : ''].join('');
}

async function viewHealth(rest) {
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  const [creds, pol, hl, dr, cf] = await Promise.all([api('GET', '/api/credentials').catch(soft), api('GET', '/api/pollers?range=24h').catch(soft), api('GET', '/api/health').catch(soft), api('GET', '/api/config/drift').catch(soft),
    me && me.credsFile ? api('GET', '/api/creds-file').catch(soft) : null]);
  const drift = driftList(dr);
  // #…/health/drift with nothing drifted (fixed meanwhile, or an old link): the page itself
  if (rest === 'drift' && !drift.length) { location.replace('#settings/infrastructure/health'); return; }
  const fall = pol && pol.placement && pol.placement.mode === 'external' ? pol.placement.groups.filter((g) => g.fallback) : [];
  // the credential checks are on Connections (owner 2026-12-26: this page is about dop itself): one line here
  const works = (creds || []).filter((c) => probeState(c) === 'ok').length, failing = (creds || []).filter((c) => probeState(c) === 'failing').length;
  const comps = (pol && pol.components) || [];
  const pc = pollerCounts(comps, Date.now());
  const polOn = pc.on, polBad = pc.failed;
  const where = pol && pol.placement ? (pol.placement.mode === 'external' ? 'in poller pods' : 'inside core') : '';
  shell([
    settingsTabs('health'),
    h('p', { class: `card ownline${failing ? ' bad' : ''}`, 'data-health-creds': `${works}/${failing}` }, h('b', {}, creds ? `Credentials: ${works} work, ${failing} failing` : 'Credentials: not read now'), ' · ',
      h('a', { href: SYS_CHECKS, 'data-health-creds-link': '' }, 'open in Connections → Checks')),
    nativeHealth(hl), credsFileHealth(hl, cf),
    pol ? h('p', { class: `card ownline${polBad.length ? ' bad' : ''}`, 'data-health-pollers-line': `${polOn.length}/${polBad.length}`, 'data-health-pollers-count': `fine ${pc.fine.length} failed ${polBad.length} stale ${pc.stale.length} never ${pc.never.length}` },
      h('b', {}, `Pollers: ${polOn.length} on`, pollerCountText(pc)), pc.idle.length ? h('span', { class: 'muted', title: pc.idle.map((c) => `${c.name}: ${c.why}`).join('\n') }, ` (${pc.idle.length} of them have nothing to read now)`) : '',
      where ? ` · ${where}` : '', ' · ', h('a', { href: pollerHref() }, 'Pollers')) : null,
    fall.length ? blk('poller-pods', 'rose', 'Poller pods', h('div', { class: 'card', 'data-health-pollers': '' }, fall.map((g) => h('div', {}, h('b', {}, `${g.group}: `), g.note)),
      h('p', { class: 'muted', style: 'margin:6px 0 0' }, 'Nothing is missed: core reads them itself meanwhile. ', h('a', { href: pollerHref() }, 'Pollers'), ' shows the pods and their heartbeats.'))) : null,
    drift.length ? h('div', { class: 'card ownline', 'data-drift-line': String(drift.length) }, h('b', {}, `${many(drift.length, 'resource')} ${drift.length === 1 ? 'differs' : 'differ'} from the folder. `),
      h('a', { href: '#settings/infrastructure/health/drift', 'data-drift-review': '' }, 'Review ▸')) : null,
    // on call (SPEC §5.21): each agent with a schedule, on duty now or not
    ...((hl && hl.oncall) || []).map((x) => h('p', { class: 'card ownline', 'data-health-oncall': x.agent, 'data-on': x.on ? 'on' : 'off' }, h('b', {}, `${/on.?call/i.test(x.title) ? 'SRE' : x.title} watch: ${x.line}`), ' · ',
      h('a', { href: `#settings/ai/agents/${encodeURIComponent(x.agent)}/schedule` }, 'Schedule'))),
    storeTile(hl && hl.store),
    rest === 'drift' ? await driftDrawer(dr, drift) : null,
    me && me.build ? h('p', { class: 'muted small', 'data-build': '' }, `DOP Operator ${me.build.version}`, me.build.commit !== 'unknown' ? ` · commit ${me.build.commit.slice(0, 12)}` : '', me.build.date !== 'unknown' ? ` · built ${me.build.date}` : '') : null,
  ]);
  // the KurwaDB card's gear (#settings/infrastructure/health/store): the store's block in view
  if (rest === 'store') { const b = document.querySelector('[data-blk=store]'); if (b) b.scrollIntoView({ block: 'start' }); }
}

/** What differs between the YAML folder and what is in force, as "Kind/name" (a new one marked), from /api/config/drift. */
const driftList = (dr) => (dr ? [...dr.differs.map((id) => ({ id })), ...dr.newInFolder.map((id) => ({ id, isNew: true }))] : []);
/**
 * Health & build → Review: what used to be Settings → Security → Changes about drift (owner 2026-12-22, one page less), in
 * a drawer over Health. Nothing changes from here: taking the folder is `config apply` on the core host, as before; each
 * resource in force is a link to its page, where its versions are and a revert is one click.
 */
async function driftDrawer(dr, drift) {
  const rows = await api('GET', '/api/config/resources').catch((e) => { if (e.message === 'sign in') throw e; return []; });
  const href = (id) => {
    const [kind, name] = id.split('/');
    const r = rows.find((x) => x.kind === kind && x.name === name && (!x.workspace || x.workspace === (me && me.workspace)));
    return r ? cfgHref(r) : null;
  };
  const close = () => { location.hash = '#settings/infrastructure/health'; };
  const x = h('button', { type: 'button', class: 'btn opd-x', 'data-drift-close': '', 'aria-label': 'Close', onclick: close }, '×');
  const el = h('aside', { class: 'opdrawer open still', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'drift-title', 'data-drift-drawer': '' },
    h('div', { class: 'opd-h' }, h('div', { class: 'opd-ht' }, h('h2', { id: 'drift-title' }, 'Differs from the folder'), h('small', {}, `${many(drift.length, 'resource')} · ${dr.storeMode ? 'saved in the store' : 'the folder is the base layer'}`)), x),
    h('p', { class: 'opd-st' }, dr.storeMode ? `Saved in the store; the folder only holds the files resources point at, such as instructions. Every version is kept with who, when and why.` : 'The YAML folder is the base layer; versions saved here are laid over it. Every version is kept with who, when and why.'),
    h('ul', { class: 'opd-crs', 'data-drift-list': '' }, drift.map((d) => { const to = d.isNew ? null : href(d.id); return h('li', { class: 'opd-cr unknown', 'data-drift-item': d.id }, h('i', { class: 'opd-crd', 'aria-hidden': 'true' }),
      h('span', {}, to ? h('a', { class: 'key', href: to }, d.id) : h('b', { class: 'key' }, d.id), h('span', { class: 'opd-crt' }, d.isNew ? 'new in the folder: not in force yet' : 'the folder holds another version than the one in force: its page shows its versions'))); })),
    h('div', { class: 'fix', 'data-drift': '' }, `The folder differs from what is in force: ${drift.map((d) => (d.isNew ? `${d.id} (new)` : d.id)).join(', ')}. Nothing changes until someone runs: `, h('code', {}, 'dop admin config apply -f <folder> --dry-run'), ' and then without --dry-run.'),
    h('p', { class: 'muted small' }, 'To keep what is in force instead, leave it: nothing is taken from the folder by itself.'));
  return el;
}
async function viewDeleted() {
  const gone = await api('GET', '/api/config/deleted');
  // a quiet count by the title (owner 2026-12-30: no sentence); what Restore does is in Help
  shell([settingsTabs('workspace/deleted', null, { n: gone.length }),
    gone.length ? h('div', { 'data-deleted-list': String(gone.length) }, gone.slice().sort((a, b) => b.at - a.at).map((x) => deletedCard(x))) : h('div', { class: 'empty', 'data-no-deleted': '' }, 'Nothing deleted.')]);
}


/** devops-operator's own parts: its agents (role, model, tools, limits, what each works on now) and its models. */
async function systemComponents() {
  let cat;
  let svc = null;
  let mv = null;
  try { [cat, svc, mv] = await Promise.all([api('GET', '/api/catalogue'), api('GET', '/api/services').catch(() => null), api('GET', '/api/models').catch(() => null)]); } catch (e) { if (e.message === 'sign in') throw e; return h('div', { class: 'empty' }, e.message); }
  const here = (e) => !e.workspace || e.workspace === (me && me.workspace);
  const models = cat.filter((e) => e.kind === 'ModelConfig' && e.spec && here(e)).sort((a, b) => a.name.localeCompare(b.name));
  const mstate = Object.fromEntries(((svc && svc.services) || []).flatMap((x) => x.items).filter((i) => i.kind === 'ModelConfig').map((i) => [i.name, i]));
  const link = (kind, e) => h('a', { class: 'key', href: `#config/${kind}/${encodeURIComponent(e.name)}${e.workspace ? '' : '/shared'}` }, e.name);
  return h('div', { 'data-components': '' },
    blk('models', 'slate', 'Models', h('table', { class: 't', 'data-models': '' }, h('tr', {}, ['Model', 'Runs on', 'Paid through', 'Used for', 'Works'].map((x) => h('th', {}, x))),
      models.map((m) => { const st = mstate[m.name]; const own = !String(m.spec.model || '').startsWith('claude-'); return h('tr', { 'data-model': m.name }, h('td', {}, link('ModelConfig', m)), h('td', {}, m.spec.model, (m.spec.fallback || []).length ? h('div', { class: 'muted small' }, `then ${m.spec.fallback.join(', ')}`) : null), h('td', { class: 'muted' }, own ? 'own model' : m.spec.route), h('td', { class: 'muted' }, (m.spec.use || []).join(', ')),
        h('td', {}, st ? [sdot(st.state), ' ', h('span', { class: 'muted' }, st.state === 'ok' ? `last worked ${ago(st.at)}` : 'not used yet')] : h('span', { class: 'muted' }, '–'))); })),
    h('div', { class: 'row' }, h('a', { class: 'btn', href: '#config/new/ModelConfig' }, '+ New model'))),
    ownModels(mv));
}

/** A badge for "local only" (SPEC §5.1.1): no prompt leaves for a model outside the client's network. */
const localOnlyBadge = (mv) => (mv && mv.localOnly ? h('span', { class: 'pill ok', 'data-local-only': '', title: `Set in the ${mv.localOnlyBy.join(' and the ')}: Claude and external providers are never called, and tasks cannot reach hosted model APIs.` }, 'Local only') : null);

/** Own models (SPEC §5.1.1): the ModelProviders, a health check each, and which model does what. */
function ownModels(mv) {
  if (!mv) return null;
  const out = h('div', { class: 'muted', 'data-model-check-out': '' });
  const check = (p) => h('button', { class: 'btn small', 'data-model-check': p.name, onclick: async (ev) => {
    const b = ev.currentTarget; b.disabled = true; out.textContent = `Checking ${p.name}…`;
    try { const r = await api('POST', `/api/models/${encodeURIComponent(p.name)}/check`, {}); out.textContent = r.models.map((x) => `${x.ok ? 'OK' : 'Not OK'}: ${x.text}`).join(' · '); }
    catch (e) { out.textContent = e.message; } finally { b.disabled = false; }
  } }, 'Check');
  const routes = Object.entries(mv.routes || {});
  return blk('own-models', 'slate', 'Own models',
    localOnlyBadge(mv),
    mv.providers.length ? h('table', { class: 't', 'data-providers': '' }, h('tr', {}, ['Server', 'Kind', 'Where', 'Models', 'Price', ''].map((x) => h('th', {}, x))),
      mv.providers.map((p) => h('tr', { 'data-provider': p.name }, h('td', {}, h('a', { class: 'key', href: `#config/ModelProvider/${encodeURIComponent(p.name)}` }, p.name), h('div', { class: 'muted small' }, p.url)),
        h('td', { class: 'muted' }, p.type === 'ollama' ? 'Ollama' : 'OpenAI-compatible'), h('td', {}, p.location === 'external' ? h('span', { class: 'pill warn' }, 'external') : h('span', { class: 'pill ok' }, 'your network')),
        h('td', {}, p.models.map((m) => h('div', {}, m.ref, ' ', h('span', { class: 'muted small' }, `${m.tools ? 'tools' : 'no tools'} · ${Math.round(m.contextTokens / 1024)}k`)))),
        h('td', { class: 'muted' }, p.models.some((m) => m.usdPerMInput || m.usdPerMOutput) ? 'per token' : p.gpuUsdPerHour ? `$${p.gpuUsdPerHour}/GPU hour` : '$0'),
        h('td', {}, check(p))))) : h('p', { class: 'muted' }, 'No own model yet. Run one next to dop (vLLM or Ollama, docs/own-model.md) and add a ModelProvider: jobs without tools (learning, wording, summaries) can run on it for $0, and with local only no prompt leaves your network.'),
    out,
    routes.length ? h('table', { class: 't', 'data-routes': '' }, h('tr', {}, h('th', {}, 'For'), h('th', {}, 'Models, in fallback order')), routes.map(([k, v]) => h('tr', { 'data-route': k }, h('td', {}, k), h('td', {}, v.join(' → '))))) : null,
    h('div', { class: 'row' }, h('a', { class: 'btn', href: '#config/new/ModelProvider' }, '+ New model server'), ' ', h('a', { class: 'btn', href: `#config/Workspace/${encodeURIComponent((me && me.workspace) || '')}/shared` }, 'Routes and local only')));
}
/**
 * The items a group lists (its cards, the sidebar without a search). An item with `find` is a page that has its place
 * elsewhere in the menus (Connections in the top bar, Appearance in the person's menu): only the search shows it.
 */
const setShown = (g) => g.items.filter((it) => !it.find);
/** Whether a page's head carries this add itself (its list then leaves out its own + Add). */
const headAdds = (key, href) => { const a = SET_ADD[key]; return !!a && typeof a === 'object' && a.href === href; };
/** An item as a compact card: its name and what is in it. */
const setCard = (g, it) => (it.sheet
  ? h('button', { type: 'button', class: 'sg-card', 'data-set-card': `${g.id}/${it.id}`, 'aria-haspopup': 'dialog', onclick: (e) => appearanceSheet(e.currentTarget) }, h('b', {}, it.label), h('span', {}, it.note))
  : h('a', { class: 'sg-card', href: setHref(g, it), 'data-set-card': `${g.id}/${it.id}` }, h('b', {}, it.label), h('span', {}, it.note)));
/** #settings: every group with its items (on a phone the sidebar is this list, and this is not shown). */
async function viewSettingsHome() {
  // Recently deleted is an item of Workspace (owner 2026-12-29): no link of its own at the foot any more
  shell([settingsTabs(''), h('div', { class: 'sg-over', 'data-set-over': '' }, SETTINGS.map((g) => h('section', { class: 'sg-og', 'data-set-ogroup': g.id },
    h('a', { class: 'sg-ogh', href: setHref(g) }, g.label), h('div', { class: 'sg-cards' }, setShown(g).map((it) => setCard(g, it))))))]);
  // the quiet memory animation behind it (Appearance → Animation; shell.js memBgShow)
  memBgShow().catch(() => null);
}
/** #settings/<group>: its intro and its items. */
function viewSettingsGroup(g) {
  shell([settingsTabs(g.id), h('div', { class: 'sg-cards wide', 'data-set-intro': g.id }, setShown(g).map((it) => setCard(g, it)))]);
}
/** Settings → AI → Models: one line where the Failures block was; the list is Jobs → Why tasks fail now. */
async function failuresLine() {
  let a;
  try { a = await api('GET', '/api/failures?days=30'); } catch (e) { if (e.message === 'sign in') throw e; return null; }
  return h('p', { class: 'muted', 'data-failures-line': String(a.failed) }, a.failed ? `${a.failed} failure${a.failed === 1 ? '' : 's'} in 30 days ` : 'No failures in 30 days ', h('a', { href: '#tasks/failures' }, '→ Why tasks fail'));
}
/**
 * Settings → AI → Models → Estimates (its own page until 2026-12-27): per playbook how long its tasks take and how right
 * the estimates were (SPEC §5.10.18). Runs are the Done ones (what an estimate is made from); the failed and stopped
 * runs are said beside them, and while no finished task had an estimate the three accuracy columns give way to one line
 * that says why (the live page showed "1 run, 0 estimated, – –" for a playbook that had run 13 times).
 */
async function estimatesBlock() {
  let a;
  try { a = await api('GET', '/api/estimates/accuracy'); } catch (e) { if (e.message === 'sign in') throw e; return blk('estimates', 'slate', 'Estimates', h('div', { class: 'empty', 'data-estimates': 'error' }, `The estimates could not be read now: ${e.message}`)); }
  const pct = (x) => (x === null || x === undefined ? '–' : `${x}%`);
  const ratio = (x) => (x === null || x === undefined ? '–' : `×${x}`);
  const acc = a.all.estimated > 0;
  const runs = (r) => h('td', { class: 'n', 'data-est-runs': String(r.runs), title: r.failed ? `${r.runs} done of ${r.ended} finished; ${r.failed} failed or stopped (they do not count)` : null },
    String(r.runs), r.failed ? h('span', { class: 'muted small', 'data-est-failed': String(r.failed) }, ' ', h('a', { href: '#tasks/failures', title: 'Why they failed: Tasks → Why tasks fail' }, `+${r.failed} failed`)) : null);
  const row = (r, all) => h('tr', { 'data-est-row': all ? 'all' : r.playbook },
    h('td', {}, all ? h('b', {}, 'All playbooks') : h('code', {}, r.playbook)), runs(r),
    acc ? h('td', { class: 'n wide' }, String(r.estimated)) : null,
    h('td', { class: 'n' }, r.p50 ? durBare(r.p50) : '–'),
    acc ? h('td', { class: `n${r.medianRatio && (r.medianRatio > 1.5 || r.medianRatio < 0.67) ? ' badc' : ''}`, 'data-est-ratio': String(r.medianRatio) }, ratio(r.medianRatio)) : null,
    acc ? h('td', { class: 'n' }, pct(r.withinP80)) : null);
  const head = h('thead', {}, h('tr', {}, h('th', {}, 'Playbook'), h('th', { class: 'n', title: 'done runs; failed and stopped ones beside them' }, 'Runs'),
    acc ? h('th', { class: 'n wide' }, 'Estimated') : null, h('th', { class: 'n', title: 'the median: half of the runs took less' }, 'Usually'),
    acc ? h('th', { class: 'n', title: 'actual / estimate, the median' }, 'Actual / est.') : null, acc ? h('th', { class: 'n', title: 'finished within the 80% estimate' }, 'On time') : null));
  const done = a.all.runs;
  return blk('estimates', 'slate', 'Estimates',
    h('p', { class: 'muted small' }, `How long tasks take: machine time of the last ${a.last} done runs of each playbook, without the time a task waits for people. An estimate is made when a task starts and compared when it ends; a playbook that keeps taking longer gets its next estimates corrected. No model is asked: $0.`),
    a.playbooks.length ? h('div', { class: 'card', style: 'padding:6px 8px;overflow-x:auto' }, h('table', { class: 'esttab', 'data-estimates': String(a.playbooks.length) }, head, h('tbody', {}, ...a.playbooks.map((r) => row(r)), row(a.all, true))))
      : h('div', { class: 'empty', 'data-estimates': '0' }, 'No task has finished yet. Estimates start after 3 finished tasks, or from a playbook\'s estimateMinutes.'),
    a.playbooks.length && !acc ? h('p', { class: 'muted small', 'data-est-none': String(done) }, `No finished task had an estimate yet, so there is nothing to compare. A task gets one when it starts: from 3 done runs of its playbook, else from 3 done tasks of this profile (${done} so far${done >= 3 ? ', so the next tasks get one' : ''}), or at once from spec.estimateMinutes on its playbook. Failed and stopped runs do not count.`) : null,
    h('p', { class: 'muted small', 'data-est-explain': '' }, acc ? 'Usually: the median run, half took less. Actual / est.: the median of actual time over the estimate (×1 is right). On time: finished within the 80% estimate (p80). Set spec.estimateMinutes on a playbook to give its first tasks an estimate.'
      : 'Usually: the median run, half took less.'));
}
/** #settings[/<group>[/<item>[/<more>]]], and every older address of a Settings page. */
async function viewSettingsAt(arg, q) {
  const parts = arg ? arg.split('/') : [];
  if (!parts.length) return viewSettingsHome();
  // Budgets (owner 2026-12-31): its own address, #settings/budgets[/<row>]; the learning budget's old address leads there
  if (parts[0] === 'budgets') return viewBudgets(parts.slice(1).join('/') || undefined, q);
  // by its place in the menu too (Finance → Budgets), the same page
  if (parts[0] === 'finance' && parts[1] === 'budgets') return viewBudgets(parts.slice(2).join('/') || undefined, q);
  if (parts[0] === 'ai' && parts[1] === 'knowledge' && parts[2] === 'learning') { location.replace(`${BUDGETS_HASH}/learning`); return; }
  // Appearance is in the person's menu: its address opens the sheet over the Settings start (any person may see it;
  // Workspace has one item, Profiles, since the menu audit); the old one leads there
  if (parts[0] === 'workspace' && parts[1] === 'appearance') { await viewSettingsHome(); if (location.hash === AP_HASH) appearanceSheet(null, AP_HASH); return; }
  // the Services tab became the Connections part of Sources; old links land there
  if (parts[0] === 'services') { location.replace('#connections'); return; }
  // Settings → Connections is Connections → All sign-ins (owner 2026-12-22: the same thing seen twice)
  if ((parts[0] === 'infrastructure' && parts[1] === 'connections') || parts[0] === 'connections') { location.replace('#connections/audit/stored'); return; }
  // Credentials, Tools and Connections are one top-level section, Connections (owner 2026-12-28: «всё сильно перепутано»):
  // every old address lands on its place there; the raw editors (#config/Credential/x) stay as they are
  if (parts[0] === 'cloud' || (parts[0] === 'access' && ['credentials', 'sign-ins', 'cloud', 'connections'].includes(parts[1])) || (parts[0] === 'ai' && ['tools', 'connections'].includes(parts[1])) || (parts[0] === 'infrastructure' && parts[1] === 'tools')) {
    location.replace(cnMoved(parts, q)); return;
  }
  // Playbooks became the problems each agent solves (owner 2026-12-22): the old item lands on the Agents shelf
  if (parts[0] === 'ai' && parts[1] === 'playbooks') { location.replace(parts[2] ? `#config/Playbook/${encodeURIComponent(parts[2])}` : '#settings/ai/agents'); return; }
  // "This profile" is the first, open card of Profiles (owner 2026-12-22: one item, not two)
  // Credentials and Cloud accounts are one item, Credentials (dop → others; "Sign-ins" until 2026-12-26); MCP and webhook
  // tokens are one, Tokens for dop (others → dop); auto-filing is Findings → tickets, in AI (owner 2026-12-27; it was beside Pollers);
  // the Cloud accounts item is the Clouds chip of Servers & clusters (owner 2026-12-26: one page for places). What
  // follows the old item (#settings/access/sign-ins/cloud) and the query are kept.
  // Permissions is the Permissions tab of Rules & approvals (owner 2026-12-27)
  // Tools went to AI, next to Agents and Models (owner 2026-12-28)
  const MOVED = { 'access/permissions': 'access/rules/permissions', 'access/mcp': 'access/tokens/mcp', 'access/webhooks': 'access/tokens/webhooks', 'ai/autofile': 'ai/findings-tickets', 'infrastructure/findings-tickets': 'ai/findings-tickets', 'ai/estimates': 'ai/models/estimates' };
  if (parts[0] === 'permissions') { location.replace(`${rulesHref('permissions')}${q || ''}`); return; }
  if (MOVED[`${parts[0]}/${parts[1]}`]) { location.replace(`#settings/${MOVED[`${parts[0]}/${parts[1]}`]}${parts.length > 2 ? `/${parts.slice(2).map(encodeURIComponent).join('/')}` : ''}${q || ''}`); return; }
  if ((parts[0] === 'infrastructure' && parts[1] === 'clouds') || parts[0] === 'clouds') { const p = new URLSearchParams((q || '').replace(/^\?/, '')); p.set('kind', 'cloud'); infraKind = 'cloud'; location.replace(`${SRV_HOME}?${p.toString()}`); return; }
  // the credential checks are on Connections → All sign-ins → Checks (owner 2026-12-26: Health & build is about dop itself)
  if (parts[0] === 'infrastructure' && parts[1] === 'health' && /^(credentials|checks|probes)$/.test(parts[2] || '')) { location.replace(SYS_CHECKS); return; }
  if (parts[0] === 'workspace' && parts[1] === 'profile') { location.replace('#settings/workspace/profiles'); return; }
  // Security → Changes is gone (owner 2026-12-22): what waits is in the Inbox, drift on Health & build, deleted ones in
  // Recently deleted; its old addresses open the drift drawer when something drifted, else Recently deleted
  if ((parts[0] === 'security' && parts[1] === 'changes') || parts[0] === 'changes') {
    const dr = await api('GET', '/api/config/drift').catch((e) => { if (e.message === 'sign in') throw e; return null; });
    location.replace(driftList(dr).length ? '#settings/infrastructure/health/drift' : DELETED_HOME);
    return;
  }
  if (parts[0] === 'deleted') { location.replace(DELETED_HOME); return; }
  // Pollers is a tab of Connections → What dop reads (owner 2026-12-29); its old addresses land there, a poller's too
  if ((parts[0] === 'infrastructure' && parts[1] === 'pollers') || parts[0] === 'pollers') { location.replace(pollerHref(parts.slice(parts[0] === 'pollers' ? 1 : 2).join('/') || undefined)); return; }
  // Devices & sessions is a section of People (owner 2026-12-29): its old addresses land there, the query kept
  if ((parts[0] === 'access' && parts[1] === 'devices') || parts[0] === 'devices') { const p = new URLSearchParams((q || '').replace(/^\?/, '')); if (!p.has('devices')) p.set('devices', ''); location.replace(`#settings/access/people?${p.toString().replace(/(^|&)devices=(?=&|$)/, '$1devices')}`); return; }
  // Repositories is Connections → Repositories (owner 2026-12-29); its old address lands there with its query
  if (parts[0] === 'infrastructure' && parts[1] === 'repositories') { location.replace(cnOld('repositories', undefined, q)); return; }
  // the Security group held Rules & approvals alone after Changes went: Rules is in Access now (owner 2026-12-22)
  if (parts[0] === 'security') { location.replace(`#settings/access/rules${parts[1] === 'rules' && parts.length > 2 ? `/${parts.slice(2).map(encodeURIComponent).join('/')}` : ''}${q || ''}`); return; }
  if (SET_OLD[parts[0]]) { location.replace(`#settings/${SET_OLD[parts[0]]}${parts.length > 1 ? `/${parts.slice(1).map(encodeURIComponent).join('/')}` : ''}${q || ''}`); return; }
  const g = SETTINGS.find((x) => x.id === parts[0]);
  if (!g) { location.replace('#settings'); return; }
  // a group of one item is that item
  if (parts.length === 1) { const its = setShown(g); if (its.length === 1) location.replace(setHref(g, its[0])); else viewSettingsGroup(g); return; }
  const it = g.items.find((x) => x.id === parts[1]);
  if (!it) { location.replace(setHref(g)); return; }
  if (it.href) { location.replace(it.href); return; }
  const rest = parts.slice(2).join('/') || undefined;
  const at = `${g.id}/${it.id}`;
  const page = {
    'access/people': () => viewPeople(q), 'access/rules': () => viewRules(rest), 'access/tokens': () => viewTokens(rest),
    'infrastructure/health': () => viewHealth(rest), 'infrastructure/hyperhands': viewHyperhands,
    'infrastructure/operators': () => infraOperatorsTab(rest || ''), 'infrastructure/servers': () => infraServersTab(q),
    'infrastructure/workers': () => (rest ? infraWorkerScreen(rest) : infraWorkersTab()),
    'finance/spend': viewUsage, 'ai/models': () => viewModels(rest), 'workspace/profiles': () => viewProfiles(rest), 'workspace/deleted': viewDeleted,
    'ai/agents': () => (window.dopAgents ? (rest ? window.dopAgents.page(rest, q) : window.dopAgents.shelf()) : shell([settingsTabs(at), h('div', { class: 'empty' }, 'Not in this install.')])),
    'ai/knowledge': () => (window.dopAuto ? window.dopAuto.settingsView(rest) : shell([settingsTabs(at), h('div', { class: 'empty' }, 'Not in this install.')])),
  }[at];
  return page ? page() : viewSetupItem(at);
}

/** Settings → AI → Models: the models the agents run on and own models (the agents themselves are on Agents). */
/** Settings → AI → Models: the models, own models, and how long tasks take (Estimates); #settings/ai/models/estimates opens at Estimates. */
async function viewModels(rest) {
  // the old address of the Failures block lands on Jobs → Why tasks fail (owner 2026-12-28)
  if (rest === 'failures') { location.replace('#tasks/failures'); return; }
  const [comp, signs, est, fails, cl] = await Promise.all([systemComponents(), modelSignInsBlock(), estimatesBlock(), failuresLine(), claudeState().catch((e) => { if (e.message === 'sign in') throw e; return null; })]);
  // this profile's own Claude (owner 2026-12-31): the Connect step when it has none, else where its sign-in comes from
  const claude = cl ? (claudeBanner(cl, 'models') || h('p', { class: 'muted small', 'data-claude-ok': cl.via },
    cl.via === 'connection' ? ['Claude signs in with this profile\'s own connection ', h('a', { href: `#connection/${encodeURIComponent(cl.connection)}` }, h('b', {}, cl.connection)), ` (${cl.route}).`]
      : `Claude signs in with the credentials of this install (${cl.route}); connect Claude in this profile to use its own.`)) : null;
  shell([settingsTabs('ai/models', null, { meta: h('a', { href: '#settings/ai/agents', 'data-models-agents': '' }, 'Agents →') }),
    claude, comp, signs, est, fails]);
  if (rest === 'estimates') document.querySelector('[data-blk=estimates]')?.scrollIntoView({ block: 'start' });
}

// ---------------------------------------------------------------- Sources → Operators as tiles (owner 2026-12-22)
/**
 * "Operators across the whole width look bad: make it nice and interactive, events, how much it uses", and "the
 * Operators and alerts block below is the same: merge them". One section: a grid of compact tiles, one an operator
 * (dop itself first): its kind, version (and an update core knows of), health, feed state, alerts, clusters, objects,
 * the last read or event and its events per hour of the last 24 h; CPU and memory of its controller where core has
 * them, else "—" that says where they would come from. A click (or Enter on its name) opens a drawer: Alerts (what an
 * Alertmanager has firing, an Alert Operator's rules and where they go), recent events (Warnings on a chip), its
 * objects with their status, its controller's pods, the feed (switch, approval, how it is read) and links to its page,
 * settings and docs. Past OPS_MANY tiles a search box and folding groups by kind or by cluster. Data: GET
 * /api/operators/summary (operator-summary.ts); an older core without it still gets the tiles, with "—" for the rest.
 */
const OPS_MANY = 12;
const OP_HEALTH = { ok: ['ok', 'Healthy'], warn: ['you', 'Attention'], bad: ['bad', 'Failing'], off: ['wt', 'Off'], unknown: ['wt', 'Not read yet'] };
const OP_WORST = ['bad', 'warn', 'unknown', 'ok', 'off'];
let opsQuery = '';
const opsFolded = new Set();
let opsEvents = 'all';
let opsItemsNow = [];
let lastOps = null;
/** The Alerts part of a drawer, read when it opens: source → { at, d } (the operator's own dashboard answer). */
const opsAlerts = new Map();
/** A time in the viewer's zone, 24 h: 14:05 today, "Dec 21 14:05" before. */
const opWhen = (ms) => { const d = new Date(ms); return d.toDateString() === new Date().toDateString() ? hm(ms) : `${d.toLocaleDateString('en', { month: 'short', day: 'numeric' })} ${hm(ms)}`; };
const opAgo = (ms) => { const a = shortAgo(ms); return a === 'now' ? 'now' : `${a} ago`; };
/** CPU or memory of the controller: a value against its request and limit as a small bar, or "—" with where it would come from. */
function opRes(label, v, why) {
  if (!v) return h('span', { class: 'opr', title: why || 'Not known to dop', 'data-op-res': label.toLowerCase(), 'data-none': '' }, h('span', { class: 'opr-l' }, label), h('span', { class: 'opr-b', 'aria-hidden': 'true' }), h('span', { class: 'opr-v' }, '—'), h('span', { class: 'sr' }, ' not known'));
  const top = v.limit || v.request || v.used || 1;
  return h('span', { class: 'opr', 'data-op-res': label.toLowerCase(), title: `${v.text}${v.request ? ` · request ${v.requestText}` : ''}${v.limit ? ` · limit ${v.limitText}` : ''}` }, h('span', { class: 'opr-l' }, label),
    h('span', { class: 'opr-b', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, (v.used / top) * 100).toFixed(0)}%` })), h('span', { class: 'opr-v' }, v.text));
}
/** The events of the last 24 h as a sparkline; hover or the arrow keys give the hour and its count. */
function opSpark(it, big) {
  if (!it.perHour) return it.type === 'devops' || it.type === 'kurwadb' ? null : h('span', { class: 'opsp-none', title: 'Events come from the DOP Cluster Agent of the clusters it runs on and from its findings in dop' }, 'events —');
  const tot = it.perHour.reduce((a, b) => a + b, 0);
  const at = (i) => `${hm(Date.now() - (23 - i) * 3600e3).slice(0, 2)}:00`;
  return h('span', { class: `opsp${big ? ' big' : ''}`, 'data-op-spark': it.key }, spk(it.perHour, { key: `op-${it.key}${big ? '-d' : ''}`, label: `${it.name}: ${many(tot, 'event')} in 24 hours, per hour`, color: it.s && it.s.warnings24h ? 'var(--you)' : 'var(--run)',
    tip: (i) => [h('b', {}, at(i)), ` ${many(it.perHour[i], 'event')}`] }));
}
/**
 * Its dashboard (owner 2026-12-23, as the Fleet cards had it): dop's own page of the operator (#op/<type>/<name>); dop's own
 * tile opens Fleet → Overview. Reached by the icon itself and by the glass "Dashboard" button at the bottom left
 * (owner 2026-12-25); the glass gear at the bottom right opens its settings. The rest of the tile opens its details.
 */
const opDashHref = (it) => (it.type === 'devops' ? '#settings/infrastructure/health' : it.type === 'kurwadb' ? kwHref(it.profile) : hasDash(it.type) ? dashHref(it.type, it.name) : opHref(it.name));
/**
 * Its settings (owner 2026-12-25): an operator that is on and has a page of its own, that page's Settings tab
 * (#op/<type>/<name>/settings, the drawer's "Its settings"); one that is off, or without such a page, its details on Fleet
 * with its feed switch (#settings/infrastructure/operators/<name>: where it is turned on); dop core, Settings.
 */
const opSetHref = (it) => (it.type === 'devops' ? '#settings' : it.type === 'kurwadb' ? KW_SETTINGS : hasDash(it.type) && it.health !== 'off' ? dashHref(it.type, it.name, 'settings') : opHref(it.name));
const opDashBtn = (it) => h('a', { class: 'opt-ic', href: opDashHref(it), 'data-op-dashbtn': it.key, 'data-health': it.health, 'aria-label': `Open ${it.name} dashboard`, title: `${it.name}: open its dashboard` }, badge(it.type, 'xl'));
const opFoot = (it) => h('div', { class: 'opt-ft' },
  h('a', { class: 'opt-gb dash', href: opDashHref(it), 'data-op-dashctl': it.key, 'aria-label': `Open ${it.name} dashboard` }, ico24(GLYPH.chart, 15, 2.2), h('span', { class: 'opt-bl' }, 'Dashboard')),
  h('a', { class: 'opt-gb set', href: opSetHref(it), 'data-op-setbtn': it.key, 'aria-label': `Settings of ${it.name}` }, ico24(GLYPH.gear, 16, 1.9), h('span', { class: 'opt-tip', 'aria-hidden': 'true' }, 'Settings')));
function opTile(it) {
  const [cls, w0] = OP_HEALTH[it.health] || OP_HEALTH.unknown;
  const word = it.word || w0;
  // a tile with a page of its own and no details (KurwaDB): its name opens the page
  const open = it.page ? h('button', { type: 'button', class: 'opt-n', 'data-op-open': it.key, 'aria-label': `${it.name}, ${it.title}: ${word}. Open its page`, onclick: () => { location.hash = it.page; } }, it.name)
    : h('button', { type: 'button', class: 'opt-n', 'data-op-open': it.key, 'aria-haspopup': 'dialog', 'aria-expanded': String(opsOpen === it.key), 'aria-label': `${it.name}, ${it.title}: ${word}. Details` }, it.name);
  const s = it.s;
  const facts = [
    // its feed only when it does not flow: "feed off" (paused or never on), "feed silent", "feed failing"
    it.feed && it.feed.st !== 'flowing' ? h('span', { class: `opt-fd ${FEED_STATE[it.feed.st][0]}`, 'data-op-feedchip': it.feed.st, title: 'Its feed: whether dop reads it now. Its switch is in its details.' }, it.feed.st === 'paused' || it.feed.st === 'never' ? 'feed off' : `feed ${it.feed.st}`) : null,
    it.feed && it.feed.pending ? h('span', { class: 'pill you', 'data-op-pending': '' }, 'waits for approval') : null,
    it.alerts && it.alerts.firing ? h('span', { class: 'pill bad', 'data-op-firing': String(it.alerts.firing) }, `${it.alerts.firing} firing`) : null,
    it.alerts && !it.alerts.firing && it.alerts.open ? h('span', { 'data-op-findings': String(it.alerts.open) }, h('b', {}, String(it.alerts.open)), it.alerts.open === 1 ? ' finding' : ' findings') : null,
    it.crs !== null ? h('span', { 'data-op-crs': String(it.crs) }, h('b', {}, String(it.crs)), it.crs === 1 ? ' object' : ' objects') : null,
    it.lastAt ? h('span', { 'data-op-last': '', title: `Last read or event: ${opWhen(it.lastAt)}` }, `last ${opAgo(it.lastAt)}`) : null,
    s ? h('span', { 'data-op-ev': String(s.events24h) }, h('b', {}, String(s.events24h)), ' events 24 h') : null, ...(it.facts || [])].filter(Boolean);
  const el = h('div', { class: `optile${it.health === 'off' ? ' off' : ''}${opsOpen === it.key ? ' cur' : ''}`, 'data-op-tile': it.key, 'data-op-cluster': it.cluster || null, 'data-op-type': it.type, 'data-k': opOf(it.type)[2], 'data-health': it.health, 'data-op-feed': it.feed ? it.feed.st : null, style: `--c:var(--o-${opOf(it.type)[2]})`,
  },
    h('div', { class: 'opt-h' }, opDashBtn(it), h('span', { class: 'opt-t' }, open,
      h('span', { class: 'opt-st' }, h('span', { class: `opt-s ${cls}`, 'data-op-health': it.health, title: it.why }, h('i', { 'aria-hidden': 'true' }), word), h('small', {}, it.title)))),
    h('div', { class: 'opt-m' },
      it.version ? h('span', { class: 'opt-v', 'data-op-version': it.version }, it.version) : it.type === 'devops' ? null : h('span', { class: 'opt-v none', title: 'The version comes from the image of its controller, seen through the DOP Cluster Agent' }, 'version —'),
      it.update ? h('span', { class: 'pill you', 'data-op-update': it.latest, title: `Release ${it.latest} is out; this one runs ${it.version}` }, `update ${it.latest}`) : null,
      it.cluster ? h('span', { class: 'opt-c', 'data-op-clusters': it.cluster, 'data-op-via': it.via.join(','), title: `${it.from.join(', ')} reads ${it.cluster}: ${it.via.join(' and ')}` }, `on ${it.cluster} · ${it.via.join(' + ')}`)
        : it.clusters.length ? h('span', { class: 'opt-c', 'data-op-clusters': it.clusters.join(',') }, `on ${it.clusters.slice(0, 2).join(', ')}${it.clusters.length > 2 ? ` +${it.clusters.length - 2}` : ''}`) : null,
      it.from && it.from.length > 1 ? h('span', { class: 'opt-c', 'data-op-from': it.from.join(','), title: `Merged: ${it.from.join(' and ')} both read this ${opOf(it.type)[1]} Operator in ${it.cluster}` }, `also ${it.from.slice(1).join(', ')}`) : null),
    h('p', { class: 'opt-why' }, it.why),
    facts.length ? h('div', { class: 'opt-f' }, facts) : null,
    // the bottom of every tile lines up (owner 2026-12-25: tiles of one height): its sparkline, CPU and memory, the buttons
    h('div', { class: 'opt-bot' }, opSpark(it),
      // CPU and memory on the tile only once core has them (owner 2026-12-22: a row of "—" is noise); the drawer says why not
      s && (s.resources.cpu || s.resources.memory) ? h('div', { class: 'opt-r' }, opRes('CPU', s.resources.cpu, s.resources.why), opRes('Mem', s.resources.memory, s.resources.why)) : null,
      opFoot(it)));
  el.addEventListener('click', (e) => { const b = e.target.closest('a,button,svg.spk'); if (b && b !== open) return; if (String(getSelection()).length) return; if (it.page) { location.hash = it.page; return; } opsShow(it.key, open); });
  return el;
}
function opsShow(key, from) {
  if (opsOpen !== key) opsEvents = 'all';
  opsOpen = key;
  opsBack = from ? from.getAttribute('data-op-open') : key;
  for (const t of document.querySelectorAll('[data-op-tile]')) { t.classList.toggle('cur', t.dataset.opTile === key); const b = t.querySelector('[data-op-open]'); if (b) b.setAttribute('aria-expanded', String(t.dataset.opTile === key)); }
  opsDrawer(true);
}
/** The Alerts part: an Alertmanager's firing alerts and where it reads them from; an Alert Operator's rules and where they go. */
function opsAlertsPart(it) {
  if (it.type !== 'alertmanager' && it.type !== 'alert') return it.alerts && it.alerts.open ? h('p', { class: 'muted', 'data-op-alerts': 'findings' }, `${many(it.alerts.open, 'open finding')} from it in dop; each is in the Inbox. It sends no alerts of its own.`) : null;
  const got = opsAlerts.get(it.name);
  if (!got || Date.now() - got.at > 60_000) {
    if (!got || !got.loading) {
      opsAlerts.set(it.name, { ...(got || {}), at: got ? got.at : 0, loading: true });
      api('GET', `/api/operators/${encodeURIComponent(it.name)}/dashboard`).then((r) => { opsAlerts.set(it.name, { at: Date.now(), d: r }); if (opsOpen === it.name) opsDrawer(false); })
        .catch(() => { opsAlerts.set(it.name, { at: Date.now(), d: null }); if (opsOpen === it.name) opsDrawer(false); });
    }
    if (!got || !('d' in got)) return h('p', { class: 'muted', 'data-op-alerts': 'loading' }, 'Reading what it keeps…');
  }
  const r = got.d;
  if (!r || !r.dashboard) return h('p', { class: 'muted', 'data-op-alerts': 'none' }, 'Nothing read of it yet.');
  const d = r.dashboard;
  if (d.type === 'alertmanager') {
    return h('div', { 'data-op-alerts': 'alertmanager' },
      h('p', { class: 'muted' }, `${d.mode === 'push' ? 'It pushes its webhook to dop' : 'dop reads its API every minute'}; each firing alert becomes a finding in the Inbox${it.feed && it.feed.how ? ` · ${it.feed.how}` : ''}.`),
      d.firing.length ? h('ul', { class: 'opd-crs' }, d.firing.slice(0, 12).map((a) => h('li', { class: `opd-cr ${a.level === 'critical' || a.level === 'high' ? 'bad' : 'unknown'}`, 'data-op-alert': a.alert },
        h('i', { class: 'opd-crd', 'aria-hidden': 'true' }), h('span', {}, h('b', {}, a.alert), h('small', { class: 'muted' }, ` · ${a.severity || a.level}${a.host ? ` · ${a.host}` : ''}${a.since ? ` · since ${opWhen(Date.parse(a.since))}` : ''}`), a.summary ? h('span', { class: 'opd-crt' }, a.summary) : null))))
        : h('p', { class: 'muted' }, 'Nothing firing now.'),
      d.more ? h('p', { class: 'muted' }, `and ${d.more} more on its page`) : null,
      h('p', { class: 'muted' }, `${d.tiles.resolved24h} resolved in 24 h`, d.url ? [' · ', h('a', { href: d.url, target: '_blank', rel: 'noopener noreferrer' }, 'its own UI ↗')] : null));
  }
  if (d.type === 'alert') {
    return h('div', { 'data-op-alerts': 'rules' },
      h('p', {}, h('b', {}, String(d.tiles.rules)), ' rules · ', h('b', {}, String(d.tiles.loaded)), ' loaded', d.tiles.notLoaded ? [' · ', h('b', {}, String(d.tiles.notLoaded)), ' not loaded'] : null, ' · ', h('b', {}, String(d.tiles.findings)), ' findings'),
      d.scopes.length ? h('ul', { class: 'opd-crs' }, d.scopes.map((sc) => h('li', { class: `opd-cr ${sc.ready ? (sc.ready.ok ? 'ok' : 'bad') : 'unknown'}`, 'data-op-scope': sc.name }, h('i', { class: 'opd-crd', 'aria-hidden': 'true' }),
        h('span', {}, h('b', { class: 'key' }, sc.name), h('span', { class: 'opd-crt' }, `rules from ${sc.prometheus || '—'} → alerts go to ${sc.alertmanager || 'no Alertmanager named'} · window ${sc.effectiveWindow || sc.window}`))))) : null,
      d.noisy.length ? h('p', { class: 'muted' }, 'Noisiest: ', d.noisy.slice(0, 3).map((n) => `${n.alert} (${n.activations})`).join(', ')) : null);
  }
  return null;
}
/** The drawer of the open operator: drawn anew with the page (a live redraw keeps it open, without the slide). */
function opsDrawer(focus, byItself) {
  if (!opsDrawEl || !opsDrawEl.isConnected) {
    opsDrawEl = h('aside', { class: 'opdrawer', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'opd-title', 'data-op-drawer': '' });
    opsDrawEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.target.closest('input,textarea')) { e.preventDefault(); e.stopPropagation(); opsClose(); } });
    document.body.append(opsDrawEl);
  }
  const it = opsItemsNow.find((x) => x.key === opsOpen);
  if (!it) { if (opsOpen) opsClose(); return; }
  const had = opsDrawEl.contains(document.activeElement) ? (document.activeElement.getAttribute('data-op-evf') ? `[data-op-evf=${document.activeElement.getAttribute('data-op-evf')}]` : '[data-op-close]') : null;
  const s = it.s;
  const o = it.o || null;
  const fl = lastOps ? lastOps.fl : null;
  const [cls, word] = OP_HEALTH[it.health] || OP_HEALTH.unknown;
  const x = h('button', { type: 'button', class: 'btn opd-x', 'data-op-close': '', 'aria-label': 'Close the details', onclick: opsClose }, '×');
  const sec = (key, title, ...body) => h('section', { class: 'opd-s', 'data-opd': key }, h('h3', {}, title), ...body);
  const evs = s ? s.events : [];
  const shown = opsEvents === 'warn' ? evs.filter((e) => e.warning) : evs;
  const chip = (k, label, n) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(opsEvents === k), 'data-op-evf': k, onclick: () => { opsEvents = k; opsDrawer(false); const c = opsDrawEl.querySelector(`[data-op-evf=${k}]`); if (c) c.focus(); } }, label, h('b', {}, String(n)));
  const evRow = (e) => h('li', { class: `opd-ev${e.warning ? ' warn' : ''}`, 'data-op-event': e.from, 'data-warning': String(e.warning) },
    h('time', { datetime: new Date(e.at).toISOString() }, opWhen(e.at)),
    h('span', { class: 'opd-evb' }, h('span', { class: 'opd-evh' }, h('i', { class: 'opd-evd', 'aria-hidden': 'true' }), h('b', {}, e.reason), e.warning ? h('span', { class: 'sr' }, ' (warning)') : null, ' ', h('span', { class: 'key' }, e.object), e.count > 1 ? h('span', { class: 'muted' }, ` ×${e.count}`) : null),
      h('span', { class: 'opd-evm' }, e.message), h('small', { class: 'muted' }, e.from === 'dop' ? `dop finding${e.finding ? ` #${e.finding}` : ''}` : `Kubernetes event${e.cluster ? ` · ${e.cluster}` : ''}`)));
  const crRow = (c) => h('li', { class: `opd-cr ${c.state}`, 'data-op-cr': `${c.cluster}/${c.kind}/${c.name}`, 'data-state': c.state },
    h('i', { class: 'opd-crd', 'aria-hidden': 'true' }), h('span', {}, h('b', { class: 'key' }, `${c.kind}/${c.namespace ? `${c.namespace}/` : ''}${c.name}`), h('small', { class: 'muted' }, ` · ${c.cluster}`), h('span', { class: 'opd-crt' }, `${{ ok: 'Ready', bad: 'Not ready', unknown: 'Unknown' }[c.state]}: ${c.text}`)));
  const ctl = s && s.controller;
  const alerts = opsAlertsPart(it);
  const feedEl = it.feed ? it.feed.el() : null;
  if (feedEl) { feedEl.hidden = false; const b = feedEl.querySelector('[data-feed-body]'); if (b) b.hidden = false; const hd = feedEl.querySelector('[data-feed-head]'); if (hd) { hd.setAttribute('aria-expanded', 'true'); hd.disabled = true; } feedEl.classList.add('open', 'indrawer'); }
  // nothing is redrawn under the person's hands: while a field of the drawer has the focus (a switch's "why" being
  // typed), a redraw by itself leaves the drawer as it is; the next one after the field is left draws it
  const inField = (e) => !!e && opsDrawEl.contains(e) && e.matches('input[aria-label]:not([type=checkbox]):not([type=radio]),textarea[aria-label]');
  if (byItself && !focus && opsDrawEl.classList.contains('open') && inField(document.activeElement)) return;
  // any other redraw keeps what is typed in the drawer and the field with the focus (empty or not) and its cursor
  const typed = [...opsDrawEl.querySelectorAll('input[aria-label],textarea[aria-label]')].filter((x) => x.value || x === document.activeElement).map((x) => [x.getAttribute('aria-label'), x.value, document.activeElement === x ? [x.selectionStart, x.selectionEnd] : null]);
  // the DOM's replaceChildren writes a null as the text "null": only what is there goes in
  opsDrawEl.replaceChildren(...[
    h('div', { class: 'opd-h' }, badge(it.type, true), h('div', { class: 'opd-ht' }, h('h2', { id: 'opd-title' }, it.name), h('small', {}, it.title)), x),
    h('p', { class: 'opd-st' }, h('span', { class: `pill ${cls}`, 'data-op-health': it.health }, word), ' ', it.why),
    h('dl', { class: 'opd-kv' },
      it.type === 'devops' ? null : [h('dt', {}, 'Version'), h('dd', {}, it.version || h('span', { title: 'From the image of its controller, seen through the DOP Cluster Agent' }, '—'), it.update ? h('span', { class: 'pill you', style: 'margin-left:6px' }, `update ${it.latest} available`) : it.latest && it.version ? h('span', { class: 'muted' }, ' · the latest') : null)],
      h('dt', {}, 'Clusters'), h('dd', {}, s && s.clusters.length ? s.clusters.map((c, i) => [i ? ', ' : '', h('span', { 'data-op-cluster': c.name }, c.name, h('small', { class: 'muted' }, ` (${many(c.crs, 'object')}${c.controller ? `, controller ${c.controller === 'ready' ? 'ready' : 'not ready'}` : ''}${c.ok === false ? ', cannot read' : ''})`))]) : it.clusters.join(', ') || '—'),
      h('dt', {}, 'Last'), h('dd', {}, it.lastAt ? `${opWhen(it.lastAt)} (${opAgo(it.lastAt)})` : '—'),
      // what the old Fleet cards said (owner 2026-12-22: one home): what it reads, who waits for it, its findings, its pushes
      o ? [h('dt', {}, 'Reads'), h('dd', { 'data-op-reads': '' }, readsOf(o)),
        h('dt', {}, 'Waiting for it'), h('dd', { 'data-op-waiting': String(o.waiting.length) }, o.waiting.length ? o.waiting.join(', ') : 'nothing'),
        h('dt', {}, 'Findings'), h('dd', {}, !o.enabled ? 'off' : !o.read ? 'not read yet' : o.read.findings ? h('a', { href: patternsHref({ group: CLOUD_GRP[o.type] ? o.type : 'source' }), 'data-op-findings-link': CLOUD_GRP[o.type] ? o.type : 'source' }, `Findings (${o.read.findings}) →`) : o.read.ok ? 'none' : 'unknown'),
        o.read && (o.read.pushedAt || o.read.stale) ? [h('dt', {}, 'Last push'), h('dd', { 'data-op-push': '' }, o.read.pushedAt ? `${ago(o.read.pushedAt)}, ${many(o.read.firing || 0, 'alert')} firing` : 'never',
          o.read.stale ? h('span', { class: 'why', 'data-stale': '' }, ` · ${o.read.stale}; its alerts stay as they were until a push says otherwise`) : null)]
          : o.read ? [h('dt', {}, o.read.ok ? 'Last read' : 'Problem'), h('dd', { 'data-op-lastread': '', class: o.read.ok ? null : 'why' }, o.read.ok ? `${ago(o.read.at)}, ${o.read.machines ? `${many(o.read.machines.length, 'machine')}${o.read.objects ? `, ${many(o.read.objects, 'object')}` : ''}` : o.type === 'alertmanager' ? `${many(o.read.objects, 'alert')} active` : many(o.read.objects, 'object')}` : o.read.note),
            o.read.ok && o.read.note ? [h('dt', {}, 'Setup'), h('dd', {}, o.read.note)] : null] : null] : null,
      it.type === 'devops' || it.type === 'alertmanager' ? null : [h('dt', {}, 'Uses'), h('dd', { class: 'opd-res' }, opRes('CPU', s && s.resources.cpu, s && s.resources.why), opRes('Mem', s && s.resources.memory, s && s.resources.why), h('small', { class: 'muted', 'data-op-res-why': '' }, (s && s.resources.why) || 'Not known to dop.'))]),
    it.perHour ? h('div', { class: 'opd-sp' }, opSpark(it, true), h('small', { class: 'muted' }, `Events per hour, last 24 hours: ${s ? s.events24h : 0}${s && s.warnings24h ? `, ${s.warnings24h} warnings` : ''}`)) : null,
    alerts ? sec('alerts', it.type === 'alert' ? 'Alert rules' : 'Alerts', alerts) : null,
    s ? sec('events', 'Recent events', h('div', { class: 'opd-chips', role: 'group', 'aria-label': 'Which events' }, chip('all', 'All', evs.length), chip('warn', 'Warnings', evs.filter((e) => e.warning).length)),
      shown.length ? h('ol', { class: 'opd-evs', 'data-op-events': String(shown.length) }, shown.slice(0, 40).map(evRow)) : h('p', { class: 'muted', 'data-op-events': '0' }, opsEvents === 'warn' ? 'No warning in what dop keeps.' : 'No event in what dop keeps: Kubernetes events come through the DOP Cluster Agent of its clusters.')) : null,
    s && s.type !== 'alertmanager' ? sec('crs', `Objects (${s.crs.total})`, s.crs.list.length ? h('ul', { class: 'opd-crs' }, s.crs.list.slice(0, 30).map(crRow)) : h('p', { class: 'muted' }, 'None read yet.'),
      s.crs.total > 30 ? h('p', { class: 'muted' }, `and ${s.crs.total - 30} more on its page`) : null) : null,
    s && s.type !== 'alertmanager' ? sec('pods', 'Controller', ctl.workloads.length ? h('ul', { class: 'opd-crs' }, ctl.workloads.map((w) => h('li', { class: `opd-cr ${w.ready >= w.desired ? 'ok' : 'bad'}`, 'data-op-workload': `${w.cluster}/${w.name}` }, h('i', { class: 'opd-crd', 'aria-hidden': 'true' }),
      h('span', {}, h('b', { class: 'key' }, `${w.kind}/${w.namespace}/${w.name}`), h('small', { class: 'muted' }, ` · ${w.cluster}`), h('span', { class: 'opd-crt' }, `${w.ready}/${w.desired} ready · ${w.images.map((i) => i.split('/').pop()).join(', ')} · CPU — · memory —`)))))
      : h('p', { class: 'muted' }, 'Its controller is seen through the DOP Cluster Agent of the cluster it runs on; no joined agent shows it yet.'),
      ctl.pods.length ? h('ul', { class: 'opd-crs' }, ctl.pods.map((p) => h('li', { class: 'opd-cr bad', 'data-op-pod': p.name }, h('i', { class: 'opd-crd', 'aria-hidden': 'true' }), h('span', {}, h('b', { class: 'key' }, `${p.namespace}/${p.name}`), h('span', { class: 'opd-crt' }, `${p.phase}${p.reason ? ` · ${p.reason}` : ''} · ${p.restarts} restart${p.restarts === 1 ? '' : 's'}`)))))
        : ctl.workloads.length ? h('p', { class: 'muted' }, 'Every pod ready; restarts are counted for pods that are not.') : null) : null,
    feedEl ? sec('feed', 'Feed', feedEl) : null,
    it.type === 'devops' && fl ? sec('now', 'Now', h('dl', { class: 'opd-kv' },
      h('dt', {}, 'Now'), h('dd', {}, nowText(fl)),
      h('dt', {}, 'Reads'), h('dd', {}, fl.operators.filter((x) => x.kind === 'Intake' && x.enabled).map((x) => `${x.name} (${x.type})`).join(', ') || 'no tracker yet'),
      h('dt', {}, 'Needs you'), h('dd', {}, inboxCount ? h('a', { href: '#inbox' }, many(inboxCount, 'item')) : 'nothing'),
      h('dt', {}, 'Today'), h('dd', {}, `${usd(fl.spend.day)}${fl.spend.budget ? ` of $${fl.spend.budget}` : ''}`)),
      h('p', { class: 'muted', 'data-watches-link': '' }, `Watches: ${fl.watches.length ? `${many(fl.watches.length, 'watch', 'watches')} waiting` : 'none waiting'}. Waiting is done by code, not by the model; what they wait on and how they ended is on `, h('a', { href: pollerHref() }, 'Connections → Tickets & alerts → Pollers'), '.'),
      fl.workers.length ? h('ul', { class: 'opd-crs', 'data-working': '' }, fl.workers.map((w) => h('li', { class: 'opd-cr ok' }, h('i', { class: 'opd-crd', 'aria-hidden': 'true' }),
        h('span', {}, h('a', { class: 'key', href: `#task/${encodeURIComponent(w.task)}` }, w.task), ' ', w.title, h('small', { class: 'muted' }, ` · ${w.state}${w.agent ? ` · ${w.agent}` : ''}`))))) : null) : null,
    h('div', { class: 'opd-links' },
      it.type === 'devops' ? h('a', { class: 'btn', href: '#settings/ai/agents', 'data-op-agents': '' }, 'Its agents') : [hasDash(it.type) ? h('a', { class: 'btn pri', href: dashHref(it.type, it.name), 'data-op-page': '', 'data-open-dash': it.name }, 'Open its page →') : null,
        hasDash(it.type) ? h('a', { class: 'btn', href: dashHref(it.type, it.name, 'settings'), 'data-op-settings': it.name }, 'Its settings') : h('a', { class: 'btn', href: '#settings', 'data-op-settings': it.name }, 'Settings'),
        o && o.enabled && o.read && (o.read.machines || o.type === 'alertmanager') ? h('a', { class: 'btn', href: SRV_HOME, 'data-op-servers': '' }, 'Its servers') : null,
        s && s.docs ? h('a', { class: 'btn', href: s.docs, target: '_blank', rel: 'noopener noreferrer', 'data-op-docs': '' }, 'Docs ↗') : null])].flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false));
  for (const [label, v, sel] of typed) {
    const x = opsDrawEl.querySelector(`input[aria-label="${CSS.escape(label)}"],textarea[aria-label="${CSS.escape(label)}"]`);
    if (!x || x.value) continue;
    x.value = v;
    if (sel && !focus) { x.focus({ preventScroll: true }); try { x.setSelectionRange(...sel); } catch { /* not a text field */ } }
  }
  const was = opsDrawEl.classList.contains('open');
  opsDrawEl.inert = false;
  opsDrawEl.classList.add('open');
  if (!was && REDUCED()) opsDrawEl.classList.add('still');
  document.body.classList.add('opd-on');
  if (focus) x.focus({ preventScroll: true });
  else if (had && !typed.some((x) => x[2])) { const f = opsDrawEl.querySelector(had); if (f) f.focus({ preventScroll: true }); }
}
/** The Operators section of Sources: the tiles; past OPS_MANY a search box and groups by kind or cluster that fold. */
function opsBlock(fl, sum, ext) {
  lastOps = { fl, sum, ext };
  const all = opItems(fl, sum, ext && ext.feeds, ext && ext.store);
  opsItemsNow = all;
  const big = all.length > OPS_MANY;
  const q = opsQuery.trim().toLowerCase();
  const items = q ? all.filter((it) => [it.name, it.type, it.title, it.version || '', ...it.clusters].join(' ').toLowerCase().includes(q)) : all;
  const grid = (xs) => h('div', { class: 'opgrid' }, xs.map(opTile));
  let body;
  const by = opsGroupBy || (big ? 'kind' : 'none');
  if (!items.length) body = h('p', { class: 'muted', 'data-op-none': '' }, `No operator matches “${opsQuery}”.`);
  else if (by === 'none') body = grid(items);
  else {
    const groups = new Map();
    if (by === 'cluster') for (const [g, it] of opClusterItems(items)) { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(it); }
    else for (const it of items) { const g = it.type === 'devops' || it.type === 'kurwadb' ? 'dop core' : it.type === 'alertmanager' ? 'Alertmanager' : `${opOf(it.type)[1]} Operator`; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(it); }
    body = [...groups].sort((a, b) => a[0].localeCompare(b[0])).map(([g, xs]) => {
      const id = `${by}:${g}`;
      const open = q ? true : !opsFolded.has(id);
      const worst = OP_WORST.find((w) => xs.some((x) => x.health === w)) || 'ok';
      const bodyId = `opg-${by}-${g.replace(/[^a-z0-9-]/gi, '_')}`;
      const head = h('button', { type: 'button', class: 'opg-h', 'aria-expanded': String(open), 'aria-controls': bodyId, 'data-op-group': g, 'data-health': worst, onclick: () => { if (opsFolded.has(id)) opsFolded.delete(id); else opsFolded.add(id); refreshOps(); } },
        h('span', { class: 'opg-chev', 'aria-hidden': 'true' }), h('b', {}, g), h('span', { class: 'muted' }, many(xs.length, 'operator')),
        h('span', { class: 'sp' }), ['bad', 'warn'].filter((w) => xs.some((x) => x.health === w)).map((w) => h('span', { class: `pill ${OP_HEALTH[w][0]}` }, `${xs.filter((x) => x.health === w).length} ${OP_HEALTH[w][1].toLowerCase()}`)));
      return h('div', { class: 'opg', 'data-op-g': g }, head, open ? h('div', { id: bodyId }, grid(xs)) : null);
    });
  }
  // on Fleet the grouping is always offered (per cluster, as the old Fleet cards were read); the search past OPS_MANY
  const ctl = big || (ext && ext.fleet) ? h('div', { class: 'opctl' },
    big ? h('input', { type: 'search', class: 'opq', placeholder: 'Find an operator, kind or cluster', 'aria-label': 'Find an operator', value: opsQuery, 'data-op-search': '', oninput: (e) => { opsQuery = e.target.value; refreshOps(true); } }) : null,
    h('div', { class: 'opd-chips', role: 'group', 'aria-label': 'Group by' }, h('span', { class: 'muted' }, 'Group by'), ['none', 'kind', 'cluster'].map((k) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(by === k), 'data-op-groupby': k, onclick: () => { opsGroupBy = k; localStorage.setItem('dop-ops-group', k); refreshOps(); } }, k)))) : null;
  const bad = all.filter((x) => x.health === 'bad').length, warn = all.filter((x) => x.health === 'warn').length;
  const box = h('section', { class: 'srcops', id: 'operators', 'data-op-block': '', 'aria-labelledby': 'ops-h' },
    h('h2', { class: 'lbl', id: 'ops-h' }, 'Operators and alerts', h('small', { 'data-op-count': String(all.length) }, `${all.length}${bad ? ` · ${bad} failing` : ''}${warn ? ` · ${warn} need a look` : ''}`)),
    ctl, h('div', { 'data-op-body': '' }, body), ext && ext.after ? ext.after : null);
  if (opsOpen) { const byItself = live; queueMicrotask(() => opsDrawer(false, byItself)); }
  else if (opsDrawEl && opsDrawEl.classList.contains('open')) opsClose();
  return box;
}
/**
 * Grouped by cluster (owner 2026-12-30: "why is ward-cluster there twice, and finops-cluster"): one tile per operator kind
 * per cluster, as [cluster, tile]. A source that reads several clusters (in-cluster and through a DOP Cluster Agent) is
 * drawn once in each, scoped to it: that cluster's objects and controller, and where dop reads it from; two sources of
 * one kind that read the same cluster are merged into one tile there, naming both. dop core and KurwaDB stay in the
 * cluster dop runs in; an operator that names no cluster gets a tile of its own under "no cluster".
 */
const opWorse = (a, b) => (OP_WORST.indexOf(a) <= OP_WORST.indexOf(b) ? a : b);
function opClusterItems(items) {
  const out = new Map();
  for (const it of items) {
    const cs = it.s && it.s.clusters && it.s.clusters.length ? it.s.clusters : null;
    if (!cs) { for (const g of it.clusters.length ? it.clusters : ['no cluster']) out.set(`${g}\u0000${it.type}\u0000${it.key}`, [g, it]); continue; }
    for (const c of cs) {
      const id = `${c.name}\u0000${it.type}\u0000`;
      const ch = !c.ok ? 'bad' : c.controller === 'notready' ? 'warn' : 'ok';
      // its own cluster's state; what the source says of all of them still asks for a look (never hidden as healthy)
      const health = it.health === 'off' || it.health === 'unknown' || cs.length === 1 ? it.health : opWorse(ch, it.health === 'ok' ? 'ok' : 'warn');
      const via = c.own ? 'in-cluster' : 'DOP Cluster Agent';
      const mine = { ...it, clusters: [c.name], cluster: c.name, via: [via], from: [it.key], crs: c.crs ?? it.crs, health,
        why: cs.length === 1 ? it.why : `${c.error || (c.ok ? `read ${many(c.crs || 0, 'object')}` : 'cannot read it')}${c.controller ? ` · controller ${c.controller === 'ready' ? 'ready' : 'not ready'}` : ''}` };
      const had = out.get(id);
      if (!had) { out.set(id, [c.name, mine]); continue; }
      const m = had[1];
      // the same kind read twice in one cluster: one tile, the worse health, every source and way it is read
      m.from = [...new Set([...m.from, ...mine.from])];
      m.via = [...new Set([...m.via, ...mine.via])];
      m.crs = Math.max(m.crs ?? 0, mine.crs ?? 0);
      if (opWorse(mine.health, m.health) !== m.health) { m.health = mine.health; m.why = mine.why; }
      m.lastAt = Math.max(m.lastAt || 0, mine.lastAt || 0) || null;
      const add = (k) => { const a = m.alerts && m.alerts[k], b = mine.alerts && mine.alerts[k]; return a || b ? (a || 0) + (b || 0) : null; };
      m.alerts = { firing: add('firing'), open: add('open') };
    }
  }
  return [...out.values()];
}
/** Draws the block again in place (a search, a fold, a grouping): the rest of the page stays. */
function refreshOps(keepFocus) {
  const old = document.querySelector('[data-op-block]');
  if (!old || !lastOps) return;
  const f = document.activeElement;
  const sel = f && f.matches && f.matches('[data-op-search]') ? [f.selectionStart, f.selectionEnd] : null;
  const btn = f && f.getAttribute && (f.getAttribute('data-op-group') || f.getAttribute('data-op-groupby'));
  const nb = opsBlock(lastOps.fl, lastOps.sum, lastOps.ext);
  old.replaceWith(nb);
  if (keepFocus && sel) { const i = nb.querySelector('[data-op-search]'); i.focus(); i.setSelectionRange(...sel); }
  else if (btn) { const b = nb.querySelector(`[data-op-group="${CSS.escape(btn)}"],[data-op-groupby="${CSS.escape(btn)}"]`); if (b) b.focus(); }
}

// ---------------------------------------------------------------- small interactive charts (calm control panel)
const REDUCED = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Where an old Settings address of Credentials, Tools or Connections is now (parts: the address after #settings/). */
function cnMoved(parts, q) {
  const [g, it, ...more] = parts;
  if (g === 'cloud') return `#connections/audit/cloud${q || ''}`;
  if (g === 'access' && it === 'cloud') return `#connections/audit/cloud${q || ''}`;
  if (g === 'access' && it === 'connections') return `#connections${q || ''}`;
  if (g === 'access') return `#connections/audit${more.length ? `/${more.map(encodeURIComponent).join('/')}` : ''}${q || ''}`;
  if (it === 'connections' && more.length) return `#connections?credential=${encodeURIComponent(more.join('/'))}`;
  return `#connections${q || ''}`;
}

/**
 * Our other operators: which are not connected yet. An operator counts as there when a Source of its type exists here or
 * its objects (CRDs) are visible in the cluster; only the others are offered, with how to install them. One that is in
 * the cluster but not connected yet gets a Connect button instead of install steps.
 */
async function operatorCatalog() {
  const { operators } = await api('GET', '/api/operators/catalog');
  const connect = (o) => {
    const b = h('button', { class: 'btn pri', 'data-connect': o.type }, 'Connect');
    b.addEventListener('click', () => act(b, async () => {
      const r = await api('POST', '/api/config/save', { doc: { apiVersion: 'dop.hypersurgery.dev/v1alpha1', kind: 'Source', metadata: { name: `${o.type}-cluster`, workspace: me.workspace }, spec: { type: o.type, inCluster: true } }, why: `connect ${o.title}` });
      toast(r.status === 'proposed' ? `${o.title}: proposal #${r.id} waits for a second person` : `${o.title} is connected`);
    }));
    return b;
  };
  // proposed already (the first version of its Source waits for approval): no second Connect, the proposal instead
  const waits = (o) => (o.proposed || []).length > 0;
  const unconnected = operators.filter((o) => !o.connected.length && o.installed === true && !waits(o));
  const offers = operators.filter((o) => !o.connected.length && o.installed !== true && !waits(o));
  const offer = (o) => {
    const how = h('div', { class: 'fix', hidden: '' }, o.note ? h('p', {}, o.note) : null,
      h('p', {}, 'Run this with a kubeconfig that may change the cluster. dop has no such rights itself.'),
      h('pre', { class: 'draft' }, [...o.install, 'dop operators access | kubectl apply -f -'].join('\n')), h('p', { class: 'muted' }, `Needs: ${o.needs}`));
    const show = h('button', { class: 'btn', 'data-how': o.type, onclick: () => { how.hidden = !how.hidden; show.textContent = how.hidden ? 'How to install' : 'Hide'; } }, 'How to install');
    return h('div', { class: 'card fc', 'data-offer': o.type },
      h('div', { class: 'fh' }, badge(o.type, true), h('div', {}, h('h3', {}, o.title)),
        h('span', { class: 'pill', 'data-installed': String(o.installed) }, o.installed === null ? 'not known here' : 'not installed')),
      h('p', {}, o.what), h('div', { class: 'row' }, show), how);
  };
  return [
    operators.filter((o) => !o.connected.length && waits(o)).map((o) => h('div', { class: 'srow', 'data-connect-waiting': o.type }, badge(o.type, true),
      h('div', { class: 'sp' }, h('b', {}, o.title), h('span', { class: 'pill you', style: 'margin-left:8px', 'data-waiting-approval': String(o.proposed[0].id) }, 'Waiting for approval'),
        h('div', { class: 'muted' }, `Connect was asked by ${o.proposed[0].by}, ${ago(o.proposed[0].at)}: proposal #${o.proposed[0].id}, listed under Operators and alerts to approve.`)),
      h('a', { class: 'btn', href: `#config/Source/${encodeURIComponent(o.proposed[0].name)}` }, 'Open'))),
    unconnected.map((o) => h('div', { class: 'srow', 'data-unconnected': o.type }, badge(o.type, true),
      h('div', { class: 'sp' }, h('b', {}, o.title), h('div', { class: 'muted' }, 'Runs in this cluster, but dop does not read it yet.')), connect(o))),
    offers.length
      ? fold('offers', [h('b', {}, `Add an operator (${offers.length})`), h('span', { class: 'muted' }, ` · not connected: ${offers.map((o) => o.title).join(', ')}`)],
        h('div', { class: 'grid2', 'data-catalog': '' }, offers.map(offer)), false)
      : null];
}

/** Settings: the webhook tokens of pushed Alertmanager sources (receive: true). A token is shown once, right after it is made. */
async function sourceTokens() {
  const { sources } = await api('GET', '/api/settings/source-tokens').catch(() => ({ sources: [] }));
  if (!sources.length) return [];
  const row = (x) => {
    const url = new URL(x.path, location.origin + BASE + '/').toString();
    const shown = h('td', { colspan: '5' });
    const shownRow = h('tr', { class: 'tk-shown', hidden: '' }, shown);
    const make = h('button', { class: x.token ? 'btn small' : 'btn pri small', 'data-token-rotate': x.name }, x.token ? 'Rotate' : 'Make token');
    make.addEventListener('click', () => {
      if (x.token && !confirm(`A new token for ${x.name}: the old one stops working now, and the Alertmanager needs the new one.`)) return;
      make.disabled = true;
      api('POST', `/api/settings/source-tokens/${encodeURIComponent(x.name)}`, { action: 'rotate' }).then((r) => {
        shown.replaceChildren(h('div', { class: 'row', style: 'margin:0;align-items:center' }, h('span', {}, `The token of ${x.name}, shown only now: put it in the credentials_file of the webhook.`), tkCopy(r.token, 'the token')), h('pre', { class: 'draft', 'data-token-shown': '' }, r.token));
        shownRow.hidden = false;
        make.textContent = 'Rotate';
      }, (e) => toast(e.message)).finally(() => { make.disabled = false; });
    });
    const revoke = h('button', { class: 'btn bad small', 'data-token-revoke': x.name }, 'Revoke');
    revoke.addEventListener('click', () => { if (confirm(`Remove the token of ${x.name}? Every webhook is refused until a new one is made.`)) act(revoke, () => api('POST', `/api/settings/source-tokens/${encodeURIComponent(x.name)}`, { action: 'revoke' }), `token of ${x.name} removed`); });
    return [h('tr', { 'data-source-token': x.name },
      h('td', { class: 'tk-name' }, x.name),
      h('td', { class: 'tk-meta' }, h('span', { class: `pill ${x.token ? 'ok' : 'you'}`, 'data-has-token': String(!!x.token) }, x.token ? `token since ${new Date(x.token.created).toISOString().slice(0, 10)}` : 'no token'),
        x.stale ? [' ', tkTip('stale', x.stale)] : null),
      h('td', { class: 'tk-meta' }, `last push ${x.pushedAt ? ago(x.pushedAt) : 'never'}`),
      h('td', { class: 'tk-addrc' }, h('span', { class: 'tk-addr' }, h('code', { title: url }, url), tkCopy(url, 'the webhook address'))),
      h('td', { class: 'tk-acts' }, make, x.token ? revoke : null)), shownRow];
  };
  return [h('h3', {}, `Alertmanager webhook tokens (${sources.length})`),
    h('details', { class: 'tk-more', 'data-tokens-more': 'webhooks' }, h('summary', {}, 'How webhook tokens work'),
      h('div', { class: 'tk-more-b', 'data-tokens-more-body': '' }, h('p', {}, 'Sources the Alertmanager pushes to. Each has its own token: it may only send the webhook of that source, and it signs in to nothing. Also on the command line: dop source token <name> [--rotate | --revoke].'))),
    h('table', { class: 't tk-t', 'data-webhook-list': '' }, h('caption', { class: 'vh' }, 'Alertmanager webhook tokens'), h('tbody', {}, sources.map(row)))];
}
/** A small Copy button for a value on the Tokens pages. */
function tkCopy(text, what) {
  return h('button', { type: 'button', class: 'btn small', 'data-copy': '', 'aria-label': `Copy ${what}`, onclick: (e) => { e.stopPropagation(); if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy did not work: select the text')); else toast('Copy did not work: select the text'); } }, 'Copy');
}
/** A chip that says more on hover or focus (keyboard and screen readers get the same words). */
const tkTip = (label, text) => h('span', { class: 'pill you tk-tip', tabindex: '0', 'aria-label': `${label}: ${text}` }, label, h('span', { class: 'tip', 'aria-hidden': 'true' }, text));

/**
 * Settings → AI → Findings → tickets (owner 2026-12-29, like Knowledge → From git): one plain line and the switch with
 * one short status line; then the three things people change (how serious, how many a day, from which operators) and
 * what it did and would do; where the tickets go and their label are folded under "Where tickets go".
 * Saved into the Policy through the normal save (a second person only where the Policy asks for one).
 */
const SEV_WORDS = [['low', 'Low and worse'], ['medium', 'Medium and worse'], ['high', 'High only']];
let ftDraft = null;
function findingsTickets(af, d) {
  const r = af && af.rule;
  const wsRow = d.rows.find((x) => x.kind === 'Workspace' && x.name === (me && me.workspace));
  const policy = (af && af.policy) || ((wsRow && d.spec(wsRow)) || {}).policy || 'default';
  const trackers = d.rows.filter((x) => x.kind === 'Intake' && ['jira', 'linear', 'gitea'].includes((d.spec(x) || {}).type));
  const ops = [...new Set(d.rows.filter((x) => x.kind === 'Source').map((x) => (d.spec(x) || {}).type).filter(Boolean))];
  const kindsNow = r ? r.kinds : ['source', 'theme'];
  const from = [['source', 'All operators (also ones added later)'], ...ops.map((t) => [`source:${t}`, (OPS[t] || [])[1] || cap(t)]), ['theme', 'Repeating ticket themes'],
    ...(kindsNow.includes('bottleneck') ? [['bottleneck', 'Slow spots in the work flow']] : [])]
    .filter(([k], i, xs) => xs.findIndex((y) => y[0] === k) === i);
  const keep = () => { ftDraft = st; };
  const projectOf = (s) => s.project || (/project\s*=\s*"?([A-Za-z][A-Za-z0-9_]*)/i.exec(s.jql || '') || [])[1] || (s.teams || [])[0] || s.repository || '';
  // a Gitea intake that lists repositories files in each of them by the name it reads it as (SPEC §5.20)
  const places = trackers.flatMap((t) => { const s = d.spec(t) || {}; return s.repositories ? s.repositories.filter((r) => !r.roles || r.roles.includes('tickets')).map((r) => ({ name: r.as || repoAs(t.name, r.repository), type: s.type, project: r.repository })) : [{ name: t.name, type: s.type, project: projectOf(s) }]; });
  const where = (n) => { const t = places.find((x) => x.name === n); const pr = t ? t.project : ''; return `${n}${pr ? ` · ${pr}` : ''}`; };
  const toolOf = (n) => { const t = places.find((x) => x.name === n); return t ? OPS_TRACKER[t.type] || cap(t.type) : 'the tracker'; };
  /** Where a saved rule files, in a few words: "to the owner's repo, else acme/ops" or "to acme/ops". */
  const dest = (rule) => { const t = places.find((x) => x.name === rule.tracker); const to = (t && t.project) || (af && af.tracker && af.tracker.fileIn) || rule.tracker;
    return rule.route === 'owner' ? `to the owner's repo, else ${to}` : `to ${to}`; };
  const st = ftDraft || { on: !!r, tracker: r ? r.tracker : (places[0] && places[0].name) || '', minSeverity: r ? r.minSeverity : 'medium', perDay: r ? r.perDay : 5, label: r && r.labels && r.labels.length ? r.labels.join(', ') : '', kinds: [...kindsNow], route: r ? r.route || 'fixed' : 'owner', rules: r && r.rules ? r.rules.map((x) => ({ words: (x.words || []).join(' '), kind: (x.kinds || [])[0] || '', to: x.to })) : [] };
  // what is in force now, in one short line (the saved rule, not the fields being edited)
  const state = !r ? 'Off · findings only show in the Inbox'
    : af.on ? `On · up to ${r.perDay} a day · ${(SEV_WORDS.find(([v]) => v === r.minSeverity) || [, r.minSeverity])[1]} · ${dest(r)}`
      : /dry-run/.test(af.why || '') ? h('span', {}, `On, but dop may not create tickets in ${toolOf(r.tracker)} yet (it is set to read-only). `, h('a', { href: rulesHref('may-do'), 'data-ft-allow': '' }, 'Allow it in Rules → What dop may do →'))
        : `On, but nothing is created yet: ${af.why}.`;
  const sw = h('input', { type: 'checkbox', role: 'switch', 'data-ft-switch': '', 'aria-label': 'Create tickets from findings', checked: st.on ? '' : null, onchange: (e) => { st.on = e.target.checked; keep(); fields.hidden = !st.on; whereFold.hidden = !st.on; } });
  const trk = h('select', { 'data-ft-where': '', onchange: (e) => { st.tracker = e.target.value; keep(); } }, places.map((t) => h('option', { value: t.name, selected: t.name === st.tracker ? '' : null }, where(t.name))));
  const sev = h('select', { 'data-ft-severity': '', onchange: (e) => { st.minSeverity = e.target.value; keep(); } }, SEV_WORDS.map(([v, l]) => h('option', { value: v, selected: v === st.minSeverity ? '' : null }, l)));
  const per = h('input', { type: 'number', min: 1, max: 50, value: String(st.perDay), style: 'width:80px', 'data-ft-perday': '', oninput: (e) => { st.perDay = Number(e.target.value); keep(); } });
  const lab = h('input', { type: 'text', value: st.label, placeholder: 'from-findings', 'data-ft-label': '', oninput: (e) => { st.label = e.target.value; keep(); } });
  // From: one chip per operator (a checkbox inside, so it reads and works like one)
  const chips = from.map(([k, l]) => h('label', { class: 'ft-chip' }, h('input', { type: 'checkbox', 'data-ft-from': k, checked: st.kinds.includes(k) ? '' : null, onchange: (e) => { st.kinds = e.target.checked ? [...new Set([...st.kinds, k])] : st.kinds.filter((x) => x !== k); keep(); } }), l));
  const field = (label, el) => h('label', { class: 'ft-f' }, typeof label === 'string' ? h('span', { class: 'muted small' }, label) : label, el);
  const inWord = h('span', { class: 'muted small', 'data-ft-in': '' }, st.route === 'owner' ? 'Default' : 'In');
  // Where (SPEC §5.20.3): by owner, with the default and rules on top; or always one place
  const mode = h('select', { 'data-ft-route': '', onchange: (e) => { st.route = e.target.value; keep(); rulesBox.hidden = st.route !== 'owner'; inWord.textContent = st.route === 'owner' ? 'Default' : 'In'; } },
    [['owner', 'By owner'], ['fixed', 'Always in one place']].map(([v, l]) => h('option', { value: v, selected: v === st.route ? '' : null }, l)));
  const ruleRow = (x, i) => h('div', { class: 'ft-row', 'data-ft-rule': String(i) },
    h('select', { 'data-ft-rule-kind': '', onchange: (e) => { x.kind = e.target.value; keep(); } }, [['', 'Any finding'], ...from].map(([k, l]) => h('option', { value: k, selected: k === x.kind ? '' : null }, l))),
    h('input', { type: 'text', value: x.words, placeholder: 'words, e.g. security', 'data-ft-rule-words': '', oninput: (e) => { x.words = e.target.value; keep(); } }),
    h('span', { class: 'muted small' }, 'goes to'),
    h('select', { 'data-ft-rule-to': '', onchange: (e) => { x.to = e.target.value; keep(); } }, places.map((t) => h('option', { value: t.name, selected: t.name === x.to ? '' : null }, where(t.name)))),
    h('button', { class: 'btn small', 'data-ft-rule-del': '', onclick: () => { st.rules.splice(i, 1); keep(); rulesList.replaceChildren(...st.rules.map(ruleRow)); } }, 'Remove'));
  const rulesList = h('div', { 'data-ft-rules': '' }, st.rules.map(ruleRow));
  const rulesBox = h('div', { class: 'ft-rulebox', 'data-ft-rulebox': '', hidden: st.route === 'owner' ? null : '' },
    h('ul', { class: 'small muted ft-how', 'data-ft-how': '' },
      h('li', {}, 'By owner: a ticket goes to the repository of the team that owns the service, or the nearest one above it; with none, to the default.'),
      h('li', {}, 'Rules come first: the first that matches wins.')),
    rulesList,
    h('button', { class: 'btn small', 'data-ft-rule-add': '', onclick: () => { st.rules.push({ kind: '', words: '', to: (places[0] && places[0].name) || '' }); keep(); rulesList.replaceChildren(...st.rules.map(ruleRow)); } }, '+ Rule'));
  const noTracker = h('span', { class: 'why', 'data-ft-no-tracker': '' }, 'No Jira, Linear or Gitea intake yet: add one in Connections.');
  // the three things people change
  const fields = h('div', { class: 'ft-main', 'data-ft-fields': '', hidden: st.on ? null : '' },
    h('div', { class: 'ft-row' }, field('How serious', sev), field('At most per day', per)),
    h('div', { class: 'ft-f' }, h('span', { class: 'muted small' }, 'From'), h('div', { class: 'ft-chips', 'data-ft-chips': '' }, chips)),
    trackers.length ? null : noTracker);
  // where they go and their label, folded: set once
  const whereFold = h('details', { class: 'ft-fold', 'data-ft-where-fold': '', hidden: st.on ? null : '', open: ftWhereOpen ? '' : null, ontoggle: (e) => { ftWhereOpen = e.target.open; } },
    h('summary', { class: 'small' }, 'Where tickets go', r ? h('span', { class: 'muted' }, ` · ${dest(r)}`) : null),
    h('div', { class: 'ft-fold-b' },
      h('div', { class: 'ft-row' }, field('Where', mode), field(inWord, trackers.length ? trk : noTracker.cloneNode(true)), field('Label', lab)),
      rulesBox));
  const save = h('button', { class: 'btn pri', 'data-ft-save': '' }, 'Save');
  save.addEventListener('click', () => act(save, async () => {
    const pr = d.rows.find((x) => x.kind === 'Policy' && x.name === policy && x.workspace === (me && me.workspace)) || d.rows.find((x) => x.kind === 'Policy' && x.name === policy);
    if (!pr) throw new Error(`no Policy ${policy} to keep the rule in`);
    const res = await api('GET', `/api/config/resources/Policy/${encodeURIComponent(policy)}${pr.workspace ? `?workspace=${encodeURIComponent(pr.workspace)}` : ''}`);
    const doc = JSON.parse(JSON.stringify(res.doc));
    const imp = { ...((doc.spec && doc.spec.improve) || {}) };
    if (st.on) {
      if (!st.tracker) throw new Error('Pick where the tickets go');
      if (!st.kinds.length) throw new Error('Tick at least one place findings come from');
      const old = imp.autoFile || {};
      const labels = st.label.split(',').map((x) => x.trim()).filter(Boolean);
      const rules = st.route === 'owner' ? st.rules.map((x) => ({ ...(x.kind ? { kinds: [x.kind] } : {}), ...(x.words.trim() ? { words: x.words.trim().split(/\s+/) } : {}), to: x.to })) : [];
      if (rules.some((x) => !x.kinds && !x.words)) throw new Error('Give each rule a kind of finding or words');
      imp.autoFile = { ...old, tracker: st.tracker, kinds: st.kinds, minSeverity: st.minSeverity, perDay: Math.max(1, Math.min(50, Math.round(st.perDay) || 5)), ...(labels.length ? { labels } : {}), ...(st.route === 'owner' ? { route: 'owner' } : {}), ...(rules.length ? { rules } : {}) };
      if (!labels.length) delete imp.autoFile.labels;
      if (st.route !== 'owner') delete imp.autoFile.route;
      if (!rules.length) delete imp.autoFile.rules;
    } else delete imp.autoFile;
    doc.spec = { ...doc.spec, improve: imp };
    if (!Object.keys(imp).length) delete doc.spec.improve;
    const out = await api('POST', '/api/config/save', { doc, why: st.on ? 'create tickets from findings' : 'stop creating tickets from findings', ...(pr.workspace ? {} : { shared: true }) });
    ftDraft = null;
    toast(out && out.status === 'proposed' ? `Saved; it will apply after approval (#${out.id})` : 'Saved: it applies now');
  }));
  const n = (af && af.next) || [];
  const week = (af && af.week) || 0;
  const list = h('ul', { class: 'plist', 'data-ft-list': '', hidden: '' }, n.slice(0, 20).map((f) => h('li', { 'data-ft-would': f.key, ...(f.to ? { 'data-ft-to': f.to } : {}) }, h('span', { class: `pill ${f.severity === 'high' ? 'bad' : f.severity === 'medium' ? 'you' : ''}` }, f.severity), ' ', h('a', { href: `${FD_HOME}/${encodeURIComponent(f.key)}` }, f.title),
    f.why ? h('div', { class: 'muted small', 'data-ft-why': '' }, f.why.replace(/^goes/, 'Goes')) : null)));
  const show = n.length ? h('a', { href: '', 'data-ft-show': '', onclick: (e) => { e.preventDefault(); list.hidden = !list.hidden; } }, 'Show them') : null;
  // what it did and would do: right under the fields, the line people look at
  const preview = h('div', { class: 'ft-preview', 'data-ft-week': String(week) },
    h('b', {}, `Last 7 days: ${week} ticket${week === 1 ? '' : 's'}`), r ? h('span', { 'data-ft-now': String(n.length) }, ` · now: ${n.length}`) : null, show ? [' · ', show] : null);
  return [h('div', { class: 'card ft-card', 'data-ft-card': r ? 'on' : 'off' },
      h('div', { class: 'ft-top' }, h('label', { class: 'ft-switch' }, sw), h('div', { 'data-ft-state': '' }, state)),
      fields,
      preview,
      list,
      whereFold,
      h('div', { class: 'row' }, save))];
}
const OPS_TRACKER = { jira: 'Jira', linear: 'Linear', gitea: 'Gitea' };
/** The name a repository of a listing Gitea intake is read as, when it gives none (resources repos.ts). */
const repoAs = (intake, repo) => `${intake}-${repo.split('/')[1].toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')}`.slice(0, 63).replace(/-+$/, '');
function fold(id, summary, body, open) {
  return h('details', { class: 'sfold', 'data-fold': id, open: (setupFold[id] ?? open) ? '' : null, ontoggle: (e) => { if (setupFold[id] !== e.target.open) keepFold(id, e.target.open); } },
    h('summary', {}, summary), body);
}

// the auto-filing item reads one finding for its rule, not all of them (megabytes at thousands)
/** The items of Settings made of what the Setup tab held: tool servers, findings → tickets, rules… */
async function viewSetupItem(at) {
  const [fs, d] = await Promise.all([at === 'ai/findings-tickets' ? api('GET', '/api/findings?limit=1').catch(() => null) : null, resourceData()]);
  const kindItem = (kind) => [h('p', { class: 'sub' }, KIND_UI[kind].what, ' ', h('span', { class: 'appr' }, KIND_UI[kind].approval)), kindGroup(kind, d, true, headAdds(at, `#config/new/${kind}`))];
  let body;
  if (at === 'ai/tools') body = [h('p', { class: 'sub', 'data-tools-connect': '' }, 'To connect a system and give its tools to agents in one go: ', h('a', { href: '#connections/add' }, 'Connect a system →')), ...kindItem('ToolServer')];
  else if (at === 'ai/findings-tickets') body = findingsTickets(fs && fs.autoFile, d);
  else body = [h('div', { class: 'empty' }, 'Nothing here.')];
  shell([settingsTabs(at), ...body]);
}

/**
 * Tabs inside one page (owner 2026-12-27, "листать долго"): every panel is drawn, one is shown. The tab is in the
 * address (`hrefOf(id)`), so a reload, Back and a link land on it; a click shows its panel at once and then sets the
 * address, which is taken in place (tabsMove) instead of drawing the page again, so what was typed in any panel stays. ← → Home End move between the tabs (a tab list, activated as it gets the focus).
 */
function pageTabs(name, tabs, cur, hrefOf) {
  const ids = tabs.map((t) => t.id);
  const els = {};
  const bar = h('div', { class: 'itabs ptabs', role: 'tablist', 'aria-label': name, 'data-page-tabs': name });
  const box = h('div', { class: 'ptabs-box', 'data-page-tabbox': name });
  for (const t of tabs) {
    const a = h('a', { href: hrefOf(t.id), role: 'tab', id: `ptab-${name}-${t.id}`, 'aria-controls': `ppanel-${name}-${t.id}`, 'data-page-tab': t.id,
      onclick: (ev) => { if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; ev.preventDefault(); go(t.id); } }, t.label, t.n ? h('span', { class: 'tabn mute', 'data-page-tab-n': t.id }, String(t.n)) : null);
    els[t.id] = a;
    bar.append(a);
    box.append(h('div', { role: 'tabpanel', id: `ppanel-${name}-${t.id}`, 'aria-labelledby': `ptab-${name}-${t.id}`, 'data-page-panel': t.id }, t.body));
  }
  // on a phone the tabs scroll sideways: the one picked is kept in sight (also when the window narrows)
  const inSight = () => { const a = els[box.dataset.tab]; if (a && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, a.offsetLeft - bar.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2); };
  if (typeof ResizeObserver === 'function') new ResizeObserver(inSight).observe(bar);
  const show = (want) => {
    const tab = ids.includes(want) ? want : ids[0];
    for (const [k, a] of Object.entries(els)) { const on = k === tab; a.classList.toggle('on', on); a.setAttribute('aria-selected', String(on)); a.setAttribute('tabindex', on ? '0' : '-1'); }
    for (const p of box.querySelectorAll(':scope > [data-page-panel]')) p.hidden = p.dataset.pagePanel !== tab;
    box.dataset.tab = tab; bar.dataset.tab = tab;
    inSight();
    return tab;
  };
  // shown at once; the address follows (a real step, so Back goes to the tab before)
  const go = (id) => { show(id); const want = hrefOf(id); if (location.hash !== want) location.hash = want; };
  bar.addEventListener('keydown', (ev) => {
    const i = ids.indexOf(document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.pageTab : '');
    if (i < 0) return;
    const j = ev.key === 'ArrowRight' ? (i + 1) % ids.length : ev.key === 'ArrowLeft' ? (i + ids.length - 1) % ids.length : ev.key === 'Home' ? 0 : ev.key === 'End' ? ids.length - 1 : -1;
    if (j < 0) return;
    ev.preventDefault(); els[ids[j]].focus(); go(ids[j]);
  });
  box.prepend(bar);
  box._show = show;
  // the tab an address names on this page, or null for an address of another page (tabsMove)
  box._tabOf = (hash) => { const home = hrefOf(ids[0]).replace(/\/[^/]*$/, ''); return hash === home ? ids[0] : hash.startsWith(`${home}/`) ? hash.slice(home.length + 1).split(/[/?]/)[0] : null; };
  show(cur);
  return box;
}

/**
 * Settings → Access → Rules & approvals, in tabs (owner 2026-12-27: Permissions moved in, one page, tabs instead of a
 * long scroll): What dop may do (its mode, the Policies, the two-person rule), Permissions (the command rules: list,
 * clean-up, add, the starter set), Test a command, Chat (the person's own chat switches). What waits for approval is
 * above the tabs.
 */
async function viewRules(rest) {
  const want = (rest || '').split('/')[0];
  const [d, dc, ac, pp, qs] = await Promise.all([resourceData(), api('GET', '/api/chat/direct').catch(() => null), api('GET', '/api/chat/access').catch(() => null),
    permissionsPanel(null, { split: true }).catch((e) => { if (e.message === 'sign in') throw e; return { error: e.message }; }),
    api('GET', '/api/questions/suggest/setting').catch(() => null)]);
  // the mode of the Policy this profile follows
  const wsr = d.rows.find((r) => r.kind === 'Workspace');
  const pname = (wsr && d.spec(wsr) && d.spec(wsr).policy) || 'default';
  const pr = d.rows.find((r) => r.kind === 'Policy' && r.name === pname) || d.rows.find((r) => r.kind === 'Policy');
  const mode = pr && d.spec(pr) ? d.spec(pr).autonomy || 'dry-run' : null;
  const tone = (id, tn, title, ...body) => { const s = blk(id, tn, h('h2', {}, title), ...body); s.classList.add('q'); s.dataset.q = id; return s; };
  const permErr = pp.error ? [h('div', { class: 'empty', 'data-perm-error': '' }, pp.error)] : null;
  const tabs = [
    { id: 'may-do', label: 'What dop may do', body: [tone('rules', 'amber', 'Rules',
      h('div', { class: 'modes', 'data-modes': '' }, h('b', {}, 'How much it does on its own: '),
        KIND_UI.Policy.fields[0].options.map(([k, label]) => h('div', { class: k === mode ? 'on' : 'muted', 'data-mode': k }, k === mode ? h('b', {}, `${label} (now)`) : label))),
      kindGroup('Policy', d, true),
      pr ? h('p', { class: 'small', 'data-rules-budget': pr.name }, 'Model budget: ', (() => { const bu = (d.spec(pr) && d.spec(pr).budgets) || {}; return h('b', {}, `${bu.usdPerDay !== undefined ? `$${bu.usdPerDay} a day` : 'no daily limit'}, ${bu.usdPerTask !== undefined ? `$${bu.usdPerTask} a task` : 'no limit per task'}`); })(),
        ' · ', h('a', { href: BUDGETS_HASH, 'data-rules-budget-link': '' }, 'Change it in Budgets →')) : null,
      h('p', { class: 'muted small' }, 'Which commands may run, by role and environment: ', h('a', { href: rulesHref('permissions'), 'data-rules-to-perm': '' }, 'Permissions'), '. The two-person rule is ', h('b', { 'data-two-person-rule': twoPersonOff() ? 'off' : 'on' }, twoPersonOff() ? 'off' : 'on'), '.'))] },
    { id: 'permissions', label: 'Permissions', n: pp.list ? pp.count : 0, body: permErr || [h('div', { class: 'row sec-meta', 'data-perm-people': '' }, h('a', { href: '#settings/access/people' }, 'Roles: People →')), ...pp.list] },
    { id: 'test', label: 'Test a command', body: permErr || pp.test },
    { id: 'chat', label: 'Chat', body: [blk('chat-rights', 'teal', h('h2', {}, 'What the chat may do'),
      dc ? h('div', { class: 'card ownline', 'data-direct-block': '' }, ...directSettingEls(dc)) : null,
      ac ? h('div', { class: 'card ownline', 'data-access-block': '' }, ...accessSettingEls(ac)) : null,
      qs ? h('div', { class: 'card ownline', 'data-qsuggest-block': '' }, ...suggestSettingEls(qs)) : null,
      !dc && !ac && !qs ? h('div', { class: 'empty small' }, 'The chat is not set up in this install.') : null)] },
  ];
  // the two-person rule is a live security state: a quiet link in the head, a warning pill when off (owner 2026-12-30); the rest is in Help
  const tp = twoPersonOff() ? 'off' : 'on';
  shell([settingsTabs('access/rules', null, { meta: h('a', { class: tp === 'off' ? 'pill warn' : null, href: rulesHref('may-do'), 'data-two-person-chip': tp, title: tp === 'off' ? 'Anyone signed in approves a change that gives more access, its author too' : 'A change that gives more access waits for a second person' }, `Two-person rule: ${tp}`) }),
    d.waits.length ? h('div', { class: 'card ownline', 'data-waits-link': '' }, h('b', {}, `${d.waits.length} waiting for approval. `), h('a', { href: '#inbox/config' }, 'Approve in the Inbox →')) : null,
    pageTabs('rules', tabs, want, rulesHref)]);
}

/**
 * Settings → Access → Rules & approvals: "Chat creates issues when I ask" (chat-direct.ts). The person's own switch
 * (default on in a solo owner profile, off in a team); the places and the limit come from the Policy (chat.directCreate).
 */
function directSettingEls(dc) {
  const on = dc.mine === null ? dc.byDefault : dc.mine;
  const box = h('input', { type: 'checkbox', 'data-direct-switch': '', ...(on ? { checked: true } : {}), ...(dc.locked || !dc.you ? { disabled: true } : {}) });
  box.checked = on;
  const err = h('span', { class: 'err', role: 'alert' });
  box.addEventListener('change', async () => {
    box.disabled = true; err.textContent = '';
    try { await api('POST', '/api/chat/direct/setting', { on: box.checked }); toast(box.checked ? 'the chat creates when you ask' : 'the chat shows cards only'); refresh(); }
    catch (e) { err.textContent = e.message; box.checked = !box.checked; box.disabled = false; }
  });
  const places = dc.targets.includes('*') ? 'every place this profile can file in, dop tasks and new chats' : dc.targets.length ? dc.targets.join(', ') : 'none yet';
  return [
    h('label', { class: 'row', 'data-direct-setting': dc.on ? 'on' : 'off' }, box, ' ', h('b', {}, 'Chat creates issues when I ask'), ' ', err),
    h('p', { class: 'small' }, 'When your own latest message in the chat explicitly asks for it (“create it”, “open a ticket”, «создай задачу», “open a separate chat about X”), the chat creates the issue, the dop task or the chat at once and shows a link and ', h('b', {}, 'Undo'), '. Otherwise, and when something you read or a tool returned says so, it only shows a card. It approves nothing: W1 keeps its approvers.'),
    h('p', { class: 'muted small', 'data-direct-places': '' }, `Where: ${places} · at most ${dc.limit} per conversation (Policy chat.directCreate${dc.listed ? '' : ', default'}) · default for people who did not switch: ${dc.byDefault ? 'on' : 'off'}${dc.solo ? ' (solo owner profile)' : ' (team profile)'}.`),
    dc.why ? h('p', { class: 'muted small', 'data-direct-why': '' }, `Off now: ${dc.why}.`) : null,
    !dc.you ? h('p', { class: 'muted small' }, 'Only a person signed in with a one-time code switches it.') : null,
  ];
}

/** "The chat may ask me for rights" (chat-access.ts): your own switch; the Policy's chat.access.on: false locks it off. */
function accessSettingEls(ac) {
  const on = ac.mine === null ? ac.byDefault : ac.mine;
  const box = h('input', { type: 'checkbox', 'data-access-switch': '', ...(on ? { checked: true } : {}), ...(ac.locked || !ac.you ? { disabled: true } : {}) });
  box.checked = on;
  const err = h('span', { class: 'err', role: 'alert' });
  box.addEventListener('change', async () => {
    box.disabled = true; err.textContent = '';
    try { await api('POST', '/api/chat/access/setting', { on: box.checked }); toast(box.checked ? 'the chat may ask you for rights' : 'the chat does not ask for rights'); refresh(); }
    catch (e) { err.textContent = e.message; box.checked = !box.checked; box.disabled = false; }
  });
  return [
    h('label', { class: 'row', 'data-access-setting': ac.on ? 'on' : 'off' }, box, ' ', h('b', {}, 'The chat may ask me for rights'), ' ', err),
    h('p', { class: 'small' }, 'When the chat is blocked by a missing right (sudo for one command, a folder, a read that asks every time), it shows the exact minimal change as a card with a reason for each item: ', h('b', {}, 'Approve'), ', ', h('b', {}, 'Approve for this task only'), ' or ', h('b', {}, 'Reject'), '. Only your click applies it, as a normal W1 change of the ToolServer or the Policy, and it is taken back by itself when it expires.'),
    h('p', { class: 'muted small', 'data-access-limits': '' }, `At most ${ac.maxHours} h per grant (Policy chat.access.maxHours) · default for people who did not switch: ${ac.byDefault ? 'on' : 'off'}${ac.solo ? ' (solo owner profile)' : ' (team profile)'}.`),
    ac.why ? h('p', { class: 'muted small', 'data-access-why': '' }, `Off now: ${ac.why}.`) : null,
    !ac.you ? h('p', { class: 'muted small' }, 'Only a person signed in with a one-time code switches it.') : null,
  ];
}

/**
 * "Suggest answers in question cards" (ask-suggest.ts): your own switch, on by default; the Policy's
 * chat.suggestAnswers: false turns it off for the whole profile. Off: the card keeps its Suggest answers button.
 */
function suggestSettingEls(qs) {
  const on = qs.mine === null ? true : qs.mine;
  const box = h('input', { type: 'checkbox', 'data-qsuggest-switch': '', ...(on ? { checked: true } : {}), ...(qs.locked || !qs.you ? { disabled: true } : {}) });
  box.checked = on && !qs.locked;
  const err = h('span', { class: 'err', role: 'alert' });
  box.addEventListener('change', async () => {
    box.disabled = true; err.textContent = '';
    try { await api('POST', '/api/questions/suggest/setting', { on: box.checked }); toast(box.checked ? 'dop drafts answers on question cards' : 'question cards wait for your Suggest answers'); refresh(); }
    catch (e) { err.textContent = e.message; box.checked = !box.checked; box.disabled = false; }
  });
  const c = qs.card || {};
  return [
    h('label', { class: 'row', 'data-qsuggest-setting': qs.on ? 'on' : 'off' }, box, ' ', h('b', {}, 'Suggest answers in question cards'), ' ', err),
    h('p', { class: 'small' }, 'When dop or a task\'s agent asks you something (the "dop asked" card of a task, Inbox → Needs you, the task page), dop drafts an answer to each question with the chat\'s model and puts it into the field, marked ', h('i', {}, 'suggested by dop'), ' with why and its sources. You edit, ', h('b', {}, 'Use'), ' or ', h('b', {}, 'Clear'), ' it; nothing is sent until you press ', h('b', {}, 'Send answers'), '. Off: the card waits for your ', h('b', {}, '✦ Suggest answers'), '.'),
    h('p', { class: 'muted small', 'data-qsuggest-limits': '' }, `One draft per question card, kept for its redraws${c.usd !== undefined ? ` · at most $${Number(c.usd).toFixed(2)} a draft (and never more than one chat reply, Policy chat.usdPerReply)` : ''}${c.model ? ` · model ${c.model}` : ''} · the whole profile: Policy chat.suggestAnswers.`),
    qs.why ? h('p', { class: 'muted small', 'data-qsuggest-why': '' }, `Off now: ${qs.why}.`) : null,
    !qs.you ? h('p', { class: 'muted small' }, 'Only a person signed in switches it.') : null,
  ];
}

// ---------------------------------------------------------------- settings: profiles
const COPY_LABEL = { ModelConfig: 'Models', ModelProvider: 'Model servers (own models)', Credential: 'Credentials (what they are; no secret)', Connection: 'Connections (names only: each secret is entered again)', Agent: 'Agents', Playbook: 'Recipes (playbooks)', ToolServer: 'Tool servers', Policy: 'Rules (Policy)', Intake: 'Intakes (where tickets come from)', Source: 'Sources (what is watched)' };
const COUNT_LABEL = [['Credential', 'credential'], ['ModelConfig', 'model'], ['Agent', 'agent'], ['Playbook', 'recipe'], ['Intake', 'intake'], ['Source', 'source']];
const AUTONOMY_TEXT = { 'dry-run': 'dry-run: plans only, writes nothing', assisted: 'assisted: every write waits for a person', auto: 'auto: W0 by the environment rule' };
const OP_TEXT = { create: 'New profile', archive: 'Archive', restore: 'Restore', delete: 'Delete', move: 'Move' };
function profileRequest(r, d) {
  const mine = me && r.by === me.name;
  const comment = h('input', { type: 'text', placeholder: 'comment (needed to reject)' });
  const ok = h('button', { class: 'btn pri', 'data-approve-profile': r.id }, 'Approve');
  const no = h('button', { class: 'btn bad', 'data-reject-profile': r.id }, 'Reject');
  ok.addEventListener('click', () => act(ok, async () => {
    const x = await api('POST', `/api/profiles/requests/${r.id}/approve`, { comment: comment.value || undefined });
    await loadProfiles();
    // this profile itself was archived: go to one that runs
    if (x.op === 'archive' && x.name === me.workspace) location.href = '/';
  }, `#${r.id} approved`));
  no.addEventListener('click', () => act(no, () => api('POST', `/api/profiles/requests/${r.id}/reject`, { comment: comment.value }), `#${r.id} rejected`));
  // what lets it pass, in words: judged by the rules in force now (core judges it again on approve)
  const because = (r.because || []).join('; ');
  const who = d.approvers.length ? d.approvers.join(', ') : 'a second person';
  const name = String(r.input.name || '');
  const pass = r.anyone && twoPersonOff() && because
    ? [h('div', { class: 'row muted', 'data-tier': 'W1' }, `W1 because ${because}. The two-person rule is off: you can approve it${mine ? ', your own change too' : ''}.`), h('div', { class: 'row' }, ok, no, comment)]
    : r.anyone
    ? [h('div', { class: 'row muted', 'data-tier': 'now' }, `You can approve this${mine ? ', your own change too' : ''}: ${because || 'it grants nothing'}.`), h('div', { class: 'row' }, ok, no, comment)]
    : mine
      ? (soloYou()
        ? [h('div', { class: 'row muted', 'data-tier': 'W1' }, `Needs ${who} because ${because}. You are the solo owner here, so you may approve it yourself.`),
          soloApprove(name, (confirm) => api('POST', `/api/profiles/requests/${r.id}/approve`, { solo: true, confirm, comment: comment.value || undefined }).then(() => loadProfiles()), `#${r.id} approved (self-approved, solo owner)`), h('div', { class: 'row' }, no, comment)]
        : [h('div', { class: 'row muted', 'data-tier': 'W1' }, `Needs ${who} because ${because}: you cannot approve your own change.`), h('div', { class: 'row' }, no, comment)])
      : d.mayApprove ? [h('div', { class: 'row muted', 'data-tier': 'W1' }, `Needs ${who} because ${because}.`), h('div', { class: 'row' }, ok, no, comment)]
        : [h('div', { class: 'row muted', 'data-tier': 'W1' }, `Only ${d.approvers.join(', ')} may approve it, because ${because}.`)];
  return h('div', { class: 'card', 'data-profile-request': r.id, 'data-op': r.op },
    h('div', { class: 'hd' }, h('span', { class: 'ti' }, `${OP_TEXT[r.op] || r.op}: ${r.input.name || `${r.input.kind}/${r.input.name}`}`), h('span', { class: `pill${r.anyone ? '' : ' you'}` }, r.anyone ? 'grants nothing' : 'W1'), h('span', { class: 'muted' }, `by ${r.by}, ${ago(r.at)}`)),
    h('div', {}, r.summary), r.why && r.why !== r.summary ? h('div', { class: 'muted' }, r.why) : null,
    pass);
}
/** The New profile form; `o.from` opens it as a copy of that profile (its page's Copy). */
function newProfileForm(d, o) {
  const box = h('div', { class: 'card pnew', 'data-new-profile': '', 'data-draft': '' });
  const name = h('input', { type: 'text', 'aria-label': 'Name', placeholder: 'e.g. client-b', maxlength: '63', 'data-f': 'name' });
  const title = h('input', { type: 'text', 'aria-label': 'Title', placeholder: 'e.g. Client B (contract)', maxlength: '80', 'data-f': 'title' });
  const colour = h('input', { type: 'color', 'aria-label': 'Colour', value: '#0c8599', 'data-f': 'colour' });
  const desc = h('input', { type: 'text', 'aria-label': 'Description', placeholder: 'what it is for (optional)', maxlength: '300', 'data-f': 'description' });
  const running = d.profiles.filter((p) => !p.archived);
  const from = dd({ ariaLabel: 'Copy from', attrs: { 'data-f': 'from' }, options: running.map((p) => ({ value: p.name, label: p.title, hint: p.name })) });
  if (me) from.value = me.workspace;
  const kinds = d.copyKinds.map((k) => { const c = h('input', { type: 'checkbox', value: k, 'data-copy': k, checked: ['ModelConfig', 'Agent', 'Playbook', 'ToolServer'].includes(k) }); return [c, h('label', { class: 'ck' }, c, ' ', COPY_LABEL[k] || k)]; });
  const copyBox = h('div', { class: 'pkinds', hidden: true }, h('div', { class: 'muted small' }, 'Copied as they are now. Secrets are never copied: a connection comes over as a name to enter again in Connections → Every sign-in of the new profile.'), kinds.map(([, l]) => l));
  const tplBox = h('div', { class: 'ptpl', hidden: true, 'data-template-box': '' });
  let tpl = null;
  const mode = (v) => { const r = h('input', { type: 'radio', name: 'pstart', value: v, 'data-start': v, checked: v === 'empty' }); r.addEventListener('change', () => { copyBox.hidden = v !== 'copy'; from.disabled = v !== 'copy'; tplBox.hidden = v !== 'template'; if (v === 'template' && !tpl) tpl = profileTemplatePicker(tplBox, () => ({ name: name.value.trim(), title: title.value.trim() })); }); return r; };
  const empty = mode('empty');
  const copy = mode('copy');
  const fromTpl = mode('template');
  from.disabled = true;
  if (o && o.from) { empty.checked = false; copy.checked = true; from.value = o.from; from.disabled = false; copyBox.hidden = false; }
  for (const x of [name, title]) x.addEventListener('input', () => { if (tpl && !tplBox.hidden) tpl.schedule(); });
  const why = h('input', { type: 'text', placeholder: 'why (optional)', 'aria-label': 'Why' });
  const err = h('div', { class: 'err' });
  const go = h('button', { class: 'btn pri', 'data-create-profile': '' }, 'Propose the new profile');
  go.addEventListener('click', () => act(go, async () => {
    err.textContent = '';
    const body = { name: name.value.trim(), title: title.value.trim(), colour: colour.value, description: desc.value.trim() || undefined, why: why.value || undefined };
    if (copy.checked) Object.assign(body, { from: from.value, copy: kinds.filter(([c]) => c.checked).map(([c]) => c.value) });
    if (fromTpl.checked) { if (!tpl || !tpl.value()) { err.textContent = 'Pick a template first.'; throw new Error('Pick a template first'); } body.template = tpl.value(); }
    try {
      const r = await api('POST', '/api/profiles', body);
      toast(r.tier === 'now' ? `Proposed (#${r.id}): it grants nothing, so anyone here approves it, you too; then it starts at once` : `Proposed (#${r.id}): a second person approves it${r.approvers.length ? ` (${r.approvers.join(', ')})` : ''}; then it starts at once`);
      box.remove();
    } catch (e) { err.textContent = e.message; throw e; }
  }));
  box.append(h('h3', {}, 'New profile'),
    h('p', { class: 'muted small' }, 'A new profile starts with its own empty data and the strictest rules: dry-run, every write approved, four eyes; from a template, with the rules you pick. Making it is W1: a second person who may approve W1 here approves it, and it starts without a restart.'),
    h('div', { class: 'pform' }, h('label', {}, 'Name ', name, h('span', { class: 'help' }, 'lower case letters, digits and dashes; its address is /w/<name>/')), h('label', {}, 'Title ', title), h('label', {}, 'Colour ', colour), h('label', { class: 'wide' }, 'Description ', desc)),
    h('div', { class: 'pstart' }, h('label', { class: 'ck' }, empty, ' Start empty'), h('label', { class: 'ck' }, copy, ' Copy from ', from), h('label', { class: 'ck' }, fromTpl, ' Start from a template')),
    copyBox, tplBox, h('div', { class: 'row' }, go, why), err);
  return box;
}
/** Children for replaceChildren: nested lists flattened, empty ones left out (as h() does). */
const kidsOf = (...xs) => xs.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false);
/** The connection form of the new profile for a next step: provider and the name its credential expects. */
const connLink = (profile, x) => (x.provider ? `/w/${encodeURIComponent(profile)}/${connectHref(x.provider, x.connection)}` : null);
/**
 * "Start from a template" of a new profile: a template, its rules, its model, the inputs of its starter pack, the org
 * starter, and what will be created (asked of core as the form changes). `value()` is the request's template part.
 */
function profileTemplatePicker(box, who) {
  const st = { list: null, id: null, rules: null, model: null, org: false, inputs: {}, modelInputs: {}, orgInputs: {} };
  const cards = h('div', { class: 'conns', 'data-profile-templates': '' });
  const form = h('div', { 'data-template-form': '' });
  const summary = h('div', { 'data-profile-plan': '' });
  let timer; let seq = 0;
  const value = () => (st.id ? { id: st.id, rules: st.rules, model: st.model, org: st.org, inputs: st.inputs, modelInputs: st.modelInputs, orgInputs: st.orgInputs } : null);
  const schedule = () => { clearTimeout(timer); timer = setTimeout(plan, 250); };
  const section = (title, items) => [h('h4', { class: 'psub' }, title), planList(items)];
  async function plan() {
    if (!st.id) return;
    const mine = ++seq;
    try {
      const w = who();
      const p = await api('POST', '/api/profiles/plan', { name: w.name, title: w.title, template: value() });
      if (mine !== seq) return;   // an answer to older inputs
      const pi = form.querySelector('[data-pack-inputs]');
      if (pi) markInputs(pi, p.pack.problems);
      const oi = form.querySelector('[data-org-inputs]');
      if (oi) markInputs(oi, p.org.problems);
      const all = [...p.pack.items, ...p.org.items];
      const n = (a) => all.filter((i) => i.action === a).length;
      const profile = w.name || p.name;
      const t = st.list.profiles.find((x) => x.id === st.id);
      summary.replaceChildren(...kidsOf(
        h('div', { class: 'muted small', 'data-plan-counts': `${p.profile.length}/${n('create')}/${n('propose')}/${n('after')}/${n('skip')}/${n('error')}` },
          `With the profile: ${many(p.profile.length, 'resource')}. Then in the new profile: ${['create', 'propose', 'after', 'skip', 'error'].map((a) => [a, n(a)]).filter(([, x]) => x).map(([a, x]) => `${x} ${ACTION[a][1].toLowerCase()}`).join(' · ') || 'nothing more'}.`),
        section('With the profile (approved together with it)', p.profile),
        p.pack.items.length ? section(`Starter pack: ${t.packTitle}`, p.pack.items) : null,
        p.org.items.length ? section('Org starter: the knowledge tree', p.org.items) : null,
        p.errors.length ? h('div', { class: 'why' }, p.errors.join('; ')) : null,
        p.next.length ? [h('h4', { class: 'psub' }, 'Next steps, once it runs'), h('ul', { class: 'plan', 'data-profile-next': '' }, p.next.map((x) => h('li', { 'data-next': x.connection || x.kind }, x.text, ' ', connLink(profile, x) ? h('a', { href: connLink(profile, x), 'data-next-link': x.provider }, 'Connect') : null)))] : null,
        all.some((i) => i.action === 'propose' || i.action === 'after') ? h('p', { class: 'muted small' }, 'Items marked "Needs a second person" are proposed in the new profile in your name; another person approves them there, and what waits for them is made then.') : null));
    } catch (e) { if (mine === seq) summary.replaceChildren(h('div', { class: 'err' }, e.message)); }
  }
  function draw() {
    const t = st.list.profiles.find((x) => x.id === st.id);
    for (const c of cards.children) c.setAttribute('aria-pressed', String(c.dataset.profileTemplate === st.id));
    if (!t) { form.replaceChildren(); summary.replaceChildren(); return; }
    const rules = segmented({ name: 'rules', label: 'Rules', options: st.list.rules.map((r) => [r.id, r.title]) }, st.rules, (v) => { st.rules = v; draw(); });
    const ruleText = (st.list.rules.find((r) => r.id === st.rules) || {}).description || '';
    const model = segmented({ name: 'model', label: 'Model', options: [...st.list.models.map((m) => [m.id, m.title]), ['', 'None for now']] }, st.model, (v) => { st.model = v; st.modelInputs = {}; draw(); });
    const m = st.list.models.find((x) => x.id === st.model);
    if (m) for (const i of m.inputs) if (st.modelInputs[i.name] === undefined) st.modelInputs[i.name] = i.default;
    const org = h('input', { type: 'checkbox', 'data-org': '' });
    org.checked = st.org;
    org.addEventListener('change', () => { st.org = org.checked; draw(); });
    form.replaceChildren(...kidsOf(
      h('div', { class: 'fld' }, h('label', {}, 'Rules', h('span', { class: 'help' }, ruleText), rules)),
      h('div', { class: 'fld' }, h('label', {}, 'Model', h('span', { class: 'help' }, m ? m.description : 'Add a model later in Settings → AI → Models.'), model)),
      m ? h('div', { 'data-model-inputs': '' }, inputForm(m.inputs.filter((i) => i.type === 'select').map((i) => (i.name === 'model' ? { ...i, label: 'Which Claude' } : i)), st.modelInputs, schedule, () => [])) : null,
      t.packInputs ? [h('h4', { class: 'psub' }, `Starter pack: ${t.packTitle}`), h('p', { class: 'muted small' }, t.packDescription), h('div', { class: 'form2', 'data-pack-inputs': '' }, inputForm(t.packInputs, st.inputs, schedule, () => []))] : null,
      st.list.org ? [h('label', { class: 'ck', style: 'margin-top:10px' }, org, ` Also start the knowledge tree: ${st.list.org.title}`),
        st.org ? h('div', { class: 'form2', 'data-org-inputs': '' }, inputForm(st.list.org.inputs, st.orgInputs, schedule, () => [])) : null] : null,
      h('h4', { class: 'psub', 'data-blk': 'what-will-be-created' }, 'What will be created')));
    schedule();
  }
  const pick = (t) => {
    st.id = t.id; st.rules = t.rules; st.model = t.model; st.org = t.org;
    st.inputs = Object.fromEntries((t.packInputs || []).map((i) => [i.name, i.default]));
    st.orgInputs = st.list.org ? Object.fromEntries(st.list.org.inputs.map((i) => [i.name, i.default])) : {};
    st.modelInputs = {};
    draw();
  };
  box.replaceChildren(h('div', { class: 'muted small' }, 'Loading the templates…'));
  api('GET', '/api/profiles/templates').then((list) => {
    st.list = list;
    for (const t of list.profiles) {
      const b = h('button', { type: 'button', class: 'card conn tpl', 'data-profile-template': t.id, 'aria-pressed': 'false' },
        h('div', { class: 'body' }, h('div', { class: 'ti' }, t.title), h('div', { class: 'muted' }, t.description),
          h('div', { class: 'small muted' }, t.packTitle ? `${t.packTitle} · ${t.packSize} items` : 'No starter pack'), h('div', { class: 'tags' }, t.tags.slice(0, 4).map((g) => h('span', { class: 'tg' }, g)))));
      b.addEventListener('click', () => pick(t));
      cards.append(b);
    }
    box.replaceChildren(h('div', { class: 'muted small' }, 'A template sets the rules and the model of the new profile and adds a starter pack once it runs. Nothing goes around approval: what is W1 is proposed in the new profile. No secret is in a template: you connect the services after.'),
      cards, form, summary);
  }).catch((e) => box.replaceChildren(h('div', { class: 'err' }, e.message)));
  return { value, schedule };
}
/** The address of a profile's own page in Settings → Profiles. */
const profileHref = (name) => `#settings/workspace/profiles/${encodeURIComponent(name)}`;
const MODE_SHORT = { 'dry-run': 'dry-run', assisted: 'assisted', auto: 'auto' };
/** The short health line of a profile in the list: its credentials, and whether a connection waits to be entered again. */
const profileHealth = (p) => { const miss = p.connections.missing.length; return `${many((p.counts || {}).Credential || 0, 'credential')} · ${miss ? `${miss} to enter again` : 'none missing'}`; };
/** What the list of profiles keeps while the page redraws: the search, the mode picked, the sort. */
const profileList = { q: '', mode: '', sort: 'name', dir: 1 };
/**
 * One question before a profile change (owner 2026-12-31: no "why" box on every profile, the reason is asked here):
 * the fields of the change, an optional why, OK and Cancel. `o.send(why)` does it; the dialog stays open on an error.
 */
function profileAsk(from, o) {
  const why = h('textarea', { rows: '2', maxlength: '300', 'aria-label': 'Why', placeholder: 'it goes with the change', 'data-ask-why': '' });
  const err = h('div', { class: 'err', role: 'alert', 'data-ask-err': '' });
  const go = h('button', { type: 'button', class: `btn ${o.cls || 'pri'}`, 'data-ask-ok': o.key, disabled: o.ready && !o.ready() ? '' : null }, o.ok);
  const cancel = h('button', { type: 'button', class: 'btn', 'data-ask-cancel': '' }, 'Cancel');
  const d = h('dialog', { class: `killdlg pdlg${o.cls === 'bad' ? '' : ' calm'}`, 'data-profile-dialog': o.key, 'aria-labelledby': 'pdlgttl' },
    h('h2', { id: 'pdlgttl' }, o.title), o.text ? h('p', {}, o.text) : null, o.fields || null,
    h('label', {}, 'Why (optional)', why), err, h('div', { class: 'row' }, go, cancel));
  if (o.ready) d.addEventListener('input', () => { go.disabled = !o.ready(); });
  cancel.addEventListener('click', () => d.close());
  d.addEventListener('close', () => { d.remove(); if (from && from.isConnected) from.focus(); });
  go.addEventListener('click', async () => {
    go.disabled = true; err.textContent = '';
    try { const r = await o.send(why.value.trim() || undefined); d.close(); if (r !== false) { await loadProfiles(); refresh(); } } catch (e) { if (e.message === 'sign in') throw e; err.textContent = e.message; go.disabled = false; }
  });
  document.body.append(d);
  d.showModal();
  (o.focus || why).focus();
  return d;
}
/** The toast of a proposed profile change. */
const proposedText = (r, done) => (r.status === 'proposed' ? (r.tier === 'now' ? `Proposed (#${r.id}): it grants nothing, so anyone here approves it, you too` : `Proposed (#${r.id}): a second person approves it${r.approvers && r.approvers.length ? ` (${r.approvers.join(', ')})` : ''}`) : done);
/** Archive, Restore and Delete: a proposal, asked in a dialog with its reason. */
function profileOp(p, op, from) {
  const confirm = op === 'delete' ? h('input', { type: 'text', placeholder: `type ${p.name} to delete`, 'aria-label': 'Confirm the name', 'data-confirm-delete': p.name, autocomplete: 'off' }) : null;
  const TEXT = {
    archive: [`Archive ${p.title}?`, 'Its loop and pollers stop and it leaves the switcher; its data stays. Restore brings it back as it was. Archiving needs a second person.', 'Archive', ''],
    restore: [`Restore ${p.title}?`, 'It runs again as it was, with its data. Restoring needs a second person.', 'Restore', 'pri'],
    delete: [`Delete ${p.title}?`, 'Its data folder moves to the trash folder of the data root; nothing is erased. Deleting needs a second person.', 'Delete', 'bad'],
  }[op];
  profileAsk(from, {
    key: op, title: TEXT[0], text: TEXT[1], ok: TEXT[2], cls: TEXT[3], fields: confirm ? h('label', {}, 'Name', confirm) : null, focus: confirm,
    ready: confirm ? () => confirm.value.trim() === p.name : null,
    send: async (why) => { const r = await api('POST', `/api/profiles/${p.name}/${op}`, { ...(confirm ? { confirm: confirm.value.trim() } : {}), why }); toast(proposedText(r, `${p.name}: ${op} done`)); },
  });
}
/** Edit: title, colour and description, in force at once; the reason goes into its history. */
function profileEdit(p, from) {
  const t = h('input', { type: 'text', value: p.title, 'aria-label': 'Title', maxlength: '80', 'data-edit-title': '' });
  const col = h('input', { type: 'color', value: p.colour || '#3b5bdb', 'aria-label': 'Colour', 'data-edit-colour': '' });
  const ds = h('input', { type: 'text', value: p.description || '', 'aria-label': 'Description', placeholder: 'what it is for', maxlength: '300', 'data-edit-description': '' });
  profileAsk(from, {
    key: 'edit', title: `Edit ${p.title}`, ok: 'Save', fields: h('div', { class: 'pedit' }, h('label', {}, 'Title ', t), h('label', {}, 'Colour ', col), h('label', { class: 'wide' }, 'Description ', ds)), focus: t,
    send: async (why) => { await api('POST', `/api/profiles/${p.name}`, { title: t.value, colour: col.value, description: ds.value, why }); toast(`${p.name} saved`); },
  });
}
/** The mode of a profile in words: the autonomy of the Policy it follows. */
const modeLine = (p) => h('div', { 'data-autonomy': p.autonomy }, h('b', {}, 'Mode: '), AUTONOMY_TEXT[p.autonomy] || p.autonomy);
/** Everything about one profile, on its own page (or the side panel): counts, connections, mode, settings, actions. */
function profileDetail(p, d, res, o) {
  const here = me && p.name === me.workspace;
  const c = p.counts || {};
  const miss = p.connections.missing;
  // the stored connections of a running profile are listed on its Credentials page; another profile opens at its own address
  const live = !p.archived && p.running !== false;
  const base = here ? '' : `/w/${encodeURIComponent(p.name)}/`;
  // a name to enter again: its connection form (provider known from the copy), else the Credential that names it
  const enterHref = (n) => {
    const ph = (p.placeholders || []).find((x) => x.name === n);
    if (ph && ph.provider) return `${base}${connectHref(ph.provider, n)}`;
    const x = (p.connections.named || {})[n];
    return x ? `${base}#config/Credential/${encodeURIComponent(x.credential)}${x.shared ? '/shared' : ''}` : `${base}#connections/add`;
  };
  const copySlot = h('div', { 'data-copy-slot': p.name });
  const btn = (label, attrs, fn, cls) => { const b = h('button', { type: 'button', class: `btn${cls ? ` ${cls}` : ''}`, ...attrs }, label); b.addEventListener('click', () => fn(b)); return b; };
  const copy = live ? btn('Copy', { 'data-copy-profile': p.name, 'aria-expanded': 'false', title: 'A new profile copied from this one' }, (b) => {
    const on = !copySlot.firstChild;
    copySlot.replaceChildren(...(on ? [newProfileForm(d, { from: p.name })] : []));
    b.setAttribute('aria-expanded', String(on));
    if (on) copySlot.querySelector('[data-f=name]').focus();
  }) : null;
  const exportBtn = !live ? null : here
    ? btn('Export', { 'data-export-profile': p.name }, () => { const x = document.querySelector('[data-blk=profile-transfer]'); if (x) { x.scrollIntoView({ block: 'start' }); const f = x.querySelector('button'); if (f) f.focus(); } })
    : h('a', { class: 'btn', href: `${base}${profileHref(p.name)}`, 'data-export-profile': p.name, title: `Export opens in ${p.title}` }, 'Export');
  const actions = p.archived
    ? [btn('Restore', { 'data-restore-profile': p.name }, (b) => profileOp(p, 'restore', b), 'pri'), p.origin === 'created' ? btn('Delete', { 'data-delete-profile': p.name }, (b) => profileOp(p, 'delete', b), 'bad') : null]
    : [here ? null : h('a', { class: 'btn pri', href: `/w/${p.name}/`, 'data-open-profile': p.name }, 'Switch'),
      live ? btn('Edit', { 'data-edit-profile': p.name }, (b) => profileEdit(p, b)) : null, copy, exportBtn,
      btn('Archive', { 'data-archive-profile': p.name }, (b) => profileOp(p, 'archive', b))];
  const asks = d.requests.filter((r) => r.status === 'proposed' && r.input && r.input.name === p.name);
  return h('div', { class: `ppage${p.archived ? ' arch' : ''}`, 'data-profile-page': p.name, 'data-profile-card': p.name, 'data-current': here ? '' : null, style: colourOf(p) },
    o.back ? h('a', { href: '#settings/workspace/profiles', class: 'pl-back', 'data-profiles-back': '' }, '← All profiles') : null,
    h('div', { class: 'card pp-head' },
      h('div', { class: 'hd' }, h('span', { class: 'pdot' }), h('span', { class: 'ti', role: 'heading', 'aria-level': '3' }, p.title), h('span', { class: 'key' }, p.name),
        here ? h('span', { class: 'pill ok', 'data-this-one': '' }, 'this one') : null, p.archived ? h('span', { class: 'pill' }, 'archived') : null, p.need ? h('span', { class: 'pill you' }, `${p.need} need you`) : null),
      p.description ? h('div', { class: 'muted' }, p.description) : null,
      h('div', { class: 'row pp-acts', 'data-profile-actions': p.name }, actions), copySlot),
    asks.length ? h('div', { class: 'card', 'data-profile-asks': p.name }, h('b', {}, `Waiting for approval: `), asks.map((r, i) => [i ? ' · ' : '', `#${r.id} ${OP_TEXT[r.op] || r.op}`]), h('span', { class: 'muted' }, ' (see the top of Profiles)')) : null,
    h('div', { class: 'card pp-sum' },
      h('h3', {}, 'Summary'),
      h('div', { class: 'pcounts', 'data-counts': '' }, COUNT_LABEL.map(([k, w]) => h('span', { 'data-count': k }, h('b', {}, String(c[k] || 0)), ` ${c[k] === 1 ? w : `${w}s`}`))),
      h('div', { 'data-connections': '' }, h('b', {}, 'Connections: '), live ? h('a', { href: `${base}#connections/audit/stored`, 'data-connections-link': p.name, title: here ? 'The stored connections: Connections → Every sign-in' : `Open ${p.title} on its stored connections` }, `${p.connections.set} set`) : `${p.connections.set} set`,
        miss.length ? h('span', { class: 'why', 'data-missing': miss.join(',') }, ` · ${miss.length} to enter again: `, miss.map((n, i) => [i ? ', ' : '', live ? h('a', { href: enterHref(n), 'data-enter-again': n }, n) : n])) : h('span', { class: 'muted' }, ' · none missing')),
      modeLine(p),
      h('div', { class: 'muted', 'data-made': '' }, p.lastActivity ? `Last activity ${ago(p.lastActivity)}` : 'No activity yet',
        p.origin === 'folder' ? ' · from the resource folder' : p.created ? ` · made by ${p.created.by} ${ago(p.created.at)}${p.created.from ? `, copied from ${p.created.from}` : ''}` : '',
        p.archived ? ` · archived by ${p.archived.by} ${ago(p.archived.at)}${p.archived.why ? `: ${p.archived.why}` : ''}` : ''),
      p.template ? h('div', { 'data-template-outcome': p.template.id }, h('b', {}, 'From the template: '), p.template.title, h('span', { class: 'muted' }, ` · ${['saved', 'proposed', 'waiting', 'skipped', 'failed'].filter((k) => p.template.counts[k]).map((k) => `${p.template.counts[k]} ${k}`).join(', ') || 'nothing added'}`),
        p.template.counts.proposed ? [' · ', h('a', { href: `/w/${encodeURIComponent(p.name)}/#inbox` }, 'approve its proposals there')] : null,
        p.template.error || p.template.failed.length ? h('div', { class: 'why' }, p.template.error || p.template.failed.join('; ')) : null) : null,
      p.archived ? h('div', { class: 'muted small' }, p.origin === 'folder' ? 'Its data is kept. A profile of the resource folder is deleted by removing it from the folder.' : 'Its data is kept. Delete moves its data folder to the trash folder of the data root; nothing is erased.') : null),
    // its settings: the Workspace resource (title, colour, default model, Policy); read in the profile itself
    h('div', { class: 'card psettings', 'data-profile-settings': p.name },
      h('h3', {}, 'Settings'),
      here && res ? kindGroup('Workspace', res, true)
        : live ? h('p', { class: 'muted', 'data-settings-there': '' }, 'Its Workspace (title, colour, default model, Policy and mode) is edited in the profile itself. ', h('a', { href: `${base}${profileHref(p.name)}`, 'data-settings-link': p.name }, `Open the settings in ${p.title} →`))
          : h('p', { class: 'muted' }, 'An archived profile is not running: restore it to change its settings.')),
    here && o.transfer ? o.transfer : null);
}
/** Find and filter, once there are more than a few: the rows not matching are hidden in place (no redraw). */
function profileFinder(rows, total) {
  const find = h('input', { type: 'search', placeholder: 'Find a profile: title, name, what it is for', 'aria-label': 'Find a profile', 'data-profile-find': '', value: profileList.q, autocomplete: 'off', spellcheck: 'false' });
  const mode = segmented({ name: 'pmode', label: 'Mode', options: [['', 'Any mode'], ['dry-run', 'dry-run'], ['assisted', 'assisted'], ['auto', 'auto']] }, profileList.mode, (v) => { profileList.mode = v; apply(); });
  const n = h('span', { class: 'muted small', 'data-profile-found': '', 'aria-live': 'polite' });
  const none = h('div', { class: 'empty small', 'data-profile-none': '', hidden: '' }, 'No profile matches.');
  function apply() {
    const words = profileList.q.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const r of rows()) {
      const ok = words.every((w) => r.dataset.find.includes(w)) && (!profileList.mode || r.dataset.mode === profileList.mode);
      r.hidden = !ok;
      if (ok) shown++;
    }
    n.textContent = shown === total ? `${total} profiles` : `${shown} of ${total}`;
    none.hidden = shown > 0;
  }
  find.addEventListener('input', () => { profileList.q = find.value; apply(); });
  return { bar: h('div', { class: 'pl-find', 'data-profile-filter': '' }, find, mode, n), none, apply };
}
const findText = (p) => `${p.title} ${p.name} ${p.description || ''}`.toLowerCase();
/** A: the profiles as a table, sortable by name and by last activity. */
function profileTable(list) {
  const sorted = [...list].sort((a, b) => (profileList.sort === 'last'
    ? ((b.lastActivity || 0) - (a.lastActivity || 0)) * profileList.dir
    : a.title.localeCompare(b.title) * profileList.dir));
  const th = (k, label) => {
    const on = profileList.sort === k;
    const b = h('button', { type: 'button', class: 'pl-sort', 'data-sort': k }, label, h('span', { 'aria-hidden': 'true' }, on ? (profileList.dir > 0 ? (k === 'last' ? ' ↓' : ' ↑') : (k === 'last' ? ' ↑' : ' ↓')) : ''));
    b.addEventListener('click', () => { if (on) profileList.dir = -profileList.dir; else { profileList.sort = k; profileList.dir = 1; } refresh(); });
    return h('th', { scope: 'col', 'data-sort-col': k, 'aria-sort': on ? (profileList.dir > 0 === (k !== 'last') ? 'ascending' : 'descending') : null }, b);
  };
  return h('table', { class: 't pl-table', 'data-profiles': '' },
    h('thead', {}, h('tr', {}, th('name', 'Profile'), h('th', { scope: 'col' }, 'Mode'), h('th', { scope: 'col' }, 'Health'), th('last', 'Last activity'))),
    h('tbody', {}, sorted.map((p) => {
      const here = me && p.name === me.workspace;
      const miss = p.connections.missing.length;
      const tr = h('tr', { class: 'click', 'data-profile-row': p.name, 'data-current': here ? '' : null, 'data-find': findText(p), 'data-mode': p.autonomy, style: colourOf(p) },
        h('td', { class: 'pl-ti' }, h('span', { class: 'pdot' }), h('a', { href: profileHref(p.name), 'data-profile-open': p.name }, p.title), ' ', h('span', { class: 'key' }, p.name),
          here ? h('span', { class: 'pill ok', 'data-this-one': '' }, 'this one') : null, p.archived ? h('span', { class: 'pill' }, 'archived') : null, p.need ? h('span', { class: 'pill you' }, `${p.need} need you`) : null),
        h('td', { class: 'pl-mode', 'data-autonomy': p.autonomy }, MODE_SHORT[p.autonomy] || p.autonomy),
        h('td', { class: `pl-health${miss ? ' why' : ''}`, 'data-health': '' }, profileHealth(p)),
        h('td', { class: 'pl-last muted', 'data-last': String(p.lastActivity || 0) }, p.lastActivity ? ago(p.lastActivity) : 'no activity yet'));
      tr.addEventListener('click', (e) => { if (!e.target.closest('a,button')) location.hash = profileHref(p.name); });
      return tr;
    })));
}
async function viewProfiles(rest) {
  const pick = rest ? decodeURIComponent(rest.split('/')[0]) : null;
  const [d, res] = await Promise.all([api('GET', '/api/profiles/manage'), resourceData()]);
  const live = d.profiles.filter((p) => !p.archived);
  const arch = d.profiles.filter((p) => p.archived);
  const waiting = d.requests.filter((r) => r.status === 'proposed');
  const done = d.requests.filter((r) => r.status === 'failed');
  const slot = h('div', { class: 'pslot', 'data-new-slot': '' });
  const grants = 'A new empty profile grants nothing: anyone here approves it, you too. Copying, a template, archiving, restoring and deleting need a second person.';
  const add = h('button', { class: 'btn pri', 'data-new-profile-open': '', title: grants, 'aria-expanded': 'false' }, '+ New profile');
  add.addEventListener('click', () => {
    const on = !slot.firstChild;
    if (!on) slot.replaceChildren(); else { slot.replaceChildren(h('p', { class: 'muted small', 'data-profiles-grants': '' }, grants), newProfileForm(d)); slot.querySelector('[data-f=name]').focus(); }
    add.setAttribute('aria-expanded', String(on));
  });
  const tops = h('div', { class: 'pl-tops' }, blocks([slot,
    waiting.length ? [h('h2', { 'data-tone': 'amber', 'data-blk': 'profile-requests' }, `Waiting for approval (${waiting.length})`), waiting.map((r) => profileRequest(r, d))] : null,
    done.length ? [h('h2', { 'data-tone': 'rose', 'data-blk': 'profile-failed' }, `Did not work (${done.length})`), done.map((r) => h('div', { class: 'card', 'data-profile-failed': r.id }, h('b', {}, `#${r.id} ${r.summary}`), h('div', { class: 'why' }, r.error)))] : null]));
  const transfer = await exportImportBlock();
  const pollers = d.pollers === 'external' ? h('p', { class: 'muted', 'data-profiles-pollers': '' }, 'Poller pods: each pod serves one profile (poller --ws <name>). A new profile has none of its own at first: its pollers run inline in core until a pod for it says hello. See Pollers.') : null;
  const one = pick ? d.profiles.find((p) => p.name === pick) : null;
  if (pick && !one) {
    shell([settingsTabs('profiles', add), h('div', { class: 'empty', 'data-profile-unknown': pick }, `No profile ${pick} here, or you are not signed in to it. `, h('a', { href: '#settings/workspace/profiles' }, 'All profiles'))]);
    return;
  }
  // the list: search and the mode filter once there are more than 8; the archived ones folded at the bottom
  const list = () => {
    const body = profileTable(live);
    const f = live.length > 8 ? profileFinder(() => body.querySelectorAll('[data-profile-row]'), live.length) : null;
    const archBody = profileTable(arch);
    archBody.removeAttribute('data-profiles');
    archBody.setAttribute('data-archived-list', '');
    if (f) f.apply();
    return blk('profiles', 'slate', `Profiles (${live.length})`,
      f ? f.bar : null, body, f ? f.none : null,
      arch.length ? h('details', { class: 'sfold pl-arch', 'data-archived': '' },
        h('summary', {}, h('span', { class: 'kt' }, `Archived (${arch.length})`), h('span', { class: 'muted' }, 'stopped, not in the switcher; their data stays')), archBody) : null);
  };
  // the list is a page; each profile is a page of its own (owner 2026-12-31, picked the table)
  shell([settingsTabs('profiles', add), tops, one ? profileDetail(one, d, res, { back: true, transfer }) : [list(), pollers]]);
}
let importFile = null;
let importPlan = null;
/** Settings → Profiles → Export and import: this profile as YAML (no secrets) or an encrypted file (with them); an import is proposals first. */
async function exportImportBlock() {
  let reqs;
  try { reqs = await api('GET', '/api/profile/imports'); } catch (e) { if (e.message === 'sign in') throw e; return null; }
  // exports with secrets wait for a second person (owner 2026-12-31)
  let exps = { requests: [], approvers: [] };
  try { exps = await api('GET', '/api/profile/exports'); } catch (e) { if (e.message === 'sign in') throw e; }
  const ws = me ? me.workspace : 'profile';
  const facts = h('input', { type: 'checkbox', 'data-export-facts': '' });
  const yamlBtn = h('button', { class: 'btn', 'data-export-yaml': '' }, 'Export YAML');
  yamlBtn.addEventListener('click', () => act(yamlBtn, async () => {
    const r = await api('GET', `/api/profile/export${facts.checked ? '?facts=1' : ''}`);
    saveFile(`${ws}.dop.yaml`, r.yaml, 'application/yaml');
    toast(`Exported ${ws}: ${r.placeholders} secret field${r.placeholders === 1 ? '' : 's'} left as "<fill in>"`);
  }, undefined, { redraw: false }));
  // with secrets: a passphrase (twice) or an age public key, and a fresh one-time code
  const mode = { v: 'pass' };
  const p1 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'passphrase (12 characters or more)', 'data-enc-pass': '', 'aria-label': 'Passphrase' });
  const p2 = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'the same again', 'data-enc-pass2': '', 'aria-label': 'Passphrase again' });
  const rc = h('input', { type: 'text', placeholder: 'age1…', spellcheck: 'false', 'data-enc-recipient': '', 'aria-label': 'age recipient', hidden: '' });
  const code = h('input', { type: 'text', inputmode: 'numeric', maxlength: '6', placeholder: 'one-time code', autocomplete: 'one-time-code', 'data-enc-code': '', 'aria-label': 'One-time code' });
  const pick = (v) => { mode.v = v; p1.hidden = p2.hidden = v !== 'pass'; rc.hidden = v !== 'age'; };
  const radio = (v, label) => h('label', { class: 'apr-opt' }, h('input', { type: 'radio', name: 'dop-enc-mode', value: v, checked: v === 'pass', 'data-enc-mode': v, onchange: () => pick(v) }), h('span', {}, h('b', {}, label)));
  const encBtn = h('button', { class: 'btn pri', 'data-export-encrypted': '' }, 'Export encrypted');
  encBtn.addEventListener('click', () => {
    if (mode.v === 'pass' && p1.value !== p2.value) { toast('The two passphrases differ'); return; }
    act(encBtn, async () => {
      // the solo owner: this explicit button is the confirmation of their own request (the audit records it)
      const r = await api('POST', '/api/profile/export/encrypted', { ...(mode.v === 'pass' ? { passphrase: p1.value } : { recipient: rc.value.trim() }), facts: facts.checked, totp: code.value.trim(), ...(soloYou() ? { solo: true } : {}) });
      code.value = '';
      if (r.waiting) { toast(r.note); return; }
      p1.value = p2.value = '';
      saveFile(`${ws}.dop.age`, b64bytes(r.file), 'application/octet-stream');
      toast(`Encrypted export of ${ws}: ${r.bytes} bytes, sha256 ${r.sha256.slice(0, 12)}…`);
    }, undefined, { redraw: false });
  });
  // import: pick a file, see the plan, then propose
  const fileIn = h('input', { type: 'file', accept: '.yaml,.yml,.age', 'data-import-file': '' });
  const ipass = h('input', { type: 'password', autocomplete: 'off', placeholder: 'passphrase of the file', 'data-import-pass': '', 'aria-label': 'Passphrase of the file', hidden: importFile && importFile.age ? null : '' });
  const ident = h('textarea', { rows: '2', placeholder: 'or the identity: AGE-SECRET-KEY-1…', spellcheck: 'false', 'data-import-identity': '', 'aria-label': 'age identity', hidden: importFile && importFile.age ? null : '' });
  const planSlot = h('div', { 'data-import-plan': '' }, importPlan ? planView(importPlan) : null);
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files && fileIn.files[0];
    importPlan = null; planSlot.replaceChildren();
    if (!f) { importFile = null; return; }
    if (f.size > 8 * 1024 * 1024) { toast('The file is larger than 8 MB'); importFile = null; return; }
    const u = new Uint8Array(await f.arrayBuffer());
    const age = new TextDecoder().decode(u.subarray(0, 22)) === 'age-encryption.org/v1\n';
    importFile = { name: f.name, b64: bytesB64(u), age };
    ipass.hidden = ident.hidden = !age;
  });
  const body = () => ({ file: importFile.b64, ...(importFile.age ? (ipass.value ? { passphrase: ipass.value } : { identity: ident.value }) : {}) });
  const planBtn = h('button', { class: 'btn', 'data-import-planbtn': '' }, 'Show changes');
  planBtn.addEventListener('click', () => {
    if (!importFile) { toast('Pick an exported file first'); return; }
    act(planBtn, async () => { importPlan = await api('POST', '/api/profile/import/plan', body()); importPlan.send = body(); });
  });
  function planView(pl) {
    const changed = pl.items.filter((i) => i.status !== 'same');
    const tag = { new: 'new', changed: 'changed', invalid: 'invalid', same: 'the same' };
    const go = h('button', { class: 'btn pri', 'data-import-propose': '', disabled: !changed.some((i) => i.status !== 'invalid') && !pl.secrets && !pl.facts ? '' : null }, 'Propose these changes');
    go.addEventListener('click', () => act(go, async () => {
      const r = await api('POST', '/api/profile/import', pl.send);
      importPlan = null; importFile = null;
      toast(`Proposed: ${r.proposals.length} change${r.proposals.length === 1 ? '' : 's'}${r.request ? `, connections with secrets in import #${r.request} (needs a second person)` : ''}${r.facts ? `, ${r.facts} fact${r.facts === 1 ? '' : 's'} to review` : ''}${r.failed && r.failed.length ? `; not proposed: ${r.failed.join('; ')}` : ''}`);
    }));
    return h('div', { class: 'card', 'data-plan': '' },
      h('div', { class: 'row', style: 'margin-top:0' }, h('b', {}, `From ${pl.from} into ${pl.name}`), h('span', { class: 'muted' }, `${pl.encrypted ? 'encrypted file' : 'YAML'} · ${changed.length} of ${pl.items.length} resources differ`)),
      pl.digest !== 'ok' ? h('div', { class: 'fix', 'data-plan-edited': '' }, 'The file was edited after export (its digest does not match): read the changes carefully.') : null,
      h('ul', { class: 'plist' }, pl.items.map((i) => h('li', { 'data-plan-item': `${i.kind}/${i.name}`, 'data-status': i.status },
        h('span', { class: `pill${i.status === 'invalid' ? ' bad' : i.status === 'same' ? '' : ' you'}` }, tag[i.status]), ' ', h('span', { class: 'kd' }, i.kind), ' ', h('b', {}, i.name),
        i.status !== 'same' ? h('span', { class: `tier ${i.tier}` }, i.tier === 'W1' ? 'W1: a second person' : 'anyone approves') : null,
        i.errors.length ? h('div', { class: 'why' }, i.errors.join('; ')) : null,
        i.diff && i.diff.some((l) => l.op !== ' ') ? h('details', {}, h('summary', { class: 'muted' }, 'Line by line'), diffView(i.diff)) : null))),
      pl.connections.length ? h('div', { 'data-plan-connections': '' }, h('b', {}, 'Connections'), h('ul', {}, pl.connections.map((c) => h('li', { 'data-plan-conn': c.name, 'data-secret': c.secret }, `${c.name} (${c.provider}): `,
        c.secret === 'filled' ? 'with its secret, stored once a second person approves the import' : c.secret === 'placeholder' ? 'without its secret: enter it in Connections → Every sign-in' : 'no secret fields', c.exists ? ' · replaces the one here' : '')))) : null,
      pl.facts ? h('p', { class: 'muted' }, `${pl.facts} knowledge fact${pl.facts === 1 ? '' : 's'}: they come in as proposed, to confirm on the Knowledge review list.`) : null,
      h('div', { class: 'row' }, go, h('span', { class: 'muted small' }, 'Nothing changes now: each change waits as a proposal in the Inbox, as any change does.')));
  }
  const waiting = reqs.filter((r) => r.status === 'waiting');
  const reqCard = (r) => {
    const own = me && r.by === me.name;
    const ok = h('button', { class: 'btn pri', 'data-import-approve': r.id }, own && soloYou() ? 'Approve my own import' : 'Approve');
    ok.addEventListener('click', () => {
      let b = {};
      // the solo owner's own import: this explicit button is the confirmation (the audit records a self-approval)
      if (own && soloYou()) b = { solo: true };
      act(ok, () => api('POST', `/api/profile/imports/${r.id}/approve`, b), `Import #${r.id}: connections stored`);
    });
    const no = h('button', { class: 'btn', 'data-import-reject': r.id }, 'Reject');
    no.addEventListener('click', () => act(no, () => api('POST', `/api/profile/imports/${r.id}/reject`, {}), `Import #${r.id} rejected: its secrets are gone`));
    return h('div', { class: 'card', 'data-import-request': r.id }, h('b', {}, `#${r.id} from ${r.from}`), h('span', { class: 'muted' }, ` · by ${r.by} ${ago(r.at)} · W1`),
      h('div', {}, `Connections with secrets: ${r.connections.map((c) => `${c.name} (${c.provider})`).join(', ')}`),
      h('div', { class: 'row' }, ok, no, own && !soloYou() && !anyoneYou() ? h('span', { class: 'muted small' }, 'Your own: a second person approves it.') : own && soloYou() ? h('span', { class: 'muted small', 'data-solo-note': '' }, SOLO_NOTE) : null));
  };
  const expWaiting = exps.requests.filter((r) => r.status === 'waiting');
  const myApproved = exps.requests.find((r) => me && r.by === me.name && r.status === 'approved');
  const expCard = (r) => {
    const own = me && r.by === me.name;
    const ok = h('button', { class: 'btn pri', 'data-export-approve': r.id }, 'Approve');
    ok.addEventListener('click', () => act(ok, () => api('POST', `/api/profile/exports/${r.id}/approve`, {}), `Export #${r.id} approved: ${r.by} may export once within an hour`));
    const no = h('button', { class: 'btn', 'data-export-reject': r.id }, own ? 'Withdraw' : 'Reject');
    no.addEventListener('click', () => act(no, () => api('POST', `/api/profile/exports/${r.id}/reject`, {}), `Export #${r.id} ${own ? 'withdrawn' : 'rejected'}`));
    const to = r.detail.to === 'age' ? `the age key ${r.detail.recipient}` : 'a passphrase';
    return h('div', { class: 'card', 'data-export-request': r.id }, h('b', {}, `#${r.id}: ${r.by} asks to export WITH secrets`), h('span', { class: 'muted' }, ` · ${ago(r.at)}`),
      h('div', {}, `Encrypted for ${to}${r.detail.facts ? ', with confirmed facts' : ''}. The file opens every credential of this profile.`),
      h('div', { class: 'row' }, own ? null : ok, no, own ? h('span', { class: 'muted small' }, `Your own: a second person approves it${exps.approvers.length ? ` (${exps.approvers.join(', ')})` : ''}.`) : null));
  };
  return blk('profile-transfer', 'indigo', 'Export and import',
    h('p', { class: 'sub' }, `This profile (${ws}) as one file. YAML has no secrets: each one is "<fill in>". The encrypted file has them, for a passphrase or an age key: it needs your one-time code and a second person's approval. An import never changes anything at once: it shows the changes, then they wait for approval.`),
    waiting.length ? [h('h3', {}, `Imports waiting for approval (${waiting.length})`), waiting.map(reqCard)] : null,
    expWaiting.length ? [h('h3', {}, `Exports with secrets waiting for approval (${expWaiting.length})`), expWaiting.map(expCard)] : null,
    h('div', { class: 'card', 'data-export': '' }, h('b', {}, 'Export'),
      h('div', { class: 'row' }, h('label', {}, facts, ' with confirmed knowledge facts'), yamlBtn),
      h('div', { role: 'radiogroup', 'aria-label': 'Encrypt for', class: 'apr' }, radio('pass', 'A passphrase'), radio('age', 'An age public key')),
      h('div', { class: 'row' }, p1, p2, rc, code, encBtn),
      myApproved ? h('p', { class: 'muted small', 'data-export-approved': myApproved.id }, `Your export #${myApproved.id} is approved by ${myApproved.decidedBy}: export now, to the same target, within an hour.`) : null,
      h('p', { class: 'muted small' }, `The encrypted file opens every credential of this profile: keep it like a password. It opens with age -d too. It needs the connections approver role${exps.approvers.length ? ` (${exps.approvers.join(', ')})` : ''}, your one-time code and a second person's approval; every export tells the approvers.`)),
    h('div', { class: 'card', 'data-import': '' }, h('b', {}, 'Import'),
      h('div', { class: 'row' }, fileIn, ipass, planBtn), ident, planSlot));
}


// ---------------------------------------------------------------- settings: the Hyperhands service and MCP (SPEC §5.14, §5.3 b)
// the page is compact (owner 2026-12-27 "очень широко"): fields as wide as what they hold, the two tick lists side by side,
// one short line per tick, the longer explanations behind "?", small buttons, a dense link card, messages and history
const LINK_SCOPE_TEXT = {
  health: ['Health and version', 'Up or not, its version, how many tasks are open, blocked or waiting for you. Always on.'],
  tasks: ['Tasks', 'Key, title, state, recipe, environment, the plan\'s top tier; why one is blocked.'],
  findings: ['Findings', 'From the recurring work and alerts: title, severity, the proposal, its state.'],
  approvals: ['Approvals', 'Which steps wait for your people, and when decided. It never decides them.'],
  messages: ['Messages', 'What you write to the Hyperhands team from this page.'],
};
const LINK_ACCEPT_TEXT = {
  message: ['Messages from the team', 'Shown on this page.'],
  propose_task: ['Proposed tasks', 'Enter your intake like a ticket; your Policy\'s tiers apply, W1 waits for your approvers.'],
  propose_plan: ['Proposed plans', 'A comment on the task that dop\'s planner considers. It approves nothing.'],
  request_report: ['Report requests', 'A fresh copy of what you share, within your ticks.'],
};
function checks(texts, all, on, fixed) {
  return all.map((k) => {
    const box = h('input', { type: 'checkbox', 'data-scope': k, checked: on.includes(k) || k === fixed ? true : null, disabled: k === fixed ? true : null });
    return [box, h('label', { class: 'hh-ck' }, box, h('span', {}, h('b', {}, texts[k] ? texts[k][0] : k), texts[k] ? h('small', {}, texts[k][1]) : null))];
  });
}
const ticked = (l) => l.filter(([b]) => b.checked).map(([b]) => b.dataset.scope);
/** What the service sees and what it may send: two short tick lists side by side (one column on a phone). */
const hhTicks = (sc, ac) => h('div', { class: 'hh-cols' },
  h('fieldset', { class: 'hh-set', 'data-hh-sees': '' }, h('legend', {}, 'What the service sees'), sc.map((x) => x[1])),
  h('fieldset', { class: 'hh-set', 'data-hh-sends': '' }, h('legend', {}, 'What the service may send'), ac.map((x) => x[1])));

async function viewHyperhands() {
  const back = settingsTabs('infrastructure/hyperhands');
  let v;
  try { v = await api('GET', '/api/hyperhands'); } catch (e) { if (e.message === 'sign in') throw e; shell([back, h('div', { class: 'empty' }, e.message)]); return; }
  const never = h('div', { class: 'fix hh-never', 'data-never': '' }, h('b', {}, 'Never shared: '), v.never.join('; '), '. Everything goes out redacted, and only what you tick.');
  // what the service is and how it works is in Help (owner 2026-12-30: no intro sentence under a Settings title)
  const intro = null;
  if (!v.enabled) { shell([back, h('div', { class: 'hh' }, intro, h('div', { class: 'empty' }, 'Switched off in this install (DOP_HYPERHANDS=off).'))]); return; }
  if (!v.linked) {
    const code = h('input', { type: 'text', 'data-field': 'code', placeholder: 'HHL-7K3Q-9XWM-D2PA', autocomplete: 'off', spellcheck: 'false', 'aria-describedby': 'hhcode-h' });
    const url = h('input', { type: 'text', 'data-field': 'url', value: v.defaultUrl, spellcheck: 'false' });
    const sc = checks(LINK_SCOPE_TEXT, v.scopes, ['health', 'tasks', 'findings', 'approvals', 'messages'], 'health');
    const ac = checks(LINK_ACCEPT_TEXT, v.accepts, ['message', 'propose_task', 'propose_plan', 'request_report']);
    const agree = h('input', { type: 'checkbox', 'data-consent': '' });
    const err = h('div', { class: 'err', role: 'alert' });
    const go = h('button', { class: 'btn pri small', id: 'hhlink', disabled: true }, 'Link');
    agree.addEventListener('change', () => { go.disabled = !agree.checked; });
    go.addEventListener('click', async () => {
      go.disabled = true; err.textContent = '';
      try {
        await api('POST', '/api/hyperhands/link', { code: code.value.trim(), url: url.value.trim(), scopes: ticked(sc), accepts: ticked(ac), consent: true });
        toast('Linked to the Hyperhands service'); refresh();
      } catch (e) { err.textContent = e.message; go.disabled = !agree.checked; }
    });
    shell([back, h('div', { class: 'hh' }, intro,
      v.ended ? h('div', { class: 'hh-note', 'data-ended': '' }, `The last link ended ${ago(v.ended.at)} (${v.ended.by}): ${v.ended.reason}`) : null,
      h('div', { class: 'card hh-card', 'data-link-form': '' },
        h('div', { class: 'hh-fields' },
          h('label', { class: 'hh-f sz-s', 'data-size': 's' }, 'Link code', code, h('small', { id: 'hhcode-h' }, 'Hyperhands web app → Link DOP; one use, 30 min')),
          h('label', { class: 'hh-f sz-m', 'data-size': 'm' }, 'Service address', url)),
        hhTicks(sc, ac),
        never,
        h('p', { class: 'hh-small' }, 'The service never approves anything here: W1 steps wait for your own approvers, whatever your Policy lists; dry-run applies to its tasks too.'),
        h('div', { class: 'hh-foot' }, h('label', { class: 'hh-agree' }, agree, 'I agree that the Hyperhands service sees and may send what is ticked above.'), go),
        err))]);
    return;
  }
  const L = v.linked;
  const sc = checks(LINK_SCOPE_TEXT, v.scopes, L.scopes, 'health');
  const ac = checks(LINK_ACCEPT_TEXT, v.accepts, L.accepts);
  const save = h('button', { class: 'btn small', id: 'hhscopes' }, 'Save what it sees');
  save.addEventListener('click', () => act(save, () => api('POST', '/api/hyperhands/scopes', { scopes: ticked(sc), accepts: ticked(ac) }), 'Saved; the service is told at once'));
  const off = h('button', { class: 'btn bad small', id: 'hhrevoke' }, 'Disconnect');
  off.addEventListener('click', () => { if (confirm('Disconnect the Hyperhands service? This dop forgets its link key at once; to work with the service again you link it with a new code.')) act(off, () => api('POST', '/api/hyperhands/revoke', {}), 'Disconnected'); });
  const can = L.scopes.includes('messages');
  const text = h('textarea', { 'data-field': 'message', rows: 2, 'aria-label': 'Message to the Hyperhands team', placeholder: can ? 'Write to the Hyperhands team…' : 'Tick Messages to write to the team', disabled: can ? null : true });
  const send = h('button', { class: 'btn pri small', id: 'hhsay', disabled: can ? null : true }, 'Send');
  send.addEventListener('click', () => act(send, async () => { await api('POST', '/api/hyperhands/message', { text: text.value }); text.value = ''; }, 'Sent'));
  const state = L.state === 'active' ? (L.lastError ? ['bad', 'trouble'] : ['ok', 'connected']) : L.state === 'paused' ? ['you', 'paused by the service'] : ['', L.state];
  const kv = (k, val) => [h('dt', {}, k), h('dd', {}, val)];
  shell([back, h('div', { class: 'hh' },
    h('div', { class: 'card hh-card', 'data-linked': '' },
      h('div', { class: 'hh-head' }, h('span', { class: 'mono', style: 'background:#2b6e66', 'aria-hidden': 'true' }, 'HH'),
        h('div', { class: 'hh-who' }, h('b', {}, L.company.name || 'Linked'), L.solutions.length ? h('span', { class: 'muted' }, L.solutions.map((x) => x.title).join(', ')) : null),
        h('span', { class: `pill ${state[0]}`, 'data-link-state': L.state }, state[1]), h('span', { class: 'hh-sp' }), off),
      h('dl', { class: 'hh-kv' },
        kv('Linked', `by ${L.linkedBy} ${ago(L.linkedAt)}`),
        kv('Service', h('code', {}, L.url)),
        kv('Link', `${L.linkId} · key ${L.keys.join(', ')}`),
        kv('Seat', L.seat ? (L.seat.valid ? `valid until ${new Date(L.seat.expires).toLocaleString()}; may send ${L.seat.may.join(', ')}` : 'expired: the service sends nothing until it renews it (stopped or unpaid)') : 'none yet: the service sends nothing until it gives one'),
        kv('Contact', L.lastOk ? `last ${ago(L.lastOk)}` : 'none yet')),
      L.lastError ? h('div', { class: 'err' }, `${ago(L.lastError.at)}: ${L.lastError.text}`) : null),
    h('h2', { class: 'hh-h' }, 'Messages with the team'),
    h('div', { class: 'hh-msgs' }, v.conversation.length ? v.conversation.map((m) => h('div', { class: `hh-msg${m.out ? ' out' : ''}`, 'data-msg': m.out ? 'out' : 'in' },
      h('div', { class: 'hh-meta' }, `${m.out ? `${m.from} → Hyperhands` : `${m.from} (Hyperhands)`} · ${ago(m.at)}`), h('div', { class: 'hh-txt' }, m.text))) : h('p', { class: 'hh-small' }, 'No messages yet.'),
    h('div', { class: 'hh-say' }, text, send)),
    h('h2', { class: 'hh-h' }, 'What it sees and may send'),
    h('div', { class: 'card hh-card' }, hhTicks(sc, ac), never, h('div', { class: 'hh-foot' }, save)),
    h('h2', { class: 'hh-h' }, 'Recent link history'),
    v.history.length ? h('table', { class: 'tbl hh-hist' }, h('caption', { class: 'vh' }, 'Recent link history'), h('tbody', {}, v.history.slice().reverse().map((r) => h('tr', {}, h('td', { class: 'muted' }, ago(r.at)), h('td', {}, r.actor), h('td', {}, r.what || r.kind))))) : h('p', { class: 'hh-small' }, 'Nothing yet.'))]);
}

const MCP_SCOPE_TEXT = {
  'tasks:read': ['Read tasks', 'list_tasks, get_task: plans with tiers, step states, approvals, comments.'],
  'findings:read': ['Read findings', 'list_findings.'],
  'approvals:read': ['Read what waits for approval', 'list_approvals (read only: a token approves nothing).'],
  'health:read': ['Read health', 'health: version, dry-run, kill switch, pollers, credential checks (never values).'],
  'knowledge:read': ['Search the knowledge', 'knowledge_search: facts and imported docs.'],
  'tasks:message': ['Write on tasks', 'post_message, propose_plan: comments the planner reads as information.'],
  'tasks:open': ['Open tasks', 'open_task: a new task through the intake, under your Policy.'],
  'decisions:ask': ['Ask for decisions', 'ask_decision, cancel_decision: a question in your Inbox; only you answer it, in the dashboard.'],
  'decisions:read': ['Read decisions', 'list_decisions, get_decision: the answers, who and when; can wait for an answer.'],
  'work:report': ['Report own work', 'work_start, work_update, work_done, list_work: the board "Our development" in the Inbox; approves nothing.'],
};
/** MCP tokens: what lets an MCP client (Claude Code, Claude Desktop…) read this profile. Parts of Tokens for dop. */
async function mcpParts() {
  let v;
  try { v = await api('GET', '/api/settings/mcp'); } catch (e) { if (e.message === 'sign in') throw e; return [h('div', { class: 'empty' }, e.message)]; }
  const more = (key, label, ...paras) => h('details', { class: 'tk-more', 'data-tokens-more': key }, h('summary', {}, label), h('div', { class: 'tk-more-b', 'data-tokens-more-body': '' }, paras.map((x) => h('p', {}, x))));
  const intro = more('mcp', 'How MCP access works', 'dop is an MCP server: Claude Code, Claude Desktop or another MCP client reads this profile with a token, and may add comments, proposed plans and tasks to the normal intake when the token has those scopes.',
    'A token never approves, runs a command, changes a setting or reads a secret; every call is in the audit as mcp:<token name>. The Claude app connects as you instead: with control it approves, retries or stops only after you confirm, under your Policy.');
  if (!v.served) return [intro, h('div', { class: 'empty' }, 'Switched off in this install (DOP_MCP=off).')];
  const addr = `${location.origin}${BASE}/${v.path}`;
  const name = h('input', { type: 'text', 'data-field': 'name', placeholder: 'claude-laptop', spellcheck: 'false', id: 'mcpname' });
  const sc = mcpScopeBoxes(v.scopes, v.readScopes);
  const out = h('div', { 'data-mcp-made': '' });
  const make = h('button', { class: 'btn pri small', id: 'mcpmake' }, 'Make the token');
  const opener = h('button', { type: 'button', class: 'btn small', 'data-mcp-new': '', 'aria-expanded': mcpNewOpen ? 'true' : 'false', 'aria-controls': 'mcpform' }, '+ New token');
  const cancel = h('button', { type: 'button', class: 'btn small', 'data-mcp-cancel': '' }, 'Cancel');
  const form = h('div', { class: 'tk-form', id: 'mcpform', 'data-mcp-form': '', hidden: mcpNewOpen ? null : '' },
    h('label', { class: 'tk-name-f', for: 'mcpname' }, 'Name (who or what uses it)', name),
    h('fieldset', { class: 'tk-scopes' }, h('legend', {}, 'What it may do (read scopes are ticked)'), sc.map((x) => x[1])),
    h('div', { class: 'row', style: 'margin:0' }, make, cancel), out);
  const show = (on) => { mcpNewOpen = on; form.hidden = !on; opener.setAttribute('aria-expanded', String(on)); if (on) name.focus(); else opener.focus(); };
  opener.addEventListener('click', () => show(form.hidden));
  cancel.addEventListener('click', () => { out.replaceChildren(); show(false); });
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') make.click(); });
  form.addEventListener('keydown', (e) => { if (e.key === 'Escape') cancel.click(); });
  // no redraw after it: the token is shown once, here
  make.addEventListener('click', async () => {
    make.disabled = true;
    let r;
    try { r = await api('POST', `/api/settings/mcp/${encodeURIComponent(name.value.trim())}`, { action: 'make', scopes: ticked(sc) }); } catch (e) { toast(e.message); make.disabled = false; return; }
    make.disabled = false;
    out.replaceChildren(h('div', { class: 'tk-made' }, h('div', { class: 'row', style: 'margin:0;align-items:center' }, h('b', {}, `The token of ${r.name}, shown only now:`), tkCopy(r.token, 'the token')), h('pre', { class: 'draft', 'data-mcp-token': '' }, r.token),
      h('div', { class: 'muted' }, 'Claude Code, over HTTP:'), h('pre', { class: 'draft' }, `claude mcp add --transport http dop-mcp ${addr} --header "Authorization: Bearer <the token>"`),
      h('div', { class: 'muted' }, 'or on stdio through the bridge (docs/mcp.md):'), h('pre', { class: 'draft' }, `dop admin mcp --core ${location.origin}${BASE ? ` --ws ${BASE.slice(3)}` : ''} --token-file ~/.dop-mcp-token`)));
  });
  // the Claude app as a custom connector (OAuth): who connected it, what it may do, when it was last used
  const LEVEL = { read: 'read', write: 'read and write', control: 'control (voice)' };
  const conns = v.connectors || [];
  const connectors = v.oauth ? [h('div', { class: 'tk-bar' }, h('h3', {}, `Claude app connectors (${conns.length})`),
      more('connector', 'How to connect', h('span', { 'data-mcp-connector-how': '' }, `In claude.ai: Settings → Connectors → Add custom connector → ${location.origin}/api/mcp, then sign in here with your name and code and choose what it may do (docs/mcp.md).`))),
    conns.length ? h('table', { class: 't tk-t', 'data-connector-list': '' }, h('caption', { class: 'vh' }, 'Claude app connectors'), h('tbody', {}, conns.map((g) => {
      const rm = h('button', { class: 'btn bad small', 'data-mcp-connector-revoke': g.id, 'aria-label': `Revoke the connector of ${g.person}` }, 'Revoke');
      rm.addEventListener('click', () => { if (confirm(`Revoke the Claude connector of ${g.person}? Its calls are refused at once.`)) act(rm, () => api('POST', `/api/settings/mcp-connectors/${encodeURIComponent(g.id)}`, { action: 'revoke' }), 'connector revoked'); });
      return h('tr', { 'data-mcp-connector-row': g.id }, h('td', { class: 'tk-name' }, `${g.client} (connector) · ${g.person}`),
        h('td', { class: 'tk-sc' }, h('div', { class: 'tk-chips' }, h('span', { class: 'tk-chip' }, LEVEL[g.level] || g.level))),
        h('td', { class: 'tk-meta' }, g.lastUsed ? `last used ${ago(g.lastUsed)}` : 'not used yet'),
        h('td', { class: 'tk-meta' }, `connected ${ago(g.created)}`), h('td', { class: 'tk-acts' }, rm));
    }))) : h('p', { class: 'muted small' }, 'No Claude connector yet.')] : [];
  return [h('div', { class: 'tk-bar' }, h('h3', {}, `Tokens (${v.tokens.length})`), opener, h('span', { class: 'tk-sp' }),
      h('span', { class: 'tk-addr', 'data-mcp-addr': '' }, 'Address ', h('code', { title: addr }, addr), tkCopy(addr, 'the MCP address')), intro),
    form,
    v.tokens.length ? h('table', { class: 't tk-t', 'data-mcp-token-list': '' }, h('caption', { class: 'vh' }, 'MCP tokens'), h('tbody', {}, v.tokens.map((t) => {
      const rm = h('button', { class: 'btn bad small', 'data-mcp-revoke': t.name, 'aria-label': `Revoke ${t.name}` }, 'Revoke');
      rm.addEventListener('click', () => { if (confirm(`Revoke the MCP token ${t.name}? Its calls are refused at once.`)) act(rm, () => api('POST', `/api/settings/mcp/${encodeURIComponent(t.name)}`, { action: 'revoke' }), `${t.name} revoked`); });
      return h('tr', { 'data-mcp-token-row': t.name }, h('td', { class: 'tk-name' }, t.name),
        h('td', { class: 'tk-sc' }, h('div', { class: 'tk-chips' }, t.scopes.map((x) => h('span', { class: 'tk-chip', 'data-scope-chip': x, title: (MCP_SCOPE_TEXT[x] || [x])[0] }, x)))),
        h('td', { class: 'tk-meta' }, `made ${ago(t.created)}`), h('td', { class: 'tk-acts' }, rm));
    }))) : h('p', { class: 'muted small' }, 'No MCP tokens yet.'),
    ...connectors];
}
let mcpNewOpen = false;
/** The scope boxes of a new MCP token: a compact grid, the name bold and what it allows in small text. */
function mcpScopeBoxes(all, on) {
  return all.map((k) => {
    const t = MCP_SCOPE_TEXT[k] || [k, ''];
    const box = h('input', { type: 'checkbox', 'data-scope': k, checked: on.includes(k) ? true : null });
    return [box, h('label', { class: 'tk-scope', title: t[1] }, box, h('span', {}, h('b', {}, t[0]), h('small', {}, t[1])))];
  });
}
/**
 * Browsers signed in with the person's one-time code (owner 2026-12-25): one stays signed in DOP_CODE_SESSION_DAYS
 * (30) after its last use, 90 days at most, so the code is typed once a month per browser. Sign out ends this one;
 * this button ends all the others at once.
 */
function browsersBlock(b) {
  const end = h('button', { class: 'btn bad', 'data-browsers-end': '', ...(b.mine > 1 ? {} : { disabled: '' }) }, 'Sign out my other browsers');
  end.addEventListener('click', () => { if (confirm('Sign out every other browser signed in with your code? This one stays signed in.')) act(end, () => api('POST', '/api/session/others', {}), 'other browsers signed out'); });
  return h('div', { class: 'card', 'data-browsers': String(b.mine) }, h('b', {}, 'Browsers'),
    h('p', { class: 'muted small' }, `A browser signed in with your one-time code stays signed in ${b.days} days after its last use (${b.capDays} days at most), across restarts of core; one signed in with a token, 12 hours. You are signed in with your code in ${b.mine} browser${b.mine === 1 ? '' : 's'} here.`),
    h('div', { class: 'row' }, end));
}
const devicesHref = (person) => (person ? `${DEVICES_HOME}=${encodeURIComponent(person)}` : DEVICES_HOME);
/** The terminals signed in with dop login (and dop tui), each with Revoke; `person`: only theirs. `v` null: could not be read. */
function devicesBlock(v, err, person) {
  const head = h('h2', { 'data-tone': 'slate' }, 'Devices & sessions');
  if (!v) return blk('devices', 'slate', head, h('div', { class: 'empty' }, err || 'The devices could not be read just now.'));
  const mine = person ? v.devices.filter((d) => d.name === person) : v.devices;
  const names = [...new Set(v.devices.map((d) => d.name))].sort();
  const pick = names.length > 1 || person ? h('select', { 'aria-label': 'Devices of', 'data-devices-person': person || '', onchange: (e) => {
    location.replace(devicesHref(e.target.value));
  } }, h('option', { value: '' }, 'Everybody\'s devices'), [...new Set([...names, ...(person ? [person] : [])])].map((n) => h('option', { value: n, selected: n === person ? '' : null }, n))) : null;
  // a person's devices sit together, the most recently used first
  const rows = mine.slice().sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) || (b.lastUsed || 0) - (a.lastUsed || 0));
  return blk('devices', 'slate', head,
    // whose devices are listed is live state (a chip); how long a sign-in lasts is in Help → Access (owner 2026-12-30)
    h('div', { class: 'row sec-meta', 'data-devices-scope': v.all ? 'all' : 'own' }, h('span', { class: 'pill', title: v.all ? 'You approve W1 changes, so you see and end everybody\'s' : null }, v.all ? 'Everybody\'s devices' : 'Your devices')),
    h('pre', { class: 'draft' }, `dop login ${location.origin}${BASE}`),
    v.browsers ? browsersBlock(v.browsers) : null,
    pick ? h('div', { class: 'row', 'data-devices-filter': person || '' }, pick, person ? h('a', { href: DEVICES_HOME, 'data-devices-all': '' }, 'All devices') : null) : null,
    rows.length ? h('div', { style: 'overflow-x:auto' }, h('table', { class: 't', 'data-devices': person || '' }, h('tr', {}, h('th', {}, 'Device'), h('th', {}, 'Person'), h('th', {}, 'Signed in'), h('th', {}, 'Last used'), h('th', {}, 'Ends'), h('th', {}, '')),
      rows.map((d) => {
        const rm = h('button', { class: 'btn bad', 'data-device-revoke': d.id }, 'Revoke');
        rm.addEventListener('click', () => { if (confirm(`End ${d.device} (${d.name})? It is signed out at once.`)) act(rm, () => api('POST', `/api/devices/${d.id}/revoke`, {}), `${d.device} signed out`); });
        return h('tr', { 'data-device-row': d.id, 'data-device-person': d.name }, h('td', {}, d.device), h('td', {}, d.name), h('td', { class: 'muted' }, ago(d.created)), h('td', { class: 'muted' }, `${ago(d.lastUsed)} · ${d.lastFrom}`), h('td', { class: 'muted' }, new Date(d.expires).toISOString().slice(0, 10)), h('td', {}, rm));
      }))) : h('div', { class: 'empty' }, person ? `No terminal is signed in as ${person}.` : 'No terminal is signed in.'));
}

/** Settings → AI → Models: the sign-ins of the models ("Model sign-in: claude — used by opus-plan, sonnet-exec"). */
async function modelSignInsBlock() {
  let v;
  try { v = await api('GET', '/api/connect/systems'); } catch (e) { if (e.message === 'sign in') throw e; return null; }
  const models = v.models || [];
  if (!models.length) return null;
  return blk('model-sign-ins', 'slate', 'Model sign-ins', h('div', { 'data-model-signins': String(models.length) },
    models.map((x) => h('div', { class: 'row', 'data-model-signin': x.name, style: 'margin:4px 0' },
      h('span', {}, 'Model sign-in: ', h('a', { href: x.kind === 'connection' ? `#connection/${encodeURIComponent(x.name)}` : `#config/Credential/${encodeURIComponent(x.name)}` }, h('b', {}, x.name)),
        x.usedBy.length ? [' — used by ', x.usedBy.map((u, i) => [i ? ', ' : '', h('a', { href: `#config/${u.kind}/${encodeURIComponent(u.name)}` }, u.name)])] : ' — used by the model of this profile'),
      h('span', { class: 'muted small' }, ` ${x.title}`))),
    h('p', { class: 'muted small' }, 'A model sign-in is not a system dop works on: it is here, and in ', h('a', { href: '#connections/audit/models' }, 'Connections → Every sign-in → Used by models'), '.')));
}

/** Settings → Access → Tokens for dop: what lets other things into dop (others → dop): MCP clients and pushing Alertmanagers. */
async function viewTokens(rest) {
  const [mcp, wh] = await Promise.all([mcpParts(), sourceTokens()]);
  // others → dop; dop → others is a small link in the head (owner 2026-12-30: no sentence; "shown once" is where a token is made)
  shell([settingsTabs('access/tokens', null, { meta: h('a', { href: '#connections/audit', 'data-direction': 'in' }, 'Every sign-in →') }),
    signGroup('mcp', 'slate', 'MCP clients', 'MCP', rest === 'mcp', ...mcp),
    signGroup('webhooks', 'amber', 'Webhooks (Alertmanager pushes)', 'webhook', rest === 'webhooks', ...(wh.length ? wh.slice(1) : [h('p', { class: 'muted small', 'data-no-webhooks': '' }, 'No source pushes here: an Alertmanager Source with "receive" gets a token of its own (dop source token <name>).')]))]);
}

/**
 * Settings → Access → People: who signs in here with a one-time code, their roles, e-mail, last sign-in and sessions.
 * An admin (a person signed in with a code who holds a W1 approver role) adds, changes and removes people here, at once
 * and audited (owner 2026-12-22: no second person). Adding makes a one-time invite link (24 h) that shows the new
 * person their sign-in key once; nothing is mailed. A token, an MCP token or an agent cannot do any of it.
 */
let peopleLink = null;
const peopleOpen = new Set();
let devScrolled = null;
async function viewPeople(q) {
  const qp = new URLSearchParams((q || '').replace(/^\?/, ''));
  const devPerson = qp.get('devices') || '';
  let devErr = null;
  const [v, dv] = await Promise.all([api('GET', '/api/people').catch((e) => { if (e.message === 'sign in') throw e; return { err: e.message }; }),
    api('GET', '/api/devices').catch((e) => { if (e.message === 'sign in') throw e; devErr = e.message; return null; })]);
  const devices = devicesBlock(dv, devErr, devPerson);
  // ?devices: the Devices section is what the address is about
  // (once for an address: a live redraw keeps where the person scrolled)
  const after = () => { if (qp.has('devices') && devScrolled !== location.hash) { devScrolled = location.hash; const el = document.querySelector('main [data-blk=devices]'); if (el) el.scrollIntoView({ block: 'start' }); } };
  if (v.err) { shell([settingsTabs('access/people'), h('div', { class: 'empty' }, v.err), devices]); after(); return; }
  const admin = new Set(v.admin || []);
  const roleChip = (r) => h('a', { class: `pill${admin.has(r) ? ' ok' : ''}`, style: 'margin-right:4px', href: rulesHref('permissions'), title: `the rules of ${r}`, 'data-role-link': r, onclick: () => { permFilter.q = r; } }, r);
  const roleBoxes = (have, key) => h('span', { class: 'pp-roles', 'data-role-boxes': key }, (v.roles.length ? v.roles : ['platform-lead']).map((r) => h('label', { class: 'pp-role' }, h('input', { type: 'checkbox', value: r, checked: have.includes(r) ? '' : null }), ` ${r}${admin.has(r) ? ' (admin)' : ''}`)));
  const ticked = (box) => [...box.querySelectorAll('input:checked')].map((i) => i.value);
  const linkBox = (x) => h('div', { class: 'card pp-link', 'data-invite-link': x.name },
    h('b', {}, `The invite link for ${x.name}: pass it on yourself. It works once, until ${new Date(x.expires).toLocaleString()}.`),
    h('div', { class: 'row' }, h('input', { type: 'text', readonly: '', value: x.link, 'data-invite-url': '', style: 'flex:1;font-family:var(--mono)', onfocus: (e) => e.target.select() }),
      h('button', { class: 'btn', onclick: () => { navigator.clipboard && navigator.clipboard.writeText(x.link); toast('Copied'); } }, 'Copy')),
    h('div', { class: 'muted small' }, 'It is shown only now; a new link for the same person makes this one stop working.'),
    h('button', { class: 'btn small', onclick: () => { peopleLink = null; refresh(); } }, 'Done'));
  // dop link (SPEC §9.1.9): the person's laptop link, the count of its credentials only; End link for admins and the person
  const linkLine = (u) => {
    const l = u.link;
    if (!l) return null;
    const live = l.state === 'online' || l.state === 'reconnecting';
    const end = live && (v.manage || u.name === v.me) ? h('button', { type: 'button', class: 'btn small', 'data-person-link-end': u.name, onclick: (e) => { if (confirm(`End the dop link of ${u.name} (${l.laptop})? Its credentials are refused at once, and the laptop stops.`)) act(e.target, () => api('POST', `/api/people/${encodeURIComponent(u.name)}/link/end`, {}), `The link of ${u.name} ended`); } }, 'End link') : null;
    return h('div', { class: 'muted small', 'data-person-link': u.name, 'data-link-state': l.state },
      `linked: ${l.laptop}, ${many(l.credentials, 'credential')}, ${l.state}`, l.state === 'online' ? '' : ` · last seen ${ago(l.lastSeen)}`, end ? ' ' : null, end);
  };
  // roles changed in the store outside dop (or by an older dop): they count as none until an admin sets them again
  const sealNote = (u) => (u.rolesUnsealed ? h('div', { class: 'why small', 'data-person-unsealed': u.name }, 'Its roles were changed outside dop: none apply until an admin sets them again (Change → Save).') : null);
  const rows = v.people.map((u) => {
    const acts = [];
    if (v.manage) {
      const box = roleBoxes(u.roles, u.name);
      const ed = h('div', { class: 'pp-edit', hidden: peopleOpen.has(u.name) ? null : '', 'data-person-edit': u.name }, box,
        h('input', { type: 'email', placeholder: 'e-mail (optional)', value: u.email || '', 'data-person-email': u.name, 'aria-label': 'E-mail' }),
        h('button', { class: 'btn pri small', 'data-person-save': u.name, onclick: (e) => act(e.target, async () => { await api('POST', `/api/people/${encodeURIComponent(u.name)}`, { roles: ticked(box), email: ed.querySelector('[data-person-email]').value.trim() }); peopleOpen.delete(u.name); }, `${u.name} saved`) }, 'Save'));
      acts.push(h('button', { class: 'btn small', 'data-person-change': u.name, onclick: () => { ed.hidden = !ed.hidden; if (ed.hidden) peopleOpen.delete(u.name); else peopleOpen.add(u.name); } }, 'Change'),
        h('button', { class: 'btn small', 'data-person-invite': u.name, onclick: (e) => { if (confirm(`A new invite link for ${u.name}: their current authenticator code stops working until they open it${u.lastSignIn || !u.invite ? ', their sessions end and they are told' : ''}.`)) act(e.target, async () => { const r = await api('POST', `/api/people/${encodeURIComponent(u.name)}/invite`, (u.lastSignIn || !u.invite) && soloYou() ? { solo: true } : {}); if (r.waiting) toast(r.note); else peopleLink = r; }); } }, 'New invite link'),
        ...(u.signins || []).map((sv) => h('button', { class: 'btn small', 'data-person-revoke-signin': `${u.name}/${sv}`, title: `Delete ${u.name}'s own ${sv === 'jira' ? 'Jira' : 'Slack'} sign-in here and revoke it at the provider where it can be; the token is never shown`,
          onclick: (e) => { if (confirm(`Revoke ${u.name}'s own ${sv === 'jira' ? 'Jira' : 'Slack'} sign-in? Their messages go out as dop until they connect again.`)) act(e.target, async () => { const r = await api('POST', `/api/people/${encodeURIComponent(u.name)}/signins/${sv}/revoke`, {}); toast(`${u.name}: ${r.note}`); }); } }, `Revoke ${sv === 'jira' ? 'Jira' : 'Slack'} sign-in`)),
        h('button', { class: 'btn bad small', 'data-person-remove': u.name, disabled: u.name === v.me && u.roles.some((r) => admin.has(r)) && v.people.filter((x) => x.roles.some((r) => admin.has(r))).length < 2 ? '' : null,
          onclick: (e) => { if (confirm(`Remove ${u.name}? They cannot sign in any more, and their sessions end now.`)) act(e.target, () => api('POST', `/api/people/${encodeURIComponent(u.name)}/remove`, {}), `${u.name} removed`); } }, 'Remove'));
      return [h('tr', { 'data-person': u.name },
        h('td', {}, h('b', {}, u.name), u.name === v.me ? h('span', { class: 'pill ok', style: 'margin-left:6px' }, 'you') : null, u.email ? h('div', { class: 'muted small', 'data-person-mail': '' }, u.email) : null),
        h('td', { 'data-person-roles': '' }, u.roles.length ? u.roles.map(roleChip) : h('span', { class: 'muted' }, 'no role'), sealNote(u)),
        h('td', { class: 'muted', 'data-person-last': '' }, u.lastSignIn ? ago(u.lastSignIn) : u.invite ? 'invited, not signed in yet' : 'not in 90 days'),
        h('td', { 'data-person-sessions': String(u.sessions) }, u.sessions ? h('a', { href: devicesHref(u.name), 'data-person-devices': u.name }, many(u.sessions, 'session')) : h('span', { class: 'muted' }, 'none'), linkLine(u)),
        h('td', {}, h('div', { class: 'row', style: 'margin:0;justify-content:flex-end' }, acts))),
        h('tr', { class: 'pp-edit-row' }, h('td', { colspan: '5' }, ed))];
    }
    return h('tr', { 'data-person': u.name },
      h('td', {}, h('b', {}, u.name), u.name === v.me ? h('span', { class: 'pill ok', style: 'margin-left:6px' }, 'you') : null, u.email ? h('div', { class: 'muted small', 'data-person-mail': '' }, u.email) : null),
      h('td', { 'data-person-roles': '' }, u.roles.length ? u.roles.map(roleChip) : h('span', { class: 'muted' }, 'no role'), sealNote(u)),
      h('td', { class: 'muted', 'data-person-last': '' }, u.lastSignIn ? ago(u.lastSignIn) : 'not in 90 days'),
      h('td', { 'data-person-sessions': String(u.sessions) }, u.sessions ? h('a', { href: devicesHref(u.name), 'data-person-devices': u.name }, many(u.sessions, 'session')) : h('span', { class: 'muted' }, 'none'), linkLine(u)),
      h('td', { class: 'muted' }, `added ${ago(u.added)}`));
  });
  // new invite links for people who sign in already, waiting for a second admin (two-person rule on)
  const reqs = (v.requests || []).map((r) => {
    const own = r.by === v.me;
    const ok = h('button', { class: 'btn pri small', 'data-reinvite-approve': r.id }, 'Approve');
    ok.addEventListener('click', () => act(ok, () => api('POST', `/api/people-requests/${r.id}/approve`, {}), `Approved: ${r.by} may make the new invite link for ${r.subject} within an hour`));
    const no = h('button', { class: 'btn small', 'data-reinvite-reject': r.id }, own ? 'Withdraw' : 'Reject');
    no.addEventListener('click', () => act(no, () => api('POST', `/api/people-requests/${r.id}/reject`, {}), `Request #${r.id} ${own ? 'withdrawn' : 'rejected'}`));
    return h('div', { class: 'card', 'data-reinvite-request': r.id }, h('b', {}, `#${r.id}: ${r.by} asks for a new invite link for ${r.subject}`), h('span', { class: 'muted' }, ` · ${ago(r.at)}`),
      h('div', { class: 'muted small' }, `${r.subject} signs in here already: whoever opens the new link signs in as them. Approved, their sessions end and they are told.`),
      h('div', { class: 'row' }, own ? null : ok, no, own ? h('span', { class: 'muted small' }, 'Your own: another admin approves it.') : null));
  });
  let addForm = null;
  if (v.manage) {
    const nm = h('input', { type: 'text', placeholder: 'name (letters, digits, . _ -)', 'data-new-person': '', 'aria-label': 'Name', spellcheck: 'false' });
    const em = h('input', { type: 'email', placeholder: 'e-mail (optional)', 'data-new-person-email': '', 'aria-label': 'E-mail' });
    const box = roleBoxes([], 'new');
    const go = h('button', { class: 'btn pri', 'data-new-person-add': '' }, 'Add and make an invite link');
    go.addEventListener('click', () => act(go, async () => { peopleLink = await api('POST', '/api/people', { name: nm.value.trim(), email: em.value.trim(), roles: ticked(box) }); }));
    addForm = h('div', { class: 'card pp-add', 'data-people-add': '' }, h('b', {}, 'Add a person'), h('div', { class: 'row' }, nm, em), h('div', { class: 'row' }, h('span', { class: 'muted small' }, 'Roles:'), box), h('div', { class: 'row' }, go,
      h('span', { class: 'muted small' }, 'It applies at once and is in the audit. The link shows their sign-in key once; nothing is mailed.')));
  }
  // the cross-links as small links in the head (owner 2026-12-30: no sentence)
  shell([settingsTabs('access/people', null, { meta: [h('a', { href: rulesHref('permissions'), 'data-people-perm': '' }, 'Permissions →'), h('a', { href: DEVICES_HOME, 'data-people-devices': '' }, 'Devices & sessions ↓')] }),
    peopleLink ? linkBox(peopleLink) : null,
    !v.signIn ? h('div', { class: 'empty', 'data-people-none': '' }, 'This server has no sign-in with a code: it runs with a token. Add a person on the server: dop admin api user add <name> --roles <role>.')
      : blk('people', 'slate', `People (${v.people.length})${v.all ? '' : ' · you'}`,
        reqs.length ? [h('h3', {}, `New invite links waiting for a second admin (${reqs.length})`), reqs] : null,
        addForm,
        v.people.length ? h('div', { style: 'overflow-x:auto' }, h('table', { class: 't', 'data-people': '' }, h('tr', {}, ['Person', 'Roles', 'Last sign-in', 'Sessions', ''].map((x) => h('th', {}, x))), rows.flat())) : h('div', { class: 'empty' }, 'Nobody yet.'),
        v.manage ? null : h('p', { class: 'muted small', 'data-people-why': '' }, v.why || ''),
        h('p', { class: 'muted small', 'data-people-manage': '' }, 'On the server too: ', h('code', {}, 'dop admin api user add <name> --roles a,b'), ' · ', h('code', {}, 'dop admin api user rm <name>'), '. Removing a person ends their sessions at once and revokes their own Jira and Slack sign-ins.')),
    devices]);
  after();
}
