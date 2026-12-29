// Hungerbar's menu over Claude's window, on Linux: `gjs linux.js`. gjs is the JavaScript of the GNOME desktop; Ubuntu has it.
// The menu itself is menu.js, the same on every system. Here: its window, its pointer and keys, and the talk with the mod,
// one JSON object a line over input and output, as the Windows program has it (tools/overlay/Program.cs says each line).
//
// Where Claude's window is and when the menu's key is pressed, each Linux desktop tells in its own way ("the eyes"):
//   gnome  Hungerbar's own extension of the desktop (gnome.js), once it is set up
//   kwin   a script KDE runs while this program does (kwin.js)
//   x11    a small helper that asks X11 (x11.py): other desktops, and older ones
//   none   nobody can say: the menu's window then takes the whole screen, and there is no key (/hb opens it)
// One more line goes out than on Windows: eyes {kind, addon}: which of these it is, and whether the extension would help.
imports.gi.versions.Gtk = '3.0';
imports.gi.versions.Gdk = '3.0';
const { Gio, GLib, Gdk, GdkPixbuf } = imports.gi;
const Cairo = imports.cairo;
const System = imports.system;

const HERE = GLib.path_get_dirname(Gio.File.new_for_path(System.programInvocationName).get_path());
imports.searchPath.unshift(HERE);
const { HungerbarMenu } = imports.menu;

const NAME = 'io.github.DandelionBold.Hungerbar', PLACE = '/io/github/DandelionBold/Hungerbar';
const REST_MS = 600000;
const env = (n) => GLib.getenv(n) || '';
const bus = Gio.DBus.session;
const loop = GLib.MainLoop.new(null, false);
const now = () => GLib.get_monotonic_time() / 1000;
const started = now();

// ---------- the talk with the mod ----------
const tell = (o) => print(JSON.stringify(o));
const short = (e) => `${(e && e.message) || e}`.slice(0, 200);
function end(code) { if (eyes) eyes.end(); System.exit(code || 0); }
/** Work that must not end the program silently: it says why, as the Windows program does. */
function safe(f) { return (...a) => { try { return f(...a); } catch (e) { tell({ t: 'fail', why: short(e) }); end(1); return undefined; } }; }

let resting = 0;
/** Nobody opens a menu in it and it waits for no key: it ends by itself after a while. */
function rest(on) {
    if (resting) GLib.source_remove(resting);
    resting = on ? GLib.timeout_add(GLib.PRIORITY_DEFAULT, REST_MS, () => { end(0); return false; }) : 0;
}

// ---------- the eyes ----------
/** What all of them say: at(place), front(claude, title), gone(), pressed(). `where`: the place last heard, or null. */
let eyes = null;
const seen = { where: null, id: 0, claude: false, title: '' };
const heardAt = safe((x, y, w, h, id) => { seen.where = { x, y, w, h }; seen.id = id || 0; if (board) board.follow(); });
const heardFront = safe((claude, title) => {
    seen.claude = claude;
    seen.title = title;
    if (board && claude) board.toFront();
    if (board) board.watch();
    if (eyes && eyes.front) eyes.front();
    said();
});
const heardGone = safe(() => { seen.where = null; if (board) close('window'); });
const heardKey = safe(() => { if (board) close('key'); else tell({ t: 'key' }); });

const ask = (name, path, face, method, args, answer, wait = 2000) => bus.call_sync(name, path, face, method, args, answer ? new GLib.VariantType(answer) : null, Gio.DBusCallFlags.NONE, wait, null);
const has = (name) => { try { return ask('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'NameHasOwner', new GLib.Variant('(s)', [name]), '(b)').deepUnpack()[0]; } catch (e) { return false; } };

function gnomeEyes() {
    const call = (method, args, answer) => ask(NAME, PLACE, NAME, method, args || null, answer);
    const sub = bus.signal_subscribe(NAME, NAME, null, PLACE, null, Gio.DBusSignalFlags.NONE, (_b, _s, _p, _i, what, args) => {
        const a = args ? args.deepUnpack() : [];
        if (what === 'Pressed') heardKey();
        else if (what === 'Front') heardFront(a[0], a[1]);
        else if (what === 'Moved') heardAt(...a);
        else if (what === 'Gone') heardGone();
    });
    const look = () => {
        const [there, x, y, w, h, title, front] = call('Where', null, '(biiiisb)').deepUnpack();
        if (!there) { seen.where = null; return; }
        seen.where = { x, y, w, h };
        seen.claude = front;
        seen.title = title;
    };
    look();
    return {
        kind: 'gnome', look, key: (key, names) => call('Key', new GLib.Variant('(sas)', [key, names]), '(b)').deepUnpack()[0],
        // (the desktop itself puts the window there)
        put: () => call('Place', null, '(b)').deepUnpack()[0], places: true,
        leave: () => { try { call('Leave'); } catch (e) { /* the extension was turned off */ } },
        end: () => bus.signal_unsubscribe(sub),
    };
}

function kwinEyes() {
    const FACE = `${NAME}.Menu`, own = `hungerbar-menu-${GLib.uuid_string_random().slice(0, 8)}`;
    const pid = Number(GLib.path_get_basename(GLib.file_read_link('/proc/self')));
    const object = Gio.DBusExportedObject.wrapJSObject(`<node><interface name="${FACE}"><method name="Say"><arg type="s" direction="in"/><arg type="s" direction="in"/></method></interface></node>`, {
        Say(what, text) {
            const m = JSON.parse(text);
            if (what === 'at') heardAt(m.x, m.y, m.w, m.h);
            else if (what === 'front') heardFront(m.claude, m.title);
            else if (what === 'gone') heardGone();
        },
    });
    object.export(bus, '/menu');
    const [, bytes] = GLib.file_get_contents(`${HERE}/kwin.js`);
    const text = new TextDecoder().decode(bytes).replace("'%BUS%'", `'${bus.get_unique_name()}'`).replace("'%PID%'", `'${pid}'`);
    const file = `${GLib.get_user_runtime_dir()}/${own}.js`;
    GLib.file_set_contents(file, text);
    const script = (method, args, answer) => ask('org.kde.KWin', '/Scripting', 'org.kde.kwin.Scripting', method, args, answer, 4000);
    script('loadScript', new GLib.Variant('(ss)', [file, own]), '(i)');
    script('start', null, null);
    const keys = kdeKey();
    return {
        kind: 'kwin', look: () => {}, key: keys.set, front: keys.look, put: () => true, places: true, leave: () => {},
        end: () => { keys.end(); try { script('unloadScript', new GLib.Variant('(s)', [own]), '(b)'); } catch (e) { /* KDE ended first */ } GLib.unlink(file); },
    };
}

/** KDE's own global keys, asked over the bus. It would keep the key from every program, so it is asked for only while
 *  Claude's window is in front with this session, and given back when that ends. */
function kdeKey() {
    const id = ['hungerbar-menu', 'open', 'Hungerbar', 'Open the menu'], MODS = { shift: 0x02000000, ctrl: 0x04000000, alt: 0x08000000 };
    const call = (method, args, answer) => ask('org.kde.kglobalaccel', '/kglobalaccel', 'org.kde.KGlobalAccel', method, args, answer);
    let code = 0, names = [], held = false, sub = 0, busy = false;
    const drop = () => { if (held) { held = false; try { call('setInactive', new GLib.Variant('(as)', [id])); } catch (e) { /* KDE ended first */ } } };
    const look = () => {
        const s = seen.claude ? sessionIn(seen.title) : '';
        if (!code || !seen.claude || (names.length && !names.includes(s))) { drop(); return false; }
        if (held) return true;
        // (6: set it now, whatever was kept from before. The answer is the keys that it really gave)
        const [got] = call('setShortcut', new GLib.Variant('(asaiu)', [id, [code], 6]), '(ai)').deepUnpack();
        held = got.includes(code);
        if (held === busy) { busy = !held; tell({ t: busy ? 'taken' : 'free', key }); }
        return held;
    };
    const quiet = (f) => () => { try { return f(); } catch (e) { logError(e, 'Hungerbar'); return false; } };
    return {
        look: quiet(look),
        set: (k, called) => quiet(() => {
            const parts = k.split('+'), last = parts.pop(), mods = parts.map((p) => MODS[p]);
            const next = mods.length && mods.every(Boolean) && /^[a-z0-9]$/.test(last) ? mods.reduce((a, b) => a | b, last.toUpperCase().charCodeAt(0)) : 0;
            names = called.filter(Boolean);
            if (next !== code) { drop(); code = next; busy = false; }
            if (code && !sub) {
                call('doRegister', new GLib.Variant('(as)', [id]));
                sub = bus.signal_subscribe('org.kde.kglobalaccel', 'org.kde.kglobalaccel.Component', 'globalShortcutPressed', null, id[0], Gio.DBusSignalFlags.NONE, (_b, _s, _p, _i, _w, args) => { if (args.deepUnpack()[1] === id[1]) heardKey(); });
            }
            return look();
        })(),
        end: () => { drop(); if (sub) { bus.signal_unsubscribe(sub); try { call('unRegister', new GLib.Variant('(as)', [id])); } catch (e) { /* the same */ } } },
    };
}

function x11Eyes() {
    const python = GLib.find_program_in_path('python3');
    if (!python || !env('DISPLAY')) return null;
    const run = Gio.Subprocess.new([python, `${HERE}/x11.py`], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
    const input = run.get_stdin_pipe(), send = (o) => { try { input.write_all(new TextEncoder().encode(`${JSON.stringify(o)}\n`), null); } catch (e) { /* it ended */ } };
    // (its first lines are waited for: they say whether it can see Claude's window at all)
    const lines = new Gio.DataInputStream({ base_stream: run.get_stdout_pipe() });
    const hear = (text) => {
        const m = JSON.parse(text);
        if (m.t === 'front') heardFront(m.claude, m.title);
        else if (m.t === 'at') heardAt(m.x, m.y, m.w, m.h, m.id);
        else if (m.t === 'gone') heardGone();
        else if (m.t === 'pressed') heardKey();
        else if (m.t === 'taken' || m.t === 'free') tell(m);
        return m.t;
    };
    for (let i = 0; i < 3 && !seen.where; i++) {
        const [line] = lines.read_line_utf8(null);
        if (line === null || hear(line) === 'fail') return null;
        if (i > 0 && !lines.get_available()) break;
    }
    const next = () => lines.read_line_async(GLib.PRIORITY_DEFAULT, null, (s, r) => {
        const [line] = s.read_line_finish_utf8(r);
        if (line === null) return;
        safe(hear)(line);
        next();
    });
    next();
    return {
        kind: 'x11', look: () => {}, key: (key, names) => { send({ t: 'key', key, names: names.filter(Boolean) }); return true; }, put: () => true, places: false, leave: () => {}, own: (id) => send({ t: 'own', id }),
        end: () => { try { input.close(null); } catch (e) { /* it ended */ } },
    };
}

/** The best eyes this desktop has. */
function look() {
    const wayland = env('XDG_SESSION_TYPE') === 'wayland' || env('WAYLAND_DISPLAY') !== '', desktop = env('XDG_CURRENT_DESKTOP');
    const attempt = (f) => { try { return f(); } catch (e) { logError(e, 'Hungerbar'); return null; } };
    if (has(NAME)) eyes = attempt(gnomeEyes);
    if (!eyes && wayland && /KDE/i.test(desktop)) eyes = attempt(kwinEyes);
    if (!eyes) {
        const x = attempt(x11Eyes);
        // (on Wayland it sees only the windows that run the X11 way: without Claude's among them it is no use)
        if (x && (!wayland || seen.where)) eyes = x; else if (x) x.end();
    }
    if (!eyes) eyes = { kind: 'none', look: () => {}, key: () => false, put: () => true, places: false, leave: () => {}, end: () => {} };
    Gdk.set_allowed_backends(eyes.kind === 'x11' ? 'x11' : wayland ? 'wayland,x11' : 'x11');
    tell({ t: 'eyes', kind: eyes.kind, addon: eyes.kind !== 'gnome' && /GNOME/i.test(desktop) });
}

// ---------- the key and the session ----------
let key = '', called = '', read = '', toldFront = '', toldMine = false;
const clean = (s) => `${s || ''}`.split(/\s+/).filter(Boolean).join(' ');
/** The session's name in the title of Claude's window: "<name> - Claude", with any dash. */
const sessionIn = (title) => { const m = /^(.*\S)\s+[\u2014\u2013-]\s+Claude$/.exec(title); return m ? clean(m[1]) : ''; };
/** The person is in this session now, so what stands in the title is its name. */
function learn() {
    const s = sessionIn(seen.title);
    if (!s || !key || s === read || s === called) return;
    read = s;
    tell({ t: 'name', name: s });
    eyes.key(key, [called, read]);
}
/** Another session came to the front, or this one did: its mod may then start a program of its own. */
function said() {
    const s = seen.claude ? sessionIn(seen.title) : '';
    // (a new session gets its name while it is in front: then it is this one's after all)
    const mine = s === called || s === read;
    if (!key || !s || (s === toldFront && mine === toldMine)) return;
    toldFront = s;
    toldMine = mine;
    tell({ t: 'on', name: s, mine });
    spare(!mine);
}
/** The person has been in another session for a while: that one has a program of its own, and this one starts again when
 *  its session comes back. */
let sparing = 0;
function spare(on) {
    if (sparing) GLib.source_remove(sparing);
    sparing = on ? GLib.timeout_add(GLib.PRIORITY_DEFAULT, REST_MS, () => { sparing = 0; if (!board) { tell({ t: 'spare' }); end(0); } return false; }) : 0;
}
function setKey(m) {
    key = m.key || '';
    called = clean(m.name);
    if (!read) read = clean(m.seen);
    eyes.look();
    if (key && m.here && !called && seen.claude) learn();
    const got = eyes.key(key, [called, read]);
    if (key && seen.claude && !got && !board && eyes.kind === 'gnome') tell({ t: 'taken', key });
    said();
    if (!board) rest(!key);
}

// ---------- the keys, by their place on the keyboard, so an Arabic or any other layout works ----------
const KEYS = { 9: 0x1B, 22: 0x08, 23: 0x09, 36: 0x0D, 104: 0x0D, 65: 0x20, 111: 0x26, 116: 0x28, 113: 0x25, 114: 0x27, 112: 0x21, 117: 0x22, 20: 0xBD, 47: 0xBA, 51: 0xDC, 94: 0xE2, 60: 0xBE, 61: 0xBF, 19: 0x30, 90: 0x60 };
for (let i = 1; i <= 9; i++) KEYS[9 + i] = 0x30 + i;
[[24, 'QWERTYUIOP'], [38, 'ASDFGHJKL'], [52, 'ZXCVBNM']].forEach(([from, row]) => [...row].forEach((c, i) => { KEYS[from + i] = c.charCodeAt(0); }));
[79, 80, 81].forEach((k, i) => { KEYS[k] = 0x67 + i; });
[83, 84, 85].forEach((k, i) => { KEYS[k] = 0x64 + i; });
[87, 88, 89].forEach((k, i) => { KEYS[k] = 0x61 + i; });
/** Is this press the menu's own key? */
function isOwn(vk, shift, ctrl, alt) {
    const parts = key.split('+'), last = parts.pop() || '';
    return !!last && vk === last.toUpperCase().charCodeAt(0) && alt === parts.includes('alt') && ctrl === parts.includes('ctrl') && shift === parts.includes('shift');
}

// ---------- the menu's window ----------
let Gtk = null, menu = null, board = null;
const CURSORS = { arrow: 'default', point: 'pointer', no: 'not-allowed', sideways: 'ew-resize', updown: 'ns-resize' };

/** GTK starts when the first menu does: a program that only waits for the key stays small. */
function toolkit() {
    if (Gtk) return;
    Gtk = imports.gi.Gtk;
    if (!Gtk.init_check(null)[0]) throw new Error('no window can be opened on this desktop');
}
const second = (r) => (Array.isArray(r) ? r[r.length - 1] : r);

class Board {
    constructor() {
        const win = this.win = new Gtk.Window({ type: Gtk.WindowType.TOPLEVEL, title: 'Hungerbar menu', decorated: false, skip_taskbar_hint: true, skip_pager_hint: true, app_paintable: true });
        const visual = win.get_screen().get_rgba_visual();
        if (visual) win.set_visual(visual);
        this.pixels = null; this.picture = null; this.timer = 0; this.asked = 0; this.shape = ''; this.w = this.h = 0; this.awake = true; this.up = false;
        win.add_events(Gdk.EventMask.POINTER_MOTION_MASK | Gdk.EventMask.BUTTON_PRESS_MASK | Gdk.EventMask.BUTTON_RELEASE_MASK | Gdk.EventMask.SCROLL_MASK | Gdk.EventMask.SMOOTH_SCROLL_MASK | Gdk.EventMask.LEAVE_NOTIFY_MASK | Gdk.EventMask.KEY_PRESS_MASK);
        const at = (e) => { const [, x, y] = e.get_coords(), s = this.scale; return [x * s, y * s]; };
        const on = (name, f) => win.connect(name, safe((_, e) => { if (board !== this) return true; f(e); this.soon(); return true; }));
        on('motion-notify-event', (e) => menu.move(...at(e)));
        on('leave-notify-event', () => menu.gone());
        on('button-press-event', (e) => {
            // (GTK says a second quick press again, as a double one)
            if (e.get_event_type() !== Gdk.EventType.BUTTON_PRESS) return;
            const b = second(e.get_button());
            if (b === 1) menu.down(...at(e), !!(second(e.get_state()) & Gdk.ModifierType.SHIFT_MASK));
            else if (b === 2) menu.middle(...at(e));
            else if (b === 3) menu.right(...at(e));
        });
        on('button-release-event', () => menu.up());
        on('scroll-event', (e) => {
            const [smooth, , dy] = e.get_scroll_deltas(), d = second(e.get_scroll_direction());
            menu.wheel(smooth ? -dy : d === Gdk.ScrollDirection.UP ? 1 : d === Gdk.ScrollDirection.DOWN ? -1 : 0);
        });
        win.connect('key-press-event', safe((_, e) => {
            if (board !== this) return true;
            const vk = KEYS[second(e.get_keycode())], state = second(e.get_state());
            const shift = !!(state & Gdk.ModifierType.SHIFT_MASK), ctrl = !!(state & Gdk.ModifierType.CONTROL_MASK), alt = !!(state & Gdk.ModifierType.MOD1_MASK);
            if (vk === undefined) return false;
            // (the key that opened it is still down for a moment: that is no new press)
            if (isOwn(vk, shift, ctrl, alt)) { if (now() - this.since > 400) close('key'); return true; }
            if (alt || !menu.key(vk, shift, ctrl)) return false;
            this.soon();
            return true;
        }));
        win.connect('delete-event', () => { close('closed'); return true; });
        win.connect('notify::is-active', () => this.watch());
        win.connect('size-allocate', safe((_, r) => this.sized(r.width, r.height)));
        win.connect('draw', safe((_, cr) => { this.draw(cr); return true; }));
        this.since = now();
    }
    /** How many screen pixels one of GTK's is. */
    get scale() { return this.win.get_scale_factor(); }

    show() {
        const r = seen.where, s = this.scale;
        if (r) this.win.set_default_size(Math.max(1, Math.round(r.w / (eyes.places ? 1 : s))), Math.max(1, Math.round(r.h / (eyes.places ? 1 : s))));
        else this.win.maximize();
        this.win.realize();
        if (eyes.own) {
            // over Claude's window, and gone with it when that is minimised
            const X = imports.gi.GdkX11, w = this.win.get_window();
            const over = seen.id ? X.X11Window.foreign_new_for_display(this.win.get_display(), seen.id) : null;
            if (over) w.set_transient_for(over);
            eyes.own(w.get_xid());
        }
        if (!eyes.put()) throw new Error("the app's window was not found");
        this.follow();
        this.win.show_all();
        this.win.present_with_time(Gdk.CURRENT_TIME);
        this.follow();
        this.up = true;
    }
    /** Claude's window moved or has another size. (GNOME and KDE put the menu there themselves.) */
    follow() {
        const r = seen.where, s = this.scale;
        if (!r) return;
        if (r.w < 320 || r.h < 240) { close('small'); return; }
        if (eyes.places) return;
        this.win.move(Math.round(r.x / s), Math.round(r.y / s));
        this.win.resize(Math.round(r.w / s), Math.round(r.h / s));
    }
    toFront() { if (this.up && !this.win.is_active) this.win.present_with_time(Gdk.CURRENT_TIME); }
    /** Snow falls only while the person is here. */
    watch() {
        const here = this.win.is_active || seen.claude;
        if (here === this.awake) return;
        this.awake = here;
        menu.awake(here);
        this.soon();
    }
    sized(w, h) {
        const s = this.scale;
        if (w === this.w && h === this.h) return;
        this.w = w; this.h = h;
        if (w * s < 320 || h * s < 240) return;
        menu.size(w * s, h * s, 96 * s);
        this.soon();
    }
    /** One drawing for all that came in since the last. */
    soon() {
        if (this.asked) return;
        this.asked = GLib.idle_add(GLib.PRIORITY_HIGH_IDLE, () => { this.asked = 0; safe(() => this.paint())(); return false; });
    }
    paint() {
        if (board !== this) return;
        const part = menu.paint();
        if (part) {
            this.fill(part);
            const k = menu.scale / this.scale;
            this.win.queue_draw_area(Math.floor(part.x0 * k), Math.floor(part.y0 * k), Math.ceil((part.x1 - part.x0) * k) + 1, Math.ceil((part.y1 - part.y0) * k) + 1);
        }
        const shape = menu.shape(), w = this.win.get_window();
        if (shape !== this.shape && w) { this.shape = shape; w.set_cursor(Gdk.Cursor.new_from_name(this.win.get_display(), CURSORS[shape] || 'default')); }
        if (this.timer) GLib.source_remove(this.timer);
        const due = menu.due();
        this.timer = due < 0 ? 0 : GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.max(10, Math.round(due)), () => { this.timer = 0; safe(() => this.paint())(); return false; });
    }
    /** The menu's numbers as GTK's bytes: red, green, blue, and how solid. */
    fill({ x0, y0, x1, y1 }) {
        const { px, w, h } = menu;
        if (!this.pixels || this.pixels.length !== w * h * 4 || this.pw !== w) { this.pixels = new Uint8Array(w * h * 4); this.pw = w; x0 = y0 = 0; x1 = w; y1 = h; }
        const out = this.pixels;
        for (let y = y0; y < y1; y++) {
            for (let x = x0, i = y * w + x0, o = i * 4; x < x1; x++, i++, o += 4) {
                const c = px[i], a = c >>> 24, k = a === 0 || a === 255 ? 1 : 255 / a;
                out[o] = Math.min(255, Math.round((c >>> 16 & 255) * k)); out[o + 1] = Math.min(255, Math.round((c >>> 8 & 255) * k)); out[o + 2] = Math.min(255, Math.round((c & 255) * k)); out[o + 3] = a;
            }
        }
        this.picture = GdkPixbuf.Pixbuf.new_from_bytes(new GLib.Bytes(out), GdkPixbuf.Colorspace.RGB, true, 8, w, h, w * 4);
    }
    draw(cr) {
        cr.setOperator(Cairo.Operator.SOURCE);
        if (!this.picture) { cr.setSourceRGBA(0, 0, 0, 0); cr.paint(); cr.$dispose(); return; }
        const k = menu.scale / this.scale;
        cr.scale(k, k);
        Gdk.cairo_set_source_pixbuf(cr, this.picture, 0, 0);
        cr.getSource().setFilter(Cairo.Filter.NEAREST);
        cr.paint();
        cr.$dispose();
    }
    end() {
        if (this.timer) GLib.source_remove(this.timer);
        if (this.asked) GLib.source_remove(this.asked);
        this.timer = this.asked = 0;
        this.win.destroy();
    }
}

// ---------- opening and closing ----------
function open(m) {
    const t0 = now();
    if (!eyes.places || !seen.where) eyes.look();
    toolkit();
    const r = seen.where || { w: 1280, h: 720 };
    if (r.w < 320 || r.h < 240) { tell({ t: 'fail', why: "the app's window is too small" }); return; }
    if (!menu.open({ page: m.page || '', name: m.name || 'Hungerbar', right: !!m.right, w: r.w, h: r.h, dpi: 96 })) { tell({ t: 'fail', why: `no page ${m.page}` }); return; }
    if (board) { board.soon(); return; }
    try {
        board = new Board();
        board.show();
    } catch (e) {
        if (board) board.end();
        board = null;
        menu.close();
        tell({ t: 'fail', why: short(e) });
        return;
    }
    rest(false);
    learn();
    board.paint();
    tell({ t: 'shown', ms: Math.round(now() - t0), sinceStart: Math.round(now() - started), keys: true });
}
function close(why) {
    const b = board;
    if (!b) return;
    board = null;
    menu.close();
    eyes.leave();
    if (eyes.own) eyes.own(0);
    b.end();
    tell({ t: 'closed', why });
    if (why === 'window') { end(0); return; }
    if (!key) rest(true);
}

function take(m) {
    switch (m.t) {
        case 'open': open(m); break;
        case 'close': close('mod'); break;
        case 'key': setKey(m); break;
        default: menu.hear(m); if (board) board.soon();
    }
}

// ---------- the start ----------
function openLink(url) { try { return Gio.AppInfo.launch_default_for_uri(url, null); } catch (e) { return false; } }
function clip() { toolkit(); return Gtk.Clipboard.get(Gdk.SELECTION_CLIPBOARD); }
menu = HungerbarMenu.create({
    now, tell, openLink, leave: (why) => close(why),
    copy: (text) => { const c = clip(); c.set_text(text, -1); c.store(); return true; },
    clipboard: () => clip().wait_for_text(),
});
tell({ t: 'hello', v: 1 });
safe(look)();
rest(true);
const input = new Gio.DataInputStream({ base_stream: new (imports.gi.GioUnix && imports.gi.GioUnix.InputStream ? imports.gi.GioUnix.InputStream : Gio.UnixInputStream)({ fd: 0, close_fd: false }) });
(function next() {
    input.read_line_async(GLib.PRIORITY_DEFAULT, null, (s, r) => {
        const [line] = s.read_line_finish_utf8(r);
        if (line === null) { end(0); return; }
        if (line.length) safe(() => take(JSON.parse(line)))();
        next();
    });
})();
loop.run();
