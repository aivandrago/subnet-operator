// dop · Knowledge review as one list (owner 2026-12-29, "D · E · F"; core knowledge-desk.ts).
// D: Knowledge → To review: the auto mode with its threshold and estimate, the week's chart, the waiting items by
//    where they came from (one group per task, then the learn step, proposed facts, duplicates, vacuum, second
//    opinion), each one line with dop's answer preselected; Accept all recommended; what dop accepted by itself, folded.
// E: Inbox → Needs you: a task's knowledge items on that task's card (it has another row there). Knowledge alone never
//    sits in Needs you (owner 2026-12-30): the tasks with only knowledge left and what has no task are one quiet line
//    under it, to To review filtered to those tasks (#knowledge/review?tasks=…); nothing expires.
// F: the task page's Knowledge tab: what the task taught dop, what dop accepted from it, the facts it used, where it lands.
// By import (owner 2026-12-31): the facts one import proposed are one group with its file, date and count, and one
//    "Confirm all N from <file>"; the bar has "Confirm all on this page" (or "matching the filter"). One dialog says how
//    many, how many look risky, what is held (secret-like, conflicting: they stay listed) and what waits in Clean-up;
//    the server confirms them in one request (/api/knowledge/quick/confirm-all), Undo for 7 days.
// One decision is decided once: every answer goes through /api/knowledge/quick/answer (or accept-all), so it is gone
// everywhere. Only a person signed in here answers: the server refuses API and MCP tokens.
// Uses the page's helpers (h, api, toast, refresh, many, ago, shell, knowledgeTabs, reviewModes, rvHref, nrow, failed).
(() => {
  'use strict';
  const css = `
.kd-head{display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin:0 0 14px}
.kd-head h2{margin:0;font-size:22px;display:flex;align-items:center;gap:10px}
.kd-n{display:inline-block;min-width:28px;text-align:center;border-radius:999px;padding:1px 10px;font-size:15px;background:var(--youbg);color:var(--yout);font-weight:700}
.kd-auto{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--panel);border:1px solid var(--cardline);border-radius:12px;padding:7px 10px 7px 14px;font-size:14px}
.kd-auto .muted{font-size:13px}
.kd-sw{width:46px;height:26px;border-radius:999px;border:1px solid var(--line);background:var(--sunk);position:relative;cursor:pointer;flex:none;padding:0}
.kd-sw::after{content:"";position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:var(--mute);transition:left .15s}
.kd-sw[aria-checked=true]{background:var(--pri);border-color:var(--pri)}
.kd-sw[aria-checked=true]::after{left:23px;background:var(--prit)}
.kd-sw:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.kd-min{font:inherit;font-weight:600;padding:5px 8px;border-radius:8px;border:1px solid var(--line);background:var(--panel);color:var(--ink)}
.kd-week{display:flex;gap:26px;align-items:flex-end;background:var(--panel);border:1px solid var(--cardline);border-radius:14px;padding:14px 20px;margin:0 0 14px}
.kd-leg{display:flex;flex-direction:column;gap:5px;min-width:200px;font-size:13px}
.kd-leg b{font-size:15px}
.kd-sq{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:7px;vertical-align:-1px}
.kd-c-auto{background:color-mix(in srgb,var(--pri) 30%,var(--panel))}
.kd-c-person{background:var(--pri)}
.kd-c-wait{background:repeating-linear-gradient(135deg,var(--you) 0 3px,color-mix(in srgb,var(--you) 55%,var(--panel)) 3px 6px)}
.kd-bars{flex:1;min-width:0;display:flex;flex-direction:column;gap:5px}
.kd-plot{display:flex;align-items:flex-end;gap:14px;height:104px;border-bottom:1px solid var(--line)}
.kd-day{flex:1;display:flex;flex-direction:column-reverse;height:100%;min-width:0}
.kd-day i{display:block;width:100%}
.kd-day i:last-child{border-radius:4px 4px 0 0}
.kd-days{display:flex;gap:14px;font-size:12px;color:var(--mute)}.kd-days span{flex:1;text-align:center;font-variant-numeric:tabular-nums}
.kd-bar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 10px;font-size:14px;color:var(--mute)}
.kd-g{background:var(--panel);border:1px solid var(--cardline);border-radius:14px;padding:12px 18px;margin:0 0 10px}
.kd-gh{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.kd-gt{flex:1;min-width:200px;display:flex;flex-direction:column;gap:1px}
.kd-gt b{font-size:15.5px;overflow-wrap:anywhere}
.kd-gt span{font-size:13px;color:var(--mute)}
.kd-list{display:flex;flex-direction:column;border-top:1px solid var(--line2);margin-top:10px;padding-top:4px}
.kd-i{display:grid;grid-template-columns:118px minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:6px 4px;border-radius:8px;font-size:14px}
.kd-i:focus,.kd-i.kfocus{outline:2px solid var(--focus);outline-offset:1px}
.kd-i+.kd-i{border-top:1px solid var(--line2)}
.kd-rec{font-weight:600;color:var(--okt);font-size:13px;overflow-wrap:anywhere}
.kd-rec.drop{color:var(--badt)}
.kd-you{font-weight:600;color:var(--yout);font-size:13px}
.kd-l{min-width:0;display:flex;flex-direction:column}
.kd-t{overflow-wrap:anywhere}
.kd-m{font-size:12px;color:var(--mute)}
.kd-acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;align-items:center}
.kd-a{font:inherit;font-size:13px;border:1px solid var(--line);background:var(--panel);color:var(--ink);border-radius:8px;padding:4px 10px;cursor:pointer;text-decoration:none;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kd-a:hover{background:var(--hov)}
.kd-a.on{border:2px solid var(--ok);background:var(--okbg);padding:3px 9px;font-weight:600}
.kd-a kbd{font:600 11px/1 var(--mono);color:var(--mute);margin-right:5px}
.kd-m{display:flex;flex-wrap:wrap;gap:0 10px;align-items:baseline}
.kd-det{font-size:12px;color:var(--mute)}
.kd-det[open]{flex-basis:100%}
.kd-det summary{cursor:pointer;width:max-content}
.kd-det p{margin:4px 0;font-size:12.5px}
.kd-more{font-size:13px;margin-top:6px;background:none;border:0;color:var(--pri);cursor:pointer;padding:2px 0;font:inherit;text-decoration:underline;text-underline-offset:2px}
.kd-fold{background:var(--panel);border:1px solid var(--cardline);border-radius:12px;padding:12px 18px;margin:10px 0}
.kd-fold summary{font-weight:600;cursor:pointer}.kd-fold summary span{font-weight:400;color:var(--mute)}
.kd-fold ul{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:4px;font-size:13px}
.kd-fold li{display:flex;gap:10px;align-items:center}.kd-fold li .sp{flex:1;min-width:0;overflow-wrap:anywhere}
.kd-keys{margin-top:10px;font-size:12px;color:var(--mute)}
.kd-keys kbd{display:inline-block;min-width:16px;padding:0 4px;border:1px solid var(--line);border-radius:4px;text-align:center;background:var(--panel);font-family:var(--mono)}
.kd-empty{background:var(--panel);border:1px solid var(--cardline);border-radius:14px;padding:26px;text-align:center}
.kd-tk{border:1px solid var(--cardline);border-radius:12px;background:var(--panel);margin:0 0 8px;padding:4px 0}
.kd-tkh{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 14px 4px}
.kd-tkh b{flex:1;min-width:180px;font-size:14.5px;overflow-wrap:anywhere}
.kd-tkh .muted{font-size:12.5px}
.kd-tk>.nrow{border-radius:0;margin:0;box-shadow:none;border-left:0;border-right:0}
.kd-kn{padding:8px 14px 10px;border-top:1px solid var(--line2)}
.kd-knh{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:11.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--mute)}
.kd-knh span{flex:1}
.kd-kn .kd-i{grid-template-columns:minmax(0,1fr) auto}
.nrow.kd-loose{border:1px dashed var(--line);background:transparent;box-shadow:none}
.kd-left{display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap;margin:8px 0 14px;padding:8px 14px;border:1px dashed var(--line);border-radius:12px;font-size:14px;color:var(--mute)}
.kd-left b{color:var(--ink);font-weight:600}
.kd-left .sp{flex:1;min-width:200px;overflow-wrap:anywhere}
.kd-left .nkind{order:0}.kd-left .sp{order:1}.kd-left .btn{order:2}
.kd-filter{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 10px;padding:8px 14px;border-radius:12px;background:var(--panel);border:1px solid var(--cardline);font-size:14px}
.kd-filter .sp{flex:1;min-width:200px}
.kd-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line);margin:6px 0 14px}
.kd-tabs a{padding:7px 14px;text-decoration:none;color:var(--mute);border-bottom:2px solid transparent;margin-bottom:-1px;font-size:14px}
.kd-tabs a[aria-selected=true]{color:var(--ink);border-color:var(--pri);font-weight:600}
.kd-tabs a .kd-n{font-size:12px;padding:0 7px;margin-left:6px;min-width:0}
.kd-task{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px;align-items:start}
.kd-side{display:flex;flex-direction:column;gap:12px}
.kd-side .kd-g{margin:0}
.kd-side .kd-g b{font-size:14.5px}
.kd-side p{margin:4px 0;font-size:13px}
.kd-pill{display:inline-block;padding:0 8px;border-radius:999px;font-size:12px;font-weight:600}
.kd-pill.ok{background:var(--okbg);color:var(--okt)}.kd-pill.warn{background:var(--youbg);color:var(--yout)}
.kd-sc{display:inline-block;padding:0 7px;border-radius:999px;font-size:12px;font-weight:600;font-variant-numeric:tabular-nums;background:var(--sunk);color:var(--ink);border:1px solid var(--line)}
.kd-sc.hi{background:var(--okbg);color:var(--okt);border-color:transparent}.kd-sc.lo{background:var(--youbg);color:var(--yout);border-color:transparent}
.kd-perm{display:inline-block;padding:0 7px;border-radius:999px;font-size:12px;font-weight:600;background:var(--youbg);color:var(--yout)}
.kd-gr{margin:4px 0 0;padding:0 0 0 16px;font-size:12.5px}.kd-gr li{margin:1px 0}.kd-gr .pt{font-variant-numeric:tabular-nums;color:var(--mute);margin-left:6px}
.kd-gr .no{color:var(--badt)}.kd-gr .yes{color:var(--okt)}
.kd-check{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.kd-fold li .kd-seen{font-size:12px;color:var(--mute)}
.kd-held{display:inline-block;padding:0 7px;border-radius:999px;font-size:12px;font-weight:600;background:var(--badbg);color:var(--badt)}
.kd-done{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 10px;padding:8px 14px;border-radius:12px;background:var(--okbg);color:var(--okt);font-size:14px}
.kd-done .sp{flex:1;min-width:200px}
dialog.kd-cdlg{max-width:min(560px,calc(100vw - 32px));border-top-color:var(--pri)}
dialog.kd-cdlg ul{margin:0 0 12px;padding-left:18px;font-size:13.5px;color:var(--ink2)}dialog.kd-cdlg li{margin:3px 0}
dialog.kd-cdlg .kd-prog{font-size:13.5px;color:var(--mute);min-height:1.4em;margin:8px 0 0}
.kd-fold .kd-foldbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:8px 0 0}
@media (max-width:760px){
  .kd-week{flex-direction:column;align-items:stretch;gap:12px}
  .kd-leg{min-width:0;flex-direction:row;flex-wrap:wrap;gap:4px 14px}
  .kd-plot,.kd-days{gap:6px}
  .kd-i{grid-template-columns:minmax(0,1fr);gap:4px}
  .kd-acts{justify-content:flex-start}
  .kd-task{grid-template-columns:minmax(0,1fr)}
  .kd-a{max-width:100%}
}`;
  let styled = false;
  const style = () => { if (styled) return; styled = true; document.head.append(h('style', { 'data-desk-css': '' }, css)); };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  const taskHref = (k, tab) => `#task/${encodeURIComponent(k)}${tab ? `?tab=${tab}` : ''}`;
  // the label of an answer on its button: short, its meaning kept
  const SHORT = { accept: 'Yes', reject: 'Drop', merge: 'Merge', distinct: 'Keep both', archive: 'Archive', none: 'Keep it', 'keep-decision': 'Keep decision', correct: 'Correct' };
  const short = (a) => (a.action === 'keep' ? `Keep: ${clip(a.label, 34)}` : SHORT[a.action] || clip(a.label, 30));
  const recWord = (a) => ({ accept: 'Yes', reject: 'Drop', merge: 'Merge', distinct: 'Keep both', keep: 'Keep one', archive: 'Archive', correct: 'Correct', 'keep-decision': 'Keep' }[a.action] || clip(a.label, 20));
  const tz = () => new Date().getTimezoneOffset();
  /** What this person did last here: Undo (u) takes it back. */
  let lastUndo = null;

  // ---------------------------------------------------------------- one decision, decided once (the same API everywhere)
  const undoBatch = (batch) => async () => { try { await api('POST', '/api/knowledge/quick/undo', { batch }); toast('Undone: it waits again'); } catch (e) { toast(e.message); } done(); };
  function done() { if (window.dopAuto && window.dopAuto.forget) window.dopAuto.forget(); kcStale(); refresh(); }
  async function decide(btn, it, a) {
    if (btn) btn.disabled = true;
    try {
      const r = await api('POST', '/api/knowledge/quick/answer', { id: it.id, answer: a.id, stamp: it.stamp });
      lastUndo = r && r.batch ? undoBatch(r.batch) : null;
      toast(`${short(a)}: ${clip(it.line, 60)}`, lastUndo || undefined);
      const row = btn && btn.closest('[data-desk-item]');
      if (row) row.remove();
      done();
    } catch (e) { if (btn) btn.disabled = false; failed(e); }
  }
  async function acceptRec(btn, items, what) {
    if (!items.length) { toast('Nothing is recommended here'); return; }
    btn.disabled = true;
    try {
      const b = await api('POST', '/api/knowledge/quick/accept-all', { items });
      lastUndo = b.decisions.length ? undoBatch(b.id) : null;
      toast(`${what}: ${many(b.decisions.length, 'answer')} as dop recommends${b.skipped.length ? `, ${b.skipped.length} skipped (changed since)` : ''}`, lastUndo || undefined);
      done();
    } catch (e) { btn.disabled = false; failed(e); }
  }
  const recOf = (items) => items.filter((x) => x.rec).map((x) => ({ id: x.id, stamp: x.stamp }));
  /** Every item of a task with its own Yes (accept) answer: "Accept all from this task", the person's answer for each. */
  const acceptOf = (items) => items.map((x) => { const a = x.answers.find((y) => y.action === 'accept'); return a ? { id: x.id, stamp: x.stamp, answer: a.id } : null; }).filter(Boolean);
  async function acceptPicked(btn, items, what) {
    if (!items.length) { toast('Nothing here can be accepted as it is: answer each'); return; }
    btn.disabled = true;
    try {
      const b = await api('POST', '/api/knowledge/quick/accept-all', { items });
      lastUndo = b.decisions.length ? undoBatch(b.id) : null;
      toast(`${what}: ${many(b.decisions.length, 'item')} accepted${b.skipped.length ? `, ${b.skipped.length} skipped (changed since)` : ''}`, lastUndo || undefined);
      done();
    } catch (e) { btn.disabled = false; failed(e); }
  }
  // ---------------------------------------------------------------- Confirm all: an import, the page, the filter
  /** The facts a Confirm all takes: a fact with its Yes, not held. */
  const yesOf = (it) => it.kind === 'fact' && !it.hold && it.answers.some((a) => a.action === 'accept');
  const HOLD = { secret: 'looks like a secret', conflict: 'conflicts' };
  const when = (at) => { if (!at) return ''; const d = new Date(at); return `${d.getDate()} ${MON[d.getMonth()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  /** The last Confirm all of this visit: its line with Undo stays on the list (the batches' Undo also stays 7 days). */
  let lastConfirm = null;
  const undoConfirm = async (btn) => {
    const c = lastConfirm;
    if (!c) return;
    if (btn) btn.disabled = true;
    try {
      const r = await api('POST', '/api/knowledge/quick/undo', { batches: c.batches });
      lastConfirm = null;
      toast(`Undone: ${many(r.done.length, 'fact')} wait again${r.failed.length ? `, ${r.failed.length} could not be undone` : ''}`);
    } catch (e) { if (btn) btn.disabled = false; failed(e); return; }
    done();
  };
  /**
   * One dialog for every Confirm all: how many, how many look risky (included), what is held (kept out, listed) and
   * what waits in Clean-up; one request confirms them, with a progress line meanwhile.
   */
  function confirmDialog(from, o) {
    const take = o.items.filter(yesOf);
    const held = o.items.filter((x) => x.hold);
    const risky = take.filter((x) => x.risky).length;
    const n = take.length;
    const go = h('button', { type: 'button', class: 'btn pri', 'data-desk-confirm-go': String(n), disabled: n ? null : '' }, `Confirm ${n}`);
    const cancel = h('button', { type: 'button', class: 'btn', 'data-desk-confirm-cancel': '' }, 'Cancel');
    const prog = h('p', { class: 'kd-prog', role: 'status', 'aria-live': 'polite', 'data-desk-confirm-progress': '' });
    const heldBy = (k) => held.filter((x) => x.hold.kind === k).length;
    const heldWords = [heldBy('secret') ? `${heldBy('secret')} ${HOLD.secret}` : '', heldBy('conflict') ? `${heldBy('conflict')} ${HOLD.conflict} with another fact` : ''].filter(Boolean).join(', ');
    const d = h('dialog', { class: 'killdlg kd-cdlg', 'data-desk-confirm-dialog': o.key, 'aria-labelledby': 'kdcttl' },
      h('h2', { id: 'kdcttl' }, o.title(n)),
      h('p', { 'data-desk-confirm-sum': String(n) }, n ? `${many(n, 'fact')} become confirmed as your answer, in one go.` : 'Nothing here can be confirmed at once: answer each.'),
      h('ul', {},
        h('li', { 'data-desk-confirm-risky': String(risky) }, risky ? `${risky} of them look risky (a right, a rule or a correction, or dop's score is below the line): included; look at them first if unsure.` : 'None of them looks risky.'),
        held.length ? h('li', { 'data-desk-confirm-held': String(held.length) }, `${many(held.length, 'fact')} held back and left in the list (${heldWords}): decide each by hand.`) : null,
        o.cleanup ? h('li', { 'data-desk-confirm-cleanup': String(o.cleanup) }, `${o.cleanup} more ${o.cleanup === 1 ? 'waits' : 'wait'} in Clean-up as a possible duplicate or conflict: not included.`) : null,
        h('li', {}, 'Undo takes them all back, for 7 days (here, or under Last batches).')),
      prog, h('div', { class: 'row' }, go, cancel));
    cancel.addEventListener('click', () => d.close());
    d.addEventListener('close', () => { d.remove(); if (from && from.isConnected) from.focus(); });
    go.addEventListener('click', async () => {
      go.disabled = true; cancel.disabled = true;
      const t0 = Date.now();
      prog.textContent = `Confirming ${many(n, 'fact')} in one go…`;
      const tick = setInterval(() => { prog.textContent = `Confirming ${many(n, 'fact')} in one go… ${Math.round((Date.now() - t0) / 1000)} s`; }, 1000);
      try {
        const r = await api('POST', '/api/knowledge/quick/confirm-all', { items: take.map((x) => ({ id: x.id, stamp: x.stamp })), what: o.key, ...(o.import ? { import: o.import } : {}) });
        clearInterval(tick);
        prog.textContent = `Confirmed ${r.confirmed} of ${n}${r.skipped.length ? `, ${r.skipped.length} skipped (changed since)` : ''}.`;
        lastConfirm = r.confirmed ? { batches: r.batches, n: r.confirmed, what: o.done, held: held.length, skipped: r.skipped.length } : null;
        d.close();
        toast(`${o.done}: ${many(r.confirmed, 'fact')} confirmed${held.length ? `, ${held.length} held for you` : ''}`, lastConfirm ? () => undoConfirm(null) : undefined);
        done();
      } catch (e) { clearInterval(tick); prog.textContent = ''; go.disabled = false; cancel.disabled = false; failed(e); }
    });
    document.body.append(d);
    d.showModal();
    go.focus();
  }
  function confirmedLine() {
    const c = lastConfirm;
    if (!c) return null;
    const u = h('button', { type: 'button', class: 'btn small', 'data-desk-confirm-undo': c.batches.join(',') }, 'Undo');
    u.addEventListener('click', () => undoConfirm(u));
    return h('div', { class: 'kd-done', role: 'status', 'data-desk-confirmed': String(c.n) },
      h('span', { class: 'sp' }, `${c.what}: ${many(c.n, 'fact')} confirmed${c.held ? ` · ${c.held} held, still in the list` : ''}${c.skipped ? ` · ${c.skipped} skipped` : ''}. Undo for 7 days (also under Last batches).`), u);
  }

  /** To review's address, also with its filter (?tasks=a,b): the page and its keys stay on while it is shown. */
  const onReview = () => location.hash.split('?')[0] === '#knowledge/review';
  const reviewTasks = () => {
    const m = /(?:^|&)tasks=([^&]*)/.exec(location.hash.split('?')[1] || '');
    if (!m) return null;
    try { return new Set(m[1].split(',').filter(Boolean).map(decodeURIComponent)); } catch { return null; }
  };
  const reviewHref = (tasks) => `#knowledge/review${tasks && tasks.length ? `?tasks=${tasks.map(encodeURIComponent).join(',')}` : ''}`;

  /** The knowledge worker's score as a small pill (SPEC §5.22.8): at or above the line green, below it amber. */
  const pct = (v) => `${Math.round(v * 100)}`;
  function scorePill(it, line) {
    if (!it.score) return null;
    const s = it.score;
    const low = s.value < line || !!s.capped;
    return h('span', { class: `kd-sc ${low ? 'lo' : 'hi'}`, 'data-desk-score': pct(s.value), title: `dop's score ${pct(s.value)} of 100 (the line is ${pct(line)})${s.capped ? `; held below the line: ${s.capped}` : ''}. Details: its grounds.` }, `score ${pct(s.value)}`);
  }
  /** The grounds of a score, one line each, with its points; and what could not be checked. */
  function groundsList(s) {
    const pts = (n) => (n > 0 ? `+${n}` : n < 0 ? String(n) : '');
    return h('ul', { class: 'kd-gr', 'data-desk-grounds': String(s.grounds.length) },
      s.grounds.filter((g) => g.points || g.ok !== undefined || g.kind === 'effect').map((g) => h('li', { 'data-ground': g.kind }, h('span', { class: g.ok === false ? 'no' : g.ok === true ? 'yes' : '' }, g.label), pts(g.points) ? h('span', { class: 'pt' }, pts(g.points)) : null)),
      (s.unchecked || []).map((u) => h('li', { 'data-ground': 'unchecked' }, h('span', { class: 'muted' }, `not checked: ${u}`))),
      s.capped ? h('li', { 'data-ground': 'capped' }, h('span', { class: 'no' }, `held below the line: ${s.capped}`)) : null);
  }
  let scoreLine = 0.5;

  /** One item, one line: dop's answer (or "You decide"), what it is, the answers; Details unfolds the why. */
  function itemRow(it, o = {}) {
    const ans = it.answers.slice(0, 4).map((a, i) => {
      const on = !!(it.rec && it.rec.id === a.id);
      const b = h('button', { type: 'button', class: `kd-a${on ? ' on' : ''}`, 'data-desk-answer': a.id, 'data-action': a.action, 'aria-pressed': String(on), title: `${a.label}${on ? ' (recommended)' : ''}` }, o.keys ? h('kbd', {}, String(i + 1)) : null, short(a));
      b.addEventListener('click', () => decide(b, it, a));
      return b;
    });
    const fill = it.fill ? h('a', { class: 'kd-a', href: rvHref(it.id), 'data-desk-fill': it.id }, 'Fill in…') : null;
    const lead = it.rec ? h('span', { class: `kd-rec${it.rec.action === 'reject' || it.rec.action === 'archive' ? ' drop' : ''}`, 'data-desk-rec': it.rec.id, title: `dop recommends: ${it.rec.label}` }, recWord(it.rec)) : h('span', { class: 'kd-you', 'data-desk-you': '' }, 'You decide');
    const sure = it.confidence !== null && it.confidence !== undefined ? `${Math.round(it.confidence * 100)}% sure` : '';
    const stepLink = it.step && it.origin && it.origin.kind === 'task' ? h('a', { href: taskHref(it.origin.ref), 'data-desk-step': it.step }, `step ${it.step}`) : null;
    const perm = it.permission ? h('span', { class: 'kd-perm', 'data-desk-person': '', title: `Always a person: ${it.permission}. Never added automatically, whatever the score.` }, 'a person decides') : null;
    const held = it.hold ? h('span', { class: 'kd-held', 'data-desk-held': it.hold.kind, title: it.hold.why }, `held: ${HOLD[it.hold.kind] || it.hold.kind}`) : null;
    const meta = [held ? [held, ' '] : null, o.showTask && it.origin && it.origin.kind === 'task' ? `${it.origin.ref} · ` : '', stepLink ? ['from ', stepLink, ' · '] : '', it.where ? `${it.where}` : '', sure ? ` · ${sure}` : '', it.score || perm ? ' ' : '', scorePill(it, scoreLine), perm ? [' ', perm] : null];
    const det = h('details', { class: 'kd-det', 'data-desk-detail': it.id },
      h('summary', {}, 'Details'),
      it.line !== it.text ? h('p', {}, it.text) : null,
      it.why ? h('p', {}, `Why: ${it.why}`) : null,
      it.permission ? h('p', { 'data-desk-perm-why': '' }, `A person decides: ${it.permission}`) : null,
      it.hold ? h('p', { 'data-desk-held-why': '' }, `Held out of Confirm all: ${it.hold.why}`) : null,
      it.score ? h('div', {}, h('p', {}, `dop's score: ${pct(it.score.value)} of 100, checked ${ago(it.score.at)} by ${it.score.by === 'core' ? 'dop' : it.score.by}. What it rests on:`), groundsList(it.score)) : null,
      h('p', {}, h('a', { href: rvHref(it.id), 'data-desk-open': it.id }, 'Open in Details →')));
    const row = h('div', { class: 'kd-i', role: 'listitem', tabindex: '-1', 'data-desk-item': it.id, 'data-kind': it.kind, ...(it.rec ? { 'data-rec': it.rec.id } : {}) },
      o.noLead ? null : lead,
      h('div', { class: 'kd-l' }, h('span', { class: 'kd-t' }, o.noLead ? [lead, ' '] : null, it.line), h('div', { class: 'kd-m' }, h('span', {}, meta), det)),
      h('div', { class: 'kd-acts', role: 'group', 'aria-label': `Answer ${it.id}` }, ans, fill));
    return row;
  }
  /** A list of items, the first `n` shown, "+ N more" for the rest (kept open while the page redraws). */
  const opened = new Set();
  function itemList(key, items, n, o) {
    const open = opened.has(key);
    const shown = open ? items : items.slice(0, n);
    const more = items.length > shown.length ? h('button', { type: 'button', class: 'kd-more', 'data-desk-more': key, onclick: () => { opened.add(key); refresh(); } }, `+ ${items.length - shown.length} more`) : null;
    return [h('div', { class: 'kd-list', role: 'list' }, shown.map((it) => itemRow(it, o))), more];
  }

  // ---------------------------------------------------------------- D: Knowledge → To review
  function autoBox(v, st) {
    const on = !!v.auto.on;
    const sw = h('button', { type: 'button', role: 'switch', class: 'kd-sw', 'aria-checked': String(on), 'aria-label': 'Auto mode', 'data-desk-auto': on ? 'on' : 'off',
      title: on ? `On (switched on by ${v.auto.by}): what dop recommends most surely is accepted at once, at most ${v.auto.perDay} a day; Undo under Added automatically` : 'Off: when on, what dop recommends most surely is accepted at once as your answer (the kill switch and dry-run stop it)' });
    sw.addEventListener('click', async () => {
      sw.disabled = true;
      try { await api('POST', '/api/knowledge/quick/policy', { recommended: !on }); toast(!on ? 'Auto mode on: what dop is surest of is accepted at once, with Undo' : 'Auto mode off: everything waits for you'); done(); }
      catch (e) { sw.disabled = false; failed(e); }
    });
    const opts = (st && st.estimate.options) || [];
    const min = v.learn.min;
    const list = opts.some((x) => Math.abs(x.min - min) < 1e-9) ? opts : [...opts, { min, perWeek: st ? st.estimate.perWeek : null }].sort((a, b) => a.min - b.min);
    const est = h('span', { class: 'muted', 'data-desk-estimate': st ? String(st.estimate.perWeek) : '' }, st ? `≈ ${st.estimate.perWeek} a week to you` : '');
    const sel = h('select', { 'aria-label': 'Auto-accept from confidence', 'data-desk-min': String(min), title: 'What the learn step takes in at once: at this confidence or more. Below it, an item waits here.' },
      list.map((x) => h('option', { value: String(x.min), ...(x.perWeek !== null && x.perWeek !== undefined ? { 'data-hint': `≈ ${x.perWeek} a week to you` } : {}), ...(Math.abs(x.min - min) < 1e-9 ? { selected: '' } : {}) }, x.min.toFixed(2))));
    sel.addEventListener('change', async () => {
      const t = Number(sel.value);
      const o = list.find((x) => x.min === t);
      if (o && o.perWeek !== null) { est.textContent = `≈ ${o.perWeek} a week to you`; est.dataset.deskEstimate = String(o.perWeek); }
      const pol = v.learn.policy;
      if (!pol) { toast('No Policy to keep the threshold in'); return; }
      sel.disabled = true;
      try {
        const res = await api('GET', `/api/config/resources/Policy/${encodeURIComponent(pol.name)}${pol.workspace ? `?workspace=${encodeURIComponent(pol.workspace)}` : ''}`);
        const doc = JSON.parse(JSON.stringify(res.doc));
        doc.spec = { ...doc.spec, context: { ...((doc.spec && doc.spec.context) || {}), learning: { ...(((doc.spec && doc.spec.context) || {}).learning || {}), minConfidence: t } } };
        const r = await api('POST', '/api/config/save', { doc, why: `knowledge: auto-accept from confidence ${t.toFixed(2)}`, ...(pol.workspace ? {} : { shared: true }) });
        toast(r && r.status === 'proposed' ? `Auto-accept from ${t.toFixed(2)} saved as a change: it waits for an approval (Inbox → Needs you)` : `Auto-accept from ${t.toFixed(2)}: in force for the next things dop learns`);
        refresh();
      } catch (e) { sel.disabled = false; failed(e); }
    });
    return h('div', { class: 'kd-auto', 'data-desk-autobox': '' }, h('span', {}, 'Auto mode'), sw, h('span', { class: 'muted' }, 'from confidence'), sel, est,
      on && v.auto.blocked ? h('span', { class: 'muted', 'data-desk-auto-blocked': '' }, `· paused: ${v.auto.blocked}`) : null);
  }
  const dayWord = (iso, first) => { const [, m, d] = iso.split('-').map(Number); return first || d === 1 ? `${d} ${MON[m - 1]}` : String(d); };
  /** The week: per day, decided by dop automatically, by a person, still waiting (stacked; also in words for a screen reader). */
  function weekChart(st) {
    const t = st.totals;
    const max = Math.max(1, ...st.days.map((d) => d.auto + d.person + d.waiting));
    const words = st.days.map((d, i) => `${dayWord(d.day, i === 0)}: ${d.auto} by dop, ${d.person} by a person, ${d.waiting} waiting`).join('; ');
    const label = `This week: ${t.auto} decided by dop automatically, ${t.person} by a person, ${t.waiting} still waiting${st.older ? ` (${st.older} of them from before the week)` : ''}. ${words}.`;
    const seg = (n, cls) => (n ? h('i', { class: cls, style: `height:${(n / max) * 100}%` }) : null);
    return h('div', { class: 'kd-week', 'data-desk-week': `${t.auto}/${t.person}/${t.waiting}` },
      h('div', { class: 'kd-leg' }, h('b', {}, 'This week'),
        h('span', { 'data-desk-leg': 'auto' }, h('span', { class: 'kd-sq kd-c-auto', 'aria-hidden': 'true' }), `${t.auto} dop, automatically`),
        h('span', { 'data-desk-leg': 'person' }, h('span', { class: 'kd-sq kd-c-person', 'aria-hidden': 'true' }), `${t.person} a person`),
        h('span', { 'data-desk-leg': 'waiting' }, h('span', { class: 'kd-sq kd-c-wait', 'aria-hidden': 'true' }), h('b', {}, `${t.waiting} waiting`), st.older ? h('span', { class: 'muted' }, ` · ${st.older} from before`) : null)),
      h('div', { class: 'kd-bars' },
        h('div', { class: 'kd-plot', role: 'img', 'aria-label': label, 'data-desk-chart': '' }, st.days.map((d) => h('div', { class: 'kd-day', 'data-day': d.day, title: `${d.day}: ${d.auto} by dop, ${d.person} by a person, ${d.waiting} waiting` },
          seg(d.auto, 'kd-c-auto'), seg(d.person, 'kd-c-person'), seg(d.waiting, 'kd-c-wait')))),
        h('div', { class: 'kd-days', 'aria-hidden': 'true' }, st.days.map((d, i) => h('span', {}, dayWord(d.day, i === 0))))));
  }
  function groupTitle(g) { return g.kind === 'task' ? `Task ${g.ref} · ${g.title}` : g.kind === 'import' ? `Import ${g.title}` : g.title; }
  function groupCard(g, items) {
    const rec = recOf(items);
    const acc = rec.length ? h('button', { type: 'button', class: 'btn pri', 'data-desk-group-accept': g.key, title: 'Each preselected answer of this group, in one batch (Undo takes it back)' }, `Accept ${rec.length}`) : null;
    if (acc) acc.addEventListener('click', () => acceptRec(acc, rec, groupTitle(g)));
    // a task's group: accept everything it taught dop at once (a person's answer for each; one Undo)
    const yes = g.kind === 'task' ? acceptOf(items) : [];
    const all = yes.length ? h('button', { type: 'button', class: 'btn', 'data-desk-task-accept-all': g.ref, title: 'Yes to every item of this task, in one batch (Undo takes it back); answer one by one below instead' }, `Accept all from this task (${yes.length})`) : null;
    if (all) all.addEventListener('click', () => acceptPicked(all, yes, `Task ${g.ref}`));
    // an import's group: confirm every fact it proposed at once (held ones stay; one Undo)
    const im = g.kind === 'import' && g.import ? g.import : null;
    const impN = im ? items.filter(yesOf).length : 0;
    const imp = im && impN ? h('button', { type: 'button', class: 'btn pri', 'data-desk-import-confirm': im.batch, title: 'Yes to every fact of this import, in one go (Undo takes it back for 7 days); held ones stay for you' }, `Confirm all ${impN} from ${clip(im.file, 40)}`) : null;
    if (imp) imp.addEventListener('click', () => confirmDialog(imp, { key: `import:${im.batch}`, import: im.batch, items, cleanup: im.cleanup, title: (n) => `Confirm all ${n} from ${im.file}?`, done: `${im.batch} · ${im.file}` }));
    const open = g.kind === 'task' ? h('a', { class: 'btn', href: taskHref(g.ref, 'knowledge'), 'data-desk-open-task': g.ref }, 'Open task')
      : h('a', { class: 'btn', href: rvHref(items[0].id), 'data-desk-open-group': g.key }, 'Open');
    const meta = im
      ? [`${many(g.n, 'fact')} to review`, im.at ? ` · imported ${when(im.at)}${im.by ? ` by ${im.by}` : ''}` : '', im.held ? ` · ${im.held} held` : '', im.risky ? ` · ${im.risky} look risky` : '', im.cleanup ? ` · ${im.cleanup} in Clean-up` : '']
      : [`${g.n}${g.rec ? ` · ${g.rec} recommended` : ' · you decide each'}`, g.kind === 'task' && g.state ? ` · ${g.state}` : ''];
    return h('section', { class: 'kd-g', 'data-desk-group': g.key, 'data-kind': g.kind, 'data-n': String(g.n), 'aria-label': groupTitle(g), ...(im ? { 'data-desk-import': im.batch } : {}) },
      h('div', { class: 'kd-gh' }, h('div', { class: 'kd-gt' }, h('b', {}, groupTitle(g)), h('span', { 'data-desk-group-meta': '' }, meta)), im ? null : acc, im ? imp : all, im ? null : open),
      itemList(`g:${g.key}`, items, 5, { keys: true }));
  }
  function acceptedFold(list, title) {
    if (!list.length) return null;
    const who = (x) => (x.who === 'policy' ? (x.score !== null && x.score !== undefined ? `your standing policy, score ${pct(x.score)}` : 'your standing policy (auto mode)') : 'the AI (learn step)');
    const row = (x) => {
      const u = h('button', { type: 'button', class: 'btn small', 'data-desk-undo': x.ref, title: 'Take it out again: it waits under To review (or is dropped, for what the learn step took in)' }, 'Undo');
      u.addEventListener('click', async () => { u.disabled = true; try { await api('POST', '/api/knowledge/quick/undo-auto', x.undo); toast(`Undone: ${clip(x.text, 50)}`); done(); } catch (e) { u.disabled = false; failed(e); } });
      const seen = x.seen
        ? (() => { const b = h('button', { type: 'button', class: 'btn small ghost', 'data-desk-unseen': x.ref, title: `Seen by ${x.seen.by} ${ago(x.seen.at)}: mark it not yet seen again` }, 'Undo seen'); b.addEventListener('click', async () => { b.disabled = true; try { await api('POST', '/api/knowledge/quick/seen', { undo: x.ref }); done(); } catch (e) { b.disabled = false; failed(e); } }); return b; })()
        : h('span', { class: 'kd-seen', 'data-desk-not-seen': x.ref }, 'not yet seen');
      return h('li', { 'data-desk-accepted-item': x.ref, 'data-who': x.who || 'ai' }, h('span', { class: 'sp' }, x.text, h('span', { class: 'muted' }, ` · added by ${who(x)}${x.confidence !== null ? ` · the model ${Math.round(x.confidence * 100)}%` : ''} · ${ago(x.at)}`)), seen, u);
    };
    const unseen = list.filter((x) => !x.seen).slice(0, 500);
    const ok = unseen.length ? h('button', { type: 'button', class: 'btn small', 'data-desk-seen-all': String(unseen.length), title: 'You looked at them and they are fine: they leave "not yet seen" (each can be undone)' }, `Seen and fine (${unseen.length})`) : null;
    if (ok) ok.addEventListener('click', async () => { ok.disabled = true; try { const r = await api('POST', '/api/knowledge/quick/seen', { refs: unseen.map((x) => x.ref) }); toast(`${many(r.seen, 'item')} marked seen and fine`); done(); } catch (e) { ok.disabled = false; failed(e); } });
    const f = h('details', { class: 'kd-fold', 'data-desk-accepted': String(list.length), 'data-desk-unseen-n': String(unseen.length), ...(opened.has('accepted') ? { open: '' } : {}) },
      h('summary', {}, `${title} (${list.length}) `, h('span', {}, unseen.length ? `· ${unseen.length} not yet seen · undo any` : '· all seen · undo any')),
      ok ? h('div', { class: 'kd-foldbar' }, ok) : null,
      h('ul', {}, list.slice(0, 200).map(row)));
    f.addEventListener('toggle', () => { if (f.open) opened.add('accepted'); else opened.delete('accepted'); });
    return f;
  }
  /** Discarded automatically (SPEC §5.22.8): each with its reason and Bring back; and the disagreements dop settled, with Undo. */
  const RULE = { duplicate: 'duplicate', contradicted: 'contradicted by a live read', 'low-score': 'low score', 'one-off': 'one-off event' };
  function discardedFold(list, resolved, setting) {
    const live = list.filter((x) => !x.undone), settled = (resolved || []).filter((x) => !x.undone);
    if (!live.length && !settled.length) return null;
    const row = (x) => {
      const b = h('button', { type: 'button', class: 'btn small', 'data-desk-restore': x.ref, title: 'It was knowledge after all: it waits under To review again' }, 'Bring back');
      b.addEventListener('click', async () => { b.disabled = true; try { await api('POST', '/api/knowledge/quick/restore', { decision: x.key }); toast(`Brought back: ${clip(x.text, 50)}`); done(); } catch (e) { b.disabled = false; failed(e); } });
      // "duplicate of F12": the fact it repeats is a link
      const link = x.link ? h('a', { href: rvHref(x.link), 'data-desk-discard-link': x.link }, x.link) : null;
      const why = link && x.why.endsWith(x.link) ? x.why.slice(0, -x.link.length) : `${x.why}${link ? ' ' : ''}`;
      return h('li', { 'data-desk-discarded-item': x.ref, 'data-rule': x.rule }, h('span', { class: 'sp' }, x.text, h('span', { class: 'muted' }, ` · ${why}`, link, ` · ${ago(x.at)}`)), b);
    };
    const srow = (x) => {
      const b = h('button', { type: 'button', class: 'btn small', 'data-desk-unresolve': x.key, title: 'Open the disagreement again, for you to decide' }, 'Undo');
      b.addEventListener('click', async () => { b.disabled = true; try { await api('POST', '/api/knowledge/quick/unresolve', { decision: x.key }); toast('Opened again for you'); done(); } catch (e) { b.disabled = false; failed(e); } });
      return h('li', { 'data-desk-resolved-item': x.key, 'data-action': x.action }, h('span', { class: 'sp' }, x.question, h('span', { class: 'muted' }, ` · ${x.action === 'kept' ? 'kept' : 'corrected'}: ${x.why} · ${ago(x.at)}`)), b);
    };
    const rules = Object.entries(live.reduce((m, x) => ((m[x.rule] = (m[x.rule] || 0) + 1), m), {})).map(([r, n]) => `${n} ${RULE[r] || r}`).join(' · ');
    const f = h('details', { class: 'kd-fold', 'data-desk-discarded': String(live.length), 'data-desk-resolved': String(settled.length), ...(opened.has('discarded') ? { open: '' } : {}) },
      h('summary', {}, `Discarded automatically this week (${live.length}) `, h('span', {}, [rules ? `· ${rules}` : '', settled.length ? ` · ${settled.length} disagreements settled` : '', ' · bring back any'].join(''))),
      setting ? h('p', { class: 'muted small', 'data-desk-discard-setting': setting.on ? 'on' : 'off' }, `Auto-discard is ${setting.on ? 'on' : 'off'}; the low-score line is ${pct(setting.below)}. Change it under Settings → Knowledge.`) : null,
      live.length ? h('ul', {}, live.slice(0, 200).map(row)) : null,
      settled.length ? h('div', {}, h('b', { class: 'small' }, 'Disagreements dop settled (the arbiter and a live read agree)'), h('ul', {}, settled.slice(0, 100).map(srow))) : null);
    f.addEventListener('toggle', () => { if (f.open) opened.add('discarded'); else opened.delete('discarded'); });
    return f;
  }
  let prepared = false, rechecked = false;
  async function view() {
    style();
    const [v, st] = await Promise.all([api('GET', '/api/knowledge/desk'), api('GET', `/api/knowledge/review/stats?days=7&tz=${tz()}`).catch((e) => { if (e.message === 'sign in') throw e; return null; })]);
    // the one number: the list's, everywhere (the tab, the menu, the tile)
    knowledgeCount = v.total; kcAt = Date.now();
    const head = h('div', { class: 'kd-head' }, h('h2', {}, 'To review ', h('span', { class: 'kd-n', 'data-desk-total': String(v.total) }, String(v.total))), autoBox(v, st));
    // ?tasks=a,b (the Inbox's line "N finished tasks left M items to check"): only those tasks' groups, all a click away
    const only = reviewTasks();
    const groups = only ? v.groups.filter((g) => g.kind === 'task' && only.has(g.ref)) : v.groups;
    const shown = only ? v.items.filter((x) => groups.some((g) => g.key === x.group)) : v.items;
    const recN = shown.filter((x) => x.rec).length;
    scoreLine = (v.scored && v.scored.line) || 0.5;
    // Check all N (SPEC §5.22.8): the read-only looks again for every waiting fact; what passes is added with Undo
    const factsN = shown.filter((x) => x.kind === 'fact').length;
    const check = factsN ? h('button', { type: 'button', class: 'btn', 'data-desk-check-all': String(factsN), title: 'dop looks again at every waiting fact (the code host, the live build, the other facts, its settings; read only, no model). What scores at or above the line is added as your answer, with Undo; you are left only with the rest. A fact that grants a right or sets a rule always stays for you.' }, `Check all ${factsN}`) : null;
    if (check) check.addEventListener('click', async () => {
      check.disabled = true; check.textContent = `Checking ${factsN}…`;
      try {
        const r = await api('POST', '/api/knowledge/quick/check-all', {});
        lastUndo = r.batch ? undoBatch(r.batch) : null;
        toast(`Checked ${r.checked}: ${r.added ? `${r.added} added` : 'nothing could be added'} · ${many(r.left, 'item')} left for you`, lastUndo || undefined);
        done();
      } catch (e) { check.disabled = false; check.textContent = `Check all ${factsN}`; failed(e); }
    });
    const scoredSays = v.scored && v.scored.n ? h('span', { class: 'muted small', 'data-desk-scored': `${v.scored.n}/${v.scored.below}/${v.scored.person}` }, ` · ${v.scored.n} scored, ${v.scored.below} below the line ${pct(v.scored.line)}${v.scored.person ? `, ${v.scored.person} only a person decides` : ''}${v.scored.on ? ' · adding at or above it by itself (Settings → Knowledge)' : ''}`) : null;
    const all = recN ? h('button', { type: 'button', class: 'btn pri', 'data-desk-accept-all': String(recN), title: 'Every preselected answer on this page, in one batch (Undo takes it back)' }, `Accept all recommended (${recN})`) : null;
    if (all) all.addEventListener('click', () => acceptRec(all, recOf(shown), 'All recommended'));
    // Confirm all on this page, or matching the filter: every fact with its Yes (held ones stay), one dialog, one Undo
    const yesN = shown.filter(yesOf).length;
    const pageWord = only ? 'matching the filter' : 'on this page';
    const conf = yesN ? h('button', { type: 'button', class: 'btn', 'data-desk-confirm-all': String(yesN), title: `Yes to every fact ${pageWord}, in one go (Undo takes it back for 7 days); held ones stay for you` }, `Confirm all ${pageWord} (${yesN})`) : null;
    if (conf) conf.addEventListener('click', () => confirmDialog(conf, { key: only ? 'filter' : 'page', items: shown, cleanup: 0, title: (n) => `Confirm all ${n} ${pageWord}?`, done: `Confirm all ${pageWord}` }));
    const byGroup = new Map(v.groups.map((g) => [g.key, []]));
    for (const it of v.items) byGroup.get(it.group).push(it);
    const filter = only ? h('div', { class: 'kd-filter', 'data-desk-filter': String(only.size) },
      h('span', { class: 'sp' }, shown.length ? `From ${many(groups.length, 'task')} with only knowledge left: ${many(shown.length, 'item')} to check. Nothing expires; answer each, or accept a task at once.` : 'Nothing from these tasks waits any more.'),
      h('a', { class: 'btn small', href: '#knowledge/review', 'data-desk-show-all': String(v.total) }, `Show all ${v.total}`)) : null;
    const body = v.total
      ? [filter, shown.length ? h('div', { class: 'kd-bar' }, h('span', { 'data-desk-says': '' }, `${shown.length} waiting, by where they came from.${recN ? ' Recommended answers are preselected.' : ''}`, scoredSays), h('span', { class: 'kd-check' }, check, conf, all)) : null,
        confirmedLine(),
        ...groups.map((g) => groupCard(g, byGroup.get(g.key))),
        h('div', { class: 'kd-keys', 'data-desk-keys': '' }, h('kbd', {}, 'j'), ' ', h('kbd', {}, 'k'), ' move · ', h('kbd', {}, '1'), '–', h('kbd', {}, '4'), ' answer · ', h('kbd', {}, 'a'), ' the recommended one · ', h('kbd', {}, 's'), ' skip · ', h('kbd', {}, 'e'), ' edit · ', h('kbd', {}, 'u'), ' undo')]
      : [confirmedLine(), h('div', { class: 'kd-empty', 'data-desk-empty': '' }, h('h3', {}, 'Nothing waits for you.'), h('p', { class: 'muted' }, 'New items come when dop learns something below the threshold, an agent proposes a fact, or the clean-up finds a duplicate.'))];
    // what you press most comes right after the chart; the checks after tasks (to read, at times to decide) below it (owner 2026-12-30)
    shell([knowledgeTabs('review', v.total), reviewModes('list'), head, st ? weekChart(st) : null, ...body, afterSlot({ below: true }),
      v.snoozed ? h('p', { class: 'muted small', 'data-desk-snoozed': String(v.snoozed) }, `${many(v.snoozed, 'item')} skipped for now (back in 7 days).`) : null,
      acceptedFold(v.accepted || [], 'Added automatically this week'), discardedFold(v.discarded || [], v.resolved, v.discard)]);
    bindKeys();
    // before asking (SPEC §5.6.19): dop looks once a visit whether docs, sources or the cluster already answer one;
    // and words the questions in plain words (the model, within the learn budget)
    if (v.wording.on && v.total && !rechecked) {
      rechecked = true;
      api('POST', '/api/knowledge/quick/recheck', {}).then((r) => { if (r && (r.same || r.different) && onReview()) { toast(`dop checked ${many(r.checked, 'fact')} first: ${r.same} the same (not asked)${r.different ? ` · ${r.different} different (a correction to review)` : ''}`); refresh(); } }).catch(() => null);
    }
    if (v.wording.on && v.wording.unworded && !(v.wording.run && v.wording.run.running) && !prepared) { prepared = true; api('POST', '/api/knowledge/quick/prepare', {}).then(() => poll()).catch(() => null); }
    else if (v.wording.run && v.wording.run.running) poll();
  }
  function poll() { setTimeout(() => { if (onReview()) refresh(true); }, 3000); }

  // the keys: j/k (↓/↑) move, 1–4 answer, a the recommended answer, s skip, e edit (Details), u undo
  let keys = null;
  function bindKeys() {
    if (keys) return;
    keys = (e) => {
      if (!onReview()) { document.removeEventListener('keydown', keys); keys = null; return; }
      if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName) || document.activeElement?.isContentEditable) return;
      const rows = [...document.querySelectorAll('main [data-desk-item]')];
      const cur = document.activeElement && document.activeElement.closest ? document.activeElement.closest('[data-desk-item]') : null;
      const i = cur ? rows.indexOf(cur) : -1;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const go = (n) => { const r = rows[Math.max(0, Math.min(rows.length - 1, n))]; if (r) { e.preventDefault(); r.focus(); r.scrollIntoView({ block: 'nearest' }); } };
      if (k === 'j' || k === 'ArrowDown') return go(i + 1);
      if (k === 'k' || k === 'ArrowUp') return go(i < 0 ? 0 : i - 1);
      if (k === 'u') { if (lastUndo) { e.preventDefault(); const f = lastUndo; lastUndo = null; f(); } return; }
      const row = cur || rows[0];
      if (!row) return;
      let b = null;
      if (/^[1-9]$/.test(k)) b = row.querySelectorAll('[data-desk-answer]')[Number(k) - 1];
      else if (k === 'a' || k === 'Enter') b = row.querySelector('[data-desk-answer][aria-pressed=true]');
      else if (k === 's') {
        e.preventDefault();
        const id = row.dataset.deskItem;
        if (id.startsWith('S:')) { toast('A correction is not skipped: keep the decision or correct it'); return; }
        api('POST', '/api/knowledge/quick/answer', { id, answer: 'skip' }).then(() => { toast(`${id}: skipped for 7 days`); done(); }).catch(failed);
        return;
      } else if (k === 'e') { e.preventDefault(); location.hash = rvHref(row.dataset.deskItem); return; }
      if (b) { e.preventDefault(); const next = rows[rows.indexOf(row) + 1]; b.click(); if (next) setTimeout(() => next.isConnected && next.focus(), 0); }
    };
    document.addEventListener('keydown', keys);
  }

  // ---------------------------------------------------------------- E: Inbox → Needs you
  /** The section of a task's card: "Knowledge from this task · N · M recommended", Accept M, the first rows. */
  function knowledgeSection(t) {
    const acc = t.rec ? h('button', { type: 'button', class: 'btn pri small', 'data-desk-task-accept': t.task }, `Accept ${t.rec} recommended`) : null;
    if (acc) acc.addEventListener('click', () => acceptRec(acc, t.recItems, t.task));
    const more = t.more || t.auto ? h('a', { class: 'small', href: taskHref(t.task, 'knowledge'), 'data-desk-task-more': t.task }, [t.more ? `+ ${t.more} more` : '', t.more && t.auto ? ' · ' : '', t.auto ? `${t.auto} accepted by dop automatically` : ''].join('')) : null;
    return h('div', { class: 'kd-kn', 'data-desk-task-kn': t.task, 'data-n': String(t.n) },
      h('div', { class: 'kd-knh' }, h('span', {}, `Knowledge from this task · ${t.n}${t.rec ? ` · ${t.rec} recommended` : ''}`), acc),
      h('div', { class: 'kd-list', role: 'list' }, t.items.map((it) => itemRow(it, { noLead: true }))), more);
  }
  /**
   * Knowledge adds nothing to Needs you's number (owner 2026-12-30, «почему не сразу?»): an answered question leaves at
   * once; what a task taught dop is on that task's card only when the task has another row there, and the rest is the
   * quiet line under the list (leftLine), never a row that looks like an unanswered question.
   */
  function inboxCount(ib) {
    if (!ib.knowledgeDesk) return ib.knowledgeQuick ? 1 : 0;
    return 0;
  }
  /** What the last inboxRows left out of Needs you: the tasks with only knowledge left, and what has no task. */
  let left = null;
  /**
   * Needs you with the knowledge on its tasks (owner 2026-12-29, "E"): the rows of a task with knowledge go into one
   * card with the task's header, its approvals first, then its questions, then the rest, then "Knowledge from this
   * task"; the card stands where its first row stood (Approve above Answer, core's order). A task whose only open thing
   * is knowledge (a done or failed task mostly) and what has no task are not rows (owner 2026-12-30): leftLine.
   */
  function inboxRows(ib, top) {
    style();
    const d = ib.knowledgeDesk;
    left = null;
    if (!d) return top;
    const byTask = new Map(d.tasks.map((t) => [t.task, t]));
    const out = [];
    const cards = new Map();
    const RANK = { approve: 0, answer: 1, other: 2 };
    for (const x of top) {
      const job = x.el.querySelector('[data-job-link]')?.getAttribute('data-job-link') || null;
      const t = job && byTask.get(job);
      if (!t) { out.push(x); continue; }
      let c = cards.get(job);
      if (!c) {
        c = { rows: [], t, x: { ...x, n: 0 } };
        cards.set(job, c);
        out.push(c.x);
      }
      c.rows.push(x);
      c.x.n += x.n;
    }
    for (const [job, c] of cards) {
      c.rows.sort((a, b) => (RANK[a.el.dataset.needGroup] ?? 2) - (RANK[b.el.dataset.needGroup] ?? 2));
      c.x.el = h('div', { class: 'kd-tk', 'data-desk-task': job, 'data-sec': 'task', 'data-n': String(c.x.n), 'data-need-group': c.rows[0].el.dataset.needGroup || 'other', role: 'listitem' },
        h('div', { class: 'kd-tkh' }, h('b', {}, `${job} · ${c.t.title}`), c.t.state ? h('span', { class: 'muted' }, c.t.state) : null, h('a', { class: 'btn small', href: taskHref(job) }, 'Open task')),
        c.rows.map((r) => r.el), knowledgeSection(c.t));
    }
    left = { tasks: d.tasks.filter((t) => !cards.has(t.task)), other: d.other };
    return out;
  }
  const FINISHED = new Set(['Done', 'Failed']);
  /**
   * The one line under Needs you (owner 2026-12-30): "5 finished tasks left 11 items to check · 75 more not from a task
   * → Knowledge review", to To review with those tasks' items (Accept all from this task, or each one); null when
   * nothing is left. Not counted, nothing expires: an item goes when a person answers it (or skips it for 7 days).
   */
  function leftLine() {
    if (!left || (!left.tasks.length && !left.other.n)) return null;
    style();
    const ts = left.tasks;
    const m = ts.reduce((a, t) => a + t.n, 0);
    const fin = ts.filter((t) => FINISHED.has(t.state)).length;
    const who = fin === ts.length ? many(ts.length, 'finished task') : fin ? `${many(ts.length, 'task')} (${fin} finished)` : many(ts.length, 'task');
    const words = ts.length
      ? [h('b', {}, `${who} left ${many(m, 'item')} to check`), left.other.n ? ` · ${left.other.n} more not from a task` : '']
      : [h('b', {}, `${many(left.other.n, 'item')} to check`), ' not from a task'];
    const keys = ts.map((t) => t.task);
    return h('div', { class: 'kd-left', 'data-desk-left': String(m + left.other.n), 'data-desk-left-tasks': keys.join(' '), 'data-sec': 'knowledge-left', 'data-n': '0', role: 'note',
      title: 'Nothing here is an unanswered question: what finished tasks taught dop, to check when you have time. Nothing expires; an item goes when you answer it.' },
      h('span', { class: 'nkind' }, 'Knowledge'), h('span', { class: 'sp' }, words),
      h('a', { class: 'btn small', href: reviewHref(keys), 'data-desk-left-open': '' }, 'Knowledge review →'));
  }

  // ---------------------------------------------------------------- F: the task page's Knowledge tab
  async function taskData(key) {
    return api('GET', `/api/knowledge/desk?task=${encodeURIComponent(key)}`).catch((e) => { if (e.message === 'sign in') throw e; return null; });
  }
  /** Steps · Knowledge (its waiting count) · the tabs of a task page; `cur`: steps or knowledge. */
  function taskTabs(key, cur, n) {
    style();
    const tab = (id, label, badge) => h('a', { role: 'tab', href: taskHref(key, id === 'steps' ? '' : id), 'aria-selected': String(cur === id), 'data-task-tab': id }, label, badge ? h('span', { class: 'kd-n', 'data-task-kn': String(badge) }, String(badge)) : null);
    return h('div', { class: 'kd-tabs', role: 'tablist', 'aria-label': 'Task' }, tab('steps', 'Steps'), tab('knowledge', 'Knowledge', n));
  }
  /** What this task taught dop; what dop accepted from it by itself; the facts it used (the check after it); where it lands. */
  function taskKnowledgeTab(key, kd, learned, after) {
    style();
    const items = kd ? kd.items : [];
    const acc = kd ? kd.accepted : [];
    const rec = recOf(items);
    const all = rec.length ? h('button', { type: 'button', class: 'btn pri', 'data-desk-task-accept': key }, `Accept ${rec.length} recommended`) : null;
    if (all) all.addEventListener('click', () => acceptRec(all, rec, key));
    const total = learned ? learned.items.length : items.length + acc.length;
    const summary = [`${many(total, 'item')}`, acc.length ? `${acc.length} accepted automatically` : '', items.length ? `${items.length} ${items.length === 1 ? 'waits' : 'wait'} for you` : 'nothing waits', rec.length ? `${rec.length} have a recommendation` : ''].filter(Boolean).join(' · ');
    const main = h('div', { class: 'kd-g', 'data-task-taught': String(items.length) },
      h('div', { class: 'kd-gh' }, h('div', { class: 'kd-gt' }, h('b', {}, 'What this task taught dop'), h('span', {}, summary)), all),
      items.length ? itemList(`t:${key}`, items, 8, { keys: false }) : h('p', { class: 'muted', 'data-task-taught-none': '' }, learned && learned.runs.length ? 'Nothing waits: what it found is in the knowledge, or was known already.' : 'The learn step has not read this task yet: it does when the task ends.'),
      acceptedFold(acc, 'Accepted automatically'));
    // the facts it used: the last check after the task (verified, changed)
    const run = after && after.runs && after.runs.find((r) => !r.undone && !r.skipped);
    const facts = run ? run.items.filter((i) => i.fact && (i.verdict === 'verified' || i.verdict === 'outdated' || i.verdict === 'unsure')) : [];
    const fline = (i) => h('p', { 'data-task-used-fact': `F${i.fact}`, 'data-verdict': i.verdict },
      h('span', { class: `kd-pill ${i.verdict === 'verified' ? 'ok' : 'warn'}` }, i.verdict === 'verified' ? 'still true' : i.verdict === 'outdated' ? 'changed' : 'unsure'), ' ',
      i.factText || `F${i.fact}`, i.verdict === 'outdated' && i.href ? [' · ', h('a', { href: i.href }, 'the new wording waits')] : null);
    const used = h('section', { class: 'kd-g', 'data-task-used': run ? String(run.facts) : '0' }, h('b', {}, 'Facts it used'),
      run ? [h('p', { class: 'muted' }, `${many(run.facts, 'fact')} from the tree went into its steps${run.cited ? ` (${run.cited} cited)` : ''}; checked ${ago(run.at)}, after ${run.trigger === 'merge' ? 'the merge' : 'the change'}: ${run.counts.verified} still true, ${run.counts.outdated} changed`),
        facts.slice(0, 12).map(fline), facts.length > 12 ? h('p', { class: 'muted' }, `+ ${facts.length - 12} more below`) : null]
        : h('p', { class: 'muted' }, after && after.state && !after.state.on ? `Not checked: ${after.state.why}.` : 'Not checked yet: dop checks the facts a task used once it changed something, and when its pull request is merged.'));
    const lands = kd && kd.lands.length ? kd.lands : [];
    const where = h('section', { class: 'kd-g', 'data-task-lands': String(lands.length) }, h('b', {}, 'Where it lands in the tree'),
      lands.length ? lands.map((w) => h('p', {}, w)) : h('p', { class: 'muted' }, 'Nowhere yet.'), h('p', {}, h('a', { href: '#knowledge/tree' }, 'Show in Knowledge › Tree')));
    return h('div', { class: 'kd-task', 'data-task-knowledge': key }, h('div', {}, main), h('aside', { class: 'kd-side', 'aria-label': 'What it used and where it lands' }, used, where));
  }

  window.dopDesk = { view, inboxRows, inboxCount, leftLine, taskTabs, taskKnowledgeTab, taskData, itemRow };
})();
