// claude plugin test desktop: Job 1: the window world's picture written in fewer characters, the same
// pixels (look/kit.js tidyNums, tidyCss, tidyAttrs, tidyBody; the painter's drawing texPaint only where markPaint
// finds every use of a sprite whole pixels big). Job 2: the band's HUD groups 1, 2, 3, 6 and 7 the game's way
// the hearts' shake, Regeneration's wave, the heal's flash, the gold
// row, the poison beat; the food's hop, the air's refill and its empty bubbles, the XP bar with no drain; the held name,
// no totem glow, an effect's last 10 s, the toast's slide. No game picture is read or held here.
import { expect, mock, test } from 'claude-code/testing'

import * as K from '../hooks/look/kit.js'
import { foodPicks, heartPicks, HELD_KEYS, HELD_MS, hudSvg, javaRandom, layout, REGEN_S, TOAST_MS } from '../hooks/look/hud.js'
import { EXTRA } from '../hooks/look/demo.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { TOAST_MS as EVENTS_TOAST_MS } from '../hooks/events.ts'
import { DEMO_TOAST_MS } from '../hooks/demo.ts'

void mock // (the kit's import line as the other files have it, so the slow runner gives these tests its time too)
const H = 3600_000
const base = STATES.normal.view
const w = (patch: Record<string, unknown>) => ({ ...base, ...patch }) as typeof base
const band = (view: typeof base, moments: Record<string, number> = {}, o: Record<string, unknown> = {}) =>
  hudSvg(view as never, { scale: 2, mode: 'dark', ground: 'world', motion: 'lively', now: NOW, idPrefix: 'hb-', width: 742, moments, ...o } as never)
const L = layout(371, 52)
/** A picture's keyframes by name: [[offset %, the declarations]...], the offsets of a merged stop split. */
const keyframes = (src: string): Map<string, [number, string][]> => {
  const out = new Map<string, [number, string][]>()
  for (const m of src.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) {
    const pts: [number, string][] = []
    for (const k of m[2]!.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const q of k[1]!.split(',')) pts.push([q === 'from' ? 0 : q === 'to' ? 100 : parseFloat(q), k[2]!])
    out.set(m[1]!, pts.sort((a, b) => a[0] - b[0]))
  }
  return out
}
/** The value a step (step-end) animation shows at offset q. */
const stepAt = (pts: [number, string][], q: number): string => { let v = pts[0]![1]; for (const [x, s] of pts) if (x <= q + 1e-9) v = s; return v }
const ty = (s: string) => { const m = /translateY\((-?[\d.]+)px\)|translateY\(0\)/.exec(s); return m ? Number(m[1] ?? 0) : NaN }
const op = (s: string) => Number(/opacity:([\d.]+)/.exec(s)![1])
/** a and b within tol */
const near = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThan(tol)

// ---------- Job 1 ----------
test('job 1: the same picture in fewer characters: numbers written short, equal stops once, a lone <use> without its group', () => {
  expect(K.tidyNums('0.000% 77.660% -0.001s 5.000s rotate(-0.98deg) 10.50px hbbd-k1hb4 x-0.5 url(#hbbd-x-tile.wheat4)')).toBe('0% 77.66% -.001s 5s rotate(-.98deg) 10.5px hbbd-k1hb4 x-0.5 url(#hbbd-x-tile.wheat4)')
  // each offset kept, so the animation is the same; translate(x,0) as translate(x), rotate(0deg) as rotate(0)
  expect(K.tidyCss('@keyframes a{0.000%{transform:rotate(0deg)}10.638%{transform:rotate(0deg)}11.170%{transform:rotate(-84deg)}100.000%{transform:rotate(0deg)}}.b{transform:translate(1392px,0px)}'))
    .toBe('@keyframes a{0%,10.638%,100%{transform:rotate(0)}11.17%{transform:rotate(-84deg)}}.b{transform:translate(1392px)}')
  expect(K.tidyAttrs('<g transform="translate(1356 0) scale(0.5)" style="animation:hbbd-sm 5.000s linear infinite;animation-delay:-0.833s" opacity="0.50">'))
    .toBe('<g transform="translate(1356) scale(.5)" style="animation:hbbd-sm 5s linear infinite;animation-delay:-.833s" opacity=".5">')
  // a group that only places one <use> is that <use>; rectangles stay rectangles (Chrome rounds a rectangle's edges
  // otherwise than a path's)
  expect(K.tidyBody('<g transform="translate(472 503) scale(.5)" class="hbbd-br"><use href="#hbbd-x-tile.log" x="1"/></g>')).toBe('<use href="#hbbd-x-tile.log" x="1" transform="translate(472 503) scale(.5)" class="hbbd-br"/>')
  expect(K.tidyBody('<rect x="616" y="511" width="8" height="8" fill="#1E3214"/><rect x="624" y="511" width="8" height="8" fill="#1E3214"/>')).toBe('<rect x="616" y="511" width="8" height="8" fill="#1E3214"/><rect x="624" y="511" width="8" height="8" fill="#1E3214"/>')
  // a group with no attribute is its content; x="0" and y="0" are left out
  expect(K.tidyBody('<g><rect x="0" y="0" width="2" height="2" fill="#000"/><g class="x"><g><use href="#b" x="0"/></g></g></g>')).toBe('<rect width="2" height="2" fill="#000"/><g class="x"><use href="#b"/></g>')
  // the world's sine easing named once
  expect(K.tidyEasing('<svg><style>.a{animation:b 1s cubic-bezier(.37,0,.63,1)}</style><g style="animation:c 2s cubic-bezier(.37,0,.63,1)"/></svg>')).toBe('<svg><style>svg{--hbe:cubic-bezier(.37,0,.63,1)}.a{animation:b 1s var(--hbe)}</style><g style="animation:c 2s var(--hbe)"/></svg>')
  const pat = '<rect x="616" y="511" width="8" height="8" fill="url(#p)"/><rect x="624" y="511" width="8" height="8" fill="url(#p)"/>'
  expect(K.tidyBody(pat)).toBe(pat)
})

test('job 1: the classic drawing keeps its very runs; the painter\'s ends on the same colours; it is used only where every use is whole pixels', () => {
  // made up here: noise in five colours, one half see-through, holes
  let x = 7
  const r = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648
  const pal = ['#ff0000ff', '#00ff00ff', '#0000ff80', '#ffffffff', '#202020ff']
  const s = { w: 12, h: 9, pal, rows: Array.from({ length: 9 }, () => Array.from({ length: 12 }, () => (r() < 0.1 ? '.' : String(Math.floor(r() * 5)))).join('')) }
  // the runs as drawn, colour by colour, later over earlier: [x, y] -> [colour, opacity]
  const read = (paths: string): Map<string, string> => {
    const out = new Map<string, string>()
    for (const m of paths.matchAll(/<path stroke="(#[0-9a-f]{6})"(?: stroke-opacity="([\d.]+)")? d="([^"]+)"\/>/g)) {
      let px = 0, py = 0
      for (const q of m[3]!.matchAll(/([Mm])(-?(?:\d+\.?\d*|\.\d+)) ?(-?(?:\d+\.?\d*|\.\d+))([hv])(\d+)/g)) {
        const x0 = Number(q[2]) + (q[1] === 'm' ? px : 0), y0 = Number(q[3]) + (q[1] === 'm' ? py : 0), n = Number(q[5])
        for (let k = 0; k < n; k++) out.set(`${Math.floor(x0) + (q[4] === 'h' ? k : 0)},${Math.floor(y0) + (q[4] === 'v' ? k : 0)}`, m[1] + (m[2] ?? ''))
        px = x0 + (q[4] === 'h' ? n : 0); py = y0 + (q[4] === 'v' ? n : 0)
      }
    }
    return out
  }
  const classic = K.texPaths(s), painted = K.texPaint(s)
  expect(painted.length).toBeLessThan(classic.length)
  expect([...read(painted)].sort()).toEqual([...read(classic)].sort())
  // the see-through colour is drawn over nothing: no run of another colour passes its pixels
  // the classic runs are the runs written the old way, only shorter ("m2 -15" -> "m2-15")
  expect(classic).not.toMatch(/ -\d|[ M]0\.\d/)
  // markPaint: a sprite def used at half a unit in a picture shown at 2 CSS px a unit (a texel a pixel) is painted;
  // the same def used smaller too, or inside a nested viewport, or under a turning animation, stays classic
  K.useTextures({ v: 2, source: { label: 'test' }, sprites: { 'tile.t': s } })
  try {
    const drawn = (body: (h: string) => string, css = '') => {
      const d = new K.Defs('t')
      const h = K.texDef(d, 'tile.t')!
      if (css) d.style(css)
      K.markPaint(d, body(h), 2)
      return String(d).includes(painted) ? 'paint' : String(d).includes(classic) ? 'classic' : 'neither'
    }
    expect(drawn((h) => `<g transform="translate(10 20) scale(.5)"><use href="${h}"/></g>`)).toBe('paint')
    expect(drawn((h) => `<use href="${h}" transform="translate(10.5 20.25) scale(.5)"/>`)).toBe('paint')
    expect(drawn((h) => `<g transform="scale(.5)"><use href="${h}"/></g><g transform="scale(.375)"><use href="${h}"/></g>`)).toBe('classic')
    expect(drawn((h) => `<svg x="0" y="0" width="8" height="4" viewBox="0 0 16 8"><use href="${h}"/></svg>`)).toBe('classic')
    expect(drawn((h) => `<g class="t-arm"><g transform="scale(.5)"><use href="${h}"/></g></g>`, '.t-arm{animation:t-sw 1s}@keyframes t-sw{0%{transform:rotate(0)}100%{transform:rotate(30deg)}}')).toBe('classic')
    expect(drawn((h) => `<g class="t-go"><g transform="scale(.5)"><use href="${h}"/></g></g>`, '.t-go{animation:t-mv 1s}@keyframes t-mv{0%{transform:translate(0)}100%{transform:translate(30px)}}')).toBe('paint')
    expect(drawn((h) => `<g transform="scale(-.5 .5)"><use href="${h}"/></g>`)).toBe('classic') // (mirrored at exactly a pixel)
    expect(drawn((h) => `<g transform="scale(-.75 .75)"><use href="${h}"/></g>`)).toBe('paint') // (mirrored, bigger)
  } finally {
    K.useTextures(null)
  }
})

// ---------- Job 2, group 1 and the death screen ----------
test('low hearts shake by the game\'s own picks, a new one every tick over a 1 s loop locked to the clock; Gentle halves it; Still stops it', () => {
  // java.util.Random, the game's: known values
  expect(javaRandom(42).nextInt(10)).toBe(0)
  expect(javaRandom(0).nextInt(100)).toBe(60)
  // heart l (0 the leftmost) at tick t: the (10 - l)-th nextInt(2) after setSeed(t x 312871), as renderHearts draws them
  const picks = heartPicks()
  for (const t of [0, 7, 19]) { const rr = javaRandom(t * 312871); const want: number[] = []; for (let l = 9; l >= 0; l--) want[l] = rr.nextInt(2); expect(picks.map((p) => p[t])).toEqual(want) }
  const low = band(STATES.low.view)
  const ks = keyframes(low.source)
  const groups = [...low.source.matchAll(/<g class="hb--shk" style="animation-name:([\w-]+);animation-duration:(\d+)s;animation-delay:-([\d.]+)s">/g)]
  expect(groups.length).toBe(10)
  groups.forEach((g, l) => {
    const pts = ks.get(g[1]!)!
    for (let t = 0; t < 20; t++) expect(ty(stepAt(pts, t * 5))).toBe(picks[l]![t])
    expect(g[2]).toBe('1')
    near(Number(g[3]), (NOW / 1000) % 1, 0.006)
  })
  expect(low.source).toMatch(/\.hb--shk\{animation-timing-function:steps\(1\);animation-iteration-count:infinite\}/)
  expect(band(STATES.low.view, {}, { motion: 'gentle' }).source).toMatch(/class="hb--shk" style="animation-name:[\w-]+;animation-duration:2s;/)
  const still = band(STATES.low.view, {}, { motion: 'still' }).source
  expect(still).toMatch(/\[class\^="hb--"\]:not\(\.hb--aw\):not\(\.hb--ae\):not\(\.hb--fxend\)\{animation:none!important\}/)
  expect(still).not.toMatch(/@media \(prefers-reduced-motion:reduce\)\{\[class/)
  // the death screen: the empty row shakes the same way (health under 4 points)
  expect(band(EXTRA.death.view as never).source.match(/class="hb--shk"/g)!.length).toBe(10)
  // a full row does not shake
  expect(band(base).source).not.toMatch(/hb--shk/)
})

test('Regeneration\'s wave, one heart a tick 2 px up every 25 ticks while its icon shows; the heal\'s flash after a hit', () => {
  const full = w({ five: { left: 100, resetMs: NOW + 5 * H, resetLabel: '23:00' } })
  const at = (ago: number) => [...band(full, { refillAgoMs: ago }).source.matchAll(/<g class="hb--wave" style="animation-duration:([\d.]+)s;animation-delay:-([\d.]+)s;animation-iteration-count:([\d.]+)">/g)]
  const g0 = at(0)
  expect(g0.length).toBe(10)
  const ph = (NOW / 1000) % 1.25
  g0.forEach((g, i) => {
    expect(Number(g[1])).toBe(1.25)
    // heart i rises i ticks after heart 0, and the wave ends with Regeneration (REGEN_S after the refill)
    near(Number(g[2]), (((ph - i * 0.05) % 1.25) + 1.25) % 1.25, 0.006)
    near(Number(g[3]) * 1.25 - Number(g[2]), REGEN_S, 0.01)
  })
  const k = keyframes(band(full, { refillAgoMs: 0 }).source).get('hb--wave')!
  expect([ty(stepAt(k, 0)), ty(stepAt(k, 3.9)), ty(stepAt(k, 4)), ty(stepAt(k, 99))]).toEqual([-2, -2, 0, 0])
  expect(at(9000)[0]![3]).not.toBe(g0[0]![3])
  expect(at(REGEN_S * 1000).length).toBe(0)
  // Ultra's gold is not health: no wave there (its Absorption has no Regeneration)
  expect(band(STATES.ultra.view, { refillAgoMs: 0 }).source).not.toMatch(/hb--wave/)
  // a hit, then healed 0.4 s later: the hit's flash until the heal, then the heal's 10 ticks: lit while
  // floor((blinkEnd - tick) / 3) is odd
  const healed = band(w({ five: { left: 60, resetMs: NOW + 2 * H, resetLabel: '21:00' } }), { hitAgoMs: 400, refillAgoMs: 0 }).source
  const hg = [...healed.matchAll(/<g class="hb--heal" style="animation-name:([\w-]+);animation-duration:([\d.]+)s;animation-delay:-([\d.]+)s">/g)]
  expect(hg.length).toBe(10)
  near(Number(hg[0]![2]), 0.9, 0.001) // 8 ticks to the heal, 10 after it
  near(Number(hg[0]![3]), 0.4, 0.001)
  const hk = keyframes(healed).get(hg[0]![1]!)!
  const lit = Array.from({ length: 18 }, (_, t) => op(stepAt(hk, ((t + 0.5) * 100) / 18)))
  expect(lit).toEqual([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0])
  expect(healed).not.toMatch(/class="hb--blink" style="[^"]*"><use href="#hb--hboxw"/)
})

// ---------- groups 6 and 7 ----------
test('Ultra is two gold hearts, still, in a row above the full red row; group 7: poison flashes in Poison I\'s beat and the hearts stay', () => {
  const u = band(STATES.ultra.view).source
  expect((u.match(/<use href="#hb--h-red" x="\d+" y="\d+"\/>/g) || []).length).toBe(10)
  const gold = [...u.matchAll(/<use href="#hb--h-gold" x="(\d+)" y="(\d+)"\/>/g)].map((m) => [Number(m[1]), Number(m[2])])
  expect(gold).toEqual([[L.hx, L.heartY - 10], [L.hx + 8, L.heartY - 10]])
  expect(u).toContain(`<use href="#hb--hbox" x="${L.hx + 8}" y="${L.heartY - 10}"/><use href="#hb--h-gold"`)
  expect(u).toMatch(/Absorption/)
  // poison: every white box together in the game's beat (lit at ticks 3-5, 9-11 and 15-17 of 25), between the boxes and
  // the hearts; a fall of the credits brings no flash of its own
  for (const p of [band(STATES.poison.view).source, band(STATES.poison.view, { hitAgoMs: 0 }).source]) {
    const g = /<g class="hb--pbeat" style="animation-duration:1\.25s;animation-delay:-([\d.]+)s">((?:<use [^>]*\/>){10})<\/g>/.exec(p)!
    expect(g).not.toBeNull()
    expect((g[2]!.match(/#hb--hboxw/g) || []).length).toBe(10)
    expect(p.indexOf('#hb--hbox"')).toBeLessThan(p.indexOf('class="hb--pbeat"'))
    expect(p.indexOf('#hb--h-poison"')).toBeGreaterThan(p.indexOf('class="hb--pbeat"'))
    expect(p).not.toMatch(/class="hb--blink"/)
    const k = keyframes(p).get('hb--pbeat')!
    expect(Array.from({ length: 25 }, (_, t) => op(stepAt(k, t * 4 + 2))).join('')).toBe('0001110001110001110000000')
  }
})

// ---------- group 2 ----------
test('the food hops the game\'s way at every level; no food flash, no XP drain, no level pop; the air comes back in 3.75 s and its empty bubbles stay', () => {
  const n = band(base).source
  const fh = 19 // 93% of the week
  const picks = foodPicks(fh, false)
  const hops = [...n.matchAll(/<g class="hb--hop" style="animation-name:([\w-]+);animation-duration:([\d.]+)s;animation-delay:-[\d.]+s">/g)]
  expect(hops.length).toBe(picks.filter((p) => p.some((v) => v !== 0)).length)
  for (const h of hops) near(Number(h[2]), 4 * (3 * fh + 1) * 0.05, 0.001)
  const ks = keyframes(n), one = 100 / (4 * (3 * fh + 1))
  // the shanks are drawn right to left: the k-th hop group is the k-th shank that moves
  const moving = picks.map((p, i) => [p, i] as const).filter(([p]) => p.some((v) => v !== 0))
  moving.forEach(([p], j) => {
    const pts = ks.get(hops[j]![1]!)!
    for (let k = 0; k < 4; k++) { expect(ty(stepAt(pts, k * 25))).toBe(p[k]); expect(ty(stepAt(pts, k * 25 + one + 0.001))).toBe(0) }
  })
  // the game's own picks: shank i at hop k is the i-th nextInt(3) - 1 after setSeed(k x (3 x food + 1) x 312871)
  const rr = javaRandom(2 * (3 * fh + 1) * 312871)
  expect(picks.map((p) => p[2])).toEqual(Array.from({ length: 10 }, () => rr.nextInt(3) - 1))
  // the band's own flash when the week goes up is gone, and so are the drain and the pop at a compaction
  expect(band(base, { eatAgoMs: 0 }).source).not.toMatch(/hb--blink/)
  const lv = band(w({ level: 3 }), { levelAgoMs: 0 }).source
  expect(lv).not.toMatch(/hb--drain|hb--lvpop/)
  // the air: a turn just ended: each bubble comes back as the game's air does, 4 a tick, from the right
  const back = band(w({ cache: { endedAt: NOW, ttlS: 300, hit: 96 } })).source
  const wins = [...back.matchAll(/<g class="hb--aw" style="animation-delay:([\d.]+)s;animation-duration:([\d.]+)s"><use href="#hb--bub"/g)].map((m) => Number(m[1]))
  expect(wins.length).toBe(10)
  expect(wins.slice().sort((a, b) => a - b)).toEqual(Array.from({ length: 10 }, (_, i) => Math.ceil((30 * i + 3) / 4) * 0.05).map((v) => Number(v.toFixed(2))))
  expect(Math.max(...wins)).toBeLessThanOrEqual(3.75)
  // each then goes at its tenth of the cache time and stays as an empty bubble (from then on, no end)
  expect((back.match(/<g class="hb--ae" style="animation-delay:[\d.]+s"><use href="#hb--bubempty"/g) || []).length).toBe(10)
  // cold: the ten empty bubbles stay, still; the tooltip says it
  const cold = band(w({ cache: { endedAt: NOW - 400_000, ttlS: 300, hit: 96 } })).source
  expect((cold.match(/<use href="#hb--bubempty" x="\d+" y="\d+"\/>/g) || []).length).toBe(10)
  expect(cold).not.toMatch(/class="hb--a[we]"/)
  // while Claude works there is no reading: no row
  expect(band(w({ working: true, cache: { endedAt: NOW - 400_000, ttlS: 300, hit: 96 } })).source).not.toMatch(/#hb--bub/)
})

// ---------- group 3 ----------
test('the held name the game\'s 40 ticks; no glow on the totem; an effect\'s icon fades and pulses in its last 10 s; a toast slides 0.6 s in and out round 5 s', () => {
  expect(HELD_MS).toBe(2000)
  const hk = keyframes(`@keyframes h{${HELD_KEYS}}`).get('h')!
  const alpha = (k: number) => Math.min(255, Math.floor(((40 - k) * 256) / 10)) / 255
  for (let k = 0; k < 40; k++) near(op(stepAt(hk, k * 2.5)), alpha(k), 0.001)
  expect(op(stepAt(hk, 100))).toBe(0)
  expect(band(STATES.sonnet.view, { heldAgoMs: 0 }).source).toMatch(/\.hb--held\{animation:hb--held 2s steps\(1\) both\}/)
  // no glow on the totem, whatever the reset
  for (const name of ['reset call', 'reset suggest']) expect(band((EXTRA as Record<string, { view: typeof base }>)[name]!.view).source).not.toMatch(/hb--pulse/)
  // Regeneration's last 10 s (all of it): its icon, not its frame, at the game's alpha a tick
  const fx = band(w({ five: { left: 100, resetMs: NOW + 5 * H, resetLabel: '23:00' } }), { refillAgoMs: 0 }, { band: 'full' }).source
  const g = /<g class="hb--fxic" style="animation-name:([\w-]+);animation-duration:([\d.]+)s;animation-delay:-[\d.]+s">/.exec(fx)!
  expect(Number(g[2])).toBe(10)
  const a = (n: number) => Math.min(0.5, n / 100) + Math.cos((n * Math.PI) / 5) * Math.min(0.25, Math.max(0, ((10 - Math.floor(n / 20)) / 10) * 0.25))
  const fk = keyframes(fx).get(g[1]!)!
  for (const n of [200, 150, 50, 7, 1]) near(op(stepAt(fk, ((200 - n) * 100) / 200)), Math.max(0, a(n)), 0.001)
  expect(fx).toMatch(/@keyframes hb--fxend\{0%\{opacity:1\}100%\{opacity:0\}\}/)
  // the toast: 0.6 s in, eased by the square, 5 s once in, 0.6 s out: TOAST_MS, the same in the events and the demos
  expect([TOAST_MS, EVENTS_TOAST_MS, DEMO_TOAST_MS]).toEqual([6200, 6200, 6200])
  const t = band(base, {}, { band: 'full', toast: { title: 'Helper finished', text: 'Explore: 12 files read', icon: 'book', agoMs: 0 } }).source
  expect(t).toMatch(/\.hb--toast\{animation:hb--toast 6\.2s linear both\}@keyframes hb--toast\{0%\{transform:translateX\(160px\);animation-timing-function:cubic-bezier\(\.333,0,\.667,\.333\)\}9\.677%\{transform:translateX\(0\)\}90\.323%\{transform:translateX\(0\);animation-timing-function:cubic-bezier\(\.333,0,\.667,\.333\)\}100%\{transform:translateX\(160px\)\}\}/)
  expect(band(base, {}, { band: 'full', toast: { title: 'x', text: 'y', icon: 'book', agoMs: 6100 } }).source).toMatch(/class="hb--toast"/)
  expect(band(base, {}, { band: 'full', toast: { title: 'x', text: 'y', icon: 'book', agoMs: 6200 } }).source).not.toMatch(/class="hb--toast"/)
})
