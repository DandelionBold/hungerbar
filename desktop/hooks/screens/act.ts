// The Screens part's state: what each pane shows (the screens atom) and the Statistics counters (the stats atom, kept
// in $.store under STATS_KEY). The validator reads an atom only in the file that declares it, so every read and write of
// these two is here, as functions the screens import. Every write is made only when the value changed; nothing here
// throws.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { HbScreens, HbStats } from '../../types'
import { countersFrom, emptyCounters, flushCounters, isEmptyCounters, STATS_KEY } from './counters.ts'
import type { Counters, Own } from './counters.ts'

export type { HbScreens }
export const SCREENS0: HbScreens = { menu: 'menu', menuPage: 'options', page: 'options', tab: 'Commands', query: '', statsTab: 'General', invView: 'steve', invSlot: null, importPath: '', said: null }

// (screens-3: the Options pages are the game's own: an older page id is not one of them)
const screensA = atom({ plugin: 'hungerbar', key: 'screens' } as const, SCREENS0, { shape: 'screens-3' })
const statsA = atom({ plugin: 'hungerbar', key: 'stats' } as const, null, { shape: 'stats-1' })
// read to tell a desktop session (the mod's refresh writes the view only there); keys and tag equal to register.tsx's
const hudA = atom({ plugin: 'hungerbar', key: 'hud' } as const, null, { shape: 'hud-4' })

/** What the panes show, every key present. Reading it subscribes the drawing. */
export async function readScreens($: EngineInterface): Promise<HbScreens> {
  return { ...SCREENS0, ...(await read($, screensA)) }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Changes what the panes show; writes only when something changed. Never throws. */
export async function setScreens($: EngineInterface, patch: Partial<HbScreens>): Promise<void> {
  try {
    const now = await readScreens($)
    const next = { ...now, ...patch }
    if (!same(now, next)) await update($, screensA, (v) => ({ ...SCREENS0, ...v, ...patch }))
  } catch {
    // the pane keeps what it shows
  }
}

/** The line under a pane's buttons: the answer to the last press (null clears it). */
export async function say($: EngineInterface, pane: string, text: string | null): Promise<void> {
  await setScreens($, { said: text === null ? null : { pane, text } })
}

// ---------- the counters ----------
// Every session of the PC counts into the one record under STATS_KEY. Each session shows `mem` (the record as it last
// read or wrote it, plus its own counts since) and keeps `own`: its counts not yet in the store (`pending`) and its last
// write until the record is seen to hold it (`sent`). A flush reads the record fresh, adds its own counts and writes
// that (counters.ts flushCounters), so a session never writes back another's figures it read earlier: before this,
// each flush wrote the session's whole copy and the last session to flush wiped the others' counts since their load.
// The store has no compare-and-set; the record's per-session marks find a write lost to another session's made from an
// older read, and the counts are added again (counters.ts flushCounters says when). `own` is held in the stats atom with
// `mem`, so a reload keeps it.
let mem: Counters | null = null
let own: Own = { pending: null, sent: null }
let queue: Promise<unknown> = Promise.resolve()
let desk = false

/** A desktop surface is in this session: counting is on (the Statistics are the desktop app's). */
export function noteDesktop(): void {
  desk = true
}

async function current($: EngineInterface): Promise<Counters> {
  if (mem) return mem
  const now = await $.clock.now()
  const held = await read($, statsA).catch(() => null)
  if (held) {
    mem = countersFrom(held, now)
    // this session's own counts not stored yet, and its last write, kept beside them through a reload
    const since = mem.since
    own = {
      pending: held.pending ? countersFrom(held.pending, since) : null,
      sent: held.sent && typeof held.sent.seq === 'number' ? { seq: held.sent.seq, d: countersFrom(held.sent.d, since) } : null,
    }
    return mem
  }
  let stored: unknown = null
  try {
    stored = await $.store.get(STATS_KEY)
  } catch {
    // a fresh set
  }
  mem = countersFrom(stored, now)
  own = { pending: null, sent: null }
  return mem
}

/** The atom's value: the counters shown, and this session's own not stored yet and last write (absent when none). */
const heldOf = (m: Counters, o: Own): HbStats => ({
  ...m,
  ...(o.pending && !isEmptyCounters(o.pending) ? { pending: o.pending } : {}),
  ...(o.sent ? { sent: o.sent } : {}),
})

/** The counters for a drawing: the atom's (subscribing it), else the store's as they stand, else none yet. */
export async function readStats($: EngineInterface): Promise<Counters | null> {
  const held = await read($, statsA)
  if (held) return countersFrom(held, held.since)
  try {
    const stored = await $.store.get(STATS_KEY)
    return stored ? countersFrom(stored, 0) : null
  } catch {
    return null
  }
}

/** Counts one thing in a desktop session: `f` gives the new counters (the same object when nothing changed), applied
 *  to the counters shown and to this session's own not stored yet (every count function adds, so the same `f` makes
 *  both). One at a time, in order; the atom is written on each change, the store at flushStats. Never throws. */
export function bump($: EngineInterface, f: (c: Counters, now: number) => Counters): Promise<void> {
  const run = async () => {
    try {
      if (!desk && (await read($, hudA).catch(() => null)) === null) return
      desk = true
      const c = await current($)
      const now = await $.clock.now()
      const n = f(c, now)
      if (n === c) return
      mem = n
      own.pending = f(own.pending ?? emptyCounters(c.since), now)
      const held = heldOf(n, own)
      await update($, statsA, () => held)
    } catch {
      // that one is not counted
    }
  }
  const p = queue.then(run, run)
  queue = p
  return p
}

/** Adds this session's own counts to the record as stored now (read just before the write) and writes it (a turn's end,
 *  the session's end): counters.ts flushCounters, which clears them only once the write went through and finds a write
 *  another session's dropped. The counters shown become the record, the other sessions' counts included. Nothing of its
 *  own and no write to check: nothing is read or written. Never throws. */
export function flushStats($: EngineInterface): Promise<void> {
  const run = async () => {
    if (!mem || (!own.pending && !own.sent)) return
    try {
      const me = await $.session.id().catch(() => 'no-session')
      const now = await $.clock.now()
      const shown = await flushCounters({ get: () => $.store.get(STATS_KEY), set: (v) => $.store.set(STATS_KEY, v) }, me, own, now, mem.since)
      if (shown) mem = shown
    } catch {
      // what was not written stays in `own`: the next flush adds it
    }
    try {
      const held = heldOf(mem, own)
      await update($, statsA, () => held)
    } catch {
      // the atom catches up at the next count
    }
  }
  const p = queue.then(run, run)
  queue = p
  return p
}

/** Loads the counters into the atom at a desktop session's start, so Statistics has them before anything is counted. */
export async function startStats($: EngineInterface): Promise<void> {
  try {
    desk = true
    const c = await current($)
    const want = heldOf(c, own)
    const held = await read($, statsA)
    if (!held || !same(held, want)) await update($, statsA, () => want)
  } catch {
    // Statistics reads the store instead
  }
}

/** Forgets the in-memory copy (tests). */
export function resetStats(): void {
  mem = null
  own = { pending: null, sent: null }
  desk = false
  queue = Promise.resolve()
}
