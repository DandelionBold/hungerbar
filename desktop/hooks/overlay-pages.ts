// What the menu over the window (tools/overlay, started by overlay.ts) is told: the look's pictures and letters, and its
// pages: every option under a plain name with one short sentence, and what it can be. Pure: no engine here. The options'
// values, their rules and what a press makes of them are the option rows' (look/screens.js, options.ts); the words here are
// this menu's own, because a list of a hundred game names ("Online...", "Veil") told nobody what a row does.
import * as K from './look/kit.js'
import { ownDrawing } from './overlay-own.ts'
import { LINKS, MAKER, MAKER_PAGE, rollLines, TRADEMARK } from './credits.ts'
import type { RollLine } from './credits.ts'
import type { TexSprite } from './look/kit.js'
import { KEY_TAKEN, keyIsTaken, needMet, OPTION_NEEDS, optionDefaults, texturesInfo } from './look/screens.js'
import { rowOf } from './options.ts'
import type { OptionFacts, Options } from './options.ts'
import { systemName } from './overlay-run.ts'
import { updateRow } from './update.ts'
import type { UpdateState } from './update.ts'

/** The pack names the menu draws with: its own parts, then the pictures on its pages. */
export const OVERLAY_SPRITES = [
  'widget.button', 'widget.buttonHighlighted', 'widget.buttonDisabled',
  'widget.slider', 'widget.sliderHighlighted', 'widget.sliderHandle', 'widget.sliderHandleHighlighted',
  'widget.scroller', 'widget.scrollerBackground', 'widget.textField', 'widget.textFieldHighlighted',
  'widget.tab', 'widget.tabHighlighted', 'widget.tabSelected',
  'menu.inworldBackground', 'menu.listBackground', 'menu.headerSeparator', 'menu.footerSeparator', 'tooltip.background', 'tooltip.frame', 'toast.system', 'window.inventory', 'xp.background', 'xp.progress',
] as const
export const OVERLAY_PICTURES = [
  'item.grass', 'item.sapling', 'item.bookquill', 'item.feather', 'item.painting', 'item.compass', 'item.chest', 'item.writtenBook', 'item.door', 'item.fireworkRocket', 'item.clock',
  'heart.container', 'heart.full', 'food.empty', 'food.full', 'sky.sun', 'sky.moonFull', 'tile.grassSide', 'tile.grassSideSnowy', 'tile.dirt', 'tile.log', 'tile.leaves', 'ent.steveFront',
] as const

/** A row as the program draws it. switch: on and off are places in values. pick: every value is a button. times: the same,
 *  with a small sky each. slide: a slider. act: a button (ask: it asks first; shut: the menu goes). looks and tiles: cards
 *  (go: the page a card opens). field: a text to type or paste, and its button. The rest are the menu's own screens'
 *  (overlay-screens.ts): tabs, and `tab` the only tab a row shows on; the house front and the ready-made houses; the game's
 *  inventory window and a chest; a bar; buttons beside each other; a thing, a line of figures, a line of words. link: a
 *  page on the web, opened by a press. roll: the credits that go up the screen. mark, wait, still and anyway: update.ts. */
export type OverlaySlot = { id?: string; name?: string; say?: string; pic?: string; n?: number; pin?: true }
export type OverlayRow = {
  k: 'head' | 'switch' | 'pick' | 'times' | 'slide' | 'act' | 'looks' | 'tiles' | 'field' | 'tabs' | 'house' | 'houses' | 'inv' | 'grid' | 'bar' | 'acts' | 'item' | 'stat' | 'line' | 'link' | 'roll'
  id: string; name: string; say?: string; also?: string
  values?: string[]; at?: number; def?: number; on?: number; off?: number; cannot?: number[]
  why?: string; button?: string; ask?: string; shut?: true
  cards?: { id: string; name: string; say?: string; pic: string; shut?: true; go?: string; on?: true; off?: true }[]
  url?: string; roll?: RollLine[]; mark?: string; wait?: true; still?: true; anyway?: true
  tab?: number; pic?: string; text?: string; of?: number; head?: true; held?: true; design?: string; tiles?: Record<string, string>; slots?: OverlaySlot[]; hot?: OverlaySlot[]
}
export type OverlaySection = { t: 'section'; id: string; order: number; name: string; icon: string; say: string; also?: string; gap?: true; foot?: string; rows: OverlayRow[] }
export type OverlayLook = { t: 'look'; letters: string; sprites: Record<string, Pick<TexSprite, 'w' | 'h' | 'pal' | 'rows' | 'cpp' | 'nine'>>; font: Record<string, (number | string)[]>; tip: { fill: string; top: string; bottom: string } }

/** Why a row cannot be used now, in this menu's words. */
const WHY: Record<string, string> = {
  pack: 'Get the pictures from your game first', probeToolRow: 'Not ready in this app yet', overlay: 'Not on this PC', menuWindow: 'Only with this menu over the window',
  numbers: 'Turn "Show numbers" on first', hotbar: 'Turn the hotbar on first', moving: 'Movement is set to Still',
}

// ---------- the words ----------
/** One option: its key, its plain name, one short sentence, its values' words when the row's own are not plain, and other
 *  words a person may type to find it. A string alone is a heading. */
type Words = string | [key: string, name: string, say: string, values?: string[] | null, also?: string]
const PICTURES = 'Your game\'s picture or ours'
const PAGES: { id: string; name: string; icon: string; say: string; rows: Words[] }[] = [
  {
    id: 'world', name: 'World', icon: 'item.sapling', say: 'Steve\'s world behind your chat',
    rows: [
      'Sky and seasons',
      ['skyTime', 'Time of day', 'Real time follows your own clock, sunrise to night', ['Real time', '5 hours', 'Noon', 'Sunset', 'Night'], 'sun day night clock hour session'],
      ['worldSeasons', 'Special days', 'Snow, presents, New Year. Roll the snow on the buttons into a snow golem', null, 'christmas new year fireworks snow holiday event'],
      ['clouds', 'Clouds', 'The game\'s flat clouds'],
      ['moon', 'Moon', 'It can get smaller as your week is used', ['By your week', 'Always full'], 'night'],
      'What is there',
      ['backdrop', 'Behind the chat', 'What you see behind your messages', ['Dirt', 'Steve\'s world', 'Nothing'], 'background wallpaper'],
      ['worldSteve', 'Steve', 'He mines, builds and rests while Claude works', null, 'player man character'],
      ['worldNameTag', 'Name over Steve', 'Your user name over his head', null, 'tag'],
      ['worldMobs', 'Animals and helpers', 'Bees, allays and more come while Claude\'s helpers work', null, 'mobs bee creeper phantom agents'],
      ['worldJoke', 'Joke builds', 'After 2 quiet minutes by day, Steve builds something silly', null, 'sheep boat fun'],
      ['worldHome', 'Bed', 'A bed where Steve starts', null, 'sleep'],
      ['worldTree', 'Tree', 'The tree beside him', ['Surprise', 'Oak', 'Birch', 'Spruce', 'Cherry', 'None']],
      ['worldFlowers', 'Flowers', 'Flowers and grass on free ground', null, 'plants poppy'],
      ['worldSign', 'Folder sign', 'A sign with the name of your folder', null, 'project'],
      ['worldTerrain', 'Ground from your work', 'Grass where you added lines, stone where you removed them', null, 'git terrain commit gold'],
      'How it is drawn',
      ['worldScale', 'World size', 'Steve and the animals need the small blocks', ['Small blocks', 'Big blocks'], 'zoom far near'],
      ['ground', 'Behind the hearts', 'What the hearts and the bars stand on', ['World', 'Dirt', 'Plain'], 'ground band'],
      ['barGlass', 'Glass behind the hearts', 'More is darker, less shows more of the world', null, 'veil transparent opacity see through bar background'],
      ['worldPhantom', 'Phantoms', 'Which side of a phantom you see', ['Front', 'Side']],
      ['worldOp', 'Gold name', 'While Claude Code runs as administrator', ['Gold', '[OP]', 'Off'], 'operator admin'],
    ],
  },
  {
    id: 'hud', name: 'Hearts, bars', icon: 'heart.full', say: 'What the bar over your prompt shows',
    rows: [
      'Your limits',
      ['showHearts', 'Hearts', 'What is left of your 5 hours', null, 'session limit health'],
      ['showFood', 'Food', 'What is left of your week', null, 'weekly limit hunger'],
      ['showBubbles', 'Bubbles', 'Claude\'s memory of the chat is warm: they pop as it cools', null, 'cache air'],
      ['showXp', 'Green bar', 'How full the chat\'s memory is', null, 'context experience xp'],
      ['showLevel', 'Green number', 'The number over the green bar', null, 'level context'],
      ['levelSpot', 'The green number is', 'Clean-ups of the memory, or how full it is', ['Clean-ups', 'Percent full'], 'compactions context level'],
      'Size and place',
      ['size', 'Size', 'Auto is bigger in a wide window', ['Small', 'Big', 'Auto'], 'scale gui bigger'],
      ['band', 'Height', 'Tall has room for the news and cards', ['Short', 'Tall'], 'compact full band'],
      ['place', 'Place', 'Over the prompt, in the corner, or both', ['Prompt', 'Corner', 'Both'], 'widget position'],
      'Numbers',
      ['numbers', 'Show numbers', 'The exact percent beside the hearts and the food', null, 'percent figures'],
      ['numbersSession', '5-hour percent', 'Left of the hearts', null, 'session number'],
      ['numbersWeek', 'Week percent', 'Right of the food', null, 'number'],
      ['numbersContext', 'Memory percent', 'Left of the hotbar', null, 'context number'],
      'More on the bar',
      ['showHotbar', 'Hotbar', 'What Steve carries', null, 'items slots'],
      ['showHeldName', 'Tool name', 'For 2 seconds when his tool changes', null, 'held item pickaxe'],
      ['showEffects', 'Effect icons', 'Top right: plan mode, auto-accept, paying with credits and more', null, 'status potion absorption poison'],
      ['bossBar', 'Boss bar', 'The week of the model you use', ['Always', 'When low', 'Never'], 'fable opus model'],
      ['bossOther', 'Other model\'s bar', 'A grey bar for a model you are not using', null, 'boss'],
      ['showHelperDots', 'Helper dots', 'A dot for each helper at work', null, 'agents locator'],
      ['showDeathScreen', 'Death screen', 'When your 5 hours are used up', null, 'you died respawn'],
      ['deathWords', 'Its words', 'The game\'s words, or plain ones', ['You Died!', 'Plain words'], 'death language'],
      ['prPlace', 'Pull request', 'Where your pull request shows', ['After the branch', 'On top', 'Off'], 'github pr'],
      'When it warns you',
      ['lowHearts', 'Hearts shake at', 'This much left, or less', null, 'low warning'],
      ['lowFood', 'Food is low at', 'For the boss bar set to "When low"', null, 'warning week'],
      ['cacheTime', 'Bubbles last', 'How long your plan keeps the memory warm', null, 'cache'],
      ['staleAfter', 'Old after', 'An older reading turns grey', null, 'stale'],
    ],
  },
  {
    id: 'chat', name: 'Chat', icon: 'item.bookquill', say: 'How your messages look over the world',
    rows: [
      ['chatLook', 'Style', 'The glass behind your messages', ['The game\'s chat', 'Frosted', 'Solid brown', 'Light grey', 'Black boxes'], 'glass theme background'],
      ['veil', 'How dark the glass is', 'More is easier to read, less shows more of the world', null, 'veil transparent opacity see through'],
      ['colours', 'Colours', 'The app\'s panels', ['Brown', 'Grey', 'The app\'s own'], 'theme panel color'],
      ['toolIcons', 'Icons beside tools', 'A book for Read, a quill for Edit', null, 'tool rows items'],
      ['showNews', 'News line', 'One short line when something changes', null, 'message'],
      ['footer', 'Line under the prompt', 'When your limits come back', null, 'footer reset time'],
      ['spinnerMark', 'Heart while Claude works', 'A small heart beside "working" when yours are low', null, 'spinner'],
    ],
  },
  {
    id: 'motion', name: 'Movement', icon: 'item.feather', say: 'What moves, and how much',
    rows: [
      ['motion', 'Movement', 'Gentle is half the speed. Still stops everything but the timers', null, 'motion animation lively gentle still slow lag'],
      ['reducedMotion', 'If Windows animations are off', 'Keep still as Windows asks, or move anyway', ['Keep still', 'Move anyway'], 'reduce motion accessibility'],
      'Each thing',
      ['shakeHearts', 'Hearts shake when low', 'As in the game', null, 'jitter'],
      ['jitterFood', 'Food hops', 'Faster as your week runs low', null, 'jitter'],
      ['swing', 'Pickaxe swings', 'While Claude works', null, 'tool'],
      ['cloudDrift', 'Clouds drift', 'Slowly, to the west', null, 'sky'],
      ['glint', 'Shine on the pickaxe', 'When you set an effort', null, 'glint enchanted'],
      ['showToasts', 'Cards', 'A card on a real event, like your hearts coming back', null, 'toast notification'],
      ['toastSlide', 'Cards slide in', 'Or just show', null, 'toast'],
    ],
  },
  {
    id: 'pictures', name: 'Pictures', icon: 'item.painting', say: 'Minecraft\'s own pictures, or ours',
    rows: [
      ['textureSet', 'Pictures', 'Minecraft\'s come from your own game and stay on this PC', null, 'textures resource pack'],
      ['importTextures', 'Get them from your game', 'You need Minecraft: Java Edition on this PC. This is its folder; another one, or its .jar file, can be pasted', ['Get them'], 'import textures folder path'],
      ['useAllGame', 'Everything from Minecraft', 'Sets every row below', ['Set all'], 'textures'],
      ['useAllMine', 'Everything ours', 'Sets every row below', ['Set all'], 'textures'],
      'The hearts and the bars',
      ['texHearts', 'Hearts', PICTURES], ['texFood', 'Food', PICTURES], ['texAir', 'Bubbles', PICTURES], ['texHotbar', 'Hotbar', PICTURES], ['texOffhand', 'Second hand', PICTURES],
      ['texSelection', 'Chosen slot', PICTURES], ['texXp', 'Green bar', PICTURES], ['texLocator', 'Helper dots', PICTURES], ['texBoss', 'Boss bars', PICTURES],
      ['texEffectFrames', 'Effect frames', PICTURES], ['texEffects', 'Effect icons', PICTURES], ['texToast', 'Cards', PICTURES], ['texTooltip', 'Hover boxes', PICTURES],
      ['texFont', 'Letters', PICTURES], ['texSunMoon', 'Sun and moon', PICTURES],
      'Menus',
      ['texButtons', 'Buttons', PICTURES], ['texSlider', 'Sliders', PICTURES], ['texTextField', 'Search box', PICTURES], ['texSlots', 'Slots', PICTURES], ['texWindow', 'Windows', PICTURES],
      ['texInventory', 'Inventory', PICTURES], ['texMenu', 'Backgrounds', PICTURES],
      'The world',
      ['texItems', 'Items', PICTURES], ['texBlocks', 'Blocks', PICTURES], ['texMobs', 'Steve and the animals', PICTURES],
    ],
  },
  {
    id: 'more', name: 'More', icon: 'item.compass', say: 'Mouse, this menu, and starting again',
    rows: [
      'Mouse',
      ['pointer', 'Point and click', 'Point at a heart to see its number, click it to open more', ['Off', 'On'], 'hover mouse'],
      ['showTooltips', 'Hover boxes', 'The number, the reset time and where it comes from', null, 'tooltip'],
      ['hint', 'First tip', 'A card that says you can click. It goes after your first click', null, 'help hint'],
      'Menus',
      ['menuStyle', 'Look of this menu', 'The game\'s own menu over the whole window, or this list at the side', ['Game Menu', 'Side List'], 'esc pause minecraft style'],
      ['menus', 'Open this menu', 'Over the window, or beside the chat', ['Over the window', 'Beside the chat'], 'overlay pane'],
      ['menuKey', 'Key for this menu', 'Opens and closes this menu, only while Claude is in front', ['Alt+E', 'Alt+M', 'Alt+H', 'Ctrl+Shift+H', 'Off'], 'hotkey shortcut keyboard open menu'],
      ['menuRow', 'Buttons under the bar', 'Menu, Statistics and Options, one click away', null, 'row'],
      'The Statistics screen shows',
      ['itemPickaxe', 'Model', 'The model and its effort'], ['itemBook', 'Prompts', 'How many you sent'], ['itemIngot', 'Money spent', 'In this session', null, 'cost dollars'],
      ['itemEmerald', 'Extra credits', 'What is left', null, 'money'], ['itemTotem', 'Reset', 'One you told it about', null, 'totem'], ['itemBed', 'Memory timer', 'How long it stays warm', null, 'cache'], ['itemGrass', 'Lines', 'Added and removed', null, 'git'],
    ],
  },
]
/** Where the game keeps its files, as a person writes it (overlay.ts puts the real folder in). */
export const GAME_FOLDER = '%APPDATA%\\.minecraft'
export const gameFolderHere = (): string => ({ macos: '~/Library/Application Support/minecraft', linux: '~/.minecraft' } as Record<string, string>)[systemName()] ?? GAME_FOLDER
/** A key as a Mac's keyboard names it: "Control+Option+E". */
export const keyWords = (key: string): string => key.split('+').map((p) => ({ ctrl: 'Control', alt: 'Option', shift: 'Shift' })[p] ?? p.toUpperCase()).join('+')
/** Names of the option rows that are buttons, not values. */
const ACTIONS = new Set(['importTextures', 'useAllGame', 'useAllMine'])

// ---------- the looks ----------
/** A whole look in one press: the same options in each, so going from one to another leaves nothing behind. */
export const LOOKS: { id: string; name: string; say: string; pic: string; set: Partial<Options> }[] = [
  { id: 'full', name: 'Full Minecraft', say: 'Steve\'s world, everything moves', pic: 'world hearts glass', set: { backdrop: 'world', ground: 'world', motion: 'lively', numbers: false, showNews: true, size: 2 } },
  { id: 'calm', name: 'Calm', say: 'The world at half speed, no news line', pic: 'sunset hearts glass', set: { backdrop: 'world', ground: 'world', motion: 'gentle', numbers: false, showNews: false, size: 2 } },
  { id: 'bars', name: 'Only the bar', say: 'Your app as it is, with the hearts', pic: 'plain hearts', set: { backdrop: 'off', ground: 'world', motion: 'lively', numbers: false, showNews: true, size: 2 } },
  { id: 'numbers', name: 'Big and clear', say: 'A bigger bar, with the numbers', pic: 'world big numbers glass', set: { backdrop: 'world', ground: 'world', motion: 'lively', numbers: true, showNews: true, size: 3 } },
]
/** The look the options are now, or -1. */
export const lookNow = (o: Options): number => LOOKS.findIndex((l) => Object.entries(l.set).every(([k, v]) => (o as unknown as Record<string, unknown>)[k] === v))

// ---------- the pages ----------
export const OVERLAY_PAGES: readonly string[] = ['home', ...PAGES.map((p) => p.id), 'credits']
const plain = (s: string) => (s === 'ON' ? 'On' : s === 'OFF' ? 'Off' : s)

function wordsRow(w: Words, o: Options, facts: OptionFacts, def: Record<string, unknown>): OverlayRow | null {
  if (typeof w === 'string') return { k: 'head', id: `head:${w}`, name: w }
  const [key, name, say, words, also] = w
  const row = rowOf(key)
  if (!row) return null
  const why = row.needs && !needMet(row.needs, o, facts) ? (WHY[row.needs] ?? (OPTION_NEEDS as Record<string, { why: string }>)[row.needs]?.why ?? 'Not now') : undefined
  const base = { id: key, name, say, ...(also ? { also } : {}), ...(why ? { why } : {}) }
  if (key === 'importTextures') return { k: 'field', ...base, text: gameFolderHere(), button: words?.[0] ?? 'Get them' }
  if (ACTIONS.has(key)) return { k: 'act', ...base, button: words?.[0] ?? 'Do it' }
  const now = (o as unknown as Record<string, unknown>)[key]
  const place = (v: unknown) => row.values.findIndex((x) => x.value === v)
  const values = row.values.map((v, i) => words?.[i] ?? plain(v.label)), at = Math.max(0, place(now)), d = place(def[key])
  const out = { ...base, values, at, ...(d >= 0 ? { def: d } : {}) }
  if (key === 'menuKey' && !why && keyIsTaken(o as unknown as Record<string, unknown>, facts)) return { k: 'pick', ...out, say: KEY_TAKEN, values: values.map((v, i) => (i === at ? `${v} (taken)` : v)) }
  if (key === 'skyTime') return { k: 'times', ...out }
  if (row.slider) return { k: 'slide', ...out }
  const on = row.values.findIndex((v) => v.value === true || (row.values.length === 2 && (v.value === 'on' || v.value === 'bed' || v.value === 'name')))
  if (row.values.length === 2 && on >= 0) return { k: 'switch', ...out, on, off: 1 - on }
  const cannot = row.values.flatMap((v, i) => (v.needs && !needMet(v.needs, o, facts) ? [i] : []))
  return { k: 'pick', ...out, ...(cannot.length ? { cannot } : {}) }
}

/** What the pages need to know beside the options. show: the demo of a special day is on now. */
export type HomeFacts = { show?: 'new year' | 'christmas' | null; /** Which special days can be shown now (options.ts daysOpen); left out: all. */ days?: { christmas: boolean; newyear: boolean } }

function homeRows(o: Options, facts: OptionFacts, def: Record<string, unknown>, home: HomeFacts): OverlayRow[] {
  const find = (key: string) => PAGES.flatMap((p) => p.rows).find((w) => typeof w !== 'string' && w[0] === key)!
  const at = lookNow(o)
  return [
    { k: 'switch', id: 'hidden', name: 'Show Hungerbar', say: 'The hearts, the food and the bars over your prompt', also: 'hide hud f1 off', values: ['On', 'Off'], at: o.hidden ? 1 : 0, def: 0, on: 0, off: 1 },
    {
      k: 'tiles', id: 'open', name: 'Open', also: 'inventory statistics house new year show fireworks',
      cards: [
        { id: 'house', name: 'Steve\'s house', pic: 'item.door', go: 'house' },
        { id: 'inventory', name: 'Inventory', pic: 'item.chest', go: 'inventory' },
        { id: 'statistics', name: 'Statistics', pic: 'item.writtenBook', go: 'statistics' },
        // (gone when its days are over; one that runs can always be stopped)
        ...(home.show || home.days?.newyear !== false ? [{ id: 'show', name: home.show ? 'Stop the show' : 'New Year show', pic: 'item.fireworkRocket', ...(home.show ? {} : { shut: true as const }) }] : []),
      ],
    },
    { k: 'looks', id: 'looks', name: 'Pick a look', say: 'One press changes it all. Ctrl+Z takes it back', also: 'preset theme style', at, cards: LOOKS.map(({ id, name, say, pic }) => ({ id, name, say, pic })) },
    ...['skyTime', 'motion'].map((k) => wordsRow(find(k), o, facts, def)).filter((r): r is OverlayRow => r !== null),
  ]
}

/** The option pages come after the home page and the menu's own screens (overlay.ts puts those between). */
export const OPTIONS_AT = 10
/** Who made it, and where to find him. */
const creditsSection = (version: string, update: OverlayRow): OverlaySection => ({
  t: 'section', id: 'credits', order: OPTIONS_AT + PAGES.length, name: 'Credits', icon: 'item.dandelion', say: `Made by ${MAKER} (${MAKER_PAGE})`, also: 'about author developer who made links',
  rows: [
    { k: 'roll', id: 'roll', name: 'The credits', say: 'They roll up the screen, as at the end of the game', button: 'Play', roll: rollLines(version) },
    ...LINKS.map((l): OverlayRow => ({ k: 'link', id: l.id, name: l.name, say: l.shown, pic: l.icon, url: l.url, ...(l.also ? { also: l.also } : {}) })),
    update,
    { k: 'line', id: 'trademark', name: TRADEMARK },
  ],
})
/** Every page of options as it is now, the home page and the credits. */
export function overlaySections(o: Options, facts: OptionFacts, home: HomeFacts = {}, version = 'Hungerbar', update: UpdateState = { k: 'check' }): OverlaySection[] {
  const def = optionDefaults() as unknown as Record<string, unknown>
  const info = texturesInfo(facts)
  return [
    { t: 'section', id: 'home', order: 0, name: 'Home', icon: 'item.grass', say: 'Everything here changes at once, so you can watch it', rows: homeRows(o, facts, def, home) },
    ...PAGES.map((p, i): OverlaySection => {
      const rows = p.rows.map((w) => wordsRow(w, o, facts, def)).filter((r): r is OverlayRow => r !== null)
      if (p.id === 'world') {
        // (a day that is not now is there, but shut: it comes by itself on its date)
        const day = (id: string, name: string, on: boolean, open: boolean | undefined, from: string) => ({ id, name: on ? 'Stop it' : open === false ? `${name}: ${from}` : `Show me ${name}`, say: on ? '' : open === false ? `It comes by itself on ${from}` : 'About a minute, over your own world, then it goes by itself', pic: '', ...(on ? {} : { shut: true as const, ...(open === false ? { off: true as const } : {}) }) })
        rows.splice(rows.findIndex((r) => r.id === 'worldSeasons') + 1, 0, { k: 'acts', id: 'day', name: 'Show me a special day', cards: [day('christmas', 'Christmas', home.show === 'christmas', home.days?.christmas, '24 December'), day('newyear', 'New Year', home.show === 'new year', home.days?.newyear, '31 December')] })
      }
      if (p.id === 'more') {
        const { menuAddon, keyInstead } = facts as { menuAddon?: 'ask' | 'in'; keyInstead?: string }
        const key = rows.findIndex((r) => r.id === 'menuKey')
        if (keyInstead && key >= 0) rows[key] = { ...rows[key]!, say: `This Mac gives it with Control too: ${keyWords(keyInstead)}` }
        if (menuAddon) rows.splice(key + 1, 0, menuAddon === 'ask'
          ? { k: 'act', id: 'menuAddon', name: 'Over Claude, with its key', say: 'Adds a small GNOME extension. Then log out and in once', also: 'ubuntu gnome extension setup alt', button: 'Set up' }
          : { k: 'act', id: 'menuAddon', name: 'Over Claude, with its key', say: 'Its small GNOME extension is on', also: 'ubuntu gnome extension remove', button: 'Take it out...', ask: 'Take the GNOME extension out? The menu then fills the screen, and its key stops.' })
        rows.push(
          { k: 'head', id: 'head:again', name: 'Start again' },
          { k: 'act', id: 'resetAll', name: 'Reset everything', say: 'Every option goes back to how it came', also: 'default restore', button: 'Reset...', ask: 'Put every option back to how it came?' },
        )
      }
      return { t: 'section', id: p.id, order: OPTIONS_AT + i, ...(i === 0 ? { gap: true as const } : {}), name: p.name, icon: p.icon, say: p.id === 'pictures' && info ? info : p.say, rows }
    }),
    creditsSection(version, updateRow(update, o)),
  ]
}

/** What a change is called in the menu's last line: "Clouds: Off". */
export function changeWords(sections: readonly OverlaySection[], id: string, i: number): string {
  for (const s of sections) for (const r of s.rows) if (r.id === id && r.values) return `${r.name}: ${r.values[i] ?? ''}`
  return ''
}

// ---------- the pictures and the letters ----------
type Pictures = OverlayLook['sprites']
/** (the kit has a tile standing in for these) */
const OURS_FIRST = new Set(['item.door', 'item.sapling'])
function drawn(name: string): Pictures[string] | null {
  const s = K.tex(name) ?? K.ownWidget(name) ?? (OURS_FIRST.has(name) ? ownDrawing(name) : K.ownPicture(name)) ?? ownDrawing(name)
  return s ? { w: s.w, h: s.h, pal: s.pal, rows: s.rows, ...(s.cpp ? { cpp: s.cpp } : {}), ...(s.nine ? { nine: s.nine } : {}) } : null
}
/** The letters of a page's words. */
const wordsOf = (s: OverlaySection): string => [s.name, s.say, ...s.rows.flatMap((r) => [r.name, r.say, r.why, r.button, r.ask, r.text, ...(r.values ?? []), ...(r.cards ?? []).flatMap((c) => [c.name, c.say]), ...(r.slots ?? []).flatMap((x) => [x.name, x.say]), ...(r.hot ?? []).flatMap((x) => [x.name, x.say]), ...(r.roll ?? []).map((x) => x.t)])].join('')
function fontOf(letters: Iterable<string>): OverlayLook['font'] {
  const font: OverlayLook['font'] = {}
  for (const c of letters) {
    const g = c === ' ' ? { rows: [], adv: K.glyphAdvance(c) } : K.glyphRows(c)
    font[c] = [g.adv, ...g.rows]
  }
  return font
}

/** The look: the pack's pictures where the person uses them, ours for the rest, and every letter the pages need. */
export function overlayLook(sections: readonly OverlaySection[], more = ''): OverlayLook {
  const sprites: Pictures = {}
  for (const name of [...OVERLAY_SPRITES, ...OVERLAY_PICTURES]) { const s = drawn(name); if (s) sprites[name] = s }
  const letters = new Set(more)
  for (let c = 32; c < 127; c++) letters.add(String.fromCharCode(c))
  for (const s of sections) for (const c of wordsOf(s)) letters.add(c)
  const C = K.C
  return { t: 'look', letters: K.TEX_ALPHA, sprites, font: fontOf(letters), tip: { fill: `${C.tipFill}F0`, top: `${C.tipTop}50`, bottom: `${C.tipBottom}50` } }
}
/** The pictures and letters these pages need beside `had` (names, and letters as they are), which it adds them to; null: none. */
export function overlayMore(sections: readonly OverlaySection[], had: Set<string>): Omit<OverlayLook, 't' | 'tip'> & { t: 'more' } | null {
  const sprites: Pictures = {}, letters = new Set<string>()
  const add = (name: string | undefined) => {
    if (!name || had.has(name)) return
    had.add(name)
    const s = drawn(name)
    if (s) sprites[name] = s
  }
  for (const s of sections) {
    add(s.icon)
    for (const r of s.rows) {
      add(r.pic)
      for (const x of [...(r.slots ?? []), ...(r.hot ?? [])]) add(x.pic)
      for (const t of Object.values(r.tiles ?? {})) add(t)
      if (r.k === 'tiles') for (const c of r.cards ?? []) add(c.pic)
    }
    for (const c of wordsOf(s)) if (!had.has(c) && !(c >= ' ' && c <= '~')) { had.add(c); letters.add(c) }
  }
  return Object.keys(sprites).length || letters.size ? { t: 'more', letters: K.TEX_ALPHA, sprites, font: fontOf(letters) } : null
}
