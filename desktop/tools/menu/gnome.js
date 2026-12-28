// The part of Hungerbar's menu that lives in Ubuntu's desktop, a small GNOME Shell extension. On Wayland no program may know
// where another one's window is, put its own over it, or wait for a key: only the desktop may. So this does those three
// things and nothing else; the menu itself is drawn by a program of its own (ubuntu.js), which asks for them over the
// session's bus. If that program fails, the desktop feels nothing of it.
//
// It looks at one window only, Claude's: where it is, whether it is in front, and its title (the session's name is in it).
// The menu's key is taken only while Claude's window is in front, and given back the moment another one is.
//
// This file is the middle of extension.js: the few lines before and after it differ between GNOME 42 to 44 and 45 on, and
// are put there when it is set up (hooks/overlay-gnome.ts). Gio, GLib, Meta, Shell and Main come from those lines.

const NAME = 'io.github.DandelionBold.Hungerbar';
const PLACE = '/io/github/DandelionBold/Hungerbar';
// Where: is Claude's window there, its place, its title, is it in front. Key: wait for this key (empty: none) for the
// session of these names. Place: the caller's own window goes over Claude's and stays with it. Leave: no longer.
const FACE = `<node><interface name="${NAME}">
<method name="Where"><arg type="b" direction="out"/><arg type="i" direction="out"/><arg type="i" direction="out"/><arg type="i" direction="out"/><arg type="i" direction="out"/><arg type="s" direction="out"/><arg type="b" direction="out"/></method>
<method name="Key"><arg type="s" direction="in"/><arg type="as" direction="in"/><arg type="b" direction="out"/></method>
<method name="Place"><arg type="b" direction="out"/></method>
<method name="Leave"/>
<signal name="Pressed"/>
<signal name="Front"><arg type="b"/><arg type="s"/></signal>
<signal name="Moved"><arg type="i"/><arg type="i"/><arg type="i"/><arg type="i"/></signal>
<signal name="Gone"/>
</interface></node>`;

let on = null; // all that is held while the extension is on, or null

// ---------- Claude's window ----------
/** The program a window belongs to, by its file's name; empty when that cannot be read. */
function programOf(w) {
    try { return GLib.path_get_basename(GLib.file_read_link(`/proc/${w.get_pid()}/exe`)); } catch (e) { return ''; }
}
function isClaude(w) {
    if (!w || w.get_window_type() !== Meta.WindowType.NORMAL) return false;
    const cls = `${w.get_wm_class() || ''}`;
    return /(^|[.-])claude(-desktop)?$/i.test(cls) || /^claude(-desktop)?$/i.test(programOf(w));
}
/** Claude's window: the one in front, else the one used last. */
function claude() {
    const front = global.display.focus_window;
    if (isClaude(front)) return front;
    if (on.over && on.over.target) return on.over.target;
    return global.display.get_tab_list(Meta.TabList.NORMAL_ALL, null).find(isClaude) || null;
}
const say = (to, what, args) => Gio.DBus.session.emit_signal(to, PLACE, NAME, what, args);

// ---------- the key ----------
/** The key as the options write it ("alt+e") in GNOME's words; '' for one that is not a whole key. */
function accel(key) {
    const parts = key.split('+'), last = parts.pop();
    const mods = parts.map((p) => ({ alt: '<Alt>', ctrl: '<Control>', shift: '<Shift>' })[p]);
    return mods.length && mods.every(Boolean) && /^[a-z0-9]$/.test(last) ? mods.join('') + last : '';
}
function dropKey() {
    if (on.held) global.display.ungrab_accelerator(on.held.action);
    on.held = null;
}
/** The session's name in Claude's title: "<name> - Claude", with any dash. */
const sessionIn = (title) => { const m = /^(.*\S)\s+[\u2014\u2013-]\s+Claude$/.exec(title || ''); return m ? m[1].replace(/\s+/g, ' ') : ''; };
/** Who gets the key now: the program of the session on the screen, else the one that asked last. */
function hearer(title) {
    const name = sessionIn(title), all = [...on.callers].filter(([, c]) => c.key);
    const mine = all.filter(([, c]) => name && c.names.includes(name));
    return (mine.length ? mine : all.filter(([, c]) => !c.names.length)).pop() || null;
}
/** The key is held while Claude's window is in front and a session waits for it; else it is given back. */
function lookKey() {
    const front = global.display.focus_window, who = isClaude(front) ? hearer(front.get_title()) : null;
    const want = who ? accel(who[1].key) : '';
    if (on.held && on.held.accel === want) return;
    dropKey();
    if (!want) return;
    const action = global.display.grab_accelerator(want, Meta.KeyBindingFlags.IGNORE_AUTOREPEAT);
    if (action === Meta.KeyBindingAction.NONE) return; // (another program has it)
    Main.wm.allowKeybinding(Meta.external_binding_name_for_action(action), Shell.ActionMode.NORMAL);
    on.held = { action, accel: want };
}

// ---------- the menu's window over Claude's ----------
const windowsOf = (pid) => global.get_window_actors().map((a) => a.meta_window).filter((w) => w && w.get_pid() === pid);
function letGo() {
    const o = on.over;
    if (!o) return;
    on.over = null;
    for (const [w, id] of o.ids) { try { w.disconnect(id); } catch (e) { /* the window is gone */ } }
}
/** The menu takes the place and the size Claude's window has now. */
function fit() {
    const o = on.over;
    if (!o || !o.target) return;
    const r = o.target.get_frame_rect();
    say(o.who, 'Moved', new GLib.Variant('(iiii)', [r.x, r.y, r.width, r.height]));
    if (!o.menu) return;
    const m = o.menu.get_frame_rect();
    if (m.x !== r.x || m.y !== r.y || m.width !== r.width || m.height !== r.height) o.menu.move_resize_frame(true, r.x, r.y, r.width, r.height);
}
function take(w) {
    const o = on.over;
    if (!o || o.menu || w.get_pid() !== o.pid) return;
    o.menu = w;
    // (it is there at once, as a menu is; no growing window)
    try { Main.wm.skipNextEffect(w.get_compositor_private()); } catch (e) { /* then it grows */ }
    o.ids.push([w, w.connect('unmanaged', () => { if (on && on.over === o) letGo(); })]);
    fit();
    w.activate(global.get_current_time());
}
function place(who, pid) {
    letGo();
    const target = claude();
    if (!target) return false;
    const o = on.over = { who, pid, target, menu: null, ids: [] };
    for (const s of ['position-changed', 'size-changed']) o.ids.push([target, target.connect(s, fit)]);
    o.ids.push([target, target.connect('unmanaged', () => { say(who, 'Gone', null); if (on && on.over === o) letGo(); })]);
    const now = windowsOf(pid)[0];
    if (now) take(now); else fit();
    return true;
}

// ---------- what changes in front ----------
function looked() {
    const w = global.display.focus_window, o = on.over;
    // Claude's window came to the front with the menu open: the menu is before it, so it goes there too
    if (o && o.menu && w === o.target) { o.menu.activate(global.get_current_time()); return; }
    if (on.titled) { on.titled[0].disconnect(on.titled[1]); on.titled = null; }
    const it = isClaude(w);
    if (it) on.titled = [w, w.connect('notify::title', () => tellFront())];
    tellFront();
}
function tellFront() {
    lookKey();
    const w = global.display.focus_window, it = isClaude(w), title = it ? w.get_title() || '' : '';
    if (on.told === `${it}${title}`) return;
    on.told = `${it}${title}`;
    for (const who of on.callers.keys()) say(who, 'Front', new GLib.Variant('(bs)', [it, title]));
}

// ---------- what the menu's program asks ----------
/** The caller is kept until it leaves the bus. */
function caller(who) {
    let c = on.callers.get(who);
    if (!c) {
        c = { key: '', names: [], watch: Gio.bus_watch_name(Gio.BusType.SESSION, who, Gio.BusNameWatcherFlags.NONE, null, () => forget(who)) };
        on.callers.set(who, c);
    }
    return c;
}
function forget(who) {
    const c = on && on.callers.get(who);
    if (!c) return;
    Gio.bus_unwatch_name(c.watch);
    on.callers.delete(who);
    if (on.over && on.over.who === who) letGo();
    lookKey();
}
const answers = {
    WhereAsync(_, call) {
        caller(call.get_sender());
        const w = claude(), r = w ? w.get_frame_rect() : { x: 0, y: 0, width: 0, height: 0 };
        call.return_value(new GLib.Variant('(biiiisb)', [!!w, r.x, r.y, r.width, r.height, w ? w.get_title() || '' : '', !!w && w === global.display.focus_window]));
    },
    KeyAsync([key, names], call) {
        const who = call.get_sender(), c = caller(who);
        c.key = accel(key) ? key : '';
        c.names = names.filter(Boolean);
        // (the one that asked last comes last)
        on.callers.delete(who);
        on.callers.set(who, c);
        dropKey();
        lookKey();
        call.return_value(new GLib.Variant('(b)', [!!on.held]));
    },
    PlaceAsync(_, call) {
        const who = call.get_sender();
        caller(who);
        // the bus says which program asks: only its own window is ever moved
        Gio.DBus.session.call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'GetConnectionUnixProcessID', new GLib.Variant('(s)', [who]), new GLib.VariantType('(u)'), Gio.DBusCallFlags.NONE, 2000, null, (bus, r) => {
            let done = false;
            try { const [pid] = bus.call_finish(r).deepUnpack(); done = !!on && place(who, pid); } catch (e) { logError(e, 'Hungerbar'); }
            call.return_value(new GLib.Variant('(b)', [done]));
        });
    },
    LeaveAsync(_, call) {
        if (on.over && on.over.who === call.get_sender()) letGo();
        call.return_value(null);
    },
};

function turnOn() {
    on = { callers: new Map(), held: null, over: null, titled: null, told: '', ids: [] };
    const d = global.display;
    on.ids.push(d.connect('accelerator-activated', (_d, action) => {
        if (!on.held || action !== on.held.action) return;
        const who = hearer(d.focus_window ? d.focus_window.get_title() : '');
        if (who) say(who[0], 'Pressed', null);
    }));
    on.ids.push(d.connect('notify::focus-window', looked));
    // (a new window's owner is known a moment after it is made)
    on.ids.push(d.connect('window-created', (_d, w) => { if (on.over && !on.over.menu) { if (w.get_pid() === on.over.pid) take(w); } }));
    on.bus = Gio.DBusExportedObject.wrapJSObject(FACE, answers);
    on.bus.export(Gio.DBus.session, PLACE);
    on.name = Gio.bus_own_name_on_connection(Gio.DBus.session, NAME, Gio.BusNameOwnerFlags.NONE, null, null);
    looked();
}
function turnOff() {
    if (!on) return;
    letGo();
    dropKey();
    if (on.titled) on.titled[0].disconnect(on.titled[1]);
    for (const id of on.ids) global.display.disconnect(id);
    for (const c of on.callers.values()) Gio.bus_unwatch_name(c.watch);
    Gio.bus_unown_name(on.name);
    on.bus.unexport();
    on = null;
}
