// dop · what the Inbox, the task page and Settings share: work items, their history, decision cards. A part of
// the page (UI_PARTS in shell.js); it uses the page's helpers, read when it runs.
'use strict';
/** The tier and the environment of a step in one chip ("W1 · staging"); production in lingonberry. */
const tierEnv = (tier, env) => (tier || env ? h('span', { class: `tier${tier ? ` ${tier}` : ''}${env && /^prod/.test(env) ? ' prod' : ''}`, 'data-tier-env': '', title: [tier ? `risk tier ${tier}` : '', env ? `environment ${env}` : ''].filter(Boolean).join(', ') }, [tier, env].filter(Boolean).join(' · ')) : null);
const workerHref = (t) => `${WK_HOME}/${encodeURIComponent(t)}`;
/** The screen of a task: what was written, then live while the session runs; read-only, nothing reaches the worker from it. */
function screenOf(key, o = {}) {
  if (screenNow && screenNow.key === key) { screenNow.reattach(); screenNow.writer(o.write); return screenNow; }
  if (screenNow) screenNow.close();
  const scr = h('div', { class: `scr${o.short ? ' short' : ''}`, role: 'log', 'aria-label': `screen of ${key}`, 'aria-live': 'off', tabindex: '0', 'data-screen-log': key });
  const find = h('input', { type: 'search', placeholder: 'Search the screen…', 'aria-label': 'search the screen', 'data-screen-search': '' });
  const stepSel = dd({ ariaLabel: 'Step', attrs: { 'data-screen-step': '' }, options: [{ value: '', label: 'All steps' }] });
  const follow = h('button', { class: 'btn', 'data-screen-follow': '', 'aria-pressed': 'true', title: 'follow new lines' }, 'Follow');
  const copy = h('button', { class: 'btn', 'data-screen-copy': '', title: 'copy the lines shown' }, 'Copy');
  const prev = h('button', { class: 'btn', 'data-screen-prev': '', title: 'previous step' }, '↑ Step');
  const next = h('button', { class: 'btn', 'data-screen-next': '', title: 'next step' }, 'Step ↓');
  const status = h('span', { 'data-screen-status': '' }, 'loading…');
  const count = h('span', { 'data-screen-count': '' });
  const jump = h('button', { hidden: true, 'data-screen-jump': '' }, 'Paused · jump to the end');
  const el = h('div', { class: 'scrw', 'data-screen': key },
    h('div', { class: 'scrbar' }, find, stepSel, prev, next, follow, copy), scr, h('div', { class: 'scrft' }, status, count, jump));
  const x = { key, el, following: true, top: 0, cursor: 0, session: null, lines: 0, steps: new Set(), byCmd: new Map(), byMsg: new Map() };
  const shown = (ln) => (!stepSel.value || ln.dataset.step === stepSel.value) && (!find.value || ln.textContent.toLowerCase().includes(find.value.toLowerCase()));
  const filter = () => {
    let n = 0;
    for (const ln of scr.children) { const on = shown(ln); ln.classList.toggle('off', !on); if (on) n++; }
    count.textContent = find.value || stepSel.value ? `${many(n, 'line')} shown of ${x.lines}` : many(x.lines, 'line');
  };
  const bottom = () => { scr.scrollTop = scr.scrollHeight; };
  const setFollow = (on) => { x.following = on; follow.setAttribute('aria-pressed', String(on)); follow.classList.toggle('pri', on); jump.hidden = on; if (on) bottom(); };
  setFollow(true);
  scr.addEventListener('scroll', () => {
    if (!scr.isConnected) return;
    x.top = scr.scrollTop;
    const atEnd = scr.scrollHeight - scr.scrollTop - scr.clientHeight < 24;
    if (atEnd !== x.following) setFollow(atEnd);
  });
  follow.addEventListener('click', () => setFollow(!x.following));
  jump.addEventListener('click', () => setFollow(true));
  find.addEventListener('input', () => { filter(); if (x.following) bottom(); });
  find.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !find.value) return;
    // Enter: the next line that matches, below what is in view
    const hit = [...scr.children].filter((ln) => !ln.classList.contains('off'));
    const nxt = hit.find((ln) => ln.offsetTop > scr.scrollTop + 4) || hit[0];
    if (nxt) { setFollow(false); scr.scrollTop = nxt.offsetTop - 4; }
  });
  stepSel.addEventListener('change', () => { filter(); if (x.following) bottom(); });
  const stepTo = (dir) => {
    const starts = [...scr.querySelectorAll('.ln.step.start')].filter((ln) => !ln.classList.contains('off'));
    if (!starts.length) return;
    const at = scr.scrollTop + 4;
    const t = dir > 0 ? starts.find((ln) => ln.offsetTop > at) : starts.filter((ln) => ln.offsetTop < at - 8).pop();
    if (t) { setFollow(false); scr.scrollTop = t.offsetTop - 4; }
  };
  prev.addEventListener('click', () => stepTo(-1));
  next.addEventListener('click', () => stepTo(1));
  copy.addEventListener('click', async () => {
    const text = [...scr.children].filter((ln) => !ln.classList.contains('off')).map((ln) => ln.textContent).join('\n');
    try { await navigator.clipboard.writeText(text); toast(`${many(text.split('\n').length, 'line')} copied`); }
    catch { const ta = h('textarea', {}); ta.value = text; document.body.append(ta); ta.select(); try { document.execCommand('copy'); toast('copied'); } catch { toast('the browser did not let the page copy'); } ta.remove(); }
  });
  const tm = (e) => h('span', { class: 't' }, hms(e.at));
  /** One event as lines of the screen: text only, never markup from the worker. */
  const lineOf = (e) => {
    const d = e.data || {};
    const at = { 'data-seq': e.seq, 'data-kind': e.kind, ...(e.step ? { 'data-step': e.step } : {}) };
    switch (e.kind) {
      case 'worker': return h('div', { class: 'ln worker', ...at }, tm(e), `▣ worker ${e.text} started`);
      case 'step': return h('div', { class: `ln step ${d.phase === 'start' ? 'start' : 'end'}`, ...at }, tm(e), d.phase === 'start' ? `━━ step ${e.text}${d.agent ? `  · ${d.agent}${d.model ? ` (${d.model})` : ''}` : d.by === 'core' ? '  · core runs it' : ''}` : `━━ ${e.text}`);
      case 'text': return h('div', { class: 'ln text', ...at }, tm(e), e.text);
      case 'tool': {
        const i = d.input || {};
        const args = i.command ? `${i.server ? `${i.server}: ` : ''}${i.command}${i.dir ? `  (in ${i.dir})` : ''}` : Object.entries(i).map(([k, v]) => `${k}=${typeof v === 'string' ? v : JSON.stringify(v)}`).join(' ');
        return h('div', { class: 'ln tool', ...at }, tm(e), `⚙ ${e.text}${args ? ` ${args}` : ''}`);
      }
      case 'result': {
        // a run's output is on the screen already, under its command
        const rows = d.tool === 'run' ? e.text.split('\n').slice(0, 1) : e.text.split('\n');
        const cut = rows.length > 12;
        const ln = h('div', { class: `ln result${d.error ? ' err' : ''}`, ...at }, tm(e), `↳ ${(cut ? rows.slice(0, 12) : rows).join('\n  ')}`);
        if (cut) { const more = h('span', { class: 'more', role: 'button', tabindex: '0' }, ` … ${rows.length - 12} more lines`); more.addEventListener('click', () => { ln.replaceChildren(tm(e), `↳ ${rows.join('\n  ')}`); }); ln.append(more); }
        if (d.ms !== undefined && d.tool !== 'run') ln.append(`  (${dur(d.ms)})`);
        return ln;
      }
      case 'denied': return h('div', { class: 'ln denied', ...at }, tm(e), `✕ refused ${e.text}`);
      case 'cmd': return h('div', { class: 'ln cmd', ...at }, tm(e), `$ ${e.text}${d.dir && d.dir !== '.' ? `   (in ${d.dir})` : ''}${d.by === 'core' ? '   · core' : ''}${d.phase === 'verify' ? ' · check' : ''}`);
      case 'out': return e.trimmed ? h('div', { class: 'ln trim', ...at }, `[… ${e.trimmed} bytes of output dropped to keep the session under its size limit]`) : h('div', { class: `ln out${e.stream === 'stderr' ? ' err' : ''}`, ...at }, e.text.replace(/\n$/, ''));
      case 'exit': {
        const ok = d.code === 0 && !d.timedOut;
        return h('div', { class: `ln exit ${ok ? 'ok' : 'bad'}`, ...at, 'data-code': d.code === null || d.code === undefined ? '' : d.code }, tm(e), `↳ ${e.text}${d.ms !== undefined ? ` · ${dur(d.ms)}` : ''}${d.truncated ? ' · output cut' : ''}`);
      }
      case 'note': {
        // a person's message to the agent, and when the agent got it (SPEC §5.13)
        if (d.kind === 'message') {
          const st = h('span', { class: 'msgst', 'data-msg-state': 'queued' }, ' · waits for its next turn');
          const who = me && d.by === me.name ? 'You' : d.by;
          const ln = h('div', { class: 'ln tomsg', ...at, 'data-msg': d.id }, tm(e), `${who} → agent: ${e.text.replace(/^.*? → agent: /s, '')}`, st);
          x.byMsg.set(d.id, st);
          return ln;
        }
        if (d.kind === 'message.delivered') {
          const st = x.byMsg.get(d.id);
          if (st) { st.textContent = ` · delivered at ${hms(e.at)}`; st.dataset.msgState = 'delivered'; }
          return h('div', { class: 'ln msgd', ...at, 'data-msg-delivered': d.id }, tm(e), `✓ delivered at ${hms(e.at)}${d.via === 'prompt' ? ' with its prompt' : ', between two of its turns'}`);
        }
        return h('div', { class: 'ln note', ...at }, tm(e), `• ${e.text}`);
      }
      default: return h('div', { class: `ln ${e.kind}`, ...at }, tm(e), `• ${e.text}`);
    }
  };
  const add = (events) => {
    if (!events.length) return;
    const frag = document.createDocumentFragment();
    for (const e of events) {
      if (e.seq <= x.cursor) continue;
      x.cursor = e.seq;
      if (e.step && !x.steps.has(e.step)) { x.steps.add(e.step); stepSel.setOptions([{ value: '', label: 'All steps' }, ...[...x.steps].map((v) => ({ value: v, label: v }))]); }
      const ln = lineOf(e);
      if (!shown(ln)) ln.classList.add('off');
      frag.append(ln);
      x.lines++;
    }
    scr.append(frag);
    count.textContent = find.value || stepSel.value ? count.textContent : many(x.lines, 'line');
    if (find.value || stepSel.value) filter();
    if (x.following) bottom();
  };
  const showStatus = (sv) => {
    x.session = sv;
    if (!sv) { status.replaceChildren('No worker has run for this task yet.'); return; }
    status.replaceChildren(sv.running ? h('span', { class: 'live' }, '● live') : `ended ${sv.ended ? ago(sv.ended) : ''}${sv.outcome ? `: ${sv.outcome}` : ''}`.trim(),
      sv.worker ? ` · ${sv.worker}` : '');
  };
  // new lines: the page's one event stream says a session got some ("screen"); they are read after the last one shown
  x.pull = async () => {
    if (x.pulling) { x.again = true; return; }
    x.pulling = true;
    try {
      do {
        x.again = false;
        const r = await api('GET', `/api/tasks/${encodeURIComponent(key)}/session?after=${x.cursor}`);
        showStatus(r.session);
        add(r.events);
      } while (x.again);
    } catch { /* the next event reads again */ } finally { x.pulling = false; }
  };
  x.reattach = () => {
    // the page redraws when the task moves: the status (ended?) is read again then
    if (!x.session || x.session.running) x.pull();
    // a redraw moved the panel: its scroll goes back where it was (or to the end while following), its search keeps focus
    const focus = el.contains(document.activeElement) ? document.activeElement : null;
    requestAnimationFrame(() => { if (!scr.isConnected) return; if (x.following) bottom(); else scr.scrollTop = x.top; if (focus && !el.contains(document.activeElement)) focus.focus(); });
  };
  x.close = () => { x.closed = true; };
  // the task page writes to the agent under the screen (SPEC §5.13); other pages show the screen read-only
  x.writer = (w) => {
    if (!w) { if (x.join) x.join.el.remove(); return; }
    if (!x.join) x.join = joinBar(key, x);
    x.join.update(w);
    if (!x.join.el.isConnected) el.append(x.join.el);
  };
  x.writer(o.write);
  x.loaded = (async () => {
    try {
      const r = await api('GET', `/api/tasks/${encodeURIComponent(key)}/session`);
      showStatus(r.session);
      add(r.events);
      el.dataset.loaded = '1';
    } catch (e) { if (e.message !== 'sign in') status.textContent = e.message; }
  })();
  screenNow = x;
  return x;
}

/**
 * Under the task's screen while a step runs or waits (SPEC §5.13): a person writes to the agent; it reads the message
 * between two of its turns, and the screen says when. Kept with the screen, so a redraw keeps what is typed.
 */
function joinBar(key, x) {
  const ta = h('textarea', { rows: '2', maxlength: '4000', placeholder: 'Write to the agent…', 'aria-label': 'write to the agent', 'data-agent-msg': key });
  const send = h('button', { type: 'button', class: 'btn pri', 'data-agent-send': '' }, 'Send to the agent');
  const hint = h('span', { class: 'muted', 'data-agent-hint': '' }, 'It reads this between two of its turns, as guidance from you: it cannot widen what the step may do. Ctrl+Enter sends.');
  const row = h('div', { class: 'jrow' }, send, hint);
  // Pause / Resume (a person only): the agent ends its turn at its next tool call, the step waits for Resume
  const pz = h('div', { class: 'jrow jpause', 'data-pause-row': key });
  const el = h('div', { class: 'joinw', 'data-join': key }, pz, ta, row);
  const go = async () => {
    const text = ta.value.trim();
    if (!text || send.disabled) return;
    send.disabled = true;
    try {
      await api('POST', `/api/tasks/${encodeURIComponent(key)}/message`, { text });
      ta.value = '';
      toast('sent to the agent');
      x.pull();
    } catch (e) { if (e.message !== 'sign in') toast(e.message); } finally { send.disabled = false; }
  };
  send.addEventListener('click', () => { void go(); });
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void go(); } });
  const update = (w) => {
    const p = w && w.paused;
    pz.replaceChildren(...(p
      ? [h('span', { class: 'jpaused', 'data-paused': p.by }, `⏸ Paused by ${me && p.by === me.name ? 'you' : p.by} at ${hms(p.at)}`, p.waiting ? '' : ' · the agent stops at its next tool call'), pauseButton(key, true)]
      : w && w.state === 'Executing' ? [pauseButton(key, false), h('span', { class: 'muted' }, 'Pause: the agent ends its turn at its next tool call and waits for you, with its work kept.')] : []));
    pz.hidden = !pz.children.length;
  };
  return { el, row, update };
}
/** Pause or Resume of a running task: a person only (the API refuses tokens and agents). */
function pauseButton(key, paused) {
  const b = h('button', { type: 'button', class: `btn${paused ? ' pri' : ''}`, [paused ? 'data-resume' : 'data-pause']: key }, paused ? 'Resume' : 'Pause');
  b.addEventListener('click', () => act(b, () => api('POST', `/api/tasks/${encodeURIComponent(key)}/${paused ? 'resume' : 'pause'}`, {}), paused ? `${key} resumed` : `${key} paused: the agent stops at its next tool call`));
  return b;
}

// ---------------------------------------------------------------- decisions (SPEC §5.15)
const DEC_LEVEL = { critical: 'critical', high: 'high', medium: 'medium', low: 'low' };
// the Decided fold of Needs you starts on the answered and the withdrawn ones (the open ones are the rows above it,
// never twice); it holds what History listed too (owner 2026-12-25), with no time limit
let decFilter = { status: 'decided', q: '', tag: '' };
/** Decisions whose answer is being changed here (a decided card shows its options again). */
const decEditing = new Set();
/** Text compared loosely, as core does: an answer that only repeats the question's own words is no answer. */
const decLoose = (x) => String(x || '').toLowerCase().replace(/\s+/g, ' ').replace(/[\s.,;:!?…]+$/u, '').trim();
const decEchoes = (d, t) => [d.title, d.question, d.context, ...d.options.flatMap((o) => [o.label, o.description])].some((x) => x && decLoose(x) === decLoose(t));
const DEC_ACTION = { answered: 'answered', cancelled: 'set aside', reopened: 'reopened' };
/**
 * A question for a person: what is asked and why, the options (the recommended one stands out), free text; once
 * decided, the answer, who and when, with Change answer and Reopen (or Undo for "Not needed") and every earlier outcome.
 */
function decisionCard(d) {
  const open = d.status === 'open';
  const editing = !open && d.status === 'answered' && d.you && decEditing.has(d.id);
  const can = (open || editing) && d.you;
  const text = can && d.allowText ? h('textarea', { 'aria-label': 'your answer', 'data-dec-text': d.id, rows: 3, placeholder: d.options.length ? 'In your own words (optional with an option, or instead of one)…' : 'Your answer…' }) : null;
  if (text && editing && d.answer && d.answer.text) text.value = d.answer.text;
  // only what the person wrote: never a hint, never the question's own words
  const words = () => {
    const t = text ? text.value.trim() : '';
    if (t && decEchoes(d, t)) throw new Error('Write the answer in your own words: this text is the question\'s own');
    return t ? { text: t } : {};
  };
  const send = (btn, option) => act(btn, async () => { await api('POST', `/api/decisions/${d.id}/answer`, { ...(option ? { option } : {}), ...words(), ...(editing ? { change: true } : {}) }); decEditing.delete(d.id); }, editing ? `decision ${d.id}: answer changed` : `decision ${d.id} answered`);
  const opts = d.options.map((o) => {
    const b = h('button', { type: 'button', class: `dopt${o.recommended ? ' rec' : ''}${d.answer && d.answer.option === o.id ? ' chosen' : ''}`, 'data-dec-option': o.id, ...(o.recommended ? { 'data-recommended': '' } : {}), disabled: !can },
      o.recommended ? h('span', { class: 'rtag' }, 'Recommended') : null, h('b', {}, o.label), o.description ? h('span', { class: 'muted' }, o.description) : null);
    if (can) b.addEventListener('click', () => send(b, o.id));
    return b;
  });
  const reply = can && d.allowText ? h('button', { class: `btn${d.options.length ? '' : ' pri'}`, 'data-dec-reply': d.id }, d.options.length ? 'Answer with this text only' : editing ? 'Save the new answer' : 'Send the answer') : null;
  if (reply) reply.addEventListener('click', () => { if (!text.value.trim()) { toast('Write the answer first'); text.focus(); return; } send(reply); });
  const aside = open && can ? h('button', { class: 'btn', 'data-dec-cancel': d.id, title: 'The question is no longer needed: it leaves the Inbox, the asker sees it withdrawn' }, 'Not needed') : null;
  if (aside) aside.addEventListener('click', () => { const why = prompt('Why is it not needed? (optional)'); if (why === null) return; act(aside, () => api('POST', `/api/decisions/${d.id}/cancel`, why.trim() ? { reason: why.trim() } : {}), `decision ${d.id} set aside`); });
  const stopEdit = editing ? h('button', { class: 'btn', 'data-dec-keep': d.id }, 'Keep the answer') : null;
  if (stopEdit) stopEdit.addEventListener('click', () => { decEditing.delete(d.id); refresh(); });
  // a decided card: change the answer, reopen it, or undo "Not needed"; no time limit
  const change = d.status === 'answered' && d.you && !editing ? h('button', { class: 'btn', 'data-dec-change': d.id }, 'Change answer') : null;
  if (change) change.addEventListener('click', () => { decEditing.add(d.id); refresh(); });
  const reopen = d.status === 'answered' && d.you && !editing ? h('button', { class: 'btn', 'data-dec-reopen': d.id }, 'Reopen') : null;
  if (reopen) reopen.addEventListener('click', () => { const why = prompt('Why reopen it? (needed)'); if (why === null) return; if (!why.trim()) { toast('A reason is needed to reopen'); return; } act(reopen, () => api('POST', `/api/decisions/${d.id}/reopen`, { reason: why.trim() }), `decision ${d.id} is open again`); });
  const undo = d.status === 'cancelled' && d.you ? h('button', { class: 'btn', 'data-dec-undo': d.id }, 'Undo “Not needed”') : null;
  if (undo) undo.addEventListener('click', () => act(undo, () => api('POST', `/api/decisions/${d.id}/reopen`, { reason: '“Not needed” undone' }), `decision ${d.id} is open again`));
  const overdue = open && d.due && d.due < Date.now();
  const who = d.mayAnswer.length ? `${d.mayAnswer.join(', ')} may answer` : 'anyone signed in may answer';
  const past = (d.history || []).slice(0, open ? undefined : -1);
  const changed = d.changedAt ? h('span', { class: 'pill', 'data-dec-changed': '', title: `revision ${d.revision}` }, `changed ${ago(d.changedAt)}`) : null;
  return h('div', { class: 'card dcard', 'data-decision': d.id, 'data-status': d.status, 'data-level': DEC_LEVEL[d.urgency] || 'medium', 'data-revision': d.revision || 0, ...(editing ? { 'data-editing': '' } : {}) },
    h('div', { class: 'hd', style: 'align-items:center' },
      open ? h('span', { class: 'dbadge', 'data-needs-decision': '' }, 'Needs your decision') : h('span', { class: `pill ${d.status === 'answered' ? 'ok' : ''}` }, d.status === 'answered' ? 'Decided' : 'Withdrawn'),
      h('span', { class: `lvl ${d.urgency}`, title: 'urgency' }, d.urgency), h('span', { class: 'ti' }, d.title), h('span', { class: 'muted key' }, `D-${d.id}`), changed),
    h('div', { class: 'dq', 'data-dec-question': '' }, d.question),
    d.context ? h('div', { class: 'dctx', 'data-dec-context': '' }, rich(d.context, { links: true })) : null,
    editing ? h('div', { class: 'muted', 'data-dec-edit-note': '' }, 'Pick the new answer; the one before stays in the history.') : null,
    opts.length ? h('div', { class: 'dopts' }, opts) : null,
    text ? h('div', { class: 'row' }, text) : null,
    can && (reply || aside || stopEdit) ? h('div', { class: 'row' }, reply, aside, stopEdit) : null,
    open && !d.you ? h('div', { class: 'muted', 'data-dec-not-yours': '' }, `Waiting: ${who}.`) : null,
    d.status === 'answered' && !editing ? h('div', { class: 'danswer', 'data-dec-answer': '' }, h('div', {}, h('b', {}, d.chosen ? d.chosen : 'Answered in words'), ` · ${d.answeredBy} · ${whenText(d.answeredAt)}`), d.answer && d.answer.text ? h('div', { style: 'white-space:pre-wrap;margin-top:4px' }, d.answer.text) : null) : null,
    d.status === 'cancelled' ? h('div', { class: 'danswer cancelled', 'data-dec-answer': '' }, `Withdrawn by ${d.cancelledBy} · ${whenText(d.cancelledAt)}${d.cancelReason ? `: ${d.cancelReason}` : ''}`) : null,
    change || reopen || undo ? h('div', { class: 'row' }, change, reopen, undo) : null,
    past.length ? h('details', { class: 'dhist', 'data-dec-history': d.id }, h('summary', {}, `History (${past.length} earlier)`),
      h('ol', {}, past.map((e) => h('li', { 'data-dec-rev': e.revision }, h('b', {}, `r${e.revision} ${DEC_ACTION[e.action] || e.action}`), ` · ${e.by} · ${whenText(e.at)}`,
        e.label ? [': ', h('b', {}, e.label)] : null, e.text ? h('div', { class: 'muted', style: 'white-space:pre-wrap' }, e.text) : null, e.reason ? h('div', { class: 'muted' }, `reason: ${e.reason}`) : null)))) : null,
    h('div', { class: 'muted small', style: 'margin-top:8px' }, `asked by ${d.createdBy} · ${ago(d.created)}`, d.due ? h('span', { style: overdue ? 'color:var(--badt);font-weight:600' : null }, ` · ${overdue ? 'overdue since' : 'due'} ${whenText(d.due)}`) : null,
      open && d.you ? ` · ${who}` : null, d.product ? [' · ', h('span', { class: 'pill' }, d.product)] : null, d.tags.length ? [' ', d.tags.map((t) => h('span', { class: 'pill', style: 'margin-left:4px' }, `#${t}`))] : null));
}

// ---------------------------------------------------------------- the work board "Our development" (SPEC §5.16)
const WORK_STATUS_TEXT = { running: 'Running', 'waiting-ci': 'Waiting for CI', 'waiting-owner': 'Waiting for you', blocked: 'Blocked', done: 'Done', failed: 'Failed' };
const WORK_LINK_TEXT = { pr: 'PR', live: 'Live', artifact: 'Artifact', issue: 'Issue', doc: 'Doc', ci: 'CI', other: 'Link' };
const workHistOpen = new Set();
const workHistCache = new Map();
const spanText = (ms) => { const m = Math.max(0, Math.round(ms / 60e3)); return m < 1 ? '<1 min' : m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`; };
const workLink = (l) => h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', 'data-work-link': l.kind, title: l.url }, `${WORK_LINK_TEXT[l.kind] || 'Link'}${l.label ? `: ${l.label}` : ''}`);
/**
 * A history in its own colour: entries { at, state, body } newest first, a dot each by state (running, done, failed,
 * waiting, blocked; anything else plain), the time in mono; after `o.keep` (5) the rest folded under "N earlier".
 */
const HIST_STATES = ['running', 'done', 'failed', 'waiting', 'blocked'];
function histPanel(entries, o = {}) {
  const keep = o.keep || 5;
  const xs = entries.slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  const li = (e) => h('li', { class: 'hi', 'data-state': HIST_STATES.includes(e.state) ? e.state : 'other', ...(e.attrs || {}) },
    h('i', { class: 'hdot', 'aria-hidden': 'true' }), h('time', { class: 'hat', datetime: e.at ? new Date(e.at).toISOString() : null }, e.at ? whenText(e.at) : ''), h('span', { class: 'hbody' }, e.body));
  const rest = xs.slice(keep);
  return h('div', { class: 'hpanel', 'data-history': o.name || '', ...(o.attrs || {}) },
    h('ol', { class: 'htl' }, xs.slice(0, keep).map(li)),
    // the earlier ones are put in the page when the fold opens, 50 at a time (a long-lived task has hundreds)
    rest.length ? (() => { const ol = h('ol', { class: 'htl' }); const d = h('details', { class: 'hmore', 'data-history-more': String(rest.length), ontoggle: () => { if (d.open && !ol.childElementCount) GK.list(ol, rest, li, { page: 50, key: `hist:${o.name || ''}`, wrap: (b) => h('li', { class: 'hi pmore' }, b) }); } }, h('summary', {}, `${rest.length} earlier`), ol); return d; })() : null);
}
/** The state of a work report for the history's dot. */
const WORK_HIST_STATE = { running: 'running', 'waiting-ci': 'waiting', 'waiting-owner': 'waiting', blocked: 'blocked', done: 'done', failed: 'failed' };
/** Waiting for you with something still open, as the board counts it (a stale one is not). */
const workYours = (w) => w.status === 'waiting-owner' && w.needsOwner !== 'stale';
const workStale = (w) => w.status === 'waiting-owner' && w.needsOwner === 'stale';
const PROPOSAL_STATE = { proposed: 'waits', running: 'approved', rejected: 'rejected', superseded: 'superseded' };
/** Open the Inbox chat about this work item (the chat beside the Inbox; elsewhere the Inbox first). */
function askWorkInChat(w) {
  const ctx = `work:${w.id}`;
  inboxSel = ctx;
  if (sideChat && sideChat.key === 'inbox') { markSel(); sideChat.panel.openContext(ctx); sideChat.panel.reveal(); } else location.hash = '#inbox/work';
}
/**
 * A person closes a work item from the board, whatever it is at: done, or not needed with an optional reason. The toast
 * says so with Undo, which puts it back as it was (POST /api/work/<id>/reopen). Only a person signed in: core refuses
 * a token or an agent (403); an agent ends its own item with work_done as before.
 */
async function workCloseNow(btn, w, outcome, comment) {
  btn.disabled = true;
  const t0 = Date.now();
  try {
    await api('POST', `/api/work/${w.id}/close`, { outcome, ...(comment ? { comment } : {}) });
    toast(outcome === 'done' ? `work ${w.id}: marked done` : `work ${w.id}: not needed`, () => {
      api('POST', `/api/work/${w.id}/reopen`, {}).then(() => { toast(`work ${w.id} is open again`); refresh(); }, failed);
    });
    refresh(undefined, t0);
  } catch (e) { failed(e); } finally { btn.disabled = false; }
}
/**
 * What a person does with a work item that waits for them, right where it is shown: the decision it links with its
 * options, the proposals and task steps it names with Approve and Reject while they wait (their live state when not),
 * its issues as links; then Mark done, Not needed (with an optional comment) and Ask in chat. A stale item (nothing
 * named is left to decide) says so and offers to close it.
 */
function workActions(w, o = {}) {
  const r = w.refs || { proposals: [], tasks: [], issues: [] };
  const a0 = w.act || { proposals: [], approvals: [] };
  const close = (btn, outcome, comment) => workCloseNow(btn, w, outcome, comment);
  const refs = [
    r.decision ? h('a', { class: 'wref', href: '#inbox/decisions', 'data-work-ref': `decision:${r.decision.id}`, ...(r.decision.pending ? { 'data-pending': '' } : { 'data-done': '' }), onclick: () => { decFilter = { status: 'all', q: (w.waitsFor ? w.waitsFor.title : '').toLowerCase(), tag: '' }; } },
      `D-${r.decision.id} ${r.decision.pending ? 'open' : r.decision.status}`) : null,
    ...r.proposals.map((x) => h('a', { class: 'wref', href: '#inbox/config', 'data-work-ref': `proposal:${x.id}`, ...(x.pending ? { 'data-pending': '' } : { 'data-done': '' }) }, `proposal #${x.id} ${PROPOSAL_STATE[x.status] || x.status}`)),
    ...r.tasks.map((t) => h('a', { class: 'wref', href: `#task/${encodeURIComponent(t.key)}`, 'data-work-ref': `task:${t.key}`, ...(t.pending ? { 'data-pending': '' } : {}), title: t.title }, `${t.key} ${t.state}`)),
    ...r.issues.map((i) => (i.url ? h('a', { class: 'wref', href: i.url, target: '_blank', rel: 'noopener noreferrer', 'data-work-ref': 'issue', title: i.url }, i.label) : h('span', { class: 'wref', 'data-work-ref': 'issue' }, i.label))),
  ].filter(Boolean);
  const cards = [
    a0.decision ? decisionCard(a0.decision) : null,
    ...(a0.proposals || []).map((p) => proposalBox(p, { diff: false })),
    ...(a0.approvals || []).map((a) => {
      const ok = h('button', { class: 'btn pri', 'data-approve': `${a.task}/${a.step}` }, 'Approve');
      ok.addEventListener('click', () => act(ok, () => api('POST', `/api/tasks/${encodeURIComponent(a.task)}/approve`, { step: a.step }), `${a.task}/${a.step} approved`));
      return h('div', { class: 'card it', 'data-work-approval': `${a.task}/${a.step}` },
        h('div', { class: 'hd', style: 'align-items:center' }, tierEnv(a.tier), h('span', { class: 'vb' }, `Approve the step “${a.step}”`), h('a', { class: 'key', href: `#task/${encodeURIComponent(a.task)}` }, a.task)),
        a.does ? h('div', { class: 'adoes' }, a.does) : null,
        decideRow(ok, (comment) => api('POST', `/api/tasks/${encodeURIComponent(a.task)}/reject`, { step: a.step, comment }), `${a.task}/${a.step} rejected`, `${a.task} ${a.step}`));
    }),
  ].filter(Boolean);
  const done = h('button', { type: 'button', class: 'btn small', 'data-work-done': w.id }, 'Mark done');
  done.addEventListener('click', () => close(done, 'done'));
  const nope = h('button', { type: 'button', class: 'btn small', 'data-work-not-needed': w.id }, 'Not needed');
  const chat = h('button', { type: 'button', class: 'btn small', 'data-work-chat': w.id }, ico(ICON.chat, 14), 'Ask in chat');
  chat.addEventListener('click', () => askWorkInChat(w));
  const label = h('span', { class: 'wfor' }, 'This work item:');
  const btns = h('div', { class: 'wbtns', 'data-work-buttons': w.id }, label, o.noClose ? null : [done, nope], chat);
  nope.addEventListener('click', () => {
    const why = h('input', { type: 'text', placeholder: 'why (optional, kept in its history)', 'aria-label': `why work ${w.id} is not needed`, 'data-work-why': w.id });
    const send = h('button', { type: 'button', class: 'btn small', 'data-work-not-needed-confirm': w.id }, 'Not needed');
    const back = h('button', { type: 'button', class: 'btn small', 'data-work-not-needed-cancel': w.id }, 'Cancel');
    why.addEventListener('keydown', (e) => { if (e.key === 'Enter') send.click(); else if (e.key === 'Escape') back.click(); });
    send.addEventListener('click', () => close(send, 'not-needed', why.value.trim()));
    back.addEventListener('click', () => { btns.replaceChildren(label, ...(o.noClose ? [] : [done, nope]), chat); nope.focus(); });
    btns.replaceChildren(why, send, back);
    why.focus();
  });
  let stale = null;
  if (workStale(w)) {
    const b = h('button', { type: 'button', class: 'btn pri small', 'data-work-close': w.id }, 'Close');
    b.addEventListener('click', () => close(b, 'done', 'nothing left to decide'));
    stale = h('div', { class: 'wstale', 'data-work-stale': w.id }, h('span', {}, 'Nothing left to decide — close?'), b);
  }
  return h('div', { class: 'wact', 'data-work-act': w.id }, refs.length ? h('div', { class: 'wrefs', 'data-work-refs': '' }, refs) : null, stale, cards, btns);
}
/** One piece of work: title, status, times, the latest line, links; the history when asked for. */
function workItem(w, o = {}) {
  const hist = h('details', { class: 'whist', 'data-work-history': w.id }, h('summary', {}, 'History'));
  const list = h('div', { class: 'wh' });
  hist.append(list);
  const draw = (history) => list.replaceChildren(histPanel(history.map((e) => ({ at: e.at, state: WORK_HIST_STATE[e.status] || '',
    body: [e.status ? h('span', { class: `wst ${e.status}`, style: 'margin-right:6px' }, WORK_STATUS_TEXT[e.status] || e.status) : null,
      e.progress || '', e.by && e.by !== w.createdBy && !/^(Marked done|Not needed|Reopened) by /.test(e.progress || '') ? h('span', { class: 'muted' }, ` · ${e.by}`) : null,
      // a link is shown once, on the item (owner 2026-12-22); the history keeps only one that is not there any more
      (e.links || []).filter((l) => !w.links.some((x) => x.url === l.url)).map((l) => [' ', workLink(l)])] })), { name: 'work' }));
  // an open history redrawn with the page shows what it had at once (no empty flash), then the newest
  let filling = false;
  const fill = async () => {
    if (filling) return;
    filling = true;
    if (workHistCache.has(w.id)) draw(workHistCache.get(w.id));
    try {
      const r = await api('GET', `/api/work/${w.id}`);
      workHistCache.set(w.id, r.history || []);
      draw(r.history || []);
    } catch (err) { list.replaceChildren(h('p', { class: 'muted' }, String(err.message || err))); } finally { filling = false; }
  };
  hist.addEventListener('toggle', () => { if (hist.open) { workHistOpen.add(w.id); fill(); } else workHistOpen.delete(w.id); });
  if (workHistOpen.has(w.id)) { hist.open = true; fill(); }
  const finished = w.status === 'done' || w.status === 'failed';
  const stale = workStale(w);
  return h('div', { class: 'witem', 'data-work': w.id, 'data-work-status': w.status, ...(w.status === 'waiting-owner' ? { 'data-ctx': `work:${w.id}`, 'data-needs-owner': w.needsOwner || 'actionable' } : {}) },
    h('div', { class: 'whd' }, h('span', { class: `wst ${stale ? 'stale' : w.status}`, 'data-work-chip': stale ? 'stale' : w.status }, stale ? 'Nothing left to decide' : WORK_STATUS_TEXT[w.status] || w.status), h('span', { class: 'wti' }, w.title),
      w.product ? h('span', { class: 'pill' }, w.product) : null, w.kind ? h('span', { class: 'muted small' }, w.kind) : null),
    w.waitsFor && !(w.act && w.act.decision) ? h('div', { class: 'wline', 'data-work-decision': w.waitsFor.id }, h('a', { href: '#inbox/decisions', onclick: () => { decFilter = { status: 'all', q: w.waitsFor.title.toLowerCase(), tag: '' }; } },
      w.waitsFor.status === 'open' ? `Waits for your decision D-${w.waitsFor.id}: ${w.waitsFor.title}` : `Decision D-${w.waitsFor.id} ${w.waitsFor.status}: ${w.waitsFor.title}`)) : null,
    w.progress ? h('div', { class: 'wline', 'data-work-progress': '' }, w.progress) : null,
    w.links.length ? h('div', { class: 'wlinks' }, w.links.map(workLink)) : null,
    w.status === 'waiting-owner' ? workActions(w, o) : null,
    h('div', { class: 'wmeta' }, h('span', { title: whenText(w.created) }, `started ${ago(w.created)}`), h('span', { title: whenText(w.updated) }, `updated ${ago(w.updated)}`),
      h('span', { 'data-work-duration': '' }, `${finished ? 'took' : 'running for'} ${spanText(w.duration)}`), w.repo ? h('span', { class: 'key' }, w.repo) : null,
      w.parentTitle ? h('span', {}, `part of: ${w.parentTitle}`) : null, h('span', {}, `by ${w.createdBy.replace(/^mcp:/, '')}`)),
    hist);
}
/** Inbox → Needs you: the board, folded or not as the person left it; what is going on, then what ended today. */
function workSection(work) {
  // what waits for you first, then what has nothing left to decide, then the rest
  const rank = (w) => (workYours(w) ? 0 : workStale(w) ? 1 : 2);
  const items = [...(work.active || [])].sort((a, b) => rank(a) - rank(b) || b.updated - a.updated);
  const ended = work.ended || [];
  if (!items.length && !ended.length) return null;
  const open = localStorage.getItem('dop.workOpen') !== '0';
  // only what you can act on counts as waiting for you (owner 2026-12-22)
  const waiting = items.filter(workYours).length;
  const stale = items.filter(workStale).length;
  const d = h('details', { class: 'wboard', 'data-sec': 'work', 'data-n': items.length, ...(open ? { open: true } : {}) },
    h('summary', {}, `Our development (${items.length})`, h('span', { class: 'muted', 'data-work-summary': '' }, [waiting ? `${waiting} waiting for you` : null, stale ? `${stale} with nothing left to decide` : null, ended.length ? `${ended.length} ended today` : null].filter(Boolean).join(' · ')),
      h('a', { href: '#inbox/tasks', style: 'margin-left:auto;font-weight:400;font-size:13px', onclick: (e) => { e.stopPropagation(); jobsSplitWith('ours'); } }, 'All work')),
    h('div', { class: 'wlist' }, items.map(workItem), ended.length ? [h('div', { class: 'muted small', style: 'margin:10px 4px 2px' }, 'Ended in the last day'), ...ended.map(workItem)] : null));
  // remembered at the click itself (the toggle event comes a moment later, after a quick reload it would be lost)
  d.firstElementChild.addEventListener('click', (e) => { if (!e.target.closest('a')) localStorage.setItem('dop.workOpen', d.open ? '0' : '1'); });
  d.addEventListener('toggle', () => localStorage.setItem('dop.workOpen', d.open ? '1' : '0'));
  return d;
}
