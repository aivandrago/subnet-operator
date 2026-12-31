// dop · the quiet night sky behind the sign-in and (faintly) behind every page. Drawn once; the slow drift is plain CSS
// (space.css), so an idle page asks for no frames from this script. Settings → Appearance → Background: space | plain,
// kept in this browser only (localStorage dop-bg). prefers-reduced-motion stops all motion; a hidden tab pauses it.
// TypeScript: built into ui/space.js by tsc -b (ui-src/tsconfig.json).
(() => {
    'use strict';
    const KEY = 'dop-bg';
    const root = document.documentElement;
    // plain unless the person chose the sky (since the calm control panel, 2026-12-20: no pattern by default)
    const read = () => { try {
        return localStorage.getItem(KEY) === 'space' ? 'space' : 'plain';
    }
    catch {
        return 'plain';
    } };
    root.dataset.bg = read();
    // a fixed scatter of stars (the same sky on every visit): a tiny generator, not Math.random
    function stars(seed, n, w, h, rMin, rMax) {
        let s = seed >>> 0;
        const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
        let dots = '';
        for (let i = 0; i < n; i++) {
            const r = rMin + (rMax - rMin) * rnd() ** 2.2; // most stars are small, a few are bright
            const o = (0.35 + 0.65 * rnd()).toFixed(2);
            dots += `<circle cx='${(rnd() * w).toFixed(1)}' cy='${(rnd() * h).toFixed(1)}' r='${r.toFixed(2)}' fill-opacity='${o}'/>`;
        }
        return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' fill='#fff'>${dots}</svg>`)}")`;
    }
    function build() {
        if (document.querySelector('.sky'))
            return;
        const sky = document.createElement('div');
        sky.className = 'sky';
        sky.setAttribute('aria-hidden', 'true');
        for (const c of ['sky-stars s1', 'sky-stars s2', 'sky-aurora', 'sky-orbit', 'sky-planet']) {
            const d = document.createElement('div');
            d.className = c;
            sky.append(d);
        }
        sky.style.setProperty('--stars1', stars(7, 150, 900, 700, 0.35, 1.05));
        sky.style.setProperty('--stars2', stars(41, 26, 900, 700, 0.9, 1.7));
        document.body.prepend(sky);
    }
    const pause = () => root.classList.toggle('sky-paused', document.hidden);
    document.addEventListener('visibilitychange', pause);
    if (document.body)
        build();
    else
        document.addEventListener('DOMContentLoaded', build, { once: true });
    /** For the page: Settings → Appearance. */
    window.dopSpace = {
        get: read,
        set(v) {
            const x = v === 'plain' ? 'plain' : 'space';
            try {
                localStorage.setItem(KEY, x);
            }
            catch { /* private mode: this page only */ }
            root.dataset.bg = x;
        },
    };
})();
