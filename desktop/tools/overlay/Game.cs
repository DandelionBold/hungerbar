// The menu as the game's own: the Game Menu of its Esc key, the Options and their pages of stone buttons, over the whole
// window, with the app dimmed and softened behind. It shows the same rows as the list at the side (Menu.cs); a page here
// is only told which of them it has, and where. Sizes, places and what the keys do are the game's (its pause screen, its
// Options screens, its list, its tab bar, its yes or no screen, its question before a link, its tooltips).
using System;
using System.Collections.Generic;

namespace HungerbarOverlay
{
    /// <summary>What a page has at one place: a row by its id, a card of a row, a page to go to, or a heading.</summary>
    internal sealed class GameItem
    {
        public string Head, Id, Card, Go, Label, Stop, Tip, Beside; // Beside: the row of the small square button at its right
        public bool Wide;
        public static GameItem From(object o)
        {
            GameItem i = new GameItem();
            i.Head = Json.Str(o, "head"); i.Id = Json.Str(o, "id"); i.Card = Json.Str(o, "card"); i.Go = Json.Str(o, "go");
            i.Label = Json.Str(o, "label"); i.Stop = Json.Str(o, "stop"); i.Tip = Json.Str(o, "tip"); i.Wide = Json.Flag(o, "wide"); i.Beside = Json.Str(o, "beside");
            return i;
        }
    }

    internal sealed class GamePage
    {
        public string Id, Kind, Title, Side;
        public bool Info;
        public GameItem Foot;
        public List<GameItem> Top = new List<GameItem>(), Items = new List<GameItem>();
        public static List<GamePage> All(object o)
        {
            List<GamePage> all = new List<GamePage>();
            foreach (object p in Json.List(o, "pages"))
            {
                GamePage g = new GamePage();
                g.Id = Json.Str(p, "id") ?? ""; g.Kind = Json.Str(p, "kind") ?? "list"; g.Title = Json.Str(p, "title") ?? ""; g.Side = Json.Str(p, "side") ?? ""; g.Info = Json.Flag(p, "info");
                foreach (object i in Json.List(p, "top")) g.Top.Add(GameItem.From(i));
                foreach (object i in Json.List(p, "items")) g.Items.Add(GameItem.From(i));
                object f = Json.Get(p, "foot");
                if (f != null) g.Foot = GameItem.From(f);
                all.Add(g);
            }
            return all;
        }
    }

    internal sealed partial class Menu
    {
        /// <summary>The game's own look; else the list at a side.</summary>
        public bool Game;
        /// <summary>Windows softens what is behind the menu.</summary>
        public bool Blurred;

        private const int Stone_ = 20, GameRow = 25, GameFoot = 33;
        private List<GamePage> game = new List<GamePage>();
        private readonly Stack<string> trail = new Stack<string>(); // the pages Esc and Done go back to
        private Row link;                                            // the link asked about
        private bool shifted;                                        // Shift was down in the press: a value goes back

        public void SetGame(List<GamePage> all) { game = all; Changed(); }
        private GamePage PageOf(string id) { return game.Find(delegate(GamePage p) { return p.Id == id; }); }
        private Row RowOf(string id)
        {
            if (id != null) foreach (Section s in sections) foreach (Row r in s.Rows) if (r.Id == id && r.Kind != "head") return r;
            return null;
        }
        private bool Known(string id) { return Game && PageOf(id) != null || sections.Exists(delegate(Section s) { return s.Id == id; }) && !(Game && id == "home"); }

        /// <summary>One look or the other. A menu that is open stays where the person is: at the same page in the new look.</summary>
        public void SetStyle(bool now)
        {
            if (now == Game) return;
            Game = now;
            if (!open) return;
            string was = page;
            trail.Clear();
            if (Game)
            {
                GamePage p = PageOf(page) ?? game.Find(delegate(GamePage g) { return g.Side == was && g.Kind == "list"; });
                bool own = page != "home" && sections.Exists(delegate(Section s) { return s.Id == was; }) && p == null;
                page = own ? was : p != null ? p.Id : "menu";
                if (page != "menu") trail.Push("menu");
                if (p != null && p.Id != "options" && p.Kind == "list") trail.Push("options");
            }
            else { GamePage p = PageOf(page); if (p != null) page = p.Side; }
            find = ""; focus = null; over = null; scroll = 0; ask = null; link = null; roll = null; ForgetScreens();
            Changed();
            tell(Json.Line("t", "go", "page", page));
        }

        // ---------- where everything is ----------
        private bool OwnScreen { get { return PageOf(page) == null; } }
        private Row TabsOf(Section s) { return s != null && s.Rows.Count > 0 && s.Rows[0].Kind == "tabs" ? s.Rows[0] : null; }
        private string GameInfo
        {
            get
            {
                GamePage p = PageOf(page);
                Section s = p == null ? Current : p.Info ? sections.Find(delegate(Section x) { return x.Id == p.Side; }) : null;
                return s == null || (p == null && s.Id != "house") ? null : s.Say;
            }
        }
        private int GameTop { get { return OwnScreen && TabsOf(Current) != null ? 24 : GameInfo != null ? 41 : 33; } }

        private void LayGame(Canvas c)
        {
            if (c != null)
            {
                Sprite back = look.Get("menu.inworldBackground");
                // the game softens the world behind its menus and darkens it; where Windows cannot, its older, darker shade
                if (Blurred) { c.Fill(0, 0, W, H, Canvas.Argb(0x38, 0, 0, 0)); if (back != null) c.Draw(back, 0, 0, W, H); else c.Fill(0, 0, W, H, Canvas.Argb(0x60, 0, 0, 0)); }
                else c.Gradient(0, 0, W, H, Canvas.Argb(0xC0, 0x10, 0x10, 0x10), Canvas.Argb(0xD0, 0x10, 0x10, 0x10));
                Bare(c, 0, 0, W, H);
            }
            bodyHeight = 0;
            if (link != null) { AskLink(c); return; }
            if (ask != null) { AskFirst(c); return; }
            GamePage p = PageOf(page);
            if (p == null) OwnPage(c);
            else if (p.Kind == "pause") Pause(c, p);
            else if (p.Kind == "main") Main(c, p);
            else GameList(c, p);
        }

        /// <summary>The Game Menu: two columns of 98, 8 apart, rows of 24, the first 50 down, all of it a quarter of the way
        /// down the screen.</summary>
        private void Pause(Canvas c, GamePage p)
        {
            int rows = 0, col = 0, cx = W / 2;
            List<GameItem> items = p.Items.FindAll(Here);
            foreach (GameItem i in items) { if (i.Wide) { rows += col + 1; col = 0; } else { rows += col; col = 1 - col; } }
            rows += col;
            int y = (int)((H - (50 + rows * 24 - 4)) * 0.25) + 50;
            col = 0;
            foreach (GameItem i in items)
            {
                if (i.Wide) { if (col == 1) { y += 24; col = 0; } Item(c, i, cx - 102, y, 204, false); y += 24; continue; }
                Item(c, i, cx - 102 + col * 106, y, 98, false);
                if (col == 1) y += 24;
                col = 1 - col;
            }
            if (c == null) return;
            look.Centre(c, p.Title, cx, 40, White);
            look.Text(c, Name, 2, H - 10, White);
        }

        /// <summary>The Options: a row of two under the title, the grid in the middle, two buttons at the foot.</summary>
        private void Main(Canvas c, GamePage p)
        {
            int cx = W / 2, grid = (p.Items.Count + 1) / 2 * 24, y = 61 + Math.Max(0, (H - 61 - GameFoot - grid) / 2);
            for (int i = 0; i < p.Top.Count; i++) Item(c, p.Top[i], cx - 154 + i * 158, 29, 150, false);
            for (int i = 0; i < p.Items.Count; i++) Item(c, p.Items[i], cx - 154 + i % 2 * 158, y + i / 2 * 24, 150, false);
            if (p.Foot != null) Item(c, p.Foot, cx - 154, H - 27, 150, false);
            Button(c, "done", "back", p.Foot != null ? cx + 4 : cx - 100, H - 27, p.Foot != null ? 150 : 200, "Done", false, false);
            if (c != null) look.Centre(c, p.Title, cx, 12, White);
        }

        /// <summary>A page of the Options: a list of buttons, two beside each other, and Done.</summary>
        private void GameList(Canvas c, GamePage p)
        {
            int cx = W / 2, left = cx - 155, y0 = ListTop - (int)scroll, y = y0 + 2, col = 0;
            ListFrame(c, true);
            foreach (GameItem i in p.Items)
            {
                if (i.Head != null) { if (col == 1) y += GameRow; col = 0; y = Head_(c, i.Head, y); continue; }
                Row r = i.Id == null ? null : RowOf(i.Id);
                if (i.Id != null && r == null) continue;
                if (r != null && r.Kind == "field") { if (col == 1) y += GameRow; col = 0; y = Field(c, r, left, y, 310) + 2; continue; }
                if (i.Wide) { if (col == 1) y += GameRow; col = 0; Item(c, i, left, y + 2, 310, true); y += GameRow; continue; }
                Row small = i.Beside == null ? null : RowOf(i.Beside);
                Item(c, i, left + col * 160, y + 2, small != null ? 150 - Stone_ - 4 : 150, true);
                if (small != null) Square(c, small, left + col * 160 + 150 - Stone_, y + 2, true);
                if (col == 1) y += GameRow;
                col = 1 - col;
            }
            if (col == 1) y += GameRow;
            bodyHeight = y + 2 - y0;
            ListFrame(c, false);
            Titled(c, p.Title);
        }
        private int Head_(Canvas c, string t, int y) { if (c != null) look.Centre(c, t, W / 2, y + 5, White); return y + 16; }

        /// <summary>One of the menu's own screens: its rows in the game's list, its tabs in the game's tab bar.</summary>
        private void OwnPage(Canvas c)
        {
            Section s = Current;
            if (s == null) return;
            int x = ListX, w = ListW, y0 = ListTop - (int)scroll, y = y0 + 4;
            Row tabs = TabsOf(s);
            int tab = tabs == null ? -1 : tabs.At;
            ListFrame(c, true);
            foreach (Row r in s.Rows)
            {
                if (r == tabs || r.Tab >= 0 && r.Tab != tab) continue;
                if (r.Kind == "head") { y = r.Name.Length > 0 ? Head_(c, r.Name, y + 2) : y + 6; continue; }
                int own = DrawScreen(c, r, x, y, w);
                if (own >= 0) { y = own; continue; }
                Option(c, r, r.Name, x, y + 2, w, true);
                y += GameRow;
            }
            bodyHeight = y + 4 - y0;
            ListFrame(c, false);
            if (tabs == null)
            {
                string title = s.Name;
                foreach (GamePage p in game) foreach (GameItem i in p.Items) if (i.Go == page) title = i.Label;
                Titled(c, title);
                return;
            }
            // the tab bar: at most 400 wide, black behind it, the line of the list only beside the tabs
            Button(c, "done", "back", W / 2 - 100, H - 27, 200, "Done", false, false);
            int n = tabs.Values.Length, each = Math.Min(400, W) / Math.Max(1, n) / 2 * 2, tx = (W - each * n) / 2;
            if (c != null) { c.Fill(0, 0, W, 22, 0xFF000000); c.Fill(tx, 22, each * n, 2, 0xFF000000); }
            for (int i = 0; i < n; i++)
            {
                Spot b = Add("tab:" + tabs.Id + ":" + i, "tab", tx + i * each, 0, each, 24, tabs);
                b.Value = i;
                if (c == null) continue;
                bool on = tabs.At == i;
                Sprite face = look.Get(on ? "widget.tabSelected" : Lit(b) ? "widget.tabHighlighted" : "widget.tab");
                if (face != null) c.Draw(face, b.X, 0, each, 24);
                else { c.Fill(b.X, 0, each, 24, Lit(b) ? 0xFFFFFFFF : 0xFF000000); c.Fill(b.X + 1, 1, each - 2, on ? 23 : 22, on ? 0xFF6A6A6A : 0xFF3A3A3A); }
                string t = Cut(tabs.Values[i], each - 6);
                int tw = look.Width(t), ty = on ? 8 : 9;
                look.Centre(c, t, b.X + each / 2, ty, on ? White : Lit(b) ? White : 0xA0A0A0);
                if (on) c.Fill(b.X + (each - tw) / 2, 22, tw, 1, 0xFFFFFFFF);
            }
        }

        private void Titled(Canvas c, string title)
        {
            Button(c, "done", "back", W / 2 - 100, H - 27, 200, "Done", false, false);
            if (c == null) return;
            string info = GameInfo;
            look.Centre(c, title, W / 2, info != null ? 9 : 12, White);
            if (info != null) look.Centre(c, Cut(info, W - 12), W / 2, 23, 0xA0A0A0);
        }
        /// <summary>The list's dark ground and its edges, before (start) and after what is in it.</summary>
        private void ListFrame(Canvas c, bool start)
        {
            if (c == null) return;
            if (start)
            {
                Sprite back = look.Get("menu.listBackground");
                if (back != null) c.Draw(back, 0, ListTop, W, ListHigh); else c.Fill(0, ListTop, W, ListHigh, Canvas.Argb(0x73, 0, 0, 0));
                Bare(c, 0, ListTop, W, ListHigh);
                c.Clip(0, ListTop, W, ListHigh);
                return;
            }
            c.Unclip();
            c.Draw(look.Get("menu.headerSeparator"), 0, ListTop - 2, W, 2); c.Draw(look.Get("menu.footerSeparator"), 0, ListTop + ListHigh, W, 2);
            if (MaxScroll > 0) { c.Draw(look.Get("widget.scrollerBackground"), BarX, ListTop, BarWide, ListHigh); c.Draw(look.Get("widget.scroller"), BarX, BarY, BarWide, BarHigh); }
        }

        // ---------- the buttons ----------
        /// <summary>A card that is not on its page now (the New Year show, once its days are over) takes no room.</summary>
        private bool Here(GameItem i) { return i.Card == null || CardOf(i) != null; }
        private Card CardOf(GameItem i)
        {
            int dot = i.Card.IndexOf('.');
            Row of = RowOf(i.Card.Substring(0, dot));
            return of == null ? null : of.Cards.Find(delegate(Card q) { return q.Id == i.Card.Substring(dot + 1); });
        }
        private void Item(Canvas c, GameItem i, int x, int y, int w, bool inList)
        {
            if (i.Go != null)
            {
                Spot s = Button(c, "go:" + i.Go, i.Go == "back" ? "shut" : "go", x, y, w, i.Label ?? "", false, inList);
                s.Tip = i.Tip;
                return;
            }
            if (i.Card != null)
            {
                Card k = CardOf(i);
                if (k == null) return;
                Row of = RowOf(i.Card.Substring(0, i.Card.IndexOf('.')));
                Spot s = Button(c, "card:" + i.Card, "card", x, y, w, k.Off ? k.Name : k.Shut ? i.Label : i.Stop ?? k.Name, k.Off, inList);
                s.Row = of; s.Card = k; s.Tip = k.Say.Length > 0 ? k.Say : null;
                return;
            }
            Row r = RowOf(i.Id);
            if (r != null) Option(c, r, string.IsNullOrEmpty(i.Label) ? r.Name : i.Label, x, y, w, inList);
        }
        private static string Up(string v) { return v == "On" ? "ON" : v == "Off" ? "OFF" : v; }

        /// <summary>A row of the menu as a button of the game: its name and what it is now.</summary>
        private void Option(Canvas c, Row r, string name, int x, int y, int w, bool inList)
        {
            string label = name, act = "act";
            if (r.Kind == "looks") { label = name + ": " + (r.At >= 0 && r.At < r.Cards.Count ? r.Cards[r.At].Name : "Custom"); act = "preset"; }
            else if (r.Kind == "link") { act = "link"; if (w > 200) label = name + ": " + r.Say; }
            else if (r.Kind == "roll") act = "roll";
            else if (r.Values.Length > 0) { label = name + ": " + (r.Kind == "switch" ? r.At == r.On ? "ON" : "OFF" : Up(r.Values[Math.Max(0, Math.Min(r.Values.Length - 1, r.At))])); act = r.Kind == "slide" ? "slide" : "cycle"; }
            else if (r.Ask != null) act = "ask";
            bool off = r.Why != null;
            if (act != "slide") { Spot b = Button(c, "opt:" + r.Id, act, x, y, w, label, off, inList); b.Row = r; b.Tip = r.Kind == "link" && w > 200 ? null : r.Say; b.More = r.Why; return; }
            Spot s = Add("slide:" + r.Id, "slide", x, y, w, Stone_, r);
            s.InList = inList; s.Off = off; s.Tip = r.Say; s.More = r.Why;
            if (c == null) return;
            c.Draw(look.Get(keys && focus == s.Key ? "widget.sliderHighlighted" : "widget.slider"), x, y, w, Stone_);
            c.Draw(look.Get(Lit(s) ? "widget.sliderHandleHighlighted" : "widget.sliderHandle"), x + (int)Math.Round((double)r.At / Math.Max(1, r.Values.Length - 1) * (w - 8)), y, 8, Stone_);
            Words(c, s, label);
        }
        private Spot Button(Canvas c, string key, string act, int x, int y, int w, string label, bool off, bool inList)
        {
            Spot s = Add(key, act, x, y, w, Stone_, null);
            s.Off = off; s.InList = inList;
            if (c == null) return s;
            c.Draw(look.Get(off ? "widget.buttonDisabled" : Lit(s) ? "widget.buttonHighlighted" : "widget.button"), x, y, w, Stone_);
            Words(c, s, label);
            return s;
        }
        /// <summary>A button's words, in the middle; words wider than it glide to and fro inside it, as in the game.</summary>
        private void Words(Canvas c, Spot s, string label)
        {
            uint rgb = s.Off ? 0xA0A0A0 : White;
            int wide = look.Width(label), room = s.W - 4, y = s.Y + 6;
            if (wide <= room) { look.Text(c, label, s.X + s.W / 2 - wide / 2, y, rgb); return; }
            int more = wide - room, top = s.InList ? Math.Max(ListTop, s.Y) : s.Y, end = s.InList ? Math.Min(ListTop + ListHigh, s.Y + s.H) : s.Y + s.H;
            if (end <= top) return;
            double t = Now / 1000.0, period = Math.Max(more * 0.5, 3.0), f = Math.Sin(Math.PI / 2 * Math.Cos(Math.PI * 2 * t / period)) / 2 + 0.5;
            c.Clip(s.X + 2, top, room, end - top);
            look.Text(c, label, s.X + 2 - (int)(f * more), y, rgb);
            if (s.InList) c.Clip(0, ListTop, W, ListHigh); else c.Unclip();
            Moving = true;
        }

        // ---------- the questions ----------
        /// <summary>The title, 8 under it the message (lines 9 apart), 24 under that the buttons, all in the middle.</summary>
        private int Question(Canvas c, string title, List<string> message)
        {
            int top = (H - (9 + 8 + 9 * message.Count + 24 + Stone_)) / 2;
            if (c != null) { look.Centre(c, title, W / 2, top, White); for (int i = 0; i < message.Count; i++) look.Centre(c, message[i], W / 2, top + 17 + i * 9, White); }
            return top + 17 + 9 * message.Count + 24;
        }
        private void AskFirst(Canvas c)
        {
            Row r = RowOf(ask);
            if (r == null) { ask = null; return; }
            int y = Question(c, r.Name, look.Wrap(r.Ask ?? "", Math.Max(100, W - 50)));
            Button(c, "yes:" + r.Id, "act", W / 2 - 154, y, 150, "Yes", false, false).Row = r;
            Button(c, "no:" + r.Id, "no", W / 2 + 4, y, 150, "No", false, false);
        }
        private void AskLink(Canvas c)
        {
            bool mail = IsMail(link.Url);
            int y = Question(c, mail ? "Do you want to write an email or copy the address to your clipboard?" : "Do you want to open this link or copy it to your clipboard?", look.Wrap(Bare(link.Url), Math.Max(100, W - 50))), x = W / 2 - 50;
            Button(c, "link:open", "linkOpen", x - 105, y, 100, mail ? "Write an Email" : "Open in Browser", false, false);
            Button(c, "link:copy", "linkCopy", x, y, 100, "Copy to Clipboard", false, false);
            Button(c, "link:no", "back", x + 105, y, 100, "Cancel", false, false);
        }
        private const string MailTo = "mailto:";
        private static bool IsMail(string url) { return url.StartsWith(MailTo, StringComparison.Ordinal) && url.IndexOf('@') > 0 && url.IndexOfAny(new[] { '?', '&', '"', ' ' }) < 0; }
        /// <summary>A mail's address by itself; a page's as it is.</summary>
        private static string Bare(string url) { return IsMail(url) ? url.Substring(MailTo.Length) : url; }
        /// <summary>A page on the web in the person's own browser, or a new mail in their own mail program: only a link the mod sent, and only when pressed.</summary>
        private void OpenLink(Row r)
        {
            if (r.Url == null || !(r.Url.StartsWith("https://", StringComparison.Ordinal) || IsMail(r.Url))) return;
#if !OVERLAY_TEST
            try { using (System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(r.Url) { UseShellExecute = true })) { } }
            catch (Exception) { Toast(IsMail(r.Url) ? "No mail program opened" : "Your browser did not open", Bare(r.Url)); return; }
#endif
            tell(Json.Line("t", "link", "id", r.Id));
        }

        // ---------- the presses and the keys ----------
        private bool PressGame(Spot s)
        {
            switch (s.Do)
            {
                case "shut": leave("button"); return true;
                case "back": Back("button"); return true;
                case "go": trail.Push(page); To(s.Key.Substring(3)); return true;
                case "cycle":
                {
                    int n = s.Row.Values.Length, i = s.Row.At, by = shifted ? n - 1 : 1;
                    for (int k = 0; k < n; k++) { i = (i + by) % n; if (!s.Row.Cannot.Contains(i)) break; }
                    if (i != s.Row.At) { Same(s.Row.Id, i); tell(Json.Line("t", "set", "id", s.Row.Id, "i", i)); }
                    return true;
                }
                case "preset":
                {
                    int n = s.Row.Cards.Count;
                    if (n == 0) return true;
                    s.Row.At = s.Row.At < 0 ? 0 : (s.Row.At + (shifted ? n - 1 : 1)) % n;
                    Changed();
                    tell(Json.Line("t", "act", "id", s.Row.Id + "." + s.Row.Cards[s.Row.At].Id));
                    return true;
                }
                case "link": if (Game) { link = s.Row; focus = null; Changed(); } else OpenLink(s.Row); return true;
                case "linkOpen": { Row r = link; link = null; focus = null; Changed(); if (r != null) OpenLink(r); return true; }
                case "linkCopy": { Row r = link; link = null; focus = null; Changed(); if (r != null && Native.Copy(Bare(r.Url))) Toast("Copied", r.Kind == "link" ? r.Say ?? "" : r.Url.Replace("https://", "")); return true; }
                case "roll": StartRoll(s.Row); return true;
            }
            return false;
        }
        private void To(string id)
        {
            LeaveSnow();
            page = Known(id) ? id : "menu";
            scroll = 0; focus = null; find = ""; carry = null; chosen = -1; typing = null;
            Changed();
            tell(Json.Line("t", "go", "page", page));
        }
        /// <summary>Done and Esc: the page before this one, or the app.</summary>
        private void Back(string why)
        {
            if (link != null || ask != null) { link = null; ask = null; focus = null; Changed(); }
            else if (trail.Count > 0) To(trail.Pop());
            else leave(why);
        }
        /// <summary>The game's own keys: Esc goes back a page, E leaves the inventory.</summary>
        private bool KeyGame(int vk, bool ctrl)
        {
            if (vk == 0x1B || (vk == 0x45 && !ctrl && page == "inventory")) { Back("esc"); return true; }
            return false;
        }

        // ---------- the tooltip ----------
        private static int Lift(int a, int b, int h)
        {
            int l = Math.Min(Math.Abs(a - b), h);
            return (int)Math.Round((h - 3) + (5.0 - (h - 3)) * l / h, MidpointRounding.AwayFromZero);
        }
        /// <summary>At the pointer and under the button, going with the pointer; under the button when the keys chose it.</summary>
        private void GameTip(Canvas c)
        {
            Spot s = Tipped;
            if (s == null || s.Tip == null || barHeld || carry != null || stroke != '\0') return;
            List<string> lines = look.Wrap(s.Tip, 170);
            int first = lines.Count, w = 0, x, y;
            if (!string.IsNullOrEmpty(s.More)) lines.AddRange(look.Wrap(s.More, 170));
            int h = lines.Count == 1 ? 8 : lines.Count * 10;
            foreach (string l in lines) w = Math.Max(w, look.Width(l));
            if (keys)
            {
                x = s.X + 3; y = s.Y + s.H + 4;
                if (y + h + 3 > H) y = s.Y - 4 - h;
                if (x + w > W) x = Math.Max(s.X + s.W - w - 3, 4);
            }
            else
            {
                int px = (int)mx, py = (int)my + 3, tall = h + 6;
                x = px + 12;
                if (x + w > W - 5) x = Math.Max(px - 12 - w, 9);
                if (s.Quick) y = Math.Min((int)my - 12, H - h - 6);
                else if (s.Y + s.H + 3 + Lift(0, 0, s.H) + tall <= H - 5) y = py + Lift(py, s.Y, s.H);
                else y = py - tall - Lift(py, s.Y + s.H, s.H);
            }
            TipBox(c, lines, first, x, Math.Max(4, y), w, h);
        }
        private void TipBox(Canvas c, List<string> lines, int first, int x, int y, int w, int h)
        {
            Sprite back = look.Get("tooltip.background"), frame = look.Get("tooltip.frame");
            if (back != null && frame != null) { c.Draw(back, x - 12, y - 12, w + 24, h + 24); c.Draw(frame, x - 12, y - 12, w + 24, h + 24); }
            else { c.Fill(x - 4, y - 4, w + 8, h + 8, look.TipFill); c.Fill(x - 3, y - 3, w + 6, 1, look.TipTop); c.Fill(x - 3, y + h + 2, w + 6, 1, look.TipBottom); }
            for (int n = 0; n < lines.Count; n++) look.Text(c, lines[n], x, y + n * 10 + (n > 0 ? 2 : 0), n < first ? White : 0xAAAAAA);
        }
    }
}
