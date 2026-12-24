// The week used up, the app's free reset pressed, and the band stayed on "You are banned
// from this server!": the figure fell (100 to a few percent) while the window's end stayed, and both the shared reading
// and the terminal's memory take the most used figure of a window for the newest. A figure seen later wins now.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'
import { noteOwn, readingOrder, readingToKeep, resetOwn, windowOrder, withEarlyReset, withShared } from '../hooks/collect.ts'
import type { ReadingWindow } from '../hooks/collect.ts'
import { emptyMemory } from '../hooks/core.js'

const NOW = Date.UTC(2026, 11, 23, 13, 50, 0)
const HOME = 'C:/u'
const ID = '00000000-1111-4222-8333-444444444444'
const END = new Date(Date.UTC(2026, 11, 27, 16, 0, 0)).toISOString()
type Limit = { kind: string; percentUsed: number; resetsAt?: string | null }
type World = { store: Map<string, unknown>; sets: string[]; optionAtomSets: number; rateLimits: Limit[]; clock: ReturnType<typeof mock.clock> }
function engine(on: On, seed: Record<string, unknown> = {}, rateLimits: Limit[] = []): World {
  const w: World = { store: new Map(Object.entries(seed)), sets: [], optionAtomSets: 0, rateLimits, clock: mock.clock(on, { now: NOW }) }
  on('store.get', (_, e) => ({ value: w.store.get(e.key) }))
  on('store.set', (_, e) => {
    w.sets.push(e.key)
    w.store.set(e.key, JSON.parse(JSON.stringify(e.value)))
    return { value: undefined }
  })
  on('store.delete', (_, e) => {
    w.store.delete(e.key)
    return { value: undefined }
  })
  on('store.keys', () => ({ value: [...w.store.keys()] }))
  on('state.set', async (_, e, next) => {
    if ((e as { key?: string }).key === 'options') w.optionAtomSets++
    return next(e)
  })
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: w.rateLimits, cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
  on('session.id', () => ({ value: ID }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.330' } as never }))
  on('settings.read', () => ({ value: {} as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('fs.read', () => { throw new Error('ENOENT') })
  on('fs.exists', () => ({ value: false }))
  on('fs.stat', () => { throw new Error('ENOENT') })
  on('fs.list', () => { throw new Error('ENOENT') })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } as never }))
  on('command.register', () => ({ value: { command: 'hb' } as never }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: [] as never }))
  on('ui.close', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  on('command.run', () => ({}))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('classic.Stop', () => ({}) as never)
  on('classic.SessionStart', () => ({}) as never)
  return w
}
const hb = async ($: Engine, args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''
const week = (percentUsed: number, resetsAt = END): ReadingWindow => ({ kind: 'seven_day', percentUsed, resetsAt })
const MIN = 60_000

test('at the same window, a figure seen later and lower by 3 points or more is the newer; anything less keeps the old order', () => {
  expect(windowOrder(week(2), week(100), { a: NOW, b: NOW - MIN })).toBe(1)
  expect(windowOrder(week(100), week(2), { a: NOW - MIN, b: NOW })).toBe(-1)
  // the old figure seen later is ordinary use, and so is a point or two either way
  expect(windowOrder(week(100), week(2), { a: NOW, b: NOW - MIN })).toBe(1)
  expect(windowOrder(week(60), week(61), { a: NOW, b: NOW - MIN })).toBe(-1)
  expect(windowOrder(week(58), week(61), { a: NOW, b: NOW - MIN })).toBe(1)
  // no times known: as before; a later window is newer whatever its figure
  expect(windowOrder(week(2), week(100))).toBe(-1)
  expect(windowOrder(week(2, new Date(Date.parse(END) + 7 * 86_400_000).toISOString()), week(100), { a: NOW - MIN, b: NOW })).toBe(1)
  expect(readingOrder([week(2)], [week(100)], NOW, { a: NOW, b: NOW - MIN })).toBe(1)
})

test('the new figure is kept for the other sessions, one still holding the old takes it and never puts the old back, and the memory is put right', () => {
  const old = { v: 1 as const, at: NOW - 4 * MIN, limits: [week(100)] } // kept by an earlier version: no `got`
  const kept = readingToKeep([week(2)], old, NOW, NOW, NOW)!
  expect(kept).toEqual({ v: 1, at: NOW, limits: [week(2)], got: NOW })
  // another session, its last reply before the reset, now at work on a new turn (so its reading counts as confirmed)
  expect(readingToKeep([week(100)], kept, NOW + MIN, NOW + MIN, NOW - 10 * MIN)).toBeNull()
  const drawn = withShared({ rateLimits: [week(100)], context: null, cost: null, startedAt: null } as never, kept, NOW + MIN, 15, { h5: null, week: null }, NOW - 10 * MIN)
  expect([drawn.from, drawn.usage?.rateLimits]).toEqual(['shared', [week(2)]])
  const m = { ...emptyMemory(), limits: { v: 1, five_hour: null, seven_day: { pct: 100, resets_at: Date.parse(END) / 1000 }, at: 0 } }
  const right = withEarlyReset(m as never, drawn.usage) as unknown as typeof m
  expect(right.limits.seven_day).toEqual({ pct: 2, resets_at: Date.parse(END) / 1000 })
  expect(withEarlyReset(m as never, { rateLimits: [week(99)] } as never)).toBe(m as never)
})

test('when a session first saw its figures: a change is now; a first look is its last turn\'s end, or long ago', () => {
  resetOwn()
  expect(noteOwn([week(100)], { lastTurnEnd: NOW - MIN }, NOW)).toBe(NOW - MIN)
  expect(noteOwn([week(100)], { lastTurnEnd: NOW }, NOW + MIN)).toBe(NOW - MIN)
  expect(noteOwn([week(2)], { lastTurnEnd: NOW }, NOW + 2 * MIN)).toBe(NOW + 2 * MIN)
  resetOwn()
  expect(noteOwn([], { lastTurnEnd: null }, NOW)).toBe(NOW) // no reading yet
  expect(noteOwn([week(2)], { lastTurnEnd: null }, NOW + MIN)).toBe(NOW + MIN) // its first reply
  resetOwn()
  expect(noteOwn([week(100)], { lastTurnEnd: null }, NOW)).toBe(0)
  resetOwn()
})

test('the whole mod: banned at 100%, the limit reset early, the next reply says 2%: the ban screen goes, for good', async ($, on) => {
  const limits = { v: 1, five_hour: null, seven_day: { pct: 100, resets_at: Date.parse(END) / 1000 }, at: NOW / 1000 - 240, fiveHourNone: true, fiveHourNoneAt: NOW / 1000 - 90_000 }
  const w = engine(on, { 'reading-v1': { v: 1, at: NOW - 4 * MIN, limits: [week(100)] }, 'memory-v1': { ...emptyMemory(), limits } }, [week(100)] as never)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  expect(await hb($, 'status')).toMatch(/week 0% .*ban lifted 2026-12-27/)
  await $.turn.start({ turnId: 't1', prompt: 'hello' } as never)
  w.rateLimits = [week(2)] as never
  await w.clock.advance(16_000)
  const after = await hb($, 'status')
  expect(after).toMatch(/week 98%/)
  expect(after).not.toMatch(/ban lifted/)
  expect((w.store.get('reading-v1') as { limits: unknown[] }).limits).toEqual([week(2)])
  expect((w.store.get('memory-v1') as { limits: { seven_day: { pct: number } } }).limits.seven_day.pct).toBe(2)
  await w.clock.advance(20 * MIN)
  expect(await hb($, 'status')).not.toMatch(/ban lifted/)
})
