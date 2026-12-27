// The small Windows program behind the menu over the window (tools/overlay, C#): made once on this PC by the compiler
// Windows itself carries, started, spoken to one JSON object a line, and ended. This file knows no option and no page.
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

const back = (p: string) => p.replace(/\//g, '\\')
const slash = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')

// ---------- can it run here ----------
let isWindows = false
/** Why it could not be made or started on this PC (kept until the mod starts again), or null. */
let broken: string | null = null
export const overlayBroken = (): string | null => broken
export function setOverlayBroken(why: string | null): void {
  broken = why
}
/** The menu's key that another program on this PC has, or null. */
let keyTaken: string | null = null
export function setKeyTaken(key: string | null): void {
  keyTaken = key
}
/** What the Options pages need to know (look/screens.js OPTION_NEEDS overlay, and keyIsTaken). */
export const overlayFacts = (): { overlay: boolean; keyTaken?: string } => ({ overlay: isWindows && broken === null, ...(keyTaken ? { keyTaken } : {}) })

/** Is this a place for it: Windows, the session on this PC, no screen reader (a drawn menu says nothing to one). And is it
 *  now (`now`): nothing of Claude's waits for the person. Never throws. */
export async function overlayCan($: RunHost): Promise<{ can: boolean; now: boolean }> {
  try {
    const i = await $.session.info()
    isWindows = i.platform === 'windows' && i.isHosted !== true && i.isWorkspaceRemote !== true
    const can = isWindows && broken === null && i.isScreenReader !== true
    return { can, now: can && i.state?.status !== 'waiting' }
  } catch {
    isWindows = false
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

/** The program for these very sources, made now when this PC has none yet. Throws with plain words. */
export async function overlayProgram($: RunHost): Promise<string> {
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
  // (this also makes the folder)
  await $.fs.write(`${dir}/about.txt`, `The menu Hungerbar shows over Claude's window, made on this PC from the files in the mod's folder tools/overlay.\nThis folder can be deleted: it is made again when needed.\n`)
  // made under a name of its own, then put in place in one step: two sessions may do this at once
  const made = `${dir}/making-${crypto.randomUUID().slice(0, 8)}.exe`
  const r = await $.process.run(compileArgv(csc, from, made), { timeoutMs: COMPILE_MS, cwd: back(dir) })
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

// ---------- speaking with it ----------
/** One line from the program. */
export type OverlayLine = { t: string; page?: string; id?: string; i?: number; right?: boolean; step?: number; why?: string; from?: string; ms?: number; sinceStart?: number; keys?: boolean; rows?: string; item?: string; text?: string; key?: string; name?: string; mine?: boolean }

/** Starts it. Its folder is its own: the project's is not held by it. */
export async function startProgram($: RunHost, exe: string): Promise<Child> {
  return (await $.process.open({ argv: [back(exe)], cwd: back(exe.slice(0, exe.lastIndexOf('/'))) })).token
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
