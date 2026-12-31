// dop · what the Inbox and the task page share: the cards of questions, answers, outbox messages. A part of the
// page (UI_PARTS in shell.js); it uses the page's helpers, read when it runs.
'use strict';
/** Plan again: core plans the step's saved plan anew, and the step waits for a new approval. */
function replanButton(task, step) {
  const b = h('button', { class: 'btn pri', 'data-replan-btn': step }, 'Plan again');
  b.addEventListener('click', () => act(b, () => api('POST', `/api/tasks/${encodeURIComponent(task)}/replan-step`, { step }), `${task}: planning again; ${step} will wait for a new approval`));
  return b;
}
const answerDraftText = (c) => (c.answers.length > 1 ? c.answers.map((a, i) => `${i + 1}. ${a}`).join('\n') : c.answers[0] || '');
/** Puts a page with a chat beside it on screen; the chat is moved, not made again (draft, scroll, focus stay). */
async function keepChat(sc, first, build) {
  chatDraw = sc.draw;
  const focus = sc.el.contains(document.activeElement) ? document.activeElement : null;
  const sel = focus === sc.box ? [sc.box.selectionStart, sc.box.selectionEnd] : null;
  const top = sc.log.scrollTop;
  const back = handsOn.spot(sc.el, sc.toggle);
  shell(build()); // built only now: moving the chat into the new page takes its focus, which was kept just above
  if (!sc.el.isConnected) back(); // held: the chat goes back where it was on the page that stays
  if (!sc.el.isConnected) return;
  if (sc.el.syncFold) sc.el.syncFold();
  if (sc.el.syncFull) sc.el.syncFull();
  sc.log.scrollTop = top;
  if (focus) { focus.focus(); if (sel) sc.box.setSelectionRange(...sel); }
  if (first) await sc.start();
}
/** What model calls were given, in tokens, per part (task page, preview). */
function contextTable(rows) {
  return h('table', { class: 't', 'data-context': '' }, h('tr', {}, h('th', {}, 'Call'), h('th', {}, 'Service'), h('th', { class: 'n' }, 'Instructions'), h('th', { class: 'n' }, 'Ticket'), h('th', { class: 'n' }, 'Knowledge'), h('th', { class: 'n' }, 'Tools'), h('th', { class: 'n' }, 'History'), h('th', { class: 'n' }, 'Total'), h('th', {}, '')),
    rows.map((c) => h('tr', { 'data-context-row': c.step }, h('td', { class: 'key' }, c.role === 'execute' ? `step ${c.step}` : c.step), h('td', {}, c.service || '–'), ...['instructions', 'ticket', 'knowledge', 'tools', 'history', 'total'].map((k) => h('td', { class: 'n' }, kilo(c.tokens[k]))),
      h('td', {}, c.over ? h('span', { class: 'pill bad', 'data-over': '' }, 'knowledge over budget') : c.narrowed && c.narrowed.length ? h('span', { class: 'muted' }, `without ${c.narrowed.join(', ')}`) : ''))));
}
/** A time of day in the viewer's own time zone (the browser's), on the 24-hour clock dop uses everywhere. */
const clockAt = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// ---- why a task is not moving (core task-why.ts, owner 2026-12-29: "I should never just wait for a task without
// understanding why it stopped"): one banner on the task page, its job and its Inbox card, one line on its row
/** A time of the banner: the clock today, the date with it further away. */
const whyTime = (ms) => (Math.abs(Date.now() - ms) < 20 * 3_600_000 ? clockAt(ms) : whenText(ms));
/** The banner's first word: Stopped (a person), Waiting (dop or something outside), Stalled, or dop is working. */
const whyWord = (w) => (w.stalled ? 'Stalled' : w.waitingOn === 'person' ? 'Stopped' : w.waitingOn === 'nothing' ? 'dop is working' : 'Waiting');
/** Buttons that make their call right here; the others open the page where it is done (an answer, a playbook, a grant). */
const WHY_CALLS = new Set(['approve', 'retry', 'check-again', 'stop', 'investigate', 'rerun-fix', 'approve-fix', 'raise-task-budget']);
function whyButton(key, a, pri) {
  const attrs = { class: `btn small${pri ? ' pri' : ''}`, 'data-why-act': a.id, title: `${a.label}: ${a.whoText}` };
  if (!a.api || !WHY_CALLS.has(a.id)) return h('a', { ...attrs, href: a.href }, a.label);
  const b = h('button', { type: 'button', ...attrs }, a.label);
  b.addEventListener('click', () => {
    if (a.id === 'stop' && !confirm(`Stop ${key}? The running step is aborted and its credentials are revoked.`)) return;
    act(b, () => api(a.api.method, a.api.path, a.api.body || {}), `${key}: ${a.label}`);
  });
  return b;
}
/**
 * "Stopped: <reason> · since 14:02 · [next action]" (a person must act), "Waiting: …" (dop waits on a lock, a slot, the
 * quota window, or on a check outside), "Stalled: no progress for 38 min …", or "dop is working: <step>, last activity
 * 2 min ago". Who may press the button and when dop knows it moves on are under it.
 */
function whyBanner(w, key) {
  if (!w) return null;
  const working = w.waitingOn === 'nothing';
  const text = h('span', { class: 'wt', 'data-why-text': '' }, h('b', {}, `${whyWord(w)}: `), w.reason,
    working ? (w.working ? `, last activity ${ago(w.working.lastAt)}` : '') : ` · since ${whyTime(w.since)}`);
  const acts = [w.nextAction ? whyButton(key, w.nextAction, true) : null, ...(w.also || []).map((a) => whyButton(key, a, false))].filter(Boolean);
  const sub = [w.nextAction ? `${w.nextAction.label}: ${w.nextAction.whoText}` : working || w.waitingOn === 'person' ? '' : 'Nothing to press: it goes on by itself',
    w.eta ? `${cap(w.eta.what)}: ${whyTime(w.eta.at)}` : ''].filter(Boolean).join(' · ');
  return h('div', { class: 'whyb', role: 'status', 'data-why': w.code, 'data-why-on': w.waitingOn, ...(w.stalled ? { 'data-why-stalled': String(w.stalled.minutes) } : {}) },
    text, acts.length ? h('span', { class: 'wa' }, acts) : null, sub ? h('span', { class: 'ws', 'data-why-sub': '' }, sub) : null);
}
// ---- Close a failed or blocked task (owner 2026-12-30, core task-close.ts): a reason (obsolete, done another way, a
// duplicate of another task, won't do), one task or many (Select on Jobs, the boxes of Why tasks fail); the task leaves
// the counts and the lists, Jobs → Closed keeps it with Undo. A blocked task is stopped first. A person's only.
const CLOSE_WHY = [['obsolete', 'Obsolete'], ['done-another-way', 'Done another way'], ['duplicate', 'Duplicate of…'], ['wont-do', 'Won\'t do']];
const CLOSE_WORDS = { obsolete: 'obsolete', 'done-another-way': 'done another way', duplicate: 'duplicate', 'wont-do': 'won\'t do' };
const closedText = (c) => `Closed by ${c.by}: ${c.reason === 'duplicate' && c.duplicateOf ? `duplicate of ${c.duplicateOf}` : CLOSE_WORDS[c.reason] || c.reason}${c.comment ? ` (${c.comment})` : ''}`;
/** A task a person may close: it failed or is blocked, and is not closed yet. */
const closable = (t) => !!t && (t.state === 'Failed' || t.state === 'Blocked') && !t.closed;
/** Undo of a close (one or many): the tasks are back in the lists; a task the close stopped stays Failed. */
async function undoClose(keys) {
  try {
    if (keys.length === 1) await api('POST', `/api/tasks/${encodeURIComponent(keys[0])}/close/undo`, {});
    else await api('POST', '/api/tasks/close/undo', { tasks: keys });
    toast(keys.length === 1 ? `${keys[0]} is back in the lists` : `Undone: ${keys.length} tasks are back in the lists`);
  } catch (e) { failed(e); }
  refresh();
}
/** "Closed by lee: duplicate of MCP-3 · Undo" under a closed task's row and on its page. */
function closedLineEl(t) {
  const un = h('button', { type: 'button', class: 'btn ghost small', 'data-close-undo': t.key, title: 'Back in the lists and counts' }, 'Undo');
  un.addEventListener('click', (e) => { e.stopPropagation(); un.disabled = true; undoClose([t.key]); });
  return h('span', { class: 'jclosed', 'data-closed': t.closed.reason }, closedText(t.closed), t.closed.at ? ` · ${ago(t.closed.at)}` : '', ' ', un);
}
/**
 * The Close form: the reason as chips (Duplicate of… asks for the task it repeats), a comment, Close (N). Several at
 * once ask once more with their number; the toast after it has Undo for all of them.
 */
function closeForm(tasks, done) {
  const keys = tasks.map((t) => t.key);
  let why = '';
  const dup = h('input', { type: 'text', maxlength: '200', placeholder: 'the task it repeats, e.g. MCP-3', 'aria-label': 'Duplicate of', 'data-close-dup': '', hidden: '' });
  const chips = CLOSE_WHY.map(([v, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', 'data-close-why': v, onclick: () => {
    why = v;
    for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.closeWhy === v));
    dup.hidden = v !== 'duplicate';
    if (v === 'duplicate') dup.focus();
  } }, label));
  const note = h('input', { type: 'text', maxlength: '300', placeholder: 'a comment (optional)', 'aria-label': 'Comment', 'data-close-comment': '' });
  const err = h('div', { class: 'ferr', role: 'alert' });
  const blocked = tasks.filter((t) => t.state === 'Blocked').length;
  const go = h('button', { class: 'btn pri', type: 'submit', 'data-close-go': String(keys.length) }, keys.length > 1 ? `Close ${keys.length}` : 'Close');
  const form = h('form', { class: 'fpanel', 'data-close-form': String(keys.length), onsubmit: async (e) => {
    e.preventDefault();
    if (!why) { err.textContent = 'Pick why it needs nothing more.'; return; }
    if (why === 'duplicate' && !dup.value.trim()) { err.textContent = 'Say which task it repeats.'; dup.focus(); return; }
    if (keys.length > 1 && !confirm(`Close ${keys.length} tasks as ${why === 'duplicate' ? `duplicates of ${dup.value.trim()}` : CLOSE_WORDS[why]}?${blocked ? ` ${many(blocked, 'blocked task')} ${blocked === 1 ? 'is' : 'are'} stopped first.` : ''} They leave the lists; Jobs → Closed keeps them.`)) return;
    go.disabled = true;
    const body = { reason: why, ...(why === 'duplicate' ? { duplicateOf: dup.value.trim() } : {}), ...(note.value.trim() ? { comment: note.value.trim() } : {}) };
    try {
      let ok = [], bad = [];
      if (keys.length === 1) { await api('POST', `/api/tasks/${encodeURIComponent(keys[0])}/close`, body); ok = keys; }
      else {
        const r = await api('POST', '/api/tasks/close', { tasks: keys, ...body });
        ok = r.results.filter((x) => x.ok).map((x) => x.task); bad = r.results.filter((x) => !x.ok);
      }
      toast(`${ok.length === 1 ? `${ok[0]} closed` : `Closed ${ok.length}`}${bad.length ? `; ${bad.length} refused: ${bad[0].task}: ${bad[0].error}` : ''}`, ok.length ? () => undoClose(ok) : undefined);
      done(ok); refresh();
    } catch (x) { err.textContent = x.message; go.disabled = false; }
  } },
  h('div', { class: 'fdur', role: 'group', 'aria-label': 'Why it is closed' }, h('span', { class: 'muted small' }, 'Why'), chips),
  dup, h('label', { class: 'fl' }, h('span', {}, 'Comment'), note),
  blocked ? h('p', { class: 'muted small', 'data-close-blocked': String(blocked) }, keys.length === 1 ? 'It is blocked: Close stops it first (its credentials are revoked); Undo does not start it again.' : `${many(blocked, 'blocked task')}: Close stops ${blocked === 1 ? 'it' : 'them'} first; Undo does not start ${blocked === 1 ? 'it' : 'them'} again.`) : null,
  h('div', { class: 'row' }, go, h('button', { class: 'btn', type: 'button', onclick: () => done([]) }, 'Cancel')), err);
  return form;
}
/**
 * A task that needs a playbook (SPEC §7.3): nothing fits, not even a built-in fallback, so a person decides. Three ways
 * on: Investigate read-only (the built-in fallback that only reads), Pick a playbook (the profile's and the built-in
 * ones, with their tiers; its writes wait for approval as always), Draft a new playbook. Nothing ran before the click.
 */
function playbookChoiceCard(task, c) {
  if (!c) return null;
  const k = encodeURIComponent(task);
  const inv = c.investigate ? h('button', { type: 'button', class: 'btn pri small', 'data-pb-investigate': task }, 'Investigate read-only') : null;
  if (inv) inv.addEventListener('click', () => act(inv, () => api('POST', `/api/tasks/${k}/investigate`, {}), `${task}: investigating, read-only`));
  const sel = h('select', { 'aria-label': 'Playbook', 'data-pb-list': task }, h('option', { value: '' }, 'Pick a playbook…'),
    ...(c.playbooks || []).map((p) => h('option', { value: p.name }, `${p.title} · ${p.name}${p.builtin ? ' (built in)' : ''} · ${p.tiers.join(', ')}`)));
  const pick = h('button', { type: 'button', class: 'btn small', 'data-pb-pick': task }, 'Pick a playbook');
  pick.disabled = true;
  sel.addEventListener('change', () => { pick.disabled = !sel.value; });
  pick.addEventListener('click', () => act(pick, () => api('POST', `/api/tasks/${k}/playbook`, { playbook: sel.value }), `${task}: playbook ${sel.value}`));
  return h('section', { class: 'card pbchoice', 'data-playbook-choice': task },
    h('div', { class: 'hd' }, h('span', { class: 'ti' }, 'Needs a playbook'), h('span', { class: 'pill you' }, 'you decide'), h('span', { class: 'muted small' }, 'not a failure')),
    h('p', { class: 'small', style: 'margin:6px 0', 'data-pb-reason': '' }, c.reason),
    h('p', { class: 'muted small', style: 'margin:0 0 6px' }, 'Nothing has run. Investigate only reads and proposes the fix; a picked playbook is planned now and its changes wait for approval as usual.'),
    h('div', { class: 'row pbrow' }, inv, sel, pick, h('a', { class: 'btn small', href: c.draft || '#config/new/Playbook', 'data-pb-draft': task }, 'Draft a new playbook')));
}
/** How long dop's question waits, its reminders, who else was asked, when it pauses (SPEC §7.4), in one line. */
function questionWaitText(w) {
  if (!w) return '';
  const fut = (ms) => (ms > Date.now() ? `in ${shortAgo(Date.now() - (ms - Date.now()))}` : 'now');
  if (w.paused) return `paused: no answer for ${lasted(w.at)} — answer and it goes on; nothing failed`;
  return [`asked ${lasted(w.at)} ago`, w.reminders ? `reminded ${w.reminders}×` : 'not reminded yet', w.nextReminder ? `next reminder ${fut(w.nextReminder)}` : null,
    w.escalatedTo && w.escalatedTo.length ? `also asked ${w.escalatedTo.join(', ')}` : null, w.expires ? `pauses ${fut(w.expires)} without an answer` : null].filter(Boolean).join(' · ');
}
/** What dop asked the requester (the job is Clarifying), answerable right in the job's chat; kept while the page redraws. */
const noteEls = new Map();
/** The chat's draft for this round of questions, or null (a draft is for the question it was made for only). */
function draftFor(d, kind, ref) { return d && d.kind === kind && (kind === 'ask' ? d.ask === ref : d.asked === ref) ? d : null; }
const draftMark = (d) => h('p', { class: 'muted small draftmark', 'data-answer-filled': d.id }, '✦ Drafted by the chat — check before sending.');
/**
 * A box filled with the chat's draft (SPEC §5.10.20): only while the person has not written there themselves; marked
 * until it is sent. Returns the draft's id once filled, for the send (the chat's card then says sent from the task page).
 */
function fillChatDraft(el, d, put) {
  if (!d || el.dataset.filled === d.id) return;
  if (!put(d)) return;
  el.dataset.filled = d.id;
}
function askedNote(key, asked, draft) {
  const k = `asked:${key}:${asked.at}`;
  if (noteEls.has(k)) { const el = noteEls.get(k); if (el.fill) el.fill(draft); return el; }
  const n = asked.questions.length;
  const one = n === 1;
  // one field per question (owner 2026-12-28): the open ones are empty and highlighted, never a placeholder to hunt
  const rows = asked.questions.map((x, i) => {
    const ta = h('textarea', { rows: one ? 3 : 2, 'aria-label': one ? 'your answer to dop\'s question' : `answer ${i + 1}: ${x}`, 'data-asked-answer': key, 'data-asked-q': i + 1,
      placeholder: one ? 'Your answer: it goes on the task as a comment on the ticket would, and dop goes on' : 'Your answer, or leave it open' });
    const meta = h('div', { class: 'asq-meta', 'data-asked-meta': i + 1 });
    const li = h('li', { class: 'asq', 'data-asked-qi': i + 1 }, h('div', { class: 'asq-q' }, x), ta, meta);
    return { ta, meta, li, sug: null };
  });
  const send = h('button', { class: 'btn pri', 'data-asked-send': key }, one ? 'Send the answer' : `Send ${n} answers`);
  const oc = openChoice('data-asked-open', key);
  let drafted = false; // a suggestion or the chat's draft came in: its empty fields are open questions now
  const refresh = () => {
    const filled = rows.filter((r) => r.ta.value.trim()).length;
    // nothing written and no draft yet: nothing is "open", the fields are simply empty
    const pristine = !filled && !drafted;
    for (const r of rows) {
      const open = !r.ta.value.trim();
      r.li.classList.toggle('open', open && !pristine);
      r.li.dataset.askedState = open ? 'open' : r.sug !== null && r.ta.value === r.sug ? 'suggested' : 'written';
      const ed = r.meta.querySelector('[data-asked-edited]');
      if (ed) ed.hidden = !(r.sug !== null && !open && r.ta.value !== r.sug);
    }
    useAllShown();
    send.textContent = pristine ? (one ? 'Send the answer' : `Send ${n} answers`) : answersLabel(n, filled, one);
    send.dataset.open = String(pristine ? 0 : n - filled);
    oc.row.hidden = pristine || filled === n;
    // nothing to send (nothing written, or all of them asked again later): the button says so (never a toast after the click)
    const none = pristine || (!filled && oc.sel.value === 'later');
    send.disabled = none;
    send.title = pristine ? 'Write an answer first' : none ? 'Nothing to send: write an answer, or let dop decide the open ones' : '';
  };
  for (const r of rows) r.ta.addEventListener('input', refresh);
  oc.sel.addEventListener('change', refresh);
  // Suggest answers (SPEC §5.6.13): when the card shows (the person's switch, on by default) and on the button, the chat's
  // model drafts the answers with their sources (cached on the server: a redraw costs nothing); only the empty fields
  // take them, marked "suggested by dop · why"; the person edits, uses or clears them and sends: nothing is sent by itself
  const sg = asked.suggest && asked.suggest.show ? asked.suggest : null;
  const sgBox = h('div', { class: 'kai-box asg', 'data-asked-sources': key, 'aria-live': 'polite' });
  let sgLast = null; // { id } of the suggestion put into the fields
  const sgBtn = sg ? h('button', { type: 'button', class: 'btn', 'data-asked-suggest': key, ...(sg.on ? {} : { disabled: true }),
    title: sg.on ? `dop drafts an answer to each question from what it can read here (facts, settings, the repositories), with where it found it; you edit and send it (at most $${sg.usd.toFixed(2)})` : `Suggest answers is off: ${sg.why}` }, '✦ Suggest answers') : null;
  const useAll = h('button', { type: 'button', class: 'btn', 'data-asked-use-all': key, hidden: true }, 'Use all suggestions');
  const src = (x) => x.link ? h('a', { class: 'kev', href: x.link, 'data-asked-source': x.ref, title: x.label }, x.label) : h('span', { class: 'kev', 'data-asked-source': x.ref, title: x.label }, x.label);
  const fit = (row) => { row.ta.rows = Math.min(6, Math.max(2, Math.ceil(row.ta.value.length / (innerWidth < 600 ? 34 : 70)))); };
  const useAllShown = () => { useAll.hidden = !rows.some((row) => row.sug !== null && row.ta.value !== row.sug); };
  const sgShow = (r) => {
    sgLast = { id: r.id };
    rows.forEach((row, i) => {
      const a = r.answers.find((x) => x.index === i);
      const before = row.sug;
      if (!a || a.status === 'open') {
        row.sug = null;
        if (row.ta.value === before) row.ta.value = '';
        row.meta.replaceChildren(h('div', { class: 'kai nf', 'data-asked-item': i + 1, 'data-asked-status': 'open' }, h('b', {}, 'open'), ` · ${(a && a.why) || 'dop does not know this'}. Write it, or leave it open.`));
        return;
      }
      row.sug = a.answer;
      // only an empty field (or one still holding the last suggestion) takes it: what the person wrote stays
      if (!row.ta.value.trim() || row.ta.value === before) { row.ta.value = a.answer; fit(row); }
      const use = h('button', { type: 'button', class: 'linkish', 'data-asked-use': i + 1 }, 'Use');
      const clear = h('button', { type: 'button', class: 'linkish', 'data-asked-clear': i + 1 }, 'Clear');
      use.addEventListener('click', () => { row.ta.value = row.sug; fit(row); refresh(); row.ta.focus({ preventScroll: true }); });
      clear.addEventListener('click', () => { row.ta.value = ''; fit(row); refresh(); row.ta.focus({ preventScroll: true }); });
      row.meta.replaceChildren(h('div', { class: `kai${a.confidence === 'low' ? ' low' : ''}`, 'data-asked-item': i + 1, 'data-asked-status': 'proposed' },
        h('b', {}, 'suggested by dop'), h('span', { 'data-asked-edited': '', hidden: true }, ', edited'), a.why ? h('span', { 'data-asked-why': '' }, ` · why: ${a.why}`) : null,
        ' ', h('span', { class: 'kai-c', 'data-asked-confidence': a.confidence }, `${a.confidence} confidence`),
        h('div', {}, h('span', { class: 'muted' }, 'sources '), a.sources.map(src), ' · ', use, ' · ', clear)));
    });
    const open = r.answers.filter((a) => a.status === 'open').length;
    drafted = true;
    sgBox.replaceChildren(h('div', { class: 'kai-cost', 'data-asked-cost': r.costUsd }, `✦ ${r.cached ? 'drafted earlier' : `$${r.costUsd.toFixed(4)}`} · ${r.model}${r.cached ? '' : ` · ${(r.ms / 1000).toFixed(1)} s`} · a draft: check each answer${open ? `; ${open} open, highlighted` : ''}, then send. Nothing is sent by itself.`));
    refresh();
  };
  const sgAsk = async (auto) => {
    if (sgBtn) { sgBtn.disabled = true; sgBtn.textContent = '✦ Looking…'; }
    sgBox.replaceChildren(h('div', { class: 'kai nf', 'data-asked-loading': '' }, '✦ dop reads the facts, the settings and the repositories for these questions…'));
    try {
      const r = await api('POST', `/api/tasks/${encodeURIComponent(key)}/answer/suggest`, { auto });
      sgShow(r);
      if (!auto) { const first = rows.find((x) => !x.ta.value.trim()) || rows[0]; first.ta.focus({ preventScroll: true }); }
    } catch (e) {
      if (e.message === 'sign in') throw e;
      sgBox.replaceChildren(h('div', { class: 'kai nf', 'data-asked-error': '' }, `✦ No suggestion: ${e.message}`));
    } finally { if (sgBtn) { sgBtn.disabled = !sg.on; sgBtn.textContent = '✦ Suggest answers'; } }
  };
  if (sgBtn) sgBtn.addEventListener('click', () => {
    // a second press asks again; it fills only the empty fields, so what the person wrote stays
    const own = rows.some((r) => r.ta.value.trim() && r.ta.value !== r.sug);
    if (own && !confirm('A new draft fills only the empty fields; what you wrote stays. Draft again?')) return;
    sgAsk(false);
  });
  useAll.addEventListener('click', () => { for (const r of rows) if (r.sug !== null) { r.ta.value = r.sug; fit(r); } refresh(); });
  const go = () => {
    if (send.disabled) return;
    const answers = rows.map((r) => r.ta.value.trim());
    const open = answers.filter((x) => !x).length;
    const what = open ? `${n - open} answer${n - open === 1 ? '' : 's'} sent, ${open} open: ${oc.sel.value === 'later' ? 'dop asks them again later' : 'dop decides and states its assumption on the task'}` : 'answer sent: dop reads it and goes on';
    act(send, async () => {
      await api('POST', `/api/tasks/${encodeURIComponent(key)}/answer`, { answers, open: oc.sel.value, asked: asked.at, ...(sgLast ? { suggestion: sgLast.id } : {}), ...(el.dataset.filled ? { draft: el.dataset.filled } : {}) });
      for (const r of rows) r.ta.value = '';
      noteEls.delete(k);
    }, what);
  };
  send.addEventListener('click', go);
  for (const r of rows) r.ta.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); go(); } });
  const el = h('div', { class: 'card cnote', 'data-asked': key, 'data-at': asked.at, role: 'group', 'aria-label': 'dop asked' },
    h('div', { class: 'hd' }, h('span', { class: 'dbadge' }, 'dop asked'), h('span', { class: 'muted small' }, `${ago(asked.at)} · it waits for ${one ? 'this answer' : 'these answers'}`)),
    h('ol', { class: 'aq asqs' }, rows.map((r) => r.li)), sgBox, oc.row, h('div', { class: 'row' }, send, useAll, sgBtn, h('span', { class: 'muted small' }, 'Ctrl+Enter')));
  // the chat's draft fills the empty fields (or the ones it filled before), marked; text the person wrote stays
  let filled = null;
  const mark = h('div', { 'data-answer-mark': '' });
  el.querySelector('ol').before(mark);
  el.fill = (d0) => fillChatDraft(el, draftFor(d0, 'clarify', asked.at), (d) => {
    // a field holding dop's suggestion untouched takes the chat's draft too; text the person wrote never
    if (rows.some((r, i) => r.ta.value.trim() && r.ta.value !== (filled ? filled[i] : '') && r.ta.value !== r.sug)) return false;
    filled = rows.map((r, i) => { r.ta.value = d.answers.length === n ? d.answers[i] || '' : i === 0 ? answerDraftText(d) : ''; return r.ta.value; });
    mark.replaceChildren(draftMark(d));
    drafted = true;
    refresh();
    return true;
  });
  el.fill(draft);
  refresh();
  // the draft made already comes with the card (no request); else, with the switch on, it is drafted now
  if (sg && asked.suggestion) sgShow(asked.suggestion);
  else if (sg && sg.auto && sg.on) setTimeout(() => sgAsk(true), 0);
  noteEls.set(k, el);
  return el;
}
/** What the job's chat shows above its conversation, by context: dop's questions, the access a job could not get. */
const jobNotes = new Map();
/** Puts the Inbox on screen with its chat column, which is made once and moved into the new page (draft, scroll, focus stay). */
/**
 * A question of a task (SPEC §5.6.13): each question with its answer field and "save as fact on <node>" (ticked); what
 * dop found by itself (Before I start) is listed above. Sending wakes the task; the answers become facts at once.
 * Suggested answers (ask-suggest.ts): when the card shows, dop drafts an answer per question (cached on the server, so a
 * redraw costs nothing) and puts it into its empty field, marked "suggested by dop · why: …" with its sources, Use and
 * Clear; one it cannot tell stays empty, with why. Nothing is sent: only Send answers sends, the person's click.
 */
const qSuggestAsked = new Map();
function questionCard(a, draft) {
  const d = draftFor(draft, 'ask', a.id);
  const rows = a.questions.map((q) => {
    const ta = h('textarea', { rows: 2, 'aria-label': q.text, 'data-q-answer': q.id, placeholder: 'Your answer (leave empty if you do not know)' });
    const box = h('input', { type: 'checkbox', checked: true, 'data-q-save': q.id });
    const meta = h('div', { class: 'kai-box qsg', 'data-q-suggest': q.id, 'aria-live': 'polite' });
    return { q, ta, box, meta, sug: null, el: h('div', { class: 'tqrow', 'data-q': q.id },
      h('label', { class: 'tqtext' }, q.label ? h('b', {}, `${q.label}: `) : null, q.text),
      ta, meta,
      h('label', { class: 'muted small tqsave' }, box, ` save as a fact on ${q.where}`)) };
  });
  // the chat's draft for this ask fills the boxes, marked (SPEC §5.10.20): the person checks and sends it
  if (d) for (const r of rows) { const i = d.questions.findIndex((x) => x.id === r.q.id); if (i >= 0 && d.answers[i]) { r.ta.value = d.answers[i]; r.ta.rows = Math.min(8, Math.max(2, Math.ceil(d.answers[i].length / 70))); } }
  const sg = a.suggest && a.suggest.show ? a.suggest : null;
  let sgLast = null; // the draft put into the fields: its id goes with Send answers (the audit says it was used)
  const sgLine = h('div', { class: 'kai-box', 'data-q-suggest-status': a.id, 'aria-live': 'polite' });
  const useAll = h('button', { type: 'button', class: 'btn', 'data-q-use-all': a.id, hidden: true }, 'Use all suggestions');
  const sgBtn = sg ? h('button', { type: 'button', class: 'btn', 'data-q-suggest-btn': a.id, ...(sg.on ? {} : { disabled: true }),
    title: sg.on ? `dop drafts an answer to each question from the task, its step, its log and what it knows, with where it found it; you check and send it (at most $${sg.usd.toFixed(2)})` : `Suggest answers is off: ${sg.why}` }, '✦ Suggest answers') : null;
  const fit = (r) => { r.ta.rows = Math.min(8, Math.max(2, Math.ceil(r.ta.value.length / (innerWidth < 600 ? 34 : 70)))); };
  const mark = (r) => {
    const ed = r.meta.querySelector('[data-q-edited]');
    if (ed) ed.hidden = !(r.sug !== null && r.ta.value.trim() && r.ta.value !== r.sug);
    r.el.dataset.qState = r.sug === null ? (r.ta.value.trim() ? 'written' : 'empty') : r.ta.value === r.sug ? 'suggested' : r.ta.value.trim() ? 'edited' : 'cleared';
    useAll.hidden = !rows.some((x) => x.sug !== null && x.ta.value !== x.sug);
  };
  const src = (x) => x.link ? h('a', { class: 'kev', href: x.link, 'data-q-source': x.ref, title: x.label }, x.label) : h('span', { class: 'kev', 'data-q-source': x.ref, title: x.label }, x.label);
  const show = (r0) => {
    sgLast = { id: r0.id };
    for (const r of rows) {
      const x = r0.answers.find((y) => y.id === r.q.id);
      const before = r.sug;
      if (!x || x.status !== 'proposed') {
        r.sug = null;
        r.meta.replaceChildren(h('div', { class: 'kai nf', 'data-q-suggested': 'open' }, h('b', {}, 'dop could not tell'), ` · ${(x && x.why) || 'nothing it can read answers this'}. Write it, or leave it empty.`));
        mark(r);
        continue;
      }
      r.sug = x.answer;
      // only an empty field (or one still holding the last suggestion) takes it: what the person wrote stays
      if (!r.ta.value.trim() || r.ta.value === before) { r.ta.value = x.answer; fit(r); }
      const use = h('button', { type: 'button', class: 'linkish', 'data-q-use': r.q.id }, 'Use');
      const clear = h('button', { type: 'button', class: 'linkish', 'data-q-clear': r.q.id }, 'Clear');
      use.addEventListener('click', () => { r.ta.value = r.sug; fit(r); mark(r); r.ta.focus({ preventScroll: true }); });
      clear.addEventListener('click', () => { r.ta.value = ''; fit(r); mark(r); r.ta.focus({ preventScroll: true }); });
      r.meta.replaceChildren(h('div', { class: `kai${x.confidence === 'low' ? ' low' : ''}`, 'data-q-suggested': 'proposed' },
        h('b', {}, 'suggested by dop'), h('span', { 'data-q-edited': '', hidden: true }, ', edited'), x.why ? h('span', { 'data-q-why': '' }, ` · why: ${x.why}`) : null,
        x.confidence ? [' ', h('span', { class: 'kai-c', 'data-q-confidence': x.confidence }, `${x.confidence} confidence`)] : null),
      h('div', { class: 'kai', 'data-q-sources': r.q.id }, h('span', { class: 'muted' }, 'sources '), x.sources.map(src), ' · ', use, ' · ', clear));
      mark(r);
    }
    const open = r0.answers.filter((x) => x.status !== 'proposed').length;
    sgLine.replaceChildren(h('div', { class: 'kai-cost', 'data-q-suggest-cost': r0.costUsd }, `✦ ${r0.cached ? 'drafted earlier' : `$${r0.costUsd.toFixed(4)}`} · ${r0.model} · a draft: check each answer${open ? `; ${open} left empty` : ''}, then Send answers. Nothing is sent by itself.`));
  };
  const ask = async (auto) => {
    if (sgBtn) { sgBtn.disabled = true; sgBtn.textContent = '✦ Looking…'; }
    sgLine.replaceChildren(h('div', { class: 'kai nf', 'data-q-suggest-loading': '' }, '✦ dop drafts answers from the task, its step, its log and what it knows…'));
    try {
      // one request per card while it is drafted (the server caches it: a redraw gets the same draft for free)
      let p = auto ? qSuggestAsked.get(a.id) : null;
      if (!p) { p = api('POST', `/api/questions/${a.id}/suggest`, { auto }); if (auto) { qSuggestAsked.set(a.id, p); p.catch(() => null).finally(() => qSuggestAsked.delete(a.id)); } }
      const r0 = await p;
      show(r0);
    } catch (e) {
      if (e.message === 'sign in') throw e;
      sgLine.replaceChildren(h('div', { class: 'kai nf', 'data-q-suggest-error': '' }, `✦ No suggestion: ${e.message}`));
    } finally { if (sgBtn) { sgBtn.disabled = !sg.on; sgBtn.textContent = '✦ Suggest answers'; } }
  };
  if (sgBtn) sgBtn.addEventListener('click', () => {
    const own = rows.some((r) => r.ta.value.trim() && r.ta.value !== r.sug);
    if (own && !confirm('A new draft fills only the empty fields; what you wrote stays. Draft again?')) return;
    ask(false);
  });
  useAll.addEventListener('click', () => { for (const r of rows) if (r.sug !== null) { r.ta.value = r.sug; fit(r); mark(r); } });
  for (const r of rows) r.ta.addEventListener('input', () => mark(r));
  const send = h('button', { class: 'btn pri', 'data-q-send': a.id }, 'Send answers');
  const out = h('div', { class: 'tqres', 'data-q-result': a.id, hidden: true });
  send.addEventListener('click', () => act(send, async () => {
    const answers = {}; const save = {};
    for (const r of rows) { if (r.ta.value.trim()) answers[r.q.id] = r.ta.value.trim(); save[r.q.id] = r.box.checked; }
    const done = await api('POST', `/api/questions/${a.id}/answer`, { answers, save, ...(d ? { draft: d.id } : {}), ...(sgLast ? { suggestion: sgLast.id } : {}) });
    const m = card.querySelector('[data-answer-filled]'); if (m) m.remove();
    out.replaceChildren(answeredBody(done)); out.hidden = false;
    for (const r of rows) r.el.hidden = true;
    send.hidden = true; useAll.hidden = true; sgLine.hidden = true; if (sgBtn) sgBtn.hidden = true;
    // answered here: its card (saved as F… · undo) is shown open in Answered questions, for this address only
    foldHere.set('questions-answered', foldAt());
  }, 'answers sent: the task goes on'));
  const found = (a.resolved || []).length ? h('div', { class: 'muted small', 'data-q-found': '' }, 'dop found by itself: ',
    a.resolved.map((r, i) => [i ? ' · ' : '', h('b', {}, r.label), ` ${r.how === 'fact' ? `(F${r.fact})` : r.how === 'input' ? '(from the ticket)' : '(the task\'s environment)'}`])) : null;
  const card = h('div', { class: 'card it tqcard', 'data-question': a.id, ...(d ? { 'data-filled': d.id } : {}) },
    h('div', { class: 'hd' }, h('span', { class: 'vb' }, a.kind === 'preflight' ? 'Before I start' : a.kind === 'person' ? `${a.by} asks${(a.to || []).length ? ` ${a.to.join(', ')}` : ''}` : `The agent asks${a.step ? ` in step ${a.step}` : ''}`), a.task ? h('a', { class: 'key', href: `#task/${encodeURIComponent(a.task)}` }, a.task) : null, h('span', { class: 'muted' }, ago(a.at))),
    h('p', { class: 'muted small', style: 'margin:4px 0 8px' }, a.kind === 'person' ? `Asked from the task's Context: nothing was known about ${a.questions[0] ? a.questions[0].where : 'it'}. Your answer is saved as a fact there, so dop knows it next time.`
      : a.kind === 'preflight'
      ? `${a.mode === 'read-only' ? 'Its read-only steps run meanwhile; the first step that changes anything waits for this.' : 'No step starts before this is answered.'} dop could not find these in the knowledge. Each answer is saved as a fact, so the next task does not ask again.`
      : 'The task\'s agent could not find this in the knowledge; its step sleeps until you answer.'),
    d ? draftMark(d) : null, found, rows.map((r) => r.el), sgLine, h('div', { class: 'row' }, send, useAll, sgBtn), out);
  // the draft made already comes with the card (no request); else, with the switch on, it is drafted now
  if (sg && a.suggestion) show(a.suggestion);
  else if (sg && sg.auto) setTimeout(() => ask(true), 0);
  return card;
}
/**
 * The task waits for your answer and the chat has no draft for it yet: it offers to draft one (SPEC §5.10.20). The
 * button asks the chat as you, in this task's conversation; the draft comes back as a card you send.
 */
const draftOffered = new Set();
function draftOfferNote(key) {
  const k = `draft-offer:${key}`;
  if (noteEls.has(k)) return noteEls.get(k);
  const b = h('button', { type: 'button', class: 'btn small pri', 'data-answer-offer': key }, '✦ Draft answers');
  b.addEventListener('click', async () => {
    const sc = sideChat && sideChat.panel;
    if (!sc || !sc.say) return;
    sc.reveal();
    b.disabled = true;
    // asked once: the card comes in the conversation, the offer goes
    draftOffered.add(key);
    el.remove();
    try { await sc.say('Draft the answers to the questions this task waits for.'); } finally { b.disabled = false; }
  });
  const el = h('div', { class: 'card cnote', 'data-answer-offer-note': key, role: 'group', 'aria-label': 'Draft answers' },
    h('div', { class: 'hd' }, h('span', { class: 'dbadge' }, 'dop waits'), h('span', { class: 'muted small' }, 'for your answer on this task')),
    h('p', { class: 'muted small', style: 'margin:4px 0 6px' }, 'The chat can draft the answers from what it knows and looks up. You check them on its card and send them yourself.'), b);
  noteEls.set(k, el);
  return el;
}
/** What was answered and where it was saved: "saved as F123 on Billing API · undo". */
function answeredBody(a) {
  const k = a.knowledge ? answerFactsLine(a.knowledge, async () => { try { const ib = await api('GET', '/api/inbox'); const n = [...(ib.questionsAnswered || []), ...(ib.questions || [])].find((x) => x.id === a.id); if (n && n.knowledge && k.isConnected) k.replaceWith(answerFactsLine(n.knowledge)); } catch { /* the next redraw */ } }) : null;
  return h('div', {}, answeredList(a), k);
}
function answeredList(a) {
  return h('ul', { class: 'tqdone' }, (a.answers || []).map((x) => {
    const q = a.questions.find((y) => y.id === x.q) || { text: x.q };
    const undo = x.fact && !x.why && !x.undone ? h('button', { type: 'button', class: 'linkish', 'data-q-undo': x.fact }, 'undo') : null;
    if (undo) undo.addEventListener('click', () => act(undo, async () => { await api('POST', `/api/questions/${a.id}/undo`, { fact: x.fact }); undo.replaceWith(h('span', { class: 'muted' }, 'undone: archived')); }, `F${x.fact} archived`));
    return h('li', { 'data-q-done': x.q }, h('div', { class: 'muted small' }, q.text), h('div', {}, x.text),
      h('div', { class: 'small', 'data-q-saved': x.fact || '' }, x.undone ? h('span', { class: 'muted' }, `F${x.fact} undone: archived`)
        : x.fact && !x.why ? [h('span', { class: 'pill ok' }, `saved as F${x.fact}`), ` on ${x.where || q.where || ''} · `, undo]
        : h('span', { class: 'muted' }, x.why || 'not saved')));
  }));
}
/**
 * What one answer saved as knowledge (SPEC §5.6.15): "Saved as knowledge: 2 facts · Undo", each fact with its node,
 * "from your answer on <task>"; one-offs stay on the task. While dop still reads the answer it says so and looks again.
 */
function answerFactsLine(r, again) {
  const el = h('div', { class: 'afacts', 'data-answer-facts': r.id, 'data-status': r.status });
  const kept = (r.facts || []).filter((f) => !f.known);
  const live = kept.filter((f) => f.status === 'confirmed');
  const stay = (r.oneOffs || []).length ? h('span', { class: 'muted' }, ` · ${many(r.oneOffs.length, 'detail')} stayed on this task only`) : null;
  if (r.status === 'reading') {
    el.append(h('span', { class: 'muted' }, '✦ dop reads your answer for facts that last…'));
    if (again) setTimeout(again, 2500);
    return el;
  }
  if (r.status !== 'done') { el.append(h('span', { class: 'muted' }, `Not read for knowledge: ${r.why || 'it could not be read'}. Your answer is on the task.`)); return el; }
  if (!(r.facts || []).length) { el.append(h('span', { class: 'muted' }, 'Nothing lasting to save: your answer stays on this task.'), stay || ''); return el; }
  const undo = r.undone || !live.length ? null : h('button', { type: 'button', class: 'linkish', 'data-answer-facts-undo': r.id, title: 'Archive the facts this answer saved (their history keeps them)' }, 'Undo');
  if (undo) undo.addEventListener('click', () => act(undo, async () => { const n = await api('POST', `/api/knowledge/from-answer/${r.id}/undo`, {}); el.replaceWith(answerFactsLine(n, again)); }, 'the facts from your answer are archived'));
  el.append(h('div', {}, h('b', {}, r.undone ? 'Undone: ' : 'Saved as knowledge: '), many(kept.length || r.facts.length, 'fact'), r.undone ? ' archived' : '', undo ? [' · ', undo] : null, stay),
    h('ul', { class: 'afacts-list' }, r.facts.map((f) => h('li', { 'data-answer-fact': f.id, 'data-fact-status': f.status },
      h('a', { href: `#knowledge/tree/${encodeURIComponent(f.node)}`, class: 'key' }, `F${f.id}`), ' ', h('span', { class: f.status === 'retired' ? 'struck' : '' }, f.text),
      h('span', { class: 'muted small' }, ` · on ${f.where}${f.known ? ' · known already' : ` · from your answer on ${r.task}`}`)))));
  return el;
}
/** The job's chat after an answer to dop's questions: what it saved as knowledge (kept while the page redraws). */
function answerFactsNote(key, r) {
  const k = `afacts:${key}:${r.id}:${r.status}:${r.undone ? 1 : 0}`;
  if (noteEls.has(k)) return noteEls.get(k);
  const el = h('div', { class: 'card cnote', 'data-answer-facts-note': key, 'data-at': r.at, role: 'group', 'aria-label': 'Knowledge from your answer' },
    h('div', { class: 'hd' }, h('span', { class: 'dbadge' }, 'from your answer'), h('span', { class: 'muted small' }, `${ago(r.at)} · ${r.by}`)));
  const again = async () => {
    if (!el.isConnected) return;
    try { const v = await api('GET', `/api/tasks/${encodeURIComponent(key)}`); const n = (v.answerFacts || []).find((x) => x.id === r.id); if (n) el.querySelector('[data-answer-facts]').replaceWith(answerFactsLine(n, again)); } catch { /* the next redraw shows it */ }
  };
  el.append(answerFactsLine(r, again));
  noteEls.set(k, el);
  return el;
}
/** The categories of a failure cause (SPEC §5.10.21): the words and the pill colour, one meaning one colour on every page. */
const FAIL_CAT = { tool: ['Missing tool', 'bad'], permission: ['Missing permission', 'bad'], context: ['Missing context', 'you'], plan: ['Wrong plan or model mistake', 'you'],
  infra: ['Infrastructure error', 'bad'], budget: ['Budget or time limit', 'you'], human: ['Stopped by a person', ''], bug: ['dop bug', 'bad'] };
/** A link's words with one arrow at the end ("Agents → playbooks" keeps its own). */
const arrowed = (w) => (w.includes('→') ? w : `${w} →`);
const failChip = (c, n) => h('span', { class: `pill ${(FAIL_CAT[c] || [])[1] || ''}`, 'data-fail-chip': c }, (FAIL_CAT[c] || [c])[0], n !== undefined ? ` ${n}` : '');
/** Add repo to connection (SPEC §8.1): a step's repository outside its agent's connection, added in one change (a widened agent grant: a proposal). */
function addRepoButton(x) {
  const b = h('button', { type: 'button', class: 'btn small pri', 'data-fail-add-repo': `${x.agent}/${x.via}/${x.repo}`, title: `${x.repo} into what ${x.agent} may ${x.write ? 'write in' : 'read'} through ${x.via}` }, 'Add repo to connection');
  b.addEventListener('click', () => act(b, async () => {
    const r = await api('POST', `/api/agents/${encodeURIComponent(x.agent)}/repos`, { via: x.via, repo: x.repo, write: !!x.write });
    toast(r.status === 'proposed' ? `Proposal #${r.id} waits for approval: ${x.repo} for ${x.agent}` : `${x.repo} added to ${x.via}: retry the task`);
  }));
  return b;
}
/**
 * "Raise this task's budget by $N" (task-budget.ts): on a task its own budget stopped, a person adds N (one more task
 * budget, at most $20) for this task only; the button then says Retry goes on. Audited; never a token or an agent.
 */
function raiseBudgetButton(key, budget, via) {
  if (!budget || budget.usdPerTask === null || budget.usdPerTask === undefined || budget.inForce === undefined || budget.spent < budget.inForce) return null;
  const n = budget.raiseUsd || 2;
  const b = h('button', { class: 'btn small', 'data-raise-budget': key, title: `This task may spend ${usd(n)} more (now ${usd(budget.inForce)}, spent ${usd(budget.spent)}); every other task keeps the Policy's ${usd(budget.usdPerTask)}` }, `Raise this task's budget by ${usd(n)}`);
  b.addEventListener('click', () => act(b, async () => { const r = await api('POST', `/api/tasks/${encodeURIComponent(key)}/budget`, { usd: n, via }); if (r.retry) toast(`${key}: budget ${usd(r.after)} — press Retry to go on`); }, `${key}: budget raised by ${usd(n)}`));
  return b;
}
