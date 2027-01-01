// dop · one task's page (#task/<key>): its steps, the worker's screen, its knowledge and its answers. A part of the
// page loaded when its address opens (UI_PARTS in shell.js); it uses the page's helpers, read when it runs.
'use strict';
/** Which recipes (playbooks) triage was offered for the ticket, and why the others were left out (core's fit by intake). */
const offeredLine = (v) => (v.offered ? h('p', { class: 'muted', 'data-offered': '' }, v.offered) : null);
/** Why an offered playbook was not the one: a built-in fallback, nothing of the profile fitted, or another fitted better. */
function notPickedWhy(tr, o) {
  if (o.builtin) return tr.fallback && tr.fallback.playbook === tr.playbook ? 'built-in fallback, another one was taken' : 'built-in fallback: only when no playbook of this profile fits';
  if (tr.fallback && tr.fallback.playbook === tr.playbook) return 'offered, did not fit: nothing of this profile fitted, so a fallback runs';
  if (tr.by === 'person') return 'offered at triage; a person picked another';
  return `offered, not picked: ${tr.playbook} fitted the ticket better`;
}
const agentLink = (agent, recipe) => h('a', { href: `#settings/ai/agents/${encodeURIComponent(agent)}${recipe ? `?recipe=${encodeURIComponent(recipe)}` : ''}` }, agent);
/**
 * The task page's "Playbook: code-change · agent developer — <why>" (owner 2026-12-29): why triage chose it, then a fold
 * with the other playbooks offered (each with its agent and why it was not picked) and the ones left out before the
 * model was asked (the intake's fit), plus Change playbook while no change step of the plan has started.
 */
function triageWhyBlock(v) {
  const tr = v.triage;
  if (!tr || !tr.playbook) return offeredLine(v);
  const others = (tr.offered || []).filter((o) => o.name !== tr.playbook);
  const left = tr.leftOut || [];
  const n = others.length + left.length;
  const line = h('p', { class: 'small', style: 'margin:4px 0', 'data-triage-why': tr.playbook, 'data-triage-by': tr.by },
    h('b', {}, 'Playbook: '), h('code', {}, tr.playbook), tr.agent ? [' · agent ', agentLink(tr.agent, tr.playbook)] : null,
    h('span', { class: 'muted', 'data-triage-reason': '' }, tr.why ? ` — ${tr.why}` : ' — no reason was recorded (triaged before dop kept one)'));
  const item = (name, agent, title, why, kind) => h('li', { 'data-triage-other': name, 'data-triage-kind': kind },
    h('code', {}, name), title ? h('span', { class: 'muted' }, ` ${title}`) : null, agent ? [' · agent ', agentLink(agent, name)] : null, h('span', { class: 'muted' }, ` — ${why}`));
  let change = null;
  if (tr.change && tr.change.playbooks.length) {
    const k = encodeURIComponent(v.task.key);
    const sel = h('select', { 'aria-label': 'Another playbook', 'data-triage-change-list': '' }, h('option', { value: '' }, 'Another playbook…'),
      ...tr.change.playbooks.map((p) => h('option', { value: p.name }, `${p.title} · ${p.name} · agent ${p.agent}${p.builtin ? ' (built in)' : ''}`)));
    const go = h('button', { type: 'button', class: 'btn small', 'data-triage-change': v.task.key, disabled: '' }, 'Change playbook');
    sel.addEventListener('change', () => { go.disabled = !sel.value; });
    go.addEventListener('click', () => { if (sel.value && confirm(`Change the playbook of ${v.task.key} to ${sel.value}? Its plan is made again from the start; nothing that changes anything has run yet, and the new steps wait for approval as usual.`)) act(go, () => api('POST', `/api/tasks/${k}/playbook`, { playbook: sel.value }), `${v.task.key}: playbook ${sel.value}`); });
    change = h('div', { class: 'row', style: 'margin-top:6px', 'data-triage-change-row': '' }, sel, go, h('span', { class: 'muted small' }, 'No change step has started: the new playbook is planned from the start.'));
  }
  if (!n && !change) return line;
  const fold = h('details', { class: 'small', style: 'margin:0 0 6px', 'data-triage-others': String(n) },
    h('summary', { class: 'muted' }, n ? `Other playbooks offered (${n})` : 'Change playbook'),
    n ? h('ul', { style: 'margin:4px 0;padding-left:18px' },
      others.map((o) => item(o.name, o.agent, o.title, notPickedWhy(tr, o), o.builtin ? 'fallback' : 'not-picked')),
      left.map((x) => item(x.name, null, null, `left out by ${tr.pinned ? `Intake ${tr.pinned}` : 'the intake'}: ${x.why}`, 'left-out'))) : null,
    change);
  return [line, fold];
}
/** Why the task has its environment, when core chose it (an intake's default). */
const envWhy = (v) => { const r = v.audit.filter((x) => x.kind === 'task.environment').at(-1); return r ? ` (${r.data.why})` : ''; };
/**
 * The task page: its service and how it was chosen. A person picks it (a searchable list by team, or none); without a
 * match dop suggests one from the task's words with why and how sure, applied only by Use; steps that ran keep theirs.
 */
function taskKnowledge(v) {
  if (!v.service) return null;
  const s = v.service;
  const key = v.task.key;
  const ran = (v.context || []).length > 0 && !['Done', 'Failed'].includes(v.task.state);
  const choices = s.choices && s.choices.length ? s.choices : (s.services || []).map((x) => ({ service: x, title: x, team: null, teamTitle: null }));
  const opts = [{ value: '', label: 'no service', hint: 'only the facts of the whole company' },
    ...choices.map((c) => ({ value: c.service, label: c.service, ...(c.title && c.title !== c.service ? { hint: c.title } : {}), group: c.teamTitle || c.team || 'No team' }))];
  const sel = dd({ ariaLabel: 'Service', value: s.service || '', attrs: { 'data-task-service': '' }, options: opts });
  const next = ran ? 'the next steps get its knowledge; steps that ran keep what they were given' : 'its steps get its knowledge';
  const set = (el, service, suggestion) => act(el, () => api('POST', `/api/tasks/${encodeURIComponent(key)}/service`, { service: service || null, ...(suggestion ? { suggestion: true } : {}) }), `${key}: service ${service || 'none'}; ${next}`);
  sel.addEventListener('change', () => set(sel, sel.value || null));
  const person = s.by && s.by !== 'core';
  const how = person ? h('span', { class: 'muted', 'data-service-by': s.by, title: s.why || '' }, `set by ${s.by}${s.at ? ` ${ago(s.at)}` : ''}${s.via && !['dashboard', 'suggestion'].includes(s.via) ? ` (${s.via === 'api' ? 'API' : s.via === 'mcp' ? 'MCP' : s.via})` : s.via === 'suggestion' ? ' (dop\'s suggestion)' : ''}`) : h('span', { class: 'muted' }, s.why);
  const line = h('p', { class: 'sub', 'data-service-line': s.service || '' }, 'Service ', sel, ' ', how, ' · ', h('a', { href: jobCtxHref(key), 'data-task-context': key }, 'what it gets'),
    s.service ? [' · ', h('a', { href: `#knowledge/node/service/${encodeURIComponent(s.service)}`, 'data-task-knode': s.service }, 'its knowledge')] : null,
    ran ? h('span', { class: 'muted small', 'data-service-ran': '' }, ' · a change applies to the next steps') : null);
  const g = s.suggestion;
  if (!g || s.service) return line;
  const use = h('button', { class: 'btn pri small', 'data-service-use': g.service }, `Use ${g.service}`);
  use.addEventListener('click', () => set(use, g.service, true));
  const other = h('button', { class: 'btn ghost small', 'data-service-other': '' }, 'Pick another');
  other.addEventListener('click', () => { const b = sel.querySelector('.dd-btn'); if (b) b.click(); });
  const sure = `confidence: ${g.confidence}`;
  return [line, h('p', { class: 'sub svc-sug', 'data-service-suggest': g.service, 'data-confidence': g.confidence },
    h('span', {}, 'dop suggests ', h('b', {}, g.service), g.title && g.title !== g.service ? ` (${g.title})` : '', ': ', g.why || 'its words fit', ' '),
    h('span', { class: `pill ${g.confidence === 'high' ? 'run' : g.confidence === 'medium' ? 'you' : ''}`, 'data-service-sure': g.confidence, title: `${{ high: 'clearly this one', medium: 'likely', low: 'a guess: check it' }[g.confidence] || ''} (score ${g.score})` }, sure), ' ',
    use, ' ', other, h('span', { class: 'muted small' }, ' · not applied until you choose'))];
}
const taskContext = (v) => (v.context && v.context.length ? [h('h2', { 'data-tone': 'teal', 'data-blk': 'context' }, `What the model calls were given (${v.context.length})`), contextTable(v.context)] : []);
/**
 * The task page's Close: a failed or blocked task gets Close… (the form under it); a closed one says who closed it and
 * why, with Undo. Nothing for a task that runs or is done.
 */
function taskCloseBlock(t) {
  if (t.closed) return h('div', { class: 'whyb', role: 'status', 'data-task-closed': t.closed.reason }, closedLineEl(t));
  if (!closable(t)) return null;
  const slot = h('div', {});
  const b = h('button', { type: 'button', class: 'btn small', 'data-task-close': t.key, title: 'It needs nothing more: obsolete, done another way, a duplicate, or won\'t do. It leaves the lists; Jobs → Closed keeps it' }, 'Close…');
  b.addEventListener('click', () => { b.hidden = true; slot.replaceChildren(closeForm([t], () => { b.hidden = false; slot.replaceChildren(); })); });
  return h('div', { class: 'row', style: 'margin:6px 0;flex-wrap:wrap', 'data-task-close-row': '' }, b, slot);
}
/** What a task measured in the monitoring: before, the numbers it looked at, and after the change (core measures again). */
function evidenceBlock(list) {
  if (!list || !list.length) return null;
  const card = (e) => {
    if (e.phase === 'skipped') return h('div', { class: 'card', 'data-evidence': 'skipped' }, h('span', { class: 'pill' }, 'not measured again'), ' ', e.reason || '');
    const after = e.phase === 'after';
    const pct = after && e.changePct !== null && e.changePct !== undefined ? `${e.changePct >= 0 ? '+' : ''}${e.changePct}%` : '';
    return h('div', { class: 'card evid', 'data-evidence': e.phase },
      h('div', { class: 'hd' }, h('span', { class: `pill ${after ? 'ok' : e.phase === 'before' ? 'you' : ''}` }, after ? 'after the change' : e.phase === 'before' ? 'before' : 'seen'), h('b', {}, e.label), h('span', { class: 'muted small' }, `${e.connection} · ${e.at ? ago(e.at) : ''}${e.by ? ` · by ${e.by}` : ''}`)),
      h('div', { class: 'evnum' }, after ? [h('span', { class: 'muted' }, mfmt(e.before ? e.before.value : null)), ' → ', h('b', { 'data-ev-value': '' }, mfmt(e.value)), pct ? h('span', { class: 'pill', 'data-ev-change': '' }, pct) : null] : h('b', { 'data-ev-value': '' }, mfmt(e.value)),
        e.windowS ? h('span', { class: 'muted small' }, ` average over ${dur(e.windowS * 1000)}`) : null, mspark(e.points, e.label)),
      e.note ? h('div', { class: 'err' }, e.note) : null,
      e.series && e.series.length > 1 ? h('div', { class: 'muted small' }, e.series.slice(0, 5).map((x) => `${x.labels} = ${mfmt(x.value)}`).join(' · '), e.series.length > 5 ? ` · ${e.series.length - 5} more` : '') : null,
      h('div', { class: 'muted small' }, 'PromQL ', h('code', { 'data-promql': '' }, e.query)));
  };
  return [h('h2', { 'data-sec': 'evidence', 'data-tone': 'teal' }, `Evidence from monitoring (${list.length})`),
    h('p', { class: 'muted', style: 'margin:0 0 8px;font-size:12.5px' }, 'Numbers the agents measured in your monitoring, with the query used. "Before" numbers are measured again by core when the task is verified.'),
    h('div', { 'data-evidence-list': '' }, list.map(card))];
}

/**
 * "Learned from this task" (SPEC §5.6.5): what the learn step took from it, from its audit: each run (when, cost, what it
 * dropped) and every node, link and fact from the task as it stands now, with a way to the review when one waits.
 */
const LEARNED_STATUS = { accepted: ['ok', 'in the knowledge'], confirmed: ['ok', 'in the knowledge'], review: ['you', 'waits for review'], proposed: ['you', 'waits for review'], rejected: ['', 'rejected'], retired: ['', 'set aside'] };
function learnedBlock(l) {
  if (!l || (!l.runs.length && !l.items.length)) return null;
  const last = l.runs[0];
  const cost = l.runs.reduce((a, r) => a + (r.costUsd || 0), 0);
  const kindWord = (x) => (x.kind === 'fact' ? 'fact' : x.kind === 'edge' ? 'link' : x.type || 'node');
  return [h('h2', { 'data-sec': 'learned', 'data-tone': 'indigo' }, `Learned from this task (${l.items.length})`),
    last ? h('p', { class: 'muted', 'data-learned-runs': String(l.runs.length) }, `The learn step read it ${l.runs.length === 1 ? 'once' : `${l.runs.length} times`}, last ${ago(last.at)}${cost ? ` · $${cost.toFixed(cost < 0.01 ? 4 : 2)}` : ''}${last.error ? ` · its last read failed: ${last.error}` : ''}.`) : null,
    l.items.length ? h('ul', { class: 'learned', 'data-learned-list': '' }, l.items.map((x) => {
      const [cls, word] = LEARNED_STATUS[x.status] || ['', x.status];
      const waits = x.status === 'review' || x.status === 'proposed';
      return h('li', { 'data-learned': x.ref }, h('span', { class: `pill ${cls}` }, word), ' ', h('b', {}, kindWord(x)), ' ', x.text,
        x.where && x.kind !== 'edge' && x.kind !== 'node' ? h('span', { class: 'muted' }, ` · on ${x.where}`) : null,
        x.confidence !== null && x.confidence !== undefined ? h('span', { class: 'muted' }, ` · ${Math.round(x.confidence * 100)}% sure`) : null,
        waits ? [' · ', h('a', { href: `#knowledge/review/details/${encodeURIComponent(x.ref)}` }, 'Review')] : null);
    })) : h('p', { class: 'muted', 'data-learned-none': '' }, 'Nothing new: what it found was known already or not lasting.'),
    last && last.dropped.length ? h('details', { 'data-learned-dropped': '' }, h('summary', {}, `Left out (${last.dropped.length})`), h('ul', {}, last.dropped.map((d) => h('li', {}, d)))) : null];
}
function afterBlock(a, key) {
  if (!a) return null;
  const check = h('button', { type: 'button', class: 'btn small', 'data-after-check': key, title: 'Check now the facts this task used and touched against what it did (one small model call, read-only)' }, 'Check now');
  check.addEventListener('click', () => act(check, () => api('POST', '/api/knowledge/after/check', { task: key }), 'Checked: the card below says what dop found'));
  const runs = a.runs.slice(0, 3);
  return [h('h2', { 'data-sec': 'after', 'data-tone': 'indigo' }, `Knowledge after this task${runs.length ? ` (${a.runs.length})` : ''}`),
    runs.length ? null : h('p', { class: 'muted', 'data-after-none': '' }, a.state.on ? 'Not checked yet: dop checks the facts a task used once it changed something, and again when its pull request is merged.' : `Not checked: ${a.state.why}.`),
    ...runs.map((r) => afterCard(r, { task: true })), h('div', { class: 'row' }, check)];
}
/** The state an audit line of a task stands for, for the dot of its history. */
function auditState(kind) {
  if (/fail|error|refused|rejected|killed/.test(kind)) return 'failed';
  if (/blocked/.test(kind)) return 'blocked';
  if (/done|approved|finished|sent|verified|closed/.test(kind)) return 'done';
  if (/await|waiting|requested|proposed|asked/.test(kind)) return 'waiting';
  if (/start|running|step|plan|dispatch|claimed|retry/.test(kind)) return 'running';
  return '';
}
/** The tasks whose "Everything the learn step took" fold is open on the Knowledge tab (kept through live redraws). */
const learnedOpen = new Set();
async function viewTask(key) {
  const [v, ch, learned, timeline] = await Promise.all([api('GET', `/api/tasks/${encodeURIComponent(key)}`), sideChat && sideChat.key === `task:${key}` ? null : api('GET', '/api/chat').catch(() => ({ agent: null, chats: [] })),
    api('GET', `/api/knowledge/learned?task=${encodeURIComponent(key)}`).catch((e) => { if (e.message === 'sign in') throw e; return null; }),
    // the task's one timeline as the person left it (its order, chips and how far back), read again on a live redraw
    api('GET', window.dopTimeline.query(key)).catch((e) => { if (e.message === 'sign in') throw e; return null; })]);
  v.timeline = timeline;
  const [after, kd] = await Promise.all([api('GET', `/api/knowledge/after?task=${encodeURIComponent(key)}`).catch(() => null), window.dopDesk ? window.dopDesk.taskData(key) : null]);
  // Steps (the task as it ran) or Knowledge (what it taught dop, owner 2026-12-29 "F"): #task/<key>?tab=knowledge
  const kTab = !!window.dopDesk && new URLSearchParams(route().q.slice(1)).get('tab') === 'knowledge';
  // work of the board that waits for you on this task: shown here with its buttons (owner 2026-12-22)
  const works = await api('GET', '/api/work?status=waiting-owner').then((r) => (r.items || []).filter((w) => (w.refs && w.refs.tasks || []).some((x) => x.key === key))).catch(() => []);
  // a list the answer lacks (an older core, a part that failed to read) is an empty list, never a blank page
  for (const k of ['steps', 'approvals', 'audit', 'questions', 'comments', 'assumptions']) if (!Array.isArray(v[k])) v[k] = [];
  if (v.plan && !Array.isArray(v.plan.steps)) v.plan = { ...v.plan, steps: [] };
  v.errors = { ...(v.errors || {}) }; for (const k of ['steps', 'commands', 'egress', 'credentials']) if (!Array.isArray(v.errors[k])) v.errors[k] = [];
  const t = v.task;
  // who works it and by which recipe, in the words of the Agents shelf (owner 2026-12-22)
  const jl = window.dopAgents ? await window.dopAgents.jobLine(t.playbook) : null;
  const stop = h('button', { class: 'btn bad' }, 'Stop task');
  stop.addEventListener('click', () => { if (confirm(`Stop ${t.key}? The running step is aborted and its credentials are revoked.`)) act(stop, () => api('POST', `/api/tasks/${encodeURIComponent(t.key)}/stop`, { reason: 'stopped from the dashboard' }), `${t.key} stopped`); });
  const out = [crumbTrail(['Inbox', '#inbox'], ['Tasks', jobHref(key), { 'data-task-back': '' }], key),
    h('h1', {}, h('span', { class: 'key' }, t.key), ' ', t.title),
    whyBanner(v.why, t.key),
    taskCloseBlock({ ...t, closed: v.closed || null }),
    h('p', { class: 'sub' }, pill(t.state), ' · ', jl ? h('span', { 'data-job-agent': jl.agent || '' }, jl.agent ? ['Agent: ', h('a', { href: `#settings/ai/agents/${encodeURIComponent(jl.agent)}?recipe=${encodeURIComponent(jl.recipeName)}` }, jl.agentTitle), ` · recipe: ${jl.recipe}`] : `recipe: ${jl.recipe}`) : 'no recipe yet', ` · env ${t.env || '–'}${envWhy(v)} · tier ${t.tier || '–'} · spent $${v.spent.toFixed(2)}`, t.requester ? ` · requester ${t.requester}` : ''),
    // "Allow all for this task" in force (SPEC §5.10.17, Allow all for this task): W1 on which hosts, until when, and End
    v.allowance ? allowanceLine(v.allowance, null) : null,
    window.dopDesk ? window.dopDesk.taskTabs(key, kTab ? 'knowledge' : 'steps', kd ? kd.total : 0) : null];
  // the Knowledge tab: what it taught dop with its answers, what dop took in by itself, the facts it used, where it
  // lands; then the learn step's runs and the checks after it as they were (the Steps tab no longer has them)
  if (kTab) {
    out.push(window.dopDesk.taskKnowledgeTab(key, kd, learned, after));
    // the learn step's reads and every item as it stands now: folded (the list above has what waits and what dop took in)
    const lb0 = learnedBlock(learned);
    if (lb0) {
      const fold = h('details', { class: 'kd-fold', 'data-sec': 'learned', 'data-learned-fold': '', ...(learnedOpen.has(key) ? { open: '' } : {}) }, h('summary', {}, `Everything the learn step took from it (${learned.items.length}) `, h('span', {}, '· its reads, what it left out')), ...lb0.slice(1));
      fold.addEventListener('toggle', () => { if (fold.open) learnedOpen.add(key); else learnedOpen.delete(key); });
      out.push(fold);
    }
    const ab0 = afterBlock(after, t.key);
    if (ab0) out.push(...ab0);
  } else out.push(
    triageWhyBlock(v),
    taskKnowledge(v),
    failureCard(t, v.failure, v.autofix, v.budget),
    playbookChoiceCard(t.key, v.playbookChoice),
    fallbackLine(v),
    v.questionWait ? h('p', { class: 'muted small', 'data-question-wait': v.questionWait.paused ? 'paused' : String(v.questionWait.reminders) }, h('b', {}, v.questionWait.paused ? 'Paused · ' : 'dop asked · '), questionWaitText(v.questionWait)) : null,
    works.length ? h('div', { class: 'wboard', style: 'padding:4px 10px', 'data-task-work': String(works.length) }, h('div', { class: 'muted small', style: 'margin:6px 4px 0' }, 'Our development: waiting for you on this task'), h('div', { class: 'wlist', style: 'padding:0' }, works.map(workItem))) : null,
    !['Done', 'Failed'].includes(t.state) ? h('div', { class: 'row' }, stop, v.paused ? pauseButton(t.key, true) : t.state === 'Executing' ? pauseButton(t.key, false) : null,
      v.paused ? h('span', { class: 'muted', 'data-paused-line': v.paused.by }, `Paused by ${me && v.paused.by === me.name ? 'you' : v.paused.by} at ${hms(v.paused.at)}`) : null) : null,
    // what its steps wait for from you (an ask of a step, Before I start): answered right here, the chat's draft filled in
    (v.questions || []).length ? [h('h2', { 'data-sec': 'questions', 'data-n': v.questions.length, 'data-tone': 'amber' }, `Waiting for your answer (${v.questions.length})`), v.questions.map((a) => questionCard(a, v.answerDraft))] : null);
  // one part that cannot be drawn says so in its place; the head, the questions and the chat stay
  if (!kTab) { try { stepsTab(out, v, t); } catch (e) { out.push(h('div', { class: 'err', role: 'alert', 'data-task-part-err': '' }, `Part of this task could not be shown: ${e.message}`)); } }
  // the task's own conversation beside it, the same chat as in the Inbox
  const ctx = `task:${t.key}`;
  // what dop asked and the access it could not get: in its conversation, as on Inbox → Jobs
  const notes = [];
  if (v.asked) notes.push(askedNote(t.key, v.asked, v.answerDraft));
  if ((v.asked || (v.questions || []).length) && !v.answerDraft && !draftOffered.has(t.key)) notes.push(draftOfferNote(t.key));
  for (const r of (v.answerFacts || []).slice(0, 2)) notes.push(answerFactsNote(t.key, r));
  for (const c of v.access || []) notes.push(accessEl(c.request, { key: `task:${t.key}:${c.request.kind}:${c.request.target}`, task: t.key, because: c.because }));
  if (notes.length) jobNotes.set(ctx, notes); else jobNotes.delete(ctx);
  const first = !sideChat || sideChat.key !== ctx;
  if (first) sideChat = { key: ctx, panel: chatPanel(ch, { mode: 'side', context: ctx, fixed: true, notes: (c) => jobNotes.get(c) || null }) };
  const sc = sideChat.panel;
  await keepChat(sc, first, () => h('div', { class: 'taskdesk' }, h('div', { class: 'tmain' }, out), sc.el, sc.toggle));
  if (sc.notes) sc.notes();
}
/** The Steps tab of a task page: its plan, messages, errors, evidence, session, activity and context, as it ran. */
function stepsTab(out, v, t) {
  if (v.plan) {
    const by = Object.fromEntries(v.steps.map((s) => [s.step, s]));
    const ap = Object.fromEntries(v.approvals.map((a) => [a.step, a]));
    out.push(h('h2', {}, `Plan v${v.plan.version}`), h('table', {}, h('thead', {}, h('tr', {}, ...['Step', 'Tier', 'State', 'Approval', 'Does'].map((x) => h('th', {}, x)))),
      h('tbody', {}, v.plan.steps.map((s) => h('tr', {}, h('td', { class: 'key' }, s.id), h('td', {}, s.tier), h('td', {}, (by[s.id] || {}).state || 'pending'), h('td', { class: 'muted' }, ap[s.id] ? `${ap[s.id].decision} by ${ap[s.id].by}` : '–'), h('td', {}, s.do))))));
  }
  // one timeline (task-timeline.js): the ticket on top, its comments, the Slack thread, files, dop's steps, approvals,
  // questions, messages sent, in order; To send and the Reply box where the next message goes
  out.push(...window.dopTimeline.block(v, v.timeline));
  // what dop chose for the questions the requester left to it (SPEC §5.6.20): said on the task, never silent
  if (v.assumptions && v.assumptions.length) out.push(h('h2', {}, 'dop assumed'), v.assumptions.map((a) => h('div', { class: 'card', 'data-assumption': a.at },
    h('p', { class: 'muted small', style: 'margin:0 0 4px' }, `The requester left ${a.questions.length === 1 ? 'a question' : `${a.questions.length} questions`} to dop, ${ago(a.at)}. A step that changes anything still waits for approval.`),
    h('ul', { style: 'margin:0;padding-left:18px' }, a.assumptions.map((x) => h('li', {}, x))))));
  if (v.usage && v.usage.total.calls) out.push(h('h2', {}, `AI tokens: ${kilo(v.usage.total.tokens)}`), stageTable(v.usage));
  const e = v.errors;
  if (e.steps.length || e.commands.length || e.egress.length || e.credentials.length) {
    out.push(h('h2', {}, 'Errors'));
    for (const s of e.steps) {
      const d = s.diagnosis;
      out.push(h('div', { class: 'card' }, h('div', { class: 'hd' }, h('span', { class: 'ti' }, `step ${s.step}`), d ? h('span', { class: 'pill bad' }, `${d.cause} (${d.system}${d.action ? `: ${d.action}` : ''})`) : h('span', { class: 'pill bad' }, s.reason || 'failed')),
        d ? h('div', { class: 'fix' }, d.fix) : null,
        s.replan && t.state === 'Blocked' ? h('div', { class: 'row' }, replanButton(t.key, s.step), h('span', { class: 'muted' }, `core plans “${s.replan}” again; “${s.step}” then waits for a new approval`)) : null,
        ...s.failures.slice(-3).map((f) => h('pre', {}, `$ ${f.argv.join(' ')}   (exit ${f.code})\n${f.excerpt}`))));
    }
    for (const x of e.egress) out.push(h('div', { class: 'card' }, h('span', { class: 'pill bad' }, 'egress refused'), ' ', `${x.host}:${x.port} — ${x.why}`));
    for (const c of e.credentials) out.push(h('div', { class: 'card' }, h('span', { class: 'pill bad' }, c.kind), ' ', `${c.credential}: ${c.why || c.error || ''}`));
  }
  const ev = evidenceBlock(v.evidence);
  if (ev) out.push(...ev);
  // the worker's screen (SPEC §5.13): live while it runs, its history after
  out.push(h('h2', { 'data-sec': 'session', 'data-tone': 'slate' }, 'Session'), h('p', { class: 'muted', style: 'margin:0 0 8px;font-size:12.5px' }, 'What the worker and its agent did, in order: the model\'s text, each tool call, every command with its output. ', h('a', { href: workerHref(t.key), 'data-open-screen': t.key }, 'Open on its own')),
    screenOf(t.key, { short: true, write: ['Executing', 'Verifying', 'Waiting'].includes(t.state) ? { state: t.state, paused: v.paused || null } : null }).el);
  out.push(h('h2', {}, 'Activity'), histPanel(v.audit.map((r) => ({ at: r.at, state: auditState(r.kind), body: [h('b', {}, r.actor), ' ', h('span', { class: 'key' }, r.kind), r.kind === 'approval.approved' && r.data && r.data.solo ? h('span', { class: 'muted', 'data-solo-audit': '' }, ' self-approved (solo owner)') : r.kind === 'approval.approved' && r.data && r.data.self && r.data.twoPerson === false ? h('span', { class: 'muted', 'data-self-audit': '' }, ' self-approved (two-person rule off)') : null,
    (r.kind === 'chat.proposed' || r.kind === 'chat.from') && r.data.task && r.data.task !== t.key ? [' → ', h('a', { href: `#task/${encodeURIComponent(r.data.task)}` }, r.data.task)] : null,
    r.kind === 'chat.from' && /^task:/.test(r.data.context || '') ? [' ← ', h('a', { href: `#task/${encodeURIComponent(r.data.context.slice(5))}` }, r.data.context.slice(5))] : null] })), { name: 'task', keep: 8 }));
  out.push(...taskContext(v));
}
/**
 * "Why it failed" on a failed (or blocked) task: the category of the cause, the reason in a sentence, how it ended, the
 * fix with a link to the page where it is made, and the evidence: each step it rests on links into the step log.
 */
/** The built-in fallback triage took for this task, and why (SPEC §7.3): "Built-in fallback: investigate — …". */
function fallbackLine(v) {
  const f = v.fallback;
  if (!f || !f.playbook) return null;
  return h('p', { class: 'muted small', 'data-fallback': f.playbook }, h('b', {}, f.followUpOf ? 'Read-first follow-up: ' : f.builtin === false ? 'Picked: ' : 'Built-in fallback: '), h('code', {}, f.playbook),
    f.why ? ` — ${f.why}` : '', f.followUpOf ? [' (of ', h('a', { href: `#task/${encodeURIComponent(f.followUpOf)}` }, f.followUpOf), ')'] : null);
}
function failureCard(t, f, fx, budget) {
  if (!f) return fx && ['applied', 'approved'].includes(fx.status) ? h('section', { class: 'card failcard', 'data-failure': fx.category, 'data-failure-fixed': fx.status },
    h('div', { class: 'hd' }, h('span', { class: 'ti' }, 'It failed before'), failChip(fx.category)), h('p', { style: 'margin:6px 0', 'data-fix-line': '' }, fixStatusLine(fx, t.state)),
    h('p', { class: 'muted small', style: 'margin:0' }, fx.text, ' ', h('a', { href: `#tasks/failures/${encodeURIComponent(t.key)}`, 'data-why-fail-link': t.key }, 'Why tasks fail →'))) : null;
  const fixNow = fx && fx.failureAt === f.updated ? fx : null;
  const ev = (e) => {
    const label = `${e.step ? `step ${e.step}` : `audit ${e.seq}`}${e.tool ? ` · ${e.tool} refused` : ''}`;
    return e.step ? h('a', { href: taskStepHref(t.key, e.step), title: e.text, 'data-fail-ev': e.kind, 'data-fail-ev-step': e.step }, label) : h('span', { title: e.text, 'data-fail-ev': e.kind }, label);
  };
  const evs = [...new Map((f.evidence || []).map((e) => [`${e.step || ''}|${e.tool || ''}|${e.step ? '' : e.seq}`, e])).values()];
  return h('section', { class: 'card failcard', 'data-failure': f.category, 'data-failure-code': f.code, 'data-failure-by': f.by },
    h('div', { class: 'hd' }, h('span', { class: 'ti' }, t.state === 'Failed' ? 'Why it failed' : 'Why it is blocked'), failChip(f.category),
      h('span', { class: 'muted small', title: f.by === 'model' ? 'The rules were not sure; one short model call wrote this' : 'Found in the task\'s own record by rules, no model' }, f.by === 'model' ? 'explained by a small model' : 'found by rules')),
    h('p', { style: 'margin:6px 0', 'data-fail-why': '' }, f.why),
    f.ended && f.category !== 'human' ? h('p', { class: 'muted small', style: 'margin:0 0 6px', 'data-fail-ended': f.ended.by }, `Then ${f.ended.by} stopped it: ${f.ended.reason}`) : null,
    h('div', { class: 'fix', 'data-fail-fix': f.code }, h('b', {}, 'Fix: '), f.fix.text, f.code === 'budget-spent' && t.state === 'Blocked' && raiseBudgetButton(t.key, budget, 'task page') ? [' ', raiseBudgetButton(t.key, budget, 'task page')] : null, f.fix.action === 'investigate' ? [' ', investigateButton(t.key)] : f.fix.action === 'add-repo' && f.fix.addRepo ? [' ', addRepoButton(f.fix.addRepo), f.fix.href ? [' ', h('a', { href: f.fix.href, 'data-fail-fix-link': f.fix.where }, arrowed(f.fix.where))] : null] : f.fix.href ? [' ', h('a', { href: f.fix.href, 'data-fail-fix-link': f.fix.where }, arrowed(f.fix.where))] : null),
    evs.length ? h('div', { class: 'muted small', style: 'margin-top:6px', 'data-fail-evidence': String(evs.length) }, 'Evidence: ', ...evs.flatMap((e, i) => (i ? [' · ', ev(e)] : [ev(e)]))) : null,
    (f.also || []).length ? h('div', { class: 'muted small', style: 'margin-top:4px', 'data-fail-also': String(f.also.length) }, 'Also seen: ', f.also.map((a) => `${((FAIL_CAT[a.category] || [a.category])[0]).toLowerCase()} (${a.code.replace(/-/g, ' ')})`).join(', ')) : null,
    // what dop did or proposes about it (SPEC §5.10.22): the same card as in Needs you and Why tasks fail
    fixNow || (fx && fx.rerun) ? fixCard({ task: t.key, state: t.state, failure: f, fix: fixNow || fx }) : null);
}
