// Steve's house: the design comes
// from the house designer as a code, `/hb house <code>`. Each edit Claude
// makes places its next block, bottom row first, left to right, as a player builds (a door's top comes with its bottom).
// The band draws the house as far as this session has built it.
//   Each
//   session has its own design, kept with how far
//   it built it ('house@<session>', pruned with its world), and there is one default for new sessions, his own, not a
//   project's ('house-default'). A session with no design of its own starts from the default; with none ever saved, from
//   the Cottage (the house page's first preset); a project's design kept by an earlier version ('house:<project>') is read as the
//   start of its sessions until a default is saved. His picks: a session that placed no block yet follows the
//   default as it changes; one that placed a block keeps building its own design; `/hb house use-default` switches a
//   session to the default on purpose (what it built comes down and back to Steve). A design is only its 7 x 5 rows,
//   ready for the designer screen to come.
//   A session the engine cannot name keeps the project's record as in an earlier version (its own built count).
import type { EngineInterface } from 'claude-code'

// ---------- each session keeps its own world ----------
// Steve's
//  inventory with his dig zone, farm, tree and counts (inventory.ts) and his house's build progress
// (below) are kept per SESSION in the mod's store ($.store, kept between sessions, reloads and restarts), under the
// session's id: the same id the world's seed comes from when /hb seed is not set (collect.ts gatherInputs:
// $.session.id, core.js: seed = Options' seed ?? the session's id). The house's design is the session's too now
// with one default for new sessions (below). (Kept here, not in a file of its own: every hook file that needs it
// imports this one, or inventory.ts, already.)
//   - A new session starts fresh ("Start fresh"): in an earlier version the world was kept per project folder (a
//     worktree's being its repository's); a session with no world of its own yet does NOT copy it (inventory.ts loadInv,
//     the house below): the empty inventory, nothing dug, the house design from its first block. The folder's is never
//     written by a named session. A session the engine cannot name keeps the folder's, as before.
//   - The prune: the store holds at most KEEP_MAX session worlds, none older than KEEP_DAYS days since it was last used;
//     the oldest go first (their inventory and house progress are deleted). The index (WORLDS_KEY) says when each was
//     last used; it is written at most once an hour per session, with the world's own change.
/** Whose world: the session (its id) and its folder (the project's: the migration's source and the house design's
 *  key). A plain folder (a string) is the project's world itself, as before. */
export type WorldId = { session: string | null; folder: string | null }
export type Where = WorldId | string | null | undefined
/** A Where as a WorldId (a plain folder: no session). Pure. */
export function whereOf(w: Where): WorldId {
  if (w && typeof w === 'object') return { session: typeof w.session === 'string' && w.session ? w.session : null, folder: w.folder ?? null }
  return { session: null, folder: typeof w === 'string' ? w : null }
}
/** This session's world (never throws): its id and its folder. */
export async function worldIdOf($: EngineInterface): Promise<WorldId> {
  const id = await $.session.id().catch(() => null)
  return { session: typeof id === 'string' && id ? id : null, folder: await $.session.cwd().catch(() => null) }
}
/** The seed of a world's own rolls (its ores, its logs, its seeds): the session's id, else its folder. Pure. */
export const seedOf = (w: Where): string => { const x = whereOf(w); return x.session ?? x.folder ?? '' }

/** A project: its folder, a worktree's being its repository's (as the sign shows), lower case. Pure. */
export function projectOf(folder: string | null | undefined): string {
  const parts = String(folder ?? '').replace(/[\\/]+$/, '').split(/[\\/]/)
  const wt = parts.lastIndexOf('worktrees')
  const root = wt >= 2 && parts[wt - 1] === '.claude' ? parts.slice(0, wt - 1) : parts
  return root.join('/').toLowerCase()
}

// ---------- the index and the prune ----------
/** The store key of the index of session worlds. */
export const WORLDS_KEY = 'worlds-v1'
/** A session world unused this long is deleted (days). */
export const KEEP_DAYS = 60
/** At most this many session worlds are kept (the most recently used). */
export const KEEP_MAX = 100
/** The index's entry is written again only when it is older than this (ms): the prune needs the day, not the minute. */
export const TOUCH_EVERY_MS = 3_600_000
/** The store keys a session's world lives under (inventory.ts, house.ts), its prompts count (prompts.ts) and its
 *  last permission mode (state.ts modeKey), pruned with it. */
export const sessionKeys = (session: string): string[] => ['inv@' + session, 'house@' + session, 'prompts@' + session, 'mode@' + session]
const SESSION_KEY = /^(?:inv|house|prompts|mode)@(.+)$/

/** session id -> when its world was last used (epoch ms) and its project (for /hb status). */
export type WorldsIndex = { v: 1; s: Record<string, { at: number; p: string }> }
/** A stored index as kept: anything malformed is dropped. Pure. */
export function indexFrom(v: unknown): WorldsIndex {
  const out: WorldsIndex = { v: 1, s: {} }
  const s = v && typeof v === 'object' && !Array.isArray(v) ? (v as { s?: unknown }).s : null
  if (s && typeof s === 'object' && !Array.isArray(s)) for (const [k, e] of Object.entries(s as Record<string, unknown>)) {
    const at = e && typeof e === 'object' ? Number((e as { at?: unknown }).at) : NaN
    if (k && Number.isFinite(at)) out.s[k] = { at, p: String((e as { p?: unknown }).p ?? '') }
  }
  return out
}
/** Which session worlds the prune deletes: those not used for KEEP_DAYS days, then the oldest past KEEP_MAX; never
 *  `keep` (the session being used now). Pure. */
export function pruneOf(ix: WorldsIndex, now: number, keep: string | null = null): string[] {
  const cut = now - KEEP_DAYS * 86_400_000
  const all = Object.entries(ix.s).sort((a, b) => b[1].at - a[1].at || (a[0] < b[0] ? -1 : 1))
  const out: string[] = []
  let kept = keep && ix.s[keep] ? 1 : 0
  for (const [id, e] of all) {
    if (id === keep) continue
    if (e.at < cut || kept >= KEEP_MAX) out.push(id)
    else kept++
  }
  return out
}

/** The index as stored now, with what this run's copy knows that it lacks (a world found among the store's keys): each
 *  world's latest use and its project. Pure. */
export function mergedIndex(stored: WorldsIndex, mine: WorldsIndex): WorldsIndex {
  const out: WorldsIndex = { v: 1, s: { ...stored.s } }
  for (const [k, e] of Object.entries(mine.s)) {
    const s = out.s[k]
    if (!s || e.at > s.at) out.s[k] = { ...e }
  }
  return out
}

let index: WorldsIndex | null = null
let indexLoad: Promise<WorldsIndex> | null = null
let indexChain: Promise<unknown> = Promise.resolve()
/** The index from the store, once a run: a session world the store holds that it does not list (an index that could not
 *  be written) is listed as used now, so the prune reaches it in time. */
async function loadIndex($: EngineInterface, now: number): Promise<WorldsIndex> {
  if (index) return index
  if (!indexLoad) indexLoad = (async () => {
    const ix = indexFrom(await $.store.get(WORLDS_KEY))
    try {
      for (const k of await $.store.keys()) { const m = SESSION_KEY.exec(k); if (m && !ix.s[m[1]!]) ix.s[m[1]!] = { at: now, p: '' } }
    } catch {
      // the keys are a help: the index alone is used
    }
    index = ix
    return ix
  })().finally(() => { indexLoad = null })
  return indexLoad
}
/** A session's world was kept (inventory.ts, house.ts): its index entry is set to now (at most once an hour), and the
 *  worlds past the prune's rule are deleted. Writes nothing for a world with no session. Never throws. */
export function touchWorld($: EngineInterface, w: Where, now: number): Promise<void> {
  const x = whereOf(w)
  if (!x.session) return Promise.resolve()
  const run = async (): Promise<void> => {
    try {
      const ix = await loadIndex($, now)
      const id = x.session!, e = ix.s[id], p = projectOf(x.folder)
      if (e && now - e.at < TOUCH_EVERY_MS && e.p === p) return
      // every session of the PC writes this one index: read it again just before the write and merge, never write back
      // the copy this run loaded (a stale copy dropped the other sessions' entries, or set their times back, so the prune
      // could take a world still in use). The store has no compare-and-set: two touches in the same milliseconds can
      // still drop one entry, which the next load finds again among the store's keys.
      const next = mergedIndex(indexFrom(await $.store.get(WORLDS_KEY)), ix)
      next.s[id] = { at: now, p }
      const gone = pruneOf(next, now, id)
      for (const g of gone) delete next.s[g]
      await $.store.set(WORLDS_KEY, next)
      index = next
      for (const g of gone) for (const k of sessionKeys(g)) await $.store.delete(k).catch(() => undefined)
    } catch {
      // the next change tries again
    }
  }
  const p = indexChain.then(run, run)
  indexChain = p
  return p
}
/** /hb status: how many session worlds are kept, and this one's. Never throws. */
export async function worldsWords($: EngineInterface, now: number, w: Where): Promise<string> {
  try {
    const ix = await loadIndex($, now)
    const x = whereOf(w), n = Object.keys(ix.s).length
    return `${n} session world${n === 1 ? '' : 's'} kept (at most ${KEEP_MAX}, none unused for ${KEEP_DAYS} days); this session's: ${x.session ? (ix.s[x.session] ? 'kept' : 'not kept yet') : 'none (no session id: the project\'s world)'}`
  } catch {
    return 'not read'
  }
}
/** Forgets the index (tests). */
export function resetWorlds(): void {
  index = null
  indexLoad = null
  indexChain = Promise.resolve()
}

// ---------- the house ----------

export const HOUSE_COLS = 7, HOUSE_ROWS = 5
/** The letters the designer writes: a block each ('.' air, 'D' a door's top, placed with its bottom 'd'). */
export const HOUSE_BLOCKS: Record<string, string> = {
  p: 'planks', s: 'planksSpruce', b: 'planksBirch', h: 'planksCherry', l: 'log', c: 'cobble', t: 'stoneBricks', r: 'bricks',
  n: 'sandstone', w: 'whiteWool', g: 'glass', d: 'doorBottom', D: 'doorTop',
}
/** A design and how many of its blocks are built. free: how many of the first built blocks were placed before Steve had
 *  an inventory (in an earlier version: they came from nowhere, so taking them down gives nothing back). */
export type House = { rows: string[]; built: number; free?: number }

/** The rows of a designer code (v1:row/row/row/row/row, top row first), or null when it is not one. Pure. */
export function parseHouse(code: string): string[] | null {
  const m = /^v1:([^\s]+)$/.exec(String(code).trim())
  if (!m) return null
  const rows = m[1]!.split('/')
  if (rows.length !== HOUSE_ROWS || rows.some((r) => r.length !== HOUSE_COLS || /[^.pshblctrnwgdD]/.test(r))) return null
  return rows
}
/** The blocks in building order: [row, column, letter], bottom row first, left to right; a door's top is not its own step. */
export function houseOrder(rows: string[]): [number, number, string][] {
  const out: [number, number, string][] = []
  for (let r = rows.length - 1; r >= 0; r--) for (let c = 0; c < rows[r]!.length; c++) { const k = rows[r]![c]!; if (k !== '.' && k !== 'D') out.push([r, c, k]) }
  return out
}
/** A project's key: its folder, a worktree's being its repository's (as the sign shows). Its design's store key in an earlier
 *  version, still read (below). */
export function projectKey(folder: string | null | undefined): string {
  return 'house:' + projectOf(folder)
}
/** A session's key: its design and how far it built it (in sessionKeys: pruned with its world). */
export const progressKey = (session: string): string => 'house@' + session
/** The store key of the default design for new sessions: one, his own, not a project's. */
export const DEFAULT_KEY = 'house-default'
/** The Cottage, the designer's first preset: a new session's design while
 *  no default has been saved. */
export const COTTAGE: readonly string[] = ['..lll..', '.lpppl.', '.pgpgp.', '.ppDpp.', '.lpdpl.']

/** A house as kept: rows that parse, its built count, its free count (a house kept by an earlier version has none: all it had built
 *  came from nowhere), or null. Pure. */
export function houseFrom(v: unknown): House | null {
  const h = v as Partial<House> | null | undefined
  if (!h || typeof h !== 'object' || !Array.isArray(h.rows) || !parseHouse('v1:' + h.rows.join('/'))) return null
  const built = Math.max(0, Number(h.built) || 0)
  return { rows: h.rows, built, free: typeof h.free === 'number' && Number.isFinite(h.free) ? Math.max(0, Math.min(built, h.free)) : built }
}
/** The project's record in an earlier version: its design (rows; null when removed) and the progress its sessions shared in an earlier version
 *   (`was`; a record kept by an earlier version, or by a session with no id, holds it as its own built count). Read only (a
 *  session with no id still keeps its house there). */
type Design = { rows: string[] | null; was: House | null }
function designFrom(v: unknown): Design | null {
  if (!v || typeof v !== 'object') return null
  const r = v as { built?: unknown; was?: unknown }
  const own = houseFrom(v)
  const was = houseFrom(r.was) ?? (own && r.built !== undefined ? own : null)
  return own || was ? { rows: own ? own.rows : null, was } : null
}
/** A session's record ('house@<session>'): its design (rows; null: no house, /hb house off) and how far it built
 *  it; own: set for this session by /hb house <code> (kept whatever the default does). A record kept by an earlier version is its
 *  progress on the design it was building: not own. */
export type HouseRec = { rows: string[] | null; built: number; free: number; own: boolean }
/** A stored record as kept, or null (none, or malformed). Pure. */
export function recFrom(v: unknown): HouseRec | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as { rows?: unknown; own?: unknown }
  if (o.rows === null) return { rows: null, built: 0, free: 0, own: true }
  const h = houseFrom(v)
  return h ? { rows: h.rows, built: h.built, free: h.free ?? h.built, own: o.own === true } : null
}
/** The design a default is: rows that parse, else null. Pure. */
export function defaultFrom(v: unknown): string[] | null {
  const rows = v && typeof v === 'object' ? (v as { rows?: unknown }).rows : null
  return Array.isArray(rows) && parseHouse('v1:' + rows.join('/')) ? (rows as string[]) : null
}
const same = (a: readonly string[] | null | undefined, b: readonly string[] | null | undefined): boolean => !!a && !!b && a.join('/') === b.join('/')
/** The design at its first block. */
const fresh = (rows: readonly string[]): House => ({ rows: [...rows], built: 0, free: 0 })
/** A design as its code, as the designer writes it. Pure. */
export const houseCode = (rows: readonly string[]): string => 'v1:' + rows.join('/')

/** The design a session starts from: the default saved, else its project's design kept by an earlier version, else the
 *  Cottage. Pure. */
export function startRows(def: readonly string[] | null, project: Design | null): string[] {
  return [...(def ?? project?.rows ?? COTTAGE)]
}
/** What a session's world shows: its own design as far as it built it (set by /hb house <code>, or a
 *  block placed: a session that placed a block keeps building its own), no house (/hb house off), or, while it
 *  placed none, the start design from its first block (it follows the default as the default changes). Pure. */
export function shownOf(rec: HouseRec | null, start: readonly string[]): House | null {
  if (rec && (rec.own || rec.built > 0 || rec.rows === null)) return rec.rows ? { rows: rec.rows, built: rec.built, free: rec.free } : null
  return fresh(start)
}

const designs = new Map<string, Design | null>()
/** A session's record; absent while not read. */
const progress = new Map<string, HouseRec | null>()
/** The default (rows, or null: none saved); undefined while not read. */
let defaultRows: string[] | null | undefined
/** The band's loads under way (one per world at a time). */
const peeking = new Set<string>()

async function loadDesign($: EngineInterface, folder: string | null): Promise<Design | null> {
  const key = projectKey(folder)
  if (designs.has(key)) return designs.get(key) ?? null
  const d = designFrom(await $.store.get(key))
  if (!designs.has(key)) designs.set(key, d)
  return designs.get(key) ?? null
}
async function loadRec($: EngineInterface, session: string): Promise<HouseRec | null> {
  const key = progressKey(session)
  if (progress.has(key)) return progress.get(key) ?? null
  const r = recFrom(await $.store.get(key))
  if (!progress.has(key)) progress.set(key, r)
  return progress.get(key) ?? null
}
async function loadDefault($: EngineInterface): Promise<string[] | null> {
  if (defaultRows !== undefined) return defaultRows
  const d = defaultFrom(await $.store.get(DEFAULT_KEY))
  if (defaultRows === undefined) defaultRows = d
  return defaultRows
}

/** The house this world shows: its own design as far as it built it, or the design it starts from (shownOf). Without
 *  a session: the project's record, as before. A store that cannot be read: no house (never throws). */
export async function loadHouse($: EngineInterface, w: Where): Promise<House | null> {
  try {
    const x = whereOf(w)
    const d = await loadDesign($, x.folder)
    if (!x.session) return d && d.rows ? (d.was && same(d.was.rows, d.rows) ? d.was : fresh(d.rows)) : null
    return shownOf(await loadRec($, x.session), startRows(await loadDefault($), d))
  } catch {
    return null
  }
}
/** For the band's drawing, which must never wait: the house when it is already loaded, else null (a load starts, and
 *  the band is drawn again when it is done). */
export function peekHouse($: EngineInterface, w: Where): House | null {
  const x = whereOf(w)
  const dk = projectKey(x.folder), pk = x.session ? progressKey(x.session) : null
  if (designs.has(dk) && (!pk || (progress.has(pk) && defaultRows !== undefined))) {
    const d = designs.get(dk) ?? null
    if (!pk) return d && d.rows ? (d.was && same(d.was.rows, d.rows) ? d.was : fresh(d.rows)) : null
    return shownOf(progress.get(pk) ?? null, startRows(defaultRows ?? null, d))
  }
  const lk = dk + '|' + (pk ?? '')
  if (peeking.has(lk)) return null
  peeking.add(lk)
  void loadHouse($, w).then(() => {
    peeking.delete(lk)
    // drawn again only once it is read (a store that cannot be read is tried again at the next drawing, not in a loop)
    if (!designs.has(dk) || (pk && (!progress.has(pk) || defaultRows === undefined))) return
    try {
      $.ui.invalidate('ui.render')
    } catch {
      // the next change draws it
    }
  }, () => { peeking.delete(lk) })
  return null
}
/** Keeps this session's record (h: the house on the design it builds; null: none), in memory always and in the store.
 *  `own`: the design is this session's own choice (unchanged when not given). Without a session the project's record
 *  holds it, as before. */
export async function saveProgress($: EngineInterface, w: Where, h: House | null, own?: boolean): Promise<void> {
  const x = whereOf(w)
  if (!x.session) {
    const rec = h ? { rows: h.rows, built: h.built, free: h.free ?? 0 } : null
    designs.set(projectKey(x.folder), rec ? { rows: rec.rows, was: rec } : null)
    try { await $.store.set(projectKey(x.folder), rec) } catch { /* kept in memory for this run */ }
    return
  }
  const key = progressKey(x.session)
  const was = progress.get(key) ?? null
  const rec: HouseRec = h ? { rows: h.rows, built: h.built, free: h.free ?? 0, own: own ?? was?.own ?? false } : { rows: null, built: 0, free: 0, own: true }
  progress.set(key, rec)
  try {
    await $.store.set(key, rec)
    await touchWorld($, x, await $.clock.now())
  } catch {
    // kept in memory for this run
  }
}
/** Saves the default design for new sessions (his own, one for all his projects). */
async function saveDefault($: EngineInterface, rows: readonly string[]): Promise<void> {
  defaultRows = [...rows]
  try { await $.store.set(DEFAULT_KEY, { rows: [...rows] }) } catch { /* kept in memory for this run */ }
}
/** The default as stored now (another session may have saved one since this run read it: sessions are processes of
 *  their own): read again, and true when it changed, so the sessions that follow it are drawn again (the refresh asks,
 *  every 15 s). Never throws. */
export async function checkDefault($: EngineInterface): Promise<boolean> {
  try {
    if (defaultRows === undefined) return false
    const d = defaultFrom(await $.store.get(DEFAULT_KEY))
    if ((d ?? []).join('/') === (defaultRows ?? []).join('/')) return false
    defaultRows = d
    return true
  } catch {
    return false
  }
}
/** An edit was made: this session's house gets its next block (its first one keeps the design it was following). True
 *  when one was placed. */
export async function buildNext($: EngineInterface, w: Where): Promise<boolean> {
  const h = await loadHouse($, w)
  if (!h) return false
  const total = houseOrder(h.rows).length
  if (h.built >= total) return false
  await saveProgress($, w, { ...h, built: h.built + 1 })
  return true
}
/** A design in a few words: the Cottage by name, else its code. */
const named = (rows: readonly string[]): string => (same(rows, COTTAGE) ? `the Cottage (${houseCode(rows)})` : houseCode(rows))
/**
 * /hb house: this session's house and the default.
 *   /hb house                     both: this session's design and progress, and the default new sessions start from
 *   /hb house <code>              this session's own design, from its first block
 *   /hb house <code> default      the same, and the default too
 *   /hb house default             this session's design becomes the default
 *   /hb house default <code>      the default only (the designer's Make default); this session follows the picks above
 *   /hb house use-default         this session switches to the default (it follows it until it places a block)
 *   /hb house off                 no house in this session (edits place planks on his plot)
 * Taking down what was built, and giving it back, is inventory.ts houseWithInventory's.
 */
export async function houseCommand($: EngineInterface, w: Where, args: string): Promise<string> {
  const parts = args.trim().split(/\s+/).filter(Boolean)
  const x = whereOf(w)
  const def = x.session ? await loadDefault($) : null
  const start = startRows(def, x.session ? await loadDesign($, x.folder) : null)
  const startWords = def ? named(start) : `${named(start)}, ${same(start, COTTAGE) ? 'as no default has been saved yet' : 'this project\'s design from before; no default saved yet'}`
  const how = '/hb house <code> sets this session\'s; /hb house <code> default also saves it as the default; /hb house default makes this session\'s the default (/hb house default <code>: that code, the default only); /hb house use-default switches this session to the default'
  const a = parts[0] ?? ''
  if (!a) {
    const h = await loadHouse($, w)
    const here = h ? `${named(h.rows)}, ${Math.min(h.built, houseOrder(h.rows).length)} of ${houseOrder(h.rows).length} blocks built; each edit Claude makes places the next one` : 'none (/hb house off): edits place planks on his plot'
    return x.session ? `house here: ${here}\ndefault for new sessions: ${startWords}\n${how}` : `house: ${here}`
  }
  if (a === 'off' && parts.length === 1) {
    await saveProgress($, w, null)
    return 'house: none in this session; edits place planks on his plot again'
  }
  if (a === 'default' && parts.length === 1) {
    if (!x.session) return 'house: this world has no session to keep a default for'
    const h = await loadHouse($, w)
    if (!h) return 'house: this session has none to make the default (/hb house <code> first)'
    await saveDefault($, h.rows)
    return `house: ${named(h.rows)} is the default; new sessions start from it, and sessions that placed no block yet take it now`
  }
  if (a === 'use-default' && parts.length === 1) {
    if (!x.session) return 'house: this world has no session to take the default'
    await saveProgress($, w, fresh(start), false)
    return `house: this session builds the default, ${named(start)}, from its first block`
  }
  // /hb house default <code> (the designer's Make default): the default only; this session follows
  // it like any other (it takes the new default while it placed no block; one that placed a block keeps its house)
  if (a === 'default' && parts.length === 2) {
    if (!x.session) return 'house: this world has no session to keep a default for'
    const rows = parseHouse(parts[1]!)
    if (!rows) return 'house: that is not a house code (it starts with v1: and has five rows of seven letters)'
    await saveDefault($, rows)
    const h = await loadHouse($, w)
    const here = h && same(h.rows, rows) ? 'this session takes it now' : h ? `this session keeps its own house (${Math.min(h.built, houseOrder(h.rows).length)} of ${houseOrder(h.rows).length} blocks built); /hb house use-default builds the default here` : 'this session keeps no house (/hb house off); /hb house use-default builds the default here'
    return `house: ${named(rows)} is the default; new sessions start from it, and sessions that placed no block yet take it now; ${here}`
  }
  const rows = parseHouse(a)
  if (!rows || parts.length > 2 || (parts.length === 2 && parts[1] !== 'default')) return 'house: that is not a house code (it starts with v1: and has five rows of seven letters), or add the word default after it'
  await saveProgress($, w, fresh(rows), true)
  if (parts[1] === 'default' && x.session) {
    await saveDefault($, rows)
    return `house: Steve will build it here, ${houseOrder(rows).length} blocks, one for each edit Claude makes; it is the default for new sessions too`
  }
  return `house: Steve will build it here, ${houseOrder(rows).length} blocks, one for each edit Claude makes`
}
/** The design a new session of this world starts from (the default saved, else its project's from an earlier version, else the
 *  Cottage) and whether a default is saved: the designer pane's line. Never throws. */
export async function startDesign($: EngineInterface, w: Where): Promise<{ rows: string[]; saved: boolean }> {
  try {
    const x = whereOf(w)
    const def = x.session ? await loadDefault($) : null
    return { rows: startRows(def, x.session ? await loadDesign($, x.folder) : null), saved: !!def }
  } catch {
    return { rows: [...COTTAGE], saved: false }
  }
}
/** Forgets the caches (tests: a reload of the module). */
export function resetHouseCache(): void {
  designs.clear()
  progress.clear()
  defaultRows = undefined
  peeking.clear()
}
