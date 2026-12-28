// Types of screens.js (hand-written; keep in step with it). The game screens as pictures, and OPTION_PAGES.
import type { HudView } from '../core.js'
import type { HudMoments } from './hud.js'
import type { TipLine } from './kit.js'

export type OptionNeed = 'pack' | 'probeToolRow' | 'overlay' | 'menuWindow' | 'numbers' | 'hotbar' | 'moving'
export type OptionPage = 'options' | 'hud' | 'textures' | 'world' | 'motion' | 'appLook' | 'readings'
export type OptionAction = 'resetAll' | 'importTextures' | 'useAllGame' | 'useAllMine'
export type OptionScalar = string | number | boolean
/** One step of an option. needs: a name in OPTION_NEEDS; while unmet this value is skipped. */
export type OptionValue = { value: OptionScalar; label: string; needs?: OptionNeed }
/** One row of a page: a "Name: Value" button, a "..." button that opens a page, or a button that does something. */
export type OptionRow = {
  key: string
  label: string
  /** The steps in order; empty for a button that opens a page or does something. */
  values: OptionValue[]
  /** One line in plain words: the tooltip. */
  tip: string
  /** The first-load value (an install option of the same key wins). */
  def?: OptionScalar
  needs?: OptionNeed
  group?: string
  opens?: OptionPage
  action?: OptionAction
  slider?: boolean
  footer?: boolean
  /** A texture piece: the compare page's family key. */
  family?: string
  /** The hudSvg option it feeds today. */
  look?: 'hidden' | 'band' | 'scale' | 'figures' | 'news' | 'toast' | 'ground' | 'motion' | 'reducedMotion'
  /** drawn across the list (310), on a row of its own. */
  wide?: boolean
}
/** What the mod knows about this PC. */
export type OptionFacts = { pack?: boolean; probeToolRow?: boolean; overlay?: boolean; packLabel?: string; packCount?: number; keyTaken?: string | null; menuAddon?: 'ask' | 'in' }
/** Another program on this PC has the menu's key (facts.keyTaken: the key it was), and the words for it. */
export function keyIsTaken(values: Readonly<Record<string, unknown>>, facts: OptionFacts | null | undefined): boolean
export const KEY_TAKEN: string

export const OPTION_PAGES: Readonly<Record<OptionPage, readonly OptionRow[]>>
export const OPTION_NEEDS: Readonly<Record<OptionNeed, { fact?: 'pack' | 'probeToolRow' | 'overlay'; option?: string; is?: OptionScalar; not?: OptionScalar; why: string; short?: string }>>
export const OPTION_TITLES: Readonly<Record<OptionPage, string>>
/** The first-load value of every key that has values. */
export function optionDefaults(): Record<string, OptionScalar>
export function texturesInfo(facts: Record<string, unknown>): string
export function needMet(needs: OptionNeed | undefined, values: Readonly<Record<string, unknown>>, facts: OptionFacts | null | undefined): boolean
/** The words on a row's button: "Name: Value", or the label alone. */
export function optionLabel(row: OptionRow, values?: Readonly<Record<string, unknown>>, facts?: OptionFacts): string
export const OPTION_W: number
export const OPTION_HEAD: number
export const OPTION_FOOT: number
export const OPTION_ROW: number
export const OPTION_GROUP: number

export type OptionsPictureOpts = {
  values?: Readonly<Record<string, unknown>>
  facts?: OptionFacts
  /** A row key, 'reset' or 'done': that button lit, with its tooltip. */
  hover?: string
  /** 'header': the title strip alone (the real pane's header). */
  part?: 'header'
  idPrefix?: string
}
export function optionsPage(page?: OptionPage, scale?: number, o?: OptionsPictureOpts): string
export function optionsMain(scale?: number, o?: OptionsPictureOpts): string
export function optionsHud(scale?: number, o?: OptionsPictureOpts): string
export function optionsTextures(scale?: number, o?: OptionsPictureOpts): string
export function optionsWorld(scale?: number, o?: OptionsPictureOpts): string
export function optionsMotion(scale?: number, o?: OptionsPictureOpts): string
export function optionsAppLook(scale?: number, o?: OptionsPictureOpts): string
export function optionsReadings(scale?: number, o?: OptionsPictureOpts): string
export const OPTION_SCREENS: Readonly<Record<OptionPage, (scale?: number, o?: OptionsPictureOpts) => string>>
/** The old name for the main page. */
export function options(scale?: number, hover?: string): string

/** the game's own Options screens. */
export type GamePage = 'options' | 'online' | 'skin' | 'video' | 'controls' | 'mouse' | 'language' | 'chat' | 'packs' | 'access' | 'worldOptions'
/** A row key | a heading | a row under the game's word for it | a "..." button | a greyed-out button of the game's. */
export type GameItem = string | { group: string } | { key: string; label?: string; wide?: boolean } | { opens: GamePage; label: string; tip: string } | { grey: string; label: string; why: string } | { act: string; label: string; tip: string; wide?: boolean }
export type GamePageSpec = {
  title: string
  /** Where Done goes: a page, 'menu' (the Game Menu), or null (the main page: out of Options). */
  parent: GamePage | 'menu' | null
  main?: boolean
  /** A page whose game screen is not a list of buttons, drawn as one here. */
  list?: boolean
  /** The rows of this OPTION_PAGES page, with its groups, in place of items. */
  from?: OptionPage
  top?: readonly GameItem[]
  items: readonly GameItem[]
  footer?: readonly string[]
}
export const GAME_PAGES: Readonly<Record<GamePage, GamePageSpec>>
export const GAME_PAGE_IDS: readonly GamePage[]
export const ADDON_STEP: Readonly<Record<'ask' | 'in', { label: string; tip: string }>>
export function rowByKey(key: string): OptionRow | null
export function pageItems(page: GamePage): readonly GameItem[]
/** One button of a game page, where the picture draws it. */
export type GameButton = {
  id: string
  kind: 'row' | 'opens' | 'grey' | 'act' | 'reset' | 'done'
  label: string
  tip: string
  x: number
  y: number
  w: number
  row?: OptionRow
  opens?: GamePage
  why?: string
  disabled?: boolean
}
export type GameLayout = { page: GamePage; title: string; W: number; H: number; head: number; info: string; buttons: GameButton[]; groups: { t: string; y: number }[]; parent: GamePage | 'menu' | null }
export function gamePageLayout(page?: GamePage, values?: Readonly<Record<string, unknown>>, facts?: OptionFacts): GameLayout
export function gameOptionsPage(page?: GamePage, scale?: number, o?: { values?: Readonly<Record<string, unknown>>; facts?: OptionFacts; hover?: string; idPrefix?: string }): string

/** o.part 'header': the title over the world only (the pane's buttons are the app's own). */
export function gameMenu(scale?: number, hover?: string, o?: { part?: 'header'; idPrefix?: string }): string
export function debug(scale?: number): string
/** rows: [what it is, the figure as drawn, with its unit] ("Week left", "25%"). */
export function scoreboard(scale?: number, rows?: [string, string | number][]): string

/** Tab -> [item, name, what it does]. */
export const CREATIVE_TABS: Readonly<Record<string, [string, string, string][]>>
export const CREATIVE_LADDER: string[][]
export type InventoryEffect = { key: string; fx?: string; icon?: string; name: string; timer: string; ambient?: boolean; tip: TipLine[] }
export function creative(scale?: number, tab?: string, query?: string, hoverIndex?: number, o?: { effects?: InventoryEffect[]; hoverEffect?: number; idPrefix?: string }): string
/** The band's effect facts as the inventory's effect bars. clock(ms) formats a time (default: this PC's HH:MM). */
export function inventoryEffects(view: HudView, opts?: { now?: number; moments?: HudMoments; clock?: (ms: number) => string }): InventoryEffect[]

export type StatsData = {
  General: [string, string][]
  Blocks: { cols: { icon: string; name: string }[]; rows: { name: string; item: string; v: number[] }[] }
  Items: { cols: { icon: string; name: string }[]; rows: { name: string; item: string; v: number[] }[] }
  Mobs: { name: string; lines: string[] }[]
}
export const STATS: StatsData
export const STAT_TABS: ('General' | 'Blocks' | 'Items' | 'Mobs')[]
/** o.controls false: no tabs and no Done drawn (the pane's are the app's own buttons); the tab's name is the title. */
export function statistics(scale?: number, tab?: string, o?: { data?: StatsData; hoverColumn?: number; hoverTab?: string; idPrefix?: string; controls?: boolean; first?: number }): string
/** a Statistics tab's rows: the list's top and bottom, the first row's offset, each row's height, how many show. */
export function statRows(tab: string, bare?: boolean): { top: number; bottom: number; first: number; each: number; fit: number }
/** the game's list scroll bar, x and the list's top and bottom, the content's height and how far it is scrolled (px). */
export function scrollBar(d: unknown, x: number, y0: number, y1: number, content: number, scrolled: number): string
