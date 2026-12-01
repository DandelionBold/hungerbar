// Steve's inventory. Kept per
// SESSION in the mod's store now
// (house.ts: the session's id, the migration from the project's world
// kept by an earlier version, the prune), with his dig zone, his farm, his tree and his counts: his world's state. A module cache,
// a key per session, and the band never waits on the store (peekInv). It holds 36 stacks at most, as the game's survival
// inventory (the hotbar's 9 included), each a stack of the item's own size (look/items.js stackOf): a gain that does not
// fit is left on the ground (fitGains); his tools, rod, bow and spyglass always keep their slots. Everything in it comes
// from something he did, by the game's own rules:
//   - his tools: at a session's start he has the model's pickaxe, shovel, axe and hoe
//     (diamond for Opus, netherite for Fable). The fishing rod, the bow and a few arrows count as crafted before
//     too, for the same reason and one more: they need string, flint and feathers, and nothing in his world gives those
//     (no spider, gravel or chicken). His arrows are never used up: he picks them up from the target again, as a player
//     can. Tools never wear out here (the game's do; the mod does not count wear).
//   - digging his trench (a command: look/ground.js, six columns in front of his plot place, each its top, the
//     block under it and the stone): a grass block drops dirt, sand drops sand, dirt drops dirt, a block he placed drops
//     itself; each block of the stone, seeded per project, drops cobblestone, or now and then an ore (coal, copper,
//     iron, gold, an amethyst cluster), in the game's order of rarity but at rates of our own (see ORES).
// An ore drops nothing to a pickaxe below its harvest level (a golden pickaxe gets
//     no copper, iron or gold). The cells a staircase out of the trench breaks drop the same.
//   - placing in it: a pillar jump's block, the trench filled back once it is dug out (dirt first, then cobblestone,
//     then any other block he holds), an edit's planks: each is taken from him.
//   - chopping his tree: the trunk's logs, once it stands (a felled tree is replanted from its leaves' sapling and grows
//     back in about 16 minutes, the game's sapling time; the world draws the sapling meanwhile); fishing at the pond: a
//     cod a visit; the farm: two wheat and their seeds once the crop is ripe (about 48 minutes, the game's growth on
//     moist farmland), replanted at once (the world draws the crop at its stage).
//   - crafting when he needs it, with the game's recipes: 1 log -> 4 planks; 4 planks -> a crafting table; 8 cobblestone
//     -> a furnace; raw ores smelted with coal (8 items each) or planks (1.5 each); 2 copper ingots + 1 amethyst shard ->
//     the spyglass; 9 gold ingots -> a block of gold; 3 wheat -> bread; 6 oak planks -> 3 oak doors; 4 stone -> 4 stone
//     bricks. The crafting table and the furnace are kept as made (table, furnace below); the band has no room to draw
//     them, so they stand in his inventory's record only.
//   - using: a block he places is taken from it (the plot's planks, the house's blocks, the commit's gold block); a fish
//     (or bread) is eaten when a drumstick goes. What he does not have he does not place: he gathers instead, or, when
//     his world cannot give it (another wood, sand where there is none), the block waits and /hb house says why.
//   - taking down: a house removed or replaced gives back what he built of it, by the game's drops (glass drops nothing).
//   - on his stroll (look/idle.js): his mine by the dig zone (its stone the trench's ore rolls, its steps
//     covered again); his furnace at the house's left, a load at a time with its fuel, 10 s an item, taken out once done
//     (raw ores, a log into charcoal, clay balls into bricks, sand into the glass his house needs); torches, the bucket,
//     the flower pot; the pond's floor (clay, sand) where his world has one.
import { atom, read } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import { STONE_MS } from './events.ts'
import { cellOf, FILL_BLOCKS, withCell, zone0, zoneFrom } from './look/ground.js'
import type { Edit, Zone } from './look/ground.js'
import { checkDefault, HOUSE_BLOCKS, houseCommand, houseOrder, loadHouse, projectOf, seedOf, touchWorld, whereOf, worldIdOf, worldsWords } from './house.ts'
import type { House, Where, WorldId } from './house.ts'
import * as K from './look/kit.js'
import { farmAt, farmStage, FARM_DRY_MS, wetAtOf } from './look/items.js'
import { BOAT_OF, BUSH_STEP_MS, DOOR_OF, houseTile, houseWood, bushStage, CACTUS_STEP_MS, CANE_STEP_MS, caneHeight, FLOWERS, FOOD, isItem, itemName, pumpkinSideOf, RANDOM_TICK_MS, SAPLING_OF, SLOTS, stackOf, stemState, STEM_GROW_MS, TOOLS, toolId, TREE_GROW_MS, treeState, WHEAT_DRY_MS, WHEAT_GROW_MS, wheatStage } from './look/items.js'
import { BONE_CROP, BONE_FLOWER, BONE_GROW, BONE_NEAR, COMPOST, COOK_MS, COOKED, coverGrass, DESPAWN_MS, FLOOR_REACH, LEAF_DROPS, MINE_COVER, MINE_MAX, mineCells, OAK_LEAVES, ORE_TILE, placeOf, pondWide, SMELT_MS, smeltOf, STAY, trunkOf, visitPlan } from './look/idle.js'
import { BRED_MS, campfireGrid, EAT_MS, eggLays, GROW_MS, grownNest, herdState, honeyFullAt, honeyLevel, lambColour, nestOf, regrowAt, SHEEP_MAX } from './look/idle.js'
import { duskAt, nightAt, paintingSpot, PAINTINGS, postsOf, wallTorchSpot } from './look/idle.js'
import { CHICK_FOUR, CHICK_ODDS, CHICK_SPOTS, CHICKEN_MAX, layersOf, RARE_CHANCE, ZOMBIE_RARE } from './look/idle.js'
import { PEN_STAND, SNOW_NEED, snowBack, snowGone, webCol } from './look/idle.js'
import type { Visit, VisitOp } from './look/idle.js'
import { winterOf } from './options.ts'
import { ladderAt, touched, underOf, withLadder } from './look/ground.js'
import { passBy, strollFor } from './look/walk.js'
import type { GroundFacts, Leg, Places, Walk } from './look/walk.js'
import { placesOf } from './places.ts'

export type { Where, WorldId }
/** The seed of a world's own rolls (house.ts). */
export { seedOf }
/** This session's world: its id and its folder (house.ts worldIdOf), for the hooks that read it through this file. */
export async function worldOf($: EngineInterface): Promise<WorldId> {
  return worldIdOf($)
}
/** /hb status: the session worlds kept (house.ts worldsWords). */
export async function worldsLine($: EngineInterface, now: number, w: Where): Promise<string> {
  return worldsWords($, now, w)
}

export type Inv = {
  v: 1
  /** Item id (look/items.js) -> how many he has; only counts over 0 are kept. */
  items: Record<string, number>
  /** How many blocks of the stone in his trench he has mined (each one's ore roll is seeded by it). */
  dug: number
  /** When he last felled his tree (epoch ms), null while it stands. */
  tree: number | null
  /** When the wheat was last planted (epoch ms), null until his first visit to the farm. */
  farm: number | null
  /** His stroll's visits are counted up to here (epoch ms). */
  counted: number | null
  /** The crafting table and the furnace he made (kept as made). Now the table stands in the house's corner of
   *  the window world (drawn there), placed by his first visit to the craft corner. */
  table: boolean
  furnace: boolean
  /** When he last ate (the eat moment's start): the world shows the crumbs only for a meal he had. */
  ate: number | null
  /** The quarter hours (git's 15-minute terrain columns, as Math.floor(epoch s / 900)) he crowned with a gold block he
   *  had; the world draws gold only on those (the newest few are kept). */
  crowned: number[]
  /** His dig zone, kept per project (look/ground.js: six columns and the cells a staircase broke beside them, each
   *  column above the ground, its top, the block under it, the stone; and when the grass grows back onto a dirt top he
   *  put back). Null: untouched. A plot kept by an earlier version (one column) is read as column 0 of it. */
  zone: Zone | null
  /** the sapling he planted where his tree was felled (epoch ms; null: none yet, the spot is bare) and the stages
   *  bone meal grew it (0 to 2); when his standing tree grew (seeds its trunk's height); his chest's items (null: no
   *  chest yet); his composter's layers (null: none yet); the visit of his stroll in progress (look/idle.js) and how
   *  many of its changes are his already. */
  planted: number | null
  boost: number
  grownAt: number | null
  chest: Record<string, number> | null
  compost: number | null
  visit: StoredVisit | null
  /** the stages bone meal gave each of the farm's two crops since they were planted (card 11); the garden
   *  by the house (the window's: its wheat on G0 when he tilled it, card 9; the plant on G1 and on his tree stand's cell,
   *  '' bare, absent as the world made it, cards 12 and 13); when he last cut his sugar cane (card 14) and picked the
   *  berry bush (card 16), null never; the near ground's wild flowers he picked (their x, GUI px). */
  fboost: number[]
  garden: Garden | null
  cane: number | null
  bush: number | null
  picked: number[]
  /** his hunger and saturation as the game counts them (0 to 20; saturation never over hunger), and the food
   *  he ate last (its crumbs' colours); his campfire (null: none placed) with the raw food he put on it [when, item] (each
   *  cooks 30 s, pops off and lies by it until he passes it: look/idle.js COOK_MS); the slices gone from the cake he
   *  placed (null: none placed, 7: eaten up); his pumpkin patch (card 15): when he broke the wild pumpkin, planted his
   *  stem, bone meal's stages on it, his last pumpkin's harvest. */
  food: { h: number; s: number }
  meal: string | null
  fire: { at: [number, string][] } | null
  cake: number | null
  patch: Patch | null
  /** what his furnace smelts (null: empty; `furnace` says it stands): when it was lit, the input and how
   *  many, the fuel and its pieces (look/idle.js SMELT_MS an item; what each becomes: smeltOf); his mine by the dig zone
   *  (null: untouched): its tunnel's columns, when he put its cover back and with what; the flower pot on his table (null:
   *  none, '': empty, else its flower); the pond's floor cells he dug (bits, from its near bank). */
  smelt: Smelt | null
  mine: { n: number; c: number; cover: string } | null
  pot: string | null
  floor: number
  /** (card 10): the water he poured beside his farm (null: none yet: his farmland is dry): when, and what he
   *  covered it with so his walks go on over it ('lilyPad', or a 'slab' in its upper half, the water under it). */
  wet: { at: number; cover: string } | null
  /** (cards 27 to 31): his animals (look/idle.js herdOf: his world's spawn on the animals' ground): his sheep
   *  [wool colour, when shorn (0: woolly; its wool is back once it has eaten grass: look/idle.js regrowAt), born (0: of
   *  his world's spawn; a lamb grows up in 20 minutes)], when his pair last bred (null: never). Null: as his world spawned
   *  them (two white sheep). His eggs are counted as he passes them (settle). */
  herd: Herd | null
  /** (card 32): the bee nest on his tree (look/idle.js: grown with it from his sapling near a flower, 1 in 20;
   *  else his world's own, spawnNest): its row on the trunk's west side, its bees, since when they fill it (its honey 0
   *  then), and whether his campfire stands under it. Null: none kept (his world's own, if it has one). */
  nest: Nest | null
  /** (cards 34 to 43, the window's): the blocks of dirt path he made from his corner toward his farm (0: none);
   *  the fence posts round his animals' ground (placed right to left: the rightmost so many of its blocks); his signal fire
   *  by his sign (when he lit it; null: none); the painting on his house's wall ([variant, col, row]; null: none); the
   *  torches he put by his places as it got dark (bits: 1 his house's wall, 2 by his farm, 4 by his trench); his jack
   *  o'lantern by his house's corner and his lantern on its post right of his mine (when; null: none); that post (the first
   *  of his animals' fence, placed for the lantern). */
  path: number
  fence: number
  signal: number | null
  painting: [string, number, number] | null
  torches: number
  jack: number | null
  lamp: number | null
  post: boolean
  /** (card 43): all the experience points he took from orbs (look/idle.js xpLevel: his level by the game's
   *  rule). His own, kept apart from the HUD's experience bar: that bar is a reading (Claude's context, its level the
   *  compactions) and never shows his points. */
  xp: number
  /** how many far trees on his home side he felled for a sapling (the nearest first: look/world.js
   *  farTrees; the far ground draws them gone). */
  far: number
  /** the cell of his house's design [col, row from its bottom 1] where he placed the cobweb he cut in his mine (null:
   *  none placed); the dragon egg: when it appeared on his mine's third block (Fable's week read 0: the dragon is dead),
   *  when he took it (the torch way), and where he placed it by his house ('ground', or on his jack o'lantern 'jack'); null:
   *  none yet (the game gives one egg only: the first dragon's). */
  web: [number, number] | null
  dragon: Dragon | null
  /** the holidays: the cells of his animals' ground he took the snow off [cell, when] (look/idle.js snowBack: it comes
   *  back), and when he built his snow golem (null: none yet; one at most). */
  snow: Snow | null
}
/** his snow (Inv.snow). */
export type Snow = { d: [number, number][]; g: number | null }
/** his dragon egg (Inv.dragon). */
export type Dragon = { t: number; got?: number; at?: 'ground' | 'jack' }
/** his bee nest. */
export type Nest = { r: number; bees: number; t: number; fire: boolean }
/** his sheep and when his pair last bred; leftovers (card 31): when each chick from his eggs hatched (a
 *  chicken 20 minutes later; absent: none). */
export type Herd = { s: [string, number, number][]; bred: number | null; c?: number[] }
/** a load of his furnace (look/idle.js): t when it was lit, the input id and how many, the fuel and its pieces. */
export type Smelt = { t: number; id: string; n: number; fuel: string; f: number }
/** (card 15): his pumpkin patch: wild, when he broke the world's wild pumpkin; t, when he planted his stem
 *  (look/items.js stemState); b, bone meal's stages on it; h, his last pumpkin's harvest. */
export type Patch = { wild?: number; t?: number; b: number; h?: number }
/** The garden by the house: G0's wheat (planted, bone meal's stages), the plants on G1 and on his tree stand's cell. */
export type Garden = { g0?: { t: number; b: number }; g1?: string; s?: string }
/** A visit of his stroll as kept while it lasts: the visit (look/idle.js), the stroll it belongs to (its origin) and how
 *  many of its changes were applied. */
export type StoredVisit = Visit & { o: number; done: number }
export const INV0: Inv = { v: 1, items: {}, dug: 0, tree: null, farm: null, counted: null, table: false, furnace: false, ate: null, crowned: [], zone: null, planted: null, boost: 0, grownAt: null, chest: null, compost: null, visit: null,
  fboost: [0, 0], garden: null, cane: null, bush: null, picked: [], food: { h: 20, s: 5 }, meal: null, fire: null, cake: null, patch: null, smelt: null, mine: null, pot: null, floor: 0, wet: null, herd: null, nest: null,
  path: 0, fence: 0, signal: null, painting: null, torches: 0, jack: null, lamp: null, post: false, xp: 0, far: 0, web: null, dragon: null, snow: null }

// ---------- the game's numbers ----------
// The growth of his tree and his wheat (random ticks, the sapling's 16 minutes, the wheat's 48) is in look/items.js, so
// the world draws what this file counts.
export { BUSH_STEP_MS, bushStage, CACTUS_STEP_MS, CANE_STEP_MS, caneHeight, RANDOM_TICK_MS, TREE_GROW_MS, treeState, WHEAT_DRY_MS, WHEAT_GROW_MS, wheatStage }
export const CACTUS_GROW_MS = 2 * CACTUS_STEP_MS
/** The logs in a trunk, by the tree's kind (the game's small trees; [likely]). */
export const TRUNK: Record<string, [number, number]> = { oak: [4, 6], birch: [5, 7], spruce: [6, 9], cherry: [4, 7], acacia: [4, 6] }
/** The arrows of his starting kit. */
export const KIT_ARROWS = 16
/** One block of the stone in his trench: [item, chance, fewest, most]. THESE RATES ARE OURS, NOT THE GAME'S: the order of
 *  rarity is the game's (coal, copper, iron, gold, an amethyst geode's cluster), but at the trench's depth (about y 60)
 *  the game has practically no gold (its gold ore is at y -64 to 32 outside the badlands) and no geodes (y -58 to 30),
 *  and its coal, copper and iron are far rarer than this. These are raised so that a long session finds them
 * Now a command mines stone only once in three (each column's third cell), where before it mined it
 *  every time once the old plot was dug out, so the rates are three times those of one block a command: a long session finds about as many ores
 *  per command as before. Cobblestone stays the most common (41.5%), gold rare. Copper ore drops 2 to 5 raw copper; a
 *  cluster mined with a pickaxe 4 shards. Else the block is stone, which drops cobblestone. In the badlands, where the
 *  game puts much more gold near the surface, gold is twice as common here. */
export const ORES: readonly [string, number, number, number][] = [
  ['coal', 0.24, 1, 1], ['rawCopper', 0.15, 2, 5], ['rawIron', 0.12, 1, 1], ['rawGold', 0.045, 1, 1], ['amethystShard', 0.03, 4, 4],
]
/** The block of the stone layer he mines as the n-th one (seeded by his project): an ore's drop, or cobblestone. Pure. */
export function oreAt(seed: string, n: number, biome?: string): { id: string; n: number } {
  const r = K.rng(K.hashStr(`ore|${seed}|${n}`))
  let u = r()
  for (const [id, p0, a, b] of ORES) {
    const p = id === 'rawGold' && biome === 'badlands' ? p0 * 2 : p0
    if (u < p) return { id, n: a + Math.floor(r() * (b - a + 1)) }
    u -= p
  }
  return { id: 'cobble', n: 1 }
}
/** The pickaxes' harvest levels (minecraft.wiki Tiers: wood and gold 0, stone 1, iron 2, diamond 3, netherite 4; the
 *  copper pickaxe mines as stone does [likely]); onyx is the mod's name for Fable's netherite. */
export const HARVEST: Readonly<Record<string, number>> = { wood: 0, gold: 0, stone: 1, copper: 1, iron: 2, diamond: 3, onyx: 4, netherite: 4 }
/** The level each drop's ore needs (minecraft.wiki: coal any pickaxe; copper and iron a stone one; gold an iron one; an
 *  amethyst cluster drops its shards to any pickaxe). Below it the ore breaks and drops nothing. */
export const NEEDS: Readonly<Record<string, number>> = { coal: 0, rawCopper: 1, rawIron: 1, rawGold: 2, amethystShard: 0, cobble: 0 }

// ---------- items ----------
const PLANKS_OF: Record<string, string> = { oak: 'planks', birch: 'planksBirch', spruce: 'planksSpruce', cherry: 'planksCherry', acacia: 'planksAcacia' }
const LOG_OF: Record<string, string> = { oak: 'log', birch: 'logBirch', spruce: 'logSpruce', cherry: 'logCherry', acacia: 'logAcacia' }
/** The planks and the log of a wood (oak for anything else). */
export const planksOf = (wood?: string | null): string => PLANKS_OF[String(wood)] ?? 'planks'
export const logOf = (wood?: string | null): string => LOG_OF[String(wood)] ?? 'log'
const ALL_PLANKS = Object.values(PLANKS_OF)
/** The wood an item is made of (planks, a log, a door), or null. Pure. */
export function woodOf(id: string): string | null {
  for (const [w, p] of Object.entries(PLANKS_OF)) if (p === id || LOG_OF[w] === id || DOOR_OF[w] === id) return w
  return null
}

/** The inventory with d more (or fewer) of an item; a count that reaches 0 is dropped. Pure. */
export function withItem(inv: Inv, id: string, d: number): Inv {
  const n = (inv.items[id] ?? 0) + d
  const items = { ...inv.items }
  if (n > 0) items[id] = n
  else delete items[id]
  return { ...inv, items }
}
export const count = (inv: Inv | null | undefined, id: string): number => (inv && inv.items[id]) || 0

// ---------- the 36 slots (the game's survival inventory, the hotbar's 9 included) ----------
export { SLOTS, stackOf }
/** The slots his items take: each item's count in stacks of its own size. Pure. */
export function slotsUsed(items: Readonly<Record<string, number>>): number {
  let n = 0
  for (const [id, c] of Object.entries(items)) if (c > 0) n += Math.ceil(c / stackOf(id))
  return n
}
/** Which items he keeps first when not all fit (only a store from before the rule holds more): his tools, rod, bow and
 *  spyglass (one a slot, never left behind: they keep their slots in his hotbar), his arrows, then what he works with
 *  (planks, logs, the trench's blocks), what he builds with, his ores and ingots, his food, the fish last. */
const KEEP_FIRST = ['fishingRod', 'bow', 'spyglass', 'arrow', 'planks', 'planksBirch', 'planksSpruce', 'planksCherry', 'planksAcacia', 'log', 'logBirch', 'logSpruce', 'logCherry', 'logAcacia',
  'dirt', 'cobble', 'sand', 'redSand', 'stone', 'stoneBricks', 'sandstone', 'terracotta', 'glass', 'cactus', 'door', 'doorBirch', 'doorSpruce', 'doorCherry', 'doorAcacia', 'goldBlock',
  'coal', 'charcoal', 'rawCopper', 'rawIron', 'rawGold', 'copperIngot', 'ironIngot', 'ingot', 'amethystShard', 'campfire', 'goldenApple', 'cake', 'bucket', 'milkBucket',
  'furnace', 'torch', 'clayBall', 'brick', 'flowerPot',
  'cookedSalmon', 'cookedCod', 'bread', 'apple', 'sweetBerries', 'wheat', 'wheatSeeds', 'pumpkin', 'pumpkinSeeds', 'sugar', 'egg', 'salmon', 'cod']
const keepRank = (id: string): number => (/^(pickaxe|shovel|axe|hoe)-/.test(id) ? -1 : KEEP_FIRST.includes(id) ? KEEP_FIRST.indexOf(id) : KEEP_FIRST.length)
const byKeep = (a: string, b: string): number => keepRank(a) - keepRank(b) || (a < b ? -1 : a > b ? 1 : 0)
/** Is it one of the one-a-slot items that always keep their slot (a tool, the rod, the bow, the spyglass, a boat)?
 *  (a cake, a milk bucket, boots or a bottle stack to 1 too, but they are not pinned; his iron sword is.) */
const pinned = (id: string): boolean => /^(pickaxe|shovel|axe|hoe)-/.test(id) || /^boat/.test(id) || ['fishingRod', 'bow', 'spyglass', 'ironSword'].includes(id)
/** His items as 36 slots hold them (a store from before the rule, when a count could grow without end):
 *  the one-a-slot items first, then a stack of each other kind (so nothing he had goes entirely while there is room),
 *  then the rest kind by kind in KEEP_FIRST's order; what does not fit is left out. Pure. */
export function fitItems(items: Readonly<Record<string, number>>): Record<string, number> {
  if (slotsUsed(items) <= SLOTS) return { ...items }
  const ids = Object.keys(items).filter((id) => (items[id] ?? 0) > 0).sort(byKeep)
  const out: Record<string, number> = {}
  let left = SLOTS
  for (const id of ids) if (pinned(id) && left > 0) { const k = Math.min(items[id]!, left); out[id] = k; left -= k }
  for (const id of ids) if (!pinned(id) && left > 0) { out[id] = Math.min(items[id]!, stackOf(id)); left-- }
  for (const id of ids) {
    if (pinned(id) || out[id] === undefined || left <= 0) continue
    const s = stackOf(id), more = Math.min(items[id]! - out[id]!, left * s)
    if (more > 0) { out[id] = out[id]! + more; left -= Math.ceil(more / s) }
  }
  return out
}
/** A change that gained items past the 36 slots (before -> after): what does not fit is left on the ground, the least
 *  wanted gains first (KEEP_FIRST's order, from its end); nothing he had before is taken, and a one-a-slot item (his
 *  tools: the hotbar's pinned tools) always keeps its slot. Pure. */
export function fitGains(before: Inv, after: Inv): Inv {
  if (slotsUsed(after.items) <= SLOTS) return after
  const items: Record<string, number> = { ...after.items }
  const gained = Object.keys(items).filter((id) => !pinned(id) && items[id]! > (before.items[id] ?? 0)).sort(byKeep).reverse()
  for (const id of gained) {
    const over = slotsUsed(items) - SLOTS
    if (over <= 0) break
    const s = stackOf(id), had = before.items[id] ?? 0, n = items[id]!
    const stacks = Math.max(Math.ceil(had / s), Math.ceil(n / s) - over)
    const keep = Math.max(had, Math.min(n, stacks * s))
    if (keep > 0) items[id] = keep
    else delete items[id]
  }
  // still past them (his tools came into a full inventory): the least wanted of the rest is left out
  return { ...after, items: slotsUsed(items) > SLOTS ? fitItems(items) : items }
}

/** The game's recipes he uses: how many one craft makes, from what, and whether it needs the crafting table (a 3x3
 *  recipe) or the furnace. */
type Recipe = { make: number; from: readonly [string, number][]; table?: boolean; smelt?: boolean }
export const RECIPES: Readonly<Record<string, Recipe>> = {
  ...Object.fromEntries(Object.entries(PLANKS_OF).map(([w, p]) => [p, { make: 4, from: [[LOG_OF[w]!, 1]] }])),
  spyglass: { make: 1, from: [['copperIngot', 2], ['amethystShard', 1]], table: true },
  goldBlock: { make: 1, from: [['ingot', 9]], table: true },
  bread: { make: 1, from: [['wheat', 3]], table: true },
  // a wood's door, from that wood's planks (each wood makes its own door; the house's is of his tree's wood: houseItemOf)
  ...Object.fromEntries(Object.entries(PLANKS_OF).map(([w, p]) => [DOOR_OF[w]!, { make: 3, from: [[p, 6]], table: true }])),
  stoneBricks: { make: 4, from: [['stone', 4]] },
  sandstone: { make: 1, from: [['sand', 4]] },
  copperIngot: { make: 1, from: [['rawCopper', 1]], smelt: true },
  ironIngot: { make: 1, from: [['rawIron', 1]], smelt: true },
  ingot: { make: 1, from: [['rawGold', 1]], smelt: true },
  stone: { make: 1, from: [['cobble', 1]], smelt: true },
  glass: { make: 1, from: [['sand', 1]], smelt: true },
  // the wood cards (minecraft.wiki): 2 planks to 4 sticks (2x2); 7 sticks to 3 ladders, 3 planks to 6 slabs, 7
  // slabs to a composter, 8 planks to a chest, 5 of a wood's planks to its boat (the table's 3x3)
  stick: { make: 4, from: [['planks', 2]] },
  ladder: { make: 3, from: [['stick', 7]], table: true },
  slab: { make: 6, from: [['planks', 3]], table: true },
  composter: { make: 1, from: [['slab', 7]], table: true },
  chest: { make: 1, from: [['planks', 8]], table: true },
  ...Object.fromEntries(Object.entries(PLANKS_OF).map(([w, p]) => [BOAT_OF[w]!, { make: 1, from: [[p, 5]], table: true }])),
  // the food cards (minecraft.wiki): sugar from sugar cane (2x2); a golden apple from 8 gold ingots round an
  // apple; a cake from 3 milk buckets, 2 sugar, an egg and 3 wheat (its buckets stay his); a pumpkin makes 4 seeds (2x2);
  // the campfire (sticks round coal or charcoal over 3 logs of any wood) is campfireFrom's
  sugar: { make: 1, from: [['sugarCane', 1]] },
  goldenApple: { make: 1, from: [['ingot', 8], ['apple', 1]], table: true },
  cake: { make: 1, from: [['milkBucket', 3], ['sugar', 2], ['egg', 1], ['wheat', 3]], table: true },
  pumpkinSeeds: { make: 4, from: [['pumpkin', 1]] },
  // (minecraft.wiki): the furnace from 8 cobblestone, a bucket from 3 iron ingots, a flower pot from 3 bricks
  // (each at the table); his torches are torchOp's (coal or charcoal over a stick)
  furnace: { make: 1, from: [['cobble', 8]], table: true },
  bucket: { make: 1, from: [['ironIngot', 3]], table: true },
  flowerPot: { make: 1, from: [['brick', 3]], table: true },
  // (minecraft.wiki): shears from 2 iron ingots, red dye from a poppy (each in his own 2x2)
  shears: { make: 1, from: [['ironIngot', 2]] },
  // (four snowballs make a snow block, his 2x2: minecraft.wiki Snow Block)
  snowBlock: { make: 1, from: [['snowball', 4]] },
  redDye: { make: 1, from: [['poppy', 1]] },
  // (card 32: three glass in a V make three glass bottles, at the table)
  glassBottle: { make: 3, from: [['glass', 3]], table: true },
  // (minecraft.wiki): three fences from four planks and two sticks, a hay bale from nine wheat, a painting from
  // eight sticks round a wool, a lantern from eight iron nuggets round a torch, the iron sword from two ingots and a stick
  // (each at the table); nine iron nuggets from an ingot, a jack o'lantern from a carved pumpkin and a torch, white wool
  // from four string (his 2x2)
  fence: { make: 3, from: [['planks', 4], ['stick', 2]], table: true },
  hayBale: { make: 1, from: [['wheat', 9]], table: true },
  ironNugget: { make: 9, from: [['ironIngot', 1]] },
  lantern: { make: 1, from: [['ironNugget', 8], ['torch', 1]], table: true },
  ironSword: { make: 1, from: [['ironIngot', 2], ['stick', 1]], table: true },
  whiteWool: { make: 1, from: [['string', 4]] },
}

/** n planks of any wood (his session's first), crafting from logs when he must. Pure. */
function takePlanks(inv: Inv, n: number, wood: string | null | undefined, depth: number): Inv | null {
  const order = [planksOf(wood), ...ALL_PLANKS.filter((p) => p !== planksOf(wood))]
  let cur = inv, left = n
  for (const p of order) { const k = Math.min(count(cur, p), left); if (k) { cur = withItem(cur, p, -k); left -= k } }
  if (!left) return cur
  for (const p of order) { const t = take(cur, p, left, wood, depth + 1); if (t) return t }
  return null
}
/** One plank for his plot: his session's wood first (made from its log when he must), else planks of another wood he
 *  has, else another wood's log. The id says which, so the plot keeps the planks it was given. Pure. */
export function takeSomePlanks(inv: Inv, wood: string | null | undefined): { inv: Inv; id: string } | null {
  const own = planksOf(wood)
  const first = take(inv, own, 1, wood)
  if (first) return { inv: first, id: own }
  for (const p of ALL_PLANKS) if (count(inv, p) > 0) return { inv: withItem(inv, p, -1), id: p }
  for (const p of ALL_PLANKS) { const t = take(inv, p, 1, wood); if (t) return { inv: t, id: p } }
  return null
}
/** The crafting table, made from 4 planks the first time he needs it. */
function withTable(inv: Inv, wood: string | null | undefined, depth: number): Inv | null {
  if (inv.table) return inv
  const t = takePlanks(inv, 4, wood, depth)
  return t && { ...t, table: true }
}
/** The furnace, made from 8 cobblestone at the table the first time he needs it. */
function withFurnace(inv: Inv, wood: string | null | undefined, depth: number): Inv | null {
  if (inv.furnace) return inv
  const t = withTable(inv, wood, depth)
  const f = t && take(t, 'cobble', 8, wood, depth + 1)
  return f && { ...f, furnace: true }
}
/** Fuel for n items in the furnace: coal (8 items each), else planks (1.5 each), else logs (1.5 each); what is left of
 *  the last piece burns away, as it does in the game's furnace. */
function fuel(inv: Inv, n: number, wood: string | null | undefined, depth: number): Inv | null {
  const coal = Math.ceil(n / 8)
  if (count(inv, 'coal') >= coal) return withItem(inv, 'coal', -coal)
  const wood15 = Math.ceil(n / 1.5)
  const p = takePlanks(inv, wood15, wood, depth)
  if (p) return p
  for (const l of Object.values(LOG_OF)) if (count(inv, l) >= wood15) return withItem(inv, l, -wood15)
  return null
}
/**
 * Takes n of an item from the inventory, crafting or smelting what is missing by the game's recipes (and making the
 * crafting table or the furnace first when he has none). Null when he cannot: nothing is taken then. Pure.
 */
export function take(inv: Inv, id: string, n: number, wood?: string | null, depth = 0): Inv | null {
  if (n <= 0) return inv
  if (count(inv, id) >= n) return withItem(inv, id, -n)
  const r = RECIPES[id]
  if (!r || depth > 8) return null
  const batches = Math.ceil((n - count(inv, id)) / r.make)
  let cur: Inv | null = inv
  if (r.table) cur = withTable(cur, wood, depth)
  // a recipe that names a wood's planks takes that wood (the oak door takes oak planks); else his planks of any wood
  for (const [ing, q] of r.from) cur = cur && (/^(door|boat)/.test(id) ? take(cur, ing, q * batches, wood, depth + 1) : ing === 'planks' ? takePlanks(cur, q * batches, wood, depth) : take(cur, ing, q * batches, wood, depth + 1))
  if (cur && r.smelt) { cur = withFurnace(cur, wood, depth); cur = cur && fuel(cur, batches, wood, depth) }
  if (!cur) return null
  return withItem(withItem(cur, id, batches * r.make), id, -n)
}
/** Can he have one of an item (he has it, or can make it)? Pure. */
export const canGet = (inv: Inv, id: string, wood?: string | null): boolean => take(inv, id, 1, wood) !== null
/** Makes one of an item he can craft and keeps it (the spyglass the first time he needs it). Pure. */
export function craftOne(inv: Inv, id: string, wood?: string | null): Inv | null {
  if (count(inv, id) > 0) return inv
  const t = take(inv, id, 1, wood)
  return t && withItem(t, id, 1)
}

/** The house designer's letters as the items they take (bricks and white wool he cannot get in his world: no clay, no
 *  shears for the sheep). */
export const HOUSE_ITEMS: Readonly<Record<string, string>> = { p: 'planks', s: 'planksSpruce', b: 'planksBirch', h: 'planksCherry', l: 'log', c: 'cobble', t: 'stoneBricks', r: 'bricks', n: 'sandstone', w: 'whiteWool', g: 'glass', d: 'door' }
/** The item a house letter takes in a world whose tree is `wood` (look/items.js houseWood): the
 *  design's planks, log and door of his tree's wood, as he builds with the wood he has. Pure. */
export const houseItemOf = (k: string, wood?: string | null): string => houseWood(HOUSE_ITEMS[k] ?? 'planks', wood)
/** What the world he is in gives (the hooks' WorldFacts): the wood of his tree, the ground's top block. */
export type Gives = { wood?: string | null; top?: string | null; tree?: boolean }
/** How he gathers what an item is made from in this world: chopping his tree (its own wood only), digging his plot
 *  (stone from the stone under it anywhere; sand only where the ground is sand), or null when this world cannot give it
 *  (another wood than his tree's, sand where there is none, bricks, wool). Pure. */
export function gatherBy(id: string, w: Gives = {}): 'chop' | 'dig' | null {
  const wd = woodOf(id)
  if (wd) return w.tree !== false && w.wood === wd ? 'chop' : null
  if (['cobble', 'stone', 'stoneBricks'].includes(id)) return 'dig'
  if (['sand', 'sandstone', 'glass'].includes(id)) return w.top === 'sand' ? 'dig' : null
  return null
}
/** Why this world cannot give an item, in words for /hb house, or null when it can. Pure. */
export function whyNot(id: string, w: Gives = {}): string | null {
  if (gatherBy(id, w)) return null
  const wd = woodOf(id)
  if (wd) return w.wood === 'cactus' ? `his world grows cactus, not ${wd}` : w.wood === wd ? `his ${wd} tree is not in his world now` : w.wood ? `his tree is ${w.wood}, not ${wd}` : `there is no ${wd} tree in his world`
  if (['sand', 'sandstone', 'glass'].includes(id)) return 'his ground is not sand'
  if (id === 'bricks') return 'bricks need clay, which his world does not have'
  if (id === 'whiteWool') return 'white wool comes off his sheep with shears (two iron ingots), where his world has sheep'
  return 'his world does not give it'
}

// ---------- gathering ----------
/** What breaking a cell of his trench drops (a grass block drops dirt without Silk Touch; a block he placed drops
 *  itself; the stone is mineDeep's). */
export function cellDrop(cell: string, top?: string, wood?: string | null): string | null {
  if (cell === 'grass') return top === 'sand' ? 'sand' : top === 'redSand' ? 'redSand' : 'dirt'
  if (/^(dirt|cobble|sand|redSand|sandstone|terracotta|stoneBricks)$/.test(cell) || /^(planks|log)/.test(cell)) return cell
  void wood
  return null
}
/** His zone as kept, or the untouched ground. */
export const zoneOf = (inv: Inv): Zone => inv.zone ?? zone0()
/** He broke a cell of his trench: its drop (the stone's: cobblestone or an ore, mineDeep). Pure. */
export function dig(inv: Inv, cell: string, _i: number, seed: string, w: { top?: string; wood?: string | null; biome?: string; tier?: string | null } = {}): Inv {
  if (cell === 'stone') return mineDeep(inv, seed, { biome: w.biome, tier: w.tier })
  const drop = cellDrop(cell, w.top, w.wood)
  return drop ? withItem(inv, drop, 1) : inv
}
/** The ground as the routes read it (look/walk.js GroundFacts): his zone, the blocks he can place, the model's tier. */
export const groundFacts = (inv: Inv, tier: string | null | undefined): GroundFacts => ({ z: inv.zone, blocks: blocksOf(inv), tier: tier ?? null })
/** The blocks he can place, as the routes count them (look/ground.js: pillars, the fill). */
export function blocksOf(inv: Inv): Record<string, number> {
  const out: Record<string, number> = {}
  for (const id of FILL_BLOCKS) if (count(inv, id) > 0) out[id] = count(inv, id)
  // (card 5: his ladders, which he hangs to climb out of his trench)
  if (count(inv, 'ladder') > 0) out.ladder = count(inv, 'ladder')
  return out
}
/** The ground's changes he made (a route's or his stroll's edits, look/ground.js), in their order: a cell he broke gives
 *  its drop, a block he placed is taken from him; his zone keeps the result, and when the grass grows back onto a dirt
 *  top he put back. Pure. */
export function applyEdits(inv: Inv, edits: readonly Edit[] | null | undefined, seed: string, w: { top?: string; wood?: string | null; biome?: string; tier?: string | null } = {}): Inv {
  let cur = inv
  for (const e of edits ?? []) {
    let z = zoneOf(cur)
    if (e.lad) {
      // (card 5: a ladder hung on his trench's wall is taken from him; one taken down is his again)
      if (e.lad > 0 && !ladderAt(z, e.c, e.r)) { if (!count(cur, 'ladder')) continue; cur = { ...withItem(cur, 'ladder', -1), zone: withLadder(z, e.c, e.r, true) } }
      else if (e.lad < 0 && ladderAt(z, e.c, e.r)) cur = { ...withItem(cur, 'ladder', 1), zone: withLadder(z, e.c, e.r, false) }
      continue
    }
    if (e.to === 'air') {
      const from = cellOf(z, e.c, e.r)
      if (from !== 'air') cur = dig(cur, from, 0, seed, w)
    } else if (count(cur, e.to) > 0) cur = withItem(cur, e.to, -1)
    else continue // nothing to place: nothing comes from the air
    z = withCell(zoneOf(cur), e.c, e.r, e.to)
    if (e.grass && e.r === 1 && e.to === 'dirt') z = { ...z, grass: { ...z.grass, [e.c]: e.grass } }
    cur = { ...cur, zone: z }
  }
  return cur
}
/** He mined one block of the stone in his trench: cobblestone or an ore (seeded by his project and how many he has
 *  mined), nothing for an ore his pickaxe's tier cannot harvest. Pure. */
export function mineDeep(inv: Inv, seed: string, w: { biome?: string; tier?: string | null } = {}): Inv {
  const o = oreAt(seed, inv.dug, w.biome)
  const lvl = HARVEST[String(w.tier)] ?? 1
  const cur = lvl >= (NEEDS[o.id] ?? 0) ? withItem(inv, o.id, o.n) : inv
  return { ...cur, dug: inv.dug + 1 }
}
/** The break time of a block of stone with the model's pickaxe. */
export const deepMs = (tier: string | null | undefined): number => STONE_MS[String(tier)] ?? STONE_MS.stone!
/** The leaves of a felled tree, decayed (look/idle.js LEAF_DROPS, the game's chances over a small oak's leaves): the
 *  saplings, sticks and apples they drop, seeded by the felling. Pure. */
export function leafDrops(wood: string, seed: string, t: number): [string, number][] {
  const r = K.rng(K.hashStr(`leaves|${seed}|${Math.round(t)}`))
  let sap = 0, sticks = 0, apples = 0
  for (let i = 0; i < OAK_LEAVES; i++) {
    if (r() < LEAF_DROPS.sapling) sap++
    if (r() < LEAF_DROPS.stick) sticks += 1 + (r() < 0.5 ? 1 : 0)
    if (wood === 'oak' && r() < LEAF_DROPS.apple) apples++
  }
  const out: [string, number][] = []
  if (sap) out.push([SAPLING_OF[wood] ?? 'sapling', sap])
  if (sticks) out.push(['stick', sticks])
  if (apples) out.push(['apple', apples])
  return out
}
/** He fells his tree at t: every log of its trunk (its kind's range, seeded by when it grew: look/idle.js trunkOf) and
 *  what its leaves drop as they decay (a cactus: two blocks, the bottom one left to grow). Now nothing grows back
 *  by itself: he plants a sapling on his next visit (card 2). Nothing while it is not grown. Pure. */
export function chop(inv: Inv, wood: string | null | undefined, t: number, seed: string): Inv {
  if (!wood) return inv
  const cur = grownBy(inv, t, wood)
  if (!treeState(cur.tree, wood, t, cur.planted, cur.boost).grown) return cur
  if (wood === 'cactus') return { ...withItem(cur, 'cactus', 2), tree: t }
  let out = withItem(cur, logOf(wood), trunkOf(wood, seed, cur.grownAt))
  for (const [id, n] of leafDrops(wood, seed, t)) out = withItem(out, id, n)
  return { ...out, tree: t, planted: null, boost: 0 }
}
/** A sapling he planted that has grown by t (by itself, or with bone meal) is his standing tree again. Pure. */
export function grownBy(inv: Inv, t: number, wood: string | null | undefined, seed = ''): Inv {
  if (inv.tree === null || !wood || wood === 'cactus' || inv.planted === null) return inv
  const s = treeState(inv.tree, wood, t, inv.planted, inv.boost)
  return s.grown ? withGrownNest({ ...inv, tree: null, planted: null, boost: 0, grownAt: s.at ?? t }, wood, seed) : inv
}
/** (card 32): a tree grown from his sapling with a flower within 2 blocks of it (the side view's: his tree
 *  stand's cell, beside the trunk) carries a bee nest 1 time in 20 (look/idle.js grownNest); one he has stays. Pure. */
function withGrownNest(inv: Inv, wood: string | null | undefined, seed: string): Inv {
  if (inv.nest || inv.grownAt === null || !seed) return inv
  const nest = grownNest(seed, wood, inv.grownAt, FLOWERS.includes(String(inv.garden?.s ?? '')))
  return nest ? { ...inv, nest } : inv
}
/** A visit to the farm at t: once the wheat is ripe he harvests both crops (each a wheat and 1 to 4 seeds, Java's
 *  drops) and plants them again; before that he tends it. The crop stands at stage 4 of 7 when first seen. */
export function farm(inv: Inv, t: number, seed: string): Inv {
  const planted = inv.farm ?? t - (4 / 7) * FARM_DRY_MS
  if (farmStage(planted, t, 0, wetAtOf(inv.wet)) < 7) return inv.farm === null ? { ...inv, farm: planted } : inv
  const r = K.rng(K.hashStr(`farm|${seed}|${t}`))
  let seeds = 0
  for (let crop = 0; crop < 2; crop++) { seeds += 1; for (let k = 0; k < 3; k++) if (r() < 4 / 7) seeds += 1 }
  return { ...withItem(withItem(inv, 'wheat', 2), 'wheatSeeds', seeds - 2), farm: t, fboost: [0, 0] }
}

// ---------- what he does at each stop of his stroll (look/idle.js draws it) ----------
/** n of an item, crafted from what he has (his own stock of it left as it is), or null. Pure. */
function make(inv: Inv, id: string, n: number, wood: string | null | undefined): Inv | null {
  const have = count(inv, id)
  const t = take(withItem(inv, id, -have), id, n, wood)
  return t && withItem(t, id, have + n)
}
const canMake = (inv: Inv, id: string, n: number, wood: string | null | undefined): boolean => make(inv, id, n, wood) !== null
/** What he keeps of each kind before the rest goes in his chest (a stack of his blocks, some food and seeds). */
export const KEEP: Readonly<Record<string, number>> = { dirt: 64, cobble: 64, sand: 64, redSand: 64, sandstone: 64, terracotta: 64, stone: 64, cod: 32, wheatSeeds: 32, stick: 32, slab: 16,
  // (what his rod brings up that he has no use for yet goes in his chest, and a second rod; a pufferfish he
  // never eats; one lily pad he keeps, to cover his farm's water with, card 10)
  // (four string he keeps, the white wool of his painting where his world has no sheep: card 37)
  lilyPad: 1, bone: 0, bowl: 0, leather: 0, leatherBoots: 0, rottenFlesh: 0, tripwireHook: 0, waterBottle: 0, string: 4, inkSac: 0, pufferfish: 0, fishingRod: 1 }
/** What he would put away in his chest: what he has past KEEP. Pure. */
export function spareOf(inv: Inv): [string, number][] {
  return Object.entries(KEEP).filter(([id, k]) => count(inv, id) > k).map(([id, k]) => [id, count(inv, id) - k] as [string, number])
}
/** What he would drop in his composter: seeds past 16, saplings past 2 of each wood. Pure. */
export function compostablesOf(inv: Inv): string[] {
  const out: string[] = []
  for (const id of Object.keys(COMPOST)) {
    const keep = id === 'wheatSeeds' ? 16 : /^sapling/.test(id) ? 2 : Infinity
    for (let k = count(inv, id) - keep; k > 0; k--) out.push(id)
  }
  return out
}
export type VisitFacts = { wood?: string | null; seed: string; tier?: string | null; places: Places }
/**
 * The activity of a visit of his stroll that starts at t0 (the k-th lap), picked from what he holds then (pure; the
 * card order; the game's fallbacks: no planks, a log makes them; no log, the tree is felled first, on its own visit):
 *   his tree: fell it standing (an axe); plant a sapling where it stood, with his bone meal; bone meal on a sapling
 *   growing; else he stands by it;
 *   the craft corner: place his crafting table (4 planks); at the table, the chest (when he has blocks to put away),
 *   3 ladders (his trench dug), the composter, his boat (the pond wide enough); put things away in his chest;
 *   the composter: place the one he made, drop in his spare seeds and saplings, take the bone meal when it is ready;
 *   the pond: fishing, and every other lap across it: by boat if he has one, else swimming.
 * Null: nothing to do there (he stands a moment, as before).
 */
export function decideVisit(inv: Inv, stop: string, t0: number, k: number, f: VisitFacts): Visit | null {
  const wood = f.wood ?? null
  const r = K.rng(K.hashStr(`visit|${f.seed}|${Math.round(t0)}|${stop}`))
  const v = (act: string, p: Record<string, unknown> = {}): Visit => ({ t0, stop, act, k, p })
  if (stop === 'chop') {
    if (!wood) return null
    if (wood === 'cactus') return treeState(inv.tree, 'cactus', t0).grown ? v('cactus') : v('wait')
    const s = treeState(inv.tree, wood, t0, inv.planted, inv.boost)
    const axe = Object.keys(inv.items).filter((id) => /^axe-/.test(id)).sort((a, b) => (HARVEST[b.slice(4)] ?? 0) - (HARVEST[a.slice(4)] ?? 0))[0]
    // (in a snowy world the tree the world grew carries snow on its treetops; one he grew has none: snow comes with the
    // game's snowfall, and his world has no weather)
    const snowy = f.places.biome === 'snowy'
    if (s.grown) return axe ? v('fell', { logs: trunkOf(wood, f.seed, inv.grownAt), drops: leafDrops(wood, f.seed, t0), kind: wood, axe, ...(snowy && inv.grownAt === null ? { snow: true } : {}) }) : nestVisit(inv, t0, f, v) ?? v('wait')
    const bones = count(inv, 'boneMeal'), sap = SAPLING_OF[wood] ?? 'sapling'
    const plant = !!s.bare && count(inv, sap) > 0
    // (his spot bare and no sapling, the game's way to one: he fells the nearest far tree on his home side
    // that still stands (the window's far ground, look/world.js farTrees); its leaves drop a sapling 1 time in 20 each)
    const farX = f.places.spots?.far, farI = inv.far ?? 0
    if (s.bare && !plant && axe && Array.isArray(farX) && farI < farX.length) return v('farfell', { x: farX[farI], i: farI, drops: leafDrops(wood, f.seed, t0), kind: wood, axe, ...(snowy ? { snow: true } : {}) })
    if (!plant && (s.bare || !bones)) return nestVisit(inv, t0, f, v) ?? v('wait')
    let stages = plant ? 0 : inv.boost
    const uses: number[] = []
    for (let i = 0; i < Math.min(bones, 6) && stages < 2; i++) { const ok = r() < BONE_GROW ? 1 : 0; stages += ok; uses.push(ok) }
    const grows = stages >= 2
    return v(plant ? 'plant' : 'bonemeal', { uses, grows, kind: wood, ...(grows ? { logs: trunkOf(wood, f.seed, t0) } : {}) })
  }
  if (stop === 'craft') {
    if (!inv.table) return takePlanks(inv, 4, wood, 0) ? v('table') : null
    // (card 38: as it gets dark, his torch on his house's wall first)
    const dark6 = craft6(inv, t0, r, f, v, 'dark')
    if (dark6) return dark6
    // (the dragon egg he took placed by his house; the cobweb he cut placed in his house's top corner)
    const place6 = craft6(inv, t0, r, f, v, 'place')
    if (place6) return place6
    const spare = spareOf(inv)
    if (inv.chest === null && spare.length && canMake(inv, 'chest', 1, wood)) return v('chest', { put: spare })
    if (count(inv, 'ladder') < 3 && inv.zone && touched(inv.zone) && canMake(inv, 'ladder', 3, wood)) return v('craft', { make: 'ladder', n: 3 })
    if (inv.compost === null && !count(inv, 'composter') && Number.isFinite(f.places.compost) && canMake(inv, 'composter', 1, wood)) return v('craft', { make: 'composter', n: 1 })
    const boat = BOAT_OF[String(wood)] ?? 'boat'
    if (!Object.values(BOAT_OF).some((b) => count(inv, b) > 0) && pondWide(f.places) && canMake(inv, boat, 1, wood)) return v('craft', { make: boat, n: 1 })
    // the food cards at the table and by the house (where the window has their places): a slice of his
    // cake while he is hungry (card 20); the campfire made and placed once (card 17), then his raw fish put on it; a cake
    // he holds or can make, placed; bread from 3 wheat (card 18); a golden apple from 8 gold ingots he holds and an apple,
    // eaten at once (card 19)
    const sp = f.places.spots ?? {}
    if (Number.isFinite(sp.cake) && inv.cake !== null && inv.cake < 7) {
      const n = Math.min(4, 7 - inv.cake, Math.ceil((20 - foodOf(inv).h) / 2))
      if (n > 0) return v('slice', { slices: n, b: inv.cake })
    }
    if (Number.isFinite(sp.fire) && inv.fire === null) {
      if (count(inv, 'campfire') > 0) return v('campfire', { have: true })
      const c = campfireFrom(inv, wood)
      if (c) return v('campfire', { fuel: c.fuel, log: c.log })
    }
    if (inv.fire && Number.isFinite(sp.fire)) {
      const busy = inv.fire.at.filter(([t]) => t + COOK_MS > t0).length
      const raw = ['cod', 'salmon'].flatMap((id) => Array.from({ length: Math.min(4, count(inv, id)) }, () => id)).slice(0, Math.max(0, 4 - busy))
      if (raw.length) return v('cook', { fish: raw.map((id) => [id, 1]), left: count(inv, 'cod') + count(inv, 'salmon') - raw.length })
    }
    // card 32: a second campfire for his bee nest (after his house's: card 17), and three glass bottles from
    // glass his house does not need, for its honey
    const nest = nestOf(inv, f.seed, wood, f.places.biome)
    if (nest && !nest.fire && !count(inv, 'campfire') && (inv.fire !== null || !Number.isFinite(sp.fire))) { const c = campfireFrom(inv, wood); if (c) return v('craft', { make: 'campfire', n: 1, grid: campfireGrid(c.fuel, c.log) }) }
    if (nest && !count(inv, 'glassBottle') && count(inv, 'glass') - (f.places.glass ?? 0) >= 3) return v('craft', { make: 'glassBottle', n: 3, held: true })
    if (Number.isFinite(sp.cake) && inv.cake === null) {
      if (count(inv, 'cake') > 0) return v('cake', { have: true })
      if (canMake(inv, 'cake', 1, wood)) return v('cake', {})
    }
    // (card 36: nine wheat kept for the hay bale of his signal fire before he bakes bread of them)
    const hay6 = craft6(inv, t0, r, f, v, 'hay')
    if (hay6) return hay6
    if (count(inv, 'wheat') >= 3) return v('craft', { make: 'bread', n: 1 })
    if (count(inv, 'ingot') >= 8 && count(inv, 'apple') > 0) return v('gapple', {})
    // his furnace at the house's left (cards 23 to 26 and his gold): what it smelted taken out once it is
    // done, then what he has to smelt put in with its fuel (smeltLoad); made from 8 cobblestone and placed first, once he
    // has something to smelt in it. Then the bucket from 3 iron ingots he holds (card 10's, and the cake's milk: stage 5),
    // four torches from his coal or charcoal (card 24, where the window has his furnace: the card's place), the flower pot
    // from 3 bricks on his table, a flower in it (card 25)
    if (Number.isFinite(sp.furnace)) {
      const sm = inv.smelt, done = !!sm && sm.t + sm.n * SMELT_MS <= t0
      if (!sm || done) {
        const out = sm ? smeltOf(sm.id) : null
        const after = sm && out && isItem(out) ? { ...withItem(inv, out, sm.n), smelt: null } : inv
        const ld = inv.furnace ? smeltLoad(after, f, t0) : null
        if (ld) return v('smelt', { ...(done && out ? { take: [out, sm!.n] } : {}), ...ld })
        if (done && out) return v('collect', { take: [out, sm!.n] })
        if (!inv.furnace && smeltLoad({ ...inv, furnace: true }, f, t0) && canMake(inv, 'furnace', 1, wood)) return v('furnace', {})
      }
    }
    // (his iron, in this order: the first bucket (card 10's water, his farm's growth), then shears (2 ingots,
    // card 27: wool at every visit to his sheep), then two more buckets for the cake's three milk buckets (card 20) while
    // his world has a cow and no cake waits; each from the ingots he holds)
    const buckets = count(inv, 'bucket') + count(inv, 'milkBucket') + count(inv, 'waterBucket')
    if (count(inv, 'ironIngot') >= 3 && !buckets) return v('craft', { make: 'bucket', n: 1, held: true })
    const herdL = f.places.spots?.herd ?? []
    // (and where his tunnel has reached the old mineshaft's cobweb, which only shears cut and keep)
    if (count(inv, 'ironIngot') >= 2 && buckets && !count(inv, 'shears') && (herdL.some(([k]) => k === 'sheep') || (inv.mine?.n === webCol(f.seed) && !inv.web && !count(inv, 'cobweb')))) return v('craft', { make: 'shears', n: 1, held: true })
    // (then his iron sword, card 43, and his lantern's ingot, card 42, before the cake's buckets)
    const iron6 = craft6(inv, t0, r, f, v, 'iron')
    if (iron6) return iron6
    if (count(inv, 'ironIngot') >= 3 && buckets < 3 && (count(inv, 'shears') || !herdL.some(([k]) => k === 'sheep')) && herdL.some(([k]) => k === 'cow') && inv.cake === null && !count(inv, 'cake')) return v('craft', { make: 'bucket', n: 1, held: true })
    // (card 10: three planks in a row make six slabs, one to cover his farm's water, when he has no lily pad for it)
    if (Number.isFinite(sp.wet) && inv.wet === null && (count(inv, 'bucket') || count(inv, 'waterBucket')) && !coverOf(inv) && canMake(inv, 'slab', 6, wood)) return v('craft', { make: 'slab', n: 6 })
    // (four more while his dusk torches, his lantern's and his jack o'lantern's want more than he has)
    if (Number.isFinite(sp.furnace) && count(inv, 'torch') < Math.max(1, torchesWanted(inv, f))) { const tf = torchFuel(inv, f, t0); if (tf && canMake(inv, 'stick', 1, wood)) return v('torches', { fuel: tf }) }
    const flower = FLOWERS.find((id) => count(inv, id) > 0) ?? null
    if (Number.isFinite(sp.table) && inv.pot === null && count(inv, 'brick') >= 3) return v('pot', { flower })
    if (inv.pot === '' && flower) return v('potplant', { flower })
    // (the building cards at his corner and his table)
    const build6 = craft6(inv, t0, r, f, v, 'build')
    if (build6) return build6
    if (inv.chest !== null && spare.length) return v('store', { put: spare })
    return null
  }
  if (stop === 'compost') {
    if (!Number.isFinite(f.places.compost)) return null
    // (as it gets dark his torch by his farm first (card 38); his signal fire by his sign when the composter
    // leaves the visit free (card 36))
    const t6 = compost6(inv, t0, f, v, true)
    if (t6) return t6
    const place = inv.compost === null && count(inv, 'composter') > 0
    if (inv.compost === null && !place) return compost6(inv, t0, f, v, false)
    let level = place ? 0 : inv.compost ?? 0
    const feed: [string, number][] = []
    for (const id of compostablesOf(inv).slice(0, 6)) { if (level >= 7) break; const ok = r() < (COMPOST[id] ?? 0) ? 1 : 0; level += ok; feed.push([id, ok]) }
    const ready = level >= 7
    if (!place && !feed.length && !ready) return compost6(inv, t0, f, v, false)
    return v('compost', { place, feed, ready, level: ready ? 0 : level })
  }
  if (stop === 'fish') {
    if (k % 2 === 1 && pondWide(f.places)) {
      // (card 14: across the pond, he cuts his sugar cane on the far bank when it has grown, above its bottom block)
      const cn = f.places.spots?.cane, h = cn ? caneHeight(inv.cane, t0, cn.h) : 0
      const cane = cn && (h >= 3 || (inv.cane === null && h >= 2)) ? { cane: h } : {}
      const b = Object.values(BOAT_OF).find((id) => count(inv, id) > 0)
      return b ? v('boat', { boat: b, ...cane }) : v('swim', cane)
    }
    // cards 25 and 26: the pond's floor, where his world has clay or sand there (look/world.js): its clay
    // while he has no flower pot and too few bricks for one; its sand for the glass his house still needs; the cells his
    // shovel reaches from the near bank (FLOOR_REACH), one dig a lap in place of his fishing
    if (Number.isFinite(f.places.spots?.wet) && inv.wet === null && count(inv, 'bucket') > 0 && !count(inv, 'waterBucket') && coverOf(inv)) return v('fill', {})
    const fl = f.places.spots?.floor, shovel = bestTool(inv, 'shovel')
    if (Array.isArray(fl) && shovel) {
      const clay = inv.pot === null && !count(inv, 'flowerPot') && count(inv, 'brick') + count(inv, 'clayBall') < 3
      let glass = Math.max(0, (f.places.glass ?? 0) - count(inv, 'glass') - count(inv, 'sand') - count(inv, 'redSand'))
      const cells: [number, string, string, number][] = []
      for (let i = 0; i < Math.min(FLOOR_REACH, fl.length); i++) {
        if ((inv.floor ?? 0) & (1 << i)) continue
        if (fl[i] === 'clay' && clay) cells.push([i, 'clay', 'clayBall', 4])
        else if (fl[i] === 'sand' && glass > 0) { cells.push([i, 'sand', 'sand', 1]); glass-- }
      }
      if (cells.length) return v('dig', { cells, shovel })
    }
    // card 21: he casts and waits for a bite, the game's wait (100 to 600 ticks, then 20 to 80 while a fish comes;
    // minecraft.wiki Fishing: under open sky, no rain), and what it brings up (fishCatch); look/idle.js reels it in only
    // if it bites while he can stay
    // (up to 4 casts: as many as his stay holds, look/idle.js)
    const casts: [number, string, number][] = []
    for (let i = 0; i < 4; i++) { const wait = 100 + Math.floor(r() * 501) + 20 + Math.floor(r() * 61); const [id, n] = fishCatch(r); casts.push([wait, id, n]) }
    return v('fish', { casts })
  }
  if (stop === 'farm') {
    // cards 8 and 11: both crops ripe, he harvests and replants them; young, his spare bone meal on them; else
    // he looks at them (the first time, he has seen the farm: its crop stands at stage 4)
    // card 10: the water he brought in his bucket poured beside it (a grass block dug out for it with his
    // shovel), covered so his walks go on over it: a lily pad he holds, else a slab in its upper half
    const wv = waterVisit(inv, f)
    if (wv) return v('water', wv)
    const st = [0, 1].map((i) => farmStage(inv.farm, t0, (inv.fboost ?? [])[i] ?? 0, wetAtOf(inv.wet)))
    if (inv.farm !== null && st.every((s) => s >= 7)) { const drops = [seedRoll(r), seedRoll(r)]; return v('harvest', { at: 'farm', drops, seeds: count(inv, 'wheatSeeds'), left: count(inv, 'wheatSeeds') + drops[0]! + drops[1]! - 2 }) }
    const uses = inv.farm === null ? [] : boneUses(st, boneSpare(inv, wood, t0), r)
    if (uses.length) return v('bonewheat', { at: 'farm', st, uses, left: count(inv, 'boneMeal') - uses.length })
    return v('wait', inv.farm === null ? { seen: true } : {})
  }
  if (stop === 'garden') return gardenVisit(inv, t0, r, f, v)
  // (at his mine, as it gets dark his torch by his trench (card 38), at night a zombie where his world has no
  // animals (card 43), his lantern on its post (card 42); at his animals, a zombie at night, then his fence (card 35))
  if (stop === 'mine') return mine6(inv, t0, r, f, v) ?? mineVisit(inv, t0, f, v)
  if (stop === 'pen') return pen6(inv, t0, r, f, v) ?? penVisit(inv, t0, r, f, v)
  return null
}
/** card 22: a visit to his mine right of the dig zone (look/idle.js mineCells): what each block it breaks is,
 *  the ground's top and the block under it (his world's), the stone his trench's ore rolls (inventory.ts oreAt: the same
 *  sequence, inv.dug on), an ore his pickaxe cannot harvest dropping nothing; the cover he broke on the way in (dirt grown
 *  over with grass again after a while); the cover he puts back, dirt, else cobblestone (sand would fall into the steps);
 *  without one he does not open it. Its tunnel done (MINE_MAX), he stands by it. Pure. */
function mineVisit(inv: Inv, t0: number, f: VisitFacts, v: (act: string, p?: Record<string, unknown>) => Visit): Visit | null {
  if (!Number.isFinite(f.places.mine) || !Number.isFinite(f.places.spots?.mine)) return null
  const n = inv.mine ? inv.mine.n : 0
  const shovel = bestTool(inv, 'shovel'), pick = bestTool(inv, 'pickaxe')
  // the dragon egg on his mine's third block (it appeared there when Fable's week read 0): he takes it before anything
  // else there, the torch way (look/idle.js): a torch he holds, else four made first from his coal or charcoal and a stick;
  // while he can have none, his mine waits (breaking its block would drop the egg into the steps)
  const waiting = !!inv.dragon && !Number.isFinite(inv.dragon.got)
  const egg = waiting ? eggBreaker(inv, f) : null
  if (waiting && !egg) return v('wait')
  if ((n >= MINE_MAX && !egg) || !shovel || !pick) return v('wait')
  const top = f.places.top ?? 'grassSide', under = underOf(f.places.biome ?? 'plains'), lvl = HARVEST[pick.slice(8)] ?? 0
  const grassy = top === 'grassSide' || top === 'grassSnow' || top === 'podzolSide'
  const cells: [number, number, string, string | null, number][] = []
  if (inv.mine) for (const [c, r] of MINE_COVER) { const cv = inv.mine.cover; cells.push([c, r, cv === 'dirt' && grassy && t0 >= coverGrass(c, inv.mine.c) ? 'top' : cv, cv === 'dirt' || cv === 'cobble' ? cv : null, 1]) }
  let dug = inv.dug
  // (with the egg and his mine open, only its cover: no tunnel column on that visit)
  const m = egg && n > 0 ? { cells: [] as [number, number][], n1: n } : mineCells(n)
  // (the tunnel column where it meets the old mineshaft's corridor: its cobweb (cut with his shears, it is his) and the
  // corridor's air under it; without shears his tunnel waits there)
  const W = webCol(f.seed), shears = count(inv, 'shears') > 0
  for (const [c, r] of m.cells) {
    if (n === W && c === 4 + W) { if (!shears) return v('wait'); cells.push(r === 2 ? [c, r, 'cobweb', 'cobweb', 1] : [c, r, 'air', null, 0]); continue }
    if (r === 0) { const d = cellDrop('grass', top === 'grassSnow' || top === 'podzolSide' ? 'grassSide' : top); cells.push([c, r, 'top', d, d ? 1 : 0]) }
    else if (r === 1) cells.push([c, r, 'under', under, 1])
    else { const o = oreAt(f.seed, dug++, f.places.biome ?? undefined); const ok = lvl >= (NEEDS[o.id] ?? 0); cells.push([c, r, o.id === 'cobble' ? 'stone' : ORE_TILE[o.id] ?? 'stone', ok ? o.id : null, ok ? o.n : 0]) }
  }
  // (his mine's first visit with the egg on its third block: the two cells under the egg's block first, the block last)
  if (egg && n === 0) { const s = cells.findIndex((q) => q[0] === 3 && q[1] === 0); if (s >= 0) { const [S] = cells.splice(s, 1); cells.splice(cells.findIndex((q) => q[0] === 3 && q[1] === 2) + 1, 0, S!) } }
  const gets = (id: string): number => count(inv, id) + cells.filter((q) => q[3] === id).reduce((a, q) => a + q[4], 0)
  const cover = gets('dirt') >= 3 ? 'dirt' : gets('cobble') >= 3 ? 'cobble' : null
  if (!cover) return v('wait')
  return v('mine', { n, n1: m.n1, cells, cover, shovel, pick, web: W, ...(egg ? { egg } : {}), ...(shears ? { shears: 'shears' } : {}) })
}
/** what breaks the egg's fall into an item: a torch (minecraft.wiki Dragon Egg: it drops as an item on a non-full block
 *  such as a torch), one he holds (from charcoal or coal and sticks), else four he makes first in his 2x2 from his
 *  coal or charcoal and a stick (make: that fuel); or null. Pure. */
function eggBreaker(inv: Inv, f: VisitFacts): { under: 'torch'; make?: string } | null {
  if (count(inv, 'torch') > 0) return { under: 'torch' }
  const fuel = count(inv, 'coal') > 0 ? 'coal' : count(inv, 'charcoal') > 0 ? 'charcoal' : null
  return fuel && canMake(inv, 'stick', 1, f.wood ?? null) ? { under: 'torch', make: fuel } : null
}
/** card 32 at his tree (when its own cards leave the visit free): his bee nest (look/idle.js nestOf); the
 *  campfire he made put on the ground under it; with its smoke there and its honey full (5), a glass bottle (a bottle of
 *  honey) or his shears (3 honeycomb). Null: nothing there for him. Pure. */
function nestVisit(inv: Inv, t0: number, f: VisitFacts, v: (act: string, p?: Record<string, unknown>) => Visit): Visit | null {
  const nest = nestOf(inv, f.seed, f.wood ?? null, f.places.biome)
  if (!nest || !f.places.spots?.nest) return null
  if (!nest.fire) return count(inv, 'campfire') > 0 ? v('nestfire', {}) : null
  if (honeyLevel(nest, t0) < 5) return null
  const tool = count(inv, 'glassBottle') > 0 ? 'glassBottle' : count(inv, 'shears') > 0 ? 'shears' : null
  return tool ? v('honey', { tool }) : null
}
/** cards 27 to 30 at his animals' ground (look/idle.js visitPlan; card 33, his wolf told to sit and to
 *  follow, is part of each): in the card order, the first he can do with what he holds then: shear a woolly grown sheep
 *  (shears: 1 to 3 wool of its colour); dye a white one red while none of his is (red dye, or a poppy made into one; not
 *  the flower his empty pot waits for); lead his two grown sheep with wheat and breed them (2 wheat; his pair rests 5
 *  minutes; three sheep at most, the lamb of their colours); milk his cow into an empty bucket (once his farm has its
 *  water, card 10; three milk buckets at most, for the cake); throw a spare egg at their ground (card 31:
 *  now and then a chick). Else he stands among them. Pure. */
function penVisit(inv: Inv, t0: number, r: () => number, f: VisitFacts, v: (act: string, p?: Record<string, unknown>) => Visit): Visit | null {
  const list = f.places.spots?.herd, lambX = f.places.spots?.lamb, chickXs = f.places.spots?.chicks
  if (!Array.isArray(list) || !list.length || !Number.isFinite(f.places.pen)) return null
  const st = herdState(inv, list, lambX, chickXs), stand = f.places.pen!, grass = /^grassSide$/.test(String(f.places.top ?? 'grassSide'))
  // (his chicks come last in herdState: a lamb born now takes its place before them)
  const chicks = Math.min(Array.isArray(chickXs) ? chickXs.length : 0, inv.herd?.c?.length ?? 0)
  const near = <T extends { x: number }>(q: T[]): T[] => q.slice().sort((a, b) => Math.abs(a.x - stand) - Math.abs(b.x - stand))
  const sheep = st.map((a, h) => ({ ...a, h })).filter((a) => a.k === 'sheep')
  const grown = sheep.filter((a) => !(a.b > 0 && t0 < a.b + GROW_MS))
  const shorn = (a: { j: number; sh: number }): boolean => a.sh > 0 && (!grass || t0 < regrowAt(f.seed, a.j, a.sh))
  const coat = (a: { c: string | null; j: number; sh: number }): string => (a.c ?? 'white')
  const who = (a: { h: number; j: number; x: number; f: number; k: string; c: string | null; sh: number }) => ({ h: a.h, j: a.j, x: a.x, f: a.f, k: a.k, coat: coat(a) })
  const woolly = near(grown.filter((a) => !shorn(a)))
  if (count(inv, 'shears') > 0 && woolly.length) return v('shear', { a: who(woolly[0]!), n: 1 + Math.floor(r() * 3) })
  const white = woolly.filter((a) => coat(a) === 'white')
  const spareFlower = count(inv, 'poppy') > (inv.pot === '' ? 1 : 0)
  if (white.length && !sheep.some((a) => coat(a) !== 'white') && (count(inv, 'redDye') > 0 || spareFlower)) return v('dye', { a: who(white[0]!), craft: !count(inv, 'redDye'), dyes: Math.max(1, count(inv, 'redDye')) })
  const bred = inv.herd?.bred ?? null
  if (grown.length >= 2 && sheep.length < SHEEP_MAX && count(inv, 'wheat') >= 2 && (bred === null || t0 >= bred + BRED_MS) && Number.isFinite(lambX)) {
    const [a, b] = near(grown)
    return v('breed', { a: who(a!), b: who(b!), lamb: lambColour(coat(a!), coat(b!), r()), lh: st.length - chicks })
  }
  const cow = st.map((a, h) => ({ ...a, h })).find((a) => a.k === 'cow')
  const wetDone = inv.wet !== null || !Number.isFinite(f.places.spots?.wet)
  if (cow && count(inv, 'bucket') > 0 && wetDone && count(inv, 'milkBucket') < 3) return v('milk', { a: who(cow) })
  // (card 31: a spare egg thrown at the free ground right of his chickens while they, chicks counted, are
  // fewer than 3; one egg kept while a cake is still to be made (his world has a cow for its milk); 1 in 8 a chick, 1 in 32
  // of those four, as many as there are spots left)
  const flock = st.filter((a) => a.k === 'chicken').length
  const keep = cow && Number.isFinite(f.places.spots?.cake) && inv.cake === null && !count(inv, 'cake') ? 1 : 0
  if (Array.isArray(chickXs) && chickXs.length > chicks && flock > 0 && flock < CHICKEN_MAX && count(inv, 'egg') > keep) {
    const spots = chickXs.slice(chicks)
    const n = r() < CHICK_ODDS ? Math.min(spots.length, r() < CHICK_FOUR ? 4 : 1) : 0
    return v('egg', { spots, chicks: n, lh: st.length, left: count(inv, 'egg') - 1 })
  }
  return v('wait')
}
/** (card 31): the eggs his chickens laid (look/idle.js eggLays) that his stroll brought him within a block
 *  of (look/walk.js passBy, as the look draws them) between from and to, before they were gone (5 minutes);
 *  the chickens grown from his chicks lay too, from 20 minutes after they hatched (inv: his herd). Pure. */
export function eggsPicked(l: { walk?: Walk | null; strollFrom?: number | null }, places: Places | null, from: number, to: number, g: GroundFacts, seed: string, inv: Inv | null = null): number {
  const list = places?.spots?.herd
  if (!places || !Array.isArray(list) || !(to > from)) return 0
  let n = 0
  for (const c of layersOf(inv, list, places.spots?.lamb, places.spots?.chicks)) {
    for (const T of eggLays(seed, c.j, Math.max(from - DESPAWN_MS - 1000, c.from), to)) {
      const tp = passBy(l.walk, l.strollFrom, places, g, c.x - c.f * 2, T + 500, T + DESPAWN_MS)
      if (tp !== null && tp > from && tp <= to) n++
    }
  }
  return n
}
// ---------- building and night (cards 34 to 43) ----------
type V6 = (act: string, p?: Record<string, unknown>) => Visit
/** The window's places of the building and night cards (look/world.js places.spots.six), or null (the band: none). */
const sixOf = (f: VisitFacts): NonNullable<NonNullable<Places['spots']>['six']> | null => f.places.spots?.six ?? null
/** Is his world getting dark or dark at t (its sky as his pictures show it: places.sky, look/hud.js skySpans)? */
const darkAt = (f: VisitFacts, t: number): boolean => nightAt(f.places, t) || duskAt(f.places, t)
/** His torches by his places (card 38): 1 his house's wall, 2 by his farm, 4 by his trench, where the window has them. */
function torchSpots(f: VisitFacts): { bit: number; at: string; cell?: [number, number] }[] {
  const six = sixOf(f)
  if (!six) return []
  const out: { bit: number; at: string; cell?: [number, number] }[] = []
  const wc = six.wall ? wallTorchSpot(six.wall.cells) : null
  if (wc) out.push({ bit: 1, at: 'house', cell: wc })
  if (six.torch && Number.isFinite(six.torch.farm)) out.push({ bit: 2, at: 'farm' })
  if (six.torch && Number.isFinite(six.torch.trench)) out.push({ bit: 4, at: 'trench' })
  return out
}
/** Does his world grow pumpkins (his patch: card 15)? A jack o'lantern needs one. */
const pumpkinWorld = (f: VisitFacts): boolean => !!f.places.spots?.patch
/** The torches still wanted: the dusk ones not yet put by his places, one for his lantern and one for his jack o'lantern
 *  while they are not made (each where the window has its place). Pure. */
export function torchesWanted(inv: Inv, f: VisitFacts): number {
  const six = sixOf(f)
  if (!six) return 0
  let n = torchSpots(f).filter((q) => !((inv.torches ?? 0) & q.bit)).length
  if (Number.isFinite(six.lamp) && inv.lamp === null && !count(inv, 'lantern')) n++
  if (Number.isFinite(six.jack) && inv.jack === null && pumpkinWorld(f) && !count(inv, 'jackOLantern')) n++
  return n
}
/** The fences still wanted: his animals' fence's blocks without a post (where his world has animals), and his lantern's
 *  post (the first of them) while it stands nowhere. */
function fencesWanted(inv: Inv, f: VisitFacts): number {
  const six = sixOf(f)
  if (!six) return 0
  const cells = Array.isArray(six.fence) && f.places.spots?.herd?.length ? six.fence : []
  const posts = new Set(postsOf(inv, cells))
  let n = cells.filter((x) => !posts.has(x)).length
  if (Number.isFinite(six.lamp) && !inv.post && !posts.has(six.lamp!) && !cells.includes(six.lamp!)) n++
  return n
}
/** The ground a shovel flattens into a dirt path (minecraft.wiki Dirt Path: grass, dirt, podzol; not under snow or sand). */
const pathable = (top: string | undefined): boolean => /^(grassSide|podzolSide|dirt)$/.test(String(top ?? 'grassSide'))
/** at his craft corner: 'dark' his torch on his house's wall as it gets dark (card 38); 'iron' his iron sword
 *  (card 43, from 2 ingots he holds and a stick) and his lantern (card 42: an ingot made into nine nuggets, eight round a
 *  torch); 'hay' the hay bale of his signal fire (card 36, from 9 wheat, before his bread takes them); 'build' his jack o'lantern by his house's corner (card 39), the fences his animals' ground and his lantern's
 *  post want (card 35), a hay bale and a campfire for his signal fire (card 36), his painting (card 37, white wool from 4
 *  string first when he has no wool), his spyglass (card 41, 2 copper ingots and an amethyst shard), his dirt path toward
 *  his farm (card 34). Null: none of these now. Pure. */
function craft6(inv: Inv, t0: number, r: () => number, f: VisitFacts, v: V6, phase: 'dark' | 'hay' | 'iron' | 'build' | 'place'): Visit | null {
  const six = sixOf(f), wood = f.wood ?? null
  if (!six) return null
  if (phase === 'place') {
    // the dragon egg he took, placed as a block by his house: on the block right of its corner (on his jack o'lantern
    // when it stands there); the cobweb he cut placed where his roof's logs meet its corner log (look/idle.js webSpot)
    if (Number.isFinite(six.jack) && inv.dragon && Number.isFinite(inv.dragon.got) && !inv.dragon.at && count(inv, 'dragonEgg') > 0) return v('dragon', { on: inv.jack !== null ? 'jack' : 'ground' })
    if (six.web && !inv.web && count(inv, 'cobweb') > 0) return v('cobweb', { at: six.web.cell })
    // the holidays' snow golem: two snow blocks and a pumpkin of his patch, carved with his shears and broken with his axe
    const ax = bestTool(inv, 'axe')
    if (f.places.snow && Number.isFinite(six.jack) && !Number.isFinite(inv.snow?.g) && count(inv, 'snowBlock') >= 2 && count(inv, 'pumpkin') > 0 && count(inv, 'shears') > 0 && ax) return v('snowman', { axe: ax, busy: inv.jack !== null || !!inv.dragon?.at })
    return null
  }
  if (phase === 'dark') {
    const q = torchSpots(f).find((x) => x.at === 'house')
    return q && darkAt(f, t0) && count(inv, 'torch') > 0 && !((inv.torches ?? 0) & q.bit) ? v('torch', { at: 'house', cell: q.cell }) : null
  }
  if (phase === 'hay') return Number.isFinite(six.signal) && inv.signal === null && !count(inv, 'hayBale') && count(inv, 'wheat') >= 9 ? v('craft', { make: 'hayBale', n: 1 }) : null
  if (phase === 'iron') {
    if (!count(inv, 'ironSword') && count(inv, 'ironIngot') >= 2 && canMake(inv, 'stick', 1, wood)) return v('craft', { make: 'ironSword', n: 1 })
    if (Number.isFinite(six.lamp) && inv.lamp === null && !count(inv, 'lantern') && count(inv, 'ironIngot') >= 1 && count(inv, 'torch') >= 1) return v('craft', { make: 'lantern', n: 1, pre: 'ironNugget' })
    return null
  }
  // his jack o'lantern: a pumpkin of his patch, his shears to carve it, an axe to break it, a torch
  const axe = bestTool(inv, 'axe')
  if (Number.isFinite(six.jack) && inv.jack === null && inv.dragon?.at !== 'ground' && count(inv, 'pumpkin') > (golemWanted(inv, f) ? 1 : 0) && count(inv, 'shears') > 0 && count(inv, 'torch') > 0 && axe) return v('jack', { axe })
  const fw = fencesWanted(inv, f)
  if (fw > count(inv, 'fence')) { const n = 3 * Math.ceil((fw - count(inv, 'fence')) / 3); if (canMake(inv, 'fence', n, wood)) return v('craft', { make: 'fence', n }) }
  if (Number.isFinite(six.signal) && inv.signal === null) {
    if (!count(inv, 'hayBale') && count(inv, 'wheat') >= 9) return v('craft', { make: 'hayBale', n: 1 })
    const fireFirst = Number.isFinite(f.places.spots?.fire) && inv.fire === null
    if (count(inv, 'hayBale') && !count(inv, 'campfire') && !fireFirst) { const c = campfireFrom(inv, wood); if (c) return v('craft', { make: 'campfire', n: 1, grid: campfireGrid(c.fuel, c.log) }) }
  }
  if (six.wall && !inv.painting) {
    const tq = torchSpots(f).find((x) => x.at === 'house')
    const at = paintingSpot(six.wall.cells, tq && tq.cell ? [tq.cell] : [])
    const wool = ['whiteWool', 'redWool', 'pinkWool'].find((id) => count(inv, id) > 0)
    if (at && wool && take(inv, 'stick', 8, wood)) return v('painting', { at, wool, v: PAINTINGS[Math.floor(r() * PAINTINGS.length)] })
    if (at && !wool && count(inv, 'string') >= 4) return v('craft', { make: 'whiteWool', n: 1 })
  }
  if (!count(inv, 'spyglass') && count(inv, 'copperIngot') >= 2 && count(inv, 'amethystShard') >= 1) return v('craft', { make: 'spyglass', n: 1, held: true })
  const shovel = bestTool(inv, 'shovel')
  if (Array.isArray(six.path) && six.path.length && !inv.path && shovel && pathable(f.places.top)) return v('path', { shovel, cells: six.path })
  return null
}
/** at his composter: first (as it gets dark) his torch by his farm (card 38); else his signal fire by his sign
 *  (card 36: a hay bale and a campfire he holds). Pure. */
function compost6(inv: Inv, t0: number, f: VisitFacts, v: V6, first: boolean): Visit | null {
  const six = sixOf(f)
  if (!six) return null
  if (first) return darkAt(f, t0) && count(inv, 'torch') > 0 && six.torch && !((inv.torches ?? 0) & 2) ? v('torch', { at: 'farm' }) : null
  return Number.isFinite(six.signal) && inv.signal === null && count(inv, 'hayBale') > 0 && count(inv, 'campfire') > 0 ? v('signal', {}) : null
}
/** (card 43): a zombie comes to him at night (one in two of his visits there [unsure: our rate; the game's
 *  zombies spawn in the dark round his lit places and come for him within 35 blocks]), once he holds his iron sword; in a
 *  desert its monster would mostly be a husk (not drawn): none there. What it drops: 0 to 2 rotten flesh, now and then its
 *  rare drop, and its 5 experience (look/idle.js orbFlight: counted in inv.xp as he takes the orbs). */
function zombieVisit(inv: Inv, t0: number, r: () => number, f: VisitFacts, v: V6): Visit | null {
  if (!nightAt(f.places, t0) || !count(inv, 'ironSword') || f.places.biome === 'desert') return null
  if (r() >= 0.5) return null
  // (its rare drop, rolled after its flesh: 1 in 40, an iron ingot, a carrot or a potato)
  const flesh = Math.floor(r() * 3)
  return v('zombie', { flesh, ...(r() < RARE_CHANCE ? { rare: ZOMBIE_RARE[Math.floor(r() * ZOMBIE_RARE.length)] } : {}) })
}
/** at his mine: as it gets dark his torch by his trench (card 38); at night a zombie where his world has no
 *  animals (card 43); his lantern on its post right of it (card 42: the post placed first unless his fence's stands). */
function mine6(inv: Inv, t0: number, r: () => number, f: VisitFacts, v: V6): Visit | null {
  const six = sixOf(f)
  if (!six) return null
  if (darkAt(f, t0) && count(inv, 'torch') > 0 && six.torch && !((inv.torches ?? 0) & 4)) return v('torch', { at: 'trench' })
  if (!f.places.spots?.herd?.length) { const z = zombieVisit(inv, t0, r, f, v); if (z) return z }
  if (Number.isFinite(six.lamp) && inv.lamp === null && count(inv, 'lantern') > 0) {
    const cells = Array.isArray(six.fence) && f.places.spots?.herd?.length ? six.fence : []
    const stands = inv.post || postsOf(inv, cells).includes(six.lamp!)
    if (stands || count(inv, 'fence') > 0) return v('lamp', { post: !stands })
  }
  return null
}
/** The holidays' snow lies on his ground and he has no snow golem yet: one pumpkin is for it. Pure. */
const golemWanted = (inv: Inv, f: VisitFacts): boolean => !!f.places.snow && !Number.isFinite(inv.snow?.g)
/** the holidays: the snow he takes at his animals' ground with his shovel, for his snow golem's two blocks: the layers
 *  nearest him first, not the first block's (his lantern's post). Null: no snow, no shovel, or he has enough. Pure. */
export function snowVisit(inv: Inv, t0: number, f: VisitFacts, v: V6): Visit | null {
  const shovel = bestTool(inv, 'shovel')
  if (!f.places.snow || !shovel || Number.isFinite(inv.snow?.g)) return null
  const have = count(inv, 'snowball'), blocks = count(inv, 'snowBlock'), want = SNOW_NEED - have - 4 * blocks
  if (blocks >= 2) return null
  const bare = new Set(snowGone(inv.snow, t0).map(([c]) => c))
  const cells = want > 0 ? Array.from({ length: 10 }, (_, i) => i + 1).filter((c) => !bare.has(c)).sort((a, b) => Math.abs(a - PEN_STAND - 0.4) - Math.abs(b - PEN_STAND - 0.4)).slice(0, want) : []
  const make = Math.min(2 - blocks, Math.floor((have + cells.length) / 4))
  return cells.length || make ? v('snow', { cells: cells.sort((a, b) => a - b), shovel, make }) : null
}
/** at his animals: a zombie at night (card 43), then the holidays' snow, then his fence round them (card 35: the posts he holds). */
function pen6(inv: Inv, t0: number, r: () => number, f: VisitFacts, v: V6): Visit | null {
  const six = sixOf(f)
  if (!six || !Number.isFinite(f.places.pen)) return null
  const z = zombieVisit(inv, t0, r, f, v)
  if (z) return z
  const sv = snowVisit(inv, t0, f, v)
  if (sv) return sv
  const cells = Array.isArray(six.fence) ? six.fence : []
  const posts = new Set(postsOf(inv, cells)), want = cells.filter((x) => !posts.has(x)).sort((a, b) => b - a)
  // (he places them right to left: as many as he holds, the rightmost first)
  const n = Math.min(want.length, count(inv, 'fence'))
  return n > 0 ? v('fence', { cells: want.slice(0, n), have: [...posts] }) : null
}
/** His best tool of a kind (the highest tier he holds), or undefined. */
const bestTool = (inv: Inv, kind: string): string | undefined => Object.keys(inv.items).filter((id) => id.startsWith(kind + '-')).sort((a, b) => (HARVEST[b.slice(kind.length + 1)] ?? 0) - (HARVEST[a.slice(kind.length + 1)] ?? 0))[0]
// ---------- the food cards ----------
/** card 21: the game's catch with no Luck of the Sea, outside open water (minecraft.wiki Fishing, Java): fish 85 and
 *  junk 10 by weight (treasure's 5 needs open water: a pool 5 blocks wide round the bobber; his pond is 4: never); fish:
 *  raw cod 60, raw salmon 25, pufferfish 13, tropical fish 2; junk: lily pad 17, bone, bowl, leather, leather boots,
 *  rotten flesh, tripwire hook and water bottle 10 each, stick 5, string 5, fishing rod 2, ink sac 1 (10 of them). */
export const FISH: readonly [string, number][] = [['cod', 60], ['salmon', 25], ['pufferfish', 13], ['tropicalFish', 2]]
export const JUNK: readonly [string, number, number][] = [['lilyPad', 17, 1], ['bone', 10, 1], ['bowl', 10, 1], ['leather', 10, 1], ['leatherBoots', 10, 1], ['rottenFlesh', 10, 1], ['tripwireHook', 10, 1], ['waterBottle', 10, 1], ['stick', 5, 1], ['string', 5, 1], ['fishingRod', 2, 1], ['inkSac', 1, 10]]
/** One catch [item, how many], rolled with r. Pure. */
export function fishCatch(r: () => number): [string, number] {
  const pick = (list: readonly (readonly [string, number, number?])[]): [string, number] => {
    let x = r() * list.reduce((a, q) => a + q[1], 0)
    for (const q of list) { x -= q[1]; if (x < 0) return [q[0], q[2] ?? 1] }
    const q = list[list.length - 1]!
    return [q[0], q[2] ?? 1]
  }
  return r() * 95 < 85 ? pick(FISH) : pick(JUNK)
}
/** His hunger and saturation at a world's start (the game's: 20 and 5; minecraft.wiki Food). */
export const FOOD0: Readonly<{ h: number; s: number }> = { h: 20, s: 5 }
const foodOf = (inv: Inv): { h: number; s: number } => inv.food ?? { ...FOOD0 }
/** The food he eats first when he is hungry: the most saturation, then the most hunger points (look/items.js FOOD, the
 *  game's values); never a pufferfish (poison) or rotten flesh (the Hunger effect); his golden apple he keeps for its
 *  effects (card 19 eats one at the table); a cake is eaten where it stands (card 20). */
export const EATS: readonly string[] = Object.keys(FOOD).filter((id) => !['pufferfish', 'rottenFlesh', 'goldenApple', 'cakeSlice'].includes(id))
  .sort((a, b) => FOOD[b]![1] - FOOD[a]![1] || FOOD[b]![0] - FOOD[a]![0] || (a < b ? -1 : 1))
/** His hunger and saturation after eating a food: hunger up to 20, saturation up to his hunger (the game's). Pure. */
export function fedBy(f: { h: number; s: number }, id: string): { h: number; s: number } {
  const [h, s] = FOOD[id] ?? [0, 0]
  const nh = Math.min(20, f.h + h)
  return { h: nh, s: Math.min(nh, Math.round((f.s + s) * 100) / 100) }
}
/** card 17: a campfire made from what he has (3 sticks, made from planks when he must; his coal, else charcoal; 3
 *  logs of one wood he holds, his session's first), at his table, or null. Pure. */
export function campfireFrom(inv: Inv, wood?: string | null): { inv: Inv; fuel: string; log: string } | null {
  const fuel = count(inv, 'coal') > 0 ? 'coal' : count(inv, 'charcoal') > 0 ? 'charcoal' : null
  if (!fuel || !inv.table) return null
  const log = [logOf(wood), ...Object.values(LOG_OF)].find((l) => count(inv, l) >= 3)
  if (!log) return null
  const t = take(withItem(withItem(inv, fuel, -1), log, -3), 'stick', 3, wood)
  return t && { inv: withItem(t, 'campfire', 1), fuel, log }
}
// ---------- mining and smelting ----------
/** The coal or charcoal still wanted: his campfire's piece, where the window has its place and he has none yet (card 17),
 *  and his first torches' (card 24). Pure. */
function coalWants(inv: Inv, f: VisitFacts): number {
  return (fireWanted(inv, f) ? 1 : 0) + (count(inv, 'torch') < Math.max(1, torchesWanted(inv, f)) ? 1 : 0)
}
const fireWanted = (inv: Inv, f: VisitFacts): boolean => Number.isFinite(f.places.spots?.fire) && inv.fire === null && !count(inv, 'campfire')
/** The fuel for n items in his furnace, from what he holds (minecraft.wiki Fuel): coal, then charcoal (8 items a piece),
 *  keeping `keep` pieces of them for what wants one (coalWants); then planks of any wood, then logs (1.5 items each),
 *  never the input itself nor what `hold` keeps (his campfire's 3 logs). { fuel, f: its pieces, n: the items it smelts,
 *  fewer when he has too little }, or null. Pure. */
function fuelFor(inv: Inv, n: number, input: string, keep: number, hold: Readonly<Record<string, number>>, wood: string | null): { fuel: string; f: number; n: number } | null {
  let k = keep
  for (const id of ['coal', 'charcoal']) {
    const have = count(inv, id) - k
    k = Math.max(0, -have)
    if (have > 0) { const p = Math.min(have, Math.ceil(n / 8)); return { fuel: id, f: p, n: Math.min(n, p * 8) } }
  }
  for (const id of [...new Set([planksOf(wood), ...ALL_PLANKS, logOf(wood), ...Object.values(LOG_OF)])]) {
    const have = count(inv, id) - (id === input ? n : 0) - (hold[id] ?? 0)
    if (have > 0) { const p = Math.min(have, Math.ceil(n / 1.5)); return { fuel: id, f: p, n: Math.min(n, Math.floor(p * 1.5)) } }
  }
  return null
}
/** What he puts in his furnace (cards 23 to 26), from what he holds, in this order: his raw iron, raw gold and raw copper
 *  (a stack at most); a log for charcoal while his campfire and his first torches want coal or charcoal he lacks (his
 *  campfire's 3 logs kept); his clay balls while he has no flower pot (card 25); sand for the glass his house still needs
 *  (card 26: places.glass). With its fuel (fuelFor), or null. Pure. */
export function smeltLoad(inv: Inv, f: VisitFacts, _t0: number): { in: string; n: number; fuel: string; f: number } | null {
  const wood = f.wood ?? null, want = coalWants(inv, f), have = count(inv, 'coal') + count(inv, 'charcoal'), keep = Math.min(have, want)
  const fireLog = fireWanted(inv, f) ? [logOf(wood), ...Object.values(LOG_OF)].find((l) => count(inv, l) >= 3) ?? null : null
  const hold: Record<string, number> = fireLog ? { [fireLog]: 3 } : {}
  const cands: [string, number][] = []
  for (const id of ['rawIron', 'rawGold', 'rawCopper']) if (count(inv, id) > 0) cands.push([id, Math.min(64, count(inv, id))])
  if (want > have) {
    const log = [logOf(wood), ...Object.values(LOG_OF)].find((l) => count(inv, l) - (hold[l] ?? 0) > 0)
    if (log) cands.push([log, Math.min(want - have, count(inv, log) - (hold[log] ?? 0))])
  }
  if (inv.pot === null && !count(inv, 'flowerPot') && count(inv, 'brick') < 3 && count(inv, 'clayBall') > 0) cands.push(['clayBall', count(inv, 'clayBall')])
  const glass = Math.max(0, (f.places.glass ?? 0) - count(inv, 'glass'))
  const sand = ['sand', 'redSand'].find((id) => count(inv, id) > 0)
  if (glass > 0 && sand) cands.push([sand, Math.min(glass, count(inv, sand))])
  for (const [id, n] of cands) { const fu = fuelFor(inv, n, id, keep, hold, wood); if (fu && fu.n > 0) return { in: id, n: fu.n, fuel: fu.fuel, f: fu.f } }
  return null
}
/** card 10: what he covers his farm's water with so his walks go on over it: a lily pad he holds (fishing's
 *  junk), else a slab he holds (its upper half: the water stays under it and still hydrates, the game's waterlogged
 *  slab), else null. Pure. */
export function coverOf(inv: Inv): string | null {
  return count(inv, 'lilyPad') > 0 ? 'lilyPad' : count(inv, 'slab') > 0 ? 'slab' : null
}
/** card 10: his water poured beside his farm, where the window has the cell for it (spots.wet: two blocks
 *  right of his crops, past the composter; within 4 blocks of both, as the game's farmland wants), with his bucket of
 *  water, his shovel for the grass block there, and a cover: its parameters, or null. Pure. */
function waterVisit(inv: Inv, f: VisitFacts): Record<string, unknown> | null {
  if (!Number.isFinite(f.places.spots?.wet) || inv.wet !== null || !count(inv, 'waterBucket')) return null
  const shovel = bestTool(inv, 'shovel'), cover = coverOf(inv)
  return shovel && cover ? { shovel, cover } : null
}
/** The coal or charcoal his first torches take (card 24): charcoal first (the page's), then coal; never the piece his
 *  campfire still wants (campfireFrom takes coal first). Pure. */
function torchFuel(inv: Inv, f: VisitFacts, _t0: number): string | null {
  const fire = fireWanted(inv, f) ? 1 : 0, coal = count(inv, 'coal'), ch = count(inv, 'charcoal')
  if (coal + ch - fire < 1) return null
  return ch - (coal ? 0 : fire) > 0 ? 'charcoal' : 'coal'
}
/** card 17: the cooked food lying by his campfire is his once his stroll brings him within a block of it (look/walk.js
 *  passBy, as the look draws it), or gone after 5 minutes there; counted up to `to`. Pure. */
function pickFire(inv: Inv, l: { walk?: Walk | null; strollFrom?: number | null }, places: Places | null, to: number, g: GroundFacts): Inv {
  const fx = places?.spots?.fire
  if (!inv.fire || !inv.fire.at.length || !places || !Number.isFinite(fx)) return inv
  let cur = inv
  const keep: [number, string][] = []
  for (const [t, id] of inv.fire.at) {
    const pop = t + COOK_MS
    if (pop + 500 > to) { keep.push([t, id]); continue }
    const tp = passBy(l.walk, l.strollFrom, places, g, fx! + 4, pop + 500, Math.min(to, pop + DESPAWN_MS))
    if (tp !== null) { const c = COOKED[id] ?? id; if (isItem(c)) cur = withItem(cur, c, 1) }
    else if (to < pop + DESPAWN_MS) keep.push([t, id])
  }
  return { ...cur, fire: { at: keep } }
}
/** The seeds a ripe crop drops: 1, and 3 more tries at 4 in 7 each (minecraft.wiki: Wheat Seeds, 1 to 4, 2 5/7 on average). */
const seedRoll = (r: () => number): number => 1 + [0, 1, 2].filter(() => r() < 4 / 7).length
/** The bone meal he can spare for crops and grass: all of it, unless a sapling of his is growing or waits to be planted
 *  (card 2: the tree comes first). Pure. */
export function boneSpare(inv: Inv, wood: string | null, t: number): number {
  const n = count(inv, 'boneMeal')
  if (!n || !wood || wood === 'cactus') return n
  const s = treeState(inv.tree, wood, t, inv.planted, inv.boost)
  if (s.grown) return n
  return s.bare && !count(inv, SAPLING_OF[wood] ?? 'sapling') ? n : 0
}
/** Bone meal on young crops (stages st): each use grows one 2 to 5 stages (rolled), the nearest unripe crop first, until
 *  all are ripe or `spare` (4 at most a visit) is used: [crop, stages] each. */
function boneUses(st: number[], spare: number, r: () => number): [number, number][] {
  const s = st.slice(), out: [number, number][] = []
  for (let i = s.length - 1; i >= 0; i--) while (s[i]! < 7 && out.length < Math.min(spare, 4)) { const k = BONE_CROP[0] + Math.floor(r() * (BONE_CROP[1] - BONE_CROP[0] + 1)); s[i] = Math.min(7, s[i]! + k); out.push([i, k]) }
  return out
}
/** cards 16, 8, 11, 9, 13 and 12 at the garden by the house (window only; places.spots.garden: look/world.js), in
 *  that order: his spruce world's berry bush, ripe; the wheat he planted on G0, ripe, or young with spare bone meal; G0
 *  tilled and seeded with his hoe (a grass biome, a seed in hand); a flower he holds, or picks, planted on G1 when it has
 *  none; his spare bone meal on G1's bare grass. Null where there is no garden. Pure. */
function gardenVisit(inv: Inv, t0: number, r: () => number, f: VisitFacts, v: (act: string, p?: Record<string, unknown>) => Visit): Visit | null {
  const G = f.places.spots?.garden
  if (!G || !Number.isFinite(f.places.garden)) return null
  const gd = inv.garden ?? {}, spare = boneSpare(inv, f.wood ?? null, t0)
  // card 15: his pumpkin patch left of his tree (a till world's): the world's wild pumpkin broken with his
  // axe and made into 4 seeds; a seed planted on the stem's cell, tilled with his hoe; a pumpkin his stem set, broken
  // with his axe (his bone meal on the stem comes after the garden's wheat, below)
  const PT = f.places.spots?.patch, pk = inv.patch
  if (PT) {
    const axe = bestTool(inv, 'axe'), hoe = bestTool(inv, 'hoe'), st = stemState(pk, t0)
    if ((!pk || pk.wild == null) && axe) return v('wildpumpkin', { axe, ...(golemWanted(inv, f) ? { keep: true } : {}) })
    if (pk && pk.wild != null && !Number.isFinite(pk.t) && hoe && count(inv, 'pumpkinSeeds') > 0) return v('stem', { hoe, left: count(inv, 'pumpkinSeeds') - 1 })
    if (st && st.grown && axe) return v('pumpkin', { axe, side: pumpkinSideOf(f.seed, st.at) })
  }
  if (G.bush) { if (bushStage(inv.bush, t0) >= 3) return v('berries', { n: 2 + (r() < 0.5 ? 1 : 0) }) }
  else if (gd.g0) {
    const s = wheatStage(gd.g0.t, t0, gd.g0.b, WHEAT_DRY_MS)
    if (s >= 7) { const d = seedRoll(r); return v('harvest', { at: 'g0', drops: [d], seeds: count(inv, 'wheatSeeds'), left: count(inv, 'wheatSeeds') + d - 1 }) }
    const uses = boneUses([s], spare, r)
    if (uses.length) return v('bonewheat', { at: 'g0', st: [s], uses, left: count(inv, 'boneMeal') - uses.length })
  }
  // (card 15: his spare bone meal on his young pumpkin stem, 2 to 5 stages a use)
  const ps = PT ? stemState(pk, t0) : null
  if (ps && ps.age < 7 && spare) {
    const uses = boneUses([ps.age], spare, r).map(([, k]) => k)
    return v('bonestem', { age: ps.age, uses, left: count(inv, 'boneMeal') - uses.length })
  }
  if (!G.bush && !gd.g0 && G.till && count(inv, 'wheatSeeds') > 0) {
    const hoe = Object.keys(inv.items).filter((id) => /^hoe-/.test(id)).sort((a, b) => (HARVEST[b.slice(4)] ?? 0) - (HARVEST[a.slice(4)] ?? 0))[0]
    if (hoe) return v('till', { at: 'g0', hoe, left: count(inv, 'wheatSeeds') - 1 })
  }
  const g1 = gd.g1 !== undefined ? gd.g1 : G.w1 ?? ''
  if (!FLOWERS.includes(g1)) {
    const held = FLOWERS.find((id) => count(inv, id) > 0)
    const was = g1 || null
    if (held) return v('garden', { plant: held, was, left: count(inv, held) - 1 })
    // (one bone meal brought up on his tree stand's cell, else the nearest wild one of the near ground he has not picked)
    const sF = gd.s && FLOWERS.includes(gd.s) ? [G.s, gd.s, 's'] : null
    const w = G.wild.filter(([x, n]) => FLOWERS.includes(n) && !(inv.picked ?? []).includes(x)).sort((a, b) => Math.abs(a[0] - G.g1) - Math.abs(b[0] - G.g1))[0]
    const from = sF ?? (w ? [w[0], w[1], 'w'] : null)
    if (from) return v('garden', { plant: from[1], from, was, left: count(inv, String(from[1])) })
  }
  if (spare && G.flowers.length && g1 === '') {
    // the cells round it that are bare grass: G1 always comes up, his tree stand's cell most times (G0 is kept for his
    // wheat: a hoe needs air over the grass); a flower 1 in 8
    const cells: number[] = [G.g1, ...(!gd.s ? [G.s] : [])]
    const plants: [number, string][] = []
    cells.forEach((x, i) => { if (i && r() >= BONE_NEAR) return; plants.push([x, r() < BONE_FLOWER ? G.flowers[Math.floor(r() * G.flowers.length)]! : 'shortGrass']) })
    const pick = plants.find(([x, n]) => x !== G.g1 && FLOWERS.includes(n)) ?? null
    return v('flowers', { plants, pick, left: count(inv, 'boneMeal') - 1 })
  }
  return v('wait')
}
/** A change of a visit (look/idle.js ops) made at t: what it takes from him he must still have then (nothing from the
 *  air: a change he can no longer afford is left out). Pure. */
export function applyOp(inv: Inv, op: VisitOp & { farm?: boolean; cactus?: boolean }, vis: Visit, t: number, f: VisitFacts): Inv {
  const p = (vis.p ?? {}) as { uses?: number[]; grows?: boolean; feed?: [string, number][]; level?: number; ready?: boolean; place?: boolean }
  const wood = f.wood ?? null
  let cur = inv
  if (op.felled) cur = { ...cur, tree: t, planted: null, boost: 0 }
  // (a far tree felled for a sapling; its logs and drops are the give at the visit's end)
  if (op.far) cur = { ...cur, far: (cur.far ?? 0) + 1 }
  if (op.give) for (const [id, n] of op.give) if (isItem(id)) cur = withItem(cur, id, n)
  if (op.plant !== undefined) {
    if (op.plant) { const sap = SAPLING_OF[String(wood)] ?? 'sapling'; if (!count(cur, sap)) return cur; cur = { ...withItem(cur, sap, -1), planted: t, boost: 0 } }
    const uses = (p.uses ?? []).slice(0, count(cur, 'boneMeal'))
    cur = withItem(cur, 'boneMeal', -uses.length)
    const boost = cur.boost + uses.reduce((a, b) => a + b, 0)
    cur = boost >= 2 && uses.length === (p.uses ?? []).length && p.grows ? withGrownNest({ ...cur, tree: null, planted: null, boost: 0, grownAt: vis.t0 }, wood, f.seed) : { ...cur, boost: Math.min(2, boost) }
  }
  if (op.table && !cur.table) { const w = takePlanks(cur, 4, wood, 0); if (w) cur = { ...w, table: true } }
  if (op.craft) cur = craftOp(cur, op, wood)
  if (op.chest) { const m = make(cur, 'chest', 1, wood); if (m) cur = { ...withItem(m, 'chest', -1), chest: {} } }
  if (op.store && cur.chest) {
    const chest = { ...cur.chest }
    for (const [id, n0] of op.store) {
      const n = Math.min(n0, count(cur, id))
      if (n <= 0 || slotsUsed({ ...chest, [id]: (chest[id] ?? 0) + n }) > 27) continue
      chest[id] = (chest[id] ?? 0) + n
      cur = withItem(cur, id, -n)
    }
    cur = { ...cur, chest }
  }
  if (op.compost) {
    if (p.place) { if (!count(cur, 'composter')) return cur; cur = { ...withItem(cur, 'composter', -1), compost: 0 } }
    if (cur.compost === null) return cur
    for (const [id] of p.feed ?? []) if (count(cur, id)) cur = withItem(cur, id, -1)
    cur = { ...cur, compost: p.level ?? cur.compost }
    if (p.ready) cur = withItem(cur, 'boneMeal', 1)
  }
  if (op.farm) cur = farm(cur, t, f.seed)
  if (op.cactus) cur = chop(cur, 'cactus', t, f.seed)
  return sixOp(nestOp(herdOp(smeltOp(foodOp(farmOp(cur, op, vis, t, f), op, t), op, t, wood), op, t, f), op, t, f), op, t, f)
}
/** the building and night cards' changes (applyOp), each only with what he holds then: his path's blocks
 *  (his shovel only), his fence's posts (the fences he holds), his signal fire (a hay bale and a campfire), his painting on
 *  his wall, a torch by one of his places, his jack o'lantern (a pumpkin and a torch; its 4 seeds his), his lantern's post
 *  (a fence) and the lantern on it. Pure. */
function sixOp(inv: Inv, op: VisitOp, t: number, f: VisitFacts): Inv {
  let cur = inv
  if (op.path && bestTool(cur, 'shovel')) cur = { ...cur, path: Math.max(cur.path ?? 0, op.path) }
  if (op.fence) { const k = Math.min(op.fence, count(cur, 'fence')); if (k > 0) cur = { ...withItem(cur, 'fence', -k), fence: (cur.fence ?? 0) + k } }
  if (op.signal && cur.signal === null && count(cur, 'hayBale') > 0 && count(cur, 'campfire') > 0) cur = { ...withItem(withItem(cur, 'hayBale', -1), 'campfire', -1), signal: t }
  if (op.painting && !cur.painting && count(cur, 'painting') > 0 && PAINTINGS.includes(op.painting[0])) cur = { ...withItem(cur, 'painting', -1), painting: [op.painting[0], op.painting[1], op.painting[2]] }
  if (op.torch) { const bit = { house: 1, farm: 2, trench: 4 }[op.torch] ?? 0; if (bit && !((cur.torches ?? 0) & bit) && count(cur, 'torch') > 0) cur = { ...withItem(cur, 'torch', -1), torches: (cur.torches ?? 0) | bit } }
  if (op.jack && cur.jack === null && count(cur, 'pumpkin') > 0 && count(cur, 'torch') > 0 && count(cur, 'shears') > 0) cur = { ...withItem(withItem(withItem(cur, 'pumpkin', -1), 'torch', -1), 'pumpkinSeeds', 4), jack: t }
  if (op.lamp === 'post' && !cur.post && count(cur, 'fence') > 0) cur = { ...withItem(cur, 'fence', -1), post: true }
  if (op.lamp === true && cur.lamp === null && count(cur, 'lantern') > 0) cur = { ...withItem(cur, 'lantern', -1), lamp: t }
  // (card 43: the experience of the orbs he took)
  if (op.xp && op.xp > 0) cur = { ...cur, xp: (cur.xp ?? 0) + Math.floor(op.xp) }
  // (his cobweb placed in his house's corner; the dragon egg taken (its item is the visit's give), then placed)
  if (op.web && !cur.web && count(cur, 'cobweb') > 0) cur = { ...withItem(cur, 'cobweb', -1), web: [op.web[0], op.web[1]] }
  if (op.dragon === 'got' && cur.dragon && !Number.isFinite(cur.dragon.got)) cur = { ...cur, dragon: { ...cur.dragon, got: t } }
  if ((op.dragon === 'ground' || op.dragon === 'jack') && cur.dragon && Number.isFinite(cur.dragon.got) && !cur.dragon.at && count(cur, 'dragonEgg') > 0) cur = { ...withItem(cur, 'dragonEgg', -1), dragon: { ...cur.dragon, at: op.dragon } }
  // (the holidays: snow taken off a cell, the ones that lie again forgotten; his snow golem built: two snow blocks and a
  // pumpkin, whose carving gave four seeds)
  if (op.snow && bestTool(cur, 'shovel')) { const now = op.snow; cur = { ...cur, snow: { d: [...snowGone(cur.snow, t).filter(([c]) => !now.includes(c)), ...now.map((c): [number, number] => [c, t])], g: cur.snow?.g ?? null } } }
  if (op.snowman && !Number.isFinite(cur.snow?.g) && count(cur, 'snowBlock') >= 2 && count(cur, 'pumpkin') > 0 && count(cur, 'shears') > 0) cur = { ...withItem(withItem(withItem(cur, 'snowBlock', -2), 'pumpkin', -1), 'pumpkinSeeds', 4), snow: { d: cur.snow?.d ?? [], g: t } }
  return cur
}
/** card 32: his campfire placed under his bee nest; its honey taken with a glass bottle (a bottle of honey)
 *  or his shears, back to 0, only while its smoke is under it and it is full (nothing from the air). Pure. */
function nestOp(inv: Inv, op: VisitOp, t: number, f: VisitFacts): Inv {
  if (!op.nestfire && !op.honey) return inv
  const nest = nestOf(inv, f.seed, f.wood ?? null, f.places.biome)
  if (!nest) return inv
  if (op.nestfire && !nest.fire && count(inv, 'campfire') > 0) return { ...withItem(inv, 'campfire', -1), nest: { ...nest, fire: true } }
  if (op.honey && nest.fire && honeyLevel(nest, t) >= 5) {
    if (op.honey === 'glassBottle' && count(inv, 'glassBottle') > 0) return { ...withItem(withItem(inv, 'glassBottle', -1), 'honeyBottle', 1), nest: { ...nest, t } }
    if (op.honey === 'shears' && count(inv, 'shears') > 0) return { ...inv, nest: { ...nest, t } }
  }
  return inv
}
/** the animal cards' changes (applyOp), each only with what he holds then: a sheep shorn (his shears), dyed
 *  red (a red dye from him), his cow milked (an empty bucket in, a milk bucket out), wheat fed, the lamb born (three sheep
 *  at most; his pair rests from then); leftovers (card 31): an egg out of his hand as he throws it, the chicks that
 *  hatched where it broke (as many as there are spots for). His herd as his world spawned it until the first change. Pure. */
function herdOp(inv: Inv, op: VisitOp, t: number, f: VisitFacts): Inv {
  if (typeof op.shear !== 'number' && typeof op.dye !== 'number' && !op.milk && !op.feed && !op.lamb && !op.egg && !op.hatch) return inv
  if (op.egg) return count(inv, 'egg') > 0 ? withItem(inv, 'egg', -1) : inv
  const list = f.places.spots?.herd ?? []
  const herd: Herd = inv.herd ? { s: inv.herd.s.map((q) => [q[0], q[1], q[2]] as [string, number, number]), bred: inv.herd.bred, ...(inv.herd.c ? { c: inv.herd.c.slice() } : {}) } : { s: list.filter(([k]) => k === 'sheep').map(() => ['white', 0, 0] as [string, number, number]), bred: null }
  if (op.hatch && op.hatch > 0) { const c = herd.c ?? []; for (let k = 0; k < op.hatch && c.length < CHICK_SPOTS.length; k++) c.push(t); herd.c = c }
  let cur = inv
  if (typeof op.shear === 'number' && herd.s[op.shear] && count(cur, 'shears') > 0) herd.s[op.shear]![1] = t
  if (typeof op.dye === 'number' && herd.s[op.dye] && count(cur, 'redDye') > 0) { herd.s[op.dye]![0] = 'red'; cur = withItem(cur, 'redDye', -1) }
  if (op.milk && count(cur, 'bucket') > 0) cur = withItem(withItem(cur, 'bucket', -1), 'milkBucket', 1)
  if (op.feed && count(cur, 'wheat') > 0) cur = withItem(cur, 'wheat', -Math.min(op.feed, count(cur, 'wheat')))
  if (op.lamb && herd.s.length < SHEEP_MAX) { herd.s.push([['white', 'red', 'pink'].includes(op.lamb) ? op.lamb : 'white', 0, t]); herd.bred = t }
  return { ...cur, herd }
}
/** the mining and smelting cards' changes (applyOp), each only with what he holds then: his mine's tunnel and
 *  cover (what its blocks dropped is op.give; the stone it mined moves his trench's ore rolls on), the furnace placed, its
 *  output taken once done, a load put in with its fuel, four torches from a coal or charcoal and a stick, the flower pot
 *  placed on his table and a flower planted in it, the pond's floor cells dug. Pure. */
function smeltOp(inv: Inv, op: VisitOp, t: number, wood: string | null): Inv {
  let cur = inv
  if (op.mine !== undefined) {
    const cv = op.cover || 'dirt', k = Math.min(3, count(cur, cv))
    cur = { ...withItem(cur, cv, -k), mine: { n: Math.max(0, Math.min(MINE_MAX, op.mine)), c: t, cover: cv }, dug: cur.dug + Math.max(0, op.dug ?? 0) }
  }
  if (op.furnace && !cur.furnace && count(cur, 'furnace') > 0) cur = { ...withItem(cur, 'furnace', -1), furnace: true }
  const sm = cur.smelt
  if (op.take && sm && sm.t + sm.n * SMELT_MS <= t) { const out = smeltOf(sm.id); cur = { ...(out && isItem(out) ? withItem(cur, out, sm.n) : cur), smelt: null } }
  if (op.smelt && cur.furnace && !cur.smelt) {
    const [id, n, fuel, p] = op.smelt
    if (n > 0 && p > 0 && count(cur, id) >= n && count(cur, fuel) >= p + (fuel === id ? n : 0)) cur = { ...withItem(withItem(cur, id, -n), fuel, -p), smelt: { t, id, n, fuel, f: p } }
  }
  if (op.torches && count(cur, op.torches) > 0) { const s = take(cur, 'stick', 1, wood); if (s) cur = withItem(withItem(s, op.torches, -1), 'torch', 4) }
  if (op.pot && cur.pot === null && count(cur, 'flowerPot') > 0) cur = { ...withItem(cur, 'flowerPot', -1), pot: '' }
  if (op.potplant && cur.pot === '' && count(cur, op.potplant) > 0) cur = { ...withItem(cur, op.potplant, -1), pot: op.potplant }
  if (op.floor) cur = { ...cur, floor: op.floor.reduce((a, i) => a | (1 << i), cur.floor ?? 0) }
  // (card 10: his empty bucket filled at the pond; poured into the hole beside his farm, empty again, and covered)
  if (op.fill && count(cur, 'bucket') > 0) cur = withItem(withItem(cur, 'bucket', -1), 'waterBucket', 1)
  if (op.water && cur.wet === null && count(cur, 'waterBucket') > 0 && count(cur, op.water) > 0) cur = { ...withItem(withItem(withItem(cur, 'waterBucket', -1), 'bucket', 1), op.water, -1), wet: { at: t, cover: op.water } }
  return cur
}
/** A craft of a visit (applyOp): by the game's recipes from what he has (made on the way when he must), except the
 *  campfire (campfireFrom), a craft from what he holds only (op.held: the golden apple's gold is smelted on a visit of its
 *  own, not on the way), and the cake, whose three buckets stay his. Pure. */
function craftOp(inv: Inv, op: VisitOp, wood: string | null): Inv {
  const id = op.craft!
  if (id === 'campfire') { const c = campfireFrom(inv, wood); return c ? c.inv : inv }
  // (card 37: a painting from eight sticks, made from planks when he must, round the wool he holds)
  if (id === 'painting') { const w = op.wool ?? 'whiteWool'; if (!/^(white|red|pink)Wool$/.test(w) || count(inv, w) < 1) return inv; const t = take(inv, 'stick', 8, wood); return t ? withItem(withItem(t, w, -1), 'painting', 1) : inv }
  if (op.held) {
    const r = RECIPES[id]
    if (!r || r.from.some(([x, q]) => count(inv, x) < q)) return inv
    let cur = inv
    for (const [x, q] of r.from) cur = withItem(cur, x, -q)
    return withItem(cur, id, r.make)
  }
  const m = make(inv, id, op.n ?? 1, wood)
  if (!m) return inv
  return id === 'cake' ? withItem(m, 'bucket', 3) : m
}
/** the food cards' changes (applyOp), each only with what he holds then: the campfire placed, a raw item put
 *  on it, a food eaten (the game's hunger and saturation), a cake placed and a slice of it eaten (only while he is not
 *  full), his pumpkin patch's changes. Pure. */
function foodOp(inv: Inv, op: VisitOp, t: number): Inv {
  let cur = inv
  if (op.fire && cur.fire === null && count(cur, 'campfire') > 0) cur = { ...withItem(cur, 'campfire', -1), fire: { at: [] } }
  if (op.cook && cur.fire && count(cur, op.cook) > 0) cur = { ...withItem(cur, op.cook, -1), fire: { at: [...cur.fire.at, [t, op.cook] as [number, string]].slice(-8) } }
  if (op.eat && count(cur, op.eat) > 0) cur = { ...withItem(withItem(cur, op.eat, -1), 'glassBottle', op.eat === 'honeyBottle' ? 1 : 0), food: fedBy(foodOf(cur), op.eat), ate: t, meal: op.eat }
  if (op.cake && cur.cake === null && count(cur, 'cake') > 0) cur = { ...withItem(cur, 'cake', -1), cake: 0 }
  if (op.slice && cur.cake !== null && foodOf(cur).h < 20) cur = { ...cur, cake: cur.cake + 1 >= 7 ? null : cur.cake + 1, food: fedBy(foodOf(cur), 'cakeSlice') }
  if (op.patch) {
    const pk: Patch = cur.patch ?? { b: 0 }
    if (op.patch === 'wild') cur = { ...cur, patch: { ...pk, wild: t } }
    else if (op.patch === 'plant' && !Number.isFinite(pk.t) && count(cur, 'pumpkinSeeds') > 0) cur = { ...withItem(cur, 'pumpkinSeeds', -1), patch: { ...pk, t, b: 0 } }
    else if (op.patch === 'harvest' && Number.isFinite(pk.t)) cur = { ...cur, patch: { ...pk, h: t } }
    else if (op.patch === 'bone' && Number.isFinite(pk.t)) {
      const uses = (Array.isArray(op.uses) ? (op.uses as unknown[]) : []).filter((k): k is number => typeof k === 'number').slice(0, count(cur, 'boneMeal'))
      cur = { ...withItem(cur, 'boneMeal', -uses.length), patch: { ...pk, b: Math.min(7, pk.b + uses.reduce((a, b) => a + b, 0)) } }
    }
  }
  return cur
}
/** the farm cards' changes (applyOp), each only with what he holds then. Pure. */
function farmOp(inv: Inv, op: VisitOp, vis: Visit, t: number, f: VisitFacts): Inv {
  const p = (vis.p ?? {}) as { drops?: number[]; uses?: [number, number][] }
  const G = f.places.spots?.garden
  let cur = inv
  const gset = (g: Garden): Inv => ({ ...cur, garden: { ...(cur.garden ?? {}), ...g } })
  // the farm seen the first time: its crop stands at stage 4 (as before)
  if (op.seen && cur.farm === null) cur = { ...cur, farm: t - (4 / 7) * FARM_DRY_MS, fboost: [0, 0] }
  if (op.harvest) {
    // card 8: a wheat and its seeds from each crop; a seed planted again on each
    const drops = (p.drops ?? []).slice(0, op.n ?? 1)
    cur = withItem(withItem(cur, 'wheat', drops.length), 'wheatSeeds', drops.reduce((a, b) => a + b, 0) - drops.length)
    cur = op.harvest === 'g0' ? gset({ g0: { t, b: 0 } }) : { ...cur, farm: t, fboost: [0, 0] }
  }
  if (op.bone) {
    const uses = (p.uses ?? []).slice(0, count(cur, 'boneMeal'))
    cur = withItem(cur, 'boneMeal', -uses.length)
    if (op.bone === 'g0') { const g0 = cur.garden?.g0; if (g0) cur = gset({ g0: { ...g0, b: g0.b + uses.reduce((a, [, k]) => a + k, 0) } }) }
    else { const fb = [0, 1].map((i) => (cur.fboost ?? [])[i] ?? 0); for (const [i, k] of uses) fb[i] = (fb[i] ?? 0) + k; cur = { ...cur, fboost: fb } }
  }
  // card 9: G0 tilled, a seed on it
  if (op.till && count(cur, 'wheatSeeds') > 0) cur = withItem(gset({ g0: { t, b: 0 } }), 'wheatSeeds', -1)
  if (op.berries) cur = { ...withItem(cur, 'sweetBerries', op.berries), bush: t }
  if (op.cane) cur = { ...withItem(cur, 'sugarCane', op.cane), cane: t }
  if (op.grow && G && count(cur, 'boneMeal') > 0) {
    // card 12: what came up round G1 stays; the flower he picked is his
    cur = withItem(cur, 'boneMeal', -1)
    const cell = (x: number): 'g1' | 's' | null => (x === G.g1 ? 'g1' : x === G.s ? 's' : null)
    for (const [x, n] of op.grow) { const c = cell(x); if (c) cur = gset({ [c]: n }) }
    if (op.pick) { const c = cell(op.pick[0]); if (c) cur = withItem(gset({ [c]: '' }), op.pick[1], 1) }
  }
  if (op.gplant && G) {
    // card 13: the flower picked first (one bone meal brought up, or a wild one), then planted on G1
    const fr = op.from
    if (fr && fr[2] === 's') cur = withItem(gset({ s: '' }), fr[1], 1)
    else if (fr) cur = { ...withItem(cur, fr[1], 1), picked: [...(cur.picked ?? []), fr[0]].slice(-64) }
    if (count(cur, op.gplant) > 0) cur = withItem(gset({ g1: op.gplant }), op.gplant, -1)
  }
  return cur
}
/** The plan of a visit as the hooks time it (look/idle.js visitPlan over the drawing's places), its ops with the
 *  legacy visits' own (the farm's swing at 1.5 s, the cactus at the stay's end). */
export function visitOps(vis: Visit, f: VisitFacts): { ms: number; ops: [number, VisitOp & { farm?: boolean; cactus?: boolean }][] } {
  if (vis.act === 'farm') return { ms: 9_000, ops: [[1_500, { farm: true }]] }
  if (vis.act === 'cactus') return { ms: 13_000, ops: [[12_900, { cactus: true }]] }
  const plan = visitPlan(vis, placeOf(f.places, vis.stop, { tier: f.tier, wood: f.wood }))
  return { ms: plan.ms, ops: plan.ops }
}
/** The visits of his stroll (look/walk.js) that START in [from, to): [when, the stop, the lap]. As the look draws them:
 *  from strollFrom, or from the start of time in a session with no walk yet. Pure. */
export function strollEvents(places: Places, walk: Walk | null | undefined, strollFrom: number | null | undefined, from: number, to: number, g?: GroundFacts | null, any = false): [number, string, number][] {
  if (walk && strollFrom == null) return []
  const origin = strollFrom ?? 0, a = Math.max(from, origin)
  if (!(to > a)) return []
  // over a dug trench his stroll is walked lap by lap (look/ground.js strollPlan): its first laps, then the one that repeats
  const s = strollFor(strollFrom != null ? walk : null, places, g, origin)
  if (!(s.D > 0)) return []
  const out: [number, string, number][] = []
  const STOPS = ['fish', 'farm', 'chop', 'craft', 'compost', 'garden', 'mine', 'pen']
  const visits = (legs: readonly Leg[], base: number, D: number | null, k0: number): void => {
    for (const L of legs) {
      if (!L.act || (!any && !STOPS.includes(L.act))) continue
      if (D === null) { const t = base + L.t1; if (t >= a && t < to) out.push([t, L.act, k0]); continue }
      for (let k = Math.max(0, Math.ceil((a - base - L.t1) / D)); out.length < 5_000; k++) {
        const t = base + k * D + L.t1
        if (t >= to) break
        out.push([t, L.act, k0 + k])
      }
    }
  }
  let base = origin, k0 = 0
  if (s.plan) for (const lap of s.plan.pre) { visits(lap.legs, base, null, k0++); base += lap.D }
  visits(s.legs, base, s.D, k0)
  return out.sort((x, y) => x[0] - y[0])
}
/** His stroll's gains from inv.counted up to `now` (pure), counted for as long as the look draws the stroll: its last
 *  drawing says whether it did (places.stroll: false when sleep took over, Motion is Still, or he had a job), and the
 *  band counts again at each drawing (noteSettled), so each stretch is counted by what was drawn then. Now each
 *  visit's activity is picked at its start from what he holds then (decideVisit) and kept (inv.visit) while it lasts;
 *  its changes are his at their moments. */
export function settle(inv: Inv, l: { walk?: Walk | null; strollFrom?: number | null; lastTurnEnd?: number | null }, places: Places | null, now: number, o: { still?: boolean; seed: string; wood?: string | null; tier?: string | null }): Inv {
  const wood = o.wood ?? (places as { wood?: string | null } | null)?.wood ?? null
  if (inv.counted === null || inv.counted >= now) return { ...grownBy(inv, now, wood, o.seed), counted: Math.max(inv.counted ?? now, now) }
  let cur = inv
  if (places && !o.still && (places as { stroll?: boolean }).stroll !== false) {
    const f: VisitFacts = { wood, seed: o.seed, tier: o.tier, places }
    const origin = l.strollFrom ?? (l.walk ? null : 0)
    let vis: StoredVisit | null = cur.visit && origin !== null && cur.visit.o === origin ? cur.visit : null
    const run = (v: StoredVisit, upto: number): StoredVisit => {
      const { ops } = visitOps(v, f)
      let done = v.done
      while (done < ops.length && v.t0 + ops[done]![0] <= upto) { cur = applyOp(cur, ops[done]![1], v, v.t0 + ops[done]![0], f); done++ }
      return { ...v, done }
    }
    if (vis) vis = run(vis, now)
    for (const [t0, stop, k] of strollEvents(places, l.walk, l.strollFrom, inv.counted, now, groundFacts(inv, o.tier))) {
      // (a visit still in progress when the next begins: its last changes are his first)
      if (vis) vis = run(vis, t0)
      cur = grownBy(cur, t0, wood, o.seed)
      const nv = origin === null ? null : decideVisit(cur, stop, t0, k, f)
      vis = nv ? run({ ...nv, o: origin!, done: 0 }, now) : null
    }
    const keep = vis && vis.t0 + visitOps(vis, f).ms > now ? vis : null
    cur = { ...cur, visit: keep }
  } else if (cur.visit) cur = { ...cur, visit: null }
  // (card 17: what his campfire cooked, taken as he passes it)
  cur = pickFire(cur, l, places, now, groundFacts(inv, o.tier))
  // (card 31: the eggs his chickens laid, taken as he passes them)
  if (places && !o.still && (places as { stroll?: boolean }).stroll !== false) { const eggs = eggsPicked(l, places, inv.counted, now, groundFacts(inv, o.tier), o.seed, cur); if (eggs) cur = withItem(cur, 'egg', eggs) }
  cur = grownBy(cur, now, wood, o.seed)
  // (the dragon egg appears on his mine's third block when his drawing reads Fable's week at 0 (the dragon is dead); the
  // game gives one egg only, the first dragon's)
  if (places && (places as { fable0?: boolean }).fable0 && !cur.dragon) cur = { ...cur, dragon: { t: now } }
  // (a cod or a harvest that does not fit in his 36 slots stays on the ground)
  return { ...fitGains(inv, cur), counted: now }
}
/** The next visit of his stroll after now (within 10 minutes), as his inventory will pick it when it begins: settle run
 *  ahead to its start (pure; nothing is kept). Null when there is none, or nothing to do there. */
export function nextVisit(inv: Inv, l: { walk?: Walk | null; strollFrom?: number | null }, places: Places, now: number, o: { still?: boolean; seed: string; wood?: string | null; tier?: string | null }): StoredVisit | null {
  if (o.still || (places as { stroll?: boolean }).stroll === false) return null
  const next = strollEvents(places, l.walk, l.strollFrom, now + 1, now + 600_000, groundFacts(inv, o.tier))[0]
  if (!next) return null
  // (only when it is his stroll's next stop: with a look or the range before it, the picture would hide
  // what that visit draws (his tree, his garden) without drawing it; the band is drawn again as the visit begins anyway)
  const stop = strollEvents(places, l.walk, l.strollFrom, now + 1, now + 600_000, groundFacts(inv, o.tier), true)[0]
  if (stop && stop[0] < next[0] - 1) return null
  const ahead = settle({ ...inv, counted: Math.min(inv.counted ?? now, now) }, l, places, next[0] + 1, o)
  return ahead.visit && Math.abs(ahead.visit.t0 - next[0]) < 1 ? ahead.visit : null
}
/** When the world drawn from this inventory changes by itself next (within `within` ms), so the band can be drawn again
 *  then: the next visit of his stroll begins (each picture holds only the visit in progress), the sapling (or the
 *  cactus) grows, the wheat reaches its next stage. Null when nothing does. Pure. */
export function nextWorldChange(inv: Inv, l: { walk?: Walk | null; strollFrom?: number | null }, places: Places | null, now: number, within: number, tier: string | null = null, seed = ''): number | null {
  const ts: number[] = []
  const wood = places ? (places as { wood?: string | null }).wood ?? null : null
  if (places && (places as { stroll?: boolean }).stroll) {
    const next = strollEvents(places, l.walk, l.strollFrom, now + 1, now + within, groundFacts(inv, tier))[0]
    if (next) ts.push(next[0] + 50)
  }
  if (inv.tree !== null) {
    const s = treeState(inv.tree, wood, now, inv.planted, inv.boost)
    if (!s.grown && !s.bare) ts.push(wood === 'cactus' ? inv.tree + (s.cactus ?? 1) * CACTUS_STEP_MS : s.at ?? inv.tree + TREE_GROW_MS)
  }
  const wetAt = wetAtOf(inv.wet)
  if (inv.farm !== null) { const st = farmStage(inv.farm, now, 0, wetAt); if (st < 7 && [0, 1].some((i) => farmStage(inv.farm, now, (inv.fboost ?? [])[i] ?? 0, wetAt) < 7)) ts.push(Math.ceil(farmAt(inv.farm, (st + 1) / 7, wetAt))) }
  // (card 10: his farmland turning moist by the water he poured)
  if (wetAt !== null) ts.push(wetAt)
  // (the window's: the garden's wheat on dry farmland, the berry bush, the sugar cane, each at its next stage)
  const sp = places ? places.spots : undefined
  const g0 = sp && sp.garden ? inv.garden?.g0 : undefined
  if (g0) { const st = wheatStage(g0.t, now, 0, WHEAT_DRY_MS); if (wheatStage(g0.t, now, g0.b, WHEAT_DRY_MS) < 7) ts.push(g0.t + Math.ceil(((st + 1) * WHEAT_DRY_MS) / 7)) }
  if (sp && sp.garden && sp.garden.bush && inv.bush !== null && bushStage(inv.bush, now) < 3) ts.push(inv.bush + bushStage(inv.bush, now) * BUSH_STEP_MS)
  if (sp && sp.cane && inv.cane !== null && caneHeight(inv.cane, now) < 3) ts.push(inv.cane + caneHeight(inv.cane, now) * CANE_STEP_MS)
  // (his campfire's food done, popping off, and gone if he never passed it; his pumpkin stem's next stage,
  // then its pumpkin)
  if (sp && Number.isFinite(sp.fire) && inv.fire) for (const [t] of inv.fire.at) ts.push(t + COOK_MS, t + COOK_MS + DESPAWN_MS)
  const ps = sp && sp.patch ? stemState(inv.patch, now) : null
  if (ps && inv.patch && Number.isFinite(inv.patch.t)) ts.push(ps.age < 7 ? inv.patch.t! + Math.ceil(((Math.floor((7 * (now - inv.patch.t!)) / STEM_GROW_MS) + 1) * STEM_GROW_MS) / 7) : ps.at)
  // (his furnace done, its front no longer lit; the grass back on his mine's dirt cover)
  if (sp && Number.isFinite(sp.furnace) && inv.smelt) ts.push(inv.smelt.t + inv.smelt.n * SMELT_MS)
  if (sp && Number.isFinite(sp.mine) && inv.mine && inv.mine.cover === 'dirt') for (const [c] of MINE_COVER) ts.push(coverGrass(c, inv.mine.c))
  // (card 32: his nest full of honey, its front then)
  const nst = sp && sp.nest ? nestOf(inv, seed, wood, places!.biome) : null
  if (nst) { const fa = honeyFullAt(nst); if (fa !== null) ts.push(fa) }
  // (a shorn sheep eating as its wool comes back, the grass it ate growing back, a lamb grown up, an egg laid)
  if (sp && Array.isArray(sp.herd)) {
    const grass = String(places!.top ?? 'grassSide') === 'grassSide'
    for (const [j, [, shT, b]] of (inv.herd?.s ?? []).entries()) {
      if (shT > 0 && grass) { const re = regrowAt(seed, j, shT); ts.push(re - EAT_MS - 1000, re) }
      if (b > 0) ts.push(b + GROW_MS)
    }
    // (card 31: a chick grown up, and its eggs from then)
    if (Array.isArray(sp.chicks)) for (const b of (inv.herd?.c ?? []).slice(0, sp.chicks.length)) ts.push(b + GROW_MS)
    layersOf(inv, sp.herd, sp.lamb, sp.chicks).forEach((c) => { const T = eggLays(seed, c.j, Math.max(now + 1, c.from), now + within)[0]; if (T !== undefined) ts.push(T) })
  }
  // (card 40: the moment he goes to bed at night, 2 minutes after the turn: he walks there then)
  if (places && Number.isFinite(places.bedAt)) ts.push(places.bedAt!)
  // (the holidays: the snow back on a cell he took it from; the moment his snow golem stands up, which then walks)
  if (places && places.snow) {
    for (const [c, t] of inv.snow?.d ?? []) ts.push(snowBack(c, t))
    if (inv.visit?.act === 'snowman') { const o = visitOps(inv.visit, { wood, seed, tier, places }).ops.find(([, op]) => op.snowman); if (o) ts.push(inv.visit.t0 + o[0] + 50) }
  }
  // (the moment he picks the dragon egg up in his visit to his mine: the band is drawn again then, for the game's toast)
  if (places && inv.visit && (inv.visit.p as { egg?: unknown } | undefined)?.egg) { const o = visitOps(inv.visit, { wood, seed, tier, places }).ops.find(([, op]) => op.dragon === 'got'); if (o) ts.push(inv.visit.t0 + o[0]) }
  const after = ts.filter((t) => t > now && t - now <= within)
  return after.length ? Math.min(...after) : null
}
/** His kit at a session's start: the model's four tools, and the rod, the bow and arrows if he has
 *  none (see the top of this file). gift: the holidays, his Christmas present: shears, to carve his snow golem's pumpkin
 *  (until he has built one). Pure. */
export function withKit(inv: Inv, tier: string, gift = false): Inv {
  let cur = inv
  for (const t of TOOLS) if (!count(cur, toolId(t, tier))) cur = withItem(cur, toolId(t, tier), 1)
  if (!count(cur, 'fishingRod')) cur = withItem(cur, 'fishingRod', 1)
  if (!count(cur, 'bow')) { cur = withItem(cur, 'bow', 1); if (!count(cur, 'arrow')) cur = withItem(cur, 'arrow', KIT_ARROWS) }
  if (gift && !count(cur, 'shears') && !Number.isFinite(cur.snow?.g)) cur = withItem(cur, 'shears', 1)
  return cur
}
/** A drumstick went (the game's hunger, minecraft.wiki Food): 2 points of it are used up, saturation first
 *  (each point of exhaustion takes a point of saturation while he has any, else a point of hunger); then, if he is no
 *  longer full (the game lets him eat only then), he eats one food he holds, the best first (EATS), and gets its hunger
 *  points and saturation. ate: when he last ate (the world draws the crumbs only then); meal: what. Bread is no longer
 *  made on the way: he bakes it at his table (card 18). wood: kept for the callers. Pure. */
export function eat(inv: Inv, t: number, _wood?: string | null): Inv {
  let { h, s } = foodOf(inv)
  for (let i = 0; i < 2; i++) { if (s > 0) s = Math.max(0, Math.round((s - 1) * 100) / 100); else h = Math.max(0, h - 1) }
  const cur: Inv = { ...inv, food: { h, s } }
  if (h >= 20) return cur
  const id = EATS.find((x) => count(cur, x) > 0)
  // (a honey bottle drunk gives its glass bottle back)
  return id ? { ...withItem(withItem(cur, id, -1), 'glassBottle', id === 'honeyBottle' ? 1 : 0), food: fedBy({ h, s }, id), ate: t, meal: id } : cur
}
/** Ultra started (the HUD's golden apple moment, events.ts 'gold'): he eats a golden apple he holds (the
 *  game lets him eat one when he is full), with its food and its crumbs (ate, meal) as any meal; the HUD shows it eaten
 *  from his hotbar. None held: nothing changes, and the HUD's moment plays without an apple (nothing from the air). Pure. */
export function eatGolden(inv: Inv, t: number): Inv {
  if (count(inv, 'goldenApple') <= 0) return inv
  return { ...withItem(inv, 'goldenApple', -1), food: fedBy(foodOf(inv), 'goldenApple'), ate: t, meal: 'goldenApple' }
}
/** The quarter hour of an epoch time, as git's terrain columns count them (core.js quarters: epoch s / 900). */
export const quarterOf = (t: number): number => Math.floor(t / 900_000)
/** A commit landed in the quarter of `now`: he places a gold block on its column (made from 9 gold ingots when he must),
 *  once a quarter. placed: whether he did (the walk is drawn only then). Pure. */
export function crown(inv: Inv, now: number, wood?: string | null): { inv: Inv; placed: boolean } {
  const q = quarterOf(now)
  if (inv.crowned.includes(q)) return { inv, placed: false }
  const g = take(inv, 'goldBlock', 1, wood)
  return g ? { inv: { ...g, crowned: [...inv.crowned, q].slice(-16) }, placed: true } : { inv, placed: false }
}
/** What taking down the blocks he built of a house gives back, by the game's drops: each block itself (a door's two
 *  halves one door), glass nothing without Silk Touch. Only the blocks he placed from his inventory (`free`: the first
 *  ones, built before his inventory existed, came from nowhere and give nothing back). Pure. */
export function houseDrops(h: House, wood?: string | null): Record<string, number> {
  const out: Record<string, number> = {}
  const order = houseOrder(h.rows)
  for (let i = Math.max(0, h.free ?? 0); i < Math.min(h.built, order.length); i++) {
    // (built of his tree's wood, it gives that wood back)
    const id = HOUSE_ITEMS[order[i]![2]] ? houseItemOf(order[i]![2], wood) : undefined
    if (!id || id === 'glass' || !isItem(id)) continue
    out[id] = (out[id] ?? 0) + 1
  }
  return out
}

/** A stored inventory as kept: anything malformed is dropped. Pure. */
export function invFrom(v: unknown): Inv {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return { ...INV0 }
  const s = v as Record<string, unknown>
  const items: Record<string, number> = {}
  if (s.items && typeof s.items === 'object') for (const [k, n] of Object.entries(s.items as Record<string, unknown>)) {
    const c = Math.floor(Number(n))
    if (isItem(k) && Number.isFinite(c) && c > 0) items[k] = Math.min(c, 1_000_000)
  }
  const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)
  const crowned = Array.isArray(s.crowned) ? s.crowned.filter((q): q is number => typeof q === 'number' && Number.isInteger(q)).slice(-16) : []
  // his dig zone; a plot kept by an earlier version (one column of three cells) is its column 0
  const zone = zoneFrom(s.zone) ?? zoneFrom(s.plot)
  // a tree felled in a world kept before it was replanted at once (its sapling grows from the felling); a chest's
  // items as his own are kept (no tool in it); a composter's layers 0 to 7; the visit in progress as kept
  const tree = num(s.tree)
  const planted = 'planted' in s ? num(s.planted) : tree
  const chest: Record<string, number> | null = s.chest && typeof s.chest === 'object' && !Array.isArray(s.chest) ? {} : null
  if (chest) for (const [k, n] of Object.entries(s.chest as Record<string, unknown>)) { const c = Math.floor(Number(n)); if (isItem(k) && Number.isFinite(c) && c > 0) chest[k] = Math.min(c, 27 * 64) }
  const lv = num(s.compost)
  const sv = s.visit as Record<string, unknown> | null | undefined
  const visit = sv && typeof sv === 'object' && num(sv.t0) !== null && typeof sv.stop === 'string' && typeof sv.act === 'string' && num(sv.o) !== null
    ? { t0: num(sv.t0)!, stop: sv.stop, act: sv.act, k: Math.max(0, Math.floor(num(sv.k) ?? 0)), p: sv.p && typeof sv.p === 'object' ? (sv.p as Record<string, unknown>) : {}, o: num(sv.o)!, done: Math.max(0, Math.floor(num(sv.done) ?? 0)) } : null
  // the farm's bone meal stages (0 to 7 a crop); the garden (G0's wheat, a plant on G1 and on his tree
  // stand's cell: only a plant the world can grow); the cane's and the bush's moments; the wild flowers he picked
  const stg = (x: unknown): number => Math.max(0, Math.min(7, Math.floor(num(x) ?? 0)))
  const fboost = Array.isArray(s.fboost) ? [stg(s.fboost[0]), stg(s.fboost[1])] : [0, 0]
  const plant = (x: unknown): string | undefined => (typeof x === 'string' && (x === '' || x === 'shortGrass' || FLOWERS.includes(x)) ? x : undefined)
  const sg = s.garden && typeof s.garden === 'object' && !Array.isArray(s.garden) ? (s.garden as Record<string, unknown>) : null
  let garden: Garden | null = null
  if (sg) {
    const g0 = sg.g0 as Record<string, unknown> | undefined, gt = g0 && typeof g0 === 'object' ? num(g0.t) : null
    const g1 = plant(sg.g1), sc = plant(sg.s)
    garden = { ...(gt !== null ? { g0: { t: gt, b: stg(g0!.b) } } : {}), ...(g1 !== undefined ? { g1 } : {}), ...(sc !== undefined ? { s: sc } : {}) }
  }
  const picked = Array.isArray(s.picked) ? s.picked.filter((q): q is number => typeof q === 'number' && Number.isFinite(q)).slice(-64) : []
  // his hunger and saturation (0 to 20, saturation never over hunger), his last meal, his campfire and what
  // lies on it, his cake's slices, his pumpkin patch
  const sf = s.food as Record<string, unknown> | null | undefined
  const fh = sf && typeof sf === 'object' ? num(sf.h) : null, fsat = sf && typeof sf === 'object' ? num(sf.s) : null
  const food = fh === null ? { ...FOOD0 } : { h: Math.max(0, Math.min(20, Math.round(fh))), s: Math.max(0, Math.min(Math.max(0, Math.min(20, Math.round(fh))), fsat ?? 0)) }
  const sfire = s.fire as Record<string, unknown> | null | undefined
  const fire = sfire && typeof sfire === 'object' && !Array.isArray(sfire) ? { at: (Array.isArray(sfire.at) ? sfire.at : []).filter((q): q is [number, string] => Array.isArray(q) && typeof q[0] === 'number' && Number.isFinite(q[0]) && typeof q[1] === 'string' && isItem(q[1])).slice(-8) } : null
  const ck = num(s.cake)
  const sp2 = s.patch as Record<string, unknown> | null | undefined
  const patch: Patch | null = sp2 && typeof sp2 === 'object' && !Array.isArray(sp2)
    ? { ...(num(sp2.wild) !== null ? { wild: num(sp2.wild)! } : {}), ...(num(sp2.t) !== null ? { t: num(sp2.t)! } : {}), b: Math.max(0, Math.min(7, Math.floor(num(sp2.b) ?? 0))), ...(num(sp2.h) !== null ? { h: num(sp2.h)! } : {}) } : null
  // his furnace's load (an input it smelts, a fuel, counts over 0), his mine (its tunnel's columns, when and
  // with what he covered it), his flower pot ('' empty, or a flower), the pond's floor cells he dug
  const ss = s.smelt as Record<string, unknown> | null | undefined
  const smelt: Smelt | null = ss && typeof ss === 'object' && num(ss.t) !== null && typeof ss.id === 'string' && smeltOf(ss.id) && typeof ss.fuel === 'string' && isItem(ss.fuel) && (num(ss.n) ?? 0) >= 1 && (num(ss.f) ?? 0) >= 1
    ? { t: num(ss.t)!, id: ss.id, n: Math.min(64, Math.floor(num(ss.n)!)), fuel: ss.fuel, f: Math.min(64, Math.floor(num(ss.f)!)) } : null
  const sm2 = s.mine as Record<string, unknown> | null | undefined
  const mine = sm2 && typeof sm2 === 'object' && num(sm2.n) !== null && num(sm2.c) !== null ? { n: Math.max(0, Math.min(MINE_MAX, Math.floor(num(sm2.n)!))), c: num(sm2.c)!, cover: sm2.cover === 'cobble' ? 'cobble' : 'dirt' } : null
  const pot = s.pot === '' || (typeof s.pot === 'string' && FLOWERS.includes(s.pot)) ? s.pot : null
  const floor = Math.max(0, Math.min(15, Math.floor(num(s.floor) ?? 0)))
  // (card 10: his water; a farm kept before stage 4 grew as if moist: its planting is moved so that it stands at the stage
  // it reached when last counted, and grows dry from there until he waters it: no crop shrinks)
  const sw = s.wet as Record<string, unknown> | null | undefined
  const wet = sw && typeof sw === 'object' && num(sw.at) !== null ? { at: num(sw.at)!, cover: sw.cover === 'slab' ? 'slab' : 'lilyPad' } : null
  let farmT = num(s.farm)
  const c0 = num(s.counted)
  if (!('wet' in s) && farmT !== null && c0 !== null && c0 > farmT) farmT = c0 - ((c0 - farmT) * FARM_DRY_MS) / WHEAT_GROW_MS
  // his sheep (a colour of the game's wool he can have, times as numbers), when his pair last bred
  const sh = s.herd as Record<string, unknown> | null | undefined
  const herd: Herd | null = sh && typeof sh === 'object' && Array.isArray(sh.s)
    ? { s: (sh.s as unknown[]).filter((q): q is unknown[] => Array.isArray(q)).slice(0, SHEEP_MAX).map((q) => [['white', 'red', 'pink'].includes(String(q[0])) ? String(q[0]) : 'white', Math.max(0, num(q[1]) ?? 0), Math.max(0, num(q[2]) ?? 0)] as [string, number, number]), bred: num(sh.bred),
      // (card 31: his chicks' hatching moments, as many as there are spots for them)
      ...(Array.isArray(sh.c) ? { c: (sh.c as unknown[]).filter((q): q is number => typeof q === 'number' && Number.isFinite(q) && q > 0).slice(0, CHICK_SPOTS.length) } : {}) } : null
  const sn = s.nest as Record<string, unknown> | null | undefined
  const nest: Nest | null = sn && typeof sn === 'object' && num(sn.r) !== null && num(sn.t) !== null ? { r: Math.max(2, Math.min(8, Math.floor(num(sn.r)!))), bees: num(sn.bees) === 3 ? 3 : 2, t: num(sn.t)!, fire: sn.fire === true } : null
  // his path's blocks and his fence's posts (counts), his signal fire, painting, torches, jack o'lantern and
  // lantern as kept (a painting only of the one-block variants he hangs)
  const cnt = (x: unknown, hi: number): number => Math.max(0, Math.min(hi, Math.floor(num(x) ?? 0)))
  const pt = s.painting as unknown[] | null | undefined
  const painting: [string, number, number] | null = Array.isArray(pt) && typeof pt[0] === 'string' && PAINTINGS.includes(pt[0]) && num(pt[1]) !== null && num(pt[2]) !== null ? [pt[0], cnt(pt[1], 16), cnt(pt[2], 16)] : null
  const six = { path: cnt(s.path, 8), fence: cnt(s.fence, 32), signal: num(s.signal), painting, torches: cnt(s.torches, 7), jack: num(s.jack), lamp: num(s.lamp), post: s.post === true }
  // (his experience points; the far trees he felled)
  const left = { xp: cnt(s.xp, 1_000_000_000), far: cnt(s.far, 64) }
  // (his cobweb's cell on his house; his dragon egg's moments and where it stands)
  const sw2 = s.web as unknown[] | null | undefined
  const web: [number, number] | null = Array.isArray(sw2) && num(sw2[0]) !== null && num(sw2[1]) !== null ? [cnt(sw2[0], 6), Math.max(1, cnt(sw2[1], 5))] : null
  const sd = s.dragon as Record<string, unknown> | null | undefined
  const dragon: Dragon | null = sd && typeof sd === 'object' && num(sd.t) !== null ? { t: num(sd.t)!, ...(num(sd.got) !== null ? { got: num(sd.got)! } : {}), ...(sd.at === 'ground' || sd.at === 'jack' ? { at: sd.at } : {}) } : null
  // (the holidays' snow: the cells he took it from, his snow golem)
  const so = s.snow as Record<string, unknown> | null | undefined
  const snow: Snow | null = so && typeof so === 'object' ? { d: (Array.isArray(so.d) ? so.d as unknown[] : []).filter((q): q is [number, number] => Array.isArray(q) && num(q[0]) !== null && num(q[1]) !== null).slice(0, 11).map((q) => [cnt(q[0], 10), q[1]]), g: num(so.g) } : null
  // (a store from before the 36 slots may hold more than fits: what does not is left out)
  return { v: 1, ...six, ...left, web, dragon, snow, smelt, mine, pot, floor, wet, herd, nest, items: fitItems(items), dug: Math.max(0, Math.floor(num(s.dug) ?? 0)), tree, farm: farmT, counted: num(s.counted), table: s.table === true, furnace: s.furnace === true, ate: num(s.ate), crowned, zone,
    planted: tree === null ? null : planted, boost: Math.max(0, Math.min(2, Math.floor(num(s.boost) ?? 0))), grownAt: num(s.grownAt), chest, compost: lv === null ? null : Math.max(0, Math.min(7, Math.floor(lv))), visit,
    fboost, garden, cane: num(s.cane), bush: num(s.bush), picked, food, meal: typeof s.meal === 'string' && isItem(s.meal) ? s.meal : null, fire, cake: ck === null ? null : Math.max(0, Math.min(6, Math.floor(ck))), patch }
}

// ---------- kept per session (house.ts) ----------
// The atoms this file reads (the validator's rule; keys and shape tags equal to state.ts's).
const hudA = atom({ plugin: 'hungerbar', key: 'hud' } as const, null, { shape: 'hud-4' })
/** A world's store key: the session's ('inv@<session id>'), or, for a world with no session (a plain folder), its
 *  project's as in an earlier version ('inv:<folder>', a worktree's being its repository's). */
export const invKey = (w: Where): string => { const x = whereOf(w); return x.session ? 'inv@' + x.session : 'inv:' + projectOf(x.folder) }
const cache = new Map<string, Inv>()
/** The JSON last read from or written to the store (counted left out), per key: a change is saved when it differs. */
const stored = new Map<string, string>()
/** One load per key at a time: the band's peek and a change share it, so a late read never puts back an older value. */
const loading = new Map<string, Promise<Inv>>()
const keyJson = (inv: Inv): string => { const { counted: _c, ...x } = inv; return JSON.stringify(x) }
/** The inventory of a world, from the cache or the store. A store that cannot be read throws (nothing is cached then,
 *  so nothing is saved over what it holds). A session's world that the store does not hold yet starts fresh, the
 *  empty inventory (the project's world kept by an earlier version is not copied; it is stored with the session's
 *  first change, and the project's is never written by a named session). */
export function loadInv($: EngineInterface, w: Where): Promise<Inv> {
  const key = invKey(w)
  const hit = cache.get(key)
  if (hit) return Promise.resolve(hit)
  const p0 = loading.get(key)
  if (p0) return p0
  const p = (async () => {
    try {
      // a session with no world of its own starts fresh (no copy of the project's world kept by an earlier version)
      const v = await $.store.get(key)
      const own = v != null
      const inv = invFrom(v)
      if (!cache.has(key)) { cache.set(key, inv); stored.set(key, own ? keyJson(inv) : '') }
      return cache.get(key)!
    } finally {
      loading.delete(key)
    }
  })()
  loading.set(key, p)
  return p
}
/** For the band's drawing, which must never wait: the inventory when it is loaded, else null (a load starts, and the
 *  band is drawn again when it is done). */
export function peekInv($: EngineInterface, w: Where): Inv | null {
  const hit = cache.get(invKey(w))
  if (hit) return hit
  const first = !loading.has(invKey(w))
  const p = loadInv($, w)
  if (first) {
    void p.then(() => {
      try {
        $.ui.invalidate('ui.render')
      } catch {
        // the next change draws it
      }
    }, () => undefined)
  }
  return null
}
/** The band drew the stroll's gains up to its time (settle): kept in memory, unless a change came in between (the store
 *  gets them with the next change, or the refresh's flushInv). */
export function noteSettled(w: Where, from: Inv, to: Inv): void {
  const key = invKey(w)
  if (cache.get(key) === from && from !== to) cache.set(key, to)
}
/** Keeps it: in memory always, in the store when more than the stroll's count moved since it was last stored (a
 *  session's world also tells the index it was used: house.ts touchWorld, the prune). */
async function saveInv($: EngineInterface, w: Where, inv: Inv): Promise<void> {
  const key = invKey(w)
  cache.set(key, inv)
  const j = keyJson(inv)
  if (stored.get(key) === j) return
  try {
    await $.store.set(key, inv)
    stored.set(key, j)
    await touchWorld($, w, await $.clock.now())
  } catch {
    // kept in memory for this run; the next change tries again
  }
}
/** Changes run one after another (an act, the refresh's commit and meal, a press in the Inventory screen). A store that
 *  cannot be read rejects the change (nothing is lost: the next one reads it again). What a change gains past his 36
 *  slots is left on the ground (fitGains). */
let chain: Promise<unknown> = Promise.resolve()
export function changeInv($: EngineInterface, w: Where, f: (inv: Inv) => Inv | Promise<Inv>): Promise<Inv> {
  const run = async () => {
    const before = await loadInv($, w)
    const next = fitGains(before, await f(before))
    await saveInv($, w, next)
    return next
  }
  const p = chain.then(run, run)
  chain = p.catch(() => undefined)
  return p
}
/** The band's counts of his stroll (noteSettled) go to the store, so a close or a restart keeps them (the refresh, off
 *  the drawing's path). Writes only when they moved more than the stroll's count. Never throws. */
export async function flushInv($: EngineInterface, w: Where): Promise<void> {
  const inv = cache.get(invKey(w))
  if (!inv || stored.get(invKey(w)) === keyJson(inv)) return
  await changeInv($, w, (cur) => cur).catch(() => undefined)
}
/** The world's facts the rules need, from the band's last drawing (places.ts): the wood of his tree, the ground's top
 *  block and the biome. */
export type WorldFacts = { wood: string | null; top: string; biome: string; places: Places | null }
export function worldFacts(places: Places | null): WorldFacts {
  const p = (places ?? {}) as Places & { wood?: string | null; top?: string; biome?: string }
  return { wood: places ? p.wood ?? null : 'oak', top: p.top ?? 'grassSide', biome: p.biome ?? 'plains', places }
}
/** What this world gives, for gatherBy and whyNot. */
export const givesOf = (w: WorldFacts): Gives => ({ wood: w.wood, top: w.top, tree: !!w.places && w.places.tree != null })
/** The model's tier from the view (diamond, onyx...), or null while it is not known (no model read yet): his kit
 *  waits for it, so no tools of a wrong tier are made. A model of no known family has the stone tier. */
export async function tierOf($: EngineInterface): Promise<string | null> {
  try {
    const v = (await read($, hudA)) as { model?: { tier?: string; name?: string } } | null
    return v?.model?.name && v.model.tier ? v.model.tier : null
  } catch {
    return null
  }
}
/** Tiers whose kit was given in this module's life (a new session, or a reload: the kit is given again only if missing). */
const kitted = new Set<string>()
/** A session starts (the mod armed), or is opened again: his stroll's count starts now (the time it was closed is not
 *  his: nothing was drawn), and he has the model's tools once its tier is known. (A design changed in another session
 *  no longer takes his house down: now each session keeps its own.) Never throws. */
export async function startInv($: EngineInterface): Promise<void> {
  try {
    const w = await worldIdOf($)
    const now = await $.clock.now()
    const tier = await tierOf($)
    await changeInv($, w, (inv) => {
      const kit = tier ? withKit(inv, tier, winterOf(now) !== null) : inv
      if (tier) kitted.add(invKey(w) + '|' + tier)
      return { ...kit, counted: now }
    })
    // (opened again with nothing to keep: still a world in use, for the prune)
    await touchWorld($, w, now)
  } catch {
    // the next act tries again
  }
}
/** The model's tier is known and its kit not given yet in this run (a new session, or the model changed to a new tier):
 *  its tools too, as crafted before. Pure but for the module's set. */
export function kitDue(w: Where, tier: string | null | undefined): boolean {
  if (!tier) return false
  const k = invKey(w) + '|' + tier
  if (kitted.has(k)) return false
  kitted.add(k)
  return true
}
/** The house's next block, as the item it takes and its tile, or null when there is no house to build. wood: his tree's
 * the design's planks, log and door are of it (houseItemOf). */
export async function nextHouseBlock($: EngineInterface, w: Where, wood?: string | null): Promise<{ item: string; tile: string } | null> {
  const h = await loadHouse($, w)
  if (!h) return null
  const order = houseOrder(h.rows)
  if (h.built >= order.length) return null
  const k = order[h.built]![2]
  return { item: houseItemOf(k, wood), tile: houseTile(HOUSE_BLOCKS[k] ?? 'planks', wood) }
}
/** The 15 s timer (never while drawing): a house default saved in another session (a process of its own) reaches
 *  this one's world, drawn again when it changed (a session that placed no block yet takes it at once). Never throws. */
export async function followHouseDefault($: EngineInterface): Promise<void> {
  if (!(await checkDefault($))) return
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // the next change draws it
  }
}
/** /hb house with his inventory (house.ts houseCommand): when this session's house changes (another design, the same
 *  one from its first block, the default taken on purpose, or none), what he built of it comes down and goes back to
 *  him by the game's drops; the progress line says which block the house waits for when his world cannot give it, and
 *  why. The world is drawn again after a change (the house is read from memory, not from an atom). */
export async function houseWithInventory($: EngineInterface, w: Where, args: string): Promise<string> {
  const a = args.trim()
  const wf = worldFacts(await placesOf($).catch(() => null))
  if (a) {
    const old = await loadHouse($, w)
    const said = await houseCommand($, w, a)
    const now = await loadHouse($, w)
    try {
      $.ui.invalidate('ui.render')
    } catch {
      // the next change draws it
    }
    const down = !!old && old.built > 0 && (!now || now.built === 0 || now.rows.join('/') !== old.rows.join('/'))
    if (!down) return said
    const back = houseDrops(old!, wf.wood)
    if (Object.keys(back).length) await changeInv($, w, (inv) => Object.entries(back).reduce((cur, [id, n]) => withItem(cur, id, n), inv)).catch(() => undefined)
    return Object.keys(back).length ? `${said}. Steve took down what he built and has it back: ${Object.entries(back).map(([id, n]) => `${n} ${itemName(id)}`).join(', ')}` : `${said}. Steve took down what he built`
  }
  const said = await houseCommand($, w, '')
  const next = await nextHouseBlock($, w, wf.wood).catch(() => null)
  if (!next) return said
  const inv = await loadInv($, w).catch(() => null)
  // (the line of this session's house says what comes next)
  const [first, ...rest] = said.split('\n')
  const add = inv && canGet(inv, next.item, wf.wood) ? `. Next: ${itemName(next.item)}, which he has`
    : whyNot(next.item, givesOf(wf)) ? `. It waits for ${itemName(next.item)}: ${whyNot(next.item, givesOf(wf))}; meanwhile edits place planks on his plot`
      : `. Next: ${itemName(next.item)}, which he gathers first`
  return [first + add, ...rest].join('\n')
}
/** Forgets the cache (tests: a reload of the module; the store is kept). */
export function resetInvCache(): void {
  cache.clear()
  stored.clear()
  loading.clear()
  kitted.clear()
  chain = Promise.resolve()
}
/** This session's facts for the rules: its world (the session and its project's folder), the seed of its own rolls,
 *  and the world's facts (never throws). */
export async function sessionFacts($: EngineInterface): Promise<{ where: WorldId; folder: string | null; seed: string; world: WorldFacts }> {
  const where = await worldIdOf($)
  return { where, folder: where.folder, seed: seedOf(where), world: worldFacts(await placesOf($).catch(() => null)) }
}
