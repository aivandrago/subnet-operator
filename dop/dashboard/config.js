// dop · one resource in the editor (#config/<kind>/<name>, #config/new[/<kind>]): its form or YAML, the check, the
// save as a proposal, the gallery of new resources. A part of the page loaded when its address opens (UI_PARTS in
// shell.js); it uses the page's helpers, read when it runs.
'use strict';
/** A resource kind's glyph and accent: the header of its form and the cards of its templates. */
const KIND_GLYPH = { Intake: ['ticket', '#3d5a99'], Source: ['bell', '#a8501e'], Credential: ['key', '#5b6470'], ToolServer: ['wrench', '#56667a'], Agent: ['agent', '#3f6f8f'],
  Playbook: ['recipe', '#5a6b3a'], Policy: ['shield', '#6b4f8a'], ModelConfig: ['sparkle', '#b3552f'], ModelProvider: ['sparkle', '#6a5a8c'], OrgUnit: ['org', '#3f7a78'],
  Service: ['cube', '#56667a'], Workspace: ['org', '#3f7a78'], CloudAccount: ['cloud', '#2f6fe0'] };
const tplIcon = (t) => { const hit = (t.tags || []).map((g) => TAG_ICON[g]).find(Boolean) || KIND_GLYPH[t.kind] || ['plug', '#5b6470']; return glyphTile(hit[0], hit[1]); };
const kindIcon = (kind) => { const k = KIND_GLYPH[kind] || ['plug', '#5b6470']; return glyphTile(k[0], k[1]); };
/** The address of one recipe's failures (a row of Fail most, a recipe named on a task). */
const recipeFailHash = (name, days = 30) => whyFailHash(days, undefined, { recipe: name });
/** The Settings item a resource kind is listed in: a resource page goes back there. */
const KIND_HOME = { Policy: 'access/rules', Workspace: 'workspace/profiles',
  Playbook: 'ai/agents', Agent: 'ai/agents', ModelConfig: 'ai/models', ModelProvider: 'ai/models' };
/** Credentials, tool servers and what dop reads are parts of Connections (owner 2026-12-28): their editors go back there. */
const CN_HOME = { Credential: '#connections/audit', CloudAccount: '#connections/audit/cloud', ToolServer: '#connections', Intake: '#connections?f=reads', Source: '#connections?f=reads' };
/** OrgUnits and Services are nodes of the Knowledge Tree (owner 2026-12-31): their editors go back to that node (its id as the tree has it). */
const KB_NODE = { OrgUnit: 'org', Service: 'service' };
const kindHome = (kind, name) => (KB_NODE[kind] ? `#knowledge/tree${name ? `/${encodeURIComponent(`${KB_NODE[kind]}:${name}`)}` : ''}`
  : CN_HOME[kind] || (KIND_HOME[kind] ? `#settings/${KIND_HOME[kind]}` : '#settings'));
/** The first crumb of a resource page: Knowledge, Connections or Settings, by where its kind goes back to. */
const kindRoot = (href) => (href.startsWith('#knowledge') ? ['Knowledge', '#knowledge'] : href.startsWith('#connections') ? ['Connections', '#connections'] : ['Settings', '#settings']);
const kindHomeLabel = (kind) => (KB_NODE[kind] ? 'Knowledge Tree' : CN_HOME[kind] ? { Credential: 'Every sign-in', CloudAccount: 'Every sign-in', ToolServer: 'Connections', Intake: 'Tickets & alerts', Source: 'Tickets & alerts' }[kind] : KIND_HOME[kind] ? setAt(KIND_HOME[kind]).it.label : 'Settings');
/** "Copy to profile…" and "Move to profile…" on a resource's page. */
function transferBox(r, why) {
  const others = profiles.filter((p) => me && p.name !== me.workspace);
  if (!others.length || r.kind === 'Workspace') return null;
  const to = dd({ ariaLabel: 'Profile', attrs: { 'data-transfer-to': '' }, options: others.map((p) => ({ value: p.name, label: p.title, hint: p.name })) });
  const run = (mode) => {
    const b = h('button', { class: 'btn', [`data-${mode}-to`]: '' }, mode === 'copy' ? 'Copy to profile…' : 'Move to profile…');
    b.addEventListener('click', () => {
      const target = to.value;
      if (mode === 'move' && !confirm(`Move ${r.kind}/${r.name} to ${target}? It is deleted here once a second person approves the move.`)) return;
      act(b, async () => {
        const x = await api('POST', '/api/config/transfer', { kind: r.kind, name: r.name, shared: !r.workspace, to: target, mode, why: why.value || undefined });
        toast(x.status === 'proposed' ? `Proposed (#${x.id}): ${mode === 'move' ? 'the move' : `the copy in ${target}`} waits for a second person` : `Copied to ${target}${x.placeholder ? `: enter the connection ${x.placeholder} again there` : ''}`);
      });
    });
    return b;
  };
  return h('div', { class: 'row', 'data-transfer': '' }, h('span', { class: 'muted' }, 'Other profile: '), to, run('copy'), run('move'),
    h('span', { class: 'muted small' }, r.kind === 'Credential' ? 'The secret is not copied: its connection is entered again there.' : 'Saved there by its own rules.'));
}
const NAME_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

let refs = { rows: [], conns: [] };
async function loadRefs() {
  const [rows, conns] = await Promise.all([api('GET', '/api/config/resources'), api('GET', '/api/connections').then((d) => d.connections.map((c) => c.name)).catch(() => [])]);
  refs = { rows, conns };
  return refs;
}
const freeName = (kind, base) => { let n = base; for (let i = 2; refs.rows.some((r) => r.kind === kind && r.name === n); i++) n = `${base}-${i}`; return n; };
let checkT;

// paths in spec: "limits.maxTurns"
const getP = (o, p) => p.split('.').reduce((a, k) => (a && typeof a === 'object' ? a[k] : undefined), o);
function setP(o, p, v) {
  const ks = p.split('.');
  const stack = [o];
  for (const k of ks.slice(0, -1)) { const c = stack[stack.length - 1]; if (!c[k] || typeof c[k] !== 'object') c[k] = {}; stack.push(c[k]); }
  const last = stack[stack.length - 1];
  if (v === undefined) delete last[ks[ks.length - 1]]; else last[ks[ks.length - 1]] = v;
  // drop objects left empty
  for (let i = ks.length - 2; i >= 0; i--) if (!Object.keys(stack[i + 1]).length) delete stack[i][ks[i]];
}
const needed = (f, s) => (typeof f.req === 'function' ? f.req(s) : !!f.req);
const empty = (v) => v === undefined || v === '' || (Array.isArray(v) && !v.length);

/** A field's problem in plain words, before the server is asked. */
function fieldProblem(f, s) {
  const v = getP(s, f.k);
  if (empty(v)) return needed(f, s) ? 'Fill this in.' : '';
  if (f.pattern && typeof v === 'string' && !f.pattern[0].test(v)) return f.pattern[1];
  if (f.type === 'number' && (typeof v !== 'number' || Number.isNaN(v))) return 'A number.';
  if (f.type === 'rows' && Array.isArray(v)) {
    for (const [i, row] of v.entries()) for (const c of f.cols) if ((!c.when || c.when(s)) && ['name', 'id', 'do', 'server'].includes(c.k) && empty(row[c.k])) return `Row ${i + 1}: fill in “${c.label}”.`;
    if (f.k === 'tools' && v.some((t) => t.tier === undefined && !['kubernetes', 'gitea'].includes(s.type))) return 'Choose a tier for every tool: there is no default, guessing could let a tool write.';
  }
  return '';
}

function refOptions(f, s) {
  const t = f.refType ? f.refType(s) : null;
  return refs.rows.filter((r) => r.kind === f.ref && r.status !== 'Invalid' && (!t || r.type === t) && (!f.refRole || r.role === f.refRole)).map((r) => r.name);
}

function input(f, s, set, col) {
  const v = col ? col.v : getP(s, f.k);
  const key = col ? col.key : f.k;
  const t = f.type || 'text';
  const attrs = { 'data-field': key, 'aria-label': f.label };
  let e;
  if (t === 'select' || t === 'ref' || t === 'conn') {
    const opts = t === 'select' ? f.options : (t === 'ref' ? refOptions(f, s) : refs.conns).map((n) => [n, n]);
    const known = opts.some(([x]) => x === v);
    const blank = f.blank || (f.def ? `default: ${f.def}` : needed(f, s) ? '(choose)' : '(none)');
    // "dry-run: plans only" → the value as the label, what it means as the muted line under it
    const opt = ([x, l]) => { const m = /^(.+?): (.+)$/.exec(l); return m ? { value: x, label: m[1], hint: m[2] } : { value: x, label: l }; };
    e = dd({ ariaLabel: f.label, value: v === undefined ? '' : String(v), attrs: { 'data-field': key }, placeholder: blank,
      options: [{ value: '', label: blank }, ...opts.map(opt), v !== undefined && v !== '' && !known ? { value: String(v), label: `${v} (not found)` } : null] });
    e.addEventListener('change', () => set(e.value === '' ? undefined : e.value, true));
  } else if (t === 'list' && f.ref && !col && refOptions(f, s).length) {
    // several names of one kind (the tool servers that come with it): chips from what the profile has
    const now = Array.isArray(v) ? v.map(String) : [];
    const known = refOptions(f, s);
    e = dd({ ariaLabel: f.label, multiple: true, value: now, placeholder: 'None', attrs: { 'data-field': key },
      options: [...known.map((n) => ({ value: n, label: n })), ...now.filter((n) => !known.includes(n)).map((n) => ({ value: n, label: `${n} (not found)` }))] });
    e.addEventListener('change', () => { const xs = e.values; set(xs.length ? xs : undefined, true); });
  } else if (t === 'textarea') {
    e = h('textarea', { ...attrs, spellcheck: 'false', style: 'min-height:140px;font-size:13px' });
    e.value = v === undefined ? '' : String(v);
    e.addEventListener('input', () => set(e.value.trim() === '' ? undefined : e.value, false));
  } else if (t === 'bool') {
    e = h('input', { ...attrs, type: 'checkbox' });
    e.checked = v === true;
    e.addEventListener('change', () => set(e.checked ? true : undefined, false));
  } else {
    const list = t === 'list' || (t === 'chan' && Array.isArray(v));
    e = h('input', { ...attrs, type: 'text', placeholder: f.ph || (f.def ? `default: ${f.def}` : list ? 'comma separated' : ''), list: t === 'combo' ? `dl-${key}` : null, spellcheck: 'false', autocomplete: 'off' });
    e.value = v === undefined ? '' : list && Array.isArray(v) ? v.join(', ') : String(v);
    e.addEventListener('input', () => {
      const raw = e.value.trim();
      let out;
      if (raw === '') out = undefined;
      else if (t === 'number') out = Number(raw);
      else if (t === 'list') out = raw.split(',').map((x) => x.trim()).filter(Boolean);
      else if (t === 'chan') out = raw === 'auto' ? 'auto' : raw.split(',').map((x) => x.trim()).filter(Boolean);
      else out = t === 'text' || t === 'combo' ? e.value : raw;
      set(out, false);
    });
    if (t === 'combo') return [e, h('datalist', { id: `dl-${key}` }, f.options.map((o) => h('option', { value: o })))];
  }
  return e;
}

function rowsField(f, s, rerender) {
  const record = !!f.record;
  const raw = getP(s, f.k);
  const rows = record ? Object.entries(raw || {}).map(([k, r]) => ({ _k: k, ...r })) : (raw || []).map((r) => ({ ...r }));
  const write = (redraw) => {
    const out = record ? (rows.length ? Object.fromEntries(rows.map(({ _k, ...r }) => [_k || '', r])) : undefined) : rows.length ? rows : undefined;
    rerender(out, redraw);
  };
  const cols = f.cols.filter((c) => !c.when || c.when(s));
  const body = rows.map((row, i) => h('tr', {}, cols.map((c) => h('td', { class: c.wide ? 'wide' : '' }, input({ ...c, def: undefined }, s, (v) => {
    if (v === undefined) delete row[c.k]; else row[c.k] = c.type === 'list' && typeof v === 'string' ? [v] : v;
    write(false);
  }, { v: row[c.k], key: `${f.k}.${i}.${c.k}` }))),
  h('td', {}, h('button', { class: 'btn', title: 'remove', 'aria-label': `remove row ${i + 1}`, onclick: () => { rows.splice(i, 1); write(true); } }, '×'))));
  return h('div', {},
    rows.length ? h('table', { class: 'rows' }, h('thead', {}, h('tr', {}, cols.map((c) => h('th', {}, c.label)), h('th', {}))), h('tbody', {}, body)) : h('div', { class: 'muted' }, f.def ? `None listed: ${f.def}.` : 'None yet.'),
    h('button', { class: 'btn', 'data-add': f.k, style: 'margin-top:6px', onclick: () => { rows.push({ ...(f.add || {}) }); write(true); } }, '+ Add'));
}

function renderForm(box) {
  const ui = KIND_UI[ed.kind];
  const d = ed.doc || {};
  if (!d.spec || typeof d.spec !== 'object') d.spec = {};
  const s = d.spec;
  const meta = d.metadata || {};
  const changed = (redraw) => { if (redraw) renderForm(box); else markProblems(); scheduleCheck({ doc: ed.doc }); };
  const fieldBox = (f, control) => { const z = f.type === 'rows' ? '' : fieldSize(f); return h('div', { class: `fld${z ? ` sz-${z}` : ''}`, 'data-fieldbox': f.k, 'data-size': z || null },
    h('label', {}, f.label, needed(f, s) ? h('em', { title: 'needed' }, ' *') : null, f.help ? h('span', { class: 'help' }, f.help) : null, control),
    h('div', { class: 'ferr', role: 'alert' })); };
  const nameIn = h('input', { type: 'text', 'data-field': 'metadata.name', 'aria-label': 'Name', spellcheck: 'false', autocomplete: 'off' });
  nameIn.value = meta.name || '';
  nameIn.disabled = !!ed.res;
  nameIn.addEventListener('input', () => { ed.doc.metadata = { ...(ed.doc.metadata || {}), name: nameIn.value.trim() }; changed(false); });
  const basics = [fieldBox({ k: 'metadata.name', label: 'Name', type: 'name', req: true, help: ed.res ? 'A name cannot change; make a new resource instead.' : 'Lower case letters, digits and dashes, e.g. gitea-issues.' }, nameIn)];
  const more = [];
  if (!ui) { box.replaceChildren(h('div', { class: 'empty' }, 'No form for this kind: use Advanced.')); return; }
  for (const f of ui.fields) {
    if (f.when && !f.when(s)) continue;
    const control = f.type === 'rows' ? rowsField(f, s, (v) => { setP(s, f.k, v); changed(true); })
      : input(f, s, (v, redraw) => { setP(s, f.k, v); changed(redraw || f.k === 'type' || f.k === 'route' || f.k === 'role'); });
    (f.more && !needed(f, s) && empty(getP(s, f.k)) ? more : basics).push(fieldBox(f, control));
  }
  if (!ed.res && ed.kind !== 'Workspace') {
    const sh = h('input', { type: 'checkbox', 'data-field': 'shared' });
    sh.checked = !!ed.shared;
    sh.addEventListener('change', () => { ed.shared = sh.checked; if (ed.doc.metadata) delete ed.doc.metadata.workspace; scheduleCheck({ doc: ed.doc }); });
    more.push(h('div', { class: 'fld' }, h('label', { class: 'inline' }, sh, ' Shared with every profile', h('span', { class: 'help' }, `Off: it belongs to the profile “${me ? me.workspace : ''}” only.`))));
  }
  const yamlOnly = ed.kind === 'Playbook' && (s.steps || []).some((x) => x.change || x.output) ? 'Some steps have a change or an output: those are edited in Advanced.' : ed.kind === 'Credential' && s.hosts ? 'SSH hosts are edited in Advanced.' : null;
  const panel = ui.panel ? ui.panel(s, changed) : null;
  box.replaceChildren(h('div', { class: 'card form2' }, basics, panel, yamlOnly ? h('div', { class: 'fix' }, yamlOnly) : null,
    more.length ? h('details', { class: 'more', open: ed.moreOpen ? '' : null, ontoggle: (e) => { ed.moreOpen = e.target.open; } }, h('summary', {}, `More options (${more.length})`), more) : null));
  markProblems(box);
}

/** Problems next to their field: first what the form sees, then what the server said. */
function markProblems(root) {
  const s = (ed.doc && ed.doc.spec) || {};
  const ui = KIND_UI[ed.kind];
  const server = {};
  for (const p of (ed.check && ed.check.errors) || []) {
    const i = p.indexOf(': ');
    if (i < 0) continue;
    const path = p.slice(0, i).replace(/^\//, '').replace(/\//g, '.');
    const m = /^spec\.([A-Za-z]+)/.exec(path);
    const msg = p.slice(i + 2).replace(/^required(: )?/, '') || 'Fill this in.';
    if (path === 'metadata.name') server['metadata.name'] = msg;
    else if (m) { const f = ui && ui.fields.find((x) => x.k === m[1] || x.k.startsWith(`${m[1]}.`)); if (f) server[f.k] = server[f.k] || msg; }
  }
  ed.clientProblems = 0;
  for (const box of (root || document.getElementById('edform') || document).querySelectorAll('[data-fieldbox]')) {
    const k = box.dataset.fieldbox;
    let msg = '';
    if (k === 'metadata.name') { const n = ((ed.doc || {}).metadata || {}).name || ''; msg = !n ? 'Fill this in.' : NAME_RE.test(n) ? '' : 'Use lower case letters, digits and dashes, e.g. gitea-issues.'; }
    else { const f = ui && ui.fields.find((x) => x.k === k); if (f) msg = fieldProblem(f, s); }
    if (msg) ed.clientProblems++;
    const show = msg || server[k] || '';
    box.classList.toggle('bad', !!show);
    box.querySelector('.ferr').textContent = show;
  }
  const save = document.getElementById('edsave');
  if (save && ed.tab === 'form' && ed.clientProblems) save.disabled = true;
}

function scheduleCheck(input) {
  clearTimeout(checkT);
  checkT = setTimeout(async () => {
    try {
      const c = await api('POST', '/api/config/check', { ...input, ...(ed.shared ? { shared: true } : {}) });
      ed.check = c;
      // the form edits ed.doc in place: a check of the YAML replaces it only while the YAML is being edited
      if (c.doc && input.yaml !== undefined && (ed.tab === 'yaml' || !ed.doc)) ed.doc = c.doc;
      if (!ed.kind && c.kind) ed.kind = c.kind;
      if (c.yaml && input.doc !== undefined) ed.yaml = c.yaml;
      renderCheck();
    } catch (e) { toast(e.message); }
  }, 250);
}

function renderCheck() {
  const box = document.getElementById('edcheck');
  const save = document.getElementById('edsave');
  if (!box || !ed.check || !save) return;
  const c = ed.check;
  const problems = [...c.errors, ...c.breaks.map((b) => `breaks ${b}`)];
  save.disabled = !c.ok || c.unchanged || (ed.tab === 'form' && ed.clientProblems > 0);
  save.textContent = c.tier === 'W1' && !c.unchanged ? 'Propose' : 'Save';
  const fill = (c.defaults || []).filter((d) => d.path !== 'apiVersion');
  box.replaceChildren(...[
    h('div', { class: 'row' },
      problems.length ? h('span', { class: 'pill bad', 'data-check': 'invalid' }, problems.length === 1 ? 'One thing to fix' : `${cap(num(problems.length))} things to fix`) : c.unchanged ? h('span', { class: 'pill', 'data-check': 'unchanged' }, 'Nothing changed yet') : h('span', { class: 'pill ok', 'data-check': 'ok' }, 'Ready to save'),
      c.unchanged || problems.length ? null : c.tier === 'W1' ? h('span', { class: 'pill you', 'data-tier': 'W1' }, `Needs a second person: ${c.why.join('; ')}`) : h('span', { class: 'pill run', 'data-tier': 'now' }, 'Takes effect when saved')),
    problems.length ? h('pre', { 'data-problems': '' }, problems.join('\n')) : null,
    c.warnings.length ? h('div', { class: 'muted' }, c.warnings.join(' · ')) : null,
    fill.length ? h('div', { class: 'muted', 'data-defaults': '' }, h('b', {}, 'Filled in for you: '), fill.map((d) => `${d.path.replace(/^spec\./, '')} = ${typeof d.value === 'object' ? JSON.stringify(d.value) : d.value} (${d.why})`).join(' · ')) : null,
    c.changes.length && !c.unchanged ? h('div', { class: 'fix' }, h('b', {}, 'What changes: '), c.changes.join(' · ')) : null,
    c.diff.some((l) => l.op !== ' ') ? h('details', { open: ed.tab === 'yaml' ? '' : null }, h('summary', { class: 'muted' }, 'Line by line'), diffView(c.diff)) : null,
  ].filter(Boolean));
  if (ed.tab === 'form') markProblems();
}

function delBtn(r, why) {
  const b = h('button', { class: 'btn bad', id: 'eddelete' }, 'Delete');
  b.addEventListener('click', () => {
    if (!confirm(`Delete ${r.kind}/${r.name}? It stays in the history and can be restored.`)) return;
    act(b, async () => {
      await api('POST', '/api/config/delete', { kind: r.kind, name: r.name, workspace: r.workspace || undefined, why: why.value || undefined });
      // to its own page: it shows as deleted there, with Restore and its history (the same page: drawn again by act)
      location.hash = `#config/${r.kind}/${encodeURIComponent(r.name)}${r.workspace ? '' : '/shared'}`;
    }, `${r.kind}/${r.name} deleted`);
  });
  return b;
}

// ---------------------------------------------------------------- new resources: purpose → template → a short form (docs/settings.md)
/** What a person wants to add, in their words, and the kinds behind it. */
const PURPOSES = [
  { id: 'connect', title: 'Connect a system', what: 'Tools for a cluster, a cloud, a code host or metrics, and the credentials they sign in with.', kinds: ['ToolServer', 'Credential', 'Source'] },
  { id: 'task', title: 'Teach an agent a problem', what: 'A recipe: a known kind of ticket an agent solves, and its steps, each with how much it may do.', kinds: ['Playbook'] },
  { id: 'skill', title: 'Add a skill', what: 'An agent with its instructions and exactly the tools it gets.', kinds: ['Agent'] },
  { id: 'tickets', title: 'Tickets source', what: 'Where work comes from: Jira, Linear, Gitea issues or Slack.', kinds: ['Intake'] },
  { id: 'knowledge', title: 'Knowledge', what: 'A fact, doc sites, a place in the company tree, or a starter tree from a template.', kinds: ['OrgUnit', 'Service'] },
  { id: 'model', title: 'Model', what: 'Which Claude or own model does the work, and how it is paid for.', kinds: ['ModelConfig', 'ModelProvider'] },
  { id: 'rules', title: 'Rules', what: 'What runs on its own and what waits for a person.', kinds: ['Policy'] },
];
const KIND_TITLE = { ToolServer: 'Tools', Credential: 'Credentials', Source: 'Operators and alerts', Playbook: 'Recipes (problems agents solve)', Agent: 'Agents (roles)', Intake: 'Tickets', OrgUnit: 'Org units', Service: 'Services', ModelConfig: 'Models', ModelProvider: 'Model servers', Policy: 'Rules', Workspace: 'Workspace' };
const tierBadges = (steps) => (steps || []).map((s) => h('span', { class: 'tier', title: `${s.id}: ${s.tier}` }, s.tier));
/** What a template needs, with its default inputs: "Agent k8s-debugger, Credential github". */
const needLine = (t) => {
  const def = (str) => String(str).replace(/\$\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (m, k) => { const i = (t.inputs || []).find((x) => x.name === k); return i && i.default !== undefined && i.default !== '' ? String(i.default) : ''; });
  return (t.needs || []).filter((n) => !n.when && def(n.name)).map((n) => `${n.kind} ${def(n.name)}`);
};

function tplCard(t) {
  const needs = needLine(t);
  return h('a', { class: 'card conn tpl', href: `#config/new/t/${t.id}`, 'data-template': t.id },
    tplIcon(t),
    h('div', { class: 'body' },
      h('div', { class: 'ti' }, t.title, t.exists ? h('span', { class: 'pill', style: 'margin-left:6px', title: 'One with the default name exists; a new one gets another name' }, 'have one') : null),
      h('div', { class: 'muted clamp3', title: t.description }, t.description),
      t.steps ? h('div', { class: 'tiers', 'data-tiers': t.steps.map((s) => s.tier).join(',') }, tierBadges(t.steps)) : null,
      needs.length ? h('div', { class: 'small muted', 'data-needs': '' }, 'Needs: ', needs.join(', ')) : null,
      h('div', { class: 'tags' }, t.tags.slice(0, 4).map((g) => h('span', { class: 'tg' }, g)))));
}

function blankCard(kind) {
  return h('a', { class: 'card conn tpl blank', href: `#config/new/blank/${kind}`, 'data-blank': kind },
    h('span', { class: 'blank-ico' }, kindIcon(kind)),
    h('div', { class: 'body' }, h('div', { class: 'ti' }, `Blank ${(KIND_UI[kind] ? KIND_UI[kind].title : kind).toLowerCase()}`), h('div', { class: 'muted' }, 'Start from nothing in the form or YAML.')));
}

function gallery(kinds, list) {
  return kinds.map((k) => h('section', { class: 'kgroup', 'data-gallery': k }, h('h3', {}, KIND_TITLE[k] || k), KIND_UI[k] ? h('p', { class: 'muted' }, KIND_UI[k].what) : null,
    h('div', { class: 'conns' }, list.filter((t) => t.kind === k).map(tplCard), blankCard(k))));
}

/**
 * What do you want to add: one screen. With no area, a card per area (and the starter packs); with an area
 * (#config/new/for/<area>), the same screen filtered to it: its chip pressed ("All" clears it), its templates.
 */
async function viewNewHome(area) {
  const list = await loadTemplateList(true);
  const pa = area ? PURPOSES.find((x) => x.id === area) || null : null;
  const inArea = (t) => !pa || pa.kinds.includes(t.kind);
  const results = h('div', { 'data-search-results': '' });
  const cards = h('div', { class: 'conns purposes' }, PURPOSES.map((p) => {
    const n = list.templates.filter((t) => p.kinds.includes(t.kind)).length;
    return h('a', { class: 'card conn tpl', href: `#config/new/for/${p.id}`, 'data-purpose': p.id },
      h('div', { class: 'body' }, h('div', { class: 'ti' }, p.title), h('div', { class: 'muted' }, p.what), h('div', { class: 'small muted' }, `${many(n, 'template')}`)));
  }));
  const q = h('input', { type: 'search', placeholder: 'Search templates: kubernetes, terraform, ci, aws…', 'aria-label': 'Search templates', 'data-template-search': '', autocomplete: 'off', spellcheck: 'false' });
  const find = () => {
    const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) { results.replaceChildren(); cards.hidden = false; return; }
    const hit = list.templates.filter(inArea).filter((t) => words.every((w) => `${t.title} ${t.description} ${t.kind} ${t.tags.join(' ')} ${(t.keywords || []).join(' ')}`.toLowerCase().includes(w)));
    cards.hidden = true;
    results.replaceChildren(hit.length ? h('div', { class: 'conns' }, hit.map(tplCard)) : h('div', { class: 'empty' }, 'No template matches. Try fewer words, or start blank from a purpose.'));
  };
  q.addEventListener('input', find);
  const tags = [...new Set(list.templates.flatMap((t) => t.tags))].filter((g) => ['kubernetes', 'terraform', 'aws', 'gcp', 'github', 'gitea', 'ci', 'security', 'incident', 'cost', 'helm', 'read-only', 'W1'].includes(g));
  const blankYaml = h('button', { class: 'btn', 'data-blank-yaml': '' }, 'Write YAML instead');
  blankYaml.addEventListener('click', () => { ed = { res: null, yaml: 'apiVersion: dop.hypersurgery.dev/v1alpha1\nkind: Intake\nmetadata:\n  name: new\nspec: {}\n', doc: null, tab: 'yaml', check: null, kind: 'Intake' }; drawEditor(); scheduleCheck({ yaml: ed.yaml }); });
  const areas = h('div', { class: 'fbar add-areas', role: 'group', 'aria-label': 'What it is for', 'data-add-areas': pa ? pa.id : 'all' },
    h('a', { class: 'chip', href: '#config/new', 'aria-pressed': String(!pa), 'data-area-chip': 'all' }, 'All'),
    PURPOSES.map((x) => h('a', { class: 'chip', href: `#config/new/for/${x.id}`, 'aria-pressed': String(pa === x), 'data-area-chip': x.id, title: x.what }, x.title)));
  if (pa) {
    q.placeholder = `Search ${pa.title.toLowerCase()} templates`;
    const body = pa.id === 'knowledge' ? await knowledgeAddBody(list) : gallery(pa.kinds, list.templates);
    cards.className = 'add-body'; cards.replaceChildren(...[body].flat().filter(Boolean));
    shell([crumbTrail(['Settings', '#settings'], ['Add', '#config/new', { 'data-add-all': '' }], pa.title), h('h1', {}, `Add to ${pa.title}`),
      areas, h('div', { class: 'tsearch' }, q), results, cards]);
    return;
  }
  shell([crumbTrail(['Settings', '#settings'], 'Add'), h('h1', {}, 'What do you want to add?'),
    areas,
    h('a', { class: 'card packban', href: '#config/new/pack', 'data-packs-banner': '' },
      h('div', { class: 'body' }, h('div', { class: 'ti' }, 'Start from a starter pack'), h('div', { class: 'muted' }, `Agents, their recipes and tools that fit together, for your stack: ${list.packs.map((p) => p.title).join(' · ')}.`)), h('span', { class: 'btn pri' }, 'See the packs')),
    h('div', { class: 'tsearch' }, q, h('div', { class: 'fbar' }, tags.map((g) => h('button', { class: 'chip', 'data-tag': g, onclick: () => { q.value = g; find(); q.focus(); } }, g)))),
    results, cards,
    list.waiting.length ? h('div', { class: 'fix', 'data-waiting-items': '' }, `Waiting to be made after approval: ${list.waiting.map((w) => `${w.kind} ${w.name}`).join(', ')}.`) : null,
    h('div', { class: 'row', style: 'margin-top:14px' }, blankYaml)]);
}

/**
 * Add to Knowledge: a fact first (the same form as the Overview's), doc sites, a place in the tree, and the starter
 * trees from templates (shown first on an empty tree, else under More).
 */
async function knowledgeAddBody(list) {
  const v = await api('GET', '/api/knowledge').catch(() => ({ nodes: [] }));
  const pick = factNodes(v.nodes);
  const empty = !v.nodes.length;
  const fact = h('section', { class: 'add-big', 'data-add-fact': '' }, h('h2', {}, 'A fact'),
    h('p', { class: 'muted' }, 'Something true about your company in plain words, at the place in the tree it applies to. The next tasks there get it.'),
    pick.length ? [factForm(pick, companyNode(v.nodes), { focus: true, placeholder: 'Add a fact in plain words; pick where it applies' }), quickHint()] : h('p', { class: 'muted' }, 'A fact belongs to a place in the tree: start the tree first (below).'));
  const docs = h('a', { class: 'card conn tpl', href: '#settings/ai/knowledge', 'data-add-docs': '' },
    h('div', { class: 'body' }, h('div', { class: 'ti' }, 'A doc site or repository docs'),
      h('div', { class: 'muted' }, 'Public documentation sites a task may read (Settings → AI → Knowledge settings). A service\'s own docs are read from its repository: set it on the service.')));
  const starters = (list.knowledge || []).filter((t) => t.scope !== 'team');
  const tpl = h('section', { class: 'kgroup', 'data-add-starter': '' }, h('h3', {}, 'Start from a template: your company tree'),
    h('p', { class: 'muted' }, 'Each one makes the company, its departments, teams and services, with starter facts that have blanks to fill in. Its page shows everything it adds before you apply it.'),
    h('div', { class: 'conns' }, starters.map((t) => knowledgeTplCard(t))));
  const place = h('section', { class: 'kgroup', 'data-add-place': '' }, h('h3', {}, 'A place in the tree'),
    h('p', { class: 'muted' }, 'One department, team, service or host, where facts and docs then belong.'), gallery(['OrgUnit', 'Service'], list.templates));
  return empty ? [tpl, fact, h('div', { class: 'conns' }, docs), place]
    : [fact, h('div', { class: 'conns' }, docs), place, starters.length ? h('details', { class: 'add-more', 'data-add-more': '' }, h('summary', {}, 'More: start from a template'), tpl) : null];
}
/** Step 2: the templates of a purpose or of one kind, with Blank last. */
async function viewNewGallery(kinds, title) {
  const list = await loadTemplateList();
  shell([crumbTrail(['Settings', '#settings'], ['Add', '#config/new'], title), h('h1', {}, title),
    gallery(kinds, list.templates)]);
}
const refNames = (kind) => refs.rows.filter((r) => r.kind === kind).map((r) => r.name);
function saveLabel(items) {
  const n = (a) => items.filter((i) => i.action === a).length;
  const now = n('create');
  const later = n('propose') + n('after');
  if (!now && !later) return ['Nothing to save', ''];
  if (!later) return [now === 1 ? 'Save' : `Save ${num(now)}`, 'Takes effect when saved.'];
  if (!now) return ['Propose', `A second person approves${n('after') ? '; the rest is made when they do' : ''}. Nothing is in force before that.`];
  return [`Save ${num(now)}, propose ${num(later)}`, `${cap(many(now, 'resource'))} take${now === 1 ? 's' : ''} effect now; ${many(later, 'more', 'more')} wait${later === 1 ? 's' : ''} for a second person.`];
}

/** After saving: what each made thing still needs. */
function nextSteps(results) {
  const out = [];
  for (const r of results) {
    if (r.status === 'failed' || r.status === 'skipped') continue;
    if (r.kind === 'Credential') out.push([`Store the secret of ${r.name} in Connections → Every sign-in (the connection it names). Values never go into a resource.`, '#connections/add', 'Add the connection']);
    if (r.kind === 'ToolServer' && r.status === 'saved') out.push([`Give ${r.name} to an agent: a new server gives nobody anything yet.`, '#config/new/Agent', 'Add a skill']);
    if (r.kind === 'Agent') out.push([`Give ${r.name} a problem to solve, or open it to change its instructions.`, `#config/new/blank/Playbook?agent=${encodeURIComponent(r.name)}`, 'Add a problem']);
    if (r.kind === 'Intake') out.push([`Check that ${r.name} can read and flows: Connections → Tickets & alerts.`, '#connections?f=reads', 'Open Tickets & alerts']);
    if (r.kind === 'OrgUnit' || r.kind === 'Service') out.push(['See it in the knowledge tree.', '#knowledge/tree', 'Open Knowledge']);
  }
  if (results.some((r) => r.status === 'proposed' || r.status === 'waiting')) out.unshift(['Another person approves the proposals in the Inbox; what waits is made then.', '#inbox', 'Open the Inbox']);
  const seen = new Set();
  return out.filter(([t]) => !seen.has(t) && seen.add(t));
}
function resultView(title, back, res) {
  const steps = nextSteps(res.results);
  shell([crumbTrail(['Settings', '#settings'], ['Add', '#config/new'], [title, back], 'Done'), h('h1', {}, title),
    h('h2', { 'data-blk': 'done' }, 'Done: what happened'), planList(res.results),
    steps.length ? [h('h2', {}, 'Next steps'), h('ul', { class: 'plan', 'data-next-steps': '' }, steps.map(([t, href, label]) => h('li', {}, t, ' ', h('a', { href }, label))))] : null,
    h('div', { class: 'row', style: 'margin-top:14px' }, h('a', { class: 'btn', href: '#config/new' }, 'Add something else'), h('a', { class: 'btn', href: '#settings' }, 'Settings'))]);
}

/** Step 3: a template's inputs only, a live summary, YAML under Advanced. */
async function viewNewTemplate(id) {
  const first = await api('GET', `/api/templates/${encodeURIComponent(id)}`);
  const t = first.template;
  const values = { ...first.values };
  // "+ New job" on an agent's page: #config/new/t/<id>?agent=<name> fills the template's agent input
  const forAgent = new URLSearchParams(route().q.slice(1)).get('agent');
  if (forAgent && /^[a-z0-9][a-z0-9-]{0,62}$/.test(forAgent) && t.inputs.some((i) => i.name === 'agent')) values.agent = forAgent;
  const w = { yaml: first.yaml, edited: false, plan: null, problems: first.problems };
  const formBox = h('div', { class: 'card form2', id: 'tplform' }, inputForm(t.inputs, values, () => schedule(), refNames));
  const summary = h('div', { id: 'tplplan', 'data-summary': '' });
  const ta = h('textarea', { id: 'tplyaml', spellcheck: 'false', style: 'min-height:320px;font-family:var(--mono);font-size:12.5px' });
  ta.value = w.yaml;
  ta.addEventListener('input', () => { w.edited = true; w.yaml = ta.value; schedule(); });
  const adv = h('details', { class: 'more', 'data-advanced': '' }, h('summary', {}, 'Advanced: edit YAML'),
    h('p', { class: 'muted small' }, 'Your edits replace the form: only this resource is saved, and what it needs must exist already.'), ta);
  const why = h('input', { type: 'text', id: 'tplwhy', placeholder: 'Why? (optional, kept in the history)' });
  const save = h('button', { class: 'btn pri', id: 'tplsave', disabled: true }, 'Save');
  const note = h('span', { class: 'muted small', id: 'tplnote' });
  let timer;
  const query = () => Object.entries(values).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : typeof v === 'object' ? JSON.stringify(v) : String(v))}`).join('&');
  let seq = 0;
  async function update() {
    const mine = ++seq;
    try {
      if (w.edited) {
        const c = await api('POST', '/api/config/check', { yaml: w.yaml });
        if (mine !== seq) return;
        w.plan = { items: c.kind ? [{ kind: c.kind, name: c.name, action: c.ok ? (c.tier === 'W1' ? 'propose' : 'create') : 'error', why: c.ok ? c.why : [...c.errors, ...c.breaks] }] : [], problems: {} };
      } else {
        const [r, p] = await Promise.all([api('GET', `/api/templates/${encodeURIComponent(id)}?${query()}`), api('POST', '/api/templates/plan', { template: id, inputs: values })]);
        if (mine !== seq) return;   // an answer to older inputs
        w.problems = r.problems; w.yaml = r.yaml; ta.value = r.yaml; w.plan = p;
      }
      markInputs(formBox, w.edited ? {} : w.problems);
      const items = w.plan.items;
      const bad = Object.keys(w.problems).length && !w.edited;
      const [label, text] = saveLabel(items);
      save.textContent = label;
      save.disabled = !!bad || items.some((i) => i.action === 'error') || !items.some((i) => ['create', 'propose', 'after'].includes(i.action));
      note.textContent = bad ? 'Fix the fields marked above.' : items.some((i) => i.action === 'error') ? 'Something would not load: see the list.' : text;
      summary.replaceChildren(planList(items));
    } catch (e) { summary.replaceChildren(h('div', { class: 'err' }, e.message)); }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(update, 250); }
  save.addEventListener('click', () => making(save, async () => {
    if (w.edited) {
      const r = await api('POST', '/api/config/save', { yaml: w.yaml, why: why.value || undefined });
      const c = w.plan.items[0];
      tplCache = null;
      resultView(t.title, `#config/new/t/${id}`, { results: [{ kind: c.kind, name: c.name, status: r.status === 'proposed' ? 'proposed' : 'saved', why: r.status === 'proposed' ? `proposal #${r.id}` : `v${r.version} is in force` }] });
      return;
    }
    const r = await api('POST', '/api/templates/apply', { template: id, inputs: values, why: why.value || undefined });
    tplCache = null;
    resultView(t.title, `#config/new/t/${id}`, r);
  }));
  const kindKey = PURPOSES.find((p) => p.kinds.includes(t.kind));
  shell([crumbTrail(['Settings', '#settings'], ['Add', '#config/new'], kindKey ? [kindKey.title, `#config/new/for/${kindKey.id}`] : null, t.title),
    h('div', { class: 'edhd' }, h('span', { class: 'edico', 'data-tpl-icon': '' }, tplIcon(t)), h('h1', {}, t.title), h('span', { class: 'pill' }, KIND_UI[t.kind] ? KIND_UI[t.kind].title : t.kind), t.steps ? h('span', { class: 'tiers' }, tierBadges(t.steps)) : null),
    h('p', { class: 'sub' }, t.description), KIND_UI[t.kind] ? h('div', { class: 'explain' }, h('div', { class: 'appr' }, h('b', {}, 'Approval: '), KIND_UI[t.kind].approval)) : null,
    formBox,
    h('h2', { 'data-blk': 'what-will-be-created' }, 'What will be created'), summary,
    adv,
    h('div', { class: 'row savebar' }, save, why), note]);
  update();
}

/** Starter packs: the list, then one pack with its inputs and exactly what it will make. */
async function viewPacks() {
  const list = await loadTemplateList(true);
  shell([crumbTrail(['Settings', '#settings'], ['Add', '#config/new'], 'Starter packs'), h('h1', {}, 'Starter packs'),
    h('div', { class: 'conns' }, list.packs.map((p) => h('a', { class: 'card conn tpl', href: `#config/new/pack/${p.id}`, 'data-pack': p.id },
      h('div', { class: 'body' }, h('div', { class: 'ti' }, p.title), h('div', { class: 'muted' }, p.description), h('div', { class: 'small muted' }, `${p.size} items`), h('div', { class: 'tags' }, p.tags.map((g) => h('span', { class: 'tg' }, g)))))))]);
}
async function viewPack(id) {
  const list = await loadTemplateList();
  const p = list.packs.find((x) => x.id === id);
  if (!p) { shell([h('div', { class: 'kill' }, `No starter pack ${id}.`)]); return; }
  const values = Object.fromEntries(p.inputs.map((i) => [i.name, i.default]));
  const formBox = h('div', { class: 'card form2', id: 'packform' }, inputForm(p.inputs, values, () => schedule(), refNames));
  const summary = h('div', { id: 'packplan', 'data-summary': '' });
  const why = h('input', { type: 'text', id: 'packwhy', placeholder: 'Why? (optional, kept in the history)' });
  const save = h('button', { class: 'btn pri', id: 'packsave', disabled: true }, 'Add the pack');
  const note = h('span', { class: 'muted small', id: 'packnote' });
  let timer;
  let seq = 0;
  async function update() {
    const mine = ++seq;
    try {
      const plan = await api('POST', '/api/templates/plan', { pack: id, inputs: values });
      if (mine !== seq) return;   // an answer to older inputs
      markInputs(formBox, plan.problems);
      const items = plan.items;
      const bad = Object.keys(plan.problems).length;
      const [label, text] = saveLabel(items);
      save.textContent = label;
      save.disabled = !!bad || !items.some((i) => ['create', 'propose', 'after'].includes(i.action));
      const errs = items.filter((i) => i.action === 'error').length;
      note.textContent = bad ? 'Fix the fields marked above.' : errs ? `${cap(many(errs, 'item'))} would not load and ${errs === 1 ? 'is' : 'are'} left out. ${text}` : text;
      summary.replaceChildren(h('div', { class: 'muted small' }, `${items.length} items: ${['create', 'propose', 'after', 'skip', 'error'].map((a) => [a, items.filter((i) => i.action === a).length]).filter(([, n]) => n).map(([a, n]) => `${n} ${ACTION[a][1].toLowerCase()}`).join(' · ')}`), planList(items));
    } catch (e) { summary.replaceChildren(h('div', { class: 'err' }, e.message)); }
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(update, 250); }
  save.addEventListener('click', () => making(save, async () => {
    const r = await api('POST', '/api/templates/apply', { pack: id, inputs: values, why: why.value || undefined });
    tplCache = null;
    resultView(p.title, `#config/new/pack/${id}`, r);
  }));
  shell([crumbTrail(['Settings', '#settings'], ['Add', '#config/new'], ['Starter packs', '#config/new/pack'], p.title), h('h1', {}, p.title), h('p', { class: 'sub' }, p.description),
    formBox, h('h2', { 'data-blk': 'what-will-be-created' }, 'What will be created'), summary, h('div', { class: 'row savebar' }, save, why), note]);
  update();
}

/** Blank: the form of the kind (or YAML for kinds without one). */
function blankStart(kind) {
  const doc = { apiVersion: 'dop.hypersurgery.dev/v1alpha1', kind, metadata: { name: freeName(kind, `new-${kind.toLowerCase()}`) }, spec: {} };
  // "Add a problem" on an agent's page: a recipe made for that agent (#config/new/blank/Playbook?agent=<name>)
  const forAgent = kind === 'Playbook' ? new URLSearchParams(route().q.slice(1)).get('agent') : null;
  if (forAgent && /^[a-z0-9][a-z0-9-]{0,62}$/.test(forAgent)) { doc.metadata.name = freeName(kind, `${forAgent}-problem`); doc.spec = { agent: forAgent, steps: [{ id: 'look', do: '', tier: 'R' }] }; }
  ed = KIND_UI[kind] ? { res: null, kind, doc, yaml: '', tab: 'form', check: null, shared: false }
    : { res: null, kind, doc: null, yaml: `apiVersion: dop.hypersurgery.dev/v1alpha1\nkind: ${kind}\nmetadata:\n  name: ${doc.metadata.name}\nspec: {}\n`, tab: 'yaml', check: null };
  drawEditor();
  scheduleCheck(ed.doc ? { doc: ed.doc } : { yaml: ed.yaml });
}

async function viewNew(rest) {
  const [a, b] = rest;
  if (!a) return viewNewHome();
  if (a === 'for') return viewNewHome(PURPOSES.some((x) => x.id === b) ? b : '');
  if (a === 't' && b) return viewNewTemplate(b);
  if (a === 'pack') return b ? viewPack(b) : viewPacks();
  if (a === 'blank' && b) return blankStart(b);
  return viewNewGallery([a], `New ${(KIND_UI[a] ? KIND_UI[a].title : KIND_TITLE[a] || a).toLowerCase()}`);
}

async function viewConfig(arg) {
  await loadRefs();
  if (arg === 'new' && draftYaml) {
    const y = draftYaml;
    draftYaml = null;
    ed = { res: null, yaml: y, doc: null, tab: 'yaml', check: null, kind: (/^kind: (\w+)/m.exec(y) || [])[1] };
    drawEditor();
    scheduleCheck({ yaml: y });
    return;
  }
  if (arg === 'new' || arg.startsWith('new/')) { await viewNew(arg.split('/').slice(1)); return; }
  const parts = arg.split('/');
  // …/edit: the resource editor itself; an Agent's or a Playbook's page without it is the agent's page (owner 2026-12-22)
  const edit = parts[parts.length - 1] === 'edit' && parts.length > 2 ? parts.pop() : null;
  const [kind, name, scope] = parts;
  if (!edit && (kind === 'Agent' || kind === 'Playbook') && window.dopAgents) {
    const to = await window.dopAgents.landing(kind, name).catch((e) => { if (e.message === 'sign in') throw e; return null; });
    if (to) { location.replace(to); return; }
  }
  const ws = scope === 'shared' ? undefined : me.workspace;
  // deleted here: its page says so, with Restore and every version (asked first: a deleted one has no resource to read)
  const gone = (await api('GET', '/api/config/deleted').catch((e) => { if (e.message === 'sign in') throw e; return []; })).find((x) => x.kind === kind && x.name === name && (x.workspace || undefined) === ws);
  if (gone) {
    ed = null;
    drawDeleted(gone, await api('GET', `/api/config/history/${kind}/${encodeURIComponent(name)}${ws ? `?workspace=${encodeURIComponent(ws)}` : ''}`).catch((e) => { if (e.message === 'sign in') throw e; return []; }));
    return;
  }
  // a built-in fallback (investigate, answer, the ops runbooks) has no resource to edit: its own page, never a 404
  const res = await api('GET', `/api/config/resources/${kind}/${encodeURIComponent(name)}${ws ? `?workspace=${encodeURIComponent(ws)}` : ''}`).catch((e) => {
    if (kind === 'Playbook' && BUILTIN_RECIPES[name] && e.message !== 'sign in') return null;
    throw e;
  });
  if (!res) { ed = null; drawBuiltinRecipe(name); return; }
  // asked in this profile, kept shared (a Workspace always is): the server answers with the shared one; its address says so
  if (ws && !res.workspace) history.replaceState(null, '', `#config/${kind}/${encodeURIComponent(name)}/shared${edit ? '/edit' : ''}`);
  if (res.proposedOnly) { ed = null; drawProposed(res); return; }
  // the same resource drawn again (after a change): the tab stays
  const keep = ed && ed.res && ed.res.kind === kind && ed.res.name === res.name ? ed.tab : null;
  ed = { res, kind, yaml: res.yaml, doc: res.doc, tab: keep || (KIND_UI[kind] ? 'form' : 'yaml'), check: null };
  drawEditor();
  scheduleCheck({ yaml: res.yaml });
}

/**
 * A resource that is not there yet, only proposed (its first version waits for approval): its page shows that proposal
 * (what it would be, who asked, when, why) to approve or reject, instead of "no such resource" (owner 2026-12-20).
 */
function drawProposed(r) {
  const ui = KIND_UI[r.kind];
  shell([crumbTrail(kindRoot(kindHome(r.kind)), [kindHomeLabel(r.kind), kindHome(r.kind), { 'data-kind-home': '' }], r.name),
    h('div', { class: 'edhd', 'data-proposed-only': `${r.kind}/${r.name}` }, h('span', { class: 'pill' }, ui ? ui.title : r.kind), h('h1', {}, r.name),
      h('span', { class: 'muted' }, `not there yet · ${r.workspace ? 'this profile' : 'shared with every profile'}`)),
    proposalBox(r.proposal, { inbox: true }),
    h('h2', {}, 'As proposed'), h('pre', { class: 'draft', 'data-proposed-yaml': '' }, r.yaml)]);
}

/** A resource deleted here: its page shows the deletion with Restore, and its History (every version, the tombstone last). */
/** dop's built-in fallback recipes (SPEC §7.3): shipped with dop, read first, found by name; never a resource here. */
const BUILTIN_RECIPES = {
  investigate: 'When no recipe of this profile fits: diagnose with read tools, write the findings and the proposed fix. Nothing changes.',
  answer: 'A question ("why …", "how …", "read only: …"): research and answer it, citing the sources. Nothing changes.',
  'ops-disk-space': 'The runbook of a full disk: measure first; every cleanup command is a step a person approves.',
  'ops-unit-failed': 'The runbook of a failed systemd unit: read its status and logs first; a restart waits for a person.',
  'ops-pod-crashloop': 'The runbook of a crash-looping pod: read its events and logs first; every change waits for a person.',
};
/** The page of a built-in recipe (#config/Playbook/<name>): what it does, why it cannot be edited, its failures. */
function drawBuiltinRecipe(name) {
  shell([crumbTrail(['Settings', '#settings'], ['Agents', '#settings/ai/agents'], name),
    h('div', { class: 'edhd', 'data-builtin-recipe': name }, h('span', { class: 'pill' }, 'Recipe'), h('h1', {}, name), h('span', { class: 'muted' }, 'built in')),
    h('p', {}, BUILTIN_RECIPES[name]),
    h('p', { class: 'muted' }, 'It ships with dop and runs with the agent of this profile that has the widest read tools (an ops runbook: the one with ssh or Kubernetes tools). It cannot be edited here: add a recipe of this profile with the same name and it replaces the built-in one.'),
    h('div', { class: 'row' }, h('a', { class: 'btn small pri', href: recipeFailHash(name), 'data-builtin-failures': name }, 'Why it fails →'),
      h('a', { class: 'btn small', href: `#config/new/Playbook`, 'data-builtin-own': name }, 'Add your own recipe'))]);
}

function drawDeleted(x, hist) {
  const ui = KIND_UI[x.kind];
  shell([crumbTrail(['Settings', '#settings'], ['Recently deleted', DELETED_HOME, { 'data-kind-home': '' }], x.name),
    h('div', { class: 'edhd', 'data-deleted-page': `${x.kind}/${x.name}` }, h('span', { class: 'pill' }, ui ? ui.title : x.kind), h('h1', {}, x.name),
      h('span', { class: 'muted' }, `deleted · ${x.workspace ? 'this profile' : 'shared with every profile'}`)),
    deletedCard(x, { page: false }),
    h('h2', {}, 'History'),
    hist.length ? h('table', { 'data-deleted-history': '' }, h('thead', {}, h('tr', {}, ...['Version', 'State', 'By', 'When', 'Why'].map((t) => h('th', {}, t)))),
      h('tbody', {}, hist.slice().reverse().map((v) => h('tr', {}, h('td', { class: 'key' }, `v${v.version}`), h('td', {}, v.deleted ? 'deleted' : v.status),
        h('td', {}, v.by, v.solo ? ' (self-approved)' : v.decidedBy ? ` (approved by ${v.decidedBy})` : ''), h('td', { class: 'muted' }, ago(v.at)), h('td', {}, v.why))))) : h('div', { class: 'empty' }, 'No version is kept for it.')]);
}

function drawEditor() {
  const r = ed.res;
  const ui = KIND_UI[ed.kind];
  const title = r ? r.name : `New ${ui ? ui.title.toLowerCase() : 'resource'}`;
  const formBox = h('div', { id: 'edform' });
  const ta = h('textarea', { id: 'edyaml', spellcheck: 'false', style: 'min-height:360px;font-family:var(--mono);font-size:12.5px' });
  ta.value = ed.yaml || '';
  ta.addEventListener('input', () => { ed.yaml = ta.value; scheduleCheck({ yaml: ta.value }); });
  const tabs = h('div', { class: 'tabs', role: 'tablist' },
    h('button', { class: `tab ${ed.tab === 'form' ? 'on' : ''}`, role: 'tab', 'data-tab': 'form', onclick: () => { ed.tab = 'form'; if (ed.check && ed.check.doc) ed.doc = ed.check.doc; drawEditor(); } }, 'Form'),
    // a Policy holds the permission rules for server commands: a readable list with its own actions (SPEC §5.10.17)
    r && ed.kind === 'Policy' ? h('button', { class: `tab ${ed.tab === 'permissions' ? 'on' : ''}`, role: 'tab', 'data-tab': 'permissions', onclick: () => { ed.tab = 'permissions'; drawEditor(); } }, 'Permissions',
      r.doc && r.doc.spec && Array.isArray(r.doc.spec.permissions) ? h('span', { class: 'muted' }, ` ${r.doc.spec.permissions.length}`) : null) : null,
    h('button', { class: `tab ${ed.tab === 'yaml' ? 'on' : ''}`, role: 'tab', 'data-tab': 'yaml', onclick: () => { ed.tab = 'yaml'; drawEditor(); } }, 'Advanced: YAML'));
  if (ed.tab === 'permissions') {
    formBox.setAttribute('data-policy-permissions', r.name);
    formBox.replaceChildren(h('div', { class: 'muted' }, 'Loading the rules…'));
    permissionsPanel(r.name, { inPolicy: true }).then((els) => formBox.replaceChildren(...els.filter(Boolean)), (e) => formBox.replaceChildren(h('div', { class: 'empty' }, e.message)));
  } else if (ed.tab === 'form') { if (ed.doc) renderForm(formBox); else formBox.replaceChildren(h('div', { class: 'empty' }, 'The YAML does not read as a resource yet: fix it in Advanced, then come back.')); }
  const why = h('input', { type: 'text', id: 'edwhy', placeholder: 'Why? (optional, kept in the history)', style: 'min-width:320px' });
  const save = h('button', { class: 'btn pri', id: 'edsave', disabled: true }, 'Save');
  save.addEventListener('click', () => act(save, async () => {
    const shared = ed.shared ? { shared: true } : {};
    const r2 = await api('POST', '/api/config/save', ed.tab === 'yaml' ? { yaml: ed.yaml, why: why.value || undefined, ...shared } : { doc: ed.doc, why: why.value || undefined, ...shared });
    if (r2.status === 'proposed') toast(`Proposal #${r2.id} waits for a second person`);
    else toast(`saved: v${r2.version} is in force`);
    const c = ed.check;
    // a new resource that waits for approval is not in force yet: to the Inbox, where its proposal is approved
    // an Agent or a Playbook stays in its editor (…/edit): its page without it is the agent's page
    location.hash = r2.status === 'proposed' && !ed.res ? '#inbox/config' : `#config/${c.kind}/${encodeURIComponent(c.name)}${c.workspace ? '' : '/shared'}${c.kind === 'Agent' || c.kind === 'Playbook' ? '/edit' : ''}`;
  }));
  const hist = r && r.history.length ? h('table', {}, h('thead', {}, h('tr', {}, ...['Version', 'State', 'By', 'When', 'Why', ''].map((x) => h('th', {}, x)))),
    h('tbody', {}, r.history.slice().reverse().map((v) => {
      const back = h('button', { class: 'btn', 'data-revert': v.version }, 'Revert to this');
      back.addEventListener('click', () => act(back, () => api('POST', '/api/config/revert', { kind: r.kind, name: r.name, workspace: r.workspace || undefined, version: v.version }), `reverted to v${v.version}`));
      return h('tr', {}, h('td', { class: 'key' }, `v${v.version}`), h('td', {}, v.status), h('td', {}, v.by, v.solo ? ' (self-approved)' : v.decidedBy ? ` (approved by ${v.decidedBy})` : ''), h('td', { class: 'muted' }, ago(v.at)), h('td', {}, v.why),
        h('td', {}, ['superseded', 'rejected'].includes(v.status) ? back : null));
    }))) : h('div', { class: 'empty' }, r ? `As in ${r.origin}: no version saved here yet. Your first save starts the history.` : 'New: the history starts with your first save.');
  const agentOf = r && r.doc && r.doc.spec ? (ed.kind === 'Agent' ? r.name : ed.kind === 'Playbook' ? r.doc.spec.agent : null) : ed.kind === 'Playbook' && ed.doc && ed.doc.spec ? ed.doc.spec.agent : null;
  const back = agentOf && (ed.kind === 'Agent' || ed.kind === 'Playbook') ? [`#settings/ai/agents/${encodeURIComponent(agentOf)}`, window.dopAgents ? window.dopAgents.titleOf({ name: agentOf }) : agentOf] : [kindHome(ed.kind, r ? r.name : null), kindHomeLabel(ed.kind)];
  shell([crumbTrail(kindRoot(back[0]), back[0] === '#settings' || back[0] === '#connections' ? null : [back[1], back[0], { 'data-kind-home': '' }], title),
    h('div', { class: 'edhd' }, h('span', { class: 'pill' }, ui ? ui.title : ed.kind || 'Resource'), h('h1', {}, title),
      r ? h('span', { class: 'muted' }, `${r.workspace ? 'this profile' : 'shared with every profile'} · from ${r.origin}`) : null),
    ui ? h('div', { class: 'explain' }, h('div', {}, ui.what), h('div', { class: 'appr' }, h('b', {}, 'Approval: '), ui.approval)) : null,
    r && r.secret ? h('div', { class: r.secret.set === false ? 'kill' : 'fix', 'data-secret': r.secret.set === false ? 'missing' : 'set' },
      `${r.secret.where === 'store' ? 'Connection' : 'Secret'} ${r.secret.item}: ${r.secret.set === null ? 'cannot tell from here' : r.secret.set ? 'set' : 'missing'}. Values never go in YAML or this page. `,
      r.secret.where === 'store' ? h('a', { href: r.secret.set ? `#connection/${encodeURIComponent(r.secret.item)}` : '#connections/add' }, r.secret.set ? 'Open the connection' : 'Connect it') : ['Set it on the core host: ', h('code', {}, r.secret.command)]) : null,
    r && r.proposal ? proposalBox(r.proposal, { inbox: true })
      : r && r.pending ? h('div', { class: 'pend' }, `Proposal #${r.pending.id} by ${r.pending.by} waits for a second person: ${r.pending.why}. Approve it in the Inbox.`) : null,
    tabs, ed.tab === 'form' || ed.tab === 'permissions' ? formBox : ta,
    h('div', { id: 'edcheck', style: 'margin-top:12px' }),
    ed.tab === 'permissions' ? null : h('div', { class: 'row savebar' }, save, why, r && r.kind !== 'Workspace' ? delBtn(r, why) : null),
    r ? transferBox(r, why) : null,
    h('h2', {}, 'History'), hist]);
  renderCheck();
}
