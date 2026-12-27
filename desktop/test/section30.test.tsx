// Christmas. The game shows
// its Christmas chests from 24 to 26 December; the same three days round 7 January too ("Both dates"). Our drawings only.
import { expect, test } from 'claude-code/testing'
import { EXTRA } from '../hooks/look/demo.js'
import { windowSvg } from '../hooks/look/hud.js'
import { STATES } from '../hooks/look/states.js'
import { defaultsFrom, lookOptions, optionsFrom, seasonOf } from '../hooks/options.ts'

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
const draw = (now: number, patch: Record<string, unknown> = {}, world: Record<string, unknown> = {}) => {
  const base = STATES.normal!.view as unknown as { world: object }
  const o = lookOptions({ ...defaultsFrom(), ground: 'world', size: 2, ...patch } as never, { width: 1920, now, mode: 'dark', moments: {}, idPrefix: 'x-', localMinutes: 720 } as never)
  return windowSvg({ ...base, working: false, world: { ...base.world, ...world } } as never, o as never, { W: 1920, H: 539, col: 390 } as never).source
}
const RED = 'fill="#8E1F1B"' // our own present's side, when the pack has no Christmas chest

test('Christmas is 24 to 26 December and 6 to 8 January by his own calendar, from midnight to midnight', () => {
  for (const [y, m, d] of [[2026, 12, 24], [2026, 12, 26], [2027, 1, 6], [2027, 1, 8]] as const) for (const h of [0, 23]) expect(seasonOf(at(y, m, d, h))).toBe('christmas')
  for (const [y, m, d] of [[2026, 12, 23], [2026, 12, 27], [2027, 1, 5], [2027, 1, 9], [2026, 11, 25], [2027, 2, 7]] as const) for (const h of [0, 23]) expect(seasonOf(at(y, m, d, h))).toBeNull()
})

test('a present stands by his bed on those days only; Special days OFF, or no bed, shows none; the demo shows it on any day', () => {
  expect(draw(at(2026, 12, 25))).toContain(RED)
  expect(draw(at(2027, 1, 7))).toContain(RED)
  expect(draw(at(2026, 12, 25)).length).toBeLessThan(100_000)
  expect(draw(at(2026, 12, 20))).not.toContain(RED)
  // an ordinary day's options name no season at all: the picture is what it was before
  expect((lookOptions(defaultsFrom(), { width: 1920, now: at(2026, 12, 20) } as never) as { world: object }).world).not.toHaveProperty('season')
  expect(draw(at(2026, 12, 25), { worldSeasons: false })).not.toContain(RED)
  expect(draw(at(2026, 12, 25), { worldHome: 'none' })).not.toContain(RED)
  const demo = (EXTRA as unknown as Record<string, { view: { world: { season?: string } } }>).christmas!
  expect(demo.view.world.season).toBe('christmas')
  expect(draw(at(2026, 6, 1), {}, { season: demo.view.world.season })).toContain(RED)
})

test('Special days is ON for everyone, and an older stored object keeps its other choices', () => {
  expect(defaultsFrom().worldSeasons).toBe(true)
  expect(optionsFrom({ v: 5, backdrop: 'world', veil: 50 })).toMatchObject({ worldSeasons: true, backdrop: 'world', veil: 50 })
  expect(optionsFrom({ v: 5, worldSeasons: false }).worldSeasons).toBe(false)
})
