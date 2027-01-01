// dop · the Inbox (#inbox[/<tab>…]): Needs you, the conversations, Tasks and its filters, Findings, Why tasks fail. A
// part of the page loaded when its address opens (UI_PARTS in shell.js; asked for at once when the page opens on
// it); it uses the page's helpers, read when it runs.
'use strict';
/**
 * The reads of a tab switch (owner 2026-12-30: the sub-tabs of Findings took seconds, every switch read the whole Inbox
 * again). A page drawn for a tab link (nav.tabSwitch) takes what the same read answered a moment ago (within
 * TAB_KEEP_MS); a copy older than TAB_FRESH_MS is read again in the background right after the draw (a live redraw).
 * Every other draw (a live one, after an action, a new address) reads anew and keeps the answer for the next switch;
 * any change (a POST) forgets them all.
 */
const TAB_KEEP_MS = 120_000, TAB_FRESH_MS = 15_000;
function tabRead(path) {
  const k = tabKept.get(path);
  if (k && !live && nav.tabSwitch() && Date.now() - k.at < TAB_KEEP_MS) {
    if (Date.now() - k.at > TAB_FRESH_MS) tabOwed = true;
    return k.p;
  }
  const p = api('GET', path);
  const e = { at: Date.now(), p };
  tabKept.set(path, e);
  p.catch(() => { if (tabKept.get(path) === e) tabKept.delete(path); });
  return p;
}
/**
 * Opens a folded section for the address on screen now (a link to an item inside it); `scroll`: the item to bring into
 * view. `drawnAt` (foldAt of the address the page was drawn for): a draw that ends after the person went on to another
 * address (a live redraw still loading) opens nothing there: it would open the fold of the page they went to.
 */
function foldOpenHere(id, scroll, drawnAt) {
  if (drawnAt !== undefined && drawnAt !== foldAt()) return;
  foldHere.set(id, foldAt());
  const s = document.querySelector(`main .blk[data-fold="${id}"]`);
  if (s && s.unfold) s.unfold();
  if (scroll) scroll.scrollIntoView({ block: 'center' });
}
/** The h2 of a folded section: the toggle (chevron, title, the preview line), then `extra` (a button of its own). */
function foldHead(id, title, preview, attrs = {}, ...extra) {
  return h('h2', { ...attrs, 'data-fold': id },
    h('button', { type: 'button', class: 'fold-t', 'data-fold-toggle': id },
      h('span', { class: 'fold-c', 'aria-hidden': 'true' }, ico('M6 4l4 4-4 4', 13)), h('span', { class: 'fold-n' }, title),
      preview ? h('span', { class: 'fold-pv', 'data-fold-preview': '' }, preview) : null), ...extra);
}
/** The preview of a folded list: its newest item's title and how long ago. */
const foldPreview = (title, at) => (title ? `${String(title).split('\n')[0].slice(0, 120)}${at ? ` · ${ago(at)}` : ''}` : '');
/**
 * The order of Needs you (owner 2026-12-29, «Approve поднимать выше, чем Answer»): core's needs-order.ts, read from
 * /api/inbox (needOrder); this copy is only for an older core. Approve, Answer, the rest, Knowledge.
 */
const NEED_ORDER = { groups: ['approve', 'answer', 'other', 'knowledge'], of: { approvals: 'approve', config: 'approve', ssh: 'approve', sql: 'approve', issues: 'approve', profiles: 'approve', clicreds: 'approve', claude: 'approve',
  'failures:fix-ready': 'approve', 'failures:same-cause': 'approve', 'failures:draft-fix': 'approve', decisions: 'answer', questions: 'answer', clarify: 'answer', playbook: 'answer', 'failures:needs-playbook': 'answer', knowledge: 'knowledge' } };
const needOrderOf = (ib) => (ib && ib.needOrder && Array.isArray(ib.needOrder.groups) && ib.needOrder.of ? ib.needOrder : NEED_ORDER);
/** The group of a section of Needs you (approve, answer, other, knowledge). */
const needGroupOf = (ib, sec, kind) => { const o = needOrderOf(ib).of; return (kind && o[`${sec}:${kind}`]) || o[sec] || 'other'; };
/** Sorts the rows of Needs you in place: group, production first, urgency, the oldest first; equal rows keep their order. */
function sortNeedRows(ib, rows) {
  const groups = needOrderOf(ib).groups;
  const key = (x) => [groups.indexOf(needGroupOf(ib, x.sec, x.kind)), x.prod ? 0 : 1, x.rank, x.at];
  const idx = new Map(rows.map((x, i) => [x, i]));
  rows.sort((a, b) => { const ka = key(a), kb = key(b); for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]; return idx.get(a) - idx.get(b); });
  return rows;
}
const URGENCY = ['critical', 'high', 'medium', 'low'];
/**
 * The card of a locked credentials file: the password (never kept in the page after the click), Unlock. A person
 * signed in with a code only; after 5 wrong passwords it stays locked for 15 minutes.
 */
function credsUnlockCard(c) {
  const pw = h('input', { type: 'password', autocomplete: 'off', 'aria-label': `password of ${c.name}`, placeholder: 'password of the file', 'data-credsfile-password': '', disabled: c.canUnlock && !c.lockedUntil ? null : '' });
  const go = h('button', { class: 'btn pri', 'data-credsfile-unlock': c.name, disabled: '' }, 'Unlock');
  pw.addEventListener('input', () => { go.disabled = !pw.value || !c.canUnlock; });
  pw.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !go.disabled) go.click(); });
  go.addEventListener('click', () => act(go, async () => {
    const v = pw.value; pw.value = ''; go.disabled = true;
    const r = await api('POST', '/api/creds-file/unlock', { password: v });
    await meAgain();
    toast(`unlocked: ${many(r.count, 'sign-in')} in memory only${r.made && r.made.length ? `; ${many(r.made.length, 'credential')} made (read-only in git)` : ''}`);
  }));
  return h('div', { class: 'card it', 'data-credsfile-card': c.name },
    h('p', { class: 'small' }, h('b', {}, c.name), ` holds ${many(c.count, 'sign-in')}${c.created ? `, exported ${c.created.slice(0, 10)}` : ''}. dop started locked: the values are read only with its password, and then kept in memory only — never on disk, in a log or a backup. Lock now (Settings → Infrastructure → Health & build), the idle lock or a restart forget them.`),
    c.items && c.items.length ? h('ul', { class: 'small', 'data-credsfile-items': '' }, c.items.map((x) => h('li', {}, `${x.title} (${x.type})${x.expires ? ` · until ${x.expires.slice(0, 10)}` : ''}`))) : h('p', { class: 'muted small' }, 'Its items are named only after the unlock (their names are encrypted too).'),
    c.problem ? h('p', { class: 'why small', 'data-credsfile-problem': '' }, c.problem) : null,
    c.lockedUntil ? h('p', { class: 'why small', 'data-credsfile-lockout': '' }, `Too many wrong passwords: try again after ${new Date(c.lockedUntil).toLocaleTimeString()}.`)
      : h('p', { class: 'muted small' }, `${c.triesLeft} ${c.triesLeft === 1 ? 'try' : 'tries'} before it stays locked for 15 minutes.`),
    c.canUnlock ? h('div', { class: 'row' }, pw, go) : h('p', { class: 'muted small', 'data-credsfile-direct-only': '' }, 'Only a person signed in with a one-time code unlocks it: an API token, MCP or an agent cannot.'));
}
/**
 * --whole-home: what agents get (the scan of that home, names only) and the warnings. By default information only:
 * Got it hides the card until the set changes, nothing waits for it. With Policy spec.wholeHome.confirm: true the
 * typed confirmation (the user's name): sandbox agents wait until it is confirmed; a new sign-in or key asks again.
 */
function wholeHomeCard(c) {
  const added = new Set((c.changed && c.changed.added) || []);
  const list = wholeHomeList(c.items, added);
  if (!c.confirm) {
    const got = h('button', { class: 'btn small', 'data-wholehome-seen': '' }, 'Got it');
    got.addEventListener('click', () => act(got, () => api('POST', '/api/whole-home/seen', { hash: c.hash }), 'noted'));
    return h('div', { class: 'card it', 'data-wholehome-card': c.user, 'data-wholehome-info': '' },
      h('p', { class: 'small' }, 'dop runs as ', h('b', {}, c.user), ' with ', h('code', {}, '--whole-home'), `: its home ${c.home} is read-only in each worker, with these sign-ins. Information only: sandbox agents do not wait for anyone. Commands still go through the tool allow-lists, approvals and deny rules. Which file a command reads is not recorded; the audit says the whole home was there for each task.`),
      c.warnings.length ? h('ul', { class: 'why small', 'data-wholehome-warnings': String(c.warnings.length) }, c.warnings.map((w) => h('li', {}, w))) : null,
      ...list,
      c.changed && c.changed.gone.length ? h('p', { class: 'muted small', 'data-wholehome-gone': '' }, `Gone since you last read it: ${c.changed.gone.join(', ')}`) : null,
      h('p', { class: 'muted small' }, 'Tip: give this user scoped sign-ins only (a fine-grained GitHub token, a read-only AWS role). The list stays in Settings → Health.'),
      c.canConfirm ? h('div', { class: 'row' }, got) : null);
  }
  const typed = h('input', { type: 'text', autocomplete: 'off', placeholder: `type ${c.user} to confirm`, 'aria-label': `type ${c.user} to confirm`, 'data-wholehome-typed': '' });
  const ok = h('button', { class: 'btn pri', 'data-wholehome-confirm': '', disabled: '' }, 'Confirm: agents get these');
  typed.addEventListener('input', () => { ok.disabled = typed.value.trim() !== c.user || !c.canConfirm; });
  ok.addEventListener('click', () => act(ok, () => api('POST', '/api/whole-home/confirm', { typed: typed.value.trim(), hash: c.hash }), 'confirmed: sandbox agents may start'));
  return h('div', { class: 'card it', 'data-wholehome-card': c.user },
    h('p', { class: 'small' }, 'dop runs as ', h('b', {}, c.user), ' with ', h('code', {}, '--whole-home'), `: its home ${c.home} goes read-only into each worker, with these sign-ins. Commands still go through the tool allow-lists, approvals and deny rules. Which file a command reads is not recorded; the audit says the whole home was there for each task.`),
    c.warnings.length ? h('ul', { class: 'why small', 'data-wholehome-warnings': String(c.warnings.length) }, c.warnings.map((w) => h('li', {}, w))) : null,
    ...list,
    c.changed && c.changed.gone.length ? h('p', { class: 'muted small', 'data-wholehome-gone': '' }, `Gone since the last confirmation: ${c.changed.gone.join(', ')}`) : null,
    h('p', { class: 'muted small' }, 'Tip: give this user scoped sign-ins only (a fine-grained GitHub token, a read-only AWS role).'),
    c.canConfirm ? h('div', { class: 'row' }, typed, ok) : h('p', { class: 'muted small', 'data-wholehome-direct-only': '' }, 'Only a person signed in with a one-time code confirms it: an API token, MCP or an agent cannot.'));
}
/** The pinned row of Needs you while production is red. */
function prodNeedRow() {
  const v = prodNow;
  const first = v.problems.find((p) => p.env === 'production');
  const oldest = Math.min(...v.problems.filter((p) => p.env === 'production').map(prodSince));
  const card = GK.list(h('ul', { class: 'plist', 'data-prod-list': 'needs' }), v.problems.filter((p) => p.env === 'production'), (p) => prodItem(p, false), { key: 'prod-needs', page: 25, wrap: (b) => h('li', { class: 'pmore' }, b) });
  const row = nrow({ key: 'prod', chip: 'Production', tone: 'bad', card,
    title: `${v.count} problem${v.count === 1 ? '' : 's'} in production`, at: oldest,
    meta: first ? `${first.title} · ${first.where}${v.count > 1 ? ` · +${v.count - 1} more` : ''}` : '',
    actions: [h('button', { class: 'btn bad small', 'data-row-open': '' }, 'Look')] });
  row.classList.add('prodrow');
  row.setAttribute('data-prod-row', String(v.count));
  row.setAttribute('data-sec', 'prod');
  row.setAttribute('data-n', '1');
  return row;
}

// ---------------------------------------------------------------- day
const LANES = [['work', 'Working'], ['watch', 'Waiting on a watch · 0 tokens'], ['you', 'Waiting for you'], ['blocked', 'Blocked'], ['queued', 'Queued']];
const mdy = (ms) => new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' });
/**
 * The timeline of Inbox → Jobs → Timeline (was the Day page, then Inbox → Today, then History, then a fold under the
 * list of Jobs): where the time went, per operator, and the log. `o.onRange(v)`: a period chip was picked; `o.totals(d)`:
 * the period's totals under the chart (null: none). A click on a task's lane opens its job.
 */
async function dayContent(range, o = {}) {
  const d = await api('GET', `/api/day?range=${range}`);
  const span = d.to - d.from;
  const long = span > 26 * 3600e3;
  // a time as the range reads it: the hour within a day, the day and the hour beyond
  const at = (ms) => (long ? `${mdy(ms)} ${hm(ms)}` : hm(ms));
  const X = (v) => `${(Math.max(0, Math.min(1, (v - d.from) / span)) * 100).toFixed(2)}%`;
  const W = (a, b) => `${Math.max(0.3, ((Math.min(b, d.to) - Math.max(a, d.from)) / span) * 100).toFixed(2)}%`;
  // the axis: every 3 hours for 24 h; local midnights for 7 days, every 5th for 30 days
  const ticks = [];
  if (!long) { const step = span > 2 * 3600e3 ? 3 * 3600e3 : 10 * 60e3; for (let v = Math.ceil(d.from / step) * step; v < d.to; v += step) ticks.push(v); }
  else {
    const every = span > 10 * 86_400e3 ? 5 : 1;
    const t = new Date(d.from); t.setHours(24, 0, 0, 0);
    for (let k = 0; t.getTime() < d.to; k++, t.setDate(t.getDate() + 1)) if (k % every === 0) ticks.push(t.getTime());
  }
  const lanes = [h('div', { class: 'lane' }, h('div', { class: 'll' }), h('div', { class: 'ax' }, ticks.map((v) => h('span', { style: `left:${X(v)}` }, long ? mdy(v) : hm(v)))))];
  // the bars: events on the tickets per hour (24 h), per 6 hours (7 days), per day (30 days)
  const bk = d.buckets || [], bms = d.bucketMs || 3600e3, top = Math.max(1, ...bk), sum = bk.reduce((a, b) => a + b, 0);
  const per = bms >= 86_400e3 ? 'day' : bms >= 6 * 3600e3 ? '6 hours' : 'hour';
  lanes.push(h('div', { class: 'lane bars', 'data-day-bars': String(bk.length), 'data-bucket': per },
    h('div', { class: 'll', title: `Events on the tickets, per ${per}` }, h('span', {}, `${many(sum, 'event')} · per ${per}`)),
    h('div', { class: 'tr' }, bk.map((n, i) => { const a = d.to - (bk.length - i) * bms, b = a + bms;
      return h('span', { class: `bar${n ? '' : ' z'}`, 'data-bar': n, style: `left:${X(a)};width:calc(${W(a, b)} - 1px);height:${n ? Math.max(6, Math.round((n / top) * 100)) : 4}%`,
        title: `${at(Math.max(a, d.from))}–${at(b)} · ${many(n, 'event')}` }); }))));
  for (const g of d.groups) {
    lanes.push(h('div', { class: 'gh' }, badge('devops'), ' ', g.operator));
    if (!g.lanes.length) lanes.push(h('div', { class: 'lane' }, h('div', { class: 'll' }, h('span', {}, 'No task activity in this window')), h('div', { class: 'tr' })));
    for (const l of g.lanes) {
      const marks = [];
      if (l.done) marks.push(h('span', { class: 'mk ok', style: `left:${X(l.done)}`, title: `${l.key} done ${at(l.done)}` }));
      if (l.failed) marks.push(h('span', { class: 'mk bad', style: `left:${X(l.failed)}`, title: `${l.key} failed ${at(l.failed)}` }));
      // a click on the row opens the task's job, as a row of the list does (owner 2026-12-25); its key is that link for
      // the keyboard; the small link opens the task's page
      lanes.push(h('div', { class: 'lane click', 'data-lane': l.key, title: `${l.key}: click to open the task`, onclick: (e) => { if (!e.target.closest('a') && !String(getSelection() || '')) location.hash = jobHref(l.key); } },
        h('div', { class: 'll', title: l.title }, h('a', { class: 'tlkey', href: jobHref(l.key), 'data-lane-job': l.key, 'aria-label': `Open the task ${l.key}: ${l.title}` }, l.key), h('a', { class: 'tlink', href: `#task/${encodeURIComponent(l.key)}`, 'data-lane-task': l.key, title: `Open the task ${l.key}`, 'aria-label': `Open the task ${l.key}` }, 'task ↗'), ' ', h('span', {}, l.title)),
        h('div', { class: 'tr' }, l.segments.map((sg) => h('span', {
          class: `sg ${sg.kind}${sg.to === null ? ' live' : ''}`, 'data-kind': sg.kind, style: `left:${X(sg.from)};width:${W(sg.from, sg.to ?? d.to)}`,
          title: `${l.key} · ${(LANES.find((x) => x[0] === sg.kind) || [])[1]}${sg.note ? ` · ${sg.note}` : ''} · ${at(sg.from)}–${sg.to === null ? 'now' : at(sg.to)}`,
        })), marks)));
    }
  }
  lanes.push(h('div', { class: 'gh' }, 'Your decisions'));
  lanes.push(h('div', { class: 'lane' }, h('div', { class: 'll' }, h('span', {}, d.yours.length ? `${d.yours.length} in this window` : 'none in this window')),
    h('div', { class: 'tr' }, d.yours.map((y) => h('span', { class: 'mk ins', style: `left:${X(y.at)}`, title: `${at(y.at)} · ${y.task || ''} ${y.text}` })))));
  return [h('h2', { 'data-tone': 'teal', 'data-blk': 'today' }, DAY_RANGE.find((x) => x[0] === range)[2]),
    h('div', { class: 'jtlper', role: 'group', 'aria-label': 'Period' }, DAY_RANGE.map(([v, label, long]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(v === range), 'data-range': v, title: long,
      onclick: () => (o.onRange ? o.onRange(v) : null) }, label))),
    d.since ? h('p', { class: 'muted day-since', 'data-day-since': '' }, `History starts ${new Date(d.since).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' })}: the window shows what exists from there.`) : null,
    h('div', { class: 'legend' }, LANES.map(([k, label]) => h('span', {}, h('i', { class: `sg ${k}`, style: 'position:static' }), label))),
    h('div', { class: 'day' }, lanes),
    o.totals ? o.totals(d) : null,
    h('h2', {}, 'Log'),
    d.log.length ? h('table', { class: 't', 'data-log': '' }, h('tr', {}, h('th', {}, 'Time'), h('th', {}, 'Task'), h('th', {}, 'Who'), h('th', {}, 'What')),
      d.log.slice(0, 50).map((r) => h('tr', {}, h('td', {}, at(r.at)), h('td', { class: 'key' }, r.task || ''), h('td', {}, r.actor), h('td', {}, r.text))))
      : h('div', { class: 'empty' }, 'Nothing happened in this window.')].filter(Boolean);
}

// ---------------------------------------------------------------- improve
const FINDING_KIND = (f) => (f.kind === 'source' ? `from ${f.data.source || 'an operator'}` : f.kind === 'alert' ? `${f.status === 'resolved' || f.data.state === 'resolved' ? 'resolved' : f.data.severity || 'alert'} · ${f.data.provider === 'datadog' ? 'Datadog ' : ''}${f.data.source || 'Alertmanager'}` : f.kind);
/** An alert's labels and annotations, as text; its runbook as a link only when it is https. */
function alertDetails(f) {
  const d = f.data || {};
  const rows = [['Host', d.host], ...(d.provider === 'datadog' ? [['Monitor state', d.ddState], ['Priority', d.priority]] : []), ['Since', d.since ? new Date(d.since).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : null], ['Resolved', d.resolvedAt ? new Date(d.resolvedAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : null],
    ...Object.entries(d.annotations || {}).filter(([k]) => k !== 'runbook_url' && k !== 'runbook').map(([k, v]) => [k, v]),
    ['Labels', Object.entries(d.labels || {}).map(([k, v]) => `${k}=${v}`).join(', ')]].filter(([, v]) => v);
  const rb = httpsLink(d.runbook);
  return h('dl', { class: 'kv al', 'data-alert': d.fingerprint || '' }, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))]),
    rb ? [h('dt', {}, 'Runbook'), h('dd', {}, h('a', { href: rb, target: '_blank', rel: 'noopener noreferrer' }, rb))] : null,
    httpsLink(d.link) ? [h('dt', {}, 'Monitor'), h('dd', {}, h('a', { href: httpsLink(d.link), target: '_blank', rel: 'noopener noreferrer', 'data-alert-link': '' }, d.provider === 'datadog' ? 'Open in Datadog ↗' : httpsLink(d.link)))] : null);
}

function findingCard(f, fs) {
  const box = h('div', { class: 'card', 'data-finding': f.key },
    h('div', { class: 'hd' }, h('span', { class: `pill ${f.kind === 'theme' ? 'run' : f.kind === 'alert' ? (f.status === 'resolved' || f.data.state === 'resolved' ? 'ok' : f.figure >= 4 ? 'bad' : 'you') : f.kind === 'source' ? '' : 'you'}` }, FINDING_KIND(f)), h('span', { class: 'ti' }, f.title),
      f.hours !== null ? h('span', { class: 'muted' }, `~${f.hours} h a month (estimate)`) : null, h('span', { class: 'muted' }, `seen ${f.seen}×`),
      f.severity ? h('span', { class: 'muted', 'data-severity': f.severity }, `severity ${f.severity}`) : null,
      h('button', { class: 'btn discuss', 'data-discuss': f.id, title: 'Ask the agent about it, in its own chat', onclick: () => discussFinding(f.id) }, ico(ICON.chat), 'Discuss')),
    h('p', {}, f.proposal), f.kind === 'alert' ? alertDetails(f) : null, findingMetrics(f));
  const act = h('div', { class: 'row' });
  if (f.status === 'resolved') return box;
  if (f.status === 'ticketed' && f.ticketBy === 'auto') box.append(h('span', { class: 'pill', 'data-auto-filed': '', title: 'by the Policy rule improve.autoFile; nobody confirmed the draft' }, 'filed automatically'));
  if (f.interrupted) box.append(h('div', { class: 'fix', 'data-interrupted': '' }, `A filing of its ticket started ${ago(f.filing.at)} and did not finish: the tracker may have it. Look there, then record its key, or file it again.`));
  const tracker = fs.tracker;
  // without a Gitea intake to file in: the draft, filed in the profile's tracker or recorded by hand (SPEC §5.11)
  const draftFlow = async () => {
    act.replaceChildren(h('div', { 'data-draft': '' }, h('p', { class: 'muted' }, 'Loading the draft…')));   // held from now on
    const d = await api('GET', `/api/findings/${f.id}/draft`);
    const key = h('input', { placeholder: 'PLAT-123', 'data-ticket-key': '', size: 12 });
    const out = h('div', { 'data-dry': '' });
    const send = async (body) => {
      if (f.interrupted && body.confirm) body = { ...body, again: true };
      const r = await api('POST', `/api/findings/${f.id}/ticket`, body);
      if (r.dryRun) { out.replaceChildren(h('div', { class: 'pend' }, r.text)); toast('Dry run: nothing was filed'); return; }
      toast(`Ticket ${r.ticket}`); refresh();
    };
    act.replaceChildren(h('div', { 'data-draft': '' },
      h('p', { class: 'muted' }, tracker ? `Nothing is filed until you confirm. It goes to ${tracker.fileIn}${d.dryRun ? ' (dry-run: core shows what it would file, and files nothing)' : ''}. The draft:` : 'Nothing is filed until you confirm. The draft:'),
      h('pre', { class: 'draft' }, `${d.summary}\n\n${d.description}`),
      h('div', { class: 'row' },
        tracker ? h('button', { class: 'btn pri', 'data-confirm': '', onclick: () => send({ confirm: true }) }, d.dryRun ? 'Show what would be filed' : `File it in ${tracker.fileIn}`) : null, ' ',
        tracker ? 'or record one you filed: ' : 'No tracker is connected: file it yourself, then record its key: ', key, ' ',
        h('button', { class: 'btn', 'data-record': '', onclick: () => send({ ticket: key.value.trim() }) }, 'Record'), ' ',
        h('button', { class: 'btn', onclick: refresh }, 'Cancel')),
      out));
  };
  box.append(findingActions(f, { fallback: f.status === 'open' && fs.mayFile !== false ? draftFlow : null, select: fs.select, fileIn: tracker ? tracker.fileIn : null, dryRun: !!fs.dryRun }), act);
  return box;
}

// the tag cloud (SPEC §5.11): the selected tag, the source group and the topic narrow the cloud and the proposals. They
// live in the address (#inbox/findings?group=ward&topic=k8s&tag=…), so a reload, a live redraw, back/forward and a
// shared link keep them; a click rewrites the address in place (no new history step, no reload of the page)
let impSel = null;
let impGrp = 'all';
let impTopic = null;
/** The sub-tabs of Inbox → Findings (owner 2026-12-26: the page was too long): each its own ?view=. */
const FD_VIEWS = [['proposals', 'Proposals'], ['filed', 'Filed'], ['resolved', 'Resolved alerts'], ['muted', 'Muted'], ['recipes', 'Recipes and tags']];
let fdView = 'proposals';
function patternsFilterRead() {
  const q = new URLSearchParams(route().q.slice(1));
  impSel = q.get('tag') || null; impGrp = q.get('group') || 'all'; impTopic = q.get('topic') || null;
  fdRuleSel = q.get('rule') || null; fdSort = FD_ORDER[q.get('sort')] ? q.get('sort') : 'hosts'; fdQ = q.get('q') || '';
  fdView = FD_VIEWS.some(([v]) => v === q.get('view')) ? q.get('view') : 'proposals';
}
/** The filter of the page as it is now, for a link that keeps it (`more` changes some of it). */
const patternsNow = (more = {}) => ({ view: fdView, tag: impSel, group: impGrp, topic: impTopic, rule: fdRuleSel, sort: fdSort, q: fdQ, ...more });
function patternsFilterWrite() {
  const { view, arg } = route();
  if (view !== 'inbox' || !/^findings(\/|$)/.test(arg || '')) return;
  const path = location.hash.split('?')[0];
  const want = `${path}${patternsHref(patternsNow()).slice(FD_HOME.length)}`;
  if (want !== location.hash) history.replaceState(history.state, '', want);
  // the sub-tabs keep the filter picked since they were drawn (a sort chip, the search)
  for (const t of document.querySelectorAll('main [data-fd-view]')) t.setAttribute('href', patternsHref(patternsNow({ view: t.dataset.fdView, rule: null })));
}
/** The tags of the cloud (themes of the tickets, findings) the group and the topic of the address leave; drops a tag or topic they hide. */
function cloudVisible(tags) {
  const seen = new Set(tags.map((t) => t.group));
  // a group asked for by name (an operator's "Findings (N) →") stays picked even with nothing in it: it shows 0
  if (impGrp !== 'all' && !CLOUD_GRP[impGrp] && !seen.has(impGrp)) impGrp = 'all';
  const inGrp = tags.filter((t) => impGrp === 'all' || t.group === impGrp);
  if (impTopic && !inGrp.some((t) => (t.topic || 'other') === impTopic)) impTopic = null;
  const vis = inGrp.filter((t) => !impTopic || (t.topic || 'other') === impTopic);
  if (impSel && tags.some((t) => t.key === impSel) && !vis.some((t) => t.key === impSel)) impSel = null;
  return new Set(vis.map((t) => t.key));
}

// ---------------------------------------------------------------- Inbox → Findings by problem (owner 2026-12-25)
// One row per problem (a rule: a Ward check, an alert name, a FinOps saving kind), never per host: core groups the open
// findings (GET /api/findings/groups), the page sorts and filters them. Sort, filter and the open problem (?rule=) are in
// the address, like the filters above.
let fdSort = 'hosts';
let fdQ = '';
let fdRuleSel = null;
/** The problems unfolded by hand (null: none touched yet, the first row is open). */
let fdOpen = null;
const FD_SORTS = [['hosts', 'Most hosts'], ['rising', 'Rising'], ['severity', 'Severity'], ['newest', 'Newest']];
const fdRise = (g) => g.wk - g.prev;
const FD_ORDER = {
  hosts: (a, b) => b.hostN - a.hostN || b.n - a.n || a.label.localeCompare(b.label),
  // the most new this week over the week before first, then the most new this week
  rising: (a, b) => fdRise(b) - fdRise(a) || b.wk - a.wk || b.hostN - a.hostN || a.label.localeCompare(b.label),
  severity: (a, b) => b.sev - a.sev || b.hostN - a.hostN || b.n - a.n || a.label.localeCompare(b.label),
  // the problem whose newest finding was first seen last
  newest: (a, b) => b.newest - a.newest || b.hostN - a.hostN || a.label.localeCompare(b.label),
};
/** The first problems shown; the rest fold under "Everything else". */
const FD_SHOWN = 12;
/** The groups of the cloud's address (?group=) as the operator that found a problem. */
const FD_GRP_SRC = { cost: 'finops', theme: 'devops', bottleneck: 'devops' };
const fdNum = (n) => n.toLocaleString('en-US');
const FD_SEVW = ['', 'low', 'medium', 'high'];
const fdSevDot = (s) => h('span', { class: `fd-sev s${s}`, role: 'img', title: `severity ${FD_SEVW[s]}`, 'aria-label': `severity ${FD_SEVW[s]}`, 'data-fd-sev': FD_SEVW[s] });
const fdTrend = (g) => { const d = fdRise(g); return h('span', { class: `fd-tr ${d > 0 ? 'up' : d < 0 ? 'dn' : ''}`, 'data-fd-trend': String(d), title: `new this week ${g.wk}, the week before ${g.prev}` }, d > 0 ? `▲ ${fdNum(d)}` : d < 0 ? `▼ ${fdNum(-d)}` : '–'); };
const fdSpark = (g, key) => h('span', { class: 'fd-spk' }, spk(g.days, { key: `fd-${key}`, label: `${g.label}: new findings a day, ${g.days.length} days`, color: fdRise(g) > 0 ? 'var(--bad)' : 'var(--run)',
  tip: (i) => [h('b', {}, i === g.days.length - 1 ? 'Today' : `${g.days.length - 1 - i} d ago`), ` ${g.days[i]} new`] }));
const fdHostWord = (n) => (n === 1 ? 'host' : 'hosts');
/** A host of a problem as a link to its page; none (a finding about no host, "—") is plain text, never a link to a host "—". */
const fdHostLink = (host, bold) => (host === '—' ? h('span', { class: bold ? 'key muted' : 'muted', 'data-fd-nohost': '' }, '—') : bold ? h('a', { class: 'key', href: serverHref(host) }, h('b', {}, host)) : h('a', { href: serverHref(host) }, host));
const fdMatch = (g, q) => !q || g.label.toLowerCase().includes(q) || g.hosts.some((x) => x.host.toLowerCase().includes(q));
const fdGrpOk = (g) => impGrp === 'all' || g.src === (FD_GRP_SRC[impGrp] || impGrp);
const fdEnvPill = (env) => h('span', { class: `pill ${env === 'production' ? 'bad' : ''}` }, env);

/** One problem: a row that unfolds its top 5 hosts and the way to all of them. */
function fdRow(g, max, open) {
  const top = g.hosts.slice(0, 5);
  const d = h('details', { class: 'fd-row', 'data-fd-rule': g.key, open: open ? '' : null },
    h('summary', { 'aria-label': `${g.label}: ${fdNum(g.hostN)} ${fdHostWord(g.hostN)}, ${many(g.clusters, 'cluster')}, ${many(g.n, 'finding')}, severity ${FD_SEVW[g.sev]}` },
      fdSevDot(g.sev), h('span', { class: 'fd-name' }, badge(g.src), ' ', h('b', {}, g.label)),
      h('span', { class: 'fd-hosts', 'data-fd-hosts': String(g.hostN) }, h('span', { class: 'fd-bar' }, h('i', { style: `width:${Math.max(2, Math.round(g.hostN / max * 100))}%` })), h('b', {}, fdNum(g.hostN)), ` ${fdHostWord(g.hostN)}`),
      h('span', { class: 'fd-cl muted' }, many(g.clusters, 'cluster')), fdSpark(g, g.key), fdTrend(g), h('span', { class: 'fd-n muted', 'data-fd-n': String(g.n) }, many(g.n, 'finding'))),
    h('div', { class: 'fd-top', 'data-fd-top': g.key },
      h('table', { class: 't' }, h('tr', {}, h('th', {}, 'Host'), h('th', {}, 'Cluster'), h('th', {}, 'Environment'), h('th', { class: 'n' }, 'Findings'), h('th', {}, 'Last seen')),
        top.map((x) => h('tr', { 'data-fd-top-host': x.host }, h('td', { class: 'key' }, fdHostLink(x.host)), h('td', {}, x.cluster), h('td', {}, fdEnvPill(x.env)), h('td', { class: 'n' }, fdNum(x.n)), h('td', {}, x.last ? ago(x.last) : '—')))),
      h('a', { href: patternsHref(patternsNow({ rule: g.key, tag: null })), class: 'fd-more', 'data-fd-all': g.key }, g.hostN === 1 ? 'The host with this problem and its finding →' : `All ${fdNum(g.hostN)} hosts with this problem →`)));
  d.addEventListener('toggle', () => {
    if (!fdOpen) fdOpen = new Set([...document.querySelectorAll('main .fd-row[open]')].map((e) => e.dataset.fdRule));
    if (d.open) fdOpen.add(g.key); else fdOpen.delete(g.key);
  });
  return d;
}
/** "By problem": the sort chips and the filter, then the first 12 problems, the rest folded. */
function fdByProblem(G, mayWrite = () => true) {
  const list = h('div', { 'data-fd-list': '' });
  const chips = FD_SORTS.map(([k, l]) => h('button', { type: 'button', class: 'chip', 'data-fd-sort': k, 'aria-pressed': String(fdSort === k), onclick: () => { fdSort = k; draw(); } }, l));
  // the filter of the problems and hosts is the Inbox's search on top (owner 2026-12-29), the same ?q=
  let shownN = 0;
  const sum = h('small', { class: 'muted', 'data-fd-sum': '' });
  function draw() {
    for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.fdSort === fdSort));
    const needle = fdQ.trim().toLowerCase();
    const rules = G.rules.filter((g) => fdGrpOk(g) && fdMatch(g, needle)).sort(FD_ORDER[fdSort]);
    shownN = rules.length;
    const max = Math.max(1, ...rules.map((g) => g.hostN));
    const isOpen = (g, i) => (fdOpen ? fdOpen.has(g.key) : i === 0);
    const shown = rules.slice(0, FD_SHOWN), rest = rules.slice(FD_SHOWN);
    // the numbers of the Inbox's old Fleet findings block (owner 2026-12-29: on this tab only): open, new today, problems, hosts
    sum.replaceChildren(h('span', { 'data-fd-open': String(G.total) }, `${fdNum(G.total)} open findings`), ' · ',
      h('span', { 'data-fd-new': String(G.new24 || 0) }, `${G.new24 ? `+${fdNum(G.new24)}` : '0'} new today`), ' · ',
      `${many(G.rules.length, 'problem')} · `, h('span', { 'data-fd-sum-hosts': String(G.hosts) }, `${fdNum(G.hosts)} ${fdHostWord(G.hosts)} in ${many(G.clusters, 'cluster')}`));
    let fold = null;
    if (rest.length) {
      // drawn when unfolded: hundreds of rows wait until someone asks for them
      const restHosts = new Set(rest.flatMap((g) => g.hosts.map((x) => x.host))).size;
      fold = h('details', { class: 'fd-rest', 'data-fd-rest': String(rest.length) }, h('summary', {}, `Everything else: ${many(rest.length, 'problem')}, ${many(rest.reduce((a, g) => a + g.n, 0), 'finding')} on ${fdNum(restHosts)} ${fdHostWord(restHosts)}`));
      const fill = () => { if (fold.open && fold.children.length === 1) fold.append(...rest.map((g, i) => fdRow(g, max, isOpen(g, i + FD_SHOWN)))); };
      fold.addEventListener('toggle', fill);
      if (rest.some((g, i) => isOpen(g, i + FD_SHOWN))) { fold.open = true; fill(); }
    }
    // (replaceChildren writes a null as the text "null": only the parts there are)
    list.replaceChildren(...[
      rules.length ? h('div', { class: 'fd-head muted', 'aria-hidden': 'true' }, h('span', {}, ''), h('span', {}, 'Problem'), h('span', {}, 'Hosts'), h('span', {}, 'Clusters'), h('span', {}, 'New a day, 14 d'), h('span', {}, 'This week'), h('span', {}, 'Findings')) : null,
      ...shown.map((g, i) => fdRow(g, max, isOpen(g, i))), fold,
      rules.length ? null : h('p', { class: 'muted fd-none', 'data-fd-none': '' }, G.rules.length ? `No problem${impGrp !== 'all' ? ` of ${CLOUD_GRP[impGrp] || impGrp}` : ''}${fdQ.trim() ? ` or host matches "${fdQ.trim()}"` : ''}.` : 'No open findings.')].filter(Boolean));
    if (mayWrite()) patternsFilterWrite();
  }
  draw();
  const el = blk('by-problem', 'rose', h('h2', {}, 'By problem ', sum),
    h('div', { class: 'fd-ctl' }, h('div', { class: 'fbar', role: 'group', 'aria-label': 'Sort problems', style: 'margin:0' }, chips)), list);
  el.redraw = () => { draw(); return shownN; };
  return el;
}
/** #inbox/findings?rule=<id>: every host with that problem, each finding with its actions (Discuss, Fix, Mute, Ticket). */
function fdRuleView(G, fs) {
  const back = patternsHref(patternsNow({ rule: null, tag: null }));
  const g = G && G.rules.find((x) => x.key === fdRuleSel);
  const crumb = crumbTrail(['Findings', back, { 'data-fd-back': '' }], g ? g.label : 'Problem');
  if (!g) return [crumb, h('p', { class: 'muted', 'data-fd-gone': '' }, 'No open finding has this problem now. ', h('a', { href: back }, 'All problems'))];
  const byId = new Map(fs.findings.map((f) => [f.id, f]));
  const items = g.hosts.flatMap((x) => (x.ids || []).map((id) => byId.get(id)).filter(Boolean).map((f) => ({ key: f.key, f, x })));
  const sel = new Map();
  const bulk = bulkBar(sel, items.some((it) => it.f.ward), { all: () => items.map((it) => it.f) });
  const fsSel = { ...fs, select: (f, on) => { if (on) sel.set(f.id, f); else sel.delete(f.id); bulk.draw(); } };
  const paged = pagedCards(items, (it) => h('div', { class: 'fd-hf', 'data-fd-host': it.x.host },
    h('div', { class: 'fd-hl' }, fdHostLink(it.x.host, true), h('span', { class: 'muted' }, `cluster ${it.x.cluster}`), fdEnvPill(it.x.env), h('span', { class: 'muted' }, it.f.last ? `last seen ${ago(it.f.last)}` : '')),
    findingCard(it.f, fsSel)), { 'data-fd-rule-list': g.key }, 'rule');
  return [crumb, blk('problem', 'rose', h('h2', {}, badge(g.src), ' ', g.label, ' ', h('span', { class: `pill ${g.sev === 3 ? 'bad' : g.sev === 2 ? 'you' : ''}`, 'data-fd-sev': FD_SEVW[g.sev] }, FD_SEVW[g.sev])),
    h('div', { class: 'fd-rnums', 'data-fd-rule-view': g.key },
      h('span', { 'data-fd-hosts': String(g.hostN) }, h('b', {}, fdNum(g.hostN)), ` ${fdHostWord(g.hostN)}`), h('span', {}, h('b', {}, fdNum(g.clusters)), g.clusters === 1 ? ' cluster' : ' clusters'),
      h('span', {}, h('b', {}, fdNum(g.n)), g.n === 1 ? ' finding' : ' findings'), h('span', { class: 'muted' }, 'new a day, 14 d ', fdSpark(g, `rule-${g.key}`)), h('span', { class: 'muted' }, 'this week ', fdTrend(g))),
    bulk.el, paged.el)];
}
/** The Policy's auto-filing rule in one line: on → where, how many today; or off, and what it would file. */
function autoFileLine(af) {
  if (!af || !af.rule) return h('p', { class: 'muted', 'data-autofile': 'none' }, 'Auto-filing: off. A rule in the Policy (improve.autoFile) files matching findings as tickets by itself; turning it on is W1. ', h('a', { href: FT_HOME, 'data-autofile-settings': '' }, 'Turn it on →'));
  const where = af.tracker.fileIn || `intake ${af.tracker.intake}`;
  const count = `${af.today} of ${af.perDay} today`;
  const next = af.next.slice(0, 5).map((x) => x.title).join('; ');
  return h('p', { class: af.on ? '' : 'muted', 'data-autofile': af.on ? 'on' : 'off' },
    af.on ? `Auto-filing: on → ${where}, ${count}.` : `Auto-filing: off (${af.why}) → ${where}, ${count}.`,
    af.next.length ? ` ${af.on ? 'Next' : 'It would file'}: ${next}${af.next.length > 5 ? ` and ${af.next.length - 5} more` : ''}.` : ' Nothing waits for it.',
    af.interrupted.length ? h('span', { class: 'fix', 'data-autofile-interrupted': '' }, ` A filing did not finish for ${af.interrupted.map((x) => x.title).join('; ')}: look in the tracker.`) : null,
    ' ', h('a', { href: FT_HOME, 'data-autofile-settings': '' }, 'Change →'));
}

/**
 * Finding cards a page at a time (5,000 open findings are not 5,000 cards in the page): `set(pred)` shows the first
 * PAT_PAGE that match, "Show more" the next ones; a card is made once and kept (its ticks, its open forms); `reach(key)`
 * makes sure that card is in the page. Returns how many match.
 */
const PAT_PAGE = 50;
function pagedCards(list, draw, attrs, key) {
  const box = h('div', attrs);
  const built = new Map();
  const card = (f) => { if (!built.has(f.key)) built.set(f.key, draw(f)); return built.get(f.key); };
  const more = h('button', { type: 'button', class: 'btn ghost small gk-more', 'data-pat-more': key });
  let pred = () => true, n = PAT_PAGE, m = list;
  const render = () => {
    m = list.filter(pred);
    box.replaceChildren(...m.slice(0, n).map(card));
    if (m.length > n) { more.textContent = `Show ${Math.min(PAT_PAGE, m.length - n)} more · ${m.length - n} not shown`; box.append(more); }
    return m.length;
  };
  more.onclick = () => { n += PAT_PAGE; render(); };
  render();
  return { el: box, set(p) { pred = p; n = PAT_PAGE; return render(); }, reach(k) { const i = m.findIndex((f) => f.key === k); if (i >= n) { n = Math.ceil((i + 1) / PAT_PAGE) * PAT_PAGE; render(); } } };
}
/** A list answer of core as the page reads it: a missing or broken answer is an empty list, never a crash. */
const fdList = (x) => (x && Array.isArray(x.findings) ? x : { ...(x || {}), findings: [], muted: (x && x.muted) || [] });
/**
 * A tag picked (a row or bar of Recipes and tags, a pasted ?tag= address): its filtered list is brought to the top of
 * the window, under the sticky bar, and the focus goes there, once per address change; Back/Forward (the scroll it
 * had comes back) and the later redraws of the same address leave the scroll alone.
 */
let fdTagScrolled = -1;
function fdTagScroll(el) {
  if (!el || !el.isConnected || fdTagScrolled === handsOn.navs) return;
  fdTagScrolled = handsOn.navs;
  if (nav.restoring()) return;
  const bar = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--toph')) || 52;
  window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - bar - 8), left: 0, behavior: 'instant' });
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}
/** The sub-tabs of Inbox → Findings, with their counts; the current one marked. */
function fdViewTabs(n) {
  return h('div', { class: 'itabs ib fdtabs', role: 'tablist', 'aria-label': 'Findings', 'data-fd-views': '' }, FD_VIEWS.map(([v, label]) =>
    h('a', { href: patternsHref(patternsNow({ view: v, rule: null })), role: 'tab', class: v === fdView ? 'on' : '', 'aria-selected': String(v === fdView), 'data-fd-view': v },
      label, n[v] === undefined ? null : h('span', { class: 'tabn', 'data-fd-view-n': String(n[v]) }, String(n[v])))));
}
/**
 * Inbox → Findings (owner 2026-12-26: it was Fleet → Findings): what the operators and the flow scan found, in four
 * sub-tabs (?view=): Proposals (By problem, the open ones, bulk, Muted), Filed, Resolved alerts, Recipes and tags (the
 * four summary tiles above them were removed, owner 2026-12-30). `focus` (#inbox/findings/<key>, the links of filed tickets) opens the sub-tab that holds
 * that finding with it marked; a theme that is no finding opens filtered by its tag; one that is gone says so.
 * Returns the parts of the page, and what to do once it is on screen; null when it went to another address.
 */
/** A finding the Inbox's search finds: its ticket's key, or the words in its title, key, service and what it is about. */
function qFinding(f, q) {
  if (!q) return true;
  if (f.ticket && qKeyIs(f.ticket, q)) return true;
  const data = f.data && typeof f.data === 'object' ? Object.values(f.data).filter((v) => typeof v === 'string' || typeof v === 'number').join(' ') : '';
  return qWordsIn(q, `${f.title} ${f.key} ${f.ticket || ''} ${f.service || ''} ${data}`.toLowerCase());
}
/** The mark the Inbox's search finds on the Findings tab: it runs the tab's own filter and counts what is shown. */
const fdSearchHost = (run) => { const el = h('span', { hidden: true, 'data-search-host': 'findings' }); el.dopSearch = run; return el; };
async function findingsTab(focus, drawnAt) {
  // the address this page was drawn for: a draw still on its way after the person went to another address (an old
  // Patterns link that lands here with its filter) must not write its own filter over the new one
  const navAt = handsOn.navs;
  const days = localStorage.getItem('dop-days') || '30';
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  // the sub-tab of the address reads its own list only, the counts of the others come from core (owner 2026-12-30:
  // every switch read every list, 2,000 findings each time); a link to one finding reads them all to find its tab.
  // A switch between the sub-tabs takes what was read a moment ago (tabRead) and reads it again in the background.
  patternsFilterRead();
  const need = (v) => !!focus || fdView === v;
  const none = Promise.resolve(null);
  const [r0, fs0, filed0, resolved0, groups, n0] = await Promise.all([tabRead(`/api/improve?days=${days}`).catch(soft),
    need('proposals') || fdView === 'muted' || (fdView === 'recipes' && impSel) ? tabRead('/api/findings').catch(soft) : none,
    need('filed') ? tabRead('/api/findings?status=ticketed').catch(soft) : none, need('resolved') ? tabRead('/api/findings?status=resolved').catch(soft) : none,
    need('proposals') ? tabRead('/api/findings/groups?hosts=all').catch(soft) : none, tabRead('/api/findings/counts').catch(soft), loadKnowledgeCount()]);
  const r = r0 || { cloud: [], rows: [], days: Number(days) }, filed = fdList(filed0), resolved = fdList(resolved0);
  // what the cards need besides the list (the tracker, mayFile, muted…) comes with every list
  const fs = fs0 ? fdList(fs0) : { ...fdList(filed0 || resolved0), findings: [], muted: [] };
  const failedLoad = !r0 || (need('proposals') && !fs0) || (need('filed') && !filed0) || (need('resolved') && !resolved0);
  const scan = h('button', { class: 'btn', 'data-scan': '', title: 'Scan the state now (it also runs daily, with no tokens)', onclick: async () => {
    const x = await api('POST', '/api/findings/scan', {}); toast(`Scanned: ${((x && x.findings) || []).length} finding(s)`); refresh();
  } }, 'Scan now');
  const cloud = r.cloud || [];
  const rows = r.rows || [];
  if (r.topics && r.topics.length) chatTopics = r.topics;
  // the finding the address names: its sub-tab; a theme that is no finding: its tag; gone: a plain note
  let gone = null;
  if (focus) {
    const has = (l) => l.findings.some((f) => f.key === focus);
    const muted = (fs.muted || []).some((f) => f.key === focus);
    if (has(fs) || muted) fdView = 'proposals';
    else if (has(filed)) fdView = 'filed';
    else if (has(resolved)) fdView = 'resolved';
    else if (cloud.some((t) => t.key === focus)) { location.replace(patternsHref({ tag: focus })); return null; }
    else {
      const dis = fdList(await api('GET', '/api/findings?status=dismissed').catch(soft));
      const d = dis.findings.find((f) => f.key === focus);
      gone = h('p', { class: 'note', 'data-fd-gone-key': focus, role: 'status' }, 'This finding is no longer open',
        d ? [` (dismissed${d.title ? `: ${d.title}` : ''}). `, h('a', { href: patternsHref({ view: 'filed' }) }, 'Filed'), ' · ', h('a', { href: FD_HOME }, 'Proposals and Muted')] : '.');
    }
    if (muted) gone = h('p', { class: 'note', 'data-fd-muted-key': focus, role: 'status' }, 'This finding is muted: it is in the Muted fold below the proposals.');
  }
  if (impSel && !cloud.some((t) => t.key === impSel)) impSel = null;
  if (handsOn.navs === navAt) patternsFilterWrite();
  // the counts of the sub-tabs: the list read here, else core's count of it (muted ones left out, as in the lists)
  const nOf = (x, l, k) => (x ? l.findings.length : n0 && typeof n0[k] === 'number' ? n0[k] : undefined);
  const counts = { proposals: nOf(fs0, fs, 'open'), filed: nOf(filed0, filed, 'ticketed'), resolved: nOf(resolved0, resolved, 'resolved'), muted: fs0 ? (fs.muted || []).length : n0 && typeof n0.muted === 'number' ? n0.muted : undefined, recipes: rows.length };
  const lead = [fdViewTabs(counts), failedLoad ? h('p', { class: 'err', 'data-fd-load-err': '' }, 'Some findings could not be read just now; the page shows what came. It reads them again with the next change.') : null, gone];
  const mark = () => {
    const linked = focus && [...document.querySelectorAll('main [data-finding]')].find((c) => c.dataset.finding === focus);
    if (linked) { linked.setAttribute('data-linked', ''); linked.style.outline = '2px solid var(--acc, #4c7cf0)'; linked.scrollIntoView({ block: 'center' }); }
  };
  // one problem's page: every host with it, each finding with its actions
  if (fdView === 'proposals' && fdRuleSel) return { body: [...lead, fdRuleView(groups, fs)], after: () => {} };
  // a selected tag (a link from Recipes and tags, an old address) shows only its proposal (a theme without one
  // says when it becomes one); a group or a topic (an operator's "Findings (N) →") shows the proposals of its themes and
  // findings, and narrows By problem to that operator. The filter goes to the address, so a redraw or a reload keeps it.
  const narrowedNow = () => impGrp !== 'all' || !!impTopic;
  // Muted (SPEC §5.11.6): every mute, the quick answers' rule mutes too, with who, why, until when, and Unmute
  if (fdView === 'muted') {
    const m = fs.muted || [];
    const fold = mutedFold(m, 'muted-tab', true);
    return { body: [...lead, h('h2', {}, `Muted (${m.length})`),
      fold || h('div', { class: 'empty', 'data-fd-muted-none': '' }, 'Nothing is muted.')], after: () => {} };
  }
  if (fdView === 'filed' || fdView === 'resolved') {
    const list = fdView === 'filed' ? filed.findings : resolved.findings.slice().sort((a, b) => String((b.data || {}).resolvedAt || '').localeCompare(String((a.data || {}).resolvedAt || ''))).slice(0, 50);
    const paged = list.length ? pagedCards(list, (f) => findingCard(f, fs), fdView === 'filed' ? { 'data-filed': '' } : { 'data-resolved': '' }, fdView) : null;
    const filterNote = h('p', { class: 'muted', 'data-cloud-filter': '', hidden: true });
    const inCloud = cloudVisible(cloud);
    const setPaged = (q) => (paged ? paged.set((f) => (impSel ? f.key === impSel : !narrowedNow() || inCloud.has(f.key)) && qFinding(f, q)) : 0);
    if (paged) {
      const shown = setPaged(qParse(fdQ));
      if (impSel || narrowedNow()) { filterNote.hidden = false; filterNote.replaceChildren(`Showing ${shown} of ${list.length}. `, h('a', { class: 'btn', 'data-cloud-clear': '', href: patternsHref({ view: fdView }) }, 'Show all')); }
    }
    const host = fdSearchHost((q) => ({ n: setPaged(q), m: list.length }));
    const body = fdView === 'filed'
      ? [h('h2', {}, `Filed (${filed.findings.length})`), h('p', { class: 'muted' }, 'Findings filed as tickets, by a person or by the auto-filing rule. Each links to its ticket.'), filterNote,
        paged ? paged.el : h('div', { class: 'empty' }, 'No finding filed yet.')]
      : [h('h2', {}, `Resolved alerts (${resolved.findings.length})`), h('p', { class: 'muted' }, 'Alerts that stopped firing. One that fires again comes back to Proposals; after 30 days quiet it is forgotten.'), filterNote,
        paged ? paged.el : h('div', { class: 'empty' }, 'No alert stopped firing lately.')];
    return { body: [host, ...lead, ...body], after: () => { if (focus && paged) paged.reach(focus); mark(); } };
  }
  // a bar or a row of a tag (owner 2026-12-29): Recipes and tags stays on screen with that tag in its address
  // (?view=recipes&tag=…) and the open findings of the tag right under the table; picked again: scrolled to again
  const tagOfRow = (x) => (x.kind === 'tag' && cloud.some((t) => t.key === `theme:${x.what}`) ? `theme:${x.what}` : null);
  const tagHref = (key) => patternsHref({ view: 'recipes', tag: key });
  const pickTag = (key) => (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (location.hash === tagHref(key)) { fdTagScrolled = -1; fdTagScroll(document.querySelector('main [data-fd-tag-findings]')); return; }
    location.hash = tagHref(key);
  };
  if (fdView === 'recipes') {
    const t = impSel ? cloud.find((x) => x.key === impSel) : null;
    let tagBox = null;
    if (t) {
      const list = fs.findings.filter((f) => f.key === t.key);
      const sel = new Map();
      const bulk = bulkBar(sel, false, { all: () => list });
      const fsSel = { ...fs, select: (f, on) => { if (on) sel.set(f.id, f); else sel.delete(f.id); bulk.draw(); } };
      const paged = list.length ? pagedCards(list, (f) => findingCard(f, fsSel), { 'data-findings': '' }, 'tag') : null;
      // "Show all": the tag goes from the address in place, the table stays where it is
      const showAll = () => {
        impSel = null; patternsFilterWrite();
        if (tagBox) tagBox.remove();
        for (const r of document.querySelectorAll('main [data-improve] tr.sel')) { r.classList.remove('sel'); r.removeAttribute('aria-current'); }
      };
      tagBox = h('div', { class: 'fd-tagbox', 'data-fd-tag-findings': t.key },
        h('h3', {}, `Open findings: ${t.label} (${list.length})`),
        h('p', { class: 'muted', 'data-cloud-filter': '' }, `Showing "${t.label}" only. `, list.length ? '' : 'It has no proposal yet: a theme becomes one at 5 tickets in 30 days, or when it rises by half. ',
          h('button', { class: 'btn', 'data-cloud-clear': '', onclick: showAll }, 'Show all')),
        bulk.el, paged ? paged.el : null);
    }
    return { body: [...lead, h('h2', { 'data-tone': 'slate' }, 'Recipes and tags'),
      segButtons(days, [['30', '30 days'], ['90', '90 days']], 'days'),
      rows.length ? improveChart(rows, tagOfRow, pickTag, tagHref) : null,
      rows.length ? h('table', { class: 't', 'data-improve': '' },
        h('tr', {}, h('th', {}, 'What'), h('th', {}, 'Kind'), h('th', { class: 'n' }, 'Tasks'), h('th', { class: 'n' }, 'A month'), h('th', { class: 'n' }, "People's hours a month"), h('th', { class: 'n' }, 'Done / failed')),
        rows.map((x) => h('tr', { 'data-what': x.what, ...(t && tagOfRow(x) === t.key ? { class: 'sel', 'aria-current': 'true' } : {}) },
          h('td', { class: 'key' }, tagOfRow(x) ? h('a', { href: tagHref(tagOfRow(x)), 'data-improve-tag': tagOfRow(x), onclick: pickTag(tagOfRow(x)) }, x.what) : x.what), h('td', {}, x.kind), h('td', { class: 'n' }, String(x.tasks)), h('td', { class: 'n' }, String(x.perMonth)),
          h('td', { class: 'n' }, x.hoursPerMonth === null ? '—' : `${x.hoursPerMonth} h`), h('td', { class: 'n' }, x.kind === 'playbook' ? `${x.done} / ${x.failed}` : ''))))
        : h('div', { class: 'empty' }, 'Nothing came back twice in this window.'), tagBox],
    after: () => { if (tagBox) fdTagScroll(tagBox); } };
  }
  // Proposals: By problem, then the open findings; several at once: select cards, then Mute them or a ticket each (SPEC §5.11.5)
  const sel = new Map();
  const bulk = bulkBar(sel, false, { all: () => fs.findings });
  const fsSel = { ...fs, select: (f, on) => { if (on) sel.set(f.id, f); else sel.delete(f.id); bulk.draw(); } };
  const openPaged = fs.findings.length ? pagedCards(fs.findings, (f) => findingCard(f, fsSel), { 'data-findings': '' }, 'open') : null;
  const openList = openPaged ? openPaged.el : h('div', { class: 'empty' }, 'Nothing over a threshold.');
  const filterNote = h('p', { class: 'muted', 'data-cloud-filter': '', hidden: true });
  let byProblem = null;
  const showAll = () => { impSel = null; impGrp = 'all'; impTopic = null; applyFilter(); if (byProblem) byProblem.redraw(); };
  const applyFilter = () => {
    const inCloud = cloudVisible(cloud);
    const narrowed = narrowedNow();
    // the cards that match are drawn (a page at a time), the others are not in the page
    const pass = (f) => (impSel ? f.key === impSel : !narrowed || inCloud.has(f.key)) && qFinding(f, qParse(fdQ));
    const all = fs.findings.length;
    const shown = openPaged ? openPaged.set(pass) : 0;
    const t = cloud.find((x) => x.key === impSel);
    filterNote.hidden = !t && !narrowed;
    const what = [impGrp !== 'all' ? CLOUD_GRP[impGrp] || impGrp : null, impTopic ? topicOf(impTopic).label : null].filter(Boolean).join(', ');
    if (t) filterNote.replaceChildren(`Showing "${t.label}" only. `, shown ? '' : 'It has no proposal yet: a theme becomes one at 5 tickets in 30 days, or when it rises by half. ',
      h('button', { class: 'btn', 'data-cloud-clear': '', onclick: showAll }, 'Show all'));
    else if (narrowed) filterNote.replaceChildren(h('span', { 'data-cloud-shown': `${shown}/${all}` }, `Showing ${shown} of ${all} proposals: ${what}. `),
      h('button', { class: 'btn', 'data-cloud-clear': '', onclick: showAll }, 'Show all'));
    // a filter picked on the page (a chip, a group, the search with a match) opens the folded list it narrows
    if ((t || narrowed || (shown && qParse(fdQ))) && filterNote.isConnected) foldOpenHere('proposals', null, drawnAt);
    if (handsOn.navs === navAt) patternsFilterWrite();
    return shown;
  };
  applyFilter();
  byProblem = groups ? fdByProblem(groups, () => handsOn.navs === navAt) : null;
  // "Proposals" once (owner 2026-12-29, the menu audit): the tab says it; Scan now and what a scan does are the tab's
  // head, and the open findings are a section of the tab, folded at first (#394) with the newest one on its line
  // no sentence about the scan (owner 2026-12-30: it is in Help → Inbox); where a ticket is filed is the Ticket button's tooltip
  const scanHead = h('div', { class: 'fd-scanhd', 'data-fd-scan-head': '' }, scan);
  const host = fdSearchHost(() => { if (byProblem) byProblem.redraw(); return { n: applyFilter(), m: fs.findings.length }; });
  return { body: [host, ...lead, scanHead, byProblem,
    // folded (owner 2026-12-28): one row with the newest proposal; a link to one of them, or a filter, opens it
    foldHead('proposals', `Every open finding (${fs.findings.length})`, (() => { const l = fs.findings.reduce((x, y) => (!x || (y.first || 0) > (x.first || 0) ? y : x), null); return l ? `newest: ${foldPreview(l.title, l.first)}` : ''; })(),
      { 'data-tone': 'indigo', 'data-blk': 'proposals' }),
    autoFileLine(fs.autoFile),
    filterNote, bulk.el, openList, mutedFold(fs.muted, 'patterns')],
  after: () => {
    // a link to a proposal (or a muted one), a tag or a group picked: the folded Proposals opens for this address
    if ((focus && (openPaged || (fs.muted || []).some((f) => f.key === focus))) || impSel || narrowedNow() || (qParse(fdQ) && fs.findings.some((f) => qFinding(f, qParse(fdQ))))) foldOpenHere('proposals', null, drawnAt);
    if (focus && openPaged) openPaged.reach(focus);
    if (focus && (fs.muted || []).some((f) => f.key === focus)) { const m = document.querySelector('main [data-muted-fold=patterns]'); if (m) m.open = true; }
    mark();
    // a tag (an old ?tag= link): the note and its card at the top, once per address (after the fold opened)
    if (!focus && impSel && !filterNote.hidden) fdTagScroll(filterNote);
  } };
}

/** Improve's one chart: what comes back most, by people's hours a month (else by tasks a month); a tag's bar filters the page. */
function improveChart(rows, tagOfRow = () => null, pickTag = null, tagHref = (key) => patternsHref({ tag: key })) {
  const hours = rows.some((x) => x.hoursPerMonth);
  const top = rows.slice().sort((a, b) => (hours ? (b.hoursPerMonth || 0) - (a.hoursPerMonth || 0) : 0) || b.perMonth - a.perMonth).slice(0, 8);
  const max = Math.max(1, ...top.map((x) => (hours ? x.hoursPerMonth || 0 : x.perMonth)));
  return cpanel('improve', hours ? "People's hours a month, by recipe and tag" : 'Tasks a month, by recipe and tag', 'The biggest wins first; hover a row for its numbers.',
    hbars(top.map((x) => { const v = hours ? x.hoursPerMonth || 0 : x.perMonth;
      return { name: x.what, value: v, max, short: hours ? `${v} h` : String(v), text: `${x.what}: ${x.tasks} tasks, ${x.perMonth} a month${x.hoursPerMonth !== null ? `, ${x.hoursPerMonth} h of people's time a month` : ''}${x.kind === 'playbook' ? `, ${x.done} done / ${x.failed} failed` : ''}`, attrs: { 'data-improve-bar': x.what, ...(tagOfRow(x) && pickTag ? { onclick: pickTag(tagOfRow(x)) } : {}) }, ...(tagOfRow(x) ? { href: tagHref(tagOfRow(x)) } : {}) }; }), { key: 'improve' }));
}

/** One Ward finding in the Inbox: its severity and rank, where, what to change; Mute, Ticket, Fix, and Seen. */
function securityCard(s) {
  const seen = h('button', { class: 'btn', 'data-sec-seen': s.id }, 'Seen');
  seen.addEventListener('click', () => act(seen, () => api('POST', `/api/findings/${s.id}/seen`, {}), 'marked seen'));
  const lv = { critical: 'bad', high: 'bad', medium: 'warn' }[s.level] || 'wt';
  return h('div', { class: 'card it', 'data-secitem': s.id, 'data-level': s.level, ...(s.level === 'critical' ? { style: '--e:var(--bad)' } : {}) },
    h('div', { class: 'hd', style: 'align-items:center' }, badge('ward'), h('span', { class: `pill ${lv}` }, s.level), s.rank ? h('span', { class: 'key', 'data-rank': String(s.rank) }, `rank ${s.rank}`) : null,
      h('span', { class: 'muted' }, `${s.isNew ? 'new' : 'changed'} · ${s.cluster ? `cluster ${s.cluster}` : 'this cluster'} · ${s.check}${s.changedAt ? ` · ${ago(s.changedAt)}` : ''}`)),
    h('span', { class: 'ti' }, s.title),
    s.proposal ? h('div', { class: 'fix' }, s.proposal) : null,
    findingActions(s, { select: s.select }),
    h('div', { class: 'row' }, s.task ? h('a', { class: 'key', href: `#task/${encodeURIComponent(s.task)}`, 'data-sec-task-link': s.task }, `fix task ${s.task}`) : null, seen,
      h('a', { href: dashHref('ward', s.source) }, 'All findings')));
}
/**
 * The log its reporter ships, live: monospace on the dark screen, folded by step lines, a search, times in the viewer's
 * local 24-hour clock; it follows new lines until the person scrolls up, then "Jump to live" brings it back. Read-only.
 */
function termOf(item) {
  if (termNow && termNow.item === item) { termNow.reattach(); return termNow; }
  if (termNow) termNow.close();
  const scr = h('div', { class: 'scr short term', role: 'log', 'aria-label': `terminal of work item ${item}`, 'aria-live': 'off', tabindex: '0', 'data-term-log': item });
  const find = h('input', { type: 'search', placeholder: 'Search the terminal…', 'aria-label': 'search the terminal', 'data-term-search': '' });
  const fold = h('button', { type: 'button', class: 'btn', 'data-term-fold': '', title: 'fold or unfold every step' }, 'Fold steps');
  const copy = h('button', { type: 'button', class: 'btn', 'data-term-copy': '', title: 'copy the lines shown' }, 'Copy');
  const status = h('span', { 'data-term-status': '' }, 'loading…');
  const count = h('span', { 'data-term-count': '' });
  const jump = h('button', { type: 'button', hidden: true, 'data-term-jump': '' }, 'Jump to live ↓');
  const el = h('div', { class: 'scrw', 'data-term': item }, h('div', { class: 'scrbar' }, find, fold, copy), scr, h('div', { class: 'scrft' }, status, count, jump));
  const x = { item, el, following: true, top: 0, cursor: 0, lines: 0, total: 0, sec: null, folded: new Set() };
  const q = () => find.value.trim().toLowerCase();
  const allLines = () => scr.querySelectorAll('.ln');
  const filter = () => {
    const w = q();
    let n = 0;
    for (const s of scr.querySelectorAll('.tsec')) {
      let hit = 0;
      for (const ln of s.querySelectorAll('.tbody .ln')) { const on = !w || ln.textContent.toLowerCase().includes(w); ln.classList.toggle('off', !on); if (on) { hit++; n++; } }
      const head = s.querySelector('.tsh');
      const headHit = head && w && head.textContent.toLowerCase().includes(w);
      if (head && headHit) n++;
      // while searching a folded step with hits opens; a step with none is hidden
      s.classList.toggle('off', !!w && !hit && !headHit);
      s.classList.toggle('open', w ? hit > 0 : !x.folded.has(s.dataset.sec));
      if (head) head.setAttribute('aria-expanded', String(s.classList.contains('open')));
    }
    count.textContent = w ? `${many(n, 'line')} match of ${x.lines}` : `${many(x.lines, 'line')}${x.total > x.lines ? ` (the newest of ${x.total})` : ''}`;
  };
  const bottom = () => { scr.scrollTop = scr.scrollHeight; };
  const setFollow = (on) => { x.following = on; jump.hidden = on; el.dataset.following = String(on); if (on) bottom(); };
  setFollow(true);
  scr.addEventListener('scroll', () => {
    if (!scr.isConnected) return;
    x.top = scr.scrollTop;
    const atEnd = scr.scrollHeight - scr.scrollTop - scr.clientHeight < 24;
    if (atEnd !== x.following) setFollow(atEnd);
  });
  jump.addEventListener('click', () => setFollow(true));
  find.addEventListener('input', () => { filter(); if (x.following) bottom(); });
  find.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !q()) return;
    const hit = [...allLines()].filter((ln) => !ln.classList.contains('off') && ln.offsetParent && ln.textContent.toLowerCase().includes(q()));
    const nxt = hit.find((ln) => ln.offsetTop > scr.scrollTop + 4) || hit[0];
    if (nxt) { setFollow(false); scr.scrollTop = nxt.offsetTop - 4; }
  });
  fold.addEventListener('click', () => {
    const secs = [...scr.querySelectorAll('.tsec[data-sec]')].filter((s) => s.dataset.sec !== '0');
    const anyOpen = secs.some((s) => !x.folded.has(s.dataset.sec));
    for (const s of secs) { if (anyOpen) x.folded.add(s.dataset.sec); else x.folded.delete(s.dataset.sec); }
    // the step that runs now stays open: that is what the person came for
    if (anyOpen && x.sec) x.folded.delete(x.sec.dataset.sec);
    filter();
    if (x.following) bottom();
  });
  copy.addEventListener('click', async () => {
    const text = [...allLines()].filter((ln) => !ln.classList.contains('off')).map((ln) => ln.textContent).join('\n');
    try { await navigator.clipboard.writeText(text); toast(`${many(text.split('\n').length, 'line')} copied`); } catch { toast('the browser did not let the page copy'); }
  });
  const tm = (l) => h('span', { class: 't', title: new Date(l.at).toLocaleString() }, hms(l.at));
  /** A section: a step line (a button that folds what follows) and its lines; the lines before any step have no head. */
  const section = (l) => {
    const id = l ? String(l.seq) : '0';
    const s = h('div', { class: 'tsec open', 'data-sec': id });
    const body = h('div', { class: 'tbody' });
    if (l) {
      const n = h('span', { class: 'tn muted' });
      const head = h('button', { type: 'button', class: 'ln step start tsh', 'data-seq': l.seq, 'data-stream': 'step', 'aria-expanded': 'true' }, h('span', { class: 'tc', 'aria-hidden': 'true' }), tm(l), `${TERM_MARK.step} ${l.text}`, n);
      head.addEventListener('click', () => { if (x.folded.has(id)) x.folded.delete(id); else x.folded.add(id); filter(); });
      s.append(head);
      s.count = n;
    }
    s.append(body);
    s.body = body;
    s.n = 0;
    scr.append(s);
    return s;
  };
  const add = (lines) => {
    if (!lines.length) return;
    for (const l of lines) {
      if (l.seq <= x.cursor) continue;
      x.cursor = l.seq;
      x.lines++;
      if (l.stream === 'step') { x.sec = section(l); continue; }
      if (!x.sec) x.sec = section(null);
      const bad = l.stream === 'out' && /\b(exit [1-9]\d*|failed|error|timed out)\b/i.test(l.text);
      x.sec.body.append(h('div', { class: `ln ${l.stream === 'out' ? `exit ${bad ? 'bad' : 'ok'}` : l.stream === 'note' ? 'text' : l.stream}`, 'data-seq': l.seq, 'data-stream': l.stream }, tm(l), `${TERM_MARK[l.stream] || '•'} ${l.text}`));
      x.sec.n++;
      if (x.sec.count) x.sec.count.textContent = ` · ${many(x.sec.n, 'line')}`;
    }
    filter();
    if (x.following) bottom();
  };
  const showStatus = (r, w) => {
    x.total = r.total;
    const ended = w && (w.status === 'done' || w.status === 'failed');
    status.replaceChildren(!r.total ? 'Nothing shipped yet: its reporter sends what it does here (MCP work_log).'
      : ended ? `ended ${ago(w.finished || w.updated)}` : h('span', { class: 'tlive' }, '● live'), r.total ? ` · newest ${ago(r.lines.length ? r.lines[r.lines.length - 1].at : Date.now())}` : '');
  };
  x.pull = async () => {
    if (x.pulling) { x.again = true; return; }
    x.pulling = true;
    try {
      do {
        x.again = false;
        const r = await api('GET', `/api/work/${item}/log?after=${x.cursor}`);
        add(r.lines);
        showStatus({ ...r, lines: r.lines.length ? r.lines : [{ at: x.lastAt || Date.now() }] }, x.w);
        if (r.lines.length) x.lastAt = r.lines[r.lines.length - 1].at;
      } while (x.again);
    } catch { /* the next event reads again */ } finally { x.pulling = false; }
  };
  x.reattach = () => {
    const focus = el.contains(document.activeElement) ? document.activeElement : null;
    requestAnimationFrame(() => { if (!scr.isConnected) return; if (x.following) bottom(); else scr.scrollTop = x.top; if (focus && !el.contains(document.activeElement)) focus.focus(); });
  };
  x.close = () => { x.closed = true; };
  x.loaded = (async () => {
    try {
      const r = await api('GET', `/api/work/${item}/log`);
      add(r.lines);
      if (r.lines.length) x.lastAt = r.lines[r.lines.length - 1].at;
      showStatus(r, x.w);
      el.dataset.loaded = '1';
    } catch (e) { if (e.message !== 'sign in') status.textContent = e.message; }
  })();
  termNow = x;
  return x;
}

// ---------------------------------------------------------------- inbox
// Needs you is the first tab (owner 2026-12-21: the big block on top filled the screen): compact rows, one per thing that
// waits; it is the tab #inbox opens while anything waits, Overview otherwise
// owner 2026-12-22: three tabs, Jobs first (the jobs in progress and their chats are most of the work); the old tabs
// are filters of Jobs (Today, All tasks, Our development = Ours), Decisions folds into Needs you, Overview is the strip
// Needs you first (owner 2026-12-24): #inbox opens it while anything waits; with nothing waiting #inbox opens Jobs with
// its list expanded (inboxDefault)
// owner 2026-12-25: two tabs; History folded into Jobs (Done over 14 days, the timeline under the list, the estimate on an
// ended row) and into the Decided fold of Needs you; #inbox/history lands on Jobs, Done, 14 days
// Failures was a tab until 2026-12-28 (owner: its purpose was unclear there): what waits for a person is a row of Needs
// you, the list is Jobs → Why tasks fail (#tasks/failures)
// Findings before Jobs (owner 2026-12-29); the addresses stay
const INBOX_TABS = [['needs', 'Needs you'], ['findings', 'Findings'], ['tasks', 'Tasks']];

// ---------------------------------------------------------------- the Inbox's search (owner 2026-12-29)
// One field on top of every tab of the Inbox (Needs you, Jobs, Findings, Jobs → Why tasks fail): a task's number (OPS-4,
// acme/api#12, a bare 15, work-7) or words. It filters the tab as one types and marks the words; the query is the
// address's ?q= (replaced, not a history step per letter), so a reload, a link and Back keep it. A key that is not in
// this tab (another tab, ended, any state) offers "Open OPS-4". Core (GET /api/tasks?q=) also finds words in a task's
// steps, its questions and the person's own chat about it; GET /api/work?q= finds our own work beyond the list's 300.
// Plain lower-case substring tests: nothing typed becomes a pattern.
let inboxQ = '';
let inboxQFocus = false;
/** What core found for the query (null: not asked yet): the tasks by key with where they matched, the work items by id. */
let inboxHits = null;
/** The tasks and work items of the last draw, by key: where "Open OPS-4" goes. */
let inboxKnown = new Map();
const inboxQOf = () => new URLSearchParams(route().q.slice(1)).get('q') || '';
/** The address on screen with ?q= set to the query (or taken out), the rest of its query kept as it is. */
function inboxQHash(q) {
  const [path, qs = ''] = location.hash.split('?');
  const parts = qs.split('&').filter((x) => x && !/^q=/.test(x));
  if (q) parts.push(`q=${encodeURIComponent(q)}`);
  return `${path}${parts.length ? `?${parts.join('&')}` : ''}`;
}
/** A tab of the Inbox keeps the words of the search (Jobs: its expanded list, as #inbox/tasks opens it). */
const itabHref = (t, q) => (!q ? `#inbox/${t}` : t === 'tasks' && jobsOpenByDefault() ? jobsWideHash(jobsF, q) : `#inbox/${t}?q=${encodeURIComponent(q)}`);
/** The query read: its words (lower-case) and, for a key form, the key or its number. */
function qParse(raw) {
  const text = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 200).trim();
  if (!text) return null;
  const q = { text, words: text.toLowerCase().split(' ') };
  if (/^#?\d{1,9}$/.test(text)) q.num = Number(text.replace('#', ''));
  else if (/^[A-Za-z][A-Za-z0-9_.]*-\d{1,9}$/.test(text) || /^[\w.-]+\/[\w.-]+#\d{1,9}$/.test(text)) q.key = text.toLowerCase();
  return q;
}
/** A key the query names: the whole key, any case (OPS-4 is not OPS-41), or one that ends in the bare number. */
function qKeyIs(key, q) {
  if (!q || !key) return false;
  const k = String(key).toLowerCase();
  if (q.key) return k === q.key;
  if (q.num === undefined) return false;
  const m = /[-#](\d{1,9})$/.exec(k);
  return !!m && Number(m[1]) === q.num;
}
/** Whether the text holds every word (a key query is matched by its key only, never inside other text). */
const qWordsIn = (q, text) => !q.key && q.num === undefined && q.words.every((w) => text.includes(w));
/** A job (a task or our own work) matches: its key, a hit of core (steps, questions, chat), or the words in what it shows. */
function qJobHit(j, q) {
  if (!q) return true;
  if (qKeyIs(j.id, q) || (j.key && qKeyIs(j.key, q))) return true;
  if (inboxHits && inboxHits.q === q.text && (j.kind === 'work' ? inboxHits.work.has(j.w.id) : inboxHits.tasks.has(j.key))) return true;
  return qWordsIn(q, `${j.title} ${j.id} ${j.source} ${j.last}`.toLowerCase());
}
/** Marks the words (or the key) in the text of `root`, not inside fields or what is hidden. */
function qMark(root, q) {
  const needles = q.key ? [q.key] : q.num !== undefined ? [] : q.words.filter((w) => w.length > 1 || q.words.length === 1);
  if (!needles.length) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement && n.parentElement.closest('input,textarea,select,script,style,mark,[hidden],[data-isearch]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const nodes = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) nodes.push(n);
  for (const n of nodes) {
    const t = n.nodeValue, low = t.toLowerCase();
    const cuts = [];
    for (const w of needles) for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) cuts.push([i, i + w.length]);
    if (!cuts.length) continue;
    cuts.sort((a, b) => a[0] - b[0]);
    const f = document.createDocumentFragment();
    let at = 0;
    for (const [a, b] of cuts) { if (a < at) continue; f.append(t.slice(at, a), h('mark', { class: 'qhit' }, t.slice(a, b))); at = b; }
    f.append(t.slice(at));
    n.replaceWith(f);
  }
}
function qUnmark(root) {
  for (const m of [...root.querySelectorAll('mark.qhit')]) { const p = m.parentNode; m.replaceWith(m.textContent); if (p) p.normalize(); }
}
/** What a search goes through on a tab with no filter of its own: its rows and cards (the outermost of them). */
const QUNIT = '.nrow, .card, .fd-row, [data-finding], [data-search-unit]';
/** The keys a row or card is about: its job, its conversation's task or work item. */
function qUnitKeys(el) {
  const out = [];
  for (const x of [el, ...el.querySelectorAll('[data-job-link],[data-ctx],a.key')]) {
    if (x.dataset.jobLink) out.push(x.dataset.jobLink);
    if (x.dataset.ctx) { const m = /^(task|work):(.+)$/.exec(x.dataset.ctx); if (m) out.push(m[1] === 'work' ? `work-${m[2]}` : m[2]); }
    if (x.matches('a.key')) out.push(x.textContent.trim());
  }
  return out;
}
/** The tab's rows filtered in the page (Needs you, Why tasks fail): hidden, never taken out; a section with none left hides too. */
function qDomFilter(scope, q) {
  for (const x of scope.querySelectorAll('[data-qhid]')) { x.hidden = false; x.removeAttribute('data-qhid'); }
  const units = [...scope.querySelectorAll(QUNIT)].filter((u) => !u.parentElement.closest(QUNIT) && !u.closest('[data-isearch]'));
  if (!q) return { n: units.length, m: units.length };
  let n = 0;
  for (const u of units) {
    const keys = qUnitKeys(u);
    const hit = keys.some((k) => qKeyIs(k, q) || (inboxHits && inboxHits.q === q.text && (inboxHits.tasks.has(k) || (/^work-\d+$/.test(k) && inboxHits.work.has(Number(k.slice(5))))))) || qWordsIn(q, u.textContent.toLowerCase());
    if (hit) n++;
    else if (!u.hidden) { u.hidden = true; u.setAttribute('data-qhid', ''); }
  }
  // a section (and a folded one) with no row left goes while searching; one with a row that matches opens
  for (const b of scope.querySelectorAll('.blk')) {
    if (b.closest('[data-isearch]')) continue;
    const has = [...b.querySelectorAll(QUNIT)].some((u) => !u.closest('[data-qhid]'));
    if (!has) { if (!b.hidden) { b.hidden = true; b.setAttribute('data-qhid', ''); } }
    else if (b.dataset.fold && b.dataset.open === '0' && b.unfold) b.unfold();
  }
  return { n, m: units.length };
}
/**
 * Runs the search over the tab: its own filter (Jobs, Findings) or the rows in the page; then the marks and the line.
 * The Inbox runs it on its page before the page goes in (so Back's scroll lands on the filtered page), then as one types.
 */
function inboxSearchRun(scope = document.querySelector('main .items')) {
  const bar = scope && scope.querySelector('[data-isearch]');
  if (!bar) return;
  const q = qParse(inboxQ);
  qUnmark(scope);
  const host = scope.querySelector('[data-search-host]');
  const c = host && host.dopSearch ? host.dopSearch(q) : qDomFilter(scope, q);
  if (q) for (const r of scope.querySelectorAll('.nline, .fd-row > summary, [data-finding] .hd, [data-finding] .ti, .card > .hd, .card > .ti, .card > p')) if (!r.closest('[hidden],[data-isearch]')) qMark(r, q);
  bar.status(q, c, scope);
}
/** Asks core for what the list does not hold (the steps, questions and chat of tasks; work beyond the list) once per query. */
let inboxHitsT = 0;
let inboxHitsAsked = null;
function inboxSearchFetch() {
  const q = qParse(inboxQ);
  if (!q) { inboxHits = null; return; }
  if ((inboxHits && inboxHits.q === q.text) || inboxHitsAsked === q.text) return;
  const want = q.text;
  inboxHitsAsked = want;
  const soft = () => null;
  Promise.all([api('GET', `/api/tasks?q=${encodeURIComponent(want)}`).catch(soft), api('GET', `/api/work?status=all&q=${encodeURIComponent(want)}`).catch(soft)]).then(([ts, ws]) => {
    if (inboxHitsAsked === want) inboxHitsAsked = null;
    if (want !== (qParse(inboxQ) || {}).text) return;
    inboxHits = { q: want, tasks: new Map((Array.isArray(ts) ? ts : []).map((t) => [t.key, t])), work: new Map(((ws && ws.items) || []).map((w) => [w.id, w])) };
    inboxSearchRun();
  });
}
/**
 * The field: label, placeholder, the count ("3 of 12 · Clear", said politely to a screen reader), and "Open OPS-4" for a
 * key this tab does not show. `tab` is the tab it searches (jobs and findings keep the attributes of their old fields).
 */
function inboxSearchBar(tab) {
  const id = 'isearch-q';
  const inp = h('input', { type: 'search', id, placeholder: 'Search by number or word', autocomplete: 'off', spellcheck: 'false', 'aria-describedby': 'isearch-n', 'data-isearch-q': '',
    'aria-keyshortcuts': '/', ...(tab === 'tasks' ? { 'data-jobs-search': '' } : tab === 'findings' ? { 'data-fd-filter': '' } : {}) });
  inp.value = inboxQ;
  const line = h('span', { class: 'ibq-n', id: 'isearch-n', role: 'status', 'aria-live': 'polite', 'data-isearch-n': '' });
  const go = h('span', { class: 'ibq-go', 'data-isearch-go': '' });
  let t = 0;
  const set = (v, now) => {
    inboxQ = v; jobsQ = v; fdQ = v;
    // the expanded Jobs keep their own form of the address (#inbox/tasks?wide&f=…&q=…)
    const wq = jobsWideQ();
    const want = wq ? jobsWideHash(wq.f, v) : inboxQHash(v);
    if (want !== location.hash) history.replaceState(history.state, '', want);
    for (const a of document.querySelectorAll('main [data-itab]')) a.setAttribute('href', itabHref(a.dataset.itab, v));
    clearTimeout(t);
    const run = () => { inboxSearchRun(); clearTimeout(inboxHitsT); inboxHitsT = setTimeout(inboxSearchFetch, 250); };
    if (now) run(); else t = setTimeout(run, 120);
  };
  const clear = () => { inp.value = ''; set('', true); inp.focus(); };
  inp.addEventListener('input', () => set(inp.value));
  // Esc clears the words (and stops there: the expanded Jobs fold on a second Esc); empty, it lets Esc go on
  inp.addEventListener('keydown', (e) => { if (e.key === 'Escape' && inp.value) { e.preventDefault(); clear(); } });
  inp.addEventListener('focus', () => { inboxQFocus = true; });
  // a live redraw takes this node away while it has the focus (the browser then blurs it): the new field gets the focus
  // back (inboxSearchAfter); only a blur of the field still on the page is the person leaving it
  inp.addEventListener('blur', () => { setTimeout(() => { if (inp.isConnected) inboxQFocus = false; }, 0); });
  const el = h('div', { class: 'ibsearch', role: 'search', 'data-isearch': tab },
    h('label', { for: id, class: 'sr' }, 'Search by number or word'), h('span', { class: 'ibq-f' }, ico('M7 12.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM11 11l3.5 3.5', 15), inp), line, go);
  el.status = (q, c, scope) => {
    if (!q) { line.replaceChildren(); go.replaceChildren(); el.removeAttribute('data-searching'); return; }
    el.setAttribute('data-searching', '');
    line.replaceChildren(h('span', { 'data-isearch-count': `${c.n}/${c.m}` }, `${c.n} of ${c.m}`), ' · ', h('button', { type: 'button', class: 'linkish', 'data-isearch-clear': '', onclick: clear }, 'Clear'));
    // a key this tab does not show: the way to it, whatever its state (ended, in another tab)
    const keyQ = q.key || q.num !== undefined;
    const shown = new Set([...scope.querySelectorAll(QUNIT)].filter((u) => !u.closest('[hidden]')).flatMap(qUnitKeys).map((k) => k.toLowerCase()));
    const known = new Map(inboxKnown);
    if (inboxHits && inboxHits.q === q.text) { for (const [k, x] of inboxHits.tasks) if (!known.has(k)) known.set(k, { href: `#task/${encodeURIComponent(k)}`, state: x.state }); for (const [n, w] of inboxHits.work) if (!known.has(`work-${n}`)) known.set(`work-${n}`, { href: jobHref(`work-${n}`), state: w.status }); }
    const away = keyQ ? [...known].filter(([k]) => qKeyIs(k, q) && !shown.has(k.toLowerCase())).slice(0, 3) : [];
    go.replaceChildren(...away.flatMap(([k, x], i) => [i ? ' ' : '', h('a', { class: 'btn small', href: x.href, 'data-isearch-open': k }, `Open ${k}`, x.state ? h('span', { class: 'muted' }, ` · ${x.state}`) : null)]));
  };
  return el;
}
/** After the Inbox is drawn (mountInbox ran the search on it): core asked once for the query, the field focused again if it was. */
function inboxSearchAfter() {
  inboxSearchFetch();
  if (inboxQFocus) { const i = document.querySelector('main [data-isearch-q]'); if (i && document.activeElement !== i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
}

const INBOX_OLD = { overview: ['tasks'], work: ['tasks', 'ours'], today: ['tasks', 'today'], decisions: ['needs'] };
/** The one work page: what needs you, the day, every task (tabs over the middle column); the overview rail on the left, the chat on the right. */
// ---------------------------------------------------------------- the outbox (SPEC §7.2): Inbox → To send, and on a task's page
const OUTBOX_KIND = { question: 'Questions to the requester', approval: 'Waiting for approval', 'status-note': 'Status note', 'root-cause': 'What went wrong', summary: 'Summary', 'new-ticket': 'New ticket', reply: 'Reply' };
/** A Slack ask's reply as it was before the last Regenerate, after Undo: what Send sends (this page only). */
const askUndo = new Map();
const DEC_STATUS = [['decided', 'Decided'], ['answered', 'Answered'], ['cancelled', 'Withdrawn'], ['open', 'Open'], ['all', 'All']];
/** Inbox → Decisions: every decision with its answer, filtered by status, words and tag. */
async function decisionsContent() {
  const asked = JSON.stringify(decFilter);
  const qs = new URLSearchParams({ status: decFilter.status === 'decided' ? 'all' : decFilter.status, ...(decFilter.q ? { q: decFilter.q } : {}), ...(decFilter.tag ? { tag: decFilter.tag } : {}) });
  const r = await api('GET', `/api/decisions?${qs}`);
  // the filter changed while this was read (Enter in the search during a live redraw): read it again for the new one
  if (JSON.stringify(decFilter) !== asked) return decisionsContent();
  if (decFilter.status === 'decided') r.decisions = r.decisions.filter((d) => d.status !== 'open');
  const search = h('input', { type: 'search', placeholder: 'Search the questions and answers', 'aria-label': 'search decisions', 'data-dec-search': '' });
  // the applied words are the field's default: a live redraw waits only while the person types something new
  search.defaultValue = decFilter.q;
  // words typed and not sent yet survive a live redraw that makes the field anew (Enter then sends what was typed)
  search.value = decDraft !== null ? decDraft : decFilter.q;
  search.addEventListener('input', () => { decDraft = search.value; });
  // Enter fires both keydown and "search": one redraw, else the second one replaces the field under the next words
  const go = () => { const q = search.value.trim(); decDraft = null; if (q !== decFilter.q) { decFilter.q = q; refresh(); } };
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  search.addEventListener('search', go);
  const chips = DEC_STATUS.map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(decFilter.status === k), 'data-dec-status': k, onclick: () => { decFilter.status = k; refresh(); } }, label));
  const tags = r.tags.length ? r.tags.map((t) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(decFilter.tag === t), 'data-dec-tag': t, onclick: () => { decFilter.tag = decFilter.tag === t ? '' : t; refresh(); } }, `#${t}`)) : [];
  return [h('div', { class: 'dfilt', role: 'group', 'aria-label': 'Filter decisions' }, chips, search, tags),
    ...(r.decisions.length ? r.decisions.map(decisionCard) : [h('p', { class: 'muted', 'data-dec-none': '' }, decFilter.q || decFilter.tag || (decFilter.status !== 'all' && decFilter.status !== 'decided') ? 'No decision matches.' : 'No decision was asked yet.')])];
}
/** An open work item (running, waiting-ci, waiting-owner, blocked) a person may close: anything not done or failed. */
const workOpen = (w) => !!w && w.status !== 'done' && w.status !== 'failed';
/**
 * Mark done and Not needed for an open work item (its page's header, its row in Inbox → Tasks). Not needed opens a
 * one-line reason (optional, kept in its history); Enter sends, Esc goes back.
 */
function workCloser(w, o = {}) {
  if (!workOpen(w)) return null;
  const bar = h('span', { class: `wclose${o.cls ? ` ${o.cls}` : ''}`, 'data-work-closer': w.id, ...(o.where ? { 'data-work-closer-at': o.where } : {}) });
  const done = h('button', { type: 'button', class: 'btn small', 'data-work-mark-done': w.id, title: 'End this work item as done (kept in its history; Undo in the toast)' }, 'Mark done');
  const nope = h('button', { type: 'button', class: 'btn small', 'data-work-mark-nn': w.id, title: 'End this work item as not needed, with an optional reason' }, 'Not needed');
  const idle = () => { bar.classList.remove('asking'); bar.replaceChildren(done, nope); };
  done.addEventListener('click', (e) => { e.stopPropagation(); workCloseNow(done, w, 'done'); });
  nope.addEventListener('click', (e) => {
    e.stopPropagation();
    const why = h('input', { type: 'text', maxlength: '200', placeholder: 'why (optional)', 'aria-label': `why work ${w.id} is not needed`, 'data-work-mark-why': w.id });
    const send = h('button', { type: 'button', class: 'btn small', 'data-work-mark-nn-confirm': w.id }, 'Not needed');
    const back = h('button', { type: 'button', class: 'btn small ghost', 'data-work-mark-nn-cancel': w.id }, 'Cancel');
    why.addEventListener('click', (ev) => ev.stopPropagation());
    why.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') send.click(); else if (ev.key === 'Escape') back.click(); });
    send.addEventListener('click', (ev) => { ev.stopPropagation(); workCloseNow(send, w, 'not-needed', why.value.trim()); });
    back.addEventListener('click', (ev) => { ev.stopPropagation(); idle(); nope.focus(); });
    bar.classList.add('asking');
    bar.replaceChildren(why, send, back);
    why.focus();
  });
  idle();
  return bar;
}
const JS_ORDER = ['you', 'running', 'done'];
const JS_GROUP = { you: 'Waits for you', running: 'Running', done: 'Done' };
const setJobsP = (k) => { jobsP = jobsPOf(k); localStorage.setItem('dop-jobs-p', jobsP); };
/** Where the Done group begins: today's midnight, or 7 or 14 days back (the viewer's own zone). */
const jobsPFrom = (p = jobsP) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (p === '7d' ? 6 : p === '14d' ? 13 : 0)); return d.getTime(); };
const JOBS_P_NONE = { today: 'Nothing ended today.', '7d': 'Nothing ended in the last 7 days.', '14d': 'Nothing ended in the last 14 days.' };
let jobsQ = '';
let jobsListTop = 0;
let jobChatCtx = null;
let jobView = 'session';
/** The estimate each stage chip of a job shows (planning happens while a task is Triaged; Planned is the moment after). */
const ETA_STAGE_OF = { New: 'triage', Triaged: 'plan', AwaitingApproval: 'approval', Executing: 'executing', Verifying: 'verifying' };
/** The estimate of each task by its key, from the last /api/tasks the page read (Needs you says it on its rows). */
const taskEtas = new Map();
const etaTip = (e) => `p50 ${durBare(e.p50)}, p80 ${durBare(e.p80)} of machine time · ${e.basisText} · ${e.confidence} confidence${e.people ? ` · waiting for people adds about ${durBare(e.people.p50)}` : ''}${e.bias && e.bias !== 1 ? ` · corrected ×${e.bias} by recent accuracy` : ''}`;
/** The chip of a job row: "~12 min left", "≈ 25 min", "running long", "took 31 min". */
function etaChip(e) {
  if (!e) return null;
  const rec = e.recorded;
  const text = e.actual ? `took ${durBare(e.actual.machine)}` : e.runningLong ? 'running long' : e.waiting !== null && e.waiting !== undefined && e.remaining ? `then ${etaDur(e.remaining.p50)}`
    : e.remaining && e.machineSpent > 0 ? `${etaDur(e.remaining.p50)} left` : `≈ ${durBare(e.p50)}`;
  const tip = e.actual ? `${rec ? `estimated ${durBare(rec.p50)} (p80 ${durBare(rec.p80)}) from ${rec.n || 'no'} runs` : 'no estimate was recorded'}${e.actual.people ? ` · waited for people ${durBare(e.actual.people)}` : ''}` : etaTip(e);
  return h('span', { class: `eta${e.runningLong && !e.actual ? ' long' : ''}`, 'data-eta': e.actual ? 'took' : e.runningLong ? 'long' : 'est', title: tip, 'aria-label': `${text}: ${tip}` }, text);
}
/** Under the stage chips of a job: elapsed against the estimate, what is left and when it ends, amber past p80. */
function etaProgress(e) {
  if (!e) return h('p', { class: 'etap muted', 'data-eta-progress': 'none' }, 'No estimate yet: it comes once 3 tasks have finished, or from the playbook\'s estimateMinutes.');
  if (e.actual) {
    const r = e.recorded;
    return h('p', { class: 'etap', 'data-eta-progress': 'ended' }, `Took ${durBare(e.actual.machine)} of machine time`, r ? ` · estimated ${durBare(r.p50)} (p80 ${durBare(r.p80)})${e.accuracy ? ` · ×${e.accuracy} of the estimate` : ''}` : ' · no estimate was recorded',
      e.actual.people ? ` · waited for people ${durBare(e.actual.people)}` : '');
  }
  const left = e.remaining ? e.remaining.p50 : 0;
  const scale = Math.max(e.p80, e.machineSpent + left, 1);
  const bar = h('div', { class: 'etabar', role: 'img', 'aria-label': `${durBare(e.machineSpent)} of about ${durBare(e.p50)}` },
    h('b', { style: `width:${Math.min(100, (e.machineSpent / scale) * 100).toFixed(1)}%` }), h('i', { style: `left:${((e.p50 / scale) * 100).toFixed(1)}%`, title: `p50 ${durBare(e.p50)}` }), h('i', { style: `left:calc(${((e.p80 / scale) * 100).toFixed(1)}% - 2px)`, title: `p80 ${durBare(e.p80)}` }));
  const waiting = e.waiting !== null && e.waiting !== undefined;
  const what = waiting ? [h('b', {}, `Waiting for a person ${durBare(e.waiting)}`), ` · the rest takes ${etaDur(left)} after the answer`]
    : e.runningLong ? [h('b', { 'data-eta-long': '' }, 'Running long'), `: ${durBare(e.machineSpent)}, past its p80 of ${durBare(e.p80)}`]
      : [`${durBare(e.machineSpent)} of ≈ ${durBare(e.p50)}`, left > 0 ? ` · ${etaDur(left)} left, done around ${clockAt(Date.now() + left)}` : ' · any minute now'];
  return h('div', { class: `etap${e.runningLong || e.stageLong ? ' long' : ''}`, 'data-eta-progress': waiting ? 'waiting' : e.runningLong ? 'long' : 'running', title: etaTip(e) },
    h('span', {}, what, e.stageLong && !e.runningLong ? h('span', { 'data-eta-stage-long': '' }, ' · this stage runs long') : null), bar,
    h('span', { class: 'muted small' }, `${e.basisText} · ${e.confidence} confidence${e.people && !waiting ? ` · people usually add ${durBare(e.people.p50)}` : ''}`));
}
/** The small status line of a task's row in the Inbox: the same answer in one line. */
function whyLine(w) {
  if (!w) return null;
  const when = w.waitingOn === 'nothing' ? (w.working ? ` · last activity ${ago(w.working.lastAt)}` : '') : ` · since ${whyTime(w.since)}`;
  const next = w.nextAction && w.waitingOn !== 'nothing' ? ` · ${w.nextAction.label}` : '';
  return h('span', { class: 'jwhy', 'data-why-line': w.code, 'data-why-on': w.waitingOn, ...(w.stalled ? { 'data-why-stalled': '' } : {}), title: `${whyWord(w)}: ${w.reason}${when}${next}` },
    h('b', {}, `${whyWord(w)}: `), w.reason, when, next);
}
/** A task as a job: its state in words and colour, where it comes from, what it is at. */
function jobOfTask(t) {
  const ended = t.state === 'Done' || t.state === 'Failed';
  const js = ended ? 'ended' : ['Blocked', 'Clarifying', 'AwaitingApproval', 'New', 'NeedsPlaybook', 'Waiting'].includes(t.state) ? 'waiting' : 'running';
  // NeedsPlaybook and Waiting (SPEC §7.3, §7.4) wait for a person; neither is a failure
  const chip = t.state === 'Clarifying' ? ['you', 'dop asked'] : t.state === 'Waiting' ? ['you', 'Paused'] : t.state === 'NeedsPlaybook' ? ['you', 'Needs a playbook'] : t.state === 'AwaitingApproval' ? ['you', 'Approval'] : t.state === 'Blocked' ? ['bad', 'Blocked'] : t.state === 'Failed' ? ['bad', 'Failed']
    : t.state === 'Done' ? ['ok', 'Done'] : t.state === 'New' ? ['wt', 'Queued'] : ['run', cap(STAGE_WORDS[t.state] || t.state)];
  if (t.closed) chip.splice(0, 2, '', 'Closed');
  const repo = /^(.+)#\d+$/.exec(t.key);
  const asked = (t.state === 'Clarifying' || t.state === 'Waiting') && t.asked && t.asked.length ? t.asked : null;
  const at = STAGE_AT[t.state];
  return { id: t.key, kind: 'task', key: t.key, title: t.title || t.key, js, chip, closed: t.closed || null, source: repo ? repo[1] : [t.playbook, t.env].filter(Boolean).join(' · ') || 'task', created: t.created, updated: t.updated, ctx: `task:${t.key}`,
    last: asked ? `dop asked: ${asked[0]}${asked.length > 1 ? ` (+${asked.length - 1} more)` : ''} — answer in its chat` : `${STAGE_WORDS[t.state] || t.state}${at !== undefined && !ended && js !== 'waiting' ? ` · stage ${at + 1} of ${JOB_STAGES.length}` : ''}${t.spent ? ` · ${usd(t.spent)}` : ''}`, t };
}
/** A piece of our own development (the work board) as a job. */
function jobOfWork(w) {
  const js = w.status === 'running' ? 'running' : w.status === 'done' || w.status === 'failed' ? 'ended' : 'waiting';
  const chip = workStale(w) ? ['wt', 'Nothing left to decide'] : [{ running: 'run', 'waiting-ci': 'wt', 'waiting-owner': 'you', blocked: 'bad', done: 'ok', failed: 'bad' }[w.status] || 'wt', WORK_STATUS_TEXT[w.status] || w.status];
  return { id: `work-${w.id}`, kind: 'work', title: w.title, js, chip, source: [w.repo, w.product].filter(Boolean).join(' · ') || 'our development', created: w.created, updated: w.updated, ctx: `work:${w.id}`,
    last: w.waitsFor && w.waitsFor.status === 'open' ? `waits for your decision D-${w.waitsFor.id}: ${w.waitsFor.title}` : w.progress || '', ours: true, w,
    log: jobLogLast.get(w.id) || w.lastLog || null };
}
/** Its group in Jobs: it waits for you (Needs you lists it, or it asks you), it runs (or waits on CI or a queue), it ended. */
const jobGroup = (j) => (j.js === 'ended' ? 'done' : j.on === 'you' ? 'you' : 'running');
/** An ended job counts while it ended inside the Done period (Today · 7 days · 14 days); the others always. */
const jobInPeriod = (j, p = jobsP) => j.js !== 'ended' || j.updated >= jobsPFrom(p);
// a closed task (obsolete, done another way, a duplicate, won't do) is under Closed only, whatever its age
const jobPass = (j, f, p = jobsP) => (f === 'closed' ? !!j.closed : !j.closed && jobInPeriod(j, p) && (f === 'all' ? true : f === 'ours' ? j.kind === 'work' : jobGroup(j) === f));
const jobSort = (a, b) => JS_ORDER.indexOf(jobGroup(a)) - JS_ORDER.indexOf(jobGroup(b)) || b.updated - a.updated;
// ---- the expanded list (owner 2026-12-22): #inbox/tasks?wide[&f=you|running|done|ours][&p=7d|14d][&q=words] — an
// address, so it survives a reload, works as a bookmark and Back/Forward step through it; never on a phone
const jobsPhone = () => matchMedia('(max-width:760px)').matches;
const jobsWideHash = (f, q, p = jobsP) => `#inbox/tasks?wide${f && f !== 'all' ? `&f=${f}` : ''}${p && p !== 'today' ? `&p=${p}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`;
/** Who a job waits on: you (Needs you lists it, or it asks you), its agent (it runs, or waits on CI or a queue), nobody (ended). */
function jobsWaitOn(all, ib) {
  const mine = new Set([...(ib.approvals || []), ...(ib.questions || []), ...(ib.blocked || []), ...(ib.needsPlaybook || []), ...(ib.waitingQuestions || [])].map((x) => x.task).filter(Boolean));
  for (const w of workNeeds(ib)) mine.add(`work-${w.id}`);
  for (const j of all) j.on = j.js === 'ended' ? 'none' : mine.has(j.kind === 'task' ? j.key : j.id) || j.chip[0] === 'you' ? 'you' : 'agent';
}
/** What a job is at now, in one line: the stage of a task (n of 6), the progress line of our work. */
function jobStep(j) {
  if (j.kind === 'work') return j.last || '—';
  const t = j.t, at = STAGE_AT[t.state];
  if (t.state === 'Clarifying') return j.last.replace(/ — answer in its chat$/, '');
  return `${STAGE_WORDS[t.state] || t.state}${at !== undefined && j.js !== 'ended' ? ` · stage ${at + 1} of ${JOB_STAGES.length}` : ''}`;
}
/** " · took 31 min, est. 25 (×1.24)" on the row of an ended job (was History's): amber past the estimate's p80. */
function doneEta(e) {
  if (!e || !e.actual) return null;
  const r = e.recorded;
  return h('span', { class: `jacc${e.accuracy && r && e.actual.machine > r.p80 ? ' badc' : ''}`, 'data-done-eta': e.accuracy ? String(e.accuracy) : 'none', title: r ? `estimated ${durBare(r.p50)} (p80 ${durBare(r.p80)}), ${r.basis}` : 'no estimate was recorded' },
    ` · took ${durBare(e.actual.machine)}${r ? `, est. ${durBare(r.p50)}${e.accuracy ? ` (×${e.accuracy})` : ''}` : ''}`);
}
/**
 * The card a job's row unfolds: what waits for you there, the very cards of Needs you (one source: an Approve in either
 * place is one request, both redraw from the Inbox), else what it is at, its estimate, its links.
 */
function jobRowCard(j, x) {
  if (j.kind === 'work') return h('div', { class: 'wboard', style: 'padding:4px 10px' }, h('div', { class: 'wlist', style: 'padding:0' }, workItem(j.w)));
  const t = j.t;
  const needs = jobGroup(j) === 'you' ? jobNeeds(j.key, x.ib || {}, x.pick || (() => ({}))) : [];
  return h('div', { class: 'jrc', 'data-job-card': j.id }, whyBanner(t.why, j.key), needs,
    t.state === 'Clarifying' && t.asked && t.asked.length ? h('div', { class: 'jwait', 'data-job-asked': '' }, h('b', {}, 'dop asked: '), t.asked.join(' · '), ' — answer it in the task\'s chat') : null,
    etaProgress(t.eta),
    h('p', { class: 'muted small', style: 'margin:0' }, h('span', { class: 'key' }, j.key), ` · ${j.source} · started ${whenText(j.created)} · updated ${ago(j.updated)} · `,
      h('a', { href: jobHref(j.id), 'data-job-open': j.id }, 'Open the session'), ' · ', h('a', { href: `#task/${encodeURIComponent(j.key)}` }, 'Task page')));
}
/** One job in the rows of Needs you: its state chip, the title (opens the session), where from and what it is at, the age; ⌄ unfolds its card. */
function jobRowN(j, x, full, on) {
  const g = jobGroup(j);
  const ended = g === 'done';
  const t = j.t;
  const meta = [j.source, ' · ', h('span', { 'data-job-last': '' }, jobStep(j)), t && t.spent ? ` · ${usd(t.spent)}` : null,
    ended ? (t ? doneEta(t.eta) : j.w.duration ? ` · took ${spanText(j.w.duration)}` : null) : t && t.eta ? [' ', etaChip(t.eta)] : null];
  return nrow({ key: `job:${j.id}`, chip: j.chip[1], chipAttrs: { 'data-job-chip': j.chip[1] }, tone: j.chip[0] === 'you' ? '' : j.chip[0], title: j.title, job: j.id, at: ended ? j.updated : j.created,
    ageTitle: ended ? `ended ${whenText(j.updated)}` : `started ${whenText(j.created)}`, meta, lazy: full ? () => jobRowCard(j, x) : null, go: jobHref(j.id), on,
    lead: [jobsSel.on && t && closable(t) ? taskSelBox(t, jobsSel.keys) : null, chatUnread.has(j.ctx) ? h('i', { class: 'udot', 'data-job-unread': '', title: 'a new answer in its chat', 'aria-label': 'new answer in its chat' }) : null],
    // what waits for you: one button that unfolds its card (the cards of Needs you); dop's questions are answered in its chat
    // an open work item: Mark done and Not needed on hover and focus in the list on its own (always on a touch screen)
    actions: [j.kind === 'work' && !ended ? workCloser(j.w, { cls: full ? 'jhov' : 'jhov jside', where: 'row' }) : null,
      ...(full && g === 'you' ? [t && t.state === 'Clarifying' && !((x.ib || {}).questions || []).some((q) => q.task === t.key) ? h('a', { class: 'btn pri small', href: jobHref(j.id), 'data-job-answer': j.id }, 'Answer')
        : h('button', { type: 'button', class: 'btn pri small', 'data-row-open': '', 'data-job-act': j.id }, t && ((x.ib || {}).approvals || []).some((a) => a.task === t.key) ? 'Approve…' : 'Open')] : [])].filter(Boolean),
    below: j.kind === 'work' ? h('span', { class: 'jr4', 'data-job-log': j.w.id, ...(j.log ? { title: `${hms(j.log.at)} ${j.log.text.split('\n')[0]}` } : { hidden: true }) }, j.log ? logLineText(j.log) : '') : t && t.closed ? closedLineEl(t) : t && t.why ? whyLine(t.why) : null,
    attrs: { 'data-job-row': j.id, 'data-jstate': j.js, 'data-jg': g, 'data-jkind': j.kind, 'data-jw-wait': j.on, ...(on ? { 'aria-current': 'true' } : {}) } });
}
/** Dismiss the fixes of several failures at once (as Dismiss on each card): asks once with their number. */
async function dismissMany(keys, btn) {
  if (!confirm(`Dismiss the fixes of ${many(keys.length, 'failure')}? They count as resolved in Why tasks fail; the tasks stay as they are.`)) return false;
  btn.disabled = true;
  try {
    const r = await api('POST', '/api/failures/dismiss', { tasks: keys });
    const ok = r.results.filter((x) => x.ok).length, bad = r.results.filter((x) => !x.ok);
    toast(`Dismissed ${ok}${bad.length ? `; ${bad.length} refused: ${bad[0].task}: ${bad[0].error}` : ''}`);
    refresh();
    return true;
  } catch (e) { failed(e); return false; } finally { btn.disabled = false; }
}
/** What is ticked on Jobs (Select): kept through the live redraws until acted on, cleared or Select is pressed again. */
const jobsSel = { on: false, keys: new Map() };
/** The bar on screen that counts the ticked boxes (one at a time: Jobs or Why tasks fail). */
let tselDraw = null;
/** A row's box of Select (Jobs) or of Why tasks fail: `keys` holds the ticked tasks by key. */
function taskSelBox(t, keys, onChange) {
  const box = h('input', { type: 'checkbox', class: 'fsel', 'aria-label': `Select ${t.key}: ${t.title || ''}`, 'data-tsel': t.key, checked: keys.has(t.key) ? '' : null });
  box.addEventListener('click', (e) => e.stopPropagation());
  box.addEventListener('change', () => { if (box.checked) keys.set(t.key, t); else keys.delete(t.key); for (const c of document.querySelectorAll('[data-tsel]')) if (c !== box && c.dataset.tsel === t.key) c.checked = box.checked; if (tselDraw) tselDraw(); if (onChange) onChange(); });
  return box;
}
/**
 * The bar of Select: "N selected", Select all (the failed and blocked tasks shown), All of a theme (the themes of those
 * tasks), Close…, Dismiss fixes, Clear. `every()`: the tasks it may tick, in the order on screen.
 */
function taskBulkBar(every, redraw, o = {}) {
  const keys = o.keys || jobsSel.keys;
  const n = h('b', { 'data-tbulk-n': '' });
  const panel = h('div', {});
  const allBox = h('input', { type: 'checkbox', 'data-tsel-all': '', 'aria-label': 'Select all shown' });
  const allText = h('span', {});
  const theme = h('select', { 'aria-label': 'Select all of a theme', 'data-tsel-theme': '' });
  const tick = (ts, on) => { for (const t of ts) { if (on) keys.set(t.key, t); else keys.delete(t.key); } panel.replaceChildren(); redraw(); };
  allBox.addEventListener('change', () => tick(every(), allBox.checked));
  theme.addEventListener('change', () => { const v = theme.value; theme.value = ''; if (v) tick(every().filter((t) => (t.themes || []).includes(v)), true); });
  const ids = () => { const at = new Map(every().map((t, i) => [t.key, i])); return [...keys.values()].sort((a, b) => (at.has(a.key) ? at.get(a.key) : 1e9) - (at.has(b.key) ? at.get(b.key) : 1e9)); };
  const close = h('button', { type: 'button', class: 'btn', 'data-tbulk-close': '', onclick: () => panel.replaceChildren(closeForm(ids(), (ok) => { for (const k of ok) keys.delete(k); panel.replaceChildren(); if (ok.length) redraw(); })) }, 'Close…');
  const dis = h('button', { type: 'button', class: 'btn', 'data-tbulk-dismiss': '', title: 'Dismiss the fix of each failure, as Dismiss on its card', onclick: async () => { if (await dismissMany(ids().map((t) => t.key), dis)) { keys.clear(); redraw(); } } }, 'Dismiss fixes');
  const clear = h('button', { type: 'button', class: 'btn ghost', 'data-tbulk-clear': '', onclick: () => { keys.clear(); panel.replaceChildren(); redraw(); } }, 'Clear');
  const bar = h('div', { class: 'fbulk', 'data-tbulk': '' }, n, close, o.dismiss === false ? null : dis, clear);
  const head = h('div', { class: 'row tbulkh' }, h('label', { class: 'fball', 'data-tsel-all-label': '' }, allBox, allText), theme);
  const draw = () => {
    for (const k of [...keys.keys()]) if (!every().some((t) => t.key === k)) keys.delete(k);
    const all = every();
    const on = all.filter((t) => keys.has(t.key)).length;
    allText.textContent = o.allLabel ? o.allLabel(all.length) : `Select all (${all.length})`;
    allBox.checked = !!all.length && on === all.length; allBox.indeterminate = on > 0 && on < all.length;
    const th = new Map();
    for (const t of all) for (const x of t.themes || []) th.set(x, (th.get(x) || 0) + 1);
    theme.replaceChildren(h('option', { value: '' }, 'All of a theme…'), ...[...th].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([x, c]) => h('option', { value: x }, `${x} (${c})`)));
    theme.hidden = !th.size;
    n.textContent = `${keys.size} selected`;
    bar.hidden = !keys.size;
  };
  const el = h('div', { class: 'fbulkw tbulk', 'data-tbulk-wrap': '' }, head, bar, panel);
  draw();
  tselDraw = draw;
  return { el, draw };
}
/** The address of the same page in List or Timeline: the other parts of the address (?wide, its filter) stay. */
function jobsViewHash(timeline, period) {
  const r = route();
  const p = new URLSearchParams(r.view === 'inbox' && r.arg === 'tasks' ? r.q.slice(1) : '');
  p.delete('view'); p.delete('period');
  if (timeline) { p.set('view', 'timeline'); p.set('period', dayRangeOf(period)); }
  const q = p.toString().replace(/=(?=&|$)/g, '');
  return `#inbox/tasks${q ? `?${q}` : ''}`;
}
/**
 * The switch beside the filter chips: List, Timeline and Why tasks fail (owner 2026-12-28, #tasks/failures); the
 * pressed one is the view on screen. `on`: true (Timeline), false (List) or 'failures'.
 */
function jobsViewSwitch(on) {
  const cur = on === 'failures' ? 'failures' : on ? 'timeline' : 'list';
  return h('div', { class: 'jvsw', role: 'group', 'aria-label': 'View' }, [['list', 'List'], ['timeline', 'Timeline'], ['failures', 'Why tasks fail']].map(([k, label]) => h('button', {
    type: 'button', 'aria-pressed': String(k === cur), 'data-jobs-view': k,
    onclick: () => {
      if (k === cur) return;
      if (k === 'failures') { location.hash = '#tasks/failures'; return; }
      // from Why tasks fail the address holds no Jobs parts: List is #inbox/tasks, Timeline its period
      location.hash = jobsViewHash(k === 'timeline', jobsViewQ() ? jobsViewQ().period : localStorage.getItem('dop-range'));
    } }, label)));
}
const medianOf = (xs) => { const a = [...xs].sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
/**
 * The period's totals, of the jobs that ended inside it (from the lists the page has read): done, failed, their machine
 * time and cost (tasks), how their estimates did (median actual / estimate, share within p80). A number the data does not
 * give is left out, never guessed.
 */
function jobsTotals(all, from, to) {
  const ended = all.filter((j) => j.js === 'ended' && !j.closed && j.updated >= from && j.updated <= to);
  const failed = ended.filter((j) => (j.kind === 'task' ? j.t.state === 'Failed' : j.w.status === 'failed'));
  const tasks = ended.filter((j) => j.kind === 'task').map((j) => j.t);
  const machine = tasks.map((t) => t.eta && t.eta.actual && t.eta.actual.machine).filter((x) => typeof x === 'number');
  const cost = tasks.map((t) => t.spent).filter((x) => typeof x === 'number');
  const est = tasks.filter((t) => t.state === 'Done' && t.eta && t.eta.actual && t.eta.recorded && t.eta.recorded.p50 > 0);
  const ratio = est.length ? Math.round(medianOf(est.map((t) => t.eta.actual.machine / t.eta.recorded.p50)) * 100) / 100 : null;
  const within = est.length ? Math.round((est.filter((t) => t.eta.actual.machine <= t.eta.recorded.p80).length / est.length) * 100) : null;
  const tile = (k, label, value, note) => h('div', { class: 'jtt', 'data-tl-total': k }, h('span', { class: 'jttl' }, label), h('b', { class: 'jttv' }, value), note ? h('span', { class: 'jttn' }, note) : null);
  return h('div', { class: 'jtot', role: 'group', 'aria-label': 'Totals of the period', 'data-tl-totals': String(ended.length) },
    h('p', { class: 'muted small jtoth' }, ended.length ? `Of the ${many(ended.length, 'task')} that ended in this window` : 'No task ended in this window.'),
    h('div', { class: 'jtts' },
      tile('done', 'Done', String(ended.length - failed.length)),
      tile('failed', 'Failed', String(failed.length)),
      machine.length ? tile('machine', 'Machine time', spanText(machine.reduce((a, b) => a + b, 0)), machine.length < ended.length ? `of ${many(machine.length, 'task')}` : null) : null,
      cost.length ? tile('cost', 'Cost', usd(cost.reduce((a, b) => a + b, 0)), cost.length < ended.length ? `of ${many(cost.length, 'task')}` : null) : null,
      ratio !== null ? tile('accuracy', 'Estimate accuracy', `×${ratio}`, `median of ${many(est.length, 'run')} · ${within}% within p80`) : null));
}
/** The Timeline view: the switch, the timeline over the whole page column with its period and totals. */
async function jobsTimelineView(all, v) {
  const body = h('div', { class: 'jtlb', 'data-jobs-timeline': v.period });
  try {
    body.append(...await dayContent(v.period, {
      onRange: (r) => { localStorage.setItem('dop-range', r); location.hash = jobsViewHash(true, r); },
      totals: (d) => jobsTotals(all, d.from, d.to),
    }));
  } catch (e) { if (e.message === 'sign in') throw e; body.append(h('p', { class: 'err' }, e.message)); }
  return h('div', { class: 'jobsmd wide tlv', 'data-jobs': '', 'data-jobs-view': 'timeline', 'data-total': String(all.length) },
    h('div', { class: 'jcol' }, h('div', { class: 'jtop' }, jobsViewSwitch(true)), body));
}
/**
 * The list of Jobs: the filter chips (with counts), the search, the jobs in three groups (Waits for you, Running, Done
 * with its period). Expanded (or unfolded by #inbox), the rows are those of Needs you with their cards and the
 * timeline below; beside a session, the same rows on two lines, a click opens the job.
 */
function jobsMaster(all, selId, wide, open = false, x = {}) {
  const full = !!(wide || open);
  const f = wide ? wide.f : jobsF;
  // the Inbox's search (its key, a hit of core, or every word in what the row shows)
  const match = (j) => qJobHit(j, qParse(jobsQ));
  const list = h('div', { class: 'jl', role: 'list', 'aria-label': 'Tasks', 'data-jobs-list': '', tabindex: '-1' });
  list.addEventListener('scroll', () => { jobsListTop = list.scrollTop; }, { passive: true });
  let counts = { n: 0, m: 0 };
  const draw = () => {
    const shown = all.filter((j) => jobPass(j, f) && match(j)).sort(jobSort);
    counts = { n: shown.length, m: all.filter((j) => jobPass(j, f)).length };
    const per = h('span', { class: 'jper', role: 'group', 'aria-label': 'Done in the last' }, JOBS_P.map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(jobsP === k), 'data-jobs-p': k,
      onclick: () => { setJobsP(k); if (wide) location.hash = jobsWideHash(f, jobsQ, k); else refresh(); } }, label)));
    const parts = [];
    if (!shown.length && f !== 'done') {
      parts.push(h('p', { class: 'muted jnone', 'data-jobs-none': '' }, jobsQ ? 'No task matches.' : { you: 'Nothing waits for you.', running: 'Nothing runs now.', ours: 'Our helpers report nothing.', all: 'No task yet. New tickets start here by themselves.', closed: 'No task is closed. Close a failed or blocked task on its page, or several with Select.' }[f]));
    }
    // Closed (owner 2026-12-30): the closed tasks, newest first, each with who closed it and why, and Undo
    if (f === 'closed') {
      if (shown.length) parts.push(h('div', { class: 'jgh', 'data-jgroup': 'closed' }, h('span', {}, `Closed · ${shown.length}`)), ...shown.map((j) => jobRowN(j, x, full, j.id === selId)));
      list.replaceChildren(...parts);
      return;
    }
    // Select: a box on every failed or blocked task, the bar to close or dismiss them together
    if (jobsSel.on && selBtn) { jobsBulk.draw(); tselDraw = jobsBulk.draw; parts.unshift(jobsBulk.el); }
    for (const g of JS_ORDER) {
      const xs = shown.filter((j) => jobGroup(j) === g);
      const done = g === 'done' && (f === 'all' || f === 'done' || f === 'ours');
      if (!xs.length && !done) continue;
      parts.push(h('div', { class: 'jgh', 'data-jgroup': g }, h('span', {}, `${JS_GROUP[g]} · ${xs.length}`), g === 'done' ? per : null));
      if (g === 'done' && !xs.length) parts.push(h('p', { class: 'muted jnone', 'data-jobs-done-none': '' }, jobsQ ? 'No ended task matches.' : JOBS_P_NONE[jobsP]));
      parts.push(...xs.map((j) => jobRowN(j, x, full, j.id === selId)));
    }
    list.replaceChildren(...parts);
  };
  const selBtn = f === 'closed' || f === 'ours' || !all.some((j) => j.kind === 'task' && closable(j.t)) ? null : h('button', { type: 'button', class: 'btn small ghost', 'data-jobs-select': '', 'aria-pressed': String(jobsSel.on), title: 'Tick failed or blocked tasks to close or dismiss them together',
    onclick: () => { jobsSel.on = !jobsSel.on; if (!jobsSel.on) jobsSel.keys.clear(); selBtn.setAttribute('aria-pressed', String(jobsSel.on)); selBtn.textContent = jobsSel.on ? 'Done selecting' : 'Select'; draw(); } }, jobsSel.on ? 'Done selecting' : 'Select');
  const jobsBulk = taskBulkBar(() => all.filter((j) => j.kind === 'task' && closable(j.t) && jobPass(j, f) && match(j)).map((j) => j.t), () => draw());
  const chips = h('div', { class: 'jfilt', role: 'group', 'aria-label': 'Show tasks' }, JOBS_F.filter(([k]) => k !== 'closed' || f === 'closed' || all.some((j) => j.closed)).map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(f === k), 'data-jobs-f': k,
    onclick: () => { setJobsF(k); if (wide) location.hash = jobsWideHash(k, jobsQ); else refresh(); } }, label, h('b', { 'data-jobs-n': k }, String(all.filter((j) => jobPass(j, k)).length)))));
  // ⤢: the same button folds it again (so do Esc and a click on a job); a phone has none, its list is full screen already
  // unfolded by #inbox (nothing waits): ⤡ folds it beside the session, and #inbox keeps it folded from then on
  const xp = open ? h('button', { type: 'button', class: 'btn small ghost jxp', 'data-jobs-expand': 'open', 'aria-pressed': 'true', 'aria-label': 'Fold tasks', title: 'The list beside the session, from now on',
    onclick: () => { keepJobsFold(true); location.hash = '#inbox/tasks'; } }, '⤡')
    : h('button', { type: 'button', class: 'btn small ghost jxp', 'data-jobs-expand': wide ? 'wide' : 'split', 'aria-pressed': String(!!wide),
    'aria-label': wide ? 'Collapse tasks' : 'Expand tasks', title: wide ? 'Back to the list beside the session (Esc)' : 'Expand: the tasks on the full width, with their cards',
    onclick: () => { keepJobsFold(!!wide); location.hash = wide ? '#inbox/tasks' : jobsWideHash(jobsF, jobsQ); } }, wide ? '⤡' : '⤢');
  // the words come from the Inbox's search on top (owner 2026-12-29: one field for every tab), which runs this list's filter
  draw();
  // Ours: the work board's own count, said once above its list (only what you can act on waits for you)
  const ws = f === 'ours' ? all.filter((j) => j.kind === 'work' && j.js !== 'ended').map((j) => j.w) : [];
  const wsum = ws.length ? [ws.filter(workYours).length ? `${ws.filter(workYours).length} waiting for you` : null, ws.filter(workStale).length ? `${ws.filter(workStale).length} with nothing left to decide` : null].filter(Boolean).join(' · ') : '';
  const col = h('div', { class: 'jcol', 'data-search-host': 'tasks' }, h('div', { class: 'jtop' }, jobsViewSwitch(false), chips, selBtn, jobsPhone() ? null : xp), wsum ? h('p', { class: 'muted small', style: 'margin:0 2px', 'data-work-summary': '' }, wsum) : null, list);
  col.dopSearch = () => { draw(); return counts; };
  return col;
}
/** The things a job waits for from a person, from the Inbox: its approvals, questions, blocks and messages to send. */
function jobNeeds(key, ib, pick) {
  return [
    ...(ib.approvals || []).filter((a) => a.task === key).map((a) => approvalCard(a, pick)),
    ...(ib.questions || []).filter((a) => a.task === key).map(questionCard),
    ...(ib.blocked || []).filter((b) => b.task === key && !(ib.needsPlaybook || []).some((c) => c.task === key)).map((b) => blockedCard(b, pick)),
    ...(ib.needsPlaybook || []).filter((c) => c.task === key).map((c) => playbookChoiceCard(c.task, c)),
    ...(ib.outbox || []).filter((d) => d.task === key).map((d) => outboxCard(d, { onTask: true })),
  ];
}
/** The right column of Jobs: the selected job's session (what it is at, what it waits for, its steps and live screen). */
async function jobDetail(j, ib, pick) {
  // a narrow screen shows the job instead of the list: "Jobs ›" before its title is the way up (a breadcrumb, no back line)
  const back = h('a', { class: 'jback', href: '#inbox/tasks', 'data-job-back': '' }, 'Tasks', h('span', { class: 'sep', 'aria-hidden': 'true' }, ' ›'));
  if (!j) return h('div', { class: 'jdet', 'data-job-detail': '' }, h('div', { class: 'jdempty' }, h('p', { class: 'muted' }, 'Pick a task on the left: its session opens here and its chat beside it. j and k move, Enter opens.')));
  const chatBtns = h('span', { class: 'jchat' },
    h('button', { type: 'button', class: 'btn small', 'data-job-chat': j.ctx, title: 'The conversation about this task', onclick: () => { jobChatCtx = j.ctx; inboxSel = j.ctx; if (sideChat) { sideChat.panel.openContext(j.ctx); sideChat.panel.reveal(); } } }, ico(ICON.chat, 14), 'Task chat'),
    h('button', { type: 'button', class: 'btn small ghost', 'data-general-chat': '', title: 'All conversations, a new question', onclick: () => { inboxSel = null; if (sideChat) { sideChat.panel.showList(); sideChat.panel.reveal(); } } }, 'General chat'));
  const head = (title, sub, links, closer) => h('div', { class: 'jdh' }, h('div', { class: 'jdt' }, back, h('h3', { 'data-job-title': j.id }, title), h('span', { class: `jchip ${j.chip[0]}` }, j.chip[1]), closer || null),
    h('div', { class: 'jds' }, sub, links, chatBtns));
  if (j.kind === 'work') {
    // its progress Timeline (the item's history, open) above the Terminal: what its reporter ships, live (SPEC §5.16.1)
    workHistOpen.add(j.w.id);
    const tasks = (j.w.refs && j.w.refs.tasks) || [];
    jobNotes.delete(j.ctx);
    const term = termOf(j.w.id);
    term.w = j.w;
    return h('div', { class: 'jdet', 'data-job-detail': j.id },
      head(j.title, h('span', { class: 'muted' }, `${j.source} · started ${ago(j.created)} · updated ${ago(j.updated)}`), null, workCloser(j.w, { where: 'head' })),
      h('div', { class: 'wboard', style: 'padding:4px 10px' }, h('div', { class: 'wlist', style: 'padding:0' }, workItem(j.w, { noClose: true }))),
      tasks.length ? h('p', { class: 'muted small' }, 'Its tasks: ', tasks.map((t, i) => [i ? ' · ' : '', h('a', { href: jobHref(t.key), 'data-job-link': t.key }, `${t.key} ${t.state}`)])) : null,
      h('p', { class: 'jlbl', 'data-term-label': '' }, 'Terminal', h('span', { class: 'muted', style: 'text-transform:none;letter-spacing:0;font-weight:400' }, ' · what its reporter ships · read-only, it runs nowhere in dop')), term.el);
  }
  let v = null;
  try { v = await api('GET', `/api/tasks/${encodeURIComponent(j.key)}`); } catch (e) { if (e.message === 'sign in') throw e; }
  const notes = [];
  if (v && v.asked) notes.push(askedNote(j.key, v.asked, v.answerDraft));
  if (v && (v.asked || (v.questions || []).length) && !v.answerDraft && !draftOffered.has(j.key)) notes.push(draftOfferNote(j.key));
  for (const r of ((v && v.answerFacts) || []).slice(0, 2)) notes.push(answerFactsNote(j.key, r));
  for (const c of (v && v.access) || []) notes.push(accessEl(c.request, { key: `task:${j.key}:${c.request.kind}:${c.request.target}`, task: j.key, because: c.because }));
  if (notes.length) jobNotes.set(j.ctx, notes); else jobNotes.delete(j.ctx);
  const t = v ? v.task : j.t;
  const waits = [];
  // one line: the questions themselves are in the answer card of the chat, never twice on screen
  if (v && v.asked) waits.push(h('div', { class: 'jwait', 'data-job-asked': '' }, h('b', {}, `dop asked ${many(v.asked.questions.length, 'question')}`), ' → ', h('button', { type: 'button', class: 'btn small pri', onclick: () => { const sc = sideChat && sideChat.panel; if (!sc) return; sc.reveal(); const ta = document.querySelector(`[data-asked-answer="${CSS.escape(j.key)}"]`); if (ta) ta.focus(); } }, 'Answer in the chat')));
  if (v && v.access && v.access.length) waits.push(h('div', { class: 'jwait bad', 'data-job-access': '' }, h('b', {}, 'No access: '), v.access.map((c) => `${c.because.credential}${c.because.error ? ` (${c.because.error})` : ''}`).join(' · '), ' — the access card is in its chat.'));
  const needs = jobNeeds(j.key, ib, pick);
  const steps = v && v.plan ? h('ol', { class: 'jsteps2', 'data-job-steps': '' }, v.plan.steps.map((s) => { const st = (v.steps.find((x) => x.step === s.id) || {}).state || 'pending'; return h('li', { class: STEP_CLS[st] || '', 'data-step-state': st }, h('i', { 'aria-hidden': 'true' }), h('code', {}, s.id), h('span', {}, ` ${STEP_WORD[st] || st}`), h('span', { class: 'muted' }, ` · ${s.tier} · ${s.do}`)); })) : null;
  // the screen only once a worker ran; before that the timeline says what happened (a closed fold keeps it at hand)
  const ran = !!(v && (v.steps || []).some((x) => x.state && x.state !== 'pending')) || !!(v && (v.audit || []).some((r) => /^(worker|session)\./.test(r.kind)));
  const screenBox = ran ? screenOf(j.key, { short: true }).el : (() => {
    const d = h('details', { class: 'jscreen', 'data-job-screen': 'folded' }, h('summary', {}, 'Screen', h('span', { class: 'muted' }, ' · no worker has run for this task yet')));
    d.addEventListener('toggle', () => { if (d.open && d.children.length < 2) d.append(screenOf(j.key, { short: true }).el); }, { once: false });
    return d;
  })();
  const timeline = jobTimeline(t, v);
  const ctx = jobView === 'context';
  const views = h('nav', { class: 'jvt', 'aria-label': 'Views of this task', 'data-job-views': '' },
    h('a', { href: jobHref(j.id), 'data-job-view': 'session', ...(ctx ? {} : { 'aria-current': 'page' }) }, 'Session'),
    h('a', { href: jobCtxHref(j.id), 'data-job-view': 'context', ...(ctx ? { 'aria-current': 'page' } : {}), title: 'What each model call of this task gets from the knowledge, and where it came from' }, 'Context'));
  if (ctx) {
    return h('div', { class: 'jdet', 'data-job-detail': j.id },
      head(j.title, h('span', { class: 'muted' }, [h('span', { class: 'key' }, j.key), ` · ${j.source} · ${STAGE_WORDS[t.state] || t.state}`]), null),
      views, await jobContext(j.key, j.title));
  }
  return h('div', { class: 'jdet', 'data-job-detail': j.id },
    head(j.title, h('span', { class: 'muted' }, [h('span', { class: 'key' }, j.key), ` · ${j.source} · ${STAGE_WORDS[t.state] || t.state} · started ${ago(j.created)}${v && v.spent ? ` · ${usd(v.spent)}` : ''}`]),
      h('span', { class: 'jlinks' }, h('a', { href: `#task/${encodeURIComponent(j.key)}`, 'data-job-task': j.key }, 'Task page'), h('a', { href: workerHref(j.key), 'data-open-screen': j.key }, 'Screen on its own'))),
    views, whyBanner(v && v.why, j.key), waits, needs.length ? h('div', { class: 'jneeds', 'data-job-needs': String(needs.length) }, h('p', { class: 'jlbl' }, `Needs you (${needs.length})`), needs) : null,
    steps ? [h('p', { class: 'jlbl' }, `Steps · plan v${v.plan.version}`), steps] : null,
    h('p', { class: 'jlbl' }, 'Timeline'), timeline,
    ran ? h('p', { class: 'jlbl' }, 'Screen') : null, screenBox);
}
// ---------------------------------------------------------------- the job's Context (owner 2026-12-22)
const CX_WHY = { task: 'its scratchpad', always: 'always given', own: 'own node', ancestor: 'from above', dependency: 'a dependency' };
/** The address of a tree node (the preview's node record) on its Knowledge page. */
const cxNodeHref = (n) => (n.kind === 'task' ? jobHref(n.name) : knodeHref(n));
/** The fact on its node page, scrolled to and highlighted; `edit` opens its editor there. */
const cxFactHref = (n, id, edit) => `${cxNodeHref(n)}?fact=${id}${edit ? '&edit=1' : ''}`;
/** A doc chunk where it is: the service's documents, that file open, the chunk scrolled to. */
const cxChunkHref = (i) => `#knowledge/service/${encodeURIComponent(i.service)}?doc=${encodeURIComponent(i.repo)}&path=${encodeURIComponent(i.path)}&chunk=${i.id}`;
/** The state of the Context in its own address (the call shown, the fold of what did not fit): Back finds it as it was. */
function cxState() { const q = new URLSearchParams(route().q.replace(/^\?/, '')); return { call: q.get('call') || '', ex: q.get('ex') === '1' }; }
function cxSet(next, push) {
  const cur = cxState();
  const st = { ...cur, ...next };
  const q = new URLSearchParams();
  if (st.call) q.set('call', st.call);
  if (st.ex) q.set('ex', '1');
  const base = location.hash.replace(/\?.*$/, '');
  const want = `${base}${q.toString() ? `?${q}` : ''}`;
  if (want === location.hash) return;
  if (push) location.hash = want; else history.replaceState(history.state, '', want);
}
const cxWrong = new Map();
const cxOpen = new Set();
const cxFull = new Set();
const cxAllOf = new Set();
const cxGapSaved = new Map();
const cxAsked = new Map();
/** One item that would go in: its id (a link to it), its text, why it was taken, how sure and how old, its tokens; actions. */
function cxRow(i, p, task, rank, x = {}) {
  const n = p.nodes[i.node] || { id: i.node, kind: 'org', name: i.node, title: i.node, path: [] };
  const open = cxOpen.has(i.ref);
  const row = h('li', { class: `jcx-r${open ? ' on' : ''}${x.weak ? ' weak' : ''}`, 'data-cx-item': i.ref, 'data-cx-why': i.why, ...(x.weak ? { 'data-cx-weak': '' } : {}) });
  // why it was taken; a search hit says its rank in this call and a small bar against the best hit (the raw score in the tip)
  const hit = i.score !== undefined && rank && rank.of.has(i.ref);
  const meta = [h('span', { class: 'why', 'data-cx-reason': '' }, hit ? `search #${rank.of.get(i.ref)} · ${CX_WHY[i.why] || i.why}` : CX_WHY[i.why] || i.why)];
  if (x.weak) meta.push(h('span', { class: 'pill cxweak', title: `A search hit from ${i.why === 'ancestor' ? 'above' : 'a dependency'} far below the best hit on the task's own place (under ${Math.round(CX_WEAK * 100)}% of it, or none there): likely matched on a general word` }, 'weak match'));
  if (x.given && x.given.length && x.given.length < x.of) meta.push(h('span', { 'data-cx-given': x.given.join(','), title: `given to: ${x.given.join(', ')}` }, `${x.given.length} of ${x.of} calls`));
  if (hit) meta.push(h('span', { class: 'cxrank', 'data-cx-rank': String(rank.of.get(i.ref)), title: `search score ${i.score} (rank ${rank.of.get(i.ref)} of ${rank.of.size} in this call)`, 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(6, Math.round((i.score / rank.max) * 100))}%` })));
  if (i.kind === 'fact') {
    if (i.confidence !== null && i.confidence !== undefined) meta.push(h('span', { 'data-cx-conf': '' }, `${Math.round(i.confidence * 100)}% sure`));
    else if (i.source) meta.push(h('span', { 'data-cx-conf': '' }, i.source === 'person' ? 'by a person' : `from ${i.source}`));
    if (i.updated) meta.push(h('span', { 'data-cx-age': '' }, ago(i.updated)));
  }
  meta.push(h('span', { 'data-cx-tokens': String(i.tokens) }, `${i.tokens} tok`));
  const acts = [];
  if (i.kind === 'fact') {
    const wrong = h('button', { type: 'button', class: 'btn small ghost', 'data-cx-wrong': i.id, title: 'Send a correction to Knowledge → To review; the fact stays until a person confirms the correction' }, 'Mark wrong');
    wrong.addEventListener('click', () => {
      wrong.disabled = true;
      const t = h('textarea', { rows: 2, 'aria-label': `What is true instead of F${i.id}`, placeholder: 'What is true instead (optional): it goes to To review', 'data-cx-wrong-text': i.id });
      const send = h('button', { type: 'button', class: 'btn pri small', 'data-cx-wrong-send': i.id }, 'Send to review');
      send.addEventListener('click', () => act(send, async () => { const c = await api('POST', `/api/knowledge/facts/${i.id}`, { action: 'wrong', text: t.value, task }); cxWrong.set(i.id, c.id); }, `F${i.id}: a correction waits in To review`));
      row.append(h('div', { class: 'row kfe' }, t, send)); t.focus();
    });
    const pin = p.service && i.why !== 'always' && i.why !== 'task' && i.status === 'confirmed'
      ? h('button', { type: 'button', class: 'btn small ghost', 'data-cx-pin': i.id, title: `Always give it to the steps of ${p.service}` }, `Pin for ${p.service}`) : null;
    if (pin) pin.addEventListener('click', () => act(pin, () => api('POST', `/api/knowledge/facts/${i.id}`, { action: 'pin', service: p.service, task }), `F${i.id}: always given to ${p.service}`));
    acts.push(h('a', { class: 'btn small ghost', href: cxFactHref(n, i.id, true), 'data-cx-edit': i.id }, 'Edit'), wrong, pin);
  }
  // the actions show on hover, on focus and on the selected row; a phone selects with ⋯ (or a tap on the row)
  const sel = () => { const on = !row.classList.contains('on'); row.classList.toggle('on', on); if (on) cxOpen.add(i.ref); else cxOpen.delete(i.ref); more.setAttribute('aria-expanded', String(on)); };
  const more = acts.length ? h('button', { type: 'button', class: 'btn small ghost cxmore', 'aria-label': `Actions for ${i.ref}`, 'aria-expanded': String(open), 'data-cx-more': i.ref, onclick: sel }, '⋯') : null;
  // the text: two lines, a click (or Enter) shows all of it
  const full = i.text || i.label;
  const tx = h('span', { class: `tx${cxFull.has(i.ref) ? ' full' : ''}`, 'data-cx-text': '', title: cxFull.has(i.ref) ? '' : 'Show all of it', tabindex: '0', role: 'button', 'aria-expanded': String(cxFull.has(i.ref)) },
    i.kind === 'chunk' ? h('span', { class: 'muted' }, 'doc · ') : null, full);
  const grow = () => { const on = !tx.classList.contains('full'); tx.classList.toggle('full', on); tx.setAttribute('aria-expanded', String(on)); if (on) cxFull.add(i.ref); else cxFull.delete(i.ref); if (acts.length && on !== row.classList.contains('on')) sel(); };
  tx.addEventListener('click', grow);
  tx.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); grow(); } });
  row.append(h('div', { class: 'jcx-r1' },
    h('a', { class: 'key', href: i.kind === 'fact' ? cxFactHref(n, i.id) : i.service ? cxChunkHref(i) : cxNodeHref(n), 'data-cx-ref': i.ref, title: i.kind === 'fact' ? 'The fact on its page' : 'The document at this part' }, i.ref),
    tx, more),
    h('div', { class: 'jcx-r2' }, meta),
    ...(acts.length ? [h('div', { class: 'cxact', 'data-cx-actions': i.ref }, acts)] : []));
  // marked wrong here: said under it while the page is open (the correction itself waits in To review)
  if (i.kind === 'fact' && cxWrong.has(i.id)) row.append(h('span', { class: 'muted small', 'data-cx-wrong-done': i.id }, `Marked wrong: correction F${cxWrong.get(i.id)} waits in `, h('a', { href: '#knowledge/review/details' }, 'Knowledge → To review'), '.'));
  return row;
}
const CX_TOP = 5;
/** Items grouped by the node they sit on, each group under its path (company › team › service › host) as links. */
function cxGroups(items, p, task, rank, part, extra = () => ({})) {
  const order = [];
  const by = new Map();
  for (const i of items) { if (!by.has(i.node)) { by.set(i.node, []); order.push(i.node); } by.get(i.node).push(i); }
  return order.map((id) => {
    const n = p.nodes[id] || { id, kind: 'org', name: id, title: id, path: [] };
    const path = (n.path && n.path.length ? n.path : [n]);
    const xs = by.get(id);
    const key = `${part}:${id}`;
    const all = xs.length <= CX_TOP + 1 || cxAllOf.has(key);
    const list = h('ul', { class: 'jcx-rows' }, (all ? xs : xs.slice(0, CX_TOP)).map((i) => cxRow(i, p, task, rank, extra(i))));
    const more = all ? null : h('button', { type: 'button', class: 'btn small ghost', 'data-cx-show-more': id, onclick: () => { cxAllOf.add(key); more.remove(); list.append(...xs.slice(CX_TOP).map((i) => cxRow(i, p, task, rank, extra(i)))); } }, `Show ${xs.length - CX_TOP} more`);
    return h('section', { class: 'jcx-g', 'data-cx-node': id },
      h('nav', { class: 'jcx-path', 'aria-label': `Where it is: ${path.map((x) => x.title).join(' › ')}`, 'data-cx-path': id },
        path.map((x, k) => [k ? h('span', { class: 'sep', 'aria-hidden': 'true' }, '›') : null,
          h('a', { href: cxNodeHref(x), class: x.id === id ? 'here' : '', 'data-cx-crumb': x.id, title: `${cap(KIND_LABEL[x.kind] || x.kind)} ${x.title}` }, x.title)]),
        h('span', { class: 'jcx-gn' }, `${many(xs.length, 'item')} · ${xs.reduce((a, i) => a + i.tokens, 0)} tokens`)),
      list, more);
  });
}
/** The search hits of one call ranked by score (1 = best), and the best score for the bars. */
function cxRank(items) {
  const hits = items.filter((i) => i.score !== undefined && i.score > 0).sort((a, b) => b.score - a.score);
  return { of: new Map(hits.map((i, k) => [i.ref, k + 1])), max: hits.length ? hits[0].score : 1 };
}
/** What each model call of the job gets from the knowledge now, where every item came from; nothing counted as read. */
// a search hit from above or from a dependency that scores under this share of the best hit on the job's own node (or
// with no own hit at all) is a weak match: shown, but dimmed and said (owner 2026-12-22); retrieval itself is unchanged
const CX_WEAK = 0.3;
const cxRefs = (items) => new Set(items.map((i) => i.ref));
const cxCallName = (r) => (r.role === 'execute' ? `step ${r.step}` : r.step);
/** What one set of refs has that the other has not, both ways. */
function cxDiff(have, want) {
  const plus = [...have].filter((r) => !want.has(r));
  const minus = [...want].filter((r) => !have.has(r));
  return { plus, minus, same: !plus.length && !minus.length };
}
/** What was given (recorded runs) against what each call would get now: the same ones fold into one line, only differences are listed. */
function cxRecorded(p, nowOf) {
  if (!p.recorded.length) return h('p', { class: 'muted small', 'data-cx-recorded-line': 'none', style: 'margin:0' }, 'Given: nothing recorded yet, no model call of this task has run.');
  const rows = p.recorded.map((r) => ({ r, name: cxCallName(r), d: cxDiff(cxRefs(r.items || []), nowOf(cxCallName(r)) || new Set()) }));
  const same = rows.filter((x) => x.d.same);
  const diff = rows.filter((x) => !x.d.same);
  const ts = rows.map((x) => x.r.at).sort((a, b) => a - b);
  const when = ts.length === 1 ? whenText(ts[0]) : `${whenText(ts[0])} – ${whenText(ts.at(-1))}`;
  const ref = (r) => h('span', { class: 'key' }, r);
  return h('div', { class: 'jcx-rec', 'data-cx-recorded-line': diff.length ? 'differs' : 'same' },
    h('p', { style: 'margin:0' }, h('b', {}, 'Given'), h('span', { class: 'muted' }, ` (recorded ${when}): `),
      same.length ? `${many(same.length, 'call')} got the same as it would get now` : '', same.length && diff.length ? '; ' : '', diff.length ? `${many(diff.length, 'call')} got something else:` : '.'),
    diff.length ? h('ul', { class: 'jcx-recd' }, diff.map((x) => h('li', { 'data-cx-recorded-diff': x.name }, h('b', {}, x.name), h('span', { class: 'muted' }, ` · ${whenText(x.r.at)} · `),
      x.d.plus.length ? ['given then, not now: ', x.d.plus.map((r, k) => [k ? ' ' : '', ref(r)])] : null, x.d.plus.length && x.d.minus.length ? ' · ' : null,
      x.d.minus.length ? ['would get now, not then: ', x.d.minus.map((r, k) => [k ? ' ' : '', ref(r)])] : null))) : null,
    h('details', { class: 'jcx-ex' }, h('summary', { class: 'muted small' }, `Tokens of each recorded call (${p.recorded.length})`), contextTable(p.recorded)));
}
/** Nothing specific to the job's service (or no service at all): say so; add a fact right here, or ask on its page. */
function cxGap(p, task, title) {
  const about = p.service || title || task;
  const t = h('textarea', { rows: 2, 'aria-label': `A fact about ${about}`, placeholder: `What should dop know about ${about}?`, 'data-cx-gap-text': '' });
  const save = h('button', { type: 'button', class: 'btn pri small', 'data-cx-gap-save': '' }, 'Add the fact');
  const box = h('div', { class: 'row kfe', hidden: true }, t, save);
  save.addEventListener('click', () => act(save, async () => { const f = await api('POST', '/api/knowledge/facts', { text: t.value, task, ...(p.service ? { node: `service:${p.service}` } : {}) }); cxGapSaved.set(task, f.id); }, 'fact added: the next calls get it'));
  const add = h('button', { type: 'button', class: 'btn small', 'data-cx-gap-add': '', onclick: () => { box.hidden = false; add.disabled = true; t.focus(); } }, 'Add a fact');
  // Ask a person: one question, prefilled and editable, to the service's owners (else the job's requester); no model
  const svcTitle = p.service ? p.serviceTitle || p.service : '';
  const q = h('textarea', { rows: 2, maxlength: 300, 'aria-label': 'Your question', 'data-cx-ask-text': '' });
  q.value = `What should dop know about ${svcTitle} for: ${String(title || task).slice(0, 200)}?`;
  const sendQ = h('button', { type: 'button', class: 'btn pri small', 'data-cx-ask-send': '' }, 'Send the question');
  const askBox = h('div', { class: 'kfe', hidden: true, 'data-cx-ask-box': '' }, q,
    h('div', { class: 'row' }, sendQ, h('span', { class: 'muted small' }, 'Goes to the owners of the service (else the task\'s requester); their answer is saved as a fact on it.')));
  sendQ.addEventListener('click', () => act(sendQ, async () => { const a = await api('POST', '/api/knowledge/ask', { task, question: q.value }); cxAsked.set(task, { id: a.id, to: a.to || [] }); }, 'question sent: it waits in Needs you'));
  const sent = cxAsked.get(task);
  return h('div', { class: 'card jcx-gap', 'data-cx-gap': about },
    h('p', { style: 'margin:0' }, h('b', {}, `Nothing known about ${about}`), h('span', { class: 'muted' }, p.service ? ': only general facts from above matched.' : ': this task has no service, so only general facts matched.')),
    cxGapSaved.has(task) ? h('p', { class: 'muted small', 'data-cx-gap-saved': String(cxGapSaved.get(task)) }, `Added F${cxGapSaved.get(task)}: the next calls of this task get it.`) : null,
    sent ? h('p', { class: 'muted small', 'data-cx-asked': String(sent.id) }, `Asked ${sent.to.length ? sent.to.join(', ') : 'the team'}: the question waits in Needs you and in this task's chat; the answer becomes a fact on ${svcTitle}.`) : null,
    h('div', { class: 'row', style: 'margin-top:6px' }, add,
      p.service ? (sent ? null : h('button', { type: 'button', class: 'btn small ghost', 'data-cx-gap-ask': '', title: 'Ask the people who know it; no model call', onclick: (e) => { askBox.hidden = false; e.currentTarget.disabled = true; q.focus(); } }, 'Ask a person'))
        : h('a', { class: 'btn small ghost', href: `#task/${encodeURIComponent(task)}`, 'data-cx-gap-ask': '', title: 'Set its service on the task page first' }, 'Set its service')),
    box, askBox);
}
/** What dop knew for this job: given (recorded) against what it would get now; every item once, per call only what differs. */
async function jobContext(task, title) {
  let p;
  try { p = await api('GET', `/api/knowledge/preview?task=${encodeURIComponent(task)}`); } catch (e) { if (e.message === 'sign in') throw e; return h('div', { class: 'jcx', 'data-job-context': task }, h('p', { class: 'err' }, e.message)); }
  const st = cxState();
  const calls = p.calls;
  const sel = calls.find((x) => x.call === st.call) || null;
  const sets = calls.map((c) => cxRefs(c.knowledge.items));
  const common = new Set(sets.length ? [...sets[0]].filter((r) => sets.every((x) => x.has(r))) : []);
  // every item once, with the calls it goes to; what did not fit, once, unless some call takes it
  const union = new Map();
  const given = new Map();
  for (const c of calls) for (const i of c.knowledge.items) { if (!union.has(i.ref)) union.set(i.ref, i); if (!given.has(i.ref)) given.set(i.ref, []); given.get(i.ref).push(c.call); }
  const exU = new Map();
  for (const c of calls) for (const i of c.knowledge.excluded || []) if (!union.has(i.ref) && !exU.has(i.ref)) exU.set(i.ref, i);
  const all = [...union.values()];
  const rank = cxRank([...all, ...exU.values()]);
  const bestOwn = Math.max(0, ...all.filter((i) => i.why === 'own' && i.score !== undefined).map((i) => i.score));
  const weak = (i) => (i.why === 'ancestor' || i.why === 'dependency') && i.score !== undefined && (!bestOwn || i.score < CX_WEAK * bestOwn);
  const extra = (i) => ({ weak: weak(i), given: sel ? null : given.get(i.ref) || [], of: calls.length });
  // the call chips: All first (every item once), then each call as a filter of what differs from the common set
  const callsNav = h('div', { class: 'jcx-calls', role: 'group', 'aria-label': 'Model call' },
    h('button', { type: 'button', class: 'chip', 'aria-pressed': String(!sel), 'data-cx-call': 'all', onclick: () => cxSet({ call: '' }, true) }, `All calls (${calls.length})`),
    calls.map((x, k) => { const d = cxDiff(sets[k], common); return h('button', { type: 'button', class: 'chip', 'aria-pressed': String(x === sel), 'data-cx-call': x.call, onclick: () => cxSet({ call: x.call }, true) },
      x.call, d.same ? null : h('b', {}, ` ±${d.plus.length + d.minus.length}`), x.knowledge.over ? h('b', { class: 'badc' }, ' over') : null); }));
  const toks = calls.map((c) => c.knowledge.tokens);
  const budget = calls.length ? calls[0].knowledge.budget : 0;
  const used = sel ? sel.knowledge.tokens : Math.max(0, ...toks);
  const least = toks.length ? Math.min(...toks) : 0;
  const pct = budget ? Math.min(100, Math.round((used / budget) * 100)) : 100;
  const over = sel ? sel.knowledge.over : calls.some((c) => c.knowledge.over);
  const bud = h('div', { class: 'jcx-bud', 'data-cx-budget': `${used}/${budget}` },
    h('b', {}, sel || least === used ? `${kilo(used)} of ${kilo(budget)} knowledge tokens${sel ? '' : ', each call'}` : `${kilo(least)}–${kilo(used)} of ${kilo(budget)} knowledge tokens`),
    h('span', { class: `jcx-bar${over ? ' over' : ''}`, role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': String(budget), 'aria-valuenow': String(used), 'aria-label': 'Knowledge tokens of the budget' }, h('i', { style: `width:${pct}%` })),
    sel ? h('span', { class: 'muted' }, `${sel.agent ? `agent ${sel.agent} · ` : ''}ticket and step ~${sel.ticketTokens} tokens`) : null);
  const shownN = sel ? cxDiff(sets[calls.indexOf(sel)], common).plus.length : all.length;
  const long = shownN + (sel ? 0 : exU.size) > 8;
  const nowOf = (name) => { const c = calls.find((x) => x.call === name); return c ? cxRefs(c.knowledge.items) : null; };
  const specific = p.service ? all.some((i) => i.node === `service:${p.service}` || i.node.startsWith(`service:${p.service}/`)) : false;
  const out = [h('p', { class: 'jcx-purpose', 'data-cx-purpose': '' }, 'What dop knew when it worked on this task — check it, fix wrong facts, add what’s missing.'),
    h('p', { style: 'margin:0', 'data-cx-service': p.service || '' }, p.service ? ['Service ', h('a', { href: `#knowledge/node/service/${encodeURIComponent(p.service)}` }, p.service), h('span', { class: 'muted' }, ' · change it on '), h('a', { href: `#task/${encodeURIComponent(task)}` }, 'the task page')] : h('span', { class: 'muted' }, 'No service: only what is given to every task.')),
    cxRecorded(p, nowOf),
    specific ? null : cxGap(p, task, title),
    h('div', { class: `jcx-head${long ? ' sticky' : ''}`, 'data-cx-head': long ? 'sticky' : '' }, h('p', { style: 'margin:0' }, h('b', {}, 'Would get now'), h('span', { class: 'muted' }, ' · nothing here is counted as read')), callsNav, bud)];
  if (!sel) {
    const same = calls.every((c, k) => cxDiff(sets[k], common).same);
    out.push(h('p', { class: 'muted small', style: 'margin:0', 'data-cx-common': String(common.size) }, same ? `All ${many(calls.length, 'call')} get the same ${many(common.size, 'item')}.` : `${many(common.size, 'item')} go to every call; ${all.length - common.size} only to some (each says which).`));
    out.push(all.length ? h('div', { class: 'jcx', 'data-cx-in': String(all.length) }, cxGroups(all, p, task, rank, 'in', extra)) : h('p', { class: 'muted', 'data-cx-none': '' }, 'No knowledge would go in.'));
    if (exU.size) {
      const ex = h('details', { class: 'jcx-ex', 'data-cx-excluded': String(exU.size), ...(st.ex ? { open: true } : {}) },
        h('summary', {}, `Did not fit the budget (${exU.size})`), h('div', { class: 'jcx' }, cxGroups([...exU.values()], p, task, rank, 'ex', extra)));
      ex.addEventListener('toggle', () => cxSet({ ex: ex.open }, false));
      out.push(ex);
    }
  } else {
    const d = cxDiff(sets[calls.indexOf(sel)], common);
    out.push(h('p', { style: 'margin:0', 'data-cx-diff': `+${d.plus.length}/-${d.minus.length}` }, h('b', {}, `+${d.plus.length} / −${d.minus.length} vs common`),
      h('span', { class: 'muted' }, d.same ? ` · ${sel.call} gets the common set of ${many(common.size, 'item')}, nothing else.` : ` · what ${sel.call} gets beyond the ${many(common.size, 'item')} every call gets, and what of those it misses.`)));
    const plus = sel.knowledge.items.filter((i) => d.plus.includes(i.ref));
    if (plus.length) out.push(h('div', { class: 'jcx', 'data-cx-in': String(plus.length) }, cxGroups(plus, p, task, rank, `in-${sel.call}`, extra)));
    if (d.minus.length) out.push(h('p', { class: 'muted small', 'data-cx-minus': d.minus.join(' ') }, 'Not given to this call: ', d.minus.map((r, k) => { const i = union.get(r); const n = i && p.nodes[i.node]; return [k ? ', ' : '', n && i.kind === 'fact' ? h('a', { href: cxFactHref(n, i.id) }, r) : r]; })));
    if (sel.tools) out.push(h('p', { class: 'muted small', 'data-cx-tools': '' }, `Tools: ${sel.tools.kept.map((t) => t.server).join(', ') || 'none of its own'}${sel.tools.dropped.length ? `; left out (not listed by the service): ${sel.tools.dropped.join(', ')}` : ''}`));
  }
  // back from a node or a fact: the same place on the page
  const key = location.hash.replace(/\?.*$/, '');
  const el = h('div', { class: 'jcx', 'data-job-context': task }, out);
  if (cxScroll.has(key)) {
    const y = cxScroll.get(key);
    cxScroll.delete(key);
    let n = 0;
    const put = () => { if (el.isConnected) { scrollTo(0, y); el.dataset.cxRestored = String(y); } else if (n++ < 40) setTimeout(put, 50); };
    setTimeout(put, 0);
  }
  return el;
}
/** Words for what happened to a job (its audit rows); kinds not listed are shown as they are, dots as spaces. */
const TL_WORDS = { 'task.created': 'ticket came in', triage: 'triaged', 'triage.offered': 'recipes considered', question: 'dop asked the requester', 'ticket.comment': 'the requester answered', 'ask.suggested': 'answers suggested to a person', 'ask.suggestion.used': 'the answer came from the suggestion',
  'plan.created': 'plan made', planned: 'plan made', 'approval.requested': 'approval asked for', 'step.approved': 'step approved', approved: 'step approved', rejected: 'step rejected', 'step.started': 'step started',
  'step.done': 'step done', 'step.failed': 'step failed', 'step.blocked': 'step blocked', 'cred.failed': 'no access', 'cred.refused': 'access refused', report: 'report sent', 'task.stopped': 'stopped' };
const TL_SKIP = /^(chat\.|usage|step\.context|evidence\.|llm|model\.)/;
/** The job's timeline: the six stages with where it is, then what happened, newest first (owner 2026-12-22). */
function jobTimeline(t, v) {
  const at = STAGE_AT[t.state];
  const e = v ? v.eta : t.eta;
  const ended = t.state === 'Done' || t.state === 'Failed';
  const stages = h('ol', { class: 'jstages', 'data-job-stages': '' }, JOB_STAGES.map((st, i) => {
    const state = ended ? (t.state === 'Done' ? 'done' : i <= (at ?? 0) ? 'done' : 'pending') : at === undefined ? 'pending' : i < at ? 'done' : i === at ? (['Clarifying', 'AwaitingApproval', 'Blocked', 'NeedsPlaybook', 'Waiting'].includes(t.state) ? 'wait' : 'now') : 'pending';
    const er = e && e.stages ? e.stages[ETA_STAGE_OF[st]] : null;
    return h('li', { class: state, 'data-stage': st, 'data-stage-state': state, ...(er ? { title: `usually ${durBare(er.p50)}, p80 ${durBare(er.p80)}` } : {}) }, h('i', { 'aria-hidden': 'true' }), h('span', {}, `${i + 1}. ${cap(STAGE_WORDS[st] || st)}`),
      er && er.p50 > 0 ? h('small', { 'data-stage-eta': ETA_STAGE_OF[st] }, etaDur(er.p50)) : null);
  }));
  const rows = ((v && v.audit) || []).filter((r) => !TL_SKIP.test(r.kind)).slice(-12).reverse();
  const what = (r) => {
    const d = r.data || {};
    if (r.kind === 'question' && Array.isArray(d.questions)) return `dop asked ${many(d.questions.length, 'question')}`;
    if (r.kind === 'cred.failed' || r.kind === 'cred.refused') return `${TL_WORDS[r.kind]}: Credential ${d.credential || ''}`;
    return `${TL_WORDS[r.kind] || r.kind.replace(/[._]/g, ' ')}${d.step ? ` · ${d.step}` : ''}`;
  };
  return h('div', { class: 'jtl', 'data-job-timeline': '' }, stages, etaProgress(e),
    rows.length ? histPanel(rows.map((r) => ({ at: r.at, state: /failed|refused|rejected/.test(r.kind) ? 'failed' : r.kind === 'question' ? 'waiting' : 'other', body: [what(r), r.actor && r.actor !== 'coordinator' ? h('span', { class: 'muted' }, ` · ${r.actor}`) : null], attrs: { 'data-tl': r.kind } })), { name: 'job', keep: 8 })
      : h('p', { class: 'muted small' }, 'Nothing happened yet.'));
}
/** Every job: the tasks and the work of our own helpers; the Jobs chips and the summary line count these same ones. */
function jobsAll(tasks, work, ib) {
  // the work board as the Inbox sees it wins (it says what waits for a person and what is covered elsewhere)
  const wById = new Map(((work && work.items) || []).map((w) => [w.id, w]));
  for (const w of [...((ib && ib.work && ib.work.active) || []), ...((ib && ib.work && ib.work.ended) || [])]) wById.set(w.id, { ...wById.get(w.id), ...w });
  return [...(tasks || []).map(jobOfTask), ...[...wById.values()].map(jobOfWork)];
}
/** The Jobs tab: the list and the session; the chat column shows the job's chat. */
async function jobsTab(tasks, work, ib, selId, pick, fl, open = false) {
  const all = jobsAll(tasks, work, ib);
  jobsWaitOn(all, ib || {});
  const tv = !selId ? jobsViewQ() : null;
  if (tv) return { el: await jobsTimelineView(all, tv), job: null };
  const wide = !selId && !jobsPhone() ? jobsWideQ() : null;
  const x = { ib: ib || {}, pick };
  if (wide) return { el: h('div', { class: 'jobsmd wide', 'data-jobs': '', 'data-jobs-wide': wide.f, 'data-total': String(all.length) }, jobsMaster(all, null, wide, false, x)), job: null };
  // #inbox with nothing waiting (inboxDefault): the list unfolded over the middle, no empty session beside it
  if (open && all.length) return { el: h('div', { class: 'jobsmd open', 'data-jobs': '', 'data-jobs-open': '', 'data-total': String(all.length) }, jobsMaster(all, null, null, true, x)), job: null };
  const j = selId ? all.find((y) => y.id === selId) || null : null;
  const detail = await jobDetail(j, ib, pick);
  // no job at all yet: say where they come from (and, without a tracker, how to connect one)
  if (!all.length && !j) {
    const reads = fl.operators.filter((o) => o.kind === 'Intake' && o.enabled).length;
    detail.replaceChildren(h('div', { class: 'zero', id: 'zero' },
      h('p', { style: 'margin:0' }, reads ? 'No ticket has come in yet. Tasks start here by themselves.' : 'This profile has no tickets yet, and it reads no tracker. Connect one to start.'),
      reads ? null : h('div', { class: 'row', style: 'margin-top:12px' }, h('a', { class: 'btn pri', style: 'text-decoration:none', href: '#connections/add', 'data-connect-link': '' }, 'Connect a system'))));
  }
  if (selId && !j) detail.prepend(h('p', { class: 'err', 'data-job-gone': '' }, `No task ${selId} here.`));
  return { el: h('div', { class: `jobsmd${j ? ' sel' : ''}`, 'data-jobs': '', 'data-total': String(all.length) }, jobsMaster(all, selId, null, false, x), detail), job: j };
}

// ---------------------------------------------------------------- the summary strip on top of the Inbox
/** One line: what needs you, the spend, the sources, the jobs, the pollers; "Numbers" opens the tiles (Overview's). */
function inboxStrip(ctl, fl, v, jobs) {
  const open = localStorage.getItem('dop-istrip') === '1';
  const n = inboxCount;
  const sp = fl.spend || { day: 0, budget: null };
  const running = jobs.filter((j) => j.js === 'running').length;
  const items = [
    n || prodRed() ? h('button', { type: 'button', class: `ist need${prodRed() ? ' bad' : ''}`, 'data-need-go': '', title: 'Go to the first item', onclick: (e) => { e.preventDefault(); goNeed(); } }, h('b', {}, String(n || 1)), ` need${(n || 1) === 1 ? 's' : ''} you →`)
      : h('span', { class: 'ist', 'data-all-clear': '' }, kdot('ok'), 'All clear'),
    h('a', { class: 'ist', href: '#settings/tokens', 'data-ist': 'spend' }, h('b', {}, usd(sp.day)), sp.budget ? ` of $${sp.budget} today` : ' today'),
    v ? h('a', { class: 'ist', href: '#connections?f=reads', 'data-ist': 'sources' }, h('b', {}, String(v.flowing)), ` of ${v.all} sources flowing`, v.failing ? h('span', { class: 'badc' }, ` · ${v.failing} failing`) : null) : null,
    h('a', { class: 'ist', href: '#inbox/tasks', 'data-ist': 'jobs' }, h('b', {}, String(jobs.length)), ` open task${jobs.length === 1 ? '' : 's'}${running ? ` · ${running} running` : ''}`),
    v && v.pollers ? h('a', { class: 'ist', href: pollerHref(), 'data-ist': 'pollers' }, h('b', {}, kilo(v.pollers.runs)), ' poller checks · $0') : null,
  ];
  ctl.id = 'ictl';
  ctl.hidden = !open;
  const wrap = h('div', { class: 'ijhead', 'data-istrip': open ? 'open' : 'folded' });
  const tog = h('button', { type: 'button', class: 'btn small ghost', 'data-istrip-toggle': '', 'aria-expanded': String(open), 'aria-controls': 'ictl' }, open ? 'Hide the numbers' : 'Numbers', ico('M4 6l4 4 4-4', 13));
  tog.addEventListener('click', () => {
    const on = ctl.hidden;
    ctl.hidden = !on; wrap.dataset.istrip = on ? 'open' : 'folded'; tog.setAttribute('aria-expanded', String(on));
    tog.firstChild.textContent = on ? 'Hide the numbers' : 'Numbers';
    localStorage.setItem('dop-istrip', on ? '1' : '0');
  });
  // the visible line carries what the tiles say (data-need, data-flowing, …), so what reads them finds them on screen
  for (const at of [...ctl.attributes]) if (at.name.startsWith('data-')) { wrap.setAttribute(at.name, at.value); ctl.removeAttribute(at.name); }
  wrap.dataset.istrip = open ? 'open' : 'folded';
  wrap.append(h('div', { class: 'istrip', role: 'group', 'aria-label': 'Summary' }, items, h('span', { class: 'sp' }), tog), ctl);
  return wrap;
}

// ---------------------------------------------------------------- Needs you → Decided (was the Decisions tab)
const decidedIsOpen = () => localStorage.getItem('dop-decided-open') === '1';
let jumpDecided = false;
/**
 * The decided ones, folded at the bottom of Needs you, with the filters and the search of the old Decisions tab. An
 * open fold is read before the page is drawn (new nodes each time, as any page): the live redraw then keeps typed
 * words and the focus the usual way.
 */
async function decidedFold(ib) {
  const n = (ib.decided || []).length;
  const d = h('details', { class: 'dfold', 'data-decided-fold': '', ...(decidedIsOpen() ? { open: true } : {}) },
    h('summary', {}, h('b', {}, 'Decided'), h('span', { class: 'muted' }, n ? ` · ${n} in the last day` : ' · the answers so far, with filters and search')));
  const body = h('div', { class: 'dfbody', 'data-decided-body': '' });
  d.append(body);
  const fill = async () => {
    try { body.replaceChildren(...await decisionsContent()); } catch (e) { if (e.message === 'sign in') throw e; body.replaceChildren(h('p', { class: 'err' }, e.message)); }
  };
  if (d.open) await fill();
  d.addEventListener('toggle', () => { localStorage.setItem('dop-decided-open', d.open ? '1' : '0'); if (d.open && !body.children.length) fill().catch(() => null); });
  return d;
}

/**
 * #inbox with nothing waiting (owner 2026-12-24, «по умолчанию разворачивай левую панель, если … ничего нет»): Needs you
 * would be empty, so #inbox shows Jobs with its list (the left column) unfolded over the empty middle, the chat staying
 * on the right (owner 2026-12-20); a click on a job opens it beside the list as before. Decided when the person opens
 * the Inbox or acts, kept by a live redraw (the page does not move under them), not while an approval made here a
 * moment ago is shown, nor for an old chat link. Folded (⤡) while nothing waits, #inbox shows the list beside the
 * session from then on (dop-jobs-fold), until the person expands the list again (⤢).
 */
let inboxBareJobs = false;
function inboxDefault() {
  if (live) return inboxBareJobs;
  inboxBareJobs = !inboxCount && !prodRed() && !chatWant && !inboxSel && ![...justApproved.values()].some((x) => Date.now() - x.at < 90e3);
  return inboxBareJobs;
}
const jobsOpenByDefault = () => !jobsPhone() && localStorage.getItem('dop-jobs-fold') !== '1';
async function viewInbox(arg, byItself = false, from = null, o = {}) {
  const a = arg || '';
  // the Failures tab is gone (owner 2026-12-28): its addresses land on Jobs → Why tasks fail, a deep link at its row
  if (a === 'failures' || a.startsWith('failures/')) { location.replace(`${whyFailHash(30, a.slice('failures/'.length) || undefined)}${route().q}`); return; }
  // the address this page is drawn for (as foldAt reads it): a fold it opens is opened only while that is on screen
  const drawnAt = o.whyFail ? o.whyFail.drawnAt : arg === undefined ? 'inbox' : `inbox/${arg}`;
  // the old tabs land where their content is now
  const old = INBOX_OLD[a];
  if (old) {
    if (old[1]) jobsSplitWith(old[1]);
    if (a === 'decisions') { localStorage.setItem('dop-decided-open', '1'); jumpDecided = true; }
    location.replace(`#inbox/${old[0]}`);
    return;
  }
  // the History tab is gone (owner 2026-12-25): what ended is the Done group of Jobs over 14 days
  if (a === 'history') {
    setJobsF('done'); setJobsP('14d');
    if (jobsOpenByDefault()) location.replace(jobsWideHash('done', '', '14d')); else { jobsSplitOnce = true; location.replace('#inbox/tasks'); }
    return;
  }
  // #inbox/tasks: the list expanded, the chat on the right, until the person folds it (owner 2026-12-24); only when the
  // person comes to it (not a live redraw or a filter click on it, not a filter picked elsewhere a moment ago)
  // (the address read now: a draw begun on #inbox/tasks that ends after the person went on must not take them back)
  if (location.hash === '#inbox/tasks' && !byItself && !jobsSplitOnce && from !== '#inbox/tasks' && jobsOpenByDefault()) { location.replace(jobsWideHash(jobsF, jobsQ)); return; }
  // a bare #inbox (or an address it does not know): Needs you, the first tab; with nothing waiting, see inboxDefault
  const bare = !(a === 'config' || a.startsWith('tasks/') || a.startsWith('findings/') || INBOX_TABS.some(([t]) => t === a));
  let tab = a === 'tasks' || a.startsWith('tasks/') ? 'tasks' : a.startsWith('findings/') ? 'findings' : INBOX_TABS.some(([t]) => t === a) ? a : 'needs';
  // #inbox/tasks/<id>/context: the job's Context view (a task key never ends in /context)
  const ctxView = /^tasks\/.+\/context$/.test(a);
  const selId = a.startsWith('tasks/') ? a.slice('tasks/'.length).replace(/\/context$/, '') : null;
  jobView = ctxView ? 'context' : 'session';
  { const wq = jobsWideQ(); if (wq) { jobsQ = wq.q; setJobsF(wq.f); setJobsP(wq.p); } }
  // the search on top of every tab: the address's ?q= (the Jobs and Findings filters read the same words)
  inboxQ = inboxQOf(); jobsQ = inboxQ;
  if (!qParse(inboxQ)) inboxHits = null;
  // the chat column is made once and kept while the Inbox redraws (its draft, scroll and focus stay); its list marks the items with a new answer
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  // the fleet's findings by problem: the count of the Findings tab and the block of Needs you (core's order=inbox, 5 rows)
  // Jobs → Why tasks fail (#tasks/failures): its three lists read beside the Inbox's own
  const wf = o.whyFail;
  // a switch between its tabs takes what these read a moment ago (tabRead), and reads them again in the background
  const [ib, fl, ch, src, tasksAll, work, groups, wfData] = await Promise.all([tabRead('/api/inbox'), tabRead('/api/fleet'), tabRead('/api/chat').catch(() => ({ agent: null, chats: [] })),
    sourcesSummary().catch(soft), tabRead('/api/tasks?view=list').catch(soft), tabRead('/api/work?status=all').catch(soft), tabRead('/api/findings/groups?hosts=0&order=inbox&limit=5').catch(soft),
    wf ? whyFailData(wf.days).catch(soft) : null]);
  const fdOpenN = groups && typeof groups.total === 'number' ? groups.total : null;
  // a closed task (task-close.ts) leaves every count and list but Jobs → Closed
  const tasks = tasksAll && tasksAll.filter((t) => !t.closed);
  // what the search found in core beyond the list (our own work past its 300) is in the jobs too
  if (work && Array.isArray(work.items) && inboxHits && inboxHits.q === (qParse(inboxQ) || {}).text) for (const [id, w] of inboxHits.work) if (!work.items.some((x) => x.id === id)) work.items.push(w);
  inboxKnown = new Map([...(tasksAll || []).map((t) => [t.key, { href: `#task/${encodeURIComponent(t.key)}`, state: t.state }]), ...((work && work.items) || []).map((w) => [`work-${w.id}`, { href: jobHref(`work-${w.id}`), state: WORK_STATUS_TEXT[w.status] || w.status }])]);
  chatSeen(ch.chats);
  const pick = (ctx) => ({ 'data-ctx': ctx, title: 'Click to talk about it in the chat' });
  killed = ib.killed;
  inboxCount = needOf(ib);
  needFirst = needsOf(ib)[0] || null;
  if (bare && inboxDefault()) tab = 'tasks';
  inboxSrc = src;
  inboxJobs = jobsOf(tasks);
  taskEtas.clear();
  for (const t of tasks || []) if (t.eta) taskEtas.set(t.key, t.eta);
  // one slim line on top (the tiles of the old Overview fold under it), then the tabs; Needs you in amber with its count.
  // Made right before the page goes in, after the last wait: a "Numbers" click while the page was on its way is drawn
  const out = () => [inboxStrip(inboxHead(fl, src, ib, inboxJobs, tasks || []), fl, src, jobsAll(tasks, work, ib).filter((j) => j.js !== 'ended')),
    h('div', { class: 'itabs ib', role: 'tablist', 'aria-label': 'Inbox' }, INBOX_TABS.map(([t, label]) => {
      const hot = t === 'needs' && (inboxCount > 0 || prodRed());
      return h('a', { href: itabHref(t, inboxQ), role: 'tab', class: [t === tab ? 'on' : '', hot ? 'hot' : '', hot && prodRed() ? 'prod' : ''].filter(Boolean).join(' '), 'aria-selected': String(t === tab), 'data-itab': t },
        label, hot && inboxCount > 0 ? h('span', { class: 'tabn', 'data-need-count': String(inboxCount) }, String(inboxCount)) : null,
        // the open findings (as By problem on the tab counts them): what is there to look at, no call to act
        t === 'findings' && fdOpenN !== null ? h('span', { class: 'tabn mute', 'data-fd-count': String(fdOpenN), 'aria-label': `${fdOpenN} open` }, fdNum(fdOpenN)) : null);
    })), inboxSearchBar(wf ? 'failures' : tab)];
  // Jobs → Why tasks fail (owner 2026-12-28, was the Failures tab): the third view of Jobs beside List and Timeline
  if (wf) {
    const v = whyFailView(jobsAll(tasks, work, ib), wfData, wf, drawnAt);
    await mountInbox(fl, ch, [...out(), v.el]);
    v.after();
    inboxSearchAfter();
    return;
  }
  if (tab === 'tasks') {
    const r = await jobsTab(tasksAll || [], work, ib, selId, pick, fl, bare && jobsOpenByDefault());
    await mountInbox(fl, ch, [...out(), r.el], { jobCtx: r.job ? r.job.ctx : null });
    inboxSearchAfter();
    return;
  }
  // Findings (owner 2026-12-26, was Fleet → Findings): its sub-tabs, the chat on the right as on the other tabs
  if (tab === 'findings') {
    const f = await findingsTab(a.startsWith('findings/') ? a.slice('findings/'.length) : undefined, drawnAt);
    if (!f) return;
    await mountInbox(fl, ch, [...out(), ...f.body]);
    f.after();
    inboxSearchAfter();
    return;
  }
  // Needs you: the rows, then what was found and answered, then the decided ones folded at the bottom
  const rest = [];
  const oldest = (a, b) => (a.since || 0) - (b.since || 0);
  ib.approvals.sort(oldest); ib.blocked.sort(oldest);
  // Needs you (owner 2026-12-20): everything that waits for a person's decision in one block at the very top of the
  // page, above the numbers, by urgency (0 most urgent) and then age (the oldest first); the rest comes below
  const top = [];
  // o.kind: the section's kind when its group depends on it (a failure's need); o.prod: it changes production
  const need = (sec, rank, at, el, n = 1, o = {}) => { el.setAttribute('data-sec', sec); el.setAttribute('data-n', String(n)); el.setAttribute('data-need-group', needGroupOf(ib, sec, o.kind)); top.push({ sec, kind: o.kind, prod: !!o.prod, rank: rank < 0 ? 2 : rank, at: at || Date.now(), el, n }); };
  const ghostEls = [];
  const decs = (ib.decisions || []).slice().sort((a, b) => ['critical', 'high', 'medium', 'low'].indexOf(a.urgency) - ['critical', 'high', 'medium', 'low'].indexOf(b.urgency) || a.created - b.created);
  for (const d of decs) {
    const card = decisionCard(d);
    need('decisions', URGENCY.indexOf(d.urgency), d.created, nrow({ key: `dec:${d.id}`, chip: 'Decision', title: d.title, at: d.created, card,
      meta: [h('span', { class: `lvl ${d.urgency}`, title: 'urgency' }, d.urgency), ` D-${d.id} · asked by ${d.createdBy}`],
      actions: d.you ? [h('button', { class: 'btn pri small', 'data-row-open': '' }, 'Answer')] : [] }));
  }
  // sign-ins of your CLIs on this machine: one row per card, Connect selected / Not now in it, never connected by itself
  for (const c of ib.cliCreds || []) {
    // a stored copy that stopped working (401/403 or past its end): run dop connect again
    if (c.stale) {
      need('clicreds', 1, c.at, nrow({ key: `clicreds:${c.id}`, chip: 'Sign-ins', title: `${c.service} sign-in no longer works: run dop connect again`, at: c.at,
        card: h('div', { class: 'card it', 'data-cli-stale': c.credential }, h('p', { class: 'small' }, h('b', {}, c.credential), `: ${c.why}.`), h('p', { class: 'small' }, 'In your own terminal, as yourself: ', h('code', {}, 'dop connect'), ' — it stores the new sign-in in place of this one. Or open ', h('a', { href: `#config/Credential/${encodeURIComponent(c.credential)}` }, 'the credential →'))),
        meta: `${c.credential} · a stored copy`, actions: [h('button', { class: 'btn small', 'data-row-open': '' }, 'How to fix')] }));
      continue;
    }
    need('clicreds', 2, c.at, nrow({ key: `clicreds:${c.id}`, chip: 'Sign-ins', title: `Found on this machine: ${cliSummary(c.items)}`, at: c.at, card: cliCard(c),
      meta: `${many(c.items.length, 'sign-in')} of your CLIs · by reference, read-only`, actions: [h('button', { class: 'btn pri small', 'data-row-open': '', 'data-cli-row': String(c.id) }, 'Review')] }));
  }
  // Claude of this profile (owner 2026-12-31): each profile connects its own; without it nothing here asks the model
  if (ib.claude && (ib.claude.state === 'none' || ib.claude.state === 'refused')) {
    const c = ib.claude;
    need('claude', 0, c.at || Date.now(), nrow({ key: 'claude', chip: 'Sign-ins', tone: c.state === 'refused' ? 'bad' : undefined,
      title: c.state === 'refused' ? 'Claude refused the sign-in of this profile: connect it again' : 'Connect Claude in this profile', at: c.at,
      card: claudeBanner(c, 'inbox'), meta: c.state === 'refused' && c.connection ? `connection ${c.connection} · ${c.route}` : 'until then the model answers nothing in this profile',
      actions: [h('a', { class: 'btn pri small', href: c.link || CLAUDE_LINK, 'data-claude-row': c.state }, 'Connect')] }));
  }
  // the encrypted credentials file (docs/cli-credentials.md) and --whole-home (docs/laptop.md): a person, never a token
  for (const c of ib.credsFile || []) {
    if (c.locked) need('credsfile', 0, Date.now(), nrow({ key: c.id, chip: 'Credentials', tone: 'bad', title: `Credentials file locked — enter password`, card: credsUnlockCard(c),
      meta: `${c.name} · ${many(c.count, 'sign-in')}${c.created ? ` · exported ${c.created.slice(0, 10)}` : ''}`, actions: [h('button', { class: 'btn pri small', 'data-row-open': '', 'data-credsfile-row': c.name }, 'Unlock')] }));
    else if (c.stale) need('credsfile', 1, c.at, nrow({ key: c.id, chip: 'Credentials', title: `${c.credential || c.item} no longer works: export again`, at: c.at,
      card: h('div', { class: 'card it', 'data-credsfile-stale': c.item }, h('p', { class: 'small' }, h('b', {}, c.credential || c.item), `: ${c.why}.`), h('p', { class: 'small' }, 'In your own terminal, as yourself: ', h('code', { 'data-credsfile-fix': '' }, c.fix), ' — each sign-in keeps its id, so this credential stays. Then Lock now and unlock again (Settings → Infrastructure → Health & build).')),
      meta: `${c.name} · an item of the credentials file`, actions: [h('button', { class: 'btn small', 'data-row-open': '' }, 'How to fix')] }));
    else if (c.wholeHome) need('credsfile', c.confirm ? 0 : 2, c.at, nrow({ key: c.id, chip: 'Whole home', tone: c.warnings.length ? 'bad' : '', title: c.confirm ? (c.changed ? 'What agents get changed: confirm again' : `Agents will get the whole home of ${c.user}: confirm`) : (c.changed ? 'What agents get from the whole home changed (information)' : `Agents get the whole home of ${c.user} (information)`), at: c.at, card: wholeHomeCard(c),
      meta: `${many(c.items.length, 'sign-in or key', 'sign-ins and keys')} · read-only in each worker${c.warnings.length ? ` · ${many(c.warnings.length, 'warning')}` : ''}`, actions: [h('button', { class: 'btn pri small', 'data-row-open': '' }, 'Review')] }));
  }
  // the questions of tasks (SPEC §5.6.13): one row per ask, the form below it; answered ones stay a day with their facts
  for (const a of ib.questions || []) {
    need('questions', 1, a.at, nrow({ key: `q:${a.id}`, chip: a.kind === 'preflight' ? 'Before I start' : 'Question', title: a.title || a.task || (a.questions[0] && a.questions[0].where), at: a.at, card: questionCard(a), job: a.task,
      meta: `${a.task ? `${a.task} · ` : ''}${many(a.questions.length, 'question')}${a.step ? ` · step ${a.step}` : ''}${a.kind === 'person' ? ` · ${a.by} asks ${(a.to || []).join(', ') || 'the team'}` : ''}`, actions: [h('button', { class: 'btn pri small', 'data-row-open': '' }, 'Answer')] }));
  }
  // answered ones (a day, with their facts): folded under one row with the newest one's title (owner 2026-12-28)
  if ((ib.questionsAnswered || []).length) {
    const qa = ib.questionsAnswered, last = qa.reduce((x, y) => ((y.answeredAt || 0) > (x.answeredAt || 0) ? y : x));
    ghostEls.push(foldHead('questions-answered', `Answered questions (${qa.length})`, foldPreview(last.title || last.task || (last.questions && last.questions[0] && last.questions[0].where), last.answeredAt),
      { 'data-sec': 'questions-answered', 'data-n': 0, 'data-tone': 'teal', 'data-blk': 'answered-questions' }), ...qa.map(answeredCard));
  }
  // knowledge (owner 2026-12-29): the group at the bottom, one header with Accept all recommended and the auto mode's
  // switch, then the first questions with Accept and Reject on the row; the group counts as one (SPEC §5.6.8)
  // since "E" (owner 2026-12-29) a task's knowledge is on that task's card, the rest one row (knowledge-desk.js, after the sort)
  if (ib.knowledgeDesk && window.dopDesk) { /* placed by dopDesk.inboxRows below */ }
  else if (ib.knowledgeQuick && ib.knowledgeNeeds && ib.knowledgeNeeds.rows) { knowledgeNeedRows(ib).forEach((el, i) => need('knowledge', 3, i + 1, el, i ? 0 : 1)); }
  else if (ib.knowledgeQuick) need('knowledge', 3, undefined, nrow({ key: 'knowledge', chip: 'Knowledge', title: h('a', { class: 'qinbox', href: '#knowledge/review', 'data-inbox-knowledge': ib.knowledgeQuick }, `${ib.knowledgeQuick} quick question${ib.knowledgeQuick === 1 ? '' : 's'}`),
    meta: 'what dop learned, to confirm', actions: [
      // Accept all opens its list to confirm right here (owner 2026-12-25: it led to the same page as Answer); Answer goes one by one
      window.dopAuto && window.dopAuto.acceptAll ? h('button', { type: 'button', class: 'btn small', 'data-inbox-accept-all': '', title: 'A list of what dop recommends first; untick what to skip, then confirm once', onclick: (e) => window.dopAuto.acceptAll(e.currentTarget) }, 'Accept all recommended') : null,
      h('a', { class: 'btn pri small', href: '#knowledge/review' }, 'Answer →')] }));
  // what the auto mode and the standing policy applied in the last day: in the Answered automatically fold, with Undo
  const kAutoLine = ib.knowledgeAuto && window.dopAuto ? window.dopAuto.inboxLine(ib.knowledgeAuto) : null;
  // a work item that waits for you on something the Inbox does not list on its own (an issue): a row of its own, opening its job
  for (const w of workNeeds(ib)) need('workyou', 2, w.updated, nrow({ key: `work:${w.id}`, chip: 'Work', title: w.title, at: w.updated, card: h('div', { class: 'wboard', style: 'padding:4px 10px' }, workItem(w)), job: `work-${w.id}`,
    meta: [w.product || w.repo, `by ${w.createdBy.replace(/^mcp:/, '')}`].filter(Boolean).join(' · '), actions: [h('button', { class: 'btn pri small', 'data-row-open': '' }, 'Open')] }));
  // approved here a moment ago: what core did with it since, step by step as the task records it (not a promise)
  const ghosts = [...justApproved.values()].filter((x) => Date.now() - x.at < 90e3 && !ib.approvals.some((a) => a.task === x.task && a.step === x.step));
  for (const [k, x] of justApproved) if (Date.now() - x.at >= 90e3) { justApproved.delete(k); approvedEls.delete(k); }
  if (ghosts.length) ghostEls.push(h('h2', { 'data-sec': 'approved', 'data-n': 0 }, 'Just approved'));
  for (const x of ghosts) ghostEls.push(approvedCard(x));
  for (const a of ib.approvals) {
    const card = approvalCard(a, pick);
    need('approvals', 1, a.since, nrow({ key: `step:${a.task}/${a.step}`, chip: 'Approval', title: a.title, at: a.since, card, job: a.task, move: '[data-decide], [data-solo-approve]',
      meta: [tierEnv(a.tier, a.env), ` ${a.task} · step ${a.step}${a.requester ? ` · by ${a.requester}` : ''}`] }), 1, { prod: /^prod/i.test(a.env || '') });
  }

  const sshc = ib.sshCommands || [];
  for (const c of sshc) need('ssh', 2, c.at, nrow({ key: `ssh:${c.id}`, chip: 'Server command', title: `${c.argv.map(shq).join(' ')} on ${c.host}`, at: c.at, move: '[data-sshapprove], [data-solo-approve]', reject: '[data-sshcomment]',
    meta: [h('span', { class: `tier ${c.tier}` }, c.tier), ` ${c.user}@${c.host} · asked by ${c.requester}`],
    card: h('div', { class: 'card it', 'data-sshitem': c.id }, h('div', { class: 'muted small' }, `asked in the chat of ${c.requester} · ${ago(c.at)}`), sshCard({ ssh: c, sshState: 'waiting', ...(c.sshApproval ? { sshApproval: c.sshApproval } : {}), ...(c.sshAllow ? { sshAllow: c.sshAllow } : {}) }, c.chat, null)) }));
  const iss = ib.issues || [];
  for (const c of iss) need('issues', 2, c.at, nrow({ key: `issue:${c.id}`, chip: 'Issue', title: c.title, at: c.at, move: '[data-issue-approve], [data-solo-approve]', reject: '[data-issue-comment]',
    meta: `${c.where} · asked by ${c.requester}`,
    card: h('div', { class: 'card it', 'data-issueitem': c.id }, h('div', { class: 'muted small' }, `asked in the chat of ${c.requester} · ${ago(c.at)}`), issueApproval(c, c.chat, { state: 'waiting' }, null)) }));
  const sec = ib.security || [];
  // new critical and high findings nobody has seen: one row in Needs you (counted as one); the whole list stays below
  const hot = sec.filter(isHotFinding);
  if (hot.length) {
    // the list is on Overview: the link opens it there and scrolls to it
    const go = h('a', { class: 'btn pri small', href: '#inbox/needs', 'data-inbox-security': String(hot.length), onclick: (e) => { e.preventDefault(); const t = document.querySelector('main .items [data-blk=security]'); if (t) { foldOpenHere('security'); showNeed(t); } } }, 'Review →');
    const crit = hot.some((x) => x.level === 'critical');
    need('security', crit ? 0 : 1, Math.min(...hot.map((x) => x.changedAt || Date.now())),
      nrow({ key: 'security', chip: 'Security', tone: crit ? 'bad' : '', title: `${hot.length} new critical/high finding${hot.length === 1 ? '' : 's'}`, meta: `Ward Operator · ${hot[0].title}`,
        at: Math.min(...hot.map((x) => x.changedAt || Date.now())), actions: [go] }));
  }
  if (sec.length) {
    const all = h('button', { class: 'btn ghost', 'data-sec-seen-all': '' }, 'All seen');
    all.addEventListener('click', () => act(all, async () => { for (const src of [...new Set(sec.map((x) => x.source))]) await api('POST', `/api/findings/${sec.find((x) => x.source === src).id}/seen`, { all: true }); }, 'marked seen: they come back when they change'));
    // a fold like the other groups (owner 2026-12-29, «почему Security (16) не сворачивается?»): folded from 4 on until
    // the person opens it (kept per person); "Review →" of its row opens it; Select all ticks the whole group
    if (sec.length <= 3 && setupFold['sec:security'] === undefined && !foldHere.has('security')) foldHere.set('security', foldAt());
    const top3 = sec[0];
    rest.push(foldHead('security', `Security (${sec.length}${ib.securityMore ? ` of ${sec.length + ib.securityMore}` : ''})`, top3 ? `${top3.level} · ${top3.title}` : '',
      { 'data-sec': 'security', 'data-n': sec.length, 'data-blk': 'security', 'data-tone': 'rose' }),
      h('div', { class: 'row', 'data-sec-all': '' }, all),
      ...(() => { const sel = new Map(); const bulk = bulkBar(sel, true, { all: () => sec, seen: true }); return [bulk.el, ...sec.map((x) => securityCard({ ...x, select: (f, on) => { if (on) sel.set(f.id, f); else sel.delete(f.id); bulk.draw(); } }))]; })(),
      mutedFold(ib.securityMuted, 'security'));
  } else if (ib.securityMuted && ib.securityMuted.length) rest.push(mutedFold(ib.securityMuted, 'security'));
  for (const c of ib.sql || []) need('sql', 2, c.at, nrow({ key: `sql:${c.id}`, chip: 'SQL', title: `${c.kind} on ${c.server}/${c.database}`, at: c.at, card: sqlCard(c), move: '[data-sql-approve], [data-solo-approve]', reject: '[data-sql-comment]',
    meta: [h('span', { class: 'tier W1' }, 'W1'), ` ${c.id} · by ${c.by}`] }));

  if (ib.profiles) need('profiles', 2, undefined, nrow({ key: 'profiles', chip: 'Profiles', title: h('span', { 'data-profile-waiting': '' }, `${cap(many(ib.profiles, 'change'))} to profiles`),
    meta: `${ib.profiles === 1 ? 'waits' : 'wait'} for ${twoPersonOff() ? 'approval' : 'a second person'}`, actions: [h('a', { class: 'btn pri small', href: '#settings/workspace/profiles' }, 'Settings → Workspace → Profiles')] }), ib.profiles);
  // settings changes that wait for approval: the same card as on the resource page and Sources (proposalBox)
  for (const p of ib.config || []) need('config', 1, p.at, nrow({ key: `config:${p.id}`, chip: p.isNew ? `New ${p.kind}` : p.kind, title: `${p.name}${p.why ? `: ${p.why}` : ''}`, at: p.at, card: proposalBox(p), move: '[data-decide], [data-solo-approve]',
    meta: [h('span', { class: 'tier W1' }, p.anyone ? 'anyone' : 'W1'), ` #${p.id} · by ${p.by}`] }));

  // a task nothing fits (SPEC §7.3): one row, its card with the three ways on
  for (const c of ib.needsPlaybook || []) need('playbook', 1, c.since, nrow({ key: `playbook:${c.task}`, chip: 'Needs a playbook', title: c.title, at: c.since, card: playbookChoiceCard(c.task, c), job: c.task,
    meta: `${c.task} · nothing fits: you decide`, actions: [h('button', { type: 'button', class: 'btn pri small', 'data-row-open': '' }, 'Decide')] }));
  // dop's questions to the requester (SPEC §7.4): the age, the reminders, the pause; answered in the job's chat
  for (const w of ib.waitingQuestions || []) need('clarify', w.paused ? 1 : 2, w.at, nrow({ key: `clarify:${w.task}`, chip: w.paused ? 'Paused' : 'dop asked', title: w.title, at: w.at, job: w.task, ageTitle: `asked ${whenText(w.at)}`,
    meta: [`${w.task} · `, h('span', { 'data-question-wait': w.paused ? 'paused' : String(w.reminders) }, questionWaitText(w))],
    actions: [h('a', { class: 'btn pri small', href: jobHref(w.task), 'data-clarify-answer': w.task }, 'Answer')] }));
  // why a task is not moving (task-why.ts): a task that waits on a person for something no other row lists (it stalled,
  // a sign-in failed, a step sleeps on an answer): one row per task, its banner the card, its next action on the row
  for (const x of ib.whyNeeds || []) {
    const w = x.why;
    need('why', w.stalled ? 1 : 2, w.since, nrow({ key: `why:${x.task}`, chip: w.stalled ? 'Stalled' : 'Stopped', tone: w.stalled ? 'bad' : '', title: x.title, at: w.since, job: x.task, chipAttrs: { 'data-why-chip': w.code },
      card: whyBanner(w, x.task), meta: `${x.task} · ${w.reason}`, actions: w.nextAction ? [whyButton(x.task, w.nextAction, true)] : [] }));
  }
  // failures that wait for a person (owner 2026-12-28, were the Failures tab): a row each, the fix card's buttons on it
  for (const it of ib.failures || []) need('failures', it.need === 'fix-ready' || it.need === 'same-cause' ? 1 : 2, (it.failure && it.failure.updated) || (it.fix && it.fix.at), failureNeedRow(it), 1, { kind: it.need });
  for (const b of ib.blocked) {
    // blocked before its plan: listed once, as Needs a playbook with its choice card (above); with a fix that waits for
    // a person: once, as that failure's row
    if ((ib.needsPlaybook || []).some((c) => c.task === b.task) || (ib.failures || []).some((c) => c.task === b.task)) continue;
    const card = blockedCard(b, pick);
    need('blocked', 1, b.since, nrow({ key: `blocked:${b.task}/${b.step}`, chip: 'Blocked', tone: 'bad', title: b.title, at: b.since, card, job: b.task,
      meta: `${b.task} · ${(b.budget ? b.reason : b.step || b.reason) || 'blocked'}${b.cause ? `: ${b.cause}` : ''}`, actions: b.retry ? [] : [h('a', { class: 'btn small', href: `#task/${encodeURIComponent(b.task)}` }, 'Open task')], move: b.retry ? '[data-retry-step], [data-raise-budget]' : null }));
  }

  // To send (SPEC §7.2): every message core would write outside waits here for a person; the Slack asks with their drafts too
  // each one is a decision (owner 2026-12-20): a card of its own in Needs you; nothing goes out before Send
  for (const d of ib.outbox || []) need('outbox', 2, d.created, nrow({ key: `outbox:${d.id}`, chip: OUTBOX_KIND[d.kind] || 'To send', title: d.title || d.text.split('\n')[0], at: d.created, card: outboxCard(d, { pick }), move: '[data-outbox-send]', job: d.task || null,
    meta: [targetTag(d), ` ${d.where.label}`] }));
  for (const a of ib.asks) {
    // a Slack ask's prepared reply: the same card as every other message to send (the ask itself above it, for context)
    const d = a.draft;
    const text = askUndo.has(a.id) ? askUndo.get(a.id) : d ? d.text : '';
    const send = h('button', { class: 'btn pri', 'data-ask-send': a.id }, 'Send');
    const regen = h('button', { class: 'btn', 'data-ask-regen': a.id }, 'Regenerate');
    const notOurs = h('button', { class: 'btn', 'data-ask-not-ours': a.id, title: 'close the ask without a reply' }, 'Not ours');
    const body = h('div', { class: 'rc-body' }, text ? sendPreview(text, 'slack') : h('div', { class: 'muted' }, 'No reply prepared (reply mode manual): Regenerate writes one.'));
    if (!text) send.disabled = true;
    send.addEventListener('click', () => act(send, async () => { await api('POST', `/api/asks/${a.id}/send`, { text }); askUndo.delete(a.id); }, 'reply posted in the thread'));
    regen.addEventListener('click', () => {
      regen.disabled = send.disabled = notOurs.disabled = true;
      regen.textContent = 'Writing…';
      body.setAttribute('data-busy', '');
      const before = text;
      api('POST', `/api/asks/${a.id}/regenerate`, {}).then(() => {
        askUndo.delete(a.id);
        toast('Written again', before ? () => { askUndo.set(a.id, before); refresh(); } : undefined);
        refresh();
      }, (e) => { regen.disabled = notOurs.disabled = false; send.disabled = !text; regen.textContent = 'Regenerate'; body.removeAttribute('data-busy'); failed(e); });
    });
    notOurs.addEventListener('click', () => act(notOurs, () => api('POST', `/api/asks/${a.id}/not-ours`, {}), 'closed as not ours'));
    const ctx = `ask:${a.id}`;
    const card = h('div', { ...pick(ctx), class: `card rcard${inboxSel === ctx ? ' sel' : ''}`, 'data-ask': a.id },
      h('div', { class: 'hd', style: 'align-items:center' }, h('span', { class: 'tgt', 'data-target': 'slack' }, ico(TARGET_ICON.slack, 13), 'Slack'), a.link ? h('a', { href: a.link, target: '_blank', rel: 'noopener noreferrer' }, 'reply in the thread') : h('span', { class: 'key' }, 'reply in the thread'), chatDot(ctx)),
      h('q', { class: 'rc-asked' }, a.text),
      body,
      d && d.ticket ? h('details', { class: 'small' }, h('summary', {}, 'Ticket draft'), h('b', {}, d.ticket.title), h('pre', {}, d.ticket.body)) : null,
      h('div', { class: 'row rc-act' }, send, regen, notOurs));
    need('outbox', 2, a.created, nrow({ key: `ask:${a.id}`, chip: 'Slack ask', title: a.text.split('\n')[0], at: a.created, card,
      meta: `${a.groups.length ? `@${a.groups.join(', @')}` : 'to the team'} · ${many(a.messages, 'message')}`, actions: [h('button', { class: 'btn pri small', 'data-row-open': '' }, 'Reply')] }));
  }

  // the Slack asks answered by themselves, to review: folded, one row with the newest one and how many wait for a review
  if (ib.answeredAutomatically.length || kAutoLine) {
    const aa = ib.answeredAutomatically, last = aa.length ? aa.reduce((x, y) => ((y.reply.at || 0) > (x.reply.at || 0) ? y : x)) : null, toReview = aa.filter((a) => !a.reply.review).length;
    const kn = kAutoLine ? ib.knowledgeAuto.n || 0 : 0;
    rest.push(foldHead('answered-auto', `Answered automatically (${aa.length + kn})`, [kn ? `${many(kn, 'knowledge item')} accepted · ` : '', toReview ? `${toReview} to review · ` : '', last ? foldPreview(last.text, last.reply.at) : ''].join(''),
      { 'data-tone': 'teal', 'data-blk': 'answered-automatically' }));
    if (kAutoLine) rest.push(kAutoLine);
  }
  for (const a of ib.answeredAutomatically) {
    const r = a.reply;
    const ta = h('textarea', { 'aria-label': 'corrected reply' });
    ta.value = r.text;
    const good = h('button', { class: 'btn' }, 'Good');
    const fix = h('button', { class: 'btn' }, 'Correct');
    const del = h('button', { class: 'btn bad' }, 'Delete');
    good.addEventListener('click', () => act(good, () => api('POST', `/api/asks/${a.id}/review`, { verdict: 'good' }), 'marked good'));
    fix.addEventListener('click', () => act(fix, () => api('POST', `/api/asks/${a.id}/review`, { verdict: 'corrected', text: ta.value }), 'message corrected'));
    del.addEventListener('click', () => act(del, () => api('POST', `/api/asks/${a.id}/review`, { verdict: 'deleted' }), 'message deleted'));
    rest.push(h('div', { class: 'card' },
      h('div', { class: 'hd' }, h('span', { class: 'ti' }, 'Asked'), h('span', { class: 'muted' }, ago(r.at)), r.review ? h('span', { class: `pill ${r.review.verdict === 'deleted' ? 'bad' : 'ok'}` }, `${r.review.verdict} by ${r.review.by}`) : h('span', { class: 'pill you' }, 'to review')),
      h('pre', {}, a.text),
      r.review && r.review.verdict === 'deleted' ? null : h('div', {}, h('div', { class: 'row' }, ta), h('div', { class: 'row' }, good, fix, del))));
  }

  // what dop fixed by itself (SPEC §5.10.22): folded beside Answered automatically, each with what it did; never counted
  if ((ib.failuresFixed || []).length) {
    const fx = ib.failuresFixed, last = fx.reduce((x, y) => ((y.fix.at || 0) > (x.fix.at || 0) ? y : x));
    const done = fx.filter((x) => x.resolved).length;
    rest.push(foldHead('fixed-auto', `Fixed automatically (${fx.length})`, [done ? `${done} done · ` : '', foldPreview(last.title, last.fix.at)].join(''),
      { 'data-tone': 'teal', 'data-blk': 'fixed-automatically' }), ...fx.map(fixedAutoRow));
  }
  // the order of Needs you (core needs-order.ts, owner 2026-12-29): Approve, then Answer, then the rest, the knowledge
  // questions last; within a group production first, then urgency, then the oldest; a stable sort
  sortNeedRows(ib, top);
  // a task's rows and its knowledge in one card where its first row stood; a task with only knowledge and the rest: the line below (leftLine)
  if (ib.knowledgeDesk && window.dopDesk) top.splice(0, top.length, ...window.dopDesk.inboxRows(ib, top));
  // while production is red its row is pinned on top of Needs you (SPEC §11.6)
  // the fleet's findings are on the Findings tab (owner 2026-12-29; a block here until then): never a thing that needs you
  const decided = await decidedFold(ib);
  // knowledge alone never sits in Needs you (owner 2026-12-30): the tasks with only knowledge left and what has no task, one quiet line under it
  const kLeft = ib.knowledgeDesk && window.dopDesk && window.dopDesk.leftLine ? window.dopDesk.leftLine() : null;
  await mountInbox(fl, ch, [...out(), needsList(prodRed() ? [{ sec: 'prod', rank: -1, at: 0, el: prodNeedRow(), n: 1 }, ...top] : top), ...(kLeft ? [kLeft] : []), ...ghostEls, ...rest, decided]);
  if (jumpNeed) { jumpNeed = false; goNeed(); }
  else if (jumpDecided) { jumpDecided = false; const f = document.querySelector('main [data-decided-fold]'); if (f) { f.open = true; showNeed(f); } }
  // #inbox/config: straight to the settings changes that wait for approval, the first one open
  else if (arg === 'config') { const c = document.querySelector('[data-needs-top] [data-sec=config]'); if (c) { if (c.expand) c.expand(true); showNeed(c); } }
  inboxSearchAfter();
}
function answeredCard(a) {
  return h('div', { class: 'card tqcard', 'data-question-answered': a.id },
    h('div', { class: 'hd' }, h('span', { class: 'vb' }, a.kind === 'preflight' ? 'Before I start' : 'Question'), a.task ? h('a', { class: 'key', href: `#task/${encodeURIComponent(a.task)}` }, a.task) : null,
      h('span', { class: 'muted' }, `answered by ${a.answeredBy} ${ago(a.answeredAt)}`)), answeredBody(a));
}
/**
 * The knowledge group of Needs you (owner 2026-12-29, «быстрее нажимать … Accept All Recommended»): its header (how
 * many questions, Accept all recommended (N) in one click with Undo, the auto mode's switch "Auto-accept recommended",
 * the full list of dop's suggestions to pick from) and the first questions as rows, each with Accept and Reject; a
 * recommended one says why on hover. Core decides what is recommended (knowledge-accept.ts recommendedWhy).
 */
const KQ_KIND = { item: 'Fact', duplicate: 'Duplicate', conflict: 'Conflict', batch: 'Facts' };
function knowledgeNeedRows(ib) {
  const kn = ib.knowledgeNeeds;
  const rec = kn.recommended || { n: 0, items: [], min: 0.8 };
  const auto = kn.auto || { on: false };
  const done = () => { if (window.dopAuto && window.dopAuto.forget) window.dopAuto.forget(); refresh(); };
  const undoBatch = (batch) => async () => { try { await api('POST', '/api/knowledge/quick/undo', { batch }); toast('Undone: it waits again'); } catch (e) { toast(e.message); } done(); };
  const minPct = Math.round((rec.min || 0.8) * 100);
  const recTitle = `One click: accept the ${rec.n === 1 ? 'one' : rec.n} dop is surest of: a learned fact, node or link, at least ${minPct}% sure, no possible duplicate, nothing a person wrote, no second opinion against it. Undo takes the batch back.`;
  const all = rec.n ? h('button', { type: 'button', class: 'btn pri small', 'data-kn-accept-rec': String(rec.n), title: recTitle }, `Accept all recommended (${rec.n})`) : null;
  if (all) all.addEventListener('click', async () => {
    all.disabled = true;
    try {
      const b = await api('POST', '/api/knowledge/quick/accept-all', { items: rec.items.map((x) => ({ id: x.id, stamp: x.stamp })) });
      toast(`Accepted ${many(b.decisions.length, 'recommended item')}${b.skipped.length ? `, ${b.skipped.length} skipped (changed since)` : ''}`, b.decisions.length ? undoBatch(b.id) : undefined);
      done();
    } catch (e) { all.disabled = false; toast(e.message); }
  });
  // the auto mode: a person's switch (the server refuses a token); on, what is recommended is accepted at once
  const sw = h('input', { type: 'checkbox', 'data-kn-auto': auto.on ? 'on' : 'off', ...(auto.on ? { checked: '' } : {}), 'aria-label': 'Auto-accept recommended knowledge' });
  sw.addEventListener('change', async () => {
    sw.disabled = true;
    try {
      await api('POST', '/api/knowledge/quick/policy', { recommended: sw.checked });
      toast(sw.checked ? 'Auto-accept recommended: on — what is recommended is accepted at once, under Answered automatically with Undo' : 'Auto-accept recommended: off');
      done();
    } catch (e) { sw.checked = !sw.checked; sw.disabled = false; toast(e.message); }
  });
  const autoTitle = auto.on ? `On, switched on by ${auto.by}${auto.at ? ` ${ago(auto.at)}` : ''}: ${auto.today} of ${auto.perDay} accepted in the last 24 hours. The rest still wait for you. Settings → Knowledge has the daily cap.`
    : 'Off: when on, every recommended one is accepted at once as your answer (at most the daily cap a day; the kill switch and dry-run stop it). Each batch is under Answered automatically with Undo.';
  const autoEl = h('label', { class: 'kn-auto', title: autoTitle, 'data-kn-auto-label': '' }, sw, h('span', {}, 'Auto-accept recommended'),
    auto.on && auto.blocked ? h('span', { class: 'muted small', 'data-kn-auto-blocked': '' }, ` · paused: ${auto.blocked}`) : null);
  const pickAll = window.dopAuto && window.dopAuto.acceptAll ? h('button', { type: 'button', class: 'btn ghost small', 'data-inbox-accept-all': '', title: 'Everything dop suggests (merges, conflicts, drops too): a list to untick from, then confirm once', onclick: (e) => window.dopAuto.acceptAll(e.currentTarget) }, 'All suggestions…') : null;
  const head = nrow({ key: 'knowledge', chip: 'Knowledge', title: h('a', { class: 'qinbox', href: '#knowledge/review', 'data-inbox-knowledge': ib.knowledgeQuick }, `${ib.knowledgeQuick} quick question${ib.knowledgeQuick === 1 ? '' : 's'}`),
    meta: rec.n ? `${rec.n} recommended` : 'what dop learned, to confirm', actions: [all, pickAll, autoEl], attrs: { 'data-kn-head': '' } });
  const row = (q) => {
    const send = (btn, a, verb) => async () => {
      btn.disabled = true;
      try {
        const r = await api('POST', '/api/knowledge/quick/answer', { id: q.id, answer: a.answer, stamp: q.stamp });
        toast(`${verb}: ${a.label}`, r && r.batch ? undoBatch(r.batch) : undefined);
        done();
      } catch (e) { btn.disabled = false; toast(e.message); }
    };
    const ok = q.accept ? h('button', { type: 'button', class: `btn ${q.recommended ? 'pri' : ''} small`, 'data-kq-accept': q.id, title: q.accept.label }, 'Accept') : null;
    const no = q.reject ? h('button', { type: 'button', class: 'btn small', 'data-kq-reject': q.id, title: q.reject.label }, 'Reject') : null;
    if (ok) ok.addEventListener('click', send(ok, q.accept, 'Accepted'));
    if (no) no.addEventListener('click', send(no, q.reject, 'Rejected'));
    // a question that needs a person's words (fill in a blank) or a pick among several: it opens on To review
    const open = !ok ? h('a', { class: 'btn small', href: '#knowledge/review', 'data-kq-open': q.id }, 'Open →') : null;
    const badge = q.recommended ? h('span', { class: 'pill ok kq-rec', 'data-kq-rec': q.id, title: `Recommended: ${q.recommended}` }, 'recommended') : null;
    const sure = q.confidence !== null && q.confidence !== undefined ? `${Math.round(q.confidence * 100)}% sure` : '';
    const sugg = !q.recommended && q.suggests && q.suggests.action === 'reject' ? 'dop suggests: drop it' : '';
    const said = [sure, sugg, q.source ? q.source.label : ''].filter(Boolean).join(' · ');
    return nrow({ key: `kq:${q.id}`, chip: KQ_KIND[q.kind] || 'Knowledge', title: q.question,
      meta: badge ? [badge, said ? ` ${said}` : ''] : said, actions: [ok, no, open],
      attrs: { 'data-kq': q.id, 'data-kq-kind': q.kind, ...(q.recommended ? { 'data-kq-recommended': '' } : {}), title: q.recommended ? `Recommended: ${q.recommended}` : q.why || '' } });
  };
  const more = kn.more ? h('div', { class: 'nrow nmore', role: 'listitem', 'data-kn-more': String(kn.more) }, h('a', { href: '#knowledge/review' }, `${kn.more} more on Knowledge → To review →`)) : null;
  return [head, ...kn.rows.map(row), more].filter(Boolean);
}
/** The Needs you tab: one compact row per thing that waits, in their order, or one quiet line when nothing waits. */
function needsList(top) {
  const n = top.reduce((a, x) => a + x.n, 0);
  if (!top.length) return h('p', { class: 'muted needs-none', 'data-needs-top': '', 'data-n': '0' }, 'Nothing needs you');
  return h('div', { class: 'nlist', role: 'list', 'aria-label': `Needs you (${n})`, 'data-needs-top': '', 'data-n': String(n) }, top.map((x) => x.el));
}
/** An approval of a step: what it does, the change, Approve and Reject (Needs you, and the job's session). */
function approvalCard(a, pick) {
  const ok = h('button', { class: 'btn pri', 'data-approve': `${a.task}/${a.step}` }, 'Approve');
  ok.addEventListener('click', () => act(ok, async () => { await api('POST', `/api/tasks/${encodeURIComponent(a.task)}/approve`, { step: a.step }); justApproved.set(`${a.task}/${a.step}`, { task: a.task, step: a.step, title: a.title, at: Date.now() }); }, `${a.task}/${a.step} approved`));
  const ctx = `task:${a.task}`;
  return h('div', { ...pick(ctx), class: `card it acard${inboxSel === ctx ? ' sel' : ''}` },
    h('div', { class: 'hd', style: 'align-items:center' }, tierEnv(a.tier, a.env), h('span', { class: 'vb' }, `Approve the step “${a.step}”`), chatDot(ctx), a.since ? waitedFor(a.since) : null),
    h('span', { class: 'ti' }, a.title),
    h('div', { class: 'ameta' }, h('a', { class: 'key', href: `#task/${encodeURIComponent(a.task)}` }, a.task), a.env ? ` · ${a.env}` : '', a.requester ? ` · asked by ${a.requester}` : ''),
    a.does ? h('div', { class: 'adoes' }, a.does) : null,
    a.change ? h('pre', { 'data-change': a.change.action }, a.change.diff.join('\n')) : null,
    a.change && a.requester ? h('div', { class: 'muted' }, `proposed by ${a.requester}${a.tier === 'W1' && !twoPersonOff() ? ', who cannot approve it' : ''}`) : null,
    anyoneYou() && a.fourEyes && a.requester === me.name ? selfNote() : null,
    decideRow(ok, (comment) => api('POST', `/api/tasks/${encodeURIComponent(a.task)}/reject`, { step: a.step, comment }), `${a.task}/${a.step} rejected`, `${a.task} ${a.step}`),
    !anyoneYou() && soloYou() && a.fourEyes && a.requester === me.name ? soloApprove(a.step, (confirm) => api('POST', `/api/tasks/${encodeURIComponent(a.task)}/approve`, { step: a.step, solo: true, confirm }), `${a.task}/${a.step} self-approved (solo owner)`) : null);
}
/** A blocked job: why, the fix, Retry or Plan again (Needs you, and the job's session). */
function blockedCard(b, pick) {
  // the budget cut it between two steps (CHAT-1): Retry goes on from the next step; while the budget is still spent the
  // button is off and the card says why, with the way to Spend
  const bud = b.budget || null;
  const retry = h('button', { class: 'btn pri', 'data-retry-step': b.task, ...(bud && bud.stops ? { disabled: true, title: `${cap(bud.stops)}: raise it in Spend, or wait for tomorrow's budget` } : {}) }, bud ? 'Retry' : 'Retry step');
  retry.addEventListener('click', () => act(retry, () => api('POST', `/api/tasks/${encodeURIComponent(b.task)}/retry`, b.step ? { step: b.step } : {}), b.step ? `${b.task}: retrying ${b.step}` : `${b.task}: retrying`));
  // its own task budget spent: a person adds $N for this task only (task-budget.ts), then Retry goes on
  const raise = bud && bud.stops && /^task budget/.test(bud.stops) ? raiseBudgetButton(b.task, bud, 'inbox') : null;
  const budLine = bud ? h('div', { class: 'fix', 'data-budget-block': bud.stops ? 'spent' : 'free' },
    bud.stops ? `${cap(bud.stops)} still, so Retry is off: raise the budget in ` : `The budget was spent when it stopped; there is budget again now. Retry goes on${b.step ? ` from step “${b.step}”` : ''}. Budgets: `,
    h('a', { href: bud.href || `${BUDGETS_HASH}/tasks`, 'data-budget-link': '' }, 'Settings → Budgets'), bud.stops ? ', or wait for tomorrow\'s budget.' : '.') : null;
  const replan = b.replan ? replanButton(b.task, b.step) : null;
  const ctx = `task:${b.task}`;
  return h('div', { ...pick(ctx), class: `card it${inboxSel === ctx ? ' sel' : ''}`, style: '--e:var(--bad)' },
    h('div', { class: 'hd', style: 'align-items:center' }, badge('devops'), h('a', { class: 'key', href: `#task/${encodeURIComponent(b.task)}` }, b.task), b.cause ? h('span', { class: 'pill bad' }, `${b.step}: ${b.cause} (${b.system})`) : h('span', { class: 'pill bad' }, b.outcome ? `${b.step}: ${b.outcome}` : b.replan ? `${b.step}: its plan is gone or changed` : b.reason), chatDot(ctx)),
    h('span', { class: 'ti' }, b.title), b.since ? h('div', { class: 'why' }, `blocked ${lasted(b.since)}`) : null,
    b.fix ? h('div', { class: 'fix' }, b.fix) : null,
    b.outcome ? h('div', { class: 'fix', 'data-outcome': b.outcome }, b.reason) : null,
    b.source ? h('div', { class: 'fix' }, 'Not an error: it continues by itself when ', h('a', { href: '#settings' }, `${b.source} is on again`), '.') : null,
    budLine,
    b.retry ? h('div', { class: 'row' }, retry, raise, h('span', { class: 'muted' }, bud ? (bud.stops ? 'once the budget allows it' : `goes on${b.step ? ` from ${b.step}` : ''}`) : 'after the fix')) : null,
    replan ? h('div', { class: 'fix', 'data-replan': b.step }, b.reason) : null,
    replan ? h('div', { class: 'row' }, replan, h('span', { class: 'muted' }, `core plans “${b.replan}” again; “${b.step}” then waits for a new approval`)) : null);
}
/** "waiting for you 40 min; the rest takes ~8 min after you answer" on a row of Needs you that belongs to a task. */
function needEta(job) {
  const e = job ? taskEtas.get(job) : null;
  if (!e || e.actual || e.waiting === null || e.waiting === undefined || !e.remaining) return null;
  return h('div', { class: 'neta', 'data-need-eta': job, title: etaTip(e) }, `waiting for you ${durBare(e.waiting)}; the rest takes ${etaDur(e.remaining.p50)} after you answer`);
}
/** Rows of Needs you that are open (their details shown), kept across live redraws. */
const needOpen = new Set();
/**
 * One row of Needs you (owner 2026-12-21): a kind chip, the title, who and where, the age, the main buttons inline;
 * a click on the row (or its chevron) opens the full card below it (the diff, the text, every other button).
 * `move`: a selector of the card's own main buttons (Approve and Reject, Send, Retry), moved into the row so they work
 * as they do on the card; `reject`: the card's comment box, focused by a Reject in the row (those cards need a comment).
 */
function nrow(o) {
  // o.lazy: the card is made when the row first opens (a row of Jobs: its card is not in the page twice until asked for)
  const det = o.card || o.lazy ? h('div', { class: 'ndet', hidden: true }, o.card || null) : null;
  const moved = o.card && o.move ? [...o.card.querySelectorAll(o.move)] : [];
  const tog = det ? h('button', { type: 'button', class: 'ntog', 'aria-expanded': 'false', title: 'Details', 'aria-label': 'Details' }, ico('M4 6l4 4 4-4', 14)) : null;
  const rej = o.reject && moved.some((x) => !x.hasAttribute('data-solo-approve')) ? h('button', { type: 'button', class: 'btn bad small', 'data-row-reject': '' }, 'Reject') : null;
  // a row that belongs to a job clicks through to it (owner 2026-12-22)
  const title = o.job ? h('a', { class: 'nti', href: jobHref(o.job), 'data-job-link': o.job, title: `Open the task ${o.job}` }, o.title) : h('span', { class: 'nti' }, o.title);
  if (typeof o.title === 'string') title.title = o.title;
  const row = h('div', { class: `nrow${o.on ? ' on' : ''}`, role: 'listitem', 'data-key': o.key, ...(o.go ? { tabindex: '-1' } : {}), ...(o.attrs || {}) },
    h('div', { class: 'nline' },
      h('span', { class: `nkind${o.tone ? ` ${o.tone}` : ''}`, ...(o.chipAttrs || {}) }, o.chip),
      o.lead || null,
      title,
      o.meta ? h('span', { class: 'nmeta' }, o.meta) : null,
      o.at ? h('span', { class: 'nage', title: o.ageTitle || `waiting ${lasted(o.at)}`, 'data-waiting': '' }, shortAgo(o.at)) : null,
      h('span', { class: 'nact' }, moved, rej, o.actions || []),
      tog),
    needEta(o.job), o.below || null, det);
  const set = (on) => {
    if (!det) return;
    if (on && o.lazy && !det.childElementCount) det.append(o.lazy());
    det.hidden = !on; tog.setAttribute('aria-expanded', String(on)); row.classList.toggle('open', on);
    if (on) needOpen.add(o.key); else needOpen.delete(o.key);
  };
  row.expand = set;
  // a row of Jobs (o.go): a click on the line opens the job's session, Enter too once j/k is on it; ⌄ unfolds the card
  if (det || o.go) {
    (o.go ? row : row.firstChild).addEventListener('click', (e) => {
      if (o.go && det && det.contains(e.target)) return;
      const b = det && e.target.closest('[data-row-open],[data-row-reject],[data-reject]');
      if (b) {
        set(true);
        if (b.hasAttribute('data-row-reject')) { const c = det.querySelector(o.reject); if (c) c.focus(); }
        return;
      }
      if (e.target.closest('a,button,input,textarea,select,label') || String(getSelection() || '')) return;
      if (o.go) { location.hash = o.go; return; }
      set(det.hidden);
    });
  }
  if (o.go) row.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === row) { e.preventDefault(); location.hash = o.go; } });
  if (det) {
    tog.addEventListener('click', (e) => { e.stopPropagation(); set(det.hidden); });
    if (needOpen.has(o.key)) set(true);
  }
  return row;
}
async function mountInbox(fl, ch, out, o = {}) {
  let first = false;
  // made anew for an old #chat/<id> link too, even when the column is there already
  if (!sideChat || sideChat.key !== 'inbox' || chatWant) {
    const want = chatWant;
    chatWant = null;
    if (want) inboxSel = null;
    sideChat = { key: 'inbox', panel: chatPanel(ch, { mode: 'side', ...(want ? { id: want } : (o.jobCtx || inboxSel) ? { context: o.jobCtx || inboxSel } : {}), onOpen: (ctx) => { inboxSel = ctx; markSel(); }, notes: (ctx) => jobNotes.get(ctx) || null }) };
    if (o.jobCtx) { jobChatCtx = o.jobCtx; inboxSel = o.jobCtx; }
    first = true;
  }
  const sc = sideChat.panel;
  // the control panel spans the items and the right column; the chat (when beside the page) keeps its full height
  const head = out.length && out[0] instanceof Element && (out[0].classList.contains('ijhead') || out[0].classList.contains('ctl')) ? out.shift() : null;
  // a click on an item (not on its buttons, links or fields) opens its chat; again: back to the list
  const talk = (e) => {
    if (e.target.closest('a,button,input,textarea,select,summary,label') || String(getSelection() || '')) return;
    const it = e.target.closest('[data-ctx]');
    if (!it) return;
    if (inboxSel === it.dataset.ctx) { sc.showList(); return; }
    inboxSel = it.dataset.ctx;
    markSel();
    sc.openContext(inboxSel);
    sc.open(true);
  };
  const items = h('div', { class: 'items', onclick: talk }, blocks(out));
  // the Inbox's search filters the page before it goes in: Back's scroll lands where it was on the filtered page
  inboxSearchRun(items);
  // what needs you first, above the numbers; the sources and the running jobs live on Sources (owner 2026-12-20)
  // a phone: the chat opens from a button in the header row as a full-screen sheet (the header row is hidden wider)
  const sheet = h('button', { class: 'btn small', 'data-chat-sheet': '', 'aria-label': 'Open the chat', onclick: () => sc.open(true) }, ico(ICON.chat, 15), 'Chat');
  if (chatSheetOnce) { chatSheetOnce = false; if (innerWidth <= 1100) requestAnimationFrame(() => sc.open(true)); }
  if (sc.badge) sc.badge(sheet);
  await keepChat(sc, first, () => [h('h1', { class: 'sr' }, 'Inbox'), h('div', { class: 'ibx-hd' }, sheet), h('div', { class: 'desk withchat norail' }, head, items, sc.el, sc.toggle)]);
  // Jobs: the chat column shows the picked job's conversation (once per pick: a draft, the general list stay); off
  // Jobs (Needs you) the general chat comes back
  if (o.jobCtx && jobChatCtx !== o.jobCtx && !first) { jobChatCtx = o.jobCtx; inboxSel = o.jobCtx; sc.openContext(o.jobCtx); }
  else if (!o.jobCtx && jobChatCtx) { if (inboxSel === jobChatCtx) { inboxSel = null; sc.showList(); } jobChatCtx = null; }
  if (sc.notes) sc.notes();
  { const l = document.querySelector('main [data-jobs-list]'); if (l && jobsListTop) l.scrollTop = jobsListTop; }
}
/** Steps approved in this browser in the last 90 s (task/step -> what and when), shown as "Just approved". */
const justApproved = new Map();
const STEP_WORD = { pending: 'not started', 'awaiting-approval': 'waits for approval', running: 'running', waiting: 'waiting on a check', done: 'done', failed: 'failed', skipped: 'skipped' };
const STEP_CLS = { done: 'd', running: 'r', waiting: 'r', failed: 'x', 'awaiting-approval': 'w' };
/** The "Just approved" cards on screen (task/step -> { el, list, sig }): one node per approval for its 90 s. */
const approvedEls = new Map();
/** One line of the sequence; a line drawn once does not fade in again when the page around it is drawn anew. */
const aseqLine = (cls, state, ...kids) => {
  const li = h('li', { class: cls, 'data-step-state': state }, h('i', { 'aria-hidden': 'true' }), h('span', {}, ...kids));
  li.addEventListener('animationend', () => li.setAttribute('data-shown', ''), { once: true });
  return li;
};
/** The lines of the sequence from the task as read now: [class, state, text parts]. */
function approvedLines(x, v) {
  const order = v.plan ? v.plan.steps.map((st) => st.id) : [];
  const states = Object.fromEntries((v.steps || []).map((st) => [st.step, st.state]));
  const from = Math.max(0, order.indexOf(x.step));
  const out = order.slice(from, from + 4).map((id) => { const st = states[id] || 'pending'; return [STEP_CLS[st] || '', st, id, ` ${STEP_WORD[st] || st}`]; });
  out.push([v.task.state === 'Done' ? 'd' : ['Blocked', 'Failed'].includes(v.task.state) ? 'x' : '', `task:${v.task.state}`, null, `the task: ${v.task.state}`]);
  return out;
}
/**
 * A step approved here a moment ago: the approval, then the steps from it on with their states as the task holds them
 * now (read from the server, redrawn with every event), then the task's own state. Nothing is shown that did not happen.
 * The same node for the whole 90 s (owner 2026-12-31: the card blinked on every event): each redraw of the Inbox moves it
 * into the new page, reads the task again and patches only the lines that changed; a line already shown stays still.
 */
function approvedCard(x) {
  const key = `${x.task}/${x.step}`;
  const enc = encodeURIComponent(x.task);
  let c = approvedEls.get(key);
  if (!c) {
    const first = aseqLine('d', 'approved', `Approved by you at ${hm(x.at)}`);
    const list = h('ol', { class: 'aseq', 'data-approved-steps': '' }, first);
    const el = h('div', { class: 'card it approved', 'data-approved': key, role: 'status' },
      h('div', { class: 'hd' }, h('span', { class: 'pill ok' }, 'approved'), h('span', { class: 'vb' }, `the step “${x.step}”`)),
      h('span', { class: 'ti' }, x.title),
      h('div', { class: 'ameta' }, h('a', { class: 'key', href: `#task/${enc}` }, x.task), ' · what core did since, as the task records it'),
      list);
    c = { el, list, sig: '', seq: 0, applied: 0 };
    approvedEls.set(key, c);
  }
  const me = c;
  const n = ++me.seq;
  api('GET', `/api/tasks/${enc}`).then((v) => {
    if (n < me.applied) return; // a newer read is on screen already
    me.applied = n;
    const lines = approvedLines(x, v);
    const sig = JSON.stringify(lines);
    if (sig === me.sig) return; // nothing changed: nothing is touched
    me.sig = sig;
    const have = [...me.list.children].slice(1);
    lines.forEach(([cls, st, id, text], i) => {
      const li = have[i];
      if (li && li.getAttribute('data-step-state') === st && li.textContent === `${id || ''}${text}`) return;
      const parts = id ? [h('code', {}, id), text] : [text];
      if (!li) { me.list.append(aseqLine(cls, st, ...parts)); return; }
      // the same line, its state changed: patched in place (the node stays, it does not fade in again)
      li.className = cls;
      li.setAttribute('data-step-state', st);
      li.lastElementChild.replaceChildren(...parts);
    });
    for (const li of have.slice(lines.length)) li.remove();
  }).catch(() => { if (!me.sig) { me.sig = 'none'; me.list.append(aseqLine('', 'none', 'its steps show on the task page')); } });
  return me.el;
}
/** A finding's links into the monitoring, and "Check now": the number at once, read-only. */
function findingMetrics(f) {
  if (!f.metrics || !f.metrics.length) return null;
  const out = h('div', { 'data-check-out': '' });
  const first = f.metrics[0];
  const check = h('button', { class: 'btn', 'data-check-now': f.id, title: `PromQL: ${first.query}` }, 'Check now');
  check.addEventListener('click', () => monAsk(check, out, { connection: first.connection, kind: 'range', query: first.query, start: '1h' }));
  return h('div', { class: 'row', 'data-finding-metrics': f.id }, h('span', { class: 'muted small' }, 'Metrics:'),
    f.metrics.map((m) => h('a', { href: m.url, target: '_blank', rel: 'noopener noreferrer', class: 'small', title: m.query }, `${m.label} (${m.connection})`)), check, out);
}
/** A row of Why tasks fail as the boxes of Select take it (a task: key, title, state, closed). */
const failTask = (item) => ({ key: item.task, title: item.title, state: item.state, closed: item.closed || null });
/** The failures ticked on Why tasks fail (Close… or Dismiss fixes together): kept through the live redraws. */
const failSel = new Map();
/** One row of Why tasks fail: the task, the cause, the fix card; it talks about the task in the chat beside it. */
function failureRow(item) {
  const f = item.failure;
  const t = failTask(item);
  return h('div', { class: 'card it failrow', 'data-fail-item': item.task, 'data-ctx': `task:${item.task}`, ...(item.open ? { 'data-open': '' } : {}), ...(item.closed ? { 'data-fail-closed': item.closed.reason } : {}) },
    h('div', { class: 'hd' }, closable(t) ? taskSelBox(t, failSel) : null, h('a', { class: 'key', href: `#task/${encodeURIComponent(item.task)}` }, item.task), f ? failChip(f.category) : null, pill(item.state),
      h('span', { class: 'muted small', style: 'margin-left:auto' }, ago((f && f.updated) || (item.fix && item.fix.at) || Date.now()))),
    h('div', { class: 'ti', style: 'margin-top:4px' }, item.title),
    f ? h('p', { class: 'muted', style: 'margin:4px 0', 'data-fail-why': '' }, f.why) : null,
    item.stoppedBy && !item.closed ? h('p', { class: 'muted small', style: 'margin:0 0 4px', 'data-fail-stopped': item.stoppedBy }, `Resolved: stopped by ${item.stoppedBy}${f && f.ended && f.ended.reason && f.ended.reason !== 'stopped' ? ` (${f.ended.reason})` : ''}`) : null,
    item.closed ? h('p', { style: 'margin:0' }, closedLineEl(t)) : item.stoppedBy && !(item.fix && ['proposed', 'drafted'].includes(item.fix.status)) ? null : fixCard(item, { investigate: true }) || (f ? h('div', { class: 'fix' }, h('b', {}, 'Fix: '), f.fix.text, f.fix.href ? [' ', h('a', { href: f.fix.href }, arrowed(f.fix.where))] : null) : null));
}
/**
 * The task rows of Why tasks fail (SPEC §5.10.22; owner 2026-12-28 moved them from the Inbox's Failures tab to Jobs):
 * the failed and blocked tasks grouped by cause, each with the fix dop prepared and where it stands; the resolved ones
 * and those older than a week fold below. #tasks/failures/<key> opens at one of them.
 */
function failuresTab(a0, focus, drawnAt, filt) {
  if (!a0) return { body: [h('div', { class: 'empty', 'data-failures': 'error' }, 'The failures could not be read now.')], after: () => {} };
  // the cause chips above (whyFailFilt): only those causes, only the open ones; Select all then takes this set
  const on = !!filt && (filt.causes.length > 0 || filt.open);
  const a = on ? { ...a0, items: a0.items.filter((x) => (!filt.causes.length || filt.causes.includes(failCauseOf(x))) && (!filt.open || x.open)) } : a0;
  const auto = a.auto || {};
  const lead = h('p', { class: 'muted', 'data-fail-auto': auto.on ? 'on' : 'off' }, `Every failed or blocked task of the last ${a.days} days, by its cause, with the fix dop prepared. Safe fixes (run again with the right base ref, one retry after an infrastructure error, plan again with the notes) dop applies itself, once per task and cause; a change that grants rights or edits config waits for your approval. `,
    auto.on ? `Automatic fixes are on; the model spent $${auto.spentToday} of $${auto.usdPerDay} today.` : `Automatic fixes are off now: ${auto.why}. dop only prepares them.`);
  const open = a.items.filter((x) => x.open), old = a.items.filter((x) => x.old), done = a.items.filter((x) => x.resolved);
  const out = [h('h2', { 'data-tone': 'rose', 'data-blk': 'failures-open', 'data-failures-open': String(open.length) }, `Open (${open.length})`), lead];
  if (on) out.push(h('p', { class: 'small wffilt', 'data-wf-filtered': String(a.items.length) }, `Showing ${a.items.length} of ${many(a0.items.length, 'failure')}: `,
    h('b', {}, [filt.causes.map((c) => (FAIL_CAT[c] || [c])[0]).join(' or '), filt.open ? 'open only' : ''].filter(Boolean).join(', ')), '. ',
    h('a', { href: whyFailHash(a0.days || 30), 'data-wf-unfilter': '' }, 'Show all')));
  // Select (owner 2026-12-30): a box on each failed or blocked task, Select all of a cause on its heading; the bar closes
  // them (a reason, Undo) or dismisses their fixes, after one question with their number
  const pickable = a.items.filter((x) => closable(failTask(x)) && !x.resolved).map(failTask);
  const sync = () => { for (const c of document.querySelectorAll('main [data-tsel]')) c.checked = failSel.has(c.dataset.tsel); fb.draw(); };
  const fb = taskBulkBar(() => pickable, sync, { keys: failSel, ...(on && filt.causes.length ? { allLabel: (n) => `Select all ${n} ${filt.causes.map((c) => (FAIL_CAT[c] || [c])[0]).join(' or ')}` } : {}) });
  if (pickable.length) out.push(fb.el);
  if (!open.length) out.push(h('div', { class: 'empty', 'data-failures': '0' }, on ? (a.items.length ? 'Nothing open of these causes.' : 'No failure of these causes in this period.') : a.items.length ? 'Nothing open: every failure is fixed, dismissed or older than a week.' : `No task failed in the last ${a.days} days.`));
  for (const g of a.groups) {
    const xs = open.filter((x) => (x.failure ? x.failure.category : x.fix && x.fix.category) === g.category);
    if (!xs.length) continue;
    const gs = xs.map(failTask).filter(closable);
    const gBox = gs.length > 1 ? h('input', { type: 'checkbox', 'data-tsel-group': g.category, 'aria-label': `Select all ${gs.length} of this cause`, checked: gs.every((t) => failSel.has(t.key)) ? '' : null }) : null;
    if (gBox) gBox.addEventListener('change', () => { for (const t of gs) { if (gBox.checked) failSel.set(t.key, t); else failSel.delete(t.key); } sync(); });
    out.push(h('h3', { class: 'failgrp', 'data-fail-group': g.category }, failChip(g.category, xs.length), gBox ? h('label', { class: 'fball', style: 'margin:0 0 0 8px', title: 'Tick every task of this cause' }, gBox, h('span', {}, `Select all (${gs.length})`)) : null), ...xs.map(failureRow));
  }
  if (old.length) out.push(foldHead('failures-old', `Older than a week (${old.length})`, foldPreview(old[0].title, old[0].failure && old[0].failure.updated), { 'data-tone': 'gray', 'data-blk': 'failures-old' }), ...old.map(failureRow));
  if (done.length) out.push(foldHead('failures-resolved', `Resolved (${done.length})`, foldPreview(done[0].title, (done[0].fix && done[0].fix.at) || (done[0].failure && done[0].failure.updated)), { 'data-tone': 'teal', 'data-blk': 'failures-resolved' }), ...done.map(failureRow));
  return { body: out, after: () => {
    if (!focus) return;
    const el = document.querySelector(`main [data-fail-item="${CSS.escape(focus)}"]`);
    if (!el) return;
    const fold = el.closest('.blk[data-fold]');
    if (fold) foldOpenHere(fold.dataset.fold, el, drawnAt); else el.scrollIntoView({ block: 'center' });
    el.classList.add('sel');
  } };
}
/** What the view reads: the list with the fixes, the causes per playbook and agent, the autofix log; each may be missing. */
async function whyFailData(days, scope = whyFailScope(route().q)) {
  const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
  const sq = scope && scope.recipe ? `&playbook=${encodeURIComponent(scope.recipe)}` : scope && scope.agent ? `&agent=${encodeURIComponent(scope.agent)}` : '';
  const [list, sum, log] = await Promise.all([api('GET', `/api/failures/inbox?days=${days}`).catch(soft), api('GET', `/api/failures?days=${days}${sq}`).catch(soft), scope ? null : api('GET', `/api/failures/log?days=${days}`).catch(soft)]);
  if (list) failuresSeen = list;
  return { list, sum, log };
}
const fineUsd = (n) => `$${n > 0 && n < 0.1 ? n.toFixed(3) : n.toFixed(2)}`;
const AUTOFIX_OUTCOME = { helped: ['helped: the re-run ended done', 'ok'], 'not-helped': ['did not help', 'bad'], running: ['running', 'run'] };
/**
 * Jobs → Why tasks fail: the period (7, 30, 90 days), the causes as chips, the playbooks and agents that fail most,
 * the autofix log (what dop ran again by itself, its cost, whether it helped: the re-run ended Done), then each task
 * with its fix card (Investigate, Re-run with fix), open by cause, older and resolved folded. The rows that wait for a
 * person are in Needs you too; this is where to see why tasks fail over time.
 */
function whyFailView(all, d, wf, drawnAt) {
  const days = wf.days, scope = wf.scope || null, filt = wf.filt || { causes: [], open: false };
  const per = h('span', { class: 'jper', role: 'group', 'aria-label': 'Over the last' }, [7, 30, 90].map((n) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(n === days), 'data-wf-days': String(n),
    onclick: () => { if (n !== days) location.hash = whyFailHash(n, undefined, scope, scope ? null : filt); } }, `${n} days`)));
  const head = h('div', { class: 'jtop wftop', 'data-why-fail': String(days), 'data-jobs-view': 'failures' }, jobsViewSwitch('failures'), per);
  if (!d || !d.list) return { el: [head, h('div', { class: 'empty', 'data-failures': 'error' }, 'The failures could not be read now.')], after: () => {} };
  if (scope) return whyFailScoped(head, d, wf, drawnAt);
  const out = [head];
  // the causes of the period: one chip each, the most common first (the failed tasks, as Models counted them)
  const sum = d.sum;
  if (sum) {
    // each cause is a filter chip (owner 2026-12-30): on, the list below shows only its failures; several on: any of
    // them; again: off. The counts are every failed task of the period (as Models counted them), or with Open only on,
    // the failures still open (a stopped task is resolved, so "Stopped by a person" counts none then)
    const items = (d.list && d.list.items) || [];
    const openN = {};
    for (const x of items) if (x.open) { const c = failCauseOf(x); if (c) openN[c] = (openN[c] || 0) + 1; }
    const all = sum.categories || {};
    const counts = filt.open ? openN : all;
    const keys = [...new Set([...Object.keys(all), ...(filt.open ? Object.keys(openN) : []), ...filt.causes])];
    const cats = keys.map((c) => [c, counts[c] || 0]).sort((a, b) => b[1] - a[1] || (all[b[0]] || 0) - (all[a[0]] || 0));
    const toggle = (c) => ({ causes: filt.causes.includes(c) ? filt.causes.filter((x) => x !== c) : [...filt.causes, c], open: filt.open });
    const chip = ([c, n]) => { const on = filt.causes.includes(c); return h('a', { class: `chip${on ? ' on' : ''}`, role: 'button', href: whyFailHash(days, undefined, null, toggle(c)), 'aria-pressed': String(on), 'data-wf-cause': c, 'data-n': String(n),
      title: on ? 'Click again to show every cause' : `Show only the failures of this cause${filt.causes.length ? ' too' : ''}` }, h('span', { class: `fdot ${(FAIL_CAT[c] || [])[1] || ''}` }), (FAIL_CAT[c] || [c])[0], ' ', h('span', { class: 'wfcn' }, String(n))); };
    const openChip = h('a', { class: `chip${filt.open ? ' on' : ''}`, role: 'button', href: whyFailHash(days, undefined, null, { causes: filt.causes, open: !filt.open }), 'aria-pressed': String(filt.open), 'data-wf-open': filt.open ? 'on' : 'off',
      title: filt.open ? 'Show the resolved and older ones too' : 'Only the failures still open' }, 'Open only');
    out.push(h('h2', { 'data-tone': 'rose', 'data-blk': 'wf-causes', 'data-wf-failed': String(sum.failed) }, `Causes (${days} days)`),
      cats.length ? h('div', { class: 'chips wfcats', role: 'group', 'aria-label': 'Show the failures of', 'data-wf-causes': '' }, ...cats.map(chip), h('span', { class: 'wfsep', 'aria-hidden': 'true' }), openChip,
        filt.causes.length ? h('a', { class: 'small', href: whyFailHash(days, undefined, null, { causes: [], open: filt.open }), 'data-wf-clear': '' }, 'Clear') : null)
        : h('p', { class: 'muted', 'data-wf-causes': '0' }, `No task failed in the last ${days} days.`),
      cats.length ? h('p', { class: 'muted small wfcnote', 'data-wf-counts': filt.open ? 'open' : 'all' }, filt.open ? 'Counts: the failures still open (fixed, dismissed, closed, stopped and older ones left out).' : `Counts: every failed task of the last ${days} days, open or resolved.`,
        sum.blocked ? [' ', h('span', { 'data-wf-blocked': String(sum.blocked) }, `${many(sum.blocked, 'task')} blocked now.`)] : null) : null);
    // the reasons themselves (owner 2026-12-30: a category alone does not say why): the top ones, each with its action
    const rs = (sum.reasons || []).filter((r) => r.code !== 'stopped' && (!filt.causes.length || filt.causes.includes(r.category))).slice(0, 5);
    if (rs.length) out.push(h('h2', { 'data-tone': 'rose', 'data-blk': 'wf-reasons', 'data-wf-reasons': String(rs.length) }, 'Top reasons'), ...rs.map((r) => reasonCard(r)));
    // the recipes and agents that fail most, each with its main reason; the name opens that one's failures with their
    // reasons (not the agent's settings, owner 2026-12-30); a small "settings →" link beside it
    const top = (rows, kind) => rows.length ? h('table', { class: 't wftop5', 'data-wf-top': kind },
      h('thead', {}, h('tr', {}, h('th', {}, kind === 'playbooks' ? 'Recipe' : 'Agent'), h('th', { class: 'n' }, 'Failed'), h('th', {}, 'Mostly because'))),
      h('tbody', {}, ...rows.slice(0, 5).map((r) => {
        const own = kind === 'playbooks' ? { recipe: r.name } : { agent: r.name };
        const set = kind === 'agents' ? `#settings/ai/agents/${encodeURIComponent(r.name)}` : r.agent ? `#settings/ai/agents/${encodeURIComponent(r.agent)}${r.builtin ? '' : `?recipe=${encodeURIComponent(r.name)}`}` : null;
        const why = (r.reasons || []).find((x) => x.code !== 'stopped') || (r.reasons || [])[0];
        return h('tr', { 'data-wf-row': r.name },
          h('td', {}, h('a', { href: whyFailHash(days, undefined, own), 'data-wf-scope-link': r.name }, h('code', {}, r.name === '(no playbook)' ? 'no recipe fitted' : r.name)), r.builtin ? h('span', { class: 'muted small' }, ' built in') : null,
            set ? h('div', { class: 'small' }, h('a', { class: 'muted', href: set, 'data-wf-settings': r.name }, kind === 'agents' ? 'agent settings →' : r.builtin ? `agent ${r.agent} →` : 'agent settings →')) : null),
          h('td', { class: 'n' }, String(r.failed)),
          h('td', { class: 'wfwhy', 'data-wf-why': why ? why.code : '' }, why ? [failChip(why.category), ' ', `${why.title} (${why.n})`] : r.top ? failChip(r.top) : '–'));
      }))) : null;
    const pbs = top(sum.playbooks || [], 'playbooks');
    const ags = top(sum.agents || [], 'agents');
    if (pbs || ags) out.push(h('h2', { 'data-tone': 'slate', 'data-blk': 'wf-top' }, 'Fail most'), h('div', { class: 'wfgrid' }, pbs, ags));
  }
  // the autofix log: what dop fixed by itself, what it cost, whether it helped
  const log = d.log;
  if (log) {
    const list = d.list, auto = list.auto || {};
    out.push(h('h2', { 'data-tone': 'teal', 'data-blk': 'autofix-log', 'data-wf-fixed': String(log.fixed), 'data-wf-helped': String(log.helped) }, `Fixed by dop (${log.fixed})`),
      h('p', { class: 'muted', 'data-fail-auto': auto.on ? 'on' : 'off' }, log.fixed ? `${log.helped} of ${log.fixed} helped (the re-run ended done) · ${fineUsd(log.costUsd)} of model calls in ${days} days. ` : `dop ran nothing again by itself in ${days} days. `,
        auto.on ? `Automatic fixes are on; the model spent $${auto.spentToday} of $${auto.usdPerDay} today.` : `Automatic fixes are off now: ${auto.why}. dop only prepares them.`),
      ...log.items.map((x) => h('div', { class: 'card it wflog', 'data-autofix-log': x.task, 'data-outcome': x.outcome, 'data-ctx': `task:${x.task}` },
        h('div', { class: 'hd' }, h('a', { class: 'key', href: `#task/${encodeURIComponent(x.task)}` }, x.task), failChip(x.category),
          h('span', { class: `pill ${(AUTOFIX_OUTCOME[x.outcome] || [])[1] || ''}`, 'data-autofix-outcome': x.outcome }, (AUTOFIX_OUTCOME[x.outcome] || [x.outcome])[0]),
          h('span', { class: 'muted small', style: 'margin-left:auto' }, ago(x.at))),
        h('p', { style: 'margin:4px 0', 'data-autofix-text': '' }, x.text),
        h('p', { class: 'muted small', style: 'margin:0', 'data-autofix-meta': '' }, [x.actor === 'dop-autofix' ? 'by dop' : `dop's fix, approved by ${x.actor}`, x.rerun ? ['re-run as ', h('a', { href: `#task/${encodeURIComponent(x.rerun)}` }, x.rerun)] : null, `cost ${fineUsd(x.costUsd)}`].filter(Boolean).flatMap((y, i) => (i ? [' · ', y] : [y]))))));
  }
  const f = failuresTab(d.list, wf.focus, drawnAt, filt);
  // the list's own lead line is said on Fixed by dop above
  out.push(...f.body.filter((x) => !(x instanceof Element && x.hasAttribute('data-fail-auto'))));
  return { el: out, after: f.after };
}
/**
 * One reason tasks fail (owner 2026-12-30): the cause and how many tasks it failed or blocks now, the one action that
 * fixes it (a button for Investigate, else the page where it is fixed), what to change, and the newest tasks it hit
 * with their own words and how they ended.
 */
function reasonCard(r) {
  const f = r.fix || {};
  const inv = f.action === 'investigate' ? r.examples.find((x) => x.state === 'Failed') : null;
  const act = inv ? investigateButton(inv.task) : f.action === 'add-repo' && f.addRepo ? addRepoButton(f.addRepo)
    : r.do && f.href ? h('a', { class: 'btn small', href: f.href, 'data-wf-do': r.code, title: f.where }, r.do) : null;
  const count = [r.failed ? `${many(r.failed, 'task')} failed` : '', r.blocked ? `${r.blocked} blocked now` : ''].filter(Boolean).join(' · ');
  return h('div', { class: 'card it wfreason', 'data-wf-reason': r.code, 'data-wf-reason-n': String(r.n) },
    h('div', { class: 'hd' }, failChip(r.category), h('b', {}, r.title), h('span', { class: 'muted small wfn' }, count), act ? h('span', { class: 'wfdo' }, act) : null),
    h('p', { style: 'margin:4px 0', 'data-wf-fix': '' }, r.do ? h('b', {}, `${r.do}: `) : null, f.text, !act && f.href ? [' ', h('a', { href: f.href, 'data-wf-fix-link': f.where }, arrowed(f.where))] : null),
    h('ul', { class: 'muted small', 'data-wf-examples': String(r.examples.length) }, ...r.examples.map((x) => h('li', { 'data-wf-example': x.task },
      h('a', { class: 'key', href: `#task/${encodeURIComponent(x.task)}` }, x.task), x.state === 'Blocked' ? [' ', pill('Blocked')] : null, ' ', ago(x.at), x.title ? ` · ${x.title}` : '',
      h('div', {}, x.why.replace(/^[^:]+:\s*/, '')), x.ended && r.code !== 'stopped' ? h('div', {}, `then ${x.ended.by} stopped it: ${x.ended.reason}`) : null))),
    r.n > r.examples.length ? h('p', { class: 'muted small', style: 'margin:4px 0 0', 'data-wf-more': String(r.n - r.examples.length) }, `and ${many(r.n - r.examples.length, 'more task')}`,
      ...r.tasks.slice(r.examples.length, 12).flatMap((k, i) => [i ? ', ' : ': ', h('a', { href: `#task/${encodeURIComponent(k)}` }, k)])) : null);
}
/**
 * #tasks/failures?recipe=<name> (or ?agent=<name>): why one recipe's (one agent's) tasks fail: its reasons, most tasks
 * first, each with the action that fixes it, then its task rows. A small link to the agent's settings, and back to all.
 */
function whyFailScoped(head, d, wf, drawnAt) {
  const sc = wf.scope, sum = d.sum, days = wf.days;
  const name = sc.recipe || sc.agent;
  const none = sc.recipe === '(no playbook)';
  const sm = (sum && sum.scope) || {};
  const agent = sc.agent || sm.agentOf;
  const set = agent ? `#settings/ai/agents/${encodeURIComponent(agent)}${sc.recipe && !sm.builtin && !none ? `?recipe=${encodeURIComponent(sc.recipe)}` : ''}` : null;
  const out = [head, h('div', { class: 'row wfscope', 'data-wf-scope': name },
    h('h2', { 'data-tone': 'rose', 'data-blk': 'wf-scope' }, none ? 'Why tasks no recipe fitted fail' : `Why ${sc.recipe ? 'recipe' : 'agent'} `, none ? null : h('code', {}, name), none ? null : ' fails'),
    sm.builtin ? h('span', { class: 'muted small', 'data-wf-builtin': '' }, 'built in: dop\'s own read-first fallback') : null,
    set ? h('a', { class: 'small', href: set, 'data-wf-settings': agent }, sc.recipe && !none ? `agent ${agent} settings →` : 'agent settings →') : null,
    h('a', { class: 'small', href: whyFailHash(days), 'data-wf-all': '' }, '← all failures'))];
  if (!sum) return { el: [...out, h('div', { class: 'empty', 'data-failures': 'error' }, 'The reasons could not be read now.')], after: () => {} };
  const rs = sum.reasons || [];
  out.push(h('p', { class: 'muted', 'data-wf-failed': String(sum.failed) }, rs.length ? `${many(sum.failed, 'task')} failed in the last ${days} days${sum.blocked ? `, ${sum.blocked} blocked now` : ''}. The reasons, most tasks first, each with the one thing that fixes it:` : `Nothing of this failed in the last ${days} days, and nothing is blocked now.`));
  out.push(...rs.map((r) => reasonCard(r)));
  // its tasks, as the full list draws them (the fix card on each)
  const mine = (x) => { const f = x.failure; if (!f) return false; return sc.recipe ? (f.playbook || '(no playbook)') === sc.recipe : f.agent === sc.agent; };
  const items = d.list.items.filter(mine);
  if (items.length) {
    const ft = failuresTab({ ...d.list, items }, wf.focus, drawnAt);
    out.push(h('h2', { 'data-tone': 'slate', 'data-blk': 'wf-scope-tasks' }, `Its tasks (${items.length})`), ...ft.body.filter((x) => !(x instanceof Element && (x.hasAttribute('data-fail-auto') || x.dataset.blk === 'failures-open'))));
    return { el: out, after: ft.after };
  }
  return { el: out, after: () => {} };
}
/** The kinds of failure rows in Needs you (core's failureNeeds): the chip and what the row asks. */
const FAIL_NEED = { 'fix-ready': ['Fix ready', 'approve, edit or dismiss dop\'s change'], 'same-cause': ['Same cause again', 'dop tried once: you decide'],
  'draft-fix': ['Failed', 'a fix is prepared: run it or dismiss it'], 'needs-playbook': ['Needs a playbook', 'nothing fitted it: investigate or draft one'], investigate: ['Failed', 'look into it read-only'] };
/**
 * A failure that waits for a person, as a row of Needs you (owner 2026-12-28, was the Failures tab): "OPS-3: fix
 * ready" with Approve fix / Edit / Dismiss on the row, "FIX-2: same cause again" with Re-run with fix / Investigate /
 * Dismiss, a failed task with a draft (Re-run with fix / Dismiss), one nothing fitted (Investigate / Draft a playbook).
 * The card below is the row of Why tasks fail (the cause, the fix card); "Why tasks fail →" opens the list there.
 */
function failureNeedRow(it) {
  const [chip, ask] = FAIL_NEED[it.need] || ['Failed', ''];
  const card = failureRow(it);
  // no fix card (nothing fitted, a question that failed it): Investigate, and for a playbook the editor of a new one
  if (!card.querySelector('[data-fix]') && it.state === 'Failed' && (it.need === 'needs-playbook' || it.need === 'investigate')) {
    card.append(h('div', { class: 'row', style: 'margin-top:6px' }, investigateButton(it.task),
      it.need === 'needs-playbook' ? h('a', { class: 'btn small', href: '#config/new/Playbook', 'data-pb-draft': it.task }, 'Draft a playbook') : null));
  }
  card.append(h('p', { class: 'muted small', style: 'margin:6px 0 0' }, h('a', { href: whyFailHash(30, it.task), 'data-why-fail-link': it.task }, 'Why tasks fail →')));
  const f = it.failure;
  return nrow({ key: `fail:${it.task}`, chip, tone: it.need === 'same-cause' ? 'bad' : '', title: `${it.task}: ${{ 'fix-ready': 'fix ready', 'same-cause': 'same cause again', 'draft-fix': 'failed, a fix waits', 'needs-playbook': 'needs a playbook', investigate: 'failed' }[it.need] || 'failed'} — ${it.title}`,
    at: (f && f.updated) || (it.fix && it.fix.at), card, job: it.task,
    move: '[data-fix-approve], [data-fix-edit], [data-fix-propose], [data-fix-rerun], [data-fail-investigate], [data-pb-draft], [data-fix-dismiss]',
    // plain words (they shorten with an ellipsis on a phone, a chip would be cut): the cause, what the row asks
    meta: [f ? (FAIL_CAT[f.category] || [f.category])[0] : null, ask].filter(Boolean).join(' · '),
    attrs: { 'data-fail-need': it.need, 'data-fail-task': it.task } });
}
/** What dop fixed by itself (Needs you's folded "Fixed automatically"): the task, what it did, where that stands. */
function fixedAutoRow(it) {
  const fx = it.fix;
  return h('div', { class: 'card it', 'data-fixed-auto': it.task, 'data-ctx': `task:${it.task}` },
    h('div', { class: 'hd' }, h('a', { class: 'key', href: `#task/${encodeURIComponent(it.task)}` }, it.task), failChip(fx.category), pill(it.rerunState || it.state),
      h('span', { class: 'muted small', style: 'margin-left:auto' }, ago(fx.at))),
    h('div', { class: 'ti', style: 'margin-top:4px' }, it.title),
    h('p', { style: 'margin:4px 0', 'data-fix-text': '' }, fx.text),
    h('p', { class: 'muted small', style: 'margin:0', 'data-fix-line': '' }, fixStatusLine(fx, it.state, it.rerunState), ' · ', h('a', { href: whyFailHash(30, it.task) }, 'Why tasks fail →')));
}
/**
 * The top of the Inbox (SPEC §11.0, the calm control panel of 2026-12-20): at most five big numbers that answer "is
 * everything OK?" — what needs you, today's spend against the budget, the sources, the jobs, the knowledge questions.
 * Each has one line of context (a mark and words, never colour alone) and one small chart: hover or focus shows the
 * exact numbers, a click on a part filters or opens the page behind it. The whole tile opens that page too.
 */
const NEED_WORDS = { decisions: ['decision'], questions: ['question of a task', 'questions of tasks'], knowledge: ['knowledge question set', 'knowledge question sets'], approvals: ['approval'], ssh: ['server command'], issues: ['issue to approve', 'issues to approve'],
  security: ['security row'], sql: ['SQL change'], profiles: ['profile change'], config: ['settings change'], blocked: ['blocked task'], outbox: ['message to send', 'messages to send'],
  workyou: ['work item waiting for you', 'work items waiting for you'], clicreds: ['set of sign-ins to connect', 'sets of sign-ins to connect'], claude: ['Claude to connect'] };
const needWords = (x) => (x.sec === 'prod' ? prodWords() : many(x.n, ...(NEED_WORDS[x.sec] || [x.sec])));
/** "Production: 3 problems": the Needs you tile and its list while the bell is red. */
const prodWords = () => { const n = prodNow ? prodNow.count : 0; return `Production: ${n} problem${n === 1 ? '' : 's'}`; };
/** Your own model's tokens today ($0) and local only, when set: words for the spend tile. */
const ownWords = (sp) => [sp && sp.ownTokens ? `own model ${kilo(sp.ownTokens)} tokens, $0` : '', sp && sp.localOnly ? 'local only' : ''].filter(Boolean).join(' · ');
function inboxHead(fl, v, ib, jobs, tasks = []) {
  const n = inboxCount;
  const needs = needsOf(ib);
  const since = [...(ib.approvals || []).map((a) => a.since), ...(ib.blocked || []).map((b) => b.since), ...(ib.decisions || []).map((d) => d.created)].filter(Boolean);
  const needTile = kpi({ 'data-kpi': 'needs' }, 'Needs you', String(n),
    n ? [kdot(needs[0].sec === 'prod' ? 'bad' : 'you'), h('span', { title: needs.map(needWords).join(' · '), ...(needs[0].sec === 'prod' ? { class: 'badc', 'data-prod-tile': '' } : {}) }, `${needWords(needs[0])}${needs.length > 1 ? ` +${n - needs[0].n}` : ''}${since.length ? ` · oldest ${shortAgo(Math.min(...since))}` : ''}`)]
      : [kdot('ok'), h('span', { 'data-all-clear': '' }, 'All clear')],
    n > 0 && needs.length ? segs2(needs.map((x) => ({ k: x.sec, n: x.n, cls: x.sec === 'blocked' || x.sec === 'prod' ? 'bad' : 'you', words: x.sec === 'prod' ? 'production' : NEED_WORDS[x.sec] ? (x.n === 1 ? NEED_WORDS[x.sec][0] : NEED_WORDS[x.sec][1] || `${NEED_WORDS[x.sec][0]}s`) : x.sec })),
      { label: 'What needs you, by kind', attr: 'data-need-seg', action: 'Go there', onPick: (k) => { const x = needs.find((y) => y.sec === k); needFirst = x ? { ...x, picked: true } : needFirst; goNeed(); } }) : null,
    n ? { href: '#inbox/needs', 'data-need-first': '', onclick: jumpToNeed, title: 'Go to the first item', text: `${n} need${n === 1 ? 's' : ''} you`, 'aria-label': `${n} need${n === 1 ? 's' : ''} you. Go to the first item` } : null,
    fbBack('Waiting for you', fbChart({ key: 'needs', label: 'Waiting now, by the day it came in', series: perDayOf(since.map((at) => ({ at })), 30), unit: 'came in, still waiting', color: 'var(--you)' }),
      fbList(needs.map((x) => [cap(needWords(x)), String(x.n), x.away || '#inbox/needs', { 'data-need-kind': x.sec }]), { key: 'needs', empty: 'Nothing waits for you.' })));
  const sp = fl.spend || { day: 0, budget: null };
  const days = Array.isArray(sp.days) && sp.days.length ? sp.days : [sp.day];
  const part = sp.budget ? sp.day / sp.budget : 0;
  const tone = part >= 1 ? 'over' : part > 0.7 ? 'high' : '';
  const dayAt = (i) => dayName(Date.now() - (days.length - 1 - i) * 86_400_000);
  const spendTile = kpi({ 'data-kpi': 'spend', 'data-spend-bar': '', 'data-tone': tone || null, 'data-day': sp.day.toFixed(4), ...(sp.budget ? { 'data-budget': String(sp.budget) } : {}) }, ['Model spend today', null],
    [usd(sp.day), sp.budget ? h('small', {}, `of $${sp.budget}`) : null],
    sp.budget ? [kdot(tone === 'over' ? 'bad' : tone === 'high' ? 'you' : 'ok'), h('span', { title: ownWords(sp) || null }, `${Math.round(part * 100)}% of the daily budget${tone === 'over' ? ': new work waits' : ''}${ownWords(sp) ? ` · ${ownWords(sp)}` : ''}`)] : [kdot(''), h('span', {}, `no daily budget set${ownWords(sp) ? ` · ${ownWords(sp)}` : ''}`)],
    days.length > 1 ? spk(days, { key: 'spend', label: `AI spend per day, last ${days.length} days: today ${usd(sp.day)}${sp.budget ? ` of a $${sp.budget} budget` : ''}`, limit: sp.budget || 0, color: tone === 'over' ? 'var(--bad)' : tone === 'high' ? 'var(--you)' : 'var(--pri)',
      tip: (i) => [h('b', {}, i === days.length - 1 ? 'Today' : dayAt(i)), ` ${usd(days[i])}${sp.budget ? ` of $${sp.budget}` : ''}`], onPick: () => { location.hash = '#settings/finance/spend'; } }) : null,
    { href: '#settings/finance/spend', openText: 'Open Tokens', 'aria-label': `Spend today ${usd(sp.day)}${sp.budget ? ` of $${sp.budget}` : ''}. Open Tokens` },
    fbBack('Model spend', fbChart({ key: 'spend', label: 'AI spend', series: days, fmt: usd, limit: sp.budget || 0, color: 'var(--pri)' }),
      fbList(tasks.filter((t) => t.spent > 0).sort((a, b) => b.spent - a.spent).map((t) => [`${t.key} ${t.title || ''}`, usd(t.spent), `#task/${encodeURIComponent(t.key)}`]), { key: 'spend', empty: 'No task has spent anything yet.' })));
  let srcTile = null;
  if (v) {
    const off = v.paused + v.never;
    const text = `${v.flowing} flowing, ${v.silent} silent, ${v.failing} failing${off ? `, ${off} off` : ''}`;
    const bad = (v.names && v.names.failing) || [];
    srcTile = kpi({ 'data-kpi': 'sources', 'data-sources-text': text }, 'Sources', v.all ? [String(v.flowing), h('small', {}, `of ${v.all} flowing`)] : '0',
      !v.all ? [kdot(''), h('span', {}, 'none connected')] : v.failing ? [kdot('bad'), h('span', {}, `${v.failing} failing${bad.length ? ` · ${bad.slice(0, 2).join(', ')}` : ''}`)]
        : v.silent ? [kdot('you'), h('span', {}, `${v.silent} silent${off ? ` · ${off} off` : ''}`)] : [kdot('ok'), h('span', {}, off ? `all on flow · ${off} off` : 'all flowing')],
      v.all ? segs2(FEED_BAR.map(([k]) => ({ k, n: v[k], cls: { flowing: 'ok', silent: 'you', paused: 'wt', never: 'wt', failing: 'bad' }[k], words: FEED_STATE[k][1] })),
        { label: `Sources: ${text}`, attr: 'data-seg', attrs: { 'data-sources-bar': '', 'aria-label': `Sources: ${text}` }, action: 'Open Tickets & alerts', onPick: () => { location.hash = '#connections?f=reads'; } }) : null,
      { href: '#connections?f=reads', openText: 'Open Tickets & alerts', 'aria-label': `Sources: ${text}. Open Tickets & alerts` },
      fbBack('Read by the sources', (() => { const hrs = Array(24).fill(0); for (const f of v.feeds || []) if (f.series) f.series.read.forEach((x, i) => { const j = i + 24 - f.series.read.length; if (j >= 0) hrs[j] += x; }); return fbChart({ key: 'sources', label: 'Items read', series: hrs, hours: true, unit: 'items read', color: 'var(--ok)' }); })(),
        fbList((v.feeds || []).map((f) => [f.name, `${FEED_STATE[f.state][1]}${f.last ? ` · ${shortAgo(f.last)}` : ''}`, '#connections?f=reads', { 'data-fb-feed': f.name }]), { key: 'sources', empty: 'No source yet.' })));
  }
  const cnt = (k) => jobs.filter((j) => j.js === k).length;
  const jobTile = kpi({ 'data-kpi': 'jobs', 'data-jobs-bar': '', 'data-n': String(jobs.length) }, ['Tasks', fl.wip ? h('span', {}, `${fl.wip} at a time`) : null], String(jobs.length),
    jobs.length ? [kdot(cnt('failing') ? 'bad' : cnt('waiting') ? 'you' : 'run'), h('span', {}, JOB_ORDER.filter((k) => cnt(k)).map((k) => `${cnt(k)} ${JOB_WORDS[k]}`).join(' · '))] : [kdot('ok'), h('span', {}, 'nothing running')],
    jobs.length ? segs2(JOB_ORDER.map((k) => ({ k, n: cnt(k), cls: { failing: 'bad', running: 'run', waiting: 'you' }[k], words: JOB_WORDS[k] })),
      { label: 'Tasks by state', attr: 'data-job-seg', action: 'Show only these in Tasks', onPick: (k) => { jobsSplitWith(k === 'running' ? 'running' : 'waiting'); location.hash = '#inbox/tasks'; } }) : null,
    { href: '#inbox/tasks', openText: 'Open the tasks', 'aria-label': `${many(jobs.length, 'task')}. Open Tasks` },
    fbBack('Tasks started', fbChart({ key: 'jobs', label: 'Tasks started', series: perDayOf((tasks.length ? tasks : jobs).map((t) => ({ at: t.created || t.updated })), 30), unit: 'started', color: 'var(--run)' }),
      fbList(jobs.map((j) => [`${j.key} ${j.title || ''}`, JOB_WORDS[j.js], jobHref(j.key)]), { key: 'jobs', empty: 'Nothing runs now.' })));
  // the pollers next to the spend (owner 2026-12-20): what plain code did today, at no AI cost
  let pTile = null;
  const pw = v && v.pollers;
  if (pw) {
    pTile = kpi({ 'data-kpi': 'pollers', 'data-pollers-runs': String(pw.runs) }, ['Pollers today', h('span', { class: 'zero' }, '$0')], [kilo(pw.runs), h('small', {}, pw.runs === 1 ? 'check' : 'checks')],
      [kdot('ok'), h('span', { title: `${num(pw.read)} items read; ${num(pw.byCode)} settled by code, ${num(pw.byModel)} handed on to the model; no model was called by a poller` }, `${num(pw.read)} read · no model, $0`)],
      pw.comps.length ? segs2(pw.comps.slice(0, 12).map((c) => ({ k: c.id, n: c.runs, cls: 'ok', words: `checks by ${c.name}: ${num(c.read)} read, no model call, $0` })),
        { label: 'Checks today by poller', attr: 'data-poller-seg', action: 'Open how it is read', onPick: (k) => { location.hash = pollerHref(k); } }) : null,
      { href: pollerHref(), openText: 'Open Pollers', 'aria-label': `Pollers: ${num(pw.runs)} checks today at no AI cost. Open Pollers` },
      fbBack('Checks by code, $0', pw.hours ? fbChart({ key: 'pollers', label: 'Poller checks', series: pw.hours, hours: true, unit: 'checks, no model call', color: 'var(--ok)' }) : null,
        fbList(pw.comps.map((c) => [c.name, `${num(c.runs)} · ${num(c.read)} read`, pollerHref(c.id)]), { key: 'pollers', empty: 'No poller ran today.' })));
  }
  return h('div', { class: 'ctl', role: 'group', 'aria-label': 'Is everything OK?', 'data-sources-strip': '', 'data-need': String(n), ...(v ? { 'data-flowing': String(v.flowing), 'data-silent': String(v.silent), 'data-failing': String(v.failing) } : {}) },
    needTile, spendTile, pTile, srcTile, jobTile);
}

// ---------------------------------------------------------------- the running jobs (Inbox, right column)
// Every task that is not done: failing first (blocked, or failed in the last day), then running, then waiting; newest first
// within each. A fixed height of about six rows that scrolls inside, with soft fades and "N more"; the count stays on top.
const JOB_ORDER = ['failing', 'running', 'waiting'];
const jobState = (t) => (t.state === 'Blocked' || t.state === 'Failed' ? 'failing' : ['New', 'Clarifying', 'AwaitingApproval', 'NeedsPlaybook', 'Waiting'].includes(t.state) ? 'waiting' : 'running');
// a task that failed more than an hour ago is no running job any more: it goes to "Recent failures" (up to a day old)
const FAILED_FRESH = 3_600_000;
function jobsOf(tasks) {
  const now = Date.now();
  return (tasks || []).filter((t) => t.state !== 'Done' && !(t.state === 'Failed' && now - t.updated > FAILED_FRESH))
    .map((t) => ({ ...t, js: jobState(t) })).sort((a, b) => JOB_ORDER.indexOf(a.js) - JOB_ORDER.indexOf(b.js) || b.updated - a.updated);
}
/** Tasks that failed between an hour and a day ago, newest first: folded under the running jobs. */
function failuresOf(tasks) {
  const now = Date.now();
  return (tasks || []).filter((t) => t.state === 'Failed' && now - t.updated > FAILED_FRESH && now - t.updated <= 86_400_000).sort((a, b) => b.updated - a.updated);
}
/**
 * "N need you →" always goes somewhere: to the first item of Needs you (scrolled to and focused); from another tab it
 * opens Needs you first; when that item lives on another page (the knowledge quick questions) it opens that page. If
 * the section is missing for any reason, the top of Needs you is shown rather than nothing.
 */
let jumpNeed = false;
const onNeeds = () => { const r = route(); return r.view === 'inbox' && (r.arg === 'needs' || r.arg === 'config' || (!r.arg && !!document.querySelector('main [data-itab=needs][aria-selected=true]'))); };
function jumpToNeed(e) {
  e.preventDefault();
  goNeed();
}
function goNeed() {
  const f = needFirst;
  if (f && f.away) { location.hash = f.away; return; }
  if (!onNeeds()) { jumpNeed = true; location.hash = '#inbox/needs'; return; }
  // "N need you →" goes to the first card of the block (its order: urgency, then age); a part of the bar to its kind
  const t = (f && f.picked && document.querySelector(`main [data-needs-top] [data-sec="${f.sec}"]`))
    || document.querySelector('main [data-needs-top] [data-sec]') || document.querySelector('main [data-needs-top]')
    || document.querySelector('main .items') || document.querySelector('main');
  if (t) showNeed(t);
}
function showNeed(t) {
  // a card of the Needs you block itself; anything else with the block around it
  const box = t.matches('[data-needs-top] [data-sec]') ? t : t.closest('section.blk') || t;
  box.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
  box.focus({ preventScroll: true });
}
const cliSummary = (items) => { const t = items.map((x) => `${x.service}${x.account ? ` (${x.account})` : ''}`); return t.length > 3 ? `${t.slice(0, 3).join(', ')} and ${t.length - 3} more` : t.join(', '); };
