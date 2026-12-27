// claude plugin test desktop: Steve digs like a player
// (a reach of two blocks; "both with random events" to
// get out of a hole; six columns long, then fill it back). The dig zone and his routes over it (hooks/look/ground.js),
// his walks and stroll over it (hooks/look/walk.js), what each takes from his inventory and gives to it
// (hooks/inventory.ts, hooks/steve.ts), and the band drawing the trench (hooks/look/world.js).
import { expect, test } from 'claude-code/testing'

import { B, breakMs, cellOf, COL0, depthOf, fillRoute, holeSpot, inReach, JUMP, nextTarget, NCOL, ORDER, pathAt, route, standFor, STEP_MS, strollEdits, toolFor, underOf, withCell, zone0, ZONE, zoneFrom } from '../hooks/look/ground.js'
import type { Ground, Route, Zone } from '../hooks/look/ground.js'
import { arrival, steveAt, strollFor } from '../hooks/look/walk.js'
import type { Places } from '../hooks/look/walk.js'
import { moveAfter } from '../hooks/events.ts'
import { applyEdits, blocksOf, count, groundFacts, INV0, withItem } from '../hooks/inventory.ts'
import { invPlan, strollDone } from '../hooks/steve.ts'
import { hudSvg } from '../hooks/look/hud.js'
import { routeKeys, ROD_IN_HAND, ROD_TIP, steveRig } from '../hooks/look/world.js'
import { Defs } from '../hooks/look/kit.js'
import * as K from '../hooks/look/kit.js'
import { NOW, STATES } from '../hooks/look/states.js'

const ZX = 66
// the band's layout (look/world.js): the farm on the zone's grid, columns -3 and -2; the sign's post; the pond
const PL: Places = { W: 380, plot: ZX - 2, sign: 30, home: 40, lookout: 300, xMin: 6, xMax: 370, pond: 330, farm: ZX - 5, range: 200, zone: ZX, keep: [[ZX - 24, ZX - 8], [20.5, 21.5], [330, 346]] }
/** The zone with the first n cells of the dig order dug (the order's first cell, a block on top, is air already). */
const dugTo = (n: number): Zone => { let z = zone0(); for (const [c, r] of ORDER.slice(1, 1 + n)) z = withCell(z, c, r, 'air'); return z }
const G = (z: Zone | null, blocks: Record<string, number> = { dirt: 12, cobble: 6 }, keep = PL.keep!): Ground => ({ zx: ZX, z, keep, blocks, tier: 'diamond' })
/** A seed whose climb out is the one wanted (the coin is seeded by the moment, the spot and the seed). */
function seedFor(want: 'stair' | 'pillar', go: (seed: string) => Route): string {
  for (let i = 0; i < 200; i++) {
    const r = go('s' + i)
    const kind = r.acts.some((a) => a.kind === 'pillar') ? 'pillar' : r.acts.some((a) => a.kind === 'dig') ? 'stair' : null
    if (kind === want) return 's' + i
  }
  throw new Error('no seed for ' + want)
}
/** The rises along a route's path, between points where his feet are on a floor (y a whole block): never over one. */
function feetSteps(r: Route): number[] {
  const floors = r.path.filter(([, , y]) => Math.abs(y / B - Math.round(y / B)) < 1e-6).map(([, , y]) => Math.round(y / B))
  return floors.slice(1).map((y, i) => floors[i]! - y)
}

test('the dig order and his reach of two blocks: each cell is dug from where he can reach it, the trench moves on six columns', () => {
  expect(ORDER.length).toBe(1 + 6 * 3)
  expect(ZONE).toBe(6)
  let z = zone0()
  for (const cr of ORDER.slice(1)) {
    // the next cell is always the first solid one of the order
    expect(nextTarget(z)).toEqual(cr)
    const s = standFor(cr, ZX)
    // he stands in the column before it (or, for column 0's stone, in column 0 on it), at its floor, and reaches it
    expect(inReach(s, depthOf(z, s.c), cr)).toBe(true)
    expect(Math.floor((s.x - ZX) / B)).toBe(s.c)
    z = withCell(z, cr[0], cr[1], 'air')
  }
  expect(nextTarget(z)).toBe(null)
  // from the plot place on the grass he reaches column 0's top and dirt, not its stone (three below his feet)
  expect(inReach({ c: -1 }, 0, [0, 1])).toBe(true)
  expect(inReach({ c: -1 }, 0, [0, 2])).toBe(true)
  expect(inReach({ c: -1 }, 0, [0, 3])).toBe(false)
  // from the trench's floor (three down) the next column's top is just above his head; two columns off is out of reach
  expect(inReach({ c: 2 }, 3, [3, 1])).toBe(true)
  expect(inReach({ c: 2 }, 3, [4, 1])).toBe(false)
  expect(inReach({ c: 2 }, 3, [3, 0])).toBe(false)
  // column 0's stone: he stands in column 0 on it (two down) and digs under his own feet
  expect(standFor([0, 3], ZX)).toEqual({ c: 0, x: ZX + 4 })
  // the stone takes the model's pickaxe's time; the ground keeps the command times it had in an earlier version
  expect(breakMs('grass', 'diamond')).toBe(900)
  expect(breakMs('dirt', 'diamond')).toBe(750)
  expect(breakMs('stone', 'diamond')).toBe(300)
  expect(breakMs('stone', 'wood')).toBe(1150)
  // a staircase's cells with the right tool (a diamond shovel: dirt in 2 ticks, grass in 3)
  expect(breakMs('dirt', 'diamond', true)).toBe(100)
  expect(breakMs('grass', 'diamond', true)).toBe(150)
  // the hole an edit fills: the last dug cell; on top of column 0 while nothing is dug
  expect(holeSpot(zone0())).toEqual([0, 0])
  expect(holeSpot(dugTo(4))).toEqual([1, 1])
  expect(holeSpot(dugTo(18))).toEqual([5, 3])
})

test('he walks over the ground: a fall into a hole, one block up a walking jump, a narrow hole jumped over', () => {
  // a hole one block wide on flat ground: he jumps over it (a walking jump clears two blocks) and lands past it
  const one = withCell(zone0(), 0, 1, 'air')
  const hop = route(G(one), ZX - 20, 0, ZX + 30, 0, 's')
  expect(Math.abs(Math.min(...hop.path.map(([, , y]) => y)) + JUMP.h)).toBeLessThan(1e-6)
  expect(Math.max(...hop.path.map(([, , y]) => y))).toBe(0)
  expect(hop.edits).toEqual([])
  // going into it instead: he falls in (one block, no harm)
  const fall = route(G(one), ZX - 2, 0, ZX + 4, 0, 's')
  expect(fall.y).toBe(B)
  // into the dug-out column 0 from the plot place: two blocks down; then column 0's stone, three
  const drop = route(G(dugTo(2)), ZX - 2, 0, standFor([0, 3], ZX).x, 0, 's')
  expect(drop.y).toBe(2 * B)
  expect(drop.x).toBe(ZX + 4)
  // a block on top of column 0: he jumps up onto it and steps down, never through it
  const bump = route(G(withCell(zone0(), 0, 0, 'planks')), ZX - 20, 0, ZX + 30, 0, 's')
  expect(bump.path.some(([, x, y]) => x > ZX && x < ZX + B && y === -B)).toBe(true)
  // no zone where he walks (the band not drawn yet): a plain walk
  const flat = route({ zx: NaN, z: null } as unknown as Ground, 10, 0, 100, 0)
  expect(flat.path.length).toBe(2)
})

test('out of a hole deeper than his jump, at random: a staircase (one block a step) or a pillar (a block under his feet a jump)', () => {
  const z = dugTo(18), from = ZX + 5 * B + 4
  const right = (seed: string, g = G(z)) => route(g, from, 3 * B, PL.lookout, 0, seed)
  // both happen, each by its seed
  const stair = right(seedFor('stair', (s) => right(s)))
  const pillar = right(seedFor('pillar', (s) => right(s)))
  // the staircase: column 6's top and dirt, then column 7's top, each broken with the right tool at its break time, a
  // jump up after each step: every rise is one block
  expect(stair.edits.map((e) => [e.c, e.r, e.to])).toEqual([[6, 1, 'air'], [6, 2, 'air'], [7, 1, 'air']])
  expect(stair.acts.filter((a) => a.kind === 'dig').map((a) => a.tool)).toEqual(['shovel', 'shovel', 'shovel'])
  expect(Math.max(...feetSteps(stair))).toBe(1)
  expect(stair.y).toBe(0)
  expect(stair.x).toBe(PL.lookout)
  // the pillar: three blocks of dirt under his feet in column 5, bottom first, one a jump; then he steps off
  expect(pillar.edits.map((e) => [e.c, e.r, e.to])).toEqual([[5, 3, 'dirt'], [5, 2, 'dirt'], [5, 1, 'dirt']])
  expect(pillar.blocks).toEqual({ dirt: 9, cobble: 6 })
  expect(Math.max(...feetSteps(pillar))).toBe(1)
  expect(pillar.x).toBe(PL.lookout)
  // the climb takes its time: he gets there later than a walk on flat ground would
  const flatMs = Math.abs(PL.lookout - from) / ((4.317 * 8) / 1000)
  expect(stair.t).toBeGreaterThan(flatMs + 3 * STEP_MS)
  expect(pillar.t).toBeGreaterThan(flatMs + 3 * 400)
  // a pillar with nothing to place: he digs a staircase instead; dirt gone, cobblestone
  expect(right(seedFor('pillar', (s) => right(s)), G(z, {})).edits.every((e) => e.to === 'air')).toBe(true)
  expect(right(seedFor('pillar', (s) => right(s)), G(z, { cobble: 3 })).edits.map((e) => e.to)).toEqual(['cobble', 'cobble', 'cobble'])
  // a staircase never digs into what is kept (here the column past the trench): he pillars instead
  const keep6: [number, number][] = [[ZX + 6 * B, ZX + 7 * B]]
  expect(right(seedFor('stair', (s) => right(s)), G(z, undefined, keep6)).edits.map((e) => e.to)).toEqual(['dirt', 'dirt', 'dirt'])
  // neither (kept, and nothing to place): he cannot get out there, and stays at the wall
  const stuck = right('x', G(z, {}, keep6))
  expect(stuck.stuck).toBe(true)
  expect(stuck.y).toBe(3 * B)
  // to the left the farm stands two blocks off the plot place: from column 0 no staircase fits there, so a pillar (in
  // column 0); the pillar stays behind him and the dig order goes on where it was (not back to column 0)
  for (let i = 0; i < 12; i++) {
    const left = route(G(dugTo(9)), ZX + 2 * B + 4, 3 * B, PL.sign!, 0, 'l' + i)
    expect(left.edits.map((e) => [e.c, e.r, e.to])).toEqual([[0, 3, 'dirt'], [0, 2, 'dirt'], [0, 1, 'dirt']])
    expect(nextTarget(left.z)).toEqual([3, 1])
  }
  // with column 0 put back to the ground, a staircase out on the left fits (column 0, then column -1, clear of the farm):
  // both kinds happen again
  let back0 = dugTo(9)
  for (const r of [3, 2, 1]) back0 = withCell(back0, 0, r, 'dirt')
  const lefts = Array.from({ length: 24 }, (_, i) => route(G(back0), ZX + 2 * B + 4, 3 * B, PL.sign!, 0, 'b' + i))
  expect(lefts.some((r) => r.acts.some((a) => a.kind === 'pillar'))).toBe(true)
  const st = lefts.find((r) => r.acts.some((a) => a.kind === 'dig'))!
  expect(st.edits.map((e) => [e.c, e.r, e.to])).toEqual([[0, 1, 'air'], [0, 2, 'air'], [-1, 1, 'air']])
  expect(Math.max(...feetSteps(st))).toBe(1)
  // the dirt each staircase cell drops is his at once (he can place it later on the same way)
  expect(st.blocks.dirt).toBe(12 + 3)
  // the falls on the way are never over three blocks (no harm, minecraft.wiki Damage)
  expect(Math.min(...feetSteps(route(G(z), PL.lookout, 0, ZX + 4, 0, 'f')))).toBeGreaterThanOrEqual(-3)
})

test('the fill: out on the right, every dug cell put back from the far end, dirt first; a cell he has nothing for stays open', () => {
  const z = dugTo(18), from = ZX + 5 * B + 4
  // with enough blocks: all of the zone and the staircase's cells, then to the plot place, where column 0's top is next
  const f = fillRoute(G(z, { dirt: 30, cobble: 6 }), from, 3 * B, 0, 'fill')
  for (let c = COL0; c < COL0 + NCOL; c++) for (let r = 1; r <= 3; r++) expect(cellOf(f.z, c, r)).not.toBe('air')
  expect(f.x).toBe(ZX - 2)
  expect(f.y).toBe(0)
  expect(nextTarget(f.z)).toEqual([0, 1])
  // from the far end back: the last cells put back are column 0's; dirt before cobblestone
  const placed = f.edits.filter((e) => e.from === 'air')
  expect(placed[placed.length - 1]!.c).toBe(0)
  const cols = placed.map((e) => e.c)
  expect(cols.slice(1).every((c, i) => c <= cols[i]!)).toBe(true)
  // each put-back top of dirt grows its grass back 1 to 5 minutes after (per cell, seeded)
  for (const e of placed.filter((e) => e.r === 1 && e.to === 'dirt')) { expect(e.grass! - e.t).toBeGreaterThanOrEqual(60_000); expect(e.grass! - e.t).toBeLessThanOrEqual(300_000) }
  // a held use places a block every 4 ticks; a column he cannot reach from the next one he pillars up out of
  expect(f.acts.some((a) => a.kind === 'place' && a.t1 - a.t0 === 200)).toBe(true)
  expect(f.acts.some((a) => a.kind === 'pillar')).toBe(true)
  // only what he dug (12 dirt and a few cobblestone; the ores give no block): he closes the surface everywhere first,
  // so the stone's cells he cannot also afford stay open under it (caves), and he never drops into a hole he cannot
  // climb out of; he ends at the plot place
  for (const s of ['a', 'b', 'c', 'd', 'e', 'f']) {
    const dug = fillRoute(G(z, { dirt: 12, cobble: 3 }), from, 3 * B, 0, s)
    for (let c = COL0; c < COL0 + NCOL; c++) { expect(cellOf(dug.z, c, 1)).not.toBe('air'); expect(cellOf(dug.z, c, 2)).not.toBe('air') }
    expect(dug.x).toBe(ZX - 2)
    expect(dug.y).toBe(0)
    expect(dug.stuck).toBe(false)
    expect(nextTarget(dug.z)).toEqual([0, 1])
  }
  // a staircase out on the right: the dirt it digs goes back in on the same way (exactly enough closes all of it)
  const sOut = ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11'].find((s) => fillRoute(G(z, { dirt: 18 }), from, 3 * B, 0, s).acts[0]!.kind === 'dig')!
  const exact = fillRoute(G(z, { dirt: 18 }), from, 3 * B, 0, sOut)
  for (let c = COL0; c < COL0 + NCOL; c++) for (let r = 1; r <= 3; r++) expect(cellOf(exact.z, c, r)).not.toBe('air')
  // far too few blocks: the far end is put back, the cells by the plot place stay open; he stops on the ground he
  // filled, never in a hole; nothing comes from the air
  const short = fillRoute(G(z, { dirt: 5 }), from, 3 * B, 0, 'fill')
  expect(short.edits.filter((e) => e.from === 'air').length).toBeLessThanOrEqual(5 + 3)
  expect(cellOf(short.z, 0, 1)).toBe('air')
  expect(short.blocks.dirt ?? 0).toBe(0)
  expect(short.short).toBe(true)
  expect(short.y).toBe(0)
  // the dig order then starts again from its first cell, passing over the open ones as dug: the first solid cell, which
  // he can reach from where he stands to dig it
  const first = ORDER.find(([c, r]) => cellOf(short.z, c, r) !== 'air')!
  expect(nextTarget(short.z)).toEqual(first)
  const sf = standFor(first, ZX, short.z)
  expect(inReach(sf, depthOf(short.z, sf.c), first)).toBe(true)
})

test('what the ground\'s changes take and give: each dug cell its drop, each placed block from him; the dig order\'s 18 cells', () => {
  // a full dig of the zone: 6 dirt from the grass, 6 from the dirt, 6 blocks of stone (cobblestone or an ore)
  let inv = INV0
  let z = zone0()
  for (const [c, r] of ORDER.slice(1)) {
    inv = applyEdits({ ...inv, zone: z }, [{ c, r, from: cellOf(z, c, r), to: 'air', t: 0 }], 'p', { top: 'grassSide', tier: 'diamond' })
    z = inv.zone!
  }
  expect(count(inv, 'dirt')).toBe(12)
  expect(inv.dug).toBe(6)
  expect(nextTarget(inv.zone)).toBe(null)
  // a staircase's three cells give their dirt; a pillar's three blocks are taken
  const g = groundFacts({ ...inv, items: { dirt: 12, cobble: 6 } }, 'diamond')
  expect(g.blocks).toEqual({ dirt: 12, cobble: 6 })
  const st = route({ zx: ZX, keep: [], ...g } as Ground, ZX + 5 * B + 4, 3 * B, 300, 0, seedFor('stair', (s) => route({ zx: ZX, keep: [], ...g } as Ground, ZX + 5 * B + 4, 3 * B, 300, 0, s)))
  expect(count(applyEdits({ ...inv, items: {} }, st.edits, 'p', { top: 'grassSide' }), 'dirt')).toBe(3)
  const pi = route({ zx: ZX, keep: [], ...g } as Ground, ZX + 5 * B + 4, 3 * B, 300, 0, seedFor('pillar', (s) => route({ zx: ZX, keep: [], ...g } as Ground, ZX + 5 * B + 4, 3 * B, 300, 0, s)))
  const after = applyEdits({ ...inv, items: { dirt: 12 } }, pi.edits, 'p')
  expect(count(after, 'dirt')).toBe(9)
  expect([3, 2, 1].map((r) => cellOf(after.zone, 5, r))).toEqual(['dirt', 'dirt', 'dirt'])
  // nothing to place: nothing is placed
  expect(applyEdits({ ...inv, items: {} }, pi.edits, 'p').zone).toEqual(inv.zone)
  // the blocks he can place, as the routes count them: the ground's (his planks are for his edits and his house)
  expect(blocksOf({ ...INV0, items: { dirt: 2, cobble: 1, cod: 3, planks: 4, stoneBricks: 2 } })).toEqual({ dirt: 2, cobble: 1 })
  // the desert: the block under the sand is sandstone, broken with the pickaxe, and it drops sandstone
  const dz = zone0(underOf('desert'))
  expect(cellOf(dz, 0, 2)).toBe('sandstone')
  expect(toolFor(cellOf(dz, 0, 2))).toBe('pickaxe')
  const dinv = applyEdits({ ...INV0, zone: dz }, [{ c: 0, r: 2, from: 'sandstone', to: 'air', t: 0 }], 'p', { top: 'sand' })
  expect(count(dinv, 'sandstone')).toBe(1)
  expect(zoneFrom(JSON.parse(JSON.stringify(dinv.zone)))!.under).toBe('sandstone')
})

test('a command over the dug-out trench fills it back first, then digs column 0\'s top; his walks carry their climbs', () => {
  const T = 5_000_000_000
  const W = { wood: 'oak', top: 'grassSide', biome: 'plains', places: PL }
  const live = { walk: { x0: ZX + 44, x1: ZX + 44, t0: T - 60_000, W: 380, path: [[0, ZX + 44, 24]] as [number, number, number][] }, strollFrom: null }
  const inv = { ...INV0, items: { dirt: 15, cobble: 6 }, zone: dugTo(18) }
  const r = invPlan(inv, 'toolStart', 'mine', live, T, W, 'p', null, 'diamond')
  expect(r.plan).toMatchObject({ did: 'fill', cell: [0, 1] })
  // what he put back came from him; the walk ends at the plot place, the band draws each block when he places it
  const w = r.plan.moved!.walk!
  expect(w.edits!.length).toBeGreaterThanOrEqual(18)
  expect(w.edits!.every((e) => e.t >= T)).toBe(true)
  expect(Math.round(arrival(w) - T)).toBeGreaterThan(5_000)
  const placed = w.edits!.filter((e) => e.from === 'air').length
  const broken = w.edits!.filter((e) => e.to === 'air').length
  expect(count(r.inv, 'dirt') + count(r.inv, 'cobble')).toBe(21 + broken - placed)
  // a command inside the trench: he goes to the column before the next cell, at its floor; no climb on the way down
  const z3 = dugTo(9)
  const m = invPlan({ ...INV0, zone: z3 }, 'toolStart', 'mine', { walk: { x0: ZX - 2, x1: ZX - 2, t0: T - 9_000, W: 380 }, strollFrom: null }, T, W, 'p', null, 'diamond')
  expect(m.plan.cell).toEqual([3, 1])
  const mw = m.plan.moved!.walk!
  expect(mw.x1).toBe(standFor([3, 1], ZX).x)
  expect(steveAt(mw, null, PL, arrival(mw) + 1, { z: m.plan.zone }).y).toBe(3 * B)
  expect(mw.edits).toBe(undefined)
  // the sign's job from inside the trench: he climbs out on the left (a pillar: the farm is there), his dirt goes in
  const out = invPlan({ ...INV0, items: { dirt: 5 }, zone: z3 }, 'toolStart', 'read', { walk: mw, strollFrom: null }, arrival(mw) + 10, W, 'p', null, 'diamond')
  expect(out.plan.moved!.walk!.edits!.map((e) => e.to)).toEqual(['dirt', 'dirt', 'dirt'])
  expect(count(out.inv, 'dirt')).toBe(2)
  // moveAfter on flat ground (no zone where it was drawn) is the plain walk it was
  expect(moveAfter({}, 'toolStart', T, 'mine', { ...PL, zone: undefined }).walk!.path).toBe(undefined)
})

test('his stroll over the trench: worked out lap by lap, the climbs change the ground once, then a lap repeats; the hooks keep what it did', () => {
  // three columns dug, a staircase out to the right already there; his home on the plot place
  let z = dugTo(9)
  z = withCell(withCell(withCell(z, 3, 1, 'air'), 3, 2, 'air'), 4, 1, 'air')
  const walk = { x0: ZX - 2, x1: ZX - 2, t0: 0, W: 380 }
  const g = { z, blocks: { dirt: 12, cobble: 6 }, tier: 'diamond' }
  const s = strollFor(walk, PL, g, 1_000)
  expect(s.plan).toBeTruthy()
  const plan = s.plan!
  // the lap that repeats changes nothing, and comes back where it began
  expect(plan.loop.edits).toEqual([])
  expect(plan.pre.length).toBeGreaterThan(0)
  expect(plan.pre.length).toBeLessThan(8)
  // the first lap: he falls into the trench, walks up the staircase (every rise one block), and climbs out on the left
  // by a pillar (the farm is there), then strolls on
  const lap = plan.pre[0]!
  expect(lap.path.some(([, , y]) => y === 3 * B)).toBe(true)
  expect(lap.edits.some((e) => e.to === 'dirt')).toBe(true)
  // where he is, the hooks and the look agree (walk.js steveAt): inside the trench at the moment the path says
  const tIn = lap.path.find(([, , y]) => y === 3 * B)![0]
  expect(steveAt(walk, 1_000, PL, 1_000 + tIn, g)).toEqual(pathAt(lap.path, tIn))
  // when the stroll ends (a prompt), its changes up to then are his: the blocks it placed taken from him
  const T = 1_000 + plan.pre[0]!.D + 10
  const done = strollDone({ walk, strollFrom: 1_000 }, { ...PL, stroll: true }, g, T)
  expect(done).toEqual(strollEdits(plan, T - 1_000).map((e) => ({ ...e, t: 1_000 + e.t, ...(e.grass ? { grass: 1_000 + e.grass } : {}) })))
  const inv = applyEdits({ ...INV0, items: { dirt: 12, cobble: 6 }, zone: z }, done, 'p')
  // (each dirt placed taken from him; each dirt or grass cell a staircase broke gives its dirt: the lap's
  // climbs came out differently once the pond's stay grew)
  expect(count(inv, 'dirt')).toBe(12 - done.filter((e) => e.to === 'dirt').length + done.filter((e) => e.to === 'air' && (e.from === 'dirt' || e.from === 'grass')).length)
  // a stroll the band did not draw (Still motion, asleep) climbed nothing
  expect(strollDone({ walk, strollFrom: 1_000 }, { ...PL, stroll: false }, g, T)).toEqual([])
  // an untouched zone: the stroll is the flat one it always was
  expect(strollFor(walk, PL, { z: zone0() }, 1_000).plan).toBe(undefined)
})

/** A pack with the pictures the trench uses (16 x 16 checkers): the cracks, cobblestone. */
const tile = (a: string, b: string) => ({ w: 16, h: 16, pal: [a, b], cpp: 1, rows: Array.from({ length: 16 }, (_, y) => (y % 2 ? '01' : '10').repeat(8)) })
const DIG_PACK = { v: 1 as const, sprites: { 'tile.destroy0': tile('#ffffff40', '#00000000'), 'tile.destroy3': tile('#ffffff60', '#00000000'), 'tile.destroy6': tile('#ffffff80', '#00000000'), 'tile.destroy9': tile('#ffffffa0', '#00000000'), 'tile.cobble': tile('#777777ff', '#555555ff'), 'tile.dirt': tile('#7a5236ff', '#5a3a26ff') } }

test('the band draws the trench: its holes and stone, the cell a command digs cracking, Steve at the trench\'s floor; with and without a pack', () => {
  const base = STATES.normal.view
  const opts = (motion: 'lively' | 'still') => ({ width: 760, scale: 2 as const, motion, now: NOW, idPrefix: 'hb-' })
  const zx = (hudSvg(base as never, opts('still') as never) as { places: Places }).places.zone!
  const pic = (world: Record<string, unknown>, motion: 'lively' | 'still' = 'lively') => hudSvg({ ...base, working: false, world: { ...base.world, inv: { items: { dirt: 12, cobble: 6 }, ate: null }, ...world } } as never, opts(motion) as never)
  for (const pack of [null, DIG_PACK]) {
    K.useTextures(pack as never)
    try {
      for (const n of [3, 9, 18]) {
        const z = dugTo(n), t = nextTarget(z)
        const s = t ? standFor(t, zx) : { c: 5, x: zx + 5 * B + 4 }
        const walk = { x0: s.x, x1: s.x, t0: NOW - 5_000, W: 380, path: [[0, s.x, depthOf(z, s.c) * B]] }
        for (const motion of ['lively', 'still'] as const) {
          const r = pic({ zone: z, steve: t ? { act: 'mine', agoMs: 300, cell: t } : { act: 'idle' }, walk, strollFrom: NOW + 60_000 }, motion)
          expect(r.source.length).toBeLessThan(100_000)
          // each open cell of column 0: the dirt behind it in shadow; the stone's row
          expect(r.source).toContain(`<rect x="${zx}" y="32" width="8" height="8" fill="#000" fill-opacity="0.62"/>`)
          // Steve stands at the trench's floor (three blocks down, his legs below the band's edge)
          expect(r.source).toContain(`translate(${s.x.toFixed(1)} 24.0)`)
          // the cell the command digs cracks over its break time (a pack's cracks only)
          if (t && motion === 'lively' && pack) expect(r.source).toMatch(new RegExp(`transform="translate\\(${zx + t[0] * B} ${32 + (t[1] - 1) * B}\\) scale\\(\\.5\\)"`))
          // Still: nothing moves (no one-shot crack, no walk)
          if (motion === 'still') expect(r.source).not.toMatch(/hb--k0 /)
        }
      }
      // a climb in progress: the ground's changes drawn at their moments (a cell appears with an ap step)
      const w0 = { x0: zx + 44, x1: zx + 44, t0: NOW - 60_000, W: 380, path: [[0, zx + 44, 24]] as [number, number, number][] }
      const m = moveAfter({ walk: w0, strollFrom: null }, 'toolStart', NOW, 'read', { ...PL, zone: zx, W: 380 }, false, undefined, { g: { z: dugTo(18), blocks: { dirt: 12 }, tier: 'diamond' }, seed: 'p' })
      const final = applyEdits({ ...INV0, items: { dirt: 12 }, zone: dugTo(18) }, m.walk!.edits, 'p').zone
      const mid = pic({ zone: final, steve: { act: 'read', agoMs: 200 }, walk: m.walk })
      expect(mid.source).toMatch(/@keyframes hb--ap\{to\{opacity:1\}\}/)
      // (the stylesheet's numbers are written short, K.tidyCss: '0%' for '0.000%')
      expect(mid.source).toMatch(/@keyframes hb--wx\{0%(,[\d.]+%)*\{transform:translate\(/)
      expect(mid.source.length).toBeLessThan(100_000)
      // reduced motion stops all of it: every animated piece carries the band's own class
      expect(mid.source).not.toMatch(/<g style="animation:/)
    } finally {
      K.useTextures(null)
    }
  }
})

test('fixes: one stroll applied once, nothing done where he never got, a block he put in his own cell jumped onto, Still', () => {
  const T = 6_000_000_000
  const PLs = { ...PL, stroll: true, tree: 10 }
  const W = { wood: 'oak', top: 'grassSide', biome: 'plains', places: PLs }
  // a house block he must dig for, while strolling over a touched trench: the stroll's changes are his once, the same
  // as a plain command's
  const home = { x0: ZX - 2, x1: ZX - 2, t0: T - 200_000, W: 380 }
  let z9 = dugTo(9)
  z9 = withCell(withCell(withCell(z9, 3, 1, 'air'), 3, 2, 'air'), 4, 1, 'air')
  for (const ago of [30_000, 60_000, 90_000]) {
    const l = { walk: home, strollFrom: T - ago }
    const inv = { ...INV0, items: { dirt: 9 }, zone: z9 }
    const b = invPlan(inv, 'toolStart', 'build', l, T, W, 'p', { item: 'cobble', tile: 'cobble' }, 'diamond')
    const m = invPlan(inv, 'toolStart', 'mine', l, T, W, 'p', null, 'diamond')
    expect(b.plan.job).toBe('mine')
    expect(b.inv).toEqual(m.inv)
  }
  // in the trench with nothing to pillar on, and no staircase allowed on the left (the farm): he cannot get to his tree,
  // so he chops nothing, and nothing comes from the air
  const inTrench = { walk: { x0: ZX + 44, x1: ZX + 44, t0: T - 60_000, W: 380, path: [[0, ZX + 44, 24]] as [number, number, number][] }, strollFrom: null }
  const g = invPlan({ ...INV0, zone: dugTo(18) }, 'toolStart', 'build', inTrench, T, W, 'p', null, 'diamond')
  expect(g.plan.moved!.walk!.stuck).toBe(true)
  expect(g.plan.did).toBe('none')
  expect(Object.keys(g.inv.items).filter((k) => /^log/.test(k))).toEqual([])
  // an edit's block into the cell he stands in (column 0's stone, dug out): he jumps and places it under his feet, and
  // lands on it, as a pillar jump (not a pop up a block without a jump)
  const e = invPlan({ ...INV0, items: { planks: 2 }, zone: dugTo(3) }, 'toolStart', 'build', { walk: home, strollFrom: null }, T, W, 'p', null, 'diamond')
  expect(e.plan.cell).toEqual([0, 3])
  const ew = e.plan.moved!.walk!
  expect(ew.acts!.slice(-1)[0]!.kind).toBe('pillar')
  expect(ew.path!.slice(-1)[0]![2]).toBe(2 * B)
  const put = ew.edits!.slice(-1)[0]!
  expect(put.t).toBeLessThan(arrival(ew))
  expect(steveAt(ew, null, PLs, arrival(ew) + 1, { z: e.plan.zone }).y).toBe(2 * B)
  // the next command digs it out first
  expect(nextTarget(e.plan.zone)).toEqual([0, 3])
  // Still motion (the band did not draw his stroll): his next walk starts where the band shows him, at his walk's end
  const ended = { x0: ZX - 40, x1: ZX - 40, t0: T - 200_000, W: 380 }
  expect(moveAfter({ walk: ended, strollFrom: T - 100_000 }, 'toolStart', T, 'read', { ...PL, stroll: false }).walk!.x0).toBe(ZX - 40)
})

test('fixes: the band after a fill, the wolf on the ground, the climbs\' cracks, Steve where the hooks put him, keyframes and the rod', () => {
  const base = STATES.normal.view
  const opts = { width: 760, scale: 2 as const, motion: 'lively' as const, now: NOW, idPrefix: 'hb-' }
  const zx = (hudSvg(base as never, opts as never) as { places: Places }).places.zone!
  const PLb = { ...PL, zone: zx, W: 380 }
  const pic = (world: Record<string, unknown>) => hudSvg({ ...base, working: false, world: { ...base.world, inv: { items: { dirt: 12, cobble: 6 }, ate: null }, ...world } } as never, opts as never)
  K.useTextures(DIG_PACK as never)
  try {
    // a fill command, then its cell (column 0's top, put back by the fill) broken as the command ended: the band shows
    // it open, as the hooks hold it (the walk's change is not drawn again)
    const T = NOW - 60_000
    const r = invPlan({ ...INV0, items: { dirt: 15, cobble: 6 }, zone: dugTo(18) }, 'toolStart', 'mine', { walk: { x0: zx + 44, x1: zx + 44, t0: T - 60_000, W: 380, path: [[0, zx + 44, 24]] }, strollFrom: null }, T, { wood: 'oak', top: 'grassSide', biome: 'plains', places: PLb }, 'p', null, 'diamond')
    const fw = r.plan.moved!.walk!
    expect(arrival(fw)).toBeLessThan(NOW)
    const after = withCell(r.plan.zone, 0, 1, 'air')
    const shown = pic({ zone: after, steve: { act: 'idle' }, walk: fw, strollFrom: NOW + 60_000 })
    expect(shown.source).toContain(`<rect x="${zx}" y="32" width="8" height="8" fill="#000" fill-opacity="0.62"/>`)
    // a climb in progress (out of the trench on the left, to the sign)
    const w0 = { x0: zx + 44, x1: zx + 44, t0: NOW - 60_000, W: 380, path: [[0, zx + 44, 24]] as [number, number, number][] }
    const seeds = ['p', 'q', 'r', 's', 't', 'u', 'v', 'w']
    for (const seed of seeds) {
      const m = moveAfter({ walk: w0, strollFrom: null }, 'toolStart', NOW - 1_500, 'read', PLb, false, undefined, { g: { z: dugTo(18), blocks: { dirt: 12 }, tier: 'diamond' }, seed })
      const final = applyEdits({ ...INV0, items: { dirt: 12 }, zone: dugTo(18) }, m.walk!.edits, 'p').zone
      const s = pic({ zone: final, steve: { act: 'read', agoMs: 1_500 }, walk: m.walk }).source
      // Steve is drawn where the hooks put him (walk.js steveAt)
      const at = steveAt(m.walk!, null, PLb, NOW)
      expect(s).toContain(`transform="translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})" style="animation:hb--wx`)
      // the wolf keeps to the ground's top: never in the air, never down in the trench
      const wk = /@keyframes hb--zx\{(.*?)\}\}/.exec(s)![1]!
      // (a translate with no height left is written translate(x), K.tidyCss)
      const wy = [...wk.matchAll(/translate\(([-\d.]+)px(?:,([-\d.]+)px)?\)/g)]
      expect(wy.length).toBeGreaterThan(0)
      expect(wy.every((x) => x[2] === undefined || Number(x[2]) === 0)).toBe(true)
      // never two keyframes at one offset, none past 100%
      for (const k of s.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) {
        const offs = [...k[2]!.matchAll(/(?:^|\})([\d.,%]+)\{/g)].flatMap((x) => x[1]!.split(',').filter(Boolean))
        expect(new Set(offs.map(parseFloat)).size).toBe(offs.length)
        expect(offs.every((o) => parseFloat(o) <= 100)).toBe(true)
      }
      expect(s.length).toBeLessThan(100_000)
    }
    // the cracks of a staircase cell he digs on his way (the game's destroy stages over its break time)
    let z = dugTo(9)
    for (const rr of [3, 2, 1]) z = withCell(z, 0, rr, 'dirt')
    const climb = (sd: string) => moveAfter({ walk: { ...w0, path: [[0, zx + 20, 24]] }, strollFrom: null }, 'toolStart', NOW - 300, 'read', PLb, false, undefined, { g: { z, blocks: { dirt: 12 }, tier: 'diamond' }, seed: sd })
    const stairSeed = [...seeds, 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].find((sd) => (climb(sd).walk!.acts ?? []).some((a) => a.kind === 'dig'))!
    const sm = climb(stairSeed)
    const dig1 = sm.walk!.acts!.find((a) => a.kind === 'dig')!
    const ss = pic({ zone: applyEdits({ ...INV0, items: { dirt: 12 }, zone: z }, sm.walk!.edits, 'p').zone, steve: { act: 'read', agoMs: 300 }, walk: sm.walk }).source
    expect(ss).toContain(`transform="translate(${zx + dig1.cell![0] * B} ${32 + (dig1.cell![1] - 1) * B}) scale(.5)"`)
  } finally {
    K.useTextures(null)
  }
  // routeKeys: two points closer than the print's step never share an offset
  const rk = routeKeys('k', [[0, 0, 0], [50000, 10, 0], [50000.2, 10.01, 0], [100000, 20, 0]], 100000)
  const ro = [...rk.matchAll(/([\d.]+)%\{/g)].map((x) => x[1])
  expect(new Set(ro).size).toBe(ro.length)
  // the fishing rod as the game holds it: its own model in the fist, the line from its tip
  expect(steveRig(new Defs('hb-') as never, 'hb-', { held: { kind: 'rod', href: '#r' } } as never)).toContain(`matrix(${ROD_IN_HAND.join(' ')})`)
  expect(ROD_TIP.length).toBe(2)
})
