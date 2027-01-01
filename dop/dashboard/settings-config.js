// dop · what Settings and the editor share: permissions, deleted resources. A part of the page (UI_PARTS in
// shell.js); it uses the page's helpers, read when it runs.
'use strict';
/** A deleted resource as a card: who deleted it, when, why; Restore brings back the version before (the same revert as on its page). */
function deletedCard(x, o = {}) {
  const b = h('button', { class: 'btn', 'data-restore': `${x.kind}/${x.name}` }, `Restore v${x.version - 1}`);
  // an archived knowledge node: its Restore brings back the node and its facts as they were (one restore, audited)
  if (x.knowledge) { b.dataset.restoreNode = String(x.knowledge.archive); b.title = `The knowledge node comes back with its ${many(x.knowledge.facts, 'fact')}`; }
  b.addEventListener('click', () => act(b, () => (x.knowledge ? api('POST', '/api/knowledge/nodes/restore', { archive: x.knowledge.archive })
    : api('POST', '/api/config/revert', { kind: x.kind, name: x.name, workspace: x.workspace || undefined, version: x.version - 1, why: 'restored' })), `${x.kind}/${x.name} restored${x.knowledge && x.knowledge.facts ? `, with its ${many(x.knowledge.facts, 'fact')}` : ''}`));
  const page = `#config/${x.kind}/${encodeURIComponent(x.name)}${x.workspace ? '' : '/shared'}`;
  return h('div', { class: 'card', 'data-deleted': `${x.kind}/${x.name}` }, h('div', { class: 'hd' }, o.page === false ? h('span', { class: 'key' }, `${x.kind}/${x.name}`) : h('a', { class: 'key', href: page, 'data-deleted-page': '' }, `${x.kind}/${x.name}`), h('span', { class: 'pill' }, 'deleted'),
    h('span', { class: 'muted' }, `${x.by}, ${ago(x.at)}: ${x.why}`)), h('div', { class: 'row' }, b));
}

/** Settings → Workspace → Recently deleted: the resources deleted here, each with Restore (#settings/deleted lands here). */
const DELETED_HOME = '#settings/workspace/deleted';


// ---------------------------------------------------------------- Settings → Permissions (SPEC §5.10.17)
const PERM_THEN = (r) => (r.effect === 'allow' ? (r.run === 'auto' ? `runs at once${r.writes ? ' (also writes)' : ''}` : 'asks once per task') : r.effect === 'ask' ? 'asks every time' : 'never');
/** A rule's fields as a small form: for a new rule, or to change one (the same id). */
function permForm(r, hosts, send, label) {
  const f = (k, el, wide) => h('label', wide ? { class: 'pf-wide' } : {}, k, el);
  const command = h('input', { type: 'text', value: r ? r.command : '', placeholder: 'du -xh *', 'aria-label': 'command', 'data-pf': 'command' });
  const sel = (key, opts, cur) => h('select', { 'aria-label': key, 'data-pf': key }, opts.map(([v, t]) => h('option', { value: v, ...(v === cur ? { selected: '' } : {}) }, t)));
  const effect = sel('effect', [['allow', 'allow'], ['ask', 'always ask'], ['deny', 'never (deny)']], r ? r.effect : 'allow');
  const match = sel('match', [['prefix', 'prefix (ends with *)'], ['exact', 'exact command'], ['pattern', 'pattern']], r ? r.match : 'prefix');
  const run = sel('run', [['auto', 'run at once (read-only)'], ['once', 'ask once per task']], r ? r.run || 'once' : 'auto');
  const envs = [...new Set(hosts.map((x) => x.env).filter(Boolean))];
  const where = sel('where', [['all', 'all hosts'], ...hosts.map((x) => [`host:${x.name}`, `host ${x.name}`]), ...envs.map((e) => [`env:${e}`, `hosts of ${e}`])], r ? (r.hosts && r.hosts.length === 1 ? `host:${r.hosts[0]}` : r.env ? `env:${r.env}` : 'all') : 'all');
  const user = h('input', { type: 'text', value: r && r.user ? r.user : '', placeholder: 'any account', 'aria-label': 'account', 'data-pf': 'user' });
  const writes = h('input', { type: 'checkbox', 'data-pf': 'writes', ...(r && r.writes ? { checked: '' } : {}) });
  const expires = sel('expires', [['', 'never'], ['30', 'in 30 days'], ['90', 'in 90 days'], ...(r && r.expires ? [['keep', `${r.expired ? 'expired' : 'until'} ${r.expires.slice(0, 10)}`]] : [])], r && r.expires ? 'keep' : '');
  const go = h('button', { class: 'btn pri', 'data-pf-go': r ? r.id : 'new' }, label);
  go.addEventListener('click', () => {
    const w = where.value;
    const rule = { ...(r ? { id: r.id, ...(r.by ? { by: r.by } : {}), ...(r.at ? { at: r.at } : {}), ...(r.note ? { note: r.note } : {}) } : {}), effect: effect.value, command: command.value.trim(), match: match.value,
      ...(effect.value === 'allow' ? { run: run.value, ...(writes.checked ? { writes: true } : {}) } : {}),
      ...(w.startsWith('host:') ? { hosts: [w.slice(5)] } : w.startsWith('env:') ? { env: w.slice(4) } : {}), ...(user.value.trim() ? { user: user.value.trim() } : {}),
      ...(expires.value === 'keep' ? { expires: r.expires } : expires.value ? { expires: new Date(Date.now() + Number(expires.value) * 86_400_000).toISOString() } : {}) };
    act(go, () => send(rule), 'proposed: it waits for approval');
  });
  return h('div', { class: 'perm-form', 'data-perm-form': r ? r.id : 'new' }, f('Command', command, true), f('Match', match), f('Effect', effect), f('Then (allow)', run), f('Where', where), f('As account', user), f('Expires', expires),
    h('div', { class: 'pf-end' }, go, h('label', { class: 'aa-opt small' }, writes, ' allow commands that change something to run at once (owner only)')));
}

/** The list's filters, kept while the page redraws: group by kind or by where, a kind, a search. */
const permFilter = { by: 'kind', kind: '', q: '' };
const PERM_KINDS = [['auto', 'Run at once (read-only)'], ['once', 'Ask once per task'], ['ask', 'Always ask'], ['deny', 'Never']];
const PERM_EXPIRES = (r) => (!r.expires ? null : r.expired ? h('span', { class: 'pill bad', 'data-perm-expired': '' }, 'expired') : h('span', { class: 'muted small', 'data-perm-expires': r.expires }, `until ${r.expires.slice(0, 10)}`));

/**
 * The permission rules of one Policy (SPEC §5.10.17): grouped by what they do or by where they hold, filtered and
 * searched, with their use, the "unused" badge, an expiry, edit and remove, clean-up suggestions (one proposal for the
 * picked ones), a form to add one, the starter set and a tester. Every change is a Policy proposal. Used by the Policy
 * page (its Permissions tab) and by Settings → Permissions.
 */
async function permissionsPanel(policy, o = {}) {
  const v = await api('GET', `/api/permissions${policy ? `?policy=${encodeURIComponent(policy)}` : ''}`);
  const propose = (body) => api('POST', '/api/permissions/propose', { ...body, policy: v.policy.name }).then((r) => { toast(`Proposal #${r.id}: it waits for approval`); });
  const editing = h('div', { 'data-perm-edit': '' });
  const row = (r) => {
    const edit = h('button', { class: 'btn small', 'data-perm-edit-btn': r.id }, 'Edit');
    const rm = h('button', { class: 'btn bad small', 'data-perm-remove': r.id }, 'Remove');
    edit.addEventListener('click', () => { editing.replaceChildren(h('h3', {}, `Change ${r.id}`), permForm(r, v.hosts, (rule) => propose({ add: [rule], why: `permission rule ${r.id} changed` }), 'Propose the change')); editing.scrollIntoView({ block: 'nearest' }); });
    rm.addEventListener('click', () => act(rm, () => propose({ remove: [r.id], why: `remove permission rule ${r.id}` })));
    return h('tr', { 'data-perm-rule': r.id, 'data-perm-effect': r.effect, 'data-perm-kind': r.kind },
      h('td', {}, h('code', {}, r.command), ' ', r.unused ? h('span', { class: 'pill', 'data-perm-unused': '', title: 'nobody used it for 30 days or more' }, 'unused 30 d') : null, ' ', PERM_EXPIRES(r),
        r.note ? h('div', { class: 'muted small' }, r.note) : null, h('div', { class: 'muted small', 'data-perm-policy': r.policy || v.policy.name }, `${r.id} · Policy ${r.policy || v.policy.name}`),
        r.problems && r.problems.length ? h('div', { class: 'bad small' }, r.problems.join('; ')) : null),
      h('td', { class: 'muted', 'data-l': 'Match' }, r.match), h('td', { 'data-l': 'Where' }, r.scope, r.user ? h('div', { class: 'muted small' }, `as ${r.user}`) : null), h('td', { 'data-l': 'Then' }, PERM_THEN(r)),
      h('td', { class: 'muted', 'data-l': 'Added' }, r.by || '—', r.at ? h('div', { class: 'small' }, ago(Date.parse(r.at))) : null),
      h('td', { 'data-perm-hits': String(r.hits), 'data-l': 'Used' }, String(r.hits), h('div', { class: 'muted small' }, r.lastUsed ? `last ${ago(r.lastUsed)}` : 'never used')),
      h('td', {}, h('div', { class: 'row' }, edit, rm)));
  };
  const head = () => h('tr', {}, ['Command', 'Match', 'Where', 'Then', 'Added', 'Used', ''].map((x) => h('th', {}, x)));
  const list = h('div', { 'data-perm-list': '' });
  const drawList = () => {
    const q = permFilter.q.trim().toLowerCase();
    const shown = v.rules.filter((r) => (!permFilter.kind || r.kind === permFilter.kind) && (!q || [r.command, r.id, r.scope, r.note || '', r.user || '', r.by || ''].some((x) => x.toLowerCase().includes(q))));
    const groups = permFilter.by === 'kind'
      ? PERM_KINDS.map(([k, t]) => [k, t, shown.filter((r) => r.kind === k)])
      : [...new Set(shown.map((r) => r.scope))].sort((a, b) => (a === 'all hosts' ? -1 : b === 'all hosts' ? 1 : a.localeCompare(b))).map((sc) => [sc, sc[0].toUpperCase() + sc.slice(1), shown.filter((r) => r.scope === sc)]);
    list.replaceChildren(...(v.rules.length && !shown.length ? [h('div', { class: 'empty small', 'data-perm-none': '' }, 'No rule matches the filter.')] : []),
      ...groups.filter(([, , rs]) => rs.length || (permFilter.by === 'kind' && !q && !permFilter.kind)).map(([k, t, rs]) => h('section', { 'data-perm-group': k },
        h('h2', {}, `${t} `, h('span', { class: 'muted' }, String(rs.length))),
        rs.length ? h('div', { style: 'overflow-x:auto' }, h('table', { class: 't perm-t' }, head(), rs.map(row)))
          : h('div', { class: 'empty small' }, k === 'auto' ? 'No rule runs commands at once: read-only commands still wait for a person.' : k === 'once' ? 'No "ask once per task" rules.' : k === 'ask' ? 'No "always ask" rules.' : 'No deny rules: the built-in never rules still hold.'))));
  };
  const by = h('select', { 'aria-label': 'group by', 'data-perm-by': '' }, [['kind', 'Group by what it does'], ['where', 'Group by where it holds']].map(([x, t]) => h('option', { value: x, ...(permFilter.by === x ? { selected: '' } : {}) }, t)));
  const kind = h('select', { 'aria-label': 'kind', 'data-perm-kind-filter': '' }, [['', 'Every kind'], ...PERM_KINDS].map(([x, t]) => h('option', { value: x, ...(permFilter.kind === x ? { selected: '' } : {}) }, t)));
  const search = h('input', { type: 'search', placeholder: 'Search command, host, id…', 'aria-label': 'search rules', 'data-perm-search': '', value: permFilter.q, style: 'flex:1;min-width:180px' });
  by.addEventListener('change', () => { permFilter.by = by.value; drawList(); });
  kind.addEventListener('change', () => { permFilter.kind = kind.value; drawList(); });
  search.addEventListener('input', () => { permFilter.q = search.value; drawList(); });
  drawList();

  // clean-up: suggestions the person picks; one Policy proposal for all of them
  const cleanup = !v.suggestions.length ? null : (() => {
    const picks = v.suggestions.map((x) => h('input', { type: 'checkbox', checked: '', 'data-cleanup-pick': x.id }));
    const go = h('button', { class: 'btn pri small', 'data-cleanup-go': '' }, 'Propose the clean-up');
    go.addEventListener('click', () => act(go, async () => {
      const ids = v.suggestions.filter((_, i) => picks[i].checked).map((x) => x.id);
      if (!ids.length) throw new Error('pick at least one suggestion');
      const r = await api('POST', '/api/permissions/cleanup', { policy: v.policy.name, ids });
      toast(`Proposal #${r.id}: the clean-up waits for approval`);
    }));
    const label = { merge: 'Merge', unused: 'Unused', covered: 'Covered', expired: 'Expired' };
    return h('section', { class: 'card', 'data-perm-cleanup': '' }, h('h2', {}, 'Clean up ', h('span', { class: 'muted' }, String(v.suggestions.length))),
      h('p', { class: 'muted small' }, 'Rules pile up. These would make the list shorter without allowing anything new, except a merge, which allows every command that starts the same way. The ones you tick go into one Policy proposal.'),
      v.suggestions.map((x, i) => h('label', { class: 'aa-opt', style: 'display:flex;margin:4px 0', 'data-cleanup': x.id, 'data-cleanup-kind': x.kind }, picks[i], ' ', h('span', { class: 'pill' }, label[x.kind] || x.kind), ' ',
        h('span', {}, x.why, x.add ? [' → ', h('code', {}, x.add.command)] : null))),
      v.pending ? h('div', { class: 'muted small' }, `Proposal #${v.pending.id} waits first: decide it, then propose the clean-up.`) : h('div', { class: 'row', style: 'margin-top:6px' }, go));
  })();

  const host = h('select', { 'aria-label': 'host', 'data-perm-test-host': '' }, v.hosts.map((x) => h('option', { value: `${x.server}/${x.name}` }, `${x.name}${x.production ? ' (production)' : ''}`)));
  // hundreds of hosts: the list's own search box narrows it (dd() has one over 8 options)
  const cmd = h('input', { type: 'text', placeholder: 'du -xh --max-depth=1 /var', 'aria-label': 'command to test', 'data-perm-test-cmd': '', style: 'flex:1;min-width:200px' });
  const res = h('div', { 'data-perm-test-result': '' });
  const test = h('button', { class: 'btn', 'data-perm-test': '' }, 'Test');
  test.addEventListener('click', () => act(test, async () => {
    const [server, name] = host.value.split('/');
    const r = await api('POST', '/api/permissions/test', { server, host: name, command: cmd.value });
    const word = r.outcome === 'run' ? 'Would run at once' : r.outcome === 'ask' ? `Would ask a person${r.confirm ? ` (and the host name ${r.confirm})` : ''}${r.fourEyes ? ' — a second person' : ''}` : 'Denied';
    res.dataset.permTestResult = r.outcome;
    res.replaceChildren(h('b', {}, word), r.rule ? h('span', {}, ` — by rule ${r.rule.id} (${r.rule.command})`) : h('span', { class: 'muted' }, ' — no permission rule: by its tier'), h('div', { class: 'muted small' }, r.reason));
  }, null, { redraw: false }));
  cmd.addEventListener('keydown', (e) => { if (e.key === 'Enter') test.click(); });
  const starter = h('button', { class: 'btn', 'data-perm-starter': '' }, 'Propose the starter set');
  starter.addEventListener('click', () => act(starter, () => propose({ add: v.starter, why: 'starter permission rules: read-only diagnostics run at once, destructive commands never' })));
  const haveStarter = v.starter.every((s) => v.rules.some((r) => r.id === s.id));
  const tester = v.policy.active ? h('section', { 'data-perm-tester': '' }, h('h2', {}, 'Test a command'), v.hosts.length ? h('div', { class: 'row' }, host, cmd, test) : h('div', { class: 'empty small' }, 'No SSH host in this profile.'), res) : null;
  const all = [
    // the Policy the rules live in and whether it is in force are live state (owner 2026-12-30); how the rules work is in Help → Access
    h('div', { class: 'row sec-meta', 'data-perm-meta': '' },
      o.inPolicy ? h('span', { class: 'pill' }, `Policy ${v.policy.name}`) : h('a', { href: `#config/Policy/${encodeURIComponent(v.policy.name)}${v.policy.workspace ? '' : '/shared'}`, 'data-perm-policy-link': v.policy.name, title: 'Every change is a Policy change: it waits for approval' }, `Policy ${v.policy.name} →`),
      v.policy.active ? null : h('span', { class: 'pill warn', 'data-perm-inactive': '' }, 'not in force in this profile')),
    v.pending ? h('section', { 'data-perm-pending': String(v.pending.id) }, h('h2', {}, 'Waiting for approval'), proposalBox(v.pending)) : null,
    cleanup,
    h('div', { class: 'row', 'data-perm-filters': '', style: 'margin:10px 0' }, by, kind, search),
    list, editing,
    h('section', { 'data-perm-add': '' }, h('h2', {}, 'Add a rule'), permForm(null, v.hosts, (rule) => propose({ add: [rule] }), 'Propose rule'),
      !haveStarter && !v.pending ? h('div', { class: 'row', style: 'margin-top:16px;padding-top:12px;border-top:1px solid var(--line)' }, starter, h('span', { class: 'muted small' }, `${v.starter.length} rules: df, du -x with a depth, free, uptime, ls -la of one folder, journalctl --disk-usage, docker system df, crictl images, systemctl status, kubectl get/describe at once; rm -r, dd, mkfs, prune, kubectl delete, truncate never.`)) : null),
  ];
  // Settings → Rules & approvals shows the tester in a tab of its own (o.split)
  if (o.split) return { list: all, count: v.rules.length, test: [tester || h('div', { class: 'empty small', 'data-perm-tester-off': '' }, `The Policy ${v.policy.name} is not the Policy of this profile: there is nothing to test against here.`)] };
  return [...all, tester];
}
