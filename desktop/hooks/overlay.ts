// The menu over the window: /hb and /hb options open one panel at a side of Claude's window (More > Open this menu), drawn
// by a small Windows program (overlay-run.ts, tools/overlay). The program knows no option: it is sent the look and the
// pages (overlay-pages.ts) and says what was pressed; the options are changed and kept here, as the panes do, and the last
// UNDO_MAX changes can be taken back. Where it cannot run, or fails, the panes open as before.
//
// The menu's key (Options > Controls > Open Menu) opens and closes it too: Windows gives that key to the program, only while
// Claude's window is in front and shows this very session ("the menu's key", below).
//
// It is never in front of a question of Claude's: the menu closes the moment Claude asks the person anything
// (closeForQuestion, called by register.tsx's hooks), and does not open while a question waits. Nothing here throws,
// and no hook waits longer than HOLD_MS.
import { atom, read, update } from 'claude-code'
import type { Child, EngineInterface } from 'claude-code'
import type { HbMenuName } from '../types'

import { getUserConfig, importFrom, note, noticeToast, openPane, optionFacts, PANES, readOptions, saveOptions, VERSION } from './deps.ts'
import { MAKER } from './credits.ts'
import { heldWrote } from './held.ts'
import * as K from './look/kit.js'
import { ADDON_STEP, OPTION_TITLES } from './look/screens.js'
import type { GamePage } from './look/screens.js'
import { applyAction, daysOpen, rowOf, setOption, textureChoices } from './options.ts'
import type { Options } from './options.ts'
import { changeWords, gameFolderHere, keyWords, LOOKS, overlayLook, overlayMore, overlaySections } from './overlay-pages.ts'
import type { OverlaySection } from './overlay-pages.ts'
import { GAME_MENU } from './overlay-game.ts'
import { snowLine, snowLines } from './overlay-snow.ts'
import { addonStep, addonThere, freshAddon } from './overlay-gnome.ts'
import { endProgram, hearProgram, menuAddon, overlayBroken, overlayCan, overlayHere, overlayProgram, setAddon, setKeyInstead, setKeyTaken, setOverlayBroken, startProgram, systemName, tellProgram } from './overlay-run.ts'
import type { OverlayLine } from './overlay-run.ts'
import { screenPage } from './overlay-facts.ts'
import { isScreen, itemKey, presetOf, SCREEN_PAGES } from './overlay-screens.ts'
import type { ScreenPage } from './overlay-screens.ts'
import { setScreens } from './screens/act.ts'
import { applyHere, drawDesign, drawnDesign, HOUSE_ID, HOUSE_TITLE, houseAct, makeDefault, pickPreset, toggleHeld } from './screens/house-pane.tsx'
import { pressItem, readLists, resetHotbar, setHotbarSlot, togglePin } from './screens/inventory-pane.tsx'
import { itemsOf } from './screens/inventory.ts'
import { openLab } from './screens/menu.tsx'
import { syncTheme } from './sites/app-theme.ts'
import { armOneShot } from './sites/band.tsx'
import { tickFooter } from './state.ts'
import { forgetAnswer, pressUpdate, resetUpdate, updateState } from './update.ts'

// read and written here for the New Year show; keys and tag equal to register.tsx's
const demoA = atom({ plugin: 'hungerbar', key: 'demo' } as const, null, { shape: 'demo-2' })

export type MenuStart = 'menu' | 'options' | 'house' | 'inventory' | 'statistics' | 'debug' | 'credits'
/** The page each command opens the menu at: as a list at the side, and as the game's own menu. */
const SCREEN_PAGE = { house: 'house', inventory: 'inventory', statistics: 'statistics', debug: 'status', credits: 'credits' } as const
const START_PAGE: Record<MenuStart, string> = { menu: 'home', options: 'home', ...SCREEN_PAGE }
const GAME_PAGE: Record<MenuStart, string> = { menu: 'menu', options: 'options', ...SCREEN_PAGE }
/** A command waits this long for the menu to show; a first start that takes longer goes on without it. */
export const HOLD_MS = 1_500
/** A menu that has not shown after this long is given up, and the pane opens. */
export const GIVE_UP_MS = 15_000

let token: Child | null = null
/** What the program was sent last, by page ('look' for the look): only what changed is sent again. */
let sent = new Map<string, string>()
let lookKey = ''
/** The pictures and letters it has beside the look's. */
let had = new Set<string>()
/** The menu's own screens as last read. */
let screens = new Map<ScreenPage, OverlaySection>()
let isOpen = false
let start: MenuStart = 'menu'
let page = 'home'
let changed = false
/** The changes made here, newest last: what each is called, and what its options were before it. */
export const UNDO_MAX = 50
type Change = { id: string; text: string; was: Record<string, unknown>; rows?: string[] | null }
let undo: Change[] = []
/** Presses and drawings taken from the program so far. */
let heard = 0
/** The house was drawn on while the menu was open. */
let drew = false
let sections: OverlaySection[] = []
/** The menu's place, kept on this PC: true is the right side of the window. */
const SIDE_KEY = 'menu-side-v1'

/** How many questions Claude asked so far: one asked while the menu starts keeps it shut. */
let questions = 0
let opening: Promise<boolean> | null = null
let answer: ((shown: boolean) => void) | null = null
/** How the last opening went, for /hb status all. */
let words = 'not opened yet'
export const overlayWords = (): string => (overlayBroken() ? `not used: ${overlayBroken()}` : `${words}; its key: ${!token || !keyIs ? `not waited for here now${called.told || called.seen ? '' : " (this session's name is not known yet)"}` : holds ? `${keyIs}, for this session` : `${keyIs}, another session is in front`}`)

function later(work: () => Promise<unknown>): void {
  void work().catch(() => undefined)
}

/** A reload or a test starts clean. */
export function resetOverlay(): void {
  token = null
  sent = new Map()
  lookKey = ''
  had = new Set()
  screens = new Map()
  isOpen = changed = drew = false
  page = 'home'
  start = 'menu'
  undo = []
  sections = []
  questions = 0
  opening = answer = null
  words = 'not opened yet'
  called = { told: '', seen: '' }
  calledRead = holds = unnamed = false
  nameAt = -Infinity
  nameRead = null
  keySent = keyIs = ''
  startedAt = shortLives = 0
  starting = null
  setKeyTaken(null)
  setKeyInstead(null)
  setAddon(null)
  setOverlayBroken(null)
  resetUpdate()
}

// ---------- opening ----------
/** Opens the menu over the window. 'shown': it is there. 'soon': it is still starting, and if it fails the pane opens by
 *  itself. 'no': the caller opens the pane. Never throws. */
export async function openOverlay($: EngineInterface, at: MenuStart): Promise<'shown' | 'soon' | 'no'> {
  try {
    if ((await readOptions($)).menus !== 'window' || !(await overlayHere($))) return 'no'
    const run = (opening ??= begin($, at).finally(() => { opening = null }))
    const first = await Promise.race([run, $.clock.sleep(HOLD_MS).then(() => null)])
    if (first !== null) return first ? 'shown' : 'no'
    later(async () => {
      if (!(await run)) await openInstead($, at)
    })
    return 'soon'
  } catch {
    return 'no'
  }
}

async function openInstead($: EngineInterface, at: MenuStart): Promise<void> {
  if (at === 'house') return void (await showPane($, HOUSE_ID, HOUSE_TITLE, '/hb house'))
  if (at === 'credits') return noticeToast($, `Hungerbar, by ${MAKER}`, 'github.com/DandelionBold')
  if (at !== 'menu' && at !== 'options') {
    const s = PANES_OF[at]
    if (await showPane($, PANES.menu, s.title, s.command)) await setScreens($, { menu: at, said: null })
    return
  }
  await showPane($, at === 'menu' ? PANES.menu : PANES.options, at === 'menu' ? 'Game Menu' : OPTION_TITLES.options ?? 'Options', at === 'menu' ? '/hb' : '/hb options')
}
/** A pane opened later than the command that asked for it: where the app does not place it, a notice says what to type. */
async function showPane($: EngineInterface, id: string, title: string, command: string): Promise<boolean> {
  const r = await openPane($, id, title)
  if (!r.placed) await noticeToast($, title, `Type ${command} to open it`)
  return r.placed
}

let starting: Promise<boolean> | null = null
/** The program runs, or is started now (made first, the first time on this PC). False when it cannot be. */
function running($: EngineInterface): Promise<boolean> {
  if (token) return Promise.resolve(true)
  return (starting ??= startUp($).finally(() => { starting = null }))
}
async function startUp($: EngineInterface): Promise<boolean> {
  try {
    token = await startProgram($, await overlayProgram($))
  } catch (e) {
    setOverlayBroken(String((e as Error)?.message ?? e).slice(0, 200))
    note($, `the menu over the window: ${overlayBroken()}; the panes are used`)
    return false
  }
  sent = new Map()
  lookKey = keySent = keyIs = ''
  holds = unnamed = false
  had = new Set()
  startedAt = await $.clock.now()
  const mine = token
  later(async () => {
    await hearProgram($, mine, (m) => onLine($, m))
    await ended($, mine)
  })
  return true
}

async function begin($: EngineInterface, at: MenuStart): Promise<boolean> {
  const before = questions
  try {
    const t0 = await $.clock.now()
    start = at
    page = ((await readOptions($)).menuStyle === 'side' ? START_PAGE : GAME_PAGE)[at]
    if (!(await running($)) || !token) return false
    // (Claude asked something meanwhile: no menu, and no pane either)
    if (questions !== before) return true
    const shown = new Promise<boolean>((r) => {
      answer = r
      $.clock.after(GIVE_UP_MS, () => r(false))
    })
    const right = (await $.store.get(SIDE_KEY)) === true
    // (the page asked for first; the other screens' facts are read once the menu shows)
    if (!(await sendPages($, isScreen(page) ? [page] : [])) || !(await tellProgram($, token, [lastLine(), { t: 'open', page, right, name: `Hungerbar ${VERSION}` }]))) answer?.(false)
    const ok = await shown
    answer = null
    if (!ok && token) {
      const t = token
      token = null
      await endProgram($, t)
    }
    words = ok ? `shown ${(await $.clock.now()) - t0} ms after it was asked for` : `not shown (${words})`
    if (ok && questions !== before) await closeNow($)
    else if (ok) void refresh($, SCREEN_PAGES)
    if (ok) later(() => tickKey($))
    return ok
  } catch {
    return false
  }
}

/** Reads these screens again beside the queue, so a press never waits for it, then sends what changed. What a press changed
 *  meanwhile is newer: then nothing read here is kept. */
async function refresh($: EngineInterface, ids: readonly ScreenPage[]): Promise<void> {
  const from = heard
  const read = await Promise.all(ids.map(async (id) => [id, await screenPage($, id, orderOf(id))] as const))
  later(async () => {
    if (!token || heard !== from) return
    for (const [id, s] of read) screens.set(id, s)
    await sendPages($)
  })
}
const orderOf = (id: ScreenPage) => (id === 'status' ? 99 : SCREEN_PAGES.indexOf(id) + 1)
/** Sends the look and the pages that are not as the program has them; the screens in `read` are read again first. False
 *  when it is gone. */
async function sendPages($: EngineInterface, read: readonly ScreenPage[] = []): Promise<boolean> {
  if (!token) return false
  const o = await readOptions($)
  await Promise.all(SCREEN_PAGES.map(async (id) => {
    if (read.includes(id) || !screens.has(id)) screens.set(id, await screenPage($, id, orderOf(id), read.includes(id)))
  }))
  if (!token) return false
  const own = SCREEN_PAGES.map((id) => screens.get(id)!)
  sections = overlaySections(o, optionFacts(), { show: await showing($), days: daysOpen(await $.clock.now()) }, `Hungerbar ${VERSION}`, updateState())
  const all = [...sections, ...own]
  const lines: object[] = []
  const add = (name: string, line: object) => {
    const text = JSON.stringify(line)
    if (sent.get(name) === text) return
    sent.set(name, text)
    lines.push(line)
  }
  const key = JSON.stringify([o.textureSet, textureChoices(o), K.packInfo()])
  if (key !== lookKey) {
    lookKey = key
    add('look', overlayLook(sections))
    had = new Set()
  }
  const more = overlayMore(all, had)
  if (more) lines.push(more)
  for (const s of all) add(s.id, s)
  // (where each row is in the game's own menu never changes; which look is in use may, with the menu open)
  add('game', { t: 'game', pages: gameMenu() })
  add('style', { t: 'style', game: o.menuStyle !== 'side' })
  // (nothing is said of the snow on a day without any)
  const snow = snowLine(o, await $.clock.now(), (await showing($)) !== null)
  if (!token) return false
  if ((snow.on || sent.has('snow')) && sent.get('snow') !== JSON.stringify(snow)) {
    sent.set('snow', JSON.stringify(snow))
    lines.push(...snowLines(snow, had))
  }
  return tellProgram($, token, lines)
}

/** The menu's last line: the change that Undo would take back. */
const lastLine = () => ({ t: 'last', text: undo.at(-1)?.text ?? '', undo: undo.length > 0 })

// ---------- closing ----------
async function closeNow($: EngineInterface): Promise<void> {
  if (token) await tellProgram($, token, [{ t: 'close' }])
}

/** Another session's mod shows its menu over the same window (two sessions side by side): these two keys tell it of a
 *  question here. Written only while a menu is open. */
const OPEN_KEY = 'menu-open-v1', ASKED_KEY = 'menu-asked-v1'
const OPEN_MAX_MS = 3_600_000, WATCH_MS = 1_000
/** The screen the person is on is read again this often: Steve builds, mines and eats while the menu is open. */
const AGAIN_MS = 3_000
let watch: { cancel: () => void } | null = null

/** Claude asks the person something, or is about to: the menu goes at once. Never throws. */
export function closeForQuestion($: EngineInterface): void {
  questions++
  if (isOpen || opening) later(() => closeNow($))
  else later(async () => {
    const at = await $.store.get(OPEN_KEY)
    const now = await $.clock.now()
    if (typeof at === 'number' && now - at < OPEN_MAX_MS) await $.store.set(ASKED_KEY, now)
  })
}
/** The session ends: so does its program. */
export function endOverlay($: EngineInterface): void {
  const t = token
  token = null
  if (t) later(() => endProgram($, t))
}

async function opened($: EngineInterface): Promise<void> {
  const from = await $.clock.now()
  watch?.cancel()
  let n = 0
  watch = $.clock.every(WATCH_MS, () => later(async () => {
    const asked = await $.store.get(ASKED_KEY)
    if (isOpen && typeof asked === 'number' && asked >= from) return closeNow($)
    if (isOpen && isScreen(page) && ++n % (AGAIN_MS / WATCH_MS) === 0) void refresh($, [page])
  }))
  await $.store.set(OPEN_KEY, from)
}
async function left($: EngineInterface): Promise<void> {
  isOpen = false
  watch?.cancel()
  watch = null
  later(() => tickKey($))
  forgetAnswer()
  await $.store.delete(OPEN_KEY).catch(() => undefined)
  if (drew) {
    drew = false
    // (a house drawn and left: it is kept as it was drawn, but Steve has not been told)
    if (await drawnDesign($)) await noticeToast($, 'Steve waits for you', 'Your house is drawn, not started: /hb house')
  }
  if (!changed) return
  changed = false
  await noticeToast($, 'Options saved', 'They stay on this PC')
}

/** The program ended. By itself after a long rest, that is all; with the menu open, it failed: the pane takes over. */
async function ended($: EngineInterface, mine: Child): Promise<void> {
  if (token === mine) {
    token = null
    // (one that ends as soon as it starts is not started for the key over and over)
    shortLives = (await $.clock.now()) - startedAt < SHORT_MS ? shortLives + 1 : 0
  }
  answer?.(false)
  if (!isOpen) return
  const at = page
  await left($)
  note($, 'the menu over the window ended while it was open; the pane takes over')
  if (at === 'home' || at === 'menu') await openInstead($, start === 'options' ? 'options' : 'menu')
  else if (isScreen(at)) await openInstead($, at === 'status' ? 'debug' : at)
  else await optionsPane($, PANE_PAGES[at] ?? 'options')
}

/** The pane's page nearest to one of this menu's. */
const PANE_PAGES: Record<string, GamePage> = { world: 'worldOptions', hud: 'video', chat: 'chat', motion: 'access', pictures: 'packs', more: 'controls', bars: 'video', days: 'worldOptions', skin: 'skin', video: 'video', packs: 'packs', access: 'access', controls: 'controls', worldOptions: 'worldOptions' }

async function optionsPane($: EngineInterface, at: GamePage): Promise<void> {
  // (the pane's open hook starts it at the main page: the page is set after it)
  if (await showPane($, PANES.options, OPTION_TITLES.options ?? 'Options', '/hb options')) await setScreens($, { page: at, said: null })
}

// ---------- what it says ----------
const PRESSES = new Set(['house', 'set', 'slide', 'undo', 'act'])
async function onLine($: EngineInterface, m: OverlayLine): Promise<void> {
  if (!PRESSES.has(m.t)) return hear($, m)
  // (before and after: a page read while the press was being done is as old as one read before it)
  heard++
  try { await hear($, m) } finally { heard++ }
}
async function hear($: EngineInterface, m: OverlayLine): Promise<void> {
  switch (m.t) {
    case 'shown':
      isOpen = true
      answer?.(true)
      return opened($)
    case 'fail':
      words = String(m.why ?? 'no reason given').slice(0, 200)
      note($, `the menu over the window: ${words}`)
      answer?.(false)
      return
    case 'closed': return left($)
    case 'go':
      page = m.page ?? page
      if (isScreen(page)) void refresh($, [page])
      return
    case 'house': return drewHouse($, m.rows ?? '')
    case 'side': return void (await $.store.set(SIDE_KEY, m.right === true))
    case 'set': return setTo($, m.id ?? '', m.i ?? -1)
    case 'slide': return setTo($, m.id ?? '', m.step ?? -1)
    case 'undo': return takeBack($)
    case 'act': return act($, m.id ?? '', m)
    // (not waited for: the menu it opens says "shown" on this same line of talk)
    case 'key': return later(() => keyPressed($))
    case 'on': return inFront($, m.name ?? '', m.mine === true)
    case 'spare': // (it ends by itself, and that is no failure)
      startedAt = shortLives = 0
      return
    case 'name': return keepName($, { ...called, seen: m.name ?? '' })
    case 'taken': return takenKey($, m.key ?? '')
    case 'eyes': return seenBy($, m.kind ?? '', m.addon === true)
    case 'instead': return otherKey($, m.key ?? '')
    case 'free':
      setKeyTaken(null)
      return putSeat($, ({ taken: _t, ...s }) => s)
  }
}

/** Keeps these options, as a press in the pane does. False when they could not be saved. */
async function save($: EngineInterface, o: Options, next: Options): Promise<boolean> {
  if (!(await saveOptions($, next))) {
    if (token) await tellProgram($, token, [{ t: 'toast', title: 'Not saved', text: 'That could not be saved just now; try again.' }])
    return false
  }
  changed = true
  if (next.menuKey !== o.menuKey || next.menus !== o.menus) await tickKey($)
  await syncTheme($, next)
  // (the footer spells out every figure while the band is hidden)
  if (next.hidden !== o.hidden) await tickFooter($)
  return true
}

// ---------- the menu's key ----------
// One program is enough for all sessions: that of the session on the screen, which it knows by the name in the title of
// Claude's window (tools/overlay/Key.cs). It says which session is there; the store carries that to the other sessions,
// and the one that is called so starts its own program; the other one then ends by itself. So a session needs its name.
// Claude Code says it to the hooks of a prompt and of a session's start; on some PCs those hooks do not run, so it is read
// from the session's own file too, where Claude Code keeps it. A session with no name yet (a new one) starts its program
// when the person is surely in it: they typed a prompt at this PC, or the pointer is on its bar. The program then reads
// the name from the window, and the file has it a moment later. A prompt from a phone starts nothing without a name, and
// with one the program itself looks whether this session is on the screen.
/** In the store. name: the session on the screen. by: the session whose program waits for the key (null: none yet).
 *  taken: a key another program on this PC has (said once). */
const SEAT_KEY = 'menu-key-v1'
type Seat = { name: string; by: string | null; taken?: string }
/** What this session is called: as Claude Code says it, and as the window said it. Kept for a reload of the mod. */
const calledA = atom({ plugin: 'hungerbar', key: 'menuName' } as const, null, { shape: 'menu-name-1' })
let called: HbMenuName = { told: '', seen: '' }
let calledRead = false
/** The program says this session is the one on the screen. */
let holds = false
/** The person came to this session before it had a name: its program starts once it has one. */
let unnamed = false
/** The key's line as sent last, and the key in it. */
let keySent = '', keyIs = ''
let startedAt = 0, shortLives = 0
const SHORT_MS = 60_000, SHORT_MAX = 3

/** Claude Code says what this session is called (its hooks' session_title). */
export function noteTitle(title: unknown): void {
  if (typeof title === 'string' && title.trim()) called = { ...called, told: title.trim() }
}
/** Claude Code writes a session's name in the session's own file, again and again, so it always stands near the end. Only
 *  this much of the end is read, and only the name is taken from it. */
export const NAME_TAIL = 65_536
const NAME_GAP_MS = 2_000
let nameAt = -Infinity
let nameRead: Promise<void> | null = null
/** The last name in the end of a session's file; '' with none in it. Pure. */
export function nameIn(end: string): string {
  const lines = end.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i]!.startsWith('{"type":"custom-title"')) continue
    try {
      const { customTitle } = JSON.parse(lines[i]!) as { customTitle?: unknown }
      if (typeof customTitle === 'string') return customTitle.trim()
    } catch {
      // (half written: the one before it)
    }
  }
  return ''
}
/** The name as the session's file has it now; at most once in NAME_GAP_MS. Never throws. */
function readName($: EngineInterface): Promise<void> {
  return (nameRead ??= (async () => {
    try {
      const now = await $.clock.now()
      if (now - nameAt < NAME_GAP_MS) return
      nameAt = now
      const { transcriptPath } = await $.session.info()
      if (!transcriptPath) return
      const { size } = await $.fs.stat(transcriptPath)
      noteTitle(nameIn(await $.fs.read(transcriptPath, { offset: Math.max(0, size - NAME_TAIL), length: NAME_TAIL })))
    } catch {
      // (a new session has no file yet)
    }
  })().finally(() => { nameRead = null }))
}
async function names($: EngineInterface): Promise<HbMenuName> {
  if (!calledRead) {
    calledRead = true
    const was = await read($, calledA)
    called = { told: called.told || was?.told || '', seen: called.seen || was?.seen || '' }
  }
  return called
}
async function keepName($: EngineInterface, now: HbMenuName): Promise<void> {
  called = now
  const was = await read($, calledA)
  if (was?.told !== now.told || was?.seen !== now.seen) await update($, calledA, () => now)
}

async function readSeat($: EngineInterface): Promise<Seat | null> {
  const s = (await $.store.get(SEAT_KEY)) as Partial<Seat> | null | undefined
  return s && typeof s === 'object' && typeof s.name === 'string' ? { name: s.name, by: typeof s.by === 'string' ? s.by : null, ...(typeof s.taken === 'string' ? { taken: s.taken } : {}) } : null
}
async function putSeat($: EngineInterface, change: (s: Seat) => Seat): Promise<void> {
  const was = await readSeat($), next = change(was ?? { name: '', by: null })
  if (JSON.stringify(next) !== JSON.stringify(was)) await $.store.set(SEAT_KEY, next)
}

/** The key to wait for, or '' where none is: Off, the menu beside the chat, or no place for the program. */
async function keyWanted($: EngineInterface): Promise<string> {
  const o = await readOptions($)
  if (o.menuKey === 'off' || o.menus !== 'window' || shortLives >= SHORT_MAX) return ''
  return (await overlayCan($)).can ? o.menuKey : ''
}
async function sendKey($: EngineInterface, key: string, here = false): Promise<void> {
  if (!token) return
  const { told, seen } = await names($)
  const line = { t: 'key', key, name: told, seen }, text = JSON.stringify(line)
  if (text === keySent && !here) return
  // (another key: whether it is free is said anew)
  if (key !== keyIs) setKeyTaken(null)
  keySent = text
  keyIs = key
  await tellProgram($, token, [here ? { ...line, here } : line])
  if (key) await keepName($, called)
}

/** Every few seconds, and after a change: the program is told the key and the name as they are now, and ends when no key
 *  is wanted; and this session starts one when it is the session on the screen and none waits for the key. Never throws. */
export async function tickKey($: EngineInterface): Promise<void> {
  try {
    const key = await keyWanted($)
    // (its name can come late, and change)
    if (key && (token ? !holds : unnamed)) await readName($)
    if (token) {
      if (key || keyIs) await sendKey($, key)
      if (!key && !isOpen && !opening && keySent) endOverlay($)
      return
    }
    if (!key) return
    const seat = await readSeat($), { told, seen } = await names($)
    setKeyTaken(seat?.taken ?? null)
    if (unnamed && (told || seen)) {
      if (await running($)) await sendKey($, key)
      return
    }
    if (!seat?.name || (seat.name !== told && seat.name !== seen)) return
    if (seat.by !== null && seat.by !== (await $.session.id())) return
    if (await running($)) await sendKey($, key)
  } catch {
    // the next one does it
  }
}
/** How the person came to this session. here: surely in it, at this PC (they typed a prompt, or the pointer is on its bar).
 *  bar: its bar came to the screen. far: a prompt that was not typed at this PC, which may show another session now. */
export type Came = 'here' | 'bar' | 'far'
/** The person came to this session: its program is started if there is none. A wrong guess costs nothing: the program looks
 *  at the window itself, and only the session on the screen gets the key. A Mac's program cannot read which session the
 *  window shows, so there this one's bar on the screen says it, and a prompt from afar does nothing. Never throws. */
export function atSession($: EngineInterface, how: Came): void {
  if (token && holds) return
  later(async () => {
    const key = await keyWanted($)
    const mac = systemName() === 'macos'
    if (!key || (mac && how === 'far')) return
    await readName($)
    const { told, seen } = await names($), known = !!told || !!seen
    // (on GNOME a program with no name gets the key only where no session on the screen has a program of its own)
    if (!token && !known && how !== 'here' && !(how === 'bar' && (await addonThere($)))) {
      unnamed = true
      return
    }
    if (!(await running($))) return
    // (of two sessions with no name yet, the one that asked last has the key)
    if (!known) keySent = ''
    await sendKey($, key, how === 'here' || mac)
  })
}

async function keyPressed($: EngineInterface): Promise<void> {
  if (isOpen) return closeNow($)
  const { can, now } = await overlayCan($)
  // (Claude waits for an answer: nothing goes in front of that)
  if (can && !now) return
  if ((await openOverlay($, 'menu')) === 'no') await openInstead($, 'menu')
}
/** The program says which session is on the screen now. */
async function inFront($: EngineInterface, name: string, mine: boolean): Promise<void> {
  holds = mine
  const by = mine ? await $.session.id() : null
  await putSeat($, (s) => (!mine && s.name === name && s.by !== null ? s : { ...s, name, by }))
}
/** A Mac that gives no program a key with Option alone: Control goes with it, which is said once. */
const TOLD_KEY = 'menu-key-told-v1'
async function otherKey($: EngineInterface, key: string): Promise<void> {
  setKeyInstead(key)
  if (isOpen) await sendPages($)
  if ((await $.store.get(TOLD_KEY)) === key) return
  await $.store.set(TOLD_KEY, key)
  await noticeToast($, `${keyWords(key)} opens the menu`, 'This Mac keeps the shorter one for typing')
}
/** Linux says how it can see Claude's window. On GNOME that takes one step of the person's, which is said once. */
async function seenBy($: EngineInterface, kind: string, wants: boolean): Promise<void> {
  const was = menuAddon()
  setAddon(kind === 'gnome' ? 'in' : wants ? 'ask' : null)
  // (a menu or a pane that is open already gets the button too; one that is still opening is sent the pages again once
  // it shows)
  if (menuAddon() !== was) {
    if (isOpen) await sendPages($)
    $.ui.invalidate('ui.render')
  }
  if (kind === 'gnome') return freshAddon($)
  if (!wants || (await $.store.get(TOLD_KEY)) === 'setup') return
  await $.store.set(TOLD_KEY, 'setup')
  await noticeToast($, 'One step for the menu\'s key', 'Type /hb setup')
}
/** The button of that step: puts the extension in, or takes it out. */
async function addonAct($: EngineInterface): Promise<void> {
  const { title, text } = await addonStep($, menuAddon() === 'in')
  if (isOpen) await sendPages($)
  if (token) await tellProgram($, token, [{ t: 'toast', title, text }])
}
/** The game's own menu; on GNOME with that step in it, under the key, and in the words of what a press does now. */
function gameMenu(): typeof GAME_MENU {
  const step = menuAddon()
  if (!step) return GAME_MENU
  return GAME_MENU.map((p) => (p.id !== 'controls' || !('items' in p) ? p : { ...p, items: [...p.items, { id: 'menuAddon', label: ADDON_STEP[step].label, wide: true }] })) as typeof GAME_MENU
}
async function takenKey($: EngineInterface, key: string): Promise<void> {
  if (key !== keyIs) return
  setKeyTaken(key)
  const words = rowOf('menuKey')?.values.find((v) => v.value === key)?.label ?? key
  const was = await readSeat($)
  await putSeat($, (s) => ({ ...s, taken: key }))
  if (isOpen && token) {
    sent.delete('more')
    await sendPages($)
    await tellProgram($, token, [{ t: 'toast', title: `${words} is taken`, text: 'Pick another key' }])
  } else if (was?.taken !== key) await noticeToast($, `${words} is taken`, 'Pick another key: Options, Controls')
}

/** The pages as they are now, and the last change. The program already shows what a press should give: the pages go again
 *  even when nothing changed, so a press that did nothing is seen to have done nothing. */
async function tell($: EngineInterface, id: string): Promise<void> {
  for (const s of sections) if (s.rows.some((r) => r.id === id)) sent.delete(s.id)
  if (isScreen(id)) sent.delete(id)
  await sendPages($, isScreen(id) ? [id] : [])
  if (token) await tellProgram($, token, [lastLine()])
}

/** One change: made, kept, remembered for Undo, told. `text` names it once the pages say what it is now. */
async function make($: EngineInterface, id: string, change: (o: Options) => Options, text: () => string): Promise<void> {
  const o = await readOptions($)
  const next = change(o)
  const was: Record<string, unknown> = {}
  const old = o as unknown as Record<string, unknown>, now = next as unknown as Record<string, unknown>
  for (const k of new Set([...Object.keys(old), ...Object.keys(now)])) if (JSON.stringify(old[k]) !== JSON.stringify(now[k])) was[k] = old[k]
  if (Object.keys(was).length && (await save($, o, next))) {
    sections = overlaySections(next, optionFacts(), { show: await showing($), days: daysOpen(await $.clock.now()) }, `Hungerbar ${VERSION}`, updateState())
    const before = undo.at(-1)
    // (a slider on its way is one change: Undo goes back to where it stood)
    if (before && before.id === id && rowOf(id)?.slider) before.text = text()
    else undo = [...undo, { id, text: text(), was }].slice(-UNDO_MAX)
  }
  await tell($, id)
}

async function setTo($: EngineInterface, id: string, i: number): Promise<void> {
  if (id === 'held') { await toggleHeld($); return tell($, 'house') }
  if (id === 'hidden') return make($, id, (o) => (o.hidden === (i === 1) ? o : { ...o, hidden: i === 1 }), () => changeWords(sections, id, i))
  const v = rowOf(id)?.values[i]
  if (v) await make($, id, (o) => setOption(o, id, v.value, optionFacts()), () => changeWords(sections, id, i))
}

async function takeBack($: EngineInterface): Promise<void> {
  const c = undo.at(-1)
  if (!c) return
  if (c.rows !== undefined) {
    if (await drawDesign($, c.rows)) undo = undo.slice(0, -1)
    return tell($, 'house')
  }
  const o = await readOptions($)
  if (await save($, o, { ...o, ...c.was } as Options)) undo = undo.slice(0, -1)
  await tell($, c.id)
}

/** What changed the options by a pane's own press: one change, remembered for Undo. */
async function by($: EngineInterface, id: string, text: string, work: () => Promise<void>): Promise<void> {
  const old = (await readOptions($)) as unknown as Record<string, unknown>
  await work()
  const now = (await readOptions($)) as unknown as Record<string, unknown>
  const was: Record<string, unknown> = {}
  for (const k of new Set([...Object.keys(old), ...Object.keys(now)])) if (JSON.stringify(old[k]) !== JSON.stringify(now[k])) was[k] = old[k]
  if (Object.keys(was).length) { changed = true; undo = [...undo, { id, text, was }].slice(-UNDO_MAX) }
  await tell($, id)
}
/** The house was drawn on: kept as the design being drawn, one change for Undo. */
async function drewHouse($: EngineInterface, rows: string, text = 'You drew on the house'): Promise<void> {
  const was = await drawnDesign($)
  if (await drawDesign($, rows.split('/'))) { drew = true; undo = [...undo, { id: 'house', text, was: {}, rows: was }].slice(-UNDO_MAX) }
  await tell($, 'house')
}

/** A special day now, over the person's own world: the last seconds before the New Year and the fireworks (the demo of
 *  /hb demo new year 23:30), or Christmas. It ends by itself. */
const SHOW_IN_MS = 14_000, SHOW_MS = 75_000
type Day = 'new year' | 'christmas'
async function showing($: EngineInterface): Promise<Day | null> {
  const name = (await read($, demoA))?.name ?? ''
  return /^new year/.test(name) ? 'new year' : name === 'christmas' ? 'christmas' : null
}
async function show($: EngineInterface, day: Day | null): Promise<void> {
  if (!day) {
    heldWrote($, demoA, await update($, demoA, () => null))
    return
  }
  const t0 = await $.clock.now()
  heldWrote($, demoA, await update($, demoA, () => (day === 'new year' ? { name: 'new year countdown', t0, at: t0 + SHOW_IN_MS } : { name: 'christmas', t0 })))
  await armOneShot($)
  $.clock.after(SHOW_MS, () => later(async () => {
    if ((await read($, demoA))?.t0 === t0) await show($, null)
  }))
}

/** The panes that stand in for the screens where the menu cannot be over the window. */
const PANES_OF = {
  inventory: { title: 'Inventory', command: '/hb inventory' },
  statistics: { title: 'Statistics', command: '/hb stats' },
  debug: { title: 'Debug', command: '/hb debug' },
} as const

/** The pictures from the person's own game: the folder as typed, %APPDATA% put in. The answer is said in the menu. */
async function getPictures($: EngineInterface, typed: string): Promise<void> {
  const say = async (title: string, text: string) => { if (token) await tellProgram($, token, [{ t: 'toast', title, text }]) }
  const from = (typed.trim() || gameFolderHere()).replace(/%APPDATA%/i, () => 'APPDATA')
  const home = /^APPDATA/.test(from) ? await $.env.get('APPDATA') : ''
  const path = /^APPDATA/.test(from) ? (home ?? '') + from.slice(7) : from
  await say('One moment', 'Getting the pictures from your game...')
  const r = await importFrom($, path)
  await say(r.ok ? 'Done' : 'That did not work', r.message)
  await tell($, 'importTextures')
}

async function act($: EngineInterface, id: string, m: OverlayLine): Promise<void> {
  const look = LOOKS.find((l) => id === `looks.${l.id}`)
  if (look) return make($, 'looks', (o) => Object.entries(look.set).reduce((n, [k, v]) => setOption(n, k, v, optionFacts()), o), () => `Look: ${look.name}`)
  // ---------- the house
  const ready = id.startsWith('houses.') ? presetOf(id.slice(7)) : id === 'front.clear' ? presetOf('empty') : undefined
  if (ready) return drewHouse($, ready.rows.join('/'), ready.name === 'Empty' ? 'Cleared the front' : `Started from: ${ready.name}`)
  // ---------- the hotbar: slot.<0-8>.<what>
  const slot = /^slot\.([0-8])\.(put|pin|steve|empty)$/.exec(id)
  if (slot) {
    const i = Number(slot[1]), what = slot[2]
    const text = `Hotbar slot ${i + 1}: ${what === 'steve' ? 'Steve chooses' : what === 'empty' ? 'kept empty' : 'kept'}`
    return by($, 'inventory', text, () => (what === 'pin' ? togglePin($, i) : setHotbarSlot($, i, { k: what === 'put' && m.item ? m.item : null, pin: what !== 'steve' })))
  }
  if (id.startsWith('fill.')) {
    const item = Object.values(itemsOf(await readLists($))).flat().find((x) => itemKey(x) === id)
    if (item) await pressItem($, item)
    return
  }
  switch (id) {
    case 'house.here':
      drew = false
      await applyHere($)
      undo = undo.filter((c) => c.rows === undefined)
      return tell($, 'house')
    case 'house.default': await makeDefault($); return tell($, 'house')
    case 'front.usual':
    case 'front.none':
      drew = false
      await houseAct($, id === 'front.none' ? 'off' : 'use-default')
      undo = undo.filter((c) => c.rows === undefined)
      return tell($, 'house')
    case 'hotbar.first': return by($, 'inventory', 'Hotbar: Steve chooses', () => resetHotbar($))
    // (a day whose time it is not cannot be started here, one that runs can be stopped)
    case 'open.show':
    case 'day.newyear':
      if (!(await showing($)) && !daysOpen(await $.clock.now()).newyear) return
      await show($, (await showing($)) === 'new year' || (id === 'open.show' && (await showing($))) ? null : 'new year')
      return tell($, 'open')
    case 'day.christmas':
      if (!(await showing($)) && !daysOpen(await $.clock.now()).christmas) return
      await show($, (await showing($)) === 'christmas' ? null : 'christmas')
      return tell($, 'open')
    case 'status.lab': return void (await openLab($))
    case 'menuAddon': return addonAct($)
    case 'importTextures': return getPictures($, m.text ?? '')
    // (not waited for: it asks GitHub, or gets the new one)
    case 'update': return later(() => pressUpdate($, VERSION, () => later(() => tell($, 'update'))))
    case 'useAllGame':
    case 'useAllMine': return make($, id, (o) => applyAction(o, id, getUserConfig(), optionFacts()), () => (id === 'useAllGame' ? 'Everything from Minecraft' : 'Everything ours'))
    case 'resetAll': return make($, id, (o) => applyAction(o, 'resetAll', getUserConfig(), optionFacts()), () => 'Everything reset')
  }
}
