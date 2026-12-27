// claude plugin test desktop: Steve's survival inventory and the hotbar's layout
// ("pick what I want to be in my hotbar and pin
// it so Steve does not move it"). The rules (hooks/inventory.ts), what an act takes and gives (hooks/steve.ts invPlan),
// the layout and its pins (hooks/look/items.js, hooks/options.ts), the band's frame on the slot in his hand, the gold on
// a commit's column only where he placed his, and the store's loads (one at a time, nothing saved over a failed read).
// The 36 slots  and each session's own world (two sessions, a reload, a new session starting fresh, the prune).
import { expect, mock, test } from 'claude-code/testing'
import type { EngineInterface } from 'claude-code'

import { applyEdits, applyOp, BUSH_STEP_MS, bushStage, CANE_STEP_MS, caneHeight, decideVisit, EATS, eggsPicked, fedBy, fishCatch, grownBy, leafDrops, nextVisit, spareOf, WHEAT_DRY_MS } from '../hooks/inventory.ts'
import { changeInv, chop, count, craftOne, crown, dig, eat, farm, fitGains, flushInv, gatherBy, houseDrops, INV0, invFrom, invKey, KIT_ARROWS, kitDue, loadInv, mineDeep, nextWorldChange, noteSettled, oreAt, peekInv, quarterOf, resetInvCache, settle, SLOTS, slotsUsed, stackOf, strollEvents, take, TREE_GROW_MS, WHEAT_GROW_MS, wheatStage, whyNot, withItem, withKit } from '../hooks/inventory.ts'
import { buildNext, houseCommand, KEEP_DAYS, KEEP_MAX, loadHouse, projectKey, pruneOf, resetHouseCache, resetWorlds, seedOf, touchWorld, WORLDS_KEY } from '../hooks/house.ts'
import type { Inv } from '../hooks/inventory.ts'
import { STONE_MS } from '../hooks/events.ts'
import { invPlan } from '../hooks/steve.ts'
import { cellOf, fillRoute, ladderAt, ORDER, route, withCell, zone0 } from '../hooks/look/ground.js'
import { COOK_MS, DESPAWN_MS, placeOf, simulate, treeCells, trunkOf, visitPlan } from '../hooks/look/idle.js'
import { coverGrass, MINE_COVER, MINE_MAX, SMELT_MS, STAY, webCol } from '../hooks/look/idle.js'
import { BRED_MS, EAT_MS, eggLays, GROW_MS, grownNest, honeyFullAt, honeyLevel, regrowAt, spawnNest } from '../hooks/look/idle.js'
import { duskAt, nightAt, paintingSpot, PAINTINGS, postsOf, SWORD_HIT, SWORD_MS, wallTorchSpot, ZOMBIE_HP } from '../hooks/look/idle.js'
import { CHICK_ODDS, CHICK_SPOTS, eggFlight, farTreeCells, layersOf, orbIcon, orbsOf, RARE_CHANCE, xpLevel, xpToNext, ZOMBIE_RARE, ZOMBIE_XP } from '../hooks/look/idle.js'
import { skySpans } from '../hooks/look/hud.js'
import { passBy } from '../hooks/look/walk.js'
import type { Zone } from '../hooks/look/ground.js'
import { FARM_DRY_MS, farmStage, WET_MS } from '../hooks/look/items.js'
import { DEFAULT_HOTBAR, hotbarOf, hotbarPlan, isItem, layoutOr, PUMPKIN_MS, pumpkinSideOf, slotForHand, STEM_GROW_MS, stemState } from '../hooks/look/items.js'
import { defaultsFrom, lookOptions, OPTION_PAGES, optionsFrom, resetPage, rowOf, stepOption, withHotbar } from '../hooks/options.ts'
import type { Options } from '../hooks/options.ts'
import { hudSvg, statRows } from '../hooks/look/hud.js'
import * as K from '../hooks/look/kit.js'
import { STONE_S, terrainColumn } from '../hooks/look/world.js'
import { NOW, STATES } from '../hooks/look/states.js'

const T = 5_000_000_000
const has = (inv: Inv, items: Record<string, number>) => Object.entries(items).every(([k, n]) => count(inv, k) === n)
const W = { wood: 'oak', top: 'grassSide', biome: 'plains', places: { W: 400, plot: 120, sign: null, home: 60, lookout: 300, xMin: 6, xMax: 390, pond: 320, farm: 90, range: 220, tree: 40 } }

test('his kit: the model\'s four tools as crafted before, the rod, the bow and arrows; given once, never twice, and never before the tier is known', () => {
  const k = withKit(INV0, 'onyx')
  expect(k.items).toEqual({ 'pickaxe-onyx': 1, 'shovel-onyx': 1, 'axe-onyx': 1, 'hoe-onyx': 1, fishingRod: 1, bow: 1, arrow: KIT_ARROWS })
  expect(withKit(k, 'onyx')).toEqual(k)
  // a new model's tier: its tools too; nothing he had goes away
  const both = withKit(k, 'diamond')
  expect(has(both, { 'pickaxe-onyx': 1, 'pickaxe-diamond': 1, bow: 1, arrow: KIT_ARROWS })).toBe(true)
  // no model read yet: no kit (a stone set made from nothing would stay in his inventory for ever), and it stays due
  resetInvCache()
  expect(kitDue('/p', null)).toBe(false)
  expect(kitDue('/p', 'diamond')).toBe(true)
  expect(kitDue('/p', 'diamond')).toBe(false)
})

test('crafting by the game\'s recipes, only from what he has: planks, the table, the furnace, the spyglass, a block of gold', () => {
  // one log makes four planks; one is taken, three are left
  expect(take(withItem(INV0, 'log', 1), 'planks', 1, 'oak')!.items).toEqual({ planks: 3 })
  // nothing comes from the air
  expect(take(INV0, 'planks', 1, 'oak')).toBe(null)
  expect(take(INV0, 'goldBlock', 1)).toBe(null)
  // the spyglass: 2 copper ingots (raw copper smelted with coal, in the furnace made of 8 cobblestone at the table made of
  // 4 planks from a log) and an amethyst shard
  const kit = { ...INV0, items: { rawCopper: 2, amethystShard: 1, coal: 1, cobble: 8, log: 1 } }
  const s = craftOne(kit, 'spyglass', 'oak')!
  expect(s.items).toEqual({ spyglass: 1 })
  expect(s.table && s.furnace).toBe(true)
  // without the shard: nothing, and nothing is used
  expect(craftOne({ ...kit, items: { ...kit.items, amethystShard: 0 } }, 'spyglass', 'oak')).toBe(null)
  // a block of gold is 9 gold ingots; 8 are not enough
  const table = { ...INV0, table: true, furnace: true }
  expect(take(withItem(table, 'ingot', 9), 'goldBlock', 1)!.items).toEqual({})
  expect(take(withItem(table, 'ingot', 8), 'goldBlock', 1)).toBe(null)
  // raw gold is smelted first, with planks for fuel when he has no coal (1.5 items a plank)
  const g = take({ ...table, items: { rawGold: 9, planks: 6 } }, 'goldBlock', 1)!
  expect(g.items).toEqual({})
  // a meal (the game's hunger): wheat is no food (bread is baked at his table, card 18); hungry, he eats a
  // fish he holds; full, he eats nothing (the drumstick's 2 points came off his saturation)
  expect(eat({ ...table, items: { wheat: 3 }, food: { h: 18, s: 0 } }, 7).items).toEqual({ wheat: 3 })
  expect(eat({ ...withItem(INV0, 'cod', 2), food: { h: 19, s: 0 } }, 7)).toMatchObject({ items: { cod: 1 }, ate: 7, meal: 'cod', food: { h: 19, s: 0.4 } })
  expect(eat(INV0, 7)).toMatchObject({ ate: null, food: { h: 20, s: 3 } })
  // the oak door is made of oak planks: birch planks make no oak door
  expect(take({ ...table, items: { planksBirch: 6 } }, 'door', 1, 'birch')).toBe(null)
  expect(take({ ...table, items: { planks: 6 } }, 'door', 1, 'birch')!.items).toEqual({ door: 2 })
})

test('digging his trench gives its block; its stone gives cobblestone or an ore, only to a pickaxe that can harvest it', () => {
  expect(dig(INV0, 'grass', 1, 'p', { top: 'grassSide' }).items).toEqual({ dirt: 1 })
  expect(dig(INV0, 'grass', 1, 'p', { top: 'sand' }).items).toEqual({ sand: 1 })
  // planks give back the wood that was placed
  expect(dig(INV0, 'planksSpruce', 0, 'p', { wood: 'birch' }).items).toEqual({ planksSpruce: 1 })
  // the dirt under the grass is dirt, nothing more (no stone comes with it)
  const d2 = dig(INV0, 'dirt', 2, 'p')
  expect(d2.items).toEqual({ dirt: 1 })
  expect(d2.dug).toBe(0)
  // a block of the trench's stone (each column's third cell), seeded by the project and how many he has mined
  const deep = mineDeep(INV0, 'p', { tier: 'diamond' })
  expect(deep.dug).toBe(1)
  expect(Object.keys(deep.items).length).toBe(1)
  expect(dig(INV0, 'stone', 3, 'p', { tier: 'diamond' })).toEqual(deep)
  // a block he placed gives itself back
  expect(dig(INV0, 'cobble', 3, 'p').items).toEqual({ cobble: 1 })
  expect(oreAt('p', 7)).toEqual(oreAt('p', 7))
  // a golden pickaxe (Haiku) gets no raw gold, copper or iron; coal and amethyst it does; an iron one gets the gold
  let n = 0
  while (oreAt('gold-test', n).id !== 'rawGold') n++
  const at = { ...INV0, dug: n }
  expect(mineDeep(at, 'gold-test', { tier: 'gold' }).items).toEqual({})
  expect(mineDeep(at, 'gold-test', { tier: 'stone' }).items).toEqual({})
  expect(mineDeep(at, 'gold-test', { tier: 'iron' }).items).toEqual({ rawGold: 1 })
  expect(mineDeep(at, 'gold-test', { tier: 'gold' }).dug).toBe(n + 1)
  // the break time of that stone with each pickaxe: the world draws the same
  for (const [tier, ms] of Object.entries(STONE_MS)) expect(Math.round(STONE_S[tier as keyof typeof STONE_S] * 1000)).toBe(ms)
  // the order of rarity is the game's (the rates are ours: inventory.ts ORES). stone comes once in three commands
  // now (it came every command once the old plot was dug out), so the rates are three times those of one block a command: about as many ores
  // per command as before; cobblestone stays the most common, gold rare
  const N = 20_000, seen: Record<string, number> = {}
  for (let i = 0; i < N; i++) { const o = oreAt('proj', i); seen[o.id] = (seen[o.id] ?? 0) + 1 }
  const share = (id: string) => (seen[id] ?? 0) / N
  expect(share('coal')).toBeGreaterThan(0.22); expect(share('coal')).toBeLessThan(0.26)
  expect(share('rawCopper')).toBeGreaterThan(share('rawIron'))
  expect(share('rawIron')).toBeGreaterThan(share('rawGold'))
  expect(share('rawGold')).toBeGreaterThan(share('amethystShard'))
  expect(share('rawGold')).toBeLessThan(0.06)
  expect(share('cobble')).toBeGreaterThan(0.38)
  for (const id of ['coal', 'rawCopper', 'rawIron', 'rawGold', 'amethystShard']) expect(share('cobble')).toBeGreaterThan(share(id))
  // ores per command: one in three commands mines stone, at three times the rates
  expect(Math.abs((1 - share('cobble')) / 3 - 0.195)).toBeLessThan(0.01)
})

test('his tree, his farm and his fishing give what the game gives, at the game\'s pace; his stroll is counted while it is drawn', () => {
  const c = chop(INV0, 'oak', T, 'p')
  expect(count(c, 'log')).toBeGreaterThanOrEqual(4); expect(count(c, 'log')).toBeLessThanOrEqual(6)
  // felled: the spot is bare until he plants a sapling (card 2), then nothing until it has grown
  expect(c.planted).toBe(null)
  expect(chop(c, 'oak', T + 60_000, 'p')).toEqual(c)
  expect(count(chop(c, 'oak', T + 2 * TREE_GROW_MS, 'p'), 'log')).toBe(count(c, 'log'))
  const planted = { ...c, planted: T + 1_000 }
  expect(chop(planted, 'oak', T + 60_000, 'p')).toEqual(planted)
  expect(count(chop(planted, 'oak', T + 1_000 + TREE_GROW_MS, 'p'), 'log')).toBeGreaterThan(count(c, 'log'))
  expect(count(chop(INV0, 'spruce', T, 'p'), 'logSpruce')).toBeGreaterThanOrEqual(6)
  // the farm: its crop is at stage 4 of 7 when first seen; ripe, two wheat and their seeds, planted again
  // (card 10: on dry farmland until he waters it)
  const f = farm(INV0, T, 'p')
  expect(f.items).toEqual({})
  expect(farmStage(f.farm, T)).toBe(4)
  const h = farm(f, T + FARM_DRY_MS, 'p')
  expect(count(h, 'wheat')).toBe(2)
  expect(count(h, 'wheatSeeds')).toBeLessThanOrEqual(6)
  expect(h.farm).toBe(T + FARM_DRY_MS)
  expect(farmStage(h.farm, T + FARM_DRY_MS)).toBe(0)
  // his stroll's visits; at each to the pond, what his rod brings up (card 21: the game's wait and catch)
  const live = { walk: { x0: 60, x1: 60, t0: T - 1_000, W: 400 }, strollFrom: T, lastTurnEnd: T - 30_000 }
  const ev = strollEvents(W.places, live.walk, live.strollFrom, T, T + 10 * 60_000)
  expect(ev.filter(([, k]) => k === 'fish').length).toBeGreaterThan(2)
  const drawn = { ...W.places, stroll: true }
  const s = settle({ ...INV0, counted: T }, live, drawn, T + 10 * 60_000, { seed: 'p', wood: 'oak' })
  // counted for as long as the band draws the stroll, past two quiet minutes too (sleep or nothing else took over)
  // (each catch is his as it reaches him: look/idle.js; a pond too narrow to cross is fished every visit)
  const caught: Record<string, number> = {}
  for (const [t, k, lap] of ev) if (k === 'fish') { const fv = decideVisit(INV0, 'fish', t, lap, { wood: 'oak', seed: 'p', places: W.places })!; for (const [at, op] of visitPlan(fv, placeOf(W.places, 'fish', {})).ops) if (t + at <= T + 10 * 60_000) for (const [id, n] of op.give ?? []) caught[id] = (caught[id] ?? 0) + n }
  expect(Object.values(caught).reduce((a, b) => a + b, 0)).toBeGreaterThan(2)
  for (const [id, n] of Object.entries(caught)) expect(count(s, id)).toBe(n)
  expect(s.counted).toBe(T + 10 * 60_000)
  // not drawn (asleep, a job, Still): nothing gathered, and the count moves on
  const asleep = settle({ ...INV0, counted: T }, live, { ...W.places, stroll: false }, T + 10 * 60_000, { seed: 'p' })
  expect(asleep.items).toEqual({})
  expect(asleep.counted).toBe(T + 10 * 60_000)
  expect(settle({ ...INV0, counted: T }, live, drawn, T + 10 * 60_000, { seed: 'p', still: true }).items).toEqual({})
  // a stored inventory: anything unknown or malformed is dropped (an observer or a piston can never be in it)
  // a plot kept by an earlier version (one column) loads as column 0 of his dig zone, the stone under it
  const old = invFrom({ items: { dirt: 3, gold: 2, cod: -1, log: 'x', observer: 1, piston: 1 }, dug: 2, table: true, crowned: [1, 'x', 2.5], plot: ['air', 'planksBirch', 'dirt'] })
  expect(old).toMatchObject({ items: { dirt: 3 }, crowned: [1], dug: 2 })
  expect([0, 1, 2, 3].map((r) => cellOf(old.zone, 0, r))).toEqual(['air', 'planksBirch', 'dirt', 'stone'])
  expect([0, 1, 2, 3].map((r) => cellOf(old.zone, 1, r))).toEqual(['air', 'grass', 'dirt', 'stone'])
  expect(invFrom({ plot: ['air', 'lava', 'dirt'] }).zone).toBe(null)
  expect(invFrom({ plot: ['air', 'air', 'air'] }).zone!.cells.length).toBe(40)
  // a zone kept as it is; a malformed one is not kept
  expect(invFrom({ zone: old.zone }).zone).toEqual(old.zone)
  expect(invFrom({ zone: { cells: ['air'], grass: {} } }).zone).toBe(null)
  expect(invFrom({ zone: { ...old.zone, cells: old.zone!.cells.map((c, i) => (i === 5 ? 'lava' : c)) } }).zone).toBe(null)
})

test('the world changes by itself only as his inventory says, and the band is drawn again then', () => {
  // a felled tree grows back in about 16 minutes: the band is drawn again then (when that is within the timer's reach)
  const PL = { ...W.places, wood: 'oak' }
  const felled = { ...INV0, tree: T, planted: T }
  expect(nextWorldChange(felled, {}, PL, T + TREE_GROW_MS - 60_000, 130_000)).toBe(T + TREE_GROW_MS)
  expect(nextWorldChange(felled, {}, PL, T, 130_000)).toBe(null)
  // (felled with nothing planted, the spot is bare and grows nothing)
  expect(nextWorldChange({ ...INV0, tree: T }, {}, PL, T + TREE_GROW_MS - 60_000, 130_000)).toBe(null)
  // the wheat's next stage (card 10: dry farmland until he waters it)
  const planted = { ...INV0, farm: T }
  expect(nextWorldChange(planted, {}, PL, T + 1_000, 20 * 60_000)).toBe(T + Math.ceil(FARM_DRY_MS / 7))
  // while the stroll is drawn: the next visit's start (each picture draws only the visit in progress and the next)
  const live = { walk: { x0: 60, x1: 60, t0: T - 1_000, W: 400 }, strollFrom: T }
  const first = strollEvents(PL, live.walk, live.strollFrom, T + 1, T + 600_000)[0]![0]
  expect(nextWorldChange(INV0, live, { ...PL, stroll: true }, T, 600_000)).toBe(first + 50)
  expect(nextWorldChange(INV0, live, { ...PL, stroll: false }, T, 600_000)).toBe(null)
})

test('Steve\'s acts take from his inventory: no block from the air; he gathers what he lacks, or the house waits for what his world cannot give', () => {
  const z0 = zone0()
  const at = (z: Zone | null, c: number, r: number) => cellOf(z, c, r)
  // an edit places a plank he has (in the last dug cell of his trench; on top of column 0 while nothing is dug)
  const a = invPlan(withItem(INV0, 'planks', 2), 'toolStart', 'build', {}, T, W, 'p', null)
  expect(a.inv.items).toEqual({ planks: 1 })
  expect(a.plan).toMatchObject({ did: 'place', block: 'planks', cell: [0, 0] })
  expect(at(a.plan.zone, 0, 0)).toBe('planks')
  // into the hole: the last dug cell
  const holed = { ...INV0, items: { planks: 1 }, zone: withCell(withCell(z0, 0, 1, 'air'), 0, 2, 'air') }
  const h = invPlan(holed, 'toolStart', 'build', {}, T, W, 'p', null)
  expect(h.plan).toMatchObject({ did: 'place', cell: [0, 2] })
  expect(at(h.plan.zone, 0, 2)).toBe('planks')
  // no planks, a log: he makes four, places one
  expect(invPlan(withItem(INV0, 'log', 1), 'toolStart', 'build', {}, T, W, 'p', null).inv.items).toEqual({ planks: 3 })
  // nothing: he goes to chop his tree for the wood instead, and places nothing
  const g = invPlan(INV0, 'toolStart', 'build', {}, T, W, 'p', null)
  expect(g.plan).toMatchObject({ did: 'gather', gather: true, zone: null })
  expect(count(g.inv, 'log')).toBeGreaterThanOrEqual(4)
  // his tree still a sapling: nothing to chop; he stands
  expect(invPlan({ ...INV0, tree: T - 60_000 }, 'toolStart', 'build', {}, T, W, 'p', null).plan).toMatchObject({ did: 'none' })
  expect(invPlan(INV0, 'toolStart', 'build', {}, T, { ...W, places: { ...W.places, tree: undefined } }, 'p', null).plan).toMatchObject({ did: 'none' })
  // the house's next block: taken from his inventory; stone he lacks is dug for
  const house = invPlan(withItem(INV0, 'cobble', 1), 'toolStart', 'build', {}, T, W, 'p', { item: 'cobble', tile: 'cobble' })
  expect(house.inv).toEqual({ ...INV0, items: {} })
  expect(house.plan).toMatchObject({ toHouse: true, did: 'place', block: 'cobble', zone: null })
  expect(invPlan(INV0, 'toolStart', 'build', {}, T, W, 'p', { item: 'cobble', tile: 'cobble' }).plan).toMatchObject({ job: 'mine', cell: [0, 1] })
  // what his world cannot give waits (bricks; oak in a birch world; the oak door there): the edit goes to his trench
  const birch = { ...W, wood: 'birch' }
  expect(gatherBy('planks', { wood: 'birch' })).toBe(null)
  expect(gatherBy('planksBirch', { wood: 'birch' })).toBe('chop')
  expect(gatherBy('glass', { top: 'grassSide' })).toBe(null)
  expect(gatherBy('glass', { top: 'sand' })).toBe('dig')
  expect(whyNot('planks', { wood: 'birch' })).toBe('his tree is birch, not oak')
  for (const item of ['planks', 'door', 'log']) {
    const p = invPlan(withItem(INV0, 'logBirch', 1), 'toolStart', 'build', {}, T, birch, 'p', { item, tile: item === 'door' ? 'doorBottom' : item })
    expect(p.plan).toMatchObject({ did: 'place', block: 'planksBirch', cell: [0, 0] })
    expect(at(p.plan.zone, 0, 0)).toBe('planksBirch')
    expect(p.inv.items).toEqual({ planksBirch: 3 })
  }
  expect(invPlan(INV0, 'toolStart', 'build', {}, T, W, 'p', { item: 'bricks', tile: 'bricks' }).plan).toMatchObject({ did: 'gather', gather: true })
  // a command digs the dig order's next cell: the grass first; given when the command lasted its break time from
  // when he got there
  expect(invPlan(INV0, 'toolStart', 'mine', {}, T, W, 'p', null).plan).toMatchObject({ cell: [0, 1] })
  const act = { kind: 'tool' as const, t0: T - 2_000, job: 'mine' as const, cell: [0, 1] as [number, number] }
  const br = invPlan(INV0, 'toolOk', undefined, { act }, T, W, 'p', null)
  expect(br.inv.items).toEqual({ dirt: 1 })
  expect([1, 2, 3].map((r) => at(br.plan.zone, 0, r))).toEqual(['air', 'dirt', 'stone'])
  // too short a command breaks nothing and gives nothing
  expect(invPlan(INV0, 'toolOk', undefined, { act: { ...act, t0: T - 100 } }, T, W, 'p', null).inv.items).toEqual({})
  // the stone of the trench: cobblestone or an ore, at the model's pickaxe's break time
  const stoneZ = { ...INV0, zone: withCell(withCell(z0, 0, 1, 'air'), 0, 2, 'air') }
  const st = { kind: 'tool' as const, t0: T - 1_000, job: 'mine' as const, cell: [0, 3] as [number, number] }
  expect(invPlan(stoneZ, 'toolOk', undefined, { act: st }, T, W, 'p', null, 'diamond').inv.dug).toBe(1)
  expect(invPlan(stoneZ, 'toolOk', undefined, { act: { ...st, t0: T - 100 } }, T, W, 'p', null, 'diamond').inv.dug).toBe(0)
  // an old live atom's 'deep' act (the stone under a dug-out plot) still reads, and breaks nothing now
  expect(invPlan(stoneZ, 'toolOk', undefined, { act: { kind: 'tool', t0: T - 9_000, job: 'mine', did: 'deep' } }, T, W, 'p', null, 'diamond').inv).toEqual(stoneZ)
  // the web: the spyglass is made the first time he needs it, from what he mined
  const glass = invPlan({ ...INV0, table: true, furnace: true, items: { copperIngot: 2, amethystShard: 1 } }, 'toolStart', 'web', {}, T, W, 'p', null)
  expect(glass.inv.items).toEqual({ spyglass: 1 })
  // a house taken down gives back what he built of it from his inventory (glass nothing); blocks from an earlier version nothing
  const rows = ['.......', '.......', '.......', '.......', 'pgcd...']
  expect(houseDrops({ rows, built: 4, free: 0 })).toEqual({ planks: 1, cobble: 1, door: 1 })
  expect(houseDrops({ rows, built: 4, free: 2 })).toEqual({ cobble: 1, door: 1 })
})

test('a commit\'s gold: only a gold block he had, once a quarter, and the terrain shows gold only there', () => {
  const g = withItem(INV0, 'goldBlock', 1)
  const c1 = crown(g, T)
  expect(c1.placed).toBe(true)
  expect(count(c1.inv, 'goldBlock')).toBe(0)
  expect(c1.inv.crowned).toEqual([quarterOf(T)])
  // the same quarter's column is gold already; no gold, nothing placed and nothing taken
  expect(crown(c1.inv, T + 1_000)).toEqual({ inv: c1.inv, placed: false })
  expect(crown(INV0, T)).toEqual({ inv: INV0, placed: false })
  // a commit's column keeps its own top unless he crowned it
  expect(terrainColumn([40, 30, 10, 1], false)).toMatchObject({ top: 'grassSide', kind: 'commit' })
  expect(terrainColumn([40, 30, 10, 1], true)).toMatchObject({ top: 'goldBlock', kind: 'commit', crowned: true })
  expect(terrainColumn([0, 0, 0, 1], false)).toMatchObject({ h: 0, top: 'dirt', kind: 'commit' })
  // in the band (the normal state has a commit four quarters back): gold only with that quarter crowned
  const opts = { width: 1100, scale: 2 as const, motion: 'still' as const, now: NOW, idPrefix: 'hb-' }
  const band = (crowned: number[]) => hudSvg({ ...STATES.normal.view, world: { ...STATES.normal.view.world, inv: { items: {}, ate: null, crowned } } } as never, opts as never).source
  expect(band([])).not.toMatch(/#FFF38A/)
  expect(band([quarterOf(NOW) - 3])).toMatch(/#FFF38A/)
})

/** A pack with only the sheep (the joke machine is drawn only when the pack has one): a 16 x 16 checker. */
const SHEEP_PACK = { v: 1 as const, sprites: { 'ent.sheep': { w: 16, h: 16, pal: ['#ffffffff', '#000000ff'], cpp: 1, rows: Array.from({ length: 16 }, (_, y) => (y % 2 ? '01' : '10').repeat(8)) } } }

test('Joke builds: a World row, ON by default, handed to the world; ON he builds the sheep machine with his inventory known and takes nothing; OFF never', () => {
  // the row: Options > Sky and World, in the World group, a switch, ON by default
  const row = rowOf('worldJoke')!
  expect(row).toMatchObject({ key: 'worldJoke', label: 'Joke builds', def: true, group: 'World' })
  expect(row.values.map((v) => v.value)).toEqual([true, false])
  expect(OPTION_PAGES.world.filter((r) => r.key === 'worldJoke').length).toBe(1)
  const d = defaultsFrom()
  expect(d.worldJoke).toBe(true)
  // the world gets the value (opts.world.joke), and a press turns it OFF; a stored OFF stays OFF
  expect(lookOptions(d, { width: 1100, now: NOW }).world!.joke).toBe(true)
  const off = stepOption(d, 'worldJoke')
  expect(off.worldJoke).toBe(false)
  expect(lookOptions(off, { width: 1100, now: NOW }).world!.joke).toBe(false)
  expect(optionsFrom({ v: 3, worldJoke: false }).worldJoke).toBe(false)
  // the band by day, 20 quiet minutes after the turn, his inventory known: no observer, no piston, no planks
  K.useTextures(SHEEP_PACK)
  try {
    const kit = withKit(INV0, 'diamond').items
    const band = (o: Options, items: Record<string, number> = kit) => hudSvg({ ...STATES.idle.view, world: { ...STATES.idle.view.world, inv: { items, ate: null } } } as never, { ...lookOptions(o, { width: 1100, now: NOW }), tick: 6000 } as never)
    const machine = /-lvb 7s linear infinite/ // the boat and the sheep riding in it, bumped by the end rod as Steve works the lever
    const on = band(d)
    expect(on.source).toMatch(machine)
    expect(band(off).source).not.toMatch(machine)
    // a joke build, the one exception: built from nothing, and it takes nothing; with no planks he builds with his
    // pickaxe, so the hotbar's frame stays on it (no block from the air in his slot)
    const cell0 = on.zones.find((z) => z.id === 'cell:0')!.x / 2 - 2
    expect(frameX(on.source)).toBe(cell0)
    // with planks he holds them while he builds (the frame on his slot), and they stay his: the band only draws
    expect(frameX(band(d, { ...kit, planks: 3 }).source)).toBe(cell0 + 6 * 20)
  } finally {
    K.useTextures(null)
  }
})

test('the hotbar\'s layout: only his own items, each slot pinned or his; an item in one slot at a time; one slot always free', () => {
  const kit = withKit(INV0, 'diamond').items
  // the first layout: all nine slots his, nothing pinned, no reading: his tools first (his pickaxe in slot 1), as a
  // player keeps them; two slots stay empty for what he picks up
  const p = hotbarPlan(null, kit, 'diamond')
  expect(p.slots.map((s) => s.reading ?? s.item ?? null)).toEqual(['pickaxe-diamond', 'shovel-diamond', 'axe-diamond', 'hoe-diamond', 'fishingRod', 'bow', 'arrow', null, null])
  expect(p.slots.some((s) => s.reading)).toBe(false)
  expect(p.slots.every((s) => !s.pin)).toBe(true)
  expect(p.swap).toBe(8)
  // the frame: on the slot of the item in his hand; an item not in the hotbar goes into his last free slot
  expect(slotForHand(p, 'pickaxe-diamond', 'diamond')).toEqual({ i: 0, swapped: false })
  expect(slotForHand(p, 'shovel-diamond', 'diamond')).toEqual({ i: 1, swapped: false })
  expect(slotForHand(p, 'spyglass', 'diamond')).toEqual({ i: 8, swapped: true })
  // a layout kept by an earlier version with the readings pinned in it: each reading's slot is his again, unpinned
  const old = ['r:pickaxe', 'r:book', 'r:bed', 'r:ingot', 'r:totem', 'r:emerald', null, 'r:grass', 'r:cobble'].map((k) => ({ k, pin: k !== null }))
  expect(hotbarOf(old)).toEqual(DEFAULT_HOTBAR.map((s) => ({ ...s })))
  expect(hotbarPlan(old, kit, 'diamond').slots.map((s) => s.item ?? null)).toEqual(p.slots.map((s) => s.item ?? null))
  // the axe pinned in slot 3: the frame goes there when he holds it; his own slots fill around it
  const lay = layoutOr(null)
  lay[2] = { k: 'axe-diamond', pin: true }
  lay[4] = { k: null, pin: false }
  const q = hotbarPlan(lay, kit, 'diamond')
  expect(slotForHand(q, 'axe-diamond', 'diamond')).toEqual({ i: 2, swapped: false })
  expect(q.slots[4]!.item).toBe('fishingRod')
  // pinned slots never change, whatever he gathers; he uses only the unpinned ones
  const more = hotbarPlan(lay, { ...kit, dirt: 40, planks: 9, cod: 3 }, 'diamond')
  more.slots.forEach((s, i) => { if (lay[i]!.pin) expect(s).toEqual(q.slots[i]) })
  expect(more.slots[4]!.item).toBe('fishingRod')
  expect(more.slots[6]!.item).toBe('planks')
  // an item is in one place at a time: his one axe chosen twice shows once; 100 dirt are a stack of 64 and one of 36
  const twice = layoutOr(null)
  twice[2] = { k: 'axe-diamond', pin: true }; twice[5] = { k: 'axe-diamond', pin: true }
  const t2 = hotbarPlan(twice, kit, 'diamond')
  expect(t2.slots[2]).toMatchObject({ item: 'axe-diamond', count: 1 })
  expect(t2.slots[5]).toMatchObject({ empty: true })
  twice[2] = { k: 'dirt', pin: true }; twice[5] = { k: 'dirt', pin: true }
  const d2 = hotbarPlan(twice, { ...kit, dirt: 100 }, 'diamond')
  expect([d2.slots[2]!.count, d2.slots[5]!.count]).toEqual([64, 36])
  // his one pickaxe pinned in slot 6 is there, and in no other slot
  twice[5] = { k: 'pickaxe-diamond', pin: true }
  const pk = hotbarPlan(twice, kit, 'diamond')
  expect(pk.slots[5]).toMatchObject({ item: 'pickaxe-diamond', count: 1 })
  expect(pk.slots.filter((s) => s.item === 'pickaxe-diamond').length).toBe(1)
  // every slot pinned is no layout (Steve needs one free slot for what he holds): the first layout instead
  const all = DEFAULT_HOTBAR.map((s) => ({ ...s, pin: true }))
  expect(hotbarOf(all)).toBe(null)
  expect(hotbarPlan(all, kit, 'diamond').swap).toBe(8)
  // a layout is nine valid entries
  expect(hotbarOf(lay)).toEqual(lay)
  expect(hotbarOf([{ k: 'r:book', pin: true }])).toBe(null)
  expect(hotbarOf(lay.map((s, i) => (i === 1 ? { k: 'diamondSword', pin: true } : s)))).toBe(null)
  // kept with the options; HUD's Reset takes it back to the first layout; handed to the look
  const o = withHotbar(defaultsFrom(), lay)
  expect(o.hotbar).toEqual(lay)
  expect(optionsFrom({ v: 3, hotbar: lay }).hotbar).toEqual(lay)
  expect(optionsFrom({ v: 3, hotbar: 'all of it' }).hotbar).toBe(null)
  expect(resetPage(o, 'hud').hotbar).toBe(null)
  expect(withHotbar(o, 'nonsense')).toBe(o)
  expect(lookOptions(o, { width: 760, now: NOW }).hotbar).toEqual(lay)
})

/** The selection frame's x in a band picture (the game's sprite or our own drawing), in GUI px. */
function frameX(src: string): number | null {
  const a = /<use href="#[^"]*hotbar\.selection" x="([\d.]+)"/.exec(src)
  if (a) return Number(a[1])
  const b = /<path fill="#000" d="M([\d.]+) [\d.]+h24v23h-24z/.exec(src)
  return b ? Number(b[1]) : null
}

test('the band\'s hotbar: the frame is on the slot of the item in Steve\'s hand; his stroll moves it with his visits', () => {
  const kit = withKit(INV0, 'diamond').items
  const view = { ...STATES.normal.view, world: { ...STATES.normal.view.world, inv: { items: kit, ate: null } } }
  const opts = { width: 760, scale: 2 as const, motion: 'lively' as const, now: NOW, idPrefix: 'hb-' }
  const pic = (v: unknown, o: Record<string, unknown> = {}) => hudSvg(v as never, { ...opts, ...o } as never)
  const cell0 = (r: { zones?: { id: string; x: number }[] }) => r.zones!.find((z) => z.id === 'cell:0')!.x / 2 - 2
  // he digs the grass of his plot: the shovel, in his second slot (his tools fill his hotbar, the pickaxe first)
  const dig = { ...view, world: { ...view.world, steve: { act: 'mine', agoMs: 100, cell: [0, 1] }, walk: { x0: 50, x1: 50, t0: NOW - 5_000, W: 380 } } }
  const r1 = pic(dig)
  expect(r1.source.length).toBeLessThan(100_000)
  expect(frameX(r1.source)).toBe(cell0(r1) + 1 * 20)
  // the shovel pinned in the 3rd slot: the frame goes there
  const lay = layoutOr(null)
  lay[2] = { k: 'shovel-diamond', pin: true }
  expect(frameX(pic(dig, { hotbar: lay }).source)).toBe(cell0(r1) + 2 * 20)
  // standing still with his pickaxe: the frame on his pickaxe, slot 1
  const idle = { ...view, world: { ...view.world, steve: { act: 'idle' }, walk: { x0: 50, x1: 50, t0: NOW - 5_000, W: 380 } } }
  expect(frameX(pic(idle, { motion: 'still' }).source)).toBe(cell0(r1))
  // the first layout and no inventory known (a demo): his kit in his slots, the frame on his pickaxe
  const demo = pic(STATES.normal.view, { motion: 'still' })
  expect(frameX(demo.source)).toBe(cell0(demo))
  // his stroll: the frame follows his visits (the rod, the hoe, the bow) as step keyframes on the world's clock
  const stroll = pic({ ...view, world: { ...view.world, steve: { act: 'idle' } } })
  expect(stroll.source).toMatch(/@keyframes hb--fs\{0%(,[\d.]+%)*\{transform:translate\(0px\)\}/) // (K.tidyCss writes translate(x,0) as translate(x))
  expect(stroll.source).toMatch(/class="hb--fs"[^>]*style="animation:hb--fs [\d.]+s step-end infinite;animation-delay:-[\d.]+s"/)
  // (his tools are all in his hotbar, so none is swapped in for a visit)
  expect(stroll.source).not.toMatch(/class="hb--st"/)
  void mock
})

test('the band with his inventory stays under the limit, his items always drawn (they are the hotbar): placing, the stone, the commit', () => {
  const kit = { ...withKit(INV0, 'diamond').items, planks: 3, dirt: 37, cobble: 13, goldBlock: 1, cod: 3, wheat: 4 }
  const walk = { x0: 79, x1: 79, t0: NOW - 10_000, W: 371 }
  const acts: [string, Record<string, unknown>, Record<string, number>][] = [
    ['place', { steve: { act: 'build', agoMs: 100, did: 'place', block: 'planks' }, zone: withCell(zone0(), 0, 0, 'planks'), walk }, {}],
    ['stone', { steve: { act: 'mine', agoMs: 100, cell: [0, 3] }, zone: withCell(withCell(zone0(), 0, 1, 'air'), 0, 2, 'air'), walk }, {}],
    ['commit', { steve: { act: 'idle' }, walk: { ...walk, t0: NOW - 60_000 } }, { commitAgoMs: 1_000 }],
  ]
  const free9 = Array.from({ length: 9 }, (_, i) => ({ k: null, pin: i < 0 }))
  for (const state of ['normal', 'busy'] as const) for (const motion of ['lively', 'still'] as const) for (const width of [570, 743, 1100]) for (const [, wp, mo] of acts) for (const hotbar of [null, free9]) {
    const base = STATES[state].view
    const git = { ...base.git, hist: base.git.hist.map((b: number[], i: number, a: number[][]) => (i === a.length - 1 ? [40, 30, 10, 1] : b)) }
    const opts = { width, scale: 2 as const, motion, now: NOW, idPrefix: 'hb-', moments: mo, ...(hotbar ? { hotbar } : {}) }
    const without = hudSvg({ ...base, git, world: { ...base.world, ...wp } } as never, opts as never)
    const withInv = hudSvg({ ...base, git, world: { ...base.world, ...wp, inv: { items: kit, ate: null, crowned: [quarterOf(NOW)] } } } as never, opts as never)
    expect(withInv.source.length).toBeLessThan(99_000)
    expect(without.source.length).toBeLessThan(99_000)
    // his items are the hotbar, as the readings were before them: the world's decoration and the sky's pictures
    // pay for them, and his slots' pictures are never what goes
    expect(withInv.held as string[]).not.toContain('world.steve')
    expect(withInv.held as string[]).not.toContain('world.swap')
  }
})

/** A store for the load tests: its reads come from `get`, its writes are kept. */
function fakeStore(get: () => Promise<unknown>): { $: EngineInterface; sets: unknown[]; gets: () => number } {
  const sets: unknown[] = []
  let n = 0
  const $ = { store: { get: () => { n++; return get() }, set: async (_k: string, v: unknown) => { sets.push(v) } }, ui: { invalidate: () => undefined } } as unknown as EngineInterface
  return { $, sets, gets: () => n }
}

test('his inventory\'s store: one read for the band and a change, a late read never puts back an older value, a failed read saves nothing', async () => {
  resetInvCache()
  let release: (v: unknown) => void = () => undefined
  const late = new Promise<unknown>((r) => { release = r })
  const s1 = fakeStore(() => late)
  // the band peeks (a read starts) while an act changes it: both wait on the same read
  expect(peekInv(s1.$, '/p')).toBe(null)
  const change = changeInv(s1.$, '/p', (inv) => withItem(inv, 'dirt', 1))
  release({ items: { cobble: 2 } })
  expect((await change).items).toEqual({ cobble: 2, dirt: 1 })
  expect(s1.gets()).toBe(1)
  expect(peekInv(s1.$, '/p')!.items).toEqual({ cobble: 2, dirt: 1 })
  expect(s1.sets.length).toBe(1)
  // a store that cannot be read: the change is refused, nothing is written over what it holds; the next read works
  resetInvCache()
  let fail = true
  const s2 = fakeStore(async () => { if (fail) { fail = false; throw new Error('busy') } return { items: { cobble: 5 } } })
  let refused = false
  try { await changeInv(s2.$, '/q', (inv) => withKit(inv, 'diamond')) } catch { refused = true }
  expect(refused).toBe(true)
  expect(s2.sets).toEqual([])
  expect((await changeInv(s2.$, '/q', (inv) => withItem(inv, 'dirt', 1))).items).toEqual({ cobble: 5, dirt: 1 })
  resetInvCache()
})

// ---------- the 36 slots: Steve's inventory follows the game's ----------
test('36 slots, each a stack of the item\'s own size: a gain that does not fit stays on the ground; his tools keep their slots; a store from before is fixed on load (cod 5027)', () => {
  // the game's stack sizes: 1 for tools, the rod, the bow and the spyglass; 16 for the 16-stackers (none in his world
  // yet); 64 for the rest (blocks, ores, ingots, food, arrows, the oak door)
  expect(SLOTS).toBe(36)
  expect(['pickaxe-diamond', 'axe-onyx', 'fishingRod', 'bow', 'spyglass'].map(stackOf)).toEqual([1, 1, 1, 1, 1])
  expect(['snowball', 'egg', 'sign'].map(stackOf)).toEqual([16, 16, 16])
  expect(['cod', 'dirt', 'cobble', 'arrow', 'door', 'goldBlock', 'wheatSeeds'].map(stackOf)).toEqual([64, 64, 64, 64, 64, 64, 64])
  expect(slotsUsed({ cod: 64 })).toBe(1)
  expect(slotsUsed({ cod: 65, 'pickaxe-diamond': 1, bow: 1 })).toBe(4)
  // his store today: cod 5027 (79 stacks) and his kit; on load what fits is kept: his kit (7 slots: 4 tools, the rod,
  // the bow, the arrows), a stack of each other kind, then the cod fills what is left
  const today = invFrom({ items: { 'pickaxe-diamond': 1, 'shovel-diamond': 1, 'axe-diamond': 1, 'hoe-diamond': 1, fishingRod: 1, bow: 1, arrow: 16, cod: 5027, dirt: 40, cobble: 130, wheat: 9 } })
  expect(slotsUsed(today.items)).toBe(36)
  expect(today.items).toMatchObject({ 'pickaxe-diamond': 1, 'shovel-diamond': 1, 'axe-diamond': 1, 'hoe-diamond': 1, fishingRod: 1, bow: 1, arrow: 16, dirt: 40, cobble: 130, wheat: 9 })
  // 7 for the kit, 1 dirt, 3 cobblestone, 1 wheat: 24 stacks of cod
  expect(today.items.cod).toBe(24 * 64)
  // a store that fits is kept as it is
  expect(invFrom({ items: { cod: 100, dirt: 3 } }).items).toEqual({ cod: 100, dirt: 3 })
  // a gain: what fits goes in (the room left in his stacks, then free slots), the rest stays on the ground; nothing he
  // had is taken
  const full = { ...INV0, items: { 'pickaxe-diamond': 1, cobble: 33 * 64 + 10, dirt: 5 } }
  expect(slotsUsed(full.items)).toBe(36)
  expect(fitGains(full, withItem(full, 'cobble', 100)).items.cobble).toBe(34 * 64)
  expect(fitGains(full, withItem(full, 'cod', 3)).items.cod).toBeUndefined()
  expect(fitGains(full, withItem(full, 'dirt', 70)).items.dirt).toBe(64)
  // two gains at once past the slots: the less wanted is left out first (cod before dirt), what he had stays
  const half = { ...INV0, items: { cobble: 34 * 64 } }
  const both = fitGains(half, withItem(withItem(half, 'cod', 64), 'dirt', 64))
  expect(both.items).toEqual({ cobble: 34 * 64, dirt: 64, cod: 64 })
  const over = fitGains(half, withItem(withItem(half, 'cod', 128), 'dirt', 64))
  expect(over.items).toEqual({ cobble: 34 * 64, dirt: 64, cod: 64 })
  // his tools keep their slots: a new tier's kit into a full inventory goes in, and the least wanted item makes room
  const packed = { ...INV0, items: { cod: 36 * 64 } }
  const kitted = fitGains(packed, withKit(packed, 'onyx'))
  expect(kitted.items['pickaxe-onyx']).toBe(1)
  expect(slotsUsed(kitted.items)).toBeLessThanOrEqual(36)
  // his stroll's cod when his inventory is full: it stays in the water
  const fishing = settle({ ...full, counted: T }, {}, { ...W.places, stroll: true }, T + 30 * 60_000, { seed: 'p' })
  expect(slotsUsed(fishing.items)).toBeLessThanOrEqual(36)
  expect(fishing.items.cobble).toBe(full.items.cobble)
})
test('a change through the store keeps to the 36 slots', async () => {
  resetInvCache()
  resetWorlds()
  const m = memStore({ 'inv@s1': { items: { cobble: 35 * 64, dirt: 60 } } })
  const after = await changeInv(m.$, { session: 's1', folder: 'C:/work' }, (inv) => withItem(withItem(inv, 'dirt', 10), 'cod', 5))
  expect(after.items).toEqual({ cobble: 35 * 64, dirt: 64 })
  expect((m.data.get('inv@s1') as Inv).items).toEqual({ cobble: 35 * 64, dirt: 64 })
  resetInvCache()
})

// ---------- each session keeps its own world ----------
/** A store in memory with the calls the worlds use (get, set, delete, keys), a clock, a session's id and folder. */
function memStore(init: Record<string, unknown> = {}, session = 's1', folder = 'C:/work') {
  const data = new Map<string, unknown>(Object.entries(init).map(([k, v]) => [k, JSON.parse(JSON.stringify(v))]))
  const at = { now: T, session, folder }
  const $ = {
    store: {
      get: async (k: string) => data.get(k),
      set: async (k: string, v: unknown) => { data.set(k, JSON.parse(JSON.stringify(v ?? null))) },
      delete: async (k: string) => { data.delete(k) },
      keys: async () => [...data.keys()],
    },
    clock: { now: async () => at.now },
    session: { id: async () => at.session, cwd: async () => at.folder },
    ui: { invalidate: () => undefined },
  } as unknown as EngineInterface
  return { $, data, at }
}
/** A reload of the mod: its module memory goes, the store stays. */
const reload = () => { resetInvCache(); resetHouseCache(); resetWorlds() }

test('two sessions in one folder keep separate worlds; a session\'s world survives a reload', async () => {
  reload()
  const m = memStore()
  const A = { session: 'sess-a', folder: 'C:/work' }, B = { session: 'sess-b', folder: 'C:/work/.claude/worktrees/x' }
  // the session's id is the world's key (the seed's source), whatever the folder (a worktree is its repository's)
  expect(invKey(A)).toBe('inv@sess-a')
  expect(invKey('C:/work')).toBe('inv:c:/work')
  expect(seedOf(A)).toBe('sess-a')
  await changeInv(m.$, A, (inv) => ({ ...withItem(inv, 'dirt', 3), zone: withCell(zone0(), 0, 1, 'air'), farm: T }))
  await changeInv(m.$, B, (inv) => withItem(inv, 'cobble', 7))
  expect((await loadInv(m.$, A)).items).toEqual({ dirt: 3 })
  expect((await loadInv(m.$, B)).items).toEqual({ cobble: 7 })
  expect(peekInv(m.$, A)!.zone).not.toBeNull()
  expect(peekInv(m.$, B)!.zone).toBeNull()
  expect([...m.data.keys()].filter((k) => k.startsWith('inv')).sort()).toEqual(['inv@sess-a', 'inv@sess-b'])
  // the index says when each was last used
  expect(Object.keys((m.data.get(WORLDS_KEY) as { s: object }).s).sort()).toEqual(['sess-a', 'sess-b'])
  // the house: A's own design, B the default it starts from (the Cottage, none saved); each its own progress
  await houseCommand(m.$, A, 'v1:.ppppp./.ppppp./.ppppp./.ppppp./.ppppp.')
  expect(await buildNext(m.$, A)).toBe(true)
  expect(await buildNext(m.$, A)).toBe(true)
  expect(await buildNext(m.$, B)).toBe(true)
  expect((await loadHouse(m.$, A))!.built).toBe(2)
  expect((await loadHouse(m.$, B))!.built).toBe(1)
  // a reload (the module's memory gone, the store kept): each session's world comes back as it left it
  reload()
  expect(peekInv(m.$, A)).toBeNull() // (the band never waits: it is read, then drawn again)
  const a = await loadInv(m.$, A)
  expect(a.items).toEqual({ dirt: 3 })
  expect(cellOf(a.zone, 0, 1)).toBe('air')
  expect(a.farm).toBe(T)
  expect((await loadInv(m.$, B)).items).toEqual({ cobble: 7 })
  expect((await loadHouse(m.$, A))!.built).toBe(2)
  expect((await loadHouse(m.$, B))!.built).toBe(1)
  reload()
})

test('a new session starts fresh: its folder\'s world kept by an earlier version is not copied; then it keeps its own', async () => {
  reload()
  const rows = ['.ppppp.', '.ppppp.', '.ppppp.', '.ppppp.', '.ppppp.']
  // his store in an earlier version: one world for the project, one house with 5 blocks built
  const m = memStore({ 'inv:c:/work': { items: { cod: 9, dirt: 4 }, zone: withCell(zone0(), 0, 1, 'air'), farm: T - 5 }, [projectKey('C:/work')]: { rows, built: 5, free: 0 } })
  const A = { session: 'sess-a', folder: 'C:/work' }
  // nothing copied: the empty inventory, nothing dug, and the project's house design from its first block
  const a = await loadInv(m.$, A)
  expect(a).toEqual(INV0)
  expect((await loadHouse(m.$, A))!.built).toBe(0)
  // its own from its first change; the folder's is never written by a named session
  await changeInv(m.$, A, (inv) => withItem(inv, 'dirt', 4))
  await buildNext(m.$, A)
  expect((m.data.get('inv@sess-a') as Inv).items).toEqual({ dirt: 4 })
  expect((m.data.get('inv:c:/work') as Inv).items).toEqual({ cod: 9, dirt: 4 })
  expect((m.data.get('house@sess-a') as { built: number }).built).toBe(1)
  // a reload reads its own
  reload()
  expect((await loadInv(m.$, A)).items).toEqual({ dirt: 4 })
  expect((await loadHouse(m.$, A))!.built).toBe(1)
  // another session in that folder starts fresh too
  const B = { session: 'sess-b', folder: 'C:/work' }
  expect(await loadInv(m.$, B)).toEqual(INV0)
  expect((await loadHouse(m.$, B))!.built).toBe(0)
  // a session in a folder that never had one starts fresh: its house the Cottage (no default saved yet)
  expect(await loadInv(m.$, { session: 'sess-c', folder: 'D:/other' })).toEqual(INV0)
  expect(await loadHouse(m.$, { session: 'sess-c', folder: 'D:/other' })).toEqual({ rows: ['..lll..', '.lpppl.', '.pgpgp.', '.ppDpp.', '.lpdpl.'], built: 0, free: 0 })
  // the flush: what the band counted of his stroll (in memory) goes to the store with the refresh
  const c0 = await loadInv(m.$, B)
  noteSettled(B, c0, withItem(c0, 'cod', 2))
  await flushInv(m.$, B)
  expect((m.data.get('inv@sess-b') as Inv).items).toEqual({ cod: 2 })
  // a design set in session B is B's own: A keeps its design and its one block (in an earlier version the project's one
  // design changed, and A's house came down)
  await houseCommand(m.$, B, 'v1:ccccccc/c.....c/c.....c/c.....c/ccccccc')
  expect(await loadHouse(m.$, A)).toEqual({ rows, built: 1, free: 0 })
  expect((await loadHouse(m.$, B))!.rows[0]).toBe('ccccccc')
  expect((await loadInv(m.$, A)).items).toEqual({ dirt: 4 })
  reload()
})

test('the prune: the session worlds of the last 60 days and at most the last 100 are kept, the oldest out first', async () => {
  reload()
  const day = 86_400_000
  // pure: none unused for KEEP_DAYS days, at most KEEP_MAX, the one in use never
  const ix = { v: 1 as const, s: { old: { at: T - (KEEP_DAYS + 1) * day, p: '' }, recent: { at: T - 2 * day, p: '' }, now: { at: T, p: '' } } }
  expect(pruneOf(ix, T, 'now')).toEqual(['old'])
  expect(pruneOf(ix, T, 'old')).toEqual([])
  const many = { v: 1 as const, s: Object.fromEntries(Array.from({ length: KEEP_MAX + 5 }, (_, i) => [`s${i}`, { at: T - i * 60_000, p: '' }])) }
  expect(pruneOf(many, T, 's0')).toEqual(['s100', 's101', 's102', 's103', 's104'])
  // through the store: a world kept deletes the pruned ones' inventory and house progress
  const m = memStore({
    [WORLDS_KEY]: { v: 1, s: { gone: { at: T - 70 * day, p: 'c:/work' }, kept: { at: T - 3 * day, p: 'c:/work' } } },
    'inv@gone': { items: { dirt: 1 } }, 'house@gone': { rows: ['.......', '.......', '.......', '.......', 'ppppppp'], built: 1 },
    'inv@kept': { items: { dirt: 2 } }, 'inv@stray': { items: { dirt: 3 } },
  })
  await changeInv(m.$, { session: 'new', folder: 'C:/work' }, (inv) => withItem(inv, 'cobble', 1))
  expect(m.data.has('inv@gone')).toBe(false)
  expect(m.data.has('house@gone')).toBe(false)
  expect(m.data.has('inv@kept')).toBe(true)
  // a world the index did not list (an index that could not be written) is listed now, so the prune reaches it in time
  const s = (m.data.get(WORLDS_KEY) as { s: Record<string, { at: number }> }).s
  expect(Object.keys(s).sort()).toEqual(['kept', 'new', 'stray'])
  expect(s.new!.at).toBe(T)
  // the index is written again for a session at most once an hour
  m.at.now = T + 10 * 60_000
  await touchWorld(m.$, { session: 'new', folder: 'C:/work' }, m.at.now)
  expect((m.data.get(WORLDS_KEY) as { s: Record<string, { at: number }> }).s.new!.at).toBe(T)
  reload()
})

// ---------- what Steve does at each stop of his stroll,
// picked from what he really holds, by the game's recipes and yields; changes made outside the drawing, at their moments ----------
const WIN_PLACES = { ...W.places, craft: 200, compost: 100, spots: { trunk: 30, table: 188, chest: 180, box: 88, water: [324, 372] as [number, number] } }
const FF = { wood: 'oak', seed: 'p', tier: 'diamond', places: WIN_PLACES }

test('cards 1 and 2: he fells his whole tree with his axe (the leaves drop saplings, sticks, an apple by the game\'s chances), then plants a sapling and grows it with bone meal', () => {
  const kit = withKit(INV0, 'diamond')
  // card 1: standing, an axe in hand: every log of the trunk (oak: 4 to 6, seeded by when it grew), the leaves' drops
  const v = decideVisit(kit, 'chop', T, 0, FF)!
  expect(v.act).toBe('fell')
  const p = v.p as { logs: number; drops: [string, number][]; axe: string }
  expect(p.logs).toBe(trunkOf('oak', 'p', null))
  expect(p.logs).toBeGreaterThanOrEqual(4); expect(p.logs).toBeLessThanOrEqual(6)
  expect(p.axe).toBe('axe-diamond')
  expect(p.drops).toEqual(leafDrops('oak', 'p', T))
  // over many fellings the game's chances: a sapling 1 in 20 of about 56 leaves (2.8 a tree), an apple 1 in 200
  let saps = 0, apples = 0
  for (let i = 0; i < 400; i++) for (const [id, n] of leafDrops('oak', 'p', T + i)) { if (id === 'sapling') saps += n; if (id === 'apple') apples += n }
  expect(saps / 400).toBeGreaterThan(2.2); expect(saps / 400).toBeLessThan(3.4)
  expect(apples / 400).toBeGreaterThan(0.1); expect(apples / 400).toBeLessThan(0.5)
  // no axe: he does not fell it by hand here, he stands by it
  expect(decideVisit(INV0, 'chop', T, 0, FF)!.act).toBe('wait')
  // its changes, at their moments: the tree is down when its last log breaks; the logs and the drops are his at the end
  const plan = visitPlan(v, placeOf(WIN_PLACES, 'chop', { tier: 'diamond', wood: 'oak' }))
  let cur = kit
  for (const [at, op] of plan.ops) cur = applyOp(cur, op, v, T + at, FF)
  expect(cur.tree).toBe(T + plan.ops[0]![0])
  expect(cur.planted).toBe(null)
  expect(count(cur, 'log')).toBe(p.logs)
  for (const [id, n] of p.drops) expect(count(cur, id)).toBe(n)
  // card 2: the spot is bare; with a sapling he plants it, and his bone meal grows it (45% a use, two stages)
  const bare = { ...cur, items: { ...cur.items, sapling: 2, boneMeal: 6 } }
  const pv = decideVisit(bare, 'chop', T + 60_000, 1, FF)!
  expect(pv.act).toBe('plant')
  const uses = (pv.p as { uses: number[] }).uses
  expect(uses.length).toBeGreaterThan(0)
  expect(uses.length).toBeLessThanOrEqual(6)
  const grows = uses.reduce((a, b) => a + b, 0) >= 2
  expect((pv.p as { grows: boolean }).grows).toBe(grows)
  const pp = visitPlan(pv, placeOf(WIN_PLACES, 'chop', { tier: 'diamond', wood: 'oak' }))
  let g = bare
  for (const [at, op] of pp.ops) g = applyOp(g, op, pv, T + 60_000 + at, FF)
  expect(count(g, 'sapling')).toBe(1)
  expect(count(g, 'boneMeal')).toBe(6 - uses.length)
  if (grows) { expect(g.tree).toBe(null); expect(g.grownAt).toBe(T + 60_000) } else expect(g.planted).toBe(T + 60_000 + pp.ops[0]![0])
  // nothing from the air: no sapling and no bone meal, he waits by the bare spot
  expect(decideVisit({ ...cur, items: {} }, 'chop', T + 60_000, 1, FF)!.act).toBe('wait')
  // the tree drawn is the game's small oak: the crown 5 wide below, 3 wide above, one block over the top log
  const { L, V } = treeCells(5)
  expect(L.length).toBe(5)
  expect(Math.max(...V.map(([, r]) => r))).toBe(6)
  expect(new Set(V.filter(([, r]) => r === 3).map(([c]) => c))).toEqual(new Set([-2, -1, 1, 2]))
})

test('cards 3, 4 and 6: the crafting table from 4 planks, then at it the chest, ladders, the composter and the boat by the game\'s recipes; the chest takes what he does not need; the composter\'s layers give bone meal', () => {
  const kit = withKit(INV0, 'diamond')
  // no table and no wood: nothing to do at the craft corner; a log is enough (4 planks)
  expect(decideVisit(kit, 'craft', T, 0, FF)).toBe(null)
  const logs = withItem(kit, 'log', 3)
  const tv = decideVisit(logs, 'craft', T, 0, FF)!
  expect(tv.act).toBe('table')
  const tp = visitPlan(tv, placeOf(WIN_PLACES, 'craft', {}))
  let cur = logs
  for (const [at, op] of tp.ops) cur = applyOp(cur, op, tv, T + at, FF)
  expect(cur.table).toBe(true)
  expect(count(cur, 'log') * 4 + count(cur, 'planks')).toBe(12 - 4)
  // at the table: the chest first when he has blocks to put away (8 planks), and it takes them in
  const spare = withItem(withItem(cur, 'dirt', 100), 'planks', 10)
  expect(spareOf(spare)).toEqual([['dirt', 36]])
  const cv = decideVisit(spare, 'craft', T + 1, 1, FF)!
  expect(cv.act).toBe('chest')
  let ch = spare
  for (const [at, op] of visitPlan(cv, placeOf(WIN_PLACES, 'craft', {})).ops) ch = applyOp(ch, op, cv, T + at, FF)
  expect(ch.chest).toEqual({ dirt: 36 })
  expect(count(ch, 'dirt')).toBe(64)
  expect(count(ch, 'chest')).toBe(0)
  // ladders (7 sticks from 2 x 2 planks make 3) once his trench is dug
  const dug = { ...withItem(cur, 'planks', 4), zone: withCell(zone0(), 0, 1, 'air') }
  const lv = decideVisit(dug, 'craft', T + 2, 2, FF)!
  expect(lv).toMatchObject({ act: 'craft', p: { make: 'ladder', n: 3 } })
  let ld = dug
  for (const [at, op] of visitPlan(lv, placeOf(WIN_PLACES, 'craft', {})).ops) ld = applyOp(ld, op, lv, T + at, FF)
  expect(count(ld, 'ladder')).toBe(3)
  expect(count(ld, 'stick')).toBe(1)
  expect(count(ld, 'planks') + count(ld, 'log') * 4).toBe(count(dug, 'planks') + count(dug, 'log') * 4 - 4)
  // the composter (7 slabs: 6 planks make 12), then the boat (5 planks) where the pond is wide enough to cross
  const lots = { ...withItem(withItem(cur, 'planks', 20), 'ladder', 3) }
  const kv = decideVisit(lots, 'craft', T + 3, 3, FF)!
  expect(kv.p).toMatchObject({ make: 'composter' })
  let ck = lots
  for (const [at, op] of visitPlan(kv, placeOf(WIN_PLACES, 'craft', {})).ops) ck = applyOp(ck, op, kv, T + at, FF)
  expect(count(ck, 'composter')).toBe(1)
  expect(count(ck, 'slab')).toBe(5)
  expect(decideVisit(ck, 'craft', T + 4, 4, FF)!.p).toMatchObject({ make: 'boat' })
  expect(decideVisit(ck, 'craft', T + 4, 4, { ...FF, places: { ...WIN_PLACES, spots: { ...WIN_PLACES.spots, water: [324, 340] } } })).toBe(null)
  // card 6: the composter he made goes by the farm; his spare seeds and saplings in, a layer by the game's chances
  const comp = withItem(withItem(ck, 'wheatSeeds', 30), 'sapling', 4)
  const ov = decideVisit(comp, 'compost', T + 5, 5, FF)!
  expect(ov.act).toBe('compost')
  const op = ov.p as { place: boolean; feed: [string, number][]; level: number; ready: boolean }
  expect(op.place).toBe(true)
  expect(op.feed.length).toBe(6)
  expect(op.feed.every(([id]) => id === 'wheatSeeds' || id === 'sapling')).toBe(true)
  let cp = comp
  for (const [at, o2] of visitPlan(ov, placeOf(WIN_PLACES, 'compost', {})).ops) cp = applyOp(cp, o2, ov, T + at, FF)
  expect(cp.compost).toBe(op.level)
  expect(count(cp, 'composter')).toBe(0)
  expect(count(cp, 'wheatSeeds') + count(cp, 'sapling')).toBe(34 - 6)
  // ready at 7 layers: he takes one bone meal out, and the composter is empty again
  const full = { ...cp, compost: 7 }
  const rv = decideVisit(full, 'compost', T + 6, 6, FF)!
  expect(rv.p).toMatchObject({ ready: true, level: 0 })
  let rf = full
  for (const [at, o2] of visitPlan(rv, placeOf(WIN_PLACES, 'compost', {})).ops) rf = applyOp(rf, o2, rv, T + at, FF)
  expect(count(rf, 'boneMeal')).toBe(count(full, 'boneMeal') + 1)
  expect(rf.compost).toBe(0)
})

test('every other visit to the pond he crosses it, by his boat when he has one, else swimming at the surface', () => {
  const kit = withKit(INV0, 'diamond')
  expect(decideVisit(kit, 'fish', T, 0, FF)!.act).toBe('fish')
  expect(decideVisit(kit, 'fish', T, 1, FF)!.act).toBe('swim')
  expect(decideVisit(withItem(kit, 'boat', 1), 'fish', T, 1, FF)).toMatchObject({ act: 'boat', p: { boat: 'boat' } })
  // a pond too narrow to cross (the band's): he fishes every visit
  expect(decideVisit(kit, 'fish', T, 1, { ...FF, places: W.places }).act).toBe('fish')
  // the swim: at the surface, 2.20 blocks a second (minecraft.wiki: Swimming), across and back; the boat is taken back
  const sv = visitPlan({ t0: 0, stop: 'fish', act: 'swim' }, placeOf(WIN_PLACES, 'fish', { gy: 100 }))
  const seg = sv.tl.segs.find((s) => 'tread' in s && (s as { x1: number }).x1 > 340)! as unknown as { t0: number; t1: number; x0: number; x1: number }
  expect(Math.abs(((seg.x1 - seg.x0) / 8) / ((seg.t1 - seg.t0) / 1000) - 2.2)).toBeLessThan(0.05)
  const bv = visitPlan({ t0: 0, stop: 'fish', act: 'boat', p: { boat: 'boat' } }, placeOf(WIN_PLACES, 'fish', { gy: 100 }))
  expect(bv.ops).toEqual([])
  expect(bv.hand[0]).toEqual([0, 'boat'])
})

test('a visit is picked at its start from what he holds then, kept while it lasts, and its changes are his once each, whenever the band or the hooks count', () => {
  const live = { walk: { x0: 60, x1: 60, t0: T - 1_000, W: 400 }, strollFrom: T }
  const pl = { ...WIN_PLACES, wood: 'oak', stroll: true }
  const visits = strollEvents(pl, live.walk, live.strollFrom, T, T + 30 * 60_000)
  const chopAt = visits.find(([, k]) => k === 'chop')![0]
  const kit = { ...withKit(INV0, 'diamond'), counted: T }
  // in the middle of his tree's visit: the visit is kept with what it is; the logs are not his yet
  const mid = settle(kit, live, pl, chopAt + 2_000, { seed: 'p', wood: 'oak', tier: 'diamond' })
  expect(mid.visit).toMatchObject({ t0: chopAt, stop: 'chop', act: 'fell', o: T })
  expect(count(mid, 'log')).toBe(0)
  // counted again later, in two steps or one: the same inventory (each change made once)
  const end = chopAt + 13_000
  const twice = settle(settle(mid, live, pl, chopAt + 6_000, { seed: 'p', wood: 'oak', tier: 'diamond' }), live, pl, end, { seed: 'p', wood: 'oak', tier: 'diamond' })
  const once = settle(kit, live, pl, end, { seed: 'p', wood: 'oak', tier: 'diamond' })
  expect(twice.items).toEqual(once.items)
  expect(count(once, 'log')).toBe(trunkOf('oak', 'p', null))
  expect(once.tree).not.toBe(null)
  // the visit kept is read back from the store as it was
  expect(invFrom(JSON.parse(JSON.stringify(mid))).visit).toEqual(mid.visit)
  // the next visit, as his inventory will pick it when it begins (the band draws it ahead), once it is his stroll's next
  // stop (not while a look comes before it)
  const nx = nextVisit(kit, live, pl, visits[0]![0] - 1_000, { seed: 'p', wood: 'oak', tier: 'diamond' })!
  expect(nx.t0).toBe(visits[0]![0])
  expect(nextVisit(kit, live, pl, T, { seed: 'p', wood: 'oak', tier: 'diamond' })).toBe(null)
  // a new stroll: the old stroll's visit is dropped, nothing more of it is given
  const other = settle({ ...mid, counted: chopAt + 2_500 }, { ...live, strollFrom: chopAt + 2_500 }, pl, chopAt + 20_000, { seed: 'p', wood: 'oak', tier: 'diamond' })
  expect(count(other, 'log')).toBe(0)
  // a world kept by an earlier version: its felled tree was replanted at once and grows as before
  expect(invFrom({ items: {}, tree: T }).planted).toBe(T)
  expect(invFrom({ items: {}, tree: T, planted: null }).planted).toBe(null)
})

test('out of his trench by ladders he made (hung on the back wall, climbed with his limbs still), used again next time, taken back when the trench is filled', () => {
  let z = zone0()
  for (const [c, r] of ORDER.slice(1, 10)) z = withCell(z, c, r, 'air')
  const g = { zx: 100, keep: [] as [number, number][], z, blocks: { ladder: 3, dirt: 5 }, tier: 'diamond', top: 'grassSide' }
  const m = route(g, 100 + 2 * 8 - 4, 3 * 8, 100 + 9 * 8, 0, 's')
  expect(m.stuck).toBe(false)
  expect(m.acts.map((a) => a.kind)).toEqual(['place', 'place', 'place', 'climb'])
  expect(m.acts.slice(0, 3).every((a) => a.item === 'ladder')).toBe(true)
  const climb = m.acts[3]!
  // about 2.35 blocks a second, three blocks up
  expect(Math.abs(((3 * 8) / (climb.t1 - climb.t0)) * 1000 / 8 - 2.35)).toBeLessThan(0.05)
  expect(m.edits.every((e) => e.lad === 1)).toBe(true)
  expect([1, 2, 3].every((r) => ladderAt(m.z, 2, r))).toBe(true)
  // his inventory gives them (nothing from the air): three ladders hung, none left
  const inv0 = { ...withItem(INV0, 'ladder', 3), zone: z }
  const hung = applyEdits(inv0, m.edits, 'p')
  expect(count(hung, 'ladder')).toBe(0)
  expect(ladderAt(hung.zone, 2, 1)).toBe(true)
  // the next climb uses them again: no ladder placed
  expect(route({ ...g, z: m.z, blocks: {} }, 100 + 2 * 8 - 4, 3 * 8, 100 + 9 * 8, 0, 's').acts.map((a) => a.kind)).toEqual(['climb'])
  // without ladders: his steps and jumps, or a pillar (as before)
  expect(route({ ...g, blocks: { dirt: 5 } }, 100 + 2 * 8 - 4, 3 * 8, 100 + 9 * 8, 0, 's').acts.some((a) => a.kind === 'climb')).toBe(false)
  // the fill takes each ladder down before a block goes into its cell: they are his again
  const f = fillRoute({ ...g, z: m.z, blocks: { dirt: 40 } }, 100 + 9 * 8, 0, 0, 's')
  expect(f.edits.filter((e) => e.lad === -1).length).toBe(3)
  const back = applyEdits({ ...hung, items: { ...hung.items, dirt: 40 } }, f.edits, 'p')
  expect(count(back, 'ladder')).toBe(3)
  expect(back.zone!.lad).toBeUndefined()
})

test('the Statistics tab holds the readings that left the hotbar, each in words', () => {
  const v = { ...STATES.normal.view, working: false, model: { name: 'Opus 5.5', tier: 'diamond', effort: 'high' }, prompts: 97, cost: 43, extra: { dollars: 12, paying: true }, reset: 'held', cache: { endedAt: NOW - 60_000, ttlS: 300, hit: 96 }, git: { ...STATES.normal.view.git, added: 120, removed: 34 } }
  const rows = statRows(v as never, NOW)
  expect(rows.map(([n]) => n)).toEqual(['Model', 'Prompts sent', 'Cache', 'Money spent', 'Reset totem', 'Extra credits', 'Lines added', 'Lines removed'])
  expect(Object.fromEntries(rows.map(([n, val]) => [n, val]))).toEqual({ Model: 'Opus 5.5 (Diamond), effort high', 'Prompts sent': '97', Cache: 'warm for 4m', 'Money spent': '$43', 'Reset totem': 'held for later', 'Extra credits': '$12, paying', 'Lines added': '120', 'Lines removed': '34' })
  // Options' rows for the readings leave one out
  expect(statRows(v as never, NOW, { book: false } as never).map(([n]) => n)).not.toContain('Prompts sent')
})

// ---------- (the farm cards 8 to 16: nothing from the air, the game's real recipes
// and yields, what he uses in his hand) ----------
const GARDEN = { g0: 40, g1: 48, s: 32, w1: null, wild: [[72, 'poppy']] as [number, string][], bush: false, till: true, flowers: ['dandelion', 'poppy'] }
const FP = { ...WIN_PLACES, garden: 54, spots: { ...WIN_PLACES.spots, farm: [71, 79] as [number, number], garden: GARDEN, cane: { x: 372, h: 3 } } }
const F2 = { ...FF, places: FP }
/** A visit's changes, each at its moment. */
const runVisit = (inv: Inv, v: ReturnType<typeof decideVisit>, f: typeof F2 = F2): Inv => {
  let cur = inv
  for (const [at, op] of visitPlan(v!, placeOf(f.places, v!.stop, { tier: 'diamond', wood: 'oak' })).ops) cur = applyOp(cur, op, v!, v!.t0 + at, f)
  return cur
}

test('cards 8 and 11: his two crops harvested once both are ripe (a wheat and 1 to 4 seeds each), a seed planted again on each; his spare bone meal grows young ones 2 to 5 stages a use', () => {
  const kit = withKit(INV0, 'diamond')
  // the first time he comes by he has seen his farm: its crop stands at stage 4 (as before)
  const v0 = decideVisit(kit, 'farm', T, 0, F2)!
  expect(v0).toMatchObject({ act: 'wait', p: { seen: true } })
  const seen = runVisit(kit, v0)
  expect(farmStage(seen.farm, T)).toBe(4)
  // young and no bone meal: he looks at it; nothing changes
  const v1 = decideVisit(seen, 'farm', T + 1_000, 1, F2)!
  expect(v1.act).toBe('wait')
  expect(runVisit(seen, v1)).toEqual(seen)
  // ripe: he breaks both; each drops its wheat and its seeds (1, and 3 tries at 4 in 7); a seed goes on each again
  const ripe = { ...seen, farm: T - FARM_DRY_MS }
  const hv = decideVisit(ripe, 'farm', T, 2, F2)!
  expect(hv.act).toBe('harvest')
  const drops = (hv.p as { drops: number[] }).drops
  expect(drops.length).toBe(2)
  for (const n of drops) { expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(4) }
  const plan = visitPlan(hv, placeOf(FP, 'farm', { tier: 'diamond' }))
  const h = runVisit(ripe, hv)
  expect(count(h, 'wheat')).toBe(2)
  expect(count(h, 'wheatSeeds')).toBe(drops[0]! + drops[1]! - 2)
  expect(h.farm).toBe(T + plan.ops[plan.ops.length - 1]![0])
  expect(wheatStage(h.farm, h.farm!)).toBe(0)
  // no seed in hand: he breaks both, picks up what they dropped, then plants with the seeds in his hand
  expect(plan.hand[0]).toEqual([0, null])
  expect(plan.hand.some(([, id]) => id === 'wheatSeeds')).toBe(true)
  // seeds in hand from the start: each crop planted again at once
  const quick = visitPlan({ ...hv, p: { ...hv.p, seeds: 5 } }, placeOf(FP, 'farm', { tier: 'diamond' }))
  expect(quick.hand[0]).toEqual([0, 'wheatSeeds'])
  expect(quick.ms).toBeLessThan(plan.ms)
  // over many crops: the game's 2 5/7 seeds a crop
  let seeds = 0
  for (let i = 0; i < 300; i++) seeds += (decideVisit(ripe, 'farm', T + i, 2, F2)!.p as { drops: number[] }).drops.reduce((a, b) => a + b, 0)
  expect(Math.abs(seeds / 600 - (1 + 12 / 7))).toBeLessThan(0.15)
  // card 11: bone meal while his tree stands: each use 2 to 5 stages, until both are ripe
  const bm = withItem(seen, 'boneMeal', 6)
  const bv = decideVisit(bm, 'farm', T + 2_000, 3, F2)!
  expect(bv.act).toBe('bonewheat')
  const uses = (bv.p as { uses: [number, number][] }).uses
  expect(uses.length).toBeGreaterThan(0)
  expect(uses.length).toBeLessThanOrEqual(4)
  for (const [i, k] of uses) { expect([0, 1]).toContain(i); expect(k).toBeGreaterThanOrEqual(2); expect(k).toBeLessThanOrEqual(5) }
  const b = runVisit(bm, bv)
  expect(count(b, 'boneMeal')).toBe(6 - uses.length)
  for (const i of [0, 1]) expect(farmStage(b.farm, T + 2_000, b.fboost[i])).toBe(Math.min(7, 4 + uses.filter(([j]) => j === i).reduce((a, [, k]) => a + k, 0)))
  // his sapling first: while one grows, or one waits to be planted, his bone meal is kept for it (card 2)
  expect(decideVisit({ ...bm, tree: T - 1_000, planted: T - 1_000 }, 'farm', T + 2_000, 3, F2)!.act).toBe('wait')
  expect(decideVisit({ ...withItem(bm, 'sapling', 1), tree: T - 1_000, planted: null }, 'farm', T + 2_000, 3, F2)!.act).toBe('wait')
  // harvested, the boosts are gone
  const later = { ...b, farm: T - FARM_DRY_MS }
  expect(runVisit(later, decideVisit(later, 'farm', T + 3_000, 4, F2)).fboost).toEqual([0, 0])
})

test('cards 9, 13 and 12: the garden by his house: G0 tilled with his hoe and seeded (dry farmland: slower), a flower he picks planted on G1, his spare bone meal on G1\'s grass bringing up short grass and now and then a flower', () => {
  const kit = withKit(INV0, 'diamond')
  // card 9: a seed in hand, his hoe tills G0 and the seed goes on it
  const s1 = withItem(kit, 'wheatSeeds', 3)
  const tv = decideVisit(s1, 'garden', T, 0, F2)!
  expect(tv).toMatchObject({ act: 'till', p: { at: 'g0', hoe: 'hoe-diamond' } })
  const tp = visitPlan(tv, placeOf(FP, 'garden', {}))
  expect(tp.hand.map(([, id]) => id)).toEqual(['hoe-diamond', 'wheatSeeds'])
  const tilled = runVisit(s1, tv)
  expect(count(tilled, 'wheatSeeds')).toBe(2)
  expect(tilled.garden!.g0).toEqual({ t: T + tp.ops[0]![0], b: 0 })
  // no seed, or a podzol, snow or sand world (a hoe tills grass and dirt only): no tilling
  expect(decideVisit(kit, 'garden', T, 0, F2)!.act).not.toBe('till')
  expect(decideVisit(s1, 'garden', T, 0, { ...F2, places: { ...FP, spots: { ...FP.spots, garden: { ...GARDEN, till: false } } } })!.act).not.toBe('till')
  // a lone crop on dry farmland grows 1 in 13 a random tick: ripe after WHEAT_DRY_MS, more than twice the farm's time
  expect(WHEAT_DRY_MS).toBeGreaterThan(2 * WHEAT_GROW_MS)
  const g0t = tilled.garden!.g0!.t
  expect(wheatStage(g0t, g0t + WHEAT_GROW_MS, 0, WHEAT_DRY_MS)).toBeLessThan(7)
  // ripe there: harvested and planted again like the farm's (card 8)
  const hv = decideVisit(tilled, 'garden', g0t + WHEAT_DRY_MS, 1, F2)!
  expect(hv).toMatchObject({ act: 'harvest', p: { at: 'g0' } })
  const hh = runVisit(tilled, hv)
  expect(count(hh, 'wheat')).toBe(1)
  expect(hh.garden!.g0!.t).toBeGreaterThan(g0t)
  // card 13: G1 has no flower; the wild poppy within his reach is picked and planted there (moved, none made)
  const fv = decideVisit(hh, 'garden', g0t + WHEAT_DRY_MS + 60_000, 2, F2)!
  expect(fv).toMatchObject({ act: 'garden', p: { plant: 'poppy', from: [72, 'poppy', 'w'] } })
  const fl = runVisit(hh, fv)
  expect(fl.garden!.g1).toBe('poppy')
  expect(count(fl, 'poppy')).toBe(0)
  expect(fl.picked).toEqual([72])
  // the picked one is gone from the near ground: nothing left to pick, nothing to do
  expect(decideVisit({ ...fl, garden: { ...fl.garden, g1: '' } }, 'garden', T + 1, 3, F2)!.act).toBe('wait')
  // card 12: spare bone meal on G1's bare grass: G1 comes up, his tree stand's block most times; a flower 1 in 8
  const bare = { ...withItem(kit, 'boneMeal', 3), garden: { g1: '' }, picked: [72] }
  let flowers = 0, n = 0, pv: ReturnType<typeof decideVisit> = null
  for (let i = 0; i < 400; i++) {
    const v = decideVisit(bare, 'garden', T + i, 4, F2)!
    expect(v.act).toBe('flowers')
    const p = v.p as { plants: [number, string][]; pick: [number, string] | null }
    expect(p.plants[0]![0]).toBe(GARDEN.g1)
    for (const [, k] of p.plants) { n++; if (k !== 'shortGrass') { flowers++; expect(GARDEN.flowers).toContain(k) } }
    if (p.pick && !pv) pv = v
  }
  expect(Math.abs(flowers / n - 1 / 8)).toBeLessThan(0.05)
  // what came up stays; a flower that came up on his tree stand's block he picks; one bone meal used
  const pp = pv!.p as { plants: [number, string][]; pick: [number, string] }
  expect(pp.pick[0]).toBe(GARDEN.s)
  const after = runVisit(bare, pv)
  expect(count(after, 'boneMeal')).toBe(2)
  expect(count(after, pp.pick[1])).toBe(1)
  expect(after.garden!.s).toBe('')
  expect(after.garden!.g1).toBe(pp.plants[0]![1])
  // his sapling growing: no bone meal to spare, no flowers
  expect(decideVisit({ ...bare, tree: T - 1, planted: T - 1 }, 'garden', T, 4, F2)!.act).toBe('wait')
})

test('cards 14 and 16: his sugar cane cut above its bottom block when he crosses the pond (a cane a block; it grows back a block every 16 random ticks, 3 at most); his spruce world\'s berry bush picked when ripe (2 or 3), back to its first stage', () => {
  const kit = withKit(INV0, 'diamond')
  // the world's cane, 3 tall: cut on his crossing (every other visit to the pond), swimming
  const sv = decideVisit(kit, 'fish', T, 1, F2)!
  expect(sv).toMatchObject({ act: 'swim', p: { cane: 3 } })
  const sw = runVisit(kit, sv)
  expect(count(sw, 'sugarCane')).toBe(2)
  expect(sw.cane).not.toBe(null)
  expect(caneHeight(sw.cane, sw.cane! + CANE_STEP_MS)).toBe(2)
  expect(caneHeight(sw.cane, sw.cane! + 10 * CANE_STEP_MS)).toBe(3)
  // too short: left to grow
  expect(decideVisit(sw, 'fish', sw.cane! + CANE_STEP_MS, 3, F2)!.p).toEqual({})
  // by boat: he rows to the bank's edge and cuts it from his seat; what drops lands within his reach
  const boat = withItem(sw, 'boat', 1)
  const bv = decideVisit(boat, 'fish', sw.cane! + 2 * CANE_STEP_MS, 5, F2)!
  expect(bv).toMatchObject({ act: 'boat', p: { boat: 'boat', cane: 3 } })
  const bp = visitPlan(bv, placeOf(FP, 'fish', { gy: 100 }))
  const drops = bp.things.filter((t) => t.draw.k === 'item' && t.draw.n === 'sugarCane')
  expect(drops.length).toBe(2)
  expect(drops.every((t) => (t.draw.drop as { tp: number | null }).tp !== null)).toBe(true)
  expect(count(runVisit(boat, bv), 'sugarCane')).toBe(4)
  // fishing visits, and a world with no cane by its pond: none cut
  expect(decideVisit(kit, 'fish', T, 0, F2)!.act).toBe('fish')
  expect(decideVisit(kit, 'fish', T, 1, FF)!.p).toEqual({})
  // card 16: a spruce world's bush by his tree, full as the world made it: 2 or 3 berries, then its first stage
  const TG = { ...F2, places: { ...FP, spots: { ...FP.spots, garden: { ...GARDEN, bush: true, till: false, flowers: [] } } } }
  const rv = decideVisit(kit, 'garden', T, 0, TG)!
  expect(rv.act).toBe('berries')
  const n = (rv.p as { n: number }).n
  expect([2, 3]).toContain(n)
  const picked = runVisit(kit, rv, TG)
  expect(count(picked, 'sweetBerries')).toBe(n)
  expect(bushStage(picked.bush, picked.bush!)).toBe(1)
  // ripe again after its two stages, 1 in 5 a random tick each
  expect(decideVisit(picked, 'garden', picked.bush! + BUSH_STEP_MS, 1, TG)!.act).not.toBe('berries')
  expect(decideVisit(picked, 'garden', picked.bush! + 2 * BUSH_STEP_MS, 1, TG)!.act).toBe('berries')
  // the band's world has no garden: no visit there
  expect(decideVisit(kit, 'garden', T, 0, FF)).toBe(null)
})

test('the garden\'s wheat, the bush and the cane grow by themselves only as his inventory says; a stored world reads back what it may hold', () => {
  const PL = { ...FP, wood: 'oak' }
  expect(nextWorldChange({ ...INV0, garden: { g0: { t: T, b: 0 } } }, {}, PL, T + 1_000, 30 * 60_000)).toBe(T + Math.ceil(WHEAT_DRY_MS / 7))
  expect(nextWorldChange({ ...INV0, cane: T }, {}, PL, T + 1_000, 30 * 60_000)).toBe(T + CANE_STEP_MS)
  const TB = { ...PL, spots: { ...PL.spots, garden: { ...GARDEN, bush: true } } }
  expect(nextWorldChange({ ...INV0, bush: T }, {}, TB, T + 1_000, 30 * 60_000)).toBe(T + BUSH_STEP_MS)
  // bone meal ripened both crops: nothing left to grow there
  expect(nextWorldChange({ ...INV0, farm: T, fboost: [7, 7] }, {}, PL, T + 1_000, 30 * 60_000)).toBe(null)
  // read back: only what the world can hold
  const back = invFrom({ fboost: [3, 99], garden: { g0: { t: T, b: 2 }, g1: 'poppy', s: 'observer' }, cane: T, bush: 'x', picked: [72, 'x', 80], items: { poppy: 2, sugarCane: 3, sweetBerries: 4 } })
  expect(back.fboost).toEqual([3, 7])
  expect(back.garden).toEqual({ g0: { t: T, b: 2 }, g1: 'poppy' })
  expect(back.cane).toBe(T)
  expect(back.bush).toBe(null)
  expect(back.picked).toEqual([72, 80])
  expect(back.items).toEqual({ poppy: 2, sugarCane: 3, sweetBerries: 4 })
  expect(invFrom({}).garden).toBe(null)
  expect(invFrom({}).fboost).toEqual([0, 0])
})

// ---------- the food cards 17-21 and card 15 ----------
// (the window's places for a 1,920 GUI px picture: his house's campfire and cake cells, his pumpkin patch by his tree)
const PL3 = { W: 1920, plot: 1254, sign: 609, home: 545, lookout: 1326, xMin: 414, xMax: 1598, hide: [690, 1230] as [number, number], range: 1496, pond: 1540, farm: 563, tree: 442, craft: 516, compost: 572, garden: 462, wood: 'oak', stroll: true,
  spots: { trunk: 432, table: 504, chest: 496, box: 560, water: [1544, 1576] as [number, number], farm: [544, 552] as [number, number], garden: { ...GARDEN, g0: 448, g1: 456, s: 440, wild: [] }, fire: 480, cake: 472, patch: { w: 400, p: 408, t: 416 } } }
const F3 = { wood: 'oak', seed: 'p', tier: 'diamond', places: PL3 }
const run3 = (inv: Inv, v: ReturnType<typeof decideVisit>): Inv => {
  let cur = inv
  for (const [at, op] of visitPlan(v!, placeOf(PL3, v!.stop, {})).ops) cur = applyOp(cur, op, v!, v!.t0 + at, F3)
  return cur
}

test('the food cards: the campfire from coal, sticks and logs, his raw fish cooked on it and his as he passes; bread from 3 wheat; a golden apple from 8 gold ingots he holds; a cake placed and eaten by slices while he is hungry', () => {
  // past the stage 1 cards at his table (a chest, a composter, a boat): with coal, 3 logs and planks for the sticks
  const base = { ...withItem(withItem(withItem(withItem(withKit(INV0, 'diamond'), 'log', 5), 'planks', 4), 'coal', 2), 'boat', 1), table: true, chest: {}, compost: 0 }
  // card 17: no coal or charcoal, no campfire (stage 4 smelts charcoal); with coal it is made at the table and placed
  expect(decideVisit({ ...base, items: { ...base.items, coal: 0 } }, 'craft', T, 0, F3)).toBe(null)
  const cv = decideVisit(base, 'craft', T, 0, F3)!
  expect(cv).toMatchObject({ act: 'campfire', p: { fuel: 'coal', log: 'log' } })
  let c = run3(base, cv)
  expect(c.fire).toEqual({ at: [] })
  expect([count(c, 'log'), count(c, 'coal'), count(c, 'campfire'), count(c, 'planks') * 2 + count(c, 'stick')]).toEqual([2, 1, 0, 2 * 4 - 3])
  // only where the window has its place
  expect(decideVisit(base, 'craft', T, 0, { ...F3, places: { ...PL3, spots: { ...PL3.spots, fire: undefined } } })).toBe(null)
  // his raw fish put on it (4 at most; cod, then salmon), a use each; each cooks 30 s (the game's 600 ticks)
  c = withItem(withItem(c, 'cod', 5), 'salmon', 1)
  const kv = decideVisit(c, 'craft', T + 100_000, 1, F3)!
  expect(kv).toMatchObject({ act: 'cook', p: { fish: [['cod', 1], ['cod', 1], ['cod', 1], ['cod', 1]], left: 2 } })
  // (within the game's reach of his corner, 4.5 blocks from his eyes: he puts them on from where he stands)
  expect(visitPlan(kv, placeOf(PL3, 'craft', {})).tl.segs.every((q) => !('walk' in q) || Math.abs((q as { x1: number }).x1 - PL3.craft) < 0.01)).toBe(true)
  c = run3(c, kv)
  expect(c.fire!.at.length).toBe(4)
  expect([count(c, 'cod'), count(c, 'salmon')]).toEqual([1, 1])
  // while they cook the fire is full: nothing more goes on
  expect(decideVisit(c, 'craft', T + 110_000, 2, F3)?.act).not.toBe('cook')
  // done, they pop off; he takes them when his stroll next brings him within a block of the fire (on his way to his
  // garden), not before
  const walk = { x0: PL3.home, x1: PL3.home, t0: T - 600_000, W: PL3.W }
  const putAt = c.fire!.at[0]![0], pass = passBy(walk, T, PL3, null, PL3.spots.fire + 4, putAt + COOK_MS + 500, putAt + COOK_MS + DESPAWN_MS)!
  expect(pass).toBeGreaterThan(putAt + COOK_MS)
  const fired = { ...c, counted: T + 100_000 }
  const o = { seed: 'p', wood: 'oak', tier: 'diamond' }
  expect(count(settle(fired, { walk, strollFrom: T }, { ...PL3, stroll: false }, pass - 1, o), 'cookedCod')).toBe(0)
  const got = settle(fired, { walk, strollFrom: T }, { ...PL3, stroll: false }, pass + 1, o)
  expect(count(got, 'cookedCod')).toBe(4)
  expect(got.fire!.at).toEqual([])
  // never passed within 5 minutes (no stroll): gone, as an item on the ground is
  const lost = settle(fired, { walk, strollFrom: null }, { ...PL3, stroll: false }, c.fire!.at[3]![0] + COOK_MS + DESPAWN_MS + 1_000, o)
  expect(count(lost, 'cookedCod')).toBe(0)
  expect(lost.fire!.at).toEqual([])
  // the band is drawn again when they are done
  expect(nextWorldChange(c, {}, { ...PL3, stroll: false }, putAt + 1, 600_000)).toBe(putAt + COOK_MS)
  // card 18: bread from 3 wheat at his table, one a visit
  const bv = decideVisit({ ...got, items: { ...got.items, cod: 0, salmon: 0, wheat: 7 } }, 'craft', T + 200_000, 3, F3)!
  expect(bv).toMatchObject({ act: 'craft', p: { make: 'bread', n: 1 } })
  const br = run3({ ...got, items: { ...got.items, cod: 0, salmon: 0, wheat: 7 } }, bv)
  expect([count(br, 'bread'), count(br, 'wheat')]).toEqual([1, 4])
  // card 19: 8 gold ingots he holds round an apple: a golden apple, eaten at once (it may be eaten when he is full);
  // raw gold is not smelted on the way (his gold is smelted on a visit of its own, stage 4)
  const g0 = { ...got, items: { ...got.items, cod: 0, salmon: 0, ingot: 8, apple: 1 }, food: { h: 20, s: 0 } }
  const gv = decideVisit(g0, 'craft', T + 300_000, 4, F3)!
  expect(gv.act).toBe('gapple')
  const ga = run3(g0, gv)
  expect([count(ga, 'ingot'), count(ga, 'apple'), count(ga, 'goldenApple')]).toEqual([0, 0, 0])
  expect(ga).toMatchObject({ food: { h: 20, s: 9.6 }, meal: 'goldenApple' })
  expect(decideVisit({ ...g0, items: { ...g0.items, ingot: 7, rawGold: 4 } }, 'craft', T + 300_000, 4, F3)?.act).not.toBe('gapple')
  // card 20: a cake from 3 milk buckets, 2 sugar (from his cane), an egg and 3 wheat; its buckets stay his; placed
  const k0 = { ...got, items: { ...got.items, cod: 0, salmon: 0, milkBucket: 3, sugarCane: 2, egg: 1, wheat: 3 } }
  const ckv = decideVisit(k0, 'craft', T + 400_000, 5, F3)!
  expect(ckv.act).toBe('cake')
  const ck = run3(k0, ckv)
  expect(ck.cake).toBe(0)
  expect([count(ck, 'bucket'), count(ck, 'milkBucket'), count(ck, 'sugarCane'), count(ck, 'egg'), count(ck, 'wheat'), count(ck, 'cake')]).toEqual([3, 0, 0, 0, 0, 0])
  // full: no slice (a cake is no food at full hunger); hungry: a slice a use, 2 hunger and 0.4 saturation each
  expect(decideVisit({ ...ck, food: { h: 20, s: 0 } }, 'craft', T + 500_000, 6, F3)).toBe(null)
  const sv = decideVisit({ ...ck, food: { h: 15, s: 0 } }, 'craft', T + 500_000, 6, F3)!
  expect(sv).toMatchObject({ act: 'slice', p: { slices: 3, b: 0 } })
  const sl = run3({ ...ck, food: { h: 15, s: 0 } }, sv)
  expect(sl).toMatchObject({ cake: 3, food: { h: 20, s: 1.2 } })
  // its seventh slice: the cake is gone
  expect(run3({ ...ck, cake: 6, food: { h: 10, s: 0 } }, decideVisit({ ...ck, cake: 6, food: { h: 10, s: 0 } }, 'craft', T + 600_000, 7, F3)!).cake).toBe(null)
  // no milk (stage 4's bucket, stage 5's cow) and no egg (stage 5's chicken): no cake
  expect(decideVisit({ ...got, items: { ...got.items, cod: 0, salmon: 0, sugarCane: 2, wheat: 2 } }, 'craft', T + 400_000, 5, F3)).toBe(null)
})

test('card 21 and eating: the game\'s wait for a bite and its catch; he eats when he is no longer full, the best food first, by the game\'s hunger and saturation', () => {
  // the wait: 100 to 600 ticks, then 20 to 80 while a fish comes; his stay at the pond holds the longest, so his first
  // cast always brings something up
  const kit = withKit(INV0, 'diamond')
  let firsts = 0, all = 0
  const seen: Record<string, number> = {}
  for (let i = 0; i < 400; i++) {
    const v = decideVisit(kit, 'fish', T + i * 7_919, 0, F3)!
    const casts = (v.p as { casts: [number, string, number][] }).casts
    for (const [w] of casts) { expect(w).toBeGreaterThanOrEqual(120); expect(w).toBeLessThanOrEqual(680) }
    const f = visitPlan(v, placeOf(PL3, 'fish', {})).fish!
    if (f.casts[0]!.caught) firsts++
    for (const c of f.casts) if (c.caught) { all++; seen[c.id] = (seen[c.id] ?? 0) + 1 }
  }
  expect(firsts).toBe(400)
  expect(all).toBeGreaterThan(400)
  // the catch: fish 85 and junk 10 by weight (no treasure: his pond is no open water), cod the most
  let fish = 0, n = 0
  const tally: Record<string, number> = {}
  let x = 12345
  const r = () => (x = (x * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 20_000; i++) { const [id, k] = fishCatch(r); tally[id] = (tally[id] ?? 0) + 1; n++; if (['cod', 'salmon', 'pufferfish', 'tropicalFish'].includes(id)) fish++; if (id === 'inkSac') expect(k).toBe(10) }
  expect(Math.abs(fish / n - 85 / 95)).toBeLessThan(0.01)
  expect(Math.abs((tally.cod ?? 0) / n - (0.6 * 85) / 95)).toBeLessThan(0.015)
  expect(tally.saddle ?? tally.nametag ?? tally.enchantedBook).toBeUndefined()
  for (const id of Object.keys(seen)) expect(isItem(id)).toBe(true)
  // eating: each drumstick takes 2 points, from his saturation first; only below full does he eat, the most saturation
  // first (cooked salmon, bread or cooked cod, an apple, raw fish and berries), never a pufferfish or rotten flesh, and
  // not his golden apple
  // (the zombie's carrot, 3.6 saturation, comes before the apple's 2.4)
  expect(EATS.slice(0, 5)).toEqual(['cookedSalmon', 'bread', 'cookedCod', 'carrot', 'apple'])
  for (const id of ['pufferfish', 'rottenFlesh', 'goldenApple']) expect(EATS).not.toContain(id)
  let me: Inv = { ...INV0, items: { bread: 1, sweetBerries: 3, pufferfish: 2 }, food: { h: 20, s: 5 } }
  const meals: (string | null)[] = []
  for (let i = 0; i < 8; i++) { me = eat(me, T + i); meals.push(me.ate === T + i ? me.meal : null) }
  expect(meals).toEqual([null, null, 'bread', null, null, null, 'sweetBerries', 'sweetBerries'])
  expect(count(me, 'pufferfish')).toBe(2)
  // bread's 5 points and 6 saturation; never past 20, saturation never past his hunger
  expect(fedBy({ h: 18, s: 0 }, 'bread')).toEqual({ h: 20, s: 6 })
  expect(fedBy({ h: 2, s: 0 }, 'cookedSalmon')).toEqual({ h: 8, s: 8 })
  // read back as kept; anything else dropped
  const back = invFrom({ food: { h: 25, s: 30 }, meal: 'bread', fire: { at: [[T, 'cod'], [T, 'observer'], 'x'] }, cake: 9, items: { cookedCod: 2, goldenApple: 1, cake: 1, milkBucket: 1, lilyPad: 3 } })
  expect(back).toMatchObject({ food: { h: 20, s: 20 }, meal: 'bread', fire: { at: [[T, 'cod']] }, cake: 6, items: { cookedCod: 2, goldenApple: 1, cake: 1, milkBucket: 1, lilyPad: 3 } })
  expect(invFrom({})).toMatchObject({ food: { h: 20, s: 5 }, meal: null, fire: null, cake: null, patch: null })
  expect([stackOf('cake'), stackOf('milkBucket'), stackOf('egg'), stackOf('bucket'), stackOf('cookedCod')]).toEqual([1, 1, 16, 16, 64])
})

test('card 15: his pumpkin patch left of his tree: the wild pumpkin broken with his axe and made into 4 seeds, a seed planted on the cell he tills, bone meal on the stem, the pumpkin it sets beside it broken, the stem staying', () => {
  const kit = withKit(INV0, 'diamond')
  // the wild pumpkin the world made, broken with his axe (0.2 s with diamond: hardness 1); its 4 seeds in his 2x2
  const wv = decideVisit(kit, 'garden', T, 0, F3)!
  expect(wv).toMatchObject({ act: 'wildpumpkin', p: { axe: 'axe-diamond' } })
  const wp = visitPlan(wv, placeOf(PL3, 'garden', {}))
  expect((wp.tl.at('m') as { dur: number }).dur).toBe(200)
  let c = run3(kit, wv)
  expect(c.patch!.wild).toBeGreaterThan(T)
  expect([count(c, 'pumpkin'), count(c, 'pumpkinSeeds')]).toEqual([0, 4])
  // no axe: he leaves it
  expect(decideVisit(INV0, 'garden', T, 0, F3)?.act).not.toBe('wildpumpkin')
  // a seed on the stem's cell, tilled with his hoe (dry farmland)
  const sv = decideVisit(c, 'garden', T + 150_000, 1, F3)!
  expect(sv).toMatchObject({ act: 'stem', p: { hoe: 'hoe-diamond', left: 3 } })
  c = run3(c, sv)
  const planted = c.patch!.t!
  expect(count(c, 'pumpkinSeeds')).toBe(3)
  expect(stemState(c.patch, planted)).toMatchObject({ age: 0, grown: false })
  // it grows a stage at 1 in 13 random ticks on dry farmland, 7 stages; the band is drawn again at each
  expect(stemState(c.patch, planted + STEM_GROW_MS - 1)!.age).toBe(6)
  expect(nextWorldChange(c, {}, { ...PL3, stroll: false }, planted + 1_000, 3_600_000)).toBe(planted + Math.ceil(STEM_GROW_MS / 7))
  // his spare bone meal on the young stem: 2 to 5 stages a use, up to the 7th (none on a grown one)
  const bm = withItem(c, 'boneMeal', 5)
  const bv = decideVisit(bm, 'garden', planted + 60_000, 2, F3)!
  expect(bv.act).toBe('bonestem')
  const uses = (bv.p as { uses: number[] }).uses
  expect(uses.every((k) => k >= 2 && k <= 5)).toBe(true)
  const b2 = run3(bm, bv)
  expect(count(b2, 'boneMeal')).toBe(5 - uses.length)
  expect(stemState(b2.patch, planted + 70_000)!.age).toBe(Math.min(7, uses.reduce((a, k) => a + k, 0)))
  // grown, it sets a pumpkin beside it (left or right: the side view's two) on average 2 x 13 random ticks later; he
  // breaks it with his axe; the stem stays and grows another
  const ripe = planted + STEM_GROW_MS
  expect(stemState(c.patch, ripe + PUMPKIN_MS - 1)!.grown).toBe(false)
  const at = ripe + PUMPKIN_MS
  expect(stemState(c.patch, at)).toMatchObject({ age: 7, grown: true, at })
  const hv = decideVisit(c, 'garden', at + 5_000, 3, F3)!
  expect(hv).toMatchObject({ act: 'pumpkin', p: { axe: 'axe-diamond', side: pumpkinSideOf('p', at) } })
  const h = run3(c, hv)
  expect(count(h, 'pumpkin')).toBe(1)
  expect(stemState(h.patch, at + 10_000)).toMatchObject({ age: 7, grown: false })
  expect(stemState(h.patch, h.patch!.h! + PUMPKIN_MS)!.grown).toBe(true)
  // where his world has no patch (no grass a hoe tills, or the band): nothing there
  expect(decideVisit(kit, 'garden', T, 0, { ...F3, places: { ...PL3, spots: { ...PL3.spots, patch: undefined } } })?.act).not.toBe('wildpumpkin')
  // read back
  expect(invFrom({ patch: { wild: T, t: T + 1, b: 12, h: 'x' } }).patch).toEqual({ wild: T, t: T + 1, b: 7 })
})

// ---------- mining and smelting, cards 22-26 ----------
// (the window's places: his furnace at the house's left, his mine right of the dig zone, the pond's floor of a world with a
// clay and a sand disk under it, the two glass blocks his house still needs)
const PL4 = { ...PL3, mine: 1324, glass: 2, top: 'grassSide', biome: 'plains', spots: { ...PL3.spots, furnace: 464, mine: 1320, floor: ['clay', 'sand', 'sand', 'sand'] } }
const F4 = { wood: 'oak', seed: 'p', tier: 'diamond', places: PL4 }
const run4 = (inv: Inv, v: ReturnType<typeof decideVisit>): Inv => {
  let cur = inv
  for (const [at, op] of visitPlan(v!, placeOf(PL4, v!.stop, {})).ops) cur = applyOp(cur, op, v!, v!.t0 + at, F4)
  return cur
}
type MineP = { n: number; n1: number; cells: [number, number, string, string | null, number][]; cover: string }

test('card 22: his mine right of the dig zone: the page\'s staircase dug with his shovel and pickaxe, its stone his trench\'s ore rolls, the cover put back over its steps; then a tunnel column a visit, to its end', () => {
  const kit = withKit(INV0, 'diamond')
  // the first visit: the page's staircase, three steps down (each with the room his head needs), the two blocks in front
  // of its foot
  const v0 = decideVisit(kit, 'mine', T, 0, F4)!
  expect(v0.act).toBe('mine')
  const p0 = v0.p as MineP
  expect(p0.cells.map(([c, r]) => [c, r])).toEqual([[1, 0], [2, 0], [2, 1], [3, 0], [3, 1], [3, 2], [4, 2], [4, 3]])
  // the ground's top and the block under it drop dirt to his shovel; the stone is his trench's ore rolls, on from inv.dug
  expect(p0.cells.slice(0, 5).map((q) => q[3])).toEqual(['dirt', 'dirt', 'dirt', 'dirt', 'dirt'])
  expect(p0.cells.slice(5).map((q) => q[3])).toEqual([0, 1, 2].map((i) => oreAt('p', i, 'plains').id))
  expect(p0.cover).toBe('dirt')
  // each block at the game's time with his tier's tool: grass 0.15 s with a diamond shovel, dirt 0.1 s
  const pl0 = visitPlan(v0, placeOf(PL4, 'mine', {}))
  expect((pl0.tl.at('c0') as unknown as { dur: number }).dur).toBe(150)
  expect((pl0.tl.at('c2') as unknown as { dur: number }).dur).toBe(100)
  // down three steps and back up them; his hand: the shovel, the pickaxe for the stone, the cover's dirt
  expect(Math.max(...pl0.tl.segs.map((q) => (q as unknown as { y1?: number }).y1 ?? q.y0))).toBe(24)
  expect(pl0.hand.map((h) => h[1])).toEqual(['shovel-diamond', 'pickaxe-diamond', 'dirt', null])
  let c = run4(kit, v0)
  expect(c.mine).toMatchObject({ n: 1, cover: 'dirt' })
  expect(c.dug).toBe(3)
  // 5 dirt dug, 3 of them put back over the steps
  expect(count(c, 'dirt')).toBe(2)
  // the band is drawn again when the grass has grown back over the cover
  expect(nextWorldChange(c, {}, { ...PL4, stroll: false }, c.mine!.c + 1, 600_000)).toBe(Math.min(...MINE_COVER.map(([cc]) => coverGrass(cc, c.mine!.c))))
  // a later visit: the cover broken (dirt, or the ground's top once the grass is back), the room over the next step, the
  // tunnel's next column (two blocks high)
  const v1 = decideVisit(c, 'mine', T + 200_000, 1, F4)!
  const p1 = v1.p as MineP
  expect(p1.cells.map(([cc, r]) => [cc, r])).toEqual([[1, 0], [2, 0], [3, 0], [4, 1], [5, 2], [5, 3]])
  expect(p1.cells.slice(0, 3).map((q) => q[2])).toEqual(MINE_COVER.map(([cc]) => (T + 200_000 >= coverGrass(cc, c.mine!.c) ? 'top' : 'dirt')))
  c = run4(c, v1)
  expect([c.mine!.n, c.dug]).toEqual([2, 5])
  // on to the tunnel's end, then he stands by it (past the old mineshaft's corridor his tunnel meets, whose cobweb
  // only shears cut: without them his tunnel waits there)
  for (let k = 2; k < 20 && c.mine!.n < MINE_MAX; k++) c = run4(c, decideVisit(c, 'mine', T + k * 200_000, k, F4)!)
  expect(c.mine!.n).toBe(webCol('p'))
  c = withItem(c, 'shears', 1)
  for (let k = 20; k < 40 && c.mine!.n < MINE_MAX; k++) c = run4(c, decideVisit(c, 'mine', T + k * 200_000, k, F4)!)
  expect([c.mine!.n, count(c, 'cobweb')]).toEqual([MINE_MAX, 1])
  expect(decideVisit(c, 'mine', T + 9e6, 30, F4)!.act).toBe('wait')
  // the longest visit (down to the tunnel's far end and back, two ores there) fits his stay at the mine
  const worst = { t0: T, stop: 'mine', act: 'mine', k: 0, p: { n: MINE_MAX - 1, cells: [[1, 0, 'dirt', 'dirt', 1], [2, 0, 'dirt', 'dirt', 1], [3, 0, 'dirt', 'dirt', 1], [3 + MINE_MAX, 2, 'goldOre', 'rawGold', 1], [3 + MINE_MAX, 3, 'ironOre', 'rawIron', 1]], cover: 'dirt' } }
  expect(visitPlan(worst, placeOf(PL4, 'mine', {})).ms).toBeLessThanOrEqual(STAY.mine)
  // an ore his pickaxe cannot harvest drops nothing (iron to a wooden one)
  const iron = Array.from({ length: 300 }, (_, k) => k).find((k) => oreAt('p', k, 'plains').id === 'rawIron')!
  const wv = decideVisit({ ...withKit(INV0, 'wood'), dug: iron }, 'mine', T, 0, F4)!
  expect((wv.p as MineP).cells[5]).toEqual([3, 2, 'ironOre', null, 0])
  // a desert: its sand top would fall into the steps, so the cover is cobblestone
  const desert = decideVisit(withItem(kit, 'cobble', 3), 'mine', T, 0, { ...F4, places: { ...PL4, top: 'sand', biome: 'desert' } })!
  expect((desert.p as MineP).cells.slice(0, 3).map((q) => q[3])).toEqual(['sand', 'sand', 'sandstone'])
  expect((desert.p as MineP).cover).toBe('cobble')
  // the window's stroll has the stop (on his way back from the range); the band's has none
  const walk = { x0: PL4.home, x1: PL4.home, t0: T - 600_000, W: PL4.W }
  expect(strollEvents(PL4, walk, T, T, T + 900_000).some((e) => e[1] === 'mine')).toBe(true)
  expect(strollEvents(PL3, walk, T, T, T + 900_000).some((e) => e[1] === 'mine')).toBe(false)
  // read back
  expect(invFrom({ mine: { n: 40, c: T, cover: 'x' } }).mine).toEqual({ n: MINE_MAX, c: T, cover: 'dirt' })
})

test('cards 23, 24 and 10, and his gold: the furnace from 8 cobblestone, placed; raw iron and raw gold smelted with his coal, 10 s an item, taken out once done; a log into charcoal for his campfire and his torches; the bucket from 3 iron ingots he holds; the golden apple from gold he smelted', () => {
  const base = { ...withItem(withItem(withItem(withKit(INV0, 'diamond'), 'cobble', 10), 'rawIron', 5), 'coal', 3), table: true, chest: {}, compost: 0, fire: { at: [] as [number, string][] } }
  // card 23: with something to smelt and 8 cobblestone, the furnace made at the table and placed at the house's left
  const fv = decideVisit(base, 'craft', T, 0, F4)!
  expect(fv.act).toBe('furnace')
  let c = run4(base, fv)
  expect([c.furnace, count(c, 'cobble'), count(c, 'furnace')]).toEqual([true, 2, 0])
  // with nothing to smelt he makes none; where the window has no place for it, none either
  expect(decideVisit({ ...base, items: { ...base.items, rawIron: 0 } }, 'craft', T, 0, F4)).toBe(null)
  expect(decideVisit(base, 'craft', T, 0, F3)).toBe(null)
  // his raw iron put in, a coal after it (one smelts 8; one more coal kept for his first torches)
  const sv = decideVisit(c, 'craft', T + 100_000, 1, F4)!
  expect(sv).toMatchObject({ act: 'smelt', p: { in: 'rawIron', n: 5, fuel: 'coal', f: 1 } })
  c = run4(c, sv)
  expect(c.smelt).toMatchObject({ id: 'rawIron', n: 5, fuel: 'coal', f: 1 })
  expect([count(c, 'rawIron'), count(c, 'coal')]).toEqual([0, 2])
  const lit = c.smelt!.t
  // 10 s an item: the band is drawn again when it is done (its front no longer lit); before then nothing to take
  expect(nextWorldChange(c, {}, { ...PL4, stroll: false }, lit + 1, 600_000)).toBe(lit + 5 * SMELT_MS)
  expect(decideVisit(c, 'craft', lit + 4 * SMELT_MS, 2, F4)).toBe(null)
  const cv = decideVisit(c, 'craft', lit + 5 * SMELT_MS, 2, F4)!
  expect(cv).toMatchObject({ act: 'collect', p: { take: ['ironIngot', 5] } })
  c = run4(c, cv)
  expect([count(c, 'ironIngot'), c.smelt]).toEqual([5, null])
  // card 10's bucket: three iron ingots he holds in a V at the table, once (raw iron is smelted at the furnace first, never
  // on the way)
  const bv = decideVisit(c, 'craft', T + 300_000, 3, F4)!
  expect(bv).toMatchObject({ act: 'craft', p: { make: 'bucket', n: 1, held: true } })
  c = run4(c, bv)
  expect([count(c, 'bucket'), count(c, 'ironIngot')]).toEqual([1, 2])
  expect(decideVisit({ ...c, items: { ...c.items, bucket: 0, ironIngot: 0, rawIron: 3 } }, 'craft', T + 400_000, 4, F4)!.act).toBe('smelt')
  // his gold: raw gold smelted at the furnace, then 8 of its ingots round his apple (card 19)
  let g = { ...c, items: { ...c.items, rawGold: 8, apple: 1 } }
  const gv = decideVisit(g, 'craft', T + 500_000, 5, F4)!
  expect(gv).toMatchObject({ act: 'smelt', p: { in: 'rawGold', n: 8, fuel: 'coal', f: 1 } })
  g = run4(g, gv)
  g = run4(g, decideVisit(g, 'craft', g.smelt!.t + 8 * SMELT_MS, 6, F4)!)
  expect(count(g, 'ingot')).toBe(8)
  expect(decideVisit(g, 'craft', g.smelt === null ? T + 700_000 : 0, 7, F4)!.act).toBe('gapple')
  // card 24: no coal or charcoal, his campfire and his torches still to make: a log into charcoal each, his planks the
  // fuel (1.5 items a plank), his campfire's 3 logs kept
  const ch0 = { ...withItem(withItem(withItem(withKit(INV0, 'diamond'), 'log', 5), 'planks', 6), 'boat', 1), table: true, chest: {}, compost: 0, furnace: true }
  const hv = decideVisit(ch0, 'craft', T, 0, F4)!
  expect(hv).toMatchObject({ act: 'smelt', p: { in: 'log', n: 2, fuel: 'planks', f: 2 } })
  let h = run4(ch0, hv)
  h = run4(h, decideVisit(h, 'craft', h.smelt!.t + 2 * SMELT_MS, 1, F4)!)
  expect([count(h, 'charcoal'), count(h, 'log'), count(h, 'planks')]).toEqual([2, 3, 4])
  // the campfire made with charcoal (card 17's fall-back), then four torches from the other piece and a stick
  const fire = decideVisit(h, 'craft', T + 200_000, 2, F4)!
  expect(fire).toMatchObject({ act: 'campfire', p: { fuel: 'charcoal' } })
  h = run4(h, fire)
  const tv = decideVisit(h, 'craft', T + 300_000, 3, F4)!
  expect(tv).toMatchObject({ act: 'torches', p: { fuel: 'charcoal' } })
  h = run4(h, tv)
  expect([count(h, 'torch'), count(h, 'charcoal')]).toEqual([4, 0])
  expect(decideVisit(h, 'craft', T + 400_000, 4, F4)).toBe(null)
})

test('cards 25 and 26: the pond\'s clay dug from its near bank, baked into bricks, a flower pot from 3 of them set on his table with a flower in it; the sand of its floor baked into the glass his house still needs', () => {
  const k = { ...withItem(withItem(withKit(INV0, 'diamond'), 'coal', 4), 'torch', 4), table: true, chest: {}, compost: 0, furnace: true, fire: { at: [] as [number, string][] } }
  // on a fishing lap: its floor's clay (4 clay balls) while he has no pot, its sand for his house's 2 glass blocks; only the
  // cells his shovel reaches from the bank
  const dv = decideVisit(k, 'fish', T, 0, F4)!
  expect(dv).toMatchObject({ act: 'dig', p: { cells: [[0, 'clay', 'clayBall', 4], [1, 'sand', 'sand', 1]] } })
  let c = run4(k, dv)
  expect([count(c, 'clayBall'), count(c, 'sand'), c.floor]).toEqual([4, 1, 3])
  expect(decideVisit(k, 'fish', T, 1, F4)!.act).not.toBe('dig')
  expect(decideVisit(c, 'fish', T + 1_000, 2, F4)!.act).toBe('fish')
  // where his world has nothing under the pond: none
  expect(decideVisit(k, 'fish', T, 0, F3)!.act).toBe('fish')
  // the clay balls baked into bricks; taken out, the sand put in; the glass taken out
  const bv = decideVisit(c, 'craft', T + 100_000, 1, F4)!
  expect(bv).toMatchObject({ act: 'smelt', p: { in: 'clayBall', n: 4, fuel: 'coal', f: 1 } })
  c = run4(c, bv)
  const tv = decideVisit(c, 'craft', c.smelt!.t + 4 * SMELT_MS, 2, F4)!
  expect(tv).toMatchObject({ act: 'smelt', p: { take: ['brick', 4], in: 'sand', n: 1 } })
  c = run4(c, tv)
  c = run4(c, decideVisit(c, 'craft', c.smelt!.t + SMELT_MS, 3, F4)!)
  expect([count(c, 'brick'), count(c, 'glass'), count(c, 'sand'), c.smelt]).toEqual([4, 1, 0, null])
  // the pot from 3 bricks in a V, set on the table's top, the poppy he holds planted in it
  const pv = decideVisit(withItem(c, 'poppy', 1), 'craft', T + 400_000, 4, F4)!
  expect(pv).toMatchObject({ act: 'pot', p: { flower: 'poppy' } })
  const p2 = run4(withItem(c, 'poppy', 1), pv)
  expect([p2.pot, count(p2, 'brick'), count(p2, 'flowerPot'), count(p2, 'poppy')]).toEqual(['poppy', 1, 0, 0])
  // without a flower it stands empty until he has one
  const p3 = run4(c, decideVisit(c, 'craft', T + 400_000, 4, F4)!)
  expect(p3.pot).toBe('')
  expect(decideVisit(withItem(p3, 'dandelion', 1), 'craft', T + 500_000, 5, F4)).toMatchObject({ act: 'potplant', p: { flower: 'dandelion' } })
  // read back
  expect(invFrom({ pot: 'poppy', floor: 99, smelt: { t: T, id: 'rawIron', n: 3, fuel: 'coal', f: 1 } })).toMatchObject({ pot: 'poppy', floor: 15, smelt: { t: T, id: 'rawIron', n: 3, fuel: 'coal', f: 1 } })
  expect(invFrom({ pot: 'tnt', smelt: { t: T, id: 'dirt', n: 3, fuel: 'coal', f: 1 } })).toMatchObject({ pot: null, smelt: null })
})

test('card 10: his bucket filled at the pond, its water poured beside his farm and covered so his walks go on over it (a lily pad he keeps from his fishing, else a slab); his farmland moist from its next random tick, dry and slower until then', () => {
  // (the window's cell for it: two blocks right of his crops, past the composter)
  const PLW = { ...PL4, spots: { ...PL4.spots, wet: 568 } }
  const FW = { ...F4, places: PLW }
  const runW = (inv: Inv, v: ReturnType<typeof decideVisit>): Inv => {
    let cur = inv
    for (const [at, op] of visitPlan(v!, placeOf(PLW, v!.stop, {})).ops) cur = applyOp(cur, op, v!, v!.t0 + at, FW)
    return cur
  }
  const k = { ...withItem(withItem(withItem(withItem(withKit(INV0, 'diamond'), 'bucket', 1), 'planks', 4), 'torch', 4), 'boat', 1), table: true, chest: {}, compost: 0, furnace: true, fire: { at: [] as [number, string][] }, farm: T - 600_000 }
  // no lily pad and no slab: six slabs at his table, three planks in a row
  const sv = decideVisit(k, 'craft', T, 0, FW)!
  expect(sv).toMatchObject({ act: 'craft', p: { make: 'slab', n: 6 } })
  let c = runW(k, sv)
  expect(count(c, 'slab')).toBe(6)
  // a fishing lap: his empty bucket filled at the pond
  const fv = decideVisit(c, 'fish', T + 100_000, 2, FW)!
  expect(fv.act).toBe('fill')
  c = runW(c, fv)
  expect([count(c, 'bucket'), count(c, 'waterBucket')]).toEqual([0, 1])
  // at his farm: the grass block there dug with his shovel, the water poured (the bucket empty again), a slab over it
  const wv = decideVisit(c, 'farm', T + 200_000, 3, FW)!
  expect(wv).toMatchObject({ act: 'water', p: { cover: 'slab' } })
  expect(visitPlan(wv, placeOf(PLW, 'farm', {})).hand.map((h) => h[1])).toEqual(['shovel-diamond', 'waterBucket', 'bucket', 'slab', null])
  c = runW(c, wv)
  expect(c.wet).toMatchObject({ cover: 'slab' })
  expect([count(c, 'waterBucket'), count(c, 'bucket'), count(c, 'slab'), count(c, 'dirt')]).toEqual([0, 1, 5, 1])
  expect(decideVisit(c, 'farm', T + 300_000, 4, FW)!.act).not.toBe('water')
  // a lily pad from his fishing (he keeps one now; the rest go in his chest) is his cover when he has one
  expect(spareOf(withItem(INV0, 'lilyPad', 3))).toContainEqual(['lilyPad', 2])
  expect(decideVisit({ ...c, wet: null, items: { ...c.items, waterBucket: 1, bucket: 0, lilyPad: 1 } }, 'farm', T + 300_000, 4, FW)!.p).toMatchObject({ cover: 'lilyPad' })
  // where the window has no cell for it (the band): none
  expect(decideVisit({ ...c, wet: null, items: { ...c.items, waterBucket: 1 } }, 'farm', T + 300_000, 4, F4)!.act).not.toBe('water')
  // moist at its next random tick: the band is drawn again then; his crops grow at the moist pace from then
  const wetAt = c.wet!.at + WET_MS
  expect(nextWorldChange(c, {}, { ...PLW, stroll: false }, wetAt - 1, 60_000)).toBe(wetAt)
  expect(farmStage(c.farm, wetAt + 3_000_000, 0, wetAt)).toBeGreaterThan(farmStage(c.farm, wetAt + 3_000_000))
  // read back; a farm kept before stage 4 grew as if moist: its planting moves so that it stands where it stood (no crop
  // shrinks) and grows dry from there
  expect(invFrom({ wet: { at: T, cover: 'lilyPad' } }).wet).toEqual({ at: T, cover: 'lilyPad' })
  expect(farmStage(invFrom({ farm: T - 1_000_000, counted: T }).farm, T)).toBe(wheatStage(T - 1_000_000, T))
  expect(invFrom({ farm: T - 1_000_000, counted: T, wet: null }).farm).toBe(T - 1_000_000)
})

// ---------- his animals (cards 27 to 31, 33) and the cake's milk and egg ----------
const HERD5: [string, number, number][] = [['chicken', 1356, 1], ['sheep', 1366, -1], ['sheep', 1384, -1], ['cow', 1414, -1], ['chicken', 1430, 1]]
const PL5 = { ...PL4, pen: 1392, spots: { ...PL4.spots, herd: HERD5, lamb: 1400, wet: 568 } }
const F5 = { wood: 'oak', seed: 'p', tier: 'diamond', places: PL5 }
const run5 = (inv: Inv, v: ReturnType<typeof decideVisit>): Inv => {
  let cur = inv
  for (const [at, op] of visitPlan(v!, placeOf(PL5, v!.stop, {})).ops) cur = applyOp(cur, op, v!, v!.t0 + at, F5)
  return cur
}
test('cards 27 to 30: his sheep shorn (1 to 3 wool) and its wool back once it has eaten grass; one dyed red with a poppy made into red dye; his pair led with wheat and bred, the lamb grown up in 20 minutes, the pair resting 5; his cow milked into an empty bucket; his wolf told to sit and to follow at each; nothing from the air', () => {
  const k = { ...withItem(withKit(INV0, 'diamond'), 'shears', 1), table: true, chest: {}, compost: 0, furnace: true, wet: { at: T - 600_000, cover: 'slab' } }
  // card 27: the nearer woolly sheep (his second, at 1384) shorn; its wool his where he stands; the herd kept from then
  const sv = decideVisit(k, 'pen', T, 0, F5)!
  expect(sv).toMatchObject({ act: 'shear', p: { a: { h: 2, j: 1, x: 1384, k: 'sheep', coat: 'white' } } })
  expect([1, 2, 3]).toContain((sv.p as { n: number }).n)
  const plan = visitPlan(sv, placeOf(PL5, 'pen', {}))
  // (card 33: his wolf sits from his first use of it, before the work, to his last, back at his stand)
  expect(plan.wolf![0]).toBeLessThan(plan.ops[0]![0])
  expect(plan.wolf![1]).toBeGreaterThan(plan.ops[plan.ops.length - 1]![0])
  expect(plan.hand.find((h) => h[1] === 'shears')![0]).toBeGreaterThan(plan.wolf![0])
  expect(plan.mobs!.map((m) => [m.h, m.kind])).toEqual([[2, 'sheep']])
  let c = run5(k, sv)
  expect(c.herd!.s[1]![1]).toBe(T + plan.ops[0]![0])
  expect(count(c, 'whiteWool')).toBe((sv.p as { n: number }).n)
  // shorn, it waits for its wool: the other sheep is shorn next; once both are shorn, nothing to shear until one has eaten
  const s2 = decideVisit(c, 'pen', T + 60_000, 1, F5)!
  expect(s2.act).toBe('shear')
  c = run5(c, { ...s2, p: { a: { h: 1, j: 0, x: 1366, f: -1, k: 'sheep', coat: 'white' }, n: 1 } })
  const re0 = regrowAt('p', 0, c.herd!.s[0]![1]), re1 = regrowAt('p', 1, c.herd!.s[1]![1])
  if (Math.min(re0, re1) > c.herd!.s[0]![1] + 1) expect(decideVisit(c, 'pen', Math.min(re0, re1) - 1, 2, F5)!.act).not.toBe('shear')
  // its eating ends when its wool is back (the band drawn again for it), from then he shears it again; where his ground is
  // no grass (podzol) it never eats
  const re = re1
  expect(nextWorldChange(c, {}, { ...PL5, stroll: false }, c.herd!.s[1]![1] + 1, 3_600_000, null, 'p')).toBeLessThanOrEqual(re - EAT_MS - 1000)
  expect(decideVisit(c, 'pen', Math.max(re0, re1) + 1, 3, F5)!.act).toBe('shear')
  expect(decideVisit(c, 'pen', re + 1_000_000, 3, { ...F5, places: { ...PL5, top: 'podzolSide' } })!.act).not.toBe('shear')
  // no shears: nothing shorn (shears come from his iron at the table, after his first bucket)
  const noShears = { ...k, items: { ...k.items, shears: 0 } }
  expect(decideVisit(noShears, 'pen', T, 0, F5)!.act).toBe('wait')
  expect(applyOp(noShears, { shear: 1 }, sv, T, F5).herd?.s[1]?.[1] ?? 0).toBe(0)
  // card 28: a poppy made into red dye in his 2x2, a white sheep dyed red; none while one of his is red
  const dv = decideVisit({ ...noShears, items: { ...noShears.items, poppy: 1 } }, 'pen', T, 0, F5)!
  expect(dv).toMatchObject({ act: 'dye', p: { a: { j: 1 }, craft: true } })
  const dplan = visitPlan(dv, placeOf(PL5, 'pen', {}))
  // (his hand is empty at the wolf, a dye would dye its collar)
  expect(dplan.hand.filter((h) => h[0] <= dplan.wolf![0])).toEqual([[0, null]])
  const d = run5({ ...noShears, items: { ...noShears.items, poppy: 1 } }, dv)
  expect([d.herd!.s[1]![0], count(d, 'poppy'), count(d, 'redDye')]).toEqual(['red', 0, 0])
  expect(decideVisit({ ...d, items: { ...d.items, poppy: 1 } }, 'pen', T + 1000, 1, F5)!.act).toBe('wait')
  // (the poppy his empty flower pot waits for is kept)
  expect(decideVisit({ ...noShears, pot: '', items: { ...noShears.items, poppy: 1 } }, 'pen', T, 0, F5)!.act).toBe('wait')
  // card 29: two wheat, his two grown sheep led and fed, the lamb of their colours (red and white: pink), 3 sheep at most;
  // the pair rests 5 minutes; the lamb grows up in 20
  const bv = decideVisit({ ...d, items: { ...d.items, wheat: 3 } }, 'pen', T + 5000, 2, F5)!
  expect(bv).toMatchObject({ act: 'breed', p: { lamb: 'pink', lh: 5 } })
  const b = run5({ ...d, items: { ...d.items, wheat: 3 } }, bv)
  expect([count(b, 'wheat'), b.herd!.s.length, b.herd!.s[2]![0]]).toEqual([1, 3, 'pink'])
  expect(b.herd!.bred).toBe(b.herd!.s[2]![2])
  expect(decideVisit({ ...b, items: { ...b.items, wheat: 4 } }, 'pen', b.herd!.bred! + BRED_MS + 1, 3, F5)!.act).not.toBe('breed')
  expect(nextWorldChange(b, {}, { ...PL5, stroll: false }, b.herd!.bred! + 1, 3_600_000, null, 'p')).toBeLessThanOrEqual(b.herd!.s[2]![2] + GROW_MS)
  // one wheat: none
  expect(decideVisit({ ...d, items: { ...d.items, wheat: 1 } }, 'pen', T, 0, F5)!.act).toBe('wait')
  // card 30: his empty bucket on his cow, once his farm has its water; three milk buckets at most
  const mk = { ...noShears, items: { ...noShears.items, bucket: 1 } }
  const mv = decideVisit(mk, 'pen', T, 0, F5)!
  expect(mv).toMatchObject({ act: 'milk', p: { a: { h: 3, k: 'cow' } } })
  const m = run5(mk, mv)
  expect([count(m, 'bucket'), count(m, 'milkBucket')]).toEqual([0, 1])
  expect(decideVisit({ ...mk, wet: null }, 'pen', T, 0, F5)!.act).toBe('wait')
  expect(decideVisit({ ...mk, items: { ...mk.items, milkBucket: 3 } }, 'pen', T, 0, F5)!.act).toBe('wait')
  // a world with no animals (a desert's): no stop there at all
  expect(decideVisit(k, 'pen', T, 0, { ...F5, places: { ...PL5, spots: { ...PL5.spots, herd: [] } } })).toBe(null)
  // the herd read back from the store as it was kept, a colour it cannot have as white
  expect(invFrom(JSON.parse(JSON.stringify({ ...b, herd: { s: [['red', 5, 0], ['blue', 0, 0]], bred: 9 } }))).herd).toEqual({ s: [['red', 5, 0], ['white', 0, 0]], bred: 9 })
  expect(invFrom({}).herd).toBe(null)
})

test('card 31 and the cake: his chickens lay an egg every 5 to 10 minutes, his when his stroll brings him by it within 5 minutes; his iron for the first bucket, then shears, then the cake\'s two more buckets; the cake from 3 milk buckets, sugar, an egg and wheat', () => {
  // the game's 6,000 to 12,000 ticks between eggs, each chicken its own
  const lays = eggLays('p', 0, T, T + 3_600_000)
  expect(lays.length).toBeGreaterThanOrEqual(6)
  for (let i = 1; i < lays.length; i++) { const g = lays[i]! - lays[i - 1]!; expect(g).toBeGreaterThanOrEqual(300_000); expect(g).toBeLessThanOrEqual(600_000) }
  expect(eggLays('p', 0, T, T + 3_600_000)).toEqual(lays)
  expect(eggLays('p', 1, T, T + 3_600_000)).not.toEqual(lays)
  // his stroll passes his animals' ground (between the range and his mine) every lap: the eggs laid there are his
  const walk = { x0: PL5.home, x1: PL5.home, t0: T - 600_000, W: PL5.W }
  const l = { walk, strollFrom: T - 300_000 }
  const n = eggsPicked(l, PL5, T, T + 3_600_000, { z: null, blocks: {}, tier: 'diamond' }, 'p')
  const laid = eggLays('p', 0, T, T + 3_600_000 - DESPAWN_MS).length + eggLays('p', 1, T, T + 3_600_000 - DESPAWN_MS).length
  expect(n).toBeGreaterThanOrEqual(laid - 2)
  expect(n).toBeLessThanOrEqual(laid + 2)
  // a world with no chickens (a cherry grove: sheep only), none; no stroll, none
  expect(eggsPicked(l, { ...PL5, spots: { ...PL5.spots, herd: [['sheep', 1366, -1], ['sheep', 1384, -1]] } }, T, T + 3_600_000, { z: null, blocks: {}, tier: 'diamond' }, 'p')).toBe(0)
  expect(eggsPicked({ walk, strollFrom: null }, PL5, T, T + 3_600_000, { z: null, blocks: {}, tier: 'diamond' }, 'p')).toBe(0)
  // his iron at the table: the first bucket (card 10's water), then shears (his sheep), then buckets for the cake's milk
  // (three in all, a cow in his world, no cake waiting), each from the ingots he holds
  const t0 = { ...withKit(INV0, 'diamond'), table: true, chest: {}, compost: 0, furnace: true, fire: { at: [] as [number, string][] } }
  const step = (inv: Inv, i: number) => { const v = decideVisit(inv, 'craft', T + i * 60_000, i, F5)!; return { v, inv: run5(inv, v) } }
  let r = step({ ...t0, items: { ...t0.items, ironIngot: 9 } }, 0)
  expect(r.v).toMatchObject({ act: 'craft', p: { make: 'bucket' } })
  r = step(r.inv, 1)
  expect(r.v).toMatchObject({ act: 'craft', p: { make: 'shears' } })
  expect([count(r.inv, 'shears'), count(r.inv, 'ironIngot')]).toEqual([1, 4])
  r = step(r.inv, 2)
  expect(r.v).toMatchObject({ act: 'craft', p: { make: 'bucket' } })
  expect([count(r.inv, 'bucket'), count(r.inv, 'ironIngot')]).toEqual([2, 1])
  expect(decideVisit({ ...r.inv, items: { ...r.inv.items, ironIngot: 3, bucket: 1, milkBucket: 2 } }, 'craft', T + 200_000, 3, F5)).toBe(null)
  // card 20 waits on them: 3 milk buckets, 2 sugar, an egg, 3 wheat make the cake; its buckets stay his
  const ck = decideVisit({ ...t0, items: { ...t0.items, milkBucket: 3, sugar: 2, egg: 1, wheat: 3 } }, 'craft', T, 0, F5)!
  expect(ck.act).toBe('cake')
  const cc = run5({ ...t0, items: { ...t0.items, milkBucket: 3, sugar: 2, egg: 1, wheat: 3 } }, ck)
  expect([cc.cake, count(cc, 'bucket'), count(cc, 'egg'), count(cc, 'milkBucket')]).toEqual([0, 3, 0, 0])
})

test('card 32: the bee nest on his tree (1 in 20 for a tree grown near a flower, and for his world\'s own in plains), a campfire he made put under it, its honey full in a few minutes, taken over the smoke with a glass bottle (made from 3 glass) or his shears (3 honeycomb); never without the smoke; the bottle back when he drinks it', () => {
  // his world's own tree: plains or a cherry grove, oak, birch or cherry, 1 in 20 worlds; its row under the lowest leaves
  const worlds = Array.from({ length: 400 }, (_, i) => spawnNest('w' + i, 'oak', 'plains'))
  const withNest = worlds.filter(Boolean)
  expect(withNest.length).toBeGreaterThan(5)
  expect(withNest.length).toBeLessThan(40)
  for (const n of withNest) { expect(n!.r).toBeGreaterThanOrEqual(2); expect([2, 3]).toContain(n!.bees) }
  expect(Array.from({ length: 400 }, (_, i) => spawnNest('w' + i, 'spruce', 'taiga')).filter(Boolean).length).toBe(0)
  expect(Array.from({ length: 400 }, (_, i) => spawnNest('w' + i, 'oak', 'desert')).filter(Boolean).length).toBe(0)
  // grown from his sapling: only with a flower within 2 blocks of it (his tree stand's cell), 1 in 20
  expect(Array.from({ length: 400 }, (_, i) => grownNest('p', 'oak', T + i * 1000, false)).filter(Boolean).length).toBe(0)
  const g = Array.from({ length: 400 }, (_, i) => grownNest('p', 'oak', T + i * 1000, true)).filter(Boolean).length
  expect(g).toBeGreaterThan(5)
  expect(g).toBeLessThan(40)
  // (a store kept: his nest read back)
  const nest = { r: 2, bees: 3, t: T - 3_600_000, fire: false }
  expect(invFrom(JSON.parse(JSON.stringify({ ...INV0, nest }))).nest).toEqual(nest)
  // its campfire: made at the table once his house has its own (card 17), placed under the nest from his tree's stop
  const PLN = { ...PL5, spots: { ...PL5.spots, nest: { x: 424, r: 2 } } }
  const FN = { wood: 'oak', seed: 'p', tier: 'diamond', places: PLN }
  const runN = (inv: Inv, v: ReturnType<typeof decideVisit>): Inv => { let cur = inv; for (const [at, op] of visitPlan(v!, placeOf(PLN, v!.stop, {})).ops) cur = applyOp(cur, op, v!, v!.t0 + at, FN); return cur }
  // (his tree felled, its sapling growing, no bone meal: the tree's own cards leave his visit free)
  const k = { ...withItem(withItem(withItem(withItem(withItem(withKit(INV0, 'diamond'), 'coal', 2), 'log', 5), 'planks', 8), 'shears', 1), 'boat', 1), table: true, chest: {}, compost: 0, furnace: true, fire: { at: [] as [number, string][] }, tree: T - 60_000, planted: T - 60_000, nest }
  const cv = decideVisit(k, 'craft', T, 0, FN)!
  expect(cv).toMatchObject({ act: 'craft', p: { make: 'campfire' } })
  let c = runN(k, cv)
  expect(count(c, 'campfire')).toBe(1)
  const fv = decideVisit(c, 'chop', T + 60_000, 1, FN)!
  expect(fv.act).toBe('nestfire')
  c = runN(c, fv)
  expect([c.nest!.fire, count(c, 'campfire')]).toEqual([true, 0])
  // full (its bees' trips: 5 levels), its honey with his shears: 3 honeycomb, the nest empty again
  expect(honeyLevel(c.nest, T)).toBe(5)
  const hv = decideVisit(c, 'chop', T + 120_000, 2, FN)!
  expect(hv).toMatchObject({ act: 'honey', p: { tool: 'shears' } })
  const h = runN(c, hv)
  expect([count(h, 'honeycomb'), honeyLevel(h.nest, h.nest!.t)]).toEqual([3, 0])
  expect(decideVisit(h, 'chop', h.nest!.t + 60_000, 3, FN)!.act).toBe('wait')
  expect(nextWorldChange(h, {}, { ...PLN, stroll: false }, h.nest!.t + 1, 3_600_000, null, 'p')).toBeLessThanOrEqual(honeyFullAt(h.nest)!)
  // with a glass bottle he takes a bottle of honey instead; drunk, its bottle is his again
  const b = runN({ ...c, items: { ...c.items, glassBottle: 1 } }, decideVisit({ ...c, items: { ...c.items, glassBottle: 1 } }, 'chop', T + 120_000, 2, FN)!)
  expect([count(b, 'honeyBottle'), count(b, 'glassBottle')]).toEqual([1, 0])
  const drunk = eat({ ...b, food: { h: 10, s: 0 }, items: { honeyBottle: 1 } }, T + 200_000)
  expect([count(drunk, 'honeyBottle'), count(drunk, 'glassBottle')]).toEqual([0, 1])
  // no smoke under it: never (its bees would attack him); no shears and no bottle: nothing
  expect(decideVisit({ ...c, nest: { ...c.nest!, fire: false } }, 'chop', T + 120_000, 2, FN)!.act).toBe('wait')
  expect(applyOp({ ...c, nest: { ...c.nest!, fire: false } }, { honey: 'shears' }, hv, T + 120_000, FN).nest!.t).toBe(nest.t)
  expect(decideVisit({ ...c, items: { ...c.items, shears: 0 } }, 'chop', T + 120_000, 2, FN)!.act).toBe('wait')
  // his glass bottles: three from three glass his house does not need, at the table
  const gv = decideVisit({ ...c, items: { ...c.items, glass: 5 } }, 'craft', T, 0, { ...FN, places: { ...PLN, glass: 2 } })!
  expect(gv).toMatchObject({ act: 'craft', p: { make: 'glassBottle', n: 3 } })
  const gb = runN({ ...c, items: { ...c.items, glass: 5 } }, gv)
  expect([count(gb, 'glassBottle'), count(gb, 'glass')]).toEqual([3, 2])
  expect((decideVisit({ ...c, items: { ...c.items, glass: 4 } }, 'craft', T, 0, { ...FN, places: { ...PLN, glass: 2 } })?.p as { make?: string } | undefined)?.make).not.toBe('glassBottle')
  // his sapling grown near a flower (his tree stand's cell): the nest it may carry is his from then
  const seedOf20 = Array.from({ length: 400 }, (_, i) => 'q' + i).find((sd) => grownNest(sd, 'oak', T, true))!
  const grown = grownBy({ ...withKit(INV0, 'diamond'), tree: T - TREE_GROW_MS - 1, planted: T - TREE_GROW_MS, garden: { s: 'poppy' } }, T + 1, 'oak', seedOf20)
  expect(grown.nest).toEqual(grownNest(seedOf20, 'oak', grown.grownAt!, true))
})

// ---------- building and night (cards 34 to 43) ----------
// (the window's places of the building and night cards, as look/world.js lays them out at a 1920-px picture: his house's
// built wall from the designer's rows, bottom row first, left to right, as the world draws it)
const wallOf = (rows: string[], built: number): [number, number, string][] => {
  const order: [number, number, string][] = []
  for (let rr = 4; rr >= 0; rr--) for (let cc = 0; cc < 7; cc++) { const k = rows[rr]![cc]!; if (k !== '.' && k !== 'D') order.push([rr, cc, k]) }
  return order.slice(0, built).filter((q) => q[2] !== 'd').map(([rr, cc, k]) => [cc, 5 - rr, k])
}
const ROWS6 = ['..lll..', '.lpppl.', '.pgpgp.', '.ppDpp.', '.lpdpl.']
const SIX = { path: [520, 528, 536], jack: 520, signal: 608, lamp: 1352, fence: Array.from({ length: 11 }, (_, i) => 1352 + i * 8), torch: { farm: 576, trench: 1232 }, wall: { x: 464, cells: wallOf(ROWS6, 22) } }
const H1 = 3_600_000
const SKY_NIGHT = { night: [[T - H1, T + H1]] as [number, number][], dusk: [[T - 2 * H1, T - H1]] as [number, number][] }
const SKY_DUSK = { night: [[T + H1, T + 2 * H1]] as [number, number][], dusk: [[T - H1, T + H1]] as [number, number][] }
const SKY_DAY = { night: [] as [number, number][], dusk: [] as [number, number][] }
const PL6 = (sky = SKY_DAY, more: Record<string, unknown> = {}) => ({ ...PL5, sky, spots: { ...PL5.spots, six: SIX }, ...more })
const F6 = (sky = SKY_DAY, more: Record<string, unknown> = {}) => ({ wood: 'oak', seed: 'p', tier: 'diamond', places: PL6(sky, more) })
const run6 = (inv: Inv, v: ReturnType<typeof decideVisit>, f = F6()): Inv => {
  let cur = inv
  for (const [at, op] of visitPlan(v!, placeOf(f.places, v!.stop, {})).ops) cur = applyOp(cur, op, v!, v!.t0 + at, f)
  return cur
}
const base6 = (): Inv => ({ ...withItem(withItem(withItem(withItem(withKit(INV0, 'diamond'), 'planks', 30), 'log', 6), 'boat', 1), 'torch', 8), table: true, chest: {}, compost: 0, furnace: true, fire: { at: [] }, wet: { at: T - 600_000, cover: 'slab' } })
test('cards 34 to 37 and 42: his dirt path from his corner toward his farm; the fence round his animals\' ground (3 fences from 4 planks and 2 sticks); his signal fire by his sign (a hay bale from 9 wheat, his campfire on it); a painting where only a one-block one fits; his lantern (an iron ingot into nuggets, 8 round a torch) on a fence post right of his mine; nothing from the air', () => {
  // card 35: twelve fences at his table (four crafts) for the eleven blocks of his animals' ground; at his animals he places
  // them right to left along its back, his wolf told to sit first (card 33)
  const fv = decideVisit(base6(), 'craft', T, 0, F6())!
  expect(fv).toMatchObject({ act: 'craft', p: { make: 'fence', n: 12 } })
  const k0 = run6(base6(), fv)
  expect([count(k0, 'fence'), count(k0, 'planks')]).toEqual([12, 10])
  // card 34: then nothing else at his table: his shovel on the grass of the three blocks toward his farm
  const pv = decideVisit(k0, 'craft', T, 0, F6())!
  expect(pv).toMatchObject({ act: 'path', p: { cells: [520, 528, 536] } })
  const pplan = visitPlan(pv, placeOf(PL6(), 'craft', {}))
  expect(pplan.hand.some((h) => h[1] === 'shovel-diamond')).toBe(true)
  expect(pplan.ms).toBeLessThanOrEqual(STAY.craft)
  const k = run6(k0, pv)
  expect(k.path).toBe(3)
  // done once; never where a shovel makes no path (sand, snow)
  expect(decideVisit(k, 'craft', T, 0, F6())).toBe(null)
  expect(decideVisit(k0, 'craft', T, 0, F6(SKY_DAY, { top: 'sand' }))).toBe(null)
  const pen = decideVisit(k, 'pen', T, 0, F6())!
  expect(pen).toMatchObject({ act: 'fence', p: { cells: [...SIX.fence].reverse() } })
  const fplan = visitPlan(pen, placeOf(PL6(), 'pen', {}))
  expect(fplan.ms).toBeLessThanOrEqual(STAY.pen)
  expect(fplan.wolf![0]).toBeLessThan(fplan.ops[0]![0])
  const f2 = run6(k, pen)
  expect([f2.fence, count(f2, 'fence')]).toEqual([11, 1])
  expect(postsOf(f2, SIX.fence)).toEqual(SIX.fence)
  expect(decideVisit(f2, 'pen', T + 60_000, 1, F6())!.act).not.toBe('fence')
  // (no fences in hand: none placed)
  expect(applyOp(k, { fence: 3 }, pen, T, F6()).fence).toBe(3)
  expect(applyOp({ ...k, items: { ...k.items, fence: 0 } }, { fence: 3 }, pen, T, F6()).fence).toBe(0)
  // card 36: a hay bale from nine wheat, then a campfire for it (his house's is placed), then at his composter the signal fire
  const s0 = { ...f2, items: { ...f2.items, wheat: 9, coal: 1 } }
  const hv = decideVisit(s0, 'craft', T, 0, F6())!
  expect(hv).toMatchObject({ act: 'craft', p: { make: 'hayBale' } })
  const s1 = run6(s0, hv)
  expect([count(s1, 'hayBale'), count(s1, 'wheat')]).toEqual([1, 0])
  const cv = decideVisit(s1, 'craft', T, 0, F6())!
  expect(cv).toMatchObject({ act: 'craft', p: { make: 'campfire' } })
  const s2 = run6(s1, cv)
  const sv = decideVisit(s2, 'compost', T, 0, F6())!
  expect(sv.act).toBe('signal')
  expect(visitPlan(sv, placeOf(PL6(), 'compost', {})).ms).toBeLessThanOrEqual(STAY.compost)
  const s3 = run6(s2, sv)
  expect([s3.signal !== null, count(s3, 'hayBale'), count(s3, 'campfire')]).toEqual([true, 0, 0])
  // card 37: where only a one-block painting fits on his house's wall (not the bottom row: his things stand before it; not a
  // window; not his torch's block): the game then picks one of its one-block paintings
  const spot = paintingSpot(SIX.wall.cells, [wallTorchSpot(SIX.wall.cells)!])!
  expect(spot).toEqual([5, 4])
  expect(paintingSpot(wallOf(ROWS6, 14), [])).toEqual([5, 3])
  expect(paintingSpot(wallOf(ROWS6, 5), [])).toBe(null)
  const w0 = { ...s3, items: { ...s3.items, whiteWool: 1 } }
  const wv = decideVisit(w0, 'craft', T, 0, F6())!
  expect(wv).toMatchObject({ act: 'painting', p: { at: [5, 4], wool: 'whiteWool' } })
  expect(PAINTINGS).toContain((wv.p as { v: string }).v)
  const w1 = run6(w0, wv)
  expect([w1.painting, count(w1, 'whiteWool'), count(w1, 'painting')]).toEqual([[(wv.p as { v: string }).v, 5, 4], 0, 0])
  // no wool: four string make white wool in his 2x2 first
  expect(decideVisit({ ...s3, items: { ...s3.items, string: 4 } }, 'craft', T, 0, F6())).toMatchObject({ act: 'craft', p: { make: 'whiteWool' } })
  // card 42: an iron ingot into nine nuggets, eight round a torch: his lantern; on a fence post right of his mine (the first
  // post of his animals' fence stands there: no new post)
  const l0 = { ...w1, items: { ...w1.items, ironIngot: 1, torch: 4 }, torches: 7 }
  const lv = decideVisit(l0, 'craft', T, 0, F6())!
  expect(lv).toMatchObject({ act: 'craft', p: { make: 'lantern', pre: 'ironNugget' } })
  const l1 = run6(l0, lv)
  expect([count(l1, 'lantern'), count(l1, 'ironIngot'), count(l1, 'ironNugget'), count(l1, 'torch')]).toEqual([1, 0, 1, 3])
  const mv = decideVisit(l1, 'mine', T, 0, F6())!
  expect(mv).toMatchObject({ act: 'lamp', p: { post: false } })
  const l2 = run6(l1, mv)
  expect([l2.lamp !== null, count(l2, 'lantern')]).toEqual([true, 0])
  // with no animals' fence there yet: he places a post first, a fence from his hand
  const np = decideVisit({ ...l1, fence: 0, items: { ...l1.items, fence: 1 } }, 'mine', T, 0, F6())!
  expect(np).toMatchObject({ act: 'lamp', p: { post: true } })
  const n2 = run6({ ...l1, fence: 0, items: { ...l1.items, fence: 1 } }, np)
  expect([n2.post, count(n2, 'fence'), n2.lamp !== null]).toEqual([true, 0, true])
  // read back from the store as kept; a painting he cannot hang (a big one) is dropped
  const back = invFrom(JSON.parse(JSON.stringify({ ...n2, painting: ['kebab', 5, 4] })))
  expect([back.path, back.fence, back.painting, back.post, back.lamp]).toEqual([3, 0, ['kebab', 5, 4], true, n2.lamp])
  expect(invFrom({ painting: ['pointer', 1, 2] }).painting).toBe(null)
  expect([invFrom({}).path, invFrom({}).torches, invFrom({}).signal]).toEqual([0, 0, null])
})
test('cards 38, 39, 41, 43 and his sky: torches by his house, his farm and his trench as it gets dark; his jack o\'lantern (his pumpkin carved with shears, 4 seeds, a torch); his spyglass; his iron sword; at night a zombie at his animals: 4 hits of 6 for its 20 health, a full hit every 0.625 s, red at each, its rotten flesh his; the night his sky shows', () => {
  // the session's sky: its last 20% the moon, 60% to 80% the late sun (dusk); a fixed night sky holds
  const view = (resetIn: number) => ({ five: { left: 20, resetMs: T + resetIn, resetLabel: 'x' } })
  const sp = skySpans(view(0.5 * H1), {}, T)
  expect(sp.night.some(([a, b]) => a <= T && T < b)).toBe(true)
  expect(sp.dusk.some(([a, b]) => a <= T - 1.2 * H1 && T - 1.2 * H1 < b)).toBe(true)
  expect(sp.night.some(([a, b]) => a <= T - 1.2 * H1 && T - 1.2 * H1 < b)).toBe(false)
  expect(skySpans(view(4 * H1), {}, T).night.some(([a, b]) => a <= T && T < b)).toBe(false)
  expect(skySpans(view(4 * H1), { tick: 18000 }, T).night.some(([a, b]) => a <= T && T < b)).toBe(true)
  expect([nightAt(PL6(SKY_NIGHT), T), duskAt(PL6(SKY_DUSK), T), nightAt(PL6(), T)]).toEqual([true, true, false])
  // card 38: as it gets dark, a torch on his house's wall (his corner), by his farm (his composter), by his trench (his mine)
  const t0 = { ...base6(), path: 3, fence: 11, signal: T, painting: ['kebab', 5, 4] as [string, number, number], lamp: T, items: { ...base6().items, torch: 4 } }
  const hv = decideVisit(t0, 'craft', T, 0, F6(SKY_DUSK))!
  expect(hv).toMatchObject({ act: 'torch', p: { at: 'house', cell: [5, 2] } })
  expect(decideVisit(t0, 'craft', T, 0, F6())?.act).not.toBe('torch')
  let c = run6(t0, hv, F6(SKY_DUSK))
  expect([c.torches, count(c, 'torch')]).toEqual([1, 3])
  const cv = decideVisit(c, 'compost', T, 0, F6(SKY_DUSK))!
  expect(cv).toMatchObject({ act: 'torch', p: { at: 'farm' } })
  c = run6(c, cv, F6(SKY_DUSK))
  const mv = decideVisit(c, 'mine', T, 0, F6(SKY_NIGHT))!
  expect(mv).toMatchObject({ act: 'torch', p: { at: 'trench' } })
  expect(visitPlan(mv, placeOf(PL6(), 'mine', {})).ms).toBeLessThanOrEqual(STAY.mine)
  c = run6(c, mv, F6(SKY_NIGHT))
  expect([c.torches, count(c, 'torch')]).toEqual([7, 1])
  // (none in hand: none placed; more made at his table while his torches want more than he has)
  expect(applyOp({ ...t0, items: { ...t0.items, torch: 0 } }, { torch: 'farm' }, cv, T, F6()).torches).toBe(0)
  // card 39: his pumpkin (his patch's), his shears, his axe, a torch: carved, broken, the jack o'lantern by his house's corner
  const j0 = { ...c, items: { ...c.items, pumpkin: 1, shears: 1, torch: 2 } }
  const jv = decideVisit(j0, 'craft', T, 0, F6())!
  expect(jv).toMatchObject({ act: 'jack', p: { axe: 'axe-diamond' } })
  const jplan = visitPlan(jv, placeOf(PL6(), 'craft', {}))
  expect(jplan.ms).toBeLessThanOrEqual(STAY.craft)
  expect(jplan.hand.map((h) => h[1])).toEqual(['pumpkin', 'shears', 'axe-diamond', null, 'jackOLantern', null])
  const j1 = run6(j0, jv)
  expect([j1.jack !== null, count(j1, 'pumpkin'), count(j1, 'torch'), count(j1, 'pumpkinSeeds')]).toEqual([true, 0, 1, 4])
  expect(applyOp({ ...j0, items: { ...j0.items, shears: 0 } }, { jack: true }, jv, T, F6()).jack).toBe(null)
  // card 41: his spyglass from two copper ingots and an amethyst shard he holds
  expect(decideVisit({ ...j1, items: { ...j1.items, copperIngot: 2, amethystShard: 1 } }, 'craft', T, 0, F6())).toMatchObject({ act: 'craft', p: { make: 'spyglass' } })
  // card 43: his iron sword from two ingots and a stick (after his first bucket and his shears)
  const s0 = { ...j1, items: { ...j1.items, ironIngot: 2, bucket: 1, shears: 1 } }
  const swv = decideVisit(s0, 'craft', T, 0, F6())!
  expect(swv).toMatchObject({ act: 'craft', p: { make: 'ironSword' } })
  const s1 = run6(s0, swv)
  expect([count(s1, 'ironSword'), count(s1, 'ironIngot')]).toEqual([1, 0])
  // at night at his animals, now and then a zombie (one of his visits in two): never in the day, never without his sword
  const zs = Array.from({ length: 40 }, (_, i) => decideVisit(s1, 'pen', T + i * 600_000, i, F6({ night: [[T - H1, T + 30 * H1]], dusk: [] }))!).filter((v) => v.act === 'zombie')
  expect(zs.length).toBeGreaterThan(8)
  expect(zs.length).toBeLessThan(32)
  for (let i = 0; i < 20; i++) expect(decideVisit(s1, 'pen', T + i * 600_000, i, F6())!.act).not.toBe('zombie')
  for (let i = 0; i < 20; i++) expect(decideVisit({ ...s1, items: { ...s1.items, ironSword: 0 } }, 'pen', T + i * 600_000, i, F6(SKY_NIGHT))!.act).not.toBe('zombie')
  const zv = zs[0]!
  expect([0, 1, 2]).toContain((zv.p as { flesh: number }).flesh)
  const zp = visitPlan({ ...zv, p: { flesh: 2 } }, placeOf(PL6(), 'pen', {}))
  expect(zp.ms).toBeLessThanOrEqual(STAY.pen)
  // four hits of 6 for its 20 health, at least the sword's 0.625 s apart; within his reach (3 blocks) at each
  expect(Math.ceil(ZOMBIE_HP / SWORD_HIT)).toBe(4)
  const hits = ['h0', 'h1', 'h2', 'h3'].map((id) => zp.tl.at(id).t0)
  for (let i = 1; i < 4; i++) expect(hits[i]! - hits[i - 1]!).toBeGreaterThanOrEqual(SWORD_MS)
  const zt = zp.mobs![0]!.tl
  for (const h of hits) expect(Math.abs(zt.pos(h + 50).x - zp.tl.pos(h).x)).toBeLessThanOrEqual(3 * 8)
  // red at each hit for 10 ticks, the last through its death; it tips over, then is gone; his wolf sits throughout
  const z = zp.mobs![0]!
  expect(z.kind).toBe('zombie')
  expect(z.red!.length).toBe(4)
  for (let i = 0; i < 3; i++) expect(Math.round(z.red![i]![1] - z.red![i]![0])).toBe(500)
  expect(Math.round(z.die![1] - z.die![0])).toBe(1000)
  expect(zp.wolf![0]).toBeLessThan(hits[0]!)
  expect(zp.wolf![1]).toBeGreaterThan(z.die![1])
  // its rotten flesh his as he picks it up
  const z1 = run6(s1, { ...zv, p: { flesh: 2 } }, F6(SKY_NIGHT))
  expect(count(z1, 'rottenFlesh')).toBe(2)
  // a desert's monster would mostly be a husk: none drawn there
  for (let i = 0; i < 20; i++) expect(decideVisit(s1, 'pen', T + i * 600_000, i, F6(SKY_NIGHT, { biome: 'desert' }))!.act).not.toBe('zombie')
  // card 40: the band is drawn again as he goes to bed (2 minutes after the turn, at night)
  expect(nextWorldChange(s1, {}, { ...PL6(SKY_NIGHT), stroll: false, bedAt: T + 30_000 }, T, 3_600_000, null, 'p')).toBeLessThanOrEqual(T + 30_000)
  // read back from the store as kept
  expect([invFrom(JSON.parse(JSON.stringify(c))).torches, invFrom(JSON.parse(JSON.stringify(j1))).jack]).toEqual([7, j1.jack])
})

// ---------- card 43's rare drop and experience, card 31's thrown eggs, the bare tree spot ----------
test('leftovers, card 43: a zombie\'s rare drop (1 in 40: an iron ingot, a carrot or a potato) and its 5 experience in the game\'s three orbs, flying to him and taken one every 2 ticks; all of it out at its death; his points counted by the game\'s rule, never on the HUD\'s bar', () => {
  // the game's split of experience into orbs, each orb's picture, and the level rule
  expect(orbsOf(ZOMBIE_XP)).toEqual([3, 1, 1])
  expect(orbsOf(5).map(orbIcon)).toEqual([1, 0, 0])
  expect([orbIcon(2), orbIcon(7), orbIcon(17), orbIcon(2477)]).toEqual([0, 2, 3, 10])
  expect([xpToNext(0), xpToNext(14), xpToNext(15), xpToNext(29), xpToNext(30)]).toEqual([7, 35, 37, 107, 112])
  expect(xpLevel(5)).toEqual({ level: 0, progress: 5 / 7 })
  expect(xpLevel(7 + 9)).toEqual({ level: 2, progress: 0 })
  expect(xpLevel(352).level).toBe(16)
  expect(xpLevel(1395).level).toBe(30)
  // at night at his animals a zombie now and then; its rare drop 1 in 40 of them, one of the three
  const s1 = { ...base6(), items: { ...base6().items, ironSword: 1 } }
  const zs = Array.from({ length: 3000 }, (_, i) => decideVisit(s1, 'pen', T + i * 600_000, i, F6({ night: [[T - H1, T + 3000 * H1]], dusk: [] }))!).filter((v) => v.act === 'zombie')
  const rares = zs.map((v) => (v.p as { rare?: string }).rare).filter(Boolean) as string[]
  expect(rares.length / zs.length).toBeGreaterThan(RARE_CHANCE * 0.4)
  expect(rares.length / zs.length).toBeLessThan(RARE_CHANCE * 1.8)
  for (const id of rares) expect(ZOMBIE_RARE).toContain(id)
  // the fight with a rare drop: the flesh and the ingot pop out at the fourth hit (its death), where it was hit
  const zv = { ...zs[0]!, p: { flesh: 2, rare: 'ironIngot' } }
  const zp = visitPlan(zv, placeOf(PL6(SKY_NIGHT), 'pen', {}))
  expect(zp.ms).toBeLessThanOrEqual(STAY.pen)
  const kill = zp.tl.at('h3').t0 + 50
  const drops = zp.things.filter((q) => q.draw.k === 'item' && q.draw.drop).map((q) => [q.draw.n, (q.draw.drop as { t0: number }).t0])
  expect(drops).toEqual([['rottenFlesh', kill], ['ironIngot', kill + 50]])
  // its three orbs: from its feet at its death, each its picture, each his once it touches him (a block's reach each way),
  // one taken every 2 ticks at least, then drawn into his middle over 3 ticks, all within a second
  const orbs = zp.things.filter((q) => q.draw.k === 'orb')
  expect(orbs.map((q) => q.draw.icon)).toEqual([1, 0, 0])
  const paths = orbs.map((q) => q.draw.pts as [number, number, number][])
  for (const p of paths) expect(p[0]![0]).toBe(kill)
  const ends = orbs.map((q) => q.draw.end as number).sort((a, b) => a - b)
  for (let i = 1; i < ends.length; i++) expect(ends[i]! - ends[i - 1]!).toBeGreaterThanOrEqual(2 * 50)
  expect(ends[2]! - kill).toBeLessThan(1000)
  for (const [i, p] of paths.entries()) {
    const last = p[p.length - 1]!, me = zp.tl.pos(last[0])
    expect(Math.abs(last[1] - me.x)).toBeLessThan(0.6)
    expect(Math.abs(last[2] - -0.81 * 8)).toBeLessThan(0.05)
    expect(orbs[i]!.fn(kill - 10).o).toBe(0)
    expect(orbs[i]!.fn(kill + 1).o).toBe(1)
    expect(orbs[i]!.fn(last[0] + 60).o).toBe(0)
  }
  // all his: the flesh, the ingot, his 5 points as the last orb is taken; kept, read back
  const xpAt = zp.ops.find(([, op]) => op.xp)!
  expect(xpAt[0]).toBe(Math.max(...ends) - 3 * 50)
  const z1 = run6(s1, zv, F6(SKY_NIGHT))
  expect([count(z1, 'rottenFlesh'), count(z1, 'ironIngot') - count(s1, 'ironIngot'), z1.xp]).toEqual([2, 1, 5])
  expect(xpLevel(z1.xp)).toEqual({ level: 0, progress: 5 / 7 })
  expect(invFrom(JSON.parse(JSON.stringify(z1))).xp).toBe(5)
  expect(invFrom({}).xp).toBe(0)
  // a carrot and a potato are his food (the game's 3 and 3.6, 1 and 0.6)
  for (const id of ['carrot', 'potato']) expect(isItem(id)).toBe(true)
  expect(fedBy({ h: 10, s: 0 }, 'carrot')).toEqual({ h: 13, s: 3.6 })
  // his points never reach the HUD's experience bar: it shows Claude's context and its level the compactions
  const o = { ...lookOptions(defaultsFrom(), { width: 742, now: NOW, mode: 'dark' as const, moments: {}, idPrefix: 'hb-' }) }
  const w = (inv: Inv) => ({ ...STATES.normal.view, world: { ...STATES.normal.view.world, inv: { ...inv, items: inv.items } } })
  expect(hudSvg(w({ ...s1, xp: 0 }) as never, o).source).toBe(hudSvg(w({ ...s1, xp: 1395 }) as never, o).source)
})

test('leftovers, card 31: a spare egg thrown at his animals\' ground breaks where it lands; 1 in 8 a chick hatches there (1 in 32 of those four), facing the way it flew, and grows up into a chicken that lays in 20 minutes; one egg kept for a cake; he stops at 3 chickens; nothing from the air', () => {
  const PLC = { ...PL5, spots: { ...PL5.spots, chicks: CHICK_SPOTS.map((b) => 1352 + b * 8) } }
  const FC = { ...F5, places: PLC }
  const runC = (inv: Inv, v: ReturnType<typeof decideVisit>): Inv => { let cur = inv; for (const [at, op] of visitPlan(v!, placeOf(PLC, v!.stop, {})).ops) cur = applyOp(cur, op, v!, v!.t0 + at, FC); return cur }
  const k = { ...withKit(INV0, 'diamond'), table: true, chest: {}, compost: 0, furnace: true, wet: { at: T - 600_000, cover: 'slab' } }
  // with nothing else to do there and eggs to spare: he throws one at the free ground right of his chickens
  const e3 = withItem(k, 'egg', 3)
  const ev = decideVisit(e3, 'pen', T, 0, FC)!
  expect(ev).toMatchObject({ act: 'egg', p: { spots: PLC.spots.chicks, lh: 5, left: 2 } })
  // one kept for the cake while it is still to be made (his world has a cow for its milk); none kept once it is
  expect(decideVisit(withItem(k, 'egg', 1), 'pen', T, 0, FC)!.act).toBe('wait')
  expect(decideVisit({ ...withItem(k, 'egg', 1), cake: 7 }, 'pen', T, 0, FC)!.act).toBe('egg')
  // no chick spots (the band, a world with no chickens): never
  expect(decideVisit(e3, 'pen', T, 0, F5)!.act).toBe('wait')
  // the game's odds: a chick 1 time in 8, four 1 in 256 of all eggs
  const all = Array.from({ length: 4000 }, (_, i) => decideVisit(e3, 'pen', T + i * 600_000, i, FC)!.p as { chicks: number })
  const hatched = all.filter((p) => p.chicks > 0).length / all.length
  expect(hatched).toBeGreaterThan(CHICK_ODDS * 0.7)
  expect(hatched).toBeLessThan(CHICK_ODDS * 1.3)
  expect(all.every((p) => [0, 1, 4].includes(p.chicks))).toBe(true)
  // the throw: the egg in his hand, one swing, his head toward where it lands; it flies the game's 1.5 blocks a tick and
  // falls on the first chick spot within a few ticks; it breaks there
  const fl = eggFlight(1392 + 2, PLC.spots.chicks[0]!)
  expect(Math.abs(fl.pts[fl.pts.length - 1]![1] - PLC.spots.chicks[0]!)).toBeLessThan(0.05)
  expect(fl.pts[fl.pts.length - 1]![2]).toBe(-0)
  expect(fl.pts.length).toBeLessThanOrEqual(7)
  expect(fl.pitch).toBeGreaterThan(0)
  const cv = { ...ev, p: { ...ev.p, chicks: 1 } }
  const cp = visitPlan(cv, placeOf(PLC, 'pen', {}))
  expect(cp.ms).toBeLessThanOrEqual(STAY.pen)
  expect(cp.hand.map((h) => h[1])).toContain('egg')
  const tt = cp.tl.at('throw').t0 + 50, tb = cp.ops.find(([, op]) => op.hatch)![0]
  expect(cp.ops.find(([, op]) => op.egg)![0]).toBe(tt)
  expect(tb - tt).toBeGreaterThan(100)
  expect(tb - tt).toBeLessThan(350)
  expect(cp.things.some((q) => q.draw.k === 'shards' && q.draw.t0 === tb)).toBe(true)
  // the chick: there from the moment the egg broke, on the spot where it landed, facing the way it flew
  expect(cp.mobs!.map((m) => [m.h, m.kind, m.tl.start.x, m.tl.start.face])).toEqual([[5, 'chick', PLC.spots.chicks[0], 1]])
  expect(cp.wolf![0]).toBeLessThan(tt)
  // his: an egg less, a chick in his herd (when it hatched); four at once on four spots; none the 7 times in 8
  const c1 = runC(e3, cv)
  expect([count(c1, 'egg'), c1.herd!.c]).toEqual([2, [T + tb]])
  const c4 = runC(e3, { ...ev, p: { ...ev.p, chicks: 4 } })
  expect(c4.herd!.c!.length).toBe(4)
  const c0 = runC(e3, { ...ev, p: { ...ev.p, chicks: 0 } })
  expect([count(c0, 'egg'), c0.herd]).toEqual([2, null])
  // three chickens with his chick: he throws no more; a lamb born now goes before his chicks in his herd
  expect(decideVisit(c1, 'pen', T + 60_000, 1, FC)!.act).toBe('wait')
  const breed = decideVisit({ ...withItem(c1, 'wheat', 2) }, 'pen', T + 60_000, 1, FC)!
  expect(breed).toMatchObject({ act: 'breed', p: { lh: 5 } })
  // a chick grows up in 20 minutes and lays from then: its eggs are his as his stroll passes them
  const walk = { x0: PLC.home, x1: PLC.home, t0: T - 600_000, W: PLC.W }
  const l = { walk, strollFrom: T - 300_000 }, g = { z: null, blocks: {}, tier: 'diamond' }
  const grown = { ...c1, herd: { ...c1.herd!, c: [T - GROW_MS - 3_600_000] } }, young = { ...c1, herd: { ...c1.herd!, c: [T + 1_800_000] } }
  expect(layersOf(grown, PLC.spots.herd, PLC.spots.lamb, PLC.spots.chicks).map((c) => c.j)).toEqual([0, 1, 2])
  const nGrown = eggsPicked(l, PLC, T, T + 3_600_000, g, 'p', grown), nNone = eggsPicked(l, PLC, T, T + 3_600_000, g, 'p', c0)
  expect(nGrown).toBeGreaterThan(nNone)
  expect(eggsPicked(l, PLC, T, T + 3_600_000, g, 'p', young)).toBeLessThan(nGrown)
  expect(eggsPicked(l, PLC, T, T + 3_600_000, g, 'p')).toBe(nNone)
  // the picture is drawn again as it grows up
  const at0 = T + 1_800_000 + GROW_MS - 5_000, eggsNext = nextWorldChange(c0, {}, { ...PLC, stroll: false }, at0, 60_000, null, 'p')
  expect(nextWorldChange(young, {}, { ...PLC, stroll: false }, at0, 60_000, null, 'p')).toBe(Math.min(eggsNext ?? Infinity, T + 1_800_000 + GROW_MS))
  // kept, read back (four at most: the spots)
  expect(invFrom(JSON.parse(JSON.stringify(c4))).herd!.c).toEqual(c4.herd!.c)
  expect(invFrom({ herd: { s: [], bred: null, c: [1, 2, 3, 4, 5, 'x'] } }).herd!.c).toEqual([1, 2, 3, 4])
})

test('leftovers, the bare tree spot: his tree felled, no sapling dropped and none held, he fells the nearest far tree on his home side (the game\'s way to a sapling: its leaves drop one 1 time in 20 each) and takes what it gives home; the next far tree the time after; his own sapling first; nothing from the air', () => {
  const FAR = [352, 264, 152]
  const PLF = { ...PL3, spots: { ...PL3.spots, far: FAR } }
  const FF = { ...F3, places: PLF }
  const bare = { ...withKit(INV0, 'diamond'), tree: T - 3_600_000, planted: null, table: true }
  const fv = decideVisit(bare, 'chop', T, 0, FF)!
  expect(fv).toMatchObject({ act: 'farfell', p: { x: 352, i: 0, kind: 'oak', axe: 'axe-diamond' } })
  expect((fv.p as { drops: unknown }).drops).toEqual(leafDrops('oak', 'p', T))
  // the next far tree after he felled the first; none left: he waits as before; a sapling he holds is planted first; no
  // axe, no felling; the band has no far ground: as before
  expect(decideVisit({ ...bare, far: 1 }, 'chop', T, 0, FF)!.p).toMatchObject({ x: 264, i: 1 })
  expect(decideVisit({ ...bare, far: 3 }, 'chop', T, 0, FF)!.act).toBe('wait')
  expect(decideVisit(withItem(bare, 'sapling', 1), 'chop', T, 0, FF)!.act).toBe('plant')
  expect(decideVisit(withItem(bare, 'axe-diamond', -1), 'chop', T, 0, FF)!.act).toBe('wait')
  expect(decideVisit(bare, 'chop', T, 0, F3)!.act).toBe('wait')
  // his visit: out to the far tree, its three logs bottom to top (the far ground's tree: farTreeCells), its leaves decay,
  // he picks up what fell and walks home to his stand, within his stay
  const v = { ...fv, p: { ...fv.p, drops: [['sapling', 1], ['stick', 2]] } }
  const fp = visitPlan(v, placeOf(PLF, 'chop', {}))
  expect(fp.ms).toBeLessThanOrEqual(STAY.chop)
  const stand = 352 + 8 + 8 + 2
  expect(Math.abs(fp.tl.pos(fp.tl.at('l1').t0).x - stand)).toBeLessThan(0.05)
  expect(Math.abs(fp.tl.pos(fp.ms).x - PLF.tree)).toBeLessThan(0.05)
  expect(['l1', 'l2', 'l3'].map((id) => fp.tl.at(id).t0)).toEqual([...['l1', 'l2', 'l3'].map((id) => fp.tl.at(id).t0)].sort((a, b) => a - b))
  const logs = fp.things.filter((q) => q.draw.k === 'tile' && q.draw.n === 'log').map((q) => q.fn(0))
  expect(logs.map((q) => [q.x, q.y])).toEqual([[360, -8], [360, -16], [360, -24]])
  expect(fp.things.filter((q) => q.draw.k === 'tile' && q.draw.n === 'leaves').length).toBe(farTreeCells('oak').V.length)
  // its changes: that far tree gone once its last log is broken, the logs and the drops his at the end
  const fo = fp.ops.map(([, op]) => op)
  expect(fo[0]).toEqual({ far: true })
  const f1 = (() => { let cur: Inv = bare; for (const [at, op] of fp.ops) cur = applyOp(cur, op, v, v.t0 + at, FF); return cur })()
  expect([f1.far, count(f1, 'log'), count(f1, 'sapling'), count(f1, 'stick'), f1.tree, f1.planted]).toEqual([1, 3, 1, 2, bare.tree, null])
  // the next visit plants it
  expect(decideVisit(f1, 'chop', T + 120_000, 1, FF)!.act).toBe('plant')
  // the far ground's tree for each kind: three logs, the stand-in's crown
  expect(farTreeCells('oak').V).toEqual([[-1, 4], [0, 4], [1, 4], [-1, 5], [0, 5], [1, 5], [0, 6]])
  expect(farTreeCells('spruce').V.length).toBe(7)
  expect(farTreeCells('cherry').V.filter(([, r]) => r === 4).map(([c]) => c)).toEqual([-1.5, -0.5, 0.5, 1.5])
  // kept, read back
  expect(invFrom(JSON.parse(JSON.stringify(f1))).far).toBe(1)
  expect(invFrom({}).far).toBe(0)
})
