// dop · the quiet background of the Settings start (owner 2026-12-30: "something about memory and AI"): one canvas
// behind the page, three looks, chosen in Appearance → Animation and kept in this browser (localStorage
// dop-settings-anim, read by the page's mbgChoice). A part of the page (UI_PARTS membg), loaded only when the Settings
// start opens with an animation on. Canvas 2D, no libraries:
// - graph: facts drift; thin links form and fade between near ones; now and then a recall runs along a few links.
// - recall: a field of memory cells; a slow wave of light crosses it and a query lights a short path of cells.
// - settle: new facts drift in from the edges and settle into a slow-turning sparse lattice; now and then one fades.
// At most 24 frames a second (the motion is slow), none while the tab is hidden or another page is open, one still
// frame with prefers-reduced-motion. Drawn at half the screen's pixels (soft shapes, a quarter of the work), in the
// theme's accent (--pri) at full strength and shown through the canvas's opacity: however shapes overlap, no pixel is
// stronger than AMAX over the page's background, so the text over the brightest frame keeps WCAG AA (4.5:1).
'use strict';
const MBG = (() => {
  const FPS = 24;
  /** The canvas's opacity, so the strongest any pixel can be: --ink2 over --pri at .2 on --bg stays ≥ 4.5:1 in Haze, Dusk and Day. */
  const AMAX = 0.18;
  /** Canvas pixels per screen pixel: soft shapes need no more, and every frame fills a quarter of the pixels. */
  const RES = 0.5;
  let cv = null, ctx = null, w = 0, hh = 0, dpr = 1, rgb = '61,90,128', variant = '', sim = null;
  let timer = 0, raf = 0, last = 0, frames = 0, running = false, held = false, still = false;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  /** A small seeded generator: the same start on every visit (and in the previews), no Math.random. */
  const rng = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
  const home = () => !!document.querySelector('.sgx.home');
  /** A colour of the accent at a strength on the page (0 … AMAX), drawn on the canvas at that over AMAX. */
  const col = (a) => `rgba(${rgb},${Math.min(1, a / AMAX).toFixed(3)})`;
  function colours() {
    // the theme's accent as the browser resolves it (a hex, a color-mix in a skin): through the canvas's own colour
    cv.style.color = 'var(--pri)';
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(getComputedStyle(cv).color);
    if (m) rgb = `${m[1]},${m[2]},${m[3]}`;
    if (sim && sim.theme) sim.theme();
  }
  function size() {
    const nw = innerWidth, nh = innerHeight, nd = Math.min(devicePixelRatio || 1, 2);
    if (nw === w && nh === hh && nd === dpr && cv.width) return false;
    const ow = w, oh = hh;
    w = nw; hh = nh; dpr = nd;
    cv.width = Math.round(w * dpr * RES); cv.height = Math.round(hh * dpr * RES);
    ctx.setTransform(dpr * RES, 0, 0, dpr * RES, 0, 0);
    if (sim) sim.resize(ow, oh);
    return true;
  }

  // ------------------------------------------------------------ A · graph: facts and the links between them
  function graph() {
    const r = rng(11);
    let nodes = [], t = 0, nextPulse = 1.6, pulses = [], flashes = [];
    const D = () => Math.max(130, Math.min(200, 120 + w / 18));
    const make = () => {
      const n = Math.max(22, Math.min(64, Math.round((w * hh) / 26000)));
      nodes = Array.from({ length: n }, () => { const a = r() * Math.PI * 2, v = 3 + r() * 6; return { x: r() * w, y: r() * hh, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.3 + r() * 1.3, ph: r() * 6.3 }; });
    };
    make();
    const near = (a, skip) => {
      let best = null, bd = D() * 0.85;
      for (const b of nodes) { if (b === a || skip.includes(b)) continue; const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < bd) { bd = d; best = b; } }
      return best;
    };
    return {
      resize(ow, oh) { if (!ow || !oh) { make(); return; } for (const n of nodes) { n.x *= w / ow; n.y *= hh / oh; } },
      step(dt) {
        t += dt;
        for (const n of nodes) {
          // a slow wander, kept off the edges (a soft turn, never a wrap that would cut its links at once)
          const a = (r() - 0.5) * 0.5 * dt, c = Math.cos(a), s = Math.sin(a);
          [n.vx, n.vy] = [n.vx * c - n.vy * s, n.vx * s + n.vy * c];
          n.x += n.vx * dt; n.y += n.vy * dt;
          if (n.x < -20 && n.vx < 0) n.vx = -n.vx; if (n.x > w + 20 && n.vx > 0) n.vx = -n.vx;
          if (n.y < -20 && n.vy < 0) n.vy = -n.vy; if (n.y > hh + 20 && n.vy > 0) n.vy = -n.vy;
        }
        if ((nextPulse -= dt) <= 0) {
          nextPulse = 2.4 + r() * 2.2;
          const a = nodes[Math.floor(r() * nodes.length)], b = a && near(a, []);
          if (b) pulses.push({ path: [a, b], u: 0, hops: 1 + Math.floor(r() * 3) });
        }
        for (const p of pulses) {
          p.u += dt / 1.15;
          if (p.u >= 1) {
            const at = p.path[p.path.length - 1];
            flashes.push({ n: at, f: 0 });
            const nx = p.hops > 0 ? near(at, p.path) : null;
            if (nx) { p.path.push(nx); p.u = 0; p.hops--; } else p.done = true;
          }
        }
        pulses = pulses.filter((p) => !p.done);
        for (const f of flashes) f.f += dt / 1.1;
        flashes = flashes.filter((f) => f.f < 1);
      },
      draw() {
        const dm = D();
        // links in four strengths: four strokes a frame, not one a link
        const bands = [[], [], [], []];
        for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j], d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < dm) bands[Math.min(3, Math.floor((1 - d / dm) ** 2 * 4))].push(a, b);
        }
        ctx.lineWidth = 1.3;
        bands.forEach((ps, k) => {
          if (!ps.length) return;
          ctx.strokeStyle = col(0.03 + k * 0.03);
          ctx.beginPath();
          for (let i = 0; i < ps.length; i += 2) { ctx.moveTo(ps[i].x, ps[i].y); ctx.lineTo(ps[i + 1].x, ps[i + 1].y); }
          ctx.stroke();
        });
        // the facts, in three brightnesses (a slow breath each)
        const lv = [[], [], []];
        for (const n of nodes) lv[Math.min(2, Math.floor((0.5 + 0.5 * Math.sin(n.ph + t * 0.55)) * 3))].push(n);
        lv.forEach((ns, k) => {
          ctx.fillStyle = col(0.1 + k * 0.035);
          ctx.beginPath();
          for (const n of ns) { ctx.moveTo(n.x + n.r, n.y); ctx.arc(n.x, n.y, n.r, 0, 6.2832); }
          ctx.fill();
        });
        // a recall: the link it runs along, a soft dot on it, a ring where it arrives
        for (const p of pulses) {
          const a = p.path[p.path.length - 2], b = p.path[p.path.length - 1];
          const x = a.x + (b.x - a.x) * p.u, y = a.y + (b.y - a.y) * p.u;
          ctx.strokeStyle = col(0.1); ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(x, y); ctx.stroke();
          ctx.fillStyle = col(0.05); ctx.beginPath(); ctx.arc(x, y, 6, 0, 6.2832); ctx.fill();
          ctx.fillStyle = col(AMAX); ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 6.2832); ctx.fill();
        }
        ctx.lineWidth = 1;
        for (const f of flashes) {
          ctx.strokeStyle = col(0.14 * (1 - f.f));
          ctx.beginPath(); ctx.arc(f.n.x, f.n.y, f.n.r + 2 + f.f * 9, 0, 6.2832); ctx.stroke();
        }
      },
    };
  }

  // ------------------------------------------------------------ B · recall: memory cells, a wave, a query's path
  function recall() {
    const r = rng(23);
    let s = 26, ox = 0, oy = 0, cols = 0, rows = 0, t = 0, q = null, nextQ = 2.2;
    const WAVE = 13; // seconds a wave takes across, then the next
    const lay = () => {
      s = w < 600 ? 22 : 26;
      cols = Math.ceil(w / s) + 1; rows = Math.ceil(hh / s) + 1;
      ox = ((w % s) / 2) | 0; oy = ((hh % s) / 2) | 0;
      // the still cells are the canvas's own background (CSS, drawn once), the frame draws only what lights up
      cv.style.backgroundImage = `radial-gradient(circle at ${s / 2}px ${s / 2}px, rgba(${rgb},${(0.075 / AMAX).toFixed(3)}) 1px, transparent 1.6px)`;
      cv.style.backgroundSize = `${s}px ${s}px`;
      cv.style.backgroundPosition = `${ox - s / 2}px ${oy - s / 2}px`;
    };
    lay();
    // where the wave's front is: a diagonal line moving across the page
    const front = () => ((t % WAVE) / WAVE) * (w + hh + 600) - 300;
    const cell = (c, rr) => ({ c, r: rr, x: ox + c * s, y: oy + rr * s });
    return {
      theme: lay,
      resize: lay,
      stop() { cv.style.backgroundImage = ''; },
      step(dt) {
        t += dt;
        if (q) { q.t += dt; if (q.t > q.cells.length * 0.3 + 3.2) q = null; }
        if (!q && (nextQ -= dt) <= 0) {
          nextQ = 3 + r() * 2.5;
          // a query starts where the wave is now, and walks to a few cells near it
          const f = front();
          let c0 = Math.floor(r() * cols), r0 = Math.round((f - c0 * s - ox) / s);
          if (r0 < 1 || r0 > rows - 2) { r0 = 1 + Math.floor(r() * Math.max(1, rows - 3)); }
          const cells = [cell(c0, r0)];
          for (let k = 0, n = 3 + Math.floor(r() * 3); k < n; k++) {
            const p = cells[cells.length - 1];
            const c = Math.max(0, Math.min(cols - 1, p.c + Math.round((r() - 0.5) * 5))), rr = Math.max(0, Math.min(rows - 1, p.r + Math.round((r() - 0.5) * 5)));
            if (!cells.some((x) => x.c === c && x.r === rr)) cells.push(cell(c, rr));
          }
          q = { cells, t: 0 };
        }
      },
      draw() {
        // the wave: the cells near its front a little brighter, in four strengths
        const f = front(), band = 150;
        const lv = [[], [], [], []];
        for (let rr = 0; rr < rows; rr++) {
          const y = oy + rr * s;
          // only the columns the band crosses on this row
          const c0 = Math.max(0, Math.floor((f - band - y - ox) / s)), c1 = Math.min(cols - 1, Math.ceil((f + band - y - ox) / s));
          for (let c = c0; c <= c1; c++) {
            const x = ox + c * s, d = (x + y - f) / band;
            const k = Math.floor(Math.exp(-d * d * 2.2) * 4.2);
            if (k > 0) lv[Math.min(3, k - 1)].push(x, y);
          }
        }
        lv.forEach((ps, k) => {
          if (!ps.length) return;
          ctx.fillStyle = col(0.03 + k * 0.025);
          ctx.beginPath();
          for (let i = 0; i < ps.length; i += 2) { ctx.moveTo(ps[i] + 1.7, ps[i + 1]); ctx.arc(ps[i], ps[i + 1], 1.7, 0, 6.2832); }
          ctx.fill();
        });
        if (!q) return;
        // the query: each found cell lights up in turn, joined to the one before; held, then gone
        const n = q.cells.length, end = n * 0.3 + 1.6, fade = q.t > end ? Math.max(0, 1 - (q.t - end) / 1.6) : 1;
        ctx.lineWidth = 1.1;
        ctx.strokeStyle = col(0.11 * fade);
        ctx.beginPath();
        for (let i = 1; i < n; i++) {
          const u = Math.max(0, Math.min(1, (q.t - i * 0.3) / 0.25));
          if (!u) break;
          const a = q.cells[i - 1], b = q.cells[i];
          ctx.moveTo(a.x, a.y); ctx.lineTo(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
        }
        ctx.stroke();
        for (let i = 0; i < n; i++) {
          const on = q.t - i * 0.3 - 0.25;
          if (on < 0) break;
          const c = q.cells[i], g = Math.min(1, on / 0.3) * fade;
          ctx.fillStyle = col(0.045 * g); ctx.beginPath(); ctx.arc(c.x, c.y, 7, 0, 6.2832); ctx.fill();
          ctx.fillStyle = col(AMAX * g); ctx.beginPath(); ctx.arc(c.x, c.y, 2.4, 0, 6.2832); ctx.fill();
        }
      },
    };
  }

  // ------------------------------------------------------------ C · settle: learning into a lattice, forgetting
  function settle() {
    const r = rng(37);
    let slots = [], links = [], parts = [], t = 0, nextIn = 0.4, nextOut = 3, cx = 0, cy = 0, L = 64;
    const turn = (Math.PI * 2) / 540; // one turn in nine minutes
    const lay = () => {
      const old = slots;
      L = w < 600 ? 46 : 64;
      cx = w < 760 ? w * 0.5 : w * 0.64; cy = w < 760 ? hh * 0.62 : hh * 0.54;
      const R = Math.max(w, hh) * 0.5;
      const keep = rng(5);
      slots = [];
      // a hexagonal lattice in a disc, thinned to a sparse constellation (the same one on every visit)
      for (let j = -Math.ceil(R / (L * 0.866)); j <= Math.ceil(R / (L * 0.866)); j++) for (let i = -Math.ceil(R / L) - 1; i <= Math.ceil(R / L) + 1; i++) {
        const x = (i + (j & 1) * 0.5) * L, y = j * L * 0.866, d = Math.hypot(x, y);
        if (d > R || keep() > 0.62 - (d / R) * 0.3) continue;
        slots.push({ x, y, st: 'empty', a: 0, f: 0 });
      }
      links = [];
      for (let i = 0; i < slots.length; i++) for (let j = i + 1; j < slots.length; j++) if (Math.hypot(slots[i].x - slots[j].x, slots[i].y - slots[j].y) < L * 1.05) links.push([slots[i], slots[j]]);
      if (!old.length) { for (const s of slots) if (keep() < 0.6) { s.st = 'set'; s.a = 1; } }
      else { for (let i = 0; i < slots.length && i < old.length; i++) { slots[i].st = old[i].st === 'in' ? 'empty' : old[i].st; slots[i].a = old[i].a; slots[i].f = old[i].f || 0; } }
      parts = [];
    };
    lay();
    const at = (s) => { const a = t * turn, c = Math.cos(a), sn = Math.sin(a); return [cx + s.x * c - s.y * sn, cy + s.x * sn + s.y * c]; };
    const edge = () => { const e = Math.floor(r() * 4), u = r(); return e === 0 ? [u * w, -12] : e === 1 ? [w + 12, u * hh] : e === 2 ? [u * w, hh + 12] : [-12, u * hh]; };
    return {
      resize: lay,
      step(dt) {
        t += dt;
        const set = slots.filter((s) => s.st === 'set'), free = slots.filter((s) => s.st === 'empty');
        if ((nextIn -= dt) <= 0 && free.length && set.length < slots.length * 0.82) {
          nextIn = 0.9 + r() * 0.9;
          const s = free[Math.floor(r() * free.length)];
          s.st = 'in';
          const [x0, y0] = edge();
          parts.push({ s, x0, y0, u: 0, dur: 7 + r() * 4, bend: (r() - 0.5) * 120 });
        }
        if ((nextOut -= dt) <= 0 && set.length) { nextOut = 2.6 + r() * 2.4; const s = set[Math.floor(r() * set.length)]; s.st = 'out'; s.f = 0; }
        for (const s of slots) {
          if (s.st === 'out') { s.f += dt / 2.4; s.a = 1 - s.f; if (s.f >= 1) { s.st = 'empty'; s.a = 0; } }
          if (s.fl !== undefined) { s.fl += dt / 0.9; if (s.fl >= 1) delete s.fl; }
        }
        for (const p of parts) { p.u += dt / p.dur; if (p.u >= 1) { p.s.st = 'set'; p.s.a = 1; p.s.fl = 0; p.done = true; } }
        parts = parts.filter((p) => !p.done);
      },
      draw() {
        // the links between settled neighbours: one stroke for the whole, a fading one apart
        ctx.lineWidth = 1;
        ctx.strokeStyle = col(0.08);
        ctx.beginPath();
        const soft = [];
        for (const [a, b] of links) {
          if (!a.a || !b.a) continue;
          if (a.st !== 'set' || b.st !== 'set') { soft.push([a, b]); continue; }
          const [x1, y1] = at(a), [x2, y2] = at(b);
          ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        }
        ctx.stroke();
        for (const [a, b] of soft) {
          const [x1, y1] = at(a), [x2, y2] = at(b);
          ctx.strokeStyle = col(0.08 * Math.min(a.a, b.a));
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        }
        ctx.fillStyle = col(0.12);
        ctx.beginPath();
        for (const s of slots) { if (s.st !== 'set') continue; const [x, y] = at(s); ctx.moveTo(x + 1.8, y); ctx.arc(x, y, 1.8, 0, 6.2832); }
        ctx.fill();
        for (const s of slots) {
          if (s.st === 'out') { const [x, y] = at(s); ctx.fillStyle = col(0.12 * s.a); ctx.beginPath(); ctx.arc(x, y, 1.8 + s.f * 1.5, 0, 6.2832); ctx.fill(); }
          if (s.fl !== undefined) { const [x, y] = at(s); ctx.strokeStyle = col(0.13 * (1 - s.fl)); ctx.beginPath(); ctx.arc(x, y, 3 + s.fl * 8, 0, 6.2832); ctx.stroke(); }
        }
        // the new facts on their way: a soft curve from the edge to their place, eased in
        for (const p of parts) {
          const [tx, ty] = at(p.s);
          const pos = (u) => { const e = 1 - (1 - u) ** 3, dx = tx - p.x0, dy = ty - p.y0, len = Math.hypot(dx, dy) || 1, b = Math.sin(Math.PI * e) * p.bend; return [p.x0 + dx * e - (dy / len) * b, p.y0 + dy * e + (dx / len) * b]; };
          const [x, y] = pos(p.u), [px, py] = pos(Math.max(0, p.u - 0.05));
          ctx.strokeStyle = col(0.07); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke();
          ctx.fillStyle = col(0.15); ctx.beginPath(); ctx.arc(x, y, 1.9, 0, 6.2832); ctx.fill();
        }
      },
    };
  }

  const LOOKS = { graph, recall, settle };
  function frame(dt) {
    if (dt) sim.step(dt);
    ctx.clearRect(0, 0, w, hh);
    sim.draw();
    frames++;
  }
  function tick(now) {
    raf = 0;
    if (!running) return;
    if (!home()) { mount('off'); return; }
    const t0 = performance.now();
    const dt = last ? Math.min(0.1, (t0 - last) / 1000) : 1 / FPS;
    last = t0;
    frame(dt);
    // the next frame no sooner than 1/FPS s after this one began: at most 24 wake-ups a second, not 60
    timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(tick); }, Math.max(0, 1000 / FPS - (performance.now() - t0)));
  }
  function stopLoop() { running = false; last = 0; clearTimeout(timer); timer = 0; if (raf) cancelAnimationFrame(raf); raf = 0; }
  /** Runs when it may: a look is on, the Settings start is open, the tab is seen, motion is welcome (else one still frame). */
  function go() {
    stopLoop();
    if (!sim) return;
    still = motion.matches;
    cv.dataset.still = still ? '1' : '0';
    if (still) { frame(0); return; }
    if (document.hidden || held) return;
    running = true;
    raf = requestAnimationFrame(tick);
  }
  const onVis = () => { if (document.hidden) stopLoop(); else if (sim && home()) go(); };
  const onResize = () => { if (cv && size() && sim) { if (still || !running) frame(0); } };
  const onHash = () => setTimeout(() => { if (sim && !home()) mount('off'); }, 0);
  const watch = new MutationObserver(() => { if (cv && sim) { colours(); if (!running) frame(0); } });

  /** Shows a look ('graph' | 'recall' | 'settle') behind the Settings start, or takes it away ('off'). */
  function mount(v) {
    const want = LOOKS[v] && home() ? v : 'off';
    if (want === 'off') {
      stopLoop();
      if (sim && sim.stop) sim.stop();
      sim = null; variant = '';
      if (cv) { cv.remove(); cv = null; ctx = null; }
      removeEventListener('resize', onResize); removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onVis); motion.removeEventListener('change', go); watch.disconnect();
      return;
    }
    if (want === variant && cv && cv.isConnected) { if (!running) go(); return; }
    if (!cv) {
      cv = document.createElement('canvas');
      cv.className = 'mbg';
      cv.setAttribute('aria-hidden', 'true');
      cv.dataset.memBg = '';
      // behind everything the page draws (the page's background is the body's, painted under it), never in the way
      cv.style.cssText = `position:fixed;inset:0;width:100vw;height:100vh;z-index:-1;pointer-events:none;display:block;background-repeat:repeat;opacity:${AMAX}`;
      document.body.prepend(cv);
      ctx = cv.getContext('2d');
      w = 0; hh = 0;
      addEventListener('resize', onResize); addEventListener('hashchange', onHash);
      document.addEventListener('visibilitychange', onVis); motion.addEventListener('change', go);
      watch.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] });
    }
    if (sim && sim.stop) sim.stop();
    sim = null;
    colours();
    size();
    sim = LOOKS[want]();
    variant = want;
    cv.dataset.variant = want;
    // a moment into its life, so the first (and the still) frame already shows links and a lattice
    for (let i = 0; i < 18 * FPS; i++) sim.step(1 / FPS);
    go();
  }
  return {
    mount,
    get variant() { return variant; },
    get frames() { return frames; },
    get running() { return running; },
    /** For the previews: hold the loop and move time by hand, one drawn frame a call. */
    hold() { held = true; stopLoop(); },
    advance(ms) { if (sim) frame(ms / 1000); },
    release() { held = false; go(); },
  };
})();
/** The page's way in (shell.js memBgShow, on its line with await uiNeed('membg')). */
function memBgMount(v) { MBG.mount(v); }
