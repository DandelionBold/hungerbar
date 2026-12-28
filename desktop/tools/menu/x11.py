# The eyes and the key of Hungerbar's menu on a Linux desktop with X11 (Mint, Xfce, MATE, older Ubuntu, and any other), and
# on a newer one where Claude runs the X11 way. It finds Claude's window, says where it is, whether it is in front and what
# its title says, and waits for the menu's key only while that window is in front. It draws nothing and reads no other key.
# It needs only python3 and libX11, which Claude's own app needs too.
#
# One JSON object a line. In:  key {key, names} the menu's key ("alt+e"; empty: none) and what its session is called;
#                           own {id} the menu's own window (0: none)
# Out: ready; front {claude, title}; at {id, x, y, w, h}; gone: Claude's window closed; pressed; taken {key}; free {key}
import ctypes
import json
import os
import re
import select
import sys
import time

X = ctypes.CDLL('libX11.so.6')
P, W, I, U, L = ctypes.c_void_p, ctypes.c_ulong, ctypes.c_int, ctypes.c_uint, ctypes.c_long
Ref = ctypes.POINTER


def call(name, result, *args):
    f = getattr(X, name)
    f.restype, f.argtypes = result, args
    return f


OpenDisplay = call('XOpenDisplay', P, ctypes.c_char_p)
RootWindow = call('XDefaultRootWindow', W, P)
InternAtom = call('XInternAtom', W, P, ctypes.c_char_p, I)
GetProperty = call('XGetWindowProperty', I, P, W, W, L, L, I, W, Ref(W), Ref(I), Ref(W), Ref(W), Ref(P))
Free = call('XFree', I, P)
GetGeometry = call('XGetGeometry', I, P, W, Ref(W), Ref(I), Ref(I), Ref(U), Ref(U), Ref(U), Ref(U))
Translate = call('XTranslateCoordinates', I, P, W, W, I, I, Ref(I), Ref(I), Ref(W))
SelectInput = call('XSelectInput', I, P, W, L)
NextEvent = call('XNextEvent', I, P, P)
Pending = call('XPending', I, P)
Connection = call('XConnectionNumber', I, P)
Sync = call('XSync', I, P, I)
Keycode = call('XKeysymToKeycode', ctypes.c_ubyte, P, W)
GrabKey = call('XGrabKey', I, P, I, U, W, I, I, I)
UngrabKey = call('XUngrabKey', I, P, I, U, W)
OnError = ctypes.CFUNCTYPE(I, P, P)
SetErrorHandler = call('XSetErrorHandler', P, OnError)


class ErrorEvent(ctypes.Structure):
    _fields_ = [('type', I), ('display', P), ('resource', W), ('serial', W), ('code', ctypes.c_ubyte), ('request', ctypes.c_ubyte), ('minor', ctypes.c_ubyte)]


class PropertyEvent(ctypes.Structure):
    _fields_ = [('type', I), ('serial', W), ('sent', I), ('display', P), ('window', W), ('atom', W), ('time', W), ('state', I)]


class DestroyEvent(ctypes.Structure):
    _fields_ = [('type', I), ('serial', W), ('sent', I), ('display', P), ('event', W), ('window', W)]


class Event(ctypes.Union):
    _fields_ = [('type', I), ('property', PropertyEvent), ('destroy', DestroyEvent), ('room', L * 24)]


KEY_PRESS, UNMAP, DESTROY, CONFIGURE, PROPERTY = 2, 18, 17, 22, 28
WATCH = 1 << 17 | 1 << 22  # the window's own changes (place, size, end) and its properties (title)
BAD_ACCESS = 10
TRIES, AGAIN_S = 4, 0.25
MODS = {'shift': 1, 'ctrl': 4, 'alt': 8}
LOCKS = (0, 2, 16, 18)  # Caps Lock and Num Lock may be on

wrong = []


@OnError
def on_error(_, event):
    # (a window may be gone by the time it is asked about: that ends nothing here)
    wrong.append(ctypes.cast(event, Ref(ErrorEvent)).contents.code)
    return 0


def say(**line):
    try:
        sys.stdout.write(json.dumps(line) + '\n')
        sys.stdout.flush()
    except OSError:
        sys.exit(0)


display = OpenDisplay(None)
if not display:
    say(t='fail', why='no X11 here')
    sys.exit(1)
SetErrorHandler(on_error)
root = RootWindow(display)
atoms = {}


def atom(name):
    if name not in atoms:
        atoms[name] = InternAtom(display, name.encode(), 0)
    return atoms[name]


def prop(window, name):
    """A window's property: its bytes as text, or its numbers; None where it has none."""
    kind, form, count, after, data = W(), I(), W(), W(), P()
    if GetProperty(display, window, atom(name), 0, 4096, 0, 0, ctypes.byref(kind), ctypes.byref(form), ctypes.byref(count), ctypes.byref(after), ctypes.byref(data)) or not data:
        return None
    try:
        if form.value == 8:
            return ctypes.string_at(data, count.value).decode('utf-8', 'replace')
        if form.value == 32:  # (X hands these over as longs, whatever their size)
            return [v & 0xFFFFFFFF for v in ctypes.cast(data, Ref(W))[:count.value]]
        return None
    finally:
        Free(data)


def is_claude(window):
    if not window:
        return False
    if any(re.search(r'(^|[.-])claude(-desktop)?$', c, re.I) for c in (prop(window, 'WM_CLASS') or '').split('\0') if c):
        return True
    pid = prop(window, '_NET_WM_PID')
    try:
        return bool(pid) and re.match(r'^claude(-desktop)?$', os.path.basename(os.readlink('/proc/%d/exe' % pid[0])), re.I) is not None
    except OSError:
        return False


def in_front():
    a = prop(root, '_NET_ACTIVE_WINDOW')
    return a[0] if a else 0


def claude():
    """Claude's window: the one in front, else the topmost of its windows, else 0."""
    f = in_front()
    if is_claude(f):
        return f
    for w in reversed(prop(root, '_NET_CLIENT_LIST_STACKING') or prop(root, '_NET_CLIENT_LIST') or []):
        if is_claude(w):
            return w
    return 0


def place(window):
    """Where a window is on the screen, without the soft shadow some draw around themselves; None: it is gone."""
    r, c, x, y, w, h, b, d = W(), W(), I(), I(), U(), U(), U(), U()
    if not GetGeometry(display, window, ctypes.byref(r), ctypes.byref(x), ctypes.byref(y), ctypes.byref(w), ctypes.byref(h), ctypes.byref(b), ctypes.byref(d)):
        return None
    if not Translate(display, window, root, 0, 0, ctypes.byref(x), ctypes.byref(y), ctypes.byref(c)):
        return None
    left, right, top, bottom = ((prop(window, '_GTK_FRAME_EXTENTS') or []) + [0, 0, 0, 0])[:4]
    return x.value + left, y.value + top, w.value - left - right, h.value - top - bottom


class Key:
    """The menu's key: held only while Claude's window is in front and shows this session."""
    def __init__(self):
        self.name, self.code, self.mods, self.held, self.taken = '', 0, 0, False, False
        self.names, self.again = [], 0

    def set(self, name):
        if name == self.name:
            return
        self.drop()
        self.name, self.code, self.mods, self.taken, self.again = name, 0, 0, False, 0
        *mods, last = name.split('+')
        if mods and all(m in MODS for m in mods) and re.match(r'^[a-z0-9]$', last):
            self.mods = sum(MODS[m] for m in mods)
            self.code = Keycode(display, ord(last))

    def drop(self):
        if self.held:
            for lock in LOCKS:
                UngrabKey(display, self.code, self.mods | lock, root)
        self.held = False

    def look(self, front):
        if not front or not self.code:
            self.drop()
            return
        if self.held:
            return
        Sync(display, 0)
        del wrong[:]
        for lock in LOCKS:
            GrabKey(display, self.code, self.mods | lock, root, 0, 1, 1)
        Sync(display, 0)
        self.held = True
        if BAD_ACCESS in wrong:
            self.drop()
            # (the program of the session that was in front until now may be about to give it back)
            self.again += 1
            if self.again > TRIES and not self.taken:
                self.taken = True
                say(t='taken', key=self.name)
            return
        self.again = 0
        if self.taken:
            self.taken = False
            say(t='free', key=self.name)

    def mine(self, title):
        m = re.match(r'^(.*\S)\s+[\u2014\u2013-]\s+Claude$', title)
        return not self.names or bool(m) and ' '.join(m.group(1).split()) in self.names


key, own = Key(), 0
target, told, at, pressed = 0, None, None, 0.0


def look():
    """Says what is new about Claude's window, and holds the key or gives it back."""
    global target, told, at
    front = in_front()
    # (with the menu's own window in front, Claude's is the one under it)
    mine = own and front == own
    now = target if mine and target else claude()
    if now != target:
        target, at = now, None
        if target:
            SelectInput(display, target, WATCH)
    here = bool(target) and front == target
    title = (prop(target, '_NET_WM_NAME') or prop(target, 'WM_NAME') or '') if target else ''
    if not mine and told != (here, title):
        told = (here, title)
        say(t='front', claude=here, title=title if here else '')
    where = place(target) if target else None
    if where and where != at:
        at = where
        say(t='at', id=target, x=where[0], y=where[1], w=where[2], h=where[3])
    key.look(here and key.mine(title))


def heard(line):
    global own
    try:
        m = json.loads(line)
    except ValueError:
        return
    if m.get('t') == 'key':
        key.set(str(m.get('key') or ''))
        key.names = [n for n in m.get('names') or [] if n]
    elif m.get('t') == 'own':
        own = int(m.get('id') or 0)
    look()


SelectInput(display, root, 1 << 22)
say(t='ready')
look()
event, rest = Event(), b''
while True:
    # (what X has already handed over is not seen by select)
    if not Pending(display):
        ready = select.select([Connection(display), 0], [], [], AGAIN_S if 0 < key.again <= TRIES else None)[0]
        if not ready:
            look()
        if 0 in ready:
            piece = os.read(0, 65536)
            if not piece:
                key.drop()
                Sync(display, 0)
                sys.exit(0)
            *lines, rest = (rest + piece).split(b'\n')
            for one in lines:
                heard(one.decode('utf-8', 'replace'))
    again = False
    while Pending(display):
        NextEvent(display, ctypes.byref(event))
        if event.type == KEY_PRESS:
            # (held down, it comes again and again: that is one press)
            now, before = time.monotonic(), pressed
            pressed = now
            if now - before > 0.3:
                say(t='pressed')
        elif event.type == DESTROY and event.destroy.window == target:
            target, at = 0, None
            say(t='gone')
            again = True
        elif event.type in (CONFIGURE, UNMAP):
            again = True
        elif event.type == PROPERTY and event.property.atom in [atom(n) for n in ('_NET_ACTIVE_WINDOW', '_NET_WM_NAME', 'WM_NAME')]:
            again = True
    if again:
        look()
