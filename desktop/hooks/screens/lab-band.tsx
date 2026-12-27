// /hb lab, tests 11 to 13 (before any clickable screen is built, a house designer like the game's loom or the
// game's menus opening inside the band, three things must be known in the app). While they run they take the band's
// place (register.tsx's band hook asks labBandSite first): a picture of plain shapes and the system's own text (nothing
// from the game's pictures or the pack), with the see-through pointer region over it laid exactly as the band's Hover and
// click lays its own (sites/pointer.tsx), keyed 'lab-band'.
//   11  A row of 9 slots and a 7 x 5 grid, each square one game block in the game's 18 px slot (the 16 px block and its
//       frame; the game's slot hover covers those 18 px) at the band's scale. The square the pointer is on lights as the
//       game lights a slot; a click marks it green. The squares pointed at and clicked are kept ($.store LAB_BAND_KEY),
//       so /hb status all says which were reached and which were missed. The pointer moves in whole text cells (about
//       7.5 px across; rows of about 18 px, an estimate): from the region's size in cells, the squares no cell's
//       middle falls in are worked out, so a square that can never be pointed at is told from one he did not point at.
//   12  A click on "12 Open a pane" asks the app to open a small pane (LAB_PANE_ID). A post from the region is code "on
//       nobody's behalf" (the types, ui.message), not his own press, and the types hold such a pane back below 144
//       columns (110 for one he opened before); his window is 107. Kept: whether it opened, the app's reason, and the width
//       the band last had (the viewport's columns and the band's own). A pane held back is closed at once, so it never
//       opens by itself later.
//   13  A click on "13 Tall band" makes the band 14 rows tall for 20 s, then gives the test back. The types
//       (AbovePrompt.maxRows): a tree of at most maxRows rows shows whole, a taller one scrolls in a window of maxRows
//       less the "n more" row; they name no refusal for height. Kept: the rows the app gave the band then; he clicks what
//       he saw: All 14, Scrolls, Cut or None.
// They end with Stop in the lab, /hb lab stop, or by themselves 15 minutes after his last point or click. Nothing here
// sends, spends or changes the model. Never throws.
import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, RenderElement, RenderViewport } from 'claude-code'

import type { HbLabBand } from '../../types'
import { isOff, readOptions } from '../deps.ts'
import { heldKeep, heldPeek, heldRead, heldWrote } from '../held.ts'
import { COLUMN_PX } from '../look.ts'
import { lookOptions } from '../options.ts'
import { clearPointer } from '../sites/band.tsx'
import { closePane } from './parts.tsx'

/** Where the results are kept, the region's key, the test pane's id. */
export const LAB_BAND_KEY = 'lab-band-v1'
export const LAB_REGION = 'lab-band'
export const LAB_PANE_ID = 'hb-lab-12'
/** Test 13: the tall band's rows and how long it stays. */
export const TALL_ROWS = 14
export const TALL_MS = 20_000
/** The tests give the band back by themselves this long after his last point or click. */
export const LAB_IDLE_MS = 15 * 60_000
/** A text row in CSS px until the region has said its size (an estimate). */
export const ROW_PX0 = 18

export const LB0: HbLabBand = { on: false, at: 0, hover: null, reached: [], marked: [], cols: 0, rows: 0, tallUntil: 0, acts: 0 }
const labBandA = atom({ plugin: 'hungerbar', key: 'labBand' } as const, LB0, { shape: 'labband-1' })

// ---------- the picture's parts (game px; drawn at the band's scale) ----------
/** One slot: the game's 18 px frame round a 16 px block. */
const PITCH = 18
export const STRIP = { w: 304, h: 98 } as const
const GRID = { x: 4, y: 4, cols: 7, rows: 5 } as const
const ROW = { x: 138, y: 4, n: 9 } as const
const BUTTONS = {
  pane: { x: 138, y: 27, w: 79, h: 18, label: '12 Open a pane' },
  tall: { x: 221, y: 27, w: 79, h: 18, label: '13 Tall band, 20 s' },
} as const
/** Test 13's answers: what he saw while the band was 14 rows tall. */
export const SAW = ['all', 'scroll', 'cut', 'none'] as const
export type Saw = (typeof SAW)[number]
const SAW_LABEL: Record<Saw, string> = { all: 'All 14', scroll: 'Scrolls', cut: 'Cut', none: 'None' }
const SAW_WORDS: Record<Saw, string> = { all: 'all 14 rows showed', scroll: 'it scrolled (part showed, the rest by scrolling)', cut: 'it was cut (part showed, no way to the rest)', none: 'nothing showed' }
const ANSWER = { x: 138, y: 49, w: 38, h: 14, gap: 3 } as const

/** Every square of test 11, in the order he is asked to go through them: the 9 slots, then the grid row by row. */
export const SQUARES: readonly string[] = [
  ...Array.from({ length: ROW.n }, (_, i) => `s:${i}`),
  ...Array.from({ length: GRID.cols * GRID.rows }, (_, i) => `g:${i}`),
]
const SQUARE_SET: ReadonlySet<string> = new Set(SQUARES)
/** Every zone of the picture: the squares, the two buttons, test 13's answers. */
export const ZONE_IDS: readonly string[] = [...SQUARES, 'pane', 'tall', ...SAW.map((s) => `a:${s}`)]
const ZONE_SET: ReadonlySet<string> = new Set(ZONE_IDS)

type Rect = { x: number; y: number; w: number; h: number }
/** A zone's place in the picture (game px), or null. Pure. */
export function boxOf(id: string): Rect | null {
  let m = /^s:(\d)$/.exec(id)
  if (m) {
    const i = Number(m[1])
    return i < ROW.n ? { x: ROW.x + i * PITCH, y: ROW.y, w: PITCH, h: PITCH } : null
  }
  m = /^g:(\d{1,2})$/.exec(id)
  if (m) {
    const i = Number(m[1])
    return i < GRID.cols * GRID.rows ? { x: GRID.x + (i % GRID.cols) * PITCH, y: GRID.y + Math.floor(i / GRID.cols) * PITCH, w: PITCH, h: PITCH } : null
  }
  if (id === 'pane' || id === 'tall') return BUTTONS[id]
  m = /^a:([a-z]+)$/.exec(id)
  const k = m ? SAW.indexOf(m[1] as Saw) : -1
  return k < 0 ? null : { x: ANSWER.x + k * (ANSWER.w + ANSWER.gap), y: ANSWER.y, w: ANSWER.w, h: ANSWER.h }
}
const ZONE_BOXES: readonly [string, Rect][] = ZONE_IDS.map((id) => [id, boxOf(id)!])

/** The zones as the pointer region takes them: fractions of the picture, each with a tooltip (so pointing at any of
 *  them is posted as the hover). Pure. */
export function labZones(): { id: string; x: number; y: number; w: number; h: number; tip: true }[] {
  const r = (n: number) => Math.round(n * 1e6) / 1e6
  return ZONE_BOXES.map(([id, b]) => ({ id, x: r(b.x / STRIP.w), y: r(b.y / STRIP.h), w: r(b.w / STRIP.w), h: r(b.h / STRIP.h), tip: true as const }))
}

/** The zone at a point of the picture (game px), or null. Pure. */
function zoneAtPx(x: number, y: number): string | null {
  for (const [id, b] of ZONE_BOXES) if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) return id
  return null
}

/** The squares no pointer cell can land on, for a region of cols x rows cells over the picture: the pointer is in
 *  whole cells, and the region takes a cell's middle (sites/pointer.tsx fractionOf). Pure. */
export function unreachable(cols: number, rows: number): string[] {
  if (!(cols > 0) || !(rows > 0) || cols > 1000 || rows > 1000) return []
  const hit = new Set<string>()
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const id = zoneAtPx(((c + 0.5) / cols) * STRIP.w, ((r + 0.5) / rows) * STRIP.h)
      if (id) hit.add(id)
    }
  }
  return SQUARES.filter((id) => !hit.has(id))
}

/** A zone in his words: "slot 4", "row 2 col 3", "the 12 button", "All 14". Pure. */
export function squareName(id: string): string {
  const s = /^s:(\d)$/.exec(id)
  if (s) return `slot ${Number(s[1]) + 1}`
  const g = /^g:(\d{1,2})$/.exec(id)
  if (g) return `row ${Math.floor(Number(g[1]) / GRID.cols) + 1} col ${(Number(g[1]) % GRID.cols) + 1}`
  if (id === 'pane') return 'the 12 button'
  if (id === 'tall') return 'the 13 button'
  const a = /^a:([a-z]+)$/.exec(id)
  return a && (SAW as readonly string[]).includes(a[1]!) ? SAW_LABEL[a[1] as Saw] : id
}

/** Numbers as runs: [1, 2, 3, 5] is "1-3, 5". Pure. */
function runs(ns: number[]): string {
  const out: string[] = []
  for (let i = 0; i < ns.length; i++) {
    let j = i
    while (j + 1 < ns.length && ns[j + 1] === ns[j]! + 1) j++
    out.push(j > i ? `${ns[i]}-${ns[j]}` : `${ns[i]}`)
    i = j
  }
  return out.join(', ')
}

/** Squares in his words, short: "slots 1-9; row 1 col 1-7; row 2 col 1-4, 6-7", or "none". Pure. */
export function squaresWords(ids: readonly string[]): string {
  const set = new Set(ids)
  const parts: string[] = []
  const slots = Array.from({ length: ROW.n }, (_, i) => i).filter((i) => set.has(`s:${i}`)).map((i) => i + 1)
  if (slots.length) parts.push(`${slots.length > 1 ? 'slots' : 'slot'} ${runs(slots)}`)
  for (let r = 0; r < GRID.rows; r++) {
    const cols = Array.from({ length: GRID.cols }, (_, c) => c).filter((c) => set.has(`g:${r * GRID.cols + c}`)).map((c) => c + 1)
    if (cols.length) parts.push(`row ${r + 1} col ${runs(cols)}`)
  }
  return parts.length ? parts.join('; ') : 'none'
}

// ---------- what is kept ----------
export type T11 = { at: number; reached: string[]; marked: string[]; cols: number; rows: number; scale: number; bandPx: number | null; maxRows: number | null }
export type T12 = { at: number; opened: boolean; reason: string | null; columns: number | null; body: number | null; tries: number }
export type T13 = { at: number; maxRows: number | null; bodyRows: number | null; drawn: boolean; rowPx: number; saw: Saw | null }
export type LabBandRecord = { v: 1; t11?: T11; t12?: T12; t13?: T13 }

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const ids = (v: unknown, set: ReadonlySet<string>): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && set.has(x)))] : [])
const words = (v: unknown, max = 300): string | null => (typeof v === 'string' && v ? v.slice(0, max) : null)

/** A stored record (anything malformed is left out: that test reads as not run). Pure. */
export function parseLabBand(raw: unknown): LabBandRecord {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, Record<string, unknown> | undefined>
  const out: LabBandRecord = { v: 1 }
  if ((raw as { v?: unknown } | null)?.v !== 1) return out
  const a = r.t11, b = r.t12, c = r.t13
  if (a && num(a.at) !== null) {
    out.t11 = { at: num(a.at)!, reached: ids(a.reached, SQUARE_SET), marked: ids(a.marked, SQUARE_SET), cols: num(a.cols) ?? 0, rows: num(a.rows) ?? 0, scale: num(a.scale) ?? 2, bandPx: num(a.bandPx), maxRows: num(a.maxRows) }
  }
  if (b && num(b.at) !== null && typeof b.opened === 'boolean') {
    out.t12 = { at: num(b.at)!, opened: b.opened, reason: words(b.reason), columns: num(b.columns), body: num(b.body), tries: num(b.tries) ?? 1 }
  }
  if (c && num(c.at) !== null) {
    out.t13 = { at: num(c.at)!, maxRows: num(c.maxRows), bodyRows: num(c.bodyRows), drawn: c.drawn === true, rowPx: num(c.rowPx) ?? ROW_PX0, saw: (SAW as readonly unknown[]).includes(c.saw) ? (c.saw as Saw) : null }
  }
  return out
}

// ---------- the module's memory (a reload starts it again; the atom and the store stay) ----------
/** The record as last read or written. */
let kept: LabBandRecord | null = null
/** What the band was given at its last drawing of the tests: the viewport's columns, its own, its rows, the scale. */
let seen: { columns: number | null; body: number; maxRows: number | null; bodyRows: number | null; scale: 2 | 3 } | null = null
/** Test 13: the timer that ends the tall band, and what the app gave the band while it was tall. */
let tallTimer: { cancel: () => void } | null = null
let tallSeen: { maxRows: number | null; bodyRows: number | null; rowPx: number } | null = null
/** Why the app refused the strip's pointer region (ui.fault), or null: the strip is then drawn without it. */
let stripFault: string | null = null
/** The last press acted on, by region instance, so a press carried again in later posts does nothing again. */
const pressSeen = new Map<string, number>()

/** A test or a reload starts clean. */
export function resetLabBand(): void {
  kept = null
  seen = null
  if (tallTimer) {
    try {
      tallTimer.cancel()
    } catch {
      // already gone
    }
  }
  tallTimer = null
  tallSeen = null
  stripFault = null
  pressSeen.clear()
}

async function loadRec($: EngineInterface): Promise<LabBandRecord> {
  if (kept) return kept
  try {
    kept = parseLabBand(await $.store.get(LAB_BAND_KEY))
    return kept
  } catch {
    return { v: 1 }
  }
}

async function saveRec($: EngineInterface, rec: LabBandRecord): Promise<void> {
  kept = rec
  try {
    await $.store.set(LAB_BAND_KEY, rec)
  } catch {
    // kept for this run of the mod; /hb status all still says it
  }
}

async function readLB($: EngineInterface): Promise<HbLabBand> {
  return { ...LB0, ...(await read($, labBandA)) }
}

/** Running: started, and not left alone for LAB_IDLE_MS (or the band is tall now). Pure. */
export function labBandRunning(s: HbLabBand, now: number): boolean {
  return s.on && (s.tallUntil > now || now - s.at <= LAB_IDLE_MS)
}

/** One text row of the band in CSS px: the strip's height over the rows its region spans, once it said; else ROW_PX0. */
function rowPxOf(s: Pick<HbLabBand, 'rows'>, scale: number): number {
  return s.rows > 0 ? Math.round(((STRIP.h * scale) / s.rows) * 10) / 10 : ROW_PX0
}

// ---------- the region's posts ----------
/** A post of the strip's region, as the tests read it (sites/pointer.tsx PointerPost); anything unknown is left out. */
export type LabPost = { hover?: string | null; press?: string | null; cols?: number; rows?: number; born?: boolean; key?: string | null }
export function postOf(data: unknown): LabPost {
  const d = (data && typeof data === 'object' && !Array.isArray(data) ? data : {}) as Record<string, unknown>
  const out: LabPost = { born: d.born === true }
  if ('hover' in d) out.hover = typeof d.hover === 'string' && ZONE_SET.has(d.hover) ? d.hover : null
  if (typeof d.press === 'string' && ZONE_SET.has(d.press)) out.press = d.press
  const cols = num(d.cols), rows = num(d.rows)
  if (cols !== null && rows !== null && cols > 0 && rows > 0 && cols <= 1000 && rows <= 1000) {
    out.cols = cols
    out.rows = rows
  }
  out.key = typeof d.i === 'string' && /^[a-z0-9]{1,16}$/.test(d.i) && typeof d.n === 'number' && Number.isInteger(d.n) && d.n >= 1 ? `${d.i}:${d.n}` : null
  return out
}

/** The state after one post, and what it asks for: a pane (12), the tall band (13), or 13's answer. A press here is
 *  one not acted on before (the caller drops a repeated one). Pure. */
export function labBandNext(s: HbLabBand, p: LabPost, now: number): { next: HbLabBand; act: 'pane' | 'tall' | Saw | null } {
  const next: HbLabBand = { ...s, reached: [...s.reached], marked: [...s.marked] }
  if (p.cols !== undefined && p.rows !== undefined) {
    next.cols = p.cols
    next.rows = p.rows
  }
  let moved = false
  if (!p.born && p.hover !== undefined) {
    if (p.hover !== s.hover) moved = true
    next.hover = p.hover
    if (p.hover && SQUARE_SET.has(p.hover) && !next.reached.includes(p.hover)) next.reached.push(p.hover)
  }
  let act: 'pane' | 'tall' | Saw | null = null
  if (p.press) {
    moved = true
    if (SQUARE_SET.has(p.press)) {
      if (!next.reached.includes(p.press)) next.reached.push(p.press)
      if (!next.marked.includes(p.press)) next.marked.push(p.press)
    } else if (p.press === 'pane' || p.press === 'tall') act = p.press
    else {
      const a = p.press.slice(2)
      if ((SAW as readonly string[]).includes(a)) act = a as Saw
    }
  }
  if (moved) next.at = now
  return { next, act }
}

/** A post of the strip's region (screens/index.tsx's ui.message hook): the square pointed at, a click, and what a
 *  click on 12, 13 or an answer asks. Written only on a change. Never throws. */
export async function noteLabBand($: EngineInterface, data: unknown): Promise<void> {
  try {
    const s = await readLB($)
    if (!s.on) return
    const p = postOf(data)
    // a press carried again in a later post (the region posts its whole state) is acted on once
    if (p.press && p.key) {
      const at = p.key.lastIndexOf(':'), inst = p.key.slice(0, at), n = Number(p.key.slice(at + 1))
      if (n > (pressSeen.get(inst) ?? 0)) {
        if (pressSeen.size >= 32 && !pressSeen.has(inst)) pressSeen.clear()
        pressSeen.set(inst, n)
      } else p.press = null
    } else p.press = null
    const now = await $.clock.now()
    const { next, act } = labBandNext(s, p, now)
    if (JSON.stringify(next) !== JSON.stringify(s)) heldWrote($, labBandA, await update($, labBandA, () => next))
    if (next.reached.length !== s.reached.length || next.marked.length !== s.marked.length) await save11($, next, now)
    if (act === 'pane') await tryPane($)
    else if (act === 'tall') await startTall($)
    else if (act) await answerTall($, act)
  } catch {
    // the next post tries again
  }
}

/** The app refused the strip's region (ui.fault): it is drawn without it, and the strip says why. Never throws. */
export function noteLabBandFault(reason: unknown): void {
  stripFault = (typeof reason === 'string' && reason ? reason : 'no reason given').slice(0, 200)
}

async function save11($: EngineInterface, s: HbLabBand, now: number): Promise<void> {
  const rec = await loadRec($)
  const t11: T11 = {
    at: now, reached: [...s.reached], marked: [...s.marked], cols: s.cols, rows: s.rows, scale: seen?.scale ?? 2,
    bandPx: seen ? Math.round(seen.body * COLUMN_PX) : null, maxRows: seen?.maxRows ?? null,
  }
  await saveRec($, { ...rec, t11 })
}

/** Something the tests did (a pane asked for, an answer): the strip and the lab are drawn again with it. */
async function bump($: EngineInterface, patch: Partial<HbLabBand> = {}): Promise<void> {
  heldWrote($, labBandA, await update($, labBandA, (v) => ({ ...LB0, ...v, ...patch, acts: (v?.acts ?? 0) + 1 })))
}

/** Test 12: the small pane, asked for from the region's post. Kept: placed or not, the app's reason, the band's width
 *  then. A pane held back is closed at once (it would open by itself once the window is wide enough). */
async function tryPane($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  let opened = false
  let reason: string | null = null
  try {
    const r = await $.ui.open({ id: LAB_PANE_ID, title: 'Hungerbar lab: test 12' })
    opened = r.isPlaced === true
    if (!opened) reason = words((r as { reason?: unknown }).reason) ?? 'the app gave no reason'
  } catch (e) {
    reason = `the app refused the open: ${String((e as Error)?.message ?? e).slice(0, 200)}`
  }
  if (!opened) await closePane($, LAB_PANE_ID)
  const rec = await loadRec($)
  await saveRec($, { ...rec, t12: { at: now, opened, reason, columns: seen?.columns ?? null, body: seen?.body ?? null, tries: (rec.t12?.tries ?? 0) + 1 } })
  await bump($)
}

/** Test 13: the band 14 rows tall for TALL_MS from now. */
async function startTall($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  tallSeen = null
  await bump($, { tallUntil: now + TALL_MS, hover: null })
  armTallEnd($, TALL_MS)
}

function armTallEnd($: EngineInterface, ms: number): void {
  if (tallTimer) return
  try {
    tallTimer = $.clock.after(Math.max(1, ms), () => void endTall($))
  } catch {
    tallTimer = null
  }
}

/** The tall band's time is up: what the app gave it is kept, and the strip comes back. Never throws. */
async function endTall($: EngineInterface): Promise<void> {
  tallTimer = null
  try {
    const s = await readLB($)
    if (!s.tallUntil) return
    const now = await $.clock.now()
    if (s.tallUntil > now) {
      armTallEnd($, s.tallUntil - now)
      return
    }
    const rec = await loadRec($)
    const t13: T13 = { at: now, maxRows: tallSeen?.maxRows ?? null, bodyRows: tallSeen?.bodyRows ?? null, drawn: tallSeen !== null, rowPx: tallSeen?.rowPx ?? rowPxOf(s, seen?.scale ?? 2), saw: null }
    tallSeen = null
    await saveRec($, { ...rec, t13 })
    await bump($, { tallUntil: 0 })
  } catch {
    // the next drawing past its time arms the timer again
  }
}

/** Test 13's answer: what he saw while the band was tall. Never throws. */
export async function answerTall($: EngineInterface, saw: Saw): Promise<void> {
  try {
    const now = await $.clock.now()
    const rec = await loadRec($)
    const t13: T13 = rec.t13 ?? { at: now, maxRows: null, bodyRows: null, drawn: false, rowPx: ROW_PX0, saw: null }
    await saveRec($, { ...rec, t13: { ...t13, saw } })
    await bump($)
  } catch {
    // he clicks it again
  }
}

/** /hb lab band, or Start in the lab: the tests take the band's place, a fresh run of test 11 (what was kept stays until
 *  he reaches a square). The words to say. Never throws. */
export async function startLabBand($: EngineInterface): Promise<string> {
  try {
    if (await isOff($)) return 'Hungerbar is off. /hb on turns it back on first.'
    const now = await $.clock.now()
    stripFault = null
    // the band's own tooltip is not kept for when it comes back
    await clearPointer($)
    await loadRec($)
    heldWrote($, labBandA, await update($, labBandA, () => ({ ...LB0, on: true, at: now })))
    return 'Tests 11 to 13 are in the band above the prompt. /hb lab stop (or Stop in the lab) gives the band back.'
  } catch {
    return 'hb: that did not work this time; try again'
  }
}

/** /hb lab stop, or Stop in the lab: the band is the HUD again; what was kept stays. Never throws. */
export async function stopLabBand($: EngineInterface): Promise<string> {
  try {
    if (tallTimer) {
      tallTimer.cancel()
      tallTimer = null
    }
    const s = await readLB($)
    if (s.on || s.tallUntil) heldWrote($, labBandA, await update($, labBandA, (v) => ({ ...LB0, ...v, on: false, hover: null, tallUntil: 0 })))
    return 'Tests 11 to 13 are stopped: the band is back.'
  } catch {
    return 'hb: that did not work this time; try again'
  }
}

// ---------- the pictures ----------
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const text = (t: string, x: number, y: number, fill: string, anchor: 'start' | 'middle' | 'end' = 'start') =>
  `<text x="${x}" y="${y}" fill="${fill}"${anchor === 'start' ? '' : ` text-anchor="${anchor}"`}>${esc(t)}</text>`

/** The game's slot at (x, y): dark top and left, light bottom and right, grey inside. */
const slot = (x: number, y: number) =>
  `<rect x="${x}" y="${y}" width="18" height="18" fill="#8B8B8B"/><rect x="${x}" y="${y}" width="17" height="1" fill="#373737"/><rect x="${x}" y="${y}" width="1" height="17" fill="#373737"/><rect x="${x + 1}" y="${y + 17}" width="17" height="1" fill="#FFFFFF"/><rect x="${x + 17}" y="${y + 1}" width="1" height="17" fill="#FFFFFF"/>`

/** A plain button: black edge (white while pointed at, as the game's), grey face, its words. */
const button = (b: Rect, label: string, hot: boolean, chosen = false) =>
  `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${hot ? '#FFFFFF' : chosen ? '#55FF55' : '#000000'}"/><rect x="${b.x + 1}" y="${b.y + 1}" width="${b.w - 2}" height="${b.h - 2}" fill="${chosen ? '#2F5F2F' : '#6F6F6F'}"/>` +
  text(label, b.x + b.w / 2, b.y + b.h / 2 + 2, hot ? '#FFFFA0' : '#FFFFFF', 'middle')

/** The three lines on the strip: what to do (or why the pointer is missing), where the pointer is and how far he got,
 *  what 12 and 13 found. Pure. */
export function stripLines(s: HbLabBand, rec: LabBandRecord, fault: string | null = null): [string, string, string] {
  const one = fault ? `pointer refused: ${fault}`.slice(0, 44) : '11: point at every square, then click it'
  const two = `on ${s.hover ? squareName(s.hover) : 'nothing'} · reached ${s.reached.length}/${SQUARES.length} · clicked ${s.marked.length}`
  const t12 = rec.t12, t13 = rec.t13
  const w12 = !t12 ? 'not tried' : t12.opened ? 'opened' : 'held back'
  const w13 = !t13 ? 'not run' : t13.saw ? `you saw ${SAW_LABEL[t13.saw]}` : 'click what you saw'
  return [one, two, `12: ${w12} · 13: ${w13}`]
}

/** Test 11's strip with 12's and 13's buttons: plain shapes and the system's text, at the band's scale. Pure. */
export function stripSvg(s: HbLabBand, rec: LabBandRecord, scale: number, fault: string | null = null): { source: string; w: number; h: number; alt: string } {
  const { w: W, h: H } = STRIP
  const reached = new Set(s.reached), marked = new Set(s.marked)
  let b = `<rect width="${W}" height="${H}" fill="#202020"/>`
  for (const id of SQUARES) {
    const q = boxOf(id)!
    b += slot(q.x, q.y)
    if (marked.has(id)) b += `<rect x="${q.x + 5}" y="${q.y + 5}" width="8" height="8" fill="#55FF55"/>`
    else if (reached.has(id)) b += `<rect x="${q.x + 8}" y="${q.y + 8}" width="2" height="2" fill="#373737"/>`
    // the game's slot highlight: white at half strength over the block's 16 px
    if (id === s.hover) b += `<rect x="${q.x + 1}" y="${q.y + 1}" width="16" height="16" fill="#FFFFFF" fill-opacity="0.5"/>`
  }
  b += button(BUTTONS.pane, BUTTONS.pane.label, s.hover === 'pane')
  b += button(BUTTONS.tall, BUTTONS.tall.label, s.hover === 'tall')
  for (const k of SAW) b += button(boxOf(`a:${k}`)!, SAW_LABEL[k], s.hover === `a:${k}`, rec.t13?.saw === k)
  const [one, two, three] = stripLines(s, rec, fault)
  b += text(one, ROW.x, 73, fault ? '#FF5555' : '#FFFFFF') + text(two, ROW.x, 82, '#AAAAAA') + text(three, ROW.x, 91, '#AAAAAA')
  const alt = `Hungerbar lab, tests 11 to 13: 9 slots and a 7 by 5 grid to point at and click, a button that opens a pane, a button that makes the band tall. ${two}`
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" font-family="monospace" font-size="6" role="img" aria-label="${esc(alt)}">${b}</svg>`
  return { source, w: W * scale, h: H * scale, alt }
}

/** Test 13's band: TALL_ROWS numbered stripes, each one text row tall, and a bar that empties over the 20 s (locked to
 *  the clock: a redraw carries on where it was). Pure. */
export function tallSvg(widthPx: number, rowPx: number, leftMs: number): { source: string; w: number; h: number; alt: string } {
  const W = Math.max(300, Math.min(2000, Math.round(widthPx)))
  const R = rowPx > 4 && rowPx < 80 ? rowPx : ROW_PX0
  const H = Math.round(TALL_ROWS * R)
  const y = (i: number) => Math.round(i * R * 10) / 10
  const size = Math.max(8, Math.min(13, Math.round(R * 0.6)))
  let b = ''
  for (let i = 0; i < TALL_ROWS; i++) {
    const base = y(i) + Math.round(R * 0.7)
    b += `<rect y="${y(i)}" width="${W}" height="${Math.round((y(i + 1) - y(i)) * 10) / 10}" fill="${i % 2 ? '#3A3A3A' : '#262626'}"/>`
    b += text(`${i + 1}`, 6, base, '#FFFF55') + text(`${i + 1}`, W - 6, base, '#FFFF55', 'end')
  }
  b += text(`Test 13: the band is ${TALL_ROWS} rows tall for 20 s. Count the rows you see.`, W / 2, Math.round(R * 0.7), '#FFFFFF', 'middle')
  b += text(`Row ${TALL_ROWS}: the last one`, W / 2, y(TALL_ROWS - 1) + Math.round(R * 0.7), '#FFFFFF', 'middle')
  const gone = Math.max(0, Math.min(TALL_MS, TALL_MS - Math.round(leftMs)))
  b += `<rect class="hbl-bar" y="${Math.max(0, y(1) - 2)}" width="${W}" height="2" fill="#55FF55" style="animation:hbl-bar ${TALL_MS}ms linear forwards;animation-delay:-${gone}ms"/>`
  const style = '<style>@keyframes hbl-bar{from{transform:scaleX(1)}to{transform:scaleX(0)}}.hbl-bar{transform-origin:0 0}</style>'
  const alt = `Hungerbar lab, test 13: the band ${TALL_ROWS} rows tall for 20 seconds, rows numbered 1 to ${TALL_ROWS}`
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="monospace" font-size="${size}" role="img" aria-label="${esc(alt)}">${style}${b}</svg>`
  return { source, w: W, h: H, alt }
}

// ---------- the band while they run ----------
/** What the band hook reads of its props. */
export type LabBandProps = { maxRows?: unknown; bodyColumns?: unknown; scroll?: { bodyRows?: unknown } | null }

/** The tests in the band's place while they run, or null (not running, /hb off, or anything failed): the band is drawn
 *  as ever then. Reads the atom, so a start or stop draws the band again. Never throws. */
export async function labBandSite($: EngineInterface, props: LabBandProps, viewport: RenderViewport | undefined, ui: Elements['desktop']): Promise<RenderElement | null> {
  try {
    // (asked before every band: from memory while the lab is off, held.ts, no wait on the host (the write that
    // starts it draws the band again); read and awaited while it runs, so its hovers draw the band alone, as before)
    const was = heldPeek(labBandA)
    const s = { ...LB0, ...(was && !was.v.on ? await heldRead(labBandA, () => read($, labBandA)) : heldKeep(labBandA, await read($, labBandA))) }
    if (!s.on || (await isOff($))) return null
    const now = await $.clock.now()
    if (!labBandRunning(s, now)) return null
    const body = num(props.bodyColumns) ?? 100
    const width = Math.round(body * COLUMN_PX)
    const scale = lookOptions(await readOptions($), { width, now }).scale
    seen = { columns: num(viewport?.columns), body, maxRows: num(props.maxRows), bodyRows: num(props.scroll?.bodyRows), scale }
    const rec = await loadRec($)
    const { Box, Client, Svg } = ui
    if (s.tallUntil > now) {
      const rowPx = rowPxOf(s, scale)
      tallSeen = { maxRows: seen.maxRows, bodyRows: seen.bodyRows, rowPx }
      // after a reload the timer is gone: the drawing arms it again
      armTallEnd($, s.tallUntil - now)
      const t = tallSvg(width, rowPx, s.tallUntil - now)
      return (
        <Box justifyContent="center">
          <Svg source={t.source} alt={t.alt} width={t.w} height={t.h} />
        </Box>
      )
    }
    const pic = stripSvg(s, rec, scale, stripFault)
    if (stripFault) {
      return (
        <Box justifyContent="center">
          <Svg source={pic.source} alt={pic.alt} width={pic.w} height={pic.h} />
        </Box>
      )
    }
    return (
      <Box justifyContent="center">
        <Box position="relative">
          <Svg source={pic.source} alt={pic.alt} width={pic.w} height={pic.h} />
          <Box position="absolute" top={0} left={0} right={0} bottom={0}>
            <Client key="lab-band" module="../sites/pointer.tsx" props={{ zones: labZones() }} width="100%" height="100%" />
          </Box>
        </Box>
      </Box>
    )
  } catch {
    return null
  }
}

// ---------- what they found, in words ----------
const cellPx = (t: Pick<T11, 'cols' | 'rows' | 'scale'>) =>
  t.cols > 0 && t.rows > 0 ? `${Math.round(((STRIP.w * t.scale) / t.cols) * 10) / 10} x ${Math.round(((STRIP.h * t.scale) / t.rows) * 10) / 10} px` : null

/** Test 11's finding, one line. Pure. */
export function found11(t: T11 | undefined): string {
  if (!t) return 'not run yet'
  const missed = SQUARES.filter((id) => !t.reached.includes(id))
  const never = unreachable(t.cols, t.rows)
  const px = cellPx(t)
  return [
    `${t.reached.length} of ${SQUARES.length} squares reached${missed.length ? ` (missed: ${squaresWords(missed)})` : ', none missed'}`,
    `${t.marked.length} clicked`,
    ...(px ? [`one pointer cell about ${px}${never.length ? `, so no cell lands on ${squaresWords(never)}` : ', so every square can be pointed at'}`] : []),
    ...(t.maxRows !== null ? [`the band could take ${t.maxRows} rows`] : []),
  ].join('; ')
}

/** Test 12's finding, one line. Pure. */
export function found12(t: T12 | undefined): string {
  if (!t) return 'not tried yet'
  const at = t.columns !== null ? `${t.columns} columns (the band ${t.body ?? '?'})` : `the band's ${t.body ?? '?'} columns`
  return t.opened ? `the pane opened, at ${at}` : `the app held the pane back at ${at}: ${t.reason ?? 'no reason given'}`
}

/** Test 13's finding, one line. Pure. */
export function found13(t: T13 | undefined): string {
  if (!t) return 'not run yet'
  const rows = t.maxRows !== null ? `the app gave the band ${t.maxRows} rows${t.bodyRows !== null ? ` (${t.bodyRows} before the "n more" row)` : ''}, so by its types a ${TALL_ROWS}-row band ${t.maxRows >= TALL_ROWS ? 'shows whole' : 'scrolls'}` : 'the band was never drawn tall'
  return `${rows}; you saw: ${t.saw ? SAW_WORDS[t.saw] : 'not answered yet'}`
}

/** For the lab pane: whether they run, and the three findings. Reads the atom (the pane is drawn again on a change). */
export async function labBandNow($: EngineInterface): Promise<{ state: string; f11: string; f12: string; f13: string }> {
  const s = await readLB($)
  const now = await $.clock.now()
  const rec = await loadRec($)
  const state = labBandRunning(s, now) ? 'running in the band now' : s.on ? 'ended by itself (15 minutes with no point or click)' : 'not running'
  return { state, f11: found11(rec.t11), f12: found12(rec.t12), f13: found13(rec.t13) }
}

/** /hb status all: where they stand, and each finding with every square reached and missed. Never throws. */
export async function labBandLines($: EngineInterface): Promise<string[]> {
  try {
    const { state, f12, f13 } = await labBandNow($)
    const t = (await loadRec($)).t11
    const l11 = t
      ? `lab 11 (squares in the band): reached ${t.reached.length} of ${SQUARES.length}: ${squaresWords(t.reached)}. Missed: ${squaresWords(SQUARES.filter((id) => !t.reached.includes(id)))}. Clicked ${t.marked.length}: ${squaresWords(t.marked)}. ${found11(t)}; region ${t.cols} x ${t.rows} cells, scale ${t.scale}, band ${t.bandPx ?? '?'} px wide`
      : 'lab 11 (squares in the band): not run yet'
    return [`lab 11 to 13: ${state}${stripFault ? `; the app refused the strip's pointer region: ${stripFault}` : ''}`, l11, `lab 12 (a pane from a click in the band): ${f12}`, `lab 13 (a ${TALL_ROWS}-row band): ${f13}`]
  } catch {
    return ['lab 11 to 13: could not be read this time']
  }
}
