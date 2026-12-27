// The hungerbar mod's own contract: the HudView it draws (identical to src/desktop/hud-view.ts:
// test/desktop-mod.test.ts holds them equal), its moments, what its
// turn events saw, and its atoms. Self-contained: a plugin's contract may import nothing.
/** States HudView cannot express (identical to desktop/hooks/core.d.ts's, which src/desktop/view.ts fills). */
export interface HudViewExtra {
  weekLow: boolean;
  fableLow: boolean;
  cacheCold: boolean;
  bubbles: { full: number; drain: number; spent: number; mm: number; ss: number } | null;
  xpFill: number;
  levelCapped: boolean;
  promptsCapped: boolean;
  bed: boolean;
  gitState: { ahead: number; behind: number; conflicts: number; op: string | null; detached: string | null } | null;
}

/** What the HUD draws. Stable between real events: fixed clock times only, no countdowns, so the picture is
 *  rebuilt only when something visible changed. Every `left` is a percentage LEFT (0-100). */
export type HudView = {
  /** The 5-hour session (hearts).
   *  unknown: no reading yet. stale: last known, shown washed out with `~`. refilled: the window reset; it is full
   *  and has no clock until the next prompt. ultra: the plan has no 5-hour limit (gold hearts). poison: the session
   *  is used up and extra credits are paying; the number is how many hearts (1-10) the credits still light. */
  five: { left: number; resetMs: number | null; resetLabel: string | null; refilled?: boolean; stale?: boolean; unknown?: boolean; ultra?: boolean; poison?: number
    /** v2: the terminal's day icon (mix.ts day): sun, late (evening), moon, out (used up). Absent while unknown. */
    day?: 'sun' | 'late' | 'moon' | 'out'
    /** v2: a stale reading's age in whole minutes, when known. */
    ageMin?: number }
  /** The week (food). null = no reading. resetLabel: the day and the hour, "SUN 18:00" ("18:00" alone on the same local day). */
  week: { left: number; resetMs: number | null; resetLabel: string | null; stale?: boolean; ageMin?: number } | null
  /** The weekly allowance of the Fable model; drawn only when model.fam is "Fable". */
  fable: { left: number; resetLabel: string
    /** v3: the reading is older than Stale after (15 min when unset, never under 15), from the future or has no time; ageMin: a stale
     *  reading's age in whole minutes, when its time is known (the figure comes from the terminal's usage.json). */
    stale?: boolean; ageMin?: number } | null
  /** Context window. pct = percent USED. tokens/window are short strings ("412k", "1.0M"). auto = the auto-compact point, percent. */
  ctx: { pct: number; tokens: string; window: string; auto: number } | null
  /** Compactions so far this session. */
  level: number
  /** The prompt cache: bubbles drain from endedAt over ttlS seconds, by CSS. hit = cache hit % of the last turn. */
  cache: { endedAt: number | null; ttlS: number; hit: number | null }
  /** A turn is running. */
  working: boolean
  model: { name: string; fam: string; tier: 'onyx' | 'diamond' | 'iron' | 'gold' | 'stone'; effort: string; numeral: string; effortGuess: boolean }
  prompts: number
  /** Whole dollars, 0 = hide. */
  cost: number
  extra: { dollars: number; paying: boolean; out?: boolean } | null
  /** A reset the person declared: held (waiting), suggest (a limit it refills is at 1-10%), call (used up). 'use' is
   *  v1's name for call; v2 writes suggest or call. */
  reset: 'held' | 'suggest' | 'call' | 'use' | null
  /** v2: the reset's mark: pop = the 30 s after it was used, last = its last day. */
  resetMark?: 'pop' | 'last'
  /** Running helper agents. */
  agents: number
  /** Long-session signs, as short phrases ("126 prompts", "running since 14:02"). */
  moths: string[]
  /** files = changed files; hist = 8 quarter-hours, oldest first: [lines touched, added, deleted, 1 if a commit]. */
  git: { files: number; hist: [number, number, number, number][]
    /** v2: the branch (a rebase's own), lines added and removed, and the working tree by the terminal's colour rule. */
    branch?: string; added?: number; removed?: number; tree?: 'clean' | 'changes' | 'untracked' | 'conflict'
    /** v3: added and removed are `git diff HEAD --shortstat` (tracked files only); untracked: how many new untracked
     *  files `git status` lists (a new folder counts as one), not counted in added and removed. */
    untracked?: number
    /** v4: the branch's pull request, from the terminal's PR cache (src/core/pr.ts: hud.pr on, a branch, gh's answer
     *  confirmed under an hour ago). state: a draft is 'open' with draft. checks: the checks' sum, absent with none.
     *  review: absent while none is given. stale: the answer is older than the terminal's own freshness (prFresh);
     *  age: a stale answer's age in words ("12 min ago"), absent while fresh. No counts, title, url or merge time: the
     *  cache holds none of them. */
    pr?: { n: number; state: 'open' | 'merged' | 'closed'; draft?: boolean; checks?: 'running' | 'passed' | 'failed'; review?: 'approved' | 'changes'; conflict?: boolean; stale?: boolean; age?: string } } | null
  /** The session's own colour, rolled once from its id. */
  mark: { name: string; color: string; tier: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'; oneIn: number }
  /** v2: the Fable weekly figure while another model is in use (the boss bar greyed). */
  fableOther?: { left: number; resetLabel: string; stale?: boolean; ageMin?: number }
  /** v2: the helpers at work (the 60 s window), each with its colour from sessionMark's hash of its id. */
  helpers?: { id: string; color: string }[]
  /** v2: the permission modes seen this session (absent: none seen yet, unknown). */
  modes?: ('plan' | 'auto')[]
  /** v2: hungerbar.json could not be read as a config (the defaults are drawn). */
  cfgError?: boolean
  /** v2: a demo state drawn over the live reading (its name). */
  demo?: string
  /** v2: a gateway spend limit reported as a percentage only ($.session.usage() spend_limit), as % left (the red boss bar). */
  spend?: { left: number; resetLabel: string | null }
  /** v2: when it comes back, while a limit is at zero and no credits pay. label: the local time, "21:40" today or
   *  "Sat 21 Nov, 09:00"; iso: the ban line's game-style date, "2026-11-21 at 09:00"; which: the window that is out
   *  (both: the week's time, the longer wait). */
  respawn?: { label: string; iso: string; which: 'session' | 'week' | 'both' }
  /** v4: the world behind the HUD (look/world.js). seed: Options' seed (/hb seed), else the session's id. folder: the
   *  folder Claude Code runs in, whole (the spawn point's sign). user: the name over Steve's head by the terminal's
   *  hud.user (user, or user@host; absent with hud.user off or no name found). op: Claude Code runs elevated and hud.op
   *  is not off (the terminal's check, Windows only; else absent). steve: his act, added by the band when it draws
   *  (agoMs: how long ago the act began), never stored. */
  world?: { seed?: string; folder?: string; user?: string; op?: boolean; steve?: { act: 'idle' | 'swing' | 'look' | 'hurt' | 'mine' | 'build' | 'read' | 'web'; agoMs?: number; ended?: boolean; did?: string; block?: string; cell?: [number, number] }; plot?: string[]; zone?: { cells: string[]; grass: Record<number, number>; lad?: [number, number][] } | null; walk?: { x0: number; x1: number; t0: number; W: number; path?: [number, number, number][]; acts?: unknown[]; edits?: { c: number; r: number; from: string; to: string; t: number; grass?: number }[]; stuck?: boolean }; strollFrom?: number | null; house?: { rows: string[]; built: number }; inv?: { items: Record<string, number>; ate?: number | null; tree?: number | null; farm?: number | null; crowned?: number[]; loading?: boolean; /** the trench's ladders */ planted?: number | null; boost?: number; table?: boolean; chest?: boolean; compost?: number | null; logs?: number; visits?: unknown[]; /** the farm */ fboost?: number[]; garden?: { g0?: { t: number; b: number }; g1?: string; s?: string } | null; cane?: number | null; bush?: number | null; picked?: number[]; /** his last meal, his campfire and what lies on it, his cake's slices gone, his pumpkin patch */ meal?: string | null; fire?: { at: [number, string][] } | null; cake?: number | null; patch?: { wild?: number; t?: number; b: number; h?: number } | null } | null }
}

/** A one-shot moment: a heart (half) lost, the session refilled, a drumstick (half) eaten, a compaction (level), the
 *  model changed (held). t0: epoch ms. The events types are hooks/events.ts's, kept equal by test/desktop-mod.test.ts. */
export type Fx = { kind: 'hit' | 'refill' | 'eat' | 'level' | 'held'; t0: number }
export type News = { text: string; t0: number }
export type Toast = { title: string; text: string; icon: string; t0: number }
export type HbEvents = { fx: Fx[]; news: News | null; toasts: Toast[]; said: Record<string, number> }

/** What the mod's turn events saw: the raw half of RawInputs.turn plus the effort the last turn used. Times epoch ms. */
export type Live = {
  working: boolean
  lastTurnEnd: number | null
  askedAt: number | null
  hit: number | null
  compactions: number
  effort: string | null
  /** The hooks' permission_mode last seen (classic hooks), null while none was seen this session. */
  mode: string | null
  /** Steve's act from the hooks (the world behind the HUD): a main-loop tool running (tool.call), a tool that failed
   *  (hurt), Claude asking or telling the person something (look: classic.PermissionRequest, classic.Notification);
   *  t0: when it began (epoch ms). null: none (he swings while a turn runs, else stands idle). */
  act: { kind: 'tool' | 'hurt' | 'look'; t0: number; job?: 'mine' | 'build' | 'read' | 'web' | 'use'; n?: number; until?: number; ended?: number; did?: 'break' | 'place' | 'refill' | 'deep' | 'none' | 'gather' | 'fill'; block?: string; greet?: boolean; cell?: [number, number] } | null
  /** In an earlier version: the little plot of ground in front of Steve (above the ground, its top block, the block under it). An
   *  old live atom may hold it; it is no longer read (his dig zone is kept in his inventory, hooks/inventory.ts). */
  plot?: ('air' | 'grass' | 'dirt' | 'planks')[]
  /** Steve's last walk (GUI px in a band W wide, from t0 at the game's walking speed; over his dug ground its route,
   *  look/ground.js: path [[ms from t0, x, y]...], acts, and the ground's changes it makes, edits, at epoch ms), and when
   *  his stroll around the band begins once a turn has ended (null while Claude works). */
  walk?: { x0: number; x1: number; t0: number; W: number; path?: [number, number, number][]; acts?: { t0: number; t1: number; kind: 'dig' | 'pillar' | 'place' | 'climb'; tool?: string; item?: string; cell?: [number, number]; dir: number }[]; edits?: { c: number; r: number; from: string; to: string; t: number; grass?: number; lad?: number }[]; stuck?: boolean }
  strollFrom?: number | null
  /** fast mode is on (the settings' fastMode), read at each refresh; the band shows Speed. */
  fast?: boolean
  /** the session's helpers by kind, each with when it started and ended (look/crew.js: subagents are allays, a
   *  workflow's runs bees from a hive, background jobs copper golems, watchers the parrot on his shoulder, teammates
   *  villagers); absent while none was seen. */
  crew?: { subs: (CrewItem & { slot?: number })[]; runs: (CrewItem & { task?: string; a: CrewItem[] })[]; jobs: (CrewItem & { lim?: number })[]; watches: (CrewItem & { lim?: number; pings: number[] })[]; mates: (CrewItem & { busy: boolean })[] }
}
/** One helper as the crew keeps it (look/crew.js): its id, when it started, when it ended (absent while it works). */
export type CrewItem = { id: string; t0: number; end?: number }

/** The person's options (hooks/options.ts's Options, kept equal by test/desktop-options.test.ts): every OPTION_PAGES row
 *  of look/screens.js, stored whole in $.store under 'options-v1' and mirrored in the options atom. */
export type Options = {
  // options (the main page)
  hidden: boolean
  // hud
  place: 'band' | 'corner' | 'both'
  band: 'compact' | 'full'
  size: 2 | 3 | 'auto'
  menuRow: boolean
  menus: 'window' | 'chat'
  menuStyle: 'game' | 'side'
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
  worldSeasons: boolean
  // motion
  motion: 'lively' | 'gentle' | 'still'
  /** Accessibility Settings > When Windows animations are off (Stay still / Move anyway). */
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
  /** The hotbar's 9 slots (hooks/look/items.js): each a reading ('r:<name>') or one of Steve's items (its id) or null,
   *  and a pin. null: the default layout. */
  hotbar: { k: string | null; pin: boolean }[] | null
}

/** What hooks/textures.ts holds: the pack from the person's own game (none, loaded, or one that could not be read),
 *  its label (the game version) and how many pictures it has. Kept equal by test/desktop-options.test.ts. */
export type TexState = { status: 'none' | 'loaded' | 'error'; label: string; count: number }

/** /hb demo: the look's demo state by name (look/states.js, look/demo.js) and when it started (epoch ms): its times
 *  are moved to that start, and a moment demo plays its one-shot once from it. */
export type HbDemo = {
  name: string; t0: number
  /** /hb demo new year 15:00: New Year comes in then (epoch ms), over the live reading and his own world. */
  at?: number
}

/** The Screens part's own state (hooks/screens/act.ts): which screen, page, tab and search each pane shows, the folder
 *  typed on the Textures page, and the last answer to a press. */
export type HbScreens = {
  /** What the Game Menu pane (hb-menu) shows. */
  menu: 'menu' | 'inventory' | 'statistics' | 'debug' | 'options'
  /** The Options page shown in the Game Menu pane, and in the Options pane (hb-options): one of the game's own
   *  (look/screens.js GAME_PAGES). World Options opens from the Game Menu only. */
  menuPage: 'options' | 'online' | 'skin' | 'video' | 'controls' | 'mouse' | 'language' | 'chat' | 'packs' | 'access' | 'worldOptions'
  page: 'options' | 'online' | 'skin' | 'video' | 'controls' | 'mouse' | 'language' | 'chat' | 'packs' | 'access' | 'worldOptions'
  tab: 'Commands' | 'Skills' | 'Tools' | 'Helpers'
  query: string
  statsTab: 'General' | 'Blocks' | 'Items' | 'Mobs'
  /** The Inventory screen: Steve's survival inventory ('steve', the first), the creative one (the app's commands,
   *  tools and helpers), or the Statistics tab (the HUD's readings); and the hotbar slot whose content is being
   *  chosen (0-8), or null. */
  invView: 'steve' | 'creative' | 'stats'
  invSlot: number | null
  importPath: string
  said: { pane: string; text: string } | null
}

/** The house designer pane (screens/house-pane.tsx): the design being drawn (five rows of seven letters, top
 *  first; null: this session's house as it is), the square picked ([row from the top 0-4, column 0-6]; null: none), the
 *  switch "only blocks he holds" (way A), and the answer to the last press (ok: false for a refusal). */
export type HbHouseEdit = { rows: string[] | null; at: [number, number] | null; held: boolean; said: { text: string; ok: boolean } | null }

/** Hover and click (sites/band.tsx): the zone of the band the pointer is on (a hudSvg zone id with a tooltip), or
 *  null, and when that was noted (epoch ms). The band shows it only when it was noted after the pointer layer last came
 *  into the band's tree, so a hover from before the band was hidden, given away or drawn without the layer is never
 *  shown again. */
export type HbPointer = { hover: string | null; at: number }

/** The lab's pointer tests 9, 10 and 10b (screens/lab.tsx): the slot each region of 10 and 10b points at, what the hook
 *  last got, the size of one cell in px (worked out from test 10's region over its picture of known size; null until it
 *  posted), and why the app refused a test's region (ui.fault: "phase: reason"), by test. */
export type HbLabPointer = {
  at10: string | null
  at10b: string | null
  last: string | null
  cell: { w: number; h: number } | null
  faults: { '9'?: string; '10'?: string; '10b'?: string }
}

/** What this session is called (hooks/overlay.ts, the menu's key): as Claude Code said it with a prompt, and as Claude's
 *  window did; empty where not known. */
export type HbMenuName = { told: string; seen: string }
/** The lab's tests 11 to 13 in the band (screens/lab-band.tsx): whether they hold the band, when he last pointed or
 *  clicked there (epoch ms: they end by themselves 15 minutes after), the square or button pointed at, every square
 *  pointed at and clicked in this run, the pointer region's size in cells, until when the band is 14 rows tall (test
 *  13; 0: not now), and how many things the tests did (a pane asked for, the tall band, an answer: each draws again). */
export type HbLabBand = {
  on: boolean
  at: number
  hover: string | null
  reached: string[]
  marked: string[]
  cols: number
  rows: number
  tallUntil: number
  acts: number
}

/** The counters behind Statistics (hooks/screens/counters.ts Counters, kept equal by test/desktop-screens.test.ts). */
export type HbStats = {
  v: 1
  since: number
  sessions: number
  prompts: number
  turns: number
  tokensIn: number
  tokensOut: number
  cacheRead: number
  compactions: number
  busyMs: number
  files: Record<string, { changed: number; written: number; read: number }>
  tools: Record<string, { used: number; failed: number }>
  helpers: Record<string, { runs: number; ms: number }>
  skills: Record<string, number>
  kinds: Record<string, string>
  /** In the stats atom only, never in the store: this session's own counts not yet added to the stored record (the flush
   *  adds them to the record as stored then, so sessions never write over each other's counts). */
  pending?: Omit<HbStats, 'pending' | 'sent'>
  /** In the stats atom only: this session's last write (`seq`, its mark in the stored record's `w`) and the counts it
   *  added, until the record is seen to hold it (hooks/screens/counters.ts flushCounters). */
  sent?: { seq: number; d: Omit<HbStats, 'pending' | 'sent'> }
}

/** the mod's own speed record for this session (hooks/speed.ts Speed and Start, kept equal by test/speed.test.tsx).
 *  Times are epoch ms. A slot is [the ten-minute slot's number (at / 600,000, floored), the slowest ms in it]. */
export type HbSpeedSlot = [number, number]
export type HbSlowHook = { at: number; kind: string; ms: number }
export type HbCaughtHook = { at: number; kind: string; how: 'timeout' | 'throw'; why?: string }
export type HbStart = {
  at: number
  /** start: the first of this session in this run of the app; reload: the mod's files changed since the last start;
   *  restart: the app started the mod's code again with no file changed (a worker it replaced), or files unknown. */
  why: 'start' | 'reload' | 'restart'
  /** The newest file time of the mod's code at this start, null when it could not be read. */
  newest: number | null
  /** For a restart: the slowest hook over 2 s the worker before measured in its last 10 minutes. */
  slow?: HbSlowHook
}
export type HbSpeed = {
  v: 1
  /** Every start of the mod's code in this session, the last 20. */
  starts: HbStart[]
  /** What the running worker measured, kept at most once a minute: the slowest of each hook kind per ten-minute slot
   *  (the last hour), how many it timed, the hooks over 2 s and the failures the app reported to a hook's .catch. */
  beat: { at: number; kinds: Record<string, HbSpeedSlot[]>; n: Record<string, number>; slow: HbSlowHook[]; caught: HbCaughtHook[] } | null
}

/** the last band and window world pictures, kept so the first drawing after a reload can show them while the
 *  look's code warms (hooks/sites/kept.ts). `at`: when drawn (epoch ms); the band's for its width in CSS px, the
 *  world's for the app's viewport in cells. */
export type HbKeptBand = { source: string; alt: string; w: number; h: number; width: number; at: number }
export type HbKeptWorld = { source: string; alt: string; columns: number; rows: number; at: number }
export type HbKept = { band: HbKeptBand | null; world: HbKeptWorld | null }

declare module 'claude-code' {
  interface PluginState {
    hungerbar: {
      /** the last pictures, for the first drawing after a reload (hooks/sites/kept.ts); held by the app for
       *  the session, so it outlives a reload. Bump the shape tag when HbKept changes. */
      kept: Shaped<HbKept>
      /** The view the band draws; null before the first reading. Bump the shape tag when HudView changes. */
      hud: Shaped<HudView | null>
      /** States HudView cannot carry, from the same render. */
      extra: Shaped<HudViewExtra | null>
      /** The look's one-shots: moments of the last 10 s, the action bar's line, the toasts (hooks/events.ts). */
      events: Shaped<HbEvents>
      live: Shaped<Live>
      /** The demo drawn in place of the live reading, null for the live reading (hooks/demo.ts). */
      demo: Shaped<HbDemo | null>
      /** New Year's title in front of the chat: the moment it last changed (hooks/sites/title.tsx). */
      title: number
      /** The corner widget is open and placed (sites/widget.tsx); with Place: Corner widget the band then gives way. */
      widget: boolean
      /** /hb off: the mod draws nothing. */
      off: boolean
      /** Every option the person set (hooks/options.ts). Bump the shape tag when Options changes. */
      options: Shaped<Options>
      /** The texture pack in use (hooks/textures.ts). */
      textures: Shaped<TexState>
      /** What the screens show (hooks/screens/act.ts). Bump the shape tag when HbScreens changes. */
      screens: Shaped<HbScreens>
      /** The Statistics counters (hooks/screens/act.ts), null until read from the store. Bump the shape tag when HbStats changes. */
      stats: Shaped<HbStats | null>
      /** The house designer pane (hooks/screens/house-pane.tsx). Bump the shape tag when HbHouseEdit changes. */
      houseEdit: Shaped<HbHouseEdit>
      /** Hover and click: the zone pointed at (sites/band.tsx). Bump the shape tag when HbPointer changes. */
      pointer: Shaped<HbPointer>
      /** The lab's pointer tests 9, 10 and 10b (screens/lab.tsx). Bump the shape tag when HbLabPointer changes. */
      labPointer: Shaped<HbLabPointer>
      /** The lab's tests 11 to 13 in the band (screens/lab-band.tsx). Bump the shape tag when HbLabBand changes. */
      labBand: Shaped<HbLabBand>
      /** What this session is called, for the menu's key (hooks/overlay.ts): as Claude Code said it, and as Claude's window
       *  did. Bump the shape tag when HbMenuName changes. */
      menuName: Shaped<HbMenuName | null>
      /** how long the mod's hooks took and when its code started again in this session (hooks/speed.ts); held by
       *  the app for the session, so it outlives a reload and a replaced worker. Bump the shape tag when HbSpeed changes. */
      speed: Shaped<HbSpeed>
    }
  }
}
