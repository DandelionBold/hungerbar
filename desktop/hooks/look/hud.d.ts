// Types of hud.js (hand-written; keep in step with it). The band: Minecraft's HUD drawn from the view.
import type { HudView } from '../core.js'
import type { Defs } from './kit.js'

/** The view hudSvg draws: HudView (core.d.ts); every field the look reads is in it. */
export type LookView = HudView

export type HudMoments = { hitAgoMs?: number; refillAgoMs?: number; eatAgoMs?: number; levelAgoMs?: number; heldAgoMs?: number; beeAgoMs?: number; commitAgoMs?: number; totemAgoMs?: number; goldAgoMs?: number }
/** Options > HUD > Show each part (missing or true: shown). */
export type HudParts = Partial<Record<'hearts' | 'food' | 'bubbles' | 'xp' | 'level' | 'hotbar' | 'heldName' | 'bossBar' | 'effects' | 'toasts' | 'helperDots' | 'tooltips' | 'deathScreen', boolean>>
/** Options > HUD > Statistics tab (once Hotbar items): missing or true: the reading is shown. */
export type HudItems = Partial<Record<'pickaxe' | 'book' | 'ingot' | 'emerald' | 'totem' | 'bed' | 'grass', boolean>>
/** Options > Motion > Each one (missing or true: it moves, while Motion is not Still). */
export type HudMoving = Partial<Record<'shakeHearts' | 'jitterFood' | 'glint' | 'cloudDrift' | 'toastSlide' | 'swing', boolean>>

/** A reading's hotbar cell as the band draws it: its picture (a kit item name), its stack count, its tooltip. */
export type ReadingCell = { item: string; count?: string | null; name?: string; tip: { t: string }[]; alt: string; pile?: boolean } | null
/** The readings' cells by their old cell (ITEM_CELL: pickaxe 0, book 1, bed 2, ingot 3, totem 4, emerald 5, grass 7, cobble 8). */
export const ITEM_CELL: Readonly<Record<'pickaxe' | 'book' | 'bed' | 'ingot' | 'totem' | 'emerald' | 'grass' | 'cobble', number>>
export function hotbarCells(v: LookView, now: number, items?: HudItems): ReadingCell[]
/** The readings as the Inventory screen's Statistics tab shows them: [name, value, reading]. */
export function statRows(v: LookView, now: number, items?: HudItems): [string, string, string][]

/** final/README.md's opts. */
export type HudOpts = {
  /** Band width in CSS px, clamped 570-2000. */
  width?: number
  scale?: 2 | 3
  /** auto: the dark picture with the light one under its own prefers-color-scheme (only once /hb probe said that works). */
  mode?: 'dark' | 'light' | 'auto'
  /** 'clear': the world is behind the chat, so the band has none: the HUD over the app's own band ground,
   *  darkened by CLEAR_WASH. */
  ground?: 'world' | 'dirt' | 'plain' | 'clear'
  /** How dark the band's ground is with 'clear', 0 to 1 (CLEAR_WASH when left out). */
  wash?: number
  band?: 'compact' | 'full'
  /** The figures beside the meters, readable without hovering (on when left out; the shell's Options decide, Numbers:
   *  Off by default); or each one on or off. Off: no % anywhere on the band, only in the tooltips. */
  figures?: boolean | { session?: boolean; week?: boolean; context?: boolean }
  show?: HudParts
  items?: HudItems
  moving?: HudMoving
  /** Clouds: OFF. */
  clouds?: boolean
  /** Readings: the hearts count as low (and shake) at this % or less; lowFood only decides the boss bar ('low', below):
   *  the food hops at every level, as the game's. Default 20. */
  lowHearts?: number
  lowFood?: number
  /** Boss bar for the week of the model in use (the Fable week): whenever that model is in use ('always', the default,
   *  the terminal's rule), only while it is at or under lowFood ('low'), or never ('off'). The spend-limit bar is not
   *  affected. A bar has no words: its tooltip has them. */
  bossBar?: 'low' | 'always' | 'off'
  /** The grey bar for the Fable week while another model is in use (view.fableOther). Default false: never drawn. */
  bossOther?: boolean
  /** What the green number in the level spot shows: the compactions ('compactions', the default, the terminal's level:
   *  nothing before the first one) or, with the figures on, the context % ('context'). */
  levelSpot?: 'context' | 'compactions'
  /** A zone id (HudPicture.zones): that zone's tooltip is drawn visible and its hover highlight is on, with no :hover
   *  needed. An unknown id, or a zone with no tooltip, changes nothing. */
  tip?: string
  /** Death screen words: the game's "You Died!" or the plain "Session used up". */
  deathWords?: 'game' | 'plain'
  motion?: 'lively' | 'gentle' | 'still'
  /** 'move': no rule for the system's reduced motion (Windows animations OFF makes the app report it), so
   *  Lively or Gentle plays even then; missing or 'still': that rule stops every loop, as before. Still is Still. */
  reducedMotion?: 'still' | 'move'
  /** Epoch ms: loops take their phase from it, so a redraw continues them. */
  now?: number
  moments?: HudMoments
  news?: { text: string; agoMs: number }
  toast?: { title: string; text: string; icon: string; agoMs: number }
  /** fast mode is on: the Speed effect. */
  fast?: boolean
  /** Steve's items that just landed in his hotbar, by item id: ms since (sites/band.tsx popsAt); each
   *  slot holding one pops while that is under POP_MS (twice that in Gentle). */
  pops?: Record<string, number>
  /** The game's F1: only the ground. */
  hidden?: boolean
  /** New Year: the title in front of the chat counts the last ten seconds and says the greeting (sites/title.tsx), so the
   *  action bar's lines leave that time to it. */
  nyFront?: boolean
  idPrefix?: string
  /** A fixed time of day (game ticks 0-23999) in place of the session's. */
  tick?: number
  /** his local midnight (epoch ms): with Sky time My clock (skyClock), or Session with no 5-hour window, the sky is his clock's day. */
  clockDay?: number
  skyClock?: boolean
  /** a glide of the sky's time: lag ticks at at (epoch ms), less and less until GLIDE_MS later. */
  skyGlide?: SkyGlide | null
  /** A fixed moon phase (0-7 or its name) in place of the week's. */
  moonPhase?: number | string
  /** The world behind the HUD (look/world.js): each part on or off, and how it is drawn. Missing: the defaults (every
   *  part on, the seed's tree, the bed as home, the name tag, an operator in gold, phantoms seen from the front).
   *  scale 'near': the older strip of blocks in place of the world. */
  world?: HudWorldOpts
  /** The pull request in the git readout: false hides it. Default on. */
  pr?: boolean
  /** Where the pull request sits: 'inline' after the branch (the default), or 'above' over the food row's end. */
  prAt?: 'inline' | 'above'
  /** The first-run hint: the game's tutorial toast in a world lane ("Open your inventory"). Default off. */
  hint?: boolean
  /** The hotbar's 9 slots and pins (look/items.js; Options.hotbar): null or missing, the default layout. Steve's items
   *  (view.world.inv) fill his unpinned slots, and the frame follows the item in his hand. */
  hotbar?: import('./items.js').HotbarSlot[] | null
  /** What Steve holds while the band draws no world (ground 'clear'): the window world's hand (windowSvg), for the
   *  hotbar's frame. */
  _hand?: WindowPicture['hand']
  /** the light-mode looks to draw with (theme.js LIGHT_LOOK when left out). */
  lightLook?: Partial<import('./theme.js').LightLook>
  /** whether the picture may carry light-mode rules; left out, kit.js lightRules (/hb probe's Mode answer). */
  lightRules?: boolean
}

/** Options > Sky and World, the world's own rows (look/world.js reads them; every one is optional). */
export type HudWorldOpts = {
  tree?: 'seed' | 'oak' | 'birch' | 'spruce' | 'cherry' | 'none'
  home?: 'bed' | 'none'
  mobs?: boolean
  steve?: boolean
  sign?: boolean
  terrain?: boolean
  flowers?: boolean
  nameTag?: 'name' | 'off'
  op?: 'gold' | 'tag' | 'off'
  phantom?: 'front' | 'side'
  scale?: 'far' | 'near'
  /** Joke builds (default on): by day, after 2 quiet minutes, Steve builds the sheep machine. A joke build with a
   *  switch of its own: the one declared exception to his survival inventory (it takes nothing and gives nothing). */
  joke?: boolean
  /** a special day's look (hooks/options.ts seasonOf); absent on every other day. newYear, the New
   *  Year's midnight (epoch ms) the countdown and the fireworks go by; quiet: no words in the action bar (News line OFF). */
  season?: 'christmas' | 'newyear'
  newYear?: number
  quiet?: boolean
  /** 24 December to 8 January: the New Year's midnight (epoch ms) the snow, the presents and the red bar go by (hooks/options.ts winterOf). */
  winter?: number
}
/** view.world: what the world shows about the session. A field the data cannot fill is left out (nothing is drawn). */
export type HudWorld = {
  /** Picks the tree and where the flowers grow. */
  seed?: string
  /** The name over Steve's head. */
  user?: string
  /** True while Claude Code runs elevated (Administrator, root): the operator's gold name. */
  op?: boolean
  /** The folder Claude Code runs in: the spawn point's sign. */
  folder?: string
  /** What Steve does: idle, swing (a tool runs), look (a question for you), hurt (a tool failed); agoMs: since when. */
  steve?: { act?: 'idle' | 'swing' | 'look' | 'hurt' | 'mine' | 'build' | 'read' | 'web'; agoMs?: number; ended?: boolean; did?: string }
  plot?: string[]
  walk?: { x0: number; x1: number; t0: number; W: number }
  strollFrom?: number | null
  house?: { rows: string[]; built: number }
  /** A demo's own special day (hooks/look/demo.js), with its midnight. */
  season?: 'christmas' | 'newyear'
  newYear?: number
}
/** view.git.pr: the branch's pull request. */
export type HudPr = {
  n: number
  state?: 'open' | 'merged' | 'closed'
  draft?: boolean
  checks?: 'running' | 'passed' | 'failed' | null
  counts?: { total?: number; done?: number; failed?: number }
  review?: 'approved' | 'changes' | null
  conflict?: boolean
  /** An old reading: drawn grey. */
  stale?: boolean
  title?: string
  url?: string
  /** How old the reading is, in words ('4 min ago'). */
  age?: string
  /** When it was merged, in words. */
  when?: string
}

export type HudPicture = {
  /** One <svg>, always under 100,000 characters. */
  source: string
  /** Size in CSS px. */
  w: number
  h: number
  /** Plain-English summary for screen readers. */
  alt: string
  /** Every visible string. */
  texts: string[]
  /** Where each tooltip lands (GUI px from the band's top left), its size, its last line and every line it shows:
   *  every one is inside the band. id: the zone it belongs to; shown: the one opts.tip made visible. */
  tips?: { x: number; y: number; w: number; h: number; last: string; lines: string[]; id?: string; shown?: true }[]
  /** One box per thing a person can point at, in CSS px from the picture's top left (the space of w and h), only for
   *  what is drawn: 'hearts', 'food', 'xp', 'level', 'context' (the context figure beside the hotbar, Numbers: On),
   *  'bubbles', 'boss' (and 'boss:1' for a second bar), 'git', 'pr' (the pull request), 'terrain', 'spawn' (the
   *  world's spawn point: Steve, the sign, the home), 'offhand', 'cell:0' to 'cell:8', 'effect:0' and up in
   *  drawing order, 'plate:0' and up (Config error, DEMO). 'xp', 'level' and 'context' share one tooltip (its tips id is
   *  'xp'). A tooltip never covers its own zone where the band has a clear spot for it (with opts.tip it is placed by
   *  the forced zone). Empty on the ban screen and with the HUD hidden. */
  zones: HudZone[]
  /** With the death screen shown: its lines' boxes [x, y, w, h] (GUI px, the shadow in them) and the HUD's
   *  figures' boxes, kept and left out (within DEATH_GAP of a line). */
  death?: { rows: number[][]; kept: number[][]; left: number[][] }
  /** What the budget ladder held back ('tooltips.hidden', 'world.<flowers|tree|bed>', pack names, sky.clouds /
   *  sky.stars, effect.<name>; Steve's own slots last: 'world.swap', 'world.steve'). */
  held: string[]
  fxShown?: number
  fxMinor?: number
  fxCutNames?: string[]
}

export type HudZone = { id: string; x: number; y: number; w: number; h: number }

/** The clear gap beside a death screen line, GUI px (across; 1 up and down): a HUD figure nearer is left out. */
export const DEATH_GAP: number
export function hudSvg(view: LookView, opts?: HudOpts): HudPicture
/** Group 4: the Totem of Undying's activation, one pose a tick (0 to 40) on a W x H band. */
export function totemPoses(W: number, H: number, offX: number, offY: number): { x: number; y: number; k: number; cy: number; cr: number; sk: number; rot: number }[]
/** "3 h 36 min", "2 d 5 h", "12 min" (whole minutes, rounded up), or null. */
export function timeLeftWords(ms: number): string | null
/** Group 8 (place C): the death screen's time left line, or null. */
export function deathLeftLine(view: LookView, now: number, short?: boolean): string | null
/** Is the band the ban's screen or the death screen (opts.show.deathScreen: false draws none)? */
export function outScreen(view: LookView | null, opts?: { show?: { deathScreen?: boolean } }): boolean
/** When the death screen's time left next changes, or null when this view shows no death screen. */
export function deathLineNextAt(view: LookView | null, now: number): number | null
/** The band's ground's darkening with the world behind the chat (ground 'clear'). */
export const CLEAR_WASH: number
/** The window world: the world for the whole window behind the chat, its own budget. */
export type WindowPicture = {
  /** One <svg>, viewBox W x H GUI px, preserveAspectRatio xMidYMax slice (it fills its box). */
  source: string
  /** CSS px (2 a GUI px). */
  w: number
  h: number
  alt: string
  /** Where things stand in it, for the hooks (look/walk.js Places), as the band's are. */
  places: import('./walk.js').Places | null
  /** What Steve holds now, and over his stroll (world.js worldScene's hand): the band's hotbar frame follows it. */
  hand: { now: string | null; tl: { D: number; seed: number; segs: [number, number, string][]; pick: string } | null } | null
  /** What its budget held back ('world.flowers', 'sky.clouds', 'world.crew.still', pack names...). */
  held: string[]
  lay: import('./world.js').WindowLayout
  /** Where its creatures and the joke machine stand (world.js worldScene's crewAt). */
  crewAt: { lane: number | null; hives: number[]; villagers: number[]; machine: number | null } | null
}
/** The window world for a window W x H GUI px with the chat column col GUI px wide in the middle, under max characters
 *  (default 99,000); null when the window is too narrow for it. */
export function windowSvg(view: LookView, opts: HudOpts, win: { W: number; H: number; col: number }, max?: number): WindowPicture | null
/** GUI px each boss bar takes at the top of the band (a 5 px bar and a 3 px gap). */
export const BOSS_PITCH: number
export const BOSS_NAME: number
/** Band size in GUI px. boss: true/false or the number of boss bars (compact: 8 more each; full at 2x: 8 more for each
 *  after the first; full at 3x: 8 more each). */
export function bandSize(width: number, scale: number, boss: boolean | number, band?: 'compact' | 'full', named?: number): { W: number; H: number }
export function layout(W: number, H: number): { hx: number; hy: number; xpY: number; levelY: number; heartY: number; bubbleY: number; heldY: number; actionY: number }
/** In-game menus since 1.20.5: the world, blurred, under a dark wash. */
export function worldBackdrop(d: Defs, W: number, H: number): string
export const TEX_LADDER: string[][]
/** The world's decoration the budget drops first, in order (after the hidden tooltips). */
export const WORLD_LADDER: string[]
export const EMPTY_S: number
export const REGEN_S: number
/** the item pop's length (5 ticks), its squash at f (popTime less the partial tick: [width, height]),
 *  and its keyframes. */
export const POP_MS: number
export function popScale(f: number): [number, number]
export const POP_KEYS: string
/** the golden apple's eat and its Regeneration II, ms. */
export const GOLD_EAT_MS: number
export const GOLD_REGEN_MS: number
/** the empty bubbles' wobble, bubble by bubble (0 the rightmost), ticks 0 to 19: 0 or 1 px. */
export function wobblePicks(food: number, lowHearts: boolean): number[][]
export const GLINT_MAX: number
export const SKY_GRID: number[]
export function skyTick(view: LookView, opts?: HudOpts): number
export function skyAt(tick: number): Record<string, unknown>
export function celestial(tick: number): Record<string, unknown>
export function tickName(tick: number): string
export function moonPhase(view: LookView, opts?: HudOpts): number
export function skyMotion(view: LookView, opts?: HudOpts, now?: number, live?: boolean): null | { startMs: number; durS: number; delayS: number; frames: { pct: number; t: number }[] }

/** the sky's sun, moon, stars and glow are drawn only when they come within this many ms; a picture whose sky
 *  moves is drawn again once it is SKY_REDRAW_MS old (sites/band.tsx redrawStaleSky). */
export const SKY_SOON_MS: number
export const SKY_REDRAW_MS: number
export function skyRedrawDue(view: HudView, opts: { motion?: string; tick?: number; skySteps?: boolean; clockDay?: number; skyClock?: boolean; skyGlide?: SkyGlide | null }, now: number, drawnAt: number | null): boolean
/** a glide of the sky's time. */
export type SkyGlide = { lag: number; at: number }
export const DAY_MS: number
export const CLOCK_GRID: number[]
export const GLIDE_MS: number
export const GLIDE_MIN: number
export function shortTicks(dt: number): number
/** the glide the next picture's sky takes (prev: the last picture's sky in this process; stored: the store's record, or null when there is none). */
export function nextGlide(prev: { view: { five?: unknown; extra?: unknown }; opts: HudOpts } | null, stored: { glide: SkyGlide | null } | null, view: { five?: unknown; extra?: unknown }, opts: HudOpts, now: number): SkyGlide | null
/** when his world is at night and at dusk two hours either side of now (epoch ms spans, a minute apart), as
 *  its pictures show its sky: the hooks pick the night cards by them. */
export function skySpans(view: { five?: unknown } | HudView, opts?: { tick?: number; now?: number; clockDay?: number; skyClock?: boolean; skyGlide?: SkyGlide | null }, now?: number): { night: [number, number][]; dusk: [number, number][] }
/** When Windows animations are off: Move anyway (opts.reducedMotion 'move'): no reduced-motion rule. */
export function motionAnyway(opts: { reducedMotion?: string } | null | undefined): boolean
