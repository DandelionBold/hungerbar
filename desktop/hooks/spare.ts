// a spare copy of the mod's saved data, and putting it back by itself. The app keeps
// $.store in one JSON file and does not force its writes to the disk; a PC that goes down during one can leave the
// file all zeros: every setting, house and world is then gone from the mod. Now:
//   - once a day a session writes a copy of the whole store to <cache>/spare/, off the drawing (keepSpare, from the
//     15 s timer). Two files take turns, so a copy cut short by the next power cut still leaves the day before's;
//   - at a start, before anything is read from the store, a store the app calls malformed is replaced by the newest
//     good copy (rescueStore), the damaged file kept beside the copies.
// Tried in the app itself (2.1.337, a throwaway plugin): on a file of zeros $.store.get and set both reject with "store
// file <path> is malformed (...)"; after $.fs.write of a good text the store answers at once; with `ifVersion` one of
// several sessions writes it and the others miss. A store that is only busy says something else, and is left alone.
import { hungerbarCacheDir } from './cache-dir.ts'
import type { EnvHost } from './cache-dir.ts'
import { OPTIONS_KEY } from './options.ts'

export type SpareHost = EnvHost & {
  store: { get: (key: string) => Promise<unknown>; keys: () => Promise<string[]> }
  fs: {
    read: (path: string) => Promise<string>
    write: (path: string, data: string, options?: { ifVersion: number }) => Promise<unknown>
    stat: (path: string) => Promise<{ size: number; mtimeMs: number; version?: number }>
    copy: (from: string, to: string) => Promise<void>
    rename: (from: string, to: string) => Promise<void>
  }
  clock: { now: () => Promise<number>; after: (ms: number, f: () => void) => unknown }
  ui: { toast: (text: string) => unknown }
}
type Spare = { v: 1; at: number; store: Record<string, unknown> }

export const SPARE_EVERY_MS = 24 * 3_600_000
/** How often a session looks whether a copy is due (one look: two $.fs.stat), and how long after its start it first does. */
export const SPARE_LOOK_MS = 30 * 60_000
export const SPARE_FIRST_MS = 2 * 60_000
export const SPARE_SLOTS = ['saved-a.json', 'saved-b.json'] as const
/** A damaged file must stand unchanged this long before it is replaced (a write of the app's may be under way). */
export const RESCUE_WAIT_MS = 2_000
/** Not worth keeping: what only says how things stand right now. */
const passing = (key: string): boolean => key === 'arm-log-v1' || key.startsWith('mode@')

let nextLook: number | null = null
let looking = false
let lastAt: number | null = null
let rescued: string | null = null
/** A reload of the module, or a test, starts clean. */
export function resetSpare(): void {
  nextLook = lastAt = rescued = null
  looking = false
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** A copy as written, or null when it is not a whole one with his options in it. Pure. */
export function spareFrom(text: string): Spare | null {
  try {
    const o = JSON.parse(text) as Partial<Spare>
    return isObject(o) && o.v === 1 && Number.isFinite(o.at) && isObject(o.store) && isObject(o.store[OPTIONS_KEY]) ? (o as Spare) : null
  } catch {
    return null
  }
}
/** The store's file in the app's own words, when it says that file is malformed; else null (busy, missing, refused).
 *  Only the mod's own file in the app's store folder is taken. Pure. */
export function damagedPath(message: string): string | null {
  const m = /store file (.+?\.json) is malformed/.exec(message)
  const p = m ? m[1]!.replace(/\\/g, '/') : ''
  return /\/plugins\/store\/hungerbar[\w.-]*\.json$/.test(p) ? p : null
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "22 Dec 17:13" in his own time. */
function when(at: number): string {
  const d = new Date(at), two = (n: number) => String(n).padStart(2, '0')
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${two(d.getHours())}:${two(d.getMinutes())}`
}

/** The spare copies' folder. */
async function folder($: SpareHost): Promise<string> {
  return `${await hungerbarCacheDir($)}/spare`
}
/** The store's file when the app calls it malformed, else null. */
async function damaged($: SpareHost): Promise<string | null> {
  try {
    await $.store.get(OPTIONS_KEY)
    return null
  } catch (e) {
    return damagedPath(String((e as Error)?.message ?? e))
  }
}

/** Writes a spare copy when the newest is a day old. One look every half hour, never at a store that cannot be read or
 *  that holds no options (an empty store never takes a good copy's place). True when a copy was written. Never throws. */
export async function keepSpare($: SpareHost): Promise<boolean> {
  if (looking) return false
  looking = true
  try {
    const now = await $.clock.now()
    if (nextLook === null) nextLook = now + SPARE_FIRST_MS
    if (now < nextLook) return false
    nextLook = now + SPARE_LOOK_MS
    const dir = await folder($)
    const ages = await Promise.all(SPARE_SLOTS.map((s) => $.fs.stat(`${dir}/${s}`).then((x) => x.mtimeMs, () => 0)))
    const newest = Math.max(...ages)
    if (newest > 0) lastAt = newest
    if (newest > 0 && now - newest < SPARE_EVERY_MS) return false
    const store: Record<string, unknown> = {}
    for (const k of await $.store.keys()) if (!passing(k)) store[k] = await $.store.get(k)
    const text = JSON.stringify({ v: 1, at: now, store } satisfies Spare)
    if (!spareFrom(text)) return false
    const slot = `${dir}/${SPARE_SLOTS[ages[0]! <= ages[1]! ? 0 : 1]}`
    // written beside it, read back whole, then moved over the older copy in one step
    // (one name for it, so a session cut short leaves at most one; two sessions at once: the second finds it moved)
    const part = `${slot}.new`
    await $.fs.write(part, text)
    if ((await $.fs.read(part)) !== text) return false
    await $.fs.rename(part, slot)
    lastAt = now
    return true
  } catch {
    return false // the next look tries again
  } finally {
    looking = false
  }
}

/** At a start, before the store is read: a store the app calls malformed gets the newest good copy back. Returns when it
 *  was put back (or another session did), else 'fine' (it reads, or fails for another reason) or 'none' (damaged, and
 *  there is no copy, or it could not be written). Never throws. */
export async function rescueStore($: SpareHost): Promise<'fine' | 'put back' | 'none'> {
  try {
    const path = await damaged($)
    if (!path) return 'fine'
    const first = await $.fs.stat(path)
    await new Promise<void>((r) => void $.clock.after(RESCUE_WAIT_MS, () => r()))
    if (!(await damaged($))) return 'put back' // another session's rescue, or the app's write ended
    const st = await $.fs.stat(path)
    if (st.size !== first.size || st.mtimeMs !== first.mtimeMs || typeof st.version !== 'number') return 'none'
    const dir = await folder($)
    const copies = (await Promise.all(SPARE_SLOTS.map((s) => $.fs.read(`${dir}/${s}`).then(spareFrom, () => null)))).filter((x): x is Spare => x !== null)
    const best = copies.sort((a, b) => b.at - a.at)[0]
    if (!best) return 'none'
    // the damaged file first: what it still holds is his
    await $.fs.copy(path, `${dir}/damaged-${Math.round(st.mtimeMs)}.json`)
    // the file is asked again, not the write's answer: it may have landed whatever that says, or another session's did
    const wrote = (await $.fs.write(path, JSON.stringify(best.store, null, 2), { ifVersion: st.version }).catch(() => null)) as { isSet?: boolean } | null
    if (await damaged($)) return 'none'
    rescued = when(best.at)
    if (wrote?.isSet !== true) return 'put back' // that session says it aloud
    try {
      $.ui.toast(`Hungerbar: your saved settings were damaged (a power cut can do that). Put back from the copy of ${rescued}.`)
    } catch {
      // /hb status says it too
    }
    return 'put back'
  } catch {
    return 'none'
  }
}

/** For /hb status: what was put back at this start; null when nothing was. */
export function rescuedWords(): string | null {
  return rescued ? `saved settings: were damaged, put back at this start from the spare copy of ${rescued}` : null
}
/** For /hb status all: the newest spare copy this session knows of. */
export function spareWords(): string {
  return lastAt ? `spare copy of your settings and worlds: ${when(lastAt)} (one a day, the last two are kept)` : 'spare copy of your settings and worlds: not looked yet (the first look is 2 minutes after a start)'
}
