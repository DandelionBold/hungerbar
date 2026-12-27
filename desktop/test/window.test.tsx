// claude plugin test desktop: Steve's world behind the chat
// with Behind chat: World the world is drawn for the whole window (sites/backdrop.ts
// windowScene, look/hud.js windowSvg, look/world.js windowLayout), the chat column kept clear in the middle; its places
// are Steve's (his walks go by them), and the band keeps only the HUD. With Dirt or OFF, the band is as before.
// The size of the screen is the render distance: the picture is wider than any window, laid out from
// the chat outward at fixed distances and cropped by the app's slice, so a bigger window shows more and nothing gets
// bigger; one light wash over it all (the app's own scrim darkens behind the chat).
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { BACKDROP_MAX, CELL_PX, COLUMN0, sideWash, VIEWPORT0, windowBox, windowScene, WORLD_W, WORLD_WASH_SIDE, WORLD_WASH_SIDE_MAX } from '../hooks/sites/backdrop.ts'
import { COLUMN_PX } from '../hooks/look.ts'
import { defaultsFrom } from '../hooks/options.ts'
import { CLEAR_WASH, hudSvg, SKY_REDRAW_MS, SKY_SOON_MS, skyRedrawDue, windowSvg } from '../hooks/look/hud.js'
import { INV_VIEW_KEYS, invViewOf } from '../hooks/inv-view.js'
import { farTrees, pondFloor, WIN, windowLayout } from '../hooks/look/world.js'
import { ORDER, withCell, zone0 } from '../hooks/look/ground.js'
import { strollFor } from '../hooks/look/walk.js'
import * as MOBS from '../hooks/look/mobs.js'
import * as K from '../hooks/look/kit.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { FARM_DRY_MS, WHEAT_GROW_MS } from '../hooks/look/items.js'

const M = 60_000
const HOME = 'C:/u'

// ---------- a made-up pack (no game picture here): each sprite noise in four colours, at the sizes the world draws ----------
const KEYS = '0123456789abcdefghijklmnopqrstuvwxyz'
const noisy = (w: number, h: number, seed: number) => {
  let x = seed * 9973 + 17
  const r = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648
  const pal = Array.from({ length: 4 }, (_, i) => '#' + [0, 1, 2].map((k) => (((seed * 37 + i * 53 + k * 91) % 200) + 40).toString(16).padStart(2, '0')).join('') + 'ff')
  return { w, h, pal, rows: Array.from({ length: h }, () => Array.from({ length: w }, () => KEYS[Math.floor(r() * 4)]).join('')) }
}
const SIZES: Record<string, [number, number]> = {
  'ent.steveHeadSide': [8, 8], 'ent.steveHeadFace': [8, 8], 'ent.steveBodySide': [4, 12], 'ent.steveArmNear': [4, 12], 'ent.steveArmFar': [4, 12], 'ent.steveLegNear': [4, 12], 'ent.steveLegFar': [4, 12], 'ent.steveFront': [16, 32],
  'ent.wolfStand': [28, 16], 'ent.wolfSit': [26, 16], 'ent.bedSide': [32, 9], 'ent.sheep': [24, 23], 'ent.boat': [32, 9], 'ent.pistonBase': [16, 16], 'ent.pistonHead': [20, 16], 'ent.endRod': [16, 16], 'ent.leverBase': [16, 16], 'ent.leverHandle': [2, 10],
  'ent.arrow': [16, 5], 'ent.hook': [8, 8], 'ent.bee': [12, 10], 'ent.beeNectar': [12, 10], 'ent.allayHead': [5, 5], 'ent.allayBody': [2, 4], 'ent.allayCloak': [2, 5], 'ent.allayArm': [2, 4], 'ent.allayWing': [8, 5],
  'ent.golemHead': [11, 14], 'ent.golemBody': [6, 6], 'ent.golemArm': [4, 10], 'ent.golemLeg': [4, 5], 'ent.golemHeadOxidized': [11, 14], 'ent.golemBodyOxidized': [6, 6], 'ent.golemArmOxidized': [4, 10], 'ent.golemLegOxidized': [4, 5],
  'ent.copperChest': [14, 14], 'ent.chest': [14, 14], 'ent.parrot': [12, 15], 'ent.parrotWing': [8, 7], 'ent.villBody': [11, 25], 'ent.villHead': [11, 12],
  'ent.phBodySide': [9, 3], 'ent.phHeadSide': [5, 3], 'ent.phTailBase': [6, 2], 'ent.phTailTip': [6, 1], 'ent.phWingBaseTop': [6, 9], 'ent.phWingBaseUnder': [6, 9], 'ent.phWingTipTop': [13, 9], 'ent.phWingTipUnder': [13, 9], 'ent.phHeadFront': [7, 3], 'ent.phBodyBack': [5, 3], 'ent.phWingBaseEdge': [6, 2], 'ent.phWingTipEdge': [13, 1],
  'ent.orb': [16, 16], 'ent.spyglassTube': [12, 2],
}
const TILES = ['grassSide', 'dirt', 'stone', 'water', 'target', 'farmland', 'wheat7', 'planks', 'log', 'leaves', 'poppy', 'dandelion', 'shortGrass', 'hive', 'hiveHoney', 'cartographyTable', 'destroy0', 'destroy3', 'destroy6', 'destroy9', 'cobble', 'goldBlock', 'sapling']
const ITEMS = ['pickaxe-diamond', 'shovel-diamond', 'axe-diamond', 'hoe-diamond', 'fishingRod', 'fishingRodCast', 'bow', 'bowPull', 'cod', 'book']
const PACK = (() => {
  const sprites: Record<string, ReturnType<typeof noisy>> = {}
  let i = 1
  for (const [n, [w, h]] of Object.entries(SIZES)) sprites[n] = noisy(w, h, i++)
  for (const n of TILES) sprites['tile.' + n] = noisy(16, 16, i++)
  for (const n of ITEMS) sprites['item.' + n] = noisy(16, 16, i++)
  return { v: 2, source: { label: 'test' }, sprites }
})()

// ---------- views ----------
const sub = (id: string, ago: number, endAgo?: number) => ({ id, t0: NOW - ago, ...(endAgo !== undefined ? { end: NOW - endAgo } : {}) })
const CREW = {
  subs: [sub('a1', 20_000), sub('a2', 40_000, 1_000)],
  runs: [{ id: 'wf_1', t0: NOW - 3 * M, a: [sub('w1', 3 * M, 2 * M), sub('w2', 40_000)] }],
  jobs: [{ id: 'b1', t0: NOW - 25 * M, lim: NOW + 60 * M }],
  watches: [{ id: 'm1', t0: NOW - 5 * M, lim: NOW + 20 * M, pings: [] as number[] }],
  mates: [{ id: 't1', t0: NOW - 5 * M, busy: true }, { id: 't2', t0: NOW - 4 * M, busy: false }, { id: 't3', t0: NOW - 3 * M, busy: true }],
}
const ITEMS_HELD = { 'pickaxe-diamond': 1, 'shovel-diamond': 1, 'axe-diamond': 1, 'hoe-diamond': 1, fishingRod: 1, bow: 1, arrow: 16, dirt: 12, cobble: 6 }
const base = STATES.normal.view
const dug = (n: number) => { let z = zone0(); for (const [c, r] of ORDER.slice(1, 1 + n)) z = withCell(z, c, r, 'air'); return z }
// (a view the look takes: the states' plain objects, typed loosely as the look's own tests do)
const plain = () => ({ ...base, world: { ...base.world, inv: { items: ITEMS_HELD, ate: null } } }) as never
const heavy = () => ({ ...base, moths: ['a', 'b', 'c'], cache: { endedAt: NOW - 200_000, ttlS: 300, hit: 96 }, world: { ...base.world, inv: { items: ITEMS_HELD, ate: null }, zone: dug(9), crew: CREW, walk: { x0: 100, x1: 100, t0: NOW - 600_000, W: 956 }, strollFrom: NOW - 30_000 } }) as never
const OPTS = { scale: 2 as const, mode: 'dark' as const, ground: 'world' as const, motion: 'lively' as const, now: NOW, idPrefix: 'hbbd', moments: {} }
/** His window (1915 x 1080) and the conversation's pane beside a docked panel (1592 x 1028), as the app's viewport. */
const HIS = { columns: 255, rows: 54 }, PANE = { columns: 212, rows: 51 }
/** The window world's picture width in GUI px (WORLD_W CSS px, cropped to the window by the slice). */
const FRAME = WORLD_W / 2

test('the window world\'s layout ("size of the screen is the render distance"): a picture wider than any window, laid out from the chat outward at fixed distances, cropped to the window around its middle', () => {
  // the viewport's cells as CSS px: 7.5 a column (the band's), 19 a row, the title bar's 52 px; the column: the band's
  // bodyColumns and the engine's five
  expect(CELL_PX).toBe(COLUMN_PX)
  // the picture is WORLD_W wide whatever the window (a mod is not told the window's width; the viewport's columns are
  // the conversation's), its height the window's (the rows), and the slice crops it to the real window
  expect(WORLD_W).toBeGreaterThanOrEqual(2560)
  expect(windowBox(HIS, 104)).toEqual({ width: WORLD_W, height: 1078, column: 780 })
  expect(windowBox(PANE, 104)).toEqual({ width: WORLD_W, height: 1021, column: 780 })
  expect(windowBox({ columns: 107, rows: 54 }, 104)).toEqual({ width: WORLD_W, height: 1078, column: 780 })
  // wider only when the viewport says so
  expect(windowBox({ columns: 600, rows: 54 }, 104).width).toBe(4500)
  expect(windowBox(undefined, null)).toEqual(windowBox(VIEWPORT0, COLUMN0))
  expect(windowBox({ columns: 0, rows: Number.NaN }, -3)).toEqual(windowBox(VIEWPORT0, COLUMN0))
  // the picture's slice keeps a block the band's size (2 CSS px a GUI px) for every window up to WORLD_W wide: the
  // scale is the larger of width/W and height/H, and the height's is 2 (the picture is the window's height)
  for (const [ww, wh] of [[1915, 1080], [1592, 1028], [2560, 1440]] as const) {
    const box = windowBox({ columns: 107, rows: Math.round((wh - 52) / 19) }, 104)
    const scale = Math.max(ww / Math.floor(box.width / 2), wh / Math.floor(box.height / 2))
    expect(Math.abs(scale - 2)).toBeLessThan(0.03)
  }
  // GUI px (2 CSS px each): the column centred in the picture
  const W = WORLD_W / 2, L = windowLayout(W, 539, 390)!
  expect(L).not.toBeNull()
  expect([L.M, L.colL, L.colR, L.gy, L.skyTop]).toEqual([W / 2, W / 2 - 195, W / 2 + 195, 539 - WIN.foot, 539 - WIN.foot - WIN.sky])
  // the chat may sit up to 150 CSS px either side of the window's middle (a docked panel): that margin is kept clear
  // beside the column, and his stroll's looking spots keep out of it all
  expect(WIN.margin * 2).toBeGreaterThanOrEqual(150)
  expect(L.hide).toEqual([L.colL - WIN.margin, L.colR + WIN.margin])
  // the dig side, from the chat outward on the block grid: the zone's kept columns (-2 to 7) past the margin, then the
  // creatures' free ground, the pond, the spot between, the target; the near ground ends there
  const grid = (x: number) => (x - L.M) % 8 === 0
  expect(L.rightX).toBeGreaterThanOrEqual(L.colR + WIN.margin + WIN.edge)
  expect([L.rightX, L.zone, L.free[0], L.pond, L.target].every(grid)).toBe(true)
  expect(L.zone - 2 * 8).toBe(L.rightX)
  expect(L.zone + 8 * 8 + 2).toBeLessThan(L.free[0])
  expect(L.free[1]).toBeLessThan(L.pond)
  expect(L.between[0]).toBeGreaterThanOrEqual(L.pond + 16)
  expect(L.between[1]).toBeLessThanOrEqual(L.target)
  expect(L.target + 8).toBeLessThanOrEqual(L.near[1])
  expect(L.near[1]).toBeLessThanOrEqual(W)
  // the home side, from the chat outward: the git columns past the margin, then the creeper's spot, the sign, the farm,
  // the bed, the house (kept even before one is designed), the tree; each on its own ground; the near ground ends there
  expect(L.terrainX + 8 * 8).toBeLessThanOrEqual(L.colL - WIN.margin - WIN.edge)
  const h = L.home, order = [h.creeper, h.sign, h.farm, h.bed, h.house, h.tree]
  for (let i = 1; i < order.length; i++) expect(order[i]![1]).toBeLessThanOrEqual(order[i - 1]![0])
  expect(h.creeper[1]).toBeLessThanOrEqual(L.terrainX)
  expect([h.farm[0], h.house[0], h.tree[0]].every(grid)).toBe(true)
  expect(h.house[1] - h.house[0]).toBe(7 * 8)
  expect(L.near[0]).toBeLessThanOrEqual(h.tree[0])
  // fixed distances: a wider picture puts every piece at the same distance from its middle
  const L2 = windowLayout(W + 400, 539, 390)!
  for (const k of ['colL', 'colR', 'terrainX', 'rightX', 'zone', 'pond', 'target'] as const) expect(L2[k] - L2.M).toBe(L[k] - L.M)
  expect(L2.home.tree[0] - L2.M).toBe(L.home.tree[0] - L.M)
  // what matters sits near the chat: his window (1915 CSS px, the panel closed) shows his whole dig zone and his way
  // out, the git columns, the sign, the farm and the bed; the pond and the target show on a wider screen (2560)
  const shows = (ww: number, a: number, b: number) => a >= L.M - ww / 4 && b <= L.M + ww / 4
  expect(shows(1915, L.rightX, L.rightX + 82)).toBe(true)
  expect(shows(1915, h.bed[0], L.terrainX + 64)).toBe(true)
  expect(shows(2560, L.pond, L.target + 8)).toBe(true)
  // a picture too narrow or too low for its pieces: none (the band keeps its world)
  expect(windowLayout(956, 539, 390)).toBeNull()
  expect(windowLayout(W, 80, 390)).toBeNull()
})

test('the window world: Steve\'s places on the two sides, the creatures with room for each (nothing overlaps), his stroll crossing the chat only twice a loop', () => {
  K.useTextures(PACK as never)
  try {
    // (an ordinary afternoon: nothing of the world shed for the budget)
    const quiet = windowSvg(plain(), OPTS, { W: FRAME, H: 539, col: 390 })!
    expect(quiet.held).toEqual([])
    const p = quiet.places!, L = quiet.lay
    expect(p.W).toBe(FRAME)
    expect(p.hide).toEqual(L.hide)
    // home on the left, his dig zone and his jobs' places on the right; nothing stands behind the chat or in the margin
    // beside it (where a docked panel may move the chat)
    for (const x of [p.home, p.sign!, p.farm!, p.tree!]) expect(x).toBeLessThan(L.hide[0])
    for (const x of [p.plot, p.zone!, p.pond!, p.range!, p.lookout]) expect(x).toBeGreaterThan(L.hide[1])
    expect(p.zone).toBe(L.zone)
    expect(p.plot).toBe(L.zone - 2)
    // his places at their spots: the farm's, the tree's, the pond's (fixed distances from the chat)
    expect(p.farm).toBe(L.home.farm[0] + 2 * 8 + 3)
    // (his tree is the game's small oak on a 5-block spot, its trunk in the middle; he stands right of the trunk)
    expect(p.tree).toBe(L.home.tree[0] + 3 * 8 + 2)
    expect(p.spots!.trunk).toBe(L.home.tree[0] + 2 * 8)
    // (the composter's block right of the farm, the craft corner in the house's last blocks, the pond 4 wide)
    expect(p.compost).toBe(L.home.compost[1] + 4)
    expect(L.home.compost[0]).toBe(L.home.farm[1])
    expect(p.craft).toBe(L.home.house[1] - 8 + 4)
    expect(p.spots!.water).toEqual([L.pond, L.pond + 4 * 8])
    expect(p.pond).toBe(L.pond - 4)
    // his stroll keeps to the near ground, never out on the far ground a narrow window does not show
    expect(p.xMin).toBeGreaterThanOrEqual(L.near[0])
    expect(p.xMax).toBeLessThanOrEqual(L.near[1])
    // the creatures and the joke machine: each on its own ground, none over another or over the dig zone, the pond or
    // the target; on a side, never behind the chat; all of them on the right side, the machine too (the creatures'
    // ground has room for every kind at once)
    const pic = windowSvg({ ...(heavy() as object), moths: [] } as never, OPTS, { W: FRAME, H: 539, col: 390 }, 1e9)!
    expect(pic).not.toBeNull()
    const at = pic.crewAt!
    expect(at.lane).not.toBeNull()
    expect(at.hives.length).toBe(1)
    expect(at.villagers.length).toBe(3)
    expect(at.villagers.filter((x) => x > L.colR).length).toBe(3)
    expect(at.machine).not.toBeNull()
    for (const x of [at.lane!, ...at.hives, at.machine!]) expect(x).toBeGreaterThan(L.hide[1])
    const spans: [number, number, string][] = [[at.lane!, at.lane! + 36, 'lane'], [at.machine! - 8, at.machine! + 40, 'machine'], [L.rightX, L.rightX + 82, 'zone'], [L.pond, L.pond + 16, 'pond'], [L.target, L.target + 8, 'target'],
      ...at.hives.map((x): [number, number, string] => [x - 8, x + 8, 'hive']), ...at.villagers.map((x): [number, number, string] => [x, x + 16, 'villager'])]
    for (const [a, b, n] of spans) expect(`${n} ${b <= L.hide[0] || a >= L.hide[1] ? 'on a side' : 'behind the chat'}`).toBe(`${n} on a side`)
    for (let i = 0; i < spans.length; i++) for (let j = i + 1; j < spans.length; j++) {
      const [a, b, n] = spans[i]!, [c, d, m] = spans[j]!
      expect(`${n}/${m} ${b <= c || d <= a ? 'apart' : 'overlap'}`).toBe(`${n}/${m} apart`)
    }
    // his stroll: no looking spot behind the chat or its margin; his home side's visits, then the other side's: two
    // crossings a loop
    const s = strollFor({ x0: p.home, x1: p.home, t0: 0, W: p.W }, p)
    for (const leg of s.legs) expect(leg.x1 < L.hide[0] || leg.x1 > L.hide[1]).toBe(true)
    for (const leg of s.legs) expect(leg.x1 >= L.near[0] && leg.x1 <= L.near[1]).toBe(true)
    expect(s.legs.filter((leg) => (leg.x0 < L.colL) !== (leg.x1 < L.colL)).length).toBe(2)
  } finally {
    K.useTextures(null)
  }
})

test('the window world stays under 100,000 characters at his window sizes, shedding its own parts as needed', () => {
  const o = { ...defaultsFrom(), backdrop: 'world' as const }
  K.useTextures(PACK as never)
  try {
    for (const vp of [HIS, PANE]) {
      const box = windowBox(vp, 104)
      const p = windowScene(plain(), o, NOW, box)!
      expect(p).not.toBeNull()
      expect(p.source.length).toBeLessThan(BACKDROP_MAX)
      expect(p.held).toEqual([])
      // the creatures, the phantoms, the trench and the stroll at once: what only a wide window shows goes first
      // (the pond's floor his world has; the far ground's flowers and trees), then the decoration; the world stays
      const h = windowScene(heavy(), o, NOW, box)!
      expect(h).not.toBeNull()
      expect(h.source.length).toBeLessThan(BACKDROP_MAX)
      // (the sky no longer carries the session's later hours (its moon, stars and glow while they are hours
      // away), which paid for his animals and his wolf's model: the heavy scene fits whole; a tighter budget below)
      expect(h.held).toEqual([])
      // Still: drawn whole, nothing moves
      const st = windowScene(heavy(), { ...o, motion: 'still' as const }, NOW, box)!
      expect(st.source.length).toBeLessThan(BACKDROP_MAX)
      expect(st.source).not.toMatch(/animation:hbbd-/)
    }
    // what only a wide window shows still goes first when the budget is short (the pond's floor his world
    // has; the far ground's flowers and trees)
    const whole = windowSvg(heavy(), OPTS, { W: FRAME, H: 539, col: 390 }, 1e9)!
    const short = windowSvg(heavy(), OPTS, { W: FRAME, H: 539, col: 390 }, whole.source.length - 300)!
    expect(short.held.slice(0, 2)).toEqual(['world.floor', 'world.far'])
    // its own ladder: a tighter budget sheds more, and nothing at all when even then it would not fit
    const tight = windowSvg(heavy(), OPTS, { W: FRAME, H: 539, col: 390 }, 75_000)!
    expect(tight.source.length).toBeLessThan(75_000)
    expect(tight.held).toContain('sky.clouds')
    // (the picture is about a tenth smaller, so this budget now gets as far as the creatures standing still)
    expect(tight.held).toContain('world.crew.still')
    expect(tight.held.indexOf('sky.clouds')).toBeLessThan(tight.held.indexOf('world.crew.still'))
    expect(windowSvg(heavy(), OPTS, { W: FRAME, H: 539, col: 390 }, 5_000)).toBeNull()
  } finally {
    K.useTextures(null)
  }
  // without a pack (our own pictures)
  for (const vp of [HIS, PANE]) expect(windowScene(heavy(), o, NOW, windowBox(vp, 104))!.source.length).toBeLessThan(BACKDROP_MAX)
})

test('the wash: one light, even wash over the whole picture, no dark strip of the mod\'s own (the app\'s scrim darkens behind the chat, where it is); the band HUD-only keeps the game\'s dark ground', () => {
  const s = windowScene(plain(), { ...defaultsFrom(), backdrop: 'world' }, NOW, windowBox(HIS, 104))!
  expect(s.source).not.toMatch(/<linearGradient id="hbbd-wash"/)
  expect(s.source).not.toMatch(/<stop /)
  // (the default Veil is the game's chat's 50%, a little under the 60% from which the wash is WORLD_WASH_SIDE: the
  // chat-look page drew and measured the game's chat with this wash)
  expect(sideWash(50)).toBe(0.383)
  expect(s.source).toContain(`<rect id="hbbd-wash" width="${FRAME}" height="539" fill="#000" fill-opacity="${sideWash(50)}"/></svg>`)
  const solid = windowScene(plain(), { ...defaultsFrom(), backdrop: 'world', veil: 100 }, NOW, windowBox(HIS, 104))!
  expect(solid.source).toContain(`<rect id="hbbd-wash" width="${FRAME}" height="539" fill="#000" fill-opacity="${WORLD_WASH_SIDE}"/></svg>`)
  expect(WORLD_WASH_SIDE).toBe(0.35)
  // the Veil scales it as before: a low Veil darkens it, up to WORLD_WASH_SIDE_MAX at 0%
  expect(sideWash(0)).toBe(WORLD_WASH_SIDE_MAX)
  expect(sideWash(30)).toBeGreaterThan(sideWash(100))
  const low = windowScene(plain(), { ...defaultsFrom(), backdrop: 'world', veil: 0 }, NOW, windowBox(HIS, 104))!
  expect(low.source).toContain(`fill-opacity="${WORLD_WASH_SIDE_MAX}"/></svg>`)
  // the sky moves in steps, the whole scene is one picture under the budget
  expect(s.source).toContain('.hbbd-sk{animation-timing-function:steps(60)!important}')
  // the band with ground 'clear': the HUD alone, no sky, no world, over a light darkening
  const band = hudSvg(plain(), { width: 742, scale: 2, mode: 'dark', ground: 'clear', motion: 'lively', now: NOW, idPrefix: 'hb-', moments: {} })
  expect(band.source).toContain(`fill-opacity="${CLEAR_WASH}"`)
  expect(band.source).not.toMatch(/class="hb--sk/)
  expect(band.alt).not.toMatch(/spawn point/)
  expect((band as { places?: unknown }).places ?? null).toBeNull()
  expect(band.source.length).toBeLessThan(100_000)
})

// ---------- through the engine ----------
type World = { rateLimits: { kind: string; percentUsed: number; resetsAt?: string }[]; store?: Record<string, unknown>; rewrite?: Record<string, unknown> | null }
const world = (): World => ({
  rateLimits: [
    { kind: 'five_hour', percentUsed: 38, resetsAt: new Date(NOW + 2 * 3600_000).toISOString() },
    { kind: 'seven_day', percentUsed: 7, resetsAt: new Date(NOW + 3 * 86400_000).toISOString() },
  ],
})
function engine(on: On, w: World) {
  const clock = mock.clock(on, { now: NOW })
  const store: Record<string, unknown> = { ...(w.store ?? {}) }
  w.store = store
  on('store.get', (_, e) => ({ value: store[e.key] as never }))
  on('store.set', (_, e) => {
    store[e.key] = e.value
    return { value: undefined }
  })
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: w.rateLimits, cost: { usd: 3.2 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 12 }))
  on('session.id', () => ({ value: '069a79f4-44e9-4726-a5be-fca90e38aaf5' }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.325' } }))
  on('settings.read', () => ({ value: { effortLevel: 'high' } }))
  on('agent.list', () => ({ value: [] as never }))
  on('command.list', () => ({ value: [] as never }))
  on('fs.read', () => {
    throw new Error('ENOENT')
  })
  on('fs.exists', () => ({ value: false }))
  on('fs.stat', () => {
    throw new Error('ENOENT')
  })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: 'not a repo', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.register', () => ({ value: { command: 'hb' } }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('tool.call', (_, e) => (String(e.tool) === 'Bash' ? { result: 'no shell', isError: true, text: 'no shell' } : { result: {}, text: 'ok' }) as never)
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: [] as never }))
  on('ui.close', () => ({ value: undefined }))
  on('state.set', { plugin: 'hungerbar', key: 'options' }, (_, e, next) => {
    const v = e.value as { shape: string; value: Record<string, unknown> }
    return w.rewrite ? next({ ...e, value: { ...v, value: { ...v.value, ...w.rewrite } } as never }) : next(e)
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  return clock
}
async function hb($: Engine, args: string): Promise<string> {
  const r = await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as unknown as Parameters<Engine['command']['run']>[0])
  return r.text ?? ''
}
const statusOf = (out: string, k: string) => JSON.parse(new RegExp(`^${k}: (.*)$`, 'm').exec(out)![1]!)
/** The live atom once the detached act has settled (a few reads at most). */
async function liveNow($: Engine): Promise<{ walk?: { W: number; x0: number; x1: number }; act?: unknown }> {
  let l: { walk?: { W: number; x0: number; x1: number } } = {}, prev = ''
  for (let i = 0; i < 8; i++) { l = statusOf(await hb($, 'status all'), 'live'); const cur = JSON.stringify(l); if (i > 0 && cur === prev) break; prev = cur }
  return l
}
const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const
const BACK = { plugin: 'hungerbar', component: 'Backdrop', requestId: 'b1', props: { scene: 'hb-world', plugin: 'hungerbar', glass: { blur: 16, opacity: 1 } } } as const
async function bandSvg($: Engine) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // (the last: the piece of the world behind the bar comes before the bar's own picture, sites/behind.ts)
  const p = (await ui.findAll({ type: 'Svg' })).at(-1)?.props as { source: string; alt: string } | undefined
  await ui.unmount()
  return p
}

test('Behind chat: World draws the world for the window; its places are Steve\'s and the band keeps only the HUD. With Dirt, the band keeps its world and its places', async ($, on) => {
  const w = world()
  w.store = { 'options-v1': { backdrop: 'world' } }
  engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  // before the backdrop has drawn, the band keeps its world (and gives the places), and notes the chat column
  const before = await bandSvg($)
  expect(before?.alt).toMatch(/spawn point/)
  expect(await hb($, 'status')).toMatch(/^world: in the band \(the world behind the chat is not drawn yet.*; Steve's places from the band$/m)
  // the backdrop: the window world for his window (the app's viewport), an image, under the budget, the chat column
  // (the band's 100 columns and the engine's five: 788 CSS px) kept clear
  const back = await $.ui.mount({ ...BACK, surface: 'desktop', viewport: { columns: 255, rows: 54 } })
  const svg = (await back.find({ type: 'Svg' }))?.props as { source: string; alt: string; isInteractive?: boolean }
  await back.unmount()
  expect(svg.isInteractive).toBeUndefined()
  expect(svg.source.length).toBeLessThan(100_000)
  expect(svg.source).toMatch(new RegExp(`^<svg xmlns="http://www\\.w3\\.org/2000/svg" viewBox="0 0 ${FRAME} 539" preserveAspectRatio="xMidYMax slice"`))
  expect(svg.source).toContain('id="hbbd-wash"')
  expect(svg.alt).toMatch(/world behind the conversation/)
  const st = await hb($, 'status')
  expect(st).toMatch(new RegExp(`^world: behind the chat, for ${WORLD_W} x 1078 CSS px \\(the app's viewport 255 x 54 cells\\), the chat column 788 px kept clear; the band draws the HUD only; Steve's places from the window world$`, 'm'))
  // the band: the HUD alone (no world, no spawn point, no sky)
  const hud = await bandSvg($)
  expect(hud?.alt).not.toMatch(/spawn point/)
  expect(hud?.alt).toMatch(/session 62% left/)
  // (its black lies on the piece of the world it brings, not on its own ground: sites/behind.ts)
  expect(hud?.source).not.toContain(`<rect width="375" height="52" fill="#000"`)
  // the engine goes by the window world: a Read walks him to the window's sign (FRAME GUI px wide), on its left side,
  // past the chat (788 CSS px: 394 GUI px, centred) and the panel margin beside it
  await $.tool.call({ tool: 'Read', file_path: 'C:/work/a.ts' } as never)
  const l = await liveNow($)
  expect(l.walk?.W).toBe(FRAME)
  const lay = windowLayout(FRAME, 539, 394)!
  expect(l.walk!.x1).toBeLessThan(lay.hide[0])
  expect(l.walk!.x1).toBeGreaterThan(lay.home.sign[0])
  // the band's places are not taken while the world is behind the chat
  await bandSvg($)
  expect(await hb($, 'status')).toMatch(/Steve's places from the window world$/m)
  // Behind chat: Dirt: the band draws its world again and its places are Steve's
  w.rewrite = { backdrop: 'dirt' }
  await hb($, 'hide')
  w.rewrite = { backdrop: 'dirt', hidden: false }
  await hb($, 'show')
  const again = await bandSvg($)
  expect(again?.alt).toMatch(/spawn point/)
  expect(again?.source).not.toContain(`fill-opacity="${CLEAR_WASH}"`)
  expect(await hb($, 'status')).toMatch(/^world: in the band \(Behind chat is not World\); Steve's places from the band$/m)
  await $.tool.call({ tool: 'Read', file_path: 'C:/work/b.ts' } as never)
  expect((await liveNow($)).walk?.W).toBe(375)
})

test('the world behind the chat follows the one-shot timer and the HUD hidden: the timer stays armed while only the window world is drawn', async ($, on) => {
  const w = world()
  w.store = { 'options-v1': { backdrop: 'world', hidden: true } }
  const clock = engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  const back = await $.ui.mount({ ...BACK, surface: 'desktop', viewport: { columns: 255, rows: 54 } })
  const first = ((await back.find({ type: 'Svg' }))?.props as { source: string }).source
  // a failed tool hurts him: the window world is drawn again (the live atom it read was written), and a one-shot is armed
  // for the hurt's end although the band is hidden
  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  await liveNow($)
  const all = await hb($, 'status all')
  expect(all).toMatch(/^one-shot timers: [1-9]\d* armed/m)
  await clock.advance(100)
  const second = ((await back.find({ type: 'Svg' }))?.props as { source: string }).source
  expect(second).not.toBe(first)
  await back.unmount()
})

test('the window world draws only the visit in progress, from its own timeline phased by its start: his tree felled log by log, its leaves gone, what drops flying into him; drawn again mid-visit, it carries on', () => {
  K.useTextures(PACK as never)
  try {
    const W0 = windowSvg(plain(), OPTS, { W: FRAME, H: 539, col: 390 })!
    const places = W0.places!
    const walk = { x0: places.home, x1: places.home, t0: NOW - 600_000, W: FRAME }
    const s = strollFor(walk, places, { z: null, blocks: {}, tier: 'diamond' }, 0)
    const L = s.legs.find((q) => q.act === 'chop')!
    // the stroll began so that now is 1 ms into his tree's visit, which his inventory picked as felling it
    const at = (into: number, o: Record<string, unknown> = OPTS) => {
      const strollFrom = NOW - L.t1 - into
      const v = { t0: strollFrom + L.t1, stop: 'chop', act: 'fell', k: 0, p: { logs: 5, drops: [['sapling', 1], ['stick', 2]], kind: 'oak', axe: 'axe-diamond' } }
      const view = { ...base, working: false, cache: { endedAt: NOW - 30_000, ttlS: 300, hit: 96 }, world: { ...base.world, seed: 'hb-0', inv: { items: ITEMS_HELD, ate: null, visits: [v], logs: 5 }, steve: { act: 'idle' }, walk, strollFrom } }
      return windowSvg(view as never, o as never, { W: FRAME, H: 539, col: 390 })!
    }
    const a = at(1), b = at(3_000)
    expect(a.source.length).toBeLessThan(100_000)
    expect(b.source.length).toBeLessThan(100_000)
    // his figure is a one-shot over the visit, phased by its start: the same keyframes, a later delay
    const delay = (src: string) => {
      const m = /animation:hbbd-v\d+ip [\d.]+s linear 1 both;animation-delay:(-?[\d.]+)s/.exec(src)
      if (!m) throw new Error('no visit figure: ' + JSON.stringify((src.match(/hbbd-v\d+[a-z]*/g) || []).slice(0, 12)) + ' legs ' + JSON.stringify(s.legs.map((q) => q.act)))
      return Number(m[1])
    }
    expect(Math.abs(delay(a.source) + 0.001)).toBeLessThan(0.002)
    expect(Math.abs(delay(b.source) + 3)).toBeLessThan(0.002)
    // its mining arm and its head looking up at each log are keyframes of the visit; the axe is in his hand
    expect(a.source).toMatch(/@keyframes hbbd-v\d+iarmN\{/)
    expect(a.source).toMatch(/@keyframes hbbd-v\d+ihd\{/)
    // the logs and the leaves go at their moments (the shared fade), and the drops fly into him (their own keyframes)
    expect((a.source.match(/animation:hbbd-dp \.01s linear 1 both/g) || []).length).toBeGreaterThan(5 + 10)
    expect(a.source).toMatch(/@keyframes hbbd-v\d+it\d+f\{/)
    // the tree is drawn by the visit alone (not the standing tree as well): no leaves on their own backing outside it
    expect(a.places!.tree).toBe(places.tree)
    // the hotbar's frame follows what he holds: the axe while he fells it
    expect(JSON.stringify(a.hand)).toMatch(/axe-diamond/)
    // Still: drawn at its moment, nothing moving
    const still = at(3_000, { ...OPTS, motion: 'still' })
    expect(still.source.length).toBeLessThan(100_000)
    expect(still.source).not.toMatch(/@keyframes hbbd-v[0-9]+iarmN/)
  } finally {
    K.useTextures(null)
  }
})

test('his farm and the garden by his house as his inventory has them (each crop at its stage, G0 tilled, a flower on G1, a spruce world\'s berry bush, the cane on the pond\'s far bank); a harvest draws its crops itself; the budget sheds the cane first', () => {
  // (the made-up pack, with the farm cards' pictures: every wheat stage, dry farmland, the cane, the bush, the flowers)
  const more = ['wheat0', 'wheat1', 'wheat2', 'wheat3', 'wheat4', 'wheat5', 'wheat6', 'farmlandDry', 'sugarCane', 'berryBush1', 'berryBush2', 'berryBush3', 'cornflower', 'azureBluet', 'oxeyeDaisy']
  const PACK2 = { ...PACK, sprites: { ...PACK.sprites, ...Object.fromEntries(more.map((n, i) => ['tile.' + n, noisy(16, 16, 500 + i)])), 'item.wheat': noisy(16, 16, 530), 'item.wheatSeeds': noisy(16, 16, 531) } }
  K.useTextures(PACK2 as never)
  try {
    const view = (seed: string, inv: Record<string, unknown> = {}, w: Record<string, unknown> = {}) => ({ ...base, world: { ...base.world, seed, inv: { items: ITEMS_HELD, ate: null, ...inv }, ...w } }) as never
    const pic = (v: never, max?: number) => windowSvg(v, OPTS, { W: FRAME, H: 539, col: 390 }, max)!
    // a plains world (seed hb-0): the garden is G1, the free block between the house and the tree's spot, and G0 beside
    // it (the tree spot's last block); he stands in G1; his stroll stops there on its way from the farm to his tree
    const P0 = pic(view('hb-0')), L = P0.lay, p = P0.places!
    const h0 = L.home.house[0]
    expect(p.garden).toBe(h0 - 8 + 6)
    expect(p.spots!.garden).toMatchObject({ g1: h0 - 8, g0: h0 - 16, s: h0 - 24, till: true, bush: false })
    expect(L.home.tree[1]).toBe(h0 - 8)
    const acts = strollFor({ x0: p.home, x1: p.home, t0: NOW - 600_000, W: FRAME }, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs.map((q) => q.act)
    expect(acts.indexOf('garden')).toBe(acts.indexOf('chop') - 1)
    expect(acts.indexOf('garden')).toBeGreaterThan(acts.indexOf('farm'))
    // the farm's crops (seen, never visited: stage 4)
    expect(p.spots!.farm).toEqual([L.home.farm[0], L.home.farm[0] + 8])
    expect(P0.source).toMatch(/id="hbbd-x-tile\.wheat4"/)
    // his sugar cane on the pond's far bank, 2 to 4 blocks as the world made it; none in a cherry grove
    expect(p.spots!.cane!.x).toBe(L.between[0])
    expect([2, 3, 4]).toContain(p.spots!.cane!.h)
    expect(P0.source).toMatch(/id="hbbd-x-tile\.sugarCane"/)
    expect(pic(view('hb-15')).places!.spots!.cane).toBeUndefined()
    // as his inventory has them: one crop ripe with bone meal, the other at stage 3; G0 tilled and seeded, a cornflower
    // on G1; the cane cut a moment ago (one block)
    // (card 10: his farm on dry farmland until he waters it)
    const grown = pic(view('hb-0', { farm: NOW - (3 / 7) * FARM_DRY_MS - 1_000, fboost: [4, 0], garden: { g0: { t: NOW - 1_000, b: 0 }, g1: 'cornflower' }, cane: NOW - 1_000 }))
    for (const n of ['wheat7', 'wheat3', 'wheat0', 'cornflower']) expect(grown.source).toMatch(new RegExp(`id="hbbd-x-tile\\.${n}"`))
    expect(grown.source).toMatch(/id="hbbd-fs-farmlandDry"/)
    expect(grown.source).not.toMatch(/id="hbbd-x-tile\.wheat4"/)
    // a taiga world: the berry bush by his tree, full as the world made it; no tilling there (podzol)
    const taiga = pic(view('hb-10'))
    expect(taiga.places!.spots!.garden).toMatchObject({ bush: true, till: false })
    expect(taiga.source).toMatch(/id="hbbd-x-tile\.berryBush3"/)
    // the budget's first step is the cane (only a wide window shows the pond's far bank); his places stay the same
    const tight = pic(view('hb-0'), P0.source.length - 10)
    expect(tight.held[0]).toBe('world.cane')
    expect(tight.source).not.toMatch(/id="hbbd-x-tile\.sugarCane"/)
    expect(tight.places!.spots!.cane).toEqual(p.spots!.cane)
    // a harvest in progress (card 8) draws its crops itself, from its own timeline: the ripe ones, gone, then planted
    // again; what they drop flies into him; the seeds in his hand once he has picked them up
    const walk = { x0: p.home, x1: p.home, t0: NOW - 600_000, W: FRAME }
    const Lf = strollFor(walk, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs.find((q) => q.act === 'farm')!
    const strollFrom = NOW - Lf.t1 - 1
    const v = { t0: strollFrom + Lf.t1, stop: 'farm', act: 'harvest', k: 0, p: { at: 'farm', drops: [2, 1], seeds: 0 } }
    const hv = pic(view('hb-0', { farm: NOW - 2 * WHEAT_GROW_MS, visits: [v] }, { steve: { act: 'idle' }, walk, strollFrom }))
    expect(hv.source.length).toBeLessThan(100_000)
    expect(hv.source).toMatch(/animation:hbbd-v\d+ip [\d.]+s linear 1 both/)
    expect(hv.source).toMatch(/@keyframes hbbd-v\d+it\d+f\{/)
    expect(hv.source).toMatch(/id="hbbd-x-tile\.wheat0"/)
    expect(JSON.stringify(hv.hand)).toMatch(/wheatSeeds/)
  } finally {
    K.useTextures(null)
  }
})

test('his campfire and its smoke, what he cooks on it popping off and flying into him as he passes, his cake at its slices, his pumpkin patch left of his tree (a plains world\'s wild pumpkin, his stem and the pumpkin it set), fishing with his visit\'s own casts; under the limit, the patch shed right after the cane', () => {
  // (the made-up pack, with the food cards' pictures)
  const more = ['pumpkinSide', 'cakeSide', 'cakeInner', 'farmlandDry', ...[0, 1, 2, 3, 4, 5, 6, 7].map((a) => 'stem' + a), 'stemAttached', 'sugarCane']
  const items = ['campfire', 'cookedCod', 'salmon', 'cookedSalmon', 'lilyPad', 'goldenApple', 'cake', 'pumpkin', 'pumpkinSeeds']
  const PACK3 = { ...PACK, sprites: { ...PACK.sprites, ...Object.fromEntries(more.map((n, i) => ['tile.' + n, noisy(16, 16, 600 + i)])), ...Object.fromEntries(items.map((n, i) => ['item.' + n, noisy(16, 16, 650 + i)])), 'ent.smoke': noisy(8, 8, 690) } }
  K.useTextures(PACK3 as never)
  try {
    const view = (seed: string, inv: Record<string, unknown> = {}, w: Record<string, unknown> = {}) => ({ ...base, working: false, cache: { endedAt: NOW - 30_000, ttlS: 300, hit: 96 }, world: { ...base.world, seed, inv: { items: ITEMS_HELD, ate: null, table: true, ...inv }, ...w } }) as never
    const pic = (v: never, max?: number) => windowSvg(v, OPTS, { W: FRAME, H: 539, col: 390 }, max)!
    // a plains world (seed hb-0): his patch left of his tree, the wild pumpkin on its left cell; none in a taiga
    // world (podzol: no grass a hoe tills); the campfire's and the cake's cells in his house's left part
    const P0 = pic(view('hb-0')), L = P0.lay, p = P0.places!
    expect(p.spots!.patch).toEqual({ w: L.home.tree[0] - 16, p: L.home.tree[0] - 8, t: L.home.tree[0] })
    expect(p.spots!.fire).toBe(L.home.house[0] + 16)
    expect(p.spots!.cake).toBe(L.home.house[0] + 8)
    expect(P0.source).toMatch(/id="hbbd-x-tile\.pumpkinSide"/)
    expect(pic(view('hb-10')).places!.spots!.patch).toBeUndefined()
    // broken: no wild pumpkin; his stem grown with the pumpkin it set (the attached stem) on dry farmland
    const st = NOW - 3 * 3_600_000
    const grown = pic(view('hb-0', { patch: { wild: st - 60_000, t: st, b: 0 } }))
    expect(grown.source).toMatch(/id="hbbd-stem-stemAttached/)
    expect(grown.source).toMatch(/id="hbbd-fs-farmlandDry"/)
    const young = pic(view('hb-0', { patch: { wild: st, t: NOW - 60_000, b: 2 } }))
    expect(young.source).toMatch(/id="hbbd-stem-stem2"/)
    expect(young.source).not.toMatch(/id="hbbd-x-tile\.pumpkinSide"/)
    // his campfire, lit: its smoke rises on a loop locked to the clock; his cake with one slice gone
    const fire = pic(view('hb-0', { fire: { at: [] }, cake: 1 }))
    expect(fire.source).toMatch(/id="hbbd-x-item\.campfire"/)
    expect(fire.source).toMatch(/@keyframes hbbd-sm\{/)
    expect(fire.source).toMatch(/animation:hbbd-sm 5s linear infinite;animation-delay:-/) // (numbers written short, K.tidyBody)
    expect(fire.source).toMatch(/id="hbbd-x-tile\.cakeSide"/)
    // a cod put on it 40 s ago: done, it popped off 10 s ago and lies by the fire; his stroll takes him past it on his way
    // to his garden, and it flies into him then
    const walk = { x0: p.home, x1: p.home, t0: NOW - 600_000, W: FRAME }
    const lay = strollFor(walk, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs
    const Lc = lay.find((q) => q.act === 'compost')!
    const strollFrom = NOW - Lc.t1 - 1
    const cooked = pic(view('hb-0', { fire: { at: [[NOW - 40_000, 'cod']] } }, { steve: { act: 'idle' }, walk, strollFrom }))
    expect(cooked.source.length).toBeLessThan(100_000)
    expect(cooked.source).toMatch(/id="hbbd-it-cookedCod"/)
    expect(cooked.source).toMatch(/@keyframes hbbd-fp\{/)
    expect(cooked.source).toMatch(/animation:hbbd-fy \.15s ease-in 1 both/)
    // still raw 10 s after it was put on: on the fire until it is done
    const raw = pic(view('hb-0', { fire: { at: [[NOW - 10_000, 'cod']] } }, { steve: { act: 'idle' }, walk, strollFrom }))
    expect(raw.source).toMatch(/animation:hbbd-fd \.01s linear 1 both;animation-delay:20s/)
    // fishing (card 21): his visit's casts in the window, each a bite and a catch flying to him (the rod cast while its line
    // is out); the hotbar's frame on his rod
    const Lf = lay.find((q) => q.act === 'fish')!
    const fFrom = NOW - Lf.t1 - 1
    const fv = { t0: fFrom + Lf.t1, stop: 'fish', act: 'fish', k: 0, p: { casts: [[200, 'salmon', 1], [150, 'lilyPad', 1], [600, 'cod', 1]] } }
    const fishing = pic(view('hb-0', { visits: [fv] }, { steve: { act: 'idle' }, walk, strollFrom: fFrom }))
    expect(fishing.source.length).toBeLessThan(100_000)
    expect(fishing.source).toMatch(/id="hbbd-it-salmon"/)
    expect(fishing.source).toMatch(/id="hbbd-it-lilyPad"/)
    expect(fishing.source).not.toMatch(/id="hbbd-it-cod"/)
    expect(fishing.source).toMatch(/@keyframes hbbd-v\d+c1\{/)
    expect(JSON.stringify(fishing.hand)).toMatch(/fishingRod/)
    // the budget's steps: the cane, then his patch (only a wide window shows them); his places stay the same
    const noCane = pic(view('hb-0'), P0.source.length - 10)
    expect(noCane.held).toEqual(['world.cane'])
    const tight = pic(view('hb-0'), noCane.source.length - 10)
    expect(tight.held.slice(0, 2)).toEqual(['world.cane', 'world.patch'])
    expect(tight.source).not.toMatch(/id="hbbd-x-tile\.pumpkinSide"/)
    expect(tight.places!.spots!.patch).toEqual(p.spots!.patch)
  } finally {
    K.useTextures(null)
  }
})

test('his furnace at the house\'s left (its front lit while it smelts, out when its last item is done), his flower pot on his table, his mine right of the dig zone (covered, its tunnel open), the pond\'s floor his world has; a visit to his mine drawn from its own timeline, under the limit', () => {
  // (the made-up pack, with the mining and smelting cards' pictures)
  const more = ['furnaceFront', 'furnaceFrontOn', 'coalOre', 'ironOre', 'clay', 'sand', 'poppy', 'farmlandDry']
  const items = ['flowerPot', 'clayBall', 'brick', 'torch', 'rawIron', 'coal', 'bucket', 'ironIngot']
  const PACK4 = { ...PACK, sprites: { ...PACK.sprites, ...Object.fromEntries(more.map((n, i) => ['tile.' + n, noisy(16, 16, 700 + i)])), ...Object.fromEntries(items.map((n, i) => ['item.' + n, noisy(16, 16, 750 + i)])) } }
  K.useTextures(PACK4 as never)
  try {
    const view = (seed: string, inv: Record<string, unknown> = {}, w: Record<string, unknown> = {}) => ({ ...base, working: false, cache: { endedAt: NOW - 30_000, ttlS: 300, hit: 96 }, world: { ...base.world, seed, inv: { items: ITEMS_HELD, ate: null, table: true, ...inv }, ...w } }) as never
    const pic = (v: never, max?: number) => windowSvg(v, OPTS, { W: FRAME, H: 539, col: 390 }, max)!
    // the places: his mine's stand on the block right of the dig zone's kept columns, his furnace's at the house's left,
    // the pond's floor his world's seed gives (hb-0: a sand disk)
    const P0 = pic(view('hb-0')), L = P0.lay, p = P0.places!
    expect(L.mine).toBe(L.rightX + 80)
    expect(p.mine).toBe(L.mine + 4)
    expect(p.spots!.mine).toBe(L.mine)
    expect(p.spots!.furnace).toBe(L.home.house[0])
    expect(p.spots!.floor).toEqual(pondFloor('hb-0', 'plains'))
    expect(pondFloor('hb-0', 'snowy')).toBe(null)
    // the furnace he placed: unlit; lit while it smelts (3 raw iron put in 20 s ago: out in 10 s, a one-shot then)
    const f0 = pic(view('hb-0', { furnace: true }))
    expect(f0.source).toMatch(/id="hbbd-x-tile\.furnaceFront"/)
    expect(f0.source).not.toMatch(/furnaceFrontOn/)
    const f1 = pic(view('hb-0', { furnace: true, smelt: { t: NOW - 20_000, id: 'rawIron', n: 3, fuel: 'coal', f: 1 } }))
    expect(f1.source).toMatch(/id="hbbd-x-tile\.furnaceFrontOn"/)
    expect(f1.source).toMatch(/animation:hbbd-fo \.01s linear 1 both;animation-delay:10s/) // (K.tidyBody)
    expect(pic(view('hb-0', { furnace: true, smelt: { t: NOW - 40_000, id: 'rawIron', n: 3, fuel: 'coal', f: 1 } })).source).not.toMatch(/furnaceFrontOn/)
    // his flower pot with its poppy on the table
    expect(pic(view('hb-0', { pot: 'poppy' })).source).toMatch(/id="hbbd-x-item\.flowerPot"/)
    // his mine between visits: more cells in shadow (its steps and tunnel), its cover of dirt
    const shade = (s: string) => (s.match(/fill-opacity="\.62"/g) || []).length
    expect(shade(pic(view('hb-0', { mine: { n: 5, c: NOW - 30_000, cover: 'dirt' } })).source)).toBeGreaterThan(shade(P0.source))
    // a visit to it: the page's staircase from its own timeline, the ores it meets drawn, his pickaxe in the hotbar's frame
    const walk = { x0: p.home, x1: p.home, t0: NOW - 600_000, W: FRAME }
    const Lm = strollFor(walk, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs.find((q) => q.act === 'mine')!
    const mFrom = NOW - Lm.t1 - 1
    const cells = [[1, 0, 'top', 'dirt', 1], [2, 0, 'top', 'dirt', 1], [2, 1, 'under', 'dirt', 1], [3, 0, 'top', 'dirt', 1], [3, 1, 'under', 'dirt', 1], [3, 2, 'stone', 'cobble', 1], [4, 2, 'coalOre', 'coal', 1], [4, 3, 'ironOre', 'rawIron', 1]]
    const mv = { t0: mFrom + Lm.t1, stop: 'mine', act: 'mine', k: 0, p: { n: 0, n1: 1, cells, cover: 'dirt' } }
    const mining = pic(view('hb-0', { visits: [mv] }, { steve: { act: 'idle' }, walk, strollFrom: mFrom }))
    expect(mining.source.length).toBeLessThan(100_000)
    expect(mining.source).toMatch(/id="hbbd-x-tile\.ironOre"/)
    expect(mining.source).toMatch(/@keyframes hbbd-v\d+ip\{/)
    expect(JSON.stringify(mining.hand)).toMatch(/pickaxe-diamond/)
    // card 10: his farm on dry farmland until his water has made it moist; the water two blocks right of his crops, under
    // the lily pad he covered it with (or a slab in its upper half)
    expect(p.spots!.wet).toBe(L.home.compost[1])
    const dry = pic(view('hb-0', { farm: NOW - 60_000 })).source
    expect(dry).toMatch(/id="hbbd-fs-farmlandDry"/)
    expect(dry).not.toMatch(/id="hbbd-fs-farmland"/)
    const lily = pic(view('hb-0', { farm: NOW - 60_000, wet: { at: NOW - 200_000, cover: 'lilyPad' } })).source
    expect(lily).toMatch(/id="hbbd-fs-farmland"/)
    expect(lily).toMatch(/fill="#71C35C"/)
    expect(pic(view('hb-0', { farm: NOW - 60_000, wet: { at: NOW - 30_000, cover: 'slab' } })).source).toMatch(/viewBox="0 0 16 8"/)
    expect(pic(view('hb-0', { farm: NOW - 60_000, wet: { at: NOW - 30_000, cover: 'slab' } })).source).toMatch(/id="hbbd-fs-farmlandDry"/)
    // the budget's steps: his patch, then the pond's floor (only a wide window shows them; this made-up pack has no cane)
    // (nor a pumpkin picture: its patch draws nothing, so the floor goes too)
    const tight = pic(view('hb-0'), P0.source.length - 10)
    expect(tight.held).toEqual(['world.patch', 'world.floor'])
    expect(tight.source).not.toMatch(/fill="url\(#hbbd-txG-sand/)
    expect(tight.places!.spots!.floor).toEqual(p.spots!.floor)
  } finally {
    K.useTextures(null)
  }
})

test('one Steve at every moment of his stroll: at each visit\'s start and end, and each stay\'s, his figures switch at one instant (a step), never two of him nor one half drawn', () => {
  K.useTextures(PACK as never)
  try {
    const view = (seed: string, inv: Record<string, unknown> = {}, w: Record<string, unknown> = {}) => ({ ...base, working: false, cache: { endedAt: NOW - 30_000, ttlS: 300, hit: 96 }, world: { ...base.world, seed, inv: { items: ITEMS_HELD, ate: null, table: true, ...inv }, ...w } }) as never
    const pic = (v: never) => windowSvg(v, OPTS, { W: FRAME, H: 539, col: 390 })!
    const p = pic(view('hb-0')).places!
    const walk = { x0: p.home, x1: p.home, t0: NOW - 600_000, W: FRAME }
    const legs = strollFor(walk, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs
    // a stroll's on/off keyframes (opacity), by name: [[per cent, value]...]; a step holds each value to the next keyframe
    const keys = (src: string): Map<string, [number, number][]> => {
      const out = new Map<string, [number, number][]>()
      for (const m of src.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) {
        const pts: [number, number][] = []
        for (const k of m[2]!.matchAll(/([\d.,%\s]+)\{([^{}]*)\}/g)) { const o = /opacity:([\d.]+)/.exec(k[2]!); if (o) for (const q of k[1]!.split(',')) pts.push([parseFloat(q), Number(o[1])]) }
        if (pts.length) out.set(m[1]!, pts.sort((a, b) => a[0] - b[0]))
      }
      return out
    }
    const stepAt = (pts: [number, number][], q: number): number => { let v = pts[0]![1]; for (const [x, o] of pts) if (x <= q) v = o; return v }
    // his visits at the mine (stage 4), at his tree (stage 1), at his furnace (stage 4) and at the pond (stage 3), each
    // drawn mid-stay: the lap holds that visit and the next, his walks and his plain stays
    const cells = [[1, 0, 'top', 'dirt', 1], [2, 0, 'top', 'dirt', 1], [2, 1, 'under', 'dirt', 1], [3, 0, 'top', 'dirt', 1], [3, 1, 'under', 'dirt', 1], [3, 2, 'stone', 'cobble', 1], [4, 2, 'stone', 'cobble', 1], [4, 3, 'stone', 'cobble', 1]]
    const cases: [string, Record<string, unknown>, Record<string, unknown>][] = [
      ['mine', { n: 0, n1: 1, cells, cover: 'dirt' }, {}],
      ['chop', { logs: 5, drops: [['sapling', 1]], kind: 'oak', axe: 'axe-diamond' }, {}],
      ['craft', { in: 'rawIron', n: 2, fuel: 'coal', f: 1 }, { furnace: true }],
      ['fish', { casts: [[200, 'cod', 1], [300, 'salmon', 1]] }, {}],
    ]
    for (const [stop, vp, inv] of cases) {
      const L = legs.find((q) => q.act === stop)!
      const from = NOW - L.t1 - 2_000
      const act = stop === 'mine' ? 'mine' : stop === 'chop' ? 'fell' : stop === 'craft' ? 'smelt' : 'fish'
      const src = pic(view('hb-0', { ...inv, visits: [{ t0: from + L.t1, stop, act, k: 0, p: vp }] }, { steve: { act: 'idle' }, walk, strollFrom: from })).source
      const ks = keys(src)
      // his figures over the lap: walking, standing at a stay, his visits' own
      const figs = [...ks.keys()].filter((n) => n === 'hbbd-sv' || n === 'hbbd-vp' || /^hbbd-v\d+$/.test(n))
      expect(figs.filter((n) => /^hbbd-v\d+$/.test(n)).length).toBeGreaterThan(0)
      for (const n of figs) expect(src).toMatch(new RegExp(`animation:${n} [0-9.]+s step-end`))
      // inside a visit: what he holds, which way he faces, his walking figure for its walks: steps too
      for (const n of ks.keys()) if (/^hbbd-v\d+i(h\d+|wo|w\d+)$/.test(n)) expect(src).toMatch(new RegExp(`animation:${n} [0-9.]+s step-end`))
      // exactly one of him, fully drawn, at every switch and just either side of it
      const moments = [...new Set(figs.flatMap((n) => ks.get(n)!.map((q) => q[0])))]
      for (const m of moments) for (const q of [m - 0.0004, m, m + 0.0004]) {
        if (q < 0 || q >= 100) continue // (100% is the next lap's 0%)
        const on = figs.map((n) => stepAt(ks.get(n)!, q))
        expect(on.every((o) => o === 0 || o === 1)).toBe(true)
        expect(on.reduce((a, o) => a + o, 0)).toBe(1)
      }
    }
  } finally {
    K.useTextures(null)
  }
})

test('his animals on their ground past his mine\'s steps, each the game\'s own model (look/mobs.js); a visit\'s animal drawn by the visit alone, its coat changing at one instant; his wolf the game\'s wolf, sitting only when he tells it; under the limit', () => {
  // (the made-up pack with the mobs' whole textures, noise at their sizes)
  const mobs = { mCow: [64, 64], mChicken: [64, 32], mSheep: [64, 32], mLamb: [64, 32], mWolf: [64, 32], mCollar: [64, 32], mWoolW: [64, 32], mUnderW: [64, 32], mLambWoolW: [64, 32] } as const
  const PACK5 = { ...PACK, sprites: { ...PACK.sprites, ...Object.fromEntries(Object.entries(mobs).map(([n, [w, h]], i) => ['ent.' + n, noisy(w, h, 800 + i)])), 'item.shears': noisy(16, 16, 850) } }
  // the creatures' ground starts on his mine's column 4, past its steps (a hive or villager never stands over them)
  const L0 = windowLayout(FRAME, 539, 390)!
  expect(L0.free[0]).toBe(L0.mine + 4 * 8)
  expect(L0.pen).toEqual([L0.free[0], L0.free[0] + 11 * 8])
  K.useTextures(PACK5 as never)
  try {
    const view = (seed: string, inv: Record<string, unknown> = {}, w: Record<string, unknown> = {}) => ({ ...base, working: false, cache: { endedAt: NOW - 30_000, ttlS: 300, hit: 96 }, world: { ...base.world, seed, inv: { items: ITEMS_HELD, ate: null, ...inv }, ...w } }) as never
    const pic = (v: never, max?: number) => windowSvg(v, OPTS, { W: FRAME, H: 539, col: 390 }, max)!
    // a plains world: two chickens, two sheep, a cow, each on its spot facing its way; where he stands among them
    const P0 = pic(view('hb-0')), p = P0.places!
    expect(p.spots!.herd!.map(([k]) => k)).toEqual(['chicken', 'sheep', 'sheep', 'cow', 'chicken'])
    expect(p.spots!.herd!.every(([, x]) => x >= L0.pen[0] && x <= L0.pen[1])).toBe(true)
    expect(p.pen).toBe(L0.pen[0] + 5 * 8)
    // each drawn once, from its texture's cuts (two that look alike share them), its head looking about on a loop
    expect(P0.source).toMatch(/id="hbbd-x-mCow-/)
    expect(P0.source).toMatch(/id="hbbd-mob-sheep-L-white--a"/)
    expect((P0.source.match(/href="#hbbd-mob-sheep-L-white--a"/g) || []).length).toBe(2)
    expect(P0.source).not.toMatch(/ent\.wolfStand|ent\.wolfSit/)
    expect(P0.source.length).toBeLessThan(100_000)
    // a desert world has none of these animals: no ground for them, no stop
    const desert = ['hb-1', 'hb-2', 'hb-3', 'hb-4', 'hb-5', 'hb-6', 'hb-7', 'hb-8'].find((sd) => !pic(view(sd)).places!.spots!.herd)
    if (desert) expect(pic(view(desert)).places!.pen).toBeUndefined()
    // his stroll stops among them on his way from the range to his mine
    const walk = { x0: p.home, x1: p.home, t0: NOW - 600_000, W: FRAME }
    const legs = strollFor(walk, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs.map((q) => q.act)
    expect(legs.indexOf('pen')).toBe(legs.indexOf('mine') - 1)
    // card 27: the sheep he shears is drawn by his visit alone (its standing figure is not): woolly, then shorn at one
    // instant (step-end: never both coats); his wolf sits from his first use of it to his last
    const Lp = strollFor(walk, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs.find((q) => q.act === 'pen')!
    const from = NOW - Lp.t1 - 1
    const [, x2, f2] = p.spots!.herd![2]!
    const sv = { t0: from + Lp.t1, stop: 'pen', act: 'shear', k: 0, p: { a: { h: 2, j: 1, x: x2, f: f2, k: 'sheep', coat: 'white' }, n: 2 } }
    const shear = pic(view('hb-0', { visits: [sv], items: { ...ITEMS_HELD, shears: 1 } }, { steve: { act: 'idle' }, walk, strollFrom: from }))
    expect(shear.source.length).toBeLessThan(100_000)
    expect((shear.source.match(/href="#hbbd-mob-sheep-L-white--a"/g) || []).length).toBe(1)
    // (stops with the same values are written once, K.tidyCss: '0%,40%{opacity:1}')
    expect(shear.source).toMatch(/@keyframes hbbd-k\w+\{0%(,[\d.]+%)*\{opacity:1\}[\d.]+%(,[\d.]+%)*\{opacity:0\}/)
    expect(shear.source).toMatch(/\.hbbd-a\w+\{animation:hbbd-k\w+ [\d.]+s step-end /)
    expect(shear.source).toMatch(/@keyframes hbbd-ys\{/)
    expect(JSON.stringify(shear.hand)).toMatch(/shears/)
    // one figure of each at every moment: each switch of a figure, a facing or a coat is a step at its instant (never a
    // crossfade, never two of it half drawn)
    const kf = new Map([...shear.source.matchAll(/@keyframes (hbbd-k\w+)\{(.*?\})\}/g)].map((m) => [m[1]!, m[2]!]))
    let steps = 0
    for (const m of shear.source.matchAll(/(hbbd-k\w+) [\d.]+s (step-end|linear|cubic-bezier\([^)]*\))/g)) if (/opacity/.test(kf.get(m[1]!) ?? '')) { expect(m[2]).toBe('step-end'); steps++ }
    expect(steps).toBeGreaterThan(0)
    // Still: every animal standing as it is, nothing moves
    const still = windowSvg(view('hb-0'), { ...OPTS, motion: 'still' as const }, { W: FRAME, H: 539, col: 390 })!
    expect(still.source).not.toMatch(/@keyframes hbbd-k[0-9a-z]{5,}\{/)
  } finally {
    K.useTextures(null)
  }
  // without a pack: the mod's own flat drawing of each, the same parts
  const own = windowSvg(({ ...base, working: false, world: { ...base.world, seed: 'hb-0', inv: { items: ITEMS_HELD, ate: null } } }) as never, OPTS, { W: FRAME, H: 539, col: 390 })!
  expect(own.source).toMatch(/<rect x="[-\d.]+" y="[-\d.]+" width="[\d.]+" height="[\d.]+" fill="#3B2A20"\/>/)
})

test("the mobs are the page's models: their boxes, pivots and rest turns; the game's walk (each leg cos(0.6662 x its walk) x 1.4 x its amount, diagonal pairs together, a baby's three times as fast); the wolf's sitting pose; drawn as keyframes at the swing's turns", () => {
  // (and the zombie, the game's humanoid model)
  // (and the chick, the game's baby chicken model)
  expect(Object.keys(MOBS.MODELS)).toEqual(['cow', 'sheep', 'lamb', 'chicken', 'chick', 'wolf', 'bee', 'zombie'])
  expect(MOBS.MODELS.cow.parts.map((p) => [p.n, p.boxes.length])).toEqual([['head', 4], ['body', 2], ['rh', 1], ['lh', 1], ['rf', 1], ['lf', 1]])
  expect(MOBS.MODELS.sheep.parts.find((p) => p.n === 'body')!.rx).toBe(90)
  // a cow walking: the game's 0.2 movement speed, about 1.7 blocks a second; its legs' amount 4 x the blocks a tick
  expect(Math.abs((MOBS.mobStep(0.2) * 20) - (1.73))).toBeLessThan(0.01)
  const P = MOBS.mobPose('cow', { pos: 0, amt: 0.5 })
  expect(Math.abs((P.rh!.rx) - (0.7))).toBeLessThan(1e-6)
  expect(Math.abs((P.lf!.rx) - (0.7))).toBeLessThan(1e-6)
  expect(Math.abs((P.lh!.rx) - (-0.7))).toBeLessThan(1e-6)
  // the wolf told to sit: mane 72 degrees, body 45, hind legs folded under (270), front legs 333 (WolfModel.setSittingPose)
  const W = MOBS.mobPose('wolf', { sit: true })
  expect([W.mane!.rx, W.body!.rx, W.rh!.rx, W.rf!.rx].map((r) => Math.round((r * 180) / Math.PI))).toEqual([72, 45, 270, 333])
  // a stride's swing as two keyframes a stride (eased the sine way), the diagonal legs sharing one rule
  const d = new K.Defs('t')
  const fig = MOBS.wolfFigure(d, 't', 't-m', 0, true, 'R', 'walk')
  const rules = (d as unknown as { css: string[] }).css.filter((c) => /@keyframes/.test(c))
  const legs = rules.filter((c) => /rotate\(-?6\d\.\d+deg\)/.test(c))
  expect(legs.length).toBe(2)
  for (const r of legs) expect((r.match(/%\{/g) || []).length).toBeLessThanOrEqual(5)
  expect(rules.join('') + fig).not.toMatch(/steps\(/)
  // a lamb's legs run three times as fast for its walk
  const lamb = MOBS.strideOf('lamb'), sheep = MOBS.strideOf('sheep')
  expect(Math.abs((sheep.ms / lamb.ms) - (3))).toBeLessThan(1e-6)
})

test('card 32 and what reaches his app: the bee nest on his tree\'s west side at its row (no leaf there), its honey front once full, his campfire under it; the band and the pictures give the look the same view of his inventory (inv-view.js), every stage\'s things drawn from it', () => {
  const more = ['nestFront', 'nestFrontHoney', 'furnaceFront', 'furnaceFrontOn', 'farmlandDry', 'stem3']
  const PACKN = { ...PACK, sprites: { ...PACK.sprites, ...Object.fromEntries(more.map((n, i) => ['tile.' + n, noisy(16, 16, 900 + i)])), 'item.campfire': noisy(16, 16, 950), 'item.flowerPot': noisy(16, 16, 951) } }
  K.useTextures(PACKN as never)
  try {
    // his inventory as the band hands it to the look (one function: the app's band and the offline pictures alike)
    const full = { items: { ...ITEMS_HELD }, ate: null, tree: null, farm: NOW - 60_000, crowned: [], planted: null, boost: 0, table: true, chest: {}, compost: 3, grownAt: null, fboost: [0, 0], garden: { g1: 'poppy' }, cane: NOW - 60_000, bush: null, picked: [], meal: null,
      fire: { at: [[NOW - 40_000, 'cod']] }, cake: 2, patch: { wild: NOW - 600_000, t: NOW - 300_000, b: 0 }, furnace: true, smelt: { t: NOW - 5_000, id: 'rawIron', n: 3, fuel: 'coal', f: 1 }, mine: { n: 3, c: NOW - 30_000, cover: 'dirt' }, pot: 'poppy', floor: 1,
      wet: { at: NOW - 600_000, cover: 'lilyPad' }, herd: { s: [['red', 0, 0], ['white', 0, 0]], bred: null }, nest: { r: 2, bees: 3, t: NOW - 3_600_000, fire: true } }
    const iv = invViewOf(full, [], { wood: 'oak', seed: 'hb-0' })
    for (const k of INV_VIEW_KEYS) expect(k in iv).toBe(true)
    const v = (inv: Record<string, unknown>) => ({ ...base, working: false, world: { ...base.world, seed: 'hb-0', inv } }) as never
    const pic = windowSvg(v(iv), OPTS, { W: FRAME, H: 539, col: 390 })!
    const p = pic.places!
    // every stage's things his inventory holds reach the picture: the campfire (card 17), the cake (20), the pumpkin
    // patch's stem (15), the furnace lit (23), the flower pot (25), the farm's water (10), his sheep dyed red (28),
    // the nest full of honey with his campfire under it (32)
    for (const n of ['x-item.campfire', 'x-tile.furnaceFrontOn', 'x-item.flowerPot', 'x-tile.nestFrontHoney', 'mob-sheep-L-red-']) expect(pic.source).toContain(n)
    expect(p.spots!.nest).toEqual({ x: p.spots!.trunk! - 8, r: 2 })
    // emptied, its plain front; no campfire under it, none drawn
    const empty = windowSvg(v({ ...iv, nest: { r: 2, bees: 3, t: NOW - 1_000, fire: false } }), OPTS, { W: FRAME, H: 539, col: 390 })!
    expect(empty.source).toContain('x-tile.nestFront"')
    expect(empty.source).not.toContain('x-tile.nestFrontHoney')
    // a visit taking its honey: the nest drawn by it (full, then empty at his use), two of its bees about it; under the limit
    const walk = { x0: p.home, x1: p.home, t0: NOW - 600_000, W: FRAME }
    const Lc = strollFor(walk, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs.find((q) => q.act === 'chop')!
    const from = NOW - Lc.t1 - 1
    const hv = { t0: from + Lc.t1, stop: 'chop', act: 'honey', k: 0, p: { tool: 'shears' } }
    const honey = windowSvg(({ ...base, working: false, cache: { endedAt: NOW - 30_000, ttlS: 300, hit: 96 }, world: { ...base.world, seed: 'hb-0', inv: invViewOf({ ...full, items: { ...ITEMS_HELD, shears: 1 } }, [hv], { wood: 'oak', seed: 'hb-0' }), steve: { act: 'idle' }, walk, strollFrom: from } }) as never, OPTS, { W: FRAME, H: 539, col: 390 })!
    expect(honey.source.length).toBeLessThan(100_000)
    expect(honey.source).toContain('x-tile.nestFront"')
    expect(honey.source).toContain('x-tile.nestFrontHoney')
    expect(JSON.stringify(honey.hand)).toMatch(/shears/)
  } finally {
    K.useTextures(null)
  }
})

test('the sky\'s savings hold: a sun, moon, stars or glow more than 20 minutes off is left out, one sooner kept; a picture whose sky moves is drawn again at 10 minutes old (the refresh), so it never runs past what it holds; Still draws the sky as it is', () => {
  expect(SKY_REDRAW_MS).toBeLessThan(SKY_SOON_MS)
  const at = (resetIn: number) => ({ ...base, five: { left: 30, resetMs: NOW + resetIn, resetLabel: 'x' }, world: { ...base.world, seed: 'hb-0', inv: { items: ITEMS_HELD, ate: null } } }) as never
  const moon = (src: string) => /href="#hbbd-m-moon|x-sky\.moon/.test(src)
  // the moon rises at the session's last half hour: 2 hours before the reset it is far off, 40 minutes before it is near
  expect(moon(windowSvg(at(2 * 3600_000), OPTS, { W: FRAME, H: 539, col: 390 })!.source)).toBe(false)
  expect(moon(windowSvg(at(40 * 60_000), OPTS, { W: FRAME, H: 539, col: 390 })!.source)).toBe(true)
  // the redraw: a moving sky 10 minutes after its picture, none before, none for Still (its sky is as it was drawn)
  expect(skyRedrawDue(at(2 * 3600_000), { motion: 'lively' }, NOW, NOW - SKY_REDRAW_MS)).toBe(true)
  expect(skyRedrawDue(at(2 * 3600_000), { motion: 'lively' }, NOW, NOW - SKY_REDRAW_MS + 1_000)).toBe(false)
  expect(skyRedrawDue(at(2 * 3600_000), { motion: 'still' }, NOW, NOW - SKY_REDRAW_MS)).toBe(false)
  // (Still: no frames, so nothing is left out for later: a moon up now is drawn, as before)
  expect(moon(windowSvg(at(10 * 60_000), { ...OPTS, motion: 'still' as const }, { W: FRAME, H: 539, col: 390 })!.source)).toBe(true)
})

test('his path, his fence, his signal fire, his painting, his torches, his jack o\'lantern and his lantern drawn as his inventory has them, their light only in the dark; a zombie at night the game\'s humanoid model, its arms raised, red at each hit, one of it and one of him at every moment; his walk to his bed; his spyglass at the moon; under the limit', () => {
  const tiles = ['dirtPath', 'hayBaleSide', 'jackOLantern', 'carvedPumpkin', 'pumpkinSide']
  const items = ['lantern', 'torch', 'campfire', 'ironSword', 'fence', 'spyglass', 'rottenFlesh']
  const PACK6 = { ...PACK, sprites: { ...PACK.sprites, ...Object.fromEntries(tiles.map((n, i) => ['tile.' + n, noisy(16, 16, 960 + i)])), ...Object.fromEntries(items.map((n, i) => ['item.' + n, noisy(16, 16, 980 + i)])),
    'paint.kebab': noisy(16, 16, 990), 'ent.poof': noisy(8, 8, 991), 'ent.mZombie': noisy(64, 64, 992), 'ent.spyglassTube': noisy(12, 2, 993) } }
  K.useTextures(PACK6 as never)
  try {
    const FULL = { rows: ['..lll..', '.lpppl.', '.pgpgp.', '.ppDpp.', '.lpdpl.'], built: 22 }
    const NIGHT = { five: { left: 15, resetMs: NOW + 0.6 * 3_600_000, resetLabel: 'x', day: 'moon' } }
    const all = { path: 3, fence: 11, signal: NOW - 600_000, painting: ['kebab', 5, 4], torches: 7, jack: NOW - 600_000, lamp: NOW - 300_000, post: true }
    const inv0 = { items: { ...ITEMS_HELD }, ate: null, table: true, chest: {}, compost: 0, furnace: true, fire: { at: [] } }
    const view = (inv: Record<string, unknown>, sky: Record<string, unknown> = {}, w: Record<string, unknown> = {}, visits: unknown[] = []) => ({ ...base, ...sky, working: false, cache: { endedAt: NOW - 30_000, ttlS: 300, hit: 96 }, world: { ...base.world, seed: 'hb-0', house: FULL, inv: invViewOf({ ...inv0, ...inv } as never, visits, { wood: 'oak', seed: 'hb-0' }), ...w } }) as never
    const pic = (v: never) => windowSvg(v, OPTS, { W: FRAME, H: 539, col: 390 })!
    // the places of the building and night cards, the window's
    const L0 = windowLayout(FRAME, 539, 390)!
    const day = pic(view(all)), p = day.places!, six = p.spots!.six!
    expect(six.path).toEqual([L0.home.house[1], L0.home.house[1] + 8, L0.home.house[1] + 16])
    expect([six.jack, six.signal, six.lamp, six.torch!.farm, six.torch!.trench]).toEqual([L0.home.house[1], L0.home.creeper[0], L0.pen[0], L0.home.compost[1] + 8, L0.rightX - 8])
    expect(six.fence).toEqual(Array.from({ length: 11 }, (_, i) => L0.pen[0] + i * 8))
    expect(six.wall!.cells.length).toBe(21)
    // all of it drawn from his inventory, in the day without its light
    for (const n of ['x-tile.dirtPath', 'x-tile.hayBaleSide', 'x-item.campfire', 'x-paint.kebab', 'x-item.torch', 'x-tile.jackOLantern', 'x-item.lantern']) expect(day.source).toContain(n)
    expect(day.source).toMatch(/@keyframes hbbd-sg\{/)
    expect(day.source).not.toContain('hbbd-glow6')
    expect(day.source.length).toBeLessThan(100_000)
    // none of it with none of it in his inventory
    const bare = pic(view({}))
    for (const n of ['x-tile.dirtPath', 'x-paint.kebab', 'x-tile.jackOLantern', 'x-item.lantern', 'hbbd-sg']) expect(bare.source).not.toContain(n)
    // at night: his lights glow over the night's veil, and the moon over the chat column is not drawn for nothing
    const night = pic(view(all, NIGHT))
    expect(night.source).toContain('hbbd-glow6')
    expect((night.source.match(/url\(#hbbd-glow6\)/g) || []).length).toBe(5)
    expect(night.places!.sky!.night.some(([a, b]) => a <= NOW && NOW < b)).toBe(true)
    expect(night.source).not.toContain('hbbd-bodies')
    expect(night.source.length).toBeLessThan(100_000)
    // the stars: one stroke a pixel wide, each a move from the last
    expect(night.source).toMatch(/<path id="hbbd-stars" d="M\d+ [\d.]+h1m-?\d+ -?\d+h1/)
    // card 43: a zombie at night at his animals: the game's humanoid model from its texture (its far arm the near one's
    // mirror), its arms raised 120 degrees; a copy under the red filter shown only at its hits; it tips over, then is gone
    const walk = { x0: p.home, x1: p.home, t0: NOW - 600_000, W: FRAME }
    const Lp = strollFor(walk, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs.find((q) => q.act === 'pen')!
    const from = NOW - Lp.t1 - 1
    const zv = { t0: from + Lp.t1, stop: 'pen', act: 'zombie', k: 0, p: { flesh: 2 } }
    const z = pic(view({ ...all, items: { ...ITEMS_HELD, ironSword: 1 } }, NIGHT, { steve: { act: 'idle' }, walk, strollFrom: from }, [zv]))
    expect(z.source.length).toBeLessThan(100_000)
    expect(z.source).toMatch(/id="hbbd-x-mZombie-/)
    expect(z.source).toMatch(/rotate\(-120\)|rotate\(-1[12]\d(\.\d+)?deg\)/)
    expect((z.source.match(/filter="url\(#hbbd-hurtf3\)"/g) || []).length).toBe(1)
    expect(z.source).toMatch(/@keyframes hbbd-zr\w+\{0%(,[\d.]+%)*\{opacity:0\}/) // (equal stops written once)
    expect(z.source).toMatch(/animation:hbbd-zr\w+ [\d.]+s step-end/)
    // (its own figure hidden while the red one shows: one of it at every moment)
    expect(z.source).toMatch(/@keyframes hbbd-zr\w+o\{0%(,[\d.]+%)*\{opacity:1\}/)
    expect(z.source).toMatch(/animation:hbbd-zr\w+o [\d.]+s step-end/)
    expect(z.source).toMatch(/@keyframes hbbd-zd\d+\{/)
    expect(JSON.stringify(z.hand)).toMatch(/ironSword/)
    // one of him at every moment of the lap (his figures switch at one instant), as at every visit
    const keys = new Map([...z.source.matchAll(/@keyframes (hbbd-(?:sv|vp|v\d+))\{((?:[^{}]*\{[^{}]*\})*)\}/g)].map((m) => [m[1]!, [...m[2]!.matchAll(/([\d.,%\s]+)\{opacity:([\d.]+)\}/g)].flatMap((k) => k[1]!.split(',').map((q) => [parseFloat(q), Number(k[2])] as [number, number])).sort((a, b) => a[0] - b[0])]))
    const at = (pts: [number, number][], q: number) => { let v = pts[0]![1]; for (const [x, o] of pts) if (x <= q) v = o; return v }
    const moments = [...new Set([...keys.values()].flatMap((pts) => pts.map((q) => q[0])))]
    for (const m of moments) for (const q of [m - 0.0004, m + 0.0004]) if (q > 0 && q < 100) expect([...keys.values()].reduce((a, pts) => a + at(pts, q), 0)).toBe(1)
    // card 41: at night, at a look of his stroll, his spyglass at his eye toward the moon, the scope's view beside him
    const Ll = strollFor(walk, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs.find((q) => q.act === 'look')!
    const spy = pic(view({ ...all, items: { ...ITEMS_HELD, spyglass: 1 } }, NIGHT, { steve: { act: 'idle' }, walk, strollFrom: NOW - Ll.t1 - 1 }))
    expect(spy.source).toContain('<circle r="9" fill="#05081A"')
    expect(spy.source).toContain('x-ent.spyglassTube')
    expect(JSON.stringify(spy.hand)).toMatch(/spyglass/)
    expect(pic(view({ ...all, items: { ...ITEMS_HELD, spyglass: 1 } }, {}, { steve: { act: 'idle' }, walk, strollFrom: NOW - Ll.t1 - 1 })).source).not.toContain('<circle r="9" fill="#05081A"')
    // card 40: at night, 2 minutes after the turn, he walks from his stroll to his bed, uses it and lies down
    const bed = pic(({ ...base, ...NIGHT, working: false, cache: { endedAt: NOW - 120_500, ttlS: 300, hit: 96 }, world: { ...base.world, seed: 'hb-0', house: FULL, inv: invViewOf({ ...inv0, ...all } as never, [], { wood: 'oak', seed: 'hb-0' }), steve: { act: 'idle' }, walk, strollFrom: NOW - 40_000 } }) as never)
    expect(bed.source).toMatch(/@keyframes hbbd-bx\{/)
    expect(bed.source).toMatch(/animation:hbbd-bl [\d.]+s step-end/)
    expect(bed.places!.stroll).toBe(false)
    // and as it comes, the band is drawn again then
    const before = pic(({ ...base, ...NIGHT, working: false, cache: { endedAt: NOW - 60_000, ttlS: 300, hit: 96 }, world: { ...base.world, seed: 'hb-0', house: FULL, inv: invViewOf({ ...inv0, ...all } as never, [], { wood: 'oak', seed: 'hb-0' }), steve: { act: 'idle' }, walk, strollFrom: NOW - 50_000 } }) as never)
    expect(before.places!.bedAt).toBe(NOW - 60_000 + 120_000)
  } finally {
    K.useTextures(null)
  }
})

test('leftovers: a zombie\'s orbs flying to him and its rare drop; an egg he throws, its bits, a chick (the game\'s baby chicken model) standing among his animals and grown into a chicken; the nearest far tree on his home side felled by his visit and gone after; one of him at every moment; under the limit', () => {
  const mobs = { mCow: [64, 64], mChicken: [64, 32], mSheep: [64, 32], mLamb: [64, 32], mWolf: [64, 32], mCollar: [64, 32], mWoolW: [64, 32], mUnderW: [64, 32], mLambWoolW: [64, 32], mZombie: [64, 64], mChick: [16, 16], orb0: [16, 16], orb1: [16, 16] } as const
  const items = ['egg', 'carrot', 'rottenFlesh', 'ironSword', 'sapling', 'stick']
  const PACKL = { ...PACK, sprites: { ...PACK.sprites, ...Object.fromEntries(Object.entries(mobs).map(([n, [w, h]], i) => ['ent.' + n, noisy(w, h, 1100 + i)])), ...Object.fromEntries(items.map((n, i) => ['item.' + n, noisy(16, 16, 1150 + i)])), 'ent.poof': noisy(8, 8, 1170) } }
  K.useTextures(PACKL as never)
  try {
    const view = (inv: Record<string, unknown> = {}, w: Record<string, unknown> = {}, sky: Record<string, unknown> = {}) => ({ ...base, ...sky, working: false, cache: { endedAt: NOW - 30_000, ttlS: 300, hit: 96 }, world: { ...base.world, seed: 'hb-0', inv: { items: ITEMS_HELD, ate: null, table: true, ...inv }, ...w } }) as never
    const pic = (v: never) => windowSvg(v, OPTS, { W: FRAME, H: 539, col: 390 })!
    const P0 = pic(view()), p = P0.places!, L0 = windowLayout(FRAME, 539, 390)!
    const walk = { x0: p.home, x1: p.home, t0: NOW - 600_000, W: FRAME }
    const legs = strollFor(walk, p, { z: null, blocks: {}, tier: 'diamond' }, 0).legs
    const at = (stop: string, ago = 1) => { const L = legs.find((q) => q.act === stop)!; return { L, from: NOW - L.t1 - ago } }
    // the chicks' spots right of his right chicken; the far trees on his home side, nearest first, as the far ground has them
    expect(p.spots!.chicks).toEqual([10.6, 10.9, 10.35, 11.15].map((b) => L0.pen[0] + b * 8))
    expect(p.spots!.far).toEqual(farTrees('hb-0', L0.near, FRAME).home.slice(0, 8))
    // card 43: the zombie's three orbs (the game's pictures of 3 and of 1), each keyed over its own short life, and its
    // carrot popping out at its death; one of him at every moment; under the limit at night
    const NIGHT = { five: { left: 15, resetMs: NOW + 0.6 * 3_600_000, resetLabel: 'x', day: 'moon' } }
    const z = at('pen', 6_000)
    const zv = { t0: z.from + z.L.t1, stop: 'pen', act: 'zombie', k: 0, p: { flesh: 2, rare: 'carrot' } }
    const zs = pic(view({ items: { ...ITEMS_HELD, ironSword: 1 }, visits: [zv] }, { steve: { act: 'idle' }, walk, strollFrom: z.from }, NIGHT))
    expect((zs.source.match(/href="#hbbd-x-ent\.orb1"/g) || []).length).toBe(1)
    expect((zs.source.match(/href="#hbbd-x-ent\.orb0"/g) || []).length).toBe(2)
    // (K.tidyCss writes translate(x,0) as translate(x))
    expect(zs.source).toMatch(/@keyframes hbbd-v\d+it\d+\{0%\{transform:translate\(0px\)\}[\d.]+%\{transform:translate\(-?[\d.]+px(,-?[\d.]+px)?\)\}/)
    expect(zs.source).toMatch(/id="hbbd-it-carrot"/)
    expect(zs.source.length).toBeLessThan(100_000)
    // (no pack: the orb is a small green-yellow square of its own size)
    K.useTextures(null)
    expect(pic(view({ items: { ...ITEMS_HELD, ironSword: 1 }, visits: [zv] }, { steve: { act: 'idle' }, walk, strollFrom: z.from }, NIGHT)).source).toMatch(/fill="#C8F03C"/)
    K.useTextures(PACKL as never)
    // card 31: the egg in flight, its bits as it breaks (the shared keyframes), the chick there from then: its picture the
    // baby chicken's own texture, cut onto its model
    const e = at('pen', 2_000)
    const ev = { t0: e.from + e.L.t1, stop: 'pen', act: 'egg', k: 0, p: { spots: p.spots!.chicks, chicks: 1, lh: 5, left: 2 } }
    const es = pic(view({ items: { ...ITEMS_HELD, egg: 3 }, visits: [ev] }, { steve: { act: 'idle' }, walk, strollFrom: e.from }))
    expect(es.source).toMatch(/id="hbbd-it-egg"/)
    expect(es.source).toMatch(/@keyframes hbbd-es\{/)
    expect((es.source.match(/animation:hbbd-es /g) || []).length).toBe(8)
    expect(es.source).toMatch(/id="hbbd-x-mChick-/)
    expect(JSON.stringify(es.hand)).toMatch(/egg/)
    expect(es.source.length).toBeLessThan(100_000)
    // his chick standing among his animals (no look loop: it has no head of its own), a chicken once 20 minutes old
    const herd = (ago: number) => ({ herd: { s: [['white', 0, 0], ['white', 0, 0]], bred: null, c: [NOW - ago] } })
    const young = pic(view(herd(60_000))).source, grown = pic(view(herd(25 * 60_000))).source
    expect(young).toMatch(/id="hbbd-mob-chick-R---a"/)
    expect(grown).not.toMatch(/mob-chick-/)
    expect((grown.match(/href="#hbbd-mob-chicken-R---a"/g) || []).length).toBe((P0.source.match(/href="#hbbd-mob-chicken-R---a"/g) || []).length + 1)
    // the far trees: the nearest he felled is gone; while his visit fells it, the visit draws it, the far ground does not
    const uses = (s: string) => (s.match(/href="#hbbd-fartree"/g) || []).length
    const BARE = { tree: NOW - 3_600_000, planted: null }
    const n0 = uses(pic(view(BARE)).source)
    expect(n0).toBeGreaterThan(1)
    expect(uses(pic(view({ ...BARE, far: 1 })).source)).toBe(n0 - 1)
    const c = at('chop', 3_000)
    const fv = { t0: c.from + c.L.t1, stop: 'chop', act: 'farfell', k: 0, p: { x: p.spots!.far![0], i: 0, drops: [['sapling', 1]], kind: 'oak', axe: 'axe-diamond' } }
    const fs = pic(view({ ...BARE, visits: [fv] }, { steve: { act: 'idle' }, walk, strollFrom: c.from }))
    expect(uses(fs.source)).toBe(n0 - 1)
    expect(fs.source.length).toBeLessThan(100_000)
    // one of him at every moment of the lap with each of these visits drawn (his figures switch at one instant)
    const keys = (src: string): Map<string, [number, number][]> => {
      const out = new Map<string, [number, number][]>()
      for (const m of src.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)) {
        const pts: [number, number][] = []
        for (const k of m[2]!.matchAll(/([\d.,%\s]+)\{([^{}]*)\}/g)) { const o = /opacity:([\d.]+)/.exec(k[2]!); if (o) for (const q of k[1]!.split(',')) pts.push([parseFloat(q), Number(o[1])]) }
        if (pts.length) out.set(m[1]!, pts.sort((a, b) => a[0] - b[0]))
      }
      return out
    }
    const stepAt = (pts: [number, number][], q: number): number => { let v = pts[0]![1]; for (const [x, o] of pts) if (x <= q) v = o; return v }
    for (const src of [zs.source, es.source, fs.source]) {
      const ks = keys(src), figs = [...ks.keys()].filter((n) => n === 'hbbd-sv' || n === 'hbbd-vp' || /^hbbd-v\d+$/.test(n))
      for (const n of figs) expect(src).toMatch(new RegExp(`animation:${n} [0-9.]+s step-end`))
      const moments = [...new Set(figs.flatMap((n) => ks.get(n)!.map((q) => q[0])))]
      for (const m of moments) for (const q of [m - 0.0004, m, m + 0.0004]) {
        if (q < 0 || q >= 100) continue
        expect(figs.reduce((a, n) => a + stepAt(ks.get(n)!, q), 0)).toBe(1)
      }
    }
  } finally {
    K.useTextures(null)
  }
})
