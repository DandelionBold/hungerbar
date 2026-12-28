// The part of Hungerbar's menu that lives in KDE's desktop while the menu's program runs: a KWin script. On Wayland only
// the desktop knows where Claude's window is and may put another one over it. It is loaded by the program itself (linux.js)
// and taken out again when that ends; nothing stays on the PC. It looks at Claude's window and at the menu's own, no other.
//
// BUS and PID are put in when it is loaded: where to say what it sees, and whose window the menu is. KDE 5 and 6
// name a few things differently; both names are tried.
// The menu's key is not its matter: linux.js asks KDE for that one, only while Claude's window is in front.
var BUS = '%BUS%', PLACE = '/menu', FACE = 'io.github.DandelionBold.Hungerbar.Menu', PID = Number('%PID%');
var target = null, menu = null, told = '';

// (all as text: KDE sends a number now as one kind, now as another)
function say(what, more) { callDBus(BUS, PLACE, FACE, 'Say', what, JSON.stringify(more || {})); }
function all() { return workspace.windowList ? workspace.windowList() : workspace.clientList(); }
function front() { return workspace.activeWindow !== undefined ? workspace.activeWindow : workspace.activeClient; }
function toFront(w) { if (workspace.activeWindow !== undefined) workspace.activeWindow = w; else workspace.activeClient = w; }
function isClaude(w) { return !!w && w.normalWindow && /(^|[.\- ])claude(-desktop)?$/i.test(String(w.resourceClass)); }

function fit() {
    if (!target) return;
    var r = target.frameGeometry, x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.width), h = Math.round(r.height);
    say('at', { x: x, y: y, w: w, h: h });
    // (the whole place at once: a side at a time is not taken on Wayland)
    if (menu) menu.frameGeometry = { x: x, y: y, width: w, height: h };
}
function follow(w) {
    if (w === target) return;
    if (target) { target.frameGeometryChanged.disconnect(fit); target.captionChanged.disconnect(looked); }
    target = w;
    if (!w) return;
    w.frameGeometryChanged.connect(fit);
    w.captionChanged.connect(looked);
    fit();
}
function looked() {
    var w = front(), it = isClaude(w);
    if (it) follow(w);
    if (menu) {
        // the menu is over Claude's window and under every other
        menu.keepAbove = w === menu || w === target;
        menu.minimized = !!target && target.minimized;
        if (w === target) { toFront(menu); return; }
        if (w === menu) return;
    }
    var now = it + String(it ? w.caption : '');
    if (now === told) return;
    told = now;
    say('front', { claude: it, title: String(it ? w.caption : '') });
}
function added(w) {
    if (!w || w.pid !== PID || menu) return;
    menu = w;
    w.skipTaskbar = w.skipPager = w.skipSwitcher = true;
    if (w.noBorder !== undefined) w.noBorder = true;
    fit();
    looked();
}
function removed(w) {
    if (w === menu) { menu = null; return; }
    if (w === target) { target = null; say('gone'); }
}

(workspace.windowActivated || workspace.clientActivated).connect(looked);
(workspace.windowAdded || workspace.clientAdded).connect(added);
(workspace.windowRemoved || workspace.clientRemoved).connect(removed);
var windows = all();
for (var i = 0; i < windows.length; i++) { if (!target && isClaude(windows[i])) follow(windows[i]); }
looked();
