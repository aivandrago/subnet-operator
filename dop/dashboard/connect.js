// dop · Connections → Add and Connected (owner 2026-12-28: «упрощение связки tool, source, credential/secrets — это часто
// придётся делать»; two tabs since 2026-12-30, prototype A). One flow instead of four editors: the Add tab
// (#connections/add) puts what this machine has on top, then every system; #connections/add/<system> asks for its
// sign-in (found on this machine, a stored token, an app) and what dop does with it (read its tickets or alerts; its
// tools for the agents ticked, Read or Read + write). One save makes the Credential, the Source, the ToolServer and the
// grants together (POST /api/connect); when a part needs approval, the whole bundle is one proposal. Connected
// (#connections) is one row per system; open, it holds what the system's page had in tabs (Sign-in, Reads, Tools,
// Checks, Advanced) and its repositories.
// Uses the page's helpers (h, api, shell, cnHead, cnViews, toast, failed, refresh, act, many, ago, crumbTrail,
// feedsData, readsExtras, discoverParts, viewRepositories, sourcesSummary, localFolders).
(() => {
  'use strict';
  const css = `
.cn-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;margin:6px 0 18px}
.cn-sys{display:flex;gap:12px;align-items:flex-start;padding:14px;border-radius:14px;text-decoration:none;color:var(--ink)}
.cn-sys:hover{outline:2px solid var(--acc, #4f46e5)}
.cn-sys b{display:block;font-size:14.5px;margin-bottom:3px}
.cn-sys .muted{font-size:12.5px;line-height:1.45}
.cn-step{margin:0 0 16px;padding:16px 18px;border-radius:14px}
.cn-step>h3{margin:0 0 10px;font-size:14px;display:flex;gap:8px;align-items:center}
.cn-step>h3 .n{display:inline-grid;place-items:center;width:22px;height:22px;border-radius:50%;background:var(--ink);color:var(--bg);font-size:12px}
.cn-opt{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid var(--line)}
.cn-opt:first-of-type{border-top:0}
.cn-opt input[type=radio],.cn-opt input[type=checkbox]{margin-top:3px}
.cn-opt .muted{font-size:12.5px}
.cn-in{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px 12px;margin:8px 0 0 26px}
.cn-in label{display:flex;flex-direction:column;gap:3px;font-size:12.5px}
.cn-agents{display:flex;flex-wrap:wrap;gap:6px 14px;margin:8px 0 0 26px}
.cn-agents label{display:flex;gap:6px;align-items:center;font-size:13px}
.cn-lv{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;margin:8px 0 0 26px}
.cn-lv button{border:0;background:none;padding:6px 12px;font:inherit;font-size:12.5px;cursor:pointer;color:var(--ink2)}
.cn-lv button[aria-pressed=true]{background:var(--ink);color:var(--bg)}
.cn-lv button[disabled]:not([aria-pressed=true]){opacity:.45;cursor:default}
.cn-note{margin:8px 0 0 26px;font-size:12.5px}
.cn-plan{font-size:13px;line-height:1.6}
.cn-plan ul{margin:6px 0;padding-left:20px}
.cn-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:14px;margin-top:8px}
.cn-card{padding:16px;border-radius:14px;display:flex;flex-direction:column;gap:8px}
.cn-card[data-open]{outline:2px solid var(--acc, #4f46e5)}
.cn-card .hd{display:flex;gap:10px;align-items:center}
.cn-card .hd b{font-size:14.5px}
.cn-card .hd .muted{font-size:12px}
.cn-row{display:grid;grid-template-columns:72px 1fr;gap:8px;font-size:13px;line-height:1.5}
.cn-row>span:first-child{color:var(--ink2)}
.cn-ok{color:var(--okt, #15803d)}
.cn-bad{color:var(--badt, #b91c1c)}
.cn-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
.cn-rm{border-top:1px solid var(--line);padding-top:8px;font-size:13px}
.cn-rm label{display:flex;gap:6px;align-items:center;padding:2px 0}
.cn-adv{font-size:12.5px}
.cn-have{margin:0 0 10px;padding:10px 12px;border-radius:10px;background:var(--soft, rgba(79,70,229,.08));font-size:13.5px}
.cn-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--sp-btn) 16px;margin:0 0 12px}
.cn-bar .cn-filters{margin:0}
.cn-cn{color:var(--ink2);font-variant-numeric:tabular-nums}.chip.on .cn-cn{color:inherit}
.cn-cn.warn{color:var(--yout)}.cn-cn.bad{color:var(--badt)}
.cn-vbar{display:flex;align-items:center;gap:var(--sp-btn) 12px;margin-left:auto}
.cn-views{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--line2, var(--line));border-radius:8px;background:var(--sunk)}
.cn-views a{padding:3px 10px;border-radius:6px;font-size:12.5px;color:var(--ink2);text-decoration:none;white-space:nowrap}
.cn-views a:hover{color:var(--ink)}
.cn-views a.on{background:var(--panel);color:var(--ink);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.08)}
.cn-views a:focus-visible,.cn-plink:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.cn-vn{color:var(--mute);font-weight:400}
.cn-plink{font-size:12.5px;white-space:nowrap}
.cn-vt{font-size:15px;margin:0 0 10px}
.cn-scard{align-items:flex-start}
.cn-scard .small{margin:1px 0 3px}
.cn-shd{display:flex;gap:12px;align-items:center;margin:4px 0 12px}
.cn-shd h2{margin:0;font-size:19px}
.itabs.cn-tabs{margin:0 0 14px}
/* a nav, so the menu's own nav rules are undone: it looks like the Inbox's tabs */
nav.itabs.cn-tabs{background:none;border:0;border-bottom:1px solid var(--line2, var(--line));border-radius:0;padding:0}
nav.itabs.cn-tabs a{height:auto;padding:8px 12px;border-radius:0;font-size:inherit;font-weight:500;background:none;box-shadow:none}
nav.itabs.cn-tabs a:hover{background:none;color:var(--ink)}
nav.itabs.cn-tabs a.on{background:none;box-shadow:none;color:var(--ink);font-weight:600;border-bottom-color:var(--pri, var(--ink))}
@media (max-width:600px){nav.itabs.cn-tabs a{padding:7px 9px}}
.tabn.cn-look{min-width:18px;padding:0 5px}
.cn-trows{display:flex;flex-direction:column;gap:6px}
.cn-trow-wrap{display:flex;flex-direction:column;gap:6px}
.cn-step>.ag-nowrite{margin:0 0 8px;font-size:12px}
.cn-trow-wrap .ag-pend,.cn-trow-wrap .ag-undo,.cn-trow-wrap .ag-offq{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12.5px}
.cn-trow{display:flex;gap:12px;align-items:center;justify-content:space-between;font-size:13.5px;border-top:1px solid var(--line);padding-top:6px}
.cn-trow .cn-lv{margin:0}
.cn-find{position:relative;max-width:560px;margin:4px 0 6px}
.cn-find input{width:100%;padding:10px 12px 10px 38px;border:1px solid var(--line);border-radius:10px;background:var(--panel);font-size:14.5px}
.cn-find input:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.cn-find svg{position:absolute;left:12px;top:50%;width:18px;height:18px;margin-top:-9px;color:var(--mute);pointer-events:none}
.cn-sec>h2{font-size:12.5px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--mute);margin:20px 0 8px}
.cn-pgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(232px,1fr));gap:12px}
.cn-pcard{position:relative;display:flex;flex-direction:column;padding:0;margin:0}
.cn-pmain{flex:1;display:grid;grid-template-columns:40px minmax(0,1fr);column-gap:12px;row-gap:2px;align-content:start;padding:14px 14px 12px;text-decoration:none;color:var(--ink);border-radius:inherit}
.cn-pmain:hover{background:var(--hov)}
.cn-pmain:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
.cn-mark{grid-row:1/span 3;width:40px;height:40px;border-radius:10px;display:grid;place-items:center;background:var(--sunk);color:var(--pri)}
.cn-mark svg{width:24px;height:24px}
.cn-shd .cn-mark,h1 .cn-mark{display:inline-grid;vertical-align:middle}
.cn-pmain .cn-pt{font-weight:600;font-size:14.5px;line-height:1.3;color:var(--ink)}
.cn-pl{font-size:12.5px;line-height:1.4;color:var(--mute);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cn-chip{justify-self:start;margin-top:7px;white-space:nowrap}
.cn-another{position:absolute;right:12px;bottom:11px;font-size:12.5px}
.cn-none{margin:18px 0}
.cn-add-h{font-size:16px;margin:18px 0 8px}
.cn-suggest{margin:0 0 8px}
.cn-rows{display:flex;flex-direction:column;gap:8px}
.cn-r{border-radius:12px;padding:0;margin:0}
.cn-rh{display:grid;grid-template-columns:auto 40px minmax(0,1.1fr) minmax(0,1.3fr) minmax(0,1.2fr) auto;gap:12px;align-items:center;width:100%;padding:11px 14px;border:0;background:none;border-radius:inherit;font:inherit;color:var(--ink);text-align:left;cursor:pointer}
.cn-rh:hover{background:var(--hov)}
.cn-rh:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
.cn-rh .cn-mark{grid-row:auto;width:34px;height:34px}
.cn-rh .cn-mark svg{width:20px;height:20px}
.cn-rt b{display:block;font-size:14.5px}
.cn-rt .muted,.cn-rs{font-size:12.5px;line-height:1.45}
.cn-tags{display:flex;flex-wrap:wrap;gap:4px;align-items:center;font-size:12px}
.cn-tags .pill{font-size:11.5px}
.cn-chev{width:9px;height:9px;border-right:2px solid var(--mute);border-bottom:2px solid var(--mute);transform:rotate(-45deg);transition:transform .15s;margin-right:4px}
.cn-r.open .cn-chev{transform:rotate(45deg)}
.cn-rb{padding:2px 16px 14px 68px}
.cn-rsec{margin-top:12px}
.cn-rsec>h3{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:6px 0 8px}
.cn-rsec>h3 a,.cn-rsec>h3 button{text-transform:none;letter-spacing:0;font-weight:500}
.cn-rsec>details>summary{cursor:pointer;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--mute);margin:6px 0 8px}
.cn-rb .cn-cards{grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))}
.cn-rb .kb-card{margin:6px 0}
.cn-rb table.t td .kb-card{margin:2px 0 6px}
@media(max-width:700px){.cn-rh{grid-template-columns:auto minmax(0,1fr) auto;gap:4px 10px;padding:10px 12px}.cn-rh .cn-mark{display:none}
  .cn-rh .cn-rt{grid-column:2;grid-row:1}.cn-rh .cn-chev{grid-column:3;grid-row:1}.cn-rh .cn-rs,.cn-rh .cn-tags{grid-column:2/4}
  .cn-rb{padding:2px 10px 12px}.cn-vbar{margin-left:0}}
@media(max-width:600px){.cn-pgrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.cn-pmain{grid-template-columns:minmax(0,1fr);padding:12px 12px 10px}
  .cn-mark{grid-row:auto;width:36px;height:36px;margin-bottom:6px}.cn-mark svg{width:22px;height:22px}.cn-pt{font-size:14px}.cn-chip{font-size:11.5px}
  .cn-another{position:static;padding:0 12px 10px}}
@media(max-width:760px){.cn-in,.cn-agents,.cn-lv,.cn-note{margin-left:0}.cn-cards{grid-template-columns:1fr}.cn-trow{flex-direction:column;align-items:flex-start}}
`;
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

  const HOME = '#connections';
  /** The Add tab: what this machine has, then every system (owner 2026-12-30); #connections/add/<system> is its form. */
  const ADD = '#connections/add';
  /** A system's row in Connected, opened (at a part). */
  const rowHref = (id, partK, more) => `${HOME}?open=${encodeURIComponent(id)}${partK ? `&part=${partK}` : ''}${more || ''}`;
  const LEVEL = { read: 'read', write: 'read + write', custom: 'custom', off: 'off' };
  /** A sign-in in one or two words: "token", "app", "by reference"… */
  const kindWord = (c) => ({ reference: 'by reference', helper: 'a helper', file: 'credentials file', app: 'app', keychain: 'keychain' }[c.how] || (/-app$/.test(c.type) ? 'app' : /token|bot|auth|https/.test(c.type) ? 'token' : /ssh/.test(c.type) ? 'key' : c.type));
  const field = (inp, val, set) => {
    const v = val !== undefined ? val : inp.default !== undefined ? inp.default : '';
    const el = h('input', { type: 'text', value: Array.isArray(v) ? v.join(', ') : String(v), 'data-connect-input': inp.name, placeholder: inp.hint || '' });
    el.addEventListener('input', () => set(inp.type === 'list' ? el.value.split(',').map((x) => x.trim()).filter(Boolean) : el.value));
    set(Array.isArray(v) ? v : inp.type === 'list' ? String(v).split(',').map((x) => x.trim()).filter(Boolean) : v);
    return h('label', {}, inp.label, el, inp.hint ? h('span', { class: 'muted small' }, inp.hint) : null);
  };

  // ---------------------------------------------------------------- the marks (owner 2026-12-29: «красивые иконки»)
  /**
   * One monochrome mark per system, drawn here: no logo is fetched and none is copied, each is a plain glyph that reads
   * as the system (a cat's head for GitHub, a teacup for Gitea, a helm for Kubernetes, # for Slack…). One pen: a 24 px
   * grid, 1.7 stroke, round ends, in the skin's accent on its sunk surface, so Haze, Dusk and every skin draw them.
   */
  const P = (d, more) => ['path', { d, ...(more || {}) }];
  const C = (cx, cy, r, more) => ['circle', { cx, cy, r, ...(more || {}) }];
  const FILL = { fill: 'currentColor', stroke: 'none' };
  const MARKS = {
    github: [P('M6.2 10.2 5.6 4.6l4.1 2.5a8.2 8.2 0 0 1 4.6 0l4.1-2.5-.6 5.6a7.4 7.4 0 0 1 .9 3.5c0 3.9-3 6.8-6.7 6.8s-6.7-2.9-6.7-6.8c0-1.3.3-2.5.9-3.5z'), C(9.6, 13.6, 1, FILL), C(14.4, 13.6, 1, FILL)],
    'github-app': [P('M12 3.4l7.5 4.3v8.6L12 20.6l-7.5-4.3V7.7z'), P('M9 9.3h2.4v2.4H9zM12.6 9.3H15v2.4h-2.4zM9 12.9h2.4v2.4H9zM12.6 12.9H15v2.4h-2.4z')],
    gitlab: [P('M12 20.2 3.8 13.6 6 4.6l2.5 7.5h7L18 4.6l2.2 9z'), P('M8.5 12.1 12 20.2l3.5-8.1')],
    bitbucket: [P('M4.3 5h15.4l-2.4 14.2H6.7z'), P('M9.6 10.2h4.8l-.7 4.2h-3.4z')],
    gitea: [P('M4.5 8.5h11.5v3.8a5.2 5.2 0 0 1-5.2 5.2h-1.1a5.2 5.2 0 0 1-5.2-5.2z'), P('M16 9.8h1.6a2.2 2.2 0 0 1 0 4.4h-2'), P('M8.2 3.8c-.7.9.7 1.6 0 2.6M11.5 3.8c-.7.9.7 1.6 0 2.6M6 20.2h9')],
    git: [P('M12 3.2 20.8 12 12 20.8 3.2 12z'), C(10, 9.2, 1.3), C(10, 15, 1.3), C(14.4, 11.6, 1.3), P('M10 10.5v3.2M11.1 9.9l2.2 1.1')],
    jenkins: [C(12, 9, 4.6), C(10.3, 8.4, .9, FILL), C(13.7, 8.4, .9, FILL), P('M10.4 10.9c.9.7 2.3.7 3.2 0'), P('M8.4 16.6 12 18.4l3.6-1.8v3.6L12 18.4l-3.6 1.8z')],
    aws: [P('M12 3.8l4.2 2.4v4.6L12 13.2l-4.2-2.4V6.2z'), P('M7.8 6.2 12 8.6l4.2-2.4M12 8.6v4.6'), P('M4 15.4c4.6 3.2 11 3.4 15.6.2'), P('M17.2 14.2l2.6 1.2-.9 2.6')],
    azure: [P('M10 4.2h4.2L8.5 19.8H3.8z'), P('M14.2 4.2 20.2 19.8h-9.6l3.2-3.4h-3.4')],
    gcloud: [P('M7.4 18.4a4.2 4.2 0 0 1-.6-8.3 5.6 5.6 0 0 1 10.9-.9 4.6 4.6 0 0 1-.7 9.2z'), P('M12 11.2l2.2 1.25v2.5L12 16.2l-2.2-1.25v-2.5z')],
    kubernetes: [P('M12 3.7 18.7 6.9 20.4 14.2 15.7 20 8.3 20 3.6 14.2 5.3 6.9z'), C(12, 12.3, 2.2), P('M12 10.1V6.7M13.7 10.9l2.7-2.1M14.1 12.8l3.4.7M13 14.3l1.4 3M11 14.3l-1.4 3M9.9 12.8l-3.4.7M10.3 10.9 7.6 8.8')],
    ssh: [P('M5 5h14a1.5 1.5 0 0 1 1.5 1.5v11A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 5 5z'), P('M7.5 10l2.6 2.2-2.6 2.2M12.5 14.6h4')],
    jira: [P('M12 3.2 20.8 12 12 20.8 3.2 12z'), P('M12 8.2 15.8 12 12 15.8 8.2 12z')],
    linear: [C(12, 12, 8.2), P('M4.4 9.6l10 10M3.9 13 11 20.1M6.3 6.4l11.3 11.3')],
    slack: [P('M9.6 4.4v15.2M14.4 4.4v15.2M4.4 9.6h15.2M4.4 14.4h15.2', { 'stroke-width': 2.3 })],
    alertmanager: [P('M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z'), P('M10 20.2a2 2 0 0 0 4 0M12 3.2v2.3')],
    datadog: [P('M6.4 9.2 4.6 4.8l4.3 2.1a7.6 7.6 0 0 1 6.2 0l4.3-2.1-1.8 4.4a7 7 0 0 1 .8 3.3c0 4-2.9 7.1-6.4 7.1s-6.4-3.1-6.4-7.1a7 7 0 0 1 .8-3.3z'), C(9.7, 12, .95, FILL), C(14.3, 12, .95, FILL), P('M10.8 15.2h2.4l-1.2 1.4z', FILL)],
    prometheus: [P('M12 3.4c.9 3.2 5 4.9 5 9.6a5 5 0 0 1-10 0c0-2.3 1.1-3.6 2.2-4.5.2 1.8 1 2.8 2.2 3.1-.6-2.9-.2-5.4.6-8.2z'), P('M8 20.4h8')],
    loki: [P('M4.8 6h14.4M4.8 10h9.6M4.8 14h12M4.8 18h7.2'), C(18.4, 17.6, 1.6)],
    grafana: [P('M4.6 16.2a7.4 7.4 0 1 1 14.8 0'), P('M12 16.2l3.8-4.6'), C(12, 16.2, 1.4, FILL), P('M7.6 11.4l.9.7M12 7.6v1.1M16.4 11.4l-.9.7')],
    database: [['ellipse', { cx: 12, cy: 6.5, rx: 6.6, ry: 2.6 }], P('M5.4 6.5v11c0 1.4 3 2.6 6.6 2.6s6.6-1.2 6.6-2.6v-11M5.4 12c0 1.4 3 2.6 6.6 2.6s6.6-1.2 6.6-2.6')],
    claude: [P('M12 3.6v16.8M3.6 12h16.8M6.1 6.1l11.8 11.8M17.9 6.1 6.1 17.9')],
    'model-endpoint': [P('M8 8h8v8H8z'), P('M10.2 4.4V8M13.8 4.4V8M10.2 16v3.6M13.8 16v3.6M4.4 10.2H8M4.4 13.8H8M16 10.2h3.6M16 13.8h3.6'), C(12, 12, 1.3, FILL)],
    'webhook-secret': [C(8, 15, 3.6), P('M10.6 12.4 18.4 4.6M15.6 7.4l2.2 2.2M13.4 9.6l1.6 1.6')],
    // the sign-in apps of My sign-ins: the service's mark with a person beside it
    'jira-oauth-app': [P('M10 3.6 17.4 11 10 18.4 2.6 11z'), P('M10 7.8 13.2 11 10 14.2 6.8 11z'), C(18.6, 16.4, 2), P('M15.4 21.4a3.4 3.4 0 0 1 6.4 0')],
    'slack-oauth-app': [P('M7.8 3.6v12.8M11.8 3.6v12.8M3.4 7.8h12.8M3.4 11.8h12.8', { 'stroke-width': 2 }), C(18.6, 16.4, 2), P('M15.4 21.4a3.4 3.4 0 0 1 6.4 0')],
    other: [P('M9 3.5v4M15 3.5v4M7 7.5h10v3.5a5 5 0 0 1-10 0z'), P('M12 16v4.5')],
    search: [C(10.5, 10.5, 6), P('M15 15l5 5')],
  };
  const svgOf = (id) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' })) s.setAttribute(k, String(v));
    for (const [tag, at] of MARKS[id] || MARKS.other) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v)); s.append(e); }
    return s;
  };
  /** A system's mark on its tile (decorative: the card's name says what it is). */
  const mark = (id) => h('span', { class: 'cn-mark', 'data-mark': MARKS[id] ? id : 'other', 'aria-hidden': 'true' }, svgOf(MARKS[id] ? id : 'other'));

  // ---------------------------------------------------------------- the one page of every system
  /** The headings of #connect, in this order. */
  const GROUPS = [['code', 'Code & CI'], ['cloud', 'Clouds'], ['infra', 'Clusters & servers'], ['tickets', 'Tickets & chat'], ['monitoring', 'Monitoring'], ['data', 'Databases'], ['models', 'AI models'], ['more', 'More']];
  /**
   * Every card of #connect (owner 2026-12-29: one page, no "Something else" step). `sys`: a system of Connect a system
   * (#connect/<sys>: its sign-in and what dop does with it); `prov`: a provider whose sign-in is stored as a connection
   * (#connect/other/<prov>, the stored-connection form). `find`: more words the search matches.
   */
  const CARDS = [
    { id: 'github', sys: 'github', group: 'code', line: 'Pull requests, issues, CI runs and code for agents', find: 'gh octocat repository' },
    { id: 'github-app', prov: 'github-app', title: 'GitHub App', group: 'code', line: 'An App: one-hour tokens for only the repositories it lists', find: 'installation private key' },
    { id: 'gitlab', sys: 'gitlab', group: 'code', line: 'Merge requests, pipelines and code over git and glab', find: 'glab repository' },
    { id: 'bitbucket', sys: 'bitbucket', group: 'code', line: 'Pull requests, pipelines and code of Bitbucket Cloud', find: 'atlassian repository' },
    { id: 'gitea', sys: 'gitea', group: 'code', line: 'Issues as tickets; repositories, pull requests and CI for agents', find: 'forgejo repository' },
    { id: 'git', prov: 'git', title: 'Plain Git', group: 'code', line: 'Any other Git server over HTTPS, for its host only', find: 'https repository server' },
    { id: 'jenkins', prov: 'jenkins', group: 'code', line: 'A Jenkins user and its API token', find: 'ci builds pipeline' },
    { id: 'webhook-secret', prov: 'webhook-secret', title: 'Webhook secret', group: 'code', line: 'The secret a repository signs its push webhook with', find: 'hmac signature knowledge base github gitea' },
    { id: 'aws', sys: 'aws', group: 'cloud', line: 'Describe, list, logs and costs of an AWS account', find: 'amazon ec2 s3 iam sts bedrock' },
    { id: 'azure', prov: 'azure', group: 'cloud', line: 'A service principal with a client secret', find: 'microsoft entra' },
    { id: 'gcloud', prov: 'gcloud', group: 'cloud', line: 'The JSON key of a service account', find: 'gcp google vertex' },
    { id: 'kubernetes', sys: 'kubernetes', group: 'infra', line: 'Pods, events, logs and rollouts of a cluster', find: 'k8s kubectl kubeconfig helm cluster' },
    { id: 'ssh', sys: 'ssh', group: 'infra', line: 'Commands on your Linux servers; changes after approval', find: 'linux server host vm key' },
    { id: 'jira', sys: 'jira', group: 'tickets', line: 'Tickets that match a query', find: 'atlassian jql issues' },
    { id: 'linear', sys: 'linear', group: 'tickets', line: 'Issues of a team with a label', find: 'tickets' },
    { id: 'slack', sys: 'slack', group: 'tickets', line: 'Asks for the team in its channels, with replies a person sends', find: 'chat channel bot' },
    // My sign-ins (SPEC §7.2.4): the workspace's OAuth apps people connect their own Jira and Slack with
    { id: 'jira-oauth-app', prov: 'jira-oauth-app', title: 'Jira sign-in app', group: 'tickets', line: 'Lets each person send from dop as themselves in Jira (OAuth 2.0)', find: 'atlassian oauth 3lo my sign-ins send as me person' },
    { id: 'slack-oauth-app', prov: 'slack-oauth-app', title: 'Slack sign-in app', group: 'tickets', line: 'Lets each person send from dop as themselves in Slack (user tokens)', find: 'oauth user token my sign-ins send as me person' },
    { id: 'alertmanager', sys: 'alertmanager', group: 'monitoring', line: 'Firing alerts in the Inbox, read-only', find: 'alerts prometheus webhook' },
    { id: 'datadog', sys: 'datadog', group: 'monitoring', line: 'Monitors in Alert, Warn or No Data in the Inbox, read-only', find: 'alerts monitors webhook dd apm' },
    { id: 'prometheus', sys: 'prometheus', group: 'monitoring', line: 'PromQL, rules and alerts for agents, read-only', find: 'metrics promql thanos victoriametrics mimir' },
    { id: 'loki', prov: 'loki', group: 'monitoring', line: 'Log lines by LogQL, read-only, secrets redacted', find: 'logs logql grafana' },
    { id: 'grafana', prov: 'grafana', group: 'monitoring', line: 'Queries and dashboards through its datasources, read-only', find: 'dashboards annotations' },
    { id: 'database', prov: 'database', title: 'PostgreSQL or MySQL', group: 'data', line: 'A login dop queries a database with; agents never get it', find: 'postgres mysql mariadb sql database db' },
    { id: 'claude', prov: 'claude', group: 'models', line: 'An API key, or the token of your own subscription', find: 'anthropic api model llm' },
    { id: 'model-endpoint', prov: 'model-endpoint', title: 'Own model server', group: 'models', line: 'vLLM, LiteLLM or another OpenAI-compatible endpoint', find: 'vllm litellm openai ollama local llm model' },
  ];
  /** A system no card above names (one added later) still gets one, as the server describes it. */
  const allCards = (d, cn) => [...CARDS,
    ...d.systems.filter((s) => !CARDS.some((c) => c.sys === s.id)).map((s) => ({ id: s.id, sys: s.id, group: 'more', line: s.line })),
    ...(cn ? cn.providers : []).filter((p) => !CARDS.some((c) => c.prov === p.id || c.id === p.id) && !d.systems.some((s) => s.canStore && s.provider === p.id))
      .map((p) => ({ id: p.id, prov: p.id, title: p.title, group: 'more', line: p.what }))];

  /**
   * How a card stands: connected (and how many sign-ins), needs a look, or not set up, and where its connected parts
   * are: a system's card in Connections, a model's sign-in on Models, a stored connection's own page.
   */
  function standing(c, d, cn, r) {
    if (c.sys) {
      const g = (r.systems || []).find((x) => x.id === c.sys);
      const s = d.systems.find((x) => x.id === c.sys);
      const signIns = g ? g.signIns.filter((x) => x.credential).length + g.stored.length : 0;
      const n = signIns || (g ? g.reads.length + g.tools.length : 0);
      const found = s ? s.found.length : 0;
      if (!g || !n) return { kind: 'unset', n: 0, found };
      return { kind: g.state === 'failing' || g.state === 'warning' ? 'look' : 'ok', n, href: rowHref(c.sys), state: g.state };
    }
    const mine = (cn ? cn.connections : []).filter((x) => x.provider === c.prov);
    if (!mine.length) return { kind: 'unset', n: 0 };
    const bad = mine.some((x) => x.test && x.test.ok === false);
    const g = (r.systems || []).find((x) => x.stored.some((y) => mine.some((m) => m.name === y.name)));
    const model = (r.models || []).some((x) => mine.some((m) => m.name === x.name || m.name === x.connection));
    const href = g ? rowHref(g.id) : model ? '#settings/ai/models' : mine.length === 1 ? `#connection/${encodeURIComponent(mine[0].name)}` : `${HOME}/audit/stored`;
    return { kind: bad ? 'look' : 'ok', n: mine.length, href };
  }
  const chipOf = (st) => (st.kind === 'ok' ? h('span', { class: 'pill ok cn-chip', 'data-connect-state': 'connected' }, `Connected · ${st.n}`)
    : st.kind === 'look' ? h('span', { class: `pill ${st.state === 'warning' ? 'you' : 'bad'} cn-chip`, 'data-connect-state': 'look' }, `Needs a look · ${st.n}`)
      : h('span', { class: 'pill cn-chip', 'data-connect-state': 'unset' }, st.found ? 'Not set up · found here' : 'Not set up'));
  const chipWords = (st) => (st.kind === 'ok' ? `connected, ${many(st.n, 'sign-in', 'sign-ins')}` : st.kind === 'look' ? 'needs a look' : st.found ? 'not set up, found on this machine' : 'not set up');
  /** Lower case words without accents: what a search compares. */
  const words = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');

  /**
   * The Add tab (#connections/add, #connect until 2026-12-30): Suggested from this machine on top (Found on this machine,
   * as it was), then every system as an equal card, by heading, with a search on top. Every card opens the same form.
   */
  async function pick(d, cn, qs) {
    const r = await api('GET', '/api/connect/systems').catch((e) => { if (e.message === 'sign in') throw e; return { systems: [] }; });
    const keep = [...qs].filter(([k]) => k !== 'q').length ? `?${new URLSearchParams([...qs].filter(([k]) => k !== 'q'))}` : '';
    const cards = allCards(d, cn).map((c) => {
      const s = c.sys ? d.systems.find((x) => x.id === c.sys) : null;
      const p = c.prov && cn ? cn.providers.find((x) => x.id === c.prov) : null;
      if (c.sys && !s) return null;
      const title = c.title || (s ? s.title : p ? p.title : c.id);
      const st = standing(c, d, cn, r);
      const form = c.sys ? `${ADD}/${c.sys}${keep}` : `${ADD}/other/${encodeURIComponent(c.prov)}`;
      const line = c.line || (s ? s.line : p ? p.what : '');
      const main = h('a', { class: 'cn-pmain', href: st.n ? st.href : form, 'data-connect-open': st.n ? 'connections' : 'form', 'aria-label': `${title}: ${chipWords(st)}. ${line}`, title: p && p.what ? p.what : line },
        mark(c.id), h('span', { class: 'cn-pt' }, title), h('span', { class: 'cn-pl' }, line), chipOf(st));
      const el = h('div', { class: 'card cn-pcard', 'data-connect-card': c.id, 'data-state': st.kind, ...(c.sys ? { 'data-connect-system': c.sys } : { 'data-provider': c.prov }) },
        main, st.n ? h('a', { class: 'cn-another', href: form, 'data-connect-another': c.id, 'aria-label': `Connect another ${title}` }, '+ Another') : null);
      return { c, el, text: words([title, line, c.find, (GROUPS.find(([k]) => k === c.group) || [])[1], c.id].join(' ')) };
    }).filter(Boolean);
    const secs = GROUPS.map(([k, label]) => {
      const mine = cards.filter((x) => x.c.group === k);
      if (!mine.length) return null;
      const hid = `cn-sec-${k}`;
      return { k, mine, el: h('section', { class: 'cn-sec', 'data-connect-group': k, 'aria-labelledby': hid }, h('h2', { id: hid }, label), h('div', { class: 'cn-pgrid', role: 'list' }, mine.map((x) => { x.el.setAttribute('role', 'listitem'); return x.el; }))) };
    }).filter(Boolean);
    const none = h('p', { class: 'cn-none muted', 'data-connect-none': '', hidden: '' });
    const said = h('p', { class: 'vh', 'aria-live': 'polite', 'data-connect-count': '' });
    const input = h('input', { type: 'search', value: qs.get('q') || '', placeholder: 'Find a system: GitHub, Postgres, k8s, Claude…', 'aria-label': 'Find a system to connect', autocomplete: 'off', spellcheck: 'false', 'data-connect-search': '' });
    const shown = () => cards.filter((x) => !x.el.hidden);
    const filter = () => {
      const q = words(input.value).split(/\s+/).filter(Boolean);
      for (const x of cards) x.el.hidden = !q.every((t) => x.text.includes(t));
      for (const s of secs) s.el.hidden = s.mine.every((x) => x.el.hidden);
      const n = shown().length;
      none.hidden = !!n;
      none.replaceChildren(`Nothing matches “${input.value.trim()}”. A system that is not here: `, h('a', { href: '#help/connections' }, 'what dop can connect'), '.');
      said.textContent = q.length ? `${many(n, 'system', 'systems')} match` : '';
    };
    input.addEventListener('input', filter);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && input.value) { input.value = ''; filter(); e.preventDefault(); }
      // one match left: Enter opens it
      if (e.key === 'Enter') { const one = shown(); if (one.length === 1) { e.preventDefault(); one[0].el.querySelector('.cn-pmain').click(); } }
    });
    // what this machine has comes first (owner 2026-12-30): the sign-ins of your CLIs, the scan and its proposals
    const found = typeof discoverParts === 'function' ? await discoverParts() : null;
    shell([...cnHead('add'),
      found && found.filter(Boolean).length ? h('section', { class: 'cn-suggest', 'data-cn-suggested': '', 'aria-labelledby': 'cn-suggest-h' }, h('h2', { id: 'cn-suggest-h', class: 'cn-add-h' }, 'Suggested from this machine'), found) : null,
      h('section', { class: 'cn-catalogue', 'data-cn-catalogue': '', 'aria-labelledby': 'cn-cat-h' }, h('h2', { id: 'cn-cat-h', class: 'cn-add-h' }, 'Every system dop connects to'),
        h('div', { class: 'cn-find', role: 'search' }, svgOf('search'), input), said,
        h('div', { 'data-connect-systems': String(cards.length) }, secs.map((s) => s.el)), none)]);
    if (input.value) filter();
  }

  // ---------------------------------------------------------------- the flow
  /**
   * #connect/other/<provider>[/<name>]: the form of a provider whose sign-in is stored as a connection (viewConnection);
   * the name a credential expects comes filled in. #connect/other itself, the old "Something else" list, is #connect now.
   */
  async function other(pid, wanted) {
    if (pid) return viewConnection(null, { provider: pid, wanted });
    location.replace(ADD);
  }

  async function flow(arg, q) {
    if (arg === 'other' || (arg || '').startsWith('other/')) { const [, pid, wanted] = arg.split('/'); return other(pid, wanted); }
    const qs = new URLSearchParams((q || '').replace(/^\?/, ''));
    const [d, cards, cn] = await Promise.all([api('GET', '/api/connect'), api('GET', '/api/connect/cards').catch(() => ({ cards: [] })), api('GET', '/api/connections').catch((e) => { if (e.message === 'sign in') throw e; return null; })]);
    const back = crumbTrail(['Connections', HOME], ['Add', ADD, { 'data-cn-add-back': '' }], 'Connect a system');
    const sys = arg ? d.systems.find((s) => s.id === arg) : null;
    if (!sys) return pick(d, cn, qs);
    const edit = qs.get('credential');
    const card = edit ? cards.cards.find((c) => c.credential === edit) : null;
    // a new token, typed here (owner 2026-12-29: the stored-connection form folded into this flow): the provider's fields
    const prov = sys.canStore && sys.provider && cn ? cn.providers.find((p) => p.id === sys.provider) : null;
    const st = {
      signIn: edit ? `cred:${edit}` : prov && qs.get('token') === prov.id ? 'new' : sys.credentials[0] ? `cred:${sys.credentials[0].name}` : sys.found.find((x) => x.credential && !x.cannot) ? `cli:${sys.found.find((x) => x.credential && !x.cannot).id}` : sys.connections[0] ? `conn:${sys.connections[0]}` : sys.noSignIn ? 'none' : '',
      credInputs: {}, newName: '', fresh: { conn: '', cred: '', inputs: {} },
      reads: !!(sys.reads && (card ? card.reads.length : !qs.get('agent'))), readsInputs: {},
      tools: !!(sys.tools && (card ? card.tools.length : true)), level: 'read', toolInputs: {},
      agents: new Set(card ? card.tools.flatMap((t) => t.agents.filter((a) => a.level !== 'off').map((a) => a.name)) : qs.get('agent') ? [qs.get('agent')] : []),
    };
    if (card && card.tools.some((t) => t.agents.some((a) => a.level === 'write'))) st.level = 'write';
    // the plan is asked again on every change, after a short pause; the answer of an older ask is dropped
    let seq = 0;
    let timer;

    // 1 · sign-in
    const signOpts = [];
    const radio = (value, label, note, extra) => {
      const r = h('input', { type: 'radio', name: 'cn-signin', value, checked: st.signIn === value ? '' : null, 'data-connect-signin': value });
      r.addEventListener('change', () => { st.signIn = value; plan(); });
      signOpts.push(h('label', { class: 'cn-opt' }, r, h('div', {}, h('div', {}, label), note ? h('div', { class: 'muted' }, note) : null, extra || null)));
    };
    for (const c of sys.credentials) radio(`cred:${c.name}`, ['Your sign-in ', h('b', {}, c.name)], `${kindWord(c)} · ${c.type} · ${c.state === 'ok' ? 'works' : c.reason}`);
    for (const x of sys.found.filter((f) => !(f.exists && sys.credentials.some((c) => c.name === f.credential)))) radio(`cli:${x.id}`, ['Found on this machine: ', h('b', {}, x.title)], x.cannot ? x.cannot : 'connected by reference: nothing is copied, it is asked for when used');
    if (sys.canStore) {
      // a stored connection a sign-in of this system already uses is that sign-in: it is not offered again as a new one
      for (const c of sys.connections.filter((x) => !sys.credentials.some((cr) => cr.store === x))) {
        const ins = h('div', { class: 'cn-in' }, h('label', {}, 'Name of the credential', (() => { const el = h('input', { type: 'text', placeholder: c, 'data-connect-cred-name': '' }); el.addEventListener('input', () => { st.newName = el.value; plan(); }); return el; })()),
          sys.credentialAsks.map((i) => field(i, undefined, (v) => { st.credInputs[i.name] = v; plan(); })));
        radio(`conn:${c}`, ['The stored connection ', h('b', {}, c)], 'a new Credential that signs in with it', ins);
      }
    }
    const freshFields = [];
    if (prov) {
      const taken = new Set([...(cn.connections || []).map((x) => x.name), ...sys.credentials.map((c) => c.name)]);
      let free = prov.id;
      for (let i = 2; taken.has(free); i++) free = `${prov.id}-${i}`;
      st.fresh.conn = free;
      const conn = h('input', { type: 'text', value: free, spellcheck: 'false', autocomplete: 'off', 'data-connect-token-name': '' });
      conn.addEventListener('input', () => { st.fresh.conn = conn.value.trim(); plan(); });
      const fields = prov.fields.map((f) => {
        const el = h(f.multiline ? 'textarea' : 'input', { type: f.multiline ? null : f.secret ? 'password' : 'text', placeholder: f.placeholder || null, autocomplete: f.secret ? 'new-password' : 'off', spellcheck: 'false', 'data-connect-token-field': f.name });
        freshFields.push([f, el]);
        return h('label', {}, [f.label, f.optional ? ' (optional)' : ''].join(''), el, f.help ? h('span', { class: 'muted small' }, f.help) : null);
      });
      const credName = h('input', { type: 'text', placeholder: free, spellcheck: 'false', autocomplete: 'off', 'data-connect-token-cred': '' });
      credName.addEventListener('input', () => { st.fresh.cred = credName.value.trim(); plan(); });
      const ins = h('div', { class: 'cn-in', 'data-connect-token': prov.id }, h('label', {}, 'Name of the stored connection', conn), fields,
        h('label', {}, 'Name of the credential', credName), sys.credentialAsks.map((i) => field(i, undefined, (v) => { st.fresh.inputs[i.name] = v; plan(); })));
      radio('new', ['A new sign-in: ', h('b', {}, prov.title)], 'typed here, stored encrypted in dop; the secret is never shown again', ins);
    }
    if (sys.noSignIn) radio('none', 'No sign-in', 'servers inside your network that answer without one');
    // what this system has already comes first (owner 2026-12-28): one click uses it, no second sign-in by mistake
    const have = edit ? [] : sys.credentials;
    const existing = have.length ? h('div', { class: 'cn-have', 'data-connect-existing': have.map((c) => c.name).join(',') },
      h('div', {}, `You already have ${have.length === 1 ? `a ${sys.title} sign-in` : `${have.length} ${sys.title} sign-ins`}: `, have.map((c, i) => [i ? ', ' : '', h('b', {}, c.name), ` (${kindWord(c)})`]), `. Use ${have.length === 1 ? 'it' : 'one'}?`),
      h('div', { class: 'row', style: 'gap:8px;margin-top:8px;flex-wrap:wrap' }, have.map((c) => {
        const b = h('button', { type: 'button', class: `btn small${st.signIn === `cred:${c.name}` ? ' pri' : ''}`, 'data-connect-use-existing': c.name }, have.length === 1 ? 'Use it' : `Use ${c.name}`);
        b.addEventListener('click', () => { st.signIn = `cred:${c.name}`; const r = signIn.querySelector(`[data-connect-signin="cred:${CSS.escape(c.name)}"]`); if (r) r.checked = true; for (const x of existing.querySelectorAll('[data-connect-use-existing]')) x.classList.toggle('pri', x === b); plan(); const nx = document.querySelector('[data-connect-step=uses]'); if (nx) nx.scrollIntoView({ block: 'nearest' }); });
        return b;
      }))) : null;
    const signIn = h('section', { class: 'card cn-step', 'data-connect-step': 'signin' }, h('h3', {}, h('span', { class: 'n' }, '1'), 'Sign in'),
      existing,
      signOpts.length ? signOpts : h('p', { class: 'muted', 'data-connect-nosignin': '' }, `No sign-in to ${sys.title} yet.`),
      h('div', { class: 'row small', style: 'margin-top:8px;gap:12px;flex-wrap:wrap' },
        sys.provider && !prov ? h('a', { href: `${ADD}/other/${sys.provider}`, 'data-connect-add-token': '' }, 'Store a sign-in as a connection →') : null,
        h('a', { href: ADD, 'data-connect-found': '' }, d.helper ? 'Suggested from this machine →' : 'Sign-ins of this machine: how dop sees them →'),
        sys.id === 'github' ? h('a', { href: `${ADD}/other/github-app`, 'data-connect-github-app': '' }, 'A GitHub App →') : null));

    // 2 · what dop does with it
    const uses = [];
    if (sys.reads) {
      const cb = h('input', { type: 'checkbox', checked: st.reads ? '' : null, 'data-connect-reads': '' });
      const ins = h('div', { class: 'cn-in', hidden: st.reads ? null : '' }, sys.reads.asks.map((i) => field(i, undefined, (v) => { st.readsInputs[i.name] = v; plan(); })));
      cb.addEventListener('change', () => { st.reads = cb.checked; ins.hidden = !cb.checked; plan(); });
      uses.push(h('label', { class: 'cn-opt' }, cb, h('div', { style: 'flex:1' }, h('div', {}, h('b', {}, `Read ${sys.reads.what}`), sys.reads.what === 'tickets' ? ' (tickets and knowledge)' : ''), h('div', { class: 'muted' }, sys.reads.what === 'tickets' ? 'they become tickets in the Inbox; dop only reads' : 'firing alerts in the Inbox; read-only'), ins)));
    }
    let w1;
    if (sys.tools) {
      const cb = h('input', { type: 'checkbox', checked: st.tools ? '' : null, 'data-connect-tools': '' });
      const lv = h('div', { class: 'cn-lv', role: 'group', 'aria-label': 'What the agents may do' });
      w1 = h('p', { class: 'cn-note muted', 'data-connect-w1': '', hidden: st.level === 'write' ? null : '' }, 'Writes still go through approval steps when they run: W1 (merge, apply, a change on a server) waits for a person; W0 runs as your policy says.');
      for (const [k, label] of [['read', 'Read'], ['write', 'Read + write']]) {
        const b = h('button', { type: 'button', 'aria-pressed': String(st.level === k), 'data-connect-level': k }, label);
        b.addEventListener('click', () => { st.level = k; for (const x of lv.children) x.setAttribute('aria-pressed', String(x === b)); w1.hidden = k !== 'write'; plan(); });
        lv.append(b);
      }
      const agents = h('div', { class: 'cn-agents', 'data-connect-agents': '' }, d.agents.filter((a) => a.role !== 'arbiter').map((a) => {
        const x = h('input', { type: 'checkbox', checked: st.agents.has(a.name) ? '' : null, 'data-connect-agent': a.name });
        x.addEventListener('change', () => { if (x.checked) st.agents.add(a.name); else st.agents.delete(a.name); plan(); });
        return h('label', {}, x, a.title || a.name);
      }));
      const ins = h('div', { class: 'cn-in' }, sys.tools.asks.map((i) => field(i, undefined, (v) => { st.toolInputs[i.name] = v; plan(); })));
      const more = h('div', { hidden: st.tools ? null : '' }, lv, w1, h('div', { class: 'cn-note muted' }, 'For these agents:'), agents, ins);
      cb.addEventListener('change', () => { st.tools = cb.checked; more.hidden = !cb.checked; plan(); });
      uses.push(h('label', { class: 'cn-opt' }, cb, h('div', { style: 'flex:1' }, h('div', {}, h('b', {}, 'Tools for agents')), h('div', { class: 'muted' }, `${sys.title}: ${sys.line}`), more)));
    }
    const what = h('section', { class: 'card cn-step', 'data-connect-step': 'uses' }, h('h3', {}, h('span', { class: 'n' }, '2'), 'What dop does with it'), uses);

    // 3 · one save
    const planEl = h('div', { class: 'cn-plan', 'data-connect-plan': '' }, h('span', { class: 'muted' }, 'pick a sign-in'));
    const save = h('button', { class: 'btn pri', 'data-connect-save': '', disabled: '' }, edit ? 'Save' : 'Connect');
    const out = h('div', { 'data-connect-out': '' });
    const body = () => {
      const [k, ...v] = st.signIn.split(':');
      const val = v.join(':');
      return {
        system: sys.id,
        ...(k === 'cred' ? { credential: val } : k === 'cli' ? { cli: val } : k === 'conn' ? { newCredential: { connection: val, ...(st.newName ? { name: st.newName } : {}), inputs: st.credInputs } }
          : k === 'new' ? { newCredential: { connection: st.fresh.conn, ...(st.fresh.cred ? { name: st.fresh.cred } : {}), inputs: st.fresh.inputs } } : {}),
        reads: st.reads && sys.reads ? { inputs: st.readsInputs } : null,
        tools: st.tools && sys.tools ? { level: st.level, agents: [...st.agents], inputs: st.toolInputs, ...(card ? { only: true } : {}) } : null,
      };
    };
    function plan() {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const n = ++seq;
        if (!st.signIn) { planEl.replaceChildren(h('span', { class: 'muted' }, 'pick a sign-in')); save.disabled = true; return; }
        try {
          const r = await api('POST', '/api/connect', { ...body(), dry: true });
          if (n !== seq) return;
          const live = r.parts.filter((p) => !p.unchanged);
          // replaceChildren writes a null as the text "null": only the parts there are
          planEl.replaceChildren(...[
            live.length ? h('div', {}, h('b', {}, 'One save makes:'), h('ul', {}, live.map((p) => h('li', { 'data-connect-part': `${p.kind}/${p.name}` }, `${p.isNew ? 'new ' : ''}${p.kind} ${p.name}: ${p.what}`, p.tier === 'W1' && !r.direct ? h('span', { class: 'pill you', style: 'margin-left:6px' }, 'needs approval') : null))))
              : h('div', { 'data-connect-nothing': '' }, 'Nothing to change: it is connected like this already.'),
            live.length ? h('div', { class: 'muted', 'data-connect-approval': r.approval ? 'one' : r.direct ? 'direct' : 'none' }, r.approval ? 'It gives more access: the whole of it is ONE proposal; nothing is in force until a person approves it.' : r.direct ? 'In force at once: the agents\' tools need approval, and you may approve them yourself.' : 'In force at once: nothing here needs approval.') : null].filter(Boolean));
          save.disabled = !live.length;
        } catch (e) {
          if (n !== seq) return;
          if (e.message === 'sign in') throw e;
          planEl.replaceChildren(h('span', { class: 'cn-bad', 'data-connect-problem': '' }, e.message));
          save.disabled = true;
        }
      }, 150);
    }
    save.addEventListener('click', async () => {
      save.disabled = true;
      try {
        if (st.signIn === 'new') {
          // the token first, as a stored connection (its own checks); the bundle then signs in with it
          const c = await api('POST', '/api/connections/save', { name: st.fresh.conn, provider: prov.id, fields: Object.fromEntries(freshFields.filter(([, e]) => e.value.trim()).map(([f, e]) => [f.name, e.value])) });
          for (const [f, e] of freshFields) if (f.secret) e.value = '';
          st.fresh.conn = c.name;
          // stored: if the rest fails, the page comes back with it as a stored connection to use, not typed again
          st.signIn = `conn:${c.name}`;
          st.newName = st.fresh.cred; st.credInputs = st.fresh.inputs;
        }
        const r = await api('POST', '/api/connect', body());
        const cred = r.credential || (r.items && r.items[0] && r.items[0].name);
        out.replaceChildren(r.status === 'proposed'
          ? h('div', { class: 'card cn-step', 'data-connect-done': 'proposed' }, h('b', {}, `Proposed: #${r.id}`), ' — waits for approval. Nothing is in force until it is approved. ', h('a', { href: '#inbox/config', 'data-connect-inbox': '' }, 'Open in Inbox →'))
          : h('div', { class: 'card cn-step', 'data-connect-done': r.status }, h('b', {}, r.status === 'unchanged' ? 'Nothing changed.' : 'Connected, in force now.'), ' ', cred ? h('a', { href: rowHref(sys.id, null, `&credential=${encodeURIComponent(cred)}`), 'data-connect-card': cred }, `${sys.title} in Connections →`) : null));
        toast(r.status === 'proposed' ? `${sys.title}: proposed (#${r.id}), waits for approval` : `${sys.title}: connected`);
        if (window.dopAgents) window.dopAgents.reset();
      } catch (e) {
        failed(e); save.disabled = false;
        // the token is stored already: drawn again, it is the stored connection to use (never typed twice)
        if (st.signIn.startsWith('conn:') && freshFields.length && st.fresh.conn === st.signIn.slice(5)) {
          qs.delete('token');
          const to = `${ADD}/${sys.id}${qs.toString() ? `?${qs}` : ''}`;
          if (location.hash === to) refresh(); else location.replace(to);
        }
      }
    });
    shell([back, h('h1', { 'data-connect-title': sys.id }, mark(sys.id), ' ', edit ? `${sys.title}: ${edit}` : `Connect ${sys.title}`),
      h('p', { class: 'sub' }, sys.line, ' · ', h('a', { href: `${ADD}${qs.get('agent') ? `?agent=${encodeURIComponent(qs.get('agent'))}` : ''}` }, 'another system')),
      signIn, uses.length ? what : null,
      h('section', { class: 'card cn-step', 'data-connect-step': 'save' }, h('h3', {}, h('span', { class: 'n' }, uses.length ? '3' : '2'), 'One save'), planEl, h('div', { class: 'row', style: 'margin-top:10px' }, save)), out]);
    plan();
  }

  // ---------------------------------------------------------------- Connections: one card per system, its page in tabs
  const stateWord = (st) => (st === 'ok' ? 'works' : st === 'failing' ? 'failing' : st === 'unset' ? 'not set up' : st === 'warning' ? 'needs a look' : 'not checked yet');
  const stateCls = (st) => (st === 'ok' ? 'cn-ok' : st === 'failing' ? 'cn-bad' : '');
  /** A system's state in words: connected without a sign-in when its parts need none (a push receiver, tools without a credential). */
  const groupWord = (g) => (g.noSignIn && g.state === 'ok' ? 'connected, no sign-in needed' : g.noSignIn && g.state === 'warning' ? 'connected, nothing received lately' : stateWord(g.state));
  /** The address an Alertmanager posts its webhook to (as Settings → Tokens → Webhooks shows it). */
  const hookUrl = (path) => new URL(path, `${location.origin}${typeof BASE === 'string' ? BASE : ''}/`).toString();
  /** A receiver's last push, or what to check when none came. */
  const sender = (rv) => (/\/datadog$/.test(rv.path) ? 'Datadog' : 'the Alertmanager');
  const pushWord = (rv) => (rv.pushedAt === null ? `nothing received yet: point ${sender(rv)}'s webhook at ${hookUrl(rv.path)}`
    : rv.stale ? `nothing received for ${rv.staleAfter} or more (last alert ${ago(rv.pushedAt)}): check ${sender(rv)}'s webhook to ${hookUrl(rv.path)}` : `last alert received ${ago(rv.pushedAt)}`);
  /** Where a name that is no system's card is: a model's sign-in on Models, one nothing uses in All sign-ins. */
  const elsewhere = (r, id) => (r.models || []).some((x) => x.name === id || x.connection === id) ? '#settings/ai/models'
    : (r.unused || []).some((x) => x.name === id) ? `${HOME}/audit/unused` : null;
  const HOW = { reference: 'by reference', helper: 'a helper', file: 'credentials file', app: 'an app', stored: 'stored token', keychain: 'keychain', cluster: 'service account', other: '' };
  const until = (ms) => { const d = Math.round((ms - Date.now()) / 86_400_000); return d < 0 ? 'expired' : d === 0 ? 'expires today' : `expires in ${d} ${d === 1 ? 'day' : 'days'}`; };

  // ---------------------------------------------------------------- Connected (owner 2026-12-30: prototype A)
  /**
   * #connections: one list, one row per system, problems first. A row says its state, its sign-ins with their checks,
   * what dop takes from it (tags) and, for a code host, its repositories. Opened in place it is the system's old page
   * unfolded: its sign-ins (Test, Rotate, Edit, Remove; a failing one's fix first), what dop takes from it (each reader
   * with Run now and Turn off), its tools for agents, its repositories with their roles and knowledge-base cards, the
   * history of its checks and Advanced. ?f= filters (look, reads, code, tools); ?open=<system>[&part=<part>] opens a
   * row at a part; ?credential=<name> opens the row that signs in with it.
   */
  const ORDER = { failing: 0, warning: 1, unset: 2, unknown: 3, ok: 4, off: 5 };
  const DOT = { ok: 'ok', failing: 'bad', warning: 'wait', unknown: 'wait', unset: 'unset', off: 'unset' };
  const TAKE = { tickets: 'Tickets', alerts: 'Alerts', findings: 'Findings' };
  /** A repository role as the tag of a row (the words of Connections → Repositories). */
  const ROLE_TAG = { tickets: 'Tickets', knowledge: 'Docs', skills: 'Skills', 'knowledge-base': 'Knowledge base' };
  const TAG_CLS = { Tickets: 'you', Alerts: 'bad', Findings: 'bad', Docs: 'ok', 'Knowledge base': 'ok', Skills: 'run', Tools: '', Costs: 'you', Models: 'run' };
  const TAG_ORDER = ['Tickets', 'Alerts', 'Findings', 'Docs', 'Knowledge base', 'Skills', 'Tools', 'Costs', 'Models'];
  const FILTERS = [['all', 'All'], ['look', 'Needs a look'], ['reads', 'Tickets & alerts'], ['code', 'Code & repositories'], ['tools', 'Tools for agents']];
  /** The parts of an open row, in order (the old page's tabs, and Repositories). */
  const PARTS = ['sign-in', 'reads', 'tools', 'repositories', 'checks', 'advanced'];
  /** The code hosts whose rows carry their repositories (Connections → Repositories' hosts). */
  const CODE = { gitea: 'Gitea', github: 'GitHub', bitbucket: 'Bitbucket' };
  const openRows = new Set(); // the rows the person opened, kept across redraws
  let openedFor = null; // the address whose ?open= was applied (once: a row closed by hand stays closed)
  const closedRows = new Set(); // the rows a filter opens by itself that the person closed
  let openF = null; // the filter the open rows belong to: another filter starts with its own
  const look = (g) => g.state !== 'ok';
  const qsOf = (q) => new URLSearchParams((q || '').replace(/^\?/, ''));
  /** An address of Connected with these query parts (null drops one). */
  const here = (more) => { const qs = qsOf(location.hash.split('?')[1]); for (const [k, v] of Object.entries(more)) { if (v === null || v === undefined || v === '' || (k === 'f' && v === 'all')) qs.delete(k); else qs.set(k, v); } return `${HOME}${qs.toString() ? `?${qs}` : ''}`; };

  /** What dop takes from a system, as its tags: what its readers read, its repositories' roles, its tools. */
  function takes(g, repos) {
    const t = new Set(g.reads.map((x) => TAKE[x.what] || x.what.replace(/^./, (c) => c.toUpperCase())));
    for (const x of repos) for (const k of x.roles) t.add(ROLE_TAG[k] || k);
    if (g.tools.length) t.add('Tools');
    return [...t].sort((a, b) => (TAG_ORDER.indexOf(a) + 1 || 99) - (TAG_ORDER.indexOf(b) + 1 || 99));
  }
  const tagEls = (xs) => xs.map((k) => h('span', { class: `pill ${TAG_CLS[k] || ''}`, 'data-cn-tag': k }, k));
  /** The sign-ins of a row in a few words, with how many fail. */
  function signInWords(g, probes) {
    const creds = g.signIns.filter((c) => c.credential);
    if (g.noSignIn) return [h('span', {}, g.id === 'tools' ? 'tools without a sign-in' : 'no sign-in needed')];
    const n = creds.length || g.signIns.length;
    if (!n) return [h('span', { class: 'muted' }, g.stored.length ? many(g.stored.length, 'stored connection') : 'no sign-in yet')];
    const bad = g.signIns.filter((c) => c.signIn.state === 'failing').length;
    const wait = g.signIns.filter((c) => c.signIn.state !== 'ok' && c.signIn.state !== 'failing').length;
    const at = Math.max(0, ...creds.map((c) => { const p = probes.find((x) => x.credential === c.credential); return p && p.checked !== 'none' ? p.at || 0 : 0; }));
    return [h('span', {}, many(n, 'sign-in', 'sign-ins')),
      bad ? h('span', { class: 'cn-bad', 'data-cn-fails': String(bad) }, ` · ${bad} ${bad === 1 ? 'fails' : 'fail'}`) : wait ? h('span', { 'data-cn-waits': String(wait) }, ` · ${wait} not checked yet`) : h('span', { class: 'cn-ok' }, n === 1 ? ' · works' : ' · all work'),
      at ? h('span', { class: 'muted' }, ` · checked ${ago(at)}`) : null];
  }
  /** One part of an open row: its heading (and what it adds), then its body. `fold`: a details, shut. */
  const part = (k, title, body, o = {}) => h('section', { class: 'cn-rsec', 'data-cn-part': k, id: o.id || null },
    o.fold ? h('details', { 'data-cn-fold': k, open: o.open ? '' : null }, h('summary', {}, title), body) : [h('h3', {}, h('span', {}, title), o.add || null), body]);

  /** The body of an open row: every part of the system, the old page's tabs in one place. */
  async function rowBody(g, x) {
    const sys = x.d.systems.find((s) => s.id === g.id) || null;
    const repos = x.rp ? x.rp.repos.filter((r) => r.host === g.id) : [];
    const want = x.open === g.id && (x.part === 'checks' || x.part === 'advanced') ? x.part : null;
    const parts = [];
    if (!g.orphan) parts.push(part('sign-in', 'Sign-ins', signInTab(g, sys, x.probes, x.cred),
      { add: sys ? h('a', { class: 'btn small', href: `${ADD}/${sys.id}`, 'data-cn-another-signin': g.id }, '+ Another sign-in') : null }));
    if (g.reads.length || (sys && sys.reads)) parts.push(part('reads', 'What dop takes from it', readsTab(g, sys, x.fd)));
    if (g.tools.length || (sys && sys.tools)) parts.push(part('tools', 'Tools for agents', toolsTab(g, sys, x.d.agents)));
    if (CODE[g.id] || repos.length) {
      const el = typeof viewRepositories === 'function' ? await viewRepositories({ host: g.id }) : null;
      if (el) parts.push(part('repositories', `Repositories (${repos.length})`, el));
    }
    if (!g.orphan) {
      parts.push(part('checks', 'Check history', await checksTab(g), { fold: true, open: want === 'checks' }));
      parts.push(part('advanced', 'Advanced (YAML)', advancedTab(g, sys, x.rp), { fold: true, open: want === 'advanced' }));
    }
    return parts;
  }

  async function systems(q) {
    const qs = qsOf(q);
    // a draw that the address left meanwhile is dropped: a slow one must not cover the page of the new address
    const drawFor = location.hash;
    const soft = (v) => (e) => { if (e.message === 'sign in') throw e; return v; };
    const [r, d, probes, rp, sum] = await Promise.all([api('GET', '/api/connect/systems'), api('GET', '/api/connect'), api('GET', '/api/credentials').catch(soft([])),
      api('GET', '/api/repositories').catch(soft(null)), typeof sourcesSummary === 'function' ? sourcesSummary().catch(soft(null)) : null]);
    const want = qs.get('credential');
    if (want && !r.systems.some((g) => g.signIns.some((c) => c.credential === want))) {
      const to = elsewhere(r, want);
      if (to) { location.replace(to); return; }
    }
    // a system page of a model's sign-in (#connections/claude, now ?open=claude) lands on Models, as it did
    const op = qs.get('open');
    if (op && !r.systems.some((g) => g.id === op) && !(rp && rp.repos.some((x) => x.host === op))) {
      const to = elsewhere(r, op);
      if (to) { location.replace(to); return; }
    }
    const f = FILTERS.some(([k]) => k === qs.get('f')) ? qs.get('f') : 'all';
    // a repository on a host without a row (no sign-in of it yet) still has one: its row lists them
    const groups = [...r.systems];
    for (const host of new Set((rp ? rp.repos : []).map((x) => x.host))) {
      if (!groups.some((g) => g.id === host)) groups.push({ id: host, title: CODE[host] || host, line: '', state: 'unset', orphan: true, noSignIn: false, signIns: [], stored: [], reads: [], tools: [], found: 0 });
    }
    const reposOf = (g) => (rp ? rp.repos.filter((x) => x.host === g.id) : []);
    // the address opens a row once (a link from elsewhere, an old system page); a row closed by hand stays closed
    if (openF !== f) { openRows.clear(); closedRows.clear(); openF = f; }
    if (openedFor !== location.hash) {
      openedFor = location.hash;
      const o = qs.get('open') || (want ? (groups.find((g) => g.signIns.some((c) => c.credential === want)) || {}).id : null);
      if (o) openRows.add(o);
    }
    // Code & repositories (Connections → Repositories until 2026-12-30) opens the hosts with repositories, Tickets & alerts
    // (What dop reads) the systems that read: their lists in view, unless the person closed one
    const byFilter = (g) => !qs.get('open') && !closedRows.has(g.id) && ((f === 'code' && reposOf(g).length > 0) || (f === 'reads' && g.reads.length > 0));
    const isOpen = (g) => openRows.has(g.id) || byFilter(g);
    const shown = groups.filter((g) => f === 'all' || (f === 'look' && look(g)) || (f === 'reads' && g.reads.length) || (f === 'code' && (CODE[g.id] || reposOf(g).length)) || (f === 'tools' && g.tools.length))
      .sort((a, b) => (ORDER[a.state] ?? 9) - (ORDER[b.state] ?? 9) || a.title.localeCompare(b.title));
    // what an open row needs besides the list: the feeds (Run now, Turn off) when it reads something
    const needFeeds = f === 'reads' || shown.some((g) => isOpen(g) && g.reads.length);
    const fd = needFeeds && typeof feedsData === 'function' ? await feedsData().catch(soft(null)) : null;
    if (fd && typeof feedFilter !== 'undefined') feedFilter = 'all';
    const x = { d, probes: probes || [], rp, fd, cred: want, part: qs.get('part'), open: qs.get('open') };
    const row = async (g) => {
      const repos = reposOf(g);
      const open = isOpen(g);
      const body = h('div', { class: 'cn-rb', id: `cn-rb-${g.id}`, 'data-cn-body': g.id, hidden: open ? null : '' }, open ? await rowBody(g, x) : null);
      const head = h('button', { type: 'button', class: 'cn-rh', 'aria-expanded': String(open), 'aria-controls': body.id, 'data-cn-head-row': g.id },
        h('span', { class: `sdot ${DOT[g.state] || 'wait'}`, 'aria-hidden': 'true' }), mark(g.id),
        h('span', { class: 'cn-rt' }, h('b', {}, g.title), h('span', { class: `muted ${stateCls(g.state)}`, 'data-cn-state': g.state }, g.orphan ? 'repositories dop reads, no sign-in of it here' : groupWord(g))),
        h('span', { class: 'cn-rs', 'data-cn-line': '' }, signInWords(g, x.probes), g.warning && look(g) ? h('div', { class: 'muted', 'data-cn-warning': '' }, g.warning.replace(/\/(api\/sources\/[a-z0-9-]+\/(?:alertmanager|datadog))/, (_, p) => hookUrl(p))) : null,
          g.found ? h('div', { class: 'muted' }, `${g.found} found on this machine`) : null),
        h('span', { class: 'cn-tags', 'data-cn-tags': '' }, tagEls(takes(g, repos)), CODE[g.id] || repos.length ? h('span', { class: 'muted', 'data-cn-repo-count': String(repos.length) }, ` · ${many(repos.length, 'repository', 'repositories')}`) : null),
        h('span', { class: 'cn-chev', 'aria-hidden': 'true' }));
      const el = h('div', { class: `card cn-r${open ? ' open' : ''}`, 'data-cn-card': g.id, 'data-cn-row': g.id, 'data-state': g.state, id: `cn-row-${g.id}` }, head, body);
      head.addEventListener('click', async () => {
        const now = body.hidden;
        if (now) { openRows.add(g.id); closedRows.delete(g.id); } else { openRows.delete(g.id); closedRows.add(g.id); }
        el.classList.toggle('open', now); head.setAttribute('aria-expanded', String(now)); body.hidden = !now;
        if (now && !body.childNodes.length) {
          body.append(h('p', { class: 'muted small', 'data-cn-loading': '' }, 'loading…'));
          try {
            if (g.reads.length && !x.fd && typeof feedsData === 'function') { x.fd = await feedsData().catch(soft(null)); if (typeof feedFilter !== 'undefined') feedFilter = 'all'; }
            body.replaceChildren(...(await rowBody(g, x)).flat().filter(Boolean));
          } catch (e) { body.replaceChildren(h('p', { class: 'cn-bad small' }, e.message)); }
        }
      });
      return el;
    };
    const rows = await Promise.all(shown.map(row));
    const nLook = groups.filter(look).length;
    const nRepos = rp ? rp.repos.length : null;
    const nSign = r.systems.reduce((n, g) => n + g.signIns.filter((c) => c.credential).length, 0) + (r.unused || []).length;
    // one line under the tabs (owner 2026-12-30): the filters with their counts on the left, the views and Pollers on the
    // right; what the stats line said is on the chips (and their tooltips) and on Every sign-in
    const inF = (k) => (g) => k === 'all' || (k === 'look' && look(g)) || (k === 'reads' && g.reads.length) || (k === 'code' && (CODE[g.id] || reposOf(g).length)) || (k === 'tools' && g.tools.length);
    const readsTip = sum && sum.all ? `${sum.flowing || 0} of ${sum.all} readers flowing${sum.failing ? `, ${sum.failing} failing` : ''}${sum.pollers ? `, ${many(sum.pollers.read, 'item')} read today` : ''}` : null;
    const tip = { all: 'Every system, problems first', look: 'A sign-in fails or is not checked yet, or a reader has a problem', reads: readsTip, code: nRepos !== null ? `${many(nRepos, 'repository', 'repositories')} dop reads` : null, tools: 'Systems whose tools agents can use' };
    const chips = h('div', { class: 'chips cn-filters', role: 'group', 'aria-label': 'Show the systems', 'data-cn-filters': '' }, FILTERS.map(([k, label]) => {
      const n = groups.filter(inF(k)).length;
      return h('a', { class: `chip${f === k ? ' on' : ''}`, href: here({ f: k, open: null, part: null, credential: null }), role: 'button', 'aria-pressed': String(f === k), 'data-cn-filter': k, 'data-n': String(n), title: tip[k] || null,
        ...(k === 'reads' && sum && sum.all ? { 'data-cn-sum-reads': String(sum.flowing || 0) } : {}), ...(k === 'code' && nRepos !== null ? { 'data-cn-sum-repos': String(nRepos) } : {}) },
      label, ' ', h('span', { class: `cn-cn${k === 'look' && n ? ' warn' : ''}${k === 'reads' && sum && sum.failing ? ' bad' : ''}` }, String(n)));
    }));
    const bar = h('div', { class: 'cn-bar', 'data-cn-bar': '' }, chips, cnViews('systems', { signIns: nSign }));
    // not systems: the sign-ins only models use (Models), and the ones nothing uses (the audit)
    const models = r.models || [];
    const unused = r.unused || [];
    const aside = models.length || unused.length ? h('p', { class: 'small muted', 'data-cn-aside': '' },
      models.length ? ['Model sign-ins (', models.map((m) => m.name).join(', '), ') are on ', h('a', { href: '#settings/ai/models', 'data-cn-models-link': String(models.length) }, 'Settings → AI → Models'), '. '] : null,
      unused.length ? [h('a', { href: `${HOME}/audit/unused`, 'data-cn-unused-link': String(unused.length) }, `${many(unused.length, 'unused sign-in')} →`)] : null) : null;
    // Tickets & alerts: what was What dop reads besides the systems (its 24 h numbers, readers on no system, cloud accounts)
    const extras = f === 'reads' && typeof readsExtras === 'function' ? await readsExtras(fd, groups) : null;
    // a failing operator is named first, above the rows (as on What dop reads); the rest of the extras follows them
    const opsFail = extras ? extras.querySelector('[data-ops-failing]') : null;
    if (opsFail) opsFail.remove();
    const folders = (f === 'all' || f === 'code') && typeof me !== 'undefined' && me && me.native && typeof localFolders === 'function' ? localFolders(await api('GET', '/api/local-folders').catch(soft(null))) : null;
    if (location.hash !== drawFor) return;
    shell([...cnHead('connected', { n: groups.length, look: nLook }), bar, opsFail,
      // #systems: the anchor of the old Sources and What dop reads (its links and bookmarks scroll here)
      rows.length ? h('div', { class: 'cn-rows', id: 'systems', 'data-cn-systems': String(rows.length) }, rows)
        : groups.length ? h('p', { class: 'muted', id: 'systems', 'data-cn-none-here': f }, 'No system here. ', h('a', { href: here({ f: null }) }, 'Show all'))
          : h('div', { class: 'zero', id: 'systems', 'data-cn-none': '' }, h('h3', {}, 'Nothing connected yet'), h('p', {}, 'GitHub, Gitea, a cluster, servers over SSH, Jira, Slack…: one form, one save. ', h('a', { href: ADD, 'data-cn-to-add': '' }, 'Open Add →'))),
      extras, folders, aside]);
    // Edit of a repository just pressed: its form in view (a narrow table scrolled back to its start)
    if (typeof repoEditShow !== 'undefined' && repoEditShow) {
      repoEditShow = false;
      const ed = document.querySelector('[data-repo-editor]');
      if (ed) { const c = ed.closest('.card'); if (c) c.scrollLeft = 0; ed.scrollIntoView({ block: 'nearest' }); }
    }
    // the part the address names, or the sign-in it names, once for an address
    const p = qs.get('part');
    const at = want ? document.getElementById(`cn-${want}`) : null;
    const go = at || (p && qs.get('open') ? document.querySelector(`[data-cn-body="${CSS.escape(qs.get('open'))}"] [data-cn-part="${CSS.escape(PARTS.includes(p) ? p : 'sign-in')}"]`) : qs.get('open') ? document.getElementById(`cn-row-${qs.get('open')}`) : null);
    if (go && scrolledFor !== location.hash) { scrolledFor = location.hash; go.scrollIntoView({ block: at ? 'center' : 'start' }); }
  }
  let scrolledFor = null;
  /** The removal of a sign-in: what to remove, ticked; agents lose its tools first; a credential still used is kept. */
  function removePanel(c, key) {
    const rm = h('div', { class: 'cn-rm', hidden: '', 'data-connection-remove-panel': '' });
    const parts = [
      ...c.tools.map((t) => ({ kind: 'ToolServer', name: t.server, label: `ToolServer ${t.server}${t.agents.length ? ` (and its grants to ${t.agents.map((a) => a.name).join(', ')})` : ''}` })),
      ...c.reads.map((r) => ({ kind: r.kind, name: r.name, label: `${r.kind} ${r.name} (reads ${r.what})` })),
      ...(c.credential ? [{ kind: 'Credential', name: c.credential, label: `Credential ${c.credential}${c.elsewhere.length ? `: kept while ${c.elsewhere.join(', ')} ${c.elsewhere.length === 1 ? 'uses' : 'use'} it` : ''}` }] : []),
    ];
    const boxes = parts.map((p) => { const x = h('input', { type: 'checkbox', checked: '', 'data-remove-part': `${p.kind}/${p.name}` }); return { p, x, el: h('label', {}, x, p.label) }; });
    const go = h('button', { class: 'btn small bad', 'data-remove-go': '' }, 'Remove what is ticked');
    go.addEventListener('click', () => act(go, async () => {
      const picked = boxes.filter((b) => b.x.checked).map((b) => ({ kind: b.p.kind, name: b.p.name }));
      if (!picked.length) throw new Error('tick what to remove');
      const r = await api('POST', '/api/connect/remove', { credential: c.credential, ...(c.credential ? {} : { server: (c.tools[0] || {}).server }), parts: picked.length === boxes.length ? 'all' : picked });
      if (r.keep) toast(r.keep);
    }, 'removed'));
    rm.append(h('div', { class: 'muted small' }, 'What to remove? Agents lose these tools first; a credential something else still uses is kept.'), ...boxes.map((b) => b.el), h('div', { class: 'row', style: 'margin-top:6px' }, go));
    const btn = h('button', { class: 'btn small', 'data-connection-remove': key }, 'Remove…');
    btn.addEventListener('click', () => { rm.hidden = !rm.hidden; });
    return [btn, rm];
  }
  const testConn = (name, key) => {
    const out = h('span', { class: 'muted small', 'data-connection-test-out': '' });
    const b = h('button', { class: 'btn small', 'data-connection-test': key }, 'Test');
    b.addEventListener('click', async () => { b.disabled = true; out.textContent = 'testing…'; try { const x = await api('POST', '/api/connections/test', { name }); out.textContent = x.ok ? `works: ${x.note}` : `fails: ${x.note}`; } catch (e) { out.textContent = e.message; } finally { b.disabled = false; } });
    return [b, out];
  };
  /** How a sign-in is rotated: where its value lives. */
  const rotateOf = (c) => {
    const key = c.credential;
    if (c.signIn.connection) return h('a', { class: 'btn small', href: `#connection/${encodeURIComponent(c.signIn.connection)}`, 'data-cn-rotate': key, title: 'Enter the new token: the stored value is replaced, nothing else changes' }, 'Rotate');
    const words = { reference: 'rotates where it lives: sign in again with your CLI (gh auth refresh, glab auth login); dop asks it at use time', helper: 'rotates where it lives: your machine\'s helper is asked at use time', file: 'rotate it in your credentials file: dop connect --export <file> --update, then unlock it again', keychain: 'replace the keychain item; dop reads it at use time', app: 'an app mints short tokens itself: rotate its private key in the app\'s settings' }[c.signIn.how];
    return words ? h('span', { class: 'muted small', 'data-cn-rotate': key }, words) : null;
  };

  function signInTab(g, sys, probes, open) {
    const rows = g.signIns.map((c) => {
      const key = c.credential || `${c.system}:${(c.tools[0] || {}).server || ''}`;
      const p = c.credential ? probes.find((x) => x.credential === c.credential) : null;
      const [rmBtn, rm] = removePanel(c, key);
      return h('section', { class: 'card cn-card', 'data-cn-signin': key, 'data-connection': key, ...(open && open === c.credential ? { 'data-open': '' } : {}), id: `cn-${key}` },
        h('div', { class: 'hd' }, h('div', {}, h('b', {}, c.credential || c.title), h('div', { class: 'muted' }, [HOW[c.signIn.how], c.signIn.from].filter(Boolean).join(': ') || c.signIn.reason))),
        h('div', { class: 'cn-row' }, h('span', {}, 'State'), h('span', { 'data-connection-signin': c.signIn.state, class: stateCls(c.signIn.state) }, stateWord(c.signIn.state), c.signIn.state !== 'ok' && c.signIn.reason !== stateWord(c.signIn.state) ? h('span', { class: 'muted' }, ` · ${c.signIn.reason}`) : null)),
        c.type ? h('div', { class: 'cn-row' }, h('span', {}, 'Type'), h('span', { 'data-cn-type': c.type }, c.type, HOW[c.signIn.how] ? h('span', { class: 'muted' }, ` · ${HOW[c.signIn.how]}`) : null)) : null,
        p && p.expiresAt ? h('div', { class: 'cn-row' }, h('span', {}, 'Expiry'), h('span', { 'data-cn-expiry': String(p.expiresAt) }, until(p.expiresAt))) : null,
        p ? h('div', { class: 'cn-row' }, h('span', {}, 'Checked'), h('span', { class: 'muted' }, `${p.ok ? 'ok' : p.cause || 'failed'} · ${ago(p.at)}`)) : null,
        c.credential && !c.signIn.connection && rotateOf(c) ? h('div', { class: 'cn-row' }, h('span', {}, 'Rotate'), rotateOf(c)) : null,
        (() => {
          // a failing sign-in's fix comes first (owner 2026-12-30): Rotate where dop stores the value, else Edit
          const fails = c.signIn.state === 'failing';
          const test = c.signIn.connection ? testConn(c.signIn.connection, key) : c.credential ? h('a', { class: 'btn small', href: rowHref(g.id, 'checks'), 'data-connection-test': key }, 'Test') : null;
          const rot = c.credential && c.signIn.connection ? rotateOf(c) : null;
          const edit = sys && c.credential ? h('a', { class: `btn small${fails && rot ? '' : ' pri'}`, href: `${ADD}/${sys.id}?credential=${encodeURIComponent(c.credential)}`, 'data-connection-edit': key }, 'Edit') : null;
          if (fails && rot) { rot.classList.add('pri'); rot.dataset.cnFix = ''; } else if (fails && edit) edit.dataset.cnFix = '';
          return h('div', { class: 'cn-acts' }, fails ? [rot || edit, test, rot ? edit : null] : [test, rot, edit], c.credential || c.tools.length ? rmBtn : null);
        })(),
        rm);
    });
    const stored = g.stored.map((x) => h('div', { class: 'cn-opt', 'data-cn-stored': x.name }, h('div', { style: 'flex:1' }, h('div', {}, 'Stored connection ', h('b', {}, x.name)), h('div', { class: 'muted' }, (x.usedBy || []).length ? `used by ${x.usedBy.join(', ')}; no credential signs in with it` : 'no credential signs in with it yet')),
      h('div', { class: 'cn-acts' }, sys ? h('a', { class: 'btn small pri', href: `${ADD}/${sys.id}`, 'data-cn-use-stored': x.name }, 'Use it') : null, h('a', { class: 'btn small', href: `#connection/${encodeURIComponent(x.name)}` }, 'Open'))));
    const receives = g.reads.some((x) => x.receive);
    const none = g.noSignIn
      ? h('p', { 'data-cn-nosignin': 'needed' }, h('b', { class: 'cn-ok' }, 'No sign-in needed. '), receives ? `${g.title} pushes to dop's webhook: nothing to sign in to. Its address and the last alert are on `
        : `dop uses ${g.title} without a sign-in: its tools reach it inside your network. They are on `, h('a', { href: `#cn-rb-${g.id}`, onclick: (e) => { e.preventDefault(); const el = document.querySelector(`[data-cn-body="${CSS.escape(g.id)}"] [data-cn-part="${receives ? 'reads' : 'tools'}"]`); if (el) el.scrollIntoView({ block: 'start' }); } }, receives ? 'What dop takes from it' : 'Tools for agents'), ' below.')
      : h('p', { class: 'muted', 'data-cn-nosignin': '' }, `No sign-in to ${g.title} yet.`);
    return [rows.length ? h('div', { class: 'cn-cards', 'data-connection-cards': String(rows.length) }, rows) : none,
      stored.length ? h('div', { class: 'card cn-step', 'data-cn-stored-list': String(stored.length) }, h('h3', {}, 'Stored, no credential yet'), stored) : null,
      g.found ? h('p', { class: 'small', 'data-cn-found': String(g.found) }, `${many(g.found, 'sign-in')} of ${g.title} found on this machine: `, h('a', { href: ADD, 'data-cn-found-link': '' }, 'Suggested from this machine →')) : null,
    ];
  }

  /**
   * What dop takes from a system: each reader as What dop reads drew it (its state, last and next look, today's count,
   * Run now, Turn off, its poller and settings), when the feeds are read (`fd`, feedsData); a receiver keeps its webhook.
   */
  function readsTab(g, sys, fd) {
    // the feed of a reader: its own resource, or the Intake whose repositories it reads (gitea-ops of Intake gitea)
    const feedOf = (x) => (fd ? fd.feeds.find((f) => f.r.kind === x.kind && f.r.name === x.name)
      || fd.feeds.find((f) => f.r.kind === x.kind && x.name.startsWith(`${f.r.name}-`)) : null);
    const shownFeed = new Set();
    const recv = (x) => [x.receive ? h('div', { class: 'small', 'data-cn-receiver': x.name }, `Webhook to set in ${/\/datadog$/.test(x.receive.path) ? 'Datadog (Integrations → Webhooks)' : 'the Alertmanager'}: `, h('code', { 'data-cn-hook': '' }, hookUrl(x.receive.path)), ' · ', h('a', { href: '#settings/access/tokens/webhooks' }, 'its token')) : null,
      x.receive && x.on ? h('div', { class: `small ${x.receive.stale ? '' : 'cn-ok'}`, 'data-cn-push': x.receive.stale ? 'stale' : 'ok' }, pushWord(x.receive)) : null];
    const rows = g.reads.map((x) => { const f = feedOf(x); if (f && shownFeed.has(f.key || `${f.r.kind}/${f.r.name}`)) return null;
      if (f) shownFeed.add(f.key || `${f.r.kind}/${f.r.name}`);
      // one feed row for an Intake that reads several repositories, the names of what it reads under it
      const same = f ? g.reads.filter((y) => feedOf(y) === f && y.name !== f.r.name).map((y) => y.name) : [];
      return f ? h('div', { class: 'cn-feed', 'data-cn-read': `${x.kind}/${x.name}`, 'data-on': String(x.on), ...(x.state ? { 'data-read-state': x.state } : {}) },
      fd.row(f, { last: f.c && f.c.last ? ago(f.c.last.at) : null }), same.length ? h('div', { class: 'small muted', 'data-cn-read-as': same.join(',') }, `reads as ${same.join(', ')}`) : null, recv(x))
      : h('div', { class: 'cn-opt', 'data-cn-read': `${x.kind}/${x.name}`, 'data-on': String(x.on), ...(x.state ? { 'data-read-state': x.state } : {}) },
      h('div', { style: 'flex:1' }, h('div', {}, h('span', { class: 'kd' }, x.kind), ' ', h('b', {}, x.name), x.on ? null : h('span', { class: 'pill', style: 'margin-left:6px' }, 'off'),
        x.on && x.state === 'failing' ? h('span', { class: 'pill bad', style: 'margin-left:6px' }, 'failing') : null),
        h('div', { class: 'muted' }, `${x.receive ? `receives ${x.what}: ${/\/datadog$/.test(x.receive.path) ? 'Datadog' : 'the Alertmanager'} pushes them, no sign-in needed` : `reads ${x.what}`}${x.credential ? ` · signs in with ${x.credential}` : ''}`),
        recv(x),
        !x.receive && x.on && x.reason && x.state !== 'ok' ? h('div', { class: 'muted small' }, x.reason) : null),
      h('a', { class: 'btn small', href: `#config/${x.kind}/${encodeURIComponent(x.name)}` }, 'Open')); });
    return [rows.length ? h('div', { 'data-cn-reads': String(rows.length) }, rows.filter(Boolean)) : h('p', { class: 'muted', 'data-cn-reads': '0' }, `dop reads nothing from ${g.title} yet.`),
      h('p', { class: 'small' }, sys && sys.reads ? [h('a', { href: `${ADD}/${sys.id}`, 'data-cn-read-add': '' }, `Read its ${sys.reads.what} →`), ' · '] : null, h('a', { href: `${HOME}?f=reads`, 'data-cn-all-reads': '' }, 'Everything dop reads →'))];
  }

  function toolsTab(g, sys, agents) {
    const kit = window.dopAgents && window.dopAgents.tools;
    const tg = g.toolGrants || null;
    const rows = g.tools.map((t) => {
      const lv = new Map(t.agents.map((a) => [a.name, a.level]));
      const pend = new Map(t.agents.filter((a) => a.pending).map((a) => [a.name, a.pending]));
      // the agent's other tools of this system that are on: none, and Off asks first
      const last = (name) => !g.tools.some((x) => x.server !== t.server && x.agents.some((y) => y.name === name && y.level !== 'off'));
      const sw = (a) => {
        const cur = lv.get(a.name) || 'off';
        const p = pend.get(a.name);
        const ask = h('div', { 'data-tool-ask': `${t.server}/${a.name}` }, kit ? kit.offLine(a.name, t.server) : null);
        const grp = h('div', { class: 'cn-lv', role: 'group', 'aria-label': `${t.server} for ${a.title || a.name}`, 'data-cn-agent-switch': a.name });
        const go = async (k) => {
          for (const x of grp.children) x.disabled = true;
          try {
            const r = await api('POST', `/api/agents/${encodeURIComponent(a.name)}/tools`, { server: t.server, level: k });
            if (kit) kit.remember(a.name, t.server, r);
            toast(kit ? kit.savedWord(r, t.server, a.name, k) : r.status === 'proposed' ? `Proposal #${r.id} waits for approval` : `${t.server} for ${a.name}: in force`);
            if (window.dopAgents) window.dopAgents.reset();
            refresh();
          } catch (e) { failed(e); for (const x of grp.children) x.disabled = false; }
        };
        for (const [k, label] of [['off', 'Off'], ['read', 'Read'], ['write', 'Read + write']]) {
          const none = (k === 'write' && t.writes === 0) || (k === 'read' && t.reads === 0);
          const b = h('button', { type: 'button', 'aria-pressed': String(cur === k), 'data-cn-level': k, disabled: none || (p && k !== 'off') ? '' : null, ...(none ? { title: k === 'write' ? `${t.server} has no write commands${t.writeIn ? `: they are in ${t.writeIn.join(', ')}` : ''}` : `${t.server} has no read-only tools` } : {}) }, label);
          b.addEventListener('click', () => {
            if (cur === k) return;
            if (k === 'off' && kit && last(a.name)) { kit.askOff(ask, a.name, t.server, () => go(k)); return; }
            go(k);
          });
          grp.append(b);
        }
        return h('div', { class: 'cn-trow-wrap' },
          h('div', { class: 'cn-trow', 'data-cn-tool-agent': `${t.server}/${a.name}`, 'data-level': cur }, h('span', {}, h('a', { href: `#settings/ai/agents/${encodeURIComponent(a.name)}` }, a.title || a.name), h('span', { class: 'muted small', 'data-cn-level-now': cur }, ` · ${cur === 'custom' ? 'custom tools' : cur === 'off' ? 'off' : cur === 'read' ? 'read' : 'read + write'}`)), grp),
          p && kit ? kit.pendingLine(a.name, t.server, p, cur, () => refresh()) : null, ask, kit ? kit.undoBar(a.name, t.server, () => refresh()) : null);
      };
      return h('section', { class: 'card cn-step', 'data-cn-tool': t.server },
        h('h3', {}, t.title, h('span', { class: 'muted small' }, ` ${t.server}${t.credential ? ` · signs in with ${t.credential}` : ''}`)),
        t.writes === 0 && t.reads && kit ? kit.noWriteLine(t.server, { sys: sys ? sys.id : g.id, type: t.type, title: g.title, credential: t.credential, writeIn: t.writeIn }) : null,
        h('div', { class: 'cn-trows' }, agents.filter((a) => a.role !== 'arbiter').map(sw)),
        h('p', { class: 'muted small', style: 'margin:8px 0 0', 'data-cn-tools-how': tg && tg.you ? 'direct' : 'propose' }, 'Read gives its read-only tools; Read + write adds the ones that change things, which still wait for approval when they run. ',
          tg && tg.you ? 'A switch is in force at once (you may approve it yourself); Undo stays on the row for 10 seconds.' : `Taking away is at once; giving more waits for approval${tg && tg.why ? ` (${tg.why})` : ''}.`));
    });
    return [rows.length ? h('div', { 'data-cn-tools': String(rows.length) }, rows) : h('p', { class: 'muted', 'data-cn-tools': '0' }, `No tools of ${g.title} for agents yet.`),
      sys && sys.tools ? h('p', { class: 'small' }, h('a', { href: `${ADD}/${sys.id}`, 'data-cn-tools-add': '' }, `Give its tools to agents →`)) : null];
  }

  async function checksTab(g) {
    const names = g.signIns.map((c) => c.credential).filter(Boolean);
    const r = names.length ? await api('GET', `/api/connect/checks?credential=${encodeURIComponent(names.join(','))}`).catch((e) => { if (e.message === 'sign in') throw e; return { checks: {} }; }) : { checks: {} };
    const blocks = g.signIns.map((c) => {
      const key = c.credential || c.title;
      const hist = (c.credential && r.checks[c.credential]) || [];
      return h('section', { class: 'card cn-step', 'data-cn-check': key },
        h('h3', {}, key, h('span', { class: `small ${stateCls(c.signIn.state)}` }, ` ${stateWord(c.signIn.state)}`)),
        h('div', { class: 'cn-acts' }, c.signIn.connection ? testConn(c.signIn.connection, key) : h('span', { class: 'muted small' }, 'checked by itself every 30 minutes')),
        hist.length ? h('table', { class: 't', 'data-cn-history': String(hist.length) }, h('thead', {}, h('tr', {}, ['When', 'Result', 'Checked', 'Detail'].map((x) => h('th', {}, x)))),
          h('tbody', {}, hist.map((p) => h('tr', { 'data-cn-check-row': p.ok ? 'ok' : 'failing' }, h('td', { class: 'muted' }, ago(p.at)), h('td', {}, h('span', { class: `pill ${p.ok ? 'ok' : 'bad'}` }, p.ok ? 'ok' : p.cause || 'failed')), h('td', { class: 'muted' }, p.checked), h('td', {}, p.ok ? p.note || '' : `${p.error || ''}${p.fix ? ` — ${p.fix}` : ''}`)))))
          : h('p', { class: 'muted small', 'data-cn-history': '0' }, c.credential ? 'No check yet: the first runs within 30 minutes.' : c.signIn.reason));
    });
    return [blocks.length ? blocks : h('p', { class: 'muted' }, 'Nothing to check: no sign-in yet.'), h('p', { class: 'small' }, h('a', { href: `${HOME}/audit/checks`, 'data-cn-all-checks': '' }, 'Every credential check in one table →'))];
  }

  function advancedTab(g, sys, rp) {
    // a reader of one repository of an Intake (gitea-ops of Intake gitea) is edited in that Intake
    const docOf = (x) => { const r = x.kind === 'Intake' && rp ? rp.repos.find((y) => y.intake && y.intake.as === x.name && y.intake.doc) : null; return r ? r.intake.doc : x.name; };
    const raw = [...g.signIns.filter((c) => c.credential).map((c) => ['Credential', c.credential]), ...g.tools.map((t) => ['ToolServer', t.server]),
      ...[...new Set(g.reads.map((x) => `${x.kind}/${docOf(x)}`))].map((k) => k.split('/'))];
    const conns = [...new Set([...g.signIns.map((c) => c.signIn.connection).filter(Boolean), ...g.stored.map((x) => x.name)])];
    return [h('p', { class: 'sub' }, 'Each part in its own editor, as YAML or a form. A change here is the same save as anywhere: what gives more access waits for approval.'),
      h('div', { class: 'cn-adv', 'data-connection-advanced': '' }, raw.length || conns.length ? h('ul', {}, raw.map(([k, n]) => h('li', {}, h('a', { href: `#config/${k}/${encodeURIComponent(n)}`, 'data-connection-raw': `${k}/${n}` }, `${k} ${n}`))),
        conns.map((n) => h('li', {}, h('a', { href: `#connection/${encodeURIComponent(n)}`, 'data-connection-raw': `connection/${n}` }, `Stored connection ${n}`)))) : h('p', { class: 'muted' }, 'No part yet.')),
      sys ? h('p', { class: 'small' }, 'Or all of it in one form: ', h('a', { href: `${ADD}/${sys.id}` }, 'Connect a system →')) : null];
  }

  /** #connections/<system>[/<tab>] (the system's page in tabs until 2026-12-30): its row in Connected, open at that part. */
  const TAB_PART = { 'sign-in': 'sign-in', reads: 'reads', tools: 'tools', checks: 'checks', advanced: 'advanced', repositories: 'repositories' };
  function systemHref(id, tab, q) {
    const qs = qsOf(q);
    qs.delete('open'); qs.delete('part');
    const rest = qs.toString();
    return rowHref(id, TAB_PART[tab] || null, rest ? `&${rest}` : '');
  }
  /** The old Settings → AI → Connections: every system now (a credential's card is on its system's page). */
  async function cards(rest) { location.replace(rest ? `${HOME}?credential=${encodeURIComponent(rest)}` : HOME); }

  window.dopConnect = { flow, cards, systems, systemHref, mark };
})();
