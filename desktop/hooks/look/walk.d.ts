import type { Ground, Lap, Plan, Zone, Edit, Act } from './ground.js'
/** A walk; one over the dug ground carries its route (ground.js route: path [[ms from t0, x, y]...], acts, edits whose
 *  t is epoch ms). */
export type Walk = { x0: number; x1: number; t0: number; W: number; path?: [number, number, number][]; acts?: Act[]; edits?: Edit[]; stuck?: boolean }
/** snow: the holidays' snow lies on his grass and a snow golem lives there (look/world.js). */
export type Places = { snow?: boolean; W: number; plot: number; sign: number | null; home: number; lookout: number; xMin: number; xMax: number; pond?: number; farm?: number; range?: number; tree?: number; house?: number; wood?: string | null; top?: string; biome?: string; /** this drawing shows his stroll (his visits are counted only then) */ stroll?: boolean; /** the dig zone's column 0, left edge (GUI px) */ zone?: number; /** spans no staircase digs into (the farm, the house, the pond, the tree, the sign, the bed) */ keep?: [number, number][]; /** the window world's chat column: his stroll's looking spots keep out of it */ hide?: [number, number]; /** the craft corner and the composter's block, where he stands; the garden by the house (the window's) */ craft?: number; compost?: number; garden?: number; /** his mine right of the dig zone (where he stands); the glass his house still needs */ mine?: number; glass?: number; /** where he stands among his animals */ pen?: number; /** where each stop's things stand (look/idle.js placeOf) */ spots?: IdleSpots; /** when he goes to bed tonight (look/world.js: 2 minutes after the turn) */ bedAt?: number; /** when his world is at night and at dusk around this drawing (look/hud.js skySpans) */ sky?: { night: [number, number][]; dusk: [number, number][] }; /** the Fable week reads 0 in this drawing (the dragon is dead: its egg appears) */ fable0?: boolean }
/** Where the idle activities' things stand (GUI px, absolute): his tree's trunk column, the crafting table and the chest's cells, the composter's, the pond's water. */
export type IdleSpots = { trunk?: number; table?: number; chest?: number; box?: number; water?: [number, number]
  /** the farm's two crops' cells; the garden by the house (look/world.js); his sugar cane on the pond's far bank */
  farm?: [number, number]; garden?: GardenSpots; cane?: { x: number; h: number }
  /** the campfire's and the cake's cells by his house; his pumpkin patch left of his tree (w the wild pumpkin's cell, p the stem's, t the one under the crown) */
  fire?: number; cake?: number; patch?: { w: number; p: number; t: number }
  /** his furnace's cell (the house's left); his mine's stand column (its left x); what the pond's floor cells are ('clay', 'sand', null: the stone) */
  furnace?: number; mine?: number; floor?: (string | null)[]
  /** (card 10): the cell for his farm's water (its left x), two blocks right of his crops */
  wet?: number
  /** his animals' spots [kind, x (its feet), facing] (look/idle.js herdOf), the lamb's spot */
  herd?: [string, number, number][]; lamb?: number
  /** (card 32): his bee nest's cell on his tree's west side: its left x and its row */
  nest?: { x: number; r: number }
  /** the building and night cards' places (look/world.js) */
  six?: SixSpots
  /** the chicks' spots (card 31: x of their feet; an egg he throws lands on the first); the far trees on his
   *  home side, nearest first (each its spot's left x, the stand-in tree's trunk one block in), and their kind */
  chicks?: number[]; far?: number[] }
/** (the window's, GUI px, cells' left x): his path's blocks from his corner toward his farm, his jack
 *  o'lantern's block by his house's corner, his signal fire's by his sign, his lantern post's right of his mine (the first
 *  of his animals' fence), his fence's blocks (the back of his animals' ground), his torches' (by his farm, by his trench),
 *  his house's built wall (its left x and its solid cells [col, row from 1, letter]); path: false where the ground's top
 *  is no grass a shovel flattens. */
export type SixSpots = { path?: number[]; jack?: number; signal?: number; lamp?: number; fence?: number[]; torch?: { farm: number; trench: number }; wall?: { x: number; cells: [number, number, string][] }
  /** the cell of his house's design his cobweb goes in, and where he stands for it (look/idle.js webSpot); null: none yet */
  web?: { cell: [number, number]; k: number } | null }
/** The garden by the house (window only): its cells' left x (g0, g1, s: his tree stand's cell), the near ground's wild plant on g1, the wild flowers within his reach, what the biome lets grow there. */
export type GardenSpots = { g0: number; g1: number; s: number; w1: string | null; wild: [number, string][]; bush: boolean; till: boolean; flowers: string[] }
export type Leg = { x0: number; x1: number; t0: number; t1: number; p1: number; act?: string; y?: number }
/** The ground as the hooks and the look know it: his zone, the blocks he can place, the model's tier. */
export type GroundFacts = { z: Zone | null; blocks?: Record<string, number>; tier?: string | null }
export type Stroll = { D: number; legs: Leg[]; plan?: Plan }
export const SPEED: number
export const STRIDE_MS: number
export const JUMP: { h: number; ms: number }
export function passAt(x0: number, x1: number, t0: number, t1: number, lo: number, hi: number): number | null
export function arrival(w: Walk): number
export function walkAt(w: Walk, t: number, W: number): number
export function groundOf(places: Places | null | undefined, g: GroundFacts | null | undefined): Ground | null
export function floorAt(gr: Ground | null, x: number): number
export function feetAt(w: Walk | null | undefined, t: number, places: Places | null | undefined, g?: GroundFacts | null): number
export function stroll(places: Pick<Places, 'W' | 'home' | 'xMin' | 'xMax' | 'pond' | 'farm' | 'range' | 'tree' | 'hide' | 'craft' | 'compost' | 'garden' | 'mine'>): { D: number; legs: Leg[] }
export function strollFor(walk: Walk | null | undefined, places: Places, g?: GroundFacts | null, origin?: number): Stroll
export function strollAt(s: Stroll, ms: number): number
export function steveAt(walk: Walk | null | undefined, strollFrom: number | null | undefined, places: Places, t: number, g?: GroundFacts | null): { x: number; y: number }
export function steveX(walk: Walk | null | undefined, strollFrom: number | null | undefined, places: Places, t: number, g?: GroundFacts | null): number
/** the first moment in [from, to) his stroll brings him within reach of x (an item lying there is his then), or null. */
export function passBy(walk: Walk | null | undefined, strollFrom: number | null | undefined, places: Places | null | undefined, g: GroundFacts | null | undefined, x: number, from: number, to: number, reach?: number): number | null
