// The HudView contract: the look's only input. The mod's copy of these types is desktop/hooks/core.d.ts.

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

export type HudOptions = {
  /** The band's width in CSS px (the look clamps it to 570-2000). */
  width: number
  /** GUI scale (default 2). */
  scale?: 2 | 3
  mode: 'dark' | 'light'
  /** Behind the HUD (default world). */
  ground?: 'world' | 'dirt' | 'plain'
  /** compact (the default): 52 GUI px tall; full: the 96 / 76 / 90 sizes. */
  band?: 'compact' | 'full'
  /** The figures beside the meters without hovering (default on). */
  figures?: boolean
  motion: 'lively' | 'gentle' | 'still'
  /** Epoch ms at render time. */
  now: number
  /** One-shot effects, as milliseconds since each happened (absent = not playing). held: the model changed. */
  moments?: { hitAgoMs?: number; refillAgoMs?: number; eatAgoMs?: number; levelAgoMs?: number; heldAgoMs?: number }
  /** The action bar line, shown 3 s. */
  news?: { text: string; agoMs: number }
  /** One toast, top right, 5 s. icon: a kit item name. */
  toast?: { title: string; text: string; icon: string; agoMs: number }
  /** The game's F1: only the ground. */
  hidden?: boolean
  /** Prefix for every id in the SVG, so two HUDs can share a page. */
  idPrefix?: string
}

