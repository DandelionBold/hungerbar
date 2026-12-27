// The menu over the window as the game's own Esc menu: the Game Menu, its Options, and their pages, each button where the
// game has it. The other look of the same menu is the list at the side (overlay-pages.ts); both show the same rows, so an
// option's values, its rules and its words are never written twice: a page here only says which rows it has, in which
// order, and the short name each has on a button ("Clouds: ON"). Pure and unchanging: the program is sent it once.
import { OVERLAY_PAGES } from './overlay-pages.ts'
import { SCREEN_PAGES } from './overlay-screens.ts'

/** What a page holds. head: a heading. id: a row of the side menu by its id (wide: across the whole list; beside: the
 *  row of the small square button at its right). card: a card of
 *  a row ("day.newyear"), `stop` its words while it runs. go: a page, or one of the menu's own screens. */
export type GameItem = { head: string } | { id: string; label?: string; wide?: true; beside?: string } | { card: string; label: string; stop?: string; wide?: true } | { go: string; label: string; tip?: string; wide?: true }
/** kind: pause is the Game Menu, main the Options, list a page of rows. side: its page in the side menu. info: that side
 *  page's own line under the title. */
export type GamePage = { id: string; kind: 'pause' | 'main' | 'list'; title: string; side: string; info?: true; top?: GameItem[]; items: GameItem[]; foot?: GameItem }

const heads = (rows: [string, ...(string | [string, string] | [string, string, 'wide'])[]][]): GameItem[] => rows.flatMap(([head, ...ids]) => [...(head ? [{ head }] : []), ...ids.map((x): GameItem => (typeof x === 'string' ? { id: x } : { id: x[0], label: x[1], ...(x[2] ? { wide: true as const } : {}) }))])

export const GAME_MENU: readonly GamePage[] = [
  {
    id: 'menu', kind: 'pause', title: 'Game Menu', side: 'home',
    items: [
      { go: 'back', label: 'Back to Game', wide: true },
      { go: 'inventory', label: 'Inventory', tip: 'What Steve has, and everything you can ask Claude for' }, { go: 'statistics', label: 'Statistics', tip: 'Your numbers now, and since you began' },
      { go: 'house', label: 'Steve\'s House', tip: 'Draw his house with the mouse. He builds it while Claude works' }, { go: 'status', label: 'Debug', tip: 'Every reading, and where it comes from' },
      { go: 'options', label: 'Options...' }, { go: 'worldOptions', label: 'World Options...' },
      { card: 'open.show', label: 'New Year Show', stop: 'Stop the Show', wide: true },
      { go: 'credits', label: 'Credits', tip: 'Who made this, and where to find him', wide: true },
    ],
  },
  {
    id: 'options', kind: 'main', title: 'Options', side: 'home',
    top: [{ id: 'hidden', label: 'Show Hungerbar' }, { id: 'menuStyle', label: 'Menu' }],
    items: [
      { go: 'skin', label: 'Skin Customization...', tip: 'Steve, the name over him, and his bed' }, { go: 'days', label: 'Special Days...', tip: 'Christmas and the New Year countdown, and a show of each' },
      { go: 'video', label: 'Video Settings...', tip: 'How big it is, where it is, and how the world is drawn' }, { go: 'controls', label: 'Controls...', tip: 'The mouse, and how this menu opens' },
      { go: 'bars', label: 'Hearts and Bars...', tip: 'Which parts the bar over your prompt shows, their numbers, and when they warn you' }, { go: 'chat', label: 'Chat Settings...', tip: 'The glass behind your messages, the colours, and the news line' },
      { go: 'packs', label: 'Resource Packs...', tip: 'Minecraft\'s own pictures, or ours, piece by piece' }, { go: 'access', label: 'Accessibility Settings...', tip: 'How much moves, and each thing that does' },
      { go: 'worldOptions', label: 'World Options...', tip: 'The time of day, the animals, the trees and the rest of Steve\'s world' }, { go: 'credits', label: 'Credits & Attribution...', tip: 'Who made this, and where to find him' },
    ],
    foot: { id: 'resetAll', label: 'Reset Everything...' },
  },
  { id: 'skin', kind: 'list', title: 'Skin Customization', side: 'world', items: heads([['', 'worldSteve', ['worldNameTag', 'Name Tag'], ['worldOp', 'Admin Name'], ['worldHome', 'Bed']]]) },
  {
    id: 'days', kind: 'list', title: 'Special Days', side: 'world',
    items: [{ id: 'worldSeasons', label: 'Special Days', wide: true }, { head: 'Show Me Now' }, { card: 'day.christmas', label: 'Christmas', stop: 'Stop Christmas' }, { card: 'day.newyear', label: 'New Year Countdown', stop: 'Stop the Countdown' }],
  },
  {
    id: 'video', kind: 'list', title: 'Video Settings', side: 'hud',
    items: heads([
      ['Display', ['size', 'GUI Scale'], ['place', 'Bar Place'], ['band', 'Bar Height']],
      ['Quality & Performance', ['looks', 'Preset', 'wide'], ['worldScale', 'World Size'], ['clouds', 'Clouds'], ['backdrop', 'Behind Chat'], ['ground', 'Behind Hearts'], ['barGlass', 'Bar Glass'], ['worldPhantom', 'Phantoms']],
    ]),
  },
  {
    id: 'bars', kind: 'list', title: 'Hearts and Bars', side: 'hud',
    items: heads([
      ['Your Limits', 'showHearts', 'showFood', 'showBubbles', ['showXp', 'Experience Bar'], ['showLevel', 'Level'], ['levelSpot', 'Level Shows']],
      ['Numbers', ['numbers', 'Show Numbers'], ['numbersSession', '5-Hour Percent'], ['numbersWeek', 'Week Percent'], ['numbersContext', 'Memory Percent']],
      ['More on the Bar', 'showHotbar', ['showHeldName', 'Tool Name'], ['showEffects', 'Effect Icons'], ['bossBar', 'Boss Bar'], ['bossOther', 'Other Model\'s Bar'], ['showHelperDots', 'Helper Dots'], ['showDeathScreen', 'Death Screen'], ['deathWords', 'Death Words'], ['prPlace', 'Pull Request']],
      ['When It Warns You', ['lowHearts', 'Low Hearts'], ['lowFood', 'Low Food'], ['cacheTime', 'Bubbles Last'], ['staleAfter', 'Old After']],
      ['The Statistics Screen', 'itemPickaxe', 'itemBook', ['itemIngot', 'Money Spent'], ['itemEmerald', 'Extra Credits'], 'itemTotem', ['itemBed', 'Memory Timer'], 'itemGrass'],
    ]),
  },
  { id: 'controls', kind: 'list', title: 'Controls', side: 'more', items: heads([['Mouse', ['pointer', 'Point and Click'], ['showTooltips', 'Hover Boxes'], ['hint', 'First Tip']], ['Menus', ['menuKey', 'Open Menu'], ['menus', 'Menus'], ['menuRow', 'Buttons Under the Bar', 'wide']]]) },
  { id: 'chat', kind: 'list', title: 'Chat Settings', side: 'chat', items: heads([['', ['chatLook', 'Chat'], ['veil', 'Glass'], 'colours', ['toolIcons', 'Tool Icons'], ['showNews', 'News Line'], ['footer', 'Footer Line'], ['spinnerMark', 'Working Heart']]]) },
  {
    id: 'packs', kind: 'list', title: 'Select Resource Packs', side: 'pictures', info: true,
    items: heads([
      ['', ['textureSet', 'Pictures', 'wide'], ['importTextures', '', 'wide'], ['useAllGame', 'All From Minecraft'], ['useAllMine', 'All Ours']],
      ['The Hearts and the Bars', 'texHearts', 'texFood', 'texAir', 'texHotbar', 'texOffhand', 'texSelection', 'texXp', 'texLocator', 'texBoss', 'texEffectFrames', 'texEffects', 'texToast', 'texTooltip', 'texFont', 'texSunMoon'],
      ['Menus', 'texButtons', 'texSlider', 'texTextField', 'texSlots', 'texWindow', 'texInventory', 'texMenu'],
      ['The World', 'texItems', 'texBlocks', ['texMobs', 'Steve and Animals']],
    ]),
  },
  {
    id: 'access', kind: 'list', title: 'Accessibility Settings', side: 'motion',
    items: heads([['', ['motion', 'Movement', 'wide'], ['reducedMotion', 'When Windows Animations Are Off', 'wide'], ['shakeHearts', 'Low Hearts Shake'], ['jitterFood', 'Food Hops'], ['swing', 'Pickaxe Swings'], ['glint', 'Pickaxe Shine'], ['cloudDrift', 'Clouds Drift'], ['showToasts', 'Toasts'], ['toastSlide', 'Toasts Slide In']]]),
  },
  {
    id: 'worldOptions', kind: 'list', title: 'World Options', side: 'world',
    items: [...heads([['', ['skyTime', 'Time'], ['moon', 'Moon'], ['worldMobs', 'Mobs'], ['worldJoke', 'Joke Builds'], ['worldTree', 'Tree'], ['worldFlowers', 'Flowers'], ['worldSign', 'Folder Sign'], ['worldTerrain', 'Ground From Work']]]), { go: 'days', label: 'Special Days...', tip: 'Christmas and the New Year countdown, and a show of each' }, { go: 'skin', label: 'Skin Customization...', tip: 'Steve, the name over him, and his bed' }],
  },
  {
    id: 'credits', kind: 'list', title: 'Credits & Attribution', side: 'credits', info: true,
    items: [
      { id: 'roll', label: 'Credits', wide: true },
      { head: 'Find Me' }, { id: 'link.site', wide: true }, { id: 'link.mail', wide: true }, { id: 'link.github' }, { id: 'link.linkedin' }, { id: 'link.tiktok' }, { id: 'link.all', label: 'All My Links' },
      { head: 'Hungerbar' }, { id: 'link.repo', label: 'The Code', beside: 'update' }, { id: 'link.bug', label: 'Report a Bug' },
    ],
  },
]
/** Every page a person can be on, in either look. */
export const GAME_IDS: ReadonlySet<string> = new Set([...GAME_MENU.map((p) => p.id), ...SCREEN_PAGES, ...OVERLAY_PAGES])
