// The one step GNOME asks for (Ubuntu, Fedora and others): there only an extension of the desktop may put a window over
// another program's, or wait for a key. This writes Hungerbar's own small one (tools/menu/gnome.js) into the person's
// folder and turns it on, when they press "Set up" and never by itself; the same button takes it out again. GNOME reads new
// extensions when the person logs in, so they log out and in once.
// Everything here takes the engine's `$` by shape only.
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
/** Turns it off and takes its two files away. */
export async function dropAddon($: RunHost): Promise<void> {
  await turn($, false)
  const dir = await folder($)
  for (const name of ['extension.js', 'metadata.json']) if (await $.fs.exists(`${dir}/${name}`)) await $.fs.remove(`${dir}/${name}`)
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
