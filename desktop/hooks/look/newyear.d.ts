// Types of newyear.js (hand-written; keep in step with it). New Year's countdown and fireworks.
import type { Defs } from './kit.js'

export const COUNT_MS: number
export const MARKS: readonly number[]
export const MARK_MS: number
export const HAPPY_MS: number
export const AHEAD_MS: number
export const HAPPY: string
export const COUNT: string
export const SOON: string
export const FLASH_R: number
export const SPARK_TICKS: number
export const DYES: Readonly<Record<string, string>>
export const STAGES: readonly { from: number; to: number; cycle: number; hold: number }[]
/** The New Year's midnight a picture is about (epoch ms), or null. */
export function newYearIn(opts: unknown, view: unknown): number | null
/** The next moment the pictures must be drawn again by themselves (epoch ms), after now. */
export function newYearNextAt(T: number | null, now: number): number | null
export function markLine(T: number, now: number): { text: string; agoMs: number } | null
export type Standing = { kind: 'count' | 'happy'; from: number; to: number }
export function standing(T: number, now: number, live: boolean, free?: number, front?: boolean): Standing[]
export const TITLE_FROM: number
export const TITLE_IN: number
export const TITLE_STAY: number
export const TITLE_OUT: number
export const TITLE_MS: number
export const TITLE_K: number
export const SUB_K: number
export const TITLE_Y: number
export const SUB_Y: number
export const FADE_STEP: number
export const LANE_K: number
/** A title of a New Year, on over [from, to) (epoch ms); sub: its subtitle; fade: with the game's default times. */
export type NewYearTitle = { text: string; color: string; sub: string | null; from: number; to: number; fade: boolean }
export function titlesOf(T: number): NewYearTitle[]
export function titleNear(T: number | null, now: number): boolean
export function titleAt(T: number | null, now: number, still?: boolean): (NewYearTitle & { alpha: number }) | null
export function titleNextAt(T: number | null, now: number, still?: boolean): number | null
/** The titles in the world behind the chat, one in each free lane. */
export function titles(d: Defs, lay: { W: number; H: number; M: number; view: number; hide: number[] }, o: { T: number; now: number; live: boolean; anyway?: boolean }): string
export function standingLine(d: Defs, s: Standing, cx: number, y: number, o: { T: number; now: number; live: boolean; plain: boolean; backing: (t: string) => string }): string
export function rise(n: number): number
export function spread(n: number): number
export function fall(n: number): number
export function sparks(shape: 'small' | 'large' | 'star' | 'creeper' | 'burst', n?: number): [number, number][]
export function fireworks(d: Defs, lay: { W: number; H: number; gy: number; M: number; view: number; hide: number[] }, o: { T: number; now: number; live: boolean; slow?: number; anyway?: boolean; few?: boolean }): string
