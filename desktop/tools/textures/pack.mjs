// Pure helpers for using an imported texture pack (no DOM, no Node API). The kit calls these:
// imported first, our own drawing as the fallback.
//
// Pack v2 (lossless): every sprite keeps all its colours. A pixel is one character of ALPHA (up to 91 colours)
// or two (cpp: 2, up to 8,281). '.' (or '..') is transparent. v1 packs (base-36, at most 36 colours) read unchanged,
// because ALPHA starts with the same 36 characters.
export const ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%&()*+,-/:;<=>?@[]^_{|}~\'`'
export const PACK_VERSION = 2
const AI = new Map([...ALPHA].map((c, i) => [c, i]))

/** Validate and return a pack (object or JSON string). Reads v1 and v2; throws on anything else. */
export function loadPack(json) {
  const p = typeof json === 'string' ? JSON.parse(json) : json
  if (!p || (p.v !== 1 && p.v !== 2) || typeof p.sprites !== 'object') throw new Error('not a Hungerbar texture pack (v1 or v2)')
  return p
}
export const has = (pack, name) => !!(pack && pack.sprites && pack.sprites[name])

/** The index of pixel token t ('.'/'..' = -1). */
export const tokenIndex = (t) => (t[0] === '.' ? -1 : t.length === 1 ? AI.get(t) : AI.get(t[0]) * ALPHA.length + AI.get(t[1]))
/** One row as tokens (cpp chars each). */
export function tokens(row, cpp = 1) { if (cpp === 1) return [...row]; const o = []; for (let i = 0; i < row.length; i += cpp) o.push(row.slice(i, i + cpp)); return o }
/** A sprite as a grid of palette indices (-1 = transparent). */
const IX = new WeakMap()
export function indices(s) {
  let g = IX.get(s)
  if (!g) { g = s.rows.map((r) => tokens(r, s.cpp || 1).map(tokenIndex)); IX.set(s, g) }
  return g
}
/** A sub-rectangle of a sprite as a new sprite (same palette, same encoding). Lossless. */
export function cropSprite(s, x, y, w, h) {
  const c = s.cpp || 1
  const rows = s.rows.slice(y, y + h).map((r) => r.slice(x * c, (x + w) * c))
  return { w, h, pal: s.pal, rows, ...(c > 1 ? { cpp: c } : {}) }
}

/** '#rrggbbaa' -> fill attributes. */
export function fillAttr(c) {
  const a = parseInt(c.slice(7, 9), 16)
  return a === 255 || Number.isNaN(a) ? `fill="${c.slice(0, 7)}"` : `fill="${c.slice(0, 7)}" fill-opacity="${+(a / 255).toFixed(3)}"`
}

/** Index grid (rows of palette indices, -1 transparent) -> one <path> per colour, runs merged. */
export function indexSvg(g, pal, ox = 0, oy = 0) {
  const d = pal.map(() => '')
  g.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const v = row[x]
      if (v < 0) { x++; continue }
      let n = 1; while (row[x + n] === v) n++
      d[v] += `M${ox + x} ${oy + y}h${n}v1h-${n}z`
      x += n
    }
  })
  return d.map((s, i) => (s ? `<path ${fillAttr(pal[i])} d="${s}"/>` : '')).join('')
}
/** Encoded rows (strings, cpp chars per pixel) -> paths. */
export const gridSvg = (rows, pal, ox = 0, oy = 0, cpp = 1) => indexSvg(rows.map((r) => tokens(r, cpp).map(tokenIndex)), pal, ox, oy)
/** A whole sprite's paths at its own origin. */
export const spritePaths = (s, ox = 0, oy = 0) => indexSvg(indices(s), s.pal, ox, oy)

/** A sprite as an SVG fragment at x,y (GUI px), optionally scaled. Returns '' if the pack lacks it. */
export function spriteSvg(pack, name, { x = 0, y = 0, scale = 1 } = {}) {
  const s = pack && pack.sprites[name]
  if (!s) return ''
  const body = spritePaths(s)
  const t = (x || y ? `translate(${x} ${y})` : '') + (scale !== 1 ? ` scale(${scale})` : '')
  return t ? `<g transform="${t.trim()}">${body}</g>` : `<g>${body}</g>`
}

/** Expand a sprite to w x h as encoded rows. Nine-slice: corners kept, edges and centre tiled (or stretched if the
 *  pack says so). A sprite with no nine data is tiled. */
export function nineRows(s, w, h) {
  const c = s.cpp || 1, src = s.rows.map((r) => tokens(r, c))
  if (!s.nine || !s.nine.border) return Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => src[j % s.h][i % s.w]).join(''))
  const { l, t, r, b } = s.nine.border
  const sw = s.w, sh = s.h, iw = Math.max(1, sw - l - r), ih = Math.max(1, sh - t - b)
  const map = (v, size, lo, hi, srcN, slo, inner, stretch) => {
    if (v < lo) return v
    if (v >= size - hi) return srcN - (size - v)
    const k = v - lo, span = size - lo - hi
    return slo + (stretch ? Math.min(inner - 1, Math.floor((k * inner) / span)) : k % inner)
  }
  const out = []
  const tl = Math.min(t, h >> 1), ll = Math.min(l, w >> 1)
  for (let y = 0; y < h; y++) {
    const sy = map(y, h, tl, Math.min(b, h - tl), sh, t, ih, s.nine.stretch)
    let row = ''
    for (let x = 0; x < w; x++) row += src[sy][map(x, w, ll, Math.min(r, w - ll), sw, l, iw, s.nine.stretch)]
    out.push(row)
  }
  return out
}
/** A nine-slice sprite drawn at w x h GUI px (as plain paths; the kit uses its own <use>-based placement). */
export function nineSliceSvg(pack, name, w, h, { x = 0, y = 0 } = {}) {
  const s = pack && pack.sprites[name]
  if (!s) return ''
  return `<g${x || y ? ` transform="translate(${x} ${y})"` : ''}>${gridSvg(nineRows(s, w, h), s.pal, 0, 0, s.cpp || 1)}</g>`
}

// ---------- text with the pack's font ----------
export const glyphAdvance = (pack, ch) => { const g = pack.font && (pack.font.glyphs[ch] || pack.font.glyphs['?']); return ch === ' ' ? 4 : g ? g.adv : 6 }
export const textWidth = (pack, s) => [...String(s)].reduce((a, ch) => a + glyphAdvance(pack, ch), 0) - (String(s).length ? 1 : 0)
/** Glyph rows of a string as one path per colour; shadow at +1,+1 in the colour at a quarter brightness. */
export function textSvg(pack, s, x, y, { color = '#FFFFFF', shadow = true } = {}) {
  if (!pack.font) return ''
  let d = '', cx = 0
  for (const ch of String(s)) {
    const g = pack.font.glyphs[ch] || pack.font.glyphs['?']
    if (g) g.rows.forEach((row, j) => { let i = 0; while (i < row.length) { if (row[i] !== '1') { i++; continue } let n = 1; while (row[i + n] === '1') n++; d += `M${cx + i} ${j}h${n}v1h-${n}z`; i += n } })
    cx += glyphAdvance(pack, ch)
  }
  const sh = shadow ? '#' + [1, 3, 5].map((i) => Math.floor(parseInt(color.slice(i, i + 2), 16) / 4).toString(16).padStart(2, '0')).join('') : null
  return `<g transform="translate(${x} ${y})">${sh ? `<path fill="${sh}" transform="translate(1 1)" d="${d}"/>` : ''}<path fill="${color}" d="${d}"/></g>`
}

/** A standalone crisp SVG document around a body (GUI px, shown at scale). */
export const svgDoc = (w, h, scale, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${body}</svg>`
