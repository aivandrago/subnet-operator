// dop · Agents (owner 2026-12-22): one thing in the UI, an Agent = a role + the problems it solves. Underneath stay two
// kinds: an Agent (who: model, tools, credentials, memory, limits) and a Playbook (how: match, steps, tiers, verify,
// rollback), which names its agent. Settings → AI → Agents is a shelf of agent cards with a "describe the problem"
// search over the recipes' match hints and labels; #settings/ai/agents/<name> is one agent: its access, the sources
// that route work to it, the problems it solves (its playbooks), its instructions. Every change goes through the normal
// config save: what gives more access becomes a proposal that waits for Approve, as everywhere (nothing here bypasses it).
// Uses the page's helpers (h, api, shell, settingsTabs, blk, sdot, ago, many, toast, failed, refresh, accessEl, route,
// proposalBox), read when it runs.
(() => {
  'use strict';
  const css = `
.ag-q{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 14px}
.ag-q input{flex:1;min-width:220px;max-width:520px;font-size:15px;padding:9px 14px;border-radius:10px}
.ag-q .muted{font-size:12.5px}
/* the shelf (owner 2026-12-27 «make Agents like the Operators tiles»): the Operators page's grid and tiles (.opgrid,
   .optile, .opt-*: one design, drawn in app.css), plus what only an agent has: its colour by role, the state dot on
   its icon, the recipe chips, a tile hidden by the search */
.ag-shelf>.optile[hidden]{display:none}
[data-k=ag-task]{--g1:#A78BFA;--g2:#4F46E5;--k:#6D28D9;--kd:#C4B5FD}
[data-k=ag-coordinator]{--g1:#38BDF8;--g2:#2563EB;--k:#1D4ED8;--kd:#93C5FD}
[data-k=ag-chat]{--g1:#34D399;--g2:#0D9488;--k:#047857;--kd:#6EE7B7}
[data-k=ag-arbiter]{--g1:#FBBF24;--g2:#D97706;--k:#B45309;--kd:#FCD34D}
.ag-tile .opt-ic[data-agent-dot=bad]::after,.ag-tile .opt-ic[data-agent-dot=warn]::after{content:"";position:absolute;top:-4px;right:-4px;width:13px;height:13px;border-radius:50%;background:var(--bad);box-shadow:0 0 0 2.5px var(--panel);z-index:2}
.ag-tile .opt-ic[data-agent-dot=warn]::after{background:var(--you)}
:root .ag-shelf .optile a.opt-n{color:var(--ink)}
.ag-tile .opt-n b{font-weight:inherit}
.ag-tile .opt-why{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.ag-tile .aghl{font:500 11.5px/1.6 var(--mono);color:var(--ink2)}
/* one column on a phone: each tile its own height (one height for all leaves holes under the short ones) */
@media(max-width:760px){.ag-shelf{grid-auto-rows:auto}}
.ag-chips{display:flex;flex-wrap:wrap;gap:4px}
.ag-chip{display:inline-flex;align-items:center;gap:5px;padding:1px 8px;border-radius:12px;border:1px solid var(--line);background:var(--sunk);color:var(--ink2);font-size:12px;max-width:100%;min-width:0}
.ag-chip .agct{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.ag-chip[hidden]{display:none}
.ag-chip.more{color:var(--mute)}
.ag-chip.hit{border-color:var(--focus);color:var(--ink)}
.ag-chip .tier{height:auto;font-size:10.5px;padding:0 5px}
.ag-store{font:500 11px/1.6 var(--mono);padding:0 6px;border-radius:5px;background:var(--youbg);color:var(--yout)}
.ag-none{margin-top:10px}
.ag-un{margin-top:18px}
.ag-un li{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:4px 0}
.ag-head{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin:0 0 4px}
.ag-head h1{margin:0;font-size:22px}
.ag-kv{display:grid;grid-template-columns:max-content 1fr;gap:4px 14px;font-size:13px;margin:8px 0 14px}
.ag-kv dt{color:var(--mute)}
.ag-kv dd{margin:0;min-width:0}
.ag-rows{display:flex;flex-direction:column;gap:6px}
.ag-row{border:1px solid var(--line2);border-radius:10px;background:var(--panel)}
.ag-row>summary{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 12px;cursor:pointer;list-style:none}
.ag-row>summary::-webkit-details-marker{display:none}
.ag-row>summary::before{content:'▸';color:var(--mute);font-size:11px}
.ag-row[open]>summary::before{content:'▾'}
.ag-row>summary b{font-weight:600}
.ag-row .agb{padding:0 14px 12px 30px;font-size:13px}
.ag-row .agb ol{margin:6px 0;padding-left:18px}
.ag-row .agb li{margin:3px 0}
.ag-row .agb .tier{margin-right:6px}
.ag-acc{display:flex;flex-direction:column;gap:6px}
.ag-acc .ag-ai{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border:1px solid var(--line2);border-radius:10px;background:var(--panel);padding:8px 12px;font-size:13px}
.ag-acc .ag-ai .sp{flex:1;min-width:160px}
.ag-acc .ag-ai .btn{font-size:12px;padding:2px 9px}
.ag-add{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px}
.ag-tools{display:flex;flex-direction:column;gap:6px}
.ag-tool{border:1px solid var(--line2);border-radius:10px;background:var(--panel);padding:9px 12px;font-size:13px;display:flex;flex-direction:column;gap:6px}
.ag-tool[data-level=read],.ag-tool[data-level=write],.ag-tool[data-level=custom]{border-color:var(--focus)}
.ag-th{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.ag-th .sp{flex:1;min-width:200px}
.ag-tn{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}
.ag-sn{font:500 11.5px/1.4 var(--mono);color:var(--mute);white-space:nowrap}
.ag-tdot{width:9px;height:9px;border-radius:50%;background:var(--line);flex:none}
.ag-tdot.on{background:var(--ok)}
.ag-sw{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;flex:none}
.ag-sw button{border:0;border-right:1px solid var(--line);background:var(--panel);color:var(--ink2);font:500 12.5px/1 inherit;padding:7px 11px;cursor:pointer}
.ag-sw button:last-child{border-right:0}
.ag-sw button[aria-pressed=true]{background:var(--sel);color:var(--ink);box-shadow:inset 0 -2px 0 var(--focus)}
.ag-sw button[disabled]{opacity:.45;cursor:default}
.ag-signin,.ag-scope,.ag-pend{display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:12.5px}
.ag-signin{padding:6px 9px;border-radius:8px;background:var(--youbg);color:var(--yout)}
.ag-signin .btn{font-size:12px;padding:2px 9px}
.ag-pend{color:var(--yout)}
.ag-pend .btn,.ag-undo .btn,.ag-offq .btn{font-size:12px;padding:2px 9px}
.ag-undo,.ag-offq{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12.5px;padding:5px 9px;border-radius:8px;background:var(--sunk)}
.ag-undo{color:var(--ink2)}
.ag-offq{background:var(--youbg);color:var(--yout)}
.ag-nowrite{font-size:12px}
.ag-scope .chip{font-size:12px;padding:2px 9px}
.ag-h3{margin:14px 0 6px;font-size:13px}
.ag-adv{margin-top:12px}
.ag-adv>summary{cursor:pointer;color:var(--ink2);font-size:13px}
.ag-tile .opt-tl{font:500 11.5px/1.5 var(--mono);color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0}
@media (max-width:640px){.ag-th .sp{min-width:0;flex-basis:100%}.ag-sw{width:100%}.ag-sw button{flex:1;padding:8px 4px}}
.ag-add select,.ag-add input{font-size:13px}
.ag-ins pre{white-space:pre-wrap;max-height:320px;overflow:auto;font-size:12.5px;background:var(--sunk);border-radius:8px;padding:10px 12px;margin:6px 0}
.ag-ins textarea{width:100%;min-height:240px;font-family:var(--mono);font-size:12.5px}
.ag-kpis{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin:8px 0 10px}
.ag-kpi{border:1px solid var(--line2);border-radius:10px;background:var(--panel);padding:8px 10px;display:flex;flex-direction:column;gap:2px}
.ag-kpi b{font:600 17px/1.2 var(--mono)}
.ag-kpi span{font-size:11.5px;color:var(--mute)}
.ag-finds{list-style:none;padding:0;margin:6px 0 10px;display:flex;flex-direction:column;gap:6px}
.ag-finds li{border:1px solid var(--line2);border-radius:10px;background:var(--panel);padding:8px 12px;font-size:13px}
.ag-finds .btn{margin-left:6px}
[data-stats-recipes],[data-stats-versions]{display:block;overflow-x:auto}
@media (max-width:640px){.ag-kpis{grid-template-columns:repeat(2,1fr)}.ag-row .agb{padding-left:14px}.ag-kv{grid-template-columns:1fr}.ag-kv dt{margin-top:4px}}
.ag-model{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13px}
.ag-model select{font-size:13px}
.ag-scope2{display:flex;flex-direction:column;gap:5px}
.ag-repos{display:flex;gap:5px;align-items:center;flex-wrap:wrap;font-size:12.5px}
.ag-repos input{font-size:12.5px;padding:2px 7px;width:150px}
.ag-x{border:0;background:none;color:var(--mute);cursor:pointer;padding:0 0 0 2px;font-size:13px;line-height:1}
.ag-tool[data-changed],.ag-row[data-changed],.ag-model[data-changed]{box-shadow:inset 3px 0 0 var(--you)}
.ag-tool[data-level=w0]{border-color:var(--focus)}
.ag-fields{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px;margin:8px 0}
.ag-f{display:flex;flex-direction:column;gap:2px}
.ag-from,.ag-unrouted{display:flex;gap:4px 6px;align-items:center;flex-wrap:wrap;margin:2px 0 6px}
.ag-unrouted{margin-top:10px}
.ag-src{display:inline-flex;gap:4px;align-items:center;flex-wrap:wrap}
.ag-src .btn{font-size:12px;padding:2px 9px}
.ag-f input{font-size:13px}
.ag-row .agb li select{font-size:12px;padding:1px 4px;margin-right:6px}
.ag-savebar{position:sticky;bottom:0;z-index:5;display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:14px 0;padding:10px 14px;border:1px solid var(--focus);border-radius:12px;background:var(--panel);box-shadow:0 -4px 18px rgba(0,0,0,.08)}
.ag-savebar[hidden]{display:none}
.ag-savebar input{flex:1;min-width:160px;font-size:13px}
.ag-savebar [data-agent-save-tier=W1]{color:var(--yout)}
.ag-savebar [data-agent-save-tier=error]{color:var(--bad)}
.ag-raw{margin:6px 0 10px;padding-left:18px;font-size:13px}
.ag-raw li{margin:3px 0}
@media (max-width:640px){.ag-savebar{padding:8px 10px}.ag-savebar input{flex-basis:100%}.ag-repos input{width:120px}}
`;
  let styled = false;
  const style = () => { if (styled) return; styled = true; document.head.append(h('style', { 'data-ag-style': '' }, css)); };

  /** The label of a resource that came from the Hyperhands store (docs/agents.md). */
  const STORE_LABEL = 'dop.hypersurgery.dev/source';
  const TITLE_NOTE = 'dop.hypersurgery.dev/title';
  const TIER_RANK = { R: 0, W0: 1, W1: 2, W2: 3, X: 4 };
  const WEEK = 7 * 864e5;
  /** Recipe chips on a card before "+N": the cards of a row stay about one height. */
  const CHIPS = 3;
  const MONTH = 30 * 864e5;
  /** The search text and the recipe rows a person opened: kept while the live updates redraw the page. */
  const st = { q: '', open: new Set(), access: new Map(), connect: new Set(), scope: new Map(), days: 30 };
  let cache = null;

  /** Name → title: a title annotation, else the name in words (cert-sentinel → Cert Sentinel). */
  const ACRONYMS = new Set('ci cd db dns tls ssl k8s aws gcp api sre pr vm io ssh mcp iam sql vpn cdn http https url ip id'.split(' '));
  const titleOf = (e) => (e && e.annotations && e.annotations[TITLE_NOTE]) || String(e ? e.name : '').split(/[-_]+/).filter(Boolean).map((w) => (ACRONYMS.has(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
  const fromStore = (e) => !!(e && e.labels && e.labels[STORE_LABEL] === 'store');
  const maxTier = (steps) => (steps || []).reduce((m, s) => (TIER_RANK[s.tier || 'R'] > TIER_RANK[m] ? s.tier || 'R' : m), 'R');
  const recipeTitle = (p) => (p.spec && p.spec.title) || p.name;
  const agentHref = (name, q) => `#settings/ai/agents/${encodeURIComponent(name)}${q || ''}`;
  const editHref = (e) => `#config/${e.kind}/${encodeURIComponent(e.name)}${e.workspace ? '' : '/shared'}/edit`;
  const here = (e) => !e.workspace || e.workspace === (me && me.workspace);
  /** One per name: the profile's own wins over a shared one of the same name. */
  const one = (xs) => { const m = new Map(); for (const e of xs) if (!m.has(e.name) || e.workspace) m.set(e.name, e); return [...m.values()].sort((a, b) => a.name.localeCompare(b.name)); };

  /** Everything the shelf and an agent page read, at most every few seconds (the live updates redraw often). */
  async function load(force) {
    if (!force && cache && Date.now() - cache.at < 4000) return cache;
    const soft = (e) => { if (e.message === 'sign in') throw e; return null; };
    const [cat, tasks, svc, fl, acc, fails, oc] = await Promise.all([api('GET', '/api/catalogue'), api('GET', '/api/tasks?view=list').catch(soft), api('GET', '/api/services').catch(soft), api('GET', '/api/fleet').catch(soft), api('GET', '/api/estimates/accuracy').catch(soft), api('GET', '/api/failures?days=30').catch(soft), api('GET', '/api/oncall').catch(soft)]);
    const mine = cat.filter(here);
    const agents = one(mine.filter((e) => e.kind === 'Agent'));
    const recipes = one(mine.filter((e) => e.kind === 'Playbook'));
    const byName = new Map(agents.filter((a) => a.spec).map((a) => [a.name, a]));
    const of = new Map(agents.map((a) => [a.name, []]));
    const unassigned = [];
    for (const p of recipes) { const a = p.spec && byName.get(p.spec.agent); if (a) of.get(a.name).push(p); else unassigned.push(p); }
    const items = ((svc && svc.services) || []).flatMap((s) => s.items.map((i) => ({ ...i, connection: s.connection || null })));
    cache = {
      at: Date.now(), cat: mine, agents, recipes, of, unassigned, tasks: Array.isArray(tasks) ? tasks : [], items,
      acc: new Map(((acc && acc.playbooks) || []).map((r) => [r.playbook, r])),
      // why its runs failed (SPEC §5.10.21): per agent, the counts per cause category
      fails: new Map(((fails && fails.agents) || []).map((r) => [r.name, r])),
      working: Object.fromEntries(((fl && fl.agents) || []).map((a) => [a.name, a.working])),
      // on call (schedule.js, SPEC §5.21): per agent with a schedule, on duty now or when next
      duty: new Map(((oc && oc.agents) || []).map((x) => [x.agent, x])),
      tools: new Map(one(mine.filter((e) => e.kind === 'ToolServer')).map((e) => [e.name, e])),
      creds: one(mine.filter((e) => e.kind === 'Credential')), servers: one(mine.filter((e) => e.kind === 'ToolServer')),
      intakes: one(mine.filter((e) => e.kind === 'Intake')), policies: one(mine.filter((e) => e.kind === 'Policy')),
    };
    return cache;
  }

  /** Runs of an agent's recipes: this week, and over 30 days the ended ones, success and spend per run. */
  function runsOf(d, recipes) {
    const names = new Set(recipes.map((p) => p.name));
    const now = Date.now();
    const xs = d.tasks.filter((t) => t.playbook && names.has(t.playbook));
    const week = xs.filter((t) => t.created >= now - WEEK).length;
    const month = xs.filter((t) => t.created >= now - MONTH);
    const done = month.filter((t) => t.state === 'Done').length;
    const failed = month.filter((t) => t.state === 'Failed').length;
    const spent = month.reduce((s, t) => s + (t.spent || 0), 0);
    const day = new Date(now); day.setHours(0, 0, 0, 0);
    const last = xs.reduce((m, t) => Math.max(m, t.updated || t.created || 0), 0);
    const today = xs.filter((t) => (t.updated || t.created) >= day.getTime()).reduce((s, t) => s + (t.spent || 0), 0);
    return { week, runs: month.length, done, failed, success: done + failed ? Math.round((100 * done) / (done + failed)) : null, perRun: month.length ? spent / month.length : null, last: last || null, today };
  }
  const healthLine = (r) => (r.runs ? `${many(r.runs, 'run')}${r.success === null ? '' : ` · ${r.success}% ok`} · $${r.perRun.toFixed(2)}/run${r.week ? ` · ${r.week} this week` : ''}` : 'no runs yet');
  /** How long a recipe usually takes and how often its estimate held (the estimator's accuracy, last 30 runs), when it has runs. */
  const dur = (ms) => (ms < 36e5 ? `${Math.max(1, Math.round(ms / 6e4))} min` : `${(ms / 36e5).toFixed(1)} h`);
  const etaOf = (d, p) => { const r = d.acc && d.acc.get(p.name); if (!r || !(r.p50 > 0)) return null; return `usually ~${dur(r.p50)}${r.withinP80 !== null && r.withinP80 !== undefined ? ` · on time ${r.withinP80}%` : ''}`; };
  const FAIL_WORD = { tool: 'missing tool', permission: 'missing permission', context: 'missing context', plan: 'wrong plan', infra: 'infrastructure', budget: 'budget or time', human: 'stopped by people', bug: 'dop bug' };
  /** "fails: mostly missing context" on a failing agent's tile: the top cause of its failed runs in 30 days. */
  const failsOf = (d, a) => { const f = d.fails && d.fails.get(a.name); return f && f.top ? f : null; };
  const tierBadge = (t) => h('span', { class: `tier ${t}`, title: TIERS.find((x) => x[0] === t) ? TIERS.find((x) => x[0] === t)[1] : t }, t);
  const limitsText = (l) => (l ? [l.maxTurns ? `${l.maxTurns} turns` : null, l.budgetUsd !== undefined ? `$${l.budgetUsd} a task` : null, l.wallClock || null, l.wip ? `${l.wip} at once` : null].filter(Boolean).join(' · ') : '') || 'defaults';
  /** Which switch an allow list is on a server (core's agent-tools.ts levelOf): read, write (read + write) or custom. */
  const globRe = (g) => new RegExp(`^${g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
  function levelIn(allow, ts) {
    const tools = (ts && ts.spec && ts.spec.tools) || [];
    if (!tools.length) return 'custom';
    const read = tools.filter((t) => t.tier === 'R').map((t) => t.name);
    const write = tools.filter((t) => t.tier === 'W0' || t.tier === 'W1').map((t) => t.name);
    const covers = (a, t) => a === t || globRe(a).test(t);
    if (allow.some((a) => !tools.some((t) => covers(a, t.name)))) return 'custom';
    const picked = new Set(tools.filter((t) => allow.some((a) => covers(a, t.name))).map((t) => t.name));
    const same = (xs) => xs.length === picked.size && xs.every((x) => picked.has(x));
    return read.length && same(read) ? 'read' : write.length && same([...read, ...write]) ? 'write' : 'custom';
  }
  /** "Tools: github-cli (read), cluster (read + write)" for a tile. */
  // a built-in agent's tools are core's own and read-only (the arbiter); a server the page does not know: its name only
  const toolsLine = (d, s, a) => ((s.tools || []).length ? `Tools: ${(s.tools || []).map((t) => (d.tools.has(t.server) ? `${t.server} (${LEVEL_LINE[levelIn(t.allow || [], d.tools.get(t.server))]})` : a && a.builtin ? `${t.server} (read)` : t.server)).join(', ')}` : 'Tools: none');
  const accessText = (s) => [...(s.credentials || []), ...(s.tools || []).map((t) => t.server)].join(', ') || 'no access';

  // ---------------------------------------------------------------- the problem search (like the site's store shelf)
  const STOP = new Set('a an the our my we us i is are be was it its to of in on at for and or with too so not no can just all any this that they me keeps keep'.split(' '));
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const stem = (w) => (w.length > 4 ? w.replace(/(ing|ed|es|s|e)$/, '') : w);
  const wordsOf = (p) => norm([recipeTitle(p), p.name, ...((p.spec && p.spec.match && p.spec.match.hints) || []), ...((p.spec && p.spec.match && p.spec.match.labels) || [])].join(' ')).split(' ').filter(Boolean);
  /** Does a recipe answer the words: at least half of them start a word of its title, hints or labels (or share its stem). */
  function hits(p, q) {
    const qw = norm(q).split(' ').filter((x) => x && !STOP.has(x));
    if (!qw.length) return false;
    const ws = wordsOf(p);
    const n = qw.filter((x) => ws.some((w) => w.startsWith(x) || (x.length >= 4 && stem(w) === stem(x)))).length;
    return n > 0 && n >= Math.ceil(qw.length / 2);
  }
  const agentHits = (a, rs, q) => rs.filter((p) => hits(p, q)).map((p) => p.name).concat(hits({ name: a.name, spec: { title: titleOf(a) } }, q) ? ['*'] : []);

  // ---------------------------------------------------------------- the shelf
  /** An agent's pictogram on the 24 grid (the Operators tiles' style): a small robot head. */
  const AG_ICON = { t: 'M7.5 8h9A3.5 3.5 0 0 1 20 11.5v5A3.5 3.5 0 0 1 16.5 20h-9A3.5 3.5 0 0 1 4 16.5v-5A3.5 3.5 0 0 1 7.5 8z',
    l: 'M7.5 8h9A3.5 3.5 0 0 1 20 11.5v5A3.5 3.5 0 0 1 16.5 20h-9A3.5 3.5 0 0 1 4 16.5v-5A3.5 3.5 0 0 1 7.5 8zM12 8V4.5M10.5 3.5h3M9.2 13v1.6M14.8 13v1.6M2 12.5v3M22 12.5v3' };
  const OPEN_GLYPH = { l: 'M5 12h13M13 6.5l5.5 5.5-5.5 5.5' };
  const ROLE = { task: 'task agent', coordinator: 'coordinator', chat: 'chat agent', arbiter: 'arbiter' };
  const roleWhy = (role) => `The ${role} role: ${role === 'coordinator' ? 'reads tickets and hands them out' : role === 'chat' ? 'answers questions in Chat' : role === 'arbiter' ? 'a third opinion when the second opinion disagrees with a knowledge decision; it only reads and never applies anything' : 'one kind of task'}`;
  /** Its state on the tile (the Operators tiles' dot and word): needs a fix, working now, failing runs, in use, idle. */
  function stateOf(d, a, r) {
    if (!a.spec || (a.errors && a.errors.length)) return { key: 'errors', cls: 'bad', dot: 'bad', word: 'Needs a fix', why: (a.errors || []).join('\n') || 'Its resource does not read' };
    if (d.working[a.name]) return { key: 'working', cls: 'ok', dot: '', word: 'Working', why: `${many(d.working[a.name], 'ticket')} of its recipes being worked on now` };
    if (r.failed && r.success !== null && r.success < 50) return { key: 'failing', cls: 'you', dot: 'warn', word: 'Failing runs', why: `${r.success}% of its finished runs in 30 days ended well` };
    if (r.runs) return { key: 'in-use', cls: 'ok', dot: '', word: 'In use', why: `${many(r.runs, 'run')} in 30 days` };
    return { key: 'idle', cls: '', dot: '', word: 'Idle', why: a.builtin ? 'Runs on demand' : 'No run in 30 days' };
  }
  function card(d, a) {
    const rs = d.of.get(a.name) || [];
    const s = a.spec || {};
    const r = runsOf(d, rs);
    const etas = rs.map((p) => etaOf(d, p)).filter(Boolean);
    const role = s.role || 'task';
    const state = stateOf(d, a, r);
    const title = titleOf(a);
    const href = agentHref(a.name);
    // a built-in agent has no resource to edit: its gear opens the settings it runs under
    const set = a.builtin ? ['#settings/knowledge', `Settings of ${title}`, 'Settings'] : [editHref(a), `Edit ${title}`, 'Edit'];
    const tools = (s.tools || []).length, creds = (s.credentials || []).length;
    const facts = [
      h('span', { 'data-agent-tools-count': String(tools), title: (s.tools || []).map((t) => t.server).join(', ') || 'No tool server' }, h('b', {}, String(tools)), tools === 1 ? ' tool server' : ' tool servers'),
      creds ? h('span', { 'data-agent-creds': String(creds), title: (s.credentials || []).join(', ') }, h('b', {}, String(creds)), creds === 1 ? ' credential' : ' credentials') : null,
      h('span', { 'data-agent-playbooks': String(rs.length) }, h('b', {}, String(rs.length)), rs.length === 1 ? ' playbook' : ' playbooks'),
      r.last ? h('span', { 'data-agent-last': '', title: `Last run: ${new Date(r.last).toLocaleString()}` }, `last run ${ago(r.last)}`) : null,
      d.working[a.name] ? h('span', { 'data-agent-working': String(d.working[a.name]) }, h('b', {}, String(d.working[a.name])), ' working now') : null,
      r.today ? h('span', { 'data-agent-today': r.today.toFixed(2), title: 'What the tickets of its recipes that moved today have spent' }, h('b', {}, `$${r.today.toFixed(2)}`), ' today') : null,
      etas.length === 1 ? h('span', { 'data-eta': '' }, etas[0]) : null,
      state.key === 'failing' && failsOf(d, a) ? h('a', { href: '#tasks/failures', 'data-agent-fails': failsOf(d, a).top, title: Object.entries(failsOf(d, a).categories).map(([k, n]) => `${FAIL_WORD[k] || k}: ${n}`).join(', ') }, 'fails: mostly ', h('b', {}, FAIL_WORD[failsOf(d, a).top] || failsOf(d, a).top)) : null].filter(Boolean);
    const open = h('a', { class: 'opt-n', href, 'data-agent-open': a.name, 'aria-label': `${title}, ${ROLE[role] || role}: ${state.word}. Open` }, h('b', {}, title));
    const el = h('div', { class: 'optile ag-tile', 'data-agent-card': a.name, 'data-k': `ag-${ROLE[role] ? role : 'task'}`, 'data-agent-role': role, 'data-agent-state': state.key, ...(fromStore(a) ? { 'data-from-store': '' } : {}) },
      h('div', { class: 'opt-h' },
        h('a', { class: 'opt-ic', href, 'data-agent-icon': a.name, 'data-agent-dot': state.dot || null, 'aria-label': `Open ${title}`, title: `${title}: open` },
          h('span', { class: 'ob xl', 'data-k': `ag-${ROLE[role] ? role : 'task'}`, 'aria-hidden': 'true' }, ico24(AG_ICON, 26))),
        h('span', { class: 'opt-t' }, open,
          h('span', { class: 'opt-st' }, h('span', { class: `opt-s ${state.cls}`, 'data-agent-status': state.key, title: state.why }, h('i', { 'aria-hidden': 'true' }), state.word),
            h('small', { 'data-agent-kind': role }, ROLE[role] === a.name || role === a.name ? ROLE[role] || role : `${ROLE[role] || role} · ${a.name}`)))),
      h('div', { class: 'opt-m' },
        h('span', { class: `opt-v${s.model ? '' : ' none'}`, 'data-agent-model': s.model || '', title: s.model ? `Runs on the model config ${s.model}` : 'Runs on the profile\'s default model' }, s.model || 'default model'),
        fromStore(a) ? h('span', { class: 'ag-store', title: 'Installed from the Hyperhands store' }, 'from the store') : null,
        a.builtin ? h('span', { class: 'ag-store', 'data-builtin': '' }, 'built in') : null,
        d.duty.has(a.name) && window.dopSchedule ? window.dopSchedule.badge(d.duty.get(a.name), true) : null,
        state.key === 'errors' && a.errors && a.errors.length ? h('span', { class: 'pill bad', title: a.errors.join('\n') }, 'needs a fix') : null,
        h('span', { class: 'opt-c', 'data-access-line': '', title: `Access: ${accessText(s)} · limits: ${limitsText(s.limits)}` }, limitsText(s.limits))),
      h('p', { class: 'opt-why', 'data-solves': '', title: rs.length ? rs.map(recipeTitle).join(' · ') : null }, rs.length ? `Solves: ${rs.map(recipeTitle).join(' · ')}` : s.role && s.role !== 'task' ? roleWhy(s.role) : 'No problem assigned yet'),
      h('p', { class: 'opt-tl', 'data-agent-tools-line': '', title: (s.tools || []).map((t) => `${t.server}: ${(t.allow || []).join(', ')}`).join('\n') || 'No tool server: it only thinks and writes' }, toolsLine(d, s, a)),
      rs.length ? h('div', { class: 'ag-chips' }, rs.map((p, i) => h('span', { class: 'ag-chip', 'data-recipe-chip': p.name, hidden: i >= CHIPS ? '' : null, title: recipeTitle(p) }, h('span', { class: 'agct' }, recipeTitle(p)), tierBadge(maxTier(p.spec && p.spec.steps)))),
        rs.length > CHIPS ? h('span', { class: 'ag-chip more', 'data-chips-more': String(rs.length - CHIPS) }, `+${rs.length - CHIPS}`) : null) : null,
      h('div', { class: 'opt-f' }, facts),
      // the bottom lines up on every tile (the Operators tiles): its runs, then Open and the gear
      h('div', { class: 'opt-bot' },
        h('span', { class: 'aghl', 'data-health': '', 'data-week': String(r.week) }, healthLine(r)),
        h('div', { class: 'opt-ft' },
          h('a', { class: 'opt-gb dash', href, 'data-agent-openbtn': a.name, 'aria-label': `Open ${title}` }, ico24(OPEN_GLYPH, 15, 2.2), h('span', { class: 'opt-bl' }, 'Open')),
          h('a', { class: 'opt-gb set', href: set[0], 'data-agent-editbtn': a.name, 'aria-label': set[1] }, ico24(GLYPH.gear, 16, 1.9), h('span', { class: 'opt-tip', 'aria-hidden': 'true' }, set[2])))));
    // like an operator tile: a click anywhere on it (not on a link, not while selecting text) opens the agent
    el.addEventListener('click', (e) => { if (e.target.closest('a,button')) return; if (String(getSelection()).length) return; location.hash = href; });
    return el;
  }

  async function shelf() {
    style();
    const d = await load();
    const cards = d.agents.map((a) => card(d, a));
    const none = h('div', { class: 'empty ag-none', hidden: '', 'data-agent-none': '' }, 'No agent solves that yet. ', h('a', { href: '#config/new/blank/Playbook' }, 'Describe it as a new problem'), ' and give it to an agent.');
    const count = h('span', { class: 'muted', 'data-agent-count': '' });
    const filter = () => {
      const q = st.q.trim();
      let n = 0;
      for (const c of cards) {
        const a = d.agents.find((x) => x.name === c.dataset.agentCard);
        const hit = q ? agentHits(a, d.of.get(a.name) || [], q) : [];
        const show = !q || hit.length > 0;
        c.hidden = !show;
        if (show) n++;
        const chips = [...c.querySelectorAll('[data-recipe-chip]')];
        chips.forEach((chip, i) => { const on = hit.includes(chip.dataset.recipeChip); chip.classList.toggle('hit', on); chip.hidden = i >= CHIPS && !on; });
        const more = c.querySelector('[data-chips-more]'); if (more) { const n = chips.filter((x) => x.hidden).length; more.hidden = !n; more.textContent = `+${n}`; }
      }
      none.hidden = n > 0;
      count.textContent = q ? `${many(n, 'agent')} for “${q}”` : `${many(d.agents.length, 'agent')} · ${many(d.recipes.length - d.unassigned.length, 'problem')} they solve`;
    };
    const q = h('input', { type: 'search', placeholder: 'Describe the problem: certificate expires, red CI, disk full…', 'aria-label': 'Describe the problem', 'data-agent-search': '', value: st.q, autocomplete: 'off', spellcheck: 'false' });
    q.addEventListener('input', () => { st.q = q.value; filter(); });
    q.addEventListener('keydown', (e) => { if (e.key === 'Escape' && q.value) { e.preventDefault(); e.stopPropagation(); q.value = st.q = ''; filter(); } else if (e.key === 'Enter') { const f = cards.find((c) => !c.hidden); if (f) { e.preventDefault(); location.hash = agentHref(f.dataset.agentCard); } } });
    filter();
    shell([settingsTabs('ai/agents'),
      h('div', { class: 'ag-q' }, q, count),
      h('div', { class: 'opgrid ag-shelf', 'data-agent-shelf': '' }, cards), none,
      d.unassigned.length ? unassignedBlock(d) : null,
      h('div', { class: 'row', style: 'margin-top:14px' }, h('a', { class: 'btn', href: '#settings/ai/models' }, 'Models →'))]);
  }

  /** Recipes whose agent is not there: each with a fix, give it to one of the agents (a normal save). */
  function unassignedBlock(d) {
    const tasky = d.agents.filter((a) => a.spec && (a.spec.role || 'task') !== 'coordinator');
    return blk('unassigned', 'rose', `Unassigned problems (${d.unassigned.length})`,
      h('p', { class: 'sub' }, 'Recipes whose agent does not exist (or does not read): no ticket can use them until an agent has them.'),
      h('ul', { class: 'ag-un', 'data-unassigned': '' }, d.unassigned.map((p) => {
        const sel = h('select', { 'aria-label': `Agent for ${p.name}`, 'data-unassigned-agent': p.name }, h('option', { value: '' }, 'Give it to…'), tasky.map((a) => h('option', { value: a.name }, titleOf(a))));
        const fix = h('button', { class: 'btn small', 'data-unassigned-fix': p.name }, 'Assign');
        fix.addEventListener('click', () => { if (!sel.value) { toast('Pick an agent first'); return; } saveDoc(fix, 'Playbook', p, (doc) => { doc.spec.agent = sel.value; }, `assigned to ${sel.value}`); });
        return h('li', { 'data-unassigned-item': p.name }, h('b', {}, recipeTitle(p)), h('span', { class: 'muted' }, p.spec ? `names agent “${p.spec.agent}”, which is not there` : 'does not read'), p.spec ? [sel, fix] : null, h('a', { href: editHref(p) }, 'Edit'));
      })));
  }

  /** Change a resource through the normal config save: what gives more access is proposed and waits for Approve. */
  async function saveDoc(btn, kind, e, change, why) {
    btn.disabled = true;
    const t0 = Date.now(); // what is typed from here on stays on the page this save draws
    try {
      const res = await api('GET', `/api/config/resources/${kind}/${encodeURIComponent(e.name)}${e.workspace ? `?workspace=${encodeURIComponent(me.workspace)}` : ''}`);
      if (!res.doc) throw new Error(`${kind} ${e.name} does not read: open it in YAML`);
      const doc = structuredClone(res.doc);
      change(doc);
      const r = await api('POST', '/api/config/save', { doc, why });
      toast(r.status === 'proposed' ? `Proposal #${r.id} waits for approval (more access needs a second person)` : `saved: v${r.version} is in force`);
      cache = null;
      refresh(undefined, t0);
    } catch (err) { failed(err); } finally { btn.disabled = false; }
  }

  // ---------------------------------------------------------------- one agent
  async function page(path, q) {
    style();
    const [name, tabName] = String(path).split('/');
    const d = await load();
    const a = d.agents.find((x) => x.name === name);
    if (!a) { shell([settingsTabs('ai/agents'), h('div', { class: 'empty', 'data-agent-missing': name }, `No agent “${name}” in this profile. `, h('a', { href: '#settings/ai/agents' }, 'All agents'))]); return; }
    const want = new URLSearchParams((q || '').replace(/^\?/, '')).get('recipe');
    if (want) st.open.add(`${name}/${want}`);
    const s = a.spec || {};
    if (a.builtin) return builtinPage(a);
    // the agent's tabs (owner 2026-12-28): Overview, and Schedule (when it is on duty, who it pages, its night report)
    const tabs = h('div', { class: 'fbar sc-tabs', role: 'tablist', 'data-agent-tabs': tabName || 'overview' },
      h('a', { class: 'chip', role: 'tab', href: agentHref(name), 'aria-pressed': String(tabName !== 'schedule'), 'aria-selected': String(tabName !== 'schedule'), 'data-agent-tab': 'overview' }, 'Overview'),
      h('a', { class: 'chip', role: 'tab', href: agentHref(name, '/schedule'), 'aria-pressed': String(tabName === 'schedule'), 'aria-selected': String(tabName === 'schedule'), 'data-agent-tab': 'schedule' }, 'Schedule',
        d.duty.has(name) ? h('span', { class: 'muted', style: 'margin-left:6px', 'data-agent-tab-duty': d.duty.get(name).duty.on ? 'on' : 'off' }, d.duty.get(name).duty.on ? '· on duty' : '· off duty') : null));
    const head = () => [h('div', { class: 'ag-head', 'data-agent-page': name }, h('h1', {}, titleOf(a)), h('span', { class: 'agk muted' }, name), fromStore(a) ? h('span', { class: 'ag-store' }, 'from the store') : null,
      d.duty.has(name) && window.dopSchedule ? window.dopSchedule.badge(d.duty.get(name)) : null,
      a.errors && a.errors.length ? h('span', { class: 'pill bad', title: a.errors.join('\n') }, 'needs a fix') : null), tabs];
    if (tabName === 'schedule') {
      const body = window.dopSchedule ? await window.dopSchedule.tab(a) : h('div', { class: 'empty' }, 'Not in this install.');
      shell([settingsTabs('ai/agents'), ...head(), body]);
      return;
    }
    const rs = d.of.get(name) || [];
    const r = runsOf(d, rs);
    // what is read from the server first, then the parts that hold the person's state (an open card, a pick) drawn at once:
    // a live redraw that started before a click cannot draw the page as it was before it
    const [ins, stats, tools] = await Promise.all([instructionsBlock(a), statsBlock(a), api('GET', `/api/agents/${encodeURIComponent(name)}/tools`).catch((e) => { if (e.message === 'sign in') throw e; return { rows: [] }; })]);
    shell([settingsTabs('ai/agents'), ...head(),
      h('dl', { class: 'ag-kv', 'data-agent-head': '' },
        h('dt', {}, 'Role'), h('dd', {}, s.role || 'task'),
        h('dt', {}, 'Limits'), h('dd', {}, limitsText(s.limits)),
        h('dt', {}, 'Runs'), h('dd', { 'data-agent-health': '' }, healthLine(r)),
        h('dt', {}, 'Resource'), h('dd', {}, h('a', { href: editHref(a), 'data-agent-edit': '' }, 'Edit the agent (form or YAML)'), a.workspace ? ' · this profile' : ' · shared with every profile')),
      ...(await setupBlock(d, a, tools.rows || [], tools.toolGrants)), ins, stats, accessBlock(d, a)]);
  }

  /** A built-in agent (the knowledge arbiter): what it is, its read-only tools, and how its verdicts fared. */
  async function builtinPage(a) {
    const s = a.spec || {};
    const ar = await api('GET', '/api/knowledge/quick/arbiter').catch(() => null);
    const st = ar && ar.stats;
    const kpi = (k, v, label) => h('div', { class: 'ag-kpi', 'data-stat': k }, h('b', {}, v), h('span', {}, label));
    const about = String(s.instructions || '').replace(/^\(built in\) /, '');
    shell([settingsTabs('ai/agents'),
      h('div', { class: 'ag-head', 'data-agent-page': a.name }, h('h1', {}, titleOf(a)), h('span', { class: 'agk muted' }, a.name), h('span', { class: 'ag-store', 'data-agent-builtin': '' }, 'built in')),
      about ? h('p', { class: 'sub' }, about.charAt(0).toUpperCase() + about.slice(1), '.') : null,
      h('dl', { class: 'ag-kv', 'data-agent-head': '' },
        h('dt', {}, 'Role'), h('dd', {}, s.role),
        h('dt', {}, 'Model'), h('dd', {}, s.model || 'the learn step\'s model'),
        h('dt', {}, 'Limits'), h('dd', {}, `${s.limits && s.limits.budgetUsd !== undefined ? `$${Number(s.limits.budgetUsd).toFixed(2)} a disagreement · ` : ''}at most $${ar ? ar.runCapUsd.toFixed(2) : '0.20'} a run · within the second opinion's daily budget`),
        h('dt', {}, 'Tools'), h('dd', { 'data-agent-tools': '' }, (s.tools || []).flatMap((t) => t.allow).map((v) => h('span', { class: 'tier R', style: 'margin-right:6px' }, v)), h('span', { class: 'muted small' }, ' read only: no write tools')),
        h('dt', {}, 'When'), h('dd', {}, ar && ar.after ? 'on demand, and after each second-opinion run' : 'on demand (Ask the arbiter); after each second-opinion run: off', ' · ', h('a', { href: '#settings/knowledge' }, 'Settings → AI → Knowledge settings'))),
      st ? blk('stats', 'teal', 'How its verdicts fared (30 days)',
        h('div', { class: 'ag-kpis', 'data-arbiter-stats': `${st.agreed}/${st.decided}` },
          kpi('agree', st.rate === null ? '–' : `${st.rate}%`, `your final choice went its way (${st.agreed} of ${st.decided})`),
          kpi('judged', String(st.judged), 'disagreements judged'),
          kpi('unsure', String(st.unsure), 'unsure: left to you'),
          kpi('spend', `$${st.spentUsd.toFixed(4)}`, 'spent')),
        ar.waiting ? h('p', { class: 'small' }, `${ar.waiting} ${ar.waiting === 1 ? 'disagreement waits' : 'disagreements wait'} · `, h('a', { href: '#knowledge/review' }, 'To review →')) : null)
        : h('p', { class: 'muted' }, 'The arbiter is not set up in this install.')]);
  }

  /** "Read" / "Read + write" / "Off" of a level, for buttons and lines. */
  const LEVEL = { off: 'Off', read: 'Read', write: 'Read + write', custom: 'Custom' };
  const LEVEL_LINE = { read: 'read', write: 'read + write', custom: 'custom' };

  // ---------------------------------------------------------------- one tool switch (here and Connections → <system> → Tools)
  // owner 2026-12-29 «порождение аппрува уберём»: a person who may approve the change applies a switch at once (core
  // decides: Policy approvals.toolGrants, the two-person rule, how they signed in). The safety instead of a proposal:
  // "Saved — Undo" for 10 s on the row, and a one-line confirm before Off takes the agent's last tool of a system.
  const UNDO_MS = 10000;
  /** The switches just saved, by agent/server: the version before (Undo restores it) and the level it was. */
  const undos = new Map();
  const toolUrl = (agent) => `/api/agents/${encodeURIComponent(agent)}/tools`;
  /** Keep a saved switch's Undo for 10 s; its line goes away by itself after that. */
  function remember(agent, server, r) {
    if (r.status !== 'running') return;
    const key = `${agent}/${server}`;
    const old = undos.get(key);
    if (old) clearTimeout(old.timer);
    const u = { before: r.before, was: r.was, level: r.level, replaced: r.replaced, until: Date.now() + UNDO_MS };
    u.timer = setTimeout(() => { if (undos.get(key) !== u) return; undos.delete(key); for (const el of document.querySelectorAll('[data-tool-undo]')) if (el.dataset.toolUndo === key) el.remove(); }, UNDO_MS);
    undos.set(key, u);
  }
  /** "Saved — Undo": the row's line while its Undo lasts (null after). */
  function undoBar(agent, server, redraw) {
    const key = `${agent}/${server}`;
    const u = undos.get(key);
    if (!u || u.until < Date.now()) return null;
    // a version to go back to (Undo restores the grant exactly), or the switch it was (Off, Read, Read + write)
    const can = u.before !== undefined || (u.was && u.was !== 'custom');
    const b = can ? h('button', { type: 'button', class: 'btn small', 'data-tool-undo-btn': key }, 'Undo') : null;
    if (b) b.addEventListener('click', async () => {
      b.disabled = true;
      try {
        const r = await api('POST', toolUrl(agent), u.before !== undefined ? { server, restore: u.before } : { server, level: u.was });
        clearTimeout(u.timer);
        undos.delete(key);
        toast(r.status === 'proposed' ? `Undo is proposal #${r.id}: it waits for approval` : `Undone: ${server} is ${LEVEL[r.level] || r.level} again for ${agent}`);
        cache = null;
        redraw();
      } catch (e) { failed(e); b.disabled = false; }
    });
    return h('div', { class: 'ag-undo', 'data-tool-undo': key, role: 'status' }, h('span', {}, `Saved — ${server} is ${LEVEL[u.level] || u.level} for ${agent}${u.was && u.was !== u.level ? ` (was ${LEVEL[u.was] || u.was})` : ''}${u.replaced ? `, in place of ${u.replaced}` : ''}.`), b);
  }
  /** The Off confirms shown now, by agent/server: kept while the live updates redraw the page (one at a time). */
  const offAsks = new Map();
  /** The confirm line of a row while it is asked (null otherwise). */
  function offLine(agent, server) {
    const key = `${agent}/${server}`;
    const go = offAsks.get(key);
    if (!go) return null;
    const yes = h('button', { type: 'button', class: 'btn small', 'data-tool-off-yes': key }, 'Off');
    const no = h('button', { type: 'button', class: 'btn small', 'data-tool-off-no': '' }, 'Keep it');
    const line = h('div', { class: 'ag-offq', 'data-tool-off-ask': key, role: 'alert' }, h('span', {}, `${agent} loses ${server}, its last tool of this system — Off?`), yes, no);
    no.addEventListener('click', () => { offAsks.delete(key); line.remove(); });
    yes.addEventListener('click', () => { offAsks.delete(key); line.remove(); go(); });
    return line;
  }
  /** A one-line confirm in `slot` before Off takes the last tool of a system: "developer loses gitea-dop — Off?". */
  function askOff(slot, agent, server, go) {
    offAsks.clear();
    offAsks.set(`${agent}/${server}`, go);
    slot.replaceChildren(offLine(agent, server));
    const no = slot.querySelector('[data-tool-off-no]');
    if (no) no.focus();
  }
  /**
   * A waiting proposal of the row (an old one, like a switch from before switches applied at once): what it was,
   * what is in force now, what waits; Approve here (when this person may) and Withdraw.
   */
  function pendingLine(agent, server, p, now, redraw, opts = {}) {
    const busy = (b, f) => async () => { b.disabled = true; try { await f(); cache = null; redraw(); } catch (e) { failed(e); b.disabled = false; } };
    const ok = p.mayApprove ? h('button', { type: 'button', class: 'btn small pri', 'data-tool-pending-approve': String(p.id) }, 'Approve here') : null;
    if (ok) ok.addEventListener('click', busy(ok, async () => { const r = await api('POST', toolUrl(agent), { server, replaces: p.id }); remember(agent, server, r); toast(r.status === 'proposed' ? `Proposal #${r.id} waits for approval` : `#${p.id}: ${server} is ${LEVEL[r.level] || r.level} for ${agent}, in force now`); }));
    const back = h('button', { type: 'button', class: 'btn small', 'data-tool-pending-withdraw': String(p.id) }, 'Withdraw');
    back.addEventListener('click', busy(back, async () => { await api('POST', `/api/settings/proposals/${p.id}/reject`, { comment: `withdrawn from the Tools switch of ${agent}` }); toast(`#${p.id} withdrawn: ${server} stays ${LEVEL[now] || now} for ${agent}`); }));
    return h('div', { class: 'ag-pend', 'data-tool-pending': String(p.id) },
      h('span', { 'data-tool-pending-text': '' }, `${p.from ? `was ${LEVEL[p.from]} · ` : ''}now ${LEVEL[now] || now} · waiting #${p.id}: ${opts.add ? `add ${server}` : LEVEL[p.level] || p.level}`), ' — ', ok, back,
      h('a', { href: '#inbox/config', 'data-tool-pending-link': '' }, 'in the Inbox →'));
  }
  /**
   * Why Read + write is off on a server with no write tools (owner 2026-12-29 «не могу Read + Write включить»), and
   * where the write tools of the same system are, if a server has some.
   */
  /** Server types core runs itself: an agent has one of each, switching on another one takes its place. */
  const ONE_KIND = new Set(['gitea', 'kubernetes', 'monitoring']);
  function noWriteLine(server, o) {
    const forge = ['gitea', 'github', 'gitlab', 'bitbucket'].includes(o.sys || '');
    const link = o.sys ? `#connections?open=${encodeURIComponent(o.sys)}${o.credential ? `&credential=${encodeURIComponent(o.credential)}` : ''}` : '#connections';
    return h('div', { class: 'muted ag-nowrite', 'data-tool-nowrite': server },
      'Read + write: this tool server has no write commands',
      forge && o.credential ? [' — dop opens pull requests itself with the sign-in\'s write access (', h('a', { href: link, 'data-tool-nowrite-link': o.credential }, `Connections → ${o.title || o.sys} → Sign-in → ${o.credential}`), ' → write repositories)'] : '.',
      o.writeIn && o.writeIn.length ? [' ', h('span', { 'data-tool-write-in': o.writeIn.join(',') }, `Write commands are in ${o.writeIn.join(', ')}: switch it on${ONE_KIND.has(o.type) ? ` (it takes ${server}'s place: an agent has one ${o.title || o.type} tool server)` : ''}.`)] : null);
  }
  /** The toast of a saved switch. */
  const savedWord = (r, server, agent, level) => (r.status === 'proposed' ? `Proposal #${r.id} waits for approval${r.step === 'server' ? ` (first ${server} itself is added)` : ''}` : `${server}: ${LEVEL[level] || level} for ${agent}, in force now${r.replaced ? ` (in place of ${r.replaced})` : ''}`);

  /**
   * Advanced of the agent page: the resources underneath as raw editors, the fine-grained form (single tools of a
   * server, a credential), and the credentials the agent holds.
   */
  function accessBlock(d, a) {
    const s = a.spec || {};
    const state = (kind, n) => d.items.find((i) => i.kind === kind && i.name === n);
    const test = (c) => {
      const out = h('span', { class: 'muted small', 'data-agent-test-out': '' });
      const b = h('button', { class: 'btn', 'data-agent-test': c.name }, 'Test connection');
      b.addEventListener('click', async () => { b.disabled = true; out.textContent = 'testing…'; try { const x = await api('POST', '/api/connections/test', { name: c.name }); out.textContent = x.ok ? `works: ${x.note}` : `fails: ${x.note}`; } catch (e) { out.textContent = e.message; } finally { b.disabled = false; } });
      return [b, out];
    };
    const remove = (what, label, change) => {
      const b = h('button', { class: 'btn', 'data-agent-remove': what }, 'Remove');
      b.addEventListener('click', () => { if (confirm(`Take ${label} away from ${a.name}? It takes effect at once.`)) saveDoc(b, 'Agent', a, change, `${label} taken away from ${a.name}`); });
      return b;
    };
    const row = (kind, n, body, extra) => {
      const i = state(kind, n);
      const stv = i ? i.state : 'unset';
      return h('div', { class: 'ag-ai', 'data-agent-access': `${kind}/${n}`, 'data-state': stv }, sdot(SVC_STATE[stv] ? stv : 'unknown'),
        h('div', { class: 'sp' }, h('div', {}, h('span', { class: 'kd' }, kind === 'Credential' ? 'Credential' : 'Tools'), ' ', h('b', {}, n)),
          h('div', { class: 'muted small' }, i ? `${SVC_STATE[stv] ? SVC_STATE[stv][1] : stv}${i.reason && (!SVC_STATE[stv] || i.reason.toLowerCase() !== SVC_STATE[stv][1].toLowerCase()) ? ` · ${i.reason}` : ''}${i.at ? ` · checked ${ago(i.at)}` : ''}` : 'not connected: nothing reads it yet'), body),
        extra, h('a', { class: 'btn', href: editHref(a), 'data-agent-change': `${kind}/${n}` }, 'Change'));
    };
    const creds = (s.credentials || []).map((n) => { const i = state('Credential', n); return row('Credential', n, null, [i && i.connection && i.connection.testable && i.connection.stored ? test(i.connection) : null, remove(`Credential/${n}`, `credential ${n}`, (doc) => { doc.spec.credentials = (doc.spec.credentials || []).filter((x) => x !== n); if (!doc.spec.credentials.length) delete doc.spec.credentials; })]); });
    // Advanced (the form before the switches, nothing taken away): pick single tools of a server, or a new access
    const opts = [...d.creds.filter((c) => !(s.credentials || []).includes(c.name)).map((c) => [`Credential/${c.name}`, `Credential ${c.name}`]),
      ...d.servers.filter((t) => !(s.tools || []).some((x) => x.server === t.name)).map((t) => [`ToolServer/${t.name}`, `Tools of ${t.name}`])];
    const pick = h('select', { 'aria-label': 'Connect', 'data-agent-connect-pick': '' }, h('option', { value: '' }, 'Pick a credential or tool server…'), opts.map(([v, l]) => h('option', { value: v }, l)));
    const verbs = h('input', { type: 'text', placeholder: 'tools, e.g. get, list, logs', 'aria-label': 'Tools it may use', 'data-agent-connect-verbs': '', hidden: '' });
    pick.addEventListener('change', () => { verbs.hidden = !pick.value.startsWith('ToolServer/'); });
    const connect = h('button', { class: 'btn', 'data-agent-connect': '' }, 'Connect');
    connect.addEventListener('click', () => {
      const [kind, n] = pick.value.split('/');
      if (!n) { toast('Pick what to connect'); return; }
      const allow = verbs.value.split(',').map((x) => x.trim()).filter(Boolean);
      if (kind === 'ToolServer' && !allow.length) { toast('Name the tools it may use'); verbs.focus(); return; }
      saveDoc(connect, 'Agent', a, (doc) => { if (kind === 'Credential') doc.spec.credentials = [...(doc.spec.credentials || []), n]; else doc.spec.tools = [...(doc.spec.tools || []), { server: n, allow }]; }, `${kind === 'Credential' ? `credential ${n}` : `${allow.join(', ')} on ${n}`} for ${a.name}`);
    });
    const panel = h('div', { class: 'ag-connect', 'data-agent-connect-panel': '' },
      opts.length ? h('div', { class: 'ag-add' }, h('span', { class: 'muted small' }, 'Single tools, or a credential:'), pick, verbs, connect) : null,
      h('p', { class: 'small', 'data-agent-new-connect': '' }, 'Access to something dop has no tool for yet: ', h('a', { href: `#connections/add?agent=${encodeURIComponent(a.name)}` }, 'Connect a system →')));
    // the raw editors: the agent, its jobs, the sign-ins and servers it uses, each as a form or YAML
    const usedServers = (s.tools || []).map((t) => d.tools.get(t.server)).filter(Boolean);
    const usedCreds = [...new Set([...(s.credentials || []), ...usedServers.map((t) => t.spec && t.spec.credential).filter(Boolean)])].map((n) => d.creds.find((c) => c.name === n)).filter(Boolean);
    const raw = h('ul', { class: 'ag-raw', 'data-agent-raw': '' },
      h('li', {}, h('a', { href: editHref(a), 'data-agent-edit-raw': '' }, `Agent ${a.name}`), ' · limits, memory, instructions file, single tools'),
      (d.of.get(a.name) || []).map((p) => h('li', {}, h('a', { href: editHref(p), 'data-raw': `Playbook/${p.name}` }, `Playbook ${p.name}`))),
      usedServers.map((t) => h('li', {}, h('a', { href: editHref(t), 'data-raw': `ToolServer/${t.name}` }, `ToolServer ${t.name}`), ` · ${(t.spec && t.spec.tools || []).length} tools`)),
      usedCreds.map((c) => h('li', {}, h('a', { href: editHref(c), 'data-raw': `Credential/${c.name}` }, `Credential ${c.name}`))));
    return h('details', { class: 'ag-adv blk', 'data-blk': 'advanced', 'data-agent-advanced': '', open: st.connect.has(a.name) ? '' : null, ontoggle: (e) => { if (e.target.open) st.connect.add(a.name); else st.connect.delete(a.name); } },
      h('summary', { 'data-agent-connect-open': '' }, 'Advanced: the resources underneath, single tools, credentials'),
      h('p', { class: 'sub' }, 'The page above saves these. Edit one by hand (form or YAML), pick single tools of a server, or give a credential.'),
      raw, panel,
      creds.length ? [h('h3', { class: 'ag-h3' }, 'Credentials it holds'), h('div', { class: 'ag-acc', 'data-agent-access-list': '' }, creds)] : h('div', { class: 'ag-acc', 'data-agent-access-list': '' }));
  }

  // ---------------------------------------------------------------- one Agent page (owner 2026-12-29 «всё разбросано»)
  // The model, the connections with their levels and repositories, and the jobs of a role on one page; what is changed
  // is a draft until Save, which is ONE change set over the Agent, its Playbooks and its credentials (core: POST
  // /api/agents/<name>/save): in force at once when nothing gives more access (or the person's tool switches apply at
  // once), otherwise one proposal that waits for Approve. The raw editors stay under Advanced.
  const PAGE_LEVEL = { off: 'Off', read: 'Read', w0: 'Write', write: 'W1-ask', custom: 'Custom' };
  const PAGE_LEVEL_WHY = { off: 'Take it away', read: 'Read: its read-only tools', w0: 'Write: also the writes that run as your policy says (W0)', write: 'W1-ask: also the writes that wait for a person each time (W1)' };
  /** The four presets of a Tools row (read, R + W0, everything) and which of them its allow list is. */
  function presets(r) {
    const w0 = r.write.filter((w) => w.tier === 'W0').map((w) => w.name);
    const w1 = r.write.filter((w) => w.tier !== 'W0').map((w) => w.name);
    return { read: r.read, w0: [...r.read, ...w0], write: [...r.read, ...w0, ...w1], hasW0: w0.length > 0, hasW1: w1.length > 0 };
  }
  function pageLevel(r) {
    if (!r.allow || !r.allow.length) return 'off';
    const p = presets(r);
    const same = (xs) => xs.length === new Set(r.allow).size && xs.every((x) => r.allow.includes(x));
    if (p.read.length && same(p.read)) return 'read';
    if (p.hasW0 && same(p.w0)) return 'w0';
    if (same(p.write)) return 'write';
    return 'custom';
  }
  const ROUTE_WORD = { subscription: 'through the Claude subscription: no per-token bill', api: 'Claude API: billed per token', bedrock: 'AWS Bedrock: billed per token by AWS', vertex: 'Google Vertex AI: billed per token by Google' };
  const modelHint = (m) => (m && m.spec ? [m.spec.model, ROUTE_WORD[m.spec.route] || (m.spec.route ? `route ${m.spec.route}` : null), m.spec.provider && m.spec.provider !== 'anthropic' ? `own model (${m.spec.provider}): no per-token bill` : null].filter(Boolean).join(' · ') : '');
  /** The page's draft per agent: kept while live updates redraw the page (the Save bar holds them back as well). */
  const drafts = new Map();
  const draftOf = (name) => { if (!drafts.has(name)) drafts.set(name, { tools: new Map(), scopes: new Map(), jobs: new Map() }); return drafts.get(name); };
  const dirty = (dr) => dr.model !== undefined || dr.tools.size > 0 || dr.scopes.size > 0 || dr.jobs.size > 0;
  /** The last Save of a page in force: what Undo puts back, for 10 s. */
  const pageUndos = new Map();

  /** The agents that sign in with a credential (its granted servers', or held): a credential's lists are theirs too. */
  function usersOf(d, cred) {
    return d.agents.filter((x) => x.spec && ((x.spec.credentials || []).includes(cred) || (x.spec.tools || []).some((t) => { const sv = d.tools.get(t.server); return sv && sv.spec && sv.spec.credential === cred; }))).map((x) => x.name);
  }

  /** Repositories as chips with × and an input that adds one: a list of the draft (`get`/`set`). */
  function repoList(label, attr, get, set) {
    const box = h('div', { class: 'ag-repos', [attr]: '' });
    const draw = () => {
      const xs = get();
      box.replaceChildren(...[h('span', { class: 'small' }, label),
        ...(xs.length ? xs.map((x) => h('span', { class: 'ag-chip', 'data-repo': x }, h('span', { class: 'agct' }, x),
          h('button', { type: 'button', class: 'ag-x', 'aria-label': `Remove ${x}`, 'data-repo-remove': x, onclick: () => { set(get().filter((y) => y !== x)); draw(); } }, '×'))) : [h('span', { class: 'muted small' }, 'none')]),
        ...(() => {
          const i = h('input', { type: 'text', placeholder: 'owner/name', 'aria-label': `${label} add`, 'data-repo-add': '', size: 16 });
          const add = () => { const v = i.value.trim(); if (!v) return; if (!/^[A-Za-z0-9_.*-]+(\/[A-Za-z0-9_.*-]+)?$/.test(v)) { toast('A repository is owner/name (or owner/*)'); return; } if (!get().includes(v)) set([...get(), v]); draw(); };
          i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
          return [i, h('button', { type: 'button', class: 'btn small', 'data-repo-add-btn': '', onclick: add }, 'Add')];
        })()]);
    };
    draw();
    return box;
  }

  /** One connection of the agent: its level (Off · Read · Write · W1-ask), what it may read and write in, its sign-in. */
  function connRow(d, a, r, dr, changed) {
    const was = pageLevel(r);
    const t = dr.tools.get(r.server);
    const lv = t ? t.level : was;
    const p = presets(r);
    const sys = CN_SYS[r.signIn ? r.signIn.kind : ''] || CN_SYS[r.type] || null;
    const sw = h('div', { class: 'ag-sw', role: 'group', 'aria-label': `${r.title}: level`, 'data-tool-switch': r.server },
      ['off', 'read', 'w0', 'write'].map((k) => {
        const none = k === 'read' ? !p.read.length : k === 'w0' ? !p.hasW0 : k === 'write' ? !p.hasW1 : false;
        return h('button', { type: 'button', 'data-tool-level': k, 'aria-pressed': String(lv === k), disabled: none ? '' : null,
          title: none ? (k === 'read' ? `${r.title} has no read-only tools` : k === 'w0' ? `${r.title} has no writes that run by themselves (W0)${r.writeIn ? `: they are in ${r.writeIn.join(', ')}` : ''}` : `${r.title} has no writes that wait for a person (W1)${r.writeIn ? `: they are in ${r.writeIn.join(', ')}` : ''}`)
            : k === 'off' ? PAGE_LEVEL_WHY.off : `${PAGE_LEVEL_WHY[k]}: ${(k === 'read' ? p.read : k === 'w0' ? p.w0 : p.write).join(', ')}`,
          onclick: () => { if (k === was && !(t && t.repositories !== undefined)) dr.tools.delete(r.server); else dr.tools.set(r.server, { ...(t || {}), level: k }); changed(); } }, PAGE_LEVEL[k]);
      }));
    const tools = lv === 'off' ? [] : lv === 'custom' ? r.allow : p[lv];
    const what = lv === 'off' ? h('div', { class: 'muted small', 'data-conn-tools': '' }, 'Off: the agent does not use it') : h('div', { class: 'small', 'data-conn-tools': '' }, 'Tools: ',
      tools.map((n) => { const w = r.write.find((x) => x.name === n); return h('span', { class: `tier ${w ? w.tier : 'R'}`, style: 'margin-right:4px' }, n); }),
      lv === 'write' || lv === 'w0' ? h('span', { class: 'muted' }, lv === 'write' ? ' · W1 waits for a person each time' : ' · W0 runs as your policy says') : null);
    // what it may read and write in: the grant narrows inside the credential's lists (repositories, writeRepositories)
    let repos = null;
    const cred = r.scope ? r.scope.credential : r.signIn && r.signIn.credential;
    const ce = cred && d.creds.find((c) => c.name === cred);
    if (lv !== 'off' && ce && ce.spec && (ce.spec.type === 'gitea-token' || ce.spec.type === 'github-app' || ce.spec.type === 'github-token')) {
      const sc = () => dr.scopes.get(cred) || { repositories: [...(ce.spec.repositories || [])], writeRepositories: [...(ce.spec.writeRepositories || [])] };
      const put = (k, xs) => { const v = { ...sc(), [k]: xs }; const same = (a1, b1) => a1.length === b1.length && a1.every((x) => b1.includes(x)); if (same(v.repositories, ce.spec.repositories || []) && same(v.writeRepositories, ce.spec.writeRepositories || [])) dr.scopes.delete(cred); else dr.scopes.set(cred, v); changed(); };
      const others = usersOf(d, cred).filter((x) => x !== a.name);
      repos = h('div', { class: 'ag-scope2', 'data-conn-repos': cred },
        repoList('May read: ', 'data-conn-read', () => sc().repositories, (xs) => put('repositories', xs)),
        lv === 'w0' || lv === 'write' ? repoList('May open pull requests in: ', 'data-conn-write', () => sc().writeRepositories, (xs) => put('writeRepositories', xs)) : null,
        h('div', { class: 'muted small', 'data-conn-shared': String(others.length) }, `The sign-in ${cred}'s lists`, others.length ? `, shared with ${others.join(', ')}: a change is theirs too` : '', '.',
          r.scope && r.scope.only ? ` This agent only: ${r.scope.only.join(', ')} (Advanced).` : ''));
    }
    const hosts = lv !== 'off' && d.tools.get(r.server) && d.tools.get(r.server).spec && Array.isArray(d.tools.get(r.server).spec.hosts) ? h('div', { class: 'small', 'data-conn-hosts': '' }, 'Hosts: ', d.tools.get(r.server).spec.hosts.map((x) => (typeof x === 'string' ? x : x.host || x.name)).join(', '), sys ? [' · ', h('a', { href: `#connections?open=${encodeURIComponent(sys)}` }, 'change in Connections')] : null) : null;
    const sign = r.signIn && r.signIn.state !== 'ok' ? h('div', { class: 'ag-signin', 'data-tool-signin': r.signIn.state },
      h('span', {}, r.signIn.state === 'failing' ? `The ${r.signIn.label} sign-in fails${r.signIn.reason ? `: ${r.signIn.reason}` : ''} → ` : `Needs a ${r.signIn.label} sign-in → `),
      h('a', { class: 'btn small', href: `#connections/add${sys ? `/${sys}` : ''}?agent=${encodeURIComponent(a.name)}`, 'data-tool-signin-connect': r.server }, sys ? `Connect ${r.signIn.label}` : 'Connect a system')) : null;
    // a proposal that waits (Approve here, Withdraw) and a server without writes say so as on Connections → Tools
    const pend = r.pending ? pendingLine(a.name, r.server, r.pending, r.level, () => refresh(), { add: r.builtin && r.pending.level === 'off' }) : null;
    const nowrite = !r.write.length && r.read.length && (lv !== 'off' || r.writeIn) ? noWriteLine(r.server, { sys, type: r.type, title: r.signIn ? r.signIn.label : r.title, credential: r.signIn ? r.signIn.credential : null, writeIn: r.writeIn }) : null;
    return h('div', { class: 'ag-tool', 'data-tool-row': r.server, 'data-level': lv, 'data-type': r.type, ...(t ? { 'data-changed': '' } : {}), ...(r.builtin ? { 'data-builtin': '' } : {}) },
      h('div', { class: 'ag-th' },
        h('span', { class: `ag-tdot ${lv === 'off' ? '' : 'on'}`, 'aria-hidden': 'true' }),
        h('div', { class: 'sp' }, h('div', { class: 'ag-tn' }, h('b', {}, r.title), r.builtin ? h('span', { class: 'ag-store', title: 'dop\'s own: Save adds it to this profile' }, 'built in') : null),
          h('div', { class: 'small', 'data-tool-line': '' }, r.line, sys && !r.builtin ? [' · ', h('a', { href: `#connections?open=${encodeURIComponent(sys)}`, 'data-tool-connection': sys }, 'in Connections →')] : null)),
        sw),
      what, nowrite, repos, hosts, sign, pend);
  }

  /** One field of a job's draft: back to what is saved drops it, the job leaves the draft when nothing of it is left. */
  const setJob = (dr, p, k, v, cur, changed) => { const n = { ...(dr.jobs.get(p.name) || {}) }; if (JSON.stringify(v) === JSON.stringify(cur)) delete n[k]; else n[k] = v; if (Object.keys(n).length) dr.jobs.set(p.name, n); else dr.jobs.delete(p.name); changed(); };
  /** A job's ticket labels as the draft has them (the saved match otherwise). */
  const jobLabels = (dr, p) => { const j = dr.jobs.get(p.name) || {}; return j.labels !== undefined ? j.labels : (p.spec && p.spec.match && p.spec.match.labels) || []; };
  /** Where tickets come from: the intakes and the auto-filing rule; one reaches a job when one of its labels is in the job's labels. */
  function sourcesOf(d) {
    const routes = [];
    for (const i of d.intakes) if (i.spec) routes.push({ id: `Intake/${i.name}`, e: i, what: `${i.spec.type} intake ${i.name}`, labels: i.spec.labels || [], how: i.spec.type === 'jira' ? `JQL: ${i.spec.jql || '–'}` : i.spec.repository || (i.spec.channels ? 'Slack channels' : '') });
    for (const p of d.policies) { const af = p.spec && p.spec.improve && p.spec.improve.autoFile; if (af) routes.push({ id: `Policy/${p.name}`, e: p, href: '#settings/ai/findings-tickets', what: `auto-filing (Policy ${p.name}, findings → ${af.tracker})`, labels: af.labels || [], how: `findings: ${af.kinds.join(', ')}` }); }
    return routes;
  }
  const reaches = (x, labels) => x.labels.some((l) => labels.includes(l));

  /** A job (a playbook of the agent): its title, when it is picked, where its tickets come from, its steps with tiers; opened, the same as fields. */
  function jobRow(d, a, p, dr, changed, srcs) {
    const s = p.spec || {};
    const key = `${a.name}/${p.name}`;
    const j = dr.jobs.get(p.name) || {};
    const m = s.match || {};
    const val = (k, cur) => (j[k] !== undefined ? j[k] : cur);
    const set = (k, v, cur) => setJob(dr, p, k, v, cur, changed);
    // routing is part of the draft: Unroute takes the source's labels out of this job's labels, one Save with the rest
    const labelsNow = jobLabels(dr, p);
    const via = srcs.filter((x) => reaches(x, labelsNow));
    const from = h('div', { class: 'ag-from', 'data-job-sources': p.name }, h('b', {}, 'Gets tickets from: '),
      via.length ? via.map((x, i) => {
        const un = h('button', { class: 'btn small', 'data-route-remove': `${x.id}>${p.name}`, title: `takes the labels ${x.labels.join(', ')} out of this task's labels (saved with the page)` }, 'Unroute');
        un.addEventListener('click', () => set('labels', labelsNow.filter((l) => !x.labels.includes(l)), m.labels || []));
        return h('span', { class: 'ag-src', 'data-job-source': x.id }, i ? ' · ' : null, h('a', { href: x.href || cfgHref(x.e) }, x.what), h('span', { class: 'muted' }, ` (labels ${x.labels.filter((l) => labelsNow.includes(l)).join(', ')})`), ' ', un);
      }) : h('span', { class: 'muted' }, 'no intake by labels (triage may still pick it by its words)'));
    const words = (v) => String(v).split(',').map((x) => x.trim()).filter(Boolean);
    const tiers = (s.steps || []).map((x) => x.tier || 'R');
    const tierNow = (i) => (j.tiers && j.tiers[i]) || tiers[i];
    const r = runsOf(d, [p]);
    const field = (label, attr, v, onv) => h('label', { class: 'ag-f' }, h('span', { class: 'small muted' }, label), h('input', { type: 'text', value: v, [attr]: p.name, onchange: (e) => onv(e.target.value) }));
    return h('details', { class: 'ag-row', 'data-recipe': p.name, ...(dr.jobs.has(p.name) ? { 'data-changed': '' } : {}), open: st.open.has(key) ? '' : null, ontoggle: (e) => { if (e.target.open) st.open.add(key); else st.open.delete(key); } },
      h('summary', {}, h('b', {}, val('title', s.title || p.name)), tierBadge(maxTier((s.steps || []).map((x, i) => ({ tier: tierNow(i) })))),
        h('span', { class: 'muted small', 'data-job-summary': '' }, `${(s.steps || []).map((x, i) => `${x.id} ${tierNow(i)}`).join(' → ') || 'no steps'} · ${healthLine(r)}`),
        via.length ? h('span', { class: 'muted small', 'data-job-from': '' }, `· from ${via.map((x) => x.e.kind === 'Policy' ? 'auto-filing' : x.e.name).join(', ')}`) : null,
        p.errors && p.errors.length ? h('span', { class: 'pill bad', title: p.errors.join('\n') }, 'needs a fix') : null),
      h('div', { class: 'agb' },
        from,
        h('div', { 'data-recipe-match': '' }, h('b', {}, 'When: '), [m.labels && m.labels.length ? `labels ${m.labels.join(', ')}` : null, m.hints && m.hints.length ? `words like ${m.hints.map((x) => `“${x}”`).join(', ')}` : null, m.jql ? `JQL ${m.jql}` : null].filter(Boolean).join(' · ') || 'any ticket triage gives it'),
        h('div', { class: 'ag-fields' },
          field('Title', 'data-job-title', val('title', s.title || ''), (v) => set('title', v.trim(), s.title || '')),
          field('Words that pick it (comma)', 'data-job-hints', val('hints', m.hints || []).join(', '), (v) => set('hints', words(v), m.hints || [])),
          field('Ticket labels (comma)', 'data-job-labels', val('labels', m.labels || []).join(', '), (v) => set('labels', words(v), m.labels || []))),
        h('ol', { 'data-recipe-steps': '' }, (s.steps || []).map((x, i) => h('li', {},
          (() => {
            const sel = h('select', { 'aria-label': `Tier of ${x.id}`, 'data-job-tier': `${p.name}/${x.id}` }, ['R', 'W0', 'W1'].map((tv) => h('option', { value: tv, selected: tierNow(i) === tv ? '' : null }, tv)));
            sel.addEventListener('change', () => { const all = { ...(j.tiers || {}) }; if (sel.value === tiers[i]) delete all[i]; else all[i] = sel.value; set('tiers', Object.keys(all).length ? all : undefined, undefined); });
            return sel;
          })(),
          ' ', x.do, x.output ? h('span', { class: 'muted small' }, ` · core writes the ${x.output.kind}`) : null, x.run ? h('span', { class: 'muted small' }, ` · core runs ${many(x.run.commands.length, 'command')}`) : null))),
        s.verify && s.verify.length ? h('div', { 'data-recipe-verify': '' }, h('b', {}, 'Checks afterwards: '), s.verify.join(' · ')) : null,
        s.rollback ? h('div', { 'data-recipe-rollback': '' }, h('b', {}, 'Undo: '), s.rollback) : null,
        h('div', { class: 'row', style: 'margin-top:8px' }, h('a', { class: 'btn', href: editHref(p), 'data-recipe-edit': p.name }, 'Steps, checks, undo: edit (form or YAML)'))));
  }

  /** "+ New job": a playbook template for this agent, or a blank one. */
  async function newJob(a) {
    const list = await api('GET', '/api/templates').catch((e) => { if (e.message === 'sign in') throw e; return { templates: [] }; });
    const pbs = (list.templates || []).filter((t) => t.kind === 'Playbook' && (t.inputs || []).some((i) => i.name === 'agent'));
    const sel = h('select', { 'aria-label': 'New task from', 'data-job-template': '' }, h('option', { value: '' }, 'From a template…'), pbs.map((t) => h('option', { value: t.id }, t.title)));
    sel.addEventListener('change', () => { if (sel.value) location.hash = `#config/new/t/${encodeURIComponent(sel.value)}?agent=${encodeURIComponent(a.name)}`; });
    return h('div', { class: 'ag-add', 'data-job-new': a.name }, h('span', { class: 'small' }, '+ New task:'), sel,
      h('a', { class: 'btn', href: `#config/new/blank/Playbook?agent=${encodeURIComponent(a.name)}`, 'data-add-problem': a.name }, 'Blank'));
  }

  /** The change set of the draft, as POST /api/agents/<name>/save takes it (the jobs' documents read fresh). */
  async function changeOf(a, d, dr, rows) {
    const body = {};
    if (dr.model !== undefined) body.model = dr.model;
    if (dr.tools.size) body.tools = [...dr.tools].map(([server, t]) => ({ server, level: t.level }));
    if (dr.scopes.size) body.scopes = [...dr.scopes].map(([credential, v]) => ({ credential, repositories: v.repositories, writeRepositories: v.writeRepositories }));
    if (dr.jobs.size) {
      body.playbooks = [];
      for (const [n, j] of dr.jobs) {
        const p = (d.of.get(a.name) || []).find((x) => x.name === n);
        const res = await api('GET', `/api/config/resources/Playbook/${encodeURIComponent(n)}${p && p.workspace ? `?workspace=${encodeURIComponent(me.workspace)}` : ''}`);
        if (!res.doc) throw new Error(`Playbook ${n} does not read: open it in YAML`);
        const doc = structuredClone(res.doc);
        if (j.title !== undefined) { if (j.title) doc.spec.title = j.title; else delete doc.spec.title; }
        for (const k of ['hints', 'labels']) if (j[k] !== undefined) { doc.spec.match = { ...(doc.spec.match || {}) }; if (j[k].length) doc.spec.match[k] = j[k]; else delete doc.spec.match[k]; if (!Object.keys(doc.spec.match).length) delete doc.spec.match; }
        if (j.tiers) for (const [i, tv] of Object.entries(j.tiers)) if (doc.spec.steps[i]) doc.spec.steps[i].tier = tv;
        body.playbooks.push(doc);
      }
    }
    void rows;
    return body;
  }

  /** What Undo of a Save in force puts back: the model, the levels and lists as they were, the jobs' documents before. */
  async function inverseOf(a, d, dr, rows) {
    const s = a.spec || {};
    const inv = {};
    if (dr.model !== undefined) inv.model = s.model || null;
    if (dr.tools.size) inv.tools = [...dr.tools.keys()].map((server) => { const r = rows.find((x) => x.server === server); const lv = r ? pageLevel(r) : 'off'; return { server, level: lv === 'custom' ? 'write' : lv }; }).filter((x) => !(rows.find((r) => r.server === x.server) || {}).builtin || x.level !== 'off');
    if (dr.scopes.size) inv.scopes = [...dr.scopes.keys()].map((credential) => { const c = d.creds.find((x) => x.name === credential); return { credential, repositories: [...((c && c.spec && c.spec.repositories) || [])], writeRepositories: [...((c && c.spec && c.spec.writeRepositories) || [])] }; });
    if (dr.jobs.size) {
      inv.playbooks = [];
      for (const n of dr.jobs.keys()) { const p = (d.of.get(a.name) || []).find((x) => x.name === n); const res = await api('GET', `/api/config/resources/Playbook/${encodeURIComponent(n)}${p && p.workspace ? `?workspace=${encodeURIComponent(me.workspace)}` : ''}`); if (res.doc) inv.playbooks.push(res.doc); }
    }
    // a level put back from Custom cannot be one of the four: Undo leaves that row to Advanced
    if (inv.tools) inv.tools = inv.tools.filter((x) => { const r = rows.find((y) => y.server === x.server); return !r || pageLevel(r) !== 'custom'; });
    return inv;
  }

  /** The Save bar: what changes, whether it needs approval (a dry run), Save and Discard; after a Save in force, Undo. */
  function saveBar(d, a, dr, rows, grants) {
    const bar = h('div', { class: 'ag-savebar', 'data-agent-save-bar': '', hidden: '' });
    const u = pageUndos.get(a.name);
    if (u && Date.now() < u.until) {
      const left = Math.max(1, Math.round((u.until - Date.now()) / 1000));
      const undo = h('button', { class: 'btn small', 'data-agent-undo': '' }, 'Undo');
      undo.addEventListener('click', async () => {
        undo.disabled = true;
        try { const r = await api('POST', `/api/agents/${encodeURIComponent(a.name)}/save`, { ...u.inverse, why: `undo: the page save of ${a.name}` }); pageUndos.delete(a.name); toast(r.status === 'proposed' ? `Undo is proposal #${r.id}: it waits for approval` : 'Put back as it was'); cache = null; refresh(); } catch (e) { failed(e); undo.disabled = false; }
      });
      setTimeout(() => { if (pageUndos.get(a.name) === u) { pageUndos.delete(a.name); const x = document.querySelector('[data-agent-undo-bar]'); if (x) x.remove(); } }, u.until - Date.now());
      return [h('div', { class: 'ag-undo', 'data-agent-undo-bar': '' }, h('span', {}, `Saved — in force now. ${left} s to undo`), undo), bar];
    }
    if (!dirty(dr)) return [bar];
    const n = (dr.model !== undefined ? 1 : 0) + dr.tools.size + dr.scopes.size + dr.jobs.size;
    const note = h('span', { class: 'small', 'data-agent-save-note': '' }, 'checking…');
    const why = h('input', { type: 'text', placeholder: 'Why? (optional, kept in the history)', 'aria-label': 'Why', 'data-agent-save-why': '' });
    const save = h('button', { class: 'btn pri', 'data-agent-save': '' }, 'Save');
    const discard = h('button', { class: 'btn', 'data-agent-discard': '' }, 'Discard');
    discard.addEventListener('click', () => { drafts.delete(a.name); refresh(); });
    save.addEventListener('click', async () => {
      save.disabled = true;
      const t0 = Date.now();
      try {
        const body = await changeOf(a, d, dr, rows);
        const inverse = await inverseOf(a, d, dr, rows);
        const r = await api('POST', `/api/agents/${encodeURIComponent(a.name)}/save`, { ...body, ...(why.value.trim() ? { why: why.value.trim() } : {}) });
        drafts.delete(a.name);
        if (r.status === 'proposed') toast(`Proposal #${r.id} waits for approval: ${many(r.items.filter((x) => x.status === 'proposed').length, 'change')}, nothing of it is in force before`);
        else { toast('Saved: in force now'); pageUndos.set(a.name, { until: Date.now() + UNDO_MS, inverse }); }
        cache = null;
        refresh(undefined, t0);
      } catch (e) { failed(e); save.disabled = false; }
    });
    bar.removeAttribute('hidden');
    bar.setAttribute('data-unsaved', String(n));
    bar.append(h('b', {}, `${many(n, 'change')} not saved`), note, why, save, discard);
    // a dry run: what it needs (at once, or one proposal), and what would not save
    changeOf(a, d, dr, rows).then((body) => api('POST', `/api/agents/${encodeURIComponent(a.name)}/save`, { ...body, dry: true })).then((x) => {
      const bad = x.items.flatMap((i) => i.errors.map((e) => `${i.kind} ${i.name}: ${e}`));
      note.textContent = bad.length ? `Will not save: ${bad.join(' · ')}` : x.approval ? 'One proposal: more access waits for Approve (nothing of it is in force before)' : x.direct ? 'In force at once (you may approve it yourself); Undo for 10 s' : 'In force at once';
      note.setAttribute('data-agent-save-tier', bad.length ? 'error' : x.approval ? 'W1' : 'now');
      save.disabled = bad.length > 0;
    }).catch((e) => { note.textContent = e.message; note.setAttribute('data-agent-save-tier', 'error'); });
    void grants;
    return [bar];
  }

  /** The page's setup: model, connections, jobs; one Save. */
  async function setupBlock(d, a, rows, grants) {
    const s = a.spec || {};
    const dr = draftOf(a.name);
    const changed = () => refresh();
    const models = d.cat.filter((e) => e.kind === 'ModelConfig' && e.spec);
    const ws = d.cat.find((e) => e.kind === 'Workspace' && e.name === (me && me.workspace));
    const def = ws && ws.spec && ws.spec.model;
    const cur = dr.model !== undefined ? dr.model : s.model || null;
    const pick = h('select', { 'aria-label': 'Model', 'data-agent-model-pick': '' },
      h('option', { value: '', selected: cur ? null : '' }, `The profile's default${def ? ` (${def})` : ''}`),
      one(models).map((m) => h('option', { value: m.name, selected: cur === m.name ? '' : null }, m.name)));
    pick.addEventListener('change', () => { const v = pick.value || null; if (v === (s.model || null)) delete dr.model; else dr.model = v; changed(); });
    const shown = models.find((m) => m.name === (cur || def));
    const model = h('div', { class: 'ag-model', 'data-agent-model-row': '', ...(dr.model !== undefined ? { 'data-changed': '' } : {}) }, h('b', {}, 'Model'), pick,
      h('span', { class: 'muted small', 'data-agent-model-hint': '' }, modelHint(shown)));
    const on = rows.filter((r) => pageLevel(r) !== 'off' || dr.tools.has(r.server) || r.pending);
    const off = rows.filter((r) => !on.includes(r));
    const add = h('select', { 'aria-label': 'Add a connection', 'data-conn-add': '' }, h('option', { value: '' }, 'Add a connection…'),
      off.map((r) => h('option', { value: r.server }, `${r.title}${r.signIn && r.signIn.state !== 'ok' ? ' (needs a sign-in)' : ''}`)));
    add.addEventListener('change', () => { const r = off.find((x) => x.server === add.value); if (!r) return; const p = presets(r); dr.tools.set(r.server, { level: p.read.length ? 'read' : p.hasW0 ? 'w0' : 'write' }); changed(); });
    const rs = d.of.get(a.name) || [];
    const srcs = sourcesOf(d);
    const job = await newJob(a);
    return [
      blk('setup', 'slate', 'Model', h('p', { class: 'sub' }, 'What it runs on: a model of Settings → AI → Models, or the profile\'s default.'), model),
      blk('access', 'slate', `Connections (${on.filter((r) => (dr.tools.get(r.server) || { level: pageLevel(r) }).level !== 'off').length})`,
        h('p', { class: 'sub' }, 'Systems it may use. Each is one row: Off, Read, Write (also the writes that run as your policy says, W0) or W1-ask (also the writes that wait for a person each time). The repositories are what it may read and open pull requests in. ', grants && grants.you ? 'Saved, a change is in force at once (you may approve it yourself).' : `Giving more access waits for Approve${grants && grants.why ? ` (${grants.why})` : ''}; taking away is at once.`),
        h('div', { class: 'ag-tools', 'data-agent-tools-list': '' }, on.length ? on.map((r) => connRow(d, a, r, dr, changed)) : h('div', { class: 'empty' }, 'No connection yet.')),
        h('div', { class: 'ag-add' }, off.length ? add : null, h('span', { class: 'small', 'data-agent-connect-system': '' }, 'Not listed? ', h('a', { href: `#connections/add?agent=${encodeURIComponent(a.name)}` }, 'Connect a system →')))),
      blk('problems', 'indigo', `Tasks (${rs.length})`,
        h('p', { class: 'sub' }, 'What it does and where the tickets come from. Each task is a playbook: a kind of ticket and the steps for it. A ticket of an intake or of auto-filing reaches a task when one of its labels is in the task\'s labels (triage also reads the task\'s words). R only reads; W0 makes small changes; W1 waits for a person when it runs.'),
        h('div', { class: 'ag-rows', 'data-agent-problems': '' }, rs.length ? rs.map((p) => jobRow(d, a, p, dr, changed, srcs)) : h('div', { class: 'empty' }, 'No task yet.')),
        unroutedLine(rs, dr, changed, srcs),
        job),
      ...saveBar(d, a, dr, rows, grants)];
  }

  /** Under Tasks: the intakes and auto-filing that reach none of its tasks, each with "Route to task…" (into the draft). */
  function unroutedLine(rs, dr, changed, srcs) {
    if (!srcs.length) return h('div', { class: 'ag-unrouted small', 'data-agent-unrouted': '' }, 'No intake or auto-filing rule yet. ', h('a', { href: '#connections?f=reads' }, 'Tickets & alerts →'));
    const left = srcs.filter((x) => !rs.some((p) => reaches(x, jobLabels(dr, p))));
    return h('div', { class: 'ag-unrouted small', 'data-agent-unrouted': String(left.length) }, h('b', {}, 'Unrouted sources: '),
      left.length ? left.map((x, i) => {
        const why = !x.labels.length ? 'it has no labels to match by' : !rs.length ? 'no task yet' : `adds the labels ${x.labels.join(', ')} to the task's labels (saved with the page)`;
        const pick = h('select', { 'aria-label': `Route ${x.what} to a task`, 'data-route-pick': x.id, title: why, disabled: !x.labels.length || !rs.length ? '' : null },
          h('option', { value: '' }, 'Route to task…'), rs.map((p) => h('option', { value: p.name }, recipeTitle(p))));
        pick.addEventListener('change', () => { const p = rs.find((y) => y.name === pick.value); if (!p) return; setJob(dr, p, 'labels', [...new Set([...jobLabels(dr, p), ...x.labels])], (p.spec && p.spec.match && p.spec.match.labels) || [], changed); });
        return h('span', { class: 'ag-src', 'data-unrouted-source': x.id }, i ? ' · ' : null, h('a', { href: x.href || cfgHref(x.e) }, x.what), h('span', { class: 'muted' }, ` (${x.labels.length ? `labels ${x.labels.join(', ')}` : 'no labels'}${x.how ? ` · ${x.how}` : ''})`), ' ', pick);
      }) : h('span', { class: 'muted' }, 'none: every intake reaches a task. '),
      ' ', h('a', { href: '#connections?f=reads', 'data-agent-reads': '' }, 'Tickets & alerts →'));
  }

  /** A version's why without a local file path ("imported from /tmp/…/agents/x.yaml" → "imported from the resource folder"). */
  const noPath = (t) => String(t).replace(/(imported )?from (~|\/)[^\s,;]*/g, (m, imp) => `${imp || ''}from the resource folder`).replace(/(~|\/)[\w.-]+(\/[\w.-]+)+/g, 'a file of the resource folder');

  /** Instructions: the text the agent works by, its versions, an edit that saves like any change (with its diff in the check). */
  async function instructionsBlock(a) {
    let res = null;
    try { res = await api('GET', `/api/config/resources/Agent/${encodeURIComponent(a.name)}${a.workspace ? `?workspace=${encodeURIComponent(me.workspace)}` : ''}`); } catch (e) { if (e.message === 'sign in') throw e; }
    const spec = (res && res.doc && res.doc.spec) || a.spec || {};
    const file = spec.instructions && !spec.instructions.includes('\n') ? spec.instructions : null;
    const text = (res && typeof res.instructions === 'string' ? res.instructions : file ? null : spec.instructions) || '';
    const box = h('div', { class: 'ag-ins', 'data-agent-instructions': '' });
    const view = () => box.replaceChildren(
      h('div', { class: 'muted small' }, file ? `From the file ${file} of the resource folder.` : 'Written in the agent itself.'),
      text ? h('pre', { 'data-instructions-text': '' }, text) : h('div', { class: 'empty' }, 'The text cannot be read from here.'),
      h('div', { class: 'row' }, editBtn));
    const editBtn = h('button', { class: 'btn', 'data-instructions-edit': '' }, 'Edit instructions');
    editBtn.addEventListener('click', () => {
      const ta = h('textarea', { 'data-instructions-area': '', 'data-unsaved': '', spellcheck: 'false', 'aria-label': 'Instructions' });
      ta.value = text;
      const why = h('input', { type: 'text', placeholder: 'Why? (kept in the history)', 'aria-label': 'Why', style: 'min-width:260px' });
      const save = h('button', { class: 'btn pri', 'data-instructions-save': '' }, 'Save');
      const cancel = h('button', { class: 'btn', onclick: view }, 'Cancel');
      save.addEventListener('click', () => { if (!ta.value.trim()) { toast('Instructions cannot be empty'); return; } saveDoc(save, 'Agent', a, (doc) => { doc.spec.instructions = `${ta.value.replace(/\s+$/, '')}\n`; }, why.value || `instructions of ${a.name} changed`); });
      box.replaceChildren(h('p', { class: 'muted small' }, file ? `Saving writes the text into the agent itself (in place of the file ${file}); the version before stays in the history.` : 'Saving makes a new version; the one before stays in the history.'), ta, h('div', { class: 'row savebar' }, save, why, cancel));
      ta.focus();
    });
    view();
    const hist = res && res.history && res.history.length ? h('ul', { 'data-instructions-history': '' }, res.history.slice().reverse().slice(0, 8).map((v) => h('li', { class: 'small' }, h('b', {}, `v${v.version}`), ` ${v.status} · ${v.by} · ${ago(v.at)}${v.why ? ` · ${noPath(v.why)}` : ''}`))) : h('p', { class: 'muted small' }, 'No version saved here yet: the first save starts the history.');
    return blk('instructions', 'slate', 'Instructions', box, h('h3', { style: 'margin:12px 0 4px;font-size:13px' }, 'Versions'), hist,
      h('p', { class: 'muted small' }, 'Each version with its diff and Revert: ', h('a', { href: editHref(a) }, 'in the editor'), '.'));
  }

  /**
   * Stats (plain code over the task history, $0): runs and how they ended, verify, rework, people's rejections and
   * asks, spend and time, per recipe and per version of the agent (a change of its instructions shows as before/after),
   * and findings: weak spots by rules, each with a link that opens the change for a person to make (never applied here).
   */
  async function statsBlock(a) {
    let s;
    try { s = await api('GET', `/api/agents/${encodeURIComponent(a.name)}/stats?days=${st.days}`); } catch (e) { if (e.message === 'sign in') throw e; return blk('stats', 'teal', 'Stats', h('div', { class: 'empty' }, e.message)); }
    const pc = (x) => (x === null || x === undefined ? '–' : `${x}%`);
    const usd = (x) => (x === null || x === undefined ? '–' : `$${x.toFixed(2)}`);
    const mins = (ms) => (ms === null || ms === undefined ? '–' : dur(ms));
    const kpi = (k, v, label) => h('div', { class: 'ag-kpi', 'data-stat': k }, h('b', {}, v), h('span', {}, label));
    const days = h('select', { 'aria-label': 'Window', 'data-stats-days': '', onchange: (e) => { st.days = Number(e.target.value); refresh(); } }, [7, 30, 90].map((n) => h('option', { value: n, selected: n === st.days ? '' : null }, `last ${n} days`)));
    const SEV = { high: 'bad', medium: 'you', low: '' };
    const worst = (r) => r.steps.slice().sort((x, y) => (y.failed + y.rejected + y.retried) - (x.failed + x.rejected + x.retried))[0];
    const worstText = (w) => (w && w.failed + w.rejected + w.retried ? `${w.step}: ${[w.failed ? `${w.failed} blocked` : '', w.rejected ? `${w.rejected} rejected` : '', w.retried ? `${w.retried} retried` : ''].filter(Boolean).join(', ')}` : '–');
    return blk('stats', 'teal', `Stats (${many(s.runs, 'run')})`,
      h('div', { class: 'row', style: 'margin-top:0' }, h('span', { class: 'muted small' }, 'From the task history, plain code, no model.'), days),
      h('div', { class: 'ag-kpis', 'data-agent-stats': '' },
        kpi('runs', String(s.runs), `${s.done} done · ${s.failed} failed · ${s.cancelled} stopped${s.open ? ` · ${s.open} open` : ''}`),
        kpi('success', pc(s.success), 'success'),
        kpi('verify', s.verify.runs ? `${Math.round((100 * s.verify.pass) / s.verify.runs)}%` : '–', 'verify passed'),
        kpi('rework', String(s.rework), 'retried or replanned'),
        kpi('rejected', String(s.rejected), 'steps rejected by people'),
        kpi('asks', String(s.asks), 'asked a person'),
        kpi('spend', usd(s.perRun), `a run · ${kilo(s.runs ? Math.round(s.tokens / s.runs) : 0)} tokens`),
        kpi('time', mins(s.medianMs), 'median run')),
      s.findings.length ? h('ul', { class: 'ag-finds', 'data-agent-findings': '' }, s.findings.map((f) => h('li', { 'data-finding': f.id }, h('span', { class: `pill ${SEV[f.severity]}` }, f.severity), ' ', f.text, ' ', h('a', { class: 'btn small', href: f.action.href, 'data-finding-act': f.id }, f.action.label))))
        : h('p', { class: 'muted small', 'data-agent-findings-none': '' }, s.runs ? 'No weak spot found by the rules.' : 'No runs yet: nothing to judge.'),
      s.recipes.length ? h('table', { class: 't', 'data-stats-recipes': '' }, h('tr', {}, ['Recipe', 'Runs', 'Success', 'Verify', 'A run', 'Median', 'Weakest step'].map((x) => h('th', {}, x))),
        s.recipes.map((r) => h('tr', { 'data-stats-recipe': r.recipe }, h('td', {}, r.title), h('td', {}, String(r.runs)), h('td', {}, pc(r.success)), h('td', {}, r.verify.runs ? `${r.verify.pass}/${r.verify.runs}` : '–'), h('td', {}, usd(r.perRun)), h('td', {}, mins(r.medianMs)),
          h('td', { class: 'muted' }, worstText(worst(r)))))) : null,
      s.versions.length > 1 ? [h('h3', { style: 'margin:12px 0 4px;font-size:13px' }, 'By version of the agent (its instructions included)'),
        h('table', { class: 't', 'data-stats-versions': '' }, h('tr', {}, ['Version', 'Runs from', 'Runs', 'Success', 'A run', 'Median'].map((x) => h('th', {}, x))),
          s.versions.map((v) => h('tr', { 'data-stats-version': v.version }, h('td', { class: 'key' }, v.version), h('td', { class: 'muted' }, ago(v.first)), h('td', {}, String(v.runs)), h('td', {}, pc(v.success)), h('td', {}, usd(v.perRun)), h('td', {}, mins(v.medianMs)))))] : null);
  }

  /** "Agent: Cert Sentinel · recipe: renew certificate" for a job, from its playbook (null when it has none). */
  async function jobLine(playbook) {
    if (!playbook) return null;
    let d;
    try { d = await load(); } catch (e) { if (e.message === 'sign in') throw e; return null; }
    const p = d.recipes.find((x) => x.name === playbook);
    const a = p && p.spec && d.agents.find((x) => x.name === p.spec.agent);
    return { agent: a ? a.name : null, agentTitle: a ? titleOf(a) : null, recipe: p ? recipeTitle(p) : playbook, recipeName: playbook };
  }
  /** Where an old resource page of an Agent or a Playbook lands now; null: the editor (a proposal, a missing one). */
  async function landing(kind, name) {
    const d = await load(true);
    if (kind === 'Agent') return d.agents.some((a) => a.name === name) ? agentHref(name) : null;
    const p = d.recipes.find((x) => x.name === name);
    if (!p) return null;
    return d.unassigned.includes(p) ? '#settings/ai/agents' : agentHref(p.spec.agent, `?recipe=${encodeURIComponent(name)}`);
  }

  window.dopAgents = { shelf, page, jobLine, landing, titleOf, reset: () => { cache = null; }, tools: { remember, undoBar, askOff, offLine, pendingLine, noWriteLine, savedWord, LEVEL } };
})();
