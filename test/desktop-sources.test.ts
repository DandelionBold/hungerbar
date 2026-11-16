// The desktop core from what the mod can read (src/desktop/sources.ts, view.ts, moments.ts), held to the terminal:
//   (a) rules: each rule built from RAW inputs (buildSources, desktopModel, hudView), asserting the HudView field, and
//       the same situation through the terminal's own path (renderPayload over its disk sources: limits.json, usage.json
//       and hungerbar.json read and resolved by the terminal's code) giving the same State and marks;
//   (b) parity over the golden fixture cases: RawInputs derived from each case's payload and world, compared with what
//       the terminal resolved and drew for the limits, the credits, the vitals and the reset;
//   (c) the model's derived fields against the terminal's drawn spans;
//   (d) momentsBetween and sessionMark.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { configPath, loadConfig } from '../src/config.ts';
import { usageEnabled } from '../src/core/config.ts';
import { stepShown } from '../src/core/shown.ts';
import { desktopModel, type DesktopModel } from '../src/desktop/model.ts';
import { buildSources, emptyMemory, prFileName, type Built, type MemoryV1, type RawInputs } from '../src/desktop/sources.ts';
import { prPath } from '../src/pr/cache.ts';
import { userName } from '../src/whoami.ts';
import { prShown } from '../src/core/pr.ts';
import { basename } from 'node:path';
import { clockLabel, dayLabel, hudView, hudViewExtra, isoLabel, respawnOf, scopedAge, weekLabel, whenLabel } from '../src/desktop/view.ts';
import { helperColor, momentsBetween, sessionMark } from '../src/desktop/moments.ts';
import type { HudView } from '../src/desktop/hud-view.ts';
import { histSid } from '../src/hud/history.ts';
import { icons10 } from '../src/hud/mix.ts';
import { bubbles, capCount, xpFill } from '../src/hud/rules.ts';
import type { Span } from '../src/hud/spans.ts';
import { resolveLimits } from '../src/limits.ts';
import { num, parsePayload, str } from '../src/payload.ts';
import { diskSources, renderPayload } from '../src/render.ts';
import { shownPath } from '../src/shown.ts';
import type { Sources } from '../src/state.ts';
import { acctDir, cacheDir, readJson } from '../src/store.ts';
import type { TxSummary } from '../src/transcript.ts';
import { readUsage } from '../src/usage/file.ts';
import { caseNames, loadCase, prepare } from './harness.ts';

const NOW = 1_792_859_460;
const SID = '069a79f4-44e9-4726-a5be-fca90e38aaf5';
const plain = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T);
const ms = (s: number): number => s * 1000;

function base(): RawInputs {
  return {
    usage: {
      rateLimits: [{ kind: 'five_hour', percentUsed: 40, resetsAt: ms(NOW + 3600) }, { kind: 'seven_day', percentUsed: 20, resetsAt: new Date(ms(NOW + 3 * 86400)).toISOString() }],
      context: { percent: 30, tokens: 60_000, window: 200_000 }, cost: { usd: 3.4 }, startedAt: ms(NOW - 600),
    },
    model: 'claude-opus-4-1', effort: { level: 'high', guess: false }, turns: 12, sessionId: SID, cwd: '/w', version: '2.1.0', env: {},
    files: { limits: null, usage: null, config: null }, agents: [],
    turn: { working: false, lastTurnEnd: ms(NOW - 60), askedAt: ms(NOW - 90), hit: 80, compactions: 0 }, git: null,
  };
}
type Patch = (r: RawInputs) => void;
const raw = (...fs: Patch[]): RawInputs => { const r = base(); for (const f of fs) f(r); return r; };
const five = (r: RawInputs): RawInputs['usage'] & object => r.usage!;
const dropFive: Patch = (r) => { five(r).rateLimits = five(r).rateLimits.filter((x) => x.kind !== 'five_hour'); };
const setFive = (pct: number, reset: number | null): Patch => (r) => { five(r).rateLimits = [{ kind: 'five_hour', percentUsed: pct, resetsAt: reset === null ? null : ms(reset) }, ...five(r).rateLimits.filter((x) => x.kind !== 'five_hour')]; };
const config = (c: unknown): Patch => (r) => { r.files.config = JSON.stringify(c); };
const limitsFile = (f: unknown): Patch => (r) => { r.files.limits = JSON.stringify(f); };
const usageFile = (u: unknown): Patch => (r) => { r.files.usage = JSON.stringify(u); };

interface Run { b: Built; m: DesktopModel; view: HudView; memory: MemoryV1 }
function desk(r: RawInputs, now = NOW, memory: unknown = emptyMemory()): Run {
  const b = buildSources(r, null, now, plain(memory));
  const m = desktopModel({ payload: b.payload, sources: b.sources, env: b.env, cwd: r.cwd ?? '', cfgError: b.cfgError, budget: null }, b.cfg, now);
  return { b, m, view: hudView(m, { tzOffsetMinutes: 120, facts: b.facts, autoPct: 92 }), memory: plain(b.memory) };
}

/**
 * The same situation through the terminal: its files on disk where the terminal reads them, renderPayload over its own
 * disk sources (loadConfig, resolveLimits with diskSources' evidence wiring, readUsage), with the facts the mod has
 * instead of a transcript (the turn facts as the transcript's summary, the agents, the git view) and the same
 * shown-file. Nothing is written (persist off).
 */
function terminal(r: RawInputs, d: Run, now: number, memory: MemoryV1 = emptyMemory()): ReturnType<typeof renderPayload> {
  const dir = mkdtempSync(join(tmpdir(), 'hb-desk-'));
  try {
    const env: Record<string, string | undefined> = { HUNGERBAR_CACHE_DIR: join(dir, 'cache'), CLAUDE_CONFIG_DIR: join(dir, 'claude'), HUNGERBAR_NO_SPAWN: '1', HUNGERBAR_ELEVATED: '0', FORCE_COLOR: '3', ...d.b.env };
    const acct = acctDir(env);
    mkdirSync(acct, { recursive: true });
    mkdirSync(join(dir, 'claude'), { recursive: true });
    const file = r.files.limits;
    const mem = memory.limits;
    const parsed = (() => { try { return file ? JSON.parse(file) : null; } catch { return null; } })();
    const lim = mem && (!parsed || parsed.v !== 1 || mem.at > parsed.at) ? JSON.stringify(mem) : file;
    if (lim !== null) writeFileSync(join(acct, 'limits.json'), lim);
    const usage = r.files.usage ?? (memory.usage ? JSON.stringify(memory.usage) : null);
    if (usage !== null) writeFileSync(join(acct, 'usage.json'), usage);
    if (r.files.config !== null) writeFileSync(configPath(env), r.files.config);
    const mine = d.b.sources;
    return renderPayload(JSON.stringify(d.b.payload), {
      env, now, sources: (p, cfg, n, after) => {
        const s: Sources = { ...diskSources(p, env, cfg, n, [], after, false) };
        delete s.who;
        const tx = mine.transcript() as TxSummary;
        return {
          ...s,
          limits: () => resolveLimits(p, acct, n, false, { askedAt: () => tx.askedAt ?? null, usageNone: () => (usageEnabled(cfg, env) ? (readUsage(acct)?.fiveHourNone ?? null) : null) }),
          transcript: () => tx, counts: () => mine.counts(), agents: () => mine.agents!(), git: (x) => mine.git(x), history: () => d.m.input.hist ?? null,
          shown: (cur) => stepShown(memory.shown, n, cur).next.until.pop,
        };
      },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Both paths agree: the State, and every layer's marks, lines and frame. */
function same(r: RawInputs, now = NOW, memory: MemoryV1 = emptyMemory()): Run {
  const d = desk(r, now, memory);
  const t = terminal(r, d, now, memory);
  assert.ok(t.hud && t.state, 'the terminal drew its HUD');
  assert.deepEqual(plain(d.m.state), plain(t.state), 'the State is the terminal\'s');
  const tm = t.hud!;
  assert.deepEqual(plain({ ...d.m.marks, lines: d.m.lines, framed: d.m.framed }), plain({ git: tm.git, pr: tm.pr, player: tm.player, vitals: tm.vitals, offhand: tm.offhand, totem: tm.totem, agents: tm.agents, tiers: tm.tiers, lines: tm.lines, framed: tm.framed }), 'the marks and the drawing are the terminal\'s');
  return d;
}

// ---------------------------------------------------------------------------------------------------------------------
// (a) rules from raw inputs
// ---------------------------------------------------------------------------------------------------------------------

test('(a) a live 5-hour window and week: the hearts, the local clock and day', () => {
  const d = same(raw());
  assert.equal(d.view.five.left, 60);
  assert.equal(d.view.five.resetMs, ms(NOW + 3600));
  assert.equal(d.view.five.resetLabel, clockLabel(ms(NOW + 3600), 120));
  assert.ok(!d.view.five.stale && !d.view.five.unknown && !d.view.five.refilled && !d.view.five.ultra && d.view.five.poison === undefined);
  assert.deepEqual(d.view.week, { left: 80, resetMs: ms(NOW + 3 * 86400), resetLabel: `${dayLabel(ms(NOW + 3 * 86400), 120)} ${clockLabel(ms(NOW + 3 * 86400), 120)}` });
  assert.match(d.view.week!.resetLabel!, /^[A-Z]{3} \d\d:\d\d$/, 'a week more than a day away: the day and the hour');
  assert.equal(clockLabel(Date.UTC(2026, 10, 16, 19, 40), 120), '21:40');
  assert.equal(dayLabel(Date.UTC(2026, 10, 14, 23, 30), 120), 'SUN');
});

test('(a) the stale ~: the window is missing and limits.json\'s has not reset, so it is drawn last known', () => {
  const d = same(raw(dropFive, limitsFile({ v: 1, five_hour: { pct: 70, resets_at: NOW + 1200 }, seven_day: null, at: NOW - 300 })));
  assert.equal(d.view.five.stale, true);
  assert.equal(d.view.five.left, 30);
  assert.equal(d.m.marks.vitals.stale5, true);
});

test('(a) 1.2.1: a window Claude Code dropped at its reset, with no word it was the last, is refilled (its own flag)', () => {
  const d = same(raw(dropFive, (r) => { r.turn.askedAt = ms(NOW - 2000); }, limitsFile({ v: 1, five_hour: { pct: 70, resets_at: NOW - 600 }, seven_day: null, at: NOW - 900 })));
  assert.equal(d.view.five.refilled, true);
  assert.equal(d.view.five.left, 100);
  assert.equal(d.view.five.resetMs, null);
  assert.ok(!d.view.five.stale && !d.view.five.ultra && !d.view.five.unknown);
});

test('(a) 1.2.1: a reply asked for after the saved reset with the window still missing is Ultra, and memory keeps the flag', () => {
  const r = raw(dropFive, (x) => { x.turn.askedAt = ms(NOW - 60); }, limitsFile({ v: 1, five_hour: { pct: 70, resets_at: NOW - 600 }, seven_day: null, at: NOW - 900 }));
  const d = same(r);
  assert.equal(d.view.five.ultra, true);
  assert.ok(!d.view.five.unknown && !d.view.five.refilled);
  assert.equal(d.memory.limits?.fiveHourNone, true);
  assert.equal(d.memory.limits?.fiveHourNoneAt, NOW);
  // the next render, the file torn: memory's trusted flag still says Ultra
  const d2 = desk(raw(dropFive, (x) => { x.files.limits = '{"v":1,'; }), NOW + 30, d.memory);
  assert.equal(d2.view.five.ultra, true);
  assert.ok(d2.b.notes.some((n) => n.startsWith('limits.json torn')));
});

test('(a) 1.2.1: no window saved: noFiveHourSince starts (unknown), and a reply asked for after it says Ultra', () => {
  const d1 = same(raw(dropFive, (x) => { x.turn.askedAt = ms(NOW - 60); }));
  assert.equal(d1.view.five.unknown, true);
  assert.equal(d1.memory.limits?.noFiveHourSince, NOW);
  const r2 = raw(dropFive, (x) => { x.turn.askedAt = ms(NOW + 100); });
  const d2 = same(r2, NOW + 120, d1.memory);
  assert.equal(d2.view.five.ultra, true);
});

test('(a) 1.2.1: usage.json\'s five_hour word counts only while the usage API is on', () => {
  const u = { v: 1, at: NOW - 30, extra: null, scoped: [], lockUntil: 0, fiveHourNone: true };
  const off = same(raw(dropFive, usageFile(u)));
  assert.equal(off.view.five.ultra, undefined, 'usageApi off: the word is not read');
  assert.equal(off.view.five.unknown, true);
  const on = same(raw(dropFive, usageFile(u), config({ network: { usageApi: true } })));
  assert.equal(on.view.five.ultra, true);
});

test('(a) the glitch-zero rule: every window at 0 with no reset is no data', () => {
  const d = same(raw((r) => { five(r).rateLimits = [{ kind: 'five_hour', percentUsed: 0, resetsAt: null }, { kind: 'seven_day', percentUsed: 0, resetsAt: null }]; }));
  assert.equal(d.view.five.unknown, true);
  assert.equal(d.view.week, null);
});

test('(a) newer(): the saved higher use of the same window stays in memory, the live one is drawn', () => {
  const d = same(raw(setFive(30, NOW + 3600), limitsFile({ v: 1, five_hour: { pct: 50, resets_at: NOW + 3600 }, seven_day: null, at: NOW - 60 })));
  assert.equal(d.view.five.left, 70);
  assert.equal(d.memory.limits?.five_hour?.pct, 50);
  const later = desk(raw(setFive(5, NOW + 9000)), NOW + 10, d.memory);
  assert.equal(later.memory.limits?.five_hour?.pct, 5, 'a later reset wins');
});

test('(a) a live window past its reset is refilled; no reading at all is unknown', () => {
  const d = same(raw(setFive(90, NOW - 5)));
  assert.equal(d.view.five.refilled, true);
  assert.equal(d.view.five.left, 100);
  const u = same(raw((r) => { r.usage = null; }));
  assert.equal(u.view.five.unknown, true);
  assert.equal(u.view.week, null);
});

test('(a) poison: the window used up while credits pay; the emerald counts the dollars', () => {
  const cfg = config({ network: { usageApi: true } });
  const u = usageFile({ v: 1, at: NOW - 30, extra: { enabled: true, usedCents: 2000, limitCents: 5000, currency: 'USD' }, scoped: [], lockUntil: 0 });
  const d = same(raw(setFive(100, NOW + 600), cfg, u));
  assert.equal(d.view.five.poison, d.m.marks.vitals.poison!.lit);
  assert.ok(d.view.five.poison! >= 1);
  assert.deepEqual(d.view.extra, { dollars: 30, paying: true });
  const calm = same(raw(cfg, u));
  assert.deepEqual(calm.view.extra, { dollars: 30, paying: false });
  assert.equal(calm.view.five.poison, undefined);
});

test('(a) a declared reset: held, suggested at 10% or less, called at 0, the 30 s pop kept in memory, and the last day', () => {
  const grant = { totems: [{ n: 1, kind: '5h', until: new Date(ms(NOW + 5 * 86400)).toISOString() }] };
  const held = same(raw(config(grant)));
  assert.equal(held.view.reset, 'held');
  assert.equal(held.view.resetMark, undefined);
  const use = same(raw(config(grant), setFive(95, NOW + 600)));
  assert.equal(use.view.reset, 'suggest');
  const before = same(raw(config(grant), setFive(80, NOW + 600)));
  const call = same(raw(config(grant), setFive(100, NOW + 600)), NOW + 5, before.memory);
  assert.deepEqual([call.view.reset, call.view.resetMark], ['call', 'pop']);
  assert.equal(call.memory.shown?.until.pop, NOW + 5 + 30);
  const still = same(raw(config(grant), setFive(100, NOW + 600)), NOW + 20, call.memory);
  assert.equal(still.view.resetMark, 'pop', 'the pop outlives its render');
  const gone = same(raw(config(grant), setFive(100, NOW + 600)), NOW + 40, still.memory);
  assert.equal(gone.view.resetMark, undefined);
  const last = same(raw(config({ totems: [{ n: 1, kind: '5h', until: new Date(ms(NOW + 3600)).toISOString() }] })));
  assert.equal(last.view.resetMark, 'last');
  const off = same(raw(config({ ...grant, hud: { totem: 'off' } })));
  assert.equal(off.view.reset, null);
});

test('(a) the pickaxe: tiers by family (onyx for Fable), the effort numerals, and a guessed effort', () => {
  for (const [id, tier, fam] of [['claude-fable-5', 'onyx', 'Fable'], ['claude-opus-4-1', 'diamond', 'Opus'], ['claude-sonnet-4-5', 'iron', 'Sonnet'], ['claude-haiku-4-5', 'gold', 'Haiku'], ['gpt-x', 'stone', 'Claude']] as const) {
    const d = same(raw((r) => { r.model = id; }));
    assert.equal(d.view.model.tier, tier, id);
    if (fam !== 'Claude') assert.equal(d.view.model.fam, fam);
  }
  for (const [lv, n] of [['low', 'I'], ['medium', 'II'], ['high', 'III'], ['xhigh', 'IV'], ['max', 'V']] as const) {
    const d = same(raw((r) => { r.effort = { level: lv, guess: false }; }));
    assert.equal(d.view.model.numeral, n);
    assert.equal(d.view.model.effortGuess, false);
  }
  const g = same(raw((r) => { r.effort = { level: 'medium', guess: true }; }));
  assert.equal(g.view.model.effort, 'medium');
  assert.equal(g.view.model.effortGuess, true);
  const plainInk = same(raw(config({ hud: { pickaxe: 'plain' } })));
  assert.equal(plainInk.m.marks.tiers, null);
});

test('(a) the bed: 5 minutes without a message, never while a turn runs', () => {
  const away = same(raw((r) => { r.turn.lastTurnEnd = ms(NOW - 400); r.turn.askedAt = ms(NOW - 420); }));
  assert.equal(hudViewExtra(away.m).bed, true);
  const busy = same(raw((r) => { r.turn.lastTurnEnd = ms(NOW - 400); r.turn.askedAt = ms(NOW - 420); r.turn.working = true; }));
  assert.equal(hudViewExtra(busy.m).bed, false);
  assert.equal(busy.view.working, true);
});

test('(a) long-session signs: one sign is one small moth, two or more are big', () => {
  const one = same(raw((r) => { r.turns = 120; }));
  assert.deepEqual(one.view.moths, ['120 prompts']);
  assert.equal(one.m.player.flock.length, 1);
  const two = same(raw((r) => { r.turns = 120; r.turn.compactions = 3; r.usage!.startedAt = ms(NOW - 5 * 3600); }));
  assert.deepEqual(two.view.moths, ['120 prompts', `running since ${clockLabel(ms(NOW - 5 * 3600), 120)}`, '3 compactions']);
  assert.ok(two.m.player.flock.length >= 2);
  assert.equal(two.view.level, 3);
  const none = same(raw(config({ hud: { phantoms: 'off' } }), (r) => { r.turns = 120; }));
  assert.deepEqual(none.view.moths, []);
});

test('(a) helpers: alive 60 s after the mod last saw them running, the flock caps at four then +N', () => {
  const ag = (n: number, ago: number) => Array.from({ length: n }, (_, i) => ({ id: `a${ago}-${i}`, status: 'running', seenMs: ms(NOW - ago) }));
  const d = same(raw((r) => { r.agents = [...ag(3, 5), ...ag(2, 120), { id: 'x', status: 'completed', seenMs: ms(NOW) }]; }));
  assert.equal(d.view.agents, 3);
  const many = same(raw((r) => { r.agents = ag(7, 1); }));
  assert.equal(many.view.agents, 7);
  const off = same(raw(config({ hud: { agents: 'off' } }), (r) => { r.agents = ag(2, 1); }));
  assert.equal(off.view.agents, 0);
});

test('(a) Fable: the weekly of the model in use, only with a Fable option on', () => {
  const opts = { network: { usageApi: true, scopedWeekly: true } };
  const u = usageFile({ v: 1, at: NOW - 30, extra: null, scoped: [{ name: 'Fable', pct: 92, resets_at: NOW + 86400 }], lockUntil: 0 });
  const fab = (r: RawInputs) => { r.model = 'claude-fable-5'; };
  for (const mode of ['boss', 'tail', 'tooltip', 'beacon'] as const) {
    const d = same(raw(config({ ...opts, hud: { fable: mode } }), u, fab));
    assert.deepEqual(d.view.fable, { left: 8, resetLabel: `${dayLabel(ms(NOW + 86400), 120)} ${clockLabel(ms(NOW + 86400), 120)}` }, mode);
    assert.equal(hudViewExtra(d.m).fableLow, true);
  }
  const off = same(raw(config({ ...opts, hud: { fable: 'off' } }), u, fab));
  assert.equal(off.view.fable, null);
  const opus = same(raw(config(opts), u));
  assert.equal(opus.view.fable, null, 'not while another model is in use');
});

test('(a) git: the status and the diff from git\'s own text, the entry\'s freshness, the terrain, and the last good entry', () => {
  const head = 'ref: refs/heads/main\n';
  const status = '# branch.oid 0123456789012345678901234567890123456789\n# branch.head main\n# branch.upstream origin/main\n# branch.ab +2 -1\n1 .M N... 100644 100644 100644 a b src/x.ts\n? new.txt\nu UU N... 1 2 3 4 a b c conflict.ts\n';
  const reflog = '0000000000000000000000000000000000000000 1111111111111111111111111111111111111111 K <k@x> 1792850000 +0200\tcommit (initial): one\n';
  const g = (at: number, shortstat: string | null) => (r: RawInputs) => { r.git = { at: ms(at), root: '/w', head, status, shortstat, reflog }; };
  const d = same(raw(g(NOW - 2, ' 3 files changed, 12 insertions(+), 4 deletions(-)\n')));
  assert.equal(d.view.git?.files, 3);
  assert.equal(d.view.git?.hist.length, 8);
  assert.deepEqual(d.view.git?.hist[7], [16, 12, 4, 0]);
  assert.deepEqual(hudViewExtra(d.m).gitState, { ahead: 2, behind: 1, conflicts: 1, op: null, detached: null });
  assert.equal(d.b.due.git, false);
  const old = desk(raw(g(NOW + 60, null)), NOW + 60, d.memory);
  assert.equal(old.view.git?.files, 3, 'the last good entry');
  assert.equal(old.b.due.git, true, 'stale: ask git again');
  assert.equal(same(raw()).view.git, null);
});

test('(a) hungerbar.json: defaults, merge and applyEnv; torn keeps the last good one, else the defaults with cfg!', () => {
  const d = same(raw(config({ hud: { agents: 'allays' } }), (r) => { r.env = { HUNGERBAR_LOOK: 'hud' }; }));
  assert.equal(d.b.cfg.hud.agents, 'allays');
  const torn = desk(raw((r) => { r.files.config = '{"hud":'; }), NOW, d.memory);
  assert.equal(torn.b.cfg.hud.agents, 'allays');
  assert.equal(torn.b.cfgError, false);
  const fresh = desk(raw((r) => { r.files.config = '{"hud":'; }));
  assert.equal(fresh.b.cfgError, true);
  assert.equal(loadConfig({ HUNGERBAR_CONFIG: join(tmpdir(), 'hb-none.json') }).cfg.hud.agents, fresh.b.cfg.hud.agents);
  const bom = desk(raw((r) => { r.files.config = '﻿' + JSON.stringify({ hud: { bed: 'off' } }); }));
  assert.equal(bom.b.cfg.hud.bed, 'off', 'a BOM is dropped by hand');
});

test('(a) the cache, the context and the counts as HudView carries them', () => {
  const d = same(raw((r) => { r.turns = 150; r.turn.compactions = 120; }));
  assert.deepEqual(d.view.cache, { endedAt: ms(NOW - 60), ttlS: 300, hit: 80 });
  assert.deepEqual(d.view.ctx, { pct: 30, tokens: '60k', window: '200k', auto: 92 });
  assert.equal(d.view.prompts, 150);
  assert.equal(d.view.cost, 3);
  const x = hudViewExtra(d.m);
  assert.deepEqual([x.levelCapped, x.promptsCapped, x.xpFill], [true, true, xpFill(30)]);
  assert.deepEqual(x.bubbles, bubbles({ ttl_left: 240, ttl: 300 }));
  const cold = same(raw((r) => { r.turn.lastTurnEnd = ms(NOW - 900); }));
  assert.equal(cold.view.cache.endedAt, ms(NOW - 900), 'a cold cache ended when the last turn did');
  // idle with a cold cache (the most common state): eight 15 s refreshes give one view, so the band is drawn once
  const idle = raw((r) => { r.turn.lastTurnEnd = ms(NOW - 3600); });
  const views = new Set(Array.from({ length: 8 }, (_, i) => JSON.stringify(desk(idle, NOW + i * 15).view)));
  assert.equal(views.size, 1, 'the view does not move with now');
  assert.equal(hudViewExtra(cold.m).cacheCold, true);
  const none = same(raw((r) => { r.turn.lastTurnEnd = null; r.turn.hit = null; }));
  assert.equal(none.view.cache.hit, null);
  assert.equal(none.view.mark.color, '#E66185'.toLowerCase());
});

test('(a) memoized: the model asks each argument-free source once', () => {
  const b = buildSources(raw(config({ network: { usageApi: true } })), null, NOW, emptyMemory());
  const n: Record<string, number> = {};
  const count = <F extends (...a: never[]) => unknown>(k: string, f: F): F => ((...a: never[]) => { n[k] = (n[k] ?? 0) + 1; return f(...a); }) as F;
  const s = b.sources;
  const src: Sources = { ...s, transcript: count('transcript', s.transcript), agents: count('agents', s.agents!), usage: count('usage', s.usage), limits: count('limits', s.limits) };
  desktopModel({ payload: b.payload, sources: src, env: b.env, cwd: '/w' }, b.cfg, NOW);
  for (const k of Object.keys(n)) assert.equal(n[k], 1, k);
});

// ---------------------------------------------------------------------------------------------------------------------
// (b) parity over the golden fixture cases
// ---------------------------------------------------------------------------------------------------------------------

/** Why a case cannot be derived into RawInputs, or null when it can. */
function underivable(p: Record<string, unknown>): string | null {
  const rl = p.rate_limits as Record<string, Record<string, unknown> | null> | null | undefined;
  if (rl !== undefined && rl !== null && typeof rl !== 'object') return 'rate_limits is not an object (the mod always has a list)';
  for (const k of ['five_hour', 'seven_day'] as const) {
    const w = rl?.[k];
    if (w === null || w === undefined) continue;
    if (typeof w !== 'object') return `${k} is not an object`;
    if (w.used_percentage !== undefined && num(w.used_percentage) === null) return `${k}.used_percentage is not a number the mod would get`;
    if (w.used_percentage === undefined) return `${k} has no used_percentage (the mod never gets a window without one)`;
    if (typeof w.used_percentage === 'string' || typeof w.resets_at === 'string') return `${k} holds numeric strings (the mod gets numbers)`;
  }
  if (rl?.spend_limit && typeof rl.spend_limit === 'object' && (num(rl.spend_limit.used_usd) !== null || num(rl.spend_limit.limit_usd) !== null))
    return 'stdin\'s spend_limit dollars (the mod\'s spend_limit has a % only)';
  return null;
}

const skipped: Record<string, string> = {};
let derived = 0, classicDerived = 0;
for (const name of caseNames()) {
  test(`(b) parity from raw: ${name}`, () => {
    const c = loadCase(name);
    const p0 = prepare(c);
    try {
      const env: Record<string, string | undefined> = { ...p0.env, FORCE_COLOR: p0.env.FORCE_COLOR ?? '3' };
      // the world as the terminal finds it, read before it renders (a render may write limits.json)
      const acct = acctDir(env), p = parsePayload(p0.stdin);
      const read = (f: string): string | null => (existsSync(f) ? readFileSync(f, 'utf8') : null);
      const files = { limits: read(join(acct, 'limits.json')), usage: read(join(acct, 'usage.json')), config: read(configPath(env)) };
      const sid0 = p ? histSid(str(p.session_id), str(p.transcript_path)) : null;
      const shown = sid0 ? readJson<unknown>(shownPath(cacheDir(env), sid0)) : null;
      let src: Sources | undefined;
      const r = renderPayload(p0.stdin, { env, sources: (q, cfg, now, after) => (src = diskSources(q, env, cfg, now, [], after)) });
      if (!p || !r.state || !src) { skipped[name] = 'no data: there is no payload to derive'; return; }
      const why = underivable(p as Record<string, unknown>);
      if (why) { skipped[name] = why; return; }
      const now = r.state.now, tx = src.transcript();
      const rl = (p.rate_limits ?? null) as Record<string, { used_percentage?: unknown; resets_at?: unknown } | null> | null;
      const model = typeof p.model === 'object' && p.model ? str(p.model.id) : null;
      const rawIn: RawInputs = {
        usage: rl ? {
          rateLimits: (['five_hour', 'seven_day'] as const).flatMap((k) => (rl[k] ? [{ kind: k, percentUsed: num(rl[k]!.used_percentage)!, resetsAt: num(rl[k]!.resets_at) }] : [])),
          context: null, cost: null, startedAt: null,
        } : null,
        model, effort: str(p.effort?.level) ? { level: str(p.effort?.level)!, guess: false } : null, turns: src.counts().turns, sessionId: str(p.session_id), cwd: str(p.cwd),
        env, files, agents: [],
        turn: { working: false, lastTurnEnd: null, askedAt: tx?.askedAt != null ? ms(tx.askedAt) : null, hit: null, compactions: src.counts().compactions }, git: null,
      };
      const memory = { ...emptyMemory(), shown: shown as MemoryV1['shown'] };
      const d = desk(rawIn, now, memory);
      const st = r.state, ds = d.m.state;
      assert.deepEqual(plain([ds.h5, ds.week, ds.h5None]), plain([st.h5, st.week, st.h5None]), 'the limits resolve as the terminal\'s');
      assert.deepEqual(plain(ds.extra), plain(st.extra), 'the credits');
      assert.deepEqual(plain(ds.totems), plain(st.totems), 'the resets declared');
      if (!r.hud) { classicDerived++; derived++; return; }                  // classic: the State is the terminal's; it drew no layer to compare
      assert.deepEqual(plain(d.m.marks.vitals), plain(r.hud.vitals), 'the vitals (Ultra, poison, the stale marks)');
      // the reset's marks follow the windows, which match; the Fable window rides on the model's name, which the mod has as an id
      if (model || !st.scoped.length) assert.deepEqual(plain(d.m.marks.totem), plain(r.hud.totem), 'the reset\'s marks');
      derived++;
    } finally {
      p0.cleanup();
    }
  });
}

test('(b) parity from raw: the derivable cases ran, and each one skipped says why', (t) => {
  const why = Object.entries(skipped);
  t.diagnostic(`${derived} cases derived (${classicDerived} of them classic: the State only); ${why.length} not: ${why.map(([n, w]) => `${n}: ${w}`).join('; ')}`);
  if (derived + why.length === 0) { t.skip('no case ran'); return; }
  assert.ok(derived >= 30, `${derived} derived`);
});

// ---------------------------------------------------------------------------------------------------------------------
// (c) the model's derived fields against the drawn spans
// ---------------------------------------------------------------------------------------------------------------------

const text = (l: readonly Span[]): string => l.map((s) => s.t).join('');
const count = (l: readonly Span[], glyph: string, fg?: string): number => l.reduce((n, s) => n + (fg === undefined || s.fg === fg ? s.t.split(glyph).length - 1 : 0), 0);

test('(c) derived fields: the item, the cache, the hearts, the food, the context, the hotbar, the git colours, the flocks and the reset\'s windows match what is drawn', () => {
  const cases: RawInputs[] = [
    raw(), raw((r) => { r.turn.lastTurnEnd = ms(NOW - 1000); }), raw(setFive(95, NOW + 600)), raw((r) => { r.turn.compactions = 4; r.turns = 130; }),
    raw((r) => { r.usage!.context = { percent: 77, tokens: 770_000, window: 1_000_000 }; }),
    raw((r) => { r.agents = [{ id: 'a', status: 'running', seenMs: ms(NOW) }, { id: 'b', status: 'running', seenMs: ms(NOW) }]; }),
    raw(config({ totems: [{ n: 2, kind: 'full' }] }), setFive(92, NOW + 500)),
    raw((r) => { r.git = { at: ms(NOW), root: '/w', head: 'ref: refs/heads/dev\n', status: '# branch.head dev\n1 .M N... 1 1 1 a b f\n', shortstat: ' 1 file changed, 3 insertions(+)\n', reflog: '' }; }),
  ];
  for (const r of cases) {
    const d = same(r), m = d.m, L = m.lines;
    const line1 = L.find((l) => text(l).includes('◦') || text(l).includes('◉'));
    if (m.cache) {
      assert.ok(line1, 'the bubbles are drawn');
      if (m.cache.warm) assert.equal(count(line1!, '◉'), bubbles({ ttl_left: m.cache.left, ttl: m.cache.ttl }).full);
      else assert.equal(count(line1!, '◦'), 10);
    }
    if (m.item.numeral) assert.ok(L.some((l) => text(l).includes('Efficiency ' + m.item.numeral) || text(l).includes('Eff ' + m.item.numeral)), 'the numeral');
    const hearts = L.find((l) => text(l).includes('♥'))!;
    assert.equal(count(hearts, '♥', '#FF5555'), m.session.hearts, 'the lit hearts');
    assert.equal(count(hearts, '🍗'), m.week.food, 'the drumsticks');
    if (m.context.compactions) assert.ok(text(hearts).includes(capCount(m.context.compactions).text), 'the compaction box');
    const xp = L.find((l) => count(l, '▂') === 46)!;
    assert.equal(count(xp, '▂', '#8BCA59') + count(xp, '▂', '#436924'), xpFill(m.context.pct), 'the XP fill');
    assert.ok(text(xp).includes(`${m.context.pct}%`));
    assert.ok(text(L[0]!.length ? L[L.length - 1]! : []).length > 0);
    assert.equal(m.session.hearts, m.sit.s5_left === null ? 0 : icons10(m.sit.s5_left));
    if (m.git) {
      const framedGit = m.framed.flat().find((s) => s.t.includes('⎇'));
      assert.ok(framedGit && framedGit.fg === m.git.filesColour, 'the ⎇ colour');
    }
    const sky = m.framed.flat().map((s) => s.t).join('');
    for (const [, cells] of m.agents.flock) for (const c of cells) assert.ok(sky.includes(c.t), 'the agents\' flock is drawn');
    for (const [, cells] of m.player.flock) for (const c of cells) assert.ok(sky.includes(c.t), 'the moths are drawn');
    assert.deepEqual(m.totem.windows, { h5: m.sit.s5_left, week: m.sit.wk_left, fable: null });
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// (d) moments and the session's mark
// ---------------------------------------------------------------------------------------------------------------------

test('(d) momentsBetween: only between two real readings', () => {
  const v = (f: Partial<HudView['five']>, week: number | null = 80, level = 0): HudView => ({ ...desk(raw()).view, five: { left: 60, resetMs: null, resetLabel: null, ...f }, week: week === null ? null : { left: week, resetMs: null, resetLabel: null }, level });
  assert.deepEqual(momentsBetween(v({ left: 60 }), v({ left: 45 })), ['hit']);
  assert.deepEqual(momentsBetween(v({ left: 60 }), v({ left: 55 })), [], 'the same lit hearts');
  assert.deepEqual(momentsBetween(v({ left: 10 }), v({ left: 100, refilled: true })), ['refill']);
  assert.deepEqual(momentsBetween(v({ left: 30 }), v({ left: 80 })), ['refill'], 'a real jump');
  assert.deepEqual(momentsBetween(v({ left: 0, unknown: true }), v({ left: 60 })), [], 'from unknown: nothing');
  assert.deepEqual(momentsBetween(v({ left: 60, stale: true }), v({ left: 20 })), [], 'from stale: nothing');
  assert.deepEqual(momentsBetween(v({ left: 0, ultra: true }), v({ left: 50 })), [], 'from Ultra: nothing');
  assert.deepEqual(momentsBetween(v({ left: 0, poison: 4 }), v({ left: 100, refilled: true })), [], 'from poison: nothing');
  assert.deepEqual(momentsBetween(v({}, 80), v({}, 65)), ['eat']);
  assert.deepEqual(momentsBetween(v({}, 80), v({}, null)), []);
  assert.deepEqual(momentsBetween(v({}, 80, 1), v({}, 80, 2)), ['level']);
});

test('(d) momentsBetween: a hit when credits paying drop between two real readings (the poison blink)', () => {
  const v = (f: Partial<HudView['five']>, extra: HudView['extra']): HudView => ({ ...desk(raw()).view, five: { left: 0, resetMs: null, resetLabel: null, ...f }, extra });
  const pay = (dollars: number): HudView['extra'] => ({ dollars, paying: true });
  assert.deepEqual(momentsBetween(v({ poison: 6 }, pay(30)), v({ poison: 6 }, pay(29))), ['hit'], 'a dollar was charged');
  assert.deepEqual(momentsBetween(v({ poison: 6 }, pay(30)), v({ poison: 5 }, pay(30))), ['hit'], 'a heart of credits went');
  assert.deepEqual(momentsBetween(v({ poison: 6 }, pay(30)), v({ poison: 6 }, pay(30))), [], 'nothing was spent');
  assert.deepEqual(momentsBetween(v({ poison: 5 }, pay(29)), v({ poison: 6 }, pay(31))), [], 'credits added: no hit');
  assert.deepEqual(momentsBetween(v({}, pay(30)), v({}, pay(29))), ['hit'], 'paying with poison hearts off');
  assert.deepEqual(momentsBetween(v({ poison: 6, stale: true }, pay(30)), v({ poison: 6 }, pay(29))), [], 'from stale: nothing');
  assert.deepEqual(momentsBetween(v({ poison: 6 }, pay(30)), v({ poison: 6, unknown: true }, pay(29))), [], 'to unknown: nothing');
  assert.deepEqual(momentsBetween(v({ poison: 6 }, pay(30)), v({}, pay(29))), [], 'poison going away is not a charge');
  assert.deepEqual(momentsBetween(v({ poison: 6 }, pay(30)), v({ poison: 6 }, { dollars: 29, paying: false })), [], 'not paying any more');
  assert.deepEqual(momentsBetween(v({ poison: 6 }, null), v({ poison: 5 }, null)), [], 'no credits reading');
  assert.deepEqual(momentsBetween(v({ left: 60 }, pay(30)), v({ left: 45 }, pay(29))), ['hit'], 'one hit, not two');
});

test('(a) respawn: the session used up says when it is back; the week used up is the ban, with the game\'s date', () => {
  const week = (pct: number): Patch => (r) => { five(r).rateLimits = five(r).rateLimits.map((x) => (x.kind === 'seven_day' ? { ...x, percentUsed: pct } : x)); };
  // NOW at +120 min is Sat 24 Oct 2026 18:31: the session is back at 19:31 today, the week on Tue 27 Oct at 18:31
  const out = desk(raw(setFive(100, NOW + 3600))).view;
  assert.equal(out.five.left, 0);
  assert.deepEqual(out.respawn, { label: '19:31', iso: '2026-10-24 at 19:31', which: 'session' });
  assert.deepEqual(desk(raw(week(100))).view.respawn, { label: 'Tue 27 Oct, 18:31', iso: '2026-10-27 at 18:31', which: 'week' });
  assert.deepEqual(desk(raw(setFive(100, NOW + 3600), week(100))).view.respawn, { label: 'Tue 27 Oct, 18:31', iso: '2026-10-27 at 18:31', which: 'both' }, 'both: the longer wait');
  assert.equal(desk(raw()).view.respawn, undefined, 'nothing used up');
  assert.equal(desk(raw(dropFive)).view.respawn, undefined, 'unknown is not used up');
  // credits paying: poison, not a death
  const cfg = config({ network: { usageApi: true } });
  const u = usageFile({ v: 1, at: NOW - 30, extra: { enabled: true, usedCents: 2000, limitCents: 5000, currency: 'USD' }, scoped: [], lockUntil: 0 });
  const poisoned = same(raw(setFive(100, NOW + 600), cfg, u)).view;
  assert.ok(poisoned.five.poison! >= 1);
  assert.equal(poisoned.respawn, undefined);
});

test('(a) respawnOf: the labels, and no respawn without a time', () => {
  const T = Date.UTC(2026, 10, 16, 19, 0); // 21:00 at +120 min
  const v = (five: Partial<HudView['five']>, week: Partial<NonNullable<HudView['week']>> | null = { left: 50 }): HudView => ({
    ...desk(raw()).view, extra: null, five: { left: 0, resetMs: null, resetLabel: null, ...five },
    week: week === null ? null : { left: 50, resetMs: null, resetLabel: null, ...week },
  });
  assert.equal(whenLabel(Date.UTC(2026, 10, 16, 19, 40), T, 120), '21:40');
  assert.equal(whenLabel(Date.UTC(2026, 10, 16, 22, 10), T, 120), 'Tue 17 Nov, 00:10', 'past local midnight: the date');
  assert.equal(whenLabel(Date.UTC(2026, 10, 21, 7, 0), T, 120), 'Sat 21 Nov, 09:00');
  assert.equal(isoLabel(Date.UTC(2026, 10, 21, 7, 0), 120), '2026-11-21 at 09:00');
  assert.deepEqual(respawnOf(v({ resetMs: Date.UTC(2026, 10, 16, 19, 40) }), T, 120), { label: '21:40', iso: '2026-11-16 at 21:40', which: 'session' });
  assert.equal(respawnOf(v({}), T, 120), null, 'the reset time is not known');
  assert.equal(respawnOf(v({ resetMs: T + 1, ultra: true }), T, 120), null, 'gold hearts never die');
  assert.equal(respawnOf(v({ resetMs: T + 1, refilled: true }), T, 120), null);
  assert.equal(respawnOf({ ...v({ resetMs: T + 1 }), extra: { dollars: 5, paying: true } }, T, 120), null, 'credits paying');
  assert.equal(respawnOf(v({ left: 40 }, { left: 0 }), T, 120), null, 'the week\'s time is not known');
  // a stale (last known) reading at 0 is not a death or a ban: the look draws neither, so the words say neither
  assert.equal(respawnOf(v({ left: 40, stale: true }, { left: 0, resetMs: Date.UTC(2026, 10, 21, 7, 0), stale: true }), T, 120), null, 'a stale week at 0');
  assert.equal(respawnOf(v({ resetMs: T + 60_000, stale: true }), T, 120), null, 'a stale session at 0');
  // credits used up do not pay: the death screen and when it is back
  assert.deepEqual(respawnOf({ ...v({ resetMs: Date.UTC(2026, 10, 16, 21, 0) }), extra: { dollars: 0, paying: true, out: true } }, T, 120), { label: '23:00', iso: '2026-11-16 at 23:00', which: 'session' }, 'credits used up');
});

test('(a) credits used up (E3): the 5-hour window at 100% and the extra credits spent give the death screen and its time', () => {
  const cfg = config({ network: { usageApi: true } });
  const u = usageFile({ v: 1, at: NOW - 60, extra: { enabled: true, usedCents: 5000, limitCents: 5000, currency: 'USD' }, scoped: [], lockUntil: 0 });
  const d = same(raw(setFive(100, NOW + 3900), cfg, u)).view;
  assert.deepEqual(d.extra, { dollars: 0, paying: true, out: true });
  assert.equal(d.five.poison, undefined);
  // NOW + 3900 s at +120 min: back at 19:36 the same day
  assert.deepEqual(d.respawn, { label: '19:36', iso: '2026-10-24 at 19:36', which: 'session' });
});

test('(a) Stale after (Options > Readings): a reading last seen longer ago than that is stale too, with its age', () => {
  const saved = limitsFile({ v: 1, five_hour: { pct: 30, resets_at: NOW + 3600 }, seven_day: { pct: 10, resets_at: NOW + 86400 }, at: NOW - 1200 });
  // live this refresh: never stale, whatever the option
  const live = desk(raw((r) => { r.staleAfterMin = 5; r.seen = { h5: ms(NOW), week: ms(NOW) }; })).view;
  assert.equal(live.five.stale, undefined);
  assert.equal(live.week?.stale, undefined);
  // seen live 20 min ago: stale after 15 min, not after 60
  const old = (sa: number | undefined) => desk(raw((r) => { if (sa !== undefined) r.staleAfterMin = sa; r.seen = { h5: ms(NOW - 1200), week: ms(NOW - 1200) }; }, saved)).view;
  assert.deepEqual([old(15).five.stale, old(15).five.ageMin, old(15).week?.stale, old(15).week?.ageMin], [true, 20, true, 20]);
  assert.deepEqual([old(60).five.stale, old(60).week?.stale], [undefined, undefined]);
  assert.deepEqual([old(undefined).five.stale, old(undefined).week?.stale], [undefined, undefined], 'no option: the terminal\'s rule alone');
});

test('(d) sessionMark: Notch\'s UUID gives #E66185; a non-UUID gets the default; the bands are measured', () => {
  assert.equal(sessionMark('069a79f4-44e9-4726-a5be-fca90e38aaf5').color.toUpperCase(), '#E66185');
  assert.deepEqual(sessionMark('nope'), { name: 'Rich Gold', color: '#e6a531', tier: 'common', oneIn: 25 });
  assert.equal(sessionMark('00000000-0000-0000-0000-000000000000').color, '#e6e6e6');
  assert.equal(sessionMark('00000000000000000000000000ffffff').tier, 'legendary');
  const tiers = new Set<string>();
  for (let i = 0; i < 4000; i++) tiers.add(sessionMark((i * 2654435761 >>> 0).toString(16).padStart(8, '0').repeat(3) + (i * 40503 >>> 0).toString(16).padStart(8, '0')).tier);
  assert.ok(tiers.has('common') && tiers.has('uncommon'));
});

// ---------- HudView v2: the fields the final look accepts, each from the terminal's own answers ----------
test('(v2) five.day is the terminal\'s day icon: sun, late, moon, out; Ultra\'s sun; poison\'s day without the skull; none while unknown', () => {
  assert.equal(same(raw(setFive(40, NOW + 4 * 3600))).view.five.day, 'sun', 'a fifth of the window gone');
  assert.equal(same(raw(setFive(40, NOW + 1.5 * 3600))).view.five.day, 'late', '70% gone');
  assert.equal(same(raw(setFive(40, NOW + 1800))).view.five.day, 'moon', '90% gone');
  assert.equal(same(raw(setFive(100, NOW + 1800))).view.five.day, 'out', 'used up');
  assert.equal(same(raw((r) => { r.usage = null; })).view.five.day, undefined);
  const cfg = config({ network: { usageApi: true } });
  const u = usageFile({ v: 1, at: NOW - 30, extra: { enabled: true, usedCents: 2000, limitCents: 5000, currency: 'USD' }, scoped: [], lockUntil: 0 });
  const p = same(raw(setFive(100, NOW + 1800), cfg, u));
  assert.ok(p.view.five.poison! >= 1);
  assert.equal(p.view.five.day, 'moon', 'poison shows the day, not the skull');
});

test('(v2) poison hearts from a usage.json of the real shape (src/usage: v, at, extra in cents, scoped, lockUntil)', () => {
  // the shape the terminal's refresher writes (test/fixtures/cases/hud-poison.json's state.usage, with its v/at/lockUntil)
  const cfg = config({ network: { usageApi: true } });
  const u = usageFile({ v: 1, at: NOW - 60, extra: { enabled: true, usedCents: 420, limitCents: 5000, currency: 'USD' }, scoped: [], lockUntil: 0 });
  const d = same(raw(setFive(100, NOW + 3900), cfg, u));
  assert.equal(d.view.five.poison, 9, 'hud-poison.json: 9 lit hearts');
  assert.deepEqual(d.view.extra, { dollars: 45, paying: true });
  const off = same(raw(setFive(100, NOW + 3900), u));
  assert.equal(off.view.five.poison, undefined, 'the usage API off (the default): usage.json is not read, no poison');
  const out = same(raw(setFive(100, NOW + 3900), cfg, usageFile({ v: 1, at: NOW - 60, extra: { enabled: true, usedCents: 5000, limitCents: 5000, currency: 'USD' }, scoped: [], lockUntil: 0 })));
  assert.deepEqual(out.view.extra, { dollars: 0, paying: true, out: true }, 'credits used up: extra.out');
  assert.equal(out.view.five.poison, undefined);
});

test('(v2) stale readings carry their age: the mod\'s last live time, else limits.json\'s at', () => {
  const saved = limitsFile({ v: 1, five_hour: { pct: 30, resets_at: NOW + 3600 }, seven_day: { pct: 10, resets_at: NOW + 86400 }, at: NOW - 1200 });
  const d = same(raw((r) => { r.usage!.rateLimits = []; }, saved));
  assert.equal(d.view.five.stale, true);
  assert.equal(d.view.five.ageMin, 20);
  assert.equal(d.view.week?.ageMin, 20);
  const seen = desk(raw((r) => { r.usage!.rateLimits = []; r.seen = { h5: ms(NOW - 300), week: null }; }, saved));
  assert.deepEqual([seen.view.five.ageMin, seen.view.week?.ageMin], [5, 20]);
  assert.equal(same(raw()).view.five.ageMin, undefined, 'live: no age');
});

test('(v2) reset: held, suggest, call (v1 "use" split as the terminal places the reset)', () => {
  const grant = { totems: [{ n: 1, kind: '5h', until: new Date(ms(NOW + 5 * 86400)).toISOString() }] };
  assert.equal(same(raw(config(grant))).view.reset, 'held');
  assert.equal(same(raw(config(grant), setFive(95, NOW + 600))).view.reset, 'suggest');
  assert.equal(same(raw(config(grant), setFive(100, NOW + 600))).view.reset, 'call');
});

test('(v2) git: branch, +added -removed and the tree by the terminal\'s colour rule; the op from the git dir', () => {
  type Op = NonNullable<RawInputs['git']>['op'];
  const g = (status: string, op: Op = null) => (r: RawInputs) => {
    r.git = { at: ms(NOW - 2), root: '/w', head: 'ref: refs/heads/main\n', status, shortstat: ' 3 files changed, 12 insertions(+), 4 deletions(-)\n', reflog: '', op };
  };
  const base0 = '# branch.oid 0123456789012345678901234567890123456789\n# branch.head main\n';
  const tree = (s: string) => same(raw(g(base0 + s))).view.git;
  const clean = tree('');
  assert.deepEqual([clean?.branch, clean?.added, clean?.removed, clean?.tree], ['main', 12, 4, 'clean']);
  assert.equal(tree('1 .M N... 100644 100644 100644 a b x.ts\n')?.tree, 'changes');
  assert.equal(tree('? new.txt\n')?.tree, 'untracked');
  assert.equal(tree('u UU N... 1 2 3 4 a b c x.ts\n')?.tree, 'conflict');
  const reb = same(raw(g(base0, { kind: 'rebase', step: 2, total: 5, head: 'feature' })));
  assert.equal(hudViewExtra(reb.m).gitState?.op, 'rebase');
  assert.equal(reb.view.git?.branch, 'feature', 'a rebase: its own branch');
  assert.equal(hudViewExtra(same(raw(g(base0, { kind: 'merge', step: null, total: null, head: null }))).m).gitState?.op, 'merge');
});

test('(v2) helpers, modes, cfgError, fableOther and the spend limit', () => {
  const h = same(raw((r) => { r.agents = [{ id: 'a1', status: 'running', seenMs: ms(NOW - 10) }, { id: 'b2', status: 'running', seenMs: ms(NOW - 90) }]; }));
  assert.equal(h.view.agents, 1, 'the 60 s window');
  assert.deepEqual(h.view.helpers?.map((x) => x.id), ['a1']);
  assert.match(h.view.helpers![0]!.color, /^#[0-9a-f]{6}$/);
  assert.notEqual(helperColor('a1'), helperColor('b2'));
  assert.equal(helperColor(SID), sessionMark(SID).color, 'a UUID id: the session mark colour');
  assert.equal(same(raw()).view.helpers, undefined);
  assert.equal(same(raw()).view.modes, undefined, 'no permission_mode seen: unknown, not guessed');
  assert.deepEqual(desk(raw((r) => { r.permissionMode = 'plan'; })).view.modes, ['plan']);
  assert.deepEqual(desk(raw((r) => { r.permissionMode = 'acceptEdits'; })).view.modes, ['auto']);
  assert.deepEqual(desk(raw((r) => { r.permissionMode = 'default'; })).view.modes, []);
  assert.equal(desk(raw((r) => { r.files.config = '{ torn'; })).view.cfgError, true);
  assert.equal(same(raw()).view.cfgError, undefined);
  const scoped = usageFile({ v: 1, at: NOW - 30, extra: null, scoped: [{ name: 'Fable', pct: 42, resets_at: NOW + 2 * 86400 }], lockUntil: 0 });
  const net = config({ network: { usageApi: true, scopedWeekly: true } });
  const fo = same(raw(net, scoped));
  assert.equal(fo.view.fable, null, 'Opus is in use');
  assert.deepEqual(fo.view.fableOther, { left: 58, resetLabel: `${dayLabel(ms(NOW + 2 * 86400), 120)} ${clockLabel(ms(NOW + 2 * 86400), 120)}` });
  const inUse = same(raw((r) => { r.model = 'claude-fable-5-2'; }, net, scoped));
  assert.equal(inUse.view.fableOther, undefined);
  const sp = desk(raw((r) => { r.usage!.rateLimits.push({ kind: 'spend_limit', percentUsed: 35, resetsAt: ms(NOW + 86400) }); }));
  assert.deepEqual(sp.view.spend, { left: 65, resetLabel: dayLabel(ms(NOW + 86400), 120) });
  assert.equal(same(raw()).view.spend, undefined);
});

test('(v3) the Fable reading carries its age: usage.json read 19 h ago is stale', () => {
  const net = config({ network: { usageApi: true, scopedWeekly: true } });
  const file = (at: number | null) => usageFile({ v: 1, at, extra: null, scoped: [{ name: 'Fable', pct: 4, resets_at: NOW + 86400 }], lockUntil: 0 });
  const label = `${dayLabel(ms(NOW + 86400), 120)} ${clockLabel(ms(NOW + 86400), 120)}`;
  // his real case: pct 4 read 19 h ago, while Opus is in use (fableOther) and while Fable is (fable)
  const old = same(raw(net, file(NOW - 19 * 3600)));
  assert.deepEqual(old.view.fableOther, { left: 96, resetLabel: label, stale: true, ageMin: 1140 });
  const oldFable = same(raw(net, file(NOW - 19 * 3600), (r) => { r.model = 'claude-fable-5-2'; }));
  assert.deepEqual(oldFable.view.fable, { left: 96, resetLabel: label, stale: true, ageMin: 1140 });
  // a 2 minute old reading is not stale and carries no age (the view does not change every minute)
  const fresh = same(raw(net, file(NOW - 120), (r) => { r.model = 'claude-fable-5-2'; }));
  assert.deepEqual(fresh.view.fable, { left: 96, resetLabel: label });
  // Options' Stale after is never under 15 min for this reading (the refresh is asked at 10): with 5 min a 6 or 14
  // minute old reading stays fresh and a 15 minute old one is stale; 60 min keeps a 20 minute old one fresh
  const six = desk(raw(net, file(NOW - 360), (r) => { r.model = 'claude-fable-5-2'; r.staleAfterMin = 5; }));
  assert.deepEqual(six.view.fable, { left: 96, resetLabel: label });
  assert.equal(desk(raw(net, file(NOW - 14 * 60), (r) => { r.model = 'claude-fable-5-2'; r.staleAfterMin = 5; })).view.fable?.stale, undefined);
  assert.deepEqual(desk(raw(net, file(NOW - 15 * 60), (r) => { r.model = 'claude-fable-5-2'; r.staleAfterMin = 5; })).view.fable, { left: 96, resetLabel: label, stale: true, ageMin: 15 });
  const twenty = desk(raw(net, file(NOW - 1200), (r) => { r.model = 'claude-fable-5-2'; r.staleAfterMin = 60; }));
  assert.equal(twenty.view.fable?.stale, undefined);
  assert.equal(desk(raw(net, file(NOW - 1200), (r) => { r.model = 'claude-fable-5-2'; })).view.fable?.stale, true, 'unset: 15 min');
  // a reading from the future counts as stale, with no age
  const ahead = desk(raw(net, file(NOW + 600), (r) => { r.model = 'claude-fable-5-2'; }));
  assert.deepEqual(ahead.view.fable, { left: 96, resetLabel: label, stale: true });
  // the pure rule
  assert.deepEqual(scopedAge(null, NOW, null), { stale: true });
  assert.deepEqual(scopedAge(NOW - 899, NOW, null), {});
  assert.deepEqual(scopedAge(NOW - 900, NOW, null), { stale: true, ageMin: 15 });
  assert.deepEqual(scopedAge(NOW - 540, NOW, 5), {}, 'Stale after under 15: 15');
  assert.deepEqual(scopedAge(NOW - 1200, NOW, 30), {}, 'over 15: as set');
  assert.deepEqual(scopedAge(NOW - 1800, NOW, 30), { stale: true, ageMin: 30 });
});

test('(v3) week reset labels: the day and the hour more than a day away; the hour alone on the same local day', () => {
  const now = Date.UTC(2026, 10, 16, 10, 0);   // Mon 12:00 in Cairo (120)
  assert.equal(weekLabel(Date.UTC(2026, 10, 22, 16, 0), now, 120), 'SUN 18:00');
  assert.equal(weekLabel(Date.UTC(2026, 10, 16, 16, 0), now, 120), '18:00');
  assert.equal(weekLabel(Date.UTC(2026, 10, 17, 6, 0), now, 120), 'TUE 08:00', 'tomorrow morning, under a day away: still the day');
});

test('(v3) git: added and removed are the shortstat (tracked files only); untracked is how many new files git status lists', () => {
  const head = 'ref: refs/heads/main\n';
  const git = (status: string | null, shortstat: string) => (r: RawInputs) => {
    r.git = { at: ms(NOW - 5), root: '/w', head, status, shortstat, reflog: null };
  };
  const st = '# branch.head main\n1 .M N... 100644 100644 100644 a a a.txt\n? new.txt\n? docs/\n';
  const two = desk(raw(git(st, ' 1 file changed, 1481 insertions(+), 345 deletions(-)\n')));
  assert.equal(two.view.git?.added, 1481, 'the shortstat as git gives it');
  assert.equal(two.view.git?.removed, 345);
  assert.equal(two.view.git?.untracked, 2, 'a new file and a new folder, as git status lists them');
  const none = desk(raw(git('# branch.head main\n1 .M N... 100644 100644 100644 a a a.txt\n', ' 1 file changed, 3 insertions(+)\n')));
  assert.equal(none.view.git?.untracked, 0);
  const unread = desk(raw(git(null, ' 1 file changed, 3 insertions(+)\n')));
  assert.equal(unread.view.git?.added, 3);
  assert.equal(unread.view.git?.untracked, undefined, 'no status: no figure');
});

test('(v2) momentsBetween: held when the model changes', () => {
  const a = same(raw()).view;
  assert.deepEqual(momentsBetween(a, { ...a, model: { ...a.model, name: 'Sonnet 4.5' } }), ['held']);
});

// ---------------------------------------------------------------------------------------------------------------------
// (v4) the world behind the HUD and the pull request
// ---------------------------------------------------------------------------------------------------------------------

test('(v4) world: the seed is Options\' or the session\'s id, the folder is the session\'s, nothing made up', () => {
  const w = desk(raw()).view.world;
  assert.deepEqual(w, { seed: SID, folder: '/w' }, 'no who read: no name and no operator\'s mark');
  assert.equal(desk(raw((r) => { r.seed = '  my world  '; })).view.world?.seed, 'my world', 'Options\' seed, trimmed');
  assert.equal(desk(raw((r) => { r.seed = '   '; })).view.world?.seed, SID, 'an empty seed is the session\'s id');
  assert.equal(desk(raw((r) => { r.sessionId = null; r.cwd = null; })).view.world, undefined, 'no seed and no folder: no world fields');
  // the parity with the terminal still holds with a seed (the terminal has none: it changes nothing it draws)
  same(raw((r) => { r.seed = 'x'; }));
});

test('(v4) world: the name and the operator\'s mark follow the terminal\'s hud.user and hud.op, cleaned and capped', () => {
  const who = (user: string, host: string, elevated: boolean, c?: unknown): Patch => (r) => { r.who = { user, host, elevated }; if (c) r.files.config = JSON.stringify(c); };
  const v = (...p: Patch[]) => desk(raw(...p)).view.world;
  assert.deepEqual(v(who('Alex', 'DESKTOP-1.corp', false)), { seed: SID, folder: '/w', user: 'Alex' }, 'hud.user user (the default)');
  assert.deepEqual(v(who('Alex', 'DESKTOP-1.corp', true)), { seed: SID, folder: '/w', user: 'Alex', op: true }, 'elevated, hud.op gold (the default)');
  assert.equal(v(who('Alex', 'DESKTOP-1.corp', true, { hud: { op: 'off' } }))?.op, undefined, 'hud.op off: no mark');
  assert.equal(v(who('Alex', 'DESKTOP-1.corp', true, { hud: { op: 'tag' } }))?.op, true, 'hud.op tag: the mark (the look draws the tag by its own row)');
  assert.equal(v(who('Alex', 'DESKTOP-1.corp', false, { hud: { user: 'off' } }))?.user, undefined, 'hud.user off: no name');
  assert.equal(v(who('Alex', 'DESKTOP-1.corp', false, { hud: { user: 'user@host' } }))?.user, 'Alex@DESKTOP-1', 'user@host: the host up to its first dot');
  assert.equal(v(who('', 'h', false))?.user, undefined, 'no name found: none');
  const long = 'ab\u001b[31mcd\n' + 'x'.repeat(60);
  assert.equal(v(who(long, 'h', false))?.user, userName({ HUNGERBAR_USER: long }), 'cleaned and capped as src/whoami.ts userName does');
  assert.doesNotMatch(v(who('ab\u001b[31mcd', 'h', false))?.user ?? '', /\u001b/);
  // the model's who marks are the terminal's playerMarks over the same names
  const d = desk(raw(who('Alex', 'H', true)));
  assert.deepEqual(d.m.marks.player.who, { user: 'Alex', host: null, op: 'gold' });
});

test('(v4) git.pr: the terminal\'s PR cache entry, by its own rules (hud.pr on, a local branch, under an hour), stale past its freshness', () => {
  const head = 'ref: refs/heads/main\n';
  const st = '# branch.oid 0123456789012345678901234567890123456789\n# branch.head main\n';
  const entry = (at: number, prAt: number, pr: unknown, why = 'ok') => JSON.stringify({ v: 1, root: '/w', branch: 'main', at, prAt, pr, why });
  const open = { n: 128, state: 'open', ci: 'passed', review: null, conflict: false };
  const git = (text: string | null, c: unknown = { hud: { pr: 'on' } }, h = head): Patch => (r) => {
    r.git = { at: ms(NOW - 2), root: '/w', head: h, status: st, shortstat: ' 1 file changed, 2 insertions(+)\n', reflog: '' };
    r.prText = text;
    r.files.config = JSON.stringify(c);
  };
  const pr = (...p: Patch[]) => desk(raw(...p)).view.git?.pr;
  // the file's name is the terminal's (src/pr/cache.ts prPath)
  assert.equal(prFileName('/w', head), basename(prPath('/cache', '/w', 'main')));
  assert.equal(prFileName('C:\\Repo\\', 'ref: refs/heads/feat/x\n'), basename(prPath('/cache', 'c:/repo', 'feat/x')), 'normRoot: slashes and case');
  assert.equal(prFileName('/w', '0123456789012345678901234567890123456789\n'), null, 'a detached HEAD has no PR');
  // fresh (gh answered 30 s ago): drawn, not stale
  assert.deepEqual(pr(git(entry(NOW - 30, NOW - 30, open))), { n: 128, state: 'open', checks: 'passed' });
  // past the terminal's 60 s freshness: stale, with the age of gh's last confirmation in words
  assert.deepEqual(pr(git(entry(NOW - 720, NOW - 720, open))), { n: 128, state: 'open', checks: 'passed', stale: true, age: '12 min ago' });
  // an hour after gh last confirmed it: none (prShown)
  assert.equal(pr(git(entry(NOW - 3700, NOW - 3700, open))), undefined);
  // a draft, changes asked, a conflict, merged and closed
  assert.deepEqual(pr(git(entry(NOW, NOW, { ...open, state: 'draft', ci: 'running', review: 'changes', conflict: true }))), { n: 128, state: 'open', draft: true, checks: 'running', review: 'changes', conflict: true });
  assert.deepEqual(pr(git(entry(NOW, NOW, { ...open, state: 'merged', ci: null, review: 'approved' }))), { n: 128, state: 'merged', review: 'approved' });
  assert.deepEqual(pr(git(entry(NOW, NOW, { ...open, state: 'closed', ci: 'failed' }))), { n: 128, state: 'closed', checks: 'failed' });
  // the terminal's rules: hud.pr off (its default), offline, a detached HEAD, another branch's entry, a torn file
  assert.equal(pr(git(entry(NOW, NOW, open), {})), undefined, 'hud.pr off');
  assert.equal(pr(git(entry(NOW, NOW, open)), (r) => { r.env = { CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' }; }), undefined, 'offline');
  assert.equal(pr(git(entry(NOW, NOW, open), { hud: { pr: 'on' } }, '0123456789012345678901234567890123456789\n')), undefined, 'detached');
  assert.equal(pr(git(entry(NOW, NOW, open).replace('"main"', '"other"'))), undefined, 'another branch');
  assert.equal(pr(git('{"v":1,')), undefined, 'torn');
  assert.equal(pr(git(null)), undefined, 'no file');
  // no PR yet (gh said none): none
  assert.equal(pr(git(entry(NOW, NOW, null, 'none'))), undefined);
  // the model's pr is prShown's, the same the terminal draws from the entry
  const d = desk(raw(git(entry(NOW - 30, NOW - 30, open))));
  assert.deepEqual(d.m.marks.pr, prShown(JSON.parse(entry(NOW - 30, NOW - 30, open)), NOW));
});
