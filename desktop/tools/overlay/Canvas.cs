// The menu's own small picture: one number a game pixel, drawn whole pixel by whole pixel as the game draws its screens.
// The window shows it enlarged by a whole number. Colours are 0xAARRGGBB with the colour already times its alpha.
using System;
using System.Collections.Generic;
using System.Globalization;

namespace HungerbarOverlay
{
    /// <summary>One picture of the look: its pixels, and how the game cuts it in nine to draw it at another size.</summary>
    internal sealed class Sprite
    {
        public int W, H;
        public uint[] Px;
        public int L, T, R, B;
        public bool Nine, Stretch;
        private readonly Dictionary<uint, Sprite> shades = new Dictionary<uint, Sprite>();

        /// <summary>The same picture at this light, 0 to 255; each is made once.</summary>
        public Sprite Shade(uint light)
        {
            Sprite s;
            if (light >= 255) return this;
            if (shades.TryGetValue(light, out s)) return s;
            s = new Sprite();
            s.W = W; s.H = H; s.L = L; s.T = T; s.R = R; s.B = B; s.Nine = Nine; s.Stretch = Stretch;
            s.Px = new uint[Px.Length];
            for (int i = 0; i < Px.Length; i++)
            {
                uint p = Px[i];
                s.Px[i] = (p & 0xFF000000) | (p >> 16 & 255) * light / 255 << 16 | (p >> 8 & 255) * light / 255 << 8 | (p & 255) * light / 255;
            }
            return shades[light] = s;
        }

        /// <summary>The same picture, partly see-through; each is made once.</summary>
        public Sprite Faint(uint alpha)
        {
            Sprite s;
            if (shades.TryGetValue(alpha | 0x100, out s)) return s;
            s = new Sprite();
            s.W = W; s.H = H;
            s.Px = new uint[Px.Length];
            for (int i = 0; i < Px.Length; i++) { uint p = Px[i]; s.Px[i] = (p >> 24) * alpha / 255 << 24 | (p >> 16 & 255) * alpha / 255 << 16 | (p >> 8 & 255) * alpha / 255 << 8 | (p & 255) * alpha / 255; }
            return shades[alpha | 0x100] = s;
        }

        /// <summary>From the mod's form: a palette, and rows of one or two characters a pixel ('.' is see-through).</summary>
        public static Sprite From(object o, string letters)
        {
            List<object> pal = Json.List(o, "pal"), rows = Json.List(o, "rows");
            uint[] colours = new uint[pal.Count];
            for (int i = 0; i < colours.Length; i++) colours[i] = Canvas.Colour(pal[i] as string);
            int cpp = Json.Int(o, "cpp", 1) == 2 ? 2 : 1, n = letters.Length;
            Sprite s = new Sprite();
            s.W = Json.Int(o, "w", 0);
            s.H = Json.Int(o, "h", 0);
            if (s.W < 1 || s.H < 1 || s.W > 512 || s.H > 512) return null;
            s.Px = new uint[s.W * s.H];
            for (int y = 0; y < s.H && y < rows.Count; y++)
            {
                string r = rows[y] as string;
                if (r == null) continue;
                for (int x = 0; x < s.W && x * cpp + cpp <= r.Length; x++)
                {
                    char a = r[x * cpp];
                    if (a == '.') continue;
                    int v = letters.IndexOf(a);
                    if (cpp == 2) { int w = letters.IndexOf(r[x * 2 + 1]); v = v < 0 || w < 0 ? -1 : v * n + w; }
                    if (v >= 0 && v < colours.Length) s.Px[y * s.W + x] = colours[v];
                }
            }
            object nine = Json.Get(o, "nine"), border = Json.Get(nine, "border");
            if (nine != null)
            {
                s.Nine = true;
                s.Stretch = Json.Flag(nine, "stretch");
                s.L = Json.Int(border, "l", 0); s.T = Json.Int(border, "t", 0);
                s.R = Json.Int(border, "r", 0); s.B = Json.Int(border, "b", 0);
            }
            return s;
        }
    }

    internal sealed class Glyph { public int Advance; public string[] Rows; }

    internal sealed class Canvas
    {
        public readonly int W, H;
        public readonly uint[] Px;
        private int cx0, cy0, cx1, cy1;

        public Canvas(int w, int h) { W = w; H = h; Px = new uint[w * h]; Unclip(); }

        public void Clip(int x, int y, int w, int h)
        {
            cx0 = Math.Max(0, x); cy0 = Math.Max(0, y); cx1 = Math.Min(W, x + w); cy1 = Math.Min(H, y + h);
        }
        public void Unclip() { cx0 = 0; cy0 = 0; cx1 = W; cy1 = H; }

        /// <summary>"#rrggbb" or "#rrggbbaa" as a colour times its alpha.</summary>
        public static uint Colour(string hex)
        {
            if (hex == null || hex.Length < 7) return 0;
            uint rgb, a = 255;
            if (!uint.TryParse(hex.Substring(1, 6), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out rgb)) return 0;
            if (hex.Length >= 9) uint.TryParse(hex.Substring(7, 2), NumberStyles.HexNumber, CultureInfo.InvariantCulture, out a);
            return Argb(a, (rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255);
        }
        public static uint Argb(uint a, uint r, uint g, uint b)
        {
            return a << 24 | (r * a + 127) / 255 << 16 | (g * a + 127) / 255 << 8 | (b * a + 127) / 255;
        }

        private static uint Over(uint under, uint c)
        {
            uint a = c >> 24;
            if (a == 255) return c;
            if (a == 0) return under;
            uint k = 255 - a;
            return (((under >> 24) * k + 127) / 255 + a) << 24
                | (((under >> 16 & 255) * k + 127) / 255 + (c >> 16 & 255)) << 16
                | (((under >> 8 & 255) * k + 127) / 255 + (c >> 8 & 255)) << 8
                | (((under & 255) * k + 127) / 255 + (c & 255));
        }

        public void Clear() { Array.Clear(Px, 0, Px.Length); if (Said != null) Said.Clear(); }

        /// <summary>One pixel.</summary>
        public void Dot(int x, int y, uint c)
        {
            if (c != 0 && x >= cx0 && x < cx1 && y >= cy0 && y < cy1) { int i = y * W + x; Px[i] = Over(Px[i], c); }
        }
        /// <summary>The texts drawn on it, where somebody wants to know (Snow.cs).</summary>
        public List<Said> Said;
        public void Say(string s, int x, int y, int w, uint rgb) { Said.Add(new Said { Text = s, X = x, Y = y, W = w, Rgb = rgb, CX = cx0, CY = cy0, CW = cx1 - cx0, CH = cy1 - cy0 }); }

        public void Fill(int x, int y, int w, int h, uint c)
        {
            int x0 = Math.Max(cx0, x), x1 = Math.Min(cx1, x + w), y1 = Math.Min(cy1, y + h);
            for (int j = Math.Max(cy0, y); j < y1; j++)
                for (int i = x0; i < x1; i++) Px[j * W + i] = Over(Px[j * W + i], c);
        }

        /// <summary>A fill whose colour goes from one to the other, top to bottom (the game's dark behind a screen).</summary>
        public void Gradient(int x, int y, int w, int h, uint top, uint bottom)
        {
            for (int j = 0; j < h; j++) Fill(x, y + j, w, 1, Between(top, bottom, h < 2 ? 0 : (double)j / (h - 1)));
        }
        private static uint Between(uint a, uint b, double t)
        {
            uint r = 0;
            for (int s = 0; s < 32; s += 8) r |= (uint)Math.Round((a >> s & 255) * (1 - t) + (b >> s & 255) * t) << s;
            return r;
        }

        /// <summary>A part of a sprite drawn into a box; stretched (nearest) when the sizes differ.</summary>
        private void Piece(Sprite s, int x, int y, int w, int h, int sx, int sy, int sw, int sh)
        {
            for (int j = 0; j < h; j++)
            {
                int dy = y + j;
                if (dy < cy0 || dy >= cy1) continue;
                int py = sy + (h == sh ? j : j * sh / h);
                for (int i = 0; i < w; i++)
                {
                    int dx = x + i;
                    if (dx < cx0 || dx >= cx1) continue;
                    uint c = s.Px[py * s.W + sx + (w == sw ? i : i * sw / w)];
                    if (c != 0) Px[dy * W + dx] = Over(Px[dy * W + dx], c);
                }
            }
        }

        /// <summary>The top left part of a sprite, as it is.</summary>
        public void Part(Sprite s, int x, int y, int w, int h) { if (s != null) Piece(s, x, y, w, h, 0, 0, w, h); }

        /// <summary>The top left sw by sh of a sprite, made bigger, every pixel a block of them.</summary>
        public void Big(Sprite s, int x, int y, int w, int h, int sw, int sh) { if (s != null && w > 0 && h > 0) Piece(s, x, y, w, h, 0, 0, Math.Max(1, Math.Min(sw, s.W)), Math.Max(1, Math.Min(sh, s.H))); }

        /// <summary>A sprite made smaller: each pixel is the mean of those it covers.</summary>
        public void Shrink(Sprite s, int x, int y, int w, int h)
        {
            for (int j = 0; j < h; j++)
            {
                int dy = y + j, y0 = j * s.H / h, y1 = Math.Max(y0 + 1, (j + 1) * s.H / h);
                if (dy < cy0 || dy >= cy1) continue;
                for (int i = 0; i < w; i++)
                {
                    int dx = x + i, x0 = i * s.W / w, x1 = Math.Max(x0 + 1, (i + 1) * s.W / w);
                    if (dx < cx0 || dx >= cx1) continue;
                    uint a = 0, r = 0, g = 0, b = 0, n = (uint)((x1 - x0) * (y1 - y0));
                    for (int v = y0; v < y1; v++)
                        for (int u = x0; u < x1; u++) { uint p = s.Px[v * s.W + u]; a += p >> 24; r += p >> 16 & 255; g += p >> 8 & 255; b += p & 255; }
                    uint c = a / n << 24 | r / n << 16 | g / n << 8 | b / n;
                    if (c != 0) Px[dy * W + dx] = Over(Px[dy * W + dx], c);
                }
            }
        }

        /// <summary>The parts of one side of a nine-slice: place, length, place in the sprite, length there.</summary>
        private static List<int[]> Parts(int size, int lo, int hi, int src, bool stretch)
        {
            List<int[]> o = new List<int[]>();
            lo = Math.Min(lo, size / 2);
            hi = Math.Min(hi, size - lo);
            int inner = src - lo - hi, span = size - lo - hi;
            if (lo > 0) o.Add(new int[] { 0, lo, 0, lo });
            if (span > 0 && inner > 0)
            {
                if (stretch || inner == 1) o.Add(new int[] { lo, span, lo, inner });
                else
                    for (int k = 0; k * inner < span; k++)
                    {
                        int n = Math.Min(inner, span - k * inner);
                        o.Add(new int[] { lo + k * inner, n, lo, n });
                    }
            }
            if (hi > 0) o.Add(new int[] { size - hi, hi, src - hi, hi });
            return o;
        }

        /// <summary>A sprite at any size, the game's way: corners kept, edges and middle tiled or stretched; one with
        /// no cuts is tiled.</summary>
        public void Draw(Sprite s, int x, int y, int w, int h)
        {
            if (s == null || w < 1 || h < 1) return;
            List<int[]> cols = Parts(w, s.L, s.R, s.W, s.Nine && s.Stretch), rows = Parts(h, s.T, s.B, s.H, s.Nine && s.Stretch);
            foreach (int[] r in rows)
                foreach (int[] c in cols) Piece(s, x + c[0], y + r[0], c[1], r[1], c[2], r[2], c[3], r[3]);
        }
    }

    /// <summary>What the mod sent of the look: the pictures by name and the letters.</summary>
    internal sealed class Look
    {
        private readonly Dictionary<string, Sprite> sprites = new Dictionary<string, Sprite>();
        private readonly Dictionary<char, Glyph> glyphs = new Dictionary<char, Glyph>();
        public uint TipFill, TipTop, TipBottom;

        public static Look From(object o)
        {
            Look k = new Look();
            string letters = Json.Str(o, "letters") ?? "";
            Dictionary<string, object> all = Json.Get(o, "sprites") as Dictionary<string, object>;
            if (all != null) foreach (KeyValuePair<string, object> p in all) { Sprite s = Sprite.From(p.Value, letters); if (s != null) k.sprites[p.Key] = s; }
            Dictionary<string, object> font = Json.Get(o, "font") as Dictionary<string, object>;
            if (font != null)
                foreach (KeyValuePair<string, object> p in font)
                {
                    List<object> v = p.Value as List<object>;
                    if (p.Key.Length != 1 || v == null || v.Count < 1 || !(v[0] is double)) continue;
                    Glyph g = new Glyph();
                    g.Advance = (int)(double)v[0];
                    g.Rows = new string[v.Count - 1];
                    for (int i = 1; i < v.Count; i++) g.Rows[i - 1] = v[i] as string ?? "";
                    k.glyphs[p.Key[0]] = g;
                }
            object tip = Json.Get(o, "tip");
            k.TipFill = Canvas.Colour(Json.Str(tip, "fill"));
            k.TipTop = Canvas.Colour(Json.Str(tip, "top"));
            k.TipBottom = Canvas.Colour(Json.Str(tip, "bottom"));
            return k;
        }

        /// <summary>More pictures and letters, beside those it has.</summary>
        public void Add(Look more)
        {
            foreach (KeyValuePair<string, Sprite> p in more.sprites) sprites[p.Key] = p.Value;
            foreach (KeyValuePair<char, Glyph> p in more.glyphs) glyphs[p.Key] = p.Value;
        }

        public Sprite Get(string name) { Sprite s; return sprites.TryGetValue(name, out s) ? s : null; }

        private Glyph Letter(char c)
        {
            Glyph g;
            return glyphs.TryGetValue(c, out g) || glyphs.TryGetValue('?', out g) ? g : null;
        }

        /// <summary>A text's width as the game counts it: every letter's advance, the last one's gap too.</summary>
        public int Width(string s)
        {
            int w = 0;
            foreach (char c in s) { Glyph g = Letter(c); w += g == null ? 4 : g.Advance; }
            return w;
        }

        public void Text(Canvas to, string s, int x, int y, uint rgb)
        {
            uint shadow = 0xFF000000 | (rgb & 0xFCFCFC) >> 2;
            if (to.Said != null) to.Say(s, x, y, Width(s), rgb);
            Letters(to, s, x + 1, y + 1, shadow);
            Letters(to, s, x, y, 0xFF000000 | rgb);
        }
        /// <summary>A text with no shadow, as on the game's grey windows.</summary>
        public void Plain(Canvas to, string s, int x, int y, uint argb) { Letters(to, s, x, y, argb); }
        public void Centre(Canvas to, string s, int cx, int y, uint rgb) { Text(to, s, cx - Width(s) / 2, y, rgb); }

        private void Letters(Canvas to, string s, int x, int y, uint c)
        {
            foreach (char ch in s)
            {
                Glyph g = Letter(ch);
                if (g == null) { x += 4; continue; }
                for (int j = 0; j < g.Rows.Length; j++)
                {
                    string r = g.Rows[j];
                    for (int i = 0; i < r.Length; i++) if (r[i] == '#') to.Fill(x + i, y + j, 1, 1, c);
                }
                x += g.Advance;
            }
        }

        /// <summary>A text whose every pixel is k by k.</summary>
        public void Large(Canvas to, string s, int x, int y, int k, uint c)
        {
            foreach (char ch in s)
            {
                Glyph g = Letter(ch);
                if (g == null) { x += 4 * k; continue; }
                for (int j = 0; j < g.Rows.Length; j++) for (int i = 0; i < g.Rows[j].Length; i++) if (g.Rows[j][i] == '#') to.Fill(x + i * k, y + j * k, k, k, c);
                x += g.Advance * k;
            }
        }

        /// <summary>A text in lines no wider than max, cut between words.</summary>
        public List<string> Wrap(string s, int max)
        {
            List<string> o = new List<string>();
            string line = "";
            foreach (string w in s.Split(' '))
            {
                string t = line.Length > 0 ? line + " " + w : w;
                if (line.Length > 0 && Width(t) > max) { o.Add(line); line = w; }
                else line = t;
            }
            if (line.Length > 0) o.Add(line);
            return o;
        }
    }
}
