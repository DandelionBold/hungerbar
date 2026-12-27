// The credits: they go up the screen over the game's dirt, as at the end of the game. Space makes them faster, the wheel
// moves them, Esc or a press ends them; at their end the menu is back where it was.
using System;
using System.Collections.Generic;

namespace HungerbarOverlay
{
    internal sealed class RollLine { public string Kind, Text; }

    internal sealed partial class Menu
    {
        private const double RollSpeed = 30;     // game pixels a second
        private Row roll;                        // the credits that are on the screen
        /// <summary>The credits are going up: every picture of them counts.</summary>
        public bool Rolling { get { return roll != null; } }
        private double rolled; private long rollAt, fastTo, rollFrom;

        private void StartRoll(Row r)
        {
            if (r == null || r.Roll.Count == 0) return;
            roll = r; rolled = 0; rollAt = rollFrom = Now; fastTo = 0; focus = null; over = null;
            Dirty = true; Moving = true;
        }
        private void EndRoll() { roll = null; Changed(); }
        /// <summary>The keys while they roll; every one is theirs.</summary>
        private void KeyRoll(int vk)
        {
            if (vk == 0x1B) EndRoll();
            else if (vk == 0x20 || vk == 0x28) fastTo = Now + 300;
        }

        private static int Tall(RollLine l) { return l.Kind == "logo" ? 48 : l.Kind == "pic" ? 38 : 12; }

        private void DrawRoll(Canvas c)
        {
            long now = Now;
            rolled += Math.Min(200, now - rollAt) / 1000.0 * RollSpeed * (now < fastTo ? 6 : 1);
            rollAt = now;
            Moving = true;
            int up = (int)rolled, y = H - 60 - up, cx = W / 2;
            c.Fill(0, 0, W, H, 0xFF000000);
            Sprite dirt = look.Get("tile.dirt");
            if (dirt != null)
            {
                Sprite dark = dirt.Shade(64);
                for (int j = -(up / 2 % 32); j < H; j += 32) for (int i = 0; i < W; i += 32) c.Big(dark, i, j, 32, 32, 16, 16);
            }
            foreach (RollLine l in roll.Roll)
            {
                int tall = Tall(l);
                if (y + tall > 0 && y < H)
                    switch (l.Kind)
                    {
                        case "logo": Logo(c, l.Text, cx, y); break;
                        case "pic": { Sprite s = look.Get(l.Text); if (s != null) { int k = Math.Max(1, 32 / Math.Max(1, s.H)); c.Big(s, cx - s.W * k / 2, y, s.W * k, s.H * k, s.W, s.H); } break; }
                        case "head": look.Centre(c, "============", cx, y - 9, Yellow); look.Centre(c, l.Text, cx, y, Yellow); look.Centre(c, "============", cx, y + 9, Yellow); break;
                        case "name": look.Centre(c, l.Text, cx, y, White); break;
                        case "small": look.Centre(c, l.Text, cx, y, 0xAAAAAA); break;
                    }
                y += tall;
            }
            // darker at the top and the bottom, as the game's
            c.Gradient(0, 0, W, 40, Canvas.Argb(0xD0, 0, 0, 0), 0); c.Gradient(0, H - 40, W, 40, 0, Canvas.Argb(0xD0, 0, 0, 0));
            if (now - rollFrom < 6000) { string t = "Esc: back   Space: faster"; look.Text(c, t, W - 4 - look.Width(t), H - 12, Dim); }
            if (y < 0) EndRoll();
        }

        /// <summary>The name in big stone letters with a dark side under them.</summary>
        private void Logo(Canvas c, string t, int cx, int y)
        {
            int k = Math.Max(2, Math.Min(5, (W - 40) / Math.Max(1, look.Width(t)))), x = cx - look.Width(t) * k / 2;
            for (int d = k + 1; d > 0; d--) look.Large(c, t, x, y + d, k, d > k ? 0xFF000000 : 0xFF3A3A3A);
            look.Large(c, t, x, y, k, 0xFFC6C6C6);
        }
    }
}
