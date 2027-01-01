// dop · Connections (#connections[/<tab>…], #connection/<name>): what dop reads and works with, its health, the
// feeds it reads and one connection's page. A part of the page loaded when its address opens (UI_PARTS in shell.js);
// it uses the page's helpers, read when it runs.
'use strict';
const POLLER_KIND = { intake: 'Intake', comments: 'Comments', filter: 'Filter', watch: 'Watch', 'operator-read': 'Operator read', scan: 'Scan', probe: 'Check', sync: 'Sync' };
const everyText = (c) => c.every || (c.everyMs ? `every ${c.everyMs < 60e3 ? `${Math.round(c.everyMs / 1000)} s` : c.everyMs < 3600e3 ? `${Math.round(c.everyMs / 60e3)} min` : `${Math.round(c.everyMs / 3600e3)} h`}` : 'every loop tick');
/** The four charts of one set of series (all components, or one). */
function pollerCharts(at, step, x, unit) {
  const ok = x.runs.map((r, i) => r - x.errors[i]);
  return h('div', { class: 'charts', 'data-charts': '' },
    barChart({ key: 'split', at, step, title: 'Settled by code or handed to the model', desc: 'Items settled by plain code, and those passed on to the model for judgement.', series: [{ label: 'by code', color: C_CODE, values: x.byCode }, { label: 'to the model', color: C_MODEL, values: x.byModel }] }),
    barChart({ key: 'saved', at, step, title: 'Tokens saved (estimate)', desc: 'Looks and items settled by code, times the tokens a model would have spent on them.', series: [{ label: 'tokens saved', color: C_ONE, values: x.saved }], fmt: (v) => `~${kilo(Math.round(v))}` }),
    barChart({ key: 'runs', at, step, title: 'Runs and errors', desc: 'Looks at the service; an error is a look that failed.', series: [{ label: 'ok', color: C_CODE, values: ok }, { label: 'errors', color: C_ERR, values: x.errors }] }),
    barChart({ key: 'read', at, step, title: `Items read${unit ? ` (${unit}s)` : ''}`, desc: 'What came back from the service.', series: [{ label: 'read', color: C_ONE, values: x.read }] }));
}
/** A small strip of one component's runs in the table: errors in red. */
function miniBars(x, label) {
  const n = x.runs.length, top = Math.max(1, ...x.runs), bw = 120 / n;
  const svg = sv('svg', { viewBox: '0 0 120 26', class: 'mini', role: 'img', 'aria-label': label }, sv('title', {}, label));
  x.runs.forEach((r, i) => {
    if (!r) return;
    const hh = Math.max(1.5, (r / top) * 24), he = (x.errors[i] / top) * 24;
    if (hh - he > 0) svg.append(sv('rect', { x: i * bw + bw * 0.15, width: bw * 0.7, y: 26 - hh, height: hh - he, fill: C_CODE, rx: 1 }));
    if (he) svg.append(sv('rect', { x: i * bw + bw * 0.15, width: bw * 0.7, y: 26 - he, height: he, fill: C_ERR, rx: 1 }));
  });
  return svg;
}
const RANGES = [['24h', '24 hours'], ['14d', '14 days'], ['30d', '30 days']];
const pollRange = () => { const r = localStorage.getItem('dop-pollrange'); return RANGES.some(([v]) => v === r) ? r : '14d'; };
/** The head of the Pollers pages: Connections with Connected on, a way back to what brings work in, the page's title. */
const readsHead = () => [...cnHead('connected'), (() => { const c = crumbTrail(['Connected', '#connections'], ['Tickets & alerts', '#connections?f=reads'], 'How each is read (pollers)'); c.dataset.pollersBack = ''; return c; })(),
  h('h2', { class: 'cn-vt', 'data-pollers-title': '' }, 'How each is read (pollers)')];
const WAIT_END = { fired: ['ok', 'condition met'], failed: ['bad', 'can no longer hold'], timeout: ['bad', 'gave up'], error: ['bad', 'probe failed'], cancelled: ['', 'cancelled'], active: ['run', 'waiting'] };
function waitTable(rows, ended, comp) {
  return h('table', { class: 't', [ended ? 'data-ended' : 'data-watches']: '' },
    h('tr', {}, h('th', {}, 'Task'), comp ? h('th', {}, 'Kind') : null, h('th', {}, 'Waits on'), h('th', {}, 'Since'), ended ? [h('th', {}, 'Ended'), h('th', {}, 'How')] : [h('th', {}, 'Next look'), h('th', {}, 'Gives up')], h('th', { class: 'n' }, 'Looks'), h('th', { class: 'n' }, 'Errors')),
    rows.map((w) => {
      const end = WAIT_END[w.status] || ['', w.status];
      return h('tr', { 'data-wait': String(w.id) }, h('td', { class: 'key' }, h('a', { href: `#task/${encodeURIComponent(w.task)}` }, w.task), w.step ? h('div', { class: 'muted' }, w.step) : null),
        comp ? h('td', {}, h('a', { href: pollerHref(w.component) }, w.component.replace(/^watch:/, ''))) : null,
        h('td', {}, w.what, !ended && w.summary ? h('div', { class: 'muted' }, `last seen: ${w.summary}`) : null),
        h('td', {}, ago(w.since)),
        ended ? [h('td', {}, w.ended ? ago(w.ended) : ''), h('td', {}, h('span', { class: `pill ${end[0]}` }, end[1]), w.summary ? h('div', { class: 'muted' }, w.summary) : null)]
          : [h('td', {}, hm(w.nextAt)), h('td', {}, hm(w.deadline))],
        h('td', { class: 'n' }, String(w.attempts)), h('td', { class: 'n' }, String(w.errors)));
    }));
}
/** Where a poller runs: in core, or in a poller pod with its last heartbeat (DOP_POLLERS=external). */
function whereText(w) {
  if (w.at === 'pod') return [h('span', { class: 'pill ok' }, 'pod'), ' ', h('b', {}, w.pod), h('div', { class: 'muted' }, `heartbeat ${ago(w.beat)}`)];
  return ['core', w.note ? h('div', { class: 'why', 'data-fallback': '' }, w.note) : null];
}
/** The poller pods core knows, with their heartbeats; nothing in inline mode. */
function podsPart(pl) {
  if (!pl || pl.mode !== 'external') return null;
  const fall = pl.groups.filter((g) => g.fallback);
  return [h('h2', {}, `Poller pods (${pl.pods.length})`),
    h('p', { class: 'muted' }, 'DOP_POLLERS=external: the intakes and sources are read by poller pods, which push what they read to core. A pod that misses three heartbeats is silent, and core runs its pollers itself until a pod beats again.'),
    h('p', { class: 'muted', 'data-pollers-profile': '' }, `Each poller pod reads for one profile (poller --ws ${me ? me.workspace : '<profile>'}). A profile made in Settings → Workspace → Profiles has no pod of its own at first: its pollers run inline in core until a pod with --ws ${me ? me.workspace : '<profile>'} says hello.`),
    fall.length ? h('div', { class: 'card', 'data-pollers-fallback': '' }, fall.map((g) => h('div', {}, h('b', {}, `${g.group}: `), g.note))) : null,
    pl.pods.length ? h('div', { class: 'connscroll' }, h('table', { class: 't', 'data-pods': '' },
      h('tr', {}, h('th', {}, 'Pod'), h('th', {}, 'Runs'), h('th', {}, 'Last heartbeat'), h('th', {}, 'Since'), h('th', {}, 'State')),
      pl.pods.map((x) => h('tr', { 'data-pod-row': x.pod }, h('td', { class: 'key' }, x.pod, x.version ? h('div', { class: 'muted' }, x.version) : null),
        h('td', {}, x.groups.join(', '), x.only.length ? h('div', { class: 'muted' }, `only ${x.only.join(', ')}`) : null),
        h('td', {}, ago(x.at)), h('td', {}, ago(x.first)),
        h('td', { 'data-silent': x.silent ? 'yes' : 'no' }, h('span', { class: `pill ${x.silent ? 'bad' : 'ok'}` }, x.silent ? 'silent' : 'live'))))))
      : h('div', { class: 'empty', 'data-pods': '' }, 'No poller pod has said hello yet.')];
}
/**
 * The receiver replicas (SPEC §5.22.3) beside the poller pods: each replica's heartbeat, version and live or silent,
 * from the receiver line of GET /api/health (components). Drawn when a replica has said hello, or the pollers run in pods.
 */
function receiversPart(health, pl) {
  const r = health && Array.isArray(health.components) ? health.components.find((x) => x.id === 'receiver') : null;
  const parts = r && Array.isArray(r.parts) ? r.parts : [];
  if (!r || (!parts.length && !(pl && pl.mode === 'external'))) return null;
  return [h('h2', { 'data-receivers-head': '' }, `Receiver replicas (${parts.length})`),
    h('p', { class: 'muted' }, 'dop server receiver takes the Alertmanager webhooks on an address of its own and forwards them to core. Each replica sends a heartbeat every 15 s; one that misses three is silent. Any number may run: core takes a webhook once by its alerts\' fingerprints.'),
    parts.length ? h('div', { class: 'connscroll' }, h('table', { class: 't', 'data-receivers': '' },
      h('tr', {}, h('th', {}, 'Replica'), h('th', {}, 'Last heartbeat'), h('th', {}, 'State')),
      parts.map((x) => h('tr', { 'data-receiver-row': x.pod }, h('td', { class: 'key' }, x.pod, x.version ? h('div', { class: 'muted' }, x.version) : null),
        h('td', {}, ago(x.at)),
        h('td', { 'data-silent': x.silent ? 'yes' : 'no' }, h('span', { class: `pill ${x.silent ? 'bad' : 'ok'}` }, x.silent ? 'silent' : 'live'))))))
      : h('div', { class: 'empty', 'data-receivers': '' }, r.line || 'No receiver has said hello yet.')];
}
/** The overview, or one component's page when `id` is given (`#connections/pollers/<id>`). */
async function viewPollers(id) {
  if (id) return viewPoller(id);
  const range = pollRange();
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  const [p, health] = await Promise.all([api('GET', `/api/pollers?range=${range}`), api('GET', '/api/health').catch(soft)]);
  const t = p.total;
  const hist = p.history;
  const zero = hist.at.map(() => 0);
  const of = (cid) => hist.components[cid] || { runs: zero, errors: zero, read: zero, byCode: zero, byModel: zero, saved: zero };
  const span = range === '24h' ? '24 h' : range === '14d' ? '14 d' : '30 d';
  const row = (c) => h('tr', { 'data-poller': c.id },
    h('td', {}, h('a', { href: pollerHref(c.id), 'data-detail': '' }, h('b', {}, c.name)), h('div', { class: 'muted' }, c.service, c.link ? [' · ', h('a', { href: c.link.href }, c.link.label)] : null)),
    h('td', {}, POLLER_KIND[c.kind] || c.kind),
    h('td', { 'data-state': c.on ? (c.warn ? 'stale' : 'on') : 'off' }, h('span', { class: `pill ${c.on ? (c.warn ? 'you' : 'ok') : ''}` }, c.on ? (c.warn ? 'stale' : 'on') : 'off'), c.why ? h('div', { class: c.warn ? 'why' : 'muted', ...(c.warn ? { 'data-stale': '' } : {}) }, c.why) : null),
    h('td', { 'data-where': c.where.at, ...(c.where.pod ? { 'data-pod': c.where.pod } : {}) }, whereText(c.where)),
    h('td', {}, everyText(c)),
    h('td', { 'data-last': c.last ? (c.last.ok ? 'ok' : 'error') : 'never' }, !c.last ? h('span', { class: 'muted' }, 'not run yet')
      : [ago(c.last.at), ' ', h('span', { class: `pill ${c.last.ok ? 'ok' : 'bad'}` }, c.last.ok ? 'ok' : 'error'), c.last.ok ? h('div', { class: 'muted' }, many(c.last.read, c.unit)) : h('div', { class: 'muted', 'data-error': '' }, c.last.error)],
      c.on && c.everyMs ? h('div', { class: 'muted', 'data-next-look': '' }, nextLook(c)) : null,
      (() => { const x = runNowPart(c); return x ? h('div', { style: 'margin-top:4px' }, x) : null; })()),
    h('td', { 'data-trend': '' }, (() => { const x = of(c.id); return miniBars(x, `${c.name}, last ${span}: ${many(sum(x.runs), 'run')}, ${many(sum(x.errors), 'error')}`); })()),
    h('td', { class: 'n', 'data-read': String(c.today.read) }, String(c.today.read), c.today.runs ? h('div', { class: 'muted' }, many(c.today.runs, 'run')) : null,
      // an intake's read adds up every open ticket of every look: what a person counts is under it
      c.tickets ? h('div', { class: 'muted', 'data-tickets': '' }, ticketsNow(c)) : null),
    h('td', { class: 'n', 'data-code': String(c.today.byCode) }, String(c.today.byCode)),
    h('td', { class: 'n', 'data-model': String(c.today.byModel) }, String(c.today.byModel)),
    h('td', { class: 'n', 'data-tokens': String(c.today.tokens) }, c.today.tokens ? kilo(c.today.tokens) : '0'),
    h('td', { class: 'n', 'data-saved': String(c.today.saved) }, c.today.saved ? `~${kilo(c.today.saved)}` : '0'));
  shell([...readsHead(),
    h('h2', { 'data-pollers-total': '', 'data-code': String(t.byCode), 'data-model': String(t.byModel), 'data-saved': String(t.saved) },
      `Today: ${t.byCode} ${t.byCode === 1 ? 'item' : 'items'} handled by code, ${t.byModel} handed to the model, ~${kilo(t.saved)} tokens saved (estimate)`),
    t.tokens ? h('p', { class: 'muted' }, `The pollers themselves used ${kilo(t.tokens)} model tokens today (Slack sorting with the small model). The work on tickets is on the `, h('a', { href: '#settings/finance/spend' }, 'Tokens'), ' tab.') : null,
    segButtons(range, RANGES, 'pollrange'),
    h('p', { class: 'muted', 'data-range-total': '' }, `All pollers, last ${span}${hist.step === 'hour' ? ' by hour' : ' by UTC day'}: ${many(sum(hist.total.runs), 'run')}, ${sum(hist.total.byCode)} items by code, ${sum(hist.total.byModel)} to the model, ~${kilo(sum(hist.total.saved))} tokens saved.`),
    pollerCharts(hist.at, hist.step, hist.total),
    p.components.length ? h('div', { class: 'connscroll' }, h('table', { class: 't', 'data-pollers': '' },
      h('tr', {}, h('th', {}, 'Component'), h('th', {}, 'Type'), h('th', {}, 'State'), h('th', {}, 'Runs in'), h('th', {}, 'How often'), h('th', {}, 'Last run'), h('th', {}, `Runs, ${span}`), h('th', { class: 'n' }, 'Read today'), h('th', { class: 'n' }, 'By code'), h('th', { class: 'n' }, 'To the model'), h('th', { class: 'n' }, 'Model tokens'), h('th', { class: 'n' }, 'Saved (estimate)')),
      p.components.map(row)))
      : h('div', { class: 'empty' }, 'No poller is set up: connect a system whose tickets or alerts dop reads (+ Connect a system).'),
    podsPart(p.placement),
    receiversPart(health, p.placement),
    h('h2', {}, `Watches waiting (${p.waits.length})`),
    h('p', { class: 'muted' }, 'Waiting is done by code, not by the model: no tokens are spent while a watch waits. An agent sets a watch and ends its turn; it is woken with one line when the wait ends. Open a watch kind above for the waits that ended.'),
    p.waits.length ? h('div', { class: 'connscroll' }, waitTable(p.waits, false, true)) : h('div', { class: 'empty', 'data-watches': '' }, 'No watch is waiting.'),
    h('h2', {}, 'How "saved" is estimated'),
    h('p', { class: 'muted', 'data-estimates': '' }, 'Saved = looks × tokens of one model turn that looks at a service + items settled by code × tokens a model would read for one item. These are estimates, sized from the prompts core sends, rounded down; they are not measured. ',
      Object.entries(p.estimates).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(' · '), '.')]);
}
async function viewPoller(id) {
  const range = pollRange();
  let d;
  try { d = await api('GET', `/api/pollers/${encodeURIComponent(id)}?range=${range}`); } catch (e) {
    if (e.message === 'sign in') throw e;
    shell([...readsHead(), h('p', { class: 'sub' }, h('a', { href: pollerHref() }, 'All pollers')), h('div', { class: 'empty', 'data-nopoller': '' }, `No poller ${id} in this profile: ${e.message}`)]);
    return;
  }
  const c = d.component;
  const x = d.history.total;
  const span = range === '24h' ? '24 hours' : range === '14d' ? '14 days' : '30 days';
  shell([...readsHead(), h('h2', {}, c.name, h('span', { class: 'muted' }, ` · ${POLLER_KIND[c.kind] || c.kind}`)),
    h('p', { class: 'sub', 'data-poller-page': c.id }, h('a', { href: pollerHref() }, 'All pollers'), ' · ', c.service, ' · ', h('span', { class: `pill ${c.on ? 'ok' : ''}` }, c.on ? 'on' : 'off'), c.why ? ` ${c.why}` : ''),
    h('div', { class: 'card', 'data-does': '' },
      h('p', { style: 'margin:0 0 8px' }, c.does || 'No description yet.'),
      c.saves ? h('p', { class: 'muted', style: 'margin:0' }, h('b', {}, 'Why it saves tokens: '), c.saves) : null),
    h('dl', { class: 'kv card' },
      h('dt', {}, 'Runs in'), h('dd', { 'data-where': c.where.at }, whereText(c.where)),
      h('dt', {}, 'How often'), h('dd', {}, everyText(c)),
      h('dt', {}, 'Settings'), h('dd', { 'data-settings': '' }, c.link ? h('a', { href: c.link.href }, c.link.label) : c.kind === 'watch' ? 'none of its own: the agent gives the target and the time limit of every wait' : 'none'),
      h('dt', {}, 'Last run'), h('dd', { 'data-last': c.last ? (c.last.ok ? 'ok' : 'error') : 'never' }, c.last ? [ago(c.last.at), ' ', h('span', { class: `pill ${c.last.ok ? 'ok' : 'bad'}` }, c.last.ok ? 'ok' : 'error'), c.last.error ? ` ${c.last.error}` : ''] : 'not run yet'),
      c.on && c.everyMs ? [h('dt', {}, 'Next look'), h('dd', { 'data-next-look': '' }, nextLook(c).replace(/^next look:? /, ''))] : null,
      h('dt', {}, 'Run now'), h('dd', { 'data-run-now-dd': '' }, runNowPart(c, { why: true })),
      c.tickets ? [h('dt', {}, 'Tickets'), h('dd', { 'data-tickets': '' }, `${ticketsNow(c)} (the read below counts each open ticket again on every look)`)] : null,
      h('dt', {}, 'Today'), h('dd', {}, `${many(c.today.runs, 'run')}, ${c.today.read} read, ${c.today.byCode} by code, ${c.today.byModel} to the model, ~${kilo(c.today.saved)} tokens saved`),
      h('dt', {}, 'Estimate'), h('dd', {}, `${c.estimate.perRun ? `${c.estimate.perRun} tokens a look, ` : ''}${c.estimate.perItem} tokens a ${c.unit} settled by code`)),
    h('h2', {}, 'Calls it makes'),
    c.calls.length ? h('table', { class: 't calls', 'data-calls': '' }, h('tr', {}, h('th', {}, 'Method'), h('th', {}, 'Call'), h('th', {}, 'When')),
      c.calls.map((k) => h('tr', { 'data-call': k.method }, h('td', {}, k.method), h('td', {}, k.path), h('td', { class: 'muted' }, k.note || ''))))
      : h('div', { class: 'empty', 'data-calls': '' }, 'It calls no service.'),
    h('h2', {}, `Last ${span}`),
    segButtons(range, RANGES, 'pollrange'),
    h('p', { class: 'muted', 'data-range-total': '' }, `${many(sum(x.runs), 'run')}, ${sum(x.errors)} errors, ${sum(x.read)} read, ${sum(x.byCode)} by code, ${sum(x.byModel)} to the model, ~${kilo(sum(x.saved))} tokens saved.`),
    pollerCharts(d.history.at, d.history.step, x, c.unit),
    d.waits ? [h('h2', {}, `Waiting now (${d.waits.active.length})`),
      d.waits.active.length ? waitTable(d.waits.active, false) : h('div', { class: 'empty', 'data-watches': '' }, 'No watch of this kind is waiting.'),
      h('h2', {}, 'Ended lately'),
      d.waits.ended.length ? waitTable(d.waits.ended, true) : h('div', { class: 'empty', 'data-ended': '' }, 'None has ended yet.')] : null,
    h('h2', {}, `Last runs (${d.runs.length})`),
    d.runs.length ? h('table', { class: 't', 'data-runs': '' },
      h('tr', {}, h('th', {}, 'Time'), h('th', { class: 'n' }, 'Took'), h('th', {}, 'Result'), h('th', { class: 'n' }, 'Read'), h('th', { class: 'n' }, 'By code'), h('th', { class: 'n' }, 'To the model')),
      d.runs.map((r) => h('tr', { 'data-run': r.ok ? (r.run ? 'ok' : 'pushed') : 'error' },
        h('td', {}, new Date(r.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' })),
        h('td', { class: 'n' }, took(r.ms)),
        h('td', {}, h('span', { class: `pill ${r.ok ? (r.run ? 'ok' : '') : 'bad'}` }, r.ok ? (r.run ? 'ok' : 'pushed') : 'error'), r.error ? h('div', { class: 'muted' }, r.error) : !r.run ? h('div', { class: 'muted' }, 'items between two looks, not a look of its own') : null),
        h('td', { class: 'n' }, String(r.read)), h('td', { class: 'n' }, String(r.byCode)), h('td', { class: 'n' }, String(r.byModel)))))
      : h('div', { class: 'empty' }, 'It has not run yet.')]);
}
const SYS_STATE_WORD = { ok: 'works', failing: 'failing', unknown: 'not checked yet', unset: 'never set up', off: 'off' };
/** The tip of a system icon: "Jira · failing: 401 Unauthorized · last check 9m ago". */
function sysTip(title, state, reason, at) {
  const r = String(reason || '').trim();
  const cut = (t) => (t.length > 64 ? `${t.slice(0, 63)}…` : t);
  const st = state === 'failing' ? cut(/^failing\b/.test(r) ? r : r ? `failing: ${r}` : 'failing') : SYS_STATE_WORD[state] || state;
  return [title, st, at ? `last check ${ago(at)}` : 'no check yet'].join(' · ');
}
/** A use of a system in words: "Credential gitea-bot", "Tools gitea", "Model default". */
const useWords = (i) => `${i.kind === 'ToolServer' ? 'Tools' : i.kind === 'ModelConfig' ? 'Model' : i.kind} ${i.name}`;
const PROBE_WORD = { ok: 'ok', failing: 'failing', unchecked: 'not checked' };
/**
 * Connections → All sign-ins → Checks: each credential test-minted every 30 minutes and revoked at once (an expired login shows
 * here before a task runs into it): its state, how it was checked, when, the detail and the fix.
 */
function credChecks(creds) {
  const row = (c) => h('tr', { 'data-cred-check': c.credential, 'data-state': probeState(c) },
    h('td', { class: 'key' }, h('a', { href: `#config/Credential/${encodeURIComponent(c.credential)}` }, c.credential)),
    h('td', {}, h('span', { class: `pill ${c.ok ? 'ok' : 'bad'}` }, c.ok ? 'ok' : (c.cause || 'failed'))),
    h('td', { class: 'muted' }, c.checked),
    h('td', { class: 'muted' }, ago(c.at)),
    h('td', {}, c.ok ? (c.note || '') : `${c.error || ''}${c.fix ? ` — ${c.fix}` : ''}`));
  const head = h('thead', {}, h('tr', {}, ...['Credential', 'Status', 'Checked', 'When', 'Detail'].map((x) => h('th', {}, x))));
  return blk('credentials', 'green', 'Credential checks', creds && creds.length ? h('div', { class: 'connscroll' }, h('table', { class: 't', 'data-cred-checks': String(creds.length) }, head, h('tbody', {}, creds.map(row))))
      : h('div', { class: 'empty', 'data-cred-checks': '0' }, creds ? 'No probe has run yet.' : 'The credential checks could not be read now.'));
}
/**
 * Settings → Connections as it was, now on Connections → All sign-ins (owner 2026-12-22): every stored connection with its
 * kind, address, how it signs in, the last test, what uses it; Edit opens its page (replace the credential, try a
 * query), Test and Delete act here through the same calls. Copied connections without their secret, Connect a
 * service, and the two that are not logins (Hyperhands, MCP access) follow.
 */
function connTable(d, usesOf = () => null) {
  if (!d) return h('div', { class: 'empty' }, 'The connections could not be read now.');
  const addr = connAddr;
  const auth = (c) => (untestable(c) ? 'subscription' : (c.secretFields || []).length ? c.secretFields.join(', ') : 'no secret');
  const row = (c) => {
    const test = untestable(c) ? null : h('button', { class: 'btn small', 'data-conn-test': c.name }, 'Test');
    if (test) test.addEventListener('click', () => act(test, async () => { const r = await api('POST', '/api/connections/test', { name: c.name }); toast(r.ok ? `${c.name} works: ${r.note}` : `${c.name}: ${r.note}`); }));
    const del = h('button', { class: 'btn small bad', 'data-conn-del': c.name }, 'Delete');
    del.addEventListener('click', () => { if (confirm(`Delete ${c.name}? The stored value is gone; to use it again you enter it again.`)) act(del, async () => { await api('POST', '/api/connections/delete', { name: c.name }); }, `${c.name} deleted`); });
    return h('tr', { 'data-conn': c.name, 'data-conn-row': c.name },
      h('td', {}, h('a', { class: 'key', href: `#connection/${encodeURIComponent(c.name)}` }, c.name)),
      ((st) => h('td', {}, sysIcon(c.provider, { state: st, href: `#connection/${encodeURIComponent(c.name)}`,
        tip: sysTip(c.title, st, untestable(c) ? 'no test for it' : c.test ? c.test.note : 'not tested', c.test ? c.test.at : null) }), ' ', c.title))(untestable(c) || !c.test ? 'unknown' : c.test.ok ? 'ok' : 'failing'),
      h('td', { class: 'addr', title: addr(c) }, addr(c)),
      h('td', {}, auth(c)),
      h('td', {}, connState(c)),
      h('td', { 'data-conn-checked': c.test ? String(c.test.at) : '' }, c.test ? h('span', { title: c.test.note }, ago(c.test.at)) : h('span', { class: 'muted' }, 'never')),
      // what uses it: the same list its card shows (the system of this connection), else what core names
      ((u) => h('td', { 'data-conn-used': String(u.length) }, u.length ? u.join(', ') : h('span', { class: 'pill you' }, 'not used yet')))(usesOf(c.name) || c.usedBy || []),
      h('td', { class: 'acts' }, h('a', { class: 'btn small', href: `#connection/${encodeURIComponent(c.name)}`, 'data-conn-edit': c.name }, 'Edit'), test, del));
  };
  return [h('div', { class: 'connscroll' }, h('table', { class: 't conntable', 'data-conn-table': '' },
      h('thead', {}, h('tr', {}, ['Name', 'Kind', 'Address', 'Credential', 'Status', 'Last check', 'Used by', ''].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, d.connections.map(row),
        (d.placeholders || []).map((x) => h('tr', { 'data-placeholder': x.name },
          h('td', {}, h('a', { class: 'key', href: connectHref(x.provider, x.name), title: 'Copied without its secret: connect it again under the same name' }, x.name)),
          h('td', {}, sysIcon(x.provider, { state: 'unset', href: connectHref(x.provider, x.name), tip: sysTip(x.provider, 'unset', '', null) }), ' ', x.provider), h('td', { class: 'muted' }, `copied from ${x.from}`), h('td', {}, 'no secret yet'),
          h('td', {}, h('span', { class: 'pill you' }, 'not set')), h('td', { class: 'muted' }, 'never'), h('td', { class: 'muted' }, '—'),
          h('td', { class: 'acts' }, h('a', { class: 'btn small pri', href: connectHref(x.provider, x.name), 'data-placeholder-enter': x.name }, 'Enter again')))))))];
}
/** #connections[?f=…&open=…] (Connected), /audit[/<filter>], /pollers[/<id>], /add[/<system>…]; older ones land there. */
async function viewConnections(arg, q) {
  const [v, ...more] = (arg || '').split('/');
  const rest = more.join('/') || undefined;
  const to = cnOld(v, rest, q);
  if (to) { location.replace(to); return; }
  if (v === 'audit') return viewCredentials(rest);
  if (v === 'pollers') return viewPollers(rest);
  if (v === 'mine') return viewMySignins(q);
  if (!window.dopConnect) { shell([cnHead(v === 'add' ? 'add' : 'connected'), h('div', { class: 'empty' }, 'Not in this install.')]); return; }
  if (v === 'add') return window.dopConnect.flow(rest, q);
  return window.dopConnect.systems(q);
}

/**
 * The sign-ins that are no system (connect-system.ts systemsView): the ones only models use (a Claude key: used by
 * models, managed on Settings → AI → Models) and the ones nothing uses, with Remove.
 */
function modelSignInGroups(v) {
  const models = v.models || [];
  const unused = v.unused || [];
  const open = (x) => h('a', { class: 'btn small', href: x.kind === 'connection' ? `#connection/${encodeURIComponent(x.name)}` : `#config/Credential/${encodeURIComponent(x.name)}` }, 'Open');
  const mRows = models.map((x) => h('tr', { 'data-model-signin': x.name },
    h('td', {}, h('b', {}, x.name), ' ', h('span', { class: 'pill', 'data-used-by-models': '' }, 'used by models')),
    h('td', { class: 'muted' }, `${x.title}${x.kind === 'Credential' ? ` · Credential${x.connection ? ` from ${x.connection}` : ''}` : ' · stored connection'}`),
    h('td', {}, x.usedBy.length ? x.usedBy.map((u, i) => [i ? ', ' : '', h('a', { href: `#config/${u.kind}/${encodeURIComponent(u.name)}` }, u.name)]) : h('span', { class: 'muted' }, 'the model of this profile')),
    h('td', {}, open(x))));
  const uRows = unused.map((x) => {
    const rm = h('button', { class: 'btn small bad', 'data-unused-remove': x.name }, 'Remove');
    rm.addEventListener('click', () => {
      if (!confirm(`Remove ${x.name}? Nothing uses it; ${x.kind === 'connection' ? 'the stored value is gone' : 'the Credential is removed'}.`)) return;
      act(rm, async () => {
        const r = x.kind === 'connection' ? await api('POST', '/api/connections/delete', { name: x.name }) : await api('POST', '/api/connect/remove', { credential: x.name, parts: 'all' });
        if (r && r.status === 'proposed') toast(`Proposal #${r.id} waits for approval`);
      }, `${x.name} removed`);
    });
    return h('tr', { 'data-unused-signin': x.name },
      h('td', {}, h('b', {}, x.name), ' ', h('span', { class: 'pill you' }, 'unused')),
      h('td', { class: 'muted' }, `${x.title}${x.kind === 'Credential' ? ' · Credential' : ' · stored connection'}`),
      h('td', { class: 'muted' }, 'nothing signs in with it'),
      h('td', {}, h('div', { class: 'row' }, x.system ? h('a', { class: 'btn small pri', href: `#connections/add/${x.system}`, 'data-unused-use': x.name }, 'Use it') : null, open(x), rm)));
  });
  const table = (rows, none) => (rows.length ? h('table', { class: 't' }, h('tbody', {}, rows)) : h('div', { class: 'empty small' }, none));
  const m = signGroup('models', 'indigo', 'Used by models', `${models.length}`, false,
    h('div', { class: 'row sec-meta' }, h('a', { href: '#settings/ai/models', 'data-models-link': '' }, 'Models →')),
    table(mRows, 'No model sign-in: the models sign in by the environment of dop.'));
  const u = signGroup('unused', 'amber', 'Unused sign-ins', `${unused.length}`, false,
    table(uRows, 'Every sign-in is used.'));
  m.dataset.n = String(models.length);
  u.dataset.n = String(unused.length);
  return [m, u];
}

/** The resources that name a credential: who would stop working without it. */
function credUsers(d, name) {
  const KINDS = ['Agent', 'ToolServer', 'Intake', 'Source', 'Playbook', 'ModelProvider'];
  const needle = `"${name}"`;
  return d.rows.filter((r) => KINDS.includes(r.kind) && JSON.stringify(d.spec(r) || {}).includes(needle));
}
const usedHref = (r) => (r.kind === 'Agent' && window.dopAgents ? `#settings/ai/agents/${encodeURIComponent(r.name)}` : cfgHref(r));

/**
 * Connections → My sign-ins (owner 2026-12-30): the person's own Jira (OAuth 2.0) and Slack (user token), so the
 * messages they send from dop (the Reply box, Send on a reply card) go out under their name. Status, Connect,
 * Reconnect, Remove; the token is never shown. Without the workspace's sign-in app: what the admin sets up, exactly.
 */
/**
 * My sign-ins → dop link (SPEC §9.1.9): one line for the person's own laptop link: "linked: <laptop>, N credentials,
 * online/offline", the names it offers, and how to start it. dop holds no value of them; nothing here changes them.
 */
/**
 * My laptop → Move to my laptop (slice 3): each personal sign-in stored in dop (a reference to this person's CLIs, or a
 * stored copy) that their link can hold. Move asks for the credential's name; the stored copy is then deleted.
 */
function linkMoves(lv) {
  const list = (lv.movable || []);
  if (!list.length) return null;
  return h('div', { 'data-link-movable': '' },
    h('h4', { style: 'margin:10px 0 4px' }, 'Stored in dop, can move to your laptop'),
    h('p', { class: 'muted small' }, 'These personal sign-ins of yours are kept in dop. Moved, they are used only through your dop link, while it is up; a stored copy is deleted from dop. Shared credentials are not listed.'),
    list.map((m) => {
      const b = h('button', { type: 'button', class: 'btn small', 'data-link-move': m.credential, disabled: !m.offered, title: m.offered ? '' : `Offer ${m.link} in dop link first` }, m.kind === 'leftover' ? 'Delete the stored copy' : 'Move to my laptop');
      b.addEventListener('click', () => {
        const typed = prompt(`Move ${m.credential} to your laptop (${m.link})?${m.kind !== 'reference' ? ' Its stored copy is deleted from dop.' : ''} Type its name to confirm:`);
        if (typed === null) return;
        act(b, async () => { const r = await api('POST', '/api/me/link/move', { credential: m.credential, confirm: typed }); toast(r.note); });
      });
      return h('div', { class: 'row', style: 'gap:8px;align-items:center', 'data-link-move-row': m.credential },
        h('b', {}, m.credential), h('span', { class: 'muted small' }, `${m.what} → ${m.link}${m.offered ? '' : ' (not offered by your link now)'}`), b);
    }));
}

/**
 * My laptop → Delegation (slice 3, off unless the Policy turns links.delegation on): let named colleagues' tasks use
 * one of your link credentials for up to 24 h; your terminal asks you at every use. Revoke ends it at once.
 */
function linkDelegations(lv) {
  if (!lv.delegation) return null;
  const l = lv.link;
  const mine = lv.delegations || [];
  const toMe = lv.delegatedToMe || [];
  const until = (t) => new Date(t).toLocaleString();
  const rows = mine.map((d) => {
    const b = h('button', { type: 'button', class: 'btn small', 'data-delegation-revoke': d.id }, 'Revoke');
    b.addEventListener('click', () => act(b, () => api('POST', `/api/me/link/delegations/${encodeURIComponent(d.id)}/revoke`, {}), 'Delegation ended'));
    return h('div', { class: 'row', style: 'gap:8px;align-items:center', 'data-delegation': d.id }, h('b', {}, d.credential), h('span', { class: 'small' }, `to ${d.to.join(', ')} until ${until(d.until)}`), b);
  });
  const creds = l ? l.credentials.map((c) => c.id) : [];
  let form = null;
  if (creds.length) {
    const sel = h('select', { 'data-delegate-credential': '' }, creds.map((c) => h('option', { value: c }, c)));
    const to = h('input', { placeholder: 'names, comma separated', 'data-delegate-to': '', size: 24 });
    const hours = h('input', { type: 'number', min: '1', max: '24', value: '4', 'data-delegate-hours': '', style: 'width:5em' });
    const why = h('input', { placeholder: 'why (optional)', 'data-delegate-why': '', size: 24 });
    const go = h('button', { type: 'button', class: 'btn small', 'data-delegate': '' }, 'Delegate');
    go.addEventListener('click', () => act(go, () => api('POST', '/api/me/link/delegations', { credential: sel.value, to: to.value.split(',').map((x) => x.trim()).filter(Boolean), hours: Number(hours.value), why: why.value }), 'Delegated: your terminal asks you at each use'));
    form = h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap;align-items:center', 'data-delegate-form': '' }, sel, to, hours, h('span', { class: 'muted small' }, 'hours (at most 24)'), why, go);
  }
  return h('div', { 'data-link-delegations': '' },
    h('h4', { style: 'margin:10px 0 4px' }, 'Delegation'),
    h('p', { class: 'muted small' }, 'Let named colleagues\' tasks use one of your link credentials for a while (at most 24 h). It runs on your laptop, and your terminal asks you at every use. Revoke ends it at once.'),
    rows.length ? rows : h('div', { class: 'muted small', 'data-delegations-none': '' }, 'You delegated nothing.'),
    form,
    toMe.length ? h('div', { class: 'small', 'data-delegated-to-me': '' }, 'Delegated to you: ', toMe.map((d) => `${d.credential} of ${d.owner} until ${until(d.until)}`).join('; ')) : null);
}

function linkCard(lv) {
  if (!lv || lv.off) return null;
  const extra = [linkMoves(lv), linkDelegations(lv)];
  const l = lv.link;
  const how = h('p', { class: 'muted small' }, 'Run ', h('code', {}, 'dop link'), ' in a terminal on your laptop: pick the kube contexts, AWS profiles, gcloud, gh/glab or ssh Hosts dop may use. Your tasks\' commands with them then run on your laptop and only the result comes back; the credentials never leave it. Ctrl+C ends it.');
  if (!l) return h('div', { class: 'card signin', 'data-link': 'none' }, h('div', { class: 'hd', style: 'align-items:center;gap:8px' }, h('h3', { style: 'margin:0' }, 'My laptop (dop link)'), h('span', { class: 'pill', 'data-link-state': 'none' }, 'not linked')), how, extra);
  const on = l.state === 'online';
  const st = l.state === 'reconnecting' ? 'reconnecting' : on ? 'online' : 'offline';
  const n = l.credentials.length;
  const end = on || st === 'reconnecting' ? h('button', { type: 'button', class: 'btn small', 'data-link-end': '' }, 'End link') : null;
  if (end) end.addEventListener('click', () => act(end, () => api('POST', `/api/people/${encodeURIComponent(lv.me || '')}/link/end`, {}), 'Link ended'));
  return h('div', { class: 'card signin', 'data-link': st },
    h('div', { class: 'hd', style: 'align-items:center;gap:8px' }, h('h3', { style: 'margin:0' }, 'My laptop (dop link)'), h('span', { class: `pill${on ? ' ok' : st === 'reconnecting' ? ' warn' : ' bad'}`, 'data-link-state': st }, st), end),
    h('div', { 'data-link-line': '' }, `linked: ${l.laptop}, ${n} credential${n === 1 ? '' : 's'}, ${st}`),
    h('div', { class: 'muted small', 'data-link-facts': '' }, [on ? `since ${ago(l.since)}` : st === 'reconnecting' ? `dop restarted; waiting for ${l.laptop} to link again (last seen ${ago(l.lastSeen)})` : `last seen ${ago(l.lastSeen)}${l.why ? ` (${l.why})` : ''}`, l.runs ? `${l.runs} command${l.runs === 1 ? '' : 's'} run` : null].filter(Boolean).join(' · ')),
    n ? h('div', { class: 'muted small', 'data-link-creds': '' }, 'Offers: ', l.credentials.map((c) => c.id).join(', ')) : null,
    on ? h('p', { class: 'muted small' }, 'While it is online, commands of your tasks and of your chats with these credentials run on your laptop; a W1 or higher one, and a short-lived copy for a step, ask you there first. Offline, dop refuses them.') : how,
    extra);
}

async function viewMySignins(q) {
  const qs = new URLSearchParams((q || '').replace(/^\?/, ''));
  const crumbs = crumbTrail(['Connections', '#connections'], 'My sign-ins');
  let v;
  const lp = api('GET', '/api/me/link').catch(() => null);
  try { v = await loadMySignins(true); } catch (e) { if (e.message === 'sign in') throw e; v = null; }
  const lcard = linkCard(await lp);
  if (!v || v.off) { shell([crumbs, h('div', { class: 'phd' }, h('h1', {}, 'My sign-ins')), lcard, h('div', { class: 'empty', 'data-my-signins-off': '' }, 'My sign-ins are not on in this server, or only a person signed in to the dashboard has them.')]); return; }
  const back = qs.get('signin');
  const note = back && qs.get('connected') ? h('div', { class: 'card ok-note', role: 'status', 'data-my-signins-connected': back }, `${SIGNIN_TITLE[back] || back} is connected: what you send from dop now goes out as you.`)
    : back && qs.get('error') ? h('div', { class: 'why', role: 'alert', 'data-my-signins-failed': back }, `${SIGNIN_TITLE[back] || back} was not connected: ${qs.get('error')}`) : null;
  const want = qs.get('reconnect');
  const card = (x) => {
    const st = x.connected ? x.state : 'none';
    const connect = h('button', { type: 'button', class: `btn${st === 'ok' ? '' : ' pri'}`, 'data-signin-connect': x.service, disabled: !x.ready }, st === 'none' ? `Connect my ${x.title}` : 'Reconnect');
    connect.addEventListener('click', () => act(connect, async () => { const r = await api('POST', `/api/me/signins/${x.service}/start`, {}); location.assign(r.url); }, null, { redraw: false }));
    const remove = x.connected ? h('button', { type: 'button', class: 'btn', 'data-signin-remove': x.service }, 'Remove') : null;
    if (remove) remove.addEventListener('click', () => { if (confirm(`Remove your ${x.title} sign-in? What you send from dop then goes out as dop.`)) act(remove, async () => { const r = await api('POST', `/api/me/signins/${x.service}/remove`, {}); mySignins = null; toast(`${x.title}: ${r.note}`); }); });
    const pill = st === 'ok' ? h('span', { class: 'pill ok', 'data-signin-state': 'ok' }, 'connected') : st === 'reconnect' ? h('span', { class: 'pill bad', 'data-signin-state': 'reconnect' }, 'needs Reconnect') : h('span', { class: 'pill', 'data-signin-state': 'none' }, 'not connected');
    const app = v.apps[x.service];
    const setup = x.ready ? null : h('div', { class: 'fix', 'data-signin-setup': x.service },
      h('b', {}, `The ${x.title} sign-in app is not set up yet.`), ' ', v.canSetUp ? 'Store it once for the whole workspace:' : 'The workspace admin stores it once for everyone:',
      h('ul', {},
        x.service === 'jira'
          ? [h('li', {}, 'In the Atlassian developer console, create an OAuth 2.0 (3LO) app.'), h('li', {}, 'Permissions → Jira API: add the scopes ', h('code', {}, 'write:jira-work'), ' and ', h('code', {}, 'read:jira-user'), ' (offline_access is asked by dop).'),
            h('li', {}, 'Authorization → Callback URL: ', h('code', { 'data-signin-callback': 'jira' }, v.callbacks.jira)), h('li', {}, 'Settings: copy the Client ID and the Secret into ', h('b', {}, app.title), '.')]
          : [h('li', {}, 'In the Slack app that dop\'s bot already uses: OAuth & Permissions → User Token Scopes: add ', h('code', {}, 'chat:write'), ' and ', h('code', {}, 'users:read'), '.'),
            h('li', {}, 'OAuth & Permissions → Redirect URLs: add ', h('code', { 'data-signin-callback': 'slack' }, v.callbacks.slack)), h('li', {}, 'Basic Information → App Credentials: copy the Client ID and the Client Secret into ', h('b', {}, app.title), '.')]),
      v.canSetUp ? h('a', { class: 'btn small', href: `#connections/add/other/${app.provider}`, 'data-signin-setup-link': x.service }, `Set up the ${x.title} sign-in app`) : null);
    const facts = x.connected ? h('div', { class: 'muted small', 'data-signin-facts': '' },
      [x.account ? `As ${x.account}` : null, x.where && x.where.length ? (x.service === 'jira' ? `sites: ${x.where.join(', ')}` : `workspace: ${x.where.join(', ')}`) : null, x.since ? `connected ${ago(x.since)}` : null, x.lastUsed ? `last used ${ago(x.lastUsed)}` : null].filter(Boolean).join(' · ')) : null;
    return h('div', { class: `card signin${want === x.service ? ' sel' : ''}`, 'data-signin': x.service, 'data-state': st },
      h('div', { class: 'hd', style: 'align-items:center;gap:8px' }, h('h3', { style: 'margin:0' }, x.title), pill),
      facts,
      st === 'reconnect' && x.note ? h('div', { class: 'why', 'data-signin-note': '' }, `Its last use failed: ${x.note}`) : null,
      h('p', { class: 'muted small' }, st === 'ok' ? `Replies and messages you send from dop go out as you in ${x.title}. Messages dop sends by itself still come from dop.` : `Without it, what you send from dop goes out as dop (${x.service === 'jira' ? 'the Jira service account' : 'the Slack bot'}).`,
        ' Scopes: ', x.scopes.join(', '), '.'),
      setup,
      h('div', { class: 'row', style: 'gap:8px' }, connect, remove));
  };
  shell([crumbs, h('div', { class: 'phd', 'data-my-signins': '' }, h('h1', {}, 'My sign-ins')),
    h('p', { class: 'sub' }, 'Your own Jira and Slack. With them, what you send from dop (the Reply box, Send on a message card) is posted under your name, not as dop. Only you see and use them: no agent, token or automation can. Tokens are stored encrypted and never shown.'),
    note, lcard, h('div', { class: 'signins', 'data-my-signin-list': '' }, v.signins.map(card)),
    h('p', { class: 'muted small' }, 'Remove revokes the Slack token at Slack. Atlassian has no revoke call: after Remove, also remove the app under your Atlassian account → Connected apps.')]);
}

/**
 * Connections → All sign-ins ("Sign-ins" until 2026-12-26): how dop signs in to other things (dop → them), by kind. Tokens & keys are stored secrets
 * (Credentials: status, used by, unused flagged); Cloud accounts are keyless (federation, read-only). Raw service logins
 * (Connections) are on Sources, which links here.
 */
async function viewCredentials(rest) {
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  // coming from another page: the frame at once, the rows when they are read (a live redraw keeps the page as it is)
  if (!document.querySelector('[data-signins],[data-sign-group],[data-signins-error]')) shell(signInLoading());
  let why = '';
  const [d, cloud, conns, cliSt, cliV, probes, svc, sysv] = await Promise.all([resourceData().catch((e) => { if (e.message === 'sign in') throw e; why = e.message; return null; }), cloudParts().catch((e) => { if (e.message === 'sign in') throw e; return [h('div', { class: 'empty' }, e.message)]; }), api('GET', '/api/connections').catch(soft),
    api('GET', '/api/cli-creds/states').catch(() => ({})), api('GET', '/api/cli-creds').catch(() => null), api('GET', '/api/credentials').catch(soft), api('GET', '/api/services').catch(soft), api('GET', '/api/connect/systems').catch(soft)]);
  // Used by: what the system's uses are (the reads view's cards say the same), each credential with the agents and playbooks it is given to
  const usesOf = (name) => {
    const sv = svc ? svc.services.find((x) => x.connection && x.connection.name === name) : null;
    return sv ? sv.items.map((i) => { const u = i.kind === 'Credential' ? credUsers(d, i.name).filter((r) => r.kind === 'Agent' || r.kind === 'Playbook') : []; return u.length ? `${useWords(i)} → ${u.map((r) => `${r.kind} ${r.name}`).join(', ')}` : useWords(i); }) : null;
  };
  if (!d) {
    shell([...cnHead('connected'), h('div', { class: 'cn-bar' }, cnViews('audit')), h('div', { class: 'zero', 'data-signins-error': '' }, h('h3', {}, 'The sign-ins could not be read now'),
      h('p', {}, why || 'dop did not answer.'), h('p', {}, h('button', { type: 'button', class: 'btn', onclick: () => refresh() }, 'Try again')))]);
    return;
  }
  const creds = kindGroup('Credential', d, true, true);
  for (const tr of creds.querySelectorAll('tr[data-res^="Credential/"]')) {
    // where the value comes from (docs/cli-credentials.md): a sign-in of the person's machine by reference, or a copy of one
    const cs = cliSt[tr.dataset.res.slice('Credential/'.length)];
    if (cs && tr.children[1]) tr.children[1].append(...[' ', cs.reference ? h('span', { class: 'pill', 'data-cred-source': cs.source, title: 'By reference: the CLI is asked at use time, nothing is copied' }, `from ${cs.source}`) : h('span', { class: 'pill', 'data-cred-copied': cs.copiedFrom, title: 'A stored copy: a rotation on the machine is not followed' }, `copy of ${cs.copiedFrom}`),
      cs.gone ? [' ', h('span', { class: 'pill bad', 'data-cred-gone': '', title: cs.gone.why }, 'source gone')] : null,
      cs.offline ? [' ', h('span', { class: 'pill bad', 'data-cred-offline': '', title: cs.offline }, 'helper offline')] : null,
      cs.stale ? [' ', h('span', { class: 'pill bad', 'data-cred-stale': '', title: `${cs.stale.why}: run dop connect again` }, 'no longer works')] : null,
      cs.reference ? [' ', h('span', { class: `pill${cs.write ? ' you' : ''}`, 'data-cred-write': String(cs.write) }, cs.write ? `pushes to ${many(cs.write, 'repository', 'repositories')}` : 'read-only')] : null].flat().filter((x) => x !== null));
    const users = credUsers(d, tr.dataset.res.slice('Credential/'.length));
    const cname = tr.dataset.res.slice('Credential/'.length);
    if (tr.children[1]) tr.children[1].append(' ', h('a', { class: 'small', href: `#connections?credential=${encodeURIComponent(cname)}`, 'data-cred-connection': cname, onclick: (e) => e.stopPropagation(), title: 'This sign-in with what dop reads through it and the agents that have its tools' }, 'Connection →'));
    tr.insertBefore(h('td', { 'data-cred-used': String(users.length) }, users.length
      ? users.map((u, i) => [i ? ', ' : 'used by ', h('a', { href: usedHref(u), onclick: (e) => e.stopPropagation() }, `${u.kind} ${u.name}`)])
      : h('span', { class: 'pill you', 'data-cred-unused': '' }, 'unused')), tr.lastChild);
    // its last check (the Checks table has them all, with their history): one line on its row (owner 2026-12-30)
    const pr = probes ? probes.find((x) => x.credential === cname) : null;
    tr.insertBefore(h('td', { class: 'small', 'data-cred-last': pr ? probeState(pr) : 'none' }, pr ? [h('span', { class: `acheck ${probeState(pr)}` }, PROBE_WORD[probeState(pr)]), pr.at ? h('span', { class: 'muted' }, ` · checked ${ago(pr.at)}`) : null] : h('span', { class: 'muted' }, 'not checked yet')), tr.lastChild);
  }
  // one group at a time by the address (#connections/audit/stored|keys|cloud|models|unused|checks); All is one list
  const only = ['stored', 'keys', 'cloud', 'models', 'unused', 'checks'].includes(rest) ? rest : null;
  const n = conns ? conns.connections.length : null;
  const toEnter = conns ? (conns.placeholders || []).length : 0;
  const counts = { stored: n, keys: creds.querySelectorAll('tr[data-res^="Credential/"]').length, cloud: cloud.count ?? null, models: sysv ? (sysv.models || []).length : null, unused: sysv ? (sysv.unused || []).length : null, checks: probes ? probes.length : null };
  // the filters as Connected's (owner 2026-12-30, #484): one line, quiet counts, the views on the right
  const chip = (id, label) => h('a', { class: `chip${(only || 'all') === id ? ' on' : ''}`, href: `#connections/audit${id === 'all' ? '' : `/${id}`}`, role: 'button', 'aria-pressed': String((only || 'all') === id), 'data-cred-filter': id, 'data-n': id === 'all' || counts[id] === null ? null : String(counts[id]) },
    label, id === 'all' || counts[id] === null ? null : [' ', h('span', { class: `cn-cn${id === 'unused' && counts[id] ? ' warn' : ''}` }, String(counts[id]))]);
  const filters = h('div', { class: 'chips cn-filters', role: 'group', 'aria-label': 'Show the sign-ins', 'data-cred-filters': '' },
    chip('all', 'All'), chip('stored', 'Stored by dop'), chip('keys', 'Tokens & keys'), chip('cloud', 'Keyless / cloud'), chip('models', 'Used by models'), chip('unused', 'Unused'), chip('checks', 'Checks'));
  const bar = h('div', { class: 'cn-bar', 'data-cn-bar': '' }, filters, cnViews('audit', { signIns: sgnAll(sysv) }));
  const head = cnHead('connected', sysv ? { n: sysv.systems.length, look: sysv.systems.filter((g) => g.state !== 'ok').length } : {});
  // the one quiet line (owner 2026-12-30): this is dop → others; others → dop is Tokens for dop. The rest is in Help.
  const foot = h('p', { class: 'muted small sgn-foot', 'data-direction': 'out' }, 'What lets others into dop: ', h('a', { href: '#settings/access/tokens' }, 'Tokens for dop →'), ' · ', h('a', { href: '#help/connections', 'data-sgn-help': '' }, 'How this works'));
  const hint = cliHint(cliV, cliSt);
  if (!only) {
    const rows = signInRows({ d, conns, probes, cliSt, cloud, sysv, usesOf });
    shell([...head, bar, hint, signInList(rows, { conns, probes, cloud }), foot]);
    return;
  }
  const stored = signGroup('stored', 'indigo', 'Stored by dop', n === null ? 'not read' : `${n} set`, false,
    toEnter ? h('div', { class: 'row sec-meta' }, h('span', { class: 'pill warn', 'data-stored-to-enter': String(toEnter), title: 'Copied without the secret: enter it again' }, `${toEnter} without a secret`)) : null,
    conns ? (conns.connections.length || toEnter ? connTable(conns, usesOf) : h('div', { class: 'empty', 'data-stored-none': '' }, 'dop stores no connection for this profile yet. ', h('a', { href: '#connections/add', 'data-connect-link': '' }, 'Connect a system'), '.'))
      : h('div', { class: 'empty' }, 'The connections could not be read now.'));
  if (n !== null) stored.dataset.storedCount = String(n);
  const groups = { stored, keys: () => signGroup('keys', 'slate', 'Tokens & keys', 'stored secret', false, creds), cloud: () => signGroup('cloud', 'teal', 'Cloud accounts', 'keyless', false, ...cloud),
    models: () => (sysv ? modelSignInGroups(sysv)[0] : h('div', { class: 'empty' }, 'The model sign-ins could not be read now.')), unused: () => (sysv ? modelSignInGroups(sysv)[1] : h('div', { class: 'empty' }, 'The unused sign-ins could not be read now.')),
    checks: () => signGroup('checks', 'green', 'Checks', probes ? `${probes.length} checked` : 'not read', false, probes ? credChecks(probes) : h('div', { class: 'empty' }, 'The checks could not be read now.')) };
  shell([...head, bar, hint, only === 'stored' ? stored : groups[only](), foot]);
}

/** Every sign-in's count on the view switch: the sign-ins of the systems and the unused ones (as Connected counts). */
const sgnAll = (sysv) => (sysv ? sysv.systems.reduce((n, g) => n + g.signIns.filter((c) => c.credential).length, 0) + (sysv.unused || []).length : undefined);
/** An address of a stored connection, in one short line (its URL, site, host, account…). */
const connAddr = (c) => { const p = c.public || {}; return p.url || p.site || p.host || p.account || p.org || p.project || Object.values(p).find((v) => typeof v === 'string' && v) || '—'; };
/** A value older than this is flagged on its row (a rotation is due). */
const SGN_OLD = 90 * 86_400_000;
/** The order of the states on Every sign-in: what needs a look first. */
const SGN_RANK = { failing: 0, unset: 1, unknown: 2, off: 3, ok: 4 };
let sgnSort = 'status';
/**
 * The rows of Every sign-in (owner 2026-12-30 «экран сделай покрасивей»): every stored connection, Credential and
 * keyless cloud account as one row each, with the same facts the groups show: its system, kind, scope, last check
 * (a dot), when its value was set, and what a person can do on it (Check now, Rotate, Open), from what the page read.
 */
function signInRows({ d, conns, probes, cliSt, cloud, sysv, usesOf }) {
  const out = [];
  const byName = new Map((conns ? conns.connections : []).map((c) => [c.name, c]));
  const models = new Set(sysv ? (sysv.models || []).map((x) => x.name) : []);
  const unused = new Set(sysv ? (sysv.unused || []).map((x) => x.name) : []);
  const sysOf = new Map();
  const signOf = new Map();
  for (const g of (sysv ? sysv.systems : [])) for (const c of g.signIns) if (c.credential) { sysOf.set(c.credential, g.id); signOf.set(c.credential, c.signIn); }
  const marks = (name) => [models.has(name) ? 'used by models' : null, unused.has(name) ? 'unused' : null].filter(Boolean);
  for (const c of (conns ? conns.connections : [])) {
    const none = untestable(c);
    const state = none || !c.test ? 'unknown' : c.test.ok ? 'ok' : 'failing';
    const u = usesOf(c.name) || c.usedBy || [];
    out.push({ group: 'stored', key: `connection/${c.name}`, name: c.name, provider: c.provider, kind: c.title, scope: connAddr(c), state, marks: marks(c.name),
      check: c.test ? { at: c.test.at, word: c.test.ok ? 'works' : c.test.note } : { word: none ? 'no test for it' : 'not checked yet' },
      set: c.updatedAt || null, used: u.length ? u.join(', ') : null,
      test: none ? null : { conn: c.name }, rotate: `#connection/${encodeURIComponent(c.name)}`, open: `#connection/${encodeURIComponent(c.name)}` });
  }
  for (const x of (conns ? conns.placeholders || [] : [])) {
    out.push({ group: 'stored', key: `placeholder/${x.name}`, name: x.name, provider: x.provider, kind: x.provider, scope: `copied from ${x.from}`, state: 'unset', marks: [],
      check: { word: 'no secret yet' }, set: null, test: null, rotate: connectHref(x.provider, x.name), rotateWord: 'Enter again', open: connectHref(x.provider, x.name) });
  }
  for (const r of d.rows.filter((x) => x.kind === 'Credential').sort((a, b) => a.name.localeCompare(b.name))) {
    const s = d.spec(r) || {};
    const store = s.source && typeof s.source.store === 'string' ? s.source.store : null;
    const conn = store ? byName.get(store) : null;
    const pr = probes ? probes.find((x) => x.credential === r.name) : null;
    const cs = cliSt[r.name];
    const si = signOf.get(r.name);
    const bad = r.status === 'Invalid' ? 'needs a fix' : r.secret && r.secret.set === false ? 'secret missing' : cs && cs.gone ? 'source gone' : cs && cs.offline ? 'helper offline' : cs && cs.stale ? 'no longer works' : null;
    const ps = pr ? probeState(pr) : si ? (si.state === 'ok' ? 'ok' : si.state === 'failing' ? 'failing' : 'unchecked') : 'unchecked';
    const state = bad || ps === 'failing' ? 'failing' : ps === 'ok' ? 'ok' : 'unknown';
    const type = String(s.type || r.type || '');
    out.push({ group: 'keys', key: `Credential/${r.name}`, name: r.name, provider: sysOf.get(r.name) || (type.startsWith('github-app') ? 'github-app' : type.split('-')[0]) || 'other',
      kind: [type, cs ? (cs.reference ? `from ${String(cs.source || '').split(' · ')[0]}` : 'a copy') : null].filter(Boolean).join(' · '),
      scope: (s.repositories || []).length ? s.repositories.join(', ') : store ? `connection ${store}` : '—', state, marks: marks(r.name),
      check: pr ? { at: pr.at, word: bad || (pr.ok ? 'works' : pr.cause || pr.error || 'failing') } : { word: bad || (si && si.state !== 'unknown' ? si.reason : 'not checked yet') },
      set: conn ? conn.updatedAt || null : null, setWord: cs && cs.reference ? 'where it lives' : !store ? '—' : null,
      test: conn && !untestable(conn) ? { conn: store } : null, rotate: store ? `#connection/${encodeURIComponent(store)}` : null, open: `#config/Credential/${encodeURIComponent(r.name)}` });
  }
  for (const a of (cloud.accounts || [])) {
    const st = cloudState(a);
    out.push({ group: 'cloud', key: `CloudAccount/${a.name}`, name: a.name, provider: a.provider, kind: `${CLOUD_NAME[a.provider] || a.provider} · keyless`,
      scope: `${a.provider === 'aws' ? 'account' : 'project'} ${a.target}${a.role || a.serviceAccount ? ` · ${a.role || a.serviceAccount}` : ''}`,
      state: !a.enabled ? 'off' : st[0] === 'ok' ? 'ok' : st[0] === 'bad' ? 'failing' : 'unknown', marks: [],
      check: a.check ? { at: a.check.at, word: st[1] } : { word: st[1] }, set: null, setWord: 'no key',
      test: a.enabled ? { cloud: a.name } : null, rotate: null, open: `#config/CloudAccount/${encodeURIComponent(a.name)}` });
  }
  return out;
}
/** The kinds of Every sign-in, in their order, each with the filter that shows it alone. */
const SGN_GROUPS = [['stored', 'Stored connections', 'Kept encrypted by dop; the value is never shown again'], ['keys', 'Tokens & keys', 'Credentials: what agents, tools and readers sign in with'], ['cloud', 'Cloud accounts', 'Without keys: federation, read-only, 15-minute credentials in memory']];
/**
 * Every sign-in as one list (owner 2026-12-30): grouped by kind, problems first (or by name, or the oldest value
 * first: the header sorts), a sticky header; per row the system, name, kind, scope, last check with its dot and when
 * its value was set; Check now, Rotate and Open on hover (always on a failing row, and on a touch screen).
 */
function signInList(rows, { conns, probes, cloud }) {
  const wrap = h('div', { class: 'sgn', 'data-signins': String(rows.length) });
  if (!rows.length) {
    wrap.append(h('div', { class: 'zero', 'data-signins-none': '' }, h('h3', {}, 'No sign-in yet'),
      h('p', {}, 'Connect a system: its sign-in shows here with its last check. '), h('p', {}, h('a', { href: CN_ADD, 'data-cn-to-add': '' }, 'Open Add →'))));
    return wrap;
  }
  const sorts = {
    status: (a, b) => SGN_RANK[a.state] - SGN_RANK[b.state] || a.name.localeCompare(b.name),
    name: (a, b) => a.name.localeCompare(b.name),
    set: (a, b) => (a.set || Infinity) - (b.set || Infinity) || a.name.localeCompare(b.name),
  };
  const notRead = { stored: !conns, keys: !probes, cloud: cloud.count === undefined || cloud.count === null };
  const th = (k, label, cls) => (k ? h('th', { scope: 'col', class: cls || null, 'aria-sort': sgnSort === k ? 'ascending' : null },
    h('button', { type: 'button', class: `sgn-sort${sgnSort === k ? ' on' : ''}`, 'data-sgn-sort': k, title: { status: 'Problems first', name: 'By name', set: 'The oldest value first' }[k], onclick: () => { sgnSort = k; draw(); } }, label, h('span', { class: 'sgn-ar', 'aria-hidden': 'true' }, sgnSort === k ? '↓' : '')))
    : h('th', { scope: 'col', class: cls || null }, label));
  const row = (x) => {
    const acts = h('div', { class: 'sgn-acts' });
    if (x.test) {
      const b = h('button', { type: 'button', class: 'btn small', 'data-sgn-check': x.key }, 'Check now');
      b.addEventListener('click', () => act(b, async () => {
        if (x.test.cloud) { const r = await api('POST', `/api/cloud/accounts/${encodeURIComponent(x.test.cloud)}/check`, {}); toast(r.ok ? `${x.name}: read-only ✓` : `${x.name}: ${r.readOnly === 'no' ? 'writes are allowed' : r.error || 'not proven read-only'}`); return; }
        const r = await api('POST', '/api/connections/test', { name: x.test.conn }); toast(r.ok ? `${x.name} works: ${r.note}` : `${x.name}: ${r.note}`);
      }));
      acts.append(b);
    }
    if (x.rotate) acts.append(h('a', { class: `btn small${x.state === 'failing' || x.state === 'unset' ? ' pri' : ''}`, href: x.rotate, 'data-sgn-rotate': x.key, title: x.rotateWord ? 'Copied without its secret: enter it again under the same name' : 'Enter the new value: the stored one is replaced, nothing else changes' }, x.rotateWord || 'Rotate'));
    acts.append(h('a', { class: 'btn small ghost', href: x.open, 'data-sgn-open': x.key }, 'Open'));
    const old = x.set && Date.now() - x.set > SGN_OLD;
    return h('tr', { class: `sgn-r${x.state === 'failing' || x.state === 'unset' ? ' hot' : ''}`, 'data-signin-row': x.key, 'data-state': x.state },
      h('td', { class: 'sgn-n' }, sysIcon(x.provider, { state: x.state, tip: sysTip(x.kind, x.state, x.check.word, x.check.at || null) }),
        h('span', { class: 'sgn-nm' }, h('a', { href: x.open, class: 'key' }, x.name), x.marks.map((m) => h('span', { class: `pill${m === 'unused' ? ' you' : ''}`, 'data-sgn-mark': m }, m)))),
      h('td', { class: 'sgn-k', 'data-l': 'Kind' }, x.kind),
      h('td', { class: `sgn-s${x.scope === '—' ? ' muted' : ''}`, 'data-l': 'Scope', title: x.scope === '—' ? null : x.scope }, x.scope),
      h('td', { class: 'sgn-c', 'data-l': 'Last check', 'data-sgn-last': x.state }, sdot(x.state), ' ', x.check.at ? h('span', { title: x.check.word }, ago(x.check.at)) : h('span', { class: 'muted' }, x.check.word),
        x.check.at && x.state === 'failing' ? h('span', { class: 'sgn-why' }, x.check.word) : null),
      h('td', { class: `sgn-a${old ? ' old' : ''}${!x.set && (!x.setWord || x.setWord === '—') ? ' none' : ''}`, 'data-l': 'Rotated', 'data-sgn-set': x.set ? String(x.set) : '', title: old ? 'Older than 90 days: time to rotate it' : null }, x.set ? ago(x.set) : h('span', { class: 'muted' }, x.setWord || '—')),
      h('td', { class: 'sgn-x' }, acts));
  };
  const table = h('table', { class: 'sgn-t', 'data-signin-table': '' });
  const draw = () => {
    table.replaceChildren(h('thead', {}, h('tr', {}, th('name', 'Name'), th(null, 'Kind'), th(null, 'Scope'), th('status', 'Last check'), th('set', 'Rotated', 'sgn-a'), h('th', { scope: 'col' }, h('span', { class: 'vh' }, 'Actions')))),
      ...SGN_GROUPS.map(([g, label, tip]) => {
        const mine = rows.filter((x) => x.group === g).sort(sorts[sgnSort]);
        const look = mine.filter((x) => x.state === 'failing' || x.state === 'unset').length;
        if (!mine.length && !notRead[g]) return null;
        return h('tbody', { 'data-signin-group': g, 'data-n': String(mine.length) },
          h('tr', { class: 'sgn-gh' }, h('th', { colspan: '6', scope: 'colgroup' }, h('a', { href: `#connections/audit/${g}`, title: tip }, label), ' ', h('span', { class: 'tabn mute' }, String(mine.length)),
            look ? [' ', h('span', { class: 'tabn cn-look', title: `${look} need${look === 1 ? 's' : ''} a look` }, String(look))] : null,
            notRead[g] ? h('span', { class: 'muted small sgn-err', 'data-sgn-unread': g }, ' could not be read now · ', h('button', { type: 'button', class: 'linkbtn', onclick: () => refresh() }, 'Try again')) : null)),
          mine.map(row));
      }).filter(Boolean));
  };
  draw();
  wrap.append(table);
  return wrap;
}
/** While Every sign-in reads: its frame and a few quiet lines (only when coming from another page). */
function signInLoading() {
  return [...cnHead('connected'), h('div', { class: 'cn-bar' }, h('div', { class: 'chips cn-filters' }, h('span', { class: 'chip on' }, 'All')), cnViews('audit')),
    h('div', { class: 'sgn sgn-load', 'data-signins-loading': '', 'aria-busy': 'true', 'aria-label': 'Reading the sign-ins' }, [0, 1, 2, 3, 4].map(() => h('div', { class: 'sgn-sk' })))];
}
/**
 * The one hint of Every sign-in about your own CLI sign-ins (owner 2026-12-30): only when dop cannot read them here
 * (no host helper) and none is shared yet; dismissed for this browser. The why is in Help → Connections.
 */
function cliHint(v, st) {
  if (!v || !v.note || v.helper || Object.values(st || {}).some((x) => x && x.reference)) return null;
  if (localStorage.getItem('dop-hint-cli-connect') === 'off') return null;
  const box = h('div', { class: 'sgn-hint', role: 'note', 'data-cli-hint': '' }, h('span', {}, 'Your own gh, git and glab sign-ins: run ', h('code', { 'data-cli-connect-cmd': '' }, 'dop connect'), ' in your terminal to share them. ', h('a', { href: '#help/connections' }, 'How')));
  box.append(h('button', { type: 'button', class: 'sgn-x-btn', 'aria-label': 'Hide this hint', title: 'Hide this hint', 'data-cli-hint-off': '', onclick: () => { localStorage.setItem('dop-hint-cli-connect', 'off'); box.remove(); } }, '×'));
  return box;
}
function cloudSteps(c) {
  const WORD = { token: 'token', exchange: 'exchange', identity: 'identity', writes: 'writes' };
  return h('ol', { class: 'cl-steps', 'data-cloud-steps': '' }, c.steps.map((x) => h('li', { 'data-step': x.step, 'data-ok': String(x.ok) },
    h('span', { class: `m ${x.ok ? 'ok' : 'bad'}`, 'aria-label': x.ok ? 'passed' : 'failed' }, x.ok ? '✓' : '✗'), h('b', {}, WORD[x.step] || x.step), h('span', { class: 's' }, x.detail))));
}
function cloudInventory(v) {
  if (!v) return null;
  const tag = (label, n) => h('span', {}, label, ' ', h('b', {}, String(n)));
  if (v.provider === 'aws') {
    return h('div', { 'data-cloud-inv': 'aws' }, h('div', { class: 'cl-inv' },
      tag('EC2', `${v.totals.ec2}${v.totals.ec2 ? ` (${v.totals.ec2Running} running)` : ''}`), tag('EKS clusters', v.totals.eks), tag('RDS databases', v.totals.rds),
      tag('regions in use', v.regionsInUse.length ? v.regionsInUse.join(', ') : 'none'),
      v.cost && v.cost.amount !== undefined ? tag('this month so far', `${v.cost.amount.toFixed(2)} ${v.cost.unit}`) : null),
      h('div', { class: 'muted', style: 'font-size:12px;margin-top:6px' }, `read ${ago(v.at)}${v.aliases.length ? ` · alias ${v.aliases.join(', ')}` : ''}${v.cost && v.cost.skipped ? ` · cost: ${v.cost.skipped}` : ''}${v.notes.length ? ` · ${v.notes.length} could not be read` : ''}`));
  }
  return h('div', { 'data-cloud-inv': 'gcp' }, h('div', { class: 'cl-inv' },
    tag('enabled services', v.services === null ? '?' : v.services), tag('GKE clusters', v.gke ? v.gke.length : '–'), tag('Compute instances', v.instances ? `${v.instances.total} (${v.instances.running} running)` : '–'),
    v.state ? tag('state', v.state) : null),
    h('div', { class: 'muted', style: 'font-size:12px;margin-top:6px' }, `read ${ago(v.at)}${v.displayName ? ` · ${v.displayName}` : ''}${v.notes.length ? ` · ${v.notes.join('; ')}` : ''}`));
}
/** A read that did not work: a calm line with its time and the reason in short (the whole text on hover). */
function cloudReadWarn(e) {
  const short = e.error.split(/[:.]/)[0].slice(0, 80);
  return h('div', { class: 'why', style: 'margin-top:8px', title: e.error, 'data-cloud-read-warn': '' }, `The last read did not work (${ago(e.at)}, ${hm(e.at)}): ${short}. The next look is at the next interval; Check access shows where it stops.`);
}
function cloudCard(a, poll) {
  const st = cloudState(a);
  const out = h('div', { 'data-cloud-result': '' });
  const check = h('button', { class: 'btn pri', 'data-cloud-check': a.name, disabled: a.enabled ? null : '' }, 'Check access');
  const read = h('button', { class: 'btn', 'data-cloud-read': a.name, disabled: a.enabled ? null : '' }, 'Read now');
  check.addEventListener('click', () => act(check, async () => { const r = await api('POST', `/api/cloud/accounts/${encodeURIComponent(a.name)}/check`, {}); toast(r.ok ? `${a.name}: read-only ✓` : `${a.name}: ${r.readOnly === 'no' ? 'writes are allowed' : r.error || 'not proven read-only'}`); }));
  read.addEventListener('click', () => act(read, () => api('POST', `/api/cloud/accounts/${encodeURIComponent(a.name)}/read`, {}), `${a.name} read`));
  const c = a.check;
  return h('div', { class: 'card cl-acct', 'data-cloud-account': a.name, 'data-provider': a.provider, 'data-state': st[1] },
    h('div', { class: 'hd' }, cloudMono(a.provider), h('h3', {}, a.title), h('span', { class: `pill cl-ro ${st[0]}`, 'data-cloud-state': st[0] || 'none' }, st[1]),
      poll ? h('span', { class: 'pill zero', title: 'Read by a poller: plain code, no model call, no AI cost' }, `poller · ${poll.today.runs} ${poll.today.runs === 1 ? 'check' : 'checks'} · $0`) : null,
      a.environment ? h('span', { class: 'pill' }, a.environment) : null),
    h('dl', {},
      h('dt', {}, CLOUD_NAME[a.provider]), h('dd', { class: 'odm' }, a.provider === 'aws' ? `account ${a.target}${a.region ? ` · ${a.region}` : ''}` : `project ${a.target}`),
      h('dt', {}, a.provider === 'aws' ? 'Role' : 'Acts as'), h('dd', { class: 'odm' }, a.role || a.serviceAccount || 'the federated identity itself (no service account)'),
      h('dt', {}, 'dop signs as'), h('dd', { class: 'cl-sub', 'data-cloud-sub': '' }, a.subject),
      h('dt', {}, 'Mode'), h('dd', {}, 'read-only · credentials of 15 minutes, in memory only · nothing stored'),
      c ? [h('dt', {}, 'Last check'), h('dd', {}, `${ago(c.at)} by ${c.by}${c.validUntil && c.validUntil > Date.now() ? ` · credentials in memory until ${hm(c.validUntil)}` : ''}${c.how ? ` · writes probed with ${c.how}` : ''}`)] : null),
    c ? cloudSteps(c) : null,
    c && c.error ? h('div', { class: 'ferr', style: 'margin-top:8px', 'data-cloud-error': '' }, c.error) : null,
    cloudInventory(a.inventory),
    a.readError ? cloudReadWarn(a.readError) : null,
    h('div', { class: 'acts' }, check, read, h('a', { class: 'btn ghost', href: `#config/CloudAccount/${encodeURIComponent(a.name)}` }, 'Its settings')), out);
}
/** The form: provider, ids → the templates to run in the cloud, then the proposal (W1: a person approves it). */
function cloudForm(cl) {
  let prov = 'aws';
  const box = h('div', { 'data-cloud-form': '' });
  const tpl = h('div', { class: 'cl-tpl', 'data-cloud-templates': '' });
  const field = (key, label, attrs = {}) => h('label', {}, label, h('input', { type: 'text', 'data-f': key, autocomplete: 'off', spellcheck: 'false', ...attrs }));
  const draw = () => {
    const common = [field('name', 'Name in dop', { placeholder: prov === 'aws' ? 'prod-aws' : 'prod-gcp', required: '' }), field('title', 'Title (optional)'), field('environment', 'Environment (optional)', { placeholder: 'prod' })];
    const awsF = [field('accountId', 'AWS account id', { placeholder: '111122223333', inputmode: 'numeric' }), field('role', 'Role name', { value: 'dop-read' }), field('region', 'Region', { value: 'eu-central-1' }), field('regions', 'More regions to count (optional)', { placeholder: 'us-east-1, eu-west-1' }),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', 'data-f': 'costExplorer' }), 'Cost this month (Cost Explorer: USD 0.01 a call, once a day)')];
    const gcpF = [field('projectNumber', 'Project number', { placeholder: '123456789012', inputmode: 'numeric' }), field('projectId', 'Project id', { placeholder: 'acme-prod' }), field('pool', 'Workload Identity pool id', { value: 'dop-pool' }), field('provider', 'Pool provider id', { value: 'dop-oidc' }), field('serviceAccount', 'Service account (optional)', { placeholder: 'dop-read@acme-prod.iam.gserviceaccount.com' })];
    const pick = (p) => h('button', { type: 'button', class: `chip`, 'aria-pressed': String(prov === p), 'data-cloud-provider': p, onclick: () => { prov = p; tpl.replaceChildren(); draw(); } }, cloudMono(p), ` ${CLOUD_NAME[p]}`);
    const show = h('button', { class: 'btn pri', 'data-cloud-show': '' }, 'Show the templates');
    show.addEventListener('click', async () => {
      const v = Object.fromEntries([...box.querySelectorAll('[data-f]')].map((i) => [i.dataset.f, i.type === 'checkbox' ? i.checked : i.value.trim()]));
      const spec = { provider: prov, mode: 'read-only', ...(v.title ? { title: v.title } : {}), ...(v.environment ? { environment: v.environment } : {}) };
      if (prov === 'aws') spec.aws = { accountId: v.accountId, roleArn: `arn:aws:iam::${v.accountId}:role/${v.role || 'dop-read'}`, region: v.region, ...(v.regions ? { regions: [v.region, ...v.regions.split(/[\s,]+/).filter(Boolean)].filter((x, i, a) => a.indexOf(x) === i) } : {}), ...(v.costExplorer ? { costExplorer: true } : {}) };
      else spec.gcp = { projectNumber: v.projectNumber, ...(v.projectId ? { projectId: v.projectId } : {}), pool: v.pool, provider: v.provider, ...(v.serviceAccount ? { serviceAccount: v.serviceAccount } : {}) };
      show.disabled = true;
      try { tpl.replaceChildren(cloudTemplatesView(await api('POST', '/api/cloud/templates', { name: v.name, spec }), v.name)); } catch (e) { tpl.replaceChildren(h('div', { class: 'ferr', 'data-cloud-form-error': '' }, e.message)); } finally { show.disabled = false; }
    });
    box.replaceChildren(h('div', { class: 'cl-prov', role: 'group', 'aria-label': 'Cloud' }, pick('aws'), pick('gcp')),
      h('div', { class: 'cl-form' }, ...common, ...(prov === 'aws' ? awsF : gcpF)), h('div', { class: 'row' }, show), tpl);
  };
  draw();
  return blk('connect', 'indigo', 'Connect a cloud account',
    h('p', { class: 'muted', style: 'margin:0 0 6px' }, 'You give no key. Fill in the ids, run the template in your cloud (it makes a role or a pool that trusts only this dop and only this account name), then propose the account here. A person approves it; then Check access proves it is read-only.'),
    cl.issuer ? null : h('p', { class: 'why' }, 'The issuer of this dop has no signing key yet: the templates show https://dop.example.com until DOP_OIDC_ISSUER and DOP_OIDC_KEYS are set.'),
    box);
}
function cloudTemplatesView(t, name) {
  let cur = t.files[0].id;
  const pre = h('pre', { 'data-cloud-template-text': '' });
  const tabs = h('div', { class: 'itabs', role: 'tablist', 'aria-label': 'Template' });
  const copy = h('button', { class: 'btn', 'data-cloud-copy': '' }, 'Copy');
  const draw = () => {
    const f = t.files.find((x) => x.id === cur);
    pre.textContent = f.text;
    tabs.replaceChildren(...t.files.map((x) => h('a', { href: '#connections/audit/cloud', role: 'tab', class: x.id === cur ? 'on' : '', 'aria-selected': String(x.id === cur), 'data-cloud-template': x.id, onclick: (e) => { e.preventDefault(); cur = x.id; draw(); } }, x.title)));
  };
  copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(pre.textContent); toast('copied'); } catch { toast('select and copy it by hand'); } });
  draw();
  const why = h('input', { type: 'text', placeholder: 'why (kept in the history)', 'aria-label': 'why', 'data-cloud-why': '' });
  const propose = h('button', { class: 'btn pri', 'data-cloud-propose': '' }, t.tier === 'W1' ? 'Propose this account' : 'Save');
  propose.addEventListener('click', () => act(propose, async () => {
    const r = await api('POST', '/api/config/save', { yaml: t.yaml, why: why.value || `connect cloud account ${name}` });
    toast(r.status === 'proposed' ? `proposal #${r.id}: a person approves it` : `${name} saved`);
  }));
  return h('div', {},
    h('div', { class: 'cl-iss' }, h('dl', {}, h('dt', {}, 'Token subject (sub)'), h('dd', { class: 'cl-sub' }, t.subject), h('dt', {}, 'Audience (aud)'), h('dd', { class: 'cl-sub' }, t.audience), h('dt', {}, 'Issuer (iss)'), h('dd', { class: 'cl-sub' }, t.issuer || 'not set'))),
    tabs, pre, h('div', { class: 'row' }, copy),
    h('p', { class: 'muted', style: 'margin:12px 0 4px' }, 'The resource dop keeps (no secret in it):'), h('pre', { class: 'draft', 'data-cloud-yaml': '' }, t.yaml),
    t.why && t.why.length ? h('p', { class: 'why' }, `Needs approval (W1): ${t.why.join('; ')}.`) : null,
    h('div', { class: 'row', style: 'gap:8px' }, why, propose));
}
/** Cloud accounts: keyless, by federation, read-only. Parts of Credentials. */
async function cloudParts() {
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  const [cl, pl, props] = await Promise.all([api('GET', '/api/cloud'), api('GET', '/api/pollers?range=24h').catch(soft), api('GET', '/api/config/proposals').catch(() => [])]);
  const poll = (a) => (pl && pl.components ? pl.components.find((x) => x.id === a.poller) || null : null);
  const fresh = (props || []).filter((p) => p.kind === 'CloudAccount');
  const iss = cl.issuer;
  return Object.assign([
    fresh.length ? blk('proposed', 'amber', `Waiting for approval (${fresh.length})`, fresh.map((p) => proposalBox(p))) : null,
    blk('accounts', 'slate', `Accounts (${cl.accounts.length})`,
      cl.accounts.length ? cl.accounts.map((a) => cloudCard(a, poll(a))) : h('div', { class: 'empty', 'data-cloud-none': '' }, 'No cloud account is connected. Connect one below.')),
    cloudForm(cl),
    blk('issuer', 'slate', 'dop\'s identity (OIDC issuer)', iss
      ? h('div', { class: 'cl-iss', 'data-cloud-issuer': '' },
        h('dl', {}, h('dt', {}, 'Issuer'), h('dd', { class: 'cl-sub' }, iss.issuer),
          h('dt', {}, 'Discovery'), h('dd', {}, h('a', { href: iss.discovery, target: '_blank', rel: 'noopener', class: 'cl-sub' }, iss.discovery)),
          h('dt', {}, 'Keys (JWKS)'), h('dd', {}, h('a', { href: iss.jwksUri, target: '_blank', rel: 'noopener', class: 'cl-sub' }, iss.jwksUri)),
          ...iss.keys.map((k) => [h('dt', {}, `${cap(k.role)} key`), h('dd', { class: 'cl-sub', 'data-cloud-key': k.role }, `RS256 · RSA ${k.bits} · kid ${k.kid}`)])))
      : h('div', { class: 'why', 'data-cloud-issuer': 'none' }, cl.why || 'No issuer here.'))], { count: cl.accounts.length, accounts: cl.accounts });
}
