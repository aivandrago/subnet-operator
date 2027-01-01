// dop · the dashboard's shell: the menu, sign-in, the router and what every page shares. index.html loads it last;
// the areas' parts load when their address opens (UI_PARTS below). Served under its content hash, kept by the browser.
'use strict';
// ---------------------------------------------------------------- tiny helpers (data only ever goes in as text)
const $app = document.getElementById('app');
function h(tag, attrs, ...kids) {
  // every list is the page's own (dd), never the browser's: a select becomes a dd(), a datalist field shows ddSuggest
  if (tag === 'select') return ddFromSelect(attrs, kids);
  if (tag === 'input' && attrs && attrs.list) attrs = { ...attrs, 'data-dd-list': attrs.list, list: null };
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids.flat(Infinity)) if (c !== undefined && c !== null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}
/** What `kids` show, as one string: each element's tag and attributes, each text (read from the nodes, never parsed). */
function kidsSig(kids) {
  const one = (n) => {
    if (!(n instanceof Node)) return `"${String(n)}`;
    if (n.nodeType === 3) return `"${n.data}`;
    if (n.nodeType !== 1) return '';
    let x = `<${n.tagName}`;
    for (const at of n.attributes) x += ` ${at.name}=${JSON.stringify(at.value)}`;
    return `${x}>${[...n.childNodes].map(one).join('')}</>`;
  };
  return kids.map(one).join('');
}
/** The same string with the texts of the times ([data-ago] leaves) left out. */
const kidsSigBare = (kids) => kidsSig(kids).replace(/( data-ago="">)"[^<]*/g, '$1');
/**
 * Puts `kids` into `el` in place of what it holds, only when they differ from what it shows now (owner 2026-12-31: the
 * chat list blinked on every event): a redraw with the same data touches nothing, so the nodes, the hover, the focus and
 * the scroll stay; when only the times moved on ("12s ago", a [data-ago] leaf), those texts follow in place. Compared
 * with what is on screen, so anything changed there since (a button disabled) is drawn anew.
 */
function patchKids(el, ...kids) {
  const xs = kids.flat(Infinity).filter((k) => k !== undefined && k !== null && k !== false);
  const have = [...el.childNodes];
  if (kidsSig(have) === kidsSig(xs)) return false;
  if (kidsSigBare(have) === kidsSigBare(xs)) {
    const now = [...el.querySelectorAll('[data-ago]')];
    const next = xs.flatMap((k) => (k instanceof Element ? [...(k.matches('[data-ago]') ? [k] : []), ...k.querySelectorAll('[data-ago]')] : []));
    if (now.length === next.length) { now.forEach((e, i) => { if (e.textContent !== next[i].textContent) e.textContent = next[i].textContent; }); return false; }
  }
  el.replaceChildren(...xs);
  return true;
}
function ico(d, size) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ width: size || 15, height: size || 15, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}
const ICON = { chat: 'M2.5 3h11v8H7l-3 2.5V11H2.5z', usage: 'M3 13V9M8 13V3M13 13V6', inbox: 'M2 9l2-6h8l2 6v4H2zM2 9h3.5l1 2h3l1-2H14', day: 'M2 4h7M5 8h8M3 12h6', improve: 'M13 6A5.5 5.5 0 0 0 3 5.5M3 2.5v3h3M3 10a5.5 5.5 0 0 0 10 .5M13 13.5v-3h-3', fleet: 'M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z', tasks: 'M6 4h8M6 8h8M6 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01', health: 'M1.5 8.5h3l2-5 3 9 2-4h3', services: 'M1.5 8.5h3l2-5 3 9 2-4h3', sources: 'M2.5 2.5a11 11 0 0 1 11 11M2.5 6.5a7 7 0 0 1 7 7M3 13h.01', connections: 'M6.5 9.5l3-3M5 7.5l-1.5 1.5a2.5 2.5 0 0 0 3.5 3.5L8.5 11M11 8.5l1.5-1.5a2.5 2.5 0 0 0-3.5-3.5L7.5 5', settings: 'M2 5h7M12 5h2M2 11h2M7 11h7M9 3.5v3M4.500 9.500v3', ok: 'M3 8.500l3.500 3.500L13 4.500' };
/**
 * Each kind's pictogram (owner 2026-12-25: "pale and old-fashioned, make it modern"; he picked the glass style): dop core a
 * hex nut, SKT sliders, Subnet a small network, Alert a bell, Alertmanager a ringing bell, FinOps a coin, Ward a shield.
 * Drawn on a 24 grid: `t` the shapes filled with a light tint, `l` the lines (stroke 2, round). An unknown kind keeps its
 * two letters.
 */
/** The chat's fold button: a panel with an arrow to the right edge. */
const FOLD_ICON = 'M2.5 2.5h11v11h-11zM10 2.5v11M5 6l2 2-2 2';
/** The chat full width: arrows out to two corners (full width), in from them (back to the column). */
const FULL_ICON = 'M9.5 2.5h4v4M13.5 2.5L9 7M6.5 13.5h-4v-4M2.5 13.5L7 9';
const DOCK_ICON = 'M13.5 2.5L9.5 6.5M9.5 3v3.5H13M2.5 13.5l4-4M3 9.5h3.5V13';
/** The history rail of the full-width chat: fold it to icons (a panel, an arrow left) and open it again; a new question. */
const HIST_FOLD_ICON = 'M2.5 2.5h11v11h-11zM6 2.5v11M11 6L9 8l2 2';
const HIST_OPEN_ICON = 'M2.5 2.5h11v11h-11zM6 2.5v11M9 6l2 2-2 2';
const PLUS_ICON = 'M8 3v10M3 8h10';
/** Counts in digits (owner 2026-12-20: "2 objects", never "two objects"); nothing is "no". */
const num = (n) => (n === 0 ? 'no' : String(n));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const many = (n, one, more) => `${num(n)} ${n === 1 ? one : more || `${one}s`}`;
const usd = (n) => `$${n.toFixed(2)}`;
const lasted = (ms) => { const m = Math.max(0, Math.floor((Date.now() - ms) / 60e3)); return m < 1 ? 'less than a minute' : m < 60 ? `${m} min` : m < 2880 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} days`; };
const ago = (ms) => { const s = Math.round((Date.now() - ms) / 1000); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : s < 86400 ? `${Math.round(s / 3600)}h ago` : `${Math.round(s / 86400)}d ago`; };
// ---------------------------------------------------------------- page blocks (tones and their meaning: the --blk-* tokens in the CSS)
/** A page block: a tinted header with its title (an h2, or text made into one) over its body. */
function blk(name, tone, head, ...body) {
  const title = head instanceof Element ? head : h('h2', {}, head);
  return h('section', { class: 'blk', 'data-blk': name, 'data-tone': tone, style: toneStyle(tone) }, h('div', { class: 'blkh' }, title), h('div', { class: 'blkb' }, body));
}
/** The tone of a block from its title, so one meaning keeps one colour on every page; an h2 may name its own (data-tone). */
const TONES = [[/resolved|healthy|all clear|gains/i, 'green'], [/approv|needs you|asked in/i, 'amber'], [/blocked|error|alert|finding|fail|kill switch|problem|symptom|unmanaged/i, 'rose'],
  [/proposal|improve/i, 'indigo'], [/history|activity|log\b|last |ended|filed|said|comments|answered|today|most expensive|waiting|tokens|event|recent|experiment|running now/i, 'teal']];
const toneFor = (text) => (TONES.find(([re]) => re.test(text)) || [null, 'slate'])[1];
const toneOf = (e) => e.dataset.tone || toneFor(e.textContent);
const toneStyle = (tone) => `--blk:var(--blk-${tone});--blkt:var(--blk-${tone}-t)`;
const blkName = (t) => t.replace(/[(:].*$/s, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'block';
/** Puts every top-level h2 of a page, with what follows it up to the next h2, into a block. */
function blocks(nodes) {
  const out = [];
  let body = null;
  for (const n of [nodes].flat(Infinity)) {
    if (n === undefined || n === null || n === false) continue;
    if (n instanceof Element && n.tagName === 'H2') {
      const s = blk(n.dataset.blk || blkName(n.textContent), toneOf(n), n);
      n.removeAttribute('data-blk'); n.removeAttribute('data-tone');
      if (n.dataset.fold) foldWire(s, n);
      body = s.lastChild; out.push(s);
    }
    else if (body) body.append(n instanceof Node ? n : String(n));
    else out.push(n);
  }
  return out;
}
let toastT;
function toast(msg, undo) {
  const t = document.getElementById('toast');
  t.replaceChildren(msg, undo ? h('button', { onclick: () => { t.classList.remove('on'); undo(); } }, 'Undo') : '');
  t.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), undo ? 8000 : 2600);
}

// this profile's part of the server: /w/<name>/ , or the first profile at /
const BASE = (/^\/w\/[a-z0-9-]+/.exec(location.pathname) || [''])[0];
/** What the page says when the server does not answer (a deploy restarts it, the proxy answers 502/503/504 meanwhile). */
const DOWN_TEXT = 'dop is restarting or unreachable — try again in a moment';
/** A proxy's 502/503/504 (dop's own errors carry a JSON `error`: those are answers, not an outage). */
const gatewayDown = (status, j) => (status === 502 || status === 503 || status === 504) && !(j && j.error);
/** Waits between tries of an idempotent call while the server is down: about 15 s in all. Tests may shorten it. */
const RETRY_MS = (window.__dopRetryMs || [1000, 2000, 4000, 8000]);
/** Callbacks of views that failed while the server was down; run once when the event stream connects again. */
const whenBackFns = new Set();
/** `fn` runs once when the server is back: on the next event stream connect, or in 5 s if the stream never dropped. */
function whenBack(fn) {
  whenBackFns.add(fn);
  if (evOpen) setTimeout(() => { if (whenBackFns.delete(fn)) fn(); }, 5000);
}
function serverBack() { const fns = [...whenBackFns]; whenBackFns.clear(); for (const fn of fns) { try { fn(); } catch { /* the next connect */ } } }
/**
 * One call to the server. A GET, or a call marked `{ retry: true }` (idempotent: a draft, a preview), that gets a
 * proxy's 502/503/504 or no answer at all is tried again after 1, 2, 4 and 8 s; a change (create, approve) is never
 * sent twice. Still down: the error says so in plain words (`e.down`), never a bare status code.
 */
/** When the menu's Knowledge count was read (loadKnowledgeCount), and a number that grows with every change since. */
let kcAt = 0, kcGen = 0;
/** The Knowledge count is read again next time (a change by this page, a knowledge event). */
function kcStale() { kcAt = 0; kcGen++; }
async function api(method, path, body, o) {
  if (method !== 'GET') { if (typeof rvDrop === 'function') rvDrop(); kcStale(); inFlight.clear(); tabKept.clear(); prodAt = 0; } // the review desk and the menu's count load again after any change
  const again = method === 'GET' || !!(o && o.retry);
  for (let i = 0; ; i++) {
    let r = null, j = null, cut = false;
    try { r = await answerOf(method, path, body); }
    catch { r = null; } // no answer: the server or the network is away
    if (r) {
      // an answer of 2xx that is not whole JSON was cut on its way (the proxy lost the connection mid-body; owner
      // report 2026-12-26 "Cannot set properties of null"): never handed on as null, tried again as a lost answer
      if (r.text === undefined) cut = true;
      else if (r.text === '') cut = r.status === 200; // core answers 200 with a body; 202/204 may be empty
      else { try { j = JSON.parse(r.text); } catch { cut = r.ok; } }
    }
    if (r && !cut && !gatewayDown(r.status, j)) {
      if (r.status === 401) { showLogin(); throw new Error('sign in'); }
      // a 413 that is not core's JSON came from a proxy in front of dop (its body size limit), before dop saw the request
      if (!r.ok) { const e = new Error(j && j.error ? j.error : r.status === 413 ? 'The server in front of dop refused this as too large (HTTP 413) before it reached dop' : `The server answered ${r.status}${r.statusText ? ` ${r.statusText}` : ''}`); e.status = r.status; e.body = j; e.proxy = r.status === 413 && !(j && j.error); throw e; }
      return j;
    }
    if (!again || i >= RETRY_MS.length) {
      const e = new Error(!cut ? DOWN_TEXT : method === 'GET' ? CUT_TEXT : 'The answer to this change did not arrive whole: reload the page to see whether it went through');
      e.status = r ? r.status : 0; e.down = !cut; e.cut = cut; throw e;
    }
    await new Promise((ok) => setTimeout(ok, RETRY_MS[i]));
  }
}
const tabKept = new Map();
let tabOwed = false;
/** What a page says when the server's answers keep arriving cut (not whole JSON) after the tries. */
const CUT_TEXT = 'The server\'s answer did not arrive whole — try again in a moment';
/**
 * One request and its whole body as text (`text` undefined: the body was cut). The same GET asked again while one is
 * on its way (the menu's counts and the page ask for the same list) shares it; every caller parses its own copy. A
 * change (any other method) ends the sharing: a GET asked after it goes out anew.
 */
const inFlight = new Map();
function answerOf(method, path, body) {
  const go = async () => {
    const r = await fetch(BASE + path, { method, credentials: 'same-origin', headers: { ...(method !== 'GET' ? { 'X-DOP': '1', 'Content-Type': 'application/json' } : {}) }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    let text;
    try { text = await r.text(); } catch { text = undefined; }
    return { status: r.status, statusText: r.statusText, ok: r.ok, text };
  };
  if (method !== 'GET') return go();
  let p = inFlight.get(path);
  if (!p) { const q = go().finally(() => { if (inFlight.get(path) === q) inFlight.delete(path); }); inFlight.set(path, q); p = q; }
  return p;
}
/** An error that names Settings → Budgets with its address (a day budget is spent): that part is a link there. */
function budgetErr(el, msg) {
  const m = /^(.*?)Settings → Budgets \((#settings\/budgets[^)]*)\)(.*)$/s.exec(String(msg || ''));
  if (!m) { el.textContent = msg; return; }
  el.replaceChildren(m[1], h('a', { href: m[2], 'data-budget-err-link': '' }, 'Settings → Budgets'), m[3]);
}
async function act(btn, fn, done, o) {
  btn.disabled = true;
  const t0 = Date.now();
  // `o.redraw === false`: it changed nothing on the server (a download), so the page is not drawn again under the hands
  try { await fn(); if (done) toast(done); if (!o || o.redraw !== false) refresh(undefined, t0); } catch (e) { failed(e); } finally { btn.disabled = false; }
}
/**
 * An action that did not go through: a change that is already waiting for approval (409 with `pending`, the
 * proposal) opens that proposal to approve or reject right there; anything else is a toast with the message.
 */
function failed(e) {
  if (isClaudeError(e)) claudeKnown = null; // the banners ask again
  if (e && e.body && e.body.pending && typeof e.body.pending.id === 'number') pendingDialog(e.body.pending);
  else toast(e instanceof TypeError && /^(Failed to fetch|NetworkError|Load failed)/.test(e.message) ? DOWN_TEXT : e.message); // a raw fetch with no answer
}

// ---------------------------------------------------------------- Claude of this profile (owner 2026-12-31)
/**
 * Each profile connects its own Claude; none is shared across profiles. Without one, a model call never ends in a bare
 * "internal error": core answers 409 `claude-not-connected` with the link, and the pages that need the model (Knowledge
 * import, the Chat) show this line before anything is asked. GET /api/claude: { state: connected | none | refused, … }.
 */
const CLAUDE_LINK = '#connections/add/other/claude';
const isClaudeError = (e) => !!(e && e.body && e.body.code === 'claude-not-connected');
let claudeKnown = null;
/** This profile's Claude state, read at most every 30 s (null: an older core, or not known). */
async function claudeState() {
  if (claudeKnown && Date.now() - claudeKnown.at < 30_000) return claudeKnown.v;
  let v = null;
  try { v = await api('GET', '/api/claude'); } catch (e) { if (e.message === 'sign in') throw e; v = null; }
  claudeKnown = { at: Date.now(), v };
  return v;
}
/** "Claude is not connected in this profile → Connect": null while Claude can sign in (or nothing is known). */
function claudeBanner(c, where) {
  if (!c || (c.state !== 'none' && c.state !== 'refused')) return null;
  const refused = c.state === 'refused';
  return h('div', { class: 'fix', role: 'note', 'data-claude-banner': where || '', 'data-claude-state': c.state },
    h('b', {}, refused ? 'Claude refused the sign-in of this profile' : 'Claude is not connected in this profile'),
    refused && c.why ? h('span', { class: 'muted small' }, ` — ${c.why}`) : null, ' ',
    h('a', { class: 'btn small pri', href: c.link || CLAUDE_LINK, 'data-claude-connect': '' }, refused ? 'Connect again →' : 'Connect Claude →'),
    h('div', { class: 'muted small' }, 'Each profile uses its own Claude (an API key or your subscription token); no other profile\'s is used here. Until then nothing in this profile asks the model.'));
}
/** A slot that fills itself with the banner once the state is read. */
function claudeSlot(where) {
  const el = h('div', { 'data-claude-slot': where });
  claudeState().then((c) => { const b = claudeBanner(c, where); if (b) el.replaceChildren(b); }, () => {});
  return el;
}

/**
 * Solo owner mode (DOP_SOLO_OWNER, one person in the profile): the owner approves their own change, never by the
 * usual Approve. One explicit button "Approve my own change" (owner 2026-12-25: nothing to type; signed in with the
 * code, the browser stays signed in 30 days); `send()` posts { solo: true }. The audit records a self-approval.
 */
const soloYou = () => !!(me && me.solo && me.solo.you);
/**
 * The two-person rule (Policy approvals.twoPerson, DOP_TWO_PERSON): off means any person signed in with a code approves
 * any change, their own too. `anyoneYou`: it is off and this is such a person; agents and tokens never are.
 */
const twoPersonOff = () => !!(me && me.approvals && me.approvals.twoPerson === false);
const anyoneYou = () => !!(me && me.approvals && me.approvals.you);
/** Signed in with a token while this name signs in with a code too (two-person rule off): the code makes them the person. */
const stepUpYou = () => !!(me && me.approvals && me.approvals.stepUp);
const selfNote = () => h('div', { class: 'row muted small', 'data-self-note': '' }, 'You approve your own W1 change (two-person rule is off).');
/**
 * Approve and Reject in one row; the reason box comes only after Reject is pressed (a reject still needs a comment):
 * the box, a second Reject that stays off until there is text, and Cancel. Escape cancels, Enter sends.
 * `ok` may be null when only a reject is possible.
 */
function decideRow(ok, reject, done, label) {
  const row = h('div', { class: 'row', 'data-decide': '' });
  const no = h('button', { class: 'btn bad', 'data-reject': '' }, 'Reject');
  const first = [ok, no].filter(Boolean);
  no.addEventListener('click', () => {
    const why = h('input', { type: 'text', placeholder: 'why (needed)', 'aria-label': `why reject ${label}`, 'data-reject-why': '' });
    const send = h('button', { class: 'btn bad', disabled: '', 'data-reject-confirm': '' }, 'Reject');
    const back = h('button', { class: 'btn', 'data-reject-cancel': '' }, 'Cancel');
    why.addEventListener('input', () => { send.disabled = !why.value.trim(); });
    why.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !send.disabled) send.click(); else if (e.key === 'Escape') back.click(); });
    // sent: the box goes first, so the redraw after it is not held back by an open box
    send.addEventListener('click', () => act(send, async () => { await reject(why.value.trim()); row.replaceChildren(...first); }, done));
    back.addEventListener('click', () => { row.replaceChildren(...first); no.focus(); });
    row.replaceChildren(why, send, back);
    why.focus();
  });
  row.append(...first);
  return row;
}
/** How long an item waits, small at the end of its header. */
const waitedFor = (since) => h('span', { class: 'waited', 'data-waiting': '', title: `waiting ${lasted(since)}` }, `waiting ${lasted(since)}`);
const SOLO_NOTE = 'This is your own change. You are the only person in this profile (solo owner), so you approve it yourself; the audit records a self-approval.';
function soloApprove(name, send, done) {
  const go = h('button', { class: 'btn pri', 'data-solo-btn': name, title: SOLO_NOTE }, 'Approve my own change');
  go.addEventListener('click', () => act(go, () => send(), done));
  // a row of Needs you takes the button ([data-solo-approve]) into its header; the note stays on the card
  return h('div', { 'data-solo-wrap': name }, h('div', { class: 'row', 'data-solo-approve': name }, go), h('div', { class: 'muted small solo-note', 'data-solo-note': '' }, SOLO_NOTE));
}

/**
 * A settings change that waits for approval (a W1 proposal, GET /api/config/proposals): what it is, who asked and
 * when, why, the diff, and what this person may do with it: Approve and Reject (Reject asks for a comment), the solo
 * owner's self-approval, or "waiting for a second person" for its author. One card for the Inbox, the resource page,
 * Sources and the dialog that opens when a save hits it. `o.done` runs after a decision; `o.inbox` adds "Open in Inbox".
 */
function proposalBox(p, o = {}) {
  const mine = !!(me && p.by === me.name);
  // older cores send no mayApprove: then the author waits, anyone else may (the server checks it anyway)
  const may = p.mayApprove !== undefined ? p.mayApprove : !mine || p.anyone;
  const label = `${p.kind}/${p.name}`;
  const after = async (f) => { await f(); if (o.done) o.done(); };
  const ok = may ? h('button', { class: 'btn pri', 'data-proposal-approve': String(p.id) }, 'Approve') : null;
  if (ok) ok.addEventListener('click', () => act(ok, () => after(() => api('POST', `/api/settings/proposals/${p.id}/approve`, {})), `${label} is in force`));
  const reject = (comment) => after(() => api('POST', `/api/settings/proposals/${p.id}/reject`, { comment }));
  const stepUp = !may && stepUpYou() ? stepUpBox('Sign in and approve', () => after(() => api('POST', `/api/settings/proposals/${p.id}/approve`, {})), `${label} is in force`) : null;
  const action = stepUp ? h('div', {}, decideRow(null, reject, 'proposal rejected', label), stepUp)
    : mine && !may
    ? (soloYou() ? soloApprove(p.name, (confirm) => after(() => api('POST', `/api/settings/proposals/${p.id}/approve`, { solo: true, confirm })), `${label} is in force (self-approved, solo owner)`)
      : h('div', { class: 'row muted', 'data-proposal-own': '' }, 'Waiting for a second person: you cannot approve your own change.'))
    : h('div', {}, !may ? h('div', { class: 'row muted', 'data-proposal-not-yours': '' }, 'You may not approve this change: an approver of W1 changes does.') : null,
      decideRow(ok, reject, 'proposal rejected', label));
  return h('div', { class: 'card pbox', 'data-proposal': String(p.id), ...(p.anyone ? { 'data-anyone': '' } : {}) },
    h('div', { class: 'hd' }, h('span', { class: 'pill you', 'data-waiting-approval': '' }, 'Waiting for approval'),
      h('a', { class: 'key', href: cfgHref(p) }, label), h('span', { class: 'pill' }, `#${p.id} · ${p.anyone ? 'anyone' : 'W1'} · v${p.version}`), p.at ? waitedFor(p.at) : null),
    h('div', { class: 'muted', 'data-proposal-by': p.by }, `${p.isNew ? `New ${p.kind}, proposed` : 'Proposed'} by ${p.by}, ${ago(p.at)}${p.why ? `: ${p.why}` : ''}`),
    p.because && p.because.length ? h('div', { class: 'muted' }, `${twoPersonOff() ? 'W1' : 'Needs a second person'}: ${p.because.join('; ')}`) : null,
    p.anyone && !twoPersonOff() ? h('div', { class: 'muted' }, 'Proposed under older rules: it no longer needs a second person, anyone signed in applies it, you too.') : null,
    mine && may && p.because && p.because.length ? selfNote() : null,
    p.changes && p.changes.length ? h('div', { class: 'fix' }, p.changes.join(' · ')) : null,
    p.bundle && p.bundle.length ? h('div', { class: 'fix', 'data-proposal-bundle': String(p.bundle.length) }, 'One approval makes all of it: ', p.bundle.map((m) => `${m.isNew ? 'new ' : ''}${m.kind}/${m.name}`).join(', '), ` and ${label}`) : null,
    p.diff && o.diff !== false ? diffView(p.diff) : null,
    p.bundle && p.bundle.length && o.diff !== false ? h('details', { 'data-proposal-bundle-diff': '' }, h('summary', { class: 'small' }, 'The other parts, line by line'), p.bundle.map((m) => [h('div', { class: 'small muted' }, `${m.kind}/${m.name}`), diffView(m.diff)])) : null,
    action,
    o.inbox ? h('div', { class: 'row small' }, h('a', { href: '#inbox/config', 'data-open-inbox': '' }, 'Open in Inbox')) : null);
}
/** A save or a Connect that hit a change already waiting for approval: that change, to decide on the spot. */
function pendingDialog(p) {
  const old = document.querySelector('dialog[data-pending-dialog]');
  if (old) old.close();
  const close = h('button', { class: 'btn', 'data-pending-close': '' }, 'Close');
  const d = h('dialog', { class: 'killdlg pendlg', 'data-pending-dialog': String(p.id), 'aria-labelledby': 'pendttl' },
    h('h2', { id: 'pendttl' }, 'This change is already waiting for approval'),
    h('p', {}, `#${p.id}, by ${p.by}, ${ago(p.at)}. Nothing new is saved until it is decided.`),
    proposalBox(p, { inbox: true, done: () => d.close() }),
    h('div', { class: 'row' }, close));
  close.addEventListener('click', () => d.close());
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  (d.querySelector('[data-proposal-approve]') || close).focus();
}

// ---------------------------------------------------------------- dropdown: one for the whole page instead of the native <select>
/**
 * dd({ value, options, onChange, placeholder, search, ariaLabel, attrs, minWidth }) → the host element.
 * An option is { value, label, hint?, group?, badge?, disabled? } (or [value, label], or a plain string): the hint is a
 * second muted line, a change of group starts a header, the badge a short mono prefix (a task key).
 * The host acts like a <select> for the code around it: .value (get/set, no event on set), .disabled, .focus(), and a
 * bubbling `change` event when a person picks (attrs.onchange and onChange both hear it). A search box comes by itself
 * with more than 8 options. Keyboard as a select-only combobox (WAI-ARIA APG): Down/Up/Enter/Space/Alt+Down open,
 * Up/Down/Home/End/PageUp/PageDown move, Enter picks, Escape and Tab close, letters jump (typeahead).
 * The list sits on <body> (position: fixed, so tables and cards never clip it), flips up when there is no room below
 * and is a sheet at the bottom on a narrow screen; a click outside, a scroll of the page or the host leaving the page closes it.
 */
let ddSeq = 0;
let ddOpen = null;
const ddChevron = () => ico('M4 6l4 4 4-4', 14);
const ddNorm = (o) => (Array.isArray(o) ? { value: String(o[0]), label: String(o[1] ?? o[0]) }
  : o && typeof o === 'object' ? { ...o, value: String(o.value ?? ''), label: String(o.label ?? o.value ?? '') } : { value: String(o), label: String(o) });
function dd(o) {
  const id = `dd${++ddSeq}`;
  const opts = (o.options || []).filter((x) => x !== null && x !== undefined && x !== false).map(ddNorm);
  const has = (v) => opts.some((x) => x.value === v);
  // several values (o.multiple): chips in the button, the list stays open and each pick turns one on or off
  const multi = !!o.multiple;
  const asList = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : String(v).split(',')).map((x) => String(x).trim()).filter(Boolean);
  const vals = multi ? asList(o.value).filter(has) : null;
  const want = o.value === undefined || o.value === null ? undefined : String(o.value);
  let val = multi ? '' : want !== undefined && has(want) ? want : o.placeholder !== undefined || !opts.length ? (want ?? '') : opts[0].value;
  const isSel = (v) => (multi ? vals.includes(v) : v === val);
  const valueOf = () => (multi ? opts.filter((x) => vals.includes(x.value)).map((x) => x.value).join(',') : val);
  const searchable = o.search ?? opts.length > 8;
  const shown = h('span', { class: 'dd-v' });
  const btn = h('button', { type: 'button', class: 'dd-btn', role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': `${id}-list`, 'aria-label': o.ariaLabel, title: o.title }, shown, ddChevron());
  const hidden = h('input', { type: 'hidden', name: o.name });
  const host = h('span', { ...(o.attrs || {}), class: `dd${multi ? ' multi' : ''}${o.attrs && o.attrs.class ? ` ${o.attrs.class}` : ''}`, 'data-dd': id }, btn, hidden);
  const paint = () => {
    if (multi) {
      const xs = opts.filter((y) => vals.includes(y.value));
      shown.classList.toggle('ph', !xs.length);
      shown.replaceChildren(...(xs.length ? xs.map((x) => h('span', { class: 'dd-chip', 'data-dd-chip': x.value }, x.label)) : [o.placeholder || 'None']));
      btn.title = xs.map((x) => x.label).join(', ');
      hidden.value = valueOf();
      return;
    }
    const x = opts.find((y) => y.value === val);
    shown.classList.toggle('ph', !x);
    shown.replaceChildren(...(x ? [x.badge ? h('span', { class: 'dd-b' }, x.badge) : null, x.label].filter(Boolean) : [o.placeholder || '']));
    btn.title = o.title || (x ? `${x.badge ? `${x.badge} ` : ''}${x.label}` : '');
    hidden.value = val;
  };
  paint();
  Object.defineProperty(host, 'value', { get: valueOf, set: (v) => {
    if (multi) { vals.splice(0, vals.length, ...asList(v).filter(has)); } else { const s = v === undefined || v === null ? '' : String(v); val = has(s) ? s : ''; }
    paint(); if (pop) draw();
  } });
  // the picked values as a list (one or none without `multiple`)
  Object.defineProperty(host, 'values', { get: () => (multi ? asList(valueOf()) : val === '' ? [] : [val]), set: (v) => { host.value = multi ? asList(v) : asList(v)[0] ?? ''; } });
  Object.defineProperty(host, 'disabled', { get: () => btn.disabled, set: (b) => { btn.disabled = !!b; if (b) close(false); } });
  // what it was drawn with: a redraw (handsOn) moves over only a value the person changed
  host.defaultValue = valueOf();
  host.has = has;
  host.focus = (fo) => btn.focus(fo);
  // options that grow while the page lives (a worker's steps): the value stays when it is still there
  host.setOptions = (list) => {
    opts.splice(0, opts.length, ...list.filter((x) => x !== null && x !== undefined && x !== false).map(ddNorm));
    if (multi) vals.splice(0, vals.length, ...vals.filter(has));
    else if (!has(val)) val = o.placeholder !== undefined || !opts.length ? '' : opts[0].value;
    paint(); if (pop) draw();
  };

  let pop = null, list = null, sbox = null, scrim = null, els = [], vis = [], act = -1, q = '', ta = '', taT = 0, raf = 0, last = '';
  // on a touch screen the search box is not focused by itself: the keyboard would cover the sheet and scroll the page
  const touch = () => matchMedia('(pointer: coarse)').matches;
  const owner = () => (sbox && !touch() ? sbox : btn);
  const setActive = (i, scroll) => {
    if (!els.length) { act = -1; owner().removeAttribute('aria-activedescendant'); return; }
    act = Math.max(0, Math.min(els.length - 1, i));
    els.forEach((e, k) => e.classList.toggle('act', k === act));
    owner().setAttribute('aria-activedescendant', els[act].id);
    if (scroll) {
      const e = els[act], top = e.offsetTop, bottom = top + e.offsetHeight;
      const head = e.parentElement && e.parentElement.getAttribute('role') === 'group' ? e.parentElement.firstChild.offsetHeight : 0;
      if (top - head < list.scrollTop) list.scrollTop = top - head - 4;
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 4;
    }
  };
  const step = (from, d) => { let i = from; for (let n = 0; n < els.length; n++) { i += d; if (i < 0 || i >= els.length) return from; if (!vis[i].disabled) return i; } return from; };
  function draw() {
    // with several values the list stays open after a pick: the keyboard stays on the same option
    const was = multi && act >= 0 && vis[act] ? vis[act].value : null;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    vis = opts.filter((x) => !words.length || words.every((w) => `${x.badge || ''} ${x.label} ${x.hint || ''} ${x.value}`.toLowerCase().includes(w)));
    const kids = [];
    let group, box = null;
    els = vis.map((x) => {
      const e = h('div', { role: 'option', id: `${id}-o${opts.indexOf(x)}`, class: 'dd-o', 'aria-selected': String(isSel(x.value)), 'aria-disabled': x.disabled ? 'true' : null, 'data-value': x.value },
        h('span', { class: 'dd-l' }, x.badge ? h('span', { class: 'dd-b' }, x.badge) : null, x.label), x.hint ? h('span', { class: 'dd-h' }, x.hint) : null);
      e.addEventListener('pointerdown', (ev) => ev.preventDefault());
      e.addEventListener('click', () => { if (!x.disabled) choose(x.value); });
      e.addEventListener('pointermove', () => { const k = els.indexOf(e); if (k !== act && !x.disabled) setActive(k, false); });
      if (x.group !== undefined && x.group !== group) {
        group = x.group;
        const gid = `${id}-g${kids.length}`;
        // a group may carry a small icon (the host of a list of repositories): x.groupIcon makes it, the label stays text
        box = h('div', { role: 'group', 'aria-labelledby': gid }, h('div', { class: 'dd-g', id: gid }, x.groupIcon ? x.groupIcon() : null, group));
        kids.push(box);
      } else if (x.group === undefined) box = null;
      (box ? box.append(e) : kids.push(e));
      return e;
    });
    if (!vis.length) kids.push(h('div', { class: 'dd-none', 'data-dd-none': '' }, 'Nothing matches'));
    const keep = was === null ? -1 : vis.findIndex((x) => x.value === was);
    list.replaceChildren(...kids);
    const cur = vis.findIndex((x) => isSel(x.value));
    setActive(keep >= 0 ? keep : cur >= 0 && !words.length ? cur : step(-1, 1), keep < 0);
  }
  function place() {
    if (!pop) return;
    const narrow = innerWidth <= 600;
    pop.classList.toggle('sheet', narrow);
    if (narrow) { for (const k of ['left', 'top', 'bottom', 'width', 'maxHeight']) pop.style[k] = ''; if (!scrim) { scrim = h('div', { class: 'dd-scrim', 'aria-hidden': 'true' }); pop.before(scrim); } return; }
    if (scrim) { scrim.remove(); scrim = null; }
    const r = btn.getBoundingClientRect();
    const w = Math.min(Math.max(r.width, o.minWidth || 220), 560, innerWidth - 16);
    const below = innerHeight - r.bottom - 10, above = r.top - 10;
    const need = Math.min(pop.scrollHeight, 380);
    const up = below < need && above > below;
    pop.classList.toggle('up', up);
    pop.style.width = `${w}px`;
    pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
    pop.style.maxHeight = `${Math.max(140, Math.min(380, up ? above : below))}px`;
    if (up) { pop.style.top = ''; pop.style.bottom = `${innerHeight - r.top + 4}px`; } else { pop.style.bottom = ''; pop.style.top = `${r.bottom + 4}px`; }
  }
  const watch = () => {
    if (!pop) return;
    if (!host.isConnected || btn.disabled) { close(false); return; }
    const r = btn.getBoundingClientRect(), k = `${r.left}|${r.top}|${r.width}|${innerWidth}|${innerHeight}`;
    if (k !== last) { last = k; place(); }
    raf = requestAnimationFrame(watch);
  };
  const outside = (e) => { if (pop && !pop.contains(e.target) && !btn.contains(e.target)) close(false); };
  // scroll events come a frame late: one from before it opened (a scroll to the button) must not close it, so only a real move counts
  let at0 = 0;
  const onScroll = (e) => { if (pop && !pop.contains(e.target) && Math.abs(btn.getBoundingClientRect().top - at0) > 2) close(false); };
  function open(typed, at) {
    if (btn.disabled || pop) return;
    if (ddOpen) ddOpen();
    q = typed && searchable ? typed : '';
    list = h('div', { class: 'dd-list', role: 'listbox', id: `${id}-list`, 'aria-label': o.ariaLabel || null, 'aria-multiselectable': multi ? 'true' : null, tabindex: '-1' });
    sbox = searchable ? h('input', { type: 'text', role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'true', 'aria-controls': `${id}-list`, 'aria-label': `Filter${o.ariaLabel ? ` ${o.ariaLabel.toLowerCase()}` : ''}`, placeholder: 'Type to filter', autocomplete: 'off', spellcheck: 'false', 'data-dd-search': '' }) : null;
    pop = h('div', { class: 'dd-pop', id: `${id}-pop`, 'data-dd-pop': id }, sbox ? h('div', { class: 'dd-s' }, ico('M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM14 14l-3.5-3.5', 14), sbox) : null, list);
    if (!btn.getAttribute('aria-label') && !o.ariaLabel) { const l = host.closest('label'); if (l) list.setAttribute('aria-label', l.firstChild && l.firstChild.nodeType === 3 ? l.firstChild.textContent.trim() : 'Options'); }
    // inside an open modal dialog the list goes into the dialog (the top layer would cover it on <body>)
    (host.closest('dialog[open]') || document.body).append(pop);
    btn.setAttribute('aria-expanded', 'true');
    if (sbox) { sbox.value = q; sbox.addEventListener('input', () => { q = sbox.value; draw(); }); sbox.addEventListener('keydown', keys); }
    draw();
    if (at === 'first') setActive(step(-1, 1), true);
    if (at === 'last') setActive(step(els.length, -1), true);
    last = ''; place();
    at0 = btn.getBoundingClientRect().top;
    if (sbox && !touch()) sbox.focus({ preventScroll: true });
    if (typed && !searchable) typeahead(typed);
    ddOpen = () => close(false);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('scroll', onScroll, true);
    raf = requestAnimationFrame(watch);
  }
  function close(focus) {
    if (!pop) return;
    const back = focus || (sbox && document.activeElement === sbox);
    cancelAnimationFrame(raf);
    pop.remove();
    // the dimmed layer stays (clear) for the click that closed it, so that click does not land on the page under it
    if (scrim) { const sc = scrim; sc.style.background = 'transparent'; sc.addEventListener('click', () => sc.remove()); setTimeout(() => sc.remove(), 400); }
    pop = list = sbox = scrim = null; els = []; vis = []; act = -1;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('scroll', onScroll, true);
    btn.setAttribute('aria-expanded', 'false');
    btn.removeAttribute('aria-activedescendant');
    if (ddOpen) ddOpen = null;
    if (back && host.isConnected) btn.focus({ preventScroll: true });
  }
  function choose(v) {
    if (multi) {
      const i = vals.indexOf(v);
      if (i >= 0) vals.splice(i, 1); else vals.push(v);
      paint(); if (pop) draw();
      host.dispatchEvent(new Event('change', { bubbles: true }));
      if (o.onChange) o.onChange(host.values);
      return;
    }
    close(true);
    if (v === val) return;
    val = v; paint();
    host.dispatchEvent(new Event('change', { bubbles: true }));
    if (o.onChange) o.onChange(v);
  }
  function typeahead(ch) {
    clearTimeout(taT);
    ta += ch.toLowerCase();
    taT = setTimeout(() => { ta = ''; }, 600);
    const same = ta.length > 1 && [...ta].every((c) => c === ta[0]);
    const key = same ? ta[0] : ta;
    const from = same || ta.length === 1 ? act + 1 : Math.max(act, 0);
    for (let n = 0; n < els.length; n++) {
      const i = (from + n) % els.length, x = vis[i];
      if (!x.disabled && (x.label.toLowerCase().startsWith(key) || (x.badge || '').toLowerCase().startsWith(key))) { setActive(i, true); return; }
    }
  }
  function keys(e) {
    const k = e.key;
    if (!pop) {
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') { e.preventDefault(); open(); return; }
      if (k === 'Home' || k === 'End') { e.preventDefault(); open('', k === 'Home' ? 'first' : 'last'); return; }
      if (multi && (k === 'Backspace' || k === 'Delete') && vals.length) { e.preventDefault(); const last = opts.filter((x) => vals.includes(x.value)).pop(); choose(last.value); return; }
      if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && k !== ' ') { e.preventDefault(); open(k); }
      return;
    }
    const inSearch = e.target === sbox;
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); if (e.altKey && k === 'ArrowUp') { if (act >= 0) choose(vis[act].value); return; } setActive(step(act, k === 'ArrowDown' ? 1 : -1), true); }
    else if ((k === 'Home' || k === 'End') && (!inSearch || !q)) { e.preventDefault(); setActive(k === 'Home' ? step(-1, 1) : step(els.length, -1), true); }
    else if (k === 'PageDown' || k === 'PageUp') { e.preventDefault(); setActive(act + (k === 'PageDown' ? 10 : -10), true); }
    else if (k === 'Enter' || (k === ' ' && !inSearch && !ta)) { e.preventDefault(); if (act >= 0 && !vis[act].disabled) choose(vis[act].value); else if (!els.length) return; }
    else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (k === 'Tab') close(true);
    else if (!inSearch && k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); typeahead(k); }
  }
  btn.addEventListener('keydown', keys);
  // a click on the text of a <label> around it reaches the button too: that one only focuses, like a label of a select
  let down = false;
  btn.addEventListener('pointerdown', () => { down = true; });
  btn.addEventListener('click', (e) => { const mine = down || e.detail === 0; down = false; if (!mine) { btn.focus(); return; } if (pop) close(true); else open(); });
  return host;
}

/**
 * h('select', attrs, options…) draws a dd() (owner 2026-12-27: no list the browser draws itself, anywhere): the
 * <option>s and <optgroup>s become its options (value, text, selected, disabled, data-hint; an optgroup's label the
 * group), aria-label its label, `title` the button's tip, `name` the hidden field a form sends, `multiple` chips and
 * several values; the other attributes (data-*, class, style) stay on the host and on* handlers hear its change.
 */
function ddFromSelect(attrs, kids) {
  const a = { ...(attrs || {}) };
  const take = (k) => { const v = a[k]; delete a[k]; return v === undefined || v === null || v === false ? undefined : v; };
  const ariaLabel = take('aria-label'), name = take('name'), title = take('title'), disabled = take('disabled') !== undefined, multiple = take('multiple') !== undefined;
  take('size'); take('required');
  const options = [], picked = [];
  const add = (el, group) => {
    if (!(el instanceof Element)) return;
    if (el.tagName === 'OPTGROUP') { for (const c of [...el.children]) add(c, el.getAttribute('label') || ''); return; }
    if (el.tagName !== 'OPTION') return;
    const v = el.hasAttribute('value') ? el.getAttribute('value') : el.textContent;
    options.push({ value: v, label: el.textContent || v, ...(el.hasAttribute('disabled') ? { disabled: true } : {}), ...(el.dataset.hint ? { hint: el.dataset.hint } : {}), ...(group !== undefined ? { group } : {}) });
    if (el.hasAttribute('selected')) picked.push(v);
  };
  for (const c of kids.flat(Infinity)) add(c);
  const host = dd({ options, value: multiple ? picked : picked[0], ariaLabel, name, title, multiple, placeholder: multiple ? 'None' : undefined, attrs: a });
  if (disabled) host.disabled = true;
  return host;
}

/**
 * Suggestions under a text field, drawn like dd() instead of the browser's <datalist> list: h('input', { list }) keeps
 * the datalist as the source (read at each opening, so it may change) and marks the field data-dd-list. The person may
 * still type anything; typing or Down shows what matches (an ARIA combobox, aria-autocomplete=list), Up/Down move,
 * Enter or a click takes one (input and change go out as if typed), Escape and Tab close.
 */
const ddSuggest = (() => {
  let inp = null, pop = null, list = null, els = [], act = -1, picking = false;
  const FIELD = 'input[data-dd-list]';
  const optsOf = (i) => { const l = document.getElementById(i.dataset.ddList); return l ? [...new Set([...l.querySelectorAll('option')].map((x) => x.value).filter(Boolean))] : []; };
  function setAct(i) {
    act = i;
    els.forEach((e, k) => e.classList.toggle('act', k === act));
    if (act >= 0) { inp.setAttribute('aria-activedescendant', els[act].id); els[act].scrollIntoView({ block: 'nearest' }); } else inp.removeAttribute('aria-activedescendant');
  }
  function close() {
    if (!pop) return;
    pop.remove();
    if (inp) { inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant'); }
    pop = list = inp = null; els = []; act = -1;
  }
  function place() {
    if (!pop || !inp) return;
    const r = inp.getBoundingClientRect();
    const w = Math.min(Math.max(r.width, 200), 480, innerWidth - 16);
    const below = innerHeight - r.bottom - 10, above = r.top - 10;
    const up = below < Math.min(pop.scrollHeight, 300) && above > below;
    pop.classList.toggle('up', up);
    pop.style.width = `${w}px`;
    pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
    pop.style.maxHeight = `${Math.max(120, Math.min(300, up ? above : below))}px`;
    if (up) { pop.style.top = ''; pop.style.bottom = `${innerHeight - r.top + 4}px`; } else { pop.style.bottom = ''; pop.style.top = `${r.bottom + 4}px`; }
  }
  function show(i, all) {
    const q = i.value.trim().toLowerCase();
    const xs = optsOf(i).filter((v) => all || !q || (v.toLowerCase().includes(q) && v.toLowerCase() !== q)).slice(0, 60);
    if (inp && inp !== i) close();
    if (!xs.length) { close(); return; }
    inp = i;
    const lid = `${i.dataset.ddList}-sg`;
    i.setAttribute('aria-controls', lid);
    if (!pop) {
      list = h('div', { class: 'dd-list', role: 'listbox', id: lid, 'aria-label': `Suggestions${i.getAttribute('aria-label') ? ` for ${i.getAttribute('aria-label').toLowerCase()}` : ''}` });
      pop = h('div', { class: 'dd-pop dd-sug', 'data-dd-suggest': i.dataset.ddList }, list);
      (i.closest('dialog[open]') || document.body).append(pop);
    }
    els = xs.map((v, k) => {
      const e = h('div', { role: 'option', id: `${lid}-${k}`, class: 'dd-o', 'aria-selected': String(v.toLowerCase() === q), 'data-value': v }, h('span', { class: 'dd-l' }, v));
      e.addEventListener('pointerdown', (ev) => ev.preventDefault());
      e.addEventListener('click', () => take(v));
      e.addEventListener('pointermove', () => { if (act !== k) setAct(k); });
      return e;
    });
    list.replaceChildren(...els);
    act = -1; inp.removeAttribute('aria-activedescendant');
    i.setAttribute('aria-expanded', 'true');
    place();
  }
  function take(v) {
    const i = inp;
    close();
    if (!i) return;
    picking = true;
    i.value = v;
    i.dispatchEvent(new Event('input', { bubbles: true }));
    i.dispatchEvent(new Event('change', { bubbles: true }));
    picking = false;
    i.focus({ preventScroll: true });
  }
  const mark = (i) => { if (i.getAttribute('role') !== 'combobox') { i.setAttribute('role', 'combobox'); i.setAttribute('aria-autocomplete', 'list'); i.setAttribute('aria-expanded', 'false'); } };
  addEventListener('focusin', (e) => { if (e.target instanceof Element && e.target.matches(FIELD)) mark(e.target); }, true);
  addEventListener('focusout', (e) => { if (e.target === inp) close(); }, true);
  addEventListener('input', (e) => { if (!picking && e.target instanceof Element && e.target.matches(FIELD) && document.activeElement === e.target) show(e.target, false); }, true);
  addEventListener('click', (e) => { if (e.target instanceof Element && e.target.matches(FIELD) && !pop) show(e.target, true); }, true);
  addEventListener('scroll', (e) => { if (pop && !pop.contains(e.target)) place(); }, { capture: true, passive: true });
  addEventListener('resize', () => place());
  // capture: the field's own Enter (the next blank) and Escape (clear the search) wait until the list is closed
  addEventListener('keydown', (e) => {
    const t = e.target;
    if (!(t instanceof Element) || !t.matches(FIELD) || e.isComposing) return;
    mark(t);
    if (!pop || inp !== t) { if (e.key === 'ArrowDown' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); show(t, true); if (pop) setAct(0); } return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = els.length; setAct(act < 0 ? (e.key === 'ArrowDown' ? 0 : n - 1) : (act + (e.key === 'ArrowDown' ? 1 : -1) + n) % n); }
    else if (e.key === 'Enter' && act >= 0) { e.preventDefault(); e.stopPropagation(); take(els[act].dataset.value); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') close();
  }, true);
  return { close, open: (i) => show(i, true) };
})();

// ---------------------------------------------------------------- theme
/**
 * The theme a choice stands for (owner 2026-12-26): haze for everyone who chose nothing; haze, dusk or day when chosen;
 * "system" follows the computer (haze by day, dusk by night).
 */
const SKINS = { slate: 'dark', night: 'dark', neon: 'dark', forest: 'dark', plum: 'dark', paper: 'haze' };
const THEME_IDS = ['haze', 'dark', 'light', 'system', ...Object.keys(SKINS)];
const themeFor = (v) => (Object.hasOwn(SKINS, v || '') ? SKINS[v] : v === 'haze' || v === 'light' || v === 'dark' ? v : v === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'haze') : 'haze');
function applyTheme(v) {
  const d = document.documentElement.dataset;
  d.theme = themeFor(v);
  if (Object.hasOwn(SKINS, v || '')) d.skin = v; else delete d.skin;
}
applyTheme(localStorage.getItem('dop-theme'));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (localStorage.getItem('dop-theme') === 'system') applyTheme('system'); });
document.documentElement.dataset.chatpos = localStorage.getItem('dop-chat') === 'drawer' ? 'drawer' : 'side';
/**
 * The chat beside a page folded to a slim rail (owner 2026-12-29): one choice for the Inbox and a job's page, kept with
 * the person's other preferences (`dop-chat-fold`, chatFolded on the server); the page's attribute is what the CSS reads.
 */
function applyChatFold() { if (localStorage.getItem('dop-chat-fold') === '1' && !chatFull()) document.documentElement.dataset.chatfold = ''; else delete document.documentElement.dataset.chatfold; }
/**
 * The chat full width (owner 2026-12-30): the third open state beside folded and docked, this browser's choice
 * (`dop-chat-full`, never on the server); it wins over a fold. The address #chat (or ?chat=full on any page) turns it on,
 * so it can be bookmarked and opened as the start page. The history rail inside it folds to icons (`dop-chat-hist`).
 */
const chatFull = () => localStorage.getItem('dop-chat-full') === '1';
function applyChatFull() {
  const d = document.documentElement.dataset;
  if (chatFull()) d.chatfull = ''; else delete d.chatfull;
  if (localStorage.getItem('dop-chat-hist') === 'folded') d.chisthide = ''; else delete d.chisthide;
}
try { if (new URLSearchParams(location.search).get('chat') === 'full' || /^#\/?chat\/?$/.test(location.hash)) localStorage.setItem('dop-chat-full', '1'); } catch { /* storage off: the docked chat */ }
applyChatFull();
applyChatFold();

// ---------------------------------------------------------------- preferences on the server (SPEC §11.5)
/**
 * A person's look is kept on the server (GET/PUT /api/me/prefs), the same in every browser: this browser's
 * localStorage stays the fast copy the pages read. Every write of a known key goes to the server too (a short
 * debounce); on the first visit the browser's own choices move there, after that the server wins. A server without
 * it (404), a token session (403) or no network: the browser keeps its choices as before.
 */
const dopPrefs = (() => {
  const yes = (v) => v === '1', one = (v) => (v ? '1' : '0');
  /** localStorage key -> [scope, preference, from local text, to local text] */
  const MAP = {
    'dop-theme': ['global', 'theme'], 'dop-bg': ['global', 'bg'], 'dop-chat': ['global', 'chatPanel'], 'dop-chat-fold': ['global', 'chatFolded', yes, one],
    'dop-range': ['profile', 'range'], 'dop-days': ['profile', 'days'], 'dop-usage': ['profile', 'usage'], 'dop-pollrange': ['profile', 'pollRange'],
    'dop-kmap-heat': ['profile', 'kmapHeat'], 'dop-kmap-shape': ['profile', 'kmapShape'], 'dop-tstate': ['profile', 'taskState'],
    'dop.workOpen': ['profile', 'workOpen', yes, one], 'dop-conns-open': ['profile', 'connsOpen', yes, one],
    'dop-svc-filter': ['profile', 'svcFilter'], 'dop-feed-filter': ['profile', 'feedFilter'],
    'dop-update-notice': ['global', 'updateNotice', yes, one], 'dop-update-seen': ['global', 'updateSeen'],
    'dop-folds': ['profile', 'folded', (v) => { try { const o = JSON.parse(v); return o && typeof o === 'object' && !Array.isArray(o) ? o : undefined; } catch { return undefined; } }, (o) => JSON.stringify(o)],
    'dop-flip': ['profile', 'flipped', (v) => { try { const o = JSON.parse(v); return o && typeof o === 'object' && !Array.isArray(o) ? o : undefined; } catch { return undefined; } }, (o) => JSON.stringify(o)],
  };
  const spec = (k) => MAP[k] || null;
  const proto = Storage.prototype, set0 = proto.setItem, del0 = proto.removeItem;
  let on = false, quiet = false, pending = { global: {}, profile: {} }, timer = null;
  const flush = async () => {
    timer = null;
    const body = pending; pending = { global: {}, profile: {} };
    if (!Object.keys(body.global).length && !Object.keys(body.profile).length) return;
    try { await api('PUT', '/api/me/prefs', body); } catch { /* kept in this browser; the next change tries again */ }
  };
  const queue = (k, raw) => {
    const sp = spec(k);
    if (!on || quiet || !sp) return;
    const v = raw === null ? null : sp[2] ? sp[2](raw) : raw;
    if (v === undefined) return;
    pending[sp[0]][sp[1]] = v;
    clearTimeout(timer);
    timer = setTimeout(flush, 400);
  };
  proto.setItem = function (k, v) { set0.call(this, k, v); if (this === window.localStorage) queue(k, String(v)); };
  proto.removeItem = function (k) { del0.call(this, k); if (this === window.localStorage) queue(k, null); };
  const keys = () => Object.keys(MAP);
  /** Read the server's, move this browser's on the first visit, then lay the server's over this browser. */
  async function sync() {
    // an older server, or a session that keeps none (a token): this browser keeps its choices
    if (!me || !me.prefs) return false;
    let r;
    try { r = await api('GET', '/api/me/prefs'); } catch { return false; }
    if (!r || !r.global) return false;
    if (!r.stored) {
      const up = { global: {}, profile: {} };
      for (const k of keys()) {
        const raw = localStorage.getItem(k); const sp = spec(k);
        if (raw === null || !sp) continue;
        const v = sp[2] ? sp[2](raw) : raw;
        if (v !== undefined && v !== '') up[sp[0]][sp[1]] = v;
      }
      // a value the server does not take: this browser keeps its own, and later changes go to the server
      try { r = await api('PUT', '/api/me/prefs', { ...up, migrate: true }); } catch { on = true; return false; }
    }
    quiet = true;
    try {
      for (const k of keys()) {
        const sp = spec(k); const v = r[sp[0]][sp[1]];
        if (v === undefined) del0.call(localStorage, k); else set0.call(localStorage, k, sp[3] ? sp[3](v) : String(v));
      }
    } finally { quiet = false; }
    on = true;
    apply();
    return true;
  }
  /** What the pages read once at load: the theme, the background, the chat, the filters and folds. */
  function apply() {
    applyTheme(localStorage.getItem('dop-theme'));
    document.documentElement.dataset.chatpos = localStorage.getItem('dop-chat') === 'drawer' ? 'drawer' : 'side';
    applyChatFold(); for (const x of document.querySelectorAll('.sidechat')) if (x.syncFold) x.syncFold();
    if (window.dopSpace) document.documentElement.dataset.bg = window.dopSpace.get();
    svcFilter = localStorage.getItem('dop-svc-filter') || 'all';
    feedFilter = localStorage.getItem('dop-feed-filter') || 'all';
    let f = {}; try { f = JSON.parse(localStorage.getItem('dop-folds') || '{}') || {}; } catch { /* none */ }
    for (const k of Object.keys(setupFold)) delete setupFold[k];
    Object.assign(setupFold, f);
    let fl = {}; try { fl = JSON.parse(localStorage.getItem('dop-flip') || '{}') || {}; } catch { /* none */ }
    for (const k of Object.keys(flipState)) delete flipState[k];
    Object.assign(flipState, fl);
  }
  return { sync, get on() { return on; }, flush };
})();
/** A section opened or folded by hand: kept for this person (Settings, Setup groups). */
function keepFold(id, open) {
  setupFold[id] = open;
  try { localStorage.setItem('dop-folds', JSON.stringify(Object.fromEntries(Object.entries(setupFold).slice(-200)))); } catch { /* private mode */ }
}
/**
 * Folded sections of a page (owner 2026-12-28: «не будем показывать полностью раскрытым, с кучей текста»): an h2 made by
 * foldHead becomes, in blocks(), a block that starts folded: its header row with a chevron and one line of preview. A
 * click, Enter or Space opens or folds it; the choice is kept per section with the other folds (keepFold, dop-folds),
 * so a live redraw or a reload keeps it. A deep link into one (or an answer just sent there) opens it for that address
 * only (foldOpenHere): the kept choice stays as it was, and the next visit finds it folded again.
 */
const foldHere = new Map();
/** The address a fold is opened for: its path as route() reads it (a filter in ?… changes with the page on screen). */
const foldAt = () => { const { view, arg } = route(); return arg === undefined ? view : `${view}/${arg}`; };
// another address: what was opened for the one before folds again (the kept choices stay)
addEventListener('hashchange', () => { for (const [id, at] of foldHere) if (at !== foldAt()) foldHere.delete(id); });
function foldIsOpen(id) {
  const at = foldHere.get(id);
  if (at !== undefined && at !== foldAt()) foldHere.delete(id);
  return foldHere.has(id) || setupFold[`sec:${id}`] === true;
}
/** blocks() made the block of a foldHead h2: the toggle drives its body. */
function foldWire(s, n) {
  const id = n.dataset.fold;
  n.removeAttribute('data-fold');
  const btn = n.querySelector('[data-fold-toggle]');
  const body = s.lastChild;
  body.id = `fold-${id}`;
  btn.setAttribute('aria-controls', body.id);
  s.dataset.fold = id;
  const set = (open) => { body.hidden = !open; btn.setAttribute('aria-expanded', String(open)); s.dataset.open = open ? '1' : '0'; };
  set(foldIsOpen(id));
  btn.addEventListener('click', () => { const open = body.hidden; foldHere.delete(id); keepFold(`sec:${id}`, open); set(open); });
  s.unfold = () => set(true);
}

// ---------------------------------------------------------------- login
async function showLogin(mode) {
  stopEvents();
  tabKept.clear(); // what the last person read is never drawn for the next one
  if (!mode) {
    try { mode = (await (await fetch(`${BASE}/api/session`, { credentials: 'same-origin' })).json()).code ? 'code' : 'token'; } catch { mode = 'token'; }
  }
  // the same form on screen already (a second page load asked for a sign-in too): what is typed in it stays
  const shown = $app.querySelector(':scope > .login[data-login-mode]');
  if (shown && shown.dataset.loginMode === mode && route().view !== 'device') return;
  const err = h('div', { class: 'err' });
  const name = h('input', { type: 'text', placeholder: 'name', autocomplete: 'username', 'aria-label': 'Name' });
  const code = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '6', placeholder: '123456', autocomplete: 'one-time-code', 'aria-label': 'Code' });
  const tok = h('input', { type: 'password', placeholder: 'dop_…', autocomplete: 'off', 'aria-label': 'API token' });
  const go = async () => {
    const body = mode === 'code' ? { name: name.value.trim(), code: code.value.trim() } : { token: tok.value.trim() };
    try {
      const r = await fetch(`${BASE}/api/session`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = r.ok ? null : await r.json().catch(() => null);
      if (!r.ok && gatewayDown(r.status, j)) { err.textContent = DOWN_TEXT; return; } // not a wrong code: the server is away
      if (!r.ok) { err.textContent = (j && j.error) || (mode === 'code' ? 'Wrong name or code.' : 'Unknown token.'); code.value = ''; return; }
      tok.value = ''; code.value = '';
      start();
    } catch { err.textContent = DOWN_TEXT; }
  };
  for (const i of [name, code, tok]) i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  const tab = (m, label) => h('button', { class: `btn${mode === m ? ' pri' : ''}`, 'data-login': m, onclick: () => showLogin(m) }, label);
  $app.replaceChildren(h('div', { class: 'login', 'data-login-mode': mode },
    h('div', { class: 'lmark' }, h('i', { 'aria-hidden': 'true' }), 'dop', h('small', {}, 'DOP Operator')),
    h('h1', {}, 'Sign in'),
    route().view === 'device' ? h('p', { class: 'ltag', 'data-device-hint': '' }, 'A terminal asks to sign in as you. Sign in with your name and one-time code first; then you confirm it.')
      : h('p', { class: 'ltag' }, 'Your operations desk: what needs you, what runs, what it learned.'),
    h('div', { class: 'row' }, tab('code', 'Code'), ' ', tab('token', 'Token')),
    mode === 'code'
      ? [h('p', { class: 'sub' }, 'Your name and the 6-digit code from your authenticator app. Someone with access to the core host adds you: ', h('code', {}, 'dop admin api user add <name>')),
        h('div', { class: 'row' }, name, ' ', code, ' ', h('button', { class: 'btn pri', onclick: go }, 'Sign in'))]
      : [h('p', { class: 'sub' }, 'Your token: the one in DOP_TOKEN, the one printed at the start, or your own from ', h('code', {}, 'dop admin api token add <name>')),
        h('div', { class: 'row' }, tok, ' ', h('button', { class: 'btn pri', onclick: go }, 'Sign in'))],
    err));
  (mode === 'code' ? name : tok).focus();
}

// ---------------------------------------------------------------- shell
/** @type {any} The signed-in person (/api/me), null before; typed when the shell moves to ui-src. */
let me = null;
let inboxCount = 0;
/** What needs a person in the Inbox: approvals, blocks, messages to send (with the Slack asks), settings changes. */
/**
 * What needs you, in the order Inbox → Needs you shows it: the count on "N need you →" and the place it goes to come
 * from this one list. `sec`: the section's data-sec on Needs you; `away`: the item itself lives on another page (the
 * knowledge quick questions), the button opens that page.
 */
// owner 2026-12-20: everything that waits for a person's decision counts, and all of it is in the block at the top of
// the Inbox: the knowledge quick questions as one row, Ward's new critical and high findings as one row (the rest of
// Security is listed below, not counted), every message to send a card of its own
const isHotFinding = (f) => (f.level === 'critical' || f.level === 'high') && !!f.isNew;
const NEED_KINDS = [
  // in the order of Needs you (needs-order.ts): Approve, Answer, the rest, Knowledge; the first one is where "N need you →" goes
  // the pinned Production row (SPEC §11.6) counts as one while the bell is red
  ['prod', () => (prodRed() ? 1 : 0)],
  ['approvals', (ib) => (ib.approvals || []).length],
  ['config', (ib) => (ib.config || []).length],
  ['ssh', (ib) => (ib.sshCommands || []).length],
  ['sql', (ib) => (ib.sql || []).length],
  ['issues', (ib) => (ib.issues || []).length],
  ['profiles', (ib) => ib.profiles || 0],
  // sign-ins found on this person's machine (docs/cli-credentials.md): one card per scan that found something new
  ['clicreds', (ib) => (ib.cliCreds || []).length],
  ['decisions', (ib) => (ib.decisions || []).length],
  // questions of tasks to people (SPEC §5.6.13): Before I start, and an agent's ask_person
  ['questions', (ib) => (ib.questions || []).length],
  ['clarify', (ib) => (ib.waitingQuestions || []).length],
  // a task nothing fits, and dop's questions to the requester with their age (SPEC §7.3, §7.4)
  ['playbook', (ib) => (ib.needsPlaybook || []).length],
  // the encrypted credentials file (locked: its password; an item that stopped working) and --whole-home's consent
  ['credsfile', (ib) => (ib.credsFile || []).length],
  ['security', (ib) => ((ib.security || []).some(isHotFinding) ? 1 : 0)],
  // a blocked task with a failure row (its fix waits for a person) is listed once, as that row
  ['blocked', (ib) => (ib.blocked || []).filter((b) => !(ib.needsPlaybook || []).some((c) => c.task === b.task) && !(ib.failures || []).some((c) => c.task === b.task)).length],
  // failures that wait for a person (SPEC §5.10.22, owner 2026-12-28): a fix to approve, the same cause again, a draft
  // to run, a task nothing fitted; what dop fixed by itself is folded below them, never counted
  ['failures', (ib) => (ib.failures || []).length],
  ['outbox', (ib) => (ib.outbox || []).length + (ib.asks || []).length],
  // work that waits for you with something open the Inbox does not list on its own (an issue); a stale one never counts
  ['workyou', (ib) => workNeeds(ib).length],
  // knowledge (owner 2026-12-29, "E"; 2026-12-30): a task's items are on that task's card (no count of their own); a task
  // with only knowledge and everything without a task are one line under Needs you, never counted (knowledge-desk.js);
  // an older core: the one line
  ['knowledge', (ib) => (window.dopDesk ? window.dopDesk.inboxCount(ib) : ib.knowledgeQuick ? 1 : 0)],
];
/** The work items Needs you counts (and shows as rows): actionable, and not already there as a decision, proposal or step. */
const workNeeds = (ib) => ((ib.work && ib.work.active) || []).filter((w) => w.status === 'waiting-owner' && w.needsOwner === 'actionable' && !w.covered);
const needsOf = (ib) => NEED_KINDS.map(([sec, n, away]) => ({ sec, n: n(ib), away })).filter((x) => x.n > 0);
const needOf = (ib) => needsOf(ib).reduce((s, x) => s + x.n, 0);
/** The first of them (needsOf), kept with inboxCount: where "N need you →" goes. */
let needFirst = null;
let killed = null;
let profiles = [];
// a page's filter may follow its address as a query (#inbox/findings?group=ward&tag=…): the raw "?" (a key's own is
// %3F) ends the path, and q keeps it for the page that reads it
// ---------------------------------------------------------------- the page in parts (owner 2026-12-30)
/**
 * The page loads in parts: this script is the shell (the menu, sign-in, the router, what every page shares); each area
 * lives in its own files (UI_PARTS), fetched when its address first opens and asked for ahead on a pointer over a link
 * to it and when the browser is idle. The parts are classic scripts in this page's scope: they use its helpers and
 * state as they are, and their functions are read when they run. The server names every file with its content hash
 * (#dop-assets) and serves those names as immutable; this page itself is asked again on every load.
 * A part may use only the shell and the parts listed before it for its areas (ui-parts.test.ts checks it).
 */
const UI_PARTS = {
  inbox: ['agents.js', 'schedule.js', 'common.js', 'inbox-task-settings.js', 'inbox-task.js', 'inbox.js'],
  task: ['agents.js', 'schedule.js', 'common.js', 'inbox-task-settings.js', 'inbox-task.js', 'task.js'],
  knowledge: ['agents.js', 'schedule.js', 'common.js', 'knowledge-settings.js', 'knowledge-tree.js', 'knowledge.js'],
  connections: ['agents.js', 'schedule.js', 'common.js', 'connect.js', 'connections-settings.js', 'connections.js'],
  op: ['agents.js', 'schedule.js', 'common.js', 'op.js'],
  settings: ['agents.js', 'schedule.js', 'common.js', 'inbox-task-settings.js', 'knowledge-settings.js', 'connect.js', 'connections-settings.js', 'settings-config.js', 'budgets.js', 'settings.js'],
  config: ['agents.js', 'schedule.js', 'common.js', 'settings-config.js', 'config.js'],
  help: ['help.js'],
  device: ['device.js'],
  membg: ['memory-bg.js'],
};
/** The area of an address's first word (route().view), for the parts asked for ahead. */
const UI_AREA = { help: 'help', device: 'device', op: 'op', config: 'config', connections: 'connections', connection: 'connections', settings: 'settings', inbox: 'inbox', tasks: 'inbox', knowledge: 'knowledge', task: 'task' };
const uiAssets = (() => { try { return JSON.parse(document.getElementById('dop-assets').textContent) || {}; } catch { return {}; } })();
const uiAsset = (f) => uiAssets[f] || f;
const uiLoaded = new Map();
function uiScript(f) {
  if (!uiLoaded.has(f)) {
    uiLoaded.set(f, new Promise((ok, no) => {
      // in order: the parts of an area come down at once and run one after another (async = false)
      const s = document.createElement('script');
      s.src = uiAsset(f); s.async = false;
      s.onload = () => ok();
      s.onerror = () => { uiLoaded.delete(f); s.remove(); no(new Error(`A part of the page (${f}) did not load: reload the page.`)); };
      document.head.append(s);
    }));
  }
  return uiLoaded.get(f);
}
/** The page's data files (help.json), read once by start(): name → text. */
const uiText = {};
const uiData = (f) => (f in uiText ? Promise.resolve() : fetch(uiAsset(f), { credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(f)))).then((t) => { uiText[f] = t; }));
/** Loads the parts of an area (once); the page draws it when they are in. */
const uiNeed = (area) => Promise.all((UI_PARTS[area] || []).map(uiScript));
const uiAhead = new Set();
/** Asks the browser for the files of an area ahead, without running them (they wait in its cache). */
function uiPrefetch(area) {
  for (const f of UI_PARTS[area] || []) {
    if (uiAhead.has(f) || uiLoaded.has(f)) continue;
    uiAhead.add(f);
    document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href: uiAsset(f) }));
  }
}
addEventListener('pointerover', (e) => {
  const a = e.target instanceof Element && e.target.closest('a[href^="#"]');
  if (!a) return;
  const v = a.getAttribute('href').replace(/^#\/?/, '').split(/[/?]/)[0] || 'inbox';
  if (UI_AREA[v]) uiPrefetch(UI_AREA[v]);
}, { passive: true });
/** After the first page: every part is asked for ahead when the browser is idle. */
function uiPrefetchIdle() {
  const all = () => { for (const a of Object.keys(UI_PARTS)) uiPrefetch(a); };
  if (typeof requestIdleCallback === 'function') requestIdleCallback(all, { timeout: 5000 }); else setTimeout(all, 2000);
}
function route() {
  const raw = location.hash.replace(/^#\/?/, ''); const i = raw.indexOf('?');
  const r = (i < 0 ? raw : raw.slice(0, i)) || 'inbox';
  const [view, ...rest] = r.split('/');
  return { view, arg: rest.length ? rest.map(decodeURIComponent).join('/') : undefined, q: i < 0 ? '' : raw.slice(i) };
}
// ---------------------------------------------------------------- back and forward (owner 2026-12-22, "туда-сюда")
/**
 * Every page is an address (the hash), so a click through to another page is a real history entry. What the address
 * does not hold is kept with the entry itself: the window's scroll, the inner lists marked data-nav-scroll, the open
 * conversation of the Inbox, the chip and search of Fleet, and where the person came from. Back and Forward (the
 * mouse's side buttons, Alt+←/→, a swipe) bring all of it back once the page is drawn again, so the person lands
 * where they were: the same item open, the same filters, the same place in the list. No page shows a "← Back to …"
 * line (owner 2026-12-22): the menu, the tabs and the browser's Back are the way back; deep pages show a breadcrumb.
 */
const nav = (() => {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const KEY = 'dop-nav:';
  let seq = 0;
  // the entry on screen: its key, its place in the session, where it came from, whether its page was drawn yet
  let cur = null;
  let restore = null; // what a Back/Forward brings back, applied on every draw for a moment (pages draw in parts)
  let fresh = false; // this entry was just made: its first draw starts at the top
  const read = (k) => { try { return JSON.parse(sessionStorage.getItem(KEY + k) || 'null'); } catch { return null; } };
  const write = (k, rec) => { try { sessionStorage.setItem(KEY + k, JSON.stringify(rec)); } catch { /* full: the oldest go */ prune(); } };
  function prune() { try { const ks = Object.keys(sessionStorage).filter((x) => x.startsWith(KEY)); ks.slice(0, Math.max(0, ks.length - 150)).forEach((x) => sessionStorage.removeItem(x)); } catch { /* none */ } }
  const stateKey = () => (history.state && typeof history.state.dopNav === 'string' ? history.state.dopNav : null);
  const label = (hash) => {
    const raw = hash.replace(/^#\/?/, '').split('?')[0];
    const [v, ...rest] = raw.split('/').map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
    if (v === 'knowledge') {
      if (rest[0] === 'review') return rest[1] === 'details' && rest[2] ? `Review (item ${rest[2] === 'vacuum' ? 'Vacuum' : rest.slice(2).join('/').replace(/^G:/, '')})` : 'Review';
      if (rest[0] === 'node') return `${rest[1] || 'node'} ${(rest.slice(2).join('/') || '').replace(/^[a-z]+:/, '')}`;
      if (rest[0] === 'learned') return 'Recently learned';
      if (rest[0] === 'tree') return 'the tree';
      if (rest[0] === 'kb') return 'Knowledge from git';
      return 'Knowledge';
    }
    if (v === 'task') return `task ${rest.join('/')}`;
    if (v === 'op') return 'the dashboard';
    return v ? cap(v) : 'Inbox';
  };
  /** The screen of an address: a page and its sub-page, without the item or the filters ("Back" is offered between screens). */
  const screenOf = (hash) => { const p = hash.replace(/^#\/?/, '').split('?')[0].split('/'); return p[0] === 'knowledge' || p[0] === 'settings' || p[0] === 'inbox' ? p.slice(0, 2).join('/') : p[0]; };
  function innerScrolls() {
    const out = {};
    for (const e of document.querySelectorAll('[data-nav-scroll]')) if (e.scrollTop || e.scrollLeft) out[e.getAttribute('data-nav-scroll')] = [e.scrollTop, e.scrollLeft];
    return out;
  }
  /** What a page keeps beside the address (set by the page, kept with the entry). */
  const extra = {};
  const providers = [];
  function save() {
    if (!cur || !cur.drawn) return;
    for (const p of providers) { try { Object.assign(extra, p(cur.hash) || {}); } catch { /* a page not drawn yet */ } }
    const rec = read(cur.k) || {};
    write(cur.k, { ...rec, idx: cur.idx, from: cur.from, hash: location.hash === cur.hash ? location.hash : cur.hash, y: scrollY, inner: innerScrolls(), keep: { ...(rec.keep || {}), ...extra } });
  }
  let saveT = 0;
  addEventListener('scroll', () => { clearTimeout(saveT); saveT = setTimeout(save, 120); }, { capture: true, passive: true });
  addEventListener('pagehide', save);
  // the person moves on their own: a Back/Forward restore stops following the page as it fills in
  for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(ev, () => { if (restore && Date.now() - restore.t > 150) restore = null; }, { capture: true, passive: true });
  // a click or a key on the page just before a new entry: the person followed something here (nav.from());
  // a typed or pasted address is no step from the page before
  // (a link, by click or Enter, to the very address now on screen)
  let acted = { at: 0, hash: null };
  const linkOf = (e) => { const a = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null; try { return a ? new URL(a.getAttribute('href'), location.href).hash : null; } catch { return null; } };
  addEventListener('click', (e) => { acted = { at: Date.now(), hash: linkOf(e) }; tabClicked(e); }, { capture: true, passive: true });
  // ---- a switch between the tabs of a page (owner 2026-12-30, "туда сюда прокрутки"): it never jumps to the top.
  // A tab link clicked (any [role=tablist] of the dashboard: the Inbox's, the sub-tabs of Findings, Knowledge, the page
  // tabs of Settings and Connections): the tab left keeps its scroll for this session; the tab picked gets its own back
  // when it had one, else the tab bar stays where it was on the screen (one scrolled off the top comes to the top,
  // under the sticky bar). Any other step to a new address starts at the top as before; another page forgets the tabs'.
  const TABY = 'dop-tabY';
  const tabYs = () => { try { return JSON.parse(sessionStorage.getItem(TABY) || '{}') || {}; } catch { return {}; } };
  const tabYPut = (o) => { try { sessionStorage.setItem(TABY, JSON.stringify(o)); } catch { /* full: not kept */ } };
  /** A tab's place in tabYs: its address without the filters, but with the sub-tab (?view=). */
  const tabKey = (hash) => { const [p, q = ''] = hash.split('?'); const v = new URLSearchParams(q).get('view'); return `${p}${v ? `?view=${v}` : ''}`; };
  const pageOfHash = (hash) => hash.replace(/^#\/?/, '').split(/[/?]/)[0] || 'inbox';
  let tabPending = null; // the tab link just clicked: { at, list, top }
  function tabClicked(e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !e.target || !e.target.closest) return;
    const a = e.target.closest('[role=tablist] a[href^="#"]');
    if (!a) return;
    const list = a.closest('[role=tablist]');
    const ys = tabYs();
    ys[tabKey(location.hash)] = Math.round(scrollY);
    tabYPut(ys);
    tabPending = { at: Date.now(), list: list.getAttribute('aria-label') || '', top: list.getBoundingClientRect().top };
  }
  /** On the first draw of an entry a tab link made: where the window goes (null: not such an entry). */
  function tabPlace() {
    const t = cur && cur.tab;
    if (!t) return null;
    const own = tabYs()[tabKey(location.hash)];
    if (typeof own === 'number') return own;
    const bar = [...document.querySelectorAll('main [role=tablist]')].find((x) => (x.getAttribute('aria-label') || '') === t.list);
    if (!bar) return null;
    const toph = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--toph')) || 52;
    // a bar that was above the window (scrolled off): to the top, under the sticky bar
    const want = t.top < toph ? toph + 4 : t.top;
    return Math.max(0, Math.round(scrollY + bar.getBoundingClientRect().top - want));
  }
  addEventListener('keydown', (e) => { if (e.key === 'Enter' || (e.key || '').length === 1) acted = { at: Date.now(), hash: e.key === 'Enter' ? linkOf(e) : null }; }, { capture: true, passive: true });
  // the window's scroll moved since the restore put it back (a scrollbar dragged, a key, a script, not only the events
  // above): from then on it is the person's, and a later draw of the page does not take it back (owner 2026-12-27)
  const moved = () => !!restore && restore.at !== undefined && Math.abs(scrollY - restore.at) > 2;
  const followedNow = () => !!acted.hash && acted.hash === location.hash && Date.now() - acted.at < 5000;
  function mark(from) {
    const k = `${Date.now().toString(36)}${(++seq).toString(36)}`;
    history.replaceState({ ...(history.state || {}), dopNav: k }, '', location.href);
    cur = { k, idx: from ? from.idx + 1 : 0, from: from ? { k: from.k, idx: from.idx, hash: from.hash, label: label(from.hash), followed: !!from.followed } : null, hash: location.hash, drawn: false };
    for (const x of Object.keys(extra)) delete extra[x];
    write(k, { idx: cur.idx, from: cur.from, hash: cur.hash, y: 0, inner: {}, keep: {} });
  }
  function enter() {
    const k = stateKey();
    if (k) {
      // Back or Forward (or a reload): this entry was here before
      const rec = read(k) || {};
      cur = { k, idx: rec.idx ?? 0, from: rec.from || null, hash: location.hash, drawn: false };
      for (const x of Object.keys(extra)) delete extra[x];
      Object.assign(extra, rec.keep || {});
      restore = rec.y !== undefined || rec.inner ? { y: rec.y || 0, inner: rec.inner || {}, t: Date.now(), until: Date.now() + 2500 } : null;
      fresh = false;
      return;
    }
    // a new entry: a link, a typed address. A page that sent the person on before drawing (an old address) is no step back.
    const followed = followedNow();
    const from = cur && cur.drawn ? { ...cur, followed } : cur && cur.from ? { k: cur.from.k, idx: cur.from.idx, hash: cur.from.hash, followed: cur.from.followed } : null;
    // a tab link clicked a moment ago (or an address it went on to in place, as #inbox/tasks does): a tab switch
    const tab = tabPending && Date.now() - tabPending.at < 3000 ? tabPending : cur && !cur.drawn && cur.tab ? cur.tab : null;
    tabPending = null;
    // a step to another page (not a tab of this one): the tabs' scrolls start anew
    if (!tab && from && pageOfHash(from.hash) !== pageOfHash(location.hash)) { try { sessionStorage.removeItem(TABY); } catch { /* none */ } }
    mark(from);
    if (tab) cur.tab = tab;
    restore = null; fresh = true;
  }
  addEventListener('hashchange', (e) => {
    clearTimeout(saveT);
    // the address it had when the person left it (a filter or j/k may have changed it in place since)
    if (cur) { try { cur.hash = new URL(e.oldURL).hash || cur.hash; } catch { /* as it was */ } }
    save(); enter();
  });
  enter();
  return {
    /** After a page is drawn: a new entry starts at the top; Back/Forward puts the scrolls back (again on the next draws, for a moment). */
    drawn() {
      if (!cur) return;
      const first = !cur.drawn;
      cur.drawn = true;
      if (restore && moved()) restore = null;
      // a tab switch: the tab's own scroll, or the tab bar where it was on screen (kept on the next draws for a moment)
      if (first && fresh && cur.tab) { const y = tabPlace(); if (y !== null) restore = { y, inner: {}, t: Date.now(), until: Date.now() + 1500 }; }
      if (restore && Date.now() < restore.until) {
        const r = restore;
        for (const [name, [top, left]] of Object.entries(r.inner)) { const e = document.querySelector(`[data-nav-scroll="${CSS.escape(name)}"]`); if (e) e.scrollTo({ top, left, behavior: 'instant' }); }
        window.scrollTo({ top: r.y, left: 0, behavior: 'instant' });
        r.at = scrollY;
        // reached: the page is tall enough now; later draws of the same page keep the person's own scroll
        if (Math.abs(scrollY - r.y) < 2 && Date.now() - r.t > 400) restore = null;
      } else if (first && fresh) { restore = null; window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
      if (first) fresh = false;
    },
    /** True while a Back/Forward is bringing the scroll back: a page does not scroll its selection into view then. */
    restoring: () => !!restore && Date.now() < restore.until && !moved(),
    /** True while the entry on screen was made by a tab link and is not drawn yet: its page may draw from what it read a moment ago (tabRead). */
    tabSwitch: () => !!cur && !!cur.tab && !cur.drawn,
    /** True for the first draw of an entry come back to by Back/Forward (what it kept is put back only then). */
    returning: () => !!cur && !cur.drawn && !fresh,
    /** Kept with this entry beside the address (the Inbox's open conversation, Fleet's chip). */
    keep(name, value) { extra[name] = value; save(); },
    /** A page's state read when the person leaves the entry (`fn(hash)` → the values to keep). */
    provide(fn) { providers.push(fn); },
    kept: (name) => extra[name],
    /** Where the person came from, when it is another screen: { hash, label, back } (back: one step back gets there). */
    from() {
      if (!cur || !cur.from || !cur.from.followed || screenOf(cur.from.hash) === screenOf(location.hash)) return null;
      return { ...cur.from, back: cur.from.idx === cur.idx - 1 };
    },
    /** The entry before this one, on any screen (the desk's "← Queue" on a phone): { hash, back }. */
    prev() { return cur && cur.from ? { ...cur.from, back: cur.from.idx === cur.idx - 1 } : null; },
    /** Goes back to where the person came from: Back when it is the entry before (all of it comes back), else there anew. */
    goBack(f) { if (f.back && history.length > 1) history.back(); else location.hash = f.hash; },
    label,
  };
})();
const colourOf = (p) => (/^#[0-9a-f]{6}$/i.test(p.colour || '') ? `--pc:${p.colour}` : null);
/**
 * The profile switcher (top right): a small dropdown with this profile (colour dot + title), every live profile with
 * what needs you there, a search from 6 profiles on, and Manage profiles… at the bottom. Switching keeps the page
 * (the hash). Keyboard: Enter/Space/ArrowDown open, arrows/Home/End move, Enter picks, Esc closes back to the button.
 * The shell re-renders often: the open state, the search text and the active row survive it (psw).
 */
const psw = { open: false, q: '', active: 0 };
const shortTitle = (t, n = 10) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
function switcher() {
  if (!me) return null;
  // called while the old bar is still in the page: was the focus in it?
  const hadFocus = !!document.activeElement?.closest?.('[data-profile-switcher]');
  const all = (profiles.length ? profiles : [{ name: me.workspace, title: me.workspace }]).filter((p) => !p.archived);
  if (!all.some((p) => p.name === me.workspace)) all.unshift({ name: me.workspace, title: me.workspace });
  const here = all.find((p) => p.name === me.workspace);
  const titleOf = (p) => p.title || p.name;
  const sorted = [here, ...all.filter((p) => p !== here).sort((a, b) => titleOf(a).localeCompare(titleOf(b)))];
  const others = all.filter((p) => p !== here).reduce((n, p) => n + (p.need || 0), 0);
  const searchable = all.length >= 6;
  const target = (p) => `/w/${encodeURIComponent(p.name)}/${location.hash}`;
  const btn = h('button', {
    type: 'button', class: 'psw-btn', 'aria-haspopup': 'listbox', 'aria-expanded': psw.open ? 'true' : 'false', 'aria-controls': 'psw-list',
    'aria-label': `Profile: ${titleOf(here)}. Switch profile`, title: `${titleOf(here)} (${here.name}): switch profile`, style: colourOf(here), 'data-profile-current': here.name,
  }, h('i', { class: 'pd', 'aria-hidden': 'true' }), h('b', { class: 'full' }, titleOf(here)), h('b', { class: 'short' }, shortTitle(titleOf(here))),
  others ? h('span', { class: 'odot', title: `${others} need you in other profiles`, 'data-others-need': String(others) }) : null,
  h('span', { class: 'car', 'aria-hidden': 'true' }, '▾'));
  const search = searchable ? h('input', { type: 'search', class: 'psw-q', placeholder: 'Find a profile', 'aria-label': 'Find a profile', 'aria-controls': 'psw-list', autocomplete: 'off', 'data-profile-search': '', value: psw.q }) : null;
  const list = h('ul', { id: 'psw-list', role: 'listbox', 'aria-label': 'Work profiles', tabindex: '-1' });
  const manage = h('a', { href: '#settings/workspace/profiles', class: 'psw-mng', 'data-manage-profiles': '' }, 'Manage profiles…');
  const menu = h('div', { class: 'psw-menu', hidden: !psw.open, 'data-profile-menu': '' }, search, list, manage);
  const box = h('div', { class: 'psw', 'data-profile-switcher': '' }, btn, menu);
  let shown = [];
  const go = (p) => {
    if (p.name === me.workspace) { close(true); return; }
    psw.open = false; psw.q = '';
    location.href = target(p);
  };
  const paint = () => {
    const q = psw.q.trim().toLowerCase();
    shown = searchable && q ? sorted.filter((p) => titleOf(p).toLowerCase().includes(q) || p.name.includes(q)) : sorted;
    if (psw.active >= shown.length) psw.active = Math.max(0, shown.length - 1);
    list.replaceChildren(...shown.map((p, i) => h('li', {
      id: `psw-o-${p.name}`, role: 'option', class: `psw-o${i === psw.active ? ' act' : ''}`, 'aria-selected': p.name === me.workspace ? 'true' : 'false',
      'aria-current': p.name === me.workspace ? 'true' : null, style: colourOf(p), 'data-profile': p.name, 'data-href': target(p),
      onmousedown: (e) => e.preventDefault(), onclick: () => go(p), onmousemove: () => { if (psw.active !== i) { psw.active = i; mark(); } },
    }, h('i', { class: 'pd', 'aria-hidden': 'true' }), h('span', { class: 'pt' }, h('b', {}, titleOf(p)), h('small', {}, p.name)),
    p.need ? h('span', { class: 'n', title: `${p.need} need you`, 'data-need': String(p.need) }, p.need) : null,
    p.name === me.workspace ? h('span', { class: 'chk', 'aria-hidden': 'true' }, '✓') : null)));
    if (!shown.length) list.append(h('li', { class: 'psw-none', role: 'presentation' }, 'No profile matches'));
    mark();
  };
  const mark = () => {
    [...list.querySelectorAll('[role=option]')].forEach((e, i) => e.classList.toggle('act', i === psw.active));
    const a = shown[psw.active];
    const owner = search || btn;
    if (a && psw.open) owner.setAttribute('aria-activedescendant', `psw-o-${a.name}`); else owner.removeAttribute('aria-activedescendant');
    list.querySelector('.act')?.scrollIntoView({ block: 'nearest' });
  };
  const open = () => {
    psw.open = true; menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    psw.active = Math.max(0, shown.findIndex((p) => p.name === me.workspace));
    paint();
    (search || list).focus();
  };
  const close = (back) => {
    psw.open = false; psw.q = ''; menu.hidden = true; btn.setAttribute('aria-expanded', 'false');
    if (search) search.value = '';
    mark();
    if (back) btn.focus();
  };
  psw.close = close; // the page-wide outside click and Esc (menuDismiss) close the one on screen now
  const keys = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
    if (e.key === 'Tab') { close(false); return; }
    const n = shown.length;
    if (e.key === 'ArrowDown') { e.preventDefault(); psw.active = n ? (psw.active + 1) % n : 0; mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); psw.active = n ? (psw.active - 1 + n) % n : 0; mark(); }
    else if (e.key === 'Home' && e.currentTarget !== search) { e.preventDefault(); psw.active = 0; mark(); }
    else if (e.key === 'End' && e.currentTarget !== search) { e.preventDefault(); psw.active = Math.max(0, n - 1); mark(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[psw.active]) go(shown[psw.active]); }
  };
  btn.addEventListener('click', () => (psw.open ? close(true) : open()));
  btn.addEventListener('keydown', (e) => {
    if (!psw.open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); open(); return; }
    if (psw.open) keys(e);
  });
  list.addEventListener('keydown', keys);
  manage.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(true); } });
  manage.addEventListener('click', () => close(false));
  if (search) {
    search.addEventListener('keydown', keys);
    search.addEventListener('input', () => { psw.q = search.value; psw.active = 0; paint(); });
  }
  paint();
  // re-rendered while open (live updates): stay open, keep the search and the row, and the focus inside
  if (psw.open) {
    menu.hidden = false;
    queueMicrotask(() => { if (!box.isConnected) return; if (hadFocus) (search || list).focus(); });
  }
  return box;
}
/**
 * The person (top right, last): a small circle with the initial. It opens the name, one muted line with the modes that
 * apply (solo owner, anyone approves), the theme as a 4-way switch (Haze, Dusk, Day, System), Appearance… (a small sheet with
 * the background, the chat and new versions), Devices, Help (#help, also "?") and Sign out. Keyboard: Enter/Space/ArrowDown open, arrows move
 * (Left/Right too, in the theme switch), Enter/Space pick, Esc closes back to the button; a click outside closes. The
 * open state survives a re-render (umw).
 */
const umw = { open: false, active: 0 };
const THEMES = [['haze', 'Haze', 'foggy blue-grey, deep ink, an amber main button (the default)'], ['dark', 'Dusk', 'a mid grey with quiet tiles: no glare, no black'], ['light', 'Day', 'a cool soft grey, one slate-blue accent'], ['system', 'System', 'haze or dusk with your computer'], ['slate', 'Slate', 'blue-grey evening, a pale teal accent'], ['night', 'Night', 'near black petrol: the least light on an OLED screen'], ['neon', 'Neon', 'a dark warm brown with amber light'], ['forest', 'Forest', 'deep green, soft leaf accent'], ['plum', 'Plum', 'dark violet-grey, a pink accent'], ['paper', 'Paper', 'warm beige, dark brown ink']];
const themeNow = () => (THEME_IDS.includes(localStorage.getItem('dop-theme')) ? localStorage.getItem('dop-theme') : 'haze');
/** Sets the theme (kept for the person: dopPrefs sends dop-theme to the server) and marks every switch on the page. */
function setTheme(v) {
  localStorage.setItem('dop-theme', v);
  applyTheme(v);
  for (const e of document.querySelectorAll('[data-um-theme]')) e.setAttribute('aria-checked', String(e.dataset.umTheme === v));
  for (const e of document.querySelectorAll('[data-theme-choice]')) e.checked = e.dataset.themeChoice === v;
  const n = document.querySelector('[data-apn=theme]'); if (n) n.textContent = (THEMES.find((t) => t[0] === v) || THEMES[0])[2];
  // the person's menu shows a skin only while it is the choice: drawn again when that set changes (umw keeps it open)
  const um = document.querySelector('[data-user-menu]');
  const shown = (xs) => xs.join();
  if (um && shown([...um.querySelectorAll('[data-um-theme]')].map((e) => e.dataset.umTheme)) !== shown(THEMES.filter(([t]) => !SKINS[t] || t === v).map((t) => t[0]))) { const nu = userMenu(); if (nu) um.replaceWith(nu); }
}
function userMenu() {
  if (!me) return null;
  const hadFocus = !!document.activeElement?.closest?.('[data-user-menu]');
  const name = String(me.name || '?');
  const initial = (name.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase();
  const solo = me.solo && me.solo.on;
  const anyone = twoPersonOff();
  const modes = [
    solo ? h('span', { 'data-solo-badge': '', title: `Solo owner mode: ${me.solo.owner} is the only person in this profile and may approve their own changes` }, 'Solo owner') : null,
    anyone ? h('span', { 'data-two-person': 'off', title: 'The two-person rule is off: any person signed in approves any change, their own too. Agents, MCP, the Hyperhands service and API tokens never approve.' }, solo ? 'anyone approves' : 'Anyone approves') : null,
  ].filter(Boolean);
  const btn = h('button', { type: 'button', class: 'um-btn', 'aria-haspopup': 'menu', 'aria-expanded': umw.open ? 'true' : 'false', 'aria-controls': 'um-menu', 'aria-label': `${name}: your menu`, title: name, 'data-user-initial': initial }, initial);
  const cur = themeNow();
  const themes = THEMES.filter(([v]) => !SKINS[v] || v === cur).map(([v, label, note]) => h('button', { type: 'button', role: 'menuitemradio', tabindex: '-1', class: 'um-seg', 'aria-checked': String(cur === v), title: note, 'data-um-theme': v, onclick: () => setTheme(v) }, label));
  const look = h('button', { type: 'button', role: 'menuitem', tabindex: '-1', class: 'um-i', 'aria-haspopup': 'dialog', 'data-user-appearance': '' }, 'Appearance…');
  const devices = h('a', { href: DEVICES_HOME, role: 'menuitem', tabindex: '-1', class: 'um-i', 'data-user-devices': '' }, 'Devices & sessions');
  // the person's own Jira and Slack: what they send from dop goes out under their name (Connections → My sign-ins)
  const mine = h('a', { href: MY_SIGNINS, role: 'menuitem', tabindex: '-1', class: 'um-i', 'data-user-signins': '', title: 'Your own Jira and Slack: replies you send from dop go out as you' }, 'My sign-ins');
  // Help: what each part of dop does (#help; "?" from any page)
  const help = h('a', { href: '#help', role: 'menuitem', tabindex: '-1', class: 'um-i um-ic', 'data-user-help': '', 'aria-keyshortcuts': '?', title: 'How dop works (?)' }, ico('M8 14.500A6.500 6.500 0 1 0 8 1.500a6.500 6.500 0 0 0 0 13zM6.100 6.200a1.950 1.950 0 1 1 2.700 1.800c-.5.2-.8.6-.8 1.100v.4M8 11.400v.2', 14), 'Help');
  const out = h('button', { type: 'button', role: 'menuitem', tabindex: '-1', class: 'um-i', 'data-sign-out': '' }, 'Sign out');
  const items = [...themes, look, mine, devices, help, out];
  const menu = h('div', { id: 'um-menu', class: 'um-menu', role: 'menu', 'aria-label': name, hidden: !umw.open, 'data-user-panel': '' },
    h('div', { class: 'um-who', role: 'presentation' }, h('b', { 'data-user-name': '' }, name), modes.length ? h('div', { class: 'um-mode', 'data-user-mode': '' }, modes.flatMap((m, i) => (i ? [' · ', m] : [m]))) : null),
    h('div', { class: 'um-th', role: 'group', 'aria-label': 'Theme', 'data-user-theme': '' }, h('span', { class: 'um-l', 'aria-hidden': 'true' }, 'Theme'), h('div', { class: 'um-segs' }, themes)),
    look, h('div', { class: 'um-sep', role: 'separator' }), mine, devices, help, out);
  const box = h('div', { class: 'um', 'data-user-menu': '' }, btn, menu);
  const focusAt = (i) => { umw.active = (i + items.length) % items.length; items[umw.active].focus(); };
  // the menu opens on the theme now in force
  const first = () => Math.max(0, themes.findIndex((t) => t.getAttribute('aria-checked') === 'true'));
  const open = (at) => { umw.open = true; menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); focusAt(at ?? first()); };
  const close = (back) => { umw.open = false; menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
  umw.close = close;
  btn.addEventListener('click', () => (umw.open ? close(true) : open()));
  btn.addEventListener('keydown', (e) => {
    if (!umw.open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); open(e.key === 'ArrowUp' ? items.length - 1 : undefined); }
    else if (umw.open && e.key === 'Escape') { e.preventDefault(); close(true); }
  });
  menu.addEventListener('keydown', (e) => {
    const inSeg = themes.includes(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); close(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); focusAt(inSeg ? themes.length : umw.active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusAt(umw.active === themes.length ? first() : umw.active - 1); }
    else if (inSeg && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { e.preventDefault(); focusAt((umw.active + (e.key === 'ArrowRight' ? 1 : themes.length - 1)) % themes.length); }
    else if (e.key === 'Home') { e.preventDefault(); focusAt(0); }
    else if (e.key === 'End') { e.preventDefault(); focusAt(items.length - 1); }
    else if (e.key === 'Tab') close(false);
  });
  look.addEventListener('click', () => { close(false); appearanceSheet(btn); });
  devices.addEventListener('click', () => close(false));
  mine.addEventListener('click', () => close(false));
  help.addEventListener('click', () => close(false));
  out.addEventListener('click', async () => {
    close(false);
    try { await fetch(`${BASE}/api/session`, { method: 'DELETE', credentials: 'same-origin', headers: { 'X-DOP': '1' } }); } catch { /* signed out here anyway */ }
    me = null;
    showLogin();
  });
  if (umw.open) queueMicrotask(() => { if (!box.isConnected) return; if (hadFocus) items[umw.active]?.focus(); });
  return box;
}
/**
 * One listener for the whole page closes the profile list and the person menu: a press outside the open one (pointer,
 * touch or pen; at once, also while the page is busy) and Esc wherever the focus is. Each render leaves its close
 * function in psw.close / umw.close, so it is always the menu on screen now that closes, never one from an older render.
 */
function menuDismiss() {
  const press = (e) => {
    for (const [st, sel] of [[psw, '[data-profile-switcher]'], [umw, '[data-user-menu]']]) {
      if (!st.open || !st.close) continue;
      const box = document.querySelector(sel);
      if (!box || !box.contains(e.target)) st.close(false);
    }
  };
  document.addEventListener('pointerdown', press, true);
  document.addEventListener('mousedown', press, true);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    for (const [st, sel] of [[psw, '[data-profile-switcher]'], [umw, '[data-user-menu]']]) {
      if (!st.open || !st.close) continue;
      e.preventDefault();
      // back to the button when the focus was in that menu
      st.close(!!document.activeElement?.closest?.(sel));
    }
  });
}
menuDismiss();
/** The menu row on a phone scrolls sideways: fade an edge only where more items are hidden there. */
function navEdges(nav) {
  const max = nav.scrollWidth - nav.clientWidth;
  nav.classList.toggle('fl', max > 1 && nav.scrollLeft > 2);
  nav.classList.toggle('fr', max > 1 && nav.scrollLeft < max - 2);
}
/** After a redraw: the menu row where it was scrolled, the current page brought into view if it is not. */
function navFit(nav, was) {
  if (!nav) return;
  nav.scrollLeft = was || 0;
  const on = nav.querySelector('a.on');
  if (on && nav.scrollWidth > nav.clientWidth) {
    const nr = nav.getBoundingClientRect(), r = on.getBoundingClientRect();
    if (r.left < nr.left || r.right > nr.right) nav.scrollLeft += r.left - nr.left - (nr.width - r.width) / 2;
  }
  nav.addEventListener('scroll', () => navEdges(nav), { passive: true });
  navEdges(nav);
}
addEventListener('resize', () => { const n = document.querySelector('.top nav'); if (n) navEdges(n); });
// ---------------------------------------------------------------- redraws keep what is in the person's hands
/**
 * Every page is built anew with h() and its handlers close over the very nodes they were built with
 * (`const btn = h('button', { onclick: () => act(btn, …) })`). A morph that keeps the old nodes (idiomorph and the like)
 * would leave those handlers working on copies that are not on the page, so the new nodes always go in; what a person
 * holds moves over to them instead, matched by a stable key (see keyOf): the focus and the text selection, typed text,
 * ticks and the choice of a select (live redraws), folds opened or closed by hand and inner scroll positions (any redraw
 * of the same page). A node a view keeps itself (the chat beside the page, the knowledge map) is moved into the new
 * page as it is. A live redraw waits while a mouse button or a finger is down (a click lands where it was pressed) and
 * gives way when it would take text away that the person typed and has not sent.
 */
const handsOn = (() => {
  const FIELD = 'input:not([type=hidden]):not([type=file]), textarea, select, [data-dd]'; // [data-dd]: the page's dropdown (its .value, .disabled)
  const TEXT = (e) => e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color'].includes(e.type));
  // a field's state and the state its page drew it with (`_r0`, set when the page is drawn; a field made later: its defaults)
  const now = (e) => (e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value);
  const drawn = (e) => ('_r0' in e ? e._r0 : e.type === 'checkbox' || e.type === 'radio' ? e.defaultChecked : e.tagName === 'SELECT' ? ([...e.options].find((o) => o.defaultSelected) || e.options[0] || {}).value : e.defaultValue);
  const scrolled = new Set();
  let lastFocus = null, down = 0, page = '', keptScroll = [], navs = 0;
  addEventListener('hashchange', () => { navs++; });
  // when the person last typed into a text field: what was typed after their last action began moves over to the
  // page that action draws (the toast says "done" before that page is on screen; the typing goes on meanwhile)
  const typedAt = new WeakMap();
  addEventListener('input', (e) => { if (e.isTrusted && e.target instanceof Element && e.target.matches(FIELD) && TEXT(e.target)) typedAt.set(e.target, Date.now()); }, true);
  addEventListener('scroll', (e) => { if (e.target instanceof Element) scrolled.add(e.target); }, { capture: true, passive: true });
  addEventListener('focusin', (e) => { lastFocus = e.target; }, true);
  // a blur by the person (a click on nothing) forgets it; moving the node into a new page does not (the page is drawn,
  // and its focus given back, before the check)
  addEventListener('focusout', (e) => { const t = e.target; if (t === lastFocus && !e.relatedTarget) queueMicrotask(() => { if (lastFocus === t && document.activeElement !== t) lastFocus = null; }); }, true);
  addEventListener('pointerdown', () => { down = Date.now(); }, true);
  const up = () => { if (!down) return; down = 0; if (handsOn.owed) { handsOn.owed = false; handsOn.release(); } };
  addEventListener('pointerup', up, true);
  addEventListener('pointercancel', up, true);
  addEventListener('blur', (e) => { if (e.target === window) up(); }); // released outside the window
  /** What tells a node from its siblings: the tag, then its data-key, else its id and its first data-* attribute (the views put the id of what it shows there), name and type. */
  function sig(e) {
    const k = e.getAttribute('data-key');
    if (k !== null) return `${e.tagName}|k=${k}`;
    let s = e.tagName;
    if (e.id) s += `#${e.id}`;
    for (const a of e.attributes) if (a.name.startsWith('data-')) { s += `|${a.name}=${a.value}`; break; }
    const n = e.getAttribute('name'), t = e.getAttribute('type');
    return n || t ? `${s}|${n || ''}|${t || ''}` : s;
  }
  /** The path of a node under the page: at each level its signature and its place among the siblings with the same one. */
  function keyOf(e, root) {
    const path = [];
    for (let x = e; x && x !== root; x = x.parentElement) {
      const s = sig(x);
      let i = 0;
      for (let y = x.previousElementSibling; y; y = y.previousElementSibling) if (sig(y) === s) i++;
      path.push([s, i]);
    }
    return path.reverse();
  }
  /** The node at `path` among `kids` (the top nodes of the new page), or null. */
  function find(kids, path) {
    let at = null, list = kids;
    for (const [s, i] of path) {
      let n = -1;
      at = null;
      for (const c of list) if (sig(c) === s && ++n === i) { at = c; break; }
      if (!at) return null;
      list = at.children;
    }
    return at;
  }
  /**
   * Before: what the person holds on the page now. `live`: redrawn by itself (typed text and ticks move over only then;
   * drawn after the person's own action, only text typed since that action began, `handsOn.since`).
   */
  function take(root, live) {
    const same = page === location.hash;
    const held = { focus: null, fields: [], folds: [], scrolls: [] };
    if (!same) { scrolled.clear(); return held; }
    const a = document.activeElement;
    if (a && a !== document.body && root.contains(a)) held.focus = { key: keyOf(a, root), sel: TEXT(a) && typeof a.selectionStart === 'number' ? [a.selectionStart, a.selectionEnd, a.selectionDirection] : null };
    // a field disabled now is in the middle of its own action (act): the redraw after it shows the outcome
    for (const f of root.querySelectorAll(FIELD)) if (!f.disabled && now(f) !== drawn(f) && (live || (TEXT(f) && (typedAt.get(f) || 0) >= handsOn.since))) held.fields.push({ key: keyOf(f, root), v: now(f), text: TEXT(f), radio: f.type === 'radio' });
    for (const d of root.querySelectorAll('details')) if ('_r0' in d ? d.open !== d._r0 : d.open) held.folds.push({ key: keyOf(d, root), open: d.open });
    for (const e of scrolled) if (e.isConnected && root.contains(e) && (e.scrollTop || e.scrollLeft)) held.scrolls.push({ key: keyOf(e, root), top: e.scrollTop, left: e.scrollLeft });
    scrolled.clear();
    return held;
  }
  /** The new page as drawn, before anything moves over: what it drew each field and fold with (a node kept from the page before keeps its own). */
  function mark(frag) {
    for (const f of frag.querySelectorAll(FIELD)) if (!('_r0' in f)) f._r0 = now(f);
    for (const d of frag.querySelectorAll('details')) if (!('_r0' in d)) d._r0 = d.open;
  }
  /**
   * Draws `kids` as the page in place of what `root` holds and moves over what the person holds. Returns false, drawing
   * nothing, when a live redraw would take away text typed and not sent (its field is not on the new page).
   */
  function draw(root, kids, live) {
    const frag = document.createDocumentFragment();
    frag.append(...kids.filter((k) => k !== null && k !== undefined && k !== false));
    const tops = [...frag.children];
    const held = take(root, live);
    const lost = lastFocus && !lastFocus.isConnected ? lastFocus : null; // moved into the new page (a kept node): its focus went
    const fields = held.fields.map((x) => ({ ...x, el: find(tops, x.key) }));
    if (live && fields.some((x) => x.text && !x.el)) { keptScroll = []; return false; }
    mark(frag);
    // set before the page goes in; told to the new page's handlers after (below), as if the person did it there
    const told = [];
    for (const x of fields) {
      if (!x.el || now(x.el) === x.v) continue;
      if (x.el.type === 'checkbox' || x.el.type === 'radio') x.el.checked = x.v; else x.el.value = x.v;
      if (!x.radio || x.v) told.push(x);
    }
    for (const x of held.folds) { const d = find(tops, x.key); if (d && d.open !== x.open) d.open = x.open; }
    const scrolls = held.scrolls.map((x) => ({ ...x, el: find(tops, x.key) })).filter((x) => x.el);
    const focus = held.focus ? find(tops, held.focus.key) : null;
    root.replaceChildren(frag);
    page = location.hash;
    unpin(root); // the new page is in: its own height from now on (shorter, the browser moves the scroll up as it must)
    // the new page's own state follows (a form's values, a button a tick enables, the picked findings): the events a
    // person's typing or ticking makes; text is not "changed" (that would send it), only typed
    for (const x of told) {
      x.el.dispatchEvent(new Event('input', { bubbles: true }));
      if (!x.text) x.el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    // writes only, after the one change of the page: one layout, when the browser next needs it
    for (const x of scrolls) x.el.scrollTo({ top: x.top, left: x.left, behavior: 'instant' });
    for (const x of scrolls) scrolled.add(x.el);
    for (const [e, top, left] of keptScroll) if (e.isConnected) { e.scrollTo({ top, left, behavior: 'instant' }); scrolled.add(e); }
    keptScroll = [];
    const f = focus || (lost && lost.isConnected && root.contains(lost) && (document.activeElement === document.body || !document.activeElement) ? lost : null);
    if (f && document.activeElement !== f) {
      f.focus({ preventScroll: true });
      const s = held.focus && held.focus.sel;
      if (s && focus && TEXT(f)) try { f.setSelectionRange(s[0], s[1], s[2]); } catch { /* a field without a selection (email, number) */ }
    }
    return true;
  }
  /**
   * Where kept nodes (the chat beside the page, the knowledge map) are now, before a view moves them into its new page:
   * the returned function puts them back when that page is not drawn (held, or it gave way).
   */
  function spot(...nodes) {
    const at = nodes.filter(Boolean).map((n) => [n, n.parentNode, n.nextSibling]);
    // a node out of the page loses its scroll positions: they are read now and set again where it lands
    const sc = [...scrolled].filter((e) => e.isConnected && (e.scrollTop || e.scrollLeft) && at.some(([n]) => n.contains(e))).map((e) => [e, e.scrollTop, e.scrollLeft]);
    keptScroll.push(...sc);
    return () => {
      for (const [n, p, next] of at.reverse()) if (p && p.isConnected && !n.isConnected) p.insertBefore(n, next && next.parentNode === p ? next : null);
      for (const [e, top, left] of sc) if (e.isConnected) e.scrollTo({ top, left, behavior: 'instant' });
      keptScroll = keptScroll.filter((x) => !sc.includes(x));
    };
  }
  /**
   * The page keeps its height while the same page is drawn again (owner 2026-12-27: Knowledge jumped to the top a moment
   * after it opened). A view builds its new page before shell() puts it in, and the nodes it keeps (the knowledge map,
   * the chat beside the page) move into that new page then, out of the document; anything that reads the layout in
   * between (a scroll position, a size) lays out a page without them, shorter than the window's scroll, and the browser
   * moves the scroll up to fit, to the top on a short page; the page that goes in next has its height again, but the
   * scroll stays where it was moved. Held from the start of the redraw (before its data loads) until the new page is in.
   */
  let pinGen = 0, pinned = 0;
  function pin(root) {
    if (!root || page !== location.hash || !root.firstChild) return () => undefined;
    if (!pinned++) root.style.minHeight = `${root.offsetHeight}px`;
    const gen = pinGen;
    return () => { if (gen === pinGen && pinned && !--pinned) root.style.minHeight = ''; };
  }
  function unpin(root) { if (!pinned) return; pinned = 0; pinGen++; root.style.minHeight = ''; }
  /** `navs`: how many times the address changed (a hash change; not a filter's replaceState in place). */
  /** The page on screen now stands for this address (a tab switched in place, pageTabs): its fields move over on the next draw. */
  function follow() { page = location.hash; }
  return { draw, spot, keyOf, find, pin, follow, since: 0, get navs() { return navs; }, owed: false, release: () => undefined, get down() { return !!down && Date.now() - down < 15_000; } };
})();
function shell(content) {
  if (live && held()) { if (handsOn.down) handsOn.owed = true; return; }
  const { view } = route();
  const navWas = document.querySelector('.top nav')?.scrollLeft || 0;
  const link = (v, label, n) => h('a', { href: `#${v}`, 'aria-current': view === v ? 'page' : null, class: view === v || (v === 'inbox' && (view === 'task' || view === 'tasks')) || (v === 'settings' && (view === 'config' || view === 'op')) || (v === 'connections' && (view === 'connection' || view === 'connect' || view === 'sources')) ? 'on' : '' }, ico(ICON[v]), label, n ? h('span', { class: 'n', ...(v === 'connections' ? { title: `${n} failing`, 'data-failing': String(n) } : {}) }, n) : null);
  // the new page goes in whole; the focus, folds, scrolls (and on a live redraw typed text and ticks) move over to it
  const drawnNow = handsOn.draw($app, [
    h('div', { class: 'top', style: colourOf(profiles.find((p) => me && p.name === me.workspace) || {}) },
      h('div', { class: 'brand' }, h('i', { 'aria-hidden': 'true' }), 'dop'),
      // what needs you, then where the data comes from (SPEC §11.0); the pages read less often after them
      h('nav', {}, link('inbox', 'Inbox', inboxCount), link('connections', 'Connections', srcSum ? srcSum.v.failing : 0), link('knowledge', 'Knowledge', knowledgeCount), link('settings', 'Settings')),
      h('div', { class: 'sp' }),
      switcher(),
      // the live dot without a word: the word stays for screen readers and tests (#livetxt)
      h('div', { class: 'live', title: evOpen ? 'live' : 'offline' }, h('span', { class: `dot ${evOpen ? 'on' : ''}`, id: 'livedot', 'aria-hidden': 'true' }), h('span', { id: 'livetxt', class: 'sr' }, evOpen ? 'live' : 'offline')),
      me ? prodBell() : null,
      // the theme is in the person's menu (Haze, Dusk, Day, System): one button less in the bar (owner 2026-12-22)
      killButton(),
      userMenu()),
    h('main', {}, killed ? h('div', { class: 'kill', role: 'status', 'data-killed': '' }, h('span', {}, `Kill switch is on: ${killed.reason}. No command runs and no credential is minted in this workspace.`), killOffButton()) : null,
      licenceBanner(), credsFileBanner(), updateBanner(), settingsWrap(content))], live);
  if (!drawnNow) return; // typed text would go: this live redraw gives way, as when the person holds the page
  navFit($app.querySelector('.top nav'), navWas);
  placeProd();
  nav.drawn();
  fitChats();
}
/** The numbers on the menu's Knowledge and Sources items, painted in place (they are read beside the page). */
function paintMenuCounts() {
  const navEl = document.querySelector('.top nav');
  if (!navEl) return;
  for (const [v, n] of [['knowledge', knowledgeCount], ['connections', srcSum ? srcSum.v.failing : 0]]) {
    const a = navEl.querySelector(`a[href="#${v}"]`);
    if (!a) continue;
    let b = a.querySelector(':scope > .n');
    if (!n) { if (b) b.remove(); continue; }
    if (!b) { b = h('span', { class: 'n' }); a.append(b); }
    if (b.textContent !== String(n)) b.textContent = String(n);
    if (v === 'connections') { b.title = `${n} failing`; b.dataset.failing = String(n); }
  }
}
/**
 * A chat beside a page fits the window (owner 2026-12-22, "the chat is too low, I have to scroll"): it sits under the
 * top bar, its conversation scrolls inside and its input is always on screen. --toph is the bar's real height (it wraps
 * on narrow screens); a sticky chat gets the height from where it starts to the window's bottom, so the page above it
 * (the Inbox's tabs, a job's header) never pushes the input out of sight; the drawers and the phone sheet are fixed.
 */
function fitChats() {
  const bar = document.querySelector('.top');
  const th = bar && getComputedStyle(bar).position !== 'static' ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0;
  document.documentElement.style.setProperty('--toph', `${th}px`);
  for (const el of document.querySelectorAll('.sidechat')) {
    if (getComputedStyle(el).position !== 'sticky') { if (el.style.height) el.style.height = ''; continue; }
    const want = `${Math.max(260, Math.floor(innerHeight - Math.max(el.getBoundingClientRect().top, th)))}px`;
    if (el.style.height !== want) el.style.height = want;
  }
}
let fitOwed = false;
const fitSoon = () => { if (fitOwed) return; fitOwed = true; requestAnimationFrame(() => { fitOwed = false; fitChats(); }); };
addEventListener('scroll', fitSoon, { passive: true });
addEventListener('resize', fitSoon);
if (typeof ResizeObserver === 'function') new ResizeObserver(fitSoon).observe(document.body);

/**
 * The kill switch (SPEC §11.0): a small "Stop everything" in the top bar of every page, one click and keyboard reachable;
 * it opens a dialog that needs a reason. While it is on, the banner on every page has Turn off instead.
 */
function killButton() {
  if (!me || killed) return null;
  return h('button', { class: 'btn bad killbtn', 'data-kill-open': '', 'aria-haspopup': 'dialog', title: 'Stop everything in this workspace: no command runs and no credential is minted until it is turned off', onclick: (e) => killDialog(e.currentTarget) }, 'Stop everything');
}
function killOffButton() {
  const b = h('button', { class: 'btn', 'data-kill-off': '' }, 'Turn off');
  b.addEventListener('click', () => act(b, async () => { killed = (await api('POST', '/api/kill', { on: false })).killed; }, 'kill switch off'));
  return b;
}
function killDialog(from) {
  const reason = h('textarea', { id: 'killwhy', rows: '2', 'aria-required': 'true', placeholder: 'what goes wrong', 'data-kill-reason': '' });
  const go = h('button', { class: 'btn bad', disabled: '', 'data-kill-confirm': '' }, 'Stop everything');
  const cancel = h('button', { class: 'btn', 'data-kill-cancel': '' }, 'Cancel');
  const d = h('dialog', { class: 'killdlg', 'data-kill-dialog': '', 'aria-labelledby': 'killttl', 'aria-describedby': 'killtxt' },
    h('h2', { id: 'killttl' }, 'Stop everything in this workspace?'),
    h('p', { id: 'killtxt' }, 'No command runs and no credential is minted until someone turns it off. Everything else stays: tasks, approvals, settings.'),
    h('label', { for: 'killwhy' }, 'Reason (needed, kept in the history)'), reason,
    h('div', { class: 'row' }, go, cancel));
  reason.addEventListener('input', () => { go.disabled = !reason.value.trim(); });
  cancel.addEventListener('click', () => d.close());
  d.addEventListener('close', () => { d.remove(); const back = from && from.isConnected ? from : document.querySelector('[data-kill-off], [data-kill-open]'); if (back) back.focus(); });
  go.addEventListener('click', () => act(go, async () => { killed = (await api('POST', '/api/kill', { on: true, reason: reason.value.trim() })).killed; d.close(); }, 'kill switch on'));
  document.body.append(d);
  d.showModal();
  reason.focus();
}

/** The licence (DOP_LICENCE_CHECK=1): trial days left, the last month of a licence, or read-only. Nothing when off. */
/**
 * A new dop is out (GET /api/release, asked by the server at most once a day): one quiet line above the page, "dop X
 * is out", What's new (the release notes, "needs a step from you" first) and how to update this install: the command
 * for dop on a laptop, the guide for Kubernetes. Dismissed per version; your menu → Appearance → New versions turns it
 * off, and then the dashboard does not ask at all. An air-gapped server (DOP_AIR_GAPPED=1) never asks.
 */
let relNow = null, relOpen = false;
const updateNoticeOn = () => localStorage.getItem('dop-update-notice') !== '0';
async function loadRelease() {
  if (!me || !updateNoticeOn()) { relNow = null; paintRelease(); return; }
  try { relNow = await api('GET', '/api/release'); } catch { relNow = null; }
  paintRelease();
}
function updateBanner() {
  const r = relNow;
  if (!r || !r.newer || !r.latest || !updateNoticeOn() || localStorage.getItem('dop-update-seen') === r.latest) return null;
  const notes = h('ul', { class: 'upd-notes', id: 'updnotes', 'data-update-notes': '', hidden: relOpen ? null : '' },
    (r.notes || []).length ? r.notes.flatMap((n) => [h('li', { class: 'upd-v' }, `${n.version}${n.date ? ` · ${n.date}` : ''}`),
      ...n.items.filter((i) => i.step).map((i) => h('li', { class: 'upd-step', 'data-update-step': '' }, /needs a step from you/i.test(i.title) ? i.title : `Needs a step from you: ${i.title}`)),
      ...n.items.filter((i) => !i.step).map((i) => h('li', {}, i.title))])
      : [h('li', { class: 'upd-v' }, 'The release notes are in CHANGELOG.md of the release.')]);
  const steps = (r.notes || []).reduce((k, n) => k + n.items.filter((i) => i.step).length, 0);
  const what = h('button', { type: 'button', class: 'btn ghost small', 'aria-expanded': String(relOpen), 'aria-controls': 'updnotes', 'data-update-what': '' }, "What's new");
  what.addEventListener('click', () => { relOpen = !relOpen; notes.hidden = !relOpen; what.setAttribute('aria-expanded', String(relOpen)); });
  const cmd = r.command || null;
  const how = cmd
    ? [h('span', {}, 'Update:'), h('code', { 'data-update-cmd': '' }, cmd), h('button', { type: 'button', class: 'btn ghost small', 'data-update-copy': '', onclick: async () => { try { await navigator.clipboard.writeText(cmd); toast('copied'); } catch { toast('select and copy it by hand'); } } }, 'Copy')]
    : [h('a', { href: '#help/data', 'data-update-how': r.install || '' }, 'How to update'), h('span', { class: 'muted' }, `(${r.docs || 'docs/upgrade.md'})`)];
  const hide = h('button', { type: 'button', class: 'btn ghost small', 'aria-label': `Hide until the next version after ${r.latest}`, 'data-update-dismiss': '' }, 'Dismiss');
  hide.addEventListener('click', () => { localStorage.setItem('dop-update-seen', r.latest); paintRelease(); toast('Hidden until the next version. Your menu → Appearance → New versions turns these off.'); });
  return h('div', { class: 'updban', role: 'status', 'data-update-banner': r.latest, 'data-install': r.install || '' },
    h('span', {}, h('b', {}, `dop ${r.latest} is out`), ` (you run ${r.current})${steps ? ` · ${steps} change${steps === 1 ? ' needs' : 's need'} a step from you` : ''}`),
    what, ...how, h('span', { class: 'sp' }), hide, notes);
}
/** The line in place on the page there is (no redraw): after the kill switch and the licence lines, before the page. */
function paintRelease() {
  for (const x of document.querySelectorAll('main > [data-update-banner]')) x.remove();
  const b = updateBanner(); const m = $app && $app.querySelector('main');
  if (!b || !m) return;
  const before = [...m.children].filter((x) => x.matches('.kill, [data-licence]')).pop();
  if (before) before.after(b); else m.prepend(b);
}
/** A locked credentials file (dop local up --creds-file): on every page until a person enters its password. */
function credsFileBanner() {
  const c = me && me.credsFile;
  if (!c || !c.locked) return null;
  return h('div', { class: 'od-banner bad', role: 'status', 'data-credsfile-banner': c.name },
    h('b', {}, `Credentials file ${c.name} is locked`), `: its ${many(c.count, 'sign-in')} cannot be used until a person enters its password. `,
    h('a', { href: '#inbox/needs', 'data-credsfile-banner-go': '' }, 'Unlock in the Inbox →'));
}
function licenceBanner() {
  const l = me && me.licence;
  if (!l || l.mode === 'off') return null;
  if (l.mode === 'expired') return h('div', { class: 'kill', 'data-licence': 'expired' }, `Read-only: ${l.why}. Everything can be read and exported; no new work is taken.`);
  if (l.mode === 'trial') return h('div', { class: 'card', 'data-licence': 'trial' }, `Trial: ${l.daysLeft} day${l.daysLeft === 1 ? '' : 's'} left. Then dop turns read-only until a licence is installed (dop admin licence install <file>).`);
  if (l.mode === 'licensed' && l.daysLeft <= 30) return h('div', { class: 'card', 'data-licence': 'ending' }, `The licence of ${l.customer} ends on ${l.expires} (${l.daysLeft} days).`);
  return null;
}

// ---------------------------------------------------------------- the production bell (SPEC §11.6)
/**
 * A bell in the top bar of every page, next to the live dot: grey while production is fine, red with the count (and a
 * gentle pulse, none under reduced motion) while anything is wrong with it, amber when only staging has problems.
 * A click opens "Production": what, where, since, severity, a link, Discuss / Fix / Mute; "All clear since …" when
 * fine. While red the tab's title starts with "● " and the favicon gets a dot. Code only: /api/prod costs nothing.
 */
let prodNow = null;
/** When prodNow was read (0: read it again before the next page; a change of any kind forgets it). */
let prodAt = 0;
let prodOpen = false;
let prodT = null;
const BELL_ICON = 'M8 2.2a3.8 3.8 0 0 0-3.8 3.8v2.6L2.6 11h10.8l-1.6-2.4V6A3.8 3.8 0 0 0 8 2.2zM6.6 13.2a1.5 1.5 0 0 0 2.8 0';
const PROD_KIND = { alert: 'alert', probe: 'probe', silent: 'silent', source: 'source', ward: 'Ward', skt: 'SKT', task: 'dop task', question: 'dop question' };
const PROD_MUTE = [['1h', '1 hour'], ['4h', '4 hours'], ['1d', '1 day'], ['7d', '7 days'], ['changed', 'Until it changes']];
const prodRed = () => !!(prodNow && prodNow.status === 'red');
/** Read /api/prod again (the server checks at most every 30 s) and paint the bell, the title and the favicon in place. */
async function loadProd(byTimer) {
  const was = prodRed();
  try { prodNow = await api('GET', '/api/prod?limit=200'); prodAt = Date.now(); } catch (e) { if (e.message === 'sign in') throw e; return; }
  paintProd();
  // the Inbox pins (or drops) the Production row and every count of Needs you takes it in or out when the bell turns
  // red (or back) between two pages: the page is drawn again, unless a hand is on it
  if (byTimer && was !== prodRed() && !held()) refresh(true);
}
function prodTimer() { clearInterval(prodT); prodT = setInterval(() => { if (me && !document.hidden) loadProd(true).catch(() => null); }, 30e3); }
const prodCount = (v) => (!v ? 0 : v.status === 'red' ? v.count : v.status === 'amber' ? v.staging : 0);
const prodLabel = (v) => {
  const n = prodCount(v);
  return !v ? 'Production: not checked yet' : v.status === 'red' ? `Production: ${n} problem${n === 1 ? '' : 's'}${v.staging ? `, staging: ${v.staging}` : ''}` : v.status === 'amber' ? `Production is fine; staging: ${n} problem${n === 1 ? '' : 's'}` : 'Production: all clear';
};
function prodBell() {
  const v = prodNow;
  const st = v ? v.status : 'grey';
  const n = prodCount(v);
  const btn = h('button', { type: 'button', class: `bell ${st}`, id: 'prodbell', 'data-prod-bell': st, 'data-n': String(n), 'aria-haspopup': 'true', 'aria-expanded': String(prodOpen), 'aria-controls': 'prodpanel', 'aria-label': prodLabel(v), title: prodLabel(v),
    onclick: () => { prodOpen = !prodOpen; paintProd(true); if (prodOpen) { const p = document.getElementById('prodpanel'); if (p) p.focus(); } } },
  ico(BELL_ICON, 16), n ? h('span', { class: 'bn', 'aria-hidden': 'true' }, String(n)) : null);
  return h('div', { class: 'bellw', 'data-prod': '' }, btn, prodOpen ? prodPanel() : null);
}
/** The bell, the panel, the tab title and the favicon follow prodNow; an open Mute form is never redrawn under the hands. */
function paintProd(force) {
  const w = document.querySelector('.top [data-prod]');
  const busy = !force && w && w.querySelector('[data-mute-form], [data-fix-no-intake]');
  if (w && !busy) w.replaceWith(prodBell());
  else if (w) { const b = w.querySelector('#prodbell'); const nb = prodBell().querySelector('#prodbell'); if (b && nb) b.replaceWith(nb); }
  placeProd();
  const red = prodRed();
  const t = document.title.replace(/^● /, '');
  document.title = red ? `● ${t}` : t;
  for (const l of document.querySelectorAll('link[rel=icon]')) {
    if (!l.dataset.href) l.dataset.href = l.getAttribute('href');
    l.setAttribute('href', red ? PROD_FAVICON : l.dataset.href);
  }
}
const PROD_FAVICON = `data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='#17181a'/><path d='M16 8.5A7.5 7.5 0 1 0 23.5 16' fill='none' stroke='#fff' stroke-width='3' stroke-linecap='round'/><circle cx='24' cy='8' r='7' fill='#e5484d' stroke='#17181a' stroke-width='2'/></svg>")}`;
const prodSince = (p) => p.since || p.firstSeen;
/** One problem: what, where, since, severity, the link; Discuss (its finding's or its task's chat), Fix (a finding), Mute. */
function prodItem(p, muted) {
  const slot = h('div', {});
  const mute = muted ? h('button', { type: 'button', class: 'btn ghost', 'data-prod-unmute': p.id, onclick: () => act(mute, async () => { await api('POST', '/api/prod/unmute', { id: p.id }); await loadProd(); }, 'Unmuted: it is back on the bell') }, 'Unmute')
    : h('button', { type: 'button', class: 'btn', 'data-prod-mute': p.id, onclick: () => { slot.replaceChildren(muteForm([], false, () => slot.replaceChildren(), { options: PROD_MUTE, mode: '1h',
      submit: async (reason, mode) => { await api('POST', '/api/prod/mute', { id: p.id, reason, for: mode }); toast(`Muted: ${p.title}`); await loadProd(); } })); } }, 'Mute');
  const discuss = p.finding ? h('button', { type: 'button', class: 'btn', 'data-prod-discuss': p.id, onclick: () => { if (prodOpen) { prodOpen = false; paintProd(true); } discussFinding(p.finding); } }, 'Discuss')
    : p.task ? h('a', { class: 'btn', href: `#task/${encodeURIComponent(p.task)}`, 'data-prod-discuss': p.id, onclick: () => { prodOpen = false; } }, 'Discuss') : null;
  const fix = p.fixTask ? h('a', { class: 'btn', href: `#task/${encodeURIComponent(p.fixTask)}`, 'data-prod-fix-task': p.fixTask, onclick: () => { prodOpen = false; } }, `Task ${p.fixTask}${p.fixTaskState ? ` · ${p.fixTaskState}` : ''}`)
    : p.finding && !muted ? h('button', { type: 'button', class: 'btn pri', 'data-prod-fix': p.id, 'data-fix-kind': p.fixKind || '', title: fixTitle(p.fixKind), onclick: () => fixFinding(fix, p.finding, { slot, after: () => loadProd() }) }, 'Fix') : null;
  const link = /^#|^https:\/\//.test(p.link || '') ? h('a', { href: p.link, 'data-prod-link': p.id, ...(p.link.startsWith('https:') ? { target: '_blank', rel: 'noopener noreferrer' } : { onclick: () => { prodOpen = false; } }) }, 'Open ↗') : null;
  return h('li', { class: `pitem ${p.env}`, 'data-prod-item': p.id, 'data-env': p.env, 'data-kind': p.kind },
    h('div', { class: 'pt' }, h('span', { class: `psev ${p.severity}` }, p.severity), p.env !== 'production' ? h('span', { class: 'penv' }, p.env) : null, h('b', {}, p.title)),
    h('div', { class: 'pm' }, `${p.where} · ${PROD_KIND[p.kind] || p.kind}${p.source ? ` from ${p.source}` : ''} · since ${ago(prodSince(p))}`, muted ? ` · muted by ${p.muted.by}, ${p.muted.forText}: “${p.muted.reason}”` : ''),
    h('div', { class: 'pa' }, link, discuss, fix, mute), slot);
}
function prodPanel() {
  const v = prodNow;
  const st = v ? v.status : 'grey';
  const items = v ? v.problems : [];
  const prodItems = items.filter((p) => p.env === 'production');
  const stage = items.filter((p) => p.env !== 'production');
  const group = (label, xs, key) => h('section', { class: `pgroup ${key}`, 'data-prod-group': key }, h('h3', {}, `${label} (${xs.length})`), GK.list(h('ul', { class: 'plist', 'data-prod-list': '' }), xs, (p) => prodItem(p, false), { key: `prod-${key}`, page: 25, wrap: (b) => h('li', { class: 'pmore' }, b) }));
  const body = !v ? [h('p', { class: 'pfoot' }, 'Not checked yet.')]
    : [items.length ? h('div', {}, prodItems.length ? group('Production', prodItems, 'production') : null, stage.length ? group('Staging', stage, 'staging') : null)
      : h('p', { class: 'pclear', 'data-prod-clear': '' }, ico(ICON.ok, 16), `All clear since ${new Date(v.since).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} (${ago(v.since).replace(' ago', '')})`),
    v.muted.length ? h('details', { 'data-prod-muted': '' }, h('summary', {}, `Muted (${v.muted.length})`), GK.list(h('ul', { class: 'plist' }), v.muted, (p) => prodItem(p, true), { key: 'prod-muted', page: 25, wrap: (b) => h('li', { class: 'pmore' }, b) })) : null,
    h('p', { class: 'pfoot' }, v.production.length ? `Watching ${v.production.length} production place${v.production.length === 1 ? '' : 's'}` : 'No place is marked production yet: set the environment on a server\'s or a cluster\'s Status tab', v.pending ? ` · ${v.pending} seen once, waiting for the next check` : '', ` · checked ${ago(v.checkedAt)} · `, h('a', { href: SRV_HOME, 'data-prod-places': '', onclick: () => { prodOpen = false; } }, 'Servers & clusters'))];
  const panel = h('div', { class: 'prodpanel', id: 'prodpanel', role: 'dialog', 'aria-label': 'Production', tabindex: '-1', 'data-prod-panel': st },
    h('h2', {}, ico(BELL_ICON, 16), 'Production', h('span', { class: `pst ${st}` }, st === 'red' ? `${v.count} problem${v.count === 1 ? '' : 's'}` : st === 'amber' ? 'staging only' : 'all clear')), ...body);
  return panel;
}
/** On a phone the panel is fixed across the screen: just below the bell's row, as tall as the screen allows. */
function placeProd() {
  const p = document.getElementById('prodpanel');
  const b = document.getElementById('prodbell');
  if (!p || !b) return;
  if (innerWidth > 860) { p.style.top = ''; p.style.maxHeight = ''; return; }
  const r = b.getBoundingClientRect();
  p.style.top = `${Math.round(r.bottom + 8)}px`;
  p.style.maxHeight = `${Math.max(200, Math.round(innerHeight - r.bottom - 20))}px`;
}
/** Discuss a finding where the person is (owner 2026-12-25): the Inbox's chat column on the right when the page has one, else the chat drawer over this page; never another page. */
function discussFinding(id) {
  setTimeout(() => {
    const sc = sideChat && sideChat.key === 'inbox' && document.contains(sideChat.panel.el) ? sideChat.panel : null;
    if (!sc) { discuss({ id }); return; }
    inboxSel = `finding:${id}`;
    markSel();
    sc.openContext(inboxSel);
    sc.reveal();
  }, 0);
}
/** The bell closes on a press outside it and on Esc (back to the bell). */
(function prodDismiss() {
  const close = (focus) => { if (!prodOpen) return; prodOpen = false; paintProd(true); if (focus) { const b = document.getElementById('prodbell'); if (b) b.focus(); } };
  const press = (e) => { if (prodOpen && !e.target.closest('[data-prod]') && !e.target.closest('dialog')) close(false); };
  document.addEventListener('pointerdown', press, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && prodOpen && !e.defaultPrevented) { e.preventDefault(); close(!!document.activeElement?.closest?.('[data-prod]')); } });
})();
/** The time ranges of the timeline (core day-range.ts): bars of an hour, 6 hours, a day; the ranges of before read as 24h. */
const DAY_RANGE = [['24h', '24 h', 'The last 24 hours'], ['7d', '7 days', 'The last 7 days'], ['30d', '30 days', 'The last 30 days']];
const dayRangeOf = (v) => (DAY_RANGE.some((x) => x[0] === v) ? v : '24h');
function ticketLink(f) {
  return f.ticketUrl && /^https:\/\//.test(f.ticketUrl) ? h('a', { class: 'btn', href: f.ticketUrl, target: '_blank', rel: 'noopener', 'data-ticketed': f.ticket }, `Ticket ${f.ticket}`)
    : h('span', { class: 'pill ok', 'data-ticketed': f.ticket }, `Ticket ${f.ticket}`);
}
// ---- finding actions (SPEC §5.11.5): Mute, Ticket and Fix on every finding card, one at a time or several at once.
// Only a person signed in acts (the click is the person's decision); core refuses an API token or an agent.
const MUTE_FOR = [['1d', '1 day'], ['7d', '7 days'], ['30d', '30 days'], ['changed', 'Until it changes'], ['forever', 'Forever']];
/** What Fix does: an ops task for a server or a cluster, else a ticket its intake turns into a pull request. */
function fixTitle(kind) {
  return kind === 'ops' ? 'An ops task in dop now: it diagnoses the server or the cluster with read-only commands and proposes each change for your approval; no ticket, no pull request'
    : 'A dop task now: it proposes the fix as a pull request; nothing is applied without approval';
}
/**
 * Fix on one finding. No intake watches its service's repository: say so where the button is, with "Start an ops task"
 * instead (and the repositories an intake reads, to file it with Ticket). `o.slot`: where that panel goes; `o.show`,
 * `o.close`: put it there in place of the buttons and back (a finding card); `o.after`: reload what shows the finding.
 */
async function fixFinding(btn, id, o) {
  const { slot, after, show, close } = o;
  const done = (x) => {
    toast(x.already ? `Task ${x.task} works it already` : x.kind === 'ops' ? `Task ${x.task} started: it checks with read-only commands and asks you before any change` : `Task ${x.task} started: it proposes the fix as a pull request`);
    if (close) close(); else slot.replaceChildren();
    if (after) after(); refresh();
  };
  btn.disabled = true;
  try { done((await findingAct('fix', [id])).results[0]); } catch (e) {
    if (!(e.body && e.body.noIntake)) { failed(e); return; }
    const ops = h('button', { type: 'button', class: 'btn pri', 'data-fix-ops': id, onclick: async () => {
      ops.disabled = true;
      try { done((await findingAct('fix', [id], { ops: true })).results[0]); } catch (x) { ops.disabled = false; failed(x); }
    } }, 'Start an ops task');
    const panel = h('div', { class: 'fpanel', role: 'alert', 'data-fix-no-intake': id },
      h('p', {}, e.message),
      e.body.options && e.body.options.length ? h('p', { class: 'muted small' }, `Repositories an intake reads: ${e.body.options.join(', ')} (Ticket files it in one of them).`) : null,
      h('div', { class: 'row' }, ops, h('button', { type: 'button', class: 'btn', 'data-fix-close': id, onclick: () => (close ? close() : slot.replaceChildren()) }, 'Close')));
    if (show) show(panel); else slot.replaceChildren(panel);
  } finally { btn.disabled = false; }
}
async function findingAct(action, ids, body) {
  return api('POST', '/api/findings/act', { action, ids, ...(body || {}) });
}
/** The mute form: a reason (required), how long, and for Ward "in the cluster too". `ids` may be several (bulk). */
/** `o.options`, `o.mode`, `o.submit(reason, mode)`: the same form for another kind of thing (a production problem). */
function muteForm(ids, ward, done, o = {}) {
  let mode = o.mode || '7d';
  const reason = h('input', { type: 'text', maxlength: '200', 'aria-required': 'true', placeholder: 'why it can wait (required)', 'aria-label': 'Why it is muted', 'data-mute-reason': '' });
  const btns = (o.options || MUTE_FOR).map(([v, t]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(v === mode), 'data-mute-for': v, onclick: (e) => { mode = v; for (const b of btns) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } }, t));
  const cl = ward ? h('input', { type: 'checkbox', 'data-mute-cluster': '' }) : null;
  const err = h('div', { class: 'ferr', role: 'alert' });
  const go = h('button', { class: 'btn pri', type: 'submit', 'data-mute-go': '' }, ids.length > 1 ? `Mute ${ids.length}` : 'Mute');
  const form = h('form', { class: 'fpanel', 'data-mute-form': '', onsubmit: async (e) => {
    e.preventDefault();
    if (!reason.value.trim()) { err.textContent = 'Say why it can wait: the reason is kept with the mute.'; reason.focus(); return; }
    go.disabled = true;
    try {
      if (o.submit) { await o.submit(reason.value.trim(), mode); done(); return; }
      const r = await findingAct('mute', ids, { reason: reason.value.trim(), for: mode, ...(cl && cl.checked ? { cluster: true } : {}) });
      const bad = r.results.filter((x) => !x.ok);
      const ct = r.results.map((x) => x.clusterTask).filter(Boolean);
      const muted = r.results.filter((x) => x.ok).map((x) => x.id);
      // several at once (the bulk bar): one Undo unmutes the whole batch
      const undo = o.undo && muted.length ? async () => { try { await findingAct('unmute', muted); toast(`Undone: ${muted.length} unmuted`); } catch (x) { toast(x.message); } refresh(); } : undefined;
      toast(`Muted ${r.results.length - bad.length}${bad.length ? `; ${bad.length} refused: ${bad[0].error}` : ''}${ct.length ? ` · ${ct.join(', ')} proposes the annotation as a pull request` : ''}`, undo);
      findingPicked.clear();
      done(); refresh();
    } catch (x) { err.textContent = x.message; go.disabled = false; }
  } },
  h('label', { class: 'fl' }, h('span', {}, 'Why'), reason),
  h('div', { class: 'fdur', role: 'group', 'aria-label': 'How long' }, h('span', { class: 'muted small' }, 'How long'), btns),
  ward ? h('label', { class: 'fchk' }, cl, h('span', {}, 'Mute in the cluster too: a task proposes Ward\'s ignore annotation as a pull request (never applied here)')) : null,
  h('div', { class: 'row' }, go, h('button', { class: 'btn', type: 'button', onclick: done }, 'Cancel')), err);
  setTimeout(() => reason.focus(), 0);
  return form;
}
/** Findings ticked for Mute / Ticket each, by page and id: kept through redraws, dropped when acted on or cleared. */
const findingPicked = new Set();
const FD_HOME = '#inbox/findings';
/** Settings → AI → Findings → tickets (owner 2026-12-27: it belongs with AI). */
const FT_HOME = '#settings/ai/findings-tickets';

// ---------------------------------------------------------------- SQL changes (sql_query): approval cards
const SQL_KW = new Set('SELECT FROM WHERE AND OR NOT IN IS NULL AS ON JOIN LEFT RIGHT INNER OUTER FULL CROSS GROUP BY ORDER HAVING LIMIT OFFSET INSERT INTO VALUES UPDATE SET DELETE MERGE USING WITH RETURNING CREATE ALTER DROP TABLE INDEX CONCURRENTLY VIEW SCHEMA DATABASE TRUNCATE GRANT REVOKE TO VACUUM ANALYZE REINDEX EXPLAIN DISTINCT UNION ALL CASE WHEN THEN ELSE END BETWEEN LIKE ILIKE EXISTS PRIMARY KEY FOREIGN REFERENCES DEFAULT CONSTRAINT UNIQUE CHECK ADD COLUMN RENAME CASCADE IF REPLACE TRUE FALSE INTERVAL LIMIT DESC ASC'.split(' '));
/** SQL as text nodes and spans (keywords, strings, numbers, comments): never HTML. */
function sqlNodes(sql) {
  const out = [];
  const re = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^']|'')*'?|\$[A-Za-z_]*\$[\s\S]*?\$[A-Za-z_]*\$)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)/g;
  let at = 0;
  for (const m of sql.matchAll(re)) {
    if (m.index > at) out.push(sql.slice(at, m.index));
    if (m[1]) out.push(h('span', { class: 'cm' }, m[1]));
    else if (m[2]) out.push(h('span', { class: 'str' }, m[2]));
    else if (m[3]) out.push(h('span', { class: 'num' }, m[3]));
    else if (SQL_KW.has(m[4].toUpperCase())) out.push(h('span', { class: 'kw' }, m[4]));
    else out.push(m[4]);
    at = m.index + m[0].length;
  }
  if (at < sql.length) out.push(sql.slice(at));
  return out;
}
const SQL_STATE = { pending: ['you', 'waits for approval'], running: ['wt', 'running'], done: ['ok', 'done'], failed: ['bad', 'failed'], rejected: ['', 'rejected'], unknown: ['bad', 'approved, not known if it ran'] };
/** One proposed SQL change: what runs where, as whom, the estimate and the bound; Approve or Reject while it waits. */
function sqlCard(c) {
  const [tone, label] = SQL_STATE[c.state] || ['', c.state];
  const e = c.estimate || {};
  const est = [e.dryRunRows !== undefined ? `dry run: ${many(e.dryRunRows, 'row')} changed, rolled back` : '', e.planRows !== undefined ? `plan: about ${many(e.planRows, 'row')}` : '', e.expectRows !== undefined ? `the agent expects ${many(e.expectRows, 'row')}` : ''].filter(Boolean).join(' · ');
  const mine = me && c.by === me.name;
  let act0 = null;
  if (c.state === 'pending') {
    const comment = h('input', { type: 'text', placeholder: 'comment (needed to reject)', 'aria-label': 'comment', 'data-sql-comment': c.id });
    const ok = h('button', { class: 'btn pri', 'data-sql-approve': c.id }, 'Approve');
    const no = h('button', { class: 'btn bad', 'data-sql-reject': c.id }, 'Reject');
    ok.addEventListener('click', () => act(ok, () => api('POST', `/api/db/changes/${c.id}/approve`, { comment: comment.value || undefined }), `${c.id} approved: core runs it`));
    no.addEventListener('click', () => act(no, () => api('POST', `/api/db/changes/${c.id}/reject`, { comment: comment.value }), `${c.id} rejected`));
    act0 = mine && anyoneYou() ? [selfNote(), h('div', { class: 'row' }, ok, no, comment)]
      : mine && c.fourEyes
      ? (soloYou() ? soloApprove(c.id, (confirm) => api('POST', `/api/db/changes/${c.id}/approve`, { solo: true, confirm }), `${c.id} self-approved (solo owner): core runs it`)
        : h('div', { class: 'row muted', 'data-sql-wait': c.id }, 'A second person approves this: you asked for it.'))
      : h('div', { class: 'row' }, ok, no, comment);
  }
  return h('div', { class: 'card sqlcard', 'data-sqlchange': c.id, 'data-state': c.state },
    h('div', { class: 'hd' }, h('span', { class: 'ti' }, `SQL change: ${c.kind}`), h('span', { class: 'tier W1' }, 'W1'), c.production ? h('span', { class: 'env prod' }, 'production') : c.env ? h('span', { class: 'env' }, c.env) : null,
      h('span', { class: `pill ${tone}`, 'data-sql-state': c.state }, label), h('span', { class: 'muted small' }, c.id)),
    h('pre', { class: 'sql', 'data-sql': '' }, sqlNodes(c.sql)),
    h('dl', {}, h('dt', {}, 'Server'), h('dd', {}, `${c.server} (${c.type}${c.host ? `, ${c.host}` : ''})`), h('dt', {}, 'Database'), h('dd', {}, c.database),
      h('dt', {}, 'Runs as'), h('dd', {}, c.user), h('dt', {}, 'Estimate'), h('dd', { 'data-sql-estimate': '' }, est || 'none'),
      h('dt', {}, 'Bound'), h('dd', { 'data-sql-bound': '' }, c.bound === null ? (c.transactional ? 'none: it changes no rows' : 'none: it runs outside a transaction and cannot be rolled back') : `stopped and rolled back above ${many(c.bound, 'row')}`),
      h('dt', {}, 'Asked by'), h('dd', {}, `${c.by}${c.task ? ` · ${c.task}` : ''}`),
      c.why ? [h('dt', {}, 'Why'), h('dd', {}, c.why)] : null,
      e.note ? [h('dt', {}, 'Note'), h('dd', {}, e.note)] : null,
      c.decided ? [h('dt', {}, c.decided.decision === 'approved' ? 'Approved' : 'Rejected'), h('dd', {}, `${c.decided.by}${c.decided.self ? ' (self-approved, solo owner)' : ''}${c.decided.comment ? `: ${c.decided.comment}` : ''}`)] : null,
      c.result ? [h('dt', {}, 'Result'), h('dd', { 'data-sql-result': '' }, c.result.text)] : null),
    act0);
}

// ---------------------------------------------------------------- chat
let chatDraw = null; // redraws what the chat beside the page shows (a conversation or the list), so a question being typed stays
let sideChat = null; // the chat beside the Inbox or a task ({ key, panel }): kept while that page redraws, so its scroll, draft and focus stay
let drawerChat = null; // the chat of a finding (or a node) over a page without the Inbox column
let chatWant = null; // an old #chat/<id> link: the Inbox opens that conversation
let chatDraftBack = false; // the kept draft went back into a chat already (once a page load)
let chatSheetOnce = false; // #chat on a phone: the Inbox opens with its chat sheet open (wider it is full width)
let inboxSel = null; // the Inbox item whose chat is open (its context); null: the list of conversations
/** Markdown of an answer as elements: the text never becomes HTML, and nothing is loaded or linked. */
function rich(text, o = {}) {
  const out = [];
  // links only where asked (a decision's context): https only, opened apart, never sending this page as the referrer
  const ext = (s) => (!o.links ? [s] : s.split(/(\[[^\]\n]+\]\(https:\/\/[^)\s]+\)|https:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/).filter(Boolean).map((x) => {
    const md = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/.exec(x);
    const url = md ? md[2] : /^https:\/\//.test(x) ? x : null;
    return url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, md ? md[1] : x) : x;
  }));
  // a link to a fix card of Why tasks fail (the chat's fix_failure; #inbox/failures/ in answers before 2026-12-28): the
  // link, and the card itself below it
  const link = (s) => s.split(/(\[[^\]\n]+\]\(#(?:tasks|inbox)\/failures\/[^)\s]+\))/).filter(Boolean).flatMap((x) => {
    const m = /^\[([^\]]+)\]\(#(?:tasks|inbox)\/failures\/([^)\s]+)\)$/.exec(x);
    return m ? [h('a', { href: `#tasks/failures/${m[2]}`, 'data-fix-link': '' }, m[1]), fixCardLater(decodeURIComponent(m[2]))] : ext(x);
  });
  // references of the knowledge chat ([F8] a fact, [D2] a doc excerpt): a button where the answer says what they are
  const cites = (s) => (!o.cite ? link(s) : s.split(/(\[[FD]\d{1,9}\])/).filter(Boolean).flatMap((x) => { const m = /^\[([FD]\d+)\]$/.exec(x); const b = m && o.cite(m[1]); return b ? [b] : link(x); }));
  // a picture of the ticket kept here (![name](attachment:<id>), the task page): o.media gives its element
  const pics = (s) => (!o.media ? cites(s) : s.split(/(!\[[^\]\n]*\]\(attachment:\d+\))/).filter(Boolean).flatMap((x) => { const m = /^!\[([^\]\n]*)\]\(attachment:(\d+)\)$/.exec(x); return m ? [o.media(m[2], m[1])] : cites(x); }));
  const inline = (s) => s.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).filter(Boolean).flatMap((x) => (/^`.+`$/.test(x) ? [h('code', {}, x.slice(1, -1))] : /^\*\*.+\*\*$/.test(x) ? [h('b', {}, x.slice(2, -2))] : pics(x)));
  text.split(/^```.*$/m).forEach((part, i) => {
    if (i % 2) { out.push(h('pre', {}, part.replace(/^\n|\n$/g, ''))); return; }
    for (const block of part.split(/\n\s*\n/)) {
      const lines = block.split('\n').filter((l) => l.trim());
      if (!lines.length) continue;
      if (lines.length > 1 && lines.every((l) => l.trim().startsWith('|'))) {
        const rows = lines.filter((l) => !/^[\s|:-]+$/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
        out.push(h('div', { style: 'overflow-x:auto' }, h('table', { class: 't' }, rows.map((r, n) => h('tr', {}, r.map((c) => h(n ? 'td' : 'th', {}, inline(c))))))));
        continue;
      }
      let list = null;
      for (const l of lines) {
        const li = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(l);
        if (li) { if (!list) { list = h('ul', {}); out.push(list); } list.append(h('li', {}, inline(li[1]))); continue; }
        list = null;
        const head = /^#{1,4}\s+(.*)$/.exec(l);
        out.push(head ? h('p', {}, h('b', {}, head[1])) : h('p', {}, inline(l)));
      }
    }
  });
  return out;
}
const LOOK = { k8s_list: (i) => `listed ${i.kind}${i.namespace ? ` in ${i.namespace}` : ''}`, k8s_get: (i) => `read ${i.kind} ${i.name}`, k8s_logs: (i) => `read the log of ${i.pod}${i.previous === 'true' ? ' before its restart' : ''}`, k8s_events: (i) => `read events${i.about ? ` of ${i.about}` : i.namespace ? ` in ${i.namespace}` : ''}`, gitea_repos: () => 'listed the repositories', gitea_pulls: (i) => `listed pull requests of ${i.repo}`, gitea_pull: (i) => `read ${i.diff === 'true' ? 'the diff of ' : ''}pull request ${i.repo}#${i.number}`, gitea_issues: (i) => `listed issues of ${i.repo}`, gitea_issue: (i) => `read issue ${i.repo}#${i.number}`, gitea_ci: (i) => (i.run ? `read CI run ${i.run} of ${i.repo}` : `listed CI runs of ${i.repo}`), gitea_ci_log: (i) => `read the log of CI job ${i.job}`, gitea_file: (i) => `read ${i.path || 'the top folder'} in ${i.repo}`, gitea_commits: (i) => `listed commits of ${i.repo}`, gitea_comment: (i) => `asked to comment on ${i.repo}#${i.number}`, gitea_issue_state: (i) => `asked to ${i.state === 'open' ? 'reopen' : 'close'} ${i.repo}#${i.number}`, gitea_labels: (i) => `asked to change labels of ${i.repo}#${i.number}`, sql_query: (i) => `ran SQL on ${i.server}: ${String(i.sql || '').slice(0, 120)}`, sql_changes: () => 'read the SQL changes', open_findings: () => 'read the open findings', tickets: () => 'read the tickets', ssh_run: (i) => { let a = i.argv; try { a = JSON.parse(i.argv).join(' '); } catch { /* a command line */ } return `ran ${a} on ${i.host}`; } };
const lookText = (l) => (LOOK[l.tool] ? LOOK[l.tool](l.input) : l.tool);

/**
 * A one-time code that makes this browser the person (POST /api/session with the name and code): a dashboard session
 * opened with a token never approves as a person. `then` runs once signed in (the approval itself).
 */
function stepUpBox(label, then, done) {
  const code = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '6', placeholder: '123456', autocomplete: 'one-time-code', 'aria-label': 'your one-time code', 'data-stepup-code': '' });
  const go = h('button', { class: 'btn pri', 'data-stepup-go': '', disabled: '' }, label);
  code.addEventListener('input', () => { go.disabled = !/^\d{6}$/.test(code.value.trim()); });
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !go.disabled) go.click(); });
  go.addEventListener('click', () => act(go, async () => {
    const r = await fetch(`${BASE}/api/session`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: me.name, code: code.value.trim() }) });
    const j = r.ok ? null : await r.json().catch(() => null);
    if (!r.ok && gatewayDown(r.status, j)) throw new Error(DOWN_TEXT);
    if (!r.ok) { code.value = ''; throw new Error((j && j.error) || 'wrong code'); }
    me = await api('GET', '/api/me');
    await then();
  }, done));
  return h('div', { class: 'row', 'data-stepup': '' }, h('span', { class: 'muted small' }, `You signed in with a token, and tokens never approve. Your one-time code as ${me ? me.name : 'you'}:`), code, go);
}
/** Type the host name to confirm a production command (two-person rule off: one person, with this extra step). */
function confirmBox(name, label, send, done) {
  const typed = h('input', { type: 'text', placeholder: `type ${name} to confirm`, 'aria-label': `type ${name} to confirm`, 'data-prod-confirm': name, autocomplete: 'off' });
  const ok = h('button', { class: 'btn pri', 'data-prod-ok': name, disabled: '' }, label);
  typed.addEventListener('input', () => { ok.disabled = typed.value.trim() !== name; });
  typed.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !ok.disabled) ok.click(); });
  ok.addEventListener('click', () => act(ok, () => send(typed.value.trim()), done));
  return h('div', { class: 'row', 'data-prod-box': name }, h('span', { class: 'muted small' }, `${name} is production: type its name to confirm.`), typed, ok);
}
/** What a core before 2026-12-22 meant by a card (no sshApproval): as the dashboard worked it out then. */
function legacyApproval(c) {
  const own = !!(me && c.requester === me.name);
  if (c.fourEyes && own && !anyoneYou()) return soloYou() ? { may: true, solo: true, confirm: c.host, rule: 'Solo owner: type the host name to approve your own.', why: null } : { may: false, confirm: null, rule: 'A production host: a second person approves it.', why: 'A second person approves it (it is in their Inbox).' };
  return { may: true, confirm: null, rule: '', why: null };
}

/**
 * "Allow always…" on a command card: a permission rule made of this command (SPEC §5.10.17) — the exact command or
 * its first words, this host, the hosts of its environment or all hosts, the account, and run at once (read-only only,
 * unless "also writes" is picked) or ask once per task. It is a Policy change: a proposal, approved right here.
 */
/** What "Allow always…" made of a card, kept while the page redraws: the proposal, then "in force". */
const allowMade = new Map();
/** Cards whose person signed in with a code just now and goes on with the host name: kept while the page redraws. */
const sshConfirming = new Set();
/**
 * Why core did not take a press of Run or Reject, by card id: shown on the card itself (role=alert), on every copy of it
 * (the chat, the Inbox row) and again after the page redraws, until the next press goes through. Never only a toast.
 */
const sshRefused = new Map();
/**
 * The host-name boxes a person opened with Approve, and what they typed there ("" until they type): the chat and the
 * Inbox draw their cards anew on every event, which would close the box and lose the name under the person's hands.
 * Keyed by where the card is (the chat message, or the Inbox row) and its id.
 */
const sshTyping = new Map();
/** "Allow always…" menus a person opened, and what they picked there: kept while the page redraws. */
const allowOpen = new Map();
let allowSeq = 0;
function allowAlways(c, chat, o) {
  // a card can be on the page twice (shown again in the chat): each copy its own radio groups
  const name = `allow-${c.id}-${++allowSeq}`;
  const made = allowMade.get(c.id);
  const radio = (group, value, label, attrs = {}) => h('label', { class: 'aa-opt' }, h('input', { type: 'radio', name: `${name}-${group}`, value, 'data-aa': group, ...attrs }), ' ', label);
  const ro = o.readOnly;
  const writes = h('input', { type: 'checkbox', 'data-aa-writes': '' });
  const auto = radio('run', 'auto', ro ? 'Run at once (it only reads)' : 'Run at once', ro ? { checked: '' } : { disabled: '' });
  const once = radio('run', 'once', 'Ask once per task, then run', ro ? {} : { checked: '' });
  writes.addEventListener('change', () => { const a = auto.querySelector('input'); a.disabled = !writes.checked; if (!writes.checked && a.checked) once.querySelector('input').checked = true; });
  const user = h('input', { type: 'checkbox', checked: '', 'data-aa-user': '' });
  const out = h('div', { 'data-aa-out': '' });
  const shown = (m) => {
    if (m.decided) return out.replaceChildren(h('div', { class: 'small', 'data-aa-done': String(m.id), 'data-aa-decided': '' }, `Proposal #${m.id} (rule ${m.rule.id}) is decided: `, h('a', { href: rulesHref('permissions') }, 'Settings → Access → Rules & approvals → Permissions'), ' shows the rules in force.'));
    return out.replaceChildren(h('div', { class: 'muted small', 'data-aa-done': String(m.id) }, `Rule ${m.rule.id} proposed (#${m.id}): ${m.rule.command} — ${m.rule.run === 'auto' ? 'runs at once' : 'asks once per task'}.`),
      m.p ? proposalBox(m.p, { diff: false, done: () => { allowMade.set(c.id, { ...m, decided: true }); } }) : null);
  };
  out.aaShown = shown;
  if (made) shown(made);
  const go = h('button', { class: 'btn pri small', 'data-aa-propose': c.id }, 'Propose rule');
  const box = h('details', { class: 'aa', 'data-allow-always': c.id, ...(made || allowOpen.has(c.id) ? { open: '' } : {}) },
    h('summary', { class: 'btn small', 'data-aa-open': c.id }, 'Allow always…'),
    h('div', { class: 'aa-body' },
      h('div', { class: 'aa-grp' }, h('b', {}, 'Commands'), radio('match', 'exact', h('code', {}, o.exact), { checked: '' }), radio('match', 'prefix', ['starting with ', h('code', {}, o.prefix)])),
      h('div', { class: 'aa-grp' }, h('b', {}, 'Where'), radio('scope', 'host', `this host (${o.host})`, { checked: '' }), o.env ? radio('scope', 'env', `hosts of ${o.env}`) : null, radio('scope', 'all', 'all hosts in this profile')),
      h('div', { class: 'aa-grp' }, h('b', {}, 'Then'), auto, once,
        ro ? null : h('label', { class: 'aa-opt muted small' }, writes, ` it changes something (${o.why}): run it at once anyway — I pick this explicitly`)),
      h('div', { class: 'aa-grp' }, h('b', {}, 'Expires'), radio('expires', '', 'never', { checked: '' }), radio('expires', '30', 'in 30 days'), radio('expires', '90', 'in 90 days')),
      h('label', { class: 'aa-opt' }, user, ` only as ${o.user}`),
      h('div', { class: 'row' }, go, h('span', { class: 'muted small' }, `A Policy change: it waits for approval${twoPersonOff() ? ', and you may approve it right here' : ''}. Commands that change something get "ask once per task" unless you pick run at once.`)),
      out));
  // open and picks survive a redraw of the page
  const picked = allowOpen.get(c.id) || {};
  for (const [g, v] of Object.entries(picked)) { const i = box.querySelector(`input[data-aa=${g}][value="${v}"]`); if (i && !i.disabled) i.checked = true; }
  box.addEventListener('toggle', () => { if (box.open) allowOpen.set(c.id, allowOpen.get(c.id) || {}); else allowOpen.delete(c.id); });
  box.addEventListener('change', (e) => { const t = e.target; if (t && t.dataset && t.dataset.aa) allowOpen.set(c.id, { ...(allowOpen.get(c.id) || {}), [t.dataset.aa]: t.value }); });
  go.addEventListener('click', () => act(go, async () => {
    const pick = (g) => (box.querySelector(`input[data-aa=${g}]:checked`) || {}).value;
    const r = await api('POST', '/api/permissions/from-card', { chat, id: c.id, match: pick('match'), scope: pick('scope'), run: pick('run') || 'once', ...(writes.checked ? { writes: true } : {}), ...(user.checked ? {} : { sameUser: false }), ...(pick('expires') ? { expiresDays: Number(pick('expires')) } : {}) });
    const ps = await api('GET', '/api/config/proposals').catch(() => []);
    const p = Array.isArray(ps) ? ps.find((x) => x.id === r.id) : null;
    const m = { id: r.id, rule: r.rule, p };
    allowMade.set(c.id, m);
    // the chat draws its cards anew on every event, and the proposal is one: a redraw between the asks above left this
    // card off the page with nothing made yet, so the outcome goes to every copy of the card on the page now
    shown(m);
    for (const x of document.querySelectorAll(`[data-allow-always="${CSS.escape(c.id)}"] [data-aa-out]`)) if (x !== out && x.aaShown) x.aaShown(m);
  }, 'rule proposed', { redraw: false }));
  return box;
}

/** "W1 on db-1 until 21:00": a task allowance in the person's own time. */
const allowanceText = (a) => `${a.tier} on ${(a.hosts || []).join(', ')} until ${new Date(a.until).toTimeString().slice(0, 5)}`;
/**
 * A task allowance in force (SPEC §5.10.17, Allow all for this task): "Allowance on: W1 on db-1 until 21:00 · End", on the card and the task
 * header. End revokes it at once (anyone signed in may: ending is always safe).
 */
function allowanceLine(a, after) {
  const end = h('button', { type: 'button', class: 'linkish', 'data-allowance-end': a.id }, 'End');
  end.addEventListener('click', () => act(end, async () => { await api('POST', '/api/chat/allowance/end', { id: a.id }); if (after) await after(); }, 'allowance ended'));
  return h('div', { class: 'small allowance-line', 'data-allowance': a.id, title: `Given by ${a.by}. W1 server commands on these hosts run without a card; deletes, stops, secrets and other hosts still ask.` },
    h('b', {}, 'Allowance on: '), allowanceText(a), a.production && a.production.length ? h('span', { class: 'pill bad' }, 'production') : null, ' · ', end);
}

/** An argv as a person reads it: elements with spaces or quotes in single quotes. */
const shq = (a) => (/^[A-Za-z0-9_./:=@%+,-]+$/.test(a) ? a : `'${a.replace(/'/g, `'\\''`)}'`);
/**
 * An SSH command the agent wants to run (SPEC §5.10.12): host, account, the exact argv and why, with Approve and Reject
 * right here (the chat, the task, the Inbox), and "Allow always…". Core says who may approve it and how
 * (`sshApproval`): two-person rule off, one person; a production host by one red button that names it ("Run on db-1
 * (production)", `click`; a token's API still types the name); on, a second person (the solo owner approves their own
 * with one button instead). A token session approves after entering the person's code, then with the same button.
 */
function sshCard(d, chat, redraw, msg) {
  const c = d.ssh;
  const st = d.sshState || 'waiting';
  const ap = d.sshApproval || legacyApproval(c);
  const refusedEl = h('div', { class: 'err', role: 'alert', 'data-ssh-refused': c.id }, sshRefused.get(c.id) || '');
  refusedEl.hidden = !sshRefused.has(c.id);
  const told = (msg) => {
    if (msg) sshRefused.set(c.id, msg); else sshRefused.delete(c.id);
    for (const x of new Set([refusedEl, ...document.querySelectorAll(`[data-ssh-refused="${CSS.escape(c.id)}"]`)])) { x.textContent = msg || ''; x.hidden = !msg; }
  };
  // a refusal stays on the card (the toast goes by in seconds: the card looked as if nobody had pressed it)
  const post = (what, extra) => api('POST', `/api/chat/ssh/${what}`, { chat, id: c.id, ...extra }).then((r) => { told(null); return r; }, (e) => { told(`Not ${what === 'approve' ? 'run' : 'rejected'}: ${e && e.message ? e.message : e}`); throw e; });
  const after = () => { if (redraw) return redraw(); return undefined; };
  const comment = h('input', { type: 'text', placeholder: 'comment (needed to reject)', 'aria-label': 'comment', 'data-sshcomment': c.id });
  const extra = h('div', { 'data-ssh-extra': c.id });
  // `click`: the button that names the production host is the confirmation (the server records it as confirmed)
  // approved while the agent still answers there: core runs it when that answer is done (`queued`), and the toast says so
  const send = (confirm, more) => post('approve', { ...(comment.value.trim() ? { comment: comment.value.trim() } : {}), ...(confirm ? { confirm } : {}), ...(ap.solo ? { solo: true } : {}), ...(ap.click || ap.solo ? { click: true } : {}), ...(more || {}) })
    .then((r) => { toast(r && r.decision === 'queued' ? `approved: runs on ${c.host} when the agent's answer is done` : ap.solo ? `${done} (self-approved, solo owner)` : r && r.allowance ? `${done} · allowance on: ${allowanceText(r.allowance)}` : done); return after(); });
  const done = `runs on ${c.host}`;
  const needs = ap.stepUp || ap.confirm;
  const where = `${ap.target || c.host}${c.env ? ` · ${c.env}` : ''}`;
  // the solo owner's own command (two-person rule on): one button, nothing typed in the dashboard (core says confirm: null);
  // a production host (two-person rule off, a person with a code): one red button that names it, nothing typed
  const ok = h('button', { class: ap.click ? 'btn bad' : 'btn pri', 'data-sshapprove': c.id, ...(needs ? { 'data-row-open': '' } : {}),
    ...(ap.solo ? { 'data-solo-ssh': '', title: SOLO_NOTE } : ap.click ? { 'data-host-run': ap.target, title: `Runs ${c.argv.map(shq).join(' ')} on ${where} (production) as ${c.user}` } : {}) },
    ap.solo ? 'Approve my own change and run' : ap.click && !ap.stepUp ? `Run on ${ap.target} (production)` : 'Run');
  const tkey = `${redraw ? `chat:${msg || ''}` : 'row'}:${c.id}`;
  const askConfirm = () => {
    const box = confirmBox(ap.confirm, ap.solo ? 'Confirm self-approval and run' : 'Confirm and run', (typed) => { sshConfirming.delete(c.id); sshTyping.delete(tkey); return send(typed); }, null);
    const i = box.querySelector('[data-prod-confirm]');
    const was = sshTyping.get(tkey);
    if (was) { i.value = was; i.dispatchEvent(new Event('input')); }
    if (!sshTyping.has(tkey)) sshTyping.set(tkey, '');
    i.addEventListener('input', () => sshTyping.set(tkey, i.value));
    extra.replaceChildren(box);
  };
  // signed in with the code a moment ago, or the box was open with a name half typed (the page drew again since):
  // straight on to the host name, as it was
  if (st === 'waiting' && ap.may && ap.confirm && (sshConfirming.has(c.id) || sshTyping.has(tkey))) askConfirm();
  else if (st !== 'waiting') sshTyping.delete(tkey);
  ok.addEventListener('click', () => {
    if (ap.stepUp) { extra.replaceChildren(stepUpBox(ap.click ? `Sign in and run on ${ap.target} (production)` : ap.confirm ? 'Sign in' : 'Sign in and run', async () => { if (ap.confirm) { sshConfirming.add(c.id); askConfirm(); } else await send(); }, ap.confirm ? `signed in as ${me ? me.name : 'you'}: type ${ap.confirm} to confirm` : null)); const i = extra.querySelector('input'); if (i) i.focus(); return; }
    if (ap.confirm) { askConfirm(); const i = extra.querySelector('input'); if (i) i.focus(); return; }
    act(ok, () => send(), null);
  });
  // "Allow all for this task" (SPEC §5.10.17, Allow all for this task): core offers it (sshAllowance.offer) to a person signed in with a code while
  // the two-person rule is off; a production host is named on the button, which confirms it as Run does
  const aw = d.sshAllowance || null;
  const of = aw && aw.offer && ap.may && !ap.stepUp && !ap.confirm && !ap.solo ? aw.offer : null;
  const allowAll = of ? h('button', { class: of.production ? 'btn bad' : 'btn', 'data-ssh-allow-task': c.id, ...(of.production ? { 'data-host-run': of.host } : {}),
    title: `Runs this command, then W1 commands of this ${of.task ? 'task' : 'conversation'} on ${of.host} run without asking for ${of.hours} h at most, or until the task ends. Never: deletes, stops, secrets, other hosts, anything that needs a second person.` },
  of.adds ? `Run and add ${of.host}${of.production ? ' (production)' : ''} to the allowance` : `Allow all for this task${of.production ? ` · ${of.host} (production)` : ''}`) : null;
  if (allowAll) allowAll.addEventListener('click', () => act(allowAll, () => send(null, { allowance: true }), null));
  const no = h('button', { class: 'btn bad', 'data-sshreject': c.id }, 'Reject');
  no.addEventListener('click', () => act(no, () => post('reject', { comment: comment.value }).then(after), 'rejected'));
  const own = !!(me && c.requester === me.name);
  const waiting = st === 'waiting';
  const allow = waiting && d.sshAllow ? allowAlways(c, chat, d.sshAllow) : null;
  const may = ap.may || ap.stepUp;
  return h('div', { class: 'card sshcard', 'data-sshcard': c.id, 'data-state': st, ...(waiting ? { 'data-may': may ? 'yes' : 'no' } : {}) },
    h('div', { class: 'hd' }, h('span', { class: `tier ${c.tier}` }, c.tier), h('b', {}, c.gitea ? `Gitea ${c.host}` : `${c.user}@${c.host}`), h('span', { class: 'muted' }, c.address),
      c.env ? h('span', { class: `env${/^prod/.test(c.env) ? ' prod' : ''}` }, c.env) : null, c.production ? h('span', { class: 'pill bad' }, 'production') : null,
      c.permission ? h('span', { class: 'pill', 'data-ssh-permission': c.permission.id }, `rule ${c.permission.id}`) : null),
    h('pre', { 'data-sshargv': '' }, c.argv.map(shq).join(' ')),
    h('div', {}, h('b', {}, 'Why: '), c.why),
    c.risk || c.estimate ? h('div', { class: 'risk', 'data-risk': (c.risk || '').toLowerCase() }, c.risk ? [h('b', {}, 'Risk: '), c.risk] : null, c.risk && c.estimate ? ' · ' : null, c.estimate ? [h('b', {}, 'Estimate: '), c.estimate] : null) : null,
    h('div', { class: 'muted small' }, c.reason),
    !waiting ? h('div', { class: 'row' }, h('span', { class: `pill ${st === 'approved' || st === 'queued' ? 'ok' : st === 'rejected' || st === 'refused' ? 'bad' : ''}`, 'data-sshstate': st }, st === 'queued' ? `approved${d.sshBy ? ` by ${d.sshBy}` : ''} · runs when the agent's answer is done` : `${st}${d.sshBy ? ` by ${d.sshBy}` : ''}`))
      : [ap.rule ? h('div', { class: 'small', 'data-ssh-rule': '' }, ap.rule) : null,
        !ap.may && ap.why ? h('div', { class: 'muted small', 'data-ssh-why': '' }, ap.why) : null,
        ap.may && ap.solo && !ap.confirm && !ap.rule ? h('div', { class: 'row muted small', 'data-solo-note': '' }, SOLO_NOTE) : null,
        ap.may && own && !ap.solo && twoPersonOff() ? h('div', { class: 'row muted small', 'data-self-note': '' }, 'It was asked in your conversation; you approve it (two-person rule is off).') : null,
        h('div', { class: 'row' }, may ? ok : null, allowAll, no, comment),
        of ? h('div', { class: 'muted small', 'data-ssh-allow-note': '' }, `${of.adds ? `Adds ${of.host} to the allowance` : `Allow all: W1 commands on ${of.host} in this ${of.task ? 'task' : 'conversation'} run without a card for ${of.hours} h or until it ends`}. Deletes, stops, secrets, other hosts and anything above W1 still ask.`) : null,
        aw && aw.active ? allowanceLine(aw.active, after) : null,
        refusedEl, extra, allow,
        h('div', { class: 'muted small', 'data-words-note': '' }, 'Writing “yes” in the chat does not approve it: use the buttons.')]);
}

// ---------------------------------------------------------------- an issue from the chat
const httpUrl = (u) => (typeof u === 'string' && /^https?:\/\/[^\s]+$/.test(u) ? u : null);
/** An issue made from a conversation: its key (a link to the tracker), where, labels, and whether dop takes it as a task. */
function issueDoneCard(i, m, chat, draw) {
  const url = httpUrl(i.url);
  const dr = m && m.data && m.data.direct;
  const undone = !!(dr && m.data.directNow && m.data.directNow.undone);
  return h('div', { class: 'card issuecard', 'data-issue': i.key, 'data-state': undone ? 'undone' : 'created', ...(dr ? { 'data-direct': dr.id } : {}) },
    h('div', { class: 'hd' }, h('span', { class: `pill ${undone ? '' : 'ok'}` }, undone ? 'Issue closed (undone)' : 'Issue created'), url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', 'data-issue-link': '' }, i.key) : h('b', {}, i.key), h('span', { class: 'muted small' }, i.where || '')),
    h('div', {}, i.title || ''),
    i.labels && i.labels.length ? h('div', { class: 'muted small' }, `Labels: ${i.labels.join(', ')}`) : null,
    i.dop ? h('div', { class: 'muted small', 'data-issue-dop': i.watched ? 'watched' : 'unwatched' }, i.watched ? 'dop takes it as a task; this conversation continues as its chat.' : 'No intake of this profile reads it: dop does not see it.') : null,
    dr ? directActs(dr, m, chat, draw) : null);
}
/**
 * The chat created it at your own ask (chat-direct.ts): "at your request" and Undo (closes the issue, stops the task,
 * archives the new chat). Undone: says so, and when.
 */
function directActs(dr, m, chat, draw) {
  const now = (m.data && m.data.directNow) || {};
  const err = h('span', { class: 'err', role: 'alert' });
  if (now.undone) return h('div', { class: 'muted small direct-acts', 'data-direct-state': 'undone' }, `Undone by ${now.by || 'you'} ${ago(now.at)}.`);
  const undo = h('button', { type: 'button', class: 'linkish', 'data-direct-undo': dr.id }, 'Undo');
  undo.addEventListener('click', async () => {
    undo.disabled = true; err.textContent = '';
    try { await api('POST', '/api/chat/direct/undo', { chat, id: dr.id }); toast(dr.kind === 'issue' ? `${dr.key} closed` : dr.kind === 'task' ? `${dr.key} stopped` : 'chat archived'); await draw(); }
    catch (e) { err.textContent = e.message; undo.disabled = false; }
  });
  return h('div', { class: 'muted small direct-acts', 'data-direct-state': 'created' }, 'Created at your request in this chat · ', undo, ' ', err);
}
/** A dop task or a separate chat the chat made at your ask: its link, and Undo. */
function directCard(m, chat, draw) {
  const dr = m.data.direct;
  const undone = !!(m.data.directNow && m.data.directNow.undone);
  const label = dr.kind === 'task' ? 'Task created' : 'Chat opened';
  const link = dr.kind === 'chat'
    ? h('a', { href: dr.href, 'data-direct-link': dr.kind }, dr.title)
    : h('a', { href: dr.href, 'data-direct-link': dr.kind }, dr.key);
  return h('div', { class: 'card issuecard', 'data-direct': dr.id, 'data-direct-kind': dr.kind, 'data-state': undone ? 'undone' : 'created' },
    h('div', { class: 'hd' }, h('span', { class: `pill ${undone ? '' : 'ok'}` }, undone ? `${label} (undone)` : label), link, h('span', { class: 'muted small' }, dr.kind === 'task' ? 'dop' : '')),
    dr.kind === 'task' ? h('div', {}, dr.title) : null,
    directActs(dr, m, chat, draw));
}
/** The agent offered a dop task or a separate chat, but did not make it (why): Create makes it, your click is the yes. */
function directSuggestCard(m, chat, draw) {
  const sg = m.data.directSuggest;
  const now = m.data.directNow || {};
  const err = h('p', { class: 'err', role: 'alert' });
  const go = h('button', { type: 'button', class: 'btn pri', 'data-direct-confirm': m.id }, sg.kind === 'task' ? 'Create the task' : 'Open the chat');
  go.addEventListener('click', async () => {
    go.disabled = true; err.textContent = '';
    try { const r = await api('POST', '/api/chat/direct/confirm', { chat, message: m.id }); toast(sg.kind === 'task' ? `${r.key} created` : 'chat opened'); await draw(); }
    catch (e) { err.textContent = e.message; go.disabled = false; }
  });
  return h('div', { class: 'card issuecard', 'data-direct-suggest': sg.kind, 'data-state': now.created ? 'created' : 'waiting' },
    h('div', { class: 'hd' }, h('b', {}, sg.kind === 'task' ? 'Create a dop task?' : 'Open a separate chat?')),
    h('div', {}, sg.title), sg.why ? h('div', { class: 'muted small', 'data-direct-why': '' }, `Not created directly: ${sg.why}.`) : null,
    now.created ? h('div', { class: 'muted small', 'data-direct-done': '' }, `Created${now.key && sg.kind === 'task' ? `: ${now.key}` : ''}.`) : h('div', { class: 'row' }, go), err);
}
/**
 * Rights from the chat (chat-access.ts, SPEC §5.10.18): the chat drafted the minimal right it misses. The card shows
 * each item with its reason, the diff of the ToolServer or Policy, the tier and how long it holds; Approve (until it
 * expires), Approve for this task only (also ends with the task), Reject. Only your click applies it, through the normal
 * approval (the solo owner's own, or anyone while the two-person rule is off; else it waits in the Inbox).
 */
const ACCESS_KIND = { sudo: 'sudo -n', path: 'read in', allow: 'run at once' };
const ACCESS_STATE = { waiting: 'waiting for you', proposed: 'waits for an approver in the Inbox', applied: 'in force', rejected: 'rejected', reverted: 'taken back', expired: 'expired: ask again' };
function accessRequestCard(m, chat, draw) {
  const c = m.data.accessRequest;
  const now = m.data.accessNow || { state: 'waiting' };
  const st = now.state;
  const err = h('p', { class: 'err', role: 'alert' });
  const comment = h('input', { type: 'text', placeholder: 'comment (optional)', 'aria-label': 'comment', 'data-access-comment': c.id });
  const post = (what, extra) => api('POST', `/api/chat/access/${what}`, { chat, id: c.id, ...extra });
  const btn = (label, cls, attr, f) => { const b = h('button', { type: 'button', class: `btn ${cls}`, [attr]: c.id }, label); b.addEventListener('click', async () => { for (const x of b.parentNode.querySelectorAll('button')) x.disabled = true; err.textContent = ''; try { const r = await f(); toast(r && r.state === 'proposed' ? `proposed as #${r.proposal}: it waits for an approver` : r && r.state === 'applied' ? 'in force; the chat goes on' : 'rejected'); await draw(); } catch (e) { err.textContent = e.message; for (const x of b.parentNode.querySelectorAll('button')) x.disabled = false; } }); return b; };
  const own = !me || c.requester === me.name;
  const until = now.expires ? new Date(now.expires).toLocaleString() : null;
  return h('div', { class: 'card sshcard accesscard', 'data-access-card': c.id, 'data-state': st },
    h('div', { class: 'hd' }, h('span', { class: `tier ${c.tier === 'now' ? 'W0' : c.tier}` }, c.tier === 'now' ? 'W0' : c.tier), h('b', {}, `Rights on ${c.server}`), h('span', { class: 'muted small' }, `${c.resource.kind} ${c.resource.name}`), h('span', { class: 'pill', 'data-access-hours': c.hours }, `for ${c.hours} h`)),
    h('ul', { class: 'accessitems' }, c.items.map((x, i) => h('li', { 'data-access-item': i, 'data-kind': x.kind }, h('span', { class: 'pill' }, ACCESS_KIND[x.kind] || x.kind), ' ', h('code', {}, x.value), x.host ? h('span', { class: 'muted' }, ` on ${x.host}`) : null, h('div', { class: 'muted small' }, x.reason)))),
    h('div', {}, h('b', {}, 'Why: '), c.why),
    c.blocked ? h('div', { class: 'small', 'data-access-blocked': '' }, 'Blocked: ', h('code', {}, c.blocked), ' — it runs again once this is in force.') : null,
    c.diff && c.diff.length ? h('details', { 'data-access-diff': '' }, h('summary', {}, `The change of ${c.resource.kind} ${c.resource.name}`), h('pre', { class: 'diff' }, c.diff.map((l) => h('span', { class: l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : '' }, `${l}\n`)))) : null,
    c.because && c.because.length ? h('div', { class: 'muted small' }, `${c.tier}: ${c.because.join('; ')}`) : null,
    st === 'waiting' && own
      ? [h('div', { class: 'row' },
          btn('Approve', 'pri', 'data-access-approve', () => post('approve', { scope: 'time', ...(comment.value.trim() ? { comment: comment.value.trim() } : {}) })),
          btn('Approve for this task only', '', 'data-access-approve-task', () => post('approve', { scope: 'task' })),
          btn('Reject', 'bad', 'data-access-reject', () => post('reject', { comment: comment.value })), comment),
        h('div', { class: 'muted small', 'data-access-note': '' }, `Only your click applies it, as a normal ${c.tier === 'now' ? '' : `${c.tier} `}change (Settings history, the audit). It is taken back by itself after ${c.hours} h; “this task only” also when the task ends. Writing “yes” in the chat does not approve it.`)]
      : h('div', { class: 'row' }, h('span', { class: `pill ${st === 'applied' ? 'ok' : st === 'rejected' ? 'bad' : ''}`, 'data-access-state': st }, `${ACCESS_STATE[st] || st}${now.by && st !== 'waiting' ? ` · ${now.by}` : ''}`),
        st === 'applied' && until ? h('span', { class: 'muted small', 'data-access-until': '' }, `until ${until}${now.scope === 'task' ? ' or the end of this task' : ''}`) : null,
        now.proposal ? h('a', { class: 'small', href: '#inbox/config' }, `#${now.proposal}`) : null),
    err);
}
/**
 * Answers from the chat (chat-answers.ts, SPEC §5.10.20): the chat drafted the answers a task waits for (a Clarifying
 * task, or a plan step that waits for its requester). The card shows the task, each question with the drafted answer,
 * and Send answer, Edit (the answers become editable), Discard, Open in task (its answer box, filled with this draft).
 * Only your click sends it, through the same answer path as the task page; writing "send" in the chat does not.
 */
const ANSWER_STATE = { waiting: 'waiting for you', sent: 'sent', discarded: 'discarded: nothing was sent', replaced: 'replaced by a newer draft', answered: 'answered elsewhere, or the task asks something else now', expired: 'expired: ask the chat again' };
/** What the person changed on a card, kept while the conversation draws again (its events): Edit on, the answers. */
const answerEdits = new Map();
const answerTaskHref = (c) => `#task/${encodeURIComponent(c.task)}?answer=${encodeURIComponent(c.id)}`;
function answerDraftCard(m, chat, draw) {
  const c = m.data.answerDraft;
  const now = m.data.answerNow || { state: 'waiting' };
  const st = now.state;
  const own = !me || c.requester === me.name;
  const live = st === 'waiting' && own;
  const err = h('p', { class: 'err', role: 'alert' });
  const kept = live ? answerEdits.get(c.id) : null;
  const shown = (kept && kept.values) || now.answers || c.answers;
  // an answer the chat could not give is an open field: editable at once, highlighted, counted on Send (SPEC §5.6.20)
  const blank = c.answers.map((a) => !String(a || '').trim());
  const tas = c.questions.map((q, i) => {
    const ta = h('textarea', { rows: Math.min(8, Math.max(2, Math.ceil((shown[i] || '').length / 70))), 'aria-label': `answer to: ${q.text}`, 'data-answer-q': i, readonly: !(kept && kept.editing) && !blank[i], placeholder: 'Open: write it, or leave it open' });
    ta.value = shown[i] || '';
    ta.addEventListener('input', () => { const e = answerEdits.get(c.id) || { editing: !!(kept && kept.editing) }; e.values = tas.map((t) => t.value); answerEdits.set(c.id, e); count(); });
    return ta;
  });
  const oc = openChoice('data-answer-open-choice', c.id);
  if (kept && kept.open) { oc.sel.value = kept.open; oc.sel.dispatchEvent(new Event('change')); }
  oc.sel.addEventListener('change', () => { answerEdits.set(c.id, { ...(answerEdits.get(c.id) || {}), open: oc.sel.value }); count(); });
  let sendBtn = null;
  function count() {
    const filled = tas.filter((t) => t.value.trim()).length;
    tas.forEach((t) => t.closest('li') && t.closest('li').classList.toggle('open', !t.value.trim()));
    oc.row.hidden = filled === tas.length;
    if (!sendBtn) return;
    sendBtn.textContent = answersLabel(tas.length, filled, tas.length === 1).replace('Send the answer', 'Send answer');
    sendBtn.dataset.open = String(tas.length - filled);
    const none = !filled && oc.sel.value === 'later';
    sendBtn.disabled = none;
    sendBtn.title = none ? 'Nothing to send: write an answer, or let dop decide the open ones' : '';
  }
  const btn = (label, cls, attr, f) => { const b = h('button', { type: 'button', class: `btn ${cls}`, [attr]: c.id }, label); b.addEventListener('click', async () => { const all = b.parentNode.querySelectorAll('button'); for (const x of all) x.disabled = true; err.textContent = ''; try { await f(); await draw(); } catch (e) { err.textContent = e.message; for (const x of all) x.disabled = false; } }); return b; };
  const editing = !!(kept && kept.editing);
  const edit = h('button', { type: 'button', class: 'btn', 'data-answer-edit': c.id, 'aria-pressed': String(editing) }, editing ? 'Done editing' : 'Edit');
  edit.addEventListener('click', () => {
    const on = !(answerEdits.get(c.id) || {}).editing;
    tas.forEach((t, i) => { t.readOnly = !on && !blank[i]; });
    edit.textContent = on ? 'Done editing' : 'Edit'; edit.setAttribute('aria-pressed', String(on));
    answerEdits.set(c.id, { ...(answerEdits.get(c.id) || {}), editing: on, values: tas.map((t) => t.value) });
    if (on) tas[0].focus();
  });
  const where = c.step ? `step ${c.step}` : 'Clarifying';
  return h('div', { class: 'card answercard', 'data-answer-card': c.id, 'data-state': st, 'data-task': c.task },
    h('div', { class: 'hd' }, h('span', { class: 'dbadge' }, 'Draft answer'), h('a', { class: 'key', href: `#task/${encodeURIComponent(c.task)}` }, c.task), h('span', { class: 'ti' }, c.title), h('span', { class: 'muted small' }, where)),
    live ? h('p', { class: 'muted small', 'data-answer-drafted': '' }, '✦ Drafted by the chat — check each answer before sending.') : null,
    h('ol', { class: 'aq answerq' }, c.questions.map((q, i) => h('li', { class: 'asq', 'data-answer-item': i }, h('div', { class: 'small asq-q' }, q.text), live ? tas[i] : h('div', { class: 'answertext' }, shown[i] || h('span', { class: 'muted' }, '(open)'))))),
    live ? oc.row : null,
    live
      ? [h('div', { class: 'row' },
          sendBtn = btn('Send answer', 'pri', 'data-answer-send', async () => {
            const open = tas.filter((t) => !t.value.trim()).length;
            await api('POST', '/api/chat/answer/send', { chat, id: c.id, answers: tas.map((t) => t.value), open: oc.sel.value });
            answerEdits.delete(c.id);
            toast(open ? `answer sent to ${c.task}, ${open} open: ${oc.sel.value === 'later' ? 'dop asks them again later' : 'dop decides and states its assumption'}` : `answer sent to ${c.task}: dop goes on`);
          }),
          edit,
          btn('Discard', 'ghost', 'data-answer-discard', async () => { await api('POST', '/api/chat/answer/discard', { chat, id: c.id }); toast('draft discarded'); }),
          h('a', { class: 'btn ghost', href: answerTaskHref(c), 'data-answer-open': c.id, title: 'The task page, its answer box filled with this draft' }, 'Open in task')),
        h('div', { class: 'muted small', 'data-answer-note': '' }, 'Only your click sends it, as if you wrote it on the task page. Writing “send” in the chat does not.'), (count(), null)]
      : h('div', { class: 'row' }, h('span', { class: `pill ${st === 'sent' ? 'ok' : st === 'discarded' ? 'bad' : ''}`, 'data-answer-state': st }, `${ANSWER_STATE[st] || st}${now.by && st === 'sent' ? ` · ${now.by}${now.via === 'task page' ? ' from the task page' : ''}` : ''}`),
        st === 'waiting' && !own ? h('span', { class: 'muted small' }, `drafted for ${c.requester}`) : null),
    err);
}
/**
 * A reply that reached its cost limit (chat.ts, the Policy's chat.usdPerReply): what happened in words, and Continue
 * (+$N) for the person whose conversation it is: the same question gets one more reply of its own budget, told what it
 * had looked at. Once continued, or once the conversation went on, the button is gone.
 */
const usd0 = (n) => usd(Number(n || 0));
function cappedCard(m, chat, draw) {
  const c = m.data.capped;
  const now = m.data.cappedNow || {};
  const err = h('p', { class: 'err', role: 'alert' });
  const go = h('button', { type: 'button', class: 'btn pri', 'data-capped-continue': m.id, title: `One more reply for this question, with ${usd0(c.more)} of its own (the Policy's chat.usdPerReply)` }, `Continue (+${usd0(c.more)})`);
  go.addEventListener('click', async () => {
    go.disabled = true; err.textContent = '';
    try { await api('POST', '/api/chat/continue', { chat, message: m.id }); toast(`goes on with ${usd0(c.more)} more`); await draw(); } catch (e) { err.textContent = e.message; go.disabled = false; }
  });
  const looked = (m.data.looks || []).length;
  return h('div', { class: 'card cappedcard', 'data-capped': m.id, 'data-state': now.continued ? 'continued' : now.open ? 'open' : 'closed' },
    h('div', { class: 'hd' }, h('span', { class: 'pill' }, 'Cost limit'), h('b', {}, `This reply stopped at ${usd0(c.usd)}`)),
    h('p', {}, `It ${c.spent ? `spent ${usd0(c.spent)}` : 'reached its limit'}${looked ? ` after looking at ${many(looked, 'thing')}` : ''} and had no answer yet. Continue goes on from there with what it found; or ask something narrower.`),
    now.open ? h('div', { class: 'row' }, go, h('a', { class: 'small', href: '#settings/budgets/chat', 'data-capped-settings': '' }, 'Limit per reply: Settings → Budgets')) : h('div', { class: 'muted small', 'data-capped-state': now.continued ? 'continued' : 'closed' }, now.continued ? 'Continued below.' : 'The conversation went on: ask again to continue.'),
    err);
}
/**
 * A budget change the chat drafted (chat-budget.ts): the scope (every task: the Policy; or one task only), each value
 * before → after, the tier and the change; Apply and Reject for the person whose conversation it is. Apply saves the
 * Policy the normal way (a proposal, approved as you may, else it waits in the Inbox) or raises that one task's budget;
 * a task its budget blocked then shows Retry. Writing "yes" in the chat applies nothing.
 */
const BUDGET_STATE = { waiting: 'waiting for you', proposed: 'waits for an approver in the Inbox', applied: 'applied', rejected: 'rejected: nothing changed', expired: 'expired: ask the chat again' };
function budgetProposalCard(m, chat, draw) {
  const c = m.data.budgetProposal;
  const now = m.data.budgetNow || { state: 'waiting' };
  const st = now.state;
  const own = !me || c.requester === me.name;
  const err = h('p', { class: 'err', role: 'alert' });
  const all = (b) => b.parentNode.querySelectorAll('button');
  const btn = (label, cls, attr, f) => { const b = h('button', { type: 'button', class: `btn ${cls}`, [attr]: c.id }, label); b.addEventListener('click', async () => { for (const x of all(b)) x.disabled = true; err.textContent = ''; try { await f(); await draw(); } catch (e) { err.textContent = e.message; for (const x of all(b)) x.disabled = false; } }); return b; };
  const scope = c.scope === 'task' ? h('span', { class: 'pill', 'data-cbudget-scope': 'task' }, 'This task only: ', h('a', { href: `#task/${encodeURIComponent(c.task)}` }, c.task)) : h('span', { class: 'pill', 'data-cbudget-scope': 'all' }, `All tasks · Policy ${c.resource ? c.resource.name : ''}`);
  const retry = c.scope === 'task' && st === 'applied' && now.taskState === 'Blocked'
    ? btn('Retry', 'pri', 'data-cbudget-retry', async () => { await api('POST', `/api/tasks/${encodeURIComponent(c.task)}/retry`, {}); toast(`${c.task}: goes on`); }) : null;
  return h('div', { class: 'card budgetcard', 'data-cbudget': c.id, 'data-state': st, 'data-scope': c.scope },
    h('div', { class: 'hd' }, h('span', { class: `tier ${c.tier === 'W1' ? 'W1' : 'W0'}` }, c.tier === 'person' ? 'you' : c.tier), h('b', {}, 'Budget change'), scope),
    h('table', { 'data-cbudget-changes': '' }, h('tbody', {}, c.changes.map((x) => h('tr', { 'data-cbudget-field': x.field }, h('td', {}, x.label), h('td', { class: 'was' }, x.before === null || x.before === undefined ? 'no limit' : usd0(x.before)), h('td', {}, '→'), h('td', { class: 'now' }, usd0(x.after)))))),
    h('div', {}, h('b', {}, 'Why: '), c.why),
    c.diff && c.diff.length ? h('details', { 'data-cbudget-diff': '' }, h('summary', {}, `The change of Policy ${c.resource.name}`), h('pre', { class: 'diff' }, c.diff.map((l) => h('span', { class: l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : '' }, `${l}\n`)))) : null,
    st === 'waiting' && own
      ? [h('div', { class: 'row' },
          btn('Apply', 'pri', 'data-cbudget-apply', async () => { const r = await api('POST', '/api/chat/budget/apply', { chat, id: c.id }); toast(r.state === 'proposed' ? `proposed as #${r.proposal}: it waits for an approver` : c.scope === 'task' ? `${c.task}: budget raised` : 'budgets applied'); }),
          btn('Reject', 'bad', 'data-cbudget-reject', async () => { await api('POST', '/api/chat/budget/reject', { chat, id: c.id }); toast('rejected: nothing changed'); })),
        h('div', { class: 'muted small', 'data-cbudget-note': '' }, c.scope === 'task' ? `Only your click raises it, for ${c.task} only; every other task keeps the Policy's budget. Audited.` : 'Only your click applies it, as a normal Policy change (Settings history, the audit); a second person approves it when the rules ask for one. Writing “yes” in the chat does not.')]
      : h('div', { class: 'row' }, h('span', { class: `pill ${st === 'applied' ? 'ok' : st === 'rejected' ? 'bad' : ''}`, 'data-cbudget-state': st }, `${BUDGET_STATE[st] || st}${now.by && st !== 'waiting' ? ` · ${now.by}` : ''}`),
        now.proposal ? h('a', { class: 'small', href: '#inbox/config' }, `#${now.proposal}`) : null, retry,
        st === 'waiting' && !own ? h('span', { class: 'muted small' }, `drafted for ${c.requester}`) : null),
    err);
}
/** Where a W1 issue card is now: waiting, or what a later message of the conversation says (approved, rejected, failed). */
function issueState(msgs, id) {
  const done = msgs.find((m) => m.data && m.data.issueDone === id);
  return done ? { state: done.data.decision === 'approved' ? 'approved' : done.data.decision === 'rejected' ? 'rejected' : 'failed', by: done.data.decidedBy } : { state: 'waiting' };
}
/**
 * A W1 issue (the Policy's outbox.issueTier) waits for an approver: Approve and Reject for one (the chat, or the Inbox
 * of the others); the person who asked waits, unless they are the solo owner and type the repository.
 */
function issueApproval(c, chat, st, redraw) {
  const post = (what, extra) => api('POST', `/api/chat/issue/${what}`, { chat, id: c.id, ...extra });
  const after = () => (redraw ? redraw() : undefined);
  const comment = h('input', { type: 'text', placeholder: 'comment (needed to reject)', 'aria-label': 'comment', 'data-issue-comment': c.id });
  const ok = h('button', { class: 'btn pri', 'data-issue-approve': c.id }, 'Approve and create');
  const no = h('button', { class: 'btn bad', 'data-issue-reject': c.id }, 'Reject');
  ok.addEventListener('click', () => act(ok, () => post('approve', comment.value.trim() ? { comment: comment.value.trim() } : {}).then(after), 'issue created'));
  no.addEventListener('click', () => act(no, () => post('reject', { comment: comment.value }).then(after), 'rejected'));
  const own = !!(me && c.requester === me.name);
  const name = c.repo || c.where;
  return h('div', { class: 'card issuecard', 'data-issuecard': c.id, 'data-state': st.state },
    h('div', { class: 'hd' }, h('span', { class: 'tier W1' }, 'W1'), h('b', {}, c.title), h('span', { class: 'muted small' }, c.where)),
    h('div', { class: 'muted small' }, [`asked by ${c.requester}`, c.labels && c.labels.length ? `labels: ${c.labels.join(', ')}` : '', c.assignee ? `assignee: ${c.assignee}` : ''].filter(Boolean).join(' · ')),
    st.state !== 'waiting' ? h('div', { class: 'row' }, h('span', { class: `pill ${st.state === 'approved' ? 'ok' : 'bad'}`, 'data-issue-state': st.state }, `${st.state}${st.by ? ` by ${st.by}` : ''}`))
      : own && anyoneYou() ? [selfNote(), h('div', { class: 'row' }, ok, no, comment)]
      : own ? [h('div', { class: 'muted', 'data-issue-wait': c.id }, 'An approver creates it (it is in their Inbox): you asked for it.'),
        soloYou() ? soloApprove(name, (confirm) => post('approve', { solo: true, confirm }).then(after), 'issue created (self-approved, solo owner)') : null]
        : h('div', { class: 'row' }, ok, no, comment));
}
/** The agent's suggestion: a card "Create an issue?"; the person drafts it (nothing is created by the agent). */
function issueSuggestCard(sg, made, open) {
  return h('div', { class: 'card issuecard', 'data-issue-suggest': '' },
    h('div', { class: 'hd' }, h('b', {}, 'Create an issue?')),
    h('div', {}, sg.title), sg.why ? h('div', { class: 'muted small' }, sg.why) : null,
    made ? null : h('div', { class: 'row' }, h('button', { class: 'btn pri', 'data-issue-draftit': '', onclick: () => open({ about: sg.title }) }, 'Draft the issue')));
}
/**
 * The draft card of a new issue: the model drafts title and body from the conversation; the person edits them, picks
 * where (a Gitea repository, or a Jira or Linear intake), labels and an assignee, and creates it with one of two buttons:
 * "Create", or "Create — dop takes it", which adds the label an intake takes (off, with the reason, when no intake of
 * this profile reads that place). Create goes through the outbox and the Policy (W1: an approver creates it).
 * The server away (a deploy restarts it): the reads try again by themselves (api), and once it is back the form loads
 * what it missed (options, draft, labels, assignees) and clears the message. The assignee is picked from the people
 * Gitea lists for the repository (type to filter by login or name), never typed.
 */
function issueForm(o) {
  const status = h('p', { class: 'muted small', 'data-issue-status': '' }, 'Drafting from the conversation…');
  const err = h('div', { class: 'err', role: 'alert', 'data-issue-err': '' });
  const title = h('input', { type: 'text', maxlength: 255, 'aria-label': 'Issue title', 'data-issue-title': '' });
  const body = h('textarea', { rows: 10, maxlength: 20000, 'aria-label': 'Issue description', 'data-issue-body': '' });
  const repo = h('input', { type: 'text', placeholder: 'owner/name', 'aria-label': 'Repository', autocomplete: 'off', spellcheck: 'false', 'data-issue-repo': '' });
  const repoRow = h('div', { hidden: true }, h('label', { class: 'f' }, 'Repository'), repo);
  const labelsBox = h('div', { class: 'labels', 'data-issue-labels': '' });
  const labelsText = h('input', { type: 'text', placeholder: 'labels, comma separated (optional)', 'aria-label': 'Labels', 'data-issue-labeltext': '' });
  const dopHint = h('div', { class: 'muted small', 'data-issue-dophint': '' });
  // who the issue goes to: a picker of the people Gitea lists for the repository (no free text, no browser suggestions)
  const assigneeBox = h('div', { class: 'assignee', 'data-issue-assignees': '' });
  const assigneeRow = h('div', {}, h('label', { class: 'f' }, 'Assignee'), assigneeBox);
  const instr = h('input', { type: 'text', placeholder: 'e.g. shorter, only the disk part…', 'aria-label': 'Instruction for Regenerate', 'data-issue-instruction': '' });
  const regen = h('button', { type: 'button', class: 'btn sec', 'data-issue-regen': '' }, 'Regenerate');
  const create = h('button', { type: 'button', class: 'btn pri', 'data-issue-create': '', disabled: true }, 'Create');
  const createDop = h('button', { type: 'button', class: 'btn pri', 'data-issue-create-dop': '', disabled: true }, 'Create — dop takes it');
  const cancel = h('button', { class: 'btn', 'data-issue-cancel': '' }, 'Cancel');
  const tier = h('span', { class: 'tier W0', 'data-issue-tier': 'W0' }, 'W0');
  const whereBox = h('span', { 'data-issue-where': '' });
  let opts = null, once = null, where = null, have = [], picked = new Set(), seq = 0, aseq = 0, who = null, busy = false, waiting = false;
  const target = () => (opts && where ? opts.targets.find((t) => t.id === where.value) : null);
  // both buttons: off until options and a draft are in, or while a create is on its way; the dop one also without an intake
  const sync = () => {
    const off = busy || !opts || !opts.targets.length || !!opts.blocked || !once;
    const t = target();
    create.disabled = off;
    createDop.disabled = off || !t || !t.intake;
    createDop.title = t && !t.intake ? (t.unread || `No intake of this profile reads ${t.label}: dop would not see the label “${t.dopLabel}”.`) : t ? `Adds the label “${t.dopLabel}”: intake ${t.intake} picks it up.` : '';
  };
  const first = o.about ? `The issue is about: ${o.about}` : o.instruction || '';
  // the server was away: show it plainly, and load what is missing once it is back
  const failedRead = (e) => {
    err.textContent = e.message;
    if (!e.down || waiting) return;
    waiting = true;
    whenBack(() => {
      waiting = false;
      if (!el.isConnected) return;
      err.textContent = '';
      if (!opts) loadOptions();
      if (!once) draft(first);
      else if (opts) { loadLabels(); loadAssignees(); }
    });
  };
  const drawLabels = () => {
    const t = target();
    labelsBox.replaceChildren(...have.filter((l) => !t || l.toLowerCase() !== t.dopLabel.toLowerCase()).map((l) => h('button', { type: 'button', class: 'ttag', 'aria-pressed': String(picked.has(l)), 'data-issue-label': l, onclick: () => { if (picked.has(l)) picked.delete(l); else picked.add(l); drawLabels(); } }, l)));
    if (t && t.provider === 'gitea' && !have.length) labelsBox.append(h('span', { class: 'muted small' }, t.pattern && !repo.value.trim() ? 'Name the repository to see its labels.' : 'No labels in this repository.'));
  };
  const loadLabels = async () => {
    const t = target();
    have = []; picked = new Set(); drawLabels();
    if (!t || t.provider !== 'gitea' || (t.pattern && !/^[^/\s]+\/[^/\s]+$/.test(repo.value.trim()))) return;
    const at = ++seq;
    try {
      const r = await api('GET', `/api/chat/issue/labels?target=${encodeURIComponent(t.id)}${t.pattern ? `&repo=${encodeURIComponent(repo.value.trim())}` : ''}`);
      if (at === seq) { have = r.labels; drawLabels(); }
    } catch (e) { if (at === seq) failedRead(e); }
  };
  const assigneeNote = (text, kind) => { who = null; assigneeBox.replaceChildren(h('span', { class: 'muted small', 'data-issue-assignee-none': kind }, text)); };
  const loadAssignees = async () => {
    const t = target();
    const name = repo.value.trim();
    if (!t || !t.assignee) { aseq++; who = null; assigneeBox.replaceChildren(); return; }
    if (t.pattern && !/^[^/\s]+\/[^/\s]+$/.test(name)) { aseq++; assigneeNote('Name the repository first.', 'repo'); return; }
    const at = ++aseq;
    assigneeNote('Loading who can be assigned…', 'loading');
    try {
      const r = await api('GET', `/api/chat/issue/assignees?target=${encodeURIComponent(t.id)}${t.pattern ? `&repo=${encodeURIComponent(name)}` : ''}`);
      if (at !== aseq) return;
      if (!r.assignees.length) { assigneeNote('No one can be assigned in this repository.', 'empty'); return; }
      // type to filter by login or full name; Up/Down/Enter pick (the shared dropdown); "No one" first
      who = dd({ value: '', search: true, ariaLabel: 'Assignee', minWidth: 260, attrs: { 'data-issue-assignee': '' },
        options: [{ value: '', label: 'No one' }, ...r.assignees.map((a) => ({ value: a.login, label: a.fullName || a.login, hint: a.fullName ? a.login : undefined }))] });
      assigneeBox.replaceChildren(who);
    } catch (e) { if (at === aseq) { assigneeNote('Could not load who can be assigned.', 'error'); failedRead(e); } }
  };
  const onTarget = () => {
    const t = target();
    if (!t) return;
    repoRow.hidden = !t.pattern;
    assigneeRow.hidden = !t.assignee;
    labelsText.hidden = t.provider === 'gitea';
    dopHint.textContent = t.intake ? `“Create — dop takes it” adds the label “${t.dopLabel}”: intake ${t.intake} picks it up and dop works on it as a task.` : `No intake of this profile reads ${t.label}: dop would not see the label “${t.dopLabel}”, so it cannot take this one.`;
    sync();
    loadLabels();
    loadAssignees();
  };
  repo.addEventListener('change', () => { loadLabels(); loadAssignees(); });
  const fill = (d) => { title.value = d.title; body.value = d.body; if (!once) once = d.once; status.textContent = d.source === 'model' ? 'Drafted by the model from the conversation: read and edit it before you create it.' : 'No model now: a plain draft from the conversation. Edit it before you create it.'; };
  const draft = async (instruction) => {
    err.textContent = ''; regen.disabled = true;
    const was = status.textContent;
    status.textContent = 'Drafting from the conversation…';
    try { fill(await api('POST', '/api/chat/issue/draft', { chat: o.chat, ...(instruction ? { instruction } : {}), ...(title.value ? { title: title.value, body: body.value } : {}) }, { retry: true })); }
    catch (e) { failedRead(e); status.textContent = was; } finally { regen.disabled = false; sync(); }
  };
  regen.addEventListener('click', () => draft(instr.value.trim()));
  instr.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); draft(instr.value.trim()); } });
  cancel.addEventListener('click', () => o.onClose());
  const doCreate = async (dop) => {
    const t = target();
    if (!t || (dop ? createDop : create).disabled) return;
    err.textContent = ''; busy = true; sync();
    const labels = t.provider === 'gitea' ? [...picked] : labelsText.value.split(',').map((x) => x.trim()).filter(Boolean);
    try {
      const r = await api('POST', '/api/chat/issue', { chat: o.chat, once, target: t.id, ...(t.pattern ? { repo: repo.value.trim() } : {}), title: title.value, body: body.value, labels, dop, ...(t.assignee && who && who.value ? { assignee: who.value } : {}) });
      toast(r.state === 'created' ? `Created ${r.key}` : 'It waits for an approver');
      o.onDone(r);
    } catch (e) { err.textContent = e.message; busy = false; sync(); } // never sent again by itself: it may have gone through
  };
  create.addEventListener('click', () => doCreate(false));
  createDop.addEventListener('click', () => doCreate(true));
  body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doCreate(false); } });
  const el = h('div', { class: 'card issueform', 'data-issueform': '', role: 'group', 'aria-label': 'New issue' },
    h('div', { class: 'hd' }, h('b', {}, 'New issue'), tier, h('button', { class: 'btn', title: 'Close', 'aria-label': 'Close the issue draft', 'data-issue-close': '', onclick: () => o.onClose() }, '×')),
    status,
    h('label', { class: 'f' }, 'Where'), whereBox, repoRow,
    h('label', { class: 'f' }, 'Title'), title,
    h('label', { class: 'f' }, 'Description'), body,
    h('label', { class: 'f' }, 'Labels'), labelsBox, labelsText,
    assigneeRow,
    h('label', { class: 'f' }, 'Draft again'),
    h('div', { class: 'row regen' }, instr, regen),
    err,
    h('div', { class: 'row acts' }, create, createDop, cancel), dopHint);
  const loadOptions = async () => {
    let op;
    try { op = await api('GET', `/api/chat/issue/options?chat=${encodeURIComponent(o.chat)}`); } catch (e) { failedRead(e); return; }
    opts = op;
    tier.textContent = op.tier; tier.className = `tier ${op.tier}`; tier.dataset.issueTier = op.tier;
    create.textContent = op.tier === 'W1' ? 'Ask for approval' : 'Create';
    createDop.textContent = op.tier === 'W1' ? 'Ask for approval — dop takes it' : 'Create — dop takes it';
    if (!op.targets.length) { whereBox.replaceChildren(h('span', { class: 'muted', 'data-issue-notarget': '' }, 'Nowhere to file an issue: connect Gitea (a gitea intake, or a gitea-token credential with repositories), Jira or Linear in Settings.')); sync(); return; }
    const group = { gitea: 'Gitea', jira: 'Jira', linear: 'Linear' };
    where = dd({ value: op.default, options: op.targets.map((t) => ({ value: t.id, label: t.pattern ? `${t.label} (name the repository)` : t.label, group: group[t.provider], hint: t.intake ? `dop reads it (intake ${t.intake})` : undefined })), ariaLabel: 'Where to create the issue', attrs: { 'data-issue-target': '' }, onChange: onTarget });
    whereBox.replaceChildren(where);
    if (op.blocked) err.textContent = `Nothing can be created now: ${op.blocked}`;
    onTarget();
  };
  el.start = () => Promise.all([loadOptions(), draft(first)]);
  return el;
}

/** The contexts and chats with an answer not read yet (the Inbox marks its items with them). */
let chatUnread = new Set();
const chatSeen = (chats) => { chatUnread = new Set(chats.filter((c) => c.unread).flatMap((c) => [c.context, c.id])); };
const chatDot = (ctx) => (chatUnread.has(ctx) ? h('span', { class: 'pill you', 'data-chatunread': ctx, title: 'The agent answered in its chat' }, 'new answer') : null);
const CHAT_LEVEL_TEXT = { critical: 'Critical: a critical alert or a failed task', high: 'High: waits for a person (an approval, a blocked task, a question) or a high finding', medium: 'Medium: a task under way or a medium finding', low: 'Low: a low finding', done: 'Done' };
const CHAT_GROUPS = [['tasks', 'Tasks'], ['incidents', 'Incidents'], ['findings', 'Findings'], ['questions', 'Questions']];
/** The topic vocabulary of conversations (core topics.ts), as /api/chat gives it: slug, label, meaning, hue. */
let chatTopics = [];
const topicOf = (slug) => chatTopics.find((t) => t.slug === slug) || { slug, label: slug, meaning: '', hue: 220 };
/** A topic's chip: a span in a list item, a button where it does something. */
const topicChip = (slug, o = {}) => h(o.button ? 'button' : 'span', { class: 'ttag', 'data-tag': slug, style: `--h:${topicOf(slug).hue}`, title: topicOf(slug).meaning, ...(o.attrs || {}) }, topicOf(slug).label, ...(o.kids || []));
function noChat() {
  const setup = () => [h('p', {}, 'No agent answers here yet. It needs an Agent with role: chat and a ToolServer of type kubernetes.'),
    h('button', { class: 'btn pri', onclick: () => { draftYaml = `apiVersion: dop.hypersurgery.dev/v1alpha1\nkind: ToolServer\nmetadata:\n  name: cluster\n  workspace: ${me.workspace}\nspec:\n  type: kubernetes\n  tools:\n    - { name: list, tier: R }\n    - { name: get, tier: R }\n    - { name: logs, tier: R }\n    - { name: events, tier: R }\n`; location.hash = '#config/new'; } }, 'Start with the ToolServer')];
  const el = h('div', { class: 'empty', 'data-nochat': '' });
  // a work item of our own development (owner 2026-12-22): its agent works outside dop; no setup hint beside it
  const fill = () => {
    if (!el.isConnected && el.dataset.drawn) { removeEventListener('hashchange', fill); return; }
    el.dataset.drawn = '1';
    const w = /^#inbox\/tasks\/work-(\d+)/.exec(location.hash);
    if (w) {
      el.dataset.nochat = 'work';
      el.replaceChildren(h('p', { class: 'muted', 'data-nochat-work': w[1] }, `Work item ${w[1]} is our own development: its agent works outside dop. What it does is in its Terminal; what it waits for is on the item (its decision, Mark done, Not needed).`));
    } else { el.dataset.nochat = ''; el.replaceChildren(...setup()); }
  };
  fill();
  addEventListener('hashchange', fill);
  return el;
}
/**
 * The chat with the agent, one component in every place. A conversation is about a context: a task (`task:<key>`), a
 * finding or alert (`finding:<id>`), a Slack ask (`ask:<id>`) or a free `question`.
 * - `side` beside the Inbox: follows what is selected there; nothing selected → the conversations by group and
 *   "Ask a question". Beside a task (`fixed`): that task's conversation only.
 * - `drawer` over a page without the Inbox column (`fixed`): the conversation of one finding, over the page.
 * `draw` redraws what it shows only (the conversation or the list), so a question being typed stays.
 */
/** The chat full width on or off (Full width, f, Shift+C, Esc, #chat): kept in this browser; on, it clears a fold. */
function setChatFull(on) {
  try {
    localStorage.setItem('dop-chat-full', on ? '1' : '0');
    if (on && localStorage.getItem('dop-chat-fold') === '1') { localStorage.setItem('dop-chat-fold', '0'); dopPrefs.flush(); }
  } catch { /* storage off: for this page only */ }
  applyChatFull();
  applyChatFold();
  for (const x of document.querySelectorAll('.sidechat')) { if (x.syncFold) x.syncFold(); if (x.syncFull) x.syncFull(); }
  fitSoon();
}
const CTX_KIND = { task: 'Task', work: 'Work item', finding: 'Finding', node: 'Knowledge', approval: 'Approval', slack: 'Slack', question: 'Question' };
function chatPanel(d, o) {
  const fixed = !!o.fixed;
  const log = h('div', { class: 'chatlog', 'data-chatlog': '', 'aria-live': 'polite' });
  const box = h('textarea', { id: 'chatbox', rows: 3, maxlength: 4000, placeholder: 'Ask a question…', 'aria-label': 'Your question' });
  const send = h('button', { class: 'btn pri', id: 'chatsend' }, 'Ask');
  const err = h('div', { class: 'err', role: 'alert' });
  const empty = h('div', { class: 'empty' }, 'Ask a question to start. Each answer shows what was looked at.');
  const list = h('div', { class: 'chatlist', 'data-chatlist': '' });
  const title = h('b', { 'data-chattitle': '' });
  const where = h('a', { 'data-chatctx': '', hidden: true }, 'Open');
  const body = h('div', { class: 'chatbody' });
  // a conversation says where it sits, "Chats › <its title>": the step up shows the list (no "← All", owner 2026-12-23)
  const back = h('button', { type: 'button', class: 'up', 'data-chatback': '', title: 'All conversations' }, 'Chats');
  const crumb = h('span', { class: 'ccrumb', 'data-chatcrumb': '', hidden: true }, back, h('span', { class: 'sep', 'aria-hidden': 'true' }, '›'));
  const fresh = h('button', { class: 'btn', 'data-chatnew': '', title: 'A new question, about nothing in particular' }, 'Ask a question');
  // topic tags: of the conversation under its title (a click: the menu to add or remove one); over the list, a filter row
  const tagsRow = h('div', { class: 'ttags', 'data-chattags': '', hidden: true });
  // what the context brings into its conversation (a job: what dop asked, the access it could not get), from `o.notes`.
  // One flow (owner 2026-12-25 «справа происходит наложение чатов»): the notes sit IN the scrolling log at their place
  // in time, whole (no scroll of their own), the messages before and after them; while dop's questions wait and their
  // answer box is out of view, a sticky bar at the top of the log brings it back. The composer stays at the bottom.
  const noteSlot = h('div', { class: 'cnotes', 'data-chat-notes': '' });
  const askBar = h('button', { type: 'button', class: 'askbar', 'data-ask-bar': '', hidden: true });
  let askWatched = null; // the questions card the bar is for
  const askSeen = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => { const e = es.at(-1); askBar.hidden = !askWatched || e.isIntersecting; }, { root: log, threshold: 0.6 }) : null;
  askBar.addEventListener('click', () => {
    const q = noteSlot.querySelector('[data-asked]');
    if (!q) return;
    const ta = q.querySelector('li.open textarea') || q.querySelector('textarea');
    q.scrollIntoView({ block: q.offsetHeight > log.clientHeight ? 'end' : 'nearest' });
    // the field to write in the middle of the view: never under this bar, which stays until the button is in view
    if (ta) { ta.focus({ preventScroll: true }); if (q.offsetHeight > log.clientHeight) ta.scrollIntoView({ block: 'center' }); }
  });
  /** Puts the notes between the messages by time (a note's `data-at`; none: after the last message) and the bar on top. */
  const arrange = () => {
    if (!cur) return;
    if (noteSlot.parentNode !== log) log.append(noteSlot);
    const ats = [...noteSlot.querySelectorAll('[data-at]')].map((x) => Number(x.getAttribute('data-at'))).filter((x) => x > 0);
    const at = noteSlot.children.length && ats.length ? Math.min(...ats) : Infinity;
    const kids = [...log.children].filter((x) => x !== noteSlot && x !== askBar && x !== empty);
    let cut = kids.findIndex((x) => x.hasAttribute('data-at') && Number(x.getAttribute('data-at')) > at);
    if (cut < 0) cut = kids.length;
    // only what is on the wrong side moves: the notes stay put, so an answer being typed keeps its focus
    const before = kids.slice(0, cut), after = kids.slice(cut);
    if (before.some((x) => noteSlot.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING)) noteSlot.before(...before);
    if (after.some((x) => noteSlot.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_PRECEDING)) noteSlot.after(...after);
    if (log.firstChild !== askBar) log.prepend(askBar);
    if (kids.some((x) => x.hasAttribute('data-msg'))) empty.remove(); else if (empty.parentNode !== log || log.lastChild !== empty) log.append(empty);
    const q = noteSlot.querySelector('[data-asked]');
    if (q !== askWatched) {
      askWatched = q;
      if (askSeen) askSeen.disconnect();
      askBar.hidden = true;
      if (q) {
        const n = q.querySelectorAll('ol > li').length;
        askBar.replaceChildren(h('span', { class: 'dbadge' }, 'dop asked'), h('span', {}, `Answer the ${n === 1 ? 'question' : `${n} questions`}`), h('span', { 'aria-hidden': 'true' }, '↓'));
        if (askSeen) askSeen.observe(q.querySelector('[data-asked-send]') || q);
      }
    }
  };
  const drawNotes = () => {
    const xs = (o.notes && cur && cur.context ? o.notes(cur.context) : null) || [];
    const now = [...noteSlot.children];
    if (xs.length !== now.length || xs.some((x, i) => x !== now[i])) noteSlot.replaceChildren(...xs); // the same cards: left in place (focus, draft)
    arrange();
  };
  // a conversation about a node of the knowledge tree: what the answer may use (this only, with everything below, with related)
  let scope = 'this';
  const scopeRow = h('div', { class: 'kscope', 'data-kchat-scope': '', role: 'group', 'aria-label': 'What the answer uses', hidden: true });
  const drawScope = () => scopeRow.replaceChildren(h('span', { class: 'muted small' }, 'Uses'), ...KCHAT_SCOPES.map(([k, label, tip]) => h('button', { type: 'button', class: 'chip', 'data-kchat-scope-opt': k, 'aria-pressed': String(scope === k), title: tip, onclick: () => { scope = k; drawScope(); } }, label)));
  drawScope();
  // an issue from this conversation: the button, its draft card under the conversation, the issues made from it
  const issueBtn = h('button', { class: 'btn', 'data-issue-new': '', hidden: true, title: 'Create an issue from this conversation (or type /issue)' }, '+ Issue');
  // Archive (owner 2026-12-31): out of the person's list until something new is said in it; Undo in the toast
  const archBtn = h('button', { class: 'btn', 'data-chat-archive': '', hidden: true, title: 'Archive this conversation: out of your list until something new is said in it (Show older and the search still find it)' }, 'Archive');
  const issueSlot = h('div', { class: 'issueslot', 'data-issueslot': '' });
  const issuesRow = h('div', { class: 'issues', 'data-chatissues': '', hidden: true });
  let issue = null;
  const filt = h('div', { class: 'fbar ttbar', role: 'group', 'aria-label': 'Show conversations about', 'data-tagfilter': '' });
  let tagSel = null; // the topic the list is filtered by
  const olderOpen = new Set(); // the groups whose archived conversations are shown (N older · Show)
  if (d.topics) chatTopics = d.topics;
  let cur = null; // { id, context }: a conversation (id null until its first message); null: the list
  let busy = false;
  let seq = 0; // what is shown changed: an answer on its way for the one before is dropped
  let asked = 0, applied = 0; // draws of the same conversation may finish out of order: an older one never wins
  // the link to the context, unless it is the page the chat is on
  const head = (label, href) => { if (title.textContent !== label) title.textContent = label; where.hidden = !href || location.hash === href; if (href) where.href = href; curHref = href || null; drawChip(); };
  // full width: what the conversation is about as a chip in its header, a link back to it (the page shows again)
  const chip = h('a', { class: 'cchip', 'data-chat-ctxchip': '', hidden: true });
  let curHref = null;
  chip.addEventListener('click', (e) => {
    if (!chip.hasAttribute('href') || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setChatFull(false);
    if (location.hash !== curHref) location.hash = curHref;
  });
  function drawChip() {
    const c = cur && cur.context;
    chip.hidden = !c;
    if (!c) return;
    const k = c === 'question' ? 'question' : c.split(':')[0];
    const kind = CTX_KIND[k] || k.charAt(0).toUpperCase() + k.slice(1);
    const ref = c === 'question' ? 'free' : c.slice(k.length + 1);
    chip.dataset.kind = k;
    patchKids(chip, h('b', {}, kind), ref);
    if (curHref && k !== 'question') { chip.href = curHref; chip.title = `Open the ${kind.toLowerCase()} (back to the column)`; }
    else { chip.removeAttribute('href'); chip.title = k === 'question' ? 'A free question, about nothing in particular' : kind; }
  }
  const closeIssue = () => { issue = null; issueSlot.replaceChildren(); };
  const show = (c) => {
    cur = c; seq++; err.textContent = ''; busy = false; send.disabled = false;
    closeIssue(); issueBtn.hidden = !c || !c.id || /^node:/.test(c.context || ''); issuesRow.hidden = true; issuesRow.replaceChildren();
    archBtn.hidden = !c || !c.id; delete archBtn.dataset.archived; archBtn.textContent = 'Archive';
    crumb.hidden = fixed || !c || !d.agent;
    closeMenu(); tagsRow.hidden = true; tagsRow.replaceChildren();
    scopeRow.hidden = !(c && /^node:/.test(c.context || ''));
    curHref = null; drawChip(); paintHist();
    if (!c) { noteSlot.replaceChildren(); head('Conversations', null); box.placeholder = 'Ask a question…'; body.replaceChildren(filt, list); return; }
    box.placeholder = /^work:/.test(c.context) ? 'A message to the agent working on this: it goes to the agent; approvals stay buttons' : c.context === 'question' ? 'Which pods restart, and why? (/access for access)' : /^node:/.test(c.context) ? 'Ask about this… or "add: …", "F8 is wrong, remove it"' : 'Ask about this…';
    log.replaceChildren();
    body.replaceChildren(log);
    drawNotes();
  };
  const tell = (ctx) => { if (o.onOpen) o.onOpen(ctx); };
  /** The menu of a conversation's tags: every topic, a click adds or removes it (a person's choice wins over the automatic ones). */
  let menu = null;
  const onDoc = (e) => { if (menu && !tagsRow.contains(e.target)) closeMenu(); };
  function closeMenu() { if (!menu) return; menu.remove(); menu = null; document.removeEventListener('mousedown', onDoc, true); }
  const openMenu = (id, tags, from) => {
    if (menu) { closeMenu(); return; }
    const pick = async (slug) => {
      err.textContent = '';
      try {
        const r = await api('POST', '/api/chat/tags', { chat: id, ...(tags.includes(slug) ? { remove: slug } : { add: slug }) });
        closeMenu();
        if (cur && cur.id === id) drawTags(id, r.tags);
        if (from && from.isConnected) from.focus();
      } catch (e) { err.textContent = e.message; }
    };
    menu = h('div', { class: 'tmenu', role: 'menu', 'data-tagmenu': '', 'aria-label': 'Topics of this conversation' },
      h('p', { class: 'muted' }, `Up to 3. Yours stay, whatever is found automatically.`),
      chatTopics.map((t) => h('button', { role: 'menuitemcheckbox', 'aria-checked': String(tags.includes(t.slug)), 'data-tagopt': t.slug, title: t.meaning, onclick: () => pick(t.slug) },
        h('span', { class: 'ck', 'aria-hidden': 'true' }, tags.includes(t.slug) ? '✓' : ''), topicChip(t.slug), h('span', { class: 'muted small' }, t.meaning))));
    menu.addEventListener('keydown', (e) => {
      const items = [...menu.querySelectorAll('button')];
      const i = items.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); closeMenu(); if (from) from.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    });
    tagsRow.append(menu);
    document.addEventListener('mousedown', onDoc, true);
    const first = menu.querySelector('[aria-checked=true]') || menu.querySelector('button');
    if (first) first.focus();
  };
  /** The tags under the title; editable once the conversation exists. Not redrawn while its menu is open. */
  function drawTags(id, tags) {
    if (menu) return;
    tagsRow.hidden = !tags.length && !id;
    patchKids(tagsRow, ...tags.map((t) => id ? topicChip(t, { button: true, attrs: { 'aria-haspopup': 'menu', title: `${topicOf(t).meaning}. Click to change the topics`, onclick: (e) => openMenu(id, tags, e.currentTarget) } }) : topicChip(t)),
      id ? h('button', { class: 'ttag add', 'data-tagadd': '', 'aria-haspopup': 'menu', title: 'Add or remove a topic', onclick: (e) => openMenu(id, tags, e.currentTarget) }, tags.length ? '+' : '+ Topic') : '');
  }
  /** A conversation's row in the list; `old`: one out of the list (archived), shown under N older. */
  const listRow = (c, old) => h('a', { href: c.href || '#', 'data-chat': c.id, 'data-context': c.context, ...(old ? { 'data-archived': c.archived || 'hand', class: 'old' } : {}), ...(c.level && c.level !== 'info' ? { 'data-level': c.level, title: CHAT_LEVEL_TEXT[c.level] } : {}), onclick: (e) => { e.preventDefault(); openChat(c, true); } },
    h('span', {}, c.unread ? h('i', { class: 'udot', 'data-unread': '', title: 'a new answer' }) : null,
      c.waiting ? h('b', { class: 'lvl wait', 'data-waiting': String(c.waiting) }, c.waiting > 1 ? `${c.waiting} wait for you` : 'waits for you') : ['critical', 'high'].includes(c.level) ? h('b', { class: `lvl ${c.level}` }, c.level) : null,
      c.context === 'question' ? c.title : c.label),
    h('span', { class: 'muted' }, c.running ? 'answering…' : [c.context === 'question' ? '' : `${c.title} · `, h('span', { 'data-ago': '' }, ago(c.at)), old ? ` · ${c.archived === 'done' ? 'finished' : 'archived'}` : '']),
    c.tags && c.tags.length ? h('span', { class: 'tline', 'data-chattagsof': c.id }, c.tags.map((t) => topicChip(t))) : null);
  /** "N older · Show" under a group: the conversations out of the list (archived by hand, or a finished task's). */
  const olderToggle = (g, n, open, flip) => h('p', { class: 'older muted small', 'data-chat-older': g },
    `${n} older · `, h('button', { type: 'button', class: 'linkish', 'aria-expanded': String(open), 'data-chat-older-show': g, title: open ? 'Hide the archived conversations' : 'Show the archived conversations: archived by you, or about a finished task' , onclick: flip }, open ? 'Hide' : 'Show'));
  const drawList = async () => {
    const at = seq;
    let r, old = null;
    const q = tagSel ? `tag=${encodeURIComponent(tagSel)}` : '';
    try { [r, old] = await Promise.all([api('GET', `/api/chat${q ? `?${q}` : ''}`), olderOpen.size ? api('GET', `/api/chat?archived=1${q ? `&${q}` : ''}`) : null]); } catch (e) { err.textContent = e.message; return; }
    if (at !== seq || cur) return;
    if (r.topics) chatTopics = r.topics;
    if (!tagSel) chatSeen(r.chats); // a filtered list is not all of them: the marks on the Inbox stay as they are
    const counts = r.counts || {};
    const older = r.older || {};
    const shown = chatTopics.filter((t) => counts[t.slug] || t.slug === tagSel);
    filt.hidden = !shown.length;
    patchKids(filt, ...shown.map((t) => topicChip(t.slug, { button: true, attrs: { 'aria-pressed': String(t.slug === tagSel), 'data-tagfilter-tag': t.slug, title: `${t.meaning}. ${t.slug === tagSel ? 'Click again to show all' : 'Click to show only these'}`,
      onclick: () => { tagSel = tagSel === t.slug ? null : t.slug; drawList(); } }, kids: [h('b', {}, String(counts[t.slug] || 0))] })));
    const groups = CHAT_GROUPS.filter(([g]) => (g !== 'findings' && !tagSel) || r.chats.some((c) => c.group === g) || older[g]);
    if (tagSel && !groups.length) { list.replaceChildren(h('p', { class: 'muted small' }, `No conversation about ${topicOf(tagSel).label}.`)); return; }
    patchKids(list, ...groups.map(([g, label]) => {
      // the count is of the rows shown; the archived ones are under "N older"
      const cs = r.chats.filter((c) => c.group === g);
      const open = olderOpen.has(g) && !!old;
      const os = open ? old.chats.filter((c) => c.group === g) : [];
      return h('section', { 'data-chatgroup': g }, h('p', { class: 'lbl' }, label, cs.length ? ` · ${cs.length}` : ''),
        cs.length ? cs.map((c) => listRow(c, false))
          : h('p', { class: 'muted small' }, g === 'tasks' ? (older[g] ? 'Nothing open: the finished ones are below.' : 'Select a task or an approval to talk about it.') : g === 'incidents' ? 'Alerts and urgent findings: "Discuss" in Inbox → Findings.' : 'Ask about anything below.'),
        older[g] ? olderToggle(g, older[g], open, () => { if (olderOpen.has(g)) olderOpen.delete(g); else olderOpen.add(g); drawList(); }) : null,
        os.map((c) => listRow(c, true)));
    }));
  };
  const draw = async () => {
    if (!cur) return drawList();
    if (!cur.id) return;
    const at = seq;
    const n = ++asked;
    const id = cur.id;
    let c;
    try { c = await api('GET', `/api/chat/${encodeURIComponent(id)}`); } catch (e) { err.textContent = e.message; return; }
    // a button pressed in the conversation (Run on a command card) is not taken from under the hand: the messages are
    // drawn anew on every event of any chat, and a redraw between press and release lost the click without a word
    if (handsOn.down && log.matches(':active, :has(:active)')) await new Promise((r) => { const go = () => { removeEventListener('pointerup', go, true); removeEventListener('pointercancel', go, true); setTimeout(r, 30); }; addEventListener('pointerup', go, true); addEventListener('pointercancel', go, true); setTimeout(go, 15_000); });
    if (at !== seq || n < applied) return; // another conversation was opened meanwhile, or a newer draw is on screen
    applied = n;
    issueBtn.hidden = /^node:/.test(c.context || ''); // a chat about knowledge changes facts only, by cards
    archBtn.hidden = false;
    if (c.archived) archBtn.dataset.archived = c.archived; else delete archBtn.dataset.archived;
    { const t = c.archived ? 'Unarchive' : 'Archive'; if (archBtn.textContent !== t) archBtn.textContent = t; }
    archBtn.title = c.archived === 'done' ? 'Unarchive: its task is finished, so it left your list by itself; keep it in the list until you archive it' : c.archived ? 'Unarchive: back in your list' : 'Archive this conversation: out of your list until something new is said in it (Show older and the search still find it)';
    issuesRow.hidden = !(c.issues || []).length;
    patchKids(issuesRow, ...(c.issues || []).flatMap((i) => [h('span', { class: 'muted' }, 'Issue'), httpUrl(i.url) ? h('a', { href: httpUrl(i.url), target: '_blank', rel: 'noopener noreferrer', 'data-chatissue': i.key }, i.key) : h('b', { 'data-chatissue': i.key }, i.key),
      i.task && location.hash !== i.task ? h('a', { href: i.task, 'data-chatissue-task': i.key }, '→ its task') : null].filter(Boolean)));
    chatUnread.delete(c.context); chatUnread.delete(c.id);
    for (const x of list.querySelectorAll(`[data-chat="${c.id}"] [data-unread]`)) x.remove(); // read: the list shows it at once
    cur.context = c.context;
    head(c.context === 'question' ? (c.messages[0] ? c.messages[0].text.slice(0, 120) : 'Question') : c.label, c.href);
    drawTags(id, c.tags || []);
    const low = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    busy = !!c.running; send.disabled = busy;
    // a SQL change shows after the answer that proposed it (its time); one from the task's steps at the end
    const cards = new Map();
    const tail = [];
    for (const ch of c.changes || []) {
      const i = c.messages.findIndex((m) => m.role === 'agent' && m.at >= ch.at && !(m.data && m.data.db));
      if (i < 0) tail.push(sqlCard(ch)); else cards.set(i, [...(cards.get(i) || []), sqlCard(ch)]);
    }
    const made = c.messages.some((m) => m.data && m.data.issue);
    const own = (m) => m.data && (m.data.issue || m.data.issueCard || m.data.issueSuggest || m.data.secretRefused || m.data.remembered || m.data.direct || m.data.directSuggest || m.data.accessRequest || m.data.answerDraft || m.data.budgetProposal || m.data.capped || m.data.allowanceRan); // a card says it all
    // the Remember button of a person's own message: dop keeps it as one fact, confirmed as theirs (SPEC §5.6.14)
    const kept = new Set(c.messages.map((m) => m.data && m.data.remembered && m.data.remembered.of).filter(Boolean));
    const rememberBtn = (m) => (m.role === 'person' && !kept.has(m.id) && (!me || m.by === me.name) ? h('button', { type: 'button', class: 'linkish remember-me', 'data-remember-msg': m.id, title: 'Keep what you wrote as a fact dop knows (confirmed as yours, with Undo)',
      onclick: async (e) => { const btn = e.currentTarget; btn.disabled = true; try { await api('POST', `/api/chat/${encodeURIComponent(id)}/remember`, { message: m.id }); await draw(); } catch (x) { err.textContent = x.message; btn.disabled = false; } } }, '＋ Remember') : null);
    const kc = (m) => m.data && m.data.kchat;
    const said = (m) => (kc(m) ? [rich(m.text, { cite: (ref) => kcite(ref, kc(m).cites[ref], o) }), h('p', { class: 'muted small kfrom' }, `From ${many(kc(m).facts, 'fact')}${kc(m).docs ? `, ${many(kc(m).docs, 'doc excerpt')}` : ''} · ${KCHAT_SCOPE_TEXT[kc(m).scope] || ''}`)] : rich(m.text));
    const msgs = [...c.messages.flatMap((m, i) => [h('div', { class: `msg ${m.role}${m.data && m.data.failed ? ' failed' : ''}${kc(m) && kc(m).unknown ? ' unknown' : ''}`, 'data-msg': m.role, 'data-at': m.at, ...(kc(m) ? { 'data-kchat-answer': m.id } : {}) }, m.role === 'person' ? [h('p', { style: 'white-space:pre-wrap' }, m.text), rememberBtn(m)] : own(m) ? null : said(m),
      m.data && m.data.remembered ? rememberedCard(m, id, draw) : null,
      m.data && Array.isArray(m.data.kfacts) ? factActionsCard(m, id, draw) : null,
      m.data && m.data.ssh ? sshCard(m.data, id, draw, m.id) : null,
      m.data && m.data.allowanceRan ? h('div', { class: 'muted small allowance-ran', 'data-allowance-ran': m.data.allowanceRan.id }, `Ran under ${m.by && me && m.by === me.name ? 'your' : 'the'} task allowance on ${m.data.allowanceRan.host}: `, h('code', {}, (m.data.allowanceRan.argv || []).map(shq).join(' '))) : null,
      m.data && m.data.permissions ? h('div', { class: 'row' }, h('a', { class: 'btn small', href: rulesHref('permissions'), 'data-open-permissions': '' }, 'Open Settings → Access → Rules & approvals → Permissions')) : null,
      m.data && m.data.issue ? issueDoneCard(m.data.issue, m, id, draw) : null,
      m.data && m.data.direct && !m.data.issue ? directCard(m, id, draw) : null,
      m.data && m.data.directSuggest ? directSuggestCard(m, id, draw) : null,
      m.data && m.data.accessRequest ? accessRequestCard(m, id, draw) : null,
      m.data && m.data.answerDraft ? answerDraftCard(m, id, draw) : null,
      m.data && m.data.budgetProposal ? budgetProposalCard(m, id, draw) : null,
      m.data && m.data.capped ? cappedCard(m, id, draw) : null,
      m.data && m.data.openedFrom ? h('p', { class: 'muted small', 'data-opened-from': '' }, 'Opened from ', h('a', { href: `#chat/${encodeURIComponent(m.data.openedFrom.chat)}` }, 'another conversation'), ' at your request.') : null,
      m.data && m.data.access ? accessEl(m.data.access, { key: `msg:${m.id}`, chat: id }) : null,
      m.data && m.data.accessAsk ? h('div', { class: 'row', 'data-access-examples': '' }, ['/access github.com/acme/api read', '/access github.com/acme pr', '/access server web-1 as deploy'].map((x) => h('button', { type: 'button', class: 'chip', onclick: () => { box.value = x; box.focus(); } }, x))) : null,
      m.data && m.data.accessProposed ? accessProposedEl(m.data.accessProposed) : null,
      m.data && m.data.agentTools ? agentToolsCard(m.data.agentTools, id, c.messages, draw) : null,
      m.data && m.data.connectSystem ? connectSystemCard(m.data.connectSystem) : null,
      m.data && m.data.secretRefused ? secretRefusedEl(m.data.secretRefused, m.text) : null,
      m.data && m.data.issueCard ? issueApproval(m.data.issueCard, id, issueState(c.messages, m.data.issueCard.id), draw) : null,
      m.data && m.data.issueSuggest ? issueSuggestCard(m.data.issueSuggest, made, openIssue) : null,
      m.data && m.data.looks && m.data.looks.length ? h('details', {}, h('summary', {}, `Looked at ${many(m.data.looks.length, 'thing')}`), h('ul', {}, m.data.looks.map((l) => h('li', {}, lookText(l))))) : null), ...(cards.get(i) || [])]), ...tail,
      ...(c.running ? [h('div', { class: 'msg agent', 'data-running': '', 'data-at': Date.now() }, c.running.output
          ? [h('p', { class: 'muted' }, `Running on ${c.running.output.host}: `, h('code', {}, c.running.output.argv.map(shq).join(' '))), h('pre', { class: 'sshlive', 'data-ssh-live': c.running.output.card }, c.running.output.text || '…')]
          : h('p', { class: 'muted' }, c.running.looks.length ? `Looking: ${lookText(c.running.looks.at(-1))}…` : 'Thinking…'), h('button', { class: 'btn', onclick: () => api('POST', '/api/chat/stop', { chat: id }) }, 'Stop'))]
        : c.messages.length && c.messages.at(-1).role === 'person' ? [h('div', { class: 'msg agent failed', 'data-at': c.messages.at(-1).at + 1 }, h('p', {}, 'No answer: dop was restarted. Ask again.'))] : [])];
    // the same conversation drawn again with nothing new (an event of another chat, of a task): the nodes stay as they are
    // (owner 2026-12-31: the open task chat blinked every few seconds); anything new or changed: drawn anew
    const now = [...log.children].filter((x) => x !== noteSlot && x !== askBar && x !== empty);
    if (kidsSig(now) !== kidsSig(msgs)) {
      for (const x of now) x.remove();
      log.append(...msgs);
    }
    arrange();
    histSoon();
    if (low) log.scrollTop = log.scrollHeight;
    // a command's output streams while it runs: drawn again each second until it is done
    if (c.running && c.running.output) setTimeout(() => { if (cur && cur.id === id && at === seq) draw(); }, 1000);
  };
  /** The conversation of a context: the person's one about it, or an empty one that is made by the first question. */
  const openContext = async (context) => {
    show({ id: null, context });
    if (context === 'question') { head('New question', null); return; }
    head('…', null);
    const at = seq;
    let r;
    try { r = await api('GET', `/api/chat/about?context=${encodeURIComponent(context)}`); } catch (e) { if (at === seq) err.textContent = e.message; return; }
    if (at !== seq) return;
    head(r.label, r.href);
    drawTags(r.id, r.tags || []);
    if (r.id) { cur.id = r.id; body.replaceChildren(log); await draw(); log.scrollTop = log.scrollHeight; }
  };
  const openChat = async (c, picked) => {
    show({ id: c.id, context: c.context || 'question' });
    head(c.context === 'question' ? c.title || '' : c.label || '', c.href);
    if (picked) tell(c.context && c.context !== 'question' ? c.context : null);
    await draw();
    log.scrollTop = log.scrollHeight;
  };
  const showList = () => { show(null); tell(null); return drawList(); };
  /** The draft card of a new issue from this conversation: `/issue <instruction>`, "+ Issue", or the agent's suggestion. */
  function openIssue(x = {}) {
    if (!cur || !cur.id) { err.textContent = 'Ask something first: an issue is drafted from the conversation.'; return; }
    err.textContent = '';
    const chat = cur.id;
    const f = issueForm({ chat, ...x, onClose: () => { if (issue === f) closeIssue(); }, onDone: () => { if (issue === f) closeIssue(); if (cur && cur.id === chat) draw(); } });
    issue = f;
    issueSlot.replaceChildren(f);
    f.scrollIntoView({ block: 'nearest' });
    f.start().then(() => { const t = f.querySelector('[data-issue-title]'); if (issue === f && t && !t.contains(document.activeElement)) t.focus(); });
  }
  issueBtn.addEventListener('click', () => openIssue());
  const archive = async (id, on) => {
    archBtn.disabled = true;
    try { await api('POST', `/api/chat/${encodeURIComponent(id)}/${on ? 'archive' : 'unarchive'}`); } catch (e) { err.textContent = e.message; return false; } finally { archBtn.disabled = false; }
    histSoon();
    return true;
  };
  archBtn.addEventListener('click', async () => {
    if (!cur || !cur.id) return;
    const id = cur.id;
    if (archBtn.dataset.archived) { if (await archive(id, false)) { toast('Back in your list'); draw(); } return; }
    if (!(await archive(id, true))) return;
    // archived: back to the list, where it is no more; Undo brings it back
    if (!fixed) showList(); else draw();
    toast('Archived: out of your list', async () => { if (await archive(id, false)) { toast('Back in your list'); if (cur && cur.id === id) draw(); else if (!cur) drawList(); } });
  });
  const newQuestion = () => { show({ id: null, context: 'question' }); head('New question', null); tell(null); box.focus(); };
  const ask = async () => {
    const text = box.value.trim();
    if (!text || busy) return;
    const slash = !/^node:/.test((cur && cur.context) || "") && /^\/issue(?:\s+([\s\S]*))?$/i.exec(text);
    if (slash) { if (cur && cur.id) box.value = ''; openIssue({ instruction: (slash[1] || '').trim() }); return; }
    if (!cur) newQuestion();
    const c = cur;
    err.textContent = ''; send.disabled = true;
    try {
      const r = await api('POST', '/api/chat', { text, ...(c.id ? { chat: c.id } : { context: c.context }), ...(/^node:/.test(c.context || '') ? { scope } : {}) });
      box.value = '';
      try { if (o.mode !== 'drawer') sessionStorage.removeItem('dop-chat-draft'); } catch { /* storage off */ }
      if (cur !== c) return;
      if (!c.id) { c.id = r.id; body.replaceChildren(log); }
      await draw();
      log.scrollTop = log.scrollHeight;
    } catch (e) { budgetErr(err, e.message); send.disabled = busy; }
  };
  send.addEventListener('click', ask);
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(); } });
  // the half-written message of the chat beside the Inbox and a task survives a reload of this tab (sessionStorage, never
  // the server); sent or emptied, it is gone
  const draftKey = o.mode === 'drawer' ? null : 'dop-chat-draft';
  if (draftKey) {
    // only into the first chat this page load makes: another page's new chat starts empty, as before
    if (!chatDraftBack) { chatDraftBack = true; try { const kept = sessionStorage.getItem(draftKey); if (kept && !box.value) box.value = kept; } catch { /* storage off */ } }
    box.addEventListener('input', () => { try { if (box.value) sessionStorage.setItem(draftKey, box.value); else sessionStorage.removeItem(draftKey); } catch { /* full or off */ } });
  }
  back.addEventListener('click', showList);
  fresh.addEventListener('click', newQuestion);
  const drawer = o.mode === 'drawer';
  const el = h('aside', { class: `sidechat${drawer ? ' drawer' : ''}`, 'data-chatpanel': o.mode, 'aria-label': 'Chat' });
  const toggle = drawer ? null : h('button', { class: 'btn chattoggle', 'data-chattoggle': '', 'aria-expanded': 'false', title: 'Chat with the agent' }, ico(ICON.chat, 16), 'Chat');
  const open = (on) => { el.classList.toggle('open', on); if (toggle) toggle.setAttribute('aria-expanded', String(on)); if (o.onShow) o.onShow(on); if (on) { log.scrollTop = log.scrollHeight; if (d.agent || o.noAgentOk) box.focus(); } };
  if (toggle) toggle.addEventListener('click', () => open(!el.classList.contains('open')));
  const shut = h('button', { class: 'btn x', title: 'Close the chat', 'aria-label': 'Close the chat' }, '×');
  shut.addEventListener('click', () => (drawer && o.onClose ? o.onClose() : open(false)));
  // the chat beside a page folds to a slim rail (owner 2026-12-29): the button in its header, the rail to open it again,
  // `c` from the keyboard; one choice for the Inbox and a job's page. Folded, a question dop waits on or a new answer is a
  // dot on the rail (and on the "Chat" buttons of narrower screens), never hidden.
  const foldBtn = drawer ? null : h('button', { type: 'button', class: 'btn fold', 'data-chatfold': '', 'aria-label': 'Hide chat', 'aria-expanded': 'true', 'aria-keyshortcuts': 'c', title: 'Hide chat (c)' }, ico(FOLD_ICON, 14));
  // folded, one square button: the nav's chat glyph centred, the dot on its corner, its name in a tip (no native title:
  // one tip, not two), "dop asked" under it while a question waits (owner 2026-12-30)
  const railTip = h('span', { class: 'rtip', 'data-rail-tip': '', 'aria-hidden': 'true' }, 'Show chat (c)');
  const rail = drawer ? null : h('button', { type: 'button', class: 'chatrail', 'data-chatrail': '', 'aria-label': 'Show chat', 'aria-expanded': 'false', 'aria-keyshortcuts': 'c' },
    ico(ICON.chat, 16), h('i', { class: 'raildot', 'data-rail-dot': '', hidden: true }), railTip, h('span', { class: 'rl', 'aria-hidden': 'true' }, 'dop asked'));
  const badges = new Set(rail ? [rail] : []); // what carries the dot: the rail, the "Chat" buttons
  if (toggle) badges.add(toggle);
  /** What waits in this chat: `wait` (dop asked, a conversation waits for you), `new` (an answer not read yet), or ''. */
  const signal = () => (noteSlot.querySelector('[data-asked]') || list.querySelector('[data-waiting]') ? 'wait' : chatUnread.size || list.querySelector('[data-unread]') ? 'new' : '');
  let painted = null;
  const paint = () => {
    const sg = signal();
    if (sg === painted) return;
    painted = sg;
    el.dataset.signal = sg;
    const say = sg === 'wait' ? 'dop asked: a question waits for your answer' : sg === 'new' ? 'a new answer' : '';
    for (const b of badges) {
      let dot = b.querySelector('[data-rail-dot]');
      if (!dot) { dot = h('i', { class: 'raildot', 'data-rail-dot': '', hidden: true }); b.append(dot); }
      dot.hidden = !sg; dot.dataset.railDot = sg;
      if (say) b.setAttribute('aria-description', say); else b.removeAttribute('aria-description');
      if (b === rail) railTip.textContent = `Show chat (c)${say ? ` · ${say}` : ''}`;
    }
  };
  let paintOwed = false;
  if (!drawer && typeof MutationObserver === 'function') new MutationObserver(() => { if (paintOwed) return; paintOwed = true; requestAnimationFrame(() => { paintOwed = false; paint(); }); }).observe(el, { childList: true, subtree: true });
  const syncFold = () => {
    if (!foldBtn) return;
    const on = document.documentElement.hasAttribute('data-chatfold');
    foldBtn.setAttribute('aria-expanded', 'true'); rail.setAttribute('aria-expanded', 'false'); // each says what it does; folded only one of them shows
    el.classList.toggle('folded', on);
  };
  el.syncFold = syncFold;
  const fold = (on) => {
    const had = el.contains(document.activeElement);
    localStorage.setItem('dop-chat-fold', on ? '1' : '0');
    dopPrefs.flush(); // at once, not after the debounce: a reload right after keeps it
    if (on && chatFull()) { localStorage.setItem('dop-chat-full', '0'); applyChatFull(); } // folded from full width: the rail
    applyChatFold();
    for (const x of document.querySelectorAll('.sidechat')) { if (x.syncFold) x.syncFold(); if (x.syncFull) x.syncFull(); }
    fitSoon();
    if (on) { if (had || document.activeElement === document.body) rail.focus(); }
    else if (had || document.activeElement === document.body || document.activeElement === rail) (d.agent || o.noAgentOk ? box : foldBtn).focus();
    paint();
  };
  if (foldBtn) { foldBtn.addEventListener('click', () => fold(true)); rail.addEventListener('click', () => fold(false)); syncFold(); }
  // full width (owner 2026-12-30), the third open state: the button beside Hide, `f` in the chat, Shift+C anywhere, Esc
  // or the same button back to the column. Only where the chat is a column or a drawer (from 1101 px): a phone's chat is
  // a full-screen sheet already
  const fullBtn = drawer ? null : h('button', { type: 'button', class: 'btn full', 'data-chatwide': '', 'aria-pressed': 'false', 'aria-keyshortcuts': 'f Shift+C', 'aria-label': 'Full width', title: 'Full width (f, Shift+C)' }, ico(FULL_ICON, 14));
  const canFull = () => !!fullBtn && el.isConnected && getComputedStyle(fullBtn).display !== 'none';
  const full = (on) => {
    const had = el.contains(document.activeElement) ? document.activeElement : null;
    setChatFull(on);
    if (had && had.isConnected && getComputedStyle(had).display !== 'none') had.focus({ preventScroll: true });
    else if (on && (d.agent || o.noAgentOk)) box.focus();
    else if (fullBtn) fullBtn.focus();
    if (on) { log.scrollTop = log.scrollHeight; }
  };
  // the person's conversations on a rail inside the full-width chat (the same list as Chats, newest first), a search
  // over their titles and what they are about; it folds to icons
  const histSearch = h('input', { type: 'search', placeholder: 'Search conversations', 'aria-label': 'Search conversations', 'data-chist-search': '', autocomplete: 'off' });
  const histList = h('div', { class: 'chl', 'data-chist-list': '' });
  const histFold = h('button', { type: 'button', class: 'btn', 'data-chist-fold': '' });
  const histNew = h('button', { type: 'button', class: 'btn', 'data-chist-new': '', 'aria-label': 'New question', title: 'New question' }, ico(PLUS_ICON, 14));
  const hist = drawer || !d.agent ? null : h('aside', { class: 'chist', 'data-chat-history': '', 'aria-label': 'Your conversations' }, h('div', { class: 'chh' }, h('p', { class: 'lbl' }, 'Conversations'), histNew, histFold), histSearch, histList);
  let histRows = null, histOld = null, histOlder = {}, histT = 0;
  const histOpen = new Set(); // the groups of the rail whose archived conversations are shown
  function paintHist() {
    if (!hist || !histRows) return;
    const words = histSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const hit = (c) => { const t = `${c.title || ''} ${c.label || ''} ${c.context || ''} ${(c.tags || []).join(' ')}`.toLowerCase(); return words.every((w) => t.includes(w)); };
    const xs = histRows.filter(hit).sort((a, b) => b.at - a.at);
    const olds = (histOld || []).filter(hit).sort((a, b) => b.at - a.at);
    const anyOlder = CHAT_GROUPS.some(([g]) => histOlder[g]);
    if (!xs.length && !anyOlder) { patchKids(histList, h('p', { class: 'muted small', 'data-chist-none': '' }, histRows.length ? 'No conversation matches.' : 'No conversations yet: ask a question.')); return; }
    const row = (c, old) => h('a', { href: c.href || `#chat/${encodeURIComponent(c.id)}`, 'data-chist-item': c.id, 'aria-current': String(!!cur && cur.id === c.id), ...(old ? { 'data-archived': c.archived || 'hand', class: 'old' } : {}),
      onclick: (e) => {
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        // a job's page keeps its own conversation: another one opens beside the Inbox, still full width
        if (fixed) { location.hash = `#chat/${encodeURIComponent(c.id)}`; return; }
        openChat(c, true);
      } },
      h('span', {}, c.unread ? h('i', { class: 'udot', title: 'a new answer' }) : null, c.context === 'question' ? c.title : c.label),
      h('span', { class: 'muted' }, c.running ? 'answering…' : [c.context === 'question' ? '' : `${c.title} · `, h('span', { 'data-ago': '' }, ago(c.at)), old ? ` · ${c.archived === 'done' ? 'finished' : 'archived'}` : '']));
    patchKids(histList, ...CHAT_GROUPS.flatMap(([g, label]) => {
      const cs = xs.filter((c) => c.group === g);
      const n = histOlder[g] || 0;
      if (!cs.length && !n) return [];
      const open = histOpen.has(g) && !!histOld;
      // the count is of the rows shown; the archived ones are under "N older"
      return [h('p', { class: 'lbl' }, label, cs.length ? ` · ${cs.length}` : ''), ...cs.map((c) => row(c, false)),
        n ? olderToggle(g, n, open, () => { if (histOpen.has(g)) histOpen.delete(g); else histOpen.add(g); drawHist(); }) : null,
        ...(open ? olds.filter((c) => c.group === g).map((c) => row(c, true)) : [])].filter(Boolean);
    }));
  }
  async function drawHist() {
    if (!hist || !chatFull()) return;
    let r, old = null;
    try { [r, old] = await Promise.all([api('GET', '/api/chat'), histOpen.size ? api('GET', '/api/chat?archived=1') : null]); } catch { return; }
    histRows = r.chats || [];
    histOlder = r.older || {};
    histOld = old ? old.chats || [] : null;
    paintHist();
  }
  function histSoon() { if (!hist || !chatFull()) return; clearTimeout(histT); histT = setTimeout(drawHist, 400); }
  const syncHistFold = () => {
    const folded = document.documentElement.hasAttribute('data-chisthide');
    histFold.replaceChildren(ico(folded ? HIST_OPEN_ICON : HIST_FOLD_ICON, 14));
    histFold.setAttribute('aria-label', folded ? 'Show the conversations' : 'Fold the conversations');
    histFold.title = folded ? 'Show the conversations' : 'Fold the conversations';
    histFold.setAttribute('aria-expanded', String(!folded));
  };
  if (hist) {
    histSearch.addEventListener('input', paintHist);
    histSearch.addEventListener('keydown', (e) => { if (e.key === 'Escape' && histSearch.value) { e.preventDefault(); histSearch.value = ''; paintHist(); } });
    histFold.addEventListener('click', () => { try { localStorage.setItem('dop-chat-hist', document.documentElement.hasAttribute('data-chisthide') ? '' : 'folded'); } catch { /* storage off */ } applyChatFull(); for (const x of document.querySelectorAll('.sidechat')) if (x.syncFull) x.syncFull(); });
    histNew.addEventListener('click', () => { if (fixed) { inboxSel = null; location.hash = '#inbox'; return; } newQuestion(); });
  }
  let wasFull = null;
  const syncFull = () => {
    if (!fullBtn) return;
    const on = chatFull();
    fullBtn.setAttribute('aria-pressed', String(on));
    fullBtn.setAttribute('aria-label', on ? 'Back to the column' : 'Full width');
    fullBtn.title = on ? 'Back to the column (Esc)' : 'Full width (f, Shift+C)';
    fullBtn.replaceChildren(ico(on ? DOCK_ICON : FULL_ICON, 14));
    el.classList.toggle('wide', on);
    if (hist) syncHistFold();
    if (on && wasFull !== true) drawHist();
    wasFull = on;
  };
  el.syncFull = syncFull;
  if (fullBtn) {
    fullBtn.addEventListener('click', () => full(!chatFull()));
    syncFull();
  }
  el.append(...(rail ? [rail] : []), ...(hist ? [hist] : []), h('div', { class: 'chd' }, h('p', { class: 'lbl' }, 'Chat'), d.agent && !fixed ? fresh : null, fullBtn, foldBtn, shut),
    ...(d.agent || o.noAgentOk ? [h('div', { class: 'ct' }, d.agent && !fixed ? crumb : null, chip, title, where, issueBtn, archBtn), tagsRow, scopeRow, issuesRow, body, issueSlot, err, claudeSlot('chat'), h('div', { class: 'ask' }, box, send)] : [noChat()]));
  /** What it shows first: a context, a conversation (an old #chat/<id> link), or the list. */
  const start = () => (!d.agent && !o.noAgentOk ? Promise.resolve() : o.context ? openContext(o.context) : o.id ? openChat({ id: o.id }) : showList());
  if (!o.context && !o.id) show(null);
  // a line the page asks on the person's behalf, as if they typed it (Draft answers on a task that waits): their click
  const say = (text) => { box.value = text; return ask(); };
  paint();
  /** A button elsewhere that opens this chat (the phone's "Chat" in the Inbox header) carries the same dot; one at a time. */
  let ext = null;
  const badge = (b) => { if (ext) badges.delete(ext); ext = b; badges.add(b); painted = null; paint(); };
  /** Shown on a person's explicit ask (Job chat, Answer in the chat): a folded chat opens first. */
  const reveal = () => { if (foldBtn && document.documentElement.hasAttribute('data-chatfold') && getComputedStyle(rail).display !== 'none') fold(false); open(true); };
  return { el, toggle, log, box, draw, open, reveal, fold, full, canFull, badge, signal, start, openContext, showList, say, notes: drawNotes, context: () => (cur ? cur.context : null), focus: () => { if (d.agent || o.noAgentOk) box.focus(); } };
}
/** "Discuss" where there is no Inbox column: the chat of a finding in a drawer over the page; it stays while the page redraws. */
async function discuss(f) {
  const ctx = `finding:${f.id}`;
  if (drawerChat && drawerChat.ctx === ctx) { drawerChat.open(true); return; }
  if (drawerChat) drawerChat.el.remove();
  const d = await api('GET', '/api/chat').catch(() => ({ agent: null, chats: [] }));
  const p = chatPanel(d, { mode: 'drawer', context: ctx, fixed: true, onClose: () => { p.el.remove(); if (drawerChat === p) drawerChat = null; } });
  p.ctx = ctx;
  drawerChat = p;
  document.body.append(p.el);
  requestAnimationFrame(() => p.open(true));
  await p.start();
  p.focus();
}

// ---------------------------------------------------------------- the knowledge chat (SPEC §5.6.12)
const KCHAT_SCOPES = [['this', 'This only', 'Its own facts and docs'], ['below', 'Include below', 'With the facts of everything under it'], ['related', 'Include related', 'With the key facts of the nodes it is linked to']];
const KCHAT_SCOPE_TEXT = { this: 'this only', below: 'with everything below', related: 'with related nodes' };
/** A reference in an answer: [F8] lights the fact on the page (or its node on the sphere), [D2] opens the docs it came from. */
function kcite(ref, c, o) {
  if (!c) return null;
  const tip = c.kind === 'fact' ? `${ref} on ${c.where}: ${c.text || ''}` : `${c.repo} ${c.path}${c.heading ? ` — ${c.heading}` : ''}`;
  return h('button', { type: 'button', class: 'kcite', 'data-cite': ref, title: tip, onclick: () => kciteGo(ref, c) }, ref);
}
function kciteGo(ref, c) {
  if (c.kind === 'fact') {
    const row = document.querySelector(`[data-knode-fact="${c.id}"]`);
    if (row) {
      for (const r of document.querySelectorAll('.kfr.hi')) if (r !== row) r.classList.remove('hi');
      row.classList.add('hi'); row.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (knode.hi) knode.hi({ node: c.node, text: c.text || '' });
      return;
    }
    if (kmap.focusNode && document.querySelector('[data-knowledge-map]') && kmap.focusNode(c.node)) return;
  }
  if (c.href) location.hash = c.href;
}
/** After a fact changed from the chat: the page shows it at once, the changed fact lit. */
function kchatChanged(ids) {
  Object.assign(knode, { lit: ids, litAt: Date.now(), litShown: false });
  if (knode.reload && document.querySelector('[data-knode]')) knode.reload(); else if (document.querySelector('[data-knowledge-map]')) refresh(true);
}
const KFACT_OP = { add: 'Add a fact', archive: 'Archive', edit: 'Edit' };
/** What the person typed on a card (an edited text, a reason) and its last error: kept over the redraws of the chat. */
const kfactDraft = new Map();
/**
 * The fact changes the knowledge chat proposed in one answer: nothing changes until the person confirms. Several are a
 * checklist (confirm the ticked ones); the text of an added or edited fact can be changed first; archiving or changing a
 * fact another person confirmed says who and when, and asks why. Done ones can be undone for 7 days.
 */
/**
 * A fact dop remembered in the chat (SPEC §5.6.14): "Remembered on web-1: … · Undo · Move", or the one-line question
 * where it goes, or why it was not kept. Undo archives the fact; Move puts it on another node.
 */
// an open "Move" row of a remembered fact and its pick, by chat and message: a redraw of the chat (any event) keeps it
const remMove = new Map();
function rememberedCard(m, chat, draw) {
  const c = m.data.remembered;
  const mk = `${chat}:${m.id}`;
  const now = m.data.rememberedNow || {};
  const err = h('p', { class: 'err', role: 'alert' });
  const post = async (what, body) => {
    err.textContent = '';
    try { const r = await api('POST', `/api/chat/${encodeURIComponent(chat)}/remember/${what}`, { message: m.id, ...body }); await draw(); return r; } catch (e) { err.textContent = e.message; return null; }
  };
  const factLink = (id, where) => h('a', { href: `#knowledge/tree/${encodeURIComponent(now.node || c.node || '')}`, 'data-remember-fact': id, title: `F${id} on ${where}` }, `F${id}`);
  if (c.state === 'refused') return h('div', { class: 'krem refused', 'data-remembered': 'refused' }, h('p', {}, m.text));
  if (c.state === 'ask') {
    if (now.chosen) return h('div', { class: 'krem', 'data-remembered': 'chosen' }, h('p', { class: 'muted small' }, `Where to keep “${c.text}”: kept on ${now.chosen.where} (below).`));
    return h('div', { class: 'krem', 'data-remembered': 'ask' },
      h('p', {}, h('b', {}, 'Where should I keep it? '), h('q', {}, c.text)),
      h('div', { class: 'row', 'data-remember-choices': '' }, (c.choices || []).map((x) => h('button', { type: 'button', class: 'chip', 'data-remember-choose': x.node, onclick: (e) => { e.currentTarget.disabled = true; post('choose', { node: x.node }); } }, x.where))),
      err);
  }
  const where = now.where || c.where;
  if (c.state === 'duplicate') return h('div', { class: 'krem', 'data-remembered': 'duplicate' }, h('p', {}, 'Known already: ', factLink(c.fact, where), ` on ${where}: `, h('q', {}, c.text)));
  if (now.undone) return h('div', { class: 'krem undone', 'data-remembered': 'undone' }, h('p', {}, h('q', {}, c.text)), h('p', { class: 'muted small' }, 'Undone: ', factLink(c.fact, where), ' is archived (its history keeps it).'));
  const moveSel = h('select', { 'data-remember-move-to': '', 'aria-label': 'Move the fact to', onchange: () => remMove.set(mk, moveSel.value) }, (c.choices || []).filter((x) => x.node !== (now.node || c.node)).map((x) => h('option', { value: x.node, selected: remMove.get(mk) === x.node ? '' : null }, x.where)));
  const moveRow = h('div', { class: 'row', hidden: remMove.has(mk) ? null : true, 'data-remember-move-row': '' }, moveSel,
    h('button', { type: 'button', class: 'btn small', 'data-remember-move-go': '', onclick: () => { remMove.delete(mk); post('move', { node: moveSel.value }); } }, 'Move'),
    h('button', { type: 'button', class: 'btn small', onclick: () => { remMove.delete(mk); moveRow.hidden = true; } }, 'Cancel'));
  return h('div', { class: 'krem', 'data-remembered': 'saved', 'data-fact': c.fact },
    h('p', { class: 'krem-h' }, h('span', { class: 'krem-ok', 'aria-hidden': 'true' }, '✓ '), 'Remembered on ', h('b', { 'data-remember-where': '' }, where), now.moved ? ' (moved)' : '', ': ', h('q', {}, c.text)),
    h('p', { class: 'krem-acts muted small' }, factLink(c.fact, where), ` · confirmed as yours${c.why ? ` · ${c.why}` : ''} · `,
      h('button', { type: 'button', class: 'linkish', 'data-remember-undo': c.fact, onclick: () => post('undo', {}) }, 'Undo'), ' · ',
      (c.choices || []).length > 1 ? h('button', { type: 'button', class: 'linkish', 'data-remember-move': c.fact, onclick: () => { moveRow.hidden = false; remMove.set(mk, moveSel.value); moveSel.focus(); } }, 'Move') : null),
    // close facts that were there: for the person to judge, the fact is kept either way
    (c.close || []).length ? h('div', { class: 'small', 'data-remember-close': c.close.length }, h('p', { class: 'muted' }, 'Close to what is there already. The same? Undo.'),
      c.close.map((x) => h('p', {}, factLink(x.fact, c.where), ': ', x.text))) : null,
    moveRow, err);
}

function factActionsCard(m, chat, draw) {
  const acts = m.data.kfacts;
  const open = acts.filter((a) => a.state === 'open');
  const key = `${chat}:${m.id}`;
  const err = h('p', { class: 'err', role: 'alert' }, kfactDraft.get(`${key}:err`) || '');
  const keep = (el, k) => { if (!el) return el; const v = kfactDraft.get(`${key}:${k}`); if (v !== undefined) el.value = v; el.addEventListener('input', () => kfactDraft.set(`${key}:${k}`, el.value)); return el; };
  const rows = acts.map((a) => {
    const live = a.state === 'open';
    const pick = live && open.length > 1 ? h('input', { type: 'checkbox', checked: true, 'data-kfact-pick': a.i, 'aria-label': `Include: ${KFACT_OP[a.op]}${a.fact ? ` F${a.fact}` : ''}` }) : null;
    const other = a.before && a.before.status === 'confirmed' && a.before.confirmedBy && (!me || a.before.confirmedBy !== me.name);
    const text = a.op === 'archive' ? null : h('textarea', { rows: 2, maxlength: 2000, 'data-kfact-text': a.i, 'aria-label': 'The text of the fact', disabled: !live }, a.text);
    if (text) { text.value = a.text; if (live) keep(text, `t${a.i}`); }
    const reason = other && live ? keep(h('input', { type: 'text', maxlength: 500, 'data-kfact-reason': a.i, placeholder: 'Why (a few words)', 'aria-label': 'Why' }), `r${a.i}`) : null;
    const state = a.state === 'done' ? h('p', { class: 'muted small', 'data-kfact-state': 'done' }, `Done by ${a.decided.by} ${ago(a.decided.at)}`, a.decided.fact ? [' · ', h('a', { href: '#', onclick: (e) => { e.preventDefault(); kciteGo(`F${a.decided.fact}`, { kind: 'fact', id: a.decided.fact, node: a.node || (a.before && a.before.node), href: null }); } }, `F${a.decided.fact}`)] : null,
        a.decided.undoable ? [' · ', h('button', { type: 'button', class: 'linkish', 'data-kfact-undo': a.i, onclick: () => act('undo', { i: a.i }) }, 'Undo')] : null)
      : a.state === 'cancelled' ? h('p', { class: 'muted small', 'data-kfact-state': 'cancelled' }, `Cancelled by ${a.decided.by}`)
      : a.state === 'undone' ? h('p', { class: 'muted small', 'data-kfact-state': 'undone' }, `Undone by ${a.decided.by} ${ago(a.decided.at)}`) : null;
    return h('li', { class: `kfa-row ${a.op}`, 'data-kfact-act': a.i, 'data-op': a.op, 'data-state': a.state },
      h('div', { class: 'kfa-h' }, pick, h('b', {}, KFACT_OP[a.op], a.fact ? ` F${a.fact}` : ''), a.op === 'add' ? h('span', { class: 'muted small' }, ` on ${a.where}`, a.env && !/\/env:/.test(a.node) ? [' ', h('span', { class: 'key', 'data-env': a.env }, a.env)] : null) : a.before ? h('span', { class: 'muted small' }, ` on ${a.before.where}`) : null),
      a.op !== 'add' ? h('p', { class: `kfa-old${a.op === 'edit' ? ' del' : ''}`, 'data-kfact-old': a.i }, a.before.text) : null,
      a.op !== 'add' ? h('p', { class: 'muted small' }, a.before.status === 'confirmed' ? `Confirmed by ${a.before.confirmedBy} on ${new Date(a.before.at).toLocaleDateString()}` : 'Waits for review') : null,
      a.op === 'edit' ? h('p', { class: 'muted small' }, 'becomes') : null,
      text, a.why ? h('p', { class: 'muted small' }, a.why) : null,
      other && live ? h('p', { class: 'kwarn', 'data-kfact-warn': a.i }, `Confirmed by ${a.before.confirmedBy} on ${new Date(a.before.at).toLocaleDateString()}: say why you change it.`) : null,
      reason, state);
  });
  const act = async (what, body) => {
    err.textContent = '';
    try {
      const r = await api('POST', `/api/chat/${encodeURIComponent(chat)}/facts${what === 'confirm' ? '' : `/${what}`}`, { message: m.id, ...body });
      kfactDraft.set(`${key}:err`, r.failed && r.failed.length ? r.failed.map((f) => `${f.i + 1}: ${f.error}`).join(' · ') : '');
      err.textContent = kfactDraft.get(`${key}:err`);
      const ids = what === 'confirm' ? (r.done || []).map((x) => x.fact) : what === 'undo' ? [r.fact] : [];
      await draw();
      if (ids.length) kchatChanged(ids);
    } catch (e) { kfactDraft.set(`${key}:err`, e.message); err.textContent = e.message; }
  };
  const picked = () => open.filter((a) => { const c = card.querySelector(`[data-kfact-pick="${a.i}"]`); return !c || c.checked; });
  const card = h('div', { class: 'kfacts', 'data-kfacts': m.id },
    h('p', { class: 'lbl' }, open.length > 1 ? `${open.length} changes of facts: tick and confirm` : acts.length > 1 ? 'Changes of facts' : 'A change of a fact', h('span', { class: 'muted small' }, ' · nothing changes until you confirm')),
    h('ul', {}, rows),
    open.length ? h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn pri', 'data-kfacts-confirm': '', onclick: () => {
        const ps = picked().map((a) => { const t = card.querySelector(`[data-kfact-text="${a.i}"]`); const w = card.querySelector(`[data-kfact-reason="${a.i}"]`); return { i: a.i, ...(t && t.value.trim() !== a.text ? { text: t.value } : {}), ...(w ? { reason: w.value } : {}) }; });
        if (!ps.length) { err.textContent = 'Tick at least one.'; return; }
        act('confirm', { picks: ps });
      } }, open.length > 1 ? 'Confirm the ticked' : 'Confirm'),
      h('button', { type: 'button', class: 'btn', 'data-kfacts-cancel': '', onclick: () => act('cancel', { items: picked().map((a) => a.i) }) }, 'Cancel')) : null,
    err);
  return card;
}

// ---------------------------------------------------------------- fleet
function spark(v) {
  const top = Math.max(1, ...v);
  const pts = v.map((y, i) => `${((i / (v.length - 1)) * 300).toFixed(1)} ${(33 - (y / top) * 30).toFixed(1)}`);
  const s = ico(`M${pts.join('L')}`);
  for (const [k, x] of Object.entries({ viewBox: '0 0 300 36', preserveAspectRatio: 'none', class: 'spark', stroke: 'var(--o-do)' })) s.setAttribute(k, x);
  s.removeAttribute('width'); s.removeAttribute('height');
  s.firstChild.setAttribute('vector-effect', 'non-scaling-stroke');
  const area = s.firstChild.cloneNode();
  area.setAttribute('d', `M0 36L${pts.join('L')}L300 36Z`);
  area.setAttribute('fill', 'color-mix(in srgb,var(--o-do) 14%,transparent)');
  area.setAttribute('stroke', 'none');
  s.prepend(area);
  return s;
}
/** How a label on a sphere fades with depth (Knowledge and Fleet alike): the front side full, the back never under 0.35. */
const sphereFade = (front) => Math.max(0.35, 0.25 + 0.75 * front);
/**
 * A label on a sphere, one look on Knowledge and Fleet (owner 2026-12-22: Fleet's were too faint): a group's name in
 * --ink, 600 12px, centred; a leaf's (a service, a place) in --ink2, 11.5px mono (10px for a small one), left of x;
 * a halo in the map's own panel colour keeps it readable where it crosses points and lines. `alpha` is the caller's.
 */
function sphereLabel(ctx, C, text, x, y, o = {}) {
  ctx.save();
  ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
  ctx.font = o.leaf ? `${o.small ? 10 : 11.5}px ui-monospace,Menlo,monospace` : '600 12px system-ui,sans-serif';
  ctx.textAlign = o.align || (o.leaf ? 'left' : 'center');
  ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = C.panel; ctx.strokeText(text, x, y);
  ctx.fillStyle = o.leaf ? C.ink : C.ink1; ctx.fillText(text, x, y);
  ctx.restore();
}

// ---------------------------------------------------------------- Settings → Infrastructure: what Fleet was (owner 2026-12-26)
// The top-level Fleet section is gone (owner 2026-12-26 «Да делай»): its operators, servers and clusters, workers and
// cloud accounts are items of Settings → Infrastructure; a server's or a cluster's live state is the Status tab of its
// Knowledge node; the map is Knowledge's alone. Every old #fleet… address lands on its new place (fleetMoved).
const INFRA = '#settings/infrastructure';
const OPS_HOME = `${INFRA}/operators`, SRV_HOME = `${INFRA}/servers`, WK_HOME = `${INFRA}/workers`, CLOUD_HOME = `${SRV_HOME}?kind=cloud`;
/** A page of Settings → Infrastructure: the Settings sidebar, then a line under the title (or none), then the page. */
/** The operator an address names on Settings → Infrastructure → Operators: '' for the item itself, null for another page. */
const opsArg = (r = route()) => { if (r.view !== 'settings') return null; const m = /^infrastructure\/operators(?:\/(.+))?$/.exec(r.arg || ''); return m ? m[1] || '' : null; };

/** The old Fleet → Servers, Clusters, Workers chips: what the Servers & clusters table shows when an old address lands. */
const FLEET_KIND = { servers: 'server', clusters: 'cluster' };
/**
 * Every #fleet… address, where it is now (replace: Back does not come back to the old address); its query is kept.
 * #fleet, Overview, the map, All, Servers, Clusters → Servers & clusters; Workers[/<task>] → Workers; Operators[/<name>],
 * the old #fleet/<source> and #fleet/devops → Operators; a server or a cluster → the Status tab of its Knowledge node;
 * Findings → Inbox → Findings (owner 2026-12-26).
 */
function fleetMoved(arg, q) {
  const [tab, ...rest] = (arg || '').split('/');
  const name = rest.join('/');
  const enc = (x) => x.split('/').map(encodeURIComponent).join('/');
  const qs = (q || '').replace(/^\?/, '');
  const withQ = (to) => (qs ? `${to}${to.includes('?') ? '&' : '?'}${qs}` : to);
  if (tab === 'findings') return withQ(`${FD_HOME}${name ? `/${encodeURIComponent(name)}` : ''}`);
  if (tab === 'server' && name) {
    const p = new URLSearchParams(qs); if (!p.has('tab')) p.set('tab', 'status');
    return `#knowledge/node/host/${encodeURIComponent(name)}?${p.toString()}`;
  }
  if (tab === 'cluster' && name) {
    const p = new URLSearchParams(qs); if (!p.has('tab')) p.set('tab', 'status');
    return `#knowledge/node/cluster/${encodeURIComponent(name)}?${p.toString()}`;
  }
  if (tab === 'workers') return withQ(name ? `${WK_HOME}/${enc(name)}` : WK_HOME);
  if (!tab || ['overview', 'map', 'all', 'servers', 'clusters'].includes(tab)) { infraKind = FLEET_KIND[tab] || 'all'; infraFind = ''; return withQ(SRV_HOME); }
  if (tab === 'clouds' || tab === 'cloud') { infraKind = 'cloud'; infraFind = ''; return withQ(CLOUD_HOME); }
  if (tab === 'operators') return withQ(name ? `${OPS_HOME}/${enc(name)}` : OPS_HOME);
  // #fleet/<source> and #fleet/devops of the old rail: that operator's details
  return withQ(`${OPS_HOME}/${enc(arg)}`);
}
/** Settings → Infrastructure → Servers & clusters: its chips and search, kept while it is open and with Back. */
let infraKind = 'all', infraFind = '';
function svgEl(tag, attrs, ...kids) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) e.setAttribute(k, String(v));
  for (const c of kids.flat(Infinity)) if (c) e.append(c);
  return e;
}
const kwBytes = (b) => (b >= 1073741824 ? `${(b / 1073741824).toFixed(2)} GB` : b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : b >= 1024 ? `${Math.round(b / 1024)} kB` : `${Math.round(b)} B`);
const foUseText = (u) => (u ? `used: CPU ${u.cpu === null ? '–' : `${u.cpu}%`} · mem ${u.mem === null ? '–' : `${u.mem}%`} of requests` : '');

// ---- Ward (owner 2026-12-22 "group them by server, more compact"): one flip tile per cluster on top (the score and its
// trend, the severities as one segmented bar, the last scan), then every finding grouped cluster → node (a node-scoped
// finding) or namespace → workload. A group is one line: its name, the environment, its counts as small pills and its
// worst severity as the colour of its left edge; open when it holds a critical or high finding. A row is one line too
// (severity, check, title, object); a click shows why, how to fix, the evidence and Mute · Ticket · Fix. The filters and
// the groups opened or closed by hand live in the address (#op/ward/<source>?cluster=…&sev=…&t=…), like Patterns.
const WARD_LV = { critical: 'bad', high: 'bad', medium: 'warn', low: 'wt', info: 'wt' };

// ---------------------------------------------------------------- knowledge (SPEC §5.6): the tree, facts, docs, review, preview
ICON.knowledge = 'M3 2.5h7.5L13 5v8.5H3zM10.5 2.5V5H13M5.5 7.5h5M5.5 10h5';
let knowledgeCount = 0; // the address whose chunk was scrolled to (once: live redraws keep the reader's place)
/**
 * The one "to review" number (the menu badge, the Knowledge tabs, the tile): exactly the items Knowledge → To review
 * lists (core's knowledge-desk.ts: every waiting item once, a duplicate pair as one), read at most every 15 s and again at once after any change by this page or a knowledge event (kcAt = 0); calls
 * meanwhile share the read on its way. Pages are never held for it: drawPage paints the badge when it comes.
 */
let kcLoad = null, kcLoadGen = -1;
async function loadKnowledgeCount() {
  if (kcAt && Date.now() - kcAt < 15e3) return knowledgeCount;
  if (kcLoad && kcLoadGen === kcGen) return kcLoad;
  const gen = kcLoadGen = kcGen;
  const p = kcLoad = (async () => {
    try {
      // the list of To review (core knowledge-desk.ts): every waiting item once
      const n = (await api('GET', '/api/knowledge/desk?count=1')).total;
      // a change made while it was on its way: a newer read sets the number, this one is not kept
      if (gen === kcGen) { knowledgeCount = n; kcAt = Date.now(); }
      else return loadKnowledgeCount();
    } catch { if (gen === kcGen) { knowledgeCount = 0; kcAt = 0; } }
    return knowledgeCount;
  })().finally(() => { if (kcLoad === p) kcLoad = null; });
  return p;
}
const WHY_LABEL = { task: 'task scratchpad', always: 'always given', own: 'its service', ancestor: 'above it', dependency: 'a dependency' };
/** What the one "to review" number counts, wherever it is shown (the tab, the tile, the menu badge). */
const TO_REVIEW_MEANS = 'every item listed under To review, once: proposed facts (by people, agents, imports or the learn step), learned nodes and links, possible duplicates (one item a pair), what the vacuum would archive, and decisions the second opinion would correct; skipped ones are not counted until they come back';
function knowledgeTabs(cur, waiting) {
  const tab = (id, label, n) => h('a', { class: cur === id ? 'on' : '', role: 'tab', href: id === 'map' ? '#knowledge' : `#knowledge/${id}`, 'aria-selected': cur === id ? 'true' : 'false', 'data-knowledge-tab': id }, label, n ? h('span', { class: 'pill you', style: 'margin-left:6px', 'data-review-n': String(n), title: id === 'review' ? `${n} to review: ${TO_REVIEW_MEANS}` : null }, String(n)) : null);
  // the Overview is the map (as Fleet's Overview); #knowledge/map stays an address of it
  const head = pageHead('Knowledge', '#config/new/for/knowledge', 'Add a fact, doc sites or a place in the knowledge tree');
  head.append(h('div', { class: 'row phd-acts' }, kxMenu(), head.querySelector('[data-add]')));
  return [head, h('div', { class: 'itabs wrap', role: 'tablist', 'aria-label': 'Knowledge' }, tab('map', 'Overview'), tab('tree', 'Tree'), tab('review', 'To review', waiting), tab('kb', 'From git'))];
}
const kcount = (c) => h('span', { class: 'muted', 'data-counts': `${c.confirmed}/${c.proposed}/${c.chunks}` }, `${many(c.confirmed, 'fact')}${c.proposed ? `, ${c.proposed} to review` : ''}${c.chunks ? `, ${c.chunks} doc ${c.chunks === 1 ? 'chunk' : 'chunks'}` : ''}`);
/**
 * ⋯: the rare actions of a row in a menu at its end (the + Add / Export menus' component, details.addmenu). Keyboard:
 * Enter or Space opens it, ↓/↑ move through it, Esc or a click outside closes it (the handlers below, for every such menu).
 */
function moreMenu(items, o = {}) {
  const list = items.flat().filter(Boolean);
  if (!list.length) return null;
  for (const it of list) it.setAttribute('role', 'menuitem');
  const sum = h('summary', { class: 'btn kmore-b', 'aria-label': o.label || 'More actions', title: o.label || 'More actions', 'aria-haspopup': 'menu' }, '⋯');
  const menu = h('div', { class: 'menu', role: 'menu', 'aria-label': o.label || 'More actions', onclick: (e) => { if (e.target.closest('a')) e.currentTarget.closest('details').open = false; } }, list);
  const d = h('details', { class: 'addmenu kxmenu kmore', ...(o.attrs || {}) }, sum, menu);
  d.addEventListener('toggle', () => {
    sum.setAttribute('aria-expanded', String(d.open));
    if (!d.open) return;
    // on a narrow screen the row wraps: a menu that would leave the screen on the left opens to the right instead
    menu.classList.remove('left');
    if (menu.getBoundingClientRect().left < 8) menu.classList.add('left');
  });
  d.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    if (!d.open) d.open = true;
    const xs = [...menu.querySelectorAll('[role=menuitem]')].filter((x) => !x.disabled && x.offsetParent !== null);
    const i = xs.indexOf(document.activeElement);
    const next = i < 0 ? (e.key === 'ArrowDown' ? 0 : xs.length - 1) : (i + (e.key === 'ArrowDown' ? 1 : -1) + xs.length) % xs.length;
    xs[next]?.focus();
  });
  return d;
}
// every + Add, Export / Import and ⋯ menu closes on a click outside it, and on Esc (before the drawer under it does)
document.addEventListener('pointerdown', (e) => { for (const m of document.querySelectorAll('details.addmenu[open]')) if (!m.contains(e.target)) m.open = false; });
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const open = [...document.querySelectorAll('details.addmenu[open]')];
  if (!open.length) return;
  e.preventDefault(); e.stopPropagation();
  const back = open.find((m) => m.contains(document.activeElement)) || open[open.length - 1];
  for (const m of open) m.open = false;
  back.querySelector('summary')?.focus();
}, true);
/** Export / Import in the Knowledge head, and on a node's page for that node's branch. */
function kxMenu(node) {
  const q = node ? `?node=${encodeURIComponent(node)}` : '';
  return h('details', { class: 'addmenu kxmenu', 'data-kx-menu': node || '' },
    h('summary', { class: 'btn' }, 'Export / Import'),
    h('div', { class: 'menu', onclick: (e) => { if (e.target.closest('a')) e.currentTarget.closest('details').open = false; } },
      h('a', { href: `#knowledge/transfer/export${q}`, 'data-kx-export': '' }, node ? 'Export this branch' : 'Export', h('small', {}, node ? 'this node and everything under it, as JSON or Markdown' : 'the whole knowledge base or one branch, as JSON or Markdown')),
      h('a', { href: `#knowledge/transfer/import${q}`, 'data-kx-import': '' }, node ? 'Import into this branch' : 'Import', h('small', {}, 'a plan first: nothing is stored until you confirm'))));
}
const kmap = { x: 0, y: 0, s: 0, sel: null, heat: localStorage.getItem('dop-kmap-heat') || '', sat: null, last: '', shape: localStorage.getItem('dop-kmap-shape') || 'sphere' };
let prevHash = '';
addEventListener('hashchange', (e) => { try { prevHash = new URL(e.oldURL).hash; } catch { prevHash = ''; } });
const knode = { key: '', below: false, q: '', filter: 'all', env: '', sec: '', open: new Set(), at: '', synced: '', limit: 50, offset: 0, last: '', views: new Map() };
/** The queue's filters, read from the address. */
function rvFilters() {
  const p = new URLSearchParams(route().q.slice(1));
  const list = (k) => (p.get(k) || '').split(',').filter(Boolean);
  const g = p.get('g');
  return { g: g === 'source' || g === 'kind' ? g : 'node', kind: list('kind'), src: list('src'), node: p.get('node') || '', age: p.get('age') || '', conf: p.get('conf') || '', q: p.get('q') || '' };
}
function rvQuery(f) {
  const p = [];
  if (f.g && f.g !== 'node') p.push(['g', f.g]);
  if (f.kind && f.kind.length) p.push(['kind', f.kind.join(',')]);
  if (f.src && f.src.length) p.push(['src', f.src.join(',')]);
  for (const k of ['node', 'age', 'conf', 'q']) if (f[k]) p.push([k, f[k]]);
  return p.length ? `?${p.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}` : '';
}
const rvHref = (ref, f) => `#knowledge/review/details${ref ? `/${encodeURIComponent(ref)}` : ''}${rvQuery(f || rvFilters())}`;
// what the desk loaded: drawn again without loading for a selection or a filter; any change on the server drops it
let rvData = null;
const rvInfo = new Map(); // node id → its page (related facts, tasks), loaded when an item there is opened // F12 → its text (for the vacuum's archive items) // items ticked for a bulk Accept / Reject
function rvDrop() { rvData = null; rvInfo.clear(); }
const rvKeysHint = () => h('span', { class: 'kkeys', 'data-review-keys': '' }, h('kbd', {}, 'j'), '/', h('kbd', {}, 'k'), ' move · ', h('kbd', {}, 'x'), ' select · ', h('kbd', {}, 'a'), ' accept · ', h('kbd', {}, 'e'), ' edit · ', h('kbd', {}, 'r'), ' reject');
// the ✨ menu closes on a click outside it or on Esc
document.addEventListener('pointerdown', (e) => { for (const m of document.querySelectorAll('details[data-rv-ai][open]')) if (!m.contains(e.target)) m.open = false; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') for (const m of document.querySelectorAll('details[data-rv-ai][open]')) { m.open = false; m.querySelector('summary')?.focus(); } });
/** The full list (with its filters, Accept all and the ✨ tools) in a drawer, closed by default. */
let rvDrawerOpen = false;
addEventListener('hashchange', () => { if (rvDrawerOpen && !/^#knowledge\/review\/details/.test(location.hash)) rvDrawerOpen = false; });
// a pick from the list closes it: the item comes up alone
document.addEventListener('click', (e) => { if (rvDrawerOpen && e.target && e.target.closest && e.target.closest('[data-rv-drawer] [data-rv-open]')) rvDrawerOpen = false; }, true);
/** The list or Details: the two ways of the To review tab (the list: knowledge-desk.js). */
function reviewModes(cur) {
  const a = (id, href, label) => h('a', { href, class: cur === id ? 'on' : '', 'data-review-mode': id, 'aria-current': cur === id ? 'page' : null }, label);
  return h('div', { class: 'qmode', role: 'group', 'aria-label': 'How to review' }, a('list', '#knowledge/review', 'List'), a('details', '#knowledge/review/details', 'Details'));
}

// ---------------------------------------------------------------- pollers: work done by code, not by the model
ICON.pollers = 'M8 2v2.5M8 11.5V14M2 8h2.5M11.5 8H14M8 5.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5';
const SVGNS = 'http://www.w3.org/2000/svg';
function sv(tag, attrs, ...kids) {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) e.setAttribute(k, String(v));
  for (const c of kids.flat(Infinity)) if (c !== undefined && c !== null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}
/** Chart text stays 12 px on the screen: --ck is the inverse of how much the viewBox is scaled (meet: the smaller side). */
function fitChartText(svg) {
  if (!svg.isConnected) { chartRO?.unobserve(svg); return; }
  const vb = svg.viewBox.baseVal;
  const k = vb && vb.width ? Math.min(svg.clientWidth / vb.width, svg.clientHeight / vb.height) : 0;
  if (k > 0) svg.style.setProperty('--ck', (1 / k).toFixed(4));
}
const chartRO = typeof ResizeObserver === 'function' ? new ResizeObserver((es) => es.forEach((e) => fitChartText(e.target))) : null;
/**
 * Where the Pollers pages live: How each is read, a detail of Connections → Connected (owner 2026-12-30; the Pollers
 * tab of What dop reads since 2026-12-29, Settings → Infrastructure → Pollers before). Older addresses land here.
 */
const POLLERS_HOME = '#connections/pollers';
const pollerHref = (id) => (id ? `${POLLERS_HOME}/${encodeURIComponent(id)}` : POLLERS_HOME);

// ---------------------------------------------------------------- worker screens (SPEC §5.13)
/** How long, as "1 h 2 min", "3 min 4 s", "5 s". */
const dur = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`; };
const hms = (ms) => new Date(ms).toTimeString().slice(0, 8);
// one clock for every "running for" on the page: the server is not asked again for it
setInterval(() => { for (const e of document.querySelectorAll('[data-since]')) e.textContent = dur(Date.now() - Number(e.dataset.since)); }, 1000);
/** The screen of the page (one at a time), kept while the page redraws. */
let screenNow = null;

/** The Terminal of a work item (SPEC §5.16.1), kept while the page redraws (one at a time, like the screen). */
let termNow = null;
const TERM_MARK = { cmd: '$', out: '↳', note: '•', step: '━━' }; // the query asked of core now (one request per query)
// "/" goes to the search of the Inbox (not while typing, not under a dialog), as it does on the review desk
addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
  if (e.target.closest && e.target.closest('input,textarea,select,.dd,[contenteditable],dialog')) return;
  if (document.querySelector('dialog[open]')) return;
  const i = document.querySelector('main [data-isearch-q]');
  if (!i) return;
  e.preventDefault();
  i.focus();
  i.select();
});
const TARGET_NAME = { jira: 'Jira', linear: 'Linear', gitea: 'Gitea', github: 'GitHub', slack: 'Slack' };
const TARGET_ICON = { jira: 'M8 1.500L14.500 8 8 14.500 1.500 8zM8 5.500L10.500 8 8 10.500 5.500 8z', linear: 'M2 10l4 4M2 6.500l7.500 7.500M3.500 3.500l9 9M6.500 2l7.500 7.500', gitea: 'M3 4h10l-1 6a3 3 0 0 1-3 2.500H7A3 3 0 0 1 4 10zM13 5.500h1.500v2.500H12.500', github: 'M8 1.500a6.500 6.500 0 0 0-2 12.700V11.500c-2 .5-2.500-1-2.500-1M10 14.200V11.500c0-1-.5-1.500-.5-1.500 2 0 3.500-1 3.500-3.500 0-1-.5-1.500-1-2 .2-.8 0-1.500 0-1.500s-.8 0-2 1a6 6 0 0 0-3 0c-1.200-1-2-1-2-1s-.2.7 0 1.500c-.5.5-1 1-1 2 0 2.500 1.500 3.500 3.500 3.500', slack: 'M6 2v12M10 2v12M2 6h12M2 10h12' };
const targetTag = (d) => h('span', { class: 'tgt', 'data-target': d.target, title: TARGET_NAME[d.target] || d.target }, ico(TARGET_ICON[d.target] || TARGET_ICON.slack, 13), TARGET_NAME[d.target] || d.target);
/** Where a prepared message goes, in a few words: "comment on PLAT-21", "thread of PLAT-21", "new ticket in Jira project PLAT". */
function sendPlace(d) {
  const l = d.where.label;
  return d.where.via === 'comment' ? `comment on ${l}` : d.where.via === 'slack-thread' ? l.replace(/^the Slack /, '') : d.where.via === 'file-ticket' ? `new ticket in ${l}` : l;
}
/**
 * The text as it will look where it goes: Slack mrkdwn (*bold*, _italic_, ~strike~, `code`, ```blocks```, > quotes,
 * <url|label>) for a Slack thread, plain text with its line breaks for a ticket comment; links open in a new tab.
 */
function sendPreview(text, target) {
  const el = h('div', { class: `rc-msg${target === 'slack' ? ' slk' : ''}`, 'data-outbox-preview': '' });
  const link = (u, l) => (/^https?:\/\//.test(u) ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, l) : l);
  // built from nodes (never markup from the text): links, and for Slack its inline marks
  const INLINE = target === 'slack'
    ? /<(https?:\/\/[^|>\s]+)(?:\|([^>]+))?>|(https?:\/\/[^\s<>)]+)|`([^`\n]+)`|(?<=^|[\s(])\*([^*\n]+)\*(?=$|[\s.,;:!?)])|(?<=^|[\s(])_([^_\n]+)_(?=$|[\s.,;:!?)])|(?<=^|[\s(])~([^~\n]+)~(?=$|[\s.,;:!?)])/g
    : /(https?:\/\/[^\s<>)]+)/g;
  const inline = (line) => {
    const out = [];
    let at = 0;
    for (const m of line.matchAll(INLINE)) {
      if (m.index > at) out.push(line.slice(at, m.index));
      if (target !== 'slack') out.push(link(m[1], m[1]));
      else if (m[1]) out.push(link(m[1], m[2] || m[1]));
      else if (m[3]) out.push(link(m[3], m[3]));
      else if (m[4]) out.push(h('code', {}, m[4]));
      else if (m[5]) out.push(h('b', {}, m[5]));
      else if (m[6]) out.push(h('i', {}, m[6]));
      else if (m[7]) out.push(h('s', {}, m[7]));
      at = m.index + m[0].length;
    }
    if (at < line.length) out.push(line.slice(at));
    return out;
  };
  const lines = (part) => part.split('\n').flatMap((line, i, all) => {
    const q = target === 'slack' && /^> ?/.test(line);
    const body = inline(q ? line.replace(/^> ?/, '') : line);
    return [q ? h('q', {}, ...body) : body, i < all.length - 1 && !q ? '\n' : null].flat().filter((x) => x !== null && x !== '');
  });
  const parts = target === 'slack' ? String(text).split('```') : [String(text)];
  el.append(...parts.flatMap((part, i) => (i % 2 ? [h('pre', {}, part.replace(/^\n|\n$/g, ''))] : lines(part))));
  return el;
}
/** The message a draft was before its last Regenerate: Undo makes it the text again (the server keeps every version). */
function undoRegen(id, d) {
  const back = d.versions.length - 2;
  if (back < 0) return;
  void api('POST', `/api/outbox/${id}/restore`, { version: back }).then(() => { toast('the earlier text is back'); refresh(); }, failed);
}
// ---------------------------------------------------------------- My sign-ins (SPEC §7.2.4): a person's own Jira and Slack
const MY_SIGNINS = '#connections/mine';
/** This person's sign-ins as core last told them (GET /api/me/signins), for the "as you / as dop" line of the cards. */
let mySignins = null;
let mySigninsAt = 0;
let mySigninsP = null;
function loadMySignins(force) {
  if (!force && mySignins && Date.now() - mySigninsAt < 60e3) return Promise.resolve(mySignins);
  if (!force && mySigninsP) return mySigninsP;
  mySigninsP = api('GET', '/api/me/signins').then((v) => { mySignins = v; mySigninsAt = Date.now(); return v; }, () => { mySignins = { signins: [], off: true }; mySigninsAt = Date.now(); return mySignins; }).finally(() => { mySigninsP = null; });
  return mySigninsP;
}
const SIGNIN_TITLE = { jira: 'Jira', slack: 'Slack' };
/**
 * Who a Send of this draft goes out as, before Send (owner 2026-12-30): "as you" with the person's own sign-in, "as
 * dop" (the bot, the Jira service account) with a link to connect theirs, or their sign-in needs Reconnect.
 */
function sendAsLine(d) {
  const el = h('div', { class: 'rc-as small', 'data-send-as': 'loading', 'data-service': d.signin || null });
  if (!d.signin) return null;
  const fill = (v) => {
    const sv = SIGNIN_TITLE[d.signin];
    const mine = v && !v.off ? (v.signins || []).find((x) => x.service === d.signin) : null;
    if (!mine) { el.remove(); return; }
    if (mine.connected && mine.state === 'ok') {
      el.dataset.sendAs = 'you';
      el.replaceChildren(h('span', { class: 'pill ok' }, 'as you'), ' ', h('span', { class: 'muted' }, `Sends as ${mine.account || 'you'} in ${sv}.`));
    } else if (mine.connected) {
      el.dataset.sendAs = 'reconnect';
      el.replaceChildren(h('span', { class: 'pill bad' }, 'as you: reconnect'), ' ', h('span', { class: 'muted' }, `Your ${sv} sign-in no longer works. `), h('a', { href: `${MY_SIGNINS}?reconnect=${d.signin}`, 'data-send-as-reconnect': d.signin }, 'Reconnect'));
    } else {
      el.dataset.sendAs = 'dop';
      el.replaceChildren(h('span', { class: 'pill' }, 'as dop'), ' ', h('span', { class: 'muted' }, `Sends as dop (${d.signin === 'jira' ? 'the Jira service account' : 'the Slack bot'}). `),
        mine.ready ? h('a', { href: MY_SIGNINS, 'data-send-as-connect': d.signin }, `Connect your ${sv} to send as you`) : h('span', { class: 'muted', 'data-send-as-noapp': '' }, `Sending as you needs the ${sv} sign-in app, set by the workspace admin.`));
    }
  };
  if (mySignins && Date.now() - mySigninsAt < 60e3) fill(mySignins); else void loadMySignins().then(fill);
  return el;
}
/**
 * The send of a person's own sign-in failed (expired, revoked, refused): one clear error on the card, Reconnect, and
 * the question "send as dop instead?" — never a quiet send as dop.
 */
function signinFailBox(d, msg, sendAsDop) {
  const sv = SIGNIN_TITLE[d.signin] || 'the';
  const dop = h('button', { type: 'button', class: 'btn small', 'data-outbox-send-dop': d.id }, 'Send as dop instead');
  dop.addEventListener('click', () => act(dop, sendAsDop, `sent to ${d.where.label} as dop`));
  return h('div', { class: 'why rc-signin', role: 'alert', 'data-outbox-signin-error': d.signin || '' },
    h('div', {}, msg || `Your ${sv} sign-in did not work.`),
    h('div', { class: 'row', style: 'margin-top:6px;gap:8px;align-items:center' }, h('a', { class: 'btn small pri', href: `${MY_SIGNINS}?reconnect=${d.signin}`, 'data-outbox-reconnect': d.signin }, `Reconnect ${sv}`), dop,
      h('span', { class: 'muted small' }, 'Nothing was sent.')));
}

/**
 * One prepared message (SPEC §7.2): where it goes and exactly the text that will go, as it will look there, and three
 * actions. dop's draft: Send, Regenerate (a new version with the task as it is now; "what to change" optional; Undo
 * brings the text before back), Cancel (Undo). A person's own reply: Send, Edit, Cancel (dop does not rewrite it).
 */
function outboxCard(d, o = {}) {
  const own = d.kind === 'reply';
  const send = h('button', { class: 'btn pri', 'data-outbox-send': d.id, title: 'Ctrl+Enter' }, 'Send');
  const cancel = h('button', { class: 'btn', 'data-outbox-cancel': d.id }, 'Cancel');
  const view = sendPreview(d.text, d.target);
  const body = h('div', { class: 'rc-body' }, view);
  let ta = null;
  const where = d.where.label;
  // a failure of the person's own sign-in: said once on the card, with Reconnect and "send as dop instead?"
  const failSlot = h('div', { 'data-outbox-signin-slot': '' });
  let asEl = sendAsLine(d);
  const sendAsDop = () => api('POST', `/api/outbox/${d.id}/send`, { ...(ta ? { text: ta.value } : {}), as: 'dop' });
  const sendIt = () => {
    send.disabled = true;
    api('POST', `/api/outbox/${d.id}/send`, ta ? { text: ta.value } : {}).then((r) => {
      const as = r && r.sentAs;
      toast(as && as.as === 'person' ? `sent to ${where} as you` : as && as.why === 'not-connected' ? `sent to ${where} as dop (connect your ${SIGNIN_TITLE[as.service] || as.service} to send as you)` : `sent to ${where}`);
      refresh();
    }, (e) => {
      send.disabled = false;
      if (e && e.body && e.body.signin) {
        failSlot.replaceChildren(signinFailBox(d, e.message, sendAsDop));
        // the line above says what is true now (needs Reconnect)
        void loadMySignins(true).then(() => { const n = sendAsLine(d); if (asEl && n) { asEl.replaceWith(n); asEl = n; } });
        return;
      }
      failed(e);
    });
  };
  send.addEventListener('click', sendIt);
  cancel.addEventListener('click', () => act(cancel, async () => {
    await api('POST', `/api/outbox/${d.id}/discard`, {});
    toast('Cancelled: it is not sent', () => { void api('POST', `/api/outbox/${d.id}/reopen`, {}).then(() => { toast('back under To send'); refresh(); }, failed); });
  }));
  let mid;
  if (own) {
    // the person's own words: Edit opens them, Done keeps the edit; Send sends what is in the box
    const edit = h('button', { class: 'btn', 'data-outbox-edit': d.id }, 'Edit');
    edit.addEventListener('click', () => {
      if (!ta) {
        ta = h('textarea', { 'aria-label': 'message text', 'data-outbox-text': d.id, rows: Math.min(12, Math.max(3, d.text.split('\n').length + 1)) });
        ta.value = ta.defaultValue = d.text;
        ta.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !send.disabled) { e.preventDefault(); sendIt(); } });
        body.replaceChildren(ta);
        edit.textContent = 'Done';
        ta.focus();
      } else {
        const v = ta.value;
        if (!v.trim() || v === ta.defaultValue) { ta = null; body.replaceChildren(view); edit.textContent = 'Edit'; return; }
        act(edit, () => api('POST', `/api/outbox/${d.id}/edit`, { text: v }), 'edit kept');
      }
    });
    mid = [edit];
  } else {
    const regen = h('button', { class: 'btn', 'data-outbox-regen': d.id, title: 'dop writes it again with the task as it is now' }, 'Regenerate');
    const hint = h('input', { type: 'text', class: 'rc-hint', 'aria-label': 'what to change', 'data-outbox-instruction': d.id, maxlength: 300, placeholder: 'What to change (optional)' });
    const go = () => {
      regen.disabled = send.disabled = cancel.disabled = true;
      regen.textContent = 'Writing…';
      body.setAttribute('data-busy', '');
      api('POST', `/api/outbox/${d.id}/regenerate`, { instruction: hint.value.trim() || undefined }).then((n) => {
        toast(n && n.source === 'template' ? 'Written again from the plain template: the model may not be called now' : 'Written again', () => undoRegen(d.id, n));
        refresh();
      }, (e) => { regen.disabled = send.disabled = cancel.disabled = false; regen.textContent = 'Regenerate'; body.removeAttribute('data-busy'); failed(e); });
    };
    regen.addEventListener('click', go);
    hint.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !regen.disabled) { e.preventDefault(); go(); } });
    mid = [regen, hint];
  }
  if (d.blocked) send.disabled = true;
  const ctx = d.task ? `task:${d.task}` : null;
  const place = sendPlace(d);
  const placeEl = d.where.url ? h('a', { href: d.where.url, target: '_blank', rel: 'noopener noreferrer' }, place)
    : d.task && !o.onTask ? h('a', { class: 'key', href: `#task/${encodeURIComponent(d.task)}` }, place) : h('span', { class: 'key' }, place);
  return h('div', { ...(ctx && o.pick ? o.pick(ctx) : {}), class: `card rcard${ctx && inboxSel === ctx && !o.onTask ? ' sel' : ''}`, 'data-outbox': d.id, 'data-kind': d.kind, ...(own ? { 'data-own': '' } : {}) },
    h('div', { class: 'hd', style: 'align-items:center' }, targetTag(d), placeEl, own ? h('span', { class: 'muted small' }, `your reply · ${d.author}`) : null, ctx && !o.onTask ? chatDot(ctx) : null),
    d.title && !o.onTask ? h('span', { class: 'ti' }, d.title) : null,
    body,
    asEl,
    failSlot,
    d.error && d.signinFailed ? signinFailBox(d, d.error, sendAsDop) : d.error ? h('div', { class: 'why', 'data-outbox-error': '' }, `The last send failed: ${d.error}`) : null,
    d.blocked ? h('div', { class: 'muted small', 'data-outbox-blocked': '' }, `Send is off: ${d.blocked}.`) : null,
    h('div', { class: 'row rc-act' }, send, ...mid, cancel));
}

/**
 * The Reply box of a task page: the person's own words to the task's ticket (a Jira, Gitea or Linear comment) or its
 * Slack thread. It becomes a draft under To send, with the person as its author; the person sends it from there.
 */
function replyBox(key, targets) {
  if (!targets) return null;
  const head = h('h2', { 'data-sec': 'reply' }, 'Reply');
  if (!targets.length) return h('div', { 'data-reply-box': key }, head, h('p', { class: 'muted small', 'data-reply-none': '' }, 'Nowhere to reply yet: this task has no ticket in a connected tracker and no Slack thread. It gets a thread when someone names it in a Slack channel the bot is in.'));
  const pick = dd({ ariaLabel: 'Reply to', value: targets.find((x) => !x.blocked)?.id || targets[0].id, attrs: { 'data-reply-target': '' }, minWidth: 240,
    options: targets.map((x) => ({ value: x.id, label: x.label, hint: x.blocked || (x.id === 'slack' ? 'a reply in its thread' : 'a comment on its ticket') })) });
  const ta = h('textarea', { 'aria-label': 'reply text', 'data-reply-text': key, rows: 3, placeholder: 'Your message, in your own words…' });
  const add = h('button', { class: 'btn pri', 'data-reply-add': key, title: 'Ctrl+Enter' }, 'Add to To send');
  const why = h('div', { class: 'muted small', 'data-reply-blocked': '' });
  const paint = () => { const x = targets.find((y) => y.id === pick.value); why.textContent = x && x.blocked ? `Send is off there now: ${x.blocked}.` : ''; };
  pick.addEventListener('change', paint);
  paint();
  const go = () => {
    if (!ta.value.trim()) { toast('Write the message first'); ta.focus(); return; }
    const x = targets.find((y) => y.id === pick.value);
    act(add, () => api('POST', `/api/tasks/${encodeURIComponent(key)}/reply`, { target: pick.value, text: ta.value }), `ready to send to ${x ? x.label : 'its place'}: press Send under To send`);
  };
  add.addEventListener('click', go);
  ta.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !add.disabled) { e.preventDefault(); go(); } });
  return h('div', { 'data-reply-box': key }, head,
    h('div', { class: 'card' },
      h('div', { class: 'row', style: 'align-items:center' }, h('span', { class: 'muted' }, 'To'), pick),
      h('div', { class: 'row' }, ta), why,
      h('div', { class: 'row', style: 'align-items:center' }, add, h('span', { class: 'muted small' }, 'It waits under To send; nothing goes out until you press Send.'))));
}
let decDraft = null; // the decisions search as typed, not sent yet
addEventListener('hashchange', () => { decDraft = null; }); // kept through redraws of one page, never into another
const whenText = (ms) => new Date(ms).toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); // items whose history is open: kept open when the page redraws // the last history read of each item: an open one redraws without an empty flash

// ---------------------------------------------------------------- Inbox → Jobs (owner 2026-12-22)
// Most of the work is switching between the jobs in progress and talking to them: a list of jobs on the left (running,
// then waiting on a person or CI, then ended today), the selected job's session on the right (its steps, the live
// screen, what it waits for) and its chat in the chat column. Tasks and the work of our own helpers (Our development)
// are both jobs. #inbox/tasks/<id>; j/k move, Enter opens; on a phone the list, then the session full-screen with Back.
// owner 2026-12-25: the rows of Needs you (nrow), three groups (Waits for you, Running, Done), History folded in: Done
// keeps 14 days (Today · 7 days · 14 days), the timeline sits under the list, an ended row says how its estimate did
const JOBS_F = [['all', 'All'], ['you', 'Waits for you'], ['running', 'Running'], ['done', 'Done'], ['ours', 'Ours'], ['closed', 'Closed']];
const JOBS_F_OLD = { waiting: 'you', today: 'all' }; // the filters before 2026-12-25 (kept in a browser, in old links)
const jobsFOf = (k) => { const x = JOBS_F_OLD[k] || k; return JOBS_F.some(([y]) => y === x) ? x : 'all'; };
const JOBS_P = [['today', 'Today'], ['7d', '7 days'], ['14d', '14 days']];
const jobsPOf = (k) => (JOBS_P.some(([x]) => x === k) ? k : 'today');
let jobsF = jobsFOf(localStorage.getItem('dop-jobs-f'));
let jobsP = jobsPOf(localStorage.getItem('dop-jobs-p')); // where the list of jobs was scrolled to: a live redraw keeps it // the job whose conversation the chat column shows (opened once per pick, so a draft stays)
const setJobsF = (k) => { jobsF = jobsFOf(k); localStorage.setItem('dop-jobs-f', jobsF); };
/** A filter picked elsewhere (a part of the strip, All work, an old address): the list beside the session shows it, so
 * this one opening of #inbox/tasks does not go on to the expanded list (viewInbox). */
let jobsSplitOnce = false;
const jobsSplitWith = (k) => { setJobsF(k); jobsSplitOnce = true; };
const dayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }; // the job's view on the right: its session (timeline, screen) or its Context
/** The newest log line of each work item, as the event stream said it last (fresher than the list read before). */
const jobLogLast = new Map();
const logLineText = (l) => `${TERM_MARK[l.stream] || '•'} ${l.text.split('\n')[0]}`;
/** The expanded list's filter, Done period and search as the address holds them, or null when the list is not expanded. */
function jobsWideQ() {
  const r = route();
  if (r.view !== 'inbox' || r.arg !== 'tasks') return null;
  const p = new URLSearchParams(r.q.slice(1));
  if (!p.has('wide')) return null;
  return { f: jobsFOf(p.get('f') || 'all'), p: jobsPOf(p.get('p')), q: p.get('q') || '' };
}
// ---- List | Timeline (owner 2026-12-25): #inbox/tasks?view=timeline[&period=24h|7d|30d], with ?wide or folded; the
// timeline (where the time went, was a fold under the list) takes the page column, the chat stays on the right
/** The Timeline view and its period as the address holds them (the period falls back to the browser's), or null: List. */
function jobsViewQ() {
  const r = route();
  if (r.view !== 'inbox' || r.arg !== 'tasks') return null;
  const p = new URLSearchParams(r.q.slice(1));
  if (p.get('view') !== 'timeline') return null;
  return { period: dayRangeOf(p.get('period') || localStorage.getItem('dop-range')), wide: p.has('wide') };
}
/**
 * What happens to the questions sent open (SPEC §5.6.20): dop decides them (the default; it states its assumption on
 * the task, a step that changes anything still waits for approval), or asks them again later. Never a refusal.
 */
const OPEN_CHOICES = [
  ['decide', 'Let dop decide the open ones', 'dop picks the safest choice and states its assumption on the task; a step that changes anything still waits for approval'],
  ['later', 'Ask again later', 'dop goes on with the answers given and asks the open ones again when it needs them'],
];
function openChoice(attr, key) {
  const sel = h('select', { 'aria-label': 'What happens to the open questions', [attr]: key }, OPEN_CHOICES.map(([v, label]) => h('option', { value: v }, label)));
  const hint = h('span', { class: 'muted small', 'data-open-hint': '' }, OPEN_CHOICES[0][2]);
  sel.addEventListener('change', () => { hint.textContent = (OPEN_CHOICES.find((c) => c[0] === sel.value) || OPEN_CHOICES[0])[2]; });
  return { sel, hint, row: h('div', { class: 'row asq-open', hidden: true }, sel, hint) };
}
/** The Send button's words: how many answers go, how many stay open. */
function answersLabel(n, filled, single) {
  const open = n - filled;
  if (!open) return single ? 'Send the answer' : `Send ${filled} answers`;
  if (!filled) return `Send · ${open} open`;
  return `Send ${filled} answer${filled === 1 ? '' : 's'} · ${open} open`;
}
// where the page was scrolled in a job's Context: back from a node or a fact, the same place
const cxScroll = new Map(); // fact id → its correction, marked wrong from a Context while this page is open // rows whose actions are shown (selected), kept through live redraws // rows whose whole text is shown // groups opened past their first five // task → the fact added from its gap card // task → the question sent from its gap card ({ id, to })
addEventListener('hashchange', (e) => { try { const old = new URL(e.oldURL).hash; if (/\/context(\?|$)/.test(old)) cxScroll.set(old.replace(/\?.*$/, ''), scrollY); } catch { /* an odd address: nothing kept */ } }); // a group shows its first five, the rest behind "show N more"
// j / k move along the jobs, Enter opens (the rows are links); never while typing
addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'j' && e.key !== 'k')) return;
  if (e.target.closest && e.target.closest('input,textarea,select,.dd,[contenteditable],dialog')) return;
  const rows = [...document.querySelectorAll('main [data-job-row]')];
  if (!rows.length) return;
  e.preventDefault();
  const at = rows.indexOf(document.activeElement);
  const from = at >= 0 ? at : rows.findIndex((r) => r.classList.contains('on'));
  const to = Math.max(0, Math.min(rows.length - 1, from < 0 ? 0 : from + (e.key === 'j' ? 1 : -1)));
  rows[to].focus();
  rows[to].scrollIntoView({ block: 'nearest' });
});

// Esc folds the expanded list (a search with words clears them first, as the field does; never under a dialog)
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !jobsWideQ() || jobsViewQ()) return;
  if (document.querySelector('dialog[open]') || (e.target.closest && e.target.closest('textarea,select,.dd,[contenteditable],dialog'))) return;
  if (e.target.matches && e.target.matches('input') && e.target.value) return;
  e.preventDefault();
  keepJobsFold(true);
  location.hash = '#inbox/tasks';
});

// ---------------------------------------------------------------- access from the chat (owner 2026-12-22)
const ACC_LEVELS = [['read', 'Read'], ['pr', 'PR only'], ['write', 'Write']];
const ACC_DOT = { ok: 'ok', failing: 'failing', untested: 'unknown', none: 'unset' };
const ACC_HOW = { credential: 'Existing credential', app: 'GitHub App', token: 'Token', 'deploy-key': 'Deploy key', role: 'Cloud role', agent: 'Cluster agent', ssh: 'SSH key', toolserver: 'Tool server' };
/** Access cards kept while the page and the chat redraw: key → element (its level, its result stay). */
const accessEls = new Map();
/**
 * An access card: what, the level (read · PR only · write, changeable), the scope, how it connects (a credential that
 * exists, a GitHub App, a deploy key, a token for the secret form, never the chat), whether that connection works
 * (Test connection: read-only), and Propose: the Credential change as a proposal, to approve right here.
 * o: { key, chat, task, because: { credential, error } }
 */
function accessEl(req, o = {}) {
  const key = o.key || JSON.stringify(req);
  if (accessEls.has(key)) return accessEls.get(key);
  let cur = { ...req };
  const box = h('div', { class: 'card acc', 'data-access-card': `${req.kind}:${req.target}`, role: 'group', 'aria-label': `Access to ${req.target}` }, h('p', { class: 'muted small' }, 'Reading what it takes…'));
  const after = h('div', { class: 'accafter', 'data-access-after': '' });
  const load = async () => {
    try { draw(await api('GET', `/api/access?${new URLSearchParams(Object.entries(cur).filter(([, x]) => x !== undefined && x !== null))}`)); }
    catch (e) { if (e.message !== 'sign in') box.replaceChildren(h('div', { class: 'err' }, e.message)); }
  };
  const draw = (c) => {
    const lv = h('div', { class: 'seg acclv', role: 'group', 'aria-label': 'Level' }, ACC_LEVELS.map(([k, label]) => h('button', { type: 'button', class: `btn small${c.level.value === k ? ' pri' : ''}`, 'aria-pressed': String(c.level.value === k), 'data-access-level': k,
      onclick: () => { if (cur.level !== k) { cur = { ...cur, level: k }; load(); } } }, label)));
    const test = c.status.testable ? h('button', { type: 'button', class: 'btn small', 'data-access-test': c.status.connection }, 'Test connection') : null;
    const out = h('span', { class: 'muted small', 'data-access-test-out': '' });
    if (test) test.addEventListener('click', async () => { test.disabled = true; out.textContent = 'testing…'; try { const r = await api('POST', '/api/connections/test', { name: c.status.connection }); out.textContent = r.ok ? `works: ${r.note}` : `fails: ${r.note}`; out.dataset.ok = String(!!r.ok); } catch (e) { out.textContent = e.message; } finally { test.disabled = false; } });
    const propose = c.proposal ? h('button', { type: 'button', class: 'btn pri', 'data-access-propose': c.proposal.name, disabled: !!c.blocked }, c.proposal.isNew ? `Propose Credential ${c.proposal.name}` : `Propose: change ${c.proposal.name}`) : null;
    if (propose) propose.addEventListener('click', async () => {
      propose.disabled = true;
      try {
        const r = await api('POST', '/api/access/propose', { request: cur, ...(o.chat ? { chat: o.chat } : {}), ...(o.task ? { task: o.task } : {}) });
        if (r.status === 'proposed') {
          toast(`Credential ${r.name}: proposed (#${r.id}), it waits for approval`);
          const p = (await api('GET', '/api/config/proposals')).find((x) => x.id === r.id);
          // in a chat the proposal follows as a message of its own; elsewhere it is shown under the card
          after.replaceChildren(o.chat ? h('p', { class: 'muted small', 'data-access-proposed': String(r.id) }, `Proposed #${r.id}: it waits for approval below.`) : p ? proposalBox(p, { done: () => { accessEls.delete(key); refresh(); } }) : h('p', { class: 'muted' }, `Proposed #${r.id}.`));
        } else { toast(`Credential ${r.name} saved`); after.replaceChildren(h('p', { class: 'muted' }, `Saved: Credential ${r.name}.`)); }
        if (o.chat && chatDraw) chatDraw();
      } catch (e) { failed(e); propose.disabled = false; }
    });
    box.replaceChildren(...[
      h('div', { class: 'hd' }, h('span', { class: 'pill acct' }, 'Access'), h('b', { 'data-access-what': '' }, c.label), c.granted ? h('span', { class: 'pill ok', 'data-access-granted': '' }, 'granted already') : null),
      o.because ? h('div', { class: 'why', 'data-access-because': o.because.credential }, `This task could not use Credential ${o.because.credential}${o.because.error ? `: ${o.because.error}` : ''}. Instead of failing, here is what it takes.`) : null,
      h('dl', { class: 'acckv' },
        h('dt', {}, 'Level'), h('dd', {}, lv, h('div', { class: 'muted small', 'data-access-level-text': '' }, c.level.text)),
        h('dt', {}, 'Scope'), h('dd', {}, c.scope),
        h('dt', {}, 'Connects'), h('dd', {}, h('ul', { class: 'accopts' }, c.options.map((x) => h('li', { 'data-access-option': x.how, ...(x.recommended ? { 'data-recommended': '' } : {}) },
          h('span', { class: 'kd' }, ACC_HOW[x.how] || x.how), x.recommended ? h('span', { class: 'rtag' }, 'Recommended') : null, ' ', x.text,
          x.href ? [' ', h('a', { href: x.href, ...(x.external ? { target: '_blank', rel: 'noopener noreferrer' } : {}), 'data-access-go': x.how }, x.external ? 'Open ↗' : 'Open')] : null)))),
        h('dt', {}, 'Status'), h('dd', { 'data-access-status': c.status.state }, sdot(ACC_DOT[c.status.state] || 'unset'), ' ', c.status.note, test ? [' ', test, ' ', out] : null)),
      c.proposal ? h('div', { class: 'fix', 'data-access-changes': '' }, `Propose makes a proposal: ${c.proposal.changes.join(' · ')}`) : null,
      c.blocked ? h('div', { class: 'muted', 'data-access-blocked': '' }, cap(c.blocked)) : null,
      propose ? h('div', { class: 'row' }, propose) : null,
      after,
      h('p', { class: 'muted small', style: 'margin:6px 0 0' }, 'Words in the chat never grant access: only Approve on the proposal does. A secret goes into the secret form, never into a chat.')].filter(Boolean));
  };
  load();
  accessEls.set(key, box);
  return box;
}
/** "Proposed #id" in a chat: the proposal itself while it waits (Approve inline), its outcome once decided. */
const proposedEls = new Map();
function accessProposedEl(x) {
  let el = proposedEls.get(x.id);
  const again = () => accessProposedEl(x); // after Approve or Reject: the outcome in place of the card
  if (!el) { el = h('div', { 'data-access-proposal': String(x.id) }); proposedEls.set(x.id, el); }
  if (x.id === null || x.id === undefined) { el.replaceChildren(h('p', { class: 'muted small' }, `Saved: Credential ${x.name}.`)); return el; }
  api('GET', '/api/config/proposals').then((ps) => {
    const p = ps.find((y) => y.id === x.id);
    el.replaceChildren(p ? proposalBox(p, { diff: false, done: again }) : h('p', { class: 'muted small', 'data-access-decided': String(x.id) }, `Credential ${x.name} (#${x.id}) waits no more: it was decided.`));
  }).catch(() => null);
  return el;
}
/**
 * "give ci-fixer GitHub access" in a chat: the same change as the agent's Tools switch, as a card. Only Apply changes
 * anything (the person whose conversation it is, signed in with a code): the normal save, more access is a proposal.
 */
/** "connect GitHub" in the chat: a card that opens Connect a system for it; the chat itself changes nothing. */
function connectSystemCard(c) {
  return h('div', { class: 'card', 'data-connect-card': c.system, style: 'padding:12px 14px;margin-top:8px' },
    h('div', { class: 'row', style: 'gap:10px;align-items:center' }, sysIcon(c.system === 'gitlab' ? 'git' : c.system, { state: 'ok' }), h('div', {}, h('b', {}, `Connect ${c.title}`), h('div', { class: 'muted small' }, c.line))),
    h('div', { class: 'row', style: 'margin-top:8px' }, h('a', { class: 'btn pri', href: c.href, 'data-connect-card-open': c.system }, `Connect ${c.title} →`)));
}
function agentToolsCard(t, chat, messages, draw) {
  const done = messages.map((m) => m.data && m.data.agentToolsDone).find((x) => x && x.card === t.id);
  const lv = t.level === 'write' ? 'Read + write' : 'Read';
  const out = h('div', { class: 'muted small', 'data-agent-tools-out': '' });
  const apply = h('button', { class: 'btn pri', 'data-agent-tools-apply': t.id }, `Apply: ${t.server} at ${lv}`);
  apply.addEventListener('click', async () => {
    apply.disabled = true;
    try { const r = await api('POST', `/api/agents/${encodeURIComponent(t.agent)}/tools`, { server: t.server, level: t.level, chat, card: t.id }); out.textContent = r.status === 'proposed' ? `Proposal #${r.id} waits for approval.` : 'Saved, in force now.'; await draw(); }
    catch (e) { out.textContent = e.message; apply.disabled = false; }
  });
  const sign = t.signIn && t.signIn.state !== 'ok' ? h('p', { class: 'small', 'data-agent-tools-signin': '' }, `Needs a ${t.signIn.label} sign-in: `, h('a', { href: `#connections/add${CN_SYS[t.signIn.kind] ? `/${CN_SYS[t.signIn.kind]}` : ''}?agent=${encodeURIComponent(t.agent)}`, 'data-agent-tools-connect': '' }, 'connect it'), ' (one form: a sign-in found on this machine, or a token).') : null;
  return h('div', { class: 'card acc', 'data-agent-tools-card': `${t.agent}:${t.server}:${t.level}`, role: 'group', 'aria-label': `Tools for ${t.agentTitle}` },
    h('div', { class: 'hd' }, h('span', { class: `pill ${t.level === 'write' ? 'you' : ''}` }, lv), h('b', {}, `${t.title} for ${t.agentTitle}`), t.builtin ? h('span', { class: 'muted small' }, ' · added to this profile first') : null),
    h('p', { class: 'small', style: 'margin:6px 0' }, t.line),
    h('p', { class: 'small', style: 'margin:6px 0' }, 'Tools: ', (t.tools || []).map((x) => h('code', { style: 'margin-right:4px' }, x))),
    t.write && t.write.length ? h('p', { class: 'muted small', 'data-agent-tools-w1': '' }, 'Writes still go through approval steps: ', t.write.map((w) => `${w.name} ${w.tier}`).join(', '), '. W1 waits for a person.') : null,
    sign,
    done ? h('p', { class: 'small', 'data-agent-tools-done': done.status }, done.status === 'proposed' ? ['Proposed — waits for approval (#', String(done.id), '). ', h('a', { href: '#inbox/config' }, 'Open it in the Inbox →')] : 'Applied: in force now.')
      : h('div', { class: 'row' }, apply, h('a', { class: 'btn', href: `#settings/ai/agents/${encodeURIComponent(t.agent)}` }, 'Open the agent'), out));
}
/** A secret pasted into a chat: not stored, redacted, rotate it, the secret form. */
const secretRefusedEl = (s, text) => h('div', { class: 'card acc bad', 'data-secret-refused': (s.kinds || []).join(',') },
  h('div', { class: 'hd' }, h('span', { class: 'pill bad' }, 'Not stored'), h('b', {}, `A secret was pasted (${(s.kinds || []).join(', ') || 'secret'})`)),
  h('p', { style: 'margin:6px 0' }, text),
  h('div', { class: 'row' }, h('a', { class: 'btn', href: '#connections/add', 'data-secret-form': '' }, 'Open the secret form')));
/** Folding the unfolded list (⤡) while nothing waits is the person's choice for #inbox (inboxDefault); ⤢ clears it. */
function keepJobsFold(folded) {
  if (!folded) localStorage.removeItem('dop-jobs-fold');
  else localStorage.setItem('dop-jobs-fold', '1');
}
let jumpSec = false;
/** The item whose chat is open is marked. */
function markSel() { for (const e of document.querySelectorAll('main [data-ctx]')) e.classList.toggle('sel', e.dataset.ctx === inboxSel); }
/**
 * "Knowledge after this task" (SPEC §5.6.21): what dop found when it checked the facts a task used or touched, after the
 * task changed something and when its pull request was merged. One card a check: verified, outdated (old → new),
 * unsure (and the read-only look it made), new; Accept all and Undo for what it proposed.
 */
const AFTER_VERDICT = { verified: ['ok', 'still true'], outdated: ['warn', 'outdated'], unsure: ['', 'unsure'], new: ['you', 'new'] };
const AFTER_TRIGGER = { change: 'it changed something', merge: 'its pull request was merged', contradiction: 'what it saw contradicts a fact it used', person: 'a person asked' };
function afterCard(r, o) {
  const opts = o || {};
  const fref = (id, href) => h('a', { class: 'key', href: href || `#knowledge/review/details/F${id}`, 'data-after-ref': `F${id}` }, `F${id}`);
  const item = (i) => {
    const [cls, word] = AFTER_VERDICT[i.verdict] || ['', i.verdict];
    const prop = i.proposal ? [' → ', i.proposalStatus === 'proposed' ? fref(i.proposal) : h('span', { class: 'key' }, `F${i.proposal}`), i.proposalStatus && i.proposalStatus !== 'proposed' ? h('span', { class: 'muted' }, ` (${i.proposalStatus === 'confirmed' ? 'accepted' : 'set aside'})`) : null] : null;
    const body = i.verdict === 'new' ? [h('span', {}, i.proposalText || i.text), prop]
      : i.verdict === 'outdated' ? [i.fact ? fref(i.fact, i.nodeHref ? `${i.nodeHref}` : null) : null, ' ', h('s', { class: 'muted' }, i.factText || ''), ' ', h('span', {}, i.proposalText || i.text), prop]
      : [i.fact ? fref(i.fact, i.nodeHref ? `${i.nodeHref}` : null) : null, ' ', h('span', {}, i.factText || '')];
    return h('li', { 'data-after-item': i.verdict, ...(i.fact ? { 'data-after-fact': i.fact } : {}) }, h('span', { class: `pill ${cls}` }, word), ' ', body,
      i.reason ? h('span', { class: 'muted' }, ` · ${i.reason}`) : null, i.where ? h('span', { class: 'muted' }, ` · on ${i.where}`) : null,
      i.look ? h('div', { class: 'muted small', 'data-after-look': i.look.tool }, `${i.looked ? 'Looked to decide' : 'Looked'}: ${i.look.tool} ${Object.entries(i.look.input || {}).map(([k, v]) => `${k}=${v}`).join(' ')}${i.look.ok ? '' : ` — ${i.look.text}`}`) : null);
  };
  const acc = r.canAccept ? h('button', { type: 'button', class: 'btn pri small', 'data-after-accept': r.run, title: 'Accept every proposal of this check that still waits, in one batch (Undo puts them back)' }, `Accept all (${r.waiting})`) : null;
  if (acc) acc.addEventListener('click', () => act(acc, () => (afterCache = null, api('POST', `/api/knowledge/after/${r.run}/accept`, {})), `Accepted: ${many(r.waiting, 'proposal')} of the check after ${r.task}`));
  const undo = r.canUndo ? h('button', { type: 'button', class: 'btn small', 'data-after-undo': r.run, title: 'Take this check back: an Accept all is put back, its proposals that wait are rejected, its "checked" stamps no longer count' }, 'Undo') : null;
  if (undo) undo.addEventListener('click', () => act(undo, async () => { afterCache = null; const x = await api('POST', `/api/knowledge/after/${r.run}/undo`, {}); if (x.left && x.left.length) toast(x.left.join(' · ')); }, `Undone: the check after ${r.task}`));
  const state = r.undone ? 'Undone.' : r.accepted && !r.accepted.undone ? `Accepted by ${r.accepted.by} ${ago(r.accepted.at)}.` : r.dry ? 'Dry run: the Policy is in dry-run, nothing was stamped or proposed.' : r.why ? `Not checked: ${r.why}.` : '';
  const head = opts.task ? h('b', { 'data-after-summary': '' }, r.summary.replace(/^Knowledge after \S+: /, '')) : h('b', { 'data-after-summary': '' }, 'Knowledge after ', h('a', { href: r.href }, r.task), `: ${r.summary.replace(/^Knowledge after \S+: /, '')}`);
  return h('div', { class: 'card after', 'data-after-run': r.run, 'data-after-trigger': r.trigger, ...(r.dry ? { 'data-after-dry': '' } : {}), ...(r.undone ? { 'data-after-undone': '' } : {}) },
    h('div', { class: 'hd' }, head, h('span', { class: 'muted small' }, ` · ${ago(r.at)} · because ${AFTER_TRIGGER[r.trigger] || r.trigger} · ${many(r.facts, 'fact')} looked at${r.cited ? ` (${r.cited} cited)` : ''}${r.costUsd ? ` · $${r.costUsd.toFixed(r.costUsd < 0.01 ? 4 : 2)}` : ''}`)),
    !opts.task ? h('div', { class: 'muted small' }, r.title) : null,
    r.items.length ? h('ul', { class: 'learned', 'data-after-list': '' }, r.items.map(item)) : null,
    state ? h('p', { class: 'muted small', 'data-after-state': '' }, state) : null,
    acc || undo ? h('div', { class: 'row' }, acc, undo) : null);
}
/** Knowledge → To review: the checks after tasks of the last 14 days that still have something to decide (or to undo). */
let afterCache = null;
/** The fold as the person left it (it is drawn again after each action). */
let afterFoldOpen = null;
/** o.below: drawn under the list (the List of To review): folded unless it is short (two cards at most) and has something to decide. */
function afterSlot(o) {
  const el = h('div', { 'data-after-slot': o && o.below ? 'below' : '' });
  const draw = (a) => {
    const runs = (a.runs || []).filter((r) => !r.undone && (r.waiting || (r.counts.verified && Date.now() - r.at < 3 * 86_400_000))).slice(0, 5);
    if (!runs.length) { el.replaceChildren(); return; }
    const waiting = runs.reduce((n, r) => n + r.waiting, 0);
    const d = h('details', { class: 'after-fold', 'data-after-fold': runs.length, ...((afterFoldOpen ?? (waiting > 0 && !(o && o.below && runs.length > 2))) ? { open: '' } : {}) }, h('summary', {}, `Knowledge after tasks (${runs.length})${waiting ? ` · ${many(waiting, 'proposal')} to decide` : ''}`), runs.map((r) => afterCard(r)));
    d.addEventListener('toggle', () => { afterFoldOpen = d.open; });
    el.replaceChildren(d);
  };
  if (afterCache && Date.now() - afterCache.at < 15_000) draw(afterCache.a);
  else api('GET', '/api/knowledge/after').then((a) => { afterCache = { at: Date.now(), a }; draw(a); }).catch(() => null);
  return el;
}
/** How a picture or file a ticket's text names is shown: a kept picture in place, another kept file a download. */
function ticketMedia(v) {
  const files = (v.ticket || {}).attachments || [];
  const byId = Object.fromEntries(files.map((f) => [f.id, f]));
  const src = (id) => `${BASE}/api/tasks/${encodeURIComponent(v.task.key)}/attachments/${id}`;
  const isPic = (f) => /^image\/(png|jpeg|gif|webp)$/i.test(f.mime);
  return (id, name) => {
    const f = byId[id];
    if (f && f.stored && isPic(f)) return h('a', { href: src(id), target: '_blank', rel: 'noopener', class: 'tk-pic', 'data-ticket-pic': id }, h('img', { src: src(id), alt: name || f.name, loading: 'lazy' }));
    if (f && f.stored) return h('a', { href: src(id), download: f.name, 'data-ticket-file': id }, f.name);
    return h('span', { class: 'muted' }, `[${name || 'attachment'}${f && f.why ? `: ${f.why}` : ''}]`);
  };
}
/**
 * The ticket's description on top of the task's timeline (task-timeline.js has its comments, files and the rest), as
 * written in the tracker (Markdown: lists, code, tables, links), its pictures in place.
 */
function ticketDesc(v) {
  const tk = v.ticket || {};
  if (!tk.description) return null;
  return h('div', { class: 'card tk-md', 'data-ticket-desc': '', 'data-sec': 'ticket' }, h('div', { class: 'muted small', style: 'margin:0 0 6px' }, h('b', {}, 'The ticket'), tk.status ? ` · ${tk.status}` : ''),
    rich(tk.description, { links: true, media: ticketMedia(v) }),
    tk.url ? h('div', { class: 'muted small' }, h('a', { href: tk.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open in the tracker')) : null);
}
// Escape closes the drift drawer wherever the focus is (not while typing, not over a dialog)
addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || !document.querySelector('[data-drift-drawer]') || (e.target.closest && e.target.closest('input,textarea,select,.dd,dialog'))) return;
  e.preventDefault();
  location.hash = '#settings/infrastructure/health';
});

// ---------------------------------------------------------------- services: every outside service in one place
const SVC_STATE = { ok: ['ok', 'Works'], failing: ['bad', 'Failing'], unknown: ['wait', 'Not checked yet'], unset: ['unset', 'Never set up'], off: ['unset', 'Off'] };
const SVC_BUCKET = { ok: 'ok', off: 'ok', failing: 'attention', unknown: 'attention', unset: 'unset' };
/**
 * The icon of an outside system on Connections (owner 2026-12-22: "more interactive, nicer on hover"): a simple
 * glyph of what the system is (a git branch, an issue ticket, a chat bubble, a sparkle, a helm wheel, a key, a bell, a
 * cloud…; drawn here, no vendor logos) on its accent colour, a ring in the colour of its state, and a tip with the
 * state in words ("Jira · failing: 401 · last check 9m ago"). A kind without a glyph keeps its two-letter tile. With
 * `href` it is a link to the same place as the card's Open; without, it is focusable for the tip only.
 */
/** Each glyph as its SVG elements: [tag, attributes] (built with createElementNS: the page sets no markup from strings). */
const SYS_GLYPH = {
  branch: [['circle', {cx: '7', cy: '6', r: '2.2'}], ['circle', {cx: '7', cy: '18', r: '2.2'}], ['circle', {cx: '17', cy: '7.5', r: '2.2'}], ['path', {d: 'M7 8.2v7.6M17 9.7c0 4.3-10 2.6-10 6'}]],
  ticket: [['path', {d: 'M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z'}], ['path', {d: 'M14.5 7v10', 'stroke-dasharray': '1.5 2'}]],
  issue: [['circle', {cx: '12', cy: '12', r: '7.5'}], ['path', {d: 'M8.6 12.2l2.3 2.3 4.6-4.8'}]],
  chat: [['path', {d: 'M5 6.5A1.5 1.5 0 0 1 6.5 5h11A1.5 1.5 0 0 1 19 6.5v8a1.5 1.5 0 0 1-1.5 1.5H11l-4 3.2V16h-.5A1.5 1.5 0 0 1 5 14.5z'}], ['path', {d: 'M9 9.5h6M9 12.5h3.5'}]],
  sparkle: [['path', {fill: 'currentColor', stroke: 'none', d: 'M11 3.5c.5 4.3 2.2 6 6.5 6.5-4.3.5-6 2.2-6.5 6.5-.5-4.3-2.2-6-6.5-6.5 4.3-.5 6-2.2 6.5-6.5z'}], ['path', {fill: 'currentColor', stroke: 'none', d: 'M17.5 14.5c.25 1.7.9 2.35 2.6 2.6-1.7.25-2.35.9-2.6 2.6-.25-1.7-.9-2.35-2.6-2.6 1.7-.25 2.35-.9 2.6-2.6z'}]],
  wheel: [['circle', {cx: '12', cy: '12', r: '6'}], ['circle', {cx: '12', cy: '12', r: '1.8'}], ['path', {d: 'M12 3v7.2M12 13.8V21M3 12h7.2M13.8 12H21M5.6 5.6l5.1 5.1M13.3 13.3l5.1 5.1M18.4 5.6l-5.1 5.1M10.7 13.3l-5.1 5.1'}]],
  key: [['circle', {cx: '8.5', cy: '12', r: '3.6'}], ['path', {d: 'M12.1 12H20M17 12v3M20 12v2.4'}]],
  bell: [['path', {d: 'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z'}], ['path', {d: 'M10 20.2a2 2 0 0 0 4 0'}]],
  cloud: [['path', {d: 'M7.5 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17.6 9.2 4.4 4.4 0 0 1 17 18z'}]],
  chart: [['path', {d: 'M4.5 19.5h15'}], ['path', {d: 'M5.5 15l4-4.2 3 3 6-6.8'}]],
  cube: [['path', {d: 'M12 3.5l7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7z'}], ['path', {d: 'M4.5 7.7L12 12l7.5-4.3M12 12v8.5'}]],
  plug: [['path', {d: 'M9 3.5v4M15 3.5v4M7 7.5h10v3.5a5 5 0 0 1-10 0z'}], ['path', {d: 'M12 16v4.5'}]],
  // the kinds of a form or a template (owner 2026-12-27: icons on the "new …" pages too), same pen
  db: [['ellipse', {cx: '12', cy: '6.5', rx: '6.5', ry: '2.5'}], ['path', {d: 'M5.5 6.5v11c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5v-11M5.5 12c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5'}]],
  shield: [['path', {d: 'M12 3.5l7 2.8v5.2c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6.3z'}], ['path', {d: 'M9 12l2.2 2.2 3.8-4'}]],
  agent: [['path', {d: 'M7.5 8.5h9A1.5 1.5 0 0 1 18 10v7a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 17v-7a1.5 1.5 0 0 1 1.5-1.5zM12 8.5V5.5'}], ['circle', {cx: '12', cy: '4.6', r: '1'}], ['circle', {cx: '9.6', cy: '12.6', r: '.9', fill: 'currentColor'}], ['circle', {cx: '14.4', cy: '12.6', r: '.9', fill: 'currentColor'}], ['path', {d: 'M10.2 15.6h3.6'}]],
  recipe: [['path', {d: 'M9 4h6v2.6H9z'}], ['path', {d: 'M8 5.3H6.5A1.5 1.5 0 0 0 5 6.8v12.2a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V6.8a1.5 1.5 0 0 0-1.5-1.5H16M8.5 11h7M8.5 14h7M8.5 17h4'}]],
  wrench: [['path', {d: 'M14.6 6.1a4 4 0 0 0-4.9 5.1l-5.1 5.1a1.8 1.8 0 0 0 2.6 2.6l5.1-5.1a4 4 0 0 0 5.1-4.9l-2.5 2.5-2.2-.4-.4-2.2z'}]],
  gear: [['circle', {cx: '12', cy: '12', r: '4.6'}], ['circle', {cx: '12', cy: '12', r: '1.6'}], ['path', {d: 'M12 3.5v2.9M12 17.6v2.9M3.5 12h2.9M17.6 12h2.9M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2'}]],
  org: [['path', {d: 'M10 4h4v3.5h-4zM4 16.5h4V20H4zM10 16.5h4V20h-4zM16 16.5h4V20h-4z'}], ['path', {d: 'M12 7.5V12M6 16.5V12h12v4.5'}]],
  server: [['path', {d: 'M5 5.5h14A1.5 1.5 0 0 1 20.5 7v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17V7A1.5 1.5 0 0 1 5 5.5z'}], ['path', {d: 'M7.5 10l2.5 2-2.5 2M12.5 14.5h4'}]],
};
/** provider → [glyph, accent]; the accents keep the two-letter tiles' colours where there was one. */
const SYS_ICON = {
  gitea: ['branch', '#4f7a1f'], github: ['branch', '#24292f'], 'github-app': ['branch', '#24292f'], bitbucket: ['branch', '#0c5bd1'], git: ['branch', '#c8391f'],
  jira: ['ticket', '#1d5fd1'], linear: ['issue', '#5e6ad2'], slack: ['chat', '#611f69'], claude: ['sparkle', '#b3552f'], 'model-endpoint': ['sparkle', '#6a5a8c'],
  cluster: ['wheel', '#2f5fc4'], kubernetes: ['wheel', '#2f5fc4'], kubeconfig: ['wheel', '#2f5fc4'], ssh: ['key', '#5b6470'], keychain: ['key', '#5b6470'],
  alertmanager: ['bell', '#a8501e'], datadog: ['bell', '#632ca6'], prometheus: ['chart', '#a8501e'], loki: ['chart', '#7a5a1e'], grafana: ['chart', '#a8501e'],
  aws: ['cloud', '#b36200'], gcloud: ['cloud', '#2f6fe0'], gcp: ['cloud', '#2f6fe0'], azure: ['cloud', '#0067b8'],
  operator: ['cube', '#56667a'], mcp: ['plug', '#56667a'], hyperhands: ['plug', '#3f7a78'], other: ['plug', '#5b6470'],
  database: ['db', '#33658a'], jenkins: ['gear', '#b5312b'],
};
/** Template tags that name a system: its glyph wins over the kind's ("linear" on an Intake is the Linear mark). */
const TAG_ICON = { ...Object.fromEntries(Object.entries(SYS_ICON).filter(([k]) => !['operator', 'mcp', 'hyperhands', 'other', 'keychain', 'ssh'].includes(k))),
  gitlab: ['branch', '#c4492b'], kubectl: ['wheel', '#2f5fc4'], helm: ['wheel', '#2f5fc4'], argocd: ['wheel', '#2f5fc4'], postgres: ['db', '#33658a'], mysql: ['db', '#33658a'],
  sql: ['db', '#33658a'], ssh: ['server', '#4a5560'], servers: ['server', '#4a5560'], linux: ['server', '#4a5560'], terraform: ['cube', '#5c4ee5'], iac: ['cube', '#5c4ee5'] };
function sysIcon(provider, { state = 'unknown', tip = '', href = null } = {}) {
  const [g, ac] = SYS_ICON[provider] || [null, (BRAND[provider] || [])[1] || '#5b6470'];
  let tile;
  if (g) {
    tile = h('span', { class: 'mono sysg', style: `background:${ac}` });
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) s.setAttribute(k, v);
    for (const [tag, at] of SYS_GLYPH[g]) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, v); s.append(e); }
    tile.append(s);
  } else {
    const two = (BRAND[provider] || [])[0] || ({ operator: 'OP', keychain: 'KC' }[provider]) || String(provider || '?').slice(0, 2).replace(/^./, (x) => x.toUpperCase());
    tile = h('span', { class: 'mono', style: `background:${ac}` }, two);
  }
  const ring = (SVC_STATE[state] || SVC_STATE.unknown)[0];
  return h(href ? 'a' : 'span', { class: `sico ring-${ring}`, href, tabindex: href ? null : '0', role: href ? null : 'img', 'aria-label': tip,
    'data-sys-icon': provider, 'data-glyph': g || 'tile', 'data-ring': ring, style: `--ac:${ac}` },
    tile, h('span', { class: 'sico-tip', role: 'tooltip', 'aria-hidden': 'true' }, tip));
}
const sdot = (st, big) => h('span', { class: `sdot ${SVC_STATE[st][0]}${big ? ' big' : ''}`, title: SVC_STATE[st][1], 'aria-hidden': 'true' });
const KIND_HREF = { Credential: 'Credential', ToolServer: 'ToolServer', Intake: 'Intake', Source: 'Source', ModelConfig: 'ModelConfig' };
let svcFilter = localStorage.getItem('dop-svc-filter') || 'all';

// ---------------------------------------------------------------- settings: six groups in a sidebar (owner 2026-12-22)
/**
 * Settings in groups by meaning: each group has a few items, each item one page (#settings/<group>/<item>). `old` is the
 * tab it was (#settings/<old> still lands here); `kw` and `note` are what the search in the sidebar looks through.
 * Appearance is in the person's menu now: its item here opens the same sheet.
 */
const SETTINGS = [
  // intro: kept for search only, not shown (owner 2026-12-26: no subtitles under the groups)
  { id: 'access', label: 'Access', intro: 'Who may act here and from where, what dop does alone and what waits for a person; how dop signs in to other things, and what lets other things into dop.', items: [
    // Devices & sessions is a section of People (owner 2026-12-29: devices belong to people); its words find People
    { id: 'people', label: 'People', note: 'who signs in here, their roles, last sign-in, their devices and sessions', kw: 'users people accounts members roles team sign in devices device sessions session terminal tui login code browsers revoke' },
    // Permissions is a tab of Rules & approvals (owner 2026-12-27: one page, in tabs); its search words lead to that tab
    { id: 'rules', label: 'Rules & approvals', note: 'how much dop does alone, the commands it may run, what the chat may do; the Policy', kw: 'policy autonomy dry-run assisted auto tier w0 w1 two-person approval security', tabs: () => RULES_TABS },
    // Credentials, Sources and Tools are one section of the menu, Connections (owner 2026-12-28); it is in the top bar,
    // so it is no item here (owner 2026-12-29: no page twice in the menus): only the search finds it, and leads there
    { id: 'connections', label: 'Connections', href: '#connections', find: true, note: 'two tabs: Connected (every system with its sign-ins and checks, what dop takes from it, its tools for agents, its repositories; Every sign-in for an audit) and Add (what this machine has, then every system)', kw: 'connected add a system audit every sign-in suggested catalogue connections connection connect credentials credential secrets secret sources source tools tool servers sign-in sign-ins stored by dop logins git token keychain password key ssh kubeconfig cloud accounts aws gcp github gitea jira slack intakes tickets alerts checks probe test rotate found on this machine stored secrets' },
    { id: 'tokens', label: 'Tokens for dop', note: 'what lets other things into dop: MCP clients, pushing Alertmanagers', kw: 'mcp claude desktop code client scopes api token webhook alertmanager push rotate revoke' },
  ] },
  { id: 'infrastructure', label: 'Infrastructure', intro: 'What dop connects to and works on (the operators, servers and clusters, workers, cloud accounts), how it reads them, and whether that works.', items: [
    { id: 'operators', label: 'Operators', note: 'every operator dop reads: its health, feed, dashboard and settings', kw: 'fleet operators ward finops skt alert subnet alertmanager kurwadb dashboard feed switch version' },
    { id: 'servers', label: 'Servers & clusters', note: 'every server, cluster and cloud account dop knows: access and its check, last seen, open findings', kw: 'fleet places servers hosts machines clusters nodes ssh kubernetes k8s agent environment production add server add cluster cloud accounts clouds aws gcp google inventory ec2 eks gke access credential checks probe' },
    { id: 'workers', label: 'Workers', note: 'worker pools, the workers running now and their history', kw: 'fleet workers worker pools pods screen sessions remote mac' },
    // Pollers is a detail of Connections → Connected (How each is read; owner 2026-12-30): only the search finds it here
    { id: 'pollers', old: 'pollers', label: 'Pollers', href: POLLERS_HOME, find: true, note: 'how each source is read, call by call: in Connections → Connected (How each is read)', kw: 'watch interval pods heartbeat read every poll polling' },
    // Repositories sit in their code host's row of Connections → Connected (owner 2026-12-30): only the search finds them here
    { id: 'repositories', label: 'Repositories', href: '#connections?f=code', find: true, note: 'every repository dop reads, in its code host\'s row: its roles, owner, access and last read; Connections → Code & repositories', kw: 'repository repositories repo repos tickets memory skills knowledge docs knowledge-base knowledge base handbook wiki runbooks gitea github owner roles issues local folders' },
    { id: 'health', old: 'health', label: 'Health & build', note: 'dop itself: the store, this version, drift, the pollers', kw: 'store kurwadb version build about drift folder yaml differs pollers pods heartbeat' },
    { id: 'hyperhands', label: 'Hyperhands service', note: 'our team works your queue through this dop', kw: 'link team queue outcomes service' },
  ] },
  { id: 'finance', label: 'Finance', intro: 'What the models cost, and the budgets it is held to.', items: [
    // every budget as a funnel (owner 2026-12-31): its own address, #settings/budgets (BUDGETS_HASH)
    { id: 'budgets', label: 'Budgets', href: '#settings/budgets', note: 'every budget as a funnel: the day budget of the profile, then tasks, chat, knowledge, autofix and the rest, each with today\'s spend', kw: 'budget budgets limit limits cap caps per day per task per reply per step daily usd spending chat knowledge learning recheck vacuum autofix slack second opinion arbiter agent' },
    { id: 'spend', old: 'tokens', label: 'Spend & budget', note: 'tokens and dollars by day, task and model; the budgets are on Budgets', kw: 'tokens cost usage dollars spend spending model costs money' },
  ] },
  { id: 'ai', label: 'AI', intro: 'The agents (each a role and the problems it solves), the models they run on and what they know.', items: [
    { id: 'agents', old: 'components', label: 'Agents', note: 'roles and the problems each solves: recipes, access, limits', kw: 'agent role problem recipe playbook steps runbook tools credentials access limits store' },
    { id: 'models', label: 'Models', note: 'what the agents run on, own models, how long tasks take and why they fail', kw: 'model provider claude ollama vllm route local estimates eta time duration minutes accuracy forecast how long p80 failures failed why cause fix' },
    // not "Knowledge": that is the top bar's page; this item holds its settings (as Help names it)
    { id: 'knowledge', old: 'knowledge', label: 'Knowledge settings', note: 'accept all, auto-apply, allowed doc sites', kw: 'facts accept auto-apply doc sites context tokens' },
    { id: 'findings-tickets', label: 'Findings → tickets', note: 'findings that become tickets by themselves, and which recipe takes them', kw: 'auto-filing auto filing route routing owner repository autofile patterns findings tickets improve file ward finops alerts severity' },
  ] },
  { id: 'workspace', label: 'Workspace', intro: 'Your profiles (the one you are in first, with its settings), what was deleted and how dop looks for you.', items: [
    { id: 'profiles', old: 'profiles', label: 'Profiles', note: 'this one and its settings first; every other; export and import', kw: 'this profile workspace title default model policy export import copy archive template switch' },
    // Appearance is in the person's menu (owner 2026-12-29: no item twice): only the search finds it here
    // Recently deleted was only a link at the foot of the Settings start (owner 2026-12-29: an item of its own, beside Profiles)
    { id: 'deleted', old: 'deleted', label: 'Recently deleted', note: 'resources deleted here, each with its history; restore one', kw: 'deleted delete removed restore undo trash bin history version' },
    { id: 'appearance', old: 'appearance', label: 'Appearance', note: 'theme, background, chat, new versions: in your menu', kw: 'theme haze dusk day dark light system background space chat look update version release new', sheet: true, find: true },
  ] },
];
/** Where a page sits: by its old tab id ('tokens'), by "group/item", or nothing (the Settings start). */
function setAt(cur) {
  for (const g of SETTINGS) for (const it of g.items) if (cur && (it.old === cur || `${g.id}/${it.id}` === cur)) return { g, it };
  const g = SETTINGS.find((x) => x.id === cur);
  return g ? { g, it: null } : { g: null, it: null };
}
const setHref = (g, it) => (it && it.href ? it.href : `#settings/${g.id}${it ? `/${it.id}` : ''}`);
/** The tabs of Settings → Access → Rules & approvals (#settings/access/rules/<tab>): `kw` is what the sidebar search finds each by. */
const RULES_HOME = '#settings/access/rules';
const RULES_TABS = [
  { id: 'may-do', label: 'What dop may do', kw: 'autonomy mode dry-run assisted auto policy policies two-person tier w0 w1 alone' },
  { id: 'permissions', label: 'Permissions', kw: 'permissions roles rules approve may commands allow deny ask never starter clean-up cleanup expires unused ssh server' },
  { id: 'test', label: 'Test a command', kw: 'test try command would run host check permissions' },
  { id: 'chat', label: 'Chat', kw: 'chat creates issues ask rights sudo grant direct create ticket' },
];
const rulesHref = (tab) => `${RULES_HOME}/${tab}`;
/** The tab of an item the search words point at, when the item has tabs and one of them matches every word. */
const setTabHit = (it, q) => (it.tabs && q ? it.tabs().find((t) => q.split(/\s+/).filter(Boolean).every((w) => `${t.label} ${t.kw}`.toLowerCase().includes(w))) || null : null);
let sgq = '';
/**
 * What "+ Add" in the Settings head adds, per item (owner 2026-12-26: contextual, not one button for all): null where
 * nothing is added there; { href, label, hint } for the one thing a page adds; 'page' where the page puts its own
 * actions in the head (Servers & clusters: + Add server, + Add cluster, + Add cloud account; Operators: + Connect an
 * operator; Workers: Worker pool settings; Profiles: + New profile); an item not named here, a group and the Settings
 * start keep the generic #config/new. One add action a page (owner 2026-12-27: never two look-alike add buttons): a
 * page with its own add does not also get the generic one, and the add inside its list is not drawn again.
 */
const SET_ADD_ANY = { href: '#config/new', hint: 'Add a connection, task, skill, tickets, knowledge, model or rule' };
const SET_ADD = {
  'infrastructure/servers': 'page', 'infrastructure/operators': 'page', 'infrastructure/workers': 'page', 'workspace/profiles': 'page',
  'ai/agents': { href: '#config/new/Agent', label: '+ New agent', hint: 'A role and the problems it solves' },
  'infrastructure/health': null, 'infrastructure/hyperhands': null,
  'finance/spend': null, 'finance/budgets': null, 'access/rules': null, 'access/tokens': null, 'ai/models': null,
  // the menu audit (owner 2026-12-29): the generic chooser adds nothing these pages are about. People adds a person in
  // its own form; Knowledge settings and Findings → tickets are switches; Recently deleted restores, it adds nothing
  'access/people': null, 'ai/knowledge': null, 'ai/findings-tickets': null, 'workspace/deleted': null,
};
/**
 * The page head and the sidebar of Settings; shell puts the rest of the page beside the sidebar (settingsWrap). `own`:
 * the page's adds for the head. `quiet`: { n, meta } — a quiet count by the item's title and small chips or links beside
 * it (owner 2026-12-30: no intro sentence under a Settings title; live state is a chip, an explanation is in Help).
 */
function settingsTabs(cur, own, quiet) {
  const at = setAt(cur);
  const key = at.it ? `${at.g.id}/${at.it.id}` : '';
  const add = key in SET_ADD ? SET_ADD[key] : SET_ADD_ANY;
  const side = settingsSide(at);
  // an item's actions sit right of its own title (settingsWrap), not by "Settings" (owner 2026-12-27)
  if (at.it) {
    side._acts = add === 'page' ? [own || []].flat() : add ? [addLink(add.href, add.hint, add.label)] : [];
    side._key = key;
    side._n = quiet && quiet.n !== undefined && quiet.n !== null ? quiet.n : null;
    side._meta = quiet && quiet.meta ? [quiet.meta].flat(Infinity).filter(Boolean) : [];
    return [h('div', { class: 'phd' }, h('h1', {}, 'Settings')), side];
  }
  const head = add ? pageHead('Settings', add.href, add.hint) : h('div', { class: 'phd', 'data-head-adds': 'none' }, h('h1', {}, 'Settings'));
  return [head, side];
}
const addLink = (href, hint, label) => h('a', { class: 'btn pri', href, title: hint, 'data-add': href }, label || '+ Add');
/** A page's title with its "+ Add" button: the way to #config/new from the pages where things are added. */
function pageHead(title, href, hint) {
  return h('div', { class: 'phd' }, h('h1', {}, title), addLink(href, hint));
}
/** The sidebar: a search over the names and keywords, then the groups with their items. */
function settingsSide(at) {
  const match = (g, it, q) => q.split(/\s+/).filter(Boolean).every((w) => `${g.label} ${it.label} ${it.note} ${it.kw}${it.tabs ? it.tabs().map((t) => ` ${t.label} ${t.kw}`).join('') : ''}`.toLowerCase().includes(w));
  const link = (g, it) => {
    const on = at.it === it;
    const a = { class: `sg-i${on ? ' on' : ''}`, 'data-set-item': `${g.id}/${it.id}`, 'data-settings-tab': it.old || it.id, 'aria-current': on ? 'page' : null };
    return it.sheet ? h('button', { type: 'button', ...a, 'aria-haspopup': 'dialog', onclick: (e) => appearanceSheet(e.currentTarget) }, it.label, h('span', { class: 'sg-ext', 'aria-hidden': 'true' }, '↗'))
      : h('a', { href: setHref(g, it), ...a }, it.label, it.href && !it.href.startsWith('#settings/') ? h('span', { class: 'sg-ext', 'aria-hidden': 'true' }, '↗') : null);
  };
  const none = h('p', { class: 'sg-none', hidden: '', 'data-set-none': '' }, 'No setting matches.');
  // the Help sections that match the search, under the groups (links to #help/<section>; never list items, so the count of settings stays)
  const inHelp = h('div', { class: 'sg-help', hidden: '', 'data-set-help': '' });
  const list = h('div', { class: 'sg-list', role: 'navigation', 'aria-label': 'Settings groups' }, SETTINGS.map((g) => h('div', { class: 'sg-g', 'data-set-group': g.id },
    h('a', { class: `sg-gl${at.g === g && !at.it ? ' on' : ''}${at.g === g ? ' here' : ''}`, href: setHref(g), 'aria-current': at.g === g && !at.it ? 'page' : null }, g.label),
    h('ul', {}, g.items.map((it) => h('li', { 'data-set-li': `${g.id}/${it.id}` }, link(g, it)))))), none);
  const filter = (q) => {
    q = q.trim().toLowerCase();
    let any = false;
    for (const g of SETTINGS) {
      let n = 0;
      for (const it of g.items) {
        const ok = it.find ? !!q && match(g, it, q) : !q || match(g, it, q) || g.label.toLowerCase().startsWith(q); const li = list.querySelector(`[data-set-li="${g.id}/${it.id}"]`); li.hidden = !ok; if (ok) n++;
        // an item in tabs: the words of one tab lead straight to it (Enter too), its name beside the item's
        if (it.tabs && !it.sheet) {
          // words the item answers by itself open it as it is (its first tab); only a tab's own words pick that tab
          const own = q && q.split(/\s+/).filter(Boolean).every((w) => `${g.label} ${it.label} ${it.note} ${it.kw}`.toLowerCase().includes(w));
          const a = li.querySelector('a.sg-i'); const t = ok && !own ? setTabHit(it, q) : null;
          a.href = t ? `${setHref(g, it)}/${t.id}` : setHref(g, it);
          a.replaceChildren(it.label, ...(t ? [h('span', { class: 'sg-tab', 'data-set-tab-hit': t.id }, ` › ${t.label}`)] : []));
        }
      }
      list.querySelector(`[data-set-group=${g.id}]`).hidden = !n; any = any || n > 0;
    }
    none.hidden = any;
    const hits = q ? helpData().filter((x) => helpMatch(x, q)) : [];
    inHelp.hidden = !hits.length;
    inHelp.replaceChildren(...(hits.length ? [h('div', { class: 'sg-gl' }, 'In Help'), ...hits.map((x) => h('a', { class: 'sg-i', href: `#help/${x.id}`, 'data-set-help-hit': x.id }, x.group ? `${x.group} › ${x.title}` : x.title))] : []));
  };
  const q = h('input', { type: 'search', class: 'sg-q', placeholder: 'Search settings', 'aria-label': 'Search settings', 'data-settings-search': '', value: sgq, autocomplete: 'off', spellcheck: 'false' });
  q.addEventListener('input', () => { sgq = q.value; filter(sgq); });
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { const f = list.querySelector('li:not([hidden]) .sg-i'); if (f) { e.preventDefault(); sgq = ''; f.click(); } }
    else if (e.key === 'Escape' && q.value) { e.preventDefault(); e.stopPropagation(); q.value = sgq = ''; filter(''); }
  });
  filter(sgq);
  const side = h('aside', { class: 'sg-side', 'data-settings-side': '' }, q, list, inHelp);
  side._at = at;
  return side;
}
/** Settings pages: the sidebar on the left, the page on the right with its group and title over it. */
function settingsWrap(content) {
  const flat = [content].flat(Infinity);
  const i = flat.findIndex((n) => n instanceof Element && n.classList.contains('sg-side'));
  if (i < 0) return blocks(content);
  const side = flat[i]; const { g, it } = side._at;
  const head = g ? h('div', { class: 'sg-head' },
    h('div', { class: 'sg-crumb' }, h('a', { href: '#settings', class: 'sg-home', 'data-set-back': '' }, 'Settings ›'), it ? h('a', { href: setHref(g), 'data-set-crumb': g.id }, g.label) : null),
    h('div', { class: 'phd sg-trow', 'data-head-adds': (side._acts || []).length ? side._key : 'none' },
      h('div', { class: 'sg-title', role: 'heading', 'aria-level': '2', 'data-set-title': '' }, it ? it.label : g.label),
      it && side._n !== null && side._n !== undefined ? h('span', { class: 'sg-n', 'data-set-n': String(side._n), 'aria-label': `${side._n} in all` }, String(side._n)) : null,
      it && (side._meta || []).length ? h('div', { class: 'sg-meta', 'data-set-meta': '' }, side._meta) : null,
      (side._acts || []).length ? h('div', { class: 'row phd-adds sg-acts' }, side._acts) : null)) : null;
  return [...blocks(flat.slice(0, i)), h('div', { class: `sgx ${it ? 'item' : g ? 'group' : 'home'}`, 'data-set-page': it ? `${g.id}/${it.id}` : g ? g.id : '' }, side, h('div', { class: 'sg-main' }, head, blocks(flat.slice(i + 1))))];
}
// ---------------------------------------------------------------- Help (owner 2026-12-26): what each part of dop does
/**
 * #help[/<section>]: short user documentation, opened from the person's menu (Help) or with "?". The text is the
 * file help.json (one section a part of dop, in the menu's order); this only draws it. A left
 * contents list with a search (it hides the sections that do not match), each section with links to its pages.
 * Inline markup is drawn as nodes, never as HTML: **bold**, `code`, [text](#address).
 */
/*
 * help.json holds the text (one section a part of dop). Easy to edit: plain JSON. Each body line is a paragraph;
 * "- " starts a list item, "! " a safety line. Inline: **bold**, `code`, [text](#address). Every address in "links"
 * and in the text must be a page of the dashboard (ui.help.browser.test.ts opens each). The shell reads it with
 * the person's data at start (uiText), before the first page is drawn: Help and the Settings search use it.
 */
let helpCache = null;
function helpData() {
  if (helpCache) return helpCache;
  if (!('help.json' in uiText)) return [];
  try { helpCache = JSON.parse(uiText['help.json']).sections; } catch { helpCache = []; }
  return helpCache;
}
/** The plain text of a section (title, lines, link labels), lower case: what the searches look through. */
const helpText = (x) => `${x.group || ''} ${x.title} ${x.body.join(' ')} ${x.links.map((l) => l[0]).join(' ')}`.replace(/[*`]|\]\([^)]*\)|\[/g, '').toLowerCase();
const helpMatch = (x, q) => q.split(/\s+/).filter(Boolean).every((w) => helpText(x).includes(w));
// "?" opens Help from any page (Shift+/ on most keyboards): never while typing, over a dialog or with a modifier
addEventListener('keydown', (e) => {
  if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !me) return;
  if (document.querySelector('dialog[open]') || (e.target.closest && e.target.closest('input,textarea,select,.dd,[contenteditable],dialog')) || document.activeElement?.isContentEditable) return;
  e.preventDefault();
  if (!/^#help(\/|$)/.test(location.hash)) location.hash = '#help';
});
// "c" hides or shows the chat beside the Inbox and a job's page (where it is a column): never while typing, over a dialog or with a modifier
addEventListener('keydown', (e) => {
  if ((e.key !== 'c' && e.key !== 'C') || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || !me) return;
  if (document.querySelector('dialog[open]') || (e.target.closest && e.target.closest('input,textarea,select,.dd,[contenteditable],dialog')) || document.activeElement?.isContentEditable) return;
  const p = sideChat && sideChat.panel;
  if (!p || !p.el.isConnected || !p.fold) return;
  const btn = p.el.querySelector('[data-chatfold]'), rail = p.el.querySelector('[data-chatrail]');
  const folded = rail && getComputedStyle(rail).display !== 'none';
  if (!folded && !(btn && getComputedStyle(btn).display !== 'none')) return; // a drawer or the phone's sheet: nothing to fold
  e.preventDefault();
  p.fold(!folded);
});
// the chat full width (owner 2026-12-30): Shift+C from any page (where the page has no chat column, the Inbox's chat opens
// full width), `f` with the focus in the chat (not while typing), Esc back to the docked column. Never over a dialog or
// with Ctrl, Cmd or Alt; a phone's chat is a full-screen sheet already
addEventListener('keydown', (e) => {
  if (e.defaultPrevented || !me || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (document.querySelector('dialog[open]')) return;
  const t = e.target instanceof Element ? e.target : null;
  const typing = !!(t && t.closest('input,textarea,select,.dd,[contenteditable],dialog')) || !!document.activeElement?.isContentEditable;
  const p = sideChat && sideChat.panel;
  const wide = !!(p && p.canFull && p.canFull());
  if (e.key === 'Escape') {
    if (!chatFull() || !wide || (typing && !p.el.contains(t))) return;
    e.preventDefault();
    p.full(false);
    return;
  }
  if (typing) return;
  if (e.key === 'C' && e.shiftKey) {
    if (wide) { e.preventDefault(); p.full(!chatFull()); }
    else if (innerWidth > 1100) { e.preventDefault(); setChatFull(true); if (!/^#\/?inbox(\/|\?|$)/.test(location.hash)) location.hash = '#inbox'; }
    return;
  }
  if ((e.key === 'f' || e.key === 'F') && !e.shiftKey && wide && t && p.el.contains(t)) { e.preventDefault(); p.full(!chatFull()); }
});
/** Investigate (SPEC §7.3): a task still blocked before its plan takes the built-in fallback; one that ended gets a read-first follow-up task. */
function investigateButton(key, small = true) {
  const b = h('button', { type: 'button', class: `btn${small ? ' small' : ''}`, 'data-fail-investigate': key }, 'Investigate');
  b.addEventListener('click', () => act(b, async () => { const r = await api('POST', `/api/tasks/${encodeURIComponent(key)}/investigate`, {}); if (r && r.followUp) location.hash = `#task/${encodeURIComponent(r.followUp)}`; }, `${key}: investigating, read-only`));
  return b;
}
/** The last read of the failures list (the fix cards in the chat). */
let failuresSeen = null;
/** The fix card of one task, drawn where the chat names it: read from the failures list once it is there. */
function fixCardLater(key) {
  const slot = h('div', { class: 'fixslot', 'data-fix-slot': key });
  (async () => {
    const a = await api('GET', '/api/failures/inbox?days=30').catch(() => null);
    if (a) failuresSeen = a;
    const it = a && a.items.find((x) => x.task === key);
    const card = it && fixCard(it);
    if (card) slot.replaceWith(card); else slot.remove();
  })();
  return slot;
}
/** The words of a fix's state, and its pill colour. */
const FIX_STATE = { drafted: ['prepared', 'you'], applied: ['dop ran it again', 'run'], proposed: ['waits for approval', 'you'], approved: ['approved', 'ok'], dismissed: ['dismissed', ''],
  stopped: ['stopped: a person decides', 'bad'], suggested: ['suggestion', ''], failed: ['the attempt failed', 'bad'] };
const fixPill = (fx) => h('span', { class: `pill ${(FIX_STATE[fx.status] || [])[1] || ''}`, 'data-fix-state': fx.status }, (FIX_STATE[fx.status] || [fx.status])[0]);
/** One sentence of where a fix stands, as the task page and Why tasks fail say it ("dop re-ran it with base ref feature/x · running"). */
function fixStatusLine(fx, state, rerunState) {
  const how = fx.action === 'replan' ? (fx.inputs && Object.keys(fx.inputs).length ? `planned it again with ${Object.entries(fx.inputs).map(([k, v]) => `${k === 'ref' ? 'base ref' : k} ${v}`).join(', ')}` : 'planned it again with the notes added')
    : fx.action === 'retry' ? `retried ${fx.step ? `step ${fx.step}` : 'it'}` : 'ran it again';
  const who = fx.actor === 'dop-autofix' ? 'dop' : fx.actor;
  if ((fx.status === 'applied' || fx.status === 'approved') && fx.rerun) return `${who} ran it again as ${fx.rerun}${rerunState ? ` · ${rerunState === 'Done' ? 'done' : rerunState.toLowerCase()}` : ''}`;
  if (fx.status === 'applied') return `${who} ${how}${state && !['Failed', 'Blocked'].includes(state) ? ` · ${state === 'Done' ? 'done' : 'running'}` : ''}`;
  if (fx.status === 'approved') return `${who} approved the fix; it runs again${state && !['Failed', 'Blocked'].includes(state) ? ` · ${state === 'Done' ? 'done' : 'running'}` : ''}`;
  if (fx.status === 'proposed') return `dop proposed the change${fx.proposal ? ` #${fx.proposal}` : ''}: it waits for a person's approval`;
  if (fx.status === 'dismissed') return `dismissed by ${who}${fx.reason ? `: ${fx.reason}` : ''}`;
  return fx.reason ? `${(FIX_STATE[fx.status] || [fx.status])[0]}: ${fx.reason}` : (FIX_STATE[fx.status] || [fx.status])[0];
}
/**
 * The card of one fix (Needs you, Why tasks fail, the task page, the chat): what dop does or proposes, its state, the
 * drafted change as a diff, and the buttons a person has: Approve fix, Edit, Dismiss; Re-run with fix (and Investigate
 * when the same cause came back); Propose fix.
 */
function fixCard(item, o = {}) {
  const fx = item.fix, f = item.failure;
  if (!fx) return null;
  const btns = [];
  const send = (b, action, body, done) => act(b, async () => { await api('POST', `/api/failures/${encodeURIComponent(item.task)}/fix`, { action, ...body }); }, done);
  if (fx.status === 'proposed') {
    const ok = h('button', { class: 'btn pri small', 'data-fix-approve': item.task, title: 'Approve the proposed change; the task then runs again by itself' }, 'Approve fix');
    ok.addEventListener('click', () => send(ok, 'approve', {}, `fix of ${item.task} approved: it runs again`));
    btns.push(ok);
  }
  if (fx.config && fx.config.yaml && !['approved', 'dismissed'].includes(fx.status)) btns.push(h('a', { class: 'btn small', href: '#config/new', 'data-fix-edit': item.task, title: 'Open the drafted change in the editor: change it, then save it as your own proposal', onclick: () => { draftYaml = fx.config.yaml; } }, 'Edit'));
  if (fx.action === 'config' && fx.status === 'drafted') {
    const pr = h('button', { class: 'btn small', 'data-fix-propose': item.task, title: 'Propose the drafted change; a person approves it' }, 'Propose fix');
    pr.addEventListener('click', () => send(pr, 'propose', {}, `fix of ${item.task} proposed: it waits for approval`));
    btns.push(pr);
  }
  const can = item.state === 'Failed' || item.state === 'Blocked';
  // a suggestion for a person or a budget (answer the question, raise the budget) is theirs: no re-run button
  const theirs = fx.action === 'suggest' && f && ['human', 'budget', 'bug'].includes(f.category);
  // a cause the rules answer with Investigate (no playbook fitted, a question nobody answered, SPEC §7.3): a read-first
  // follow-up task instead of the same run again; the task page has it in its Fix line already
  const inv = f && f.fix && f.fix.action === 'investigate' && can && !['dismissed', 'approved', 'applied'].includes(fx.status);
  if (inv && o.investigate) btns.push(investigateButton(item.task));
  if (can && !inv && fx.action !== 'config' && !theirs && ['drafted', 'suggested', 'stopped', 'failed'].includes(fx.status)) {
    const re = h('button', { class: `btn small${fx.status === 'drafted' ? ' pri' : ''}`, 'data-fix-rerun': item.task, title: item.state === 'Failed' ? 'A failed task runs again as a new task, with the fix' : 'Run it again now, with the fix' }, 'Re-run with fix');
    re.addEventListener('click', () => send(re, 'rerun', {}, `${item.task} runs again with the fix`));
    btns.push(re);
    // the same cause came back after dop's attempt: a read-first look is the other way on (owner 2026-12-28)
    if (fx.status === 'stopped' && o.investigate) btns.push(investigateButton(item.task));
  }
  if (!['dismissed', 'approved'].includes(fx.status) && !(fx.status === 'applied' && !can)) {
    const no = h('button', { class: 'btn ghost small', 'data-fix-dismiss': item.task }, 'Dismiss');
    no.addEventListener('click', () => send(no, 'dismiss', {}, `fix of ${item.task} dismissed`));
    btns.push(no);
  }
  return h('div', { class: 'fixcard', 'data-fix': fx.action, 'data-fix-task': item.task, 'data-fix-status': fx.status },
    h('div', { class: 'hd' }, h('b', {}, fx.safe ? 'dop\'s fix' : fx.action === 'suggest' ? 'Suggestion' : 'Needs a person'), fx.status === 'suggested' ? null : fixPill(fx),
      fx.by === 'model' ? h('span', { class: 'muted small', title: 'One model call found it, within the daily autofix budget' }, 'found with a model call') : null,
      fx.backfill ? h('span', { class: 'muted small', title: 'It failed before dop fixed failures by itself: a draft, never run again alone' }, 'from before autofix') : null),
    h('p', { style: 'margin:4px 0', 'data-fix-text': '' }, fx.text),
    fx.status === 'suggested' && !fx.reason ? null : h('p', { class: 'muted small', style: 'margin:0 0 4px', 'data-fix-line': '' }, fixStatusLine(fx, item.state, item.rerunState)),
    fx.config && !o.brief ? h('details', { 'data-fix-diff': fx.config.kind }, h('summary', {}, `The change: ${fx.config.kind} ${fx.config.name}${fx.config.shared ? ' (shared)' : ''}`), diffView(fx.config.diff)) : null,
    btns.length ? h('div', { class: 'row', style: 'margin-top:6px' }, ...btns) : null);
}
// ---------------------------------------------------------------- Jobs → Why tasks fail (owner 2026-12-28)
/** #tasks/failures[/<key>]: the third view of Jobs (List, Timeline, Why tasks fail). */
const isWhyFail = (r) => r.view === 'tasks' && !!r.arg && (r.arg === 'failures' || r.arg.startsWith('failures/'));
/** Its period (?days=7|30|90, 30 by default), the task a deep link opens at, and the address it is drawn for (foldAt). */
function whyFailQ(arg, q) {
  const days = Number(new URLSearchParams((q || '').slice(1)).get('days'));
  return { days: [7, 30, 90].includes(days) ? days : 30, focus: arg.startsWith('failures/') ? arg.slice('failures/'.length) : undefined, drawnAt: `tasks/${arg}`, scope: whyFailScope(q), filt: whyFailFilt(q) };
}
/**
 * The cause filter of Why tasks fail (owner 2026-12-30): ?cause=tool,context shows only the failures of those causes
 * (several at once: either), ?open=1 only the open ones; in the address, so a reload or a link keeps it.
 */
function whyFailFilt(q) {
  const sp = new URLSearchParams((q || '').slice(1));
  const causes = (sp.get('cause') || '').split(',').map((x) => x.trim()).filter((x) => /^[a-z]+$/.test(x));
  return { causes: [...new Set(causes)], open: sp.get('open') === '1' };
}
const failCauseOf = (x) => (x.failure ? x.failure.category : x.fix && x.fix.category);
/** ?recipe=<playbook> or ?agent=<name>: the failures of one recipe or one agent, with their reasons (owner 2026-12-30). */
function whyFailScope(q) {
  const sp = new URLSearchParams((q || '').slice(1));
  const recipe = sp.get('recipe'), agent = sp.get('agent');
  return recipe !== null && recipe !== '' ? { recipe } : agent ? { agent } : null;
} // the Add form while the person picks: { intake, credential, picked, list } // the repository whose roles and owner are being changed // Edit was just pressed: its form is brought into view (a narrow table scrolled to its buttons) // Connect a repository, while open: { sources, lists, repo, folder, have, waiting, github }
/** The old tabs by their id: where each is now. */
const SET_OLD = Object.fromEntries(SETTINGS.flatMap((g) => g.items.filter((it) => it.old).map((it) => [it.old, `${g.id}/${it.id}`])));

/**
 * The look of dop for this person, in a small sheet from the person's menu (and from Settings → Workspace → Appearance):
 * theme, background, chat, new versions. Kept on the server when it keeps preferences (dopPrefs), else in this browser.
 */
const AP_HASH = '#settings/workspace/appearance';
/**
 * The Settings start's background animation (owner 2026-12-30: "something about memory and AI", instead of the item
 * boxes): Appearance → Animation, kept in this browser (localStorage dop-settings-anim). graph | recall | settle | off;
 * MBG_DEFAULT is the one a person gets before choosing. The drawing is a part of the page (memory-bg.js, UI_PARTS membg),
 * loaded only when the Settings start opens with an animation on; it stops itself on every other page.
 */
const MBG_KEY = 'dop-settings-anim';
const MBG_DEFAULT = 'graph';
const MBG_LOOKS = [['graph', 'Graph', 'the Settings start: facts drift, links form and fade between near ones, now and then a recall runs along a few'],
  ['recall', 'Recall', 'the Settings start: a field of memory cells; a slow wave of light crosses it and a query lights a short path'],
  ['settle', 'Settle', 'the Settings start: new facts drift in and settle into a slow-turning lattice; now and then one fades'],
  ['off', 'Off', 'no animation on the Settings start']];
function mbgChoice() {
  let v = null;
  try { v = localStorage.getItem(MBG_KEY); } catch { /* private mode */ }
  return MBG_LOOKS.some((x) => x[0] === v) ? v : MBG_DEFAULT;
}
/** Shows the chosen look behind the Settings start, or takes it away (another page, Off): the part loads only when needed. */
async function memBgShow() {
  const home = !!document.querySelector('.sgx.home'), v = home ? mbgChoice() : 'off';
  if (v === 'off' && !uiLoaded.has('memory-bg.js')) return;
  await uiNeed('membg'); memBgMount(v);
}
function appearanceSheet(from, at = location.hash) {
  const was = document.querySelector('[data-appearance-sheet]');
  if (was) { if (!was.open) was.showModal(); return was; }
  const sp = window.dopSpace;
  const rows = [
    { id: 'theme', label: 'Theme', cur: themeNow(), opts: THEMES, set: (v) => { setTheme(v); toast(`Theme: ${(THEMES.find((t) => t[0] === v) || [])[1].toLowerCase()}`); }, attr: 'data-theme-choice' },
    { id: 'bg', label: 'Background', cur: sp ? sp.get() : 'plain', opts: [['plain', 'Plain', 'one flat colour (the default)'], ['space', 'Space', 'a quiet night sky behind the pages; still with reduced motion']],
      set: (v) => { if (sp) sp.set(v); toast(`Background: ${v}`); }, attr: 'data-bg-choice' },
    { id: 'anim', label: 'Animation', cur: mbgChoice(), opts: MBG_LOOKS,
      set: (v) => { try { localStorage.setItem(MBG_KEY, v); } catch { /* this page only */ } memBgShow().catch(() => null); toast(`Animation: ${(MBG_LOOKS.find((x) => x[0] === v) || [])[1].toLowerCase()}`); }, attr: 'data-anim-choice' },
    { id: 'chat', label: 'Chat', cur: localStorage.getItem('dop-chat') === 'drawer' ? 'drawer' : 'side', opts: [['side', 'Beside', 'its own column next to the Inbox and a task; a drawer on narrow screens'], ['drawer', 'Drawer', 'hidden until you press Chat at the bottom right; the page keeps the whole width']],
      set: (v) => { localStorage.setItem('dop-chat', v); document.documentElement.dataset.chatpos = v; toast(`Chat: ${v === 'side' ? 'beside the page' : 'drawer'}`); }, attr: 'data-chat-choice' },
    { id: 'updates', label: 'New versions', cur: updateNoticeOn() ? 'on' : 'off', opts: [['on', 'Tell me', 'a quiet line above the page when a new dop is out (the server asks at most once a day)'], ['off', 'Off', 'no line, and the dashboard does not ask']],
      set: (v) => { localStorage.setItem('dop-update-notice', v === 'on' ? '1' : '0'); toast(v === 'on' ? 'New versions: a line when one is out' : 'New versions: off'); loadRelease().catch(() => null); }, attr: 'data-update-choice' },
  ].filter(Boolean);
  const row = (r) => {
    const note = h('div', { class: 'ap-note', 'data-apn': r.id }, (r.opts.find((o) => o[0] === r.cur) || r.opts[0])[2]);
    return h('div', { class: 'ap-row', 'data-ap-row': r.id },
      h('div', { class: 'ap-l', id: `ap-${r.id}` }, r.label),
      h('div', { class: r.opts.length > 4 ? 'ap-seg ap-grid' : 'ap-seg', role: 'radiogroup', 'aria-labelledby': `ap-${r.id}` }, r.opts.map(([v, label, n]) => h('label', { title: n },
        h('input', { type: 'radio', name: `ap-${r.id}`, value: v, checked: r.cur === v, [r.attr]: v || 'default', onchange: () => { note.textContent = n; r.set(v); } }), h('span', {}, label)))),
      note);
  };
  const shut = h('button', { type: 'button', class: 'btn ghost small', 'aria-label': 'Close', 'data-appearance-close': '' }, 'Done');
  const d = h('dialog', { class: 'killdlg apsheet', 'data-appearance-sheet': '', 'data-at': at, 'aria-labelledby': 'apttl' },
    h('div', { class: 'ap-hd' }, h('h2', { id: 'apttl' }, 'Appearance'), shut),
    h('p', { class: 'ap-where', 'data-prefs-where': dopPrefs.on ? 'server' : 'browser' }, dopPrefs.on ? 'Kept for you on this server: the same in every browser and in the terminal app.' : 'Kept in this browser only.'),
    rows.map(row));
  shut.addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  // closed: its own address (#settings/workspace/appearance) goes back to the Settings start; elsewhere the page stays as it is
  d.addEventListener('close', () => { d.remove(); if (location.hash === AP_HASH) location.replace('#settings'); if (from && from.isConnected) from.focus(); });
  document.body.append(d);
  d.showModal();
  return d;
}


/** Connections → All sign-ins → Checks: every credential check in one table (on Health & build until 2026-12-26). */
const SYS_CHECKS = '#connections/audit/checks';

// ---------------------------------------------------------------- sources (SPEC §11.0): where the data comes from, and whether it flows
/** The state of a feed, its pill class and its words; the order is the order of the page (what needs a look first). */
const FEED_STATE = { failing: ['bad', 'failing'], silent: ['you', 'silent'], flowing: ['ok', 'flowing'], paused: ['', 'paused'], never: ['', 'never on'] };
const FEED_ORDER = Object.keys(FEED_STATE);
let feedFilter = localStorage.getItem('dop-feed-filter') || 'all';
/**
 * A segmented bar that filters (SPEC §11.0): one button per part with something in it, sized by its count; the count in
 * its title, aria text and a tip on hover and focus. With a part picked the others fade and a chip names the filter;
 * the chip or the same part again shows all. `help` adds a "?" whose tip explains the colours.
 */
function segBar({ label, group, attrs, cur, segAttr, parts, onPick, help, after }) {
  const total = parts.reduce((a, p) => a + p.n, 0);
  const picked = parts.find((p) => p.k === cur);
  const seg = (p) => {
    const text = `${p.n} ${p.words}`;
    const on = cur === p.k;
    return h('button', { class: `sseg ${p.cls}${on ? ' on' : ''}${picked && !on ? ' dim' : ''}`, style: `flex-grow:${p.n}`, [segAttr]: p.k, 'data-n': String(p.n), 'aria-pressed': String(on),
      'aria-label': `${text}. ${on ? 'Show all' : 'Show only these'}`, title: text, onclick: () => onPick(p.k) }, h('span', { class: 'tip', 'aria-hidden': 'true' }, text));
  };
  return h('div', { class: 'sbar', role: 'group', 'aria-label': group, ...attrs },
    h('span', { class: 'sbl' }, label),
    total ? h('span', { class: 'strk' }, parts.filter((p) => p.n).map(seg)) : h('span', { class: 'muted' }, 'none yet'),
    picked ? h('button', { class: 'fchip', [segAttr]: 'all', 'aria-label': `Showing ${picked.words} only. Show all`, onclick: () => onPick(picked.k) }, `${picked.words} only`, h('span', { 'aria-hidden': 'true' }, '×')) : null,
    help ? h('span', { class: 'qhelp', tabindex: '0', role: 'note', 'aria-label': help.text, 'data-bar-help': '' }, '?', h('span', { class: 'tip', 'aria-hidden': 'true' }, help.kids)) : null,
    after || null);
}
let addSourceOpen = false;
/** The poller that reads an intake (also a Slack intake) or a source. */
const feedPoller = (pl, kind, name) => (pl && pl.components.find((x) => (kind === 'Source' ? x.id === `source:${name}` : /^(intake|slack):/.test(x.id) && x.id.endsWith(`:${name}`)))) || null;
/**
 * A feed's state from its switch (`o`, /api/settings/operators), its poller (`c`, /api/pollers) and its resource (`r`):
 * failing (the last look failed, or the resource needs a fix), silent (on, but nothing heard: no look yet, a pushed
 * source that has not heard from its sender, a last good look older than three intervals), flowing, paused (off after it
 * ran), never on.
 */
function feedState(o, c, r) {
  if (!o || (r && r.status === 'Invalid')) return 'failing';
  if (!o.enabled) return c && c.last ? 'paused' : 'never';
  if (c && c.last && !c.last.ok) return 'failing';
  // switched on, but its poller does not run (no connection yet, a fallback): nothing comes in
  if (!c || !c.on || !c.last || c.warn) return 'silent';
  if (c.everyMs && Date.now() - c.last.at > Math.max(3 * c.everyMs, 15 * 60e3)) return 'silent';
  return 'flowing';
}
/** Counts of the feeds by state, for the Inbox strip, the menu and Setup; asked again at most every 30 s (`fresh`: now). */
let srcSum = null;
async function sourcesSummary(fresh) {
  if (!fresh && srcSum && Date.now() - srcSum.at < 30e3) return srcSum.v;
  const [s, pl] = await Promise.all([api('GET', '/api/settings/operators'), api('GET', '/api/pollers?range=24h').catch((e) => { if (e.message === 'sign in') throw e; return null; })]);
  const v = Object.fromEntries(FEED_ORDER.map((k) => [k, 0]));
  // every feed for the Inbox's right column: its state, its last 24 hours, its last look; the failing ones by name
  v.feeds = s.operators.map((o) => { const c = feedPoller(pl, o.kind, o.name); const st = feedState(o, c); v[st]++;
    return { kind: o.kind, name: o.name, type: o.type, state: st, series: c && pl && pl.history ? pl.history.components[c.id] || null : null, last: c && c.last ? c.last.at : null }; })
    .sort((a, b) => FEED_ORDER.indexOf(a.state) - FEED_ORDER.indexOf(b.state) || a.name.localeCompare(b.name));
  v.names = { failing: v.feeds.filter((f) => f.state === 'failing').map((f) => f.name) };
  // the pollers' work today: plain code that reads every feed and waits on every check, never a model call ($0)
  if (pl && pl.components) {
    const comps = pl.components.filter((c) => c.today && c.today.runs > 0).map((c) => ({ id: c.id, name: c.name, runs: c.today.runs, read: c.today.read, byCode: c.today.byCode, byModel: c.today.byModel }))
      .sort((a, b) => b.runs - a.runs);
    v.pollers = { comps, runs: comps.reduce((a, c) => a + c.runs, 0), read: comps.reduce((a, c) => a + c.read, 0), byCode: comps.reduce((a, c) => a + c.byCode, 0), byModel: comps.reduce((a, c) => a + c.byModel, 0), saved: (pl.total && pl.total.saved) || 0, hours: pl.history && pl.history.total ? pl.history.total.runs : null };
  }
  v.all = s.operators.length;
  srcSum = { at: Date.now(), v };
  return v;
}
/** How the tiles are grouped: none, kind or cluster as picked in this browser; unpicked, by kind past OPS_MANY. */
let opsGroupBy = ['none', 'kind', 'cluster'].includes(localStorage.getItem('dop-ops-group')) ? localStorage.getItem('dop-ops-group') : '';
let opsOpen = null; // the operator whose drawer is open (kept across live redraws)
let opsDrawEl = null;
let opsBack = null;
// Esc closes an operator's details also when the focus is outside them (a toast's Undo, the page behind): it is not
// modal; a field being typed in, an open dialog or a panel that took the key first keeps it
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || !opsDrawEl || !opsDrawEl.classList.contains('open') || opsDrawEl.contains(e.target)) return;
  if (e.target.closest && e.target.closest('input,textarea,select,.dd,dialog,[role=dialog]')) return;
  e.preventDefault(); opsClose();
});
function opsClose() {
  opsOpen = null;
  if (opsDrawEl) { opsDrawEl.classList.remove('open'); opsDrawEl.inert = true; }
  for (const t of document.querySelectorAll('[data-op-tile]')) { t.classList.remove('cur'); const b = t.querySelector('[data-op-open]'); if (b) b.setAttribute('aria-expanded', 'false'); }
  document.body.classList.remove('opd-on');
  if (opsArg()) history.replaceState(history.state, '', OPS_HOME);
  const back = opsBack && document.querySelector(`[data-op-open="${CSS.escape(opsBack)}"]`);
  if (back) back.focus({ preventScroll: true });
}
/** Shows the tip of a chart over the point `x` (0..1 of its width) with `kids`; no kids hides it. */
function vtipAt(tip, x, kids) {
  if (!kids) { tip.classList.remove('on'); return; }
  tip.replaceChildren(...[kids].flat());
  tip.style.left = `${(x * 100).toFixed(1)}%`;
  tip.style.translate = x < 0.18 ? '0 0' : x > 0.82 ? '-100% 0' : '-50% 0';
  tip.classList.add('on');
}
/**
 * A sparkline with its exact numbers: the pointer or the arrow keys (it takes the focus) move a guide and a dot over
 * the points, the tip says the point; `limit` draws a dashed line (a budget); `onPick` makes a click or Enter open.
 */
function spk(values, o = {}) {
  const n = values.length, W = 100, H = 30;
  const top = Math.max(o.limit || 0, ...values) || 1;
  const X = (i) => (n === 1 ? W : (i / (n - 1)) * W), Y = (v) => H - 2 - (v / top) * (H - 6);
  const pts = values.map((v, i) => `${X(i).toFixed(2)} ${Y(v).toFixed(2)}`);
  const gd = sv('line', { class: 'gd', x1: 0, x2: 0, y1: 0, y2: H });
  const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'spk', role: 'img', 'aria-label': o.label || '', tabindex: '0', 'data-spk': o.key || '', ...(o.color ? { style: `--c:${o.color}` } : {}) },
    sv('path', { class: 'ar', d: `M0 ${H}L${pts.join('L')}L${W} ${H}Z` }),
    o.limit ? sv('line', { class: 'lim', x1: 0, x2: W, y1: Y(o.limit), y2: Y(o.limit) }) : null,
    sv('path', { class: 'ln', d: `M${pts.join('L')}` }), gd);
  const dot = (cls, i) => h('span', { class: `vdot ${cls}`, 'aria-hidden': 'true', style: `left:${X(i)}%;top:${((Y(values[i]) / H) * 100).toFixed(1)}%${o.color ? `;--c:${o.color}` : ''}` });
  const end = dot('end', n - 1);
  const cur = dot('cur', n - 1); cur.hidden = true;
  const tip = h('span', { class: 'vtip', 'aria-hidden': 'true', 'data-spk-tip': '' });
  let at = -1;
  const show = (i) => {
    at = i;
    svg.classList.toggle('hov', i >= 0);
    cur.hidden = i < 0;
    if (i < 0) { vtipAt(tip, 0, null); return; }
    gd.setAttribute('x1', X(i)); gd.setAttribute('x2', X(i));
    cur.style.left = `${X(i)}%`; cur.style.top = `${((Y(values[i]) / H) * 100).toFixed(1)}%`;
    svg.dataset.at = String(i);
    vtipAt(tip, X(i) / W, o.tip ? o.tip(i) : String(values[i]));
  };
  svg.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(); show(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / Math.max(1, r.width)) * (n - 1))))); });
  svg.addEventListener('pointerleave', () => { if (document.activeElement !== svg) show(-1); });
  svg.addEventListener('focus', () => show(at >= 0 ? at : n - 1));
  svg.addEventListener('blur', () => show(-1));
  svg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const base = at < 0 ? n - 1 : at;
      show(e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : Math.max(0, Math.min(n - 1, base + (e.key === 'ArrowLeft' ? -1 : 1))));
    } else if (e.key === 'Escape') show(-1);
    else if (e.key === 'Enter' && o.onPick) o.onPick(at < 0 ? n - 1 : at);
  });
  if (o.onPick) { svg.style.cursor = 'pointer'; svg.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); o.onPick(at < 0 ? n - 1 : at); }); }
  return h('span', { class: 'vwrap spkw' }, svg, end, cur, tip);
}

// ---------------------------------------------------------------- Connections (owner 2026-12-28: «всё сильно перепутано»)
/**
 * One section for every external system dop works with, in two tabs (owner 2026-12-30, prototype A): Connected, one
 * row per system, problems first (its sign-ins, what dop takes from it, its tools for agents, its repositories; open
 * in place, connect.js draws it), with its view Every sign-in (audit), and Add: Suggested from this machine, then every
 * system as a card (the Connect form). The Pollers page is a detail of Connected. Every older address lands there.
 */
const CN_ADD = '#connections/add';
/** The Connect a system flow's system of a provider or a sign-in kind (connect-system.ts SYSTEMS). */
const CN_SYS = { datadog: 'datadog', monitoring: 'prometheus', github: 'github', 'github-app': 'github', git: 'gitlab', gitlab: 'gitlab', bitbucket: 'bitbucket', gitea: 'gitea', kubernetes: 'kubernetes', ssh: 'ssh', aws: 'aws', jira: 'jira', linear: 'linear', slack: 'slack', alertmanager: 'alertmanager', prometheus: 'prometheus' };
/** The providers whose system takes a new token in its own step 1 (connect-system.ts SYSTEMS with a credential template). */
const CN_TOKEN_SYS = { github: 'github', git: 'gitlab', bitbucket: 'bitbucket', gitea: 'gitea', ssh: 'ssh', jira: 'jira', linear: 'linear', slack: 'slack', alertmanager: 'alertmanager', datadog: 'datadog' };
/** Where a provider's sign-in is entered (as connectHref in connect-system.ts): its system's step 1, else its own form. */
const connectHref = (provider, name) => (!provider ? '#connections/add' : CN_TOKEN_SYS[provider] && !name ? `#connections/add/${CN_TOKEN_SYS[provider]}?token=${encodeURIComponent(provider)}`
  : `#connections/add/other/${encodeURIComponent(provider)}${name ? `/${encodeURIComponent(name)}` : ''}`);
/** A query with more parts (`more`: name → value; an empty value drops it), as `?…` or ''. */
function qWith(q, more) {
  const qs = new URLSearchParams((q || '').replace(/^\?/, ''));
  for (const [k, v] of Object.entries(more)) { if (v === null || v === undefined || v === '') qs.delete(k); else qs.set(k, v); }
  return qs.toString() ? `?${qs}` : '';
}
/** Where an old Sources address is now. */
function sourcesMoved(arg, q) {
  const qs = new URLSearchParams((q || '').replace(/^\?/, ''));
  const view = qs.get('view');
  qs.delete('view');
  const keep = qs.toString() ? `?${qs}` : '';
  if (arg === 'discover') return `${CN_ADD}${keep}`;
  if (/^(systems|connections)$/.test(arg || '')) return view === 'checks' ? SYS_CHECKS : view === 'list' ? '#connections/audit/stored' : `#connections${keep}`;
  return `#connections${qWith(keep, { f: 'reads' })}`;
} // the fields while the person edits, kept across the live redraws of the page
let ftWhereOpen = false; // "Where tickets go" opened by the person: kept across the live redraws, folded on a new visit
addEventListener('hashchange', () => { if (location.hash !== FT_HOME) ftWhereOpen = false; });

// ---------------------------------------------------------------- settings: the Setup tab
/** Groups of the Setup tab a person opened or closed; kept across the live redraws of the page. */
/** Flip cards turned to their details side by hand: kept for this person (dop-flip, the server's "flipped"). */
const flipState = (() => { try { const o = JSON.parse(localStorage.getItem('dop-flip') || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } })();
const setupFold = (() => { try { const o = JSON.parse(localStorage.getItem('dop-folds') || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; } })();
/**
 * A move to another tab of the page on screen (a tab click, ← →, Back, Forward, a link to a tab): shown in place, no
 * draw, so typed text, open forms and the scroll of each panel stay. True when the address was such a move.
 */
function tabsMove() {
  const box = document.querySelector('[data-page-tabbox]');
  if (!box || !box._tabOf) return false;
  const tab = box._tabOf(location.hash);
  if (tab === null) return false;
  box._show(tab);
  handsOn.follow();
  nav.drawn();
  return true;
} // { name, b64, age } of the file picked for import, kept while the page redraws

// ---------------------------------------------------------------- settings: connections
const BRAND = { aws: ['AWS', '#c26a00'], azure: ['Az', '#0067b8'], gcloud: ['GC', '#2f6fe0'], jira: ['Ji', '#1d5fd1'], linear: ['Li', '#5e6ad2'], slack: ['Sl', '#611f69'], github: ['GH', '#24292f'], 'github-app': ['GA', '#24292f'], bitbucket: ['BB', '#0c5bd1'], git: ['git', '#c8391f'], gitea: ['Gi', '#4f7a1f'], claude: ['Cl', '#b3552f'], jenkins: ['Je', '#b5312b'] }; // "+ New token" stays open across the live redraws of the page

/**
 * Settings → Knowledge → Allowed doc sites (SPEC §5.6.13): the sites fetch_doc may read for a task's agent, through core.
 * The list lives in the Policy: a change is a proposal a second person approves. The starter list is only offered.
 */
async function docSitesSection() {
  const d = await api('GET', '/api/knowledge/doc-sites').catch(() => null);
  if (!d) return null;
  const on = new Set(d.sites);
  const boxes = d.starter.map((x) => { const b = h('input', { type: 'checkbox', 'data-ds-starter': x, ...(on.has(x) ? { checked: true } : {}) }); return [b, h('label', {}, b, ` ${x}`)]; });
  const own = h('textarea', { rows: 2, 'data-ds-own': '', 'aria-label': 'Other doc sites, one a line', placeholder: 'Other sites, one a line: a host, or a host with a path (docs.example.com/guide)' }, d.sites.filter((x) => !d.starter.includes(x)).join('\n'));
  const send = h('button', { class: 'btn pri', 'data-ds-propose': '' }, 'Propose this list');
  send.addEventListener('click', () => act(send, async () => {
    const sites = [...boxes.filter(([b]) => b.checked).map(([b]) => b.getAttribute('data-ds-starter')), ...own.value.split('\n').map((x) => x.trim()).filter(Boolean)];
    const r = await api('POST', '/api/knowledge/doc-sites', { sites });
    toast(r.status === 'proposed' ? `proposed as #${r.id}: a second person approves it (Needs you)` : 'saved');
  }));
  return h('section', { class: 'docsites', 'data-doc-sites': String(d.sites.length) },
    h('h2', { 'data-tone': 'indigo' }, 'Allowed doc sites'),
    // the limits are live settings (chips); what fetch_doc is, is in Help → AI (owner 2026-12-30)
    h('div', { class: 'row sec-meta', 'data-ds-limits': '' }, h('span', { class: 'pill' }, `${d.limits.fetchCalls} pages a task`), h('span', { class: 'pill' }, `up to ${d.limits.fetchChars} characters a page`)),
    h('div', { 'data-ds-now': '' }, h('b', {}, 'In force: '), d.sites.length ? d.sites.map((x, i) => [i ? ', ' : '', h('code', {}, x)]) : h('span', { class: 'muted' }, 'none: fetch_doc is not offered to agents')),
    d.pending.length ? h('p', { class: 'muted', 'data-ds-pending': d.pending.map((x) => x.id).join(',') }, d.pending.map((x) => `Policy change #${x.id} by ${x.by} waits: ${x.why}`).join(' · '), ' ', h('a', { href: '#inbox/config' }, 'Open')) : null,
    h('fieldset', {}, h('legend', {}, 'Starter list (proposed, not on until approved)'), h('div', { class: 'ds-list' }, boxes.map((x) => x[1]))),
    own, h('div', { class: 'row' }, send, h('span', { class: 'muted small' }, `Also in force: ${d.limits.searchCalls} knowledge searches and ${d.limits.askCalls} questions to people a task.`)));
}
window.docSitesSection = docSitesSection;
/**
 * Devices & sessions is a part of People (owner 2026-12-29: devices belong to people): #settings/access/people?devices
 * lists every terminal, ?devices=<person> only that person's (their "N sessions" link). The old #settings/access/devices
 * lands here with its query.
 */
const DEVICES_HOME = '#settings/access/people?devices'; // { name, link, expires }: the invite link just made, shown once on this page // rows whose Change is open, kept across the live redraws // the address the Devices section was last scrolled to

/** #invite/<token>: the page a new person opens, without signing in. It shows their sign-in key once; the link is then gone. */
async function showInvite(token) {
  stopEvents();
  const box = h('div', { 'data-invite': '' }, h('p', { class: 'sub' }, 'Open this once: it shows your sign-in key, and then the link stops working.'),
    h('button', { class: 'btn pri', 'data-invite-open': '' }, 'Show my sign-in key'));
  box.querySelector('[data-invite-open]').addEventListener('click', async () => {
    let r;
    try {
      const res = await fetch(`${BASE}/api/invite`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
      r = await res.json().catch(() => ({}));
      if (!res.ok) { box.replaceChildren(h('div', { class: 'err', 'data-invite-error': '' }, gatewayDown(res.status, r) ? DOWN_TEXT : r.error || 'This link does not work.')); return; }
    } catch { box.replaceChildren(h('div', { class: 'err' }, DOWN_TEXT)); return; }
    history.replaceState(null, '', location.pathname);
    const qr = window.dopQr ? window.dopQr(r.uri) : null;
    if (qr) { qr.setAttribute('width', '220'); qr.setAttribute('height', '220'); qr.dataset.inviteQr = ''; }
    box.replaceChildren(
      h('p', {}, `Hello ${r.name}. Scan this with your authenticator app (or open the link on your phone), then sign in with the name `, h('b', {}, r.name), ' and the 6-digit code.'),
      qr ? h('div', { style: 'margin:10px 0' }, qr) : null,
      h('p', {}, h('a', { href: r.uri, 'data-invite-uri': '' }, 'Open in the authenticator app')),
      h('p', { class: 'muted small' }, 'Or type the key: ', h('code', { 'data-invite-secret': '' }, r.secret.replace(/(.{4})/g, '$1 ').trim())),
      h('p', { class: 'muted small' }, 'This page will not show it again. Keep it only in your authenticator app.'),
      h('button', { class: 'btn pri', onclick: () => showLogin('code') }, 'Go to sign in'));
  });
  $app.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'lmark' }, h('i', { 'aria-hidden': 'true' }), 'dop', h('small', {}, 'DOP Operator')), h('h1', {}, 'You are invited'), box));
}
let draftYaml = null;

// ---------------------------------------------------------------- settings: the resource editor
const KIND_ORDER = ['Workspace', 'Policy', 'ModelConfig', 'ModelProvider', 'Credential', 'ToolServer', 'Agent', 'Playbook', 'Intake', 'Source'];
const cfgHref = (r) => `#config/${r.kind}/${encodeURIComponent(r.name)}${r.workspace ? '' : '/shared'}`; // the editor: { res, yaml, doc, tab, check, shared, kind }
const fpCmd = (type) => `ssh-keygen -lf /etc/ssh/ssh_host_${({ 'ssh-ed25519': 'ed25519', 'ssh-rsa': 'rsa' })[type] || 'ecdsa'}_key.pub`;

/** Changed lines with three lines of context; the rest folds into "…". */
function diffView(diff) {
  const near = diff.map((_, i) => diff.slice(Math.max(0, i - 3), i + 4).some((l) => l.op !== ' '));
  const out = [];
  diff.forEach((l, i) => {
    if (near[i]) out.push(h('span', { class: l.op === '+' ? 'add' : l.op === '-' ? 'del' : '' }, `${l.op} ${l.text}\n`));
    else if (i === 0 || near[i - 1]) out.push(h('span', { class: 'muted' }, '  …\n'));
  });
  return h('pre', { class: 'diff' }, out);
}

// ---------------------------------------------------------------- live updates
let es = null;
let evOpen = false;
let pending = null;
/**
 * Redraws that follow the audit, spaced out (owner 2026-12-30 "slow spots": live writes a row every few seconds, and
 * each one read every list of the page again): the first after a quiet while comes in 300 ms as before, the next no
 * sooner than LIVE_GAP after the last one began, longer for a page that takes long to draw (4× its last draw, at most
 * 10 s). Events meanwhile fold into that one redraw.
 */
const LIVE_GAP = 1500;
let liveAt = 0, liveMs = 0, livePending = false;
const liveWait = () => Math.max(300, liveAt + Math.min(10e3, Math.max(LIVE_GAP, 4 * liveMs)) - Date.now());
async function liveRedraw() {
  const t0 = Date.now();
  liveAt = t0;
  try { await refresh(true); } finally { liveMs = Date.now() - t0; }
}
let typing = () => false;
let held = () => false;
/**
 * The stream is the page's way to stay live, and it must not die quietly (owner 2026-12-29, «Inbox data doesn't update
 * in real time»): a browser gives an EventSource up for good once a reconnect gets an answer that is not 200 (the
 * proxy's 502 while core restarts after a deploy, a sign-in that ran out), and a connection a proxy dropped without a
 * word sends nothing again. So: core says `alive` every 15 s; no word for 45 s, or the stream closed, opens it anew
 * (2 s, then up to 30 s apart); while it is down the open page is read again every 5 s (only while the tab is shown);
 * a change while the tab is hidden, or while the person's hands held the page, is drawn as soon as it can be (shown
 * again: at once).
 */
const LIVE = { pollMs: 5000, staleMs: 45_000, retryMs: [2000, 4000, 8000, 15_000, 30_000] };
let evSeen = 0, evTries = 0, evAgain = 0, liveMissed = false, livePolled = 0, liveTimer = null;
/** The pages that are read again while the stream is down: the Inbox (and its jobs) and a task's page. */
const livePolls = () => ['inbox', 'task', 'tasks'].includes(route().view);
function liveTick() {
  if (!me || document.hidden) return;
  const now = Date.now();
  // the stream closed for good, or silent past its heartbeat: open it again, a little later each time
  if ((!es || es.readyState === 2 || (evOpen && now - evSeen > LIVE.staleMs)) && now >= evAgain) {
    evAgain = now + LIVE.retryMs[Math.min(evTries++, LIVE.retryMs.length - 1)];
    startEvents();
  }
  if (now - livePolled < LIVE.pollMs) return;
  if (!(liveMissed || (!evOpen && livePolls()))) return;
  if (held()) { liveMissed = true; return; }
  livePolled = now; liveMissed = false;
  refresh(true);
}
function liveStart() {
  clearInterval(liveTimer);
  liveTimer = setInterval(liveTick, 1000);
}
// hidden: nothing is drawn (the stream marks what it missed); shown again: drawn at once, the stream opened if it closed
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !me) return;
  if (!es || es.readyState === 2) { evTries = 0; evAgain = 0; }
  if (liveMissed || !evOpen) { livePolled = 0; liveTick(); }
});
function startEvents() {
  stopEvents();
  es = new EventSource(`${BASE}/api/events`);
  evSeen = Date.now();
  const mark = (on) => { evOpen = on; const d = document.getElementById('livedot'); const t = document.getElementById('livetxt'); if (d) d.classList.toggle('on', on); if (t) t.textContent = on ? 'live' : 'offline'; const l = d && d.closest('.live'); if (l) l.title = on ? 'live' : 'offline'; };
  // opened again after a drop: what changed meanwhile is read once (the stream starts at the newest row)
  es.onopen = () => { const back = evTries > 0; evTries = 0; evSeen = Date.now(); mark(true); if (back) liveMissed = true; if (screenNow) screenNow.pull(); if (termNow) termNow.pull(); serverBack(); }; // lines written while the stream was down
  es.addEventListener('alive', () => { evSeen = Date.now(); });
  // a work item's log got lines: its open Terminal reads them, its row in Jobs shows the newest (no redraw of the page)
  es.addEventListener('worklog', (e) => {
    let d;
    try { d = JSON.parse(e.data); } catch { return; }
    if (termNow && termNow.item === d.item && d.seq > termNow.cursor) termNow.pull();
    if (!d.last) return;
    jobLogLast.set(d.item, d.last);
    for (const r of document.querySelectorAll(`[data-job-log="${d.item}"]`)) { r.hidden = false; r.textContent = logLineText(d.last); r.title = `${hms(d.last.at)} ${d.last.text}`; }
  });
  // a worker's screen: a session got new lines; the open screen reads them
  es.addEventListener('screen', (e) => { try { const d = JSON.parse(e.data); if (screenNow && screenNow.key === d.task && d.seq > screenNow.cursor) screenNow.pull(); } catch { /* skipped */ } });
  // the server names its build on every connect: after a deploy the page offers a reload (never reloads by itself: a draft may be open)
  es.addEventListener('hello', (e) => {
    let b = '';
    try { b = JSON.parse(e.data).build || ''; } catch { /* no build: nothing to compare */ }
    const mine = (document.querySelector('meta[name=dop-build]') || {}).content || '';
    if (b && mine && !mine.startsWith('%') && b !== mine) newVersion();
  });
  // closed for good (readyState 2): liveTick opens it again; a drop the browser retries by itself stays as it is
  es.onerror = () => { mark(false); if (es && es.readyState === 2 && !evTries) evTries = 1; };
  // nothing is redrawn under the person's hands: the editor, an open ticket draft, a field with text not sent yet;
  // everything else follows the audit (their own action redraws the page when it is done)
  // the chat beside the Inbox or a task is not a reason to hold: it is kept as it is when the page redraws
  // a checkbox or a radio is not text (its value is "on" whatever its state); findings picked for Mute/Ticket each hold the page
  // ticks, choices, folds, the focus and scroll positions move over to the new page (handsOn), so they hold nothing;
  // text typed and not sent still holds: pages keep state beside their fields (a form's plan, Fill all's progress, an
  // AI suggestion on its way) that a new page would start again; a picked file cannot be moved over; a mouse button
  // or a finger down holds until it is up (then the page is drawn)
  // compared with the text the page drew it with (`_r0`, handsOn): a field the page fills from its own state (the Jobs
  // search, drawn with its words) is no typing; the Inbox's search never holds (its words are the page's state, inboxQ,
  // drawn again with its focus): typed words there froze the whole Inbox
  typing = () => [...document.querySelectorAll('main input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([data-isearch-q]), main textarea')].some((e) => e.value !== ('_r0' in e ? e._r0 : e.defaultValue) && !e.closest('[data-chatpanel]') && !e.closest('[data-screen]') && !e.closest('[data-term]'));
  held = () => handsOn.down || route().view === 'config' || !!document.querySelector('[data-mute-form], [data-unsaved], [data-draft], .dd-pop, .isfull, [data-reject-why], dialog[open], [data-infra-panel]:not([hidden]), [data-connection-remove-panel]:not([hidden])') || typing();
  handsOn.release = () => { clearTimeout(pending); livePending = false; pending = setTimeout(() => { if (!held()) refresh(true); }, 300); };
  // asked again when the timer fires: the person may have started in between
  // one stream for everything: the chat (beside the Inbox or a task, the drawer on Patterns) redraws what it shows, the page its items
  es.addEventListener('audit', (e) => {
    evSeen = Date.now();
    const view = route().view;
    let kind = '';
    try { kind = JSON.parse(e.data).kind || ''; } catch { /* redraw as for any event */ }
    // the knowledge desk changed (a fact proposed, learned, decided): the menu's count is read again with the redraw
    if (/^(knowledge|ask)\./.test(kind)) kcStale();
    // an SQL change was proposed, decided or ran: its card in the chat follows (and the Inbox below)
    // a monitoring read changes nothing on a page; its answer is shown where it was asked
    if (kind === 'monitoring.query') return;
    // a shipped log line is drawn by its own event (worklog); its sampled audit row redraws nothing
    try { if (kind === 'mcp.call' && ['work_log', 'work_messages'].includes(JSON.parse(e.data).data.tool)) return; } catch { /* redraw as for any event */ }
    if (kind.startsWith('db.')) { if (chatDraw) chatDraw(); if (drawerChat) drawerChat.draw(); }
    if (kind.startsWith('chat.')) {
      if (chatDraw) chatDraw();
      if (drawerChat) drawerChat.draw();
      // a proposed change is a new approval (and a line in its task's activity); an answer marks its Inbox item
      if (!(kind === 'chat.proposed' || kind === 'chat.from' || (view === 'inbox' && kind === 'chat.answered'))) return;
    }
    // a hidden tab draws nothing (shown again, it is drawn once); held: drawn by liveTick as soon as the hands are off
    if (document.hidden) { liveMissed = true; return; }
    if (held()) { if (handsOn.down) handsOn.owed = true; else liveMissed = true; return; }
    // one redraw on its way takes every event before it (a timer set again per event would wait as long as they come)
    if (pending && livePending) return;
    clearTimeout(pending); livePending = true;
    pending = setTimeout(() => { livePending = false; if (handsOn.down) handsOn.owed = true; else if (!held()) liveRedraw(); else liveMissed = true; }, liveWait());
  });
}
/** A small gauge: the dashboard button in the rail (the word is in its title and aria-label). */
function dashIcon() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16'); svg.setAttribute('width', '14'); svg.setAttribute('height', '14'); svg.setAttribute('aria-hidden', 'true');
  for (const [tag, a] of [['rect', { x: 1.5, y: 1.5, width: 13, height: 13, rx: 2.5 }], ['path', { d: 'M4.5 11V8.5M8 11V5M11.5 11V7' }]]) {
    const e = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
    e.setAttribute('fill', 'none'); e.setAttribute('stroke', 'currentColor'); e.setAttribute('stroke-width', '1.6'); e.setAttribute('stroke-linecap', 'round');
    svg.append(e);
  }
  return svg;
}
function newVersion() {
  if (document.getElementById('newver')) return;
  const bar = h('div', { id: 'newver', class: 'newver', role: 'status', 'data-new-version': '' },
    h('span', {}, 'A new version of dop is out.'),
    h('button', { class: 'btn pri', onclick: () => location.reload() }, 'Reload'),
    h('button', { class: 'btn', onclick: () => bar.remove() }, 'Later'));
  document.body.append(bar);
}
function stopEvents() { if (es) es.close(); es = null; evOpen = false; }

// `live`: redrawn by itself, so it gives way when the person began to type while the data was on its way
let live = false;
// the address of the person's last draw (the Inbox opens #inbox/tasks expanded only when the person comes to it)
let pageAt = null;
// Pages load in parallel when a person clicks fast: one started earlier may finish later and draw the old page over
// the new one. Each refresh has a number; one that finishes after a newer one has finished draws the current page again.
let refreshSeq = 0, refreshDone = 0, refreshStale = false;
let forPerson = 0, forPersonAt = 0, liveOwed = false;
async function refresh(byItself, since) {
  // a redraw by itself waits while a page drawn for the person is on its way (a click, an address, an action): `live`
  // is one flag for every draw in flight, so it would make that draw a live one, which gives way to typed text on the
  // page being left and skips what only a person's draw does (Fleet → Operators/<name> opening its drawer); it runs
  // right after, with what changed meanwhile (a draw that hangs for 15 s holds nothing back)
  if (byItself === true && forPerson && Date.now() - forPersonAt < 15_000) { liveOwed = true; return; }
  // drawn for the person (not by itself): what they type from now on (from the start of their action, `since`) is kept
  if (byItself !== true) { handsOn.since = since ?? Date.now(); forPerson++; forPersonAt = Date.now(); }
  const seq = ++refreshSeq;
  const at = location.hash;
  try { await drawPage(byItself); } finally {
    if (!me) pageAt = null; // the sign-in form is no page the person came from
    // a tab switch drawn from copies that are not fresh: read again in the background, a live redraw a moment later
    if (tabOwed && byItself !== true) { tabOwed = false; setTimeout(() => refresh(true), 250); }
    if (byItself !== true && !--forPerson && liveOwed) { liveOwed = false; queueMicrotask(() => refresh(true)); }
    // an older page drawn over the newer one: the page on screen is wrong, so it is drawn again even while held
    // (only the same page drawn by itself again is drawn again by itself: it gives way to the person's hands as it did)
    const again = byItself === true && at === location.hash;
    // a page drawn later by a click (not by a refresh) is no live redraw
    if (seq === refreshSeq) live = false;
    if (seq < refreshDone) queueMicrotask(() => refresh(again, handsOn.since));
    else {
      refreshDone = seq;
      // an older one that ended while a newer one was still loading may have drawn over what the newer one had drawn
      // already (the Sources page over the Inbox): the newest draws once more when it ends
      if (seq < refreshSeq) refreshStale = true;
      else if (refreshStale) { refreshStale = false; queueMicrotask(() => refresh(again, handsOn.since)); }
    }
  }
}
async function drawPage(byItself) {
  live = byItself === true;
  const from = live ? null : pageAt;
  if (!live) pageAt = location.hash;
  // a filter picked elsewhere holds for the #inbox/tasks it opens, not for a later one (jobsSplitWith)
  if (location.hash !== '#inbox/tasks') jobsSplitOnce = false;
  const { view, arg, q } = route();
  // Inbox → Jobs is Inbox → Tasks (owner 2026-12-30): an old #inbox/jobs[/<id>[/context]][?…] address (a bookmark, a
  // link in a message) lands on the same place under #inbox/tasks, its query kept; taken before any wait
  if (view === 'inbox' && /^jobs(\/|$)/.test(arg || '')) { location.replace(location.hash.replace(/^#\/?inbox\/jobs(?=\/|\?|$)/, '#inbox/tasks')); return; }
  if (view === 'invite' && arg) { showInvite(arg); return; }
  // Fleet is folded into Settings → Infrastructure and the Status tab (owner 2026-12-26); the operators' old Sources
  // addresses land there too. Taken before any wait, so an address that moved on meanwhile is not sent back here
  if (view === 'fleet' || (view === 'sources' && /^operators(\/|$)/.test(arg || ''))) { location.replace(fleetMoved(arg, q)); return; }
  // the Chat page is gone: an old #chat/<id> link opens that conversation beside the Inbox; taken before any wait, so
  // an Inbox redraw already on its way cannot make the chat column first and leave the link unread
  // #chat alone is the full-width chat (a bookmark, the start page): on in this browser, the Inbox under it
  if (view === 'chat') { if (!arg) { setChatFull(true); chatSheetOnce = true; } chatWant = arg && /^[0-9a-f-]{36}$/.test(arg) ? arg : null; inboxSel = null; location.replace('#inbox'); return; }
  // the chat beside the page is kept while the same page redraws (the Inbox, one task), made anew for another
  const ck = view === 'inbox' || isWhyFail({ view, arg }) ? 'inbox' : view === 'task' && arg ? `task:${arg}` : null;
  if (sideChat && sideChat.key !== ck) { sideChat = null; chatDraw = null; }
  if (ck !== 'inbox') inboxSel = null; // the Inbox opens again with the list of conversations
  // the details of an operator (Fleet → Operators) belong to that page: another page closes them
  if (opsArg({ view, arg }) === null && opsOpen) { opsOpen = null; if (opsDrawEl) { opsDrawEl.classList.remove('open'); opsDrawEl.inert = true; } document.body.classList.remove('opd-on'); }
  // Back/Forward: what the page kept beside its address comes back (the open conversation, the chip and search of Servers & clusters)
  if (!byItself && nav.returning() && view === 'inbox' && !inboxSel && nav.kept('inboxSel')) inboxSel = nav.kept('inboxSel');
  if (!byItself && nav.returning() && view === 'settings' && Array.isArray(nav.kept('infra'))) [infraKind, infraFind] = nav.kept('infra');
  if (drawerChat && !((view === 'inbox' && /^findings(\/|$)/.test(arg || '')) || (view === 'knowledge' && /^node:/.test(drawerChat.ctx || '')))) { drawerChat.el.remove(); drawerChat = null; document.body.classList.remove('kchat-on'); }
  // the screen of a worker is kept while its page redraws (its stream, scroll and search stay), closed on another page
  const scrKey = view === 'task' ? arg : view === 'settings' && arg && arg.startsWith('infrastructure/workers/') ? arg.slice('infrastructure/workers/'.length) : view === 'inbox' && arg && arg.startsWith('tasks/') ? arg.slice('tasks/'.length).replace(/\/context$/, '') : null;
  if (screenNow && screenNow.key !== scrKey) { screenNow.close(); screenNow = null; }
  const termKey = view === 'inbox' && arg && /^tasks\/work-\d+$/.test(arg) ? Number(arg.slice('tasks/work-'.length)) : null;
  if (termNow && termNow.item !== termKey) { termNow.close(); termNow = null; }
  // the production bell (every page): /api/prod answers from the server's last check, at most 30 s old
  // the counts of Needs you take the Production row in, so the page waits for it (core answers from its last check)
  // the same page drawn again keeps its height until the new one is in: the person's scroll stays (handsOn.pin)
  const unpin = handsOn.pin($app);
  // the bell's copy is at most 30 s old (prodTimer): a page drawn with one younger than that reads it beside the page,
  // not before it (every page and live redraw waited for this read first); loadProd(true) draws the page again when
  // the bell turned red or back
  if (me) { if (!prodNow || Date.now() - prodAt >= 30e3) await loadProd().catch(() => null); else loadProd(true).catch(() => null); }
  try {
    if (view === 'inbox') { await uiNeed('inbox'); await viewInbox(arg, byItself === true, from); }
    // the Canvas is gone (owner 2026-12-29): an old #canvas address opens the Inbox
    else if (view === 'canvas') location.replace('#inbox');
    // Jobs → Why tasks fail (owner 2026-12-28): #tasks/failures[/<key>][?days=7|30|90], drawn as the Inbox's Jobs tab
    else if (isWhyFail({ view, arg })) { await uiNeed('inbox'); await viewInbox('tasks', byItself === true, from, { whyFail: whyFailQ(arg, q) }); }
    else if (view === 'tasks') { jobsSplitWith('all'); location.replace('#inbox/tasks'); } // Day and Tasks are filters of Jobs now; old links still land
    else if (view === 'day') { jobsSplitWith('today'); location.replace('#inbox/tasks'); }
    else if (view === 'sources' && arg === 'jobs') location.replace('#inbox/tasks');
    // Sources is part of Connections (owner 2026-12-28): every old address lands on its place there
    else if (view === 'sources') location.replace(sourcesMoved(arg, q));
    else if (view === 'connections') { await uiNeed('connections'); await viewConnections(arg, q); }
    else if (view === 'task' && arg) { await uiNeed('task'); await viewTask(arg); if (!byItself && !nav.restoring()) { taskStepJump(q); taskAnswerJump(q); } }
    else if (view === 'health') location.replace('#settings/infrastructure/health');
    // the Chat page is gone: its conversations are beside the Inbox; old links open them there
    else if (view === 'chat') { if (!arg) { setChatFull(true); chatSheetOnce = true; } chatWant = arg && /^[0-9a-f-]{36}$/.test(arg) ? arg : null; inboxSel = null; location.replace('#inbox'); }
    // Improve became Knowledge → Patterns (2026-12-20), then Fleet → Findings, now Inbox → Findings (owner 2026-12-26); old links, also #improve/<finding> in filed tickets, land there
    else if (view === 'improve') location.replace(`${FD_HOME}${arg ? `/${encodeURIComponent(arg)}` : ''}${q}`);
    else if (view === 'knowledge') { await uiNeed('knowledge'); await viewKnowledge(arg); }
    // the Fleet section is gone (owner 2026-12-26): every old address lands on its new place, its query kept
    else if (view === 'op' && arg) { await uiNeed('op'); await viewOp(arg); }
    else if (view === 'usage') location.replace('#settings/finance/spend');   // old addresses lead to the Settings items
    else if (view === 'device') { await uiNeed('device'); await viewDevice(arg); }
    // the Pollers pages live in Settings; the old #pollers links still work
    else if (view === 'pollers') location.replace(pollerHref(arg));
    // Settings in six groups (owner 2026-12-22); every older #settings/<tab> address lands on its item
    else if (view === 'settings') { await uiNeed('settings'); await viewSettingsAt(arg, q); }
    else if (view === 'services') location.replace('#connections');
    // the old "Connect a service" form is part of Connect a system (owner 2026-12-29): its addresses land there
    else if (view === 'connection' && (arg === 'new' || (arg || '').startsWith('new/'))) { const [, pid, wanted] = arg.split('/'); location.replace(connectHref(pid, wanted)); }
    else if (view === 'connection' && arg) { await uiNeed('connections'); await viewConnection(arg); }
    // Connect a system is the Add tab of Connections (owner 2026-12-30): #connect[/<system>…] lands there, its query kept
    else if (view === 'connect') location.replace(`${CN_ADD}${arg ? `/${arg.split('/').map(encodeURIComponent).join('/')}` : ''}${q}`);
    // the Hyperhands service and MCP are Settings items now
    else if (view === 'hyperhands') location.replace('#settings/infrastructure/hyperhands');
    else if (view === 'mcp') location.replace('#settings/access/tokens/mcp');
    else if (view === 'config' && arg) { await uiNeed('config'); await viewConfig(arg); }
    else if (view === 'help') { await uiNeed('help'); viewHelp(arg); if (byItself !== true && !nav.restoring()) helpJump(arg); }
    else { location.hash = '#inbox'; }
  } catch (e) { if (e.message !== 'sign in') shell([h('div', { class: 'kill' }, e.message)]); } finally { unpin(); }
  // the menu's numbers (Knowledge to review, the failing feeds on Sources) are read after the page, never before it:
  // the page draws with the last ones, its own lists first in core's line, and the badges are painted in place when
  // they come (owner 2026-12-26: pages opened slowly, each first waited for five knowledge lists). Sources and the
  // Inbox read the feeds themselves.
  Promise.all([view !== 'knowledge' ? loadKnowledgeCount() : null, !(view === 'connections' && /^reads(\/|$)/.test(arg || '')) && view !== 'inbox' ? sourcesSummary().catch(() => null) : null]).then(paintMenuCounts, () => null);
}

/**
 * #task/<key>?step=<id>: the session opens at that step (a fact's evidence links to the step it came from). The screen
 * fills in as its history streams, so the line is looked for a few seconds; Follow is turned off to stay there.
 */
function taskStepJump(q) {
  const step = new URLSearchParams((q || '').slice(1)).get('step');
  if (!step) return;
  const at = location.hash, until = Date.now() + 5000;
  const look = () => {
    if (location.hash !== at) return;
    const ln = document.querySelector(`[data-screen-log] .ln.step.start[data-step="${CSS.escape(step)}"]`) || document.querySelector(`[data-screen-log] [data-step="${CSS.escape(step)}"]`);
    if (!ln) { if (Date.now() < until) setTimeout(look, 150); return; }
    const scr = ln.closest('[data-screen-log]');
    const fol = scr.parentElement.querySelector('[data-screen-follow][aria-pressed="true"]');
    if (fol) fol.click();
    scr.scrollTop += ln.getBoundingClientRect().top - scr.getBoundingClientRect().top - 4;
    ln.classList.add('navhit'); ln.setAttribute('data-step-jump', step);
    scr.closest('[data-screen]').scrollIntoView({ block: 'start' });
  };
  look();
}
/**
 * #task/<key>?answer=<draft>: "Open in task" on the chat's answer card. The page's answer box is filled with the newest
 * draft already; this brings it into view and puts the cursor there (the chat column is opened for a Clarifying task).
 */
function taskAnswerJump(q) {
  const id = new URLSearchParams((q || '').slice(1)).get('answer');
  if (!id) return;
  const at = location.hash, until = Date.now() + 4000;
  const look = () => {
    if (location.hash !== at) return;
    const m = document.querySelector(`[data-answer-filled="${CSS.escape(id)}"]`) || document.querySelector('[data-answer-filled]');
    if (!m) { if (Date.now() < until) setTimeout(look, 150); return; }
    const box = m.closest('[data-question], [data-asked]');
    if (box && box.matches('[data-asked]') && sideChat && sideChat.panel) sideChat.panel.reveal();
    (box || m).scrollIntoView({ block: 'center' });
    const ta = box && box.querySelector('textarea');
    if (ta) ta.focus({ preventScroll: true });
    if (box) box.classList.add('navhit');
  };
  look();
}
async function start() {
  // an invite link opens without signing in: the new person has no way to sign in yet
  const inv = /^#invite\/([A-Za-z0-9_-]{20,100})$/.exec(location.hash);
  if (inv) { showInvite(inv[1]); return; }
  // the parts of the page this address opens come down beside the sign-in check, not after it
  uiNeed(UI_AREA[route().view]).catch(() => null);
  const helpIn = uiData('help.json').catch(() => null);
  try { me = await api('GET', '/api/me'); } catch { return; }
  // the person's choices, the Inbox's count (another page first) and the profiles at once, not one after another
  await Promise.all([dopPrefs.sync(), helpIn,
    route().view !== 'inbox' ? api('GET', '/api/inbox').then((ib) => { killed = ib.killed; inboxCount = needOf(ib); needFirst = needsOf(ib)[0] || null; }, () => { /* shown by the view */ }) : null,
    loadProfiles()]);
  startEvents();
  liveStart();
  prodTimer();
  refresh();
  // after the page: the line about a new dop never holds it up
  setTimeout(() => { loadRelease().catch(() => null); }, 0);
  // the other parts of the page, asked for ahead once the browser has nothing else to do
  uiPrefetchIdle();
  clearInterval(profT);
  profT = setInterval(loadProfiles, 60e3);
}
let profT;
async function loadProfiles() { try { const r = await fetch(`${BASE}/api/profiles`, { credentials: 'same-origin' }); if (r.ok) profiles = await r.json(); } catch { /* the bar shows this profile only */ } }
// what the Inbox and Servers & clusters hold beside their address, kept with the history entry the person leaves
nav.provide((hash) => { const v = hash.replace(/^#\/?/, '').split(/[/?]/)[0] || 'inbox'; return v === 'inbox' ? { inboxSel } : v === 'settings' && /^#\/?settings\/infrastructure\/servers/.test(hash) ? { infra: [infraKind, infraFind] } : null; });
addEventListener('hashchange', (e) => { if (!tabsMove()) refresh(e); });
// another page: the Appearance sheet closes (it stays while its own address is the page)
addEventListener('hashchange', () => { const d = document.querySelector('[data-appearance-sheet]'); if (d && d.dataset.at !== location.hash && location.hash !== AP_HASH) d.close(); });
start();
