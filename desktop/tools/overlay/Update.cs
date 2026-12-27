// The small square button beside "The Code": is there a newer Hungerbar? Its picture says how it stands: two round arrows to
// look (they turn while it asks), a tick for the newest, an arrow down with a yellow mark for a newer one, an hourglass
// while that comes, a tick when it is in, a red cross when it did not work. What a press does is the mod's (hooks/update.ts).
using System;

namespace HungerbarOverlay
{
    internal sealed partial class Menu
    {
        private const int TurnMs = 125, SandMs = 375;
        private bool turning;
        /// <summary>How long until the picture on the button turns on, or -1.</summary>
        public int TurnDue { get { return turning && open ? TurnMs - (int)(Now % TurnMs) : -1; } }

        // 13 by 13. w: white, y: yellow, g: green, r: red
        private static readonly string[] Around =
        {
            ".............", "....wwwww..w.", "...wwwwwwwww.", "..www...wwww.", "..ww...wwwww.", "..w..........", ".............",
            "..........w..", ".wwwww...ww..", ".wwww...www..", ".wwwwwwwww...", ".w..wwwww....", ".............",
        };
        /// <summary>The same, an eighth of a turn on.</summary>
        private static readonly string[] AroundOn =
        {
            ".............", "....wwwww....", "....wwwwww...", ".........ww..", "..w.......ww.", ".www......ww.", "wwwww...wwwww",
            ".ww......www.", ".ww.......w..", "..ww.........", "...wwwwww....", "....wwwww....", ".............",
        };
        private static readonly string[] Good =
        {
            ".............", ".............", "..........gg.", ".........ggg.", "........ggg..", ".......ggg...", ".gg...ggg....",
            ".ggg.ggg.....", "..ggggg......", "...ggg.......", "....g........", ".............", ".............",
        };
        private static readonly string[] Down =
        {
            "...www....yy.", "...www....yy.", "...www....yy.", "...www....yy.", "...www.......", "wwwwwwwww.yy.", ".wwwwwww..yy.",
            "..wwwww......", "...www.......", "....w........", ".............", "wwwwwwwww....", ".............",
        };
        private static readonly string[] Cross =
        {
            ".............", ".............", "..rr.....rr..", "..rrr...rrr..", "...rrr.rrr...", "....rrrrr....", ".....rrr.....",
            "....rrrrr....", "...rrr.rrr...", "..rrr...rrr..", "..rr.....rr..", ".............", ".............",
        };
        /// <summary>The sand, from full above to full below.</summary>
        private static readonly string[][] Glass =
        {
            new string[] { "..wwwwwwwww..", "...w.....w...", "...wyyyyyw...", "...wyyyyyw...", "....wyyyw....", ".....wyw.....", ".....w.w.....", "....w...w....", "...w.....w...", "...w.....w...", "...w.....w...", "..wwwwwwwww..", "............." },
            new string[] { "..wwwwwwwww..", "...w.....w...", "...w.....w...", "...wyyyyyw...", "....wyyyw....", ".....wyw.....", ".....wyw.....", "....w.y.w....", "...w..y..w...", "...w..y..w...", "...w.yyy.w...", "..wwwwwwwww..", "............." },
            new string[] { "..wwwwwwwww..", "...w.....w...", "...w.....w...", "...w.....w...", "....wyyyw....", ".....wyw.....", ".....wyw.....", "....w.y.w....", "...w..y..w...", "...w.yyy.w...", "...wyyyyyw...", "..wwwwwwwww..", "............." },
            new string[] { "..wwwwwwwww..", "...w.....w...", "...w.....w...", "...w.....w...", "....w...w....", ".....w.w.....", ".....w.w.....", "....w...w....", "...wyyyyyw...", "...wyyyyyw...", "...wyyyyyw...", "..wwwwwwwww..", "............." },
        };

        /// <summary>A stone button as wide as it is high, with a picture and no words.</summary>
        private void Square(Canvas c, Row r, int x, int y, bool inList)
        {
            Spot s = Button(c, "opt:" + r.Id, r.Url != null ? "link" : "act", x, y, Stone_, "", r.Why != null || r.Wait, inList);
            s.Row = r; s.Tip = r.Say; s.More = r.Why;
            if (c == null) return;
            bool live = !r.Still && (r.Anyway || Animated);
            string[] art = Around;
            int quarter = 0;
            switch (r.Mark)
            {
                case "asking": { int n = live ? (int)(Now / TurnMs % 4) : 0; art = n % 2 == 0 ? Around : AroundOn; quarter = n / 2; turning = live; break; }
                case "getting": art = Glass[live ? (int)(Now / SandMs % Glass.Length) : 1]; turning = live; break;
                case "newest": case "ready": art = Good; break;
                case "out": case "folder": art = Down; break;
                case "silent": case "failed": art = Cross; break;
            }
            // (a dark edge down and to the right, as the game's letters have)
            Art(c, art, quarter, x + 4, y + 4, true);
            Art(c, art, quarter, x + 3, y + 3, false);
        }
        private static void Art(Canvas c, string[] art, int quarter, int x, int y, bool dark)
        {
            int n = art.Length;
            for (int j = 0; j < n; j++) for (int i = 0; i < n; i++)
            {
                uint rgb;
                switch (art[j][i]) { case 'w': rgb = 0xFFFFFF; break; case 'y': rgb = 0xFFFF55; break; case 'g': rgb = 0x55FF55; break; case 'r': rgb = 0xFF5555; break; default: continue; }
                if (dark) rgb = (rgb >> 2) & 0x3F3F3F;
                c.Fill(x + (quarter == 0 ? i : n - 1 - j), y + (quarter == 0 ? j : i), 1, 1, 0xFF000000 | rgb);
            }
        }
    }
}
