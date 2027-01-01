// dop · Settings → Budgets (#settings/budgets, owner 2026-12-31): every spending budget of the profile as a funnel.
// The profile's day budget on top; under it a row per kind of work (tasks, chat, the knowledge base with its own
// agents, autofix, other), each with its caps, today's spend, a bar and an inline edit. A save goes through the usual
// config rules (core budgets-view.ts says where each field is kept): a Policy field is a Policy change (two-person
// where that is on); a field of spec.context is saved where its value comes from (the Policy when it sets it, else the
// Workspace); the second opinion's budget is a person's, through its own endpoint; an agent's cap per step is its Agent.
// #settings/budgets/<row or step> opens that row's edit (learning, recheck, vacuum, failures: the knowledge base).
// A part of the settings area: it uses the shell's helpers (h, api, toast, act, shell, settingsTabs) and common.js.
'use strict';
const BUD_CSS = `
.bud{max-width:1040px}
.bud-day{border:1px solid var(--line2);border-radius:12px;background:var(--panel);padding:12px 16px;margin:4px 0 10px}
.bud-line{display:grid;grid-template-columns:minmax(150px,1.1fr) minmax(0,2.2fr) minmax(90px,140px) minmax(92px,auto) auto;gap:6px 14px;align-items:center}
.bud-name{font-weight:600;font-size:14px;min-width:0}.bud-name small{display:block;font-weight:400;color:var(--mute);font-size:12px;line-height:1.35}
.bud-day .bud-name{font-size:15px}
.bud-caps{font-size:13px;color:var(--ink2);min-width:0;overflow-wrap:anywhere}.bud-caps b{color:var(--ink);font-weight:600}
.bud-caps .bud-new{font-size:11px;color:var(--mute);margin-left:3px}
.bud-bar .meter{margin-top:0}
.bud-spent{font-size:13px;white-space:nowrap;text-align:right}
.bud-tree{list-style:none;margin:0 0 0 10px;padding:0 0 0 14px;border-left:2px solid var(--line2)}
.bud-tree .bud-tree{margin-left:6px}
.bud-row{padding:10px 0;border-top:1px solid var(--line)}
.bud-tree>.bud-row:first-child{border-top:0}
.bud-warn{margin:8px 0;padding:8px 12px;border-radius:8px;border:1px solid var(--you);background:var(--youbg);color:var(--yout);font-size:13.5px;line-height:1.45;overflow-wrap:anywhere}
.bud-warn .btn{margin-left:8px}
.bud-edit{margin:10px 0 2px;padding:10px 12px;border:1px solid var(--line2);border-radius:10px;background:var(--sunk)}
.bud-edit .bud-f{display:grid;grid-template-columns:minmax(150px,auto) 110px minmax(0,1fr);gap:6px 12px;align-items:center;margin:4px 0;font-size:13px}
.bud-edit input[type=number]{width:100px}.bud-edit input[aria-invalid=true]{border-color:var(--bad)}
.bud-edit .bud-err{color:var(--bad);font-size:12.5px;margin:4px 0}
.bud-edit .row{gap:8px;margin-top:6px}
.bud-agents{margin-top:8px}.bud-agents summary{cursor:pointer;font-size:13px;color:var(--ink2)}
.bud-agents .bud-f{display:grid;grid-template-columns:minmax(140px,auto) 110px auto minmax(0,1fr);gap:6px 12px;align-items:center;margin:4px 0;font-size:13px}
@media (max-width:760px){
  .bud-line{grid-template-columns:minmax(0,1fr) auto}
  .bud-caps{grid-column:1/-1;order:3}.bud-bar{grid-column:1/2;order:4}.bud-spent{order:5;text-align:right}.bud-line>.btn{order:2}
  .bud-tree{margin-left:2px;padding-left:10px}
  .bud-edit .bud-f,.bud-agents .bud-f{grid-template-columns:minmax(0,1fr) 100px}.bud-edit .bud-f .muted,.bud-agents .bud-f .muted{grid-column:1/-1}
}
`;
let budStyled = false;
/** The row (or step) the address opened last: its edit opens once per visit, not again on each redraw. */
let budOpened = null;
const budOpen = new Set();
// a new address (not a redraw of this one) may open its row again
addEventListener('hashchange', () => { budOpened = null; });

const budMoney = (n) => (n === null || n === undefined ? '–' : `$${n < 0.01 && n > 0 ? n.toFixed(4) : Number.isInteger(Math.round(n * 100) / 100) ? String(Math.round(n)) : n.toFixed(2)}`);
/** The row of an address part: a row id, or a step of the knowledge base. */
const BUD_AT = { day: 'day', tasks: 'tasks', agents: 'tasks', chat: 'chat', knowledge: 'knowledge', learning: 'knowledge', recheck: 'knowledge', vacuum: 'knowledge', failures: 'knowledge', second: 'second', 'knowledge-chat': 'knowledgeChat', autofix: 'autofix', other: 'other' };
/** The field the address focuses. */
const BUD_FOCUS = { day: 'day', tasks: 'task.task', chat: 'chat.day', learning: 'learning.day', recheck: 'recheck.day', vacuum: 'vacuum.day', failures: 'failures.day', second: 'second.day', 'knowledge-chat': 'knowledgeChat.day', autofix: 'autofix.day', other: 'other.day' };

/**
 * Check typed values: each `{ cap, raw }`. Empty keeps no value (the default, or none where there is no default).
 * Returns `{ error, at }` for the first wrong one, else `{ changes }` (each with `n`, a number or null for "remove").
 */
function budCheck(list) {
  const changes = [];
  for (let i = 0; i < list.length; i++) {
    const { cap, raw } = list[i];
    const t = String(raw ?? '').trim();
    if (t === '') {
      if (cap.save.api) return { error: `${cap.label}: give a number from ${cap.min} to ${cap.max}.`, at: i };
      if (cap.from === 'policy' || cap.from === 'workspace') changes.push({ cap, n: null });
      continue;
    }
    const n = Number(t);
    if (!Number.isFinite(n) || n < cap.min || (cap.max !== null && n > cap.max)) return { error: `${cap.label}: give a number from ${cap.min}${cap.max !== null ? ` to ${cap.max}` : ' up'}${cap.default === null ? ', or leave it empty for none' : `, or leave it empty for the default $${cap.default}`}.`, at: i };
    if (cap.value === null || Math.abs(n - cap.value) > 1e-9 || (cap.from === 'default' && cap.default !== null)) {
      if (cap.from === 'default' && cap.default !== null && Math.abs(n - cap.default) < 1e-9) continue; // the default typed again: nothing to write
      changes.push({ cap, n });
    }
  }
  return { changes };
}
/** The address of a config document of this profile, and whether a save of it is of a shared one. */
function budDocPath(v, doc) {
  if (doc === 'policy') {
    if (!v.policy) throw new Error('no Policy to keep the budget in');
    return { path: `/api/config/resources/Policy/${encodeURIComponent(v.policy.name)}${v.policy.workspace ? `?workspace=${encodeURIComponent(v.policy.workspace)}` : ''}`, shared: !v.policy.workspace };
  }
  return { path: `/api/config/resources/Workspace/${encodeURIComponent(v.workspace)}`, shared: false };
}
/** Set (or with null remove) a value at a path of a document's spec; an emptied object goes too. */
function budSet(spec, path, n) {
  const out = structuredClone(spec || {});
  const walk = (o, i) => {
    const k = path[i];
    if (i === path.length - 1) { if (n === null) delete o[k]; else o[k] = n; return; }
    o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {};
    walk(o[k], i + 1);
    if (!Object.keys(o[k]).length) delete o[k];
  };
  walk(out, 0);
  return out;
}
/**
 * Save checked changes: the second opinion's through its own endpoint (a person only), the rest one config save per
 * document (the Policy, the Workspace) with the rows' reasons. Returns the results of the saves.
 */
async function budSave(v, changes) {
  const out = [];
  for (const c of changes.filter((x) => x.cap.save.api)) out.push(await api('POST', c.cap.save.api, { [c.cap.save.field]: c.n }));
  for (const doc of ['policy', 'workspace']) {
    const cs = changes.filter((x) => !x.cap.save.api && x.cap.save.doc === doc);
    if (!cs.length) continue;
    const at = budDocPath(v, doc);
    const res = await api('GET', at.path);
    const d = structuredClone(res.doc);
    let spec = d.spec || {};
    for (const c of cs) spec = budSet(spec, c.cap.save.path, c.n);
    d.spec = spec;
    const why = [...new Set(cs.map((c) => c.cap.why))].join(', ');
    out.push(await api('POST', '/api/config/save', { doc: d, why, ...(at.shared ? { shared: true } : {}) }));
  }
  return out;
}
/** One agent's cap per step (spec.limits.budgetUsd): null removes it. */
async function budSaveAgent(v, a, n) {
  const res = await api('GET', `/api/config/resources/Agent/${encodeURIComponent(a.name)}${a.workspace ? `?workspace=${encodeURIComponent(a.workspace)}` : ''}`);
  const d = structuredClone(res.doc);
  d.spec = budSet(d.spec, ['limits', 'budgetUsd'], n);
  return api('POST', '/api/config/save', { doc: d, why: `step budget of ${a.name}`, ...(a.workspace ? {} : { shared: true }) });
}
const budToast = (out, said) => {
  const p = out.find((r) => r && r.status === 'proposed');
  toast(p ? `Proposal #${p.id}: the change waits for an approval (Inbox → Needs you)` : said || 'Saved: in force now');
};

/** A cap in words for the row's line: "per task $5", "a day $3 (new)". */
function budCapText(c) {
  const val = c.value === null ? 'none' : budMoney(c.value);
  return h('span', { 'data-bud-capv': c.id, title: c.from === 'policy' ? 'set in the Policy' : c.from === 'workspace' ? 'set in the Workspace' : c.from === 'person' ? 'set by a person (Knowledge settings)' : c.from === 'default' ? 'the default' : 'not set' },
    `${c.label.toLowerCase()} `, h('b', {}, val), c.from === 'default' && /^(chat\.day|knowledgeChat\.day|other\.day)$/.test(c.id) ? h('span', { class: 'bud-new' }, '(new)') : null);
}
/** The edit of a row: a field per cap, Save and Cancel; or the agents' caps. */
function budEditor(v, r, focus) {
  const fields = r.caps.map((c) => {
    const el = h('input', { type: 'number', min: String(c.min), ...(c.max !== null ? { max: String(c.max) } : {}), step: c.value !== null && c.value < 1 ? '0.01' : '0.5', value: c.value === null || (c.from === 'default' && !c.save.api) ? '' : String(c.value), placeholder: c.default === null ? 'none' : String(c.default), 'data-bud-cap': c.id, 'aria-label': `${r.label}: ${c.label} in USD` });
    const where = c.save.api ? 'a person only (Knowledge settings)' : c.save.doc === 'policy' ? `the Policy ${v.policy ? v.policy.name : ''}${c.from === 'default' || c.from === 'unset' ? '' : ''}` : `the Workspace ${v.workspace}`;
    return { c, el, line: h('label', { class: 'bud-f' }, h('span', {}, c.label, ' (USD)'), el, h('span', { class: 'muted small' }, `${c.default === null ? 'empty: none' : `empty: the default $${c.default}`} · kept in ${where}`)) };
  });
  const err = h('p', { class: 'bud-err', role: 'alert', 'data-bud-err': r.id, hidden: '' });
  const save = h('button', { type: 'button', class: 'btn pri', 'data-bud-save': r.id }, 'Save');
  const cancel = h('button', { type: 'button', class: 'btn', 'data-bud-cancel': r.id }, 'Cancel');
  const box = h('div', { class: 'bud-edit', 'data-bud-form': r.id }, fields.map((f) => f.line), err, h('div', { class: 'row' }, save, cancel));
  cancel.addEventListener('click', () => { budOpen.delete(r.id); box.remove(); });
  save.addEventListener('click', () => {
    err.hidden = true;
    for (const f of fields) f.el.removeAttribute('aria-invalid');
    const ck = budCheck(fields.map((f) => ({ cap: f.c, raw: f.el.value })));
    if (ck.error) {
      const f = fields[ck.at];
      f.el.setAttribute('aria-invalid', 'true');
      err.textContent = ck.error; err.hidden = false; f.el.focus();
      return;
    }
    if (!ck.changes.length) { toast('Nothing changed'); return; }
    act(save, async () => {
      const out = await budSave(v, ck.changes);
      budOpen.delete(r.id);
      budToast(out, ck.changes.length === 1 && ck.changes[0].n !== null ? `${r.label}: ${ck.changes[0].cap.label.toLowerCase()} $${ck.changes[0].n}, in force now` : null);
    });
  });
  if (focus) setTimeout(() => { const f = fields.find((x) => x.c.id === focus) || fields[0]; if (f) { box.scrollIntoView({ block: 'center' }); f.el.focus({ preventScroll: true }); } }, 0);
  return box;
}
/** Per step, by agent: every agent of the profile with its spec.limits.budgetUsd, each saved into its Agent. */
function budAgents(v, open) {
  const capped = v.agents.filter((a) => a.budgetUsd !== null).length;
  return h('details', { class: 'bud-agents', 'data-bud-agents': String(v.agents.length), ...(open ? { open: true } : {}) },
    h('summary', {}, `Per step, by agent (${capped} of ${v.agents.length} with a cap)`),
    v.agents.map((a) => {
      const el = h('input', { type: 'number', min: '0', step: '0.5', value: a.budgetUsd === null ? '' : String(a.budgetUsd), placeholder: 'none', 'data-bud-agent': a.name, 'aria-label': `${a.name}: the most one step may cost in USD` });
      const btn = h('button', { type: 'button', class: 'btn small', 'data-bud-agent-save': a.name }, 'Save');
      btn.addEventListener('click', () => {
        const t = el.value.trim();
        const n = t === '' ? null : Number(t);
        if (n !== null && (!Number.isFinite(n) || n < 0)) { el.setAttribute('aria-invalid', 'true'); toast(`${a.name}: a number of dollars, 0 or more; empty for none`); return; }
        if (n === a.budgetUsd) { toast('Nothing changed'); return; }
        act(btn, async () => { budToast([await budSaveAgent(v, a, n)], n === null ? `${a.name}: no cap per step` : `${a.name}: at most $${n} a step, in force now`); });
      });
      return h('div', { class: 'bud-f', 'data-bud-agent-row': a.name }, h('span', {}, a.name, h('span', { class: 'muted small' }, ` · ${a.role}`)), el, btn, h('span', { class: 'muted small' }, a.workspace ? 'its Agent' : 'a shared Agent'));
    }));
}
/** One line of the funnel: name, caps, bar, today's spend, Edit. */
function budLine(v, r, dayCap) {
  const cap = r.caps.find((c) => c.day && c.value !== null);
  const of = cap ? cap.value : dayCap;
  const pct = of ? Math.min(100, (100 * r.spent) / of) : 0;
  const bar = of ? h('div', { class: `meter${pct >= 80 ? ' warn' : ''}`, role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pct)), 'aria-label': `${r.label}: ${budMoney(r.spent)} of ${budMoney(of)} today` }, h('i', { style: `width:${pct.toFixed(1)}%` })) : null;
  const edit = h('button', { type: 'button', class: 'btn small', 'data-bud-edit': r.id, 'aria-expanded': budOpen.has(r.id) ? 'true' : 'false' }, 'Edit');
  const caps = r.caps.length ? r.caps.map((c, i) => [i ? ' · ' : '', budCapText(c)]) : h('span', { class: 'muted' }, 'not set up here');
  return { edit, el: h('div', { class: 'bud-line' },
    h('span', { class: 'bud-name' }, r.label, r.personOnly ? h('span', { class: 'muted small', 'data-bud-person': '' }, ' (person only)') : null, h('small', {}, r.what)),
    h('span', { class: 'bud-caps' }, caps, r.id === 'tasks' ? [' · ', h('a', { href: `${BUDGETS_HASH}/agents`, 'data-bud-agents-link': '' }, 'per step (by agent) ▸')] : null),
    h('span', { class: 'bud-bar' }, bar),
    h('span', { class: 'bud-spent', 'data-bud-spent': r.id }, `${budMoney(r.spent)} today`),
    r.caps.length || r.id === 'tasks' ? edit : h('span', {})) };
}

async function viewBudgets(rest, q) {
  if (!budStyled) { budStyled = true; document.head.append(h('style', { 'data-css': 'budgets' }, BUD_CSS)); }
  const v = await api('GET', '/api/budgets');
  // a change of the Policy that waits for approval: said on top, with the way to it (one change at a time)
  const wait = v.policy ? await api('GET', budDocPath(v, 'policy').path).then((r) => r.pending || null).catch((e) => { if (e.message === 'sign in') throw e; return null; }) : null;
  const at = rest && BUD_AT[rest] ? rest : null;
  if (at && budOpened !== location.hash) { budOpened = location.hash; budOpen.add(BUD_AT[at]); }
  if (!at) budOpened = null;
  const focus = at && budOpened === location.hash ? BUD_FOCUS[at] : null;
  const day = v.day.cap;
  const rowsOf = (parent) => v.rows.filter((r) => r.parent === parent);
  const item = (r) => {
    const l = budLine(v, r, day.value);
    const li = h('li', { class: 'bud-row', 'data-bud-row': r.id, id: `bud-${r.id}` }, l.el);
    const form = () => budEditor(v, r, budOpen.has(r.id) && focus && (r.caps.some((c) => c.id === focus)) ? focus : null);
    if (budOpen.has(r.id) && r.caps.length) li.append(form());
    l.edit.addEventListener('click', () => {
      const has = li.querySelector(`[data-bud-form="${r.id}"]`);
      if (has) { has.remove(); budOpen.delete(r.id); l.edit.setAttribute('aria-expanded', 'false'); return; }
      budOpen.add(r.id); l.edit.setAttribute('aria-expanded', 'true');
      if (r.caps.length) li.insertBefore(budEditor(v, r, r.caps[0].id), li.children[1] || null);
      else if (r.id === 'tasks') { const d = li.querySelector('[data-bud-agents]'); if (d) d.open = true; }
    });
    if (r.id === 'tasks') li.append(budAgents(v, rest === 'agents'));
    const kids = rowsOf(r.id);
    if (kids.length) li.append(h('ul', { class: 'bud-tree' }, kids.map(item)));
    return li;
  };
  // the profile's day budget: its line, or the warning that nothing stops spending
  const pct = day.value ? Math.min(100, (100 * v.day.spent) / day.value) : 0;
  const dayEdit = h('button', { type: 'button', class: 'btn small', 'data-bud-edit': 'day' }, 'Edit');
  const dayBox = h('div', { class: 'bud-day', 'data-bud-row': 'day', 'data-bud-day': day.value === null ? 'none' : String(day.value), id: 'bud-day' },
    h('div', { class: 'bud-line' },
      h('span', { class: 'bud-name' }, 'Profile, a day', h('small', {}, `everything this profile spends on models in a UTC day: it stops all the rows below${v.policy ? ` · the Policy ${v.policy.name}` : ''}`)),
      h('span', { class: 'bud-caps' }, day.value === null ? h('span', { 'data-bud-capv': 'day' }, 'none') : h('b', { 'data-bud-capv': 'day' }, budMoney(day.value))),
      h('span', { class: 'bud-bar' }, day.value ? h('div', { class: `meter${pct >= 80 ? ' warn' : ''}`, role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pct)), 'aria-label': `Profile: ${budMoney(v.day.spent)} of ${budMoney(day.value)} today` }, h('i', { style: `width:${pct.toFixed(1)}%` })) : null),
      h('span', { class: 'bud-spent', 'data-bud-spent': 'day' }, `${budMoney(v.day.spent)} today`),
      dayEdit));
  const dayRow = { id: 'day', label: 'Profile', caps: [day] };
  if (budOpen.has('day')) dayBox.append(budEditor(v, dayRow, focus === 'day' ? 'day' : null));
  dayEdit.addEventListener('click', () => {
    const has = dayBox.querySelector('[data-bud-form="day"]');
    if (has) { has.remove(); budOpen.delete('day'); return; }
    budOpen.add('day'); dayBox.append(budEditor(v, dayRow, 'day'));
  });
  const warn = [];
  if (wait) warn.push(h('p', { class: 'bud-warn', 'data-bud-waits': String(wait.id) }, 'A change of the Policy waits for approval: ',
    h('a', { href: '#inbox/config', 'data-bud-waits-link': String(wait.id) }, `#${wait.id}`), ` by ${wait.by}${wait.why ? ` (${wait.why})` : ''}. One change at a time: approve or reject it in the Inbox first; the values here are the ones in force.`));
  if (day.value === null) {
    const set = h('button', { type: 'button', class: 'btn small pri', 'data-bud-set10': '' }, `Set $${v.newProfileDay}`);
    set.addEventListener('click', () => act(set, async () => { budToast(await budSave(v, [{ cap: day, n: v.newProfileDay }]), `Day budget: $${v.newProfileDay}, in force now`); }));
    warn.push(h('p', { class: 'bud-warn', 'data-bud-noday': '' }, 'No day budget: nothing stops spending.', set));
  } else if (v.over) {
    warn.push(h('p', { class: 'bud-warn', 'data-bud-over': String(v.subDay) }, `Sub-budgets add up to ${budMoney(v.subDay)}, more than the day budget ${budMoney(day.value)}: the day budget stops first.`));
  }
  shell([settingsTabs('finance/budgets', null, { meta: [h('span', { class: 'pill', 'data-bud-today': String(v.day.spent) }, `Today ${budMoney(v.day.spent)}${day.value !== null ? ` of ${budMoney(day.value)}` : ''}`), h('a', { href: '#settings/finance/spend', 'data-bud-spend-link': '' }, 'Spend by day, task and model →')] }),
    h('div', { class: 'bud', 'data-budgets': '' }, dayBox, warn, h('ul', { class: 'bud-tree', 'data-bud-tree': '' }, rowsOf(null).map(item)))]);
  void q;
}
window.dopBudgets = { load: () => api('GET', '/api/budgets'), check: budCheck, save: budSave, view: viewBudgets };
