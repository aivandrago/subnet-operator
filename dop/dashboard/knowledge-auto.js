// dop · Accept all recommended, the auto-apply policy and the second opinion (SPEC §5.6.9, §5.6.10).
// Knowledge → To review gets a strip at the top: the second opinion's counts and its cards (Keep, Apply correction,
// Discuss), "Accept all recommended (N)" with a preview to confirm once, and the last batches with Undo (all or one).
// Settings → Knowledge is the standing policy. The Inbox gets one line for what the policy applied in the last day.
// Uses the page's helpers (h, api, toast, refresh, many, ago, settingsTabs, shell, chatPanel), read when it runs.
// Only a person signed in here acts: the server refuses API and MCP tokens.
(() => {
  'use strict';
  const GROUP = [['accept', 'To accept'], ['merge', 'Merges'], ['conflict', 'Conflicts: the winner'], ['reject', 'To drop'], ['archive', 'To archive'], ['correction', 'Second opinion: corrections']];
  const SCOPE = [['facts', 'Learned facts', 'accept or drop a learned fact, node or link'], ['duplicates', 'Duplicates and merges', 'merge two that say the same, or keep both'],
    ['conflicts', 'Conflicts', 'which of two disagreeing facts is current; also anything that touches a fact a person wrote or confirmed'], ['archive', 'Archive suggestions', 'what the vacuum would archive (stale learned facts, links whose end is gone)'],
    ['scored', 'Facts by dop\'s score', 'a proposed fact the knowledge worker scored at or above the line below (who said it, independent sources, read-only checks); with this on, a fact is added only with a score. A fact that grants a right, sets a rule or is always-on is never added by itself']];
  const VERDICT = { agree: ['ok', 'Agrees'], doubt: ['you', 'Doubts'], disagree: ['bad', 'Disagrees'] };
  const MODE = { batch: 'Accept all', auto: 'Auto-applied', correction: 'Correction', hand: 'Answer' };
  const cache = { at: 0, rv: null, sv: null, ar: null };
  /** The batches a person opened stay open when the strip is drawn again. */
  const opened = new Set();
  /** The "Last batches" fold too: a live redraw (an audit event, the poll while the stream is down) keeps it open. */
  let histOpen = false;
  const css = `
.aa{margin:0 0 18px}
.aa .aabar{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.aa .aabar .muted{font-size:12.5px}
.aa .aab{display:flex;gap:8px;align-items:flex-start;border:1px solid var(--line2);border-radius:12px;background:var(--panel);padding:10px 16px;margin-top:8px;font-size:13px}.aa .aab details{flex:1;min-width:0}
.aa .aab summary{cursor:pointer}
.aa .aab ul{margin:6px 0 0;padding-left:18px}.aa .aab li{margin:2px 0}
.aa .aab button{font-size:12px;padding:1px 8px;margin-left:6px}
.so{border:1px solid var(--line2);border-radius:12px;background:var(--panel);padding:14px 18px;margin-bottom:14px}
.so .soh{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13.5px}
.so .soh b{font-weight:600;font-size:15px}
.so .trend.sp{display:inline-block;width:150px;height:auto;margin-left:6px}.so .trend.sp svg.spk{height:24px}
.so .trend{display:inline-flex;gap:2px;align-items:flex-end;height:16px;margin-left:4px}
.so .trend i{display:block;width:5px;background:var(--blk-indigo);border-radius:1px;opacity:.75}
.so .soc{border-top:1px solid var(--line2);padding:12px 0 4px;margin-top:10px}
.so-line{margin:0;padding:8px 12px;border-radius:8px;border:1px solid var(--you);background:var(--youbg);color:var(--ink);line-height:1.5}
.so-line b{color:var(--ink)}
.so-line .linkish{background:none;border:0;padding:0;font:inherit;color:var(--ink);text-decoration:underline;cursor:pointer}
.so .soc p{margin:3px 0;font-size:13px}.so .soc .q{font-weight:600;font-size:13.5px}
.so .soc .row{gap:6px;margin-top:6px}.so .soc .btn{font-size:12.5px}
.so .ev{font-size:12px;color:var(--mute)}.so .ev a{margin-right:8px}
dialog.aadlg{max-width:min(640px,calc(100vw - 32px));width:640px;border:1px solid var(--line2);border-radius:14px;background:var(--panel);color:var(--ink);padding:18px 20px;box-shadow:var(--sh)}
dialog.aadlg::backdrop{background:rgba(20,24,30,.38)}
dialog.aadlg h2{margin:0 0 6px;font-size:17px;font-weight:600;text-transform:none;letter-spacing:normal;color:var(--ink)}
.so-fold:not([open]){padding:0;border:0;background:none;margin-bottom:6px}
.so-fold>summary{cursor:pointer;list-style:none;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;font-size:13px;color:var(--ink2)}
.so-fold>summary::-webkit-details-marker{display:none}
.so-fold .so-arr{display:inline-block;transition:transform .12s}
.so-fold[open] .so-arr{transform:rotate(90deg)}
.so-fold[open]>summary{margin-bottom:8px}
.so-fold .so-see{color:var(--ink);text-decoration:underline;text-underline-offset:2px}
.so-fold>summary:hover .so-see{color:var(--focus)}
.so-fold>summary .linkish{background:none;border:0;padding:0;font:inherit;color:var(--ink);text-decoration:underline;cursor:pointer}
.aahist>summary{cursor:pointer;color:var(--ink2);font-size:13px;padding:4px 0}
.aahist>summary::marker{content:''}
.aahist>summary::-webkit-details-marker{display:none}
.aahist .so-arr{display:inline-block;transition:transform .12s}
.aahist[open] .so-arr{transform:rotate(90deg)}
.pill.arb{margin-left:6px}
dialog.aadlg .aapick{display:inline-flex;gap:8px;align-items:baseline;cursor:pointer}
dialog.aadlg .aawhy{display:block;margin-left:24px}
dialog.aadlg .aal{max-height:min(52vh,460px);overflow:auto;border:1px solid var(--line2);border-radius:8px;padding:6px 10px;margin:10px 0}
dialog.aadlg h3{font-size:13px;margin:8px 0 4px;color:var(--ink2)}
dialog.aadlg ul{margin:0;padding-left:16px}dialog.aadlg li{font-size:13px;margin:3px 0}
dialog.aadlg li .ans{color:var(--okt);font-weight:600}
dialog.aadlg .pf{font-size:11px;margin-left:6px}
.kpol label{display:flex;gap:8px;align-items:flex-start;margin:6px 0}.kpol label span small{display:block;color:var(--mute)}
.kpol fieldset{border:1px solid var(--line2);border-radius:12px;background:var(--panel);padding:10px 18px 12px;margin:12px 0}.kpol legend{font-weight:600;font-size:13px;padding:0 4px}
.kpol .grid{display:grid;grid-template-columns:auto minmax(0,320px);gap:6px 12px;align-items:center;margin:6px 0}
@media (max-width:600px){dialog.aadlg{padding:14px}}
`;
  let styled = false;
  const style = () => { if (styled) return; styled = true; document.head.append(h('style', { 'data-aa-style': '' }, css)); };
  const hhmm = (t) => new Date(t).toTimeString().slice(0, 5);
  const soft = (e) => { if (e && e.message === 'sign in') throw e; return null; };

  async function load(force) {
    if (!force && cache.rv && Date.now() - cache.at < 15_000) return cache;
    const [rv, sv, ar] = await Promise.all([api('GET', '/api/knowledge/quick/recommended').catch(soft), api('GET', '/api/knowledge/quick/second').catch(soft), api('GET', '/api/knowledge/quick/arbiter').catch(soft)]);
    Object.assign(cache, { at: Date.now(), rv, sv, ar });
    return cache;
  }
  const again = () => { cache.at = 0; refresh(); };
  /** The page's act (button busy, toast, redraw), with what was loaded here forgotten first. */
  const doing = (btn, fn, msg) => act(btn, async () => { const r = await fn(); cache.at = 0; return r; }, msg);

  // ---------------------------------------------------------------- the arbiter (a third opinion): its verdict, Ask the arbiter
  const ARB_MIN = 0.75;
  /** "2 of 3 agree: apply" / "2 of 3 agree: keep" / "Arbiter unsure", from the card's verdict (when it is newer than the opinion). */
  function arbiterBadge(c) {
    const v = c.arbiter;
    if (!v || v.at < c.at) return null;
    const sure = v.confidence >= ARB_MIN && v.side !== 'unsure';
    const word = sure ? (v.side === 'second' ? '2 of 3 agree: apply' : '2 of 3 agree: keep') : 'Arbiter unsure: you decide';
    return h('span', { class: `pill ${sure ? (v.side === 'second' ? 'you' : 'ok') : ''} arb`, 'data-arbiter': sure ? (v.side === 'second' ? 'apply' : 'keep') : 'unsure', title: `The arbiter: ${v.reason} (${Math.round(v.confidence * 100)}% sure, ${v.model}, $${Number(v.costUsd).toFixed(4)})` }, word);
  }
  /** "Ask the arbiter": one disagreement now; the estimate in its title. */
  function arbiterBtn(c, o = {}) {
    if (c.arbiter && c.arbiter.at >= c.at) return null;
    const per = cache.ar ? cache.ar.perItemUsd : null;
    const stop = cache.ar && cache.ar.blocked;
    const b = h('button', { type: 'button', class: o.cls || 'btn', 'data-arb-ask': c.decision, ...(stop ? { disabled: '' } : {}), title: stop ? `The arbiter cannot look now: ${stop}` : `A third opinion on this disagreement: the decision, the second opinion or unsure. It never applies anything itself.${per ? ` About $${per.toFixed(3)}.` : ''}` }, 'Ask the arbiter');
    b.addEventListener('click', async () => {
      const was = b.textContent;
      b.disabled = true; b.textContent = 'Asking…'; b.setAttribute('aria-busy', 'true');
      try {
        const r = await api('POST', '/api/knowledge/quick/arbiter/ask', { decision: c.decision });
        cache.at = 0;
        if (typeof rvDrop === 'function') rvDrop();
        toast(r.agree === 'apply' ? '2 of 3 agree: apply the correction — it is in Accept all recommended' : r.agree === 'keep' ? '2 of 3 agree: keep the decision — it is in Accept all recommended' : 'The arbiter is unsure: it stays for you');
        refresh();
      } catch (e) { b.disabled = false; b.textContent = was; b.removeAttribute('aria-busy'); toast(e.message); }
    });
    return b;
  }
  /** "Ask the arbiter for all N": the estimate first, then a run in the background. */
  function arbiterAll() {
    const ar = cache.ar;
    if (!ar || !ar.waiting || ar.blocked || (ar.run && ar.run.running)) return null;
    const b = h('button', { type: 'button', class: 'linkish', 'data-arb-all': ar.waiting, title: `A third opinion on each disagreement that waits. About $${ar.estimateUsd.toFixed(3)} (at most $${ar.runCapUsd.toFixed(2)} a run). It never applies anything itself.` }, `Ask the arbiter for all ${ar.waiting}`);
    b.addEventListener('click', async (ev) => {
      ev.preventDefault(); // it sits on the folded line: a click asks, it does not unfold
      if (!confirm(`Ask the arbiter about ${ar.waiting} ${ar.waiting === 1 ? 'disagreement' : 'disagreements'}? About $${ar.estimateUsd.toFixed(3)} (at most $${ar.runCapUsd.toFixed(2)}). Nothing is applied: what 2 of 3 agree on goes into Accept all recommended.`)) return;
      b.disabled = true;
      try { await api('POST', '/api/knowledge/quick/arbiter/run', {}); toast('The arbiter is looking'); cache.at = 0; setTimeout(again, 4000); }
      catch (e) { b.disabled = false; toast(e.message); }
    });
    return b;
  }

  // ---------------------------------------------------------------- Check again: the second opinion looks at one decision now
  /** "Check again" (key C on the desk): Checking… while it looks; agrees now → off the desk; 429 → checked a moment ago. */
  function recheckBtn(c, o = {}) {
    const cost = c.costUsd ? ` The last look cost $${Number(c.costUsd).toFixed(4)}.` : '';
    const b = h('button', { type: 'button', class: o.cls || 'btn', 'data-so-recheck': c.decision, title: `Look again now, with the knowledge and the evidence as they are now (C).${cost}` }, 'Check again');
    b.addEventListener('click', async () => {
      const was = b.textContent;
      b.disabled = true; b.textContent = 'Checking…'; b.setAttribute('aria-busy', 'true');
      try {
        const r = await api('POST', '/api/knowledge/quick/second/recheck', { decision: c.decision });
        cache.at = 0;
        if (typeof rvDrop === 'function') rvDrop(); // the desk may have loaded again while it looked: load what it left
        const paid = ` ($${Number(r.costUsd || 0).toFixed(4)})`;
        toast(r.verdict === 'agree' ? 'Second opinion now agrees — removed' : r.verdict === 'doubt' ? `Second opinion now only has doubts — off the desk, its card stays under All${paid}` : `Second opinion still disagrees: checked just now${paid}`);
        refresh();
      } catch (e) {
        b.disabled = false; b.textContent = was; b.removeAttribute('aria-busy');
        toast(e.status === 429 ? 'Checked a moment ago: try again in a minute' : e.message);
      }
    });
    return b;
  }
  /** "checked just now" / "checked 5m ago" when a person asked it to look again. */
  const checkedLine = (c) => (c.rechecked ? h('span', { class: 'muted small', 'data-so-checked': '' }, ` · checked ${Date.now() - c.rechecked < 60_000 ? 'just now' : ago(c.rechecked)}`) : null);

  // ---------------------------------------------------------------- one line on the desk's item when the second opinion disagrees
  /** The open disagreement about this item (or about any item of its group), if there is one. */
  function disagreeing(sv, ref) {
    if (!sv || !ref) return null;
    const refs = ref.startsWith('G:') ? ref.slice(2).split(',') : [ref.replace(/^A:/, '')];
    return (sv.cards || []).find((c) => c.verdict === 'disagree' && !c.undone && (c.state === 'open' || c.state === 'discuss') && (c.refs || []).some((r) => refs.includes(r))) || null;
  }
  /** "Second opinion disagrees: <why> · Apply correction · Discuss"; nothing when it agrees. The full card stays in the list's drawer. */
  function disagreeLine(sv, ref) {
    const c = disagreeing(sv, ref);
    if (!c) return null;
    style();
    const fix = c.suggest ? h('button', { type: 'button', class: 'linkish', 'data-so-line-correct': c.decision, title: c.suggestLabel ? `It would answer: ${c.suggestLabel}` : '' }, 'Apply correction') : null;
    if (fix) fix.addEventListener('click', () => doing(fix, async () => {
      const r = await api('POST', '/api/knowledge/quick/second/act', { decision: c.decision, action: 'correct' });
      setTimeout(() => toast('Corrected', async () => { await api('POST', '/api/knowledge/quick/undo', { batch: r.batch }).catch((e) => toast(e.message)); again(); }), 0);
    }));
    const talk = h('button', { type: 'button', class: 'linkish', 'data-so-line-discuss': c.decision }, 'Discuss');
    talk.addEventListener('click', () => discuss(c));
    const why = String(c.reason || '').split(/(?<=[.!?])\s/)[0];
    return h('p', { class: 'so-line', 'data-so-line': c.decision, role: 'note' }, h('b', {}, 'Second opinion disagrees: '), h('span', { 'data-so-line-why': '' }, why), fix ? [' · ', fix] : null, ' · ', talk, ' · ', recheckBtn(c, { cls: 'linkish' }), arbiterBtn(c, { cls: 'linkish' }) ? [' · ', arbiterBtn(c, { cls: 'linkish' })] : null, checkedLine(c), arbiterBadge(c) ? [' ', arbiterBadge(c)] : null);
  }

  // ---------------------------------------------------------------- the second opinion's strip and cards
  function trend(acc) {
    const days = (acc && acc.days) || [];
    if (days.length < 2) return null;
    const tip = days.map((d) => `${new Date(d.day).toISOString().slice(5, 10)}: ${d.checked} checked, ${d.disagree} overruled`).join('\n');
    const share = days.map((d) => (d.checked ? Math.round((d.disagree / d.checked) * 100) : 0));
    // the page's sparkline: hover or the arrow keys give each day's numbers
    if (typeof spk === 'function') {
      const line = spk(share, { key: 'second-opinion', label: `Overruled share by day, last ${days.length} days (lower: the recommendations get better)`, color: 'var(--run)',
        tip: (i) => [h('b', {}, new Date(days[i].day).toISOString().slice(5, 10)), ` ${days[i].checked} checked, ${days[i].disagree} overruled (${share[i]}%)`] });
      return h('span', { class: 'trend sp', 'data-so-trend': days.length }, line);
    }
    return h('span', { class: 'trend', title: `Overruled share by day (lower: the recommendations get better)\n${tip}`, 'data-so-trend': days.length },
      days.map((d) => h('i', { style: `height:${Math.max(2, Math.round((d.checked ? d.disagree / d.checked : 0) * 16))}px` })));
  }
  function discuss(c) {
    const text = `dop's second opinion ${c.verdict === 'disagree' ? 'disagrees' : 'has doubts'} about a knowledge decision. Question: ${c.question} Decided: ${c.decided}. Second opinion: ${c.reason}${c.suggestLabel ? ` It would answer: ${c.suggestLabel}.` : ''} Which is right?`;
    api('POST', '/api/knowledge/quick/second/act', { decision: c.decision, action: 'discuss' }).catch(() => null);
    (async () => {
      try {
        const d = await api('GET', '/api/chat');
        const p = chatPanel(d, { mode: 'drawer', context: 'question', fixed: true, onClose: () => p.el.remove() });
        document.body.append(p.el);
        requestAnimationFrame(() => p.open(true));
        await p.start();
        const box = p.el.querySelector('textarea');
        if (box) box.value = text;
        p.focus();
      } catch (e) { toast(`Discuss: ${e.message}`); }
    })();
  }
  function card(c) {
    const [tone, word] = VERDICT[c.verdict] || ['', c.verdict];
    const auto = c.state === 'corrected' && c.by === 'policy';
    const keep = h('button', { class: 'btn', 'data-so-keep': c.decision }, auto ? 'Keep the correction' : 'Keep');
    keep.addEventListener('click', () => doing(keep, () => api('POST', '/api/knowledge/quick/second/act', { decision: c.decision, action: 'keep' }), auto ? 'Kept' : 'Kept as decided'));
    const fix = c.suggest && !auto && !c.undone ? h('button', { class: 'btn pri', 'data-so-correct': c.decision }, `Apply correction: ${c.suggestLabel || c.suggest}`) : null;
    if (fix) fix.addEventListener('click', () => doing(fix, async () => {
      const r = await api('POST', '/api/knowledge/quick/second/act', { decision: c.decision, action: 'correct' });
      setTimeout(() => toast('Corrected', async () => { await api('POST', '/api/knowledge/quick/undo', { batch: r.batch }).catch((e) => toast(e.message)); again(); }), 0);
    }));
    const undo = auto && c.correction ? h('button', { class: 'btn', 'data-so-undo': c.decision }, 'Undo the correction') : null;
    if (undo) undo.addEventListener('click', () => doing(undo, () => api('POST', '/api/knowledge/quick/undo', { batch: c.correction }), 'Undone: it waits under To review again'));
    const talk = h('button', { class: 'btn', 'data-so-discuss': c.decision }, 'Discuss');
    talk.addEventListener('click', () => discuss(c));
    return h('div', { class: 'soc', 'data-so-card': c.decision, 'data-verdict': c.verdict },
      h('div', { class: 'row', style: 'margin:0' }, h('span', { class: `pill ${tone}` }, auto ? 'Corrected by the second opinion' : word), h('span', { class: 'muted small' }, `${MODE[c.mode] || c.mode} by ${c.decidedBy} · ${ago(c.decidedAt)} · ${Math.round(c.score * 100)}% sure the decision is right`), c.state === 'discuss' ? h('span', { class: 'pill' }, 'discussed') : null),
      h('p', { class: 'q' }, c.question),
      h('p', {}, h('b', {}, 'Decided: '), c.decided, auto && c.suggestLabel ? [' → ', h('b', {}, c.suggestLabel)] : null),
      h('p', { 'data-so-reason': '' }, c.reason),
      c.evidence && c.evidence.length ? h('p', { class: 'ev' }, 'Evidence: ', c.evidence.map((e) => (e.link ? h('a', { href: e.link }, e.label) : h('span', { style: 'margin-right:8px' }, e.label)))) : null,
      h('div', { class: 'row' }, fix, undo, keep, talk, auto ? null : recheckBtn(c), auto ? null : arbiterBtn(c), checkedLine(c), arbiterBadge(c)));
  }
  function strip(sv) {
    if (!sv || (!sv.checked && !sv.state.on && !sv.waiting)) return null;
    const check = sv.waiting && sv.state.can && !(sv.run && sv.run.running) ? h('button', { class: 'btn', 'data-so-check': '' }, `Check now (${sv.waiting})`) : null;
    if (check) check.addEventListener('click', () => doing(check, () => api('POST', '/api/knowledge/quick/second/check', {}), 'The second opinion is looking').then(() => setTimeout(again, 4000)));
    const a = sv.accuracy || {};
    const dis = sv.cards.filter((c) => c.verdict === 'disagree').length;
    const n = dis || sv.cards.length;
    const what = dis ? `${dis} ${dis === 1 ? 'disagrees' : 'disagree'}` : `${n} ${n === 1 ? 'doubt' : 'doubts'}`;
    return h('details', { class: 'so so-fold', 'data-second-opinion': '', 'data-so-fold': String(dis) }, h('summary', { 'data-so-summary': '' }, h('span', {}, 'Second opinion: ', n ? h('span', { class: 'so-see', 'data-so-see': '' }, `${what} — see `, h('span', { class: 'so-arr', 'aria-hidden': 'true' }, '▸')) : [`checked ${many(sv.checked, 'decision')} `, h('span', { class: 'so-arr', 'aria-hidden': 'true' }, '▸')]), arbiterAll()),
      h('div', { class: 'soh' }, h('b', {}, 'Second opinion'),
        h('span', { 'data-so-counts': `${sv.checked}/${sv.agree}/${sv.doubt}/${sv.disagree}` }, `Checked ${many(sv.checked, 'decision')} · ${sv.agree} agree · ${sv.doubt} ${sv.doubt === 1 ? 'doubt' : 'doubts'} · ${sv.disagree} disagree`),
        a.checked ? h('span', { class: 'muted small', 'data-so-accuracy': '' }, `14 days: overruled ${Math.round((a.overruled || 0) * 100)}% · kept by people ${a.kept} · corrected ${a.corrected}${a.reverted ? ` · ${a.reverted} reverted` : ''}`) : null,
        trend(a), check,
        sv.run && sv.run.running ? h('span', { class: 'muted small' }, `looking… ${sv.run.done} of ${sv.run.total}`) : !sv.state.can && sv.waiting ? h('span', { class: 'muted small' }, `Not now: ${sv.state.why}`) : null),
      sv.cards.map(card));
  }

  // ---------------------------------------------------------------- Accept all: the preview and its batch
  function preview(rv) {
    style();
    const go = h('button', { class: 'btn pri', 'data-accept-confirm': '' }, `Accept all ${rv.total}`);
    const cancel = h('button', { class: 'btn', 'data-accept-cancel': '' }, 'Cancel');
    const boxes = [];
    const recount = () => { const n = boxes.filter((b) => b.checked).length; go.textContent = n === rv.total ? `Accept all ${rv.total}` : `Accept ${n} of ${rv.total}`; go.disabled = !n; };
    const groups = GROUP.map(([g, label]) => {
      const es = rv.entries.filter((e) => e.group === g);
      return es.length ? [h('h3', {}, `${label} (${es.length})`), h('ul', {}, es.map((e) => {
        const box = h('input', { type: 'checkbox', checked: '', 'data-accept-pick': e.id, 'aria-label': `Include: ${e.question}` });
        box.addEventListener('change', recount);
        boxes.push(box);
        return h('li', { 'data-accept-item': e.id, 'data-group': g }, h('label', { class: 'aapick' }, box, h('span', {}, e.question, ' → ', h('span', { class: 'ans' }, e.label))),
          e.person && g !== 'correction' ? h('span', { class: 'pill you pf', title: 'It touches a fact a person wrote or confirmed' }, 'a person’s fact') : null,
          g === 'correction' ? h('span', { class: 'muted small aawhy', title: e.why }, ` ${e.why}`) : null);
      }))] : null;
    });
    const d = h('dialog', { class: 'aadlg', 'data-accept-dialog': '', 'aria-labelledby': 'aattl' },
      h('h2', { id: 'aattl' }, `Accept all recommended (${rv.total})`),
      h('p', { class: 'muted small' }, 'Each ticked one is applied as your answer, the recommended one, in one batch; untick to skip. Only the existing actions: accept, drop, merge, keep one, keep both, archive, and a second opinion’s correction (the decision undone, its answer applied). Undo the whole batch or one item for 7 days.'),
      h('div', { class: 'aal' }, groups), h('div', { class: 'row' }, go, cancel));
    cancel.addEventListener('click', () => d.close());
    d.addEventListener('close', () => d.remove());
    go.addEventListener('click', async () => {
      go.disabled = true;
      try {
        const on = new Set(boxes.filter((x) => x.checked).map((x) => x.dataset.acceptPick));
        const b = await api('POST', '/api/knowledge/quick/accept-all', { items: rv.entries.filter((e) => on.has(e.id)).map((e) => ({ id: e.id, stamp: e.stamp })) });
        d.close();
        cache.at = 0;
        toast(`Applied ${many(b.decisions.length, 'recommendation')}${b.skipped.length ? `, ${b.skipped.length} skipped (changed since)` : ''}`, async () => { await api('POST', '/api/knowledge/quick/undo', { batch: b.id }).catch((e) => toast(e.message)); cache.at = 0; refresh(); });
        refresh();
      } catch (e) { go.disabled = false; toast(e.message); }
    });
    document.body.append(d);
    d.showModal();
    go.focus();
  }
  function batchRow(b) {
    const all = b.undoable ? h('button', { class: 'btn', 'data-batch-undo': b.id }, 'Undo all') : null;
    if (all) all.addEventListener('click', () => doing(all, () => api('POST', '/api/knowledge/quick/undo', { batch: b.id }), 'Undone'));
    const det = h('details', { ...(opened.has(b.id) ? { open: true } : {}), ontoggle: () => { if (det.open) opened.add(b.id); else opened.delete(b.id); } },
        h('summary', {}, `${b.mode === 'correction' && b.auto ? 'Corrected by the second opinion' : MODE[b.mode] || b.mode}${b.mode === 'auto' ? ` (policy of ${b.by})` : ` by ${b.by}`} · ${many(b.open, 'item')} in force of ${b.applied} · ${ago(b.at)}`),
        h('ul', {}, b.decisions.map((d) => {
          const one = !d.undone && b.undoable ? h('button', { class: 'btn', 'data-decision-undo': d.key }, 'Undo') : null;
          if (one) one.addEventListener('click', () => doing(one, () => api('POST', '/api/knowledge/quick/undo', { decision: d.key }), 'Undone'));
          return h('li', { 'data-decision': d.key }, d.undone ? h('s', {}, d.question) : d.question, ' → ', d.label, d.opinion && d.opinion.verdict !== 'agree' ? h('span', { class: `pill ${VERDICT[d.opinion.verdict][0]}`, style: 'margin-left:6px' }, VERDICT[d.opinion.verdict][1]) : null, one);
        })),
        b.skipped.length ? h('p', { class: 'muted small' }, `Skipped: ${b.skipped.map((x) => `${x.id} (${x.why})`).join('; ')}`) : null);
    return h('div', { class: 'aab', 'data-batch': b.id, 'data-mode': b.mode }, det, all);
  }
  function bar(rv) {
    if (!rv) return null;
    const fixes = (rv.counts && rv.counts.correction) || 0;
    const arb = rv.entries.filter((e) => e.via === 'arbiter').length;
    const parts = [`${rv.total - fixes} ${rv.total - fixes === 1 ? 'answer' : 'answers'} dop recommends`, fixes - arb ? `${fixes - arb} second-opinion ${fixes - arb === 1 ? 'correction' : 'corrections'}` : null, arb ? `${arb} the arbiter settled (2 of 3 agree)` : null].filter(Boolean);
    const btn = rv.total ? h('button', { class: 'btn pri', 'data-accept-all': rv.total, 'data-accept-fixes': fixes, title: `${parts.join(' · ')}. A list of them first; untick what to skip, then confirm once.` }, `Accept all recommended (${rv.total})`) : null;
    if (btn) btn.addEventListener('click', async () => { btn.disabled = true; try { const fresh = await api('GET', '/api/knowledge/quick/recommended'); cache.rv = fresh; if (!fresh.total) { toast('Nothing is recommended now'); return; } preview(fresh); } catch (e) { toast(e.message); } finally { btn.disabled = false; } });
    const p = rv.policy;
    const pol = p.on
      ? h('span', { class: 'muted', 'data-auto-pending': rv.pending ? rv.pending.n : 0 }, `Auto-apply is on (set by ${p.by}): `, rv.pending && rv.pending.n ? `${many(rv.pending.n, 'recommendation')} ${rv.pending.n === 1 ? 'waits' : 'wait'}, the next at ${hhmm(rv.pending.next)} — skip one to keep it from being applied. ` : 'nothing waits. ', rv.killed ? 'Stopped by the kill switch. ' : '', h('a', { href: '#settings/ai/knowledge' }, 'Settings'))
      : h('span', { class: 'muted', 'data-auto-pending': 'off' }, 'Auto-apply: off · ', h('a', { href: '#settings/ai/knowledge', 'data-auto-settings': '' }, 'Settings → AI → Knowledge settings'));
    const recent = rv.batches.filter((b) => b.open > 0 || b.mode !== 'correction').slice(0, 4);
    if (!btn && !recent.length && !p.on) return null;
    return h('div', {}, h('div', { class: 'aabar' }, btn, pol), recent.length ? h('details', { class: 'aahist', 'data-batches-fold': String(recent.length), ...(histOpen ? { open: true } : {}), ontoggle: (e) => { histOpen = e.currentTarget.open; } }, h('summary', {}, `Last batches (${recent.length}) `, h('span', { class: 'so-arr', 'aria-hidden': 'true' }, '▸')), recent.map(batchRow)) : null);
  }

  /** The strip at the top of Knowledge → To review: drawn from what was loaded last, then again when it comes. */
  function slot() {
    style();
    const el = h('div', { class: 'aa', 'data-auto-slot': '' });
    const draw = () => el.replaceChildren(...[strip(cache.sv), bar(cache.rv)].filter(Boolean));
    if (cache.rv) draw();
    load(false).then(draw, () => null);
    return el;
  }

  // ---------------------------------------------------------------- Settings → Knowledge: the standing policy
  async function settingsView() {
    style();
    const rv = await api('GET', '/api/knowledge/quick/recommended').catch(soft);
    const sites = window.docSitesSection ? await window.docSitesSection() : null;
    if (!rv) { shell([settingsTabs('knowledge'), h('div', { class: 'empty' }, 'Accept all and the auto-apply policy are not set up in this install.'), sites]); return; }
    const p = rv.policy;
    const box = (name, on, label, small) => { const i = h('input', { type: 'checkbox', name, 'data-pol': name, ...(on ? { checked: true } : {}) }); return [i, h('label', { for: null }, i, h('span', {}, label, small ? h('small', {}, small) : null))]; };
    const [on, onL] = box('on', p.on, 'Auto-apply dop’s recommendation', `After the delay below, a recommendation of the kinds you tick is applied as your answer (your standing decision), unless a person answered or skipped it first. Off by default.`);
    const scopes = SCOPE.map(([k, label, small]) => box(`scope-${k}`, p.scopes[k], label, small));
    // the auto mode (owner 2026-12-29): the same switch as in the knowledge group of Inbox → Needs you
    const [rec, recL] = box('recommended', !!p.recommended, 'Auto-accept recommended knowledge', `At once, no delay: every learned fact, node or link dop recommends (at least ${Math.round(((rv.recommendedMin) || 0.8) * 100)}% sure, no possible duplicate, nothing a person wrote, no second opinion against it) is accepted as your answer. The rest still wait for you. Each batch is under Inbox → Needs you → Answered automatically with Undo; the kill switch and the Policy's dry-run stop it.`);
    const sel = (name, cur, opts, label) => h('select', { name, 'data-pol': name, 'aria-label': label }, opts.map(([v, l]) => h('option', { value: String(v), ...(String(v) === String(cur) ? { selected: true } : {}) }, l)));
    const perDay = sel('perDay', p.perDay || 50, [[10, '10'], [25, '25'], [50, '50'], [100, '100'], [200, '200'], [500, '500']], 'At most this many a day');
    const conf = sel('minConfidence', p.minConfidence === null ? 'none' : p.minConfidence, [['none', 'any (no minimum)'], [0.6, '60%'], [0.7, '70%'], [0.8, '80%'], [0.9, '90%'], [0.95, '95%']], 'At least this sure');
    const line = sel('scoreMin', p.scoreMin ?? 0.5, [[0.5, '50 (default)'], [0.6, '60'], [0.7, '70'], [0.8, '80'], [0.9, '90']], 'Score line');
    // auto-discard (SPEC §5.22.8): on by default, beside the score line it mirrors
    const [disc, discL] = box('discard', p.discard !== false, 'Auto-discard what is not knowledge', 'A waiting learned fact is dropped by itself when it repeats an accepted fact on the same node, a live read contradicts it, its score is below the line here and dop\'s review says drop too, or it is a one-off event (a pull request merged, an item marked done). Each one is under To review → Discarded automatically with Bring back for 7 days. What a person wrote and a permission kind are never dropped.');
    const below = sel('discardBelow', p.discardBelow ?? 0.2, [[0.1, '10'], [0.15, '15'], [0.2, '20 (default)'], [0.25, '25'], [0.3, '30']], 'Low-score line');
    const delay = sel('delayMinutes', p.delayMinutes, [[15, '15 min'], [30, '30 min'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [1440, '1 day']], 'Wait before applying');
    const [second, secondL] = box('second', p.second, 'Second opinion: check decisions nightly and after each batch', 'Another look with an adversarial prompt (and the model below, if set) at the decisions of the last 7 days, people’s too: agrees, doubts or disagrees, with the evidence. Within its own daily budget (Spend: second-opinion).');
    const [arbAfter, arbAfterL] = box('arbiterAfter', !!p.arbiterAfter, 'Ask the arbiter after each second-opinion run', 'A third opinion on each new disagreement, within the same daily budget. It never applies anything itself: what 2 of 3 agree on goes into Accept all recommended.');
    const [correct, correctL] = box('correct', p.correct, 'Let the second opinion correct auto-applied decisions', `Only a decision the policy applied, only when it disagrees at least ${Math.round(((cache.sv && cache.sv.state.correctMin) || 0.8) * 100)}% surely; undo, then its answer; with Undo and a line in the Inbox. A person’s decision is never changed: it gets a card.`);
    const model = h('input', { type: 'text', name: 'secondModel', 'data-pol': 'secondModel', value: p.secondModel || '', placeholder: 'the learn model', size: 22, 'aria-label': 'Model of the second opinion' });
    const budget = h('input', { type: 'number', name: 'secondUsdPerDay', 'data-pol': 'secondUsdPerDay', min: 0, max: 5, step: 0.05, value: String(p.secondUsdPerDay), style: 'width:90px', 'aria-label': 'Daily budget of the second opinion in USD' });
    const save = h('button', { class: 'btn pri', 'data-pol-save': '' }, 'Save');
    const sync = () => { correct.disabled = !second.checked; if (!second.checked) correct.checked = false; };
    second.addEventListener('change', sync); sync();
    save.addEventListener('click', () => doing(save, async () => {
      const body = { recommended: rec.checked, perDay: Number(perDay.value), on: on.checked, scopes: Object.fromEntries(SCOPE.map(([k], i) => [k, scopes[i][0].checked])), minConfidence: conf.value === 'none' ? null : Number(conf.value), delayMinutes: Number(delay.value), scoreMin: Number(line.value), discard: disc.checked, discardBelow: Number(below.value),
        second: second.checked, correct: correct.checked, arbiterAfter: arbAfter.checked, secondModel: model.value.trim(), secondUsdPerDay: Number(budget.value) };
      await api('POST', '/api/knowledge/quick/policy', body);
      const kp = save.closest('[data-knowledge-policy]');
      if (kp) kp.removeAttribute('data-unsaved');
    }, 'Saved: your standing decision'));
    shell([settingsTabs('knowledge'),
      h('h2', { 'data-tone': 'green' }, 'Knowledge: dop’s recommendations'),
      h('div', { class: 'kpol', 'data-knowledge-policy': '' },
        h('p', { class: 'muted small', 'data-pol-state': p.on ? 'on' : 'off' }, p.by ? `${p.on ? 'On' : 'Off'} · set by ${p.by} ${ago(p.at)}` : 'Off (never set)'),
        h('fieldset', { 'data-pol-rec': p.recommended ? 'on' : 'off' }, h('legend', {}, 'Auto-accept recommended'), recL,
          h('div', { class: 'grid' }, h('span', {}, 'At most this many a day'), perDay)),
        onL,
        h('fieldset', {}, h('legend', {}, 'What it may apply'), scopes.map((s) => s[1]),
          h('div', { class: 'grid' }, h('span', {}, 'At least this sure'), conf, h('span', {}, 'Score line (facts by dop\'s score)'), line, h('span', {}, 'Wait before applying'), delay)),
        h('fieldset', { 'data-pol-discard': p.discard !== false ? 'on' : 'off' }, h('legend', {}, 'Auto-discard'), discL,
          h('div', { class: 'grid' }, h('span', {}, 'Low-score line'), below)),
        await workerBox(),
        h('fieldset', {}, h('legend', {}, 'Second opinion'), secondL, correctL, arbAfterL,
          h('div', { class: 'grid' }, h('span', {}, 'Model'), model, h('span', {}, 'Budget a day (USD)'), budget)),
        h('div', { class: 'row' }, save, h('a', { href: '#knowledge/review' }, 'To review →'))), sites]);
    // a box ticked and not saved yet: a live redraw waits (it would draw the saved policy over the person's choices)
    const kp = document.querySelector('[data-knowledge-policy]');
    if (kp) kp.addEventListener('change', () => kp.setAttribute('data-unsaved', ''));
  }

  /** The knowledge worker (SPEC §5.22.8): where it runs, its heartbeat, the queue, and its stop switch (a person's). */
  async function workerBox() {
    const w = await api('GET', '/api/knowledge/worker').catch(() => null);
    if (!w) return null;
    const on = !!w.settings.on;
    const sw = h('input', { type: 'checkbox', 'data-worker-on': on ? 'on' : 'off', ...(on ? { checked: true } : {}) });
    sw.addEventListener('change', (e) => { e.stopPropagation(); doing(sw, () => api('POST', '/api/knowledge/quick/worker', { on: sw.checked }), sw.checked ? 'The knowledge worker scores again' : 'The knowledge worker is stopped: new items wait under To review'); });
    const where = w.mode === 'external' ? (w.pod ? `its own process ${w.pod.name}, last heartbeat ${ago(w.pod.beat)}` : (w.note || 'its own process, silent')) : w.mode === 'off' ? 'off in this install (DOP_KNOWLEDGE_WORKER=off)' : 'inside dop (a few items a minute)';
    return h('fieldset', { 'data-worker': w.mode, 'data-worker-silent': w.silent ? 'yes' : 'no' }, h('legend', {}, 'Knowledge worker'),
      h('label', {}, sw, h('span', {}, 'Score new knowledge items', h('small', {}, 'Read-only looks, no model: who said it, independent sources, conflicts, the code host, the live build, dop\'s settings. The score and its grounds show on each item under To review.'))),
      h('p', { class: 'muted small', 'data-worker-status': '' }, `Runs ${where} · ${w.queue} to score · ${w.today} of ${w.perDay} today${w.paused ? ` · paused: ${w.paused}` : ''}`));
  }

  /** The Inbox line: what the policy applied in the last day, with one Undo. */
  function inboxLine(k) {
    if (!k || (!k.n && !k.corrected)) return null;
    const undo = h('button', { class: 'btn', 'data-inbox-auto-undo': '' }, 'Undo');
    undo.addEventListener('click', () => doing(undo, () => api('POST', '/api/knowledge/quick/undo', { batches: k.batches }), 'Undone: they wait under To review again'));
    return h('div', { class: 'card it', 'data-inbox-auto': k.n },
      h('a', { class: 'qinbox', href: '#knowledge/review' }, `Knowledge: ${k.recommended && k.recommended === k.n ? `auto-accepted ${k.n} recommended` : `auto-applied ${many(k.n, 'recommendation')}`}${k.corrected ? `, ${k.corrected} corrected by the second opinion` : ''} →`), ' ', undo);
  }

  /** Accept all from anywhere (the Inbox line): the fresh list to confirm, in place; nothing applied before the confirm. */
  async function acceptAll(btn) {
    if (btn) btn.disabled = true;
    try {
      const fresh = await api('GET', '/api/knowledge/quick/recommended');
      cache.rv = fresh;
      if (!fresh.total) { toast('Nothing is recommended now: answer them one by one'); return; }
      preview(fresh);
    } catch (e) { toast(e.message); } finally { if (btn) btn.disabled = false; }
  }
  window.dopAuto = { slot, acceptAll, settingsView, inboxLine, disagreeLine, discuss, recheckBtn, checkedLine, arbiterBadge, arbiterBtn, arbiterAll, arbiter: () => cache.ar, ready: () => load(false), forget: () => { cache.at = 0; }, reset: () => { cache.at = 0; cache.rv = null; cache.sv = null; } };
})();
