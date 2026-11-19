// look/mobs.js: the game's mobs, the page's models drawn as the world's SVG with CSS keyframes.
export type Box = { uv: [number, number]; o: [number, number, number]; s: [number, number, number]; m?: boolean; g?: number }
export type Part = { n: string; p: number[]; rx?: number; look?: boolean; boxes: Box[]; like?: string; tex?: string; parent?: string; leg?: string; layer?: string; [k: string]: unknown }
export type Model = { tex: string; attr: number; baby?: boolean; parts: Part[]; coats?: Record<string, (t: string) => Part[]> }
export type Pose = Record<string, { rx: number; p: number[]; sy: number }>
export const B: number
export const TICK: number
export const MS: number
export const WOOL: Readonly<Record<string, string>>
export const MOB_TEX: Readonly<Record<string, string>>
export const MODELS: Readonly<Record<'cow' | 'sheep' | 'lamb' | 'chicken' | 'wolf' | 'bee', Model>>
export const SINE: string
export const WOLF_LOOK: number
export const BEE_BOB_MS: number
export const LOOK_MS: number
export function mobStep(attr: number, mod?: number): number
export function mobPxMs(attr: number, mod?: number): number
export function hasMobTex(tex: string): boolean
export function wornParts(kind: string, coats?: string[]): Part[]
export function mobRig(d: unknown, kind: string, parts: Part[], face: 'R' | 'L', attrs: (p: Part, face: string) => string | [string, string], yaw?: unknown, mirror?: boolean): string
export function mobPose(kind: string, s: Record<string, unknown>, parts?: Part[]): Pose
export function partTf(p: Part, q: { rx: number; p: number[]; sy: number }, face: string): { x: number; y: number; r: number; sy: number }
export function lookPitch(dx: number, dy: number): number
export function mobStill(d: unknown, kind: string, x: number, y: number, face: 'R' | 'L', s?: Record<string, unknown>, extra?: string): string
export function simMob(kind: string, tl: unknown, D: number, o?: { loop?: boolean; fx?: Record<string, unknown>; start?: Record<string, unknown>; ageAt?: number }): Record<string, unknown>[]
export function keyName(d: unknown, P: string, body: string): string
export function animClass(d: unknown, P: string, cls: string, value: string): string
export function mobAnim(d: unknown, P: string, kind: string, sim: Record<string, unknown>[], m: Record<string, unknown>, cls: string, eps?: { pos?: number; r?: number }): string
export function strideOf(kind: string, mod?: number): { amt: number; ms: number }
export function wolfFigure(d: unknown, P: string, cls: string, now: number, live: boolean, face?: 'R' | 'L', which?: 'walk' | 'stand' | 'sit'): string
export function wolfFigures(d: unknown, P: string, cls: string, now: number, live: boolean, face?: 'R' | 'L'): { walk: string; stand: string; sit: string }
export function beeFigure(d: unknown, P: string, cls: string, now: number, live: boolean, face?: 'R' | 'L', nectar?: boolean): string
export function herdFigure(d: unknown, P: string, cls: string, kind: string, x: number, y: number, face: 'R' | 'L', s?: Record<string, unknown>, now?: number, live?: boolean, seed?: number): string
