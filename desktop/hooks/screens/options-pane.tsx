// The Options screens as the game's own: the game's Options screen with its ten buttons, and its
// pages (look/screens.js GAME_PAGES), each holding the mod's options where the game keeps the same kind of thing. The
// picture is the whole page as the game draws it, with the values in use; under it the app's own Buttons, one for each
// of the picture's buttons, in the same order and with the same words, each with its tip beside it (the game shows the
// tip on hover; a picture cannot be hovered). A value Button steps to the next value and applies at once; a "..."
// Button opens its page; Done goes back a page (the main page's Done leaves Options); a greyed-out Button (the game's,
// with nothing of the mod's behind it) and an option whose needs are unmet say why and change nothing. Reset everything
// (the main page) asks first. The packs page also has the pack's status line and the import: a folder Input and Import.
import type { EngineInterface, RenderElement } from 'claude-code'

import { getUserConfig, importFrom, noticeToast, optionFacts, readOptions, readTextures, saveOptions } from '../deps.ts'
import { GAME_PAGES, gameOptionsPage, gamePageLayout } from '../look/screens.js'
import type { GameButton, GamePage } from '../look/screens.js'
import { syncTheme } from '../sites/app-theme.ts'
import { applyAction, needMet, OPTION_NEEDS, optionLabel, stepOption } from '../options.ts'
import type { OptionFacts, OptionRow, Options } from '../options.ts'
import type { TexState } from '../textures.ts'
import { readScreens, say, setScreens } from './act.ts'
import type { HbScreens } from './act.ts'
import { addonStep } from '../overlay-gnome.ts'
import { menuAddon, systemName } from '../overlay-run.ts'
import { closePane, picture, saidLine } from './parts.tsx'
import type { Site } from './parts.tsx'

export const OPTIONS_ID = 'hb-options'
/** Which pane: the Game Menu's (Done on the main page, and on World Options, goes back to the menu) or the Options
 *  pane's own (it closes). */
export type Where = 'hb-menu' | 'hb-options'
const hereOf = (where: Where, page: GamePage) => `${where}:${page}`
/** A page id as stored (an older one, from before the game's pages, reads as the main page). */
export const pageOf = (p: unknown): GamePage => (typeof p === 'string' && p in GAME_PAGES ? (p as GamePage) : 'options')

/** Why a row cannot be pressed now, or null. */
export function rowWhy(row: OptionRow, o: Options, facts: OptionFacts): string | null {
  return row.needs && !needMet(row.needs, o, facts) ? OPTION_NEEDS[row.needs].why : null
}

/** Why a press changed nothing: the first value it could not step to, by its need. */
function valueWhy(row: OptionRow, o: Options, facts: OptionFacts): string {
  const v = row.values.find((x) => x.needs && !needMet(x.needs, o, facts))
  return v?.needs ? OPTION_NEEDS[v.needs].why : 'There is nothing else to choose here.'
}

async function setPage($: EngineInterface, where: Where, page: GamePage): Promise<void> {
  await setScreens($, where === 'hb-menu' ? { menuPage: page, said: null } : { page, said: null })
}

/** an option was changed and kept since the Options were last left: leaving them says so in the
 *  game's plain system toast. */
let changed = false
async function keep($: EngineInterface, where: Where, page: GamePage, next: Options, now: Options): Promise<void> {
  if (next !== now && !(await saveOptions($, next))) {
    await say($, hereOf(where, page), 'That could not be saved just now; try again.')
    return
  }
  if (next !== now) changed = true
  // the app's look follows a press at once (Chat look, Colours, Behind chat, Veil, a reset): the pane sends it itself,
  // as the options' state.set hook (sites/extras.tsx) was not run for a press in the test kit; it sends nothing
  // when the look did not change, and nothing twice when that hook runs too
  if (next !== now) await syncTheme($, next)
  const s = await readScreens($)
  if (s.said && s.said.pane === hereOf(where, page)) await say($, hereOf(where, page), null)
}

/** The button of a page with this id, as the page lays it out now. */
async function buttonOf($: EngineInterface, page: GamePage, id: string): Promise<GameButton | null> {
  const o = await readOptions($)
  return gamePageLayout(page, o, optionFacts()).buttons.find((b) => b.id === id) ?? null
}

/** A press on a value row: do its action, or step its value (nothing when its needs are unmet). */
async function pressRow($: EngineInterface, where: Where, page: GamePage, row: OptionRow): Promise<void> {
  const o = await readOptions($)
  const facts = optionFacts()
  const why = rowWhy(row, o, facts)
  if (why) return say($, hereOf(where, page), why)
  if (row.action === 'importTextures') return doImport($, where)
  if (row.action) return keep($, where, page, applyAction(o, row.action, getUserConfig(), facts), o)
  const next = stepOption(o, row.key, facts)
  // no step, or a step onto the value the button already shows (the stored one could not be used): it says why
  const shown = (x: Options) => optionLabel(row, x, facts).replace(/ \([^)]*\)$/, '')
  if (next === o || shown(next) === shown(o)) return say($, hereOf(where, page), valueWhy(row, o, facts))
  return keep($, where, page, next, o)
}

/** A press on any Button of a page, by its id (look/screens.js gamePageLayout): a value row steps, a "..." opens its
 *  page, a greyed-out one says why, Reset everything asks then resets, Done goes back. */
export async function pressButton($: EngineInterface, where: Where, page: GamePage, id: string): Promise<void> {
  const b = await buttonOf($, page, id)
  if (!b) return
  if (b.kind === 'opens' && b.opens) return setPage($, where, b.opens)
  if (b.kind === 'grey') return say($, hereOf(where, page), `${b.why ?? 'Nothing of Hungerbar\'s is here'}.`)
  if (b.kind === 'act') return pressAddon($, where, page)
  if (b.kind === 'reset') return pressReset($, where, page)
  if (b.kind === 'done') return pressDone($, where, page)
  if (b.row) return pressRow($, where, page, b.row)
}

/** Reset everything asks first: a second press within this long does it (every option on every page, no undo). */
export const RESET_ALL_CONFIRM_MS = 10_000
let resetAllAskedAt: number | null = null

/** Reset everything (the main page): only on a second press, after it said what it does. */
export async function pressReset($: EngineInterface, where: Where, page: GamePage): Promise<void> {
  const o = await readOptions($)
  const now = await $.clock.now()
  if (resetAllAskedAt === null || now - resetAllAskedAt > RESET_ALL_CONFIRM_MS) {
    resetAllAskedAt = now
    return say($, hereOf(where, page), 'Press Reset everything again to put every option on every page back to how it was at install.')
  }
  resetAllAskedAt = null
  await keep($, where, page, applyAction(o, 'resetAll', getUserConfig(), optionFacts()), o)
  return say($, hereOf(where, page), 'Every option is back to how it was at install.')
}

/** GNOME's one step: put in at once, taken out only on a second press, after it said what that does. */
let dropAskedAt: number | null = null
async function pressAddon($: EngineInterface, where: Where, page: GamePage): Promise<void> {
  const out = menuAddon() === 'in', now = await $.clock.now()
  if (out && (dropAskedAt === null || now - dropAskedAt > RESET_ALL_CONFIRM_MS)) {
    dropAskedAt = now
    return say($, hereOf(where, page), 'Press it again to take the GNOME extension out. The menu then has no key.')
  }
  dropAskedAt = null
  const { title, text } = await addonStep($, out)
  return say($, hereOf(where, page), `${title}: ${text}.`)
}

/** Done: back a page, as the game's Done; from the main page (or World Options in the Game Menu) out of Options: to
 *  the Game Menu, or the Options pane closes. */
export async function pressDone($: EngineInterface, where: Where, page: GamePage): Promise<void> {
  const parent = GAME_PAGES[page]?.parent ?? null
  if (parent && parent !== 'menu') return setPage($, where, parent)
  if (changed) {
    changed = false
    await noticeToast($, 'Options saved', 'They stay on this PC')
  }
  if (where === 'hb-menu') return setScreens($, { menu: 'menu', said: null })
  await closePane($, OPTIONS_ID)
}

/** The folder typed on the packs page. */
export async function typePath($: EngineInterface, text: string): Promise<void> {
  await setScreens($, { importPath: text })
}

/** Import: runs the importer on the folder typed (or given), then says what happened in plain words. */
export async function doImport($: EngineInterface, where: Where, given?: string): Promise<void> {
  const here = hereOf(where, 'packs')
  const path = (given ?? (await readScreens($)).importPath).trim()
  if (given !== undefined) await setScreens($, { importPath: given })
  if (!path) return say($, here, 'Type where your game is first: its folder (.minecraft) or its .jar file.')
  await say($, here, 'Importing the pictures from your game...')
  const r = await importFrom($, path)
  await say($, here, r.message)
}

/** The packs page's status line: what was imported, or that nothing was. */
export function packLine(t: TexState, o: Options, facts: OptionFacts): string {
  const set = o.textureSet === 'game' && facts.pack ? 'Minecraft' : 'Ours'
  if (t.status === 'loaded' || facts.pack) return `In use: ${set}. From your game: ${t.label || facts.packLabel || 'imported'}${t.count || facts.packCount ? `, ${t.count || facts.packCount} pictures` : ''}, kept on this PC.`
  if (t.status === 'error') return `In use: Ours. The imported pictures could not be read: import them again.`
  return 'In use: Ours. No game files found on this PC: import them below.'
}

/** One Button and its tip (and why it cannot be chosen, when so). */
function buttonParts($: EngineInterface, site: Site, where: Where, page: GamePage, b: GameButton): RenderElement {
  const { Box, Button, Text } = site.ui
  const tip = b.kind === 'grey' ? `${b.tip}.` : b.why ? `${b.tip}. ${b.why}.` : b.tip
  return (
    <Box key={`row-${b.id}`} flexDirection="row" gap={1}>
      <Button key={`opt-${b.id}`} dimColor={b.disabled ? true : undefined} onPress={() => void pressButton($, where, page, b.id)}>{b.label}</Button>
      <Text dimColor>{tip}</Text>
    </Box>
  )
}

/** Where the game keeps its files on this system, shown in the empty field. */
export const gameFolder = (on: string = systemName()): string =>
  on === 'macos' ? '~/Library/Application Support/minecraft' : on === 'linux' ? '~/.minecraft' : 'C:\\Users\\you\\AppData\\Roaming\\.minecraft'

/** The import part of the packs page: its tip, the folder Input and the Import button. */
function importParts($: EngineInterface, site: Site, where: Where, s: HbScreens, b: GameButton): RenderElement {
  const { Box, Button, Input, Text } = site.ui
  return (
    <Box key="row-import" flexDirection="column" gap={1}>
      <Text dimColor>{b.tip}.</Text>
      <Box flexDirection="row" gap={1}>
        <Input key="tex-path" label="Your game's folder or .jar" placeholder={gameFolder()} value={s.importPath} onInput={(v) => void typePath($, v)} onSubmit={(v) => void doImport($, where, v)} />
        <Button key="tex-import" variant="primary" onPress={() => void doImport($, where)}>Import</Button>
      </Box>
    </Box>
  )
}

/** The line under the footer: where Done goes, and Esc. */
function footLine(page: GamePage, where: Where): string {
  const parent = GAME_PAGES[page]?.parent ?? null
  const done = parent && parent !== 'menu' ? `Done goes back to ${GAME_PAGES[parent].title}` : where === 'hb-menu' ? 'Done goes back to the Game Menu' : 'Done closes Options'
  const reset = GAME_PAGES[page]?.main ? 'Reset everything puts every option on every page back to how it was at install (press it twice). ' : ''
  return `${reset}${done}. Esc closes.`
}

/** An Options page in a pane: the game's screen as the picture, then its buttons as the app's own. */
export async function drawOptions($: EngineInterface, site: Site, where: Where): Promise<RenderElement> {
  const { Box, Button, Text } = site.ui
  const s = await readScreens($)
  const page = pageOf(where === 'hb-menu' ? s.menuPage : s.page)
  const o = await readOptions($)
  const tex = await readTextures($)
  const facts = optionFacts()
  const lay = gamePageLayout(page, o, facts)
  const spec = GAME_PAGES[page]
  const head = picture(site, `the ${lay.title} page`, () => gameOptionsPage(page, 2, { values: o, facts, idPrefix: 'hbo-' }), `${lay.title}${page === 'packs' ? `. ${packLine(tex, o, facts)}` : ''}`)
  const body: RenderElement[] = []
  const foot: RenderElement[] = []
  // the headings in the list, each before the first button under it
  const heads = [...lay.groups]
  for (const b of lay.buttons) {
    if (b.kind === 'reset' || b.kind === 'done') {
      foot.push(<Button key={b.kind === 'done' ? 'opt-done' : 'opt-reset'} variant={b.kind === 'done' ? 'primary' : undefined} onPress={() => void pressButton($, where, page, b.id)}>{b.label}</Button>)
      continue
    }
    while (heads.length && heads[0]!.y < b.y) body.push(<Text key={`group-${heads[0]!.t}`} bold>{heads.shift()!.t}</Text>)
    body.push(b.row?.action === 'importTextures' ? importParts($, site, where, s, b) : buttonParts($, site, where, page, b))
  }
  return (
    <Box flexDirection="column" gap={1}>
      {head ?? <Text bold>{lay.title}</Text>}
      {page === 'packs' ? <Text key="pack-line">{packLine(tex, o, facts)}</Text> : null}
      {spec?.list ? <Text key="list-note" dimColor>{page === 'packs' ? 'The game\'s own screen here is two lists of whole packs; Hungerbar\'s pictures go piece by piece, so they are buttons.' : 'The game\'s own screen here is a list of languages; Hungerbar has one choice of words, so it is a button.'}</Text> : null}
      <Box flexDirection="column" gap={1}>{body}</Box>
      {saidLine(site, s.said, hereOf(where, page))}
      <Box flexDirection="row" gap={1}>{foot}</Box>
      <Text dimColor>{footLine(page, where)}</Text>
    </Box>
  )
}
