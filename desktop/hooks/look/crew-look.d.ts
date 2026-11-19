// Types of crew-look.js (hand-written; keep in step with it): the helpers' creatures in the world.
import type { Crew, CrewItem } from './crew.js'

export const BEE_SPEED: number
export const BEE_FLOWER_MS: number
export const BEE_HIVE_MS: number
export const GOLEM_SPEED: number
export const GOLEM_AT_MS: number
export const LOOP_S: number
export const LOOP_H: number
export const LOOP_A: number
/** The golems' lane, GUI px from its copper chest's left edge. */
export const LANE: { xa: number; xb: number; chest: number; w: number }
export const TRADES: [string, string][]
/** An allay's place on its figure eight at u (0..1 of a loop) from where the loop begins, A wide, and which way it faces. */
export function loopAt(u: number, A: number): [number, number, number]
/** Where an allay is at time t: out from S to Q (where its loop begins), then on its loop; out: its flight's ms. */
export function allayAt(a: CrewItem, t: number, S: [number, number], Q: [number, number], A: number): { x: number; y: number; f: number; out: number }
/** An allay's place in the sky from its slot: where its loop begins, and the loop's width. */
export function allayPlace(slot: number, sky: [number, number] | [number, number, number]): { Q: [number, number]; A: number }
/** A bee's own lane (0..2) from its agent's id. */
export function beeLane(id: string): number
/** A golem's own third of the cycle and its item (0..2) from its job's id. */
export function golemKey(id: string): number
export function golemShift(id: string): number
export type BeeCycle = { fly: number; at: number; home: number; D: number }
export function beeCycle(hx: number, fx: number): BeeCycle
export function beeAt(cy: BeeCycle, m: number): { k: number; nectar: boolean; inside: boolean; f: number; at?: boolean }
export type GolemCycle = { take: number; go: number; put: number; back: number; D: number; walk: number }
export function golemCycle(xa: number, xb: number): GolemCycle
export function golemAt(cy: GolemCycle, xa: number, xb: number, m: number): { x: number; f: number; walking: boolean; carry: boolean }
/** The creatures' SVG for the world's layers, the parrot for his rig, the way he turns to watch an allay fly off. */
export function crewScene(ctx: {
  d: unknown; P: string; W: number; gy: number; now: number; live: boolean; slow?: number; dim: string; crew: Crew; total?: { subs: number }
  sprite: (d: unknown, name: string, mine?: boolean) => { href: string; w: number; h: number } | null
  phased: (...a: unknown[]) => string; oneShot: (...a: unknown[]) => string; routeKeys: (...a: unknown[]) => string; stepKeys: (...a: unknown[]) => string; SINE: string
  steve: { x: number; y: number; f: number }; spots: { hives: number[]; villagers: number[]; flowers: number[]; farm?: number; lane: number | null }; sky: [number, number] | [number, number, number]; rightX?: number
}): { back: string; front: string; mobs: string; shoulder: string; flyer: string; watch: number; notes: string[] }
