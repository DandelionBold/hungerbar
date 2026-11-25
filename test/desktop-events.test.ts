// The mod's pure parts (desktop/hooks/events.ts, look.ts, helpers.ts): the look's one-shots from two successive views,
// the look's options from the install options, and the helpers' book.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { actAfter, EVENTS0, eventOpts, eventsBetween, FX_KEEP_MS, HOLD_MS, HURT_MS, nextEventAt, QUIET_MS, REFILL_MS, steveNextAt, steveOf, TOAST_MS, WAIT_MS, type Events, type ViewLike } from '../desktop/hooks/events.ts';
import { REGEN_S } from '../desktop/hooks/look/hud.js';
import { newHelperBook, takeFinished, trackAgents } from '../desktop/hooks/helpers.ts';
import { hudOptionsOf, modConfig } from '../desktop/hooks/look.ts';

const T = Date.UTC(2026, 10, 16, 12, 0, 0);
const MIN = 60_000;
type V = ViewLike;
const view = (p: Omit<Partial<V>, 'five'> & { five?: Partial<V['five']> } = {}): V => ({
  week: { left: 80 }, level: 0, cache: { endedAt: T - 60_000, ttlS: 300 }, working: false, model: { name: 'Opus 4.1' }, reset: null,
  mark: { name: 'Rich Gold', color: '#e6a531' }, ...p,
  five: { left: 60, resetMs: T + 2 * 3600_000, resetLabel: '14:00', ...p.five },
});
const at = (now: number, prevNow: number | null = now - 15_000, finished: string[] = []) => ({ now, prevNow, finished });
const run = (a: V | null, b: V, moments: Parameters<typeof eventsBetween>[2], f = at(T), ev: Events = EVENTS0) => eventsBetween(a, b, moments, f, ev);

test('events: a hit between two real readings plays; from unknown, stale, Ultra, poison or another session nothing does', () => {
  assert.deepEqual(run(view(), view({ five: { left: 50 } }), ['hit']).fx, [{ kind: 'hit', t0: T }]);
  for (const five of [{ unknown: true }, { stale: true }, { ultra: true }, { poison: 3 }]) {
    assert.deepEqual(run(view({ five }), view({ five: { left: 50 } }), ['hit', 'refill']).fx, [], JSON.stringify(five));
    // (Ultra starting is a moment of its own: the golden apple)
    assert.deepEqual(run(view(), view({ five: { left: 50, ...five } }), ['hit', 'refill']).fx, 'ultra' in five ? [{ kind: 'gold', t0: T }] : [], JSON.stringify(five));
  }
  const other = view({ mark: { name: 'Vivid Blue', color: '#1e5be6' } });
  assert.deepEqual(run(view(), other, ['hit', 'level', 'held']), { ...EVENTS0, said: {} }, 'a changed source says nothing');
  assert.deepEqual(run(view(), view({ demo: 'low' }), ['hit']).fx, [], 'a demo says nothing');
  assert.deepEqual(run(null, view(), ['hit']).fx, [], 'the first reading says nothing');
});

test('events: the poison blink: a hit between two live poisoned readings plays (the core says credits were spent); no refill', () => {
  const p = (five: Partial<V['five']> = {}) => view({ five: { left: 0, poison: 6, ...five } });
  assert.deepEqual(run(p(), p({ poison: 5 }), ['hit']).fx, [{ kind: 'hit', t0: T }]);
  assert.deepEqual(run(p(), p(), ['refill']).fx, [], 'a refill only between plain hearts');
  assert.deepEqual(run(p({ stale: true }), p(), ['hit']).fx, [], 'from stale: nothing');
  assert.deepEqual(run(p(), p({ unknown: true }), ['hit']).fx, [], 'to unknown: nothing');
});

test('events: held plays when the model changes, never from a model not yet known', () => {
  assert.deepEqual(run(view(), view({ model: { name: 'Sonnet 4.5' } }), ['held']).fx.map((f) => f.kind), ['held']);
  assert.deepEqual(run(view({ model: { name: '' } }), view(), ['held']).fx, []);
});

test('events: toasts are one at a time, 5 s each, queued, and never the same words twice in 10 minutes', () => {
  const ev = run(view(), view({ level: 1, reset: 'suggest', five: { left: 8 } }), ['level'], at(T, T - 15_000, ['Explore the repo']));
  assert.deepEqual(ev.toasts.map((t) => [t.title, t.text, t.t0]), [
    ['Helper finished', 'Explore the repo', T], ['Context compacted', 'Chat summarised', T + TOAST_MS], ['Reset ready', 'Use it to refill', T + 2 * TOAST_MS],
  ]);
  assert.equal(eventOpts(ev, T + 1000).toast?.text, 'Explore the repo');
  assert.equal(eventOpts(ev, T + TOAST_MS + 10).toast?.text, 'Chat summarised');
  assert.equal(eventOpts(ev, T + 3 * TOAST_MS).toast, undefined);
  const again = run(view(), view({ level: 2 }), ['level'], at(T + MIN), ev);
  assert.deepEqual(again.toasts, [], 'the shown ones ended, and the same toast is not queued again within 10 minutes');
  const later = run(view(), view({ level: 3 }), ['level'], at(T + QUIET_MS + 1), again);
  assert.deepEqual(later.toasts.map((t) => t.title), ['Context compacted'], 'after 10 minutes it may be said again; the old ones are gone');
});

test('events: helpers that finish close together are one toast: five in one refresh, a later one joins, then 60 s of quiet', () => {
  const five = run(view(), view(), [], at(T, T - 5000, ['a', 'b', 'c', 'd', 'e']));
  assert.deepEqual(five.toasts.map((t) => [t.title, t.text, t.icon, t.t0]), [['Helpers finished', '5 helpers', 'egg', T]]);
  // one more finishes 2 s later, while the toast shows: it joins it, a new object (the atom sees the change)
  const joined = run(view(), view(), [], at(T + 2000, T, ['f']), five);
  assert.deepEqual(joined.toasts.map((t) => [t.title, t.text, t.t0]), [['Helpers finished', '6 helpers', T]]);
  assert.equal(five.toasts[0]!.text, '5 helpers', 'the stored events are not changed in place');
  // one finishing 5 s after (the toast ended) and 40 s after: quiet; after 60 s of quiet, a new toast
  const q1 = run(view(), view(), [], at(T + 7000, T + 2000, ['g']), joined);
  assert.deepEqual(q1.toasts, []);
  const q2 = run(view(), view(), [], at(T + 50_000, T + 7000, ['h']), q1);
  assert.deepEqual(q2.toasts, [], 'quiet 60 s after the last helper event');
  const after = run(view(), view(), [], at(T + 2000 + 60_000, T + 50_000, ['Explore']), q2);
  assert.deepEqual(after.toasts.map((t) => [t.title, t.text]), [['Helper finished', 'Explore']]);
  // a single helper's long name is cut to 20 characters with '...'
  const long = run(view(), view(), [], at(T, T - 5000, ['general-purpose: review the auth module']));
  assert.deepEqual(long.toasts.map((t) => t.text), ['general-purpose: ...']);
  assert.equal(Array.from(long.toasts[0]!.text).length, 20);
  assert.deepEqual(run(view(), view(), [], at(T, T - 5000, [''])).toasts.map((t) => t.text), ['A helper']);
});

test('events: Session refilled only between two real readings; Reset ready when a declared reset becomes usable', () => {
  assert.deepEqual(run(view({ five: { left: 0 } }), view({ five: { left: 100, refilled: true } }), ['refill']).toasts.map((t) => t.title), ['Session refilled']);
  assert.deepEqual(run(view({ five: { stale: true } }), view({ five: { left: 100, refilled: true } }), ['refill']).toasts, []);
  assert.deepEqual(run(view({ reset: 'held' }), view({ reset: 'suggest', five: { left: 8 } }), []).toasts.map((t) => t.title), ['Reset ready']);
  assert.deepEqual(run(view({ reset: 'suggest' }), view({ reset: 'call', five: { left: 0 } }), []).toasts, [], 'suggest to call is not news');
  assert.deepEqual(run(view({ reset: 'held' }), view({ reset: 'call', five: { left: 0, stale: true } }), []).toasts, [], 'not from a stale reading');
});

test('events: news says "Session back at" under 10 minutes from a refill and "Cache went cold", once in 10 minutes', () => {
  const soon = view({ five: { left: 5, resetMs: T + 8 * MIN, resetLabel: '12:08' } });
  const ev = run(soon, soon, []);
  assert.deepEqual(ev.news, { text: 'Session back at 12:08', t0: T });
  assert.deepEqual(eventOpts(ev, T + 1000).news, { text: 'Session back at 12:08', agoMs: 1000 });
  assert.equal(eventOpts(ev, T + 3000).news, undefined, 'the action bar shows it 3 s');
  assert.equal(run(soon, soon, [], at(T + 30_000), ev).news, null, 'not said again');
  assert.equal(run(view(), view(), []).news, null, 'two hours away: nothing');
  assert.equal(run(soon, view({ five: { left: 5, resetMs: T + 8 * MIN, resetLabel: '12:08', stale: true } }), []).news, null, 'not from a stale reading');
  const warm = view({ cache: { endedAt: T - 290_000, ttlS: 300 } });
  assert.deepEqual(run(warm, warm, [], at(T + 15_000, T)).news?.text, 'Cache went cold');
  assert.equal(run(warm, { ...warm, working: true }, [], at(T + 15_000, T)).news, null, 'not while a turn runs');
});

test('events: nothing rewards using more (prompts, cost and context rising say nothing)', () => {
  const a = view(), b = view();
  const ev = run(a, b, []);
  assert.deepEqual([ev.fx, ev.toasts, ev.news], [[], [], null]);
});

test('eventOpts: each moment plays 2 s; nextEventAt says when the band must be drawn again', () => {
  const ev: Events = { ...EVENTS0, fx: [{ kind: 'hit', t0: T }, { kind: 'held', t0: T - 1500 }, { kind: 'eat', t0: T - 2500 }] };
  assert.deepEqual(eventOpts(ev, T + 100).moments, { hitAgoMs: 100, heldAgoMs: 1600 });
  assert.equal(nextEventAt(ev, T + 100), T + 500);
  assert.equal(nextEventAt(EVENTS0, T), null);
});

test('eventOpts: a refill is handed to the look for the whole Regeneration (10 s), then the band is drawn once without it', () => {
  assert.equal(REFILL_MS, REGEN_S * 1000, 'events.ts and the look agree on how long Regeneration shows');
  assert.ok(FX_KEEP_MS >= REFILL_MS, 'a refill moment is kept as long as it is shown');
  const ev: Events = { ...EVENTS0, fx: [{ kind: 'refill', t0: T }, { kind: 'hit', t0: T }] };
  assert.deepEqual(eventOpts(ev, T + 1999).moments, { refillAgoMs: 1999, hitAgoMs: 1999 });
  assert.deepEqual(eventOpts(ev, T + 2000).moments, { refillAgoMs: 2000 }, 'the hit ends at 2 s');
  assert.deepEqual(eventOpts(ev, T + 9000).moments, { refillAgoMs: 9000 });
  assert.deepEqual(eventOpts(ev, T + 10_000).moments, {}, 'Regeneration ends at 10 s');
  // redrawn at 2 s (the wave and the hit end), then once at 10 s, then nothing
  assert.equal(nextEventAt(ev, T + 100), T + 2000);
  assert.equal(nextEventAt(ev, T + 2000), T + 10_000);
  assert.equal(nextEventAt(ev, T + 10_000), null);
  // a refill moment survives the prune past 2 s, so a refresh at +5 s still shows it
  const kept = eventsBetween(view(), view(), [], at(T + 5000), ev);
  assert.deepEqual(kept.fx.map((f) => f.kind), ['refill', 'hit']);
  assert.deepEqual(eventOpts(kept, T + 5000).moments, { refillAgoMs: 5000 });
});

test('look options: width from the columns, the install options, dark mode, the events, the id prefix', () => {
  const cfg = modConfig({ ground: 'earth', scale: '3', band: 'full', figures: 'off', motion: 'still' });
  assert.deepEqual([cfg.ground, cfg.scale, cfg.band, cfg.figures, cfg.motion], ['dirt', 3, 'full', false, 'still']);
  assert.deepEqual([modConfig({}).ground, modConfig({}).scale, modConfig({}).band, modConfig({}).figures], ['world', 2, 'compact', false], 'Numbers OFF by default: figures on hover');
  const o = hudOptionsOf(cfg, 100, T, { moments: { hitAgoMs: 5 }, news: { text: 'Cache went cold', agoMs: 0 } });
  assert.deepEqual(o, { width: 750, scale: 3, mode: 'dark', ground: 'dirt', band: 'full', figures: false, motion: 'still', now: T, moments: { hitAgoMs: 5 }, news: { text: 'Cache went cold', agoMs: 0 }, idPrefix: 'hb-' });
});

test('helpers: a helper keeps its last-seen time, finishes once, and is forgotten after 2 minutes', () => {
  const book = newHelperBook();
  assert.deepEqual(trackAgents(book, [{ id: 'a', status: 'running', description: 'Explore' }, { id: 'b', status: 'completed' }], T), [{ id: 'a', status: 'running', seenMs: T }]);
  assert.deepEqual(trackAgents(book, [], T + 30_000), [{ id: 'a', status: 'running', seenMs: T }], 'it lingers at its last-seen time');
  assert.deepEqual(takeFinished(book), ['Explore']);
  assert.deepEqual(takeFinished(book), [], 'once');
  trackAgents(book, [], T + 50_000);
  assert.deepEqual(takeFinished(book), []);
  assert.deepEqual(trackAgents(book, [], T + 121_000), []);
});

test('the events types in desktop/types/index.d.ts are hooks/events.ts\'s', () => {
  const types = readFileSync(join(import.meta.dirname, '..', 'desktop', 'types', 'index.d.ts'), 'utf8');
  const ev = readFileSync(join(import.meta.dirname, '..', 'desktop', 'hooks', 'events.ts'), 'utf8');
  const line = (s: string, name: string) => /export type \w+ = .*/.exec(s.split('\n').find((l) => l.startsWith(`export type ${name} =`)) ?? '')?.[0].replace(/^export type \w+/, '');
  assert.equal(line(types, 'Fx'), " = { kind: 'hit' | 'refill' | 'eat' | 'level' | 'held'; t0: number }");
  assert.equal(line(ev, 'MomentKind'), " = 'hit' | 'refill' | 'eat' | 'level' | 'held' | 'bee' | 'commit' | 'totem' | 'gold'");
  for (const n of ['News', 'Toast']) assert.equal(line(types, n), line(ev, n), n);
  assert.equal(line(types, 'HbEvents'), line(ev, 'Events'));
});

test('Steve: hurt for a moment after a failed tool, look while Claude asks, the tool\'s job while it runs, else idle', () => {
  const N = 1_000_000;
  const idle = { working: false, askedAt: null, act: null };
  assert.deepEqual(steveOf(idle, N), { act: 'idle' });
  assert.deepEqual(steveOf({ ...idle, working: true, askedAt: N - 4000 }, N), { act: 'idle' }, 'a turn runs, no tool: he stands ready');
  assert.deepEqual(steveOf({ ...idle, act: { kind: 'tool', t0: N - 100 } }, N), { act: 'idle' }, 'a tool with no job of its own');
  assert.deepEqual(steveOf({ ...idle, act: { kind: 'tool', t0: N - 100, job: 'mine' } }, N), { act: 'mine', agoMs: 100 }, 'a command: he mines');
  assert.deepEqual(steveOf({ ...idle, working: true, act: { kind: 'hurt', t0: N - 200 } }, N), { act: 'hurt', agoMs: 200 });
  assert.deepEqual(steveOf({ ...idle, working: true, act: { kind: 'hurt', t0: N - HURT_MS } }, N), { act: 'idle' }, 'the hurt is over: back to the turn');
  assert.deepEqual(steveOf({ ...idle, act: { kind: 'look', t0: N - 60_000 } }, N), { act: 'look', agoMs: 60_000 }, 'a look holds until the next event');
  // the band is drawn again when a hurt ends, and only then
  assert.equal(steveNextAt({ ...idle, act: { kind: 'hurt', t0: N - 500 } }, N), N - 500 + HURT_MS);
  assert.equal(steveNextAt({ ...idle, act: { kind: 'hurt', t0: N - HURT_MS } }, N), null);
  assert.equal(steveNextAt({ ...idle, act: { kind: 'look', t0: N } }, N), null);
  // the events: a tool starts and ends, fails, Claude asks, a prompt, the turn's end; a hurt in its moment stays
  assert.deepEqual(actAfter(null, 'toolStart', N), { kind: 'tool', t0: N });
  assert.equal(actAfter({ kind: 'tool', t0: N }, 'toolOk', N + 5), null);
  assert.deepEqual(actAfter({ kind: 'tool', t0: N }, 'toolFailed', N + 5), { kind: 'hurt', t0: N + 5 });
  assert.deepEqual(actAfter(null, 'ask', N), { kind: 'look', t0: N });
  assert.deepEqual(actAfter({ kind: 'look', t0: N }, 'prompt', N + 9), { kind: 'look', t0: N + 9, until: N + 9 + HOLD_MS }, 'a prompt: he turns to look for a moment');
  assert.equal(actAfter({ kind: 'look', t0: N }, 'toolOk', N + 9), null, 'the permission was answered and the tool ran');
  assert.deepEqual(actAfter({ kind: 'hurt', t0: N }, 'toolOk', N + 10), { kind: 'hurt', t0: N }, 'another tool ending well does not end the hurt');
  assert.deepEqual(actAfter({ kind: 'hurt', t0: N }, 'turnEnd', N + HURT_MS), { kind: 'look', t0: N + HURT_MS, until: N + HURT_MS + WAIT_MS }, 'after its moment it is gone: he faces the person, waiting');
});
