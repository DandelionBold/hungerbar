// Types of world.js (hand-written; keep in step with it). The world behind the HUD, drawn by hud.js once it knows the lanes.
import type { Defs } from './kit.js'
import type { HudOpts, LookView } from './hud.js'

/** A box in GUI px. */
export type WorldBox = { x: number; y: number; w: number; h: number }
/** Where the world may draw, so nothing sits behind a reading. */
export type WorldLanes = {
  /** The left zone is x 0..leftEnd (left of the hotbar and anything drawn beside it). */
  leftEnd: number
  /** The right zone starts here (after the hotbar, and the week figure when it shows). */
  rightX: number
  /** The status effects' boxes (and a toast's): no terrain column rises behind them. */
  fx?: WorldBox[]
  /** The first-run toast's box: no piece is drawn partly under it. */
  hint?: WorldBox | null
  /** Other boxes the sky's mobs keep clear of (the plates). */
  avoid?: WorldBox[]
  /** The window world's layout (windowLayout): the world behind the chat, drawn for the whole window. */
  win?: WindowLayout | null
}
/** The window world's layout in GUI px (laid out from the middle M outward at fixed distances, the picture
 *  wider than any window and cropped by the app's slice): the picture W x H, the chat column colL..colR in the middle,
 *  the ground's top line gy; home on the left side (the git columns from terrainX, home's spots outward: home), the dig
 *  zone (column 0 at zone, its kept columns from rightX), the creatures' free ground, the pond and the target on the
 *  right side; near: the span his places, walks and strolls keep to (past it only plain ground, flowers and trees); the
 *  mobs' sky from skyTop; hide: the column and the panel margin beside it, which his stroll's looking spots keep out of;
 *  view: the sun's and the moon's arc's width. */
export type WindowLayout = {
  W: number; H: number; gy: number; M: number; colL: number; colR: number; leftEnd: number; terrainX: number; rightX: number; zone: number
  /** (card 22): his mine's stand column, its left x (right of the dig zone's kept columns) */
  mine: number
  /** his animals' ground (the creatures' ground's first eleven blocks, past his mine's steps) */
  pen: [number, number]
  free: [number, number]; between: [number, number]; pond: number; target: number; skyTop: number; hide: [number, number]
  home: { creeper: [number, number]; sign: [number, number]; farm: [number, number]; bed: [number, number]; house: [number, number]; tree: [number, number]; /** the composter's block */ compost: [number, number] }
  near: [number, number]; view: number
}
/** foot: the ground's top line over the window's bottom; sky: the mobs' sky over the ground; edge: kept clear beside
 *  the column and its margin; side: the least room a side needs; margin: the chat's offset either side of the
 *  window's middle (a docked panel), kept clear; view: the arc's width; creatures, machine: their ground (GUI px). */
export const WIN: { foot: number; sky: number; edge: number; side: number; margin: number; view: number; creatures: number; machine: number }
/** the window's pond, in blocks. */
export const POND_W: number
/** The window world's layout from the picture's size and the chat column's width (GUI px), or null when the picture is
 *  too narrow or too low for its pieces. Pure. */
export function windowLayout(W: number, H: number, colW: number): WindowLayout | null
/** His world's biome by its seed (plains most often; desert, snowy, taiga, cherry, badlands, savanna). */
export function biomeOf(seed: string | null | undefined): string
/** (cards 25, 26): what his pond's floor is by his world's seed: each cell 'clay', 'sand' or null; null where it has neither. */
export function pondFloor(seed: string | null | undefined, biome: string): (string | null)[] | null
/** the far ground's trees (their spots' left x, GUI px) on his home side (left of his tree) and away (right
 *  of his target), nearest first, by his world's seed. Pure. */
export function farTrees(seed: string | null | undefined, near: [number, number], W: number): { home: number[]; away: number[] }
/** One terrain column. */
export type TerrainColumn = { h: number; top: string; fill: string | null; kind: 'quiet' | 'commit' | 'added' | 'removed'; total: number; crowned?: boolean }

/** A quarter hour [touched, added, removed, commit] as a terrain column; null when Hungerbar did not see it.
 *  crowned: Steve placed a gold block on it (a commit's column is gold on top only then; default true, as a demo). */
export function terrainColumn(b: unknown, crowned?: boolean): TerrainColumn | null
/** Breaking a block of the stone under the dug-out plot by the model's tier, in s (events.ts STONE_MS / 1000). */
export const STONE_S: Readonly<Record<string, number>>
/** The world: its SVG, and the boxes a pointer can name (the terrain with its columns, the spawn point), or null. */
export function worldScene(d: Defs, ctx: {
  W: number; H: number; view: LookView; opts: HudOpts; sky?: { S: { b: number } } | null; now?: number; live?: boolean
  mode?: 'dark' | 'light' | 'auto'; L?: unknown; lanes: WorldLanes
}): { svg: string; terrain: (WorldBox & { cols: TerrainColumn[]; span: number }) | null; spawn: WorldBox | null; places: import('./walk.js').Places | null
  /** What Steve holds (an item id, look/items.js) now, and over his stroll: [from %, to %, item] over D s, phased by seed. */
  hand: { now: string | null; tl: { D: number; seed: number; segs: [number, number, string][]; pick: string } | null } | null
  /** In the window world: where its creatures stand (the golems' lane, each hive, each villager's workstation, GUI px)
   *  and the joke machine's spot (its lever; he stands 6 px left of it), whether or not they are drawn now; null in the
   *  band. */
  crewAt: { lane: number | null; hives: number[]; villagers: number[]; machine: number | null } | null }
