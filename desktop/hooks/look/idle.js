// What Steve does at each stop of his stroll while Claude is quiet
// Pure ES module, shared by the hooks (inventory.ts:
// which activity a visit is, from what he really holds, and what it takes and gives) and the look (world.js: how he
// moves, drawn as CSS keyframes). Nothing here reads or writes state.
//
// A visit is { t0, stop, act, p }: when its stay began (epoch ms), the stop ('chop', 'craft', 'compost', 'fish'...), the
// activity picked there, and its parameters (how many logs, what drops, what he crafts...). visitPlan(visit, place)
// turns it into a timeline in ms from t0: Steve's segments (the page's engine: walk, mine, swing, idle, climb, tread,
// ride, with his hand and his head's look), the things around him (blocks shown for a while, cracks, drops that pop,
// bob and fly into him, the chest's lid, the crafting window, the boat), the hotbar's hand at each moment, and the
// inventory's changes (ops) at their moments. The same visit gives the same plan, so a picture drawn again mid-visit
// carries on where it was (every keyframe is phased by now - t0).
//
// The game's facts (minecraft.wiki unless marked): a log breaks in 0.4 s with a diamond axe (0.35 s netherite); a block
// breaks, then 5 ticks pass before the next; an item dropped lies 0.5 s before it can be picked up; one arm swing is 6
// ticks; leaves drop a sapling 1 in 20, sticks 1 in 50 (1 or 2), an oak's an apple 1 in 200; bone meal grows a sapling
// one stage 45% of the time, a sapling has two; a composter's layer: seeds and saplings 30%, wheat and apples 65%, 7
// layers, ready 1 s after the 7th; a chest's lid turns 90 degrees on its back hinge in 10 ticks, eased 1 - (1 - t)^3;
// a ladder is climbed at about 2.35 blocks a second [likely]; surface swimming 2.20 blocks a second, sprint-swimming 3.92.
import * as K from './kit.js'
import { breakMs, fallMs, toolFor } from './ground.js'
import { mobPxMs } from './mobs.js'

export const B = 8, TICK = 50
/** Walking: 4.317 blocks a second (px per ms); one full walk cycle covers 2.36 blocks. */
export const SPEED = (4.317 * B) / 1000
const STRIDE = 2.36 * B
/** Up a ladder: about 2.35 blocks a second [likely]; surface swimming 2.20 (minecraft.wiki: Swimming). */
export const CLIMB = (2.35 * B) / 1000
export const TREAD = (2.2 * B) / 1000
/** One arm swing with a tool in hand, tick by tick (0.3 s); held mining restarts it every 4 ticks [likely]. */
const SWING = [18, 102, 84, 61, 47, 33, 18]
const MINE = [18, 102, 84, 61, 18]
/** A boat rowed across still water, px per ms (about 5.6 blocks a second; the game's top speed on water is about 8). */
const ROW = 0.045
/** How long he stays at each stop of his stroll (look/walk.js stroll), ms. (the farm keeps its 9 s; the
 *  garden by the house, the window's, is a stop of its own. Stage 3, card 21: the pond's 37 s, so the game's longest
 *  wait for a bite, 34 s from the cast, fits; it was 12 s. Stage 4, card 22: his mine by the dig zone, 15 s: its longest
 *  visit (13.8 s), down the steps to the far end of its tunnel and back, fits.) */
export const STAY = { chop: 13_000, craft: 7_000, compost: 7_000, fish: 37_000, farm: 9_000, garden: 10_000, mine: 15_000, pen: 13_000 }
/** (card 11): bone meal grows a crop 2 to 5 stages a use (minecraft.wiki: Bone Meal). */
export const BONE_CROP = [2, 5]
/** (card 12): bone meal on a grass block brings up short grass, and a flower one time in 8 (the game's
 *  GrassBlock: a flower feature 1 in 8, else short grass) [likely: the game's code]; on the cells beside the one it is
 *  used on, something comes up most of the time (its 128 tries spread round it) [unsure: our 3 in 4]. */
export const BONE_FLOWER = 1 / 8, BONE_NEAR = 0.75
/** (card 21): the bobber's flight to the water after the cast (the page's 0.6 s [unsure]), his reaction to a
 *  bite (6 ticks [unsure]; the game gives 1 to 2 s), the catch's flight to him (the page's 0.45 s). */
const CAST_MS = 600, REACT_MS = 300, CATCH_MS = 450
/** (card 17): a campfire cooks each item in 600 ticks, up to four at once (minecraft.wiki: Campfire); an item
 *  lying on the ground is gone after 6,000 ticks (minecraft.wiki: Item (entity)). What it cooks: his raw fish. */
export const COOK_MS = 30_000, DESPAWN_MS = 300_000
export const COOKED = { cod: 'cookedCod', salmon: 'cookedSalmon' }
/** a furnace smelts an item in 200 ticks, 10 s (minecraft.wiki: Furnace); a piece of fuel smelts coal and
 *  charcoal 8 items, a log or planks 1.5 (minecraft.wiki: Fuel); what each input becomes (minecraft.wiki: Smelting: raw
 *  ores into ingots, a log into charcoal, a clay ball into a brick, sand into glass, cobblestone into stone). */
export const SMELT_MS = 10_000
export const burnsOf = (id) => (id === 'coal' || id === 'charcoal' ? 8 : /^(log|planks)/.test(String(id)) ? 1.5 : 0)
export const SMELTS = { rawIron: 'ironIngot', rawGold: 'ingot', rawCopper: 'copperIngot', clayBall: 'brick', sand: 'glass', redSand: 'glass', cobble: 'stone' }
export const smeltOf = (id) => SMELTS[id] || (/^log/.test(String(id)) ? 'charcoal' : null)
/** (card 22): the block an ore drop comes from (look/items: the trench's rolls, inventory.ts ORES; the
 *  amethyst shards a geode's cluster's). */
export const ORE_TILE = { coal: 'coalOre', rawIron: 'ironOre', rawCopper: 'copperOre', rawGold: 'goldOre', amethystShard: 'amethystCluster' }
/** (card 22): his mine by the dig zone runs this many columns past the foot of its staircase at most (its
 *  tunnel ends where a 1915-wide window does: beyond, no one sees it). */
export const MINE_MAX = 12
/** The deepest floor Steve stands on, in blocks under the ground's top: his mine's tunnel (its rows 2 and 3 under the top
 *  block, mineCells); his trench is 3 (look/ground.js NROW - 1). The window world shows this much ground and half a block
 *  more (look/world.js WIN.foot), so he shows whole wherever he digs. */
export const DIG_DEEPEST = 4
/** (card 22): the cells a visit to his mine breaks, as [column, row] from his stand's column (row 0 the
 *  ground's top block, 1 the one under it, 2 and 3 the stone): with no mine yet, the page's staircase, three steps down,
 *  each with the room his head needs, and the two blocks in front of its foot; then, each visit, the room over the next
 *  step (once) and the tunnel at that foot, two blocks high, a column a visit (each one's blocks and moves cost the
 *  picture: look/world.js), MINE_MAX at most. n: the tunnel's
 *  columns dug before. Returns the cells and the tunnel's columns after. Pure. */
export function mineCells(n) {
  if (!(n > 0)) return { cells: [[1, 0], [2, 0], [2, 1], [3, 0], [3, 1], [3, 2], [4, 2], [4, 3]], n1: 1 }
  const cells = n === 1 ? [[4, 1]] : []
  let k = n
  if (k < MINE_MAX) { cells.push([4 + k, 2], [4 + k, 3]); k++ }
  return { cells, n1: k }
}
/** The cells of his mine that stand open between his visits (its staircase under the cover, the tunnel), n its tunnel's
 *  columns; web (webCol): once his tunnel reaches the old mineshaft's corridor, the corridor's column (open air, its
 *  cobweb in it until he cuts it). Pure. */
export function mineOpen(n, web = null) {
  if (!(n > 0)) return []
  const out = [[2, 1], [3, 1], [3, 2], [4, 2], [4, 3]]
  if (n > 1) out.push([4, 1])
  for (let c = 5; c <= 3 + n; c++) out.push([c, 2], [c, 3])
  if (Number.isFinite(web) && n === web) out.push([4 + web, 2], [4 + web, 3])
  return out
}
/** (the cobweb he looks at during web searches): a cobweb cannot be crafted in Java (minecraft.wiki Cobweb: string is
 *  only what a sword gets from one); it is cut with shears from a web where the world made one (a mineshaft, a stronghold's
 *  library, an igloo's basement...). His mine's tunnel meets an old mineshaft's corridor at this tunnel column (its index
 *  n: the mine's column 4 + n), its cobweb in the corridor's upper cell. THE PLACE AND THE CHANCE ARE OURS, as the ores'
 *  (inventory.ts ORES): the game's mineshafts are common underground, but one crossing a 12-block tunnel this near the
 *  surface is rare; here every world's tunnel meets one, between its 2nd and its 7th column, so a session finds it. Pure. */
export const webCol = (seed) => 2 + Math.floor(K.rng(K.hashStr(`web|${seed || 'hungerbar'}`))() * 6)
/** cutting a cobweb with shears (hardness 4, shears 15 times a hand's speed on it: 0.4 s; minecraft.wiki Cobweb). */
export const WEB_MS = 400
/** The cover over his mine's staircase between visits: the three top blocks of its steps he puts back (his stroll walks
 *  over that ground). */
export const MINE_COVER = [[1, 0], [2, 0], [3, 0]]
/** When the grass has grown back onto a dirt block of his mine's cover put back at t (column c): the game's grass spreads
 *  onto dirt beside it within minutes [likely: 1 to 5, as the dig zone's, look/ground.js grassBack]. Pure. */
export const coverGrass = (c, t) => Math.round(t + 60_000 + K.rng(K.hashStr(`cover|${c}|${Math.round(t)}`))() * 240_000)
/** (cards 25, 26): the pond's floor cells he reaches from its near bank (within 4.5 blocks of his eyes). */
export const FLOOR_REACH = 2
/** how near he must stand, on its right, to use a thing at cx whose top is that many blocks over the ground:
 *  within the game's reach, 4.5 blocks from his eyes (1.62 blocks up) [likely: Java's survival reach]. */
const reachX = (cx, top) => r2(cx + Math.sqrt(4.5 ** 2 - (1.62 - top) ** 2) * B - 1)
// ---------- his animals (cards 27 to 33) ----------
/** His animals as his world spawned them on the animals' ground (the window's: look/world.js windowLayout pen), by the
 *  game's spawn lists (minecraft.wiki: plains, savanna and taiga spawn sheep, cows and chickens, a cherry grove sheep;
 *  snowy plains, desert and badlands none of these): [kind, its spot in blocks from the ground's left, its facing].
 *  Sheep spawn white 82% of the time [the game's]: his are white. A lamb born to his sheep takes the third sheep's spot. */
export const HERD = {
  full: [['chicken', 0.5, 1], ['sheep', 1.75, -1], ['sheep', 4, -1], ['cow', 7.75, -1], ['chicken', 9.75, 1]],
  cherry: [['sheep', 1.75, -1], ['sheep', 4, -1]],
}
export const herdOf = (biome) => (/^(plains|savanna|taiga)$/.test(String(biome)) ? HERD.full : biome === 'cherry' ? HERD.cherry : [])
/** Where he stands among them, and the lamb's spot (blocks from the ground's left). */
export const PEN_STAND = 5, LAMB_SPOT = 6
/** The game's: a pair that bred waits 5 minutes (6,000 ticks) before it can again; a lamb grows up in 20 minutes (24,000
 *  ticks); he keeps three sheep (ours: one lamb from his pair, the picture's budget); a chicken lays an egg every 6,000 to
 *  12,000 ticks (5 to 10 minutes); shears take 1 to 3 wool off a sheep. */
export const BRED_MS = 300_000, GROW_MS = 1_200_000, SHEEP_MAX = 3, LAY_MS = [300_000, 600_000]
/** A shorn sheep eats grass (its EatBlockGoal: 1 in 1,000 ticks for an adult, so about 50 s on average) and its wool is
 *  back: the 40 ticks of its eating end at regrowAt (the grass block under it is dirt from then). Where the ground is no
 *  grass (podzol, snow, sand) it never eats and stays shorn. Pure. */
export const EAT_MS = 2_000
export function regrowAt(seed, j, sh) {
  const r = K.rng(K.hashStr(`eat|${seed || 'hungerbar'}|${j}|${Math.round(sh)}`))()
  return Math.round(sh + EAT_MS + Math.min(600_000, -Math.log(1 - r * 0.999) * 50_000))
}
/** The eggs chicken j lays from `from` to `to` (epoch ms): the game's 6,000 to 12,000 ticks apart, rolled for each (the
 *  k-th falls in its own 7.5 minute slot, 1.25 minutes either side of its middle). Pure. */
export function eggLays(seed, j, from, to) {
  const slot = (LAY_MS[0] + LAY_MS[1]) / 2, jit = (LAY_MS[1] - LAY_MS[0]) / 2, out = []
  for (let k = Math.floor(from / slot) - 1; k * slot <= to + slot && out.length < 64; k++) {
    const t = Math.round(k * slot + (K.rng(K.hashStr(`egg|${seed || 'hungerbar'}|${j}|${k}`))() - 0.5) * jit)
    if (t >= from && t < to) out.push(t)
  }
  return out
}
/** His animals as his inventory has them (inv.herd: { s: [[colour, shorn at (0: woolly), born at (0: from his world's
 *  spawn)]...] for his sheep, bred: when his pair last bred }; null: as his world spawned them), on their spots (list:
 *  look/world.js places.spots.herd, [kind, x, facing]); a third sheep (his lamb, grown or not) on the lamb's spot
 *  (lambX), facing right. Each: { k, x, f, c, sh, b, j (its sheep's index) }. Pure. */
export function herdState(inv, list, lambX, chickXs) {
  const S = (inv && inv.herd && Array.isArray(inv.herd.s) ? inv.herd.s : null)
  let si = 0
  const out = (list || []).map(([k, x, f]) => {
    if (k !== 'sheep') return { k, x, f, c: null, sh: 0, b: 0, j: -1 }
    const q = (S && S[si]) || ['white', 0, 0], j = si++
    return { k, x, f, c: q[0] || 'white', sh: q[1] || 0, b: q[2] || 0, j }
  })
  if (S && S.length > si && Number.isFinite(lambX)) for (let j = si; j < Math.min(SHEEP_MAX, S.length); j++) out.push({ k: 'sheep', x: lambX + (j - si) * 6, f: 1, c: S[j][0] || 'white', sh: S[j][1] || 0, b: S[j][2] || 0, j })
  // (card 31: the chicks hatched from his eggs (inv.herd.c: when each hatched), on the chicks' spots
  // (chickXs: look/world.js places.spots.chicks), facing the way the egg flew; a chicken from 20 minutes after it hatched)
  const C = inv && inv.herd && Array.isArray(inv.herd.c) ? inv.herd.c : []
  if (Array.isArray(chickXs)) C.slice(0, chickXs.length).forEach((b, i) => out.push({ k: 'chicken', x: chickXs[i], f: 1, c: null, sh: 0, b: b || 0, j: -1 }))
  return out
}
// ---------- card 31: eggs thrown, chicks ----------
/** A thrown egg breaks where it lands; 1 time in 8 a chick hatches there, and 1 time in 32 of those four (ThrownEgg.onHit:
 *  nextInt(8) == 0, then nextInt(32) == 0 for four: 1 in 256 of all eggs) [sure: minecraft.wiki Egg]; the chick takes the
 *  egg's heading and grows up in 20 minutes (age -24,000 ticks: GROW_MS). He throws a spare egg (one kept for a cake) at his
 *  animals' ground while his chickens, chicks counted, are fewer than 3 (ours, as his three sheep: the picture's budget;
 *  four at once is the game's and kept). An egg flies 1.5 blocks a tick from his eyes, losing 1% a tick, falling 0.03 a
 *  tick (ThrownEgg, ThrowableProjectile); breaking, it gives off 8 bits of its picture (the game's item particles). */
export const CHICK_ODDS = 1 / 8, CHICK_FOUR = 1 / 32, CHICKEN_MAX = 3
/** Where the chicks stand (blocks from the animals' ground's left): the egg lands on the first, right of his right chicken
 *  where the ground is free; four push each other a little apart (the game's mobs do). */
export const CHICK_SPOTS = [10.6, 10.9, 10.35, 11.15]
/** His chickens that lay, each { x, f, j (its laying index: his world's two, then the chicks hatched, in order), from (when
 *  it lays: a chick once grown) }. Pure. */
export function layersOf(inv, list, lambX, chickXs) {
  return herdState(inv, list, lambX, chickXs).filter((a) => a.k === 'chicken').map((a, j) => ({ x: a.x, f: a.f, j, from: a.b > 0 ? a.b + GROW_MS : -Infinity }))
}
/** The flight of an egg he throws from his feet at x0 (GUI px, his eyes 1.62 blocks up, less 0.1 as the game shoots it) to
 *  land on the ground at x1: the aim found by trying, then a tick at a time; [[ms from the throw, x, y over the ground (up
 *  negative)]...], the last on the ground; and his head's pitch to it (degrees, + down). Pure. */
export function eggFlight(x0, x1) {
  const dir = x1 >= x0 ? 1 : -1, fly = (a) => {
    let x = 0, y = 1.52, vx = Math.cos(a) * 1.5, vy = Math.sin(a) * 1.5
    const pts = [[0, x, y]]
    for (let k = 1; k <= 60; k++) {
      const nx = x + vx, ny = y + vy
      if (ny <= 0) { const u = y / (y - ny); pts.push([(k - 1 + u) * TICK, x + (nx - x) * u, 0]); return pts }
      x = nx; y = ny; vx *= 0.99; vy = vy * 0.99 - 0.03
      pts.push([k * TICK, x, y])
    }
    return pts
  }
  const want = Math.abs(x1 - x0) / B
  let lo = -1.4, hi = 0.6, pts = fly(0)
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; pts = fly(m); if (pts[pts.length - 1][1] > want) hi = m; else lo = m }
  const a = (lo + hi) / 2
  pts = fly(a)
  return { pitch: r2((-a * 180) / Math.PI), pts: pts.map(([t, x, y]) => [r2(t), r2(x0 + dir * x * B), r2(-y * B)]) }
}
// ---------- card 32: the bee nest on his tree ----------
/** A tree grown from a sapling of oak, birch or cherry with a flower within 2 blocks of it grows a bee nest 1 time in 20
 *  (the game's _bees_005 trees); a plains or cherry grove world's own trees carry one 1 time in 20 as well [likely]. It
 *  hangs on the trunk's side (the game: any side but north; here its west, the page's), at the log under the lowest
 *  leaves and at least one over the first (BeehiveDecorator), so only where that cell is air: a trunk of 5 logs or more.
 *  It holds 2 or 3 bees. */
export const NEST_CHANCE = 0.05
export const nestRow = (logs) => (logs >= 5 ? Math.max(2, logs - 3) : null)
const nestWood = (w) => /^(oak|birch|cherry)$/.test(String(w))
/** The nest his world's own first tree carries, or null (rolled by his world's seed). Pure. */
export function spawnNest(seed, wood, biome) {
  if (!nestWood(wood) || !/^(plains|cherry)$/.test(String(biome))) return null
  const r = K.rng(K.hashStr(`nest|${seed || 'hungerbar'}`))
  if (r() >= NEST_CHANCE) return null
  const row = nestRow(trunkOf(wood, seed, null))
  return row === null ? null : { r: row, bees: 2 + (r() < 0.5 ? 1 : 0), t: 0, fire: false }
}
/** The nest a tree grown from his sapling at grownAt carries (flower: one stood within 2 blocks of it), or null. Pure. */
export function grownNest(seed, wood, grownAt, flower) {
  if (!flower || !nestWood(wood)) return null
  const r = K.rng(K.hashStr(`nest|${seed || 'hungerbar'}|${Math.round(grownAt)}`))
  if (r() >= NEST_CHANCE) return null
  const row = nestRow(trunkOf(wood, seed, grownAt))
  return row === null ? null : { r: row, bees: 2 + (r() < 0.5 ? 1 : 0), t: grownAt, fire: false }
}
/** His nest: the one his inventory keeps, else his world's own (inv.nest: { r: its row, bees, t: since when its bees
 *  fill it (its honey 0 then), fire: his campfire under it }). Pure. */
export const nestOf = (inv, seed, wood, biome) => (inv && inv.nest ? inv.nest : spawnNest(seed, wood, biome))
/** A bee brings nectar back about every 3 minutes (20 s at a flower, 2 minutes in the nest with it, the flights)
 *  [unsure: our round of the game's numbers]; each raises the nest's honey a level, 5 its fullest: shears or a glass
 *  bottle take it then, back to 0. Pure. */
export const BEE_TRIP_MS = 180_000
export const honeyLevel = (nest, t) => (nest ? Math.min(5, Math.floor((Math.max(0, t - nest.t) * nest.bees) / BEE_TRIP_MS)) : 0)
/** When it is full. */
export const honeyFullAt = (nest) => (nest ? nest.t + Math.ceil((5 * BEE_TRIP_MS) / nest.bees) : null)
/** The smoke of a lit campfire up to 5 blocks under a nest, with nothing solid between, keeps its bees calm while he
 *  takes its honey (minecraft.wiki Beehive, Campfire); his campfire stands on the ground under it, its row - 1 below. */
export const SMOKE_BLOCKS = 5

/** The colour of a lamb from its parents' wool (the game's: two dyes that make a third when crafted give it, red and white
 *  pink; else one parent's at random). */
export const lambColour = (a, b, r = 0.5) => (a === b ? a : [a, b].sort().join() === 'red,white' ? 'pink' : r < 0.5 ? a : b)

/** A block broken, then the game's 5 ticks before the next can be started. */
const DELAY = 250
/** The leaves' drops (Java, oak leaves broken or decayed without shears): a sapling 1 in 20, sticks 1 in 50, an apple
 *  1 in 200 (oak and dark oak only). The game's smallest oak has about 56 leaf blocks [likely]; the mod draws its side. */
export const LEAF_DROPS = { sapling: 1 / 20, stick: 1 / 50, apple: 1 / 200 }
export const OAK_LEAVES = 56
/** A bone meal's chance to grow a sapling one stage (two stages to a tree). */
export const BONE_GROW = 0.45
/** A composter's chance to take a layer, by item. */
export const COMPOST = { wheatSeeds: 0.3, sapling: 0.3, saplingBirch: 0.3, saplingSpruce: 0.3, saplingCherry: 0.3, saplingAcacia: 0.3, wheat: 0.65, apple: 0.65 }
const clamp01 = (u) => Math.max(0, Math.min(1, u))
const lerp = (a, b, u) => a + (b - a) * u
const r2 = (v) => Math.round(v * 100) / 100

// ---------- the trees he fells (the game's small oak, side on; the other kinds as their own shapes) ----------
/** The tree's cells, side on, from its trunk column (0) and the ground (row 1 = the first log): logs, then leaves. The
 *  oak and the birch: leaves one block over the top log, the two lower layers 5 wide, the two upper 3 wide. */
export function treeCells(logs, kind = 'oak') {
  const L = [], V = []
  for (let r = 1; r <= logs; r++) L.push([0, r])
  if (kind === 'spruce') {
    for (let r = 2; r <= logs + 1; r++) { const w = r === logs + 1 ? 0 : (logs - r) % 2 === 0 ? 1 : 2; for (let c = -w; c <= w; c++) if (c !== 0 || r > logs) V.push([c, r]) }
    return { L, V }
  }
  for (const c of [-1, 0, 1]) V.push([c, logs + 1])
  V.push([-1, logs], [1, logs])
  for (const r of [logs - 1, logs - 2]) for (const c of [-2, -1, 1, 2]) V.push([c, r])
  return { L, V }
}
/** the cells of a far tree as the far ground draws it (look/world.js treePic, the window's: a trunk of 3
 *  logs; oak, birch and acacia a crown 3 wide over it two blocks deep and one on top; spruce 3 wide on its top log, 1, then
 *  3; cherry 4 wide set half a block over, then 3), from its trunk column (0) and the ground (row 1 the first log). */
export function farTreeCells(kind = 'oak') {
  const L = [[0, 1], [0, 2], [0, 3]], V = []
  const row = (r, cs) => cs.forEach((c) => V.push([c, r]))
  if (kind === 'spruce') { row(3, [-1, 0, 1]); row(4, [0]); row(5, [-1, 0, 1]) }
  else if (kind === 'cherry') { row(4, [-1.5, -0.5, 0.5, 1.5]); row(5, [-1, 0, 1]) }
  else { row(4, [-1, 0, 1]); row(5, [-1, 0, 1]); row(6, [0]) }
  return { L, V }
}
/** The logs in his tree's trunk: the game's range for its kind (oak 4 to 6), seeded per tree. */
export const TRUNKS = { oak: [4, 6], birch: [5, 7], spruce: [6, 9], cherry: [4, 7], acacia: [4, 6] }
export function trunkOf(kind, seed, grownAt) {
  const [a, b] = TRUNKS[kind] || TRUNKS.oak
  return a + Math.floor(K.rng(K.hashStr(`trunk|${seed}|${Math.round(grownAt || 0)}`))() * (b - a + 1))
}

// ---------- the page's engine: a figure's timeline, segment by segment ----------
// A segment: { walk: x } | { climb: y } | { fall: y, ms } | { hop: [x, y], ms } | { jump: [x, y], v0, use? } | { tread: x, y? }
// | { ride: x } | { swing: n } | { mine: ms } | { idle: ms } | { ms, pose }, with optional hand (from here on), look
// (head pitch, degrees, + down), face (1 | -1), id. x and y: his feet, GUI px.
const JUMPS = {}
const jumpCurve = (v0 = 0.42) => JUMPS[v0] || (JUMPS[v0] = (() => { const h = [0]; let y = 0, v = v0; for (let i = 0; i < 80; i++) { y += v; v = (v - 0.08) * 0.98; h.push(y) } return h })())
function jumpTicks(rise, v0 = 0.42) { const h = jumpCurve(v0); for (let i = 1; i < h.length; i++) if (h[i] < h[i - 1] && h[i] <= rise) return i - 1 + (h[i - 1] - rise) / (h[i - 1] - h[i]); return 12 }
const jumpAt = (ticks, v0 = 0.42) => { const h = jumpCurve(v0), a = Math.max(0, Math.floor(ticks)); return lerp(h[a], h[Math.min(h.length - 1, a + 1)], ticks - a) }
/** a falling block (the dragon egg falls as sand does): each tick its speed gains 0.04 blocks, it moves, then keeps 98%
 *  of its speed (FallingBlockEntity.tick; minecraft.wiki Falling Block). How far it has fallen ms after it began (GUI px),
 *  drawn smoothly between ticks; and the ticks it takes to fall so many blocks. Pure. */
export function fallPx(ms) {
  const n = Math.max(0, Math.floor(ms / TICK)), f = ms / TICK - n
  let y = 0, v = 0, last = 0
  for (let i = 0; i <= n; i++) { last = y; v += 0.04; y += v; v *= 0.98 }
  return (last + (y - last) * f) * B
}
export function fallTicks(blocks) { let y = 0, v = 0, k = 0; while (y < blocks && k < 200) { v += 0.04; y += v; v *= 0.98; k++ } return k }
export function timeline(script, start = {}) {
  const segs = []
  let t = 0, x = start.x ?? 0, y = start.y ?? 0, face = start.face || 1, hand = start.hand ?? null, d = 0, look = start.look || 0
  for (const s0 of script) {
    const s = { ...s0, t0: t, x0: x, y0: y, d0: d }
    if ('walk' in s) { const dx = s.walk - x; if (Math.abs(dx) > 0.01) face = dx < 0 ? -1 : 1; s.dur = Math.abs(dx) / (s.speed || SPEED); s.x1 = s.walk; d += Math.abs(dx); x = s.walk }
    else if ('tread' in s) { const dx = s.tread - x; if (Math.abs(dx) > 0.01) face = dx < 0 ? -1 : 1; s.dur = Math.abs(dx) / (s.speed || TREAD); s.x1 = s.tread; d += Math.abs(dx); x = s.tread; s.y1 = 'y' in s ? s.y : y; y = s.y1 }
    else if ('jump' in s) { s.x1 = s.jump[0]; s.y1 = s.jump[1]; s.v0 = s.v0 || 0.42; s.ticks = jumpTicks((y - s.y1) / B, s.v0); s.dur = s.ticks * TICK; if (s.x1 !== x) face = s.x1 < x ? -1 : 1; d += Math.abs(s.x1 - x); x = s.x1; y = s.y1 }
    else if ('ride' in s) { const dx = s.ride - x; if (Math.abs(dx) > 0.01) face = dx < 0 ? -1 : 1; s.dur = Math.abs(dx) / (s.speed || ROW); s.x1 = s.ride; x = s.ride }
    else if ('climb' in s) { s.dur = Math.abs(s.climb - y) / (s.speed || CLIMB); s.y1 = s.climb; y = s.climb }
    else if ('fall' in s) { s.dur = s.ms || 300; s.y1 = s.fall; y = s.fall }
    else if ('hop' in s) { s.x1 = s.hop[0]; s.y1 = s.hop[1]; s.dur = s.ms || 450; if (s.x1 !== x) face = s.x1 < x ? -1 : 1; d += Math.abs(s.x1 - x); x = s.x1; y = s.y1 }
    else if ('swing' in s) s.dur = s.swing * 300
    else if ('mine' in s) s.dur = s.mine
    else if ('idle' in s) s.dur = s.idle
    else s.dur = s.ms ?? 300
    if (s.face) face = s.face
    if ('hand' in s) hand = s.hand
    if ('look' in s) look = s.look
    s.look = look; s.face = face; s.hand = hand; s.t1 = t + s.dur; t = s.t1
    segs.push(s)
  }
  const tl = { D: t, segs, start }
  tl.at = (id) => segs.find((s) => s.id === id) || segs[segs.length - 1]
  tl.state = (tt) => rawState(tl, tt)
  tl.pos = (tt) => { const s = rawState(tl, tt); return { x: s.x, y: s.y } }
  return tl
}
const tickLerp = (table, ms) => { const i = Math.min(table.length - 1, ms / TICK), a = Math.floor(i), b = Math.min(table.length - 1, a + 1); return lerp(table[a], table[b], i - a) }
function rawState(tl, t) {
  const segs = tl.segs
  let s = segs[segs.length - 1]
  for (const q of segs) if (t < q.t1) { s = q; break }
  const u = s.dur ? clamp01((t - s.t0) / s.dur) : 1
  const st = { x: s.x0, y: s.y0, face: s.face, hand: s.hand, dist: s.d0, main: s.hand ? 18 : 0, head: s.look || 0, posed: false, ride: 0, swim: 0, wet: 0, climbing: 0 }
  if (t >= tl.D) { const L = segs[segs.length - 1]; st.x = L.x1 ?? L.x0; st.y = L.y1 ?? L.y0; return st }
  if ('walk' in s) { st.x = lerp(s.x0, s.x1, u); st.dist = s.d0 + Math.abs(st.x - s.x0) }
  if ('tread' in s) { st.x = lerp(s.x0, s.x1, u); st.y = lerp(s.y0, s.y1, u); st.dist = s.d0 + Math.abs(st.x - s.x0); st.wet = 1
    // at the surface he bobs (minecraft.wiki: Water); its size and rhythm are a guess [unsure], as the page has them
    if (s.y1 === s.y0) st.y += 0.4 * Math.sin(Math.PI * u) * Math.sin((2 * Math.PI * (t - s.t0)) / 750) }
  if ('jump' in s) { const tk = u * s.ticks; st.x = lerp(s.x0, s.x1, u); st.y = s.y0 - B * jumpAt(tk, s.v0); if (u >= 1) st.y = s.y1; st.dist = s.d0 + Math.abs(st.x - s.x0)
    // (a use at a moment of the jump, `use` ms in: one swing, placing what he holds at the jump's top)
    if (Number.isFinite(s.use)) { const k = t - s.t0 - s.use; if (k >= 0 && k < 300) { st.main = tickLerp(SWING, k) - (s.hand ? 0 : 18); st.posed = true; st.swing = 1 } } }
  if (s.wet) st.wet = 1
  if ('ride' in s) st.x = lerp(s.x0, s.x1, u)
  if ('climb' in s) { st.y = lerp(s.y0, s.y1, u); st.climbing = 1 }
  if ('fall' in s) st.y = lerp(s.y0, s.y1, u * u)
  if ('hop' in s) { st.x = lerp(s.x0, s.x1, u); st.y = lerp(s.y0, s.y1, u) - 4 * 9 * u * (1 - u); st.dist = s.d0 + Math.abs(st.x - s.x0) }
  if ('swing' in s) { st.main = tickLerp(SWING, (t - s.t0) % 300) - (s.hand ? 0 : 18); st.posed = true; st.swing = 1 }
  if ('mine' in s) { st.main = tickLerp(MINE, (t - s.t0) % 200) - (s.hand ? 0 : 18); st.posed = true }
  if (s.pose === 'ride') { st.ride = 1; st.posed = true }
  return st
}
/** The figure's joints at each tick of its timeline (forward degrees: legs 1.4 x the walk's amount in radians, arms
 *  1.0 x, the amount following how far he moved each tick, closing 40% of the gap a tick; the idle sway: 3 degrees each
 *  way over 4.7 s). Returns per tick { x, y, face, hand, armN, armF, legN, legF, head }, armN the near (main) arm. */
export function simulate(tl, D = tl.D) {
  const N = Math.max(1, Math.round(D / TICK)), out = []
  let amp = 0, head = tl.start.look || 0, px = null
  for (let k = 0; k <= N; k++) {
    const t = Math.min(D, k * TICK), st = rawState(tl, t)
    const moved = px == null ? 0 : Math.abs(st.x - px)
    px = st.x
    amp += (Math.min(1, st.ride || st.climbing ? 0 : 4 * (moved / B)) - amp) * 0.4
    head += (st.head - head) * 0.5
    const ph = (2 * Math.PI * st.dist) / STRIDE
    const leg = 80.21 * amp * Math.sin(ph), arm = 57.3 * amp * Math.sin(ph)
    let main = st.main + (st.posed ? 0 : (st.hand ? 0.5 : 1) * -arm)
    let off = arm
    if (amp < 0.05 && !st.posed) { const sway = 3 * Math.sin((2 * Math.PI * t) / 4700); main += sway; off -= sway }
    let legN = leg, legF = -leg
    // (seated in his boat; a swing from it, at the cane on the bank, keeps its arm)
    if (st.ride) { legN = 81; legF = 81; if (!st.swing) main = 36; off = 36 }
    out.push({ t, x: st.x, y: st.y, face: st.face, hand: st.hand, armN: r2(main), armF: r2(off), legN: r2(legN), legF: r2(legF), head: r2(head), wet: st.wet })
  }
  return out
}

// ---------- the activities ----------
/** The activities, by card (the page's numbers), and the stop each happens at. */
export const ACTS = {
  fell: { card: 1, stop: 'chop' }, plant: { card: 2, stop: 'chop' }, bonemeal: { card: 2, stop: 'chop' }, wait: { card: 0, stop: 'chop' }, cactus: { card: 0, stop: 'chop' },
  table: { card: 3, stop: 'craft' }, craft: { card: 3, stop: 'craft' }, chest: { card: 4, stop: 'craft' }, store: { card: 4, stop: 'craft' },
  compost: { card: 6, stop: 'compost' }, boat: { card: 7, stop: 'fish' }, swim: { card: 7, stop: 'fish' }, fish: { card: 0, stop: 'fish' },
  // the farm cards (the cane, card 14, is cut from the boat or the far bank on a crossing, card 7)
  harvest: { card: 8, stop: 'farm' }, bonewheat: { card: 11, stop: 'farm' }, till: { card: 9, stop: 'garden' }, flowers: { card: 12, stop: 'garden' },
  garden: { card: 13, stop: 'garden' }, berries: { card: 16, stop: 'garden' },
  // the food cards (bread is a craft at the table: 'craft', make 'bread'); card 15, his pumpkin patch by the
  // garden
  campfire: { card: 17, stop: 'craft' }, cook: { card: 17, stop: 'craft' }, gapple: { card: 19, stop: 'craft' }, cake: { card: 20, stop: 'craft' }, slice: { card: 20, stop: 'craft' },
  wildpumpkin: { card: 15, stop: 'garden' }, stem: { card: 15, stop: 'garden' }, pumpkin: { card: 15, stop: 'garden' }, bonestem: { card: 15, stop: 'garden' },
}
ACTS.fish = { card: 21, stop: 'fish' }
// mining and smelting: his mine by the dig zone (card 22); his furnace at the house's left, placed, loaded
// and emptied (cards 23 to 26 and his gold); torches (card 24); the flower pot on his table (card 25); the pond's clay and
// sand (cards 25, 26); the bucket is a craft at the table ('craft', make 'bucket')
Object.assign(ACTS, { mine: { card: 22, stop: 'mine' }, furnace: { card: 23, stop: 'craft' }, smelt: { card: 23, stop: 'craft' }, collect: { card: 23, stop: 'craft' },
  torches: { card: 24, stop: 'craft' }, pot: { card: 25, stop: 'craft' }, potplant: { card: 25, stop: 'craft' }, dig: { card: 25, stop: 'fish' },
  // (card 10: his bucket filled at the pond, its water poured beside his farm)
  fill: { card: 10, stop: 'fish' }, water: { card: 10, stop: 'farm' } })
// his animals (the animals' ground on his way back from the range): shear a sheep (card 27), dye one red
// (28), lead two with wheat and breed them (29), milk the cow (30); his wolf told to sit and to follow again (33) at each
// of them; the eggs (31) are picked up as he passes (inventory.ts settle), as the campfire's food
Object.assign(ACTS, { shear: { card: 27, stop: 'pen' }, dye: { card: 28, stop: 'pen' }, breed: { card: 29, stop: 'pen' }, milk: { card: 30, stop: 'pen' },
  // (card 32: the campfire he puts under the bee nest on his tree, then its honey with shears or a glass bottle)
  nestfire: { card: 32, stop: 'chop' }, honey: { card: 32, stop: 'chop' } })
// building and night: a dirt path from his house toward his farm (card 34, the craft corner), the fence
// round his animals' ground (35, the pen), the signal fire by his sign (36, the composter's stop), a painting on his
// house's wall (37, the craft corner), torches at dusk by his house, his farm and his trench (38, the craft corner, the
// composter's stop, his mine's), the jack o'lantern by his house's corner (39), the lantern on a fence post right of his
// mine (42, his mine's stop), a zombie at night fought with his iron sword (43, the pen, else his mine's stop); sleeping
// (40) and the spyglass at the moon (41) are drawn by the world (look/world.js), not visits
Object.assign(ACTS, { path: { card: 34, stop: 'craft' }, fence: { card: 35, stop: 'pen' }, signal: { card: 36, stop: 'compost' }, painting: { card: 37, stop: 'craft' },
  torch: { card: 38, stop: 'craft' }, jack: { card: 39, stop: 'craft' }, lamp: { card: 42, stop: 'mine' }, zombie: { card: 43, stop: 'pen' } })
// an egg thrown at his animals' ground (card 31); the next far tree on his home side felled when his tree
// spot is bare and he has no sapling (cards 1 and 2: its leaves are the game's way to a sapling)
Object.assign(ACTS, { egg: { card: 31, stop: 'pen' }, farfell: { card: 1, stop: 'chop' } })
// The cobweb he cut in his mine placed in his house's top corner; the
// dragon egg he took from his mine's third block (a 'mine' visit's p.egg) placed by his house
Object.assign(ACTS, { cobweb: { card: 0, stop: 'craft' }, dragon: { card: 0, stop: 'craft' } })
/** The recipe each craft shows in the table's window (3x3, row by row; null an empty cell) and what it makes. */
export const RECIPE_GRIDS = {
  chest: ['planks', 'planks', 'planks', 'planks', null, 'planks', 'planks', 'planks', 'planks'],
  ladder: ['stick', null, 'stick', 'stick', 'stick', 'stick', 'stick', null, 'stick'],
  composter: ['slab', null, 'slab', 'slab', null, 'slab', 'slab', 'slab', 'slab'],
  boat: [null, null, null, 'planks', null, 'planks', 'planks', 'planks', 'planks'],
  // (minecraft.wiki): bread, three wheat in a row; the golden apple, eight gold ingots round an apple; the
  // cake, three milk buckets over sugar, an egg and sugar over three wheat; the campfire (campfireGrid: his coal or
  // charcoal and his wood's logs); a pumpkin in his own 2x2 grid makes four seeds
  bread: [null, null, null, 'wheat', 'wheat', 'wheat', null, null, null],
  goldenApple: ['ingot', 'ingot', 'ingot', 'ingot', 'apple', 'ingot', 'ingot', 'ingot', 'ingot'],
  cake: ['milkBucket', 'milkBucket', 'milkBucket', 'sugar', 'egg', 'sugar', 'wheat', 'wheat', 'wheat'],
  pumpkinSeeds: ['pumpkin', null, null, null],
  // (minecraft.wiki): the furnace, eight cobblestone round an empty middle; the bucket, three iron ingots in
  // a V; the flower pot, three bricks in a V; a torch is torchGrid's (his 2x2: his coal or charcoal over a stick)
  furnace: ['cobble', 'cobble', 'cobble', 'cobble', null, 'cobble', 'cobble', 'cobble', 'cobble'],
  bucket: ['ironIngot', null, 'ironIngot', null, 'ironIngot', null, null, null, null],
  flowerPot: ['brick', null, 'brick', null, 'brick', null, null, null, null],
  // (card 10: six slabs from three planks in a row, one to cover his farm's water)
  slab: [null, null, null, 'planks', 'planks', 'planks', null, null, null],
  // (minecraft.wiki): shears, two iron ingots on a diagonal of his 2x2; red dye from a poppy (2x2)
  shears: [null, 'ironIngot', 'ironIngot', null],
  redDye: ['poppy', null, null, null],
  // (card 32: three glass in a V make three glass bottles)
  glassBottle: ['glass', null, 'glass', null, 'glass', null, null, null, null],
  // (minecraft.wiki): three fences from four planks round two sticks; a hay bale from nine wheat; a painting
  // from eight sticks round a wool; an iron ingot into nine nuggets (his 2x2); a lantern from eight nuggets round a torch;
  // an iron sword from two ingots over a stick; the spyglass from two copper ingots under an amethyst shard; a jack
  // o'lantern from a carved pumpkin over a torch (his 2x2); white wool from four string (his 2x2)
  fence: [null, null, null, 'planks', 'stick', 'planks', 'planks', 'stick', 'planks'],
  hayBale: ['wheat', 'wheat', 'wheat', 'wheat', 'wheat', 'wheat', 'wheat', 'wheat', 'wheat'],
  painting: ['stick', 'stick', 'stick', 'stick', 'whiteWool', 'stick', 'stick', 'stick', 'stick'],
  ironNugget: ['ironIngot', null, null, null],
  lantern: ['ironNugget', 'ironNugget', 'ironNugget', 'ironNugget', 'torch', 'ironNugget', 'ironNugget', 'ironNugget', 'ironNugget'],
  ironSword: [null, 'ironIngot', null, null, 'ironIngot', null, null, 'stick', null],
  spyglass: [null, 'amethystShard', null, null, 'copperIngot', null, null, 'copperIngot', null],
  jackOLantern: ['carvedPumpkin', null, 'torch', null],
  // (a snow block from four snowballs, his 2x2)
  snowBlock: ['snowball', 'snowball', 'snowball', 'snowball'],
  whiteWool: ['string', 'string', 'string', 'string'],
}
// ---------- building and night (cards 34 to 43) ----------
/** Is t in one of the sky's spans (places.sky, hud.js skySpans: when his world is at night, at dusk)? Pure. */
export const inSpans = (spans, t) => Array.isArray(spans) && spans.some((q) => Array.isArray(q) && t >= q[0] && t < q[1])
export const nightAt = (places, t) => inSpans(places && places.sky && places.sky.night, t)
export const duskAt = (places, t) => inSpans(places && places.sky && places.sky.dusk, t)
/** The game's placeable paintings one block in size (its painting_variant data; their pictures are 16 px): the only ones
 *  he hangs (paintingSpot). */
export const PAINTINGS = ['alban', 'aztec', 'aztec2', 'bomb', 'kebab', 'meditative', 'plant', 'wasteland']
/** The game's placeable paintings' sizes, blocks wide x high (their pictures 16 px a block; earth, wind, water and fire are
 *  not placed at random), for the fit rule. */
export const PAINTING_SIZES = [[1, 1], [2, 1], [1, 2], [2, 2], [3, 3], [4, 2], [4, 3], [3, 4], [4, 4]]
/**
 *  (card 37): the block of his house's wall he hangs his painting on. The game hangs the biggest painting that
 * fits round the block used (Painting.create: the variants that survive there, then one of the largest at random); a
 * painting w x h sits on the block, an even size reaching one more block right and up [likely: its half-block offset],
 * every block behind it solid (glass counts) and the space in front free. So he uses a block where only a one-block
 * painting fits (a bigger picture would cost the band 10,000 to 30,000 characters): wall: the built solid cells [col,
 * row, its letter] (row 1 the bottom row, where his things stand in front: never used; glass, 'g', holds a painting but he
 * does not cover his windows); avoid: cells kept for something else (his torch); the nearest to his corner (the highest
 * col) first, the lowest row. Null: no such block yet. Pure.
 */
export function paintingSpot(wall, avoid = []) {
  const solid = new Set((wall || []).map(([c, r]) => c + ',' + r)), no = new Set(avoid.map(([c, r]) => c + ',' + r))
  const fits = (c, r, w, h) => { const c0 = c - Math.floor((w - 1) / 2), r0 = r - Math.floor((h - 1) / 2); for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { const k = c0 + i + ',' + (r0 + j); if (!solid.has(k) || r0 + j < 2 || no.has(k)) return false } return true }
  const ok = (wall || []).filter(([c, r, k]) => r >= 2 && k !== 'g' && !no.has(c + ',' + r) && PAINTING_SIZES.every(([w, h]) => (w === 1 && h === 1) || !fits(c, r, w, h)))
  ok.sort((a, b) => b[0] - a[0] || a[1] - b[1])
  return ok.length ? [ok[0][0], ok[0][1]] : null
}
/** His torch on his house's wall (card 38): the built block of its second row nearest his corner, once that row is done
 *  (its third begun: the house is built a row at a time, so the block stays his torch's). */
export function wallTorchSpot(wall) {
  if (!(wall || []).some(([, r]) => r >= 3)) return null
  const q = (wall || []).filter(([, r, k]) => r === 2 && k !== 'g').sort((a, b) => b[0] - a[0])
  return q.length ? [q[0][0], q[0][1]] : null
}
/** His fence's posts standing (card 35: the window's spots.six.fence, the back of his animals' ground, left to right;
 *  placed right to left, the rightmost inv.fence of them), and the first if he placed it for his lantern (inv.post). Pure. */
export function postsOf(inv, cells) {
  const c = (cells || []).slice().sort((a, b) => a - b), n = Math.max(0, Math.min(c.length, (inv && inv.fence) || 0))
  const out = new Set(c.slice(c.length - n))
  if (inv && inv.post && c.length) out.add(c[0])
  return [...out].sort((a, b) => a - b)
}
/** (card 43): an iron sword deals 6 (minecraft.wiki Sword), a zombie has 20 health: 4 full hits; the sword's
 *  full charge 0.625 s (1.6 attacks a second); a zombie walks at its movement speed 0.23; it drops 0 to 2 rotten flesh
 *  (minecraft.wiki Zombie), and 1 in 40 one of an iron ingot, a carrot or a potato (looting: none) [likely]; its death
 *  tips it over in 20 ticks (the page's 1 s: it lies, red, then is gone in a puff); a hit's red lasts 10 ticks. */
export const ZOMBIE_HP = 20, SWORD_HIT = 6, SWORD_MS = 625, ZOMBIE_SPEED = 0.23, HURT_MS = 500, DIE_MS = 1000
/** (card 43): its rare drop, rolled only for a kill by a player: 0.025 (no looting), one of the three
 *  alike (the zombie loot table's second pool, minecraft.wiki Zombie) [likely: the table as remembered]. */
export const RARE_CHANCE = 0.025, ZOMBIE_RARE = ['ironIngot', 'carrot', 'potato']
/** (card 43): a zombie's experience, 5 (Zombie.xpReward; its equipment none), dropped at its death with
 *  its loot (LivingEntity.dropAllDeathLoot) as the game splits it into orbs: the biggest of 2477, 1237, 617, 307, 149, 73,
 *  37, 17, 7, 3, 1 that fits, again and again (ExperienceOrb.getExperienceValue): 5 is three orbs, of 3, 1 and 1. */
export const ZOMBIE_XP = 5
const ORB_VALUES = [2477, 1237, 617, 307, 149, 73, 37, 17, 7, 3, 1]
export function orbsOf(xp) { const out = []; let n = Math.max(0, Math.floor(xp || 0)); while (n > 0 && out.length < 32) { const q = ORB_VALUES.find((w) => w <= n); out.push(q); n -= q } return out }
/** An orb's picture by its value (ExperienceOrb.getIcon): 0 for 1 or 2, 1 for 3 to 6, 2 for 7 to 16 ... 10 from 2477. */
export function orbIcon(value) { const i = ORB_VALUES.slice(0, 10).findIndex((w) => value >= w); return i < 0 ? 0 : 10 - i }
/** The points from level L to the next (Player.getXpNeededForNextLevel): 2L + 7 up to 15, 5L - 38 up to 30, 9L - 158. */
export const xpToNext = (L) => (L >= 30 ? 9 * L - 158 : L >= 15 ? 5 * L - 38 : 2 * L + 7)
/** His level and his bar's fill (0 to 1) from all the points he took (Player.giveExperiencePoints). Pure. */
export function xpLevel(total) {
  let L = 0, n = Math.max(0, Math.floor(total || 0))
  while (n >= xpToNext(L) && L < 100_000) { n -= xpToNext(L); L++ }
  return { level: L, progress: n / xpToNext(L) }
}
/**
 * The orbs of a death flying to him, as ExperienceOrb.tick moves them, a tick at a time (blocks): each starts at the dead
 * mob's feet with the game's push (sideways and in depth -0.2 to 0.2 a tick, up 0 to 0.4), falls 0.03 a tick, keeps 0.98
 * of its speed a tick (on the ground 0.6 x 0.98 sideways, and stops falling), and from its second tick is pulled toward his
 * middle (his feet + 0.81: half his eyes' height) while within 8 blocks, by (1 - d / 8)^2 x 0.1 a tick. It is his once its
 * box (0.5 a side) touches his widened by a block each way and half a block up and down (Player.aiStep's touch), one orb
 * every 2 ticks (takeXpDelay), and drawn into him over 3 ticks, eased in (ItemPickupParticle). at: { x } the death's (GUI
 * px), t0 its moment (ms of the visit), by his timeline. Returns [{ v, icon, pts: [[ms, x, y]...] (the orb's centre, GUI
 * px: x, y from the ground's top, up negative; 0.1 over its feet as its renderer draws it), take: ms, end: ms }]. Pure.
 */
export function orbFlight(seed, xp, at, t0, by) {
  const r = K.rng(K.hashStr(`orbs|${seed}`))
  const sAt = (t) => by.pos(Math.max(0, Math.min(by.D, t))).x / B
  const orbs = orbsOf(xp).map((v) => ({ v, icon: orbIcon(v), p: [at.x / B, 0, 0], u: [(r() * 0.2 - 0.1) * 2, r() * 0.2 * 2, (r() * 0.2 - 0.1) * 2], pts: [], take: null, end: null }))
  const px = (q) => [r2(q[0] * B), r2(-(q[1] + 0.1) * B)]
  orbs.forEach((o) => o.pts.push([t0, ...px(o.p)]))
  let delay = 0
  for (let k = 1; k <= 200 && orbs.some((o) => o.take === null); k++) {
    const t = t0 + k * TICK, sx = sAt(t)
    if (delay > 0) delay--
    for (const o of orbs) {
      if (o.take !== null) continue
      const [p, u] = [o.p, o.u]
      u[1] -= 0.03
      if (k >= 2) {
        const d = [sx - p[0], 0.81 - p[1], -p[2]], l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2
        if (l2 < 64 && l2 > 1e-9) { const l = Math.sqrt(l2), f = (1 - l / 8) ** 2 * 0.1; for (let a = 0; a < 3; a++) u[a] += (d[a] / l) * f }
      }
      for (let a = 0; a < 3; a++) p[a] += u[a]
      const ground = p[1] <= 0
      if (ground) { p[1] = 0; u[1] = 0 }
      const f = ground ? 0.6 * 0.98 : 0.98
      u[0] *= f; u[2] *= f; u[1] *= 0.98
      o.pts.push([t, ...px(p)])
      const touch = Math.abs(p[0] - sx) < 0.3 + 1 + 0.25 && p[1] < 1.8 + 0.5 && p[1] + 0.5 > -0.5 && Math.abs(p[2]) < 0.3 + 1 + 0.25
      if (touch && delay === 0) { o.take = t; delay = 2 }
    }
  }
  for (const o of orbs) {
    if (o.take === null) { o.end = o.pts[o.pts.length - 1][0]; continue }
    // (drawn into him over 3 ticks: from where it was to his middle, eased in)
    const [, x0, y0] = o.pts[o.pts.length - 1]
    for (let k = 1; k <= 3; k++) { const u = (k / 3) ** 2, q = by.pos(Math.min(by.D, o.take + k * TICK)); o.pts.push([o.take + k * TICK, r2(x0 + (q.x - x0) * u), r2(y0 + (-0.81 * B - y0) * u)]) }
    o.end = o.take + 3 * TICK
  }
  return orbs.map(({ v, icon, pts, take, end }) => ({ v, icon, pts, take, end }))
}
/** (card 24): four torches from his coal or charcoal over a stick, in his own 2x2 grid. */
export const torchGrid = (fuel = 'coal') => [fuel, null, 'stick', null]
/** The campfire's recipe: a stick over sticks round his coal (or charcoal) over three logs. */
export const campfireGrid = (fuel = 'coal', log = 'log') => [null, 'stick', null, 'stick', fuel, 'stick', log, log, log]
/** A demo's visit (no inventory known: he has what each card needs), by the stop and the lap. */
export function demoVisit(stop, k, t0) {
  if (stop === 'chop') return { t0, stop, act: 'fell', p: { logs: 5, drops: [['sapling', 1], ['stick', 2]], kind: 'oak' } }
  if (stop === 'craft') return { t0, stop, act: k % 2 ? 'store' : 'craft', p: { make: 'ladder', n: 3, put: [['dirt', 64]] } }
  if (stop === 'compost') return { t0, stop, act: 'compost', p: { feed: [['wheatSeeds', 1], ['wheatSeeds', 0], ['wheatSeeds', 1], ['wheatSeeds', 0]], level: 2, ready: false } }
  if (stop === 'fish') return { t0, stop, act: k % 2 ? 'swim' : 'fish', p: k % 2 ? {} : { casts: [[130, 'cod', 1], [300, 'salmon', 1]] } }
  if (stop === 'farm') return { t0, stop, act: 'harvest', p: { at: 'farm', drops: [2, 1], seeds: 4 } }
  if (stop === 'garden') return { t0, stop, act: 'till', p: { hoe: 'hoe-diamond' } }
  return null
}

const WOOD_TILES = { oak: ['log', 'leaves'], birch: ['logBirch', 'leavesBirch'], spruce: ['logSpruce', 'leavesSpruce'], cherry: ['logCherry', 'leavesCherry'], acacia: ['logAcacia', 'leavesAcacia'] }
const SAPLING_TILE = { oak: 'sapling', birch: 'saplingBirch', spruce: 'saplingSpruce', cherry: 'saplingCherry', acacia: 'saplingAcacia' }
/** Where a stop's visit happens, from the drawing's places (look/world.js: places, places.spots) and the facts the
 *  plan needs: f { gy (the ground's top; 0 for the hooks, which need only the times), tier, wood }. Pure. */
export function placeOf(places, stop, f = {}) {
  // (the places of the building and night cards, the window's: places.spots.six, look/world.js)
  const g = placeOf0(places, stop, f), six = places && places.spots && places.spots.six
  return six ? { ...g, six, tier: g.tier || f.tier || 'diamond' } : g
}
function placeOf0(places, stop, f = {}) {
  const sp = (places && places.spots) || {}, gy = f.gy || 0, wood = f.wood || 'oak', tier = f.tier || 'diamond'
  if (stop === 'chop') return { stand: places.tree, trunk: Number.isFinite(sp.trunk) ? sp.trunk : places.tree - B - 2, nest: sp.nest || null, gy, tier, kind: wood, wood: WOOD_TILES[wood] || WOOD_TILES.oak, logItem: (WOOD_TILES[wood] || WOOD_TILES.oak)[0], sapling: SAPLING_TILE[wood] || 'sapling', saplingItem: SAPLING_TILE[wood] || 'sapling', logMs: breakMs('log', tier, true) }
  // (the campfire in front of the house's left part, the cake on its floor: their cells' left x)
  // (his furnace at the house's left, its spot's first block; his flower pot on the table's top)
  if (stop === 'craft') return { stand: places.craft, table: Number.isFinite(sp.table) ? sp.table : places.craft - B - 3, chest: Number.isFinite(sp.chest) ? sp.chest : places.craft - 2 * B - 3, fire: Number.isFinite(sp.fire) ? sp.fire : places.craft - 4 * B - 4, cake: Number.isFinite(sp.cake) ? sp.cake : places.craft - 5 * B - 4, furnace: Number.isFinite(sp.furnace) ? sp.furnace : places.craft - 6 * B - 4, gy, log: (WOOD_TILES[wood] || WOOD_TILES.oak)[0] }
  if (stop === 'compost') return { stand: places.compost, box: Number.isFinite(sp.box) ? sp.box : places.compost - B - 3, gy }
  // (the pond's floor, what each of its cells is, his world's: look/world.js)
  if (stop === 'fish') return { stand: places.pond, water: Array.isArray(sp.water) ? sp.water : [places.pond + 4, places.pond + 4 + 2 * B], gy, cane: sp.cane && Number.isFinite(sp.cane.x) ? sp.cane.x : null, floor: Array.isArray(sp.floor) ? sp.floor : null, tier }
  // (card 22): his mine right of the dig zone: s his stand's column (its left x), the ground's top and the
  // block under it
  if (stop === 'mine') return { stand: places.mine, s: Number.isFinite(sp.mine) ? sp.mine : places.mine - B / 2, gy, tier, top: places.top || 'grassSide', under: places.biome === 'desert' ? 'sandstone' : places.biome === 'badlands' ? 'terracotta' : 'dirt' }
  // the farm's two crops (he stands right of them); the garden by the house: its cells, left of where he stands
  // (card 10: the cell for his farm's water, two blocks right of his crops)
  if (stop === 'farm') return { stand: places.farm, cells: Array.isArray(sp.farm) ? sp.farm : [places.farm - 2 * B - 3, places.farm - B - 3], gy, wet: Number.isFinite(sp.wet) ? sp.wet : null, tier }
  // (card 15: his pumpkin patch left of his tree: the wild pumpkin's cell w, the stem's p, the cell under
  // the tree's crown t; null where his world grows none)
  if (stop === 'garden') { const gd = sp.garden || {}; return { stand: places.garden, g0: gd.g0, g1: gd.g1, s: gd.s, gy, patch: sp.patch || null, tier } }
  // his animals' ground (he stands among them; where each stands is the visit's own: inventory.ts)
  if (stop === 'pen') return { stand: places.pen, gy, lamb: sp.lamb }
  return { stand: places && Number.isFinite(places.home) ? places.home : 0, gy }
}
/** Is the pond wide enough to cross (a boat is 1.4 blocks long; the window's pond is 6 blocks)? */
export const pondWide = (places) => { const w = places && places.spots && places.spots.water; return Array.isArray(w) && w[1] - w[0] >= 4 * B }

/**
 * A visit's plan (pure): { ms, tl (Steve's timeline), things, ops, hand }. g: where it happens (GUI px, absolute):
 *   chop: { stand, trunk (the trunk column's left x), gy, tier, wood (log and leaves tiles), sapling (its tile) }
 *   craft: { stand, table (its cell's left x), chest (its cell's left x), gy }
 *   compost: { stand, box (the composter's left x), gy }
 *   fish: { stand (on the left bank), water: [x0, x1], gy, cane (his sugar cane's column on the far bank, or null) }
 *   farm: { stand, cells (the two crops' left x), gy }; garden: { stand, g0, g1, s (its cells' left x), gy }
 * things: [{ id, layer: 'back' | 'over' | 'front', draw: { k: 'tile' | 'item' | 'crack' | 'lid' | 'boat' | 'oar' |
 * 'inset' | 'spark' | 'speck' | 'farm', ... }, fn(t) -> { x, y, r, sx, sy, o } }]. ops: [[ms, op]] for inventory.ts.
 */
// the holidays' snow golem: snow taken off his animals' ground with his shovel and made into blocks there; the golem built
// by his house's corner
Object.assign(ACTS, { snow: { card: 0, stop: 'pen' }, snowman: { card: 0, stop: 'craft' } })
/** Snow a golem takes: two blocks of four snowballs (a snow layer gives a shovel one: minecraft.wiki Snow, Snow Golem). */
export const SNOW_NEED = 8
/** Where his golem is built: the second block right of his house (his jack o'lantern has the first). */
export const golemCell = (six) => six.jack + B
/** When the snow lies again on a cell he took it from (snowfall sets a layer on one column of a chunk about every 16
 *  ticks: 205 s for a given one on average; here 1 to 6 minutes, by its cell). Pure. */
export const snowBack = (c, t) => Math.round(t + 60_000 + K.rng(K.hashStr(`snow|${c}|${Math.round(t)}`))() * 300_000)
/** The cells of his animals' ground bare at t: [cell, when he took its snow]. Pure. */
export const snowGone = (snow, t) => (snow && Array.isArray(snow.d) ? snow.d.filter(([c, at]) => at <= t && t < snowBack(c, at)) : [])
/** His snow golem's walk over [lo, hi] (GUI px, its middle) from x0, a closed loop: [[ms, x, facing]...] and its length D.
 *  It strolls as the game's mobs do: a few blocks, a stop, a look round; a block and a half a second. Pure. */
export function golemWalk(seed, x0, lo, hi) {
  const r = K.rng(K.hashStr(`snowgolem|${seed}`)), pts = [], V = (1.5 * B) / 1000
  let t = 0, x = x0
  const go = (to) => { const d = Math.abs(to - x) / V; pts.push([t, x, to < x ? -1 : 1, 1]); t += d; x = to; pts.push([t, x, 0, 0]); t += 2500 + r() * 5000 }
  pts.push([0, x0, 0, 0]); t = 6000
  for (let i = 0; i < 6; i++) { const to = lo + r() * (hi - lo); if (Math.abs(to - x) > B) go(Math.round(to)) }
  if (Math.abs(x - x0) > 0.5) go(x0)
  return { D: Math.round(t), pts }
}
export function visitPlan(v, g) {
  const p = v.p || {}
  const B2 = B / 2
  const things = [], ops = []
  const thing = (layer, draw, fn) => { things.push({ id: 't' + things.length, layer, draw, fn }) }
  const on = (ranges) => (t) => (ranges.some(([a, b]) => t >= a && t < b) ? 1 : 0)
  /** An item dropped at t0 from (fx, fy), resting at x on the ground (y: the ground's top): it pops out, lands, bobs
   *  (3.14 s) and turns (6.28 s); picked up 0.5 s after it lands once he is within a block and a half, then flies to him. */
  const drop = (item, { x, y, t0, from, size = 4, by, cube = false, cheap = false }) => {
    const f0 = from || { x, y: y - 6 }, rest = y - size / 2 - 1.2
    let tp = null
    for (let t = t0 + 450 + 500; t < by.D + 2000; t += TICK) { const q = by.pos(Math.min(t, by.D)); if (Math.abs(q.x - x) <= B + 4 && Math.abs(q.y - y) < 12) { tp = t; break } }
    // (drop: what the look needs to draw it with shared loops for the bob and the turn: cheaper than every tick)
    const T = tp != null ? by.pos(Math.min(tp + 150, by.D)) : null
    thing('over', { k: 'item', n: item, size, cube, drop: { t0, tp, x, rest, fx: f0.x, fy: f0.y, tx: T ? r2(T.x) : null, ty: T ? r2(T.y - 8) : null, ...(cheap ? { cheap: true } : {}) } }, (t) => {
      if (t < t0 || (tp != null && t >= tp + 150)) return { x, y: rest, o: 0 }
      const dt = t - t0
      let px, py
      if (dt < 450) { const u = dt / 450; px = lerp(f0.x, x, u); py = lerp(f0.y, rest, u) - 10 * u * (1 - u) }
      else { px = x; py = rest - 0.8 - 0.8 * Math.sin((2 * Math.PI * (dt - 450)) / 3140) }
      let sx = cube ? 1 : Math.max(0.15, Math.abs(Math.cos(dt / 1000)))
      if (tp != null && t >= tp) { const u = (t - tp) / 150, T = by.pos(Math.min(tp + 150, by.D)); px = lerp(px, T.x, u * u); py = lerp(py, T.y - 8, u * u); sx = 1 }
      return { x: px, y: py, sx, o: 1 }
    })
    return tp
  }
  // (the game's ten crack stages over the break time; the pack holds four of them, each shown for its quarter)
  const crack = (x, y, t0, dur) => thing('over', { k: 'cracks', t0, dur }, (t) => ({ x, y, o: t >= t0 && t < t0 + dur ? 1 : 0 }))
  /** he eats (32 ticks) from t0: the food's crumbs at his mouth, as look/world.js draws a meal's. */
  const crumbs = (t0, food, x, face) => thing('front', { k: 'crumbs', n: food, t0, face }, (t) => ({ x, y: g.gy, o: t >= t0 && t < t0 + 1600 ? 1 : 0 }))
  const sparkle = (x, y, t0) => thing('front', { k: 'spark' }, (t) => { const d = t - t0; return d < 0 || d > 1100 ? { x, y, o: 0 } : { x, y: y - d / 400, sx: 1 + d / 1100, sy: 1 + d / 1100, o: 1 - (d / 1100) ** 2 } })
  /** A block (a crop's stage, a flower, a bush) shown over [a, b) ms of the visit. */
  const tileOn = (n, x, a, b = 1e9, layer = 'back') => thing(layer, { k: 'tile', n }, (t) => ({ x, y: g.gy - B, o: t >= a && t < b ? 1 : 0 }))
  let tl, fishAt = null, eps = null, penAt = null
  const gy = g.gy
  /** card 14: his sugar cane (h blocks, its column at x) cut above its bottom block at tc: the blocks over it break
   *  with it and drop a cane each (minecraft.wiki: Sugar Cane breaks at once; a cane loses its support and drops); they
   *  are his at tEnd. */
  const caneCut = (x, h, tc, tEnd) => {
    tileOn('sugarCane', x, 0)
    for (let r = 2; r <= h; r++) {
      thing('back', { k: 'tile', n: 'sugarCane' }, (t) => ({ x, y: gy - r * B, o: t < tc ? 1 : 0 }))
      drop('sugarCane', { x: x + 2 + 2.5 * (r - 2), y: gy, t0: tc + 30 * (r - 2), from: { x: x + 4, y: gy - r * B + 4 }, by: tl })
    }
    ops.push([tEnd, { cane: h - 1 }])
  }

  if (v.act === 'fell' || (v.act === 'farfell' && Number.isFinite(p.x))) {
    // he chops every log of his tree with his axe, bottom to top (a log's break time with his tier's axe, then the 5
    // ticks), looking up at each; the leaves then decay and drop what they drop; he picks it all up
    // ('farfell': his tree spot bare and no sapling, he walks out to the nearest far tree on his home side
    // (p.x its spot's left, p.i which; the far ground's stand-in, its trunk one block in: farTreeCells) and fells it the
    // same way, its leaves' drops the game's for a tree of his wood (a sapling 1 in 20 a leaf); then home to his stand)
    const far = v.act === 'farfell'
    const logs = far ? 3 : Math.max(1, p.logs || 5), axe = p.axe || 'axe-' + (g.tier || 'diamond')
    const lm = p.axe ? breakMs('log', String(p.axe).slice(4), true) : g.logMs || 400
    const tx = far ? p.x + B : g.trunk, cx = tx + B2, home = g.stand, stand = far ? r2(tx + B + 2) : home
    const script = [{ idle: 300, hand: axe }, ...(far ? [{ walk: stand, id: 'out' }] : [])]
    for (let i = 1; i <= logs; i++) {
      const hgt = (i - 0.5) * B - 1.62 * B // the log's middle over his eyes, GUI px
      script.push({ mine: lm, look: r2(-Math.atan2(hgt, Math.abs(stand - cx)) * (180 / Math.PI) * 0.8), id: 'l' + i }, { idle: DELAY })
    }
    script.push({ idle: 2600, look: -30, id: 'watch' }, { walk: tx - 2 * B - 2, look: 0, id: 'p1' }, { walk: home, id: 'p2' }, { idle: 500, id: 'end' })
    tl = timeline(script, { x: home, y: gy, face: home < cx ? 1 : -1, hand: axe })
    // (a bee nest beside the trunk keeps its cell: no leaf grows there)
    const V = far ? farTreeCells(g.kind).V : treeCells(logs, g.kind).V.filter(([c, row]) => !(g.nest && c === -1 && row === g.nest.r))
    for (let i = 1; i <= logs; i++) {
      const s = tl.at('l' + i)
      thing('back', { k: 'tile', n: g.wood[0] }, (t) => ({ x: tx, y: gy - i * B, o: t < s.t0 + lm ? 1 : 0 }))
      crack(tx, gy - i * B, s.t0, lm)
      drop(g.logItem || 'log', { x: cx - 1, y: gy, t0: s.t0 + lm, from: { x: cx, y: gy - i * B + 4 }, by: tl, cube: true })
    }
    const w = tl.at('watch').t0, r = K.rng(K.hashStr(`leaves|${v.t0}`))
    const times = V.map(() => w + 200 + r() * 2200)
    V.forEach(([c, row], i) => thing('back', { k: 'tile', n: g.wood[1] }, (t) => ({ x: tx + c * B, y: gy - row * B, o: t < times[i] ? 1 : 0 })))
    // (in a snowy world a tree the world grew (his own as it spawned, a far one: p.snow) carries a snow layer on the
    // highest block of each column (the game's freeze_top_layer); it goes with the block under it)
    if (p.snow) {
      const top = new Map()
      V.forEach(([c, row], i) => { const q = top.get(c); if (!q || row > q[0]) top.set(c, [row, times[i]]) })
      for (let i = 1; i <= logs; i++) { const q = top.get(0); if (!q || i > q[0]) { const s = tl.at('l' + i); top.set(0, [i, s.t0 + lm]) } }
      for (const [c, [row, tg]] of top) thing('back', { k: 'snow' }, (t) => ({ x: tx + c * B, y: gy - row * B, o: t < tg ? 1 : 0 }))
    }
    // the drops he rolled (inventory.ts): each from a leaf block, landing under it
    let k = 0
    for (const [item, n] of p.drops || []) for (let j = 0; j < n; j++) {
      const [c, row] = V[(k * 7 + 3) % V.length], ti = times[(k * 7 + 3) % V.length]
      drop(item, { x: tx + c * B + B2, y: gy, t0: ti, from: { x: tx + c * B + B2, y: gy - row * B + 4 }, by: tl }); k++
    }
    ops.push([tl.at('l' + logs).t0 + lm, far ? { far: true } : { felled: true }], [tl.at('end').t0, { give: [[g.logItem || 'log', logs], ...(p.drops || [])] }])
  } else if (v.act === 'plant' || v.act === 'bonemeal') {
    // he plants the sapling where the trunk stood, then uses his bone meal on it, green sparkles each time, until it
    // grows (each use grows it a stage 45% of the time, two stages); then he looks up at the new tree
    const tx = g.trunk, cx = tx + B2, stand = g.stand, uses = p.uses || [], plant = v.act === 'plant'
    const script = [{ idle: 400, hand: plant ? g.saplingItem || 'sapling' : 'boneMeal' }]
    if (plant) script.push({ swing: 1, look: 25, id: 'plant' }, { idle: 500 })
    uses.forEach((_, i) => script.push({ swing: 1, look: 25, hand: 'boneMeal', id: 'm' + i }, { idle: 450 }))
    script.push({ idle: p.grows ? 2600 : 900, look: p.grows ? -35 : 0, id: 'grown' }, { idle: 400, look: 0, id: 'end' })
    tl = timeline(script, { x: stand, y: gy, face: stand < cx ? 1 : -1 })
    const t0 = plant ? tl.at('plant').t0 + 150 : 0, last = uses.length ? tl.at('m' + (uses.length - 1)).t0 + 150 : t0
    const grow = p.grows ? last : 1e9
    thing('back', { k: 'tile', n: g.sapling, half: true }, (t) => ({ x: tx, y: gy - B, o: t >= t0 && t < grow ? 1 : 0 }))
    uses.forEach((_, i) => sparkle(cx, gy - 4, tl.at('m' + i).t0 + 80))
    if (p.grows) {
      const { L, V } = treeCells(p.logs || 5, g.kind)
      for (const [c, row] of L) thing('back', { k: 'tile', n: g.wood[0] }, (t) => ({ x: tx + c * B, y: gy - row * B, o: t >= grow ? 1 : 0 }))
      for (const [c, row] of V) thing('back', { k: 'tile', n: g.wood[1] }, (t) => ({ x: tx + c * B, y: gy - row * B, o: t >= grow ? 1 : 0 }))
    }
    ops.push([plant ? t0 : 0, { plant: plant, uses: uses.length, grows: !!p.grows }])
  } else if (v.act === 'table') {
    // he makes the crafting table in his own 2x2 grid (crafting is instant; from outside he stands a moment), and places
    // it in the house's corner
    const stand = g.stand, face = g.table < stand ? -1 : 1
    tl = timeline([{ idle: 1200 }, { idle: 300, hand: 'craftingTable' }, { swing: 1, look: 20, id: 'place' }, { idle: 900, hand: null, look: 0, id: 'end' }], { x: stand, y: gy, face })
    const tp = tl.at('place').t0 + 120
    thing('back', { k: 'tile', n: 'craftingTableFront' }, (t) => ({ x: g.table, y: gy - B, o: t >= tp ? 1 : 0 }))
    ops.push([tp, { table: true }])
  } else if (v.act === 'craft' || v.act === 'chest' || v.act === 'store') {
    // the table: he uses it and stands while its window is open (crafting is instant and silent); the window drawn
    // small beside him is what his screen shows. The chest: made there from 8 planks and placed beside the table; then
    // he opens it (the lid on its back hinge, 0.5 s), puts away what he does not need, and closes it.
    const stand = g.stand, face = g.table < stand ? -1 : 1
    const make = v.act === 'craft' ? p.make : v.act === 'chest' ? 'chest' : null
    const script = []
    if (make) script.push({ idle: 300 }, { swing: 1, id: 'use' }, { idle: 2200, id: 'open' }, { idle: 600, hand: make === 'composter' ? 'composter' : make, id: 'hold' })
    if (v.act === 'chest') script.push({ swing: 1, look: 15, id: 'place' }, { idle: 300, hand: null, look: 0 })
    if (v.act === 'chest' || v.act === 'store') {
      const put = (p.put && p.put[0] && p.put[0][0]) || null
      script.push({ idle: 200, hand: put }, { swing: 1, id: 'lidOpen' }, { idle: 1900, id: 'in' }, { idle: 400, hand: null, id: 'close' })
    }
    script.push({ idle: 600, id: 'end' })
    tl = timeline(script, { x: stand, y: gy, face })
    if (make) {
      const a = tl.at('use').t0 + 200, b = tl.at('hold').t0
      // (drawn small over the house, beside him, as the page drew it beside him: what his screen shows)
      // (p.pre, a craft made first for it, shown before it: card 42's iron ingot into nine nuggets)
      const m = p.pre ? r2(a + (b - a) / 2) : a
      if (p.pre) thing('top', { k: 'inset', grid: RECIPE_GRIDS[p.pre] || null, out: p.pre }, (t) => ({ x: Math.min(g.table, g.chest ?? g.table) - 6, y: gy - 9 * B - 2, o: t >= a && t < m ? 1 : 0 }))
      thing('top', { k: 'inset', grid: p.grid || RECIPE_GRIDS[make] || null, out: make }, (t) => ({ x: Math.min(g.table, g.chest ?? g.table) - 6, y: gy - 9 * B - 2, o: t >= m && t < b ? 1 : 0 }))
    }
    if (v.act === 'chest' || v.act === 'store') {
      // the chest faces him (placed from where he stands): its base, then its lid on the back hinge. The lid: openness up
      // 0.1 a tick from the use, down 0.1 a tick from the close; its angle (1 - (1 - openness)^3) x 90, the front going up
      const tp = v.act === 'chest' ? tl.at('place').t0 + 120 : 0, faceLeft = face > 0
      thing('back', { k: 'chestBase', x: g.chest, faceLeft }, (t) => ({ x: 0, y: 0, o: t >= tp ? 1 : 0 }))
      if (v.act === 'chest') ops.push([tp, { chest: true }])
      const o0 = tl.at('lidOpen').t0 + 50, cl = tl.at('close').t0
      const open = (t) => (t < o0 ? 0 : t < cl ? Math.min(1, (t - o0) / 500) : Math.max(0, 1 - (t - cl) / 500))
      thing('back', { k: 'chestLid' }, (t) => ({ x: faceLeft ? g.chest + 7.5 : g.chest + 0.5, y: gy - 4.5, r: r2((faceLeft ? 1 : -1) * 90 * (1 - (1 - open(t)) ** 3)), sx: faceLeft ? 1 : -1, o: t >= tp ? 1 : 0 }))
      ops.push([cl, { store: p.put || [] }])
    }
    // (the chest's own change makes it: crafted and placed)
    // (the bucket from iron ingots he holds: held)
    if (make && v.act === 'craft') ops.push([tl.at('use').t0 + 200, { craft: make, n: p.n || 1, ...(p.held ? { held: true } : {}) }])
  } else if (v.act === 'compost') {
    // the composter by the farm (placed first when he has just made one); he drops in his spare seeds, saplings and
    // wheat, one use each; a green speck rises from a use that took a layer; ready (7 layers, then 1 s), he takes the
    // bone meal out
    const stand = g.stand, face = g.box < stand ? -1 : 1, feed = p.feed || []
    const script = [{ idle: 300, hand: p.place ? 'composter' : (feed[0] && feed[0][0]) || null }]
    if (p.place) script.push({ swing: 1, look: 20, id: 'place' }, { idle: 300, look: 0, hand: (feed[0] && feed[0][0]) || null })
    feed.forEach(([id], i) => script.push({ swing: 1, hand: id, id: 'f' + i }, { idle: 300 }))
    if (p.ready) script.push({ idle: 1000, id: 'wait' }, { swing: 1, hand: null, id: 'take' }, { idle: 500 })
    script.push({ idle: 600, hand: null, id: 'end' })
    tl = timeline(script, { x: stand, y: gy, face })
    if (p.place) { const tp = tl.at('place').t0 + 120; thing('back', { k: 'tile', n: 'composterSide' }, (t) => ({ x: g.box, y: gy - B, o: t >= tp ? 1 : 0 })) }
    feed.forEach(([, took], i) => { if (took) for (let j = 0; j < 4; j++) { const t0 = tl.at('f' + i).t0 + 80 + j * 60; thing('front', { k: 'speck' }, (t) => { const d = t - t0; return d < 0 || d > 700 ? { x: g.box + B2, y: gy - B - 1, o: 0 } : { x: g.box + B2 + (j - 1.5) * 1.2 * (d / 700), y: gy - B - 1 - 5 * (d / 700), o: 1 - (d / 700) ** 2 } }) } })
    if (p.ready) drop('boneMeal', { x: g.box + B2, y: gy, t0: tl.at('take').t0 + 60, from: { x: g.box + B2, y: gy - B - 1 }, by: tl })
    ops.push([tl.at('end').t0, { compost: true, ...(p.place ? { placed: true } : {}) }])
  } else if (v.act === 'boat') {
    // with a boat he places it on the water, gets in, rows across and back, gets out and breaks it (two hits); it drops
    // and he picks it up
    // (card 14, his sugar cane on the far bank: he rows to the water's edge, the boat's bow at the bank, and cuts it
    // from his seat; within reach, and its drops land within his pick-up reach)
    const cut = p.cane && g.cane != null
    const [w0, w1] = g.water, b0 = w0 + B + 2, b1 = cut ? w1 - 6 : w1 - B - 2
    tl = timeline([{ idle: 300, hand: p.boat || 'boat' }, { swing: 1, id: 'place' }, { hop: [b0, gy + 5], ms: 400, hand: null, id: 'in' }, { ride: b1, pose: 'ride', id: 'row1' },
      ...(cut ? [{ swing: 1, pose: 'ride', look: -20, id: 'cut' }, { ms: 900, pose: 'ride', look: 0, id: 'mid' }] : [{ ms: 500, pose: 'ride', id: 'mid' }]),
      { ride: b0, pose: 'ride', id: 'row2' }, { hop: [g.stand, gy], ms: 450, id: 'out' }, { swing: 1, id: 'h1' }, { swing: 1, id: 'h2' }, { idle: 900, id: 'end' }], { x: g.stand, y: gy, face: 1 })
    const pl = tl.at('place').t0 + 120, br = tl.at('h2').t1
    const rideAt = (t) => (t >= tl.at('in').t1 && t < tl.at('out').t0 ? tl.pos(t).x : t < tl.at('row1').t0 ? b0 : t < tl.at('out').t0 ? tl.pos(t).x : b0)
    const rowing = (t) => ['row1', 'row2'].some((n) => t >= tl.at(n).t0 && t < tl.at(n).t1)
    thing('over', { k: 'boat' }, (t) => ({ x: r2(rideAt(t)), y: gy + 2.5, o: t >= pl && t < br ? 1 : 0, sx: t >= tl.at('row2').t0 && t < tl.at('out').t0 ? -1 : 1 }))
    thing('over', { k: 'oar' }, (t) => ({ x: r2(rideAt(t) + 2), y: gy - 1.5, r: rowing(t) ? r2(40 * Math.sin((2 * Math.PI * t) / 700)) : 20, o: t >= tl.at('in').t1 && t < tl.at('out').t0 ? 1 : 0 }))
    drop(p.boat || 'boat', { x: b0 - 2, y: gy, t0: br, from: { x: b0, y: gy }, by: tl })
    if (cut) caneCut(g.cane, p.cane, tl.at('cut').t0 + 50, tl.at('mid').t1)
  } else if (v.act === 'swim') {
    // no boat: he swims across at the surface (head and shoulders out, the walking strokes, 2.20 blocks a second), out
    // up the far bank, and back the same way. (Sprint-swimming only while sprinting: he walks here, so never.)
    const [w0, w1] = g.water, fl = gy + 13 // floating: his feet 1.6 blocks under the surface [unsure], as the page
    // (card 14: out on the far bank he cuts his sugar cane, standing in its column: it has no body)
    const cut = p.cane && g.cane != null
    tl = timeline([{ idle: 400 }, { walk: w0 - 2 }, { tread: w0 + 1, y: fl, speed: SPEED * 0.8 }, { tread: w1 - 1.6 }, { climb: gy + 1, speed: 0.048 }, { jump: [w1 + 1, gy], v0: 0.235 },
      ...(cut ? [{ swing: 1, look: -20, id: 'cut' }, { idle: 900, look: 0 }, { idle: 300, id: 'far' }] : [{ idle: 800, id: 'far' }]),
      { walk: w1 - 2 }, { tread: w1 - 1, y: fl, speed: SPEED * 0.8 }, { tread: w0 + 1.6 }, { climb: gy + 1, speed: 0.048 }, { jump: [w0 - 1, gy], v0: 0.235 }, { walk: g.stand }, { idle: 400, id: 'end' }], { x: g.stand, y: gy, face: 1 })
    tl.wet = true
    if (cut) caneCut(g.cane, p.cane, tl.at('cut').t0 + 50, tl.at('far').t1)
    // (the water in front of him: he is in it, head and shoulders out)
    thing('front', { k: 'water', w: w1 - w0 }, () => ({ x: w0, y: gy + 0.5, o: 1 }))
  } else if (v.act === 'harvest' || v.act === 'bonewheat' || v.act === 'till') {
    // cards 8, 11 and 9: his crops (the farm's two, or the garden's one: p.at 'g0'), side on, on his left; he steps
    // in front of the farthest (one step: from there every crop is within his reach, 4.5 blocks, and what they drop
    // within his pick-up reach; the page walked him crop by crop, which costs the band's picture more than it has) and
    // works them, the nearest first
    const cells = p.at === 'g0' ? [g.g0] : g.cells || [], front = (c) => c + B + 3
    const order = cells.map((c, i) => [c, i]).sort((a, b) => b[0] - a[0])
    const script = [], there = { walk: front(Math.min(...cells)) }
    if (v.act === 'harvest') {
      // card 8: he breaks each ripe crop (at once: a crop has no hardness), its wheat and seeds pop out; with a seed in
      // hand he plants one at once on the bare farmland, else once he has picked up what the crops dropped
      let seeds = Math.max(0, p.seeds || 0)
      const later = []
      script.push({ idle: 300, hand: seeds > 0 ? 'wheatSeeds' : null }, there)
      for (const [, i] of order) {
        script.push({ swing: 1, look: 25, id: 'b' + i }, { idle: 250 })
        if (seeds > 0) { seeds--; script.push({ swing: 1, id: 'r' + i }, { idle: 200 }) } else later.push(i)
      }
      if (later.length) { script.push({ idle: 900, look: 0 }, { idle: 100, hand: 'wheatSeeds', look: 25 }); for (const i of later) script.push({ swing: 1, id: 'r' + i }, { idle: 200 }) }
    } else if (v.act === 'bonewheat') {
      // card 11: bone meal on each young crop, 2 to 5 stages a use (rolled: inventory.ts), green sparkles each time
      script.push({ idle: 300, hand: 'boneMeal' }, there)
      ;(p.uses || []).forEach((_, j) => script.push({ swing: 1, look: 25, id: 'm' + j }, { idle: 600 }))
      script.push({ idle: 500, look: 0 })
    } else {
      // card 9: his hoe on the grass block (it turns to farmland at once), then a seed on it
      script.push({ idle: 300, hand: p.hoe || 'hoe-diamond' }, { walk: front(cells[0]) }, { swing: 1, look: 25, id: 't' }, { idle: 300 }, { swing: 1, hand: 'wheatSeeds', id: 's' }, { idle: 700, look: 0 })
    }
    // (the last seed or bone meal used: his hand is empty; p.left, inventory.ts)
    script.push({ idle: 400, look: 0, ...(p.left === 0 ? { hand: null } : {}) }, { walk: g.stand }, { idle: 500, face: -1, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: -1 })
    const end = tl.at('end').t0, hit = (id) => tl.at(id).t0 + 50
    if (v.act === 'harvest') {
      order.forEach(([c, i]) => {
        const tb = hit('b' + i), tr = hit('r' + i)
        tileOn('wheat7', c, 0, tb); tileOn('wheat0', c, tr)
        // each crop drops its wheat and its seeds (1 to 4: inventory.ts rolled them), each an item on the ground
        drop('wheat', { x: c + 2.5, y: gy, t0: tb + 20, from: { x: c + 4, y: gy - 4 }, by: tl })
        drop('wheatSeeds', { x: c + 5.5, y: gy, t0: tb + 50, from: { x: c + 4, y: gy - 4 }, by: tl })
      })
      ops.push([end, { harvest: p.at || 'farm', n: cells.length }])
    } else if (v.act === 'bonewheat') {
      const st = cells.map((_, i) => Math.max(0, Math.min(7, (p.st || [])[i] ?? 0)))
      const marks = cells.map((_, i) => [[0, st[i]]])
      ;(p.uses || []).forEach(([i, k], j) => { const at = hit('m' + j); st[i] = Math.min(7, st[i] + k); marks[i].push([at, st[i]]); sparkle(cells[i] + B2, gy - 4, at + 30) })
      marks.forEach((m, i) => m.forEach(([a, s], j) => tileOn('wheat' + s, cells[i], a, j + 1 < m.length ? m[j + 1][0] : 1e9)))
      ops.push([end, { bone: p.at || 'farm', uses: p.uses || [] }])
    } else {
      thing('back', { k: 'farm', n: 'farmlandDry' }, (t) => ({ x: cells[0], y: gy, o: t >= hit('t') ? 1 : 0 }))
      tileOn('wheat0', cells[0], hit('s'))
      ops.push([hit('s'), { till: true }])
    }
  } else if (v.act === 'berries' || v.act === 'flowers' || v.act === 'garden') {
    // cards 16, 12 and 13, the garden by the house (window only): G0 left of G1, his stand in G1, by the house's wall
    const script = [{ idle: 300, hand: v.act === 'flowers' ? 'boneMeal' : v.act === 'garden' && !p.from ? p.plant : null }]
    const step = (x) => (x < g.stand - B ? [{ walk: x + B + 3 }] : [])
    if (v.act === 'berries') script.push({ swing: 1, look: 20, id: 'use' }, { idle: 1000, look: 0 })
    else if (v.act === 'flowers') {
      script.push({ swing: 1, look: 55, id: 'bm' }, { idle: 1500, look: 0, ...(p.left === 0 ? { hand: null } : {}) })
      if (p.pick) script.push({ idle: 100, hand: null }, ...step(p.pick[0]), { swing: 1, look: 25, id: 'pick' }, { idle: 900, look: 0 }, { walk: g.stand })
    } else {
      if (p.from) script.push(...(p.from[0] > g.stand ? [{ walk: p.from[0] - 3 }] : step(p.from[0])), { swing: 1, look: 25, id: 'pick' }, { idle: 900, look: 0 }, { walk: g.stand }, { idle: 100, hand: p.plant })
      script.push({ swing: 1, look: 55, face: -1, id: 'plant' }, { idle: 1200, look: 0, ...(p.left === 0 ? { hand: null } : {}) })
    }
    script.push({ idle: 400, face: -1, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: -1 })
    const end = tl.at('end').t0, hit = (id) => tl.at(id).t0 + 50
    if (v.act === 'berries') {
      // card 16: the ripe bush gives 2 or 3 berries (one stack) and goes back to its first stage
      tileOn('berryBush3', g.g0, 0, hit('use')); tileOn('berryBush1', g.g0, hit('use'))
      drop('sweetBerries', { x: g.g0 + 5, y: gy, t0: hit('use') + 10, from: { x: g.g0 + 4, y: gy - 5 }, by: tl })
      ops.push([end, { berries: p.n || 2 }])
    } else if (v.act === 'flowers') {
      // card 12: bone meal on the grass of G1: short grass and now and then a flower come up round it (rolled:
      // inventory.ts), green sparkles; he picks a flower that came up outside his garden
      const t0 = hit('bm')
      sparkle(g.g1 + B2, gy - 3, t0 + 10); sparkle(g.g1 + 2, gy - 2, t0 + 120); sparkle(g.g1 + 6, gy - 4, t0 + 240)
      ;(p.plants || []).forEach(([x, n], i) => tileOn(n, x, t0 + 300 + i * 90, p.pick && p.pick[0] === x ? hit('pick') : 1e9))
      if (p.pick) drop(p.pick[1], { x: p.pick[0] + 4, y: gy, t0: hit('pick') + 10, from: { x: p.pick[0] + 4, y: gy - 4 }, by: tl })
      ops.push([end, { grow: p.plants || [], pick: p.pick || null }])
    } else {
      // card 13: a flower he picked (a wild one of the near ground, or one bone meal brought up) planted on G1
      if (p.from) { tileOn(p.from[1], p.from[0], 0, hit('pick')); drop(p.from[1], { x: p.from[0] + 4, y: gy, t0: hit('pick') + 10, from: { x: p.from[0] + 4, y: gy - 4 }, by: tl }) }
      if (p.was) tileOn(p.was, g.g1, 0, hit('plant'))
      tileOn(p.plant, g.g1, hit('plant'))
      ops.push([end, { gplant: p.plant, from: p.from || null }])
    }
  } else if (v.act === 'fish') {
    // card 21: he casts (a swing: the bobber flies out and lands a block into the pond), waits for a bite (the
    // game's wait, rolled by inventory.ts: 100 to 600 ticks, then 20 to 80 while a fish comes; his stay at the pond is
    // as long as the longest wait), reels in 6 ticks after the bobber is pulled under, and the catch flies to him; then
    // he casts again while a bite can still come before he goes on (p.casts: [wait ticks, catch, how many] each). A cast
    // that has no bite while he can stay is reeled in empty, as a player does
    const end = STAY.fish - 200, casts = []
    const script = [{ idle: 400, hand: 'fishingRod' }]
    let t = 400
    for (const [w, id, nn] of p.casts || []) {
      if (casts.length && end - t < 300 + 60 + CAST_MS + 100 * TICK + 1250) break // (no bite could come before he goes)
      const cast = t, land = cast + 60 + CAST_MS, bite = land + w * TICK
      const caught = !!id && bite + REACT_MS + 300 + CATCH_MS + 500 <= end
      const reel = caught ? bite + REACT_MS : Math.max(cast + 400, end - 300 - CATCH_MS - 500)
      casts.push({ cast, land, bite: bite < reel + 60 ? bite : null, reel, caught, id, n: nn || 1 })
      script.push({ swing: 1, hand: 'fishingRod', id: 'c' + casts.length }, { idle: reel - cast - 300, hand: 'fishingRodCast' }, { swing: 1, hand: 'fishingRod', id: 'r' + casts.length })
      t = reel + 300
      if (!caught) break
      script.push({ idle: CATCH_MS + 200 }); t += CATCH_MS + 200
    }
    script.push({ idle: Math.max(100, end - t), id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: 1 })
    // (the look draws the bobber, its line and the catches from these moments: look/world.js, as cheap as the band's)
    const bx = g.water[0] + B
    for (const c of casts) if (c.caught) ops.push([c.reel + 60 + CATCH_MS, { give: [[c.id, c.n]] }])
    fishAt = { casts, bx }
  } else if (v.act === 'campfire' || v.act === 'cook') {
    // card 17: the campfire made at the table (a stick over sticks round his coal or charcoal, over 3 logs) and
    // placed in front of the house's left part, lit; or his raw fish put on it, a use each (it holds 4; each cooks in 30 s
    // and pops off beside it: look/world.js draws that from his inventory, inventory.ts gives it to him when he next
    // passes within a block of it)
    // (he walks only as far as he must to reach it: the campfire is within the game's reach of his corner, 4.5 blocks from
    // his eyes, so he puts his fish on it from there)
    const stand = g.stand, by = Math.min(stand, reachX(g.fire + B / 2, 7 / 16)), face = g.table < stand ? -1 : 1, fish = p.fish || []
    const script = []
    // (p.have: one he made before, in his hand at once)
    if (v.act === 'campfire') script.push(...(p.have ? [{ idle: 300, hand: 'campfire', id: 'hold' }] : [{ idle: 300 }, { swing: 1, id: 'use' }, { idle: 2200, id: 'open' }, { idle: 300, hand: 'campfire', id: 'hold' }]), { walk: by }, { swing: 1, look: 20, id: 'place' }, { idle: 500, hand: null, look: 0 })
    else {
      script.push({ idle: 300, hand: (fish[0] || [])[0] || null }, { walk: by })
      fish.forEach(([id], i) => script.push({ swing: 1, look: 20, hand: id, id: 'c' + i }, { idle: 150 }))
      script.push({ idle: 400, look: 0, ...(p.left === 0 ? { hand: null } : {}) })
    }
    script.push({ walk: stand }, { idle: 300, face, id: 'end' })
    tl = timeline(script, { x: stand, y: gy, face })
    if (v.act === 'campfire') {
      const tp = tl.at('place').t0 + 120
      if (!p.have) {
        const a = tl.at('use').t0 + 200, b = tl.at('hold').t0
        thing('top', { k: 'inset', grid: campfireGrid(p.fuel || 'coal', p.log || g.log || 'log'), out: 'campfire' }, (t) => ({ x: Math.min(g.table, g.chest ?? g.table) - 6, y: gy - 9 * B - 2, o: t >= a && t < b ? 1 : 0 }))
        ops.push([a, { craft: 'campfire', fuel: p.fuel || 'coal' }])
      }
      thing('back', { k: 'campfire' }, (t) => ({ x: g.fire, y: gy - B, o: t >= tp ? 1 : 0 }))
      ops.push([tp, { fire: true }])
    } else fish.forEach(([id], i) => ops.push([tl.at('c' + i).t0 + 120, { cook: id }]))
  } else if (v.act === 'gapple') {
    // card 19: eight gold ingots round an apple at the table make a golden apple; he eats it (32 ticks: 1.6 s; Java
    // shows no eating pose from outside, only the food's crumbs at his mouth; a golden apple can be eaten when he is full)
    const stand = g.stand, face = g.table < stand ? -1 : 1
    tl = timeline([{ idle: 300 }, { swing: 1, id: 'use' }, { idle: 2200, id: 'open' }, { idle: 300, hand: 'goldenApple', id: 'hold' }, { idle: 1600, id: 'eat' }, { idle: 500, hand: null, id: 'end' }], { x: stand, y: gy, face })
    const a = tl.at('use').t0 + 200, e = tl.at('eat')
    thing('top', { k: 'inset', grid: RECIPE_GRIDS.goldenApple, out: 'goldenApple' }, (t) => ({ x: Math.min(g.table, g.chest ?? g.table) - 6, y: gy - 9 * B - 2, o: t >= a && t < tl.at('hold').t0 ? 1 : 0 }))
    crumbs(e.t0, 'goldenApple', stand, face)
    ops.push([a, { craft: 'goldenApple', n: 1, held: true }], [e.t1, { eat: 'goldenApple' }])
  } else if (v.act === 'cake' || v.act === 'slice') {
    // card 20: the cake (three milk buckets, two sugar, an egg, three wheat at the table; the buckets stay his)
    // placed on the house's floor, then a slice a use while he is not full (2 hunger points and 0.4 saturation a slice,
    // 7 slices; a placed cake cannot be picked up again: minecraft.wiki Cake); later visits eat on from it (p.b: the
    // slices gone before)
    const stand = g.stand, face = g.table < stand ? -1 : 1, by = Math.min(stand, reachX(g.cake + B / 2, 0.5)), n = p.slices || 0, b0 = v.act === 'slice' ? p.b || 0 : 0
    // (a cake is placed alone: its slices are eaten on the visits after; p.have: one he holds)
    const script = v.act === 'cake' ? [...(p.have ? [{ idle: 300, hand: 'cake', id: 'hold' }] : [{ idle: 300 }, { swing: 1, id: 'use' }, { idle: 2200, id: 'open' }, { idle: 300, hand: 'cake', id: 'hold' }]), { walk: by }, { swing: 1, look: 25, id: 'place' }, { idle: 400, hand: null }] : [{ idle: 300 }, { walk: by }]
    for (let i = 0; i < n; i++) script.push({ swing: 1, look: 25, id: 's' + i }, { idle: 600 })
    script.push({ idle: 300, look: 0 }, { walk: stand }, { idle: 300, face, id: 'end' })
    tl = timeline(script, { x: stand, y: gy, face })
    const ts = [v.act === 'cake' ? tl.at('place').t0 + 120 : 0, ...Array.from({ length: n }, (_, i) => tl.at('s' + i).t0 + 120), 1e9]
    for (let i = 0; i <= n; i++) if (b0 + i < 7) thing('back', { k: 'cake', b: b0 + i }, (t) => ({ x: g.cake, y: gy - B, o: t >= ts[i] && t < ts[i + 1] ? 1 : 0 }))
    if (v.act === 'cake') {
      if (!p.have) {
        const a = tl.at('use').t0 + 200
        thing('top', { k: 'inset', grid: RECIPE_GRIDS.cake, out: 'cake' }, (t) => ({ x: Math.min(g.table, g.chest ?? g.table) - 6, y: gy - 9 * B - 2, o: t >= a && t < tl.at('hold').t0 ? 1 : 0 }))
        ops.push([a, { craft: 'cake', n: 1 }])
      }
      ops.push([ts[0], { cake: true }])
    }
    for (let i = 0; i < n; i++) ops.push([ts[i + 1], { slice: 1 }])
  } else if (/^(wildpumpkin|stem|pumpkin|bonestem)$/.test(v.act) && g.patch) {
    // card 15, his pumpkin patch left of his tree (g.patch: w the wild pumpkin's cell, p the stem's, t the cell under
    // the tree's crown): he breaks the wild pumpkin with his axe (hardness 1: 0.2 s with diamond) and makes its 4 seeds
    // in his own 2x2 grid (instant: from outside he stands a moment); he tills the stem's cell with his hoe and plants a
    // seed (dry farmland); he breaks a pumpkin his stem set beside it (the stem stays, straight again, and grows
    // another); his spare bone meal grows the stem 2 to 5 stages a use (none to the pumpkin: minecraft.wiki Pumpkin Seeds)
    const pt = g.patch, near = pt.p + 6, right = (x) => x + B + 3
    const pm = p.axe ? breakMs('pumpkin', String(p.axe).slice(4), true) : 200
    const script = [{ idle: 300, hand: v.act === 'bonestem' ? 'boneMeal' : v.act === 'stem' ? p.hoe || 'hoe-diamond' : p.axe || 'axe-diamond' }]
    const side = v.act === 'pumpkin' ? (p.side === 't' ? pt.t : pt.w) : pt.w
    if (v.act === 'wildpumpkin' || v.act === 'pumpkin') {
      script.push({ walk: side === pt.w ? near : right(pt.t) }, { mine: pm, look: 25, id: 'm' }, { idle: 250, look: 0 }, { idle: 900, id: 'pick' })
      if (v.act === 'wildpumpkin' && !p.keep) script.push({ idle: 300, hand: null }, { idle: 1800, id: 'craft' }, { idle: 300, hand: 'pumpkinSeeds' })
    } else if (v.act === 'stem') script.push({ walk: right(pt.p) }, { swing: 1, look: 25, id: 't' }, { idle: 300 }, { swing: 1, hand: 'pumpkinSeeds', id: 's' }, { idle: 700, look: 0, ...(p.left === 0 ? { hand: null } : {}) })
    else { script.push({ walk: right(pt.p) }); (p.uses || []).forEach((_, j) => script.push({ swing: 1, look: 25, id: 'b' + j }, { idle: 600 })); script.push({ idle: 300, look: 0, ...(p.left === 0 ? { hand: null } : {}) }) }
    script.push({ walk: g.stand }, { idle: 300, face: -1, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: -1 })
    const end = tl.at('end').t0, hit = (id) => tl.at(id).t0 + 50
    if (v.act === 'wildpumpkin' || v.act === 'pumpkin') {
      const m = tl.at('m'), tb = m.t0 + pm
      thing('back', { k: 'tile', n: 'pumpkinSide' }, (t) => ({ x: side, y: gy - B, o: t < tb ? 1 : 0 }))
      crack(side, gy - B, m.t0, pm)
      const tp = drop('pumpkin', { x: side + B2, y: gy, t0: tb, from: { x: side + B2, y: gy - 4 }, by: tl, cube: true })
      if (v.act === 'pumpkin') {
        // the stem: bent to its pumpkin, straight again once it is broken
        thing('back', { k: 'stem', a: 7, side: p.side === 't' ? 't' : 'w' }, (t) => ({ x: pt.p, y: gy - B, o: t < tb ? 1 : 0 }))
        thing('back', { k: 'stem', a: 7 }, (t) => ({ x: pt.p, y: gy - B, o: t >= tb ? 1 : 0 }))
        thing('back', { k: 'farm', n: 'farmlandDry' }, () => ({ x: pt.p, y: gy, o: 1 }))
        ops.push([tb, { patch: 'harvest' }])
      } else if (p.keep) ops.push([tb, { patch: 'wild' }]) // (kept whole for his snow golem: carving it gives the four seeds)
      else {
        const c = tl.at('craft')
        thing('top', { k: 'inset', grid: RECIPE_GRIDS.pumpkinSeeds, out: 'pumpkinSeeds' }, (t) => ({ x: pt.p - 6, y: gy - 7 * B, o: t >= c.t0 && t < c.t1 ? 1 : 0 }))
        ops.push([tb, { patch: 'wild' }], [c.t0, { craft: 'pumpkinSeeds', n: 4 }])
      }
      ops.push([tp != null ? tp : end, { give: [['pumpkin', 1]] }])
    } else if (v.act === 'stem') {
      thing('back', { k: 'farm', n: 'farmlandDry' }, (t) => ({ x: pt.p, y: gy, o: t >= hit('t') ? 1 : 0 }))
      thing('back', { k: 'stem', a: 0 }, (t) => ({ x: pt.p, y: gy - B, o: t >= hit('s') ? 1 : 0 }))
      ops.push([hit('s'), { patch: 'plant' }])
    } else {
      let a = Math.max(0, Math.min(7, p.age || 0))
      const marks = [[0, a]]
      ;(p.uses || []).forEach((k, j) => { const at = hit('b' + j); a = Math.min(7, a + k); marks.push([at, a]); sparkle(pt.p + B2, gy - 4, at + 30) })
      marks.forEach(([t0, s2], j) => thing('back', { k: 'stem', a: s2 }, (t) => ({ x: pt.p, y: gy - B, o: t >= t0 && t < (j + 1 < marks.length ? marks[j + 1][0] : 1e9) ? 1 : 0 })))
      thing('back', { k: 'farm', n: 'farmlandDry' }, () => ({ x: pt.p, y: gy, o: 1 }))
      ops.push([end, { patch: 'bone', uses: p.uses || [] }])
    }
  } else if (v.act === 'fill') {
    // card 10: at the pond he fills his empty bucket (a use on the water: the pond's sources fill in again,
    // the game's infinite water); the water bucket in his hand
    tl = timeline([{ idle: 300, hand: 'bucket' }, { swing: 1, look: 45, id: 'fill' }, { idle: 700, hand: 'waterBucket' }, { idle: 400, hand: null, look: 0, id: 'end' }], { x: g.stand, y: gy, face: 1 })
    ops.push([tl.at('fill').t0 + 120, { fill: true }])
  } else if (v.act === 'water' && Number.isFinite(g.wet)) {
    // card 10: the cell two blocks right of his crops (past the composter: within 4 blocks of both, as the
    // game's farmland wants; on his walks, so covered): he digs its grass block with his shovel (its dirt his), pours his
    // bucket's water in (the bucket empty again) and covers it, a lily pad on the water, else a slab in the hole's upper
    // half (the water under it hydrates as well); his crops' farmland turns moist at its next random tick
    const shovel = p.shovel || 'shovel-' + (g.tier || 'diamond'), cover = p.cover === 'lilyPad' ? 'lilyPad' : 'slab', wx = g.wet
    tl = timeline([{ idle: 300, hand: shovel, face: 1 }, { mine: breakMs('grass', g.tier || 'diamond', true), look: 40, id: 'dig' }, { idle: DELAY }, { idle: 150, hand: 'waterBucket' }, { swing: 1, look: 40, id: 'pour' },
      { idle: 300, hand: 'bucket' }, { idle: 150, hand: cover }, { swing: 1, look: 35, id: 'cover' }, { idle: 400, hand: null, look: 0 }, { idle: 300, face: -1, id: 'end' }], { x: g.stand, y: gy, face: 1 })
    const d = tl.at('dig'), tb = d.t0 + d.dur, tp = tl.at('pour').t0 + 120, tc = tl.at('cover').t0 + 120
    thing('back', { k: 'hole', r: 0 }, (t) => ({ x: wx, y: gy, o: t >= tb && t < tp ? 1 : 0 }))
    thing('back', { k: 'wet', cover: null }, (t) => ({ x: wx, y: gy, o: t >= tp && t < tc ? 1 : 0 }))
    thing('back', { k: 'wet', cover }, (t) => ({ x: wx, y: gy, o: t >= tc ? 1 : 0 }))
    drop('dirt', { x: wx - 2, y: gy, t0: tb, from: { x: wx + B2, y: gy + B2 }, by: tl, cube: true })
    ops.push([tl.at('end').t0, { give: [['dirt', 1]], water: cover }])
  } else if (/^(furnace|smelt|collect)$/.test(v.act) && Number.isFinite(g.furnace)) {
    // cards 23 to 26: his furnace at the house's left (the page's place). Made at the table from 8 cobblestone
    // and placed there (once); he uses it from as near his corner as the game's reach lets him (4.5 blocks from his
    // eyes): what it smelted taken out first (its window is open: a swing; the ingots in his hand), then what he smelts
    // put in, the fuel after it (each in his hand). It burns while it smelts: its front lit (look/world.js draws it as his
    // inventory has it: lit until the last item is done, 10 s an item)
    const stand = g.stand, face = g.table < stand ? -1 : 1, by = Math.min(stand, reachX(g.furnace + B2, 1)), fx = g.furnace
    const script = []
    if (v.act === 'furnace') script.push({ idle: 300 }, { swing: 1, id: 'use' }, { idle: 2200, id: 'open' }, { idle: 300, hand: 'furnace', id: 'hold' }, { walk: by }, { swing: 1, look: 15, id: 'place' }, { idle: 400, hand: null, look: 0 })
    else {
      script.push({ idle: 300, hand: p.take ? null : p.in || null }, { walk: by })
      if (p.take) script.push({ swing: 1, look: 10, id: 'take' }, { idle: 700, hand: p.take[0] }, { idle: 100, hand: p.in || null })
      if (p.in) script.push({ swing: 1, look: 10, hand: p.in, id: 'load' }, { idle: 500, hand: p.fuel || null, id: 'fuel' }, { idle: 300, hand: null })
      script.push({ idle: 200, look: 0 })
    }
    script.push({ walk: stand }, { idle: 300, face, id: 'end' })
    tl = timeline(script, { x: stand, y: gy, face })
    if (v.act === 'furnace') {
      const a = tl.at('use').t0 + 200, tp = tl.at('place').t0 + 120
      thing('top', { k: 'inset', grid: RECIPE_GRIDS.furnace, out: 'furnace' }, (t) => ({ x: Math.min(g.table, g.chest ?? g.table) - 6, y: gy - 9 * B - 2, o: t >= a && t < tl.at('hold').t0 ? 1 : 0 }))
      thing('back', { k: 'tile', n: 'furnaceFront' }, (t) => ({ x: fx, y: gy - B, o: t >= tp ? 1 : 0 }))
      ops.push([a, { craft: 'furnace', n: 1 }], [tp, { furnace: true }])
    } else {
      if (p.take) ops.push([tl.at('take').t0 + 120, { take: true }])
      if (p.in) {
        const tf = tl.at('fuel').t0
        thing('back', { k: 'tile', n: 'furnaceFrontOn' }, (t) => ({ x: fx, y: gy - B, o: t >= tf ? 1 : 0 }))
        ops.push([tf, { smelt: [p.in, p.n || 1, p.fuel || 'coal', p.f || 1] }])
      }
    }
  } else if (v.act === 'torches') {
    // card 24: four torches from his coal or charcoal over a stick, in his own 2x2 grid (instant: from outside
    // he stands a moment; the grid drawn small beside him, as the page does); he keeps them (stage 6 places them at dusk)
    const stand = g.stand, face = g.table < stand ? -1 : 1
    tl = timeline([{ idle: 300 }, { idle: 1800, id: 'craft' }, { idle: 700, hand: 'torch', id: 'hold' }, { idle: 300, hand: null, id: 'end' }], { x: stand, y: gy, face })
    const c = tl.at('craft')
    thing('top', { k: 'inset', grid: torchGrid(p.fuel || 'coal'), out: 'torch' }, (t) => ({ x: Math.min(g.table, g.chest ?? g.table) - 6, y: gy - 9 * B - 2, o: t >= c.t0 && t < c.t1 ? 1 : 0 }))
    ops.push([c.t0 + 100, { torches: p.fuel || 'coal' }])
  } else if (v.act === 'pot' || v.act === 'potplant') {
    // card 25: three bricks in a V at the table make a flower pot; he sets it on the table's top (a full
    // block: the house's front has no free ground left, the page's place), then plants a flower he holds in it
    const stand = g.stand, face = g.table < stand ? -1 : 1, fl = p.flower || null
    const script = v.act === 'pot' ? [{ idle: 300 }, { swing: 1, id: 'use' }, { idle: 2200, id: 'open' }, { idle: 300, hand: 'flowerPot', id: 'hold' }, { swing: 1, look: 20, id: 'place' }, { idle: 300, hand: fl }] : [{ idle: 300, hand: fl }]
    if (fl) script.push({ swing: 1, look: 20, id: 'plant' }, { idle: 300, hand: null })
    script.push({ idle: 500, look: 0, id: 'end' })
    tl = timeline(script, { x: stand, y: gy, face })
    const px = g.table + B2, tp = v.act === 'pot' ? tl.at('place').t0 + 120 : 0
    if (v.act === 'pot') {
      const a = tl.at('use').t0 + 200
      thing('top', { k: 'inset', grid: RECIPE_GRIDS.flowerPot, out: 'flowerPot' }, (t) => ({ x: Math.min(g.table, g.chest ?? g.table) - 6, y: gy - 9 * B - 2, o: t >= a && t < tl.at('hold').t0 ? 1 : 0 }))
      thing('back', { k: 'pot' }, (t) => ({ x: px, y: gy - B, o: t >= tp ? 1 : 0 }))
      ops.push([a, { craft: 'flowerPot', n: 1, held: true }], [tp, { pot: true }])
    }
    if (fl) { const tq = tl.at('plant').t0 + 120; thing('back', { k: 'potflower', n: fl }, (t) => ({ x: px, y: gy - B, o: t >= tq ? 1 : 0 })); ops.push([tq, { potplant: fl }]) }
  } else if (v.act === 'mine' && Number.isFinite(g.s)) {
    // card 22: his mine right of the dig zone (inventory.ts rolled what each block is: its stone the
    // trench's ore rolls, its ores drawn as the game's ore blocks). The first time he digs the page's staircase, the
    // shovel through the ground's top and the block under it, the pickaxe through the stone, three steps down, each with
    // the room his head needs, and mines the two blocks in front of its foot; later he breaks the cover, walks down the
    // steps and on along his tunnel at that foot, and mines one more column of it (two blocks high). Each block breaks at
    // the game's time with his tier's tool, then the 5 ticks; he drops down each step and jumps back up them; what the
    // blocks drop he picks up as he goes (what lies in the tunnel is under the window's edge: not drawn). Back on top he
    // puts the cover back, three blocks over the steps, a swing each: his stroll walks over that ground.
    const s0 = g.s, cx = (c) => s0 + c * B, cy = (r) => gy + r * B, X = (c) => r2(cx(c) + B2)
    const cells = p.cells || [], n = p.n || 0, tier = g.tier || 'diamond'
    const shovel = p.shovel || 'shovel-' + tier, pick = p.pick || 'pickaxe-' + tier, cover = p.cover || 'dirt'
    const kind = (b) => (b === 'top' ? (/^(sand|redSand)$/.test(g.top) ? g.top : 'grass') : b === 'under' ? g.under : b)
    // (the old mineshaft's corridor his tunnel meets (webCol): its cobweb cut with his shears in 0.4 s; the corridor's
    // air under it is open, nothing to break)
    const ms = (b) => (b === 'cobweb' ? WEB_MS : breakMs(kind(b), tier, true))
    const toolOf = (b) => (b === 'cobweb' ? p.shears || 'shears' : toolFor(kind(b)) === 'shovel' ? shovel : pick)
    // (his eyes 1.62 blocks over his feet; + down)
    let x = g.stand, y = gy
    const lookAt = (c, r) => r2(Math.max(-50, Math.min(70, (Math.atan2(cy(r) + B2 - (y - 13), Math.max(2, Math.abs(cx(c) + B2 - x))) * 180) / Math.PI)))
    // the torch way (minecraft.wiki Dragon Egg: a falling egg "drops as an item if it falls onto a non-full block such as
    // a torch"): the dragon egg on his mine's third block (3, 0) (p.egg). With no torch he first makes four in his own 2x2
    // grid (his coal or charcoal over a stick: p.egg.make, the fuel). From the step beside it he puts a torch on the stone two
    // under the egg's block, in (3, 2); then he breaks the egg's block: the egg falls like sand 3 blocks into the torch's
    // space, cannot stand there, and drops as an item; he picks it up, breaks the torch (it drops itself) and goes on
    const egg = p.egg && p.egg.under === 'torch' ? p.egg : null
    const script = [{ idle: 300, hand: cells.length ? toolOf(cells[0][2]) : shovel }]
    if (egg && egg.make) script.push({ idle: 1800, id: 'em' }, { idle: 200, hand: cells.length ? toolOf(cells[0][2]) : shovel })
    const brk = (j) => { const [c, r, b] = cells[j]; if (b === 'air') return; script.push({ mine: ms(b), look: lookAt(c, r), hand: toolOf(b), id: 'c' + j }, { idle: DELAY }) }
    const go = (c, yy) => { script.push({ walk: X(c), look: 0 }); x = X(c); if (yy !== y) { script.push({ fall: yy, ms: fallMs((yy - y) / B) }); y = yy } }
    const up = (c, yy) => { script.push({ jump: [X(c), yy], look: 0 }); x = X(c); y = yy }
    const eggTrick = (jS) => {
      script.push({ idle: 150, hand: 'torch' }, { swing: 1, look: lookAt(3, 2), id: 'ep' })
      brk(jS)
      script.push({ idle: 1900, look: lookAt(3, 2), id: 'ew' }, { swing: 1, look: lookAt(3, 2), id: 'eb' }, { idle: DELAY })
    }
    let j = 0
    if (!(n > 0) && egg) {
      // (his mine's first visit with the egg on its third block: the egg's block left for last, the two under it first)
      brk(j++); go(1, gy + B); brk(j++); brk(j++); go(2, gy + 2 * B); brk(j++); brk(j++); eggTrick(j++); go(3, gy + 3 * B); brk(j++); brk(j++)
    } else if (!(n > 0)) {
      brk(j++); go(1, gy + B); brk(j++); brk(j++); go(2, gy + 2 * B); brk(j++); brk(j++); brk(j++); go(3, gy + 3 * B); brk(j++); brk(j++)
    } else if (egg) {
      // (his mine open: the cover's first two blocks, down to the second step, the egg's block (its cover's third) last)
      brk(j++); brk(j++); go(1, gy + B); go(2, gy + 2 * B); eggTrick(j++)
    } else {
      // (the cover first, from where he stands; then down the steps)
      while (j < cells.length && cells[j][1] === 0) brk(j++)
      go(1, gy + B); go(2, gy + 2 * B); go(3, gy + 3 * B)
      if (j < cells.length && cells[j][0] === 4 && cells[j][1] === 1) brk(j++)
      go(4, gy + DIG_DEEPEST * B)
      if (n > 1) go(3 + n, gy + DIG_DEEPEST * B)
      while (j + 1 < cells.length) { const c = cells[j][0]; brk(j++); brk(j++); go(c, gy + DIG_DEEPEST * B) }
    }
    script.push({ idle: 500, look: 0 })
    // back up the steps (a jump each), the tunnel walked back first
    if (y > gy + 3 * B) { if (x > X(4) + 0.5) script.push({ walk: X(4) }); up(3, gy + 3 * B) }
    if (y > gy + 2 * B) up(2, gy + 2 * B)
    if (y > gy + B) up(1, gy + B)
    if (y > gy) up(0, gy)
    script.push({ idle: 200, hand: cover })
    MINE_COVER.forEach(([c, r], i) => script.push({ swing: 1, look: lookAt(c, r), id: 'p' + i }))
    script.push({ idle: 400, hand: null, look: 0, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: 1, hand: shovel })
    // (his limbs keyed to 6 degrees, his place to 0.3 px: the visit's many short moves cost the picture more than it has)
    eps = { joint: 6, pos: 0.3, head: 3 }
    // what stands open from before: the staircase under its cover, the tunnel (one picture: look/world.js)
    if (n > 0) thing('back', { k: 'holes', cells: mineOpen(n, Number.isFinite(p.web) ? p.web : null), x: s0 }, () => ({ x: 0, y: 0, o: 1 }))
    const end = tl.at('end').t0, placed = MINE_COVER.map((_, i) => tl.at('p' + i).t0 + 120)
    // (the deepest floor each column has once he is done: what a block drops lands there)
    const floorOf = (c) => (c <= 3 ? cy(c) : cy(4))
    cells.forEach(([c, r, b, item, k], i) => {
      // (the corridor's air stands open; its cobweb hangs in its open cell until he cuts it)
      if (b === 'air') return
      const s = tl.at('c' + i), tb = s.t0 + s.dur
      const ci = MINE_COVER.findIndex(([a, q]) => a === c && q === r)
      if (b === 'cobweb') { thing('back', { k: 'tile', n: 'cobweb' }, (t) => ({ x: cx(c), y: cy(r), o: t < tb ? 1 : 0 })); return }
      // the block, where it is not the ground's own (an ore, the cover he placed), until it breaks
      if (/Ore$|^amethyst/.test(b)) thing('back', { k: 'tile', n: b, under: true }, (t) => ({ x: cx(c), y: cy(r), o: t < tb ? 1 : 0 }))
      else if (b === 'dirt' || b === 'cobble') thing('back', { k: 'blk', n: b }, (t) => ({ x: cx(c), y: cy(r), o: t < tb ? 1 : 0 }))
      // the open cell from then (the cover's, until he puts it back)
      thing('back', { k: 'hole', r }, (t) => ({ x: cx(c), y: cy(r), o: t >= tb && (ci < 0 || t < placed[ci]) ? 1 : 0 }))
      if (item && k > 0 && floorOf(c) < gy + 3.5 * B) drop(item, { x: cx(c) + B2 + (r % 2 ? -1.5 : 1.5), y: floorOf(c), t0: tb, from: { x: cx(c) + B2, y: cy(r) + B2 }, by: tl, cube: /^(dirt|cobble|sand|redSand|sandstone|terracotta)$/.test(item), cheap: true })
    })
    MINE_COVER.forEach(([c, r], i) => thing('back', { k: 'blk', n: cover }, (t) => ({ x: cx(c), y: cy(r), o: t >= placed[i] ? 1 : 0 })))
    if (egg) {
      // the torch in its cell (3, 2); the egg on its block until 2 ticks after the block breaks (a falling block's
      // delay), then falling as sand falls (fallPx) 3 blocks into the torch's space, where it drops as an item; the four
      // torches he made first, his own 2x2 grid drawn small beside him while he makes them
      if (egg.make) { const m = tl.at('em'); thing('top', { k: 'inset', grid: torchGrid(egg.make), out: 'torch' }, (t) => ({ x: g.stand - 38, y: gy - 6 * B, o: t >= m.t0 && t < m.t1 ? 1 : 0 })); ops.push([m.t0 + 100, { torches: egg.make }]) }
      const sj = cells.findIndex(([c, r]) => c === 3 && r === 0), sS = tl.at('c' + sj), tS = sS.t0 + sS.dur
      const tP = tl.at('ep').t0 + 120, tB = tl.at('eb').t0 + 60
      const f0 = tS + 2 * TICK, t1 = f0 + fallTicks(3) * TICK
      thing('back', { k: 'torch' }, (t) => ({ x: cx(3), y: cy(2), o: t >= tP && t < tB ? 1 : 0 }))
      thing('back', { k: 'egg' }, (t) => ({ x: cx(3), y: t < f0 ? gy - B : r2(gy - B + Math.min(3 * B, fallPx(t - f0))), o: t < t1 ? 1 : 0 }))
      const tp = drop('dragonEgg', { x: cx(3) + B2, y: cy(3), t0: t1, from: { x: cx(3) + B2, y: cy(2) + B2 }, by: tl, cube: true })
      drop('torch', { x: cx(3) + B2 + 1.5, y: cy(3), t0: tB, from: { x: cx(3) + B2, y: cy(2) + B2 }, by: tl })
      ops.push([tp ?? t1 + 1000, { give: [['dragonEgg', 1]], dragon: 'got' }])
    }
    const give = {}
    for (const [, , , item, k] of cells) if (item && k > 0) give[item] = (give[item] || 0) + k
    ops.push([end, { give: Object.entries(give), mine: p.n1 ?? mineCells(n).n1, cover, dug: cells.filter(([, , b]) => !/^(top|under|dirt|cobble|cobweb|air)$/.test(b)).length }])
  } else if ((v.act === 'nestfire' || v.act === 'honey') && g.nest) {
    // card 32: the bee nest on his tree's west side (g.nest: its cell's left x and its row). He walks past
    // the trunk to stand two blocks west of the nest's column (the pumpkin patch's stem cell: a plant he can stand in),
    // facing it. nestfire: the campfire he made at the table, placed on the ground under the nest (its smoke rises to it:
    // 1 to 5 blocks under, nothing solid between). honey: with its smoke under it, shears on the full nest (3 honeycomb
    // pop off it) or a glass bottle (a bottle of honey in his hand); its front shows no honey from then. Two of its bees
    // drift about it meanwhile (the page's), bobbing, calm over the smoke.
    const nx = g.nest.x, ny = gy - g.nest.r * B, at = r2(nx - 2 * B + 4)
    const tool = v.act === 'nestfire' ? 'campfire' : p.tool === 'glassBottle' ? 'glassBottle' : 'shears'
    tl = timeline([{ idle: 300, hand: tool }, { walk: at }, { face: 1, swing: 1, look: v.act === 'nestfire' ? 35 : r2(-Math.min(40, (Math.atan2((g.nest.r - 1.12) * B, 2 * B - 4) * 180) / Math.PI)), id: 'use' },
      { idle: 1300, hand: v.act === 'honey' && tool === 'glassBottle' ? 'honeyBottle' : null, look: 0 }, { idle: 200, hand: null }, { walk: g.stand }, { idle: 300, face: -1, id: 'end' }], { x: g.stand, y: gy, face: -1 })
    const tu = tl.at('use').t0 + 120
    if (v.act === 'nestfire') {
      thing('back', { k: 'campfire' }, (t) => ({ x: nx, y: gy - B, o: t >= tu ? 1 : 0 }))
      ops.push([tu, { nestfire: true }])
    } else {
      thing('back', { k: 'nest', honey: true }, (t) => ({ x: nx, y: ny, o: t < tu ? 1 : 0 }))
      thing('back', { k: 'nest', honey: false }, (t) => ({ x: nx, y: ny, o: t >= tu ? 1 : 0 }))
      let last = null
      if (tool === 'shears') for (let k = 0; k < 3; k++) { const tp = drop('honeycomb', { x: r2(nx - 2 + 2 * k), y: gy, t0: tu + 40 + 50 * k, from: { x: nx + B / 2, y: ny + 4 }, by: tl }); if (tp != null) last = Math.max(last ?? 0, tp) }
      ops.push([tu, { honey: tool }], ...(tool === 'shears' ? [[last != null ? last : tl.at('end').t0, { give: [['honeycomb', 3]] }]] : []))
      // two of its bees drifting about it, slowly, as the page drew them [our guess: the game's bees fly about their nest]
      for (const [dx, dy, ph] of [[-6, -4, 0], [5, 2, 1300]]) thing('front', { k: 'bee', face: dx < 0 ? 1 : -1 }, (t) => ({ x: r2(nx + B / 2 + dx + 3 * Math.sin((2 * Math.PI * (t + ph)) / 2600)), y: r2(ny + dy + 1.5 * Math.sin((2 * Math.PI * (t + ph)) / 1700)), o: 1 }))
    }
  } else if (/^(shear|dye|milk|breed)$/.test(v.act) && Number.isFinite(g.stand)) {
    // his animals (cards 27 to 30, and 33). First he turns to his wolf (it came to a stand behind him, on his
    // right: he arrives from the range) and uses it, his hand empty (a dye would dye its collar): it sits and waits (card
    // 33, minecraft.wiki Wolf); then the card; then, back at his stand, he uses it again and it follows him on.
    // p (inventory.ts picked them from his herd): a, b the animals, each { h (its place in herdState), j (his sheep's
    // index), x, f (its facing), k, coat }; n the wool shears take; craft: the red dye made from a poppy first; lamb: its
    // colour, lh its place in herdState.
    const stand = g.stand, mobs = []
    const besideOf = (a) => r2(a.x < stand ? a.x + 9 : a.x - 9)
    // (his wolf comes to a stand 0.8 s after him: he turns to it once it is there)
    const script = [{ idle: 1000, hand: null }, { face: 1, swing: 1, id: 'sit' }, { idle: 300 }]
    const backTo = () => script.push({ walk: stand }, { face: 1, swing: 1, hand: null, id: 'up' }, { idle: 400, id: 'end' })
    // (an animal looks at him as he comes: the game's LookAtPlayerGoal; side on, only its head's pitch shows: up a little)
    const LOOK = -12
    if (v.act !== 'breed') {
      const a = p.a || {}, item = v.act === 'shear' ? 'shears' : v.act === 'dye' ? 'redDye' : 'bucket'
      if (v.act === 'dye' && p.craft) script.push({ idle: 1800, id: 'craft' })
      script.push({ idle: 300, hand: item }, { walk: besideOf(a) }, { swing: 1, look: 25, id: 'use' }, { idle: 1200, ...(v.act === 'milk' ? { hand: 'milkBucket' } : v.act === 'dye' && !(p.dyes > 1) ? { hand: null } : {}) })
      backTo()
      tl = timeline(script, { x: stand, y: gy, face: -1 })
      const tu = tl.at('use').t0 + 120, ms = tl.D
      const kind = a.k || (v.act === 'milk' ? 'cow' : 'sheep'), wool = a.coat || 'white'
      // the animal: it looks at him, then about (the page's cow: its head turned to you a moment); a sheep's wool off, or red
      const segs = v.act === 'milk'
        ? [{ idle: tu + 300, pitch: LOOK }, { idle: 300, pitch: 0 }, { idle: 1200, yaw: 40 }, { idle: 200, yaw: 0 }]
        : [{ idle: tu, pitch: LOOK, coat: wool }, { idle: 400, coat: v.act === 'shear' ? 'shorn' + wool[0].toUpperCase() + wool.slice(1) : 'red' }, { idle: 600, pitch: 0 }]
      mobs.push({ h: a.h, kind, tl: timeline([...segs, { idle: Math.max(1, ms) }], { x: a.x, y: gy, face: a.f }), start: kind === 'sheep' ? { coat: wool } : {} })
      if (v.act === 'dye' && p.craft) {
        const c = tl.at('craft')
        thing('top', { k: 'inset', grid: RECIPE_GRIDS.redDye, out: 'redDye' }, (t) => ({ x: stand - 30, y: gy - 6 * B, o: t >= c.t0 && t < c.t1 ? 1 : 0 }))
        ops.push([c.t0 + 100, { craft: 'redDye', n: 1 }])
      }
      if (v.act === 'shear') {
        // 1 to 3 wool of its colour pop off it (minecraft.wiki Sheep); he picks them up where he stands
        const n = Math.max(1, Math.min(3, p.n || 1)), id = { white: 'whiteWool', red: 'redWool', pink: 'pinkWool' }[wool] || 'whiteWool'
        let last = null
        for (let k = 0; k < n; k++) { const tp = drop(id, { x: r2(a.x + (besideOf(a) - a.x) * (0.3 + 0.2 * k)), y: gy, t0: tu + 40 + 60 * k, from: { x: a.x, y: gy - 6 }, by: tl, cube: true }); if (tp != null) last = Math.max(last ?? 0, tp) }
        ops.push([tu, { shear: a.j }], [last != null ? last : tl.at('end').t0, { give: [[id, n]] }])
      } else if (v.act === 'dye') ops.push([tu, { dye: a.j }])
      else ops.push([tu, { milk: true }])
    } else {
      // card 29: holding wheat, he tempts his two sheep to him (they follow wheat in a player's hand, at 1.1 x their speed),
      // feeds each (a use, the nearer first), and in love they walk to each other, hearts over them; 3 s close together,
      // and a lamb stands by the first (the game's BreedGoal: 60 ticks); they go back to their spots, the lamb to its own.
      // The pair rests 5 minutes after (inventory.ts).
      const [a, b] = [p.a || {}, p.b || {}].sort((q, z) => Math.abs(q.x - stand) - Math.abs(z.x - stand))
      // (his moves are fixed: the wolf, the wheat out from 900 ms, the two feedings)
      const tF = 1600, f1 = 3700 + 120, f2 = 4300 + 120
      const tempt = mobPxMs(0.23, 1.1), walkMs = mobPxMs(0.23)
      const ax = r2(stand - 10), bx = r2(stand - 17), mid = (ax + bx) / 2, meetA = r2(mid + 3), meetB = r2(mid - 3)
      const born = Math.round(f2 + 100 + Math.max(Math.abs(ax - meetA), Math.abs(bx - meetB)) / walkMs + 3000)
      script.push({ idle: 300, hand: 'wheat' }, { idle: 1800, look: 10 }, { swing: 1, id: 'f1' }, { idle: 300 }, { swing: 1, id: 'f2' }, { idle: 500, hand: null, look: 0 }, { idle: Math.max(300, born + 1200 - 5100) })
      backTo()
      tl = timeline(script, { x: stand, y: gy, face: -1 })
      const seg = (who, x1, mx) => {
        const w1 = Math.abs(x1 - who.x) / tempt, w2 = Math.abs(mx - x1) / walkMs
        return timeline([{ idle: tF }, { walk: x1, speed: tempt, pitch: LOOK }, { idle: Math.max(1, f2 + 100 - tF - w1) }, { walk: mx, speed: walkMs, pitch: 0 }, { idle: Math.max(1, born + 600 - (f2 + 100) - w2) }, { walk: who.x, speed: walkMs }, { idle: 6000 }], { x: who.x, y: gy, face: who.f })
      }
      const tA = seg(a, ax, meetA), tB = seg(b, bx, meetB)
      // (hearts over each while in love, from his feeding to the lamb: look/world.js, rising and fading two at a time)
      mobs.push({ h: a.h, kind: 'sheep', tl: tA, start: { coat: a.coat || 'white' }, hearts: [f1, born] })
      mobs.push({ h: b.h, kind: 'sheep', tl: tB, start: { coat: b.coat || 'white' }, hearts: [f2, born] })
      // the lamb: there from its birth, by the first parent; it walks to its own spot (a baby's legs run three times as fast)
      const lx = Number.isFinite(g.lamb) ? g.lamb : stand + 8, lc = p.lamb || 'white'
      mobs.push({ h: p.lh, kind: 'lamb', tl: timeline([{ idle: born, o: 0, coat: lc }, { idle: 1200, o: 1, pitch: -12 }, { idle: 300, pitch: 0 }, { walk: lx, speed: walkMs }, { idle: 6000 }], { x: meetA, y: gy, face: lx > meetA ? 1 : -1 }), start: { coat: lc } })
      ops.push([f1, { feed: 1 }], [f2, { feed: 1 }], [born, { lamb: lc }])
    }
    penAt = { mobs, wolf: [tl.at('sit').t0 + 100, tl.at('up').t0 + 100] }
  } else if (v.act === 'egg' && Number.isFinite(g.stand) && Array.isArray(p.spots) && p.spots.length) {
    // card 31: his wolf told to sit first (card 33, as at every card here), then he throws a spare egg from
    // where he stands (a use: one swing; its 4-tick cooldown no matter for one) at the free ground right of his chickens,
    // looking at where it will land; it flies (eggFlight) and breaks there in 8 bits of its picture; 1 time in 8 a chick
    // stands there (p.chicks: 0, 1, or 4 pushed a little apart), facing the way the egg flew. p.spots: the chicks' spots
    // (GUI px; the egg lands on the first); p.lh: the first chick's place in herdState; p.left: eggs he still holds after.
    const stand = g.stand, x1 = p.spots[0], fl = eggFlight(stand + 2, x1)
    const script = [{ idle: 1000, hand: null }, { face: 1, swing: 1, id: 'sit' }, { idle: 300 }, { idle: 300, hand: 'egg', look: fl.pitch }, { swing: 1, id: 'throw' },
      { idle: 1400, ...(p.left ? {} : { hand: null }) }, { idle: 200, look: 0 }, { face: 1, swing: 1, hand: null, id: 'up' }, { idle: 400, id: 'end' }]
    tl = timeline(script, { x: stand, y: gy, face: 1 })
    // (the egg leaves his hand as the swing starts: the game spawns it on the use)
    const tt = tl.at('throw').t0 + 50, pts = fl.pts, tb = r2(tt + pts[pts.length - 1][0])
    thing('over', { k: 'item', n: 'egg', size: 4, eps: 0.3 }, (t) => {
      // (before the throw where it starts, after it broke where it landed: never seen flying back)
      if (t < tt || t >= tb) { const q = pts[t < tt ? 0 : pts.length - 1]; return { x: q[1], y: gy + q[2], o: 0 } }
      const q = t - tt, i = Math.max(0, Math.min(pts.length - 2, pts.findIndex((w, k) => k + 1 < pts.length && pts[k + 1][0] > q))), [a, b] = [pts[i], pts[i + 1]], u = Math.max(0, Math.min(1, (q - a[0]) / Math.max(1, b[0] - a[0])))
      return { x: r2(lerp(a[1], b[1], u)), y: r2(gy + lerp(a[2], b[2], u)), o: 1 }
    })
    thing('over', { k: 'shards', n: 'egg', t0: tb }, (t) => ({ x: x1, y: gy - 0.5, o: t >= tb && t < tb + 1200 ? 1 : 0 }))
    ops.push([tt, { egg: true }])
    const n = Math.max(0, Math.min(p.spots.length, p.chicks || 0)), mobs = []
    for (let k = 0; k < n; k++) mobs.push({ h: (p.lh || 0) + k, kind: 'chick', tl: timeline([{ idle: tb, o: 0 }, { idle: Math.max(1000, tl.D - tb + 1000), o: 1 }], { x: p.spots[k], y: gy, face: 1 }) })
    if (n) ops.push([tb, { hatch: n }])
    penAt = { mobs, wolf: [tl.at('sit').t0 + 100, tl.at('up').t0 + 100] }
  } else if (v.act === 'dig' && g.floor) {
    // cards 25 and 26: from the pond's near bank he digs its floor with his shovel (the water stays over it):
    // clay (4 clay balls) or sand (1); each cell is water from then, one block deeper. Within his reach: its first two
    // cells. What it drops comes up to him on the bank
    const shovel = p.shovel || 'shovel-' + (g.tier || 'diamond'), [w0] = g.water, fy = gy + 2 * B
    const script = [{ idle: 300, hand: shovel }]
    const cells = p.cells || []
    cells.forEach(([i, b], j) => script.push({ mine: breakMs(b, g.tier || 'diamond', true), look: r2((Math.atan2(fy + B2 - (gy - 13), Math.max(2, w0 + i * B + B2 - g.stand)) * 180) / Math.PI), id: 'd' + j }, { idle: DELAY }))
    script.push({ idle: 1200, look: 0, hand: null, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: 1, hand: shovel })
    const give = {}, end = tl.at('end').t0
    cells.forEach(([i, b, item, k], j) => {
      const s = tl.at('d' + j), tb = s.t0 + s.dur, x0 = w0 + i * B
      thing('back', { k: 'tile', n: b }, (t) => ({ x: x0, y: fy, o: t < tb ? 1 : 0 }))
      thing('back', { k: 'deep' }, (t) => ({ x: x0, y: fy, o: t >= tb ? 1 : 0 }))
      if (item && k > 0) { drop(item, { x: g.stand + 1 + j, y: gy, t0: tb, from: { x: x0 + B2, y: fy }, by: tl, cube: item === 'sand' }); give[item] = (give[item] || 0) + k }
    })
    ops.push([end, { give: Object.entries(give), floor: cells.map(([i]) => i) }])
  } else if (/^(path|painting|jack|signal|torch|lamp|fence|zombie|cobweb|dragon|snow|snowman)$/.test(v.act) && g.six) {
    const r = stage6Plan(v, g, { thing, drop, crack, timeline })
    tl = r.tl; ops.push(...r.ops)
    if (r.pen) penAt = r.pen
    if (r.eps) eps = r.eps
  } else {
    // nothing to do there: he stands a moment, looking at it (at the farm, the first time, he has seen its crop)
    tl = timeline([{ idle: 3_000 }], { x: g.stand, y: gy, face: g.face || 1 })
    if (p.seen) ops.push([0, { seen: true }])
  }
  // (at the pond he stays STAY.fish whatever he does there: a crossing done, he stands on the bank)
  if (v.stop === 'fish' && tl.D < STAY.fish - 200) { const wet = tl.wet; tl = timeline([...tl.segs, { idle: STAY.fish - 200 - tl.D }], tl.start); if (wet) tl.wet = wet }
  // the hotbar's hand: what he holds at each moment
  const hand = []
  let prev
  for (const s of tl.segs) if (s.hand !== prev) { hand.push([r2(s.t0), s.hand]); prev = s.hand }
  return { ms: Math.ceil(tl.D), tl, things, ops: ops.sort((a, b) => a[0] - b[0]), hand, ...(fishAt ? { fish: fishAt } : {}), ...(eps ? { eps } : {}), ...(penAt || {}) }
}

/**
 * the plans of the building and night cards (visitPlan's), in the window world (g.six: look/world.js
 * places.spots.six: path, jack, signal, lamp, fence, torch { farm, trench }, wall { x, cells }). Returns { tl, ops, pen }.
 * h: visitPlan's own helpers (thing, drop, crack).
 */
function stage6Plan(v, g, h) {
  const p = v.p || {}, six = g.six, gy = g.gy, B2 = B / 2, ops = []
  const { thing, drop, crack } = h
  let tl, pen = null
  const tier = g.tier || 'diamond'
  if (v.act === 'path') {
    // card 34: his shovel on the grass ahead of him, a block at a time, from his corner toward his farm: each turns into a
    // dirt path at once (15/16 of a block tall, minecraft.wiki Dirt Path); he steps onto it and uses the next
    const shovel = p.shovel || 'shovel-' + tier, cells = (p.cells || six.path || []).slice().sort((a, b) => a - b)
    const script = [{ idle: 300, hand: shovel, face: 1 }]
    cells.forEach((x, i) => { if (i) script.push({ walk: r2(x - B2) }); script.push({ swing: 1, look: 35, id: 'p' + i }, { idle: 150 }) })
    script.push({ idle: 400, look: 0 }, { walk: g.stand }, { idle: 300, face: -1, hand: null, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: 1 })
    cells.forEach((x, i) => { const at = tl.at('p' + i).t0 + 120; thing('back', { k: 'path' }, (t) => ({ x, y: gy, o: t >= at ? 1 : 0 })) })
    ops.push([tl.at('end').t0, { path: cells.length }])
  } else if (v.act === 'painting') {
    // card 37: eight sticks round a wool at his table make a painting; he hangs it on his house's wall (p.at: the block where
    // only a one-block painting fits, paintingSpot) and the game picks which of them (p.v)
    const wall = six.wall || { x: 0 }, at = p.at || [5, 2], wx = wall.x + at[0] * B, wy = gy - at[1] * B, stand = g.stand
    const under = r2(Math.min(stand, wx + B2 + 5))
    const look = r2(Math.max(-60, -(Math.atan2((at[1] - 0.5) * B - 13, Math.max(3, under - wx - B2)) * 180) / Math.PI))
    const script = [{ idle: 300 }, { swing: 1, id: 'use' }, { idle: 2200, id: 'open' }, { idle: 300, hand: 'painting', id: 'hold' }]
    if (Math.abs(under - stand) > 0.5) script.push({ walk: under })
    script.push({ face: -1, swing: 1, look, id: 'hang' }, { idle: 1200, hand: null, look: Math.round(look / 2) }, { idle: 200, look: 0 })
    if (Math.abs(under - stand) > 0.5) script.push({ walk: stand })
    script.push({ idle: 300, face: -1, id: 'end' })
    tl = timeline(script, { x: stand, y: gy, face: -1 })
    const a = tl.at('use').t0 + 200, th = tl.at('hang').t0 + 120
    const grid = RECIPE_GRIDS.painting.map((q) => (q === 'whiteWool' ? p.wool || 'whiteWool' : q))
    thing('top', { k: 'inset', grid, out: 'painting' }, (t) => ({ x: Math.min(g.table ?? stand, g.chest ?? stand) - 6, y: gy - 9 * B - 2, o: t >= a && t < tl.at('hold').t0 ? 1 : 0 }))
    thing('back', { k: 'painting', v: p.v || 'kebab' }, (t) => ({ x: wx, y: wy, o: t >= th ? 1 : 0 }))
    ops.push([a, { craft: 'painting', n: 1, wool: p.wool || 'whiteWool' }], [th, { painting: [p.v || 'kebab', at[0], at[1]] }])
  } else if (v.act === 'jack') {
    // card 39: he places his pumpkin by his house's corner, carves it with his shears (four seeds pop out: minecraft.wiki
    // Carved Pumpkin), breaks it with his axe (it drops itself; hardness 1), makes the jack o'lantern in his own 2x2 grid
    // (the carved pumpkin over a torch) and places it there: it glows (light 15)
    const jx = six.jack, axe = p.axe || 'axe-' + tier, bm = breakMs('pumpkin', String(axe).slice(4), true)
    tl = timeline([{ idle: 300, hand: 'pumpkin', face: 1 }, { swing: 1, look: 30, id: 'place' }, { idle: 250, hand: 'shears' }, { swing: 1, look: 30, id: 'carve' }, { idle: 500, hand: axe },
      { mine: bm, look: 30, id: 'brk' }, { idle: DELAY }, { idle: 1000, look: 0, hand: null, id: 'pick' }, { idle: 1100, id: 'craft' }, { idle: 200, hand: 'jackOLantern' }, { swing: 1, look: 30, id: 'place2' },
      { idle: 900, hand: null, look: 0 }, { idle: 300, face: -1, id: 'end' }], { x: g.stand, y: gy, face: 1 })
    const tp = tl.at('place').t0 + 120, tc = tl.at('carve').t0 + 120, b = tl.at('brk'), tb = b.t0 + b.dur, c = tl.at('craft'), tj = tl.at('place2').t0 + 120
    thing('back', { k: 'tile', n: 'pumpkinSide' }, (t) => ({ x: jx, y: gy - B, o: t >= tp && t < tc ? 1 : 0 }))
    thing('back', { k: 'tile', n: 'carvedPumpkin' }, (t) => ({ x: jx, y: gy - B, o: t >= tc && t < tb ? 1 : 0 }))
    crack(jx, gy - B, b.t0, bm)
    drop('pumpkinSeeds', { x: jx + 1, y: gy, t0: tc + 40, from: { x: jx + B2, y: gy - 4 }, by: tl })
    drop('carvedPumpkin', { x: jx + B2, y: gy, t0: tb, from: { x: jx + B2, y: gy - 4 }, by: tl, cube: true })
    thing('top', { k: 'inset', grid: RECIPE_GRIDS.jackOLantern, out: 'jackOLantern' }, (t) => ({ x: g.stand - 38, y: gy - 6 * B, o: t >= c.t0 && t < c.t1 ? 1 : 0 }))
    thing('back', { k: 'tile', n: 'jackOLantern' }, (t) => ({ x: jx, y: gy - B, o: t >= tj ? 1 : 0 }))
    thing('top', { k: 'glow', r: 18 }, (t) => ({ x: jx + B2, y: gy - 4, o: t >= tj ? 1 : 0 }))
    ops.push([tj, { jack: true }])
  } else if (v.act === 'signal') {
    // card 36: the hay bale he made at his table (nine wheat) set by his sign, and his campfire on it: its smoke rises about
    // 24 blocks instead of 10, a signal fire (minecraft.wiki Campfire, Hay Bale); he looks up at it a while
    const sx = six.signal, at = r2(sx - B2), face0 = g.box < g.stand ? -1 : 1
    tl = timeline([{ idle: 300, hand: 'hayBale' }, { walk: at }, { face: 1, swing: 1, look: 25, id: 'hay' }, { idle: 300, hand: 'campfire' }, { swing: 1, look: 5, id: 'fire' },
      { idle: 1600, hand: null, look: -45 }, { idle: 200, look: 0 }, { walk: g.stand }, { idle: 300, face: face0, id: 'end' }], { x: g.stand, y: gy, face: face0 })
    const th = tl.at('hay').t0 + 120, tf = tl.at('fire').t0 + 120
    thing('back', { k: 'tile', n: 'hayBaleSide' }, (t) => ({ x: sx, y: gy - B, o: t >= th ? 1 : 0 }))
    thing('back', { k: 'signal' }, (t) => ({ x: sx, y: gy - B, o: t >= tf ? 1 : 0 }))
    ops.push([tf, { signal: true }])
  } else if (v.act === 'torch') {
    // card 38: as it gets dark he puts a torch by each of his places (monsters spawn only where no light reaches, since 1.18:
    // minecraft.wiki Light): on his house's wall (p.at 'house', p.cell its block), on the ground right of his farm's water
    // ('farm'), on the ground left of his dig zone ('trench'): he walks to it when it is not within his reach
    const where = p.at, face0 = v.stop === 'craft' ? -1 : v.stop === 'compost' ? (g.box < g.stand ? -1 : 1) : 1
    let tx, ty, look = 35, at = g.stand, f = 1
    if (where === 'house') { const c = p.cell || [5, 2]; tx = (six.wall ? six.wall.x : 0) + c[0] * B; ty = gy - c[1] * B; at = r2(Math.min(g.stand, tx + B2 + 5)); f = -1; look = -25 }
    else if (where === 'farm') { tx = six.torch.farm; ty = gy - B; at = r2(Math.min(g.stand, tx - 3)); f = 1 }
    else { tx = six.torch.trench; ty = gy - B; at = r2(tx + B + 4); f = -1 }
    const script = [{ idle: 300, hand: 'torch' }]
    if (Math.abs(at - g.stand) > 0.5) script.push({ walk: at })
    script.push({ face: f, swing: 1, look, id: 'put' }, { idle: 600, hand: null, look: 0 })
    if (Math.abs(at - g.stand) > 0.5) script.push({ walk: g.stand })
    script.push({ idle: 300, face: face0, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: face0 })
    const tp = tl.at('put').t0 + 120
    thing('back', { k: 'torch', wall: where === 'house' }, (t) => ({ x: tx, y: ty, o: t >= tp ? 1 : 0 }))
    thing('top', { k: 'glow', r: 16 }, (t) => ({ x: tx + B2, y: ty + (where === 'house' ? 2 : 4), o: t >= tp ? 1 : 0 }))
    ops.push([tp, { torch: where }])
  } else if (v.act === 'lamp') {
    // card 42: the lantern he made at his table (nine nuggets from an iron ingot, eight round a torch) set on a fence post
    // right of his mine (the first post of his animals' fence, or one he places there first: p.post); it glows (light 15)
    const lx = six.lamp, at = r2(lx - B2), post = !!p.post
    const script = [{ idle: 300, hand: post ? 'fence' : 'lantern' }, { walk: at }]
    if (post) script.push({ face: 1, swing: 1, look: 30, id: 'post' }, { idle: 250, hand: 'lantern' })
    script.push({ face: 1, swing: 1, look: 10, id: 'lamp' }, { idle: 900, hand: null, look: 0 }, { walk: g.stand }, { idle: 300, face: 1, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: 1 })
    const tl2 = tl.at('lamp').t0 + 120
    if (post) { const tp = tl.at('post').t0 + 120; thing('back', { k: 'post', x: lx, rail: !!p.railR }, (t) => ({ x: 0, y: 0, o: t >= tp ? 1 : 0 })); ops.push([tp, { lamp: 'post' }]) }
    thing('back', { k: 'lantern' }, (t) => ({ x: lx, y: gy - B, o: t >= tl2 ? 1 : 0 }))
    thing('top', { k: 'glow', r: 18 }, (t) => ({ x: lx + B2, y: gy - B - 3, o: t >= tl2 ? 1 : 0 }))
    ops.push([tl2, { lamp: true }])
  } else if (v.act === 'fence') {
    // card 35: four planks round two sticks make three fences at his table; he walks along the back of his animals' ground,
    // right to left, placing a post on each block; each joins the one beside it with rails (minecraft.wiki Fence). His wolf
    // is told to sit first and to follow after (card 33, as at every visit to his animals)
    const cells = (p.cells || six.fence || []).slice().sort((a, b) => b - a), stand = g.stand
    const script = [{ idle: 1000, hand: null }, { face: 1, swing: 1, id: 'sit' }, { idle: 300, hand: 'fence' }]
    cells.forEach((x, i) => script.push({ walk: r2(x + B2) }, { swing: 1, look: 30, id: 'f' + i }))
    script.push({ idle: 300, hand: null, look: 0 }, { walk: stand }, { face: 1, swing: 1, hand: null, id: 'up' }, { idle: 400, id: 'end' })
    tl = timeline(script, { x: stand, y: gy, face: -1 })
    // (each post's rails to the posts beside it that stand already: to its right, placed before it; to its left, one that
    // stood before this visit, the lantern's post)
    const had = new Set(p.have || []), all = new Set([...had, ...cells])
    cells.forEach((x, i) => { const at = tl.at('f' + i).t0 + 120; thing('back', { k: 'post', x, rail: all.has(x + B), railL: had.has(x - B) }, (t) => ({ x: 0, y: 0, o: t >= at ? 1 : 0 })) })
    ops.push([tl.at('end').t0, { fence: cells.length }])
    pen = { mobs: [], wolf: [tl.at('sit').t0 + 100, tl.at('up').t0 + 100] }
  } else if (v.act === 'snow') {
    // the holidays: he takes the snow off the grass round him with his shovel, a layer a hit (each gives a snowball), right of
    // him and back, then left; the snowballs lie till he comes by; four make a snow block in his own 2x2 grid. His wolf is
    // told to sit first and to follow after (card 33, as at every visit to his animals)
    const x0 = r2(g.stand - PEN_STAND * B), cells = p.cells || [], right = cells.filter((c) => c >= PEN_STAND).sort((a, b) => a - b), left = cells.filter((c) => c < PEN_STAND).sort((a, b) => b - a)
    const mid = (c) => r2(x0 + c * B + B2), script = [{ idle: 700, hand: null }, { face: 1, swing: 1, id: 'sit' }, { idle: 200, hand: p.shovel || 'shovel-' + tier }]
    const side = (q, f) => { if (!q.length) return; for (const c of q) script.push({ walk: r2(mid(c) - f * 7) }, { face: f, swing: 1, look: 45, id: 's' + c }); script.push({ idle: 700, look: 20 }, { walk: mid(q[q.length - 1]) }, { idle: 250 }) }
    side(right, 1); side(left, -1)
    script.push({ walk: g.stand, look: 0 }, { idle: p.make ? 1300 : 200, hand: null, id: 'craft' }, { face: 1, swing: 1, id: 'up' }, { idle: 300, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: -1 })
    const c = tl.at('craft')
    for (const q of cells) {
      const at = tl.at('s' + q).t0 + 120
      thing('back', { k: 'tile', n: 'grassSide' }, (t) => ({ x: x0 + q * B, y: gy, o: t >= at ? 1 : 0 }))
      const tp = drop('snowball', { x: mid(q), y: gy, t0: at, from: { x: mid(q), y: gy - 2 }, by: tl, size: 3.5, cheap: true })
      ops.push([at, { snow: [q] }], [tp != null ? Math.min(tp, c.t0) : c.t0, { give: [['snowball', 1]] }])
    }
    if (p.make) {
      thing('top', { k: 'inset', grid: RECIPE_GRIDS.snowBlock, out: 'snowBlock' }, (t) => ({ x: g.stand - 14, y: gy - 5 * B, o: t >= c.t0 && t < c.t1 ? 1 : 0 }))
      for (let i = 0; i < p.make; i++) ops.push([c.t0 + 200 + 400 * i, { craft: 'snowBlock', n: 1 }])
    }
    ops.sort((a, b) => a[0] - b[0])
    pen = { mobs: [], wolf: [tl.at('sit').t0 + 100, tl.at('up').t0 + 100] }
  } else if (v.act === 'snowman') {
    // the holidays' snow golem (minecraft.wiki Snow Golem: two snow blocks, one on the other, and a carved pumpkin on top,
    // placed last): he carves his pumpkin with his shears (four seeds pop out), breaks it with his axe, sets the two blocks
    // (in front of his bed) from the ground and the pumpkin from a jump (the top of the second is over his eyes): it stands up and lives
    const gx = golemCell(six), free = !p.busy, cx = free ? six.jack : gx, at = free ? g.stand : r2(six.jack - 2.6)
    const axe = p.axe || 'axe-' + tier, bm = breakMs('pumpkin', String(axe).slice(4), true)
    const script = [{ idle: 200, hand: 'pumpkin', face: 1 }]
    if (Math.abs(at - g.stand) > 0.5) script.push({ walk: at })
    script.push({ swing: 1, look: 30, id: 'place' }, { idle: 150, hand: 'shears' }, { swing: 1, look: 30, id: 'carve' }, { idle: 250, hand: axe }, { mine: bm, look: 30, id: 'brk' }, { idle: 1050, look: 15, hand: null },
      { idle: 150, hand: 'snowBlock' }, { swing: 1, look: 25, id: 'b1' }, { idle: 100 }, { swing: 1, look: 10, id: 'b2' }, { idle: 150, hand: 'carvedPumpkin', look: 0 },
      { jump: [at, gy], use: 200, look: 5, id: 'head' }, { idle: 1100, hand: null, look: -10 })
    if (Math.abs(at - g.stand) > 0.5) script.push({ walk: g.stand })
    script.push({ idle: 200, face: 1, look: 0, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: 1 })
    const tp = tl.at('place').t0 + 120, tc = tl.at('carve').t0 + 120, b = tl.at('brk'), tb = b.t0 + b.dur, t1 = tl.at('b1').t0 + 120, t2 = tl.at('b2').t0 + 120, th = tl.at('head').t0 + 200 + 120
    thing('over', { k: 'tile', n: 'pumpkinSide' }, (t) => ({ x: cx, y: gy - B, o: t >= tp && t < tc ? 1 : 0 }))
    thing('over', { k: 'tile', n: 'carvedPumpkin' }, (t) => ({ x: cx, y: gy - B, o: t >= tc && t < tb ? 1 : 0 }))
    crack(cx, gy - B, b.t0, bm)
    drop('pumpkinSeeds', { x: cx + 1, y: gy, t0: tc + 40, from: { x: cx + B2, y: gy - 4 }, by: tl })
    drop('carvedPumpkin', { x: cx + (free ? B2 : 1), y: gy, t0: tb, from: { x: cx + B2, y: gy - 4 }, by: tl, cube: true })
    thing('over', { k: 'tile', n: 'snow' }, (t) => ({ x: gx, y: gy - B, o: t >= t1 && t < th ? 1 : 0 }))
    thing('over', { k: 'tile', n: 'snow' }, (t) => ({ x: gx, y: gy - 2 * B, o: t >= t2 && t < th ? 1 : 0 }))
    thing('over', { k: 'snowgolem' }, (t) => ({ x: gx + B2, y: gy, o: t >= th ? 1 : 0 }))
    ops.push([th, { snowman: true }])
  } else if (v.act === 'zombie') {
    ;({ tl, pen } = zombiePlan(v, g, h, ops))
  } else if (v.act === 'cobweb' && six.web) {
    // the cobweb he cut in his mine placed where his roof's logs meet its corner log (six.web: the design's cell and
    // where he stands for it, webSpot). A web needs nothing under it; it goes against the face clicked (minecraft.wiki
    // Cobweb, Placement): the top log's side, which the corner log hides from his eyes on the ground, so he jumps beside
    // the house and places it at the jump's top (his eyes 1.25 blocks higher: the game's jump), facing the house
    const wall = six.wall || { x: 0 }, [wc, wr] = six.web.cell, wx = wall.x + wc * B, wy = gy - wr * B
    const at = r2(wall.x + (7 + six.web.k) * B), apex = r2(gy - jumpAt(6) * B)
    const look = r2(Math.max(-80, -(Math.atan2(apex - 13 - (wy + B2), Math.max(3, at - wx - B2)) * 180) / Math.PI))
    const script = [{ idle: 300, hand: 'cobweb' }]
    if (Math.abs(at - g.stand) > 0.5) script.push({ walk: at })
    script.push({ face: -1, jump: [at, gy], use: 200, look, id: 'put' }, { idle: 900, hand: null, look: Math.round(look / 2) }, { idle: 200, look: 0 })
    if (Math.abs(at - g.stand) > 0.5) script.push({ walk: g.stand })
    script.push({ idle: 300, face: -1, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: -1 })
    const tp = tl.at('put').t0 + 200 + 120
    thing('back', { k: 'tile', n: 'cobweb' }, (t) => ({ x: wx, y: wy, o: t >= tp ? 1 : 0 }))
    ops.push([tp, { web: [wc, wr] }])
  } else if (v.act === 'dragon' && Number.isFinite(six.jack)) {
    // the dragon egg he took placed as a block by his house, on the block right of its
    // corner (on his jack o'lantern when it stands there: p.on 'jack'); he stands right of it, facing it
    const ex = six.jack, on = p.on === 'jack', ey = gy - (on ? 2 : 1) * B, at = r2(ex + B + 4)
    const script = [{ idle: 300, hand: 'dragonEgg' }]
    if (Math.abs(at - g.stand) > 0.5) script.push({ walk: at })
    script.push({ face: -1, swing: 1, look: on ? 10 : 30, id: 'put' }, { idle: 1100, hand: null, look: 0 })
    if (Math.abs(at - g.stand) > 0.5) script.push({ walk: g.stand })
    script.push({ idle: 300, face: -1, id: 'end' })
    tl = timeline(script, { x: g.stand, y: gy, face: -1 })
    const tp = tl.at('put').t0 + 120
    thing('back', { k: 'egg' }, (t) => ({ x: ex, y: ey, o: t >= tp ? 1 : 0 }))
    ops.push([tp, { dragon: on ? 'jack' : 'ground' }])
  }
  return { tl, ops, pen }
}
/** where he stands to place a cobweb in the cell [c, r] of his house's design (r from its bottom row 1), from the
 *  jump's top: k blocks right of the house's right edge (0.5, 1.5 or 2.5), the first from which the face it goes on (the
 *  side of the block left of the cell, else the top of the block under it) is within his reach (4.5 blocks from his eyes,
 *  Java's survival reach [likely]) and no built block of the house stands between his eyes and it. solid: the built solid
 *  cells' keys 'c,r'. Null: none. Pure. */
export function webStand(c, r, solid) {
  // (his eyes at the jump's top, blocks over the ground; a cell [c, r] spans x c..c+1 and y r-1..r)
  const eye = 1.62 + jumpAt(6)
  const faces = []
  if (solid.has(`${c - 1},${r}`)) faces.push([c, r - 0.15], [c, r - 0.5])
  if (solid.has(`${c},${r - 1}`) && eye > r - 1) faces.push([c + 0.5, r - 1])
  for (const k of [0.5, 1.5, 2.5]) {
    const xe = 7 + k
    for (const [fx, fy] of faces) {
      if (Math.hypot(xe - fx, eye - fy) > 4.5) continue
      let clear = true
      for (let i = 1; i < 100 && clear; i++) { const u = i / 100, x = xe + (fx - xe) * u, y = eye + (fy - eye) * u; if (solid.has(`${Math.floor(x)},${Math.floor(y) + 1}`)) clear = false }
      if (clear) return k
    }
  }
  return null
}
/** the cell of his house's design where his cobweb goes: the highest empty cell
 *  with a built solid block on its left and under it (where the roof's top logs meet the corner log), on the house's
 *  right side; and where he stands to place it (webStand). rows: the design (5 rows, top first); wall: its built solid
 *  cells [col, row from 1, letter] (look/world.js houseWall). Null: none yet (not built that far, or no such corner). */
export function webSpot(rows, wall) {
  if (!Array.isArray(rows) || rows.length !== 5 || !Array.isArray(wall)) return null
  const solid = new Set(wall.filter((q) => q[2] !== 'g').map(([c, r]) => c + ',' + r))
  for (let r = 5; r >= 2; r--) for (let c = 6; c >= 4; c--) {
    if (rows[5 - r][c] !== '.' || !solid.has(`${c - 1},${r}`) || !solid.has(`${c},${r - 1}`)) continue
    const k = webStand(c, r, solid)
    if (k !== null) return { cell: [c, r], k }
  }
  return null
}
/**
 * card 43: at night a zombie comes out of the dark on his right (it spawns only where no light reaches: past
 * his lantern's light) at its own speed, its arms raised high (it has him as its target: ZombieModel's aggressive arms).
 * At his animals he first tells his wolf to sit (card 33: a sitting wolf stays out of a fight). He takes his iron sword,
 * faces it, and hits it once it is within his reach, a full hit every 0.625 s (6 damage: four hits for its 20 health);
 * each hit knocks it back and up (the page's hop: 5 px back, 0.3 s) and flashes it red for 10 ticks; the fourth kills
 * it: red, it tips over (20 ticks) and is gone in a puff; what it drops (p.flesh: 0 to 2 rotten flesh; p.rare: its rare
 * drop, or none) pops out as it dies and he walks over and picks it up; its experience flies to him in orbs (orbFlight).
 * Returns { tl, pen } (pen.mobs: the zombie on its own timeline, look/world.js draws it with look/mobs.js's humanoid model).
 */
function zombiePlan(v, g, h, ops) {
  // (at his mine too, where his world has no animals: his wolf, told to sit first there as well; it stands on his right,
  // he comes from the right)
  const p = v.p || {}, gy = g.gy, stand = g.stand, atPen = true, zsp = mobPxMs(ZOMBIE_SPEED)
  const zx = r2(stand + 2 * B), z0 = r2(stand + 11 * B), reach = (z0 - zx) / zsp
  const script = atPen ? [{ idle: 1000, hand: null }, { face: 1, swing: 1, id: 'sit' }, { idle: 300 }] : [{ idle: 300 }]
  const t0 = atPen ? 1600 : 300
  script.push({ idle: 200, hand: 'ironSword', face: 1, id: 'draw' }, { idle: Math.max(100, reach - t0 - 200) })
  for (let i = 0; i < 4; i++) { if (i) script.push({ idle: SWORD_MS - 300 }); script.push({ swing: 1, look: 0, id: 'h' + i }) }
  script.push({ idle: DIE_MS + 200, id: 'after' })
  const n = Math.max(0, Math.min(2, p.flesh || 0)), dx = r2(zx + 5), rare = ZOMBIE_RARE.includes(p.rare) ? p.rare : null
  if (n || rare) script.push({ walk: r2(dx - 6) }, { idle: 500 }, { walk: stand })
  script.push(...(atPen ? [{ face: 1, swing: 1, hand: null, id: 'up' }, { idle: 400, id: 'end' }] : [{ idle: 400, hand: null, face: 1, id: 'end' }]))
  const tl = timeline(script, { x: stand, y: gy, face: atPen ? -1 : 1 })
  // the zombie's own timeline, on his clock: in from the dark, then a knock back at each hit and a step in again
  const hits = [0, 1, 2, 3].map((i) => tl.at('h' + i).t0 + 50)
  const zs = []
  let zt = 0
  const push = (s, dur) => { zs.push(s); zt += dur }
  push({ walk: zx, speed: zsp }, (z0 - zx) / zsp)
  const red = []
  hits.forEach((th, i) => {
    if (th > zt) push({ idle: th - zt }, th - zt)
    push({ hop: [dx, gy], ms: 300, face: -1 }, 300)
    red.push([th, th + HURT_MS])
    if (i < 3) push({ walk: zx, speed: zsp }, 5 / zsp)
  })
  const die = zt, gone = die + DIE_MS
  red[red.length - 1] = [hits[3], gone]
  push({ idle: DIE_MS }, DIE_MS)
  push({ idle: Math.max(1000, tl.D - zt + 1000), o: 0 }, 0)
  const ztl = timeline(zs, { x: z0, y: gy, face: -1 })
  // the puff it leaves (the game's poof particles), and what it drops
  // (the puff: its particles spreading and fading over 0.9 s, the page's, drawn as one group: look/world.js)
  h.thing('front', { k: 'poof', at: v.t0 + gone }, (t) => ({ x: dx, y: gy - 6, o: t >= gone && t < gone + 900 ? 1 : 0 }))
  // (what it drops comes out at its death, the fourth hit, where it was hit, as the game drops a dead mob's
  // loot and experience at once (LivingEntity.die): the rotten flesh, now and then its rare drop, and its 5 experience
  // in three orbs that fly to him; the page had the flesh at the puff, a second later)
  const kill = hits[3], from = { x: zx, y: gy - 6 }
  if (n) { const tp = h.drop('rottenFlesh', { x: dx, y: gy, t0: kill, from, by: tl }); ops.push([tp != null ? tp : tl.at('end').t0, { give: [['rottenFlesh', n]] }]) }
  if (rare) { const tp = h.drop(rare, { x: r2(dx + 3), y: gy, t0: kill + 50, from, by: tl }); ops.push([tp != null ? tp : tl.at('end').t0, { give: [[rare, 1]] }]) }
  const orbs = orbFlight(v.t0, ZOMBIE_XP, { x: zx }, kill, tl)
  orbs.forEach((o) => {
    const pts = o.pts, a = pts[0][0], b = o.end
    // (its path rides on the thing too, so the look keys it over its own short life: look/world.js visitPicture)
    h.thing('front', { k: 'orb', icon: o.icon, pts, end: b, gy }, (t) => {
      if (t < a || t >= b + TICK) return { x: pts[0][1], y: gy + pts[0][2], o: 0 }
      const i = Math.min(pts.length - 2, Math.floor((t - a) / TICK)), u = Math.max(0, Math.min(1, (t - pts[i][0]) / TICK))
      return { x: r2(lerp(pts[i][1], pts[i + 1][1], u)), y: r2(gy + lerp(pts[i][2], pts[i + 1][2], u)), o: t < b ? 1 : 0 }
    })
  })
  const took = orbs.filter((o) => o.take !== null)
  if (took.length) ops.push([Math.max(...took.map((o) => o.take)), { xp: took.reduce((s, o) => s + o.v, 0) }])
  ops.push([gone, { zombie: true }])
  const wolf = atPen ? [tl.at('sit').t0 + 100, tl.at('up').t0 + 100] : null
  return { tl, pen: { mobs: [{ kind: 'zombie', tl: ztl, red, die: [die, gone], start: {} }], ...(wolf ? { wolf } : {}) } }
}
