// Types for look/winter.js.
import type { Defs } from './kit.js'

export const FALL_S: number
export const BAR_MS: number
export function winterIn(opts: unknown, view: unknown): number | null
export function snowfall(d: Defs, W: number, gy: number, o: { now: number; live: boolean; slow?: number }): string
export function barAt(T: number | null, now: number): { text: string; share: number; done?: boolean } | null
export function barNextAt(T: number | null, now: number): number | null
export function bossBar(d: Defs, lay: { M: number; view: number; hide: number[] }, T: number, now: number): string
