// The desktop model as the new look's HudView (src/desktop/hud-view.ts),
// every field read from the terminal's own answers. Pure: the local clock comes in as a UTC offset
// (tzOffsetMinutes), never from Date's local getters, so the same model gives the same view anywhere.
//
// | HudView field        | from (the terminal's answer)                                                                   |
// |----------------------|-----------------------------------------------------------------------------------------------|
// | five.left            | sit.s5_left (input.ts fromState: % left of State.h5, stepLimits'), 0 while unknown            |
// | five.resetMs         | now + State.h5.left (seconds to the reset; null: unknown, passed, or refilled)                 |
// | five.resetLabel      | resetMs as the local clock "21:40" (tzOffsetMinutes)                                           |
// | five.refilled        | sources.ts refilledOf: a live window past its reset, or stepLimits' refill of a dropped one    |
// | five.stale           | vitals.ts stale5 (State.h5.dim: last known, the terminal's grey ~)                            |
// | five.unknown         | sit.s5_left null and not Ultra (the engine's grey ? and dark hearts)                           |
// | five.ultra           | vitals.ts ultra (hud.ultra on and State.h5None, 1.2.1's rule)                                  |
// | five.poison          | vitals.ts poison.lit (hud.poison on, the window used up, credits left: poisonHearts)          |
// | week                 | sit.wk_left, State.week.left, vitals.ts staleWk; null while sit.wk_left is null (no food)     |
// | week.resetLabel      | the reset's local day and hour "SAT 18:00" (weekLabel; "18:00" alone on the same local day)   |
// | fable                | fable.ts scInUse's entry while it is Fable's and hud.fable is not off; its reset as weekLabel; |
// |                      | stale/ageMin by scopedAge over State.scopedAt (usage.json's `at`); fableOther the same         |
// | ctx                  | sit.ctx_pct, mix.ts ctxTokens(sit.ctx_tokens) and ctxWindow(sit.ctx_window); auto: the mod's  |
// | level                | sit.compactions (the box on the hearts line)                                                   |
// | cache                | sit.cache: warm drains from now - (ttl - ttl_left); cold or unknown is spent (the engine's ten |
// |                      | spent bubbles); no cache: endedAt null. hit: sit.cache.hit                                     |
// | working              | player.ts working(tx) over the mod's turn facts (buildSources' facts.working)                  |
// | model                | sit.model, py.ts family, tiers.ts tierOf (netherite is "onyx"), sit.effort, mix.ts roman;     |
// |                      | effortGuess: the effort came from the settings (the terminal's env fallback)                  |
// | prompts              | sit.turns                                                                                      |
// | cost                 | mix.ts goldCount(sit.cost) when above $0, else 0                                               |
// | extra                | sit.extra_left (whole dollars) and mix.ts paying(sit); null without credits                    |
// | reset                | totem.ts totemMarks: slot5 is "held", the offhand (1-10% left) or the call (used up) is "use" |
// | agents               | agents.ts agentMarks' live count (the 60 s window); 0 with hud.agents off                      |
// | moths                | phantoms.ts signList of the session, as phrases, while hud.phantoms draws them                |
// | git                  | GitMarks' files (changed + untracked + conflicts) and the history's 8 quarters, oldest first; |
// |                      | added/removed are tracked files only; untracked: GitMarks' new untracked files                |
// | mark                 | moments.ts sessionMark(session id)                                                             |
// | respawn              | respawnOf: five.left 0 (known) and/or week.left 0, no credits paying; the reset's local time   |
// | git.pr               | the model's pr (sources.pr: the terminal's PR cache, prShown while hud.pr is on); stale and age |
// |                      | by prFresh (facts.pr). A draft is 'open' with draft                                            |
// | world                | seed: Options' or the session id (facts.seed); folder: sit.cwd; user and op: the player's who  |
// |                      | marks (hud.user, hud.op over the mod's who reading). steve: the band's, at drawing time         |
import type { HudView } from './hud-view.ts';
import type { DesktopModel } from './model.ts';
import { helperColor, sessionMark } from './moments.ts';
import type { Bucket } from '../hud/input.ts';
import { QUARTER, QUARTERS } from '../hud/input.ts';
import { bubbles, capCount, ctxTokens, ctxWindow, goldCount, weekLow, xpFill } from '../hud/rules.ts';
import { signList } from '../hud/phantoms.ts';
import { day } from '../hud/mix.ts';
import { filesColour } from '../hud/gitstate.ts';
import type { Span } from '../hud/spans.ts';
import type { TotemAt } from '../hud/totem.ts';
import type { PrInfo } from '../core/pr.ts';
import { agoWords } from './usage-refresh.ts';
import type { Built } from './sources.ts';

/** What hudView needs beside the model: the local time's offset, the facts buildSources read, the auto-compact point. */
export interface ViewInputs {
  /** Minutes east of UTC (Cairo in summer: 180; the mod reads -new Date().getTimezoneOffset() itself). */
  tzOffsetMinutes: number;
  facts: Built['facts'];
  /** The auto-compact point, % of the window (the mod's $.session.usage breakdown), null while unknown (0 in the view). */
  autoPct?: number | null;
}

/** Terminal states the HudView cannot say; the look may draw them, and moments read none of them. */
export interface HudViewExtra {
  /** The week's % is red (10% left or less), and Fable's. */
  weekLow: boolean;
  fableLow: boolean;
  /** Claude Code said the cache is cold (else an unknown cache: spent, but not "cold"). */
  cacheCold: boolean;
  /** The bubbles at this render (the terminal's countdown: they change every second, so they are not in HudView). */
  bubbles: { full: number; drain: number; spent: number; mm: number; ss: number } | null;
  /** The XP bar's lit cells of 46. */
  xpFill: number;
  /** The compaction box and the book show a yellow 99 at 100 or more. */
  levelCapped: boolean;
  promptsCapped: boolean;
  /** The bed in slot 4: 5 minutes without a message, not while a tool runs. */
  bed: boolean;
  /** The git state's marks: ahead, behind, conflicts, what is in progress, a detached HEAD. */
  gitState: { ahead: number; behind: number; conflicts: number; op: string | null; detached: string | null } | null;
}

const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const two = (n: number): string => String(n).padStart(2, '0');
/** "21:40": epoch ms as the local clock at `tz` minutes east of UTC. */
export const clockLabel = (ms: number, tz: number): string => { const d = new Date(ms + tz * 60_000); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
/** "SAT": epoch ms as the local day at `tz`. */
export const dayLabel = (ms: number, tz: number): string => DAYS[new Date(ms + tz * 60_000).getUTCDay()]!;

/** A weekly reset: "18:00" on the same local day as now, else the day and the hour, "SUN 18:00". */
export const weekLabel = (ms: number, nowMs: number, tz: number): string =>
  (localDate(ms, tz) === localDate(nowMs, tz) ? clockLabel(ms, tz) : `${dayLabel(ms, tz)} ${clockLabel(ms, tz)}`);

/** The scoped (per-model) weekly readings' age, from usage.json's `at` (epoch s): stale past Stale after (minutes, 15
 *  when unset, and never under 15: the mod asks for a new reading only at 10 minutes, so a shorter one would grey a
 *  reading as new as it can be), from the future, or with no time; a stale one's ageMin in whole minutes when its time
 *  is known and not ahead. A fresh reading carries no age, so the view does not change every minute (as five's and week's). */
export const SCOPED_STALE_MIN = 15;
export function scopedAge(at: number | null, now: number, staleAfterMin: number | null): { stale?: true; ageMin?: number } {
  if (at === null || !Number.isFinite(at) || at > now) return { stale: true };
  const ageMin = Math.floor((now - at) / 60);
  return ageMin >= Math.max(staleAfterMin ?? SCOPED_STALE_MIN, SCOPED_STALE_MIN) ? { stale: true, ageMin } : {};
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const localDate = (ms: number, tz: number): string => new Date(ms + tz * 60_000).toISOString().slice(0, 10);
/** When it comes back: "21:40" on the same local day as now, else "Sat 21 Nov, 09:00". */
export function whenLabel(ms: number, nowMs: number, tz: number): string {
  if (localDate(ms, tz) === localDate(nowMs, tz)) return clockLabel(ms, tz);
  const d = new Date(ms + tz * 60_000);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${clockLabel(ms, tz)}`;
}
/** The game's own date form for the ban line: "2026-11-21 at 09:00". */
export const isoLabel = (ms: number, tz: number): string => `${localDate(ms, tz)} at ${clockLabel(ms, tz)}`;

/**
 * The respawn line (RULINGS "Respawn says when" and the ban): present while a limit is at zero and no credits pay.
 * session: the 5-hour window is used up (a known reading: not unknown, Ultra or refilled); week: the week is; both:
 * the two, and the week's time is given (the longer wait). Absent when the time it comes back is not known.
 */
export function respawnOf(v: HudView, nowMs: number, tz: number): HudView['respawn'] | null {
  const f = v.five, w = v.week;
  // credits used up (extra.out) do not pay; a stale (last known) reading is not a death or a ban: the look draws neither
  if ((v.extra && v.extra.paying && !v.extra.out) || f.poison !== undefined) return null;
  const fiveOut = !f.unknown && !f.ultra && !f.refilled && !f.stale && f.left <= 0;
  const weekOut = !!w && !w.stale && w.left <= 0;
  if (!fiveOut && !weekOut) return null;
  const which = fiveOut && weekOut ? 'both' : fiveOut ? 'session' : 'week';
  const ms = which === 'session' ? f.resetMs : w!.resetMs;
  if (ms === null || !Number.isFinite(ms)) return null;
  return { label: whenLabel(ms, nowMs, tz), iso: isoLabel(ms, tz), which };
}

/** The terminal's day icon (mix.ts day, the Span it draws) as the look's name: ☠ out, ☼ yellow sun, ☼ orange late, ☾ moon. */
export function dayName(s: Span): 'sun' | 'late' | 'moon' | 'out' {
  return s.t.startsWith('☠') ? 'out' : s.t.startsWith('☾') ? 'moon' : s.fg === '#FFAA00' ? 'late' : 'sun';
}

/** The working tree as the look names it, by the terminal's ⎇ colour rule (gitstate.ts filesColour); null while unknown. */
export function treeOf(files: { changed: number; untracked: number; conflicts: number } | null): 'clean' | 'changes' | 'untracked' | 'conflict' | null {
  return !files ? null : files.conflicts ? 'conflict' : files.changed ? 'changes' : files.untracked ? 'untracked' : 'clean';
}

/** The look's reset for the terminal's totem place: waiting is held, the offhand suggests, the call calls. */
export const RESET: Readonly<Record<TotemAt, 'held' | 'suggest' | 'call'>> = { slot5: 'held', offhand: 'suggest', call: 'call' };

/** permission_mode as the look's status effects: plan; acceptEdits and auto are auto-accept; any other mode, none. */
export function modesOf(mode: string | null): ('plan' | 'auto')[] | undefined {
  if (mode === null) return undefined;
  return mode === 'plan' ? ['plan'] : mode === 'acceptEdits' || mode === 'auto' ? ['auto'] : [];
}

const TIER: Readonly<Record<string, HudView['model']['tier']>> = { netherite: 'onyx', diamond: 'diamond', iron: 'iron', gold: 'gold', stone: 'stone' };

/** The history's last 8 quarter-hours, oldest first, as [lines touched, added, deleted, 1 if a commit]. */
export function quarters(buckets: readonly Bucket[] | undefined, now: number): [number, number, number, number][] {
  const I0 = Math.floor(now / QUARTER), out: [number, number, number, number][] = [];
  for (let i = I0 - QUARTERS + 1; i <= I0; i++) {
    const b = buckets?.find((x) => x[0] === i);
    out.push(b ? [b[1], b[2], b[3], b[4]] : [0, 0, 0, 0]);
  }
  return out;
}

/** The terminal's pull request as the look names it: a draft is open with draft; a check sum, a review and a conflict
 *  only when there is one; stale (with the age of gh's last confirmation in words) past the terminal's freshness. */
export function prOf(pr: PrInfo, seen: { stale: boolean; ageMin: number | null } | undefined): NonNullable<NonNullable<HudView['git']>['pr']> {
  return {
    n: pr.n, state: pr.state === 'draft' ? 'open' : pr.state, ...(pr.state === 'draft' ? { draft: true } : {}),
    ...(pr.ci ? { checks: pr.ci } : {}), ...(pr.review ? { review: pr.review } : {}), ...(pr.conflict ? { conflict: true } : {}),
    ...(seen?.stale ? { stale: true, ...(seen.ageMin !== null ? { age: `${agoWords(seen.ageMin)} ago` } : {}) } : {}),
  };
}

/** The world's fields that come from the session (Steve's act is the band's): the seed, the folder, the name and the
 *  operator's mark as the terminal's who layer would draw them; null when there is none of them. */
export function worldOf(m: DesktopModel, seed: string | null | undefined): HudView['world'] | null {
  const who = m.marks.player.who;
  const user = who.user ? (who.host ? `${who.user}@${who.host}` : who.user) : null;
  const w: NonNullable<HudView['world']> = {};
  if (seed) w.seed = seed;
  if (m.sit.cwd) w.folder = m.sit.cwd;
  if (user) w.user = user;
  if (who.op) w.op = true;
  return Object.keys(w).length ? w : null;
}

/** The HudView for one model. */
export function hudView(m: DesktopModel, x: ViewInputs): HudView {
  const sit = m.sit, st = m.state, v = m.marks.vitals, now = m.now, tz = x.tzOffsetMinutes;
  const at = (left: number | null | undefined): number | null => (left === null || left === undefined ? null : (now + left) * 1000);
  const r5 = at(st.h5?.left), rw = at(st.week?.left);
  const five: HudView['five'] = { left: sit.s5_left ?? 0, resetMs: r5, resetLabel: r5 === null ? null : clockLabel(r5, tz) };
  if (x.facts.refilled && sit.s5_left !== null) five.refilled = true;
  if (v.stale5) five.stale = true;
  if (v.ultra) five.ultra = true;
  else if (sit.s5_left === null) five.unknown = true;
  if (v.poison) five.poison = v.poison.lit;
  // the day icon: Ultra's gutter is the sun, poison's is the day without the skull, else the engine's own day()
  if (v.ultra) five.day = 'sun';
  else if (v.poison) five.day = dayName(v.poison.day);
  else if (sit.s5_left !== null) five.day = dayName(day(sit));
  if (five.stale && x.facts.ageMin.h5 !== null) five.ageMin = x.facts.ageMin.h5;
  // Options' Stale after: a known reading last seen longer ago than that is shown as stale too, with its age
  const sa = x.facts.staleAfterMin ?? null, ago5 = x.facts.seenAgoMin?.h5 ?? null, agoW = x.facts.seenAgoMin?.week ?? null;
  const tooOld = (ago: number | null): ago is number => sa !== null && ago !== null && ago >= sa;
  if (!five.stale && !five.unknown && !five.ultra && !five.refilled && tooOld(ago5)) { five.stale = true; five.ageMin = ago5; }
  const f = m.scoped.inUse;
  // the per-model weekly figures come from usage.json alone (the engine gives no scoped window): its age is the
  // file's `at`, and a reading older than Stale after (15 min when unset, never under 15), from the future or with no
  // time is stale
  const sc = scopedAge(m.state.scopedAt, now, x.facts.staleAfterMin ?? null);
  const fable = f && f.fam === 'fable' && m.options.fable !== 'off'
    ? { left: f.left, resetLabel: f.reset === null ? '' : weekLabel((now + f.reset * 60) * 1000, now * 1000, tz), ...sc } : null;
  const c = m.cache;
  // a cold cache ended when the last turn did: that time does not move, so an idle band is not drawn again every 15 s
  // (no turn known: the old rule, a ttl before now)
  const end = x.facts.lastTurnEnd ?? null;
  const cache: HudView['cache'] = c === null ? { endedAt: null, ttlS: 300, hit: null }
    : { endedAt: c.warm ? (now - (c.ttl - c.left)) * 1000 : end !== null && end <= (now - c.ttl) * 1000 ? end : (now - c.ttl) * 1000, ttlS: c.ttl, hit: c.hit };
  const t = m.item.tier.tier;
  const moths = m.marks.player.phantoms > 0 ? signList(m.player.session).map((k) => {
    const s = m.player.session;
    if (k === 'turns') return `${s.turns} prompts`;
    if (k === 'secs') return `running since ${clockLabel((now - s.secs!) * 1000, tz)}`;
    if (k === 'compactions') return `${s.compactions} compactions`;
    return `context ${s.ctxPct}%`;
  }) : [];
  const gf = m.marks.git.files;
  const other = m.options.fable !== 'off' && !(f && f.fam === 'fable') ? m.scoped.entries.find((e) => e.fam === 'fable') ?? null : null;
  const tree = treeOf(gf);
  const gs = m.git?.sit;
  const view: HudView = {
    five,
    week: sit.wk_left === null ? null : { left: sit.wk_left, resetMs: rw, resetLabel: rw === null ? null : weekLabel(rw, now * 1000, tz), ...(v.staleWk || tooOld(agoW) ? { stale: true } : {}), ...(v.staleWk && x.facts.ageMin.week !== null ? { ageMin: x.facts.ageMin.week } : !v.staleWk && tooOld(agoW) ? { ageMin: agoW } : {}) },
    fable,
    ctx: { pct: sit.ctx_pct, tokens: ctxTokens(sit.ctx_tokens), window: ctxWindow(sit.ctx_window), auto: x.autoPct ?? 0 },
    level: sit.compactions,
    cache,
    working: x.facts.working,
    model: {
      name: sit.model, fam: m.item.family ?? 'Claude', tier: TIER[t] ?? 'stone', effort: sit.effort, numeral: m.item.numeral,
      effortGuess: x.facts.effortGuess && sit.effort !== '',
    },
    prompts: sit.turns,
    cost: sit.cost > 0 ? goldCount(sit.cost) : 0,
    extra: sit.extra_left === null ? null : { dollars: Math.trunc(sit.extra_left), paying: m.hotbar.paying, ...(m.marks.offhand.out ? { out: true } : {}) },
    reset: m.totem.marks.at === null ? null : RESET[m.totem.marks.at],
    ...(m.totem.marks.at !== null && m.totem.marks.mark !== null ? { resetMark: m.totem.marks.mark } : {}),
    agents: m.marks.agents.look ? m.marks.agents.live : 0,
    moths,
    git: m.git ? {
      files: gf ? gf.changed + gf.untracked + gf.conflicts : 0, hist: quarters(m.input.hist?.buckets, now),
      ...(gs ? { branch: m.marks.git.name ?? gs.branch, added: gs.add, removed: gs.rem } : {}), ...(tree ? { tree } : {}),
      ...(gf ? { untracked: gf.untracked } : {}),
      ...(m.pr ? { pr: prOf(m.pr.pr, x.facts.pr) } : {}),
    } : null,
    mark: sessionMark(x.facts.sessionId ?? ''),
  };
  if (other) view.fableOther = { left: other.left, resetLabel: other.reset === null ? '' : weekLabel((now + other.reset * 60) * 1000, now * 1000, tz), ...sc };
  if (m.marks.agents.look && x.facts.helpers.length) view.helpers = x.facts.helpers.map((id) => ({ id, color: helperColor(id) }));
  const modes = modesOf(x.facts.permissionMode);
  if (modes) view.modes = modes;
  if (m.cfgError) view.cfgError = true;
  const sp = x.facts.spend;
  if (sp) view.spend = { left: Math.round(100 - sp.pct), resetLabel: sp.resetsAt === null ? null : dayLabel(sp.resetsAt * 1000, tz) };
  const rs = respawnOf(view, now * 1000, tz);
  if (rs) view.respawn = rs;
  const world = worldOf(m, x.facts.seed);
  if (world) view.world = world;
  return view;
}

/** The terminal states HudView cannot carry, for the same model. */
export function hudViewExtra(m: DesktopModel): HudViewExtra {
  const sit = m.sit, c = sit.cache, g = m.marks.git, f = m.scoped.inUse;
  return {
    weekLow: sit.wk_left !== null && weekLow(sit.wk_left), fableLow: !!f && f.left <= 10,
    cacheCold: !!c && c.cold, bubbles: c && c.warm ? bubbles(c) : null,
    xpFill: xpFill(sit.ctx_pct), levelCapped: capCount(sit.compactions).capped, promptsCapped: capCount(sit.turns).capped,
    bed: m.marks.player.bed,
    gitState: m.git ? { ahead: g.ahead, behind: g.behind, conflicts: g.files?.conflicts ?? 0, op: g.op?.kind ?? null, detached: g.detached } : null,
  };
}
