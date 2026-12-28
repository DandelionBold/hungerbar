// The holidays in the game's own menu: snow falls behind its buttons and lies on them, layer by layer, slowly. The pointer
// that goes along lying snow (over a button's top edge, or the floor) gathers it into a snow block, which goes on with it,
// corner over corner, and takes the snow it passes: it grows. It can be picked up, and dropped on another one: these two,
// each as big as it was made, get their carved pumpkin and are a snow golem. Golems throw snowballs at each other until one
// is left, and that one keeps the hearts it has left.
//
// How big: a column of lying snow is 8 wide, a layer 2 high, and a block's side is the root of the snow in it, 6 to 30. How
// strong: two blocks of 16 make the game's golem of 2 hearts, others as many as they have more or less snow, 1 to 10.
//
// From the game [likely: its code as known]: a snow layer is 2 of a block's 16 pixels, 8 make a block; a snow golem is two
// snow blocks and a carved pumpkin, has 4 health and throws a snowball about every second, up to 10 blocks far; a thing that
// died falls on its side within a second, red, and goes in a puff. There a snowball does not hurt a golem; here each hit
// costs half a heart, so that one of them wins. Blocks of other sizes that roll are not the game's either.
//
// What it costs: the page is drawn only when it changes (Menu.Draw); a picture of the snow is that page copied, with what
// moves put on it, and only the pixels that changed are handed on (Board.cs). At most 20 pictures a second, and none while
// nothing may move, another app is in front, or no menu is open.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

namespace HungerbarOverlay
{
    /// <summary>A text as it was drawn, to be drawn again over what came before it.</summary>
    internal sealed class Said { public string Text; public int X, Y, W, CX, CY, CW, CH; public uint Rgb; }

    internal sealed partial class Menu
    {
        private const int Slim = 8, Layer = 2, Cell = 4;  // a column of lying snow; a layer; how fine the room over a button is known
        private const int Least = 6, Largest = 30;            // a block's side
        private const double LayerMs = 30000, Speed = 300;    // one more layer; how fast a block goes at most, a second
        private const int MostGolems = 8, MostBlocks = 12;
        private const double Pull = 320, Reach = 160;                   // game pixels: a second a second; a throw
        private const uint Snowy = 0xF1FAFA;

        /// <summary>Snow on one button's top edge (or the floor): how many layers each column has.</summary>
        private sealed class Bank
        {
            public string Key; public int X, Y, W, Moved; public bool InList, Floor, Seen;
            public int[] High, Most, Cap; public double[] Next;
            /// <summary>The free pixels over it, a number for each Cell: up to the next button or words; up to the next button.</summary>
            public int[] Free, Clear;
        }
        /// <summary>A block (0), a golem (1), a carved pumpkin on its way down (2), a snowball in the air (3), one that was dropped (4).</summary>
        private sealed class Body
        {
            public int Kind, Dir, Life, Max; public double X, Y, Vx, Vy; public bool Rest, Fought;
            /// <summary>A block's side (a golem's lower one), and the side of the golem's upper one.</summary>
            public int Size = 16, Head = 16;
            /// <summary>The snow in a block, in pixels. Where it lay flat last, how many quarters it has turned, and that it is on its way.</summary>
            public double Snow, Flat; public int Turns; public bool Rolls;
            public string On; public Body Under, Top, By;
            public double Born, PairAt, ThrowAt, HurtAt = -9999, DiedAt = -1, WonAt = -1, WalkTo = double.NaN, WaitTo;
            /// <summary>Half of the width it stands on, its height, and the room it needs over it.</summary>
            public double Half { get { return Kind == 1 ? Math.Max(6, Size / 2.0) : Size / 2.0; } }
            public int Tall { get { return Kind == 1 ? Low(Size) + Mid(Head) + Pumpkin(Head) - 2 : Size; } }
            public int Need { get { return Kind == 1 ? Tall - 2 : Size; } }
        }
        // (in the game's golem of two blocks of 16: cubes of 12 and 10, the pumpkin 10)
        private static int Low(int size) { return (size * 3 + 2) / 4; }
        private static int Mid(int size) { return (size * 5 + 4) / 8; }
        private static int Pumpkin(int size) { return Math.Max(6, Mid(size)); }
        private struct Puff { public double X, Y, Vx, Vy, Born, Life; public int Size; public bool Cloud; }
        private sealed class Flake { public double X, Y, V, Turn; public int Size; public uint C; }
        /// <summary>The snow of one page, kept while the menu is open.</summary>
        private sealed class Drift
        {
            public readonly Dictionary<string, Bank> Banks = new Dictionary<string, Bank>();
            public readonly List<Body> Things = new List<Body>();
        }

        [DllImport("user32.dll")] private static extern bool SystemParametersInfoW(uint what, uint a, out int value, uint b);
        /// <summary>Windows' own "show animations".</summary>
        private static bool Animated { get { int on; return !SystemParametersInfoW(0x1042, 0, out on, 0) || on != 0; } }

        private bool snowOn, snowLive;
        private double snowPace = 1, clock;                              // clock: ms of snowfall since the menu opened
        private long tickAt = -1;
        private Dictionary<string, Drift> drifts = new Dictionary<string, Drift>();
        private readonly List<Flake> flakes = new List<Flake>();
        private readonly List<Puff> puffs = new List<Puff>();
        private readonly List<int[]> covers = new List<int[]>();         // where something stands before the page's words
        private uint[] bare = new uint[0];                               // the page's ground alone: snow falls only there
#if OVERLAY_TEST
        private Random dice = new Random(7);
#else
        private Random dice = new Random();
#endif
        private Body held, pressed; private Bank pressedOn; private double pressX, pressY;
        // the block the pointer leads along `ledOn`, or where on it the pointer came to its snow
        private Body rolling; private bool leads; private string ledOn; private double ledFrom, ledOff, ledTo, ledAt;
        private Dictionary<int, Sprite> figures;
        /// <summary>How many screen pixels a game pixel is.</summary>
        public int Grain = 3;
        /// <summary>Only what moves has changed: the page is as it was.</summary>
        public bool SnowDirty;

        public void SetSnow(bool on, bool live, bool anyway, bool slow)
        {
            snowOn = on; snowLive = live && (anyway || Animated); snowPace = slow ? 0.5 : 1;
            if (!on) ForgetSnow();
            Dirty = true;
        }
        private void ForgetSnow() { drifts.Clear(); flakes.Clear(); puffs.Clear(); held = pressed = null; pressedOn = null; clock = 0; tickAt = -1; StopRoll(); }

        /// <summary>It snows on the page that is open.</summary>
        public bool Snows { get { return snowOn && Game && open && look != null && roll == null && ask == null && link == null && PageOf(page) != null; } }
        /// <summary>How long until its next picture; 0: nothing moves.</summary>
        public int SnowStep { get { return !Snows || !snowLive ? 0 : Lively ? 50 : 66; } }
        private bool Lively
        {
            get
            {
                if (held != null || leads || puffs.Count > 0) return true;
                foreach (Body t in Field_.Things) if (!t.Rest || t.Kind != 0 || t.PairAt > 0 || t.Rolls) return true;
                return false;
            }
        }
        private Drift Field_ { get { Drift d; if (!drifts.TryGetValue(page, out d)) drifts[page] = d = new Drift(); return d; } }

        // ---------- where it can lie and stand ----------
        /// <summary>The page's ground was drawn, and nothing else yet.</summary>
        private void Bare(Canvas c, int x, int y, int w, int h)
        {
            if (!Snows) return;
            if (bare.Length != c.Px.Length) bare = new uint[c.Px.Length];
            for (int j = Math.Max(0, y); j < Math.Min(c.H, y + h); j++) Array.Copy(c.Px, j * c.W + x, bare, j * c.W + x, Math.Min(w, c.W - x));
        }
        private static bool Lies(Spot s) { return s.H == Stone_ && s.W >= Stone_; }

        /// <summary>After the page was drawn: its buttons, and the room over each.</summary>
        private void Seat(List<Said> said)
        {
            Drift d = Field_;
            foreach (Bank b in d.Banks.Values) b.Seen = false;
            foreach (Spot s in spots) if (Lies(s)) Measure(said, BankAt(d, s.Key, s.X, s.Y, s.W, s.InList));
            // (no flake beside a letter either: it would look like a part of it)
            foreach (Said t in said)
                for (int j = Math.Max(0, t.Y - 2); j < Math.Min(H, t.Y + 11); j++) for (int i = Math.Max(0, t.X - 2); i < Math.Min(W, t.X + t.W + 2); i++) bare[j * W + i] = 1;
            Bank f = BankAt(d, "floor", 0, H, W, false);
            f.Floor = true;
            Measure(said, f);
            for (int i = 0; i < f.Cap.Length; i++) f.Cap[i] = 1;
            // what stood on a button goes with it; what lost it, or its room, falls (which may take one away: a copy is walked)
            foreach (Body t in new List<Body>(d.Things))
            {
                if (!t.Rest || t.Under != null || t.Kind > 1) continue;
                Bank b = On(d, t);
                // (a row of a list takes it along, also out of sight)
                if (b != null && b.InList) { if (b.Seen) { t.X += b.Moved; t.Flat += b.Moved; t.Y = b.Y; } continue; }
                if (b != null && b.Seen)
                {
                    t.X += b.Moved; t.Flat += b.Moved; t.Y = b.Y;
                    if (t.Rolls || Fits(b, t.X, t.Half, t.Need, true)) continue;
                    double x = Near(b, t.X, t.Half, t.Need);
                    if (Math.Abs(x - t.X) <= 40) { t.X = t.Flat = x; continue; }
                }
                t.Rest = t.Rolls = false; t.On = null; t.Vy = 0; t.Y = Math.Min(t.Y, H - 1);
                if (!snowLive) Settle(d, t);
            }
            foreach (Body t in d.Things) if (t.Under != null && t.Kind == 0) { t.X = t.Flat = t.Under.X; t.Y = t.Under.Y - t.Under.Size; }
        }
        private static Bank On(Drift d, Body t) { Bank b; return t.On != null && d.Banks.TryGetValue(t.On, out b) ? b : null; }
        /// <summary>The room over a button, and how high the snow may lie there.</summary>
        private void Measure(List<Said> said, Bank b)
        {
            for (int k = 0; k < b.Free.Length; k++)
            {
                int x0 = b.X + k * Cell, x1 = Math.Min(b.X + b.W, x0 + Cell);
                b.Clear[k] = Room(null, b.Y, x0, x1, 2, 1);
                b.Free[k] = Math.Min(b.Clear[k], Room(said, b.Y, x0, x1, 2, 1));
            }
            for (int i = 0; i < b.Cap.Length; i++) b.Cap[i] = Math.Max(0, Math.Min(8, Math.Min(b.Free[i * 2], b.Free[Math.Min(b.Free.Length - 1, i * 2 + 1)]) / Layer));
        }
        /// <summary>There is room on it for something so wide and high, words over it or not.</summary>
        private static bool Fits(Bank b, double x, double half, int need, bool words)
        {
            if (x - half < b.X - 0.01 || x + half > b.X + b.W + 0.01) return false;
            int[] room = words ? b.Free : b.Clear;
            for (int k = Math.Max(0, (int)((x - half - b.X + 0.01) / Cell)); k < room.Length && b.X + k * Cell < x + half - 0.01; k++) if (room[k] < need) return false;
            return true;
        }
        /// <summary>The nearest place on it with that room; NaN: none.</summary>
        private static double Near(Bank b, double x, double half, int need)
        {
            x = Between(x, b.X + half, b.X + b.W - half);
            for (int k = 0; k <= b.W; k += 2)
            {
                if (Fits(b, x + k, half, need, true)) return x + k;
                if (Fits(b, x - k, half, need, true)) return x - k;
            }
            return double.NaN;
        }
        /// <summary>How far it can walk there, to the left and to the right.</summary>
        private static bool Span(Bank b, Body t, out double x0, out double x1)
        {
            x0 = x1 = t.X;
            if (b == null || !b.Seen || !Fits(b, t.X, t.Half, t.Need, true)) return false;
            int a = Math.Max(0, Math.Min(b.Free.Length - 1, (int)(t.X - b.X) / Cell)), z = a;
            while (a > 0 && b.Free[a - 1] >= t.Need) a--;
            while (z < b.Free.Length - 1 && b.Free[z + 1] >= t.Need) z++;
            x0 = b.X + a * Cell + t.Half; x1 = Math.Min(b.X + b.W, b.X + (z + 1) * Cell) - t.Half;
            return true;
        }
        private static double Between(double v, double lo, double hi) { return hi < lo ? (lo + hi) / 2 : Math.Max(lo, Math.Min(hi, v)); }
        /// <summary>The free pixels over a line, up to the nearest button (and `into` of it: its lower edge) or words.</summary>
        private int Room(List<Said> said, int y, int x0, int x1, int into, int shy)
        {
            int room = 999;
            foreach (Spot o in spots)
            {
                int end = o.InList ? Math.Min(o.Y + o.H, ListTop + ListHigh) : o.Y + o.H;
                if (end <= y && end > o.Y && o.X < x1 && o.X + o.W > x0) room = Math.Min(room, y - end + into);
            }
            if (said != null) foreach (Said t in said)
            {
                int end = Math.Min(t.Y + 9, t.CY + t.CH);
                if (end <= y && end > t.Y && t.X - 2 < x1 && t.X + t.W + 2 > x0) room = Math.Min(room, y - end - shy);
            }
            return Math.Min(room, y);
        }
        private Bank BankAt(Drift d, string key, int x, int y, int w, bool inList)
        {
            Bank b;
            if (!d.Banks.TryGetValue(key, out b) || b.W != w)
            {
                int n = (w + Slim - 1) / Slim;
                b = new Bank { Key = key, W = w, X = x, High = new int[n], Most = new int[n], Cap = new int[n], Next = new double[n], Free = new int[(w + Cell - 1) / Cell], Clear = new int[(w + Cell - 1) / Cell] };
                double a = dice.NextDouble() * 6;
                for (int i = 0; i < n; i++)
                {
                    int edge = Math.Min(i, n - 1 - i);
                    b.Most[i] = Math.Max(1, Math.Min(8, (int)Math.Round(4.8 + 2 * Math.Sin(a + i * 0.55) + 1.2 * Math.Sin(a * 3 + i * 1.7)) - (edge == 0 ? 2 : edge == 1 ? 1 : 0)));
                    // (a thin cover lies there already: none, one layer, here and there two)
                    b.High[i] = Math.Max(0, Math.Min(2, (int)Math.Round(0.85 + 0.6 * Math.Sin(a + i * 0.55) + 0.45 * Math.Sin(a * 3 + i * 1.7))));
                    b.Next[i] = LayerMs * dice.NextDouble();
                }
                d.Banks[key] = b;
                // (it snowed on this page too while the person was on another)
                for (int i = 0; i < n; i++) while (b.Next[i] <= clock && b.High[i] < b.Most[i]) { b.High[i]++; b.Next[i] += Wait(); }
                if (!snowLive) for (int i = 0; i < n; i++) b.High[i] = b.Most[i];
            }
            b.Moved = x - b.X; b.X = x; b.Y = y; b.InList = inList; b.Seen = true;
            return b;
        }
        /// <summary>The time a column takes for its next layer.</summary>
        private double Wait() { return LayerMs * (0.7 + 0.6 * dice.NextDouble()); }

        // ---------- what happens ----------
        /// <summary>What passed since the last picture.</summary>
        private void Tick(double ms)
        {
            Drift d = Field_;
            clock += ms;
            double s = ms / 1000;
            foreach (Bank b in d.Banks.Values)
                for (int i = 0; i < b.High.Length; i++)
                    if (clock >= b.Next[i]) { if (b.High[i] < Math.Min(b.Most[i], Math.Max(1, b.Cap[i]))) b.High[i]++; b.Next[i] = clock + Wait(); }
            Fall(s);
            Lead(d, s);
            for (int i = d.Things.Count - 1; i >= 0; i--)
            {
                if (i >= d.Things.Count) continue;
                Body t = d.Things[i];
                if (t == held) continue;
                if (t.Kind == 3) Fly(d, t, s);
                else if (!t.Rest) Drop(d, t, s);
                else if (t.Kind == 1) { if (t.DiedAt >= 0) { if (clock - t.DiedAt > 1000) Gone(d, t); } else Mind(d, t, s); }
                else if (t.Kind == 4 && clock - t.Born > 2600) { d.Things.Remove(t); Crumbs(t.X, t.Y - 2, 3); }
                else if (t.Kind == 0 && t.PairAt > 0 && clock >= t.PairAt) Crown(d, t);
                else if (t.Kind == 2 && clock >= t.PairAt) Awake(d, t);
            }
            for (int i = puffs.Count - 1; i >= 0; i--)
            {
                Puff p = puffs[i];
                if (clock - p.Born > p.Life) { puffs.RemoveAt(i); continue; }
                if (!p.Cloud) p.Vy += Pull * s;
                p.X += p.Vx * s; p.Y += p.Vy * s;
                puffs[i] = p;
            }
        }

        private void Fall(double s)
        {
            int want = Math.Min(420, W * H / 500);
            while (flakes.Count < want)
            {
                int k = flakes.Count % 20;
                // (near ones are bigger, brighter and faster: a cross of 5 pixels, a square of 4, single ones)
                int size = k < 3 ? 3 : k < 10 ? 2 : 1; bool faint = k > 15;
                flakes.Add(new Flake { X = dice.Next(W), Y = dice.NextDouble() * H, Size = size, V = (size == 3 ? 24 : size == 2 ? 18 : faint ? 10 : 13) * (0.85 + 0.3 * dice.NextDouble()), C = Canvas.Argb(size == 3 ? 240u : size == 2 ? 215u : faint ? 110u : 180u, 255, 255, 255), Turn = dice.NextDouble() * 6 });
            }
            foreach (Flake f in flakes)
            {
                f.Y += f.V * snowPace * s;
                f.Turn += s;
                f.X += Math.Sin(f.Turn) * 3 * s;
                if (f.Y >= H) { f.Y -= H + f.Size; f.X = dice.Next(W); }
            }
        }

        /// <summary>A thing on its way down.</summary>
        private void Drop(Drift d, Body t, double s)
        {
            t.Vy = Math.Min(700, t.Vy + Pull * s);
            t.X += t.Vx * s; t.Flat = t.X; t.Rolls = false;
            double to = t.Y + t.Vy * s, best = double.MaxValue, at = t.X;
            Bank on = null; Body over_ = null;
            if (t.Kind == 2) { over_ = t.Under; best = over_ == null ? t.Y : over_.Y - over_.Size; }
            else
                foreach (Bank b in d.Banks.Values)
                {
                    if (!b.Seen || b.InList || b.Y < t.Y - 0.5 || b.Y >= best) continue;
                    double x = t.Kind == 4 ? t.X : Between(t.X, b.X + t.Half, b.X + b.W - t.Half);
                    if (Math.Abs(x - t.X) <= t.Half + 1 && Fits(b, x, t.Kind == 4 ? 0.5 : t.Half, t.Kind == 4 ? 8 : t.Need, t.Kind != 4)) { best = b.Y; on = b; at = x; }
                }
            if (t.Kind == 0)
                foreach (Body b in d.Things)
                {
                    if (b == t || b.Kind != 0 || !b.Rest || b.Rolls || b.Top != null || b.Under != null || b.Y - b.Size < t.Y - 0.5 || b.Y - b.Size >= best) continue;
                    Bank q = On(d, b);
                    if (Math.Abs(b.X - t.X) < Math.Max(6, (b.Size + t.Size) * 0.375) && q != null && q.Seen && !q.InList) { best = b.Y - b.Size; over_ = b; }
                }
            // no room there: it goes beside, on its way down
            if (on == null && over_ == null)
            {
                Bank near = null; double x = t.X, least = double.MaxValue;
                if (t.Kind <= 1)
                    foreach (Bank b in d.Banks.Values)
                    {
                        if (!b.Seen || b.InList || b.Y < t.Y - 0.5) continue;
                        double a = Near(b, t.X, t.Half, t.Need);
                        if (Math.Abs(a - t.X) < least) { least = Math.Abs(a - t.X); near = b; x = a; }
                    }
                if (near == null) { d.Things.Remove(t); return; }
                t.X = Math.Abs(x - t.X) < 160 * s + 0.5 || to >= near.Y ? x : t.X + Math.Sign(x - t.X) * 160 * s;
                if (to < near.Y) { t.Y = to; return; }
                best = near.Y; on = near; at = x;
            }
            if (to < best) { t.Y = to; return; }
            if (t.Kind == 4 && t.Vy > 60) { t.Y = best; t.Vy = -t.Vy * 0.35; t.Vx *= 0.5; return; }
            t.Y = best; t.Vy = t.Vx = 0; t.Rest = true;
            if (t.Kind == 2) { t.PairAt = clock + 160; Crumbs(t.X, t.Y, 5); return; }
            if (over_ != null)
            {
                t.X = t.Flat = over_.X; t.Under = over_; over_.Top = t;
                over_.PairAt = clock + 420;
                Crumbs(t.X, t.Y, 6);
                return;
            }
            t.On = on.Key; t.X = at;
            if (t.Kind == 0)
            {
                // beside the blocks that lie there, not in them
                for (int n = 0; n < 3; n++)
                    foreach (Body b in d.Things)
                        if (b != t && b.Kind == 0 && b.Rest && b.Under == null && b.On == t.On && Math.Abs(b.X - t.X) < b.Half + t.Half - 0.01)
                        {
                            double by = b.Half + t.Half, x = b.X + (t.X >= b.X ? by : -by);
                            t.X = Fits(on, x, t.Half, t.Need, true) ? x : 2 * b.X - x;
                        }
                if (!Fits(on, t.X, t.Half, t.Need, true)) { double x = Near(on, t.X, t.Half, t.Need); if (!double.IsNaN(x)) t.X = x; }
            }
            t.Flat = t.X;
            if (t.Kind == 1) { t.ThrowAt = Math.Max(t.ThrowAt, clock + 700); t.WaitTo = clock + 600; t.WalkTo = double.NaN; }
            if (t.Kind <= 1) { Tread(d, t); Crumbs(t.X, t.Y, 6); }
        }
        private void Settle(Drift d, Body t)
        {
            for (int i = 0; i < 400 && !t.Rest && d.Things.Contains(t); i++) Drop(d, t, 0.02);
            if (t.Under != null && t.Kind == 0) { Crown(d, t.Under); Body p = d.Things.Find(delegate(Body q) { return q.Kind == 2 && q.Under == t; }); if (p != null) Awake(d, p); }
            puffs.Clear();
        }

        /// <summary>Two blocks stand on each other: their pumpkin comes.</summary>
        private void Crown(Drift d, Body low)
        {
            low.PairAt = 0;
            if (low.Top == null || Golems(d) >= MostGolems) return;
            d.Things.Add(new Body { Kind = 2, Size = low.Top.Size, X = low.X, Y = low.Y - low.Size - low.Top.Size - 34, Under = low.Top, Born = clock });
        }
        private int Golems(Drift d) { int n = 0; foreach (Body t in d.Things) if (t.Kind == 1 && t.DiedAt < 0) n++; return n; }
        /// <summary>The pumpkin sits: a snow golem.</summary>
        private void Awake(Drift d, Body pumpkin)
        {
            Body top = pumpkin.Under, low = top.Under;
            d.Things.Remove(pumpkin); d.Things.Remove(top); d.Things.Remove(low);
            // (its hearts are the snow in it: two blocks of 16 are the game's 2)
            int life = Math.Max(2, Math.Min(20, (int)Math.Round(4.0 * (low.Size * low.Size + top.Size * top.Size) / 512)));
            Body g = new Body { Kind = 1, Size = low.Size, Head = top.Size, Life = life, Max = life, X = low.X, Y = low.Y, On = low.On, Rest = true, Born = clock, ThrowAt = clock + 900 + dice.Next(500), WaitTo = clock + 900 };
            Bank b = On(d, g);
            double x = b == null ? double.NaN : Near(b, g.X, g.Half, g.Need);
            // (too high for this place: beside it, or down to one with the room)
            if (Math.Abs(x - g.X) <= 40) g.X = x; else { g.Rest = false; g.On = null; g.Vy = -70; }
            d.Things.Add(g);
            Cloud(low.X, low.Y - g.Tall * 0.6, 14, Math.Max(4, g.Size * 5 / 8), Math.Max(5, g.Tall / 2));
        }
        private void Gone(Drift d, Body t)
        {
            d.Things.Remove(t);
            Cloud(t.X - 10 * (t.Dir == 0 ? 1 : t.Dir), t.Y - 6, 14, 14, 6);
            for (int i = 0; i < 3; i++) d.Things.Add(new Body { Kind = 4, X = t.X, Y = t.Y - 8, Vx = (i - 1) * 34 + dice.Next(-8, 9), Vy = -70 - dice.Next(30), Born = clock });
            Body left = null; int n = 0;
            foreach (Body g in d.Things) if (g.Kind == 1 && g.DiedAt < 0) { left = g; n++; }
            if (n == 1 && left.Fought) { left.WonAt = clock; left.Fought = false; left.Dir = 0; left.WalkTo = double.NaN; left.WaitTo = clock + 4200; }
        }

        /// <summary>What a golem does: it goes to the nearest other one and throws; alone it walks about.</summary>
        private void Mind(Drift d, Body g, double s)
        {
            double x0, x1;
            if (!Span(On(d, g), g, out x0, out x1)) { g.Rest = false; g.On = null; return; }
            Body foe = null; double least = double.MaxValue;
            foreach (Body o in d.Things)
            {
                if (o == g || o.Kind != 1 || o.DiedAt >= 0 || o == held || !o.Rest) continue;
                double a = Math.Sqrt((o.X - g.X) * (o.X - g.X) + (o.Y - g.Y) * (o.Y - g.Y));
                if (a < least) { least = a; foe = o; }
            }
            double go = 0;
            if (foe != null)
            {
                double dx = foe.X - g.X;
                g.Dir = dx >= 0 ? 1 : -1; g.WonAt = -1;
                if (Math.Abs(dx) > 110) go = g.Dir;
                else if (Math.Abs(dx) < 24 + g.Half + foe.Half && Math.Abs(foe.Y - g.Y) < 8) go = -g.Dir;
                else
                {
                    // a step this way, a step that way
                    if (clock > g.WaitTo) { g.WalkTo = g.X + (dice.Next(2) == 0 ? -1 : 1) * (8 + dice.Next(14)); g.WaitTo = clock + 900 + dice.Next(900); }
                    if (!double.IsNaN(g.WalkTo) && Math.Abs(g.WalkTo - g.X) > 1) go = Math.Sign(g.WalkTo - g.X) * 0.6;
                }
                // (one it cannot come nearer to, on another button, it throws at from where it is)
                bool stuck = go > 0 && g.X >= x1 - 0.5 || go < 0 && g.X <= x0 + 0.5;
                if (clock >= g.ThrowAt && (least <= Reach || stuck || Math.Abs(dx) <= 110)) { Throw(d, g, foe, least); g.ThrowAt = clock + 1000 + dice.Next(350); }
            }
            else if (g.WonAt < 0 || clock > g.WaitTo)
            {
                if (double.IsNaN(g.WalkTo)) { if (clock > g.WaitTo) g.WalkTo = Between(g.X + (dice.Next(2) == 0 ? -1 : 1) * (24 + dice.Next(60)), x0, x1); }
                else if (Math.Abs(g.WalkTo - g.X) < 1) { g.WalkTo = double.NaN; g.WaitTo = clock + 1500 + dice.Next(2500); g.Dir = 0; }
                else { go = Math.Sign(g.WalkTo - g.X) * 0.7; g.Dir = Math.Sign(go); }
            }
            if (go != 0) { g.X = Between(g.X + go * 26 * s, x0, x1); Tread(d, g); }
        }
        /// <summary>One layer of snow lies where a golem stands or walks: pressed down, or left by it. A block presses it down.</summary>
        private static void Tread(Drift d, Body t)
        {
            Bank b = On(d, t);
            if (b == null) return;
            for (int i = Math.Max(0, (int)(t.X - t.Half + 2 - b.X) / Slim); i <= Math.Min(b.High.Length - 1, (int)(t.X + t.Half - 2 - b.X) / Slim); i++) b.High[i] = t.Kind == 1 ? 1 : Math.Min(1, b.High[i]);
        }
        private void Throw(Drift d, Body g, Body foe, double far)
        {
            double x = g.X + g.Dir * g.Size * 0.375, y = g.Y - g.Tall * 0.63, tx = foe.X + (dice.NextDouble() - 0.5) * 22, ty = foe.Y - foe.Tall * 0.47 + (dice.NextDouble() - 0.5) * (30 + foe.Tall * 0.67), time = Math.Max(0.35, far / 190);
            d.Things.Add(new Body { Kind = 3, X = x, Y = y, Vx = (tx - x) / time, Vy = (ty - y) / time - 190 * time / 2, By = g, On = foe.On, Born = clock });
        }
        private void Fly(Drift d, Body b, double s)
        {
            // (in short steps, so it cannot pass through anybody)
            for (int n = 0; n < 4; n++)
            {
                double p = s / 4, y0 = b.Y;
                b.Vy += 190 * p; b.X += b.Vx * p; b.Y += b.Vy * p;
                bool stop = b.X < -8 || b.X > W + 8 || b.Y > H + 8;
                if (!stop)
                    foreach (Body o in d.Things)
                    {
                        if (o == b.By || o == held || o.Kind > 1 || o.DiedAt >= 0) continue;
                        if (Math.Abs(o.X - b.X) > o.Half + 1 || b.Y > o.Y || b.Y < o.Y - o.Tall) continue;
                        if (o.Kind == 1) Hit(d, o, b);
                        stop = true;
                        Crumbs(b.X, b.Y, 6);
                        break;
                    }
                if (!stop && b.Vy > 0) foreach (Bank l in d.Banks.Values) if (l.Seen && (l.Key == b.On || l.Floor) && b.X >= l.X && b.X <= l.X + l.W && y0 < l.Y && b.Y >= l.Y) { stop = true; Crumbs(b.X, l.Y, 5); break; }
                if (stop) { d.Things.Remove(b); return; }
            }
        }
        private void Hit(Drift d, Body g, Body ball)
        {
            // (a ball that was still in the air does not take the last one of a fight: somebody always wins)
            if (g.Life > 1 || Golems(d) > 1) g.Life--;
#if OVERLAY_TEST
            if (Unhurt && g.Life < 1) g.Life = 1;
#endif
            g.HurtAt = clock; g.Fought = true; ball.By.Fought = true;
            double x0, x1;
            if (g.Rest && Span(On(d, g), g, out x0, out x1)) g.X = Between(g.X + Math.Sign(ball.Vx) * 6, x0, x1);
            if (g.Life <= 0) { g.DiedAt = clock; if (pressed == g) pressed = null; }
        }

        // ---------- a block that rolls ----------
        private static int SideOf(double snow) { return Math.Max(Least, Math.Min(Largest, (int)Math.Sqrt(snow + 0.01))); }
        /// <summary>The way there is free: the button goes on, no other one is over it that low, and no block lies there.</summary>
        private static bool Way(Drift d, Bank b, Body t, double x, int size)
        {
            if (!Fits(b, x, size / 2.0, size, false)) return false;
            foreach (Body o in d.Things)
                if (o != t && o.Kind == 0 && o.Rest && o.Under == null && o.On == b.Key && Math.Abs(o.X - x) < (o.Size + size) / 2.0 - 0.01 && Math.Abs(o.X - x) < Math.Abs(o.X - t.X)) return false;
            return true;
        }
        /// <summary>The blocks on their way: the one the pointer leads goes after it; one it left goes on to its next flat side.</summary>
        private void Lead(Drift d, double s)
        {
            if (rolling != null && (!rolling.Rest || rolling.Top != null || !d.Things.Contains(rolling))) StopRoll();
            for (int i = 0; i < d.Things.Count; i++)
            {
                Body t = d.Things[i];
                bool led = t == rolling && leads;
                if (t.Kind != 0 || !t.Rest || !led && !t.Rolls) continue;
                Bank b = On(d, t);
                if (b == null || !b.Seen) { t.X = t.Flat; t.Rolls = false; continue; }
                if (led)
                {
                    double was = t.X;
                    t.Rolls = true;
                    Roll(d, b, t, ledTo, Speed * s);
                    if (Math.Abs(t.X - was) > 0.01 || clock - ledAt < 180) continue;
                    // the pointer stopped, and the block is with it or cannot go on
                    leads = false; ledFrom = mx;
                }
                // to the nearest flat side, where no words are over it
                double to = double.NaN, off = t.X - t.Flat;
                int near = Math.Abs(off) < t.Size / 2.0 ? 0 : Math.Sign(off), way = off == 0 ? t.Dir : Math.Sign(off) * (near == 0 ? -1 : 1);
                if (way == 0) way = 1;
                for (int k = 0; k <= b.W / t.Size && double.IsNaN(to); k++)
                    for (int side = 0; side < 2 && double.IsNaN(to); side++)
                    {
                        double x = t.Flat + (near + (side == 0 ? k * way : -k * way)) * t.Size;
                        if ((x == t.Flat || Way(d, b, t, x, t.Size)) && Fits(b, x, t.Half, t.Size, true)) to = x;
                    }
                if (double.IsNaN(to)) { t.Rest = t.Rolls = false; t.On = null; continue; }
                Roll(d, b, t, to, Speed * 0.6 * s);
                if (t.X == t.Flat && Math.Abs(to - t.X) < 0.01) t.Rolls = false;
            }
        }
        /// <summary>So far on along its button: over its leading lower edge, a side's length for each quarter turn.</summary>
        private void Roll(Drift d, Bank b, Body t, double to, double step)
        {
            for (int n = 0; n < 16 && step > 0.001 && Math.Abs(to - t.X) > 0.001; n++)
            {
                int dir = Math.Sign(to - t.X);
                double off = t.X - t.Flat, left = Math.Min(step, Math.Abs(to - t.X));
                t.Dir = dir;
                if (off != 0 && Math.Sign(off) != dir)
                {
                    double back = Math.Min(left, Math.Abs(off));
                    t.X = back >= Math.Abs(off) - 0.0001 ? t.Flat : t.X + dir * back;
                    step -= back;
                    continue;
                }
                double next = t.Flat + dir * t.Size;
                if (off == 0 && !Way(d, b, t, next, t.Size))
                {
                    // (no room for a whole turn: it is pushed on as far as it goes)
                    double go = 0;
                    while (go < left && Way(d, b, t, t.Flat + dir * Math.Min(left, go + 1), t.Size)) go = Math.Min(left, go + 1);
                    t.X = t.Flat = t.Flat + dir * go;
                    Gather(d, b, t);
                    return;
                }
                double on = Math.Min(left, Math.Abs(next - t.X));
                t.X += dir * on; step -= on;
                Gather(d, b, t);
                if (Math.Abs(next - t.X) > 0.0001) continue;
                // down on its next side, and bigger by what it took
                double edge = t.Flat + dir * t.Size / 2.0;
                t.Turns = (t.Turns + dir + 4) % 4;
                int size = SideOf(t.Snow);
                while (size > t.Size && !(Way(d, b, t, edge + dir * size / 2.0, size) && Fits(b, edge + dir * size / 2.0, size / 2.0, size, true))) size--;
                t.Size = Math.Max(size, t.Size);
                t.X = t.Flat = edge + dir * t.Size / 2.0;
                Crumbs(t.X - dir * t.Size / 2.0, t.Y, 2);
            }
        }
        /// <summary>It takes the snow under it, unless it is as big as it can be there: then it presses it down.</summary>
        private void Gather(Drift d, Bank b, Body t)
        {
            int from = Math.Max(0, (int)Math.Floor((t.X - t.Size / 2.0 - b.X) / Slim + 0.5)), to = Math.Min(b.High.Length - 1, (int)Math.Ceiling((t.X + t.Size / 2.0 - b.X) / Slim - 0.5) - 1);
            int under = Math.Max(0, Math.Min(b.High.Length - 1, (int)(t.X - b.X) / Slim));
            for (int i = Math.Min(from, under); i <= Math.Max(to, under); i++)
            {
                int high = Math.Min(b.High[i], b.Cap[i]);
                if (high < 1) continue;
                double more = t.Snow + high * Slim * Layer;
                if (t.Snow >= Largest * Largest || SideOf(more) > t.Size && !Fits(b, t.X, t.Size / 2.0, t.Size + 1, true)) { b.High[i] = 1; continue; }
                t.Snow = more; b.High[i] = 0; b.Next[i] = clock + Wait();
            }
        }
        /// <summary>The button (or the floor) along whose top edge the pointer goes, a little over or under it.</summary>
        private Bank Along(double x, double y)
        {
            Bank best = null; double least = 999;
            foreach (Bank b in Field_.Banks.Values)
            {
                if (!b.Seen || x < b.X || x >= b.X + b.W || over != null && over != b.Key || b.InList && (y < ListTop || y >= ListTop + ListHigh)) continue;
                int i = (int)(x - b.X) / Slim;
                double up = Math.Max(4, Math.Min(b.High[i], b.Cap[i]) * Layer), off = b.Y - y;
                Body t = rolling != null && rolling.On == b.Key ? rolling : BlockOn(b, x);
                if (t != null) up = Math.Max(up, t.Size);
                if (off > up + 3 || off < -3 || Math.Abs(off) >= least) continue;
                least = Math.Abs(off); best = b;
            }
            return best;
        }
        private Body BlockOn(Bank b, double x)
        {
            return Field_.Things.Find(delegate(Body t) { return t.Kind == 0 && t.Rest && t.Top == null && t.Under == null && t.On == b.Key && Math.Abs(x - t.X) <= t.Size / 2.0 + 1; });
        }
        private void StopRoll() { rolling = null; leads = false; ledOn = null; }
        /// <summary>The pointer goes along lying snow, with no button held: it gathers it into a block, and leads that on.</summary>
        private void RollWith(double x, double y)
        {
            Bank b = Along(x, y);
            if (b == null) { StopRoll(); return; }
            if (rolling != null && rolling.On != b.Key) StopRoll();
            // the block under the pointer; the one it led stays with it until it is over another
            if (rolling == null || Math.Abs(x - rolling.X) > rolling.Size / 2.0 + 2)
            {
                Body t = BlockOn(b, x);
                if (t != null && t != rolling) { rolling = t; leads = false; ledFrom = x; }
            }
            if (rolling != null)
            {
                ledOn = b.Key;
                if (!leads && Math.Abs(x - ledFrom) < 2) return;
                if (!leads) { leads = true; ledOff = Between(rolling.X - ledFrom, -rolling.Size / 2.0, rolling.Size / 2.0); }
                ledTo = Between(x + ledOff, b.X, b.X + b.W); ledAt = clock;
                return;
            }
            if (ledOn != b.Key) { ledOn = b.Key; ledFrom = x; return; }
            // five pixels along it: what lay there is a block (going across it, to a button, makes none)
            if (Math.Abs(x - ledFrom) < 5) return;
            int from = (int)(Math.Min(x, ledFrom) - b.X) / Slim, to = (int)(Math.Max(x, ledFrom) - b.X) / Slim, snow = 0;
            for (int i = from; i <= to; i++) snow += Math.Min(b.High[i], b.Cap[i]);
            ledFrom = x;
            double at = Between(x, b.X + Least / 2.0, b.X + b.W - Least / 2.0);
            if (snow < 1 || !Fits(b, at, Least / 2.0, Least, true)) return;
            Drift d = Field_;
            Melt(d);
            Body n = new Body { Size = Least, X = at, Flat = at, Y = b.Y, On = b.Key, Rest = true, Rolls = true, Born = clock };
            if (!Way(d, b, n, at, Least)) return;
            d.Things.Add(n);
            for (int i = from; i <= to; i++) { n.Snow += Math.Min(b.High[i], b.Cap[i]) * Slim * Layer; b.High[i] = 0; b.Next[i] = clock + Wait(); }
            Crumbs(at, b.Y - 2, 3);
            rolling = n; leads = true; ledOff = 0; ledTo = x; ledAt = clock;
        }
        /// <summary>Room for one more block: the one with the least snow melts.</summary>
        private void Melt(Drift d)
        {
            List<Body> all = d.Things.FindAll(delegate(Body t) { return t.Kind == 0; });
            if (all.Count < MostBlocks) return;
            Body old = null;
            foreach (Body t in all) if (t != held && t.PairAt <= 0 && t.Top == null && t.Under == null && (old == null || t.Snow < old.Snow)) old = t;
            if (old == null) old = all[0];
            Loose(d, old); d.Things.Remove(old); Crumbs(old.X, old.Y - old.Size / 2, 6);
        }

        private void Crumbs(double x, double y, int n)
        {
            if (!snowLive) return;
            for (int i = 0; i < n && puffs.Count < 160; i++) puffs.Add(new Puff { X = x + dice.Next(-4, 5), Y = y - 1, Vx = dice.Next(-45, 46), Vy = -30 - dice.Next(60), Born = clock, Life = 260 + dice.Next(260), Size = 1 + dice.Next(2) });
        }
        private void Cloud(double x, double y, int n, int wide, int high)
        {
            if (!snowLive) return;
            for (int i = 0; i < n && puffs.Count < 160; i++) puffs.Add(new Puff { X = x + dice.Next(-wide, wide + 1), Y = y + dice.Next(-high, high + 1), Vx = dice.Next(-9, 10), Vy = -4 - dice.Next(12), Born = clock, Life = 350 + dice.Next(450), Size = 6, Cloud = true });
        }

        // ---------- the pointer ----------
        private Body ThingAt(double x, double y)
        {
            Drift d = Field_;
            for (int i = d.Things.Count - 1; i >= 0; i--)
            {
                Body t = d.Things[i];
                if (t.Kind > 1 || t.DiedAt >= 0 || !Shown(d, t)) continue;
                if (Math.Abs(x - t.X) <= t.Half && y < t.Y && y >= t.Y - t.Tall) return t;
            }
            return null;
        }
        /// <summary>It is not on a row of the list that was scrolled away.</summary>
        private static bool Shown(Drift d, Body t) { Bank b = On(d, t); return b == null || b.Seen || !b.InList; }
        private Bank BankUnder(double x, double y, out int col)
        {
            col = -1;
            if (over != null) return null;
            foreach (Bank b in Field_.Banks.Values)
            {
                if (!b.Seen || b.Floor || x < b.X || x >= b.X + b.W || b.InList && (y < ListTop || y >= ListTop + ListHigh)) continue;
                int i = (int)(x - b.X) / Slim, high = Math.Min(b.High[i], b.Cap[i]) * Layer;
                if (high < 1 || y >= b.Y || y < b.Y - Math.Max(4, high)) continue;
                col = i;
                return b;
            }
            return null;
        }
        /// <summary>The pointer is on snow it can take: true while Shape should show a hand.</summary>
        private bool OnSnow { get { int i; return Snows && mx >= 0 && (held != null || ThingAt(mx, my) != null || BankUnder(mx, my, out i) != null); } }

        /// <summary>A press on a block, a golem or lying snow waits: pulled, it is a drag; let go, a click on what is behind.</summary>
        private bool SnowDown(double x, double y)
        {
            int i;
            if (!Snows) return false;
            pressed = ThingAt(x, y); pressedOn = null;
            if (pressed == null) pressedOn = BankUnder(x, y, out i);
            pressX = x; pressY = y;
            return pressed != null || pressedOn != null;
        }
        private bool SnowMove(double x, double y)
        {
            if (!Snows) return false;
            if (held == null && (pressed != null || pressedOn != null) && Math.Max(Math.Abs(x - pressX), Math.Abs(y - pressY)) * Grain >= 3) Take(x);
            if (held != null)
            {
                held.X = held.Flat = Between(x, held.Half, W - held.Half); held.Y = Between(y + held.Tall / 2, held.Tall, H + held.Tall / 2);
                SnowDirty = true;
                return true;
            }
            if (pressed != null || pressedOn != null) return true;
            if (snowLive) RollWith(x, y);
            return false;
        }
        private void Take(double x)
        {
            Drift d = Field_;
            if (pressed != null) { held = pressed; Loose(d, held); d.Things.Remove(held); d.Things.Add(held); }
            else
            {
                Bank b = pressedOn;
                int mid = (int)(pressX - b.X) / Slim;
                Body n = new Body { Born = clock };
                for (int i = Math.Max(0, mid - 1); i <= Math.Min(b.High.Length - 1, mid + 1); i++) { n.Snow += Math.Min(b.High[i], b.Cap[i]) * Slim * Layer; b.High[i] = 0; b.Next[i] = clock + Wait(); }
                Crumbs(pressX, b.Y - 2, 6);
                Melt(d);
                n.Size = SideOf(n.Snow);
                held = n;
                d.Things.Add(held);
            }
            pressed = null; pressedOn = null; over = null;
            StopRoll();
            held.Rest = held.Rolls = false; held.Vy = 0; held.On = null;
            Dirty = true;
        }
        /// <summary>Taken out of a stack: what stood on it falls, and a pumpkin on its way to it is gone.</summary>
        private void Loose(Drift d, Body t)
        {
            Body low = t.Under ?? t, top = t.Under != null ? t : t.Top;
            low.PairAt = 0;
            foreach (Body p in d.Things.FindAll(delegate(Body q) { return q.Kind == 2 && q.Under == top && top != null; })) { d.Things.Remove(p); Cloud(p.X, p.Y - 8, 5, 5, 5); }
            if (top != null) { top.Under = null; if (top != t) { top.Rest = false; top.Vy = 0; } }
            low.Top = null; t.Under = null; t.Top = null;
        }
        /// <summary>True when the press was the snow's.</summary>
        private bool SnowUp()
        {
            if (held != null)
            {
                Body t = held;
                held = null; StopRoll();
                t.Rest = false; t.Vy = 0;
                if (t.Y > H) t.Y = H;
                if (t.Kind == 1) { t.WalkTo = double.NaN; t.WaitTo = clock + 600; }
                if (!snowLive) Settle(Field_, t);
                Dirty = true;
                Point();
                return true;
            }
            if (pressed == null && pressedOn == null) return false;
            bool through = pressed != null;
            pressed = null; pressedOn = null;
            Spot s = through ? At(over) : null;
            if (s == null || s.Off) return true;
            if (s.Do == "slide") { hold = s.Key; slid = s.Row; slidFrom = s.Row.At; Slide(mx); hold = null; slid = null; Dirty = true; } else Press(s);
            return true;
        }
        /// <summary>The person goes to another page: what is in the hand stays here.</summary>
        private void LeaveSnow()
        {
            if (held != null) { held.Rest = false; held = null; }
            pressed = null; pressedOn = null; puffs.Clear(); StopRoll();
        }

        // ---------- the picture ----------
        /// <summary>The page with the snow on it. moves: time passes.</summary>
        public void DrawSnow(Canvas page_, Canvas c, bool moves)
        {
            SnowDirty = false;
            long now = Now;
            if (moves && snowLive)
            {
                if (tickAt < 0) tickAt = now;
                if (now - tickAt >= 40) { Tick(Math.Min(150, now - tickAt)); tickAt = now; }
            }
            else tickAt = -1;
            Array.Copy(page_.Px, c.Px, c.Px.Length);
            c.Unclip();
            Drift d = Field_;
            if (snowLive)
                foreach (Flake f in flakes)
                {
                    int fx = (int)f.X, fy = (int)Math.Floor(f.Y);
                    for (int j = 0; j < f.Size; j++) for (int i = 0; i < f.Size; i++)
                    {
                        if (f.Size == 3 && i != 1 && j != 1) continue;
                        int px = fx + i, py = fy + j;
                        if (px < 0 || py < 0 || px >= c.W || py >= c.H) continue;
                        int k = py * c.W + px;
                        if (page_.Px[k] == bare[k]) c.Dot(px, py, f.C);
                    }
                }
            Sprite snow = look.Get("tile.snow");
            foreach (Bank b in d.Banks.Values) if (b.Seen) Lay(c, b, snow);
            covers.Clear();
            foreach (Body t in d.Things) if (t.Kind == 0 && t != held && Shown(d, t)) DrawBlock(c, t, snow);
            foreach (Body t in d.Things) if (t.Kind == 2) { Face(c, look.Get("tile.carvedPumpkin"), 0xE3901D, (int)Math.Round(t.X - t.Half), (int)Math.Round(t.Y) - t.Size, t.Size, t.Size, 255); Cover(t.X - t.Half, t.Y - t.Size, t.Size, t.Size); }
            foreach (Body t in d.Things) if (t.Kind == 1 && t != held) DrawGolem(c, t);
            Sprite ball = look.Get("item.snowball");
            foreach (Body t in d.Things) if (t.Kind >= 3) { int bx = (int)Math.Round(t.X), by = (int)Math.Round(t.Y); if (t.Kind == 4) by -= 4; if (ball != null) c.Shrink(ball, bx - 4, by - 4, 8, 8); else { c.Fill(bx - 2, by - 3, 4, 6, 0xFFF4FCFC); c.Fill(bx - 3, by - 2, 6, 4, 0xFFF4FCFC); } }
            Sprite poof = look.Get("ent.poof");
            foreach (Puff p in puffs) DrawPuff(c, p, poof);
            // the page's words stay before whatever stands there
            foreach (Said t in page_.Said)
            {
                if (!covers.Exists(delegate(int[] r) { return t.X < r[0] + r[2] && t.X + t.W + 1 > r[0] && t.Y < r[1] + r[3] && t.Y + 9 > r[1]; })) continue;
                c.Clip(t.CX, t.CY, t.CW, t.CH);
                look.Text(c, t.Text, t.X, t.Y, t.Rgb);
                c.Unclip();
            }
            foreach (Body t in d.Things) if (t.Kind == 1 && t != held) DrawLife(c, t, page_.Said);
            if (held != null) { if (held.Kind == 0) DrawBlock(c, held, snow); else DrawGolem(c, held); }
            else if (pressed == null) GameTip(c);
            DrawHand(c);
            DrawToast(c);
        }
        private void Cover(double x, double y, int w, int h) { covers.Add(new int[] { (int)x, (int)y, w, h }); }

        /// <summary>Lying snow: each column its layers, bright on top.</summary>
        private void Lay(Canvas c, Bank b, Sprite snow)
        {
            if (b.InList) c.Clip(0, ListTop, W, ListHigh);
            int n = b.High.Length;
            for (int i = 0; i < n; i++)
            {
                int high = Math.Min(b.High[i], b.Cap[i]) * Layer, x = b.X + i * Slim, w = Math.Min(Slim, b.X + b.W - x), y = b.Y - high;
                if (high < 1) continue;
                int left = i > 0 ? Math.Min(b.High[i - 1], b.Cap[i - 1]) * Layer : 0, right = i < n - 1 ? Math.Min(b.High[i + 1], b.Cap[i + 1]) * Layer : 0;
                for (int j = 0; j < high; j++)
                {
                    // (its side is in the shade, as a block's side in the game; its upper edge is not)
                    uint light = j == 0 ? 255u : 226u;
                    for (int k = 0; k < w; k++)
                    {
                        uint l = light;
                        if (j > 0 && (k == w - 1 && high - j > right || k == 0 && high - j > left)) l -= 22;
                        c.Dot(x + k, y + j, Lit(snow, (x + k) & 15, (b.Y - j - 1) & 15, l));
                    }
                }
            }
            if (b.InList) c.Unclip();
        }
        private static uint Lit(Sprite s, int x, int y, uint light)
        {
            uint p = s == null ? 0xFF000000 | Snowy : s.Px[y % s.H * s.W + x % s.W];
            return (p & 0xFF000000) | (p >> 16 & 255) * light / 255 << 16 | (p >> 8 & 255) * light / 255 << 8 | (p & 255) * light / 255;
        }
        /// <summary>A block's face at any size, at this light.</summary>
        private static void Face(Canvas c, Sprite s, uint own, int x, int y, int w, int h, uint light)
        {
            for (int j = 0; j < h; j++) for (int i = 0; i < w; i++)
            {
                uint p = s == null ? 0xFF000000 | own : s.Px[(j * 2 + 1) * s.H / (2 * h) * s.W + (i * 2 + 1) * s.W / (2 * w)];
                c.Dot(x + i, y + j, (p & 0xFF000000) | (p >> 16 & 255) * light / 255 << 16 | (p >> 8 & 255) * light / 255 << 8 | (p & 255) * light / 255);
            }
        }
        /// <summary>A snow block of its size, flat or on its way over an edge. (Its snow is not stretched: a bigger one shows more of
        /// it, so its pixels are the page's.)</summary>
        private void DrawBlock(Canvas c, Body t, Sprite snow)
        {
            Bank b = On(Field_, t);
            if (b != null && b.InList) c.Clip(0, ListTop, W, ListHigh);
            int n = t.Size;
            double off = t.X - t.Flat, turn = !t.Rolls || Math.Abs(off) < 0.01 ? 0 : 0.75 * Math.PI - Math.Acos(Math.Max(-1, Math.Min(1, (Math.Abs(off) / n - 0.5) * Math.Sqrt(2)))), high = n / Math.Sqrt(2) * Math.Sin(Math.PI / 4 + turn);
            if (off < 0) turn = -turn;
            double cos = Math.Cos(turn), sin = Math.Sin(turn), cx = turn == 0 ? Math.Round(t.X - n / 2.0) + n / 2.0 : t.X, cy = Math.Round(t.Y) - high;
            // each edge: bright where it is up, in the shade where it is not
            uint[] rim = new uint[4]; // left, right, top, bottom
            for (int e = 0; e < 4; e++)
            {
                double nx = e == 0 ? -1 : e == 1 ? 1 : 0, ny = e == 2 ? -1 : e == 3 ? 1 : 0, wx = nx * cos - ny * sin, wy = nx * sin + ny * cos;
                rim[e] = wy < -0.5 ? 0xFFFFFFFF : Canvas.Argb(wy > 0.5 || wx > 0.3 ? 0x50u : 0x28u, 0x50, 0x70, 0x90);
            }
            int r = turn == 0 ? n / 2 + 1 : (int)(n * 0.71) + 2, x0 = (int)Math.Floor(cx), y0 = (int)Math.Floor(cy);
            for (int j = y0 - r; j <= y0 + r; j++) for (int i = x0 - r; i <= x0 + r; i++)
            {
                double px = i + 0.5 - cx, py = j + 0.5 - cy;
                int u = (int)Math.Floor(px * cos + py * sin + n / 2.0 + 0.0001), v = (int)Math.Floor(-px * sin + py * cos + n / 2.0 + 0.0001);
                if (u < 0 || v < 0 || u >= n || v >= n) continue;
                int su = u, sv = v;
                for (int q = 0; q < t.Turns; q++) { int w = su; su = sv; sv = n - 1 - w; }
                c.Dot(i, j, Lit(snow, su & 15, sv & 15, 232));
                if (v == 0) c.Dot(i, j, rim[2]); else if (v == n - 1) c.Dot(i, j, rim[3]); else if (u == 0) c.Dot(i, j, rim[0]); else if (u == n - 1) c.Dot(i, j, rim[1]);
            }
            if (b != null && b.InList) c.Unclip();
            if (t != held) Cover(cx - r, cy - r, 2 * r, 2 * r);
        }

        /// <summary>The golem of blocks of these sizes from the front (0), and turned a little to the right (1) and to the left (-1):
        /// its two cubes of snow, its stick arms and its pumpkin, in the game's proportions beside a block of 16.</summary>
        private Sprite Figure(int dir, int size, int head)
        {
            if (figures == null || figures.Count > 60) figures = new Dictionary<int, Sprite>();
            int key = (dir + 1) * 10000 + size * 100 + head;
            Sprite done;
            if (figures.TryGetValue(key, out done)) return done;
            int lo = Low(size), mid = Mid(head), top = Pumpkin(head), wide = 2 * (Math.Max(lo * 2 / 3, mid / 2 + mid * 7 / 10) + 5), high = lo + mid + top + 2;
            if (dir < 0)
            {
                Sprite of = Figure(1, size, head);
                done = new Sprite { W = of.W, H = of.H, Px = new uint[of.Px.Length] };
                for (int j = 0; j < of.H; j++) for (int i = 0; i < of.W; i++) done.Px[j * of.W + i] = of.Px[j * of.W + of.W - 1 - i];
                return figures[key] = done;
            }
            Sprite low = look.Get("ent.snowBase"), body = look.Get("ent.snowTop"), lowS = look.Get("ent.snowBaseSide") ?? low, bodyS = look.Get("ent.snowTopSide") ?? body, face = look.Get("tile.carvedPumpkin"), side = look.Get("tile.pumpkinSide"), arm = look.Get("ent.snowArm");
            uint stick = arm == null ? 0xFF6B4A2B : arm.Px[0] | 0xFF000000, dark = arm == null ? 0xFF4A3018 : arm.Px[arm.Px.Length - 1] | 0xFF000000;
            Canvas c = new Canvas(wide, high);
            int m = wide / 2, y1 = high - lo, y2 = y1 + 1 - mid, y3 = y2 + 1 - top, ya = y2 + mid * 3 / 10, fx, fw;
            if (dir == 0)
            {
                Arm(c, m - mid / 2, ya, -1, mid, stick, dark); Arm(c, m - mid / 2 + mid - 1, ya, 1, mid, stick, dark);
                Face(c, low, Snowy, m - lo / 2, y1, lo, lo, 236); Face(c, body, Snowy, m - mid / 2, y2, mid, mid, 250);
                fx = m - top / 2; fw = top;
                Face(c, face, 0xE3901D, fx, y3, fw, top, 255);
            }
            else
            {
                int s1 = (lo * 5 + 6) / 12, f1 = (lo * 11 + 6) / 12, s2 = (mid * 4 + 5) / 10, f2 = (mid * 9 + 5) / 10, s3 = (top * 4 + 5) / 10, x1 = m - (s1 + f1) / 2, x2 = m - (s2 + f2) / 2;
                fw = (top * 9 + 5) / 10; fx = m - (s3 + fw) / 2 + s3;
                Arm(c, m + mid / 2, ya, 1, mid, stick, dark);
                Face(c, lowS, Snowy, x1, y1, s1, lo, 190); Face(c, low, Snowy, x1 + s1, y1, f1, lo, 240);
                Face(c, bodyS, Snowy, x2, y2, s2, mid, 200); Face(c, body, Snowy, x2 + s2, y2, f2, mid, 252);
                Face(c, side, 0xC5711A, fx - s3, y3, s3, top, 185); Face(c, face, 0xE3901D, fx, y3, fw, top, 255);
                Arm(c, m - mid * 3 / 10, ya, -1, mid, stick, dark);
            }
            if (face == null) { int e = Math.Max(1, top / 5); c.Fill(fx + 1, y3 + top * 3 / 10, e, e, 0xFF3A1E08); c.Fill(fx + fw - 1 - e, y3 + top * 3 / 10, e, e, 0xFF3A1E08); c.Fill(fx + 1, y3 + top * 7 / 10, fw - 2, Math.Max(1, top / 10), 0xFF3A1E08); }
            return figures[key] = new Sprite { W = wide, H = high, Px = c.Px };
        }
        /// <summary>The same one, red: it was hit.</summary>
        private Sprite Hurt(int dir, int size, int head)
        {
            Sprite of = Figure(dir, size, head), red;
            int key = 100000 + (dir + 1) * 10000 + size * 100 + head;
            if (figures.TryGetValue(key, out red)) return red;
            red = new Sprite { W = of.W, H = of.H, Px = new uint[of.Px.Length] };
            for (int i = 0; i < of.Px.Length; i++) { uint p = of.Px[i]; if (p != 0) red.Px[i] = 0xFF000000 | ((p >> 16 & 255) * 6 + 1020) / 10 << 16 | (p >> 8 & 255) * 6 / 10 << 8 | (p & 255) * 6 / 10; }
            return figures[key] = red;
        }
        private static void Arm(Canvas c, int x, int y, int way, int size, uint stick, uint dark)
        {
            for (int i = 0; i < size; i++) { int ax = x + way * (i * 7 / 10); c.Dot(ax, y + i, stick); c.Dot(ax + way, y + i, dark); }
        }
        private void DrawGolem(Canvas c, Body t)
        {
            bool dead = t.DiedAt >= 0;
            int dir = t == held ? 0 : t.Dir;
            Sprite s = dead || clock - t.HurtAt <= 500 ? Hurt(dir, t.Size, t.Head) : Figure(dir, t.Size, t.Head);
            int x = (int)Math.Round(t.X) - s.W / 2, y = (int)Math.Round(t.Y) - s.H;
            if (!dead) { c.Part(s, x, y, s.W, s.H); if (t != held) Cover(x + 3, y + 2, s.W - 6, s.H - 2); return; }
            // on its side when it is dead: turned about its feet, away from who hit it
            double f = Math.Min(1, Math.Sqrt((clock - t.DiedAt) / 1000 * 1.6)), a = f * Math.PI / 2 * (t.Dir == 0 ? 1 : t.Dir), cos = Math.Cos(a), sin = Math.Sin(a);
            int r = s.H + 4;
            for (int j = -r; j < s.W / 2; j++) for (int i = -r; i <= r; i++)
            {
                double px = i + 0.5, py = j + 0.5;
                int sx = (int)Math.Floor(px * cos - py * sin + s.W / 2.0), sy = (int)Math.Floor(px * sin + py * cos + s.H);
                if (sx < 0 || sy < 0 || sx >= s.W || sy >= s.H) continue;
                uint p = s.Px[sy * s.W + sx];
                if (p == 0) continue;
                c.Dot((int)Math.Round(t.X) + i, (int)Math.Round(t.Y) + j - (int)(f * t.Size / 3), p);
            }
            Cover(t.X - r, t.Y - r, 2 * r, r);
        }
        /// <summary>Up from there to where no words of the page are.</summary>
        private static int Lift(List<Said> said, int x, int y, int w)
        {
            while (y > 1 && said.Exists(delegate(Said q) { return q.X < x + w && q.X + q.W > x && q.Y < y + 10 && q.Y + 10 > y; })) y--;
            return Math.Max(1, y);
        }
        /// <summary>Its hearts, while it is not whole or somebody is there to fight; and who won.</summary>
        private void DrawLife(Canvas c, Body t, List<Said> said)
        {
            if (t.DiedAt >= 0) return;
            bool won = t.WonAt >= 0 && clock - t.WonAt < 5000, hearts = t.Life < t.Max || Golems(Field_) > 1;
            if (!won && !hearts) return;
            int n = (t.Max + 1) / 2, wide = n * 8 + 1, x = Math.Max(2, Math.Min(W - wide - 2, (int)Math.Round(t.X) - wide / 2)), y = Lift(said, x, (int)Math.Round(t.Y) - t.Tall - 11, wide);
            Sprite box = look.Get("heart.container"), full = look.Get("heart.full"), half = look.Get("heart.half");
            for (int i = 0; i < n && hearts; i++)
            {
                int hx = x + i * 8, left = t.Life - i * 2;
                if (box != null) c.Part(box, hx, y, box.W, box.H);
                if (left >= 2) { if (full != null) c.Part(full, hx, y, full.W, full.H); }
                else if (left == 1) { if (half != null) c.Part(half, hx, y, half.W, half.H); else if (full != null) c.Part(full, hx, y, 5, full.H); }
            }
            if (!won) return;
            const string text = "Winner!";
            int w = look.Width(text), lx = Math.Max(2, Math.Min(W - w - 2, (int)Math.Round(t.X) - w / 2)), ly = hearts ? y - 11 : y;
            if (ly < 1) { lx = x + wide + 4; ly = y; } // (no room over its hearts: beside them)
            look.Text(c, text, lx, Lift(said, lx, ly, w), Yellow);
        }
        private void DrawPuff(Canvas c, Puff p, Sprite poof)
        {
            double age = (clock - p.Born) / p.Life;
            int x = (int)Math.Round(p.X), y = (int)Math.Round(p.Y);
            if (!p.Cloud) { c.Fill(x, y, p.Size, p.Size, 0xFFF4FCFC); return; }
            if (poof != null && age < 0.35) { c.Part(poof, x - 4, y - 4, poof.W, poof.H); return; }
            int n = age < 0.35 ? 6 : age < 0.6 ? 4 : age < 0.85 ? 2 : 1;
            c.Fill(x - n / 2, y - n / 2, n, n, Canvas.Argb(235, 236, 240, 240));
            if (n > 2) c.Fill(x - n / 2 + 1, y - n / 2 - 1, n - 2, n + 2, Canvas.Argb(235, 250, 252, 252));
        }

#if OVERLAY_TEST
        /// <summary>What lies and stands on the page that is open.</summary>
        public string SnowState()
        {
            Drift d = Field_;
            string s = (Snows ? "snow" : "none") + (snowLive ? " live" : " still") + "|" + (int)clock + "|" + SnowStep + "|";
            foreach (Body t in d.Things) s += (t == held ? "*" : "") + "BGPSX"[t.Kind] + (t.Kind == 0 ? "" + t.Size : t.Kind == 1 ? t.Size + "/" + t.Head : "") + ":" + (int)t.X + "," + (int)t.Y + "," + (t.Rest ? t.Rolls ? "~" : "r" : "f") + (t.Kind == 1 ? "," + t.Life + "of" + t.Max + (t.WonAt >= 0 ? ",won" : "") + (t.DiedAt >= 0 ? ",dead" : "") : "") + " ";
            s += "|";
            foreach (Bank b in d.Banks.Values) if (b.Seen) { s += b.Key + "="; for (int i = 0; i < b.High.Length; i++) s += Math.Min(b.High[i], b.Cap[i]); s += "@" + b.X + "," + b.Y + " "; }
            return s;
        }
        /// <summary>Nobody loses the last half heart, so that a fight can be measured.</summary>
        public bool Unhurt;
        /// <summary>A block of this size falls from there.</summary>
        public void Put(int size, double x, double y) { Field_.Things.Add(new Body { Size = size, Snow = size * size, X = x, Flat = x, Y = y, Born = clock }); SnowDirty = true; }
        /// <summary>Time passes at once.</summary>
        public void Skip(int ms) { for (int t = 0; t < ms; t += 50) Tick(50); SnowDirty = true; }
#endif
    }
}
