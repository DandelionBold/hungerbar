// (measured on a busy PC, right after a reload: the band 2.2 to 3.3 s, the world behind
// the chat 2.8 to 3.5 s; later drawings a tenth of that). After a reload every session's hooks worker starts the
// mod's code again, and the look's first pictures run its code for the first time: each function compiled and run cold,
// about three times a warm picture's work, inside the hooks, while the start's own work (the pack, the reading) runs in
// the same worker and every hook in flight waits for the others. So the first pictures after a start are not drawn in a
// hook at all:
//   - the last band and window world pictures are kept in the session's "kept" atom (held by the app for the session, so
//     it outlives a reload), written from the 15 s timer at most every five minutes and only when they changed (never while
//     a hook draws);
//   - while the look is cold, the band and the world behind the chat answer with the kept picture of the same size (at
//     most KEPT_MAX_MS old), and the look's code is warmed outside every hook: a small band and a small window world,
//     drawn with our own drawings and thrown away, each only while no hook of the mod runs (speed.ts hooksBusy), then
//     everything is drawn again ($.ui.invalidate). With no kept picture of that size (a new session, a resized window)
//     the picture is drawn at once, cold, as before.
// Takes the engine's `$` by shape only where it can, so the pure parts run in a test without the engine.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { HbKept, HbKeptBand, HbKeptWorld } from '../../types'
import { hooksBusy, noteStartPart } from '../speed.ts'
import { warmBand, warmWorld } from './look-warm.ts'

export type { HbKept, HbKeptBand, HbKeptWorld }
export const KEPT0: HbKept = { band: null, world: null }
/** A kept picture older than this is not shown (its readings would be too far from now). */
export const KEPT_MAX_MS = 15 * 60_000
/** The kept pictures are written at most this often (the two are up to 200k characters: about 2 MB an hour a session). */
export const KEEP_EVERY_MS = 5 * 60_000
/** The warm-up waits for the hooks between its pieces at most this long, then runs anyway. */
export const WARM_WAIT_MAX_MS = 3_000
/** How often the warm-up looks whether the hooks are done. */
export const WARM_POLL_MS = 25

const keptA = atom({ plugin: 'hungerbar', key: 'kept' } as const, KEPT0, { shape: 'kept-1' })

// ---------- what was drawn last (memory) ----------
let lastBand: HbKeptBand | null = null
let lastWorld: HbKeptWorld | null = null
/** The pictures last written to the atom (their times), so an unchanged picture is not written again. */
let keptBandAt = -1
let keptWorldAt = -1
let keptAt = -Infinity

/** The band was drawn (its picture, for its width in CSS px, at `at`; null: drawn but not to keep, a demo's): its code
 *  is warm. Memory only; never throws. */
export function noteBandPicture(pic: { source: string; alt: string; w: number; h: number } | null, width: number, at: number): void {
  if (pic) lastBand = { source: pic.source, alt: pic.alt, w: pic.w, h: pic.h, width, at }
  bandCold = false
}
/** The window world was drawn (for the app's viewport in cells, at `at`; null: drawn but not to keep, a demo's or one
 *  before the first reading): its code is warm. Memory only; never throws. */
export function noteWorldPicture(pic: { source: string; alt: string } | null, viewport: { columns?: unknown; rows?: unknown } | null | undefined, at: number): void {
  const columns = Number(viewport?.columns), rows = Number(viewport?.rows)
  if (pic && Number.isFinite(columns) && Number.isFinite(rows)) lastWorld = { source: pic.source, alt: pic.alt, columns, rows, at }
  worldCold = false
}

/** Writes the last pictures when one changed, at most every KEEP_EVERY_MS (the 15 s timer, never while a hook draws). */
export async function keepPictures($: EngineInterface): Promise<void> {
  const b = lastBand, w = lastWorld
  if ((!b || b.at === keptBandAt) && (!w || w.at === keptWorldAt)) return
  try {
    const now = await $.clock.now()
    if (now - keptAt < KEEP_EVERY_MS) return
    keptAt = now
    keptBandAt = b ? b.at : keptBandAt
    keptWorldAt = w ? w.at : keptWorldAt
    await update($, keptA, (v): HbKept => ({ band: b ?? v?.band ?? null, world: w ?? v?.world ?? null }))
  } catch {
    // the next tick tries again
  }
}

// ---------- the start: cold until warmed ----------
/** Whether the band's and the world's code has run in this module's life (a drawing, or the warm-up). */
let bandCold = true
let worldCold = true
let warming: Promise<void> | null = null
let warmNote = 'not needed yet'
export const lookCold = (): { band: boolean; world: boolean } => ({ band: bandCold, world: worldCold })
export const keptWords = (): string => warmNote
/** The module's start again (a test). */
export function resetKept(): void {
  lastBand = null
  lastWorld = null
  keptBandAt = -1
  keptWorldAt = -1
  keptAt = -Infinity
  bandCold = true
  worldCold = true
  warming = null
  warmNote = 'not needed yet'
}

/** The kept band for this width, fresh enough; null otherwise. Pure over its inputs. */
export function keptBandFor(kept: HbKept | null | undefined, width: number, now: number): HbKeptBand | null {
  const b = kept?.band
  return b && typeof b.source === 'string' && b.width === width && now - b.at >= 0 && now - b.at < KEPT_MAX_MS ? b : null
}
/** The kept window world for this viewport, fresh enough; null otherwise. Pure over its inputs. */
export function keptWorldFor(kept: HbKept | null | undefined, viewport: { columns?: unknown; rows?: unknown } | null | undefined, now: number): HbKeptWorld | null {
  const w = kept?.world
  return w && typeof w.source === 'string' && w.columns === Number(viewport?.columns) && w.rows === Number(viewport?.rows) && now - w.at >= 0 && now - w.at < KEPT_MAX_MS ? w : null
}

/** The band, while the look is cold: the kept picture for this width, with the warm-up started; null to draw at once. */
export async function coldBand($: EngineInterface, width: number, now: number): Promise<HbKeptBand | null> {
  if (!bandCold) return null
  const k = keptBandFor(await read($, keptA), width, now)
  if (k) startWarm($)
  return k
}
/** The world behind the chat, while the look is cold: the kept picture for this viewport (fresh at the clock's now), with
 *  the warm-up started; null to draw at once. */
export async function coldWorld($: EngineInterface, viewport: { columns?: unknown; rows?: unknown } | null | undefined): Promise<HbKeptWorld | null> {
  if (!worldCold) return null
  // (one wait on the host for both)
  const [kept, now] = await Promise.all([read($, keptA), $.clock.now()])
  const k = keptWorldFor(kept, viewport, now)
  if (k) startWarm($)
  return k
}

/** One pause through the host, a few ms: the hooks that came meanwhile go first. Never throws. */
function pause($: EngineInterface, ms: number): Promise<void> {
  return new Promise<void>((done) => {
    try {
      $.clock.after(ms, () => done())
    } catch {
      done()
    }
  })
}
/** Waits until no hook of the mod runs (at most WARM_WAIT_MAX_MS). */
async function between($: EngineInterface): Promise<void> {
  const t0 = performance.now()
  await pause($, 1)
  while (hooksBusy() && performance.now() - t0 < WARM_WAIT_MAX_MS) await pause($, WARM_POLL_MS)
}


/** Starts the warm-up once: each piece between hooks, then everything drawn again. Never throws, never writes state. */
export function startWarm($: EngineInterface): void {
  if (warming) return
  warming = (async () => {
    const t0 = performance.now()
    let ms = 0
    for (const [cold, piece] of [[() => bandCold, warmBand], [() => worldCold, warmWorld]] as const) {
      if (!cold()) continue
      await between($)
      const p0 = performance.now()
      try {
        piece()
      } catch {
        // drawn cold later, as before
      }
      ms += performance.now() - p0
    }
    bandCold = false
    worldCold = false
    warmNote = `the look's code warmed off the hooks in ${Math.round(ms)} ms of work (${Math.round(performance.now() - t0)} ms in all); the kept pictures stood in meanwhile`
    noteStartPart('the look warmed (kept pictures shown)', ms)
    try {
      $.ui.invalidate('ui.render')
    } catch {
      // the next change draws it
    }
  })().catch(() => undefined)
}
