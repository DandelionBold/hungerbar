// claude plugin test desktop: the game's own moments in
// the HUD. Group 4: the Totem of Undying's activation as 26.x plays it (40 ticks, the quintic, 10 blocks out to
// 1 and back, 900 degrees, 6 degree rocks), the sparks gone. Group 8 (place C): the death screen's time left in the
// white line over Respawn, both limits. The seven unused pictures: withered hearts, Haste, Speed, Night Vision, the
// crafting table's cube, the system toast, the scroll bar. A made-up pack: no game picture is read or held here.
import { expect, mock, test } from 'claude-code/testing'

import * as K from '../hooks/look/kit.js'
import { deathLeftLine, deathLineNextAt, hudSvg, javaRandom, timeLeftWords, totemPoses } from '../hooks/look/hud.js'
import { drawName } from '../hooks/look/items.js'
import { EXTRA, EXTRA_MOMENTS } from '../hooks/look/demo.js'
import { scrollBar, STATS, statRows, statistics } from '../hooks/look/screens.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { EVENTS0, eventOpts, eventsBetween, momentMs, TOTEM_MS } from '../hooks/events.ts'
import { statsRowCount } from '../hooks/screens/stats-pane.tsx'

void mock // (the kit's import line as the other files have it, so the slow runner gives these tests its time too)
const H = 3600_000
const base = STATES.normal.view
const w = (patch: Record<string, unknown>) => ({ ...base, ...patch }) as typeof base
const band = (view: unknown, o: Record<string, unknown> = {}) =>
  hudSvg(view as never, { scale: 2, mode: 'dark', ground: 'world', motion: 'lively', now: NOW, idPrefix: 'hb', width: 742, moments: {}, ...o } as never)
const keyframes = (src: string): Map<string, [number, string][]> => {
  const out = new Map<string, [number, string][]>()
  for (const m of src.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) {
    const pts: [number, string][] = []
    for (const k of m[2]!.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const q of k[1]!.split(',')) pts.push([parseFloat(q), k[2]!])
    out.set(m[1]!, pts.sort((a, b) => a[0] - b[0]))
  }
  return out
}
const near = (a: number, b: number, tol: number) => expect(Math.abs(a - b)).toBeLessThan(tol)
/** A made-up pack sprite: w x h of four colours. */
const KEYS = '0123'
const sprite = (w: number, h: number, seed: number) => ({ w, h, pal: ['#203040ff', '#405060ff', '#607080ff', '#8090a0ff'].map((c, i) => (i === seed % 4 ? '#a0b0c0ff' : c)), rows: Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => KEYS[(x + y + seed) % 4]).join('')) })

// ---------- group 4: the totem ----------
test('group 4: the reset just used plays the Totem of Undying as 26.x does: 40 ticks on the quintic, 10 blocks out to 1 and back, 900 degrees', () => {
  // the poses: one a tick, 0 to 40, on a 371 x 52 band (the compact band at 2x)
  const p = totemPoses(371, 52, 0.6, -0.4)
  expect(p.length).toBe(41)
  const T35 = Math.tan((35 * Math.PI) / 180)
  // at its ends 10 blocks out at 0.8 scale (the hand's 70 degree projection): 0.8 x 26 / (10 tan 35) px tall, upright
  near(p[0]!.k * 16, (0.8 * 26) / (10 * T35), 1e-9)
  near(p[0]!.cy, 1, 1e-9)
  near(p[0]!.x, 185.5, 1e-9)
  near(p[0]!.rot, -6, 1e-9)
  // the quintic: c(t) = 10.25t^5 - 24.95t^4 + 25.5t^3 - 13.8t^2 + 4t; at tick 20 (t = .5) the item at 10 - 9 sin(c pi)
  const c = (t: number) => 10.25 * t ** 5 - 24.95 * t ** 4 + 25.5 * t ** 3 - 13.8 * t ** 2 + 4 * t
  for (const k of [5, 13, 20, 31]) {
    const t = k / 40, a = c(t) * Math.PI, depth = 10 - 9 * Math.sin(a)
    near(p[k]!.k * 16, (0.8 * 26) / (depth * T35), 1e-9)
    near(p[k]!.cy, Math.cos((900 * Math.abs(Math.sin(a)) * Math.PI) / 180), 1e-9)
    near(p[k]!.x, 185.5 + 0.6 * ((0.3 * Math.abs(Math.sin(2 * a))) / (depth * T35)) * 185.5, 1e-9)
    near(p[k]!.rot, -6 * Math.cos(t * 8), 1e-9)
  }
  // nearest at 1 block: the item 57% of the band's height
  const biggest = Math.max(...p.map((q) => q.k * 16))
  expect(biggest).toBeGreaterThan(0.5 * 52)
  expect(biggest).toBeLessThan(0.572 * 52)
  // its two offsets as java.util.Random's nextFloat gives them
  near(javaRandom(0).nextFloat(), 0.73096776, 1e-7)
  // the moment: the reset mark turns to 'pop' between two readings
  const prev = w({ reset: 'held' }), next = w({ reset: 'held', resetMark: 'pop' })
  const ev = eventsBetween(prev as never, next as never, [], { now: NOW, prevNow: NOW - 15_000, finished: [] }, EVENTS0)
  expect(ev.fx).toEqual([{ kind: 'totem', t0: NOW }])
  expect(eventOpts(ev, NOW + 500).moments.totemAgoMs).toBe(500)
  expect(momentMs('totem')).toBe(TOTEM_MS)
  // drawn: 41 keyframes, 2 s, phased from the moment; no sparks round the cell
  const view = EXTRA_MOMENTS.totem.view
  const r = band(view, { moments: { totemAgoMs: 500 } })
  // (the item mirrored inside: its fixed display turn)
  const g = /<g class="hb-totem" opacity="0" style="animation:([\w-]+) 2s linear 1;animation-delay:-0\.500s"><g transform="scale\(-1 1\)"><use href="[^"]+" x="-8" y="-8"\/><\/g><\/g>/.exec(r.source)
  expect(g).not.toBe(null)
  const kf = keyframes(r.source).get(g![1]!)!
  expect(kf.length).toBe(41)
  expect(kf[40]![1]).toContain('opacity:0')
  expect(kf[20]![1]).toMatch(/^opacity:1;transform:translate\([\d.]+px,[\d.]+px\) skewX\(-?[\d.]+deg\) scale\(-?[\d.]+,[\d.]+\) rotate\(-?[\d.]+deg\)$/)
  // (over the HUD, under the toasts: the band is nearly all HUD where the game's screen is world)
  expect(r.source.indexOf('class="hb-totem"')).toBeGreaterThan(r.source.indexOf('class="hb-cell hb-c0"'))
  expect(r.source).not.toContain('hb-spark')
  expect(band(EXTRA['reset pop'].view).source).not.toContain('hb-spark')
  // Gentle: twice as long; Still: none; past its 2 s: gone
  expect(band(view, { moments: { totemAgoMs: 500 }, motion: 'gentle' }).source).toMatch(/hb-totem" opacity="0" style="animation:[\w-]+ 4s linear 1/)
  expect(band(view, { moments: { totemAgoMs: 500 }, motion: 'still' }).source).not.toContain('hb-totem')
  expect(band(view, { moments: { totemAgoMs: 2100 } }).source).not.toContain('hb-totem')
})

// ---------- group 8: the death screen, place C ----------
test('group 8 (place C): the time left in the white line over Respawn, both limits, counting down a minute at a time', () => {
  expect(timeLeftWords(3.6 * H)).toBe('3 h 36 min')
  expect(timeLeftWords(2 * 24 * H + 5 * H + 20 * 60_000)).toBe('2 d 5 h')
  expect(timeLeftWords(61_000)).toBe('2 min')
  expect(timeLeftWords(1)).toBe('1 min')
  const dead = w({ five: { left: 0, resetMs: NOW + 3.6 * H, resetLabel: '21:40', day: 'out' }, week: { left: 40, resetMs: NOW + 2 * 24 * H + 5 * H, resetLabel: 'SAT' } })
  expect(deathLeftLine(dead as never, NOW)).toBe('Back in 3 h 36 min; the week resets in 2 d 5 h')
  expect(deathLeftLine(dead as never, NOW, true)).toBe('Back in 3 h 36 min')
  for (const b of ['compact', 'full']) {
    const r = band(dead, { band: b })
    expect(r.alt).toMatch(/^You died: the 5-hour session is used up\. Back in 3 h 36 min; the week resets in 2 d 5 h\. Respawn: 21:40\./)
  }
  // the next minute of the time left, so the band is drawn again then; no death screen, none
  expect(deathLineNextAt(dead as never, NOW + 10_000)).toBe(NOW + 60_001)
  expect(deathLineNextAt(base as never, NOW)).toBe(null)
  expect(deathLineNextAt(w({ five: { left: 0, resetMs: NOW + H, resetLabel: 'x' }, week: { left: 0, resetMs: NOW + 2 * H, resetLabel: 'SAT' } }) as never, NOW)).toBe(null)
})

// ---------- the seven unused pictures ----------
test('withered hearts: the credits\' hearts turn black once the spend limit is at 0, the Wither\'s beat every 2 s', () => {
  const view = EXTRA.withered.view
  const r = band(view)
  expect(r.alt).toContain('session used up, withered: the spend limit is reached')
  expect(r.source).toMatch(/class="hb-wbeat" style="animation-duration:2s;animation-delay:-[\d.]+s"/)
  expect(r.source).toContain('@keyframes hb-wbeat{0%,15%,30%,45%,100%{opacity:0}7.5%,22.5%,37.5%{opacity:1}}')
  expect(r.source).not.toContain('hb-pbeat')
  // no Poison effect over withered hearts: the credits pay no more
  expect(r.alt).not.toContain('Poison: credits paying')
  // with the spend limit above 0 they are poisoned, as before
  const p = band(STATES.poison.view)
  expect(p.source).toContain('hb-pbeat')
  expect(p.source).not.toContain('hb-wbeat')
  // the pack's withered heart where it has one
  K.useTextures({ v: 2, source: { label: 'test' }, sprites: { 'heart.witheredFull': sprite(9, 9, 1), 'heart.witheredHalf': sprite(9, 9, 2) } } as never)
  try {
    expect(band(view).source).toContain('heart.witheredFull')
  } finally {
    K.useTextures(null)
  }
})

test('Haste for auto-accept, Speed for fast mode, Night Vision for an effort of high or more; Night Vision goes first when the band is full', () => {
  const r = band(EXTRA['effects new'].view, { fast: true, width: 1400 })
  expect(r.alt).toContain('Haste: auto-accept on')
  expect(r.alt).toContain('Speed: fast mode on')
  expect(r.alt).toContain('Night Vision: effort max')
  expect(r.alt).not.toContain('Auto-accept on;')
  for (const e of ['low', 'medium']) expect(band(w({ model: { ...base.model, effort: e } })).alt).not.toContain('Night Vision')
  for (const e of ['high', 'xhigh', 'max']) expect(band(w({ model: { ...base.model, effort: e } }), { width: 1400 }).alt).toContain(`Night Vision: effort ${e}`)
  expect(band(w({ modes: ['auto'] })).alt).not.toContain('Speed')
  // ours where the pack has no picture: each its own drawing
  const d = new K.Defs('t')
  for (const n of ['haste', 'speed', 'nightVision']) K.effectIcon(d, n)
  expect(String(d).match(/id="t-fx-(haste|speed|nightVision)"/g)!.length).toBe(3)
  // the budget's first step after the hidden tooltips: Night Vision (the world is never held back for it)
  const huge = w({ model: { ...base.model, effort: 'max' }, moths: Array.from({ length: 8 }, (_, i) => `moth ${i}`), agents: 5 })
  const big = band(huge, { band: 'full' })
  if (big.held.length > 1) expect(big.held.slice(0, 2)).toEqual(['tooltips.hidden', 'effect.nightVision'])
})

test('the crafting table in his hotbar is the game\'s cube, its front left and its side right', () => {
  K.useTextures({ v: 2, source: { label: 'test' }, sprites: { 'tile.craftingTableFront': sprite(16, 16, 1), 'tile.craftingTableSide': sprite(16, 16, 2), 'tile.planks': sprite(16, 16, 3) } } as never)
  try {
    expect(drawName('craftingTable', true)).toBe('cube3.planks.craftingTableFront.craftingTableSide')
    K.useTextures({ v: 2, source: { label: 'test' }, sprites: { 'tile.craftingTableFront': sprite(16, 16, 1), 'tile.craftingTableSide': sprite(16, 16, 2), 'tile.planks': sprite(16, 16, 3), 'tile.craftingTableTop': sprite(16, 16, 0) } } as never)
    const name = drawName('craftingTable', true)!
    expect(name).toBe('cube3.craftingTableTop.craftingTableFront.craftingTableSide')
    const d = new K.Defs('c')
    expect(K.item(d, name)).toBe('#c-cube3-craftingTableTop-craftingTableFront-craftingTableSide')
    const s = String(d)
    expect(s).toMatch(/<g id="c-cube3-craftingTableTop-craftingTableFront-craftingTableSide"><use href="#[^"]*tile\.craftingTableTop" transform="matrix\(\.5 \.25 -\.5 \.25 8 0\)"\/><g transform="matrix\(\.5 \.25 0 \.5 0 4\)"><use href="#[^"]*tile\.craftingTableFront"\/>/)
    expect(s).toMatch(/<g transform="matrix\(\.5 -\.25 0 \.5 8 8\)"><use href="#[^"]*tile\.craftingTableSide"\/>/)
  } finally {
    K.useTextures(null)
  }
  // no pack: as before (none of ours)
  expect(drawName('craftingTable', true)).toBe(null)
})

test('the mod\'s own notices in the game\'s plain system toast: no icon, the title yellow at 18, 7', () => {
  const r = band(base, { band: 'full', toast: { title: 'Pictures imported', text: '573 from your game', icon: 'system', agoMs: 1000 } })
  expect(r.alt).toContain('Pictures imported')
  const d = new K.Defs('s')
  const t = K.systemToast(d, 0, 0, 'Options saved', 'They stay on this PC')
  // our frame without the pack: the advancement toast's plate; no icon drawn at 8, 8
  expect(t).not.toContain('x="8" y="8"')
  K.useTextures({ v: 2, source: { label: 'test' }, sprites: { 'toast.system': sprite(160, 32, 1) } } as never)
  try {
    const d2 = new K.Defs('s2')
    expect(K.systemToast(d2, 0, 0, 'Options saved', 'They stay on this PC')).toContain('toast.system')
  } finally {
    K.useTextures(null)
  }
})

test('the Statistics picture pages its rows past the list, with the game\'s scroll bar beside them', () => {
  const data = { ...STATS, General: Array.from({ length: 30 }, (_, i) => [`Row ${i}`, String(i)]) }
  const sr = statRows('General', true)
  expect(sr.fit).toBe(12)
  const top = statistics(2, 'General', { data: data as never, controls: false })
  const mid = statistics(2, 'General', { data: data as never, controls: false, first: 12 })
  expect(top).not.toBe(mid)
  // the scroll bar: a 6 px track the list's height at x 319, its knob (h^2 / content) high, at least 32
  const d = new K.Defs('sb')
  const bar = scrollBar(d, 319, 24, 167, 6 + 30 * 11, 12 * 11)
  expect(bar).toContain('<rect x="319" y="24" width="6" height="143" fill="#000"/>')
  const knob = /<rect x="319" y="(\d+)" width="6" height="(\d+)" fill="#808080"\/>/.exec(bar)!
  expect(Number(knob[2])).toBe(Math.max(32, Math.floor((143 * 143) / 336)))
  expect(Number(knob[1])).toBe(Math.floor((132 * (143 - Number(knob[2]))) / (336 - 139)) + 24)
  expect(top).toContain('width="6" height="143" fill="#000"')
  // a short tab: no scroll bar, every row as before
  expect(statistics(2, 'General', { data: STATS as never, controls: false })).not.toContain('width="6" height="143"')
  expect(statsRowCount(data as never, 'General')).toBe(30)
})
