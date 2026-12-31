// dop · what Knowledge and Settings share: server status, checks, environments. A part of the page (UI_PARTS in
// shell.js); it uses the page's helpers, read when it runs.
'use strict';
// ---------------------------------------------------------------- places: the states of servers, nodes and points
const MAP_STATE = { ok: ['ok', 'fine'], symptom: ['you', 'found something'], silent: ['wt', 'no news'], error: ['bad', 'fault'], unread: ['wt', 'not read'] };
const SRV_STATE = { ok: ['ok', 'fine'], attention: ['you', 'needs a look'], fault: ['bad', 'fault'], silent: ['wt', 'no news'] };
const CL_STATE = { ok: ['ok', 'fine'], attention: ['you', 'needs a look'], fault: ['bad', 'fault'], unread: ['wt', 'not read'] };
const clusterHref = (n) => `#knowledge/node/cluster/${encodeURIComponent(n)}?tab=status`;

/** The hosts of the ssh tool servers (SPEC §5.10.12): name, address, environment, production, and the tool server. */
async function sshHosts() {
  const rows = await api('GET', '/api/config/resources');
  const ssh = rows.filter((r) => r.kind === 'ToolServer' && r.type === 'ssh');
  const out = [];
  for (const r of ssh.slice(0, 12)) {
    const d = await api('GET', `/api/config/resources/ToolServer/${encodeURIComponent(r.name)}${r.workspace ? `?workspace=${encodeURIComponent(r.workspace)}` : ''}`).catch(() => null);
    const hosts = d && d.doc && d.doc.spec && d.doc.spec.ssh && Array.isArray(d.doc.spec.ssh.hosts) ? d.doc.spec.ssh.hosts : [];
    for (const x of hosts) out.push({ ...x, server: r.name, workspace: r.workspace, credential: d.doc.spec.credential || null });
  }
  return out;
}
const ENV_CHOICES = ['production', 'staging', 'dev', 'test'];
/** On a Status tab: the environment, where it was read, and a person's choice (kept with who and why, audited). */
function envBox(kind, name) {
  const key = `${kind}:${name}`;
  const sub = fleetEnv.get(key);
  const sel = h('select', { 'aria-label': `Environment of ${name}`, 'data-env-select': key },
    h('option', { value: '' }, sub && sub.env && !sub.set ? `as read: ${sub.env}` : 'as read (none)'),
    [...new Set([...ENV_CHOICES, ...(sub && sub.set ? [sub.set.env] : [])])].map((e) => h('option', { value: e, ...(sub && sub.set && sub.set.env === e ? { selected: '' } : {}) }, e)));
  const why = h('input', { type: 'text', maxlength: '200', placeholder: 'why (optional)', 'aria-label': 'Why', 'data-env-why': key, style: 'width:11em' });
  const save = h('button', { type: 'button', class: 'btn', 'data-env-save': key }, 'Save');
  save.addEventListener('click', () => act(save, async () => {
    await api('POST', '/api/prod/env', { subject: key, env: sel.value || null, ...(why.value.trim() ? { reason: why.value.trim() } : {}) });
    await loadProd();
  }, sel.value ? `${name}: ${sel.value}` : `${name}: as dop reads it`));
  return h('div', { 'data-env-box': key },
    h('dl', {}, h('dt', {}, 'Environment'), h('dd', { 'data-env': sub && sub.env ? sub.env : '' }, sub && sub.env ? `${sub.env} · ${sub.from}${sub.set && sub.set.reason ? ` (“${sub.set.reason}”)` : ''}` : 'not known')),
    h('div', { class: 'envset' }, sel, why, save));
}
/** The address of a host's ssh tool server (its page in Settings). */
const toolHref = (x) => `#config/ToolServer/${encodeURIComponent(x.server)}${x.workspace ? '' : '/shared'}`;
/** A time in the viewer's zone, 24 h: 20 Dec, 09:29 (the year when it is not this one). */
const when24 = (ms) => new Date(ms).toLocaleString([], { ...(new Date(ms).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }), month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

// ---------------------------------------------------------------- the Status tab of a host's and a cluster's Knowledge node
// (owner 2026-12-26): what was the Fleet server and cluster page. Read live from /api/fleet/servers/<name>,
// /api/fleet/clusters, the ssh tool servers and /api/prod; nothing new is asked of the server, and nothing is run.
const DISKY = /disk|filesystem|inode|volume|storage|\bfs\b|space/i;
/** "Now": the few facts first (state, alerts, disk, load and memory, last read, access, the source, the environment). */
function statusNow(rows) {
  return h('dl', { class: 'kv stnow', 'data-status-now': '' }, rows.filter(Boolean).map(([k, v, key]) => [h('dt', {}, k), h('dd', { 'data-status-row': key }, v)]));
}
// ---- Run check (owner 2026-12-26): a person reads a host's disk, inodes, memory and load now over the SSH dop has; only
// the fixed read-only commands a permission rule runs at once there (uptime, free -m, df -hT, df -i, docker system df)
const checkHref = (n) => `/api/fleet/servers/${encodeURIComponent(n)}/check`;
/** Why Run check cannot be pressed now ('' when it can): no SSH, no rule, a token, or the minute not over. */
const checkBlocked = (ck) => (!ck ? 'no SSH access to this server' : !ck.can ? ck.why : !ck.person ? ck.personWhy : ck.wait > 0 ? `one check a minute on ${ck.host}: again in ${Math.ceil(ck.wait / 1000)} s` : '');
function checkButton(name, ck, small) {
  const why = checkBlocked(ck);
  const btn = h('button', { type: 'button', class: `btn${small ? ' small' : ' pri'}`, 'data-server-check': name, 'data-check-state': !ck ? 'no-ssh' : !ck.can ? ck.reason || 'off' : !ck.person ? 'person' : why ? 'wait' : 'ready',
    title: why || 'Reads uptime, free -m, df -hT, df -i and docker system df over SSH: only what a rule runs at once there, nothing that asks', ...(why ? { disabled: '' } : {}) }, 'Run check');
  // on the Status tab the result is drawn in place (the page itself is not drawn again for a person's click there)
  btn.addEventListener('click', () => act(btn, async () => {
    await api('POST', checkHref(name), {});
    const panel = btn.closest('[data-status]');
    if (panel) { const st = await serverStatus(name); if (panel.isConnected) panel.replaceWith(st.el); }
  }, `${name}: checked`, small ? undefined : { redraw: false }));
  // the minute is over: pressable again without a redraw
  if (ck && ck.can && ck.person && ck.wait > 0) setTimeout(() => { if (!btn.isConnected) return; btn.disabled = false; btn.dataset.checkState = 'ready'; btn.title = 'Run the check again'; }, Math.min(ck.wait, 60e3) + 300);
  return btn;
}
const pctTone = (p) => (p === null || p === undefined ? '' : p >= 90 ? 'bad' : p >= 80 ? 'warn' : 'ok');
const pctMeter = (p, label) => (p === null || p === undefined ? h('span', { class: 'muted' }, '–') : h('span', { class: 'ckpct' }, h('b', { class: pctTone(p) === 'bad' ? 'badc' : '' }, `${p}%`),
  h('span', { class: `meter${p >= 80 ? ' warn' : ''}`, role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(p), 'aria-label': label }, h('i', { style: `width:${Math.min(100, p)}%` }))));
const mib = (m) => (m >= 1024 ? `${(m / 1024).toFixed(1)} GiB` : `${m} MiB`);
/** The fullest filesystem of a check, for the "Now" rows: "/srv 92%". */
const fullest = (c) => (c && c.disks && c.disks.length ? c.disks.slice().sort((a, b) => (b.pct || 0) - (a.pct || 0))[0] : null);
/** The memory of a check in a few words. */
const memText = (m) => (m ? `${m.usedMb !== null ? `${mib(m.usedMb)} of ${mib(m.totalMb)} used` : `${mib(m.totalMb)}`}${m.availableMb !== null ? ` · ${mib(m.availableMb)} available` : ''}${m.swapTotalMb ? ` · swap ${mib(m.swapUsedMb || 0)} of ${mib(m.swapTotalMb)}` : ''}` : null);
/** The host's check on its Status tab: the button (or why not), then the last result: disks, inodes, memory, load, uptime, Docker. */
function checkBox(name, ck) {
  if (!ck) return null;
  const why = checkBlocked(ck);
  const c = ck.last;
  const link = ck.reason === 'no-rules' ? h('a', { href: rulesHref('permissions'), 'data-check-rules': '' }, 'Settings → Access → Rules & approvals') : ck.reason === 'no-ssh' ? h('a', { href: '#connections/ssh', 'data-check-tools': '' }, 'Connections → Servers over SSH') : null;
  const head = h('div', { class: 'ckhead' }, h('h3', {}, 'Check'), checkButton(name, ck),
    why ? h('span', { class: 'muted small', 'data-check-why': ck.reason || 'wait' }, why.replace(/ \((Settings → Access → Rules & approvals|Connections → SSH)[^)]*\)$/, '').replace(/: Settings → Access → Rules & approvals$/, ''), link ? ['. ', link] : null)
      : h('span', { class: 'muted small', 'data-check-why': '' }, `Runs ${ck.commands.filter((x) => x.run).map((x) => x.argv.join(' ')).join(', ')} on ${ck.host} over SSH, read-only, as the rules allow; nothing waits for an approval`));
  if (!c) return h('div', { class: 'stnow ckbox', 'data-check-box': name }, head, h('p', { class: 'muted', 'data-check-none': '' }, 'No check yet.'));
  const inode = new Map((c.inodes || []).map((x) => [x.mount, x]));
  const disks = odTable(['Mount', 'Type', 'Size', 'Used', 'Free', 'Use', 'Inodes'], (c.disks || []).map((x) => h('tr', { 'data-check-disk': x.mount, 'data-pct': String(x.pct ?? '') },
    h('td', { class: 'odm' }, x.mount, h('div', { class: 'muted small' }, x.fs)), h('td', { class: 'ck-lo' }, x.type), h('td', { class: 'n ck-lo' }, x.size), h('td', { class: 'n' }, x.used), h('td', { class: 'n' }, x.avail),
    h('td', {}, pctMeter(x.pct, `${x.mount}: ${x.pct}% used`)), h('td', { 'data-check-inodes': inode.has(x.mount) ? String(inode.get(x.mount).pct ?? '') : '' }, inode.has(x.mount) ? pctMeter(inode.get(x.mount).pct, `${x.mount}: ${inode.get(x.mount).pct}% of inodes used`) : h('span', { class: 'muted' }, '–')))),
    'df printed no filesystem.', { 'data-check-disks': String((c.disks || []).length) });
  const u = c.uptime;
  return h('div', { class: 'stnow ckbox', 'data-check-box': name, 'data-check-at': String(c.at) }, head,
    h('dl', { class: 'kv', 'data-check-facts': '' },
      h('dt', {}, 'Checked'), h('dd', { 'data-check-row': 'at' }, h('time', { datetime: new Date(c.at).toISOString(), title: when24(c.at) }, ago(c.at)), ` by ${c.by} · ${many(c.commands.length, 'command')} on ${c.host}`),
      h('dt', {}, 'Load'), h('dd', { 'data-check-row': 'load' }, u && u.load ? `${u.load.map((x) => x.toFixed(2)).join(' · ')} (1, 5, 15 min)` : h('span', { class: 'muted' }, 'not read')),
      h('dt', {}, 'Memory'), h('dd', { 'data-check-row': 'memory' }, memText(c.memory) || h('span', { class: 'muted' }, 'not read')),
      h('dt', {}, 'Uptime'), h('dd', { 'data-check-row': 'uptime' }, u && u.up ? `up ${u.up}${u.users !== null ? ` · ${many(u.users, 'user')}` : ''}` : u ? u.text : h('span', { class: 'muted' }, 'not read'))),
    h('h5', {}, 'Disk and inodes'), disks,
    c.docker && c.docker.length ? [h('h5', {}, 'Docker'), odTable(['Type', 'Total', 'Active', 'Size', 'Reclaimable'], c.docker.map((x) => h('tr', { 'data-check-docker': x.type }, h('td', {}, x.type), h('td', { class: 'n' }, x.total), h('td', { class: 'n' }, x.active), h('td', { class: 'n' }, x.size), h('td', {}, x.reclaimable))))] : null,
    c.notes && c.notes.length ? h('ul', { class: 'muted small', 'data-check-notes': '' }, c.notes.map((x) => h('li', {}, x))) : null,
    h('details', { class: 'muted small', 'data-check-commands': '' }, h('summary', {}, 'Commands and exit codes'),
      h('ul', {}, c.commands.map((x) => h('li', { class: 'odm' }, `$ ${x.argv.join(' ')} → exit ${x.code === null ? 'none' : x.code}`)))));
}
/** A host's Status: { el, sig } (sig: what a live redraw compares), or null when nothing at all is known of it. */
async function serverStatus(name) {
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  const [r, ssh, cl, f, pe, ck] = await Promise.all([api('GET', `/api/fleet/servers/${encodeURIComponent(name)}`).catch(soft), sshHosts().catch(soft), api('GET', '/api/fleet/clusters').catch(soft), api('GET', '/api/fleet').catch(soft), api('GET', '/api/prod?subjects=1').catch(soft), api('GET', checkHref(name)).catch(soft)]);
  if (pe && pe.subjects) fleetEnv = new Map(pe.subjects.map((x) => [x.key, x]));
  const s = r && r.server;
  const names = s ? [s.name, ...s.aliases].map((x) => x.toLowerCase()) : [name.toLowerCase()];
  const x = (ssh || []).find((y) => names.includes(String(y.name).toLowerCase()) || names.includes(String(y.address).toLowerCase()));
  if (!s && !x) return { sig: 'none', el: h('div', { class: 'stbox', 'data-status': 'none' }, h('p', { class: 'muted', 'data-status-none': '' }, `dop reads nothing about ${name} now: no operator, Alertmanager or skt-agent names it, and no ssh tool server reaches it. `, h('a', { href: SRV_HOME }, 'Servers & clusters'), ' lists every place dop reads.')) };
  const key = s ? s.name : x.name;
  const src = new Map(((f && f.operators) || []).filter((o) => o.kind === 'Source').map((o) => [o.name, o]));
  const seen = Math.max(s && s.machine ? s.machine.at : 0, ...((s && s.sources) || []).map((n) => { const o = src.get(n); return o && o.read && o.read.at ? o.read.at : 0; }));
  const st = s ? SRV_STATE[s.status] || ['', s.status] : ['ok', 'reached over ssh'];
  const alerts = s ? s.alerts : [];
  const disk = alerts.filter((a) => DISKY.test(`${a.alert} ${a.summary || ''}`));
  // CPU and memory: what a cluster agent reports of it as a node, when it is one
  const node = ((cl && cl.clusters) || []).flatMap((c) => c.nodes.filter((n) => n.server === key || names.includes(String(n.name).toLowerCase())).map((n) => ({ c, n })))[0];
  const fact = (k) => (node ? (node.n.facts.find((y) => y[0] === k) || [])[1] : null);
  const last = ck && ck.last, full = fullest(last);
  const load = fact('CPU') || fact('Memory') ? `${fact('CPU') ? `CPU ${fact('CPU')}` : ''}${fact('CPU') && fact('Memory') ? ' · ' : ''}${fact('Memory') ? `memory ${fact('Memory')}` : ''} (as a node of ${node.c.title || node.c.name})` : null;
  const now = statusNow([
    ['State', [odPill(st[0] === 'you' ? 'warn' : st[0], st[1]), s && s.why.length ? h('span', { class: 'muted' }, ` ${s.why.join(' · ')}`) : null], 'state'],
    ['Alerts firing', alerts.length ? `${alerts.length}${alerts.some((a) => a.severity === 'critical') ? ` (${alerts.filter((a) => a.severity === 'critical').length} critical)` : ''}` : 'none', 'alerts'],
    ['Disk', [disk.length ? h('span', { class: 'badc' }, `${many(disk.length, 'alert')} about disk: ${disk.map((a) => a.alert).join(', ')}`) : full ? null : s && s.alertSources.length ? 'no disk alert' : 'not reported: no Alertmanager watches it',
      full ? h('span', { 'data-status-check': 'disk' }, disk.length ? ' · ' : '', `fullest ${full.mount} ${full.pct}% (checked ${ago(last.at)})`) : null], 'disk'],
    ['Load and memory', load || (last && (last.uptime && last.uptime.load || last.memory) ? h('span', { 'data-status-check': 'load' }, `${last.uptime && last.uptime.load ? `load ${last.uptime.load[0].toFixed(2)}` : ''}${last.uptime && last.uptime.load && last.memory ? ' · ' : ''}${last.memory ? `memory ${memText(last.memory)}` : ''} (checked ${ago(last.at)})`) : null)
      || (s && s.machine && s.machine.symptoms.length ? `skt-agent sees ${s.machine.symptoms.map((y) => `${y.detector}${y.device ? ` on ${y.device}` : ''}`).join(', ')}` : 'not reported: no agent sends its CPU or memory; Run check reads it over SSH'), 'load'],
    ['Last read by dop', seen ? h('time', { datetime: new Date(seen).toISOString(), title: when24(seen) }, `${ago(seen)}${s && s.machine ? ` · skt-agent report ${ago(s.machine.at)}` : ''}`) : x && !s ? 'never: dop only runs the commands a task asks for over ssh' : '–', 'seen'],
    ['Access', x ? [h('b', {}, 'ssh'), ` · write: ${x.production ? 'every command needs an approval' : 'a task\'s commands, after approval'}${x.hostKeys && x.hostKeys.length ? ' · host key pinned' : ''}`, x.hostKeys && x.hostKeys.length ? null : h('span', { class: 'badc' }, ' · host key not pinned: nothing runs here yet')]
      : [h('b', {}, 'read-only'), ' · dop reads what its sources report; it has no ssh to it'], 'access'],
    ['Source', [x ? [h('a', { href: toolHref(x), 'data-status-tool': x.server }, `ssh tool server ${x.server}`), ` (${x.address}${x.port ? `:${x.port}` : ''})`] : null,
      x && s && s.sources.length ? ' · ' : null, s ? s.sources.map((n, i) => [i ? ', ' : '', h('a', { href: opHref(n), 'data-status-src': n }, n)]) : null], 'source'],
  ]);
  const env = envBox('server', key);
  const check = checkBox(name, ck);
  const ckSig = ck ? [ck.can, ck.person, ck.reason || '', ck.last ? ck.last.at : 0, ck.wait > 0] : null;
  if (!s) return { sig: JSON.stringify(['ssh', x, ckSig]), el: h('div', { class: 'stbox', 'data-status': 'ssh' }, now, check, env) };
  const m = s.machine;
  const skt = m ? odCard('Kernel tuning (SKT)', m.source, `skt-agent ${m.version || ''} on kernel ${m.kernel || 'unknown'} · ${m.disabled ? 'switched off' : `mode ${m.mode}`} · report ${ago(m.at)}${m.lastChange ? ` · last change ${ago(m.lastChange)}` : ''}`,
    h('div', { class: 'fsg' }, h('div', { class: 'od-gcard' }, odGauge(Math.max(0, Math.min(100, m.improvement))), h('div', { class: 'od-gval' }, `${Math.round(m.improvement)}%`, h('small', {}, 'better')), h('p', { class: 'od-gwhy' }, 'how much weaker the bottlenecks became with the values it kept')),
      h('div', {}, r.history && r.history.gauge.length > 1 ? odLines([{ name: 'improvement', points: r.history.gauge.map((p) => ({ at: p.at, v: p.improvement })) }], `Improvement of ${m.node} over the last 24 hours`) : h('p', { class: 'od-empty' }, 'One report so far: the curve of the last 24 hours starts with the next one.'))),
    h('h5', {}, 'Parameters'), odTable(['Parameter', 'Default', 'Tuned', 'Gain', 'State'], [
      ...m.held.map((y) => h('tr', { 'data-param': y.key }, h('td', { class: 'odm' }, y.key), h('td', { class: 'odm' }, y.original !== undefined ? y.original : h('span', { class: 'muted' }, 'no snapshot')), h('td', { class: 'odm' }, h('b', {}, y.value !== undefined ? y.value : '?')),
        h('td', {}, y.gain !== undefined ? h('b', { class: y.gain > 0 ? 'okc' : 'badc' }, sign(y.gain)) : h('span', { class: 'muted' }, 'not measured')), h('td', { class: 'muted' }, y.phase))),
      ...m.rolledBack.map((y) => h('tr', { 'data-param': y.key }, h('td', { class: 'odm' }, y.key), h('td', { class: 'muted' }, 'kept'), h('td', { class: 'muted' }, '–'), h('td', {}, h('b', { class: 'badc' }, sign(y.gain))), h('td', { class: 'muted' }, 'rolled back')))],
    'Holds nothing: every parameter has its default value.'),
    m.suggested.length && m.mode !== 'auto' ? [h('h5', {}, 'Suggested'), h('ul', { class: 'od-list' }, m.suggested.map((y) => h('li', {}, h('code', {}, `${y.key}: ${y.from} → ${y.to}`), ` ${y.reason}`)))] : null,
    r.history && r.history.events.length ? [h('h5', {}, 'Events'), h('ol', { class: 'od-events' }, r.history.events.slice(0, 14).map((y) => h('li', { class: y.reason === 'RolledBack' ? 'bad' : y.reason === 'Kept' ? 'ok' : '' }, h('i'), h('span', {}, `${y.reason}: ${y.message}`), h('time', {}, ago(y.at)))))] : null,
    h('p', { class: 'od-sub', style: 'margin:10px 0 0' }, h('a', { href: dashHref('skt', m.source) }, 'Open the SKT dashboard'))) : null;
  const alertsCard = odCard('Alerts', String(alerts.length), s.alertSources.length ? `Seen by ${s.alertSources.map((a) => `${a.source}${a.group ? ` (${a.group})` : ''}`).join(', ')}. A host stays here a day after its last alert.` : 'No Alertmanager source names this host.',
    odTable(['Alert', 'Severity', 'What', 'Since', 'Labels'], alerts.map((a) => h('tr', { 'data-alert': a.alert },
      h('td', {}, h('b', {}, a.alert), h('div', { class: 'muted' }, a.source)), h('td', {}, odPill(SEV[a.severity] || 'wt', a.severity || 'none')),
      h('td', {}, a.summary || '', httpsLink(a.runbook) ? h('div', {}, h('a', { href: a.runbook, target: '_blank', rel: 'noopener noreferrer' }, 'Runbook')) : null),
      h('td', { class: 'muted' }, sinceText(a.since)), h('td', { class: 'odm' }, Object.entries(a.labels).map(([k, v]) => `${k}=${v}`).join(', ')))), 'Nothing fires about it now.'));
  const where = odCard('Where it is', null, null, h('dl', { class: 'kv' },
    h('dt', {}, 'Names'), h('dd', {}, [s.name, ...s.aliases].join(', ')),
    h('dt', {}, 'Known from'), h('dd', {}, s.sources.join(', ') || '–'),
    h('dt', {}, 'Node of'), h('dd', {}, s.nodes.length ? s.nodes.map((n, i) => [i ? ', ' : '', r.clusters[0] ? h('a', { href: clusterHref(r.clusters[0].name) }, n.cluster) : n.cluster, ` (${n.source}, ${MAP_STATE[n.state] ? MAP_STATE[n.state][1] : n.state})`]) : 'no cluster we read')));
  return { sig: JSON.stringify([s, x || null, load, (fleetEnv.get(`server:${key}`) || {}).env || '', ckSig]),
    el: h('div', { class: 'stbox od', 'data-status': 'server', 'data-server-page': s.name }, now, check, env, skt, h('div', { class: 'od-grid' }, alertsCard, where)) };
}
/**
 * A cluster's "Read now": there is no read on demand today (owner 2026-12-26 «Read now = the existing cluster read»):
 * the DOP Cluster Agent sends its inventory every minute by itself and the operators' sources are read every five
 * minutes by code; nothing asks for one sooner. So the button stays off and says when the next read comes.
 */
function clusterReadWhy(c, a) {
  return a ? `No read on demand: the DOP Cluster Agent sends what it reads every minute by itself${a.lastSeen ? ` (last ${ago(a.lastSeen)})` : ''}; dop cannot ask it for one sooner.`
    : c.name === 'own' ? 'No read on demand: dop reads the cluster it runs in every 5 minutes by itself.'
      : c.operators.length ? 'No read on demand: its operators\' sources are read every 5 minutes by code.' : 'No read on demand: nothing reads this cluster yet (+ Add cluster joins its DOP Cluster Agent).';
}
function clusterReadButton(c, a, small) {
  return h('button', { type: 'button', class: `btn${small ? ' small' : ''}`, 'data-cluster-read': c.name, disabled: '', title: clusterReadWhy(c, a) }, 'Read now');
}

const AGENT_STATE = { waiting: 'waiting for the agent', connected: 'connected', silent: 'silent', removed: 'removed' };

// ---------------------------------------------------------------- settings: profile export and import (docs/profile-export.md)
/** A file for the person to keep: the browser saves it, nothing is kept in the page. */
function saveFile(name, bytes, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = h('a', { href: url, download: name, hidden: '' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
const b64bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const bytesB64 = (u) => { let x = ''; for (let i = 0; i < u.length; i += 0x8000) x += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(x); };
