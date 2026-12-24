// The holidays' snow golem: snow taken off his animals' ground with his shovel, four snowballs a block, two blocks and a
// carved pumpkin stacked in front of his bed; the golem walks about by his house. Our drawings only.
import { expect, mock, test } from 'claude-code/testing'
import { applyOp, count, decideVisit, INV0, invFrom, nextWorldChange, settle, withKit } from '../hooks/inventory.ts'
import type { Inv } from '../hooks/inventory.ts'
import { golemCell, golemWalk, placeOf, snowBack, snowGone, STAY, visitPlan } from '../hooks/look/idle.js'
import { invViewOf } from '../hooks/inv-view.js'
import { windowSvg } from '../hooks/look/hud.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { biomeOf } from '../hooks/look/world.js'

void mock // (the kit's import line as the other files have it, so the slow runner gives these tests its time too)

const base = STATES.normal!.view as unknown as { world: Record<string, unknown> }
const HOUSE = { rows: ['..lll..', '.lpppl.', '.pgpgp.', '.ppDpp.', '.lpdpl.'], built: 22 }
const seedOf = (b: string) => Array.from({ length: 200 }, (_, i) => 'hb-' + i).find((s) => biomeOf(s) === b)!
const pic = (inv: Partial<Inv> = {}, o: { seed?: string; winter?: number | null; visits?: unknown[]; motion?: string } = {}) => {
  const seed = o.seed ?? seedOf('plains'), full = { ...INV0, ...inv } as Inv
  const v = { ...base, working: false, world: { ...base.world, seed, house: HOUSE, inv: invViewOf(full as never, (o.visits ?? []) as never, { seed, wood: 'oak' } as never) } }
  return windowSvg(v as never, { scale: 2, mode: 'dark', ground: 'world', motion: o.motion ?? 'lively', now: NOW, idPrefix: 'hbbd', moments: {}, world: { winter: o.winter === undefined ? NOW + 86_400_000 : o.winter } } as never, { W: 1920, H: 539, col: 390 } as never)!
}
const places = pic().places!
const f = { wood: 'oak', seed: seedOf('plains'), tier: 'diamond', places } as never
const KIT = { 'pickaxe-diamond': 1, 'shovel-diamond': 1, 'axe-diamond': 1, 'hoe-diamond': 1 }
const inv = (items: Record<string, number>, more: Partial<Inv> = {}) => ({ ...INV0, table: true, furnace: true, food: { h: 20, s: 5 }, fence: 11, post: true, lamp: 1, ...more, items: { ...KIT, ...items } }) as Inv
/** every change of a visit, each at its moment, as the band applies them. */
const run = (i: Inv, v: NonNullable<ReturnType<typeof decideVisit>>, stop: string) => visitPlan(v as never, placeOf(places as never, stop as never, {} as never)).ops.reduce((c, [t, op]) => applyOp(c, op, v as never, v.t0 + t, f), i)

test('snow lies for a golem only in the holidays, on grass where it does not melt', () => {
  expect(places.snow).toBe(true)
  expect(pic({}, { winter: null }).places!.snow).toBeUndefined()
  expect(pic({}, { seed: seedOf('cherry') }).places!.snow).toBe(true)
  for (const b of ['savanna', 'desert', 'badlands']) expect(pic({}, { seed: seedOf(b) }).places!.snow).toBeUndefined()
})

test('at his animals he takes eight layers of snow, a snowball each, and makes two snow blocks', () => {
  const v = decideVisit(inv({}), 'pen', NOW, 0, f)!
  expect(v).toMatchObject({ act: 'snow', p: { shovel: 'shovel-diamond', make: 2 } })
  const cells = (v.p as { cells: number[] }).cells
  expect(cells.length).toBe(8)
  expect(cells).not.toContain(0)
  expect(visitPlan(v as never, placeOf(places as never, 'pen', {} as never)).ms).toBeLessThanOrEqual(STAY.pen)
  const a = run(inv({}), v, 'pen')
  expect([count(a, 'snowball'), count(a, 'snowBlock'), a.snow!.d.length, a.snow!.g]).toEqual([0, 2, 8, null])
  // enough: his animals again
  expect(decideVisit(a, 'pen', NOW + 60_000, 1, f)?.act).not.toBe('snow')
  // no shovel, no snow: nothing taken
  expect(decideVisit({ ...inv({}), items: { 'axe-diamond': 1 } }, 'pen', NOW, 0, f)?.act).not.toBe('snow')
  expect(decideVisit(inv({}), 'pen', NOW, 0, { ...(f as object), places: { ...places, snow: undefined } } as never)?.act).not.toBe('snow')
  // the snow he took lies again after 1 to 6 minutes; the band is drawn again then
  for (const [c, t] of a.snow!.d) { expect(snowBack(c, t) - t).toBeGreaterThanOrEqual(60_000); expect(snowBack(c, t) - t).toBeLessThanOrEqual(360_000) }
  expect(snowGone(a.snow, NOW + 30_000).length).toBe(8)
  expect(snowGone(a.snow, NOW + 400_000).length).toBe(0)
  const first = Math.min(...a.snow!.d.map(([c, t]) => snowBack(c, t)))
  expect(nextWorldChange(a, {}, { ...places, stroll: false, spots: undefined, bedAt: undefined } as never, NOW + 30_000, 600_000, 'diamond', 'x')).toBe(first)
})

test('by his house he carves a pumpkin, stacks two snow blocks and puts the pumpkin on last; one golem only', () => {
  const have = { snowBlock: 2, pumpkin: 1, shears: 1 }
  const v = decideVisit(inv(have), 'craft', NOW, 0, f)!
  expect(v).toMatchObject({ act: 'snowman', p: { axe: 'axe-diamond', busy: false } })
  const plan = visitPlan(v as never, placeOf(places as never, 'craft', {} as never))
  expect(plan.ms).toBeLessThanOrEqual(STAY.craft)
  expect(plan.hand.map((h) => h[1])).toEqual(['pumpkin', 'shears', 'axe-diamond', null, 'snowBlock', 'carvedPumpkin', null])
  const b = run(inv(have), v, 'craft')
  expect([count(b, 'snowBlock'), count(b, 'pumpkin'), count(b, 'pumpkinSeeds'), count(b, 'shears'), Number.isFinite(b.snow!.g)]).toEqual([0, 0, 4, 1, true])
  // the band is drawn again as it stands up, so it walks
  expect(nextWorldChange({ ...inv(have), visit: { ...v, o: 0, done: 0 } } as Inv, {}, { ...places, stroll: false, spots: { six: places.spots!.six }, bedAt: undefined } as never, NOW, 60_000, 'diamond', 'x')).toBe(b.snow!.g! + 50)
  // each missing thing: no golem; and never a second
  for (const k of Object.keys(have)) expect(decideVisit(inv({ ...have, [k]: 0 }), 'craft', NOW, 0, f)?.act).not.toBe('snowman')
  expect(decideVisit({ ...inv(have), snow: b.snow }, 'craft', NOW, 0, f)?.act).not.toBe('snowman')
  expect(decideVisit({ ...inv({}), snow: b.snow }, 'pen', NOW, 0, f)?.act).not.toBe('snow')
  // with his jack o'lantern on the first block he carves on the golem's own
  const bz = decideVisit(inv(have, { jack: 5 }), 'craft', NOW, 0, f)!
  expect(bz).toMatchObject({ act: 'snowman', p: { busy: true } })
  expect(visitPlan(bz as never, placeOf(places as never, 'craft', {} as never)).ms).toBeLessThanOrEqual(STAY.craft)
})

test('his present is a pair of shears; his first pumpkin is kept whole for the golem', () => {
  expect([count(withKit(INV0, 'diamond', true), 'shears'), count(withKit(INV0, 'diamond'), 'shears')]).toEqual([1, 0])
  expect(count(withKit({ ...INV0, snow: { d: [], g: 5 } }, 'diamond', true), 'shears')).toBe(0)
  const w = decideVisit(inv({}), 'garden', NOW, 0, f)!
  expect(w).toMatchObject({ act: 'wildpumpkin', p: { keep: true } })
  const a = run(inv({}), w, 'garden')
  expect([count(a, 'pumpkin'), count(a, 'pumpkinSeeds'), a.patch!.wild != null]).toEqual([1, 0, true])
  // on any other day: four seeds of it, as before
  const o = run(inv({}), { ...w, p: { axe: 'axe-diamond' } } as never, 'garden')
  expect([count(o, 'pumpkin'), count(o, 'pumpkinSeeds')]).toEqual([0, 4])
  // his jack o'lantern waits for a second pumpkin
  const j = { pumpkin: 1, shears: 1, torch: 2 }
  expect(decideVisit(inv(j), 'craft', NOW, 0, f)?.act).not.toBe('jack')
})

test('the golem walks a closed loop by his house, standing 6 s first; kept in the store', () => {
  const six = places.spots!.six as { jack: number }, x0 = golemCell(six) + 4
  for (const s of ['a', 'b', 'c', 'd']) {
    const w = golemWalk(s, x0, x0 - 70, x0 + 10)
    expect([w.pts[0]![1], w.pts[w.pts.length - 1]![1]]).toEqual([x0, x0])
    expect(w.pts[1]![0]).toBe(6000)
    for (let i = 1; i < w.pts.length; i++) {
      const [t0, a, , go] = w.pts[i - 1]!, [t1, b] = w.pts[i]!
      expect(t1).toBeGreaterThanOrEqual(t0)
      if (!go) expect(b).toBe(a)
      expect(b >= x0 - 70 && b <= x0 + 10).toBe(true)
    }
  }
  const snow = { d: [[3, NOW - 1000]] as [number, number][], g: NOW - 5000 }
  expect(invFrom(JSON.parse(JSON.stringify({ ...INV0, snow }))).snow).toEqual(snow)
  expect(invFrom({ snow: { d: 'x', g: 'y' } }).snow).toEqual({ d: [], g: null })
  expect(invFrom({}).snow).toBeNull()
  const drawn = pic({ snow }), still = pic({ snow }, { motion: 'still' })
  expect(drawn.source).toContain('id="hbbd-snowgolem-f"')
  expect(drawn.source).toContain('hbbd-sgx')
  expect(still.source).toContain('id="hbbd-snowgolem-f"')
  expect(still.source).not.toContain('hbbd-sgx')
  expect(pic().source).not.toContain('snowgolem')
  // it stays when the snow has gone
  expect(pic({ snow }, { winter: null }).source).toContain('snowgolem')
})

test('left alone in the holidays, a new world has its golem within a quarter of an hour', () => {
  const live = { walk: { x0: places.home, x1: places.home, t0: NOW - 1000, W: places.W }, strollFrom: NOW, lastTurnEnd: NOW - 30_000 }
  let c = { ...withKit(INV0, 'diamond', true), counted: NOW, table: true } as Inv, at: number | null = null
  for (let t = NOW; t <= NOW + 900_000 && at === null; t += 30_000) {
    c = settle(c, live as never, { ...places, stroll: true } as never, t, { seed: seedOf('plains'), wood: 'oak', tier: 'diamond' } as never)
    if (Number.isFinite(c.snow?.g)) at = c.snow!.g! - NOW
  }
  expect(at).not.toBeNull()
})
