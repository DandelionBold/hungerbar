// Types of idle.js (hand-written; keep in step with it). What Steve does at each stop of his stroll.
import type { Places } from './walk.js'

/** A visit: when its stay began (epoch ms), the stop, the activity picked there, its parameters. */
export type Visit = { t0: number; stop: string; act: string; k?: number; p?: Record<string, unknown> }
/** An inventory change at a moment of a visit (inventory.ts applies it). */
export type VisitOp = { felled?: boolean; give?: [string, number][]; plant?: boolean; uses?: number | [number, number][]; grows?: boolean; table?: boolean; craft?: string; n?: number; chest?: boolean; store?: [string, number][]; compost?: boolean; placed?: boolean
  /** a harvest ('farm' or 'g0'), bone meal on crops, tilling the garden, berries, bone meal on grass (what
   *  came up, the flower picked), a flower planted in the garden (and where it was picked), the cane cut, the farm seen */
  harvest?: string; bone?: string; till?: boolean; berries?: number; grow?: [number, string][]; pick?: [number, string] | null; gplant?: string; from?: [number, string, string?] | null; cane?: number; seen?: boolean
  /** the campfire placed, a raw item put on it, a food eaten (its id), a cake placed, a slice eaten, his
   *  pumpkin patch's changes ('wild' broken, 'plant', 'harvest', 'bone' with uses), a craft from what he holds only (held),
   *  the campfire's fuel */
  fire?: boolean; cook?: string; eat?: string; cake?: boolean; slice?: number; patch?: string; held?: boolean; fuel?: string
  /** his mine's tunnel after a visit (its columns), the cover he put back, the stone blocks he mined there
   *  (his trench's ore rolls go on from them); the furnace placed, its output taken, a load put in [input, how many, fuel,
   *  pieces]; four torches made from this fuel; the flower pot placed on his table, a flower planted in it; the pond's floor
   *  cells he dug */
  mine?: number; cover?: string; dug?: number; furnace?: boolean; take?: boolean; smelt?: [string, number, string, number]; torches?: string; pot?: boolean; potplant?: string; floor?: number[]
  /** (card 10): his bucket filled at the pond; his water poured beside his farm, covered with this */
  fill?: boolean; water?: string
  /** his sheep shorn, dyed red (its index), his cow milked, wheat fed, a lamb born (its wool's colour) */
  shear?: number; dye?: number; milk?: boolean; feed?: number; lamb?: string
  /** (card 32): his campfire put under his bee nest; its honey taken with this ('glassBottle' | 'shears') */
  nestfire?: boolean; honey?: string
  /** his path's blocks made, his fence's posts placed, his signal fire lit, a painting crafted from this wool
   *  and hung [variant, col, row], a torch put by his place ('house' | 'farm' | 'trench'), his jack o'lantern placed, his
   *  lantern's post ('post') or the lantern on it (true), a zombie killed */
  path?: number; fence?: number; signal?: boolean; wool?: string; painting?: [string, number, number]; torch?: string; jack?: boolean; lamp?: boolean | string; zombie?: boolean
  /** the experience points of the orbs he took (card 43); an egg thrown from his hand, the chicks that
   *  hatched where it broke (card 31); the next far tree on his home side felled (his bare tree spot's way out) */
  xp?: number; egg?: boolean; hatch?: number; far?: boolean
  /** his cobweb placed in his house's cell [col, row]; the dragon egg taken ('got') or placed by his house ('ground' | 'jack') */
  web?: [number, number]; dragon?: string
  /** the holidays: the cells of his animals' ground he took the snow off; his snow golem built */
  snow?: number[]; snowman?: boolean }
export type Seg = { t0: number; t1: number; x0: number; y0: number; face: number; hand: string | null; [k: string]: unknown }
export type Timeline = { D: number; segs: Seg[]; start: Record<string, unknown>; at(id: string): Seg; pos(t: number): { x: number; y: number }; wet?: boolean }
export type Thing = { id: string; layer: string; draw: Record<string, unknown>; fn(t: number): { x?: number; y?: number; r?: number; sx?: number; sy?: number; o?: number } }
export type VisitPlan = { ms: number; tl: Timeline; things: Thing[]; ops: [number, VisitOp][]; hand: [number, string | null][]
  /** (card 21): a fishing visit's moments (ms from its start): the cast, the bobber in the water, the bite (null: none), the reel; whether he caught */
  fish?: { casts: { cast: number; land: number; bite: number | null; reel: number; caught: boolean; id: string; n: number }[]; bx: number }
  /** coarser keyframes for this visit (his mine's): joints in degrees, his place in px */
  eps?: { joint: number; pos: number; head?: number }
  /** the animals a visit moves (each its place in herdState, its kind, its own timeline and start), and when
   *  his wolf sits (card 33: from his use of it to his next, ms from the visit's start) */
  mobs?: { h?: number; kind: string; tl: Timeline; start?: Record<string, unknown>; red?: [number, number][]; die?: [number, number] }[]; wolf?: [number, number] }
export type Place = Record<string, unknown> & { stand: number; gy: number }

export const B: number
export const TICK: number
export const SPEED: number
export const CLIMB: number
export const TREAD: number
export const STAY: Readonly<Record<'chop' | 'craft' | 'compost' | 'fish' | 'farm' | 'garden' | 'mine' | 'pen', number>>
/** his animals (cards 27 to 31): the herd his world spawned by its biome ([kind, its spot in blocks from the
 *  animals' ground's left, its facing]), his stand among them and the lamb's spot (blocks), the game's breeding rest, a
 *  lamb's growing up, his sheep at most, an egg's laying; a shorn sheep's eating as its wool comes back; the eggs a
 *  chicken lays; his herd as his inventory has it, on its spots; a lamb's wool from its parents'. */
export const HERD: Readonly<Record<string, [string, number, number][]>>
export function herdOf(biome: string | null | undefined): [string, number, number][]
/** the holidays' snow golem: the snowballs it takes, its cell by his house, when a cell's snow is back, the cells bare now,
 *  its walk over [lo, hi] as a closed loop [[ms, x, facing (0: it stands), walks]...]. */
export const SNOW_NEED: number
export function golemCell(six: { jack: number }): number
export function snowBack(c: number, t: number): number
export function snowGone(snow: { d: [number, number][] } | null | undefined, t: number): [number, number][]
export function golemWalk(seed: string, x0: number, lo: number, hi: number): { D: number; pts: [number, number, number, number][] }
export const PEN_STAND: number
export const LAMB_SPOT: number
export const BRED_MS: number
export const GROW_MS: number
export const SHEEP_MAX: number
export const LAY_MS: readonly [number, number]
export const EAT_MS: number
export function regrowAt(seed: string, j: number, sh: number): number
export function eggLays(seed: string, j: number, from: number, to: number): number[]
export function herdState(inv: { herd?: { s?: [string, number, number][] | null; c?: number[] | null } | null } | null | undefined, list: [string, number, number][] | null | undefined, lambX: number | null | undefined, chickXs?: number[] | null): { k: string; x: number; f: number; c: string | null; sh: number; b: number; j: number }[]
/** (card 31): a thrown egg's chick (1 in 8) and four (1 in 32 of those), his chickens at most before he stops
 *  throwing, the chicks' spots (blocks from the animals' ground's left; the egg lands on the first), his chickens that lay
 *  (j: the laying index, from: when it lays), an egg's flight to the ground (ms, x, y up negative) and his head's pitch. */
export const CHICK_ODDS: number
export const CHICK_FOUR: number
export const CHICKEN_MAX: number
export const CHICK_SPOTS: readonly number[]
export function layersOf(inv: { herd?: { s?: [string, number, number][] | null; c?: number[] | null } | null } | null | undefined, list: [string, number, number][] | null | undefined, lambX: number | null | undefined, chickXs?: number[] | null): { x: number; f: number; j: number; from: number }[]
export function eggFlight(x0: number, x1: number): { pitch: number; pts: [number, number, number][] }
export function lambColour(a: string, b: string, r?: number): string
/** (card 32): his bee nest: the 1 in 20 of a tree grown near a flower (and of his world's own tree in plains
 *  or a cherry grove), its row on the trunk's west side, his world's own, the one grown from his sapling at grownAt, his;
 *  its honey level (0 to 5) at t and when it is full; how far under it a campfire's smoke reaches. */
export type NestState = { r: number; bees: number; t: number; fire: boolean }
export const NEST_CHANCE: number
export function nestRow(logs: number): number | null
export function spawnNest(seed: string, wood: string | null | undefined, biome: string | null | undefined): NestState | null
export function grownNest(seed: string, wood: string | null | undefined, grownAt: number, flower: boolean): NestState | null
export function nestOf(inv: { nest?: NestState | null } | null | undefined, seed: string, wood: string | null | undefined, biome: string | null | undefined): NestState | null
export const BEE_TRIP_MS: number
export function honeyLevel(nest: NestState | null | undefined, t: number): number
export function honeyFullAt(nest: NestState | null | undefined): number | null
export const SMOKE_BLOCKS: number
export const BONE_CROP: readonly [number, number]
export const BONE_FLOWER: number
export const BONE_NEAR: number
export const LEAF_DROPS: Readonly<Record<'sapling' | 'stick' | 'apple', number>>
export const OAK_LEAVES: number
export const BONE_GROW: number
export const COMPOST: Readonly<Record<string, number>>
export const TRUNKS: Readonly<Record<string, [number, number]>>
export const ACTS: Readonly<Record<string, { card: number; stop: string }>>
export const RECIPE_GRIDS: Readonly<Record<string, (string | null)[]>>
/** the campfire's recipe with his fuel and his wood's log. */
export function campfireGrid(fuel?: string, log?: string): (string | null)[]
/** (card 17): a campfire's cooking time an item, an item's time on the ground before it is gone; what it cooks. */
export const COOK_MS: number
export const DESPAWN_MS: number
export const COOKED: Readonly<Record<string, string>>
/** a furnace's time an item; a fuel's items; what an input smelts into; the block an ore drop comes from;
 *  his mine's longest tunnel, the cells a visit breaks and those that stand open, its cover; the pond's floor cells he
 *  reaches from its bank; the torch's 2x2 recipe with his fuel. */
export const SMELT_MS: number
export function burnsOf(id: string): number
export const SMELTS: Readonly<Record<string, string>>
export function smeltOf(id: string): string | null
export const ORE_TILE: Readonly<Record<string, string>>
export const MINE_MAX: number
/** The deepest floor Steve stands on, blocks under the ground's top: his mine's tunnel (the window shows it whole). */
export const DIG_DEEPEST: number
export function mineCells(n: number): { cells: [number, number][]; n1: number }
export function mineOpen(n: number, web?: number | null): [number, number][]
/** the tunnel column where his mine meets an old mineshaft's corridor and its cobweb (ours: every world, 2 to 7); cutting it with shears (ms) */
export function webCol(seed: string): number
export const WEB_MS: number
/** where he stands to place a cobweb in a cell of his house (blocks right of its right edge), and the cell of his design it goes in, with that stand */
export function webStand(c: number, r: number, solid: Set<string>): number | null
export function webSpot(rows: readonly string[] | null | undefined, wall: readonly [number, number, string][] | null | undefined): { cell: [number, number]; k: number } | null
/** how far a falling block has fallen ms after it began (GUI px), and the ticks it takes to fall so many blocks */
export function fallPx(ms: number): number
export function fallTicks(blocks: number): number
export const MINE_COVER: readonly [number, number][]
export function coverGrass(c: number, t: number): number
export const FLOOR_REACH: number
export function torchGrid(fuel?: string): (string | null)[]
export function treeCells(logs: number, kind?: string): { L: [number, number][]; V: [number, number][] }
export function trunkOf(kind: string | null | undefined, seed: string, grownAt: number | null | undefined): number
export function timeline(script: Record<string, unknown>[], start?: Record<string, unknown>): Timeline
export function simulate(tl: Timeline, D?: number): { t: number; x: number; y: number; face: number; hand: string | null; armN: number; armF: number; legN: number; legF: number; head: number; wet?: number }[]
export function demoVisit(stop: string, k: number, t0: number): Visit | null
export function placeOf(places: Places, stop: string, f?: { gy?: number; tier?: string | null; wood?: string | null}): Place
export function pondWide(places: Places | null | undefined): boolean
export function visitPlan(v: Visit, g: Place): VisitPlan
/** is t in one of the sky's spans; is his world at night, at dusk at t (places.sky); the one-block paintings
 *  he hangs and the game's placeable sizes; the block of his house's wall where only a one-block painting fits, and his
 *  wall torch's; the zombie fight's numbers. */
export function inSpans(spans: [number, number][] | null | undefined, t: number): boolean
export function nightAt(places: Places | null | undefined, t: number): boolean
export function duskAt(places: Places | null | undefined, t: number): boolean
export const PAINTINGS: readonly string[]
export const PAINTING_SIZES: readonly [number, number][]
export function paintingSpot(wall: readonly [number, number, string][] | null | undefined, avoid?: readonly [number, number][]): [number, number] | null
export function wallTorchSpot(wall: readonly [number, number, string][] | null | undefined): [number, number] | null
export function postsOf(inv: { fence?: number | null; post?: boolean | null } | null | undefined, cells: readonly number[] | null | undefined): number[]
export const ZOMBIE_HP: number
export const SWORD_HIT: number
export const SWORD_MS: number
export const ZOMBIE_SPEED: number
export const HURT_MS: number
export const DIE_MS: number
/** (card 43): the zombie's rare drop (its chance, the three it picks from), its experience, the game's split
 *  of experience into orbs and each orb's picture, the points to the next level and a level from all points, the orbs of a
 *  death flying to him (look/idle.js orbFlight). */
export const RARE_CHANCE: number
export const ZOMBIE_RARE: readonly string[]
export const ZOMBIE_XP: number
export function orbsOf(xp: number): number[]
export function orbIcon(value: number): number
export function xpToNext(level: number): number
export function xpLevel(total: number): { level: number; progress: number }
export type OrbPath = { v: number; icon: number; pts: [number, number, number][]; take: number | null; end: number }
export function orbFlight(seed: string | number, xp: number, at: { x: number }, t0: number, by: Timeline): OrbPath[]
