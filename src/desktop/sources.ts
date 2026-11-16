// What the desktop mod can read, turned into the terminal's own Sources (src/core/state.ts) and Payload, so every rule
// the terminal applies while it builds its sources runs here too, in the terminal's code:
//   - the limits: core/limits.ts stepLimits on a payload built from the mod's usage reading, against the last
//     limits.json (the terminal's file, or the mod's own memory of the step, whichever is newer), with the 1.2.1
//     evidence (askedAt from the last turn, usageNone from usage.json only while usageEnabled): the glitch-zero rule,
//     newer(), the refill at a passed reset, the stale ~ of a last-known window, a 5-hour window Claude Code dropped at
//     its reset (refilled) or a plan with none (Ultra, fiveHourNoneAt / noFiveHourSince);
//   - usage.json through usageOf, read only while usageEnabled, and usageDue for whether it is old;
//   - hungerbar.json through the config's defaults, merge and applyEnv (loadDesktopConfig), as loadConfig reads it;
//   - git through headOf, parseShortstat and parseStatus into a GitEntry, gitEntryOf for the remembered one, isFresh
//     for whether the mod should ask git again, and stepHistory over logs/HEAD for the terrain;
//   - the reset's pop through stepShown, its file kept in the mod's memory so the 30 s pop outlives one render;
//   - the agents as AgentsSeen, so the HUD's own 60 s liveness window and +N apply.
// The mod never writes the terminal's files: where stepLimits says { write }, the next file lives in memory only. A torn
// or missing file keeps the last good snapshot from memory. The pull request is the terminal's PR cache entry (the mod
// reads the file, never runs gh: core/pr.ts prEntryOf, prShown, prFresh, only while prEnabled), and who runs Claude Code
// is the mod's reading of the names and the elevation, cleaned as src/whoami.ts cleans them (hud/text.ts tidy, the
// caps of core/who.ts). Pure: no clock, no I/O; `now` is handed in, in epoch seconds.
import { applyEnv, defaults, merge, prEnabled, usageEnabled, type Config } from '../core/config.ts';
import type { Env } from '../core/env.ts';
import { gitEntryOf, headOf, isFresh, normRoot, parseShortstat, parseStatus, type GitEntry, type GitOp, type Repo } from '../core/git.ts';
import { histSid, stepHistory, type HistFile, type LogSource } from '../core/history.ts';
import { fnv1a } from '../core/hash.ts';
import { liveLimits, stepLimits, type Limits, type LimitsFile } from '../core/limits.ts';
import type { Payload } from '../core/payload.ts';
import { onBranch, prEntryOf, prFresh, prShown } from '../core/pr.ts';
import { stepShown, type ShownFile } from '../core/shown.ts';
import type { GitView, Sources } from '../core/state.ts';
import { agentsDue, type TxSummary } from '../core/transcript.ts';
import { usageDue, usageOf, type UsageFile } from '../core/usage.ts';
import { LIVE_SECS, type AgentsSeen } from '../hud/agents.ts';
import { working } from '../hud/player.ts';
import { tidy } from '../hud/text.ts';
import { HOST_CAP, USER_CAP } from '../core/who.ts';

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
  /** $.session.turns(): prompts sent. */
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
  /** Who runs Claude Code, as the mod read it (src/whoami.ts's sources over $.env and $.fs): the user and host names
   *  as found (cleaned here) and whether it runs elevated. Absent or null: not read (no name, no operator's mark). */
  who?: { user: string; host: string; elevated: boolean } | null;
  /** The terminal's PR cache entry for the repo's branch (<cache>/pr/<prFileName>), as text; null or absent: none. */
  prText?: string | null;
  /** Options' seed for the world (/hb seed); absent or empty: the session's id. */
  seed?: string | null;
}

/**
 * The PR cache file's name for a repo root and its HEAD file's text (src/pr/cache.ts prPath's: fnv1a of normRoot(root),
 * a line break and the branch, then .json), or null when HEAD is not on a local branch (the terminal asks gh for none).
 */
export function prFileName(root: string, headText: string | null): string | null {
  const h = headOf(headText ?? '');
  if (!h || !onBranch(h)) return null;
  return fnv1a(normRoot(root) + '\n' + h.branch) + '.json';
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

export const emptyMemory = (): MemoryV1 => ({ v: 1, limits: null, shown: null, hist: null, usage: null, config: null, git: null });

/** A memory as $.store gave it back (anything): v1 or a fresh one. */
export function memoryOf(v: unknown): MemoryV1 {
  const m = v as Partial<MemoryV1> | null | undefined;
  if (!m || typeof m !== 'object' || m.v !== 1) return emptyMemory();
  const e = emptyMemory();
  return { v: 1, limits: m.limits ?? e.limits, shown: m.shown ?? e.shown, hist: m.hist ?? e.hist, usage: m.usage ?? e.usage, config: m.config ?? e.config, git: m.git ?? e.git };
}

/** JSON text as the terminal's readers take it: a leading BOM dropped (by hand: the mod's TextDecoder may keep it); undefined when torn. */
export function parseText(text: string | null): unknown {
  if (text === null) return undefined;
  try { return JSON.parse(text.replace(/^﻿/, '')); } catch { return undefined; }
}

/** hungerbar.json as loadConfig reads it (defaults, merge, applyEnv), with the last good one for a torn or missing file. */
export function loadDesktopConfig(text: string | null, env: Env, last: unknown): { cfg: Config; error: string | null; raw: unknown; notes: string[] } {
  const v = parseText(text);
  if (v !== undefined) {
    try { return { cfg: applyEnv(merge(v), env), error: null, raw: v, notes: [] }; } catch (e) {
      return { cfg: applyEnv(defaults(), env), error: (e as Error).message, raw: last, notes: ['hungerbar.json is not a config: the defaults'] };
    }
  }
  if (last !== null && last !== undefined) {
    return { cfg: applyEnv(merge(last), env), error: null, raw: last, notes: [text === null ? 'hungerbar.json missing: the last good one' : 'hungerbar.json torn: the last good one'] };
  }
  return text === null
    ? { cfg: applyEnv(defaults(), env), error: null, raw: null, notes: [] }
    : { cfg: applyEnv(defaults(), env), error: 'hungerbar.json is not JSON', raw: null, notes: ['hungerbar.json torn: the defaults (cfg!)'] };
}

/** A time as the mod gives it (ISO, epoch ms or epoch s) in epoch seconds, or null. */
export function epochSecs(v: string | number | null | undefined): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? (v > 1e11 ? v / 1000 : v) : null;
  if (typeof v === 'string' && v) { const ms = Date.parse(v); return Number.isFinite(ms) ? ms / 1000 : null; }
  return null;
}

/** A model id as Claude Code's display name ('claude-opus-4-1' is 'Opus 4.1', '[1m]' adds ' (1M context)'); null: keep the id. */
export function displayName(id: string): string | null {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?(\[1m\])?$/i.exec(id);
  if (!m) return null;
  const fam = m[1]!.charAt(0).toUpperCase() + m[1]!.slice(1).toLowerCase();
  return `${fam} ${m[2]}${m[3] ? '.' + m[3] : ''}${m[4] ? ' (1M context)' : ''}`;
}

/** The payload the terminal's status line would have had for what the mod read. */
export function payloadOf(raw: RawInputs, now: number): Payload {
  const p: Payload = {};
  if (raw.sessionId) p.session_id = raw.sessionId;
  if (raw.cwd) p.cwd = raw.cwd;
  if (raw.version) p.version = raw.version;
  if (raw.model) { const d = displayName(raw.model); p.model = d ? { id: raw.model, display_name: d } : { id: raw.model }; }
  if (raw.effort && !raw.effort.guess) p.effort = { level: raw.effort.level };
  const u = raw.usage;
  if (u) {
    const rl: NonNullable<Payload['rate_limits']> = {};
    for (const r of u.rateLimits) {
      if (r.kind !== 'five_hour' && r.kind !== 'seven_day') continue;   // the spend limit comes with no dollars: usage.json's are drawn
      rl[r.kind] = { used_percentage: r.percentUsed, resets_at: epochSecs(r.resetsAt) };
    }
    p.rate_limits = rl;
    const c = u.context;
    if (c) p.context_window = { context_window_size: c.window ?? null, used_percentage: c.percent ?? null, current_usage: c.tokens ?? null };
    p.cost = { total_cost_usd: u.cost?.usd ?? null, total_duration_ms: u.startedAt !== null ? Math.max(0, now * 1000 - u.startedAt) : null };
  }
  const t = raw.turn;
  if (t.lastTurnEnd !== null) {
    const ttl = t.ttl ?? '5m';
    p.prompt_cache = { warm: true, ttl, expires_at: t.lastTurnEnd / 1000 + (ttl === '1h' ? 3600 : 300), ...(t.hit !== null ? { hit_ratio: t.hit / 100 } : {}) };
  }
  return p;
}

/**
 * The 5-hour window was refilled (1.1.0 / 1.2.1): drawn at 0% used with no clock, not last known, because its reset
 * passed (a live window past its resets_at), or because Claude Code dropped it at its reset and stepLimits refilled it.
 */
export function refilledOf(p: Payload, limits: Pick<Limits, 'h5' | 'h5None'>, now: number): boolean {
  const live = liveLimits(p).h5, h = limits.h5;
  if (!h || limits.h5None) return false;
  if (live) return live.resets_at !== null && live.resets_at <= now;
  return !h.dim && h.pct === 0 && h.left === null;
}

/** What the mod should do again: ask git (the entry is not fresh), and whether usage.json and the agents are old. */
export interface Due { git: boolean; usage: boolean; agents: boolean }

/** What buildSources gives: the terminal's Sources and Payload, the config, and what desktopModel and hudView need beside. */
export interface Built {
  sources: Sources;
  payload: Payload;
  cfg: Config;
  cfgError: boolean;
  env: Env;
  /** The next memory: final once desktopModel has run over `sources` (the history and the pop step while it draws). */
  memory: MemoryV1;
  notes: string[];
  due: Due;
  /** Facts the terminal reads from its transcript worker, here from the mod's events, for hudView. */
  facts: {
    refilled: boolean; working: boolean; effortGuess: boolean; sessionId: string | null; startedAt: number | null;
    /** A stale window's age in whole minutes (null: live, or no time known): the mod's last live time, else limits.json's `at`. */
    ageMin: { h5: number | null; week: number | null };
    /** How long ago each window was last seen, stale or not (whole minutes, null: not known), and Options' Stale
     *  after (minutes, null: the terminal's rule alone): hudView marks a reading older than that as stale. */
    seenAgoMin?: { h5: number | null; week: number | null };
    staleAfterMin?: number | null;
    /** When the last turn ended (epoch ms), null before the first: a cold cache's end, so it does not move with now. */
    lastTurnEnd?: number | null;
    /** The helpers alive in the HUD's 60 s window (agents.ts LIVE_SECS over their last-seen times), newest first. */
    helpers: string[];
    permissionMode: string | null;
    /** A gateway spend limit as $.session.usage() reports it: a percentage used only, and its reset (epoch s). */
    spend: { pct: number; resetsAt: number | null } | null;
    /** The world's seed: Options' (raw.seed), else the session's id; null with neither. */
    seed?: string | null;
    /** The pull request drawn (the model's, from sources.pr): its answer is past the terminal's freshness (prFresh),
     *  and how long ago gh last confirmed it (whole minutes; null while fresh). Filled when desktopModel asks sources.pr. */
    pr?: { stale: boolean; ageMin: number | null };
  };
}

/** The once-per-render answer of a source. */
function lazy<T>(f: () => T): () => T {
  let done = false, v: T;
  return () => (done ? v! : ((done = true), (v = f())));
}

/**
 * The terminal's Sources over what the mod read (`raw`) and its memory, at `now` (epoch seconds). `cfg` null reads
 * hungerbar.json from raw.files.config. Every answer is read once; the limits are stepped at once (they decide
 * `facts.refilled`), the history and the pop when desktopModel asks.
 */
export function buildSources(raw: RawInputs, cfg0: Config | null, now: number, memory0: unknown): Built {
  const memory = memoryOf(memory0), notes: string[] = [];
  const env: Env = { ...(raw.env ?? {}) };
  const guess = raw.effort?.guess === true && !env.CLAUDE_CODE_EFFORT_LEVEL;
  if (guess) env.CLAUDE_CODE_EFFORT_LEVEL = raw.effort!.level;          // the terminal's last fallback, as the settings' value is
  const loaded = cfg0 ? { cfg: cfg0, error: null, raw: memory.config, notes: [] } : loadDesktopConfig(raw.files.config, env, memory.config);
  const cfg = loaded.cfg;
  memory.config = loaded.raw ?? null;
  notes.push(...loaded.notes);
  const p = payloadOf(raw, now);
  const due: Due = { git: false, usage: false, agents: false };

  const usage = lazy((): UsageFile | null => {
    if (!usageEnabled(cfg, env)) return null;
    const v = parseText(raw.files.usage), u = v === undefined ? null : usageOf(v);
    if (u) memory.usage = u;
    else if (memory.usage) notes.push(`usage.json ${raw.files.usage === null ? 'missing' : 'torn'}: the last good one`);
    return u ?? usageOf(memory.usage);
  });

  const transcript = lazy((): TxSummary => {
    const t = raw.turn;
    const ms = [t.lastTurnEnd, t.askedAt].filter((v): v is number => v !== null);
    return {
      hitRatio: t.lastTurnEnd !== null && t.hit !== null ? t.hit / 100 : null,
      lastCached: t.lastTurnEnd !== null ? { ts: t.lastTurnEnd / 1000, ttl: t.ttl ?? '5m' } : null,
      lastUsage: null, lastModel: null, lastEffort: null,
      turns: raw.turns ?? 0, compactions: t.compactions,
      lastAt: ms.length ? Math.max(...ms) / 1000 : null,
      running: t.working, needsWorker: false, ultra: false, agentAt: null, agents: null,
      askedAt: t.askedAt !== null ? t.askedAt / 1000 : null,
    };
  });

  let fileAt: number | null = null;
  const limits = lazy((): Limits => {
    const v = parseText(raw.files.limits);
    const file = v !== undefined && (v as LimitsFile | null)?.v === 1 ? (v as LimitsFile) : null;
    if (!file && raw.files.limits !== null) notes.push('limits.json torn: the last good one');
    const mem = memory.limits && memory.limits.v === 1 ? memory.limits : null;
    // the newer of the terminal's file and the mod's own last step (both keep the newest of each window)
    const saved = file && mem ? (file.at >= mem.at ? file : mem) : file ?? mem;
    fileAt = file ? file.at : null;
    const step = stepLimits(p, saved, now, {
      askedAt: () => transcript().askedAt ?? null,
      usageNone: () => (usageEnabled(cfg, env) ? (usage()?.fiveHourNone ?? null) : null),
    });
    memory.limits = step.next;                                         // { write } stays in memory: the mod never writes limits.json
    return step.limits;
  });

  const agents = lazy((): AgentsSeen => {
    const alive = raw.agents.filter((a) => a.status === 'running' || a.status === 'waiting' || a.status === 'pending');
    const tx = transcript();
    due.agents = agentsDue({ agentAt: alive.length ? Math.max(...alive.map((a) => a.seenMs)) / 1000 : tx.agentAt, agents: tx.agents }, now);
    return { ultra: false, mtimes: alive.map((a) => a.seenMs / 1000).sort((a, b) => b - a) };
  });

  const git = (_dir: string): GitView => {
    const g = raw.git;
    const h = g ? headOf(g.head ?? '') : null;
    if (!g || !h) return { isRepo: false, branch: null, added: null, removed: null };
    const repo: Repo = { root: g.root, gitDir: g.gitDir ?? g.root + '/.git', commonDir: g.commonDir ?? g.gitDir ?? g.root + '/.git', ...h };
    const state = (st: GitEntry['st']): Pick<GitView, 'status' | 'op'> => ({ status: st ?? null, op: g.op ?? null });
    if (cfg.git.mode === 'off') return { isRepo: true, branch: repo.branch, added: null, removed: null, repo, ...state(null) };
    const edits = `${''}/${''}`;                                         // the mod has no cost.total_lines_*: the terminal's editsKey of none
    let e: GitEntry | null = null;
    if (g.shortstat !== null) {
      const s = parseShortstat(g.shortstat);
      e = gitEntryOf({ v: 1, at: Math.floor(g.at / 1000), head: h.head, indexMtimeMs: g.indexMtimeMs ?? null, edits, ...s, st: g.status === null ? null : parseStatus(g.status) });
      memory.git = e;
    } else {
      e = gitEntryOf(memory.git ? { ...memory.git } : null);
      if (e) notes.push('git diff unread: the last good entry');
    }
    due.git = !e || !isFresh(e, repo.head, g.indexMtimeMs ?? null, edits, now, cfg.git.ttlSeconds) || !('st' in e);
    return { isRepo: true, branch: repo.branch, added: e?.added ?? null, removed: e?.removed ?? null, repo, ...state(e?.st) };
  };

  const sid = histSid(raw.sessionId, null);
  // the PR's freshness, for hudView: filled when drawHud asks sources.pr (after buildSources returns)
  const prSeen: { stale: boolean; ageMin: number | null } = { stale: false, ageMin: null };
  const who = raw.who;
  const sources: Sources = {
    git,
    limits,
    usage: () => {
      const u = usage();
      if (u !== null) {
        const l = limits();
        due.usage = usageDue(u, now, cfg.network.ttlSeconds, cfg.network.scopedWeekly, [l.h5, l.week].some((v) => v !== null && v.pct >= 90));
      }
      return u;
    },
    transcript,
    counts: () => ({ turns: raw.turns ?? 0, compactions: raw.turn.compactions }),
    history: (r, branch, add, del) => {
      if (!r || branch === null || !sid) return null;
      const bytes = new TextEncoder().encode(raw.git?.reflog ?? '');
      const log: LogSource = { size: bytes.length, read: (from, to) => bytes.slice(from, to) };
      const s = stepHistory(memory.hist, { now, root: normRoot(r.root), branch, add, del }, log);
      memory.hist = s.next;
      return s.hist;
    },
    totems: () => cfg.totems,
    shown: (cur) => {
      const s = stepShown(memory.shown, now, cur);
      memory.shown = s.next;                                             // the pop's 30 s outlive this render
      return s.next.until.pop;
    },
    agents,
    // the terminal's pr source (src/render.ts) without its refresher: hud.pr on and online, a local branch, the cache
    // entry for this repo and branch, drawn while gh confirmed it under an hour ago (prShown)
    pr: (repo) => {
      prSeen.stale = false;
      prSeen.ageMin = null;
      if (!prEnabled(cfg, env) || !repo || !onBranch(repo) || raw.prText === null || raw.prText === undefined) return null;
      const e = prEntryOf(parseText(raw.prText), repo.root, repo.branch);
      const pr = prShown(e, now);
      if (pr && e && !prFresh(e, now)) {
        prSeen.stale = true;
        prSeen.ageMin = now >= e.prAt ? Math.floor((now - e.prAt) / 60) : null;
      }
      return pr;
    },
    ...(who ? {
      who: {
        user: () => tidy(who.user, true, USER_CAP),
        host: () => tidy(String(who.host).split('.')[0]!, true, HOST_CAP),
        elevated: () => who.elevated === true,
      },
    } : {}),
  };
  const l = limits();
  const ago = (v: { dim: boolean } | null, seenMs: number | null | undefined): number | null => {
    if (!v) return null;
    const at = typeof seenMs === 'number' ? seenMs / 1000 : fileAt;
    return at === null || at > now ? null : Math.floor((now - at) / 60);
  };
  const age = (v: { dim: boolean } | null, seenMs: number | null | undefined): number | null => (v && v.dim ? ago(v, seenMs) : null);
  const sa = raw.staleAfterMin;
  const alive = raw.agents.filter((a) => (a.status === 'running' || a.status === 'waiting' || a.status === 'pending') && Math.abs(now - a.seenMs / 1000) <= LIVE_SECS);
  const sl = raw.usage?.rateLimits.find((r) => r.kind === 'spend_limit' && Number.isFinite(r.percentUsed));
  return {
    sources, payload: p, cfg, cfgError: loaded.error !== null, env, memory, notes, due,
    facts: {
      refilled: refilledOf(p, l, now), working: working(transcript()), effortGuess: raw.effort?.guess === true,
      sessionId: raw.sessionId, startedAt: raw.usage?.startedAt ?? null,
      ageMin: { h5: age(l.h5, raw.seen?.h5), week: age(l.week, raw.seen?.week) },
      seenAgoMin: { h5: ago(l.h5, raw.seen?.h5), week: ago(l.week, raw.seen?.week) },
      staleAfterMin: typeof sa === 'number' && Number.isFinite(sa) && sa > 0 ? sa : null,
      lastTurnEnd: raw.turn.lastTurnEnd,
      helpers: [...alive].sort((a, b) => b.seenMs - a.seenMs).map((a) => a.id),
      permissionMode: raw.permissionMode ?? null,
      spend: sl ? { pct: Math.min(100, Math.max(0, sl.percentUsed)), resetsAt: epochSecs(sl.resetsAt) } : null,
      seed: (typeof raw.seed === 'string' && raw.seed.trim() ? raw.seed.trim() : null) ?? raw.sessionId ?? null,
      pr: prSeen,
    },
  };
}
