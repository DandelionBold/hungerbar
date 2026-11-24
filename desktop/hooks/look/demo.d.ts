// Types of demo.js (hand-written; keep in step with it). The look's extra demo states and the screens' demo data.
import type { DemoEntry, DemoView } from './states.js'
import type { HudOpts } from './hud.js'

export type { DemoEntry, DemoView }
export const EXTRA: Record<string, DemoEntry>
/** One-shot moments driven by opts (toast, news, held name). */
export const EXTRA_MOMENTS: Record<string, DemoEntry>
export const SCREEN_DEMO: {
  inventory: Record<string, { view: DemoView; opts: { now: number; clock: (ms: number) => string; moments?: HudOpts['moments'] }; hoverEffect?: number; note: string }>
  options: Record<string, { page: string; values?: Record<string, unknown>; facts?: Record<string, unknown>; hover?: string; note: string }>
}
