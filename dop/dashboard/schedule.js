// dop · agent schedules (SPEC §5.21, owner 2026-12-28): when an agent is on duty, the holidays it covers and who it
// pages. One editor for three places: the Schedule tab of an agent (#settings/ai/agents/<name>/schedule), the Agent
// form (its Schedule section) and the "SRE on call" template's form. The tab also shows the duty now, the pages with
// Acknowledge, the night report and the Policy's pre-approved night actions (adding one is a proposal, always).
// Everything saves through the normal config save. Uses the page's helpers (h, api, blk, toast, failed, refresh, ago,
// many, me), read when it runs.
// TypeScript: built into ui/schedule.js by tsc -b (ui-src/tsconfig.json).
(() => {
    'use strict';
    const css = `
.sc-ed{display:flex;flex-direction:column;gap:12px}
.sc-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.sc-row>label{display:flex;flex-direction:column;gap:3px;font-size:12.5px;color:var(--ink2)}
.sc-row input[type=text]{font-size:13px;min-width:200px}
.sc-h{font-size:13px;font-weight:600;margin:4px 0 0}
.sc-grid{display:grid;grid-template-columns:44px repeat(24,minmax(0,1fr));gap:2px;user-select:none;touch-action:none;max-width:760px}
.sc-grid .sc-hd{font:500 10px/1.4 var(--mono);color:var(--mute);text-align:center}
.sc-grid .sc-dn{font:600 11.5px/22px var(--mono);color:var(--ink2)}
.sc-cell{height:22px;border-radius:4px;border:1px solid var(--line2);background:var(--sunk);padding:0;cursor:pointer}
.sc-cell[aria-pressed=true]{background:var(--focus);border-color:var(--focus);opacity:.85}
.sc-cell:focus-visible{outline:2px solid var(--ink);outline-offset:1px}
.sc-pre{display:flex;gap:6px;flex-wrap:wrap}
.sc-pre .btn{font-size:12px;padding:3px 10px}
.sc-sum{font:500 12.5px/1.5 var(--mono);color:var(--ink2)}
.sc-chips{display:flex;gap:4px;flex-wrap:wrap}
.sc-chips .chip{font-size:12px;padding:2px 9px}
.sc-esc{display:flex;flex-direction:column;gap:6px}
.sc-er{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border:1px solid var(--line2);border-radius:10px;background:var(--panel);padding:7px 10px;font-size:13px}
.sc-er .sc-n{font:600 12px/1 var(--mono);color:var(--mute);min-width:18px}
.sc-er input[type=text]{font-size:12.5px;min-width:120px;max-width:170px}
.sc-er .btn{font-size:12px;padding:2px 8px}
.sc-now{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:14px;margin:0 0 6px}
.sc-badge{display:inline-flex;align-items:center;gap:6px;padding:2px 10px;border-radius:12px;font:600 12px/1.6 inherit;background:var(--sunk);color:var(--ink2);border:1px solid var(--line2)}
.sc-badge.on{background:var(--okbg,var(--sunk));color:var(--ok);border-color:var(--ok)}
.sc-badge i{width:8px;height:8px;border-radius:50%;background:currentColor;display:inline-block}
.sc-list{list-style:none;padding:0;margin:6px 0;display:flex;flex-direction:column;gap:6px}
.sc-list li{border:1px solid var(--line2);border-radius:10px;background:var(--panel);padding:8px 12px;font-size:13px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.sc-list li .sp{flex:1;min-width:200px}
.sc-tabs{display:flex;gap:6px;margin:4px 0 12px}
.sc-na{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:6px}
.sc-na label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--ink2)}
.sc-na input{font-size:12.5px}
.ag-tile .sc-badge{font-size:11px;padding:0 8px}
@media (max-width:640px){
  .sc-grid{grid-template-columns:34px repeat(24,minmax(0,1fr));gap:1px}
  .sc-cell{height:20px;border-radius:2px}
  .sc-grid .sc-hd{font-size:8.5px}
  .sc-row input[type=text]{min-width:0;width:100%}
  .sc-row>label{flex:1 1 100%}
}
`;
    let styled = false;
    const style = () => { if (styled)
        return; styled = true; document.head.append(h('style', { 'data-sc-style': '' }, css)); };
    const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    const DAY_WORD = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
    const CHANNELS = [['bell', 'Bell'], ['slack', 'Slack'], ['email', 'E-mail'], ['telegram', 'Telegram']];
    /** Without the server's list (a form before it answered): the codes the bundled table has. */
    const CODES = ['AT', 'BE', 'CA', 'CH', 'CZ', 'DE', 'DK', 'ES', 'FI', 'FR', 'GB', 'GE', 'IE', 'IT', 'LU', 'NL', 'NO', 'PL', 'PT', 'RU', 'SE', 'UA', 'US'];
    const EVERY = [['5m', '5 min'], ['10m', '10 min'], ['15m', '15 min'], ['30m', '30 min'], ['1h', '1 hour']];
    const DEFAULT = () => ({
        timezone: browserZone(),
        watch: [{ days: ['mon', 'tue', 'wed', 'thu', 'fri'], from: '19:00', to: '09:00' }, { days: ['mon'], from: '00:00', to: '09:00' }, { days: ['sat', 'sun'], from: '00:00', to: '24:00' }],
        holidays: { calendars: [], allDay: true },
        round: { every: '15m' },
    });
    function browserZone() { try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    }
    catch {
        return 'UTC';
    } }
    let zones = null;
    const zoneList = () => { if (zones)
        return zones; try {
        zones = Intl.supportedValuesOf('timeZone');
    }
    catch {
        zones = ['UTC', 'Europe/Amsterdam', 'Europe/London', 'Europe/Berlin', 'Europe/Moscow', 'America/New_York', 'America/Los_Angeles', 'Asia/Tbilisi'];
    } if (!zones.includes('UTC'))
        zones = ['UTC', ...zones]; return zones; };
    let ctxCache = null;
    /** People, calendars and channels for the editor, read once a minute (the template form and the Agent form have none). */
    async function context() {
        if (ctxCache && Date.now() - ctxCache.at < 60e3)
            return ctxCache;
        let v = null;
        try {
            v = await api('GET', '/api/oncall');
        }
        catch (e) {
            if (e.message === 'sign in')
                throw e;
        }
        ctxCache = { at: Date.now(), people: (v && v.people) || [], calendars: (v && v.calendars) || CODES.map((code) => ({ code, title: code })), channels: (v && v.channels) || { bell: true } };
        return ctxCache;
    }
    // ---------------------------------------------------------------- windows ⇄ the week grid (hours)
    const toMin = (t) => { const [a, b] = String(t).split(':').map(Number); return a * 60 + b; };
    const hh = (n) => `${String(n).padStart(2, '0')}:00`;
    /** The grid of 7 × 24 hours from the windows: an hour is on when any minute of it is. */
    function gridOf(watch) {
        const g = DAYS.map(() => new Array(24).fill(false));
        const mark = (d, a, b) => { for (let x = Math.floor(a / 60); x < Math.ceil(b / 60) && x < 24; x++)
            if (x >= 0)
                g[d][x] = true; };
        for (const w of watch || []) {
            const a = toMin(w.from), b = toMin(w.to);
            for (const day of w.days) {
                const d = DAYS.indexOf(day);
                if (d < 0)
                    continue;
                if (b > a)
                    mark(d, a, b);
                else {
                    mark(d, a, 1440);
                    if (b > 0)
                        mark((d + 1) % 7, 0, b);
                }
            }
        }
        return g;
    }
    /** Do the windows sit on whole hours (the grid can say them exactly)? */
    const onHours = (watch) => (watch || []).every((w) => /:00$/.test(w.from) && /:00$/.test(w.to));
    /** The windows of a grid: each run of hours, a night joined across midnight, the same hours on several days as one window. */
    function windowsOf(g) {
        const runs = DAYS.map((_, d) => { const out = []; let s = -1; for (let x = 0; x <= 24; x++) {
            const on = x < 24 && g[d][x];
            if (on && s < 0)
                s = x;
            if (!on && s >= 0) {
                out.push([s, x]);
                s = -1;
            }
        } return out; });
        const used = DAYS.map(() => new Set());
        const win = [];
        for (let d = 0; d < 7; d++) {
            for (const [i, [a, b]] of runs[d].entries()) {
                if (used[d].has(i))
                    continue;
                const n = (d + 1) % 7;
                const first = runs[n][0];
                // a run to midnight that goes on the next morning (not a whole next day): one night window
                if (b === 24 && a > 0 && first && first[0] === 0 && first[1] < 24 && !used[n].has(0)) {
                    win.push({ day: DAYS[d], from: hh(a), to: hh(first[1]) });
                    used[n].add(0);
                    used[d].add(i);
                    continue;
                }
                win.push({ day: DAYS[d], from: hh(a), to: b === 24 ? '24:00' : hh(b) });
                used[d].add(i);
            }
        }
        const byTime = new Map();
        for (const w of win) {
            const k = `${w.from}-${w.to}`;
            if (!byTime.has(k))
                byTime.set(k, { days: [], from: w.from, to: w.to });
            byTime.get(k).days.push(w.day);
        }
        return [...byTime.values()];
    }
    const daysWord = (ds) => {
        const idx = [...new Set(ds)].map((x) => DAYS.indexOf(x)).filter((i) => i >= 0).sort((a, b) => a - b);
        const out = [];
        for (let i = 0; i < idx.length;) {
            let j = i;
            while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1)
                j++;
            out.push(j > i ? `${DAY_WORD[DAYS[idx[i]]]}–${DAY_WORD[DAYS[idx[j]]]}` : DAY_WORD[DAYS[idx[i]]]);
            i = j + 1;
        }
        return out.join(', ');
    };
    /** "Mon–Fri 19:00–09:00 · Sat–Sun all day" */
    const watchLine = (watch) => (watch || []).map((w) => `${daysWord(w.days)} ${w.from === '00:00' && w.to === '24:00' ? 'all day' : `${w.from}–${w.to}`}`).join(' · ') || 'no window: never on duty except holidays';
    const hoursOn = (g) => g.reduce((n, r) => n + r.filter(Boolean).length, 0);
    // ---------------------------------------------------------------- the editor
    /**
     * The schedule's fields: time zone, the week grid (drag over hours to paint them on or off), presets, holidays,
     * escalation and the round. `value` is not changed in place: `set(next)` gets a new schedule after each edit.
     */
    function editor(value, set, o = {}) {
        style();
        let s = structuredClone(value && typeof value === 'object' && value.timezone ? value : DEFAULT());
        if (!s.holidays)
            s.holidays = { calendars: [], allDay: true };
        const box = h('div', { class: 'sc-ed', 'data-schedule-editor': '' });
        const emit = () => { set(structuredClone(s)); summary.textContent = watchLine(s.watch); };
        // time zone
        const tz = h('input', { type: 'text', 'data-sc-tz': '', 'aria-label': 'Time zone', spellcheck: 'false', autocomplete: 'off', list: 'sc-zones' });
        tz.value = s.timezone;
        tz.addEventListener('input', () => { const v = tz.value.trim(); if (zoneList().includes(v)) {
            s.timezone = v;
            tz.removeAttribute('aria-invalid');
            emit();
        }
        else
            tz.setAttribute('aria-invalid', 'true'); });
        const zonesDl = h('datalist', { id: 'sc-zones' }, zoneList().map((z) => h('option', { value: z })));
        // the week grid
        const g = gridOf(s.watch);
        const exact = onHours(s.watch);
        let paint = null;
        const cells = [];
        const apply = () => { s.watch = windowsOf(g); emit(); note.hidden = true; };
        const cell = (d, x) => {
            const c = h('button', { type: 'button', class: 'sc-cell', 'data-sc-cell': `${DAYS[d]}-${x}`, 'aria-pressed': String(g[d][x]), 'aria-label': `${DAY_WORD[DAYS[d]]} ${hh(x)}–${hh(x + 1)}`, title: `${DAY_WORD[DAYS[d]]} ${hh(x)}–${x === 23 ? '24:00' : hh(x + 1)}` });
            const put = (on) => { g[d][x] = on; c.setAttribute('aria-pressed', String(on)); };
            c.addEventListener('pointerdown', (e) => { e.preventDefault(); paint = !g[d][x]; put(paint); try {
                c.releasePointerCapture(e.pointerId);
            }
            catch { /* not captured */ } });
            c.addEventListener('pointerenter', () => { if (paint !== null)
                put(paint); });
            c.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                put(!g[d][x]);
                apply();
            } });
            cells.push({ d, x, put });
            return c;
        };
        const grid = h('div', { class: 'sc-grid', role: 'group', 'aria-label': 'Week grid: hours on duty', 'data-sc-grid': '' }, h('span', {}), Array.from({ length: 24 }, (_, x) => h('span', { class: 'sc-hd' }, x % 3 === 0 ? String(x).padStart(2, '0') : '')), DAYS.map((day, d) => [h('span', { class: 'sc-dn' }, DAY_WORD[day]), Array.from({ length: 24 }, (_, x) => cell(d, x))]));
        const end = () => { if (!box.isConnected && paint === null) {
            removeEventListener('pointerup', end);
            removeEventListener('pointercancel', end);
            return;
        } if (paint === null)
            return; paint = null; apply(); };
        addEventListener('pointerup', end);
        addEventListener('pointercancel', end);
        const redrawGrid = () => { const ng = gridOf(s.watch); for (const c of cells) {
            g[c.d][c.x] = ng[c.d][c.x];
            c.put(ng[c.d][c.x]);
        } };
        const preset = (label, key, watch) => h('button', { type: 'button', class: 'btn', 'data-sc-preset': key, onclick: () => { s.watch = watch; redrawGrid(); emit(); note.hidden = true; } }, label);
        const presets = h('div', { class: 'sc-pre' }, preset('Nights and weekends', 'nights', DEFAULT().watch), preset('Around the clock', 'always', [{ days: [...DAYS], from: '00:00', to: '24:00' }]), preset('Weekends only', 'weekends', [{ days: ['sat', 'sun'], from: '00:00', to: '24:00' }]), preset('Clear', 'clear', []));
        const summary = h('span', { class: 'sc-sum', 'data-sc-summary': '' }, watchLine(s.watch));
        const note = h('div', { class: 'muted small', 'data-sc-minutes': '', hidden: exact ? '' : null }, 'Some windows start or end between whole hours: they are kept as they are until you change the grid.');
        // holidays
        const cal = h('div', { class: 'sc-chips', 'data-sc-calendars': '' });
        const drawCal = (list) => cal.replaceChildren(...[...list].sort((x, y) => x.code.localeCompare(y.code)).map((c) => {
            const on = (s.holidays.calendars || []).includes(c.code);
            return h('button', { type: 'button', class: 'chip', 'data-sc-cal': c.code, 'aria-pressed': String(on), title: c.title, onclick: (e) => {
                    const cs = new Set(s.holidays.calendars || []);
                    if (cs.has(c.code))
                        cs.delete(c.code);
                    else
                        cs.add(c.code);
                    s.holidays.calendars = [...cs].sort();
                    e.currentTarget.setAttribute('aria-pressed', String(cs.has(c.code)));
                    emit();
                } }, c.code);
        }));
        drawCal(CODES.map((code) => ({ code, title: code })));
        const dates = h('input', { type: 'text', 'data-sc-dates': '', 'aria-label': 'Days of your own', placeholder: '2027-01-02, 2027-08-01..2027-08-14', spellcheck: 'false' });
        dates.value = (s.holidays.dates || []).join(', ');
        dates.addEventListener('input', () => {
            const xs = dates.value.split(',').map((x) => x.trim()).filter(Boolean);
            const ok = xs.every((x) => /^\d{4}-\d{2}-\d{2}(\.\.\d{4}-\d{2}-\d{2})?$/.test(x));
            dates.toggleAttribute('aria-invalid', !ok);
            if (!ok)
                return;
            if (xs.length)
                s.holidays.dates = xs;
            else
                delete s.holidays.dates;
            emit();
        });
        const allDay = h('input', { type: 'checkbox', 'data-sc-allday': '' });
        allDay.checked = s.holidays.allDay !== false;
        allDay.addEventListener('change', () => { s.holidays.allDay = allDay.checked; emit(); });
        // escalation
        const esc = h('div', { class: 'sc-esc', 'data-sc-escalate': '' });
        let people = [];
        const drawEsc = () => {
            const list = s.escalate || [];
            esc.replaceChildren(...list.map((e, i) => {
                const who = h('input', { type: 'text', 'data-sc-who': String(i), 'aria-label': `Person ${i + 1}`, placeholder: 'person or role:name', list: 'sc-people', spellcheck: 'false', autocomplete: 'off' });
                who.value = e.person || (e.role ? `role:${e.role}` : '');
                who.addEventListener('input', () => { const v = who.value.trim(); delete e.person; delete e.role; if (v.startsWith('role:'))
                    e.role = v.slice(5);
                else if (v)
                    e.person = v; emit(); });
                const chans = h('span', { class: 'sc-chips' }, CHANNELS.map(([c, label]) => h('button', { type: 'button', class: 'chip', 'data-sc-chan': `${i}-${c}`, 'aria-pressed': String(e.channels.includes(c)), onclick: (ev) => {
                        const set2 = new Set(e.channels);
                        if (set2.has(c) && set2.size > 1)
                            set2.delete(c);
                        else
                            set2.add(c);
                        e.channels = CHANNELS.map(([x]) => x).filter((x) => set2.has(x));
                        ev.currentTarget.setAttribute('aria-pressed', String(set2.has(c)));
                        drawEsc();
                        emit();
                    } }, label)));
                const where = (k, ph) => { const x = h('input', { type: 'text', 'data-sc-where': `${i}-${k}`, 'aria-label': `${k} of person ${i + 1}`, placeholder: ph, spellcheck: 'false' }); x.value = e[k] || ''; x.addEventListener('input', () => { if (x.value.trim())
                    e[k] = x.value.trim();
                else
                    delete e[k]; emit(); }); return x; };
                const up = h('button', { type: 'button', class: 'btn', 'data-sc-up': String(i), disabled: i === 0 ? '' : null, title: 'Page earlier', onclick: () => { list.splice(i - 1, 0, list.splice(i, 1)[0]); drawEsc(); emit(); } }, '↑');
                const del = h('button', { type: 'button', class: 'btn', 'data-sc-del': String(i), title: 'Take out', onclick: () => { list.splice(i, 1); if (!list.length)
                        delete s.escalate; drawEsc(); emit(); } }, '×');
                return h('div', { class: 'sc-er', 'data-sc-step': String(i) }, h('span', { class: 'sc-n' }, `${i + 1}.`), who, chans, e.channels.includes('slack') ? where('slack', '#oncall or U012AB') : null, e.channels.includes('telegram') ? where('telegram', 'chat id') : null, up, del);
            }), h('div', { class: 'sc-row' }, h('button', { type: 'button', class: 'btn', 'data-sc-add': '', onclick: () => { s.escalate = [...(s.escalate || []), { person: (people[0] && people[0].name) || '', channels: ['bell'] }]; if (!s.escalate[s.escalate.length - 1].person)
                    delete s.escalate[s.escalate.length - 1].person; drawEsc(); emit(); } }, '+ Add a person'), h('span', { class: 'muted small' }, list.length ? 'Critical pages the first at once and every 10 min until acknowledged; after 3 pages the next one too.' : 'Nobody listed: every person of the profile, on the bell.')), h('datalist', { id: 'sc-people' }, people.map((p) => h('option', { value: p.name }))));
        };
        drawEsc();
        // the round
        const every = h('select', { 'aria-label': 'Round every', 'data-sc-every': '', onchange: (e) => { s.round = { ...(s.round || {}), every: e.target.value }; emit(); } }, EVERY.map(([v, l]) => h('option', { value: v, selected: ((s.round && s.round.every) || '15m') === v ? '' : null }, l)));
        box.append(h('div', { class: 'sc-row' }, h('label', {}, 'Time zone', tz), zonesDl, h('label', {}, 'Round every', every)), h('div', { class: 'sc-h' }, 'On duty (drag over the hours)'), presets, grid, h('div', {}, summary), note, h('div', { class: 'sc-h' }, 'Holidays: on duty the whole day'), cal, h('div', { class: 'sc-row' }, h('label', {}, 'Days of your own', dates), h('label', { class: 'inline', style: 'flex-direction:row;align-items:center;gap:6px' }, allDay, 'Whole day on a holiday (off: like a Sunday)')), h('div', { class: 'sc-h' }, 'Who it pages, in order'), esc);
        void context().then((c) => { people = c.people; drawCal(c.calendars); drawEsc(); }).catch(() => undefined);
        if (o.onReady)
            o.onReady(box);
        return box;
    }
    // ---------------------------------------------------------------- the Agent form's section
    /** The Agent form: a Schedule section, off until switched on (most agents have none). */
    function formPanel(spec, changed) {
        style();
        const on = h('input', { type: 'checkbox', 'data-sc-form-on': '' });
        on.checked = !!spec.schedule;
        const body = h('div', { 'data-sc-form-body': '', hidden: spec.schedule ? null : '' });
        const draw = () => body.replaceChildren(spec.schedule ? editor(spec.schedule, (v) => { spec.schedule = v; changed(false); }) : '');
        on.addEventListener('change', () => { if (on.checked)
            spec.schedule = spec.schedule || DEFAULT();
        else
            delete spec.schedule; body.hidden = !on.checked; draw(); changed(false); });
        draw();
        return h('section', { class: 'fld', 'data-sc-form': '', style: 'grid-column:1/-1' }, h('label', { class: 'inline', style: 'flex-direction:row;align-items:center;gap:8px;font-weight:600' }, on, 'Schedule: on duty at set hours', h('span', { class: 'help' }, 'Watch windows in local time, holidays and who it pages. An agent without one works whenever a task needs it.')), body);
    }
    // ---------------------------------------------------------------- the tab
    const drafts = new Map();
    const SEV = { critical: 'bad', high: 'you', low: '', test: '', info: 'ok' };
    /** "On duty until 09:00" / "Off duty · next 19:00" as a badge. */
    function badge(st, small) {
        if (!st)
            return null;
        const on = st.duty && st.duty.on;
        return h('span', { class: `sc-badge${on ? ' on' : ''}`, 'data-agent-duty': on ? 'on' : 'off', title: `${st.line} · ${st.windows} (${st.timezone})` }, h('i', { 'aria-hidden': 'true' }), on ? (small ? 'On duty' : `On duty${st.untilWord ? ` until ${st.untilWord}` : ''}`) : small ? `Off duty${st.nextWord ? ` · ${st.nextWord}` : ''}` : `Off duty${st.nextWord ? ` · next shift ${st.nextWord}` : ''}`);
    }
    async function tab(a) {
        style();
        const v = await api('GET', `/api/agents/${encodeURIComponent(a.name)}/schedule`);
        const key = a.name;
        const saved = v.schedule;
        const draft = drafts.has(key) ? drafts.get(key) : saved ? structuredClone(saved) : null;
        const root = h('div', { 'data-agent-schedule': a.name });
        const dirty = () => JSON.stringify(drafts.has(key) ? drafts.get(key) : saved) !== JSON.stringify(saved);
        const mark = () => { if (dirty())
            root.setAttribute('data-unsaved', '');
        else
            root.removeAttribute('data-unsaved'); saveBtn.disabled = !dirty(); };
        const saveBtn = h('button', { class: 'btn pri', 'data-sc-save': '', disabled: '' }, 'Save schedule');
        const why = h('input', { type: 'text', placeholder: 'Why? (optional, kept in the history)', 'aria-label': 'Why', style: 'min-width:240px' });
        saveBtn.addEventListener('click', async () => {
            saveBtn.disabled = true;
            try {
                const r = await api('POST', `/api/agents/${encodeURIComponent(a.name)}/schedule`, { schedule: drafts.get(key) ?? null, ...(why.value.trim() ? { why: why.value.trim() } : {}) });
                drafts.delete(key);
                root.removeAttribute('data-unsaved');
                toast(r.status === 'proposed' ? `Proposal #${r.id} waits for approval` : `saved: v${r.version} is in force`);
                if (window.dopAgents)
                    window.dopAgents.reset();
                refresh();
            }
            catch (e) {
                failed(e);
                saveBtn.disabled = false;
            }
        });
        const st = v.status;
        const now = st ? h('div', { class: 'sc-now', 'data-sc-now': st.duty.on ? 'on' : 'off' }, badge(st), h('span', { class: 'muted' }, `${st.windows} · ${st.timezone}`)) : h('p', { class: 'muted', 'data-sc-none': '' }, 'No schedule: this agent works whenever a task needs it and watches nothing by itself.');
        const hol = st && st.holidays && st.holidays.length ? h('p', { class: 'small muted', 'data-sc-holidays': '' }, 'Holidays ahead: ', st.holidays.map((x) => `${x.date} ${x.name}`).join(' · ')) : null;
        const escLine = st && st.escalation.length ? h('p', { class: 'small', 'data-sc-escline': '' }, 'Pages: ', st.escalation.map((e, i) => `${i + 1}. ${e.label} (${e.channels.map((c) => `${c.channel}${c.ready ? '' : ': not set up'}`).join(', ')})`).join(' → ')) : null;
        const testBtn = h('button', { class: 'btn', 'data-sc-test': '', disabled: saved ? null : '', title: saved ? 'One page to the first person now, marked as a test; it is not repeated' : 'Save a schedule first' }, 'Test page now');
        testBtn.addEventListener('click', () => act(testBtn, () => api('POST', `/api/agents/${encodeURIComponent(a.name)}/schedule/test`, {}), 'Test page sent: it is on the bell'));
        const edBox = h('div', {});
        const drawEditor = () => edBox.replaceChildren(...(draft || drafts.has(key)
            ? [editor(drafts.has(key) ? drafts.get(key) : draft, (nv) => { drafts.set(key, nv); mark(); }),
                h('div', { class: 'row savebar', style: 'margin-top:10px' }, saveBtn, why, saved ? h('button', { class: 'btn', 'data-sc-remove': '', onclick: (e) => { if (!confirm(`Take the schedule away from ${a.name}? It stops watching at once.`))
                        return; drafts.set(key, null); mark(); saveBtn.click(); } }, 'Remove the schedule') : null)]
            : [h('div', { class: 'row' }, h('button', { class: 'btn pri', 'data-sc-start': '', onclick: () => { drafts.set(key, DEFAULT()); tab(a).then((el) => root.replaceWith(el)).catch(failed); } }, 'Give it a schedule'))]));
        drawEditor();
        if (drafts.has(key))
            mark();
        // the pages of the last days
        const pages = (v.pages || []).filter((p) => p.severity !== 'info' || p.status === 'open');
        const pageList = pages.length ? h('ul', { class: 'sc-list', 'data-sc-pages': '' }, pages.slice(0, 10).map((p) => pageItem(p))) : h('p', { class: 'muted small', 'data-sc-pages-none': '' }, 'No page in the last days.');
        const rep = v.report;
        const report = rep ? h('div', { 'data-sc-report': rep.running ? 'running' : 'last' }, h('p', {}, rep.say), rep.waiting.length ? h('ul', { class: 'sc-list' }, rep.waiting.map((w) => h('li', {}, h('a', { href: `#task/${encodeURIComponent(w.task)}` }, w.task), h('span', { class: 'sp' }, w.title), h('span', { class: 'pill you' }, w.state)))) : null)
            : h('p', { class: 'muted small' }, 'No watch yet.');
        root.append(blk('duty', 'teal', 'On duty', now, hol, escLine, h('div', { class: 'row' }, testBtn)), blk('schedule', 'slate', 'Schedule', h('p', { class: 'sub' }, 'Weekly windows in local time; a night ends the next morning. Holidays of the countries you pick, offline. Saving is a normal change of the agent (its history keeps every version).'), edBox, v.problems && v.problems.length ? h('div', { class: 'fix', 'data-sc-problems': '' }, v.problems.join(' · ')) : null), blk('pages', 'amber', `Pages (${pages.filter((p) => p.status === 'open').length} open)`, pageList), blk('night-report', 'teal', rep && rep.running ? 'Night report (so far)' : 'Night report', report), nightBlock(a, v));
        return root;
    }
    function pageItem(p) {
        const ack = p.status === 'open' && p.severity !== 'info' ? h('button', { class: 'btn pri', 'data-sc-ack': p.id }, 'Acknowledge') : null;
        if (ack)
            ack.addEventListener('click', () => act(ack, () => api('POST', `/api/oncall/pages/${p.id}/ack`, {}), 'Acknowledged: it stops paging'));
        const last = p.sent[p.sent.length - 1];
        return h('li', { 'data-sc-page': p.id, 'data-status': p.status }, h('span', { class: `pill ${SEV[p.severity] || ''}` }, p.severity), h('span', { class: 'sp' }, h('b', {}, p.title), h('div', { class: 'muted small' }, `${ago(p.created)}${last ? ` · paged ${last.people.join(', ') || 'the bell'} ${many(p.sent.length, 'time')}` : ''}${p.status === 'acked' ? ` · acknowledged by ${p.ackedBy}` : p.status === 'closed' ? ` · ${p.closedWhy}` : p.next ? ` · next ${new Date(p.next.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} to ${p.next.people.join(', ')}` : ''}`)), p.task ? h('a', { class: 'btn', href: `#task/${encodeURIComponent(p.task)}` }, p.task) : null, ack);
    }
    /** The Policy's night actions for this agent, and a form to propose one (always a proposal). */
    function nightBlock(a, v) {
        const list = v.nightActions || [];
        const rows = list.length ? h('ul', { class: 'sc-list', 'data-sc-night': '' }, list.map((n) => {
            const del = h('button', { class: 'btn', 'data-sc-night-del': n.id }, 'Propose to remove');
            del.addEventListener('click', () => act(del, () => api('POST', '/api/policy/night-actions', { remove: n.id }), 'Proposed: it waits for approval in the Inbox'));
            return h('li', { 'data-sc-night-item': n.id }, h('span', { class: 'sp' }, h('b', {}, n.id), ` · ${n.playbook} → ${n.step}: `, n.change ? `${n.change.action} ${n.change.kind} ${n.change.namespace}/${n.change.name}` : (n.commands || []).join(' && '), h('div', { class: 'muted small' }, n.why)), del);
        })) : h('p', { class: 'muted small', 'data-sc-night-none': '' }, 'None: at night every fix waits for a person (the default).');
        const f = { id: '', playbook: '', step: '', mode: 'change', action: 'rollout-restart', kind: 'deployment', namespace: '', name: '', commands: '', why: '' };
        const inp = (k, label, ph) => { const x = h('input', { type: 'text', 'data-sc-na': k, 'aria-label': label, placeholder: ph || '', spellcheck: 'false' }); x.addEventListener('input', () => { f[k] = x.value.trim(); }); return h('label', {}, label, x); };
        const mode = h('select', { 'aria-label': 'What it allows', 'data-sc-na': 'mode', onchange: (e) => { f.mode = e.target.value; chBox.hidden = f.mode !== 'change'; cmBox.hidden = f.mode !== 'commands'; } }, h('option', { value: 'change' }, 'a cluster change'), h('option', { value: 'commands' }, 'fixed commands'));
        const act2 = h('select', { 'aria-label': 'Change', 'data-sc-na': 'action', onchange: (e) => { f.action = e.target.value; } }, ['rollout-restart', 'scale', 'rollout-undo'].map((x) => h('option', { value: x }, x)));
        const chBox = h('div', { class: 'sc-na' }, h('label', {}, 'Change', act2), inp('kind', 'Kind', 'deployment'), inp('namespace', 'Namespace', 'shop'), inp('name', 'Name', 'web'));
        const cmBox = h('div', { class: 'sc-na', hidden: '' }, inp('commands', 'Commands (one per ;)', 'find /var/tmp/build -mindepth 1 -delete'));
        const go = h('button', { class: 'btn', 'data-sc-na-propose': '' }, 'Propose');
        go.addEventListener('click', () => {
            if (!f.id || !f.playbook || !f.step || f.why.length < 3) {
                toast('Id, playbook, step and why are needed');
                return;
            }
            const add = { id: f.id, agent: a.name, playbook: f.playbook, step: f.step, why: f.why, ...(f.mode === 'change' ? { change: { action: f.action, kind: f.kind || 'deployment', namespace: f.namespace, name: f.name } } : { commands: f.commands.split(';').map((x) => x.trim()).filter(Boolean) }) };
            act(go, () => api('POST', '/api/policy/night-actions', { add }), 'Proposed: a Policy change, it waits for approval in the Inbox');
        });
        const form = h('details', { class: 'ag-adv', 'data-sc-na-form': '' }, h('summary', {}, 'Propose a night action'), h('p', { class: 'muted small' }, 'One exact step of one playbook that may run without a person while this agent is on duty: a cluster change with its exact target, or fixed commands. It is a Policy change, so it waits for approval (a second person when the two-person rule is on). Each run is audited and reported at once.'), h('div', { class: 'sc-na' }, inp('id', 'Id', 'restart-web'), inp('playbook', 'Playbook', 'restart-deployment'), inp('step', 'Step', 'restart'), h('label', {}, 'It allows', mode)), chBox, cmBox, h('div', { class: 'sc-na' }, inp('why', 'Why', 'web crash-loops after a node drain; a restart is safe')), h('div', { class: 'row' }, go));
        return blk('night-actions', 'indigo', `Pre-approved night actions (${list.length})`, rows, form);
    }
    window.dopSchedule = { editor, formPanel, tab, badge, pageItem, windowsOf, gridOf, watchLine, DEFAULT, reset: () => { ctxCache = null; } };
})();
