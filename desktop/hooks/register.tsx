// Hungerbar for the Claude desktop app: wiring only. Every hook hands next(e) on untouched and nothing after it can
// throw or reject into a turn: the work after next(e) runs in a detached, caught promise (later()). The rules live in
// core.js (the terminal's own functions); the collectors in collect.ts; the refresh and the events in state.ts; the
// options in options.ts and the pack in textures.ts; the band in sites/band.tsx (with the one-shot timer), the corner
// widget in sites/widget.tsx; the Theme part in sites/extras.tsx and the Screens part in screens/index.tsx, both handed
// one deps object (deps.ts). The clocks and /hb are armed once, by the first desktop session.start or session.attach.
import { atom, read, update } from 'claude-code'
import { resendTheme, themeAnswer } from './sites/app-theme.ts'
import type { EngineInterface, Register } from 'claude-code'

import { fableReadingWords, gitCountWords, noteSeen, noteUsage, readingWords, usageOfReading } from './collect.ts'
import { applyDemo, demoNamed, DEMOS, newYearTime } from './demo.ts'
import { cacheOf, depsOf, followOptions, getUserConfig, importFrom, notes, openPane, PANES, readOptions, refresh, saveOptions, setUserConfig, VERSION } from './deps.ts'
import { actAfter, moveAfter, GREET_AFTER_MS } from './events.ts'
import { placesOf } from './places.ts'
import { countPrompt, isPersonsPrompt, notePromptSeen, promptWords } from './prompts.ts'
import { below, clockMs, hookIn, hookOut, keepSpeed, noteCaught, noteStart, noteStartPart, speedWords } from './speed.ts'
import { followHouseDefault, houseWithInventory, loadInv, startInv, worldOf, worldsLine } from './inventory.ts'
import { noteAct } from './steve.ts'
import { noteCrew, onAgentTurn, onNotice, onSpawn, onToolAnswer, onTurnsEnd } from './crew.ts'
import { crewWords } from './look/crew.js'
import { defaultsFrom, OPTION_TITLES, reducedMotionWords, setOption, unreadWords, withSeed } from './options.ts'
import { keepSpare, rescuedWords, rescueStore, spareWords } from './spare.ts'
import type { SpareHost } from './spare.ts'
import type { Options } from './options.ts'
import { registerScreens } from './screens/index.tsx'
import { openLab, openScreen as showMenuScreen } from './screens/menu.tsx'
import { labBandLines, labBandSite, startLabBand, stopLabBand } from './screens/lab-band.tsx'
import { HOUSE_ID, HOUSE_TITLE } from './screens/house-pane.tsx'
import type { HbScreens } from './screens/act.ts'
import {
  armOneShot, bandError, bandFallback, bandLine, bandSite, clearPointer, notePointer, notePointerFault, oneShotStats, placesSource, pointerFault, pointerTries, logPointer, pointerLogLines, layerBack, resetPointerFault, skyStats, windowWords,
} from './sites/band.tsx'
import { backdropWords, lightWords, probeCommand, registerExtras, startSurface } from './sites/extras.tsx'
import { closeWidget, openWidget, WIDGET_ID, wantsWidget, widgetGone, widgetSite } from './sites/widget.tsx'
import {
  EVENTS0, footerText, hudWrites, isUsed, keepMode, LIVE0, liveWriteCount, memoryWrites, noteStartMode, restoreMode, setArmed, setLive, setSettings, setUsed, tickFooter, wantGit,
} from './state.ts'
import { startTextures, TEX0, warmWords } from './textures.ts'
import { keepPictures, keptWords } from './sites/kept.ts'
import { titleSite, titleWords } from './sites/title.tsx'
import { forgetHeld, heldWords, heldWrote } from './held.ts'
import { atSession, closeForQuestion, endOverlay, noteTitle, openOverlay, overlayWords, tickKey } from './overlay.ts'
import { setupWords } from './overlay-gnome.ts'
import type { MenuStart } from './overlay.ts'
import { creditsText } from './credits.ts'
import { overlayHere } from './overlay-run.ts'
import type { TexState } from './textures.ts'

// The atoms again, as the validator reads them only from a const of the file that reads them: keep the keys and shape
// tags equal to state.ts's, sites/band.tsx's and sites/widget.tsx's (test/desktop-mod.test.ts holds state.ts's equal).
const OPT0: Options = defaultsFrom()
const hudA = atom({ plugin: 'hungerbar', key: 'hud' } as const, null, { shape: 'hud-4' })
const extraA = atom({ plugin: 'hungerbar', key: 'extra' } as const, null, { shape: 'extra-2' })
const eventsA = atom({ plugin: 'hungerbar', key: 'events' } as const, EVENTS0, { shape: 'events-1' })
const liveA = atom({ plugin: 'hungerbar', key: 'live' } as const, LIVE0, { shape: 'live-5' })
const demoA = atom({ plugin: 'hungerbar', key: 'demo' } as const, null, { shape: 'demo-2' })
const offA = atom({ plugin: 'hungerbar', key: 'off' } as const, false)
const optionsA = atom({ plugin: 'hungerbar', key: 'options' } as const, OPT0, { shape: 'options-9' })
const texA = atom({ plugin: 'hungerbar', key: 'textures' } as const, TEX0, { shape: 'tex-1' })
const widgetA = atom({ plugin: 'hungerbar', key: 'widget' } as const, false)

const HELP = [
  '/hb  the Game Menu',
  '/hb status  the readings and what Hungerbar is doing; /hb status all adds the raw data',
  '/hb options  the Options',
  '/hb inventory, /hb stats, /hb debug  those screens of the Game Menu',
  '/hb credits  who made Hungerbar, and where to find him',
  '/hb probe  check what the app shows inside the band (a few yes or no questions; it turns features on)',
  '/hb hide, /hb show  hide the HUD (the game\'s F1) or show it again',
  '/hb pointer on, /hb pointer off  point at the band for tooltips and click it to open a screen, or turn that off',
  '/hb textures  the pictures in use; /hb textures import <your game\'s folder or .jar> [extra folder]',
  '/hb setup  Ubuntu and others with GNOME: the one step that puts the menu over Claude and gives it its key; /hb setup remove takes it out',
  '/hb seed <words>  the world\'s seed (it picks the tree); /hb seed off goes back to the session\'s',
  '/hb house  the house designer (in text where it cannot open); /hb house <code> [default], /hb house default [<code>], /hb house use-default, /hb house off',
  '/hb demo <state>  show a demo state; /hb demo lists them; /hb demo off goes back',
  '/hb widget  the scoreboard in a corner widget',
  '/hb off, /hb on  turn Hungerbar off, or back on',
  '/hb lab  numbered tests of what this app can draw, answered with a screenshot and a few presses; /hb lab band puts tests 11 to 13 in the band, /hb lab stop gives the band back',
].join('\n')

/** The model's /hb (mcp__hungerbar__hb): the same commands, so a session building Hungerbar can show a demo state, open
 *  a screen, set an option or read the status, then look at the band. Only what the band shows changes: no prompt is
 *  sent, nothing is spent, no permission is touched. Registered on a desktop arm only. */
const HB_TOOL = {
  name: 'hb',
  description: 'Hungerbar desktop mod: runs one /hb command in this session and returns its text, exactly as the person typing /hb <args> would. Use it only when the person asks to test, demo or check Hungerbar. Examples: "status all", "demo death", "demo off", "options", "debug", "hide", "show", "pointer on". It changes only what the band above the prompt shows.',
  inputSchema: {
    type: 'object',
    properties: { args: { type: 'string', description: 'What follows /hb, e.g. "status all" or "demo low". Empty opens the Game Menu.' } },
    required: ['args'],
  },
}

/** Runs the work after a hook's next(e) detached and caught: it can never throw or reject into the turn. */
function later(work: () => Promise<unknown>): void {
  void work().catch(() => undefined)
}

// ---------- arming ----------
/** Where Hungerbar keeps that the person has used /hb (the footer's hint stops then). */
const USED_KEY = 'hb-used'

/** /hb was used in this session (so arm's read of the store, if it comes later, does not bring the hint back). */
let usedHere = false
/** /hb was used: kept once in the store, so the footer's hint stops for good. Only once a desktop session armed the
 *  mod (a terminal session writes nothing). Never throws. */
async function noteUsed($: EngineInterface): Promise<void> {
  if (!armed || usedHere) return
  usedHere = true
  const was = isUsed()
  setUsed(true)
  if (was) return
  try {
    await $.store.set(USED_KEY, true)
  } catch {
    // the hint stops for this session; the next one asks again
  }
  await tickFooter($)
}

let armed = false
/** What started the mod in this module's life: the app saying a desktop session started or attached, or the band
 *  itself (a hot reload may raise neither, and then nothing else loads the pack, the options or /hb). For /hb status. */
let armedBy = ''
/** Where the last starts are kept, so a start that did not happen can be seen on disk (the last 12). */
const ARM_LOG_KEY = 'arm-log-v1'
async function noteArm($: EngineInterface, entry: Record<string, unknown>): Promise<void> {
  try {
    const was = await $.store.get(ARM_LOG_KEY)
    const list = Array.isArray(was) ? was.slice(-11) : []
    await $.store.set(ARM_LOG_KEY, [...list, entry])
  } catch {
    // only a record
  }
}
/** The band found the mod not started on the desktop: start it once, outside the drawing (a draw may not write). */
let armSoonPending = false
function armSoon($: EngineInterface): void {
  if (armed || armSoonPending) return
  armSoonPending = true
  try {
    $.clock.after(1, () => {
      armSoonPending = false
      later(() => arm($, 'the band'))
      // (the theme too, the world behind the chat with it: its own start hears only session.start and session.attach)
      startSurface($)
    })
  } catch {
    armSoonPending = false
  }
}
async function arm($: EngineInterface, by = 'session.start'): Promise<void> {
  if (armed) return
  armed = true
  armedBy = by
  // (each step of the start timed, speed.ts noteStartPart, for /hb status all)
  let p0 = clockMs()
  const step = (name: string): void => {
    noteStartPart(name, clockMs() - p0)
    p0 = clockMs()
  }
  setArmed(true) // the refresh, the footer and the turn events work from now on (never in a terminal-only session)
  try {
    await $.command.register({ name: 'hb', description: 'Hungerbar: the Game Menu, status, options, demo states, hide or show', argumentHint: 'status | options | inventory | stats | debug | probe | hide | show | pointer on|off | textures | seed <words>|off | demo <state> | widget | lab [band|stop] | off | on' })
  } catch {
    // the band still draws; /hb comes on the next arm of a new session
  }
  try {
    // the same /hb for the model, so it can test the band it builds: it changes only what the band shows
    await $.tool.register(HB_TOOL)
  } catch {
    // /hb still works by hand
  }
  step('registering /hb')
  // (a store a power cut damaged gets its spare copy back before anything reads it or saves over it)
  await rescueStore($ as unknown as SpareHost)
  let texWords = 'not read'
  try {
    // the pack lives in the look's module: read it again at every arm (a reload dropped it), with the options
    const { options, state } = await startTextures($, getUserConfig())
    setSettings(cacheOf(options))
    texWords = `${state.status}${state.count ? ` (${state.count} pictures)` : ''}, set ${options.textureSet}`
  } catch (err) {
    // our own drawings and the starting values
    texWords = `failed: ${String((err as Error)?.message ?? err).slice(0, 120)}`
  }
  step('the pack read and checked')
  // (whether the menu can be over the window here: the Options' row Menus says so)
  await overlayHere($)
  try {
    await noteArm($, { at: await $.clock.now(), by, textures: texWords })
  } catch {
    // only a record
  }
  // this start of the mod's code, told from the last one in this session (a reload, or a worker the app replaced)
  await noteStart($)
  try {
    // the footer says /hb opens the menu until it has been used once
    const stored = (await $.store.get(USED_KEY)) === true
    if (!usedHere) setUsed(stored)
    else if (!stored) await $.store.set(USED_KEY, true)
  } catch {
    setUsed(true)
  }
  try {
    // a demo does not outlive the session it was shown in (but one asked for before the window was there stays, and so
    // does a New Year still to come or just come in)
    const d = await read($, demoA)
    if (d !== null && !demoHere && !(typeof d.at === 'number' && (await $.clock.now()) < d.at + 600_000)) heldWrote($, demoA, await update($, demoA, () => null))
  } catch {
    // the demo stays until /hb demo off
  }
  // (a session the app started again has no mode until its next prompt: Haste comes back from the classic
  // SessionStart, else from the mode kept for this session; state.ts restoreMode)
  await restoreMode($)
  // the refresh, and the hooks' timings kept when they changed, at most once a minute, never while drawing
  $.clock.every(15_000, () => {
    void refresh($)
    void keepSpeed($)
    // (the last band and world pictures, for the first drawing after a reload: sites/kept.ts)
    void keepPictures($)
    // a house default saved in another session reaches this one (a session that placed no block yet takes it)
    void followHouseDefault($)
    // (once a day a spare copy of all of it, for the start after a power cut)
    void keepSpare($ as unknown as SpareHost)
  })
  // (and the options another session kept, read off the drawing; deps.ts followOptions)
  $.clock.every(5_000, () => {
    void tickFooter($)
    // (the menu's key after it: another session may have changed it, or left the screen to this one)
    void followOptions($).then(() => tickKey($))
  })
  wantGit()
  step('the start noted, the store read')
  await refresh($)
  step('the first reading')
  if (await wantsWidget($)) await openWidget($)
  // Steve's inventory in this session's world (inventory.ts; house.ts): the model's tools as crafted before
  // and his stroll counted from now (the first reading told the model's tier). Last, so nothing
  // above waits on the store.
  await startInv($)
  step('the widget checked, his inventory loaded')
  try {
    // the band peeks at his inventory without waiting: draw it again now that it is loaded
    $.ui.invalidate('ui.render')
  } catch {
    // the next change draws it
  }
}

/** A desktop surface attached to an armed session: read again, and open the widget when the options want it. */
async function onAttach($: EngineInterface): Promise<void> {
  await refresh($)
  if (await wantsWidget($)) await openWidget($)
}

/** A main turn's step refreshes at most every 5 s (the band does not chase every token). */
let stepAt = -Infinity
async function onStep($: EngineInterface): Promise<void> {
  if (!armed) return
  const now = await $.clock.now()
  if (now - stepAt < 5_000) return
  stepAt = now
  await refresh($)
}

// ---------- /hb ----------
function texLine(t: TexState, o: Options): string {
  const set = o.textureSet === 'game' ? 'Minecraft' : 'Ours'
  if (t.status === 'loaded') return `Textures: ${set}. From your game: ${t.label}, ${t.count} pictures (kept on this PC).`
  if (t.status === 'error') return `Textures: ${set === 'Minecraft' ? 'Ours (the imported pictures could not be read)' : set}.`
  return `Textures: ${set === 'Minecraft' ? 'Ours (no game files found)' : set}.`
}

/** JSON for /hb status in words a person reads: no "null" (none, or picks not seeded yet). */
export function plainJson(v: unknown): string {
  return JSON.stringify(v, (k, x) => (x === null ? (k === 'texturePicks' ? 'not seeded yet' : 'none') : x))
}

/** /hb status: short, in words (the band line, the footer's figures, what is drawn, why it failed, where the mod is);
 *  /hb status all adds the timers, the notes and the raw data as JSON. */
async function status($: EngineInterface, all: boolean): Promise<string> {
  await refresh($)
  const view = await read($, hudA)
  const why = bandError()
  if (!view) return ['hb: no reading from the app yet', ...(why ? [`band error: ${why}`] : []), `folder: ${$.plugin.root}`].join('\n')
  const demo = await read($, demoA)
  const o = await readOptions($)
  const now = await $.clock.now()
  const off = await read($, offA)
  const placed = await read($, widgetA)
  const lines = [
    bandLine(applyDemo(view, demo)),
    footerText(view, now, false) ?? '',
    ...(demo ? [`demo: ${demo.name}`] : []),
    off ? 'drawing: off' : o.hidden ? 'drawing: hidden (F1)' : 'drawing: shown',
    // where Steve's world is drawn (behind the chat with Behind chat: World), and his places' source
    windowWords(o, await placesSource($)),
    // (while /hb probe's Mode question has no answer)
    ...(await lightWords($)),
    `place: ${o.place}${o.place === 'band' ? '' : placed ? ' (widget placed)' : ' (widget not placed: the band shows the HUD)'}`,
    `hover and click: ${o.pointer === 'on' ? 'ON' : 'OFF'}${o.pointer === 'on' && pointerFault() !== null ? ` (the app said the layer failed: ${pointerFault()}; failed ${pointerTries()} ${pointerTries() === 1 ? "time" : "times"} in a row, it is tried again by itself; the band is drawn without it until then)` : ''}`,
    texLine(await read($, texA), o),
    `started by: ${armedBy || 'nothing yet'}`,
    `version: ${VERSION}`,
    `writes: ${hudWrites()}`,
    `live writes: ${liveWriteCount()}`,
    `memory writes: ${memoryWrites()}`,
    `band error: ${why ?? 'none'}`,
    ...(unreadWords() ? [unreadWords()!] : []),
    ...(rescuedWords() ? [rescuedWords()!] : []),
    // how long the mod's hooks take, and its restarts (speed.ts)
    ...(await speedWords($, false)),
    fableReadingWords(),
    gitCountWords(),
    `folder: ${$.plugin.root}`,
  ]
  if (!all) return [...lines, 'More: /hb debug, or /hb status all'].join('\n')
  const t = oneShotStats()
  return [
    ...lines,
    `one-shot timers: ${t.armed} armed, ${t.fired} fired, ${t.pendingAt === null ? 'none pending' : `next in ${Math.max(0, t.pendingAt - now)} ms`}`,
    `sky: drawn again ${skyStats().redraws} times for its sky (a moving sky's picture at 10 minutes old)`,
    // (Windows animations OFF makes the app report reduced motion; only a picture's CSS can see it)
    reducedMotionWords(o),
    titleWords(),
    spareWords(),
    ...(await pointerLogLines($)),
    // (the limits reading: this session's own, or another session's from the store)
    readingWords(),
    // every kind of hook timed in the last hour, the slow ones, the app's reports, this session's starts
    ...(await speedWords($, true)).slice(1),
    // the prompts seen, by where they came from, and which were counted as his
    promptWords(),
    `notes: ${notes().length ? notes().join(' | ') : 'none'}`,
    // the session's helpers by kind: what each one's creature stands for
    ...crewWords((await read($, liveA)).crew, now).map((l) => `helpers: ${l}`),
    `theme: ${themeAnswer() ?? 'no call yet'}`,
    `backdrop: ${backdropWords()}`,
    // the pack worked out off the drawing (textures.ts warmTextures)
    `pictures warmed: ${warmWords()}`,
    `look warmed at the start: ${keptWords()}`,
    `menu over the window: ${overlayWords()}`,
    heldWords(),
    // the lab's tests 11 to 13 in the band: every square reached and missed, the pane, the tall band
    ...(await labBandLines($)),
    `live: ${plainJson(await read($, liveA))}`,
    `view: ${plainJson(view)}`,
    `extra: ${plainJson(await read($, extraA))}`,
    `events: ${plainJson(await read($, eventsA))}`,
    `options: ${plainJson(o)}`,
    `steve's inventory: ${plainJson(await loadInv($, await worldOf($)).catch(() => null))}`,
    `worlds: ${await worldsLine($, now, await worldOf($))}`,
  ].join('\n')
}

async function openScreen($: EngineInterface, id: string, title: string): Promise<string> {
  const r = await openPane($, id, title)
  return r.placed ? `${title} opened.` : `${title} could not be shown here${r.reason ? ` (${r.reason})` : ''}.`
}

/** /hb and /hb options: over the window where that can be (overlay.ts), else the pane. The model's own /hb always opens the
 *  pane: only the person opens a menu over the window. */
async function openMenus($: EngineInterface, at: MenuStart, id: string, title: string, byModel: boolean): Promise<string> {
  const over = byModel || !armed ? 'no' : await openOverlay($, at)
  if (over === 'no') return await openScreen($, id, title)
  return over === 'shown' ? `${title} opened.` : `${title} opens in a moment (the first time takes a little longer).`
}

/** /hb inventory, /hb stats, /hb debug: the Game Menu pane, at that screen. */
async function openMenuAt($: EngineInterface, menu: 'inventory' | 'statistics' | 'debug', title: string, byModel: boolean): Promise<string> {
  const over = byModel || !armed ? 'no' : await openOverlay($, menu)
  if (over !== 'no') return over === 'shown' ? `${title} opened.` : `${title} opens in a moment (the first time takes a little longer).`
  const r = await openPane($, PANES.menu, title)
  if (!r.placed) return `${title} could not be shown here${r.reason ? ` (${r.reason})` : ''}.`
  await showMenuScreen($, menu)
  return `${title} opened.`
}

/** /hb credits: that page of the menu; its links in text where the menu cannot be over the window. */
async function credits($: EngineInterface, byModel: boolean): Promise<string> {
  const over = byModel || !armed ? 'no' : await openOverlay($, 'credits')
  return over === 'no' ? creditsText(VERSION) : over === 'shown' ? 'Credits opened.' : 'The credits open in a moment (the first time takes a little longer).'
}

/** /hb house: typed with nothing after it in a desktop session, the
 *  house designer pane beside the chat. Its text answer stays for the terminal, for the model's hb tool (a tool's open is
 *  not the person's) and for a pane the app did not place; /hb house <...> answers in text as before. */
async function house($: EngineInterface, tail: string, byModel: boolean): Promise<string> {
  const w = await worldOf($)
  if (tail || byModel || !armed) return await houseWithInventory($, w, tail)
  const over = await openOverlay($, 'house')
  if (over !== 'no') return over === 'shown' ? 'House designer opened.' : 'The house designer opens in a moment (the first time takes a little longer).'
  const r = await openPane($, HOUSE_ID, HOUSE_TITLE)
  if (r.placed) return 'House designer opened beside the chat.'
  return `${await houseWithInventory($, w, '')}\n(The house designer could not be shown here${r.reason ? `: ${r.reason}` : ''}.)`
}

async function setHidden($: EngineInterface, hidden: boolean): Promise<string> {
  const o = await readOptions($)
  if (o.hidden !== hidden) await saveOptions($, setOption(o, 'hidden', hidden))
  // no tooltip waits to come back with the band
  if (hidden) await clearPointer($)
  // the footer spells out every figure while the HUD is hidden, and goes back to the reset times when it shows
  await tickFooter($)
  return hidden ? 'The HUD is hidden (the game\'s F1). /hb show brings it back.' : 'The HUD is shown.'
}

/** /hb pointer on | off: Hover and click, so nobody is locked out by a layer that misbehaves. */
async function setPointer($: EngineInterface, arg: string): Promise<string> {
  const want = arg.toLowerCase()
  const o = await readOptions($)
  if (want !== 'on' && want !== 'off') {
    return `Hover and click is ${o.pointer === 'on' ? 'ON' : 'OFF'}. /hb pointer on: point at the band for its tooltips and click a part to open its screen. /hb pointer off turns it off.`
  }
  if (o.pointer !== want) await saveOptions($, setOption(o, 'pointer', want))
  if (want === 'off') await clearPointer($)
  else if (pointerFault() !== null) {
    // the app said the layer failed: try it once more
    resetPointerFault()
    try {
      $.ui.invalidate('ui.render')
    } catch {
      // the next refresh draws it
    }
  }
  return want === 'on'
    ? 'Hover and click is ON: point at a part of the band for its tooltip, click it to open its screen. /hb pointer off turns it off.'
    : 'Hover and click is OFF: the band is drawn as before. /hb pointer on turns it back on.'
}

async function setOff($: EngineInterface, off: boolean): Promise<string> {
  if ((await read($, offA)) !== off) heldWrote($, offA, await update($, offA, () => off))
  if (off) {
    await closeWidget($)
    await clearPointer($)
  } else {
    await refresh($)
    if (await wantsWidget($)) await openWidget($)
  }
  await tickFooter($, true)
  return off ? 'Hungerbar is off: nothing of it is drawn. /hb on turns it back on.' : 'Hungerbar is on.'
}

/** The words of a command line: "quoted parts" stay whole (a folder with spaces). */
export function words(s: string): string[] {
  return [...s.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '').filter(Boolean)
}

async function textures($: EngineInterface, args: string): Promise<string> {
  const [sub, ...rest] = words(args)
  if (sub === undefined) {
    return `${texLine(await read($, texA), await readOptions($))}\nTo use the pictures of your own Minecraft: Java Edition: /hb textures import <your game's folder or its .jar file>`
  }
  if (sub.toLowerCase() !== 'import') return 'hb: /hb textures, or /hb textures import <your game\'s folder or .jar> [extra folder]'
  return (await importFrom($, rest[0] ?? '', rest[1] ?? null)).message
}

/** /hb seed <words>: the world's seed (kept with the Options; it picks the tree and the flowers). /hb seed off: the
 *  session's id again. */
async function seed($: EngineInterface, args: string): Promise<string> {
  const o = await readOptions($)
  const arg = args.trim()
  const says = (s: string | null) => (s ? `The world's seed is "${s}".` : 'The world\'s seed is this session\'s id.')
  if (!arg) return `${says(o.worldSeed)} /hb seed <words> sets your own; /hb seed off goes back to the session's.`
  const next = withSeed(o, arg.toLowerCase() === 'off' ? null : arg)
  if (next !== o) {
    await saveOptions($, next)
    await refresh($)
  }
  return next.worldSeed ? `${says(next.worldSeed)} /hb seed off goes back to the session's.` : says(null)
}

/** A demo was asked for in this life of the code. */
let demoHere = false
async function demo($: EngineInterface, args: string): Promise<string> {
  demoHere = true
  const list = `Demo states: ${DEMOS.join(' | ')}.`
  const arg = args.trim()
  if (!arg) return `${list}\n/hb demo <state> shows one in place of your live reading; /hb demo off goes back.`
  if (arg.toLowerCase() === 'off') {
    if ((await read($, demoA)) !== null) heldWrote($, demoA, await update($, demoA, () => null))
    return 'Demo off: back to your live reading.'
  }
  const at = newYearTime(arg, await $.clock.now())
  if (at === 'past') return `That time is over today. Name one still to come: /hb demo new year 23:30`
  if (at !== null) {
    const t0 = await $.clock.now()
    heldWrote($, demoA, await update($, demoA, () => ({ name: 'new year countdown', t0, at })))
    await armOneShot($)
    return `New Year comes in at ${new Date(at).toTimeString().slice(0, 5)} here, over your own reading and world. /hb demo off goes back.`
  }
  const name = demoNamed(arg)
  if (name === null) return `There is no demo "${arg}". ${list}`
  const now = await $.clock.now()
  heldWrote($, demoA, await update($, demoA, () => ({ name, t0: now })))
  await armOneShot($)
  return `Showing the demo "${name}" in place of your live reading. /hb demo off goes back.`
}

async function widget($: EngineInterface): Promise<string> {
  if (await read($, offA)) return 'Hungerbar is off. /hb on turns it back on first.'
  const r = await openWidget($)
  if (!r.placed) return 'The widget could not be shown here, so the HUD stays in the band.'
  const o = await readOptions($)
  if (o.place !== 'band') return 'The scoreboard widget is open.'
  await saveOptions($, setOption(o, 'place', 'both'))
  return 'The scoreboard widget is open. Place is now Both, so it opens again next time; change it in /hb options.'
}

async function onCommand($: EngineInterface, args: string, byModel = false): Promise<string> {
  try {
    // the footer's "/hb opens the menu" hint stops when the person used /hb, not when the model did
    if (!byModel) await noteUsed($)
    const arg = args.trim()
    const word = (arg.split(/\s+/)[0] ?? '').toLowerCase()
    const tail = arg.slice(word.length).trim()
    switch (word) {
      case '':
      case 'menu': return await openMenus($, 'menu', PANES.menu, 'Game Menu', byModel)
      case 'status': return await status($, tail.toLowerCase() === 'all')
      case 'options': return await openMenus($, 'options', PANES.options, OPTION_TITLES.options ?? 'Options', byModel)
      case 'inventory': return await openMenuAt($, 'inventory', 'Inventory', byModel)
      case 'stats':
      case 'statistics': return await openMenuAt($, 'statistics', 'Statistics', byModel)
      case 'debug': return await openMenuAt($, 'debug', 'Debug', byModel)
      case 'credits': return await credits($, byModel)
      case 'probe': return await probeCommand($)
      case 'hide': return await setHidden($, true)
      case 'show': return await setHidden($, false)
      case 'pointer': return await setPointer($, tail)
      case 'textures': return await textures($, tail)
      // (it adds to the person's own desktop: only the person says so)
      case 'setup': return byModel ? 'hb: only the person can do that: ask them to type /hb setup' : await setupWords($, tail)
      case 'seed': return await seed($, tail)
      case 'house': return await house($, tail, byModel)
      case 'demo': return await demo($, tail)
      case 'widget': return await widget($)
      case 'lab': {
        // tests 11 to 13 run in the band: /hb lab band starts them, /hb lab stop gives the band back
        if (tail.toLowerCase() === 'band') return await startLabBand($)
        if (tail.toLowerCase() === 'stop') return await stopLabBand($)
        const r = await openLab($)
        return r.placed ? 'Hungerbar lab opened.' : `Hungerbar lab could not be shown here${r.reason ? ` (${r.reason})` : ''}.`
      }
      case 'off': return await setOff($, true)
      case 'on': return await setOff($, false)
      case 'theme': return `hb: ${await resendTheme($)}`
      case 'help': return HELP
      default: return `hb: there is no "/hb ${word}".\n${HELP}`
    }
  } catch {
    return 'hb: that did not work this time; try again'
  }
}

// ---------- the turn events ----------
type TurnUsage = { input_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number }

// The turn events do their work only once a desktop session armed the mod: a terminal-only session gets no git run, no
// store write and no footer line from it (every hook still hands next(e) on untouched first).
async function onTurnComplete($: EngineInterface, e: { agentId?: string; usage?: TurnUsage }): Promise<void> {
  if (!armed || e.agentId !== undefined) return
  const now = await $.clock.now()
  const u = e.usage
  const total = u ? u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens : 0
  const hit = u && total > 0 ? Math.round((u.cache_read_input_tokens / total) * 100) : null
  // Steve: the turn is over, so after a short rest he strolls the band from where he stands (events.ts moveAfter)
  await setLive($, (l) => ({ ...l, working: false, lastTurnEnd: now, hit: hit ?? l.hit, act: actAfter(l.act, 'turnEnd', now) }))
  wantGit()
  await refresh($)
  const places = await placesOf($)
  if (places) {
    await setLive($, (l) => ({ ...l, ...moveAfter(l, 'turnEnd', now, undefined, places) }))
    await armOneShot($)
  }
}

/** The person's prompt started a main turn: the 1.2.1 rule's askedAt, and a turn is running. */
async function onAsked($: EngineInterface): Promise<void> {
  if (!armed) return
  const now = await $.clock.now()
  // back after a quiet minute: he greets the person the players' way, crouching up and down (events.ts GREET_AFTER_MS)
  await setLive($, (l) => { const act = actAfter(l.act, 'prompt', now); const back = l.lastTurnEnd != null && now - l.lastTurnEnd >= GREET_AFTER_MS; return { ...l, askedAt: now, working: true, act: act && act.kind === 'look' && back ? { ...act, greet: true, until: now + 2_000 } : act } })
  // Steve stops where he is (after the facts above are written, so nothing waits on the layout lookup)
  const places = await placesOf($)
  if (places) await setLive($, (l) => ({ ...l, ...moveAfter(l, 'prompt', now, undefined, places) }))
  await refresh($)
}

/** A classic hook's permission_mode, kept when it changes (absent: nothing learnt). */
async function noteMode($: EngineInterface, e: unknown): Promise<void> {
  if (!armed) return
  const m = (e as { permission_mode?: unknown } | null)?.permission_mode
  if (typeof m === 'string' && m) {
    await setLive($, (l) => ({ ...l, mode: m }))
    // (kept per session, so a new start of the session's process takes it back: state.ts restoreMode)
    await keepMode($, await $.session.id().catch(() => null), m)
  }
}

async function onUsage($: EngineInterface, e: Parameters<typeof usageOfReading>[0]): Promise<void> {
  if (!armed) return
  const u = usageOfReading(e)
  noteUsage(u)
  noteSeen(u, await $.clock.now())
  await refresh($)
}

async function onCompact($: EngineInterface, e: unknown): Promise<void> {
  if (!armed) return
  await noteMode($, e)
  await setLive($, (l) => ({ ...l, compactions: l.compactions + 1 }))
  await refresh($)
}

/** a prompt of his entered (prompt.submit), typed over a running turn or not: this session's count (prompts.ts),
 *  then the book drawn again (a prompt sent while Claude works starts no turn, so nothing else would). */
async function onPrompt($: EngineInterface, midTurn: boolean): Promise<void> {
  if (!armed) return
  await countPrompt($, midTurn)
  await refresh($)
}

async function onStop($: EngineInterface, e: { effort?: { level?: unknown } }): Promise<void> {
  if (!armed) return
  await noteMode($, e)
  const level = e.effort?.level
  if (typeof level === 'string') await setLive($, (l) => ({ ...l, effort: level }))
}

/** The words of these panes where the Screens part does not draw them: off desktop (the screens are the desktop
 *  app's), and on desktop only when a screen's drawing failed (the Screens part hands it on). */
const elsewhere = (what: string) => `${what} are drawn in the Claude desktop app. Here, /hb status shows the readings and the options in use.`
const FAILED = 'This screen could not be drawn this time. /hb status says more.'

export const register: Register = (on, options) => {
  setUserConfig((options ?? {}) as Record<string, unknown>)
  setSettings(cacheOf(defaultsFrom(getUserConfig())))
  const deps = depsOf()
  // (held.ts): what the drawings read is held in memory, kept true by every write of those atoms (heldWrote);
  // a start of the code holds nothing yet (its first drawings await their reads, as before)
  forgetHeld()

  // (speed.ts): every hook times its own part (hookIn, below around next(e), hookOut), memory only; each .catch
  // keeps what the app said when a hook failed (next.error: it ran out of time, or its worker ended) and then hands the
  // event on, as the app does for a failed hook that has none. The streaming turn.step is not timed (its own code is
  // the one line after the stream).
  on('session.start', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (e.surface === 'desktop') later(() => arm($, 'session.start'))
    return hookOut(t, 'session.start', r)
  }).catch(($, e, next) => (noteCaught('session.start', next.error), next(e)))

  on('session.attach', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (e.surface === 'desktop') {
      later(() => (armed ? onAttach($) : arm($, 'session.attach')))
      layerBack($)
    }
    return hookOut(t, 'session.attach', r)
  }).catch(($, e, next) => (noteCaught('session.attach', next.error), next(e)))

  on('turn.start', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    // only the person's prompt on the main loop: a helper's turn is not a request from this session
    if (e.agentId === undefined) later(() => onAsked($))
    // a helper's turn: a teammate at work (look/crew.js)
    else noteCrew($, onAgentTurn(e.agentId, true))
    return hookOut(t, 'turn.start', r)
  }).catch(($, e, next) => (noteCaught('turn.start', next.error), next(e)))

  on('turn.step', async function* ($, e, next) {
    const r = yield* next(e)
    later(() => onStep($))
    return r
  })

  on('turn.complete', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => onTurnComplete($, e))
    // a helper's turn ended: a subagent or a workflow's agent is done, a teammate waits (look/crew.js)
    if (e.agentId !== undefined) noteCrew($, onAgentTurn(e.agentId, false))
    return hookOut(t, 'turn.complete', r)
  }).catch(($, e, next) => (noteCaught('turn.complete', next.error), next(e)))

  // ---------- the session's helpers by kind (look/crew.js): a
  // subagent is an allay, a workflow's agents are bees from a hive, a background job is a copper golem, a watcher the
  // parrot on Steve's shoulder, a teammate a villager. Each hook hands the event on untouched and only notes it ----------
  on('agent.spawn', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (r && typeof r === 'object' && 'agentId' in r && typeof r.agentId === 'string') noteCrew($, onSpawn(r.agentId, e))
    return hookOut(t, 'agent.spawn', r)
  }).catch(($, e, next) => (noteCaught('agent.spawn', next.error), next(e)))

  on('tool.call', { tool: ['Bash', 'PowerShell', 'Monitor', 'TaskStop', 'Workflow'] }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    const f = onToolAnswer(e as Parameters<typeof onToolAnswer>[0], r)
    if (f) noteCrew($, f)
    return hookOut(t, 'tool.call (helpers)', r)
  }).catch(($, e, next) => (noteCaught('tool.call (helpers)', next.error), next(e)))

  // every prompt that enters the session: a background task's notification (a shell ended, a watcher reported or
  // ended, a subagent finished) is one from origin task-notification, its <task-id> and <status>; the person's
  // own, typed into a running turn or not, is counted (prompts.ts: the app's turn count leaves out the ones sent
  // while Claude works)
  on('prompt.submit', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    const f = e.origin?.kind === 'task-notification' ? onNotice(e.text) : null
    if (f) noteCrew($, f)
    const his = isPersonsPrompt(e, r)
    notePromptSeen(e, his)
    if (his) {
      later(() => onPrompt($, typeof e.turnId === 'string' && e.turnId !== ''))
      layerBack($)
    }
    return hookOut(t, 'prompt.submit', r)
  }).catch(($, e, next) => (noteCaught('prompt.submit', next.error), next(e)))

  on('session.measure', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => onUsage($, e))
    return hookOut(t, 'session.measure', r)
  }).catch(($, e, next) => (noteCaught('session.measure', next.error), next(e)))

  // (the mode a new start of the session's process begins in, before the mod is armed; state.ts restoreMode)
  on('classic.SessionStart', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    noteStartMode((e as { permission_mode?: unknown }).permission_mode)
    noteTitle((e as { session_title?: unknown }).session_title)
    if (armed) later(() => noteMode($, e))
    return hookOut(t, 'classic.SessionStart', r)
  }).catch(($, e, next) => (noteCaught('classic.SessionStart', next.error), next(e)))

  on('classic.UserPromptSubmit', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => noteMode($, e))
    noteTitle((e as { session_title?: unknown }).session_title)
    // (sure only with the name said: a prompt can come from a phone, while this PC's window shows another session)
    if (armed) atSession($, !!(e as { session_title?: unknown }).session_title)
    return hookOut(t, 'classic.UserPromptSubmit', r)
  }).catch(($, e, next) => (noteCaught('classic.UserPromptSubmit', next.error), next(e)))

  on('classic.PostCompact', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => onCompact($, e))
    return hookOut(t, 'classic.PostCompact', r)
  }).catch(($, e, next) => (noteCaught('classic.PostCompact', next.error), next(e)))

  on('classic.Stop', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => onStop($, e))
    // (a job whose end the mod was never told of: the app's list says what still runs)
    const f = onTurnsEnd(e as { background_tasks?: unknown })
    if (f) noteCrew($, f)
    return hookOut(t, 'classic.Stop', r)
  }).catch(($, e, next) => (noteCaught('classic.Stop', next.error), next(e)))

  // Steve's act: Claude asks for a permission or notifies the person (look); the tools' swing and hurt are noted by
  // the Screens part's tool.call hook (one hook per event). Each only notes the event and hands it on.
  on('classic.PermissionRequest', async ($, e, next) => {
    const t = hookIn()
    // (the menu over the window goes before the question shows: a helper's question is the person's to answer too)
    if (armed) closeForQuestion($)
    const r = await below(t, next(e))
    if ((e as { agent_id?: unknown }).agent_id === undefined) noteAct($, 'ask')
    return hookOut(t, 'classic.PermissionRequest', r)
  }).catch(($, e, next) => (noteCaught('classic.PermissionRequest', next.error), next(e)))

  // the other ways Claude asks the person something: its question tool, a server's form, and whatever else the session says
  // it waits for. The menu over the window goes first; the event is handed on untouched
  on('tool.call', { tool: ['AskUserQuestion', 'ExitPlanMode'] }, async ($, e, next) => {
    const t = hookIn()
    if (armed) closeForQuestion($)
    return hookOut(t, 'tool.call (questions)', await below(t, next(e)))
  }).catch(($, e, next) => (noteCaught('tool.call (questions)', next.error), next(e)))
  on('classic.Elicitation', async ($, e, next) => {
    const t = hookIn()
    if (armed) closeForQuestion($)
    return hookOut(t, 'classic.Elicitation', await below(t, next(e)))
  }).catch(($, e, next) => (noteCaught('classic.Elicitation', next.error), next(e)))
  on('session.state', async ($, e, next) => {
    const t = hookIn()
    if (armed && e.status === 'waiting') closeForQuestion($)
    return hookOut(t, 'session.state', await below(t, next(e)))
  }).catch(($, e, next) => (noteCaught('session.state', next.error), next(e)))

  on('classic.Notification', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if ((e as { agent_id?: unknown }).agent_id === undefined) noteAct($, 'ask')
    return hookOut(t, 'classic.Notification', r)
  }).catch(($, e, next) => (noteCaught('classic.Notification', next.error), next(e)))

  on('ui.close', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    // the widget closed (the person's mark, or ours): the band takes the HUD back
    if (e.id === WIDGET_ID) later(() => widgetGone($))
    return hookOut(t, 'ui.close', r)
  }).catch(($, e, next) => (noteCaught('ui.close', next.error), next(e)))

  on('command.run', { command: 'hb' }, async ($, e) => {
    const t = hookIn()
    return hookOut(t, 'command.run /hb', { text: await onCommand($, e.args), isTextDisplayOnly: true as const })
  }).catch(($, e, next) => (noteCaught('command.run /hb', next.error), { text: 'hb: that did not work this time; try again', isTextDisplayOnly: true as const }))

  // the model's /hb (HB_TOOL): the same commands, with their text as the tool's result
  on('tool.call', { tool: 'mcp__hungerbar__hb' }, async ($, e) => {
    const t = hookIn()
    const args = (e as { args?: unknown }).args
    return hookOut(t, 'tool.call /hb (the model\'s)', { result: await onCommand($, typeof args === 'string' ? args : '', true) })
  }).catch(($, e, next) => (noteCaught('tool.call /hb (the model\'s)', next.error), { result: 'hb: that did not work this time; try again' }))

  // the Theme and Screens parts: registered before the mod's own drawing hooks, so theirs are outer and answer first
  registerExtras(on, deps)
  registerScreens(on, deps)

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const t = hookIn()
    // a hot reload may not say a desktop session started: the band drawing on the desktop is proof enough
    if (!armed) armSoon($)
    const ui = $.ui.resolve(e)
    let b: Awaited<ReturnType<typeof bandSite>> = null
    try {
      // the lab's tests 11 to 13 take the band's place while they run (screens/lab-band.tsx); else the band
      b = (e.props.hasSurvey ? null : await labBandSite($, e.props, e.viewport, ui)) ?? (await bandSite($, e.props, ui))
    } catch (err) {
      b = await bandFallback($, ui, err)
    }
    return hookOut(t, 'ui.render band', b ?? (await below(t, next(e))), next)
  }).catch(($, e, next) => (noteCaught('ui.render band', next.error), next(e)))

  // New Year's title, big numbers in front of the chat (sites/title.tsx): nothing on every other day
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const t = hookIn()
    let c: Awaited<ReturnType<typeof titleSite>> = null
    try {
      c = await titleSite($, e.props, e.viewport, $.ui.resolve(e))
    } catch {
      // no title: the action bar and the world behind the chat still count
    }
    return hookOut(t, 'ui.render title', c ?? (await below(t, next(e))), next)
  }).catch(($, e, next) => (noteCaught('ui.render title', next.error), next(e)))

  // Hover and click: the band's pointer region posts its state: the zone under the pointer, and its last click
  on('ui.message', { element: /^hb-pointer(-\d+)?$/ }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (e.surface === 'desktop') {
      await notePointer($, e.data)
      // (its bar came to the screen, or the pointer is on it: this session's menu is the one the key opens)
      const d = (e.data ?? {}) as { born?: unknown; hover?: unknown; press?: unknown }
      if (armed) atSession($, d.born !== true && (typeof d.hover === 'string' || typeof d.press === 'string'))
    }
    return hookOut(t, 'ui.message pointer', r)
  }).catch(($, e, next) => (noteCaught('ui.message pointer', next.error), next(e)))
  // the app said the band's pointer region failed: the band is drawn without it until it is tried again (fail safe)
  on('ui.fault', { element: /^hb-pointer(-\d+)?$/ }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (e.surface === 'desktop') {
      // (tried again by itself; drawn without it until then)
      const wait = notePointerFault(e.reason)
      $.clock.after(wait, () => layerBack($))
      await logPointer($, 'failed', { why: pointerFault(), tries: pointerTries() })
    }
    return hookOut(t, 'ui.fault pointer', r)
  }).catch(($, e, next) => (noteCaught('ui.fault pointer', next.error), next(e)))

  on('ui.render', { component: 'Pane', requestId: 'hb-widget' }, async ($, e) =>
    e.surface === 'terminal' ? widgetSite($, { text: $.ui.resolve(e) }) : widgetSite($, { picture: $.ui.resolve(e) }))

  on('ui.render', { component: 'Pane', requestId: 'hb-menu' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        <Text bold>Game Menu</Text>
        <Text dimColor>{e.surface === 'desktop' ? FAILED : elsewhere('The Game Menu and its screens')}</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: 'hb-lab' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        <Text bold>Hungerbar lab</Text>
        <Text dimColor>{e.surface === 'desktop' ? FAILED : elsewhere('The lab\'s tests')}</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: 'hb-house' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        <Text bold>House</Text>
        <Text dimColor>{e.surface === 'desktop' ? FAILED : 'The house designer is drawn in the Claude desktop app. Here, /hb house answers in text.'}</Text>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: 'hb-options' }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        <Text bold>{OPTION_TITLES.options ?? 'Options'}</Text>
        <Text dimColor>{e.surface === 'desktop' ? FAILED : elsewhere('The Options')}</Text>
      </Box>
    )
  })
}
