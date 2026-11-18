// Types of items.js (hand-written; keep in step with it). Steve's items and the hotbar's layout.

/** One hotbar slot of the layout: one of Steve's items (its id), or nothing; and its pin (a reading kept by an earlier version is read as nothing). */
export type HotbarSlot = { k: string | null; pin: boolean }
/** A slot of the plan: what it shows before Steve's hand is known. */
/** count: what this slot holds (a stack at most); total: all he has of that item. */
export type PlanSlot = { reading?: string; item?: string; count?: number; total?: number; empty?: boolean; pin: boolean; free: boolean; chosen: boolean }
export type HotbarPlan = { slots: PlanSlot[]; swap: number }

export const RANDOM_TICK_MS: number
export const TREE_GROW_MS: number
export const CACTUS_STEP_MS: number
export const WHEAT_GROW_MS: number
/** a lone crop on dry farmland ripens in this long (card 9). */
export const WHEAT_DRY_MS: number
/** The wheat's stage (0 to 7) at t, planted at farm (null: as first seen); boost: bone meal's stages. */
export function wheatStage(farm: number | null | undefined, t: number, boost?: number, grow?: number): number
/** (card 10): his farm dry until his water hydrates it: its dry growth time, the delay before the farmland turns moist, when it does, its growth and stage at t, when it reaches a growth. */
export const FARM_DRY_MS: number
export const WET_MS: number
export function wetAtOf(wet: { at: number } | null | undefined): number | null
export function farmGrowth(planted: number, t: number, wetAt?: number | null): number
export function farmStage(planted: number | null | undefined, t: number, boost?: number, wetAt?: number | null): number
export function farmAt(planted: number, g: number, wetAt?: number | null): number
/** sugar cane's block every 16 random ticks; its height at t (cut: when he last cut it; null: the world's). */
export const CANE_STEP_MS: number
export function caneHeight(cut: number | null | undefined, t: number, wild?: number): number
/** a sweet berry bush's stage step; its stage (1 to 3) at t (picked: when he last picked it; null: full). */
export const BUSH_STEP_MS: number
export function bushStage(picked: number | null | undefined, t: number): number
/** the flowers he picks and plants. */
export const FLOWERS: readonly string[]
/** The tree at t, felled at tree (null: it stands); a cactus's blocks (1 to 3); now grown back only from a sapling he planted (planted; null: bare). */
export function treeState(tree: number | null | undefined, wood: string | null | undefined, t: number, planted?: number | null, boost?: number): { grown: boolean; cactus?: number; bare?: boolean; at?: number }
/** The sapling and the boat of each wood. */
export const SAPLING_OF: Readonly<Record<string, string>>
export const BOAT_OF: Readonly<Record<string, string>>
export const DOOR_OF: Readonly<Record<string, string>>
/** the item a house block takes in a world whose tree is `wood` (its planks, log and door of his tree's wood). */
export function houseWood(id: string, wood?: string | null): string
/** The tile a house block is drawn with in a world whose tree is `wood`. */
export function houseTile(tile: string, wood?: string | null): string
export const READINGS: Readonly<Record<'pickaxe' | 'book' | 'bed' | 'ingot' | 'totem' | 'emerald' | 'grass' | 'cobble', string>>
export const DEFAULT_HOTBAR: readonly Readonly<HotbarSlot>[]
export const TIER_NAME: Readonly<Record<string, string>>
export const TOOLS: readonly ('pickaxe' | 'shovel' | 'axe' | 'hoe')[]
export const ITEM_NAMES: Readonly<Record<string, string>>
/** The game's 16-stackers (none in his world yet). */
export const STACK16: ReadonlySet<string>
export function stackOf(id: string): number
/** A survival inventory's slots: 36 (the hotbar's 9 included). */
export const SLOTS: number
export function toolId(tool: string, tier: string): string
export function isItem(id: unknown): boolean
export function itemName(id: string): string
export function hotbarOf(v: unknown): HotbarSlot[] | null
export function layoutOr(v: unknown): HotbarSlot[]
/** Do two layout keys hold the same item? */
export function sameThing(a: string | null | undefined, b: string | null | undefined, tier: string): boolean
export function steveOrder(tier: string, wood?: string | null): string[]
export function hotbarPlan(layout: unknown, items: Readonly<Record<string, number>> | null | undefined, tier: string, wood?: string | null): HotbarPlan
export function slotForHand(plan: HotbarPlan, hand: string | null | undefined, tier: string): { i: number; swapped: boolean } | null
/** A block's faces as the pack's tiles: [top, side]. */
export const BLOCK_FACES: Readonly<Record<string, readonly [string, string]>>
/** cheap: a block as the cube of its tiles ('cube.<top>.<side>') when the pack has them (the band). */
export function drawName(id: string | null | undefined, cheap?: boolean): string | null
/** each food's [hunger points, saturation] (Java); 'cakeSlice' is a use of a placed cake. */
export const FOOD: Readonly<Record<string, readonly [number, number]>>
/** (card 15): his pumpkin stem's stages (dry farmland) and a pumpkin's time beside it once grown. */
export const STEM_GROW_MS: number
export const PUMPKIN_MS: number
/** His pumpkin stem at t (pt: planted, bone meal's stages, last harvest): its age, whether a pumpkin stands, when it grew or will. */
export function stemState(pt: { t?: number; b?: number; h?: number | null } | null | undefined, t: number): { age: number; grown: boolean; at: number } | null
/** (card 15): the side his stem set the pumpkin that grew at `at` on: 'w' (left) or 't' (right). */
export function pumpkinSideOf(seed: string | null | undefined, at: number): 'w' | 't'
