// The window over the app: see-through, without a frame, owned by the app's window (so it is above that window only, and
// goes away and minimises with it), not in the taskbar and not in Alt+Tab. It covers the inside of the app's window and
// follows it, shows the menu's small picture enlarged by a whole number, and hands the pointer and the keys to the menu.
// It exists only while a menu is open.
using System;
using System.Runtime.InteropServices;

namespace HungerbarOverlay
{
    internal sealed class Board : IDisposable
    {
        private const int Beat = 1, Once = 2; // the loop's timers: something moves; something is due

        [StructLayout(LayoutKind.Sequential, Pack = 1)]
        private struct Blend { public byte Op, Flags, Alpha, Format; }
        [StructLayout(LayoutKind.Sequential)]
        private struct Layer { public int Size; public IntPtr To, At, Extent, From, Origin; public int Key; public IntPtr Blend; public int Flags; public IntPtr Dirty; }
        [StructLayout(LayoutKind.Sequential)]
        private struct Bits { public int Size, W, H; public short Planes, Count; public int Compression, Image, X, Y, Used, Important; }
        [DllImport("user32.dll")] private static extern bool UpdateLayeredWindowIndirect(IntPtr h, ref Layer l);
        [DllImport("gdi32.dll")] private static extern IntPtr CreateCompatibleDC(IntPtr d);
        [DllImport("gdi32.dll")] private static extern bool DeleteDC(IntPtr d);
        [DllImport("gdi32.dll")] private static extern IntPtr CreateDIBSection(IntPtr d, ref Bits b, int use, out IntPtr bits, IntPtr section, int offset);
        [DllImport("gdi32.dll")] private static extern IntPtr SelectObject(IntPtr d, IntPtr o);
        [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr o);

        private readonly IntPtr target;
        private readonly Menu menu;
        private readonly Action<string> gone;
        private readonly bool quiet;
        private readonly Native.EventProc onEvent;
        private readonly IntPtr[] hooks = new IntPtr[3];
        private readonly IntPtr[] cursors = new IntPtr[5];
        private IntPtr window, dc, bitmap, bits, old;
        private int bw, bh;             // the enlarged picture's size
        private int[] line = new int[0];
        private Canvas canvas, frame;  // the page; the page with the snow on it
        private uint[] shown;
        private Rect at;
        private int scale;
        private bool asked, tracking, visible;
        public int Painted;
        /// <summary>The person works in this window: only then does the snow fall.</summary>
        public bool Awake = true;
#if OVERLAY_TEST
        /// <summary>As if another app were in front.</summary>
        public bool Away;
        public void Look() { Watch(); }
#endif

        /// <summary>How many screen pixels a game pixel is: 2, as the bar in the chat, and more on a screen Windows makes
        /// bigger (dpi: 96 is 100%); fewer in a window with no room for it. The game's own menu is as big as the game's
        /// Auto makes it: the largest whole number that leaves at least 320 by 240.</summary>
        public static int ScaleFor(int w, int h, int dpi, bool game)
        {
#if OVERLAY_TEST
            int set; // (bigger pictures, for the videos)
            if (int.TryParse(Environment.GetEnvironmentVariable("HB_SCALE"), out set)) return set;
#endif
            if (game) { int g = 1; while (w / (g + 1) >= 320 && h / (g + 1) >= 240) g++; return g; }
            int s = Math.Max(2, (dpi * 2 + 40) / 96);
            while (s > 1 && (w / s < 320 || h / s < 220)) s--;
            return s;
        }

        /// <param name="quiet">The window does not take the keys (for a test beside somebody's work).</param>
        public Board(IntPtr target, Menu menu, bool quiet, Action<string> gone)
        {
            this.target = target; this.menu = menu; this.gone = gone; this.quiet = quiet;
            if (!Native.Inside(target, out at)) throw new InvalidOperationException("the app's window is not shown");
            if (at.Width < 320 || at.Height < 240) throw new InvalidOperationException("the app's window is too small");
            int[] ids = { 32512, 32649, 32648, 32644, 32645 };
            for (int i = 0; i < ids.Length; i++) cursors[i] = Native.LoadCursor(IntPtr.Zero, (IntPtr)ids[i]);
            window = Loop.Window("HungerbarMenu", Proc, Native.WS_EX_LAYERED | Native.WS_EX_TOOLWINDOW, Native.WS_POPUP, at, target);

            menu.Blurred = menu.Game && Native.Soften(window, true);

            // only this one window's thread is listened to
            uint pid, thread = Native.GetWindowThreadProcessId(target, out pid);
            onEvent = OnEvent;
            hooks[0] = Native.SetWinEventHook(Native.EVENT_SYSTEM_FOREGROUND, Native.EVENT_SYSTEM_FOREGROUND, IntPtr.Zero, onEvent, pid, thread, 0);
            hooks[1] = Native.SetWinEventHook(Native.EVENT_SYSTEM_MINIMIZESTART, Native.EVENT_SYSTEM_MINIMIZEEND, IntPtr.Zero, onEvent, pid, thread, 0);
            hooks[2] = Native.SetWinEventHook(Native.EVENT_OBJECT_DESTROY, Native.EVENT_OBJECT_LOCATIONCHANGE, IntPtr.Zero, onEvent, pid, thread, 0);
            Fit();
        }

        public void Show()
        {
            Paint();
            Native.SetWindowPos(window, IntPtr.Zero, 0, 0, 0, 0, Native.SWP_SHOWWINDOW | Native.SWP_NOSIZE | Native.SWP_NOMOVE | Native.SWP_NOOWNERZORDER | (quiet ? Native.SWP_NOACTIVATE : 0));
            visible = true;
            Front();
            if (menu.Snows) { menu.SnowDirty = true; Paint(); } // (it falls from now on)
        }
        /// <summary>Another window came to the front, or this one did. (With the app's own window in front the menu is what is
        /// seen, so it goes on.)</summary>
        private void Watch()
        {
            if (window == IntPtr.Zero || quiet) return;
            IntPtr f = Native.GetForegroundWindow();
#if OVERLAY_TEST
            if (Away) f = new IntPtr(1);
#endif
            bool now = f == IntPtr.Zero || f == window || f == target;
            if (now == Awake) return;
            Awake = now;
            if (now) { menu.SnowDirty = true; Paint(); }
        }

        /// <summary>The keys go to the menu (Esc closes it) while the app is what the person works in; with another app in
        /// front nothing is taken from it.</summary>
        private void Front()
        {
            // (Windows may refuse; then the first click on the menu gives it the keys. Nothing stronger is tried: this
            // program does nothing to the app's window or its input)
            if (!quiet && Native.GetForegroundWindow() == target) Native.SetForegroundWindow(window);
        }
        public bool HasKeys { get { return Native.GetForegroundWindow() == window; } }

        // ---------- following the app's window ----------
        private void OnEvent(IntPtr hook, uint ev, IntPtr h, int obj, int child, uint thread, uint time)
        {
            if (h != target || obj != 0 || window == IntPtr.Zero) return;
            try
            {
                if (ev == Native.EVENT_OBJECT_DESTROY) { gone("window"); return; }
                // the app's window came to the front with the menu open: the menu is before it, so the keys are the menu's
                if (ev == Native.EVENT_SYSTEM_FOREGROUND) { if (visible) { Front(); Watch(); } return; }
                if (ev == Native.EVENT_OBJECT_LOCATIONCHANGE || ev == Native.EVENT_OBJECT_SHOW || ev == Native.EVENT_OBJECT_HIDE || ev == Native.EVENT_SYSTEM_MINIMIZESTART || ev == Native.EVENT_SYSTEM_MINIMIZEEND) Follow();
            }
            catch (Exception e) { Loop.OnError(e); }
        }

        private void Follow()
        {
            Rect r;
            if (!Native.Inside(target, out r))
            {
                // (Windows hides an owned window with a minimised owner by itself; with a hidden one it does not)
                if (visible && !Native.IsIconic(target)) { visible = false; Native.SetWindowPos(window, IntPtr.Zero, 0, 0, 0, 0, Native.SWP_NOSIZE | Native.SWP_NOMOVE | Native.SWP_HIDEWINDOW | Native.SWP_NOZORDER | Native.SWP_NOACTIVATE); }
                return;
            }
            if (visible && r.Same(at)) return;
            if (r.Width < 320 || r.Height < 240) { gone("small"); return; }
            bool sized = r.Width != at.Width || r.Height != at.Height;
            at = r;
            if (sized) { Fit(); Paint(); }
            Native.SetWindowPos(window, IntPtr.Zero, at.Left, at.Top, 0, 0, Native.SWP_NOSIZE | Native.SWP_NOZORDER | Native.SWP_NOACTIVATE | Native.SWP_NOOWNERZORDER | Native.SWP_SHOWWINDOW);
            visible = true;
        }

        /// <summary>The menu took its other look: another size, and what is behind it soft or clear.</summary>
        public void Restyle()
        {
            menu.Blurred = Native.Soften(window, menu.Game);
            Fit();
            Paint();
        }

        // ---------- the picture ----------
        private void Fit()
        {
            scale = ScaleFor(at.Width, at.Height, Native.Dpi(target), menu.Game);
            int w = (at.Width + scale - 1) / scale, h = (at.Height + scale - 1) / scale;
            canvas = new Canvas(w, h);
            frame = null;
            menu.Grain = scale;
            shown = new uint[w * h];
            menu.Resize(w, h);
            menu.Dirty = true;
            Free();
            Bits b = new Bits();
            b.Size = 40; b.W = bw = at.Width; b.H = -(bh = at.Height); b.Planes = 1; b.Count = 32;
            dc = CreateCompatibleDC(IntPtr.Zero);
            bitmap = CreateDIBSection(IntPtr.Zero, ref b, 0, out bits, IntPtr.Zero, 0);
            if (dc == IntPtr.Zero || bitmap == IntPtr.Zero) throw new InvalidOperationException("Windows gave no picture to draw in");
            old = SelectObject(dc, bitmap);
            if (line.Length < bw) line = new int[bw];
        }
        private void Free()
        {
            if (dc != IntPtr.Zero) { SelectObject(dc, old); DeleteDC(dc); dc = IntPtr.Zero; }
            if (bitmap != IntPtr.Zero) { DeleteObject(bitmap); bitmap = IntPtr.Zero; }
        }

        /// <summary>Draws the menu when something changed, and hands Windows only the part that did.</summary>
        public void Paint()
        {
            if (window == IntPtr.Zero) return;
            if (menu.Snows) PaintSnow();
            else if (menu.Dirty)
            {
                menu.Draw(canvas);
                int w = canvas.W, h = canvas.H, x0 = w, x1 = -1, y0 = -1, y1 = -1;
                uint[] now = canvas.Px, was = shown;
                for (int y = 0; y < h; y++)
                {
                    int row = y * w, a = 0, z = w - 1;
                    while (a < w && now[row + a] == was[row + a]) a++;
                    if (a == w) continue;
                    while (now[row + z] == was[row + z]) z--;
                    if (y0 < 0) y0 = y;
                    y1 = y;
                    if (a < x0) x0 = a;
                    if (z > x1) x1 = z;
                }
                if (y1 >= 0)
                {
                    Enlarge(x0, y0, x1 + 1, y1 + 1);
                    Array.Copy(now, was, was.Length);
                    Painted++;
                }
            }
            int step = Awake && visible ? menu.SnowStep : 0;
            if (menu.Moving) Loop.Timer(Beat, menu.Rolling ? 15 : step > 0 ? 50 : 33, Again);
            else if (step > 0) Loop.Timer(Beat, step, delegate { Watch(); menu.SnowDirty = true; Paint(); });
            else Loop.Stop(Beat);
            int tip = menu.TipDue, toast = menu.ToastDue, turn = menu.TurnDue, due = tip < 0 ? toast : toast < 0 ? tip : Math.Min(tip, toast);
            if (turn > 0 && Awake && visible) due = due < 0 ? turn : Math.Min(due, turn);
            if (due > 0 && !menu.Moving) Loop.Timer(Once, due + 5, delegate { Loop.Stop(Once); Again(); });
            else Loop.Stop(Once);
        }
        private void Again() { menu.Dirty = true; Paint(); }

        /// <summary>The menu with its snow: the page is drawn again only when it changed, and only the pixels that are not as
        /// they were are written.</summary>
        private void PaintSnow()
        {
            if (!menu.Dirty && !menu.SnowDirty) return;
            if (menu.Dirty) menu.Draw(canvas);
            if (frame == null) frame = new Canvas(canvas.W, canvas.H);
            menu.DrawSnow(canvas, frame, Awake && visible);
            int w = canvas.W, h = canvas.H, x0 = w, x1 = -1, y0 = -1, y1 = -1;
            uint[] now = frame.Px, was = shown;
            for (int y = 0; y < h; y++)
            {
                int row = y * w, top = y * scale, end = Math.Min(bh, top + scale);
                for (int x = 0; x < w; x++)
                {
                    if (now[row + x] == was[row + x]) continue;
                    int from = x;
                    while (x < w && now[row + x] != was[row + x]) { was[row + x] = now[row + x]; x++; }
                    int left = from * scale, n = Math.Min(bw, x * scale) - left;
                    for (int i = 0, k = 0, s = row + from; i < n; i++) { line[i] = unchecked((int)now[s]); if (++k == scale) { k = 0; s++; } }
                    for (int j = top; j < end; j++) Marshal.Copy(line, 0, bits + (j * bw + left) * 4, n);
                    if (from < x0) x0 = from;
                    if (x - 1 > x1) x1 = x - 1;
                    if (y0 < 0) y0 = y;
                    y1 = y;
                }
            }
            if (y1 < 0) return;
            Give(x0 * scale, y0 * scale, Math.Min(bw, (x1 + 1) * scale), Math.Min(bh, (y1 + 1) * scale));
            Painted++;
        }

        /// <summary>The part of the small picture from (x0, y0) up to (x1, y1), enlarged and shown.</summary>
        private void Enlarge(int x0, int y0, int x1, int y1)
        {
            int left = x0 * scale, right = Math.Min(bw, x1 * scale), top = y0 * scale, bottom = Math.Min(bh, y1 * scale), n = right - left;
            for (int y = y0; y < y1; y++)
            {
                int from = y * canvas.W;
                for (int i = 0, x = x0, k = 0; i < n; i++)
                {
                    line[i] = unchecked((int)canvas.Px[from + x]);
                    if (++k == scale) { k = 0; x++; }
                }
                int end = Math.Min(bh, (y + 1) * scale);
                for (int j = y * scale; j < end; j++) Marshal.Copy(line, 0, bits + (j * bw + left) * 4, n);
            }
            Give(left, top, right, bottom);
        }
        /// <summary>This part of the picture is handed to Windows.</summary>
        private void Give(int left, int top, int right, int bottom)
        {
            Pt[] p = new Pt[3];
            p[0].X = at.Left; p[0].Y = at.Top; p[1].X = bw; p[1].Y = bh;
            Blend b = new Blend();
            b.Alpha = 255; b.Format = 1;
            Rect dirty = new Rect();
            dirty.Left = left; dirty.Top = top; dirty.Right = right; dirty.Bottom = bottom;
            GCHandle hp = GCHandle.Alloc(p, GCHandleType.Pinned), hb = GCHandle.Alloc(b, GCHandleType.Pinned), hd = GCHandle.Alloc(dirty, GCHandleType.Pinned);
            try
            {
                Layer l = new Layer();
                l.Size = Marshal.SizeOf(typeof(Layer));
                l.At = hp.AddrOfPinnedObject();
                l.Extent = l.At + 8; l.Origin = l.At + 16;
                l.From = dc;
                l.Blend = hb.AddrOfPinnedObject();
                l.Flags = 2;
                l.Dirty = hd.AddrOfPinnedObject();
                if (!UpdateLayeredWindowIndirect(window, ref l)) throw new InvalidOperationException("Windows did not take the picture");
            }
            finally { hp.Free(); hb.Free(); hd.Free(); }
        }

        /// <summary>One drawing for all that came in since the last.</summary>
        public void Soon()
        {
            if (asked || !menu.Dirty && !menu.SnowDirty) return;
            asked = true;
            Loop.Post(delegate { asked = false; Paint(); });
        }

        // ---------- the pointer and the keys ----------
        private static int Low(IntPtr l) { return (short)((long)l & 0xFFFF); }
        private static int High(IntPtr l) { return (short)((long)l >> 16 & 0xFFFF); }

        /// <summary>The key that opened the menu closes it, at a new press (still held down from the first, it does
        /// nothing).</summary>
        private void Pressed(IntPtr l) { if (((long)l >> 30 & 1) == 0) Loop.Post(delegate { gone("key"); }); }

        private IntPtr Proc(IntPtr h, uint msg, IntPtr w, IntPtr l)
        {
            double x = scale < 1 ? 0 : (double)Low(l) / scale, y = scale < 1 ? 0 : (double)High(l) / scale;
            switch (msg)
            {
                case 0x200: // the pointer moved
                    if (!tracking)
                    {
                        Native.TrackMouse t = new Native.TrackMouse();
                        t.Size = Marshal.SizeOf(typeof(Native.TrackMouse));
                        t.Flags = 2; t.Window = h;
                        tracking = Native.TrackMouseEvent(ref t);
                    }
                    menu.MouseMove(x, y);
                    break;
                case 0x2A3: // the pointer left
                    tracking = false;
#if OVERLAY_TEST
                    return IntPtr.Zero; // (the tests' own desktop has no pointer: Windows says at once that it left)
#else
                    menu.MouseGone();
                    break;
#endif
                case 0x201: case 0x203: // the left button went down (a second quick press is a press too)
                    Native.SetCapture(h);
                    menu.MouseDown(x, y, ((long)w & 4) != 0);
                    break;
                case 0x204: case 0x206: Native.SetCapture(h); menu.MouseRight(x, y); break;
                case 0x207: menu.MousePick(x, y); break; // the wheel, pressed
                case 0x202: case 0x205: Native.ReleaseCapture(); menu.MouseUp(); break;
                case 0x215: menu.MouseUp(); break; // the capture was taken away
                case 0x6: // another window was chosen, or this one (Windows' own answer still follows)
                    Loop.Post(Watch);
                    return Loop.DefWindowProcW(h, msg, w, l);
                case 0x20A: menu.Wheel(High(w) / 120.0); break;
                case 0x105: // a key let go: Alt alone, let go after the menu's key, would send Windows looking for a menu bar
                    return (int)w == 0x12 ? IntPtr.Zero : Loop.DefWindowProcW(h, msg, w, l);
                case 0x104: // a key with Alt: only the menu's own key is taken here (Alt+F4 and the rest are Windows')
                    if ((int)w == 0x12) return IntPtr.Zero;
                    if (!Key.Is((int)w, true)) return Loop.DefWindowProcW(h, msg, w, l);
                    Pressed(l);
                    return IntPtr.Zero;
                case 0x100: // a key
                    if (Key.Is((int)w, false)) { Pressed(l); return IntPtr.Zero; }
                    if (!menu.Key((int)w, Native.GetKeyState(0x10) < 0, Native.GetKeyState(0x11) < 0)) return Loop.DefWindowProcW(h, msg, w, l);
                    break;
                case 0x20: // which pointer to show
                    if (Low(l) != 1) return Loop.DefWindowProcW(h, msg, w, l);
                    Native.SetCursor(cursors[(int)menu.Shape]);
                    return (IntPtr)1;
                case 0x2E0: // another screen's scaling: the menu's size is the app window's, in screen pixels
                    Loop.Post(delegate { if (window != IntPtr.Zero) Follow(); });
                    return IntPtr.Zero;
                case 0x10: Loop.Post(delegate { gone("closed"); }); return IntPtr.Zero; // closed from outside (Alt+F4)
                case 0x2: // Windows took it away with the app's window
                    if (window != IntPtr.Zero) { window = IntPtr.Zero; Loop.Post(delegate { gone("window"); }); }
                    return IntPtr.Zero;
                default: return Loop.DefWindowProcW(h, msg, w, l);
            }
            Soon();
            return IntPtr.Zero;
        }

        public void Dispose()
        {
            Loop.Stop(Beat); Loop.Stop(Once);
            foreach (IntPtr k in hooks) if (k != IntPtr.Zero) Native.UnhookWinEvent(k);
            IntPtr w = window;
            window = IntPtr.Zero;
            if (w != IntPtr.Zero) Loop.DestroyWindow(w);
            Free();
        }

#if OVERLAY_TEST
        public IntPtr Handle { get { return window; } }
        public int Scale { get { return scale; } }
        public string Where() { return at.Left + "," + at.Top + "," + at.Width + "," + at.Height + "|" + scale + "|" + Painted + "|" + visible; }
        /// <summary>The very picture Windows was given, over a plain colour, into a file.</summary>
        public void Shot(string path, uint under)
        {
            int[] all = new int[bw * bh];
            Marshal.Copy(bits, all, 0, all.Length);
            for (int i = 0; i < all.Length; i++)
            {
                uint c = unchecked((uint)all[i]), k = 255 - (c >> 24);
                all[i] = unchecked((int)(0xFF000000 | ((c >> 16 & 255) + (under >> 16 & 255) * k / 255) << 16 | ((c >> 8 & 255) + (under >> 8 & 255) * k / 255) << 8 | ((c & 255) + (under & 255) * k / 255)));
            }
            GCHandle g = GCHandle.Alloc(all, GCHandleType.Pinned);
            using (System.Drawing.Bitmap b = new System.Drawing.Bitmap(bw, bh, bw * 4, System.Drawing.Imaging.PixelFormat.Format32bppRgb, g.AddrOfPinnedObject())) b.Save(path, System.Drawing.Imaging.ImageFormat.Png);
            g.Free();
        }
#endif
    }
}
