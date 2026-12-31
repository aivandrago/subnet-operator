// dop · the task page's one timeline (owner 2026-12-30, step 5 of the Jira/Slack plan): everything that happened on a
// task, from every place, in order: the ticket and its comments (edits and deletions too), the Slack thread, files of
// both, dop's steps, approvals, questions and answers, changes of state, messages sent and the findings that joined.
// Read from GET /api/tasks/<key>/timeline (core's task-timeline.ts) a page at a time; the order (oldest or newest
// first) is remembered in this browser; the chips filter by source and kind, in one line in the style of Connections.
// The description of the ticket stays on top; the messages waiting under To send and the Reply box are where the next
// message goes (the end in oldest-first order, the top in newest-first). Live: the page's own redraw (SSE, coalesced)
// reads it again with as many items as are shown.
// Uses the page's helpers (h, api, toast, failed, rich, whenText, ago, many, outboxCard, replyBox, ticketMedia,
// targetTag, BASE).
(() => {
  'use strict';
  const PAGE = 50;
  const MAX = 500;
  const ORDER_KEY = 'dop-timeline-order';
  const SOURCES = [['jira', 'Jira'], ['slack', 'Slack'], ['gitea', 'Gitea'], ['linear', 'Linear'], ['github', 'GitHub'], ['dop', 'dop'], ['person', 'People']];
  const KINDS = [['comment', 'Comments'], ['message', 'Messages'], ['file', 'Files'], ['step', 'Steps'], ['approval', 'Approvals'], ['question', 'Questions'], ['status', 'Status'], ['sent', 'Sent'], ['alert', 'Alerts'], ['ticket', 'Ticket']];
  const SRC_NAME = Object.fromEntries(SOURCES);
  /** Items shown as a message (a card); the rest are one line of what dop or a person did. */
  const CARD = new Set(['ticket', 'comment', 'message', 'sent', 'file']);
  const css = `
.tl-bar{display:flex;align-items:center;gap:var(--sp-btn,8px) 12px;margin:0 0 12px;min-width:0}
.tl-chips{display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto;scrollbar-width:none;flex:1 1 auto;min-width:0;padding:1px 0}
.tl-chips::-webkit-scrollbar{display:none}
.tl-chips .chip{flex:none;white-space:nowrap;font:inherit;font-size:12.5px}
.tl-chips .tl-sep{flex:none;width:1px;align-self:stretch;margin:2px 2px;background:var(--line)}
.tl-chips .cn-cn{margin-left:3px;color:var(--ink2);font-variant-numeric:tabular-nums}.tl-chips .chip.on .cn-cn{color:inherit}
.tl-ord{flex:none;display:inline-flex;gap:2px;padding:2px;border:1px solid var(--line2, var(--line));border-radius:8px;background:var(--sunk)}
.tl-ord button{border:0;background:none;padding:3px 10px;border-radius:6px;font:inherit;font-size:12.5px;color:var(--ink2);cursor:pointer;white-space:nowrap}
.tl-ord button[aria-pressed=true]{background:var(--panel);color:var(--ink);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.tl-list{list-style:none;margin:0;padding:0;position:relative}
.tl-list::before{content:'';position:absolute;left:31px;top:6px;bottom:6px;width:1px;background:var(--line)}
.tl-i{display:grid;grid-template-columns:64px minmax(0,1fr);gap:10px;padding:5px 0;position:relative}
.tl-src{justify-self:center;align-self:start;margin-top:2px;position:relative;z-index:1;font-size:11px;font-weight:600;line-height:1;padding:4px 7px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--ink2);white-space:nowrap;max-width:64px;overflow:hidden;text-overflow:ellipsis}
.tl-src[data-src=jira]{color:var(--blk-indigo-t);border-color:var(--blk-indigo)}
.tl-src[data-src=slack]{color:var(--blk-teal-t);border-color:var(--blk-teal)}
.tl-src[data-src=gitea]{color:var(--blk-green-t);border-color:var(--blk-green)}
.tl-src[data-src=dop]{color:var(--ink);border-color:var(--line2, var(--line));background:var(--sunk)}
.tl-src[data-src=person]{color:var(--blk-amber-t, var(--ink2));border-color:var(--blk-amber, var(--line))}
.tl-b{min-width:0}
.tl-h{font-size:13px;color:var(--ink2);line-height:1.45;overflow-wrap:anywhere}
.tl-h b{color:var(--ink);font-weight:600}
.tl-h time{color:var(--mute);font-size:12px;white-space:nowrap}
.tl-h .pill{font-size:11px;padding:1px 7px;margin-left:4px}
.tl-line{font-size:13px;color:var(--ink2);white-space:pre-wrap;overflow-wrap:anywhere;margin-top:2px}
.tl-card{margin:4px 0 2px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--panel);overflow-wrap:anywhere;min-width:0}
.tl-card.sent{border-left:3px solid var(--blk-slate-t, var(--line2))}
.tl-card .txt{white-space:pre-wrap}
.tl-card.gone{opacity:.65}.tl-card.gone .txt,.tl-card.gone .tk-md{text-decoration:line-through}
.tl-i[data-tl-kind=step] .tl-h,.tl-i[data-tl-kind=status] .tl-h,.tl-i[data-tl-kind=alert] .tl-h{font-size:12.5px}
.tl-ws{display:none}
.tl-more{display:flex;justify-content:center;margin:6px 0}
.tl-end{margin:12px 0 4px}
.tl-end>h3{font-size:14px;margin:0 0 8px}
.tl-empty{color:var(--mute);font-size:13px;padding:8px 0}
@media (max-width:640px){.tl-i{grid-template-columns:48px minmax(0,1fr);gap:8px}.tl-list::before{left:23px}.tl-src{max-width:48px;padding:3px 5px;font-size:10.5px}.tl-ord button{padding:3px 7px}.tl-wl{display:none}.tl-ws{display:inline}}
`;
  let styled = false;
  const style = () => { if (styled) return; styled = true; document.head.append(h('style', { 'data-timeline-css': '' }, css)); };
  /** What the person picked, for the task on screen: filters and how far back it shows (kept through live redraws). */
  const S = { key: null, src: [], kind: [], limit: PAGE };
  const order = () => { try { return localStorage.getItem(ORDER_KEY) === 'desc' ? 'desc' : 'asc'; } catch { return 'asc'; } };
  const setOrder = (o) => { try { localStorage.setItem(ORDER_KEY, o); } catch { /* private window: this page only */ } };
  const forTask = (key) => { if (S.key !== key) Object.assign(S, { key, src: [], kind: [], limit: PAGE }); };
  /** The address of the timeline as the person left it (the task page reads it with the task). */
  function query(key, o = {}) {
    forTask(key);
    const p = new URLSearchParams({ order: order(), limit: String(o.limit || Math.min(MAX, S.limit)) });
    if (o.before) p.set('before', o.before);
    if (S.src.length) p.set('source', S.src.join(','));
    if (S.kind.length) p.set('kind', S.kind.join(','));
    return `/api/tasks/${encodeURIComponent(key)}/timeline?${p}`;
  }
  const load = (key, o) => api('GET', query(key, o));
  const sizeOf = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const isPic = (f) => /^image\/(png|jpeg|gif|webp)$/i.test(f.mime || '');
  function fileEl(v, it) {
    const f = it.file;
    const src = `${BASE}/api/tasks/${encodeURIComponent(v.task.key)}/attachments/${encodeURIComponent(f.id)}`;
    const slack = it.source === 'slack';
    const where = slack ? (f.link ? { href: f.link, label: 'open it in Slack' } : null) : v.ticket && v.ticket.url ? { href: v.ticket.url, label: 'open it in the ticket' } : null;
    const ext = (w) => h('a', { href: w.href, target: '_blank', rel: 'noopener noreferrer' }, w.label);
    return h('div', { class: 'tl-card', 'data-ticket-attachment': f.id, 'data-file-source': it.source, 'data-tl-file': it.source, ...(f.deleted ? { 'data-file-deleted': '' } : {}) },
      h('ul', { class: 'tk-files' }, h('li', {},
        f.stored && isPic(f) ? h('a', { href: src, target: '_blank', rel: 'noopener', class: 'tk-thumb' }, h('img', { src, alt: f.name, loading: 'lazy' })) : null,
        f.stored ? h('a', { href: src, download: f.name }, f.name) : f.deleted ? h('s', { class: 'muted' }, f.name) : h('span', {}, f.name),
        f.size ? h('span', { class: 'muted small' }, ` · ${sizeOf(f.size)}`) : null,
        f.deleted ? h('span', { class: 'muted small', 'data-file-gone': '' }, f.why || 'deleted')
          : !f.stored ? h('span', { class: 'muted small', 'data-ticket-skipped': '' }, `not kept: ${(f.why || 'not read yet').replace(/: open it in (the ticket|Slack)$/, '')}`, where ? [' · ', ext(where)] : null) : null,
        slack && f.stored && where ? h('span', { class: 'muted small' }, ' · ', ext({ href: where.href, label: 'in Slack' })) : null,
        f.text !== undefined && !f.deleted ? h('pre', { class: 'tk-text', 'data-file-text': f.id }, f.text) : null)));
  }
  function body(v, it, media) {
    if (it.kind === 'file' && it.file) return fileEl(v, it);
    if (it.kind === 'comment' && it.title === 'deleted a comment') return it.text ? h('div', { class: 'tl-card gone' }, h('div', { class: 'txt' }, it.text)) : null;
    if (it.kind === 'comment') {
      return h('div', { class: `tl-card tk-md${it.deleted ? ' gone' : ''}`, 'data-comment': it.comment || '', ...(it.markdown !== undefined ? { 'data-comment-rich': '' } : {}) },
        it.markdown !== undefined ? rich(it.markdown, { links: true, media }) : h('div', { class: 'txt' }, it.text || ''));
    }
    if (it.kind === 'sent') {
      return h('div', { class: `tl-card sent${it.discarded ? ' gone' : ''}`, 'data-outbox-done': it.outbox },
        h('div', { class: 'hd' }, it.to ? targetTag({ target: it.to }) : null, it.where ? h('span', { class: 'muted small' }, ` ${it.where}`) : null,
          h('span', { class: `pill ${it.discarded ? '' : it.failed ? 'bad' : 'ok'}`, style: 'margin-left:6px', ...(it.as ? { 'data-sent-as': it.as } : {}) }, it.discarded ? `discarded by ${it.who}` : it.failed ? 'not sent' : `sent by ${it.who === 'dop' ? 'itself' : it.who}${it.as === 'person' ? ` as ${it.account || 'themselves'}` : it.as === 'dop' ? ' as dop' : ''}`),
          // sent as dop because the person has no sign-in of their own there: the way to one (owner 2026-12-30)
          it.connect ? h('a', { class: 'small', href: '#connections/mine', style: 'margin-left:6px', 'data-sent-connect': it.connect }, `connect your ${it.connect === 'jira' ? 'Jira' : 'Slack'} to send as you`) : null),
        it.text ? h('div', { class: 'txt', style: 'margin-top:6px' }, it.text) : null,
        it.failed ? h('div', { class: 'muted small' }, it.failed) : null);
    }
    if (CARD.has(it.kind)) return it.text ? h('div', { class: 'tl-card' }, h('div', { class: 'txt' }, it.text)) : null;
    return it.text ? h('div', { class: 'tl-line' }, it.text) : null;
  }
  function itemEl(v, it, media) {
    const flags = [it.edited ? h('span', { class: 'pill', 'data-tl-edited': '' }, 'edited') : null, it.deleted && it.title !== 'deleted a comment' ? h('span', { class: 'pill bad', 'data-tl-deleted': '' }, 'deleted') : null,
      it.maybe ? h('span', { class: 'pill' }, 'maybe about this task') : null];
    const srcWord = it.source === 'person' ? (it.who || 'person') : SRC_NAME[it.source] || it.source;
    return h('li', { class: 'tl-i', 'data-tl-item': it.id, 'data-tl-source': it.source, 'data-tl-kind': it.kind },
      h('span', { class: 'tl-src', 'data-src': it.source, title: SRC_NAME[it.source] || it.source }, it.source === 'person' ? 'person' : srcWord),
      h('div', { class: 'tl-b' },
        h('div', { class: 'tl-h' }, h('b', {}, it.who), ' ', it.href ? h('a', { href: it.href }, it.title) : it.title, ' · ', h('time', { datetime: new Date(it.at).toISOString(), title: ago(it.at) }, whenText(it.at)), flags),
        body(v, it, media)));
  }
  /** The chips (sources, then kinds; only those the task has) and the order, in one line. */
  function bar(tl, redraw) {
    const chip = (set, k, label, n) => {
      const on = S[set].includes(k);
      return h('button', { type: 'button', class: `chip${on ? ' on' : ''}`, 'aria-pressed': String(on), 'data-tl-chip': `${set}:${k}`, 'data-n': String(n),
        onclick: () => { S[set] = on ? S[set].filter((x) => x !== k) : [...S[set], k]; S.limit = PAGE; redraw(); } }, label, h('span', { class: 'cn-cn' }, String(n)));
    };
    const none = !S.src.length && !S.kind.length;
    const all = h('button', { type: 'button', class: `chip${none ? ' on' : ''}`, 'aria-pressed': String(none), 'data-tl-chip': 'all', 'data-n': String(tl.all),
      onclick: () => { if (none) return; S.src = []; S.kind = []; S.limit = PAGE; redraw(); } }, 'All', h('span', { class: 'cn-cn' }, String(tl.all)));
    const srcs = SOURCES.filter(([k]) => tl.sources[k] || S.src.includes(k)).map(([k, l]) => chip('src', k, l, tl.sources[k] || 0));
    const kinds = KINDS.filter(([k]) => tl.kinds[k] || S.kind.includes(k)).map(([k, l]) => chip('kind', k, l, tl.kinds[k] || 0));
    const ord = (o, label) => h('button', { type: 'button', 'aria-pressed': String(order() === o), 'data-tl-order': o, onclick: () => { if (order() === o) return; setOrder(o); redraw(); }, title: `${label} first` }, h('span', { class: 'tl-wl' }, `${label} first`), h('span', { class: 'tl-ws' }, label));
    return h('div', { class: 'tl-bar', 'data-tl-bar': '' },
      h('div', { class: 'chips tl-chips', role: 'group', 'aria-label': 'Show on the timeline' }, all, srcs, srcs.length && kinds.length ? h('span', { class: 'tl-sep', 'aria-hidden': 'true' }) : null, kinds),
      h('div', { class: 'tl-ord', role: 'group', 'aria-label': 'Order' }, ord('asc', 'Oldest'), ord('desc', 'Newest')));
  }
  /** What waits to go out (To send) and the Reply box: where the next message of the timeline goes. */
  function end(v) {
    const drafts = (v.outbox || []).filter((d) => d.status === 'draft');
    const rb = replyBox(v.task.key, v.reply);
    if (!drafts.length && !rb) return null;
    return h('div', { class: 'tl-end', 'data-tl-end': '' },
      drafts.length ? [h('h3', { 'data-sec': 'outbox', 'data-n': drafts.length, 'data-tone': 'amber', 'data-blk': 'to-send' }, `To send (${drafts.length})`), drafts.map((d) => outboxCard(d, { onTask: true }))] : null,
      rb);
  }
  /**
   * The timeline of the task page: its heading, the ticket's description, the chips and order, the items (a page; Show
   * earlier reads the one before), and where the next message goes. `tl` is the answer read with the task (or null).
   */
  function block(v, tl) {
    style();
    forTask(v.task.key);
    const media = typeof ticketMedia === 'function' ? ticketMedia(v) : undefined;
    const box = h('div', { 'data-timeline': v.task.key });
    const draw = (t) => {
      const asc = t.order !== 'desc';
      const list = h('ol', { class: 'tl-list', 'data-tl-list': '' }, t.items.map((it) => itemEl(v, it, media)));
      const more = t.more ? h('div', { class: 'tl-more' }, (() => {
        const b = h('button', { type: 'button', class: 'btn small', 'data-tl-earlier': String(t.more) }, `Show earlier (${t.more})`);
        let cursor = t.cursor;
        let left = t.more;
        b.addEventListener('click', () => {
          b.disabled = true;
          load(v.task.key, { before: cursor, limit: PAGE }).then((p) => {
            const els = p.items.map((it) => itemEl(v, it, media));
            if (asc) list.prepend(...els); else list.append(...els);
            S.limit = Math.min(MAX, S.limit + p.items.length);
            cursor = p.cursor; left = p.more;
            if (!left) b.parentElement.remove(); else { b.textContent = `Show earlier (${left})`; b.setAttribute('data-tl-earlier', String(left)); b.disabled = false; }
          }, (e) => { b.disabled = false; failed(e); });
        });
        return b;
      })()) : null;
      const empty = t.items.length ? null : h('p', { class: 'tl-empty', 'data-tl-empty': '' }, t.all ? 'Nothing of this kind on the task: pick another chip or All.' : 'Nothing on this task yet.');
      const next = end(v);
      box.replaceChildren(...[bar(t, redraw), ...(asc ? [more, list, empty, next] : [next, list, empty, more])].filter(Boolean));
      box.setAttribute('data-tl-order', t.order);
    };
    const redraw = () => { box.setAttribute('aria-busy', 'true'); load(v.task.key).then((t) => { box.removeAttribute('aria-busy'); draw(t); }, (e) => { box.removeAttribute('aria-busy'); failed(e); }); };
    if (tl && Array.isArray(tl.items)) draw(tl);
    else { box.append(h('p', { class: 'muted small' }, 'Reading the timeline…')); redraw(); }
    const n = tl && typeof tl.all === 'number' ? tl.all : null;
    return [h('h2', { 'data-sec': 'timeline', 'data-tone': 'teal' }, `Timeline${n !== null ? ` (${n})` : ''}`), typeof ticketDesc === 'function' ? ticketDesc(v) : null, box];
  }
  window.dopTimeline = { query, block };
})();
