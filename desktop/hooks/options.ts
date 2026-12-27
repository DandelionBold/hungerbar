// The Options store: every option the person can set, one object kept whole in $.store under 'options-v1' and
// mirrored in the 'options' atom so every site redraws on a change. Keys and values are the look's OPTION_PAGES
// (look/screens.js), which RULINGS.md "Options: the user can configure everything" lists; the install options
// (plugin.json userConfig) are the starting values. Pure but for loadOptions / saveOptions, which take the engine's
// `$` by shape only (no import of the engine), so node:test can run all of it.
import './world-rows.ts'
import { needMet, OPTION_NEEDS, OPTION_PAGES, optionDefaults } from './look/screens.js'
import type { OptionAction, OptionFacts, OptionPage, OptionRow, OptionScalar } from './look/screens.js'
import type { HudMoments, HudOpts } from './look/hud.js'
import { hotbarOf } from './look/items.js'
import type { HotbarSlot } from './look/items.js'
import { COUNT_MS } from './look/newyear.js'
import { CHAT_LOOKS } from './look/theme.js'
import { heldWrote } from './held.ts'

export { OPTION_NEEDS, OPTION_PAGES, OPTION_TITLES, optionLabel, needMet } from './look/screens.js'
export type { OptionAction, OptionFacts, OptionPage, OptionRow, OptionValue } from './look/screens.js'

/** Every option, by OPTION_PAGES key (kept equal to desktop/types/index.d.ts's copy by test/desktop-options.test.ts). */
export type Options = {
  // options (the main page)
  hidden: boolean
  // hud
  place: 'band' | 'corner' | 'both'
  band: 'compact' | 'full'
  size: 2 | 3 | 'auto'
  menuRow: boolean
  menus: 'window' | 'chat'
  /** The menu over the window as the game's Esc menu, or as a list at a side of it. */
  menuStyle: 'game' | 'side'
  /** The key that opens and closes the menu over the window (Windows): held only while Claude is in front. */
  menuKey: 'alt+e' | 'alt+m' | 'alt+h' | 'ctrl+shift+h' | 'off'
  pointer: 'off' | 'on'
  numbers: boolean
  numbersSession: boolean
  numbersWeek: boolean
  numbersContext: boolean
  levelSpot: 'context' | 'compactions'
  showHearts: boolean
  showFood: boolean
  showBubbles: boolean
  showXp: boolean
  showLevel: boolean
  showHotbar: boolean
  showHeldName: boolean
  showNews: boolean
  bossBar: 'low' | 'always' | 'off'
  bossOther: boolean
  showEffects: boolean
  showToasts: boolean
  showHelperDots: boolean
  showTooltips: boolean
  showDeathScreen: boolean
  itemPickaxe: boolean
  itemBook: boolean
  itemIngot: boolean
  itemEmerald: boolean
  itemTotem: boolean
  itemBed: boolean
  itemGrass: boolean
  prPlace: 'inline' | 'above' | 'off'
  hint: boolean
  // textures: 'game' = Minecraft (the pack from the person's own game), 'mine' = our own drawings
  textureSet: 'game' | 'mine'
  texHearts: 'game' | 'mine'
  texFood: 'game' | 'mine'
  texAir: 'game' | 'mine'
  texHotbar: 'game' | 'mine'
  texOffhand: 'game' | 'mine'
  texSelection: 'game' | 'mine'
  texXp: 'game' | 'mine'
  texLocator: 'game' | 'mine'
  texBoss: 'game' | 'mine'
  texEffectFrames: 'game' | 'mine'
  texEffects: 'game' | 'mine'
  texToast: 'game' | 'mine'
  texTooltip: 'game' | 'mine'
  texFont: 'game' | 'mine'
  texSunMoon: 'game' | 'mine'
  texButtons: 'game' | 'mine'
  texSlider: 'game' | 'mine'
  texTextField: 'game' | 'mine'
  texSlots: 'game' | 'mine'
  texWindow: 'game' | 'mine'
  texInventory: 'game' | 'mine'
  texMenu: 'game' | 'mine'
  texItems: 'game' | 'mine'
  texBlocks: 'game' | 'mine'
  texMobs: 'game' | 'mine'
  // world
  ground: 'world' | 'dirt' | 'plain'
  /** How dark the band's glass is while Steve's world is behind the chat, in percent. */
  barGlass: 0 | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90 | 100
  skyTime: 'session' | 'clock' | 'noon' | 'sunset' | 'night'
  clouds: boolean
  moon: 'week' | 'full'
  worldScale: 'far' | 'near'
  worldTree: 'seed' | 'oak' | 'birch' | 'spruce' | 'cherry' | 'none'
  worldHome: 'bed' | 'none'
  worldMobs: boolean
  worldSteve: boolean
  worldSign: boolean
  worldTerrain: boolean
  worldNameTag: 'name' | 'off'
  worldOp: 'gold' | 'tag' | 'off'
  worldPhantom: 'front' | 'side'
  worldFlowers: boolean
  worldJoke: boolean
  /** the special days' looks (seasonOf). */
  worldSeasons: boolean
  // motion
  motion: 'lively' | 'gentle' | 'still'
  /** Accessibility Settings > When Windows animations are off: 'still' (default) keeps the system's reduced
   *  motion rule in the pictures; 'move' leaves it out, so Lively or Gentle plays even then (Still stays still). */
  reducedMotion: 'still' | 'move'
  shakeHearts: boolean
  jitterFood: boolean
  glint: boolean
  cloudDrift: boolean
  toastSlide: boolean
  swing: boolean
  // appLook
  chatLook: 'chat' | 'frost' | 'solid' | 'grey' | 'boxes'
  colours: 'game' | 'grey' | 'app'
  backdrop: 'dirt' | 'world' | 'off'
  veil: 0 | 10 | 20 | 30 | 40 | 50 | 60 | 70 | 80 | 90 | 100
  toolIcons: boolean
  footer: boolean
  spinnerMark: boolean
  // readings
  lowHearts: 10 | 20 | 30
  lowFood: 10 | 20 | 30
  cacheTime: 5 | 60
  deathWords: 'game' | 'plain'
  staleAfter: 5 | 15 | 60
  /** Single pack names drawn as ours beyond the rows above. null: the starting
   *  picks are not seeded yet (they are, the first time a pack is present). */
  texturePicks: string[] | null
  /** The world's seed (/hb seed <text>), null: the session's id (/hb seed off). At most 64 characters. */
  worldSeed: string | null
  /** The hotbar's 9 slots as the person laid them out in the Inventory screen (look/items.js): each a reading or one of
   *  Steve's items, and a pin (a pinned slot never changes; the rest are Steve's). null: the default (every reading
   *  pinned in its cell, the 7th slot Steve's). */
  hotbar: HotbarSlot[] | null
}
export type OptionKey = Exclude<keyof Options, 'texturePicks' | 'worldSeed' | 'hotbar'>

/** Where the options are kept, and the atom's shape tag (bump it when Options changes shape). */
export const OPTIONS_KEY = 'options-v1'
export const OPTIONS_SHAPE = 'options-9'
/** The stored object's version: `v: 2` since the Veil default became 100 and the boss bar three values; `v: 3` since
 *  Numbers, Level number, Boss bar and Menu buttons have new defaults (the owner's); `v: 4` since the Chat
 *  look (the game's chat, Veil 50% and Colours Grey by default); `v: 5` since Sky time is My clock by default.
 *  A stored object from an older version is read through migrate first. */
export const OPTIONS_V = 5
/** The rows whose stored value from v: 2 or earlier was our old default, not the person's choice: migrate() drops
 *  them, so the new defaults (or the install option) are used. */
export const RESET_IN_V3 = ['numbers', 'levelSpot', 'bossBar', 'menuRow'] as const

const ROWS: readonly OptionRow[] = Object.values(OPTION_PAGES).flat()
/** The rows that hold a value (the rest open a page or do something). */
const VALUE_ROWS: ReadonlyMap<string, OptionRow> = new Map(ROWS.filter((r) => r.values.length).map((r) => [r.key, r]))
/** Every option key, in page order. */
export const OPTION_KEYS: readonly OptionKey[] = [...VALUE_ROWS.keys()] as OptionKey[]
/** The row of a key, or null: the row that holds the value first (the main page's "Motion..." button shares its key
 *  with the Motion row), else a button. */
export function rowOf(key: string): OptionRow | null {
  return VALUE_ROWS.get(key) ?? ROWS.find((r) => r.key === key) ?? null
}
/** The page a key's value row is on (else the page of a button with that key). */
export function pageOf(key: string): OptionPage | null {
  const row = rowOf(key)
  for (const [p, rows] of Object.entries(OPTION_PAGES)) if (row && rows.includes(row)) return p as OptionPage
  return null
}

// ---------- the texture pieces ----------
/** Each texture row's family: the pack names it covers (whole prefixes, or single names), as compare.html lists them.
 *  'font' is the glyphs. */
export const FAMILIES: Readonly<Record<string, { prefixes?: readonly string[]; names?: readonly string[] }>> = {
  hearts: { prefixes: ['heart.'] },
  food: { prefixes: ['food.'] },
  air: { prefixes: ['air.'] },
  hotbar: { names: ['hotbar.bar'] },
  offhand: { names: ['hotbar.offhandLeft'] },
  selection: { names: ['hotbar.selection'] },
  xp: { names: ['xp.background', 'xp.progress'] },
  locator: { prefixes: ['locator.'] },
  boss: { prefixes: ['boss.'] },
  effect: { prefixes: ['effect.'] },
  effects: { prefixes: ['mob.'] },
  toast: { prefixes: ['toast.'] },
  tooltip: { prefixes: ['tooltip.'] },
  font: { names: ['font'] },
  sky: { prefixes: ['sky.'] },
  buttons: { names: ['widget.button', 'widget.buttonHighlighted', 'widget.buttonDisabled'] },
  slider: { names: ['widget.slider', 'widget.sliderHighlighted', 'widget.sliderHandle', 'widget.sliderHandleHighlighted'] },
  textfield: { names: ['widget.textField', 'widget.textFieldHighlighted'] },
  slots: { prefixes: ['slot.'] },
  window: { names: ['window.inventory'] },
  creative: { prefixes: ['creative.'], names: ['window.creativeSearch'] },
  menu: { prefixes: ['menu.'] },
  items: { prefixes: ['item.'] },
  blocks: { prefixes: ['tile.'] },
  mobs: { prefixes: ['ent.'] },
}
/** Is a pack name in a family? */
export function inFamily(family: string, name: string): boolean {
  const f = FAMILIES[family]
  return !!f && ((f.names ?? []).includes(name) || (f.prefixes ?? []).some((p) => name.startsWith(p)))
}
/** A family's names among the pack's (its single names always, so 'font' needs no pack name). */
export function familyNames(family: string, packNames: readonly string[] = []): string[] {
  const f = FAMILIES[family]
  if (!f) return []
  return [...new Set([...(f.names ?? []), ...packNames.filter((n) => inFamily(family, n))])]
}
const TEX_ROWS = ROWS.filter((r) => r.family)

/** The starting picks: Minecraft everywhere, ours for the menu backgrounds.
 *  Names only: no picture is in here. */
export const SEED_PICKS = {
  v: 1,
  default: 'game',
  ours: ['menu'],
  names: ['menu.background', 'menu.listBackground', 'menu.inworldBackground', 'menu.headerSeparator', 'menu.footerSeparator'],
} as const

/**
 * Seeds the starting picks the first time a pack is present (texturePicks still null): the families picked as ours are
 * set to Ours, and the names those rows do not cover become texturePicks. With no pack, or seeded once, unchanged.
 */
export function seedPicks(o: Options, hasPack: boolean): Options {
  if (o.texturePicks !== null || !hasPack) return o
  const next: Options = { ...o }
  const set = next as unknown as Record<string, OptionScalar>
  for (const r of TEX_ROWS) if ((SEED_PICKS.ours as readonly string[]).includes(r.family!)) set[r.key] = 'mine'
  next.texturePicks = SEED_PICKS.names.filter((n) => !SEED_PICKS.ours.some((f) => inFamily(f, n)))
  return next
}

/** The names K.useChoices takes: drawn as ours while the Game set is on. packNames: the pack's own names, so a
 *  family given by prefix is listed in full. Ours as the whole set: [] (the set itself is switched off instead). */
export function textureChoices(o: Options, packNames: readonly string[] = []): string[] {
  if (o.textureSet !== 'game') return []
  const values = o as unknown as Record<string, unknown>
  const out = new Set<string>()
  for (const r of TEX_ROWS) if (values[r.key] === 'mine') for (const n of familyNames(r.family!, packNames)) out.add(n)
  for (const n of o.texturePicks ?? []) out.add(n)
  return [...out].sort()
}

// ---------- values ----------
const same = (a: unknown, b: unknown) => a === b
/** A raw value (a stored one, or an install option's string) as one of a row's values, or undefined. */
export function coerce(row: OptionRow, raw: unknown): OptionScalar | undefined {
  const hit = row.values.find((v) => same(v.value, raw))
  if (hit) return hit.value
  if (typeof raw !== 'string') return undefined
  const s = raw.trim().toLowerCase()
  const bool = row.values.every((v) => typeof v.value === 'boolean')
  if (bool && (s === 'on' || s === 'true' || s === 'yes')) return true
  if (bool && (s === 'off' || s === 'false' || s === 'no')) return false
  const v = row.values.find((x) => String(x.value).toLowerCase() === s || x.label.toLowerCase() === s)
  return v ? v.value : undefined
}

/** The first install option names, read when the new one is not given. */
const LEGACY: Readonly<Record<string, { key: OptionKey; map: Readonly<Record<string, OptionScalar>> }>> = {
  hud: { key: 'place', map: { band: 'band', float: 'corner', both: 'both' } },
  scale: { key: 'size', map: { 2: 2, 3: 3 } },
  figures: { key: 'numbers', map: { on: true, off: false } },
  colors: { key: 'colours', map: { on: 'game', off: 'app' } },
  cacheTtl: { key: 'cacheTime', map: { '5m': 5, '1h': 60 } },
}
const OLD_VALUES: Readonly<Partial<Record<OptionKey, Readonly<Record<string, OptionScalar>>>>> = {
  ground: { earth: 'dirt', sky: 'world' },
  backdrop: { earth: 'dirt', none: 'off' },
}

/** The starting values: every row's own default, with the install options (plugin.json userConfig) laid over. An
 *  install option that is not one of the row's values is ignored. The starting picks are not seeded yet (texturePicks null). */
export function defaultsFrom(userConfig: Readonly<Record<string, unknown>> = {}): Options {
  const o: Record<string, unknown> = { ...optionDefaults(), texturePicks: null, worldSeed: null, hotbar: null }
  for (const [k, raw] of Object.entries(userConfig ?? {})) {
    const row = VALUE_ROWS.get(k)
    if (!row) continue
    const old = OLD_VALUES[k as OptionKey]
    const v = coerce(row, typeof raw === 'string' && old && raw in old ? old[raw] : raw)
    if (v !== undefined) o[k] = v
  }
  for (const [k, { key, map }] of Object.entries(LEGACY)) {
    const raw = userConfig?.[k]
    if (raw === undefined || userConfig?.[key] !== undefined) continue
    const v = map[String(raw)]
    if (v !== undefined) o[key] = v
  }
  return o as Options
}

/** A stored object from an older version, as v: 5 reads it. Before v: 2: a Veil of exactly 60 was the old default, so
 *  it is dropped (the new default reaches people who never moved it), and the old boss bar switch OFF is Boss bar: OFF. v: 2 or
 *  earlier: Numbers, Level number, Boss bar and Menu buttons are dropped (RESET_IN_V3), so the new defaults are used.
 *  v: 3 or earlier: the Chat look (chatLookFrom). v: 4 or earlier: Sky time Session, the old default, cannot be told from a
 *  choice (the whole object is stored), so it becomes My clock, once; any other Sky time stays, and Session chosen from now
 *  on is kept. Everything else is kept. A v: 5 object is returned as it is. */
export function migrate(s: Record<string, unknown>): Record<string, unknown> {
  if (s.v === OPTIONS_V) return s
  const out: Record<string, unknown> = { ...s }
  const v = typeof out.v === 'number' ? out.v : 1
  if (v < 2 && out.veil === 60) delete out.veil
  if (v < 3) for (const k of RESET_IN_V3) delete out[k]
  // the old Show each part > Boss bar was ON by default: OFF there was the person's own choice, so it stays OFF
  if (v < 2 && out.showBossBar === false) out.bossBar = 'off'
  delete out.showBossBar
  if (v < 4) chatLookFrom(out)
  if (hadSessionSky(s)) out.skyTime = 'clock'
  return out
}
/** Did a stored object from v: 4 or earlier have Sky time Session (migrate moves it to My clock)? */
export function hadSessionSky(s: unknown): boolean {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return false
  const { v, skyTime } = s as Record<string, unknown>
  return (typeof v === 'number' ? v : 1) < 5 && skyTime === 'session'
}

/** The Chat look for an object stored before it (v: 3 or earlier; changed in place). The whole object is stored, so a
 *  Veil of 100% and Colours Minecraft (the first defaults) cannot be told from a choice: with both so (or left
 *  out), nobody moved them, and both are dropped, so the new default comes: the game's chat (Veil 50%, Colours Grey).
 *  With either moved, the person's look stays as it was: their Veil and Colours, on the brown glass they had (Solid
 *  brown at 100%, Frosted brown below it). */
function chatLookFrom(out: Record<string, unknown>): void {
  const veilOld = out.veil === undefined || Number(out.veil) === 100
  const coloursOld = out.colours === undefined || out.colours === 'game'
  if (veilOld && coloursOld) {
    delete out.veil
    delete out.colours
    delete out.chatLook
    return
  }
  if (out.veil === undefined) out.veil = 100
  if (out.colours === undefined) out.colours = 'game'
  out.chatLook = Number(out.veil) >= 100 ? 'solid' : 'frost'
}

/** Is a stored object v: 5? */
const isCurrent = (stored: unknown): boolean => !!stored && typeof stored === 'object' && (stored as Record<string, unknown>).v === OPTIONS_V

/** Options from anything stored: each valid stored value laid over the starting values; anything else is ignored, so a
 *  key no longer kept still loads (Motion > Level pop, taken out: the game has no level pop). The
 *  atom's shape tag stays: a value held under it with that key still reads right, its extra key never read. */
export function optionsFrom(stored: unknown, userConfig: Readonly<Record<string, unknown>> = {}): Options {
  const o = defaultsFrom(userConfig)
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return o
  const s = migrate(stored as Record<string, unknown>)
  const out = o as unknown as Record<string, unknown>
  for (const k of OPTION_KEYS) {
    if (!(k in s)) continue
    const v = coerce(VALUE_ROWS.get(k)!, s[k])
    if (v !== undefined) out[k] = v
  }
  if (s.texturePicks === null) out.texturePicks = null
  else if (Array.isArray(s.texturePicks)) out.texturePicks = [...new Set(s.texturePicks.filter((n): n is string => typeof n === 'string' && n.length > 0 && n.length < 80))].slice(0, 400)
  out.worldSeed = seedOf(s.worldSeed)
  out.hotbar = hotbarOf(s.hotbar)
  return o
}

/** The options with this hotbar layout (null: the default). The same object when it is already so. Pure. */
export function withHotbar(o: Options, layout: unknown): Options {
  const h = layout === null ? null : hotbarOf(layout)
  if (layout !== null && h === null) return o
  return JSON.stringify(h) === JSON.stringify(o.hotbar ?? null) ? o : { ...o, hotbar: h }
}

/** The longest seed kept. */
export const SEED_MAX = 64
/** A seed as kept: plain text, no control characters, trimmed, at most SEED_MAX characters; null for anything else or
 *  nothing left (the session's id is the seed then). */
export function seedOf(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const s = Array.from(v.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim()).slice(0, SEED_MAX).join('').trim()
  return s || null
}

/** /hb seed <text> and /hb seed off: the options with that seed (null: the session's id). The same object when it is
 *  already so. */
export function withSeed(o: Options, seed: unknown): Options {
  const s = seedOf(seed)
  return s === o.worldSeed ? o : { ...o, worldSeed: s }
}

/** Can the row be changed now (its own needs met)? */
export function canChange(o: Options, key: string, facts: OptionFacts = {}): boolean {
  const row = VALUE_ROWS.get(key)
  return !!row && needMet(row.needs, o, facts)
}

/** A press: the next value of the row, skipping values whose needs are unmet. A row whose own needs are unmet, a
 *  button that is not a value, or an unknown key: unchanged (the same object). A texture row now decides its whole
 *  family, so its single picks are dropped. */
export function stepOption(o: Options, key: string, facts: OptionFacts = {}): Options {
  const row = VALUE_ROWS.get(key)
  if (!row || !needMet(row.needs, o, facts)) return o
  const values = o as unknown as Record<string, unknown>
  const n = row.values.length
  let i = row.values.findIndex((v) => same(v.value, values[key]))
  if (i < 0) i = Math.max(0, row.values.findIndex((v) => same(v.value, row.def)))
  for (let k = 1; k <= n; k++) {
    const v = row.values[(i + k) % n]!
    if (v.needs && !needMet(v.needs, o, facts)) continue
    if (same(v.value, values[key])) return o
    return withValue(o, row, v.value)
  }
  return o
}

/** Sets a row to one of its values (a slider, a picker). Anything else, or a value whose needs are unmet: unchanged. */
export function setOption(o: Options, key: string, value: unknown, facts: OptionFacts = {}): Options {
  const row = VALUE_ROWS.get(key)
  if (!row || !needMet(row.needs, o, facts)) return o
  const v = row.values.find((x) => same(x.value, value))
  if (!v || (v.needs && !needMet(v.needs, o, facts)) || same(v.value, (o as unknown as Record<string, unknown>)[key])) return o
  return withValue(o, row, v.value)
}

function withValue(o: Options, row: OptionRow, value: OptionScalar): Options {
  const next = { ...o, [row.key]: value } as Options
  if (row.family && next.texturePicks) next.texturePicks = next.texturePicks.filter((n) => !inFamily(row.family!, n))
  // a Chat look sets Colours and Veil to its own (theme.js CHAT_LOOKS); each can be moved after it
  if (row.key === 'chatLook') {
    const look = CHAT_LOOKS[value as Options['chatLook']]
    if (look) {
      next.colours = look.colours
      next.veil = look.veil
    }
  }
  return next
}

/** A page's "Reset to defaults": its rows back to the starting values (the main page: everything). */
export function resetPage(o: Options, page: OptionPage, userConfig: Readonly<Record<string, unknown>> = {}): Options {
  if (page === 'options') return resetAll(o, userConfig)
  const d = defaultsFrom(userConfig) as unknown as Record<string, unknown>
  const next = { ...o } as unknown as Record<string, unknown>
  for (const r of OPTION_PAGES[page]) if (r.values.length) next[r.key] = d[r.key]
  if (page === 'textures') next.texturePicks = o.texturePicks === null ? null : []
  if (page === 'world') next.worldSeed = null
  if (page === 'hud') next.hotbar = null
  return next as Options
}

/** "Reset everything": every option to the starting values, the starting picks seeded again when a pack is present. */
export function resetAll(_o: Options, userConfig: Readonly<Record<string, unknown>> = {}, hasPack = false): Options {
  return seedPicks(defaultsFrom(userConfig), hasPack)
}

/** The buttons that do something (importTextures is textures.ts's: it runs the importer). */
export function applyAction(o: Options, action: OptionAction, userConfig: Readonly<Record<string, unknown>> = {}, facts: OptionFacts = {}): Options {
  if (action === 'resetAll') return resetAll(o, userConfig, !!facts.pack)
  if (action !== 'useAllGame' && action !== 'useAllMine') return o
  if (action === 'useAllGame' && !facts.pack) return o
  const next = { ...o } as unknown as Record<string, unknown>
  for (const r of TEX_ROWS) next[r.key] = action === 'useAllGame' ? 'game' : 'mine'
  if (action === 'useAllGame') next.textureSet = 'game'
  next.texturePicks = []
  return next as Options
}

// ---------- the look's options ----------
/** What lookOptions needs besides the options: the band's width (CSS px), the time, the app mode, the one-shots, and
 *  the local time for "Sky time: My clock" (minutes since local midnight). */
export type LookFacts = {
  width: number
  now: number
  mode?: 'dark' | 'light' | 'auto'
  moments?: HudMoments
  news?: { text: string; agoMs: number }
  toast?: { title: string; text: string; icon: string; agoMs: number }
  localMinutes?: number
  idPrefix?: string
  /** fast mode is on: the band shows Speed. */
  fast?: boolean
}
/** "Size: Auto" picks 3x from this width (CSS px) up. */
export const AUTO_3X_PX = 1200
/** 3x needs this width (CSS px) for the figures beside the meters (30 GUI px each side of the 182 px HUD); narrower is drawn at 2x. */
export const MIN_3X_PX = 726
/** The fixed times of day (game ticks) for Sky time. */
export const SKY_TICKS = { noon: 6000, sunset: 12500, night: 18000 } as const
/** Options > HUD > Show each part, as the look's part names (showNews and showToasts also decide whether the line
 *  and the toast are handed to the look at all). */
export const SHOW_PARTS = [
  ['showHearts', 'hearts'], ['showFood', 'food'], ['showBubbles', 'bubbles'], ['showXp', 'xp'], ['showLevel', 'level'],
  ['showHotbar', 'hotbar'], ['showHeldName', 'heldName'], ['showEffects', 'effects'],
  ['showToasts', 'toasts'], ['showHelperDots', 'helperDots'], ['showTooltips', 'tooltips'], ['showDeathScreen', 'deathScreen'],
] as const satisfies readonly (readonly [keyof Options, keyof NonNullable<HudOpts['show']>])[]
/** Options > HUD > Statistics tab (the readings, once the hotbar items), as the look's item names. */
export const HOTBAR_ITEMS = [
  ['itemPickaxe', 'pickaxe'], ['itemBook', 'book'], ['itemIngot', 'ingot'], ['itemEmerald', 'emerald'], ['itemTotem', 'totem'], ['itemBed', 'bed'], ['itemGrass', 'grass'],
] as const satisfies readonly (readonly [keyof Options, keyof NonNullable<HudOpts['items']>])[]
/** The look's options this file hands over beyond look/hud.d.ts's own list (the contract between the data, look and
 *  shell parts; the look draws them, with these defaults when they are left out). */
export type ContractOpts = {
  /** The weekly bar of the model in use: 'always' (default) while that model is in use, 'low' only at or under Low
   *  food at, or 'off'. The spend limit bar is not affected. */
  bossBar?: 'low' | 'always' | 'off'
  /** The grey bar for a model that is not in use (view.fableOther). Default false: never drawn. */
  bossOther?: boolean
  /** The green number in the level spot: 'compactions' (default: the compaction level there, the context % left of
   *  the hotbar) or 'context' (the context %, and no context figure beside the hotbar). */
  levelSpot?: 'context' | 'compactions'
  /** Options > Motion > Each one, with the pickaxe swing (default true: it swings while a turn runs). */
  moving?: NonNullable<HudOpts['moving']> & { swing?: boolean }
  /** Options > Sky and World > World: every key look/world.js reads (opts.world), always handed over. */
  world?: WorldOpts
  /** Options > HUD > Pull request: false hides it (OFF); prAt 'above' puts it on the row above the branch. */
  pr?: boolean
  prAt?: 'above'
  /** The first-run hint (the game's tutorial toast: click the hotbar): Click hint ON, Hover and click ON, no click yet. */
  hint?: boolean
  /** The hotbar's layout and pins (Options.hotbar; look/items.js reads it, null or missing: the default). */
  hotbar?: HotbarSlot[] | null
}
/** The look's opts.world (look/world.js), from the World rows. */
export type WorldOpts = {
  scale: 'far' | 'near'
  tree: 'seed' | 'oak' | 'birch' | 'spruce' | 'cherry' | 'none'
  home: 'bed' | 'none'
  mobs: boolean
  steve: boolean
  sign: boolean
  terrain: boolean
  nameTag: 'name' | 'off'
  op: 'gold' | 'tag' | 'off'
  phantom: 'front' | 'side'
  flowers: boolean
  /** Joke builds: the sheep machine Steve builds by day after 2 quiet minutes (a joke build with a switch of its own). */
  joke: boolean
}
/** The World rows' keys, by the opts.world key each one feeds. */
export const WORLD_KEYS = {
  scale: 'worldScale', tree: 'worldTree', home: 'worldHome', mobs: 'worldMobs', steve: 'worldSteve', sign: 'worldSign', terrain: 'worldTerrain',
  nameTag: 'worldNameTag', op: 'worldOp', phantom: 'worldPhantom', flowers: 'worldFlowers', joke: 'worldJoke',
} as const satisfies Record<keyof WorldOpts, keyof Options>
/** opts.world from the options. */
export function worldOpts(o: Options): WorldOpts {
  const w = {} as Record<string, unknown>
  for (const [k, key] of Object.entries(WORLD_KEYS)) w[k] = o[key]
  return w as WorldOpts
}
/** Options > Motion > Each one: the same names in the look. */
export const MOVING_PARTS = ['shakeHearts', 'jitterFood', 'glint', 'cloudDrift', 'toastSlide', 'swing'] as const satisfies readonly (keyof Options & keyof NonNullable<ContractOpts['moving']>)[]

/** The special day at `now`, by his own calendar, or null. Christmas: the game shows its Christmas chests from 24 to 26
 *  December; the same three days round 7 January too. Pure but for the time zone. */
export function seasonOf(now: number): 'christmas' | 'newyear' | null {
  const d = new Date(now), m = d.getMonth(), day = d.getDate()
  // (New Year, from the last hour of 31 December, when its countdown starts, until 1 January is over)
  if ((m === 0 && day === 1) || (m === 11 && day === 31 && now >= newYearOf(now) - COUNT_MS)) return 'newyear'
  return (m === 11 && day >= 24 && day <= 26) || (m === 0 && day >= 6 && day <= 8) ? 'christmas' : null
}
/** The holidays at `now`, by his own calendar: from 24 December until 8 January is over it snows (look/winter.js), and the
 *  number is New Year's midnight to count to, 0 once 1 January is over; null on every other day. Pure but for the time zone. */
export function winterOf(now: number): number | null {
  const d = new Date(now), m = d.getMonth(), day = d.getDate()
  if (m === 11 && day >= 24) return newYearOf(now)
  return m === 0 && day <= 8 ? (day === 1 ? newYearOf(now) : 0) : null
}
/** The special days that can be shown at `now` (the menu's "Show me"): each only in its own time, so the others stay a
 *  surprise. Christmas while it snows, New Year until 1 January is over. Pure but for the time zone. */
export function daysOpen(now: number): { christmas: boolean; newyear: boolean } {
  const w = winterOf(now)
  return { christmas: w !== null, newyear: !!w }
}
/** The New Year's midnight nearest ahead by his own calendar (epoch ms); on 1 January, that day's. Pure but for the time
 *  zone. */
export function newYearOf(now: number): number {
  const d = new Date(now), y = d.getFullYear()
  return new Date(d.getMonth() === 0 && d.getDate() === 1 ? y : y + 1, 0, 1).getTime()
}

/** The store's record of the sky's glide (sites/band.tsx skyGlideFor): { v: 1, glide, sky? }. sky 'session': the last
 *  picture had the session's sky, and the options have moved to My clock since (migrate). */
export const SKY_KEY = 'sky-v1'
/** Says in that record that the session's sky showed until now. Never throws. */
async function noteSessionSky($: Pick<OptionsHost, 'store'>): Promise<void> {
  try {
    const r = (await $.store.get(SKY_KEY)) as { glide?: unknown } | null | undefined
    await $.store.set(SKY_KEY, { v: 1, glide: (r && typeof r === 'object' ? r.glide : null) ?? null, sky: 'session' })
  } catch {
    // the sky then changes without its glide, once
  }
}

/** Is it within an hour of the New Year's midnight (from the countdown's start to the end of everyone's fireworks)? */
const nearNewYear = (now: number): boolean => { const t = newYearOf(now); return now >= t - COUNT_MS && now < t + COUNT_MS }

/** The game's tick for a local clock time: 0 is 06:00, 6000 noon, 18000 midnight. */
export function clockTick(localMinutes: number): number {
  const m = ((Math.floor(localMinutes) % 1440) + 1440) % 1440
  return Math.round(((m / 60 - 6 + 24) % 24) * 1000) % 24000
}

/** The sky's options for the look (Sky time): a fixed tick, or the person's local
 *  midnight, so My clock, and Session with no 5-hour window, follow his clock's day, gliding as the session's sky
 *  does, never a still tick a picture (look/hud.js skyTick). f.localMinutes: minutes since his local midnight, with
 *  their fraction (sites/band.tsx localMinutes), so every picture names the same midnight.
 *  New Year's Eve (Special days ON): Session follows his clock too from an hour before midnight until an hour after it, so
 *  the fireworks have the night, whatever the session's own hour (their sparks hardly show on a day's sky). The sky's
 *  glide carries it there and back, an hour each way: dark by 23:45. Pure but for the time zone. */
export function skyOpts(o: Pick<Options, 'skyTime' | 'worldSeasons'>, f: { now: number; localMinutes?: number }): { tick?: number; clockDay?: number; skyClock?: boolean } {
  if (o.skyTime === 'noon' || o.skyTime === 'sunset' || o.skyTime === 'night') return { tick: SKY_TICKS[o.skyTime] }
  if ((o.skyTime === 'clock' || o.skyTime === 'session') && typeof f.localMinutes === 'number' && Number.isFinite(f.localMinutes) && Number.isFinite(f.now)) {
    return { clockDay: Math.round(f.now - f.localMinutes * 60_000), ...(o.skyTime === 'clock' || (o.worldSeasons && nearNewYear(f.now)) ? { skyClock: true } : {}) }
  }
  return {}
}

/** The hudSvg options for the band (look/hud.d.ts HudOpts) from the options and the moment's facts. */
export function lookOptions(o: Options, f: LookFacts): Omit<HudOpts, 'moving'> & ContractOpts & { width: number; scale: 2 | 3; now: number; idPrefix: string } {
  const width = Math.round(f.width)
  const scale: 2 | 3 = o.size === 'auto' ? (width >= AUTO_3X_PX ? 3 : 2) : o.size === 3 && width < MIN_3X_PX ? 2 : o.size
  // every row of Options > HUD, Sky and World, Motion and Readings that the band draws by, as the look's own inputs
  const figures: HudOpts['figures'] = !o.numbers ? false
    : o.numbersSession && o.numbersWeek && o.numbersContext ? true
      : { session: o.numbersSession, week: o.numbersWeek, context: o.numbersContext }
  const out: Omit<HudOpts, 'moving'> & ContractOpts & { width: number; scale: 2 | 3; now: number; idPrefix: string } = {
    width, scale, mode: f.mode ?? 'dark', ground: o.ground, band: o.band, figures, motion: o.motion, now: f.now,
    moments: f.moments ?? {}, idPrefix: f.idPrefix ?? 'hb-',
  }
  const show: NonNullable<HudOpts['show']> = {}
  for (const [k, part] of SHOW_PARTS) if (o[k] === false) show[part] = false
  if (Object.keys(show).length) out.show = show
  const items: NonNullable<HudOpts['items']> = {}
  for (const [k, item] of HOTBAR_ITEMS) if (o[k] === false) items[item] = false
  if (Object.keys(items).length) out.items = items
  const moving: NonNullable<ContractOpts['moving']> = {}
  for (const k of MOVING_PARTS) if (o[k] === false) moving[k] = false
  if (Object.keys(moving).length) out.moving = moving
  if (!o.clouds) out.clouds = false
  if (o.barGlass !== 40) out.wash = o.barGlass / 100
  // always handed over: the look's own defaults changed once already (Always and Compactions since round 2)
  out.bossBar = o.bossBar
  if (o.bossOther) out.bossOther = true
  out.levelSpot = o.levelSpot
  if (o.lowHearts !== 20) out.lowHearts = o.lowHearts
  if (o.lowFood !== 20) out.lowFood = o.lowFood
  if (o.deathWords === 'plain') out.deathWords = 'plain'
  if (o.hidden) out.hidden = true
  // (only when moved, so a picture with the default is the same as before it, character for character)
  if (o.reducedMotion === 'move') out.reducedMotion = 'move'
  if (f.news && o.showNews) out.news = f.news
  if (f.toast && o.showToasts) out.toast = f.toast
  if (f.fast) out.fast = true
  Object.assign(out, skyOpts(o, f))
  if (o.moon === 'full') out.moonPhase = 0
  // (only on such a day, so every other day's picture is the same as before, character for character)
  const season = o.worldSeasons ? seasonOf(f.now) : null
  out.world = !season ? worldOpts(o) : season === 'newyear' ? { ...worldOpts(o), season, newYear: newYearOf(f.now), ...(o.showNews ? {} : { quiet: true }) } : { ...worldOpts(o), season }
  const winter = o.worldSeasons ? winterOf(f.now) : null
  if (winter !== null) out.world = { ...out.world, winter }
  out.hotbar = o.hotbar ?? null
  if (o.prPlace === 'off') out.pr = false
  else if (o.prPlace === 'above') out.prAt = 'above'
  // the hint asks for a click, which only Hover and click hands to the band
  if (o.hint && o.pointer === 'on') out.hint = true
  return out
}

// ---------- kept in $.store, mirrored in the atom ----------
/** The atom (declared in PluginState as Shaped<Options>): literal plugin and key, as the validator asks. */
const OPTIONS_REF = { plugin: 'hungerbar', key: 'options' } as const
/** What loadOptions / saveOptions need of the engine's `$`. */
export type OptionsHost = {
  store: { get: (key: string) => Promise<unknown>; set: (key: string, value: unknown) => Promise<void> }
  state: {
    get: (ref: typeof OPTIONS_REF) => Promise<{ value?: { shape: string; value: Options } | undefined }>
    set: (ref: typeof OPTIONS_REF, value: { shape: string; value: Options }) => Promise<unknown>
  }
}
/** The JSON last written to the store and the atom, so neither is written again with the same value. storedJson is
 *  also what this session last knew the store to hold (a value another session kept there, once followed). */
let storedJson: string | null = null
let atomJson: string | null = null
/** the store's value as last read here (its JSON as stored), so an unchanged store is not parsed again;
 *  and how many saves this session made, so a read made while one ran is never mirrored over it. */
let followedRaw: string | null = null
let saves = 0
/** (a power cut left his store all zeros): this session has not read the store yet, because the read
 *  failed at its start. What it holds are the starting values, not his: they are never saved over his (saveNow), and
 *  the follow tries again until the store answers. `startConfig`: the plugin's userConfig, for that later read. */
let unread = false
let startConfig: Readonly<Record<string, unknown>> = {}
/** The line /hb status gives while the saved options cannot be read; null when they were. */
export function unreadWords(): string | null {
  return unread ? 'saved settings: could not be read, so the starting values show; yours are not written over, and they are tried again every few seconds (if this line stays, the saved file is damaged)' : null
}
/** Loads, saves and the follow's mirror run one at a time. */
let chain: Promise<unknown> = Promise.resolve()
function oneAtATime<T>(f: () => Promise<T>): Promise<T> {
  const r = chain.then(f, f)
  chain = r.then(() => undefined, () => undefined)
  return r
}

/** Writes the atom only when its value changed. True when the atom holds it. Never throws. */
async function mirror($: OptionsHost, o: Options): Promise<boolean> {
  const json = JSON.stringify(o)
  if (json === atomJson) return true
  try {
    const cur = await $.state.get(OPTIONS_REF)
    if (!(cur.value && cur.value.shape === OPTIONS_SHAPE && JSON.stringify(cur.value.value) === json)) await $.state.set(OPTIONS_REF, { shape: OPTIONS_SHAPE, value: o })
    // (the drawings hold the options in memory, held.ts)
    heldWrote($ as never, { ref: { plugin: 'hungerbar', key: 'options' }, initial: null }, o)
    atomJson = json
    return true
  } catch {
    // a refused write (while drawing) is tried again on the next change
    return false
  }
}

/** The person's options: the stored ones over the starting values, the starting picks seeded the first time a pack
 *  is present (then saved), mirrored in the atom. A store that cannot be read gives the starting values. Never throws. */
export function loadOptions($: OptionsHost, userConfig: Readonly<Record<string, unknown>> = {}, facts: OptionFacts = {}): Promise<Options> {
  return oneAtATime(async () => {
    let stored: unknown
    let readable = true
    try {
      stored = await $.store.get(OPTIONS_KEY)
    } catch {
      readable = false
    }
    unread = !readable
    startConfig = userConfig
    const before = optionsFrom(stored, userConfig)
    // an older object is written again as v: 5 (once), so its migration is not read again on every load
    if (readable && isCurrent(stored)) {
      storedJson = JSON.stringify(before)
      followedRaw = JSON.stringify(stored)
    }
    const o = seedPicks(before, !!facts.pack)
    // (its sky was the session's until now: said first, so the change glides, whoever draws it)
    if (readable && hadSessionSky(stored)) await noteSessionSky($)
    if (readable && (o !== before || !isCurrent(stored))) await saveNow($, o)
    else await mirror($, o)
    return o
  })
}

/** Keeps the options: the store (with `v: 5`) and the atom, each only when its value changed. False when the store
 *  refused. */
export function saveOptions($: OptionsHost, o: Options): Promise<boolean> {
  return oneAtATime(() => saveNow($, o))
}
async function saveNow($: OptionsHost, given: Options): Promise<boolean> {
  saves++
  let o = given
  if (unread) {
    // his options were never read here: read them now, and put only what this press changed over them
    let stored: unknown
    try {
      stored = await $.store.get(OPTIONS_KEY)
    } catch {
      await mirror($, o)
      return false
    }
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
      const was = (atomJson ? JSON.parse(atomJson) : defaultsFrom(startConfig)) as Record<string, unknown>
      const out = { ...optionsFrom(stored, startConfig) } as Record<string, unknown>
      for (const [k, v] of Object.entries(given)) if (JSON.stringify(v) !== JSON.stringify(was[k])) out[k] = v
      o = out as unknown as Options
      // (still `unread`: the follow's next read hands the whole of them to the look, its pack choices with them)
    }
  }
  const json = JSON.stringify(o)
  let ok = true
  if (json !== storedJson) {
    try {
      await $.store.set(OPTIONS_KEY, { ...o, v: OPTIONS_V })
      storedJson = json
      followedRaw = null
    } catch {
      ok = false
    }
  }
  await mirror($, o)
  return ok
}

/**
 * the options another session kept. Each session is a process of its own with its own atom, and only
 * the store is shared; so a change made in one session reached the others only when they started again. Called off
 * the drawing (deps.ts followOptions: the refresh and the 5 s timer). Reads the store; when what it holds is not what
 * this session last read or wrote there, `prepare` gets the new options (the pack's choices, the cache time) and the
 * atom takes them, which draws every site again. Never writes the store. Null when nothing changed, before this
 * session has read the store once (its start does; a start that could not read it is made good here), when the store cannot be read, or when a save of this session ran
 * while the store was read (its value stands; the next call reads again). Never throws.
 */
export async function followStore($: OptionsHost, userConfig: Readonly<Record<string, unknown>> = {}, prepare?: (o: Options) => Promise<void>): Promise<Options | null> {
  if (storedJson === null && !unread) return null
  const gen = saves
  let stored: unknown
  try {
    stored = await $.store.get(OPTIONS_KEY)
  } catch {
    return null
  }
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
    unread = false // it answered, and holds none: the starting values are his
    return null
  }
  const raw = JSON.stringify(stored)
  if (raw === followedRaw && !unread) return null
  return oneAtATime(async () => {
    if (gen !== saves) return null
    const o = optionsFrom(stored, userConfig)
    const json = JSON.stringify(o)
    if (json === storedJson && !unread) {
      followedRaw = raw
      return null
    }
    try {
      if (prepare) await prepare(o)
    } catch {
      // the look's part of it comes with the next change; the atom still takes the options
    }
    if (!(await mirror($, o))) return null // tried again on the next call
    storedJson = json
    followedRaw = raw
    unread = false
    return o
  })
}

/** Forgets what was last written (a test, or a module reload, starts clean). */
export function resetOptionsCache(): void {
  storedJson = null
  atomJson = null
  followedRaw = null
  unread = false
  startConfig = {}
}

/** the line /hb status all gives about the system's reduced motion. The mod is never told whether the app
 *  reports it (only CSS inside a picture can see the media query), so the line says so, then the setting in use. */
export function reducedMotionWords(o: Pick<Options, 'motion' | 'reducedMotion'>): string {
  const now = o.motion === 'still' ? 'Motion is Still' : `When Windows animations are off: ${o.reducedMotion === 'move' ? 'Move anyway' : 'Stay still'}`
  return `reduced motion: the band cannot know; if nothing moves, see Accessibility Settings (${now})`
}

/** Why a row cannot be changed now, in plain words, or null. */
export function whyNot(o: Options, key: string, facts: OptionFacts = {}): string | null {
  const row = VALUE_ROWS.get(key) ?? rowOf(key)
  if (!row || !row.needs || needMet(row.needs, o, facts)) return null
  return OPTION_NEEDS[row.needs].why
}
