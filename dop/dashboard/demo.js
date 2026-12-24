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
  var real = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var u = new URL(typeof input === 'string' ? input : input.url, location.href);
    var at = u.pathname.indexOf('/api/'); if (at < 0 || u.origin !== location.origin) return real(input, init);
    var path = u.pathname.slice(at), method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    if (method === 'GET') {
      var hit = find(path, u.search);
      if (hit) return Promise.resolve(reply(hit.status, move(hit.body)));
      return Promise.resolve(reply(404, { error: 'Not in the demo' }));
    }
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
