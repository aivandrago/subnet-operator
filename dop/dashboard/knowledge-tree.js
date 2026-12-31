// dop · Knowledge → Tree (SPEC §5.6, owner 2026-12-22): the knowledge tree as a real tree. Company → department → team →
// service → environment, repository, cloud account (and the hosts, clusters and runners the learn step found), with
// connector lines, chevrons, an icon per kind, small counters (facts · learned · to review · gaps), a health dot. The
// tree takes the whole width; a selected node opens its own page (the very page of #knowledge/node/…) in a drawer
// from the right, as the chat drawer slides in (owner 2026-12-27): on a wide screen the page makes room for it, on a
// narrower one it lies over the tree, on a phone it covers the screen. × or Esc closes it (a step of its own, so Back
// opens it again), ⤢ opens the node's page on its own, its left edge sets its width (kept in the browser). Keyboard:
// ↑ ↓ move, ← → fold and open, Enter opens the page, Esc closes the drawer, / searches. A search opens the ancestors of its matches and dims
// the rest. A Map shows the same tree as a horizontal tidy tree (plain SVG) with pan and zoom. What is selected, what
// is open, the search and Tree/Map are in the address; a click, a bulk fold and Tree/Map are steps of their own, keys
// and single folds change the address in place (as the review desk's j/k). The scroll of the tree is kept with the
// history entry by nav (data-nav-scroll), so Back and Forward find the tree as it was.
// Above the tree: the Overview's numbers, the same row of the same size (knowledgeTiles; owner 2026-12-30, 12-31).
// A big tree (past 80 nodes) folds every node with more than 12 below it until it is opened (as #213 did).
// Uses the page's helpers (h, ico, api, shell, route, knowledgeTabs, factForm, knodeBody, …), read when it runs.
(() => {
  'use strict';
  const SAT = ['repo', 'env', 'cloud'];
  const BIG = 80;
  const WIDE = 12;
  const PHONE = '(max-width:760px)';
  // one icon per kind (16 × 16, drawn by ico()); the colour per level is the Map's (KMAP_LEVEL)
  const KICON = {
    company: 'M2.5 14V3.2l6.5-1.7V14M9 5.5h4.5V14M4.6 5h2M4.6 7.6h2M4.6 10.2h2M11 8h.6M11 10.6h.6M1.5 14h13',
    department: 'M8 1.8l6 3.1-6 3.1-6-3.1zM2 8.1l6 3.1 6-3.1M2 11.1l6 3.1 6-3.1',
    team: 'M5.6 7a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4zM1.6 13.5c0-2.3 1.8-4.1 4-4.1s4 1.8 4 4.1M10.9 7.1a1.9 1.9 0 1 0 0-3.8M11.6 9.5c1.7.3 2.9 1.9 2.9 4',
    service: 'M8 1.6l5.6 3.1v6.6L8 14.4l-5.6-3.1V4.7zM2.4 4.7L8 7.8l5.6-3.1M8 7.8v6.6',
    env: 'M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM1.5 8h13M8 1.5c1.7 1.8 2.5 4 2.5 6.5s-.8 4.7-2.5 6.5C6.3 12.7 5.5 10.5 5.5 8S6.3 3.3 8 1.5',
    host: 'M2 2.5h12v4.5H2zM2 9h12v4.5H2zM4.6 4.75h.01M4.6 11.25h.01',
    cluster: 'M8 1.5l5.6 3.2v6.6L8 14.5l-5.6-3.2V4.7zM8 5.4l2.3 1.3v2.6L8 10.6 5.7 9.3V6.7z',
    repo: 'M4.5 2.5v8.5M4.5 13.5a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zM11.5 5.3a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zM11.5 5.3c0 3.2-7 2.4-7 5.4',
    cloud: 'M4.6 12.5h7a3 3 0 0 0 .4-6 4.2 4.2 0 0 0-8.1 1.1 2.5 2.5 0 0 0 .7 4.9z',
    runner: 'M5 3l8 5-8 5z',
  };
  const KCOLOUR = { company: 'var(--ink)', department: 'var(--blk-teal)', team: 'var(--o-al)', service: 'var(--run)', repo: 'var(--o-ot)', env: 'var(--o-ot)', cloud: 'var(--o-ot)', host: 'var(--o-do)', cluster: 'var(--o-do)', runner: 'var(--o-al)' };
  const CHEV = 'M6 4l4 4-4 4';
  const css = `
/* the block around the tree scrolls sideways for other pages; here it would stop the tree from staying in view */
.blk>.blkb:has(>.kt-split){overflow:visible}
.kt-split{--ktdw:min(600px,max(440px,46vw));margin:4px 0 0}
/* the drawer open on a wide screen: the page makes room for it (main's padding, set by push()); narrower, it lies over */
main:has(.kt-split){transition:padding-right .18s}
main:has(.kt-split[data-push]){padding-right:var(--ktpush,28px)}
/* as tall as the screen leaves room for: scrolled to the end of the page, the whole tree is in view */
.kt-left{position:sticky;top:62px;height:calc(100dvh - var(--toph,52px) - 110px);min-height:420px;display:flex;flex-direction:column;border:1px solid var(--line2);border-radius:12px;background:var(--panel);min-width:0;overflow:hidden}
.kt-tools{display:flex;flex-direction:column;gap:7px;padding:10px 10px 9px;border-bottom:1px solid var(--line2);background:var(--panel)}
.kt-find{display:flex;gap:8px;align-items:center}
.kt-find input[type=search]{flex:1;min-width:0;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--sunk);color:var(--ink)}
.kt-find input[type=search]:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.kt-find kbd{font:11px var(--mono);padding:1px 5px;border:1px solid var(--line);border-radius:5px;color:var(--ink2)}
.kt-only{display:flex;align-items:center;gap:5px;font-size:12.5px;color:var(--ink2);white-space:nowrap}
.kt-bar{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;font-size:12.5px;color:var(--ink2)}
.kt-bar .seg{display:inline-flex;gap:2px;background:var(--sunk);border:1px solid var(--line2);border-radius:8px;padding:2px;margin:0}
.kt-bar .seg button{border:0;background:none;color:var(--ink2);font-size:12px;padding:2px 8px;border-radius:6px;cursor:pointer}
.kt-bar .seg button[aria-pressed=true]{background:var(--panel);color:var(--ink);box-shadow:var(--sh)}
.kt-bar .seg button:focus-visible{outline:2px solid var(--focus);outline-offset:0}
.kt-bar .kt-sum{margin-left:auto;white-space:nowrap}
.kt-bar .linkish{border:0;background:none;padding:0;color:var(--focus);font:inherit;font-size:12.5px;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.kt-bar .linkish:focus-visible{outline:2px solid var(--focus);outline-offset:2px;border-radius:3px}
.kt-scroll{flex:1;overflow:auto;padding:6px 4px 14px;overscroll-behavior:contain;position:relative}
.kt-scroll:focus-visible{outline:none}
.kt-rows{--kt-line:color-mix(in srgb,var(--ink) 30%,transparent);min-width:max-content;padding-right:6px}
.kt-row{display:flex;align-items:flex-start;position:relative;border-radius:7px;cursor:pointer;padding:0 6px 0 4px;outline:none}
.kt-row:hover{background:var(--hov)}
.kt-row[aria-selected=true]{background:var(--sel);box-shadow:inset 3px 0 0 var(--focus)}
.kt-row:focus-visible{box-shadow:inset 0 0 0 2px var(--focus)}
.kt-row[data-dim]{opacity:.55}
.kt-g{display:flex;flex:none;align-self:stretch}
.kt-g i{width:20px;flex:none;position:relative}
.kt-g i.v::before,.kt-g i.tee::before{content:"";position:absolute;left:9px;top:0;bottom:0;border-left:1.5px solid var(--kt-line)}
.kt-g i.tee::after{content:"";position:absolute;left:9px;top:16px;width:10px;border-top:1.5px solid var(--kt-line)}
.kt-g i.end::before{content:"";position:absolute;left:9px;top:0;height:16px;width:10px;border-left:1.5px solid var(--kt-line);border-bottom:1.5px solid var(--kt-line);border-bottom-left-radius:7px}
.kt-chev{flex:none;width:20px;height:32px;display:grid;place-items:center;border:0;background:none;padding:0;color:var(--ink2);cursor:pointer;border-radius:5px}
.kt-chev svg{transition:transform .12s ease}.kt-row[aria-expanded=true]>.kt-chev svg{transform:rotate(90deg)}
.kt-chev:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 8%,transparent)}
.kt-chev.none{cursor:inherit}.kt-chev.none::before{content:"";width:4px;height:4px;border-radius:50%;background:var(--kt-line)}
.kt-ic{flex:none;width:22px;height:32px;display:grid;place-items:center;color:var(--c)}
.kt-main{min-width:0;padding-left:4px}
.kt-line{display:flex;align-items:center;gap:8px;min-height:32px;white-space:nowrap}
.kt-name{color:var(--ink);text-decoration:none;font-weight:500}
.kt-row[data-kind=company] .kt-name,.kt-row[data-kind=department] .kt-name{font-weight:600}
.kt-name:hover{text-decoration:underline}
.kt-name mark{background:color-mix(in srgb,var(--you) 38%,transparent);color:inherit;border-radius:3px;padding:0 1px}
.kt-sub{font:12px var(--mono);color:var(--ink2)}
.kt-chips{display:inline-flex;gap:4px}
.kt-chip{font-size:11.5px;line-height:18px;padding:0 7px;border-radius:9px;background:color-mix(in srgb,var(--ink) 7%,transparent);color:var(--ink2);white-space:nowrap}
.kt-chip.rev{background:var(--youbg);color:var(--yout)}
.kt-chip.gap{background:color-mix(in srgb,var(--blk-amber) 16%,transparent);color:var(--ink)}
.kt-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--you);box-shadow:0 0 0 2px color-mix(in srgb,var(--you) 25%,transparent)}
.kt-dot.bad{background:var(--bad);box-shadow:0 0 0 2px color-mix(in srgb,var(--bad) 25%,transparent)}
.kt-below{font-size:11.5px;color:var(--ink2)}
.kt-act{display:inline-flex;gap:8px;opacity:0;font-size:12px}
.kt-act a{color:var(--focus)}
.kt-row:hover .kt-act,.kt-row[aria-selected=true] .kt-act,.kt-row:focus-within .kt-act{opacity:1}
.kt-depw{display:grid;grid-template-rows:0fr;transition:grid-template-rows .14s ease .4s}
.kt-row:hover .kt-depw{grid-template-rows:1fr}.kt-row[aria-selected=true] .kt-depw{grid-template-rows:1fr;transition-delay:0s}
.kt-deps{overflow:hidden;font-size:12px;color:var(--ink2);white-space:nowrap}
.kt-deps>span{display:inline-block;padding:0 0 6px}
.kt-deps a{color:var(--ink2);text-decoration:underline;text-decoration-color:var(--kt-line)}
.kt-deps a:hover{color:var(--ink)}
.kt-none{padding:14px;color:var(--ink2)}
/* the drawer: the chat drawer's place, width, edge, shadow and slide (app.css .sidechat.drawer) */
.kt-pane{position:fixed;top:var(--toph,52px);right:0;bottom:0;width:min(var(--ktdw),100vw);box-sizing:border-box;margin:0;z-index:6;display:flex;flex-direction:column;background:var(--bg);border-left:1px solid var(--line);box-shadow:-8px 0 24px rgba(0,0,0,.12);visibility:hidden;transform:translateX(105%);transition:transform .18s,visibility .18s}
/* visible at once when it opens (a field in it can take the focus right away), hidden only once it slid out */
.kt-pane.open{visibility:visible;transform:none;transition:transform .18s,visibility 0s}
.kt-pane.still{transition:none}
.kt-dh{display:flex;align-items:center;gap:6px;padding:10px 14px 8px 18px;border-bottom:1px solid var(--line2)}
.kt-dh .lbl{margin:0;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kt-dh .btn{display:inline-grid;place-items:center;min-width:30px;padding:2px 9px;text-decoration:none}
.kt-db{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:12px 16px 24px 18px}
.kt-pane [data-knode-open]{display:none} /* ⤢ in the drawer's head opens the page on its own */
.kt-rz{position:absolute;left:-5px;top:0;bottom:0;width:10px;cursor:col-resize;outline:none;touch-action:none;z-index:1}
.kt-rz::before{content:"";position:absolute;left:3px;top:calc(50% - 22px);width:4px;height:44px;border-radius:2px;background:transparent}
.kt-rz:hover::before,.kt-rz:focus-visible::before,.kt-rz.drag::before{background:var(--focus)}
.kt-pane .kt-add{border:1px solid var(--line2);border-radius:12px;background:var(--panel);padding:10px 12px;margin:0 0 14px}
.kt-pane .kt-add .kquick{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.kt-pane .kt-add [data-fact-text]{flex:1 1 260px;min-width:0}
.kt-pane .kt-add>p{margin:6px 0 0}
.kt-pane .knode-grid{grid-template-columns:minmax(0,1fr)}
.kt-pane .kt-add[hidden]{display:none}
.kt-pane .knode-h{margin-bottom:6px}
.kt-pane .kpane-line{margin:0 0 12px;color:var(--ink2);font-size:13.5px}
.kt-pane .kpane-links{margin:0 0 12px}.kt-pane .kpane-links>summary{cursor:pointer;color:var(--ink2);font-size:13.5px;padding:4px 0}
.kt-pane .kpane-links>summary:focus-visible{outline:2px solid var(--focus);outline-offset:2px;border-radius:4px}
.kt-pane .knode-tog{display:inline-flex}.kt-pane .knode-sph:not(.open) .fmap-s{display:none}.kt-pane .knode-sph{position:static;max-height:none}
.kt-pane .knode-tiles{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
.kt-pane .kt-wait{color:var(--ink2);padding:18px 4px}
.kt-map{position:relative;flex:1;min-height:0;overflow:hidden;cursor:grab;touch-action:none;outline:none}
.kt-map.drag{cursor:grabbing}
.kt-map:focus-visible{box-shadow:inset 0 0 0 2px var(--focus)}
.kt-map svg{display:block;width:100%;height:100%}
.kt-map .lk{fill:none;stroke:var(--kt-line,currentColor);stroke-width:1.3}
.kt-map .mn{cursor:pointer}
.kt-map .mn circle.c{fill:var(--panel);stroke:var(--c);stroke-width:2}
.kt-map .mn.shut circle.c{fill:var(--c)}
.kt-map .mn text{font:var(--kt-fs,12.5px) var(--sans);fill:var(--ink);paint-order:stroke;stroke:var(--panel);stroke-width:4px;stroke-linejoin:round}
.kt-map .mn tspan.b{font-size:.88em;fill:var(--ink2);font-weight:400}
.kt-map.tight .mn:not(.in):not(.sel):not(.hit) text.t{display:none}
.kt-map .mn.in text.t{text-anchor:end}
.kt-map .mn.sel circle.r{fill:none;stroke:var(--focus);stroke-width:2.5}
.kt-map .mn.dim{opacity:.45}
.kt-map .mn.hit text.t{font-weight:700}
.kt-map .mn circle.h{fill:var(--you)}.kt-map .mn circle.h.bad{fill:var(--bad)}
.kt-mapctl{position:absolute;right:10px;bottom:10px;display:flex;gap:4px}
.kt-mapctl button{width:30px;height:30px;border-radius:8px;border:1px solid var(--line);background:var(--panel);color:var(--ink);cursor:pointer;font-size:15px;line-height:1}
.kt-mapctl button:focus-visible{outline:2px solid var(--focus)}
.kt-showseg{margin-left:auto}
@media (max-width:760px){
  .kt-pane{top:0;width:100vw;border-left:0;z-index:7}
  .kt-left{position:static;height:auto;min-height:0;border-radius:10px;overflow:visible}
  .kt-tools{border-radius:10px 10px 0 0}
  .kt-scroll{overflow:visible;padding-bottom:8px}
  .kt-rows{min-width:0}
  .kt-line{white-space:normal;flex-wrap:wrap;row-gap:2px;padding:6px 0}
  .kt-act{display:none}.kt-row[aria-selected=true] .kt-act{display:inline-flex}
  .kt-rz,.kt-showseg,.kt-find kbd{display:none}
  .kt-pane .kt-add .kquick>*{width:100%}
}
@media (prefers-reduced-motion:reduce){.kt-depw,.kt-chev svg,.kt-pane,.kt-pane.open,main:has(.kt-split){transition:none}}
`;
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

  // ---------------------------------------------------------------- data
  const S = { sig: '', v: null, byId: new Map(), kids: new Map(), parent: new Map(), depth: new Map(), under: new Map(), gaps: new Map(), deps: new Map(), need: new Map(), roots: [], big: false,
    st: null, root: null, h2: null, rows: null, scroll: null, find: null, only: null, sum: null, pane: null, paneBody: null, addBox: null, paneKey: '', addKey: '', paneSeq: 0,
    flat: [], match: new Set(), qanc: new Set(), drawn: '', drawMs: 0, map: null, mz: null, mapKey: '', moveT: 0 };
  const isSat = (n) => SAT.includes(n.kind);
  function index(v, gaps) {
    S.v = v;
    S.byId = new Map(v.nodes.map((n) => [n.id, n]));
    S.kids = new Map(); S.parent = new Map(); S.depth = new Map(); S.under = new Map();
    const order = (xs) => xs.slice().sort((a, b) => Number(isSat(a)) - Number(isSat(b)));
    for (const n of v.nodes) S.kids.set(n.id, order(n.children.map((c) => S.byId.get(c)).filter(Boolean)));
    for (const n of v.nodes) for (const c of S.kids.get(n.id)) S.parent.set(c.id, n.id);
    // roots: the companies and org units first, then services and what the learn step found without a parent
    const roots = v.nodes.filter((n) => !n.parent || !S.byId.has(n.parent));
    S.roots = [...roots.filter((n) => !['service', 'host', 'cluster', 'runner'].includes(n.kind)), ...roots.filter((n) => ['service', 'host', 'cluster', 'runner'].includes(n.kind))];
    const walk = (n, d) => { S.depth.set(n.id, d); let k = 0; for (const c of S.kids.get(n.id)) k += 1 + walk(c, d + 1); S.under.set(n.id, k); return k; };
    for (const r of S.roots) walk(r, 0);
    S.big = v.nodes.length > BIG;
    // gaps (SPEC §5.6.13): open questions per node; a satellite's also count on its service, as its facts do
    S.gaps = new Map();
    for (const g of (gaps && gaps.nodes) || []) {
      if (!g.open) continue;
      S.gaps.set(g.node, (S.gaps.get(g.node) || 0) + g.open);
      const svc = g.node.includes('/') ? g.node.slice(0, g.node.indexOf('/')) : null;
      if (svc && S.byId.has(svc)) S.gaps.set(svc, (S.gaps.get(svc) || 0) + g.open);
    }
    S.deps = new Map(); S.need = new Map();
    for (const s of v.services || []) {
      const id = `service:${s.name}`;
      S.deps.set(id, (s.dependsOn || []).map((d) => `service:${d}`));
      for (const d of s.dependsOn || []) { const k = `service:${d}`; S.need.set(k, [...(S.need.get(k) || []), id]); }
    }
  }
  const kidsOf = (id) => S.kids.get(id) || [];
  const titleOf = (id) => (S.byId.get(id) || { title: id.replace(/^[a-z]+:/, '') }).title;

  // ---------------------------------------------------------------- the state in the address
  const split = (s) => (s ? s.split(',').filter(Boolean) : []);
  function readState() {
    const r = route();
    const arg = r.arg || '';
    const q = new URLSearchParams(r.q.replace(/^\?/, ''));
    const x = q.get('x') || '';
    return { sel: arg.startsWith('tree/') ? arg.slice(5) : '', x: /^(all|0|[1-9])$/.test(x) ? x : '', open: new Set(split(q.get('open'))), shut: new Set(split(q.get('shut'))),
      find: q.get('find') || '', only: q.get('only') === '1', show: q.get('show') === 'map' ? 'map' : 'tree', add: q.get('add') === '1',
      // the tab of the node beside the tree and a section of its facts (knowledge.js knodeWant reads them)
      tab: q.get('tab') || '', sec: q.get('sec') || '' };
  }
  function hrefOf(st) {
    const q = new URLSearchParams();
    if (st.x) q.set('x', st.x);
    if (st.open.size) q.set('open', [...st.open].join(','));
    if (st.shut.size) q.set('shut', [...st.shut].join(','));
    if (st.find) q.set('find', st.find);
    if (st.only) q.set('only', '1');
    if (st.show === 'map') q.set('show', 'map');
    if (st.add) q.set('add', '1');
    if (st.tab) q.set('tab', st.tab);
    if (st.sec) q.set('sec', st.sec);
    const qs = q.toString();
    return `#knowledge/tree${st.sel ? `/${encodeURIComponent(st.sel)}` : ''}${qs ? `?${qs}` : ''}`;
  }
  /**
   * The state into the address: a step of its own (`push`: a selection, a bulk fold, Tree/Map; the page is not drawn
   * anew, view() changes it in place) or the same entry (keys, a single fold, the search).
   */
  function write(push) {
    const want = hrefOf(S.st);
    if (want === location.hash) return;
    if (push) location.hash = want; else history.replaceState(history.state, '', want);
  }

  // ---------------------------------------------------------------- folds
  function baseOpen(n) {
    const ks = kidsOf(n.id);
    if (!ks.length) return false;
    const x = S.st.x;
    if (x === 'all') return true;
    if (x === '0') return false;
    if (x) return S.depth.get(n.id) < Number(x);
    if (n.kind === 'service' || isSat(n)) return false; // its repositories and environments stay folded
    return !(S.big && ks.length > WIDE);
  }
  const isOpen = (n) => kidsOf(n.id).length > 0 && !S.st.shut.has(n.id) && (S.qanc.has(n.id) || S.st.open.has(n.id) || baseOpen(n));
  function setOpen(n, want) {
    const st = S.st;
    st.open.delete(n.id); st.shut.delete(n.id);
    const dflt = baseOpen(n) || S.qanc.has(n.id);
    if (want && !dflt) st.open.add(n.id);
    if (!want && dflt) st.shut.add(n.id);
  }
  /** Every fold above `id` opened, so the row is on screen. */
  function reveal(id) {
    let changed = false;
    for (let p = S.parent.get(id); p; p = S.parent.get(p)) { const n = S.byId.get(p); if (n && !isOpen(n)) { setOpen(n, true); changed = true; } }
    return changed;
  }
  function search() {
    const q = S.st.find.trim().toLowerCase();
    S.match = new Set(); S.qanc = new Set();
    if (!q) return;
    for (const n of S.v.nodes) if (`${n.title} ${n.name}`.toLowerCase().includes(q)) S.match.add(n.id);
    for (const id of S.match) for (let p = S.parent.get(id); p && !S.qanc.has(p); p = S.parent.get(p)) S.qanc.add(p);
  }

  // ---------------------------------------------------------------- rows
  // the node in the drawer ('' when it is closed), and the row the keys start from (the last one selected, else the first)
  const selId = () => (S.st.sel && S.byId.has(S.st.sel) ? S.st.sel : '');
  const curId = () => selId() || (S.cur && S.byId.has(S.cur) ? S.cur : (S.roots[0] || {}).id);
  function marked(text) {
    const q = S.st.find.trim();
    const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
    return i < 0 ? text : [text.slice(0, i), h('mark', {}, text.slice(i, i + q.length)), text.slice(i + q.length)];
  }
  function health(n) {
    const m = n.marks || {};
    const gaps = S.gaps.get(n.id) || 0;
    const bad = [m.expired ? many(m.expired, 'expired fact') : '', m.failed ? `docs import failed (${m.failed})` : ''].filter(Boolean);
    const warn = [m.blanks ? many(m.blanks, 'starter fact', 'starter facts') + ' to fill in' : '', gaps ? many(gaps, 'open question') : ''].filter(Boolean);
    if (!bad.length && !warn.length) return null;
    const why = [...bad, ...warn].join(' · ');
    return h('span', { class: `kt-dot${bad.length ? ' bad' : ''}`, role: 'img', 'aria-label': why, title: why, 'data-health': bad.length ? 'bad' : 'warn' });
  }
  function chips(n) {
    const c = n.kind === 'service' ? n.total : n.own;
    const m = n.marks || {};
    const g = S.gaps.get(n.id) || 0;
    const chip = (t, cls, title) => h('span', { class: `kt-chip${cls ? ` ${cls}` : ''}`, ...(title ? { title } : {}) }, t);
    return h('span', { class: 'kt-chips', 'data-counts': `${c.confirmed}/${c.proposed}/${c.chunks}` },
      c.confirmed ? chip(many(c.confirmed, 'fact'), '', n.kind === 'service' ? 'confirmed facts, its repositories and environments included' : 'confirmed facts') : null,
      m.learned ? chip(`${m.learned} learned`, '', 'learned from finished work or proposed by an agent') : null,
      c.proposed ? chip(`${c.proposed} to review`, 'rev') : null,
      g ? chip(many(g, 'gap'), 'gap', 'questions tasks had to ask a person, still open') : null,
      c.chunks ? chip(`${c.chunks} doc ${c.chunks === 1 ? 'chunk' : 'chunks'}`) : null);
  }
  function depsLine(n) {
    const out = S.deps.get(n.id) || [];
    const inn = S.need.get(n.id) || [];
    if (!out.length && !inn.length) return null;
    const link = (id) => h('a', { href: `#knowledge/tree/${encodeURIComponent(id)}`, 'data-dep': id, tabindex: -1 }, titleOf(id));
    const list = (ids) => ids.map((id, i) => [i ? ', ' : '', link(id)]);
    return h('div', { class: 'kt-depw' }, h('div', { class: 'kt-deps', 'data-tree-deps': n.id }, h('span', {},
      out.length ? ['depends on → ', list(out)] : null, out.length && inn.length ? ' · ' : null, inn.length ? ['needed by ← ', list(inn)] : null)));
  }
  function row(n, d, guides, last, sel, cur, dim) {
    const ks = kidsOf(n.id);
    const open = ks.length ? isOpen(n) : false;
    const label = KIND_LABEL[n.kind] || n.kind;
    return h('div', { class: 'kt-row', role: 'treeitem', 'data-node': n.id, 'data-kind': n.kind, 'aria-level': String(d + 1), 'aria-expanded': ks.length ? String(open) : null,
      'aria-selected': String(sel), tabindex: cur ? '0' : '-1', ...(dim ? { 'data-dim': '' } : {}), ...(S.match.has(n.id) ? { 'data-hit': '' } : {}) },
      d ? h('span', { class: 'kt-g', 'aria-hidden': 'true' }, guides.map((g) => h('i', { class: g ? 'v' : '' })), h('i', { class: last ? 'end' : 'tee' })) : null,
      ks.length ? h('button', { type: 'button', class: 'kt-chev', tabindex: '-1', 'aria-label': `${open ? 'Fold' : 'Open'} ${n.title}`, 'data-tree-toggle': n.id, ...(S.big && ks.length > WIDE ? { 'data-tree-fold': n.id } : {}) }, ico(CHEV, 14))
        : h('span', { class: 'kt-chev none', 'aria-hidden': 'true' }),
      h('span', { class: 'kt-ic', style: `--c:${KCOLOUR[n.kind] || 'var(--o-ot)'}`, title: cap(label) }, ico(KICON[n.kind] || KICON.service, 15)),
      h('div', { class: 'kt-main' },
        h('div', { class: 'kt-line' },
          h('a', { class: 'kt-name', href: knodeHref(n), 'data-knode-link': n.id, tabindex: '-1' }, h('span', { class: 'sr' }, `${label} `), marked(n.title)),
          isSat(n) ? h('span', { class: 'kt-sub' }, n.name) : null,
          chips(n), health(n),
          ks.length && !open ? h('span', { class: 'kt-below', 'data-tree-below': n.id }, `${S.under.get(n.id)} below`) : null,
          h('span', { class: 'kt-act' },
            n.kind === 'service' ? h('a', { href: `#knowledge/service/${encodeURIComponent(n.name)}`, 'data-service-link': n.name, tabindex: '-1', title: `${n.title}: repositories and the docs import` }, 'docs') : null,
            h('a', { href: `#knowledge/tree/${encodeURIComponent(n.id)}?add=1`, 'data-node-add-fact': n.id, tabindex: '-1', title: `Add a fact on ${n.title}` }, '+ Fact'),
            n.kind === 'team' ? h('a', { href: `#knowledge/add-service/${encodeURIComponent(n.name)}`, 'data-add-service': n.name, tabindex: '-1', title: 'A new service of this team, from a template' }, '+ Service') : null)),
        depsLine(n)));
  }
  /** The rows on screen, in order (also the order ↑ ↓ and the Map walk). */
  function visible() {
    const out = [];
    const q = !!S.st.find.trim();
    const only = q && S.st.only;
    const walk = (n, d, guides, last) => {
      if (only && !S.match.has(n.id) && !S.qanc.has(n.id)) return;
      out.push({ n, d, guides, last });
      if (!isOpen(n)) return;
      const ks = kidsOf(n.id).filter((c) => !only || S.match.has(c.id) || S.qanc.has(c.id));
      ks.forEach((c, i) => walk(c, d + 1, d ? [...guides, !last] : [], i === ks.length - 1));
    };
    for (const r of S.roots) walk(r, 0, [], true);
    return out;
  }
  function drawRows() {
    const t0 = performance.now();
    const q = !!S.st.find.trim();
    S.flat = visible();
    const sel = selId();
    const cur = curId();
    const had = document.activeElement && S.rows.contains(document.activeElement) ? document.activeElement.closest('[data-node]')?.dataset.node : null;
    S.rows.replaceChildren(...(S.flat.length ? S.flat.map((x) => row(x.n, x.d, x.guides, x.last, x.n.id === sel, x.n.id === cur, q && !S.match.has(x.n.id) && !S.qanc.has(x.n.id)))
      : [h('p', { class: 'kt-none', 'data-tree-nomatch': '' }, 'No node matches.')]));
    if (had) focusRow(had, false);
    S.drawMs = Math.round(performance.now() - t0);
    S.rows.dataset.drawMs = String(S.drawMs);
    S.sum.textContent = q ? `${many(S.match.size, 'match', 'matches')}` : `${many(S.v.nodes.length, 'node')} · ${S.flat.length} shown`;
    drawRowsSum();
  }
  const rowOf = (id) => S.rows.querySelector(`[data-node="${CSS.escape(id)}"]`);
  function focusRow(id, scroll = true) {
    if (S.st.show === 'map') { if (S.map) S.map.box.focus({ preventScroll: true }); return; }
    const r = rowOf(id);
    if (!r) return;
    for (const x of S.rows.querySelectorAll('[tabindex="0"]')) if (x !== r) x.setAttribute('tabindex', '-1');
    r.setAttribute('tabindex', '0');
    r.focus({ preventScroll: true });
    if (scroll) r.scrollIntoView({ block: 'nearest' });
  }

  // ---------------------------------------------------------------- the Map: a horizontal tidy tree
  const COLW = 230, ROWH = 26;
  function mapLayout() {
    const pos = new Map();
    let leaf = 0;
    const lay = (n, d) => {
      const ks = isOpen(n) ? kidsOf(n.id).filter((c) => !(S.st.only && S.st.find.trim()) || S.match.has(c.id) || S.qanc.has(c.id)) : [];
      let y;
      if (!ks.length) y = leaf++;
      else { const ys = ks.map((c) => lay(c, d + 1)); y = (ys[0] + ys[ys.length - 1]) / 2; }
      pos.set(n.id, { x: d * COLW, y: y * ROWH, n, open: ks.length > 0, kids: ks });
      return y;
    };
    for (const r of S.roots) { if (S.st.only && S.st.find.trim() && !S.match.has(r.id) && !S.qanc.has(r.id)) continue; lay(r, 0); leaf += 0.6; }
    return pos;
  }
  const SVGNS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs, ...kids) => { const e = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined) e.setAttribute(k, String(v)); for (const k of kids) if (k) e.append(k); return e; };
  const short = (t, n = 28) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);
  function drawMap() {
    const t0 = performance.now();
    const box = S.map.box;
    const pos = mapLayout();
    const q = !!S.st.find.trim();
    const sel = selId();
    let d = '';
    for (const p of pos.values()) for (const c of p.kids) { const k = pos.get(c.id); const mx = (p.x + k.x) / 2; d += `M${p.x + 6},${p.y}C${mx},${p.y} ${mx},${k.y} ${k.x - 6},${k.y}`; }
    const g = sv('g', { 'data-map-g': '' }, sv('path', { class: 'lk', d }));
    for (const p of pos.values()) {
      const n = p.n;
      const ks = kidsOf(n.id);
      const hl = health(n);
      const cls = ['mn', ks.length && !p.open ? 'shut' : '', p.open ? 'in' : '', n.id === sel ? 'sel' : '', q && !S.match.has(n.id) && !S.qanc.has(n.id) ? 'dim' : '', S.match.has(n.id) ? 'hit' : ''].filter(Boolean).join(' ');
      const c = n.kind === 'service' ? n.total : n.own;
      g.append(sv('g', { class: cls, transform: `translate(${p.x},${p.y})`, 'data-map-node': n.id, style: `--c:${KCOLOUR[n.kind] || 'var(--o-ot)'}` },
        sv('title', {}, document.createTextNode(`${cap(KIND_LABEL[n.kind] || n.kind)} ${n.title} · ${many(c.confirmed, 'fact')}${c.proposed ? `, ${c.proposed} to review` : ''}${hl ? ` · ${hl.title}` : ''}`)),
        n.id === sel ? sv('circle', { class: 'r', r: 9 }) : null,
        sv('circle', { class: 'c', r: n.kind === 'company' ? 6.5 : 5 }),
        hl ? sv('circle', { class: `h${hl.dataset.health === 'bad' ? ' bad' : ''}`, r: 2.6, cx: 5, cy: -5 }) : null,
        // an open node's name sits above its line, left of the dot: the links to its children leave to the right
        p.open ? sv('text', { class: 't', x: -8, y: -8 }, document.createTextNode(short(n.title, 22)))
          : sv('text', { class: 't', x: 10, dy: '0.34em' }, document.createTextNode(short(n.title)), ks.length ? sv('tspan', { class: 'b', dx: 6 }, document.createTextNode(`+${S.under.get(n.id)}`)) : null)));
    }
    const svg = sv('svg', { role: 'img', 'aria-label': `The knowledge tree as a map: ${many(pos.size, 'node')} shown` }, g);
    box.replaceChildren(svg, S.map.ctl);
    S.map.g = g; S.map.pos = pos;
    if (!S.mz || S.mapKey !== S.sig) { fitMap(); S.mapKey = S.sig; } else applyZoom();
    S.drawMs = Math.round(performance.now() - t0);
    box.dataset.drawMs = String(S.drawMs);
    const sp = pos.get(sel);
    if (sp && S.map.follow) { S.map.follow = false; centreOn(sp); }
  }
  /** The width of the Map not under the drawer (it lies over the Map below 1101 px; above, the page made room). */
  function mapW() {
    const box = S.map.box;
    const W = box.clientWidth || 800;
    if (!S.root || !S.root.hasAttribute('data-open')) return W;
    return Math.max(160, Math.min(W, innerWidth - S.pane.offsetWidth - box.getBoundingClientRect().left));
  }
  function fitMap() {
    const box = S.map.box;
    const W = mapW(), H = box.clientHeight || 600;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of S.map.pos.values()) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x + 200); y0 = Math.min(y0, p.y - 14); y1 = Math.max(y1, p.y); }
    if (!Number.isFinite(x0)) { S.mz = { k: 1, x: 20, y: 20 }; return applyZoom(); }
    const k = Math.max(0.25, Math.min(1.2, Math.min((W - 60) / (x1 - x0 + 140 || 1), (H - 60) / (y1 - y0 || 1))));
    // the root a little in from the left, the tree from the top (a small tree is not lost in the middle of a tall box)
    S.mz = { k, x: 30 + 140 * k - x0 * k, y: 30 - y0 * k };
    applyZoom();
  }
  function centreOn(p) {
    const box = S.map.box;
    const W = mapW(), H = box.clientHeight || 600;
    const sx = p.x * S.mz.k + S.mz.x, sy = p.y * S.mz.k + S.mz.y;
    if (sx < 30 || sx > W - 160 || sy < 30 || sy > H - 30) { S.mz.x = W / 3 - p.x * S.mz.k; S.mz.y = H / 2 - p.y * S.mz.k; applyZoom(); }
  }
  // the names stay at least 12 px on screen whatever the zoom; where the rows are closer than that, only open,
  // selected and found nodes keep their names (the others in their tooltip)
  const applyZoom = () => {
    if (!S.map || !S.map.g) return;
    S.map.g.setAttribute('transform', `translate(${S.mz.x},${S.mz.y}) scale(${S.mz.k})`);
    S.map.box.style.setProperty('--kt-fs', `${Math.max(12.5, 13 / S.mz.k).toFixed(2)}px`);
    S.map.box.classList.toggle('tight', ROWH * S.mz.k < 14);
  };
  function zoomAt(f, cx, cy) {
    const k = Math.max(0.15, Math.min(3, S.mz.k * f));
    S.mz.x = cx - ((cx - S.mz.x) * k) / S.mz.k; S.mz.y = cy - ((cy - S.mz.y) * k) / S.mz.k; S.mz.k = k;
    applyZoom();
  }
  function buildMap() {
    const box = h('div', { class: 'kt-map', tabindex: '0', 'data-ktree-map': '', role: 'group', 'aria-label': 'Map of the tree: drag to move, the wheel or + and − zoom, ↑ ↓ move, Enter opens' });
    const ctl = h('div', { class: 'kt-mapctl' },
      h('button', { type: 'button', 'aria-label': 'Zoom in', 'data-map-zoom': 'in', onclick: () => zoomAt(1.25, box.clientWidth / 2, box.clientHeight / 2) }, '+'),
      h('button', { type: 'button', 'aria-label': 'Zoom out', 'data-map-zoom': 'out', onclick: () => zoomAt(0.8, box.clientWidth / 2, box.clientHeight / 2) }, '−'),
      h('button', { type: 'button', 'aria-label': 'Fit the tree', 'data-map-fit': '', onclick: () => fitMap() }, '⤢'));
    S.map = { box, ctl, g: null, pos: new Map(), follow: true };
    box.addEventListener('wheel', (e) => { e.preventDefault(); const r = box.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    let drag = null;
    box.addEventListener('pointerdown', (e) => { if (e.button !== 0 || e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY, mx: S.mz.x, my: S.mz.y, moved: false }; });
    box.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) { drag.moved = true; box.setPointerCapture(e.pointerId); box.classList.add('drag'); }
      S.mz.x = drag.mx + dx; S.mz.y = drag.my + dy; applyZoom();
    });
    const end = (e) => { if (drag && drag.moved) { box.classList.remove('drag'); try { box.releasePointerCapture(e.pointerId); } catch { /* not captured */ } } setTimeout(() => { drag = null; }, 0); };
    box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
    box.addEventListener('click', (e) => {
      if (drag && drag.moved) return;
      const g = e.target.closest('[data-map-node]');
      if (g) select(g.dataset.mapNode, { push: true, follow: false });
    });
    box.addEventListener('dblclick', (e) => { const g = e.target.closest('[data-map-node]'); const n = g && S.byId.get(g.dataset.mapNode); if (n && kidsOf(n.id).length) toggle(n); });
    box.addEventListener('keydown', keys);
    // the drawer opening or closing changes the Map's width: the drawing stays where it is (it hangs from the left),
    // and only a selected node that would end up out of sight is brought back into view
    let rzT = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(rzT);
      rzT = requestAnimationFrame(() => { if (!S.map.g || S.st.show !== 'map' || !box.isConnected) return; const p = S.map.pos.get(selId()); if (p) centreOn(p); });
    }).observe(box);
    return box;
  }

  // ---------------------------------------------------------------- the node beside the tree
  function drawPane(force) {
    const id = selId();
    const n = id && S.byId.get(id);
    if (!n) { showDrawer(false); S.paneKey = ''; S.addBox.hidden = true; delete S.root.dataset.add; return; }
    S.dkind.textContent = cap(KIND_LABEL[n.kind] || n.kind);
    S.dkind.title = n.title;
    S.dopen.href = knodeHref(n);
    S.dopen.setAttribute('aria-label', `Open the page of ${n.title} on its own`);
    showDrawer(true);
    const addKey = `${id}|${S.st.add}`;
    if (S.addKey !== addKey) {
      S.addKey = addKey;
      S.addBox.replaceChildren(h('div', { class: 'muted small', style: 'margin:0 0 6px' }, 'Add a fact on ', h('b', {}, n.title)), factForm(factNodes(S.v.nodes), id, { focus: S.st.add }), quickHint());
    }
    // "Add a fact" only when asked for (+ Fact on the row or beside "Ask about this")
    S.addBox.hidden = !S.st.add;
    if (S.st.add) S.root.dataset.add = ''; else delete S.root.dataset.add;
    // the same node: only its tab or section may have changed (a tab click, Back, Forward)
    if (S.paneKey === id && !force) { knodeSync(); return; }
    const was = S.paneKey;
    S.paneKey = id;
    const seq = ++S.paneSeq;
    // the node shown before the drawer closed keeps its page while it is read again
    if (was !== id && S.paneShown !== id) S.paneBody.replaceChildren(h('p', { class: 'kt-wait', 'data-kt-loading': '' }, `Loading ${n.title}…`));
    if (was !== id) S.db.scrollTop = 0;
    S.paneShown = id;
    const m = /^#knowledge\/node\/([a-z]+)\/(.+)$/.exec(knodeHref(n));
    knodeBody(m[1], decodeURIComponent(m[2]), { pane: true, onAdd: () => select(id, { add: true, focus: false }) }).then((r) => {
      if (seq !== S.paneSeq || r.same) return;
      S.paneBody.replaceChildren(...[r.el].flat(Infinity).filter(Boolean));
    }).catch((e) => { if (seq === S.paneSeq && e.message !== 'sign in') S.paneBody.replaceChildren(h('div', { class: 'kill' }, e.message)); });
  }
  const phone = () => matchMedia(PHONE).matches;
  /** The drawer in or out; a page drawn anew (Back to the tree, a reload) finds it open without the slide. */
  function showDrawer(on) {
    const was = S.pane.classList.contains('open');
    if (on !== was) S.pane.classList.toggle('still', !S.root.isConnected);
    S.pane.classList.toggle('open', on);
    S.pane.inert = !on;
    if (on) S.root.dataset.open = ''; else delete S.root.dataset.open;
    push();
  }
  /**
   * Room for the open drawer on a wide screen (past 1100 px, as the knowledge chat): main's right padding grows just
   * enough that nothing of the page lies under it; narrower, the drawer lies over the tree.
   */
  function push() {
    if (!S.root) return;
    const main = S.root.closest('main');
    const on = !!main && S.root.hasAttribute('data-open') && innerWidth > 1100;
    if (!on) { delete S.root.dataset.push; return; }
    const base = parseFloat(getComputedStyle(main).paddingLeft) || 28;
    const pad = Math.max(base, Math.round(main.getBoundingClientRect().right - (innerWidth - S.pane.offsetWidth) + 20));
    main.style.setProperty('--ktpush', `${pad}px`);
    S.root.dataset.push = '';
  }
  addEventListener('resize', () => { if (S.root && S.root.isConnected) push(); });
  /** × or Esc: the drawer closes (a step of its own: Back opens it again), the tree has the whole width, the row keeps the focus. */
  function close() {
    const id = selId();
    if (!id) return;
    Object.assign(S.st, { sel: '', add: false, tab: '', sec: '' });
    S.drawn = '';
    write(true);
    if (S.st.show === 'map' && S.map) { if (S.map.g) litMap(''); } else lit('');
    drawPane();
    focusRow(id, false);
  }

  // ---------------------------------------------------------------- what a person does
  /** Selects a node: the address (a new entry when `push`), the row lit and in view, the pane shows it (later when moved by keys). */
  function select(id, o = {}) {
    if (!S.byId.has(id)) return;
    const st = S.st;
    const again = st.sel === id && st.add === !!o.add;
    // another node opens on Facts
    if (st.sel !== id) { st.tab = ''; st.sec = ''; }
    st.sel = id; st.add = !!o.add;
    S.cur = id;
    const opened = reveal(id);
    S.drawn = ''; // the rows lit in place: the next visit of an address draws again
    write(o.push && !again);
    if (S.st.show === 'map' && S.map) {
      // a click on the Map keeps it where it is (a double click lands on the same node); keys and links bring the node into view
      S.map.follow = o.follow !== false;
      if (opened || !S.map.g) draw(); else litMap(id);
    } else if (opened) draw(); else lit(id);
    if (o.focus !== false) focusRow(id);
    clearTimeout(S.moveT);
    if (o.soon) S.moveT = setTimeout(() => drawPane(), 220); else drawPane(again && o.add);
  }
  function lit(id) {
    for (const r of S.rows.querySelectorAll('[aria-selected=true]')) if (r.dataset.node !== id) { r.setAttribute('aria-selected', 'false'); r.setAttribute('tabindex', '-1'); }
    const r = rowOf(id);
    if (r) { r.setAttribute('aria-selected', 'true'); r.setAttribute('tabindex', '0'); }
  }
  function litMap(id) {
    for (const g of S.map.box.querySelectorAll('[data-map-node].sel')) { g.classList.remove('sel'); g.querySelector('circle.r')?.remove(); }
    const g = S.map.box.querySelector(`[data-map-node="${CSS.escape(id)}"]`);
    if (g) { g.classList.add('sel'); g.insertBefore(sv('circle', { class: 'r', r: 9 }), g.querySelector('circle.c')); }
    const p = S.map.pos.get(id);
    if (p && S.map.follow) { S.map.follow = false; centreOn(p); }
  }
  function toggle(n, want) {
    setOpen(n, want === undefined ? !isOpen(n) : want);
    write(false);
    draw();
    focusRow(n.id, false);
  }
  function bulk(x) {
    Object.assign(S.st, { x, open: new Set(), shut: new Set() });
    write(true);
    draw();
  }
  function setShow(show) {
    if (S.st.show === show) return;
    S.st.show = show;
    write(true);
    build(); draw();
  }
  function draw() {
    if (S.st.show === 'map') { if (S.map) drawMap(); drawRowsHidden(); } else drawRows();
    S.drawn = `${S.sig}|${hrefOf({ ...S.st, tab: '', sec: '' })}`;
  }
  // in Map view the rows are not on screen; the counts in the bar still follow
  function drawRowsHidden() {
    S.flat = visible();
    const q = !!S.st.find.trim();
    S.sum.textContent = q ? many(S.match.size, 'match', 'matches') : `${many(S.v.nodes.length, 'node')} · ${S.flat.length} shown`;
  }
  function keys(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && selId() && !e.target.closest('input, textarea, select')) { e.preventDefault(); close(); return; }
    const cur = curId();
    const i = S.flat.findIndex((x) => x.n.id === cur);
    const at = S.flat[i];
    const go = (j) => { const x = S.flat[Math.max(0, Math.min(S.flat.length - 1, j))]; if (x) select(x.n.id, { soon: true }); };
    const n = at && at.n;
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(S.flat.length - 1);
    else if (e.key === 'ArrowRight' && n) { if (kidsOf(n.id).length && !isOpen(n)) toggle(n, true); else if (isOpen(n)) go(i + 1); else return; }
    else if (e.key === 'ArrowLeft' && n) { if (isOpen(n)) toggle(n, false); else if (S.parent.get(n.id)) select(S.parent.get(n.id), { soon: true }); else return; }
    else if (e.key === 'Enter' && n && !e.target.closest('a, button, input')) location.hash = knodeHref(n);
    else if (e.key === ' ' && n && kidsOf(n.id).length && !e.target.closest('a, button, input')) toggle(n);
    else return;
    e.preventDefault();
  }
  function rowClick(e) {
    const r = e.target.closest('[data-node]');
    if (!r) return;
    const id = r.dataset.node;
    const n = S.byId.get(id);
    const a = e.target.closest('a');
    if (e.target.closest('[data-tree-toggle]')) { e.preventDefault(); toggle(n); return; }
    if (a && (a.hasAttribute('data-service-link') || a.hasAttribute('data-add-service'))) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // a new tab: the link as it is
    if (a && a.hasAttribute('data-node-add-fact')) { e.preventDefault(); select(id, { push: true, add: true, focus: false }); return; }
    if (a && a.hasAttribute('data-dep')) { e.preventDefault(); select(a.dataset.dep, { push: true }); return; }
    // a phone too: the drawer covers the screen, × or Back comes back to the tree
    e.preventDefault();
    select(id, { push: true });
  }

  // ---------------------------------------------------------------- the page
  function build() {
    const st = S.st;
    if (!S.root) {
      S.rows = h('div', { class: 'kt-rows', role: 'tree', 'aria-label': 'Knowledge tree', 'data-tree': '' });
      S.rows.addEventListener('click', rowClick);
      S.rows.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-node]'); const n = r && S.byId.get(r.dataset.node); if (n && kidsOf(n.id).length && !e.target.closest('a, button')) toggle(n); });
      S.rows.addEventListener('keydown', keys);
      S.scroll = h('div', { class: 'kt-scroll', 'data-nav-scroll': 'ktree' }, S.rows);
      let fT;
      S.find = h('input', { type: 'search', placeholder: 'Search the tree', 'aria-label': 'Search the tree', 'data-tree-find': '', autocomplete: 'off' });
      S.find.addEventListener('input', () => { clearTimeout(fT); fT = setTimeout(() => { S.st.find = S.find.value.trim(); search(); for (const id of S.qanc) S.st.shut.delete(id); write(false); draw(); }, 120); });
      S.find.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { if (S.find.value) { S.find.value = ''; S.find.dispatchEvent(new Event('input')); } else focusRow(curId()); e.preventDefault(); }
        if (e.key === 'Enter' || e.key === 'ArrowDown') { e.preventDefault(); clearTimeout(fT); S.st.find = S.find.value.trim(); search(); draw(); const first = S.flat.find((x) => S.match.has(x.n.id)) || S.flat[0]; if (first) select(first.n.id, { push: e.key === 'Enter' }); }
      });
      S.only = h('input', { type: 'checkbox', 'data-tree-only': '' });
      S.only.addEventListener('change', () => { S.st.only = S.only.checked; write(false); draw(); });
      const lv = h('div', { class: 'seg', role: 'group', 'aria-label': 'Open to level', 'data-tree-levels': '' }, ['1', '2', '3', '4'].map((x) => h('button', { type: 'button', 'data-tree-level': x, title: `Open to level ${x}`, onclick: () => bulk(x) }, x)));
      S.showSeg = h('div', { class: 'seg kt-showseg', role: 'group', 'aria-label': 'Show as', 'data-tree-show': '' },
        h('button', { type: 'button', 'data-tree-as': 'tree', onclick: () => setShow('tree') }, 'Tree'), h('button', { type: 'button', 'data-tree-as': 'map', onclick: () => setShow('map') }, 'Map'));
      S.sum = h('span', { class: 'kt-sum', 'data-tree-sum': '' });
      S.levels = lv;
      const tools = h('div', { class: 'kt-tools' },
        h('div', { class: 'kt-find' }, S.find, h('kbd', { title: 'Press / to search' }, '/'), h('label', { class: 'kt-only', title: 'Hide the rows that do not match' }, S.only, 'only matches')),
        h('div', { class: 'kt-bar' },
          h('button', { type: 'button', class: 'linkish', 'data-tree-all': 'open', onclick: () => bulk('all') }, 'Expand all'),
          h('button', { type: 'button', class: 'linkish', 'data-tree-all': 'fold', onclick: () => bulk('0') }, 'Collapse all'),
          h('span', {}, 'Level'), lv, S.showSeg),
        h('div', { class: 'kt-bar' }, S.sum));
      S.left = h('div', { class: 'kt-left' }, tools, S.scroll);
      const rz = h('div', { class: 'kt-rz', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Width of the drawer', tabindex: '0', 'data-tree-resize': '' });
      S.rz = rz;
      S.addBox = h('div', { class: 'kt-add', 'data-fact-box': '', hidden: '' });
      S.paneBody = h('div', { 'data-kt-node': '' });
      // the drawer's head as the chat drawer's: what it is, ⤢ (the page on its own) and × (close)
      S.dkind = h('p', { class: 'lbl', 'data-tree-drawer-kind': '' });
      S.dopen = h('a', { class: 'btn', 'data-tree-drawer-open': '', title: 'Open the page on its own, with its sphere' }, '⤢');
      const shut = h('button', { type: 'button', class: 'btn', 'data-tree-drawer-close': '', title: 'Close (Esc)', 'aria-label': 'Close the node', onclick: () => close() }, '×');
      S.db = h('div', { class: 'kt-db' }, S.addBox, S.paneBody);
      S.pane = h('aside', { class: 'kt-pane', 'data-tree-pane': '', 'aria-label': 'The selected node', inert: '' }, rz, h('div', { class: 'kt-dh' }, S.dkind, S.dopen, shut), S.db);
      S.pane.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || e.defaultPrevented || (e.target.closest && e.target.closest('input, textarea, select, dialog'))) return;
        e.preventDefault(); e.stopPropagation(); close();
      });
      S.root = h('div', { class: 'kt-split', 'data-ktree': '' }, S.left, S.pane);
      resizer(rz);
      buildMap();
    }
    S.root.dataset.show = st.show;
    if (st.add) S.root.dataset.add = ''; else delete S.root.dataset.add;
    if (S.find.value.trim() !== st.find && document.activeElement !== S.find) S.find.value = st.find;
    S.only.checked = st.only;
    for (const b of S.showSeg.children) b.setAttribute('aria-pressed', String(b.dataset.treeAs === st.show));
    for (const b of S.levels.children) b.setAttribute('aria-pressed', String(b.dataset.treeLevel === st.x));
    const inMap = st.show === 'map';
    if (inMap && S.scroll.firstChild !== S.map.box) { S.scroll.replaceChildren(S.map.box); S.scroll.style.padding = '0'; S.scroll.style.display = 'flex'; }
    if (!inMap && S.scroll.firstChild !== S.rows) { S.scroll.replaceChildren(S.rows); S.scroll.style.padding = ''; S.scroll.style.display = ''; }
  }
  /** The drawer's left edge sets its width (kept in the browser); ← → by 24 px from the keyboard. */
  function resizer(rz) {
    const KEY = 'dop-ktree-dw';
    const set = (w) => { const v = Math.max(360, Math.min(Math.round(w), Math.max(380, innerWidth - 320))); S.root.style.setProperty('--ktdw', `${v}px`); rz.setAttribute('aria-valuenow', String(v)); push(); return v; };
    const saved = Number(localStorage.getItem(KEY));
    if (saved) set(saved);
    let d = null;
    rz.addEventListener('pointerdown', (e) => { d = { x: e.clientX, w: S.pane.offsetWidth }; rz.setPointerCapture(e.pointerId); rz.classList.add('drag'); S.pane.classList.add('still'); e.preventDefault(); });
    rz.addEventListener('pointermove', (e) => { if (d) set(d.w - (e.clientX - d.x)); });
    const end = () => { if (!d) return; d = null; rz.classList.remove('drag'); try { localStorage.setItem(KEY, String(S.pane.offsetWidth)); } catch { /* private mode */ } };
    rz.addEventListener('pointerup', end); rz.addEventListener('pointercancel', end);
    rz.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const v = set(S.pane.offsetWidth + (e.key === 'ArrowLeft' ? 24 : -24));
      try { localStorage.setItem(KEY, String(v)); } catch { /* private mode */ }
      e.preventDefault();
    });
  }
  // Esc closes the drawer wherever the focus is on the page (it is not modal); not while typing, not over a dialog or
  // the chat drawer (that closes first), not when something on the page took the key already
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !S.root || !S.root.isConnected || !selId()) return;
    const t = e.target;
    if (t.closest && t.closest('input, textarea, select, .dd, dialog, [role=dialog], .sidechat, [contenteditable]')) return;
    if (document.querySelector('.sidechat.drawer.open, dialog[open]')) return;
    e.preventDefault(); close();
  });
  // "/" anywhere on the Tree: the search
  addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || !S.root || !S.root.isConnected) return;
    const t = e.target;
    if (t.closest && t.closest('input, textarea, select, .dd, [contenteditable]')) return;
    e.preventDefault();
    S.find.focus(); S.find.select();
  });

  /** Knowledge → Tree. Drawn once; later visits of the same page (Back, Forward, live news, an action) change it in place. */
  async function view(tab) {
    // the stats row of the Overview (the same tiles and the same reads, owner 2026-12-30); its gaps are the tree's too
    const [v, ks] = await Promise.all([api('GET', '/api/knowledge'), knowledgeStatsData()]);
    const gaps = ks.gaps;
    // the address as it is now (keys, folds and the search change it in place while the data loads)
    const st = readState();
    if (!v.nodes.length) {
      S.root = null; S.sig = '';
      // no tree yet: the start templates are the Tree tab's; the Overview says so in one line (owner 2026-12-29: the
      // same words were on both tabs)
      if (tab === 'map') {
        return shell([knowledgeTabs('map', v.proposed.length),
          h('p', { class: 'card', style: 'margin-top:14px', 'data-tree-none': '' }, 'No tree yet → ', h('a', { href: '#knowledge/tree', 'data-tree-start': '' }, 'start one in Tree'), '.')]);
      }
      return shell([knowledgeTabs('tree', v.proposed.length),
        h('h2', { 'data-tone': 'slate', 'data-blk': 'tree' }, 'The tree'),
        h('div', { class: 'zero', 'data-tree-empty': '' }, h('h3', {}, 'No tree yet'),
          h('p', {}, 'Start from a template: the company, its teams and services with their repositories, and starter facts to fill in. Or add OrgUnit and Service resources one by one; their docs are imported on their own.'),
          h('div', { class: 'conns', 'data-knowledge-templates': '', style: 'text-align:left;margin:10px 0' }, (await loadTemplateList(true).catch(() => ({ knowledge: [] }))).knowledge.filter((t) => t.scope === 'company').map((t) => knowledgeTplCard(t))),
          h('a', { class: 'btn', href: '#config/new/for/knowledge' }, 'Add resources one by one'))]);
    }
    const sig = JSON.stringify([v.nodes.map((n) => [n.id, n.parent, n.title, n.children, n.own, n.total, n.marks]), (v.services || []).map((s) => [s.name, s.dependsOn]), gaps && gaps.nodes.map((g) => [g.node, g.open])]);
    const mounted = !!(S.root && S.root.isConnected);
    const changed = sig !== S.sig;
    if (changed) { index(v, gaps); S.sig = sig; }
    const prev = S.st;
    const showWas = prev && prev.show;
    S.st = st;
    search();
    // a node asked for from elsewhere (a link, "+ Fact", the page drawn anew): its folds open, once
    if (st.sel && S.byId.has(st.sel) && (!mounted || !prev || prev.sel !== st.sel) && reveal(st.sel)) write(false);
    build();
    // the drawer in or out before the tree is drawn: the Map is fitted to the width it will have beside it
    showDrawer(!!selId());
    // the tab of the pane is no change of the tree
    const bare = (x) => hrefOf({ ...x, tab: '', sec: '' });
    const tabOnly = mounted && !!prev && bare(prev) === bare(st) && (prev.tab !== st.tab || prev.sec !== st.sec);
    const key = `${S.sig}|${bare(S.st)}`;
    if (!mounted || key !== S.drawn || showWas !== st.show) draw();
    // the Overview's numbers in one low row above the tree; drawn anew in place only when they changed
    const ksig = JSON.stringify([knowledgeCount, ks.per, ks.gaps && [ks.gaps.open, ks.gaps.total], ks.imp && ks.imp.cloud && ks.imp.cloud.map((t) => [t.key, t.count]),
      ks.learned && [(ks.learned.recent || []).length, (ks.learned.review || []).length], v.nodes.filter((n) => n.kind === 'service').map((n) => [n.id, n.total.confirmed])]);
    if (mounted && S.stats && S.stats.isConnected && ksig !== S.ksig) { const next = knowledgeStats(v, ks); S.stats.replaceWith(next); S.stats = next; }
    S.ksig = ksig;
    if (!mounted) {
      S.h2 = h('h2', { 'data-tone': 'slate', 'data-blk': 'tree' }, 'The tree');
      S.stats = knowledgeStats(v, ks);
      shell([knowledgeTabs('tree', v.proposed.length), S.stats,
        // the budget is a live setting: a chip that opens where it is set (owner 2026-12-30); what the tree is, is in Help → Knowledge
        h('div', { class: 'row kt-intro', 'data-kt-head': '' }, h('a', { class: 'pill', href: '#settings/finance/spend', 'data-kt-budget': String(v.budget), title: 'What a task step gets from the tree at most; set in Spend & budget' }, `Budget ${v.budget} tokens`)),
        // a task's scratchpad is on its own page (Context, "its scratchpad"), not listed here (owner 2026-12-30)
        S.h2, S.root]);
      drawRowsSum();
    }
    // the node again after an action on the page (the same address drawn again, not by itself) or when the tree changed;
    // a new address (a click, Back) was drawn by select() already or is drawn here for the first time
    const moved = S.lastHash !== location.hash;
    S.lastHash = location.hash;
    drawPane(changed || (!live && !moved));
    // drawn in place: nav puts back the scroll of an entry come back to (shell() tells it on a full draw)
    if (mounted) { const y = scrollY; nav.drawn(); if (tabOnly && !nav.restoring()) window.scrollTo({ top: y, left: 0, behavior: 'instant' }); }
    if (!mounted) {
      requestAnimationFrame(() => {
        if (st.sel && !nav.restoring()) { const r = rowOf(st.sel); if (r) r.scrollIntoView({ block: 'nearest' }); }
        push();
        if (S.st.show === 'map' && S.map && S.map.g) { fitMap(); const p = S.map.pos.get(selId()); if (p) centreOn(p); }
      });
    }
  }
  function drawRowsSum() { if (S.h2) { const svc = S.v.nodes.filter((n) => n.kind === 'service').length; S.h2.textContent = `The tree (${many(svc, 'service')})`; } }

  window.dopKTree = { view, state: () => ({ ...S.st, open: [...S.st.open], shut: [...S.st.shut], drawMs: S.drawMs, shown: S.flat.length }) };
})();
