// dop · the grouped pages (Ward, FinOps; owner 2026-12-22 "the same grouping, servers may be many"): what they share.
// A page keeps one filter object `F`, read from and written to the address (#op/<type>/<source>?k=v,v&…); its groups
// are one-line headers (a button) with pills on the right and a coloured left edge, open by default by the page's own
// rule and flipped by hand (`t` in the address); Expand all and Collapse all set `g`. A group lists at most PAGE rows,
// then "Show more": a group of 500 rows does not put 500 rows in the page. Bulk actions (Mute…, Ticket each) work on
// the ticked rows of one group. Uses the page's helpers (h, svgEl, route, act, findingAct, muteForm, toast, many), read
// when it runs.
// TypeScript: built into ui/grouped.js by tsc -b (ui-src/tsconfig.json).
'use strict';
const GK = (() => {
    /** Rows a group draws before "Show more"; each click adds as many. */
    const PAGE = 50;
    /**
     * The fields of a filter: [key, kind, url name, default]. kind: list (a,b,c), str, flag (on = "1"), off (a flag that
     * is on by default; off = "hidden"), num (a number ≥ 0), one (one of `def[1]`, the first the default).
     */
    function read(spec, F) {
        const q = new URLSearchParams(route().q.slice(1));
        const list = (k) => (q.get(k) || '').split(',').map((x) => x.trim()).filter(Boolean);
        for (const [k, kind, u = k, def] of spec) {
            if (kind === 'list')
                F[k] = list(u).filter((x) => !def || def.includes(x));
            else if (kind === 'str')
                F[k] = (q.get(u) || '').slice(0, 200);
            else if (kind === 'flag')
                F[k] = q.get(u) === '1';
            else if (kind === 'off')
                F[k] = q.get(u) !== 'hidden';
            else if (kind === 'num') {
                const n = Number(q.get(u));
                F[k] = Number.isFinite(n) && n > 0 ? n : 0;
            }
            else if (kind === 'one')
                F[k] = def.includes(q.get(u)) ? q.get(u) : def[0];
        }
        if (!['all', 'none'].includes(F.g))
            F.g = '';
        return F;
    }
    /** The address's query for a filter: default values left out; each item encoded, joined by ",". */
    function query(spec, F) {
        const p = [];
        for (const [k, kind, u = k, def] of spec) {
            const v = F[k];
            if (kind === 'list') {
                if (v && v.length)
                    p.push(`${u}=${v.map(encodeURIComponent).join(',')}`);
            }
            else if (kind === 'str') {
                if (v)
                    p.push(`${u}=${encodeURIComponent(v)}`);
            }
            else if (kind === 'flag') {
                if (v)
                    p.push(`${u}=1`);
            }
            else if (kind === 'off') {
                if (!v)
                    p.push(`${u}=hidden`);
            }
            else if (kind === 'num') {
                if (v > 0)
                    p.push(`${u}=${v}`);
            }
            else if (kind === 'one') {
                if (v && v !== def[0])
                    p.push(`${u}=${encodeURIComponent(v)}`);
            }
        }
        return p.length ? `?${p.join('&')}` : '';
    }
    /** Each field at its default (a link that opens a page unfiltered but for what it names). */
    function blank(spec) {
        const F = {};
        for (const [k, kind, , def] of spec)
            F[k] = kind === 'list' ? [] : kind === 'flag' ? false : kind === 'off' ? true : kind === 'num' ? 0 : kind === 'one' ? def[0] : '';
        return F;
    }
    function write(spec, F) {
        if (route().view !== 'op')
            return;
        const want = `${location.hash.split('?')[0]}${query(spec, F)}`;
        if (want !== location.hash)
            history.replaceState(history.state, '', want);
    }
    /** Is a group open: the page's default, unless Expand all / Collapse all, then flipped by hand. */
    const isOpen = (F, id, def) => { const d = F.g === 'all' ? true : F.g === 'none' ? false : def; return F.t.includes(id) ? !d : d; };
    const flip = (F, id) => { F.t = F.t.includes(id) ? F.t.filter((x) => x !== id) : [...F.t, id]; };
    /**
     * One group: a one-line header (a button) and its body when open.
     * o: { id, depth, kind, name, open, edge (a CSS colour), attrs, pills (nodes), env, sub, extra (nodes before the
     *      pills), onToggle, body: () => nodes }
     */
    function group(o) {
        return h('div', { class: `wg d${o.depth}`, 'data-wg': o.id, 'data-wg-kind': o.kind, 'data-open': String(o.open), style: `--wl:${o.edge || 'var(--line)'}`, ...(o.attrs || {}) }, h('button', { type: 'button', class: 'wg-h', 'aria-expanded': String(o.open), 'data-wg-toggle': o.id, onclick: o.onToggle }, h('span', { class: 'wg-chev', 'aria-hidden': 'true' }), o.kind !== 'cluster' ? h('span', { class: 'wg-k' }, o.kindLabel || o.kind) : null, h('b', { class: 'wg-n' }, o.name), o.env || null, o.sub ? h('span', { class: 'wg-sub' }, o.sub) : null, o.extra || null, h('span', { class: 'wg-pills' }, o.pills)), o.open ? h('div', { class: 'wg-b' }, o.body()) : null);
    }
    /** A small pill: a dot of the colour class `cls` and a short text. */
    const pill = (cls, text, title, attrs) => h('span', { class: `wd-pill ${cls}`, title: title || text, ...(attrs || {}) }, h('i', { 'aria-hidden': 'true' }), text);
    /** A bar of parts in proportion: [[class, amount, label]]; empty: one calm part. */
    function seg(parts, label, attrs) {
        const tot = parts.reduce((a, p) => a + p[1], 0);
        return h('div', { class: 'wd-seg', role: 'img', 'aria-label': `${label}: ${parts.map(([, n, l]) => `${l} ${n}`).join(', ')}`, ...(attrs || {}) }, tot ? parts.filter((p) => p[1] > 0).map(([c, n, l]) => h('i', { class: c, style: `flex:${n}`, title: `${l} ${n}` })) : h('i', { class: 'none', style: 'flex:1' }));
    }
    /**
     * A trend for a tile: [{ at, v }] oldest first, scaled to its own readings (± pad, within [min, max]) so a small
     * move shows; stretched to the box; the last reading a dot.
     */
    function spark(pts, o) {
        if (!pts.length)
            return null;
        const W = 240, H = 40, vs = pts.map((p) => p.v);
        const pad = o.pad !== undefined ? o.pad : Math.max(1e-9, (Math.max(...vs) - Math.min(...vs)) * 0.25 || Math.abs(vs[0]) * 0.05 || 1);
        const lo = Math.max(o.min !== undefined ? o.min : -Infinity, Math.min(...vs) - pad), hi = Math.min(o.max !== undefined ? o.max : Infinity, Math.max(...vs) + pad);
        const t0 = pts[0].at, t1 = pts[pts.length - 1].at;
        const x = (t) => (t1 === t0 ? W - 3 : 3 + ((t - t0) / (t1 - t0)) * (W - 6));
        const y = (v) => 3 + (1 - (v - lo) / Math.max(o.minSpan || 1e-9, hi - lo)) * (H - 6);
        const last = pts[pts.length - 1];
        return svgEl('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': o.label, class: 'score-spark', ...(o.attrs || {}) }, pts.length > 1 ? svgEl('polyline', { points: pts.map((p) => `${x(p.at).toFixed(1)},${y(p.v).toFixed(1)}`).join(' '), fill: 'none', stroke: o.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }) : null, svgEl('line', { x1: x(last.at).toFixed(1), x2: x(last.at).toFixed(1), y1: (y(last.v) - 0.01).toFixed(2), y2: y(last.v).toFixed(2), stroke: o.color, 'stroke-width': 6, 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }));
    }
    /** A filter chip: pressed or not, a count. */
    const chip = (attrs, on, label, n, click) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(on), ...attrs, onclick: click }, label, n !== null && n !== undefined ? h('b', {}, String(n)) : null);
    /**
     * A row of chips with a label; past `max` chips the rest fold behind "+N more" (a cluster with 300 namespaces does
     * not draw 300 chips). Pressed chips always show.
     */
    function chips(label, kids, o = {}) {
        if (!kids.length)
            return null;
        const max = o.max || 12;
        const open = o.open && o.open();
        const shown = open || kids.length <= max + 2 ? kids : kids.filter((k, i) => i < max || k.getAttribute('aria-pressed') === 'true');
        const more = kids.length - shown.length;
        return h('div', { class: 'wf-g', role: 'group', 'aria-label': label, 'data-wf-group': o.key || label }, h('span', { class: 'wf-l' }, label), shown, more > 0 && o.onMore ? h('button', { type: 'button', class: 'chip wf-more', 'data-wf-more': o.key || label, onclick: o.onMore }, `+${more} more`) : null);
    }
    /**
     * Rows of one group, PAGE at a time: `draw(item)` makes a row; "Show more" adds a page in place (no redraw of the
     * page). `shown`: a Map key → count kept by the page, so a redraw keeps what was opened.
     */
    function rows(key, list, draw, shown) {
        const n = Math.max(PAGE, (shown && shown.get(key)) || 0);
        const box = h('div', { class: 'wg-rows', 'data-wg-rows': key });
        let at = 0;
        const more = h('button', { type: 'button', class: 'btn ghost small wg-more', 'data-wg-more': key });
        const step = (k) => {
            box.append(...list.slice(at, at + k).map(draw).flat());
            at = Math.min(list.length, at + k);
            if (shown)
                shown.set(key, at);
            if (at < list.length) {
                more.textContent = `Show ${Math.min(PAGE, list.length - at)} more · ${list.length - at} not shown`;
                box.append(more);
            }
            else
                more.remove();
        };
        more.onclick = () => { more.remove(); step(PAGE); };
        step(n);
        return box;
    }
    /**
     * Any list, `page` items at a time, with "Show more" as its last child (an <li> in a list): the bell's problems, an
     * operator's table rows. `box`: the element to fill (a <ul>, a <tbody>); `wrap`: how the button sits in it.
     */
    function list(box, items, draw, o = {}) {
        const page = o.page || 20;
        let at = 0;
        const btn = h('button', { type: 'button', class: 'btn ghost small gk-more', 'data-gk-more': o.key || '' });
        const holder = o.wrap ? o.wrap(btn) : btn;
        const step = () => {
            holder.remove();
            box.append(...items.slice(at, at + page).map(draw).flat());
            at = Math.min(items.length, at + page);
            if (at < items.length) {
                btn.textContent = `Show ${Math.min(page, items.length - at)} more · ${items.length - at} not shown`;
                box.append(holder);
            }
        };
        btn.onclick = step;
        step();
        return box;
    }
    /**
     * Bulk actions inside one group: select all, then Mute… or Ticket each, on the ticked rows of this group only.
     * `can`: the dop findings that can be acted on; `pick`: Map id → finding, kept by the page through redraws.
     */
    function bulk(root, can, pick, o = {}) {
        if (!can.length)
            return null;
        const bar = h('div', { class: 'wg-bulk', 'data-wg-bulk': '' });
        const panel = h('div', {});
        const mine = () => can.filter((c) => pick.has(c.id));
        const done = (ids) => { for (const id of ids)
            pick.delete(id); panel.replaceChildren(); draw(); };
        const draw = () => {
            const sel = mine();
            const all = h('input', { type: 'checkbox', 'aria-label': `Select all ${can.length} here`, 'data-wg-all': '', checked: sel.length === can.length ? '' : null, onchange: (ev) => {
                    for (const c of can)
                        if (ev.target.checked)
                            pick.set(c.id, c);
                        else
                            pick.delete(c.id);
                    for (const b of root.querySelectorAll('[data-wsel]'))
                        b.checked = ev.target.checked;
                    draw();
                } });
            if (sel.length && sel.length < can.length)
                all.indeterminate = true;
            // muted ones leave the list at the redraw (a cancel keeps the ticks)
            const mute = h('button', { type: 'button', class: 'btn', 'data-bulk-mute': '', onclick: () => panel.replaceChildren(muteForm(sel.map((c) => c.id), sel.every((c) => c.ward), () => panel.replaceChildren())) }, 'Mute…');
            const tick = h('button', { type: 'button', class: 'btn', 'data-bulk-ticket': '', onclick: () => act(tick, async () => {
                    const r = await findingAct('ticket', sel.map((c) => c.id));
                    const ok = r.results.filter((x) => x.ok && !x.dryRun).length, bad = r.results.filter((x) => !x.ok);
                    toast(`${ok} ticket(s) filed${r.results.some((x) => x.dryRun) ? ' (dry run: nothing filed)' : ''}${bad.length ? `; ${bad.length} refused: ${bad[0].error}` : ''}`);
                    done(sel.map((c) => c.id));
                }) }, 'Ticket each');
            bar.replaceChildren(h('label', { class: 'wg-all' }, all, h('span', {}, sel.length ? `${sel.length} of ${can.length} selected` : `Select all ${can.length}`)), ...(sel.length ? [mute, tick, h('button', { type: 'button', class: 'btn ghost', 'data-bulk-clear': '', onclick: () => { done(sel.map((c) => c.id)); for (const b of root.querySelectorAll('[data-wsel]'))
                        b.checked = false; } }, 'Clear')] : []));
            if (o.after)
                o.after(sel);
        };
        root.drawBulk = draw;
        draw();
        return [bar, panel];
    }
    /** The tick box of a row for bulk actions: one finding or several (a row of a workload); an empty cell for none. */
    function tick(card, pick, label) {
        const cards = (Array.isArray(card) ? card : [card]).filter(Boolean);
        if (!cards.length)
            return h('span', { class: 'wr-nobox', 'aria-hidden': 'true' });
        return h('input', { type: 'checkbox', class: 'fsel', 'aria-label': `Select: ${label}`, 'data-wsel': cards.map((c) => c.id).join(','), checked: cards.every((c) => pick.has(c.id)) ? '' : null,
            onchange: (ev) => { for (const c of cards)
                if (ev.target.checked)
                    pick.set(c.id, c);
                else
                    pick.delete(c.id); const g = ev.target.closest('[data-wg-bulk-root]'); if (g && g.drawBulk)
                g.drawBulk(); } });
    }
    /** The head of the grouped list: its title, how many are shown, the search, Expand all and Collapse all. */
    function head(o) {
        let qt;
        const search = h('input', { type: 'search', placeholder: o.placeholder, value: o.F.q, 'aria-label': o.searchLabel, [o.qAttr]: '', maxlength: '200',
            oninput: (e) => { clearTimeout(qt); qt = setTimeout(() => { o.F.q = e.target.value.trim(); o.apply(); }, 150); } });
        const fold = (g) => { o.F.g = g; o.F.t = []; o.apply(`[data-wg-${g === 'all' ? 'expand' : 'collapse'}]`); };
        return h('div', { class: 'wf-act' }, h('h2', {}, o.title), h('span', { class: 'wd-shown', [o.shownAttr]: '' }, o.shown), search, o.extra || null, h('button', { type: 'button', class: 'btn ghost small', 'data-wg-expand': '', onclick: () => fold('all') }, 'Expand all'), h('button', { type: 'button', class: 'btn ghost small', 'data-wg-collapse': '', onclick: () => fold('none') }, 'Collapse all'));
    }
    return { PAGE, read, query, blank, write, isOpen, flip, group, pill, seg, spark, chip, chips, rows, list, bulk, tick, head };
})();
