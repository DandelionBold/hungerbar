// The menu itself: one panel at a side of the app's window, so the chat and the world beside it are seen changing while a
// person presses. Its pages are down the side, a search box finds any row by plain words, every choice is a button of its
// own, and the last change can be undone. It knows no option: a press is told to the mod, and the mod answers with the
// pages as they are then. Until that answer the row shows what was pressed, so a press shows at once.
// The parts are the game's own (its stone buttons, its slider, its text field, its tooltip, its letters).
using System;
using System.Collections.Generic;

namespace HungerbarOverlay
{
    internal sealed class Card { public string Id, Name, Say, Pic, Go; public bool Shut, On, Off; }

    internal sealed class Row
    {
        public string Kind, Id, Name, Say, Why, Button, Ask, Also, Pic, Text, Design, Url, Mark;
        public List<RollLine> Roll = new List<RollLine>();
        public string[] Values = new string[0];
        public int At, Def = -1, On, Off, Of, Tab = -1; // Tab: the only tab of its page it shows on
        public bool Shut, Head, Held, Wait, Still, Anyway; // Wait: not for pressing just now
        public List<Slot> Slots, Hot;
        public Dictionary<string, string> Tiles = new Dictionary<string, string>();
        public List<int> Cannot = new List<int>();
        public List<Card> Cards = new List<Card>();

        public static Row From(object o)
        {
            Row r = new Row();
            r.Kind = Json.Str(o, "k") ?? "head";
            r.Id = Json.Str(o, "id") ?? "";
            r.Name = Json.Str(o, "name") ?? "";
            r.Say = Json.Str(o, "say");
            r.Why = Json.Str(o, "why");
            r.Button = Json.Str(o, "button") ?? "";
            r.Ask = Json.Str(o, "ask");
            r.Also = Json.Str(o, "also") ?? "";
            r.Shut = Json.Flag(o, "shut"); r.Head = Json.Flag(o, "head"); r.Held = Json.Flag(o, "held");
            r.Pic = Json.Str(o, "pic") ?? ""; r.Text = Json.Str(o, "text"); r.Design = Json.Str(o, "design");
            r.Url = Json.Str(o, "url"); r.Mark = Json.Str(o, "mark");
            r.Wait = Json.Flag(o, "wait"); r.Still = Json.Flag(o, "still"); r.Anyway = Json.Flag(o, "anyway");
            foreach (object l in Json.List(o, "roll")) { RollLine q = new RollLine(); q.Kind = Json.Str(l, "k") ?? "gap"; q.Text = Json.Str(l, "t") ?? ""; r.Roll.Add(q); }
            r.Of = Json.Int(o, "of", 0); r.Tab = Json.Int(o, "tab", -1);
            r.Slots = Slot.All(o, "slots"); r.Hot = Slot.All(o, "hot");
            Dictionary<string, object> tiles = Json.Get(o, "tiles") as Dictionary<string, object>;
            if (tiles != null) foreach (KeyValuePair<string, object> t in tiles) if (t.Value is string) r.Tiles[t.Key] = (string)t.Value;
            List<object> v = Json.List(o, "values");
            r.Values = new string[v.Count];
            for (int i = 0; i < v.Count; i++) r.Values[i] = v[i] as string ?? "";
            r.At = Json.Int(o, "at", 0);
            r.Def = Json.Int(o, "def", -1);
            r.On = Json.Int(o, "on", 0);
            r.Off = Json.Int(o, "off", 1);
            foreach (object c in Json.List(o, "cannot")) if (c is double) r.Cannot.Add((int)(double)c);
            foreach (object c in Json.List(o, "cards"))
            {
                Card k = new Card();
                k.Id = Json.Str(c, "id") ?? ""; k.Name = Json.Str(c, "name") ?? ""; k.Say = Json.Str(c, "say") ?? ""; k.Pic = Json.Str(c, "pic") ?? "";
                k.Go = Json.Str(c, "go"); k.Shut = Json.Flag(c, "shut"); k.On = Json.Flag(c, "on"); k.Off = Json.Flag(c, "off");
                r.Cards.Add(k);
            }
            return r;
        }
        public bool Changed { get { return Def >= 0 && At != Def && Values.Length > 0 && Why == null; } }
    }

    internal sealed class Section
    {
        public string Id, Name, Icon, Say, Also, Foot;
        public int Order;
        public bool Gap; // a line over it, in the list of pages
        public List<Row> Rows = new List<Row>();
        public static Section From(object o)
        {
            Section s = new Section();
            s.Id = Json.Str(o, "id") ?? ""; s.Name = Json.Str(o, "name") ?? ""; s.Icon = Json.Str(o, "icon") ?? ""; s.Say = Json.Str(o, "say") ?? "";
            s.Order = Json.Int(o, "order", 0); s.Gap = Json.Flag(o, "gap"); s.Also = Json.Str(o, "also") ?? ""; s.Foot = Json.Str(o, "foot");
            foreach (object r in Json.List(o, "rows")) s.Rows.Add(Row.From(r));
            return s;
        }
    }

    internal enum Hand { Arrow, Point, No, Sideways, UpDown }

    internal sealed partial class Menu
    {
        /// <summary>A place on the panel that can be pressed.</summary>
        private sealed class Spot
        {
            public string Key, Do, Tip, More; // Key: its name, the same after every change; Do: what a press does
            public int X, Y, W, H, Value;
            public bool InList, Off, Quick; // Quick: its tooltip shows at once, beside the pointer
            public Row Row; public Card Card; public Slot Slot;
            public bool Has(double x, double y) { return x >= X && x < X + W && y >= Y && y < Y + H; }
        }

        public const int Wide = 372;
        private const int Head = 34, Foot = 28, Nav = 94, NavSmall = 28, BarWide = 6, Pad = 8;
        private const uint White = 0xFFFFFF, Soft = 0xB4B4B4, Dim = 0x8A8A8A, Yellow = 0xFFFF55, Gold = 0xFFAA00, Green = 0x7CFC5A;

        private readonly Action<string> tell, leave;
        private readonly List<Section> sections = new List<Section>();
        private readonly List<Spot> spots = new List<Spot>();
        private Look look;
        private string page = "", find = "", ask, focus, over, hold;
        private int W = 640, H = 360;
        private double mx = -1, my = -1, scroll, bodyHeight;
        private bool open, barHeld, keys;
        private long overSince;
        private Row slid; private int slidFrom;

        public string Name = "Hungerbar";
        /// <summary>The panel is at the right side.</summary>
        public bool Right;
        public bool Dirty = true, Moving;

        private string last; private bool canUndo;
        private string toastTitle; private List<string> toastLines; private long toastAt;

        /// <param name="tell">A line for the mod.</param>
        /// <param name="leave">Takes the menu away, for this reason.</param>
        public Menu(Action<string> tell, Action<string> leave) { this.tell = tell; this.leave = leave; }

        public static long Now { get { return System.Diagnostics.Stopwatch.GetTimestamp() * 1000 / System.Diagnostics.Stopwatch.Frequency; } }

        // ---------- what the mod says ----------
        public void SetLook(Look l) { look = l; figures = null; Changed(); }
        public void AddLook(Look more) { if (look != null) { look.Add(more); figures = null; Changed(); } }
        public void SetSection(Section s)
        {
            Section was = sections.Find(delegate(Section x) { return x.Id == s.Id; });
            if (was != null)
                foreach (Row r in s.Rows)
                {
                    Row o = was.Rows.Find(delegate(Row q) { return q.Kind == r.Kind && q.Id == r.Id; });
                    if (o == null) continue;
                    if (r.Kind == "tabs") r.At = o.At;                                        // the tab the person is on
                    if (r.Kind == "house" && stroke != '\0' && house == o) { r.Design = o.Design; house = r; } // a stroke not ended
                }
            sections.RemoveAll(delegate(Section x) { return x.Id == s.Id; });
            sections.Add(s);
            sections.Sort(delegate(Section a, Section b) { return a.Order.CompareTo(b.Order); });
            // a slider in the hand keeps its place
            if (hold != null && slid != null) foreach (Row r in s.Rows) if (r.Id == slid.Id) { r.At = slid.At; slid = r; }
            Changed();
        }
        public void SetLast(string text, bool undo) { last = text; canUndo = undo; Changed(); }
        public bool Open(string id)
        {
            if (sections.Count == 0) return false;
            if (!Known(id)) id = Game ? "menu" : sections[0].Id;
            trail.Clear(); link = null; roll = null;
            page = id; open = true; find = ""; ask = focus = hold = null; over = null; scroll = 0; barHeld = false; ForgetScreens(); typed = "";
            Changed();
            return true;
        }
        public void Toast(string title, string text)
        {
            toastTitle = title;
            toastLines = look == null || string.IsNullOrEmpty(text) ? new List<string>() : look.Wrap(text, 200);
            toastAt = Now;
            Dirty = true;
        }
        public void Forget() { ForgetSnow(); open = false; over = focus = hold = ask = null; find = ""; last = null; canUndo = false; barHeld = false; toastTitle = null; mx = my = -1; keys = false; trail.Clear(); link = null; roll = null; ForgetScreens(); }

        // ---------- where everything is ----------
        private int PanelW { get { return Math.Min(W, Wide); } }
        private int PanelX { get { return Right ? W - PanelW : 0; } }
        private int NavW { get { return PanelW >= 346 ? Nav : NavSmall; } }
        private int ListX { get { return Game ? W / 2 - ListW / 2 : PanelX + NavW + Pad; } }
        private int ListW { get { return Game ? Math.Min(310, W - 10) : PanelW - NavW - Pad - BarWide - 6; } }
        private int ListTop { get { return Game ? GameTop : Head; } }
        private int ListHigh { get { return Math.Max(20, H - ListTop - (Game ? GameFoot : Foot)); } }
        private double MaxScroll { get { return Math.Max(0, bodyHeight - ListHigh); } }
        private int BarX { get { return Game ? Math.Min(W / 2 + 163, W - BarWide) : PanelX + PanelW - BarWide - 2; } }
        private int BarHigh { get { return Math.Max(24, Math.Min(ListHigh, (int)(ListHigh * ListHigh / Math.Max(1, bodyHeight)))); } }
        private int BarY { get { return ListTop + (MaxScroll <= 0 ? 0 : (int)(scroll * (ListHigh - BarHigh) / MaxScroll)); } }

        public void Resize(int w, int h)
        {
            if (w == W && h == H) return;
            W = w; H = h;
            Changed();
        }
        /// <summary>Something may have moved: every place is worked out again.</summary>
        private void Changed()
        {
            Dirty = true;
            if (look == null || !open) return;
            Lay(null);
            if (scroll > MaxScroll) { scroll = MaxScroll; Lay(null); }
            Point();
        }
        private Spot At(string key) { return key == null ? null : spots.Find(delegate(Spot s) { return s.Key == key; }); }
        private bool OnBar(double x, double y) { return MaxScroll > 0 && x >= BarX - 2 && x < BarX + BarWide + 2 && y >= ListTop && y < ListTop + ListHigh; }

        private void Point()
        {
            string was = over;
            over = null;
            if (hold != null) over = hold;
            else if (!barHeld)
                for (int i = spots.Count - 1; i >= 0; i--)
                {
                    Spot s = spots[i];
                    if (!s.Has(mx, my) || (s.InList && (my < ListTop || my >= ListTop + ListHigh))) continue;
                    over = s.Key;
                    break;
                }
            if (over != was) { overSince = Now; Dirty = true; }
        }

        public Hand Shape
        {
            get
            {
                if (barHeld) return Hand.UpDown;
                if (hold != null) return Hand.Sideways;
                if (OnSnow) return Hand.Point;
                Spot s = At(over);
                if (s != null) return s.Off ? Hand.No : Hand.Point;
                return Hand.Arrow;
            }
        }

        // ---------- the pointer ----------
        public void MouseMove(double x, double y)
        {
            double dy = y - my, x0 = mx, y0 = my;
            bool moved = x != mx || y != my;
            mx = x; my = y;
            if (!open || !moved || roll != null) return;
            keys = false;
            if (barHeld) { SetScroll(scroll + dy * MaxScroll / Math.Max(1, ListHigh - BarHigh)); return; }
            if (stroke != '\0') DragPaint(x0, y0, x, y);
            if (carry != null) Dirty = true;
            if (hold != null) Slide(x);
            if (held != null || pressed != null || pressedOn != null) { SnowMove(x, y); return; }
            Point();
            if (hold == null && stroke == '\0') SnowMove(x, y);
            if (Game && over != null && At(over) != null && At(over).Tip != null) Dirty = true; // (its tooltip goes with the pointer)
        }
        public void MouseGone()
        {
            if (hold != null || barHeld || stroke != '\0' || held != null) return;
            StopRoll();
            mx = my = -1;
            Point();
        }
        public void MouseDown(double x, double y, bool shift)
        {
            MouseMove(x, y);
            if (!open) return;
            if (roll != null) { EndRoll(); return; }
            shifted = shift;
            // beside the panel: that is a press on the app, so the menu goes
            if (!Game && (x < PanelX || x >= PanelX + PanelW)) { leave("outside"); return; }
            if (OnBar(x, y)) { barHeld = true; if (y < BarY || y >= BarY + BarHigh) SetScroll((y - ListTop - BarHigh / 2.0) * MaxScroll / Math.Max(1, ListHigh - BarHigh)); return; }
            if (SnowDown(x, y)) { focus = null; return; }
            Spot s = At(over);
            focus = null;
            if (typing != null && (s == null || s.Do != "field" && s.Do != "send")) { typing = null; Changed(); }
            if (carry != null && (s == null || s.Do != "hot" && s.Do != "bag")) { carry = null; Changed(); if (s == null) return; }
            if (s == null || s.Off) return;
            if (s.Do == "cell") { StartStroke(s, Brush(s.Row)[0]); return; }
            if (s.Do == "slide") { hold = s.Key; slid = s.Row; slidFrom = s.Row.At; Slide(x); return; }
            Press(s);
        }
        public void MouseUp()
        {
            if (SnowUp()) return;
            EndStroke();
            if (hold != null) { hold = null; slid = null; Dirty = true; }
            barHeld = false;
            Point();
        }
        public void Wheel(double notches) { if (roll != null) { rolled = Math.Max(0, rolled - notches * 30); return; } if (open && !barHeld && hold == null) SetScroll(scroll - notches * (Game ? GameRow : 44)); }
        private void SetScroll(double v)
        {
            v = Math.Max(0, Math.Min(MaxScroll, v));
            if ((int)v == (int)scroll) { scroll = v; return; }
            scroll = v;
            Changed();
        }
        private void Slide(double x)
        {
            Spot s = At(hold);
            if (s == null || slid == null) return;
            int n = slid.Values.Length - 1, i = (int)Math.Round(Math.Max(0, Math.Min(1, (x - (s.X + 4)) / (s.W - 8))) * n, MidpointRounding.AwayFromZero);
            Step(slid, i);
        }
        private void Step(Row r, int i)
        {
            if (i == r.At || i < 0 || i >= r.Values.Length) return;
            Same(r.Id, i);
            tell(Json.Line("t", "slide", "id", r.Id, "step", i));
        }
        /// <summary>The row, wherever it is shown, has this value now.</summary>
        private void Same(string id, int i)
        {
            foreach (Section s in sections) foreach (Row r in s.Rows) if (r.Id == id && r.Values.Length > 0) r.At = i;
            Changed();
        }

        private void Press(Spot s)
        {
            Row r = s.Row;
            if (PressScreen(s) || PressGame(s)) return;
            if (s.Do != "ask" && ask != null) { ask = null; Changed(); }
            switch (s.Do)
            {
                case "page": page = s.Key.Substring(s.Key.IndexOf(':') + 1); find = ""; scroll = 0; carry = null; chosen = -1; Changed(); tell(Json.Line("t", "go", "page", page)); break;
                case "side": Right = !Right; Changed(); tell(Json.Line("t", "side", "right", Right)); break;
                case "close": leave("button"); break;
                case "clear": find = ""; scroll = 0; Changed(); break;
                case "undo": tell(Json.Line("t", "undo")); break;
                case "set": if (r.At != s.Value) { Same(r.Id, s.Value); tell(Json.Line("t", "set", "id", r.Id, "i", s.Value)); } break;
                case "ask": ask = r.Id; Changed(); break;
                case "act": tell(Json.Line("t", "act", "id", r.Id)); if (r.Shut) leave("button"); break;
                case "card": if (s.Card.Go != null) { page = s.Card.Go; scroll = 0; find = ""; Changed(); tell(Json.Line("t", "go", "page", page)); break; } tell(Json.Line("t", "act", "id", r.Id + "." + s.Card.Id)); if (s.Card.Shut) leave("button"); break;
            }
        }

        // ---------- the keys ----------
        /// <summary>A key by its Windows code; true when it was the menu's. Letters go to the search box from anywhere, by
        /// the key's own place, so it works with an Arabic or any other keyboard on.</summary>
        public bool Key(int vk, bool shift, bool ctrl)
        {
            if (!open) return false;
            if (roll != null) { KeyRoll(vk); return true; }
            if (KeyScreen(vk, shift, ctrl) || Game && KeyGame(vk, ctrl)) return true;
            shifted = shift;
            if (vk == 0x1B)
            {
                if (ask != null) { ask = null; Changed(); }
                else if (find.Length > 0) { find = ""; scroll = 0; Changed(); }
                else leave("esc");
                return true;
            }
            if (ctrl) { if (vk == 0x5A && canUndo) tell(Json.Line("t", "undo")); return true; }
            if (vk == 0x09) { Next(shift ? -1 : 1); return true; }
            Spot f = keys ? At(focus) : null;
            if (vk == 0x0D || (vk == 0x20 && find.Length == 0)) { if (f != null && !f.Off && f.Do != "slide") Press(f); return true; }
            if (vk == 0x25 || vk == 0x27)
            {
                if (f != null && f.Do == "slide") Step(f.Row, f.Row.At + (vk == 0x27 ? 1 : -1));
                else Near(vk == 0x27 ? 1 : -1, 0);
                return true;
            }
            if (vk == 0x26 || vk == 0x28) { Near(0, vk == 0x28 ? 1 : -1); return true; }
            if (vk == 0x21 || vk == 0x22) { SetScroll(scroll + (vk == 0x22 ? 1 : -1) * (ListHigh - 30)); return true; }
            if (Game) return false; // (no search box in the game's menu)
            if (vk == 0x08) { if (find.Length > 0) { find = find.Substring(0, find.Length - 1); scroll = 0; Changed(); } return true; }
            char c = vk >= 0x41 && vk <= 0x5A ? (char)(vk + 32) : vk >= 0x30 && vk <= 0x39 && !shift ? (char)vk : vk >= 0x60 && vk <= 0x69 ? (char)(vk - 0x30) : vk == 0x20 ? ' ' : '\0';
            if (c == '\0') return false;
            if (find.Length < 24) { find += c; scroll = 0; ask = null; Changed(); }
            return true;
        }
        private void Next(int by)
        {
            keys = true;
            List<Spot> on = spots.FindAll(delegate(Spot s) { return !s.Off; });
            if (on.Count == 0) return;
            int i = on.FindIndex(delegate(Spot s) { return s.Key == focus; });
            Focus(on[i < 0 ? (by > 0 ? 0 : on.Count - 1) : (i + by + on.Count) % on.Count]);
        }
        private void Near(int dx, int dy)
        {
            Spot f = At(focus), best = null;
            if (f == null || !keys) { keys = true; f = At("page:" + page); if (f == null) { Next(1); return; } Focus(f); return; }
            double least = double.MaxValue;
            foreach (Spot s in spots)
            {
                if (s == f || s.Off) continue;
                double x = s.X + s.W / 2.0 - (f.X + f.W / 2.0), y = s.Y + s.H / 2.0 - (f.Y + f.H / 2.0), ahead = dx != 0 ? x * dx : y * dy, aside = Math.Abs(dx != 0 ? y : x);
                if (ahead < 4 || (dx != 0 && aside > 60)) continue;
                double far = ahead + aside * (dx != 0 ? 3 : 1.5);
                if (far < least) { least = far; best = s; }
            }
            if (best != null) Focus(best);
        }
        private void Focus(Spot s)
        {
            focus = s.Key;
            overSince = Now;
            if (s.InList)
            {
                if (s.Y < ListTop + 16) SetScroll(scroll - (ListTop + 16 - s.Y));
                else if (s.Y + s.H + 8 > ListTop + ListHigh) SetScroll(scroll + s.Y + s.H + 8 - ListTop - ListHigh);
            }
            Dirty = true;
        }

        // ---------- the panel, laid out and drawn in one go (c null: only the places) ----------
        private Spot Add(string key, string act, int x, int y, int w, int h, Row r)
        {
            Spot s = new Spot();
            s.Key = key; s.Do = act; s.X = x; s.Y = y; s.W = w; s.H = h; s.Row = r;
            spots.Add(s);
            return s;
        }
        private bool Lit(Spot s) { return !s.Off && (keys ? s.Key == focus : s.Key == over); }

        public void Draw(Canvas c)
        {
            Moving = turning = false;
            Dirty = false;
            c.Clear();
            c.Unclip();
            if (!open || look == null) return;
            if (roll != null) { DrawRoll(c); DrawToast(c); return; }
            // beside the panel: nothing is seen, but a press there is the menu's (a wholly clear pixel lets it through)
            if (!Game) c.Fill(0, 0, W, H, Canvas.Argb(1, 0, 0, 0));
            c.Said = Snows ? c.Said ?? new List<Said>() : null;
            Lay(c);
            // (where it snows, what lies over the page is drawn over the snow too: DrawSnow)
            if (Snows) { Seat(c.Said); return; }
            if (Game) GameTip(c); else Tooltip(c);
            DrawHand(c);
            DrawToast(c);
        }

        private void Lay(Canvas c)
        {
            spots.Clear();
            if (Game) { LayGame(c); return; }
            int px = PanelX, pw = PanelW, nx = px, nw = NavW;
            if (c != null)
            {
                c.Unclip();
                c.Fill(px, 0, pw, H, 0xFF000000);
                Dark(c, "tile.dirt", px, 0, pw, H, 60);
                c.Fill(px + nw, Head, pw - nw, H - Head - Foot, Canvas.Argb(0x96, 0, 0, 0));
                c.Fill(px, Head, nw, H - Head - Foot, Canvas.Argb(0x50, 0, 0, 0));
                int edge = Right ? px : px + pw - 1;
                c.Fill(edge, 0, 1, H, 0xFF000000); c.Fill(Right ? edge + 1 : edge - 1, 0, 1, H, Canvas.Argb(0x60, 255, 255, 255));
            }
            List(c);
            Section now = Current;
            // ---------- the pages down the side
            int y = Head + 5, step = Math.Min(26, Math.Max(14, (H - Head - Foot - 16) / Math.Max(1, sections.Count))), pic = Math.Min(16, step - 2);
            bool gaps = H - Head - Foot - 8 >= step * sections.Count + 10;
            foreach (Section s in sections)
            {
                if (s.Gap && gaps) { if (c != null) c.Fill(nx + 6, y + 1, nw - 12, 1, Canvas.Argb(0x40, 255, 255, 255)); y += 5; }
                Spot t = Add("page:" + s.Id, "page", nx + 2, y, nw - 4, step - 2, null);
                bool on = s == now && find.Length == 0;
                if (nw == NavSmall) t.Tip = s.Name;
                if (c != null)
                {
                    if (on) { c.Fill(t.X, t.Y, t.W, t.H, Canvas.Argb(0x50, 255, 255, 255)); c.Fill(t.X, t.Y, 2, t.H, 0xFFFFFFFF); }
                    else if (Lit(t)) c.Fill(t.X, t.Y, t.W, t.H, Canvas.Argb(0x28, 255, 255, 255));
                    Icon(c, s.Icon, t.X + 4 + (16 - pic) / 2, t.Y + (t.H - pic) / 2, pic);
                    if (nw != NavSmall) look.Text(c, Cut(s.Name, nw - 30), t.X + 24, t.Y + (t.H - 8) / 2, on ? White : Lit(t) ? White : Soft);
                    Ring(c, t);
                }
                y += step;
            }
            // ---------- the head: the name, the search box, the side, close
            int ex = px + pw - 8 - 20;
            Small(c, Add("close", "close", ex, 7, 20, 20, null), "X", "Close (Esc)");
            Small(c, Add("side", "side", ex - 22, 7, 20, 20, null), Right ? "<" : ">", Right ? "Move to the left side" : "Move to the right side");
            int fx = ListX, fw = ex - 22 - 6 - fx;
            if (c != null)
            {
                Icon(c, "item.grass", px + 6, 9, 16);
                if (nw != NavSmall) look.Text(c, Cut(Name.Split(' ')[0], nw - 26), px + 26, 13, White);
                c.Draw(look.Get(find.Length > 0 ? "widget.textFieldHighlighted" : "widget.textField"), fx, 7, fw, 20);
                if (look.Get("widget.textField") == null) { c.Fill(fx, 7, fw, 20, find.Length > 0 ? 0xFFFFFFFF : 0xFFA0A0A0); c.Fill(fx + 1, 8, fw - 2, 18, 0xFF000000); }
                if (find.Length > 0) look.Text(c, find + "_", fx + 5, 13, White); else look.Text(c, Cut("Type to search...", fw - 10), fx + 5, 13, Dim);
            }
            if (find.Length > 0) Small(c, Add("clear", "clear", fx + fw - 18, 9, 16, 16, null), "x", "Clear");
            // ---------- the foot: the last change, undo, done
            int fy = H - Foot;
            if (c != null) { c.Draw(look.Get("menu.headerSeparator"), px, Head - 2, pw, 2); c.Draw(look.Get("menu.footerSeparator"), px, fy, pw, 2); }
            Spot d = Add("done", "close", px + pw - 8 - 56, fy + 5, 56, 20, null);
            Stone(c, d, "Done", false);
            int room = d.X - px - 14;
            if (canUndo)
            {
                Spot u = Add("undo", "undo", d.X - 50, fy + 5, 46, 20, null);
                u.Tip = "Take back the last change (Ctrl+Z)";
                Stone(c, u, "Undo", false);
                room = u.X - px - 14;
            }
            if (c != null) look.Text(c, Cut(string.IsNullOrEmpty(last) ? now != null && now.Foot != null ? now.Foot : "Changes are saved by themselves" : last, room), px + 8, fy + 11, string.IsNullOrEmpty(last) ? Dim : Green);
        }

        private Section Current { get { return sections.Find(delegate(Section s) { return s.Id == page; }) ?? (sections.Count > 0 ? sections[0] : null); } }

        private void List(Canvas c)
        {
            int x = ListX, w = ListW, y0 = ListTop - (int)scroll, y = y0 + 8;
            if (c != null) c.Clip(PanelX + NavW, ListTop, PanelW - NavW, ListHigh);
            if (find.Trim().Length > 0)
            {
                int found = 0;
                List<string> done = new List<string>();
                foreach (Section s in sections)
                {
                    // the page itself, by its name
                    if (s.Id == "home" || !Words(" " + (s.Name + " " + s.Also + " ").ToLowerInvariant())) continue;
                    if (found == 0) y = Heading(c, "Pages", x, y, w);
                    Spot p = Add("go:" + s.Id, "page", x, y, w, 24, null);
                    p.InList = true;
                    if (c != null) { c.Fill(x, y, w, 24, Canvas.Argb((uint)(Lit(p) ? 0x40 : 0x12), 255, 255, 255)); Icon(c, s.Icon, x + 4, y + 4, 16); look.Text(c, s.Name, x + 26, y + 3, White); look.Text(c, Cut(s.Say, w - 32), x + 26, y + 13, Soft); Ring(c, p); }
                    y += 26;
                    found++;
                }
                foreach (Section s in sections)
                {
                    bool headed = false;
                    foreach (Row r in s.Rows)
                    {
                        if (Array.IndexOf(Unfound, r.Kind) >= 0 || (s.Id == "home" && r.Values.Length > 0 && r.Id != "hidden") || !Finds(s, r) || done.Contains(r.Id)) continue;
                        done.Add(r.Id);
                        if (!headed) { y = Heading(c, s.Name, x, y, w); headed = true; }
                        y = Draw(c, r, x, y, w);
                        found++;
                    }
                }
                if (found == 0 && c != null) { look.Text(c, "Nothing called \"" + find.Trim() + "\"", x, y + 4, White); look.Text(c, "Try: snow, sun, hearts, glass, size", x, y + 18, Soft); }
                y += 40;
            }
            else
            {
                Section s = Current;
                if (s == null) return;
                if (c != null) { look.Text(c, s.Name, x, y, White); foreach (string l in look.Wrap(s.Say, w)) { y += 11; look.Text(c, l, x, y, Soft); } }
                else y += 11 * look.Wrap(s.Say, w).Count;
                y += 15;
                int tab = -1;
                foreach (Row r in s.Rows)
                {
                    if (r.Kind == "tabs") tab = r.At;
                    else if (r.Tab >= 0 && r.Tab != tab) continue;
                    y = r.Kind == "head" ? Heading(c, r.Name, x, y, w) : Draw(c, r, x, y, w);
                }
            }
            bodyHeight = y + 6 - y0;
            if (c == null) return;
            c.Unclip();
            if (MaxScroll > 0)
            {
                c.Draw(look.Get("widget.scrollerBackground"), BarX, ListTop, BarWide, ListHigh);
                c.Draw(look.Get("widget.scroller"), BarX, BarY, BarWide, BarHigh);
            }
        }
        private bool Finds(Section s, Row r)
        {
            string all = " " + (r.Name + " " + r.Say + " " + r.Also + " " + s.Name + " " + string.Join(" ", r.Values) + " ").ToLowerInvariant();
            foreach (Card k in r.Cards) all += k.Name.ToLowerInvariant() + " ";
            return Words(all);
        }
        /// <summary>Kinds of rows the search does not show: headings, pictures, figures.</summary>
        private static readonly string[] Unfound = { "head", "looks", "tabs", "house", "houses", "bar", "acts", "inv", "grid", "stat", "line" };
        private bool Words(string all)
        {
            foreach (string t in find.Trim().Split(' ')) if (t.Length > 0 && all.IndexOf(" " + t, StringComparison.Ordinal) < 0 && !(t.Length > 3 && all.IndexOf(t, StringComparison.Ordinal) >= 0)) return false;
            return true;
        }

        private int Heading(Canvas c, string t, int x, int y, int w)
        {
            y += 6;
            if (c != null) { look.Text(c, t, x, y, Yellow); int tw = t.Length > 0 ? look.Width(t) + 5 : 0; c.Fill(x + tw, y + 4, Math.Max(0, w - tw), 1, Canvas.Argb(0x38, 255, 255, 255)); }
            return y + 14;
        }

        /// <summary>One row; returns where the next one starts.</summary>
        private int Draw(Canvas c, Row r, int x, int y, int w)
        {
            if (r.Kind == "tiles") return Tiles(c, r, x, y, w);
            if (r.Kind == "looks") return Looks(c, r, x, y, w);
            int own = DrawScreen(c, r, x, y, w);
            if (own >= 0) return own;
            bool off = r.Why != null, asking = ask == r.Id;
            int inner = x + 6, right = x + w - 6, gap = 2;
            // what is at the right of the words, and what goes under them
            int side = r.Kind == "switch" ? 44 : (r.Kind == "act" || r.Kind == "roll") && !asking ? Math.Max(46, look.Width(r.Button) + 14) : 0;
            int[] wide = null; int all = 0;
            if (r.Kind == "pick")
            {
                wide = new int[r.Values.Length];
                for (int i = 0; i < wide.Length; i++) { wide[i] = Math.Max(28, look.Width(r.Values[i]) + 12); all += wide[i] + (i > 0 ? gap : 0); }
                if (all <= w * 45 / 100) side = all;
            }
            string say = asking ? r.Ask : off ? r.Why : r.Say ?? "";
            List<string> lines = say.Length > 0 ? look.Wrap(say, w - 12 - (side > 0 ? side + 8 : 0)) : new List<string>();
            int top = y + 5, high = 10 + lines.Count * 10, under = top + high + 2;
            int body = Math.Max(high, side > 0 ? 20 : 0);
            List<int[]> put = new List<int[]>();
            if (r.Kind == "pick" && side == 0)
            {
                int lx = inner, ly = under;
                for (int i = 0; i < wide.Length; i++)
                {
                    if (lx > inner && lx + wide[i] > right) { lx = inner; ly += 20 + gap; }
                    put.Add(new int[] { lx, ly, Math.Min(wide[i], right - inner) });
                    lx += wide[i] + gap;
                }
                body = ly + 20 - top;
            }
            else if (r.Kind == "pick") { int lx = right - side; foreach (int i in wide) { put.Add(new int[] { lx, top + (body - 20) / 2, i }); lx += i + gap; } }
            else if (r.Kind == "slide" || (r.Kind == "act" && asking)) body = under + 20 - top;
            else if (r.Kind == "times") body = under + 44 - top;
            int h = body + 10;

            Spot whole = null;
            if (r.Kind == "switch")
            {
                whole = Add("set:" + r.Id, "set", x, y, w, h, r);
                whole.Value = r.At == r.On ? r.Off : r.On; whole.Off = off; whole.InList = true;
            }
            bool hot = my >= y && my < y + h && mx >= x && mx < x + w && !keys && my >= ListTop && my < ListTop + ListHigh;
            if (c != null)
            {
                c.Fill(x, y, w, h, Canvas.Argb((uint)(hot ? 0x26 : 0x12), 255, 255, 255));
                look.Text(c, r.Name, inner, top, off ? Dim : White);
                for (int i = 0; i < lines.Count; i++) look.Text(c, lines[i], inner, top + 11 + i * 10, off || asking ? Gold : Soft);
            }
            // back to how it came
            if (r.Changed && r.Kind != "act")
            {
                int nx = inner + look.Width(r.Name) + 6, rw = look.Width("reset");
                if (nx + rw < right - side - 4)
                {
                    Spot b = Add("reset:" + r.Id, "set", nx - 2, top - 2, rw + 4, 12, r);
                    b.Value = r.Def; b.InList = true; b.Tip = "Back to: " + r.Values[r.Def];
                    if (c != null) { look.Text(c, "reset", nx, top, Lit(b) ? White : Gold); c.Fill(nx, top + 9, rw - 1, 1, 0xFF000000 | (Lit(b) ? White : Gold)); }
                }
            }
            switch (r.Kind)
            {
                case "switch": if (c != null) { Switch(c, right - 40, top + (body - 20) / 2, r.At == r.On, off, Lit(whole)); Ring(c, whole); } break;
                case "pick":
                    for (int i = 0; i < put.Count; i++)
                    {
                        Spot b = Add("set:" + r.Id + ":" + i, "set", put[i][0], put[i][1], put[i][2], 20, r);
                        b.Value = i; b.InList = true; b.Off = off || r.Cannot.Contains(i);
                        Stone(c, b, r.Values[i], r.At == i && !off);
                    }
                    break;
                case "slide":
                {
                    Spot b = Add("slide:" + r.Id, "slide", inner, under, right - inner, 20, r);
                    b.InList = true; b.Off = off;
                    if (c != null)
                    {
                        c.Draw(look.Get(keys && focus == b.Key ? "widget.sliderHighlighted" : "widget.slider"), b.X, b.Y, b.W, 20);
                        int hx = b.X + (int)Math.Round((double)r.At / Math.Max(1, r.Values.Length - 1) * (b.W - 8));
                        c.Fill(b.X + 1, b.Y + 1, Math.Max(0, hx - b.X), 18, Canvas.Argb(0x70, 0x3C, 0x85, 0x27));
                        c.Draw(look.Get(Lit(b) ? "widget.sliderHandleHighlighted" : "widget.sliderHandle"), hx, b.Y, 8, 20);
                        look.Centre(c, r.Values[r.At], b.X + b.W / 2, b.Y + 6, White);
                    }
                    break;
                }
                case "act":
                    if (asking)
                    {
                        Spot yes = Add("yes:" + r.Id, "act", inner, under, 80, 20, r), no = Add("no:" + r.Id, "no", inner + 84, under, 80, 20, r);
                        yes.InList = no.InList = true;
                        Stone(c, yes, "Yes", false); Stone(c, no, "No, keep it", false);
                    }
                    else
                    {
                        Spot b = Add("act:" + r.Id, r.Ask != null ? "ask" : r.Url != null ? "link" : "act", right - side, top + (body - 20) / 2, side, 20, r);
                        b.InList = true; b.Off = off || r.Wait;
                        Stone(c, b, r.Button, false);
                    }
                    break;
                case "times": Times(c, r, inner, under, right - inner); break;
                case "roll": { Spot b = Add("roll:" + r.Id, "roll", right - side, top + (body - 20) / 2, side, 20, r); b.InList = true; Stone(c, b, r.Button, false); break; }
            }
            return y + h + 2;
        }

        // ---------- the pictures ----------
        private void Times(Canvas c, Row r, int x, int y, int w)
        {
            int n = Math.Max(1, r.Values.Length), each = (w - (n - 1) * 3) / n;
            for (int i = 0; i < r.Values.Length; i++)
            {
                Spot b = Add("set:" + r.Id + ":" + i, "set", x + i * (each + 3), y, each, 44, r);
                b.Value = i; b.InList = true;
                if (c == null) continue;
                bool on = r.At == i;
                string v = r.Values[i];
                c.Fill(b.X, b.Y, b.W, 32, on ? 0xFFFFFFFF : Lit(b) ? 0xFFA0A0A0 : 0xFF000000);
                Sky(c, v == "Noon" ? 0 : v == "Sunset" ? 1 : v == "Night" ? 2 : 3, b.X + 1, b.Y + 1, b.W - 2, 30);
                if (i == 0) Icon(c, "item.clock", b.X + (b.W - 16) / 2, b.Y + 8, 16);
                Label(c, v, b.X + b.W / 2, b.Y + 35, b.W, on ? Green : Lit(b) ? White : Soft);
                Ring(c, b);
            }
        }
        /// <summary>A small sky: 0 noon, 1 sunset, 2 night, 3 half day and half night.</summary>
        private void Sky(Canvas c, int kind, int x, int y, int w, int h)
        {
            if (kind == 3) { Band(c, x, y, w / 2, h, 0x78A7FF, 0xB9D2FF); Band(c, x + w / 2, y, w - w / 2, h, 0x04060F, 0x151B33); Icon(c, "sky.sun", x + w / 4 - 8, y + 3, 16); Icon(c, "sky.moonFull", x + w * 3 / 4 - 8, y + 3, 16); }
            else
            {
                if (kind == 0) Band(c, x, y, w, h, 0x78A7FF, 0xB9D2FF); else if (kind == 1) Band(c, x, y, w, h, 0x3B4A86, 0xF08A3C); else Band(c, x, y, w, h, 0x04060F, 0x151B33);
                Icon(c, kind == 2 ? "sky.moonFull" : "sky.sun", x + (w - 20) / 2, y + (kind == 1 ? 9 : 1), 20);
                if (kind == 2) for (int i = 0; i < 7; i++) c.Fill(x + 2 + i * 11 % Math.Max(1, w - 4), y + 2 + i * 5 % 17, 1, 1, 0xFFFFFFFF);
            }
            Ground(c, "tile.grassSide", x, y + h - 6, w, 6, kind == 2 ? 110u : 255u);
        }
        private static void Band(Canvas c, int x, int y, int w, int h, uint top, uint bottom) { c.Gradient(x, y, w, h, 0xFF000000 | top, 0xFF000000 | bottom); }

        private int Tiles(Canvas c, Row r, int x, int y, int w)
        {
            int n = Math.Max(1, r.Cards.Count), each = (w - (n - 1) * 3) / n;
            for (int i = 0; i < r.Cards.Count; i++)
            {
                Card k = r.Cards[i];
                List<string> lines = look.Wrap(k.Name, each - 4);
                Spot b = Add("card:" + r.Id + ":" + k.Id, "card", x + i * (each + 3), y + 2, each, 48, r);
                b.Card = k; b.InList = true;
                if (c == null) continue;
                Plate(c, b, false);
                Icon(c, k.Pic, b.X + (b.W - 16) / 2, b.Y + 5, 16);
                for (int l = 0; l < Math.Min(2, lines.Count); l++) look.Centre(c, lines[l], b.X + b.W / 2, b.Y + (lines.Count > 1 ? 25 : 30) + l * 10, White);
                Ring(c, b);
            }
            return y + 56;
        }

        private int Looks(Canvas c, Row r, int x, int y, int w)
        {
            y = Heading(c, r.Name, x, y, w);
            if (c != null && r.Say != null) look.Text(c, Cut(r.Say, w), x, y - 2, Soft);
            y += 11;
            int each = (w - 4) / 2;
            for (int i = 0; i < r.Cards.Count; i++)
            {
                Card k = r.Cards[i];
                Spot b = Add("card:" + r.Id + ":" + k.Id, "card", x + i % 2 * (each + 4), y + i / 2 * 82, each, 78, r);
                b.Card = k; b.InList = true;
                if (c == null) continue;
                bool on = r.At == i;
                c.Fill(b.X, b.Y, b.W, b.H, on ? 0xFFFFFFFF : Lit(b) ? 0xFFA0A0A0 : 0xFF000000);
                c.Fill(b.X + 1, b.Y + 1, b.W - 2, b.H - 2, 0xFF1C1C1C);
                Scene(c, k.Pic, b.X + 1, b.Y + 1, b.W - 2, 46);
                look.Text(c, Cut(k.Name, b.W - 10), b.X + 5, b.Y + 51, on ? Green : White);
                List<string> l = look.Wrap(k.Say, b.W - 8);
                look.Text(c, l.Count > 1 ? Cut(k.Say, b.W - 8) : k.Say, b.X + 5, b.Y + 63, Soft);
                if (l.Count > 1) b.Tip = k.Say;
                Ring(c, b);
            }
            return y + (r.Cards.Count + 1) / 2 * 82 + 4;
        }
        /// <summary>A whole look, small: the sky and the ground (or the plain app), two messages, Steve, and the bar.</summary>
        private void Scene(Canvas c, string pic, int x, int y, int w, int h)
        {
            bool world = pic.Contains("world"), sunset = pic.Contains("sunset"), big = pic.Contains("big");
            if (world || sunset)
            {
                if (sunset) Band(c, x, y, w, h, 0x3B4A86, 0xF08A3C); else Band(c, x, y, w, h, 0x78A7FF, 0xB9D2FF);
                Icon(c, "sky.sun", x + w - 24, y + (sunset ? 14 : 2), 20);
                Ground(c, "tile.grassSide", x, y + h - 12, w, 12, sunset ? 200u : 255u);
                Sprite s = look.Get("ent.steveFront");
                if (s != null) c.Shrink(s, x + w - 38, y + h - 28, 8, 16);
            }
            else c.Fill(x, y, w, h, 0xFF262624);
            uint glass = pic.Contains("glass") ? Canvas.Argb(0x80, 0, 0, 0) : Canvas.Argb(0xFF, 0x32, 0x32, 0x30);
            c.Fill(x + 6, y + 5, 50, 7, glass); c.Fill(x + 8, y + 8, 40, 1, Canvas.Argb(0xD0, 255, 255, 255));
            c.Fill(x + 6, y + 14, 62, 7, glass); c.Fill(x + 8, y + 17, 52, 1, Canvas.Argb(0xD0, 255, 255, 255));
            int n = big ? 5 : 6, by = y + h - 11;
            for (int i = 0; i < n; i++) { Icon(c, "heart.container", x + 5 + i * 8, by, 9); if (i < n - 1) Icon(c, "heart.full", x + 5 + i * 8, by, 9); }
            if (pic.Contains("numbers")) look.Text(c, "80%", x + 8 + n * 8 + 3, by + 1, White);
        }

        // ---------- the parts ----------
        private void Stone(Canvas c, Spot b, string label, bool chosen)
        {
            if (c == null) return;
            bool lit = Lit(b);
            c.Draw(look.Get(b.Off ? "widget.buttonDisabled" : lit ? "widget.buttonHighlighted" : "widget.button"), b.X, b.Y, b.W, b.H);
            if (chosen && !Game) { c.Fill(b.X + 1, b.Y + 1, b.W - 2, b.H - 2, Canvas.Argb(0xB8, 0x2F, 0x8F, 0x22)); c.Fill(b.X + 1, b.Y + 1, b.W - 2, 1, Canvas.Argb(0x90, 0xB6, 0xFF, 0x9C)); c.Fill(b.X + 1, b.Y + b.H - 3, b.W - 2, 2, Canvas.Argb(0x60, 0, 0, 0)); }
            Label(c, label, b.X + b.W / 2, b.Y + (b.H - 8) / 2, b.W - 4, b.Off ? 0xA0A0A0 : White);
        }
        private void Plate(Canvas c, Spot b, bool on)
        {
            c.Fill(b.X, b.Y, b.W, b.H, Lit(b) ? 0xFFFFFFFF : 0xFF000000);
            c.Fill(b.X + 1, b.Y + 1, b.W - 2, b.H - 2, 0xFF3A3A3A);
            c.Fill(b.X + 1, b.Y + 1, b.W - 2, 1, 0xFF6A6A6A); c.Fill(b.X + 1, b.Y + b.H - 2, b.W - 2, 1, 0xFF222222);
        }
        private void Small(Canvas c, Spot b, string sign, string tip) { b.Tip = tip; Stone(c, b, sign, false); }
        private void Label(Canvas c, string t, int cx, int y, int room, uint rgb) { look.Centre(c, Cut(t, room), cx, y, rgb); }

        /// <summary>A switch: the handle at the right and green is on, at the left and dark is off.</summary>
        private void Switch(Canvas c, int x, int y, bool on, bool off, bool lit)
        {
            c.Fill(x, y, 40, 20, lit ? 0xFFFFFFFF : 0xFF000000);
            c.Fill(x + 1, y + 1, 38, 18, off ? 0xFF2A2A2A : on ? 0xFF3C8527 : 0xFF4A4A4A);
            c.Fill(x + 1, y + 1, 38, 1, off ? 0xFF1E1E1E : on ? 0xFF2A641C : 0xFF313131);
            look.Text(c, on ? "ON" : "OFF", on ? x + 7 : x + 17, y + 6, off ? Dim : White);
            int hx = on ? x + 26 : x;
            c.Draw(look.Get(off ? "widget.buttonDisabled" : lit ? "widget.buttonHighlighted" : "widget.button"), hx, y, 14, 20);
        }
        private void Ring(Canvas c, Spot s)
        {
            if (!keys || s.Key != focus) return;
            c.Fill(s.X, s.Y, s.W, 1, 0xFFFFFFFF); c.Fill(s.X, s.Y + s.H - 1, s.W, 1, 0xFFFFFFFF); c.Fill(s.X, s.Y, 1, s.H, 0xFFFFFFFF); c.Fill(s.X + s.W - 1, s.Y, 1, s.H, 0xFFFFFFFF);
        }
        private void Icon(Canvas c, string name, int x, int y, int size)
        {
            Sprite s = look.Get(name);
            if (s == null) return;
            if (s.W > size || s.H > size) c.Shrink(s, x, y, size, size);
            else c.Draw(s, x + (size - s.W) / 2, y + (size - s.H) / 2, s.W, s.H);
        }
        private void Dark(Canvas c, string tile, int x, int y, int w, int h, uint light) { Sprite s = look.Get(tile); if (s != null) c.Draw(s.Shade(light), x, y, w, h); }
        private void Ground(Canvas c, string tile, int x, int y, int w, int h, uint light)
        {
            Sprite s = look.Get(tile);
            if (s == null) { c.Fill(x, y, w, h, 0xFF5A8F3C); return; }
            for (int i = 0; i < w; i += s.W) c.Part(s.Shade(light), x + i, y, Math.Min(s.W, w - i), Math.Min(h, s.H));
        }
        private string Cut(string t, int room)
        {
            if (t == null) return "";
            if (look.Width(t) <= room) return t;
            while (t.Length > 1 && look.Width(t + "...") > room) t = t.Substring(0, t.Length - 1);
            return t.TrimEnd() + "...";
        }

        private const int TipDelay = 350;
        private Spot Tipped { get { return At(keys ? focus : over); } }
        /// <summary>How long until a tooltip that waits is due, or -1.</summary>
        public int TipDue { get { Spot s = open && !Game ? Tipped : null; if (s == null || s.Tip == null || s.Quick) return -1; long left = TipDelay - (Now - overSince); return left > 0 ? (int)left : -1; } }
        private void Tooltip(Canvas c)
        {
            Spot s = Tipped;
            if (s == null || s.Tip == null || barHeld || carry != null || (!s.Quick && Now - overSince < TipDelay)) return;
            List<string> lines = look.Wrap(s.Tip, 170);
            int first = lines.Count;
            if (!string.IsNullOrEmpty(s.More)) lines.AddRange(look.Wrap(s.More, 170));
            int w = 0, h = lines.Count * 10 - 2;
            foreach (string l in lines) w = Math.Max(w, look.Width(l));
            int x = Math.Max(6, Math.Min(W - w - 6, s.X + s.W / 2 - w / 2)), y = s.Y + s.H + 7;
            if (y + h + 6 > H || (s.Quick && s.Y - h - 8 > 4)) y = s.Y - h - 8;
            TipBox(c, lines, first, x, y, w, h);
        }

        private const int ToastSlide = 600, ToastStay = 5000;
        private void DrawToast(Canvas c)
        {
            if (toastTitle == null) return;
            long t = Now - toastAt;
            if (t >= ToastStay + ToastSlide) { toastTitle = null; return; }
            double f = t < ToastStay ? Math.Min(1.0, (double)t / ToastSlide) : (double)(t - ToastStay) / ToastSlide;
            f = t < ToastStay ? f * f : 1 - f * f;
            int w = Math.Max(160, 30 + look.Width(toastTitle)), h = 20 + Math.Max(1, toastLines.Count) * 12;
            foreach (string l in toastLines) w = Math.Max(w, 30 + look.Width(l));
            int x = W - (int)Math.Round(w * f);
            Sprite s = look.Get("toast.system");
            if (s != null) c.Draw(s, x, 0, w, h);
            else { c.Fill(x, 0, w, h, 0xFF555555); c.Fill(x + 1, 1, w - 2, h - 2, 0xFF212121); }
            look.Text(c, toastTitle, x + 18, toastLines.Count == 0 ? 12 : 7, Yellow);
            for (int n = 0; n < toastLines.Count; n++) look.Text(c, toastLines[n], x + 18, 18 + n * 12, White);
            Moving = Moving || t < ToastSlide || t >= ToastStay;
        }
        /// <summary>How long until the toast on the screen starts to leave, or -1.</summary>
        public int ToastDue { get { if (toastTitle == null) return -1; long left = ToastStay - (Now - toastAt); return left > 0 ? (int)left : 1; } }

#if OVERLAY_TEST
        public string State() { return page + "|" + find + "|" + (over ?? "-") + "|" + (focus ?? "-") + "|" + (int)scroll + "/" + (int)MaxScroll + "|" + (Right ? "right" : "left") + "|" + (last ?? "-") + "|" + (ask ?? "-"); }
        public string Where(string key) { Spot s = At(key); return s == null ? "-" : s.X + "," + s.Y + "," + s.W + "," + s.H + (s.Off ? ",off" : ""); }
        public string All() { List<string> o = new List<string>(); foreach (Spot s in spots) o.Add(s.Key + "@" + s.X + "," + s.Y + "," + s.W + "," + s.H); return string.Join(" ", o.ToArray()); }
#endif
    }
}
