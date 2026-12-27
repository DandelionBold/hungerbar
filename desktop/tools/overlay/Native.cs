// The few Windows calls the menu makes. Of the app's window it asks only where it is, how big, and whether it is shown,
// minimised or in front, and for the menu's key its title (Key.cs); nothing here sends it anything, reads anything else it
// shows, or changes it.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

namespace HungerbarOverlay
{
    [StructLayout(LayoutKind.Sequential)]
    internal struct Rect
    {
        public int Left, Top, Right, Bottom;
        public int Width { get { return Right - Left; } }
        public int Height { get { return Bottom - Top; } }
        public bool Same(Rect o) { return Left == o.Left && Top == o.Top && Right == o.Right && Bottom == o.Bottom; }
    }
    [StructLayout(LayoutKind.Sequential)]
    internal struct Pt { public int X, Y; }

    internal static class Native
    {
        public const int WS_POPUP = unchecked((int)0x80000000), WS_EX_TOOLWINDOW = 0x80, WS_EX_LAYERED = 0x80000;
        public const int GWL_EXSTYLE = -20, GW_OWNER = 4;
        public const uint SWP_NOSIZE = 1, SWP_NOMOVE = 2, SWP_NOZORDER = 4, SWP_NOACTIVATE = 0x10, SWP_SHOWWINDOW = 0x40, SWP_HIDEWINDOW = 0x80, SWP_NOOWNERZORDER = 0x200;
        public const uint EVENT_SYSTEM_FOREGROUND = 3, EVENT_SYSTEM_MINIMIZESTART = 0x16, EVENT_SYSTEM_MINIMIZEEND = 0x17;
        public const uint EVENT_OBJECT_DESTROY = 0x8001, EVENT_OBJECT_SHOW = 0x8002, EVENT_OBJECT_HIDE = 0x8003, EVENT_OBJECT_LOCATIONCHANGE = 0x800B;

        public delegate bool EnumProc(IntPtr h, IntPtr l);
        public delegate void EventProc(IntPtr hook, uint ev, IntPtr h, int obj, int child, uint thread, uint time);

        [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
        [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
        [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
        [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
        [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
        [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, int cmd);
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
        [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int i);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
        [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out Rect r);
        [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref Pt p);
        [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
        [DllImport("user32.dll")] public static extern IntPtr SetWinEventHook(uint from, uint to, IntPtr mod, EventProc p, uint pid, uint thread, uint flags);
        [DllImport("user32.dll")] public static extern bool UnhookWinEvent(IntPtr h);
        [DllImport("user32.dll")] public static extern IntPtr LoadCursor(IntPtr inst, IntPtr id);
        [DllImport("user32.dll")] public static extern IntPtr SetCursor(IntPtr c);
        [DllImport("user32.dll")] public static extern IntPtr SetCapture(IntPtr h);
        [DllImport("user32.dll")] public static extern bool ReleaseCapture();
        [DllImport("user32.dll")] public static extern short GetKeyState(int vk);
        [DllImport("user32.dll")] private static extern bool OpenClipboard(IntPtr h);
        [DllImport("user32.dll")] private static extern bool CloseClipboard();
        [DllImport("user32.dll")] private static extern IntPtr GetClipboardData(uint kind);
        [DllImport("user32.dll")] private static extern bool EmptyClipboard();
        [DllImport("user32.dll")] private static extern IntPtr SetClipboardData(uint kind, IntPtr h);
        [DllImport("kernel32.dll")] private static extern IntPtr GlobalAlloc(uint flags, UIntPtr n);
        [DllImport("kernel32.dll")] private static extern IntPtr GlobalFree(IntPtr h);
        /// <summary>Copies a text, when the person presses Copy to Clipboard.</summary>
        public static bool Copy(string text)
        {
            byte[] b = Encoding.Unicode.GetBytes(text + "\0");
            IntPtr h = GlobalAlloc(2, (UIntPtr)(uint)b.Length), p = h == IntPtr.Zero ? IntPtr.Zero : GlobalLock(h);
            if (p == IntPtr.Zero) return false;
            Marshal.Copy(b, 0, p, b.Length);
            GlobalUnlock(h);
            if (!OpenClipboard(IntPtr.Zero)) { GlobalFree(h); return false; }
            try { EmptyClipboard(); if (SetClipboardData(13, h) != IntPtr.Zero) return true; GlobalFree(h); return false; }
            finally { CloseClipboard(); }
        }
        [DllImport("kernel32.dll")] private static extern IntPtr GlobalLock(IntPtr h);
        [DllImport("kernel32.dll")] private static extern bool GlobalUnlock(IntPtr h);
        /// <summary>The copied text, read only when the person pastes into the menu's text field (Ctrl+V).</summary>
        public static string Clipboard()
        {
            if (!OpenClipboard(IntPtr.Zero)) return null;
            try
            {
                IntPtr h = GetClipboardData(13), p = h == IntPtr.Zero ? IntPtr.Zero : GlobalLock(h);
                if (p == IntPtr.Zero) return null;
                try { return Marshal.PtrToStringUni(p); } finally { GlobalUnlock(h); }
            }
            finally { CloseClipboard(); }
        }
        [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);

        [StructLayout(LayoutKind.Sequential)]
        public struct MonitorInfo { public int Size; public Rect Monitor, Work; public uint Flags; }
        [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr m, ref MonitorInfo i);

        [StructLayout(LayoutKind.Sequential)]
        public struct TrackMouse { public int Size; public uint Flags; public IntPtr Window; public uint Time; }
        [DllImport("user32.dll")] public static extern bool TrackMouseEvent(ref TrackMouse t);

        [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr h, int a, out Rect r, int size);
        [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int size);

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct ProcessEntry
        {
            public int Size; public uint Usage, Pid; public IntPtr Heap; public uint Module, Threads, Parent; public int Priority; public uint Flags;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string Exe;
        }
        [DllImport("kernel32.dll")] private static extern IntPtr CreateToolhelp32Snapshot(uint flags, uint pid);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern bool Process32FirstW(IntPtr s, ref ProcessEntry e);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern bool Process32NextW(IntPtr s, ref ProcessEntry e);
        [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr h);

        /// <summary>Where the menu goes: the window's inside, on the screen, without the edge a maximised window hangs
        /// over the screen's side. False while the window is hidden or minimised.</summary>
        public static bool Inside(IntPtr h, out Rect r)
        {
            r = new Rect();
            if (!IsWindowVisible(h) || IsIconic(h) || !GetClientRect(h, out r)) return false;
            Pt p = new Pt();
            ClientToScreen(h, ref p);
            r.Right = p.X + r.Width; r.Bottom = p.Y + r.Height; r.Left = p.X; r.Top = p.Y;
            Rect f;
            if (DwmGetWindowAttribute(h, 9, out f, 16) == 0 && f.Width > 0) r = Both(r, f);
            if (IsZoomed(h))
            {
                MonitorInfo m = new MonitorInfo();
                m.Size = Marshal.SizeOf(typeof(MonitorInfo));
                if (GetMonitorInfo(MonitorFromWindow(h, 2), ref m)) r = Both(r, m.Work);
            }
            return r.Width > 0 && r.Height > 0;
        }
        private static Rect Both(Rect a, Rect b)
        {
            Rect r = new Rect();
            r.Left = Math.Max(a.Left, b.Left); r.Top = Math.Max(a.Top, b.Top);
            r.Right = Math.Min(a.Right, b.Right); r.Bottom = Math.Min(a.Bottom, b.Bottom);
            return r;
        }

        /// <summary>The app's window: this program was started by the mod inside the app, so the app is one of the
        /// programs above it. Its window in front, else its topmost one that shows; zero when there is none.</summary>
        public static IntPtr AppWindow()
        {
            foreach (uint pid in Above())
            {
                IntPtr h = WindowOf(pid);
                if (h != IntPtr.Zero) return h;
            }
            return IntPtr.Zero;
        }
        private static List<uint> above;
        /// <summary>Is this one of the app's own windows? given: the only one to say yes to, or zero.</summary>
        public static bool IsApp(IntPtr h, IntPtr given)
        {
            if (h == IntPtr.Zero) return false;
            if (given != IntPtr.Zero) return h == given;
            if (above == null) above = Above();
            uint pid;
            GetWindowThreadProcessId(h, out pid);
            return above.Contains(pid) && Kind(h);
        }
        /// <summary>The programs above this one that are Claude's, the nearest first.</summary>
        private static List<uint> Above()
        {
            List<uint> found = new List<uint>();
            Dictionary<uint, ProcessEntry> all = new Dictionary<uint, ProcessEntry>();
            IntPtr snap = CreateToolhelp32Snapshot(2, 0);
            ProcessEntry e = new ProcessEntry();
            e.Size = Marshal.SizeOf(typeof(ProcessEntry));
            for (bool ok = Process32FirstW(snap, ref e); ok; ok = Process32NextW(snap, ref e)) all[e.Pid] = e;
            CloseHandle(snap);
            uint pid = (uint)System.Diagnostics.Process.GetCurrentProcess().Id;
            ProcessEntry at;
            for (int n = 0; n < 12 && all.TryGetValue(pid, out at) && at.Parent != 0 && at.Parent != pid; n++)
            {
                pid = at.Parent;
                if (!all.TryGetValue(pid, out at)) break;
                if (at.Exe.StartsWith("claude", StringComparison.OrdinalIgnoreCase)) found.Add(pid);
            }
            return found;
        }
        private static IntPtr WindowOf(uint pid)
        {
            IntPtr front = GetForegroundWindow(), found = IntPtr.Zero;
            // (EnumWindows goes from the topmost window down)
            EnumWindows(delegate(IntPtr h, IntPtr l)
            {
                uint of;
                GetWindowThreadProcessId(h, out of);
                if (of != pid || !Fits(h)) return true;
                if (found == IntPtr.Zero || h == front) found = h;
                return h != front;
            }, IntPtr.Zero);
            return found;
        }
        private static bool Fits(IntPtr h)
        {
            if (!IsWindowVisible(h) || IsIconic(h) || !Kind(h)) return false;
            int cloaked;
            if (DwmGetWindowAttribute(h, 14, out cloaked, 4) == 0 && cloaked != 0) return false;
            Rect r;
            return GetClientRect(h, out r) && r.Width >= 320 && r.Height >= 240;
        }
        /// <summary>A window of its own, of the kind the app's are.</summary>
        private static bool Kind(IntPtr h)
        {
            if (GetWindow(h, GW_OWNER) != IntPtr.Zero) return false;
            if ((GetWindowLong(h, GWL_EXSTYLE) & WS_EX_TOOLWINDOW) != 0) return false;
            StringBuilder c = new StringBuilder(64);
            GetClassName(h, c, 64);
#if OVERLAY_TEST
            return c.ToString().StartsWith("WindowsForms", StringComparison.Ordinal); // (the tests' stand-in)
#else
            return c.ToString().StartsWith("Chrome_WidgetWin", StringComparison.Ordinal);
#endif
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct Accent { public int State, Flags, Colour, Animation; }
        [StructLayout(LayoutKind.Sequential)]
        private struct CompositionData { public int Attribute; public IntPtr Data; public int Size; }
        [DllImport("user32.dll")] private static extern int SetWindowCompositionAttribute(IntPtr h, ref CompositionData d);
        /// <summary>Asks Windows 10 to soften what is behind this window, or to stop (Windows does it; nothing is read
        /// here). False where it is not known to work: the menu then draws its older, darker background.</summary>
        public static bool Soften(IntPtr h, bool on)
        {
            try
            {
                OperatingSystem os = Environment.OSVersion;
                if (os.Version.Major != 10 || os.Version.Build < 17134 || os.Version.Build >= 22000) return false;
                Accent a = new Accent();
                a.State = on ? 3 : 0;
                IntPtr p = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(Accent)));
                try
                {
                    Marshal.StructureToPtr(a, p, false);
                    CompositionData d = new CompositionData();
                    d.Attribute = 19; d.Data = p; d.Size = Marshal.SizeOf(typeof(Accent));
                    return SetWindowCompositionAttribute(h, ref d) != 0 && on;
                }
                finally { Marshal.FreeHGlobal(p); }
            }
            catch (Exception) { return false; }
        }

        [DllImport("user32.dll")] private static extern int GetDpiForWindow(IntPtr h);
        /// <summary>How big Windows makes things on this window's screen: 96 is 100%.</summary>
        public static int Dpi(IntPtr h)
        {
            try { int d = GetDpiForWindow(h); return d >= 96 && d <= 768 ? d : 96; }
            catch (EntryPointNotFoundException) { return 96; } // (a Windows from before 2016)
        }
    }
}
