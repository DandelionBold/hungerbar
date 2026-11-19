// Types of ground.js (hand-written; keep in step with it). The dig zone and his routes over it.
/** at: where the dig order stands (its index; absent: at the first solid cell); under: the biome's block under the top when it is not dirt. */
export type Zone = { cells: string[]; grass: Record<number, number>; at?: number; under?: string; /** ladders on the back wall of open cells, [c, r] */ lad?: [number, number][] }
export type Cell = [number, number]
export type Edit = { c: number; r: number; from: string; to: string; t: number; grass?: number; /** a ladder hung (1) or taken down (-1) in the cell */ lad?: number }
export type Act = { t0: number; t1: number; kind: 'dig' | 'pillar' | 'place' | 'climb'; tool?: string; item?: string; cell?: Cell; dir: number }
export type Ground = { zx: number; keep?: [number, number][]; z: Zone | null; blocks?: Record<string, number>; tier?: string | null; top?: string }
export type Route = { path: [number, number, number][]; acts: Act[]; edits: Edit[]; z: Zone | null; blocks: Record<string, number>; t: number; x: number; y: number; stuck: boolean; short?: boolean }
export type Lap = { D: number; legs: { x0: number; x1: number; t0: number; t1: number; p1: number; act?: string; y?: number }[]; path: [number, number, number][]; acts: Act[]; edits: Edit[] }
export type Plan = { pre: Lap[]; loop: Lap; P: number }
export const B: number
export const SPEED: number
export const STRIDE_MS: number
export const JUMP: { h: number; ms: number }
export const STEP_MS: number
export const PILLAR_MS: number
export const PILLAR_PUT_MS: number
export const PLACE_MS: number
export const DELAY_MS: number
export const FALL_MS: number[]
export function fallMs(n: number): number
export const COL0: number
export const NCOL: number
export const NROW: number
export const ZONE: number
export const UNDER: Record<string, string>
export function underOf(biome: string | null | undefined): string
export function natural(r: number, under?: string): string
export function naturalIn(z: Zone | null | undefined, r: number): string
export function inWin(c: number): boolean
export function zone0(under?: string | null): Zone
export function cellOf(z: Zone | null | undefined, c: number, r: number): string
export function withCell(z: Zone | null | undefined, c: number, r: number, v: string): Zone
export function solid(v: string | null | undefined): boolean
export function depthOf(z: Zone | null | undefined, c: number): number
export function cellAt(z: Zone | null | undefined, c: number, r: number, t: number, grassy?: boolean): string
export function touched(z: Zone | null | undefined): boolean
export const CELL_RE: RegExp
export function zoneFrom(v: unknown): Zone | null
export const ORDER: Cell[]
export function nextTarget(z: Zone | null | undefined): Cell | null
export function holeSpot(z: Zone | null | undefined): Cell | null
export function cursorOf(z: Zone | null | undefined): number
export function putInHole(z: Zone | null | undefined, cr: Cell, v: string): Zone
export function restart<T extends Zone | null | undefined>(z: T): T
export function standFor(cr: Cell, zx: number, z?: Zone | null): { c: number; x: number }
export function inReach(s: { c: number }, d: number, cr: Cell): boolean
export const SPEEDS: Record<string, number>
export function kindOf(v: string): string
export function toolFor(v: string): 'shovel' | 'axe' | 'pickaxe'
export function breakMs(v: string, tier: string | null | undefined, rightTool?: boolean): number
export const PILLAR_BLOCKS: string[]
export const FILL_BLOCKS: string[]
export function dropOf(v: string, top?: string | null): string | null
export function grassBack(seed: string, c: number, t: number): number
export function route(g: Ground | null, x0: number, y0: number, x1: number, t0?: number, seed?: string): Route
export function fillRoute(g: Ground | null, x0: number, y0: number, t0?: number, seed?: string): Route
export function pathAt(path: [number, number, number][], t: number): { x: number; y: number } | null
export function before(z: Zone | null, edits: Edit[] | null | undefined): Zone | null
export function upTo(z: Zone | null, edits: Edit[] | null | undefined, t: number): Zone | null
export function strollPlan(flat: { D: number; legs: Lap['legs'] }, home: { x: number; y: number }, g: Ground, origin?: number): Plan
export function lapAt(plan: Plan, ms: number): { lap: Lap; at: number; t0: number; last: boolean }
export function strollEdits(plan: Plan, ms: number): Edit[]

/** is a ladder hung in the cell; the zone with one hung or taken down. */
export function ladderAt(z: Zone | null | undefined, c: number, r: number): boolean
export function withLadder(z: Zone | null | undefined, c: number, r: number, on: boolean): Zone
export const LADDER_SPEED: number
