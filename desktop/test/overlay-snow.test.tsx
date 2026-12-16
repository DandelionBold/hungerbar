// claude plugin test desktop: snow in the menu over the window (hooks/overlay-snow.ts): on which days, whether it moves, and
// what the program is told. The program (tools/overlay/Snow.cs) is played by this test, as in overlay.test.tsx.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { defaultsFrom } from '../hooks/options.ts'
import { OVERLAY_SOURCES } from '../hooks/overlay-run.ts'
import { SNOW_PICTURES, snowLine, snowLines } from '../hooks/overlay-snow.ts'

const NOW = Date.UTC(2026, 11, 26, 12, 0, 0), JUNE = Date.UTC(2026, 5, 10, 12, 0, 0)
const HOME = 'C:/u'
const DIR = `${HOME}/AppData/Local/hungerbar/overlay/`

type Line = Record<string, unknown> & { t: string }
/** The played program: `mode` says how this PC and the program behave. */
type Mode = { platform?: string; reader?: true; waiting?: true; noCompiler?: true; refuses?: true; blocked?: true; fails?: string; silent?: true }
type World = {
  store: Map<string, unknown>; files: Map<string, string>; opened: string[]; runs: (readonly string[])[]; started: (readonly string[])[]; ended: number
  got: Line[]; notices: string[]; clock: ReturnType<typeof mock.clock>; mode: Mode
  say: (m: object) => void; exit: () => void
}
function engine(on: On, mode: Mode = {}, seed: Record<string, unknown> = {}, now = NOW): World {
  const pieces: object[] = []
  let wake: (() => void) | null = null
  const put = (p: object) => { pieces.push(p); wake?.() }
  const w: World = {
    store: new Map(Object.entries(seed)), files: new Map(), opened: [], runs: [], started: [], ended: 0, got: [], notices: [], clock: mock.clock(on, { now }), mode,
    say: (m) => put({ stream: 'stdout', text: `${JSON.stringify(m)}\n` }), exit: () => put({ exit: { code: 0, signal: null } }),
  }
  on('store.get', (_, e) => ({ value: w.store.get(e.key) }))
  on('store.set', (_, e) => { w.store.set(e.key, JSON.parse(JSON.stringify(e.value))); return { value: undefined } })
  on('store.delete', (_, e) => { w.store.delete(e.key); return { value: undefined } })
  on('store.keys', () => ({ value: [...w.store.keys()] }))
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local`, SystemRoot: 'C:\\Windows' })
  on('state.set', async (_, e, next) => {
    const s = e as unknown as { key?: string; value?: { value?: { toasts?: { title: string }[] } } }
    if (s.key === 'events') for (const t of s.value?.value?.toasts ?? []) w.notices.push(t.title)
    return next(e)
  })
  on('session.info', () => ({ value: { transcriptPath: '', platform: mode.platform ?? 'windows', isHosted: false, isWorkspaceRemote: false, isScreenReader: mode.reader === true, state: mode.waiting ? { status: 'waiting', waitingFor: 'permission prompt' } : { status: 'idle' } } as never }))
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 3 }))
  on('session.id', () => ({ value: 'over-1' }))
  on('classic.UserPromptSubmit', () => ({}) as never)
  on('classic.SessionStart', () => ({}) as never)
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.358' } as never }))
  on('settings.read', () => ({ value: {} as never }))
  on('agent.list', () => ({ value: [] as never }))
  const path = (p: unknown) => String(p).split('\\').join('/')
  on('fs.read', (_, e) => {
    if (/\/tools\/overlay\/[A-Za-z.]+$/.test(path(e.path))) return { value: `source of ${path(e.path).split('/').pop()}` } as never
    throw new Error('ENOENT')
  })
  on('fs.exists', (_, e) => ({ value: /csc\.exe$/.test(path(e.path)) ? !mode.noCompiler : w.files.has(path(e.path)) }))
  on('fs.write', (_, e) => { w.files.set(path(e.path), 'x'); return { value: undefined } as never })
  on('fs.rename', (_, e) => {
    const { from, to } = e as unknown as { from: string; to: string }
    w.files.delete(path(from))
    w.files.set(path(to), 'exe')
    return { value: undefined }
  })
  on('fs.stat', () => { throw new Error('ENOENT') })
  on('fs.list', () => { throw new Error('ENOENT') })
  on('process.run', (_, e) => {
    const argv = (e as unknown as { argv: readonly string[] }).argv
    if (!/csc\.exe$/.test(argv[0] ?? '')) return { value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } as never }
    w.runs.push(argv)
    return { value: { exitCode: mode.refuses ? 1 : 0, stdout: mode.refuses ? 'error CS0016: access denied' : '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } as never }
  })
  on('process.open', (_, e) => {
    if (mode.blocked) throw new Error('blocked by the administrator')
    w.started.push(e.argv)
    pieces.length = 0 // (what an ended one had left to say is not this one's)
    return { value: { pid: 4242 } } as never
  })
  on('process.send', (_, e) => {
    for (const l of e.text.split('\n').filter(Boolean)) {
      const m = JSON.parse(l) as Line
      w.got.push(m)
      if (m.t === 'open' && !mode.silent) w.say(mode.fails ? { t: 'fail', why: mode.fails } : { t: 'shown', ms: 20, sinceStart: 200 })
      if (m.t === 'close') w.say({ t: 'closed', why: 'mod' })
    }
    return { value: undefined }
  })
  on('process.read', async () => {
    while (!pieces.length) await new Promise<void>((r) => { wake = r })
    return { value: pieces.shift() } as never
  })
  on('process.close', () => { w.ended++; w.exit(); return { value: undefined } })
  on('command.register', () => ({ value: { command: 'hb' } as never }))
  on('command.list', () => ({ value: [] as never }))
  on('tool.list', () => ({ value: [] }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.open', (_, e) => { w.opened.push(e.id); return { value: { isPlaced: true } } })
  on('ui.panes', () => ({ value: [] as never }))
  on('ui.close', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  on('session.end', () => ({}) as never)
  on('session.state', (_, e) => ({ status: e.status }))
  on('classic.PermissionRequest', () => ({}) as never)
  on('tool.call', () => ({ result: 'ok' }) as never)
  on('command.run', () => ({}))
  return w
}
async function hb($: Engine, args: string): Promise<string> {
  const r = await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as unknown as Parameters<Engine['command']['run']>[0])
  return r.text ?? ''
}
async function started($: Engine, on: On, mode: Mode = {}, seed: Record<string, unknown> = {}, now = NOW): Promise<World> {
  const w = engine(on, mode, seed, now)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  await w.clock.settle()
  return w
}
const snows = (w: World) => w.got.filter((m) => m.t === 'snow')
/** Every picture the program was sent. */
const sprites = (w: World) => w.got.flatMap((m) => Object.keys((m.sprites ?? {}) as object))

test('snow, pure: from Christmas Eve until 8 January is over, with Special days on, or while a special day is shown', () => {
  const o = defaultsFrom({}), at = (...d: [number, number, number, number]) => snowLine(o, new Date(...d).getTime(), false).on
  expect([at(2026, 11, 23, 23), at(2026, 11, 24, 0), at(2026, 11, 31, 12), at(2027, 0, 1, 12), at(2027, 0, 8, 23), at(2027, 0, 9, 0), at(2027, 5, 1, 0)]).toEqual([false, true, true, true, true, false, false])
  expect(snowLine({ ...o, worldSeasons: false }, NOW, false).on).toBe(false)
  expect([snowLine(o, JUNE, true).on, snowLine({ ...o, worldSeasons: false }, NOW, true).on]).toEqual([true, true])
})

test('snow, pure: Still keeps it lying, Gentle is slow, and only Move anyway goes over the animations being off in Windows', () => {
  const o = defaultsFrom({}), of = (p: object) => { const { live, slow, anyway } = snowLine({ ...o, ...p }, NOW, false); return [live, slow, anyway] }
  expect([of({ motion: 'lively', reducedMotion: 'still' }), of({ motion: 'gentle', reducedMotion: 'still' }), of({ motion: 'still', reducedMotion: 'still' }), of({ motion: 'lively', reducedMotion: 'move' })]).toEqual([[true, false, false], [true, true, false], [false, false, false], [true, false, true]])
})

test('snow, pure: its pictures go before it, once, and none on a day without snow', () => {
  const had = new Set<string>(), o = defaultsFrom({}), on = snowLine(o, NOW, false), off = snowLine(o, JUNE, false)
  expect(snowLines(off, had)).toEqual([off])
  const first = snowLines(on, had) as { t: string; sprites?: object }[]
  expect(first.map((l) => l.t)).toEqual(['more', 'snow'])
  // (without his game's pictures: those we have a drawing of our own for)
  for (const k of Object.keys(first[0]!.sprites!)) expect([k, (SNOW_PICTURES as readonly string[]).includes(k)]).toEqual([k, true])
  expect(snowLines(on, had).filter((l) => Object.keys(((l as { sprites?: object }).sprites ?? {})).length)).toEqual([])
})

test('the program is built with its snow, and its source comes with the mod', () => {
  expect(OVERLAY_SOURCES as readonly string[]).toContain('Snow.cs')
})

test('on the holidays the menu is told that it snows, before it opens, and again only when that changes', async ($, on) => {
  const w = await started($, on)
  await hb($, 'options')
  expect(snows(w)).toEqual([{ t: 'snow', on: true, live: true, anyway: false, slow: false }])
  expect(w.got.findIndex((m) => m.t === 'snow') < w.got.findIndex((m) => m.t === 'open')).toBe(true)
  w.say({ t: 'set', id: 'motion', i: 2 })
  await w.clock.settle()
  w.say({ t: 'set', id: 'showXp', i: 1 })
  await w.clock.settle()
  expect(snows(w).length).toBe(2)
  expect(snows(w)[1]!.live && !snows(w)[1]!.slow).toBe(false)
  // Special days off: it stops
  w.say({ t: 'set', id: 'worldSeasons', i: 1 })
  await w.clock.settle()
  expect(snows(w).at(-1)!.on).toBe(false)
})

test('on any other day nothing is said of snow, nor are its pictures sent', async ($, on) => {
  const w = await started($, on, {}, {}, JUNE)
  await hb($, 'options')
  expect(w.got.some((m) => m.t === 'open')).toBe(true)
  expect(snows(w)).toEqual([])
  expect(sprites(w).filter((k) => k === 'ent.snowArm' || k === 'ent.poof' || k === 'ent.snowBase')).toEqual([])
})
