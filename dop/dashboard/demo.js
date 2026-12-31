/* DOP Operator, public demo: the real dashboard, answered from made-up data recorded from a real DOP core.
   Nothing leaves the page: every /api request is answered here, changes are kept only in this tab. */
(function () {
  'use strict';
  var D = window.__DOP_DEMO || { at: Date.now(), seen: {} };
  var shift = Date.now() - D.at, lo = D.at - 400 * 864e5, hi = D.at + 60 * 864e5;
  var iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
  function move(v) {
    if (typeof v === 'number') return v > lo && v < hi ? v + shift : v;
    if (typeof v === 'string' && iso.test(v)) { var t = Date.parse(v); return t > lo && t < hi ? new Date(t + shift).toISOString() : v; }
    if (Array.isArray(v)) return v.map(move);
    if (v && typeof v === 'object') { var o = {}; for (var k in v) o[k] = move(v[k]); return o; }
    return v;
  }
  var byPath = {};
  Object.keys(D.seen).forEach(function (k) { var p = k.split('?')[0]; (byPath[p] = byPath[p] || []).push(k); });
  function norm(search) { var s = new URLSearchParams(search); s.delete('_'); s.delete('t'); s.sort(); return s.toString(); }
  function find(path, search) {
    var keys = byPath[path]; if (!keys) return null;
    var want = norm(search), best = null;
    for (var i = 0; i < keys.length; i++) { var q = keys[i].split('?')[1] || ''; if (norm(q) === want) return D.seen[keys[i]]; if (!best) best = D.seen[keys[i]]; }
    return best;
  }
  function reply(status, body) { return new Response(JSON.stringify(body), { status: status, headers: { 'Content-Type': 'application/json' } }); }
  var told = 0;
  function tell() {
    var t = document.getElementById('toast'); if (!t || Date.now() - told < 4000) return; told = Date.now();
    t.textContent = 'Demo: made-up data, nothing is changed or sent.'; t.classList.add('show');
    setTimeout(function () { t.classList.remove('show'); }, 3500);
  }
  // answers the recording cannot hold: a Gitea of its own, and the small model's drafts (all made-up)
  var people = [['maria.lopez', 'Maria Lopez'], ['sam.okafor', 'Sam Okafor'], ['li.wei', 'Li Wei'], ['jonas.berg', 'Jonas Berg']];
  var made = {
    '/api/chat/issue/options': function () { return { tier: 'W0', default: 'gitea:acme/infra', blocked: null, targets: [
      { id: 'gitea:acme/infra', label: 'acme/infra', provider: 'gitea', pattern: false, intake: 'gitea-platform', dopLabel: 'dop', assignee: true },
      { id: 'jira:PLAT', label: 'Jira · PLAT', provider: 'jira', pattern: false, intake: 'platform-jira', dopLabel: 'dop', assignee: false }] }; },
    '/api/chat/issue/labels': function () { return { labels: ['bug', 'ci', 'disk', 'infra', 'ops'] }; },
    '/api/chat/issue/assignees': function () { return { assignees: people.map(function (p) { return { login: p[0], fullName: p[1] }; }) }; }
  };
  function later(body) { return new Promise(function (r) { setTimeout(function () { r(reply(200, body)); }, 900); }); }
  function draft() {
    return { once: 'demo-issue-' + Date.now(), source: 'model', title: 'Nightly docker prune on build runners',
      body: 'build-runner-3 filled its 200 GB disk again (PLAT-33). Docker images fill it in about 10 days.\n\n- Add a systemd timer that runs `docker system prune -af --filter until=72h` at 02:00 CET\n- Alert at 80% disk on every build runner\n\nFrom the chat of 2 min ago.' };
  }
  function suggest(key) {
    var a = [
      { index: 0, status: 'proposed', answer: 'eu-central-1', confidence: 'high', sources: [{ ref: 'F12', label: 'fact: the data team works from eu-central-1' }], why: 'The data team works from eu-central-1; the partner reads a daily export only.' },
      { index: 1, status: 'proposed', answer: '90 days, as the other analytics buckets', confidence: 'medium', sources: [{ ref: 'acme/infra', label: 'acme/infra: modules/s3/lifecycle.tf' }], why: 'The other analytics buckets keep exports 90 days.' },
      { index: 2, status: 'open', why: 'no fact or file names the cost centre' }];
    return { id: 'demo-sg-' + key, costUsd: 0.0031, model: 'claude-haiku-4-5', ms: 2400, answers: a,
      draft: '1. eu-central-1: the data team works from there; the partner can read the daily export cross-region.\n2. 90 days, as the other analytics buckets.\n3. [open: your answer]' };
  }
  var real = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var u = new URL(typeof input === 'string' ? input : input.url, location.href);
    var at = u.pathname.indexOf('/api/'); if (at < 0 || u.origin !== location.origin) return real(input, init);
    var path = u.pathname.slice(at), method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    // the look stays in this browser (a visitor's theme), as with a core that keeps no preferences
    if (path === '/api/me/prefs') return Promise.resolve(reply(404, { error: 'kept in this browser' }));
    if (method === 'GET') {
      var hit = find(path, u.search);
      if (hit) return Promise.resolve(reply(hit.status, move(hit.body)));
      if (made[path]) return Promise.resolve(reply(200, made[path](u)));
      (window.__DOP_DEMO_MISS = window.__DOP_DEMO_MISS || []).push(path + u.search);
      return Promise.resolve(reply(404, { error: 'Not in the demo' }));
    }
    var m = /^\/api\/tasks\/([^/]+)\/answer\/suggest$/.exec(path);
    if (m) return later(suggest(decodeURIComponent(m[1])));
    if (path === '/api/chat/issue/draft') return later(draft());
    tell();
    return Promise.resolve(reply(200, { ok: true, demo: true }));
  };
  window.EventSource = function () { var me = this; this.readyState = 1; setTimeout(function () { if (me.onopen) me.onopen({}); }, 50); this.close = function () { this.readyState = 2; }; this.addEventListener = function () {}; this.removeEventListener = function () {}; };
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('a');
    b.href = '/dop/'; b.className = 'dop-demo-ribbon';
    b.textContent = innerWidth < 600 ? 'Demo · made-up data' : 'Demo with made-up data · nothing is saved · back to DOP Operator';
    b.style.cssText = 'position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:99999;padding:6px 14px;border-radius:999px;background:rgba(20,24,31,.86);color:#fff;font:500 12px/1.4 Manrope,system-ui,sans-serif;text-decoration:none;box-shadow:0 2px 10px rgba(0,0,0,.25)';
    document.body.appendChild(b);
  });
})();
