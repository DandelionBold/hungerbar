// The collectors: what the mod can read, gathered into the desktop core's RawInputs, and the mod's memory in $.store.
// Every function that takes $ is declared here at the top level (the validator's rule). Nothing here decides a rule:
// the terminal's own functions in core.js do that over what these return.
import type { EngineInterface } from 'claude-code'

import type { Live } from '../types'
import { agoWords, emptyMemory, epochSecs, memoryOf, prFileName, usageRefreshPlan, usageRefreshWords } from './core.js'
import type { GitOp, MemoryV1, RawAgent, RawGit, RawInputs, RawUsage } from './core.js'
import { hungerbarCacheDir } from './cache-dir.ts'
import { newHelperBook, trackAgents } from './helpers.ts'
import { promptsSent } from './prompts.ts'
export { takeFinished, trackAgents, type HelperBook } from './helpers.ts'

/** The one $.store key the memory lives under; a new MemoryV<n> takes a new key, so an old value is never misread. */
export const MEMORY_KEY = 'memory-v1'
/** The terminal's files are read at most once a minute (they change rarely, and a read costs 200-480 ms). */
export const FILE_TTL_MS = 60_000
/** git is asked at most this often, and only after a turn ends. */
export const GIT_EVERY_MS = 60_000
export const GIT_TIMEOUT_MS = 15_000
/** The auto-compact point is read from the local breakdown this often (no API call). */
const AUTO_EVERY_MS = 5 * 60_000

/** 32-bit FNV-1a over UTF-8, as 8 hex digits: src/core/hash.ts's, so the account folder is the terminal's. */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5
  for (const b of new TextEncoder().encode(s)) {
    h ^= b
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

const slash = (p: string) => p.replace(/\\/g, '/')

/** Where the terminal keeps its files on this machine (src/store.ts acctDir, src/env.ts claudeDir, src/config.ts), and
 *  its cache folder (where the mod keeps the usage refresh's stamp). */
export type Paths = { limits: string; usage: string; config: string; cache: string }

export async function pathsOf($: EngineInterface): Promise<Paths> {
  const home = (await $.env.get('USERPROFILE')) ?? (await $.env.get('HOME')) ?? ''
  const cfgEnv = (await $.env.get('CLAUDE_CONFIG_DIR'))?.trim()
  const claudeDir = slash(cfgEnv ? cfgEnv : `${home}/.claude`)
  const cache = await hungerbarCacheDir($)
  const acct = `${cache}/acct-${fnv1a(claudeDir.toLowerCase())}`
  const cfgFile = await $.env.get('HUNGERBAR_CONFIG')
  return { limits: `${acct}/limits.json`, usage: `${acct}/usage.json`, config: slash(cfgFile ? cfgFile : `${claudeDir}/hungerbar.json`), cache }
}

const fileCache = new Map<string, { at: number; text: string | null }>()

/** A file's text, null when missing or unreadable; read at most once a minute. A BOM is kept: the core strips it. */
export async function readCached($: EngineInterface, path: string, now: number): Promise<string | null> {
  const hit = fileCache.get(path)
  if (hit && now - hit.at < FILE_TTL_MS) return hit.text
  let text: string | null = null
  try {
    text = await $.fs.read(path)
  } catch {
    text = null
  }
  fileCache.set(path, { at: now, text })
  return text
}

/** Forget the read cache (a test, or /hb status asking for fresh files); with a path, only that file. */
export function dropFileCache(path?: string): void {
  if (path === undefined) fileCache.clear()
  else fileCache.delete(path)
}

/** The environment the terminal's rules read (src/core config, env and offline rules); each name a literal (validator). */
export async function readEnv($: EngineInterface): Promise<Record<string, string | undefined>> {
  const env: Record<string, string | undefined> = {
    HUNGERBAR_ICONS: await $.env.get('HUNGERBAR_ICONS'),
    HUNGERBAR_ASCII: await $.env.get('HUNGERBAR_ASCII'),
    HUNGERBAR_USAGE_API: await $.env.get('HUNGERBAR_USAGE_API'),
    HUNGERBAR_LOOK: await $.env.get('HUNGERBAR_LOOK'),
    HUNGERBAR_HUD_ALIGN: await $.env.get('HUNGERBAR_HUD_ALIGN'),
    HUNGERBAR_OFFLINE: await $.env.get('HUNGERBAR_OFFLINE'),
    HUNGERBAR_WIDTH: await $.env.get('HUNGERBAR_WIDTH'),
    HUNGERBAR_CONFIG: await $.env.get('HUNGERBAR_CONFIG'),
    HUNGERBAR_CACHE_DIR: await $.env.get('HUNGERBAR_CACHE_DIR'),
    CLAUDE_CODE_EFFORT_LEVEL: await $.env.get('CLAUDE_CODE_EFFORT_LEVEL'),
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: await $.env.get('CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC'),
    DISABLE_TELEMETRY: await $.env.get('DISABLE_TELEMETRY'),
    TERM: await $.env.get('TERM'),
  }
  for (const k of Object.keys(env)) if (env[k] === undefined) delete env[k]
  return env
}

/** $.session.usage() (or a session.measure event) as plain JSON. */
export function usageOfReading(u: { startedAt?: number; context?: { percent?: number; tokens?: number; window?: number }; rateLimits?: readonly { kind: string; percentUsed: number; resetsAt?: string }[]; cost?: { usd?: number } }): RawUsage {
  return {
    rateLimits: (u.rateLimits ?? []).map((r) => ({ kind: r.kind, percentUsed: r.percentUsed, resetsAt: r.resetsAt ?? null })),
    context: u.context ? { percent: u.context.percent ?? null, tokens: u.context.tokens ?? null, window: u.context.window ?? null } : null,
    cost: u.cost ? { usd: u.cost.usd ?? null } : null,
    startedAt: typeof u.startedAt === 'number' ? u.startedAt : null,
  }
}

let lastUsage: RawUsage | null = null
/** A session.measure event's reading, kept for the next refresh in case usage() fails. */
export function noteUsage(u: RawUsage): void {
  lastUsage = u
}

/** When each window last came live (epoch ms), for a stale reading's age; the mod's own, lost on a reload. */
const seen: { h5: number | null; week: number | null } = { h5: null, week: null }

/** Notes which windows a reading carries live, at `now`. */
export function noteSeen(u: RawUsage | null, now: number): void {
  for (const r of u?.rateLimits ?? []) {
    if (r.kind === 'five_hour') seen.h5 = now
    if (r.kind === 'seven_day') seen.week = now
  }
}

export async function readUsage($: EngineInterface, now: number): Promise<RawUsage | null> {
  try {
    lastUsage = usageOfReading(await $.session.usage())
    noteSeen(lastUsage, now)
  } catch {
    // keep the last reading
  }
  return lastUsage
}

let autoPct: number | null = null
let autoAt = -Infinity
/** The auto-compact point as a percent of the window, from the local breakdown, at most every 5 minutes. */
export async function readAuto($: EngineInterface, now: number): Promise<number | null> {
  if (now - autoAt < AUTO_EVERY_MS) return autoPct
  autoAt = now
  try {
    const b = await $.session.usage({ breakdown: 'summary' })
    const t = b.context.breakdown?.autoCompactThreshold
    if (typeof t === 'number' && b.context.window > 0) autoPct = Math.round((t / b.context.window) * 100)
  } catch {
    // keep the last
  }
  return autoPct
}

/** The settings' effort, used only when no turn has reported one (marked as a guess, as the terminal does). */
export async function readSettingsEffort($: EngineInterface): Promise<string | null> {
  try {
    const s: unknown = await $.settings.read({ key: 'effortLevel' })
    const v = s !== null && typeof s === 'object' && 'value' in s ? (s as { value: unknown }).value : s
    return typeof v === 'string' ? v : null
  } catch {
    return null
  }
}

/** whether fast mode is on: the settings' fastMode [likely: the key /fast writes]; false when it is
 *  not set or cannot be read. Never throws. */
export async function readSettingsFast($: EngineInterface): Promise<boolean> {
  try {
    const s: unknown = await $.settings.read({ key: 'fastMode' })
    const v = s !== null && typeof s === 'object' && 'value' in s ? (s as { value: unknown }).value : s
    return v === true
  } catch {
    return false
  }
}

export const helpers = newHelperBook()

/** One row of $.agent.list() as the crew reads it (look/crew.js listed). */
export type AgentRow = { id: string; status: string; taskStatus?: string; kind?: string; type?: string; teammateId?: string; startTime?: number }
/** The last listing's rows and when it was read (null: the last listing failed, or none yet): the crew follows them. */
let listing: { rows: AgentRow[]; at: number } | null = null
export const lastListing = (): { rows: AgentRow[]; at: number } | null => listing

/** The helpers as last listed; a failed listing keeps the book as it was (no helper is taken for finished). */
export async function readAgents($: EngineInterface, now: number): Promise<RawAgent[]> {
  try {
    const list = await $.agent.list()
    listing = { at: now, rows: list.map((a) => ({ id: a.id, status: a.status, taskStatus: a.taskStatus, kind: a.kind, type: a.type, ...(a.teammateId ? { teammateId: a.teammateId } : {}), startTime: a.startTime })) }
    return trackAgents(helpers, list, now)
  } catch {
    listing = null
    return [...helpers.seen].map(([id, h]) => ({ id, status: 'running', seenMs: h.at }))
  }
}

// ---------- git: spawns are dear (1.5-2.2 s each), so at most once per turn end and never within 60 s ----------
let gitAt = -Infinity
let gitLast: RawGit | null = null
let gitRunning = false
const repoOf = new Map<string, { root: string; gitDir: string; commonDir: string } | null>()

/** The last git reading, without asking git. */
export function gitNow(): RawGit | null {
  return gitLast
}

async function runGit($: EngineInterface, args: string[]): Promise<string | null> {
  try {
    const r = await $.process.run(['git', ...args], { timeoutMs: GIT_TIMEOUT_MS })
    return r.exitCode === 0 ? r.stdout : null
  } catch {
    return null
  }
}

async function readOr($: EngineInterface, path: string): Promise<string | null> {
  try {
    return await $.fs.read(path)
  } catch {
    return null
  }
}

async function has($: EngineInterface, path: string): Promise<boolean> {
  try {
    return await $.fs.exists(path)
  } catch {
    return false
  }
}

/** A whole number written by git, else null (src/core/git.ts opNumber). */
const opNumber = (t: string | null): number | null => {
  const m = /^\s*(\d{1,9})\s*$/.exec(t ?? '')
  return m ? Number(m[1]) : null
}
/** rebase's head-name: refs/heads/main is main, anything else null (src/core/git.ts opHeadName). */
const opHeadName = (t: string | null): string | null => {
  const m = /^refs\/heads\/(\S.*?)\s*$/.exec(t ?? '')
  return m ? m[1]! : null
}

/**
 * What git is in the middle of, from the git dir's marker files: the terminal's readOp (src/git/status.ts) over $.fs.
 * BISECT_LOG and REVERT_HEAD are not read: the terminal's GitOp has no bisect or revert, so it draws neither.
 */
export async function readOp($: EngineInterface, gitDir: string): Promise<GitOp | null> {
  const step = async (a: string, b: string, dir: string) => {
    const s = opNumber(await readOr($, `${dir}/${a}`)), t = opNumber(await readOr($, `${dir}/${b}`))
    return s !== null && t !== null ? { step: s, total: t } : { step: null, total: null }
  }
  const rm = `${gitDir}/rebase-merge`
  if (await has($, rm)) return { kind: 'rebase', ...(await step('msgnum', 'end', rm)), head: opHeadName(await readOr($, `${rm}/head-name`)) }
  const ra = `${gitDir}/rebase-apply`
  if (await has($, ra)) {
    if (await has($, `${ra}/applying`)) return null
    return { kind: 'rebase', ...(await step('next', 'last', ra)), head: opHeadName(await readOr($, `${ra}/head-name`)) }
  }
  if (await has($, `${gitDir}/MERGE_HEAD`)) return { kind: 'merge', step: null, total: null, head: null }
  if (await has($, `${gitDir}/CHERRY_PICK_HEAD`)) return { kind: 'pick', step: null, total: null, head: null }
  return null
}

// ---------- git's numbers: tracked files only, as the terminal's ----------
// added and removed are `git diff HEAD --shortstat`, which counts tracked files only (new untracked files are not in
// it). How many new files there are comes from the `git status` the mod already asks ("? " lines; a new folder counts
// once, as git lists it); no other git call is made for them.
let gitCountNote = 'git numbers: not read yet'

/** What the git numbers count, in words for /hb status and Debug. */
export function gitCountWords(): string {
  return gitCountNote
}

/** How many new untracked entries a `git status --porcelain=v2` lists ("? " lines), null when it was not read. */
export function untrackedOf(status: string | null): number | null {
  return status === null ? null : (status.match(/^\? /gm) ?? []).length
}

/** The words for a reading's numbers: tracked files only, and how many new files are not counted. */
export function gitCountWordsOf(untracked: number | null): string {
  if (untracked === null) return 'git numbers: tracked files only'
  if (untracked === 0) return 'git numbers: tracked files only; no new files'
  return `git numbers: tracked files only; ${untracked} new ${untracked === 1 ? 'file' : 'files'} not counted (a new folder counts as one)`
}

/** Forget the words (a test). */
export function resetGitCount(): void {
  gitCountNote = 'git numbers: not read yet'
}

/** Asks git once (when due and 60 s have passed); answers whether a new reading came in. */
export async function refreshGit($: EngineInterface, cwd: string, now: number, due: boolean): Promise<boolean> {
  if (gitRunning || now - gitAt < GIT_EVERY_MS || (!due && gitLast !== null)) return false
  gitRunning = true
  gitAt = now
  try {
    let repo = repoOf.get(cwd)
    if (repo === undefined) {
      const out = await runGit($, ['--no-optional-locks', '-C', cwd, 'rev-parse', '--show-toplevel', '--absolute-git-dir', '--git-common-dir'])
      const [root, gitDir, common] = (out ?? '').split(/\r?\n/).map((l) => slash(l.trim()))
      repo = root && gitDir ? { root, gitDir, commonDir: common ? (/^([a-z]:)?\//i.test(common) ? common : `${root}/${common}`) : gitDir } : null
      repoOf.set(cwd, repo)
    }
    if (repo === null) {
      gitLast = null
      gitCountNote = 'git numbers: not a git repository'
      return true
    }
    const status = await runGit($, ['--no-optional-locks', '-C', repo.root, 'status', '--porcelain=v2', '--branch'])
    const shortstat = await runGit($, ['--no-optional-locks', '-C', repo.root, 'diff', 'HEAD', '--shortstat'])
    const untracked = untrackedOf(status)
    gitCountNote = gitCountWordsOf(untracked)
    let indexMtimeMs: number | null = null
    try {
      indexMtimeMs = (await $.fs.stat(`${repo.gitDir}/index`)).mtimeMs
    } catch {
      indexMtimeMs = null
    }
    gitLast = {
      at: now, root: repo.root, gitDir: repo.gitDir, commonDir: repo.commonDir,
      head: await readOr($, `${repo.gitDir}/HEAD`), status, shortstat, indexMtimeMs,
      reflog: await readOr($, `${repo.gitDir}/logs/HEAD`),
      op: await readOp($, repo.gitDir),
    }
    return true
  } finally {
    gitRunning = false
  }
}

// ---------- who runs Claude Code: the names and the elevation (src/whoami.ts's rules, no process) ----------
/** Whether Claude Code runs elevated, once found (it cannot change while the process runs). */
let elevatedSeen: boolean | undefined
/** Forget it (a test). */
export function resetWho(): void {
  elevatedSeen = undefined
}

/**
 * Who runs Claude Code, for the name over Steve's head and the operator's mark, by the terminal's src/whoami.ts:
 *   - the user: HUNGERBAR_USER, else USERNAME, USER or LOGNAME (the terminal asks os.userInfo() first, which the mod
 *     cannot; on Windows it is USERNAME);
 *   - the host: HUNGERBAR_HOST, else COMPUTERNAME or HOSTNAME;
 *   - elevated: HUNGERBAR_ELEVATED=1|0 when set, else on Windows whether the LocalSystem profile folder
 *     (%SystemRoot%/System32/config/systemprofile, open to SYSTEM and Administrators only) can be listed: the
 *     terminal's own check, one $.fs.list, done once per load. Elsewhere false: the terminal's check there is the
 *     process's user id, which the mod cannot read.
 * The core cleans and caps the names. Never throws.
 */
export async function readWho($: EngineInterface): Promise<{ user: string; host: string; elevated: boolean }> {
  const get = async (p: Promise<string | undefined>) => {
    try {
      return (await p) ?? ''
    } catch {
      return ''
    }
  }
  const user = (await $.env.get('HUNGERBAR_USER').catch(() => undefined)) ?? ((await get($.env.get('USERNAME'))) || (await get($.env.get('USER'))) || (await get($.env.get('LOGNAME'))))
  const host = (await $.env.get('HUNGERBAR_HOST').catch(() => undefined)) ?? ((await get($.env.get('COMPUTERNAME'))) || (await get($.env.get('HOSTNAME'))))
  if (elevatedSeen === undefined) {
    const forced = await get($.env.get('HUNGERBAR_ELEVATED'))
    if (forced === '1' || forced === '0') elevatedSeen = forced === '1'
    else {
      const root = (await get($.env.get('SystemRoot'))) || (await get($.env.get('windir')))
      if (!root) elevatedSeen = false
      else {
        try {
          await $.fs.list(`${slash(root)}/System32/config/systemprofile`)
          elevatedSeen = true
        } catch {
          elevatedSeen = false
        }
      }
    }
  }
  return { user, host, elevated: elevatedSeen }
}

/** The terminal's PR cache entry for the repo and branch of the last git reading, as text (null: none, or not on a
 *  local branch). Read at most once a minute, as the other terminal files; the mod never runs gh. */
export async function readPrText($: EngineInterface, cacheDir: string, g: RawGit | null, now: number): Promise<string | null> {
  if (!g) return null
  const name = prFileName(g.root, g.head)
  return name ? readCached($, `${cacheDir}/pr/${name}`, now) : null
}

// ---------- the Fable reading: the terminal's own `hungerbar refresh usage`, in the background ----------
// The owner's ruling: "read from the CLI's cache, with hungerbar refresh usage. No OAuth from the mod".
// The mod makes no network call for it and reads no credential: when usage.json is old and the terminal's rules allow a fetch
// (core.js usageRefreshPlan: its opt-in, offline, its back-off), it runs the installed terminal program once, never
// awaited by a refresh; the terminal takes its own lock, fetches and writes the file. At most once in
// USAGE_TRY_EVERY_MS for every session and reload together: the last try's time is kept in a stamp file in the
// Hungerbar cache folder (USAGE_STAMP), written before each run. Never while Hungerbar is off (gatherInputs).
// The file is then read again on the next refresh (the band's 15 s timer).
export const USAGE_TRY_EVERY_MS = 10 * 60_000
export const USAGE_RUN_TIMEOUT_MS = 20_000
/** The stamp file's name in the Hungerbar cache folder: {"v":1,"at":<the last try, epoch ms>}. */
export const USAGE_STAMP = 'desktop-usage-try.json'
let usageTryAt = -Infinity
let usageRun: Promise<void> | null = null
let usageLast: { at: number; words: string } | null = null
let usageNote = 'Fable reading: not read yet'

/** The Fable reading's age and what the refresh did, in words for /hb status and Debug. */
export function fableReadingWords(): string {
  return usageNote
}

/** The background refresh in flight (a test awaits it), or a settled promise. */
export function usageRefreshing(): Promise<void> {
  return usageRun ?? Promise.resolve()
}

/** While Hungerbar is off no refresh runs: the words say so. */
export function usageRefreshOff(): void {
  usageNote = 'Fable reading: refresh not run (Hungerbar is off)'
}

/** Forget the refresh's timing and words (a test). */
export function resetUsageRefresh(): void {
  usageTryAt = -Infinity
  usageRun = null
  usageLast = null
  usageNote = 'Fable reading: not read yet'
  terminalFound = undefined
}

/** A command line's words: "double" or 'single' quoted, or bare. */
export function commandWords(cmd: string): string[] {
  const out: string[] = []
  for (const m of cmd.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)) out.push(m[1] ?? m[2] ?? m[3] ?? '')
  return out
}

/** A node and a Hungerbar program from a command's words ("node" "…/hungerbar.mjs"), or null. */
function programOf(words: string[]): { node: string; program: string } | null {
  const i = words.findIndex((w) => /hungerbar[^/\\]*\.mjs$/i.test(slash(w)))
  return i >= 1 ? { node: words[i - 1]!, program: words[i]! } : null
}

let terminalFound: { node: string; program: string } | null | undefined

/**
 * The installed terminal Hungerbar: the statusLine command in the settings ("node" "…/dist/hungerbar.mjs", or `exec`
 * of setup's statusline.cmd launcher, read for its two paths), else the global npm folder with `node` from the PATH.
 * Only a program file that exists counts. Null: not found. Never throws.
 */
export async function findTerminal($: EngineInterface): Promise<{ node: string; program: string } | null> {
  const ok = async (p: { node: string; program: string } | null) =>
    p && (await has($, p.program)) && (!/[\\/]/.test(p.node) || (await has($, p.node))) ? p : null
  try {
    const sl: unknown = await $.settings.read({ key: 'statusLine' })
    const v = sl !== null && typeof sl === 'object' && 'value' in sl && !('command' in sl) ? (sl as { value: unknown }).value : sl
    const cmd = v !== null && typeof v === 'object' ? (v as { command?: unknown }).command : undefined
    if (typeof cmd === 'string') {
      const words = commandWords(cmd)
      const direct = await ok(programOf(words))
      if (direct) return direct
      const launcher = words.find((w) => /\.cmd$/i.test(w))
      if (launcher) {
        const text = await $.fs.read(launcher).catch(() => '')
        for (const line of text.split(/\r?\n/)) {
          const p = await ok(programOf(commandWords(line)))
          if (p) return p
        }
      }
    }
  } catch {
    // the settings are a help: the npm folder next
  }
  const appData = await $.env.get('APPDATA')
  const home = (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))
  const npmDirs = [appData ? `${appData}/npm/node_modules` : null, home ? `${home}/.npm-global/lib/node_modules` : null, '/usr/local/lib/node_modules', '/opt/homebrew/lib/node_modules', '/usr/lib/node_modules']
  for (const d of npmDirs) {
    if (!d) continue
    const p = await ok({ node: 'node', program: slash(`${d}/hungerbar/dist/hungerbar.mjs`) })
    if (p) return p
  }
  return null
}

/** The first line the terminal printed, plain, whole. */
const firstLine = (s: string): string => (s.split(/\r?\n/).find((l) => l.trim()) ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim()
/** The same, short. */
const said = (s: string): string => {
  const line = firstLine(s)
  return line.length > 100 ? line.slice(0, 99) + '...' : line
}

/**
 * What one run of `hungerbar refresh usage` did, from its exit code and the one line it prints (src/main.ts
 * refreshMain, src/usage/refresh.ts): a fetch ends "(fetched now)"; a refused or failed one starts "usage API:" or says
 * "nothing fetched", and still exits 0.
 */
export function refreshResult(r: { exitCode: number; stdout: string; stderr: string }): string {
  if (r.exitCode !== 0) return `failed (exit ${r.exitCode}${said(r.stderr) ? ': ' + said(r.stderr) : ''})`
  const line = firstLine(r.stdout)
  if (/\(fetched now\)$/.test(line)) return `done (${said(r.stdout)})`
  if (/^usage API:|nothing fetched/.test(line)) return `not fetched (${said(r.stdout)})`
  return `done (${said(r.stdout) || 'the terminal said nothing'})`
}

/** The last try's time (epoch ms) from the stamp file; null when there is none or it does not read. Never throws. */
export async function readUsageStamp($: EngineInterface, path: string): Promise<number | null> {
  try {
    const j: unknown = JSON.parse(await $.fs.read(path))
    const at = j !== null && typeof j === 'object' ? (j as { at?: unknown }).at : undefined
    return typeof at === 'number' && Number.isFinite(at) ? at : null
  } catch {
    return null
  }
}

/** Under USAGE_TRY_EVERY_MS from now, either way (a clock set back holds too, by as much). */
const tooSoon = (now: number, at: number): boolean => Math.abs(now - at) < USAGE_TRY_EVERY_MS

const minAgo = (now: number, at: number): string => agoWords(Math.max(0, Math.floor((now - at) / 60_000)))

/**
 * Asks the terminal Hungerbar for a fresh usage.json when it is old and its rules allow it; sets the words either way.
 * Returns at once: the stamp check and the run go on in the background. Never throws.
 */
export function maybeRefreshUsage($: EngineInterface, now: number, usagePath: string, x: { usageText: string | null; configText: string | null; env: Record<string, string | undefined>; stamp: string }): void {
  try {
    const env: Record<string, string> = {}
    for (const [k, v] of Object.entries(x.env)) if (v !== undefined) env[k] = v
    const plan = usageRefreshPlan({ usageText: x.usageText, configText: x.configText, env, now: Math.floor(now / 1000) })
    const last = usageLast ? `; last try ${minAgo(now, usageLast.at)} ago: ${usageLast.words}` : ''
    const say = (what: string) => {
      usageNote = usageRefreshWords(plan, what + last)
    }
    if (!plan.old) return say('not needed')
    if (!plan.allowed) return say(`not allowed (${plan.why})`)
    if (usageRun) return say('running')
    const wait = `waiting (at most once in ${USAGE_TRY_EVERY_MS / 60_000} min)`
    if (tooSoon(now, usageTryAt)) return say(wait)
    usageTryAt = now
    usageNote = usageRefreshWords(plan, 'running')
    const run = (async () => {
      // the stamp: another session or an earlier load may have tried within 10 minutes
      const at = await readUsageStamp($, x.stamp)
      if (at !== null && tooSoon(now, at)) {
        usageTryAt = at
        usageNote = usageRefreshWords(plan, `${wait}; last try ${minAgo(now, at)} ago${usageLast && usageLast.at === at ? `: ${usageLast.words}` : ''}`)
        return
      }
      try {
        await $.fs.write(x.stamp, JSON.stringify({ v: 1, at: now }) + '\n')
      } catch {
        usageLast = { at: now, words: 'not run (the stamp file could not be written)' }
        usageNote = usageRefreshWords(plan, `ran just now: ${usageLast.words}`)
        return
      }
      await runTerminalRefresh($, now, usagePath, plan.ageMin)
    })().catch(() => undefined)
    usageRun = run
    void run.finally(() => {
      if (usageRun === run) usageRun = null
    })
  } catch {
    // the words stay as they were
  }
}

/** One run of `hungerbar refresh usage` by the installed program; the next refresh reads the file again. Never throws. */
export async function runTerminalRefresh($: EngineInterface, at: number, usagePath: string, ageMin: number | null): Promise<void> {
  let words: string
  try {
    if (!terminalFound) terminalFound = await findTerminal($)
    const t = terminalFound
    if (!t) words = 'not run (the terminal Hungerbar was not found)'
    else {
      try {
        words = refreshResult(await $.process.run([t.node, t.program, 'refresh', 'usage'], { timeoutMs: USAGE_RUN_TIMEOUT_MS }))
      } catch {
        words = `failed (it did not start or did not end in ${USAGE_RUN_TIMEOUT_MS / 1000} s)`
      }
    }
  } catch {
    words = 'failed'
  }
  usageLast = { at, words }
  usageNote = usageRefreshWords({ ageMin, old: true, allowed: true, why: '' }, `ran just now: ${words}`)
  dropFileCache(usagePath)
}

// ---------- the account's limits reading, shared between sessions ----------
// The 5-hour and the week windows are the account's, but each session reads them only from its own last reply
// ($.session.usage: "the rate-limit windows the last API response reported"). A session the app started again (the
// desktop app stops an idle session's process and starts it when it is used: "Test":42) has none until
// its next reply, so its band drew the memory's figures greyed (food.stale) while other sessions held fresh ones.
// Now a session that holds a reading confirmed by a reply (a turn running, or its last turn's end) keeps it in the store
// under READING_KEY with that time; a session with no reading of its own takes it while it is under Stale after old, so
// grey means no session has had a reply that recent; and a session whose own reading is older (by the windows' own
// order: a later reset, else more used) takes the newer one. Each reading is one reply's whole set, never windows of
// two replies mixed (the 1.2.1 rules read which windows a reply carries). Costs one store read a refresh, and at most
// one write a minute by a session at work.
/** The store key: { v: 1, at: epoch ms of the reply that confirmed it, limits: the five_hour and seven_day windows }. */
export const READING_KEY = 'reading-v1'
/** A reading as good as the kept one is written again only this much later (its time moved). */
export const READING_EVERY_MS = 60_000
/** One window of a reading, as $.session.usage() gives it. */
export type ReadingWindow = { kind: 'five_hour' | 'seven_day'; percentUsed: number; resetsAt: string | number | null }
export type SharedReading = { v: 1; at: number; limits: ReadingWindow[]; got?: number }
// ("i reset the limit and it keep it like it still not reset back"): "use only grows inside a
// window" is not so when the person resets a limit early: the figure falls and the window's end stays. So each reading
// also carries `got`, when its figures were first seen by the session that has them, and a figure seen LATER that is
// lower by EARLY_RESET_DROP points or more is the newer one. A session still holding the old figure saw it earlier, so
// it takes the new one instead of putting the old back. Smaller differences keep the old order (replies cross).
export const EARLY_RESET_DROP = 3
/** When each side's figures were first seen (epoch ms); null or absent: not known, the old order alone. */
export type Got = { a?: number | null; b?: number | null }
const WINDOWS = ['five_hour', 'seven_day'] as const

/** The five_hour and seven_day windows of a reading, the rest (a gateway's spend_limit) left out. Pure. */
export function windowsOf(u: RawUsage | null): ReadingWindow[] {
  return (u?.rateLimits ?? []).filter((r): r is ReadingWindow => (WINDOWS as readonly string[]).includes(r.kind) && Number.isFinite(r.percentUsed))
    .map((r) => ({ kind: r.kind, percentUsed: r.percentUsed, resetsAt: typeof r.resetsAt === 'string' || (typeof r.resetsAt === 'number' && Number.isFinite(r.resetsAt)) ? r.resetsAt : null }))
}
/** A stored reading as kept, or null. Pure. */
export function readingFrom(v: unknown): SharedReading | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const s = v as { v?: unknown; at?: unknown; limits?: unknown }
  if (s.v !== 1 || typeof s.at !== 'number' || !Number.isFinite(s.at) || !Array.isArray(s.limits)) return null
  const limits = windowsOf({ rateLimits: s.limits as RawUsage['rateLimits'], context: null, cost: null, startedAt: null })
  // (a kept 0 said "not known when", never a time: read as absent, so `at` stands in for it)
  const got = (v as { got?: unknown }).got
  return limits.length ? { v: 1, at: s.at, limits, ...(typeof got === 'number' && Number.isFinite(got) && got > 0 ? { got } : {}) } : null
}
const secsOf = (w: ReadingWindow): number | null => epochSecs(w.resetsAt)
/** One window against another: 1 newer, -1 older, 0 the same (core.js newer(): a later reset is newer; at the same
 *  reset, the more used one, as use only grows inside a window). Pure. */
export function windowOrder(a: ReadingWindow, b: ReadingWindow, got: Got = {}): number {
  const ra = secsOf(a), rb = secsOf(b)
  if (ra !== null && rb !== null && ra !== rb) return ra > rb ? 1 : -1
  if (typeof got.a === 'number' && typeof got.b === 'number' && got.a !== got.b && Math.abs(a.percentUsed - b.percentUsed) >= EARLY_RESET_DROP) {
    const later = got.a > got.b ? 1 : -1
    if (later === 1 ? a.percentUsed < b.percentUsed : b.percentUsed < a.percentUsed) return later
  }
  return a.percentUsed === b.percentUsed ? 0 : a.percentUsed > b.percentUsed ? 1 : -1
}
/** One reply's windows against another's: the week first, then the 5-hour (one that only one reply carries: the
 *  reply with it is newer while its reset is to come; past its reset, the reply that dropped it is). 1, -1 or 0. Pure. */
export function readingOrder(a: readonly ReadingWindow[], b: readonly ReadingWindow[], nowMs: number, got: Got = {}): number {
  for (const kind of ['seven_day', 'five_hour'] as const) {
    const x = a.find((w) => w.kind === kind), y = b.find((w) => w.kind === kind)
    if (x && y) {
      const c = windowOrder(x, y, got)
      if (c) return c
    } else if (x || y) {
      const one = (x ?? y)!, r = secsOf(one)
      const ahead = kind === 'seven_day' || r === null || r * 1000 > nowMs
      return (ahead ? !!x : !x) ? 1 : -1
    }
  }
  return 0
}
/** When this session's own reading was last confirmed by a reply: now while a turn runs, else its last turn's end
 *  (null: no turn in this process, so the reading, if any, is not known to be fresh). Pure. */
export function confirmedAt(live: Pick<Live, 'working' | 'lastTurnEnd'>, now: number): number | null {
  return live.working ? now : live.lastTurnEnd ?? null
}
/** The reading to keep in the store, or null for none: this session's when it is newer than the kept one, or as good
 *  and confirmed at least READING_EVERY_MS later. Pure. */
export function readingToKeep(mine: readonly ReadingWindow[], kept: SharedReading | null, at: number | null, now: number, got: number | null = null): SharedReading | null {
  if (!mine.length || at === null || at > now) return null
  // (a session's first look with no last turn does not know when it saw its figures (noteOwn's 0): no `got` is
  // kept then, and the others go by `at`; a kept 0 made every older figure look the later one)
  const made: SharedReading = { v: 1, at, limits: [...mine], ...(got ? { got } : {}) }
  if (!kept) return made
  // (a kept reading from an earlier version has no `got`: it was seen by its reply's time at the latest)
  const c = readingOrder(mine, kept.limits, now, { a: got, b: kept.got || kept.at })
  if (c > 0 || (c === 0 && at - kept.at >= READING_EVERY_MS)) return made
  return null
}
/** What the session draws from: its own reading, or the kept one in its place (with its windows' "seen" time, so Stale
 *  after counts from the reply that confirmed it). `from`: 'own', 'shared' or 'none'. Pure. */
export function withShared(u: RawUsage | null, kept: SharedReading | null, now: number, staleAfterMin: number, seen: { h5: number | null; week: number | null }, got: number | null = null): { usage: RawUsage | null; seen: { h5: number | null; week: number | null }; from: 'own' | 'shared' | 'none' } {
  const mine = windowsOf(u)
  const fresh = !!kept && now - kept.at < staleAfterMin * 60_000
  const take = !!kept && (mine.length ? readingOrder(kept.limits, mine, now, { a: kept.got || kept.at, b: got }) > 0 : fresh)
  if (!take) return { usage: u, seen, from: mine.length ? 'own' : 'none' }
  const rest = (u?.rateLimits ?? []).filter((r) => !(WINDOWS as readonly string[]).includes(r.kind))
  const usage: RawUsage = { rateLimits: [...kept!.limits.map((w) => ({ ...w })), ...rest], context: u?.context ?? null, cost: u?.cost ?? null, startedAt: u?.startedAt ?? null }
  const has = (k: string) => kept!.limits.some((w) => w.kind === k)
  // its own reading in this session stays as fresh as before (a newer one in its place); none of its own: the reply's time
  const s = mine.length ? seen : { h5: has('five_hour') ? kept!.at : null, week: has('seven_day') ? kept!.at : null }
  return { usage, seen: s, from: 'shared' }
}

/** The week's (and the 5-hour's) figure in the terminal's memory, which keeps the most used of a window too (core.js
 *  newer()): when the reading drawn is lower by EARLY_RESET_DROP or more in the same window, the reading has already
 *  been found the newer one here, so the memory's is put right before the terminal's rules see it. Pure. */
export function withEarlyReset(m: MemoryV1, u: RawUsage | null): MemoryV1 {
  const l = m.limits as unknown as Record<string, { pct: number; resets_at: number | null } | null | undefined> | null
  if (!l) return m
  let out: typeof l | null = null
  for (const w of windowsOf(u)) {
    const old = l[w.kind], r = secsOf(w)
    if (old && r !== null && old.resets_at === r && old.pct - w.percentUsed >= EARLY_RESET_DROP) out = { ...(out ?? l), [w.kind]: { pct: w.percentUsed, resets_at: r } }
  }
  return out ? ({ ...m, limits: out } as unknown as MemoryV1) : m
}
/** When this process first saw its own reading's figures. A first look (a start, a reload of the mod) cannot know: its
 *  last turn's end, when the reply that brought them had come at the latest; with none, long ago. */
let ownKey: string | null = null
let ownGot = 0
export function noteOwn(mine: readonly ReadingWindow[], live: Pick<Live, 'lastTurnEnd'>, now: number): number {
  const key = JSON.stringify(mine)
  if (key !== ownKey) {
    ownGot = ownKey === null && mine.length ? live.lastTurnEnd ?? 0 : now
    ownKey = key
  }
  return ownGot
}
/** A test, or a module's new life. */
export function resetOwn(): void {
  ownKey = null
  ownGot = 0
}

let readingNote = 'limits reading: not read yet'
/** Where this session's limits reading came from, in words for /hb status all. */
export function readingWords(): string {
  return readingNote
}
/** The kept reading read, this session's kept when it is the newer, and what to draw from (withShared). Never throws:
 *  a store that cannot be read or written leaves the session's own reading. */
export async function shareReading($: EngineInterface, u: RawUsage | null, live: Pick<Live, 'working' | 'lastTurnEnd'>, now: number, staleAfterMin: number): Promise<ReturnType<typeof withShared>> {
  const own = { h5: seen.h5, week: seen.week }
  let kept: SharedReading | null = null
  try {
    kept = readingFrom(await $.store.get(READING_KEY))
  } catch {
    readingNote = 'limits reading: this session\'s own (the store could not be read)'
    return { usage: u, seen: own, from: windowsOf(u).length ? 'own' : 'none' }
  }
  const mine = windowsOf(u), got = noteOwn(mine, live, now)
  const keep = readingToKeep(mine, kept, confirmedAt(live, now), now, got)
  if (keep) {
    try {
      await $.store.set(READING_KEY, keep)
      kept = keep
    } catch {
      // kept by the next refresh
    }
  }
  const r = withShared(u, kept, now, staleAfterMin, own, got)
  const ago = kept ? agoWords(Math.max(0, Math.floor((now - kept.at) / 60_000))) : ''
  readingNote = r.from === 'shared' ? `limits reading: another session's, from a reply ${ago} ago` : r.from === 'own' ? 'limits reading: this session\'s own' + (keep ? ' (kept for the other sessions)' : '')
    : `limits reading: none in this session${kept ? `; the kept one is from a reply ${ago} ago, older than Stale after` : ''}`
  return r
}

// ---------- the inputs and the memory ----------
/** From the Options: the cache time, Stale after (minutes; absent: the terminal's rule alone) and the world's seed
 *  (/hb seed; absent or null: the session's id). */
export type Settings = { cacheTtl: '5m' | '1h'; staleAfterMin?: number; seed?: string | null }

/** off: /hb off is set, so the usage refresh is not asked. */
export async function gatherInputs($: EngineInterface, live: Live, now: number, settings: Settings, off = false): Promise<RawInputs> {
  const paths = await pathsOf($)
  // (the account's reading, shared: shareReading)
  const shared = await shareReading($, await readUsage($, now), live, now, settings.staleAfterMin ?? 15)
  const usage = shared.usage
  const model = await $.session.model().catch(() => null)
  const sessionId = await $.session.id().catch(() => null)
  // the prompts he sent (prompts.ts): the app's count leaves out what he sends while Claude works, so the figure is
  // its count at this session's first look plus every prompt of his counted since
  const turns = await promptsSent($, sessionId, await $.session.turns().catch(() => null))
  const cwd = await $.session.cwd().catch(() => null)
  const version = await $.session.version().then((v) => v.version).catch(() => null)
  const settingsEffort = live.effort === null ? await readSettingsEffort($) : null
  const env = await readEnv($)
  const files = { limits: await readCached($, paths.limits, now), usage: await readCached($, paths.usage, now), config: await readCached($, paths.config, now) }
  // the Fable reading: an old usage.json asks the terminal for a new one, in the background (never awaited here),
  // never while Hungerbar is off
  if (off) usageRefreshOff()
  else maybeRefreshUsage($, now, paths.usage, { usageText: files.usage, configText: files.config, env, stamp: `${paths.cache}/${USAGE_STAMP}` })
  return {
    usage, model, turns, sessionId, cwd, version,
    effort: live.effort !== null ? { level: live.effort, guess: false } : settingsEffort !== null ? { level: settingsEffort, guess: true } : null,
    env,
    files,
    agents: await readAgents($, now),
    turn: { working: live.working, lastTurnEnd: live.lastTurnEnd, askedAt: live.askedAt, hit: live.hit, ttl: settings.cacheTtl, compactions: live.compactions },
    git: gitLast,
    seen: { ...shared.seen },
    permissionMode: live.mode,
    ...(settings.staleAfterMin !== undefined ? { staleAfterMin: settings.staleAfterMin } : {}),
    who: await readWho($),
    prText: await readPrText($, paths.cache, gitLast, now),
    ...(settings.seed ? { seed: settings.seed } : {}),
  }
}

export async function loadMemory($: EngineInterface): Promise<MemoryV1> {
  try {
    return memoryOf(await $.store.get(MEMORY_KEY))
  } catch {
    return emptyMemory()
  }
}

export async function saveMemory($: EngineInterface, m: MemoryV1): Promise<void> {
  try {
    await $.store.set(MEMORY_KEY, m)
  } catch {
    // the memory is a help: the next render rebuilds it
  }
}
