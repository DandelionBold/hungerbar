// The desktop mod's model (milestone M1 of the desktop plan): every state the terminal HUD can draw, as one plain JSON
// object, computed by the terminal's own functions. The mod runs in Claude Desktop's hooks environment, which has no
// Node (no node:*, no process, no Buffer, no timers, no dynamic import()), so this module and everything it imports is
// pure: src/core (the State, the limits' rules, the config, the totems, the shown-file's step, the parsers) and the
// HUD's own pure modules (src/hud: the engine, its reading of its input, every layer's marks, the spans). The terminal
// and the desktop therefore answer every rule the same way: Ultra's golden apple, poison while the credits pay, the
// stale ~ of a last-known limit, the 1.2.1 rule for a 5-hour window Claude Code dropped at its reset, unknown readings,
// the totem (waiting, the suggestion, the call, the pop, the last day), the emerald's count and sides, the pickaxe's
// tiers and the effort's numeral, the phantoms (1 sign small, 2 or more big), the bees or allays (60 s alive, then +N),
// the bed, the Fable options, the git state's marks and the pull request's badge.
// test/desktop.test.ts guards the imports (no Node reaches this module), holds the model to what the terminal draws
// for every golden fixture case (renderPayload's State and renderHudLook's marks, lines and frame), and bundles it for
// esbuild's neutral platform.
import type { Config, HudFable, Look } from '../core/config.ts';
import type { Env } from '../core/env.ts';
import type { Limits, LimitView } from '../core/limits.ts';
import type { Payload } from '../core/payload.ts';
import type { PrInfo } from '../core/pr.ts';
import { stepShown, type ShownNow } from '../core/shown.ts';
import { collect, type Counts, type GitView, type Sources, type State } from '../core/state.ts';
import type { Held, TotemGrant } from '../core/totems.ts';
import type { TxSummary } from '../core/transcript.ts';
import type { UsageFile } from '../core/usage.ts';
import type { HudState } from '../hud/adapter.ts';
import { flock as agentFlock, type AgentMarks, type AgentsSeen } from '../hud/agents.ts';
import { drawHud } from '../hud/draw.ts';
import { bossFill, scInUse } from '../hud/fable.ts';
import { offhandSide } from '../hud/frame.ts';
import { filesColour, nameColour, type GitMarks } from '../hud/gitstate.ts';
import { readHist, type GitSit, type Hist, type ScopedSit, type Sit } from '../hud/input.ts';
import { changed, ctxLabel, day, gitPile, glint, icons10, level, modelSpan, paying, pctColour, roman, t5, terrain, twk, type TerrainWells } from '../hud/mix.ts';
import type { OffhandMarks } from '../hud/offhand.ts';
import { flock as phantomFlock, type Session } from '../hud/phantoms.ts';
import { lastMessage, sessionSecs, working, type PlayerMarks } from '../hud/player.ts';
import { prBadge } from '../hud/prci.ts';
import { family } from '../hud/py.ts';
import type { Span } from '../hud/spans.ts';
import { tierOf, type Tier, type TierMarks } from '../hud/tiers.ts';
import { windows, type TotemMarks } from '../hud/totem.ts';
import type { VitalMarks } from '../hud/vitals.ts';

export { parsePayload } from '../core/payload.ts';

/** The model's version: a field that changes meaning bumps it. */
export const DESKTOP_MODEL_VERSION = 1;

/** What desktopModel reads: the payload and the sources, as the terminal's render reads them. */
export interface DesktopInput {
  /** The status line's stdin JSON (src/core/payload.ts Payload), parsed (parsePayload: null is the terminal's "no data"). */
  payload: Payload;
  /**
   * The non-stdin data, read synchronously (src/core/state.ts Sources): the terminal's disk sources, the demo's
   * (src/demo.ts demoSources), memorySources below, or the mod's own. They are asked exactly what the terminal asks.
   */
  sources: Sources;
  /** The environment the State reads (CLAUDE_CODE_EFFORT_LEVEL, the effort's last fallback); default none. */
  env?: Env;
  /** The folder shown when the payload names none (the terminal's process.cwd()); default ''. */
  cwd?: string;
  /** hungerbar.json was invalid (the terminal then draws classic with its cfg! tag); default false. */
  cfgError?: boolean;
  /**
   * The status line's width budget for hud.align center (the terminal's: COLUMNS or HUNGERBAR_WIDTH less 4 and
   * widthReserve); default null, unknown, which never centres.
   */
  budget?: number | null;
}

/** The held item on line 1 and the pickaxe in hotbar slot 1: the model and its effort. */
export interface ItemModel {
  /** The model's name as the engine reads it (fromState: never empty, 'Claude' at least). */
  model: string;
  /** Its family ('Opus', 'Fable', 'Sonnet', 'Haiku', else the first word; py.ts family), null when it has none. */
  family: string | null;
  /** The name's rarity colour (mix.ts modelSpan: Opus and Fable pink, Sonnet aqua, Haiku yellow, else white). */
  rarity: string;
  /** The effort level as the engine reads it ('' when none: Haiku, or none given). */
  effort: string;
  /** The enchantment's numeral after 'Efficiency' (mix.ts roman: I-V, an unknown level cut to 6, '' for none). */
  numeral: string;
  /** The pickaxe's numeral, 1-5 (mix.ts level: Ⅰ-Ⅴ), 0 for no effort or one the engine does not know. */
  level: number;
  /** The slot's glint behind the pickaxe (mix.ts glint: darker purple for a higher effort). */
  glint: string;
  /** The model's tool tier and its ink (tiers.ts tierOf: Fable netherite, Opus diamond, Sonnet iron, Haiku gold, stone). */
  tier: { tier: Tier; ink: string };
  /** The tiers are drawn (hud.pickaxe tiers); false: 1.0's plain inks with the numeral in the enchant pink. */
  tiered: boolean;
}

/** The prompt cache's bubbles on line 1, as the engine reads them (fromState's cache); null: caching is off. */
export interface CacheModel {
  /** The hit %, null when unknown (left out of the readout). */
  hit: number | null;
  /** Warm: the bubbles drain over the TTL; cold (Claude Code said so): ten spent bubbles and a red 'cold'. */
  warm: boolean;
  cold: boolean;
  /** Seconds left of the TTL (whole, within it), and the TTL in seconds (300 or 3600). */
  left: number;
  ttl: number;
}

/** The 5-hour window: the hearts line's gutter (the day, the clock, the %) and its ten hearts. */
export interface SessionModel {
  /** % left (fromState's s5_left), null while unknown: the engine's grey ? and ten dark hearts. */
  left: number | null;
  /** The hearts the engine lights, 0-10 (mix.ts icons10 of `left`; 0 while unknown). */
  hearts: number;
  /** Minutes to the reset (fromState's s5_reset; the whole window when no reset is known) and the clock as drawn (mix.ts t5). */
  resetMins: number;
  clock: string;
  /** The day's icon (mix.ts day: a red ☠ used up, the sun ☼ yellow then orange as the window ages, the grey moon ☾). */
  day: Span;
  /** The window as the State keeps it (pct used, seconds left, dim: last known), null when unknown or none. */
  view: LimitView | null;
  /** The account has no 5-hour window (State.h5None, 1.2.1's rule: the usage API's null, the trusted flag, or a reply asked for after the reset). */
  noWindow: boolean;
  /** The golden apple (vitals: hud.ultra on and no 5-hour window): a gold ∞ in the gutter and ten gold hearts. */
  ultra: boolean;
  /** Poison (vitals: hud.poison on, the window used up, credits left): the green hearts lit (1-10) and the day without the skull. */
  poison: { lit: number; day: Span } | null;
  /** The window is last known (State.h5.dim): a grey ~ before the % and the lit hearts at 60%. */
  stale: boolean;
}

/** The week: the drumsticks on the hearts line, its % and its clock. */
export interface WeekModel {
  /** % left (fromState's wk_left), null while unknown: no food is drawn. */
  left: number | null;
  /** The drumsticks the engine draws, 0-10 (mix.ts icons10 of `left`; 0 while unknown). */
  food: number;
  /** Minutes to the reset (fromState's wk_reset; the whole week when none is known) and the clock as drawn (mix.ts twk). */
  resetMins: number;
  clock: string;
  view: LimitView | null;
  /** The week is last known (State.week.dim): a grey ~ at col 62 and the drumsticks and % at 60%. */
  stale: boolean;
}

/** The context window: the XP bar on line 3 and its label. */
export interface ContextModel {
  /** % used (fromState's ctx_pct), the tokens in whole thousands and the window's size. */
  pct: number;
  tokens: number;
  window: number;
  /** The % and the tokens' colour (mix.ts pctColour: green under 50, yellow under 80, red). */
  colour: string;
  /** The gutter's label as drawn (mix.ts ctxLabel: '81k' then '/1.0M'). */
  label: Span[];
  /** Compactions: the box on the hearts line (fromState's compactions). */
  compactions: number;
}

/** The hotbar line: the version, the offhand, the slots. The layers' own parts are in `marks`. */
export interface HotbarModel {
  /** Claude Code's version as the engine reads it ('' when none: drawn 'v?'). */
  version: string;
  /** A window is used up (mix.ts paying): the engine lights the offhand's sides green. */
  paying: boolean;
  /** The frame's offhand side colour (frame.ts offhandSide of the drawn hotbar line), null when no offhand is drawn. */
  side: string | null;
  /** The book in slot 2: the prompts sent (its count), and the gold in slot 3: the session's cost in dollars. */
  turns: number;
  cost: number;
  /** The bed lies in slot 4 (the player's layers' away rule). */
  bed: boolean;
  /** The git terrain in slots 7-8 (mix.ts terrain over the history: four cells each), {} when nothing changed in two hours. */
  terrain: TerrainWells;
  /** The pile in slot 9 (mix.ts gitPile: grass for lines added, cobblestone for removed), null with no change. */
  pile: Span[] | null;
}

/** The scoped weekly limits (Fable's) and how the Fable option draws them. */
export interface ScopedModel {
  /** hud.fable: off, tail, tooltip, boss or beacon. */
  fable: HudFable;
  /** The entries as the engine reads them (fromState's scoped: name, family, % left, minutes to the reset). */
  entries: ScopedSit[];
  /** The entry of the model in use (fable.ts scInUse), null when none. */
  inUse: ScopedSit | null;
  /** The boss bar's lit cells of 46 for the entry in use (fable.ts bossFill), null with none in use. */
  boss: number | null;
}

/** The git readout after the hotbar, with the git state's colours and marks; null outside a repo. */
export interface GitModel {
  /** The repo as the engine reads it: the branch (tidied, its end kept), the lines added and removed. */
  sit: GitSit;
  marks: GitMarks;
  /** ⎇'s colour by the working tree (gitstate.ts filesColour) and the branch's by the commits (nameColour). */
  filesColour: string;
  nameColour: string;
}

/** The player's layers: who, the bed's rule, the phantoms. */
export interface PlayerModel {
  marks: PlayerMarks;
  /** When the last message was written (player.ts lastMessage), and whether a tool call still runs (working); null/false with hud.bed off. */
  lastMessage: number | null;
  working: boolean;
  /** What the phantoms' signs are read from (the counts, the context % and the session's age, player.ts sessionSecs). */
  session: Session;
  /** The phantoms for the signs that hold, each [first column, cells] (phantoms.ts flock: 1 small far one, 2-4 big). */
  flock: Array<[number, Span[]]>;
}

/** The agents at work in line 1's sky. */
export interface AgentsModel {
  marks: AgentMarks;
  /** The newest agent files' mtimes the transcript worker last saw (seconds): each is alive while within 60 s of now. */
  mtimes: number[];
  /** The flock as drawn, each [first column, cells] (agents.ts flock: the hive, up to four, then a bold +N). */
  flock: Array<[number, Span[]]>;
}

/** The totem: the limit resets you declared. */
export interface TotemModel {
  marks: TotemMarks;
  /** The resets held at now (core/totems.ts held: the grants, their count, what they refill, the soonest end, the last day). */
  held: Held;
  /** The windows' % left the totem watches (totem.ts windows: the 5-hour, the week, Fable's while in use). */
  windows: { h5: number | null; week: number | null; fable: number | null };
  /** What the shown-file's step was handed (null: not asked: no reset held, or hud.totem off) and the second the pop ends (0: none). */
  shown: ShownNow | null;
  pop: number;
}

/** What each layer after the engine was handed (the terminal's RenderResult.hud). */
export interface Marks {
  git: GitMarks; pr: PrInfo | null; player: PlayerMarks; vitals: VitalMarks; offhand: OffhandMarks; totem: TotemMarks; agents: AgentMarks; tiers: TierMarks;
}

/** Every state the terminal HUD can draw, for one render. */
export interface DesktopModel {
  v: typeof DESKTOP_MODEL_VERSION;
  /** The render's clock, epoch seconds. */
  now: number;
  /** cfg.look: the look the terminal draws when its gate passes; the desktop draws the HUD either way. */
  look: Look;
  cfgError: boolean;
  /** The HUD's options this model was drawn with (cfg.hud). */
  options: Config['hud'];
  /** The State both terminal looks draw from (src/core/state.ts collect): the limits with their dim flags, h5None, extra.at, scopedAt, the totems. */
  state: State;
  /** The engine's input (adapter.ts adapt, with the history step's hist), and the engine's reading of it (input.ts fromState). */
  input: HudState;
  sit: Sit;
  item: ItemModel;
  cache: CacheModel | null;
  session: SessionModel;
  week: WeekModel;
  context: ContextModel;
  hotbar: HotbarModel;
  scoped: ScopedModel;
  git: GitModel | null;
  /** The branch's pull request and its badge as drawn (prci.ts prBadge), null without one. */
  pr: { pr: PrInfo; badge: Span[] } | null;
  player: PlayerModel;
  agents: AgentsModel;
  totem: TotemModel;
  marks: Marks;
  /** The engine's lines, and the terminal's finished HUD (every layer and the frame; 5 lines, 6 with the boss bar) before the centring. */
  lines: Span[][];
  framed: Span[][];
  /** The centring's offset (hud.align center with a known budget), in cells; 0 otherwise. */
  offset: number;
}

/**
 * The sources with their argument-free answers read once per model (the transcript, the agents, the usage file, the
 * limits, the counts, the resets): drawHud asks them, then the model reads the transcript and the agents again for its
 * own fields, and a source that does work (a disk or a mod source) must not do it twice. git, history and shown keep
 * their per-call answers: collect changes git's answer, and history and shown are steps.
 */
export function once(src: Sources): Sources {
  const memo = <T>(f: () => T): (() => T) => {
    let done = false, v: T;
    return () => (done ? v! : ((done = true), (v = f())));
  };
  return {
    ...src,
    limits: memo(() => src.limits()), usage: memo(() => src.usage()), transcript: memo(() => src.transcript()), counts: memo(() => src.counts()),
    ...(src.totems ? { totems: memo(() => src.totems!()) } : {}),
    ...(src.agents ? { agents: memo(() => src.agents!()) } : {}),
  };
}

/**
 * The model for one render: the State (collect, as the terminal's renderPayload builds it), then the HUD path
 * (hud/draw.ts drawHud, as the terminal's renderHudLook draws it), then each element's states from the engine's own
 * functions. The sources are asked what the terminal asks, in its order, and nothing more.
 */
export function desktopModel(input: DesktopInput, cfg: Config, now: number): DesktopModel {
  const p = input.payload, src = once(input.sources);
  const st = collect(p, now, cfg, input.env ?? {}, src, input.cfgError ?? false, () => input.cwd ?? '');
  const d = drawHud(st, p, src, cfg, input.budget ?? null);
  const sit = d.sit, h = cfg.hud;
  const tx: TxSummary | null = h.bed === 'on' ? src.transcript() : null;
  const seen: AgentsSeen | null = h.agents !== 'off' && src.agents ? src.agents() : null;
  const inUse = scInUse(sit, sit.scoped);
  const hot = d.framed[d.framed.length - 2];
  return {
    v: DESKTOP_MODEL_VERSION,
    now,
    look: cfg.look,
    cfgError: st.cfgError,
    options: { ...h },
    state: st,
    input: d.input,
    sit,
    item: {
      model: sit.model, family: family(sit.model) ?? null, rarity: modelSpan(sit).fg!, effort: sit.effort, numeral: roman(sit.effort), level: level(sit.effort),
      glint: glint(sit.effort), tier: tierOf(sit.model), tiered: d.tiers !== null,
    },
    cache: sit.cache ? { hit: sit.cache.hit, warm: sit.cache.warm, cold: sit.cache.cold, left: sit.cache.ttl_left, ttl: sit.cache.ttl } : null,
    session: {
      left: sit.s5_left, hearts: sit.s5_left === null ? 0 : icons10(sit.s5_left), resetMins: sit.s5_reset, clock: t5(sit.s5_reset), day: day(sit),
      view: st.h5, noWindow: st.h5None, ultra: d.vitals.ultra, poison: d.vitals.poison, stale: d.vitals.stale5,
    },
    week: {
      left: sit.wk_left, food: sit.wk_left === null ? 0 : icons10(sit.wk_left), resetMins: sit.wk_reset, clock: twk(sit.wk_reset), view: st.week,
      stale: d.vitals.staleWk,
    },
    context: { pct: sit.ctx_pct, tokens: sit.ctx_tokens, window: sit.ctx_window, colour: pctColour(sit.ctx_pct), label: ctxLabel(sit), compactions: sit.compactions },
    hotbar: {
      version: sit.ver, paying: paying(sit), side: hot ? offhandSide(hot) : null, turns: sit.turns, cost: sit.cost, bed: d.player.bed,
      terrain: terrain(sit, readHist(d.input.hist)), pile: changed(sit.git) ? gitPile(sit.git!) : null,
    },
    scoped: { fable: h.fable, entries: sit.scoped, inUse, boss: inUse ? bossFill(inUse.left) : null },
    git: sit.git ? { sit: sit.git, marks: d.git, filesColour: filesColour(d.git), nameColour: nameColour(d.git) } : null,
    pr: d.pr ? { pr: d.pr, badge: prBadge(d.pr) } : null,
    player: {
      marks: d.player, lastMessage: tx ? lastMessage(p, tx) : null, working: working(tx),
      session: { turns: d.input.turns, compactions: d.input.compactions, ctxPct: d.input.ctxPct, secs: sessionSecs(p, now, d.input.hist) },
      flock: phantomFlock(d.player.phantoms),
    },
    agents: { marks: d.agents, mtimes: seen ? [...seen.mtimes] : [], flock: d.agents.look ? agentFlock(d.agents.look, d.agents.live) : [] },
    totem: { marks: d.totem, held: d.held, windows: windows(sit), shown: d.shown, pop: d.pop },
    marks: { git: d.git, pr: d.pr, player: d.player, vitals: d.vitals, offhand: d.offhand, totem: d.totem, agents: d.agents, tiers: d.tiers },
    lines: d.lines,
    framed: d.framed,
    offset: d.offset,
  };
}

/** Plain data for memorySources: what each source answers. Every field is optional. */
export interface SourcesData {
  /** Sources.git: the payload's folder's repo (a copy is handed each call, as collect sets its branch); absent: not a repo. */
  git?: GitView;
  /** Sources.limits: both windows as drawn (src/core/limits.ts stepLimits' `limits`); absent: none known. */
  limits?: Limits;
  /** Sources.usage: usage.json (null: the usage API is off); absent: null. */
  usage?: UsageFile | null;
  /** Sources.transcript: the transcript's summary (src/core/transcript.ts summarize); absent: none. */
  transcript?: TxSummary | null;
  /** Sources.counts; absent: the transcript's turns and compactions, or zeros, as the terminal's. */
  counts?: Counts;
  /** Sources.history's answer (src/core/history.ts stepHistory's `hist`), handed only inside a repo with a branch; absent: none. */
  hist?: Hist | null;
  /** Sources.pr: the branch's pull request; absent: none. */
  pr?: PrInfo | null;
  /** Sources.who: the names and the elevation; absent: none (no name, no operator's mark). */
  who?: { user: string; host: string; elevated: boolean };
  /** Sources.totems: the limit resets held; absent: the config's `totems`. */
  totems?: TotemGrant[];
  /** The saved shown-file, anything (Sources.shown steps it with src/core/shown.ts stepShown, as the disk source does); absent: none. */
  shown?: unknown;
  /** Sources.agents: Ultracode's signal and the agent files' mtimes; absent: none. */
  agents?: AgentsSeen | null;
}

/**
 * In-memory sources over plain data (the mod's, or a snapshot of the terminal's): each answers what `data` holds, as
 * demoSources does; `now` is the render's, for the shown-file's step. Nothing is written: the shown-file's next state
 * is stepShown's, which the caller keeps if it wants the pop to last.
 */
export function memorySources(data: SourcesData, now: number): Sources {
  const who = data.who;
  return {
    git: () => (data.git ? { ...data.git } : { isRepo: false, branch: null, added: null, removed: null }),
    limits: () => data.limits ?? { h5: null, week: null, h5None: false },
    usage: () => data.usage ?? null,
    transcript: () => data.transcript ?? null,
    counts: () => data.counts ?? { turns: data.transcript?.turns ?? 0, compactions: data.transcript?.compactions ?? 0 },
    history: (_repo, branch) => (branch !== null ? data.hist ?? null : null),
    pr: () => data.pr ?? null,
    ...(who ? { who: { user: () => who.user, host: () => who.host, elevated: () => who.elevated } } : {}),
    ...(data.totems ? { totems: () => data.totems! } : {}),
    shown: (cur) => stepShown(data.shown ?? null, now, cur).next.until.pop,
    agents: () => data.agents ?? null,
  };
}
