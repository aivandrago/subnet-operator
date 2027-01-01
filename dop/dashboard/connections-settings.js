// dop · what Connections and Settings share: discovery, feeds, repositories, sources. A part of the page (UI_PARTS
// in shell.js); it uses the page's helpers, read when it runs.
'use strict';
/** Where a cloud account's sign-in is: Connections → All sign-ins → Cloud accounts (its form and templates). */
const CLOUD_SIGNIN = '#connections/audit/cloud';
/** The card on Fleet → Operators: the replicas and the newest backup, as Health shows them. */
function kwItem(m, clusters) {
  if (!m || m.mode !== 'record') return null;
  const [health, word] = KW_RECORD[m.status] || KW_RECORD.down;
  const cl = m.cluster, b = m.backup || {};
  return { key: 'kurwadb', type: 'kurwadb', name: 'KurwaDB', title: m.backend === 'kurwa' ? 'store cluster' : 'embedded store', health, word, page: kwHref(), profile: me && me.workspace,
    why: m.why, version: null, clusters: clusters || [], crs: null, lastAt: null, perHour: null, s: null, feed: null, alerts: null,
    facts: [
      cl ? h('span', { 'data-kw-fact': 'replicas' }, h('b', {}, `${cl.reachable}/${cl.addrs}`), ' replicas') : null,
      cl ? h('span', { 'data-kw-fact': 'leader' }, 'leader ', h('b', {}, cl.leader === null ? 'none' : String(cl.leader))) : null,
      (() => { const sb = storeBackup(b); return b.lastOkAt
        ? h('span', { class: sb.level === 'ok' ? '' : sb.level === 'late' ? 'pill warn' : 'pill bad', 'data-kw-fact': 'backup', 'data-kw-backup-level': sb.level, title: [sb.next, sb.level === 'ok' ? '' : b.why].filter(Boolean).join(' · ') }, `${sb.period} `, h('b', {}, ago(b.lastOkAt)))
        : h('span', { class: 'pill warn', 'data-kw-fact': 'backup', 'data-kw-backup-level': sb.level }, 'no backup'); })(),
      m.txns ? h('span', { 'data-kw-fact': 'writes' }, h('b', {}, String(m.txns.count)), ' writes') : null].filter(Boolean) };
}
// series colours: identity only; errors wear the status red and the legend says so
const C_CODE = 'var(--run)', C_MODEL = 'var(--you)', C_ONE = 'var(--run)', C_ERR = 'var(--bad)';
const sum = (a) => a.reduce((x, y) => x + y, 0);
/**
 * Run now of a poller (SPEC §11.1.2): the button asks core (POST /api/pollers/<id>/run), says "Running…", then reads the
 * poller's runs until a look after the request shows, and says what came of it, in place: read, new, or the error.
 * The state is kept per poller while the page redraws; a redraw after the result brings the last and next look.
 */
const runNowState = new Map();
const RUN_NOW_WAIT_MS = 75_000;
function runNowPart(c, o = {}) {
  if (!c || !c.run) return null;
  const st = runNowState.get(c.id);
  const fresh = st && Date.now() - st.shown < 120_000 ? st : null;
  if (!c.run.can && !fresh) return o.why ? h('span', { class: 'muted', 'data-run-why': c.id }, `Not available: ${c.run.why}`) : null;
  const running = !!fresh && fresh.state === 'running';
  const btn = h('button', { type: 'button', class: 'btn small', 'data-run-now': c.id, disabled: running || !c.run.can ? '' : null, 'aria-busy': running ? 'true' : null,
    title: c.run.can ? 'Look now instead of at the next look (once in 30 s)' : c.run.why }, running ? 'Running…' : 'Run now');
  btn.addEventListener('click', () => { void runNowGo(c); });
  const el = h('span', { class: 'runnow', 'data-run-now-part': c.id }, btn,
    fresh && fresh.text ? h('span', { class: fresh.state === 'failed' ? 'ferr' : 'muted', 'data-run-result': fresh.state, role: 'status' }, fresh.text) : null);
  el._c = c; el._o = o;
  return el;
}
/** Every Run now part of this poller on the page, drawn again from its state. */
function runNowPaint(id) {
  for (const el of document.querySelectorAll(`[data-run-now-part="${CSS.escape(id)}"]`)) { const n = runNowPart(el._c, el._o); if (n) el.replaceWith(n); }
}
async function runNowGo(c) {
  const set = (state, text) => { runNowState.set(c.id, { state, text, shown: Date.now() }); runNowPaint(c.id); };
  set('running', '');
  let r;
  try { r = await api('POST', `/api/pollers/${encodeURIComponent(c.id)}/run`, {}); } catch (e) {
    if (e.message === 'sign in') return;
    set('failed', e.message);
    return;
  }
  // the button says Running…; a poller pod's name is worth a line (it takes it at its next heartbeat, within 15 s)
  set('running', r.where && r.where.at === 'pod' ? `poller pod ${r.where.pod} takes it at its next heartbeat` : '');
  const end = Date.now() + RUN_NOW_WAIT_MS;
  while (Date.now() < end) {
    await new Promise((ok) => setTimeout(ok, 1500));
    let d;
    try { d = await api('GET', `/api/pollers/${encodeURIComponent(c.id)}?range=24h`); } catch (e) { if (e.message === 'sign in') return; continue; }
    // the first look after the request (runs are newest first); items pushed between two looks are no look
    const got = (d.runs || []).filter((x) => x.at >= r.at && x.run !== false);
    const x = got[got.length - 1];
    if (!x) continue;
    const unit = d.component.unit || 'item';
    set(x.ok ? 'done' : 'failed', x.ok ? `Done${x.ms !== undefined ? ` in ${took(x.ms)}` : ''}: ${many(x.read, unit)} read, ${x.byModel} new` : `Failed: ${x.error || 'the look failed'}`);
    // the last and the next look of the page, from the new run
    refresh(true);
    return;
  }
  set('late', 'Asked; no look has come back yet. It shows under Last run when it does.');
}
const took = (ms) => (ms === undefined ? '' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(ms < 10e3 ? 1 : 0)} s`);

// ---------------------------------------------------------------- the rail beside the inbox
const nowText = (fl) => (fl.workers.length ? fl.workers.map((w) => w.task).slice(0, 3).join(', ') + (fl.workers.length > 3 ? ` and ${fl.workers.length - 3} more` : '') : 'no task is running');

// ---------------------------------------------------------------- monitoring: numbers from the team's own Prometheus, Loki, Grafana (SPEC §5.10.15)
const MON_PROVIDERS = ['prometheus', 'loki', 'grafana'];
/** Settings → a monitoring connection: try a query with it, read-only. */
function monTry(c) {
  const loki = c.provider === 'loki' || (c.provider === 'grafana' && c.public.lokiUid && !c.public.prometheusUid);
  const q = h('textarea', { rows: 2, spellcheck: 'false', 'data-monquery': '', placeholder: loki ? '{app="api"} |= "error"' : 'sum(rate(http_requests_total[5m]))' });
  q.value = loki ? '' : 'up';
  const kinds = [...(c.provider !== 'loki' && (c.provider !== 'grafana' || c.public.prometheusUid) ? [['instant', 'value now'], ['range', 'last hour']] : []), ...(c.provider === 'loki' || c.public.lokiUid ? [['logs', 'log lines']] : [])];
  if (!kinds.length) return h('div', { class: 'muted' }, 'Name a Prometheus or Loki datasource uid above to query through this Grafana.');
  const kind = dd({ ariaLabel: 'Kind of query', attrs: { 'data-monkind': '' }, options: kinds.map(([value, label]) => ({ value, label })) });
  const out = h('div', { 'data-monout': '' });
  const go = h('button', { class: 'btn pri', 'data-monrun': '' }, 'Run');
  go.addEventListener('click', () => monAsk(go, out, { connection: c.name, kind: kind.value, query: q.value, ...(kind.value === 'range' ? { start: '1h' } : {}), ...(kind.value === 'logs' ? { since: '1h', limit: '50' } : {}) }));
  return h('div', { class: 'card form', 'data-montry': c.name }, h('p', { class: 'muted', style: 'margin:0' }, 'Read-only: what agents would see. Each query counts toward the limit a minute and is in the audit.'),
    h('label', {}, 'Query', q), h('div', { class: 'row' }, kind, go), out);
}
// the role ids stay as they are in the config (`knowledge`, `knowledge-base`); only the words a person reads changed
const ROLE_WORDS = { tickets: 'Tickets', knowledge: 'Docs', skills: 'Skills', 'knowledge-base': 'Knowledge base' };
/** What each role means, in a few words: under its checkbox in Edit and in the chip's tooltip. */
const ROLE_HINTS = { tickets: 'dop takes tasks from its issues', knowledge: 'dop reads its docs/ into its service\'s knowledge',
  skills: 'dop reads its .dop/skills/ into its team\'s skills', 'knowledge-base': 'the whole repo is your team\'s knowledge (handbook, runbooks, wiki)' };
/** A role chip's tooltip: what the role means, then where this repository has it from. */
const roleTip = (k, why) => `${ROLE_WORDS[k] || k}: ${ROLE_HINTS[k] || k}${why ? `. Here: ${why}` : ''}`;
let repoAdd = null;
let repoEdit = null;
let repoEditShow = false;
/** A role's sources that are not the row's own entry (another Intake, a Service): Edit shows them ticked and locked. */
const roleElsewhere = (x, k) => ((x.from || {})[k] || []).filter((f) => f.kind !== 'entry');
/** Why a repository has a role, in words (the chip's tooltip, the editor's note). */
const roleWhy = (x, k) => ((x.from || {})[k] || []).map((f) => f.text).join('; ');
/**
 * Roles and owner of one listed repository (SPEC §5.20.2): checkboxes and the tree's nodes; saved into its intake's list.
 * Only the roles of its own entry are editable; a role another Intake or a Service gives it is ticked and locked, with a
 * link to where it is changed. Save writes only the entry's own roles, and nothing at all when nothing was changed.
 */
/** A row Edit can change: one an intake lists, or a GitHub repository dop reads with a credential (its role Knowledge base). */
const repoEditable = (x) => !!x.intake || (x.host === 'github' && !!x.credential);
function repoEditor(x, v, d) {
  // GitHub is read as a knowledge base only: Edit offers that role (and shows the ones it has from elsewhere, locked)
  const gh = x.host === 'github';
  const row = x.intake ? d.rows.find((r) => r.kind === 'Intake' && r.name === x.intake.doc && (x.intake.shared ? !r.workspace : !!r.workspace)) || d.rows.find((r) => r.kind === 'Intake' && r.name === x.intake.doc) : null;
  const list = row ? asRepoList(d.spec(row) || {}, x.intake.doc) : [];
  const one = row ? list.find((r) => r.repository.toLowerCase() === x.repo.toLowerCase()) : { repository: x.repo, roles: [] };
  if (!one) return null;
  const order = Object.keys(ROLE_WORDS);
  const sorted = (xs) => [...xs].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const own0 = sorted(one.roles || ['tickets']);
  const roles = new Set(own0);
  const link = (f) => h('a', { href: f.href, 'data-role-from-link': `${f.kind}:${f.name}` }, f.kind === 'service' ? `Service ${f.name} →` : `Intake ${f.name} →`);
  const boxes = Object.entries(ROLE_WORDS).filter(([k]) => !gh || k === 'knowledge-base' || roleElsewhere(x, k).length).map(([k, l]) => {
    const else_ = roleElsewhere(x, k);
    const why = else_.map((f) => f.text).join('; ');
    const there = () => [' Change it in ', ...else_.flatMap((f, i) => [i ? ', ' : '', link(f)]), '.'];
    const note = h('span', { class: 'muted small', id: `repo-role-note-${k}`, 'data-role-note': k });
    const hint = h('span', { class: 'muted small repo-role-hint', id: `repo-role-hint-${k}`, 'data-role-hint': k }, ROLE_HINTS[k]);
    // a role from elsewhere only: ticked and locked, with where it comes from; an own role also given elsewhere stays
    // editable, and unticking it says that it stays on
    const tell = () => note.replaceChildren(...(!else_.length ? [] : roles.has(k) ? [`also ${why}: unticking it here leaves it on`]
      : own0.includes(k) ? [`stays on: ${why}.`, ...there()] : [`${why[0].toUpperCase()}${why.slice(1)}.`, ...there()]));
    const locked = else_.length && !own0.includes(k);
    const box = h('input', { type: 'checkbox', 'data-repo-edit-role': k, checked: roles.has(k) || locked ? '' : null, disabled: locked ? '' : null,
      'data-role-from': else_.length ? else_.map((f) => `${f.kind}:${f.name}`).join(' ') : null, 'aria-describedby': else_.length ? `${hint.id} ${note.id}` : hint.id,
      onchange: (e) => { if (e.target.checked) roles.add(k); else roles.delete(k); tell(); } });
    tell();
    return h('div', { class: 'repo-role', 'data-repo-role': k, 'data-locked': locked ? '' : null }, h('label', { class: 'ft-from', title: roleTip(k, why) }, box, ` ${l}`), hint, note);
  });
  let owner = one.owner || '';
  const owner0 = owner;
  const sel = h('select', { 'data-repo-edit-owner': '', onchange: (e) => { owner = e.target.value; } },
    h('option', { value: '', selected: owner ? null : '' }, 'From the tree (its Service, else the company)'),
    (v.owners || []).map((o) => h('option', { value: o.node, selected: o.node === owner ? '' : null }, o.label)));
  const close = () => { repoEdit = null; refresh(); };
  const any = order.some((k) => roleElsewhere(x, k).length);
  const save = h('button', { class: 'btn pri small', 'data-repo-edit-save': '', onclick: (e) => act(e.currentTarget, async () => {
    const rs = sorted(roles);
    // nothing changed: no save (it would rewrite the intake, an old one-repository form into a list)
    if (rs.join() === own0.join() && owner === owner0) { toast('Nothing changed'); close(); return; }
    // a GitHub repository no intake lists yet: the role goes into the github Intake of its credential
    if (gh && !row) {
      if (!rs.includes('knowledge-base')) throw new Error('Tick Knowledge base: GitHub repositories are read as knowledge bases');
      await kbSaveRole({ host: 'github', credential: x.credential }, x.repo, null, `knowledge base ${x.repo}`);
      close();
      return;
    }
    if (!rs.length) throw new Error(any ? 'Its own entry needs at least one role: the ticked and locked ones come from elsewhere. To stop this intake reading it, Remove it.' : 'Give it at least one role');
    if (rs.length === 1 && rs[0] === 'tickets') delete one.roles; else one.roles = rs;
    if (owner) one.owner = owner; else delete one.owner;
    await saveRepoList(x.intake.doc, x.intake.shared, list, `roles and owner of ${x.repo}`);
    close();
  }) }, 'Save');
  const cancel = h('button', { class: 'btn small', 'data-repo-edit-cancel': '', onclick: close }, 'Cancel');
  return h('tr', { class: 'pp-edit-row', 'data-repo-editor': x.repo }, h('td', { colspan: '6' }, h('div', { class: 'repo-edit' },
    h('div', { class: 'repo-roles' }, h('span', { class: 'muted small' }, 'Roles'), ...boxes),
    any && row ? h('p', { class: 'muted small', 'data-repo-edit-help': '' }, `Ticked here: the roles of its entry in Intake ${x.intake.doc}. Ticked and locked: a role it has from elsewhere, changed there.`) : null,
    gh ? h('p', { class: 'muted small', 'data-repo-edit-github': '' }, `On GitHub dop reads a repository as a knowledge base, with Credential ${x.credential || 'of its intake'} (Contents: read is enough).`) : null,
    h('div', { class: 'pp-edit' }, row ? [h('span', { class: 'muted small' }, 'Owner'), sel] : null, save, cancel))));
}
/**
 * A native dop's local folders (dop local up --native --workspace-dir): each in every worker at /work/local/<name>,
 * read-only unless a person ticks it read-write here (the same rule as git repositories). Which folders: only the
 * person's own terminal says.
 */
function localFolders(lf) {
  if (!lf || (!lf.dirs.length && !lf.wholeHome)) return null;
  return h('section', { class: 'card', 'data-local-folders': String(lf.dirs.length) },
    h('b', {}, 'Local folders'), h('span', { class: 'muted small' }, ` · in each worker as uid ${lf.user}${lf.userns ? ', --userns=keep-id' : ''} (${lf.engine === 'podman' ? `Podman${lf.rootless ? ', rootless' : ''}` : 'Docker'})`),
    lf.wholeHome ? h('p', { class: 'small', 'data-local-wholehome': '' }, `The whole home ${lf.home}: read-only at /work/home (--whole-home); startup files stay read-only even in a read-write subfolder.`) : null,
    h('table', { class: 't' }, h('tbody', {}, lf.dirs.map((d) => h('tr', { 'data-local-folder': d.path },
      h('td', {}, h('code', {}, d.path), d.at ? h('div', { class: 'muted small' }, d.at) : null, d.problem ? h('div', { class: 'why small' }, d.problem) : null),
      h('td', {}, h('label', {}, h('input', { type: 'checkbox', 'data-local-rw': d.path, checked: d.rw ? '' : null, onchange: (e) => act(e.target, () => api('POST', '/api/local-folders', { path: d.path, rw: e.target.checked }), e.target.checked ? 'read-write from the next task' : 'read-only from the next task') }), ' read-write')))))),
    h('p', { class: 'muted small' }, 'Add or remove a folder in your own terminal: dop local up --native --workspace-dir <path>[:rw].'));
}
// ---------------------------------------------------------------- knowledge bases in git (docs/knowledge-repos.md)
/** A number of the sync card. */
const kbNum = (n, label, o = {}) => h('div', { class: `kb-num${o.warn && n ? ' warn' : ''}`, 'data-kb-num': o.key || label }, h('b', {}, o.text || num(n)), h('span', {}, label));
/** The list under a number: what was skipped or flagged, why (never the value of a secret: core keeps only its kind and line). */
const kbWhy = (key, title, xs) => (xs.length ? h('details', { 'data-kb-list': key }, h('summary', { class: 'small' }, `${title} (${xs.length})`),
  h('ul', { class: 'kb-list' }, xs.slice(0, 50).map((x) => h('li', {}, typeof x === 'string' ? x : [h('code', {}, x.path), ` ${x.why}`])))) : null);
/** The push webhook in words: when it last rang, signed or not, refused and why. */
const kbHookLine = (c) => `${c.hook ? `, last push webhook ${ago(c.hook.at)}${c.hook.ok ? '' : ` (refused: ${c.hook.why || 'not signed'})`}` : ', no push webhook yet'}${c.signed ? ' · signed webhooks only' : ''}`;
/** One knowledge base: last commit, files taken / skipped / flagged, errors, links, internal files, Read now. */
function kbCard(c, redraw) {
  const read = h('button', { class: 'btn small pri', 'data-kb-read': c.name, onclick: (e) => act(e.currentTarget, async () => {
    const r = await api('POST', '/api/knowledge/kb/read', { source: c.name });
    toast(r.ok ? `Read ${c.name} at ${String(r.commit || '').slice(0, 8)}: ${many(r.read, 'file')} read, ${many(r.files, 'file')} in all${r.flagged ? `, ${r.flagged} flagged` : ''}` : `Could not read ${c.name}: ${(r.errors || [])[0] || 'see the card'}`);
    redraw();
  }) }, 'Read now');
  const commit = c.commit ? h('code', { 'data-kb-commit': c.commit }, c.commit.slice(0, 8)) : null;
  const rel = c.links.relations.slice(0, 6).map((x) => `${x.from} → ${x.to}: ${many(x.n, 'link')}`);
  return h('section', { class: 'card kb-card', 'data-kb-card': c.name },
    h('div', { class: 'kb-top' }, h('b', {}, c.name), h('span', { class: 'pill ok', 'data-kb-mark': '' }, 'Knowledge base'),
      c.label === 'internal' ? h('span', { class: 'pill warn' }, 'internal') : null,
      kbHost(c.host), h('span', { class: 'muted small' }, `${c.repository} · Intake ${c.intake} · default ${c.ownerLabel}`),
      h('span', { style: 'flex:1' }), read),
    h('div', { class: 'small', style: 'margin-top:6px' }, c.at ? ['Last read ', commit ? ['at ', commit, ' '] : null, ago(c.at), ' ', h('span', { class: `pill ${c.ok ? 'ok' : 'bad'}` }, c.ok ? 'ok' : 'error')] : h('span', { class: 'muted' }, 'Not read yet'),
      h('span', { class: 'muted', 'data-kb-hook': c.hook ? (c.hook.ok ? 'ok' : 'refused') : 'none' }, ` · looks every ${Math.round(c.everyMs / 60000)} min${kbHookLine(c)}`)),
    h('div', { class: 'kb-nums' }, kbNum(c.files, 'files taken', { key: 'files' }), kbNum(c.chunks, 'chunks', { key: 'chunks' }), kbNum(c.skipped.length, 'skipped', { key: 'skipped' }),
      kbNum(c.flagged.length, 'flagged', { key: 'flagged', warn: true }), kbNum(c.errors.length, 'errors', { key: 'errors', warn: true }),
      kbNum(c.links.resolved, `links resolved${c.links.open ? `, ${c.links.open} open` : ''}`, { key: 'links' }),
      h('a', { href: `#knowledge/kb?source=${encodeURIComponent(c.name)}`, style: 'text-decoration:none', 'data-kb-needs': String(c.needsPlace) }, kbNum(c.needsPlace, 'need a place', { key: 'needs', warn: true }))),
    c.internal ? h('p', { class: 'small', 'data-kb-internal': c.internalHidden ? 'hidden' : 'shown' }, c.internalHidden ? `${many(c.internal, 'internal file')}: not shown to you (only the readers of the Policy's knowledge.internal see them).` : `${many(c.internal, 'internal file')}: only the readers of the Policy's knowledge.internal, and its agents, get them.`) : null,
    c.writable ? h('p', { class: 'why small', 'data-kb-writable': '' }, `The token of this repository may write (${c.writable}): dop only reads here; a read-only token is enough.`) : null,
    kbWhy('flagged', 'Flagged: a secret-looking string, not stored', c.flagged), kbWhy('errors', 'Errors', c.errors), kbWhy('skipped', 'Skipped', c.skipped.filter((x) => !c.flagged.some((f) => f.path === x.path))),
    rel.length ? kbWhy('relations', 'Relations between nodes (from links)', rel) : null);
}
/** The knowledge bases of the profile, each a card (Connections → Repositories). */
function kbCards(kb, redraw) {
  if (!kb || !kb.sources || !kb.sources.length) return null;
  return h('div', { 'data-kb-cards': String(kb.sources.length) }, h('h2', { style: 'margin-top:18px' }, 'Knowledge bases'),
    h('p', { class: 'sub' }, 'Repositories with the role Knowledge base (the whole repo is your team\'s knowledge; not Docs, which reads a service\'s docs/): their Markdown is read into the knowledge tree, and read again when the branch moves (only the files that changed). ', h('a', { href: '#knowledge/kb' }, 'Files and Needs a place →')),
    kb.sources.map((c) => kbCard(c, redraw)));
}
/**
 * The repositories of one code host (Connections → Repositories until 2026-12-30, now inside its row in Connected):
 * each with its roles, owner, access and last read, Edit (roles and owner) and Remove; a knowledge base's sync card
 * under its repository; Add repositories for a Gitea host. Returns the parts; an action draws the page again.
 */
async function viewRepositories(o = {}) {
  const [v, d, kb] = await Promise.all([api('GET', '/api/repositories'), resourceData(), api('GET', '/api/knowledge/kb').catch(() => null)]);
  const chip = (r, x) => { const why = roleWhy(x, r); return h('span', { class: `pill ${r === 'tickets' ? 'you' : r === 'knowledge' || r === 'knowledge-base' ? 'ok' : ''}`, 'data-role': r, title: roleTip(r, why), 'aria-label': roleTip(r, why), ...(r === 'knowledge-base' ? { 'data-kb-mark': '' } : {}) }, ROLE_WORDS[r] || r); };
  const last = (x) => (!x.last ? h('span', { class: 'muted' }, 'not read yet')
    : [ago(x.last.at), ' ', h('span', { class: `pill ${x.last.ok ? 'ok' : 'bad'}` }, x.last.ok ? 'ok' : 'error'), h('div', { class: 'muted small' }, x.last.what === 'issues' ? 'issues' : `docs${x.last.commit ? ` @${x.last.commit.slice(0, 8)}` : ''}`), x.last.error ? h('div', { class: 'why small' }, x.last.error) : null]);
  const remove = (x) => (!x.intake ? null : h('button', { class: 'btn small', 'data-repo-remove': x.repo, onclick: (e) => act(e.currentTarget, async () => {
    const row = d.rows.find((r) => r.kind === 'Intake' && r.name === x.intake.doc);
    const list = asRepoList(d.spec(row) || {}, x.intake.doc).filter((r) => r.repository.toLowerCase() !== x.repo.toLowerCase());
    await saveRepoList(x.intake.doc, x.intake.shared, list, `stop reading ${x.repo}`);
    refresh();
  }) }, 'Remove'));
  const host = o.host || null;
  const shown = host ? v.repos.filter((x) => x.host === host) : v.repos;
  // the connection that gives the access: its sign-in on its system's page, else the system's page
  const via = (x) => h('div', { class: 'muted small' }, h('a', { href: x.credential ? `#connections?credential=${encodeURIComponent(x.credential)}` : `#connections?open=${encodeURIComponent(x.host)}`, 'data-repo-conn': x.credential || x.host }, x.credential ? `via ${x.credential} →` : `${REPO_HOSTS[x.host] || x.host} →`));
  const rows = shown.map((x) => h('tr', { 'data-repo': x.repo },
    h('td', {}, h('a', { class: 'key', href: x.settings }, x.repo), h('div', { class: 'muted small' }, `${x.host}${x.intake ? ` · Intake ${x.intake.doc}${x.intake.as !== x.intake.doc ? ` (as ${x.intake.as})` : ''}` : ''}${x.services.length ? ` · docs of ${x.services.join(', ')}` : ''}`)),
    h('td', { 'data-roles': x.roles.join(',') }, x.roles.length ? x.roles.map((r) => chip(r, x)) : h('span', { class: 'muted' }, 'none')),
    h('td', { 'data-owner': x.owner.node || '' }, x.owner.label, h('div', { class: 'muted small' }, x.owner.how === 'set' ? 'set on the repository' : x.owner.how === 'service' ? 'its Service lists it' : 'the company default')),
    h('td', { title: x.accessWhy }, h('span', { 'data-access': x.access }, x.access), via(x)),
    h('td', {}, last(x)),
    h('td', { style: 'text-align:right;white-space:nowrap' }, x.intake && !x.intake.enabled ? h('span', { class: 'pill', style: 'margin-right:6px' }, 'off') : null,
      repoEditable(x) ? h('button', { class: 'btn small', style: 'margin-right:6px', 'data-repo-edit': x.repo, onclick: () => { repoEdit = x.repo; repoEditShow = true; refresh(); } }, 'Edit') : null, remove(x))));
  // a knowledge base's sync card sits under its repository (owner 2026-12-30)
  const kbOf = (x) => (kb && kb.sources ? kb.sources.filter((c) => String(c.repository || '').toLowerCase() === x.repo.toLowerCase()) : []);
  const kbRow = (x) => kbOf(x).map((c) => h('tr', { class: 'repo-kb-row', 'data-repo-kb': x.repo }, h('td', { colspan: '6' }, kbCard(c, refresh))));
  const body = rows.flatMap((r, i) => { const x = shown[i]; return [r, repoEditable(x) && repoEdit === x.repo ? repoEditor(x, v, d) : null, ...kbRow(x)].filter(Boolean); });
  // a knowledge base whose repository is on no host's list (none should be): its card after the list, never lost
  const kbLeft = !host && kb && kb.sources ? kb.sources.filter((c) => !v.repos.some((x) => x.repo.toLowerCase() === String(c.repository || '').toLowerCase())) : [];
  // Add: an Intake of a server (or a new one), then repositories from what its token sees
  // Add lists Gitea servers' intakes: a GitHub repository is connected as a knowledge base (Knowledge → From git, or Edit)
  const conns = v.connections.filter((c) => (c.host || 'gitea') === 'gitea');
  const creds = d.rows.filter((r) => r.kind === 'Credential' && (d.spec(r) || {}).type === 'gitea-token');
  const st = repoAdd || { intake: conns[0] ? conns[0].name : '', credential: '', picked: [], list: null, error: '' };
  const keep = () => { repoAdd = st; };
  const credOf = () => { const c = conns.find((x) => x.name === st.intake); return st.intake ? (c && c.credential) || '' : st.credential; };
  const pick = h('select', { 'data-repo-intake': '', onchange: (e) => { st.intake = e.target.value; st.list = null; st.picked = []; keep(); refresh(); } },
    conns.map((c) => h('option', { value: c.name, selected: c.name === st.intake ? '' : null }, `Intake ${c.name}${c.credential ? ` · ${c.credential}` : ''} (${many(c.repos, 'repository', 'repositories')})`)),
    h('option', { value: '', selected: st.intake ? null : '' }, 'A new Gitea intake'));
  const credSel = st.intake ? null : h('select', { 'data-repo-cred': '', onchange: (e) => { st.credential = e.target.value; st.list = null; keep(); } },
    h('option', { value: '' }, 'Credential…'), creds.map((c) => h('option', { value: c.name, selected: c.name === st.credential ? '' : null }, c.name)));
  const load = h('button', { class: 'btn', 'data-repo-load': '', onclick: (e) => act(e.currentTarget, async () => {
    const c = credOf();
    if (!c) throw new Error('This intake names no Credential: pick one, or add it in Access → Credentials');
    const r = await api('GET', `/api/repositories/available?credential=${encodeURIComponent(c)}`);
    st.list = r.repos; st.error = ''; keep(); refresh();
  }) }, 'List the repositories');
  const have = new Set(v.repos.filter((x) => x.intake && x.intake.doc === st.intake).map((x) => x.repo.toLowerCase()));
  const boxes = st.list ? h('div', { class: 'repo-pick', 'data-repo-list': '' }, st.list.length ? st.list.map((r) => h('label', { class: 'ft-from', title: r.allowed ? '' : `not in the repositories of Credential ${credOf()}` },
    h('input', { type: 'checkbox', 'data-repo-pick': r.repo, disabled: !r.allowed || have.has(r.repo.toLowerCase()) ? '' : null, checked: have.has(r.repo.toLowerCase()) || st.picked.includes(r.repo) ? '' : null,
      onchange: (e) => { st.picked = e.target.checked ? [...new Set([...st.picked, r.repo])] : st.picked.filter((x) => x !== r.repo); keep(); } }),
    ` ${r.repo}`, r.allowed ? null : h('span', { class: 'muted small' }, ' (not in its list)'))) : h('span', { class: 'muted' }, 'The token sees no repository.')) : null;
  const add = h('button', { class: 'btn pri', 'data-repo-add': '', onclick: (e) => act(e.currentTarget, async () => {
    if (!st.picked.length) throw new Error('Tick at least one repository');
    if (st.intake) {
      const c = conns.find((x) => x.name === st.intake);
      const row = d.rows.find((r) => r.kind === 'Intake' && r.name === st.intake);
      const list = asRepoList(d.spec(row) || {}, st.intake);
      for (const r of st.picked) if (!list.some((x) => x.repository.toLowerCase() === r.toLowerCase())) list.push({ repository: r });
      await saveRepoList(st.intake, c && c.shared, list, `read ${st.picked.join(', ')}`);
    } else {
      if (!st.credential) throw new Error('Pick the Credential of the server');
      const doc = { apiVersion: 'dop.hypersurgery.dev/v1alpha1', kind: 'Intake', metadata: { name: 'gitea', workspace: me.workspace }, spec: { type: 'gitea', credential: st.credential, labels: ['dop'], coordinator: 'coordinator', repositories: st.picked.map((r) => ({ repository: r })) } };
      const out = await api('POST', '/api/config/save', { doc, why: `read ${st.picked.join(', ')}` });
      toast(out && out.status === 'proposed' ? `Saved; it will apply after approval (#${out.id})` : 'Saved: it applies now');
    }
    repoAdd = null; refresh();
  }) }, 'Add the ticked');
  // Add lists what a Gitea server's token sees: on the Gitea row (a host without a Gitea intake has no Add here)
  const canAdd = !host || host === 'gitea';
  const out = [
    h('p', { class: 'sub small' }, 'For tickets (its issues with the intake\'s labels become tasks, and findings may be filed there), for knowledge (docs, memory) and for skills. One Gitea intake per server lists all of its repositories.'),
    shown.length ? h('div', { class: 'card', style: 'padding:6px 8px;overflow-x:auto' }, h('table', { class: 't', 'data-repos': String(shown.length) },
      h('thead', {}, h('tr', {}, ['Repository', 'Roles', 'Owner', 'Access', 'Last read', ''].map((x) => h('th', {}, x)))), h('tbody', {}, body)))
      : h('div', { class: 'empty', 'data-repos': '0' }, `No ${host ? `${REPO_HOSTS[host] || host} ` : ''}repository yet. ${canAdd ? 'Add one below, or list' : 'List'} a Service's repositories for its docs.`),
    kbLeft.length ? kbCards({ sources: kbLeft }, refresh) : null,
    canAdd ? h('details', { class: 'repo-add-fold', 'data-repo-add-fold': '', open: repoAdd ? '' : null }, h('summary', { class: 'btn small', 'data-repo-add-open': '' }, '+ Add repositories'),
      blk('repo-add', 'teal', h('h2', {}, 'Add repositories'),
        h('p', { class: 'sub' }, 'Pick the server\'s intake, list what its token sees, tick the repositories. They get the intake\'s labels and coordinator; change one in the intake.'),
        h('div', { class: 'row', 'data-repo-addform': '' }, pick, credSel, load),
        boxes, st.list ? h('div', { class: 'row' }, add) : null)) : null];
  return out;
}
/** A credential check in words: "ok", "failing", "not checked". */
const probeState = (p) => (!p ? 'unchecked' : p.ok ? 'ok' : p.checked === 'none' ? 'unchecked' : 'failing');
/** Feeds opened or folded by hand, kept while the page redraws: key → open. */
const feedOpen = new Map();
/** The tiles' items: dop itself, then each operator source with what the summary and its feed say of it. */
function opItems(fl, sum, feeds, store) {
  const by = new Map(((sum && sum.operators) || []).map((s) => [s.source, s]));
  const own = (sum && sum.own) || null;
  const dop = { key: 'devops', type: 'devops', name: 'dop', title: 'dop core', health: killed ? 'bad' : 'ok', why: killed ? 'stopped: Stop everything is on' : nowText(fl),
    version: ((document.querySelector('meta[name=dop-build]') || {}).content || '').replace('%DOP_BUILD%', '').slice(0, 7) || null, clusters: own ? [own] : [], crs: null, lastAt: null, perHour: null, s: null, feed: null, alerts: null };
  const ops = fl.operators.filter((o) => o.kind === 'Source').map((o) => {
    const s = by.get(o.name);
    const f = feeds && feeds.get(o.name);
    const am = o.type === 'alertmanager';
    const stale = am && o.enabled && o.read && o.read.stale ? o.read.stale : null;
    const health = stale ? 'warn' : s ? s.health : !o.enabled ? 'off' : o.read ? (o.read.ok ? (am && o.read.firing ? 'warn' : 'ok') : 'bad') : 'unknown';
    const why = stale || (s ? s.why : null) || (!o.enabled ? 'switched off' : am && o.read ? (o.read.stale || (o.read.ok ? (o.read.firing ? `${many(o.read.firing, 'alert')} firing` : 'nothing firing') : 'cannot read it')) : o.waiting.length ? `${many(o.waiting.length, 'task')} waiting for it` : opOf(o.type)[3] || 'on');
    const firing = s ? s.alerts.firing : am && o.read && o.read.ok ? o.read.firing || 0 : null;
    return { key: o.name, type: o.type, name: o.name, title: s ? s.title : am ? 'Alertmanager' : `${opOf(o.type)[1]} Operator`, health, why, version: s ? s.version : null, latest: s ? s.latest : null, update: !!(s && s.update),
      clusters: s ? s.clusters.map((c) => c.name) : [], crs: s && s.type !== 'alertmanager' ? s.crs.total : null, lastAt: s ? s.lastAt : (o.read && o.read.at) || null, perHour: s ? s.perHour : null, s, o, feed: f || null,
      alerts: { firing, open: s ? s.alerts.open : null }, waiting: o.waiting.length };
  });
  const kw = kwItem(store, dop.clusters);
  return kw ? [dop, kw, ...ops] : [dop, ...ops];
}

/**
 * Sources names an operator only when it fails (owner 2026-12-22): its health is failing or its feed fails. One
 * muted-amber line, "subnet-aws-org is failing — Fleet → Operators →", each name a link to its details; nothing when
 * all are fine.
 */
function opsFailLine(fl, sum, watched) {
  const all = opItems(fl, sum, new Map(watched.map((f) => [f.r.name, { st: f.st }])));
  const bad = all.filter((x) => x.health === 'bad' || (x.feed && x.feed.st === 'failing'));
  if (!bad.length) return null;
  const link = (x) => h('a', { href: opHref(x.key), 'data-op-failing': x.key, title: x.why }, x.name);
  return h('p', { class: 'opsfail', id: 'operators', 'data-ops-failing': String(bad.length) },
    bad.map((x, i) => [i ? (i === bad.length - 1 ? ' and ' : ', ') : '', link(x)]), bad.length === 1 ? ' is failing' : ' are failing',
    ' — ', h('a', { href: OPS_HOME, 'data-ops-fleet': '' }, 'Settings → Infrastructure → Operators →'));
}
/** A small strip of a feed's volume by hour (items read), errors as red marks at the foot. */
function volBars(x, label) {
  const n = x ? x.read.length : 24, bw = 120 / n;
  const top = x ? Math.max(1, ...x.read) : 1;
  const svg = sv('svg', { viewBox: '0 0 120 26', class: 'mini', role: 'img', 'aria-label': label, 'data-spark': '' }, sv('title', {}, label));
  svg.append(sv('rect', { x: 0, y: 25, width: 120, height: 1, fill: 'var(--line)' }));
  if (!x) return svg;
  x.read.forEach((r, i) => {
    if (r) { const hh = Math.max(1.5, (r / top) * 22); svg.append(sv('rect', { x: i * bw + bw * 0.15, width: bw * 0.7, y: 25 - hh, height: hh, fill: C_ONE, rx: 1 })); }
    if (x.errors[i]) svg.append(sv('rect', { x: i * bw + bw * 0.1, width: bw * 0.8, y: 22, height: 4, fill: C_ERR, rx: 1 }));
  });
  return svg;
}
/** An operator source is read by a poller, by code: "poller · N checks today · $0" (no model is called for it). */
function pollerCost(r, c) {
  if (r.kind !== 'Source' || !c || c.kind !== 'operator-read') return null;
  const runs = c.today ? c.today.runs : 0;
  return h('span', { class: 'muted', 'data-poller-cost': String(runs) }, ` · poller · ${runs} ${runs === 1 ? 'check' : 'checks'} today · ${c.today && c.today.tokens ? `${kilo(c.today.tokens)} tokens` : '$0'}`);
}
/** "240 ms", "1.4 s", "2 min": how long a look took. */
const lookMs = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : ms < 60e3 ? `${(ms / 1000).toFixed(ms < 10e3 ? 1 : 0)} s` : `${Math.round(ms / 60e3)} min`);
/**
 * The top of Sources (owner 2026-12-20: "one chart looks lonely"): the 24-hour chart of items read, stacked by kind of
 * feed, next to six small flip tiles in the calm Dusk look. Every number is plain counting by the pollers: no model call,
 * $0. Fronts: items read, poller checks, settled by code (the dedupe rate), handed on (the signal), feed health and
 * failed looks (with the median look time and the next look); each with a sparkline of 24 hours (health: its states).
 * Backs: the last 7 or 14 days and the top five feeds, each a link to how it is read.
 */
/** The 24 h numbers of Sources as one line; the chart and its six tiles inside, closed unless opened in this browser. */
function srcFold(hist, week, feeds, pl, count) {
  const ids = feeds.map((f) => feedPoller(pl, f.r.kind, f.r.name)).filter(Boolean).map((c) => c.id);
  const tot = (k) => ids.reduce((a, id) => a + (hist.components[id] ? sum(hist.components[id][k]) : 0), 0);
  const [R, N, M, E] = ['read', 'runs', 'byModel', 'errors'].map(tot);
  const d = h('details', { class: 'srcfold', 'data-src-fold': '', open: localStorage.getItem('dop-src-fold') === '1' ? '' : null,
    ontoggle: (e) => { localStorage.setItem('dop-src-fold', e.target.open ? '1' : '0'); if (e.target.open) for (const m of e.target.querySelectorAll('[data-spk], canvas')) if (m.wake) m.wake(); } },
    h('summary', { 'data-src-line': '' }, h('b', {}, 'Last 24 h: '),
      h('span', { 'data-n-read': String(R) }, `${kilo(R)} ${R === 1 ? 'item' : 'items'} read`), ' · ',
      h('span', { 'data-n-checks': String(N) }, `${kilo(N)} ${N === 1 ? 'check' : 'checks'}`), ' · ',
      h('span', { 'data-n-handed': String(M) }, `${kilo(M)} handed on`), ' · ',
      count.failing ? [h('span', { 'data-n-feeds-failing': String(count.failing), class: 'badc' }, `${count.failing} of ${feeds.length} feeds failing`), ' · '] : null,
      h('span', { 'data-n-silent': String(count.silent) }, `${count.silent} of ${feeds.length} feeds silent`), ' · ',
      h('span', { 'data-n-failed': String(E), class: E ? 'badc' : null }, `${kilo(E)} failed`),
      ' — ', h('span', { class: 'srcfold-more' }, 'Details')),
    sourcesPanel(hist, week, feeds, pl, count));
  return d;
}
function sourcesPanel(hist, week, feeds, pl, count) {
  const fed = feeds.map((f) => ({ f, c: feedPoller(pl, f.r.kind, f.r.name) })).filter((x) => x.c);
  const n = hist.at.length;
  const add = (h0, k, only) => fed.filter((x) => !only || x.f.r.kind === only).reduce((acc, x) => { const s = h0.components[x.c.id]; return s ? acc.map((v, i) => v + (s[k][i] || 0)) : acc; }, Array(h0.at.length).fill(0));
  const of = (k) => fed.map((x) => { const s = hist.components[x.c.id]; return { ...x, v: s ? sum(s[k]) : 0 }; });
  const top = (k, words) => of(k).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).map((x) => [x.f.r.name, words(x), pollerHref(x.c.id), { 'data-fb-feed': x.f.r.name }]);
  const days = (k) => (week ? add(week, k) : []);
  const read = add(hist, 'read'), runs = add(hist, 'runs'), errs = add(hist, 'errors'), code = add(hist, 'byCode'), model = add(hist, 'byModel');
  const R = sum(read), N = sum(runs), E = sum(errs), C = sum(code), M = sum(model);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  const at = (i) => h('b', {}, `${hm(hist.at[i])}`);
  const hourTip = (xs, w) => (i) => [at(i), ` ${String(xs[i])} ${w}`];
  const spark = (key, xs, label, color, tip) => spk(xs, { key: `src-${key}`, label, color, tip });
  const list = (key, rows, empty) => fbList(rows, { key: `src-${key}`, max: 5, empty });
  const chart = (key, label, xs, unit, color) => (week ? fbChart({ key: `src-${key}`, label, series: xs, unit, color }) : null);
  const go = (text, extra = {}) => ({ href: pollerHref(), openText: text, ...extra });
  const t = [];
  t.push(kpi({ 'data-kpi': 'src-read', 'data-n': String(R) }, ['Items read', h('span', {}, '24 h')], [kilo(R), h('small', {}, R === 1 ? 'item' : 'items')],
    [kdot('ok'), h('span', {}, `${kilo(Math.round(R / n))} an hour · ${kilo(sum(add(hist, 'read', 'Intake')))} from trackers, ${kilo(sum(add(hist, 'read', 'Source')))} from operators`)],
    spark('read', read, `Items read per hour, last 24 hours: ${R} in all`, 'var(--ok)', hourTip(read, 'read')),
    go('Open Pollers', { 'aria-label': `${R} items read in 24 hours. Open Pollers` }),
    fbBack('Items read', chart('read', 'Items read', days('read'), 'items read', 'var(--ok)'), list('read', top('read', (x) => kilo(x.v)), 'Nothing read in 24 hours.'))));
  t.push(kpi({ 'data-kpi': 'src-checks', 'data-n': String(N) }, ['Poller checks', h('span', { class: 'zero' }, '$0')], [kilo(N), h('small', {}, N === 1 ? 'check' : 'checks')],
    [kdot('ok'), h('span', {}, `in 24 h · plain code, no model call`)],
    spark('checks', runs, `Poller checks per hour, last 24 hours: ${N} in all, no model call`, 'var(--ok)', hourTip(runs, 'checks')),
    go('Open Pollers', { 'aria-label': `${N} poller checks in 24 hours at no AI cost. Open Pollers` }),
    fbBack('Checks by code, $0', chart('checks', 'Poller checks', days('runs'), 'checks, no model call', 'var(--ok)'), list('checks', top('runs', (x) => `${kilo(x.v)} · $0`), 'No check ran in 24 hours.'))));
  t.push(kpi({ 'data-kpi': 'src-settled', 'data-n': String(C) }, 'Settled by code', R ? [String(pct(C, R)), h('small', {}, '% of read')] : '–',
    [kdot('ok'), h('span', { title: 'Known, duplicate or filtered items: code settled them, the model never saw them' }, `${kilo(C)} known, duplicate or filtered · ${kilo(M)} new`)],
    spark('settled', code, `Items settled by code per hour, last 24 hours: ${C} of ${R} read`, 'var(--run)', (i) => [at(i), ` ${String(code[i])} of ${String(read[i])} settled${read[i] ? ` (${pct(code[i], read[i])}%)` : ''}`]),
    go('Open Pollers', { 'aria-label': `${pct(C, R)}% of the items read were settled by code. Open Pollers` }),
    fbBack('Settled by code', chart('settled', 'Settled by code', days('byCode'), 'settled, never sent to a model', 'var(--run)'), list('settled', top('byCode', (x) => `${kilo(x.v)} · ${pct(x.v, sum(hist.components[x.c.id].read))}%`), 'Nothing settled in 24 hours.'))));
  t.push(kpi({ 'data-kpi': 'src-signal', 'data-n': String(M) }, 'Handed on', [kilo(M), h('small', {}, M === 1 ? 'item' : 'items')],
    [kdot(M ? 'you' : 'ok'), h('span', { title: 'New tickets to triage, comments that wake a task, watches that ended' }, R ? `${pct(M, R)}% of read became tickets or wake-ups` : 'nothing read yet')],
    spark('signal', model, `Items handed on per hour, last 24 hours: ${M} of ${R} read`, 'var(--you)', (i) => [at(i), ` ${String(model[i])} handed on of ${String(read[i])} read`]),
    { href: '#inbox', openText: 'Open the Inbox', 'aria-label': `${M} items handed on in 24 hours. Open the Inbox` },
    fbBack('Handed on', chart('signal', 'Handed on', days('byModel'), 'handed on', 'var(--you)'), list('signal', top('byModel', (x) => kilo(x.v)), 'Nothing handed on in 24 hours.'))));
  const pend = feeds.filter((f) => f.o && f.o.pending).length;
  const off = count.paused + count.never;
  const bad = feeds.filter((f) => f.st === 'failing' || f.st === 'silent' || (f.o && f.o.pending));
  t.push(kpi({ 'data-kpi': 'src-health', 'data-n': String(count.flowing) }, 'Feeds healthy', feeds.length ? [String(count.flowing), h('small', {}, `of ${feeds.length}`)] : '0',
    count.failing ? [kdot('bad'), h('span', {}, `${count.failing} failing${count.silent ? ` · ${count.silent} silent` : ''}${pend ? ` · ${pend} wait${pend === 1 ? 's' : ''} for approval` : ''}`)]
      : count.silent || pend ? [kdot('you'), h('span', {}, [count.silent ? `${count.silent} silent` : '', pend ? `${pend} wait${pend === 1 ? 's' : ''} for approval` : ''].filter(Boolean).join(' · '))]
        : [kdot('ok'), h('span', {}, off ? `all on flow · ${off} off` : 'all flowing')],
    feeds.length ? segs2([...FEED_BAR.map(([k]) => ({ k, n: count[k], cls: { flowing: 'ok', silent: 'you', paused: 'wt', never: 'wt', failing: 'bad' }[k], words: FEED_STATE[k][1] }))],
      { label: 'Feeds by state', attr: 'data-src-seg' }) : null,
    { href: pollerHref(), openText: 'Open Pollers', 'aria-label': `${count.flowing} of ${feeds.length} feeds healthy. Open Pollers` },
    fbBack('Needs a look', null, list('health', bad.map((f) => [f.r.name, f.o && f.o.pending ? `proposal #${f.o.pending.id}` : FEED_STATE[f.st][1], f.c ? pollerHref(f.c.id) : cfgHref(f.r), { 'data-fb-feed': f.r.name }]), 'Every feed that is on flows.'))));
  const rec = fed.map((x) => ({ ...x, r: x.c.recent || null }));
  const timed = rec.filter((x) => x.r && x.r.medianMs !== null).map((x) => x.r.medianMs).sort((a, b) => a - b);
  const med = timed.length ? timed[Math.floor((timed.length - 1) / 2)] : null;
  const lastErr = Math.max(0, ...rec.map((x) => (x.r && x.r.lastErrorAt) || 0));
  const next = fed.filter((x) => x.c.on && x.c.everyMs && x.c.last).map((x) => Math.max(0, x.c.last.at + x.c.everyMs - Date.now()));
  const soon = next.length ? Math.min(...next) : null;
  const facts = [med !== null ? `median look ${lookMs(med)}` : null, soon !== null ? (soon < 5e3 ? 'next look now' : `next in ${lookMs(soon)}`) : null, lastErr ? `last ${shortAgo(lastErr)} ago` : null].filter(Boolean);
  t.push(kpi({ 'data-kpi': 'src-errors', 'data-n': String(E), ...(med !== null ? { 'data-median-ms': String(med) } : {}) }, 'Failed looks', [kilo(E), h('small', {}, 'in 24 h')],
    [kdot(E ? 'bad' : 'ok'), h('span', {}, facts.join(' · ') || 'none yet')],
    spark('errors', errs, `Failed looks per hour, last 24 hours: ${E} in all`, E ? 'var(--bad)' : 'var(--ok)', hourTip(errs, 'failed')),
    go('Open Pollers', { 'aria-label': `${E} failed looks in 24 hours. Open Pollers` }),
    fbBack('Slowest looks', chart('errors', 'Failed looks', days('errors'), 'failed looks', 'var(--bad)'),
      list('errors', rec.filter((x) => x.r && x.r.medianMs !== null).sort((a, b) => b.r.medianMs - a.r.medianMs).map((x) => [x.f.r.name, `${lookMs(x.r.medianMs)}${x.r.lastErrorAt ? ` · failed ${shortAgo(x.r.lastErrorAt)} ago` : ''}`, pollerHref(x.c.id), { 'data-fb-feed': x.f.r.name }]), 'No look was timed yet.'))));
  const stack = [{ label: 'tickets and chats', color: 'var(--run)', values: add(hist, 'read', 'Intake') }, { label: 'operators and alerts', color: 'var(--ok)', values: add(hist, 'read', 'Source') }, { label: 'failed looks', color: C_ERR, values: errs }];
  return h('section', { class: 'srcpanel', 'data-sources-chart': '', 'aria-label': 'What the sources read, last 24 hours' },
    barChart({ key: 'sources-24h', at: hist.at, step: hist.step || 'hour', h: 200, title: 'Items read, last 24 hours', desc: 'Every feed together, per hour, by kind; failed looks in brick. No model call: $0.',
      series: stack.filter((s, i) => i === 0 || sum(s.values) > 0), fmt: (v) => String(Math.round(v)) }),
    h('div', { class: 'ctl srcctl', role: 'group', 'aria-label': 'The sources in numbers, last 24 hours' }, t));
}
/**
 * An intake's tickets as a person counts them (owner 2026-12-31: "1924 tickets today" was 2 open tickets × 962 looks):
 * "2 open · 0 new today", the open ones of its last good look and the ones seen for the first time today.
 */
const ticketsNow = (c) => (c.tickets.open === null ? `${c.tickets.newToday} new today` : `${c.tickets.open} open · ${c.tickets.newToday} new today`);
/** When a poller looks next: its last look and how often it looks (every loop tick when it has no interval of its own). */
const nextLook = (c) => (!c.everyMs ? 'next look: every loop tick' : !c.last ? 'next look: soon' : c.last.at + c.everyMs <= Date.now() ? 'next look: now' : `next look ${hm(c.last.at + c.everyMs)}`);
/**
 * The feeds of Sources and of Fleet → Operators: one per Intake and Source with its switch (/api/settings/operators),
 * its poller (/api/pollers) and its resource; `row` draws one (its switch, approval, how it is read).
 */
async function feedsData() {
  const nul = (e) => { if (e.message === 'sign in') throw e; return null; };
  const [s, pl, d, props] = await Promise.all([api('GET', '/api/settings/operators'), api('GET', '/api/pollers?range=24h').catch(nul), resourceData(), api('GET', '/api/config/proposals').catch(() => [])]);
  // a new Source or Intake that is only proposed: not in force yet, so no feed; it shows here to approve (owner 2026-12-20)
  const fresh = (props || []).filter((p) => p.isNew && (p.kind === 'Source' || p.kind === 'Intake'));
  const proposedRow = (p) => h('div', { class: 'feed proposed', 'data-proposed-feed': `${p.kind}/${p.name}` }, proposalBox(p, { inbox: true }));
  const sw = Object.fromEntries(s.operators.map((o) => [`${o.kind}/${o.name}`, o]));
  const hist = pl && pl.history;
  const TRACKER = { gitea: 'Gitea issues', jira: 'Jira', linear: 'Linear', slack: 'Slack' };
  const intakeHow = (r) => { const x = d.spec(r) || {}; return [TRACKER[x.type] || x.type, x.repository, x.jql, (x.teams || []).length ? `teams ${x.teams.join(', ')}` : null, (x.labels || []).length ? `labels ${x.labels.join(', ')}` : null].filter(Boolean).join(' · '); };
  const feeds = d.rows.filter((r) => r.kind === 'Intake' || r.kind === 'Source').map((r) => {
    const o = sw[`${r.kind}/${r.name}`];
    const c = feedPoller(pl, r.kind, r.name);
    return { r, o, c, st: feedState(o, c, r), how: r.kind === 'Intake' ? intakeHow(r) : sourceHow(r, d.spec(r)) };
  }).sort((a, b) => FEED_ORDER.indexOf(a.st) - FEED_ORDER.indexOf(b.st) || a.r.name.localeCompare(b.r.name));
  const count = Object.fromEntries(FEED_ORDER.map((k) => [k, feeds.filter((f) => f.st === k).length]));
  /** One feed: its state, what it is, the last look, today's events, 24 h of volume, the last error, who switched it, its switch. */
  /** `tix`: the row on a system's card (owner 2026-12-22): one line, name · state · today · last, a quick switch and ›. */
  const row = ({ r, o, c, st, how }, tix) => {
    const x = c && hist ? hist.components[c.id] || null : null;
    const unit = (n) => `${n} ${c && c.unit ? (n === 1 ? c.unit : `${c.unit}s`) : n === 1 ? 'event' : 'events'}`;
    // an intake: its open tickets and the new ones (ticketsNow); the poller's own sums stay on its Pollers page
    const day = () => (c && c.tickets ? ticketsNow(c) : `${unit(c ? c.today.read : 0)} today`);
    let sw2 = null, pend = null;
    if (o && !o.pending) {
      const why = h('input', { type: 'text', placeholder: o.enabled ? 'why (kept in the history)' : 'why', 'aria-label': `why ${o.name}` });
      const btn = h('button', { class: o.enabled ? 'btn' : 'btn pri', 'data-sw': `${o.kind}/${o.name}`, title: o.impact }, o.enabled ? 'Turn off' : 'Turn on');
      btn.addEventListener('click', async () => { btn.disabled = true; try { await switchOp(o, !o.enabled, why.value); } catch (e) { failed(e); } finally { btn.disabled = false; } });
      sw2 = h('div', { class: 'sact' }, why, btn);
    }
    if (o && o.pending) {
      const mine = me && o.pending.by === me.name;
      const ok = h('button', { class: 'btn pri' }, 'Approve');
      ok.addEventListener('click', () => act(ok, () => api('POST', `/api/settings/proposals/${o.pending.id}/approve`, {}), `${o.name} is on`));
      pend = h('div', { class: 'pend' },
        `Proposal #${o.pending.id} by ${o.pending.by} (${ago(o.pending.at)}): turn on a connection that was never on. ${o.pending.why}`,
        mine && anyoneYou() ? selfNote() : null,
        mine && !anyoneYou() ? (soloYou() ? soloApprove(o.name, (confirm) => api('POST', `/api/settings/proposals/${o.pending.id}/approve`, { solo: true, confirm }), `${o.name} is on (self-approved, solo owner)`) : h('div', { class: 'row muted' }, 'Waiting for a second person: you cannot approve your own change.')) : decideRow(ok, (comment) => api('POST', `/api/settings/proposals/${o.pending.id}/reject`, { comment }), 'proposal rejected', `proposal ${o.pending.id}`));
    }
    const err = !o ? 'Not read: the resource needs a fix (open its settings).' : r.status === 'Invalid' ? `Needs a fix: ${(r.errors || []).join('; ')}` : c && c.last && !c.last.ok ? c.last.error || 'the last look failed' : null;
    const note = !err && o && o.enabled && (c ? (c.warn || !c.on) && c.why : true) ? (c ? c.why : 'No poller reads it yet: its connection is missing or it waits for the next loop.') : null;
    const owner = o && o.changed && o.changed.by !== 'import' ? o.changed : null;
    const label = `${r.name}, items read by hour, last 24 hours${x ? `: ${sum(x.read)} read, ${sum(x.errors)} errors` : ': nothing yet'}`;
    // folded: the name, its state, 24 h of volume and one line (the last error, or the last look); a click or Enter opens the rest
    const key = `${r.kind}/${r.name}`;
    const open = feedOpen.has(key) ? feedOpen.get(key) : !!(o && o.pending);
    const bodyId = `feedbody-${key.replace(/[^A-Za-z0-9_-]/g, '-')}`;
    const lastText = !c || !c.last ? 'not read yet' : `last ${c.kind === 'filter' || !c.everyMs ? 'event' : 'look'} ${ago(c.last.at)}`;
    const line = err ? h('span', { class: 'ferr', 'data-last-error': '' }, err)
      : o && o.pending ? h('span', { class: 'why' }, `proposal #${o.pending.id} waits for approval`)
        : h('span', {}, lastText, c ? ` · ${day()}` : '', pollerCost(r, c));
    const body = h('div', { class: 'fbody', id: bodyId, 'data-feed-body': '', hidden: open ? null : '' },
      how ? h('div', { class: 'muted' }, how) : null,
      h('div', { class: 'fstat' },
        h('span', { 'data-last-look': c && c.last ? (c.last.ok ? 'ok' : 'error') : 'never' }, lastText),
        // the poller's status in the row (owner 2026-12-29: Pollers is a details view of What dop reads): the next look, today's errors
        c && c.on && c.kind !== 'filter' ? h('span', { 'data-next-look': '' }, nextLook(c)) : null,
        c ? h('span', { 'data-today': String(c.today.read), ...(c.tickets ? { 'data-open': String(c.tickets.open ?? ''), 'data-new-today': String(c.tickets.newToday) } : {}) }, day()) : null,
        c && c.today.errors ? h('span', { class: 'ferr', 'data-errors-today': String(c.today.errors) }, many(c.today.errors, 'error') + ' today') : null,
        tix && c ? h('span', { class: 'pill zero', 'data-poller-zero': String(c.today.runs), title: 'Watched by a poller: plain code, no model call, no AI cost' }, `poller · ${num(c.today.runs)} ${c.today.runs === 1 ? 'check' : 'checks'} · $0`) : null,
        o && o.shared ? h('span', {}, 'shared') : null,
        owner ? h('span', { 'data-owner': owner.by }, `switched by ${owner.by}, ${ago(owner.at)}${owner.why ? `: ${owner.why}` : ''}`) : null),
      note ? h('div', { class: 'why', 'data-note': '' }, note) : null,
      o && o.waiting.length ? h('div', { class: 'fix' }, `Waiting for it: ${o.waiting.join(', ')}`) : null,
      h('div', { class: 'flinks' },
        c ? runNowPart(c) : null,
        c ? h('a', { href: pollerHref(c.id), 'data-poller-link': '', 'data-feed-link': '' }, 'Poller: how it is read') : null,
        h('a', { href: cfgHref(r), 'data-res': `${r.kind}/${r.name}`, ...(c ? {} : { 'data-feed-link': '' }) }, 'Settings'),
        r.kind === 'Source' ? (hasDash(r.type) ? h('a', { href: dashHref(r.type, r.name), 'data-dash': r.name }, 'Dashboard') : h('a', { href: opHref(r.name), 'data-dash': r.name }, 'Operators')) : null),
      sw2, pend);
    const head = tix ? h('button', { class: 'fhd tixhd', 'aria-expanded': String(open), 'aria-controls': bodyId, 'data-feed-head': '', title: how ? `${how}. Details, the switch and links` : 'Details, the switch and links' },
      // a column each (owner 2026-12-31: the name, its state, today and the last look ran over each other): the name cut
      // with an ellipsis and its full name on hover, the rest whole; on a phone the state and the numbers wrap under it
      h('b', { class: 'key', title: r.name }, r.name),
      h('span', { class: 'tixmeta' },
        h('span', { class: 'tixst' }, h('span', { class: `pill ${FEED_STATE[st][0]}`, 'data-state': st }, FEED_STATE[st][1]),
          o && o.pending ? h('span', { class: 'pill you', 'data-waiting-approval': String(o.pending.id) }, 'Waiting for approval') : null),
        h('span', { class: 'fline', 'data-feed-line': '' }, h('span', { class: 'tixtd' }, day()),
          h('span', { class: 'sr' }, ' · '), h('span', { class: 'tixlast' }, `last ${tix.last || '—'}`))),
      h('span', { class: 'fchev', 'aria-hidden': 'true' }))
    : h('button', { class: 'fhd', 'aria-expanded': String(open), 'aria-controls': bodyId, 'data-feed-head': '', title: open ? 'Fold' : 'Details, the switch and links' },
      r.kind === 'Intake' ? mono(r.type) : badge(r.type || r.kind, true),
      h('span', { class: 'fnm' }, h('b', { class: 'key' }, r.name), h('span', { class: `pill ${FEED_STATE[st][0]}`, 'data-state': st }, FEED_STATE[st][1]),
        o && o.pending ? h('span', { class: 'pill you', 'data-waiting-approval': String(o.pending.id) }, 'Waiting for approval') : null,
        c ? h('span', { class: 'pill zero', 'data-poller-zero': String(c.today.runs), title: 'Watched by a poller: plain code, no model call, no AI cost' }, `poller · ${num(c.today.runs)} ${c.today.runs === 1 ? 'check' : 'checks'} · $0`) : null),
      h('span', { class: 'fline', 'data-feed-line': '' }, line),
      h('span', { class: 'fspark' }, volBars(x, label)),
      h('span', { class: 'fchev', 'aria-hidden': 'true' }));
    head.addEventListener('click', () => {
      const now = head.getAttribute('aria-expanded') !== 'true';
      feedOpen.set(key, now);
      head.setAttribute('aria-expanded', String(now));
      head.title = now ? 'Fold' : 'Details, the switch and links';
      body.hidden = !now;
    });
    // on a card: the switch on the line (off at once; on a never-on intake it becomes a proposal, as below)
    const quick = tix && o && !o.pending ? (() => {
      const b = h('button', { class: `btn small tixsw${o.enabled ? '' : ' pri'}`, 'data-sw-quick': key, title: o.impact }, o.enabled ? 'Turn off' : 'Turn on');
      b.addEventListener('click', async () => { b.disabled = true; try { await switchOp(o, !o.enabled, ''); } catch (e) { failed(e); } finally { b.disabled = false; } });
      return b;
    })() : null;
    return h('div', { class: `feed${tix ? ' tixrow' : ''}${o && o.enabled ? '' : ' off'}${open ? ' open' : ''}`, 'data-feed': key, 'data-op': key, 'data-feed-state': st, 'data-switch': o ? (o.enabled ? 'on' : 'off') : 'none', hidden: feedFilter !== 'all' && st !== feedFilter ? '' : null },
      // the switch's place is kept on a line without one, so the switches and the arrows line up row by row
      tix ? h('div', { class: 'tixln' }, head, quick || h('span', { class: 'tixsw', 'data-sw-slot': '', 'aria-hidden': 'true' })) : head, body);
  };
  return { s, pl, d, hist, feeds, count, row, fresh, proposedRow };
}

/**
 * Connected → Tickets & alerts: what What dop reads had besides each system's readers (owner 2026-12-30: those are in
 * the systems' rows now): an operator that fails, readers not read yet or only proposed, readers on no system, cloud
 * accounts, the 24 h numbers and the page's links. `fd`: feedsData(); `groups`: the systems of the list.
 */
async function readsExtras(fd, groups) {
  if (!fd) return null;
  const nul = (e) => { if (e.message === 'sign in') throw e; return null; };
  const [conns, wk, fl, cloud, opSum] = await Promise.all([api('GET', '/api/connections').catch(nul), api('GET', '/api/pollers?range=14d').catch(nul),
    api('GET', '/api/fleet').catch(nul), api('GET', '/api/cloud').catch(nul), api('GET', '/api/operators/summary').catch(nul)]);
  const { s, pl, hist, feeds, count, row, fresh, proposedRow } = fd;
  // the counts of this page; the Inbox's feeds and pollers stay (or are read again next time when there are none)
  srcSum = { at: srcSum && srcSum.v.feeds ? srcSum.at : 0, v: { ...(srcSum ? srcSum.v : {}), ...count, all: s.operators.length } };
  feedFilter = 'all';
  const tickets = feeds.filter((f) => f.r.kind === 'Intake');
  const watched = feeds.filter((f) => f.r.kind === 'Source');
  const notRead = conns ? conns.intakes.filter((i) => !i.connected && i.type !== 'slack') : [];
  // a reader no system's row shows (no sign-in names it): listed here, so nothing that reads is out of sight
  const readNames = groups.flatMap((g) => g.reads.map((x) => [x.kind, x.name]));
  const onRows = { has: (k) => { const [kind, name] = k.split('/'); return readNames.some(([kk, n]) => kk === kind && (n === name || n.startsWith(`${name}-`))); } };
  // tickets on no row are listed here; an operator read on no row has its one home, Settings → Infrastructure → Operators
  const orphans = feeds.filter((f) => f.r.kind === 'Intake' && !onRows.has(`${f.r.kind}/${f.r.name}`));
  const opsElsewhere = feeds.filter((f) => f.r.kind === 'Source' && !onRows.has(`${f.r.kind}/${f.r.name}`)).length;
  return h('div', { class: 'cn-extras', 'data-cn-extras': '' },
    // only an operator (or its feed) that fails is named, one muted-amber line to its details
    fl ? opsFailLine(fl, opSum, watched) : null,
    notRead.map((i) => h('div', { class: 'pend', style: 'margin:10px 0 0', 'data-not-read': i.name }, `Tickets from ${i.name} are not read yet: ${i.note}.`)),
    fresh.map(proposedRow),
    tickets.length ? null : h('div', { class: 'empty', 'data-kind': 'Intake', style: 'margin-top:10px' }, 'No tickets are read yet. ', h('a', { href: `${CN_ADD}`, 'data-connect-link': '' }, 'Connect a tracker or a chat'), '.'),
    orphans.length ? [h('h3', { style: 'margin-top:16px' }, 'Read, on no system'), h('div', { class: 'srows', 'data-cn-orphan-reads': String(orphans.length) }, orphans.map((f) => row(f)))] : null,
    opsElsewhere ? h('p', { class: 'small muted', 'data-cn-ops-elsewhere': String(opsElsewhere) }, `${many(opsElsewhere, 'operator or alert source', 'operators and alert sources')} also read: `, h('a', { href: '#settings/infrastructure/operators' }, 'Settings → Infrastructure → Operators →')) : null,
    cloud && cloud.accounts.length ? cloudFeeds(cloud, pl) : null,
    // the numbers of 24 h, folded; open, they stay open
    hist && hist.total ? srcFold(hist, wk && wk.history, feeds, pl, count) : null,
    h('p', { class: 'muted srcfoot', 'data-sources-more': '', 'data-own-link': '' }, [['#settings/ai/agents', 'Agents', 'agents'], [SYS_CHECKS, 'Credential checks', 'health'], ['#settings/infrastructure/hyperhands', 'Hyperhands service', 'hyperhands'], ['#settings/access/tokens/mcp', 'MCP access', 'mcp']]
      .map(([href, t, k], i) => [i ? ' · ' : '', h('a', { href, [`data-foot-${k}`]: '', ...(k === 'hyperhands' ? { 'data-conn-hyperhands': '' } : k === 'mcp' ? { 'data-conn-mcp': '' } : {}) }, t)])));
}
/**
 * The title of Connections and its two tabs, Connected and Add: Add is the one way in to adding a system (owner
 * 2026-12-30: no second + Add a system). `tab`: 'connected' or 'add'; `o.n`, `o.look`: the systems connected and how many
 * need a look (counted where the list is read): the count as Inbox's tabs show theirs, the ones that need a look as a
 * small amber count beside it (its words in the tooltip).
 */
function cnHead(tab, o = {}) {
  const lookWords = o.look ? `${o.look} need${o.look === 1 ? 's' : ''} a look` : '';
  return [h('div', { class: 'phd', 'data-cn-head': '' }, h('h1', {}, 'Connections')),
    h('nav', { class: 'itabs cn-tabs', 'aria-label': 'Connections', 'data-cn-tabs': tab }, [['connected', 'Connected', '#connections'], ['add', 'Add', CN_ADD]].map(([k, label, href]) => h('a', { href, class: tab === k ? 'on' : null, 'aria-current': tab === k ? 'page' : null, 'data-cn-tab': k,
      title: k === 'connected' && o.look ? lookWords : k === 'add' ? 'What this machine has, then every system: sign-in, what dop reads and the tools for agents in one form, one save' : null }, label,
      k === 'connected' && o.n !== undefined ? h('span', { class: 'tabn mute', 'data-cn-n': String(o.n), 'aria-label': `${o.n} ${o.n === 1 ? 'system' : 'systems'}` }, String(o.n)) : null,
      k === 'connected' && o.look ? h('span', { class: 'tabn cn-look', 'data-cn-look': String(o.look), title: lookWords, 'aria-label': lookWords }, String(o.look)) : null)))];
}
/**
 * The right end of Connected's one line (owner 2026-12-30): its two views, by system or every sign-in for an audit (All
 * sign-ins and its Checks until 2026-12-30), as a small switch, and Pollers →. `o.signIns`: the sign-ins, counted on
 * Every sign-in.
 */
function cnViews(cur, o = {}) {
  return h('div', { class: 'cn-vbar' },
    h('div', { class: 'cn-views', role: 'group', 'aria-label': 'Connected: show', 'data-cn-views': '' },
      [['systems', 'By system', '#connections'], ['audit', 'Every sign-in', '#connections/audit']].map(([k, label, href]) => h('a', { class: cur === k ? 'on' : null, href, role: 'button', 'aria-pressed': String(cur === k), 'data-cn-view': k,
        title: k === 'audit' ? 'Every sign-in in one list, for an audit or a rotation; each is checked every 30 min' : null },
        label, k === 'audit' && o.signIns !== undefined ? [' ', h('span', { class: 'cn-vn', 'data-cn-sum-signins': String(o.signIns) }, String(o.signIns))] : null))),
    h('a', { class: 'cn-plink', href: typeof pollerHref === 'function' ? pollerHref() : '#connections/pollers', 'data-cn-pollers-link': '', title: 'How each is read: every poller, how often, where it runs, its calls and charts' }, 'Pollers →'));
}
/**
 * Where an address of Connections' five views (until 2026-12-30) is now, its query kept; null when it is a place of
 * today. #connections/systems → Connected; /sign-ins[/<filter>] → Every sign-in (audit); /reads[/sources] → Connected,
 * Tickets & alerts; /reads/pollers[/<id>] → the Pollers page; /repositories[?host=] → Code & repositories (that host's
 * row open at its repositories); /found → Add; /<system>[/<tab>] → its row open at that part.
 */
function cnOld(v, rest, q) {
  if (!v || v === 'audit' || v === 'add' || v === 'pollers' || v === 'mine') return null;
  if (v === 'systems') return `#connections${q || ''}`;
  if (v === 'sign-ins') return `#connections/audit${rest ? `/${rest}` : ''}${q || ''}`;
  if (v === 'reads' && /^pollers(\/|$)/.test(rest || '')) return `#connections/pollers${rest.slice('pollers'.length)}${q || ''}`;
  if (v === 'reads') return `#connections${qWith(q, { f: 'reads' })}`;
  if (v === 'repositories') { const host = new URLSearchParams((q || '').replace(/^\?/, '')).get('host'); return `#connections${qWith(q, { f: 'code', host: null, ...(host ? { open: host, part: 'repositories' } : {}) })}`; }
  if (v === 'found') return `${CN_ADD}${q || ''}`;
  return window.dopConnect ? window.dopConnect.systemHref(v, rest, q) : `#connections?open=${encodeURIComponent(v)}`;
}

// ---------------------------------------------------------------- Sources → Discover (docs/discover.md)
/**
 * Found on this machine: what the host helper read from the person's config files, names only, grouped; each finding
 * with its warnings and the resources it would propose. Ticked drafts become proposals of the usual approval path;
 * nothing is in force before it is approved, and nothing here approves. A re-run shows what is new, changed or gone
 * since the scan marked as seen. Instructions and memory files get a preview first: candidate facts with the node
 * each would go to, and what was dropped because it looks like a secret.
 */
let discPicks = null;
let discMem = null;
/** What the reader opened or folded, and the warning chip that filters; kept across redraws of this page. */
const discOpen = new Map();
const discRowOpen = new Set();
let discFilter = null;
/** The answer of the last Propose all on this page: "N proposals wait in Inbox → Needs you", kept across its redraws. */
let discAllDone = null;
/**
 * Propose all (owner 2026-12-30, docs/discover.md §3): every draft the server marks with `bulk.as` (safe, admin-looking
 * with mintTier W1, a secret in a file by reference) in ONE request of the usual propose path, after a confirm that
 * counts them and lists what is skipped (`bulk.skip`, and findings with nothing to propose) with its one action. Drafts
 * in force or waiting already carry no `bulk`, so nothing is proposed twice. Nothing here approves.
 * Self-contained: discAllBar(v, { picks, sync }) → the bar; discAllPicks(drafts) → the keys Select all ticks.
 */
const discAllPicks = (drafts) => [...new Set(drafts.filter((d) => d.bulk && d.bulk.as).map((d) => d.key))];
const DISC_NOTHING = { 'keychain-only': 'the token is in the system keychain, which dop cannot reach', 'secret-in-file': 'dop never reads that secret: add a connection (you paste it)', oauth: 'its OAuth sign-in stays in Claude Code', 'env-ref': 'the values come from your shell, which dop does not see', 'claude-ai': 'its sign-in stays in claude.ai: sign in in dop' };
function discAllPlan(v) {
  const pick = new Map();
  const skipped = [];
  for (const g of v.groups) for (const f of g.findings) {
    for (const d of f.drafts) {
      if (!d.bulk) continue;
      if (d.bulk.as) { if (!pick.has(d.key)) pick.set(d.key, d.bulk.as); } else skipped.push({ key: d.key, title: f.title, why: d.bulk.skip, action: d.bulk.action, finding: f.id });
    }
    if (!f.drafts.length) {
      const w = f.warnings.find((x) => x.action);
      if (w) skipped.push({ key: f.id, title: f.title, why: DISC_NOTHING[w.code] || `${DISC_WARN[w.code] || w.code}: nothing to propose`, action: w.action, finding: f.id });
    }
  }
  const n = (as) => [...pick.values()].filter((x) => x === as).length;
  return { picks: [...pick.keys()], safe: n('safe'), admin: n('admin'), secret: n('secret'), skipped };
}
const discSkipLine = (x) => h('li', { 'data-disc-all-skipped': x.key }, h('b', {}, x.title), `: ${x.why}`, x.action ? [' · ', h('a', { href: x.action.href, 'data-disc-all-skip-act': x.key }, x.action.label)] : null);
function discAllDialog(plan, from) {
  const n = plan.picks.length;
  const go = h('button', { class: 'btn pri', 'data-disc-all-confirm': '' }, `Propose ${String(n)}`);
  const cancel = h('button', { class: 'btn', 'data-disc-all-cancel': '' }, 'Cancel');
  const parts = [`${String(plan.safe + plan.secret)} safe${plan.secret ? ` (${String(plan.secret)} of them a secret in a file: dop references the file and key)` : ''}`,
    `${String(plan.admin)} admin-looking (each use waits for a person)`, `${String(plan.skipped.length)} skipped`];
  const d = h('dialog', { class: 'killdlg disc-alldlg', 'data-disc-all-dialog': '', 'aria-labelledby': 'discallttl' },
    h('h2', { id: 'discallttl' }, `Propose all ${many(n, 'finding')}?`),
    h('p', { 'data-disc-all-sum': '' }, `${String(n)} will be proposed: ${parts.join(', ')}.`),
    plan.skipped.length ? [h('p', { class: 'small' }, 'Skipped, each with what to do instead:'), h('ul', { class: 'disc-all-skip' }, plan.skipped.map(discSkipLine))] : null,
    h('p', { class: 'muted small' }, 'Nothing is approved here: each proposal waits in Inbox → Needs you for a person. The scan is marked as seen.'),
    h('div', { class: 'row' }, go, cancel));
  cancel.addEventListener('click', () => d.close());
  d.addEventListener('close', () => { d.remove(); if (from && from.isConnected) from.focus(); });
  go.addEventListener('click', () => act(go, async () => {
    const r = await api('POST', '/api/discover/propose', { picks: plan.picks });
    // what Propose all left out stays unticked: its one action is in the list, not a second Propose
    discPicks = new Set();
    discAllDone = { n: r.proposals.length, failed: r.failed, skipped: r.skipped.length, at: Date.now() };
    d.close();
  }, null));
  document.body.append(d);
  d.showModal();
  go.focus();
}
function discAllBar(v, o) {
  const plan = discAllPlan(v);
  const n = plan.picks.length;
  const all = h('button', { class: 'btn pri', 'data-disc-all': String(n), disabled: n ? null : '', title: n ? 'Every finding that can be proposed, after a confirm; nothing is approved' : 'Nothing new to propose: the rest is in force, waits, or needs a step of its own' }, `Propose all (${String(n)})`);
  all.addEventListener('click', () => discAllDialog(plan, all));
  const selAll = h('button', { type: 'button', class: 'linkbtn', 'data-disc-sel-all': '', disabled: n ? null : '' }, 'Select all');
  selAll.addEventListener('click', () => { for (const k of plan.picks) o.picks.add(k); o.sync(); });
  const selNone = h('button', { type: 'button', class: 'linkbtn', 'data-disc-sel-none': '' }, 'none');
  selNone.addEventListener('click', () => { o.picks.clear(); o.sync(); });
  const done = discAllDone && Date.now() - discAllDone.at < 10 * 60_000 ? discAllDone : null;
  return h('div', { class: 'disc-all', 'data-disc-all-bar': '' }, all,
    h('span', { class: 'disc-all-n' }, n ? `${String(plan.safe + plan.secret)} safe · ${String(plan.admin)} admin-looking${plan.skipped.length ? ` · ${String(plan.skipped.length)} skipped` : ''}` : 'Everything here is proposed, in force, or needs a step of its own'),
    h('span', { class: 'disc-all-sel' }, selAll, '/', selNone),
    done ? h('div', { class: 'disc-all-done', 'data-disc-all-done': String(done.n) }, h('span', { class: 'pill you' }, `${many(done.n, 'proposal')} wait${done.n === 1 ? 's' : ''}`), ' in ',
      h('a', { href: '#inbox/needs', 'data-disc-all-inbox': '' }, 'Inbox → Needs you'), ' for a person to approve.',
      done.failed.length ? h('span', { class: 'ferr' }, ` ${many(done.failed.length, 'could not be made', 'could not be made')}: ${done.failed[0]}`) : null) : null);
}
const DISC_PLAN = { new: ['run', 'new'], changed: ['you', 'changed'], same: ['', 'the same is in force'], invalid: ['bad', 'needs a fix'], waiting: ['you', 'waits for approval'] };
const DISC_WARN = { admin: 'Admin-looking', 'secret-in-file': 'Secret in a file', 'keychain-only': 'Keychain only', oauth: 'OAuth', 'static-keys': 'Long-lived keys', 'exec-plugin': 'Exec plugin', 'needs-image': 'Sandbox image', sse: 'Old transport', 'env-ref': 'From your shell', unreadable: 'Unreadable', 'claude-ai': 'claude.ai sign-in' };
/** The short chip of a warning on a row, and its plural in the summary line. */
const DISC_CHIP = { admin: ['⚠ admin', 'admin-looking', 'bad'], 'secret-in-file': ['🔑 secret in file', 'secrets in files', 'you'], 'keychain-only': ['keychain', 'keychain-only', 'you'], oauth: ['OAuth', 'OAuth sign-ins', ''], 'static-keys': ['long-lived keys', 'long-lived keys', 'you'], 'exec-plugin': ['exec plugin', 'exec plugins', ''], 'needs-image': ['sandbox', 'run in the sandbox', ''], sse: ['old transport', 'old transports', ''], 'env-ref': ['from your shell', 'from your shell', ''], unreadable: ['unreadable', 'unreadable', 'bad'], 'claude-ai': ['claude.ai connector', 'claude.ai connectors', ''] };
/** Connections → Found on this machine: the sign-ins of your CLIs, the open cards first, then everything with its state. */
function cliBlock(v) {
  if (!v) return null;
  if (!v.helper) return h('section', { class: 'dg', 'data-blk': 'cli-creds', 'data-cli-off': '' }, h('div', { class: 'dg-h static' }, h('b', {}, 'Sign-ins of your CLIs'), h('span', { class: 'dg-n' }, 'by reference, read-only by default')),
    h('div', { class: 'dg-b' }, v.note ? cliNote(v.note) : null, h('p', { class: 'muted small' }, 'dop asks gh, glab, git\'s credential helper, ~/.netrc and the Atlassian CLI who they are signed in as when it runs on your machine as you (', h('code', {}, 'dop local up --discover'), '). ', h('code', {}, 'dop discover --cli'), ' on your machine lists them, and a token stored in Connections works anywhere.'),
      cliStale(v)));
  const ph = v.personHelper && v.personHelper.configured ? h('p', { class: 'small', 'data-cli-helper': v.personHelper.online === false ? 'offline' : v.personHelper.online ? 'online' : 'unknown' },
    v.personHelper.online === false ? h('span', { class: 'pill bad' }, 'helper offline') : h('span', { class: 'pill ok' }, 'your helper'),
    v.personHelper.online === false ? ` ${v.personHelper.why || ''}` : ` dop connect shared ${many(v.personHelper.shared || 0, 'sign-in')} through ${v.personHelper.user ? `the helper of ${v.personHelper.user}` : 'a person\'s helper'}; dop asks it at use time.`) : null;
  const carded = new Set(v.cards.flatMap((c) => c.items.map((x) => x.id)));
  const rest = v.items.filter((x) => !carded.has(x.id));
  const rescan = h('button', { class: 'btn small', 'data-cli-rescan': '', disabled: v.canConnect ? null : '', title: 'Ask the CLIs again, also those whose keychain said no before (it may ask you once)',
    onclick: (e) => act(e.currentTarget, () => api('POST', '/api/cli-creds/scan', {}), 'asked the CLIs again') }, 'Scan again');
  const byState = (s) => rest.filter((x) => x.state === s);
  const fold = (s, title) => { const xs = byState(s); return xs.length ? h('details', { class: 'cli-fold', 'data-cli-fold': s, open: s === 'connected' ? '' : null }, h('summary', {}, `${title} (${xs.length})`), h('div', { class: 'cli-list' }, xs.map((x) => cliItem(x, { canConnect: v.canConnect, states: true, single: true })))) : null; };
  return h('section', { class: 'dg', 'data-blk': 'cli-creds' },
    h('div', { class: 'dg-h static' }, h('b', {}, 'Sign-ins of your CLIs'), h('span', { class: 'dg-n' }, v.at ? `asked ${ago(v.at)} · ${many(v.items.length, 'found', 'found')}` : 'not asked yet'), rescan),
    h('div', { class: 'dg-b' },
      v.note ? cliNote(v.note) : null, ph, cliStale(v),
      // the open cards are in Inbox → Needs you too: folded here, so the file findings below stay in view
      v.cards.length ? h('details', { class: 'cli-fold', 'data-cli-cards': String(v.cards.reduce((n, c) => n + c.items.length, 0)) },
        h('summary', {}, `To connect (${v.cards.reduce((n, c) => n + c.items.length, 0)}), also in Inbox → Needs you`), v.cards.map((c) => cliCard(c, { canConnect: v.canConnect }))) : null,
      fold('connected', 'Connected'), fold('new', 'Not connected'), fold('later', 'Not now'), fold('never', 'Never'),
      v.gone.length ? h('div', { class: 'pend', 'data-cli-gone': String(v.gone.length) }, v.gone.map((g) => h('div', {}, h('b', {}, `${g.credential}: source gone`), ` ${g.why}. `, h('a', { href: `#config/Credential/${encodeURIComponent(g.credential)}` }, 'Open →')))) : null,
      v.denied.length ? h('p', { class: 'muted small', 'data-cli-denied': v.denied.join(' ') }, `The keychain said no for ${v.denied.join(', ')}: dop does not ask it again by itself. Scan again asks once more.`) : null,
      v.skipped.length ? h('details', { class: 'cli-fold', 'data-cli-skipped': String(v.skipped.length) }, h('summary', {}, `Not read (${v.skipped.length})`), h('ul', {}, v.skipped.map((s) => h('li', { class: 'small' }, h('b', {}, s.what), ` ${s.why}`)))) : null,
      !v.items.length && !v.skipped.length ? h('p', { class: 'muted small' }, 'None of gh, glab, git\'s credential helper, ~/.netrc or the Atlassian CLI is signed in on this machine.') : null));
}
/** Stored copies that stopped working: run dop connect again. */
function cliStale(v) {
  const xs = v.stale || [];
  return xs.length ? h('div', { class: 'pend', 'data-cli-stale-list': String(xs.length) }, xs.map((x) => h('div', { class: 'small' }, h('b', {}, `${x.credential}: sign-in no longer works`), ` ${x.why}. Run `, h('code', {}, 'dop connect'), ' again in your terminal.'))) : null;
}

/**
 * Suggested from this machine (Found on this machine until 2026-12-30): the top of Connections → Add. Its parts, for
 * the Add tab to draw (connect.js); the actions are those of the old page.
 */
async function discoverParts() {
  let v;
  // the sign-ins of your CLIs (docs/cli-credentials.md) come first: what dop found at its start, for consent
  const cliP = api('GET', '/api/cli-creds').catch((e) => { if (e.message === 'sign in') throw e; return null; });
  try { v = await api('GET', '/api/discover'); } catch (e) {
    if (e.message === 'sign in') throw e;
    // a dop on a server sees no machine of a person (owner 2026-12-30: no scan block there): with no host helper and no
    // CLI helper there is nothing to suggest, and Add starts with the catalogue
    const cliV = await cliP;
    if (e.status === 404) return cliV && cliV.helper ? [cliBlock(cliV)] : [];
    return [cliBlock(cliV),
      h('div', { class: 'card', 'data-discover-off': '' }, h('p', {}, `The host helper did not answer: ${e.message}`),
          h('pre', { class: 'draft' }, 'dop discover --print     # what would be mounted (names only, no network)\ndop local up --discover        # start dop with them'),
          h('p', { class: 'muted' }, 'Only the known config files are mounted, read-only, never your home folder: no ~/.ssh key, no Claude transcript. dop keeps no password, key, token or second factor of yours: it connects to the credentials your CLIs already have.'))];
  }
  const sent = v.source === 'upload';
  const can = (d) => d.plan === 'new' || d.plan === 'changed';
  const all = v.groups.flatMap((g) => g.findings.flatMap((f) => f.drafts));
  if (!discPicks) discPicks = new Set(all.filter((d) => d.checked && can(d)).map((d) => d.key));
  for (const k of [...discPicks]) if (!all.some((d) => d.key === k && can(d))) discPicks.delete(k);
  const c = v.counts;
  const go = h('button', { class: 'btn pri', 'data-disc-propose': '' });
  const syncs = [];
  const sync = () => { go.textContent = discPicks.size ? `Propose ${many(discPicks.size, 'selected', 'selected')}` : 'Propose'; go.disabled = !discPicks.size; for (const s of syncs) s(); };
  go.addEventListener('click', () => act(go, async () => {
    const r = await api('POST', '/api/discover/propose', { picks: [...discPicks] });
    discPicks = null;
    toast(`${many(r.proposals.length, 'proposal')} wait${r.proposals.length === 1 ? 's' : ''} for approval${r.failed.length ? `; ${many(r.failed.length, 'could not be made', 'could not be made')}: ${r.failed[0]}` : ''}`);
  }));
  const seen = h('button', { class: 'btn', 'data-disc-seen': '', title: 'The next scan is compared with this one' }, 'Mark as seen');
  seen.addEventListener('click', () => act(seen, () => api('POST', '/api/discover/seen', {}), 'marked as seen'));
  const again = sent ? h('button', { class: 'btn', 'data-disc-forget': '', title: 'Forget the scan you sent; what was proposed from it stays', onclick: (e) => act(e.currentTarget, async () => { await api('POST', '/api/discover/forget', {}); discPicks = null; }, 'scan forgotten') }, 'Forget this scan')
    : h('button', { class: 'btn', 'data-disc-rescan': '', onclick: () => refresh() }, 'Scan again');
  // a warning in the details: one plain line, the colour only on its label
  const warnLine = (w) => h('div', { class: 'disc-warn', 'data-disc-warn': w.code }, h('b', {}, DISC_WARN[w.code] || w.code), ' ', w.text);
  const draftRow = (d) => {
    const ok = can(d);
    const box = h('input', { type: 'checkbox', 'aria-label': d.label, disabled: ok ? null : '', checked: discPicks.has(d.key) ? '' : null });
    box.addEventListener('change', () => { if (box.checked) discPicks.add(d.key); else discPicks.delete(d.key); sync(); });
    syncs.push(() => { box.checked = discPicks.has(d.key); });
    const p = DISC_PLAN[d.plan] || ['', d.plan];
    return h('label', { class: `disc-draft${ok ? '' : ' off'}`, 'data-disc-draft': d.key, 'data-disc-plan': d.plan },
      box, h('span', { class: 'dl' }, d.label,
        h('span', { class: `pill ${p[0]}`, 'data-plan': d.plan }, d.plan === 'waiting' ? `proposal #${d.pending} waits` : p[1]),
        ok ? h('span', { class: 'pill', title: d.tier === 'W1' ? 'a second person approves it (W1)' : 'any person approves it, you too' }, d.tier === 'W1' ? 'needs approval (W1)' : 'needs approval') : null,
        d.hostOnly ? h('span', { class: 'pill you', 'data-disc-hostonly': d.key, title: 'It asks the CLI on your machine for a short-lived credential at use time: that needs dop running there (dop local up --discover). Here, store a token in a connection instead.' }, 'needs dop on that machine') : null,
        d.errors && d.errors.length && d.plan === 'invalid' ? h('span', { class: 'ferr' }, d.errors[0]) : null,
        d.alternative ? h('a', { class: 'alt', href: d.alternative.href, 'data-disc-alt': d.key }, d.alternative.label) : null));
  };
  const codes = (f) => [...new Set(f.warnings.map((w) => w.code))];
  const shown = (f) => !discFilter || codes(f).includes(discFilter);
  // a finding: ONE line (box, name, path, chips, the action); a click shows the facts, the warnings and each proposal
  const row = (f) => {
    const mine = f.drafts.filter(can);
    const box = mine.length ? h('input', { type: 'checkbox', class: 'disc-box', 'aria-label': `Select: ${f.title}` }) : h('span', { class: 'disc-box', 'aria-hidden': 'true' });
    if (mine.length) {
      box.addEventListener('change', () => { for (const d of mine) { if (box.checked) discPicks.add(d.key); else discPicks.delete(d.key); } sync(); });
      syncs.push(() => { const n = mine.filter((d) => discPicks.has(d.key)).length; box.checked = n === mine.length; box.indeterminate = n > 0 && n < mine.length; });
    }
    const open = discRowOpen.has(f.id);
    const det = h('div', { class: 'disc-det', hidden: open ? null : '' },
      f.facts.length ? h('div', { class: 'disc-facts muted' }, f.facts.join(' · ')) : null,
      f.warnings.map(warnLine),
      f.drafts.length ? h('div', { class: 'disc-drafts' }, f.drafts.map(draftRow)) : null);
    const waits = f.drafts.length && f.drafts.every((d) => d.plan === 'waiting');
    const action = f.warnings.find((w) => w.action);
    const el = h('div', { class: `disc-f${open ? ' open' : ''}`, 'data-disc-finding': f.id, 'data-disc-change': f.change, 'data-disc-codes': codes(f).join(' '), hidden: shown(f) ? null : '' },
      h('div', { class: 'disc-r' }, box,
        h('button', { type: 'button', class: 'disc-t', 'aria-expanded': String(open), 'data-disc-open': f.id, onclick: () => {
          const now = !discRowOpen.has(f.id); if (now) discRowOpen.add(f.id); else discRowOpen.delete(f.id);
          det.hidden = !now; el.classList.toggle('open', now); el.querySelector('.disc-t').setAttribute('aria-expanded', String(now));
        } }, h('span', { class: 'wg-chev', 'aria-hidden': 'true' }), h('b', {}, f.title), h('span', { class: 'dpath' }, f.file)),
        h('span', { class: 'disc-chips' },
          f.change !== 'same' && v.seen ? h('span', { class: `pill ${f.change === 'new' ? 'run' : 'you'}`, 'data-disc-chg': f.change }, f.change) : null,
          codes(f).map((k) => h('span', { class: `pill ${(DISC_CHIP[k] || [])[2] || ''}`, 'data-disc-chip': k, title: DISC_WARN[k] || k }, (DISC_CHIP[k] || [k])[0])),
          f.drafts.length && f.drafts.every((d) => d.hostOnly) ? h('span', { class: 'pill you', 'data-disc-row-hostonly': '', title: 'It asks the CLI on your machine for a credential at use time: that needs dop running there (dop local up --discover).' }, 'needs dop on that machine') : null,
          waits ? h('span', { class: 'pill you' }, 'waits for approval') : mine.length ? h('span', { class: 'pill' }, mine.some((d) => d.tier === 'W1') ? 'needs approval (W1)' : 'needs approval') : null),
        action ? h('a', { class: 'disc-act-l', href: action.action.href, 'data-disc-action': action.code }, action.action.label) : null),
      det);
    return el;
  };
  const group = (g) => {
    const mine = g.findings.flatMap((f) => f.drafts.filter(can));
    const warns = g.findings.reduce((n, f) => n + f.warnings.length, 0);
    const match = g.findings.filter(shown).length;
    const open = discFilter ? match > 0 : discOpen.has(g.id) ? discOpen.get(g.id) : mine.some((d) => discPicks.has(d.key));
    const sel = h('span', { 'data-dg-sel': '' });
    syncs.push(() => { sel.textContent = `${mine.filter((d) => discPicks.has(d.key)).length} selected`; });
    const gAll = discAllPicks(mine);
    const gSel = gAll.length ? h('div', { class: 'dg-sel', 'data-dg-selbar': g.id },
      h('button', { type: 'button', class: 'linkbtn', 'data-dg-sel-all': g.id, onclick: () => { for (const k of gAll) discPicks.add(k); sync(); } }, `Select all (${gAll.length})`),
      h('button', { type: 'button', class: 'linkbtn', 'data-dg-sel-none': g.id, onclick: () => { for (const d of mine) discPicks.delete(d.key); sync(); } }, 'none')) : null;
    const body = h('div', { class: 'dg-b', hidden: open ? null : '' }, gSel, g.findings.map(row));
    const el = h('section', { class: 'dg', 'data-disc-group': g.id, 'data-open': String(open), hidden: discFilter && !match ? '' : null },
      h('button', { type: 'button', class: 'dg-h', 'aria-expanded': String(open), 'data-dg-toggle': g.id, onclick: () => {
        const now = body.hidden; discOpen.set(g.id, now); body.hidden = !now; el.dataset.open = String(now); el.querySelector('.dg-h').setAttribute('aria-expanded', String(now));
      } }, h('span', { class: 'wg-chev', 'aria-hidden': 'true' }), h('b', {}, g.title),
        h('span', { class: 'dg-n' }, `${g.findings.length} found`, mine.length ? [' · ', sel] : null, warns ? h('span', { class: 'dg-w' }, ` · ⚠ ${warns}`) : null)),
      body);
    return el;
  };
  // the warnings at a glance; a chip shows only the findings with that warning
  const byCode = {};
  for (const g of v.groups) for (const f of g.findings) for (const k of codes(f)) byCode[k] = (byCode[k] || 0) + f.warnings.filter((w) => w.code === k).length;
  const chip = (k) => h('button', { type: 'button', class: `disc-fchip${discFilter === k ? ' on' : ''}`, 'aria-pressed': String(discFilter === k), 'data-disc-filter': k, onclick: () => { discFilter = discFilter === k ? null : k; refresh(); } }, `${byCode[k]} ${byCode[k] === 1 ? (DISC_CHIP[k] || [k])[0].replace(/^⚠ |^🔑 /, '') : (DISC_CHIP[k] || [k, k])[1]}`);
  const order = Object.keys(DISC_CHIP).filter((k) => byCode[k]);
  const memBlock = sent ? h('p', { class: 'muted small', 'data-disc-mem-off': '' }, 'CLAUDE.md and memory notes are imported by dop on your own machine (dop local up --discover): their text stays there.')
    : h('section', { class: 'dg dg-mem', 'data-blk': 'discover-memory' },
    h('div', { class: 'dg-h static' }, h('b', {}, 'Instructions and memory → Knowledge'), h('span', { class: 'dg-n' }, 'candidate facts to review; secrets dropped first')),
    h('div', { class: 'dg-b', 'data-mem': '' }, discMem ? memView(discMem) : h('div', { class: 'disc-r' }, h('span', { class: 'muted small' }, 'Each CLAUDE.md section and memory note on the node its text names; your feedback and user notes stay yours.'), h('button', { class: 'btn', 'data-mem-preview': '', onclick: async (e) => { e.target.disabled = true; try { discMem = await api('GET', '/api/discover/memory'); refresh(); } catch (x) { failed(x); e.target.disabled = false; } } }, 'Preview the import'))));
  const list = h('div', { class: 'disc-list' }, v.groups.map(group));
  sync();
  const cliV = await cliP;
  return [cliBlock(cliV),
    h('p', { class: 'sub' }, sent ? 'Names only, from the scan you sent from your machine. dop never copies a password, key or token. Nothing is in force until approved.' : 'Names only, read from your config files; no network. dop never copies a password, key or token: a proposal refers to the sign-in that is there. Nothing is in force until approved.'),
    h('div', { class: 'disc-sum', 'data-disc-summary': '' },
      h('span', {}, h('b', {}, String(c.findings)), ' found'),
      v.seen ? [h('span', { 'data-disc-n': 'new' }, h('b', {}, String(c.new)), ' new'), h('span', { 'data-disc-n': 'changed' }, h('b', {}, String(c.changed)), ' changed'), h('span', { 'data-disc-n': 'removed' }, h('b', {}, String(c.removed)), ' removed')] : h('span', { class: 'muted' }, 'first scan'),
      h('span', { class: 'muted' }, `scanned ${ago(v.at)}${v.seen ? `, compared with ${ago(v.seen.at)}` : ''}`)),
    c.warnings ? h('div', { class: 'disc-wsum', 'data-disc-n': 'warnings' }, h('span', {}, h('b', {}, String(c.warnings)), ' warnings:'), order.map(chip), discFilter ? h('button', { type: 'button', class: 'linkbtn', onclick: () => { discFilter = null; refresh(); } }, 'show all') : null) : null,
    v.removed.length ? h('details', { class: 'disc-gone', 'data-disc-removed': '' }, h('summary', {}, `${v.removed.length} gone since the last scan`), h('ul', {}, v.removed.map((x) => h('li', { 'data-disc-gone': x.id }, x.title))), h('p', { class: 'muted small' }, 'What dop has from them stays until you remove it in Settings.')) : null,
    discAllBar(v, { picks: discPicks, sync }),
    list,
    v.problems.length ? h('div', { class: 'pend' }, `Could not read: ${v.problems.join('; ')}`) : null,
    memBlock,
    h('div', { class: 'disc-bar', 'data-disc-bar': '' }, h('span', { class: 'muted small' }, 'Every ticked item becomes a proposal; a person approves it.'), h('span', { class: 'disc-act' }, again, seen, go))];
}

function memView(m) {
  const pick = new Set(m.candidates.filter((x) => !x.imported && (x.node || x.as === 'preference')).map((x) => x.hash));
  const nodes = {};
  const texts = {};
  const btn = h('button', { class: 'btn pri', 'data-mem-import': '' });
  const drawBtn = () => { btn.textContent = pick.size ? `Import ${many(pick.size, 'piece')} to review` : 'Import'; btn.disabled = !pick.size; };
  drawBtn();
  btn.addEventListener('click', () => act(btn, async () => {
    const r = await api('POST', '/api/discover/memory/import', { items: [...pick].map((hash) => ({ hash, ...(nodes[hash] ? { node: nodes[hash] } : {}), ...(texts[hash] ? { text: texts[hash] } : {}) })) });
    discMem = await api('GET', '/api/discover/memory');
    toast(`${many(r.facts.length, 'fact')} wait${r.facts.length === 1 ? 's' : ''} under Knowledge → To review${r.preferences.length ? `; ${many(r.preferences.length, 'preference')} kept for you` : ''}${r.skipped.length ? `; ${many(r.skipped.length, 'skipped', 'skipped')}` : ''}`);
  }));
  const TYPE = { project: 'project → fact', reference: 'reference → doc link', feedback: 'feedback → your preference', user: 'user → your preference', instructions: 'CLAUDE.md → fact' };
  const cand = (x) => {
    const box = h('input', { type: 'checkbox', 'aria-label': x.title, disabled: x.imported ? '' : null, checked: pick.has(x.hash) ? '' : null });
    box.addEventListener('change', () => { if (box.checked) pick.add(x.hash); else pick.delete(x.hash); drawBtn(); });
    const sel = h('select', { 'aria-label': `node for ${x.title}`, 'data-mem-node': x.hash, disabled: x.imported ? '' : null },
      x.as === 'preference' ? h('option', { value: '' }, 'only you (your preferences)') : x.node ? null : h('option', { value: '' }, 'pick a node'),
      m.nodes.map((n) => h('option', { value: n.id, selected: n.id === x.node ? '' : null }, `${n.kind} ${n.title}`)));
    sel.addEventListener('change', () => { nodes[x.hash] = sel.value; });
    const ta = h('textarea', { rows: 3, 'aria-label': `text of ${x.title}`, 'data-mem-text': x.hash, hidden: '' }, x.text);
    ta.addEventListener('input', () => { texts[x.hash] = ta.value; });
    const edit = h('button', { type: 'button', class: 'btn', 'data-mem-edit': x.hash, onclick: () => { ta.hidden = !ta.hidden; } }, 'Edit');
    return h('div', { class: `disc-f${x.imported ? ' off' : ''}`, 'data-mem-cand': x.hash, 'data-mem-as': x.as },
      h('label', { class: 'disc-hd' }, box, h('b', {}, x.title), h('span', { class: 'pill' }, TYPE[x.type] || x.type), x.imported ? h('span', { class: 'pill ok', 'data-mem-imported': '' }, 'imported') : null),
      h('div', { class: 'disc-facts muted' }, x.text.length > 240 ? `${x.text.slice(0, 240)} …` : x.text),
      h('div', { class: 'row' }, h('span', { class: 'muted small' }, x.file), sel, x.imported ? null : edit), ta);
  };
  return [h('div', { class: 'disc-sum' }, h('span', {}, h('b', {}, String(m.candidates.length)), ' candidates'), h('span', {}, h('b', {}, String(m.skipped.length)), ' skipped'), h('span', { class: 'disc-act' }, btn)),
    m.candidates.map(cand),
    m.skipped.length ? h('div', { class: 'disc-skip', 'data-mem-skipped': '' }, h('b', {}, `Skipped (${m.skipped.length})`), h('ul', {}, m.skipped.map((s) => h('li', { 'data-mem-skip': '' }, `${s.title} (${s.file}): skipped, ${s.why}`)))) : null];
}

/** Sources → Feeds: the cloud accounts, each read by the cloud poller ($0); the details are on Servers & clusters → Clouds. */
function cloudFeeds(cloud, pl) {
  const poll = (a) => (pl && pl.components ? pl.components.find((x) => x.id === a.poller) || null : null);
  return [h('h3', {}, `Cloud accounts (${cloud.accounts.length})`),
    h('p', { class: 'muted' }, 'Read-only by federation: no key is stored; credentials of 15 minutes live in memory only. Check access and the templates: ', h('a', { href: CLOUD_SIGNIN }, 'Connections → Every sign-in'), '; what each read: ', h('a', { href: CLOUD_HOME, 'data-cloud-places': '' }, 'Servers & clusters → Clouds'), '.'),
    h('div', { class: 'srows', 'data-kind': 'CloudAccount' }, cloud.accounts.map((a) => {
      const c = poll(a);
      const st = cloudState(a);
      const line = a.readError ? h('span', { class: 'why', title: a.readError.error }, `last read did not work ${ago(a.readError.at)}`) : h('span', {}, a.inventory ? `last look ${ago(a.inventory.at)}` : c && c.why ? c.why : 'not read yet');
      return h('a', { class: 'feed', href: '#connections/audit/cloud', 'data-feed': `CloudAccount/${a.name}`, 'data-cloud-feed': a.name },
        h('span', { class: 'fhd', style: 'pointer-events:none' }, cloudMono(a.provider),
          h('span', { class: 'fnm' }, h('b', { class: 'key' }, a.name), h('span', { class: `pill ${st[0]}`, 'data-cloud-state': st[0] || 'none' }, st[1]),
            c ? h('span', { class: 'pill zero', 'data-poller-zero': String(c.today.runs), title: 'Read by a poller: plain code, no model call, no AI cost' }, `poller · ${c.today.runs} ${c.today.runs === 1 ? 'check' : 'checks'} · $0`) : null),
          h('span', { class: 'fline' }, line)));
    }))];
}

// ---------------------------------------------------------------- settings: operators
async function switchOp(o, on, why) {
  const r = await api('POST', `/api/settings/operators/${o.kind}/${encodeURIComponent(o.name)}`, { on, why: why || undefined });
  if (r.status === 'proposed') toast(`${o.name}: proposal #${r.id} waits for a second person`);
  else toast(`${o.name} is ${on ? 'on' : 'off'}${r.resumed && r.resumed.length ? `; continuing ${r.resumed.join(', ')}` : ''}`,
    () => act(document.body, () => api('POST', `/api/settings/operators/${o.kind}/${encodeURIComponent(o.name)}`, { on: !on, why: 'undo' }), `${o.name} is ${on ? 'off' : 'on'} again`));
  refresh();
}

/** One plain sentence per kind: why the group is on the Setup tab at all. */
const KIND_WHY = {
  Agent: 'Agents: each a role and the problems it solves, with what it may use.',
  Playbook: 'Recipes: a problem an agent solves, step by step.',
  ToolServer: 'Tool servers: the tools an agent may call, each with a risk tier.',
  ModelConfig: 'Models: which Claude model and route a stage uses.',
  ModelProvider: 'Model servers: your own models (vLLM, Ollama, OpenAI-compatible).',
  Credential: 'Credentials: secrets core holds; agents never see them.',
  Policy: 'Policy: what runs alone and what waits for approval.',
  Workspace: 'Workspace: this profile, its default model and the Policy it follows.',
  Intake: 'Intakes: the trackers and chats tickets are read from.',
  Source: 'Operator connections: other operators whose findings are read.',
};

/** The one-line summary of a resource in its group: what it is, without opening it. */
function resSummary(kind, s) {
  if (!s) return '';
  const tiers = (xs) => [...new Set(xs.map((t) => t.tier || 'R'))].join(', ');
  switch (kind) {
    case 'Agent': return `${s.role || 'task'} · ${s.model || 'default model'} · ${(s.tools || []).length ? `uses ${s.tools.map((t) => t.server).join(', ')}` : 'no tools'}`;
    case 'Playbook': { const st = s.steps || []; const w = st.filter((x) => x.tier && x.tier !== 'R').length; return `${s.title ? `${s.title} · ` : ''}${many(st.length, 'step')}${w ? `, ${w} that write` : ', read only'}`; }
    case 'ToolServer': return `${s.type}${(s.tools || []).length ? ` · ${many(s.tools.length, 'tool')} (${tiers(s.tools)})` : ' · all its read tools (R)'}`;
    case 'ModelProvider': return `${s.type === 'ollama' ? 'Ollama' : 'OpenAI-compatible'} · ${s.location === 'external' ? 'external' : 'your network'} · ${(s.models || []).map((m) => m.name).join(', ')}`;
    case 'ModelConfig': return `${s.model || 'claude-opus-5-6'} via ${String(s.model || 'claude-').startsWith('claude-') ? s.route || 'subscription' : 'own model'}${(s.use || []).length ? ` · for ${s.use.join(', ')}` : ''}`;
    case 'Credential': return `${s.type}${(s.repositories || []).length ? ` · ${s.repositories.join(', ')}` : ''}${s.mintTier === 'W1' ? ' · each use approved' : ''}`;
    case 'Policy': return Object.fromEntries(KIND_UI.Policy.fields[0].options)[s.autonomy || 'dry-run'] || s.autonomy;
    case 'Workspace': return `${s.title || ''}${s.title ? ' · ' : ''}follows Policy ${s.policy || 'default'}${s.model ? ` · model ${s.model}` : ''}`;
    default: return s.type || '';
  }
}

/** A group of one kind: the sentence of why, its items with a summary each, a form on click. */
function kindGroup(kind, d, open, inHead) {
  const ui = KIND_UI[kind];
  const mine = d.rows.filter((r) => r.kind === kind).sort((a, b) => a.name.localeCompare(b.name));
  const can = kind !== 'Workspace';
  const add = can && !inHead ? h('a', { class: 'btn', href: `#config/new/${kind}` }, '+ Add') : null;
  return h('details', { class: 'kgroup sfold', 'data-kind': kind, 'data-fold': kind, open: (setupFold[kind] ?? open ?? mine.length <= 3) ? '' : null, ontoggle: (e) => { if (setupFold[kind] !== e.target.open) keepFold(kind, e.target.open); } },
    h('summary', {}, h('span', { class: 'kt' }, `${ui.plural} (${mine.length})`), h('span', { class: 'muted', 'data-why': '' }, KIND_WHY[kind].replace(/^[^:]+: /, ''))),
    h('div', { class: 'khd' }, h('p', { class: 'muted' }, ui.what, ' ', h('span', { class: 'appr' }, ui.approval)), add),
    mine.length ? h('table', {}, h('tbody', {}, mine.map((r) => h('tr', { class: 'click', 'data-res': `${r.kind}/${r.name}`, onclick: () => { location.hash = cfgHref(r); } },
      h('td', { class: 'key' }, r.name), h('td', { class: 'muted', 'data-summary-line': '' }, resSummary(kind, d.spec(r)) || r.type || r.role || ''),
      h('td', { class: 'muted' }, r.workspace ? 'this profile' : 'shared'),
      h('td', { style: 'text-align:right;white-space:nowrap' }, r.status === 'Invalid' ? h('span', { class: 'pill bad', title: r.errors.join('\n') }, 'needs a fix') : h('span', { class: 'pill ok' }, 'ready'),
        r.pending ? h('span', { class: 'pill you', style: 'margin-left:6px' }, `#${r.pending} waits`) : null,
        r.secret && r.secret.set === false ? h('span', { class: 'pill bad', style: 'margin-left:6px' }, 'secret missing') : null))))) : h('div', { class: 'empty' }, 'None yet. ', can ? h('a', { href: `#config/new/${kind}` }, 'Add the first one') : null, can ? '.' : null));
}

/** What a Source reads, in words: which operator, and how (this cluster, servers, by address, pull or push). */
function sourceHow(r, s) {
  if (!s) return r.type || '';
  if (s.type === 'alertmanager') return s.alertmanager && s.alertmanager.receive ? 'Prometheus Alertmanager · pushes its webhook here' : 'Prometheus Alertmanager · read every minute';
  if (s.type === 'datadog') return s.datadog && s.datadog.receive ? 'Datadog · its Webhooks integration pushes here' : 'Datadog monitors · read every minute';
  const t = (OPS[s.type] || [])[1] ? `${OPS[s.type][1]} Operator` : s.type;
  const how = [s.inCluster ? 'in this cluster' : null, s.machines ? 'servers send reports' : null, s.endpoint ? 'by address' : null, (s.clusters || []).length ? `clusters ${s.clusters.join(', ')}` : null].filter(Boolean);
  return `${t}${how.length ? ` · ${how.join(' · ')}` : ''}`;
}
// a connection type: its glyph on its accent (the same marks as Connections); a type without one keeps its letters
const mono = (id) => (SYS_ICON[id] ? glyphTile(SYS_ICON[id][0], SYS_ICON[id][1]) : h('span', { class: 'mono', style: `background:${(BRAND[id] || ['', '#64676e'])[1]}`, 'aria-hidden': 'true' }, (BRAND[id] || ['?'])[0]));
// a subscription token has no free test call: the first answer shows whether it works
const untestable = (c) => c.provider === 'claude' && c.public.route === 'subscription';
const connState = (c) => (untestable(c) ? h('span', { class: 'pill', title: 'a subscription token has no free test call: ask something in the Chat' }, 'no test for it') : c.test ? h('span', { class: `pill ${c.test.ok ? 'ok' : 'bad'}`, 'data-test': c.test.ok ? 'ok' : 'failed' }, c.test.ok ? 'works' : 'test failed') : h('span', { class: 'pill' }, 'not tested'));
/** A group of Credentials or Tokens for dop, scrolled to when the address names it. */
const signGroup = (id, tone, title, badge, open, ...body) => {
  const s = blk(id, tone, h('span', {}, title, ' ', h('span', { class: 'pill', 'data-sign-badge': badge }, badge)), ...body);
  s.dataset.signGroup = id;
  if (open) setTimeout(() => s.scrollIntoView({ block: 'start' }), 0);
  return s;
};

// ---------------------------------------------------------------- Settings → Cloud accounts (SPEC §5.18)
const CLOUD_NAME = { aws: 'AWS', gcp: 'Google Cloud' };
const cloudMono = (p) => mono(p === 'gcp' ? 'gcloud' : 'aws');
/** "read-only ✓", "writes allowed", "not checked", "check failed": the state of one account from its last check. */
function cloudState(a) {
  const c = a.check;
  if (!a.enabled) return ['', 'off'];
  if (!c) return ['', 'not checked yet'];
  if (c.readOnly === 'no') return ['bad', 'writes allowed ✗'];
  if (c.ok) return ['ok', 'read-only ✓'];
  return ['bad', c.error ? 'check failed' : 'read-only not proven'];
}

/** What to do with a connection after it is stored: the resource that uses it, as a draft in the editor. */
function nextStep(c) {
  const m = (kind, name) => `apiVersion: dop.hypersurgery.dev/v1alpha1\nkind: ${kind}\nmetadata:\n  name: ${name}\n  workspace: ${me.workspace}\n`;
  const cred = (type, more) => `${m('Credential', c.name)}spec:\n  type: ${type}\n  source: { store: ${c.name} }\n${more || ''}`;
  const agents = 'Agents do not have it yet. Make a Credential, then name it in an Agent and its ToolServer.';
  const tickets = 'Core does not read tickets yet. Say which ones in an Intake.';
  return {
    aws: [agents, 'Make a Credential', cred('aws-sts', '  roleArn: arn:aws:iam::111111111111:role/devops-operator\n  ttl: 1h\n')],
    github: [agents, 'Make a Credential', cred('github-token')],
    'github-app': [agents, 'Make a Credential', cred('github-app', `  appId: ${c.public.appId}\n  repositories: ["my-repo"]\n  ttl: 1h\n`)],
    bitbucket: [agents, 'Make a Credential', cred('bitbucket-token')],
    git: [agents, 'Make a Credential', cred('git-https')],
    gitea: ['Nobody reads it yet. Make a Credential that lists the repositories, then a ToolServer (gitea) granted to the chat agent, or an Intake (gitea) to take tickets from issues.', 'Make a Credential', cred('gitea-token', '  repositories: ["owner/name"]\n')],
    jira: [tickets, 'Make an Intake', `${m('Intake', c.name)}spec:\n  type: jira\n  site: ${c.public.site}\n  jql: 'labels = devops AND statusCategory != Done'\n  coordinator: coordinator\n`],
    linear: [tickets, 'Make an Intake', `${m('Intake', c.name)}spec:\n  type: linear\n  teams: [ENG]\n  labels: [devops]\n  coordinator: coordinator\n`],
    claude: ['The model does not use it: it needs a ModelConfig with the same route (subscription or api). To give an API key to another agent, such as kagent, make a Credential and name it in that agent\'s ToolServer.', 'Make a Credential', cred('anthropic-api')],
    slack: ['The bot is not listening yet. Say where in an Intake, and invite the bot to those channels. It needs Socket Mode with the message events switched on in its Slack app.', 'Make an Intake', `${m('Intake', c.name)}spec:\n  type: slack\n  mode: socket\n  channels: auto\n  mentions: ['@devops']\n  reply: suggest\n  coordinator: coordinator\n`],
    azure: ['Stored for later: agents cannot use Azure yet.'],
    gcloud: ['Stored for later: agents cannot use Google Cloud yet.'],
    jenkins: ['Stored for later: agents cannot use Jenkins yet.'],
    ...Object.fromEntries(MON_PROVIDERS.map((id) => [id, ['Findings already link to it. For agents to query it, add a ToolServer of type monitoring and give it to the agents (a second person approves).', 'Make a ToolServer',
      `${m('ToolServer', 'monitoring')}spec:\n  type: monitoring\n  monitoring: { connections: [${c.name}] }\n  tools:\n    - { name: query, tier: R }\n    - { name: range, tier: R }\n    - { name: logs, tier: R }\n    - { name: dashboards, tier: R }\n    - { name: annotations, tier: R }\n`]])),
    alertmanager: ['Nothing reads it yet. Make a Credential that names it, then a Source of type alertmanager with that credential: core reads the firing alerts every minute.', 'Make a Credential', cred('alertmanager-auth')],
    datadog: ['Nothing reads it yet. Connect Datadog (Connections → + Connect a system → Datadog) or make a Credential that names it, then a Source of type datadog: core reads the monitors in Alert, Warn or No Data every minute.', 'Make a Credential', cred('datadog-auth')],
  }[c.provider];
}

/**
 * A stored connection: `arg` its name (#connection/<name>, from All sign-ins), or a new one when `fresh` names its
 * provider (#connections/add/other/<provider>[/<name>], a card of Connect a system; the name a credential expects, e.g.
 * a next step of a profile template, comes filled in). The old #connection/new… addresses land on Connect a system.
 */
async function viewConnection(arg, fresh) {
  const d = await api('GET', '/api/connections');
  const c = fresh ? null : d.connections.find((x) => x.name === arg);
  const wanted = fresh ? fresh.wanted : undefined;
  const p = d.providers.find((x) => x.id === (c ? c.provider : fresh ? fresh.provider : ''));
  const back = fresh ? crumbTrail(['Connections', '#connections'], ['Add', '#connections/add', { 'data-conn-back': '' }], p ? p.title : 'A stored connection')
    : crumbTrail(['Connections', '#connections'], ['Every sign-in', '#connections/audit/stored', { 'data-conn-back': '' }], arg);
  if (!p) { shell([back, h('div', { class: 'empty' }, 'No such connection.')]); return; }
  const taken = new Set(d.connections.map((x) => x.name));
  let free = wanted && /^[a-z0-9][a-z0-9-]{0,62}$/.test(wanted) ? wanted : p.id;
  for (let i = 2; taken.has(free); i++) free = `${wanted || p.id}-${i}`;
  const name = h('input', { type: 'text', 'data-field': 'name', value: c ? c.name : free, disabled: !!c, spellcheck: 'false', autocomplete: 'off' });
  const inputs = p.fields.map((f) => [f, h(f.multiline ? 'textarea' : 'input', { type: f.multiline ? null : f.secret ? 'password' : 'text', 'data-field': f.name, placeholder: f.placeholder, autocomplete: f.secret ? 'new-password' : 'off', spellcheck: 'false', value: c && !f.secret ? c.public[f.name] : null })]);
  const err = h('div', { class: 'err', role: 'alert' });
  const check = async (n, skip) => { if (skip) { toast(`${n} saved. A subscription token has no test: ask something in the Chat`); return; } const r = await api('POST', '/api/connections/test', { name: n }); toast(r.ok ? `${n} works: ${r.note}` : `${n}: ${r.note}`); };
  const save = h('button', { class: 'btn pri', id: 'connsave' }, 'Save and test');
  save.addEventListener('click', async () => {
    save.disabled = true;
    err.textContent = '';
    try {
      const r = await api('POST', '/api/connections/save', { name: name.value.trim(), provider: p.id, fields: Object.fromEntries(inputs.filter(([, e]) => e.value.trim()).map(([f, e]) => [f.name, e.value])) });
      for (const [f, e] of inputs) if (f.secret) e.value = '';
      await check(r.name, untestable(r));
      const to = `#connection/${encodeURIComponent(r.name)}`;
      if (location.hash === to) refresh(); else location.hash = to;
    } catch (e) { err.textContent = e.message; } finally { save.disabled = false; }
  });
  const test = h('button', { class: 'btn', id: 'conntest' }, 'Test');
  test.addEventListener('click', () => act(test, () => check(c.name)));
  if (c && untestable(c)) test.style.display = 'none';
  const del = h('button', { class: 'btn bad', id: 'conndel' }, 'Delete');
  del.addEventListener('click', () => { if (confirm(`Delete ${c.name}? The stored value is gone; to use it again you enter it again.`)) act(del, async () => { await api('POST', '/api/connections/delete', { name: c.name }); location.hash = '#connections/audit/stored'; }, `${c.name} deleted`); });
  const next = c && !c.usedBy.length ? nextStep(c) : null;
  shell([back, h('div', { style: 'display:flex;gap:12px;align-items:center;margin:6px 0' }, fresh && window.dopConnect ? window.dopConnect.mark(p.id) : mono(p.id), h('h1', { style: 'margin:0' }, c ? c.name : `Connect ${p.title}`), c ? connState(c) : null),
    h('p', { class: 'sub' }, p.what),
    c ? h('div', { class: 'card' }, h('div', {}, c.usedBy.length ? `Used by ${c.usedBy.join(', ')}.` : 'Not used yet.'),
      h('div', { class: 'muted' }, `v${c.version}, saved by ${c.updatedBy} ${ago(c.updatedAt)}`),
      c.test ? h('div', { class: c.test.ok ? 'muted' : 'err' }, `Test ${ago(c.test.at)}: ${c.test.note}`) : null,
      next ? h('div', { class: 'fix' }, next[0], next[1] ? h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn', id: 'connnext', onclick: () => { draftYaml = next[2]; location.hash = '#config/new'; } }, next[1])) : null) : null,
      h('div', { class: 'row' }, test, del)) : null,
    c && MON_PROVIDERS.includes(c.provider) ? [h('h2', {}, 'Try a query'), monTry(c)] : null,
    c ? h('h2', {}, 'Replace the credential') : null,
    h('div', { class: 'card form', 'data-draft': '' }, h('label', { class: 'sz-s', 'data-size': 's' }, 'Name', name),
      inputs.map(([f, e]) => { const z = fieldSize(f); return h('label', { class: z ? `sz-${z}` : null, 'data-size': z || null }, f.label, f.optional ? ' (optional)' : '', f.help ? h('span', {}, f.help) : null, e); }), err, h('div', { class: 'row' }, save))]);
}
