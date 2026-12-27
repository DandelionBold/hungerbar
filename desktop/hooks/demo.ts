// /hb demo <state>: every demo state of the look's own demo data (look/states.js and look/demo.js), by its name there,
// drawn in place of the live reading until "demo off". The demo's times are moved to when it started, so its clocks
// read as they do on the design pages; a moment demo plays its one-shot once from that start, then its view stays.
// The view carries the demo's name, so the look draws its DEMO plate. Pure: no engine, no clock.
import type { HbDemo, HudView } from '../types'
import { EXTRA, EXTRA_MOMENTS } from './look/demo.js'
import type { HudMoments } from './look/hud.js'
import { POP_MS, REGEN_S } from './look/hud.js'
import { GOLD_MS, TOTEM_MS } from './events.ts'
import { newYearNextAt } from './look/newyear.js'
import { barNextAt } from './look/winter.js'
import { MOMENTS as LOOK_MOMENTS, NOW as DEMO_NOW, STATES } from './look/states.js'
import type { DemoEntry } from './look/states.js'

export type { HbDemo }

/** Every demo, by name, in the design pages' order: the base states, their moments, the extra states, the extra moments. */
export const DEMO_ENTRIES: Readonly<Record<string, DemoEntry>> = { ...STATES, ...LOOK_MOMENTS, ...EXTRA, ...EXTRA_MOMENTS }
export const DEMOS: readonly string[] = Object.keys(DEMO_ENTRIES)

/** How long each one-shot plays (the look's own lengths): a moment 2 s, Regeneration after a refill 10 s, the action
 *  bar 3 s, a toast 6.2 s (the game's slides). */
export const DEMO_MOMENT_MS = 2_000
export const DEMO_NEWS_MS = 3_000
export const DEMO_TOAST_MS = 6_200
const MOMENT_LENGTH: Record<keyof HudMoments, number> = {
  hitAgoMs: DEMO_MOMENT_MS, refillAgoMs: REGEN_S * 1000, eatAgoMs: DEMO_MOMENT_MS, levelAgoMs: DEMO_MOMENT_MS, heldAgoMs: DEMO_MOMENT_MS, totemAgoMs: TOTEM_MS, goldAgoMs: GOLD_MS,
}

/** The demo's name as the look spells it, from what the person typed (any case, any spacing), or null. */
export function demoNamed(raw: string): string | null {
  const want = raw.trim().replace(/\s+/g, ' ').toLowerCase()
  if (!want) return null
  return DEMOS.find((n) => n.toLowerCase() === want) ?? null
}

/** "new year 15:00", as the person typed it: that time today (epoch ms), 'past' when it is over, or null for other words. */
export function newYearTime(raw: string, now: number): number | 'past' | null {
  const m = /^new year (?:at )?(\d{1,2})[:.](\d{2})$/i.exec(raw.trim().replace(/\s+/g, ' '))
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null
  const at = new Date(now).setHours(Number(m[1]), Number(m[2]), 0, 0)
  return at > now ? at : 'past'
}

const moved = (ms: number | null | undefined, by: number): number | null => (typeof ms === 'number' && Number.isFinite(ms) ? ms + by : null)

/** The demo's view, its times moved from the design pages' NOW to the demo's start, marked with its name; null for an
 *  unknown name. */
export function demoView(d: HbDemo): HudView | null {
  const entry = DEMO_ENTRIES[d.name]
  if (!entry) return null
  const v = entry.view as HudView
  const by = d.t0 - DEMO_NOW
  const ny = newYearAt(d)
  return {
    ...v,
    five: { ...v.five, resetMs: moved(v.five.resetMs, by) },
    week: v.week ? { ...v.week, resetMs: moved(v.week.resetMs, by) } : null,
    cache: { ...v.cache, endedAt: moved(v.cache.endedAt, by) },
    // (a demo's meal, its time moved with the rest, so the golden apple's eat is his own)
    ...(v.world && v.world.inv && typeof (v.world.inv as { ate?: unknown }).ate === 'number' ? { world: { ...v.world, inv: { ...v.world.inv, ate: moved((v.world.inv as { ate: number }).ate, by) } } } : {}),
    ...(ny !== null ? { world: { ...v.world, newYear: ny } as HudView['world'] } : {}),
    demo: d.name,
  }
}
/** a New Year demo's midnight, by its start; null for every other demo. */
function newYearAt(d: HbDemo): number | null {
  if (typeof d.at === 'number') return d.at
  const w = DEMO_ENTRIES[d.name]?.view.world as { newYear?: number } | undefined
  return moved(w?.newYear, d.t0 - DEMO_NOW)
}

/** The view to draw: the demo's in place of the live one while a demo is on. */
export function applyDemo(live: HudView, d: HbDemo | null): HudView {
  // (New Year at a time he named: his own reading and world stay, only the day is New Year's)
  if (d && typeof d.at === 'number') return { ...live, world: { ...live.world, season: 'newyear', newYear: d.at } as HudView['world'], demo: 'new year' }
  return (d && demoView(d)) || live
}

/** What a demo adds to the look's options at `now`: its one-shots, aged from its start and dropped once they end; the
 *  F1 view (hidden); the 3x a demo is shown at. */
export type DemoOpts = {
  moments?: HudMoments
  news?: { text: string; agoMs: number }
  toast?: { title: string; text: string; icon: string; agoMs: number }
  hidden?: boolean
  scale?: 2 | 3
  /** fast mode on (the Speed effect). */
  fast?: boolean
  /** items that just landed in his hotbar, by id: ms since (look/hud.js POP_MS). */
  pops?: Record<string, number>
  /** a demo with its own time of day (New Year's midnight). */
  tick?: number
}

const momentsOf = (entry: DemoEntry): HudMoments => ({ ...(entry.moments ?? {}), ...(entry.opts?.moments ?? {}) })

export function demoOpts(d: HbDemo | null, now: number): DemoOpts {
  const entry = d ? DEMO_ENTRIES[d.name] : undefined
  if (!d || !entry) return {}
  const age = Math.max(0, now - d.t0)
  const out: DemoOpts = {}
  const m0 = momentsOf(entry)
  const moments: HudMoments = {}
  for (const k of Object.keys(m0) as (keyof HudMoments)[]) {
    const ago = (m0[k] ?? 0) + age
    if (ago < MOMENT_LENGTH[k]) moments[k] = ago
  }
  if (Object.keys(moments).length) out.moments = moments
  const news = entry.opts?.news
  if (news && news.agoMs + age < DEMO_NEWS_MS) out.news = { text: news.text, agoMs: news.agoMs + age }
  const toast = entry.opts?.toast
  if (toast && toast.agoMs + age < DEMO_TOAST_MS) out.toast = { ...toast, agoMs: toast.agoMs + age }
  if (entry.opts?.hidden) out.hidden = true
  if ((entry.opts as { fast?: boolean } | undefined)?.fast) out.fast = true
  // (a pop plays its 5 ticks once from the demo's start; kept twice that, for Gentle)
  const pops = entry.opts?.pops
  if (pops) { const o: Record<string, number> = {}; for (const [id, ms] of Object.entries(pops)) if (ms + age < 2 * POP_MS) o[id] = ms + age; if (Object.keys(o).length) out.pops = o }
  if (entry.show?.scale === 3) out.scale = 3
  if (typeof entry.opts?.tick === 'number') out.tick = entry.opts.tick
  return out
}

/** When the demo's next one-shot ends (epoch ms), so the band is drawn again then, or null. */
export function demoNextAt(d: HbDemo | null, now: number): number | null {
  const entry = d ? DEMO_ENTRIES[d.name] : undefined
  if (!d || !entry) return null
  const ends: number[] = []
  const m0 = momentsOf(entry)
  for (const k of Object.keys(m0) as (keyof HudMoments)[]) ends.push(d.t0 + MOMENT_LENGTH[k] - (m0[k] ?? 0))
  if (entry.opts?.news) ends.push(d.t0 + DEMO_NEWS_MS - entry.opts.news.agoMs)
  if (entry.opts?.toast) ends.push(d.t0 + DEMO_TOAST_MS - entry.opts.toast.agoMs)
  for (const ms of Object.values(entry.opts?.pops ?? {})) ends.push(d.t0 + 2 * POP_MS - ms)
  const T = newYearAt(d), ny = newYearNextAt(T, now), bar = barNextAt(T, now)
  if (ny !== null) ends.push(ny)
  if (bar !== null) ends.push(bar)
  const after = ends.filter((t) => t > now)
  return after.length ? Math.min(...after) : null
}
