// Types of states.js (hand-written; keep in step with it). The look's base demo states, at a fixed NOW.
import type { HudOpts, LookView } from './hud.js'

/** A demo view: a HudView plus the look's optional fields (spend, fableOther, respawn...). */
export type DemoView = LookView & Record<string, unknown>
/** One demo: its view, what the look draws it with, and a note for the design pages. */
export type DemoEntry = { view: DemoView; opts?: HudOpts; moments?: HudOpts['moments']; show?: { width?: number; scale?: 2 | 3 }; note: string }

/** The fixed time every demo view is written at (epoch ms). */
export const NOW: number
export const STATES: Record<string, DemoEntry>
/** The moments section: a state plus which one-shot plays (`moments`). */
export const MOMENTS: Record<string, DemoEntry>
