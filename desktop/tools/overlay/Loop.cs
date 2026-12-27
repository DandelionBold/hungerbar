// The program's one window thread: Windows' own message loop, work handed to it from the other threads, and timers.
// No window library is used (WPF took half a second and three times the memory to start; this takes a few hundredths).
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

namespace HungerbarOverlay
{
    internal static class Loop
    {
        public delegate IntPtr WindowProc(IntPtr h, uint msg, IntPtr w, IntPtr l);

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct WindowClass { public int Size, Style; public WindowProc Proc; public int Extra, WindowExtra; public IntPtr Instance, Icon, Cursor, Back; public string Menu, Name; public IntPtr SmallIcon; }
        [StructLayout(LayoutKind.Sequential)]
        private struct Msg { public IntPtr Window; public uint Message; public IntPtr W, L; public uint Time; public Pt At; public uint Private; }

        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern ushort RegisterClassExW(ref WindowClass c);
        [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)] private static extern IntPtr CreateWindowExW(int ex, string cls, string title, int style, int x, int y, int w, int h, IntPtr owner, IntPtr menu, IntPtr inst, IntPtr extra);
        [DllImport("user32.dll")] public static extern IntPtr DefWindowProcW(IntPtr h, uint m, IntPtr w, IntPtr l);
        [DllImport("user32.dll")] private static extern int GetMessageW(out Msg m, IntPtr h, uint a, uint b);
        [DllImport("user32.dll")] private static extern IntPtr DispatchMessageW(ref Msg m);
        [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr h, uint m, IntPtr w, IntPtr l);
        [DllImport("user32.dll")] public static extern bool DestroyWindow(IntPtr h);
        [DllImport("user32.dll")] private static extern IntPtr SetTimer(IntPtr h, IntPtr id, uint ms, IntPtr f);
        [DllImport("user32.dll")] private static extern bool KillTimer(IntPtr h, IntPtr id);

        private const uint WM_TIMER = 0x113, WM_WORK = 0x8001;
        private static readonly IntPtr MessageOnly = (IntPtr)(-3);
        private static readonly Queue<Action> work = new Queue<Action>();
        private static readonly Dictionary<long, Action> timers = new Dictionary<long, Action>();
        // (Windows keeps only the address of these: they are held here so they are never cleaned up)
        private static readonly List<WindowProc> held = new List<WindowProc>();
        private static IntPtr own;

        /// <summary>What to do with an error in the loop's work.</summary>
        public static Action<Exception> OnError;

        public static IntPtr Window(string cls, WindowProc proc, int ex, int style, Rect at, IntPtr owner)
        {
            // an error must never go back into Windows from here
            WindowProc safe = delegate(IntPtr h, uint m, IntPtr w, IntPtr l)
            {
                try { return proc(h, m, w, l); }
                catch (Exception e) { OnError(e); return IntPtr.Zero; }
            };
            held.Add(safe);
            WindowClass c = new WindowClass();
            c.Size = Marshal.SizeOf(typeof(WindowClass));
            c.Proc = safe;
            c.Name = cls + held.Count;
            RegisterClassExW(ref c);
            IntPtr made = CreateWindowExW(ex, c.Name, "Hungerbar menu", style, at.Left, at.Top, at.Width, at.Height, owner, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
            if (made == IntPtr.Zero) throw new InvalidOperationException("Windows did not make the window (" + Marshal.GetLastWin32Error() + ")");
            return made;
        }

        public static void Start() { own = Window("HungerbarWork", Own, 0, 0, new Rect(), MessageOnly); }
        /// <summary>The unseen window that work comes to; it is the first one made, so its class has the same name in every
        /// one of these programs.</summary>
        public static IntPtr Handle { get { return own; } }
        public const string OwnClass = "HungerbarWork1";
        /// <summary>Hears the messages that are neither work nor a timer: the menu's key, and the other sessions' programs
        /// (Key.cs).</summary>
        public static WindowProc Other;

        private static IntPtr Own(IntPtr h, uint m, IntPtr w, IntPtr l)
        {
            if (m == WM_WORK)
            {
                Action a = null;
                lock (work) if (work.Count > 0) a = work.Dequeue();
                if (a != null) a();
                return IntPtr.Zero;
            }
            Action t;
            if (m == WM_TIMER && timers.TryGetValue((long)w, out t)) { t(); return IntPtr.Zero; }
            if (Other != null && (m == 0x312 || m == 0x8002)) return Other(h, m, w, l);
            return DefWindowProcW(h, m, w, l);
        }

        /// <summary>Work for the window thread, done in the order given. From any thread.</summary>
        public static void Post(Action a)
        {
            lock (work) work.Enqueue(a);
            PostMessageW(own, WM_WORK, IntPtr.Zero, IntPtr.Zero);
        }

        /// <summary>Calls f every ms until stopped; the same id again replaces it.</summary>
        public static void Timer(int id, int ms, Action f)
        {
            timers[id] = f;
            SetTimer(own, (IntPtr)id, (uint)Math.Max(10, ms), IntPtr.Zero);
        }
        public static void Stop(int id) { if (timers.Remove(id)) KillTimer(own, (IntPtr)id); }

        public static void Run()
        {
            Msg m;
            while (GetMessageW(out m, IntPtr.Zero, 0, 0) > 0) DispatchMessageW(ref m);
        }
    }
}
