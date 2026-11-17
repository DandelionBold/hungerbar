// Types of desktop/hooks/core.js (scripts/build-desktop-core.mjs bundles src/desktop/index.ts). Hand-written: keep it in
// step with src/desktop/index.ts, sources.ts, view.ts, moments.ts and hud-view.ts. The terminal's own shapes the mod
// only passes along (the Config, the State, the limits file, the history and shown files, a GitOp) are left opaque.
export type Env = Record<string, string | undefined>;
export type Config = { [k: string]: unknown };
export type GitOp = { [k: string]: unknown };
export type LimitsFile = { v: 1; at: number; [k: string]: unknown };
export type ShownFile = { v: 2; at: number; [k: string]: unknown };
export type HistFile = { v: 1; [k: string]: unknown };
export type UsageFile = { v: 1; at: number; [k: string]: unknown };
export type GitEntry = { v: 1; [k: string]: unknown };
/** src/desktop/model.ts DesktopModel: every state the terminal HUD draws (see that file for its fields). */
export type DesktopModel = { v: 1; now: number; [k: string]: unknown };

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
  moments?: { hitAgoMs?: number; refillAgoMs?: number; eatAgoMs?: number; levelAgoMs?: number; heldAgoMs?: number; beeAgoMs?: number; commitAgoMs?: number }
  /** The action bar line, shown 3 s. */
  news?: { text: string; agoMs: number }
  /** One toast, top right, 5 s. icon: a kit item name. */
  toast?: { title: string; text: string; icon: string; agoMs: number }
  /** The game's F1: only the ground. */
  hidden?: boolean
  /** Prefix for every id in the SVG, so two HUDs can share a page. */
  idPrefix?: string
}


/** One limit as $.session.usage() gives it; resetsAt is an ISO time, epoch ms or epoch seconds. */
export interface RawRateLimit { kind: 'five_hour' | 'seven_day' | 'spend_limit' | string; percentUsed: number; resetsAt: string | number | null }

/** $.session.usage() (or the session.measure event), as plain JSON. */
export interface RawUsage {
  rateLimits: RawRateLimit[];
  context: { percent?: number | null; tokens?: number | null; window?: number | null } | null;
  cost: { usd?: number | null } | null;
  /** When the session started, epoch ms. */
  startedAt: number | null;
}

/** One agent as $.agent.list() showed it, with when the mod last saw it (epoch ms). */
export interface RawAgent { id: string; status: string; seenMs: number }

/** What the mod's turn events told it. Times are epoch ms. */
export interface RawTurn {
  /** A turn is running (turn.start without its turn.complete). */
  working: boolean;
  /** When the last turn completed (turn.complete / classic.Stop), null before the first. */
  lastTurnEnd: number | null;
  /** When the person's last prompt started a main turn (turn.start without an agentId), null before the first: the
   *  1.2.1 rule's askedAt. Never a step or a helper's turn. */
  askedAt: number | null;
  /** The last turn's cache hit %, 0-100 (from turn.complete's cache tokens), null while unknown. */
  hit: number | null;
  /** The cache's TTL ('5m' unless the 1-hour cache is on). */
  ttl?: '5m' | '1h';
  /** Compactions this session (classic.PostCompact). */
  compactions: number;
}

/** What git told the mod, as raw text, and when (epoch ms). Each text is null when it could not be read. */
export interface RawGit {
  /** When these were read. */
  at: number;
  /** The repo's root, its git dir and common dir (as `git rev-parse` gave them). */
  root: string;
  gitDir?: string;
  commonDir?: string;
  /** The HEAD file's text ($.fs.read of <gitDir>/HEAD). */
  head: string | null;
  /** `git status --porcelain=v2 --branch` (src/core/git.ts statusArgs). */
  status: string | null;
  /** `git diff HEAD --shortstat` (the terminal's refresher's diff): tracked files only. */
  shortstat: string | null;
  /** The index's mtime in ms, null when unknown (isFresh's index check). */
  indexMtimeMs?: number | null;
  /** logs/HEAD's text (the reflog the terminal's history step reads; $.fs.read, no spawn). */
  reflog: string | null;
  /** A rebase, merge, cherry-pick or bisect in progress, when the mod read the git dir's files; absent: none. */
  op?: GitOp | null;
}

/** Everything the mod gathers for one render: plain JSON, no functions. */
export interface RawInputs {
  /** $.session.usage(), null before the first reading. */
  usage: RawUsage | null;
  /** $.session.model(): the model id ('claude-opus-4-1', 'claude-sonnet-4-5[1m]'). */
  model: string | null;
  /** The effort: from the last turn (classic.Stop's effort.level), or the settings' value marked as a guess. */
  effort: { level: string; guess: boolean } | null;
  /** Prompts sent: on desktop the person's own, those sent while Claude works included (hooks/prompts.ts over
   *  $.session.turns(), which leaves them out). */
  turns: number | null;
  /** $.session.id(). */
  sessionId: string | null;
  /** $.session.cwd(). */
  cwd: string | null;
  /** Claude Code's version, when known. */
  version?: string | null;
  /** The environment the mod read with $.env.get (HUNGERBAR_*, CLAUDE_CODE_EFFORT_LEVEL...). */
  env?: Env;
  /** The terminal's files as text, null when missing or unreadable. */
  files: { limits: string | null; usage: string | null; config: string | null };
  agents: RawAgent[];
  turn: RawTurn;
  git: RawGit | null;
  /** When each window last came live from $.session.usage() (epoch ms; the mod's own, lost on a reload), for a stale
   *  reading's age. Absent: the terminal's limits.json `at` is used. */
  seen?: { h5: number | null; week: number | null } | null;
  /** The hooks' permission_mode last seen this session (classic hooks), null or absent while none was seen. */
  permissionMode?: string | null;
  /** Options > Readings > Stale after (minutes): a reading last seen longer ago than this is shown as stale too. */
  staleAfterMin?: number;
  /** Who runs Claude Code, as the mod read it: the names as found (cleaned by the core) and whether it runs elevated.
   *  Absent or null: not read (no name, no operator's mark). */
  who?: { user: string; host: string; elevated: boolean } | null;
  /** The terminal's PR cache entry for the repo's branch (<cache>/pr/<prFileName>), as text; null or absent: none. */
  prText?: string | null;
  /** Options' seed for the world (/hb seed); absent or empty: the session's id. */
  seed?: string | null;
}

/** The mod's own memory ($.store), version 1. Every field may be null; a memory that is not v1 is none. */
export interface MemoryV1 {
  v: 1;
  /** stepLimits' last `next`: both windows' newest values and the 1.2.1 evidence (fiveHourNoneAt, noFiveHourSince). */
  limits: LimitsFile | null;
  /** The reset's shown-file (stepShown's next): its until.pop keeps the 30 s pop across renders. */
  shown: ShownFile | null;
  /** The git terrain's history file (stepHistory's next). */
  hist: HistFile | null;
  /** The last good usage.json and hungerbar.json (parsed), for a torn or missing read. */
  usage: UsageFile | null;
  config: unknown;
  /** The last git entry built from git's own text. */
  git: GitEntry | null;
}

/** What the mod should do again: ask git (the entry is not fresh), and whether usage.json and the agents are old. */
export interface Due { git: boolean; usage: boolean; agents: boolean }

export type Moment = 'hit' | 'refill' | 'eat' | 'level';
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
export interface Facts {
  refilled: boolean; working: boolean; effortGuess: boolean; sessionId: string | null; startedAt: number | null;
  ageMin: { h5: number | null; week: number | null }; helpers: string[]; permissionMode: string | null;
  spend: { pct: number; resetsAt: number | null } | null;
  seenAgoMin?: { h5: number | null; week: number | null }; staleAfterMin?: number | null; lastTurnEnd?: number | null;
  seed?: string | null; pr?: { stale: boolean; ageMin: number | null };
}
export interface ViewInputs { tzOffsetMinutes: number; facts: Facts; autoPct?: number | null }
export interface Built { sources: unknown; payload: unknown; cfg: Config; cfgError: boolean; env: Env; memory: MemoryV1; notes: string[]; due: Due; facts: Facts }

export declare const DESKTOP_MODEL_VERSION: 1;
/** One render: what the mod read and its memory in (now: epoch seconds), the view, the extra states, the next memory out. */
export declare function desktopRender(raw: RawInputs, now: number, memory: unknown, tzOffsetMinutes: number, autoPct?: number | null, cfg?: Config | null):
  { view: HudView; extra: HudViewExtra; model: DesktopModel; memory: MemoryV1; notes: string[]; due: Due };
export declare function buildSources(raw: RawInputs, cfg: Config | null, now: number, memory: unknown): Built;
export declare function desktopModel(input: { payload: unknown; sources: unknown; env?: Env; cwd?: string; cfgError?: boolean; budget?: number | null }, cfg: Config, now: number): DesktopModel;
export declare function hudView(model: DesktopModel, x: ViewInputs): HudView;
export declare function hudViewExtra(model: DesktopModel): HudViewExtra;
export declare function momentsBetween(prev: HudView, next: HudView): Moment[];
export declare function sessionMark(id: string): HudView['mark'];
export declare function clockLabel(ms: number, tzOffsetMinutes: number): string;
export declare function dayLabel(ms: number, tzOffsetMinutes: number): string;
/** A weekly reset: "18:00" on the same local day as nowMs, else "SUN 18:00". */
export declare function weekLabel(ms: number, nowMs: number, tzOffsetMinutes: number): string;
/** The per-model weekly readings' age from usage.json's `at` (epoch s): stale past Stale after (15 min when null, never under 15). */
export declare function scopedAge(at: number | null, now: number, staleAfterMin: number | null): { stale?: true; ageMin?: number };
export declare const USAGE_OLD_SECS: number;
export interface UsageRefreshInput { usageText: string | null; configText: string | null; env: Env; now: number }
export interface UsageRefreshPlan { ageMin: number | null; old: boolean; allowed: boolean; why: string }
/** Whether usage.json is old and the terminal's rules (its opt-in, offline, its back-off) allow `hungerbar refresh usage`. */
export declare function usageRefreshPlan(x: UsageRefreshInput): UsageRefreshPlan;
export declare function usageRefreshWords(p: UsageRefreshPlan, refresh: string): string;
export declare function agoWords(min: number): string;
export declare function quarters(buckets: ReadonlyArray<readonly [number, number, number, number, 0 | 1]> | undefined, now: number): [number, number, number, number][];
export declare function memoryOf(v: unknown): MemoryV1;
export declare function emptyMemory(): MemoryV1;
export declare function parseText(text: string | null): unknown;
export declare function loadDesktopConfig(text: string | null, env: Env, last: unknown): { cfg: Config; error: string | null; raw: unknown; notes: string[] };
export declare function epochSecs(v: string | number | null | undefined): number | null;
export declare function displayName(id: string): string | null;
export declare function payloadOf(raw: RawInputs, now: number): unknown;
/** The terminal's PR cache file name for a repo root and its HEAD text (fnv1a of the root and branch, .json); null off a local branch. */
export declare function prFileName(root: string, headText: string | null): string | null;
export declare function refilledOf(payload: unknown, limits: { h5: { pct: number; left: number | null; dim: boolean } | null; h5None: boolean }, now: number): boolean;
export declare function parsePayload(raw: string | null): unknown;
export declare function memorySources(data: unknown, now: number): unknown;
export declare function once(sources: unknown): unknown;
export declare function defaults(): Config;
