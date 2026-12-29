// The menu's key. Windows gives this program one combination of keys (RegisterHotKey), and only while the window of
// Claude's in front shows this program's own session and no menu is open; it is given back the moment that ends. There is
// no keyboard hook: no other key ever comes here, and nothing is asked again and again (Windows says when another window
// comes to the front, or when its title changes).
//
// Which session is on the screen: the title of Claude's window is "<the session's name> — Claude". That name is all that
// is read of it. The mod says what its session is called; where it cannot, the name is taken from the window at a moment
// the person surely was in this session (they typed in it, or pointed at its bar).
//
// Several sessions have a mod each, but one of these programs is enough: that of the session on the screen. When another
// session comes to the front, this one gives the key back and says that name, so that session's mod can start its own;
// once another holds the key, this one ends after a short while. They ask each other by a message between their windows.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

namespace HungerbarOverlay
{
    internal static class Key
    {
        [DllImport("user32.dll", SetLastError = true)] private static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint vk);
        [DllImport("user32.dll")] private static extern bool UnregisterHotKey(IntPtr h, int id);
        [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int vk);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindowExW(IntPtr parent, IntPtr after, string cls, string title);
        [DllImport("user32.dll")] private static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, IntPtr l, uint flags, uint ms, out IntPtr r);

        private const uint Pressed = 0x312, Asked = 0x8002, NameChange = 0x800C;
        private const int Id = 1, Say = 4, Up = 5, Spare = 6; // the key's number; the loop's timers
        private const int SayMs = 400, UpMs = 40, SpareMs = 120000;
        /// <summary>What one of these programs asks another: whether it holds the key; to give it back unless its own
        /// session is the one on the screen; to give it back.</summary>
        private const int Holds = 0, Give = 1, Mine = 2;

        private static Action<string> tell;
        private static Func<bool> showing;
        private static IntPtr given, front, own;
        private static string name = "", told = "", seen = "", last = "";
        private static uint mods, vk;
        private static bool held, taken, lost, waitUp, asking;
        private static Native.EventProc onFront, onName; // (Windows keeps only their addresses: they are held here)
        private static IntPtr frontHook, nameHook;
        private static uint nameOf;

        /// <summary>A key is set: this program waits for it, for as long as its session lasts.</summary>
        public static bool On { get { return vk != 0; } }

        /// <summary>given: the only window to look at (the tests' own), or zero for the app's. showing: a menu is open.</summary>
        public static void Start(IntPtr window, Func<bool> menuOpen, Action<string> say)
        {
            given = window; showing = menuOpen; tell = say; own = Loop.Handle;
            onFront = delegate(IntPtr hook, uint ev, IntPtr h, int obj, int child, uint thread, uint time) { Safe(delegate
            {
#if OVERLAY_TEST
                Fronts++;
#endif
                front = h;
                Look(false);
            }); };
            onName = delegate(IntPtr hook, uint ev, IntPtr h, int obj, int child, uint thread, uint time) { if (obj == 0 && h == front) Safe(delegate { Look(false); }); };
            Loop.Other = Heard;
        }
        private static void Safe(Action a) { try { a(); } catch (Exception e) { Loop.OnError(e); } }

        /// <summary>The key as the options write it ("alt+e"; empty: none), what the session is called, and what this
        /// program read it was called before (empty: not known). here: the pointer is on this session's bar now.</summary>
        public static void Set(string key, string session, string before, bool here)
        {
            key = key ?? "";
            if (key != name)
            {
                Drop();
                name = key; taken = false; mods = vk = 0;
                foreach (string p in key.Split('+'))
                {
                    if (p == "alt") mods |= 1;
                    else if (p == "ctrl") mods |= 2;
                    else if (p == "shift") mods |= 4;
                    else if (p.Length == 1) vk = char.ToUpperInvariant(p[0]);
                }
                if (mods == 0) vk = 0; // (never a plain letter)
                // (chosen in the open menu, when the key is not held: whether it is free is known at once)
                if (On && showing()) { if (Register()) UnregisterHotKey(own, Id); else if (!Ask(Holds)) Taken(); }
            }
            // (a new session gets its name while it is in front: whose the window is, is then said anew)
            string called = Clean(session);
            if (called != told) { told = called; last = ""; }
            if (seen == "") seen = Clean(before);
            if (On && frontHook == IntPtr.Zero) frontHook = Native.SetWinEventHook(Native.EVENT_SYSTEM_FOREGROUND, Native.EVENT_SYSTEM_FOREGROUND, IntPtr.Zero, onFront, 0, 0, 0);
            if (!On) { Unhook(ref frontHook); Unhook(ref nameHook); nameOf = 0; Loop.Stop(Say); Loop.Stop(Spare); return; }
            front = Front();
            // (a name that is known is not changed by this: the pointer's word may come late, with another session there)
            if (here && told == "" && Native.IsApp(front, given)) Learn(front);
            Look(here);
        }
        private static void Unhook(ref IntPtr hook) { if (hook != IntPtr.Zero) Native.UnhookWinEvent(hook); hook = IntPtr.Zero; }

        /// <summary>The person is in this session, and this window shows it: that is its name.</summary>
        public static void Learn(IntPtr window)
        {
            string s = Shown(window);
            if (s == "" || !On) return;
            Back();
            if (s == seen || s == told) return;
            seen = s;
            tell(Json.Line("t", "name", "name", s));
        }

        /// <summary>Another session of the same name had the key; the person is in this one now.</summary>
        private static void Back() { if (lost) Loop.Timer(Say, SayMs, Said); lost = false; }

        /// <summary>The menu went away. The key is taken again once it is let go: held down, it would open the menu
        /// anew.</summary>
        public static void Closed()
        {
            if (!On) return;
            front = Front();
            waitUp = Down();
            if (waitUp) Loop.Timer(Up, UpMs, delegate { if (Down()) return; Loop.Stop(Up); waitUp = false; Look(false); });
            Look(false);
        }
        private static bool Down() { return GetAsyncKeyState((int)vk) < 0; }

        /// <summary>Is this key press the menu's key? For the open menu, which gets its own keys.</summary>
        public static bool Is(int key, bool alt)
        {
            return On && key == vk && alt == ((mods & 1) != 0) && (Native.GetKeyState(0x11) < 0) == ((mods & 2) != 0) && (Native.GetKeyState(0x10) < 0) == ((mods & 4) != 0);
        }

        /// <summary>The key is held if this session is on the screen, in front; else it is given back.</summary>
        public static void Look(bool here)
        {
            if (!On) return;
            bool app = Native.IsApp(front, given);
            string now = app ? Shown(front) : "";
            if (app) Follow(front);
            bool mine = now != "" && (now == told || now == seen);
            if (here && mine) Back();
            if (app && now != last) { last = now; if (!mine) lost = false; if (now != "") Loop.Timer(Say, SayMs, Said); else Loop.Stop(Say); }
            if (!mine || lost || waitUp || showing()) Drop();
            else if (!held) Take(here);
        }
        /// <summary>Hears when the title of the app's window changes: another session came to the front, or this one was
        /// given another name.</summary>
        private static void Follow(IntPtr h)
        {
            uint pid, thread = Native.GetWindowThreadProcessId(h, out pid);
            if (thread == nameOf) return;
            Unhook(ref nameHook);
            nameOf = thread;
            nameHook = Native.SetWinEventHook(NameChange, NameChange, IntPtr.Zero, onName, pid, thread, 0);
        }

        private static IntPtr Front()
        {
#if OVERLAY_TEST
            if (Fake != IntPtr.Zero) return Fake;
#endif
            return Native.GetForegroundWindow();
        }
        private static bool Register() { return RegisterHotKey(own, Id, mods | 0x4000, vk); } // (0x4000: held down, it comes once)
        private static void Drop() { if (held) UnregisterHotKey(own, Id); held = false; }
        private static void Take(bool here)
        {
            if (asking) return; // (one of ours asks back while this one asks it)
            bool kept = false;
            if (!Register())
            {
                // one of ours may still have it: that of the session that was in front until now
                kept = Ask(here ? Mine : Give);
                if (!Register())
                {
                    if (kept) { lost = true; Loop.Timer(Spare, SayMs, Leave); } // (a session of the same name has it)
                    else Taken();
                    return;
                }
            }
            held = true;
            Loop.Stop(Spare);
            if (taken) { taken = false; tell(Json.Line("t", "free", "key", name)); }
        }
        private static void Taken()
        {
            if (taken) return;
            taken = true;
            tell(Json.Line("t", "taken", "key", name));
        }

        /// <summary>Another session's name stands in the window, or this one's again: said once it stays so.</summary>
        private static void Said()
        {
            Loop.Stop(Say);
            if (last == "") return;
            bool mine = last == told || last == seen;
            if (mine && lost) return;
            if (!mine && Ask(Holds)) { Loop.Timer(Spare, SpareMs, Leave); return; }
            tell(Json.Line("t", "on", "name", last, "mine", mine));
        }

        // ---------- the other sessions' programs ----------
        private static List<IntPtr> Others()
        {
            List<IntPtr> all = new List<IntPtr>();
            for (IntPtr h = IntPtr.Zero; all.Count < 64 && (h = FindWindowExW((IntPtr)(-3), h, Loop.OwnClass, null)) != IntPtr.Zero; ) if (h != own) all.Add(h);
            return all;
        }
        /// <summary>True when one of them holds the key, and keeps it.</summary>
        private static bool Ask(int what)
        {
            bool yes = false, was = asking;
            asking = true;
            try
            {
                foreach (IntPtr h in Others())
                {
                    IntPtr r;
                    if (SendMessageTimeoutW(h, Asked, (IntPtr)what, front, 2, 300, out r) != IntPtr.Zero && r == (IntPtr)1) yes = true;
                }
            }
            finally { asking = was; }
            return yes;
        }
        /// <summary>Another session's program is there for the key: this one is not needed any more.</summary>
        private static void Leave()
        {
            Loop.Stop(Spare);
            if (held || showing() || Others().Count == 0) return;
            tell(Json.Line("t", "spare"));
            Environment.Exit(0);
        }
        private static IntPtr Heard(IntPtr h, uint m, IntPtr w, IntPtr l)
        {
            if (m == Pressed)
            {
                front = Front();
                Look(false);
                if (held) tell(Json.Line("t", "key"));
                return IntPtr.Zero;
            }
            if (m != Asked) return IntPtr.Zero;
            if ((int)w != Holds && On)
            {
                front = l; // (what the asking one sees in front: this one may not have been told yet)
                if ((int)w == Mine && held) { lost = true; tell(Json.Line("t", "on", "name", last, "mine", false)); }
                Look(false);
                if (!held) Loop.Timer(Spare, SpareMs, Leave);
            }
            return (IntPtr)(held ? 1 : 0);
        }

        // ---------- the name in the title ----------
        private static readonly string[] Ends = { " \u2014 Claude", " \u2013 Claude", " - Claude" };
        private static string Shown(IntPtr h)
        {
            StringBuilder s = new StringBuilder(512);
            GetWindowTextW(h, s, 512);
            string t = s.ToString();
            foreach (string end in Ends) if (t.EndsWith(end, StringComparison.Ordinal)) return Clean(t.Substring(0, t.Length - end.Length));
            return "";
        }
        private static string Clean(string s) { return s == null ? "" : string.Join(" ", s.Split((char[])null, StringSplitOptions.RemoveEmptyEntries)); }

#if OVERLAY_TEST
        /// <summary>(the tests' own desktop has no window in front: they say which it is)</summary>
        public static IntPtr Fake;
        private static int Fronts;
        public static void Put(IntPtr h) { Fake = h; front = h; Look(false); }
        public static string State() { return (held ? "held" : "not held") + (taken ? " taken" : "") + (lost ? " lost" : "") + "|" + name + "|" + told + "|" + seen + "|" + last + "|" + Fronts; }
        public static void Press() { Loop.PostMessageW(own, Pressed, (IntPtr)Id, IntPtr.Zero); }
#endif
    }
}
