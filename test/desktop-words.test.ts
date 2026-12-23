// The words the mod shows (RULINGS: plain words; AUDIT-LESSONS: never the word "null", no leftover names): every
// visible string holds no "undefined", "null" or "NaN", and none of the retired words: netherite as a word a
// person reads ("phantom" is one: the world has phantoms) (the game's file name item/netherite_pickaxe is no word on screen), and "No cap" (gold hearts carry no
// words). Checked on what is drawn (every demo state's picture text and alt text, with our drawings and a made-up
// pack; views the terminal's own core makes from edge readings; the screens' words; the Options pages' every button,
// tip and reason; the texture messages) and on the string literals of the mod's code that can reach the screen.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as K from '../desktop/hooks/look/kit.js';
import type { TexPack } from '../desktop/hooks/look/kit.js';
import { hudSvg } from '../desktop/hooks/look/hud.js';
import type { HudOpts, LookView } from '../desktop/hooks/look/hud.js';
import * as S from '../desktop/hooks/look/screens.js';
import { EXTRA, SCREEN_DEMO } from '../desktop/hooks/look/demo.js';
import { STATES } from '../desktop/hooks/look/states.js';
import { THEME } from '../desktop/hooks/look/theme.js';
import { EVENTS0, eventsBetween, type ViewLike } from '../desktop/hooks/events.ts';
import { defaultsFrom, lookOptions, OPTION_KEYS, whyNot, type Options } from '../desktop/hooks/options.ts';
import { labelOf, packLabel, TEX0 } from '../desktop/hooks/textures.ts';
import { desktopModel } from '../src/desktop/model.ts';
import { buildSources, emptyMemory, type RawInputs } from '../src/desktop/sources.ts';
import { hudView, isoLabel, respawnOf, whenLabel } from '../src/desktop/view.ts';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DESK = path.join(ROOT, 'desktop');
const T0 = Date.UTC(2026, 10, 16, 12, 0, 0);

type DemoModule = {
  DEMOS: readonly string[];
  demoView: (d: { name: string; t0: number }) => LookView | null;
  demoOpts: (d: { name: string; t0: number } | null, now: number) => Pick<HudOpts, 'moments' | 'news' | 'toast' | 'hidden'>;
};
// demo.ts imports the mod's types the plugin's way ('../types'): loaded through a computed specifier
const { DEMOS, demoOpts, demoView } = (await import(pathToFileURL(path.join(DESK, 'hooks', 'demo.ts')).href)) as DemoModule;

/** Bad words in one visible string: the empty values, and the retired words. */
const EMPTY = /\b(undefined|null|NaN)\b/;
const RETIRED = /\bno cap\b/i;
function bad(s: unknown): string | null {
  const t = String(s);
  const m = EMPTY.exec(t) ?? RETIRED.exec(t);
  return m ? m[0] : null;
}
function badIn(where: string, words: readonly unknown[], out: string[]): void {
  for (const w of words) {
    const b = bad(w);
    if (b) out.push(`${where}: "${String(w).slice(0, 80)}" (${b})`);
  }
}

/** A small made-up pack with a whole font, so the Game code path draws the words too. */
function madeUpPack(): TexPack {
  const glyphs: Record<string, { w: number; adv: number; rows: string[] }> = {};
  for (let c = 33; c < 127; c++) glyphs[String.fromCharCode(c)] = { w: 4, adv: 5, rows: ['1111', '1001', '1001', '1111', '1001', '1001', '1001', '0000'] };
  glyphs[' '] = { w: 3, adv: 4, rows: [] };
  const sprite = (w: number, h: number) => ({ w, h, pal: ['#aa3333ff', '#33aa33ff'], rows: Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => ((x + y) % 2 ? '0' : '1')).join('')) });
  const sprites: Record<string, unknown> = {
    'heart.container': sprite(9, 9), 'heart.full': sprite(9, 9), 'heart.half': sprite(9, 9), 'food.empty': sprite(9, 9), 'food.full': sprite(9, 9), 'food.half': sprite(9, 9),
    'hotbar.bar': sprite(182, 22), 'hotbar.selection': sprite(24, 23), 'xp.background': sprite(182, 5), 'xp.progress': sprite(182, 5), 'item.book': sprite(16, 16),
  };
  return { v: 2, source: { label: 'made-up' }, sprites, font: { cell: 8, glyphs }, none: {} } as unknown as TexPack;
}

function withSet<T>(pack: TexPack | null, fn: () => T): T {
  K.useTextures(pack);
  K.useChoices([]);
  try {
    return fn();
  } finally {
    K.useTextures(null);
  }
}

/** The picture's words: its texts and alt, and the source must hold no NaN or undefined (a broken coordinate). */
function pictureWords(where: string, view: LookView, opts: HudOpts, out: string[]): void {
  const pic = hudSvg(view, opts);
  badIn(where, [...pic.texts, pic.alt], out);
  if (/NaN|undefined/.test(pic.source)) out.push(`${where}: NaN or undefined in the picture's source`);
}

test('words: every demo state\'s picture says no "undefined", "null", "NaN" and no retired word (ours and a made-up pack)', () => {
  const out: string[] = [];
  for (const [setName, pack] of [['ours', null], ['made-up pack', madeUpPack()]] as const) withSet(pack, () => {
    for (const name of DEMOS) for (const width of [570, 2000]) for (const band of ['compact', 'full'] as const) for (const size of [2, 3] as const) {
      const d = demoOpts({ name, t0: T0 }, T0);
      const o: Options = { ...defaultsFrom({}), band, size };
      const opts = lookOptions(o, { width, now: T0, mode: 'dark', moments: d.moments ?? {}, idPrefix: 'hb-', ...(d.news ? { news: d.news } : {}), ...(d.toast ? { toast: d.toast } : {}) });
      if (d.hidden) opts.hidden = true;
      pictureWords(`[${setName}] ${name} ${width} ${band} ${size}x`, demoView({ name, t0: T0 })!, opts, out);
    }
    // the look's own demo views at the design pages' clock, numbers off, and gold hearts (the "No cap" case)
    for (const [n, e] of [...Object.entries(STATES), ...Object.entries(EXTRA)]) for (const figures of [true, false]) {
      pictureWords(`[${setName}] look ${n} figures:${figures}`, e.view, { width: 760, scale: 2, now: T0, figures, ...(e.opts ?? {}) }, out);
    }
  });
  assert.deepEqual(out, []);
});

/** The strings a person sees without pointing at anything: every drawn string but the tooltips' lines. */
function seen(pic: ReturnType<typeof hudSvg>): string[] {
  const tipLines = new Set((pic.tips ?? []).flatMap((t) => t.lines));
  return pic.texts.filter((t) => !tipLines.has(t));
}
/** The band's options for a demo state, as the mod makes them. */
function demoBand(name: string, o: Options, width: number): HudOpts {
  const d = demoOpts({ name, t0: T0 }, T0);
  const opts = lookOptions(o, { width, now: T0, mode: 'dark', moments: d.moments ?? {}, idPrefix: 'hb-', ...(d.news ? { news: d.news } : {}), ...(d.toast ? { toast: d.toast } : {}) });
  if (d.hidden) opts.hidden = true;
  return opts;
}

test('words: with the numbers off no % shows anywhere on the band (beside the hearts, the food, the hotbar or in the level spot, Level spot either way), only in the tooltips', () => {
  const out: string[] = [];
  for (const name of DEMOS) for (const width of [570, 2000]) for (const band of ['compact', 'full'] as const) for (const size of [2, 3] as const) for (const levelSpot of ['compactions', 'context'] as const) {
    const opts = { ...demoBand(name, { ...defaultsFrom({}), band, size, numbers: false }, width), levelSpot };
    const pic = hudSvg(demoView({ name, t0: T0 })!, opts);
    for (const t of seen(pic)) if (t.includes('%')) out.push(`${name} ${width} ${band} ${size}x ${levelSpot}: "${t}"`);
  }
  assert.deepEqual(out, []);
});

test('words: the level spot is the terminal\'s level by default: the compactions, nothing before the first one; the context % there only when asked for with the numbers on', () => {
  const view = demoView({ name: 'normal', t0: T0 })!;
  const opts = demoBand('normal', { ...defaultsFrom({}), numbers: false }, 760);
  const level = (v: LookView, o: HudOpts) => { const p = hudSvg(v, o); return { zone: p.zones.some((z) => z.id === 'level'), seen: seen(p) }; };
  const three = level({ ...view, level: 3 } as LookView, opts);
  assert.ok(three.zone && three.seen.includes('3'), 'three compactions: a green 3');
  assert.ok(!three.seen.some((t) => t.includes('%')), 'no % beside it');
  assert.equal(level({ ...view, level: 0 } as LookView, opts).zone, false, 'no compaction yet: nothing in the level spot');
  // its tooltip has the context and the %
  const pic = hudSvg({ ...view, level: 3 } as LookView, { ...opts, tip: 'level' });
  const shown = (pic.tips ?? []).find((t) => t.shown);
  assert.ok(shown && shown.lines.some((l) => /% used/.test(l)) && shown.lines.some((l) => /^Level 3\b/.test(l)), JSON.stringify(shown?.lines));
  // Level spot: Context, with the numbers on: the context % is there (and not beside the hotbar too)
  const ctx = seen(hudSvg(view, { ...demoBand('normal', defaultsFrom({}), 760), figures: true, levelSpot: 'context' }));
  assert.equal(ctx.filter((t) => t === '41%').length, 1, JSON.stringify(ctx));
});

test('words: a boss bar has no words over it (no name, no %): its tooltip says them, with the reset and the age when old', () => {
  const out: string[] = [];
  for (const name of DEMOS) for (const width of [570, 760]) for (const band of ['compact', 'full'] as const) {
    const base = demoView({ name, t0: T0 })!;
    for (const view of [base, { ...base, spend: { left: 40, resetLabel: 'MON' } } as LookView]) {
      const opts = demoBand(name, { ...defaultsFrom({}), band }, width);
      const pic = hudSvg(view, opts);
      for (const t of seen(pic)) if (/^(Fable week|Spend limit)\b/.test(t)) out.push(`${name} ${width} ${band}: "${t}" over a bar`);
      for (const z of pic.zones.filter((q) => q.id.startsWith('boss'))) {
        const shown = (hudSvg(view, { ...opts, tip: z.id }).tips ?? []).find((t) => t.shown);
        // (the last hour of the year has a bar of its own there: it says how long is left)
        if (name.startsWith('new year') && shown?.lines[0] === 'New Year' && /^New Year in \d+ /.test(shown.lines[1] ?? '')) continue;
        if (!shown || !shown.lines.some((l) => /\d+% left, (resets|no reset)/.test(l))) out.push(`${name} ${width} ${band} ${z.id}: tooltip ${JSON.stringify(shown?.lines)}`);
      }
    }
  }
  // the old reading says its age
  const stale = demoView({ name: 'fable stale', t0: T0 })!;
  const st = (hudSvg(stale, { ...demoBand('fable stale', defaultsFrom({}), 760), tip: 'boss' }).tips ?? []).find((t) => t.shown);
  assert.ok(st && st.lines.includes('Fable week') && st.lines.some((l) => /^~96% left, resets /.test(l)) && st.lines.some((l) => /^Greyed: read \d+ h ago$/.test(l)), JSON.stringify(st?.lines));
  assert.deepEqual(out, []);
});

// ---------- views the terminal's own core makes, from edge readings ----------
const NOW_S = 1_792_859_460;
const ms = (s: number) => s * 1000;
function base(): RawInputs {
  return {
    usage: {
      rateLimits: [{ kind: 'five_hour', percentUsed: 40, resetsAt: ms(NOW_S + 3600) }, { kind: 'seven_day', percentUsed: 20, resetsAt: new Date(ms(NOW_S + 3 * 86400)).toISOString() }],
      context: { percent: 30, tokens: 60_000, window: 200_000 }, cost: { usd: 3.4 }, startedAt: ms(NOW_S - 600),
    },
    model: 'claude-opus-4-1', effort: { level: 'high', guess: false }, turns: 12, sessionId: '069a79f4-44e9-4726-a5be-fca90e38aaf5', cwd: '/w', version: '2.1.0', env: {},
    files: { limits: null, usage: null, config: null }, agents: [],
    turn: { working: false, lastTurnEnd: ms(NOW_S - 60), askedAt: ms(NOW_S - 90), hit: 80, compactions: 0 }, git: null,
  } as RawInputs;
}
function coreView(patch: (r: RawInputs) => void) {
  const r = base();
  patch(r);
  // the core counts in seconds; the look's clock is epoch ms
  const b = buildSources(r, null, NOW_S, emptyMemory());
  const m = desktopModel({ payload: b.payload, sources: b.sources, env: b.env, cwd: r.cwd ?? '', cfgError: b.cfgError, budget: null }, b.cfg, NOW_S);
  const v = hudView(m, { tzOffsetMinutes: 120, facts: b.facts, autoPct: 92 });
  return { v, now: ms(NOW_S) };
}
const usage = (r: RawInputs) => r.usage as unknown as { rateLimits: { kind: string; percentUsed: number; resetsAt: number | string | null }[]; context: Record<string, unknown> | null; cost: { usd: number } | null };
const EDGES: [string, (r: RawInputs) => void][] = [
  ['a live reading', () => {}],
  ['no reading at all', (r) => { r.usage = null; r.model = null; r.effort = null; r.turns = null; r.sessionId = null; r.cwd = null; }],
  ['no limits reported', (r) => { usage(r).rateLimits = []; }],
  ['the session used up', (r) => { usage(r).rateLimits[0]!.percentUsed = 100; }],
  ['the week used up', (r) => { usage(r).rateLimits[1]!.percentUsed = 100; }],
  ['both used up', (r) => { usage(r).rateLimits[0]!.percentUsed = 100; usage(r).rateLimits[1]!.percentUsed = 100; }],
  ['no reset times', (r) => { for (const l of usage(r).rateLimits) l.resetsAt = null; }],
  ['broken figures', (r) => { usage(r).rateLimits[0]!.percentUsed = Number.NaN; usage(r).rateLimits[1]!.percentUsed = -12; usage(r).context = { percent: Number.NaN, tokens: null, window: 0 }; usage(r).cost = { usd: Number.NaN }; }],
  ['an unknown model', (r) => { r.model = 'some-new-model'; r.effort = null; }],
  ['the Fable model', (r) => { r.model = 'claude-fable-1'; }],
  ['a guessed effort', (r) => { r.effort = { level: 'max', guess: true }; }],
];

test('words: views the terminal\'s core makes from edge readings say no "undefined", "null", "NaN" and no retired word', () => {
  const out: string[] = [];
  for (const [n, patch] of EDGES) {
    const { v, now } = coreView(patch);
    for (const width of [570, 2000]) for (const band of ['compact', 'full'] as const) {
      pictureWords(`core ${n} ${width} ${band}`, v as unknown as LookView, lookOptions({ ...defaultsFrom({}), band }, { width, now }), out);
    }
    if (v.respawn) badIn(`core ${n} respawn`, [v.respawn.label, v.respawn.iso], out);
    badIn(`core ${n} labels`, [v.model?.name, v.five.resetLabel, v.week?.resetLabel].filter((x) => x !== undefined && x !== null), out);
    badIn(`core ${n} effects`, S.inventoryEffects(v as never, { now }).flatMap((e) => [e.name, e.timer, ...(Array.isArray(e.tip) ? e.tip : [e.tip])]), out);
  }
  // the respawn labels themselves, today and another day
  const now = ms(NOW_S);
  badIn('whenLabel', [whenLabel(now + 3600_000, now, 120), whenLabel(now + 3 * 86400_000, now, 120), isoLabel(now, 0), isoLabel(now, -300)], out);
  const r = respawnOf(coreView((x) => { usage(x).rateLimits[0]!.percentUsed = 100; }).v, now, 120);
  assert.ok(r, 'a session used up has a respawn');
  assert.deepEqual(out, []);
});

test('words: the screens, the Options pages (every button, tip and reason) and the texture messages', () => {
  const out: string[] = [];
  // Options: every row's label, each value's label, the button as drawn with and without a pack, its tip, and why not
  const defs = S.optionDefaults();
  for (const [page, rows] of Object.entries(S.OPTION_PAGES)) {
    badIn(`title ${page}`, [S.OPTION_TITLES[page as keyof typeof S.OPTION_TITLES]], out);
    for (const r of rows) {
      badIn(`options ${page}.${r.key}`, [r.label, r.tip, ...r.values.map((v) => v.label), ...(r.group ? [r.group] : [])], out);
      for (const facts of [{ pack: true, probeToolRow: true, packLabel: '26.3', packCount: 211 }, { pack: false, probeToolRow: false }, {}]) {
        for (const v of r.values.length ? r.values : [{ value: undefined }]) {
          badIn(`options ${page}.${r.key} button`, [S.optionLabel(r, { ...defs, [r.key]: v.value }, facts)], out);
        }
      }
    }
  }
  for (const [k, n] of Object.entries(S.OPTION_NEEDS)) badIn(`needs ${k}`, [n.why, ...('short' in n && n.short ? [n.short] : [])], out);
  for (const key of OPTION_KEYS) for (const facts of [{ pack: false, probeToolRow: false }, {}]) for (const o of [defaultsFrom({}), { ...defaultsFrom({}), motion: 'still' as const, numbers: false, showHotbar: false }]) {
    const why = whyNot(o, key, facts);
    if (why !== null) badIn(`whyNot ${key}`, [why], out);
  }
  // the screens' own words
  for (const [tab, items] of Object.entries(S.CREATIVE_TABS)) badIn(`creative ${tab}`, [tab, ...items.flat()], out);
  badIn('statistics tabs', S.STAT_TABS, out);
  badIn('statistics', JSON.stringify(S.STATS).match(/"[^"]*"/g) ?? [], out);
  for (const [n, x] of Object.entries(SCREEN_DEMO.inventory)) {
    const fx = S.inventoryEffects(x.view, { now: x.opts.now, clock: x.opts.clock, ...(x.opts.moments ? { moments: x.opts.moments } : {}) });
    badIn(`inventory ${n}`, fx.flatMap((e) => [e.name, e.timer, ...(Array.isArray(e.tip) ? e.tip : [e.tip])]), out);
  }
  for (const s of [S.gameMenu(2), S.debug(2), S.scoreboard(2), S.creative(2)]) if (/NaN|undefined/.test(s)) out.push('a screen\'s source holds NaN or undefined');
  // the texture words
  badIn('textures', [TEX0.label, packLabel({ v: 2, sprites: {}, source: { label: '' } } as unknown as TexPack), packLabel({ v: 2, sprites: {}, source: { label: '26.3' } } as unknown as TexPack)], out);
  badIn('labelOf', ['C:/Users/x/AppData/Roaming/.minecraft/versions/26.3/26.3.jar', 'C:/games/minecraft', '', '/', 'D:/packs/textures'].map(labelOf), out);
  badIn('theme', Object.values(THEME).filter((v) => typeof v === 'string'), out);
  assert.deepEqual(out, []);
});

// ---------- the toasts: every line fits the game's toast (160 wide, 126 GUI px of text beside the icon) ----------
test('words: every toast line the events make measures 126 GUI px or less', () => {
  const T = T0;
  const v = (p: Record<string, unknown> = {}): ViewLike => ({
    week: { left: 80 }, level: 0, cache: { endedAt: T - 60_000, ttlS: 300 }, working: false, model: { name: 'Opus 4.1' }, reset: null,
    mark: { name: 'Rich Gold', color: '#e6a531' }, five: { left: 60, resetMs: T + 2 * 3600_000, resetLabel: '14:00' }, ...p,
  } as ViewLike);
  const facts = (finished: string[] = []) => ({ now: T, prevNow: T - 15_000, finished });
  const toasts = [
    ...eventsBetween(v(), v({ five: { left: 100, resetMs: null, resetLabel: null, refilled: true } }), ['refill'], facts(), EVENTS0).toasts,
    ...eventsBetween(v(), v({ level: 1 }), ['level'], facts(), EVENTS0).toasts,
    ...eventsBetween(v(), v({ reset: 'suggest' }), [], facts(), EVENTS0).toasts,
    ...eventsBetween(v(), v(), [], facts(['general-purpose: review the auth module']), EVENTS0).toasts,
    ...eventsBetween(v(), v(), [], facts(['WWWWWWWWWWWWWWWWWWWWWWWWW']), EVENTS0).toasts,
    ...eventsBetween(v(), v(), [], facts(Array.from({ length: 99 }, (_, i) => `h${i}`)), EVENTS0).toasts,
  ];
  assert.deepEqual(toasts.map((t) => t.title), ['Session refilled', 'Context compacted', 'Reset ready', 'Helper finished', 'Helper finished', 'Helpers finished'], 'every kind of toast is made');
  const wide = toasts.flatMap((t) => [t.title, t.text]).filter((l) => K.textWidth(l) > 126).map((l) => `"${l}" is ${K.textWidth(l)} px`);
  assert.deepEqual(wide, []);
});

// ---------- the string literals of the mod's code that can reach the screen ----------
function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) {
      if (n === 'node_modules' || n === 'types' || n === 'test') continue;
      out.push(...filesUnder(p));
    } else out.push(p);
  }
  return out;
}
/** A template's text with its ${...} parts taken out (nested braces and strings in them too). */
function textOf(l: string): string {
  let out = '';
  for (let i = 0; i < l.length; i++) {
    if (l[i] === '$' && l[i + 1] === '{') {
      let depth = 0;
      for (i++; i < l.length; i++) {
        if (l[i] === '{') depth++;
        else if (l[i] === '}' && --depth === 0) break;
      }
      out += ' ';
    } else out += l[i];
  }
  return out;
}
/** The string literals and template text of a source file (comments left out). */
function literals(src: string): string[] {
  const noComments = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
  return [...noComments.matchAll(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g)].map((m) => m[0].slice(1, -1));
}

test('words: no string literal the mod can show says a retired word, and no sentence in one says "undefined", "null" or "NaN"', () => {
  // core.js is the terminal's own bundle: its words reach the screen only through the view, checked above
  const files = [...filesUnder(path.join(DESK, 'hooks')), path.join(DESK, '.claude-plugin', 'plugin.json')]
    // make-colors.js is the plugin-authoring skill's, kept unchanged: its lines are for the mod's author (a colour key
    // the theme left undefined), checked by the look's own colour check, never shown in the app
    .filter((f) => /\.(ts|tsx|js|json)$/.test(f) && !f.endsWith('.d.ts') && !['core.js', 'hooks.json', 'make-colors.js'].includes(path.basename(f)));
  assert.ok(files.some((f) => f.endsWith('register.tsx')) && files.some((f) => f.endsWith('hud.js')) && files.some((f) => f.endsWith('plugin.json')), 'the scan sees the mod');
  const out: string[] = [];
  for (const f of files) {
    const where = path.relative(ROOT, f).split(path.sep).join('/');
    for (const l of literals(readFileSync(f, 'utf8'))) {
      const r = RETIRED.exec(l);
      if (r) out.push(`${where}: "${l.slice(0, 80)}" (${r[0]})`);
      // a sentence (words with spaces) that says one of the empty values; a bare 'undefined' is code (typeof)
      const text = textOf(l);
      if (/[A-Za-z]{2,} [A-Za-z]{2,}/.test(text) && EMPTY.test(text)) out.push(`${where}: "${l.slice(0, 80)}" (says ${EMPTY.exec(l)![0]})`);
    }
  }
  // the scan finds what it is for
  assert.ok(RETIRED.test('No cap') && !RETIRED.test('Phantoms circle'));
  assert.ok(!RETIRED.test('item/netherite_pickaxe') && !RETIRED.test('item.pickaxe-netherite'));
  assert.deepEqual(literals("const a = 'x' // 'phantom'\nconst b = `y ${z}`"), ['x', 'y ${z}']);
  assert.equal(textOf("timers: ${t.at === null ? 'none' : `in ${t.at} ms`} pending"), 'timers:   pending');
  assert.ok(EMPTY.test(textOf('the value is null here')));
  assert.deepEqual(out, []);
});
