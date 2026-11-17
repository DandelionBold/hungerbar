// Hungerbar Desktop kit: Minecraft Java GUI parts, every pixel drawn here in code.
// Pure ES module: no DOM, no Node. All coordinates are GUI pixels; the caller scales the <svg>.

// ---------- colours (Java Edition GUI values) ----------
export const C = {
  white: '#FFFFFF', gray: '#AAAAAA', darkGray: '#555555', black: '#000000',
  yellow: '#FFFF55', gold: '#FFAA00', green: '#55FF55', aqua: '#55FFFF', red: '#FF5555',
  lightPurple: '#FF55FF', darkRed: '#AA0000', darkGreen: '#00AA00', blue: '#5555FF',
  darkAqua: '#00AAAA', darkBlue: '#0000AA', darkPurple: '#AA00AA',
  title: '#404040', panel: '#C6C6C6', panelLight: '#FFFFFF', panelDark: '#555555',
  slotDark: '#373737', slotFill: '#8B8B8B', xp: '#80FF20',
  tipFill: '#100010', tipTop: '#5000FF', tipBottom: '#28007F',
  field: '#000000', fieldEdge: '#A0A0A0', fieldText: '#E0E0E0', disabledText: '#A0A0A0',
  toastLine1: '#FFFF00', challenge: '#FF88FF',
}
export const RARITY = { common: C.white, uncommon: C.yellow, rare: C.aqua, epic: C.lightPurple, legendary: C.gold }

/** The game's shadow colour: each channel at one quarter. */
export function shadowOf(hex) {
  const n = parseInt(hex.slice(1, 7), 16)
  const q = (n & 0xFCFCFC) >> 2
  return '#' + q.toString(16).padStart(6, '0').toUpperCase()
}
/** (mix is pure and asked for the same few colours thousands of times a picture, our own tiles' every run at
 *  every brightness: each answer is kept; the store is emptied if it ever grows large) */
const MIXED = new Map()
export function mix(hex, k) { // k<1 darker, k>1 lighter
  const key = hex + '|' + k
  let v = MIXED.get(key)
  if (v !== undefined) return v
  const n = parseInt(hex.slice(1, 7), 16)
  const f = (v) => Math.max(0, Math.min(255, Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k)))
  v = '#' + [n >> 16, (n >> 8) & 255, n & 255].map(f).map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()
  if (MIXED.size > 20_000) MIXED.clear()
  MIXED.set(key, v)
  return v
}
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// ---------- seeded noise ----------
export function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
export function hashStr(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) } return h >>> 0 }

// ---------- Defs: each sprite and glyph once, placed with <use> ----------
export class Defs {
  constructor(prefix = 'k') { this.p = prefix; this.items = new Map(); this.css = []; this.texts = []; this.alts = new Map(); this.paint = null }
  id(name) { return this.p + '-' + name }
  /** Register once; make(id) returns the element string. Returns '#id'. */
  add(name, make) { const id = this.id(name); if (!this.items.has(id)) this.items.set(id, make(id)); return '#' + id }
  /** the painter's drawing of a pack sprite's def (texPaint), used in its place when markPaint finds every use of
   *  it drawn whole pixels big (the same pixels there; smaller, Chrome blends sub-pixel strokes in their drawing order). */
  alt(name, make) { const id = this.id(name); if (!this.alts.has(id)) this.alts.set(id, make); return '#' + id }
  has(name) { return this.items.has(this.id(name)) }
  style(s) { this.css.push(s) }
  toString() {
    const items = [...this.items].map(([id, s]) => (this.paint && this.paint.has(id) ? this.alts.get(id)(id) : s))
    return '<defs>' + items.join('') + '</defs>' + (this.css.length ? '<style>' + tidyCss(this.css.join('')) + '</style>' : '')
  }
}
// ---------- where the painter's drawing gives the same pixels ----------
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]]
const ID6 = [1, 0, 0, 1, 0, 0]
const ATTR_RE = new Map()
const attrOf = (tag, a) => { let re = ATTR_RE.get(a); if (!re) ATTR_RE.set(a, (re = new RegExp(`\\s${a}="([^"]*)"`))); const m = re.exec(tag); return m ? m[1] : null }
/** An SVG transform list as a matrix [a b c d e f]. */
export function parseTransform(t) {
  let m = ID6
  for (const f of String(t || '').matchAll(/(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g)) {
    const v = (f[2].match(/-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/gi) || []).map(Number)
    let n = ID6
    if (f[1] === 'matrix' && v.length === 6) n = v
    else if (f[1] === 'translate') n = [1, 0, 0, 1, v[0] || 0, v[1] || 0]
    else if (f[1] === 'scale') n = [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0]
    else if (f[1] === 'rotate') { const r = ((v[0] || 0) * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), x = v[1] || 0, y = v[2] || 0; n = mul(mul([1, 0, 0, 1, x, y], [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -x, -y]) }
    else if (f[1] === 'skewX') n = [1, 0, Math.tan(((v[0] || 0) * Math.PI) / 180), 1, 0, 0]
    else if (f[1] === 'skewY') n = [1, Math.tan(((v[0] || 0) * Math.PI) / 180), 0, 1, 0, 0]
    m = mul(m, n)
  }
  return m
}
/** which of a picture's pack-sprite defs may be drawn the painter's way (Defs.alt). A def qualifies when every
 *  place it is drawn (through <use>, a pattern fill, or another def that is) has a plain, upright scale of at least one
 *  CSS pixel a texel (root: CSS px a unit of the picture), and nothing over it moves by a CSS turn or scale (an
 *  animation or rule with rotate, scale, matrix or skew). There each texel is a whole filled square and the last colour
 *  drawn on it is its own, so the pixels are those of the classic drawing; anywhere else Chrome draws thin strokes as
 *  blended hairlines in their order, so the classic drawing stays. Sets d.paint. */
export function markPaint(d, body, root = 2) {
  if (!d.alts.size) { d.paint = null; return d.paint }
  const css = d.css.join('')
  const moves = /(scale|rotate|matrix|skew)/
  const kfBad = new Set()
  for (const k of css.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) if (moves.test(k[2])) kfBad.add(k[1])
  const badRe = kfBad.size ? new RegExp(`(^|[\\s:,])(${[...kfBad].map((n) => n.replace(/[-]/g, '\\-')).join('|')})(?![\\w-])`) : null
  const refsBad = (s) => !!badRe && badRe.test(s)
  const clsBad = new Set()
  for (const r of css.replace(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!((/transform\s*:/.test(r[2]) && moves.test(r[2])) || refsBad(r[2]))) continue
    for (const c of r[1].matchAll(/\.([\w-]+)/g)) clsBad.add(c[1])
  }
  const badTag = (tag) => {
    const c = attrOf(tag, 'class'), st = attrOf(tag, 'style')
    if (c && c.split(/\s+/).some((x) => clsBad.has(x))) return true
    return !!st && ((/transform\s*:/.test(st) && moves.test(st)) || refsBad(st))
  }
  // each drawing (the body, each def) walked once: the uses it makes, at their matrices there
  const walk = (src) => {
    const uses = [], stack = [{ m: ID6, bad: false }]
    for (const t of src.matchAll(/<(\/?)([a-zA-Z]+)((?:[^>"]|"[^"]*")*?)(\/?)>/g)) {
      if (t[1]) { if (stack.length > 1) stack.pop(); continue }
      // (a closed element that is no <use> and names no def, as every rect and path, places nothing and holds
      // nothing: skipped before its transform is read, the same result in a fraction of the time)
      if (t[4] && t[2] !== 'use' && !t[0].includes('url(#')) continue
      const tag = t[0], el = t[2], top = stack[stack.length - 1]
      let m = parseTransform(attrOf(tag, el === 'pattern' ? 'patternTransform' : 'transform'))
      if (el === 'svg' || el === 'use') m = mul(m, [1, 0, 0, 1, Number(attrOf(tag, 'x')) || 0, Number(attrOf(tag, 'y')) || 0])
      if (el === 'svg' && attrOf(tag, 'viewBox')) {
        const vb = attrOf(tag, 'viewBox').trim().split(/[\s,]+/).map(Number), w = Number(attrOf(tag, 'width')), h = Number(attrOf(tag, 'height'))
        if (vb.length === 4 && w > 0 && h > 0 && vb[2] > 0 && vb[3] > 0) {
          let sx = w / vb[2], sy = h / vb[3]
          const par = attrOf(tag, 'preserveAspectRatio') || ''
          if (!/none/.test(par)) { const k = /slice/.test(par) ? Math.max(sx, sy) : Math.min(sx, sy); sx = sy = k }
          m = mul(m, [sx, 0, 0, sy, -vb[0] * sx, -vb[1] * sy])
        }
      }
      // (inside a nested <svg> viewport, a clip or a mask, each drawn colour is cut with a soft edge: their order shows;
      // an SVG filter's region is worked out from the drawing's box, which other runs change: the locator dot's tint)
      const cut = el === 'svg' || el === 'clipPath' || el === 'mask' || !!attrOf(tag, 'clip-path') || !!attrOf(tag, 'mask') || !!attrOf(tag, 'filter')
      const cur = { m: mul(top.m, m), bad: top.bad || cut || badTag(tag) }
      if (el === 'use') { const h = attrOf(tag, 'href'); if (h && h[0] === '#') uses.push([h.slice(1), cur.m, cur.bad]) }
      for (const a of ['fill', 'stroke']) { const f = attrOf(tag, a); const u = f && /^url\(#([^)]+)\)$/.exec(f); if (u) uses.push([u[1], cur.m, cur.bad]) }
      // (a mask or clip drawn from a def: its drawing is at this element's place too)
      for (const a of ['mask', 'clip-path']) { const f = attrOf(tag, a); const u = f && /^url\(#([^)]+)\)$/.exec(f); if (u) uses.push([u[1], cur.m, cur.bad]) }
      if (!t[4] && el !== 'use') stack.push(cur)
    }
    return uses
  }
  // (a def that places nothing, as every sprite's own runs, has nothing to walk)
  const local = new Map([...d.items].map(([id, s]) => [id, s.includes('<use') || s.includes('url(#') ? walk(s) : []]))
  const at = new Map() // id -> its places: [matrix, moves]
  const place = (id, m, bad, depth = 0) => {
    if (!at.has(id)) at.set(id, [])
    at.get(id).push([m, bad])
    if (depth < 12) for (const [u, lm, lb] of local.get(id) || []) place(u, mul(m, lm), bad || lb, depth + 1)
  }
  for (const [id, m, bad] of walk(body)) place(id, mul([root, 0, 0, root, 0, 0], m), bad)
  // upright: a texel a pixel or more (at exactly one, Chrome's one-pixel hairlines fall on the same pixels); turned by a
  // quarter or mirrored: more than one (whole filled squares; at exactly one the hairlines' ends could fall otherwise)
  const z = (v) => Math.abs(v) < 1e-9
  const ok = ([m, bad]) => !bad && ((z(m[1]) && z(m[2]) && m[0] >= 1 - 1e-9 && m[3] >= 1 - 1e-9) ||
    (z(m[1]) && z(m[2]) && Math.abs(m[0]) > 1 + 1e-9 && Math.abs(m[3]) > 1 + 1e-9) || (z(m[0]) && z(m[3]) && Math.abs(m[1]) > 1 + 1e-9 && Math.abs(m[2]) > 1 + 1e-9))
  // (a def's own drawing sits under its own transform too: an item icon rendered at 32 px is scaled to half)
  const self = (id) => { const t = /^<(\w+)([^>]*)>/.exec(d.items.get(id) || ''); return t ? parseTransform(attrOf(t[0], t[1] === 'pattern' ? 'patternTransform' : 'transform')) : ID6 }
  d.paint = new Set([...d.alts.keys()].filter((id) => d.items.has(id) && (at.get(id) || []).every(([m, bad]) => ok([mul(m, self(id)), bad]))))
  return d.paint
}
// ---------- the same picture in fewer characters ----------
/** A number in CSS or an attribute written short, the same value: no trailing zeros ("5.000" -> "5", "77.660" -> "77.66"),
 *  no leading zero (".5", "-.25"). Only whole number tokens (never a part of a name: "hbbd-k1hb4" stays). */
export function tidyNums(s) {
  return s.replace(/(?<![\w.#-])(-?)(\d*)\.(\d+)(?![\d.])/g, (m, sign, a, b) => {
    const f = b.replace(/0+$/, ''), i = a.replace(/^0+/, '')
    return !i && !f ? '0' : sign + i + (f ? '.' + f : '')
  })
}
/** A drawing's numbers written short (tidyNums) in its style, transform and opacity attributes; translate(x 0) as
 *  translate(x). Text, names and links are not touched. */
export function tidyAttrs(s) {
  return s.replace(/ (style|transform|opacity|fill-opacity|stroke-opacity)="([^"]*)"/g, (m, a, v) => {
    let t = tidyNums(v)
    if (a === 'transform') t = t.replace(/translate\(([^ ,()]+)[ ,]0\)/g, 'translate($1)')
    else if (a === 'style') t = t.replace(/translate\(([^,()]+),0(?:px)?\)/g, 'translate($1)').replace(/rotate\(0deg\)/g, 'rotate(0)')
    return ` ${a}="${t}"`
  })
}
/** a drawing's body written short, the same picture: tidyAttrs; a group that only places one <use> (its transform,
 *  maybe a class) is that <use> with them (a use's own transform comes before its x and y, as the group's did); a group
 *  with no attribute at all is its content; x="0" and y="0" on a rect or a use (their default) are left out. (Rectangles
 *  are never joined into one path: Chrome rounds a rectangle's edges its own way, a path's to 1/64 px first, and a
 *  pixel whose centre lies that close to an edge could go either way.) */
export function tidyBody(s) {
  const t = tidyAttrs(s).replace(/<g( transform="[^"]*")( class="[^"]*")?>(<use href="[^"]*"(?: x="[^"]*")?(?: y="[^"]*")?)\/><\/g>/g, '$3$1$2/>')
    .replace(/(<(?:rect|use)\b[^>]*?) [xy]="0"(?=[ />])/g, '$1').replace(/(<(?:rect|use)\b[^>]*?) [xy]="0"(?=[ />])/g, '$1')
  // bare groups: dropped with their closing tags (a stack of the open groups)
  let out = '', i = 0
  const open = []
  for (const m of t.matchAll(/<g>|<g\s[^>]*>|<\/g>/g)) {
    out += t.slice(i, m.index); i = m.index + m[0].length
    if (m[0] === '<g>') { open.push(true); continue }
    if (m[0] === '</g>') { if (!open.pop()) out += m[0]; continue }
    if (!m[0].endsWith('/>')) open.push(false)
    out += m[0]
  }
  return out + t.slice(i)
}
/** the world's easing (the game's sine swing, cubic-bezier(.37,0,.63,1)), written once as a custom property and
 *  named where it is used: var is replaced by its value before the animation runs, so it is the same easing. */
export const SINE_VAR = '--hbe'
export function tidyEasing(src) {
  if (!src.includes('cubic-bezier(.37,0,.63,1)')) return src
  const t = src.replace(/cubic-bezier\(\.37,0,\.63,1\)/g, `var(${SINE_VAR})`)
  return t.replace(/<style>/, `<style>svg{${SINE_VAR}:cubic-bezier(.37,0,.63,1)}`)
}
/** A stylesheet written short, the same rules: tidyNums; translate(x,0) as translate(x), rotate(0deg) as rotate(0); and
 *  each @keyframes' stops with the same declarations written once with their offsets listed ("0%,10.6%{...}": the
 *  offsets are kept, so the animation is the same). */
export function tidyCss(css) {
  let t = tidyNums(css).replace(/translate\(([^,()]+),0(?:px)?\)/g, 'translate($1)').replace(/rotate\(0deg\)/g, 'rotate(0)')
  t = t.replace(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g, (m, name, body) => {
    const by = new Map()
    for (const q of body.matchAll(/([^{}]+)\{([^{}]*)\}/g)) { const k = q[2], was = by.get(k); by.set(k, was ? was + ',' + q[1] : q[1]) }
    return `@keyframes ${name}{${[...by].map(([k, sel]) => `${sel}{${k}}`).join('')}}`
  })
  return t
}
// ---------- THE TEXTURE SEAM: Textures = Mine (our drawings) or Game (a pack imported on the user's PC) ----------
// The kit never holds a game pixel. useTextures(pack) hands it a pack loaded at run time (from the user's own
// local folder); every sprite, tile, nine-slice piece and glyph then goes through tex(name): the pack's entry when
// present, our drawing otherwise. Names are the vocabulary of textures/names.mjs ('heart.full', 'item.book', 'tile.dirt', ...).
let PACK = null
/** The pack encoding (textures/pack.mjs ALPHA): one char a pixel, or two when a sprite has more than 91 colours. */
export const TEX_ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%&()*+,-/:;<=>?@[]^_{|}~\'`'
const TAI = new Map([...TEX_ALPHA].map((c, i) => [c, i]))
/** Switch the texture set. pack: a parsed pack (v1 or v2) or null for our own drawings. Returns which set is on. */
export function useTextures(pack) {
  PACK = pack && typeof pack.sprites === 'object' && (pack.v === 1 || pack.v === 2) ? pack : null
  return PACK ? 'game' : 'mine'
}
export const textureSet = () => (PACK ? 'game' : 'mine')
/** THE lookup: the pack's sprite for a name, or null (then the caller draws ours). While withoutPack draws a picture
 *  with our own drawings, the names it asks for are noted (the warm-up does those first) and null is given. */
export function tex(name) {
  if (COLD) { if (COLD.pack.sprites[name] && !HELD.has(name) && !MINE.has(name)) COLD.want.add(name); return null }
  return (PACK && !HELD.has(name) && !MINE.has(name) && PACK.sprites[name]) || null
}
/** fn drawn with our own drawings while the pack in use is not warmed yet (textures.ts
 *  warmTextures: the first picture after a start would otherwise work out every sprite it shows, seconds on a busy PC).
 *  The pack's names the picture asks for are added to `want`. Nothing else changes; the pack is back after fn. */
let COLD = null
export function withoutPack(fn, want = new Set()) {
  if (!PACK || COLD) return fn()
  const was = PACK
  COLD = { pack: PACK, want }; PACK = null
  try { return fn() } finally { PACK = was; COLD = null }
}
/** The person's own picks: names drawn as OUR drawing even while the Game set is on ('font' = our glyphs). */
let MINE = new Set()
export function useChoices(names) { MINE = new Set(names || []); return [...MINE] }
export const choices = () => [...MINE]
/** Run fn with some pack sprites held back (our drawing used for them): the band's budget ladder. */
let HELD = new Set()
export function withoutTex(names, fn) { const was = HELD; HELD = new Set([...was, ...names]); try { return fn() } finally { HELD = was } }
/** fn() with these names usable again while a withoutTex holds them back (the band's one tooltip shown by opts.tip keeps
 *  the game look while the hidden ones fall back to ours). The person's own picks (useChoices) still apply. */
export function keepTex(names, fn) { const was = HELD; HELD = new Set([...was].filter((n) => !names.includes(n))); try { return fn() } finally { HELD = was } }
const IXC = new WeakMap()
/** what a pack sprite gives (its crops, its drawing, whether it is mirrored) is worked out once per sprite
 *  and kept beside it; a picture drawn again uses it as it is. Memory only, dropped with the sprite. */
const MEMO = new WeakMap()
function memo(s, key, make) {
  let m = MEMO.get(s)
  if (!m) { m = new Map(); MEMO.set(s, m) }
  let v = m.get(key)
  if (v === undefined) { v = make(); m.set(key, v) }
  return v
}
/** A pack sprite as rows of palette indices (-1 = see-through). A damaged sprite can never hang or throw here: a
 *  character outside TEX_ALPHA, an index past the palette or a row that is not a string reads as see-through. */
export function texIndices(s) {
  let g = IXC.get(s)
  if (!g) {
    const c = s.cpp === 2 ? 2 : 1, N = TEX_ALPHA.length, P = Array.isArray(s.pal) ? s.pal.length : 0
    const tok = (r, i) => { if (r[i] === '.') return -1; const a = TAI.get(r[i]), b = c === 1 ? 0 : TAI.get(r[i + 1]); if (a === undefined || b === undefined) return -1; const v = c === 1 ? a : a * N + b; return v < P ? v : -1 }
    g = (Array.isArray(s.rows) ? s.rows : []).map((r) => { const o = []; if (typeof r === 'string') for (let i = 0; i < r.length; i += c) o.push(tok(r, i)); return o })
    IXC.set(s, g)
  }
  return g
}
const palFill = (c) => { const a = c.length > 7 ? parseInt(c.slice(7, 9), 16) : 255; return a === 255 ? `fill="${c.slice(0, 7)}"` : `fill="${c.slice(0, 7)}" fill-opacity="${pnum(a / 255)}"` }
const palStroke = (c) => { const a = c.length > 7 ? parseInt(c.slice(7, 9), 16) : 255; return a === 255 ? `stroke="${c.slice(0, 7)}"` : `stroke="${c.slice(0, 7)}" stroke-opacity="${pnum(a / 255)}"` }
/** Pack sprite -> one <path> per colour, each horizontal run a 1px stroke ("M x y.5 h n"): the same pixels as filled
 *  rectangles in about half the characters, which keeps the band under its budget with the game's noisy sprites. */
/** a path's numbers short, the same values: no leading zero, no space before a minus ("m2-15v1", "M.5 1"). */
const pnum = (v) => { const t = String(+v.toFixed(3)); return t.startsWith('0.') ? t.slice(1) : t.startsWith('-0.') ? '-' + t.slice(2) : t }
const ppair = (a, b) => { const p = pnum(a), q = pnum(b); return q[0] === '-' ? p + q : p + ' ' + q }
export function texPaths(s, ox = 0, oy = 0) {
  // per colour, horizontal runs or vertical runs, whichever is shorter (a sprite shaded by columns reads far smaller down)
  // an index that is not a colour (c == null or < 0) is see-through, so a damaged sprite can never loop here
  // (after a colour's first run each run is a relative move from where the last one ended, "m dx dy h n":
  // the same pixels in about a quarter fewer characters, for every pack sprite in every picture)
  // (the same runs in the same order, their numbers written short: ppair. Horizontal or vertical is still chosen
  // by the length the runs had written the old way, so every sprite keeps its very runs: drawn smaller than a pixel a
  // texel, Chrome blends the runs, and other runs would blend otherwise)
  const g = texDrawIndices(s), pal = Array.isArray(s.pal) ? s.pal : [], d = pal.map(() => ''), v = pal.map(() => '')
  const dl = pal.map(() => 0), vl = pal.map(() => 0), pen = pal.map(() => null), pv = pal.map(() => null)
  const run = (out, len, at, c, x, y, n, dir) => { const p = at[c]; out[c] += (p ? 'm' + ppair(x - p[0], y - p[1]) : 'M' + ppair(x, y)) + dir + n; len[c] += (p ? `m${+(x - p[0]).toFixed(3)} ${+(y - p[1]).toFixed(3)}` : `M${x} ${y}`).length + 1 + String(n).length; at[c] = dir === 'h' ? [x + n, y] : [x, y + n] }
  g.forEach((row, y) => { let x = 0; while (x < row.length) { const c = row[x]; if (c == null || c < 0) { x++; continue } let n = 1; while (x + n < row.length && row[x + n] === c) n++; run(d, dl, pen, c, ox + x, oy + y + 0.5, n, 'h'); x += n } })
  const H = g.length, Wd = H ? Math.max(...g.map((r) => r.length)) : 0
  for (let x = 0; x < Wd; x++) { let y = 0; while (y < H) { const c = g[y][x]; if (c == null || c < 0) { y++; continue } let n = 1; while (y + n < H && g[y + n][x] === c) n++; run(v, vl, pv, c, ox + x + 0.5, oy + y, n, 'v'); y += n } }
  return d.map((p, i) => { const q = vl[i] < dl[i] ? v[i] : p; return q ? `<path ${palStroke(s.pal[i])} d="${q}"/>` : '' }).join('')
}
/** a pack sprite the painter's way. The colours are drawn most-used first, and a colour's run may pass
 *  over pixels that an opaque colour drawn after it paints again, so its runs join up. A see-through colour is never
 *  drawn over, and nothing is drawn over a see-through pixel. Where each texel is at least a whole pixel this is the
 *  classic drawing's picture (the last colour on each texel is its own) in fewer characters; smaller, Chrome blends
 *  thin strokes in their order, so it is used only where markPaint allows it. */
export function texPaint(s, ox = 0, oy = 0) {
  const g = texDrawIndices(s), pal = Array.isArray(s.pal) ? s.pal : [], P = pal.length
  const H = g.length, Wd = H ? Math.max(...g.map((r) => r.length)) : 0
  const at = (x, y) => { const c = g[y][x]; return c == null || c < 0 || c >= P ? -1 : c }
  // each colour's count and box; the drawing order (most used first) and which colours are opaque
  const cnt = new Array(P).fill(0), x0 = new Array(P).fill(Wd), y0 = new Array(P).fill(H), x1 = new Array(P).fill(-1), y1 = new Array(P).fill(-1)
  for (let y = 0; y < H; y++) for (let x = 0; x < Wd; x++) { const c = at(x, y); if (c < 0) continue; cnt[c]++; if (x < x0[c]) x0[c] = x; if (x > x1[c]) x1[c] = x; if (y < y0[c]) y0[c] = y; if (y > y1[c]) y1[c] = y }
  const order = cnt.map((_, i) => i).filter((i) => cnt[i] > 0).sort((a, b) => cnt[b] - cnt[a] || a - b)
  const rank = new Array(P).fill(-1); order.forEach((c, i) => { rank[c] = i })
  const opaque = pal.map((c) => typeof c !== 'string' || c.length <= 7 || c.slice(7, 9).toLowerCase() === 'ff')
  const num = pnum, pair = ppair
  let out = ''
  for (let i = 0; i < order.length; i++) {
    const c = order[i]
    // 2: this colour's own pixel, 1: a pixel an opaque colour drawn later paints again, 0: neither
    const kind = (x, y) => { const v = at(x, y); return v === c ? 2 : v >= 0 && rank[v] > i && opaque[v] ? 1 : 0 }
    const runs = (dir) => {
      let d = '', pen = null
      const put = (x, y, n) => { d += pen ? 'm' + pair(x - pen[0], y - pen[1]) + dir + n : 'M' + pair(x, y) + dir + n; pen = dir === 'h' ? [x + n, y] : [x, y + n] }
      if (dir === 'h') for (let y = y0[c]; y <= y1[c]; y++) { let x = x0[c]; while (x <= x1[c]) { if (kind(x, y) !== 2) { x++; continue } let e = x, k = x + 1; for (let q; k <= x1[c] && (q = kind(k, y)); k++) if (q === 2) e = k; put(ox + x, oy + y + 0.5, e - x + 1); x = k } }
      else for (let x = x0[c]; x <= x1[c]; x++) { let y = y0[c]; while (y <= y1[c]) { if (kind(x, y) !== 2) { y++; continue } let e = y, k = y + 1; for (let q; k <= y1[c] && (q = kind(x, k)); k++) if (q === 2) e = k; put(ox + x + 0.5, oy + y, e - y + 1); y = k } }
      return d
    }
    // (runs only: a <rect>, or one stroke as wide as a rectangle, is rasterized otherwise than the 1-texel runs at a
    // scale that is not whole, a pixel off at its edges: measured)
    const h = runs('h'), v = runs('v')
    out += `<path ${palStroke(pal[c])} d="${v.length < h.length ? v : h}"/>`
  }
  return out
}
/** Indices for drawing: palette colours within 3/255 per channel (alpha too) of a more-used colour are drawn as that
 *  colour. Invisible on screen, and it cuts the game's noisy gradients (the XP bar: 188 colours -> 56) to a third of
 *  the characters, so the band keeps the game's pieces instead of holding them back. The pack itself stays lossless. */
const DXC = new WeakMap()
export const TEX_MERGE = 3
export function texDrawIndices(s) {
  let g = DXC.get(s)
  if (g) return g
  const ix = texIndices(s), cnt = (Array.isArray(s.pal) ? s.pal : []).map(() => 0)
  for (const row of ix) for (const v of row) if (v >= 0) cnt[v]++
  // (each colour's channels read once: a palette of 200 colours compared each with each was most of a first picture)
  const ch = (c) => [1, 3, 5, 7].map((i) => (c.length > i ? parseInt(c.slice(i, i + 2), 16) : 255))
  const chs = (Array.isArray(s.pal) ? s.pal : []).map(ch)
  const near = (a, b) => Math.abs(a[0] - b[0]) <= TEX_MERGE && Math.abs(a[1] - b[1]) <= TEX_MERGE && Math.abs(a[2] - b[2]) <= TEX_MERGE && Math.abs(a[3] - b[3]) <= TEX_MERGE
  const keep = [], map = []
  for (const i of cnt.map((_, i) => i).sort((a, b) => cnt[b] - cnt[a] || a - b)) {
    const a = chs[i], k = keep.find((j) => near(chs[j], a))
    map[i] = k == null ? (keep.push(i), i) : k
  }
  g = ix.map((row) => row.map((v) => (v < 0 ? -1 : map[v])))
  DXC.set(s, g)
  return g
}
/** True when a sprite is the same mirrored left-right and top-bottom (the sun): drawn as one quarter, used four times. */
function mirror4(s) { return memo(s, 'm4', () => mirror4Of(s)) }
function mirror4Of(s) {
  if (s.w % 2 || s.h % 2 || s.w < 8) return false
  const g = texIndices(s)
  if (g.length !== s.h || g.some((r) => r.length !== s.w)) return false
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (g[y][x] !== g[y][s.w - 1 - x] || g[y][x] !== g[s.h - 1 - y][x]) return false
  return true
}
/** A sub-rectangle of a pack sprite (lossless); the same crop of the same sprite is the same object each time, so what
 *  is worked out for it (indices, its drawing) is kept too. */
export function texCrop(s, x, y, w, h) { return memo(s, `c${x},${y},${w},${h}`, () => { const c = s.cpp || 1; return { w, h, pal: s.pal, cpp: c, rows: s.rows.slice(y, y + h).map((r) => r.slice(x * c, (x + w) * c)) } }) }
/** A pack sprite as a colour grid (null = see-through), for textures used as tiles. */
export function texColours(s) { return texIndices(s).map((row) => row.map((v) => (v < 0 ? null : s.pal[v].slice(7, 9) === 'ff' ? s.pal[v].slice(0, 7) : s.pal[v]))) }
/** A pack sprite defined once; returns its href. key lets a derived piece (a crop) have its own id. */
export function texDef(defs, name, s = tex(name), key = name) {
  if (!s) return null
  // the quarter trick saves path characters; an image is one element either way, so it draws the sprite whole
  // (each with its painter's drawing beside it, Defs.alt, used where markPaint allows)
  if (!IMG && mirror4(s)) {
    const w = s.w / 2, h = s.h / 2, qs = texCrop(s, 0, 0, w, h)
    defs.alt('x-' + key + '-q', (id) => `<g id="${id}">${texDrawPaint(qs)}</g>`)
    const q = defs.add('x-' + key + '-q', (id) => `<g id="${id}">${texDraw(qs)}</g>`)
    return defs.add('x-' + key, (id) => `<g id="${id}"><use href="${q}"/><use href="${q}" transform="matrix(-1 0 0 1 ${s.w} 0)"/><use href="${q}" transform="matrix(1 0 0 -1 0 ${s.h})"/><use href="${q}" transform="matrix(-1 0 0 -1 ${s.w} ${s.h})"/></g>`)
  }
  if (!IMG) defs.alt('x-' + key, (id) => `<g id="${id}">${texDrawPaint(s)}</g>`)
  return defs.add('x-' + key, (id) => `<g id="${id}">${texDraw(s)}</g>`)
}
// ---------- THE IMAGE PATH: pack sprites as <image>s (once /hb probe showed a data URI shows inside a picture) ----------
// useImages(encode) hands the kit a PNG encoder (hooks/sites/png.ts pngDataUri: (w, h, rgba) -> a data URI); every
// pack sprite is then drawn as one pixelated <image> built at run time from the pack's own rows, and null goes back to
// paths. The data URI lives in memory only. texDraw is the one switch every pack sprite goes through.
let IMG = null
const IMGC = new WeakMap()
/** Draw pack sprites as images (encode: (w, h, rgba) -> a data URI) or, with null, as paths. Returns whether images are on. */
export function useImages(encode) { IMG = typeof encode === 'function' ? encode : null; return !!IMG }
export const imagesOn = () => !!IMG
// ---------- THE LIGHT RULES: /hb probe's Mode question (2) said the picture's own prefers-color-scheme follows
// the app's mode. Only then may a picture carry a light-mode rule (theme.js LIGHT_LOOK); the mod is never told the mode.
let LIGHT = false
/** The picture may follow the app's light mode (sites/probe.ts sets it from the Mode answer). Returns it. */
export function useLightRules(on) { LIGHT = on === true; return LIGHT }
export const lightRules = () => LIGHT
const rgbaOf = (c) => { const n = parseInt(c.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255, c.length > 7 ? parseInt(c.slice(7, 9), 16) : 255] }
/** A pack sprite's pixels as drawn (texDrawIndices: the same merged colours the paths draw), as RGBA bytes. */
export function texRgba(s) {
  const g = texDrawIndices(s), H = g.length, Wd = H ? g[0].length : 0, out = new Uint8Array(Wd * H * 4), pal = s.pal.map(rgbaOf)
  g.forEach((row, y) => row.forEach((v, x) => { if (v >= 0) out.set(pal[v], (y * Wd + x) * 4) }))
  return out
}
/** A pack sprite as one pixelated <image> at (ox, oy); its PNG is built once per sprite and encoder. */
export function texImage(s, ox = 0, oy = 0) {
  const g = texDrawIndices(s), H = g.length, Wd = H ? g[0].length : 0
  let c = IMGC.get(s)
  if (!c || c.enc !== IMG) { c = { enc: IMG, uri: IMG(Wd, H, texRgba(s)) }; IMGC.set(s, c) }
  return `<image${ox ? ` x="${ox}"` : ''}${oy ? ` y="${oy}"` : ''} width="${Wd}" height="${H}" href="${c.uri}" style="image-rendering:pixelated"/>`
}
/** THE switch: one pack sprite drawn as 1 px stroke runs (texPaths) or, with images on, as one <image>. At its own
 *  place (0, 0), as <defs> draw every sprite, the drawing is kept with the sprite (worked out once, not at
 *  every picture). */
export function texDraw(s, ox = 0, oy = 0) {
  if (ox || oy) return IMG ? texImage(s, ox, oy) : texPaths(s, ox, oy)
  return IMG ? memo(s, 'img', () => new Map()).get(IMG) ?? setDrawn(s, IMG, texImage(s)) : memo(s, 'paths', () => texPaths(s))
}
function setDrawn(s, enc, v) { memo(s, 'img', () => new Map()).set(enc, v); return v }
/** the painter's drawing of a pack sprite at its own place (texPaint), kept with the sprite; with images on, the
 *  image (one element either way). */
export function texDrawPaint(s) { return IMG ? texDraw(s) : memo(s, 'paint', () => texPaint(s)) }
/** works out now what drawing a pack sprite needs (its indices, its merged colours, its drawing as <defs>
 *  draw it), so a picture drawn later only places it. textures.ts warms the pack this way, a slice at a time.
 *  (both drawings, the classic and the painter's) */
export function warmSprite(s) {
  if (!s || typeof s !== 'object') return
  texDrawIndices(s)
  const q = !IMG && mirror4(s) ? texCrop(s, 0, 0, s.w / 2, s.h / 2) : s
  texDraw(q); texDrawPaint(q)
}
// ---------- an animated pack sprite, the game's way ----------
// The game animates some textures (a .mcmeta's animation: the command block's faces, 4 frames of 10 ticks, blended).
// The importer keeps an item's other frames (sprite.anim: { frametime in ticks, interpolate, frames: [{ pal, rows,
// cpp? }] }, frame 0 being the sprite). Drawn as frame 0 with each later frame over it: blended, frame i fades in over
// frame i-1 during frame i-1's own time, as the game mixes a frame toward the next tick by tick
// (SpriteContents.InterpolationData [likely]), and a last copy of frame 0 fades in over the last frame, so the loop
// closes on frame 0; not blended, each frame shows at its own start. Only while a clock is given (useClock: the time
// the picture is drawn for, and whether things may move): the loop is then locked to it (a negative delay), so a
// picture drawn again carries on where the last was. No clock, Motion Still or a damaged frame: frame 0 alone.
let CLOCK = null
/** The time pictures are drawn for (ms) and whether they may move (Motion is not Still); null: none (frame 0 only).
 *  anyway (When Windows animations are off: Move anyway): no rule for the system's reduced motion. */
export function useClock(now, live = true, anyway = false) { CLOCK = Number.isFinite(now) ? { now, live: live !== false, ...(anyway === true ? { anyway: true } : {}) } : null; return CLOCK }
/** fn() with this clock, the one before it after. */
export function withClock(now, live, fn, anyway = false) { const was = CLOCK; useClock(now, live, anyway); try { return fn() } finally { CLOCK = was } }
/** A sprite's later frames as sprites (each the sprite's size; null when any is damaged), kept with the sprite. */
export function animFrames(s) {
  return memo(s, 'anim', () => {
    const a = s && s.anim
    if (!a || !Array.isArray(a.frames) || !a.frames.length || !(a.frametime > 0)) return null
    const fr = a.frames.map((f) => (f && Array.isArray(f.rows) && f.rows.length === s.h && Array.isArray(f.pal) ? { w: s.w, h: s.h, pal: f.pal, rows: f.rows, ...(f.cpp === 2 ? { cpp: 2 } : {}) } : null))
    return fr.every(Boolean) ? fr : null
  })
}
/** The frames drawn over frame 0, each a group with its own fade (see above); '' when it does not move. */
function animOver(defs, s, f0) {
  const fr = CLOCK && CLOCK.live ? animFrames(s) : null
  if (!fr) return ''
  const n = fr.length + 1, blend = s.anim.interpolate === true, T = (n * s.anim.frametime) / 20, P = defs.p
  const pc = (v) => +(v * 100).toFixed(3) + '%'
  const delay = -(((CLOCK.now / 1000) % T + T) % T)
  // over frame 0: frames 1..n-1, then (blended) frame 0 again, fading in over the frame before it
  const over = blend ? [...fr, null] : fr
  let out = ''
  const style = (css) => { if (!defs.css.includes(css)) defs.style(css) }
  over.forEach((f, j) => {
    const i = j + 1, name = `${P}-af${n}${blend ? 'b' : 's'}${i}`
    const kf = blend ? `${i > 1 ? `0%,${pc((i - 1) / n)}` : '0%'}{opacity:0}${i < n ? `${pc(i / n)},` : ''}100%{opacity:1}` : `0%,${pc(i / n - 0.00001)}{opacity:0}${pc(i / n)},100%{opacity:1}`
    style(`@keyframes ${name}{${kf}}.${name}{opacity:0;animation:${name} ${+T.toFixed(3)}s linear infinite both}`)
    out += `<g class="${name}" style="animation-delay:${delay.toFixed(2)}s">${f ? texDraw(f) : `<use href="${f0}"/>`}</g>`
  })
  if (!CLOCK.anyway) style(`@media (prefers-reduced-motion:reduce){[class^="${P}-af"]{animation:none!important}}`)
  return out
}
/** Sprite by name: the pack's when present, else mine() (our drawing, returns an href). */
export function sprite(defs, name, mine) { const s = tex(name); return s ? texDef(defs, name, s) : mine ? mine() : null }
/** Place part of a defined sprite: the source rectangle sx,sy,sw,sh drawn into x,y,w,h (stretched when sizes differ). */
export function piece(href, x, y, w, h, sx, sy, sw = w, sh = h) {
  if (w <= 0 || h <= 0 || sw <= 0 || sh <= 0) return ''
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${sx} ${sy} ${sw} ${sh}" preserveAspectRatio="none"><use href="${href}"/></svg>`
}
/** Segments along one axis of a nine-slice: [dest, len, src, srcLen]. */
function nineSegs(size, lo, hi, srcN, stretch) {
  lo = Math.min(lo, size >> 1); hi = Math.min(hi, size - lo)
  const inner = srcN - lo - hi, span = size - lo - hi, out = [[0, lo, 0, lo]]
  if (span > 0 && inner > 0) {
    if (stretch || inner === 1) out.push([lo, span, lo, inner])
    else for (let k = 0; k * inner < span; k++) out.push([lo + k * inner, Math.min(inner, span - k * inner), lo, Math.min(inner, span - k * inner)])
  }
  out.push([size - hi, hi, srcN - hi, hi])
  return out.filter((s) => s[1] > 0)
}
/** A pack sprite drawn at w x h the game's way (nine-slice: corners kept, edges and centre tiled or stretched;
 *  no nine data: tiled). Each piece is the one <defs> sprite seen through a small viewport. '' when the pack lacks it. */
export function nine(defs, name, x, y, w, h, o = {}) {
  const s = o.sprite || tex(name)
  if (!s) return ''
  const href = texDef(defs, name, s, o.key || name)
  if (w === s.w && h === s.h && !o.noCentre) return use(href, x, y)
  const b = s.nine ? s.nine.border : { l: 0, t: 0, r: 0, b: 0 }, st = s.nine ? !!s.nine.stretch : false
  const cols = s.nine ? nineSegs(w, b.l, b.r, s.w, st) : tileSegs(w, s.w), rows = s.nine ? nineSegs(h, b.t, b.b, s.h, st) : tileSegs(h, s.h)
  let out = ''
  rows.forEach(([dy, dh, sy, sh], j) => cols.forEach(([dx, dw, sx, sw], i) => {
    if (o.noCentre && i > 0 && i < cols.length - 1 && j > 0 && j < rows.length - 1) return
    out += piece(href, x + dx, y + dy, dw, dh, sx, sy, sw, sh)
  }))
  return out
}
function tileSegs(size, srcN) { const o = []; for (let k = 0; k * srcN < size; k++) o.push([k * srcN, Math.min(srcN, size - k * srcN), 0, Math.min(srcN, size - k * srcN)]); return o }

export const use = (href, x = 0, y = 0, extra = '') => `<use href="${href}"${x ? ` x="${x}"` : ''}${y ? ` y="${y}"` : ''}${extra ? ' ' + extra : ''}/>`
export const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"${extra ? ' ' + extra : ''}/>`

/** Pixel map -> one <path> per colour, horizontal runs merged. rows: strings; pal: char -> colour ('.' or space = empty). */
export function pixels(rows, pal, ox = 0, oy = 0) {
  const by = new Map()
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]
      if (ch === '.' || ch === ' ' || !pal[ch]) { x++; continue }
      let n = 1; while (row[x + n] === ch) n++
      const col = pal[ch]
      by.set(col, (by.get(col) || '') + `M${ox + x} ${oy + y}h${n}v1h-${n}z`)
      x += n
    }
  })
  return [...by].map(([col, d]) => {
    const [c, a] = col.split('@')
    return `<path fill="${c}"${a ? ` fill-opacity="${a}"` : ''} d="${d}"/>`
  }).join('')
}
/** Grid helper: make a w x h char grid, then pixels(). */
export function grid(w, h, fill = '.') { return Array.from({ length: h }, () => Array(w).fill(fill)) }
export const gridRows = (g) => g.map((r) => r.join(''))
/** Add a dark outline around every filled cell (4-neighbours). */
export function outline(g, ch = 'o') {
  const h = g.length, w = g[0].length, out = g.map((r) => r.slice())
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (g[y][x] !== '.') continue
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const v = g[y + dy]?.[x + dx]; return v && v !== '.' })) out[y][x] = ch
  }
  return out
}

// ---------- font ----------
// Glyph cell 8 tall; capitals 7 tall (rows 0-6); descenders reach row 7. Advance = glyph width + 1.
// Our own letters, for people without a pack (with one, the pack's font is drawn): crossbars on the middle row, open
// corners. Shapes with only one way to draw them in 5 by 7 dots (I, L, T, O, a dot, a dash) are what they are anywhere.
const G = {
  A: ['..#..', '.#.#.', '#...#', '#...#', '#####', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['###..', '#..#.', '#...#', '#...#', '#...#', '#..#.', '###..'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  a: ['.....', '.....', '.####', '#...#', '#...#', '#..##', '.##.#'],
  b: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '####.'],
  c: ['.....', '.....', '.####', '#....', '#....', '#....', '.####'],
  d: ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####'],
  e: ['.....', '.....', '.###.', '#...#', '#####', '#....', '.###.'],
  f: ['..##', '.#..', '.#..', '####', '.#..', '.#..', '.#..'],
  g: ['.....', '.....', '.####', '#...#', '#...#', '.####', '....#', '.###.'],
  h: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#'],
  i: ['#', '.', '#', '#', '#', '#', '#'],
  j: ['...#.', '.....', '..##.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  k: ['#...', '#...', '#..#', '#..#', '###.', '#..#', '#..#'],
  l: ['#.', '#.', '#.', '#.', '#.', '#.', '##'],
  m: ['.....', '.....', '####.', '#.#.#', '#.#.#', '#.#.#', '#.#.#'],
  n: ['.....', '.....', '#.##.', '##..#', '#...#', '#...#', '#...#'],
  o: ['.....', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  p: ['.....', '.....', '####.', '#...#', '#...#', '####.', '#....', '#....'],
  q: ['.....', '.....', '.####', '#...#', '#...#', '.####', '....#', '....#'],
  r: ['.....', '.....', '#.###', '##...', '#....', '#....', '#....'],
  s: ['.....', '.....', '.###.', '#....', '.###.', '....#', '.###.'],
  t: ['.#.', '###', '.#.', '.#.', '.#.', '.#.', '.##'],
  u: ['.....', '.....', '#...#', '#...#', '#...#', '#..##', '.##.#'],
  v: ['.....', '.....', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  w: ['.....', '.....', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  x: ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  y: ['.....', '.....', '#...#', '#...#', '#...#', '.####', '....#', '.###.'],
  z: ['.....', '.....', '#####', '...#.', '..#..', '.#...', '#####'],
  0: ['.###.', '#...#', '#...#', '#.#.#', '#...#', '#...#', '.###.'],
  1: ['..#..', '.##..', '#.#..', '..#..', '..#..', '..#..', '#####'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '#....', '####.', '....#', '....#', '####.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '....#', '...#.', '..#..', '..#..', '..#..'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  '.': ['.', '.', '.', '.', '.', '.', '#'],
  ',': ['.', '.', '.', '.', '.', '.', '#', '#'],
  ':': ['.', '#', '.', '.', '.', '.', '#'],
  ';': ['.', '#', '.', '.', '.', '.', '#', '#'],
  '!': ['#', '#', '#', '#', '#', '.', '#'],
  '?': ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..'],
  "'": ['#', '#'],
  '"': ['#.#', '#.#'],
  '-': ['.....', '.....', '.....', '#####'],
  '_': ['.....', '.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..'],
  '=': ['.....', '.....', '#####', '.....', '.....', '#####'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '\\': ['#....', '#....', '.#...', '..#..', '...#.', '....#', '....#'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '.#.##', '#..##'],
  '$': ['..#..', '.####', '#.#..', '.###.', '..#.#', '####.', '..#..'],
  '#': ['.#.#.', '#####', '.#.#.', '.#.#.', '.#.#.', '#####', '.#.#.'],
  '~': ['......', '......', '.##..#', '#..##.'],
  '(': ['...#', '..#.', '.#..', '.#..', '.#..', '..#.', '...#'],
  ')': ['#...', '.#..', '..#.', '..#.', '..#.', '.#..', '#...'],
  '[': ['###', '#..', '#..', '#..', '#..', '#..', '###'],
  ']': ['###', '..#', '..#', '..#', '..#', '..#', '###'],
  '<': ['...#', '..#.', '.#..', '#...', '.#..', '..#.', '...#'],
  '>': ['#...', '.#..', '..#.', '...#', '..#.', '.#..', '#...'],
  '|': ['#', '#', '#', '#', '#', '#', '#', '#'],
  '*': ['.....', '.....', '#..#.', '.##..', '#..#.'],
  '^': ['..#..', '.#.#.', '#...#'],
  '@': ['.####.', '#....#', '#.##.#', '#.#.##', '#.####', '#.....', '.####.'],
  '&': ['..#..', '.#.#.', '..#..', '.##.#', '#..#.', '#..#.', '.##.#'],
  '·': ['.', '.', '.', '#'],
  // the pull request's marks, drawn in the font's style
  '✓': ['.....', '.....', '....#', '...#.', '#..#.', '.##..', '.#...'],
  '×': ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  '●': ['.....', '.....', '.###.', '#####', '#####', '#####', '.###.'],
  '±': ['..#..', '..#..', '#####', '..#..', '..#..', '.....', '#####'],
  '‼': ['#.#', '#.#', '#.#', '#.#', '#.#', '...', '#.#'],
  '◌': ['.....', '.....', '.#.#.', '#...#', '.....', '#...#', '.#.#.'],
}
const GLYPH = {}
for (const [ch, rows] of Object.entries(G)) GLYPH[ch] = { rows, w: rows[0].length }

/** A glyph: the pack's font when Textures = Game and it has the character, ours otherwise. */
const PGLYPH = new WeakMap()
function glyphOf(ch) {
  const f = PACK && !MINE.has('font') && !HELD.has('font') && PACK.font && PACK.font.glyphs
  const pg = f && f[ch]
  if (pg && pg.rows && pg.rows.length) { let g = PGLYPH.get(pg); if (!g) { g = { rows: pg.rows.map((r) => r.replace(/1/g, '#').replace(/0/g, '.')), w: pg.w, adv: pg.adv }; PGLYPH.set(pg, g) } return g }
  return GLYPH[ch] || (f && f['?'] && !GLYPH[ch] && glyphOf('?')) || GLYPH['?']
}
export function glyphAdvance(ch) { if (ch === ' ') return 4; const g = glyphOf(ch); return g.adv || g.w + 1 }
/** Width in GUI px, the game's way: sum of advances minus the last gap. */
export function textWidth(s, scale = 1) {
  let w = 0; for (const ch of String(s)) w += glyphAdvance(ch)
  return Math.max(0, w - 1) * scale
}
function glyphDef(defs, ch) {
  const code = ch.codePointAt(0)
  return defs.add((PACK && PACK.font && PACK.font.glyphs[ch] ? 'G' : 'g') + code, (id) => {
    const g = glyphOf(ch)
    let d = ''
    g.rows.forEach((row, y) => { let x = 0; while (x < row.length) { if (row[x] !== '#') { x++; continue } let n = 1; while (row[x + n] === '#') n++; d += `M${x} ${y}h${n}v1h-${n}z`; x += n } })
    return `<path id="${id}" d="${d}"/>`
  })
}
/** a glyph's rows ('#' where a pixel is on) and its advance, the pack's or ours, for a place that takes no picture
 *  (sites/title.tsx). */
export function glyphRows(ch) { const g = glyphOf(ch); return { rows: g.rows, adv: glyphAdvance(ch) } }
/** one glyph's own drawing (its id as '#...'), for figures that are not a line of text (look/newyear.js). */
export function glyph(defs, ch) { return glyphDef(defs, ch) }
/** Draw text. opts: { color, shadow (default true), scale (1|2|4), defs, align ('left'|'center'|'right'), outline (colour, all four sides) } */
export function text(s, x, y, opts = {}) {
  const { color = C.white, shadow = true, scale = 1, defs, align = 'left', outline: ol = null, extra = '' } = opts
  if (!defs) throw Error('text() needs opts.defs')
  s = String(s)
  defs.texts.push(s)
  const w = textWidth(s, scale)
  if (align === 'center') x = x - Math.floor(w / 2)
  else if (align === 'right') x = x - w
  let glyphs = '', cx = 0
  for (const ch of s) {
    if (ch !== ' ') {
      const href = glyphDef(defs, ch)
      glyphs += scale === 1 ? use(href, cx, 0) : `<use href="${href}" transform="translate(${cx} 0) scale(${scale})"/>`
    }
    cx += glyphAdvance(ch) * scale
  }
  const tid = defs.add('t' + (hashStr(s + '|' + scale) >>> 0).toString(36), (id) => `<g id="${id}">${glyphs}</g>`)
  const layer = (dx, dy, fill) => use(tid, x + dx, y + dy, `fill="${fill}"`)
  let out = ''
  if (ol) out += layer(-scale, 0, ol) + layer(scale, 0, ol) + layer(0, -scale, ol) + layer(0, scale, ol)
  else if (shadow) out += layer(scale, scale, shadowOf(color))
  out += layer(0, 0, color)
  return extra ? `<g ${extra}>${out}</g>` : out
}

// ---------- textures (16x16, scattered noise in muted tones) ----------
const TEX = {
  dirt: { seed: 11, tones: ['#866043', '#79553A', '#966C4A', '#593D29', '#B9855C'], weights: [44, 30, 14, 9, 3] },
  stone: { seed: 23, tones: ['#7F7F7F', '#747474', '#8F8F8F', '#686868', '#A0A0A0'], weights: [40, 28, 16, 12, 4] },
  sand: { seed: 31, tones: ['#DBD3A0', '#D2C994', '#E7E1B6', '#C3B880'], weights: [45, 28, 17, 10] },
  grassTop: { seed: 41, tones: ['#7AB545', '#6DA43C', '#8BC653', '#5D8E33', '#9ED465'], weights: [38, 30, 16, 12, 4] },
  leaves: { seed: 53, tones: ['#4C8A2A', '#3E7322', '#5E9E35', '#2E5A18', '#6FB040'], weights: [32, 26, 18, 16, 8] },
  water: { seed: 61, tones: ['#3F66D6', '#3A5EC8', '#4A73E0', '#3355B8'], weights: [42, 28, 18, 12] },
  cobble: { seed: 71, tones: ['#7A7A7A', '#646464', '#929292', '#525252', '#A8A8A8'], weights: [34, 26, 18, 16, 6] },
}
const GOLD = { seed: 113, tones: ['#F5CC27', '#FAE04A', '#E8B91A', '#FFF38A', '#D9A616'], weights: [40, 24, 18, 10, 8] }
function texGridOf(t) { const r = rng(t.seed); return Array.from({ length: 16 }, () => Array.from({ length: 16 }, () => t.tones[pick(r, t.weights)])) }
function pick(r, w) { const t = w.reduce((a, b) => a + b, 0); let v = r() * t; for (let i = 0; i < w.length; i++) { v -= w[i]; if (v < 0) return i } return w.length - 1 }
/** 16x16 colour grid for a texture name. */
export function texGrid(name) {
  const ts = tex('tile.' + name)
  if (ts) { const c = texColours(ts); return Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => c[y % ts.h][x % ts.w])) }
  if (name === 'cmdTop' || name === 'cmdSide') return cmdTex()
  if (name === 'grassSide') {
    const d = texGrid('dirt'), t = texGrid('grassTop'), r = rng(97)
    const edge = Array.from({ length: 16 }, () => 2 + Math.floor(r() * 3))
    return d.map((row, y) => row.map((c, x) => (y < edge[x] ? t[y][x] : (y === edge[x] && r() < 0.4 ? t[y][x] : c))))
  }
  if (name === 'planks') {
    const tones = ['#A2834F', '#9A7A48', '#B48F57', '#8A6A3C'], r = rng(83)
    return Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => {
      if (y % 4 === 3) return '#6B5130'
      const seam = (Math.floor(y / 4) % 2 ? 8 : 0)
      if (x === seam && y % 4 !== 3) return '#7A5E38'
      return tones[pick(r, [46, 30, 14, 10])]
    }))
  }
  if (name === 'log') {
    const r = rng(89)
    return Array.from({ length: 16 }, () => Array.from({ length: 16 }, (_, x) => {
      const band = x % 4 === 0 ? '#3E2C17' : x % 4 === 2 ? '#5B4326' : '#6A4F2D'
      return r() < 0.15 ? '#4C371E' : band
    }))
  }
  if (name === 'ore') {
    const s = texGrid('stone'), r = rng(101)
    const g = s.map((row) => row.slice())
    for (const [cx, cy] of [[3, 3], [10, 5], [5, 11], [12, 12]]) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0]]) if (r() < 0.85) g[cy + dy][cx + dx] = (dx + dy) % 2 ? '#5DECF5' : '#2CB8C0'
    return g
  }
  if (name === 'dirt') {
    // dirt drawn as clumps: a mid-brown base with 2-3 pixel lumps of dark and light, like the block's own texture style
    const r = rng(11), T = ['#866043', '#79553A', '#966C4A', '#593D29', '#B9855C']
    const g = Array.from({ length: 16 }, () => Array.from({ length: 16 }, () => (r() < 0.6 ? T[0] : T[1])))
    const lump = (tone, n) => { for (let i = 0; i < n; i++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16), shape = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0], [-1, 1]].slice(0, 2 + Math.floor(r() * 3)); for (const [dx, dy] of shape) g[(y + dy + 16) % 16][(x + dx + 16) % 16] = tone } }
    lump(T[3], 9); lump(T[2], 9); lump(T[4], 3)
    return g
  }
  if (name === 'goldBlock') {
    // our gold block: a light rim on the top and left, a darker one on the bottom and right, speckled gold between
    const base = texGridOf(GOLD)
    return base.map((row, y) => row.map((c, x) => (y === 0 || x === 0 ? '#FFFDA8' : y === 15 || x === 15 ? '#C89A12' : c)))
  }
  // a name we have no drawing for (a pack tile the person's pack lacks) reads as stone, never a throw
  const t = TEX[name] || TEX.stone; const r = rng(t.seed)
  return Array.from({ length: 16 }, () => Array.from({ length: 16 }, () => t.tones[pick(r, t.weights)]))
}
/** Colour grid -> paths (merged runs). k darkens/lightens every tone. */
export function gridPaths(g, ox = 0, oy = 0, k = 1) {
  const by = new Map()
  g.forEach((row, y) => { let x = 0; while (x < row.length) { const c = row[x]; if (!c) { x++; continue } let n = 1; while (row[x + n] === c) n++; const col = k === 1 ? c : mix(c, k) + (c.length > 7 ? c.slice(7, 9) : ''); by.set(col, (by.get(col) || '') + `M${ox + x} ${oy + y}h${n}v1h-${n}z`); x += n } })
  return [...by].map(([c, d]) => `<path ${palFill(c)} d="${d}"/>`).join('')
}
/** A colour grid (pack tiles) drawn the way texPaths draws sprites: near colours merged (TEX_MERGE), 1 px stroke runs,
 *  horizontal or vertical per colour, whichever is shorter. Same picture as gridPaths in far fewer characters. */
export function gridStrokes(g, k = 1, paint = false) {
  const pal = [], at = new Map()
  const rows = g.map((row) => row.map((c) => { if (!c) return -1; const col = k === 1 ? c : mix(c, k) + (c.length > 7 ? c.slice(7, 9) : ''); if (!at.has(col)) { at.set(col, pal.length); pal.push(col) } return at.get(col) }))
  const N = TEX_ALPHA.length, cpp = pal.length > N ? 2 : 1
  const enc = (v) => (v < 0 ? (cpp === 2 ? '..' : '.') : cpp === 1 ? TEX_ALPHA[v] : TEX_ALPHA[Math.floor(v / N)] + TEX_ALPHA[v % N])
  const s = { w: g[0].length, h: g.length, pal, cpp, rows: rows.map((r) => r.map(enc).join('')) }
  return paint ? texDrawPaint(s) : texDraw(s)
}
/** A <pattern> of a 16x16 texture, tiled. k = brightness. */
export function texPattern(defs, name, k = 1, size = 16) {
  // (a pack tile's strokes kept with the tile, per brightness and drawing mode)
  const ts = PACK && tex('tile.' + name)
  const head = (id) => `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse"${size !== 16 ? ` patternTransform="scale(${size / 16})"` : ''}>`
  const key = `tx${ts ? 'G' : ''}-${name}-${Math.round(k * 100)}-${size}`
  // (the painter's drawing beside it, Defs.alt)
  if (ts && !IMG) defs.alt(key, (id) => `${head(id)}${memo(ts, `gq${k}`, () => gridStrokes(texGrid(name), k, true))}</pattern>`)
  return defs.add(key, (id) => `${head(id)}${ts ? memo(ts, `gs${k}${IMG ? 'i' : 'p'}`, () => gridStrokes(texGrid(name), k)) : ownTile(name, k)}</pattern>`)
}
/** our own tile's runs at a brightness. With no pack drawn (none loaded, or a picture drawn before the pack is
 *  warm: textures.ts drawWarm) they depend on the name and the brightness only (seeded drawings), so they are kept: the
 *  first window world after a start worked out every leaf's and block's runs again (a third of its time). With a pack in
 *  use (a tile it lacks: grassSide and ore may take its dirt, grass or stone) they are worked out each time, as before.
 *  A picture drawn before the pack is warm still notes the pack's tiles it asks for (tex: the warm-up does those first). */
const OWN_TILES = new Map()
const TILE_DEPS = { grassSide: ['dirt', 'grassTop'], ore: ['stone'] }
function ownTile(name, k) {
  if (PACK) return gridPaths(texGrid(name), 0, 0, k)
  if (COLD) for (const n of [name, ...(TILE_DEPS[name] || [])]) tex('tile.' + n)
  const key = name + '|' + k
  let v = OWN_TILES.get(key)
  if (v === undefined) {
    v = gridPaths(texGrid(name), 0, 0, k)
    if (OWN_TILES.size > 2_000) OWN_TILES.clear()
    OWN_TILES.set(key, v)
  }
  return v
}

// ---------- window panel ----------
/** Container window: #C6C6C6 face, 2px white top/left, 2px #555555 bottom/right, black outline with notched corners. */
export function panel(x, y, w, h, fill = C.panel, defs = null) {
  const ps = defs && fill === C.panel && panelSprite()
  if (ps) return '<g>' + nine(defs, 'window.panel', x, y, w, h, { sprite: ps }) + '</g>'
  const r = (a, b, c, d, f) => rect(x + a, y + b, c, d, f)
  return '<g>' +
    r(2, 0, w - 4, 1, '#000') + r(2, h - 1, w - 4, 1, '#000') + r(0, 2, 1, h - 4, '#000') + r(w - 1, 2, 1, h - 4, '#000') +
    r(1, 1, 1, 1, '#000') + r(w - 2, 1, 1, 1, '#000') + r(1, h - 2, 1, 1, '#000') + r(w - 2, h - 2, 1, 1, '#000') +
    r(2, 1, w - 4, h - 2, fill) + r(1, 2, w - 2, h - 4, fill) +
    r(2, 1, w - 5, 2, C.panelLight) + r(1, 2, 2, h - 5, C.panelLight) + r(3, 3, 1, 1, C.panelLight) +
    r(3, h - 3, w - 5, 2, C.panelDark) + r(w - 3, 3, 2, h - 5, C.panelDark) + r(w - 4, h - 4, 1, 1, C.panelDark) +
    '</g>'
}

/** Game set: a plain window panel cut from the real inventory window: its 4px corners and edges, and one clean inner
 *  column and row (x 4, y 4) stretched. Lossless: the pixels are the window's own. */
const PANELS = new WeakMap()
function panelSprite() {
  const w = tex('window.inventory'); if (!w || w.w < 12 || w.h < 12) return null
  let p = PANELS.get(w); if (p) return p
  const c = w.cpp || 1, xs = [0, 1, 2, 3, 4, w.w - 4, w.w - 3, w.w - 2, w.w - 1], ys = [0, 1, 2, 3, 4, w.h - 4, w.h - 3, w.h - 2, w.h - 1]
  const rows = ys.map((y) => xs.map((x) => w.rows[y].slice(x * c, (x + 1) * c)).join(''))
  p = { w: 9, h: 9, pal: w.pal, cpp: c, rows, nine: { border: { l: 4, t: 4, r: 4, b: 4 }, stretch: true } }
  PANELS.set(w, p); return p
}

// ---------- slot ----------
export function slotDef(defs) {
  if (tex('slot.slot')) return texDef(defs, 'slot.slot')
  return defs.add('slot', (id) => `<g id="${id}">${rect(0, 0, 17, 1, C.slotDark)}${rect(0, 1, 1, 16, C.slotDark)}${rect(1, 17, 17, 1, C.white)}${rect(17, 1, 1, 16, C.white)}${rect(17, 0, 1, 1, C.slotFill)}${rect(0, 17, 1, 1, C.slotFill)}${rect(1, 1, 16, 16, C.slotFill)}</g>`)
}
/** 18x18 slot at x,y with optional item href, count, wear (0-1 left), hovered. */
export function slot(defs, x, y, o = {}) {
  const hl = o.hover && tex('slot.highlightFront') && tex('slot.highlightBack')
  let s = o.bare ? '' : use(slotDef(defs), x, y)
  if (hl) s += nine(defs, 'slot.highlightBack', x - 3, y - 3, 24, 24)
  if (o.item) s += use(o.item, x + 1, y + 1)
  if (o.wear != null) s += wearBar(x + 1, y + 1, o.wear)
  if (o.count != null && o.count !== '' && o.count !== 1) s += text(String(o.count), x + 18, y + 10, { defs, align: 'right', color: o.countColor || C.white })
  if (hl) s += nine(defs, 'slot.highlightFront', x - 3, y - 3, 24, 24)
  else if (o.hover) s += rect(x + 1, y + 1, 16, 16, '#FFFFFF', 'fill-opacity=".5"')
  return s
}
/** Tool wear: 13x2 at the bottom of the 16x16 item: black behind, green to red in front. ix,iy = item's top-left. */
export function wearBar(ix, iy, left) {
  const n = Math.round(13 * Math.max(0, Math.min(1, left)))
  const hue = Math.round(120 * left)
  return rect(ix + 2, iy + 13, 13, 2, '#000') + (n ? `<rect x="${ix + 2}" y="${iy + 13}" width="${n}" height="1" fill="hsl(${hue} 100% 50%)"/>` : '')
}

// ---------- tooltip ----------
/** lines: [{t, color}] first line is the name. Box drawn so text starts at x+4, y+4. Returns {svg, w, h}. */
export function tooltip(defs, x, y, lines) {
  const grad = defs.add('tipgrad', (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.tipTop}" stop-opacity=".31"/><stop offset="1" stop-color="${C.tipBottom}" stop-opacity=".31"/></linearGradient>`)
  const tw = Math.max(...lines.map((l) => textWidth(l.t)))
  const th = 8 + (lines.length > 1 ? 2 + (lines.length - 1) * 10 : 0)
  // main box: x..x+tw+6 ; extra 1px band outside main except corners
  const W = tw + 6, H = th + 6, X = x + 1, Y = y + 1
  const bg = `fill="${C.tipFill}" fill-opacity=".94"`
  let s = tex('tooltip.background') && tex('tooltip.frame') ? nine(defs, 'tooltip.background', X - 9, Y - 9, W + 18, H + 18) + nine(defs, 'tooltip.frame', X - 9, Y - 9, W + 18, H + 18, { noCentre: true }) : // the plate and its 1px band outside the box except the corners, as ONE path (the same pixels as five rects, in a
    // fifth of the characters: a band has a dozen tooltips)
    `<path d="M${X} ${Y - 1}h${W}v1h1v${H}h-1v1h-${W}v-1h-1v-${H}h1z" ${bg}/>` +
    `<path fill="url(${grad})" d="M${X} ${Y}h${W}v${H}h-${W}z M${X + 1} ${Y + 1}v${H - 2}h${W - 2}v-${H - 2}z" fill-rule="evenodd"/>`
  lines.forEach((l, i) => { s += text(l.t, X + 3, Y + 3 + (i === 0 ? 0 : 2 + i * 10), { defs, color: l.color || C.gray }) })
  return { svg: s, w: W + 2, h: H + 2 }
}

// ---------- buttons ----------
const stoneK = (state) => (state === 'hover' ? 1.18 : state === 'disabled' ? 0.42 : 1)
function stoneGrid() {
  const r = rng(7), tones = ['#6F6F6F', '#696969', '#767676', '#646464', '#7C7C7C']
  return Array.from({ length: 20 }, () => Array.from({ length: 20 }, () => tones[pick(r, [44, 22, 18, 10, 6])]))
}
function stoneFace(defs, state) {
  return defs.add('btnface-' + state, (id) => `<pattern id="${id}" width="20" height="20" patternUnits="userSpaceOnUse">${gridPaths(stoneGrid(), 0, 0, stoneK(state))}</pattern>`)
}
const BUTTON_EDGE = {
  normal: { hi: '#A8A8A8', lo: '#4C4C4C', border: '#000000' },
  hover: { hi: '#BDBDBD', lo: '#5E5E5E', border: '#FFFFFF' },
  disabled: { hi: '#3A3A3A', lo: '#1E1E1E', border: '#000000' },
}
/** Our own drawing of a pack sprite's part in the menus (the names below), as pixels in the pack's own form, for the menu
 *  over the window (tools/overlay), which draws pixels and not SVG: the same faces, edges and colours as button, slider,
 *  listArea and scrollBar draw. null for a name that is none of these. */
export function ownWidget(name) {
  const make = (w, h, nine, paint) => {
    const g = Array.from({ length: h }, () => Array(w).fill(null)), pal = []
    paint((x, y, ww, hh, c) => { for (let j = y; j < y + hh; j++) for (let i = x; i < x + ww; i++) g[j][i] = typeof c === 'function' ? c(i, j) : c })
    const rows = g.map((r) => r.map((c) => { if (!c) return '.'; let i = pal.indexOf(c); if (i < 0) i = pal.push(c) - 1; return TEX_ALPHA[i] }).join(''))
    return { w, h, pal, rows, ...(nine ? { nine: { w, h, border: nine, stretch: false } } : {}) }
  }
  const stone = stoneGrid(), face = (state) => (x, y) => mix(stone[y % 20][x % 20], stoneK(state))
  // (as wide as the widest button, so the face's grain is never cut: only the right edge moves in)
  const wide = { l: 2, t: 0, r: 2, b: 0 }
  const state = /Highlighted$/.test(name) ? 'hover' : /Disabled$/.test(name) ? 'disabled' : 'normal'
  if (/^widget\.button(Highlighted|Disabled)?$/.test(name)) return make(320, 20, wide, (r) => { const e = BUTTON_EDGE[state]; r(0, 0, 320, 20, e.border); r(1, 1, 318, 18, face(state)); r(1, 1, 318, 1, e.hi); r(1, 2, 1, 16, e.hi); r(1, 17, 318, 2, e.lo); r(318, 2, 1, 16, e.lo) })
  if (/^widget\.slider(Highlighted)?$/.test(name)) return make(320, 20, wide, (r) => { r(0, 0, 320, 20, state === 'hover' ? '#FFFFFF' : '#000000'); r(1, 1, 318, 18, '#2B2B2B'); r(1, 1, 318, 1, '#1A1A1A'); r(1, 17, 318, 2, '#3A3A3A') })
  if (/^widget\.sliderHandle(Highlighted)?$/.test(name)) return make(8, 20, null, (r) => { const e = BUTTON_EDGE.normal; r(0, 0, 8, 20, state === 'hover' ? '#FFFFFF' : '#000000'); r(1, 1, 6, 18, face('normal')); r(1, 1, 6, 1, e.hi); r(1, 2, 1, 15, e.hi); r(1, 17, 6, 2, e.lo); r(6, 2, 1, 15, e.lo) })
  if (name === 'menu.listBackground') return make(1, 1, null, (r) => r(0, 0, 1, 1, '#00000073'))
  if (name === 'menu.headerSeparator') return make(1, 2, null, (r) => { r(0, 0, 1, 1, '#FFFFFF40'); r(0, 1, 1, 1, '#000000CC') })
  if (name === 'menu.footerSeparator') return make(1, 2, null, (r) => { r(0, 0, 1, 1, '#000000CC'); r(0, 1, 1, 1, '#FFFFFF40') })
  if (name === 'widget.scrollerBackground') return make(1, 1, null, (r) => r(0, 0, 1, 1, '#000000'))
  if (name === 'widget.scroller') return make(3, 3, { l: 1, t: 1, r: 1, b: 1 }, (r) => { r(0, 0, 3, 3, '#808080'); r(0, 0, 2, 2, '#C0C0C0') })
  return null
}
/** Our own drawing of a picture on the menu's pages (overlay-pages.ts OVERLAY_PICTURES), as pixels in the pack's own form:
 *  an item, a tile, a heart, a piece of food, the sun, the moon. null for a name we have no drawing for. */
export function ownPicture(name) {
  const from = (g) => {
    const pal = [], rows = g.map((r) => r.map((c) => { if (!c) return '.'; let i = pal.indexOf(c); if (i < 0) i = pal.push(c) - 1; return TEX_ALPHA[i] }).join(''))
    return { w: g[0].length, h: g.length, pal, rows }
  }
  const drawn = (rows, pal) => from(rows.map((r) => [...r].map((ch) => (ch === '.' || !pal[ch] ? null : pal[ch].slice(0, 7)))))
  const square = (at, size, fill, dot) => from(Array.from({ length: 32 }, (_, y) => Array.from({ length: 32 }, (_, x) => {
    const i = x - at, j = y - at
    return i < 0 || j < 0 || i >= size || j >= size ? null : dot(i, j) ? '#FFFFFF' : fill
  })))
  const [kind, what] = name.split('.')
  if (kind === 'heart') return what === 'full' ? drawn(HEART, { O: '#000000', ...HEART_PAL.red }) : drawn(HEART, { O: '#000000', w: '#3A3A3A', h: '#3A3A3A', f: '#3A3A3A', d: '#3A3A3A' })
  if (kind === 'food') return what === 'full' ? drawn(FOOD, { O: '#000000', h: '#D9A066', m: '#A9682F', d: '#7A431C', w: '#E8E0D0' }) : drawn(FOOD, { O: '#000000', h: '#3A3A3A', m: '#3A3A3A', d: '#3A3A3A', w: '#3A3A3A' })
  if (name === 'sky.sun') return square(8, 16, '#FFF3A0', (x, y) => x > 2 && x < 13 && y > 2 && y < 13)
  if (name === 'sky.moonFull') return square(8, 16, '#C9D3E3', (x, y) => x > 3 && y < 11 && (x + y) % 5 > 1)
  const tile = { 'item.grass': 'grassSide', 'tile.grassSide': 'grassSide', 'tile.grassSideSnowy': 'grassSide', 'tile.dirt': 'dirt', 'tile.log': 'log', 'tile.leaves': 'grassTop', 'item.sapling': 'grassTop', 'item.door': 'planks' }[name]
  if (tile) return from(texGrid(tile))
  if (kind !== 'item') return null
  const known = { feather: 'quill', painting: 'map', writtenBook: 'book', fireworkRocket: 'totem' }[what] || what
  if (ITEMS[known]) return drawn(ITEMS[known], ITEM_PAL[known])
  const g = genItem(known)
  return g ? drawn(g.rows, g.pal) : null
}
/** state: 'normal' | 'hover' | 'disabled'. */
export function button(defs, x, y, w, label, state = 'normal', h = 20) {
  const bn = { normal: 'widget.button', hover: 'widget.buttonHighlighted', disabled: 'widget.buttonDisabled' }[state] || 'widget.button'
  const color = state === 'disabled' ? C.disabledText : C.white
  // the frame is defined once per size and state and placed with <use>: a page of forty buttons stays small
  const frame = defs.add(`bf${tex(bn) ? 'G' : 'm'}-${state}-${w}x${h}`, (id) => `<g id="${id}">${tex(bn) ? nine(defs, bn, 0, 0, w, h) : buttonFrame(defs, w, h, state)}</g>`)
  return use(frame, x, y) + text(label, x + Math.floor(w / 2), y + Math.floor((h - 8) / 2) + 1, { defs, align: 'center', color })
}
function buttonFrame(defs, w, h, state) {
  const x = 0, y = 0
  const face = stoneFace(defs, state)
  const { hi, lo, border } = BUTTON_EDGE[state] || BUTTON_EDGE.normal
  const s = rect(x, y, w, h, border) +
    `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" fill="url(${face})"/>` +
    rect(x + 1, y + 1, w - 2, 1, hi) + rect(x + 1, y + 2, 1, h - 4, hi) +
    rect(x + 1, y + h - 3, w - 2, 2, lo) + rect(x + w - 2, y + 2, 1, h - 4, lo)
  return s
}
/** Slider: dark track, 8x20 handle at value 0-1, centred text. */
export function slider(defs, x, y, w, label, value, state = 'normal') {
  const hl = state === 'hover' ? 'Highlighted' : ''
  if (tex('widget.slider' + hl) && tex('widget.sliderHandle' + hl)) { const hx = x + Math.round(value * (w - 8)); return nine(defs, 'widget.slider' + hl, x, y, w, 20) + nine(defs, 'widget.sliderHandle' + hl, hx, y, 8, 20) + text(label, x + Math.floor(w / 2), y + 6, { defs, align: 'center' }) }
  const track = rect(x, y, w, 20, state === 'hover' ? '#FFFFFF' : '#000') + rect(x + 1, y + 1, w - 2, 18, '#2B2B2B') + rect(x + 1, y + 1, w - 2, 1, '#1A1A1A') + rect(x + 1, y + 17, w - 2, 2, '#3A3A3A')
  const hx = x + Math.round(value * (w - 8))
  const face = stoneFace(defs, 'normal')
  const handle = rect(hx, y, 8, 20, state === 'hover' ? '#FFFFFF' : '#000') + `<rect x="${hx + 1}" y="${y + 1}" width="6" height="18" fill="url(${face})"/>` + rect(hx + 1, y + 1, 6, 1, '#A8A8A8') + rect(hx + 1, y + 2, 1, 15, '#A8A8A8') + rect(hx + 1, y + 17, 6, 2, '#4C4C4C') + rect(hx + 6, y + 2, 1, 15, '#4C4C4C')
  return track + handle + text(label, x + Math.floor(w / 2), y + 7, { defs, align: 'center' })
}
/** Text field: black fill, 1px #A0A0A0 border (white focused), #E0E0E0 text, blinking _ cursor when focused. */
export function textField(defs, x, y, w, value, focused = false, h = 20, placeholder = '') {
  const fn = focused ? 'widget.textFieldHighlighted' : 'widget.textField'
  let s = tex(fn) ? nine(defs, fn, x, y, w, h) : rect(x, y, w, h, focused ? C.white : C.fieldEdge) + rect(x + 1, y + 1, w - 2, h - 2, C.field)
  const ty = y + Math.floor((h - 8) / 2)
  if (value) s += text(value, x + 4, ty, { defs, color: C.fieldText })
  else if (placeholder) s += text(placeholder, x + 4, ty, { defs, color: C.darkGray })
  if (focused) {
    defs.style(`.${defs.p}-cur{animation:${defs.p}-blink 1s steps(1) infinite}@keyframes ${defs.p}-blink{50%{opacity:0}}`)
    s += text('_', x + 4 + (value ? textWidth(value) + 1 : 0), ty, { defs, color: C.fieldText, extra: `class="${defs.p}-cur"` })
  }
  return s
}

// ---------- toast (160x32) ----------
export function toastFrame(x, y, defs = null) {
  if (defs && tex('toast.advancement')) return nine(defs, 'toast.advancement', x, y, 160, 32)
  // a framed plate: notched black edge, a 2px grey frame lit top-left, a dark inner plate
  const r = (a, b, c, d, f) => rect(x + a, y + b, c, d, f)
  return r(2, 0, 156, 1, '#000') + r(2, 31, 156, 1, '#000') + r(0, 2, 1, 28, '#000') + r(159, 2, 1, 28, '#000') +
    r(1, 1, 1, 1, '#000') + r(158, 1, 1, 1, '#000') + r(1, 30, 1, 1, '#000') + r(158, 30, 1, 1, '#000') +
    r(2, 1, 156, 30, '#8B8B8B') + r(1, 2, 158, 28, '#8B8B8B') +
    r(2, 1, 155, 1, '#DADADA') + r(1, 2, 1, 27, '#DADADA') + r(3, 30, 155, 1, '#4A4A4A') + r(158, 3, 1, 27, '#4A4A4A') +
    r(3, 3, 154, 26, '#000') + r(4, 4, 152, 24, '#212121') + r(4, 4, 152, 1, '#2E2E2E')
}
/** (7 unused pictures): the game's plain system toast (SystemToast: the toast/system frame, no icon, the title in
 *  yellow at 18, 7 and the message in white at 18, 18), 160 wide as the band's toasts. Our own frame is the
 *  advancement's without its pack picture. */
export function systemToast(defs, x, y, line1, line2) {
  const frame = defs && tex('toast.system') ? nine(defs, 'toast.system', x, y, 160, 32) : toastFrame(x, y, defs && tex('toast.advancement') ? null : defs)
  return frame + text(line1, x + 18, y + 7, { defs, color: C.yellow, shadow: true }) + (line2 ? text(line2, x + 18, y + 18, { defs, color: C.white, shadow: true }) : '')
}
/** Advancement-style toast. kind: 'task' (yellow line 1) | 'challenge' (pink line 1). */
export function toast(defs, x, y, line1, line2, icon, kind = 'task') {
  return toastFrame(x, y, defs) + (icon ? use(icon, x + 8, y + 8) : '') +
    text(line1, x + 30, y + 7, { defs, color: kind === 'challenge' ? C.challenge : C.toastLine1, shadow: true }) +
    text(line2, x + 30, y + 18, { defs, color: C.white, shadow: true })
}

/** A pack sprite as a tiling <pattern> at scale k. */
export function spritePattern(defs, name, k = 1) {
  const s = tex(name); if (!s) return null
  return defs.add(`sp-${name}-${k}`, (id) => `<pattern id="${id}" width="${s.w}" height="${s.h}" patternUnits="userSpaceOnUse"${k !== 1 ? ` patternTransform="scale(${k})"` : ''}>${texDraw(s)}</pattern>`)
}

// ---------- list rows (menu lists on a darker band) ----------
export function listBand(x, y, w, h, defs = null) {
  if (defs && tex('menu.listBackground') && tex('menu.headerSeparator') && tex('menu.footerSeparator')) {
    const hs = tex('menu.headerSeparator'), fs = tex('menu.footerSeparator')
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(${spritePattern(defs, 'menu.listBackground')})"/>` +
      `<rect x="${x}" y="${y - hs.h}" width="${w}" height="${hs.h}" fill="url(${spritePattern(defs, 'menu.headerSeparator')})"/>` +
      `<rect x="${x}" y="${y + h}" width="${w}" height="${fs.h}" fill="url(${spritePattern(defs, 'menu.footerSeparator')})"/>`
  }
  return rect(x, y, w, h, '#000', 'fill-opacity=".45"') + rect(x, y - 2, w, 1, '#000', 'fill-opacity=".8"') + rect(x, y - 1, w, 1, '#FFFFFF', 'fill-opacity=".25"') + rect(x, y + h, w, 1, '#000', 'fill-opacity=".8"') + rect(x, y + h + 1, w, 1, '#FFFFFF', 'fill-opacity=".25"')
}

// ---------- the dirt menu background ----------
/** The classic menu background: dirt-like 16x16 tile, darkened to a quarter. */
export function menuBackground(defs, x, y, w, h) {
  if (tex('menu.background')) return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(${spritePattern(defs, 'menu.background', 2)})"/>`
  const p = texPattern(defs, 'dirt', 0.25, 32)
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(${p})"/>`
}

// ---------- sprites: items (16x16) ----------
const PICK_TIERS = {
  diamond: { l: '#A1FBE8', m: '#33EBCB', d: '#1AAA96', o: '#0E3F36' },
  iron: { l: '#FFFFFF', m: '#D8D8D8', d: '#A8A8A8', o: '#353535' },
  gold: { l: '#FFFF8B', m: '#FCDB4E', d: '#D19C1F', o: '#3D2C06' },
  stone: { l: '#A5A5A5', m: '#8A8A8A', d: '#666666', o: '#2A2A2A' },
  onyx: { l: '#7A6F78', m: '#544B52', d: '#3A3238', o: '#140F13' },
  wood: { l: '#D2AE72', m: '#A8834A', d: '#7A5A2C', o: '#2A1A08' },
  copper: { l: '#F7B892', m: '#E07B52', d: '#A84E2C', o: '#3E1A0A' },
}
/** The pickaxe's material, in the words a tooltip uses. */
export const PICK_NAMES = { onyx: 'Onyx', diamond: 'Diamond', iron: 'Iron', gold: 'Golden', stone: 'Stone', wood: 'Wooden', copper: 'Copper' }
function pickaxeGrid(tier) {
  // Drawn here: a 2px handle on the diagonal and a curved 3px head (an arc around the bottom-left), dark outline.
  const g = grid(16, 16)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const d = Math.hypot(x - 1.5, y - 14.5)
    if (d >= 10.2 && d < 13.2 && x >= 2 && y <= 13 && !(x < 7 && y > 7) && !(y > 8 && x < 8)) g[y][x] = d < 11.2 ? 'd' : d < 12.2 ? 'm' : 'l'
  }
  for (let k = 0; k < 10; k++) { const x = 1 + k, y = 14 - k; if (g[y][x] === '.') g[y][x] = 'W'; if (g[y - 1][x] === '.') g[y - 1][x] = 'w' }
  return outline(g)
}
export function pickaxeRows(tier) { return gridRows(pickaxeGrid(tier)) }
/** The other three tools, drawn here in the pickaxe's manner: the same handle on the diagonal, and the head by its place
 *  along the handle (u) and to its upper left (v): a shovel's round blade on the handle's end, an axe's wedge widening
 *  away from the handle, a hoe's thin bar. */
function toolGrid(kind) {
  if (kind === 'pickaxe') return pickaxeGrid()
  const g = grid(16, 16)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const u = (x - y) / Math.SQRT2, v = (15 - x - y) / Math.SQRT2
    if (kind === 'shovel') {
      const d = Math.hypot(x - 11, y - 4)
      if (d <= 2.9) g[y][x] = v > 1 ? 'l' : v > -1 ? 'm' : 'd'
    } else if (kind === 'axe') {
      if (v >= 0.6 && v <= 5 && Math.abs(u - 1.9) <= 1.1 + 0.42 * v) g[y][x] = v > 3.8 ? 'l' : v > 2 ? 'm' : 'd'
    } else if (v >= -0.4 && v <= 5.4 && Math.abs(u - 3.4) <= 1.1) g[y][x] = v > 3.8 ? 'l' : v > 1.4 ? 'm' : 'd'
  }
  for (let k = 0; k < 10; k++) { const x = 1 + k, y = 14 - k; if (g[y][x] === '.') g[y][x] = 'W'; if (g[y - 1][x] === '.') g[y - 1][x] = 'w' }
  return outline(g)
}
/** A tool's own drawing by its name ('axe-diamond'), or null when it is no tool. */
const TOOL_NAMED = /^(pickaxe|shovel|axe|hoe)-([a-z]+)$/
export function toolRows(name) { const t = TOOL_NAMED.exec(name); return t ? gridRows(toolGrid(t[1])) : null }
function pickPal(tier) { const t = PICK_TIERS[tier] || PICK_TIERS.diamond; return { l: t.l, m: t.m, d: t.d, o: t.o, w: '#896727', W: '#5E4520' } }

const ITEMS = {
  ingot: [
    '................',
    '................',
    '................',
    '................',
    '......oooooooo..',
    '.....oWWWWWWWYo.',
    '....oWYYYYYYYYo.',
    '...oWYYYYYYYYGo.',
    '..oYYYYYYYYYGGo.',
    '..oGGGGGGGGGGGo.',
    '..oGGGGGGGGGGo..',
    '..ooooooooooo...',
    '................',
    '................',
    '................',
    '................',
  ],
  emerald: [
    '................',
    '................',
    '......oooo......',
    '.....oWLLGo.....',
    '....oWLLLGGo....',
    '...oWLLLLGGGo...',
    '...oLLLLGGGGo...',
    '..oLLLLGGGGGDo..',
    '..oLLLGGGGGDDo..',
    '...oLGGGGGDDo...',
    '...oGGGGGDDDo...',
    '....oGGGDDDo....',
    '.....oGDDDo.....',
    '......oooo......',
    '................',
    '................',
  ],
  'totem': [
    '......oooo......',
    '.....oYYYYo.....',
    '....oYyYYyYo....',
    '....oYEYYEYo....',
    '....oYYYYYYo....',
    '....oyYddYyo....',
    '.oooooYYYYooooo.',
    'oYYYYYYYYYYYYYYo',
    'oyyyyyYYYYyyyyyo',
    '.ooooodYYdooooo.',
    '.....oYddYo.....',
    '.....oYYYYo.....',
    '.....oyEEyo.....',
    '.....oYddYo.....',
    '......oyyo......',
    '.......oo.......',
  ],
  'bed': [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.oooooooooooooo.',
    'oWWWWWoRRRRRRRRo',
    'oWwwwWoRRRRRRRRo',
    'oooooooRrrrrrrro',
    'oPPPPPPPPPPPPPPo',
    'oppppppppppppppo',
    'opoooooooooooopo',
    'opo..........opo',
    'ooo..........ooo',
    '................',
  ],
  'anvil': [
    '................',
    '................',
    '................',
    '.oooooooooooooo.',
    'oHHHHHHHHHHHHHHo',
    'oMMMMMMMMMMMMMDo',
    '.ooMMMMMMMMMDoo.',
    '...ooMMMMMMDo...',
    '....oMMMMMDo....',
    '....oMMMMMDo....',
    '...ooMMMMMDoo...',
    '..oHMMMMMMMMDo..',
    '..oMMMMMMMMMDo..',
    '..oDDDDDDDDDDo..',
    '...oooooooooo...',
    '................',
  ],
  'bucket': [
    '................',
    '....oooooooo....',
    '...o........o...',
    '..o..........o..',
    '..oooooooooooo..',
    '..oLKKKKKKKKDo..',
    '..oLMMMMMMMMDo..',
    '...oLMMMMMMDo...',
    '...oLMMMMMMDo...',
    '...oLMMMMMMDo...',
    '....oLMMMMDo....',
    '....oLMMMMDo....',
    '....oLMMMMDo....',
    '.....oooooo.....',
    '................',
    '................',
  ],
  'nametag': [
    '................',
    '................',
    '..SS............',
    '.S..S...........',
    '.S...oooooooooo.',
    '..S.oTTTTTTTTTTo',
    '...oToTTTTTTTTTo',
    '...oTTTTTTTTTTto',
    '...otTTTTTTTTTto',
    '....otttttttttto',
    '.....oooooooooo.',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  'chest': [
    '................',
    '..oooooooooooo..',
    '.oPPPPPPPPPPPPo.',
    '.oPppppppppppdo.',
    '.oPppppppppppdo.',
    '.oooooooGGooooo.',
    '.oPpppppGGpppdo.',
    '.oPppppppppppdo.',
    '.oPppppppppppdo.',
    '.oPppppppppppdo.',
    '.oPppppppppppdo.',
    '.oPppppppppppdo.',
    '.oddddddddddddo.',
    '..oooooooooooo..',
    '................',
    '................',
  ],
  quill: [
    '.............oo.',
    '............oWWo',
    '...........oWWlo',
    '..........oWWlo.',
    '.........oWWlo..',
    '........oWWlo...',
    '.......oWWlo....',
    '......oWWlo.....',
    '.....oWWlo......',
    '....oWllo.......',
    '...oQlo.........',
    '...oQo..........',
    '..oQo...........',
    '.oKo............',
    '.oo.............',
    '................',
  ],
  command: [
    'oooooooooooooooo',
    'oCCCCCCCCCCCCCCo',
    'oCccccccccccccco',
    'oCcGGGGGGGGGGcco',
    'oCcGKKKKKKKKGcco',
    'oCcGKWKKKKKKGcco',
    'oCcGKKWKKKKKGcco',
    'oCcGKKKWKKKKGcco',
    'oCcGKKWKKKKKGcco',
    'oCcGKWKKWWWKGcco',
    'oCcGKKKKKKKKGcco',
    'oCcGGGGGGGGGGcco',
    'oCccccccccccccco',
    'oCccccccccccccco',
    'occcccccccccccco',
    'oooooooooooooooo',
  ],
  sign: [
    '................',
    '.oooooooooooooo.',
    'oPPPPPPPPPPPPPPo',
    'oPppppppppppppPo',
    'oPpkkkkkkkkkppPo',
    'oPppppppppppppPo',
    'oPpkkkkkkkpppPPo',
    'oPppppppppppppPo',
    'oPPPPPPPPPPPPPPo',
    '.ooooooLLoooooo.',
    '......oLLo......',
    '......oLLo......',
    '......oLLo......',
    '......oLLo......',
    '......oLLo......',
    '.......oo.......',
  ],
}
const ITEM_PAL = {
  book: { o: '#2A170A', B: '#4F2E15', b: '#6E4425', h: '#8D5A33', L: '#C9A04A', p: '#ECE5D2', P: '#BDB49A' },
  ingot: { o: '#4E3504', W: '#FFFFB5', Y: '#FCDB4E', G: '#C99A1C' },
  emerald: { o: '#05401F', W: '#D9FFE5', L: '#45F38A', G: '#17D862', D: '#0B9440' },
  totem: { o: '#3B2A07', Y: '#F2CB45', y: '#D8A82E', d: '#9C7418', E: '#22B04E' },
  anvil: { o: '#151515', H: '#7A7A7A', M: '#4E4E4E', D: '#343434' },
  bucket: { o: '#1E1E1E', L: '#E2E2E2', M: '#B4B4B4', D: '#7C7C7C', K: '#2E2E2E' },
  nametag: { o: '#3A2A10', T: '#D9C089', t: '#A88D55', S: '#E8E8E8' },
  chest: { o: '#2A1A08', P: '#B8823A', p: '#9C6A2A', d: '#6E4818', G: '#D8D8D8' },
  bed: { o: '#2A1A0E', W: '#E8E8E8', w: '#C8C8C8', R: '#B9312A', r: '#8A2019', P: '#A88454', p: '#7E6038' },
  quill: { o: '#202020', W: '#F4F4F4', l: '#B5B5B5', Q: '#6E6E6E', K: '#111111' },
  command: { o: '#3A2210', C: '#D69A63', c: '#B4733E', G: '#8C8C8C', K: '#1B1B1B', W: '#E6E6E6' },
  sign: { o: '#2E2110', P: '#B8945A', p: '#A0804A', k: '#3E2E18', L: '#6B5128' },
}
function circleGrid(fn) { const g = grid(16, 16); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = fn(x, y); if (c) g[y][x] = c } return g }
/** the dragon egg's outline side on, from its model's boxes (block/dragon_egg.json), a row [from, to) a texel row from
 *  the top (the importer's compose.mjs eggSide cuts his texture to the same rows). */
export const EGG_ROWS = [[6, 10], [5, 11], [4, 12], [3, 13], [3, 13], [2, 14], [2, 14], [2, 14], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [2, 14], [2, 14], [3, 13]]
function genItem(name) {
  if (name === 'compass') {
    const g = circleGrid((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 6 ? (d > 4.6 ? (x + y < 15 ? 'R' : 'r') : 'F') : null })
    for (const [x, y] of [[8, 7], [9, 6], [10, 5]]) g[y][x] = 'N'
    for (const [x, y] of [[7, 8], [6, 9]]) g[y][x] = 'T'
    g[7][7] = 'K'; g[8][8] = 'K'
    return { rows: gridRows(outline(g)), pal: { o: '#1E1E1E', R: '#9A9A9A', r: '#5E5E5E', F: '#3B3B3B', N: '#E8222C', T: '#D0D0D0', K: '#8A8A8A' } }
  }
  if (name === 'map') {
    const r = rng(5)
    const g = circleGrid((x, y) => (x >= 2 && x <= 13 && y >= 2 && y <= 13 ? (x === 2 || y === 2 || x === 13 || y === 13 ? 'E' : ['p', 'p', 'p', 'q', 'g', 'b'][Math.floor(r() * 6)]) : null))
    for (const [x, y] of [[5, 5], [6, 5], [6, 6], [9, 9], [10, 9], [10, 10], [4, 10]]) g[y][x] = 'k'
    return { rows: gridRows(outline(g)), pal: { o: '#3B2E15', E: '#8A7344', p: '#E6D7A6', q: '#D2C18D', g: '#A9B66A', b: '#93AFC6', k: '#7A2A1A' } }
  }
  if (name === 'book' || name.startsWith('book-') || name === 'bookquill') {
    // an angled book: spine at the left, pages at the bottom right, cover in front
    const cov = { 'book-red': ['#A8332B', '#7A1F18', '#C9564A'], 'book-blue': ['#3554B0', '#223A80', '#5577D0'], 'book-green': ['#3C8A2E', '#27621C', '#5BAA48'], 'book-purple': ['#7A3AA8', '#55247A', '#9A5ACA'], 'book-teal': ['#2A8A88', '#1A6260', '#48AAA8'] }[name] || ['#7A4A28', '#5A3418', '#9A6236']
    const g = grid(16, 16)
    for (let y = 2; y <= 12; y++) {
      const L = 1 + Math.floor((12 - y) / 2.5)
      for (let x = L; x <= L + 9; x++) g[y][x] = x <= L + 1 ? 'S' : y === 2 ? 'h' : 'C'
      g[y + 1][L + 10] = 'p'
    }
    for (let x = 7; x <= 10; x++) g[5][x] = 'L'
    if (name === 'bookquill') for (let k = 0; k < 7; k++) { g[1 + k][14 - k] = 'F'; if (k < 6) g[1 + k][15 - k] = 'f' }
    return { rows: gridRows(outline(g)), pal: { o: '#24140A', C: cov[0], S: cov[1], h: cov[2], L: '#E2C25A', p: '#EDE6D0', F: '#F4F4F4', f: '#B0B0B0' } }
  }
  if (name.startsWith('potion-')) {
    const col = { red: '#E0343A', blue: '#3A6AE6', green: '#4CC23A', purple: '#A64CE0', yellow: '#E6C83A', aqua: '#3AD6D0' }[name.slice(7)] || '#E0343A'
    const g = circleGrid((x, y) => { if (y >= 1 && y <= 5 && x >= 6 && x <= 9) return y <= 2 ? 'K' : 'G'; const d = Math.hypot(x - 7.5, y - 10); return d < 5 ? (d > 4 ? 'G' : y < 8 ? 'G' : (x < 6 && y < 11 ? 'W' : 'L')) : null })
    return { rows: gridRows(outline(g)), pal: { o: '#1C1C2A', G: '#C8D8F0', K: '#8A5A2E', L: col, W: '#FFFFFF' } }
  }
  if (name === 'shears') {
    const g = grid(16, 16)
    for (let k = 0; k < 8; k++) { g[2 + k][3 + k] = 'B'; g[3 + k][3 + k] = 'b'; g[2 + k][12 - k] = 'B'; g[3 + k][12 - k] = 'b' }
    for (const [x, y] of [[2, 11], [3, 11], [2, 12], [4, 12], [3, 13], [12, 11], [13, 11], [11, 12], [13, 12], [12, 13]]) g[y][x] = 'H'
    return { rows: gridRows(outline(g)), pal: { o: '#1E1E1E', B: '#E8E8E8', b: '#A8A8A8', H: '#C03A2A' } }
  }
  if (name === 'speed') {
    const g = grid(16, 16)
    for (const ox of [2, 8]) for (let k = 0; k < 5; k++) { g[3 + k][ox + k] = 'A'; g[12 - k][ox + k] = 'A'; g[3 + k][ox + k + 1] = 'a'; g[12 - k][ox + k + 1] = 'a' }
    return { rows: gridRows(outline(g)), pal: { o: '#0E2E10', A: '#7CFF6A', a: '#3EB82E' } }
  }
  if (name === 'egg' || name.startsWith('egg-')) {
    const [b, sp] = { 'egg-explore': ['#4E8AD8', '#E8E8E8'], 'egg-plan': ['#3EA64A', '#1E4A1E'] }[name] || ['#E6D8AE', '#7A5A30']
    const spots = new Set(['6,4', '9,6', '5,9', '10,10', '7,12', '4,6', '8,8'])
    const g = circleGrid((x, y) => { const d = ((x - 7.5) / 5.2) ** 2 + ((y - 8.5) / 6.6) ** 2; if (d >= 1) return null; if (spots.has(x + ',' + y) || spots.has((x - 1) + ',' + y)) return 's'; return x < 6 && y < 7 && d < 0.7 ? 'h' : d > 0.55 && x + y > 16 ? 'd' : 'e' })
    return { rows: gridRows(outline(g)), pal: { o: '#2A2418', e: b, h: mix(b, 1.35), d: mix(b, 0.72), s: sp } }
  }
  if (name === 'egg-old') {
    const r = rng(9)
    const g = circleGrid((x, y) => { const d = ((x - 7.5) / 5) ** 2 + ((y - 8.5) / 6.2) ** 2; return d < 1 ? (r() < 0.12 ? 's' : x < 6 && y < 7 ? 'h' : d > 0.6 && x + y > 16 ? 'd' : 'e') : null })
    return { rows: gridRows(outline(g)), pal: { o: '#4E4430', e: '#E6D8AE', h: '#F6EED2', d: '#C9B888', s: '#B79F6A' } }
  }
  if (name === 'spyglass') {
    const g = grid(16, 16)
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const u = x + (15 - y) // along the tube from bottom-left
      if (Math.abs(x + y - 15) <= 1.6 && u >= 5 && u <= 26) g[y][x] = u > 23 ? 'L' : u < 10 ? 'K' : (u === 14 || u === 15 || u === 20) ? 'R' : (x + y < 15 ? 'H' : x + y > 15 ? 'D' : 'M')
    }
    return { rows: gridRows(outline(g)), pal: { o: '#2B1A10', M: '#C1703F', H: '#E8A06D', D: '#8B4A26', K: '#3A3A3A', L: '#9DD9F0', R: '#F0D27A' } }
  }
  if (name === 'clock') {
    const g = circleGrid((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 6 ? (d > 4.6 ? (x + y < 15 ? 'Y' : 'y') : y < 8 ? 'S' : 'N') : null })
    g[5][7] = 'K'; g[6][7] = 'K'; g[7][7] = 'K'; g[7][8] = 'K'
    return { rows: gridRows(outline(g)), pal: { o: '#3D2C06', Y: '#FCDB4E', y: '#C99A1C', S: '#6FB7F2', N: '#1E2A5A', K: '#2A2A2A' } }
  }
  if (name === 'dragonEgg') {
    // the dragon egg side on, the outline of its model's boxes (block/dragon_egg.json: 4, 6, 8, 10, 10, 12, 12, 12, 14 x5,
    // 12, 12, 10 px wide from the top), in its texture's near-black with a few of its dark purple texels
    const g = grid(16, 16), r = rng(31)
    EGG_ROWS.forEach(([a, b], y) => { for (let x = a; x < b; x++) g[y][x] = r() < 0.08 ? 'p' : r() < 0.3 ? 'k' : 'e' })
    return { rows: gridRows(g), pal: { e: '#08080C', k: '#101010', p: '#2D0133' } }
  }
  if (name === 'cobweb') {
    // a cobweb's white threads (ours: the game's has strands from the corners to a knot)
    const g = grid(16, 16)
    for (let k = 1; k < 15; k++) { g[k][k] = 'w'; g[k][15 - k] = 'w'; g[8][k] = 'g'; g[k][8] = 'g' }
    for (const q of [4, 11]) for (let k = 4; k <= 11; k++) { g[q][k] = 'g'; g[k][q] = 'g' }
    return { rows: gridRows(g), pal: { w: '#FFFFFF', g: '#C4CED2' } }
  }
  if (name === 'bubbleIcon') {
    const g = circleGrid((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 6 ? (d > 4.8 ? 'O' : (x < 6 && y < 6 ? 'W' : 'b')) : null })
    return { rows: gridRows(g), pal: { O: '#C8E4FF', W: '#FFFFFF', b: '#3B6FD6@.6' } }
  }
  return null
}
/** Steve's blocks drawn as cubes when the pack has no picture of the item: [top tile, side tile]. */
const OWN_CUBE = {
  planks: ['planks', 'planks'], planksBirch: ['planksBirch', 'planksBirch'], planksSpruce: ['planksSpruce', 'planksSpruce'], planksCherry: ['planksCherry', 'planksCherry'], planksAcacia: ['planks', 'planks'],
  log: ['logTop', 'log'], logBirch: ['logBirch', 'logBirch'], logSpruce: ['logSpruce', 'logSpruce'], logCherry: ['logCherry', 'logCherry'], logAcacia: ['logAcacia', 'logAcacia'],
  goldBlock: ['goldBlock', 'goldBlock'], sand: ['sand', 'sand'], redSand: ['redSand', 'redSand'], stone: ['stone', 'stone'], stoneBricks: ['stoneBricks', 'stoneBricks'],
  sandstone: ['sandstone', 'sandstone'], glass: ['glass', 'glass'], cactus: ['cactus', 'cactus'],
}
/** Register an item sprite (16x16). Returns its href. name: book|ingot|emerald|totem|bed|quill|command|sign|compass|map|egg|spyglass|clock|grass|pickaxe-<tier> */
export function item(defs, name) {
  // 'cube.<top>.<side>': a block as a cube of the pack's tiles (look/items.js drawName for the band)
  if (name.startsWith('cube.')) { const [, t, s] = name.split('.'); if (tex('tile.' + t) && tex('tile.' + s)) return tileCube(defs, t, s) }
  // 'cube3.<top>.<left>.<right>': a block whose sides differ (the crafting table)
  if (name.startsWith('cube3.')) { const [, t, l, r] = name.split('.'); if (tex('tile.' + t) && tex('tile.' + l) && tex('tile.' + r)) return tileCube3(defs, t, l, r) }
  const ps = tex('item.' + name)
  // ps.k: picture pixels per GUI pixel (a rendered block icon is 32 px for a 16 px slot)
  if (ps) {
    const wrap = (id, inner) => { const k = ps.k || 1, ox = -((ps.w / k - 16) >> 1), oy = -((ps.h / k - 16) >> 1), tf = ((ox || oy ? `translate(${ox} ${oy}) ` : '') + (k > 1 ? `scale(${1 / k})` : '')).trim(); return `<g id="${id}"${tf ? ` transform="${tf}"` : ''}>${inner}</g>` }
    // (an animated item draws its later frames over frame 0, animOver; it has no painter's drawing, which would
    // stand in for the whole def, frames and all)
    const moving = !!(CLOCK && CLOCK.live && animFrames(ps))
    if (!IMG && !moving) defs.alt('it-' + name, (id) => wrap(id, texDrawPaint(ps))) // (the painter's drawing beside it)
    if (!moving) return defs.add('it-' + name, (id) => wrap(id, texDraw(ps)))
    // (frame 0 a def of its own: drawn first, and again last over the last frame as the loop closes)
    const f0 = defs.add('it0-' + name, (id) => `<g id="${id}">${texDraw(ps)}</g>`)
    return defs.add('it-' + name, (id) => wrap(id, `<use href="${f0}"/>` + animOver(defs, ps, f0)))
  }
  // the person chose OUR drawing for a block item: build it from our own tiles, not the game's
  const own = MINE.has('item.' + name), iso = (t, sd) => (own ? withoutTex(['tile.' + t, 'tile.' + sd], () => isoBlock(t, sd)) : isoBlock(t, sd))
  return defs.add('it-' + name, (id) => {
    if (name === 'dirt') return `<g id="${id}">${iso('dirt', 'dirt')}</g>`
    if (name === 'cobble') return `<g id="${id}">${iso('cobble', 'cobble')}</g>`
    // 'slab-<tile>-<h>': a part of a block, h of 8 px tall (the pile's smaller count)
    if (name.startsWith('slab-')) {
      const [, t, hs] = name.split('-'), h = Math.max(1, Math.min(8, Math.round(Number(hs)) || 8))
      const top = t === 'grass' ? 'grassTop' : t, side = t === 'grass' ? 'grassSide' : t
      const draw = () => isoSlab(top, side, h)
      return `<g id="${id}">${own ? withoutTex(['tile.' + top, 'tile.' + side], draw) : draw()}</g>`
    }
    if (own && (name === 'command' || name === 'commandBlock')) return `<g id="${id}">${iso('cmdTop', 'cmdSide')}</g>`
    if (own && name === 'grass') return `<g id="${id}">${iso('grassTop', 'grassSide')}</g>`
    if ((name === 'command' || name === 'commandBlock') && tex('tile.cmdTop') && tex('tile.cmdSide')) return `<g id="${id}">${isoBlock('cmdTop', 'cmdSide')}</g>`
    const tool = toolRows(name); if (tool) return `<g id="${id}">${pixels(tool, pickPal(name.slice(name.indexOf('-') + 1)))}</g>`
    if (name === 'grass') return `<g id="${id}">${isoBlock('grassTop', 'grassSide')}</g>`
    if (name === 'commandBlock') return `<g id="${id}">${isoBlock('cmdTop', 'cmdSide')}</g>`
    if (ITEMS[name]) return `<g id="${id}">${pixels(ITEMS[name], ITEM_PAL[name])}</g>`
    // Steve's blocks (look/items.js) as our own cubes, from the pack's tiles or ours (a tile we have no drawing for reads as stone)
    const cube = OWN_CUBE[name]; if (cube) return `<g id="${id}">${iso(cube[0], cube[1])}</g>`
    const g = genItem(name); if (g) return `<g id="${id}">${pixels(g.rows, g.pal)}</g>`
    throw Error('no item ' + name)
  })
}
/** A block as the game shows it in a slot, built from two of the pack's 16x16 tiles: the top face and the two side
 *  faces, each a <use> of the tile turned into place (the same rhombus and sides as isoBlock), the left side at .78 of
 *  the light and the right at .6, as isoBlock shades them. The tiles are usually in the picture already (the world draws
 *  the block), so a slot costs a few hundred characters, not the 2,000 to 5,000 of a rendered cube. Returns its href. */
export function tileCube(defs, top, side) {
  return defs.add('cube-' + top + '-' + side, (id) => {
    const t = texDef(defs, 'tile.' + top), s = texDef(defs, 'tile.' + side)
    return `<g id="${id}"><use href="${t}" transform="matrix(.5 .25 -.5 .25 8 0)"/><g transform="matrix(.5 .25 0 .5 0 4)"><use href="${s}"/><rect width="16" height="16" opacity=".22"/></g><g transform="matrix(.5 -.25 0 .5 8 8)"><use href="${s}"/><rect width="16" height="16" opacity=".4"/></g></g>`
  })
}
/** (the crafting table): a block whose two sides differ, as the game's slot shows it: its top, its left face and its
 *  right face, each a 16 x 16 tile of the pack, shaded as tileCube shades its sides. */
export function tileCube3(defs, top, left, right) {
  return defs.add('cube3-' + top + '-' + left + '-' + right, (id) => {
    const t = texDef(defs, 'tile.' + top), l = texDef(defs, 'tile.' + left), r = texDef(defs, 'tile.' + right)
    return `<g id="${id}"><use href="${t}" transform="matrix(.5 .25 -.5 .25 8 0)"/><g transform="matrix(.5 .25 0 .5 0 4)"><use href="${l}"/><rect width="16" height="16" opacity=".22"/></g><g transform="matrix(.5 -.25 0 .5 8 8)"><use href="${r}"/><rect width="16" height="16" opacity=".4"/></g></g>`
  })
}
/** Solid silhouette of an item (for glint masks). */
export function itemMask(defs, name) {
  const ps = tex('item.' + name)
  if (ps) return defs.add('mask-' + name, (id) => { const k = ps.k || 1, ox = -((ps.w / k - 16) >> 1), oy = -((ps.h / k - 16) >> 1), white = { ...ps, pal: ps.pal.map(() => '#ffffffff') }; return `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="16" height="16">${k > 1 ? `<g transform="translate(${ox} ${oy}) scale(${1 / k})">${texDraw(white)}</g>` : texDraw(white, ox, oy)}</mask>` })
  return defs.add('mask-' + name, (id) => {
    const rows = toolRows(name) || ITEMS[name] || genItem(name).rows
    const pal = {}; for (const r of rows) for (const ch of r) if (ch !== '.') pal[ch] = '#FFFFFF'
    return `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="16" height="16">${pixels(rows, pal)}</mask>`
  })
}
/** An inventory block: isometric cube from a top and side texture, 16x16, the way the game renders blocks in slots. */
export function isoBlock(top, side) {
  const tg = top === 'cmdTop' ? cmdTex() : texGrid(top), sg = side === 'cmdSide' ? cmdTex() : texGrid(side)
  const g = grid(16, 16, null)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const px = x + 0.5, py = y + 0.5
    // top rhombus centre (8,4): |px-8|/8 + |py-4|/4 <= 1
    const inTop = Math.abs(px - 8) / 8 + Math.abs(py - 4) / 4 <= 1
    if (inTop) {
      const u = ((px - 8) / 8 + (py - 4) / 4 + 1) / 2, v = ((py - 4) / 4 - (px - 8) / 8 + 1) / 2
      g[y][x] = tg[Math.min(15, Math.floor(v * 16))][Math.min(15, Math.floor(u * 16))]
      continue
    }
    if (px <= 8) { // left face: x 0..8, top edge y = 4 + px/2, height 8
      const t = py - (4 + px / 2); if (t >= 0 && t < 8.01 && px >= 0) { { const c = sg[Math.min(15, Math.floor(t * 2))][Math.min(15, Math.floor(px * 2))]; g[y][x] = c ? mix(c, 0.78) : null } }
    } else {
      const t = py - (8 - (px - 8) / 2); if (t >= 0 && t < 8.01) { { const c = sg[Math.min(15, Math.floor(t * 2))][Math.min(15, Math.floor((px - 8) * 2))]; g[y][x] = c ? mix(c, 0.6) : null } }
    }
  }
  return gridPaths(g)
}
/** A part of a block, as the game draws a slab in a slot: the full block's top face lowered by 8 - h px and its sides
 *  h px tall (h 1..8). The side keeps its own top rows, so a grass part keeps its green edge. */
export function isoSlab(top, side, h) {
  const tg = texGrid(top), sg = texGrid(side), s = 8 - h
  const g = grid(16, 16, null)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const px = x + 0.5, py = y + 0.5 - s
    const inTop = Math.abs(px - 8) / 8 + Math.abs(py - 4) / 4 <= 1
    if (inTop) { const u = ((px - 8) / 8 + (py - 4) / 4 + 1) / 2, v = ((py - 4) / 4 - (px - 8) / 8 + 1) / 2; g[y][x] = tg[Math.min(15, Math.floor(v * 16))][Math.min(15, Math.floor(u * 16))]; continue }
    if (px <= 8) { const t = py - (4 + px / 2); if (t >= 0 && t < h + 0.01) { const c = sg[Math.min(15, Math.floor(t * 2))][Math.min(15, Math.floor(px * 2))]; g[y][x] = c ? mix(c, 0.78) : null } }
    else { const t = py - (8 - (px - 8) / 2); if (t >= 0 && t < h + 0.01) { const c = sg[Math.min(15, Math.floor(t * 2))][Math.min(15, Math.floor((px - 8) * 2))]; g[y][x] = c ? mix(c, 0.6) : null } }
  }
  return gridPaths(g)
}
/** The game's tutorial toast (160x32 at full width): the frame from the pack's toast.tutorial when it is there, else
 *  ours; a 20x20 icon at 6,6 (the pack's toast.mouse, else `icon`), the title in dark purple and the line in black. */
export function tutorialToast(defs, x, y, title, line, icon, w = 160) {
  const r = (a, b, c, d, f) => rect(x + a, y + b, c, d, f)
  const frame = defs && tex('toast.tutorial') ? nine(defs, 'toast.tutorial', x, y, w, 32)
    : r(1, 0, w - 2, 32, '#000') + r(0, 1, w, 30, '#000') + r(1, 1, w - 2, 30, '#FFFFFF') + r(2, 2, w - 3, 29, '#555555') + r(2, 2, w - 4, 28, '#C6C6C6')
  const ic = defs && tex('toast.mouse') ? use(texDef(defs, 'toast.mouse'), x + (w < 30 ? 4 : 6), y + 6) : icon || ''
  return frame + ic + (title ? text(title, x + 30, y + 7, { defs, color: '#500050', shadow: false }) : '') + (line ? text(line, x + 30, y + 18, { defs, color: '#000000', shadow: false }) : '')
}
/** The tutorial's mouse icon (20x20), our own drawing in the game's style. */
export function mouseIcon(x, y) {
  const art = ['.......####.......', '.....##WWWW##.....', '....#WWW#WWWW#....', '....#WWW#WWWW#....', '....#RRR#WWWW#....', '....#RRR#WWWW#....', '....#########W#...', '....#WWWWWWWWW#...', '....#WWWWWWWWW#...', '....#WWWWWWWWW#...', '....#WWWWWWWWS#...', '....#WWWWWWWSS#...', '.....#WWWWWSS#....', '.....#SWWSSSS#....', '......##SSS##.....', '........###.......']
  return pixels(art, { '#': '#202020', W: '#E8E8E8', S: '#A8A8A8', R: '#E04040' }, x + 1, y + 2)
}
function cmdTex() {
  const r = rng(13)
  return Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return '#8A5A33'
    if (x >= 4 && x <= 11 && y >= 4 && y <= 11) return (x === 4 || y === 4 || x === 11 || y === 11) ? '#8C8C8C' : '#1E1E1E'
    return ['#C98A55', '#BB7C49', '#D39A66'][Math.floor(r() * 3)]
  }))
}

// ---------- HUD icons (9x9) ----------
export const HEART = ['.OO...OO.', 'OwhO.OffO', 'OhffOfffO', 'OfffffffO', 'OffffffdO', '.OffffdO.', '..OffdO..', '...OdO...', '....O....']
export const FOOD = ['....OOOO.', '...OhmmmO', '..OhmmmdO', '..OmmmmdO', '..OmmmddO', '.OwOdddO.', 'OwOOOOO..', 'OwwO.....', '.OO......']
export const BUBBLE = ['.........', '..oooo...', '.oWbbbo..', 'oWbbbbbo.', 'obbbbbbo.', 'obbbbbDo.', 'obbbbDDo.', '.oDDDDo..', '..oooo...']
const HEART_PAL = {
  red: { w: '#FFFFFF', h: '#FF8C8C', f: '#FF1313', d: '#B80000' },
  gold: { w: '#FFFFFF', h: '#FFF39A', f: '#F7C626', d: '#C58A00' },
  poison: { w: '#F2FFC8', h: '#C8E85A', f: '#94C21E', d: '#5E8410' },
  stale: { w: '#E0E0E0', h: '#BDBDBD', f: '#8E8E8E', d: '#626262' },
  frozen: { w: '#FFFFFF', h: '#D2F4FF', f: '#7CCBF2', d: '#3F88C2' }, // a stale reading: the game's frozen hearts
  white: { w: '#FFFFFF', h: '#FFFFFF', f: '#F2F2F2', d: '#D0D0D0' },
  poisonWhite: { w: '#FFFFFF', h: '#FBFFE8', f: '#E2F2B8', d: '#B8CF7E' }, // the lost part of a poisoned heart while it blinks
  // (the game's Wither: black hearts, and their pale form while one blinks; ours where the pack has none)
  withered: { w: '#9A9A9A', h: '#5A5A5A', f: '#2A2A2A', d: '#111111' },
  witheredWhite: { w: '#FFFFFF', h: '#E8E8E8', f: '#BDBDBD', d: '#8A8A8A' },
}
/** A container shape: black outline, dark translucent inside. */
function containerOf(rows, edge = '#000000') {
  const pal = {}; for (const r of rows) for (const ch of r) if (ch !== '.' && ch !== 'O') pal[ch] = '#000000@.55'
  pal.O = edge
  return pixels(rows, pal)
}
function fillOf(rows, pal) { const p = { ...pal }; delete p.O; return pixels(rows, p) }
/** Our heart kinds -> the game's sprites (names.mjs). stale has no game icon: it stays ours (the band draws frozen now). */
export const HEART_TEX = { box: 'heart.container', boxWhite: 'heart.containerBlinking', red: 'heart.full', redHalf: 'heart.half', gold: 'heart.absorbingFull', goldHalf: 'heart.absorbingHalf', poison: 'heart.poisonedFull', poisonHalf: 'heart.poisonedHalf', white: 'heart.fullBlinking', whiteHalf: 'heart.halfBlinking', frozen: 'heart.frozenFull', frozenHalf: 'heart.frozenHalf', poisonWhite: 'heart.poisonedFullBlinking', poisonWhiteHalf: 'heart.poisonedHalfBlinking', withered: 'heart.witheredFull', witheredHalf: 'heart.witheredHalf', witheredWhite: 'heart.witheredFullBlinking', witheredWhiteHalf: 'heart.witheredHalfBlinking' }
export const FOOD_TEX = { box: 'food.empty', full: 'food.full', half: 'food.half', hunger: 'food.fullHunger', hungerHalf: 'food.halfHunger', hungerBox: 'food.emptyHunger' }
/** Each kind is defined in <defs> only when the band uses it (a getter per kind): an unused sprite costs nothing. */
function lazy(make, tx) {
  const ids = {}
  for (const k of Object.keys(make)) Object.defineProperty(ids, k, { enumerable: true, get: () => (tx[k] && tex(tx[k]) ? texDef(ids.__defs, tx[k]) : make[k]()) })
  return ids
}
export function heartDefs(defs) {
  const half = () => defs.add('hhalf', (id) => `<clipPath id="${id}"><rect x="0" y="0" width="5" height="9"/></clipPath>`)
  const make = { box: () => defs.add('hbox', (id) => `<g id="${id}">${containerOf(HEART)}</g>`), boxWhite: () => defs.add('hboxw', (id) => `<g id="${id}">${containerOf(HEART, '#FFFFFF')}</g>`) }
  for (const k of Object.keys(HEART_PAL)) {
    make[k] = () => defs.add('h-' + k, (id) => `<g id="${id}">${fillOf(HEART, HEART_PAL[k])}</g>`)
    make[k + 'Half'] = () => { const h = half(); return defs.add('hh-' + k, (id) => `<g id="${id}" clip-path="url(${h})">${fillOf(HEART, HEART_PAL[k])}</g>`) }
  }
  const ids = lazy(make, HEART_TEX); Object.defineProperty(ids, '__defs', { value: defs }); return ids
}
export function foodDefs(defs) {
  const pal = { h: '#E8A060', m: '#B9672E', d: '#7C3A12', w: '#F1E9DC' }
  const hp = { h: '#C8D08A', m: '#8E9A3C', d: '#59621E', w: '#D9DDB8' } // the Hunger effect's green food
  const gp = { h: '#BDBDBD', m: '#8E8E8E', d: '#626262', w: '#D8D8D8' } // stale: grey
  const half = () => defs.add('fhalf', (id) => `<clipPath id="${id}"><rect x="4" y="0" width="5" height="9"/></clipPath>`)
  const halfOf = (name, p) => () => { const h = half(); return defs.add(name, (id) => `<g id="${id}" clip-path="url(${h})">${fillOf(FOOD, p)}</g>`) }
  const make = {
    box: () => defs.add('fbox', (id) => `<g id="${id}">${containerOf(FOOD)}</g>`),
    full: () => defs.add('f-full', (id) => `<g id="${id}">${fillOf(FOOD, pal)}</g>`), half: halfOf('f-half', pal),
    stale: () => defs.add('f-stale', (id) => `<g id="${id}">${fillOf(FOOD, gp)}</g>`), staleHalf: halfOf('f-staleh', gp),
    hunger: () => defs.add('f-hunger', (id) => `<g id="${id}">${fillOf(FOOD, hp)}</g>`), hungerHalf: halfOf('f-hungerh', hp),
    hungerBox: () => defs.add('fbox-h', (id) => `<g id="${id}">${containerOf(FOOD, '#28340C')}</g>`),
  }
  const ids = lazy(make, FOOD_TEX); Object.defineProperty(ids, '__defs', { value: defs }); return ids
}
export function bubbleDef(defs) {
  if (tex('air.full')) return texDef(defs, 'air.full')
  return defs.add('bub', (id) => `<g id="${id}">${pixels(BUBBLE, { o: '#13348C', b: '#4C86EE', D: '#2E5CC8', W: '#FFFFFF' })}</g>`)
}
/** The empty bubble: shown for a moment where a cache bubble has just gone. */
export function bubbleEmptyDef(defs) {
  if (tex('air.empty')) return texDef(defs, 'air.empty')
  return defs.add('bubempty', (id) => `<g id="${id}">${pixels(BUBBLE, { o: '#13348C', b: '#000000@.35', D: '#000000@.35', W: '#9CC6FF@.6' })}</g>`)
}
export function bubblePopDef(defs) {
  if (tex('air.bursting')) return texDef(defs, 'air.bursting')
  return defs.add('bubpop', (id) => `<g id="${id}">${pixels(['.........', '.O.....O.', '..O...O..', '.........', '.........', '.........', '..O...O..', '.O.....O.', '.........'], { O: '#9CC6FF' })}</g>`)
}

// ---------- status effect frame (24x24) ----------
export function effectFrame(x, y, ambient = false, defs = null) {
  const en = ambient ? 'effect.backgroundAmbient' : 'effect.background'
  if (defs && tex(en)) return use(texDef(defs, en), x, y)
  // the game's effect background: notched black edge, a light bevel top-left, a dark bevel bottom-right
  const [face, hi, lo] = ambient ? ['#7F9BB3', '#C4DCEE', '#45607A'] : ['#C6C6C6', '#FFFFFF', '#555555']
  const r = (a, b, c, d, f) => rect(x + a, y + b, c, d, f)
  return r(2, 0, 20, 1, '#000') + r(2, 23, 20, 1, '#000') + r(0, 2, 1, 20, '#000') + r(23, 2, 1, 20, '#000') +
    r(1, 1, 1, 1, '#000') + r(22, 1, 1, 1, '#000') + r(1, 22, 1, 1, '#000') + r(22, 22, 1, 1, '#000') +
    r(2, 1, 20, 22, face) + r(1, 2, 22, 20, face) +
    r(2, 1, 19, 1, hi) + r(1, 2, 1, 19, hi) + r(2, 2, 1, 1, hi) +
    r(3, 22, 19, 1, lo) + r(22, 3, 1, 19, lo) + r(21, 21, 1, 1, lo)
}

// ---------- status effect icons (18x18, the game's mob_effect size; centred in the 24x24 frame at +3) ----------
// Game set: the pack's mob.<name>. Mine: our own 16x16 drawings, placed 1 px in so they sit like the game's.
const FX_HEART = ['................', '................', '..oooo....oooo..', '.ohhffo..offffo.', 'ohhffffoofffffdo', 'ohffffffffffffdo', 'offfffffffffffdo', 'offfffffffffffdo', '.offfffffffffdo.', '..offfffffffdo..', '...offfffffdo...', '....offfffdo....', '.....offfdo.....', '......ofdo......', '.......oo.......', '................']
const FX_PAL = {
  poison: { o: '#1E2A06', h: '#EEFF9A', f: '#A6C21E', d: '#6A7E10' },
  absorption: { o: '#4A3200', h: '#FFF6B0', f: '#F7C626', d: '#C58A00' },
  regeneration: { o: '#4A0F2A', h: '#FFC8E4', f: '#F06AAE', d: '#B83A7A' },
  hunger: { o: '#22280E', h: '#D9DDB8', f: '#8E9A3C', d: '#59621E', b: '#E8E2CC' },
  luck: { o: '#0E3A12', h: '#A8F08A', f: '#3FAF3A', d: '#2A8228', s: '#6E9A2E' },
  waterBreathing: { o: '#0B2A5A', h: '#E6F4FF', f: '#4F8FE0', d: '#2E5FA8', w: '#9CC6FF' },
  // (ours where the pack has no mob_effect picture: a gold pickaxe for Haste, chevrons for Speed, an eye for Night Vision)
  haste: { o: '#3A2A00', h: '#FFF39A', f: '#E8B91A', d: '#9A7414', s: '#7A5A30' },
  speed: { o: '#0E2440', h: '#D8F0FF', f: '#7CC8F0', d: '#3E86C0' },
  nightVision: { o: '#0A1240', h: '#E6EEFF', f: '#4F6FE0', d: '#24358C', p: '#0A0A1E' },
}
function fxRows(name) {
  if (name === 'absorption' || name === 'regeneration') return FX_HEART
  const g = grid(16, 16)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let c = null
    if (name === 'poison') { // three round bubbles of our own, each with a light spot
      for (const [cx, cy, r] of [[5.5, 10, 3.9], [12, 3.5, 2.1], [12.5, 10.5, 1.5]]) { const q = Math.hypot(x - cx, y - cy); if (q < r) { c = x === Math.round(cx - r / 2) && y === Math.round(cy - r / 2) ? 'h' : x > cx && y > cy ? 'd' : 'f'; break } }
    } else if (name === 'waterBreathing') { // one big air bubble: a ring with a light spot (the cache is warm)
      const q = Math.hypot(x - 7.5, y - 7.5)
      if (q < 6.6) c = q > 5.2 ? (x + y > 17 ? 'd' : 'f') : (x >= 4 && x <= 5 && y >= 4 && y <= 5) ? 'h' : (x === 6 && y === 4) ? 'h' : 'w'
    } else if (name === 'hunger') { // a drumstick
      const m = ((x - 9) / 4.6) ** 2 + ((y - 6) / 4.2) ** 2
      if (m < 1) c = m < 0.25 && x < 9 && y < 6 ? 'h' : x + y > 18 ? 'd' : 'f'
      else if ((x >= 2 && x <= 6 && y >= 9 && y <= 13 && Math.abs((x - 2) - (13 - y)) <= 1) || (x === 1 && (y === 12 || y === 13)) || (y === 14 && (x === 2 || x === 3))) c = 'b'
    } else if (name === 'haste') { // a pickaxe: its head an arc, its handle a diagonal
      if (Math.abs(Math.hypot(x - 8, y - 9) - 6.5) < 1 && y < 7) c = y < 4 ? 'h' : 'f'
      else if (x + y === 15 && x >= 4 && x <= 10) c = 's'
      else if (x + y === 16 && x >= 5 && x <= 10) c = 'd'
    } else if (name === 'speed') { // two chevrons
      for (const ox of [3, 8]) { const dy = Math.abs(y - 7.5); if (y >= 3 && y <= 12 && (x - ox === Math.round(4.5 - dy) || x - ox === Math.round(4.5 - dy) + 1)) c = x - ox === Math.round(4.5 - dy) ? 'h' : 'f' }
    } else if (name === 'nightVision') { // an eye
      const m = ((x - 7.5) / 6.5) ** 2 + ((y - 7.5) / 3.6) ** 2, q = Math.hypot(x - 7.5, y - 7.5)
      if (m < 1) c = q < 1.6 ? 'p' : q < 3.2 ? (x < 7 && y < 7 ? 'h' : 'f') : y < 7 ? 'h' : 'd'
    } else if (name === 'luck') { // a four-leaf clover
      for (const [cx, cy] of [[4.8, 4.3], [10.2, 4.3], [4.8, 9.7], [10.2, 9.7]]) { const d = Math.hypot(x - cx, y - cy); if (d < 2.75) { c = d < 1.1 && cx < 7 && cy < 7 ? 'h' : cx > 7 && cy > 7 ? 'd' : 'f'; break } }
      if (!c && (x === 7 || x === 8) && (y === 6 || y === 7)) c = 'f'
      if (!c && y >= 12 && y <= 14 && x === 8 + (y - 12)) c = 's'
    }
    if (c) g[y][x] = c
  }
  return gridRows(outline(g))
}
/** The effects the band can show, by the game's own names. */
export const EFFECTS = ['poison', 'absorption', 'regeneration', 'hunger', 'luck', 'haste', 'speed', 'nightVision']
/** An effect icon (18x18 box) by name: the pack's mob.<name> when present, else our drawing. Returns an href. */
export function effectIcon(defs, name) {
  const s = tex('mob.' + name)
  if (s) return texDef(defs, 'mob.' + name, s)
  return defs.add('fx-' + name, (id) => `<g id="${id}">${pixels(fxRows(name), FX_PAL[name] || FX_PAL.luck, 1, 1)}</g>`)
}

// ---------- the offhand slot, left of the hotbar (29x24, as the game's hotbar_offhand_left; the box is x 0-21, y 1-22) ----------
export function offhandSlot(defs, x, y) {
  if (defs && tex('hotbar.offhandLeft')) return use(texDef(defs, 'hotbar.offhandLeft'), x, y)
  // ours: one cell of our hotbar (black edge, grey frame, dark see-through floor), on the hotbar's line
  const bx = x, by = y + 1
  return `<path fill="#000" fill-opacity=".85" d="M${bx} ${by}h22v22h-22zM${bx + 1} ${by + 1}v20h20v-20z" fill-rule="evenodd"/>` +
    `<path fill="#8B8B8B" fill-opacity=".95" d="M${bx + 1} ${by + 1}h20v20h-20zM${bx + 2} ${by + 2}v18h18v-18z" fill-rule="evenodd"/>` +
    rect(bx + 1, by + 1, 20, 1, '#C6C6C6') + rect(bx + 1, by + 20, 20, 1, '#555') +
    `<path fill="#000" fill-opacity=".55" d="M${bx + 2} ${by + 2}h18v18h-18z"/>`
}

// ---------- screen parts: tabs, statistics column icons, inventory effect bars ----------
/** What the loaded pack is, for the Textures page: { label, count } or null (Mine). */
export const packInfo = () => (PACK ? { label: (PACK.source && PACK.source.label) || 'your game', count: Object.keys(PACK.sprites || {}).length } : null)
/** A tab of a tab bar (the game's TabButton: widget/tab, 2 px edges, no bottom edge). state: 'normal' | 'hover' | 'selected'.
 *  Text: white when selected (with a 1 px underline), #A0A0A0 otherwise, 3 px lower. */
export function tab(defs, x, y, w, label, state = 'normal', h = 24) {
  const sel = state === 'selected', tn = sel ? 'widget.tabSelected' : state === 'hover' ? 'widget.tabHighlighted' : 'widget.tab'
  const frame = defs.add(`tf${tex(tn) ? 'G' : 'm'}-${state}-${w}x${h}`, (id) => {
    if (tex(tn)) return `<g id="${id}">${nine(defs, tn, 0, 0, w, h)}</g>`
    // ours: the stone button face with a black edge on three sides; the selected tab is lighter and open at the bottom
    const face = stoneFace(defs, sel ? 'hover' : 'normal'), edge = state === 'hover' ? '#FFFFFF' : '#000000'
    const hi = sel ? '#C8C8C8' : '#8E8E8E', lo = sel ? '#6A6A6A' : '#404040'
    return `<g id="${id}">${rect(0, 0, w, h, edge)}<rect x="1" y="1" width="${w - 2}" height="${h - 1}" fill="url(${face})"${sel ? '' : ' fill-opacity=".72"'}/>${rect(1, 1, w - 2, 1, hi)}${rect(1, 2, 1, h - 2, hi)}${rect(w - 2, 2, 1, h - 2, lo)}${sel ? '' : rect(0, h - 1, w, 1, '#000')}</g>`
  })
  const color = sel ? C.white : C.disabledText, tw = Math.min(textWidth(label), w - 4), ty = y + (sel ? 0 : 3) + Math.floor((h - (sel ? 0 : 3) - 8) / 2)
  let s = use(frame, x, y) + text(label, x + Math.floor(w / 2), ty, { defs, align: 'center', color })
  if (sel) s += rect(x + Math.floor((w - tw) / 2), y + h - 2, tw, 1, color)
  return s
}
/** The 18x18 column header behind a statistics icon. */
export function statHeader(defs) {
  if (tex('stat.header')) return texDef(defs, 'stat.header')
  return defs.add('stathead', (id) => `<g id="${id}">${rect(0, 0, 18, 18, '#8B8B8B')}${rect(0, 0, 17, 1, '#FFFFFF')}${rect(0, 1, 1, 16, '#FFFFFF')}${rect(1, 17, 17, 1, '#373737')}${rect(17, 1, 1, 16, '#373737')}</g>`)
}
/** Statistics column icons by the game's names (stat.blockMined, stat.itemCrafted, stat.itemUsed, stat.itemBroken,
 *  stat.itemPickedUp, stat.itemDropped, stat.sortUp, stat.sortDown): the pack's 18x18 sprite, else ours (an item of
 *  our kit 1 px in, or a small arrow for the sort marks). Returns an href placed at the header's x, y. */
const STAT_MINE = { 'stat.blockMined': 'quill', 'stat.itemCrafted': 'bookquill', 'stat.itemPickedUp': 'book', 'stat.itemUsed': 'pickaxe-iron', 'stat.itemDropped': 'bucket' }
export function statIcon(defs, name) {
  const s = tex(name); if (s) return texDef(defs, name, s)
  if (STAT_MINE[name]) { const it = item(defs, STAT_MINE[name]); return defs.add('st-' + name, (id) => `<g id="${id}">${use(it, 1, 1)}</g>`) }
  if (name === 'stat.itemBroken') return defs.add('st-broken', (id) => `<g id="${id}">${pixels(['oo......oo', 'oRo....oRo', '.oRo..oRo.', '..oRooRo..', '...oRRo...', '...oRRo...', '..oRooRo..', '.oRo..oRo.', 'oRo....oRo', 'oo......oo'], { o: '#3A0000', R: '#FF5555' }, 4, 4)}</g>`)
  const up = name === 'stat.sortUp'
  return defs.add('st-' + name, (id) => `<g id="${id}">${pixels(up ? ['...o...', '..ooo..', '.ooooo.', 'ooooooo'] : ['ooooooo', '.ooooo.', '..ooo..', '...o...'], { o: '#FFFFFF' }, 10, 13)}</g>`)
}
/** An active effect in the inventory, the game's large bar (120x32; ambient = the bluish frame): icon 18x18 at +7,+7,
 *  name in white at +28,+6, the time in grey at +28,+16. icon: an href (effectIcon, or an item placed 1 px in). */
export function effectBar(defs, x, y, o = {}) {
  const w = o.w || 120, bn = o.ambient ? 'effect.inventoryBackgroundAmbient' : 'effect.inventoryBackground'
  // ours: a dark plate with a notched black edge and a grey bevel, like the game's (white words must read on it)
  const [face, hi, lo] = o.ambient ? ['#1E3248', '#6E8FB0', '#0F1B28'] : ['#2B2B2B', '#7A7A7A', '#161616']
  // the plate is defined once per size and kind and placed with <use>
  const frame = defs.add(`eb${tex(bn) ? 'G' : 'm'}-${o.ambient ? 'a' : 'n'}-${w}`, (id) => `<g id="${id}">${tex(bn) ? nine(defs, bn, 0, 0, w, 32) : rect(1, 0, w - 2, 32, '#000') + rect(0, 1, w, 30, '#000') + rect(1, 1, w - 2, 30, face) + rect(1, 1, w - 3, 1, hi) + rect(1, 2, 1, 28, hi) + rect(2, 30, w - 3, 1, lo) + rect(w - 2, 2, 1, 28, lo)}</g>`)
  let s = use(frame, x, y)
  if (o.icon) s += use(o.icon, x + 7 + (o.itemIcon ? 1 : 0), y + 7 + (o.itemIcon ? 1 : 0))
  if (w > 32) s += text(o.name || '', x + 28, y + 6, { defs }) + text(o.timer || '', x + 28, y + 16, { defs, color: '#7F7F7F' })
  return s
}

/** A standalone SVG with crisp pixels. body is GUI px; shown at scale. */
export function svgDoc(w, h, scale, defs, body, extra = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges"${extra ? ' ' + extra : ''}>${defs.toString()}${body}</svg>`
}

// ---------- sky bodies (32x32 frames, like the game's files; the band scales them: sun 0.75, moon 0.5) ----------
/** The eight moon phases in the game's order (day mod 8). */
export const MOON_PHASES = ['Full', 'WaningGibbous', 'ThirdQuarter', 'WaningCrescent', 'New', 'WaxingCrescent', 'FirstQuarter', 'WaxingGibbous']
// Our moon: a 16x16 square; lit columns by phase (waning = lit on the left, waxing = lit on the right).
const MOON_LIT = { Full: [0, 16], WaningGibbous: [0, 12], ThirdQuarter: [0, 8], WaningCrescent: [0, 4], New: [0, 0], WaxingCrescent: [12, 16], FirstQuarter: [8, 16], WaxingGibbous: [4, 16] }
/** Sun or a moon phase: 'sun' | one of MOON_PHASES. The pack's sprite when present, else our drawing. Returns an href. */
export function skyBody(defs, which) {
  const name = which === 'sun' ? 'sky.sun' : 'sky.moon' + which
  const s = tex(name) || (which === 'Full' && tex('sky.moon'))
  if (s) return texDef(defs, name, s)
  if (which === 'sun') return defs.add('m-sun', (id) => `<g id="${id}"><rect x="8" y="8" width="16" height="16" fill="#FFF3A0"/><rect x="11" y="11" width="10" height="10" fill="#FFFFFF"/></g>`)
  const [a, b] = MOON_LIT[which] || MOON_LIT.Full
  return defs.add('m-moon' + which, (id) => {
    let g = `<rect x="8" y="8" width="16" height="16" fill="#3A4152" fill-opacity=".35"/>`
    if (b > a) {
      g += `<rect x="${8 + a}" y="8" width="${b - a}" height="16" fill="#E6ECF5"/>`
      for (const [x, y, w] of [[3, 3, 3], [10, 5, 2], [5, 10, 2], [11, 11, 3]]) { const x0 = Math.max(x, a), x1 = Math.min(x + w, b); if (x1 > x0) g += `<rect x="${8 + x0}" y="${8 + y}" width="${x1 - x0}" height="${w}" fill="#B8C2D2"/>` }
    }
    return `<g id="${id}">${g}</g>`
  })
}
