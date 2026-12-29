// The world the menu's tests share (overlay.test.tsx, overlay-key.test.tsx): the app's side as the mod sees it, and the menu's
// program, played: what it is told, and what it says back. Holds no tests.
import { mock } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import type { Options } from '../hooks/options.ts'
import type { OverlaySection } from '../hooks/overlay-pages.ts'
import { ADDON } from '../hooks/overlay-gnome.ts'

export const NOW = Date.UTC(2026, 11, 26, 12, 0, 0)
export const HOME = 'C:/u'
export const DIR = `${HOME}/AppData/Local/hungerbar/overlay/`
/** The session's own file, where Claude Code keeps its name (mode.file: what is in it). */
export const OWN_FILE = 'C:/u/.claude/projects/work/over-1.jsonl'
export const titled = (name: string) => `${JSON.stringify({ type: 'custom-title', customTitle: name, sessionId: 'over-1' })}\n`

export type Line = Record<string, unknown> & { t: string }
/** The played program: `mode` says how this PC and the program behave. */
export type Mode = { file?: string; platform?: string; has?: readonly string[]; answers?: Record<string, string>; reader?: true; waiting?: true; noCompiler?: true; refuses?: true; blocked?: true; fails?: string; silent?: true; eyes?: 'start' | 'opening'; desktop?: string }
export type World = {
  store: Map<string, unknown>; files: Map<string, string>; opened: string[]; seats: object[]; runs: (readonly string[])[]; started: (readonly string[])[]; ended: number; reads: [number, number][]
  got: Line[]; notices: string[]; clock: ReturnType<typeof mock.clock>; mode: Mode
  say: (m: object) => void; exit: () => void
}
export function engine(on: On, mode: Mode = {}, seed: Record<string, unknown> = {}): World {
  const pieces: object[] = []
  let wake: (() => void) | null = null
  const put = (p: object) => { pieces.push(p); wake?.() }
  const w: World = {
    store: new Map(Object.entries(seed)), files: new Map(), opened: [], seats: [], runs: [], started: [], ended: 0, reads: [], got: [], notices: [], clock: mock.clock(on, { now: NOW }), mode,
    say: (m) => put({ stream: 'stdout', text: `${JSON.stringify(m)}\n` }), exit: () => put({ exit: { code: 0, signal: null } }),
  }
  on('store.get', (_, e) => ({ value: w.store.get(e.key) }))
  on('store.set', (_, e) => { w.store.set(e.key, JSON.parse(JSON.stringify(e.value))); return { value: undefined } })
  on('store.delete', (_, e) => { w.store.delete(e.key); return { value: undefined } })
  on('store.keys', () => ({ value: [...w.store.keys()] }))
  mock.env(on, { ...(mode.platform && mode.platform !== 'windows' ? { HOME } : {}), ...(mode.desktop ? { XDG_CURRENT_DESKTOP: mode.desktop } : {}), USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local`, SystemRoot: 'C:\\Windows' })
  on('state.set', async (_, e, next) => {
    const s = e as unknown as { key?: string; value?: { value?: { toasts?: { title: string }[] } } }
    if (s.key === 'events') for (const t of s.value?.value?.toasts ?? []) w.notices.push(t.title)
    return next(e)
  })
  on('session.info', () => ({ value: { transcriptPath: mode.file === undefined ? '' : OWN_FILE, platform: mode.platform ?? 'windows', isHosted: false, isWorkspaceRemote: false, isScreenReader: mode.reader === true, state: mode.waiting ? { status: 'waiting', waitingFor: 'permission prompt' } : { status: 'idle' } } as never }))
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 3 }))
  on('session.id', () => ({ value: 'over-1' }))
  on('classic.UserPromptSubmit', () => ({}) as never)
  on('prompt.submit', (_, e) => ({ text: e.text }) as never)
  on('classic.SessionStart', () => ({}) as never)
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.358' } as never }))
  on('settings.read', () => ({ value: {} as never }))
  on('agent.list', () => ({ value: [] as never }))
  const path = (p: unknown) => String(p).split('\\').join('/')
  on('fs.read', (_, e) => {
    if (/\/tools\/(overlay|menu)\/[A-Za-z.]+$/.test(path(e.path))) return { value: `source of ${path(e.path).split('/').pop()}` } as never
    if (path(e.path) === OWN_FILE && mode.file !== undefined) {
      const { offset = 0, length } = e as { offset?: number; length?: number }
      w.reads.push([offset, length ?? -1])
      return { value: mode.file.slice(offset, length === undefined ? undefined : offset + length) } as never
    }
    throw new Error('ENOENT')
  })
  on('fs.exists', (_, e) => ({ value: /csc\.exe$/.test(path(e.path)) ? !mode.noCompiler : w.files.has(path(e.path)) || mode.has?.some((h) => path(e.path).replace(/^[A-Z]:/i, '') === h) === true }))
  on('fs.write', (_, e) => { w.files.set(path(e.path), 'x'); return { value: undefined } as never })
  on('fs.remove', (_, e) => {
    const at = path(e.path)
    if (!w.files.delete(at)) w.files.forEach((_t, f) => { if (f.startsWith(`${at}/`)) throw new Error('ENOTEMPTY') })
    return { value: undefined } as never
  })
  on('fs.rename', (_, e) => {
    const { from, to } = e as unknown as { from: string; to: string }
    w.files.delete(path(from))
    w.files.set(path(to), 'exe')
    return { value: undefined }
  })
  on('fs.stat', (_, e) => {
    if (path(e.path) === OWN_FILE && mode.file) return { value: { kind: 'file', size: mode.file.length, mtimeMs: NOW, isLink: false } } as never
    throw new Error('ENOENT')
  })
  on('fs.list', () => { throw new Error('ENOENT') })
  on('process.run', (_, e) => {
    const argv = (e as unknown as { argv: readonly string[] }).argv
    const said = mode.answers?.[argv.slice(0, 2).join(' ')]
    if (said !== undefined) { w.runs.push(argv); return { value: { exitCode: 0, stdout: said, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } as never } }
    if (!/csc\.exe$/.test(argv[0] ?? '')) return { value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } as never }
    w.runs.push(argv)
    return { value: { exitCode: mode.refuses ? 1 : 0, stdout: mode.refuses ? 'error CS0016: access denied' : '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } as never }
  })
  on('process.open', (_, e) => {
    if (mode.blocked) throw new Error('blocked by the administrator')
    w.started.push(e.argv)
    pieces.length = 0 // (what an ended one had left to say is not this one's)
    if (mode.eyes === 'start') w.say({ t: 'eyes', kind: 'none', addon: true })
    return { value: { pid: 4242 } } as never
  })
  on('process.send', (_, e) => {
    for (const l of e.text.split('\n').filter(Boolean)) {
      const m = JSON.parse(l) as Line
      w.got.push(m)
      if (m.t === 'open' && mode.eyes === 'opening') w.say({ t: 'eyes', kind: 'none', addon: true })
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
  on('ui.open', (_, e) => { w.opened.push(e.id); w.seats.push({ id: e.id, ...(e.focus ? { focus: true } : {}), ...(e.closeOnEscape ? { closeOnEscape: true } : {}), ...(e.placement ? { placement: e.placement } : {}) }); return { value: { isPlaced: true } } })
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
export async function hb($: Engine, args: string): Promise<string> {
  const r = await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as unknown as Parameters<Engine['command']['run']>[0])
  return r.text ?? ''
}
export async function started($: Engine, on: On, mode: Mode = {}, seed: Record<string, unknown> = {}): Promise<World> {
  const w = engine(on, mode, seed)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  await w.clock.settle()
  return w
}
export const kept = (w: World) => (w.store.get('options-v1') ?? {}) as Partial<Options>
export const lastPage = (w: World, id: string) => w.got.filter((m) => m.t === 'section' && m.id === id).at(-1) as unknown as OverlaySection
export const row = (s: OverlaySection, id: string) => s.rows.find((r) => r.id === id)!
export const value = (s: OverlaySection, id: string) => { const r = row(s, id); return r.values![r.at!] }
export const last = (w: World) => w.got.filter((m) => m.t === 'last').at(-1) as unknown as { text: string; undo: boolean }
export const opens = (w: World) => w.got.filter((m) => m.t === 'open').map((m) => m.page)
export const closes = (w: World) => w.got.filter((m) => m.t === 'close').length
/** The other systems, with what the menu needs there. */
export const GJS_HERE: Mode = { platform: 'linux', has: ['/usr/bin/gjs'] }
export const MAC_HERE: Mode = { platform: 'macos', answers: { '/usr/bin/xcode-select -p': '/Library/Developer/CommandLineTools\n', '/usr/bin/clang -fobjc-arc': '' } }
export const GNOME_HERE: Mode = { ...GJS_HERE, desktop: 'ubuntu:GNOME', answers: { 'gnome-shell --version': 'GNOME Shell 50.1\n', 'gsettings get': `['ding@rastersoft.com', '${ADDON}']\n`, 'gsettings set': '' } }
