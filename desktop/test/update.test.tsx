// claude plugin test desktop: the small button beside "The Code" (hooks/update.ts): what an answer of GitHub means, which copy
// can be updated, and that nothing happens without a press. No test here reaches the web or runs a real command: GitHub, the
// claude program and the menu's program (as in overlay.test.tsx) are played.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { VERSION } from '../hooks/deps.ts'
import { GAME_MENU } from '../hooks/overlay-game.ts'
import type { OverlaySection } from '../hooks/overlay-pages.ts'
import { forgetAnswer, isInstalled, isNewer, placeOf, pressUpdate, readAnswer, RELEASES, resetUpdate, UPDATE_COMMANDS, UPDATE_FILE, updateRow, updateState, versionOf } from '../hooks/update.ts'
import type { UpdateHost, UpdateState } from '../hooks/update.ts'

const NOW = Date.UTC(2026, 11, 26, 12, 0, 0)
const HOME = 'C:/u'
const DIR = `${HOME}/AppData/Local/hungerbar/overlay/`

type Line = Record<string, unknown> & { t: string }
/** The played program: `mode` says how this PC and the program behave. */
type Mode = { platform?: string; reader?: true; waiting?: true; noCompiler?: true; refuses?: true; blocked?: true; fails?: string; silent?: true }
type World = {
  store: Map<string, unknown>; files: Map<string, string>; opened: string[]; runs: (readonly string[])[]; started: (readonly string[])[]; ended: number
  got: Line[]; notices: string[]; clock: ReturnType<typeof mock.clock>; mode: Mode
  say: (m: object) => void; exit: () => void
  /** What was asked of the web, and the answer to it. */
  asked: { url: string; init: unknown }[]; github: () => { status: number; text: string } | Promise<{ status: number; text: string }>
}
function engine(on: On, mode: Mode = {}, seed: Record<string, unknown> = {}): World {
  const pieces: object[] = []
  let wake: (() => void) | null = null
  const put = (p: object) => { pieces.push(p); wake?.() }
  const w: World = {
    store: new Map(Object.entries(seed)), files: new Map(), opened: [], runs: [], started: [], ended: 0, got: [], notices: [], clock: mock.clock(on, { now: NOW }), mode,
    say: (m) => put({ stream: 'stdout', text: `${JSON.stringify(m)}\n` }), exit: () => put({ exit: { code: 0, signal: null } }),
    asked: [], github: () => ({ status: 404, text: '404: Not Found' }),
  }
  on('http.fetch', async (_, e) => {
    w.asked.push({ url: e.url, init: e.init })
    const { status, text } = await w.github()
    return { value: { status, ok: status === 200, headers: {}, text } } as never
  })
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
    if (/claude/.test(argv[0] ?? '')) w.runs.push(argv)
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
async function started($: Engine, on: On, mode: Mode = {}, seed: Record<string, unknown> = {}): Promise<World> {
  const w = engine(on, mode, seed)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  await w.clock.settle()
  return w
}
// ---------- pure ----------
test('versions, pure: three numbers and nothing else, compared as numbers', () => {
  for (const v of ['1.9.2', '0.0.0', '10.20.300']) expect(versionOf(v)).toBe(v)
  for (const v of ['1.9', '1.9.2.1', 'v1.9.2', '1.9.2-beta', ' 1.9.2', '1.9.2\n', '1.9.12345', '1.9.x', '', null, undefined, 192, {}, ['1.9.2'], '<b>1.9.2</b>', '1.9.2 && del *']) expect([v, versionOf(v)]).toEqual([v, null])
  const newer = (a: string, b: string) => [isNewer(a, b), isNewer(b, a)]
  expect([newer('1.9.2', '1.9.1'), newer('1.10.0', '1.9.9'), newer('2.0.0', '1.99.99'), newer('1.9.10', '1.9.9'), newer('1.9.1', '1.9.1')]).toEqual([[true, false], [true, false], [true, false], [true, false], [false, false]])
})

test('an answer of GitHub, pure: a newer version, none newer, or no answer that can be used', () => {
  const file = (version: unknown) => JSON.stringify({ name: 'hungerbar', version, description: 'x' })
  const of = (status: number, text: string) => readAnswer(status, text, '1.9.1')
  expect(of(200, file('1.9.2'))).toEqual({ newer: '1.9.2' })
  for (const v of ['1.9.1', '1.9.0', '1.2.1', '0.9.9']) expect([v, of(200, file(v))]).toEqual([v, { newer: null }])
  // not public yet: nothing newer is
  expect(of(404, '404: Not Found')).toEqual({ newer: null })
  // (null: it did not answer, or not with that file)
  for (const [status, text] of [[500, file('1.9.2')], [403, file('1.9.2')], [429, ''], [301, file('1.9.2')], [200, ''], [200, 'not the file'], [200, '<html>1.9.2</html>'], [200, 'null'], [200, '[]'], [200, '"1.9.2"'], [200, '{"version":'], [200, '{}'],
    [200, file('1.9.2; rm')], [200, file('9'.repeat(5000) + '.0.0')], [200, file({ toString: '1.9.2' })], [200, `{"version":"1.9.2","x":"${'a'.repeat(300_000)}"}`]] as [number, string][]) expect([status, text.slice(0, 30), of(status, text)]).toEqual([status, text.slice(0, 30), null])
})

test('which copy it is, pure: one installed from the marketplace, or one that runs from a folder', () => {
  for (const p of ['C:\\Users\\u\\.claude\\plugins\\cache\\hungerbar\\hungerbar\\1.9.1', '/home/u/.claude/plugins/cache/hungerbar/hungerbar/1.9.1/']) expect([p, isInstalled(p)]).toEqual([p, true])
  for (const p of ['D:/work/hungerbar/desktop', 'C:/u/.claude/plugins/cache/other/hungerbar/1.9.1', 'C:/u/.claude/plugins/cache/hungerbar/hungerbar', 'C:/u/.claude/plugins/marketplaces/hungerbar/desktop', '']) expect([p, isInstalled(p)]).toEqual([p, false])
  expect(placeOf('C:\\u\\cache\\hungerbar\\hungerbar\\1.9.1\\', '1.9.2')).toBe('C:/u/cache/hungerbar/hungerbar/1.9.2')
})

const STATES: UpdateState[] = [{ k: 'check' }, { k: 'asking' }, { k: 'silent' }, ...(['newest', 'out', 'getting', 'ready', 'folder', 'failed'] as const).map((k) => ({ k, version: '1.9.2' }))]
test('its row, pure: a short sentence and a button for every state; a page of the web only where a press opens one', () => {
  for (const s of STATES) {
    const r = updateRow(s)
    expect([s.k, r.k, r.id, r.mark, !!r.button, r.say!.length <= 75]).toEqual([s.k, 'act', 'update', s.k, true, true])
    expect([s.k, r.url, r.wait]).toEqual([s.k, s.k === 'folder' || s.k === 'failed' ? RELEASES : undefined, s.k === 'asking' || s.k === 'getting' || s.k === 'ready' ? true : undefined])
    for (const word of ['update', 'version', 'new', 'github']) expect([s.k, word, r.also!.split(' ').includes(word)]).toEqual([s.k, word, true])
  }
  expect(STATES.map((s) => updateRow(s).say)).toEqual([
    'Look for a newer Hungerbar on GitHub', 'Asking GitHub...', 'GitHub did not answer. Press to try again', 'You have the newest one: 1.9.2', '1.9.2 is out. Press to get it', 'Getting 1.9.2...',
    '1.9.2 is ready. Start a new session to use it', '1.9.2 is out. This copy runs from a folder: get it on GitHub', '1.9.2 could not be put in. Press to get it on GitHub',
  ])
  expect([updateRow({ k: 'asking' }, { motion: 'still', reducedMotion: 'still' }).still, updateRow({ k: 'asking' }, { motion: 'lively', reducedMotion: 'move' }).still, updateRow({ k: 'asking' }, { motion: 'lively', reducedMotion: 'move' }).anyway]).toEqual([true, undefined, true])
  // the game's menu has it beside The Code
  const items = GAME_MENU.find((p) => p.id === 'credits')!.items
  expect(items.filter((i) => 'beside' in i)).toEqual([{ id: 'link.repo', label: 'The Code', beside: 'update' }])
})

// ---------- the two presses ----------
const CACHE = 'C:/u/.claude/plugins/cache/hungerbar/hungerbar'
/** GitHub and this PC, played. `web`: what GitHub answers. `there`: the files there are. `run`: what a command says.
 *  `mine`: the program this session runs in, as Windows says it. */
function pc(p: { root?: string; web?: () => unknown; there?: string[]; run?: (argv: readonly string[]) => number; mine?: string; home?: string }) {
  const w = { asked: [] as unknown[][], runs: [] as (readonly string[])[], cwd: [] as unknown[], said: [] as string[], found: [] as string[] }
  const $ = {
    http: { fetch: async (...a: unknown[]) => { w.asked.push(a); return (p.web ?? (() => ({ status: 200, ok: true, text: '{"version":"1.9.2"}' })))() } },
    env: { get: async (name: string) => (p.home ? (name === 'HOME' ? p.home : undefined) : name === 'USERPROFILE' ? 'C:\\u' : undefined) },
    fs: { exists: async (path: string) => (p.there ?? ['C:/u/.local/bin/claude.exe', `${CACHE}/1.9.2/.claude-plugin/plugin.json`]).includes(path) },
    process: { hookEnv: async () => ({ CLAUDE_PID: '4242' }), run: async (argv: readonly string[], init: { cwd?: string }) => { if (/powershell|readlink|\/ps$/.test(argv[0]!)) { w.found.push(argv.at(-1)!); return { exitCode: p.mine ? 0 : 1, stdout: `${p.mine ?? ''}\r\n` } } w.runs.push(argv); w.cwd.push(init.cwd); return { exitCode: p.run ? p.run(argv) : 0, stdout: '' } } },
    plugin: { root: p.root ?? `${CACHE}/1.9.1` },
  } as unknown as UpdateHost
  resetUpdate()
  return { ...w, press: () => pressUpdate($, '1.9.1', () => { w.said.push(updateState().k) }) }
}
const now = () => { const s = updateState(); return 'version' in s ? `${s.k} ${s.version}` : s.k }

test('an installed copy: the first press asks for one file, the second runs the two commands, one after the other', async () => {
  const w = pc({})
  expect([w.asked, w.runs, now()]).toEqual([[], [], 'check'])
  await w.press()
  expect(w.asked).toEqual([[UPDATE_FILE, { timeoutMs: 10_000 }]])
  expect([w.runs, now()]).toEqual([[], 'out 1.9.2'])
  await w.press()
  expect([w.runs, w.found]).toEqual([UPDATE_COMMANDS.map((a) => ['C:/u/.local/bin/claude.exe', ...a]), []])
  expect(w.runs.map((r) => r.slice(1).join(' '))).toEqual(['plugin marketplace update hungerbar', 'plugin update hungerbar@hungerbar'])
  expect([w.said, now(), w.asked.length, w.cwd]).toEqual([['asking', 'out', 'getting', 'ready'], 'ready 1.9.2', 1, ['C:/u', 'C:/u']])
  // it is in: another press does nothing more
  await w.press()
  expect([w.runs.length, w.asked.length, now()]).toEqual([2, 1, 'ready 1.9.2'])
})

test('a copy that runs from a folder: it is told of the newer one, and no command is ever run', async () => {
  const w = pc({ root: 'D:/work/hungerbar/desktop' })
  await w.press()
  await w.press()
  expect([w.runs, w.asked.length, now()]).toEqual([[], 1, 'folder 1.9.2'])
})

test('no newer one, or no answer: said so, and the next press asks again', async () => {
  let web: () => unknown = () => ({ status: 404, ok: false, text: '404: Not Found' })
  const w = pc({ web: () => web() }), seen: string[] = []
  const answers: (() => unknown)[] = [web, () => { throw new Error('no network') }, () => ({ status: 500, ok: false, text: 'x' }), () => ({ status: 200, ok: true, text: 'junk <script>' }), () => ({ status: 200, ok: true, text: '{"version":"1.2.1"}' }), () => undefined, () => ({ status: 200, ok: true, text: '{"version":"1.10.0"}' })]
  for (const a of answers) { web = a; await w.press(); seen.push(now()) }
  expect(seen).toEqual(['newest 1.9.1', 'silent', 'silent', 'silent', 'newest 1.9.1', 'silent', 'out 1.10.0'])
  expect([w.asked.length, w.runs]).toEqual([7, []])
  // "the newest" is not said again later without asking; a newer one found stays found
  forgetAnswer()
  expect(now()).toBe('out 1.10.0')
  web = answers[0]!
  resetUpdate()
  await w.press()
  forgetAnswer()
  expect(now()).toBe('check')
})

test('a press while it asks, or while it gets it, does nothing', async () => {
  const free: (() => void)[] = [], hold = () => new Promise<void>((r) => { free.push(r) })
  const w = pc({ web: async () => { await hold(); return { status: 200, ok: true, text: '{"version":"1.9.2"}' } } })
  const first = w.press()
  await w.press()
  await w.press()
  expect([w.asked.length, now()]).toEqual([1, 'asking'])
  free.shift()!()
  await first
  const second = w.press(), third = w.press()
  expect(now()).toBe('getting 1.9.2')
  await Promise.all([second, third])
  expect([w.runs.length, w.asked.length, now()]).toEqual([2, 1, 'ready 1.9.2'])
})

test('it did not go in: the button says so and leads to the releases; nothing more is tried by itself', async () => {
  const got = async (p: Parameters<typeof pc>[0]) => { const w = pc(p); await w.press(); await w.press(); const at = now(); await w.press(); return [at, now(), w.runs.map((r) => r[0]), updateRow(updateState()).url] }
  const exe = 'C:/u/.local/bin/claude.exe', new_ = `${CACHE}/1.9.2/.claude-plugin/plugin.json`, no = 'failed 1.9.2'
  // the first command says no: the second is not run
  expect(await got({ run: () => 1 })).toEqual([no, no, [exe], RELEASES])
  expect(await got({ run: (a) => (a.includes('marketplace') ? 0 : 1) })).toEqual([no, no, [exe, exe], RELEASES])
  // no claude program: Windows is asked by its name, and does not know it
  expect(await got({ there: [], run: () => { throw new Error('ENOENT') } })).toEqual([no, no, ['claude'], RELEASES])
  // both say yes, but the new version is not there
  expect(await got({ there: [exe] })).toEqual([no, no, [exe, exe], RELEASES])
  // none in the person's folder: the one this session runs in, where Windows says it is, and only if it is claude
  const own = 'C:/app/claude-code/2.1.358/claude.exe'
  expect(await got({ mine: own.replaceAll('/', '\\'), there: [new_] })).toEqual(['ready 1.9.2', 'ready 1.9.2', [own, own], undefined])
  for (const mine of ['C:\\node\\node.exe', 'claude.exe', 'C:\\a\\x.exe\r\nC:\\b\\claude.exe', '']) expect([mine, (await got({ mine, there: [new_] }))[2]]).toEqual([mine, ['claude', 'claude']])
})

test('Linux and a Mac: the person\'s own claude first, else the one this session runs in, as the system says it', async () => {
  const got = async (p: Parameters<typeof pc>[0]) => { const w = pc({ home: '/home/u', ...p }); await w.press(); await w.press(); return [now(), w.runs.map((r) => r[0]), w.cwd[0]] }
  const new_ = `${CACHE}/1.9.2/.claude-plugin/plugin.json`, own = '/opt/claude/claude'
  expect(await got({ there: ['/home/u/.local/bin/claude', new_] })).toEqual(['ready 1.9.2', ['/home/u/.local/bin/claude', '/home/u/.local/bin/claude'], '/home/u'])
  expect(await got({ mine: own, there: [new_] })).toEqual(['ready 1.9.2', [own, own], '/home/u'])
  expect(await got({ mine: '/usr/bin/node', there: [new_] })).toEqual(['ready 1.9.2', ['claude', 'claude'], '/home/u'])
})

// ---------- in the menu ----------
const states = (w: World) => w.got.filter((m) => m.t === 'section' && m.id === 'credits').map((m) => (m as unknown as OverlaySection).rows.find((r) => r.id === 'update')!)
test('in the menu: nothing is asked by opening it, by time or by closing it; a press asks once, and the row says how it stands', async ($, on) => {
  const w = await started($, on)
  await hb($, 'credits')
  await w.clock.advance(4 * 60_000)
  w.say({ t: 'closed', why: 'esc' })
  await w.clock.settle()
  await hb($, '')
  expect([w.asked, w.runs.filter((r) => /claude/.test(r[0]!)), [...new Set(states(w).map((r) => r.mark))]]).toEqual([[], [], ['check']])
  let answer: (a: { status: number; text: string }) => void = () => undefined
  w.github = () => new Promise((r) => { answer = r })
  w.say({ t: 'act', id: 'update' })
  await w.clock.settle()
  expect([w.asked.map((a) => a.url), states(w).at(-1)!.say]).toEqual([[UPDATE_FILE], 'Asking GitHub...'])
  // the menu goes on while it waits, and a second press asks nothing
  w.say({ t: 'act', id: 'update' })
  w.say({ t: 'set', id: 'size', i: 1 })
  await w.clock.settle()
  expect([w.asked.length, (w.store.get('options-v1') as { size?: number }).size]).toEqual([1, 3])
  answer({ status: 404, text: '404: Not Found' })
  await w.clock.settle()
  expect(states(w).at(-1)!.say).toBe(`You have the newest one: ${VERSION}`)
  // (this copy, the one under test, runs from a folder: no command for it)
  w.github = () => ({ status: 200, text: '{"version":"9999.0.0"}' })
  w.say({ t: 'act', id: 'update' })
  await w.clock.settle()
  expect([states(w).at(-1)!.say, states(w).at(-1)!.url]).toEqual(['9999.0.0 is out. This copy runs from a folder: get it on GitHub', RELEASES])
  w.say({ t: 'act', id: 'update' })
  w.say({ t: 'link', id: 'update' })
  await w.clock.settle()
  expect([w.asked.length, w.runs.filter((r) => /claude/.test(r[0]!))]).toEqual([2, []])
})

test('"the newest one" is not said again when the menu is opened later: it looks when it is pressed', async ($, on) => {
  const w = await started($, on)
  await hb($, 'credits')
  w.say({ t: 'act', id: 'update' })
  await w.clock.settle()
  expect(states(w).at(-1)!.mark).toBe('newest')
  w.say({ t: 'closed', why: 'esc' })
  await w.clock.settle()
  await hb($, 'credits')
  expect([states(w).at(-1)!.mark, w.asked.length]).toEqual(['check', 1])
})
