// claude plugin test desktop: an item that lands in a hotbar slot pops the game's way
// (Gui.renderSlot's squash: 5 ticks, 1/g wide, (g + 1)/2 tall round (8, 12)), and the empty air bubbles wobble while all
// ten are empty (the game's drowning row, the band's cold cache). Ultra starting plays the golden apple's moment of
// the game's own. The spyglass's 60 s use limit. The fifth Chat look and its lab test
// are in test/theme.test.tsx. No game picture is read or held here.
import { expect, mock, test } from 'claude-code/testing'

import * as K from '../hooks/look/kit.js'
import { GOLD_EAT_MS as HUD_EAT_MS, GOLD_REGEN_MS, hudSvg, javaRandom, layout, POP_KEYS, POP_MS, popScale, wobblePicks } from '../hooks/look/hud.js'
import { EXTRA_MOMENTS } from '../hooks/look/demo.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { EVENTS0, eventOpts, eventsBetween, GOLD_EAT_MS, GOLD_MS, momentMs, nextEventAt } from '../hooks/events.ts'
import { demoOpts, demoView } from '../hooks/demo.ts'
import { count, eatGolden, INV0, withItem } from '../hooks/inventory.ts'
import { cacheColdAt, popsAt } from '../hooks/sites/band.tsx'
import { SPYGLASS_TICKS } from '../hooks/look/world.js'

void mock // (the kit's import line as the other files have it, so the slow runner gives these tests its time too)
const base = STATES.normal.view
const KIT = { 'pickaxe-diamond': 1, 'shovel-diamond': 1, 'axe-diamond': 1, 'hoe-diamond': 1, fishingRod: 1, bow: 1, arrow: 16 }
const w = (patch: Record<string, unknown>) => ({ ...base, ...patch }) as typeof base
const band = (view: unknown, moments: Record<string, number> = {}, o: Record<string, unknown> = {}) =>
  hudSvg(view as never, { scale: 2, mode: 'dark', ground: 'world', motion: 'lively', now: NOW, idPrefix: 'hb-', width: 742, moments, ...o } as never)
const L = layout(371, 52)
const keyframes = (src: string): Map<string, [number, string][]> => {
  const out = new Map<string, [number, string][]>()
  for (const m of src.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) {
    const pts: [number, string][] = []
    for (const k of m[2]!.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const q of k[1]!.split(',')) pts.push([parseFloat(q), k[2]!])
    out.set(m[1]!, pts.sort((a, b) => a[0] - b[0]))
  }
  return out
}
const stepAt = (pts: [number, string][], q: number): string => { let v = pts[0]![1]; for (const [x, s] of pts) if (x <= q + 1e-9) v = s; return v }
const ty = (s: string) => { const m = /translateY\((-?[\d.]+)px\)|translateY\(0\)/.exec(s); return m ? Number(m[1] ?? 0) : NaN }
const near = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThan(tol)
/** Made-up pictures for the items these tests draw (16 x 16, four colours), so a slot draws its item. */
const PACK = (() => {
  const sprites: Record<string, unknown> = {}
  let i = 1
  for (const n of [...Object.keys(KIT), 'cobble', 'goldenApple', 'spyglass']) {
    const s = i++
    sprites['item.' + n] = { w: 16, h: 16, pal: ['#203040ff', '#405060ff', '#607080ff', '#a0b0c0ff'], rows: Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => '0123'[(x + y + s) % 4]).join('')) }
  }
  return { v: 2, source: { label: 'test' }, sprites }
})()

// ---------- the item pop ----------
test('an item that lands in a hotbar slot pops for 5 ticks, the game\'s squash round the slot\'s point (8, 12); its count is not squashed; Gentle twice as long; Still none', () => {
  // the squash: g = 1 + f / 5 (f = popTime - partial tick, 5 at the pick-up), 1/g wide and (g + 1)/2 tall
  expect(popScale(5)).toEqual([0.5, 1.5])
  expect(popScale(2.5)).toEqual([1 / 1.5, 1.25])
  expect(popScale(0)).toEqual([1, 1])
  expect(POP_MS).toBe(250)
  const ks = keyframes(`@keyframes p{${POP_KEYS}}`).get('p')!
  expect(ks.length).toBe(11)
  for (const [q, s] of ks) {
    const f = 5 - q / 20, [sx, sy] = popScale(f), m = /scale\(([\d.]+),([\d.]+)\)/.exec(s)!
    near(Number(m[1]), sx, 1e-4); near(Number(m[2]), sy, 1e-4)
  }
  K.useTextures(PACK as never)
  try {
    const view = w({ world: { ...base.world, inv: { items: { ...KIT, cobble: 12 }, ate: null } } })
    const p = band(view, {}, { pops: { cobble: 100 } }).source
    const g = /<g class="hb--pop" style="transform-origin:(\d+)px (\d+)px;animation-delay:-([\d.]+)s">(<use [^>]*\/>)<\/g>/.exec(p)!
    expect(g).not.toBeNull()
    // the cobblestone's slot: the first free slot after his kit's tools, rod and bow (look/items.js steveOrder)
    const slot = 6, x = L.hx + 3 + slot * 20, y = L.hy + 3
    expect([Number(g[1]), Number(g[2]), Number(g[3])]).toEqual([x + 8, y + 12, 0.1])
    expect(g[4]).toContain('it-cobble')
    // (its count, 12, is not in the group: the group holds the item's picture alone)
    expect(p).toMatch(/\.hb--pop\{animation:hb--pop \.25s linear 1 both\}/)
    expect((p.match(/class="hb--pop"/g) || []).length).toBe(1)
    // over, not his, Gentle, Still
    expect(band(view, {}, { pops: { cobble: POP_MS } }).source).not.toMatch(/hb--pop/)
    expect(band(view, {}, { pops: { dirt: 0 } }).source).not.toMatch(/hb--pop/)
    expect(band(view, {}, { pops: { cobble: POP_MS }, motion: 'gentle' }).source).toMatch(/\.hb--pop\{animation:hb--pop \.5s linear 1 both\}/)
    expect(band(view, {}, { pops: { cobble: 0 }, motion: 'still' }).source).not.toMatch(/hb--pop/)
    // the demo
    expect(EXTRA_MOMENTS['item pop']).toBeDefined()
    const dm = { name: 'item pop', t0: NOW }
    expect(demoOpts(dm, NOW + 100).pops).toEqual({ cobble: 100 })
    expect(demoOpts(dm, NOW + 2 * POP_MS).pops).toBeUndefined()
  } finally {
    K.useTextures(null)
  }
})

test('the band pops what grew since the picture before: never on its first picture, kept for its time, an inventory still loading not looked at', () => {
  const key = 'pop-test-' + Math.random()
  expect(popsAt(key, { items: { ...KIT } }, NOW, 500)).toBeNull()
  expect(popsAt(key, { items: { ...KIT, cobble: 1 } }, NOW + 1000, 500)).toEqual({ cobble: 0 })
  expect(popsAt(key, { items: { ...KIT, cobble: 1 } }, NOW + 1100, 500)).toEqual({ cobble: 100 })
  // a stack that grows again pops again; one that shrank does not
  expect(popsAt(key, { items: { ...KIT, cobble: 3, arrow: 15 } }, NOW + 1200, 500)).toEqual({ cobble: 0 })
  expect(popsAt(key, { items: { ...KIT, cobble: 3, arrow: 15 } }, NOW + 1800, 500)).toBeNull()
  expect(popsAt(key, { items: {}, loading: true }, NOW + 1900, 500)).toBeNull()
  expect(popsAt(key, { items: { ...KIT, cobble: 3, arrow: 15 } }, NOW + 2000, 500)).toBeNull()
  // another session's world starts its own count
  expect(popsAt(key + 'b', { items: { ...KIT, cobble: 9 } }, NOW + 2000, 500)).toBeNull()
})

test('all ten bubbles empty (the cold cache) wobble the game\'s way: an even tick, nextInt(2) each, after the hearts\' and the food\'s picks; a 1 s loop locked to the clock; drawn again as the cache goes cold', () => {
  // the rule, against java.util.Random: the hearts' 10 picks when low, the food's 10 on its hop tick, then the bubbles
  for (const [food, low] of [[19, false], [4, true], [0, false]] as const) {
    const picks = wobblePicks(food, low)
    for (let t = 0; t < 20; t++) {
      const want: number[] = []
      if (t % 2) for (let i = 0; i < 10; i++) want.push(0)
      else {
        const r = javaRandom(t * 312871)
        if (low) for (let l = 0; l < 10; l++) r.nextInt(2)
        if (t % (3 * food + 1) === 0) for (let i = 0; i < 10; i++) r.nextInt(3)
        for (let i = 0; i < 10; i++) want.push(r.nextInt(2))
      }
      expect(picks.map((p) => p[t])).toEqual(want)
    }
  }
  const coldView = w({ cache: { endedAt: NOW - 400_000, ttlS: 300, hit: 96 } })
  const cold = band(coldView).source
  const picks = wobblePicks(19, false)
  const groups = [...cold.matchAll(/<g class="hb--wob" style="animation-name:([\w-]+);animation-duration:(\d+)s;animation-delay:-([\d.]+)s"><use href="#hb--bubempty" x="(\d+)"/g)]
  expect(groups.length).toBe(picks.filter((p) => p.some((v) => v)).length)
  const ks = keyframes(cold)
  for (const g of groups) {
    const i = (L.hx + 182 - 9 - Number(g[4])) / 8
    for (let t = 0; t < 20; t++) expect(ty(stepAt(ks.get(g[1]!)!, t * 5))).toBe(picks[i]![t])
    expect(g[2]).toBe('1')
    near(Number(g[3]), (NOW / 1000) % 1, 0.006)
  }
  expect(cold).toMatch(/\.hb--wob\{animation-timing-function:steps\(1\);animation-iteration-count:infinite\}/)
  // warm, Still, Gentle
  expect(band(base).source).not.toMatch(/hb--wob/)
  expect(band(coldView, {}, { motion: 'still' }).source).not.toMatch(/hb--wob/)
  expect(band(coldView, {}, { motion: 'gentle' }).source).toMatch(/class="hb--wob" style="animation-name:[\w-]+;animation-duration:2s;/)
  // the band is drawn again the moment the cache goes cold
  expect(cacheColdAt({ working: false, cache: { endedAt: NOW, ttlS: 300 } } as never, NOW + 1000)).toBe(NOW + 300_001)
  expect(cacheColdAt({ working: false, cache: { endedAt: NOW, ttlS: 300 } } as never, NOW + 300_001)).toBeNull()
  expect(cacheColdAt({ working: true, cache: { endedAt: NOW, ttlS: 300 } } as never, NOW)).toBeNull()
  expect(cacheColdAt({ working: false, cache: { endedAt: null, ttlS: 300 } } as never, NOW)).toBeNull()
})

// ---------- the golden apple ----------
test('Ultra starting from a known reading of the same session is the golden apple\'s moment, once; not from an unknown or stale reading, nor at the first reading', () => {
  expect([GOLD_EAT_MS, GOLD_MS, momentMs('gold')]).toEqual([HUD_EAT_MS, HUD_EAT_MS + GOLD_REGEN_MS, HUD_EAT_MS + GOLD_REGEN_MS])
  const v = (five: Record<string, unknown>) => ({ agents: 0, git: null, five: { left: 40, resetMs: null, resetLabel: null, ...five }, week: null, level: 0, cache: { endedAt: null, ttlS: 300 }, working: false, model: { name: 'Opus' }, reset: null, mark: { name: 'Rich Lime', color: '#2fe635' } }) as never
  const facts = { now: NOW, prevNow: NOW - 15_000, finished: [] }
  const ultra = v({ left: 100, ultra: true })
  const gold = (prev: never | null) => eventsBetween(prev, ultra, [], facts, EVENTS0).fx.filter((f) => f.kind === 'gold')
  expect(gold(v({}))).toEqual([{ kind: 'gold', t0: NOW }])
  expect(gold(v({ refilled: true, left: 100 }))).toEqual([{ kind: 'gold', t0: NOW }])
  expect(gold(v({ unknown: true }))).toEqual([])
  expect(gold(v({ stale: true }))).toEqual([])
  expect(gold(ultra)).toEqual([])
  expect(gold(null)).toEqual([])
  const ev = eventsBetween(v({}), ultra, [], facts, EVENTS0)
  expect(eventOpts(ev, NOW + 700).moments.goldAgoMs).toBe(700)
  expect(eventOpts(ev, NOW + GOLD_MS).moments.goldAgoMs).toBeUndefined()
  // the band is drawn again as the eat ends and as Regeneration ends
  expect(nextEventAt(ev, NOW)).toBe(NOW + GOLD_EAT_MS)
  expect(nextEventAt(ev, NOW + GOLD_EAT_MS)).toBe(NOW + GOLD_MS)
  // his own golden apple: eaten (one less, his meal and its crumbs); none held: nothing changes
  const inv = withItem({ ...INV0, items: { ...KIT } }, 'goldenApple', 2)
  const ate = eatGolden(inv, NOW)
  expect([count(ate, 'goldenApple'), ate.ate, ate.meal]).toEqual([1, NOW, 'goldenApple'])
  expect(eatGolden({ ...INV0, items: { ...KIT } }, NOW).items).toEqual(KIT)
})

test('the moment as the goldGame(2) card draws it: the apple eaten from his slot in 1.6 s, then two gold hearts and Absorption, Regeneration II for 5 s with its wave and its icon; Still none', () => {
  K.useTextures(PACK as never)
  try {
    const ultra = (inv: Record<string, unknown>) => w({ five: { left: 100, resetMs: null, resetLabel: null, ultra: true }, world: { ...base.world, inv: { items: { ...KIT }, ...inv } } })
    const ate = ultra({ ate: NOW, meal: 'goldenApple' })
    const at0 = band(ate, { goldAgoMs: 0 }).source
    // the apple in its slot (the plan holds it until the eat is done), shown for 1.6 s, then the slot is empty
    expect(at0).toMatch(/<g class="hb--aw" style="animation-delay:0s;animation-duration:1\.60s">(?:<g [^>]*>)*<use href="#hb--[^"]*goldenApple/)
    expect(band(ate, { goldAgoMs: GOLD_EAT_MS + 10 }).source).not.toMatch(/goldenApple/)
    // no apple of his: the moment plays without one
    expect(band(ultra({}), { goldAgoMs: 0 }).source).not.toMatch(/goldenApple/)
    // the gold row comes at the eat's end, both hearts at once
    expect(at0).toMatch(/<g class="hb--ae" style="animation-delay:1\.60s">(<use href="#hb--hbox" x="\d+" y="\d+"\/><use href="#hb--h-gold" x="\d+" y="\d+"\/>){2}<\/g>/)
    // Absorption from the eat's end; Regeneration II from then for 5 s, left of it, its icon at the game's alpha a tick
    expect(at0).toMatch(/<g class="hb--ae" style="animation-delay:1\.60s"><rect x="\d+" y="1" width="20" height="1" fill="#000"\/>/)
    const rg = /<g class="hb--aw" style="animation-delay:1\.60s;animation-duration:5s">/.exec(at0)
    expect(rg).not.toBeNull()
    const ic = /<g class="hb--fxic" style="animation-name:([\w-]+);animation-duration:5\.00s;animation-delay:1\.600s">/.exec(at0)!
    expect(ic).not.toBeNull()
    const a = (n: number) => Math.min(0.5, n / 100) + Math.cos((n * Math.PI) / 5) * Math.min(0.25, Math.max(0, ((10 - Math.floor(n / 20)) / 10) * 0.25))
    const fk = keyframes(at0).get(ic[1]!)!
    for (const n of [100, 77, 40, 3]) near(Number(/opacity:([\d.]+)/.exec(stepAt(fk, ((100 - n) * 100) / 100))![1]), Math.max(0, a(n)), 0.001)
    // the wave: each red heart from its first up-tick after the eat, locked to the clock (heart i up at tick % 25 = i)
    const waves = [...at0.matchAll(/<g class="hb--wave" style="animation-duration:1\.25s;animation-delay:([\d.]+)s;animation-iteration-count:([\d.]+)">/g)]
    expect(waves.length).toBe(10)
    waves.forEach((g, i) => {
      const D = Number(g[1])
      expect(D).toBeGreaterThanOrEqual(1.6 - 1e-9)
      expect(D).toBeLessThan(1.6 + 1.25)
      const phase = ((((NOW / 1000 + D - i * 0.05) % 1.25) + 1.25) % 1.25)
      expect(Math.min(phase, 1.25 - phase)).toBeLessThan(0.002)
      near(D + Number(g[2]) * 1.25, 1.6 + 5, 0.002)
    })
    // drawn again mid-way: the same wave, its delays negative or ahead, ending with Regeneration
    const mid = band(ate, { goldAgoMs: 3000 }).source
    expect(mid).toMatch(/<g class="hb--aw" style="animation-delay:-1\.40s;animation-duration:5s">/)
    expect(mid).toMatch(/<use href="#hb--hbox" x="\d+" y="\d+"\/><use href="#hb--h-gold"/)
    expect(mid).not.toMatch(/<g class="hb--ae" style="animation-delay:[\d.]+s"><use href="#hb--hbox"/)
    // after it, and in Still: the gold hearts as before, nothing of the moment
    const after = band(ate, { goldAgoMs: GOLD_MS }).source
    expect(after).not.toMatch(/hb--wave|Regeneration/)
    const still = band(ate, { goldAgoMs: 0 }, { motion: 'still' }).source
    expect(still).not.toMatch(/hb--wave|Regeneration|goldenApple/)
    expect((still.match(/#hb--h-gold"/g) || []).length).toBe(2)
    // Compact: Absorption and Regeneration II show (Night Vision, the first effect held back, waits)
    const nv = band(w({ ...ate, model: { ...base.model, effort: 'xhigh' } }), { goldAgoMs: 0 })
    expect(nv.alt).toMatch(/Absorption[^;]*; Regeneration II/)
    expect(nv.alt).not.toMatch(/Night Vision/)
    expect(band(w({ ...ate, model: { ...base.model, effort: 'xhigh' } }), {}).alt).toMatch(/Night Vision/)
    // the demo: his own apple, its meal moved with the demo's start
    expect(EXTRA_MOMENTS['golden apple']).toBeDefined()
    const dv = demoView({ name: 'golden apple', t0: NOW + 5000 })! as unknown as { world: { inv: { ate: number } } }
    expect(dv.world.inv.ate).toBe(NOW + 5000)
    expect(demoOpts({ name: 'golden apple', t0: NOW }, NOW + 1000).moments).toEqual({ goldAgoMs: 1000 })
    for (const s of [at0, mid, after]) expect(s.length).toBeLessThan(99_000)
  } finally {
    K.useTextures(null)
  }
})

// ---------- the spyglass's use limit ----------
test('on a long web search he lowers his spyglass for a tick every 1,201 ticks (its use ends at 1,200, 60 s) and raises it again; Gentle twice as long; Still up all along', () => {
  expect(SPYGLASS_TICKS).toBe(1200)
  K.useTextures(PACK as never)
  try {
    const view = (agoMs: number) => w({ working: true, world: { ...base.world, inv: { items: { ...KIT, spyglass: 1 }, ate: null }, steve: { act: 'web', agoMs } } })
    const p = band(view(75_000)).source
    const runs = [...p.matchAll(/hb--(g[dhe]) ([\d.]+)s step-end infinite;animation-delay:(-?[\d.]+)s/g)]
    expect(runs.map((r) => r[1]).sort()).toEqual(['gd', 'gh'])
    for (const r of runs) expect([Number(r[2]), Number(r[3])]).toEqual([60.05, -75])
    const ks = keyframes(p)
    const pc = (1200 / 1201) * 100
    // the arm: up until the use ends, then at its rest (-18 degrees) for the last tick
    expect(stepAt(ks.get('hb--gd')!, pc - 0.01)).toBe('transform:rotate(0)')
    const turn = Number(/rotate\((-?[\d.]+)deg\)/.exec(stepAt(ks.get('hb--gd')!, pc + 0.01))![1])
    expect(turn).toBe(-18 - -110)
    // the spyglass in his hand only in that tick
    expect(stepAt(ks.get('hb--gh')!, pc - 0.01)).toBe('opacity:0')
    expect(stepAt(ks.get('hb--gh')!, pc + 0.01)).toBe('opacity:1')
    expect(band(view(75_000), {}, { motion: 'gentle' }).source).toMatch(/hb--gd 120\.10s step-end infinite/)
    expect(band(view(75_000), {}, { motion: 'still' }).source).not.toMatch(/hb--g[dhe]/)
    // no spyglass: he looks out without one, nothing of this
    const none = w({ working: true, world: { ...base.world, inv: { items: { ...KIT }, ate: null }, steve: { act: 'web', agoMs: 75_000 } } })
    expect(band(none).source).not.toMatch(/hb--g[dhe]/)
  } finally {
    K.useTextures(null)
  }
})
