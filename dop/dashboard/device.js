// dop · #device[/<code>]: a terminal asks to sign in as this person; they look up its code and confirm. A part of
// the page loaded when its address opens (UI_PARTS in shell.js); it uses the page's helpers, read when it runs.
// TypeScript: built into ui/device.js by tsc -b (ui-src/tsconfig.json).
'use strict';
// ---------------------------------------------------------------- device sign-in (dop login, the TUI)
/** #device/<code>: a person signed in with a code confirms a terminal that asks to sign in as them, or denies it. */
async function viewDevice(arg) {
    const code = h('input', { type: 'text', 'data-device-code': '', placeholder: 'ABCD-EFGH', maxlength: '9', spellcheck: 'false', autocomplete: 'off', value: arg || '', style: 'text-transform:uppercase;letter-spacing:.12em' });
    const look = h('button', { class: 'btn', onclick: () => { location.hash = `#device/${encodeURIComponent(code.value.trim().toUpperCase())}`; } }, 'Look it up');
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter')
        look.click(); });
    const head = [h('h1', {}, 'Sign in a terminal'),
        h('p', { class: 'sub' }, 'dop login and the terminal app (dop tui) sign in as a person. The terminal shows a code; when it is the same code here, confirm it. The terminal then acts as you, with your roles, until you end it in ', h('a', { href: DEVICES_HOME }, 'Settings → Access → People → Devices & sessions'), '.'),
        h('div', { class: 'row' }, code, ' ', look)];
    if (!arg) {
        shell(head);
        code.focus();
        return;
    }
    let d;
    try {
        d = await api('GET', `/api/device/pending?code=${encodeURIComponent(arg)}`);
    }
    catch (e) {
        if (e.message === 'sign in')
            throw e;
        shell([...head, h('div', { class: 'kill', 'data-device-error': '' }, e.message)]);
        return;
    }
    const left = Math.max(0, Math.round((d.until - Date.now()) / 60000));
    const out = h('div', { 'data-device-done': '' });
    const decide = (approve) => async (ev) => {
        ev.target.disabled = true;
        try {
            const r = await api('POST', `/api/device/${approve ? 'approve' : 'deny'}`, { code: d.code });
            out.replaceChildren(h('div', { class: 'card' }, h('b', {}, approve ? `${r.device} is signed in as ${me.name}.` : `${r.device} was denied.`), h('div', { class: 'muted' }, approve ? 'Go back to the terminal: it continues by itself. End it any time in Settings → Access → People → Devices & sessions.' : 'The terminal is told so; nothing was signed in.')));
            ok.remove();
            no.remove();
        }
        catch (e) {
            toast(e.message);
            ev.target.disabled = false;
        }
    };
    const ok = h('button', { class: 'btn pri', 'data-device-approve': '', onclick: decide(true) }, `Confirm: sign in as ${me.name}`);
    const no = h('button', { class: 'btn bad', 'data-device-deny': '', onclick: decide(false) }, 'Deny');
    shell([...head, h('div', { class: 'card', 'data-device': d.code }, h('div', { class: 'hd' }, h('b', {}, d.device), h('span', { class: 'pill' }, d.code)), h('div', {}, `asks to sign in as ${me.name} · from ${d.from} · ${ago(d.at)} · ends in ${left} min`), h('p', { class: 'muted' }, 'Confirm only a terminal you started yourself, showing exactly this code. A request you did not make: deny it.'), h('div', { class: 'row' }, ok, ' ', no), out)]);
}
