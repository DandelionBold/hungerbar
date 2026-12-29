// The one step GNOME asks for (Ubuntu, Fedora and others): there only an extension of the desktop may put a window over
// another program's, or wait for a key. This writes Hungerbar's own small one (tools/menu/gnome.js) into the person's
// folder and turns it on, when they press "Set Up" or type /hb setup, and never by itself; the same button, or
// /hb setup remove, takes it out again. GNOME reads new extensions when the person logs in, so they log out and in once.
// Everything here takes the engine's `$` by shape only.
import { isOnThisPc, menuAddon, overlayBroken, overlayCan, overlayProgram, setAddon, setOverlayBroken, systemName } from './overlay-run.ts'
import type { RunHost } from './overlay-run.ts'

export const ADDON = 'hungerbar@dandelionbold.github.io'
const slash = (p: string) => p.replace(/\/+$/, '')
const RUN_MS = 15_000

/** GNOME's version as `gnome-shell --version` says it; 0 when it does not. */
export const shellVersion = (said: string): number => Number(/GNOME Shell (\d+)/i.exec(said)?.[1] ?? 0)
/** The extension for this GNOME: from 45 on they are written another way than before. */
export function addonFiles(body: string, version: number): { 'metadata.json': string; 'extension.js': string } {
  const modern = version >= 45
  const head = modern
    ? "import Gio from 'gi://Gio';\nimport GLib from 'gi://GLib';\nimport Meta from 'gi://Meta';\nimport Shell from 'gi://Shell';\nimport * as Main from 'resource:///org/gnome/shell/ui/main.js';\n"
    : 'const { Gio, GLib, Meta, Shell } = imports.gi;\nconst Main = imports.ui.main;\n'
  const tail = modern
    ? '\nexport default class Hungerbar {\n    enable() { turnOn(); }\n    disable() { turnOff(); }\n}\n'
    : '\nfunction init() { return { enable: turnOn, disable: turnOff }; }\n'
  return {
    'metadata.json': `${JSON.stringify({ uuid: ADDON, name: 'Hungerbar menu', description: "Puts Hungerbar's menu over Claude's window, and opens it with its key while that window is in front.", url: 'https://github.com/DandelionBold/hungerbar', 'shell-version': [String(version)] }, null, 2)}\n`,
    'extension.js': `${head}${body}${tail}`,
  }
}
/** GNOME's list of extensions ("['a', 'b']", or "@as []") with this one in it, or without. */
export function listWith(said: string, on: boolean): string {
  const all = [...said.matchAll(/'([^']*)'/g)].map((m) => m[1]!).filter((x) => x !== ADDON)
  if (on) all.push(ADDON)
  return all.length ? `[${all.map((x) => `'${x}'`).join(', ')}]` : '@as []'
}

async function folder($: RunHost): Promise<string> {
  const home = slash((await $.env.get('HOME')) ?? ''), data = slash((await $.env.get('XDG_DATA_HOME'))?.trim() ?? '')
  if (!data && !home) throw new Error('no home folder')
  return `${data || `${home}/.local/share`}/gnome-shell/extensions/${ADDON}`
}
async function run($: RunHost, argv: string[]): Promise<string> {
  const r = await $.process.run(argv, { timeoutMs: RUN_MS })
  if (r.exitCode !== 0) throw new Error(`${r.stderr}${r.stdout}`.trim().slice(0, 160) || `${argv[0]} said no`)
  return r.stdout
}
const LIST = ['org.gnome.shell', 'enabled-extensions']
async function turn($: RunHost, on: boolean): Promise<void> {
  await run($, ['gsettings', 'set', ...LIST, listWith(await run($, ['gsettings', 'get', ...LIST]), on)])
}

async function write($: RunHost): Promise<void> {
  const version = shellVersion(await run($, ['gnome-shell', '--version']))
  if (version < 42) throw new Error('it needs GNOME 42 or newer')
  const dir = await folder($)
  for (const [name, text] of Object.entries(addonFiles(await $.fs.read(`${slash($.plugin.root)}/tools/menu/gnome.js`), version))) {
    const at = `${dir}/${name}`
    if (!(await $.fs.exists(at)) || (await $.fs.read(at)) !== text) await $.fs.write(at, text)
  }
}
/** Puts it in and turns it on. Throws with plain words. */
export async function addAddon($: RunHost): Promise<void> {
  await write($)
  await turn($, true)
}
/** Turns it off and takes its two files away, and their folder. */
export async function dropAddon($: RunHost): Promise<void> {
  await turn($, false)
  const dir = await folder($)
  for (const name of ['extension.js', 'metadata.json']) if (await $.fs.exists(`${dir}/${name}`)) await $.fs.remove(`${dir}/${name}`)
  // (never with a file in it that is not ours)
  await $.fs.remove(dir).catch(() => undefined)
}
/** A newer Hungerbar, or a newer GNOME, brings a newer one: it is there from the next login. Only where it was set up.
 *  Never throws. */
export async function freshAddon($: RunHost): Promise<void> {
  try {
    if (await $.fs.exists(`${await folder($)}/extension.js`)) await write($)
  } catch {
    // the one that is there goes on
  }
}
/** Was the step done on this PC? It asks nothing of GNOME, so it can say so before the menu's program ever ran. Never
 *  throws. */
export async function addonThere($: RunHost): Promise<boolean> {
  try {
    return systemName() === 'linux' && /GNOME/i.test((await $.env.get('XDG_CURRENT_DESKTOP')) ?? '') && (await $.fs.exists(`${await folder($)}/extension.js`))
  } catch {
    return false
  }
}
/** The step done, or undone (`out`), and what to say of it in plain words. Never throws. */
export async function addonStep($: RunHost, out: boolean): Promise<{ done: boolean; title: string; text: string }> {
  try {
    await (out ? dropAddon($) : addAddon($))
    // (taken out, it can be put in again at once: the button says so)
    if (out && menuAddon() === 'in') setAddon('ask')
    return { done: true, title: out ? 'Taken out' : 'Almost there', text: 'Log out and in once' }
  } catch (e) {
    return { done: false, title: 'That did not work', text: String((e as Error)?.message ?? e).slice(0, 120) }
  }
}
/** /hb setup and /hb setup remove, wherever the menu opens. */
export async function setupWords($: RunHost, tail: string): Promise<string> {
  const word = tail.trim().toLowerCase()
  if (word && word !== 'remove') return 'hb: /hb setup, or /hb setup remove'
  await overlayCan($)
  if (systemName() !== 'linux' || !isOnThisPc()) return 'hb: nothing to set up here. /hb opens the menu, and so does its key (Options, Controls, Open Menu).'
  if (word) {
    const r = await addonStep($, true)
    return r.done ? "hb: Hungerbar's GNOME extension is out. Log out of your computer and in once, and nothing of it is left." : `hb: that did not work: ${r.text}`
  }
  try {
    await overlayProgram($)
  } catch (e) {
    return `hb: the menu cannot be over Claude yet: ${String((e as Error)?.message ?? e)}. Then type /hb setup again.`
  }
  // (what it lacked when it was last started is there now)
  if (overlayBroken()) setOverlayBroken(null)
  if (!/GNOME/i.test((await $.env.get('XDG_CURRENT_DESKTOP')) ?? '')) return 'hb: nothing to set up here. Only GNOME (Ubuntu, Fedora and others) asks for this step.'
  if (menuAddon() === 'in') return 'hb: it is set up already. The menu\'s key opens it over Claude; /hb setup remove takes it out.'
  const r = await addonStep($, false)
  return r.done ? 'hb: almost there. Log out of your computer and in once: GNOME reads new extensions only then. After that the key (Alt+E at first) opens the menu over Claude.' : `hb: that did not work: ${r.text}`
}
