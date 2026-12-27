// what the drawings read of the mod's own atoms, held in this module's memory, so that a drawing
// awaits nothing from the host once each atom has been read once. His /hb status all on a busy PC (a builder's tests,
// Edge, pictures being taken): ui.render spinner 10.3 s (four reads one after another, its own code nothing), the band
// 5.3 s and the world behind the chat 5.3 s (their own code 0.86 s and 0.24 s; the rest waits on the host and on the
// other hooks run meanwhile). A drawing's time now holds its own work only.
//
// How it stays true (the app's types, and what the test kit showed):
//   - an atom not held yet (the first drawing after a start or a reload) is read and awaited, as before; its answer is
//     held, unless a write of it came meanwhile (the write's value is newer);
//   - every write of these atoms in the mod's code hands the value it wrote here (heldWrote, at each update and
//     $.state.set of off, options, textures, widget, hud, demo, events, pointer, live and labBand). A state.set hook
//     was tried first: the kit showed it does not hear the mod's own writes made outside a hook (the refresh's);
//   - a drawing that took its values from memory made no read, so the app has not subscribed it to those atoms (the
//     kit: a read subscribes a drawing only when it is answered while the drawing runs; one left unawaited did not
//     draw the site again). So a write that changes a held value a drawing used draws everything again
//     ($.ui.invalidate, folded to one per moment here and to ten a second at most by the app), as the subscription did;
//   - values are copied in and out (structuredClone): a drawing gets its own copy, as each read gave it before;
//   - the clock: in the app $.clock.now is the wall clock. A drawing asks it (not awaited) at most every CHECK_MS;
//     while its last answer lay between Date.now before and after the ask (5 s either side), a drawing takes
//     Date.now without a wait. A test's mock clock is not the wall clock: awaited, as before;
//   - the session's id: held once read, asked again (not awaited) at most every minute; a change draws again.
// One process is one session, so this memory is that session's. register forgets it (forgetHeld).

/** What an atom says of itself (the app's Atom: its address and initial value). */
export type HeldAtom<T> = { readonly ref: { readonly plugin: string; readonly key: string; readonly id?: string }; readonly initial: T }
/** What can draw everything again: the engine's $ (a plain host in a test has no ui: its throw is caught). */
type Redraws = { ui: { invalidate: (event: 'ui.render') => void } }
type Entry = { has: boolean; v: unknown; seq: number; served: boolean }

/** How far the engine's clock may stand from the wall clock around an ask and still be taken for it (a test's mock
 *  clock stands days or hours away). */
export const WALL_SLACK_MS = 5_000
/** The clock is asked again at most this often (real time). */
export const CHECK_MS = 5_000
/** The session's id is asked again at most this often (it does not change in a process; a check all the same). */
export const SESSION_CHECK_MS = 60_000

const held = new Map<string, Entry>()
const keyOf = (a: HeldAtom<unknown>): string | null => (a && a.ref && a.ref.id === undefined ? `${a.ref.plugin}/${a.ref.key}` : null)
const tick: () => number = typeof performance === 'object' && performance !== null && typeof performance.now === 'function' ? () => performance.now() : () => Date.now()
const copy = <T>(v: T): T => (v === null || typeof v !== 'object' ? v : structuredClone(v))

/** The held value of `a` (a copy) at once when there is one; else `ask()` (the caller's `read($, a)`) to await, its
 *  answer held unless a write of the atom came since it was asked. */
export function heldRead<T>(a: HeldAtom<T>, ask: () => Promise<T>): T | Promise<T> {
  const k = keyOf(a as HeldAtom<unknown>)
  if (!k) return ask()
  let e = held.get(k)
  if (!e) held.set(k, (e = { has: false, v: undefined, seq: 0, served: false }))
  if (e.has) {
    e.served = true
    return copy(e.v as T)
  }
  const ent = e
  const seq = ent.seq
  return ask().then((v) => {
    if (ent.seq === seq) {
      ent.v = copy(v)
      ent.has = true
    }
    return v
  })
}

/** The held value of `a` (a copy), or null, without taking it for a drawing. */
export function heldPeek<T>(a: HeldAtom<T>): { v: T } | null {
  const k = keyOf(a as HeldAtom<unknown>)
  const e = k ? held.get(k) : undefined
  return e && e.has ? { v: copy(e.v as T) } : null
}

/** `v`, just read and awaited by a drawing (which the app thereby subscribed to the atom): held, and a write of it
 *  draws nothing more (the app draws that drawing again itself). Hands `v` back. */
export function heldKeep<T>(a: HeldAtom<T>, v: T): T {
  const k = keyOf(a as HeldAtom<unknown>)
  if (!k) return v
  let e = held.get(k)
  if (!e) held.set(k, (e = { has: false, v: undefined, seq: 0, served: false }))
  e.v = copy(v)
  e.has = true
  e.seq++
  e.served = false
  return v
}

/** Whether every one of `xs` is at hand (none is a read still to await). */
export const allHeld = (xs: readonly unknown[]): boolean => !xs.some((x) => x instanceof Promise)

/** Everything drawn again, once per moment however many held values changed in it. Never throws. */
let redrawing = false
function redrawHeld($: Redraws): void {
  if (redrawing) return
  redrawing = true
  void Promise.resolve().then(() => {
    redrawing = false
    try {
      $.ui.invalidate('ui.render')
    } catch {
      // the next event draws it
    }
  })
}

/** A write of `a` landed with `v` (what update resolved, or what $.state.set was given): held when a drawing reads
 *  the atom, and everything drawn again when a drawing took the old value from memory and the value changed. Hands
 *  `v` back. Never throws. */
export function heldWrote<T>($: Redraws, a: HeldAtom<T>, v: T): T {
  try {
    const k = keyOf(a as HeldAtom<unknown>)
    const e = k ? held.get(k) : undefined
    if (!e) return v
    const changed = e.served && (!e.has || JSON.stringify(v) !== JSON.stringify(e.v))
    e.v = copy(v)
    e.has = true
    e.seq++
    if (changed) redrawHeld($)
  } catch {
    // held as it was: the next write or a start corrects it
  }
  return v
}

// ---------- the clock ----------
let wallOk = false
let clockAsked = -Infinity
/** Whether the drawing should ask the engine's clock now (not awaited unless it must). */
export const clockDue = (): boolean => !wallOk || tick() - clockAsked >= CHECK_MS
/** The time for a drawing: `p` is the engine's clock asked now (clockDue), or null. Date.now() while the engine's
 *  clock has been the wall clock; else `p` to await. */
export function heldClock(p: Promise<number> | null): number | Promise<number> {
  if (p) {
    clockAsked = tick()
    const before = Date.now()
    const c = p.then((v) => {
      wallOk = typeof v === 'number' && v >= before - WALL_SLACK_MS && v <= Date.now() + WALL_SLACK_MS
      return v
    })
    c.catch(() => undefined)
    if (!wallOk) return c
  }
  return Date.now()
}

// ---------- the session's id ----------
let session: { id: string } | null = null
let sessionAsked = -Infinity
/** Whether the drawing should ask the session's id now. */
export const sessionDue = (): boolean => !session || tick() - sessionAsked >= SESSION_CHECK_MS
/** The session's id for a drawing: `p` is $.session.id() asked now (sessionDue), or null. The held id at once when
 *  there is one (a changed answer is kept and `changed` is called, to draw again); else `p` to await. */
export function heldSession(p: Promise<string | null> | null, changed: () => void): string | null | Promise<string | null> {
  if (p) {
    sessionAsked = tick()
    const had = session
    const c = p.then((id) => {
      if (typeof id === 'string' && id) {
        const was = session
        session = { id }
        if (had && was && was.id !== id) changed()
      }
      return id
    })
    c.catch(() => undefined)
    if (!had) return c
    return had.id
  }
  return session ? session.id : null
}

/** Forgets everything held: a start of the mod's code (register), and tests. */
export function forgetHeld(): void {
  held.clear()
  redrawing = false
  wallOk = false
  clockAsked = -Infinity
  session = null
  sessionAsked = -Infinity
}

/** For /hb status all: how many atoms are held, and whether the drawings take the wall clock. */
export function heldWords(): string {
  const n = [...held.values()].filter((e) => e.has).length
  return `drawings read from memory: ${n} atoms held; the clock ${wallOk ? 'is the wall clock (no wait)' : 'is asked'}; the session ${session ? 'held' : 'not read yet'}`
}
