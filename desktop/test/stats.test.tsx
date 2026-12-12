// claude plugin test desktop: the records every session of the PC writes. The Statistics record (stats-v1): each session
// adds only its own counts to the record as stored at its flush, and the record's per-session marks catch a write lost
// to another session's made from an older read (hooks/screens/counters.ts flushCounters). The worlds index (worlds-v1):
// a session merges with the index as stored now, never writes back its own older copy (hooks/house.ts touchWorld).
import { expect, test } from 'claude-code/testing'
import type { EngineInterface } from 'claude-code'

import { addCounters, addPrompt, addTool, emptyCounters, flushCounters, isEmptyCounters, marksOf, noteKind } from '../hooks/screens/counters.ts'
import type { Counters, FlushIO, Own } from '../hooks/screens/counters.ts'
import { KEEP_DAYS, mergedIndex, resetWorlds, touchWorld, WORLDS_KEY } from '../hooks/house.ts'

const NOW = Date.UTC(2026, 10, 16, 12, 0, 0)
const DAY = 86_400_000
function clone<T>(v: T): T {
  return v === undefined ? v : JSON.parse(JSON.stringify(v))
}
/** The store's one record, shared by every session; each call lets the others run before it is answered. */
function record() {
  const box: { v: unknown } = { v: undefined }
  const pause = () => new Promise<void>((r) => setTimeout(r, 0))
  const io = (gate?: { set?: Promise<void> }): FlushIO => ({
    get: async () => { await pause(); return clone(box.v) },
    set: async (v) => { await pause(); if (gate?.set) await gate.set; box.v = clone(v) },
  })
  return { box, io }
}
/** A session: its own counts, as screens/act.ts keeps them. */
const session = (): Own => ({ pending: null, sent: null })
const count = (o: Own, f: (c: Counters) => Counters) => { o.pending = f(o.pending ?? emptyCounters(NOW)) }
const prompts = (n: number) => (c: Counters) => { let x = c; for (let i = 0; i < n; i++) x = addPrompt(x); return x }
const stored = (box: { v: unknown }) => box.v as Counters & { w: Record<string, number> }

test('addCounters sums every figure and table; a helper type\'s words come from the newer counts', () => {
  const a = addTool(addPrompt(emptyCounters(NOW - DAY)), 'Read', { file_path: 'C:/w/a.ts' }, false, 10)
  const b = noteKind(addTool(addPrompt(addPrompt(emptyCounters(NOW))), 'Read', { file_path: 'C:/w/a.ts' }, true, 5), 'Explore', 'looks around')
  const s = addCounters(a, b)
  expect(s.since).toBe(NOW - DAY)
  expect(s.prompts).toBe(3)
  expect(s.tools).toEqual({ Read: { used: 2, failed: 1 } })
  expect(s.files).toEqual({ 'C:/w/a.ts': { changed: 0, written: 0, read: 1 } })
  expect(s.kinds).toEqual({ Explore: 'looks around' })
  expect(isEmptyCounters(emptyCounters(NOW))).toBe(true)
  expect(isEmptyCounters(s)).toBe(false)
})

test('two sessions flushing in turn: every count of each is kept, and nothing twice', async () => {
  const { box, io } = record()
  const A = session(), B = session()
  count(A, prompts(2))
  count(A, (c) => addTool(c, 'Read', {}, false, 1))
  await flushCounters(io(), 'A', A, NOW, NOW)
  count(B, prompts(3))
  count(B, (c) => addTool(c, 'Read', {}, false, 1))
  await flushCounters(io(), 'B', B, NOW + 1, NOW)
  count(A, prompts(1))
  await flushCounters(io(), 'A', A, NOW + 2, NOW)
  // a flush with nothing new only checks its last write is there
  await flushCounters(io(), 'B', B, NOW + 3, NOW)
  await flushCounters(io(), 'A', A, NOW + 4, NOW)
  expect(stored(box).prompts).toBe(6)
  expect(stored(box).tools).toEqual({ Read: { used: 2, failed: 0 } })
  expect(Object.keys(marksOf(box.v)).sort()).toEqual(['A', 'B'])
  expect(A).toEqual({ pending: null, sent: null })
  expect(B).toEqual({ pending: null, sent: null })
})

test('two sessions flushing at once, their reads and writes interleaved: no count is lost', async () => {
  const { box, io } = record()
  box.v = { ...addPrompt(emptyCounters(NOW - DAY)), w: {} }
  const A = session(), B = session()
  count(A, prompts(4))
  count(B, prompts(5))
  // A reads, B reads, A writes, B writes from its older read: A's write is dropped, its read-back sees it and writes again
  await Promise.all([flushCounters(io(), 'A', A, NOW, NOW), flushCounters(io(), 'B', B, NOW, NOW)])
  expect(stored(box).prompts).toBe(1 + 4 + 5)
  // and again, with more counted on both sides in between
  count(A, prompts(2))
  count(B, prompts(7))
  await Promise.all([flushCounters(io(), 'B', B, NOW + 10, NOW), flushCounters(io(), 'A', A, NOW + 10, NOW)])
  await Promise.all([flushCounters(io(), 'A', A, NOW + 20, NOW), flushCounters(io(), 'B', B, NOW + 20, NOW)])
  expect(stored(box).prompts).toBe(1 + 4 + 5 + 2 + 7)
})

test('a write from an older read that lands after the read-back is caught at the next flush: no count lost, none twice', async () => {
  const { box, io } = record()
  const A = session(), B = session()
  count(A, prompts(3))
  count(B, prompts(4))
  // B reads first, then waits to write until A has written and read its write back
  let open = () => undefined as void
  const gate = { set: new Promise<void>((r) => { open = r }) }
  const late = flushCounters(io(gate), 'B', B, NOW, NOW)
  await new Promise<void>((r) => setTimeout(r, 5))
  await flushCounters(io(), 'A', A, NOW, NOW)
  expect(stored(box).prompts).toBe(3)
  open()
  await late
  // B's write, made from its read before A's, dropped A's three for now
  expect(stored(box).prompts).toBe(4)
  // A's next flush (nothing new counted) finds its mark missing and adds them again; B's then finds its own there
  await flushCounters(io(), 'A', A, NOW + 1, NOW)
  await flushCounters(io(), 'B', B, NOW + 2, NOW)
  await flushCounters(io(), 'A', A, NOW + 3, NOW)
  expect(stored(box).prompts).toBe(7)
  expect(A.sent).toBe(null)
  expect(B.sent).toBe(null)
})

test('a flush that cannot write keeps its counts for the next one', async () => {
  const { box, io } = record()
  const A = session()
  count(A, prompts(2))
  const broken: FlushIO = { get: io().get, set: async () => { throw new Error('store refused') } }
  let threw = ''
  try {
    await flushCounters(broken, 'A', A, NOW, NOW)
  } catch (err) {
    threw = String((err as Error).message)
  }
  expect(threw).toBe('store refused')
  expect(A.pending!.prompts).toBe(2)
  await flushCounters(io(), 'A', A, NOW + 1, NOW)
  expect(stored(box).prompts).toBe(2)
})

// ---------- the worlds index ----------
function memStore(init: Record<string, unknown>) {
  const data = new Map<string, unknown>(Object.entries(init).map(([k, v]) => [k, clone(v)]))
  const $ = {
    store: {
      get: async (k: string) => clone(data.get(k)),
      set: async (k: string, v: unknown) => { data.set(k, clone(v ?? null)) },
      delete: async (k: string) => { data.delete(k) },
      keys: async () => [...data.keys()],
    },
  } as unknown as EngineInterface
  return { $, data }
}

test('the worlds index: a session merges with the index as stored now, so another session\'s world in use is never pruned from its older copy', async () => {
  resetWorlds()
  // pure: the newer use of each world, the stored entries kept
  expect(mergedIndex({ v: 1, s: { x: { at: 5, p: 'a' }, y: { at: 1, p: 'b' } } }, { v: 1, s: { x: { at: 2, p: 'a' }, z: { at: 3, p: 'c' } } }).s).toEqual({ x: { at: 5, p: 'a' }, y: { at: 1, p: 'b' }, z: { at: 3, p: 'c' } })
  const t0 = NOW
  const m = memStore({ [WORLDS_KEY]: { v: 1, s: { x: { at: t0 - (KEEP_DAYS - 1) * DAY, p: 'c:/work' } } }, 'inv@x': { items: { dirt: 1 } } })
  // this session loads the index (x nearly 60 days unused) and keeps its own world
  await touchWorld(m.$, { session: 'a', folder: 'C:/work' }, t0)
  // another session resumes x: the index as stored says it was used now
  const ix = m.data.get(WORLDS_KEY) as { v: 1; s: Record<string, { at: number; p: string }> }
  ix.s.x = { at: t0 + DAY, p: 'c:/work' }
  m.data.set(WORLDS_KEY, ix)
  // two days on, this session keeps its world again: x is in use, not pruned, its time not set back
  await touchWorld(m.$, { session: 'a', folder: 'C:/work' }, t0 + 2 * DAY)
  expect(m.data.has('inv@x')).toBe(true)
  const after = (m.data.get(WORLDS_KEY) as { s: Record<string, { at: number }> }).s
  expect(after.x!.at).toBe(t0 + DAY)
  expect(after.a!.at).toBe(t0 + 2 * DAY)
  resetWorlds()
})
