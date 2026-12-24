// The size budget of every picture the mod draws: every demo state of the look (its own
// demo data, through the mod's own path: demo.ts demoView / demoOpts, options.ts lookOptions, look/hud.js hudSvg) at
// widths 570, 760 and 2000, in both bands, at 2x and 3x, with our drawings and with a made-up pack generated here,
// stays under 100,000 characters; every screen picture (look/screens.js: Game Menu, Inventory, the Options pages,
// Statistics, Debug, the scoreboard widget) stays under the Svg cap of 131,072. No game file is read: the pack is
// made up in code, from the importer's names only.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as K from '../desktop/hooks/look/kit.js';
import type { TexPack, TexSprite } from '../desktop/hooks/look/kit.js';
import { bandSize, hudSvg } from '../desktop/hooks/look/hud.js';
import type { HudOpts, LookView } from '../desktop/hooks/look/hud.js';
import * as S from '../desktop/hooks/look/screens.js';
import { SCREEN_DEMO } from '../desktop/hooks/look/demo.js';
import type { DemoEntry } from '../desktop/hooks/look/states.js';
import { defaultsFrom, lookOptions, seedPicks, textureChoices, type LookFacts, type Options } from '../desktop/hooks/options.ts';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DESK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'desktop');
// demo.ts imports the mod's types the plugin's way ('../types'), and the importer is plain JS with no types: both are
// loaded through a computed specifier, with the few types used here written out
type DemoOpts = { moments?: HudOpts['moments']; news?: { text: string; agoMs: number }; toast?: { title: string; text: string; icon: string; agoMs: number }; hidden?: boolean; scale?: 2 | 3 };
type DemoModule = {
  DEMOS: readonly string[];
  DEMO_ENTRIES: Readonly<Record<string, DemoEntry>>;
  demoView: (d: { name: string; t0: number }) => LookView | null;
  demoOpts: (d: { name: string; t0: number } | null, now: number) => DemoOpts;
};
const load = (rel: string): Promise<unknown> => import(pathToFileURL(path.join(DESK, rel)).href);
const { DEMOS, demoOpts, demoView } = (await load('hooks/demo.ts')) as DemoModule;
const { NAMES } = (await load('tools/textures/names.mjs')) as { NAMES: Record<string, { none?: boolean } | null> };
const { ALPHA } = (await load('tools/textures/pack.mjs')) as { ALPHA: string };

const PICTURE_MAX = 100_000;
/** Every combination is over ten thousand pictures (half an hour on a slow PC). An ordinary run draws one in seven, spread
 *  over the states and the options (seven divides none of the lists' lengths); HUNGERBAR_BUDGET=all draws them all, as
 *  before a release. */
const ALL = process.env.HUNGERBAR_BUDGET === 'all';
let turn = 0;
const skip = (): boolean => !ALL && turn++ % 7 !== 0;
const SCREEN_MAX = 131_072;
const T0 = Date.UTC(2026, 10, 16, 12, 0, 0);

/** The names look/world.js asks the pack for, at the sizes the game's pictures have (a texel each). */
const WORLD_SIZES: Record<string, [number, number]> = {
  'tile.goldBlock': [16, 16], 'tile.logBirch': [16, 16], 'tile.leavesBirch': [16, 16], 'tile.logSpruce': [16, 16], 'tile.leavesSpruce': [16, 16], 'tile.logCherry': [16, 16], 'tile.leavesCherry': [16, 16],
  'tile.nestFront': [16, 16], 'tile.poppy': [16, 16], 'tile.dandelion': [16, 16], 'tile.shortGrass': [16, 16], 'ent.bedSide': [32, 9], 'ent.steveFront': [16, 32], 'ent.steveSide': [8, 32],
  'ent.steveArm': [4, 12], 'ent.bee': [12, 10], 'ent.creeper': [8, 26], 'ent.phantomSide': [26, 14], 'ent.phantomFront': [45, 13], 'toast.tutorial': [160, 32], 'toast.mouse': [20, 20],
};
/** A made-up pack: every name the importer knows, each a small patterned sprite of random colours (one with 120
 *  colours, two characters a pixel), and a whole font. */
function madeUpPack(): TexPack {
  const size = (n: string): [number, number] => n.startsWith('item.') || n.startsWith('tile.') ? [16, 16] : /^(heart|food|air|armor|locator.dot|locator.bow)/.test(n) ? [9, 9]
    : /^(xp|boss)./.test(n) || n === 'locator.background' ? [182, 5] : n === 'hotbar.bar' ? [182, 22] : n === 'hotbar.selection' ? [24, 23] : n.startsWith('hotbar.') ? [29, 24]
      : n.startsWith('effect.') ? [24, 24] : n.startsWith('mob.') || n.startsWith('stat.') || n === 'slot.slot' ? [18, 18] : n === 'window.inventory' ? [176, 166] : n === 'window.creativeSearch' ? [195, 136]
        : n.startsWith('creative.tab') ? [26, 32] : n.startsWith('creative.') ? [12, 15] : n.startsWith('widget.sliderHandle') ? [8, 20] : n.startsWith('widget.') ? [200, 20] : n.startsWith('toast.') ? [160, 32]
          : n.startsWith('tooltip.') || n.startsWith('slot.') ? [24, 24] : n.startsWith('sky.') ? [32, 32] : n.startsWith('menu.') ? [16, 16] : [10, 8];
  const sprites: Record<string, TexSprite> = {};
  let seed = 7;
  const r = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  for (const [n, spec] of Object.entries(NAMES)) {
    if (spec && spec.none) continue;
    const [w, h] = size(n), many = n === 'item.glint';
    const ncol = many ? 120 : 4;
    const pal = Array.from({ length: ncol }, (_, i) => '#' + [r(), r(), r()].map((v) => Math.floor(v * 255).toString(16).padStart(2, '0')).join('') + (i === 3 ? '80' : 'ff'));
    const tok = (i: number) => (many ? ALPHA[Math.floor(i / ALPHA.length)]! + ALPHA[i % ALPHA.length]! : ALPHA[i]!);
    const rows = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => ((x + y) % 7 === 0 ? (many ? '..' : '.') : tok(Math.floor(((x >> 3) + (y >> 2)) % ncol)))).join(''));
    const s = { w, h, pal, rows, ...(many ? { cpp: 2 } : {}) } as TexSprite & Record<string, unknown>;
    if (/^(widget|tooltip|slot.highlight)/.test(n)) s.nine = { w, h, border: { l: 3, t: 3, r: 3, b: 3 }, stretch: n === 'tooltip.frame', srcW: w, srcH: h };
    sprites[n] = s;
  }
  // the world's sprites (look/world.js asks the pack for them by name), noisier than the rest: 16 colours scattered
  // pixel by pixel, a worst case for their cost
  for (const [n, [w, h]] of Object.entries(WORLD_SIZES)) {
    const pal = Array.from({ length: 16 }, () => '#' + [r(), r(), r()].map((v) => Math.floor(v * 255).toString(16).padStart(2, '0')).join('') + 'ff');
    sprites[n] = { w, h, pal, rows: Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => ((x * 7 + y * 3) % 11 === 0 ? '.' : ALPHA[Math.floor(r() * 16)]!)).join('')) } as TexSprite;
  }
  const glyphs: Record<string, { w: number; adv: number; rows: string[] }> = {};
  for (let c = 33; c < 127; c++) glyphs[String.fromCharCode(c)] = { w: 4, adv: 5, rows: ['1111', '1001', '1001', '1111', '1001', '1001', '1001', '0000'] };
  glyphs[' '] = { w: 3, adv: 4, rows: [] };
  return { v: 2, source: { label: 'made-up' }, sprites, font: { cell: 8, glyphs }, none: {} } as unknown as TexPack;
}

const PACK = madeUpPack();
const PACK_NAMES = Object.keys((PACK as unknown as { sprites: Record<string, unknown> }).sprites);

/** The texture sets: ours; the made-up pack with every piece from the pack; the made-up pack with the starting picks seeded
 *  (the menu backgrounds ours), as the mod applies them (textures.ts applyTextures). His picks change only the menu
 *  pieces, which the band draws only on the ban screen: the main matrix runs with them, the worst cases once, with the
 *  whole pack. */
const SETS: [string, TexPack | null, string[]][] = [
  ['ours', null, []],
  ['made-up pack', PACK, []],
  ['made-up pack, the starting picks', PACK, textureChoices(seedPicks(defaultsFrom({}), true), PACK_NAMES)],
];
// The person's own imported pack, when this PC has one (the run-time cache folder): read
// only, never copied. It is the real worst case; with none here the made-up pack stands in.
{
  const cache = process.env.HUNGERBAR_CACHE_DIR?.trim() || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'hungerbar');
  const found = [path.join(cache, 'textures', 'game.json')].find((p) => existsSync(p));
  if (found) {
    try {
      const real = JSON.parse(readFileSync(found, 'utf8').replace(/^﻿/, '')) as TexPack & { sprites?: Record<string, unknown> };
      if (real && real.sprites) {
        SETS.push(['the pack imported on this PC', real, []]);
        SETS.push(['the pack imported on this PC, the starting picks', real, textureChoices(seedPicks(defaultsFrom({}), true), Object.keys(real.sprites))]);
        // the same pack once the importer brings the world's pictures too (made-up ones here where it has none)
        const ps = (PACK as unknown as { sprites: Record<string, unknown> }).sprites;
        SETS.push(['the pack imported on this PC, with world pictures', { ...real, sprites: { ...Object.fromEntries(Object.keys(WORLD_SIZES).map((n) => [n, ps[n]])), ...real.sprites } } as TexPack, []]);
      }
    } catch {
      // an unreadable pack: the made-up one stands in
    }
  }
}

function withSet<T>(pack: TexPack | null, choices: string[], fn: () => T): T {
  K.useTextures(pack);
  K.useChoices(choices);
  try {
    return fn();
  } finally {
    K.useTextures(null);
    K.useChoices([]);
  }
}

/** The look's options for one band, as band.tsx makes them: the person's options, the demo's one-shots aged from its
 *  start, then the demo's F1 and its 3x. */
function bandOpts(o: Options, name: string, width: number, now: number): HudOpts {
  const d = demoOpts({ name, t0: now }, now);
  const facts: LookFacts = { width, now, mode: 'dark', moments: d.moments ?? {}, localMinutes: 12 * 60, idPrefix: 'hb-' };
  if (d.news) facts.news = d.news;
  if (d.toast) facts.toast = d.toast;
  const opts: HudOpts = lookOptions(o, facts);
  if (d.hidden) opts.hidden = true;
  return opts;
}

test('budget: the look\'s demo data is all there (every state the mod can show)', () => {
  assert.ok(DEMOS.length >= 50, `${DEMOS.length} demo states`);
  for (const n of DEMOS) assert.ok(demoView({ name: n, t0: T0 }), n);
});

for (const [setName, pack, choices] of SETS) {
  const bands = choices.length === 0;
  test(`budget: every demo state x 570 / 760 / 2000 x both bands x 2x and 3x stays under 100,000 characters (${setName})`, () => {
    const over: string[] = [];
    let runs = 0, max = 0, maxTag = '';
    withSet(pack, choices, () => {
      for (const name of DEMOS) for (const width of [570, 760, 2000]) for (const band of ['compact', 'full'] as const) for (const size of [2, 3] as const) {
        if (skip()) continue;
        const o: Options = { ...defaultsFrom({}), band, size };
        const view = demoView({ name, t0: T0 })!;
        const opts = bandOpts(o, name, width, T0);
        const pic = hudSvg(view, opts);
        runs++;
        const tag = `${name} ${width} ${band} ${size}x`;
        assert.equal(typeof pic.source, 'string', tag);
        assert.ok(pic.w > 0 && pic.h > 0, `${tag}: a size`);
        if (pic.source.length > max) { max = pic.source.length; maxTag = tag; }
        if (pic.source.length >= PICTURE_MAX) over.push(`${tag}: ${pic.source.length}`);
      }
    });
    if (ALL) assert.equal(runs, DEMOS.length * 12);
    else assert.ok(runs >= Math.floor((DEMOS.length * 12) / 7), `${runs} pictures`);
    assert.deepEqual(over, [], `largest ${max} (${maxTag})`);
  });

  // the world's band (look/world.js) at common widths: under 99,000 (the band's own limit), both bands at 2x
  test(`budget: every demo state x 570 / 760 / 1100 x both bands at 2x stays under 99,000 characters, the world drawn (${setName})`, () => {
    const over: string[] = [];
    let max = 0, maxTag = '';
    withSet(pack, choices, () => {
      for (const name of DEMOS) for (const width of [570, 760, 1100]) for (const band of ['compact', 'full'] as const) {
        if (skip()) continue;
        const pic = hudSvg(demoView({ name, t0: T0 })!, bandOpts({ ...defaultsFrom({}), band, size: 2 }, name, width, T0));
        const tag = `${name} ${width} ${band}`;
        if (pic.source.length > max) { max = pic.source.length; maxTag = tag; }
        if (pic.source.length >= 99_000) over.push(`${tag}: ${pic.source.length}`);
      }
    });
    assert.deepEqual(over, [], `largest ${max} (${maxTag})`);
  });

  if (bands) test(`budget: the worst cases (every ground, the light mode, the full band at 2000, a moment mid-way, F1) stay under 100,000 (${setName})`, () => {
    const over: string[] = [];
    withSet(pack, choices, () => {
      for (const name of DEMOS) for (const ground of ['world', 'dirt', 'plain'] as const) for (const mode of ['dark', 'light'] as const) {
        if (skip()) continue;
        const o: Options = { ...defaultsFrom({}), band: 'full', size: 2, ground };
        const view = demoView({ name, t0: T0 })!;
        const opts = { ...bandOpts(o, name, 2000, T0 + 700), mode };
        const pic = hudSvg(view, opts);
        if (pic.source.length >= PICTURE_MAX) over.push(`${name} ${ground} ${mode}: ${pic.source.length}`);
      }
      // every option the band reads, at its heaviest: Auto size at a wide window, numbers off, a fixed sky, the full moon
      for (const name of DEMOS) for (const skyTime of ['session', 'clock', 'noon', 'sunset', 'night'] as const) {
        if (skip()) continue;
        const o: Options = { ...defaultsFrom({}), size: 'auto', skyTime, moon: 'full', numbers: false };
        const pic = hudSvg(demoView({ name, t0: T0 })!, bandOpts(o, name, 2000, T0));
        if (pic.source.length >= PICTURE_MAX) over.push(`${name} sky ${skyTime}: ${pic.source.length}`);
      }
    });
    assert.deepEqual(over, []);
  });

  test(`budget: every screen picture stays under 131,072 characters (${setName})`, () => {
    const over: string[] = [];
    let runs = 0;
    withSet(pack, choices, () => {
      const fns: [string, () => string][] = [];
      for (const scale of [2, 3]) {
        for (const hover of ['Back to Game', 'Inventory', 'Statistics', 'Options...', 'Debug', '']) fns.push([`gameMenu ${scale} ${hover}`, () => S.gameMenu(scale, hover)]);
        for (const tab of Object.keys(S.CREATIVE_TABS)) for (const q of ['', 'e', 'zzz']) for (const hi of [-1, 0, 2]) fns.push([`creative ${scale} ${tab} "${q}" ${hi}`, () => S.creative(scale, tab, q, hi)]);
        for (const [n, x] of Object.entries(SCREEN_DEMO.inventory)) for (const h of [undefined, 0, 1]) fns.push([`inventory ${scale} ${n} ${h}`, () => S.creative(scale, 'Commands', '', 2, { effects: S.inventoryEffects(x.view, { now: x.opts.now, clock: x.opts.clock, ...(x.opts.moments ? { moments: x.opts.moments } : {}) }), ...(h === undefined ? {} : { hoverEffect: h }) })]);
        for (const t of S.STAT_TABS) for (const c of [undefined, 0, 1, 2]) fns.push([`statistics ${scale} ${t} ${c}`, () => S.statistics(scale, t, { ...(c === undefined ? {} : { hoverColumn: c }), hoverTab: 'Mobs' })]);
        fns.push([`debug ${scale}`, () => S.debug(scale)]);
        // the corner widget: its rows as sites/widget.tsx scoreRows makes them (one to five rows, big figures)
        for (const rows of [[['Session', 62], ['Week', 93], ['Context', 41], ['Cost', 43]], [['Prompts', 0]], [['Session', 0], ['Week', 100], ['Context', 100], ['Cost', 123456]], [['Week', 5]]] as [string, number][][]) {
          fns.push([`scoreboard ${scale} ${rows.length}`, () => S.scoreboard(scale, rows)]);
        }
        for (const p of Object.keys(S.OPTION_PAGES) as (keyof typeof S.OPTION_PAGES)[]) for (const facts of [{ pack: true, probeToolRow: true, packLabel: '26.3', packCount: 211 }, { pack: false, probeToolRow: false }]) {
          for (const hover of [null, ...S.OPTION_PAGES[p].map((r) => r.key), 'reset', 'done']) for (const part of ['all', 'header'] as const) {
            if (part === 'header' && hover) continue;
            for (const values of [S.optionDefaults(), { ...S.optionDefaults(), motion: 'still', numbers: false, textureSet: 'mine' }]) {
              fns.push([`options ${scale} ${p} ${hover} pack:${facts.pack} ${part}`, () => S.OPTION_SCREENS[p](scale, { facts, values, ...(hover ? { hover } : {}), ...(part === 'header' ? { part } : {}) })]);
            }
          }
        }
      }
      for (const [n, fn] of fns) {
        if (skip()) continue;
        const s = fn();
        runs++;
        assert.equal(typeof s, 'string', n);
        assert.ok(s.startsWith('<svg'), `${n}: a picture`);
        if (s.length >= SCREEN_MAX) over.push(`${n}: ${s.length}`);
      }
    });
    assert.ok(runs > (ALL ? 500 : 70), `${runs} screens drawn`);
    assert.deepEqual(over, []);
  });
}

test('budget: the made-up pack really draws (the Game code path runs, not our drawings again)', () => {
  const name = DEMOS[0]!;
  const view = demoView({ name, t0: T0 })!;
  const opts = bandOpts(defaultsFrom({}), name, 760, T0);
  const ours = withSet(null, [], () => hudSvg(view, opts).source);
  const game = withSet(PACK, [], () => hudSvg(view, opts).source);
  assert.notEqual(ours, game);
  assert.equal(K.textureSet(), 'mine', 'the set is put back after each check');
});

// ---------- zones and the forced tooltip (opts.tip: the shell names the zone the pointer is over) ----------
/** The picture's band size in GUI px, from its viewBox. */
function bandOf(source: string): { W: number; H: number } {
  const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(source);
  assert.ok(vb, 'a viewBox');
  return { W: Number(vb[1]), H: Number(vb[2]) };
}
/** The tooltip a zone shows: its own, or for the level and the context figure the experience bar's (one tooltip for all three). */
const tipOf = (tips: NonNullable<ReturnType<typeof hudSvg>['tips']>, id: string) => tips.find((t) => t.id === id) ?? (id === 'level' || id === 'context' ? tips.find((t) => t.id === 'xp') : undefined);

test('budget: every zone id\'s forced tooltip is the only one shown, inside the band, ends on its source line; a zone with no tooltip, or an unknown id, changes nothing (ours and a made-up pack)', () => {
  const out: string[] = [];
  let forced = 0;
  for (const [setName, pack] of [['ours', null], ['made-up pack', PACK]] as const) withSet(pack, [], () => {
    for (const name of DEMOS) for (const [width, band, size] of [[570, 'compact', 2], [760, 'compact', 2], [570, 'full', 2], [760, 'full', 3]] as const) {
      if (skip()) continue;
      const view = demoView({ name, t0: T0 })!;
      const opts = bandOpts({ ...defaultsFrom({}), band, size }, name, width, T0);
      const tag = `[${setName}] ${name} ${width} ${band} ${size}x`;
      const base = hudSvg(view, opts);
      const { W, H } = bandOf(base.source);
      if ((base.tips ?? []).some((t) => t.shown)) out.push(`${tag}: a tooltip shown with no opts.tip`);
      if (hudSvg(view, { ...opts, tip: 'no-such-zone' }).source !== base.source) out.push(`${tag}: an unknown id changed the picture`);
      const ids = base.zones.map((z) => z.id);
      if (new Set(ids).size !== ids.length) out.push(`${tag}: a zone id twice`);
      for (const z of base.zones) {
        const id = z.id;
        if (!/^(hearts|food|xp|level|context|bubbles|boss(:\d+)?|git|pr|terrain|spawn|offhand|cell:[0-8]|effect:\d+|plate:\d+)$/.test(id)) out.push(`${tag}: unknown zone id ${id}`);
        // (the terrain's zone reaches 4 px over the Compact band's top edge, where nothing is)
        if (z.x < 0 || z.y < (id === 'terrain' ? -4 : 0) || z.w <= 0 || z.h <= 0 || z.x + z.w > base.w || z.y + z.h > base.h) out.push(`${tag}: zone ${id} outside the picture`);
        if (pack && skip()) continue;
        const pic = hudSvg(view, { ...opts, tip: id });
        // the made-up pack is random dots, whose paths fill the limit: with a tooltip on top the least important pieces
        // step back (look/hud.js, the budget's steps), so only its size is held here; ours never has to
        if (pack && pic.held.join() !== base.held.join()) { if (pic.source.length >= PICTURE_MAX) out.push(`${tag}: ${id}: ${pic.source.length}`); continue; }
        const own = tipOf(base.tips ?? [], id);
        const shown = (pic.tips ?? []).filter((t) => t.shown);
        if (!own) {
          if (pic.source !== base.source) out.push(`${tag}: ${id} has no tooltip but the picture changed`);
          continue;
        }
        forced++;
        if (shown.length !== 1) { out.push(`${tag}: ${id}: ${shown.length} tooltips shown`); continue; }
        const t = shown[0]!;
        if (t.id !== own.id) out.push(`${tag}: ${id}: the tooltip of ${t.id} is shown`);
        if ((pic.source.match(/ style="opacity:1" transform=/g) ?? []).length !== 1) out.push(`${tag}: ${id}: not exactly one visible tooltip in the source`);
        if (t.x < 0 || t.y < 0 || t.x + t.w > W || t.y + t.h > H) out.push(`${tag}: ${id}: tooltip at ${t.x},${t.y} ${t.w}x${t.h} in ${W}x${H}`);
        // (the New Year bar has no reading: its last line names its option)
        if (!/\bfrom\b/i.test(t.last) && t.last !== 'Special days') out.push(`${tag}: ${id}: last line "${t.last}" is not a source line`);
        if ((id.startsWith('cell:') || id === 'offhand') && !/-hov" style="opacity:1"/.test(pic.source)) out.push(`${tag}: ${id}: no slot highlight`);
        if (JSON.stringify(pic.zones) !== JSON.stringify(base.zones)) out.push(`${tag}: ${id}: the zones moved`);
      }
    }
  });
  assert.ok(forced > (ALL ? 2000 : 250), `${forced} forced tooltips checked`);
  assert.deepEqual(out, []);
});

test('budget: the zones cover what they name (an ordinary band, 570 and 760, 2x)', () => {
  // GUI px: the hotbar is 182 wide and centred at hx, its items 20 apart from hx + 3 (a cell's zone is the 20 px slot
  // around its 16 px item); the hearts start at hx and the food ends at hx + 182 (the numbers off)
  for (const width of [570, 760]) {
    const view = demoView({ name: 'normal', t0: T0 })!;
    const pic = hudSvg(view, { ...bandOpts(defaultsFrom({}), 'normal', width, T0), figures: false });
    const W = Math.floor(width / 2), H = pic.h / 2, hx = Math.floor((W - 182) / 2), hy = H - 22;
    const z = (id: string) => pic.zones.find((q) => q.id === id);
    for (let i = 0; i < 9; i++) assert.deepEqual(z('cell:' + i), { id: 'cell:' + i, x: (hx + 1 + i * 20) * 2, y: (hy + 1) * 2, w: 40, h: 40 }, `cell ${i} at ${width}`);
    assert.equal(z('hearts')!.x, hx * 2);
    assert.equal(z('food')!.x + z('food')!.w, (hx + 182) * 2);
    assert.deepEqual([z('xp')!.x, z('xp')!.w], [hx * 2, 364]);
    assert.ok(z('level'), 'the level (2 compactions) is drawn and can be pointed at');
    assert.equal(z('context'), undefined, 'the numbers off: no context figure to point at');
    // the numbers on (the level spot shows the compactions): the context figure beside the hotbar is a zone of its own,
    // and pointing at it shows the experience bar's tooltip
    const onOpts = { ...bandOpts({ ...defaultsFrom({}), numbers: true }, 'normal', width, T0), figures: true };
    const c = hudSvg(view, onOpts).zones.find((q) => q.id === 'context');
    assert.ok(c && c.y >= (hy + 1) * 2 && c.y + c.h <= (hy + 21) * 2, `the context zone sits on the hotbar's row at ${width}: ${JSON.stringify(c)}`);
    const shown = (hudSvg(view, { ...onOpts, tip: 'context' }).tips ?? []).filter((t) => t.shown);
    assert.equal(shown.length, 1, 'one tooltip for the context figure');
    assert.equal(shown[0]!.id, 'xp', 'it is the experience bar\'s');
    assert.ok(shown[0]!.lines.some((l) => /% used/.test(l)), JSON.stringify(shown[0]!.lines));
  }
});

test('budget: a forced tooltip never covers the part it describes, and stays in the band: one real band, normal and busy at 570, 760 and 1100, Compact and Full at 2x (3x at 1100), the numbers on and off, every zone (D8)', () => {
  const out: string[] = [];
  let runs = 0;
  const fable = demoView({ name: 'fable', t0: T0 })!;
  // a real band: Fable in use, no 5-hour limit, the week at 25%, context 87%, two compactions
  const noLimit = { ...fable, five: { left: 100, resetMs: null, resetLabel: null, ultra: true }, week: { left: 25, resetLabel: 'SUN' }, fable: { left: 96, resetLabel: 'SUN' },
    ctx: { pct: 87, tokens: '870k', window: '1.0M', auto: 92 }, prompts: 51, cost: 514, extra: null, reset: null, agents: 0, working: false,
    git: { ...fable.git, files: 135, branch: 'main', added: 1481, removed: 345, tree: 'changes' } } as unknown as LookView;
  const views: [string, LookView, string][] = [['no limit', noLimit, 'fable'], ['normal', demoView({ name: 'normal', t0: T0 })!, 'normal'], ['busy', demoView({ name: 'busy', t0: T0 })!, 'busy']];
  for (const [tag0, view, demo] of views) for (const width of [570, 760, 1100]) for (const [band, size] of [['compact', 2], ['full', 2], ...(width === 1100 ? [['compact', 3], ['full', 3]] : [])] as ['compact' | 'full', 2 | 3][]) for (const numbers of [false, true]) {
    const opts = bandOpts({ ...defaultsFrom({}), band, size, numbers }, demo, width, T0);
    const base = hudSvg(view, opts);
    const { W, H } = bandOf(base.source), s = base.w / W;
    for (const z of base.zones) {
      const t = (hudSvg(view, { ...opts, tip: z.id }).tips ?? []).find((q) => q.shown);
      if (!t) continue;
      runs++;
      const tag = `${tag0} ${width} ${band} ${size}x numbers ${numbers ? 'on' : 'off'} ${z.id}`;
      const zx = z.x / s, zy = z.y / s, zw = z.w / s, zh = z.h / s;
      if (t.x < zx + zw && zx < t.x + t.w && t.y < zy + zh && zy < t.y + t.h) out.push(`${tag}: tooltip ${t.x},${t.y} ${t.w}x${t.h} covers its zone ${zx},${zy} ${zw}x${zh}`);
      if (t.x < 0 || t.y < 0 || t.x + t.w > W || t.y + t.h > H) out.push(`${tag}: tooltip outside the band`);
      if (!/\bfrom\b/i.test(t.last)) out.push(`${tag}: last line "${t.last}" is not a source line`);
    }
  }
  assert.ok(runs > 300, `${runs} forced tooltips checked`);
  assert.deepEqual(out, []);
});

for (const [setName, pack, choices] of SETS) test(`budget: every demo state with each zone's tooltip forced stays under 99,000 characters at 570 (busy and effects all in both bands), and with our own drawings the tooltip costs at most the sky's clouds and stars (${setName})`, () => {
  const over: string[] = [];
  let runs = 0;
  withSet(pack, choices, () => {
    for (const name of DEMOS) for (const band of (['busy', 'effects all'].includes(name) ? ['compact', 'full'] : ['compact']) as ('compact' | 'full')[]) {
      const view = demoView({ name, t0: T0 })!;
      const opts = bandOpts({ ...defaultsFrom({}), band, size: 2 }, name, 570, T0);
      const base = hudSvg(view, opts);
      for (const z of base.zones) {
        if (skip()) continue;
        const pic = hudSvg(view, { ...opts, tip: z.id });
        runs++;
        if (pic.source.length >= 99_000) over.push(`${name} ${band} ${z.id}: ${pic.source.length}`);
        // (with a pack a crowded picture near the limit draws more of the sky our way, or fewer effects, while a tooltip shows)
        if (pack) continue;
        const extra = pic.held.filter((h) => !base.held.includes(h) && h !== 'sky.clouds' && h !== 'sky.stars');
        if (extra.length) over.push(`${name} ${band} ${z.id}: also held ${extra.join(', ')}`);
        if (pic.fxShown !== base.fxShown) over.push(`${name} ${band} ${z.id}: an effect was cut for it`);
      }
    }
  });
  assert.ok(runs > (ALL ? 500 : 70), `${runs} pictures`);
  assert.deepEqual(over, []);
});

test('budget: a boss bar grows the band by 8 GUI px at most (Compact, Full at 2x and 3x), and 8 more for a second', () => {
  for (const band of ['compact', 'full'] as const) for (const scale of [2, 3]) {
    const H0 = bandSize(760, scale, false, band).H, H1 = bandSize(760, scale, 1, band).H, H2 = bandSize(760, scale, 2, band).H;
    assert.ok(H1 >= H0 && H1 - H0 <= 8, `${band} ${scale}x: ${H0} -> ${H1}`);
    assert.ok(H2 > H1 && H2 - H1 <= 8, `${band} ${scale}x, two bars: ${H1} -> ${H2}`);
  }
  // Fable in use: its bar shows (Boss bar: Always, the default), at the top, with a clear gap over the bubble row
  const pic = hudSvg(demoView({ name: 'fable', t0: T0 })!, bandOpts(defaultsFrom({}), 'fable', 760, T0));
  const boss = pic.zones.find((z) => z.id === 'boss'), bub = pic.zones.find((z) => z.id === 'bubbles');
  assert.ok(boss && bub, 'the bar and the bubbles');
  assert.ok(boss.y <= 4, 'the bar is at the top');
  assert.ok(bub.y - (boss.y + boss.h) >= 6, `a gap of ${(bub.y - (boss.y + boss.h)) / 2} GUI px over the bubbles`);
});

test('budget: no tooltip in any demo state leaves the band, in height or in width (Compact and Full, with and without a boss bar, 570 and 760, 2x and 3x)', () => {
  const out: string[] = [];
  let tips = 0;
  for (const name of DEMOS) for (const width of [570, 760]) for (const band of ['compact', 'full'] as const) for (const size of [2, 3] as const) for (const bossBar of [false, true]) {
    if (skip()) continue;
    const base = demoView({ name, t0: T0 })!;
    // a spend limit always draws a boss bar, so every state is also checked in the taller band
    const view = (bossBar ? { ...base, spend: { left: 40, resetLabel: 'MON' } } : base) as LookView;
    const pic = hudSvg(view, bandOpts({ ...defaultsFrom({}), band, size }, name, width, T0));
    const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(pic.source);
    assert.ok(vb, `${name}: a viewBox`);
    const W = Number(vb[1]), H = Number(vb[2]);
    for (const t of pic.tips ?? []) {
      tips++;
      if (t.y < 0 || t.y + t.h > H) out.push(`${name} ${width} ${band} ${size}x${bossBar ? ' boss' : ''}: "${t.last}" at ${t.y}, ${t.h} tall in ${H}`);
      if (t.x < 0 || t.x + t.w > W) out.push(`${name} ${width} ${band} ${size}x${bossBar ? ' boss' : ''}: "${t.lines[0]}" at x ${t.x}, ${t.w} wide in ${W}`);
    }
  }
  assert.ok(tips > (ALL ? 1000 : 150), `${tips} tooltips checked`);
  assert.deepEqual(out, []);
});
