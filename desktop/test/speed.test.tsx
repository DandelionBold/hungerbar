// claude plugin test desktop: the mod catching its own slowness. Each hook times its own part (hooks/speed.ts):
// the slowest per kind over the last hour, the hooks over 2 s, the failures the app reported to a .catch, and each start
// of the mod's code told as the session's start, a reload (its files changed) or a restart (the same files: a worker
// the app replaced). Measuring writes nothing; the speed atom is written at a start and then at most once a minute.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import {
  beatOf, clockAt, emptySpeed, HOUR_MS, kindsIn, LIMIT_MS, noteCaughtIn, noteMs, restartsToday, secs, seedFrom, SLOT_MS, SLOW_MS, slowestIn, slowIn, speedDetail, speedLine,
  startLong, startOf, startShort,
} from '../hooks/speed.ts'
import type { HbSpeed, HbStart, Speed } from '../hooks/speed.ts'

const NOW = Date.UTC(2026, 10, 16, 12, 0, 0)
const HOME = 'C:/u'
// a local afternoon, so a few hours back is the same day wherever the test runs
const T = new Date(2026, 11, 14, 15, 0, 0).getTime()
const MIN = 60_000

test('noteMs keeps the slowest of each kind per ten-minute slot, six slots, and every hook over 2 s', () => {
  const sp = emptySpeed()
  expect(noteMs(sp, 'tool.call', 120, T)).toBe(true)
  // the same slot: a faster one changes nothing worth keeping (only the count), a slower one does
  expect(noteMs(sp, 'tool.call', 80, T + 1_000)).toBe(false)
  expect(noteMs(sp, 'tool.call', 300, T + 2_000)).toBe(true)
  expect(sp.n['tool.call']).toBe(3)
  expect(sp.kinds['tool.call']).toEqual([[Math.floor(T / SLOT_MS), 300]])
  // a new slot each ten minutes, six kept
  for (let i = 1; i <= 7; i++) noteMs(sp, 'tool.call', 10 * i, T + i * SLOT_MS)
  expect(sp.kinds['tool.call']!.length).toBe(6)
  // slow: at 2 s and over, with when and what
  expect(noteMs(sp, 'ui.render band', SLOW_MS, T)).toBe(true)
  expect(sp.slow).toEqual([{ at: T, kind: 'ui.render band', ms: SLOW_MS }])
  // a figure that is no time is not kept
  expect(noteMs(sp, 'x', Number.NaN, T)).toBe(false)
  expect(noteMs(sp, 'x', -1, T)).toBe(false)
})

test('the last hour: the slowest kind first, older slots and slow hooks drop out', () => {
  const sp = emptySpeed()
  noteMs(sp, 'old', 4_000, T - 70 * MIN)
  noteMs(sp, 'ui.render band', 812, T - 5 * MIN)
  noteMs(sp, 'tool.call', 40, T - 1 * MIN)
  noteMs(sp, 'prompt.submit', 2_400, T - 30 * MIN)
  expect(kindsIn(sp, T).map((k) => [k.kind, k.ms])).toEqual([['prompt.submit', 2_400], ['ui.render band', 812], ['tool.call', 40]])
  expect(slowestIn(sp, T)).toEqual({ kind: 'prompt.submit', ms: 2_400, n: 1 })
  expect(slowIn(sp, T).map((s) => s.kind)).toEqual(['prompt.submit'])
  // an hour on, nothing is left
  expect(slowestIn(sp, T + 2 * HOUR_MS)).toBe(null)
  expect(slowIn(sp, T + 2 * HOUR_MS)).toEqual([])
})

test('a new worker takes the last one\'s figures of the last hour, merged with its own', () => {
  const old = emptySpeed()
  noteMs(old, 'ui.render band', 900, T - 20 * MIN)
  noteMs(old, 'ui.render band', 3_100, T - 2 * MIN)
  noteMs(old, 'gone', 50, T - 2 * HOUR_MS)
  noteCaughtIn(old, 'tool.call', { kind: 'throw', message: 'the hooks worker ended', budget: 1000 }, T - MIN)
  const beat = beatOf(old, T)
  // kept equal to the contract's beat (types/index.d.ts HbSpeed)
  const typed: NonNullable<HbSpeed['beat']> = beat
  expect(Object.keys(typed.kinds)).toEqual(['ui.render band'])
  expect(beat.slow.map((s) => s.ms)).toEqual([3_100])
  const mine: Speed = emptySpeed()
  noteMs(mine, 'ui.render band', 100, T)
  seedFrom(mine, beat, T)
  expect(slowestIn(mine, T)).toMatchObject({ kind: 'ui.render band', ms: 3_100 })
  expect(slowIn(mine, T).length).toBe(1)
  expect(mine.caught).toEqual([{ at: T - MIN, kind: 'tool.call', how: 'throw', why: 'the hooks worker ended' }])
  // taken twice, nothing doubles
  seedFrom(mine, beat, T)
  expect(slowIn(mine, T).length).toBe(1)
  expect(mine.caught.length).toBe(1)
})

test('a start is told from the last one: the session\'s start, a reload (the files changed), a restart (the same files), after a slow hook', () => {
  expect(startOf([], 111, T, null)).toEqual({ at: T, why: 'start', newest: 111 })
  const first: HbStart = { at: T - HOUR_MS, why: 'start', newest: 111 }
  expect(startOf([first], 222, T, null)).toEqual({ at: T, why: 'reload', newest: 222 })
  expect(startOf([first], 111, T, null)).toEqual({ at: T, why: 'restart', newest: 111 })
  // the worker before timed a hook over 2 s in its last 10 minutes: the slowest of them is named
  const beat: HbSpeed['beat'] = { at: T - MIN, kinds: {}, n: {}, caught: [], slow: [{ at: T - 3 * MIN, kind: 'tool.call', ms: 2_500 }, { at: T - 2 * MIN, kind: 'ui.render band', ms: 4_200 }, { at: T - 30 * MIN, kind: 'old', ms: 9_000 }] }
  expect(startOf([first], 111, T, beat)).toEqual({ at: T, why: 'restart', newest: 111, slow: { at: T - 2 * MIN, kind: 'ui.render band', ms: 4_200 } })
  // a file time that could not be read on either side: a restart, and the words say it could not be told
  const blind = startOf([first], null, T, null)
  expect(blind.why).toBe('restart')
  expect(startLong(blind)).toBe(`${clockAt(T)} a restart: could not tell whether the files changed`)
})

test('the words: one line for /hb status, the detail for /hb status all', () => {
  expect(secs(80)).toBe('0.08 s')
  expect(secs(812)).toBe('0.81 s')
  expect(secs(2_345)).toBe('2.3 s')
  expect(LIMIT_MS).toBe(5_000)
  const sp = emptySpeed()
  expect(speedLine(sp, [], T)).toBe('speed: slowest hook not timed yet (limit 5 s); 0 slow in the last hour; restarts today: none')
  noteMs(sp, 'ui.render band', 812, T - MIN)
  const starts: HbStart[] = [{ at: T - 3 * HOUR_MS, why: 'start', newest: 1 }, { at: T - HOUR_MS, why: 'reload', newest: 2 }]
  expect(speedLine(sp, starts, T)).toBe(`speed: slowest hook 0.81 s (limit 5 s); 0 slow in the last hour; restarts today: 1 (a reload at ${clockAt(T - HOUR_MS)})`)
  // a hook over 2 s, and a restart after it
  noteMs(sp, 'tool.call', 2_400, T - 10 * MIN)
  const restart: HbStart = { at: T - 5 * MIN, why: 'restart', newest: 2, slow: { at: T - 10 * MIN, kind: 'tool.call', ms: 2_400 } }
  expect(speedLine(sp, [...starts, restart], T)).toBe(`speed: slowest hook 2.4 s (limit 5 s); 1 slow in the last hour; restarts today: 2 (a reload at ${clockAt(T - HOUR_MS)}; a restart after a slow hook at ${clockAt(T - 5 * MIN)})`)
  // yesterday's restarts are not today's; more than three: the last three are named
  const many: HbStart[] = [{ at: T - 24 * HOUR_MS, why: 'restart', newest: 1 }, ...[4, 3, 2, 1].map((h): HbStart => ({ at: T - h * HOUR_MS, why: 'reload', newest: h }))]
  expect(restartsToday(many, T).length).toBe(4)
  expect(speedLine(emptySpeed(), many, T)).toMatch(/restarts today: 4 \(the last 3: a reload at \d\d:\d\d; a reload at \d\d:\d\d; a reload at \d\d:\d\d\)$/)
  // a restart with no slow hook before it, but the app's report to a .catch near it
  const plain: HbStart = { at: T, why: 'restart', newest: 2 }
  expect(startShort(plain)).toBe(`a restart at ${clockAt(T)}`)
  expect(startLong(plain)).toBe(`${clockAt(T)} a restart: no file changed, so the app started the mod again`)
  const told = emptySpeed()
  noteCaughtIn(told, 'tool.call', { kind: 'timeout', budget: 1000 }, T + 20_000)
  expect(startShort(plain, told.caught)).toBe(`a restart after a slow hook at ${clockAt(T)}`)
  expect(startLong(plain, told.caught)).toBe(`${clockAt(T)} a restart: the app ended tool.call (it ran out of time)`)
  // the worker ended under a hook (the app's 'throw'): a failed hook, in the app's words
  const ended = emptySpeed()
  noteCaughtIn(ended, 'tool.call', { kind: 'throw', message: 'the hooks worker was replaced during tool.call', budget: 1000 }, T - 5_000)
  expect(startShort(plain, ended.caught)).toBe(`a restart after a failed hook at ${clockAt(T)}`)
  expect(startLong(plain, ended.caught)).toBe(`${clockAt(T)} a restart: the app ended tool.call (the hooks worker was replaced during tool.call)`)
  const detail = speedDetail(sp, [...starts, restart], T)
  expect(detail).toContain('speed, ui.render band: 0.81 s (timed 1 time by this worker)')
  expect(detail).toContain(`speed, slow in the last hour: tool.call 2.4 s at ${clockAt(T - 10 * MIN)}`)
  expect(detail).toContain('speed, hooks the app stopped today: none')
  expect(detail.at(-1)).toBe(`speed, starts of the mod in this session: ${clockAt(T - 3 * HOUR_MS)} the start of this session's mod; ${clockAt(T - HOUR_MS)} a reload: the mod's files changed; ${clockAt(T - 5 * MIN)} a restart: after a slow hook: tool.call took 2.4 s at ${clockAt(T - 10 * MIN)}`)
})

// ---------- through the engine ----------
type World = { mtime: number | null; beforeStart?: HbSpeed; speedWrites: number; slowBeneathMs: number }

function engine(on: On, w: World) {
  const clock = mock.clock(on, { now: NOW })
  mock.store(on, {})
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
  on('session.id', () => ({ value: 'speed-test-session' }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.325' } }))
  on('settings.read', () => ({ value: {} }))
  on('agent.list', () => ({ value: [] as never }))
  on('fs.read', () => { throw new Error('ENOENT') })
  on('fs.exists', () => ({ value: false }))
  on('fs.stat', () => { throw new Error('ENOENT') })
  // the mod's own code folders: one file, its time as the test says (none: the folder cannot be read)
  on('fs.list', (_, e) => {
    const p = String((e as { path?: unknown }).path ?? '')
    if (!/[\\/]hooks([\\/]|$)/.test(p) || w.mtime === null) throw new Error('ENOENT')
    return { value: [{ name: 'register.tsx', kind: 'file', size: 1, mtimeMs: w.mtime, isLink: false }] } as never
  })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.register', () => ({ value: { command: 'hb' } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  // core's tool: as slow as the test says, in real time (beneath the mod's hook: not the hook's own time)
  on('tool.call', async () => {
    if (w.slowBeneathMs > 0) await new Promise((r) => setTimeout(r, w.slowBeneathMs))
    return { result: {}, text: 'ok' } as never
  })
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  // the speed record as the app holds it for the session: what a worker before kept (its first read only), and every
  // write the mod makes
  let given = false
  on('state.get', async (_, e, next) => {
    const r = await next(e)
    if (given || e.key !== 'speed' || !w.beforeStart) return r
    given = true
    return { value: { ...(r.value as object), value: { shape: 'speed-1', value: w.beforeStart } } } as never
  })
  on('state.set', { plugin: 'hungerbar', key: 'speed' }, async (_, e, next) => {
    w.speedWrites++
    return next(e)
  })
  return clock
}

const hb = async ($: Engine, args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''
const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const
async function start($: Engine, on: On, w: World) {
  const clock = engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await clock.settle()
  return clock
}
const line = (out: string, re: RegExp) => out.split('\n').find((l) => re.test(l)) ?? ''

test('through the engine: /hb status says the speed in one line; /hb status all lists each kind timed and this session\'s start', async ($, on) => {
  const w: World = { mtime: 111, speedWrites: 0, slowBeneathMs: 0 }
  await start($, on, w)
  const ui = await $.ui.mount(BAND)
  await ui.unmount()
  const s = await hb($, 'status')
  expect(s).toMatch(/^speed: slowest hook \d+\.\d+ s \(limit 5 s\); \d+ slow in the last hour; restarts today: none$/m)
  // still no braces in the short status
  expect(s).not.toMatch(/[{}]/)
  const all = await hb($, 'status all')
  expect(all).toMatch(/^speed, ui\.render band: \d+\.\d+ s \(timed \d+ times?/m)
  expect(all).toMatch(/^speed, drawing the band: \d+\.\d+ s/m)
  expect(all).toMatch(/^speed, reading the HUD \(a refresh\): \d+\.\d+ s/m)
  expect(all).toMatch(/^speed, command\.run \/hb: /m)
  expect(all).toMatch(/^speed, starts of the mod in this session: \d\d:\d\d the start of this session's mod$/m)
  expect(all).toMatch(/^speed, hooks the app stopped today: none$/m)
})

test('through the engine: a hook\'s time leaves out the chain beneath it (a slow tool is not a slow hook)', async ($, on) => {
  const w: World = { mtime: 111, speedWrites: 0, slowBeneathMs: 1_500 }
  await start($, on, w)
  await $.tool.call({ tool: 'Read', file_path: 'C:/work/a.ts' } as never)
  const got = /^speed, tool\.call: (\d+\.\d+) s/m.exec(await hb($, 'status all'))
  expect(got).not.toBe(null)
  expect(Number(got![1]) * 1000).toBeLessThan(1_500)
})

test('through the engine: measuring writes nothing; the record is written at the start, then at most once a minute', async ($, on) => {
  const w: World = { mtime: 111, speedWrites: 0, slowBeneathMs: 0 }
  const clock = await start($, on, w)
  expect(w.speedWrites).toBe(1)
  // drawings and commands are timed in memory only
  for (let i = 0; i < 3; i++) {
    const ui = await $.ui.mount(BAND)
    await ui.unmount()
  }
  await hb($, 'status')
  expect(w.speedWrites).toBe(1)
  // the 15 s timer: under a minute since the start, nothing
  await clock.advance(15_000)
  expect(w.speedWrites).toBe(1)
  // a minute on: the changed figures, once
  await clock.advance(45_000)
  expect(w.speedWrites).toBe(2)
  await clock.advance(45_000)
  expect(w.speedWrites).toBe(2)
})

test('through the engine: a start with the same files after a slow hook is a restart after a slow hook; with changed files, a reload', async ($, on) => {
  const before: HbSpeed = {
    v: 1,
    starts: [{ at: NOW - HOUR_MS, why: 'start', newest: 111 }],
    beat: { at: NOW - 30_000, kinds: { 'ui.render band': [[Math.floor((NOW - MIN) / SLOT_MS), 3_200]] }, n: { 'ui.render band': 40 }, slow: [{ at: NOW - MIN, kind: 'ui.render band', ms: 3_200 }], caught: [] },
  }
  const w: World = { mtime: 111, beforeStart: before, speedWrites: 0, slowBeneathMs: 0 }
  await start($, on, w)
  const s = line(await hb($, 'status'), /^speed: /)
  // the worker before's slow hook is carried over (this one's own hooks may be slow too on a busy PC)
  expect(s).toMatch(new RegExp(`^speed: slowest hook \\d+\\.\\d s \\(limit 5 s\\); [1-9]\\d* slow in the last hour; restarts today: 1 \\(a restart after a slow hook at ${clockAt(NOW)}\\)$`))
  expect(Number(/slowest hook (\d+\.\d+) s/.exec(s)![1])).toBeGreaterThanOrEqual(3.2)
  const all = await hb($, 'status all')
  expect(all).toMatch(new RegExp(`^speed, starts of the mod in this session: ${clockAt(NOW)} a restart: after a slow hook: ui\\.render band took 3\\.2 s at ${clockAt(NOW - MIN)}$`, 'm'))
})

test('through the engine: changed files since the last start make it a reload', async ($, on) => {
  const before: HbSpeed = { v: 1, starts: [{ at: NOW - HOUR_MS, why: 'start', newest: 111 }], beat: null }
  const w: World = { mtime: 222, beforeStart: before, speedWrites: 0, slowBeneathMs: 0 }
  await start($, on, w)
  expect(line(await hb($, 'status'), /^speed: /)).toMatch(new RegExp(`restarts today: 1 \\(a reload at ${clockAt(NOW)}\\)$`))
})
