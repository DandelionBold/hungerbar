// The small program behind the menu over the window: started, spoken to one JSON object a line, and ended. Each system has
// its own, and they say the same lines. Windows: tools/overlay (C#), made once on this PC by the compiler Windows itself
// carries. A Mac: tools/menu/mac.m, made once by Apple's compiler. Linux: tools/menu/linux.js, run by the desktop's own
// JavaScript (gjs), nothing made. On the last two the menu itself is tools/menu/menu.js. This file knows no option and no page.
// Everything here takes the engine's `$` by shape only.
import type { Child, ChildPiece } from 'claude-code'

import { hungerbarCacheDir } from './cache-dir.ts'

export type RunHost = {
  env: { get: (name: string) => Promise<string | undefined> }
  fs: {
    read: (path: string) => Promise<string>; write: (path: string, text: string) => Promise<void>; exists: (path: string) => Promise<boolean>
    rename: (from: string, to: string) => Promise<void>; remove: (path: string) => Promise<void>
  }
  process: {
    run: (argv: readonly string[], init?: { timeoutMs?: number; cwd?: string }) => Promise<{ exitCode: number; stdout: string; stderr: string }>
    open: (request: { argv: readonly string[]; cwd?: string }) => Promise<{ token: Child }>
    send: (args: { token: Child; text: string }) => Promise<void>
    read: (args: { token: Child }) => Promise<ChildPiece>
    close: (args: { token: Child }) => Promise<void>
  }
  session: { info: () => Promise<{ platform?: string; isHosted?: boolean; isScreenReader?: boolean; isWorkspaceRemote?: boolean; state?: { status: string } }> }
  plugin: { root: string }
}

/** The program's files, in tools/overlay. The manifest says it asks for no rights and draws in the screen's own pixels. */
export const OVERLAY_SOURCES = ['Program.cs', 'Loop.cs', 'Key.cs', 'Board.cs', 'Menu.cs', 'Game.cs', 'Credits.cs', 'Update.cs', 'Snow.cs', 'Screens.cs', 'Canvas.cs', 'Native.cs', 'Json.cs'] as const
export const OVERLAY_MANIFEST = 'app.manifest'
export const OVERLAY_EXE = 'hungerbar-menu.exe'
const COMPILE_MS = 60_000
const SYSTEMS: ReadonlySet<string> = new Set(['windows', 'macos', 'linux'])
/** How it is started: its command line, and the folder it starts in. */
export type Program = { argv: string[]; cwd: string }

const back = (p: string) => p.replace(/\//g, '\\')
const slash = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')

// ---------- can it run here ----------
/** The session is on this very computer, and its system is one the menu has a program for. */
let isHere = false
export const isOnThisPc = (): boolean => isHere
/** The system the session runs on, as the app names it ('windows', 'macos', 'linux'); empty until it has said. */
let system = ''
export const systemName = (): string => system
/** Why it could not be made or started on this PC (kept until the mod starts again), or null. */
let broken: string | null = null
export const overlayBroken = (): string | null => broken
/** Over the window is wanted and its program cannot be there (it could not be made or started, or it is another system):
 *  the menus then ask the app itself for its whole window. The app has the last word: where it has no such place, or the
 *  person did not ask, they open beside the chat. */
export const wantsWholeWindow = (menus: string): boolean => menus === 'window' && system !== '' && (!isHere || broken !== null)
export function setOverlayBroken(why: string | null): void {
  broken = why
}
/** The menu's key that another program on this PC has, or null. */
let keyTaken: string | null = null
export function setKeyTaken(key: string | null): void {
  keyTaken = key
}
/** Linux: 'ask' where GNOME's extension would put the menu over the window and give it its key, 'in' where it does.
 *  A Mac: the key it really has, where macOS refuses the one that was picked. */
let addon: 'ask' | 'in' | null = null
let keyInstead: string | null = null
export function setAddon(a: typeof addon): void {
  addon = a
}
export const menuAddon = (): typeof addon => addon
export function setKeyInstead(key: string | null): void {
  keyInstead = key
}
/** What the Options pages need to know (look/screens.js OPTION_NEEDS overlay, and keyIsTaken). */
export const overlayFacts = (): { overlay: boolean; keyTaken?: string; menuAddon?: 'ask' | 'in'; keyInstead?: string } => ({ ...(addon ? { menuAddon: addon } : {}), ...(keyInstead ? { keyInstead } : {}), overlay: isHere && broken === null, ...(keyTaken ? { keyTaken } : {}) })

/** Is this a place for it: a system it has a program for, the session on this PC, no screen reader (a drawn menu says nothing to one). And is it
 *  now (`now`): nothing of Claude's waits for the person. Never throws. */
export async function overlayCan($: RunHost): Promise<{ can: boolean; now: boolean }> {
  try {
    const i = await $.session.info()
    system = i.platform ?? ''
    isHere = SYSTEMS.has(system) && i.isHosted !== true && i.isWorkspaceRemote !== true
    const can = isHere && broken === null && i.isScreenReader !== true
    return { can, now: can && i.state?.status !== 'waiting' }
  } catch {
    isHere = false
    return { can: false, now: false }
  }
}
export async function overlayHere($: RunHost): Promise<boolean> {
  return (await overlayCan($)).now
}

// ---------- making it ----------
/** The compiler's command line. `/noconfig`: only the two libraries named here. */
export function compileArgv(csc: string, from: string, out: string): string[] {
  return [csc, '/nologo', '/noconfig', '/target:winexe', '/optimize+', '/platform:anycpu', `/out:${back(out)}`, `/win32manifest:${back(`${from}/${OVERLAY_MANIFEST}`)}`, '/r:System.dll', ...OVERLAY_SOURCES.map((f) => back(`${from}/${f}`))]
}

async function digest(text: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return [...d.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** The program for the system this runs on, made now where one has to be. Throws with plain words. */
export async function overlayProgram($: RunHost): Promise<Program> {
  if (system === 'linux') return linuxProgram($)
  const exe = system === 'macos' ? await macProgram($) : await windowsProgram($)
  const cwd = exe.slice(0, exe.lastIndexOf('/'))
  return system === 'macos' ? { argv: [exe, `${slash($.plugin.root)}/${MENU}/menu.js`], cwd } : { argv: [back(exe)], cwd: back(cwd) }
}

/** The files of the menu on Linux and on a Mac. */
export const MENU = 'tools/menu'
/** Where a Linux keeps its desktop's JavaScript: GNOME's, and Linux Mint's own copy of it. */
export const GJS: readonly string[] = ['gjs', 'cjs'].flatMap((n) => ['/usr/bin', '/usr/local/bin', '/run/current-system/sw/bin'].map((d) => `${d}/${n}`))
async function linuxProgram($: RunHost): Promise<Program> {
  for (const at of GJS) if (await $.fs.exists(at)) return { argv: [at, `${slash($.plugin.root)}/${MENU}/linux.js`], cwd: `${slash($.plugin.root)}/${MENU}` }
  throw new Error('it needs gjs, which this Linux does not have yet (on Ubuntu, Debian and Mint: sudo apt install gjs gir1.2-gtk-3.0)')
}

/** Apple's compiler comes with its Command Line Tools, as git does. They are only looked for: asking for the compiler
 *  itself on a Mac without them would open Apple's window that offers to install them. */
export const macArgv = (from: string, out: string): string[] => ['/usr/bin/clang', '-fobjc-arc', '-O2', '-w', '-framework', 'Cocoa', '-framework', 'Carbon', '-framework', 'JavaScriptCore', from, '-o', out]
async function macProgram($: RunHost): Promise<string> {
  const from = `${slash($.plugin.root)}/${MENU}/mac.m`
  const dir = `${await hungerbarCacheDir($)}/overlay/${await digest(await $.fs.read(from))}`, exe = `${dir}/hungerbar-menu`
  if (await $.fs.exists(exe)) return exe
  const tools = await $.process.run(['/usr/bin/xcode-select', '-p'], { timeoutMs: COMPILE_MS }).catch(() => null)
  if (tools?.exitCode !== 0) throw new Error("it needs Apple's Command Line Tools, which this Mac does not have yet (type in Terminal: xcode-select --install)")
  return makeIt($, dir, exe, '', (made) => macArgv(from, made))
}

/** Made under a name of its own, then put in place in one step: two sessions may do this at once. */
async function makeIt($: RunHost, dir: string, exe: string, ending: string, argv: (made: string) => string[], cwd = dir): Promise<string> {
  // (this also makes the folder)
  await $.fs.write(`${dir}/about.txt`, `The menu Hungerbar shows over Claude's window, made on this PC from the files in the mod's folder tools.\nThis folder can be deleted: it is made again when needed.\n`)
  const made = `${dir}/making-${crypto.randomUUID().slice(0, 8)}${ending}`
  const r = await $.process.run(argv(made), { timeoutMs: COMPILE_MS, cwd })
  if (r.exitCode !== 0) throw new Error(`the compiler said no: ${`${r.stdout}${r.stderr}`.trim().slice(0, 160)}`)
  try {
    await $.fs.rename(made, exe)
  } catch (e) {
    if (!(await $.fs.exists(exe))) throw e
    // another session's was first, and runs already
    await $.fs.remove(made).catch(() => undefined)
  }
  return exe
}

async function windowsProgram($: RunHost): Promise<string> {
  const from = `${slash($.plugin.root)}/tools/overlay`
  const texts = await Promise.all([...OVERLAY_SOURCES, OVERLAY_MANIFEST].map((f) => $.fs.read(`${from}/${f}`)))
  const dir = `${await hungerbarCacheDir($)}/overlay/${await digest(texts.join('\0'))}`
  const exe = `${dir}/${OVERLAY_EXE}`
  if (await $.fs.exists(exe)) return exe
  const windir = slash((await $.env.get('SystemRoot')) ?? (await $.env.get('windir')) ?? 'C:/Windows')
  let csc = ''
  for (const bits of ['Framework64', 'Framework']) {
    const at = `${windir}/Microsoft.NET/${bits}/v4.0.30319/csc.exe`
    if (!csc && (await $.fs.exists(at))) csc = back(at)
  }
  if (!csc) throw new Error('this Windows has no compiler')
  return makeIt($, dir, exe, '.exe', (made) => compileArgv(csc, from, made), back(dir))
}

// ---------- speaking with it ----------
/** One line from the program. */
export type OverlayLine = { t: string; page?: string; id?: string; i?: number; right?: boolean; step?: number; why?: string; from?: string; ms?: number; sinceStart?: number; keys?: boolean; rows?: string; item?: string; text?: string; key?: string; name?: string; mine?: boolean; kind?: string; addon?: boolean }

/** Starts it. Its folder is its own: the project's is not held by it. */
export async function startProgram($: RunHost, p: Program): Promise<Child> {
  return (await $.process.open(p)).token
}

/** Says these to it, in this order. False when it is gone. Never throws. */
export async function tellProgram($: RunHost, token: Child, lines: readonly object[]): Promise<boolean> {
  if (!lines.length) return true
  try {
    await $.process.send({ token, text: `${lines.map((l) => JSON.stringify(l)).join('\n')}\n` })
    return true
  } catch {
    return false
  }
}

/** Ends it. Never throws. */
export async function endProgram($: RunHost, token: Child): Promise<void> {
  try {
    await $.process.close({ token })
  } catch {
    // it had ended
  }
}

/** The lines in a piece of its output, and what is left of a line not finished yet. A slider's steps that a later one
 *  of the same slider overtook are left out. Pure. */
export function takeLines(text: string): { lines: OverlayLine[]; rest: string } {
  const parts = text.split('\n'), rest = parts.pop() ?? ''
  const lines: OverlayLine[] = []
  for (const p of parts) {
    try {
      const m = JSON.parse(p) as OverlayLine | null
      if (m && typeof m.t === 'string') lines.push(m)
    } catch {
      // not a line of ours
    }
  }
  return { lines: lines.filter((m, i) => m.t !== 'slide' || lines[i + 1]?.t !== 'slide' || lines[i + 1]?.id !== m.id), rest }
}

/** Reads the program until it ends, handing on each line, one after another. Never throws. */
export async function hearProgram($: RunHost, token: Child, on: (m: OverlayLine) => Promise<void>): Promise<void> {
  let rest = ''
  try {
    for (;;) {
      const p = await $.process.read({ token })
      if ('exit' in p) return
      if (p.stream !== 'stdout' || !('text' in p)) continue
      const got = takeLines(rest + p.text)
      rest = got.rest
      for (const m of got.lines) await on(m).catch(() => undefined)
    }
  } catch {
    // it ended, or the mod is being unloaded
  }
}
