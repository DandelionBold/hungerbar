// The holidays: snow, and a boss bar that counts to New Year, from Christmas Eve to 8 January. Our drawings only.
import { expect, test } from 'claude-code/testing'
import { applyDemo, demoNextAt, newYearTime } from '../hooks/demo.ts'
import { bandSize, hudSvg, windowSvg } from '../hooks/look/hud.js'
import { STATES } from '../hooks/look/states.js'
import { layerBack, notePointerFault, pointerFault, resetPointerFault } from '../hooks/sites/band.tsx'
import { barAt, barNextAt } from '../hooks/look/winter.js'
import { defaultsFrom, lookOptions, newYearOf, winterOf } from '../hooks/options.ts'

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime()
const T = at(2027, 1, 1, 0)
const draw = (now: number, patch: Record<string, unknown> = {}, more: Record<string, unknown> = {}) => {
  const base = STATES.normal!.view as unknown as { world: object }
  const o = lookOptions({ ...defaultsFrom(), ground: 'world', size: 2, ...patch } as never, { width: 1920, now, mode: 'dark', moments: {}, idPrefix: 'hbbd', localMinutes: 720 } as never)
  return windowSvg({ ...base, working: false, ...more } as never, o as never, { W: 1920, H: 539, col: 390 } as never).source
}

const band = (now: number, patch: Record<string, unknown> = {}, more: Record<string, unknown> = {}) =>
  hudSvg({ ...STATES.normal!.view, ...more } as never, { ...lookOptions({ ...defaultsFrom(), ...patch } as never, { width: 742, now, mode: 'dark', moments: {}, idPrefix: 'x-', localMinutes: 720 } as never) } as never) as { alt: string; h: number; source: string }

test('the holidays are 24 December to 8 January by his own calendar; they count to midnight until 1 January is over', () => {
  for (const [y, m, d] of [[2026, 12, 24], [2026, 12, 26], [2026, 12, 31], [2027, 1, 1]] as const) for (const h of [0, 23]) expect(winterOf(at(y, m, d, h))).toBe(T)
  for (const [y, m, d] of [[2027, 1, 2], [2027, 1, 8]] as const) for (const h of [0, 23]) expect(winterOf(at(y, m, d, h))).toBe(0)
  for (const [y, m, d] of [[2026, 12, 23], [2027, 1, 9], [2026, 7, 1]] as const) for (const h of [0, 23]) expect(winterOf(at(y, m, d, h))).toBeNull()
  expect(newYearOf(at(2026, 12, 26))).toBe(T)
})

test('the bar says days and hours, then hours, then minutes, then the greeting for a day, and empties to midnight', () => {
  const says = (now: number) => barAt(T, now)?.text ?? null
  expect(says(at(2026, 12, 26, 14))).toBe('New Year in 5 days 10 hours')
  expect(says(at(2026, 12, 30, 0))).toBe('New Year in 2 days')
  expect(says(at(2026, 12, 30, 23))).toBe('New Year in 1 day 1 hour')
  expect(says(at(2026, 12, 31, 14, 20))).toBe('New Year in 9 hours')
  expect(says(at(2026, 12, 31, 23, 20))).toBe('New Year in 40 minutes')
  expect(says(T - 30_000)).toBe('New Year in 1 minute')
  expect(says(T + 1000)).toBe('Happy New Year!')
  expect(says(at(2027, 1, 2, 0))).toBeNull()
  expect(barAt(0, at(2027, 1, 5))).toBeNull()
  expect(barAt(T, at(2026, 12, 24, 0))!.share).toBe(1)
  expect(barAt(T, at(2026, 12, 28, 0))!.share).toBe(0.5)
})

test('its next change is always ahead, and every change of its words is one of them', () => {
  for (let now = at(2026, 12, 24, 0); now < at(2027, 1, 2, 0); now += 7 * 60_000) {
    const next = barNextAt(T, now)
    expect(next! > now).toBe(true)
    expect(barAt(T, next! - 1)?.text).toBe(barAt(T, now)?.text)
  }
  expect(barNextAt(T, at(2027, 1, 2, 0))).toBeNull()
})

test('it snows on those days only; Special days OFF shows none; Still holds the flakes; every picture keeps the budget', () => {
  const day = draw(at(2026, 12, 26))
  expect(day).toContain('hbbd-snow')
  expect(day.length).toBeLessThan(100_000)
  expect(draw(at(2027, 1, 5))).toContain('hbbd-snow')
  for (const off of [draw(at(2026, 12, 20)), draw(at(2027, 1, 9)), draw(at(2026, 12, 26), { worldSeasons: false })]) { expect(off).not.toContain('hbbd-snow') }
  const still = draw(at(2026, 12, 26), { motion: 'still' })
  expect(still).toContain('hbbd-snow')
  expect(still).not.toContain('@keyframes hbbd-snow')
})

test('the bar stands with the other boss bars over the HUD, its words over it; the band makes room for them; Boss bar parts off, or F1, shows none', () => {
  const plain = band(at(2026, 12, 20)), day = band(at(2026, 12, 26, 14))
  expect(day.alt).toContain('New Year in 5 days 10 hours')
  expect(plain.alt).not.toContain('New Year')
  expect(day.h).toBe(plain.h + 2 * (8 + 10))
  expect(bandSize(742, 2, 1, 'compact', 1).H).toBe(bandSize(742, 2, 0).H + 18)
  expect(band(at(2027, 1, 1)).alt).toContain('Happy New Year!')
  expect(band(at(2027, 1, 5)).alt).not.toContain('New Year')
  expect(band(at(2026, 12, 26), { worldSeasons: false }).alt).not.toContain('New Year')
  expect(band(at(2026, 12, 26), { showDeathScreen: true }).source.length).toBeLessThan(100_000)
})

test('New Year at a time he names: that time today, over his own reading; its next moment is known', () => {
  const now = at(2026, 12, 26, 14, 45), T3 = at(2026, 12, 26, 15)
  expect(newYearTime('new year 15:00', now)).toBe(T3)
  expect(newYearTime(' New  Year at 15.00', now)).toBe(T3)
  expect(newYearTime('new year 14:00', now)).toBe('past')
  for (const no of ['new year countdown', 'new year 25:00', 'christmas', '']) expect(newYearTime(no, now)).toBeNull()
  const live = STATES.normal!.view as never, d = { name: 'new year countdown', t0: now, at: T3 }
  const shown = applyDemo(live, d) as unknown as { five: unknown; world: { newYear: number; season: string } }
  expect(shown.five).toEqual((live as { five: unknown }).five)
  expect([shown.world.newYear, shown.world.season]).toEqual([T3, 'newyear'])
  expect(demoNextAt(d, now + 10_000)).toBe(now + 60_000)
  expect(band(now, {}, shown as never).alt).toContain('New Year in 15 minutes')
})

test('a demo counts to its own midnight on any day', () => {
  const now = at(2026, 7, 1), base = STATES.normal!.view as unknown as { world: object }
  const pic = draw(now, {}, { demo: true, world: { ...base.world, season: 'newyear', newYear: now + 30_000 } })
  expect(pic).toContain('hbbd-snow')
  expect(band(now, {}, { demo: 'x', world: { ...base.world, season: 'newyear', newYear: now + 30_000 } }).alt).toContain('New Year in 1 minute')
})

test('a hover layer that is out comes back at once, not after its wait, when somebody is there (the session opened, a prompt sent)', () => {
  const asked: string[] = []
  const $ = { ui: { invalidate: (e: string) => void asked.push(e) } } as never
  resetPointerFault()
  expect(layerBack($)).toBe(false) // it was not out: nothing is drawn again
  for (let i = 0; i < 5; i++) notePointerFault('did not answer a render within 2000ms')
  expect(layerBack($)).toBe(true)
  expect(pointerFault()).toBeNull()
  expect(asked).toEqual(['ui.render'])
  expect(layerBack($)).toBe(false) // the wait's own try, coming later, does nothing more
  notePointerFault('again')
  expect(layerBack({ ui: {} } as never)).toBe(false) // never throws
  resetPointerFault()
})
