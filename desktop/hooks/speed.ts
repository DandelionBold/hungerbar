// (under the app's red lines "the hooks worker is wedged" and "the hooks worker was replaced"): the
// mod notices by itself when it is slow, and when its code was started again, and says so in /hb status.
//
// What the app gives (.claude-plugin/types): a hook's budget is its OWN time (HookBudget: the clock stops while it
// waits on next(e) or a $ call); the worker that runs the hooks is stopped and replaced when it does not answer (seen
// in his chat at about 5 s); a later session.start "runs its hooks alone: an enable, a worker respawn, or a reload",
// with nothing in the event to say which; a hook's .catch handler is told why the hook failed (next.error: 'timeout',
// or 'throw' with the message, "its hooks worker ended under it" among them). So:
//   - each hook of the mod times itself: hookIn at its start, below(t, next(e)) around the chain beneath it (not its
//     own time), hookOut(t, kind, result) at its end. Its $ calls are inside the figure (the app does not count them),
//     so a figure here is at least the app's own count of that hook. timed(kind, f) times one synchronous piece (the
//     band's picture, the world behind the chat, the HUD's reading in a refresh, which runs after a hook);
//   - the figures stay in this module's memory: per kind the slowest in each ten-minute slot of the last hour, how many
//     were timed, and every hook over 2 s. Measuring writes nothing; keepSpeed writes them to the speed atom at most
//     once a minute, from the 15 s timer (never while a hook draws), and only when they changed;
//   - the speed atom is held by the app for the session, so it outlives a reload and a replaced worker. At each start
//     of the mod's code (noteStart, once per module life, from register.tsx's arm) the newest file time of the mod's code
//     is read ($.fs.list, four folders) and set beside the last start's: changed means a reload after a file change; the
//     same means the app started the code again with no file changed, a replaced worker; the last worker's hooks over
//     2 s in its last 10 minutes say "after a slow hook", and a failure the app reported to a .catch near the start
//     names the hook it ended.
// The hook that wedges a worker never finishes, so its own time is never measured: the restart, the hooks timed
// before it and the app's report to a .catch are what can be seen.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { HbCaughtHook, HbSlowHook, HbSpeed, HbSpeedSlot, HbStart } from '../types'

/** A hook this slow is counted as slow. */
export const SLOW_MS = 2_000
/** The limit /hb status names: the app replaced the worker after about 5 s without an answer (his chat). The
 *  types give a hook 10 s of its own time (HookBudget.ms); the worker's watchdog is not in them. */
export const LIMIT_MS = 5_000
/** The figures are written to the speed atom at most this often. */
export const KEEP_EVERY_MS = 60_000
export const HOUR_MS = 3_600_000
/** The slowest of each kind is kept per ten-minute slot, six of them: the last hour. */
export const SLOT_MS = 600_000
export const SLOTS = 6
export const STARTS_MAX = 20
export const SLOW_MAX = 20
export const CAUGHT_MAX = 10
/** A restart comes "after a slow hook" when the worker before it timed one over 2 s this long before it. */
export const SLOW_BEFORE_MS = 600_000
/** A failure the app reported to a .catch this near a start is told with it. */
export const CAUGHT_NEAR_MS = 120_000

/** What this worker measured (the beat's fields; kept equal to types/index.d.ts HbSpeed's beat by test/speed.test.tsx). */
export type Speed = { kinds: Record<string, HbSpeedSlot[]>; n: Record<string, number>; slow: HbSlowHook[]; caught: HbCaughtHook[] }
export type { HbCaughtHook, HbSlowHook, HbSpeed, HbStart }
export const emptySpeed = (): Speed => ({ kinds: {}, n: {}, slow: [], caught: [] })
export const SPEED0: HbSpeed = { v: 1, starts: [], beat: null }

const speedA = atom({ plugin: 'hungerbar', key: 'speed' } as const, SPEED0, { shape: 'speed-1' })

// ---------- pure: the figures ----------
const slotOf = (at: number): number => Math.floor(at / SLOT_MS)
/** The slots still inside the last hour at `at`. */
const inHour = (slots: readonly HbSpeedSlot[], at: number): HbSpeedSlot[] => slots.filter(([k]) => k > slotOf(at) - SLOTS && k <= slotOf(at))

/** One hook of `kind` took `ms` at `at` (epoch ms): its slot's slowest, its count, a slow one. Mutates `sp` (it is
 *  called on every hook, so it allocates only for a new slot or a slow hook; a `part` of a hook is never counted as a
 *  slow hook of its own). True when something worth keeping
 *  changed (a slot's slowest, a new slot, a slow hook); a count alone is not. */
export function noteMs(sp: Speed, kind: string, ms: number, at: number, part = false): boolean {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return false
  const v = Math.round(ms)
  sp.n[kind] = (sp.n[kind] ?? 0) + 1
  const k = slotOf(at)
  const slots = sp.kinds[kind] ?? (sp.kinds[kind] = [])
  const last = slots[slots.length - 1]
  let changed = false
  if (last && last[0] === k) {
    if (v > last[1]) {
      last[1] = v
      changed = true
    }
  } else {
    slots.push([k, v])
    if (slots.length > SLOTS) slots.splice(0, slots.length - SLOTS)
    changed = true
  }
  if (ms >= SLOW_MS && !part) {
    sp.slow.push({ at, kind, ms: v })
    if (sp.slow.length > SLOW_MAX) sp.slow.splice(0, sp.slow.length - SLOW_MAX)
    changed = true
  }
  return changed
}

/** The app told a hook's .catch why it failed (next.error: HookFailure): kept with when and which hook. Mutates. */
export function noteCaughtIn(sp: Speed, kind: string, err: unknown, at: number): void {
  const e = (err && typeof err === 'object' ? err : {}) as { kind?: unknown; message?: unknown }
  const why = typeof e.message === 'string' && e.message.trim() ? e.message.trim().slice(0, 160) : undefined
  sp.caught.push({ at, kind, how: e.kind === 'timeout' ? 'timeout' : 'throw', ...(why ? { why } : {}) })
  if (sp.caught.length > CAUGHT_MAX) sp.caught.splice(0, sp.caught.length - CAUGHT_MAX)
}

export type KindRow = { kind: string; ms: number; n: number }
/** Each kind timed in the last hour with its slowest there, slowest first. Pure. */
export function kindsIn(sp: Speed, at: number): KindRow[] {
  const out: KindRow[] = []
  for (const [kind, slots] of Object.entries(sp.kinds)) {
    const live = inHour(slots, at)
    if (live.length) out.push({ kind, ms: Math.max(...live.map(([, ms]) => ms)), n: sp.n[kind] ?? 0 })
  }
  return out.sort((a, b) => b.ms - a.ms || (a.kind < b.kind ? -1 : 1))
}
export const slowestIn = (sp: Speed, at: number): KindRow | null => kindsIn(sp, at)[0] ?? null
/** The hooks over 2 s in the last hour. Pure. */
export const slowIn = (sp: Speed, at: number): HbSlowHook[] => sp.slow.filter((s) => s.at <= at && at - s.at < HOUR_MS)

/** The figures to keep: the last hour's slots, the last hour's slow hooks, the last day's failures. Pure. */
export function beatOf(sp: Speed, at: number): NonNullable<HbSpeed['beat']> {
  const kinds: Record<string, HbSpeedSlot[]> = {}
  for (const [kind, slots] of Object.entries(sp.kinds)) {
    const live = inHour(slots, at)
    if (live.length) kinds[kind] = live.map(([k, ms]) => [k, ms])
  }
  return { at, kinds, n: { ...sp.n }, slow: slowIn(sp, at), caught: sp.caught.filter((c) => at - c.at < 24 * HOUR_MS) }
}

/** A new worker takes the last one's figures of the last hour (its memory went with it), merged with what it timed
 *  itself already. Mutates `sp`; counts are this worker's own. */
export function seedFrom(sp: Speed, beat: HbSpeed['beat'], at: number): void {
  if (!beat) return
  for (const [kind, slots] of Object.entries(beat.kinds ?? {})) {
    if (!Array.isArray(slots)) continue
    const mine = new Map<number, number>((sp.kinds[kind] ?? []).map(([k, ms]) => [k, ms]))
    for (const s of inHour(slots.filter((x) => Array.isArray(x) && typeof x[0] === 'number' && typeof x[1] === 'number'), at)) mine.set(s[0], Math.max(mine.get(s[0]) ?? 0, s[1]))
    sp.kinds[kind] = [...mine.entries()].sort((a, b) => a[0] - b[0]).slice(-SLOTS).map(([k, ms]) => [k, ms])
  }
  const seen = (l: readonly { at: number; kind: string }[], x: { at: number; kind: string }) => l.some((y) => y.at === x.at && y.kind === x.kind)
  const slow = (beat.slow ?? []).filter((s) => at - s.at < HOUR_MS && !seen(sp.slow, s))
  sp.slow = [...slow, ...sp.slow].sort((a, b) => a.at - b.at).slice(-SLOW_MAX)
  const caught = (beat.caught ?? []).filter((c) => at - c.at < 24 * HOUR_MS && !seen(sp.caught, c))
  sp.caught = [...caught, ...sp.caught].sort((a, b) => a.at - b.at).slice(-CAUGHT_MAX)
}

// ---------- pure: the starts ----------
/** This start of the mod's code, told from the last one: the first in this session's run of the app; a reload (the
 *  newest file time of the mod's code moved); or a restart (the same files: the app started the code again, which it
 *  does for a worker it replaced), with the last worker's slowest hook over 2 s in its last 10 minutes. With no file
 *  time on either side, a restart (it cannot be told). Pure. */
export function startOf(prev: readonly HbStart[], newest: number | null, at: number, beat: HbSpeed['beat']): HbStart {
  const last = prev[prev.length - 1]
  if (!last) return { at, why: 'start', newest }
  if (newest !== null && last.newest !== null && newest !== last.newest) return { at, why: 'reload', newest }
  const before = (beat?.slow ?? []).filter((s) => s.at <= at && at - s.at <= SLOW_BEFORE_MS).sort((a, b) => b.ms - a.ms || b.at - a.at)[0]
  return { at, why: 'restart', newest, ...(before ? { slow: before } : {}) }
}

const pad = (n: number): string => String(n).padStart(2, '0')
/** "14:02", this PC's time. */
export function clockAt(at: number): string {
  const d = new Date(at)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const sameDay = (a: number, b: number): boolean => new Date(a).toDateString() === new Date(b).toDateString()
/** "0.08 s", "0.81 s", "2.3 s". */
export const secs = (ms: number): string => `${(ms / 1000).toFixed(ms < 1000 ? 2 : 1)} s`

/** The starts of today that were not the session's first: the reloads and the restarts. Pure. */
export const restartsToday = (starts: readonly HbStart[], at: number): HbStart[] => starts.filter((s) => s.why !== 'start' && s.at <= at && sameDay(s.at, at))

/** The failure the app reported to a .catch near a start, if any. */
const caughtNear = (s: HbStart, caught: readonly HbCaughtHook[]): HbCaughtHook | undefined =>
  caught.filter((c) => Math.abs(c.at - s.at) <= CAUGHT_NEAR_MS).sort((a, b) => Math.abs(a.at - s.at) - Math.abs(b.at - s.at))[0]

/** A start in a few words, for the short line: "a reload at 14:02", "a restart after a slow hook at 15:10". Pure. */
export function startShort(s: HbStart, caught: readonly HbCaughtHook[] = []): string {
  if (s.why === 'start') return `the start at ${clockAt(s.at)}`
  if (s.why === 'reload') return `a reload at ${clockAt(s.at)}`
  const c = caughtNear(s, caught)
  if (s.slow || c?.how === 'timeout') return `a restart after a slow hook at ${clockAt(s.at)}`
  return c ? `a restart after a failed hook at ${clockAt(s.at)}` : `a restart at ${clockAt(s.at)}`
}
/** A start with its reason, for /hb status all. Pure. */
export function startLong(s: HbStart, caught: readonly HbCaughtHook[] = []): string {
  if (s.why === 'start') return `${clockAt(s.at)} the start of this session's mod`
  if (s.why === 'reload') return `${clockAt(s.at)} a reload: the mod's files changed`
  const c = caughtNear(s, caught)
  const why = s.slow
    ? `after a slow hook: ${s.slow.kind} took ${secs(s.slow.ms)} at ${clockAt(s.slow.at)}`
    : c ? `the app ended ${c.kind} (${c.how === 'timeout' ? 'it ran out of time' : c.why ?? 'it failed'})`
      : s.newest === null ? 'could not tell whether the files changed' : 'no file changed, so the app started the mod again'
  return `${clockAt(s.at)} a restart: ${why}`
}

/** The one line of /hb status: "speed: slowest hook 0.81 s (limit 5 s); 0 slow in the last hour; restarts today: 1
 *  (a reload at 14:02)". Pure. */
export function speedLine(sp: Speed, starts: readonly HbStart[], at: number): string {
  const top = slowestIn(sp, at)
  const today = restartsToday(starts, at)
  const shown = today.slice(-3).map((s) => startShort(s, sp.caught))
  const restarts = today.length ? `${today.length} (${today.length > 3 ? 'the last 3: ' : ''}${shown.join('; ')})` : 'none'
  return `speed: slowest hook ${top ? secs(top.ms) : 'not timed yet'} (limit ${LIMIT_MS / 1000} s); ${slowIn(sp, at).length} slow in the last hour; restarts today: ${restarts}`
}

/** The lines /hb status all adds: every kind timed in the last hour, the slow hooks, the app's reports, the starts. */
export function speedDetail(sp: Speed, starts: readonly HbStart[], at: number): string[] {
  const kinds = kindsIn(sp, at)
  const slow = slowIn(sp, at)
  const caught = sp.caught.filter((c) => c.at <= at && sameDay(c.at, at))
  return [
    `speed, how: each hook's own time, the app calls it waited on included and the hooks beneath it not; the slowest of each kind in the last hour, the worker before this one's included; over ${SLOW_MS / 1000} s is slow`,
    ...(kinds.length ? kinds.slice(0, 40).map((k) => `speed, ${k.kind}: ${secs(k.ms)} (timed ${k.n} ${k.n === 1 ? 'time' : 'times'} by this worker)`) : ['speed: nothing timed yet']),
    `speed, slow in the last hour: ${slow.length ? slow.map((s) => `${s.kind} ${secs(s.ms)} at ${clockAt(s.at)}`).join('; ') : 'none'}`,
    `speed, hooks the app stopped today: ${caught.length ? caught.map((c) => `${c.kind} at ${clockAt(c.at)} (${c.how === 'timeout' ? 'ran out of time' : c.why ?? 'failed'})`).join('; ') : 'none'}`,
    `speed, starts of the mod in this session: ${starts.length ? starts.slice(-8).map((s) => startLong(s, sp.caught)).join('; ') : 'none noted yet'}`,
  ]
}

// ---------- the measuring (memory only) ----------
const mem: Speed = emptySpeed()
let dirty = false
/** When the atom was last written, on $.clock. */
let keptAt = -Infinity
let started = false
/** A clock for durations: the worker's own, monotonic; the wall clock where there is none. */
const tick: () => number = typeof performance === 'object' && performance !== null && typeof performance.now === 'function' ? () => performance.now() : () => Date.now()
/** $.clock.now() less Date.now(), taken at the start: the hooks stamp their times without a $ call, on $.clock's time
 *  (0 in the app, where both are the wall clock; a test's clock is its own). */
let offset = 0
const wall = (): number => Date.now() + offset

/** A hook's timer: when it began and how long it waited on the hooks beneath it. */
export type Tick = { t0: number; below: number }
/** how many of the mod's timed hooks are running now (begun, not yet ended), and when the last began: a
 *  start's warm-up (sites/kept.ts) runs only between hooks, so no hook's time holds its work. A hook that threw before
 *  its end is let go after BUSY_MAX_MS. */
let open = 0
let lastIn = -Infinity
export const BUSY_MAX_MS = 2_000
/** True while a timed hook of the mod is running (one begun less than BUSY_MAX_MS ago). */
export const hooksBusy = (): boolean => open > 0 && tick() - lastIn < BUSY_MAX_MS
/** At a hook's start. */
export function hookIn(): Tick {
  open++
  lastIn = tick()
  return { t0: lastIn, below: 0 }
}
/** Around a hook's next(e): the chain beneath is not the hook's own time. Settles as `p` does. */
export function below<T>(t: Tick, p: Promise<T> | T): Promise<T> {
  const s = tick()
  return Promise.resolve(p).finally(() => {
    t.below += tick() - s
  })
}
/** What a hook's `next` says of its budget (HookBudget: the clock stops while a `next(e)` or a `$` call is in flight). */
export type BudgetOf = { budget?: { ms?: unknown; remainingMs?: unknown } }
/** At a hook's end: its time is noted under `kind`; `r` is handed back as it is. Never throws. With the hook's `next`
 * the app's own count of it too, under "<kind>, its own code": the hook's time less every wait on a `$`
 *  call, so a slow figure tells the mod's work from the host's answers. */
export function hookOut<T>(t: Tick, kind: string, r: T, next?: BudgetOf): T {
  if (open > 0) open--
  try {
    if (noteMs(mem, kind, tick() - t.t0 - t.below, wall())) dirty = true
    const b = next?.budget
    if (b && typeof b.ms === 'number' && typeof b.remainingMs === 'number' && b.ms > 0 && Number.isFinite(b.remainingMs)) {
      if (noteMs(mem, `${kind}, its own code`, b.ms - b.remainingMs, wall(), true)) dirty = true
    }
  } catch {
    // only a measure
  }
  return r
}
/** The monotonic clock the figures use, for a part timed across awaits (noteSince). */
export const clockMs = (): number => tick()
/** A part of a hook, from `t0` (clockMs) to now, under `kind` (the band's reads, the world behind the
 *  chat's; inside a hook, so never longer than it). Never throws. */
export function noteSince(kind: string, t0: number): void {
  try {
    if (noteMs(mem, kind, tick() - t0, wall(), true)) dirty = true
  } catch {
    // only a measure
  }
}
/** tests only: forgets the hooks' figures measured so far (the atom is not touched). */
export function forgetSpeed(): void {
  mem.kinds = {}
  mem.n = {}
  mem.slow = []
  mem.caught = []
}
/** The start's own work (register.tsx's arm: not a hook, so not among the hooks' figures): each step's time in this
 *  module's life, for /hb status all. Memory only. */
const startParts: [string, number][] = []
/** One step of the start took `ms`. Never throws. */
export function noteStartPart(step: string, ms: number): void {
  try {
    if (startParts.length < 24 && Number.isFinite(ms)) startParts.push([step, Math.round(ms)])
  } catch {
    // only a measure
  }
}
/** "the pack 120 ms; the reading 40 ms": the start's steps, or null before any. Pure over the module's memory. */
export const startPartsLine = (): string | null => (startParts.length ? startParts.map(([s, ms]) => `${s} ${ms} ms`).join('; ') : null)
/** Times one synchronous piece of work under `kind` (it throws as `f` does). */
export function timed<T>(kind: string, f: () => T): T {
  const t0 = tick()
  try {
    return f()
  } finally {
    try {
      if (noteMs(mem, kind, tick() - t0, wall())) dirty = true
    } catch {
      // only a measure
    }
  }
}
/** In a hook's .catch: the app said why the hook failed (next.error). Never throws. */
export function noteCaught(kind: string, err: unknown): void {
  try {
    noteCaughtIn(mem, kind, err, wall())
    dirty = true
  } catch {
    // only a record
  }
}

// ---------- the atom: once a start, then at most once a minute ----------
/** The folders of the mod's code: a reload follows a change in them. */
const CODE_DIRS = ['hooks', 'hooks/look', 'hooks/screens', 'hooks/sites'] as const
async function codeNewest($: EngineInterface): Promise<number | null> {
  try {
    const root = $.plugin.root
    let newest = -1
    for (const d of CODE_DIRS) {
      for (const f of await $.fs.list(`${root}/${d}`)) if (f.kind === 'file' && f.mtimeMs > newest) newest = f.mtimeMs
    }
    return newest > 0 ? newest : null
  } catch {
    return null
  }
}

/** The mod's code started (register.tsx's arm, once per module life, desktop only, never while drawing): the start is
 *  told from the last one and kept, and the last worker's figures of the last hour are taken over. Never throws. */
export async function noteStart($: EngineInterface): Promise<void> {
  if (started) return
  started = true
  try {
    const at = await $.clock.now()
    offset = at - Date.now()
    const newest = await codeNewest($)
    const held = await read($, speedA)
    seedFrom(mem, held?.beat ?? null, at)
    const start = startOf(held?.starts ?? [], newest, at, held?.beat ?? null)
    keptAt = at
    dirty = false
    await update($, speedA, (v): HbSpeed => ({ v: 1, starts: [...(v?.starts ?? []), start].slice(-STARTS_MAX), beat: beatOf(mem, at) }))
  } catch {
    // the next start tries again; the figures stay in memory
  }
}

/** Writes the figures when they changed, at most once a minute (the 15 s timer calls it; never while drawing). Nothing
 *  changed: not even the clock is asked. */
export async function keepSpeed($: EngineInterface): Promise<void> {
  if (!started || !dirty) return
  try {
    const at = await $.clock.now()
    if (at - keptAt < KEEP_EVERY_MS) return
    keptAt = at
    dirty = false
    await update($, speedA, (v): HbSpeed => ({ v: 1, starts: v?.starts ?? [], beat: beatOf(mem, wall()) }))
  } catch {
    dirty = true
  }
}

/** /hb status's line, and with `all` the detail. Never throws. */
export async function speedWords($: EngineInterface, all: boolean): Promise<string[]> {
  const at = wall()
  let starts: readonly HbStart[] = []
  try {
    starts = (await read($, speedA))?.starts ?? []
  } catch {
    starts = []
  }
  const parts = startPartsLine()
  return all ? [speedLine(mem, starts, at), ...speedDetail(mem, starts, at), ...(parts ? [`speed, this start's own work (not a hook): ${parts}`] : [])] : [speedLine(mem, starts, at)]
}
