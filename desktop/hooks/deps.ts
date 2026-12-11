// What register.tsx hands the Screens part (screens/index.tsx registerScreens) and the Theme part (sites/extras.tsx
// registerExtras): the Deps object, built once per register(), and the same functions as this file's exports.
//
// THE VALIDATOR'S RULE: `$` may be passed only to a top-level function the scan can see (one of this plugin's files,
// imported by name). `deps.readOptions($)` is refused ("$ itself is passed as an argument"). So a hook in those parts
// calls the functions that take `$` as imports: `import { readOptions } from '../deps.ts'`, then `readOptions($)`;
// the Deps object carries them too, typed, as the one list of what is offered, and its other members (version, panes,
// userConfig, textures.facts, look) are used from the object freely.
//
// Every reader reads its atom, so a drawing that calls one subscribes to it: a later change of that atom draws it again.
// An atom is read only in the file that declares it (the validator's other rule): they are declared here, with the
// same keys and shape tags as register.tsx's, state.ts's and the sites'.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { HbDemo, HbEvents, HudView, HudViewExtra, Live } from '../types'
import { applyDemo } from './demo.ts'
import { allHeld, heldRead, heldWrote } from './held.ts'
import * as DemoData from './look/demo.js'
import * as Hud from './look/hud.js'
import * as K from './look/kit.js'
import * as Colors from './look/make-colors.js'
import * as Screens from './look/screens.js'
import * as States from './look/states.js'
import * as Theme from './look/theme.js'
import { defaultsFrom, followStore, unreadWords, saveOptions as keepOptions, textureChoices } from './options.ts'
import type { OptionFacts, Options } from './options.ts'
import { armOneShot, clearPointer, keepSkyGlide, noteWindow as bandNoteWindow, redrawStaleSky, windowInputs as bandWindowInputs } from './sites/band.tsx'
import { titleAhead } from './sites/title.tsx'
import type { WindowDrawn } from './sites/band.tsx'
import { closeWidget, openWidget, syncWidget, wantsWidget } from './sites/widget.tsx'
import type { Opened } from './sites/widget.tsx'
import { EVENTS0, LIVE0, refreshHud, setSettings } from './state.ts'
import { TOAST_MS } from './events.ts'
import { probeFacts } from './sites/probe.ts'
import { overlayFacts } from './overlay-run.ts'
import { drawWarm as texDrawWarm, importTextures, loadTextures, packFacts, TEX0 } from './textures.ts'
import type { ImportResult, TexState } from './textures.ts'

/** The mod's version (plugin.json's). */
export const VERSION = '1.9.0'

/** The panes the mod opens, by id: the Game Menu (/hb), Options (/hb options), the corner widget (the scoreboard).
 *  A Pane hook's matcher spells the id as a literal ('hb-menu'), so the validator can read it. */
export const PANES = { menu: 'hb-menu', options: 'hb-options', widget: 'hb-widget' } as const

export type { Opened }

const OPT0: Options = defaultsFrom()
const hudA = atom({ plugin: 'hungerbar', key: 'hud' } as const, null, { shape: 'hud-4' })
const extraA = atom({ plugin: 'hungerbar', key: 'extra' } as const, null, { shape: 'extra-2' })
const eventsA = atom({ plugin: 'hungerbar', key: 'events' } as const, EVENTS0, { shape: 'events-1' })
const liveA = atom({ plugin: 'hungerbar', key: 'live' } as const, LIVE0, { shape: 'live-5' })
const demoA = atom({ plugin: 'hungerbar', key: 'demo' } as const, null, { shape: 'demo-2' })
const offA = atom({ plugin: 'hungerbar', key: 'off' } as const, false)
const optionsA = atom({ plugin: 'hungerbar', key: 'options' } as const, OPT0, { shape: 'options-9' })
const texA = atom({ plugin: 'hungerbar', key: 'textures' } as const, TEX0, { shape: 'tex-1' })

// ---------- the install options ----------
let userConfig: Readonly<Record<string, unknown>> = {}
/** register() hands over the install options it was given (the starting values of Options). */
export function setUserConfig(o: Readonly<Record<string, unknown>>): void {
  userConfig = { ...o }
}
export const getUserConfig = (): Readonly<Record<string, unknown>> => userConfig
/** The refresh's settings from the options (the cache time). */
/** What the Options pages need to know of this PC: the pack (textures.ts) and the probe's answers (sites/probe.ts). */
export function optionFacts(): OptionFacts {
  return { ...packFacts(), ...probeFacts(), ...overlayFacts() }
}
export const cacheOf = (o: Options) => ({ cacheTtl: o.cacheTime === 60 ? ('1h' as const) : ('5m' as const), staleAfterMin: o.staleAfter, seed: o.worldSeed })

// ---------- readers ----------
/** The live view, null before the first reading. */
export async function readHud($: EngineInterface): Promise<HudView | null> {
  return read($, hudA)
}
/** The view the band draws: a demo's in place of the live one while /hb demo is on. */
export async function readShown($: EngineInterface): Promise<HudView | null> {
  const view = await read($, hudA)
  return view ? applyDemo(view, await read($, demoA)) : null
}
/** What the view cannot carry (bubbles, the bed, git state). */
export async function readExtra($: EngineInterface): Promise<HudViewExtra | null> {
  return read($, extraA)
}
/** The person's options, every key present. */
export async function readOptions($: EngineInterface): Promise<Options> {
  return { ...OPT0, ...(await read($, optionsA)) }
}
/** The pack in use: none, loaded (its label and count) or error. */
export async function readTextures($: EngineInterface): Promise<TexState> {
  return read($, texA)
}
/** The one-shots: moments, the action bar's line, the toasts (events.ts eventOpts turns them into look options). */
export async function readEvents($: EngineInterface): Promise<HbEvents> {
  return read($, eventsA)
}
/** What the turn events saw: working, the last turn's end, the cache hit, compactions, effort, mode. */
export async function readLive($: EngineInterface): Promise<Live> {
  return { ...LIVE0, ...(await read($, liveA)) }
}
/** The demo on, or null. */
export async function readDemo($: EngineInterface): Promise<HbDemo | null> {
  return read($, demoA)
}
/** /hb off: the mod draws nothing (the Theme part takes its look away too). */
export async function isOff($: EngineInterface): Promise<boolean> {
  return read($, offA)
}
// ---------- the same readers for a drawing, from memory once held (held.ts) ----------
// Each answers from memory once the atom has been read once (a write that changes it draws everything again, held.ts):
// no wait on the host. Before that, the read to await.
/** /hb off, for a drawing. */
export function offNow($: EngineInterface): boolean | Promise<boolean> {
  return heldRead(offA, () => read($, offA))
}
/** The person's options, every key present, for a drawing. */
export function optionsNow($: EngineInterface): Options | Promise<Options> {
  const o = heldRead(optionsA, () => read($, optionsA))
  return o instanceof Promise ? o.then((v) => ({ ...OPT0, ...v })) : { ...OPT0, ...o }
}
/** The pack in use, for a drawing. */
export function texturesNow($: EngineInterface): TexState | Promise<TexState> {
  return heldRead(texA, () => read($, texA))
}
/** The view the band draws (a demo's in its place), for a drawing. */
export function shownNow($: EngineInterface): HudView | null | Promise<HudView | null> {
  const asked = [heldRead(hudA, () => read($, hudA)), heldRead(demoA, () => read($, demoA))] as const
  const shown = ([view, demo]: readonly [HudView | null, HbDemo | null]): HudView | null => (view ? applyDemo(view, demo) : null)
  return allHeld(asked) ? shown(asked as readonly [HudView | null, HbDemo | null]) : Promise.all(asked).then(shown)
}
/** a picture through the pack, drawn with our own drawings until the pack is warm, which is then worked out
 *  off the drawing (textures.ts drawWarm). */
export function drawWarm<T>($: EngineInterface, f: () => T): T {
  return texDrawWarm($, f)
}
/** What the world behind the chat is drawn from (sites/band.tsx windowInputs: the band's atoms), or null with /hb
 *  off. */
export async function windowInputs($: EngineInterface): ReturnType<typeof bandWindowInputs> {
  return bandWindowInputs($)
}
/** The world behind the chat was drawn, or not (sites/band.tsx noteWindow: its places, what he holds, the band
 *  HUD-only). Never throws. */
export async function noteWindow($: EngineInterface, w: WindowDrawn | null, viewport: Parameters<typeof bandNoteWindow>[2], note: boolean, now: number, why?: string, session?: string | null): Promise<void> {
  await bandNoteWindow($, w, viewport, note, now, why, session)
}

// ---------- actions ----------
/** The last few notes, for /hb status. */
const noted: string[] = []
export const notes = (): readonly string[] => noted
/** A line for the debug log (the last few show in /hb status). Never throws. */
export function note($: EngineInterface, text: string): void {
  noted.push(text)
  if (noted.length > 8) noted.shift()
  try {
    $.ui.log(`hungerbar: ${text}`, { to: 'debug' })
  } catch {
    // the note is kept for /hb status
  }
}

/** Reads everything again (folding into one that runs), keeps the widget's seat, then arms the one-shot timer. First
 *   the options another session kept, if they changed. Never throws. */
export async function refresh($: EngineInterface): Promise<void> {
  await followOptions($)
  await refreshHud($)
  try {
    if (await wantsWidget($)) await syncWidget($)
  } catch {
    // the widget keeps its last seat
  }
  await armOneShot($)
  await titleAhead($)
  // (a picture whose sky moves, 10 minutes old, drawn again: band.tsx redrawStaleSky)
  await redrawStaleSky($)
  // (the sky's glide kept in the store, off the drawing: a reload goes on with it)
  await keepSkyGlide($)
}

/** Opens (or shows again) a pane of the mod: `title` on its tab, `placement: 'widget'` to start as the desktop app's
 *  small form. Asked by the person's command or press, it is placed at any width. Never throws. */
export async function openPane($: EngineInterface, id: string, title: string, placement?: 'widget'): Promise<Opened> {
  try {
    const r = await $.ui.open(placement ? { id, title, placement } : { id, title })
    return r.isPlaced ? { placed: true } : { placed: false, reason: r.reason }
  } catch (e) {
    return { placed: false, reason: String((e as Error)?.message ?? e) }
  }
}

/** Keeps changed options: the texture choices first (so the redraw the atom causes draws them), the cache time, then
 *  the store and the atom (each only on a change), then the widget when Place moved. False when the store refused.
 *  Never throws. Call it from a press or a command, never while drawing. */
export async function saveOptions($: EngineInterface, o: Options): Promise<boolean> {
  try {
    const before = await readOptions($)
    await loadTextures($, o)
    setSettings(cacheOf(o))
    const ok = await keepOptions($, o)
    // the band hidden, given to the corner widget, or Hover and click off: no tooltip is left to come back
    if (o.hidden || o.place === 'corner' || o.pointer !== 'on') await clearPointer($)
    if (before.place !== o.place) {
      if (o.place === 'band') await closeWidget($)
      else if (before.place === 'band' && !(await read($, offA))) await openWidget($)
    }
    return ok
  } catch {
    return false
  }
}

/** how often a session reads the store for the options another session kept (the 5 s timer and every
 *  refresh call it; a burst of refreshes reads it once). */
export const FOLLOW_EVERY_MS = 4_000
let followAt = -Infinity
/** The pack's part of the options: the set and the names drawn as ours. */
const texKey = (o: Options): string => `${o.textureSet}|${textureChoices(o).join(',')}`

/**
 * a change of Options made in another session reaches this one. Sessions are processes of their own: each
 * has its own atoms, and the store alone is shared. At most every FOLLOW_EVERY_MS, off the drawing: the store's options
 * are read, and only when they differ from what this session last read or wrote there does this session take them,
 * as saveOptions does for a press but without writing the store: the pack's choices, the cache time, the atom (every
 * site draws again, the theme follows), the pointer, the widget. True when they were taken. Never throws.
 */
export async function followOptions($: EngineInterface): Promise<boolean> {
  try {
    const now = await $.clock.now()
    if (now - followAt < FOLLOW_EVERY_MS) return false
    followAt = now
    const before = await readOptions($)
    const wasUnread = unreadWords() !== null
    const o = await followStore($, userConfig, async (next) => {
      if (texKey(next) !== texKey(before)) await loadTextures($, next)
      setSettings(cacheOf(next))
    })
    if (!o) return false
    note($, wasUnread ? 'options: read from the store at last (it could not be read at the start)' : 'options: taken from the store (another session changed them)')
    if (o.hidden || o.place === 'corner' || o.pointer !== 'on') await clearPointer($)
    if (before.place !== o.place) {
      if (o.place === 'band') await closeWidget($)
      else if (before.place === 'band' && !(await read($, offA))) await openWidget($)
    }
    return true
  } catch {
    return false
  }
}
/** Lets the next followOptions read the store at once (a test, or a module reload, starts clean). */
export function resetFollow(): void {
  followAt = -Infinity
}

/** /hb textures import: runs the importer on the person's own game, reloads the pack and the options. Never throws. */
export async function importFrom($: EngineInterface, from: string, extra: string | null = null): Promise<ImportResult> {
  const r = await importTextures($, from, extra, userConfig)
  if (r.options) setSettings(cacheOf(r.options))
  // (the game's plain system toast says so in the band)
  if (r.ok) await noticeToast($, 'Pictures imported', `${r.state.count} from your game`)
  note($, `textures import ${r.ok ? 'done' : 'not done'}: ${r.message}`)
  return r
}

/** one of the mod's own notices as the game's plain system toast (icon 'system': look/hud.js draws
 *  kit.js systemToast), queued after any toast showing, as the band's toasts are (events.ts). Never throws. */
export async function noticeToast($: EngineInterface, title: string, text: string): Promise<void> {
  try {
    const now = await $.clock.now()
    heldWrote($, eventsA, await update($, eventsA, (ev): HbEvents => {
      const e = { ...EVENTS0, ...ev }
      const last = e.toasts[e.toasts.length - 1]
      const t0 = last ? Math.max(now, last.t0 + TOAST_MS) : now
      return { ...e, toasts: [...e.toasts.filter((t) => t.t0 + TOAST_MS > now), { title, text, icon: 'system', t0 }] }
    }))
    await armOneShot($)
  } catch {
    // the notice is said in the command's answer anyway
  }
}

// ---------- the object ----------
export type Deps = {
  /** The mod's version, "1.9.0". */
  version: string
  /** The pane ids (PANES). */
  panes: typeof PANES
  /** The install options register() was given (the starting values of Options). */
  userConfig: Readonly<Record<string, unknown>>
  // readers (call the imports of the same names: `$` goes only to a function the validator can see)
  readHud: typeof readHud
  readShown: typeof readShown
  readExtra: typeof readExtra
  readOptions: typeof readOptions
  readTextures: typeof readTextures
  readEvents: typeof readEvents
  readLive: typeof readLive
  readDemo: typeof readDemo
  isOff: typeof isOff
  // actions (the same: call the imports)
  saveOptions: typeof saveOptions
  refresh: typeof refresh
  openPane: typeof openPane
  note: typeof note
  /** facts(): { pack, packLabel, packCount } for the Options pages (no `$`: call it from the object). importFrom: the
   *  /hb textures import (takes `$`: call the import). */
  textures: { facts: () => OptionFacts; importFrom: typeof importFrom }
  /** The look's modules (hooks/look/): kit, hud, screens, theme, make-colors, and the demo data. */
  look: { K: typeof K; hud: typeof Hud; screens: typeof Screens; theme: typeof Theme; colors: typeof Colors; demo: typeof DemoData; states: typeof States }
}

/** The one Deps object register() hands both parts. */
export function depsOf(): Deps {
  return {
    version: VERSION,
    panes: PANES,
    userConfig,
    readHud, readShown, readExtra, readOptions, readTextures, readEvents, readLive, readDemo, isOff,
    saveOptions,
    refresh,
    openPane,
    note,
    textures: { facts: optionFacts, importFrom },
    look: { K, hud: Hud, screens: Screens, theme: Theme, colors: Colors, demo: DemoData, states: States },
  }
}
