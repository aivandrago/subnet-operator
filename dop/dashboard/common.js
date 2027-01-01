// dop · what the areas of the page share (every area but Help and #device loads it first). A part of the page
// (UI_PARTS in shell.js); it uses the page's helpers, read when it runs.
'use strict';
// one colour per operator, everywhere the same
const OPS = { devops: ['DO', 'DevOps', 'do', 'works your tickets'], skt: ['SK', 'SKT', 'sk', 'kernel tuning'], subnet: ['SN', 'Subnet', 'sn', 'IP space'], alert: ['AL', 'Alert', 'al', 'alert rules'], alertmanager: ['AM', 'Alertmanager', 'am', 'firing alerts'], datadog: ['DD', 'Datadog', 'am', 'monitors in alert'], finops: ['FO', 'FinOps', 'fo', 'cloud cost'], ward: ['WD', 'Ward', 'wd', 'security score'], kurwadb: ['KW', 'KurwaDB', 'kw', 'embedded store'] };
const opOf = (t) => OPS[t] || [String(t).slice(0, 2).toUpperCase(), String(t), 'ot', ''];
const OP_ICON = {
  devops: { t: 'M12 2.6l8.1 4.7v9.4L12 21.4l-8.1-4.7V7.3z', l: 'M12 2.6l8.1 4.7v9.4L12 21.4l-8.1-4.7V7.3zM12 8.6a3.4 3.4 0 1 1 0 6.8a3.4 3.4 0 1 1 0-6.8' },
  skt: { t: 'M6 12.6a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 1 1 0-4.8M12 5.6a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 1 1 0-4.8M18 10.1a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 1 1 0-4.8',
    l: 'M6 3.5v9.1M6 17.4v3.1M12 3.5v2.1M12 10.4v10.1M18 3.5v6.6M18 14.9v5.6M6 12.6a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 1 1 0-4.8M12 5.6a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 1 1 0-4.8M18 10.1a2.4 2.4 0 1 1 0 4.8a2.4 2.4 0 1 1 0-4.8' },
  subnet: { t: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6z', l: 'M10.5 3h3A1.5 1.5 0 0 1 15 4.5v2A1.5 1.5 0 0 1 13.5 8h-3A1.5 1.5 0 0 1 9 6.5v-2A1.5 1.5 0 0 1 10.5 3zM4.5 16h3A1.5 1.5 0 0 1 9 17.5v2A1.5 1.5 0 0 1 7.5 21h-3A1.5 1.5 0 0 1 3 19.5v-2A1.5 1.5 0 0 1 4.5 16zM16.5 16h3a1.5 1.5 0 0 1 1.5 1.5v2a1.5 1.5 0 0 1-1.5 1.5h-3a1.5 1.5 0 0 1-1.5-1.5v-2a1.5 1.5 0 0 1 1.5-1.5zM12 8v4M6 16v-2.5a1.5 1.5 0 0 1 1.5-1.5h9a1.5 1.5 0 0 1 1.5 1.5V16' },
  alert: { t: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 1.9H4.4z', l: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 1.9H4.4zM10 21.4h4M12 2.6v2' },
  alertmanager: { t: 'M7 16.5V11.5a5 5 0 0 1 10 0v5l1.5 1.9h-13z', l: 'M7 16.5V11.5a5 5 0 0 1 10 0v5l1.5 1.9h-13zM10.3 21.4h3.4M3 9.5a9 9 0 0 1 2.6-5.3M21 9.5a9 9 0 0 0-2.6-5.3' },
  datadog: { t: 'M7 16.5V11.5a5 5 0 0 1 10 0v5l1.5 1.9h-13z', l: 'M7 16.5V11.5a5 5 0 0 1 10 0v5l1.5 1.9h-13zM10.3 21.4h3.4M3 9.5a9 9 0 0 1 2.6-5.3M21 9.5a9 9 0 0 0-2.6-5.3' },
  finops: { t: 'M12 2.8a9.2 9.2 0 1 1 0 18.4a9.2 9.2 0 1 1 0-18.4', l: 'M12 2.8a9.2 9.2 0 1 1 0 18.4a9.2 9.2 0 1 1 0-18.4M15 8.6h-4.1a1.95 1.95 0 0 0 0 3.9h2.2a1.95 1.95 0 0 1 0 3.9H9M12 6.6v2M12 16.4v2' },
  ward: { t: 'M12 2.7l7.6 2.9v5.6c0 4.7-3.2 8.2-7.6 10.1c-4.4-1.9-7.6-5.4-7.6-10.1V5.6z', l: 'M12 2.7l7.6 2.9v5.6c0 4.7-3.2 8.2-7.6 10.1c-4.4-1.9-7.6-5.4-7.6-10.1V5.6zM8.6 12.1l2.4 2.4l4.6-4.7' },
  // KurwaDB, dop's embedded store (owner 2026-12-26): a database drum of three layers
  kurwadb: { t: 'M4.5 6c0-1.7 3.4-3 7.5-3s7.5 1.3 7.5 3v12c0 1.7-3.4 3-7.5 3s-7.5-1.3-7.5-3z',
    l: 'M4.5 6c0-1.7 3.4-3 7.5-3s7.5 1.3 7.5 3s-3.4 3-7.5 3s-7.5-1.3-7.5-3M4.5 6v12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6M4.5 12c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3' } };
/** A pictogram of OP_ICON (tint + lines) or a line glyph of GLYPH, as an inline svg on the 24 grid. */
function ico24(g, size, w) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  const path = (attrs) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v); s.append(p); };
  if (g.t) path({ d: g.t, class: 'oi-t', fill: 'currentColor' });
  path({ d: g.l, class: 'oi-l', stroke: 'currentColor', 'stroke-width': w || 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  return s;
}
/** Line glyphs of the operator tiles' buttons: its dashboard (a chart) and its settings (a gear). */
const GLYPH = { chart: { l: 'M4 4v16h16M8 15l3.5-4 3 2.5L20 7' },
  gear: { l: 'M12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33a1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z' } };
const badge = (t, lg) => h('span', { class: `ob${lg === 'xl' ? ' xl' : lg ? ' lg' : ''}`, 'data-k': opOf(t)[2], title: opOf(t)[1], 'aria-hidden': 'true', 'data-op-glyph': opOf(t)[0] },
  OP_ICON[t] ? ico24(OP_ICON[t], lg === 'xl' ? 26 : lg ? 19 : 14) : opOf(t)[0]);
const kilo = (n) => (n < 1000 ? String(n) : n < 999_500 ? `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k` : `${(n / 1e6).toFixed(1)}M`);
/**
 * The record mode's newest store backup in words (Health, the store's card and page): its level against the gate (ok,
 * late after 26 h, bad after 50 h or none, accepted: started without one on purpose), the schedule ("daily backup") and
 * when the next one is expected (the last good one plus a period: the cluster does not report its timer).
 */
function storeBackup(b) {
  const span = (d) => { const s = Math.round(d / 1000); return s < 3600 ? `${Math.max(1, Math.round(s / 60))}m` : s < 48 * 3600 ? `${Math.round(s / 3600)}h` : `${Math.round(s / 86400)}d`; };
  const level = b.accepted && !b.lastOkAt ? 'accepted' : !b.ok || b.accepted ? 'bad' : b.stale ? 'late' : 'ok';
  const p = b.periodMs;
  const period = !p ? 'backup' : p === 86400000 ? 'daily backup' : p === 3600000 ? 'hourly backup' : `backup every ${span(p)}`;
  const next = !b.nextAt ? '' : b.nextAt > Date.now() ? `next expected in ${span(b.nextAt - Date.now())}` : `next was due ${ago(b.nextAt)}`;
  return { level, period, next, word: { ok: 'fresh', late: 'late', bad: 'too old', accepted: 'none' }[level] };
}
const STATE = { Done: 'ok', Failed: 'bad', Blocked: 'bad', AwaitingApproval: 'you', Clarifying: 'you', NeedsPlaybook: 'you', Waiting: 'you', Executing: 'run', Verifying: 'run', Planned: 'run', Triaged: 'run', New: '' };
const pill = (s) => h('span', { class: `pill ${STATE[s] ?? ''}` }, s);
/**
 * Where a deep page sits, as a breadcrumb ("Inbox › Jobs › work-77"), owner 2026-12-22: no page has a "← Back to …"
 * line at the top; the menu, the tabs and the browser's Back are the way back (nav still restores the scroll and the
 * state on Back). `parts`: [label, href, attrs?] for the steps up, then the page itself as a string (or nothing).
 */
function crumbTrail(...parts) {
  const out = [];
  parts.filter((x) => x !== null && x !== undefined && x !== '').forEach((x, i) => {
    if (i) out.push(h('span', { class: 'sep', 'aria-hidden': 'true' }, '›'));
    out.push(Array.isArray(x) ? h('a', { href: x[1], ...(x[2] || {}) }, x[0]) : h('b', { 'aria-current': 'page' }, x));
  });
  // a div with the navigation role: the top menu's "nav a" look stays off it
  return h('div', { class: 'kcrumb', role: 'navigation', 'aria-label': 'Where it is', 'data-crumbs': '' }, out);
}
/** Me again after the file was unlocked or locked: the banner follows. */
async function meAgain() { try { me = await api('GET', '/api/me'); } catch { /* the next start */ } }
const WHOLE_HOME_KINDS = [['sign-in', 'Sign-ins'], ['cloud', 'Clouds'], ['kubernetes', 'Kubernetes'], ['ssh-key', 'ssh keys'], ['containers', 'Containers'], ['other', 'Other']];
/** What agents get from the whole home, by kind (names, accounts, scopes, fingerprints; never a value). */
function wholeHomeList(items, added) {
  const xs0 = items || [];
  return [...WHOLE_HOME_KINDS.map(([k, t]) => { const xs = xs0.filter((x) => x.kind === k); return xs.length ? h('div', { class: 'small', 'data-wholehome-kind': k }, h('b', {}, `${t} (${xs.length})`), h('ul', {}, xs.map((x) => h('li', { 'data-wholehome-item': x.id }, added && added.has(x.id) ? h('span', { class: 'pill you' }, 'new') : null, ` ${x.title}`, x.detail ? h('span', { class: 'muted' }, ` · ${x.detail}`) : null)))) : null; }),
    xs0.length ? null : h('p', { class: 'muted small' }, 'No sign-in, profile or key found in that home.')];
}
const hm = (ms) => new Date(ms).toTimeString().slice(0, 5);
function segButtons(cur, opts, key) {
  return h('div', { class: 'seg' }, opts.map(([v, label]) => {
    const b = h('button', { class: `btn${cur === v ? ' pri' : ''}`, [`data-${key}`]: v }, label);
    b.addEventListener('click', () => { localStorage.setItem(`dop-${key}`, v); refresh(); });
    return b;
  }));
}
const httpsLink = (u) => (typeof u === 'string' && /^https:\/\/[^\s@]+$/.test(u) ? u : null);
const LINK_STATE = { open: ['you', 'open'], pr: ['run', 'pull request open'], merged: ['ok', 'merged'], closed: ['', 'closed'] };
const untilText = (m) => (m.mode === 'changed' ? 'until it changes' : m.until ? `until ${new Date(m.until).toISOString().slice(0, 10)}` : 'for good');
/** The ticket of a finding and its state, the task working it, the cluster mute's task: one line, links. */
function findingLinkLine(f) {
  const l = f.link;
  if (!l) return null;
  const st = l.state && LINK_STATE[l.state];
  const url = httpsLink(l.ticketUrl);
  return h('div', { class: 'flink', 'data-flink': f.id },
    l.ticket ? [url ? h('a', { href: url, target: '_blank', rel: 'noopener', 'data-ticketed': l.ticket }, `Ticket ${l.ticket}`) : h('span', { 'data-ticketed': l.ticket }, `Ticket ${l.ticket}`),
      st ? h('span', { class: `pill ${st[0]}`, 'data-ticket-state': l.state }, st[1]) : null] : null,
    l.pr && httpsLink(l.pr) ? h('a', { href: l.pr, target: '_blank', rel: 'noopener', 'data-fix-pr': '' }, 'pull request') : null,
    l.task ? h('span', { 'data-fix-task': l.task }, h('a', { class: 'key', href: `#task/${encodeURIComponent(l.task)}` }, `task ${l.task}`), l.taskState ? ` · ${l.taskState}` : '') : null,
    l.clusterTask ? h('span', { 'data-cluster-task': l.clusterTask }, 'cluster mute ', h('a', { class: 'key', href: `#task/${encodeURIComponent(l.clusterTask)}` }, l.clusterTask), l.clusterTaskState ? ` · ${l.clusterTaskState}` : '') : null);
}
/** The ticket form: the repository (the finding's service's first), the draft, File. Without a Gitea intake: the older draft flow. */
async function ticketForm(f, done, fallback) {
  const o = await api('GET', `/api/findings/${f.id}/ticket-options`);
  if (!o.repos.length) return fallback ? fallback() : h('div', { class: 'fpanel' }, h('p', { class: 'muted' }, 'No Gitea intake can file it: connect one in Connections → Gitea → Reads.'), h('button', { class: 'btn', onclick: done }, 'Close'));
  const sel = h('select', { 'aria-label': 'Repository', 'data-ticket-repo': '' }, o.repos.map((r) => h('option', { value: r.repo }, `${r.repo}${r.suggested ? ' (its service)' : ''}${r.labels.length ? ` · label ${r.labels.join(', ')}` : ''}`)));
  const err = h('div', { class: 'ferr', role: 'alert' });
  const out = h('div', { 'data-dry': '' });
  const go = h('button', { class: 'btn pri', type: 'submit', 'data-ticket-go': '' }, o.dryRun ? 'Show what would be filed' : 'File the ticket');
  return h('form', { class: 'fpanel', 'data-ticket-form': '', onsubmit: async (e) => {
    e.preventDefault(); go.disabled = true;
    try {
      const r = await findingAct('ticket', [f.id], { repo: sel.value });
      const x = r.results[0];
      if (x.dryRun) { out.replaceChildren(h('div', { class: 'pend' }, x.text)); toast('Dry run: nothing was filed'); go.disabled = false; return; }
      toast(x.already ? `It has a ticket already: ${x.link.ticket}` : `Ticket ${x.ticket}: the intake of ${sel.value} works it`); done(); refresh();
    } catch (x) { err.textContent = x.message; go.disabled = false; }
  } },
  h('p', { class: 'muted small', 'data-ticket-why': '' }, o.service ? `About ${o.service} (${o.why}).` : `${cap(o.why)}.`, ' The issue gets its intake\'s label, so dop picks it up; nothing is filed until you confirm.'),
  h('label', { class: 'fl' }, h('span', {}, 'Repository'), sel),
  h('details', { class: 'fdraft' }, h('summary', {}, 'The draft'), h('pre', { class: 'draft' }, `${o.draft.summary}\n\n${o.draft.description}`)),
  h('div', { class: 'row' }, go, h('button', { class: 'btn', type: 'button', onclick: done }, 'Cancel')), out, err);
}
/**
 * Mute · Ticket · Fix for one finding, and its ticket and task. `o.select`: a box for bulk actions; `o.fallback`: the
 * older "Create ticket" flow when no Gitea intake can file; `o.compact`: smaller buttons (a row in a list).
 */
function findingActions(f, o = {}) {
  const panel = h('div', { class: 'fpanelw' });
  const close = () => { panel.replaceChildren(); bar.hidden = false; };
  const open = (el) => { bar.hidden = true; panel.replaceChildren(el); };
  const filed = f.link && f.link.ticket;
  const fixing = f.link && f.link.task;
  const mute = h('button', { type: 'button', class: 'btn', 'data-fa-mute': f.id, title: 'Hide it from the Inbox and the proposals, with a reason', onclick: () => open(muteForm([f.id], !!f.ward, close)) }, 'Mute');
  const ticket = filed ? null : h('button', { type: 'button', class: 'btn', 'data-ticket': f.id, 'data-fa-ticket': f.id, title: o.fileIn ? `Files in ${o.fileIn}${o.dryRun ? ' (dry-run: shows what it would file)' : ''}` : 'An issue in the repository of its service; its intake works it', onclick: async () => {
    open(h('p', { class: 'muted', 'data-draft': '' }, 'Loading…'));
    try { panel.replaceChildren(await ticketForm(f, close, o.fallback ? () => { close(); o.fallback(); return h('span'); } : null)); } catch (e) { toast(e.message); close(); }
  } }, 'Ticket');
  const fix = h('button', { type: 'button', class: 'btn pri', 'data-fa-fix': f.id, 'data-fix-kind': f.fixKind || '', disabled: fixing ? '' : null, title: fixing ? 'A task works it' : fixTitle(f.fixKind), onclick: () => fixFinding(fix, f.id, { slot: panel, show: open, close }) }, 'Fix');
  // what is ticked stays ticked when the page is drawn again (a redraw already on its way when the person ticks)
  const selKey = `${location.hash}|${f.id}`;
  const box = o.select ? h('input', { type: 'checkbox', class: 'fsel', 'aria-label': `Select: ${f.title}`, 'data-fsel': f.id, checked: findingPicked.has(selKey) ? '' : null,
    onchange: () => {
      if (box.checked) findingPicked.add(selKey); else findingPicked.delete(selKey);
      // ticked on a row a redraw had just replaced: carry the tick to the row drawn in its place
      if (!box.isConnected) { const cur = [...document.querySelectorAll('[data-fsel]')].find((c) => c.dataset.fsel === String(f.id)); if (cur && cur.checked !== box.checked) { cur.checked = box.checked; cur.dispatchEvent(new Event('change')); } return; }
      o.select(f, box.checked);
    } }) : null;
  if (box && findingPicked.has(selKey)) queueMicrotask(() => { if (box.checked) o.select(f, true); });
  const bar = h('div', { class: `fact${o.compact ? ' compact' : ''}`, 'data-fact': f.id }, box, mute, ticket, fix);
  // the quick answers (SPEC §5.11.6): an open finding that is not muted
  const closeQ = () => { if (quickHeld && quickHeld.id === f.id) quickHeld = null; close(); quick.hidden = false; };
  const quick = (!f.status || f.status === 'open') && !f.muted ? quickBar(f, (el) => { open(el); quick.hidden = true; }, closeQ, o) : null;
  // a quick form open on this card before a live redraw: open in the new page too
  if (quick && quickHeld && quickHeld.id === f.id && quickHeld.page === location.hash) { open(quickForm(quickHeld.action, [f.id], closeQ, f)); quick.hidden = true; }
  return h('div', { class: 'factw' }, findingLinkLine(f), f.service && !o.noService ? h('div', { class: 'muted small fsvc' }, 'About ', h('a', { href: `#knowledge/node/service/${encodeURIComponent(f.service)}`, 'data-finding-knode': f.service }, f.service)) : null, quick, bar, panel);
}
// ---- quick actions (SPEC §5.11.6, owner 2026-12-30): Not current, Expected, Not needed on every finding row and card,
// one click each (Expected asks a short reason, Not needed where), a toast with Undo, an audit row in core. Several at
// once from the bulk bar, with the count to confirm. Suggest pre-selects one with a line of why; it never applies it.
const QUICK = [
  ['not-current', 'Not current', 'It is over: resolve it now. If the same condition fires again, it reopens as the same finding'],
  ['expected', 'Expected', 'This is how it should be: this exact finding (machine, kind, target) is muted for good with a short reason, listed under Findings → Muted'],
  ['not-needed', 'Not needed', 'Stop this source raising it: its kind on this target, or everywhere; listed under Findings → Muted with Unmute'],
];
const QUICK_WORD = { 'not-current': 'Not current', expected: 'Expected', 'not-needed': 'Not needed' };
/** What Suggest said for a finding, by id: kept through live redraws (the pick stays marked until acted on). */
const quickSug = new Map();
/**
 * The quick form open now, so a live redraw draws it again in the new page (with its typed reason moved over):
 * { page, id } for one finding's (on its card), { page, bulk: true } for the bulk bar's; `action`, `scope`.
 */
let quickHeld = null;
const quickMany = (n) => (n === 1 ? 'finding' : 'findings');
async function quickUndo(u) {
  try { const r = await api('POST', '/api/findings/quick/undo', { undo: true, ...u }); toast(`Undone: ${r.reopened ? `${r.reopened} open again` : ''}${r.reopened && r.unmuted ? ', ' : ''}${r.unmuted ? `${r.unmuted} unmuted` : ''}${!r.reopened && !r.unmuted ? 'nothing to take back' : ''}`); } catch (e) { failed(e); }
  refresh();
}
/** Sends one quick action for these ids; the toast says what happened and has Undo. Returns the answer. */
async function quickRun(action, ids, body) {
  const r = await api('POST', '/api/findings/quick', { action, ids, ...(body || {}) });
  const ok = r.results.filter((x) => x.ok).length, bad = r.results.filter((x) => !x.ok);
  const what = action === 'not-current' ? `Not current: ${ok} resolved` : action === 'expected' ? `Expected: ${ok} muted for good` : `Not needed: ${r.undo.keys.length ? (r.results.find((x) => x.ok) || {}).rule || 'muted' : 'muted already'}${ok > 1 ? ` (${ok} ${quickMany(ok)})` : ''}`;
  const undo = r.undo.ids.length || r.undo.keys.length ? () => quickUndo(r.undo) : undefined;
  toast(`${what}${bad.length ? `; ${bad.length} refused: ${bad[0].error}` : ''}`, undo);
  for (const x of r.results) if (x.ok) quickSug.delete(x.id);
  findingPicked.clear();
  refresh();
  return r;
}
/**
 * The form of Expected (a reason, required) or Not needed (on its target or everywhere, a reason if wanted, and where
 * the real fix is when it is elsewhere), for one finding (`f`) or several (`ids`). `done` closes it.
 */
function quickForm(action, ids, done, f) {
  const n = ids.length;
  const err = h('div', { class: 'ferr', role: 'alert' });
  const reason = h('input', { type: 'text', maxlength: '200', 'data-quick-reason': action,
    ...(action === 'expected' ? { 'aria-required': 'true', placeholder: 'why this is how it should be (required)', 'aria-label': 'Why it is expected' } : { placeholder: 'why (optional)', 'aria-label': 'Why it is not needed' }) });
  const held = quickHeld && quickHeld.action === action ? quickHeld : { scope: 'target' };
  let scope = held.scope || 'target';
  const chips = action === 'not-needed' ? [['target', n > 1 ? 'On their targets' : 'On this target'], ['everywhere', 'Everywhere']].map(([v, t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(v === scope), 'data-quick-scope': v,
    onclick: (e) => { scope = v; held.scope = v; for (const c of chips) c.setAttribute('aria-pressed', String(c === e.currentTarget)); } }, t)) : [];
  const hint = h('div', { 'data-quick-hint': '' });
  const go = h('button', { class: 'btn pri', type: 'submit', 'data-quick-go': action }, action === 'expected' ? (n > 1 ? `Mark ${n} expected` : 'Mark expected') : (n > 1 ? `Stop raising ${n}` : 'Stop raising it'));
  const form = h('form', { class: 'fpanel', 'data-quick-form': action, onsubmit: async (e) => {
    e.preventDefault();
    if (action === 'expected' && !reason.value.trim()) { err.textContent = 'Say in a few words why this is how it should be: the reason is kept with the mute and shown on hover.'; reason.focus(); return; }
    go.disabled = true;
    try { quickHeld = null; await quickRun(action, ids, { ...(reason.value.trim() ? { reason: reason.value.trim() } : {}), ...(action === 'not-needed' ? { scope } : {}) }); done(); } catch (x) { err.textContent = x.message; go.disabled = false; }
  } },
  n > 1 ? h('p', { class: 'muted small', 'data-quick-count': String(n) }, `${n} ${quickMany(n)} selected.`) : null,
  action === 'not-needed' ? h('div', { class: 'fdur', role: 'group', 'aria-label': 'Where' }, h('span', { class: 'muted small' }, 'Where'), chips) : null,
  h('label', { class: 'fl' }, h('span', {}, 'Why'), reason), hint,
  h('div', { class: 'row' }, go, h('button', { class: 'btn', type: 'button', 'data-quick-cancel': '', onclick: done }, 'Cancel')), err);
  // one finding: what each scope holds, and where the real fix is when it is elsewhere (a URL probe in monitoring)
  if (action === 'not-needed' && f) {
    api('GET', `/api/findings/${f.id}/quick`).then((v) => {
      chips[0].textContent = `${v.scopes.target.text.replace(/^.* on /, 'On ')} (${v.scopes.target.open})`;
      chips[1].textContent = `Everywhere (${v.scopes.everywhere.open})`;
      chips[0].title = v.scopes.target.text; chips[1].title = v.scopes.everywhere.text;
      if (v.hint) {
        const tk = h('button', { type: 'button', class: 'btn', 'data-quick-ticket': f.id, title: 'File a ticket for that change instead (or as well)', onclick: async () => {
          try { form.replaceWith(await ticketForm(f, done)); } catch (x) { toast(x.message); }
        } }, 'Create ticket');
        hint.replaceChildren(h('div', { class: 'fq-hint', role: 'note', 'data-quick-fix': v.hint.path || '' }, h('b', {}, 'The real fix is elsewhere. '), v.hint.text,
          ' ', tk));
      }
    }, () => {});
  }
  setTimeout(() => (action === 'expected' ? reason : go).focus(), 0);
  return form;
}
/** Not current on several: the count to confirm first. */
function quickConfirm(ids, done) {
  const n = ids.length;
  const go = h('button', { class: 'btn pri', type: 'button', 'data-quick-go': 'not-current', onclick: () => act(go, async () => { quickHeld = null; await quickRun('not-current', ids); done(); }, null, { redraw: false }) }, `Resolve ${n}`);
  setTimeout(() => go.focus(), 0);
  return h('div', { class: 'fpanel', 'data-quick-form': 'not-current', role: 'alertdialog', 'aria-label': `Resolve ${n} ${quickMany(n)}` },
    h('p', { 'data-quick-count': String(n) }, `Resolve ${n} ${quickMany(n)} as not current? Each one its source reports again comes back as the same finding.`),
    h('div', { class: 'row' }, go, h('button', { class: 'btn', type: 'button', 'data-quick-cancel': '', onclick: done }, 'Cancel')));
}
/** A suggestion's line: the pick and its one-line why, and how it was found. */
function quickWhy(s) {
  return h('span', { class: 'fq-why muted small', 'data-quick-why': s.pick || 'none' },
    s.pick ? [h('b', {}, `Suggested: ${QUICK_WORD[s.pick]}`), ' · '] : 'No clear pick · ', s.why,
    s.by === 'model' ? ` (the model${s.costUsd ? `, $${s.costUsd.toFixed(3)}` : ''})` : s.by === 'rule' ? ' (by the state and the knowledge)' : '');
}
/**
 * The three quick actions of one finding, and Suggest. `open(el)` / `close()`: the panel of the card (shared with
 * Mute, Ticket, Fix). Only for an open finding that is not muted.
 */
function quickBar(f, open, close, o = {}) {
  const why = h('span', { 'data-quick-line': f.id });
  const btns = QUICK.map(([a, label, tip]) => h('button', { type: 'button', class: 'btn', 'data-quick': a, 'data-fid': f.id, title: tip, onclick: (e) => {
    if (a === 'not-current') { act(e.currentTarget, () => quickRun(a, [f.id]), null, { redraw: false }); return; }
    quickHeld = { page: location.hash, id: f.id, action: a, scope: 'target' };
    open(quickForm(a, [f.id], close, f));
  } }, label));
  const mark = (s) => {
    quickSug.set(f.id, s);
    for (const b of btns) { if (b.dataset.quick === s.pick) b.setAttribute('data-suggested', ''); else b.removeAttribute('data-suggested'); }
    why.replaceChildren(quickWhy(s));
  };
  const sug = h('button', { type: 'button', class: 'btn ghost small', 'data-quick-suggest': f.id, title: 'Which of the three fits, with one line of why: by the state and the knowledge, else a small model call (capped). It only marks one; nothing is applied', onclick: async () => {
    sug.disabled = true; sug.textContent = 'Looking…';
    try { const r = await api('POST', '/api/findings/suggest', { ids: [f.id] }); mark(r.items[0]); const hit = btns.find((b) => b.hasAttribute('data-suggested')); if (hit) hit.focus(); } catch (x) { failed(x); }
    finally { sug.disabled = false; sug.textContent = 'Suggest'; }
  } }, 'Suggest');
  const el = h('div', { class: `row rc-act fquick${o.compact ? ' compact' : ''}`, role: 'group', 'aria-label': 'Quick answers', 'data-fquick': f.id }, ...btns, sug, why);
  el.dopSuggest = mark;
  if (quickSug.has(f.id)) mark(quickSug.get(f.id));
  return el;
}
/** "Muted (N)": who, why, until when, and Unmute. Folded. */
function mutedFold(list, key, flat) {
  if (!list || !list.length) return null;
  // `flat`: the list alone (the Muted tab); else opened by hand, it stays open when the page is drawn again (handsOn moves folds over)
  const ul = h('ul', flat ? { class: 'mutedf', 'data-muted-list': key || '' } : {}, list.map((f) => {
      // a rule mute (Not needed) and a mute whose finding is gone are ended by their key (SPEC §5.11.6)
      const byKey = f.rule || (f.gone && f.muted.quick);
      const un = h('button', { type: 'button', class: 'btn ghost', 'data-unmute': f.id || f.key, disabled: f.gone && !byKey ? '' : null,
        onclick: () => act(un, () => (byKey ? api('POST', '/api/findings/quick/undo', { keys: [f.key] }) : findingAct('unmute', [f.id])), byKey && f.rule ? 'Unmuted: its findings are back in the list' : 'Unmuted: it is back in the list') }, 'Unmute');
      const q = f.muted.quick;
      return h('li', { 'data-muted': f.key, ...(q ? { 'data-muted-quick': q } : {}), title: `“${f.muted.reason}” · ${f.muted.by}` },
        h('div', { class: 'mt' }, q ? h('span', { class: `pill ${q === 'expected' ? 'ok' : ''}`, 'data-quick-pill': q }, QUICK_WORD[q]) : null, q ? ' ' : null, h('b', {}, f.title),
          f.rule ? h('span', { class: 'muted', 'data-muted-held': String(f.held) }, ` · holds ${many(f.held, 'open finding')}`) : f.gone ? h('span', { class: 'muted' }, ' · not found now') : null),
        h('div', { class: 'muted small' }, `muted by ${f.muted.by} ${ago(f.muted.at)} · ${untilText(f.muted)} · “${f.muted.reason}”`), un);
    }));
  return flat ? ul : h('details', { class: 'mutedf', 'data-muted-fold': key || '' }, h('summary', {}, `Muted (${list.length})`), ul);
}
/**
 * Several selected: Mute them, or a ticket each (each in the repository of its own service); `o.seen`: Ward findings,
 * Mark seen too. `o.all()`: every finding of the group (owner 2026-12-29, «выделять сразу все в группе»): a "Select all
 * (N)" box heads the group (half-ticked when some are), so Mute, Seen and Ticket each act on all of them at once; Mute
 * and Seen have one Undo for the whole batch (a filed ticket stays in its tracker).
 */
function bulkBar(sel, ward, o = {}) {
  const n = h('b', {});
  const bar = h('div', { class: 'fbulk', 'data-fbulk': '', hidden: '' });
  const panel = h('div', {});
  const every = () => (o.all ? o.all().filter((f) => f && f.id) : []);
  // in the group's order (the order on screen), whatever order they were ticked in
  const ids = () => { const at = new Map(every().map((f, i) => [f.id, i])); return [...sel.keys()].sort((a, b) => (at.has(a) ? at.get(a) : 1e9) - (at.has(b) ? at.get(b) : 1e9)); };
  const allBox = h('input', { type: 'checkbox', 'data-fsel-all': '', 'aria-label': 'Select all in this group' });
  const allText = h('span', {});
  const allEl = h('label', { class: 'fball', 'data-fsel-all-label': '' }, allBox, allText);
  const draw = () => {
    n.textContent = `${sel.size} selected`; bar.hidden = !sel.size;
    const all = every();
    allEl.hidden = all.length < 2;
    allText.textContent = `Select all (${all.length})`;
    const on = all.filter((f) => sel.has(f.id)).length;
    allBox.checked = !!all.length && on === all.length;
    allBox.indeterminate = on > 0 && on < all.length;
  };
  /** Ticks (or unticks) every box of the group on the page, and the ones not drawn yet (a paged list) by their ids. */
  const tickAll = (on) => {
    const all = every();
    const want = new Set(all.map((f) => String(f.id)));
    for (const c of document.querySelectorAll('[data-fsel]')) if (want.has(c.dataset.fsel) && c.checked !== on) { c.checked = on; c.dispatchEvent(new Event('change')); }
    for (const f of all) { if (on) sel.set(f.id, f); else sel.delete(f.id); }
    draw();
  };
  allBox.addEventListener('change', () => tickAll(allBox.checked));
  const clear = () => { sel.clear(); findingPicked.clear(); for (const c of document.querySelectorAll('[data-fsel]')) c.checked = false; draw(); panel.replaceChildren(); };
  const mute = h('button', { type: 'button', class: 'btn', 'data-bulk-mute': '', onclick: () => panel.replaceChildren(muteForm(ids(), ward && [...sel.values()].every((f) => f.ward), () => panel.replaceChildren(), { undo: true })) }, 'Mute…');
  const seen = o.seen ? h('button', { type: 'button', class: 'btn', 'data-bulk-seen': '', onclick: () => act(seen, async () => {
    const picked = ids();
    const r = await findingAct('seen', picked);
    findingPicked.clear();
    const ok = r.results.filter((x) => x.ok).map((x) => x.id);
    toast(`Marked ${ok.length} seen: they come back when they change`, ok.length ? async () => { try { await findingAct('unseen', ok); toast('Undone: they are unseen again'); } catch (e) { toast(e.message); } refresh(); } : undefined);
  }) }, 'Mark seen') : null;
  const tick = h('button', { type: 'button', class: 'btn', 'data-bulk-ticket': '', onclick: () => act(tick, async () => {
    const r = await findingAct('ticket', ids());
    findingPicked.clear();
    const ok = r.results.filter((x) => x.ok && !x.dryRun).length, bad = r.results.filter((x) => !x.ok);
    toast(`${ok} ticket(s) filed${r.results.some((x) => x.dryRun) ? ' (dry run: nothing filed)' : ''}${bad.length ? `; ${bad.length} refused: ${bad[0].error}` : ''}`);
  }) }, 'Ticket each');
  // the quick answers on all of them (SPEC §5.11.6): the count to confirm, one Undo for the batch
  const shut = () => { if (quickHeld && quickHeld.bulk) quickHeld = null; panel.replaceChildren(); };
  const quickOpen = (a) => panel.replaceChildren(a === 'not-current' ? quickConfirm(ids(), shut) : quickForm(a, ids(), shut));
  const quick = QUICK.map(([a, label, tip]) => h('button', { type: 'button', class: 'btn', 'data-bulk-quick': a, title: tip,
    onclick: () => { quickHeld = { page: location.hash, bulk: true, action: a, scope: 'target' }; quickOpen(a); } }, `${label}…`));
  // open before a live redraw: again, once the ticks are back (they come back in a microtask)
  if (quickHeld && quickHeld.bulk && quickHeld.page === location.hash) { const a = quickHeld.action; queueMicrotask(() => queueMicrotask(() => { if (sel.size && quickHeld && quickHeld.bulk) quickOpen(a); })); }
  const sum = h('span', { class: 'muted small', 'data-bulk-suggested': '' });
  const sug = h('button', { type: 'button', class: 'btn ghost', 'data-bulk-suggest': '', title: 'Which quick answer fits each selected finding (at most 100), with one line of why; it only marks them', onclick: () => act(sug, async () => {
    const r = await api('POST', '/api/findings/suggest', { ids: ids().slice(0, 100) });
    const by = {};
    for (const x of r.items) {
      by[x.pick || 'none'] = (by[x.pick || 'none'] || 0) + 1;
      quickSug.set(x.id, x);
      for (const el of document.querySelectorAll(`[data-fquick="${x.id}"]`)) if (el.dopSuggest) el.dopSuggest(x);
    }
    sum.textContent = `Suggested: ${[...QUICK.map(([a]) => a), 'none'].filter((k) => by[k]).map((k) => `${by[k]} ${k === 'none' ? 'no clear pick' : QUICK_WORD[k]}`).join(', ')}${r.costUsd ? ` ($${r.costUsd.toFixed(3)})` : ''}`;
  }, null, { redraw: false }) }, 'Suggest');
  bar.append(n, ...quick, mute, seen || '', tick, sug, h('button', { type: 'button', class: 'btn ghost', 'data-bulk-clear': '', onclick: clear }, 'Clear'), sum);
  queueMicrotask(draw);
  return { el: h('div', { class: 'fbulkw' }, allEl, bar, panel), draw };
}
/** A finding as a compact row of a list (operator pages): severity, title, where it comes from, the actions. */
function findingRow(f, o = {}) {
  const lv = f.data && f.data.level ? f.data.level : f.severity;
  const tone = { critical: 'bad', high: 'bad', medium: 'you', low: '' }[lv] || '';
  const from = f.data && f.data.derived === 'dop' ? 'suggested by dop from FinOps data' : f.data && f.data.by === 'finops' ? 'FinOps Operator' : f.data && f.data.ward ? 'Ward Operator' : null;
  return h('div', { class: 'frow', 'data-finding': f.key, 'data-fid': f.id },
    h('div', { class: 'frh' }, h('span', { class: `pill ${tone}`, 'data-severity': f.severity }, lv || 'finding'), h('b', { class: 'ti' }, f.title)),
    h('p', { class: 'muted small' }, f.proposal, from ? h('span', { class: 'fsrc', 'data-from': from }, ` · ${from}`) : null),
    findingActions(f, o));
}
/** A list of findings with select boxes, a bulk bar and the muted fold: the recommendations of an operator page. */
function findingList(cards, muted, key, o = {}) {
  const sel = new Map();
  const ward = cards.some((f) => f.ward);
  const bulk = bulkBar(sel, ward, { all: () => cards });
  const pick = (f, on) => { if (on) sel.set(f.id, f); else sel.delete(f.id); bulk.draw(); };
  return h('div', { class: 'flist', 'data-flist': key }, bulk.el,
    cards.length ? cards.map((f) => findingRow(f, { select: pick, compact: true })) : h('p', { class: 'od-empty' }, o.empty || 'Nothing to act on.'),
    mutedFold(muted, key));
}
/**
 * The address of Inbox → Findings with a filter: { view, tag, group, topic, rule, sort, q }; view "proposals", group
 * "all", sort "hosts" and empty values are left out. Its sub-tab is ?view= (owner 2026-12-26), never a path part: a
 * finding's own page is #inbox/findings/<key>, and a key may be any word ("filed" too).
 */
const FD_KEYS = ['view', 'group', 'topic', 'tag', 'rule', 'sort', 'q'];
const patternsHref = (f = {}) => {
  const q = new URLSearchParams(FD_KEYS.filter((k) => f[k] && f[k] !== 'all' && !(k === 'sort' && f[k] === 'hosts') && !(k === 'view' && f[k] === 'proposals')).map((k) => [k, f[k]])).toString();
  return `${FD_HOME}${q ? `?${q}` : ''}`;
};
const CLOUD_GRP = { theme: 'Themes', bottleneck: 'Bottlenecks', skt: 'SKT', subnet: 'Subnets', alert: 'Alerts', alertmanager: 'Alertmanager', datadog: 'Datadog', vpa: 'VPA', cost: 'Cost', finops: 'Cloud cost', ward: 'Security', source: 'Operators' };
const opHref = (n) => `${OPS_HOME}/${encodeURIComponent(n)}`;
/** Since when an alert fires: "5m ago", or the time itself when the clocks disagree (a start in the future). */
const sinceText = (iso) => { const t = Date.parse(iso || ''); return !Number.isFinite(t) ? '–' : t > Date.now() ? `${new Date(t).toISOString().slice(0, 16).replace('T', ' ')} UTC` : ago(t); };
/** A server's and a cluster's page: the Status tab of its Knowledge node. */
const serverHref = (n) => `#knowledge/node/host/${encodeURIComponent(n)}?tab=status`;
/** The environment of every place (/api/prod?subjects=1), read when a page of places is drawn: the chip on each row, the choice on its Status tab. */
let fleetEnv = new Map();
const scoreCls = (v) => (v === null || v === undefined ? 'wt' : v >= 85 ? 'ok' : v >= 60 ? 'warn' : 'bad');
const infraMoney = (n, cur) => `${(Math.round(n * 100) / 100).toFixed(2)} ${cur}`;
// ---------------------------------------------------------------- the operators' own dashboards (#op/<type>/<source>[/settings])
// The panels of each operator's dashboard, filled only with what core last read of its objects. A panel the objects have
// nothing for says so: no number is ever made up here.
const DASH = { skt: 'Kernel tuning', alert: 'Alert rule inventory', subnet: 'Subnet inventory', alertmanager: 'Firing alerts', finops: 'Cloud cost', ward: 'Security score' };
const hasDash = (t) => Object.prototype.hasOwnProperty.call(DASH, t);
const dashHref = (type, name, tab) => `#op/${type}/${encodeURIComponent(name)}${tab ? `/${tab}` : ''}`;
const NOT_YET = 'Not reported by this operator yet.';
const clamp = (v) => Math.max(0, Math.min(100, v));
/** A half circle: 0 left, 100% better right; the measured gain on the outer arc, its 95% interval on the inner one. */
function odGauge(v, lo, hi) {
  const seg = (r, a, b, cls) => { const len = Math.PI * r; a = clamp(a); b = clamp(b); return svgEl('path', { class: cls, d: `M${50 - r} 50 A${r} ${r} 0 0 1 ${50 + r} 50`, 'stroke-dasharray': `${(len * (b - a) / 100).toFixed(2)} ${len.toFixed(2)}`, 'stroke-dashoffset': (-len * a / 100).toFixed(2) }); };
  return svgEl('svg', { class: `od-gauge${v === null ? ' idle' : ''}`, viewBox: '0 0 100 56', 'aria-hidden': 'true' }, seg(40, 0, 100, 'track'), v !== null ? seg(40, 0, v, 'val') : null, lo !== null && lo !== undefined ? seg(31, lo, hi, 'ci') : null);
}
/** Lines over time: [{ name, points: [{ at, v }] }], 0 at the bottom. */
function odLines(series, label) {
  const all = series.flatMap((s) => s.points);
  if (!all.length) return null;
  const t0 = Math.min(...all.map((p) => p.at)), t1 = Math.max(t0 + 1, ...all.map((p) => p.at)), top = Math.max(1, ...all.map((p) => p.v));
  const W = 600, H = 150, x = (t) => ((t - t0) / (t1 - t0) * W).toFixed(1), y = (v) => (H - 4 - v / top * (H - 10)).toFixed(1);
  return h('div', { class: 'od-chart' },
    svgEl('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': label },
      [1, 2, 3].map((g) => svgEl('line', { class: 'grid', x1: 0, x2: W, y1: H * g / 4, y2: H * g / 4 })),
      series.map((s, i) => svgEl('polyline', { class: `line s${i % 4}`, points: s.points.map((p) => `${x(p.at)},${y(p.v)}`).join(' '), 'vector-effect': 'non-scaling-stroke' }))),
    h('div', { class: 'od-yaxis' }, h('span', {}, `${Math.round(top)}%`), h('span', {}, '0')),
    h('div', { class: 'od-legend' }, series.map((s, i) => h('span', {}, h('i', { class: `s${i % 4}` }), s.name)), h('span', { class: 'muted' }, `${hm(t0)} – ${hm(t1)}`)));
}
const odEmpty = (text) => h('p', { class: 'od-empty', 'data-empty': '' }, text || NOT_YET);
const odCard = (title, count, sub, ...body) => h('section', { class: 'od-card', 'data-panel': title, 'data-blk': blkName(title), 'data-tone': toneFor(title), style: toneStyle(toneFor(title)) }, h('h4', {}, title, count !== null && count !== undefined && count !== '' ? h('span', { class: 'od-count' }, count) : null), sub ? h('p', { class: 'od-sub' }, sub) : null, body);
const odPill = (cls, text) => h('span', { class: `od-pill ${cls || ''}` }, text);
const sign = (n) => `${n > 0 ? '+' : ''}${n}%`;
function odTable(head, rows, empty, attrs) {
  return h('div', { class: 'od-tw' }, h('table', { class: 'od-t', ...(attrs || {}) }, h('thead', {}, h('tr', {}, head.map((x) => h('th', {}, x)))),
    h('tbody', {}, rows.length ? rows : h('tr', {}, h('td', { colspan: String(head.length), class: 'od-empty' }, empty || NOT_YET)))));
}

/** A table of many rows, 50 at a time with "Show more" in its last row (500 rules or machines are not 500 rows at once). */
function pagedTable(head, items, key, row, empty, attrs) {
  const t = odTable(head, items.length ? [h('tr')] : [], empty, attrs);
  if (items.length) { const tb = t.querySelector('tbody'); tb.replaceChildren(); GK.list(tb, items, row, { key, page: 50, wrap: (b) => h('tr', { class: 'od-more' }, h('td', { colspan: String(head.length) }, b)) }); }
  return t;
}

// ---------------------------------------------------------------- KurwaDB: dop's embedded store as an operator (owner 2026-12-26)
/**
 * A card on Fleet → Operators beside dop core (its own drum icon and colour; Healthy, Degraded when the backup is too old,
 * Down when it cannot be written) and its page #op/kurwadb/<profile>: the cluster's health, the writer lease, the newest backup, the
 * writes and the tables. Only the profile it is opened in, never another (profiles are isolated). Data: GET /api/store/metrics; nothing is guessed.
 */
const KW_SETTINGS = '#settings/infrastructure/health/store';
const kwHref = (profile) => `#op/kurwadb/${encodeURIComponent(profile || (me && me.workspace) || '')}`;
/** Down: the store cannot be written. */
const KW_RECORD = { healthy: ['ok', 'Healthy'], degraded: ['warn', 'Degraded'], down: ['bad', 'Down'] };
const WARD_SEV = ['critical', 'high', 'medium', 'low', 'info'];
const WARD_SHORT = { critical: 'crit', high: 'high', medium: 'med', low: 'low', info: 'info' };
/** @type {GKField[]} The filter of the page, in the address (GK in grouped.ts reads and writes it). */
const WARD_Q = [['cluster', 'list'], ['sev', 'list', 'sev', WARD_SEV], ['cat', 'list'], ['fresh', 'flag', 'new'], ['muted', 'off'], ['q', 'str'], ['g', 'str'], ['t', 'list']];
const wardHref = (source, f = {}) => `${dashHref('ward', source)}${GK.query(WARD_Q, { ...GK.blank(WARD_Q), ...f })}`;
const wardPill = (lv, n, long) => GK.pill(`sv-${lv}`, long ? `${n} ${lv}` : `${n} ${WARD_SHORT[lv]}`, `${n} ${lv}`, { 'data-sev-count': lv });
const wardPills = (c, long) => WARD_SEV.filter((l) => c[l]).map((l) => wardPill(l, c[l], long));
/** The severities of a cluster as one bar: critical, high, medium, low (with info), in proportion. */
function wardSeg(c, label) {
  const parts = [['critical', c.critical || 0], ['high', c.high || 0], ['medium', c.medium || 0], ['low', (c.low || 0) + (c.info || 0)]];
  return GK.seg(parts.map(([l, n]) => [`sv-${l}`, n, l]), label, { 'data-ward-seg': parts.map((p) => p[1]).join(',') });
}

// ---- Alert Operator
const SEV = { critical: 'bad', warning: 'warn', info: 'wt' };
const KIND_LABEL = { company: 'company', department: 'department', team: 'team', service: 'service', repo: 'repo', env: 'environment', cloud: 'cloud account', host: 'host', cluster: 'cluster', runner: 'CI runner' };
/** What a fact is about: optional chips of Quick add (kept with the fact). */
const FACT_TOPICS = [['rule', 'Rule'], ['where', 'Where things live'], ['contact', 'Contact'], ['howto', 'How-to']];
/** The nodes of the tree as the "where" picker lists them. */
const factNodes = (nodes) => nodes.map((n) => ({ id: n.id, label: `${KIND_LABEL[n.kind] || n.kind} ${n.kind === 'service' ? n.name : n.title}` }));
/** Where a new fact goes when nothing is in view: the company (the one root company), else the first node. */
const companyNode = (nodes) => (nodes.find((n) => n.kind === 'company' && !n.parent) || nodes.find((n) => n.kind === 'company') || nodes[0] || {}).id;
/**
 * Quick add: one line, a fact a person states (confirmed at once: a person wrote it; agents only propose). Where it
 * applies defaults to the node in view; the chips say what it is about. Enter adds it.
 */
function factForm(nodes, preset, o = {}) {
  const sel = dd({ ariaLabel: 'Where it applies', value: preset, attrs: { 'data-fact-node': '' }, minWidth: 240, options: nodes.map((n) => ({ value: n.id, label: n.label })) });
  const text = h('input', { type: 'text', placeholder: o.placeholder || 'Add a fact in plain words, e.g. "Billing deploys only through Argo CD"', 'aria-label': 'Add a fact', 'data-fact-text': '', enterkeyhint: 'done' });
  let topic = '';
  const chips = h('div', { class: 'ktopics', role: 'group', 'aria-label': 'What it is about (optional)' }, FACT_TOPICS.map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', 'data-fact-topic': k, onclick: (e) => {
    topic = topic === k ? '' : k;
    for (const c of chips.children) c.setAttribute('aria-pressed', String(c.dataset.factTopic === topic));
    e.currentTarget.focus();
  } }, label)));
  const always = h('input', { type: 'checkbox', 'data-fact-always': '' });
  const add = h('button', { class: 'btn pri', 'data-fact-add': '' }, 'Add');
  const send = () => {
    if (!text.value.trim()) { text.focus(); return; }
    act(add, async () => {
      const f = await api('POST', '/api/knowledge/facts', { node: sel.value, text: text.value, always: always.checked, ...(topic ? { topic } : {}) });
      text.value = '';
      if (f && f.id) { factJust = { id: f.id, node: f.node || sel.value, text: f.text || '', at: Date.now() }; showJust(); }
      if (o.done) o.done();
    }, 'fact added: the next steps there get it');
  };
  add.addEventListener('click', send);
  text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } });
  if (o.focus) requestAnimationFrame(() => text.focus());
  // the fact just added: its text, Open (its node) and Undo (retired, kept in the history); kept across redraws for a while
  const just = h('div', { class: 'kjust', 'data-fact-just': '', 'aria-live': 'polite' });
  const showJust = () => {
    const f = factJust && Date.now() - factJust.at < 10 * 60_000 ? factJust : null;
    if (!f) { just.replaceChildren(); return; }
    const undo = h('button', { type: 'button', class: 'btn small', 'data-fact-undo': f.id }, 'Undo');
    undo.addEventListener('click', () => act(undo, async () => { await api('POST', `/api/knowledge/facts/${f.id}`, { action: 'retire' }); factJust = null; showJust(); }, `F${f.id} undone: retired, kept in the history`));
    just.replaceChildren(h('span', { class: 'pill ok' }, 'added'), ' ', h('span', { class: 'key' }, `F${f.id}`), ' ', h('span', {}, f.text.length > 120 ? `${f.text.slice(0, 120)}…` : f.text), ' ',
      h('a', { href: rvNodeHref(f.node), 'data-fact-open': f.id }, 'Open'), ' ', undo);
  };
  showJust();
  return h('div', { class: 'kquick-wrap' }, h('div', { class: 'kquick', 'data-fact-form': '' }, text, sel, chips, h('label', { class: 'muted', title: 'every step under this node gets it, not only when the search finds it' }, always, ' always give it'), add), just);
}
/** The fact a person just added with the form (any copy of it shows it): { id, node, text, at }. */
let factJust = null;
const quickHint = () => h('p', { class: 'muted small', 'data-quick-hint': '' }, 'A fact a person adds counts at once: the next steps there get it. Agents only propose; their facts wait under To review. Never put a secret here. In the chat, "remember: …" does the same.');
function knowledgeTplCard(t, team) {
  return h('a', { class: 'card conn tpl', href: `#knowledge/template/${t.id}${team ? `/${encodeURIComponent(team)}` : ''}`, 'data-knowledge-template': t.id },
    h('div', { class: 'body' }, h('div', { class: 'ti' }, t.title), h('div', { class: 'muted' }, t.description),
      h('div', { class: 'small muted', 'data-tpl-size': '' }, `Only the name is needed · the rest is optional: up to ${many(t.size, 'resource')}, ${many(t.facts, 'starter fact')}`)));
}
// ---------------------------------------------------------------- one entity of the tree on its own page (SPEC §5.6.11)
// #knowledge/node/<kind>/<name or node id>: a company, department, team, service (and the repositories, environments,
// cloud accounts, hosts, clusters and runners of the tree) with ALL its facts. Its own sphere: the entity in the middle,
// what is above, below and linked to it around it. The map's popover, the tree, Fleet, tasks and findings lead here.
/** The address of an entity page: by name where that is enough, by the node id for repositories, environments, cloud accounts. */
const knodeHref = (n) => `#knowledge/node/${n.kind}/${encodeURIComponent(['repo', 'env', 'cloud'].includes(n.kind) ? n.id : n.name)}`;
const rvNodeHref = (n) => `#knowledge/node/${n.kind}/${encodeURIComponent(n.id)}`;
const taskStepHref = (task, step) => `#task/${encodeURIComponent(task)}${step ? `?step=${encodeURIComponent(step)}` : ''}`;

// ---------------------------------------------------------------- tokens
const STAGE = { triage: 'Reading a new ticket', plan: 'Writing the plan', work: 'Doing the work', verify: 'Checking the result', report: 'Writing the report', 'slack-sort': 'Slack: is it for the team?', 'chat': 'Answering in the chat', 'external-agent': 'Other agents (kagent): tokens only, their price is not known here', 'slack-reply': 'Slack: drafting a reply', knowledge: 'Knowledge: suggesting values for blanks', 'knowledge-chat': 'Knowledge: answering about a node', 'second-opinion': 'Knowledge: the second opinion', arbiter: 'Knowledge: the arbiter (a third opinion)', failure: 'Why a task failed', autofix: 'Fixing a failed task', recheck: 'Knowledge: re-check after a task', learn: 'Knowledge: learning from finished work', vacuum: 'Knowledge: the vacuum', outbox: 'Outbox: drafting a message', 'chat-issue': 'Chat: drafting an issue', 'ask-suggest': 'Suggesting answers to questions', 'finding-suggest': 'Suggesting on a finding', 'knowledge-discard': 'Knowledge: sorting out drafts', 'cost-explorer': 'AWS Cost Explorer (USD 0.01 a call)' };
function stageTable(u) {
  const part = (x) => (u.total.tokens ? x.tokens / u.total.tokens : 0);
  return h('table', { class: 't', 'data-stages': '' },
    h('tr', {}, h('th', {}, 'What for'), h('th', { class: 'n' }, 'Calls'), h('th', { class: 'n' }, 'Read'), h('th', { class: 'n' }, 'From cache'), h('th', { class: 'n' }, 'Written'), h('th', { class: 'n' }, 'Share'), h('th', { class: 'n' }, 'Estimate')),
    u.stages.map((x) => h('tr', { 'data-stage': x.stage }, h('td', {}, STAGE[x.stage] || x.stage), h('td', { class: 'n' }, String(x.calls)), h('td', { class: 'n' }, kilo(x.input + x.cacheWrite)), h('td', { class: 'n' }, kilo(x.cacheRead)), h('td', { class: 'n' }, kilo(x.output)),
      h('td', { class: 'n' }, `${Math.round(part(x) * 100)}%`), h('td', { class: 'n' }, usd(x.usd)))));
}
const niceMax = (v) => { if (v <= 1) return 1; const p = 10 ** Math.floor(Math.log10(v)); return [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= v); };
const dayName = (t) => new Date(t).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const bucketName = (t, step) => (step === 'hour' ? `${hm(t)}–${hm(t + 3600e3)}` : dayName(t));
const tickName = (t, step) => (step === 'hour' ? hm(t) : dayName(t));
let chartN = 0;
/** Bars per hour or UTC day, stacked when there are several series. Every bucket can be hovered and focused (Tab) for its numbers. */
function barChart(o) {
  // drawn about at the size it is shown (a card is 330–420 px wide), so its text stays readable
  const W = 380, H = o.h || 140, L = 34, R = 4, T = 10, B = 20, n = o.at.length, pw = W - L - R, ph = H - T - B;
  const sums = o.at.map((_, i) => o.series.reduce((x, s) => x + s.values[i], 0));
  const top = niceMax(Math.max(0, ...sums));
  const bw = pw / n, gap = Math.min(4, Math.max(1, bw * 0.22));
  const y = (v) => T + ph - (v / top) * ph;
  const fmt = o.fmt || ((v) => kilo(Math.round(v)));
  const id = `ch${++chartN}`;
  const total = sums.reduce((a, b) => a + b, 0);
  const tip = h('div', { class: 'ctip', 'aria-hidden': 'true' });
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'group', 'aria-labelledby': `${id}t`, 'aria-describedby': `${id}d` },
    sv('title', { id: `${id}t` }, o.title),
    sv('desc', { id: `${id}d` }, `${o.desc} Total ${fmt(total)} over ${o.step === 'hour' ? 'the last 24 hours' : `the last ${n} days`}. Move over a bar, or focus it with Tab, for its numbers.`));
  chartRO?.observe(svg);
  // the middle line only where it is a whole number of items
  for (const v of top >= 2 && Number.isInteger(top / 2) ? [top, top / 2] : [top]) svg.append(sv('line', { class: 'gl', x1: L, x2: W - R, y1: y(v), y2: y(v) }), sv('text', { x: L - 6, y: y(v) + 3.5, 'text-anchor': 'end' }, fmt(v)));
  svg.append(sv('line', { class: 'base', x1: L, x2: W - R, y1: y(0), y2: y(0) }), sv('text', { x: L - 6, y: y(0) + 3.5, 'text-anchor': 'end' }, '0'));
  for (const i of [...new Set([0, Math.floor((n - 1) / 2), n - 1])]) svg.append(sv('text', { x: L + i * bw + bw / 2, y: H - 5, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, tickName(o.at[i], o.step)));
  const show = (i, on) => {
    tip.classList.toggle('on', on);
    if (!on) return;
    tip.replaceChildren(h('b', {}, bucketName(o.at[i], o.step)), ...o.series.map((s) => h('div', {}, `${s.label}: ${fmt(s.values[i])}`)), o.series.length > 1 ? h('div', {}, `total: ${fmt(sums[i])}`) : null);
    tip.style.left = `${((L + i * bw + bw / 2) / W) * 100}%`;
    tip.style.top = `${(y(sums[i]) / H) * 100}%`;
  };
  o.at.forEach((t, i) => {
    let base = 0;
    const x = L + i * bw + gap / 2, w = Math.max(0.5, bw - gap);
    for (const s of o.series) {
      const v = s.values[i];
      if (v <= 0) continue;
      const y0 = y(base), y1 = y(base + v);
      // a 1.5px gap of the surface between two stacked parts
      svg.append(sv('rect', { x, width: w, y: y1, height: Math.max(1, y0 - y1 - (base > 0 ? 1.5 : 0)), rx: Math.min(2, w / 3), fill: s.color }));
      base += v;
    }
    const hit = sv('rect', { class: 'hit', x: L + i * bw, width: bw, y: T, height: ph, tabindex: 0, role: 'img', 'aria-label': `${bucketName(t, o.step)}: ${o.series.map((s) => `${s.label} ${fmt(s.values[i])}`).join(', ')}`, 'data-bucket': i });
    hit.addEventListener('mouseenter', () => show(i, true)); hit.addEventListener('mouseleave', () => show(i, false));
    hit.addEventListener('focus', () => show(i, true)); hit.addEventListener('blur', () => show(i, false));
    svg.append(hit);
  });
  return h('figure', { class: 'chart-card', 'data-chart': o.key, 'data-total': String(Math.round(total)) },
    h('h3', {}, o.title), h('div', { class: 'muted' }, o.desc),
    h('div', { class: 'cwrap' }, svg, tip),
    o.series.length > 1 ? h('div', { class: 'legend' }, o.series.map((s) => h('span', { style: `--c:${s.color}` }, h('i', {}), s.label))) : null);
}
const jobHref = (id) => `#inbox/tasks/${encodeURIComponent(id)}`;
const jobCtxHref = (id) => `${jobHref(id)}/context`;
// ---------------------------------------------------------------- estimates (SPEC §5.10.18)
/** A duration as people read it: "<1 min", "~12 min", "~1.5 h"; durBare without the tilde. */
const etaDur = (ms) => { const m = ms / 60000; if (m < 1) return '<1 min'; if (m < 90) return `~${Math.round(m)} min`; const x = m / 60; return `~${x < 10 ? Math.round(x * 2) / 2 : Math.round(x)} h`; };
const durBare = (ms) => etaDur(ms).replace('~', '');

/** A number as people read it: 4 significant digits, very large or small ones in e-notation. */
const mfmt = (v) => { if (v === null || v === undefined || Number.isNaN(v)) return 'no value'; if (!Number.isFinite(v)) return v > 0 ? '+Inf' : '-Inf'; const a = Math.abs(v); return a !== 0 && (a >= 1e6 || a < 1e-3) ? v.toExponential(3).replace(/\.?0+e/, 'e') : String(Number(v.toPrecision(4))); };
/** A small line chart of [t, v] points, scaled from its own min to its max. */
function mspark(points, label) {
  const p = (points || []).filter((x) => Number.isFinite(x[1]));
  if (p.length < 2) return null;
  const t0 = p[0][0], t1 = p[p.length - 1][0] || t0 + 1, vs = p.map((x) => x[1]);
  const lo = Math.min(...vs), hi = Math.max(...vs), span = hi - lo || Math.abs(hi) || 1;
  const xy = p.map(([t, v]) => `${(((t - t0) / Math.max(1e-9, t1 - t0)) * 200).toFixed(1)} ${(30 - ((v - lo) / span) * 26).toFixed(1)}`);
  return svgEl('svg', { viewBox: '0 0 200 32', preserveAspectRatio: 'none', class: 'mspark', role: 'img', 'aria-label': label || 'chart', 'data-mspark': '' },
    svgEl('title', {}, document.createTextNode(`${label || ''} min ${mfmt(lo)}, max ${mfmt(hi)}`)),
    svgEl('path', { d: `M0 32L${xy.join('L')}L200 32Z`, fill: 'color-mix(in srgb,var(--o-do) 14%,transparent)', stroke: 'none' }),
    svgEl('path', { d: `M${xy.join('L')}`, fill: 'none', stroke: 'var(--o-do)', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }));
}
/** The answer of POST /api/monitoring/query, shown: series with their numbers, a small chart, the query used. */
function monResult(r) {
  if (r.kind === 'logs') return h('div', { 'data-monresult': 'logs' }, h('div', { class: 'muted small' }, `${many(r.lines.length, 'line')} from ${r.connection}${r.more ? ' (more exist)' : ''} · LogQL `, h('code', {}, r.query)),
    h('pre', { class: 'monlog' }, r.lines.map((l) => `${new Date(l.at).toISOString().slice(0, 19)}Z ${l.labels} ${l.line}`).join('\n') || 'no lines'));
  return h('div', { 'data-monresult': r.kind },
    h('div', { class: 'muted small' }, `${many(r.count, 'series', 'series')} from ${r.connection} · PromQL `, h('code', { 'data-promql': '' }, r.query)),
    h('table', { class: 't monres' }, (r.series || []).map((x) => h('tr', {}, h('td', { class: 'key' }, x.labels || '{}'),
      r.kind === 'range' ? [h('td', { class: 'n', 'data-value': '' }, mfmt(x.last)), h('td', { class: 'muted small' }, `min ${mfmt(x.min)} · avg ${mfmt(x.avg)} · max ${mfmt(x.max)}`), h('td', {}, mspark(x.points, x.labels))]
        : h('td', { class: 'n', 'data-value': '' }, mfmt(x.value))))));
}
/** Ask once and show the answer in place (the page is not redrawn, so the answer stays). */
async function monAsk(btn, out, body) {
  btn.disabled = true;
  out.replaceChildren(h('span', { class: 'muted' }, 'asking…'));
  try { out.replaceChildren(monResult(await api('POST', '/api/monitoring/query', body))); }
  catch (e) { out.replaceChildren(h('div', { class: 'err', 'data-monerr': '' }, e.message)); }
  finally { btn.disabled = false; }
}
/** The glyph tile alone (no state ring, no tip): a connection type, a template, a form's kind. A kind without a glyph keeps its letters. */
function glyphTile(g, ac, letters) {
  if (!g || !SYS_GLYPH[g]) return h('span', { class: 'mono', style: `background:${ac}`, 'aria-hidden': 'true' }, letters || '?');
  const tile = h('span', { class: 'mono sysg', style: `background:${ac}`, 'aria-hidden': 'true', 'data-glyph': g });
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  for (const [tag, at] of SYS_GLYPH[g]) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); s.append(e); }
  tile.append(s);
  return tile;
}
const whyFailHash = (days, focus, scope, filt) => {
  const q = [scope && scope.recipe ? `recipe=${encodeURIComponent(scope.recipe)}` : scope && scope.agent ? `agent=${encodeURIComponent(scope.agent)}` : '', days === 30 ? '' : `days=${days}`,
    filt && filt.causes.length ? `cause=${filt.causes.map(encodeURIComponent).join(',')}` : '', filt && filt.open ? 'open=1' : ''].filter(Boolean).join('&');
  return `#tasks/failures${focus ? `/${encodeURIComponent(focus)}` : ''}${q ? `?${q}` : ''}`;
};
/** The hosts a repository is on, as Connections names their systems. */
const REPO_HOSTS = { gitea: 'Gitea', github: 'GitHub', bitbucket: 'Bitbucket' };
/** An Intake document's repositories as a list: the old one-repository form keeps its name as `as`, so nothing that runs changes. */
function asRepoList(spec, name) {
  if (spec.repositories) return spec.repositories.map((r) => ({ ...r }));
  return spec.repository ? [{ repository: spec.repository, as: name }] : [];
}
/** Save an Intake document with a new repository list (a normal save: a second person only where the Policy asks). */
async function saveRepoList(intake, shared, list, why) {
  const res = await api('GET', `/api/config/resources/Intake/${encodeURIComponent(intake)}${shared ? '' : `?workspace=${encodeURIComponent((me && me.workspace) || '')}`}`);
  const doc = JSON.parse(JSON.stringify(res.doc));
  if (!list.length) throw new Error(`Intake ${intake} would read no repository: delete the intake instead`);
  delete doc.spec.repository;
  doc.spec.repositories = list;
  const out = await api('POST', '/api/config/save', { doc, why, ...(shared ? { shared: true } : {}) });
  toast(out && out.status === 'proposed' ? `Saved; it will apply after approval (#${out.id})` : 'Saved: it applies now');
  return out;
}
/**
 * Settings → Budgets (budgets.js, owner 2026-12-31): every budget of the profile. `${BUDGETS_HASH}/<row>` opens a row's
 * edit: day, tasks, agents, chat, knowledge (learning, recheck, vacuum, failures), second, knowledge-chat, autofix, other.
 */
const BUDGETS_HASH = '#settings/budgets';
/** The code host of a knowledge base (or a picker group): its icon and name, e.g. GitHub. A component the Connections pages reuse. */
const kbHostIcon = (host) => { const g = SYS_ICON[host] || SYS_ICON.git; return glyphTile(g[0], g[1]); };
const kbHost = (host) => h('span', { class: 'kb-host', 'data-kb-host': host || 'gitea' }, kbHostIcon(host || 'gitea'), h('span', {}, REPO_HOSTS[host] || host || 'Gitea'));
/**
 * The repository's entry gets the role knowledge-base (a new entry only that role) in the intake of its host: a Gitea
 * intake (Connections → Repositories saves the same way), or the github Intake of that credential (else a new one). A
 * folder becomes its knowledge.include. A normal config save: in force now, or a proposal where the Policy wants one.
 */
async function kbSaveRole(s, repo, know, why) {
  const d = await resourceData();
  if (s.host === 'github') {
    const ghs = d.rows.filter((r) => r.kind === 'Intake' && (d.spec(r) || {}).type === 'github' && (!r.workspace || r.workspace === me.workspace));
    const row = ghs.find((r) => (d.spec(r) || {}).credential === s.credential) || ghs[0];
    if (row) {
      const spec = d.spec(row) || {};
      const list = asRepoList(spec, row.name);
      let one = list.find((r) => r.repository.toLowerCase() === repo.toLowerCase());
      if (!one) list.push(one = { repository: repo, roles: ['knowledge-base'], ...(spec.credential === s.credential ? {} : { credential: s.credential }) });
      one.roles = ['knowledge-base'];
      if (know) one.knowledge = { ...(one.knowledge || {}), ...know };
      return saveRepoList(row.name, !row.workspace, list, why);
    }
    const doc = { apiVersion: 'dop.hypersurgery.dev/v1alpha1', kind: 'Intake', metadata: { name: 'github', workspace: me.workspace }, spec: { type: 'github', credential: s.credential, coordinator: 'coordinator', repositories: [{ repository: repo, roles: ['knowledge-base'], ...(know ? { knowledge: know } : {}) }] } };
    const out = await api('POST', '/api/config/save', { doc, why });
    toast(out && out.status === 'proposed' ? `Saved; it will apply after approval (#${out.id})` : 'Saved: it applies now');
    return out;
  }
  if (s.intake) {
    const row = d.rows.find((r) => r.kind === 'Intake' && r.name === s.intake && (s.shared ? !r.workspace : !!r.workspace)) || d.rows.find((r) => r.kind === 'Intake' && r.name === s.intake);
    const list = asRepoList(d.spec(row) || {}, s.intake);
    let one = list.find((r) => r.repository.toLowerCase() === repo.toLowerCase());
    if (!one) list.push(one = { repository: repo, roles: [] });
    one.roles = [...new Set([...(one.roles || ['tickets']), 'knowledge-base'])];
    if (know) one.knowledge = { ...(one.knowledge || {}), ...know };
    return saveRepoList(s.intake, s.shared, list, why);
  }
  const doc = { apiVersion: 'dop.hypersurgery.dev/v1alpha1', kind: 'Intake', metadata: { name: 'gitea', workspace: me.workspace }, spec: { type: 'gitea', credential: s.credential, labels: ['dop'], coordinator: 'coordinator', repositories: [{ repository: repo, roles: ['knowledge-base'], ...(know ? { knowledge: know } : {}) }] } };
  const out = await api('POST', '/api/config/save', { doc, why });
  toast(out && out.status === 'proposed' ? `Saved; it will apply after approval (#${out.id})` : 'Saved: it applies now');
  return out;
}
/** The parts of the feeds bar, left to right, and their colours: pine, ochre, fog, light fog, lingonberry at the end. */
const FEED_BAR = [['flowing', 'flow'], ['silent', 'sil'], ['paused', 'fog'], ['never', 'fog2'], ['failing', 'fail']];
/** "4 min", "3 h", "2 d": how long ago, short. */
const shortAgo = (ms) => { const m = Math.max(0, Math.floor((Date.now() - ms) / 60e3)); return m < 1 ? 'now' : m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} d`; };
function kpi(attrs, label, value, ctx, viz, go, back) {
  const kl = h('div', { class: 'kl' }, label);
  const kc = h('div', { class: 'kc' }, ctx);
  const name = (typeof label === 'string' ? label : [label].flat()[0]) || 'Tile';
  const { text, openText, ...open } = go || {};
  return flipCard({ key: `kpi:${attrs['data-kpi'] || name}`, label: String(name), cls: 'kpi', attrs,
    front: [kl, h('div', { class: 'kv' }, value), kc, viz ? h('div', { class: 'kviz' }, viz) : null],
    back: back || [h('div', { class: 'fb-h' }, h('b', {}, String(name))), h('p', { class: 'fb-none', style: 'margin:0' }, kc.textContent)],
    open: go ? { ...open, text: text || openText || 'Open' } : null });
}
const kdot = (tone) => h('i', { class: tone, 'aria-hidden': 'true' });
const JOB_WORDS = { failing: 'failing', running: 'running', waiting: 'waiting' };
const JOB_STAGES = ['New', 'Triaged', 'Planned', 'AwaitingApproval', 'Executing', 'Verifying'];
const STAGE_AT = { New: 0, NeedsPlaybook: 0, Clarifying: 1, Waiting: 1, Triaged: 1, Planned: 2, AwaitingApproval: 3, Executing: 4, Verifying: 5 };
const STAGE_WORDS = { New: 'new', Triaged: 'triaged', Clarifying: 'asking the requester', Planned: 'planned', AwaitingApproval: 'waiting for approval', Executing: 'executing', Verifying: 'verifying', Blocked: 'blocked', Failed: 'failed', NeedsPlaybook: 'needs a playbook: you decide', Waiting: 'paused: an answer resumes it' };
let jobsFilter = 'all', jobsScroll = 0, inboxJobs = [], inboxSrc = null;
function jobRow(j) {
  const at = STAGE_AT[j.state];
  return h('a', { class: 'jrow', href: `#task/${encodeURIComponent(j.key)}`, 'data-job': j.key, 'data-jstate': j.js, 'aria-label': `${j.key} ${j.title}: ${JOB_WORDS[j.js]}, ${STAGE_WORDS[j.state] || j.state}, ${shortAgo(j.updated)} ago` },
    h('span', { class: 'jt' }, h('b', {}, j.title || j.key), h('span', { class: 'key' }, j.key)),
    at !== undefined && j.js !== 'failing' ? h('span', { class: 'jsteps', 'aria-hidden': 'true', title: `stage ${at + 1} of ${JOB_STAGES.length}` }, JOB_STAGES.map((_, i) => h('i', { class: i <= at ? 'd' : '' }))) : null,
    h('span', { class: 'js' }, h('span', { class: 'st' }, cap(JOB_WORDS[j.js])), h('span', {}, `${STAGE_WORDS[j.state] || j.state}${at !== undefined && j.js !== 'failing' ? ` · stage ${at + 1} of ${JOB_STAGES.length}` : ''} · ${shortAgo(j.updated)}${j.spent ? ` · ${usd(j.spent)}` : ''}`)));
}
/** The block of the running jobs; drawn again in place when its filter changes. */
function jobsPanel(jobs) {
  const box = h('section', { class: 'jobs', 'data-jobs': '', 'aria-labelledby': 'jobs-h' });
  box.dataset.total = String(jobs.length);
  inboxJobs = jobs;
  fillJobs(box);
  return box;
}
function drawJobs() { const b = document.querySelector('[data-jobs]'); if (b) fillJobs(b); }
function fillJobs(box) {
  const jobs = inboxJobs;
  if (jobsFilter !== 'all' && !jobs.some((j) => j.js === jobsFilter)) jobsFilter = 'all';
  const shown = jobsFilter === 'all' ? jobs : jobs.filter((j) => j.js === jobsFilter);
  const sc = h('div', { class: 'jscroll', tabindex: '0', 'aria-label': `Running tasks, ${shown.length}; scroll for more`, 'data-jobs-list': '' }, shown.map(jobRow));
  const more = h('div', { class: 'jmore', 'data-jobs-more': '', hidden: '' });
  const upd = () => {
    const edge = sc.scrollTop + sc.clientHeight;
    const below = [...sc.children].filter((r) => r.offsetTop + r.offsetHeight / 2 > edge).length;
    more.textContent = below ? `${below} more ↓` : '';
    more.hidden = !below;
    sc.classList.toggle('scrolled', sc.scrollTop > 2);
    sc.classList.toggle('at-end', edge >= sc.scrollHeight - 2);
  };
  sc.addEventListener('scroll', () => { jobsScroll = sc.scrollTop; upd(); }, { passive: true });
  let first = true;
  const settle = () => { if (first && sc.isConnected && sc.clientHeight) { first = false; sc.style.scrollBehavior = 'auto'; sc.scrollTop = jobsScroll; sc.style.scrollBehavior = ''; } upd(); };
  // measured once it is on the page, and again whenever its size changes (the observer is kept with the list)
  sc.ro = new ResizeObserver(settle);
  sc.ro.observe(sc);
  requestAnimationFrame(() => requestAnimationFrame(settle));
  more.addEventListener('click', () => sc.scrollBy({ top: sc.clientHeight * 0.8 }));
  box.replaceChildren(
    h('div', { class: 'jh' }, h('h3', { id: 'jobs-h' }, 'Running tasks'), h('small', { 'data-jobs-count': String(shown.length) }, jobsFilter === 'all' ? String(jobs.length) : `${shown.length} ${JOB_WORDS[jobsFilter]} of ${jobs.length}`),
      jobsFilter !== 'all' ? h('button', { class: 'fchip', 'data-jobs-all': '', onclick: () => { jobsFilter = 'all'; drawJobs(); } }, `${JOB_WORDS[jobsFilter]} only`, h('span', { 'aria-hidden': 'true' }, '×')) : null,
      h('span', { class: 'sp' }), h('a', { href: WK_HOME, 'data-rail-workers': '', class: 'muted', style: 'font-size:12.5px' }, 'Workers →')),
    shown.length ? sc : h('div', { class: 'jempty', 'data-jobs-list': '' }, 'Nothing runs now. New tickets start here by themselves.'),
    shown.length ? more : null);
}
/** Items by UTC day, oldest first, the last one today (older cores send no perDay). */
function perDayOf(items, n) {
  const day = 86_400_000, today = Math.floor(Date.now() / day);
  const out = Array(n).fill(0);
  for (const x of items) { const i = n - 1 - (today - Math.floor(x.at / day)); if (i >= 0 && i < n) out[i]++; }
  return out;
}
/** A bar cut into parts (each a button): hover or focus lifts a part and shows its numbers; a click picks it (`onPick`). */
function segs2(parts, o) {
  const live = parts.filter((p) => p.n > 0);
  const total = live.reduce((a, p) => a + p.n, 0);
  const tip = h('span', { class: 'vtip', 'aria-hidden': 'true' });
  const bar = h('span', { class: 'segs2', role: 'group', 'aria-label': o.label, ...(o.attrs || {}) });
  let acc = 0;
  for (const p of live) {
    const mid = (acc + p.n / 2) / total; acc += p.n;
    const text = `${p.n} ${p.words}`;
    const b = h('button', { type: 'button', class: p.cls, style: `flex-grow:${p.n}`, [o.attr || 'data-seg']: p.k, 'data-n': String(p.n), 'aria-label': `${text}${o.action ? `. ${o.action}` : ''}` });
    const on = () => vtipAt(tip, mid, text), off = () => vtipAt(tip, 0, null);
    b.addEventListener('mouseenter', on); b.addEventListener('mouseleave', off); b.addEventListener('focus', on); b.addEventListener('blur', off);
    if (o.onPick) b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); o.onPick(p.k); });
    bar.append(b);
  }
  if (!total) bar.append(h('span', { class: 'muted', style: 'font-size:12.5px' }, o.empty || 'none'));
  return h('span', { class: 'vwrap' }, bar, tip);
}
/** Labelled horizontal bars (cost per task, CPU per node): hover or focus a row for its numbers; a row with `href` opens. */
const grown = new Set();
const growOnce = (key) => { if (!key || grown.has(key)) return ''; grown.add(key); return 'grow'; };
function hbars(rows, o = {}) {
  const g = growOnce(o.key);
  return h('div', { class: 'hbl', ...(o.attrs || {}) }, rows.map((r, i) => {
    const tip = h('span', { class: 'vtip', 'aria-hidden': 'true' }, r.text);
    const part = r.max > 0 ? Math.min(1, r.value / r.max) : 0;
    const el = h(r.href ? 'a' : 'div', { class: 'hbr', ...(r.href ? { href: r.href } : { tabindex: '0' }), 'aria-label': `${r.name}: ${r.text}`, 'data-tone': r.tone || null, ...(r.attrs || {}) },
      h('span', { class: 'hn' }, r.name),
      h('span', { class: 'ht', 'aria-hidden': 'true' }, h('i', { class: g, style: `width:${(part * 100).toFixed(1)}%;animation-delay:${Math.min(i, 12) * 35}ms${r.color ? `;--c:${r.color}` : ''}` })),
      h('span', { class: 'hv' }, r.short), tip);
    const on = () => tip.classList.add('on'), off = () => tip.classList.remove('on');
    el.addEventListener('mouseenter', on); el.addEventListener('mouseleave', off); el.addEventListener('focus', on); el.addEventListener('blur', off);
    return el;
  }));
}
// ---------------------------------------------------------------- flip cards (owner 2026-12-20)
/**
 * A card with a front (a number, a tiny line) and a back (the details). A click or tap on the card, its ☰ corner (✕ on the back)
 * button, Enter or Space on the focused card, or `f` while the focus is inside turns it (rotateY, 0.45 s; a crossfade
 * with reduced motion); Esc turns it back. Each card turns on its own; the side that is not shown is inert. Turned cards
 * are kept per person (dop-flip → the server's "flipped") and stay turned when the page is drawn again.
 * o: { key, label, cls, attrs, front: nodes, back: nodes, open: { href, text, ...attrs } }
 */
let flipSeq = 0;
function keepFlip(key, on) {
  if (on) flipState[key] = true; else delete flipState[key];
  try { localStorage.setItem('dop-flip', JSON.stringify(Object.fromEntries(Object.entries(flipState).slice(-200)))); } catch { /* private mode */ }
}
function flipCard(o) {
  const id = `flipb-${++flipSeq}`;
  let on = !!flipState[o.key];
  const btn = (side) => h('button', { type: 'button', class: 'flip-btn', 'data-flip-btn': side, 'aria-pressed': String(on), 'aria-expanded': String(on), 'aria-controls': id,
    title: side === 'front' ? 'Details (f)' : 'Back to the number (Esc)', 'aria-label': side === 'front' ? `Details of ${o.label}` : `Back to ${o.label}` }, h('span', { 'aria-hidden': 'true', style: 'display:grid' }, ico(side === 'front' ? 'M3 4.5h10M3 8h10M3 11.5h10' : 'M4.5 4.5l7 7M11.5 4.5l-7 7', 16)));
  const fb = btn('front'), bb = btn('back');
  const front = h('div', { class: 'face front', 'data-face': 'front' }, o.front, fb);
  const open = o.open ? (() => { const { text, ...a } = o.open; return h('a', { class: 'flip-open', 'data-flip-open': '', ...a }, text || 'Open', h('span', { 'aria-hidden': 'true', class: 'arr' }, '→')); })() : null;
  const back = h('div', { class: 'face back', id, 'data-face': 'back', role: 'region', 'aria-label': `${o.label}: details` }, o.back, open, bb);
  const el = h('div', { class: `flip ${o.cls || ''}${on ? ' flipped still' : ''}`, tabindex: '0', role: 'group', 'aria-roledescription': 'flip card', 'aria-label': o.label, 'data-flip': o.key, 'data-flipped': String(on), ...(o.attrs || {}) },
    h('div', { class: 'flip-in' }, front, back));
  const sync = () => {
    front.inert = on; back.inert = !on;
    for (const b of [fb, bb]) { b.setAttribute('aria-pressed', String(on)); b.setAttribute('aria-expanded', String(on)); }
    el.classList.toggle('flipped', on);
    el.dataset.flipped = String(on);
  };
  const set = (v) => {
    if (v === on) return;
    const had = front.contains(document.activeElement) || back.contains(document.activeElement);
    on = v;
    el.classList.remove('still');
    sync();
    keepFlip(o.key, on);
    if (had) (on ? bb : fb).focus({ preventScroll: true });
  };
  el.flip = set;
  sync();
  if (on) requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('still')));
  fb.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); set(true); });
  bb.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); set(false); });
  el.addEventListener('click', (e) => {
    // a link, a button, a field or a chart inside does its own thing; anywhere else on the front turns the card
    if (e.defaultPrevented || e.target.closest('a,button,input,select,textarea,label,svg.spk,.segs2,[data-noflip]')) return;
    if (String(getSelection()).length) return; // selecting text is not a click
    set(!on);
  });
  el.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const typing = e.target.closest('input,textarea,select,.dd,[contenteditable]');
    if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); set(!on); }
    else if ((e.key === 'f' || e.key === 'F') && !typing) { e.preventDefault(); set(!on); if (document.activeElement === document.body) el.focus(); }
    else if (e.key === 'Escape' && on && !typing) { e.preventDefault(); e.stopPropagation(); set(false); el.focus({ preventScroll: true }); }
  });
  return el;
}
/**
 * The chart of a card's back: the last 7 or 30 days (a switch when there are more than 7), exact numbers on hover and
 * with the arrow keys. series: oldest first, the last one today; fmt: a number in words; unit: what one point is.
 */
function fbChart(o) {
  const all = o.series || [];
  const days = o.hours ? 0 : all.length > 7 ? 7 : all.length;
  const box = h('div', { class: 'fb-chart', 'data-fb-chart': o.key });
  const draw = (n) => {
    const xs = o.hours ? all : all.slice(-n);
    const tot = xs.reduce((a, b) => a + b, 0);
    const when = (i) => (o.hours ? `${hm(Date.now() - (xs.length - 1 - i) * 3600e3).slice(0, 2)}:00` : i === xs.length - 1 ? 'Today' : dayName(Date.now() - (xs.length - 1 - i) * 86_400_000));
    box.dataset.days = String(o.hours ? 0 : n);
    box.replaceChildren(xs.length > 1 ? spk(xs, { key: `${o.key}-${n}`, label: `${o.label}, ${o.hours ? 'per hour, last 24 hours' : `per day, last ${n} days`}: ${o.fmt ? o.fmt(tot) : tot} in all`, color: o.color, limit: o.limit,
      tip: (i) => [h('b', {}, when(i)), ` ${o.fmt ? o.fmt(xs[i]) : xs[i]}`] }) : h('span', { class: 'fb-none' }, 'No history yet.'),
    h('small', {}, `${o.hours ? 'Last 24 hours' : `Last ${n} days`}: ${o.fmt ? o.fmt(tot) : tot}${o.unit ? ` ${o.unit}` : ''}`));
  };
  draw(days);
  if (o.hours || all.length <= 7) return { chart: box, switcher: o.hours ? h('span', { class: 'fb-rng', 'aria-hidden': 'true' }, h('button', { type: 'button', tabindex: '-1', 'aria-pressed': 'true' }, '24 h')) : null };
  const btns = [7, Math.min(30, all.length)].map((n) => h('button', { type: 'button', 'aria-pressed': String(n === days), 'data-fb-days': String(n), onclick: (e) => { e.stopPropagation(); draw(n); for (const b of btns) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, `${n} d`));
  return { chart: box, switcher: h('span', { class: 'fb-rng', role: 'group', 'aria-label': 'Days shown' }, btns) };
}
/** The top rows of a card's back: [name (text or a link), value], at most `max`. */
function fbList(rows, o = {}) {
  const shown = rows.slice(0, o.max || 3);
  if (!shown.length) return h('div', { class: 'fb-none' }, o.empty || 'Nothing to list.');
  return h('ul', { class: 'fb-list', 'data-fb-list': o.key || '' }, shown.map(([name, v, href, attrs]) => h('li', attrs || {}, href ? h('a', { href }, name) : h('span', {}, name), h('span', { class: 'v' }, v))));
}
/** A card back: a title row (with the range switch), the chart, the list. */
function fbBack(title, ch, list, ...more) {
  return [h('div', { class: 'fb-h' }, h('b', {}, title), ch && ch.switcher), ch ? ch.chart : null, list, ...more];
}

/** A panel with one chart: a title, one line of what it shows, the chart. */
const cpanel = (key, title, desc, ...body) => h('section', { class: 'cpanel', 'data-cpanel': key }, h('h3', {}, title), desc ? h('div', { class: 'muted' }, desc) : null, ...body);
// ---------------------------------------------------------------- sign-ins of the person's CLIs (docs/cli-credentials.md)
/**
 * What gh, glab, git's credential helper, ~/.netrc, the Atlassian CLI, kubectl, AWS and Docker are signed in to on the
 * person's machine, found when dop started there: a card in Inbox → Needs you and on Connections → Found on this machine.
 * Connect selected makes Credentials that REFER to the sign-in (asked at use time, nothing copied, read-only until
 * write is allowed per repository); Not now takes the card out of the Inbox; Never hides one for good (Undo here).
 * Only a person signed in with a code connects (canConnect); a token, MCP or an agent never.
 */
const cliPicks = new Map();
/** A credential whose source is a sign-in of the person's machine (cli, git-credential, netrc), not a stored value. */
const cliRef = (s) => !!(s && s.source && (s.source.cli || s.source['git-credential'] || s.source.netrc));
const CLI_STATE = { connected: ['ok', 'connected'], later: ['', 'not now'], never: ['', 'never'], new: ['run', 'new'] };
const cliCan = (x) => !!x.credentialName && !x.cannot && x.state !== 'connected';
function cliItem(x, o) {
  const can = cliCan(x);
  const box = o.picks ? h('input', { type: 'checkbox', 'aria-label': `Connect ${x.title}`, disabled: can && o.canConnect ? null : '', checked: can && o.picks.has(x.id) ? '' : null }) : null;
  if (box) box.addEventListener('change', () => { if (box.checked) o.picks.add(x.id); else o.picks.delete(x.id); if (o.sync) o.sync(); });
  const meta = [x.scopes && x.scopes.length ? `scopes ${x.scopes.join(', ')}` : null, x.expires ? `ends ${x.expires.slice(0, 10)}` : null, x.stored ? `kept in ${x.stored}` : null].filter(Boolean).join(' · ');
  const st = CLI_STATE[x.state] || ['', x.state];
  const never = o.canConnect && (x.state === 'new' || x.state === 'later') ? h('button', { type: 'button', class: 'linkbtn small', 'data-cli-never': x.id, title: 'Never offer this one again (undo on Connections → Add)',
    onclick: (e) => { e.preventDefault(); act(e.currentTarget, () => api('POST', '/api/cli-creds/dismiss', { ids: [x.id], how: 'never' }), `${x.title}: never offered again`); } }, 'Never for this one') : null;
  const undo = o.canConnect && (x.state === 'never' || x.state === 'later') ? h('button', { type: 'button', class: 'linkbtn small', 'data-cli-undo': x.id,
    onclick: (e) => { e.preventDefault(); act(e.currentTarget, () => api('POST', '/api/cli-creds/undo', { ids: [x.id] }), `${x.title}: offered again`); } }, x.state === 'never' ? 'Undo never' : 'Offer again') : null;
  const connect1 = o.single && o.canConnect && can && x.state !== 'new' ? h('button', { type: 'button', class: 'btn small', 'data-cli-connect1': x.id,
    onclick: (e) => { e.preventDefault(); act(e.currentTarget, async () => { const r = await api('POST', '/api/cli-creds/connect', { ids: [x.id] }); if (r.failed.length) throw new Error(r.failed[0]); }, `${x.title}: connected by reference`); } }, 'Connect') : null;
  const credLink = x.state === 'connected' && x.credentialName && x.exists ? h('a', { href: `#config/Credential/${encodeURIComponent(x.credentialName)}`, 'data-cli-cred': x.credentialName }, `Credential ${x.credentialName} →`) : null;
  return h('label', { class: `cli-it${can ? '' : ' off'}`, 'data-cli-item': x.id, 'data-cli-state': x.state },
    box || h('span', { class: 'cli-box', 'aria-hidden': 'true' }),
    h('span', { class: 'cli-b' },
      h('span', { class: 'cli-l' }, h('b', {}, x.title),
        o.states ? h('span', { class: `pill ${st[0]}`, 'data-cli-pill': x.state }, st[1]) : null,
        x.admin ? h('span', { class: 'pill bad', 'data-cli-admin': '', title: 'An admin-looking name: each use needs an approved step (W1). A read-only profile or context is safer.' }, '⚠ admin') : null,
        x.cannot ? h('span', { class: 'pill', 'data-cli-shown': '' }, 'shown only') : null),
      meta ? h('span', { class: 'cli-m muted small' }, meta) : null,
      x.cannot ? h('span', { class: 'cli-m muted small', 'data-cli-cannot': '' }, x.cannot)
        : x.credentialName ? h('span', { class: 'cli-m muted small', 'data-cli-ref': x.id }, `${x.state === 'connected' ? 'Credential' : '→ Credential'} ${x.credentialName} (${x.credentialType}), by reference: ${x.source || 'the CLI'}`) : null,
      h('span', { class: 'cli-a' }, connect1, credLink, never, undo)));
}
/** One card: the findings of one scan nobody decided on yet, ticked by default unless admin-looking or shown only. */
function cliCard(card, o = {}) {
  const canConnect = !!card.canConnect || !!o.canConnect;
  let picks = cliPicks.get(card.id);
  if (!picks) { picks = new Set(card.items.filter((x) => x.checked && cliCan(x)).map((x) => x.id)); cliPicks.set(card.id, picks); }
  for (const k of [...picks]) if (!card.items.some((x) => x.id === k && cliCan(x))) picks.delete(k);
  const go = h('button', { class: 'btn pri small', 'data-cli-connect': String(card.id) });
  const later = h('button', { class: 'btn small', 'data-cli-later': String(card.id), title: 'Out of the Inbox; still on Connections → Add' }, 'Not now');
  const sync = () => { go.textContent = picks.size ? `Connect ${many(picks.size, 'selected', 'selected')}` : 'Connect selected'; go.disabled = !picks.size || !canConnect; later.disabled = !canConnect; };
  go.addEventListener('click', () => act(go, async () => {
    const r = await api('POST', '/api/cli-creds/connect', { ids: [...picks] });
    cliPicks.delete(card.id);
    toast(`${many(r.connected.length, 'credential')} connected by reference${r.connected.some((x) => x.status === 'proposed') ? ' (an admin-looking one waits for approval)' : ''}${r.failed.length ? `; ${many(r.failed.length, 'not connected', 'not connected')}: ${r.failed[0]}` : ''}`);
  }));
  later.addEventListener('click', () => act(later, () => api('POST', '/api/cli-creds/dismiss', { ids: card.items.map((x) => x.id), how: 'later' }), 'not now: they stay on Connections → Add'));
  sync();
  return h('div', { class: 'card it cli-card', 'data-cli-card': String(card.id) },
    h('p', { class: 'small', 'data-cli-explain': '' }, 'Your CLIs on this machine are signed in to these. ', h('b', {}, 'Connect'), ' makes a Credential that refers to the sign-in: dop asks the CLI for the value each time it is used, nothing is copied, a token the CLI rotates is the one used. Read-only until you allow writing per repository.'),
    card.note ? cliNote(card.note) : null,
    h('div', { class: 'cli-list' }, card.items.map((x) => cliItem(x, { picks, canConnect, sync }))),
    canConnect ? null : h('p', { class: 'muted small', 'data-cli-direct-only': '' }, 'Only a person signed in with a one-time code connects these: an API token, MCP or an agent cannot.'),
    h('div', { class: 'row cli-bar' }, go, later));
}
/**
 * dop cannot see the person's sign-ins, and says why in plain words: it runs as another user (a service account,
 * rootless Podman under it, a container without the host helper), or the person's own helper is offline. The way
 * out is the person's own terminal: dop connect (by reference through dop helper, or a stored copy).
 */
function cliNote(note) {
  return h('div', { class: 'pend cli-note', 'data-cli-note': '' }, h('p', { class: 'small' }, note),
    h('p', { class: 'small' }, 'In your terminal, as yourself (after ', h('code', {}, `dop login ${location.origin}`), '): ', h('code', { 'data-cli-connect-cmd': '' }, 'dop connect'), ' — it lists your sign-ins, you pick; by reference through ', h('code', {}, 'dop helper'), ', or ', h('code', {}, 'dop connect --copy'), ' to store a copy in dop.'));
}
/** The Credential form of a credential by reference: where its value comes from, what it reaches, write per repository, Store a copy. */
function cliSourcePanel(s) {
  const src = s.source || {};
  if (!(src.cli || src['git-credential'] || src.netrc)) return null;
  const name = (route().arg || '').split('/').slice(1).join('/');
  const from = src.cli ? `${src.cli} · ${src.host || (src.cli === 'gh' ? 'github.com' : 'gitlab.com')}${src.account ? ` · ${src.account}` : ''}` : src['git-credential'] ? `git credential · ${src['git-credential']}` : `~/.netrc · ${src.netrc}`;
  const write = s.writeRepositories || [];
  const out = h('div', { class: 'card it', 'data-cli-panel': name || '' });
  const reachBox = h('div', { 'data-cli-reach-box': '' });
  const state = h('span', {});
  api('GET', '/api/cli-creds/states').then((st) => { const x = st[name]; if (x && x.offline) state.replaceChildren(h('span', { class: 'pill bad', 'data-cli-source-offline': '', title: x.offline }, 'helper offline')); else if (x && x.gone) state.replaceChildren(h('span', { class: 'pill bad', 'data-cli-source-gone': '', title: x.gone.why }, 'source gone')); }).catch(() => undefined);
  const show = (fresh) => async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try { reachBox.replaceChildren(reachView(await api('GET', `/api/cli-creds/reach?credential=${encodeURIComponent(name)}${fresh ? '&fresh=1' : ''}`))); } catch (x) { failed(x); } finally { b.disabled = false; }
  };
  const reachView = (r) => {
    const want = new Set(r.write || []);
    const save = h('button', { class: 'btn pri small', 'data-cli-write-save': '' }, 'Save what git may push to');
    save.addEventListener('click', () => act(save, () => api('POST', '/api/cli-creds/write', { credential: name, repos: [...want] }), want.size ? `git may push to ${many(want.size, 'repository', 'repositories')}` : 'read-only again'));
    return h('div', { 'data-cli-reach': r.service },
      h('p', { class: 'small' }, h('b', {}, r.service), r.account ? ` as ${r.account}` : '', r.scopes ? ` · scopes ${r.scopes.join(', ') || 'none'}` : '', r.expires ? ` · ends ${r.expires.slice(0, 10)}` : '', ` · read ${ago(r.at)}`),
      r.note ? h('p', { class: 'muted small', 'data-cli-reach-note': '' }, r.note) : null,
      r.orgs.length ? h('p', { class: 'small', 'data-cli-orgs': String(r.orgs.length) }, `Organisations: ${r.orgs.join(', ')}`) : null,
      r.repos.length ? h('table', { class: 'small', 'data-cli-repos': String(r.repos.length) }, h('thead', {}, h('tr', {}, h('th', {}, 'Repository'), h('th', {}, 'The token may'), h('th', {}, 'git may push here'))),
        h('tbody', {}, r.repos.map((x) => {
          const box = h('input', { type: 'checkbox', 'aria-label': `git may push to ${x.name}`, disabled: x.access === 'read' ? '' : null, checked: want.has(x.name) ? '' : null });
          box.addEventListener('change', () => { if (box.checked) want.add(x.name); else want.delete(x.name); });
          return h('tr', { 'data-cli-repo': x.name }, h('td', {}, x.name), h('td', { class: 'muted' }, x.access), h('td', {}, box));
        }))) : h('p', { class: 'muted small' }, 'No repository listed.'),
      r.more ? h('p', { class: 'muted small' }, 'More than 500: the first ones are listed.') : null,
      r.repos.length ? h('div', { class: 'row' }, save, h('span', { class: 'muted small' }, 'None ticked: read-only, git refuses every push with this credential.')) : null);
  };
  const copy = h('button', { class: 'btn small', 'data-cli-copy': '', title: 'For a dop that cannot reach this machine (a cluster, a container without the host helper)' }, 'Store a copy');
  copy.addEventListener('click', () => { if (!confirm(`Store a copy of ${from} in dop's credential store? From then on the copy is used: a token rotated on your machine is not followed, and a copy stays valid until you revoke it there.`)) return; act(copy, () => api('POST', '/api/cli-creds/copy', { credential: name }), 'a copy is stored; the credential uses it now'); });
  out.append(
    h('p', {}, h('b', {}, 'Comes from '), h('code', { 'data-cli-source': from }, from), ' ', state),
    h('p', { class: 'muted small' }, 'A sign-in of your own machine, by reference: the host helper asks for the value each time a step uses it; nothing is copied into dop, and a token rotated there is the one used. If it is removed there, this credential shows source gone.'),
    h('p', { class: 'small', 'data-cli-write': String(write.length) }, write.length ? `git may push to ${write.join(', ')}; every other repository is read-only.` : 'Read-only: git refuses every push with this credential. Tick repositories below to allow pushing there.'),
    h('div', { class: 'row' }, h('button', { class: 'btn small', 'data-cli-reach-show': '', onclick: show(false) }, 'Show what it reaches'), h('button', { class: 'btn small', 'data-cli-reach-fresh': '', onclick: show(true) }, 'Read again'), copy),
    reachBox);
  return out;
}
const TIERS = [['R', 'R: only reads'], ['W0', 'W0: small changes'], ['W1', 'W1: a second person approves'], ['X', 'X: never']];
const INTAKE_CRED = { jira: 'atlassian-token', linear: 'linear-token', gitea: 'gitea-token', slack: 'slack-bot' };
const is = (...types) => (s) => types.includes(s.type);

/**
 * One entry per kind: what it is, what needs a second person, and its form. Field keys are paths in spec. `req`: needed
 * (a function of the spec when it depends on the type); `more`: folded under "More options"; `def`: the default when
 * left out (the server fills it; docs/settings.md); `when`: shown only for these specs.
 */
const KIND_UI = {
  Workspace: {
    title: 'Workspace', plural: 'Workspace',
    what: 'This profile: its name on screen, the model its agents use by default and the rules (Policy) it follows.',
    approval: 'Switching it to another Policy needs a second person; the rest takes effect at once.',
    fields: [
      { k: 'title', label: 'Title', help: 'How it is shown at the top of every page.', def: 'the name' },
      { k: 'model', label: 'Default model', help: 'The model agents use when they name none.', type: 'ref', ref: 'ModelConfig' },
      { k: 'policy', label: 'Rules (Policy)', help: 'Which Policy decides what runs on its own and what waits for a person.', type: 'ref', ref: 'Policy', def: 'default' },
      { k: 'colour', label: 'Colour', help: 'A colour to tell profiles apart, e.g. #3b5bdb.', more: true, pattern: [/^#[0-9a-fA-F]{6}$/, 'A colour like #3b5bdb.'] },
      { k: 'description', label: 'Description', help: 'What this profile is for, in a sentence (Settings → Workspace → Profiles).', more: true },
      { k: 'egress', label: 'Hosts agents may reach', help: 'Comma separated, e.g. github.com, *.amazonaws.com. Nothing else is reachable from a task.', type: 'list', more: true },
      { k: 'themes', label: 'Themes of recurring work', help: 'Comma separated words tickets are tagged with; without them a built-in list.', type: 'list', more: true },
      { k: 'models.localOnly', label: 'Local only', help: 'No prompt ever goes to a model outside your network: Claude and external model servers are never called, and tasks cannot reach hosted model APIs. Which model does what (spec.models.routes) is set in YAML.', type: 'bool', more: true },
    ],
  },
  Policy: {
    title: 'Rules (Policy)', plural: 'Rules (Policy)',
    what: 'Decides what an agent may do on its own and what waits for a person, per environment, and what is never done.',
    approval: 'Every change to a Policy waits for a second person.',
    fields: [
      { k: 'autonomy', label: 'How much it does on its own', type: 'select', def: 'dry-run', options: [['dry-run', 'Dry run: plans only, writes nothing'], ['assisted', 'Assisted: every write waits for approval'], ['auto', 'Auto: small writes run where the environment allows']], help: 'Start with dry run; raise it when the plans look right.' },
      { k: 'environments', label: 'Environments', type: 'rows', record: true, help: 'Per environment: may small changes (W0) run on their own? Big ones (W1) always wait for a person. An environment not listed gets the strictest rule.', def: 'sandbox: small changes run on their own',
        cols: [{ k: '_k', label: 'Environment', ph: 'staging' }, { k: 'W0', label: 'Small changes (W0)', type: 'select', options: [['auto', 'run on their own'], ['approve', 'wait for approval']] }, { k: 'fourEyes', label: 'Second person', type: 'bool' }], add: { W0: 'approve', W1: 'approve' } },
      { k: 'approvers.W1', label: 'Who approves W1', help: 'Roles or names, comma separated. Empty: any signed-in person.', type: 'list' },
      { k: 'never', label: 'Never allowed', help: 'Things no agent may ever do, in words, comma separated.', type: 'list', more: true },
      { k: 'budgets.usdPerTask', label: 'Budget per task (USD)', type: 'number', more: true },
      { k: 'budgets.usdPerDay', label: 'Budget per day (USD)', type: 'number', more: true },
      { k: 'wip', label: 'Tasks at the same time', type: 'number', more: true },
      { k: 'approvers.W0', label: 'Who approves W0', help: 'Empty: the W1 approvers.', type: 'list', more: true },
    ],
  },
  ModelConfig: {
    title: 'Model', plural: 'Models',
    what: 'Which Claude model is used, and how it is paid for.',
    approval: 'Takes effect at once.',
    fields: [
      { k: 'model', label: 'Model', help: 'A Claude model, or <model server>/<model> of your own model, e.g. local/qwen2.5:7b-instruct.', type: 'combo', options: ['claude-opus-5-6', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'], def: 'claude-opus-5-6', pattern: [/^(claude-[A-Za-z0-9.-]+|[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\/[A-Za-z0-9._:\/@-]{1,200})$/, 'A Claude model name (claude-opus-5-6) or <model server>/<model>.'] },
      { k: 'route', label: 'Paid through', type: 'select', def: 'subscription', options: [['subscription', 'Claude subscription (your login)'], ['api', 'Anthropic API key'], ['bedrock', 'AWS Bedrock'], ['vertex', 'Google Vertex']] },
      { k: 'credential', label: 'API key', help: 'An anthropic-api credential. Without it the key comes from the environment.', type: 'ref', ref: 'Credential', refType: () => 'anthropic-api', when: (s) => s.route === 'api' },
      { k: 'thinking', label: 'Thinking', type: 'select', options: [['adaptive', 'adaptive'], ['off', 'off']], more: true },
      { k: 'effort', label: 'Effort', type: 'select', options: [['low', 'low'], ['medium', 'medium'], ['high', 'high'], ['max', 'max']], more: true },
      { k: 'use', label: 'Used for', help: 'e.g. triage, plan, execute (comma separated).', type: 'list', more: true },
      { k: 'fallback', label: 'Then try', help: 'Models tried in this order when this one does not answer, comma separated.', type: 'list', more: true },
    ],
  },
  ModelProvider: {
    title: 'Model server', plural: 'Model servers',
    what: 'Your own model: an OpenAI-compatible server (vLLM, llama.cpp, LM Studio, TGI, LiteLLM, a gateway) or Ollama. Models are named <this name>/<model> in ModelConfigs and routes.',
    approval: 'A new server, or another address, kind, place or key, waits for a second person: prompts go there. Prices and the model list take effect at once.',
    fields: [
      { k: 'type', label: 'Kind', type: 'select', req: true, options: [['openai', 'OpenAI-compatible (vLLM, llama.cpp, LM Studio, TGI, LiteLLM)'], ['ollama', 'Ollama']] },
      { k: 'url', label: 'Address', req: true, help: 'OpenAI-compatible: the base with /v1, e.g. http://vllm:8000/v1. Ollama: http://ollama:11434.', pattern: [/^https?:\/\/[A-Za-z0-9.-]+(:[0-9]{1,5})?(\/[A-Za-z0-9._~\/-]*)?$/, 'An http(s) address.'] },
      { k: 'location', label: 'Where it runs', type: 'select', def: 'local', options: [['local', 'In your network: prompts stay there'], ['external', 'A hosted service outside your network']] },
      { k: 'credential', label: 'API key', help: 'A model-api credential; none for a server without sign-in.', type: 'ref', ref: 'Credential', refType: () => 'model-api' },
      { k: 'models', label: 'Models', type: 'rows', req: true, help: 'The names the server knows. Tools: it calls tools reliably (only then does it get steps with tools). Prices per million tokens; 0 for self-hosted.',
        cols: [{ k: 'name', label: 'Model', ph: 'qwen2.5:7b-instruct', wide: true }, { k: 'tools', label: 'Tools', type: 'bool' }, { k: 'contextTokens', label: 'Context', type: 'number', ph: '8192' }, { k: 'usdPerMInput', label: '$ / M in', type: 'number', ph: '0' }, { k: 'usdPerMOutput', label: '$ / M out', type: 'number', ph: '0' }], add: {} },
      { k: 'gpuUsdPerHour', label: 'GPU cost an hour (USD)', help: 'Each call counts its share by the time it took. Default 0.', type: 'number', more: true },
      { k: 'timeout', label: 'Time limit per call', help: 'e.g. 120s (the default) or 5m.', more: true, pattern: [/^[0-9]+(s|m|h)$/, 'A duration like 120s or 5m.'] },
    ],
  },
  Credential: {
    title: 'Credential', plural: 'Credentials',
    what: 'Lets an agent or an intake use a stored connection, limited to what is listed here. The secret itself stays in Connections.',
    approval: 'Anyone signed in adds or changes a Credential at once; giving it to an agent or tool server waits for a second person.',
    fields: [
      { k: 'type', label: 'Type', type: 'select', req: true, options: ['gitea-token', 'github-token', 'github-app', 'git-https', 'bitbucket-token', 'aws-sts', 'gcp-impersonation', 'kubeconfig', 'atlassian-token', 'linear-token', 'slack-bot', 'anthropic-api', 'ssh-key', 'ssh-ca', 'azure-sp', 'jenkins-token', 'alertmanager-auth', 'datadog-auth', 'model-api'].map((x) => [x, x]) },
      { k: 'repositories', label: 'Repositories', help: 'Only these, comma separated: owner/name or owner/*.', type: 'list', req: is('gitea-token'), when: is('gitea-token', 'github-app', 'github-token', 'bitbucket-token', 'git-https') },
      { k: 'roleArn', label: 'Role (ARN)', help: 'The AWS role it assumes, e.g. arn:aws:iam::111111111111:role/devops-operator.', req: is('aws-sts'), when: is('aws-sts') },
      { k: 'serviceAccount', label: 'Service account', req: is('gcp-impersonation'), when: is('gcp-impersonation') },
      { k: 'appId', label: 'GitHub App ID', type: 'number', req: is('github-app'), when: is('github-app') },
      { k: 'cluster', label: 'Cluster', help: 'eks:<name> or gke:<project>/<location>/<name>.', req: is('kubeconfig'), when: is('kubeconfig') },
      { k: 'via', label: 'Made from', help: 'The cloud credential the cluster token is made from.', type: 'ref', ref: 'Credential', when: is('kubeconfig') },
      { k: 'source.store', label: 'Connection', help: 'The stored connection with the secret.', type: 'conn', def: 'the connection with the same name', when: (s) => s.type !== 'kubeconfig' && !cliRef(s) },
      { k: 'ttl', label: 'Valid for', help: 'How long one minted credential lives, e.g. 1h.', more: true, pattern: [/^[0-9]+(s|m|h|d)$/, 'A duration like 30m or 1h.'] },
      { k: 'mintTier', label: 'Minting needs approval', type: 'select', options: [['W0', 'W0'], ['W1', 'W1: a second person each time']], more: true },
      { k: 'region', label: 'Region', more: true, when: is('aws-sts', 'kubeconfig') },
    ],
    panel: (s) => (s.type === 'ssh-key' || s.type === 'ssh-ca' ? sshKeyPanel(s) : cliRef(s) ? cliSourcePanel(s) : null),
  },
  ToolServer: {
    title: 'Tools', plural: 'Tools (ToolServers)',
    what: 'A set of tools agents can be given: the cluster, Gitea, a command line, an MCP server. Each tool says how much it may do.',
    approval: 'Adding a tool, lowering a tier or dropping a deny rule waits for a second person; a new server gives nobody anything until an agent is granted it.',
    fields: [
      { k: 'type', label: 'Type', type: 'select', req: true, options: [['kubernetes', 'kubernetes: read this cluster'], ['gitea', 'gitea: read repositories, issues, CI'], ['monitoring', 'monitoring: read your Prometheus, Loki, Grafana'], ['cli', 'cli: commands in the task container'], ['mcp-http', 'mcp-http: an MCP server by address'], ['mcp-stdio', 'mcp-stdio: an MCP server started in the task'], ['a2a', 'a2a: ask another agent'], ['ssh', 'ssh: commands on your servers, run by core']] },
      { k: 'url', label: 'Address', help: 'https://…', req: is('mcp-http'), when: is('mcp-http'), pattern: [/^https?:\/\//, 'An address starting with https://.'] },
      { k: 'command', label: 'Command', help: 'The command and its arguments, comma separated.', type: 'list', req: is('mcp-stdio'), when: is('mcp-stdio') },
      { k: 'agentCard', label: 'Agent card', help: 'https://…/.well-known/agent.json', req: is('a2a'), when: is('a2a') },
      { k: 'credential', label: 'Credential', type: 'ref', ref: 'Credential', refType: (s) => (s.type === 'gitea' ? 'gitea-token' : s.type === 'ssh' ? 'ssh-key' : null), req: is('gitea', 'ssh'), when: is('gitea', 'mcp-http', 'a2a', 'ssh') },
      { k: 'ssh.timeout', label: 'Time limit per command', help: 'e.g. 60s (the default) or 5m.', when: is('ssh'), more: true, pattern: [/^[0-9]+(s|m|h)$/, 'A duration like 60s or 5m.'] },
      { k: 'ssh.maxCommands', label: 'Commands per task or conversation', help: 'The agent stops asking after this many (default 50).', type: 'number', when: is('ssh'), more: true },
      { k: 'ssh.rules.R', label: 'Also read-only (R)', help: 'Your own command patterns, comma separated, e.g. myapp status. <unit>, <path>, * and ... match parts.', type: 'list', when: is('ssh'), more: true },
      { k: 'ssh.rules.W0', label: 'Also small changes (W0)', type: 'list', when: is('ssh'), more: true },
      { k: 'ssh.rules.W1', label: 'Also with a person (W1)', type: 'list', when: is('ssh'), more: true },
      { k: 'ssh.rules.never', label: 'Never on these servers', type: 'list', when: is('ssh'), more: true },
      { k: 'ssh.sudo', label: 'sudo allowed for', help: 'Patterns that may run as sudo -n (the account needs a sudoers entry for them).', type: 'list', when: is('ssh'), more: true },
      { k: 'ssh.paths', label: 'Readable folders', help: 'Where cat, tail, ls and du may look (default /var/log, /etc, /srv, /opt, /home, /tmp, /proc, …).', type: 'list', when: is('ssh'), more: true },
      { k: 'monitoring.connections', label: 'Monitoring connections', help: 'Names of stored monitoring connections, comma separated. Empty: all of this profile.', type: 'list', when: is('monitoring') },
      { k: 'tools', label: 'Tools', type: 'rows', req: (s) => !['kubernetes', 'gitea', 'ssh', 'monitoring'].includes(s.type), when: (s) => s.type !== 'ssh', def: 'all read tools at R (kubernetes, gitea, monitoring)',
        help: 'What it may do. R only reads; W0 makes small changes; W1 waits for a second person. Kubernetes and Gitea: leave empty for all their read tools.',
        cols: [{ k: 'name', label: 'Tool', ph: 'get_*' }, { k: 'match', label: 'Command', ph: 'kubectl get *', when: is('cli') }, { k: 'tier', label: 'Tier', type: 'select', options: TIERS, blank: '(choose)' }], add: { tier: 'R' } },
      { k: 'image', label: 'Container image', def: 'dop-toolbox', when: is('cli'), more: true },
      { k: 'deny', label: 'Never run', help: 'Commands or tools refused whatever the tier, comma separated.', type: 'list', more: true, when: (s) => s.type !== 'ssh' },
      { k: 'egress', label: 'Hosts it may reach', type: 'list', more: true, when: (s) => s.type !== 'ssh' },
    ],
    panel: (s, changed) => (s.type === 'ssh' ? sshHostsPanel(s, changed) : null),
  },
  Agent: {
    title: 'Agent', plural: 'Agents',
    what: 'A role that does the work: its instructions, its model, and exactly which tools and credentials it gets. The problems it solves are its recipes.',
    approval: 'Giving it more tools, credentials or higher limits waits for a second person; taking things away takes effect at once.',
    fields: [
      { k: 'instructions', label: 'Instructions', help: 'The instructions themselves (several lines), or a file of the resource folder such as prompts/task.md.', type: 'textarea', req: true },
      { k: 'role', label: 'Role', type: 'select', def: 'task', options: [['task', 'task: does the steps of one ticket'], ['coordinator', 'coordinator: reads tickets and hands them out'], ['specialist', 'specialist: one kind of task'], ['chat', 'chat: answers questions in Chat']] },
      { k: 'model', label: 'Model', type: 'ref', ref: 'ModelConfig', def: "the workspace's default model" },
      { k: 'tools', label: 'Tools it gets', type: 'rows', help: 'Per tool server, which of its tools (comma separated, * allowed). Nothing listed: no tools.',
        cols: [{ k: 'server', label: 'Tool server', type: 'ref', ref: 'ToolServer' }, { k: 'allow', label: 'Tools', type: 'list', ph: 'list, get, logs' }], add: {} },
      { k: 'credentials', label: 'Credentials it gets', help: 'Comma separated names of Credentials.', type: 'list', more: true },
      { k: 'limits.maxTurns', label: 'At most turns', type: 'number', more: true },
      { k: 'limits.budgetUsd', label: 'Budget per task (USD)', type: 'number', more: true },
      { k: 'limits.wallClock', label: 'At most time', help: 'e.g. 1h.', more: true },
      { k: 'spawns', label: 'Agents it may start', help: 'Coordinator only, comma separated.', type: 'list', more: true, when: (s) => s.role === 'coordinator' },
    ],
    // when it is on duty (schedule.js, SPEC §5.21): any agent may have a schedule; the SRE on call template comes with one
    panel: (s, changed) => (window.dopSchedule ? window.dopSchedule.formPanel(s, changed) : null),
  },
  Playbook: {
    title: 'Recipe', plural: 'Recipes',
    what: 'A problem an agent solves: the kind of ticket and the steps for it (the Playbook kind in YAML). Each step says how much it may do.',
    approval: 'Takes effect at once; its write steps still wait for approval when they run, as the Policy says.',
    fields: [
      { k: 'title', label: 'Title', def: 'the name' },
      { k: 'agent', label: 'Agent', help: 'The agent whose problem this is: it does the steps.', type: 'ref', ref: 'Agent', def: 'task-default' },
      { k: 'steps', label: 'Steps', type: 'rows', req: true, help: 'In order. A step reads (R) unless it says W0 or W1.',
        cols: [{ k: 'id', label: 'Id', ph: 'look' }, { k: 'do', label: 'What it does', ph: 'read the failing CI log', wide: true }, { k: 'tier', label: 'Tier', type: 'select', options: TIERS.slice(0, 3), blank: 'R (default)' }], add: {} },
      { k: 'manualMinutes', label: 'Minutes by hand', help: 'How long a person takes; Inbox → Findings counts the hours saved.', type: 'number', more: true },
      { k: 'match.labels', label: 'Ticket labels', help: 'Tickets with these labels use it (comma separated).', type: 'list', more: true },
      { k: 'verify', label: 'Checks afterwards', type: 'list', more: true },
      { k: 'rollback', label: 'How to undo', more: true },
    ],
  },
  Intake: {
    title: 'Intake', plural: 'Intakes',
    what: 'Where tickets come from: Gitea issues, Jira, Linear or Slack. It only reads what is listed here.',
    approval: 'Takes effect at once. Turning it off stops reading; nothing is deleted.',
    fields: [
      { k: 'type', label: 'Tracker', type: 'select', req: true, options: [['gitea', 'Gitea issues'], ['jira', 'Jira'], ['linear', 'Linear'], ['slack', 'Slack']] },
      { k: 'repository', label: 'Repository', help: 'owner/name: its open issues with one of the labels below become tickets.', req: is('gitea'), when: is('gitea'), pattern: [/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/, 'owner/name, e.g. platform/infra.'] },
      { k: 'labels', label: 'Labels', help: 'Only issues with one of these labels, comma separated.', type: 'list', req: is('gitea'), when: is('gitea', 'linear') },
      { k: 'site', label: 'Jira address', help: 'https://<you>.atlassian.net', req: is('jira'), when: is('jira'), pattern: [/^https:\/\//, 'An address starting with https://.'] },
      { k: 'jql', label: 'Which tickets (JQL)', help: "e.g. labels = devops AND statusCategory != Done", req: is('jira'), when: is('jira') },
      { k: 'teams', label: 'Teams', help: 'Team keys, e.g. OPS.', type: 'list', when: is('linear') },
      { k: 'channels', label: 'Channels', help: '"auto": every channel the bot was invited to; or names, comma separated.', type: 'chan', req: is('slack'), when: is('slack') },
      { k: 'credential', label: 'Credential', help: 'Without it: the one connection of this type.', type: 'ref', ref: 'Credential', refType: (s) => INTAKE_CRED[s.type] || null, when: (s) => s.type !== 'slack' },
      { k: 'coordinator', label: 'Coordinator', help: 'The agent that reads each ticket and plans it.', type: 'ref', ref: 'Agent', refRole: 'coordinator', def: 'coordinator', more: true },
      { k: 'pollEvery', label: 'Look every', help: 'e.g. 60s or 5m.', def: 'every round of the daemon', more: true, when: (s) => s.type !== 'slack', pattern: [/^[0-9]+(s|m|h|d)$/, 'A duration like 60s or 5m.'] },
      { k: 'doneStatus', label: 'When done', help: 'gitea: closed (default) or open; jira, linear: the status to move to.', more: true, when: (s) => s.type !== 'slack' },
      { k: 'reply', label: 'Replies', type: 'select', def: 'suggest', options: [['manual', 'manual: a card only'], ['suggest', 'suggest: a card with a drafted reply'], ['auto', 'auto: answers informational asks itself']], more: true, when: is('slack') },
      { k: 'mentions', label: 'Team groups', help: 'e.g. @sre, @devops.', type: 'list', more: true, when: is('slack') },
      { k: 'project', label: 'File proposals in', help: 'Project or team key.', more: true, when: is('jira', 'linear') },
    ],
  },
  Source: {
    title: 'Operator connection', plural: 'Operator connections (Sources)',
    what: 'Reads the findings of another operator (SKT, Subnet, Alert…) into the Inbox and Recurring work.',
    approval: 'Turning on a connection that was never on waits for a second person.',
    fields: [
      { k: 'type', label: 'Operator', type: 'select', req: true, options: [['skt', 'SKT Operator'], ['subnet', 'Subnet Operator'], ['alert', 'Alert Operator'], ['alertmanager', 'Prometheus Alertmanager'], ['datadog', 'Datadog monitors'], ['finops', 'FinOps Operator'], ['ward', 'Ward Operator'], ['vpa', 'VPA'], ['cost', 'Cost']] },
      { k: 'credential', label: 'Credential', help: 'An alertmanager-auth Credential: its connection holds the address.', type: 'ref', ref: 'Credential', refType: () => 'alertmanager-auth', when: is('alertmanager') },
      { k: 'credential', label: 'Credential', help: 'A datadog-auth Credential: its connection holds the site and the keys. Leave empty with "Datadog pushes".', type: 'ref', ref: 'Credential', refType: () => 'datadog-auth', when: is('datadog') },
      { k: 'datadog.receive', label: 'Datadog pushes (Webhooks integration)', type: 'bool', when: is('datadog'), help: 'POST /api/sources/<name>/datadog with this source\'s token; no keys then.' },
      { k: 'datadog.pollEvery', label: 'Look every', def: '60s', more: true, when: is('datadog'), pattern: [/^[0-9]+(s|m|h)$/, 'A duration like 60s; at least 30s.'] },
      { k: 'alertmanager.url', label: 'Or its address (no sign-in)', help: 'https://…', when: is('alertmanager') },
      { k: 'alertmanager.pollEvery', label: 'Look every', def: '60s', more: true, when: is('alertmanager'), pattern: [/^[0-9]+(s|m|h)$/, 'A duration like 60s; at least 15s.'] },
      { k: 'inCluster', label: 'Read it in this cluster', type: 'bool', when: (s) => s.type !== 'alertmanager' && s.type !== 'datadog' },
      { k: 'endpoint', label: 'Or its address', help: 'https://…', when: (s) => s.type !== 'alertmanager' && s.type !== 'datadog', pattern: [/^https:\/\//, 'An address starting with https://.'] },
      { k: 'machines', label: 'Machines send reports', type: 'bool', when: is('skt'), more: true },
      { k: 'clusters', label: 'Other clusters', help: 'kubeconfig Credentials, comma separated.', type: 'list', more: true },
      { k: 'toolServers', label: 'Tools that come with it', type: 'list', ref: 'ToolServer', more: true },
    ],
  },
};

/** Everything the resource groups of the Setup tab need: the rows, their specs, what was deleted, drift and what waits. */
async function resourceData() {
  const [rows, gone, drift, waits, cat] = await Promise.all([api('GET', '/api/config/resources'), api('GET', '/api/config/deleted'), api('GET', '/api/config/drift'), api('GET', '/api/config/proposals'),
    api('GET', '/api/catalogue').catch(() => [])]);
  const spec = (r) => { const e = cat.find((x) => x.kind === r.kind && x.name === r.name && (x.workspace || null) === (r.workspace || null)); return e ? e.spec : null; };
  return { rows, gone, drift, waits, spec };
}

let ed = null;

/** SHA256 fingerprint of a public key line, as ssh-keygen -l prints it. */
async function sshFp(line) {
  try {
    const raw = Uint8Array.from(atob(line.split(' ')[1]), (c) => c.charCodeAt(0));
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
    return `SHA256:${btoa(String.fromCharCode(...d)).replace(/=+$/, '')}`;
  } catch { return '(not a key)'; }
}
/** act() without the page refresh: the form keeps what the person typed. */
async function busy(btn, fn, done) {
  btn.disabled = true;
  try { await fn(); if (done) toast(done); } catch (e) { toast(e.message); } finally { btn.disabled = false; }
}

/**
 * The hosts of an ssh ToolServer (SPEC §5.10.12). Add host: core runs ssh-keyscan, the person compares the fingerprint
 * with what the server itself prints and only then the key is pinned. Check host key: scans again; a different key is
 * never taken by itself, the person pins it again the same way.
 */
function sshHostsPanel(s, changed) {
  if (!s.ssh || typeof s.ssh !== 'object') s.ssh = {};
  if (!Array.isArray(s.ssh.hosts)) s.ssh.hosts = [];
  const hosts = s.ssh.hosts;
  const box = h('div', { class: 'fld', 'data-sshhosts': '' });
  const fpCell = (keys) => {
    const c = h('div', { class: 'sshfp' }, keys && keys.length ? '…' : h('span', { class: 'pill bad' }, 'not pinned: nothing runs here yet'));
    if (keys && keys.length) Promise.all(keys.map(async (k) => `${k.split(' ')[0]} ${await sshFp(k)}`)).then((t) => c.replaceChildren(...t.map((x) => h('div', {}, x))));
    return c;
  };
  /** Scan an address from core; `done(key)` gets the key the person confirmed. */
  const scanUi = (address, port, label, done) => {
    const out = h('div', { class: 'sshadd', 'data-sshscan': '' });
    const go = h('button', { class: 'btn', type: 'button', 'data-sshscanbtn': '' }, label);
    go.addEventListener('click', () => busy(go, async () => {
      const a = address(); const p = port();
      if (!a) throw new Error('Fill in the address first.');
      const r = await api('POST', '/api/ssh/keyscan', { address: a, port: p });
      const k = r.keys[0];
      const ok = h('input', { type: 'checkbox', 'data-sshconfirm': '' });
      const pin = h('button', { class: 'btn pri', type: 'button', disabled: '', 'data-sshpin': '' }, 'Pin this key');
      ok.addEventListener('change', () => { pin.disabled = !ok.checked; });
      pin.addEventListener('click', () => done(k.key));
      out.replaceChildren(
        h('div', {}, `dop sees ${r.keys.length === 1 ? 'this key' : `${r.keys.length} keys; it pins the first`} at ${a}:${p}:`),
        ...r.keys.map((x, i) => h('div', { class: i ? 'muted sshfp' : 'sshfp', 'data-sshfp': x.fingerprint }, `${x.type}  ${x.fingerprint}`)),
        h('div', {}, 'On the server itself (its console, or a session you already trust) run ', h('code', { 'data-sshcmd': '' }, k.command), ' and compare. Same fingerprint: pin it. A different one: do not; someone may be in between.'),
        h('label', { class: 'inline' }, ok, ` I ran it on the server and the fingerprint is the same: ${k.fingerprint}`), h('div', { class: 'row' }, pin));
    }));
    out.append(go);
    return out;
  };
  const rows = hosts.map((x, i) => {
    const del = h('button', { class: 'btn', type: 'button', 'aria-label': `remove ${x.name}` }, 'Remove');
    del.addEventListener('click', () => { hosts.splice(i, 1); changed(true); });
    const check = h('details', { 'data-sshcheck': x.name }, h('summary', {}, x.hostKeys && x.hostKeys.length ? 'Check the host key' : 'Pin the host key'),
      scanUi(() => x.address, () => x.port || 22, 'Scan from dop', (key) => {
        if (x.hostKeys && x.hostKeys.length && !x.hostKeys.includes(key) && !confirm(`The key of ${x.name} is not the pinned one. Pin the new key only if the server was reinstalled and you compared its fingerprint on the server. Pin it?`)) return;
        x.hostKeys = [key]; changed(true);
      }));
    return h('tr', { 'data-sshhost': x.name },
      h('td', {}, h('b', {}, x.name), x.production ? [' ', h('span', { class: 'pill bad' }, 'production')] : null, x.environment ? [' ', h('span', { class: 'env' }, x.environment)] : null),
      h('td', {}, h('code', {}, `${x.user}@${x.address}${x.port && x.port !== 22 ? `:${x.port}` : ''}`), x.proxyJump ? h('div', { class: 'muted' }, `via ${x.proxyJump}`) : null),
      h('td', {}, fpCell(x.hostKeys), check), h('td', {}, del));
  });
  // add a host: its name, address, account; then the key
  const f = { name: h('input', { type: 'text', placeholder: 'web-1', 'aria-label': 'host name', 'data-sshnew': 'name' }), address: h('input', { type: 'text', placeholder: 'web-1.example.com', 'aria-label': 'address', 'data-sshnew': 'address' }),
    port: h('input', { type: 'number', value: '22', 'aria-label': 'port', 'data-sshnew': 'port', style: 'width:80px' }), user: h('input', { type: 'text', value: 'dop', 'aria-label': 'account', 'data-sshnew': 'user' }),
    environment: h('input', { type: 'text', placeholder: 'prod', 'aria-label': 'environment', 'data-sshnew': 'environment' }), production: h('input', { type: 'checkbox', 'data-sshnew': 'production' }),
    jump: h('select', { 'aria-label': 'jump host', 'data-sshnew': 'jump' }, h('option', { value: '' }, '(direct)'), hosts.map((x) => h('option', { value: x.name }, `via ${x.name}`))) };
  const add = h('details', { class: 'sshadd', 'data-sshaddhost': '', open: hosts.length ? null : '' }, h('summary', {}, 'Add host'),
    h('div', { class: 'row sshnew' }, f.name, f.address, f.port, f.user, f.environment, f.jump, h('label', { class: 'inline' }, f.production, ' production')),
    h('div', { class: 'muted' }, 'dop signs in as this account with the key of the Credential; nothing runs on a host before its key is pinned.'),
    scanUi(() => f.address.value.trim(), () => Number(f.port.value) || 22, 'Add host: scan its key', (key) => {
      const name = f.name.value.trim();
      if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(name)) { toast('A host name: lower case letters, digits and dashes.'); return; }
      if (hosts.some((x) => x.name === name)) { toast(`${name} is already here.`); return; }
      const hst = { name, address: f.address.value.trim(), user: f.user.value.trim() || 'dop', hostKeys: [key] };
      if (Number(f.port.value) && Number(f.port.value) !== 22) hst.port = Number(f.port.value);
      if (f.environment.value.trim()) hst.environment = f.environment.value.trim();
      if (f.production.checked) hst.production = true;
      if (f.jump.value) hst.proxyJump = f.jump.value;
      hosts.push(hst); changed(true); toast(`${name} added with its key pinned`);
    }));
  const rules = h('details', { 'data-sshrules': '' }, h('summary', {}, 'What runs without asking, and what never runs'), h('div', { class: 'muted' }, '…'));
  rules.addEventListener('toggle', async () => {
    if (!rules.open || rules.dataset.loaded) return;
    rules.dataset.loaded = '1';
    const d = await api('GET', '/api/ssh/defaults').catch(() => null);
    if (!d) return;
    const ul = (xs) => h('ul', { class: 'small' }, xs.map((x) => h('li', {}, h('code', {}, x))));
    rules.replaceChildren(rules.firstChild,
      h('p', { class: 'small' }, 'One command, no shell: pipes, ;, &&, redirections and $(…) are refused. A command no rule names waits for a person (W1). On a production host W0 also waits, and W1 needs a second person.'),
      h('h4', {}, 'R: runs at once'), ul(d.R), h('h4', {}, 'W0: small changes'), ul(d.W0), h('h4', {}, 'W1: a person approves the exact command'), ul(d.W1),
      h('h4', {}, 'Never'), h('ul', { class: 'small' }, d.never.map((n) => h('li', {}, `${n.why}${n.liftable ? ' (can be lifted to W1 for these servers)' : ''}`))),
      h('h4', {}, 'Readable folders'), h('div', { class: 'small' }, d.paths.join(', ')));
  });
  box.append(h('label', {}, 'Hosts', h('span', { class: 'help' }, 'The servers of this ToolServer. The agent names one in ssh_run; core connects, the agent never sees the key.')),
    hosts.length ? h('table', { class: 'tbl sshhosts' }, h('tbody', {}, rows)) : h('div', { class: 'muted' }, 'No host yet.'), add, rules);
  return box;
}

/**
 * The key of an ssh-key Credential (SPEC §5.10.12): make the pair in devops-operator (the private key goes into the
 * encrypted store and is never shown), or paste one; then the line for the server's authorized_keys. ssh-ca: the line
 * for TrustedUserCAKeys.
 */
function sshKeyPanel(s) {
  const name = () => (s.source && s.source.store) || (ed.doc.metadata && ed.doc.metadata.name) || '';
  const box = h('div', { class: 'fld sshkey', 'data-sshkey': '' }, h('div', { class: 'muted' }, '…'));
  const from = h('input', { type: 'text', placeholder: '192.0.2.10', 'aria-label': 'address dop connects from', 'data-sshfrom': '' });
  const show = (r) => {
    if (!from.value && r.egress) from.value = r.egress;
    const line = s.type === 'ssh-ca' ? r.trustedCa : r.authorizedKeys;
    box.replaceChildren(h('label', {}, s.type === 'ssh-ca' ? 'The CA key' : 'The key', h('span', { class: 'help' }, `Stored in the connection “${r.name}”: ${r.fingerprint}. The private key never leaves the encrypted store.`)),
      h('div', {}, h('b', {}, 'Public key'), h('pre', { 'data-sshpub': '' }, r.publicKey)),
      s.type === 'ssh-ca'
        ? h('div', {}, h('b', {}, 'On each server: '), 'add this line to the file TrustedUserCAKeys names in /etc/ssh/sshd_config, then reload sshd.', h('pre', { 'data-sshline': '' }, line))
        : h('div', {}, h('b', {}, 'On each server: '), 'add this one line to ~/.ssh/authorized_keys of the account dop signs in as. It only works from dop\'s address and forwards nothing.',
          h('div', { class: 'row' }, h('span', {}, 'dop connects from'), from, (() => { const b = h('button', { class: 'btn', type: 'button' }, 'Update the line'); b.addEventListener('click', () => busy(b, async () => show(await api('GET', `/api/ssh/key?connection=${encodeURIComponent(r.name)}&from=${encodeURIComponent(from.value.trim())}`)))); return b; })()),
          h('pre', { 'data-sshline': '' }, line)));
  };
  const setup = (why) => {
    const gen = h('button', { class: 'btn pri', type: 'button', 'data-sshgen': '' }, 'Generate a key pair in dop');
    gen.addEventListener('click', () => busy(gen, async () => {
      if (!name()) throw new Error('Give the Credential a name first.');
      show(await api('POST', '/api/ssh/keygen', { name: name(), ...(from.value.trim() ? { from: from.value.trim() } : {}) }));
    }, 'key pair made; the private key is stored encrypted'));
    const pk = h('textarea', { rows: '6', placeholder: '-----BEGIN OPENSSH PRIVATE KEY-----', 'aria-label': 'private key', spellcheck: 'false', 'data-sshpaste': '' });
    const save = h('button', { class: 'btn', type: 'button', 'data-sshpastebtn': '' }, 'Store this key');
    save.addEventListener('click', () => busy(save, async () => {
      if (!name()) throw new Error('Give the Credential a name first.');
      await api('POST', '/api/connections/save', { name: name(), provider: 'ssh', fields: { privateKey: pk.value } });
      pk.value = '';
      show(await api('GET', `/api/ssh/key?connection=${encodeURIComponent(name())}`));
    }, 'stored encrypted; it is not shown again'));
    box.replaceChildren(h('label', {}, 'The key', h('span', { class: 'help' }, why)),
      h('div', { class: 'row' }, gen, h('span', { class: 'muted' }, 'ed25519; you get the public key and the line for authorized_keys.')),
      h('details', {}, h('summary', {}, 'Or paste an existing private key'), h('div', { class: 'muted' }, 'Without a passphrase: the store encrypts it. It is never shown again.'), pk, h('div', { class: 'row' }, save)));
  };
  if (!name()) setup('Name the Credential first; the key is stored under that name.');
  else api('GET', `/api/ssh/key?connection=${encodeURIComponent(name())}`).then(show, () => setup(`No key in the connection “${name()}” yet.`));
  return box;
}
const ACTION = {
  create: ['ok', 'Saved now'], profile: ['ok', 'With the profile'], propose: ['you', 'Needs a second person'], after: ['run', 'Made after approval'], skip: ['', 'Already there: skipped'], error: ['bad', 'Problem'],
  saved: ['ok', 'Saved'], proposed: ['you', 'Proposed'], waiting: ['run', 'Waits for approval'], skipped: ['', 'Skipped'], failed: ['bad', 'Not made'],
};
let tplCache = null;
async function loadTemplateList(force) { if (!tplCache || force) tplCache = await api('GET', '/api/templates'); return tplCache; }

/**
 * How wide a form control is, by what it holds (owner 2026-12-27: short fields short, the same kind the same width on
 * every "new …" form): xs a number or a duration, s a name or a pick of a few words, m a list, an id or an e-mail,
 * l an address, a token or a query; full a several-line value. A checkbox or a row of chips keeps its own width.
 * Works for connection fields ({ name, secret, multiline }), template inputs ({ name, type }) and resource fields ({ k, type }).
 */
function fieldSize(f) {
  const t = f.type || (f.multiline ? 'textarea' : 'text');
  if (t === 'bool' || t === 'rows') return '';
  if (t === 'schedule') return 'full';
  if (t === 'textarea' || f.multiline) return 'full';
  const words = `${f.name || f.k || ''} ${f.label || ''}`.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  const ph = String(f.placeholder ?? f.ph ?? (Array.isArray(f.default) ? '' : f.default ?? ''));
  const pat = f.pattern ? String(Array.isArray(f.pattern) ? f.pattern[0] : f.pattern) : '';
  if (t === 'number' || /^\d+(\.\d+)?[smhd]?$/.test(ph) || /\[0-9\]\+\(s\|m/.test(pat) || /\b(valid for|time limit|time range|timeout|ttl|port)\b/.test(words)) return 'xs';
  if (t === 'select') { if (inputSegmented(f)) return ''; const longest = Math.max(0, ...(f.options || []).map((o) => String(Array.isArray(o) ? (/^(.+?): /.exec(o[1]) || [, o[1]])[1] : o).length)); return longest > 22 ? 'l' : longest > 12 ? 'm' : 's'; }
  if (/https?:\/\//.test(ph) || /https/.test(pat) || /\b(url|address|site|jql|endpoint|query|queries)\b/.test(words)) return 'l';
  if (f.secret) return /\bpassword\b/.test(words) ? 'm' : 'l';
  if (t === 'list' || t === 'chan') return 'm';
  if (t === 'ref' || t === 'conn' || t === 'name') return 's';
  if (t === 'combo') return 'm';
  if (/\b(id|uid|arn|account|e-?mail|host|role|repository|project|cluster|description|title|model|server|path|command|image)\b/.test(words)) return 'm';
  if (/\b(name|user|workspace|region|key|colour|color|namespace|environment|zone|team)\b/.test(words)) return 's';
  return 'm';
}
/** A template's select is a row of chips (segmented); a resource form's select is a dropdown. */
const inputSegmented = (f) => !!f.name && !f.k;

function segmented(inp, value, set) {
  const box = h('div', { class: 'segm', role: 'radiogroup', 'aria-label': inp.label, 'data-input': inp.name });
  for (const [v, label] of inp.options) {
    const b = h('button', { type: 'button', class: 'chip', role: 'radio', 'aria-checked': String(v === value), 'aria-pressed': String(v === value), 'data-value': v }, label);
    b.addEventListener('click', () => { for (const x of box.children) { x.setAttribute('aria-checked', 'false'); x.setAttribute('aria-pressed', 'false'); } b.setAttribute('aria-checked', 'true'); b.setAttribute('aria-pressed', 'true'); set(v); });
    box.append(b);
  }
  return box;
}

/** A form over inputs of a template or a pack; `values` is changed in place; `changed()` after each edit. */
function inputForm(inputs, values, changed, refsOf) {
  return inputs.map((inp) => {
    const t = inp.type || 'text';
    const v = values[inp.name];
    let ctl;
    if (t === 'select') ctl = segmented(inp, v, (x) => { values[inp.name] = x; changed(); });
    else if (t === 'schedule') ctl = window.dopSchedule ? window.dopSchedule.editor(v, (x) => { values[inp.name] = x; changed(); }) : h('div', { class: 'muted' }, 'The schedule is edited in YAML here.');
    else if (t === 'bool') { ctl = h('input', { type: 'checkbox', 'data-input': inp.name, 'aria-label': inp.label }); ctl.checked = v === true; ctl.addEventListener('change', () => { values[inp.name] = ctl.checked; changed(); }); }
    else {
      const dl = t === 'ref' ? `dl-in-${inp.name}` : null;
      const box = h('input', { type: 'text', 'data-input': inp.name, 'aria-label': inp.label, list: dl, spellcheck: 'false', autocomplete: 'off', placeholder: inp.example ? `e.g. ${inp.example}` : t === 'list' ? 'comma separated' : '' });
      box.value = v === undefined || v === null ? '' : Array.isArray(v) ? v.join(', ') : String(v);
      box.addEventListener('input', () => { values[inp.name] = t === 'list' ? box.value.split(',').map((x) => x.trim()).filter(Boolean) : box.value.trim(); changed(); });
      ctl = dl ? [box, h('datalist', { id: dl }, refsOf(inp.ref).map((n) => h('option', { value: n })))] : box;
    }
    const z = fieldSize(inp);
    return h('div', { class: `fld${z ? ` sz-${z}` : ''}`, 'data-fieldbox': inp.name, 'data-size': z || null },
      h('label', {}, inp.label, inp.optional ? h('span', { class: 'muted' }, ' (optional)') : null, inp.hint ? h('span', { class: 'help' }, inp.hint) : null, ctl),
      h('div', { class: 'ferr', role: 'alert' }));
  });
}
function markInputs(root, problems) {
  for (const box of root.querySelectorAll('[data-fieldbox]')) {
    const msg = problems[box.dataset.fieldbox] || '';
    box.classList.toggle('bad', !!msg);
    box.querySelector('.ferr').textContent = msg;
  }
}

/** The plan as a list: kind, name, what happens to it and why. */
function planList(items) {
  if (!items.length) return h('div', { class: 'empty' }, 'Nothing to make.');
  return h('ul', { class: 'plan', 'data-plan': '' }, items.map((i) => {
    const [tone, label] = ACTION[i.action || i.status] || ['', i.action || i.status];
    return h('li', { 'data-plan-item': `${i.kind}/${i.name}`, 'data-action': i.action || i.status },
      h('span', { class: `pill ${tone}` }, label), ' ', h('span', { class: 'pill' }, KIND_UI[i.kind] ? KIND_UI[i.kind].title : i.kind), ' ', h('b', { class: 'key' }, i.name),
      i.neededBy ? h('span', { class: 'muted' }, ` · needed by ${i.neededBy}`) : null,
      (i.why && (Array.isArray(i.why) ? i.why.length : i.why)) ? h('div', { class: 'small muted' }, Array.isArray(i.why) ? i.why.join('; ') : i.why) : null);
  }));
}

/** Run a save of the new-resource flow: the button waits, errors are said; the page is not redrawn (it shows the result). */
async function making(btn, fn) {
  btn.disabled = true;
  try { await fn(); } catch (e) { toast(e.message); btn.disabled = false; }
}
