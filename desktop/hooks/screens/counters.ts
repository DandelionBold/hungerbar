// The counters behind the Statistics screen: what the mod itself saw happen in the desktop app, counted from the first
// time it counted on this PC (`since`). Pure: no `$`, no clock, no files (screens/act.ts keeps them in $.store under
// STATS_KEY and in the stats atom). Nothing is back-filled: a figure starts at zero the day counting starts, and every
// table says so. Each count function returns the same object when nothing changed, so a caller writes only on a change.

/** One file the tools touched: edits (Edit, MultiEdit, NotebookEdit), whole writes (Write) and reads (Read). */
export type FileCount = { changed: number; written: number; read: number }
/** One tool: how often it was called, and how often the call failed or was refused. */
export type ToolCount = { used: number; failed: number }
/** One helper type (the Agent tool's subagent_type): how often it ran, and how long its calls took in all. */
export type HelperCount = { runs: number; ms: number }

/** Kept equal to desktop/types/index.d.ts HbStats (test/desktop-screens.test.ts). */
export type Counters = {
  v: 1
  /** When counting began on this PC (epoch ms): the scope of every figure. */
  since: number
  sessions: number
  prompts: number
  turns: number
  tokensIn: number
  tokensOut: number
  cacheRead: number
  compactions: number
  /** The main turns' time, ms. */
  busyMs: number
  files: Record<string, FileCount>
  tools: Record<string, ToolCount>
  helpers: Record<string, HelperCount>
  /** Skills run, by name. */
  skills: Record<string, number>
  /** The helper types the app offered Claude, by name: their one-line description (not a count). */
  kinds: Record<string, string>
}

export const STATS_KEY = 'stats-v1'
/** At most this many files are kept: past it, the least touched are dropped. */
export const MAX_FILES = 200
/** At most this many tools, helpers, skills and helper types. */
export const MAX_NAMES = 200

export function emptyCounters(now: number): Counters {
  return { v: 1, since: now, sessions: 0, prompts: 0, turns: 0, tokensIn: 0, tokensOut: 0, cacheRead: 0, compactions: 0, busyMs: 0, files: {}, tools: {}, helpers: {}, skills: {}, kinds: {} }
}

const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0)
const rec = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {})
function mapOf<T>(x: unknown, f: (v: unknown) => T | null): Record<string, T> {
  const out: Record<string, T> = {}
  for (const [k, v] of Object.entries(rec(x))) {
    if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue
    const t = f(v)
    if (t !== null) out[k] = t
  }
  return out
}

/** Counters read back from the store (any shape): a fresh set at `now` when it is not ours. */
export function countersFrom(raw: unknown, now: number): Counters {
  const r = rec(raw)
  if (r.v !== 1 || typeof r.since !== 'number' || !Number.isFinite(r.since)) return emptyCounters(now)
  return {
    v: 1,
    since: r.since,
    sessions: num(r.sessions), prompts: num(r.prompts), turns: num(r.turns),
    tokensIn: num(r.tokensIn), tokensOut: num(r.tokensOut), cacheRead: num(r.cacheRead),
    compactions: num(r.compactions), busyMs: num(r.busyMs),
    files: mapOf(r.files, (v) => { const f = rec(v); return { changed: num(f.changed), written: num(f.written), read: num(f.read) } }),
    tools: mapOf(r.tools, (v) => { const t = rec(v); return { used: num(t.used), failed: num(t.failed) } }),
    helpers: mapOf(r.helpers, (v) => { const h = rec(v); return { runs: num(h.runs), ms: num(h.ms) } }),
    skills: mapOf(r.skills, (v) => (num(v) > 0 ? num(v) : null)),
    kinds: mapOf(r.kinds, (v) => (typeof v === 'string' ? v.slice(0, 300) : null)),
  }
}

export const addSession = (c: Counters): Counters => ({ ...c, sessions: c.sessions + 1 })
export const addPrompt = (c: Counters): Counters => ({ ...c, prompts: c.prompts + 1 })
export const addCompaction = (c: Counters): Counters => ({ ...c, compactions: c.compactions + 1 })

/** A main turn finished: its time and, when the app said, its tokens. */
export function addTurn(c: Counters, t: { durationMs?: number; usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } }): Counters {
  const u = t.usage ?? {}
  const read = num(u.cache_read_input_tokens)
  return {
    ...c,
    turns: c.turns + 1,
    busyMs: c.busyMs + num(t.durationMs),
    tokensIn: c.tokensIn + num(u.input_tokens) + read + num(u.cache_creation_input_tokens),
    tokensOut: c.tokensOut + num(u.output_tokens),
    cacheRead: c.cacheRead + read,
  }
}

/** Keeps a map at `max` names: drops the ones `size` ranks lowest. */
function capped<T>(m: Record<string, T>, max: number, size: (v: T) => number): Record<string, T> {
  const keys = Object.keys(m)
  if (keys.length <= max) return m
  const keep = keys.sort((a, b) => size(m[b]!) - size(m[a]!)).slice(0, max)
  return Object.fromEntries(keep.map((k) => [k, m[k]!]))
}

const FILE_TOOLS: Readonly<Record<string, keyof FileCount>> = { Read: 'read', Write: 'written', Edit: 'changed', MultiEdit: 'changed', NotebookEdit: 'changed' }
const HELPER_TOOLS = new Set(['Agent', 'Task'])

/** The file a tool call names (file_path, or notebook_path), or null. */
export function fileOf(input: Readonly<Record<string, unknown>>): string | null {
  const p = input.file_path ?? input.notebook_path
  return typeof p === 'string' && p.trim() ? p.trim() : null
}

/** One tool call: the tool's use (and failure), the file it touched, the helper it ran and how long the call took. */
export function addTool(c: Counters, tool: string, input: Readonly<Record<string, unknown>>, failed: boolean, ms: number): Counters {
  if (!tool) return c
  const t = c.tools[tool] ?? { used: 0, failed: 0 }
  const next: Counters = { ...c, tools: capped({ ...c.tools, [tool]: { used: t.used + 1, failed: t.failed + (failed ? 1 : 0) } }, MAX_NAMES, (v) => v.used) }
  const how = FILE_TOOLS[tool]
  const file = how && !failed ? fileOf(input) : null
  if (how && file) {
    const f = c.files[file] ?? { changed: 0, written: 0, read: 0 }
    next.files = capped({ ...c.files, [file]: { ...f, [how]: f[how] + 1 } }, MAX_FILES, (v) => v.changed + v.written + v.read)
  }
  if (HELPER_TOOLS.has(tool)) {
    const type = typeof input.subagent_type === 'string' && input.subagent_type.trim() ? input.subagent_type.trim() : 'general-purpose'
    const h = c.helpers[type] ?? { runs: 0, ms: 0 }
    next.helpers = capped({ ...c.helpers, [type]: { runs: h.runs + 1, ms: h.ms + num(ms) } }, MAX_NAMES, (v) => v.runs)
  }
  return next
}

/** Nothing counted: every figure 0 and every table empty (`since` aside). Pure. */
export function isEmptyCounters(c: Counters): boolean {
  return c.sessions + c.prompts + c.turns + c.tokensIn + c.tokensOut + c.cacheRead + c.compactions + c.busyMs === 0 &&
    [c.files, c.tools, c.helpers, c.skills, c.kinds].every((m) => Object.keys(m).length === 0)
}

/** The counters as stored, with one session's own counts not yet stored (`d`) added: every figure and every table entry
 *  summed, a helper type's description taken from `d`, `since` the stored one's. So several sessions that each add only
 *  their own counts at a flush lose none of the others' (screens/act.ts flushStats). Pure. */
export function addCounters(base: Counters, d: Counters): Counters {
  const sum = <T>(a: Record<string, T>, b: Record<string, T>, f: (x: T | undefined, y: T) => T): Record<string, T> => {
    const o: Record<string, T> = { ...a }
    for (const [k, v] of Object.entries(b)) o[k] = f(a[k], v)
    return o
  }
  return {
    v: 1,
    since: base.since,
    sessions: base.sessions + d.sessions,
    prompts: base.prompts + d.prompts,
    turns: base.turns + d.turns,
    tokensIn: base.tokensIn + d.tokensIn,
    tokensOut: base.tokensOut + d.tokensOut,
    cacheRead: base.cacheRead + d.cacheRead,
    compactions: base.compactions + d.compactions,
    busyMs: base.busyMs + d.busyMs,
    files: capped(sum(base.files, d.files, (x, y) => ({ changed: (x?.changed ?? 0) + y.changed, written: (x?.written ?? 0) + y.written, read: (x?.read ?? 0) + y.read })), MAX_FILES, (v) => v.changed + v.written + v.read),
    tools: capped(sum(base.tools, d.tools, (x, y) => ({ used: (x?.used ?? 0) + y.used, failed: (x?.failed ?? 0) + y.failed })), MAX_NAMES, (v) => v.used),
    helpers: capped(sum(base.helpers, d.helpers, (x, y) => ({ runs: (x?.runs ?? 0) + y.runs, ms: (x?.ms ?? 0) + y.ms })), MAX_NAMES, (v) => v.runs),
    skills: capped(sum(base.skills, d.skills, (x, y) => (x ?? 0) + y), MAX_NAMES, (v) => v),
    kinds: capped({ ...base.kinds, ...d.kinds }, MAX_NAMES, () => 0),
  }
}

// ---------- the flush: every session adds its own counts to the one stored record ----------
/** A session's last write, kept until the stored record shows it: `seq` its mark in the record's `w`, `d` the counts it
 *  added. */
export type Sent = { seq: number; d: Counters }
/** One session's counts not in the record yet (`pending`) and its last write not yet seen in it (`sent`). */
export type Own = { pending: Counters | null; sent: Sent | null }
/** The record as read and written: `get` and `set` of STATS_KEY. */
export type FlushIO = { get: () => Promise<unknown>; set: (v: unknown) => Promise<void> }
/** A session's mark is dropped from `w` this long after its last write. */
export const MARK_KEEP_MS = 30 * 86_400_000
/** A flush writes at most this many times (a write lost to another session's, found at once, is made again). */
export const FLUSH_TRIES = 3

/** Each session's mark in a stored record (`w`: session id -> the seq of its last write that the record holds). */
export function marksOf(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(rec(rec(raw).w))) {
    if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v
  }
  return out
}

/**
 * Adds session `me`'s own counts to the record as stored now and writes it. The store has no compare-and-set, so two
 * sessions that both read before either writes can each write a record without the other's counts. The marks find that:
 * every write sets `w[me]` to a rising seq and carries the others' marks on, so the record holds `me`'s last write
 * exactly when `w[me]` is at least its seq (a record made from an older read carries an older mark). The write is read
 * back at once: lost already, it is made again; else `own.sent` is kept and checked at the next flush, which adds it
 * again if a write from an older read landed after the read-back. `own` is changed as each step is done, so a step that
 * throws leaves it true. Returns the record as last written or read, or null when nothing could be read.
 */
export async function flushCounters(io: FlushIO, me: string, own: Own, now: number, since: number): Promise<Counters | null> {
  let shown: Counters | null = null
  for (let i = 0; i < FLUSH_TRIES; i++) {
    const raw = await io.get()
    const w = marksOf(raw)
    const base = raw === null || raw === undefined ? emptyCounters(since) : countersFrom(raw, since)
    shown = base
    // the last write is in the record (its own, or a later one made from a read that had it): done with it
    if (own.sent && (w[me] ?? 0) >= own.sent.seq) own.sent = null
    const add = own.sent && own.pending ? addCounters(own.sent.d, own.pending) : own.sent ? own.sent.d : own.pending
    if (!add || isEmptyCounters(add)) {
      own.pending = null
      return shown
    }
    const seq = Math.max(now, (w[me] ?? 0) + 1, (own.sent?.seq ?? 0) + 1)
    const marks = Object.fromEntries(Object.entries({ ...w, [me]: seq }).filter(([, s]) => s >= now - MARK_KEEP_MS))
    const merged = addCounters(base, add)
    await io.set({ ...merged, w: marks })
    own.sent = { seq, d: add }
    own.pending = null
    shown = merged
    // read back: a write from a read made before this one, landing in between, has dropped it; make it again
    if ((marksOf(await io.get())[me] ?? 0) >= seq) return shown
  }
  return shown
}

export function addSkill(c: Counters, name: string): Counters {
  if (!name) return c
  return { ...c, skills: capped({ ...c.skills, [name]: (c.skills[name] ?? 0) + 1 }, MAX_NAMES, (v) => v) }
}

/** A helper type the app offered Claude: kept by name with its description (the same object when already known). */
export function noteKind(c: Counters, name: string, description: string): Counters {
  const d = String(description ?? '').slice(0, 300)
  if (!name || c.kinds[name] === d) return c
  return { ...c, kinds: capped({ ...c.kinds, [name]: d }, MAX_NAMES, () => 0) }
}

// ---------- words ----------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "16 Nov 2026", this PC's date. */
export function dayLabel(ms: number): string {
  const d = new Date(ms)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}
/** "1.82M", "96.4k", "512". */
export function short(n: number): string {
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M`
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e4 ? 1 : 2).replace(/\.?0+$/, '')}k`
  return String(n)
}
/** "3 h 58 m", "12 m", "40 s", "0 s". */
export function spent(ms: number): string {
  const s = Math.floor(num(ms) / 1000)
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} m`
  return `${Math.floor(m / 60)} h ${m % 60} m`
}
const times = (n: number) => (n === 1 ? '1 time' : `${n} times`)
/** A file's name for a table: its last two parts ("hooks/register.tsx"). */
export function fileLabel(path: string): string {
  const parts = path.split(/[\\/]+/).filter(Boolean)
  return parts.slice(-2).join('/') || path
}

/** The kit's item for a tool (the creative inventory's and the Items tab's icon). */
export function toolIcon(name: string): string {
  const known: Record<string, string> = {
    Read: 'book', Edit: 'quill', MultiEdit: 'quill', Write: 'bookquill', NotebookEdit: 'bookquill', Bash: 'command', PowerShell: 'command',
    Grep: 'spyglass', Glob: 'shears', WebSearch: 'compass', WebFetch: 'map', TodoWrite: 'sign', Agent: 'egg', Task: 'egg', Skill: 'book-purple',
  }
  return known[name] ?? (name.startsWith('mcp__') ? 'chest' : 'anvil')
}
/** The kit's item for a helper type. */
export function helperIcon(name: string): string {
  const n = name.toLowerCase()
  return n === 'explore' ? 'egg-explore' : n === 'plan' ? 'egg-plan' : 'egg'
}

// ---------- the Statistics data ----------
/** The look's statistics() data shape (look/screens.d.ts StatsData). */
export type StatsTables = {
  General: [string, string][]
  Blocks: { cols: { icon: string; name: string }[]; rows: { name: string; item: string; v: number[] }[] }
  Items: { cols: { icon: string; name: string }[]; rows: { name: string; item: string; v: number[] }[] }
  Mobs: { name: string; lines: string[] }[]
}
/** How many rows each picture tab has room for (the look's 200 px window). */
export const PICTURE_ROWS = { General: 12, Blocks: 6, Items: 6, Mobs: 3 } as const

const BLOCK_COLS = [{ icon: 'stat.blockMined', name: 'Times changed' }, { icon: 'stat.itemCrafted', name: 'Times written whole' }, { icon: 'stat.itemPickedUp', name: 'Times read' }]
const ITEM_COLS = [{ icon: 'stat.itemUsed', name: 'Times used' }, { icon: 'stat.itemBroken', name: 'Times it failed' }]

/** Every General figure, in order, each named for what it counts. */
export function generalRows(c: Counters): [string, string][] {
  const files = Object.values(c.files).filter((f) => f.changed + f.written > 0).length
  const calls = Object.values(c.tools).reduce((s, t) => s + t.used, 0)
  const hit = c.tokensIn > 0 ? `${Math.round((c.cacheRead / c.tokensIn) * 100)}%` : '-'
  return [
    ['Counted since', dayLabel(c.since)],
    ['Sessions started', String(c.sessions)],
    ['Prompts sent', String(c.prompts)],
    ['Turns finished', String(c.turns)],
    ['Tokens in', short(c.tokensIn)],
    ['Tokens out', short(c.tokensOut)],
    ['Cache hit', hit],
    ['Compactions', String(c.compactions)],
    ['Time Claude worked', spent(c.busyMs)],
    ['Tool calls', String(calls)],
    ['Files changed', String(files)],
    ['Skills run', String(Object.values(c.skills).reduce((s, n) => s + n, 0))],
  ]
}

const byFile = (c: Counters) => Object.entries(c.files).sort(([, a], [, b]) => b.changed + b.written + b.read - (a.changed + a.written + a.read))
const byTool = (c: Counters) => Object.entries(c.tools).sort(([, a], [, b]) => b.used - a.used)
const byHelper = (c: Counters) => Object.entries(c.helpers).sort(([, a], [, b]) => b.runs - a.runs)

/** The files, tools and helpers, the most used first (the menu over the window lists them). */
export function statsLists(c: Counters, max = 60): { files: { name: string; v: number[] }[]; tools: { name: string; item: string; v: number[] }[]; helpers: { name: string; runs: number; time: string }[] } {
  return {
    files: byFile(c).slice(0, max).map(([p, f]) => ({ name: fileLabel(p), v: [f.changed, f.written, f.read] })),
    tools: byTool(c).slice(0, max).map(([n, t]) => ({ name: n, item: toolIcon(n), v: [t.used, t.failed] })),
    helpers: byHelper(c).slice(0, max).map(([n, h]) => ({ name: n, runs: h.runs, time: spent(h.ms) })),
  }
}

/** The Statistics picture's data: the most touched files, tools and helpers first, as many as the picture holds. */
export function statsTables(c: Counters): StatsTables {
  return {
    General: generalRows(c).slice(0, PICTURE_ROWS.General),
    Blocks: { cols: BLOCK_COLS, rows: byFile(c).slice(0, PICTURE_ROWS.Blocks).map(([p, f]) => ({ name: fileLabel(p), item: 'grass', v: [f.changed, f.written, f.read] })) },
    Items: { cols: ITEM_COLS, rows: byTool(c).slice(0, PICTURE_ROWS.Items).map(([n, t]) => ({ name: n, item: toolIcon(n), v: [t.used, t.failed] })) },
    Mobs: byHelper(c).slice(0, PICTURE_ROWS.Mobs).map(([n, h]) => ({ name: n, lines: [`Ran ${times(h.runs)}`, `Its calls took ${spent(h.ms)} in all`] })),
  }
}

/** The scope line every tab shows: where and since when the figures were counted. */
export function scopeLine(c: Counters): string {
  return `Counted by Hungerbar in the desktop app on this PC since ${dayLabel(c.since)}, helpers' work included. Nothing from before is counted.`
}

/** Every figure of a tab as plain lines (the picture shows the first few; these show them all, up to `max`). */
export function tabLines(c: Counters, tab: 'General' | 'Blocks' | 'Items' | 'Mobs', max = 40): string[] {
  const more = (n: number) => (n > max ? [`and ${n - max} more`] : [])
  if (tab === 'General') return generalRows(c).map(([n, v]) => `${n}: ${v}`)
  if (tab === 'Blocks') {
    const all = byFile(c)
    if (!all.length) return ['No files touched yet.']
    return [...all.slice(0, max).map(([p, f]) => `${fileLabel(p)}: changed ${times(f.changed)}, written whole ${times(f.written)}, read ${times(f.read)}`), ...more(all.length)]
  }
  if (tab === 'Items') {
    const all = byTool(c)
    if (!all.length) return ['No tools used yet.']
    return [...all.slice(0, max).map(([n, t]) => `${n}: used ${times(t.used)}, failed ${times(t.failed)}`), ...more(all.length)]
  }
  const all = byHelper(c)
  if (!all.length) return ['No helpers ran yet.']
  return [...all.slice(0, max).map(([n, h]) => `${n}: ran ${times(h.runs)}, its calls took ${spent(h.ms)} in all`), ...more(all.length)]
}
