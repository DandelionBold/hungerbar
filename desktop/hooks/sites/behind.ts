// What lies behind the bar over the prompt. The app draws a light box there and shades the window's foot behind it, and no
// setting of a mod reaches either; but a mod's own picture may reach past the edges of its place. So with the world behind
// the chat the bar brings the same piece of that world with it, as large as the app's box, and the box is gone. Bar Glass
// is the black over it.
//
// The piece is the very picture the window shows, cut to the bar's place: the phantoms, Steve walking home, the
// fireworks, the snow, whatever is there. Every motion in that picture counts from the moment it was drawn, so the piece,
// which comes a little later, has each one moved on by as much: what flies past the bar flies on behind it.
import * as K from '../look/kit.js'
import { windowLayout } from '../look/world.js'
import type { Options } from '../options.ts'

/** The app's box round the band's picture, CSS px, measured in two pictures of his window: 768 wide over a place of 743,
 *  14 above and below; and how far its foot stands above the window's with one line in the prompt. */
export const BOX_X = 12.5, BOX_Y = 14, BOX_UP = 92
/** (a pixel more each way, so no light edge is left) */
export const REACH_X = BOX_X + 1, REACH_Y = BOX_Y + 1
/** A piece is kept this long at most: the sky in it goes on by itself (look/hud.js skyLayer holds the next 20 minutes). */
export const KEEP_MS = 5 * 60_000
/** The band is asked for again because of the world behind it at most this often. */
export const ASK_MS = 1500

/** How much of the world shows beside the bar, through the app's shade of the chat: measured .22 at Glass 50% (a white flake
 *  of the snow there), which two shades of the glass come to. Pure. */
export function through(veil: unknown): number {
  const v = Number(veil)
  return Math.pow(1 - Math.max(0, Math.min(100, Number.isFinite(v) ? v : 50)) / 100, 2.18)
}
/** From this Bar Glass on the piece wears the chat's shade in full, so it is one with the chat round it; under it the shade
 *  goes with the glass, and at 0% nothing lies over the world: what flies behind the bar is as clear as beside the chat. */
const FULL = 0.4
/** The black over the piece: the app's shade and Bar Glass (the world's own wash is in the picture). Pure. */
export function darkOver(o: Pick<Options, 'veil' | 'barGlass'>): number {
  const glass = Math.max(0, Math.min(100, Number(o.barGlass))) / 100
  return 1 - (1 - (1 - through(o.veil)) * Math.min(1, glass / FULL)) * (1 - glass)
}
/** What to add at the piece's edges so a clear one goes over into the chat's shade softly (0: it is as dark already). Pure. */
export const edgeOver = (o: Pick<Options, 'veil' | 'barGlass'>): number => { const d = darkOver(o), t = through(o.veil); return d >= 1 - t ? 0 : 1 - t / (1 - d) }
/** (how wide that edge is, CSS px: it stays in the app's margin round the hearts) */
const EDGE = 14

/** Does the bar bring its piece of the world? Only over the chat's clear looks: the browns are one solid colour there. */
export const bringsSky = (o: Pick<Options, 'backdrop' | 'ground' | 'chatLook'>): boolean => o.backdrop === 'world' && o.ground === 'world' && (o.chatLook === 'chat' || o.chatLook === 'boxes') && !K.lightRules()

/** A picture's motions `ms` further on: every delay that much earlier (each motion in it is a CSS animation: a delay of its
 *  own, or the second time of the short form). Pure. */
export function later(source: string, ms: number): string {
  const by = Math.round(ms) / 1000
  if (!(Math.abs(by) >= 0.02)) return source
  const moved = (s: string) => `${+(Number(s) - by).toFixed(3)}s`
  return source
    .replace(/animation-delay:([^;}"]+)/g, (_, v: string) => `animation-delay:${v.replace(/(-?[\d.]+)s/g, (_t, s: string) => moved(s))}`)
    .replace(/animation:([^;}"]+)/g, (_, v: string) => {
      let n = 0
      return `animation:${v.replace(/(,(?![^(]*\)))|(^|\s)(-?[\d.]+)s(?=[\s,]|$)/g, (t: string, comma: string | undefined, gap: string, s: string) => {
        if (comma) { n = 0; return t }
        return ++n === 2 ? `${gap}${moved(s)}` : t
      })}`
    })
}

/** The elements at the top of a piece of an Svg, each with its tag, its opening tag's words and what is inside it. Pure. */
type Part = { tag: string; attrs: string; inner: string; text: string }
function partsOf(body: string): Part[] {
  const out: Part[] = [], tags = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g
  let deep = 0, from = 0, inside = 0, tag = '', attrs = ''
  for (let m = tags.exec(body); m; m = tags.exec(body)) {
    if (!m[1]) {
      if (deep === 0) { from = m.index; inside = tags.lastIndex; tag = m[2]!; attrs = m[3]! }
      if (!m[4]) { deep++; continue }
      if (deep > 0) continue
    } else if (--deep > 0) continue
    out.push({ tag, attrs, inner: m[1] ? body.slice(inside, m.index) : '', text: body.slice(from, tags.lastIndex) })
  }
  return out
}
/** (what is drawn beside its own place reaches this far from it, picture px) */
const NEAR = 130
/** The body of a picture without what can never be seen in a window x0 to x1 wide whose foot is at y1: what stands still
 *  beside it or under it (the farm, the house, the ground), and the drawings only that used. What moves across stays, and
 *  whatever this cannot place. The house and the farm would cost as much again as the whole piece. Pure. */
export function near(body: string, x0: number, x1: number, y1: number): string {
  // the motions that carry a thing across: their names, and the classes that have them
  const across = new Set<string>()
  for (const m of body.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^}]*\})*)\}/g)) if ([...m[2]!.matchAll(/translateX?\((-?[\d.]+)px/g)].some((t) => Math.abs(Number(t[1])) > 40)) across.add(m[1]!)
  for (const m of body.matchAll(/\.([\w-]+)\{[^}]*animation(?:-name)?:([\w-]+)/g)) if (across.has(m[2]!)) across.add(m[1]!)
  const crosses = (t: string) => [...t.matchAll(/class="([^"]+)"|animation(?:-name)?:([\w-]+)/g)].some((m) => (m[1] ?? m[2])!.split(' ').some((c) => across.has(c)))
  const num = (attrs: string, k: string) => { const m = new RegExp(`(?:^|\\s)${k}="(-?[\\d.]+)"`).exec(attrs); return m ? Number(m[1]) : 0 }
  const beside = (x: number, w = 0) => x + w + (w ? 0 : NEAR) < x0 || x - (w ? 0 : NEAR) > x1
  const away = (e: Part): boolean => {
    if (crosses(e.text)) return false
    const at = /transform="translate\((-?[\d.]+)/.exec(e.attrs)
    if (e.tag === 'rect') return !/transform=/.test(e.attrs) && (num(e.attrs, 'y') >= y1 || beside(num(e.attrs, 'x'), num(e.attrs, 'width')))
    if (e.tag === 'use') return (at || !/transform=/.test(e.attrs)) ? beside(at ? Number(at[1]) : num(e.attrs, 'x')) : false
    if (e.tag !== 'g') return false
    if (at) return beside(Number(at[1]))
    if (/transform=/.test(e.attrs)) return false
    const kids = partsOf(e.inner)
    return kids.length > 0 && kids.every(away)
  }
  const all = partsOf(body), kept = all.filter((e) => e.tag === 'defs' || e.tag === 'style' || !away(e))
  // the drawings still used, and what they use themselves
  const uses = (t: string) => [...t.matchAll(/(?:href="|url\()#([\w.-]+)/g)].map((m) => m[1]!)
  const drawn = new Map<string, string>()
  for (const e of kept) if (e.tag === 'defs') for (const d of partsOf(e.inner)) { const id = /(?:^|\s)id="([^"]+)"/.exec(d.attrs)?.[1]; if (id) drawn.set(id, d.text) }
  const wanted = new Set<string>(), ask = kept.filter((e) => e.tag !== 'defs').flatMap((e) => uses(e.text))
  while (ask.length) { const id = ask.pop()!; if (wanted.has(id)) continue; wanted.add(id); const d = drawn.get(id); if (d) ask.push(...uses(d)) }
  return kept.map((e) => e.tag !== 'defs' ? e.text : `<defs>${partsOf(e.inner).filter((d) => { const id = /(?:^|\s)id="([^"]+)"/.exec(d.attrs)?.[1]; return !id || wanted.has(id) }).map((d) => d.text).join('')}</defs>`).join('')
}

/** The world as the window shows it now. state: what tells one moment of it from another (a walk began, a phantom came). */
export type WorldNow = { source: string; at: number; state: string; box: { width: number; height: number; column: number } }
let world: WorldNow | null = null
let kept: { key: string; from: WorldNow; at: number; source: string | null } | null = null
let asked = -Infinity
/** The window's world was drawn (null: it is not there). */
export function noteWorld(w: WorldNow | null): void { world = w }

/** The piece of a world for a box w x h CSS px whose foot is `up` over the window's, black over it (0 to 1) and at its edges;
 *  null when it is not a picture this can cut. Pure. */
export function pieceOf(w: WorldNow, now: number, at: { w: number; h: number; up: number; dark: number; edge?: number }): string | null {
  const W = Math.floor(w.box.width / 2), H = Math.floor(w.box.height / 2), lay = windowLayout(W, H, Math.round(w.box.column / 2))
  const open = /^<svg [^>]*>/
  if (!lay || !open.test(w.source) || !w.source.endsWith('</svg>')) return null
  const f = (n: number) => String(Math.round(n * 100) / 100), pw = at.w / 2, ph = at.h / 2, x = lay.M - pw / 2, y = Math.max(0, H - at.up / 2 - ph)
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${at.w}" height="${at.h}" viewBox="${f(x)} ${f(y)} ${f(pw)} ${f(ph)}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" role="presentation">`
  const black = `<rect x="${f(x - 1)}" y="${f(y - 1)}" width="${f(pw + 2)}" height="${f(ph + 2)}" fill="#000" fill-opacity="${Math.round(Math.max(0, Math.min(1, at.dark)) * 1000) / 1000}"/>`
  const side = (id: string, to: string, X: number, Y: number, a: number, b: number) => `<linearGradient id="hbbe-${id}" ${to}><stop offset="0" stop-opacity="${f(at.edge ?? 0)}"/><stop offset="1" stop-opacity="0"/></linearGradient><rect x="${f(X)}" y="${f(Y)}" width="${f(a)}" height="${f(b)}" fill="url(#hbbe-${id})"/>`
  const m = EDGE / 2, soft = !at.edge ? '' : side('l', 'x2="1"', x, y, m, ph) + side('r', 'x1="1" x2="0"', x + pw - m, y, m, ph) + side('t', 'x2="0" y2="1"', x, y, pw, m) + side('b', 'x2="0" y1="1" y2="0"', x, y + ph - m, pw, m)
  const body = near(w.source.slice(open.exec(w.source)![0].length, -6), x, x + pw, y + ph)
  return `${head}${later(body, now - w.at)}${black}${soft}</svg>`
}

/** The piece for a band's picture `h` CSS px tall in a place `width` wide, or null. While the window shows the same
 *  picture it is the same piece, so nothing in it starts over. */
export function behindFor(o: Options, now: number, size: { width: number; h: number }): { source: string; w: number; h: number } | null {
  if (!bringsSky(o) || !world) return null
  const w = Math.round(size.width + 2 * REACH_X), h = Math.round(size.h + 2 * REACH_Y), dark = darkOver(o), edge = edgeOver(o), key = JSON.stringify([w, h, dark])
  if (!kept || kept.key !== key || kept.from !== world) kept = { key, from: world, at: now, source: pieceOf(world, now, { w, h, up: BOX_UP - 1, dark, edge }) }
  return kept.source ? { source: kept.source, w, h } : null
}
/** The band shows a piece of a world that has changed since (the two are not drawn in a known order), or an old one: it is
 *  to be drawn again. True at most every ASK_MS. */
export function behindOld(now: number): boolean {
  if (!kept?.source || !world || kept.from === world) return false
  if (kept.from.state === world.state && now - kept.at < KEEP_MS) return false
  if (now - asked < ASK_MS && now >= asked) return false
  asked = now
  return true
}
export function resetBehind(): void { kept = null; world = null; asked = -Infinity }
