// Is there a newer Hungerbar, and getting it: the small square button beside "The Code" on the credits page, and its row in
// the side list. Two presses in all: the first asks GitHub, the second gets what it found.
//
// Nothing here runs by itself: no look at start, no timer, nothing without a press. A look asks for one small public file,
// the mod's own plugin.json, and says nothing about the person or this PC. Of the answer only the version is read, and only
// if it is three numbers; no other word of it is ever shown. Getting it is the two commands of the README, run one after the
// other by the person's own claude program. A copy that runs from a folder is never touched: then the button opens the
// releases on GitHub, as the links do.
import type { OverlayRow } from './overlay-pages.ts'

export const UPDATE_FILE = 'https://raw.githubusercontent.com/DandelionBold/hungerbar/main/desktop/.claude-plugin/plugin.json'
export const RELEASES = 'https://github.com/DandelionBold/hungerbar/releases'
export const UPDATE_COMMANDS: readonly (readonly string[])[] = [['plugin', 'marketplace', 'update', 'hungerbar'], ['plugin', 'update', 'hungerbar@hungerbar']]
const ASK_MS = 10_000
/** Each command may take this long: it fetches the whole project on a slow line. */
const GET_MS = 180_000
const FIND_MS = 30_000
/** The file is about 5 KB; an answer far longer than that is not it. */
const LONGEST = 200_000

/** check: not looked yet. newest: this one is. out: a newer one can be got. ready: it is in, for the next session. silent:
 *  no answer, or none that could be read. folder: a newer one, but this copy runs from a folder. failed: it did not go in. */
export type UpdateState = { k: 'check' | 'asking' | 'silent' } | { k: 'newest' | 'out' | 'getting' | 'ready' | 'folder' | 'failed'; version: string }
export type UpdateHost = {
  http: { fetch: (url: string, init?: { timeoutMs?: number }) => Promise<{ status: number; ok: boolean; text: string }> }
  env: { get: (name: string) => Promise<string | undefined> }
  fs: { exists: (path: string) => Promise<boolean> }
  process: { run: (argv: readonly string[], init?: { timeoutMs?: number; cwd?: string }) => Promise<{ exitCode: number; stdout: string }>; hookEnv: () => Promise<Record<string, string>> }
  plugin: { root: string }
}

// ---------- the version ----------
/** Three numbers with dots between them, or nothing. */
export const versionOf = (v: unknown): string | null => (typeof v === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v) ? v : null)
/** Is `a` a later version than `b`: number by number, so 1.10.0 is later than 1.9.9. */
export function isNewer(a: string, b: string): boolean {
  const x = a.split('.').map(Number), y = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!
  return false
}
/** What GitHub's answer means for this version: null when it means nothing. No such file: no newer one is public yet. */
export function readAnswer(status: number, text: string, own: string): { newer: string | null } | null {
  if (status === 404) return { newer: null }
  if (status < 200 || status > 299 || text.length > LONGEST) return null
  try {
    const v = versionOf((JSON.parse(text) as { version?: unknown } | null)?.version)
    return v === null ? null : { newer: isNewer(v, own) ? v : null }
  } catch {
    return null
  }
}

// ---------- where this copy is ----------
const slash = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')
/** A copy that `claude plugin install hungerbar@hungerbar` made: .../cache/<marketplace>/<plugin>/<version>. */
export const isInstalled = (root: string): boolean => /\/cache\/hungerbar\/hungerbar\/[^/]+$/i.test(slash(root))
/** Where that version of an installed copy is once it is in. */
export const placeOf = (root: string, version: string): string => slash(root).replace(/[^/]+$/, version)

// ---------- the row ----------
const WORDS: Record<UpdateState['k'], (v: string) => [say: string, button: string]> = {
  check: () => ['Look for a newer Hungerbar on GitHub', 'Check'],
  asking: () => ['Asking GitHub...', 'Check'],
  silent: () => ['GitHub did not answer. Press to try again', 'Check'],
  newest: (v) => [`You have the newest one: ${v}`, 'Check'],
  out: (v) => [`${v} is out. Press to get it`, `Get ${v}`],
  getting: (v) => [`Getting ${v}...`, `Get ${v}`],
  ready: (v) => [`${v} is ready. Start a new session to use it`, 'Ready'],
  folder: (v) => [`${v} is out. This copy runs from a folder: get it on GitHub`, 'GitHub'],
  failed: (v) => [`${v} could not be put in. Press to get it on GitHub`, 'GitHub'],
}
/** Its row: a line of the side list, and the small square button of the game's menu (`mark` is its picture, `wait`: it is
 *  not for pressing now, `url`: a press opens this page). Pure. */
export function updateRow(s: UpdateState, moves: { motion?: string; reducedMotion?: string } = {}): OverlayRow {
  const [say, button] = WORDS[s.k]('version' in s ? s.version : '')
  return {
    k: 'act', id: 'update', name: 'Updates', say, button, also: 'update version new newer newest latest github', mark: s.k,
    ...(s.k === 'asking' || s.k === 'getting' || s.k === 'ready' ? { wait: true as const } : {}),
    ...(s.k === 'folder' || s.k === 'failed' ? { url: RELEASES } : {}),
    ...(moves.motion === 'still' ? { still: true as const } : {}), ...(moves.reducedMotion === 'move' ? { anyway: true as const } : {}),
  }
}

// ---------- the presses ----------
let state: UpdateState = { k: 'check' }
export const updateState = (): UpdateState => state
/** A reload or a test starts clean. */
export function resetUpdate(): void {
  state = { k: 'check' }
}
/** The menu closed: "you have the newest one" was true then, and is not said again later without asking. */
export function forgetAnswer(): void {
  if (state.k === 'newest' || state.k === 'silent') state = { k: 'check' }
}

/** A press: asks, or gets what the last press found. `changed` is called each time the button says something else. It may
 *  take minutes, so no hook waits for it. A press while it works does nothing. Never throws. */
export async function pressUpdate($: UpdateHost, own: string, changed: () => void): Promise<void> {
  const to = (s: UpdateState) => { state = s; changed() }
  if (state.k === 'out') {
    const { version } = state
    to({ k: 'getting', version })
    return to({ k: (await getIt($, version)) ? 'ready' : 'failed', version })
  }
  if (state.k !== 'check' && state.k !== 'newest' && state.k !== 'silent') return
  to({ k: 'asking' })
  const found = await askGitHub($, own)
  to(!found ? { k: 'silent' } : !found.newer ? { k: 'newest', version: own } : { k: isInstalled($.plugin.root) ? 'out' : 'folder', version: found.newer })
}
async function askGitHub($: UpdateHost, own: string): Promise<{ newer: string | null } | null> {
  try {
    const r = await $.http.fetch(UPDATE_FILE, { timeoutMs: ASK_MS })
    return readAnswer(r.status, r.text, own)
  } catch {
    return null
  }
}

/** The claude program: the one the person installed; without one, the one this very session runs in (the desktop app brings
 *  its own, and the system knows where it is); else whichever is found by its name. */
async function claudeProgram($: UpdateHost, home: string): Promise<string> {
  for (const theirs of [`${home}/.local/bin/claude.exe`, `${home}/.local/bin/claude`]) if (home && (await $.fs.exists(theirs))) return theirs
  try {
    const pid = (await $.process.hookEnv()).CLAUDE_PID ?? ''
    if (home.startsWith('/') && /^\d+$/.test(pid)) {
      // (Linux says where a program is in /proc, a Mac in ps)
      for (const argv of [['/usr/bin/readlink', `/proc/${pid}/exe`], ['/bin/ps', '-o', 'comm=', '-p', pid]]) {
        const r = await $.process.run(argv, { timeoutMs: FIND_MS }).catch(() => null), at = r?.stdout.trim() ?? ''
        if (r?.exitCode === 0 && /^\/[^\r\n]*\/claude$/.test(at)) return at
      }
      return 'claude'
    }
    const windows = slash((await $.env.get('SystemRoot')) ?? 'C:/Windows')
    if (/^\d+$/.test(pid)) {
      const r = await $.process.run([`${windows}/System32/WindowsPowerShell/v1.0/powershell.exe`, '-NoProfile', '-NonInteractive', '-Command', `(Get-Process -Id ${pid}).Path`], { timeoutMs: FIND_MS })
      const at = slash(r.stdout.trim())
      if (r.exitCode === 0 && /^[a-z]:\/[^\r\n]*\/claude\.exe$/i.test(at)) return at
    }
  } catch {
    // then by its name
  }
  return 'claude'
}
/** True only when both commands said yes and the new version is really there. */
async function getIt($: UpdateHost, version: string): Promise<boolean> {
  try {
    const home = slash((await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? '')
    const claude = await claudeProgram($, home)
    for (const args of UPDATE_COMMANDS) {
      const r = await $.process.run([claude, ...args], { timeoutMs: GET_MS, ...(home ? { cwd: home } : {}) })
      if (r.exitCode !== 0) return false
    }
    return await $.fs.exists(`${placeOf($.plugin.root, version)}/.claude-plugin/plugin.json`)
  } catch {
    return false
  }
}
