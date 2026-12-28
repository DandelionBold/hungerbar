// Hungerbar's menu, for the systems that are not Windows: the same menu as tools/overlay draws there, in one file that any
// JavaScript can load. It makes the picture and knows the presses; it opens no window and has no clock of its own. The
// program that has the window (its holder) hands it the mod's lines, the pointer and the keys, and shows the picture.
//
// It is written after the C# files, part by part, in their order and with their names, so that what is changed in one can be
// changed in the other: Json.cs, Canvas.cs, Menu.cs, Game.cs, Screens.cs, Credits.cs, Update.cs, Snow.cs, then what is no
// window's own in Board.cs and Program.cs. Where C# has two functions of one name, the second has another one here, and
// says so. Whole numbers are cut as C# cuts them (div), and rounded as it rounds them (Round, RoundAway).
//
// Its holder:  var m = HungerbarMenu.create(host)
//
//   host.now()            the time in ms, from any start, never going back
//   host.tell(line)       a line for the mod, as an object ({ t: 'set', id, i })
//   host.leave(why)       the menu is to go: the holder takes its window away, calls m.close() and tells the mod
//   host.copy(text)       to the clipboard; true when it is there
//   host.openLink(url)    in the person's browser or mail program; false when that did not work
//   host.clipboard()      the copied text, or null (a holder that gets it later calls m.paste(text) then)
//
//   m.hear(line)          a line of the mod's, as an object: look, more, section, game, style, snow, last, toast
//                         (open, close and key are the holder's)
//   m.open({ page, name, right, w, h, dpi })   w, h: the window in screen pixels; dpi: 96 is 100%. False: no
//                         page came yet (one it does not know opens the first one)
//   m.size(w, h, dpi)     the window has another size
//   m.close()             the menu went away: it forgets what was pressed and typed
//   m.move(x, y), m.down(x, y, shift), m.right(x, y), m.middle(x, y), m.up(), m.gone(), m.wheel(notches)
//                         the pointer, in the window's own screen pixels; gone: it left the window; wheel: up is more than 0
//   m.key(vk, shift, ctrl)  a key by its Windows code; true when it was the menu's
//   m.paste(text)         a copied text, for the text field that has the keys
//   m.awake(on)           false while another window is in front, or this one is hidden: then no snow falls
//   m.soft(on)            the desktop softens what is behind the window
//   m.animated(on)        the system's own animations are on (true until said)
//   m.paint()             draws what changed; the part that did, { x0, y0, x1, y1 } in the menu's pixels, ends not included, or null
//   m.due()               how many ms from now paint is to be called again by itself, or -1. (After a press, a key, a move or a
//                         line it is called at once: it does nothing where nothing changed.)
//   m.px, m.w, m.h        the picture: a number 0xAARRGGBB a pixel, the colour already times its alpha
//   m.scale               how many screen pixels one of its pixels is, from the window's top left corner
//   m.shape()             which pointer to show: 'arrow', 'point', 'no', 'sideways', 'updown'
//   m.isOpen, m.snows, m.rolling
//   HungerbarMenu.scaleFor(w, h, dpi, game)
/* exported HungerbarMenu */
var HungerbarMenu = (function () {
  'use strict';

  // ---------- C#'s whole numbers ----------
  /** A whole number by a whole number, cut toward 0. */
  function div(a, b) { return (a / b) | 0; }
  /** (int) of a number: cut toward 0; one that is too big is the least there is. */
  function int(v) { return v > -2147483649 && v < 2147483648 ? Math.trunc(v) | 0 : -2147483648; }
  /** Math.Round: a half goes to the even number. */
  function Round(v) {
    const f = Math.floor(v), d = v - f;
    return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1;
  }
  /** Math.Round with MidpointRounding.AwayFromZero. */
  function RoundAway(v) {
    const t = Math.trunc(v), d = v - t;
    return d >= 0.5 ? t + 1 : d <= -0.5 ? t - 1 : t;
  }
  /** What C# takes for white at the ends of a text. */
  const WhiteEnd = /[\t-\r \x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+$/;
  const WhiteStart = /^[\t-\r \x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/;
  function TrimEnd(s) { return s.replace(WhiteEnd, ''); }
  function Trim(s) { return TrimEnd(s).replace(WhiteStart, ''); }
  function some(s) { return s !== null && s.length > 0; }

  // ==================== Json.cs ====================
  // ---------- reading what was parsed, never failing on a missing or odd value ----------
  const own = Object.prototype.hasOwnProperty;
  function isMap(o) { return typeof o === 'object' && o !== null && !Array.isArray(o); }
  function Get(o, k) { return isMap(o) && own.call(o, k) ? o[k] : null; }
  function Str(o, k, or) { const v = Get(o, k); return typeof v === 'string' ? v : or === undefined ? null : or; }
  function Flag(o, k) { return Get(o, k) === true; }
  function Int(o, k, or) { const v = Get(o, k); return typeof v === 'number' ? int(v) : or; }
  function List_(o, k) { const v = Get(o, k); return Array.isArray(v) ? v : []; }

  // ==================== Canvas.cs ====================
  // The menu's own small picture: one number a game pixel, drawn whole pixel by whole pixel as the game draws its screens.
  // The window shows it enlarged by a whole number. Colours are 0xAARRGGBB with the colour already times its alpha.

  /** One picture of the look: its pixels, and how the game cuts it in nine to draw it at another size. */
  function Sprite(w, h, px) {
    this.W = w; this.H = h; this.Px = px;
    this.L = this.T = this.R = this.B = 0;
    this.Nine = this.Stretch = false;
    this.shades = null; this.sizes = null; this.solid = -1;
  }
  /** The same picture at this light, 0 to 255; each is made once. */
  Sprite.prototype.Shade = function (light) {
    if (light >= 255) return this;
    if (this.shades === null) this.shades = new Map();
    let s = this.shades.get(light);
    if (s !== undefined) return s;
    s = new Sprite(this.W, this.H, new Uint32Array(this.Px.length));
    s.L = this.L; s.T = this.T; s.R = this.R; s.B = this.B; s.Nine = this.Nine; s.Stretch = this.Stretch;
    for (let i = 0; i < this.Px.length; i++) s.Px[i] = Lighted(this.Px[i], light);
    this.shades.set(light, s);
    return s;
  };
  /** The same picture, partly see-through; each is made once. */
  Sprite.prototype.Faint = function (alpha) {
    if (this.shades === null) this.shades = new Map();
    let s = this.shades.get(alpha | 0x100);
    if (s !== undefined) return s;
    s = new Sprite(this.W, this.H, new Uint32Array(this.Px.length));
    for (let i = 0; i < this.Px.length; i++) { const p = this.Px[i]; s.Px[i] = ((p >>> 24) * alpha / 255 | 0) << 24 | ((p >>> 16 & 255) * alpha / 255 | 0) << 16 | ((p >>> 8 & 255) * alpha / 255 | 0) << 8 | (p & 255) * alpha / 255 | 0; }
    this.shades.set(alpha | 0x100, s);
    return s;
  };
  /** (not in C#) The picture as Canvas.Draw makes it at another size; kept, because the same few sizes come in every
   *  drawing. Whether nothing of it is see-through: then its rows are copied whole. */
  Sprite.prototype.Sized = function (w, h) {
    if (w === this.W && h === this.H && !this.Nine) return this;
    if (this.sizes === null) this.sizes = new Map();
    const key = w * 8192 + h;
    let s = this.sizes.get(key);
    if (s !== undefined) return s;
    s = new Sprite(w, h, new Uint32Array(w * h));
    const cols = Parts(w, this.L, this.R, this.W, this.Nine && this.Stretch), rows = Parts(h, this.T, this.B, this.H, this.Nine && this.Stretch);
    for (const r of rows) for (const c of cols)
      for (let j = 0; j < r[1]; j++) {
        const from = (r[2] + (r[1] === r[3] ? j : div(j * r[3], r[1]))) * this.W + c[2], to = (r[0] + j) * w + c[0];
        for (let i = 0; i < c[1]; i++) s.Px[to + i] = this.Px[from + (c[1] === c[3] ? i : div(i * c[3], c[1]))];
      }
    if (this.sizes.size > 40) this.sizes.clear();
    this.sizes.set(key, s);
    return s;
  };
  Sprite.prototype.Solid = function () {
    if (this.solid < 0) { this.solid = 1; for (let i = 0; i < this.Px.length; i++) if (this.Px[i] >>> 24 !== 255) { this.solid = 0; break; } }
    return this.solid === 1;
  };
  /** From the mod's form: a palette, and rows of one or two characters a pixel ('.' is see-through). */
  Sprite.From = function (o, letters) {
    const pal = List_(o, 'pal'), rows = List_(o, 'rows'), colours = pal.map(Colour);
    const cpp = Int(o, 'cpp', 1) === 2 ? 2 : 1, n = letters.length, W = Int(o, 'w', 0), H = Int(o, 'h', 0);
    if (W < 1 || H < 1 || W > 512 || H > 512) return null;
    const s = new Sprite(W, H, new Uint32Array(W * H));
    for (let y = 0; y < H && y < rows.length; y++) {
      const r = rows[y];
      if (typeof r !== 'string') continue;
      for (let x = 0; x < W && x * cpp + cpp <= r.length; x++) {
        const a = r[x * cpp];
        if (a === '.') continue;
        let v = letters.indexOf(a);
        if (cpp === 2) { const w = letters.indexOf(r[x * 2 + 1]); v = v < 0 || w < 0 ? -1 : v * n + w; }
        if (v >= 0 && v < colours.length) s.Px[y * W + x] = colours[v];
      }
    }
    const nine = Get(o, 'nine'), border = Get(nine, 'border');
    if (nine !== null) {
      s.Nine = true;
      s.Stretch = Flag(nine, 'stretch');
      s.L = Int(border, 'l', 0); s.T = Int(border, 't', 0);
      s.R = Int(border, 'r', 0); s.B = Int(border, 'b', 0);
    }
    return s;
  };
  /** A colour at this light, its alpha as it was. (C# writes it out at each place.) */
  function Lighted(p, light) { return p & 0xFF000000 | ((p >>> 16 & 255) * light / 255 | 0) << 16 | ((p >>> 8 & 255) * light / 255 | 0) << 8 | (p & 255) * light / 255 | 0; }

  function Canvas(w, h) { this.W = w; this.H = h; this.Px = new Uint32Array(w * h); this.Said = null; this.Unclip(); }

  Canvas.prototype.Clip = function (x, y, w, h) {
    this.cx0 = Math.max(0, x); this.cy0 = Math.max(0, y); this.cx1 = Math.min(this.W, x + w); this.cy1 = Math.min(this.H, y + h);
  };
  Canvas.prototype.Unclip = function () { this.cx0 = 0; this.cy0 = 0; this.cx1 = this.W; this.cy1 = this.H; };

  /** "#rrggbb" or "#rrggbbaa" as a colour times its alpha. */
  function Colour(hex) {
    if (typeof hex !== 'string' || hex.length < 7) return 0;
    const six = hex.substring(1, 7), two = hex.substring(7, 9);
    if (!/^[0-9a-fA-F]{6}$/.test(six)) return 0;
    const rgb = parseInt(six, 16), a = hex.length < 9 ? 255 : /^[0-9a-fA-F]{2}$/.test(two) ? parseInt(two, 16) : 0;
    return Argb(a, rgb >> 16 & 255, rgb >> 8 & 255, rgb & 255);
  }
  function Argb(a, r, g, b) {
    return (a << 24 | ((r * a + 127) / 255 | 0) << 16 | ((g * a + 127) / 255 | 0) << 8 | ((b * a + 127) / 255 | 0)) >>> 0;
  }

  /** One colour over another. (n + 1 + (n >> 8)) >> 8 is n / 255 cut, for every n there is here. */
  function Over(under, c) {
    const a = c >>> 24;
    if (a === 255) return c;
    if (a === 0) return under;
    const k = 255 - a, na = (under >>> 24) * k + 127, nr = (under >>> 16 & 255) * k + 127, ng = (under >>> 8 & 255) * k + 127, nb = (under & 255) * k + 127;
    return (na + 1 + (na >> 8) >> 8) + a << 24
      | (nr + 1 + (nr >> 8) >> 8) + (c >>> 16 & 255) << 16
      | (ng + 1 + (ng >> 8) >> 8) + (c >>> 8 & 255) << 8
      | (nb + 1 + (nb >> 8) >> 8) + (c & 255);
  }

  Canvas.prototype.Clear = function () { this.Px.fill(0); if (this.Said !== null) this.Said.length = 0; };

  /** One pixel. */
  Canvas.prototype.Dot = function (x, y, c) {
    if (c !== 0 && x >= this.cx0 && x < this.cx1 && y >= this.cy0 && y < this.cy1) { const i = y * this.W + x; this.Px[i] = Over(this.Px[i], c); }
  };
  /** The texts drawn on it, where somebody wants to know (Snow.cs). */
  Canvas.prototype.Say = function (s, x, y, w, rgb) { this.Said.push({ Text: s, X: x, Y: y, W: w, Rgb: rgb, CX: this.cx0, CY: this.cy0, CW: this.cx1 - this.cx0, CH: this.cy1 - this.cy0 }); };

  Canvas.prototype.Fill = function (x, y, w, h, c) {
    const Px = this.Px, W = this.W, a = c >>> 24, x0 = Math.max(this.cx0, x), x1 = Math.min(this.cx1, x + w), y0 = Math.max(this.cy0, y), y1 = Math.min(this.cy1, y + h);
    if (a === 0 || x1 <= x0) return;
    if (a === 255) {
      if (x1 - x0 < 12) for (let j = y0; j < y1; j++) for (let i = j * W + x0, end = j * W + x1; i < end; i++) Px[i] = c;
      else for (let j = y0; j < y1; j++) Px.fill(c, j * W + x0, j * W + x1);
      return;
    }
    // (much of what is under a fill is one colour: the last answer is often the next one)
    let was = -1, now = 0;
    for (let j = y0; j < y1; j++) for (let i = j * W + x0, end = j * W + x1; i < end; i++) {
      const p = Px[i];
      if (p !== was) { was = p; now = Over(p, c); }
      Px[i] = now;
    }
  };

  /** A fill whose colour goes from one to the other, top to bottom (the game's dark behind a screen). */
  Canvas.prototype.Gradient = function (x, y, w, h, top, bottom) {
    for (let j = 0; j < h; j++) this.Fill(x, y + j, w, 1, Mixed(top, bottom, h < 2 ? 0 : j / (h - 1)));
  };
  /** (C#: Canvas.Between) */
  function Mixed(a, b, t) {
    let r = 0;
    for (let s = 0; s < 32; s += 8) r |= Round((a >>> s & 255) * (1 - t) + (b >>> s & 255) * t) << s;
    return r >>> 0;
  }

  /** A part of a sprite drawn into a box; stretched (nearest) when the sizes differ. */
  Canvas.prototype.Piece = function (s, x, y, w, h, sx, sy, sw, sh) {
    const Px = this.Px, W = this.W, i0 = Math.max(0, this.cx0 - x), i1 = Math.min(w, this.cx1 - x), j0 = Math.max(0, this.cy0 - y), j1 = Math.min(h, this.cy1 - y);
    if (i1 <= i0) return;
    const whole = w === sw && s.Solid();
    for (let j = j0; j < j1; j++) {
      const from = (sy + (h === sh ? j : div(j * sh, h))) * s.W + sx, to = (y + j) * W + x;
      if (whole) { Px.set(s.Px.subarray(from + i0, from + i1), to + i0); continue; }
      for (let i = i0; i < i1; i++) {
        const c = s.Px[from + (w === sw ? i : (i * sw / w | 0))];
        if (c !== 0) Px[to + i] = Over(Px[to + i], c);
      }
    }
  };

  /** The top left part of a sprite, as it is. */
  Canvas.prototype.Part = function (s, x, y, w, h) { if (s !== null) this.Piece(s, x, y, w, h, 0, 0, w, h); };

  /** The top left sw by sh of a sprite, made bigger, every pixel a block of them. */
  Canvas.prototype.Big = function (s, x, y, w, h, sw, sh) { if (s !== null && w > 0 && h > 0) this.Piece(s, x, y, w, h, 0, 0, Math.max(1, Math.min(sw, s.W)), Math.max(1, Math.min(sh, s.H))); };

  /** A sprite made smaller: each pixel is the mean of those it covers. */
  Canvas.prototype.Shrink = function (s, x, y, w, h) {
    for (let j = 0; j < h; j++) {
      const dy = y + j, y0 = div(j * s.H, h), y1 = Math.max(y0 + 1, div((j + 1) * s.H, h));
      if (dy < this.cy0 || dy >= this.cy1) continue;
      for (let i = 0; i < w; i++) {
        const dx = x + i, x0 = div(i * s.W, w), x1 = Math.max(x0 + 1, div((i + 1) * s.W, w));
        if (dx < this.cx0 || dx >= this.cx1) continue;
        let a = 0, r = 0, g = 0, b = 0;
        const n = (x1 - x0) * (y1 - y0);
        for (let v = y0; v < y1; v++)
          for (let u = x0; u < x1; u++) { const p = s.Px[v * s.W + u]; a += p >>> 24; r += p >>> 16 & 255; g += p >>> 8 & 255; b += p & 255; }
        const c = div(a, n) << 24 | div(r, n) << 16 | div(g, n) << 8 | div(b, n), at = dy * this.W + dx;
        if (c !== 0) this.Px[at] = Over(this.Px[at], c);
      }
    }
  };

  /** The parts of one side of a nine-slice: place, length, place in the sprite, length there. */
  function Parts(size, lo, hi, src, stretch) {
    const o = [];
    lo = Math.min(lo, div(size, 2));
    hi = Math.min(hi, size - lo);
    const inner = src - lo - hi, span = size - lo - hi;
    if (lo > 0) o.push([0, lo, 0, lo]);
    if (span > 0 && inner > 0) {
      if (stretch || inner === 1) o.push([lo, span, lo, inner]);
      else
        for (let k = 0; k * inner < span; k++) {
          const n = Math.min(inner, span - k * inner);
          o.push([lo + k * inner, n, lo, n]);
        }
    }
    if (hi > 0) o.push([size - hi, hi, src - hi, hi]);
    return o;
  }

  /** A sprite at any size, the game's way: corners kept, edges and middle tiled or stretched; one with no cuts is tiled. */
  Canvas.prototype.Draw = function (s, x, y, w, h) {
    if (s === null || w < 1 || h < 1) return;
    this.Piece(s.Sized(w, h), x, y, w, h, 0, 0, w, h);
  };

  /** What the mod sent of the look: the pictures by name and the letters. */
  function Look() { this.sprites = new Map(); this.glyphs = new Map(); this.TipFill = this.TipTop = this.TipBottom = 0; }
  Look.From = function (o) {
    const k = new Look(), letters = Str(o, 'letters', ''), all = Get(o, 'sprites'), font = Get(o, 'font'), tip = Get(o, 'tip');
    if (isMap(all)) for (const name of Object.keys(all)) { const s = Sprite.From(all[name], letters); if (s !== null) k.sprites.set(name, s); }
    if (isMap(font))
      for (const c of Object.keys(font)) {
        const v = font[c];
        if (c.length !== 1 || !Array.isArray(v) || v.length < 1 || typeof v[0] !== 'number') continue;
        k.glyphs.set(c, Glyph(int(v[0]), v.slice(1).map(function (r) { return typeof r === 'string' ? r : ''; })));
      }
    k.TipFill = Colour(Str(tip, 'fill'));
    k.TipTop = Colour(Str(tip, 'top'));
    k.TipBottom = Colour(Str(tip, 'bottom'));
    return k;
  };
  /** Runs: the '#' of the rows, three numbers for each line of them: where it starts, its row, how long it is. */
  function Glyph(advance, rows) {
    const runs = [];
    for (let j = 0; j < rows.length; j++)
      for (let i = 0; i < rows[j].length; i++) {
        if (rows[j][i] !== '#') continue;
        const from = i;
        while (i < rows[j].length && rows[j][i] === '#') i++;
        runs.push(from, j, i - from);
      }
    return { Advance: advance, Runs: runs };
  }
  /** More pictures and letters, beside those it has. */
  Look.prototype.Add = function (more) {
    const k = this;
    more.sprites.forEach(function (s, name) { k.sprites.set(name, s); });
    more.glyphs.forEach(function (g, c) { k.glyphs.set(c, g); });
  };
  Look.prototype.Get = function (name) { const s = this.sprites.get(name); return s === undefined ? null : s; };
  Look.prototype.Letter = function (c) {
    let g = this.glyphs.get(c);
    if (g === undefined) g = this.glyphs.get('?');
    return g === undefined ? null : g;
  };

  /** A text's width as the game counts it: every letter's advance, the last one's gap too. */
  Look.prototype.Width = function (s) {
    let w = 0;
    for (let i = 0; i < s.length; i++) { const g = this.Letter(s[i]); w += g === null ? 4 : g.Advance; }
    return w;
  };

  Look.prototype.Text = function (to, s, x, y, rgb) {
    const shadow = 0xFF000000 + ((rgb & 0xFCFCFC) >> 2);
    if (to.Said !== null) to.Say(s, x, y, this.Width(s), rgb);
    this.Large(to, s, x + 1, y + 1, 1, shadow);
    this.Large(to, s, x, y, 1, 0xFF000000 + rgb);
  };
  /** A text with no shadow, as on the game's grey windows. */
  Look.prototype.Plain = function (to, s, x, y, argb) { this.Large(to, s, x, y, 1, argb); };
  Look.prototype.Centre = function (to, s, cx, y, rgb) { this.Text(to, s, cx - div(this.Width(s), 2), y, rgb); };

  /** A text whose every pixel is k by k. (C# has Letters beside it, for k = 1.) */
  Look.prototype.Large = function (to, s, x, y, k, c) {
    for (let i = 0; i < s.length; i++) {
      const g = this.Letter(s[i]);
      if (g === null) { x += 4 * k; continue; }
      const runs = g.Runs;
      if (x < to.cx1 && y < to.cy1) for (let n = 0; n < runs.length; n += 3) to.Fill(x + runs[n] * k, y + runs[n + 1] * k, runs[n + 2] * k, k, c);
      x += g.Advance * k;
    }
  };

  /** A text in lines no wider than max, cut between words. */
  Look.prototype.Wrap = function (s, max) {
    const o = [];
    let line = '';
    for (const w of s.split(' ')) {
      const t = line.length > 0 ? line + ' ' + w : w;
      if (line.length > 0 && this.Width(t) > max) { o.push(line); line = w; }
      else line = t;
    }
    if (line.length > 0) o.push(line);
    return o;
  };

  // ==================== Menu.cs ====================
  // The menu itself: one panel at a side of the app's window, so the chat and the world beside it are seen changing while a
  // person presses. Its pages are down the side, a search box finds any row by plain words, every choice is a button of its
  // own, and the last change can be undone. It knows no option: a press is told to the mod, and the mod answers with the
  // pages as they are then. Until that answer the row shows what was pressed, so a press shows at once.
  // The parts are the game's own (its stone buttons, its slider, its text field, its tooltip, its letters).

  /** A row of a page. Tab: the only tab of its page it shows on. Wait: not for pressing just now. */
  function RowFrom(o) {
    const r = {};
    r.Kind = Str(o, 'k', 'head');
    r.Id = Str(o, 'id', '');
    r.Name = Str(o, 'name', '');
    r.Say = Str(o, 'say');
    r.Why = Str(o, 'why');
    r.Button = Str(o, 'button', '');
    r.Ask = Str(o, 'ask');
    r.Also = Str(o, 'also', '');
    r.Shut = Flag(o, 'shut'); r.Head = Flag(o, 'head'); r.Held = Flag(o, 'held');
    r.Pic = Str(o, 'pic', ''); r.Text = Str(o, 'text'); r.Design = Str(o, 'design');
    r.Url = Str(o, 'url'); r.Mark = Str(o, 'mark');
    r.Wait = Flag(o, 'wait'); r.Still = Flag(o, 'still'); r.Anyway = Flag(o, 'anyway');
    r.Roll = List_(o, 'roll').map(function (l) { return { Kind: Str(l, 'k', 'gap'), Text: Str(l, 't', '') }; });
    r.Of = Int(o, 'of', 0); r.Tab = Int(o, 'tab', -1);
    r.Slots = SlotsOf(o, 'slots'); r.Hot = SlotsOf(o, 'hot');
    r.Tiles = new Map();
    const tiles = Get(o, 'tiles');
    if (isMap(tiles)) for (const k of Object.keys(tiles)) if (typeof tiles[k] === 'string') r.Tiles.set(k, tiles[k]);
    r.Values = List_(o, 'values').map(function (v) { return typeof v === 'string' ? v : ''; });
    r.At = Int(o, 'at', 0);
    r.Def = Int(o, 'def', -1);
    r.On = Int(o, 'on', 0);
    r.Off = Int(o, 'off', 1);
    r.Cannot = List_(o, 'cannot').filter(function (c) { return typeof c === 'number'; }).map(int);
    r.Cards = List_(o, 'cards').map(function (c) {
      return { Id: Str(c, 'id', ''), Name: Str(c, 'name', ''), Say: Str(c, 'say', ''), Pic: Str(c, 'pic', ''), Go: Str(c, 'go'), Shut: Flag(c, 'shut'), On: Flag(c, 'on'), Off: Flag(c, 'off') };
    });
    return r;
  }
  /** (C#: Row.Changed) */
  function RowChanged(r) { return r.Def >= 0 && r.At !== r.Def && r.Values.length > 0 && r.Why === null; }

  /** Gap: a line over it, in the list of pages. */
  function SectionFrom(o) {
    return {
      Id: Str(o, 'id', ''), Name: Str(o, 'name', ''), Icon: Str(o, 'icon', ''), Say: Str(o, 'say', ''),
      Order: Int(o, 'order', 0), Gap: Flag(o, 'gap'), Also: Str(o, 'also', ''), Foot: Str(o, 'foot'),
      Rows: List_(o, 'rows').map(RowFrom),
    };
  }

  // ==================== Screens.cs: what the mod says ====================
  /** The things in slots, or the blocks to build with. */
  function SlotsOf(o, key) {
    return List_(o, key).map(function (s) {
      return { Id: Str(s, 'id', ''), Name: Str(s, 'name', ''), Say: Str(s, 'say', ''), Pic: Str(s, 'pic', ''), N: Int(s, 'n', 0), Pin: Flag(s, 'pin') };
    });
  }

  // ==================== Game.cs: what the mod says ====================
  /** What a page has at one place: a row by its id, a card of a row, a page to go to, or a heading. Beside: the row of the
   *  small square button at its right. */
  function GameItemFrom(o) {
    return {
      Head: Str(o, 'head'), Id: Str(o, 'id'), Card: Str(o, 'card'), Go: Str(o, 'go'),
      Label: Str(o, 'label'), Stop: Str(o, 'stop'), Tip: Str(o, 'tip'), Wide: Flag(o, 'wide'), Beside: Str(o, 'beside'),
    };
  }
  function GamePages(o) {
    return List_(o, 'pages').map(function (p) {
      const f = Get(p, 'foot');
      return {
        Id: Str(p, 'id', ''), Kind: Str(p, 'kind', 'list'), Title: Str(p, 'title', ''), Side: Str(p, 'side', ''), Info: Flag(p, 'info'),
        Top: List_(p, 'top').map(GameItemFrom), Items: List_(p, 'items').map(GameItemFrom), Foot: f !== null ? GameItemFrom(f) : null,
      };
    });
  }

  // ==================== Update.cs: its pictures ====================
  // 13 by 13. w: white, y: yellow, g: green, r: red
  const Around = [
    '.............', '....wwwww..w.', '...wwwwwwwww.', '..www...wwww.', '..ww...wwwww.', '..w..........', '.............',
    '..........w..', '.wwwww...ww..', '.wwww...www..', '.wwwwwwwww...', '.w..wwwww....', '.............',
  ];
  /** The same, an eighth of a turn on. */
  const AroundOn = [
    '.............', '....wwwww....', '....wwwwww...', '.........ww..', '..w.......ww.', '.www......ww.', 'wwwww...wwwww',
    '.ww......www.', '.ww.......w..', '..ww.........', '...wwwwww....', '....wwwww....', '.............',
  ];
  const Good = [
    '.............', '.............', '..........gg.', '.........ggg.', '........ggg..', '.......ggg...', '.gg...ggg....',
    '.ggg.ggg.....', '..ggggg......', '...ggg.......', '....g........', '.............', '.............',
  ];
  const Down = [
    '...www....yy.', '...www....yy.', '...www....yy.', '...www....yy.', '...www.......', 'wwwwwwwww.yy.', '.wwwwwww..yy.',
    '..wwwww......', '...www.......', '....w........', '.............', 'wwwwwwwww....', '.............',
  ];
  const Cross = [
    '.............', '.............', '..rr.....rr..', '..rrr...rrr..', '...rrr.rrr...', '....rrrrr....', '.....rrr.....',
    '....rrrrr....', '...rrr.rrr...', '..rrr...rrr..', '..rr.....rr..', '.............', '.............',
  ];
  /** The sand, from full above to full below. */
  const Glass = [
    ['..wwwwwwwww..', '...w.....w...', '...wyyyyyw...', '...wyyyyyw...', '....wyyyw....', '.....wyw.....', '.....w.w.....', '....w...w....', '...w.....w...', '...w.....w...', '...w.....w...', '..wwwwwwwww..', '.............'],
    ['..wwwwwwwww..', '...w.....w...', '...w.....w...', '...wyyyyyw...', '....wyyyw....', '.....wyw.....', '.....wyw.....', '....w.y.w....', '...w..y..w...', '...w..y..w...', '...w.yyy.w...', '..wwwwwwwww..', '.............'],
    ['..wwwwwwwww..', '...w.....w...', '...w.....w...', '...w.....w...', '....wyyyw....', '.....wyw.....', '.....wyw.....', '....w.y.w....', '...w..y..w...', '...w.yyy.w...', '...wyyyyyw...', '..wwwwwwwww..', '.............'],
    ['..wwwwwwwww..', '...w.....w...', '...w.....w...', '...w.....w...', '....w...w....', '.....w.w.....', '.....w.w.....', '....w...w....', '...wyyyyyw...', '...wyyyyyw...', '...wyyyyyw...', '..wwwwwwwww..', '.............'],
  ];

  // ==================== Board.cs: its rules ====================
  /** How many screen pixels a game pixel is: 2, as the bar in the chat, and more on a screen the system makes bigger (dpi: 96
   *  is 100%); fewer in a window with no room for it. The game's own menu is as big as the game's Auto makes it: the largest
   *  whole number that leaves at least 320 by 240. */
  function ScaleFor(w, h, dpi, game) {
    if (game) { let g = 1; while (div(w, g + 1) >= 320 && div(h, g + 1) >= 240) g++; return g; }
    let s = Math.max(2, div(dpi * 2 + 40, 96));
    while (s > 1 && (div(w, s) < 320 || div(h, s) < 220)) s--;
    return s;
  }
  /** After a drawing: how long until what moves is drawn again; 0: nothing moves. step: the snow's (SnowStep). */
  function BeatIn(moving, rolling, step) { return moving ? (rolling ? 15 : step > 0 ? 50 : 33) : step > 0 ? step : 0; }
  /** After a drawing: how long until what waits is due; 0: nothing waits. tip, toast, turn: ms, or -1 (TipDue, ToastDue, TurnDue). */
  function OnceIn(moving, tip, toast, turn) {
    let due = tip < 0 ? toast : toast < 0 ? tip : Math.min(tip, toast);
    if (turn > 0) due = due < 0 ? turn : Math.min(due, turn);
    return due > 0 && !moving ? due + 5 : 0;
  }

  // the menu's sizes and colours
  const Wide = 372;
  const Head = 34, Foot = 28, Nav = 94, NavSmall = 28, BarWide = 6, Pad = 8;
  const White = 0xFFFFFF, Soft = 0xB4B4B4, Dim = 0x8A8A8A, Yellow = 0xFFFF55, Gold = 0xFFAA00, Green = 0x7CFC5A;
  /** Kinds of rows the search does not show: headings, pictures, figures. */
  const Unfound = ['head', 'looks', 'tabs', 'house', 'houses', 'bar', 'acts', 'inv', 'grid', 'stat', 'line'];
  const TipDelay = 350, ToastSlide = 600, ToastStay = 5000;
  const Stone_ = 20, GameRow = 25, GameFoot = 33;               // Game.cs
  const Cols = 7, High = 5, Side = 18;                          // Screens.cs
  const RollSpeed = 30;                                         // Credits.cs: game pixels a second
  const TurnMs = 125, SandMs = 375;                             // Update.cs

  /** A place on the panel that can be pressed. Key: its name, the same after every change; Do: what a press does; Quick: its
   *  tooltip shows at once, beside the pointer. */
  function Spot(key, act, x, y, w, h, r) {
    this.Key = key; this.Do = act; this.X = x; this.Y = y; this.W = w; this.H = h; this.Row = r;
    this.Tip = null; this.More = null; this.Value = 0; this.InList = false; this.Off = false; this.Quick = false; this.Card = null; this.Slot = null;
  }
  Spot.prototype.Has = function (x, y) { return x >= this.X && x < this.X + this.W && y >= this.Y && y < this.Y + this.H; };

  function Menu(host) {
    const sections = [];
    const spots = [];
    let look = null;
    let page = '', find = '', ask = null, focus = null, over = null, hold = null;
    let W = 640, H = 360;
    let mx = -1, my = -1, scroll = 0, bodyHeight = 0;
    let open = false, barHeld = false, keys = false;
    let overSince = 0;
    let slid = null;

    let Name = 'Hungerbar';
    /** The panel is at the right side. */
    let Right = false;
    let Dirty = true, Moving = false;

    let last = null, canUndo = false;
    let toastTitle = null, toastLines = [], toastAt = 0;

    function Now() { return Math.floor(host.now()); }
    /** A line for the mod. */
    function tell(line) { host.tell(line); }
    /** Takes the menu away, for this reason. */
    function leave(why) { host.leave(why); }

    // ---------- what the mod says ----------
    function SetLook(l) { look = l; figures = null; ground = null; Changed(); }
    function AddLook(more) { if (look !== null) { look.Add(more); figures = null; ground = null; Changed(); } }
    function SetSection(s) {
      const was = SectionOf(s.Id);
      if (was !== null)
        for (const r of s.Rows) {
          const o = was.Rows.find(function (q) { return q.Kind === r.Kind && q.Id === r.Id; });
          if (o === undefined) continue;
          if (r.Kind === 'tabs') r.At = o.At;                                          // the tab the person is on
          if (r.Kind === 'house' && stroke !== '' && house === o) { r.Design = o.Design; house = r; } // a stroke not ended
        }
      for (let i = sections.length - 1; i >= 0; i--) if (sections[i].Id === s.Id) sections.splice(i, 1);
      sections.push(s);
      sections.sort(function (a, b) { return a.Order - b.Order; });
      // a slider in the hand keeps its place
      if (hold !== null && slid !== null) for (const r of s.Rows) if (r.Id === slid.Id) { r.At = slid.At; slid = r; }
      Changed();
    }
    function SectionOf(id) { const s = sections.find(function (x) { return x.Id === id; }); return s === undefined ? null : s; }
    function SetLast(text, undo) { last = text; canUndo = undo; Changed(); }
    function Open(id) {
      if (sections.length === 0) return false;
      if (!Known(id)) id = Game ? 'menu' : sections[0].Id;
      trail.length = 0; link = null; roll = null;
      page = id; open = true; find = ''; ask = focus = hold = null; over = null; scroll = 0; barHeld = false; ForgetScreens(); typed = '';
      Changed();
      return true;
    }
    function Toast(title, text) {
      toastTitle = title;
      toastLines = look === null || !some(text) ? [] : look.Wrap(text, 200);
      toastAt = Now();
      Dirty = true;
    }
    function Forget() { ForgetSnow(); open = false; over = focus = hold = ask = null; find = ''; last = null; canUndo = false; barHeld = false; toastTitle = null; mx = my = -1; keys = false; trail.length = 0; link = null; roll = null; ForgetScreens(); }

    // ---------- where everything is ----------
    function PanelW() { return Math.min(W, Wide); }
    function PanelX() { return Right ? W - PanelW() : 0; }
    function NavW() { return PanelW() >= 346 ? Nav : NavSmall; }
    function ListX() { return Game ? div(W, 2) - div(ListW(), 2) : PanelX() + NavW() + Pad; }
    function ListW() { return Game ? Math.min(310, W - 10) : PanelW() - NavW() - Pad - BarWide - 6; }
    function ListTop() { return Game ? GameTop() : Head; }
    function ListHigh() { return Math.max(20, H - ListTop() - (Game ? GameFoot : Foot)); }
    function MaxScroll() { return Math.max(0, bodyHeight - ListHigh()); }
    function BarX() { return Game ? Math.min(div(W, 2) + 163, W - BarWide) : PanelX() + PanelW() - BarWide - 2; }
    function BarHigh() { const high = ListHigh(); return Math.max(24, Math.min(high, int(high * high / Math.max(1, bodyHeight)))); }
    function BarY() { const most = MaxScroll(); return ListTop() + (most <= 0 ? 0 : int(scroll * (ListHigh() - BarHigh()) / most)); }

    function Resize(w, h) {
      if (w === W && h === H) return;
      W = w; H = h;
      Changed();
    }
    /** Something may have moved: every place is worked out again. */
    function Changed() {
      Dirty = true;
      if (look === null || !open) return;
      Lay(null);
      if (scroll > MaxScroll()) { scroll = MaxScroll(); Lay(null); }
      Point();
    }
    function At(key) {
      if (key !== null) for (const s of spots) if (s.Key === key) return s;
      return null;
    }
    function OnBar(x, y) { const at = BarX(), top = ListTop(); return MaxScroll() > 0 && x >= at - 2 && x < at + BarWide + 2 && y >= top && y < top + ListHigh(); }

    function Point() {
      const was = over;
      over = null;
      if (hold !== null) over = hold;
      else if (!barHeld)
        for (let i = spots.length - 1; i >= 0; i--) {
          const s = spots[i];
          if (!s.Has(mx, my) || (s.InList && (my < ListTop() || my >= ListTop() + ListHigh()))) continue;
          over = s.Key;
          break;
        }
      if (over !== was) { overSince = Now(); Dirty = true; }
    }

    function Shape() {
      if (barHeld) return 'updown';
      if (hold !== null) return 'sideways';
      if (OnSnow()) return 'point';
      const s = At(over);
      if (s !== null) return s.Off ? 'no' : 'point';
      return 'arrow';
    }

    // ---------- the pointer ----------
    function MouseMove(x, y) {
      const dy = y - my, x0 = mx, y0 = my;
      const moved = x !== mx || y !== my;
      mx = x; my = y;
      if (!open || !moved || roll !== null) return;
      keys = false;
      if (barHeld) { SetScroll(scroll + dy * MaxScroll() / Math.max(1, ListHigh() - BarHigh())); return; }
      if (stroke !== '') DragPaint(x0, y0, x, y);
      if (carry !== null) Dirty = true;
      if (hold !== null) Slide(x);
      if (held !== null || pressed !== null || pressedOn !== null) { SnowMove(x, y); return; }
      Point();
      if (hold === null && stroke === '') SnowMove(x, y);
      if (Game && over !== null && At(over) !== null && At(over).Tip !== null) Dirty = true; // (its tooltip goes with the pointer)
    }
    function MouseGone() {
      if (hold !== null || barHeld || stroke !== '' || held !== null) return;
      StopRoll();
      mx = my = -1;
      Point();
    }
    function MouseDown(x, y, shift) {
      MouseMove(x, y);
      if (!open) return;
      if (roll !== null) { EndRoll(); return; }
      shifted = shift;
      // beside the panel: that is a press on the app, so the menu goes
      if (!Game && (x < PanelX() || x >= PanelX() + PanelW())) { leave('outside'); return; }
      if (OnBar(x, y)) { barHeld = true; if (y < BarY() || y >= BarY() + BarHigh()) SetScroll((y - ListTop() - BarHigh() / 2) * MaxScroll() / Math.max(1, ListHigh() - BarHigh())); return; }
      if (SnowDown(x, y)) { focus = null; return; }
      const s = At(over);
      focus = null;
      if (typing !== null && (s === null || s.Do !== 'field' && s.Do !== 'send')) { typing = null; Changed(); }
      if (carry !== null && (s === null || s.Do !== 'hot' && s.Do !== 'bag')) { carry = null; Changed(); if (s === null) return; }
      if (s === null || s.Off) return;
      if (s.Do === 'cell') { StartStroke(s, Brush(s.Row)[0]); return; }
      if (s.Do === 'slide') { hold = s.Key; slid = s.Row; Slide(x); return; }
      Press(s);
    }
    function MouseUp() {
      if (SnowUp()) return;
      EndStroke();
      if (hold !== null) { hold = null; slid = null; Dirty = true; }
      barHeld = false;
      Point();
    }
    function Wheel(notches) { if (roll !== null) { rolled = Math.max(0, rolled - notches * 30); return; } if (open && !barHeld && hold === null) SetScroll(scroll - notches * (Game ? GameRow : 44)); }
    function SetScroll(v) {
      v = Math.max(0, Math.min(MaxScroll(), v));
      if (int(v) === int(scroll)) { scroll = v; return; }
      scroll = v;
      Changed();
    }
    function Slide(x) {
      const s = At(hold);
      if (s === null || slid === null) return;
      const n = slid.Values.length - 1, i = RoundAway(Math.max(0, Math.min(1, (x - (s.X + 4)) / (s.W - 8))) * n);
      Step(slid, i);
    }
    function Step(r, i) {
      if (i === r.At || i < 0 || i >= r.Values.length) return;
      Same(r.Id, i);
      tell({ t: 'slide', id: r.Id, step: i });
    }
    /** The row, wherever it is shown, has this value now. */
    function Same(id, i) {
      for (const s of sections) for (const r of s.Rows) if (r.Id === id && r.Values.length > 0) r.At = i;
      Changed();
    }

    function Press(s) {
      const r = s.Row;
      if (PressScreen(s) || PressGame(s)) return;
      if (s.Do !== 'ask' && ask !== null) { ask = null; Changed(); }
      switch (s.Do) {
        case 'page': page = s.Key.substring(s.Key.indexOf(':') + 1); find = ''; scroll = 0; carry = null; chosen = -1; Changed(); tell({ t: 'go', page: page }); break;
        case 'side': Right = !Right; Changed(); tell({ t: 'side', right: Right }); break;
        case 'close': leave('button'); break;
        case 'clear': find = ''; scroll = 0; Changed(); break;
        case 'undo': tell({ t: 'undo' }); break;
        case 'set': if (r.At !== s.Value) { Same(r.Id, s.Value); tell({ t: 'set', id: r.Id, i: s.Value }); } break;
        case 'ask': ask = r.Id; Changed(); break;
        case 'act': tell({ t: 'act', id: r.Id }); if (r.Shut) leave('button'); break;
        case 'card': if (s.Card.Go !== null) { page = s.Card.Go; scroll = 0; find = ''; Changed(); tell({ t: 'go', page: page }); break; } tell({ t: 'act', id: r.Id + '.' + s.Card.Id }); if (s.Card.Shut) leave('button'); break;
      }
    }

    // ---------- the keys ----------
    /** A key by its Windows code; true when it was the menu's. Letters go to the search box from anywhere, by the key's own
     *  place, so it works with an Arabic or any other keyboard on. */
    function Key(vk, shift, ctrl) {
      if (!open) return false;
      if (roll !== null) { KeyRoll(vk); return true; }
      if (KeyScreen(vk, shift, ctrl) || Game && KeyGame(vk, ctrl)) return true;
      shifted = shift;
      if (vk === 0x1B) {
        if (ask !== null) { ask = null; Changed(); }
        else if (find.length > 0) { find = ''; scroll = 0; Changed(); }
        else leave('esc');
        return true;
      }
      if (ctrl) { if (vk === 0x5A && canUndo) tell({ t: 'undo' }); return true; }
      if (vk === 0x09) { Next(shift ? -1 : 1); return true; }
      const f = keys ? At(focus) : null;
      if (vk === 0x0D || (vk === 0x20 && find.length === 0)) { if (f !== null && !f.Off && f.Do !== 'slide') Press(f); return true; }
      if (vk === 0x25 || vk === 0x27) {
        if (f !== null && f.Do === 'slide') Step(f.Row, f.Row.At + (vk === 0x27 ? 1 : -1));
        else Near(vk === 0x27 ? 1 : -1, 0);
        return true;
      }
      if (vk === 0x26 || vk === 0x28) { Near(0, vk === 0x28 ? 1 : -1); return true; }
      if (vk === 0x21 || vk === 0x22) { SetScroll(scroll + (vk === 0x22 ? 1 : -1) * (ListHigh() - 30)); return true; }
      if (Game) return false; // (no search box in the game's menu)
      if (vk === 0x08) { if (find.length > 0) { find = find.substring(0, find.length - 1); scroll = 0; Changed(); } return true; }
      const c = vk >= 0x41 && vk <= 0x5A ? String.fromCharCode(vk + 32) : vk >= 0x30 && vk <= 0x39 && !shift ? String.fromCharCode(vk) : vk >= 0x60 && vk <= 0x69 ? String.fromCharCode(vk - 0x30) : vk === 0x20 ? ' ' : '';
      if (c === '') return false;
      if (find.length < 24) { find += c; scroll = 0; ask = null; Changed(); }
      return true;
    }
    function Next(by) {
      keys = true;
      const on = spots.filter(function (s) { return !s.Off; });
      if (on.length === 0) return;
      const i = on.findIndex(function (s) { return s.Key === focus; });
      Focus(on[i < 0 ? (by > 0 ? 0 : on.length - 1) : (i + by + on.length) % on.length]);
    }
    function Near(dx, dy) {
      let f = At(focus), best = null;
      if (f === null || !keys) { keys = true; f = At('page:' + page); if (f === null) { Next(1); return; } Focus(f); return; }
      let least = Infinity;
      for (const s of spots) {
        if (s === f || s.Off) continue;
        const x = s.X + s.W / 2 - (f.X + f.W / 2), y = s.Y + s.H / 2 - (f.Y + f.H / 2), ahead = dx !== 0 ? x * dx : y * dy, aside = Math.abs(dx !== 0 ? y : x);
        if (ahead < 4 || (dx !== 0 && aside > 60)) continue;
        const far = ahead + aside * (dx !== 0 ? 3 : 1.5);
        if (far < least) { least = far; best = s; }
      }
      if (best !== null) Focus(best);
    }
    function Focus(s) {
      focus = s.Key;
      overSince = Now();
      if (s.InList) {
        const top = ListTop(), high = ListHigh();
        if (s.Y < top + 16) SetScroll(scroll - (top + 16 - s.Y));
        else if (s.Y + s.H + 8 > top + high) SetScroll(scroll + s.Y + s.H + 8 - top - high);
      }
      Dirty = true;
    }

    // ---------- the panel, laid out and drawn in one go (c null: only the places) ----------
    function Add(key, act, x, y, w, h, r) {
      const s = new Spot(key, act, x, y, w, h, r);
      spots.push(s);
      return s;
    }
    function Lit(s) { return !s.Off && (keys ? s.Key === focus : s.Key === over); }

    function Draw(c) {
      Moving = turning = false;
      Dirty = false;
      c.Clear();
      c.Unclip();
      if (!open || look === null) return;
      if (roll !== null) { DrawRoll(c); DrawToast(c); return; }
      // beside the panel: nothing is seen, but a press there is the menu's (a wholly clear pixel lets it through)
      if (!Game) c.Fill(0, 0, W, H, Argb(1, 0, 0, 0));
      c.Said = Snows() ? c.Said !== null ? c.Said : [] : null;
      Lay(c);
      // (where it snows, what lies over the page is drawn over the snow too: DrawSnow)
      if (Snows()) { Seat(c.Said); return; }
      if (Game) GameTip(c); else Tooltip(c);
      DrawHand(c);
      DrawToast(c);
    }

    /** (not in C#) The page's ground, the same in every drawing until something here is another: kept, and copied. what: a
     *  name for all it depends on; the pictures' own change empties it (SetLook). */
    let ground = null;
    function Ground_(c, what, draw) {
      if (ground === null || ground.length > 4) ground = [];
      for (const g of ground) if (g.what === what && g.px.length === c.Px.length) { c.Px.set(g.px); return; }
      draw();
      ground.push({ what: what, px: c.Px.slice() });
    }

    function Lay(c) {
      spots.length = 0;
      if (Game) { LayGame(c); return; }
      const px = PanelX(), pw = PanelW(), nx = px, nw = NavW();
      if (c !== null) {
        c.Unclip();
        Ground_(c, 'side ' + W + ' ' + H + ' ' + Right, function () {
          c.Fill(px, 0, pw, H, 0xFF000000);
          Dark(c, 'tile.dirt', px, 0, pw, H, 60);
          c.Fill(px + nw, Head, pw - nw, H - Head - Foot, Argb(0x96, 0, 0, 0));
          c.Fill(px, Head, nw, H - Head - Foot, Argb(0x50, 0, 0, 0));
          const edge = Right ? px : px + pw - 1;
          c.Fill(edge, 0, 1, H, 0xFF000000); c.Fill(Right ? edge + 1 : edge - 1, 0, 1, H, Argb(0x60, 255, 255, 255));
        });
      }
      List(c);
      const now = Current();
      // ---------- the pages down the side
      let y = Head + 5;
      const step = Math.min(26, Math.max(14, div(H - Head - Foot - 16, Math.max(1, sections.length)))), pic = Math.min(16, step - 2);
      const gaps = H - Head - Foot - 8 >= step * sections.length + 10;
      for (const s of sections) {
        if (s.Gap && gaps) { if (c !== null) c.Fill(nx + 6, y + 1, nw - 12, 1, Argb(0x40, 255, 255, 255)); y += 5; }
        const t = Add('page:' + s.Id, 'page', nx + 2, y, nw - 4, step - 2, null);
        const on = s === now && find.length === 0;
        if (nw === NavSmall) t.Tip = s.Name;
        if (c !== null) {
          if (on) { c.Fill(t.X, t.Y, t.W, t.H, Argb(0x50, 255, 255, 255)); c.Fill(t.X, t.Y, 2, t.H, 0xFFFFFFFF); }
          else if (Lit(t)) c.Fill(t.X, t.Y, t.W, t.H, Argb(0x28, 255, 255, 255));
          Icon(c, s.Icon, t.X + 4 + div(16 - pic, 2), t.Y + div(t.H - pic, 2), pic);
          if (nw !== NavSmall) look.Text(c, Cut(s.Name, nw - 30), t.X + 24, t.Y + div(t.H - 8, 2), on ? White : Lit(t) ? White : Soft);
          Ring(c, t);
        }
        y += step;
      }
      // ---------- the head: the name, the search box, the side, close
      const ex = px + pw - 8 - 20;
      Small(c, Add('close', 'close', ex, 7, 20, 20, null), 'X', 'Close (Esc)');
      Small(c, Add('side', 'side', ex - 22, 7, 20, 20, null), Right ? '<' : '>', Right ? 'Move to the left side' : 'Move to the right side');
      const fx = ListX(), fw = ex - 22 - 6 - fx;
      if (c !== null) {
        Icon(c, 'item.grass', px + 6, 9, 16);
        if (nw !== NavSmall) look.Text(c, Cut(Name.split(' ')[0], nw - 26), px + 26, 13, White);
        c.Draw(look.Get(find.length > 0 ? 'widget.textFieldHighlighted' : 'widget.textField'), fx, 7, fw, 20);
        if (look.Get('widget.textField') === null) { c.Fill(fx, 7, fw, 20, find.length > 0 ? 0xFFFFFFFF : 0xFFA0A0A0); c.Fill(fx + 1, 8, fw - 2, 18, 0xFF000000); }
        if (find.length > 0) look.Text(c, find + '_', fx + 5, 13, White); else look.Text(c, Cut('Type to search...', fw - 10), fx + 5, 13, Dim);
      }
      if (find.length > 0) Small(c, Add('clear', 'clear', fx + fw - 18, 9, 16, 16, null), 'x', 'Clear');
      // ---------- the foot: the last change, undo, done
      const fy = H - Foot;
      if (c !== null) { c.Draw(look.Get('menu.headerSeparator'), px, Head - 2, pw, 2); c.Draw(look.Get('menu.footerSeparator'), px, fy, pw, 2); }
      const d = Add('done', 'close', px + pw - 8 - 56, fy + 5, 56, 20, null);
      Stone(c, d, 'Done', false);
      let room = d.X - px - 14;
      if (canUndo) {
        const u = Add('undo', 'undo', d.X - 50, fy + 5, 46, 20, null);
        u.Tip = 'Take back the last change (Ctrl+Z)';
        Stone(c, u, 'Undo', false);
        room = u.X - px - 14;
      }
      if (c !== null) look.Text(c, Cut(!some(last) ? now !== null && now.Foot !== null ? now.Foot : 'Changes are saved by themselves' : last, room), px + 8, fy + 11, !some(last) ? Dim : Green);
    }

    function Current() { const s = SectionOf(page); return s !== null ? s : sections.length > 0 ? sections[0] : null; }

    function List(c) {
      const x = ListX(), w = ListW(), y0 = ListTop() - int(scroll);
      let y = y0 + 8;
      if (c !== null) c.Clip(PanelX() + NavW(), ListTop(), PanelW() - NavW(), ListHigh());
      if (Trim(find).length > 0) {
        let found = 0;
        const done = [];
        for (const s of sections) {
          // the page itself, by its name
          if (s.Id === 'home' || !Words(' ' + (s.Name + ' ' + s.Also + ' ').toLowerCase())) continue;
          if (found === 0) y = Heading(c, 'Pages', x, y, w);
          const p = Add('go:' + s.Id, 'page', x, y, w, 24, null);
          p.InList = true;
          if (c !== null) { c.Fill(x, y, w, 24, Argb(Lit(p) ? 0x40 : 0x12, 255, 255, 255)); Icon(c, s.Icon, x + 4, y + 4, 16); look.Text(c, s.Name, x + 26, y + 3, White); look.Text(c, Cut(s.Say, w - 32), x + 26, y + 13, Soft); Ring(c, p); }
          y += 26;
          found++;
        }
        for (const s of sections) {
          let headed = false;
          for (const r of s.Rows) {
            if (Unfound.indexOf(r.Kind) >= 0 || (s.Id === 'home' && r.Values.length > 0 && r.Id !== 'hidden') || !Finds(s, r) || done.indexOf(r.Id) >= 0) continue;
            done.push(r.Id);
            if (!headed) { y = Heading(c, s.Name, x, y, w); headed = true; }
            y = DrawRow(c, r, x, y, w);
            found++;
          }
        }
        if (found === 0 && c !== null) { look.Text(c, 'Nothing called "' + Trim(find) + '"', x, y + 4, White); look.Text(c, 'Try: snow, sun, hearts, glass, size', x, y + 18, Soft); }
        y += 40;
      }
      else {
        const s = Current();
        if (s === null) return;
        const said = look.Wrap(s.Say, w);
        if (c !== null) { look.Text(c, s.Name, x, y, White); for (const l of said) { y += 11; look.Text(c, l, x, y, Soft); } }
        else y += 11 * said.length;
        y += 15;
        let tab = -1;
        for (const r of s.Rows) {
          if (r.Kind === 'tabs') tab = r.At;
          else if (r.Tab >= 0 && r.Tab !== tab) continue;
          y = r.Kind === 'head' ? Heading(c, r.Name, x, y, w) : DrawRow(c, r, x, y, w);
        }
      }
      bodyHeight = y + 6 - y0;
      if (c === null) return;
      c.Unclip();
      if (MaxScroll() > 0) {
        c.Draw(look.Get('widget.scrollerBackground'), BarX(), ListTop(), BarWide, ListHigh());
        c.Draw(look.Get('widget.scroller'), BarX(), BarY(), BarWide, BarHigh());
      }
    }
    function Finds(s, r) {
      let all = ' ' + (r.Name + ' ' + (r.Say === null ? '' : r.Say) + ' ' + r.Also + ' ' + s.Name + ' ' + r.Values.join(' ') + ' ').toLowerCase();
      for (const k of r.Cards) all += k.Name.toLowerCase() + ' ';
      return Words(all);
    }
    function Words(all) {
      for (const t of Trim(find).split(' ')) if (t.length > 0 && all.indexOf(' ' + t) < 0 && !(t.length > 3 && all.indexOf(t) >= 0)) return false;
      return true;
    }

    function Heading(c, t, x, y, w) {
      y += 6;
      if (c !== null) { look.Text(c, t, x, y, Yellow); const tw = t.length > 0 ? look.Width(t) + 5 : 0; c.Fill(x + tw, y + 4, Math.max(0, w - tw), 1, Argb(0x38, 255, 255, 255)); }
      return y + 14;
    }

    /** One row; returns where the next one starts. (C#: Draw) */
    function DrawRow(c, r, x, y, w) {
      if (r.Kind === 'tiles') return Tiles(c, r, x, y, w);
      if (r.Kind === 'looks') return Looks(c, r, x, y, w);
      const made = DrawScreen(c, r, x, y, w);
      if (made >= 0) return made;
      const off = r.Why !== null, asking = ask === r.Id;
      const inner = x + 6, right = x + w - 6, gap = 2;
      // what is at the right of the words, and what goes under them
      let side = r.Kind === 'switch' ? 44 : (r.Kind === 'act' || r.Kind === 'roll') && !asking ? Math.max(46, look.Width(r.Button) + 14) : 0;
      let wide = null, all = 0;
      if (r.Kind === 'pick') {
        wide = [];
        for (let i = 0; i < r.Values.length; i++) { wide.push(Math.max(28, look.Width(r.Values[i]) + 12)); all += wide[i] + (i > 0 ? gap : 0); }
        if (all <= div(w * 45, 100)) side = all;
      }
      const say = asking ? r.Ask : off ? r.Why : r.Say !== null ? r.Say : '';
      const lines = say.length > 0 ? look.Wrap(say, w - 12 - (side > 0 ? side + 8 : 0)) : [];
      const top = y + 5, high = 10 + lines.length * 10, under = top + high + 2;
      let body = Math.max(high, side > 0 ? 20 : 0);
      const put = [];
      if (r.Kind === 'pick' && side === 0) {
        let lx = inner, ly = under;
        for (let i = 0; i < wide.length; i++) {
          if (lx > inner && lx + wide[i] > right) { lx = inner; ly += 20 + gap; }
          put.push([lx, ly, Math.min(wide[i], right - inner)]);
          lx += wide[i] + gap;
        }
        body = ly + 20 - top;
      }
      else if (r.Kind === 'pick') { let lx = right - side; for (const i of wide) { put.push([lx, top + div(body - 20, 2), i]); lx += i + gap; } }
      else if (r.Kind === 'slide' || (r.Kind === 'act' && asking)) body = under + 20 - top;
      else if (r.Kind === 'times') body = under + 44 - top;
      const h = body + 10;

      let whole = null;
      if (r.Kind === 'switch') {
        whole = Add('set:' + r.Id, 'set', x, y, w, h, r);
        whole.Value = r.At === r.On ? r.Off : r.On; whole.Off = off; whole.InList = true;
      }
      const hot = my >= y && my < y + h && mx >= x && mx < x + w && !keys && my >= ListTop() && my < ListTop() + ListHigh();
      if (c !== null) {
        c.Fill(x, y, w, h, Argb(hot ? 0x26 : 0x12, 255, 255, 255));
        look.Text(c, r.Name, inner, top, off ? Dim : White);
        for (let i = 0; i < lines.length; i++) look.Text(c, lines[i], inner, top + 11 + i * 10, off || asking ? Gold : Soft);
      }
      // back to how it came
      if (RowChanged(r) && r.Kind !== 'act') {
        const nx = inner + look.Width(r.Name) + 6, rw = look.Width('reset');
        if (nx + rw < right - side - 4) {
          const b = Add('reset:' + r.Id, 'set', nx - 2, top - 2, rw + 4, 12, r);
          b.Value = r.Def; b.InList = true; b.Tip = 'Back to: ' + r.Values[r.Def];
          if (c !== null) { look.Text(c, 'reset', nx, top, Lit(b) ? White : Gold); c.Fill(nx, top + 9, rw - 1, 1, 0xFF000000 + (Lit(b) ? White : Gold)); }
        }
      }
      switch (r.Kind) {
        case 'switch': if (c !== null) { Switch(c, right - 40, top + div(body - 20, 2), r.At === r.On, off, Lit(whole)); Ring(c, whole); } break;
        case 'pick':
          for (let i = 0; i < put.length; i++) {
            const b = Add('set:' + r.Id + ':' + i, 'set', put[i][0], put[i][1], put[i][2], 20, r);
            b.Value = i; b.InList = true; b.Off = off || r.Cannot.indexOf(i) >= 0;
            Stone(c, b, r.Values[i], r.At === i && !off);
          }
          break;
        case 'slide': {
          const b = Add('slide:' + r.Id, 'slide', inner, under, right - inner, 20, r);
          b.InList = true; b.Off = off;
          if (c !== null) {
            c.Draw(look.Get(keys && focus === b.Key ? 'widget.sliderHighlighted' : 'widget.slider'), b.X, b.Y, b.W, 20);
            const hx = b.X + Round(r.At / Math.max(1, r.Values.length - 1) * (b.W - 8));
            c.Fill(b.X + 1, b.Y + 1, Math.max(0, hx - b.X), 18, Argb(0x70, 0x3C, 0x85, 0x27));
            c.Draw(look.Get(Lit(b) ? 'widget.sliderHandleHighlighted' : 'widget.sliderHandle'), hx, b.Y, 8, 20);
            look.Centre(c, r.Values[r.At], b.X + div(b.W, 2), b.Y + 6, White);
          }
          break;
        }
        case 'act':
          if (asking) {
            const yes = Add('yes:' + r.Id, 'act', inner, under, 80, 20, r), no = Add('no:' + r.Id, 'no', inner + 84, under, 80, 20, r);
            yes.InList = no.InList = true;
            Stone(c, yes, 'Yes', false); Stone(c, no, 'No, keep it', false);
          }
          else {
            const b = Add('act:' + r.Id, r.Ask !== null ? 'ask' : r.Url !== null ? 'link' : 'act', right - side, top + div(body - 20, 2), side, 20, r);
            b.InList = true; b.Off = off || r.Wait;
            Stone(c, b, r.Button, false);
          }
          break;
        case 'times': Times(c, r, inner, under, right - inner); break;
        case 'roll': { const b = Add('roll:' + r.Id, 'roll', right - side, top + div(body - 20, 2), side, 20, r); b.InList = true; Stone(c, b, r.Button, false); break; }
      }
      return y + h + 2;
    }

    // ---------- the pictures ----------
    function Times(c, r, x, y, w) {
      const n = Math.max(1, r.Values.length), each = div(w - (n - 1) * 3, n);
      for (let i = 0; i < r.Values.length; i++) {
        const b = Add('set:' + r.Id + ':' + i, 'set', x + i * (each + 3), y, each, 44, r);
        b.Value = i; b.InList = true;
        if (c === null) continue;
        const on = r.At === i;
        const v = r.Values[i];
        c.Fill(b.X, b.Y, b.W, 32, on ? 0xFFFFFFFF : Lit(b) ? 0xFFA0A0A0 : 0xFF000000);
        Sky(c, v === 'Noon' ? 0 : v === 'Sunset' ? 1 : v === 'Night' ? 2 : 3, b.X + 1, b.Y + 1, b.W - 2, 30);
        if (i === 0) Icon(c, 'item.clock', b.X + div(b.W - 16, 2), b.Y + 8, 16);
        Label(c, v, b.X + div(b.W, 2), b.Y + 35, b.W, on ? Green : Lit(b) ? White : Soft);
        Ring(c, b);
      }
    }
    /** A small sky: 0 noon, 1 sunset, 2 night, 3 half day and half night. */
    function Sky(c, kind, x, y, w, h) {
      const half = div(w, 2);
      if (kind === 3) { Band(c, x, y, half, h, 0x78A7FF, 0xB9D2FF); Band(c, x + half, y, w - half, h, 0x04060F, 0x151B33); Icon(c, 'sky.sun', x + div(w, 4) - 8, y + 3, 16); Icon(c, 'sky.moonFull', x + div(w * 3, 4) - 8, y + 3, 16); }
      else {
        if (kind === 0) Band(c, x, y, w, h, 0x78A7FF, 0xB9D2FF); else if (kind === 1) Band(c, x, y, w, h, 0x3B4A86, 0xF08A3C); else Band(c, x, y, w, h, 0x04060F, 0x151B33);
        Icon(c, kind === 2 ? 'sky.moonFull' : 'sky.sun', x + div(w - 20, 2), y + (kind === 1 ? 9 : 1), 20);
        if (kind === 2) for (let i = 0; i < 7; i++) c.Fill(x + 2 + i * 11 % Math.max(1, w - 4), y + 2 + i * 5 % 17, 1, 1, 0xFFFFFFFF);
      }
      Ground(c, 'tile.grassSide', x, y + h - 6, w, 6, kind === 2 ? 110 : 255);
    }
    function Band(c, x, y, w, h, top, bottom) { c.Gradient(x, y, w, h, 0xFF000000 + top, 0xFF000000 + bottom); }

    function Tiles(c, r, x, y, w) {
      const n = Math.max(1, r.Cards.length), each = div(w - (n - 1) * 3, n);
      for (let i = 0; i < r.Cards.length; i++) {
        const k = r.Cards[i];
        const lines = look.Wrap(k.Name, each - 4);
        const b = Add('card:' + r.Id + ':' + k.Id, 'card', x + i * (each + 3), y + 2, each, 48, r);
        b.Card = k; b.InList = true;
        if (c === null) continue;
        Plate(c, b);
        Icon(c, k.Pic, b.X + div(b.W - 16, 2), b.Y + 5, 16);
        for (let l = 0; l < Math.min(2, lines.length); l++) look.Centre(c, lines[l], b.X + div(b.W, 2), b.Y + (lines.length > 1 ? 25 : 30) + l * 10, White);
        Ring(c, b);
      }
      return y + 56;
    }

    function Looks(c, r, x, y, w) {
      y = Heading(c, r.Name, x, y, w);
      if (c !== null && r.Say !== null) look.Text(c, Cut(r.Say, w), x, y - 2, Soft);
      y += 11;
      const each = div(w - 4, 2);
      for (let i = 0; i < r.Cards.length; i++) {
        const k = r.Cards[i];
        const b = Add('card:' + r.Id + ':' + k.Id, 'card', x + i % 2 * (each + 4), y + div(i, 2) * 82, each, 78, r);
        b.Card = k; b.InList = true;
        if (c === null) continue;
        const on = r.At === i;
        c.Fill(b.X, b.Y, b.W, b.H, on ? 0xFFFFFFFF : Lit(b) ? 0xFFA0A0A0 : 0xFF000000);
        c.Fill(b.X + 1, b.Y + 1, b.W - 2, b.H - 2, 0xFF1C1C1C);
        Scene(c, k.Pic, b.X + 1, b.Y + 1, b.W - 2, 46);
        look.Text(c, Cut(k.Name, b.W - 10), b.X + 5, b.Y + 51, on ? Green : White);
        const l = look.Wrap(k.Say, b.W - 8);
        look.Text(c, l.length > 1 ? Cut(k.Say, b.W - 8) : k.Say, b.X + 5, b.Y + 63, Soft);
        if (l.length > 1) b.Tip = k.Say;
        Ring(c, b);
      }
      return y + div(r.Cards.length + 1, 2) * 82 + 4;
    }
    /** A whole look, small: the sky and the ground (or the plain app), two messages, Steve, and the bar. */
    function Scene(c, pic, x, y, w, h) {
      const world = pic.includes('world'), sunset = pic.includes('sunset'), big = pic.includes('big');
      if (world || sunset) {
        if (sunset) Band(c, x, y, w, h, 0x3B4A86, 0xF08A3C); else Band(c, x, y, w, h, 0x78A7FF, 0xB9D2FF);
        Icon(c, 'sky.sun', x + w - 24, y + (sunset ? 14 : 2), 20);
        Ground(c, 'tile.grassSide', x, y + h - 12, w, 12, sunset ? 200 : 255);
        const s = look.Get('ent.steveFront');
        if (s !== null) c.Shrink(s, x + w - 38, y + h - 28, 8, 16);
      }
      else c.Fill(x, y, w, h, 0xFF262624);
      const glass = pic.includes('glass') ? Argb(0x80, 0, 0, 0) : Argb(0xFF, 0x32, 0x32, 0x30);
      c.Fill(x + 6, y + 5, 50, 7, glass); c.Fill(x + 8, y + 8, 40, 1, Argb(0xD0, 255, 255, 255));
      c.Fill(x + 6, y + 14, 62, 7, glass); c.Fill(x + 8, y + 17, 52, 1, Argb(0xD0, 255, 255, 255));
      const n = big ? 5 : 6, by = y + h - 11;
      for (let i = 0; i < n; i++) { Icon(c, 'heart.container', x + 5 + i * 8, by, 9); if (i < n - 1) Icon(c, 'heart.full', x + 5 + i * 8, by, 9); }
      if (pic.includes('numbers')) look.Text(c, '80%', x + 8 + n * 8 + 3, by + 1, White);
    }

    // ---------- the parts ----------
    function Stone(c, b, label, picked) {
      if (c === null) return;
      const lit = Lit(b);
      c.Draw(look.Get(b.Off ? 'widget.buttonDisabled' : lit ? 'widget.buttonHighlighted' : 'widget.button'), b.X, b.Y, b.W, b.H);
      if (picked && !Game) { c.Fill(b.X + 1, b.Y + 1, b.W - 2, b.H - 2, Argb(0xB8, 0x2F, 0x8F, 0x22)); c.Fill(b.X + 1, b.Y + 1, b.W - 2, 1, Argb(0x90, 0xB6, 0xFF, 0x9C)); c.Fill(b.X + 1, b.Y + b.H - 3, b.W - 2, 2, Argb(0x60, 0, 0, 0)); }
      Label(c, label, b.X + div(b.W, 2), b.Y + div(b.H - 8, 2), b.W - 4, b.Off ? 0xA0A0A0 : White);
    }
    function Plate(c, b) {
      c.Fill(b.X, b.Y, b.W, b.H, Lit(b) ? 0xFFFFFFFF : 0xFF000000);
      c.Fill(b.X + 1, b.Y + 1, b.W - 2, b.H - 2, 0xFF3A3A3A);
      c.Fill(b.X + 1, b.Y + 1, b.W - 2, 1, 0xFF6A6A6A); c.Fill(b.X + 1, b.Y + b.H - 2, b.W - 2, 1, 0xFF222222);
    }
    function Small(c, b, sign, tip) { b.Tip = tip; Stone(c, b, sign, false); }
    function Label(c, t, cx, y, room, rgb) { look.Centre(c, Cut(t, room), cx, y, rgb); }

    /** A switch: the handle at the right and green is on, at the left and dark is off. */
    function Switch(c, x, y, on, off, lit) {
      c.Fill(x, y, 40, 20, lit ? 0xFFFFFFFF : 0xFF000000);
      c.Fill(x + 1, y + 1, 38, 18, off ? 0xFF2A2A2A : on ? 0xFF3C8527 : 0xFF4A4A4A);
      c.Fill(x + 1, y + 1, 38, 1, off ? 0xFF1E1E1E : on ? 0xFF2A641C : 0xFF313131);
      look.Text(c, on ? 'ON' : 'OFF', on ? x + 7 : x + 17, y + 6, off ? Dim : White);
      const hx = on ? x + 26 : x;
      c.Draw(look.Get(off ? 'widget.buttonDisabled' : lit ? 'widget.buttonHighlighted' : 'widget.button'), hx, y, 14, 20);
    }
    function Ring(c, s) {
      if (!keys || s.Key !== focus) return;
      c.Fill(s.X, s.Y, s.W, 1, 0xFFFFFFFF); c.Fill(s.X, s.Y + s.H - 1, s.W, 1, 0xFFFFFFFF); c.Fill(s.X, s.Y, 1, s.H, 0xFFFFFFFF); c.Fill(s.X + s.W - 1, s.Y, 1, s.H, 0xFFFFFFFF);
    }
    function Icon(c, name, x, y, size) {
      const s = look.Get(name);
      if (s === null) return;
      if (s.W > size || s.H > size) c.Shrink(s, x, y, size, size);
      else c.Draw(s, x + div(size - s.W, 2), y + div(size - s.H, 2), s.W, s.H);
    }
    function Dark(c, tile, x, y, w, h, light) { const s = look.Get(tile); if (s !== null) c.Draw(s.Shade(light), x, y, w, h); }
    function Ground(c, tile, x, y, w, h, light) {
      const s = look.Get(tile);
      if (s === null) { c.Fill(x, y, w, h, 0xFF5A8F3C); return; }
      for (let i = 0; i < w; i += s.W) c.Part(s.Shade(light), x + i, y, Math.min(s.W, w - i), Math.min(h, s.H));
    }
    function Cut(t, room) {
      if (t === null) return '';
      if (look.Width(t) <= room) return t;
      while (t.length > 1 && look.Width(t + '...') > room) t = t.substring(0, t.length - 1);
      return TrimEnd(t) + '...';
    }

    function Tipped() { return At(keys ? focus : over); }
    /** How long until a tooltip that waits is due, or -1. */
    function TipDue() { const s = open && !Game ? Tipped() : null; if (s === null || s.Tip === null || s.Quick) return -1; const left = TipDelay - (Now() - overSince); return left > 0 ? left : -1; }
    function Tooltip(c) {
      const s = Tipped();
      if (s === null || s.Tip === null || barHeld || carry !== null || (!s.Quick && Now() - overSince < TipDelay)) return;
      let lines = look.Wrap(s.Tip, 170);
      const first = lines.length;
      if (some(s.More)) lines = lines.concat(look.Wrap(s.More, 170));
      let w = 0;
      const h = lines.length * 10 - 2;
      for (const l of lines) w = Math.max(w, look.Width(l));
      const x = Math.max(6, Math.min(W - w - 6, s.X + div(s.W, 2) - div(w, 2)));
      let y = s.Y + s.H + 7;
      if (y + h + 6 > H || (s.Quick && s.Y - h - 8 > 4)) y = s.Y - h - 8;
      TipBox(c, lines, first, x, y, w, h);
    }

    function DrawToast(c) {
      if (toastTitle === null) return;
      const t = Now() - toastAt;
      if (t >= ToastStay + ToastSlide) { toastTitle = null; return; }
      let f = t < ToastStay ? Math.min(1, t / ToastSlide) : (t - ToastStay) / ToastSlide;
      f = t < ToastStay ? f * f : 1 - f * f;
      let w = Math.max(160, 30 + look.Width(toastTitle));
      const h = 20 + Math.max(1, toastLines.length) * 12;
      for (const l of toastLines) w = Math.max(w, 30 + look.Width(l));
      const x = W - Round(w * f);
      const s = look.Get('toast.system');
      if (s !== null) c.Draw(s, x, 0, w, h);
      else { c.Fill(x, 0, w, h, 0xFF555555); c.Fill(x + 1, 1, w - 2, h - 2, 0xFF212121); }
      look.Text(c, toastTitle, x + 18, toastLines.length === 0 ? 12 : 7, Yellow);
      for (let n = 0; n < toastLines.length; n++) look.Text(c, toastLines[n], x + 18, 18 + n * 12, White);
      Moving = Moving || t < ToastSlide || t >= ToastStay;
    }
    /** How long until the toast on the screen starts to leave, or -1. */
    function ToastDue() { if (toastTitle === null) return -1; const left = ToastStay - (Now() - toastAt); return left > 0 ? left : 1; }

    // ==================== Game.cs ====================
    // The menu as the game's own: the Game Menu of its Esc key, the Options and their pages of stone buttons, over the whole
    // window, with the app dimmed and softened behind. It shows the same rows as the list at the side (Menu.cs); a page here
    // is only told which of them it has, and where. Sizes, places and what the keys do are the game's (its pause screen, its
    // Options screens, its list, its tab bar, its yes or no screen, its question before a link, its tooltips).

    /** The game's own look; else the list at a side. */
    let Game = false;
    /** The desktop softens what is behind the menu. */
    let Blurred = false;

    let game = [];
    const trail = [];                                            // the pages Esc and Done go back to
    let link = null;                                             // the link asked about
    let shifted = false;                                         // Shift was down in the press: a value goes back

    function SetGame(all) { game = all; Changed(); }
    function PageOf(id) { for (const p of game) if (p.Id === id) return p; return null; }
    function RowOf(id) {
      if (id !== null) for (const s of sections) for (const r of s.Rows) if (r.Id === id && r.Kind !== 'head') return r;
      return null;
    }
    function Known(id) { return Game && PageOf(id) !== null || SectionOf(id) !== null && !(Game && id === 'home'); }

    /** One look or the other. A menu that is open stays where the person is: at the same page in the new look. */
    function SetStyle(now) {
      if (now === Game) return;
      Game = now;
      if (!open) return;
      const was = page;
      trail.length = 0;
      if (Game) {
        let p = PageOf(page);
        if (p === null) { p = game.find(function (g) { return g.Side === was && g.Kind === 'list'; }); if (p === undefined) p = null; }
        const mine = page !== 'home' && SectionOf(was) !== null && p === null;
        page = mine ? was : p !== null ? p.Id : 'menu';
        if (page !== 'menu') trail.push('menu');
        if (p !== null && p.Id !== 'options' && p.Kind === 'list') trail.push('options');
      }
      else { const p = PageOf(page); if (p !== null) page = p.Side; }
      find = ''; focus = null; over = null; scroll = 0; ask = null; link = null; roll = null; ForgetScreens();
      Changed();
      tell({ t: 'go', page: page });
    }

    // ---------- where everything is ----------
    function OwnScreen() { return PageOf(page) === null; }
    function TabsOf(s) { return s !== null && s.Rows.length > 0 && s.Rows[0].Kind === 'tabs' ? s.Rows[0] : null; }
    function GameInfo() {
      const p = PageOf(page);
      const s = p === null ? Current() : p.Info ? SectionOf(p.Side) : null;
      return s === null || (p === null && s.Id !== 'house') ? null : s.Say;
    }
    function GameTop() { return OwnScreen() && TabsOf(Current()) !== null ? 24 : GameInfo() !== null ? 41 : 33; }

    function LayGame(c) {
      if (c !== null) {
        const back = look.Get('menu.inworldBackground');
        // the game softens the world behind its menus and darkens it; where the desktop cannot, its older, darker shade
        Ground_(c, 'game ' + W + ' ' + H + ' ' + Blurred, function () {
          if (Blurred) { c.Fill(0, 0, W, H, Argb(0x38, 0, 0, 0)); if (back !== null) c.Draw(back, 0, 0, W, H); else c.Fill(0, 0, W, H, Argb(0x60, 0, 0, 0)); }
          else c.Gradient(0, 0, W, H, Argb(0xC0, 0x10, 0x10, 0x10), Argb(0xD0, 0x10, 0x10, 0x10));
        });
        Bare(c, 0, H);
      }
      bodyHeight = 0;
      if (link !== null) { AskLink(c); return; }
      if (ask !== null) { AskFirst(c); return; }
      const p = PageOf(page);
      if (p === null) OwnPage(c);
      else if (p.Kind === 'pause') Pause(c, p);
      else if (p.Kind === 'main') Main(c, p);
      else GameList(c, p);
    }

    /** The Game Menu: two columns of 98, 8 apart, rows of 24, the first 50 down, all of it a quarter of the way down the
     *  screen. */
    function Pause(c, p) {
      let rows = 0, col = 0;
      const cx = div(W, 2);
      const items = p.Items.filter(Here);
      for (const i of items) { if (i.Wide) { rows += col + 1; col = 0; } else { rows += col; col = 1 - col; } }
      rows += col;
      let y = int((H - (50 + rows * 24 - 4)) * 0.25) + 50;
      col = 0;
      for (const i of items) {
        if (i.Wide) { if (col === 1) { y += 24; col = 0; } ItemOf(c, i, cx - 102, y, 204, false); y += 24; continue; }
        ItemOf(c, i, cx - 102 + col * 106, y, 98, false);
        if (col === 1) y += 24;
        col = 1 - col;
      }
      if (c === null) return;
      look.Centre(c, p.Title, cx, 40, White);
      look.Text(c, Name, 2, H - 10, White);
    }

    /** The Options: a row of two under the title, the grid in the middle, two buttons at the foot. */
    function Main(c, p) {
      const cx = div(W, 2), grid = div(p.Items.length + 1, 2) * 24, y = 61 + Math.max(0, div(H - 61 - GameFoot - grid, 2));
      for (let i = 0; i < p.Top.length; i++) ItemOf(c, p.Top[i], cx - 154 + i * 158, 29, 150, false);
      for (let i = 0; i < p.Items.length; i++) ItemOf(c, p.Items[i], cx - 154 + i % 2 * 158, y + div(i, 2) * 24, 150, false);
      if (p.Foot !== null) ItemOf(c, p.Foot, cx - 154, H - 27, 150, false);
      Button(c, 'done', 'back', p.Foot !== null ? cx + 4 : cx - 100, H - 27, p.Foot !== null ? 150 : 200, 'Done', false, false);
      if (c !== null) look.Centre(c, p.Title, cx, 12, White);
    }

    /** A page of the Options: a list of buttons, two beside each other, and Done. */
    function GameList(c, p) {
      const cx = div(W, 2), left = cx - 155, y0 = ListTop() - int(scroll);
      let y = y0 + 2, col = 0;
      ListFrame(c, true);
      for (const i of p.Items) {
        if (i.Head !== null) { if (col === 1) y += GameRow; col = 0; y = Head_(c, i.Head, y); continue; }
        const r = i.Id === null ? null : RowOf(i.Id);
        if (i.Id !== null && r === null) continue;
        if (r !== null && r.Kind === 'field') { if (col === 1) y += GameRow; col = 0; y = Field(c, r, left, y, 310) + 2; continue; }
        if (i.Wide) { if (col === 1) y += GameRow; col = 0; ItemOf(c, i, left, y + 2, 310, true); y += GameRow; continue; }
        const small = i.Beside === null ? null : RowOf(i.Beside);
        ItemOf(c, i, left + col * 160, y + 2, small !== null ? 150 - Stone_ - 4 : 150, true);
        if (small !== null) Square(c, small, left + col * 160 + 150 - Stone_, y + 2, true);
        if (col === 1) y += GameRow;
        col = 1 - col;
      }
      if (col === 1) y += GameRow;
      bodyHeight = y + 2 - y0;
      ListFrame(c, false);
      Titled(c, p.Title);
    }
    function Head_(c, t, y) { if (c !== null) look.Centre(c, t, div(W, 2), y + 5, White); return y + 16; }

    /** One of the menu's own screens: its rows in the game's list, its tabs in the game's tab bar. */
    function OwnPage(c) {
      const s = Current();
      if (s === null) return;
      const x = ListX(), w = ListW(), y0 = ListTop() - int(scroll);
      let y = y0 + 4;
      const tabs = TabsOf(s);
      const tab = tabs === null ? -1 : tabs.At;
      ListFrame(c, true);
      for (const r of s.Rows) {
        if (r === tabs || r.Tab >= 0 && r.Tab !== tab) continue;
        if (r.Kind === 'head') { y = r.Name.length > 0 ? Head_(c, r.Name, y + 2) : y + 6; continue; }
        const made = DrawScreen(c, r, x, y, w);
        if (made >= 0) { y = made; continue; }
        Option(c, r, r.Name, x, y + 2, w, true);
        y += GameRow;
      }
      bodyHeight = y + 4 - y0;
      ListFrame(c, false);
      if (tabs === null) {
        let title = s.Name;
        for (const p of game) for (const i of p.Items) if (i.Go === page) title = i.Label;
        Titled(c, title);
        return;
      }
      // the tab bar: at most 400 wide, black behind it, the line of the list only beside the tabs
      Button(c, 'done', 'back', div(W, 2) - 100, H - 27, 200, 'Done', false, false);
      const n = tabs.Values.length, each = div(div(Math.min(400, W), Math.max(1, n)), 2) * 2, tx = div(W - each * n, 2);
      if (c !== null) { c.Fill(0, 0, W, 22, 0xFF000000); c.Fill(tx, 22, each * n, 2, 0xFF000000); }
      for (let i = 0; i < n; i++) {
        const b = Add('tab:' + tabs.Id + ':' + i, 'tab', tx + i * each, 0, each, 24, tabs);
        b.Value = i;
        if (c === null) continue;
        const on = tabs.At === i;
        const face = look.Get(on ? 'widget.tabSelected' : Lit(b) ? 'widget.tabHighlighted' : 'widget.tab');
        if (face !== null) c.Draw(face, b.X, 0, each, 24);
        else { c.Fill(b.X, 0, each, 24, Lit(b) ? 0xFFFFFFFF : 0xFF000000); c.Fill(b.X + 1, 1, each - 2, on ? 23 : 22, on ? 0xFF6A6A6A : 0xFF3A3A3A); }
        const t = Cut(tabs.Values[i], each - 6);
        const tw = look.Width(t), ty = on ? 8 : 9;
        look.Centre(c, t, b.X + div(each, 2), ty, on ? White : Lit(b) ? White : 0xA0A0A0);
        if (on) c.Fill(b.X + div(each - tw, 2), 22, tw, 1, 0xFFFFFFFF);
      }
    }

    function Titled(c, title) {
      Button(c, 'done', 'back', div(W, 2) - 100, H - 27, 200, 'Done', false, false);
      if (c === null) return;
      const info = GameInfo();
      look.Centre(c, title, div(W, 2), info !== null ? 9 : 12, White);
      if (info !== null) look.Centre(c, Cut(info, W - 12), div(W, 2), 23, 0xA0A0A0);
    }
    /** The list's dark ground and its edges, before (start) and after what is in it. */
    function ListFrame(c, start) {
      if (c === null) return;
      const top = ListTop(), high = ListHigh();
      if (start) {
        const back = look.Get('menu.listBackground');
        Ground_(c, 'list ' + W + ' ' + H + ' ' + Blurred + ' ' + top + ' ' + high, function () {
          if (back !== null) c.Draw(back, 0, top, W, high); else c.Fill(0, top, W, high, Argb(0x73, 0, 0, 0));
        });
        Bare(c, top, high);
        c.Clip(0, top, W, high);
        return;
      }
      c.Unclip();
      c.Draw(look.Get('menu.headerSeparator'), 0, top - 2, W, 2); c.Draw(look.Get('menu.footerSeparator'), 0, top + high, W, 2);
      if (MaxScroll() > 0) { c.Draw(look.Get('widget.scrollerBackground'), BarX(), top, BarWide, high); c.Draw(look.Get('widget.scroller'), BarX(), BarY(), BarWide, BarHigh()); }
    }

    // ---------- the buttons ----------
    /** A card that is not on its page now (the New Year show, once its days are over) takes no room. */
    function Here(i) { return i.Card === null || CardOf(i) !== null; }
    function CardOf(i) {
      const dot = i.Card.indexOf('.');
      const of = RowOf(i.Card.substring(0, dot));
      if (of === null) return null;
      const k = of.Cards.find(function (q) { return q.Id === i.Card.substring(dot + 1); });
      return k === undefined ? null : k;
    }
    /** What a page has at one place. (C#: Item) */
    function ItemOf(c, i, x, y, w, inList) {
      if (i.Go !== null) {
        const s = Button(c, 'go:' + i.Go, i.Go === 'back' ? 'shut' : 'go', x, y, w, i.Label !== null ? i.Label : '', false, inList);
        s.Tip = i.Tip;
        return;
      }
      if (i.Card !== null) {
        const k = CardOf(i);
        if (k === null) return;
        const of = RowOf(i.Card.substring(0, i.Card.indexOf('.')));
        const s = Button(c, 'card:' + i.Card, 'card', x, y, w, k.Off ? k.Name : k.Shut ? i.Label : i.Stop !== null ? i.Stop : k.Name, k.Off, inList);
        s.Row = of; s.Card = k; s.Tip = k.Say.length > 0 ? k.Say : null;
        return;
      }
      const r = RowOf(i.Id);
      if (r !== null) Option(c, r, !some(i.Label) ? r.Name : i.Label, x, y, w, inList);
    }
    function Up(v) { return v === 'On' ? 'ON' : v === 'Off' ? 'OFF' : v; }

    /** A row of the menu as a button of the game: its name and what it is now. */
    function Option(c, r, name, x, y, w, inList) {
      let label = name, act = 'act';
      if (r.Kind === 'looks') { label = name + ': ' + (r.At >= 0 && r.At < r.Cards.length ? r.Cards[r.At].Name : 'Custom'); act = 'preset'; }
      else if (r.Kind === 'link') { act = 'link'; if (w > 200) label = name + ': ' + (r.Say === null ? '' : r.Say); }
      else if (r.Kind === 'roll') act = 'roll';
      else if (r.Values.length > 0) { label = name + ': ' + (r.Kind === 'switch' ? r.At === r.On ? 'ON' : 'OFF' : Up(r.Values[Math.max(0, Math.min(r.Values.length - 1, r.At))])); act = r.Kind === 'slide' ? 'slide' : 'cycle'; }
      else if (r.Ask !== null) act = 'ask';
      const off = r.Why !== null;
      if (act !== 'slide') { const b = Button(c, 'opt:' + r.Id, act, x, y, w, label, off, inList); b.Row = r; b.Tip = r.Kind === 'link' && w > 200 ? null : r.Say; b.More = r.Why; return; }
      const s = Add('slide:' + r.Id, 'slide', x, y, w, Stone_, r);
      s.InList = inList; s.Off = off; s.Tip = r.Say; s.More = r.Why;
      if (c === null) return;
      c.Draw(look.Get(keys && focus === s.Key ? 'widget.sliderHighlighted' : 'widget.slider'), x, y, w, Stone_);
      c.Draw(look.Get(Lit(s) ? 'widget.sliderHandleHighlighted' : 'widget.sliderHandle'), x + Round(r.At / Math.max(1, r.Values.length - 1) * (w - 8)), y, 8, Stone_);
      WordsOn(c, s, label);
    }
    function Button(c, key, act, x, y, w, label, off, inList) {
      const s = Add(key, act, x, y, w, Stone_, null);
      s.Off = off; s.InList = inList;
      if (c === null) return s;
      c.Draw(look.Get(off ? 'widget.buttonDisabled' : Lit(s) ? 'widget.buttonHighlighted' : 'widget.button'), x, y, w, Stone_);
      WordsOn(c, s, label);
      return s;
    }
    /** A button's words, in the middle; words wider than it glide to and fro inside it, as in the game. (C#: Words) */
    function WordsOn(c, s, label) {
      const rgb = s.Off ? 0xA0A0A0 : White;
      const wide = look.Width(label), room = s.W - 4, y = s.Y + 6;
      if (wide <= room) { look.Text(c, label, s.X + div(s.W, 2) - div(wide, 2), y, rgb); return; }
      const more = wide - room, top = s.InList ? Math.max(ListTop(), s.Y) : s.Y, end = s.InList ? Math.min(ListTop() + ListHigh(), s.Y + s.H) : s.Y + s.H;
      if (end <= top) return;
      const t = Now() / 1000, period = Math.max(more * 0.5, 3), f = Math.sin(Math.PI / 2 * Math.cos(Math.PI * 2 * t / period)) / 2 + 0.5;
      c.Clip(s.X + 2, top, room, end - top);
      look.Text(c, label, s.X + 2 - int(f * more), y, rgb);
      if (s.InList) c.Clip(0, ListTop(), W, ListHigh()); else c.Unclip();
      Moving = true;
    }

    // ---------- the questions ----------
    /** The title, 8 under it the message (lines 9 apart), 24 under that the buttons, all in the middle. */
    function Question(c, title, message) {
      const top = div(H - (9 + 8 + 9 * message.length + 24 + Stone_), 2);
      if (c !== null) { look.Centre(c, title, div(W, 2), top, White); for (let i = 0; i < message.length; i++) look.Centre(c, message[i], div(W, 2), top + 17 + i * 9, White); }
      return top + 17 + 9 * message.length + 24;
    }
    function AskFirst(c) {
      const r = RowOf(ask);
      if (r === null) { ask = null; return; }
      const y = Question(c, r.Name, look.Wrap(r.Ask !== null ? r.Ask : '', Math.max(100, W - 50)));
      Button(c, 'yes:' + r.Id, 'act', div(W, 2) - 154, y, 150, 'Yes', false, false).Row = r;
      Button(c, 'no:' + r.Id, 'no', div(W, 2) + 4, y, 150, 'No', false, false);
    }
    function AskLink(c) {
      const mail = IsMail(link.Url);
      const y = Question(c, mail ? 'Do you want to write an email or copy the address to your clipboard?' : 'Do you want to open this link or copy it to your clipboard?', look.Wrap(BareUrl(link.Url), Math.max(100, W - 50))), x = div(W, 2) - 50;
      Button(c, 'link:open', 'linkOpen', x - 105, y, 100, mail ? 'Write an Email' : 'Open in Browser', false, false);
      Button(c, 'link:copy', 'linkCopy', x, y, 100, 'Copy to Clipboard', false, false);
      Button(c, 'link:no', 'back', x + 105, y, 100, 'Cancel', false, false);
    }
    const MailTo = 'mailto:';
    function IsMail(url) { return url.startsWith(MailTo) && url.indexOf('@') > 0 && !/[?&" ]/.test(url); }
    /** A mail's address by itself; a page's as it is. (C#: Bare) */
    function BareUrl(url) { return IsMail(url) ? url.substring(MailTo.length) : url; }
    /** A page on the web in the person's own browser, or a new mail in their own mail program: only a link the mod sent, and
     *  only when pressed. */
    function OpenLink(r) {
      if (r.Url === null || !(r.Url.startsWith('https://') || IsMail(r.Url))) return;
      let went = false;
      try { went = host.openLink(r.Url); } catch (e) { went = false; }
      if (!went) { Toast(IsMail(r.Url) ? 'No mail program opened' : 'Your browser did not open', BareUrl(r.Url)); return; }
      tell({ t: 'link', id: r.Id });
    }

    // ---------- the presses and the keys ----------
    function PressGame(s) {
      switch (s.Do) {
        case 'shut': leave('button'); return true;
        case 'back': Back('button'); return true;
        case 'go': trail.push(page); To(s.Key.substring(3)); return true;
        case 'cycle': {
          const n = s.Row.Values.length, by = shifted ? n - 1 : 1;
          let i = s.Row.At;
          for (let k = 0; k < n; k++) { i = (i + by) % n; if (s.Row.Cannot.indexOf(i) < 0) break; }
          if (i !== s.Row.At) { Same(s.Row.Id, i); tell({ t: 'set', id: s.Row.Id, i: i }); }
          return true;
        }
        case 'preset': {
          const n = s.Row.Cards.length;
          if (n === 0) return true;
          s.Row.At = s.Row.At < 0 ? 0 : (s.Row.At + (shifted ? n - 1 : 1)) % n;
          Changed();
          tell({ t: 'act', id: s.Row.Id + '.' + s.Row.Cards[s.Row.At].Id });
          return true;
        }
        case 'link': if (Game) { link = s.Row; focus = null; Changed(); } else OpenLink(s.Row); return true;
        case 'linkOpen': { const r = link; link = null; focus = null; Changed(); if (r !== null) OpenLink(r); return true; }
        case 'linkCopy': { const r = link; link = null; focus = null; Changed(); if (r !== null && host.copy(BareUrl(r.Url))) Toast('Copied', r.Kind === 'link' ? r.Say !== null ? r.Say : '' : r.Url.split('https://').join('')); return true; }
        case 'roll': StartRoll(s.Row); return true;
      }
      return false;
    }
    function To(id) {
      LeaveSnow();
      page = Known(id) ? id : 'menu';
      scroll = 0; focus = null; find = ''; carry = null; chosen = -1; typing = null;
      Changed();
      tell({ t: 'go', page: page });
    }
    /** Done and Esc: the page before this one, or the app. */
    function Back(why) {
      if (link !== null || ask !== null) { link = null; ask = null; focus = null; Changed(); }
      else if (trail.length > 0) To(trail.pop());
      else leave(why);
    }
    /** The game's own keys: Esc goes back a page, E leaves the inventory. */
    function KeyGame(vk, ctrl) {
      if (vk === 0x1B || (vk === 0x45 && !ctrl && page === 'inventory')) { Back('esc'); return true; }
      return false;
    }

    // ---------- the tooltip ----------
    function Lift(a, b, h) {
      const l = Math.min(Math.abs(a - b), h);
      return RoundAway((h - 3) + (5 - (h - 3)) * l / h);
    }
    /** At the pointer and under the button, going with the pointer; under the button when the keys chose it. */
    function GameTip(c) {
      const s = Tipped();
      if (s === null || s.Tip === null || barHeld || carry !== null || stroke !== '') return;
      let lines = look.Wrap(s.Tip, 170);
      const first = lines.length;
      let w = 0, x, y;
      if (some(s.More)) lines = lines.concat(look.Wrap(s.More, 170));
      const h = lines.length === 1 ? 8 : lines.length * 10;
      for (const l of lines) w = Math.max(w, look.Width(l));
      if (keys) {
        x = s.X + 3; y = s.Y + s.H + 4;
        if (y + h + 3 > H) y = s.Y - 4 - h;
        if (x + w > W) x = Math.max(s.X + s.W - w - 3, 4);
      }
      else {
        const px = int(mx), py = int(my) + 3, tall = h + 6;
        x = px + 12;
        if (x + w > W - 5) x = Math.max(px - 12 - w, 9);
        if (s.Quick) y = Math.min(int(my) - 12, H - h - 6);
        else if (s.Y + s.H + 3 + Lift(0, 0, s.H) + tall <= H - 5) y = py + Lift(py, s.Y, s.H);
        else y = py - tall - Lift(py, s.Y + s.H, s.H);
      }
      TipBox(c, lines, first, x, Math.max(4, y), w, h);
    }
    function TipBox(c, lines, first, x, y, w, h) {
      const back = look.Get('tooltip.background'), frame = look.Get('tooltip.frame');
      if (back !== null && frame !== null) { c.Draw(back, x - 12, y - 12, w + 24, h + 24); c.Draw(frame, x - 12, y - 12, w + 24, h + 24); }
      else { c.Fill(x - 4, y - 4, w + 8, h + 8, look.TipFill); c.Fill(x - 3, y - 3, w + 6, 1, look.TipTop); c.Fill(x - 3, y + h + 2, w + 6, 1, look.TipBottom); }
      for (let n = 0; n < lines.length; n++) look.Text(c, lines[n], x, y + n * 10 + (n > 0 ? 2 : 0), n < first ? White : 0xAAAAAA);
    }

    // ==================== Screens.cs ====================
    // The menu's own screens, beside its rows of options: Steve's house, painted by hand; his inventory in the game's window,
    // a thing taken up with one press and put in a hotbar slot with the next; and the plain lists the other pages are made
    // of. As with the options, nothing is decided here: a stroke, a press or a thing put down is told to the mod, and shown at
    // once.

    // ---------- the house: 7 blocks wide, 5 high, its rows top first, a letter a block ('.' none, 'd' a door, 'D' its top) ----------
    /** How big a block of the house is: the game's own 16, or twice that where there is room. */
    function Block() { return Game && ListHigh() < 300 ? 16 : 32; }
    let brush = '';
    let house = null, before = null, stroke = '';                // the house a stroke is on, as it was, and its block
    let note = null, noteAt = 0;                                 // why a block could not go there
    let carry = null;                                            // the thing in the hand
    let chosen = -1;                                             // the hotbar slot whose buttons show
    let typing = null, typed = '';                               // the text field that has the keys

    function ForgetScreens() { house = null; stroke = ''; note = null; carry = null; chosen = -1; typing = null; }

    function Has(design, r, c) { const i = r * (Cols + 1) + c; return r < 0 || r >= High || c < 0 || c >= Cols || i >= design.length ? '.' : design[i]; }
    function With(design, r, c, k) { const i = r * (Cols + 1) + c; return design.substring(0, i) + k + design.substring(i + 1); }
    /** The design with this block there; a door is two high, and clearing or building over a half takes both. */
    function Painted(design, r, c, k) {
      if (k === 'd' && r === 0) return null;
      for (let i = r; i >= (k === 'd' ? r - 1 : r); i--) {
        const was = Has(design, i, c);
        if (was === 'd' && Has(design, i - 1, c) === 'D') design = With(design, i - 1, c, '.');
        if (was === 'D' && Has(design, i + 1, c) === 'd') design = With(design, i + 1, c, '.');
        design = With(design, i, c, '.');
      }
      design = With(design, r, c, k);
      return k === 'd' ? With(design, r - 1, c, 'D') : design;
    }
    function Used(design, k) { let n = 0; for (let i = 0; i < design.length; i++) if (design[i] === k) n++; return n; }
    function Block_(r, id) { const b = r.Slots.find(function (s) { return s.Id === id; }); return b === undefined ? null : b; }
    function Brush(r) { return Block_(r, brush) !== null ? brush : r.Slots.length > 1 ? r.Slots[1].Id : '.'; }

    function StartStroke(s, k) {
      if (s === null || s.Do !== 'cell' || k === undefined || k === '') return;
      house = s.Row; before = house.Design; stroke = k; note = null;
      PaintCell(s.Value);
    }
    function PaintCell(at) {
      const r = div(at, Cols), c = at % Cols;
      const is = Has(house.Design, r, c);
      if (is === stroke || (stroke === 'd' && is === 'D')) return;
      const next = Painted(house.Design, r, c, stroke);
      if (next === null) { Note('A door is two blocks high: it needs one above'); return; }
      const b = Block_(house, stroke);
      if (house.Held && stroke !== '.' && b !== null && Used(next, stroke) > b.N) { Note('He has no more ' + b.Name); return; }
      house.Design = next;
      Dirty = true;
    }
    function Note(t) { note = t; noteAt = Now(); Dirty = true; }
    /** The pointer went from one place to another with the button down: every block on the way. */
    function DragPaint(x0, y0, x1, y1) {
      const n = 1 + int(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 8);
      for (let i = 1; i <= n; i++) {
        const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
        const s = spots.find(function (p) { return p.Do === 'cell' && p.Has(x, y); });
        if (s !== undefined && y >= ListTop() && y < ListTop() + ListHigh()) PaintCell(s.Value);
      }
    }
    function EndStroke() {
      if (stroke === '') return;
      stroke = '';
      if (house !== null && house.Design !== before) tell({ t: 'house', rows: house.Design });
      Changed();
    }

    /** The right button: takes a block of the house away; with a thing in the hand, puts it back. */
    function MouseRight(x, y) {
      MouseMove(x, y);
      if (!open) return;
      if (carry !== null) { carry = null; Changed(); return; }
      StartStroke(At(over), '.');
    }
    /** The wheel pressed on a block takes that block, as in the game. */
    function MousePick(x, y) {
      MouseMove(x, y);
      const s = open ? At(over) : null;
      if (s === null || s.Do !== 'cell') return;
      const k = Has(s.Row.Design, div(s.Value, Cols), s.Value % Cols);
      const id = k === 'D' ? 'd' : k;
      if (Block_(s.Row, id) !== null) { brush = id; Changed(); }
    }

    /** A press on a place of these screens; false when it is not one of theirs. */
    function PressScreen(s) {
      switch (s.Do) {
        case 'cell':
          if (keys) { StartStroke(s, Brush(s.Row)[0]); EndStroke(); }
          return true;
        case 'brush': brush = s.Slot.Id; note = null; Changed(); return true;
        case 'tab': s.Row.At = s.Value; scroll = 0; carry = null; chosen = -1; Changed(); return true;
        case 'bag': carry = carry !== null && carry.Id === s.Slot.Id ? null : s.Slot; chosen = -1; Changed(); return true;
        case 'hot':
          if (carry !== null) { Put(s.Value, carry); return true; }
          chosen = chosen === s.Value ? -1 : s.Value; Changed(); return true;
        case 'slot': tell({ t: 'act', id: 'slot.' + chosen + '.' + s.Key.substring(5) }); chosen = -1; Changed(); return true;
        case 'field': typing = s.Row.Id; if (typed.length === 0) typed = s.Row.Text !== null ? s.Row.Text : ''; Changed(); return true;
        case 'send': tell({ t: 'act', id: s.Row.Id, text: typed }); typing = null; Changed(); return true;
      }
      return false;
    }
    function Put(slot, thing) {
      tell({ t: 'act', id: 'slot.' + slot + '.put', item: thing.Id });
      carry = null; chosen = -1;
      Changed();
    }

    /** A key on one of these screens; false when it is not theirs. */
    function KeyScreen(vk, shift, ctrl) {
      if (typing !== null) {
        if (vk === 0x1B) { typing = null; Changed(); return true; }
        if (vk === 0x0D) { tell({ t: 'act', id: typing, text: typed }); typing = null; Changed(); return true; }
        if (vk === 0x08) { if (typed.length > 0) typed = ctrl ? '' : typed.substring(0, typed.length - 1); Changed(); return true; }
        if (ctrl) { if (vk === 0x56) Pasted(host.clipboard()); return true; }
        const k = vk >= 0x41 && vk <= 0x5A ? String.fromCharCode(shift ? vk : vk + 32) : vk >= 0x30 && vk <= 0x39 ? String.fromCharCode(vk) : vk === 0x20 ? ' ' : vk === 0xBA ? ':' : vk === 0xDC || vk === 0xE2 ? '\\' : vk === 0xBE ? '.' : vk === 0xBF ? '/' : vk === 0xBD ? (shift ? '_' : '-') : '';
        if (k === '') return false;
        typed += k; Changed();
        return true;
      }
      if (vk === 0x1B && carry !== null) { carry = null; Changed(); return true; }
      if (ctrl || shift || vk < 0x31 || vk > 0x39 || find.length > 0) return false;
      // 1 to 9: the game's own keys. On the house, that block; over a thing in the bag, that hotbar slot
      const n = vk - 0x31;
      const now = Current();
      const h = now === null ? undefined : now.Rows.find(function (r) { return r.Kind === 'house'; });
      if (h !== undefined) { if (n + 1 < h.Slots.length) { brush = h.Slots[n + 1].Id; note = null; Changed(); } return true; }
      if (now === null || !now.Rows.some(function (r) { return r.Kind === 'inv'; })) return false;
      const o = At(keys ? focus : over);
      const thing = carry !== null ? carry : o !== null && o.Do === 'bag' ? o.Slot : null;
      if (thing === null) return false;
      Put(n, thing);
      return true;
    }
    /** The copied text takes the place of what is in the field. (In C# it is a part of KeyScreen.) */
    function Pasted(text) {
      typed = Trim((typeof text === 'string' ? text : '').replace(/[\r\n]/g, ' ')).replace(/^"+|"+$/g, '');
      if (typed.length > 400) typed = typed.substring(0, 400);
      Changed();
    }

    // ---------- drawing ----------
    /** One of these screens' rows; returns where the next one starts, or -1 when it is not one of them. */
    function DrawScreen(c, r, x, y, w) {
      switch (r.Kind) {
        case 'house': return House(c, r, x, y, w);
        case 'houses': return Houses(c, r, x, y, w);
        case 'bar': return Bar(c, r, x, y, w);
        case 'acts': return Acts(c, r, x, y, w);
        case 'tabs': return Tabs(c, r, x, y, w);
        case 'inv': return Bag(c, r, x, y, w);
        case 'grid': return Grid(c, r, x, y, w);
        case 'link': case 'item': return Item(c, r, x, y, w);
        case 'stat': return Stat(c, r, x, y, w);
        case 'line': return Line(c, r, x, y, w);
        case 'field': return Field(c, r, x, y, w);
      }
      return -1;
    }

    /** A sunken slot at the game's 18 by 18. */
    function Sunk(c, x, y, w, h) {
      c.Fill(x, y, w, h, 0xFF8B8B8B);
      c.Fill(x, y, w - 1, 1, 0xFF373737); c.Fill(x, y, 1, h - 1, 0xFF373737);
      c.Fill(x + 1, y + h - 1, w - 1, 1, 0xFFFFFFFF); c.Fill(x + w - 1, y + 1, 1, h - 1, 0xFFFFFFFF);
    }
    /** The game's grey window. */
    function Window(c, x, y, w, h) {
      c.Fill(x + 1, y, w - 2, h, 0xFF000000); c.Fill(x, y + 1, w, h - 2, 0xFF000000);
      c.Fill(x + 1, y + 1, w - 2, h - 2, 0xFFC6C6C6);
      c.Fill(x + 1, y + 1, w - 3, 2, 0xFFFFFFFF); c.Fill(x + 1, y + 1, 2, h - 3, 0xFFFFFFFF);
      c.Fill(x + 2, y + h - 3, w - 3, 2, 0xFF555555); c.Fill(x + w - 3, y + 2, 2, h - 3, 0xFF555555);
    }
    function Frame(c, x, y, w, h, rgb) { c.Fill(x, y, w, 1, rgb); c.Fill(x, y + h - 1, w, 1, rgb); c.Fill(x, y + 1, 1, h - 2, rgb); c.Fill(x + w - 1, y + 1, 1, h - 2, rgb); }
    /** A thing in its slot: its picture, and how many at the bottom right. */
    function Thing(c, s, x, y) {
      Icon(c, s.Pic, x, y, 16);
      if (s.N > 1) { const n = String(s.N); look.Text(c, n, x + 17 - look.Width(n) + 1, y + 9, White); }
    }

    function House(c, r, x, y, w) {
      const block = Block(), roof = div(block, 4), floor = div(block * 3, 8);
      const high = roof + High * block + floor, gx = Game ? x + div(w - Cols * block, 2) : x + 1, gy = y + roof, steve = gx + Cols * block + 1;
      const b = Brush(r);
      let hovered = null;
      for (let i = 0; i < Cols * High; i++) {
        const s = Add('cell:' + i, 'cell', gx + i % Cols * block, gy + div(i, Cols) * block, block, block, r);
        s.Value = i; s.InList = true;
        if (Lit(s)) hovered = s;
      }
      if (c !== null) {
        // the day outside, the ground, and Steve beside his house
        Band(c, x, y, w, high, 0x78A7FF, 0xB9D2FF);
        if (x + w - steve >= block) Icon(c, 'sky.sun', x + w - 30, y + 6, 28);
        const grass = look.Get('tile.grassSide');
        if (grass === null) c.Fill(x, y + high - floor, w, floor, 0xFF5A8F3C);
        else for (let i = 0; i < w; i += block) { const n = Math.min(block, w - i); c.Big(grass, x + i, y + high - floor, n, floor, div(n * 16, block), div(floor * 16, block)); }
        const man = look.Get('ent.steveFront');
        if (man !== null && x + w - steve >= block) c.Big(man, steve - 1, y + high - floor - block * 2, block, block * 2, 16, 32);
        for (let i = 0; i <= Cols; i++) c.Fill(gx + i * block, gy, 1, High * block, Argb(0x38, 255, 255, 255));
        for (let i = 0; i < High; i++) c.Fill(gx, gy + i * block, Cols * block, 1, Argb(0x38, 255, 255, 255));
        for (let i = 0; i < Cols * High; i++) Tile(c, r, Has(r.Design, div(i, Cols), i % Cols), gx + i % Cols * block, gy + div(i, Cols) * block, 255);
        if (hovered !== null && stroke === '') {
          // the block that would go there, pale, in the game's dark outline
          const hx = hovered.X, hy = hovered.Y;
          if (b !== '.' && Has(r.Design, div(hovered.Value, Cols), hovered.Value % Cols) !== b[0]) {
            Tile(c, r, b[0], hx, hy, 170);
            if (b === 'd' && hovered.Value >= Cols) Tile(c, r, 'D', hx, hy - block, 170);
          }
          Frame(c, hx, hy, block, block, 0xFF000000); Frame(c, hx + 1, hy + 1, block - 2, block - 2, Argb(0x90, 255, 255, 255));
        }
        Frame(c, x, y, w, high, 0xFF000000);
      }
      // the blocks, one row of slots; the chosen one in white, as in the hotbar
      y += high + 3;
      const left = x + div(w - r.Slots.length * Side, 2);
      if (c !== null) Window(c, left - 5, y, r.Slots.length * Side + 10, Side + 8);
      let named = Block_(r, b);
      for (let i = 0; i < r.Slots.length; i++) {
        const k = r.Slots[i];
        const s = Add('brush:' + k.Id, 'brush', left + i * Side, y + 4, Side, Side, r);
        s.Slot = k; s.InList = true;
        if (Lit(s)) named = k;
        if (c === null) continue;
        Sunk(c, s.X, s.Y, Side, Side);
        Icon(c, k.Pic, s.X + 1, s.Y + 1, 16);
        if (Lit(s)) c.Fill(s.X + 1, s.Y + 1, 16, 16, Argb(0x80, 255, 255, 255));
        if (r.Held && k.Id !== '.') { const n = Math.max(0, k.N - Used(r.Design, k.Id[0])); const t = String(n); look.Text(c, t, s.X + 18 - look.Width(t), s.Y + 10, n === 0 ? 0xFF5555 : White); }
        if (k.Id === b) { Frame(c, s.X - 1, s.Y - 1, Side + 2, Side + 2, 0xFFFFFFFF); Frame(c, s.X, s.Y, Side, Side, 0xFFFFFFFF); }
        Ring(c, s);
      }
      y += Side + 12;
      if (c !== null) {
        const said = note !== null && Now() - noteAt < 4000;
        const name = named === null ? '' : named.Name, hint = 'Right-click: take away';
        look.Text(c, said ? Cut(note, w - 4) : name, x + 2, y, said ? Gold : White);
        if (!said && look.Width(name) + look.Width(hint) + 12 < w) look.Text(c, hint, x + w - 2 - look.Width(hint), y, Dim);
      }
      return y + 14;
    }
    function Tile(c, r, k, x, y, light) {
      if (k === '.' || !r.Tiles.has(k)) return;
      const s = look.Get(r.Tiles.get(k)), block = Block();
      if (s !== null) c.Big(light < 255 ? s.Faint(light) : s, x, y, block, block, s.W, Math.min(s.H, s.W));
    }

    /** Houses ready made, four beside each other, each drawn as it will stand. */
    function Houses(c, r, x, y, w) {
      const across = 4, cell = 8;
      const each = div(w - (across - 1) * 3, across), high = High * cell + 9;
      for (let i = 0; i < r.Cards.length; i++) {
        const k = r.Cards[i];
        const b = Add('card:' + r.Id + ':' + k.Id, 'card', x + i % across * (each + 3), y + div(i, across) * (high + 17), each, high + 14, r);
        b.Card = k; b.InList = true; b.Tip = k.Say.length > 0 ? k.Say : null;
        if (c === null) continue;
        const on = r.Design !== null && k.Pic === house_(r);
        c.Fill(b.X, b.Y, each, high, on ? 0xFFFFFFFF : Lit(b) ? 0xFFFFFFFF : 0xFF000000);
        Band(c, b.X + 1, b.Y + 1, each - 2, high - 2, 0x78A7FF, 0xB9D2FF);
        c.Fill(b.X + 1, b.Y + high - 4, each - 2, 3, 0xFF5A8F3C);
        const left = b.X + div(each - Cols * cell, 2), top = b.Y + 4;
        for (let n = 0; n < Cols * High; n++) {
          const ch = Has(k.Pic, div(n, Cols), n % Cols);
          if (ch === '.' || !r.Tiles.has(ch)) continue;
          const s = look.Get(r.Tiles.get(ch));
          if (s !== null) c.Shrink(s, left + n % Cols * cell, top + div(n, Cols) * cell, cell, cell);
        }
        Label(c, k.Name, b.X + div(each, 2), b.Y + high + 3, each, on ? Green : Lit(b) ? White : Soft);
        Ring(c, b);
      }
      return y + div(r.Cards.length + across - 1, across) * (high + 17) + 4;
    }
    /** The design on the front now (a stroke not told yet too). */
    function house_(of) {
      const now = Current();
      const h = now === null ? undefined : now.Rows.find(function (r) { return r.Kind === 'house'; });
      return h === undefined ? of.Design : h.Design;
    }

    /** How far something is, on the game's green bar. */
    function Bar(c, r, x, y, w) {
      if (c !== null) {
        const back = look.Get('xp.background'), full = look.Get('xp.progress');
        const wide = Math.min(182, w), left = x + div(w - wide, 2), n = r.Of < 1 ? 0 : div(wide * Math.min(r.At, r.Of), r.Of);
        look.Centre(c, r.Name, x + div(w, 2), y + 2, r.Of > 0 && r.At >= r.Of ? Green : White);
        if (back !== null && full !== null) { c.Part(back, left, y + 13, wide, 5); c.Part(full, left, y + 13, n, 5); }
        else { c.Fill(left, y + 13, wide, 5, 0xFF2B2B2B); c.Fill(left, y + 13, n, 5, 0xFF7CFC5A); }
      }
      return y + 23;
    }

    /** Buttons beside each other; the one that matters most is green. */
    function Acts(c, r, x, y, w) {
      const n = Math.max(1, r.Cards.length), each = div(w - (n - 1) * 3, n);
      for (let i = 0; i < r.Cards.length; i++) {
        const k = r.Cards[i];
        const b = Add('card:' + r.Id + ':' + k.Id, 'card', x + i * (each + 3), y + 1, each, 20, r);
        b.Card = k; b.InList = true; b.Off = k.Off; b.Tip = k.Say.length > 0 ? k.Say : null;
        Stone(c, b, k.Name, k.On && !k.Off);
        if (c !== null) Ring(c, b);
      }
      return y + 24;
    }

    function Tabs(c, r, x, y, w) {
      let all = 0, lx = x;
      for (const v of r.Values) all += look.Width(v);
      const spare = div(Math.max(0, w - all), Math.max(1, r.Values.length));
      for (let i = 0; i < r.Values.length; i++) {
        const each = i === r.Values.length - 1 ? x + w - lx : look.Width(r.Values[i]) + spare;
        const b = Add('tab:' + r.Id + ':' + i, 'tab', lx, y, each, 20, r);
        b.Value = i; b.InList = true;
        const on = r.At === i;
        if (c !== null) {
          c.Fill(b.X, b.Y, each, 20, on ? Argb(0x50, 255, 255, 255) : Lit(b) ? Argb(0x28, 255, 255, 255) : Argb(0x60, 0, 0, 0));
          c.Fill(b.X, b.Y + 18, each, 2, on ? 0xFFFFFFFF : Argb(0x50, 255, 255, 255));
          Label(c, r.Values[i], b.X + div(each, 2), b.Y + 6, each - 2, on ? White : Soft);
          Ring(c, b);
        }
        lx += each;
      }
      return y + 26;
    }

    // ---------- his things ----------
    /** One slot of a window: lit under the pointer as in the game, its name at once. */
    function Place(c, s, k, sunk) {
      s.InList = true; s.Slot = k;
      if (k.Name.length > 0) { s.Tip = k.Name; s.Quick = true; s.More = k.Say; }
      if (c === null) return;
      if (sunk) Sunk(c, s.X, s.Y, Side, Side);
      const inHand = carry !== null && s.Do === 'bag' && carry.Id === k.Id;
      if (k.Pic.length > 0 && !inHand) Thing(c, k, s.X + 1, s.Y + 1);
      if (k.Pin) { c.Fill(s.X + 1, s.Y + 1, 4, 1, 0xFFFFAA00); c.Fill(s.X + 1, s.Y + 1, 1, 4, 0xFFFFAA00); }
      if (Lit(s)) c.Fill(s.X + 1, s.Y + 1, 16, 16, Argb(0x80, 255, 255, 255));
      if (s.Do === 'hot' && s.Value === chosen) Frame(c, s.X - 1, s.Y - 1, Side + 2, Side + 2, 0xFFFFFFFF);
      Ring(c, s);
    }
    function Bag(c, r, x, y, w) {
      const wide = 176, high = 166;
      const wx = x + div(w - wide, 2);
      const win = look.Get('window.inventory');
      if (c !== null) {
        if (win !== null) c.Part(win, wx, y, wide, high);
        else {
          Window(c, wx, y, wide, high);
          c.Fill(wx + 26, y + 8, 49, 70, 0xFF000000);
          for (let i = 0; i < 4; i++) Sunk(c, wx + 7, y + 7 + i * Side, Side, Side);
          for (let i = 0; i < 4; i++) Sunk(c, wx + 97 + i % 2 * Side, y + 17 + div(i, 2) * Side, Side, Side);
          Sunk(c, wx + 153, y + 27, Side, Side);
        }
        const man = look.Get('ent.steveFront');
        if (man !== null) c.Big(man, wx + 34, y + 11, 32, 64, 16, 32);
        look.Plain(c, 'Crafting', wx + 97, y + 8, 0xFF404040);
      }
      for (let i = 0; i < 27; i++) {
        if (i >= r.Slots.length) { if (c !== null && win === null) Sunk(c, wx + 7 + i % 9 * Side, y + 83 + div(i, 9) * Side, Side, Side); continue; }
        Place(c, Add('bag:' + i, 'bag', wx + 7 + i % 9 * Side, y + 83 + div(i, 9) * Side, Side, Side, r), r.Slots[i], win === null);
      }
      for (let i = 0; i < r.Hot.length; i++) {
        const s = Add('hot:' + i, 'hot', wx + 7 + i * Side, y + 141, Side, Side, r);
        s.Value = i;
        Place(c, s, r.Hot[i], win === null);
      }
      y += high + 5;
      const mid = x + div(w, 2);
      // what a press does next, in the same place whatever it is
      if (carry !== null) {
        if (c !== null) { look.Centre(c, 'Now press a slot of the hotbar', mid, y + 2, White); look.Centre(c, 'It stays there. Esc puts it back', mid, y + 13, Soft); }
      }
      else if (chosen >= 0 && chosen < r.Hot.length) {
        const k = r.Hot[chosen];
        if (c !== null) look.Centre(c, Cut('Slot ' + (chosen + 1) + ': ' + (k.Name.length > 0 ? k.Name : 'empty'), w), mid, y, White);
        const id = ['pin', 'steve', 'empty'], say = ['Keep it here', 'Steve picks', 'Keep it empty'];
        const each = div(w - 6, 3);
        for (let i = 0; i < 3; i++) {
          const b = Add('slot:' + id[i], 'slot', x + i * (each + 3), y + 12, each, 20, r);
          b.InList = true; b.Off = i === 0 && (k.Pin || k.Pic.length === 0) || i === 1 && !k.Pin;
          Stone(c, b, say[i], false);
        }
      }
      else if (c !== null) { look.Centre(c, 'Press a thing, then a slot of the hotbar', mid, y + 2, Soft); look.Centre(c, 'Or point at it and press 1 to 9, as in the game', mid, y + 13, Dim); }
      return y + 37;
    }
    /** A chest: its name and its slots in the game's window. */
    function Grid(c, r, x, y, w) {
      const lines = Math.max(1, div(r.Slots.length + 8, 9)), wide = 176, high = 17 + lines * Side + 7, wx = x + div(w - wide, 2);
      if (c !== null) { Window(c, wx, y, wide, high); look.Plain(c, r.Name, wx + 8, y + 6, 0xFF404040); }
      for (let i = 0; i < lines * 9; i++) {
        const sx = wx + 7 + i % 9 * Side, sy = y + 16 + div(i, 9) * Side;
        if (i < r.Slots.length) Place(c, Add(r.Id + ':' + i, 'none', sx, sy, Side, Side, r), r.Slots[i], true);
        else if (c !== null) Sunk(c, sx, sy, Side, Side);
      }
      return y + high + 6;
    }

    // ---------- plain lists ----------
    function Item(c, r, x, y, w) {
      let b = null;
      if (r.Id.length > 0) { b = Add('act:' + r.Id, r.Kind === 'link' ? 'link' : 'act', x, y, w, 24, r); b.InList = true; }
      if (c !== null) {
        const lit = b !== null && Lit(b);
        c.Fill(x, y, w, 24, Argb(lit ? 0x40 : Game ? 0 : 0x12, 255, 255, 255));
        Icon(c, r.Pic, x + 4, y + 4, 16);
        const two = some(r.Say);
        look.Text(c, Cut(r.Name, w - 32), x + 26, y + (two ? 3 : 8), White);
        if (two) look.Text(c, Cut(r.Say, w - 32), x + 26, y + 13, Soft);
        if (b !== null) Ring(c, b);
      }
      return y + 26;
    }
    function Stat(c, r, x, y, w) {
      if (Game && r.Values.length === 1 && !r.Head && w > 240) { x += div(w - 240, 2); w = 240; } // (the game's own list is narrow)
      if (c !== null) {
        let right = x + w - 4;
        const wide = r.Values.length > 1 ? 46 : 0;
        const shade = Game && r.At % 2 === 1 ? 0xBABABA : White;
        if (!r.Head && !Game) c.Fill(x, y, w, 14, Argb(r.At % 2 === 0 ? 0x18 : 0x0A, 255, 255, 255));
        let text = x + 4;
        if (r.Pic.length > 0) { Icon(c, r.Pic, x + 2, y + 1, 12); text += 14; }
        for (let i = r.Values.length - 1; i >= 0; i--) {
          const vw = look.Width(r.Values[i]);
          look.Text(c, r.Values[i], right - vw, y + 3, r.Head ? Soft : shade);
          right -= wide > 0 ? wide : vw + 6;
        }
        look.Text(c, Cut(r.Name, right - text), text, y + 3, r.Head ? Yellow : Game ? shade : Soft);
      }
      return y + 14;
    }
    function Line(c, r, x, y, w) {
      const lines = look.Wrap(r.Name, w - 4 - r.At);
      if (!r.Head && r.At === 0) y += 3;
      for (let i = 0; i < lines.length && c !== null; i++) look.Text(c, lines[i], x + 2 + r.At, y + i * 10, r.Head ? White : Soft);
      return y + lines.length * 10 + (r.Head ? 3 : 2);
    }
    function Field(c, r, x, y, w) {
      const side = Math.max(46, look.Width(r.Button) + 14);
      const lines = look.Wrap(r.Say !== null ? r.Say : '', w - 12);
      const f = Add('field:' + r.Id, 'field', x + 6, y + 18 + lines.length * 10, w - 16 - side, 20, r), b = Add('send:' + r.Id, 'send', x + w - 6 - side, f.Y, side, 20, r);
      f.InList = b.InList = true;
      if (c !== null) {
        const on = typing === r.Id;
        let t = typed.length > 0 || on ? typed : r.Text !== null ? r.Text : '';
        if (!Game) c.Fill(x, y, w, 44 + lines.length * 10, Argb(0x12, 255, 255, 255));
        look.Text(c, r.Name, x + 6, y + 5, White);
        for (let i = 0; i < lines.length; i++) look.Text(c, lines[i], x + 6, y + 16 + i * 10, Soft);
        c.Fill(f.X, f.Y, f.W, 20, on || Lit(f) ? 0xFFFFFFFF : 0xFFA0A0A0); c.Fill(f.X + 1, f.Y + 1, f.W - 2, 18, 0xFF000000);
        while (t.length > 1 && look.Width(t) > f.W - 14) t = t.substring(1); // (the end of a path says more than its start)
        look.Text(c, on ? t + '_' : t.length > 0 ? t : 'Press here, then paste', f.X + 5, f.Y + 6, on || typed.length > 0 ? White : Dim);
        Ring(c, f);
      }
      Stone(c, b, r.Button, false);
      return y + 46 + lines.length * 10;
    }

    /** What is in the hand goes with the pointer. */
    function DrawHand(c) { if (carry !== null && mx >= 0) Thing(c, carry, int(mx) - 8, int(my) - 8); }

    // ==================== Credits.cs ====================
    // The credits: they go up the screen over the game's dirt, as at the end of the game. Space makes them faster, the wheel
    // moves them, Esc or a press ends them; at their end the menu is back where it was.
    let roll = null;                                             // the credits that are on the screen
    let rolled = 0, rollAt = 0, fastTo = 0, rollFrom = 0;

    function StartRoll(r) {
      if (r === null || r.Roll.length === 0) return;
      roll = r; rolled = 0; rollAt = rollFrom = Now(); fastTo = 0; focus = null; over = null;
      Dirty = true; Moving = true;
    }
    function EndRoll() { roll = null; Changed(); }
    /** The keys while they roll; every one is theirs. */
    function KeyRoll(vk) {
      if (vk === 0x1B) EndRoll();
      else if (vk === 0x20 || vk === 0x28) fastTo = Now() + 300;
    }

    function Tall(l) { return l.Kind === 'logo' ? 48 : l.Kind === 'pic' ? 38 : 12; }

    function DrawRoll(c) {
      const now = Now();
      rolled += Math.min(200, now - rollAt) / 1000 * RollSpeed * (now < fastTo ? 6 : 1);
      rollAt = now;
      Moving = true;
      const up = int(rolled), cx = div(W, 2);
      let y = H - 60 - up;
      c.Fill(0, 0, W, H, 0xFF000000);
      const dirt = look.Get('tile.dirt');
      if (dirt !== null) {
        const dark = dirt.Shade(64);
        for (let j = -(div(up, 2) % 32); j < H; j += 32) for (let i = 0; i < W; i += 32) c.Big(dark, i, j, 32, 32, 16, 16);
      }
      for (const l of roll.Roll) {
        const tall = Tall(l);
        if (y + tall > 0 && y < H)
          switch (l.Kind) {
            case 'logo': Logo(c, l.Text, cx, y); break;
            case 'pic': { const s = look.Get(l.Text); if (s !== null) { const k = Math.max(1, div(32, Math.max(1, s.H))); c.Big(s, cx - div(s.W * k, 2), y, s.W * k, s.H * k, s.W, s.H); } break; }
            case 'head': look.Centre(c, '============', cx, y - 9, Yellow); look.Centre(c, l.Text, cx, y, Yellow); look.Centre(c, '============', cx, y + 9, Yellow); break;
            case 'name': look.Centre(c, l.Text, cx, y, White); break;
            case 'small': look.Centre(c, l.Text, cx, y, 0xAAAAAA); break;
          }
        y += tall;
      }
      // darker at the top and the bottom, as the game's
      c.Gradient(0, 0, W, 40, Argb(0xD0, 0, 0, 0), 0); c.Gradient(0, H - 40, W, 40, 0, Argb(0xD0, 0, 0, 0));
      if (now - rollFrom < 6000) { const t = 'Esc: back   Space: faster'; look.Text(c, t, W - 4 - look.Width(t), H - 12, Dim); }
      if (y < 0) EndRoll();
    }

    /** The name in big stone letters with a dark side under them. */
    function Logo(c, t, cx, y) {
      const k = Math.max(2, Math.min(5, div(W - 40, Math.max(1, look.Width(t))))), x = cx - div(look.Width(t) * k, 2);
      for (let d = k + 1; d > 0; d--) look.Large(c, t, x, y + d, k, d > k ? 0xFF000000 : 0xFF3A3A3A);
      look.Large(c, t, x, y, k, 0xFFC6C6C6);
    }

    // ==================== Update.cs ====================
    // The small square button beside "The Code": is there a newer Hungerbar? Its picture says how it stands: two round arrows
    // to look (they turn while it asks), a tick for the newest, an arrow down with a yellow mark for a newer one, an hourglass
    // while that comes, a tick when it is in, a red cross when it did not work. What a press does is the mod's
    // (hooks/update.ts).
    let turning = false;
    /** How long until the picture on the button turns on, or -1. */
    function TurnDue() { return turning && open ? TurnMs - Now() % TurnMs : -1; }

    /** A stone button as wide as it is high, with a picture and no words. */
    function Square(c, r, x, y, inList) {
      const s = Button(c, 'opt:' + r.Id, r.Url !== null ? 'link' : 'act', x, y, Stone_, '', r.Why !== null || r.Wait, inList);
      s.Row = r; s.Tip = r.Say; s.More = r.Why;
      if (c === null) return;
      const live = !r.Still && (r.Anyway || Animated);
      let art = Around;
      let quarter = 0;
      switch (r.Mark) {
        case 'asking': { const n = live ? div(Now() % (TurnMs * 4), TurnMs) : 0; art = n % 2 === 0 ? Around : AroundOn; quarter = div(n, 2); turning = live; break; }
        case 'getting': art = Glass[live ? div(Now() % (SandMs * Glass.length), SandMs) : 1]; turning = live; break;
        case 'newest': case 'ready': art = Good; break;
        case 'out': case 'folder': art = Down; break;
        case 'silent': case 'failed': art = Cross; break;
      }
      // (a dark edge down and to the right, as the game's letters have)
      Art(c, art, quarter, x + 4, y + 4, true);
      Art(c, art, quarter, x + 3, y + 3, false);
    }
    function Art(c, art, quarter, x, y, dark) {
      const n = art.length;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        let rgb;
        switch (art[j][i]) { case 'w': rgb = 0xFFFFFF; break; case 'y': rgb = 0xFFFF55; break; case 'g': rgb = 0x55FF55; break; case 'r': rgb = 0xFF5555; break; default: continue; }
        if (dark) rgb = rgb >> 2 & 0x3F3F3F;
        c.Fill(x + (quarter === 0 ? i : n - 1 - j), y + (quarter === 0 ? j : i), 1, 1, 0xFF000000 + rgb);
      }
    }

    // ==================== Snow.cs ====================
    // The holidays in the game's own menu: snow falls behind its buttons and lies on them, layer by layer, slowly. The pointer
    // that goes along lying snow (over a button's top edge, or the floor) gathers it into a snow block, which goes on with it,
    // corner over corner, and takes the snow it passes: it grows. It can be picked up, and dropped on another one: these two,
    // each as big as it was made, get their carved pumpkin and are a snow golem. Golems throw snowballs at each other until one
    // is left, and that one keeps the hearts it has left.
    //
    // How big: a column of lying snow is 8 wide, a layer 2 high, and a block's side is the root of the snow in it, 6 to 30. How
    // strong: two blocks of 16 make the game's golem of 2 hearts, others as many as they have more or less snow, 1 to 10.
    //
    // What it costs: the page is drawn only when it changes (Draw); a picture of the snow is that page copied, with what moves
    // put on it. At most 20 pictures a second, and none while nothing may move, another app is in front, or no menu is open.
    const Slim = 8, Layer = 2, Cell = 4;                         // a column of lying snow; a layer; how fine the room over a button is known
    const Least = 6, Largest = 30;                               // a block's side
    const LayerMs = 30000, Speed = 300;                          // one more layer; how fast a block goes at most, a second
    const MostGolems = 8, MostBlocks = 12;
    const Pull = 320, Reach = 160;                               // game pixels: a second a second; a throw
    const Snowy = 0xF1FAFA;

    // A Bank is the snow on one button's top edge (or the floor): how many layers each column has (High), will have (Most),
    // has room for (Cap), and when the next one comes (Next). Free, Clear: the free pixels over it, a number for each Cell: up
    // to the next button or words; up to the next button.

    /** A block (0), a golem (1), a carved pumpkin on its way down (2), a snowball in the air (3), one that was dropped (4).
     *  Size: a block's side (a golem's lower one); Head: the side of the golem's upper one. Snow: the snow in a block, in
     *  pixels. Flat: where it lay flat last; Turns: how many quarters it has turned; Rolls: it is on its way. */
    function Body(o) {
      this.Kind = 0; this.Dir = 0; this.Life = 0; this.Max = 0; this.X = 0; this.Y = 0; this.Vx = 0; this.Vy = 0; this.Rest = false; this.Fought = false;
      this.Size = 16; this.Head = 16;
      this.Snow = 0; this.Flat = 0; this.Turns = 0; this.Rolls = false;
      this.On = null; this.Under = null; this.Top = null; this.By = null;
      this.Born = 0; this.PairAt = 0; this.ThrowAt = 0; this.HurtAt = -9999; this.DiedAt = -1; this.WonAt = -1; this.WalkTo = NaN; this.WaitTo = 0;
      Object.assign(this, o);
    }
    /** Half of the width it stands on, its height, and the room it needs over it. */
    Body.prototype.Half = function () { return this.Kind === 1 ? Math.max(6, this.Size / 2) : this.Size / 2; };
    Body.prototype.Tall = function () { return this.Kind === 1 ? Low(this.Size) + Mid(this.Head) + Pumpkin(this.Head) - 2 : this.Size; };
    Body.prototype.Need = function () { return this.Kind === 1 ? this.Tall() - 2 : this.Size; };
    // (in the game's golem of two blocks of 16: cubes of 12 and 10, the pumpkin 10)
    function Low(size) { return div(size * 3 + 2, 4); }
    function Mid(size) { return div(size * 5 + 4, 8); }
    function Pumpkin(size) { return Math.max(6, Mid(size)); }
    function Remove(list, one) { const i = list.indexOf(one); if (i >= 0) list.splice(i, 1); }

    /** The system's own animations are on. */
    let Animated = true;

    let snowOn = false, snowLive = false;
    let snowPace = 1, clock = 0;                                 // clock: ms of snowfall since the menu opened
    let tickAt = -1;
    const drifts = new Map();                                    // the snow of each page, kept while the menu is open
    const flakes = [];
    const puffs = [];
    const covers = [];                                           // where something stands before the page's words
    let bare = new Uint32Array(0);                               // the page's ground alone: snow falls only there
    let dice = {
      Next: function (a, b) { return b === undefined ? Math.floor(Math.random() * a) : a + Math.floor(Math.random() * (b - a)); },
      NextDouble: Math.random,
    };
    let held = null, pressed = null, pressedOn = null, pressX = 0, pressY = 0;
    // the block the pointer leads along `ledOn`, or where on it the pointer came to its snow
    let rolling = null, leads = false, ledOn = null, ledFrom = 0, ledOff = 0, ledTo = 0, ledAt = 0;
    let figures = null;
    /** How many screen pixels a game pixel is. */
    let Grain = 3;
    /** Only what moves has changed: the page is as it was. */
    let SnowDirty = false;
    /** (for the tests) Nobody loses the last half heart, so that a fight can be measured. */
    let Unhurt = false;

    function SetSnow(on, live, anyway, slow) {
      snowOn = on; snowLive = live && (anyway || Animated); snowPace = slow ? 0.5 : 1;
      if (!on) ForgetSnow();
      Dirty = true;
    }
    function ForgetSnow() { drifts.clear(); flakes.length = 0; puffs.length = 0; held = pressed = null; pressedOn = null; clock = 0; tickAt = -1; StopRoll(); }

    /** It snows on the page that is open. */
    function Snows() { return snowOn && Game && open && look !== null && roll === null && ask === null && link === null && PageOf(page) !== null; }
    /** How long until its next picture; 0: nothing moves. */
    function SnowStep() { return !Snows() || !snowLive ? 0 : Lively() ? 50 : 66; }
    function Lively() {
      if (held !== null || leads || puffs.length > 0) return true;
      for (const t of Field_().Things) if (!t.Rest || t.Kind !== 0 || t.PairAt > 0 || t.Rolls) return true;
      return false;
    }
    /** The snow of the page that is open. */
    function Field_() { let d = drifts.get(page); if (d === undefined) { d = { Banks: new Map(), Things: [] }; drifts.set(page, d); } return d; }

    // ---------- where it can lie and stand ----------
    /** The page's ground was drawn here, and nothing else yet. */
    function Bare(c, y, h) {
      if (!Snows()) return;
      if (bare.length !== c.Px.length) bare = new Uint32Array(c.Px.length);
      const from = Math.max(0, y) * c.W, to = Math.min(c.H, y + h) * c.W;
      if (to > from) bare.set(c.Px.subarray(from, to), from);
    }
    function Lies(s) { return s.H === Stone_ && s.W >= Stone_; }

    /** After the page was drawn: its buttons, and the room over each. */
    function Seat(said) {
      const d = Field_();
      for (const b of d.Banks.values()) b.Seen = false;
      for (const s of spots) if (Lies(s)) Measure(said, BankAt(d, s.Key, s.X, s.Y, s.W, s.InList));
      // (no flake beside a letter either: it would look like a part of it)
      for (const t of said) {
        const i0 = Math.max(0, t.X - 2), i1 = Math.min(W, t.X + t.W + 2);
        if (i1 > i0) for (let j = Math.max(0, t.Y - 2); j < Math.min(H, t.Y + 11); j++) bare.fill(1, j * W + i0, j * W + i1);
      }
      const f = BankAt(d, 'floor', 0, H, W, false);
      f.Floor = true;
      Measure(said, f);
      for (let i = 0; i < f.Cap.length; i++) f.Cap[i] = 1;
      // what stood on a button goes with it; what lost it, or its room, falls
      for (const t of d.Things.slice()) {
        if (!t.Rest || t.Under !== null || t.Kind > 1) continue;
        const b = On(d, t);
        // (a row of a list takes it along, also out of sight)
        if (b !== null && b.InList) { if (b.Seen) { t.X += b.Moved; t.Flat += b.Moved; t.Y = b.Y; } continue; }
        if (b !== null && b.Seen) {
          t.X += b.Moved; t.Flat += b.Moved; t.Y = b.Y;
          if (t.Rolls || Fits(b, t.X, t.Half(), t.Need(), true)) continue;
          const x = NearOn(b, t.X, t.Half(), t.Need());
          if (Math.abs(x - t.X) <= 40) { t.X = t.Flat = x; continue; }
        }
        t.Rest = t.Rolls = false; t.On = null; t.Vy = 0; t.Y = Math.min(t.Y, H - 1);
        if (!snowLive) Settle(d, t);
      }
      for (const t of d.Things) if (t.Under !== null && t.Kind === 0) { t.X = t.Flat = t.Under.X; t.Y = t.Under.Y - t.Under.Size; }
    }
    function On(d, t) { const b = t.On === null ? undefined : d.Banks.get(t.On); return b === undefined ? null : b; }
    /** The room over a button, and how high the snow may lie there. */
    function Measure(said, b) {
      for (let k = 0; k < b.Free.length; k++) {
        const x0 = b.X + k * Cell, x1 = Math.min(b.X + b.W, x0 + Cell);
        b.Clear[k] = Room(null, b.Y, x0, x1, 2, 1);
        b.Free[k] = Math.min(b.Clear[k], Room(said, b.Y, x0, x1, 2, 1));
      }
      for (let i = 0; i < b.Cap.length; i++) b.Cap[i] = Math.max(0, Math.min(8, div(Math.min(b.Free[i * 2], b.Free[Math.min(b.Free.length - 1, i * 2 + 1)]), Layer)));
    }
    /** There is room on it for something so wide and high, words over it or not. */
    function Fits(b, x, half, need, words) {
      if (x - half < b.X - 0.01 || x + half > b.X + b.W + 0.01) return false;
      const room = words ? b.Free : b.Clear;
      for (let k = Math.max(0, int((x - half - b.X + 0.01) / Cell)); k < room.length && b.X + k * Cell < x + half - 0.01; k++) if (room[k] < need) return false;
      return true;
    }
    /** The nearest place on it with that room; NaN: none. (C#: Near) */
    function NearOn(b, x, half, need) {
      x = Between(x, b.X + half, b.X + b.W - half);
      for (let k = 0; k <= b.W; k += 2) {
        if (Fits(b, x + k, half, need, true)) return x + k;
        if (Fits(b, x - k, half, need, true)) return x - k;
      }
      return NaN;
    }
    /** How far it can walk there, to the left and to the right; null: nowhere. */
    function Span(b, t) {
      if (b === null || !b.Seen || !Fits(b, t.X, t.Half(), t.Need(), true)) return null;
      const need = t.Need();
      let a = Math.max(0, Math.min(b.Free.length - 1, div(int(t.X - b.X), Cell))), z = a;
      while (a > 0 && b.Free[a - 1] >= need) a--;
      while (z < b.Free.length - 1 && b.Free[z + 1] >= need) z++;
      return [b.X + a * Cell + t.Half(), Math.min(b.X + b.W, b.X + (z + 1) * Cell) - t.Half()];
    }
    function Between(v, lo, hi) { return hi < lo ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)); }
    /** The free pixels over a line, up to the nearest button (and `into` of it: its lower edge) or words. */
    function Room(said, y, x0, x1, into, shy) {
      let room = 999;
      const foot = ListTop() + ListHigh();
      for (const o of spots) {
        const end = o.InList ? Math.min(o.Y + o.H, foot) : o.Y + o.H;
        if (end <= y && end > o.Y && o.X < x1 && o.X + o.W > x0) room = Math.min(room, y - end + into);
      }
      if (said !== null) for (const t of said) {
        const end = Math.min(t.Y + 9, t.CY + t.CH);
        if (end <= y && end > t.Y && t.X - 2 < x1 && t.X + t.W + 2 > x0) room = Math.min(room, y - end - shy);
      }
      return Math.min(room, y);
    }
    function BankAt(d, key, x, y, w, inList) {
      let b = d.Banks.get(key);
      if (b === undefined || b.W !== w) {
        const n = div(w + Slim - 1, Slim), cells = div(w + Cell - 1, Cell);
        b = { Key: key, W: w, X: x, Y: 0, Moved: 0, InList: false, Floor: false, Seen: false, High: new Array(n).fill(0), Most: new Array(n).fill(0), Cap: new Array(n).fill(0), Next: new Array(n).fill(0), Free: new Array(cells).fill(0), Clear: new Array(cells).fill(0) };
        const a = dice.NextDouble() * 6;
        for (let i = 0; i < n; i++) {
          const edge = Math.min(i, n - 1 - i);
          b.Most[i] = Math.max(1, Math.min(8, Round(4.8 + 2 * Math.sin(a + i * 0.55) + 1.2 * Math.sin(a * 3 + i * 1.7)) - (edge === 0 ? 2 : edge === 1 ? 1 : 0)));
          // (a thin cover lies there already: none, one layer, here and there two)
          b.High[i] = Math.max(0, Math.min(2, Round(0.85 + 0.6 * Math.sin(a + i * 0.55) + 0.45 * Math.sin(a * 3 + i * 1.7))));
          b.Next[i] = LayerMs * dice.NextDouble();
        }
        d.Banks.set(key, b);
        // (it snowed on this page too while the person was on another)
        for (let i = 0; i < n; i++) while (b.Next[i] <= clock && b.High[i] < b.Most[i]) { b.High[i]++; b.Next[i] += Wait(); }
        if (!snowLive) for (let i = 0; i < n; i++) b.High[i] = b.Most[i];
      }
      b.Moved = x - b.X; b.X = x; b.Y = y; b.InList = inList; b.Seen = true;
      return b;
    }
    /** The time a column takes for its next layer. */
    function Wait() { return LayerMs * (0.7 + 0.6 * dice.NextDouble()); }

    // ---------- what happens ----------
    /** What passed since the last picture. */
    function Tick(ms) {
      const d = Field_();
      clock += ms;
      const s = ms / 1000;
      for (const b of d.Banks.values())
        for (let i = 0; i < b.High.length; i++)
          if (clock >= b.Next[i]) { if (b.High[i] < Math.min(b.Most[i], Math.max(1, b.Cap[i]))) b.High[i]++; b.Next[i] = clock + Wait(); }
      Fall(s);
      Lead(d, s);
      for (let i = d.Things.length - 1; i >= 0; i--) {
        if (i >= d.Things.length) continue;
        const t = d.Things[i];
        if (t === held) continue;
        if (t.Kind === 3) Fly(d, t, s);
        else if (!t.Rest) Drop(d, t, s);
        else if (t.Kind === 1) { if (t.DiedAt >= 0) { if (clock - t.DiedAt > 1000) Gone(d, t); } else Mind(d, t, s); }
        else if (t.Kind === 4 && clock - t.Born > 2600) { Remove(d.Things, t); Crumbs(t.X, t.Y - 2, 3); }
        else if (t.Kind === 0 && t.PairAt > 0 && clock >= t.PairAt) Crown(d, t);
        else if (t.Kind === 2 && clock >= t.PairAt) Wake(d, t);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i];
        if (clock - p.Born > p.Life) { puffs.splice(i, 1); continue; }
        if (!p.Cloud) p.Vy += Pull * s;
        p.X += p.Vx * s; p.Y += p.Vy * s;
      }
    }

    function Fall(s) {
      const want = Math.min(420, div(W * H, 500));
      while (flakes.length < want) {
        const k = flakes.length % 20;
        // (near ones are bigger, brighter and faster: a cross of 5 pixels, a square of 4, single ones)
        const size = k < 3 ? 3 : k < 10 ? 2 : 1, faint = k > 15;
        flakes.push({ X: dice.Next(W), Y: dice.NextDouble() * H, Size: size, V: (size === 3 ? 24 : size === 2 ? 18 : faint ? 10 : 13) * (0.85 + 0.3 * dice.NextDouble()), C: Argb(size === 3 ? 240 : size === 2 ? 215 : faint ? 110 : 180, 255, 255, 255), Turn: dice.NextDouble() * 6 });
      }
      for (const f of flakes) {
        f.Y += f.V * snowPace * s;
        f.Turn += s;
        f.X += Math.sin(f.Turn) * 3 * s;
        if (f.Y >= H) { f.Y -= H + f.Size; f.X = dice.Next(W); }
      }
    }

    /** A thing on its way down. */
    function Drop(d, t, s) {
      t.Vy = Math.min(700, t.Vy + Pull * s);
      t.X += t.Vx * s; t.Flat = t.X; t.Rolls = false;
      const to = t.Y + t.Vy * s;
      let best = Infinity, at = t.X;
      let on = null, over_ = null;
      if (t.Kind === 2) { over_ = t.Under; best = over_ === null ? t.Y : over_.Y - over_.Size; }
      else
        for (const b of d.Banks.values()) {
          if (!b.Seen || b.InList || b.Y < t.Y - 0.5 || b.Y >= best) continue;
          const x = t.Kind === 4 ? t.X : Between(t.X, b.X + t.Half(), b.X + b.W - t.Half());
          if (Math.abs(x - t.X) <= t.Half() + 1 && Fits(b, x, t.Kind === 4 ? 0.5 : t.Half(), t.Kind === 4 ? 8 : t.Need(), t.Kind !== 4)) { best = b.Y; on = b; at = x; }
        }
      if (t.Kind === 0)
        for (const b of d.Things) {
          if (b === t || b.Kind !== 0 || !b.Rest || b.Rolls || b.Top !== null || b.Under !== null || b.Y - b.Size < t.Y - 0.5 || b.Y - b.Size >= best) continue;
          const q = On(d, b);
          if (Math.abs(b.X - t.X) < Math.max(6, (b.Size + t.Size) * 0.375) && q !== null && q.Seen && !q.InList) { best = b.Y - b.Size; over_ = b; }
        }
      // no room there: it goes beside, on its way down
      if (on === null && over_ === null) {
        let near = null, x = t.X, least = Infinity;
        if (t.Kind <= 1)
          for (const b of d.Banks.values()) {
            if (!b.Seen || b.InList || b.Y < t.Y - 0.5) continue;
            const a = NearOn(b, t.X, t.Half(), t.Need());
            if (Math.abs(a - t.X) < least) { least = Math.abs(a - t.X); near = b; x = a; }
          }
        if (near === null) { Remove(d.Things, t); return; }
        t.X = Math.abs(x - t.X) < 160 * s + 0.5 || to >= near.Y ? x : t.X + Math.sign(x - t.X) * 160 * s;
        if (to < near.Y) { t.Y = to; return; }
        best = near.Y; on = near; at = x;
      }
      if (to < best) { t.Y = to; return; }
      if (t.Kind === 4 && t.Vy > 60) { t.Y = best; t.Vy = -t.Vy * 0.35; t.Vx *= 0.5; return; }
      t.Y = best; t.Vy = t.Vx = 0; t.Rest = true;
      if (t.Kind === 2) { t.PairAt = clock + 160; Crumbs(t.X, t.Y, 5); return; }
      if (over_ !== null) {
        t.X = t.Flat = over_.X; t.Under = over_; over_.Top = t;
        over_.PairAt = clock + 420;
        Crumbs(t.X, t.Y, 6);
        return;
      }
      t.On = on.Key; t.X = at;
      if (t.Kind === 0) {
        // beside the blocks that lie there, not in them
        for (let n = 0; n < 3; n++)
          for (const b of d.Things)
            if (b !== t && b.Kind === 0 && b.Rest && b.Under === null && b.On === t.On && Math.abs(b.X - t.X) < b.Half() + t.Half() - 0.01) {
              const by = b.Half() + t.Half(), x = b.X + (t.X >= b.X ? by : -by);
              t.X = Fits(on, x, t.Half(), t.Need(), true) ? x : 2 * b.X - x;
            }
        if (!Fits(on, t.X, t.Half(), t.Need(), true)) { const x = NearOn(on, t.X, t.Half(), t.Need()); if (!isNaN(x)) t.X = x; }
      }
      t.Flat = t.X;
      if (t.Kind === 1) { t.ThrowAt = Math.max(t.ThrowAt, clock + 700); t.WaitTo = clock + 600; t.WalkTo = NaN; }
      if (t.Kind <= 1) { Tread(d, t); Crumbs(t.X, t.Y, 6); }
    }
    function Settle(d, t) {
      for (let i = 0; i < 400 && !t.Rest && d.Things.includes(t); i++) Drop(d, t, 0.02);
      if (t.Under !== null && t.Kind === 0) { Crown(d, t.Under); const p = d.Things.find(function (q) { return q.Kind === 2 && q.Under === t; }); if (p !== undefined) Wake(d, p); }
      puffs.length = 0;
    }

    /** Two blocks stand on each other: their pumpkin comes. */
    function Crown(d, low) {
      low.PairAt = 0;
      if (low.Top === null || Golems(d) >= MostGolems) return;
      d.Things.push(new Body({ Kind: 2, Size: low.Top.Size, X: low.X, Y: low.Y - low.Size - low.Top.Size - 34, Under: low.Top, Born: clock }));
    }
    function Golems(d) { let n = 0; for (const t of d.Things) if (t.Kind === 1 && t.DiedAt < 0) n++; return n; }
    /** The pumpkin sits: a snow golem. (C#: Awake) */
    function Wake(d, pumpkin) {
      const top = pumpkin.Under, low = top.Under;
      Remove(d.Things, pumpkin); Remove(d.Things, top); Remove(d.Things, low);
      // (its hearts are the snow in it: two blocks of 16 are the game's 2)
      const life = Math.max(2, Math.min(20, Round(4 * (low.Size * low.Size + top.Size * top.Size) / 512)));
      const g = new Body({ Kind: 1, Size: low.Size, Head: top.Size, Life: life, Max: life, X: low.X, Y: low.Y, On: low.On, Rest: true, Born: clock, ThrowAt: clock + 900 + dice.Next(500), WaitTo: clock + 900 });
      const b = On(d, g);
      const x = b === null ? NaN : NearOn(b, g.X, g.Half(), g.Need());
      // (too high for this place: beside it, or down to one with the room)
      if (Math.abs(x - g.X) <= 40) g.X = x; else { g.Rest = false; g.On = null; g.Vy = -70; }
      d.Things.push(g);
      Cloud(low.X, low.Y - g.Tall() * 0.6, 14, Math.max(4, div(g.Size * 5, 8)), Math.max(5, div(g.Tall(), 2)));
    }
    function Gone(d, t) {
      Remove(d.Things, t);
      Cloud(t.X - 10 * (t.Dir === 0 ? 1 : t.Dir), t.Y - 6, 14, 14, 6);
      for (let i = 0; i < 3; i++) d.Things.push(new Body({ Kind: 4, X: t.X, Y: t.Y - 8, Vx: (i - 1) * 34 + dice.Next(-8, 9), Vy: -70 - dice.Next(30), Born: clock }));
      let left = null, n = 0;
      for (const g of d.Things) if (g.Kind === 1 && g.DiedAt < 0) { left = g; n++; }
      if (n === 1 && left.Fought) { left.WonAt = clock; left.Fought = false; left.Dir = 0; left.WalkTo = NaN; left.WaitTo = clock + 4200; }
    }

    /** What a golem does: it goes to the nearest other one and throws; alone it walks about. */
    function Mind(d, g, s) {
      const span = Span(On(d, g), g);
      if (span === null) { g.Rest = false; g.On = null; return; }
      const x0 = span[0], x1 = span[1];
      let foe = null, least = Infinity;
      for (const o of d.Things) {
        if (o === g || o.Kind !== 1 || o.DiedAt >= 0 || o === held || !o.Rest) continue;
        const a = Math.sqrt((o.X - g.X) * (o.X - g.X) + (o.Y - g.Y) * (o.Y - g.Y));
        if (a < least) { least = a; foe = o; }
      }
      let go = 0;
      if (foe !== null) {
        const dx = foe.X - g.X;
        g.Dir = dx >= 0 ? 1 : -1; g.WonAt = -1;
        if (Math.abs(dx) > 110) go = g.Dir;
        else if (Math.abs(dx) < 24 + g.Half() + foe.Half() && Math.abs(foe.Y - g.Y) < 8) go = -g.Dir;
        else {
          // a step this way, a step that way
          if (clock > g.WaitTo) { g.WalkTo = g.X + (dice.Next(2) === 0 ? -1 : 1) * (8 + dice.Next(14)); g.WaitTo = clock + 900 + dice.Next(900); }
          if (!isNaN(g.WalkTo) && Math.abs(g.WalkTo - g.X) > 1) go = Math.sign(g.WalkTo - g.X) * 0.6;
        }
        // (one it cannot come nearer to, on another button, it throws at from where it is)
        const stuck = go > 0 && g.X >= x1 - 0.5 || go < 0 && g.X <= x0 + 0.5;
        if (clock >= g.ThrowAt && (least <= Reach || stuck || Math.abs(dx) <= 110)) { Throw(d, g, foe, least); g.ThrowAt = clock + 1000 + dice.Next(350); }
      }
      else if (g.WonAt < 0 || clock > g.WaitTo) {
        if (isNaN(g.WalkTo)) { if (clock > g.WaitTo) g.WalkTo = Between(g.X + (dice.Next(2) === 0 ? -1 : 1) * (24 + dice.Next(60)), x0, x1); }
        else if (Math.abs(g.WalkTo - g.X) < 1) { g.WalkTo = NaN; g.WaitTo = clock + 1500 + dice.Next(2500); g.Dir = 0; }
        else { go = Math.sign(g.WalkTo - g.X) * 0.7; g.Dir = Math.sign(go); }
      }
      if (go !== 0) { g.X = Between(g.X + go * 26 * s, x0, x1); Tread(d, g); }
    }
    /** One layer of snow lies where a golem stands or walks: pressed down, or left by it. A block presses it down. */
    function Tread(d, t) {
      const b = On(d, t);
      if (b === null) return;
      for (let i = Math.max(0, div(int(t.X - t.Half() + 2 - b.X), Slim)); i <= Math.min(b.High.length - 1, div(int(t.X + t.Half() - 2 - b.X), Slim)); i++) b.High[i] = t.Kind === 1 ? 1 : Math.min(1, b.High[i]);
    }
    function Throw(d, g, foe, far) {
      const x = g.X + g.Dir * g.Size * 0.375, y = g.Y - g.Tall() * 0.63, tx = foe.X + (dice.NextDouble() - 0.5) * 22, ty = foe.Y - foe.Tall() * 0.47 + (dice.NextDouble() - 0.5) * (30 + foe.Tall() * 0.67), time = Math.max(0.35, far / 190);
      d.Things.push(new Body({ Kind: 3, X: x, Y: y, Vx: (tx - x) / time, Vy: (ty - y) / time - 190 * time / 2, By: g, On: foe.On, Born: clock }));
    }
    function Fly(d, b, s) {
      // (in short steps, so it cannot pass through anybody)
      for (let n = 0; n < 4; n++) {
        const p = s / 4, y0 = b.Y;
        b.Vy += 190 * p; b.X += b.Vx * p; b.Y += b.Vy * p;
        let stop = b.X < -8 || b.X > W + 8 || b.Y > H + 8;
        if (!stop)
          for (const o of d.Things) {
            if (o === b.By || o === held || o.Kind > 1 || o.DiedAt >= 0) continue;
            if (Math.abs(o.X - b.X) > o.Half() + 1 || b.Y > o.Y || b.Y < o.Y - o.Tall()) continue;
            if (o.Kind === 1) Hit(d, o, b);
            stop = true;
            Crumbs(b.X, b.Y, 6);
            break;
          }
        if (!stop && b.Vy > 0) for (const l of d.Banks.values()) if (l.Seen && (l.Key === b.On || l.Floor) && b.X >= l.X && b.X <= l.X + l.W && y0 < l.Y && b.Y >= l.Y) { stop = true; Crumbs(b.X, l.Y, 5); break; }
        if (stop) { Remove(d.Things, b); return; }
      }
    }
    function Hit(d, g, ball) {
      // (a ball that was still in the air does not take the last one of a fight: somebody always wins)
      if (g.Life > 1 || Golems(d) > 1) g.Life--;
      if (Unhurt && g.Life < 1) g.Life = 1;
      g.HurtAt = clock; g.Fought = true; ball.By.Fought = true;
      const span = g.Rest ? Span(On(d, g), g) : null;
      if (span !== null) g.X = Between(g.X + Math.sign(ball.Vx) * 6, span[0], span[1]);
      if (g.Life <= 0) { g.DiedAt = clock; if (pressed === g) pressed = null; }
    }

    // ---------- a block that rolls ----------
    function SideOf(snow) { return Math.max(Least, Math.min(Largest, int(Math.sqrt(snow + 0.01)))); }
    /** The way there is free: the button goes on, no other one is over it that low, and no block lies there. */
    function Way(d, b, t, x, size) {
      if (!Fits(b, x, size / 2, size, false)) return false;
      for (const o of d.Things)
        if (o !== t && o.Kind === 0 && o.Rest && o.Under === null && o.On === b.Key && Math.abs(o.X - x) < (o.Size + size) / 2 - 0.01 && Math.abs(o.X - x) < Math.abs(o.X - t.X)) return false;
      return true;
    }
    /** The blocks on their way: the one the pointer leads goes after it; one it left goes on to its next flat side. */
    function Lead(d, s) {
      if (rolling !== null && (!rolling.Rest || rolling.Top !== null || !d.Things.includes(rolling))) StopRoll();
      for (let i = 0; i < d.Things.length; i++) {
        const t = d.Things[i];
        const led = t === rolling && leads;
        if (t.Kind !== 0 || !t.Rest || !led && !t.Rolls) continue;
        const b = On(d, t);
        if (b === null || !b.Seen) { t.X = t.Flat; t.Rolls = false; continue; }
        if (led) {
          const was = t.X;
          t.Rolls = true;
          Roll(d, b, t, ledTo, Speed * s);
          if (Math.abs(t.X - was) > 0.01 || clock - ledAt < 180) continue;
          // the pointer stopped, and the block is with it or cannot go on
          leads = false; ledFrom = mx;
        }
        // to the nearest flat side, where no words are over it
        const off = t.X - t.Flat;
        let to = NaN;
        const near = Math.abs(off) < t.Size / 2 ? 0 : Math.sign(off);
        let way = off === 0 ? t.Dir : Math.sign(off) * (near === 0 ? -1 : 1);
        if (way === 0) way = 1;
        for (let k = 0; k <= div(b.W, t.Size) && isNaN(to); k++)
          for (let side = 0; side < 2 && isNaN(to); side++) {
            const x = t.Flat + (near + (side === 0 ? k * way : -k * way)) * t.Size;
            if ((x === t.Flat || Way(d, b, t, x, t.Size)) && Fits(b, x, t.Half(), t.Size, true)) to = x;
          }
        if (isNaN(to)) { t.Rest = t.Rolls = false; t.On = null; continue; }
        Roll(d, b, t, to, Speed * 0.6 * s);
        if (t.X === t.Flat && Math.abs(to - t.X) < 0.01) t.Rolls = false;
      }
    }
    /** So far on along its button: over its leading lower edge, a side's length for each quarter turn. */
    function Roll(d, b, t, to, step) {
      for (let n = 0; n < 16 && step > 0.001 && Math.abs(to - t.X) > 0.001; n++) {
        const dir = Math.sign(to - t.X);
        const off = t.X - t.Flat, left = Math.min(step, Math.abs(to - t.X));
        t.Dir = dir;
        if (off !== 0 && Math.sign(off) !== dir) {
          const back = Math.min(left, Math.abs(off));
          t.X = back >= Math.abs(off) - 0.0001 ? t.Flat : t.X + dir * back;
          step -= back;
          continue;
        }
        const next = t.Flat + dir * t.Size;
        if (off === 0 && !Way(d, b, t, next, t.Size)) {
          // (no room for a whole turn: it is pushed on as far as it goes)
          let go = 0;
          while (go < left && Way(d, b, t, t.Flat + dir * Math.min(left, go + 1), t.Size)) go = Math.min(left, go + 1);
          t.X = t.Flat = t.Flat + dir * go;
          Gather(d, b, t);
          return;
        }
        const on = Math.min(left, Math.abs(next - t.X));
        t.X += dir * on; step -= on;
        Gather(d, b, t);
        if (Math.abs(next - t.X) > 0.0001) continue;
        // down on its next side, and bigger by what it took
        const edge = t.Flat + dir * t.Size / 2;
        t.Turns = (t.Turns + dir + 4) % 4;
        let size = SideOf(t.Snow);
        while (size > t.Size && !(Way(d, b, t, edge + dir * size / 2, size) && Fits(b, edge + dir * size / 2, size / 2, size, true))) size--;
        t.Size = Math.max(size, t.Size);
        t.X = t.Flat = edge + dir * t.Size / 2;
        Crumbs(t.X - dir * t.Size / 2, t.Y, 2);
      }
    }
    /** It takes the snow under it, unless it is as big as it can be there: then it presses it down. */
    function Gather(d, b, t) {
      const from = Math.max(0, int(Math.floor((t.X - t.Size / 2 - b.X) / Slim + 0.5))), to = Math.min(b.High.length - 1, int(Math.ceil((t.X + t.Size / 2 - b.X) / Slim - 0.5)) - 1);
      const under = Math.max(0, Math.min(b.High.length - 1, div(int(t.X - b.X), Slim)));
      for (let i = Math.min(from, under); i <= Math.max(to, under); i++) {
        const high = Math.min(b.High[i], b.Cap[i]);
        if (high < 1) continue;
        const more = t.Snow + high * Slim * Layer;
        if (t.Snow >= Largest * Largest || SideOf(more) > t.Size && !Fits(b, t.X, t.Size / 2, t.Size + 1, true)) { b.High[i] = 1; continue; }
        t.Snow = more; b.High[i] = 0; b.Next[i] = clock + Wait();
      }
    }
    /** The button (or the floor) along whose top edge the pointer goes, a little over or under it. */
    function Along(x, y) {
      let best = null, least = 999;
      for (const b of Field_().Banks.values()) {
        if (!b.Seen || x < b.X || x >= b.X + b.W || over !== null && over !== b.Key || b.InList && (y < ListTop() || y >= ListTop() + ListHigh())) continue;
        const i = div(int(x - b.X), Slim);
        let up = Math.max(4, Math.min(b.High[i], b.Cap[i]) * Layer);
        const off = b.Y - y;
        const t = rolling !== null && rolling.On === b.Key ? rolling : BlockOn(b, x);
        if (t !== null) up = Math.max(up, t.Size);
        if (off > up + 3 || off < -3 || Math.abs(off) >= least) continue;
        least = Math.abs(off); best = b;
      }
      return best;
    }
    function BlockOn(b, x) {
      const t = Field_().Things.find(function (q) { return q.Kind === 0 && q.Rest && q.Top === null && q.Under === null && q.On === b.Key && Math.abs(x - q.X) <= q.Size / 2 + 1; });
      return t === undefined ? null : t;
    }
    function StopRoll() { rolling = null; leads = false; ledOn = null; }
    /** The pointer goes along lying snow, with no button held: it gathers it into a block, and leads that on. */
    function RollWith(x, y) {
      const b = Along(x, y);
      if (b === null) { StopRoll(); return; }
      if (rolling !== null && rolling.On !== b.Key) StopRoll();
      // the block under the pointer; the one it led stays with it until it is over another
      if (rolling === null || Math.abs(x - rolling.X) > rolling.Size / 2 + 2) {
        const t = BlockOn(b, x);
        if (t !== null && t !== rolling) { rolling = t; leads = false; ledFrom = x; }
      }
      if (rolling !== null) {
        ledOn = b.Key;
        if (!leads && Math.abs(x - ledFrom) < 2) return;
        if (!leads) { leads = true; ledOff = Between(rolling.X - ledFrom, -rolling.Size / 2, rolling.Size / 2); }
        ledTo = Between(x + ledOff, b.X, b.X + b.W); ledAt = clock;
        return;
      }
      if (ledOn !== b.Key) { ledOn = b.Key; ledFrom = x; return; }
      // five pixels along it: what lay there is a block (going across it, to a button, makes none)
      if (Math.abs(x - ledFrom) < 5) return;
      const from = div(int(Math.min(x, ledFrom) - b.X), Slim), to = div(int(Math.max(x, ledFrom) - b.X), Slim);
      let snow = 0;
      for (let i = from; i <= to; i++) snow += Math.min(b.High[i], b.Cap[i]);
      ledFrom = x;
      const at = Between(x, b.X + Least / 2, b.X + b.W - Least / 2);
      if (snow < 1 || !Fits(b, at, Least / 2, Least, true)) return;
      const d = Field_();
      Melt(d);
      const n = new Body({ Size: Least, X: at, Flat: at, Y: b.Y, On: b.Key, Rest: true, Rolls: true, Born: clock });
      if (!Way(d, b, n, at, Least)) return;
      d.Things.push(n);
      for (let i = from; i <= to; i++) { n.Snow += Math.min(b.High[i], b.Cap[i]) * Slim * Layer; b.High[i] = 0; b.Next[i] = clock + Wait(); }
      Crumbs(at, b.Y - 2, 3);
      rolling = n; leads = true; ledOff = 0; ledTo = x; ledAt = clock;
    }
    /** Room for one more block: the one with the least snow melts. */
    function Melt(d) {
      const all = d.Things.filter(function (t) { return t.Kind === 0; });
      if (all.length < MostBlocks) return;
      let old = null;
      for (const t of all) if (t !== held && t.PairAt <= 0 && t.Top === null && t.Under === null && (old === null || t.Snow < old.Snow)) old = t;
      if (old === null) old = all[0];
      Loose(d, old); Remove(d.Things, old); Crumbs(old.X, old.Y - div(old.Size, 2), 6);
    }

    function Crumbs(x, y, n) {
      if (!snowLive) return;
      for (let i = 0; i < n && puffs.length < 160; i++) puffs.push({ X: x + dice.Next(-4, 5), Y: y - 1, Vx: dice.Next(-45, 46), Vy: -30 - dice.Next(60), Born: clock, Life: 260 + dice.Next(260), Size: 1 + dice.Next(2), Cloud: false });
    }
    function Cloud(x, y, n, wide, high) {
      if (!snowLive) return;
      for (let i = 0; i < n && puffs.length < 160; i++) puffs.push({ X: x + dice.Next(-wide, wide + 1), Y: y + dice.Next(-high, high + 1), Vx: dice.Next(-9, 10), Vy: -4 - dice.Next(12), Born: clock, Life: 350 + dice.Next(450), Size: 6, Cloud: true });
    }

    // ---------- the pointer ----------
    function ThingAt(x, y) {
      const d = Field_();
      for (let i = d.Things.length - 1; i >= 0; i--) {
        const t = d.Things[i];
        if (t.Kind > 1 || t.DiedAt >= 0 || !Shown(d, t)) continue;
        if (Math.abs(x - t.X) <= t.Half() && y < t.Y && y >= t.Y - t.Tall()) return t;
      }
      return null;
    }
    /** It is not on a row of the list that was scrolled away. */
    function Shown(d, t) { const b = On(d, t); return b === null || b.Seen || !b.InList; }
    function BankUnder(x, y) {
      if (over !== null) return null;
      for (const b of Field_().Banks.values()) {
        if (!b.Seen || b.Floor || x < b.X || x >= b.X + b.W || b.InList && (y < ListTop() || y >= ListTop() + ListHigh())) continue;
        const i = div(int(x - b.X), Slim), high = Math.min(b.High[i], b.Cap[i]) * Layer;
        if (high < 1 || y >= b.Y || y < b.Y - Math.max(4, high)) continue;
        return b;
      }
      return null;
    }
    /** The pointer is on snow it can take: true while Shape should show a hand. */
    function OnSnow() { return Snows() && mx >= 0 && (held !== null || ThingAt(mx, my) !== null || BankUnder(mx, my) !== null); }

    /** A press on a block, a golem or lying snow waits: pulled, it is a drag; let go, a click on what is behind. */
    function SnowDown(x, y) {
      if (!Snows()) return false;
      pressed = ThingAt(x, y); pressedOn = null;
      if (pressed === null) pressedOn = BankUnder(x, y);
      pressX = x; pressY = y;
      return pressed !== null || pressedOn !== null;
    }
    function SnowMove(x, y) {
      if (!Snows()) return false;
      if (held === null && (pressed !== null || pressedOn !== null) && Math.max(Math.abs(x - pressX), Math.abs(y - pressY)) * Grain >= 3) Take();
      if (held !== null) {
        const tall = held.Tall(), half = div(tall, 2);
        held.X = held.Flat = Between(x, held.Half(), W - held.Half()); held.Y = Between(y + half, tall, H + half);
        SnowDirty = true;
        return true;
      }
      if (pressed !== null || pressedOn !== null) return true;
      if (snowLive) RollWith(x, y);
      return false;
    }
    function Take() {
      const d = Field_();
      if (pressed !== null) { held = pressed; Loose(d, held); Remove(d.Things, held); d.Things.push(held); }
      else {
        const b = pressedOn;
        const mid = div(int(pressX - b.X), Slim);
        const n = new Body({ Born: clock });
        for (let i = Math.max(0, mid - 1); i <= Math.min(b.High.length - 1, mid + 1); i++) { n.Snow += Math.min(b.High[i], b.Cap[i]) * Slim * Layer; b.High[i] = 0; b.Next[i] = clock + Wait(); }
        Crumbs(pressX, b.Y - 2, 6);
        Melt(d);
        n.Size = SideOf(n.Snow);
        held = n;
        d.Things.push(held);
      }
      pressed = null; pressedOn = null; over = null;
      StopRoll();
      held.Rest = held.Rolls = false; held.Vy = 0; held.On = null;
      Dirty = true;
    }
    /** Taken out of a stack: what stood on it falls, and a pumpkin on its way to it is gone. */
    function Loose(d, t) {
      const low = t.Under !== null ? t.Under : t, top = t.Under !== null ? t : t.Top;
      low.PairAt = 0;
      for (const p of d.Things.filter(function (q) { return q.Kind === 2 && q.Under === top && top !== null; })) { Remove(d.Things, p); Cloud(p.X, p.Y - 8, 5, 5, 5); }
      if (top !== null) { top.Under = null; if (top !== t) { top.Rest = false; top.Vy = 0; } }
      low.Top = null; t.Under = null; t.Top = null;
    }
    /** True when the press was the snow's. */
    function SnowUp() {
      if (held !== null) {
        const t = held;
        held = null; StopRoll();
        t.Rest = false; t.Vy = 0;
        if (t.Y > H) t.Y = H;
        if (t.Kind === 1) { t.WalkTo = NaN; t.WaitTo = clock + 600; }
        if (!snowLive) Settle(Field_(), t);
        Dirty = true;
        Point();
        return true;
      }
      if (pressed === null && pressedOn === null) return false;
      const through = pressed !== null;
      pressed = null; pressedOn = null;
      const s = through ? At(over) : null;
      if (s === null || s.Off) return true;
      if (s.Do === 'slide') { hold = s.Key; slid = s.Row; Slide(mx); hold = null; slid = null; Dirty = true; } else Press(s);
      return true;
    }
    /** The person goes to another page: what is in the hand stays here. */
    function LeaveSnow() {
      if (held !== null) { held.Rest = false; held = null; }
      pressed = null; pressedOn = null; puffs.length = 0; StopRoll();
    }

    // ---------- the picture ----------
    /** The page with the snow on it. moves: time passes. */
    function DrawSnow(page_, c, moves) {
      SnowDirty = false;
      const now = Now();
      if (moves && snowLive) {
        if (tickAt < 0) tickAt = now;
        if (now - tickAt >= 40) { Tick(Math.min(150, now - tickAt)); tickAt = now; }
      }
      else tickAt = -1;
      c.Px.set(page_.Px);
      c.Unclip();
      const d = Field_();
      if (snowLive)
        for (const f of flakes) {
          const fx = int(f.X), fy = Math.floor(f.Y);
          for (let j = 0; j < f.Size; j++) for (let i = 0; i < f.Size; i++) {
            if (f.Size === 3 && i !== 1 && j !== 1) continue;
            const px = fx + i, py = fy + j;
            if (px < 0 || py < 0 || px >= c.W || py >= c.H) continue;
            const k = py * c.W + px;
            if (page_.Px[k] === bare[k]) c.Dot(px, py, f.C);
          }
        }
      const snow = look.Get('tile.snow');
      for (const b of d.Banks.values()) if (b.Seen) LayBank(c, b, snow);
      covers.length = 0;
      for (const t of d.Things) if (t.Kind === 0 && t !== held && Shown(d, t)) DrawBlock(c, t, snow);
      for (const t of d.Things) if (t.Kind === 2) { Face(c, look.Get('tile.carvedPumpkin'), 0xE3901D, Round(t.X - t.Half()), Round(t.Y) - t.Size, t.Size, t.Size, 255); Cover(t.X - t.Half(), t.Y - t.Size, t.Size, t.Size); }
      for (const t of d.Things) if (t.Kind === 1 && t !== held) DrawGolem(c, t);
      const ball = look.Get('item.snowball');
      for (const t of d.Things) if (t.Kind >= 3) { const bx = Round(t.X); let by = Round(t.Y); if (t.Kind === 4) by -= 4; if (ball !== null) c.Shrink(ball, bx - 4, by - 4, 8, 8); else { c.Fill(bx - 2, by - 3, 4, 6, 0xFFF4FCFC); c.Fill(bx - 3, by - 2, 6, 4, 0xFFF4FCFC); } }
      const poof = look.Get('ent.poof');
      for (const p of puffs) DrawPuff(c, p, poof);
      // the page's words stay before whatever stands there
      for (const t of page_.Said) {
        if (!covers.some(function (r) { return t.X < r[0] + r[2] && t.X + t.W + 1 > r[0] && t.Y < r[1] + r[3] && t.Y + 9 > r[1]; })) continue;
        c.Clip(t.CX, t.CY, t.CW, t.CH);
        look.Text(c, t.Text, t.X, t.Y, t.Rgb);
        c.Unclip();
      }
      for (const t of d.Things) if (t.Kind === 1 && t !== held) DrawLife(c, t, page_.Said);
      if (held !== null) { if (held.Kind === 0) DrawBlock(c, held, snow); else DrawGolem(c, held); }
      else if (pressed === null) GameTip(c);
      DrawHand(c);
      DrawToast(c);
    }
    function Cover(x, y, w, h) { covers.push([int(x), int(y), w, h]); }

    /** Lying snow: each column its layers, bright on top. (C#: Lay) */
    function LayBank(c, b, snow) {
      if (b.InList) c.Clip(0, ListTop(), W, ListHigh());
      const n = b.High.length;
      for (let i = 0; i < n; i++) {
        const high = Math.min(b.High[i], b.Cap[i]) * Layer, x = b.X + i * Slim, w = Math.min(Slim, b.X + b.W - x), y = b.Y - high;
        if (high < 1) continue;
        const left = i > 0 ? Math.min(b.High[i - 1], b.Cap[i - 1]) * Layer : 0, right = i < n - 1 ? Math.min(b.High[i + 1], b.Cap[i + 1]) * Layer : 0;
        for (let j = 0; j < high; j++) {
          // (its side is in the shade, as a block's side in the game; its upper edge is not)
          const light = j === 0 ? 255 : 226;
          for (let k = 0; k < w; k++) {
            let l = light;
            if (j > 0 && (k === w - 1 && high - j > right || k === 0 && high - j > left)) l -= 22;
            c.Dot(x + k, y + j, SnowAt(snow, (x + k) & 15, (b.Y - j - 1) & 15, l));
          }
        }
      }
      if (b.InList) c.Unclip();
    }
    /** A pixel of the snow at this light. (C#: Lit) */
    function SnowAt(s, x, y, light) { return Lighted(s === null ? 0xFF000000 + Snowy : s.Px[y % s.H * s.W + x % s.W], light); }
    /** A block's face at any size, at this light. */
    function Face(c, s, plain, x, y, w, h, light) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++)
        c.Dot(x + i, y + j, Lighted(s === null ? 0xFF000000 + plain : s.Px[div((j * 2 + 1) * s.H, 2 * h) * s.W + div((i * 2 + 1) * s.W, 2 * w)], light));
    }
    /** A snow block of its size, flat or on its way over an edge. (Its snow is not stretched: a bigger one shows more of it, so
     *  its pixels are the page's.) */
    function DrawBlock(c, t, snow) {
      const b = On(Field_(), t);
      if (b !== null && b.InList) c.Clip(0, ListTop(), W, ListHigh());
      const n = t.Size;
      const off = t.X - t.Flat;
      let turn = !t.Rolls || Math.abs(off) < 0.01 ? 0 : 0.75 * Math.PI - Math.acos(Math.max(-1, Math.min(1, (Math.abs(off) / n - 0.5) * Math.sqrt(2))));
      const high = n / Math.sqrt(2) * Math.sin(Math.PI / 4 + turn);
      if (off < 0) turn = -turn;
      const cos = Math.cos(turn), sin = Math.sin(turn), cx = turn === 0 ? Round(t.X - n / 2) + n / 2 : t.X, cy = Round(t.Y) - high;
      // each edge: bright where it is up, in the shade where it is not
      const rim = []; // left, right, top, bottom
      for (let e = 0; e < 4; e++) {
        const nx = e === 0 ? -1 : e === 1 ? 1 : 0, ny = e === 2 ? -1 : e === 3 ? 1 : 0, wx = nx * cos - ny * sin, wy = nx * sin + ny * cos;
        rim.push(wy < -0.5 ? 0xFFFFFFFF : Argb(wy > 0.5 || wx > 0.3 ? 0x50 : 0x28, 0x50, 0x70, 0x90));
      }
      const r = turn === 0 ? div(n, 2) + 1 : int(n * 0.71) + 2, x0 = Math.floor(cx), y0 = Math.floor(cy);
      for (let j = y0 - r; j <= y0 + r; j++) for (let i = x0 - r; i <= x0 + r; i++) {
        const px = i + 0.5 - cx, py = j + 0.5 - cy;
        const u = Math.floor(px * cos + py * sin + n / 2 + 0.0001), v = Math.floor(-px * sin + py * cos + n / 2 + 0.0001);
        if (u < 0 || v < 0 || u >= n || v >= n) continue;
        let su = u, sv = v;
        for (let q = 0; q < t.Turns; q++) { const w = su; su = sv; sv = n - 1 - w; }
        c.Dot(i, j, SnowAt(snow, su & 15, sv & 15, 232));
        if (v === 0) c.Dot(i, j, rim[2]); else if (v === n - 1) c.Dot(i, j, rim[3]); else if (u === 0) c.Dot(i, j, rim[0]); else if (u === n - 1) c.Dot(i, j, rim[1]);
      }
      if (b !== null && b.InList) c.Unclip();
      if (t !== held) Cover(cx - r, cy - r, 2 * r, 2 * r);
    }

    /** The golem of blocks of these sizes from the front (0), and turned a little to the right (1) and to the left (-1): its two
     *  cubes of snow, its stick arms and its pumpkin, in the game's proportions beside a block of 16. */
    function Figure(dir, size, head) {
      if (figures === null || figures.size > 60) figures = new Map();
      const key = (dir + 1) * 10000 + size * 100 + head;
      let done = figures.get(key);
      if (done !== undefined) return done;
      const lo = Low(size), mid = Mid(head), top = Pumpkin(head), wide = 2 * (Math.max(div(lo * 2, 3), div(mid, 2) + div(mid * 7, 10)) + 5), high = lo + mid + top + 2;
      if (dir < 0) {
        const of = Figure(1, size, head);
        done = new Sprite(of.W, of.H, new Uint32Array(of.Px.length));
        for (let j = 0; j < of.H; j++) for (let i = 0; i < of.W; i++) done.Px[j * of.W + i] = of.Px[j * of.W + of.W - 1 - i];
        figures.set(key, done);
        return done;
      }
      const low = look.Get('ent.snowBase'), body = look.Get('ent.snowTop'), lowS = look.Get('ent.snowBaseSide') || low, bodyS = look.Get('ent.snowTopSide') || body, face = look.Get('tile.carvedPumpkin'), side = look.Get('tile.pumpkinSide'), arm = look.Get('ent.snowArm');
      const stick = arm === null ? 0xFF6B4A2B : arm.Px[0] | 0xFF000000, dark = arm === null ? 0xFF4A3018 : arm.Px[arm.Px.length - 1] | 0xFF000000;
      const c = new Canvas(wide, high);
      const m = div(wide, 2), y1 = high - lo, y2 = y1 + 1 - mid, y3 = y2 + 1 - top, ya = y2 + div(mid * 3, 10);
      let fx, fw;
      if (dir === 0) {
        Arm(c, m - div(mid, 2), ya, -1, mid, stick, dark); Arm(c, m - div(mid, 2) + mid - 1, ya, 1, mid, stick, dark);
        Face(c, low, Snowy, m - div(lo, 2), y1, lo, lo, 236); Face(c, body, Snowy, m - div(mid, 2), y2, mid, mid, 250);
        fx = m - div(top, 2); fw = top;
        Face(c, face, 0xE3901D, fx, y3, fw, top, 255);
      }
      else {
        const s1 = div(lo * 5 + 6, 12), f1 = div(lo * 11 + 6, 12), s2 = div(mid * 4 + 5, 10), f2 = div(mid * 9 + 5, 10), s3 = div(top * 4 + 5, 10), x1 = m - div(s1 + f1, 2), x2 = m - div(s2 + f2, 2);
        fw = div(top * 9 + 5, 10); fx = m - div(s3 + fw, 2) + s3;
        Arm(c, m + div(mid, 2), ya, 1, mid, stick, dark);
        Face(c, lowS, Snowy, x1, y1, s1, lo, 190); Face(c, low, Snowy, x1 + s1, y1, f1, lo, 240);
        Face(c, bodyS, Snowy, x2, y2, s2, mid, 200); Face(c, body, Snowy, x2 + s2, y2, f2, mid, 252);
        Face(c, side, 0xC5711A, fx - s3, y3, s3, top, 185); Face(c, face, 0xE3901D, fx, y3, fw, top, 255);
        Arm(c, m - div(mid * 3, 10), ya, -1, mid, stick, dark);
      }
      if (face === null) { const e = Math.max(1, div(top, 5)); c.Fill(fx + 1, y3 + div(top * 3, 10), e, e, 0xFF3A1E08); c.Fill(fx + fw - 1 - e, y3 + div(top * 3, 10), e, e, 0xFF3A1E08); c.Fill(fx + 1, y3 + div(top * 7, 10), fw - 2, Math.max(1, div(top, 10)), 0xFF3A1E08); }
      done = new Sprite(wide, high, c.Px);
      figures.set(key, done);
      return done;
    }
    /** The same one, red: it was hit. */
    function Hurt(dir, size, head) {
      const of = Figure(dir, size, head), key = 100000 + (dir + 1) * 10000 + size * 100 + head;
      let red = figures.get(key);
      if (red !== undefined) return red;
      red = new Sprite(of.W, of.H, new Uint32Array(of.Px.length));
      for (let i = 0; i < of.Px.length; i++) { const p = of.Px[i]; if (p !== 0) red.Px[i] = 0xFF000000 | div((p >>> 16 & 255) * 6 + 1020, 10) << 16 | div((p >>> 8 & 255) * 6, 10) << 8 | div((p & 255) * 6, 10); }
      figures.set(key, red);
      return red;
    }
    function Arm(c, x, y, way, size, stick, dark) {
      for (let i = 0; i < size; i++) { const ax = x + way * div(i * 7, 10); c.Dot(ax, y + i, stick); c.Dot(ax + way, y + i, dark); }
    }
    function DrawGolem(c, t) {
      const dead = t.DiedAt >= 0;
      const dir = t === held ? 0 : t.Dir;
      const s = dead || clock - t.HurtAt <= 500 ? Hurt(dir, t.Size, t.Head) : Figure(dir, t.Size, t.Head);
      const x = Round(t.X) - div(s.W, 2), y = Round(t.Y) - s.H;
      if (!dead) { c.Part(s, x, y, s.W, s.H); if (t !== held) Cover(x + 3, y + 2, s.W - 6, s.H - 2); return; }
      // on its side when it is dead: turned about its feet, away from who hit it
      const f = Math.min(1, Math.sqrt((clock - t.DiedAt) / 1000 * 1.6)), a = f * Math.PI / 2 * (t.Dir === 0 ? 1 : t.Dir), cos = Math.cos(a), sin = Math.sin(a);
      const r = s.H + 4;
      for (let j = -r; j < div(s.W, 2); j++) for (let i = -r; i <= r; i++) {
        const px = i + 0.5, py = j + 0.5;
        const sx = Math.floor(px * cos - py * sin + s.W / 2), sy = Math.floor(px * sin + py * cos + s.H);
        if (sx < 0 || sy < 0 || sx >= s.W || sy >= s.H) continue;
        const p = s.Px[sy * s.W + sx];
        if (p === 0) continue;
        c.Dot(Round(t.X) + i, Round(t.Y) + j - int(f * t.Size / 3), p);
      }
      Cover(t.X - r, t.Y - r, 2 * r, r);
    }
    /** Up from there to where no words of the page are. (C#: Lift) */
    function LiftOver(said, x, y, w) {
      while (y > 1 && said.some(function (q) { return q.X < x + w && q.X + q.W > x && q.Y < y + 10 && q.Y + 10 > y; })) y--;
      return Math.max(1, y);
    }
    /** Its hearts, while it is not whole or somebody is there to fight; and who won. */
    function DrawLife(c, t, said) {
      if (t.DiedAt >= 0) return;
      const won = t.WonAt >= 0 && clock - t.WonAt < 5000, hearts = t.Life < t.Max || Golems(Field_()) > 1;
      if (!won && !hearts) return;
      const n = div(t.Max + 1, 2), wide = n * 8 + 1, x = Math.max(2, Math.min(W - wide - 2, Round(t.X) - div(wide, 2))), y = LiftOver(said, x, Round(t.Y) - t.Tall() - 11, wide);
      const box = look.Get('heart.container'), full = look.Get('heart.full'), half = look.Get('heart.half');
      for (let i = 0; i < n && hearts; i++) {
        const hx = x + i * 8, left = t.Life - i * 2;
        if (box !== null) c.Part(box, hx, y, box.W, box.H);
        if (left >= 2) { if (full !== null) c.Part(full, hx, y, full.W, full.H); }
        else if (left === 1) { if (half !== null) c.Part(half, hx, y, half.W, half.H); else if (full !== null) c.Part(full, hx, y, 5, full.H); }
      }
      if (!won) return;
      const text = 'Winner!';
      const w = look.Width(text);
      let lx = Math.max(2, Math.min(W - w - 2, Round(t.X) - div(w, 2))), ly = hearts ? y - 11 : y;
      if (ly < 1) { lx = x + wide + 4; ly = y; } // (no room over its hearts: beside them)
      look.Text(c, text, lx, LiftOver(said, lx, ly, w), Yellow);
    }
    function DrawPuff(c, p, poof) {
      const age = (clock - p.Born) / p.Life;
      const x = Round(p.X), y = Round(p.Y);
      if (!p.Cloud) { c.Fill(x, y, p.Size, p.Size, 0xFFF4FCFC); return; }
      if (poof !== null && age < 0.35) { c.Part(poof, x - 4, y - 4, poof.W, poof.H); return; }
      const n = age < 0.35 ? 6 : age < 0.6 ? 4 : age < 0.85 ? 2 : 1;
      c.Fill(x - div(n, 2), y - div(n, 2), n, n, Argb(235, 236, 240, 240));
      if (n > 2) c.Fill(x - div(n, 2) + 1, y - div(n, 2) - 1, n - 2, n + 2, Argb(235, 250, 252, 252));
    }

    // ==================== Board.cs, Program.cs: what is no window's own ====================
    let dpiNow = 96, bw = 0, bh = 0, scale = 1;                  // the window's size, in screen pixels
    let canvas = null, frame = null;                             // the page; the page with the snow on it
    let shown = new Uint32Array(0), fresh = false;               // the picture as it was given; fresh: none was, at this size
    /** The person works in this window: only then does the snow fall. */
    let Awake = true;
    // the two timers, as the moments they are due (-1: stopped): something moves (all: the page too, not the snow alone);
    // something is due
    let beat = -1, beatAll = false, once = -1;

    function Fit() {
      scale = ScaleFor(bw, bh, dpiNow, Game);
      const w = div(bw + scale - 1, scale), h = div(bh + scale - 1, scale);
      canvas = new Canvas(w, h);
      frame = null; ground = null;
      Grain = scale;
      shown = new Uint32Array(w * h); fresh = true;
      Resize(w, h);
      Dirty = true;
    }

    /** Draws the menu when something changed, and says which part did. */
    function Paint() {
      if (canvas === null || !open) return null;
      const at = Now();
      if (once >= 0 && at >= once) { once = -1; Dirty = true; }
      if (beat >= 0 && at >= beat) { beat = -1; if (beatAll) Dirty = true; else SnowDirty = true; }
      const snows = Snows();
      if (!snows) SnowDirty = false;
      if (!Dirty && !SnowDirty) return null;
      if (Dirty) Draw(canvas);
      if (snows) {
        if (frame === null) frame = new Canvas(canvas.W, canvas.H);
        DrawSnow(canvas, frame, Awake);
      }
      const part = Differs(snows ? frame.Px : canvas.Px, canvas.W, canvas.H);
      Arm_();
      return part;
    }
    /** The part of the picture that is not as it was given last; it is as it is now from here on. */
    function Differs(now, w, h) {
      let x0 = w, x1 = -1, y0 = -1, y1 = -1;
      const was = shown;
      if (fresh) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; fresh = false; }
      else for (let y = 0; y < h; y++) {
        const row = y * w, end = row + w;
        let a = row, z = end - 1;
        while (a < end && now[a] === was[a]) a++;
        if (a === end) continue;
        while (now[z] === was[z]) z--;
        if (y0 < 0) y0 = y;
        y1 = y;
        if (a - row < x0) x0 = a - row;
        if (z - row > x1) x1 = z - row;
      }
      if (y1 < 0) return null;
      was.set(now);
      return { x0: x0, y0: y0, x1: x1 + 1, y1: y1 + 1 };
    }
    /** Sets the two timers after a drawing. */
    function Arm_() {
      const now = Now(), step = Awake ? SnowStep() : 0;
      const next = BeatIn(Moving, roll !== null, step), due = OnceIn(Moving, TipDue(), ToastDue(), Awake ? TurnDue() : -1);
      beatAll = Moving;
      beat = next > 0 ? now + Math.max(10, next) : -1;
      once = due > 0 ? now + Math.max(10, due) : -1;
    }
    /** How long until the next drawing that no press asks for, or -1. */
    function Due() {
      if (canvas === null || !open) return -1;
      if (Dirty || SnowDirty && Snows()) return 0;
      const at = beat < 0 ? once : once < 0 ? beat : Math.min(beat, once);
      return at < 0 ? -1 : Math.max(0, at - Now());
    }

    function Hear(o) {
      switch (Str(o, 't')) {
        case 'look': SetLook(Look.From(o)); break;
        case 'more': AddLook(Look.From(o)); break;
        case 'section': SetSection(SectionFrom(o)); break;
        case 'game': SetGame(GamePages(o)); break;
        case 'style': {
          const was = Game;
          SetStyle(Flag(o, 'game'));
          if (canvas !== null && was !== Game) Fit();
          break;
        }
        case 'snow': snowSaid = [Flag(o, 'on'), Flag(o, 'live'), Flag(o, 'anyway'), Flag(o, 'slow')]; SetSnow.apply(null, snowSaid); break;
        case 'last': SetLast(Str(o, 'text'), Flag(o, 'undo')); break;
        case 'toast': Toast(Str(o, 'title', ''), Str(o, 'text')); break;
      }
    }
    let snowSaid = null;                                         // the last line about the snow

    function Size(w, h, dpi) {
      w = int(w); h = int(h); dpi = dpi > 0 ? int(dpi) : dpiNow;
      if (!(w > 0 && h > 0) || canvas !== null && w === bw && h === bh && dpi === dpiNow) return;
      bw = w; bh = h; dpiNow = dpi;
      Fit();
    }

    return {
      hear: Hear,
      open: function (o) {
        Name = Str(o, 'name', Name);
        Right = !!o.right;
        if (!Open(Str(o, 'page', ''))) return false;
        Size(o.w, o.h, o.dpi);
        return true;
      },
      size: Size,
      close: function () { Forget(); canvas = frame = null; ground = null; shown = new Uint32Array(0); beat = once = -1; },
      move: function (x, y) { MouseMove(x / scale, y / scale); },
      down: function (x, y, shift) { MouseDown(x / scale, y / scale, !!shift); },
      right: function (x, y) { MouseRight(x / scale, y / scale); },
      middle: function (x, y) { MousePick(x / scale, y / scale); },
      up: MouseUp,
      gone: MouseGone,
      wheel: Wheel,
      key: function (vk, shift, ctrl) { return Key(vk, !!shift, !!ctrl); },
      paste: function (text) { if (open && typing !== null) Pasted(text); },
      awake: function (on) { on = !!on; if (on === Awake) return; Awake = on; if (canvas === null || !open) return; if (on) SnowDirty = true; Arm_(); },
      soft: function (on) { on = !!on; if (on !== Blurred) { Blurred = on; Dirty = true; } },
      animated: function (on) { on = !!on; if (on === Animated) return; Animated = on; Dirty = true; if (snowSaid !== null) SetSnow.apply(null, snowSaid); },
      paint: Paint,
      get px() { return shown; },
      get w() { return canvas === null ? 0 : canvas.W; },
      get h() { return canvas === null ? 0 : canvas.H; },
      get scale() { return scale; },
      due: Due,
      shape: Shape,
      get isOpen() { return open; },
      get snows() { return Snows(); },
      get rolling() { return roll !== null; },

      // what C# has for its tests (OVERLAY_TEST)
      test: {
        state: function () { return page + '|' + find + '|' + (over !== null ? over : '-') + '|' + (focus !== null ? focus : '-') + '|' + int(scroll) + '/' + int(MaxScroll()) + '|' + (Right ? 'right' : 'left') + '|' + (last !== null ? last : '-') + '|' + (ask !== null ? ask : '-'); },
        where: function (key) { const s = At(key); return s === null ? '-' : s.X + ',' + s.Y + ',' + s.W + ',' + s.H + (s.Off ? ',off' : ''); },
        all: function () { return spots.map(function (s) { return s.Key + '@' + s.X + ',' + s.Y + ',' + s.W + ',' + s.H; }).join(' '); },
        /** What lies and stands on the page that is open. */
        lying: function () {
          const d = Field_();
          let s = (Snows() ? 'snow' : 'none') + (snowLive ? ' live' : ' still') + '|' + int(clock) + '|' + SnowStep() + '|';
          for (const t of d.Things) s += (t === held ? '*' : '') + 'BGPSX'[t.Kind] + (t.Kind === 0 ? '' + t.Size : t.Kind === 1 ? t.Size + '/' + t.Head : '') + ':' + int(t.X) + ',' + int(t.Y) + ',' + (t.Rest ? t.Rolls ? '~' : 'r' : 'f') + (t.Kind === 1 ? ',' + t.Life + 'of' + t.Max + (t.WonAt >= 0 ? ',won' : '') + (t.DiedAt >= 0 ? ',dead' : '') : '') + ' ';
          s += '|';
          for (const b of d.Banks.values()) if (b.Seen) { s += b.Key + '='; for (let i = 0; i < b.High.length; i++) s += Math.min(b.High[i], b.Cap[i]); s += '@' + b.X + ',' + b.Y + ' '; }
          return s;
        },
        /** What the timers are set from. */
        timers: function () { return (Moving ? 'moving' : '-') + '|' + SnowStep() + '|' + TipDue() + '|' + ToastDue() + '|' + TurnDue(); },
        unhurt: function (on) { Unhurt = on; },
        /** A block of this size falls from there. */
        put: function (size, x, y) { Field_().Things.push(new Body({ Size: size, Snow: size * size, X: x, Flat: x, Y: y, Born: clock })); SnowDirty = true; },
        /** Time passes at once. */
        skip: function (ms) { for (let t = 0; t < ms; t += 50) Tick(50); SnowDirty = true; },
        /** Other dice: { Next(most), Next(least, most), NextDouble() }. */
        dice: function (other) { dice = other; },
      },
    };
  }

  return { create: Menu, scaleFor: ScaleFor, beatIn: BeatIn, onceIn: OnceIn };
})();
