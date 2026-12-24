// claude plugin test desktop: three things seen in the app. (1) The death screen read "21:4016":
// the hotbar's arrow count sat right after the yellow respawn time; the HUD stays under the veil, as the game keeps it,
// but no HUD figure comes within DEATH_GAP of a death screen line. (2) His birch world's house stayed at 0 of
// 22, waiting for oak; the design's planks, log and door are now of his tree's wood, in the build and in the drawing.
// (3) the window world showed only the top of Steve in his mine's tunnel; the window now shows the deepest floor he
// stands on, whole. No game picture is read or held here.
import { expect, mock, test } from 'claude-code/testing'
import type { EngineInterface } from 'claude-code'

import * as K from '../hooks/look/kit.js'
import { DEATH_GAP, GLIDE_MIN, GLIDE_MS, hudSvg, nextGlide, shortTicks, skyMotion, skyRedrawDue, SKY_REDRAW_MS, skyTick, tickName, windowSvg } from '../hooks/look/hud.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { demoOpts, demoView } from '../hooks/demo.ts'
import { lookOptions, defaultsFrom, skyOpts } from '../hooks/options.ts'
import { count, houseDrops, houseItemOf, INV0, nextHouseBlock, resetInvCache, whyNot, withItem } from '../hooks/inventory.ts'
import { COTTAGE, HOUSE_BLOCKS, houseOrder, resetHouseCache, resetWorlds } from '../hooks/house.ts'
import { invPlan } from '../hooks/steve.ts'
import { houseTile, houseWood, isItem, itemName } from '../hooks/look/items.js'
import { WIN, windowLayout } from '../hooks/look/world.js'
import { DIG_DEEPEST, placeOf, visitPlan } from '../hooks/look/idle.js'
import { B, depthOf, NROW, withCell, zone0, ZONE } from '../hooks/look/ground.js'
import { windowBox } from '../hooks/sites/backdrop.ts'

void mock // (the kit's import line as the other files have it, so the slow runner gives these tests its time too)
const T0 = 1_800_000_000_000
const T = 5_000_000_000
const DAY = 86_400_000

// ---------- (1) the death screen and the HUD's figures ----------
const deathBand = (band: string, width: number, ground: string, o: Record<string, unknown> = {}) => {
  const dm = { name: 'death', t0: T0 }
  const dop = demoOpts(dm as never, T0) as { moments?: Record<string, number> }
  const facts = { width, now: T0, mode: 'dark', moments: dop.moments || {}, idPrefix: 'hb-' }
  const opts = { ...lookOptions({ ...defaultsFrom(), band, backdrop: ground === 'clear' ? 'world' : 'off', motion: 'lively' } as never, facts as never), ground, ...o }
  return hudSvg(demoView(dm as never) as never, opts as never)
}
const touches = (b: number[], r: number[]) => b[0]! < r[0]! + r[2]! + DEATH_GAP && r[0]! - DEATH_GAP < b[0]! + b[2]! && b[1]! < r[1]! + r[3]! + 1 && r[1]! - 1 < b[1]! + b[3]!

/** Made-up 16 x 16 pictures (four colours) for the death demo's items, so its hotbar draws them and their counts. */
const ITEM_PACK = (() => {
  const sprites: Record<string, unknown> = {}
  let i = 1
  for (const n of ['pickaxe', 'shovel', 'axe', 'hoe'].flatMap((t) => ['diamond', 'onyx', 'netherite', 'stone'].map((r) => `${t}-${r}`)).concat(['fishingRod', 'bow', 'arrow', 'planks', 'dirt', 'cobble', 'spyglass', 'log'])) {
    const s = i++
    sprites['item.' + n] = { w: 16, h: 16, pal: ['#203040ff', '#405060ff', '#607080ff', '#a0b0c0ff'], rows: Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => '0123'[(x + y + s) % 4]).join('')) }
  }
  return { v: 2, source: { label: 'test' }, sprites }
})()

test('the death screen keeps the HUD under its veil, but no stack count, level or figure touches its lines ("21:4016" is gone)', () => {
  K.useTextures(ITEM_PACK as never)
  try { deathChecks() } finally { K.useTextures(null) }
})
function deathChecks() {
  for (const band of ['compact', 'full']) for (const width of [742, 772, 1200]) for (const ground of ['clear', 'world']) {
    const r = deathBand(band, width, ground)
    expect(r.death).toBeTruthy()
    const { rows, kept, left } = r.death!
    expect(rows.length).toBe(3) // You Died!, the time left, Respawn: 21:40
    expect(r.texts).toContain('21:40')
    for (const b of kept) for (const row of rows) expect(touches(b, row)).toBe(false)
    for (const b of left) expect(rows.some((row) => touches(b, row))).toBe(true)
    expect(r.source.length).toBeLessThan(99_000)
    if (band === 'compact') {
      // the arrows' 16 sat right after the yellow 21:40 on the respawn line: it is left out (and not in the texts); the
      // arrows' picture stays under the veil
      expect(left.length).toBe(1)
      expect(left[0]![1]).toBe(rows[2]![1])
      expect(r.texts).not.toContain('16')
    } else {
      // Full has room: its lines sit over the hotbar's counts, which stay
      expect(left.length).toBe(0)
      expect(r.texts).toContain('16')
    }
  }
  // the death screen off: nothing is left out, and the picture holds no death boxes
  const off = deathBand('compact', 742, 'clear', { show: { deathScreen: false } })
  expect(off.death).toBeUndefined()
  expect(off.texts).toContain('16')
  // a band with no death screen draws every figure as before
  const normal = hudSvg(STATES.normal.view as never, { scale: 2, mode: 'dark', ground: 'world', motion: 'lively', now: NOW, idPrefix: 'hb-', width: 742 } as never)
  expect(normal.death).toBeUndefined()
  expect(normal.source).not.toMatch(/[\u0004\u0005\u0006\u0007]/)
}

// ---------- (2) the house of his own tree's wood ----------
/** A store in memory, a clock, a session's id and folder (as test/house.test.tsx). */
function memStore(session = 's1', folder = 'C:/work') {
  const data = new Map<string, unknown>()
  const $ = {
    store: {
      get: async (k: string) => data.get(k),
      set: async (k: string, v: unknown) => { data.set(k, JSON.parse(JSON.stringify(v ?? null))) },
      delete: async (k: string) => { data.delete(k) },
      keys: async () => [...data.keys()],
    },
    clock: { now: async () => T },
    session: { id: async () => session, cwd: async () => folder },
    ui: { invalidate: () => undefined },
  } as unknown as EngineInterface
  return { $, data }
}
const reload = () => { resetInvCache(); resetHouseCache(); resetWorlds() }
const W = { wood: 'oak', top: 'grassSide', biome: 'plains', places: { W: 400, plot: 120, sign: null, home: 60, lookout: 300, xMin: 6, xMax: 390, pond: 320, farm: 90, range: 220, tree: 40 } }

test('in a birch world the edits build the Cottage with birch: its planks, logs and door of his tree\'s wood, from what he holds', async () => {
  // the design's wood is his tree's; a block named by another wood takes his own (his world gives no other)
  expect(['p', 'l', 'd', 's', 'b', 'h', 'c', 'g', 't'].map((k) => houseItemOf(k, 'birch'))).toEqual(['planksBirch', 'logBirch', 'doorBirch', 'planksBirch', 'planksBirch', 'planksBirch', 'cobble', 'glass', 'stoneBricks'])
  expect(['p', 'l', 'd', 'b'].map((k) => houseItemOf(k, 'spruce'))).toEqual(['planksSpruce', 'logSpruce', 'doorSpruce', 'planksSpruce'])
  expect(['p', 'l', 'd', 's'].map((k) => houseItemOf(k, 'oak'))).toEqual(['planks', 'log', 'door', 'planks'])
  // no tree of a wood (none, cactus): the names stand, and the block waits as before
  expect(['p', 'l', 'd'].map((k) => houseItemOf(k, null))).toEqual(['planks', 'log', 'door'])
  expect(houseItemOf('l', 'cactus')).toBe('log')
  expect([houseTile('doorBottom', 'birch'), houseTile('doorTop', 'birch'), houseTile('log', 'spruce'), houseTile('planksCherry', 'birch'), houseTile('doorTop', 'oak'), houseTile('cobble', 'birch')]).toEqual(['doorBirchBottom', 'doorBirchTop', 'logSpruce', 'planksBirch', 'doorTop', 'cobble'])
  expect(houseWood('boat', 'birch')).toBe('boat')
  expect(['doorBirch', 'doorSpruce', 'doorCherry', 'doorAcacia'].map((id) => [isItem(id), itemName(id)])).toEqual([[true, 'Birch Door'], [true, 'Spruce Door'], [true, 'Cherry Door'], [true, 'Acacia Door']])
  // the session's next block in a birch world: the Cottage's first, a birch log
  reload()
  const m = memStore()
  expect(await nextHouseBlock(m.$, { session: 's1', folder: 'C:/work' }, 'birch')).toEqual({ item: 'logBirch', tile: 'logBirch' })
  expect(await nextHouseBlock(m.$, { session: 's1', folder: 'C:/work' })).toEqual({ item: 'log', tile: 'log' })
  reload()
  // every edit places the next block, taken from his birch (logs, planks made from them, a birch door at his table);
  // the two glass blocks he has made already
  const birch = { ...W, wood: 'birch' }
  let inv = withItem(withItem(INV0, 'logBirch', 16), 'glass', 2)
  const placed: string[] = []
  for (const [, , k] of houseOrder([...COTTAGE])) {
    const p = invPlan(inv, 'toolStart', 'build', {}, T, birch as never, 'p', { item: houseItemOf(k, 'birch'), tile: houseTile(HOUSE_BLOCKS[k]!, 'birch') })
    expect(p.plan).toMatchObject({ toHouse: true, did: 'place' })
    placed.push(String(p.plan.block))
    inv = p.inv
  }
  expect(placed.length).toBe(22)
  expect([...new Set(placed)].sort()).toEqual(['doorBirchBottom', 'glass', 'logBirch', 'planksBirch'])
  expect(['planks', 'log', 'door', 'glass'].map((id) => count(inv, id))).toEqual([0, 0, 0, 0])
  expect(count(inv, 'logBirch')).toBeLessThan(16)
  // taken down, it gives his birch back (glass nothing)
  expect(houseDrops({ rows: [...COTTAGE], built: 22, free: 0 }, 'birch')).toEqual({ logBirch: 7, planksBirch: 12, doorBirch: 1 })
  // the oak a birch world cannot give still waits, with words that say why
  expect(whyNot('planks', { wood: 'birch' })).toBe('his tree is birch, not oak')
  expect(whyNot('planksBirch', { wood: 'birch', tree: false })).toBe('his birch tree is not in his world now')
})

test('the world draws the house of his tree\'s wood: birch planks and logs in a birch world, oak in an oak world', () => {
  const pal = ['#203040ff', '#405060ff', '#607080ff', '#a0b0c0ff']
  const sprites: Record<string, unknown> = {}
  let i = 1
  for (const n of ['planks', 'log', 'leaves', 'planksBirch', 'logBirch', 'leavesBirch', 'doorTop', 'doorBottom', 'glass']) {
    const s = i++
    sprites['tile.' + n] = { w: 16, h: 16, pal, rows: Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => '0123'[(x * s + y) % 4]).join('')) }
  }
  K.useTextures({ v: 2, source: { label: 'test' }, sprites } as never)
  try {
    const base = STATES.normal.view
    const pic = (tree: string, built: number) => windowSvg({ ...base, working: false, world: { ...base.world, seed: 'hb-0', folder: 'C:/work', house: { rows: [...COTTAGE], built }, inv: { items: {}, ate: null } } } as never, { scale: 2, mode: 'dark', ground: 'world', motion: 'lively', now: NOW, idPrefix: 'hbbd', moments: {}, world: { tree } } as never, { W: 1920, H: 539, col: 390 })!.source
    const ids = (s: string) => new Set([...s.matchAll(/id="([^"]*tile[.-](?:planks|log|door)[A-Za-z]*)[-"]/g)].map((q) => q[1]!.replace(/^hbbd-x-/, '')))
    const added = (tree: string) => { const a = ids(pic(tree, 0)); return [...ids(pic(tree, 22))].filter((x) => !a.has(x)).sort() }
    // (the door: the oak door's picture stands in until the pack is imported again with the birch door's)
    expect(added('birch')).toEqual(['tile.doorBottom', 'tile.doorTop', 'tile.logBirch', 'tile.planksBirch'])
    expect(added('oak')).toEqual(['tile.doorBottom', 'tile.doorTop', 'tile.log', 'tile.planks'])
  } finally {
    K.useTextures(null)
  }
})

// ---------- (3) Steve whole in the window world wherever he digs ----------
test('no dig puts Steve below the window world\'s bottom edge: his trench (3 deep) and his mine\'s tunnel (DIG_DEEPEST) stand whole in the picture', () => {
  expect(DIG_DEEPEST).toBe(4)
  expect(WIN.foot).toBe(DIG_DEEPEST * B + B / 2)
  // his trench: a column dug through its stone is 3 deep, the deepest the dig zone has
  let z = zone0()
  for (let c = 0; c < ZONE; c++) for (let r = 1; r < NROW; r++) z = withCell(z, c, r, 'air')
  const trench = Math.max(...Array.from({ length: ZONE }, (_, c) => depthOf(z, c)))
  expect(trench).toBe(NROW - 1)
  expect(trench).toBeLessThan(DIG_DEEPEST)
  // his mine: the first visit (the staircase) and the longest (the tunnel 11 columns on), his feet over the whole visit
  const box = windowBox({ columns: 107, rows: 54 }, 104), H = Math.floor(box.height / 2)
  const base = STATES.normal.view
  const v0 = { ...base, working: false, world: { ...base.world, seed: 'hb-0', folder: 'C:/work', inv: { items: {}, ate: null } } }
  const places = windowSvg(v0 as never, { scale: 2, mode: 'dark', ground: 'world', motion: 'lively', now: NOW, idPrefix: 'hbbd', moments: {} } as never, { W: Math.floor(box.width / 2), H, col: Math.round(box.column / 2) })!.places as never
  const L = windowLayout(Math.floor(box.width / 2), H, Math.round(box.column / 2))!
  expect(L.gy).toBe(H - WIN.foot)
  const first = { n: 0, n1: 1, cells: [[1, 0, 'top', 'dirt', 1], [2, 0, 'top', 'dirt', 1], [2, 1, 'under', 'dirt', 1], [3, 0, 'top', 'dirt', 1], [3, 1, 'under', 'dirt', 1], [3, 2, 'stone', 'cobble', 1], [4, 2, 'coalOre', 'coal', 1], [4, 3, 'ironOre', 'rawIron', 1]], cover: 'dirt', shovel: 'shovel-diamond', pick: 'pickaxe-diamond' }
  const longest = { n: 11, n1: 12, cells: [[1, 0, 'top', 'dirt', 1], [2, 0, 'top', 'dirt', 1], [3, 0, 'top', 'dirt', 1], [15, 2, 'goldOre', 'rawGold', 1], [15, 3, 'ironOre', 'rawIron', 1]], cover: 'dirt', shovel: 'shovel-diamond', pick: 'pickaxe-diamond' }
  let deepest = -Infinity
  for (const p of [first, longest]) {
    const plan = visitPlan({ t0: 0, stop: 'mine', act: 'mine', k: 1, p } as never, placeOf(places, 'mine', { gy: L.gy, tier: 'diamond', wood: 'oak' }) as never) as unknown as { ms: number; tl: { pos: (t: number) => { x: number; y: number } } }
    for (let t = 0; t <= plan.ms; t += 50) deepest = Math.max(deepest, plan.tl.pos(t).y)
  }
  // the tunnel's floor is the deepest he stands; his feet stay over the picture's bottom edge, his body (16 px) above them
  expect(deepest).toBe(L.gy + DIG_DEEPEST * B)
  expect(deepest).toBeLessThanOrEqual(H - B / 2)
  expect(L.gy + trench * B).toBeLessThan(deepest)
})

// ---------- (4) Session with no 5-hour window follows his clock, and the sky glides ----------
test('with no 5-hour window (Ultra) the Session sky follows his clock: night at 21:00, noon at 12:00; redraws 10 minutes apart share one sky; a big change glides over an hour', () => {
  const ultra = STATES.ultra.view as never, normal = STATES.normal.view as never
  const MID = new Date(2026, 11, 22).getTime() // his local midnight (this PC's)
  const at = (h: number) => MID + h * 3600_000
  const o = (t: number, skyTime = 'session') => skyOpts({ skyTime } as never, { now: t, localMinutes: (t - MID) / 60_000 })
  const tick = (v: never, t: number, x: Record<string, unknown> = {}) => skyTick(v, { ...o(t), ...x, now: t } as never)
  expect(o(at(21)).clockDay).toBe(MID)
  expect(tickName(tick(ultra, at(21)))).toBe('night')
  expect(tick(ultra, at(12))).toBe(6000)
  // no clock known: noon, as before
  expect(skyTick(ultra, { now: at(21) } as never)).toBe(6000)
  // a 5-hour window keeps the session's day; My clock follows the clock with one too
  expect(tick(normal, at(21))).toBe(skyTick(normal, { now: at(21) } as never))
  expect(skyTick(normal, { ...o(at(21), 'clock'), now: at(21) } as never)).toBe(15000)
  expect((lookOptions({ ...defaultsFrom(), skyTime: 'session' } as never, { width: 742, now: at(21), localMinutes: 21 * 60 } as never) as { clockDay?: number }).clockDay).toBe(MID)
  // a picture with a 5-hour window is the same with his clock known, character for character
  const pic = (v: never, t: number, x: Record<string, unknown> = {}) => hudSvg(v, { scale: 2, mode: 'dark', ground: 'world', motion: 'lively', now: t, idPrefix: 'hb-', width: 742, ...x } as never).source
  expect(pic(normal, at(21), o(at(21)))).toBe(pic(normal, at(21)))

  // two redraws 10 minutes apart (near sunset): one day's keyframes, the delay 600 s on, so the sky at any instant is
  // the same in both; each holds the frames round the instant of the other's start
  const t1 = at(18.3), t2 = t1 + SKY_REDRAW_MS
  const m1 = skyMotion(ultra, { ...o(t1), now: t1 } as never, t1)!, m2 = skyMotion(ultra, { ...o(t2), now: t2 } as never, t2)!
  expect([m1.startMs, m1.durS, m2.startMs, m2.durS]).toEqual([MID, 86400, MID, 86400])
  expect(m2.frames).toEqual(m1.frames)
  expect(Math.abs(m2.delayS - m1.delayS - 600)).toBeLessThan(1e-6)
  const p1 = pic(ultra, t1, o(t1)), p2 = pic(ultra, t2, o(t2)), pct = (t: number) => ((t - MID) / DAY) * 100
  const before = [...m1.frames].reverse().find((f) => f.pct <= pct(t2))!, after = m1.frames.find((f) => f.pct > pct(t2))!
  for (const fr of [before, after]) for (const p of [p1, p2]) expect(p).toContain(`${fr.pct}%{`)
  expect(p2).toContain(`animation-duration:86400s;animation-delay:-${m2.delayS.toFixed(2)}s`)
  // the 10-minute sky redraw keeps it going (with no clock, as before: nothing moves)
  expect(skyRedrawDue(ultra, { motion: 'lively', ...o(t2) }, t2, t1)).toBe(true)
  expect(skyRedrawDue(ultra, { motion: 'lively' }, t2, t1)).toBe(false)

  // the switch: the old rule's frozen noon showed (no record yet), his clock says 21:00: it glides there over an hour
  const t3 = at(21), o3 = o(t3)
  const g = nextGlide(null, null, ultra, o3 as never, t3)!
  expect(g).toEqual({ lag: -9000, at: t3 })
  const seq = Array.from({ length: 11 }, (_, k) => tick(ultra, t3 + k * (GLIDE_MS / 10), { ...o3, skyGlide: g }))
  expect(seq[0]).toBe(6000)
  expect(seq[10]).toBe(tick(ultra, t3 + GLIDE_MS))
  // each tenth of the glide: a tenth of the lag plus his clock's own advance (24,000 ticks a day), never more
  const perStep = Math.abs(g.lag) / 10 + ((GLIDE_MS / 10) * 24000) / 86_400_000 + 20
  for (let k = 1; k <= 10; k++) expect(Math.abs(shortTicks(seq[k]! - seq[k - 1]!))).toBeLessThanOrEqual(perStep)
  // the next picture, a reload mid-way (the store's record): the same glide goes on; a record with none starts none;
  // a small change (the clock's own minute) just happens
  expect(nextGlide({ view: ultra, opts: { ...o3, skyGlide: g } as never }, null, ultra, o(t3 + 120_000) as never, t3 + 120_000)).toEqual(g)
  expect(nextGlide(null, { glide: g }, ultra, o(t3 + 180_000) as never, t3 + 180_000)).toEqual(g)
  expect(nextGlide(null, { glide: null }, ultra, o3 as never, t3)).toBe(null)
  expect(nextGlide({ view: ultra, opts: o3 as never }, null, ultra, o(t3 + 60_000) as never, t3 + 60_000)).toBe(null)
  expect(GLIDE_MIN).toBeLessThanOrEqual(250)
  // its picture: a frame every 12 minutes over the hour's glide (an hour, not 10 minutes), under the size rule
  expect(GLIDE_MS).toBe(3600_000)
  const mg = skyMotion(ultra, { ...o3, skyGlide: g, now: t3 } as never, t3)!
  for (let k = 0; k <= 5; k++) expect(mg.frames.some((f) => Math.abs(MID + (f.pct / 100) * DAY - (t3 + k * (GLIDE_MS / 5))) < 1000)).toBe(true)
  expect(pic(ultra, t3, { ...o3, skyGlide: g }).length).toBeLessThan(99_000)
})
