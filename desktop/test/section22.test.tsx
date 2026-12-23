// claude plugin test desktop: Each session of the desktop app
// is a process of its own, with its own atoms; only the store is shared. (1) A change of Options made in one session
// now reaches the others within seconds: the store is read off the drawing (the refresh and the 5 s timer) and taken
// only when it changed, never written from there. (2) Haste stays: the permission mode is kept per session in the
// store and taken back when the app starts the session's process again (it does so for an idle session),
// and the look keeps Haste through the golden apple's moment. (3) The account's limits reading is shared:
// a session with no reading of its own draws another session's while it is under Stale after old, so the food greys
// only when no session has had a reply that recent. No game picture is read or held here.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { hudSvg } from '../hooks/look/hud.js'
import { NOW as LOOK_NOW, STATES } from '../hooks/look/states.js'
import { defaultsFrom, followStore, loadOptions, lookOptions, OPTIONS_KEY, resetOptionsCache, saveOptions } from '../hooks/options.ts'
import type { Options } from '../hooks/options.ts'
import { confirmedAt, READING_EVERY_MS, READING_KEY, readingFrom, readingOrder, readingToKeep, windowOrder, withShared } from '../hooks/collect.ts'
import type { ReadingWindow, SharedReading } from '../hooks/collect.ts'
import { modeFrom, modeKey } from '../hooks/state.ts'
import { sessionKeys } from '../hooks/house.ts'

void mock // (the kit's import line as the other files have it, so the slow runner gives these tests its time too)
const NOW = Date.UTC(2026, 11, 21, 15, 10, 0)
const S = NOW / 1000
const HOME = 'C:/u'
const ID = '00000000-2222-4333-8444-555555555555'
const WEEK_RESET = new Date(NOW + 3 * 86_400_000).toISOString()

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
const statusOf = (out: string, k: string) => JSON.parse(new RegExp(`^${k}: (.*)$`, 'm').exec(out)![1]!)
const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const
async function picture($: Engine): Promise<{ source: string; alt: string }> {
  const ui = await $.ui.mount(BAND)
  const svg = await ui.find({ type: 'Svg' })
  await ui.unmount()
  return svg!.props as { source: string; alt: string }
}
const stored = (patch: Partial<Options> = {}) => ({ ...defaultsFrom(), ...patch, v: 5 })
const RULE = '@media (prefers-reduced-motion:reduce)'

// ---------- (1) Options made in another session ----------
test('a change of Options kept by another session reaches this one within 5 s, off the drawing; the store is never written for it, and an unchanged store writes nothing', async ($, on) => {
  const w = engine(on, { [OPTIONS_KEY]: stored() }, [{ kind: 'seven_day', percentUsed: 61, resetsAt: WEEK_RESET }])
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  let all = await hb($, 'status all')
  expect(all).toMatch(/\(When Windows animations are off: Stay still\)$/m)
  expect((await picture($)).source).toContain(RULE)
  const setsBefore = w.sets.filter((k) => k === OPTIONS_KEY).length
  const atomBefore = w.optionAtomSets
  // nothing changed: the 5 s timer reads the store and writes nothing
  await w.clock.advance(5_000)
  expect(w.optionAtomSets).toBe(atomBefore)
  // "Test" presses Move anyway: its process writes the store (here: the test, as that other process)
  w.store.set(OPTIONS_KEY, stored({ reducedMotion: 'move' }))
  await w.clock.advance(5_000)
  expect(w.optionAtomSets).toBe(atomBefore + 1)
  all = await hb($, 'status all')
  expect(all).toMatch(/\(When Windows animations are off: Move anyway\)$/m)
  expect(statusOf(all, 'options').reducedMotion).toBe('move')
  expect(all).toMatch(/notes: .*options: taken from the store \(another session changed them\)/)
  // every site drew it: the band's picture has no reduced-motion rule now
  expect((await picture($)).source).not.toContain(RULE)
  // the store was never written for it, and the same store again writes nothing more
  await w.clock.advance(5_000)
  expect(w.sets.filter((k) => k === OPTIONS_KEY).length).toBe(setsBefore)
  expect(w.optionAtomSets).toBe(atomBefore + 1)
  // a press here afterwards keeps working and stays: /hb hide writes the store once, the follow does not undo it
  await hb($, 'hide')
  expect((w.store.get(OPTIONS_KEY) as { hidden: boolean; reducedMotion: string })).toMatchObject({ hidden: true, reducedMotion: 'move' })
  await w.clock.advance(5_000)
  expect(statusOf(await hb($, 'status all'), 'options')).toMatchObject({ hidden: true, reducedMotion: 'move' })
})

test('followStore, pure host: nothing before the first load; a changed store is mirrored and handed to prepare; never a store write; a save of this session during the read wins', async () => {
  let value: unknown = stored()
  const writes: unknown[] = [], atom: unknown[] = []
  let duringGet: (() => Promise<unknown>) | null = null
  const host = {
    store: {
      get: async () => { const v = value; if (duringGet) { const f = duringGet; duringGet = null; await f() } return v },
      set: async (_k: string, v: unknown) => { writes.push(v); value = v },
    },
    state: { get: async () => ({ value: undefined }), set: async (_r: unknown, v: unknown) => { atom.push(v) } },
  }
  resetOptionsCache()
  try {
    // before this session read the store once (its start), nothing is followed
    expect(await followStore(host as never)).toBeNull()
    await loadOptions(host as never)
    expect(writes).toEqual([])
    const n0 = atom.length
    expect(await followStore(host as never)).toBeNull() // the same store
    expect(atom.length).toBe(n0)
    value = stored({ reducedMotion: 'move', clouds: false })
    const seen: Options[] = []
    const o = await followStore(host as never, {}, async (x) => { seen.push(x) })
    expect(o).toMatchObject({ reducedMotion: 'move', clouds: false })
    expect(seen.map((x) => x.reducedMotion)).toEqual(['move'])
    expect(atom.length).toBe(n0 + 1)
    expect(await followStore(host as never)).toBeNull()
    // a press here while the store was being read: the read is dropped, the press stands (in the store and the atom)
    value = stored({ reducedMotion: 'still' })
    duringGet = async () => { await saveOptions(host as never, { ...defaultsFrom(), reducedMotion: 'move', clouds: false, hidden: true }) }
    expect(await followStore(host as never)).toBeNull()
    expect((atom.at(-1) as { value: Options }).value).toMatchObject({ hidden: true })
    expect(writes).toHaveLength(1) // that press, and nothing from the follow
  } finally {
    resetOptionsCache()
  }
})

// ---------- (2) Haste ----------
const effectsOf = (alt: string) => alt.split(/;\s*/).filter((a) => /^(Haste|Absorption|Regeneration|Night Vision|Luck|Speed|Plan)/.test(a))
test('the look keeps Haste first through the golden apple\'s moment and after it, Compact and Full, both grounds', () => {
  const view = { ...STATES.ultra.view, modes: ['auto'] }
  for (const band of ['compact', 'full'] as const) for (const ground of ['world', 'dirt'] as const) {
    for (const ago of [null, 0, 1_600, 3_000, 6_550, 6_700, 60_000]) {
      const o = { ...defaultsFrom(), band, backdrop: ground }
      const r = hudSvg(view as never, { ...lookOptions(o, { width: 742, now: LOOK_NOW, mode: 'dark', moments: ago === null ? {} : { goldAgoMs: ago }, idPrefix: 'hb-' }), ground } as never)
      const fx = effectsOf(r.alt)
      expect(fx[0]).toBe('Haste: auto-accept on')
      expect(fx).toContain('Absorption: no 5-hour limit')
    }
  }
})

test('the mode is kept per session (once a change), and a new start of the session\'s process takes it back with no prompt: Haste from the first reading', async ($, on) => {
  const w = engine(on, {}, [{ kind: 'seven_day', percentUsed: 61, resetsAt: WEEK_RESET }])
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  expect(statusOf(await hb($, 'status all'), 'view').modes).toBeUndefined()
  await $.classic.Stop({ permission_mode: 'auto' } as never)
  await $.classic.Stop({ permission_mode: 'auto' } as never)
  expect(statusOf(await hb($, 'status all'), 'view').modes).toEqual(['auto'])
  expect(w.store.get(modeKey(ID))).toEqual({ v: 1, mode: 'auto' })
  expect(w.sets.filter((k) => k === modeKey(ID))).toHaveLength(1)
  // pruned with the session's world
  expect(sessionKeys(ID)).toContain(`mode@${ID}`)
  expect([modeFrom({ v: 1, mode: 'plan' }), modeFrom({ v: 2, mode: 'plan' }), modeFrom(null), modeFrom({ v: 1, mode: '' })]).toEqual(['plan', null, null, null])
})

test('the session\'s process started again (the store holds its mode, the live atom nothing): Haste is drawn at once', async ($, on) => {
  engine(on, { [modeKey(ID)]: { v: 1, mode: 'auto' } }, [{ kind: 'seven_day', percentUsed: 61, resetsAt: WEEK_RESET }])
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  expect(statusOf(await hb($, 'status all'), 'view').modes).toEqual(['auto'])
  expect(effectsOf((await picture($)).alt)[0]).toBe('Haste: auto-accept on')
})

test('the classic SessionStart\'s mode, heard before the arm, wins over the one kept, and is kept', async ($, on) => {
  const w = engine(on, { [modeKey(ID)]: { v: 1, mode: 'auto' } }, [{ kind: 'seven_day', percentUsed: 61, resetsAt: WEEK_RESET }])
  await $.classic.SessionStart({ source: 'resume', permission_mode: 'plan' } as never)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  expect(statusOf(await hb($, 'status all'), 'view').modes).toEqual(['plan'])
  expect(w.store.get(modeKey(ID))).toEqual({ v: 1, mode: 'plan' })
})

// ---------- (3) the limits reading, shared ----------
const win = (kind: 'five_hour' | 'seven_day', percentUsed: number, resetsAt: string | null): ReadingWindow => ({ kind, percentUsed, resetsAt })
const usageOf = (limits: ReadingWindow[]) => ({ rateLimits: limits, context: null, cost: null, startedAt: null })
test('the reading\'s order, what is kept and what is drawn, pure', () => {
  const r1 = new Date(NOW + 86_400_000).toISOString(), r2 = new Date(NOW + 2 * 86_400_000).toISOString()
  // a later reset is newer; at the same reset, more used is newer
  expect(windowOrder(win('seven_day', 10, r2), win('seven_day', 90, r1))).toBe(1)
  expect(windowOrder(win('seven_day', 60, r1), win('seven_day', 61, r1))).toBe(-1)
  expect(windowOrder(win('seven_day', 61, r1), win('seven_day', 61, r1))).toBe(0)
  // the week first; a 5-hour window only one reply has: newer while its reset is to come, older once it is past
  const past = new Date(NOW - 60_000).toISOString(), ahead = new Date(NOW + 3_600_000).toISOString()
  expect(readingOrder([win('seven_day', 61, r1)], [win('seven_day', 60, r1), win('five_hour', 10, ahead)], NOW)).toBe(1)
  expect(readingOrder([win('seven_day', 61, r1), win('five_hour', 10, ahead)], [win('seven_day', 61, r1)], NOW)).toBe(1)
  expect(readingOrder([win('seven_day', 61, r1)], [win('seven_day', 61, r1), win('five_hour', 80, past)], NOW)).toBe(1)
  expect(readingOrder([win('seven_day', 61, r1)], [win('seven_day', 61, r1)], NOW)).toBe(0)
  // kept: only a reading a reply confirmed; a newer one at once, as good a minute later, an older one never
  const kept: SharedReading = { v: 1, at: NOW - 30_000, limits: [win('seven_day', 61, r1)] }
  expect(confirmedAt({ working: true, lastTurnEnd: null }, NOW)).toBe(NOW)
  expect(confirmedAt({ working: false, lastTurnEnd: NOW - 5_000 }, NOW)).toBe(NOW - 5_000)
  expect(confirmedAt({ working: false, lastTurnEnd: null }, NOW)).toBeNull()
  expect(readingToKeep([win('seven_day', 61, r1)], kept, null, NOW)).toBeNull()
  expect(readingToKeep([], kept, NOW, NOW)).toBeNull()
  expect(readingToKeep([win('seven_day', 62, r1)], kept, NOW, NOW)).toEqual({ v: 1, at: NOW, limits: [win('seven_day', 62, r1)] })
  expect(readingToKeep([win('seven_day', 61, r1)], kept, NOW, NOW)).toBeNull()
  expect(readingToKeep([win('seven_day', 61, r1)], kept, kept.at + READING_EVERY_MS, NOW + READING_EVERY_MS)).toEqual({ v: 1, at: kept.at + READING_EVERY_MS, limits: [win('seven_day', 61, r1)] })
  expect(readingToKeep([win('seven_day', 50, r1)], kept, NOW, NOW)).toBeNull()
  expect(readingToKeep([win('seven_day', 50, r1)], null, NOW, NOW)).toEqual({ v: 1, at: NOW, limits: [win('seven_day', 50, r1)] })
  // drawn: none of its own takes the kept one while it is fresh, with the reply's time as "seen"
  const seen0 = { h5: null, week: null }
  const a = withShared(usageOf([]), kept, NOW, 15, seen0)
  expect([a.from, a.usage?.rateLimits, a.seen]).toEqual(['shared', [win('seven_day', 61, r1)], { h5: null, week: kept.at }])
  expect(withShared(usageOf([]), { ...kept, at: NOW - 15 * 60_000 }, NOW, 15, seen0).from).toBe('none')
  expect(withShared(null, null, NOW, 15, seen0).from).toBe('none')
  // its own, older: the kept one in its place (its own "seen" stays); its own, newer or the same: its own
  const own = { h5: null, week: NOW }
  const b = withShared({ ...usageOf([win('seven_day', 55, r1)]), rateLimits: [win('seven_day', 55, r1), { kind: 'spend_limit', percentUsed: 5, resetsAt: null }] }, kept, NOW, 15, own)
  expect([b.from, b.usage?.rateLimits, b.seen]).toEqual(['shared', [win('seven_day', 61, r1), { kind: 'spend_limit', percentUsed: 5, resetsAt: null }], own])
  expect(withShared(usageOf([win('seven_day', 70, r1)]), kept, NOW, 15, own).from).toBe('own')
  expect(withShared(usageOf([win('seven_day', 61, r1)]), kept, NOW, 15, own).from).toBe('own')
  // what the store holds is read with care
  expect(readingFrom({ v: 1, at: NOW, limits: [{ kind: 'seven_day', percentUsed: 61, resetsAt: r1 }, { kind: 'other', percentUsed: 1, resetsAt: null }] })).toEqual({ v: 1, at: NOW, limits: [win('seven_day', 61, r1)] })
  expect([readingFrom(null), readingFrom({ v: 2, at: NOW, limits: [] }), readingFrom({ v: 1, at: 'x', limits: [] }), readingFrom({ v: 1, at: NOW, limits: [] })]).toEqual([null, null, null, null])
})

// the memory every session keeps (no 5-hour window on the plan, the week 61% used)
const MEMORY = { v: 1, limits: { v: 1, five_hour: null, seven_day: { pct: 61, resets_at: S + 3 * 86_400 }, at: S - 1_200, fiveHourNone: true, fiveHourNoneAt: S - 86_400 }, shown: null, hist: null, usage: null, config: null, git: null }
test('a session with no reply of its own (its process started again) draws another session\'s fresh reading, not grey; it greys once no session had a reply within Stale after', async ($, on) => {
  const kept = { v: 1, at: NOW - 2 * 60_000, limits: [{ kind: 'seven_day', percentUsed: 61, resetsAt: WEEK_RESET }] }
  const w = engine(on, { 'memory-v1': MEMORY, [READING_KEY]: kept }, [])
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  let all = await hb($, 'status all')
  let view = statusOf(all, 'view')
  expect(view.week.left).toBe(39)
  expect(view.week.stale).toBeUndefined()
  expect(view.five.ultra).toBe(true)
  expect(all).toMatch(/^limits reading: another session's, from a reply 2 min ago$/m)
  expect((await picture($)).alt).toContain('week 39% left')
  // it is never written from here: this session has no reply of its own
  expect(w.sets).not.toContain(READING_KEY)
  // 14 minutes on, no session confirmed it: grey, as before2 (nobody has a fresh reading)
  await w.clock.advance(14 * 60_000)
  all = await hb($, 'status all')
  view = statusOf(all, 'view')
  expect(view.week.stale).toBe(true)
  expect(all).toMatch(/^limits reading: none in this session; the kept one is from a reply 16 min ago, older than Stale after$/m)
  expect((await picture($)).alt).toContain('week ~39% left')
})

test('without the memory the same session drew the week grey (no reading kept: the memory\'s, greyed)', async ($, on) => {
  engine(on, { 'memory-v1': MEMORY }, [])
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const all = await hb($, 'status all')
  expect(statusOf(all, 'view').week).toMatchObject({ left: 39, stale: true })
  expect(all).toMatch(/^limits reading: none in this session$/m)
})

test('a session at work keeps its reading for the others (its reply\'s time), once a minute when it stays the same; an older one of its own never overwrites a newer kept one', async ($, on) => {
  const w = engine(on, { 'memory-v1': MEMORY }, [{ kind: 'seven_day', percentUsed: 62, resetsAt: WEEK_RESET }])
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  // no turn in this process yet: its reading is not known to be fresh, nothing is kept
  await hb($, 'status')
  expect(w.store.get(READING_KEY)).toBeUndefined()
  await $.turn.start({ text: 'go', turnId: 't1' })
  await hb($, 'status') // (the turn's own refresh runs detached: this one is awaited)
  expect(w.store.get(READING_KEY)).toMatchObject({ v: 1, at: NOW, limits: [{ kind: 'seven_day', percentUsed: 62, resetsAt: WEEK_RESET }] }) // (and `got`)
  const n = w.sets.filter((k) => k === READING_KEY).length
  await w.clock.advance(20_000)
  expect(w.sets.filter((k) => k === READING_KEY).length).toBe(n)
  await w.clock.advance(45_000)
  expect(w.sets.filter((k) => k === READING_KEY).length).toBe(n + 1)
  expect((w.store.get(READING_KEY) as { at: number }).at).toBeGreaterThanOrEqual(NOW + 60_000)
  // another session read 70% since: this one (62%) draws 70% and leaves it
  const newer = { v: 1, at: NOW + 66_000, limits: [{ kind: 'seven_day', percentUsed: 70, resetsAt: WEEK_RESET }] }
  w.store.set(READING_KEY, newer)
  const all = await hb($, 'status all')
  expect(statusOf(all, 'view').week).toMatchObject({ left: 30 })
  expect(statusOf(all, 'view').week.stale).toBeUndefined()
  expect(all).toMatch(/^limits reading: another session's, from a reply/m)
  await w.clock.advance(70_000)
  expect(w.store.get(READING_KEY)).toEqual(newer)
})
