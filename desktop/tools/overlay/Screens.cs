// The menu's own screens, beside its rows of options: Steve's house, painted by hand; his inventory in the game's window,
// a thing taken up with one press and put in a hotbar slot with the next; and the plain lists the other pages are made of.
// As with the options, nothing is decided here: a stroke, a press or a thing put down is told to the mod, and shown at once.
using System;
using System.Collections.Generic;

namespace HungerbarOverlay
{
    /// <summary>A thing in a slot, or a block to build with.</summary>
    internal sealed class Slot
    {
        public string Id, Name, Say, Pic;
        public int N;
        public bool Pin;
        public static List<Slot> All(object o, string key)
        {
            List<Slot> all = new List<Slot>();
            foreach (object s in Json.List(o, key))
            {
                Slot k = new Slot();
                k.Id = Json.Str(s, "id") ?? ""; k.Name = Json.Str(s, "name") ?? ""; k.Say = Json.Str(s, "say") ?? ""; k.Pic = Json.Str(s, "pic") ?? "";
                k.N = Json.Int(s, "n", 0); k.Pin = Json.Flag(s, "pin");
                all.Add(k);
            }
            return all;
        }
    }

    internal sealed partial class Menu
    {
        // ---------- the house: 7 blocks wide, 5 high, its rows top first, a letter a block ('.' none, 'd' a door, 'D' its top) ----------
        private const int Cols = 7, High = 5, Side = 18;
        /// <summary>How big a block of the house is: the game's own 16, or twice that where there is room.</summary>
        private int Block { get { return Game && ListHigh < 300 ? 16 : 32; } }
        private string brush = "";
        private Row house; private string before; private char stroke; // the house a stroke is on, as it was, and its block
        private string note; private long noteAt;                      // why a block could not go there
        private Slot carry;                                            // the thing in the hand
        private int chosen = -1;                                       // the hotbar slot whose buttons show
        private string typing, typed = "";                             // the text field that has the keys

        private void ForgetScreens() { house = null; stroke = '\0'; note = null; carry = null; chosen = -1; typing = null; }

        private static char Has(string design, int r, int c) { int i = r * (Cols + 1) + c; return r < 0 || r >= High || c < 0 || c >= Cols || i >= design.Length ? '.' : design[i]; }
        private static string With(string design, int r, int c, char k) { char[] a = design.ToCharArray(); a[r * (Cols + 1) + c] = k; return new string(a); }
        /// <summary>The design with this block there; a door is two high, and clearing or building over a half takes both.</summary>
        private static string Painted(string design, int r, int c, char k)
        {
            if (k == 'd' && r == 0) return null;
            for (int i = r; i >= (k == 'd' ? r - 1 : r); i--)
            {
                char was = Has(design, i, c);
                if (was == 'd' && Has(design, i - 1, c) == 'D') design = With(design, i - 1, c, '.');
                if (was == 'D' && Has(design, i + 1, c) == 'd') design = With(design, i + 1, c, '.');
                design = With(design, i, c, '.');
            }
            design = With(design, r, c, k);
            return k == 'd' ? With(design, r - 1, c, 'D') : design;
        }
        private static int Used(string design, char k) { int n = 0; foreach (char ch in design) if (ch == k) n++; return n; }
        private static Slot Block_(Row r, string id) { return r.Slots.Find(delegate(Slot s) { return s.Id == id; }); }
        private string Brush(Row r) { return Block_(r, brush) != null ? brush : r.Slots.Count > 1 ? r.Slots[1].Id : "."; }

        private void StartStroke(Spot s, char k)
        {
            if (s == null || s.Do != "cell" || k == '\0') return;
            house = s.Row; before = house.Design; stroke = k; note = null;
            PaintCell(s.Value);
        }
        private void PaintCell(int at)
        {
            int r = at / Cols, c = at % Cols;
            char is_ = Has(house.Design, r, c);
            if (is_ == stroke || (stroke == 'd' && is_ == 'D')) return;
            string next = Painted(house.Design, r, c, stroke);
            if (next == null) { Note("A door is two blocks high: it needs one above"); return; }
            Slot b = Block_(house, stroke.ToString());
            if (house.Held && stroke != '.' && b != null && Used(next, stroke) > b.N) { Note("He has no more " + b.Name); return; }
            house.Design = next;
            Dirty = true;
        }
        private void Note(string t) { note = t; noteAt = Now; Dirty = true; }
        /// <summary>The pointer went from one place to another with the button down: every block on the way.</summary>
        private void DragPaint(double x0, double y0, double x1, double y1)
        {
            int n = 1 + (int)(Math.Max(Math.Abs(x1 - x0), Math.Abs(y1 - y0)) / 8);
            for (int i = 1; i <= n; i++)
            {
                double x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
                Spot s = spots.Find(delegate(Spot p) { return p.Do == "cell" && p.Has(x, y); });
                if (s != null && y >= ListTop && y < ListTop + ListHigh) PaintCell(s.Value);
            }
        }
        private void EndStroke()
        {
            if (stroke == '\0') return;
            stroke = '\0';
            if (house != null && house.Design != before) tell(Json.Line("t", "house", "rows", house.Design));
            Changed();
        }

        /// <summary>The right button: takes a block of the house away; with a thing in the hand, puts it back.</summary>
        public void MouseRight(double x, double y)
        {
            MouseMove(x, y);
            if (!open) return;
            if (carry != null) { carry = null; Changed(); return; }
            StartStroke(At(over), '.');
        }
        /// <summary>The wheel pressed on a block takes that block, as in the game.</summary>
        public void MousePick(double x, double y)
        {
            MouseMove(x, y);
            Spot s = open ? At(over) : null;
            if (s == null || s.Do != "cell") return;
            char k = Has(s.Row.Design, s.Value / Cols, s.Value % Cols);
            string id = k == 'D' ? "d" : k.ToString();
            if (Block_(s.Row, id) != null) { brush = id; Changed(); }
        }

        /// <summary>A press on a place of these screens; false when it is not one of theirs.</summary>
        private bool PressScreen(Spot s)
        {
            switch (s.Do)
            {
                case "cell":
                    if (keys) { StartStroke(s, Brush(s.Row)[0]); EndStroke(); }
                    return true;
                case "brush": brush = s.Slot.Id; note = null; Changed(); return true;
                case "tab": s.Row.At = s.Value; scroll = 0; carry = null; chosen = -1; Changed(); return true;
                case "bag": carry = carry != null && carry.Id == s.Slot.Id ? null : s.Slot; chosen = -1; Changed(); return true;
                case "hot":
                    if (carry != null) { Put(s.Value, carry); return true; }
                    chosen = chosen == s.Value ? -1 : s.Value; Changed(); return true;
                case "slot": tell(Json.Line("t", "act", "id", "slot." + chosen + "." + s.Key.Substring(5))); chosen = -1; Changed(); return true;
                case "field": typing = s.Row.Id; if (typed.Length == 0) typed = s.Row.Text ?? ""; Changed(); return true;
                case "send": tell(Json.Line("t", "act", "id", s.Row.Id, "text", typed)); typing = null; Changed(); return true;
            }
            return false;
        }
        private void Put(int slot, Slot thing)
        {
            tell(Json.Line("t", "act", "id", "slot." + slot + ".put", "item", thing.Id));
            carry = null; chosen = -1;
            Changed();
        }

        /// <summary>A key on one of these screens; false when it is not theirs.</summary>
        private bool KeyScreen(int vk, bool shift, bool ctrl)
        {
            if (typing != null)
            {
                if (vk == 0x1B) { typing = null; Changed(); return true; }
                if (vk == 0x0D) { tell(Json.Line("t", "act", "id", typing, "text", typed)); typing = null; Changed(); return true; }
                if (vk == 0x08) { if (typed.Length > 0) typed = ctrl ? "" : typed.Substring(0, typed.Length - 1); Changed(); return true; }
                if (ctrl) { if (vk == 0x56) { typed = (Native.Clipboard() ?? "").Replace("\r", " ").Replace("\n", " ").Trim().Trim('"'); if (typed.Length > 400) typed = typed.Substring(0, 400); Changed(); } return true; }
                char k = vk >= 0x41 && vk <= 0x5A ? (char)(shift ? vk : vk + 32) : vk >= 0x30 && vk <= 0x39 ? (char)vk : vk == 0x20 ? ' ' : vk == 0xBA ? ':' : vk == 0xDC || vk == 0xE2 ? '\\' : vk == 0xBE ? '.' : vk == 0xBF ? '/' : vk == 0xBD ? (shift ? '_' : '-') : '\0';
                if (k == '\0') return false;
                typed += k; Changed();
                return true;
            }
            if (vk == 0x1B && carry != null) { carry = null; Changed(); return true; }
            if (ctrl || shift || vk < 0x31 || vk > 0x39 || find.Length > 0) return false;
            // 1 to 9: the game's own keys. On the house, that block; over a thing in the bag, that hotbar slot
            int n = vk - 0x31;
            Section now = Current;
            Row h = now == null ? null : now.Rows.Find(delegate(Row r) { return r.Kind == "house"; });
            if (h != null) { if (n + 1 < h.Slots.Count) { brush = h.Slots[n + 1].Id; note = null; Changed(); } return true; }
            if (now == null || !now.Rows.Exists(delegate(Row r) { return r.Kind == "inv"; })) return false;
            Spot o = At(keys ? focus : over);
            Slot thing = carry ?? (o != null && o.Do == "bag" ? o.Slot : null);
            if (thing == null) return false;
            Put(n, thing);
            return true;
        }

        // ---------- drawing ----------
        /// <summary>One of these screens' rows; returns where the next one starts, or -1 when it is not one of them.</summary>
        private int DrawScreen(Canvas c, Row r, int x, int y, int w)
        {
            switch (r.Kind)
            {
                case "house": return House(c, r, x, y, w);
                case "houses": return Houses(c, r, x, y, w);
                case "bar": return Bar(c, r, x, y, w);
                case "acts": return Acts(c, r, x, y, w);
                case "tabs": return Tabs(c, r, x, y, w);
                case "inv": return Bag(c, r, x, y, w);
                case "grid": return Grid(c, r, x, y, w);
                case "link": case "item": return Item(c, r, x, y, w);
                case "stat": return Stat(c, r, x, y, w);
                case "line": return Line(c, r, x, y, w);
                case "field": return Field(c, r, x, y, w);
            }
            return -1;
        }

        /// <summary>A sunken slot at the game's 18 by 18.</summary>
        private static void Sunk(Canvas c, int x, int y, int w, int h)
        {
            c.Fill(x, y, w, h, 0xFF8B8B8B);
            c.Fill(x, y, w - 1, 1, 0xFF373737); c.Fill(x, y, 1, h - 1, 0xFF373737);
            c.Fill(x + 1, y + h - 1, w - 1, 1, 0xFFFFFFFF); c.Fill(x + w - 1, y + 1, 1, h - 1, 0xFFFFFFFF);
        }
        /// <summary>The game's grey window.</summary>
        private static void Window(Canvas c, int x, int y, int w, int h)
        {
            c.Fill(x + 1, y, w - 2, h, 0xFF000000); c.Fill(x, y + 1, w, h - 2, 0xFF000000);
            c.Fill(x + 1, y + 1, w - 2, h - 2, 0xFFC6C6C6);
            c.Fill(x + 1, y + 1, w - 3, 2, 0xFFFFFFFF); c.Fill(x + 1, y + 1, 2, h - 3, 0xFFFFFFFF);
            c.Fill(x + 2, y + h - 3, w - 3, 2, 0xFF555555); c.Fill(x + w - 3, y + 2, 2, h - 3, 0xFF555555);
        }
        private void Frame(Canvas c, int x, int y, int w, int h, uint rgb) { c.Fill(x, y, w, 1, rgb); c.Fill(x, y + h - 1, w, 1, rgb); c.Fill(x, y + 1, 1, h - 2, rgb); c.Fill(x + w - 1, y + 1, 1, h - 2, rgb); }
        /// <summary>A thing in its slot: its picture, and how many at the bottom right.</summary>
        private void Thing(Canvas c, Slot s, int x, int y)
        {
            Icon(c, s.Pic, x, y, 16);
            if (s.N > 1) { string n = s.N.ToString(); look.Text(c, n, x + 17 - look.Width(n) + 1, y + 9, White); }
        }

        private int House(Canvas c, Row r, int x, int y, int w)
        {
            int roof = Block / 4, ground = Block * 3 / 8;
            int high = roof + High * Block + ground, gx = Game ? x + (w - Cols * Block) / 2 : x + 1, gy = y + roof, steve = gx + Cols * Block + 1;
            string b = Brush(r);
            Spot hovered = null;
            for (int i = 0; i < Cols * High; i++)
            {
                Spot s = Add("cell:" + i, "cell", gx + i % Cols * Block, gy + i / Cols * Block, Block, Block, r);
                s.Value = i; s.InList = true;
                if (Lit(s)) hovered = s;
            }
            if (c != null)
            {
                // the day outside, the ground, and Steve beside his house
                Band(c, x, y, w, high, 0x78A7FF, 0xB9D2FF);
                if (x + w - steve >= Block) Icon(c, "sky.sun", x + w - 30, y + 6, 28);
                Sprite grass = look.Get("tile.grassSide");
                if (grass == null) c.Fill(x, y + high - ground, w, ground, 0xFF5A8F3C);
                else for (int i = 0; i < w; i += Block) { int n = Math.Min(Block, w - i); c.Big(grass, x + i, y + high - ground, n, ground, n * 16 / Block, ground * 16 / Block); }
                Sprite man = look.Get("ent.steveFront");
                if (man != null && x + w - steve >= Block) c.Big(man, steve - 1, y + high - ground - Block * 2, Block, Block * 2, 16, 32);
                for (int i = 0; i <= Cols; i++) c.Fill(gx + i * Block, gy, 1, High * Block, Canvas.Argb(0x38, 255, 255, 255));
                for (int i = 0; i < High; i++) c.Fill(gx, gy + i * Block, Cols * Block, 1, Canvas.Argb(0x38, 255, 255, 255));
                for (int i = 0; i < Cols * High; i++) Tile(c, r, Has(r.Design, i / Cols, i % Cols), gx + i % Cols * Block, gy + i / Cols * Block, 255);
                if (hovered != null && stroke == '\0')
                {
                    // the block that would go there, pale, in the game's dark outline
                    int hx = hovered.X, hy = hovered.Y;
                    if (b != "." && Has(r.Design, hovered.Value / Cols, hovered.Value % Cols) != b[0])
                    {
                        Tile(c, r, b[0], hx, hy, 170);
                        if (b == "d" && hovered.Value >= Cols) Tile(c, r, 'D', hx, hy - Block, 170);
                    }
                    Frame(c, hx, hy, Block, Block, 0xFF000000); Frame(c, hx + 1, hy + 1, Block - 2, Block - 2, Canvas.Argb(0x90, 255, 255, 255));
                }
                Frame(c, x, y, w, high, 0xFF000000);
            }
            // the blocks, one row of slots; the chosen one in white, as in the hotbar
            y += high + 3;
            int left = x + (w - r.Slots.Count * Side) / 2;
            if (c != null) Window(c, left - 5, y, r.Slots.Count * Side + 10, Side + 8);
            Slot named = Block_(r, b);
            for (int i = 0; i < r.Slots.Count; i++)
            {
                Slot k = r.Slots[i];
                Spot s = Add("brush:" + k.Id, "brush", left + i * Side, y + 4, Side, Side, r);
                s.Slot = k; s.InList = true;
                if (Lit(s)) named = k;
                if (c == null) continue;
                Sunk(c, s.X, s.Y, Side, Side);
                Icon(c, k.Pic, s.X + 1, s.Y + 1, 16);
                if (Lit(s)) c.Fill(s.X + 1, s.Y + 1, 16, 16, Canvas.Argb(0x80, 255, 255, 255));
                if (r.Held && k.Id != ".") { int n = Math.Max(0, k.N - Used(r.Design, k.Id[0])); string t = n.ToString(); look.Text(c, t, s.X + 18 - look.Width(t), s.Y + 10, n == 0 ? 0xFF5555 : White); }
                if (k.Id == b) { Frame(c, s.X - 1, s.Y - 1, Side + 2, Side + 2, 0xFFFFFFFF); Frame(c, s.X, s.Y, Side, Side, 0xFFFFFFFF); }
                Ring(c, s);
            }
            y += Side + 12;
            if (c != null)
            {
                bool said = note != null && Now - noteAt < 4000;
                string name = named == null ? "" : named.Name, hint = "Right-click: take away";
                look.Text(c, said ? Cut(note, w - 4) : name, x + 2, y, said ? Gold : White);
                if (!said && look.Width(name) + look.Width(hint) + 12 < w) look.Text(c, hint, x + w - 2 - look.Width(hint), y, Dim);
            }
            return y + 14;
        }
        private void Tile(Canvas c, Row r, char k, int x, int y, uint light)
        {
            string name;
            if (k == '.' || !r.Tiles.TryGetValue(k.ToString(), out name)) return;
            Sprite s = look.Get(name);
            if (s != null) c.Big(light < 255 ? s.Faint(light) : s, x, y, Block, Block, s.W, Math.Min(s.H, s.W));
        }

        /// <summary>Houses ready made, four beside each other, each drawn as it will stand.</summary>
        private int Houses(Canvas c, Row r, int x, int y, int w)
        {
            const int across = 4, cell = 8;
            int each = (w - (across - 1) * 3) / across, high = High * cell + 9;
            for (int i = 0; i < r.Cards.Count; i++)
            {
                Card k = r.Cards[i];
                Spot b = Add("card:" + r.Id + ":" + k.Id, "card", x + i % across * (each + 3), y + i / across * (high + 17), each, high + 14, r);
                b.Card = k; b.InList = true; b.Tip = k.Say.Length > 0 ? k.Say : null;
                if (c == null) continue;
                bool on = r.Design != null && k.Pic == house_(r);
                c.Fill(b.X, b.Y, each, high, on ? 0xFFFFFFFF : Lit(b) ? 0xFFFFFFFF : 0xFF000000);
                Band(c, b.X + 1, b.Y + 1, each - 2, high - 2, 0x78A7FF, 0xB9D2FF);
                c.Fill(b.X + 1, b.Y + high - 4, each - 2, 3, 0xFF5A8F3C);
                int left = b.X + (each - Cols * cell) / 2, top = b.Y + 4;
                for (int n = 0; n < Cols * High; n++)
                {
                    char ch = Has(k.Pic, n / Cols, n % Cols);
                    string name;
                    if (ch == '.' || !r.Tiles.TryGetValue(ch.ToString(), out name)) continue;
                    Sprite s = look.Get(name);
                    if (s != null) c.Shrink(s, left + n % Cols * cell, top + n / Cols * cell, cell, cell);
                }
                Label(c, k.Name, b.X + each / 2, b.Y + high + 3, each, on ? Green : Lit(b) ? White : Soft);
                Ring(c, b);
            }
            return y + (r.Cards.Count + across - 1) / across * (high + 17) + 4;
        }
        /// <summary>The design on the front now (a stroke not told yet too).</summary>
        private string house_(Row of)
        {
            Section now = Current;
            Row h = now == null ? null : now.Rows.Find(delegate(Row r) { return r.Kind == "house"; });
            return h == null ? of.Design : h.Design;
        }

        /// <summary>How far something is, on the game's green bar.</summary>
        private int Bar(Canvas c, Row r, int x, int y, int w)
        {
            if (c != null)
            {
                Sprite back = look.Get("xp.background"), full = look.Get("xp.progress");
                int wide = Math.Min(182, w), left = x + (w - wide) / 2, n = r.Of < 1 ? 0 : wide * Math.Min(r.At, r.Of) / r.Of;
                look.Centre(c, r.Name, x + w / 2, y + 2, r.Of > 0 && r.At >= r.Of ? Green : White);
                if (back != null && full != null) { c.Part(back, left, y + 13, wide, 5); c.Part(full, left, y + 13, n, 5); }
                else { c.Fill(left, y + 13, wide, 5, 0xFF2B2B2B); c.Fill(left, y + 13, n, 5, 0xFF7CFC5A); }
            }
            return y + 23;
        }

        /// <summary>Buttons beside each other; the one that matters most is green.</summary>
        private int Acts(Canvas c, Row r, int x, int y, int w)
        {
            int n = Math.Max(1, r.Cards.Count), each = (w - (n - 1) * 3) / n;
            for (int i = 0; i < r.Cards.Count; i++)
            {
                Card k = r.Cards[i];
                Spot b = Add("card:" + r.Id + ":" + k.Id, "card", x + i * (each + 3), y + 1, each, 20, r);
                b.Card = k; b.InList = true; b.Off = k.Off; b.Tip = k.Say.Length > 0 ? k.Say : null;
                Stone(c, b, k.Name, k.On && !k.Off);
                if (c != null) Ring(c, b);
            }
            return y + 24;
        }

        private int Tabs(Canvas c, Row r, int x, int y, int w)
        {
            int all = 0, lx = x;
            foreach (string v in r.Values) all += look.Width(v);
            int spare = Math.Max(0, w - all) / Math.Max(1, r.Values.Length);
            for (int i = 0; i < r.Values.Length; i++)
            {
                int each = i == r.Values.Length - 1 ? x + w - lx : look.Width(r.Values[i]) + spare;
                Spot b = Add("tab:" + r.Id + ":" + i, "tab", lx, y, each, 20, r);
                b.Value = i; b.InList = true;
                bool on = r.At == i;
                if (c != null)
                {
                    c.Fill(b.X, b.Y, each, 20, on ? Canvas.Argb(0x50, 255, 255, 255) : Lit(b) ? Canvas.Argb(0x28, 255, 255, 255) : Canvas.Argb(0x60, 0, 0, 0));
                    c.Fill(b.X, b.Y + 18, each, 2, on ? 0xFFFFFFFF : Canvas.Argb(0x50, 255, 255, 255));
                    Label(c, r.Values[i], b.X + each / 2, b.Y + 6, each - 2, on ? White : Soft);
                    Ring(c, b);
                }
                lx += each;
            }
            return y + 26;
        }

        // ---------- his things ----------
        /// <summary>One slot of a window: lit under the pointer as in the game, its name at once.</summary>
        private void Place(Canvas c, Spot s, Slot k, bool sunk)
        {
            s.InList = true; s.Slot = k;
            if (k.Name.Length > 0) { s.Tip = k.Name; s.Quick = true; s.More = k.Say; }
            if (c == null) return;
            if (sunk) Sunk(c, s.X, s.Y, Side, Side);
            bool held = carry != null && s.Do == "bag" && carry.Id == k.Id;
            if (k.Pic.Length > 0 && !held) Thing(c, k, s.X + 1, s.Y + 1);
            if (k.Pin) { c.Fill(s.X + 1, s.Y + 1, 4, 1, 0xFFFFAA00); c.Fill(s.X + 1, s.Y + 1, 1, 4, 0xFFFFAA00); }
            if (Lit(s)) c.Fill(s.X + 1, s.Y + 1, 16, 16, Canvas.Argb(0x80, 255, 255, 255));
            if (s.Do == "hot" && s.Value == chosen) Frame(c, s.X - 1, s.Y - 1, Side + 2, Side + 2, 0xFFFFFFFF);
            Ring(c, s);
        }
        private int Bag(Canvas c, Row r, int x, int y, int w)
        {
            const int wide = 176, high = 166;
            int wx = x + (w - wide) / 2;
            Sprite win = look.Get("window.inventory");
            if (c != null)
            {
                if (win != null) c.Part(win, wx, y, wide, high);
                else
                {
                    Window(c, wx, y, wide, high);
                    c.Fill(wx + 26, y + 8, 49, 70, 0xFF000000);
                    for (int i = 0; i < 4; i++) Sunk(c, wx + 7, y + 7 + i * Side, Side, Side);
                    for (int i = 0; i < 4; i++) Sunk(c, wx + 97 + i % 2 * Side, y + 17 + i / 2 * Side, Side, Side);
                    Sunk(c, wx + 153, y + 27, Side, Side);
                }
                Sprite man = look.Get("ent.steveFront");
                if (man != null) c.Big(man, wx + 34, y + 11, 32, 64, 16, 32);
                look.Plain(c, "Crafting", wx + 97, y + 8, 0xFF404040);
            }
            for (int i = 0; i < 27; i++)
            {
                if (i >= r.Slots.Count) { if (c != null && win == null) Sunk(c, wx + 7 + i % 9 * Side, y + 83 + i / 9 * Side, Side, Side); continue; }
                Place(c, Add("bag:" + i, "bag", wx + 7 + i % 9 * Side, y + 83 + i / 9 * Side, Side, Side, r), r.Slots[i], win == null);
            }
            for (int i = 0; i < r.Hot.Count; i++)
            {
                Spot s = Add("hot:" + i, "hot", wx + 7 + i * Side, y + 141, Side, Side, r);
                s.Value = i;
                Place(c, s, r.Hot[i], win == null);
            }
            y += high + 5;
            // what a press does next, in the same place whatever it is
            if (carry != null)
            {
                if (c != null) { look.Centre(c, "Now press a slot of the hotbar", x + w / 2, y + 2, White); look.Centre(c, "It stays there. Esc puts it back", x + w / 2, y + 13, Soft); }
            }
            else if (chosen >= 0 && chosen < r.Hot.Count)
            {
                Slot k = r.Hot[chosen];
                if (c != null) look.Centre(c, Cut("Slot " + (chosen + 1) + ": " + (k.Name.Length > 0 ? k.Name : "empty"), w), x + w / 2, y, White);
                string[] id = { "pin", "steve", "empty" }, say = { "Keep it here", "Steve picks", "Keep it empty" };
                int each = (w - 6) / 3;
                for (int i = 0; i < 3; i++)
                {
                    Spot b = Add("slot:" + id[i], "slot", x + i * (each + 3), y + 12, each, 20, r);
                    b.InList = true; b.Off = i == 0 && (k.Pin || k.Pic.Length == 0) || i == 1 && !k.Pin;
                    Stone(c, b, say[i], false);
                }
            }
            else if (c != null) { look.Centre(c, "Press a thing, then a slot of the hotbar", x + w / 2, y + 2, Soft); look.Centre(c, "Or point at it and press 1 to 9, as in the game", x + w / 2, y + 13, Dim); }
            return y + 37;
        }
        /// <summary>A chest: its name and its slots in the game's window.</summary>
        private int Grid(Canvas c, Row r, int x, int y, int w)
        {
            int lines = Math.Max(1, (r.Slots.Count + 8) / 9), wide = 176, high = 17 + lines * Side + 7, wx = x + (w - wide) / 2;
            if (c != null) { Window(c, wx, y, wide, high); look.Plain(c, r.Name, wx + 8, y + 6, 0xFF404040); }
            for (int i = 0; i < lines * 9; i++)
            {
                int sx = wx + 7 + i % 9 * Side, sy = y + 16 + i / 9 * Side;
                if (i < r.Slots.Count) Place(c, Add(r.Id + ":" + i, "none", sx, sy, Side, Side, r), r.Slots[i], true);
                else if (c != null) Sunk(c, sx, sy, Side, Side);
            }
            return y + high + 6;
        }

        // ---------- plain lists ----------
        private int Item(Canvas c, Row r, int x, int y, int w)
        {
            Spot b = null;
            if (r.Id.Length > 0) { b = Add("act:" + r.Id, r.Kind == "link" ? "link" : "act", x, y, w, 24, r); b.InList = true; }
            if (c != null)
            {
                bool lit = b != null && Lit(b);
                c.Fill(x, y, w, 24, Canvas.Argb((uint)(lit ? 0x40 : Game ? 0 : 0x12), 255, 255, 255));
                Icon(c, r.Pic, x + 4, y + 4, 16);
                bool two = !string.IsNullOrEmpty(r.Say);
                look.Text(c, Cut(r.Name, w - 32), x + 26, y + (two ? 3 : 8), White);
                if (two) look.Text(c, Cut(r.Say, w - 32), x + 26, y + 13, Soft);
                if (b != null) Ring(c, b);
            }
            return y + 26;
        }
        private int Stat(Canvas c, Row r, int x, int y, int w)
        {
            if (Game && r.Values.Length == 1 && !r.Head && w > 240) { x += (w - 240) / 2; w = 240; } // (the game's own list is narrow)
            if (c != null)
            {
                int right = x + w - 4, wide = r.Values.Length > 1 ? 46 : 0;
                uint shade = Game && r.At % 2 == 1 ? 0xBABABA : White;
                if (!r.Head && !Game) c.Fill(x, y, w, 14, Canvas.Argb((uint)(r.At % 2 == 0 ? 0x18 : 0x0A), 255, 255, 255));
                int text = x + 4;
                if (r.Pic.Length > 0) { Icon(c, r.Pic, x + 2, y + 1, 12); text += 14; }
                for (int i = r.Values.Length - 1; i >= 0; i--)
                {
                    int vw = look.Width(r.Values[i]);
                    look.Text(c, r.Values[i], right - vw, y + 3, r.Head ? Soft : shade);
                    right -= wide > 0 ? wide : vw + 6;
                }
                look.Text(c, Cut(r.Name, right - text), text, y + 3, r.Head ? Yellow : Game ? shade : Soft);
            }
            return y + 14;
        }
        private int Line(Canvas c, Row r, int x, int y, int w)
        {
            List<string> lines = look.Wrap(r.Name, w - 4 - r.At);
            if (!r.Head && r.At == 0) y += 3;
            for (int i = 0; i < lines.Count && c != null; i++) look.Text(c, lines[i], x + 2 + r.At, y + i * 10, r.Head ? White : Soft);
            return y + lines.Count * 10 + (r.Head ? 3 : 2);
        }
        private int Field(Canvas c, Row r, int x, int y, int w)
        {
            int side = Math.Max(46, look.Width(r.Button) + 14);
            List<string> lines = look.Wrap(r.Say ?? "", w - 12);
            Spot f = Add("field:" + r.Id, "field", x + 6, y + 18 + lines.Count * 10, w - 16 - side, 20, r), b = Add("send:" + r.Id, "send", x + w - 6 - side, f.Y, side, 20, r);
            f.InList = b.InList = true;
            if (c != null)
            {
                bool on = typing == r.Id;
                string t = typed.Length > 0 || on ? typed : r.Text ?? "";
                if (!Game) c.Fill(x, y, w, 44 + lines.Count * 10, Canvas.Argb(0x12, 255, 255, 255));
                look.Text(c, r.Name, x + 6, y + 5, White);
                for (int i = 0; i < lines.Count; i++) look.Text(c, lines[i], x + 6, y + 16 + i * 10, Soft);
                c.Fill(f.X, f.Y, f.W, 20, on || Lit(f) ? 0xFFFFFFFF : 0xFFA0A0A0); c.Fill(f.X + 1, f.Y + 1, f.W - 2, 18, 0xFF000000);
                while (t.Length > 1 && look.Width(t) > f.W - 14) t = t.Substring(1); // (the end of a path says more than its start)
                look.Text(c, on ? t + "_" : t.Length > 0 ? t : "Press here, then paste", f.X + 5, f.Y + 6, on || typed.Length > 0 ? White : Dim);
                Ring(c, f);
            }
            Stone(c, b, r.Button, false);
            return y + 46 + lines.Count * 10;
        }

        /// <summary>What is in the hand goes with the pointer.</summary>
        private void DrawHand(Canvas c) { if (carry != null && mx >= 0) Thing(c, carry, (int)mx - 8, (int)my - 8); }
    }
}
