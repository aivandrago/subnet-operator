// dop · Help (#help[/<section>]): the in-app documentation, drawn from help.json. A part of the
// page loaded when its address opens (UI_PARTS in shell.js); it uses the page's helpers, read when it runs.
// TypeScript: built into ui/help.js by tsc -b (ui-src/tsconfig.json).
'use strict';
let helpQ = '';
function helpInline(str) {
    const out = [];
    const re = /\*\*([^*]+)\*\*|`([^`]+)`|\[([^\]]+)\]\((#[^)\s]+)\)/g;
    let at = 0, m;
    while ((m = re.exec(str))) {
        if (m.index > at)
            out.push(str.slice(at, m.index));
        out.push(m[1] !== undefined ? h('b', {}, m[1]) : m[2] !== undefined ? h('code', {}, m[2]) : h('a', { href: m[4], 'data-help-link': m[4] }, m[3]));
        at = re.lastIndex;
    }
    if (at < str.length)
        out.push(str.slice(at));
    return out;
}
function helpSection(x) {
    const kids = [];
    let list = null;
    for (const line of x.body) {
        if (line.startsWith('- ')) {
            if (!list) {
                list = h('ul', {});
                kids.push(list);
            }
            list.append(h('li', {}, helpInline(line.slice(2))));
            continue;
        }
        list = null;
        kids.push(line.startsWith('! ') ? h('p', { class: 'hlp-safe', 'data-help-safety': '' }, helpInline(line.slice(2))) : h('p', {}, helpInline(line)));
    }
    return h('section', { class: 'hlp-sec', id: `help-${x.id}`, 'data-help-section': x.id, 'aria-labelledby': `help-h-${x.id}` }, h('h2', { id: `help-h-${x.id}` }, x.title, x.group ? h('small', {}, x.group) : null), kids, x.links.length ? h('p', { class: 'hlp-go', 'data-help-go': x.id }, x.links.map(([label, href]) => h('a', { href, 'data-help-link': href }, `${label} →`))) : null);
}
function viewHelp(arg) {
    const all = helpData();
    const cur = all.find((x) => x.id === arg) ? arg : null;
    const secs = all.map(helpSection);
    const toc = [];
    let group = null;
    for (const x of all) {
        if ((x.group || null) !== group) {
            group = x.group || null;
            if (group)
                toc.push(h('div', { class: 'hlp-g', 'data-help-g': group }, group));
        }
        toc.push(h('a', { href: `#help/${x.id}`, class: `hlp-t${x.group ? ' hlp-t2' : ''}${cur === x.id ? ' on' : ''}`, 'data-help-toc': x.id, 'aria-current': cur === x.id ? 'location' : null }, x.title));
    }
    const none = h('p', { class: 'hlp-none', hidden: '', 'data-help-none': '' }, 'Nothing in Help matches.');
    // a div with the navigation role: the top menu's "nav a" look stays off it
    const nav = h('div', { class: 'hlp-toc', role: 'navigation', 'aria-label': 'Help contents' }, toc);
    const filter = (q) => {
        q = q.trim().toLowerCase();
        let any = false;
        for (const [i, x] of all.entries()) {
            const ok = !q || helpMatch(x, q);
            secs[i].hidden = !ok;
            nav.querySelector(`[data-help-toc="${x.id}"]`).hidden = !ok;
            any = any || ok;
        }
        for (const g of nav.querySelectorAll('[data-help-g]'))
            g.hidden = !!q && !all.some((x, i) => x.group === g.dataset.helpG && !secs[i].hidden);
        none.hidden = any;
    };
    const q = h('input', { type: 'search', class: 'hlp-q', placeholder: 'Search help', 'aria-label': 'Search help', 'data-help-search': '', value: helpQ, autocomplete: 'off', spellcheck: 'false' });
    q.addEventListener('input', () => { helpQ = q.value; filter(helpQ); });
    q.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const f = nav.querySelector('[data-help-toc]:not([hidden])');
            if (f) {
                e.preventDefault();
                location.hash = f.getAttribute('href');
            }
        }
        else if (e.key === 'Escape' && q.value) {
            e.preventDefault();
            e.stopPropagation();
            q.value = helpQ = '';
            filter('');
        }
    });
    filter(helpQ);
    shell([h('div', { class: 'phd' }, h('h1', {}, 'Help')),
        h('div', { class: 'hlp', 'data-help': cur || '' }, h('aside', { class: 'hlp-side', 'data-help-side': '' }, q, nav, none), h('div', { class: 'hlp-main' }, secs))]);
}
/** After the person opened #help/<section>: that section at the top, marked for a moment (a live redraw keeps the scroll). */
function helpJump(arg) {
    const el = arg && document.getElementById(`help-${arg}`);
    if (!el) {
        if (!arg)
            scrollTo({ top: 0 });
        return;
    }
    if (el.hidden) {
        helpQ = '';
        const q = document.querySelector('[data-help-search]');
        if (q) {
            q.value = '';
            q.dispatchEvent(new Event('input'));
        }
    }
    // the page settles for a moment after it is drawn (the bell, a redraw by itself): it is put at the top again then,
    // unless the person scrolled (wheel, touch, a key) or went on meanwhile
    const at = location.hash;
    let moved = false;
    const mine = () => { moved = true; };
    for (const t of ['wheel', 'touchmove', 'keydown', 'pointerdown'])
        addEventListener(t, mine, { once: true, passive: true, capture: true });
    // the window's scroll, set outright: just under the top bar when it stays on screen (scrollIntoView aligns in main first)
    const go = () => {
        const sec = document.getElementById(`help-${arg}`);
        if (!sec || moved || location.hash !== at)
            return;
        const bar = document.querySelector('.top');
        const over = bar && getComputedStyle(bar).position !== 'static' ? bar.getBoundingClientRect().bottom : 0;
        scrollTo({ top: Math.max(0, scrollY + sec.getBoundingClientRect().top - over - 10), behavior: 'instant' });
    };
    go();
    requestAnimationFrame(go);
    setTimeout(go, 300);
    setTimeout(() => { for (const t of ['wheel', 'touchmove', 'keydown', 'pointerdown'])
        removeEventListener(t, mine, { capture: true }); }, 400);
    el.classList.add('hlp-hit');
    setTimeout(() => document.getElementById(`help-${arg}`)?.classList.remove('hlp-hit'), 1200);
}
