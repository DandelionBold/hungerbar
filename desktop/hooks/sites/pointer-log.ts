// The hover and click log's shapes and words: what sites/band.tsx keeps in the store under
// pointer-log-v1 and what /hb status all prints of it. Until now only a complete click was logged, and none ever was, so
// a click lost on the way could not be told from no click at all. Now each step has its own line: a button went down, it
// came up, the click reached the mod, a pane opened. Pure: no `$`, no state.
import type { PointerSeen } from './pointer.tsx'

export type PointerWhat = 'started' | 'failed' | 'first tooltip' | 'tooltip lower down' | 'first click' | 'click opened nothing' | `button ${PointerSeen['did']}`
/** One line of the log. zone: the part (a click, a tooltip); the rest as PointerSeen has it, or as the app said it.
 *  buttons: a start of a build that notes the buttons. */
export type PointerEntry = {
  at: number; what: string; zone?: unknown; why?: unknown; screen?: unknown; cols?: unknown; rows?: unknown; down?: unknown; tries?: unknown; buttons?: unknown
  b?: unknown; on?: unknown; to?: unknown; end?: unknown; x?: unknown; y?: unknown; rough?: unknown
}
/** The log keeps this many lines of the layer and as many of the buttons: many starts never push a click out. */
export const LOG_KEEP = 20
/** /hb status all prints this many of each. */
export const LOG_SHOWN = 8

const isButton = (e: PointerEntry): boolean => /^button |click/.test(e.what)

/** Two logs as one: each line once, oldest first, the last LOG_KEEP of each kind. Anything malformed is left out. Pure. */
export function mergeLog(a: unknown, b: readonly PointerEntry[]): PointerEntry[] {
  const seen = new Set<string>(), all: PointerEntry[] = []
  for (const e of [...(Array.isArray(a) ? a : []), ...b] as PointerEntry[]) {
    if (!e || typeof e !== 'object' || typeof e.at !== 'number' || !Number.isFinite(e.at) || typeof e.what !== 'string') continue
    const j = JSON.stringify(e)
    if (seen.has(j)) continue
    seen.add(j)
    all.push(e)
  }
  all.sort((p, q) => p.at - q.at)
  const kept = new Set([...all.filter((e) => !isButton(e)).slice(-LOG_KEEP), ...all.filter(isButton).slice(-LOG_KEEP)])
  return all.filter((e) => kept.has(e))
}

const zone = (v: unknown): string | null => (typeof v === 'string' && /^[a-z]{1,24}(:\d{1,2})?$/.test(v) ? v : null)
const pct = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= 900 ? v : null)

/** What the buttons did, read from a post of the region: anything unknown is left out. Pure. */
export function seenOf(v: unknown): PointerSeen[] {
  if (!Array.isArray(v)) return []
  const out: PointerSeen[] = []
  for (const s of v.slice(0, 40) as Partial<Record<keyof PointerSeen, unknown>>[]) {
    if (!s || typeof s !== 'object' || !['down', 'up', 'left', 'again'].includes(s.did as string) || !['left', 'middle', 'right', 'none'].includes(s.b as string)) continue
    const did = s.did as PointerSeen['did'], end = s.end as PointerSeen['end']
    if (did === 'up' && !['same', 'other', 'none', 'alone'].includes(end as string)) continue
    out.push({ did, b: s.b as PointerSeen['b'], on: zone(s.on), ...(did === 'up' ? { to: zone(s.to), end: end! } : {}), x: pct(s.x), y: pct(s.y), ...(s.rough === true ? { rough: true as const } : {}) })
  }
  return out
}

const PARTS: Record<string, string> = {
  hearts: 'the hearts', food: 'the food', xp: 'the experience bar', level: 'the level number', context: 'the context figure', bubbles: 'the air bubbles',
  git: 'the git readout', pr: 'the pull request', terrain: 'the terrain', spawn: 'the spawn point', offhand: 'the offhand slot',
}
/** A part of the band in plain words. Pure. */
export function partName(id: unknown): string {
  const z = zone(id)
  if (z === null) return 'no part of the band'
  const [k, n] = z.split(':') as [string, string | undefined]
  if (PARTS[k]) return PARTS[k]!
  if (k === 'cell') return `hotbar slot ${Number(n) + 1}`
  if (k === 'effect') return `effect ${Number(n) + 1}`
  if (k === 'boss') return n === undefined ? 'the boss bar' : `boss bar ${Number(n) + 1}`
  if (k === 'plate') return 'a small label'
  return z
}

const two = (n: number) => String(n).padStart(2, '0')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The time of a line, with its day when that is not today. */
function when(at: number, now: number): string {
  const d = new Date(at), n = new Date(now)
  const t = `${two(d.getHours())}:${two(d.getMinutes())}`
  return d.toDateString() === n.toDateString() ? t : `${d.getDate()} ${MONTHS[d.getMonth()]} ${t}`
}
const text = (v: unknown, most: number): string => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, most)

/** What happened to the layer: it started, failed, showed a tooltip. made: how often it was made in this session. Pure. */
export function layerWords(list: readonly PointerEntry[], now: number, made = 0): string {
  const rows = list.filter((e) => !isButton(e)).slice(-LOG_SHOWN)
  const tail = made > 1 ? `; in this session it was made ${made} times` : ''
  if (!rows.length) return `hover and click, what happened: nothing yet${tail}`
  return `hover and click, what happened: ${rows.map((e) => `${when(e.at, now)} ${e.what}${zone(e.zone) ? ` (${partName(e.zone)})` : ''}${e.cols ? ` (${text(e.cols, 6)} x ${text(e.rows, 6)} cells)` : ''}${typeof e.down === 'number' ? `, ${text(e.down, 5)} rows down` : ''}${e.tries ? ` (try ${text(e.tries, 6)}: ${text(e.why, 60)})` : ''}`).join('; ')}${tail}`
}

const SCREENS: Record<string, string> = { inventory: 'the Inventory', statistics: 'Statistics' }
/** One line of a button, in plain words. Pure. */
export function entryWords(e: PointerEntry): string {
  const b = e.b === 'left' || e.b === 'right' || e.b === 'middle' ? `the ${e.b} button` : 'a button (the app did not say which)'
  const place = pct(e.x) === null ? '' : ` (${e.x}% across, ${e.y}% down${e.rough ? ', place not exact' : ''})`
  const on = partName(e.on)
  if (e.what === 'button down') return `${b} went down on ${on}${place}`
  if (e.what === 'button left') return `the pointer left the band while ${b} was still down (it went down on ${on})`
  if (e.what === 'button again') return `${b} went down on ${on} and was never seen coming up; then a button went down again`
  if (e.what === 'button up') {
    if (e.end === 'same') return `${b} came up on the same part (${on})${e.b === 'left' ? ': a click' : ': only the left button opens a screen'}`
    if (e.end === 'other') return `${b} went down on ${on} and came up on ${partName(e.to)}${place}: not taken as a click`
    if (e.end === 'none') return `${b} went down and came up on no part of the band: nothing to open`
    return `${b} came up on ${partName(e.to)}${place}, but the layer never saw it go down (it was made new in between): not taken as a click`
  }
  if (e.what === 'first click') return `a click on ${partName(e.zone)} reached the mod`
  if (e.what === 'click opened nothing') {
    if (zone(e.zone) === null) return `a click opened nothing: ${text(e.why, 160)}`
    return `the click on ${partName(e.zone)} opened nothing: ${e.screen ? `the app did not show ${SCREENS[text(e.screen, 12)] ?? 'the screen'} (${text(e.why, 160) || 'no reason given'})` : 'that part has no screen'}`
  }
  return e.what
}
/** What the mouse buttons did over the band, each kind of thing once a start; with none, since when that is known. Pure. */
export function buttonWords(list: readonly PointerEntry[], now: number): string {
  const rows = list.filter(isButton).slice(-LOG_SHOWN)
  if (rows.length) return `clicks on the band: ${rows.map((e) => `${when(e.at, now)} ${entryWords(e)}`).join('; ')}`
  const starts = list.filter((e) => e.what === 'started' && e.buttons === true)
  if (!starts.length) return 'clicks on the band: nothing noted yet'
  return `clicks on the band: none. No mouse button went down on it since ${when(starts[0]!.at, now)} (${starts.length} ${starts.length === 1 ? 'start' : 'starts'} of the layer)`
}
