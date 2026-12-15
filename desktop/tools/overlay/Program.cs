// Hungerbar's menu over the app's window. The mod starts this program and talks to it over its input and output, one
// JSON object a line; there is no other way in or out. When the input ends, the program ends.
//
// In:   look      the pictures and letters to draw with
//       more      more pictures and letters, for a page that needs them
//       section   one page of the menu: its rows, their words and what each is now
//       game      where each of those rows is in the game's own look
//       style     which look the menu has: the game's, or the list at the side
//       snow      whether it snows in the menu (the holidays), and whether it may move
//       last      the last change in words, and whether it can be undone
//       open      show the menu at a page, at this side
//       toast     a line in the corner
//       close     take the menu away
//       key       the key that opens the menu (none: empty), what this session is called, and whether the person is in it
// Out:  hello     the program runs
//       shown     the menu is on the screen
//       set       a row was given a value; slide: a slider moved a step; act: a button was pressed; undo
//       house     a stroke on the house ended: its rows as they are now
//       link      a page on the web was opened in the person's browser
//       go        the person went to another page; side: they moved the panel to the other side
//       closed    the menu went away, and why
//       fail      it could not be shown, and why (the mod then uses its panes)
//       key       the menu's key was pressed; taken: another program has that key; free: it has no longer
//       on        the session in front, by the name in Claude's window, and whether it is this one
//       spare     another session's program has the key: this one ends
//       name      what this session is called, read there when the mod could not say
using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Runtime.Versioning;
using System.Text;
using System.Threading;

[assembly: AssemblyTitle("Hungerbar menu")]
[assembly: AssemblyProduct("Hungerbar")]
[assembly: AssemblyDescription("The game menu Hungerbar shows over the app's window")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: TargetFramework(".NETFramework,Version=v4.8", FrameworkDisplayName = ".NET Framework 4.8")]

namespace HungerbarOverlay
{
    internal static class Program
    {
        private static Stream output;
        private static Menu menu;
        private static Board board;
        private static IntPtr given = IntPtr.Zero;
        private static bool quiet;
        private const int Rested = 3; // the loop's timer that ends a program nobody opens a menu in
        private const int RestMs = 600000;
        private static long started;
        private static volatile bool open;
        private static int answered, asked;
        private static readonly AutoResetEvent opened = new AutoResetEvent(false);

        [STAThread]
        private static int Main(string[] args)
        {
            started = Menu.Now;
            output = Console.OpenStandardOutput();
            for (int i = 0; i < args.Length; i++)
            {
                long h;
                if (args[i] == "--hwnd" && i + 1 < args.Length && long.TryParse(args[++i], out h)) given = (IntPtr)h;
                if (args[i] == "--quiet") quiet = true;
            }
            Tell(Json.Line("t", "hello", "v", 1));
            try
            {
                Loop.OnError = Fail;
                Loop.Start();
                menu = new Menu(Tell, Close);
                Key.Start(given, delegate { return board != null; }, Tell);
                Rest();
                Thread read = new Thread(Read);
                read.IsBackground = true;
                read.Start();
                Thread guard = new Thread(Guard);
                guard.IsBackground = true;
                guard.Start();
                Loop.Run();
                return 0;
            }
            catch (Exception e)
            {
                Tell(Json.Line("t", "fail", "why", Short(e)));
                return 1;
            }
        }

        private static void Tell(string line)
        {
            byte[] b = Encoding.UTF8.GetBytes(line + "\n");
            try { lock (output) { output.Write(b, 0, b.Length); output.Flush(); } }
            catch (IOException) { Environment.Exit(0); }
        }
        private static string Short(Exception e) { string m = e.GetType().Name + ": " + e.Message; return m.Length > 200 ? m.Substring(0, 200) : m; }
        /// <summary>The menu could not be drawn: it goes away, says so, and the program ends.</summary>
        private static void Fail(Exception e)
        {
            Tell(Json.Line("t", "fail", "why", Short(e)));
            Environment.Exit(1);
        }

        private static void Read()
        {
            try
            {
                using (StreamReader r = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false), false, 65536))
                {
                    string line;
                    while ((line = r.ReadLine()) != null)
                    {
                        if (line.Length == 0) continue;
                        object o = Json.Parse(line);
                        // (what takes long to read is read here, off the window's thread)
                        string t = Json.Str(o, "t");
                        object made = t == "look" || t == "more" ? (object)Look.From(o) : t == "section" ? Section.From(o) : t == "game" ? (object)GamePage.All(o) : null;
                        Loop.Post(delegate { Take(t, o, made); });
                    }
                }
            }
            catch (FormatException e) { Tell(Json.Line("t", "fail", "why", Short(e))); }
            catch (IOException) { }
            Environment.Exit(0);
        }

        /// <summary>A window owned by the app's shares its input with it, so a menu that hangs would hold the app's
        /// clicks. While one is open, a menu that has not answered for 3 seconds ends the program.</summary>
        private static void Guard()
        {
            while (true)
            {
                if (!open) { opened.WaitOne(); answered = asked = 0; }
                asked++;
                int n = asked;
                Loop.Post(delegate { answered = n; });
                Thread.Sleep(1000);
                if (open && asked - answered >= 3) Environment.Exit(2);
            }
        }

        private static void Take(string t, object o, object made)
        {
            switch (t)
            {
                case "look": menu.SetLook((Look)made); break;
                case "more": menu.AddLook((Look)made); break;
                case "section": menu.SetSection((Section)made); break;
                case "game": menu.SetGame((System.Collections.Generic.List<GamePage>)made); break;
                case "style":
                {
                    bool was = menu.Game;
                    menu.SetStyle(Json.Flag(o, "game"));
                    if (board != null && was != menu.Game) board.Restyle();
                    break;
                }
                case "snow": menu.SetSnow(Json.Flag(o, "on"), Json.Flag(o, "live"), Json.Flag(o, "anyway"), Json.Flag(o, "slow")); break;
                case "last": menu.SetLast(Json.Str(o, "text"), Json.Flag(o, "undo")); break;
                case "open": Open(o); break;
                case "toast": menu.Toast(Json.Str(o, "title") ?? "", Json.Str(o, "text")); break;
                case "close": Close("mod"); break;
                case "key":
                    Key.Set(Json.Str(o, "key"), Json.Str(o, "name"), Json.Str(o, "seen"), Json.Flag(o, "here"));
                    if (Key.On) Loop.Stop(Rested); else if (board == null) Rest();
                    break;
#if OVERLAY_TEST
                default: Test(t, o); break;
#endif
            }
            if (board != null) board.Soon();
        }

        private static void Open(object o)
        {
            long t0 = Menu.Now;
            string id = Json.Str(o, "page") ?? "";
            menu.Name = Json.Str(o, "name") ?? menu.Name;
            menu.Right = Json.Flag(o, "right");
            if (!menu.Open(id)) { Tell(Json.Line("t", "fail", "why", "no page " + id)); return; }
            if (board != null) return;
            IntPtr target = given != IntPtr.Zero ? given : Native.AppWindow();
            if (target == IntPtr.Zero) { menu.Forget(); Tell(Json.Line("t", "fail", "why", "the app's window was not found")); return; }
            try { board = new Board(target, menu, quiet, Close); board.Show(); }
            catch (Exception e)
            {
                if (board != null) { board.Dispose(); board = null; }
                menu.Forget();
                Tell(Json.Line("t", "fail", "why", Short(e)));
                return;
            }
            Loop.Stop(Rested);
            open = true;
            opened.Set();
            // (opened by the person, so this window shows this session; the open menu gets its keys itself)
            Key.Learn(target);
            Key.Look(false);
            Tell(Json.Line("t", "shown", "ms", Menu.Now - t0, "sinceStart", Menu.Now - started, "keys", board.HasKeys));
        }

        private static void Close(string why)
        {
            Board b = board;
            if (b == null) return;
            board = null;
            open = false;
            menu.Forget();
            b.Dispose();
            Tell(Json.Line("t", "closed", "why", why));
            // the app's window is gone: so is this program
            if (why == "window") Environment.Exit(0);
            // kept ready for the next time: for as long as it waits for the key, else gone by itself after a rest
            if (Key.On) Key.Closed(); else Rest();
        }
        private static void Rest() { Loop.Timer(Rested, RestMs, delegate { Environment.Exit(0); }); }

#if OVERLAY_TEST
        private static void Test(string t, object o)
        {
            switch (t)
            {
                case "keys": Tell(Json.Line("t", "keys", "state", Key.State())); return;
                case "press": Key.Press(); return;
                case "front": Key.Put((IntPtr)(Json.Flag(o, "away") ? 1 : (long)given)); return;
            }
            if (board == null) { Tell(Json.Line("t", t, "state", "closed")); return; }
            // (id: x and y count from that place's top left corner)
            string[] of = (Json.Str(o, "id") == null ? "0,0" : menu.Where(Json.Str(o, "id"))).Split(',');
            int x = (int)((Json.Num(o, "x", 0) + (of.Length > 1 ? int.Parse(of[0]) : 0)) * board.Scale), y = (int)((Json.Num(o, "y", 0) + (of.Length > 1 ? int.Parse(of[1]) : 0)) * board.Scale);
            IntPtr at = (IntPtr)((y & 0xFFFF) << 16 | x & 0xFFFF);
            switch (t)
            {
                // the window's own messages, sent to this program's own window: what Windows itself would send it
                case "move": Post(0x200, IntPtr.Zero, at); break;
                case "down": Post(0x201, (IntPtr)1, at); break;
                case "up": Post(0x202, IntPtr.Zero, at); break;
                case "rdown": Post(0x204, (IntPtr)2, at); break;
                case "rup": Post(0x205, IntPtr.Zero, at); break;
                case "mdown": Post(0x207, IntPtr.Zero, at); break;
                case "wheel": Post(0x20A, (IntPtr)(Json.Int(o, "by", -120) << 16), at); break;
                case "vk": Post(Json.Flag(o, "alt") ? 0x104u : 0x100u, (IntPtr)Json.Int(o, "vk", 0), (IntPtr)(Json.Flag(o, "again") ? 1 << 30 : 0)); break;
                case "shot": board.Paint(); board.Shot(Json.Str(o, "path"), (uint)Json.Num(o, "under", 0)); Tell(Json.Line("t", "shot")); break;
                case "state": Tell(Json.Line("t", "state", "state", menu.State(), "board", board.Where(), "button", menu.Where(Json.Str(o, "id")))); break;
                case "hwnd": Tell(Json.Line("t", "hwnd", "hwnd", (long)board.Handle)); break;
                case "click":
                {
                    // the middle of a place by its name, pressed and let go
                    string[] p = menu.Where(Json.Str(o, "id")).Split(',');
                    if (p.Length < 4) { Tell(Json.Line("t", "click", "none", Json.Str(o, "id"))); break; }
                    double f = Json.Num(o, "f", 0.5);
                    int cx = (int)((int.Parse(p[0]) + int.Parse(p[2]) * f) * board.Scale), cy = (int)((int.Parse(p[1]) + int.Parse(p[3]) / 2.0) * board.Scale);
                    IntPtr c = (IntPtr)((cy & 0xFFFF) << 16 | cx & 0xFFFF);
                    Post(0x200, IntPtr.Zero, c);
                    if (!Json.Flag(o, "over")) { Post(0x201, (IntPtr)1, c); Post(0x202, IntPtr.Zero, c); }
                    break;
                }
                case "lying": Tell(Json.Line("t", "lying", "state", menu.SnowState())); break;
                case "skip": menu.Skip(Json.Int(o, "ms", 1000)); break;
                case "put": menu.Put(Json.Int(o, "size", 16), Json.Num(o, "x", 0), Json.Num(o, "y", 0)); break;
                case "unhurt": menu.Unhurt = Json.Flag(o, "on"); break;
                case "away": board.Away = Json.Flag(o, "on"); if (!board.Away) board.Look(); break;
                case "all": Tell(Json.Line("t", "all", "all", menu.All())); break;
                case "hang": Thread.Sleep(Json.Int(o, "ms", 0)); break;
            }
        }
        private static void Post(uint m, IntPtr w, IntPtr l) { Loop.PostMessageW(board.Handle, m, w, l); }
#endif
    }
}
