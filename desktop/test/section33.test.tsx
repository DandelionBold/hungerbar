// Job 1: New Year on the special days' base:
// the action bar counts the last hour of 31 December down, says Happy New Year! at midnight, and the world behind the chat
// shoots the game's fireworks through 1 January; an idle session draws each moment on time. Job 2: a kept reading never
// carries `got: 0`. Our own drawings only.
import { bandSize } from '../hooks/look/hud.js'
import { barAt } from '../hooks/look/winter.js'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { readingFrom, readingToKeep, resetOwn, shareReading, withShared } from '../hooks/collect.ts'
import type { ReadingWindow } from '../hooks/collect.ts'
import { demoNextAt, demoOpts, demoView } from '../hooks/demo.ts'
import { hudSvg, windowSvg } from '../hooks/look/hud.js'
import * as K from '../hooks/look/kit.js'
import { AHEAD_MS, DYES, fireworks, FLASH_R, MARKS, newYearNextAt, rise, sparks, STAGES } from '../hooks/look/newyear.js'
import { STATES } from '../hooks/look/states.js'
import { windowLayout } from '../hooks/look/world.js'
import { defaultsFrom, lookOptions, newYearOf, seasonOf } from '../hooks/options.ts'
import { windowScene } from '../hooks/sites/backdrop.ts'

const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN
const at = (y: number, m: number, d: number, h = 12, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s).getTime()
const T = at(2027, 1, 1, 0)
const WIN = { W: 1920, H: 539, col: 390 }
const mins = (now: number) => { const d = new Date(now); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 }
type Patch = Record<string, unknown>
const ultra = { ...(STATES.normal!.view as unknown as { world: object }), five: { left: 0, resetMs: null, resetLabel: null, ultra: true }, working: false }
const optsOf = (now: number, patch: Patch, prefix: string) => lookOptions({ ...defaultsFrom(), size: 2, ...patch } as never, { width: 780, now, mode: 'dark', moments: {}, idPrefix: prefix, localMinutes: mins(now) } as never)
const band = (now: number, patch: Patch = {}, view: Patch = {}, more: Patch = {}) => hudSvg({ ...ultra, ...view } as never, { ...optsOf(now, patch, 'hb'), ground: 'clear', ...more } as never)
const world = (now: number, patch: Patch = {}, view: Patch = {}) => windowSvg({ ...ultra, ...view } as never, { ...optsOf(now, patch, 'x'), ground: 'world' } as never, WIN as never)
const FW = 'class="x-fw"'

test('New Year runs from 23:00 on 31 December to the end of 1 January by his own calendar; Christmas is as it was', () => {
  expect([at(2026, 12, 31, 22, 59, 59), at(2026, 12, 31, 12), at(2027, 1, 2, 0)].map(seasonOf)).toEqual([null, null, null])
  expect([at(2026, 12, 31, 23), at(2026, 12, 31, 23, 59, 59), T, at(2027, 1, 1, 23, 59, 59)].map(seasonOf)).toEqual(['newyear', 'newyear', 'newyear', 'newyear'])
  expect([at(2026, 12, 24, 0), at(2026, 12, 26, 23), at(2027, 1, 6, 0), at(2027, 1, 8, 23)].map(seasonOf)).toEqual(['christmas', 'christmas', 'christmas', 'christmas'])
  expect([at(2026, 6, 1), at(2026, 12, 31, 23, 30), T, at(2027, 1, 1, 23)].map(newYearOf)).toEqual([T, T, T, T])
  expect(newYearOf(at(2027, 1, 2, 0))).toBe(at(2028, 1, 1, 0))
  // an ordinary day's options name nothing of it: its pictures are what they were
  expect((optsOf(at(2026, 12, 31, 20), {}, 'hb-') as { world: object }).world).not.toHaveProperty('season')
  expect((optsOf(at(2026, 12, 25), {}, 'hb-') as { world: object }).world).toMatchObject({ season: 'christmas' })
  expect((optsOf(at(2026, 12, 25), {}, 'hb-') as { world: object }).world).not.toHaveProperty('newYear')
})

test('the action bar says the minutes left at its marks for 3 s, counts the last minute each second, and greets for a minute', () => {
  const said = (off: number, patch: Patch = {}, view: Patch = {}, more: Patch = {}) => { const r = band(T + off, patch, view, more); const l = r.alt.split('; ').filter((a) => /New Year/.test(a)), b = barAt(T, T + off)?.text ?? '', i = l.indexOf(b); return l.filter((_, k) => k !== i) }
  expect(said(-HOUR)).toEqual(['New Year in 1 hour'])
  expect(said(-HOUR + 2900)).toEqual(['New Year in 1 hour'])
  expect(said(-HOUR + 3100)).toEqual([])
  expect(said(-10 * MIN + 500)).toEqual(['New Year in 10 minutes'])
  expect(said(-2 * MIN)).toEqual(['New Year in 2 minutes'])
  expect(said(-90 * SEC)).toEqual([])
  expect(said(-MIN)).toEqual(['New Year in 60 s'])
  expect(said(-10_000)).toEqual(['New Year in 10 s'])
  expect(said(0)).toEqual(['Happy New Year!'])
  expect(said(59_000)).toEqual(['Happy New Year!'])
  expect(said(61_000)).toEqual([])
  // Special days OFF, or News line OFF, says nothing; nor does the death screen, whose lines have that place
  for (const off of [-HOUR, -30_000, 0]) {
    expect(said(off, { worldSeasons: false })).toEqual([])
    expect(said(off, { showNews: false })).toEqual([])
    expect(said(off, {}, { five: { left: 0, resetMs: T + HOUR, resetLabel: '01:00', day: 'out' } })).toEqual([])
  }
  expect(band(T - 30_000, { worldSeasons: false }).source).not.toMatch(/-ny/)
  // a real event's line keeps the row; the count waits for it and comes back by itself
  const busy = band(T - 30_000, {}, {}, { news: { text: 'Session back at 21:40', agoMs: 1000 } })
  expect(busy.alt).toContain('Session back at 21:40')
  expect(busy.alt).not.toContain('New Year in 30 s')
  expect(busy.source).toContain('class="hb-aw" style="animation-delay:2.00s;animation-duration:28.00s"')
})

test('the count moves by CSS alone, phased by the clock: any picture of the last minute shows the right second, and the one before holds it ready', () => {
  // the delays of the two rolling figures and the greeting, in s from the picture
  const parts = (now: number) => {
    const s = band(now).source
    const ones = Number(/hb-nyo 10s steps\(10\) (-?[\d.]+)s infinite/.exec(s)![1]), tens = Number(/hb-nyt 60s steps\(6\) (-?[\d.]+)s both/.exec(s)![1])
    return { ones, tens, s }
  }
  // the second shown `ms` after a picture drawn at `now`: the strip is 0, 9, 8 ... 1, 0
  const STRIP = [0, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
  const shown = (now: number, ms: number) => {
    const { ones, tens } = parts(now), t = ms / 1000
    const o = ((((t - ones) % 10) + 10) % 10), k = Math.min(5, Math.max(0, Math.floor((t - tens) / 10 + 1e-6)))
    return STRIP[5 + k]! * 10 + STRIP[Math.floor(o + 1e-6)]!
  }
  for (const [off, ms, want] of [[-59_000, 0, 59], [-59_000, 58_500, 1], [-MIN, 1500, 59], [-MIN, 50_500, 10], [-30_000, 0, 30], [-30_000, 25_500, 5], [-10_250, 0, 11], [-10_000, 0, 10], [-9_000, 0, 9], [-60_500, 31_000, 30]] as const) expect([off, ms, shown(T + off, ms)]).toEqual([off, ms, want])
  // a picture drawn up to AHEAD_MS before holds the greeting for its moment, so a late redraw shows it on time
  expect(parts(T - 60_000).s).toContain('style="animation-delay:60.00s;animation-duration:60.00s"')
  expect(parts(T - 30_000).s).toContain('style="animation-delay:30.00s;animation-duration:60.00s"')
  // (the count too shows only in its own minute: never early, never under the greeting)
  expect(parts(T - 62_000).s).toContain('class="hb-aw" style="animation-delay:2.00s;animation-duration:60.00s"')
  expect(parts(T - 30_000).s).toContain('class="hb-aw" style="animation-delay:-30.00s;animation-duration:60.00s"')
  // Compact: the air bubbles step aside while a line has their row, and come back; Full has room for both
  expect(parts(T - 30_000).s).toContain('hb-nyb 120.00s steps(1,end) -30.00s forwards')
  expect(band(T - 30_000, { band: 'full' }).source).not.toContain('hb-nyb')
  // reduced motion with Stay still: the words without the rolling figures; Move anyway: no such rule
  expect(parts(T - 30_000).s).toContain('.hb-nys{display:none}@media (prefers-reduced-motion:reduce){.hb-nys{display:inline}.hb-nyr{display:none}}')
  expect(band(T - 30_000, { reducedMotion: 'move' }).source).not.toContain('hb-nys')
  // Still: words, nothing rolling, nothing waiting
  const still = band(T - 30_000, { motion: 'still' })
  expect(still.source).not.toMatch(/hb-ny[otb]/)
  expect(still.texts).toContain('New Year in under a minute')
  expect(still.texts).not.toContain('Happy New Year!')
  expect(band(T + 1000, { motion: 'still' }).texts).toContain('Happy New Year!')
})

test('no line covers a figure: at every moment, both bands, three widths and with every hotbar reading, it lies clear of the hearts, the food, the figures and the effects', () => {
  for (const width of [570, 780, 1200]) for (const b of ['compact', 'full']) for (const off of [-HOUR, -45 * MIN, -30_000, 1000]) {
    const now = T + off
    const r = hudSvg({ ...ultra, modes: ['plan', 'auto'] } as never, { ...lookOptions({ ...defaultsFrom(), size: 2, band: b, numbers: true } as never, { width, now, mode: 'dark', moments: {}, idPrefix: 'hb-', localMinutes: mins(now) } as never), ground: 'clear' } as never)
    const words = ['New Year in 1 hour', 'New Year in 45 minutes', 'New Year in 0:59', 'Happy New Year!'][[-HOUR, -45 * MIN, -30_000, 1000].indexOf(off)]!
    const W = Math.floor(width / 2), H = bandSize(width, 2, 1, b as 'compact', 1).H, y = b === 'compact' ? H - 48 : H - 68, w = K.textWidth(words) + 6, box = [Math.floor(W / 2) - Math.floor(K.textWidth(words) / 2) - 3, y - 1, w, 10]
    for (const z of r.zones as { id: string; x: number; y: number; w: number; h: number }[]) {
      // (the bubbles are away while a line has their row)
      if (z.id === 'bubbles') continue
      const hit = z.x / 2 < box[0]! + box[2]! && box[0]! < (z.x + z.w) / 2 && z.y / 2 < box[1]! + box[3]! && box[1]! < (z.y + z.h) / 2
      expect([width, b, off, z.id, hit]).toEqual([width, b, off, z.id, false])
    }
  }
})

test('the rocket and the bursts are the game\'s: its heights, its spark counts, its shapes and the dyes\' firework colours', () => {
  // one, two and three gunpowder: 20 to 31, 30 to 41, 40 to 51 ticks; 8 to 20, 18 to 34, 32 to 52 blocks (minecraft.wiki)
  expect([20, 31, 30, 41, 40, 51].map((n) => Math.floor(rise(n)))).toEqual([8, 20, 18, 34, 33, 53])
  // half of each (the other half mirrored): 98, 386, 121, 265, 70 sparks
  expect((['small', 'large', 'star', 'creeper', 'burst'] as const).map((s) => sparks(s).length)).toEqual([49, 193, 61, 133, 35])
  const far = (s: 'small' | 'large') => Math.max(...sparks(s).map(([x, y]) => Math.hypot(x, y)))
  // (0.5 and 0.25 blocks a tick, 91% kept each tick: 5.6 and 2.8 blocks out)
  expect(Math.abs(far('large') / 8 - 5.6)).toBeLessThan(0.4)
  expect(Math.abs(far('small') / 8 - 2.8)).toBeLessThan(0.4)
  expect(DYES).toMatchObject({ red: '#B3312C', yellow: '#DECF2A', lime: '#41CD34', lightBlue: '#6689D3', orange: '#EB8844' })
})

test('the fireworks start at midnight, grow quieter, end with 1 January; Special days OFF shows none; Still holds them; they stay out of the chat column', () => {
  const at0 = world(T)!, off = world(T, { worldSeasons: false })!
  expect(at0.source).toContain(FW)
  expect(off.source).not.toMatch(/x-f[wbr]/)
  for (const t of [T - AHEAD_MS - 1000, at(2027, 1, 2, 0), at(2026, 12, 25)]) expect(world(t)!.source).not.toContain(FW)
  // a tube for each rocket in the air at once: six at midnight, then two
  const tubes = (t: number, patch: Patch = {}) => (world(t, patch)!.source.match(/class="x-fx"/g) ?? []).length
  expect([tubes(T), tubes(T + 9 * MIN), tubes(T + 11 * MIN), tubes(T + 5 * HOUR), tubes(T + 23 * HOUR)]).toEqual([6, 6, 2, 2, 2])
  // ready before midnight, waiting for it (its first rocket goes up at midnight on the clock), whatever draws late
  const before = world(T - 60_000)!.source
  expect(before).toContain('--t:60s')
  expect(at0.source).toContain('--t:0s')
  expect(world(T + 12_345)!.source).toContain('--t:-12.35s')
  // (and where nothing may move, not before midnight)
  expect(before).toContain('@media (prefers-reduced-motion:reduce){.x-fw{display:none}}')
  expect(at0.source).not.toContain('.x-fw{display:none}')
  // a rocket is not there until it goes up, and none of it lies over the soil
  expect(at0.source).toContain('{0%,29.286%,100%{opacity:0}.143%{opacity:1}}')
  expect(at0.source).toMatch(/class="x-fw" clip-path="url\(#x-fwc\)"/)
  // Still: held bursts, no animation of theirs, none before midnight
  const still = world(T + 5000, { motion: 'still' })!.source
  expect(still).toContain('stroke-linecap="square"')
  expect(still).not.toMatch(/x-f[rstxk]"/)
  expect(world(T - 1000, { motion: 'still' })!.source).not.toContain('stroke-linecap="square"')
  // no rocket ever comes behind the chat (its column with the margin), wherever it stands, on any stage, in any window
  for (const [W, H, col] of [[1920, 539, 390], [1920, 380, 390], [1920, 539, 600]] as const) {
    const lay = windowLayout(W, H, col)!
    for (const s of STAGES) {
      const d = new K.Defs('q'), svg = fireworks(d as never, lay as never, { T, now: T + s.from + 1000, live: true })
      const bases = [...svg.matchAll(/<g transform="translate\((\d+) \d+\)"><g class="q-fx"/g)].map((m) => Number(m[1]))
      const css = d.css.join('')
      bases.forEach((x, k) => {
        const hops = [...new RegExp(`@keyframes q-fx${k}\\{(.*?\\})\\}`).exec(css)![1]!.matchAll(/translateX\((-?\d+)px\)/g)].map((m) => x + Number(m[1]))
        for (const p of hops) expect(p + FLASH_R <= lay.hide[0]! || p - FLASH_R >= lay.hide[1]!).toBe(true)
      })
      // none over the window's top
      for (const m of svg.matchAll(/translate\(0 -([\d.]+)\)/g)) expect(lay.gy - Number(m[1]) - 45).toBeGreaterThan(-1)
    }
  }
})

test('the budget lets the fireworks go before the stars and anything that tells him something, and never passes its limit', () => {
  const full = world(T)!, room = (max: number) => windowSvg(ultra as never, { ...optsOf(T, {}, 'x'), ground: 'world' } as never, WIN as never, max)!
  expect(full.held).toEqual([])
  expect(full.source.length).toBeLessThan(99_000)
  const few = room(full.source.length)
  expect(few.held).not.toContain('sky.stars')
  let r = few
  for (let max = full.source.length; max > full.source.length - 16_000; max -= 400) {
    r = room(max)
    expect(r.source.length).toBeLessThan(max)
    const h = r.held
    if (h.includes('world.fireworks')) expect(h.indexOf('world.fireworks.few')).toBeLessThan(h.indexOf('world.fireworks'))
    for (const later of ['sky.stars', 'world.crew', 'world.phantoms']) if (h.includes(later)) expect(h.indexOf('world.fireworks')).toBeLessThan(h.indexOf(later))
    if (h.includes('world.fireworks')) break
  }
  expect(r.held).toContain('world.fireworks')
  expect(r.source).not.toContain(FW)
  // an ordinary day's ladder names none of it
  expect(windowSvg(ultra as never, { ...optsOf(at(2026, 12, 20), {}, 'x'), ground: 'world' } as never, WIN as never, 30_000)?.held ?? []).not.toContain('world.fireworks')
})

test('the two demos play on any day, their midnight by their own start, at night whatever the time is', () => {
  const t0 = at(2026, 6, 3, 14)
  for (const [name, off] of [['new year countdown', 30_000], ['new year fireworks', 3_000]] as const) {
    const d = { name, t0 }, v = demoView(d)!, o = demoOpts(d, t0)
    expect((v.world as { newYear?: number }).newYear).toBe(t0 + off)
    expect(o.tick).toBe(18_000)
    // drawn again at its midnight, then at the greeting's end
    expect(demoNextAt(d, t0 + 100)).toBe(t0 + off)
    expect(demoNextAt(d, t0 + off + 100)).toBe(t0 + off + MIN)
    const opts = { ...defaultsFrom(), size: 2, backdrop: 'world' }
    const b = hudSvg(v as never, { ...lookOptions(opts as never, { width: 780, now: t0, mode: 'dark', moments: {}, idPrefix: 'hb-' } as never), ground: 'clear', tick: o.tick } as never)
    expect(b.alt).toContain(`New Year in ${off / 1000} s`)
    const box = { width: 3840, height: 1078, column: 780 }, w = windowScene(v as never, opts as never, t0, box, { tick: o.tick })!
    expect(w.source).toContain('class="hbbd-fw"')
    expect(w.source.length).toBeLessThan(100_000)
  }
  // a demo of another kind has no part in it, and on Christmas a New Year demo is New Year's
  expect(demoOpts({ name: 'christmas', t0 }, t0).tick).toBeUndefined()
  expect(windowSvg(demoView({ name: 'new year fireworks', t0 }) as never, { ...optsOf(at(2026, 12, 25), {}, 'x'), now: t0, ground: 'world' } as never, WIN as never)!.source).not.toContain('#8E1F1B')
})

test('the next moment is known: each line\'s start and end, the count, midnight, each stage, the end of 1 January', () => {
  expect(newYearNextAt(T, T - 5 * HOUR)).toBe(T - HOUR)
  expect(newYearNextAt(T, T - HOUR)).toBe(T - HOUR + 3000)
  expect(newYearNextAt(T, T - HOUR + 3000)).toBe(T - 45 * MIN)
  expect(newYearNextAt(T, T - 2 * MIN + 3000)).toBe(T - MIN)
  expect(newYearNextAt(T, T - MIN)).toBe(T)
  expect([T, T + MIN, T + 10 * MIN, T + HOUR].map((t) => newYearNextAt(T, t))).toEqual([T + MIN, T + 10 * MIN, T + HOUR, T + 24 * HOUR])
  expect(newYearNextAt(T, T + 24 * HOUR)).toBeNull()
  expect(newYearNextAt(null, T)).toBeNull()
  expect([...MARKS]).toEqual([...MARKS].sort((a, b) => b - a))
})

// ---------- the whole mod ----------
const HOME = 'C:/u', ID = '00000000-1111-4222-8333-444444444444'
function engine(on: On, now: number, options: Record<string, unknown>) {
  const w = { store: new Map<string, unknown>([['options-v1', options]]), draws: 0, clock: mock.clock(on, { now }) }
  on('store.get', (_, e) => ({ value: w.store.get(e.key) }))
  on('store.set', (_, e) => (w.store.set(e.key, JSON.parse(JSON.stringify(e.value))), { value: undefined }))
  on('store.delete', (_, e) => (w.store.delete(e.key), { value: undefined }))
  on('store.keys', () => ({ value: [...w.store.keys()] }))
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: now - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [{ kind: 'seven_day', percentUsed: 7, resetsAt: new Date(T + 48 * HOUR).toISOString() }], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
  on('session.id', () => ({ value: ID }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.337' } as never }))
  on('settings.read', () => ({ value: {} as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('fs.read', () => { throw new Error('ENOENT') })
  on('fs.exists', () => ({ value: false }))
  on('fs.stat', () => { throw new Error('ENOENT') })
  on('fs.list', () => { throw new Error('ENOENT') })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } as never }))
  on('command.register', () => ({ value: { command: 'hb' } as never }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => (w.draws++, { value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
  return w
}
const idle = async ($: Engine) => { await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true }) }

/** From two seconds before a moment: how many redraws until just before it, and whether it is drawn again within half a
 *  second after it. */
const near = async (w: ReturnType<typeof engine>, t: number) => {
  await w.clock.set(t - 2 * SEC)
  const was = w.draws
  await w.clock.set(t - 100)
  const early = w.draws - was
  await w.clock.set(t + 500)
  return [early, w.draws - was > early]
}
test('the whole mod: a session nobody touches draws the countdown\'s start at its moment', async ($, on) => {
  const w = engine(on, T - HOUR - 40 * SEC, { v: 5, backdrop: 'world' })
  await idle($)
  expect(await near(w, T - HOUR)).toEqual([0, true])
})
test('the whole mod: and its last minute, and midnight', async ($, on) => {
  const w = engine(on, T - 97 * SEC, { v: 5, backdrop: 'world' })
  await idle($)
  expect(await near(w, T - MIN)).toEqual([0, true])
  expect(await near(w, T)).toEqual([0, true])
})

test('the whole mod: with Special days OFF nothing is drawn for it', async ($, on) => {
  const w = engine(on, T - 97 * SEC, { v: 5, backdrop: 'world', worldSeasons: false })
  await idle($)
  for (const t of [T - MIN, T]) {
    await w.clock.set(t - 2 * SEC)
    const was = w.draws
    await w.clock.set(t + 500)
    expect(w.draws - was).toBe(0)
  }
})

// ---------- job 2 ----------
const END = new Date(T + 90 * HOUR).toISOString()
const week = (percentUsed: number): ReadingWindow => ({ kind: 'seven_day', percentUsed, resetsAt: END })

test('a kept reading never carries got 0, and one that does is read by its time: 3% draws and 100% is not written back', async () => {
  const NOW = T
  // a session's first look with no last turn does not know when it saw its figures: nothing is said about it
  expect(readingToKeep([week(3)], null, NOW, NOW, 0)).toEqual({ v: 1, at: NOW, limits: [week(3)] })
  expect(readingToKeep([week(3)], null, NOW, NOW, NOW - 5)).toEqual({ v: 1, at: NOW, limits: [week(3)], got: NOW - 5 })
  const old = { v: 1, at: NOW - MIN, limits: [week(3)], got: 0 }
  expect(readingFrom(old)).toEqual({ v: 1, at: NOW - MIN, limits: [week(3)] })
  // the pure rules, given such a reading as it is
  expect(readingToKeep([week(100)], old as never, NOW, NOW, NOW - 10 * MIN)).toBeNull()
  expect(withShared({ rateLimits: [week(100)], context: null, cost: null, startedAt: null } as never, old as never, NOW, 15, { h5: null, week: null }, NOW - 10 * MIN).usage?.rateLimits).toEqual([week(3)])
  // and through the store: a session still holding 100%, at work on a new turn (first seen at its last turn's end, or not
  // known when at all)
  for (const lastTurnEnd of [NOW - 10 * MIN, null]) {
    resetOwn()
    const sets: unknown[] = [], $ = { store: { get: async () => old, set: async (_: string, v: unknown) => { sets.push(v) } } }
    const r = await shareReading($ as never, { rateLimits: [week(100)], context: null, cost: null, startedAt: null } as never, { working: true, lastTurnEnd } as never, NOW, 15)
    expect([r.from, r.usage?.rateLimits, sets]).toEqual(['shared', [week(3)], []])
  }
  resetOwn()
})
