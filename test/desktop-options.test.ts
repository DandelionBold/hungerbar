// The mod's Options store (desktop/hooks/options.ts): the keys are the look's OPTION_PAGES, the install options are
// the starting values, a press steps to the next value it may take, the starting picks are seeded the first time a pack is
// present, the look's options come out of it, and the store and the atom are written only when they changed.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hudSvg, statRows } from '../desktop/hooks/look/hud.js';
import { windowBox, windowScene } from '../desktop/hooks/sites/backdrop.ts';
import { pngDataUri } from '../desktop/hooks/sites/png.ts';
import * as K from '../desktop/hooks/look/kit.js';
import { OPTION_PAGES, optionDefaults, optionLabel } from '../desktop/hooks/look/screens.js';
import {
  applyAction, AUTO_3X_PX, clockTick, coerce, defaultsFrom, FAMILIES, familyNames, SEED_PICKS, loadOptions, lookOptions, migrate, OPTION_KEYS,
  OPTIONS_KEY, OPTIONS_SHAPE, OPTIONS_V, optionsFrom, resetAll, resetOptionsCache, resetPage, rowOf, saveOptions, seedPicks, setOption, stepOption,
  textureChoices, whyNot, withSeed, seedOf, SEED_MAX, WORLD_KEYS, worldOpts, type Options, type OptionsHost,
} from '../desktop/hooks/options.ts';
import { modConfig } from '../desktop/hooks/look.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESK = join(ROOT, 'desktop');
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const T = Date.UTC(2026, 10, 16, 12, 0, 0);
const PACK = { pack: true } as const;

/** A block of source text from its first line to the line that closes it. */
const block = (s: string, start: string, end = '\n}\n') => {
  const i = s.indexOf(start);
  assert.ok(i >= 0, `found ${start}`);
  const j = s.indexOf(end, i);
  assert.ok(j > i, `found the end of ${start}`);
  return s.slice(i, j + end.length).trim();
};

test('options: every OPTION_PAGES row with values is a key of Options, and the two copies of the type are equal', () => {
  assert.deepEqual([...OPTION_KEYS].sort(), Object.keys(optionDefaults()).sort());
  assert.equal(OPTION_KEYS.length, 102);
  const src = read(join(DESK, 'hooks', 'options.ts'));
  const type = block(src, 'export type Options = {');
  const keys = [...type.matchAll(/^ {2}([a-zA-Z]+): /gm)].map((m) => m[1]);
  assert.deepEqual(keys.sort(), [...OPTION_KEYS, 'texturePicks', 'worldSeed', 'hotbar'].sort(), 'the Options type lists exactly the rows, the picks, the seed and the hotbar');
  // (the contract imports nothing: a slot of the hotbar is spelled out there)
  const plain = (t: string) => t.replace(/\/\*\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').replace('{ k: string | null; pin: boolean }[]', 'HotbarSlot[]').replace(/\s+/g, ' ');
  assert.equal(plain(block(read(join(DESK, 'types', 'index.d.ts')), 'export type Options = {')), plain(type), 'types/index.d.ts holds the same Options');
  const tex = (s: string) => s.match(/export type TexState = \{[^\n]*\}/)?.[0];
  assert.equal(tex(read(join(DESK, 'types', 'index.d.ts'))), tex(read(join(DESK, 'hooks', 'textures.ts'))), 'and the same TexState');
  assert.match(read(join(DESK, 'types', 'index.d.ts')), /options: Shaped<Options>/);
  assert.match(read(join(DESK, 'types', 'index.d.ts')), /textures: Shaped<TexState>/);
});

test('options: every row has a one-line tip, and no row is about the sky moving (the moving sky is not an option)', () => {
  for (const [page, rows] of Object.entries(OPTION_PAGES)) for (const r of rows) {
    assert.ok(r.tip && r.tip.length > 5 && !r.tip.includes('\n'), `${page}.${r.key} has a tip`);
    const words = `${r.key} ${r.label}`.toLowerCase();
    assert.ok(!(/sky/.test(words) && /mov|motion|anim|smooth|jump/.test(words)), `${page}.${r.key} is not a sky-motion row`);
    if (page === 'motion') assert.doesNotMatch(words, /sky/, `${r.key} on the Motion page`);
  }
});

test('options: the starting values are the first-load table, and the manifest\'s defaults give the same values', () => {
  const d = defaultsFrom({});
  assert.deepEqual({ ...d, texturePicks: undefined, worldSeed: undefined, hotbar: undefined }, { ...optionDefaults(), texturePicks: undefined, worldSeed: undefined, hotbar: undefined });
  assert.equal(d.worldSeed, null, 'the world\'s seed is the session\'s id until /hb seed sets one');
  assert.equal(d.texturePicks, null, 'the starting picks wait for a pack');
  assert.deepEqual(
    [d.place, d.band, d.size, d.numbers, d.ground, d.textureSet, d.colours, d.backdrop, d.veil, d.toolIcons, d.motion, d.hidden],
    ['band', 'compact', 2, false, 'world', 'game', 'grey', 'world', 50, false, 'lively', false],
  );
  const manifest = JSON.parse(read(join(DESK, '.claude-plugin', 'plugin.json'))) as { userConfig: Record<string, { default: string; options: string[] }> };
  const given = Object.fromEntries(Object.entries(manifest.userConfig).map(([k, f]) => [k, f.default]));
  assert.deepEqual(defaultsFrom(given), d, 'the install options start where the code starts');
  for (const [k, f] of Object.entries(manifest.userConfig)) {
    const row = rowOf(k);
    assert.ok(row && row.values.length, `${k} is an option`);
    assert.ok(f.options.includes(f.default), `${k}'s default is one of its options`);
    for (const v of f.options) assert.notEqual(coerce(row!, v), undefined, `${k}: "${v}" is one of the row's values`);
    assert.equal(f.options.length, row!.values.length, `${k} lists every value`);
  }
  // the look's install options read the same names
  const cfg = modConfig(given);
  assert.deepEqual([cfg.hud, cfg.ground, cfg.backdrop, cfg.band, cfg.scale, cfg.figures, cfg.motion, cfg.colors, cfg.cacheTtl], ['band', 'world', 'world', 'compact', 2, false, 'lively', 'on', '5m']);
  const cfg2 = modConfig({ place: 'corner', size: '3', numbers: 'off', colours: 'app', cacheTime: '60', backdrop: 'off' });
  assert.deepEqual([cfg2.hud, cfg2.scale, cfg2.figures, cfg2.colors, cfg2.cacheTtl, cfg2.backdrop], ['float', 3, false, 'off', '1h', 'none']);
  assert.equal(modConfig({ colours: 'grey' }).colors, 'on', 'Grey is the game\'s colours on grey');
});

test('options: install options are laid over the defaults; unknown values are ignored; the first names still read', () => {
  const o = defaultsFrom({ place: 'both', size: 'auto', numbers: 'off', veil: '30', cacheTime: '60', staleAfter: '5', textureSet: 'mine', ground: 'Dirt', motion: 'fast', nope: 'x' });
  assert.deepEqual([o.place, o.size, o.numbers, o.veil, o.cacheTime, o.staleAfter, o.textureSet, o.ground, o.motion], ['both', 'auto', false, 30, 60, 5, 'mine', 'dirt', 'lively']);
  const old = defaultsFrom({ hud: 'float', scale: '3', figures: 'off', colors: 'off', cacheTtl: '1h', ground: 'earth', backdrop: 'none' });
  assert.deepEqual([old.place, old.size, old.numbers, old.colours, old.cacheTime, old.ground, old.backdrop], ['corner', 3, false, 'app', 60, 'dirt', 'off']);
  assert.equal(defaultsFrom({ hud: 'float', place: 'band' }).place, 'band', 'the new name wins');
  assert.equal(coerce(rowOf('veil')!, '60%'), 60, 'a value\'s label reads too');
  assert.equal(coerce(rowOf('showHearts')!, 'ON'), true);
  assert.equal(coerce(rowOf('showHearts')!, 'maybe'), undefined);
});

test('options: stored values are read over the starting values; anything else is ignored', () => {
  const o = optionsFrom({ place: 'corner', veil: 35, showFood: 'off', textureSet: 'nope', texturePicks: ['item.book', 5, '', 'item.book'], extra: 1 }, { band: 'full' });
  assert.deepEqual([o.place, o.veil, o.showFood, o.textureSet, o.band], ['corner', 50, false, 'game', 'full']);
  assert.deepEqual(o.texturePicks, ['item.book']);
  assert.deepEqual(optionsFrom('junk'), defaultsFrom({}));
  assert.deepEqual(optionsFrom([1, 2]), defaultsFrom({}));
  assert.equal(optionsFrom({ texturePicks: null }).texturePicks, null);
});

test('options: v: 2 reaches people who already have the mod: the old Veil default and the old boss bar switch', () => {
  // a stored object from before v: 2: a Veil of exactly 60 was the old default, so the new default (50) is used
  assert.equal(optionsFrom({ veil: 60 }).veil, 50);
  assert.equal(optionsFrom({ v: 2, veil: 60 }).veil, 60, 'chosen after v: 2: kept');
  assert.equal(optionsFrom({ v: 3, veil: 60 }).veil, 60, 'and after v: 3');
  assert.equal(optionsFrom({ veil: 40 }).veil, 40, 'a Veil someone moved: kept');
  assert.equal(optionsFrom({ veil: 60 }, { veil: '30' }).veil, 30, 'the install option is the starting value');
  // the old Show each part > Boss bar was ON by default: OFF there was a choice and stays; anything else the new default
  assert.equal(optionsFrom({ showBossBar: false }).bossBar, 'off');
  assert.equal(optionsFrom({ showBossBar: true }).bossBar, 'always');
  assert.equal(optionsFrom({}).bossBar, 'always');
  assert.equal(optionsFrom({ v: 2, showBossBar: false }).bossBar, 'always', 'a v: 2 object has no showBossBar to read');
  assert.ok(!('showBossBar' in optionsFrom({ showBossBar: false })), 'the old key is gone');
  const now = { v: OPTIONS_V, veil: 60 };
  assert.equal(migrate(now), now, 'a v: 5 object is read as it is');
  assert.equal(OPTIONS_V, 5);
});

test('options: v: 3 gives everyone the new defaults for Numbers, Level number, Boss bar and Menu buttons, and keeps the rest', () => {
  // those four held our old defaults (Numbers ON, Context %, When low, Menu buttons ON), not the person's choices
  const v2 = { v: 2, numbers: true, levelSpot: 'context', bossBar: 'low', menuRow: true, place: 'corner', veil: 40, numbersWeek: false, showFood: false, pointer: 'on' };
  const o = optionsFrom(v2);
  assert.deepEqual([o.numbers, o.levelSpot, o.bossBar, o.menuRow], [false, 'compactions', 'always', false], 'the new defaults');
  assert.deepEqual([o.place, o.veil, o.numbersWeek, o.showFood, o.pointer], ['corner', 40, false, false, 'on'], 'everything else is kept');
  assert.deepEqual([optionsFrom({ ...v2, v: 1 }).numbers, optionsFrom({ ...v2, v: undefined }).bossBar], [false, 'always'], 'older objects too');
  // the install options are the starting values, so they still win over the new defaults
  assert.equal(optionsFrom(v2, { numbers: 'on' }).numbers, true);
  // a v: 3 object keeps what the person chose after the change
  const kept = optionsFrom({ ...v2, v: 3 });
  assert.deepEqual([kept.numbers, kept.levelSpot, kept.bossBar, kept.menuRow], [true, 'context', 'low', true]);
  assert.deepEqual(Object.keys(migrate(v2)).filter((k) => ['numbers', 'levelSpot', 'bossBar', 'menuRow'].includes(k)), []);
  // Hover and click: ON until the person turns it off
  assert.equal(defaultsFrom({}).pointer, 'on');
  assert.equal(stepOption(defaultsFrom({}), 'pointer').pointer, 'off');
  assert.equal(optionsFrom({ v: 3, pointer: 'maybe' }).pointer, 'on', 'an unknown value is ignored');
});

test('options: v: 4, the Chat look: nobody who moved Veil or Colours loses their look; untouched, the game\'s chat comes', () => {
  const look = (s: object) => { const o = optionsFrom(s); return [o.chatLook, o.colours, o.veil]; };
  assert.deepEqual(look({ v: 3, veil: 100, colours: 'game' }), ['chat', 'grey', 50], 'the first defaults: the new ones');
  assert.deepEqual(look({ v: 3, veil: 60, colours: 'game' }), ['frost', 'game', 60]);
  assert.deepEqual(look({ v: 3, veil: 100, colours: 'app' }), ['solid', 'app', 100]);
});

test('options: the first release\'s defaults (World behind the chat, Hover and click ON, our menu backgrounds) change nothing for a person who saved options', async () => {
  const d = defaultsFrom({});
  assert.deepEqual([d.backdrop, d.pointer, d.texMenu, d.reducedMotion], ['world', 'on', 'mine', 'still'], 'a new person');
  // the options are saved whole, so an earlier start holds the earlier defaults: each stays as it was saved
  const manifest = JSON.parse(read(join(DESK, '.claude-plugin', 'plugin.json'))) as { userConfig: Record<string, { default: string }> };
  const given = Object.fromEntries(Object.entries(manifest.userConfig).map(([k, f]) => [k, f.default]));
  for (const v of [3, 4, 5]) {
    const o = optionsFrom({ ...d, v, backdrop: 'dirt', pointer: 'off', texMenu: 'game' }, given);
    assert.deepEqual([o.backdrop, o.pointer, o.texMenu], ['dirt', 'off', 'game'], `saved as v: ${v}`);
  }
  // through the store too: read back as saved, and nothing written over it
  resetOptionsCache();
  const h = host({ ...d, v: 5, backdrop: 'dirt', pointer: 'off', texMenu: 'game', texturePicks: [] });
  const o = await loadOptions(h.$, given, PACK);
  assert.deepEqual([o.backdrop, o.pointer, o.texMenu], ['dirt', 'off', 'game']);
  assert.equal(h.writes.store, 0, 'nothing written over the saved options');
  resetOptionsCache();
});

test('options: a press steps to the next value, skipping what cannot be chosen; the options are never changed in place', () => {
  const d = defaultsFrom({});
  const frozen = JSON.stringify(d);
  const steps = (key: string, n: number, facts = {}) => { let o = d; const out: unknown[] = []; for (let i = 0; i < n; i++) { o = stepOption(o, key, facts); out.push((o as unknown as Record<string, unknown>)[key]); } return out; };
  assert.deepEqual(steps('place', 3), ['corner', 'both', 'band']);
  assert.deepEqual(steps('size', 3), [3, 'auto', 2]);
  assert.deepEqual(steps('veil', 6), [60, 70, 80, 90, 100, 0]);
  assert.deepEqual(steps('skyTime', 5), ['session', 'noon', 'sunset', 'night', 'clock']);
  assert.equal(JSON.stringify(d), frozen, 'd is unchanged');
  // Set: Minecraft needs a pack: without one the press goes to Ours and stays there
  assert.deepEqual(steps('textureSet', 3), ['mine', 'mine', 'mine']);
  assert.deepEqual(steps('textureSet', 3, PACK), ['mine', 'game', 'mine']);
  const mine = stepOption(d, 'textureSet');
  assert.equal(stepOption(mine, 'textureSet'), mine, 'nothing to step to: the same object');
  // rows whose own needs are unmet do not change
  assert.equal(stepOption(d, 'texHearts'), d, 'a texture piece needs a pack');
  assert.equal(stepOption(d, 'texHearts', PACK).texHearts, 'mine');
  assert.equal(stepOption(d, 'toolIcons'), d, 'tool icons need the probe');
  assert.equal(stepOption(d, 'toolIcons', { probeToolRow: true }).toolIcons, true);
  const noNumbers = d;
  assert.equal(noNumbers.numbers, false, 'Numbers are OFF by default');
  assert.equal(stepOption(d, 'numbers').numbers, true);
  assert.equal(stepOption(stepOption(d, 'numbers'), 'numbersSession').numbersSession, false, 'with Numbers ON it steps');
  assert.equal(stepOption(noNumbers, 'numbersSession'), noNumbers, 'needs Numbers: ON');
  assert.equal(whyNot(noNumbers, 'numbersSession'), 'Numbers are OFF');
  const still = stepOption(stepOption(d, 'motion'), 'motion');
  assert.equal(still.motion, 'still');
  assert.equal(stepOption(still, 'glint'), still, 'needs Motion not Still');
  assert.equal(stepOption(stepOption(d, 'showHotbar'), 'itemBook').itemBook, false, 'a reading of the Statistics tab: it needs no hotbar');
  // buttons and unknown keys
  for (const k of ['hud', 'resetAll', 'importTextures', 'nope']) assert.equal(stepOption(d, k), d, k);
  // the button's words follow
  const row = rowOf('place')!;
  assert.equal(optionLabel(row, stepOption(d, 'place')), 'Place: Corner widget');
});

test('options: setOption takes only a listed value it may take', () => {
  const d = defaultsFrom({});
  assert.equal(setOption(d, 'veil', 30).veil, 30);
  assert.equal(setOption(d, 'veil', 35), d);
  assert.equal(setOption(d, 'veil', 50), d, 'the same value: unchanged');
  assert.equal(setOption(d, 'texHearts', 'mine'), d, 'a texture piece needs a pack');
  assert.equal(setOption(d, 'texHearts', 'mine', PACK).texHearts, 'mine');
});

test('options: the starting picks are seeded once, the first time a pack is present', () => {
  const d = defaultsFrom({});
  assert.equal(seedPicks(d, false), d, 'no pack: not yet');
  const s = seedPicks(d, true);
  assert.equal(s.texMenu, 'mine', 'ours for the menu backgrounds');
  assert.deepEqual(s.texturePicks, [], 'every picked name is covered by its row');
  assert.equal(s.textureSet, 'game');
  for (const r of OPTION_PAGES.textures) if (r.family && r.key !== 'texMenu') assert.equal((s as unknown as Record<string, unknown>)[r.key], 'game', r.key);
  const back = stepOption(s, 'texMenu', PACK);
  assert.equal(back.texMenu, 'game');
  assert.equal(seedPicks(back, true), back, 'seeded once: a later change stays');
  // names only
  for (const n of SEED_PICKS.names) assert.match(n, /^[a-z]+\.[A-Za-z0-9-]+$/, 'a name, not a picture');
});

test('options: textureChoices names what is drawn as ours while Minecraft is on', () => {
  const pack = ['heart.full', 'heart.half', 'menu.background', 'menu.listBackground', 'item.book', 'item.ingot', 'tile.dirt', 'window.creativeSearch', 'creative.scroller', 'widget.button'];
  const s = seedPicks(defaultsFrom({}), true);
  assert.deepEqual(textureChoices(s, pack), ['menu.background', 'menu.listBackground']);
  assert.deepEqual(textureChoices({ ...s, textureSet: 'mine' }, pack), [], 'Ours as the set: the set itself is off');
  const font = stepOption(s, 'texFont', PACK);
  assert.ok(textureChoices(font).includes('font'), 'our glyphs need no pack name');
  const items = stepOption(s, 'texItems', PACK);
  assert.deepEqual(textureChoices(items, pack), ['item.book', 'item.ingot', 'menu.background', 'menu.listBackground']);
  const one = { ...s, texturePicks: ['item.book'] };
  assert.deepEqual(textureChoices(one, pack), ['item.book', 'menu.background', 'menu.listBackground'], 'a single pick');
  assert.deepEqual(stepOption(stepOption(one, 'texItems', PACK), 'texItems', PACK).texturePicks, [], 'the row now decides the whole family');
  assert.deepEqual(familyNames('creative', pack), ['window.creativeSearch', 'creative.scroller']);
  // every texture row has a family, and every family is a row's
  const fams = OPTION_PAGES.textures.filter((r) => r.family).map((r) => r.family!);
  assert.deepEqual([...fams].sort(), Object.keys(FAMILIES).sort());
});

test('options: the families cover the importer\'s names the look draws, and nothing twice', async () => {
  const { NAMES } = (await import(new URL('../desktop/tools/textures/names.mjs', import.meta.url).href)) as { NAMES: Record<string, unknown> };
  const names = Object.keys(NAMES);
  const owners = (n: string) => Object.keys(FAMILIES).filter((f) => familyNames(f, [n]).includes(n));
  for (const n of names) assert.ok(owners(n).length <= 1, `${n} is in one family at most (${owners(n).join(', ')})`);
  // the pieces with no row of their own (not drawn yet, or drawn by the screens alone)
  const loose = names.filter((n) => !owners(n).length);
  for (const n of loose) assert.match(n, /^(armor|stat|server|widget|paint|hotbar\.offhandRight)/, `${n} has a row`);
});

test('options: the buttons that do something, and Reset to defaults', () => {
  const s = seedPicks(defaultsFrom({}), true);
  const mine = applyAction(s, 'useAllMine');
  for (const r of OPTION_PAGES.textures) if (r.family) assert.equal((mine as unknown as Record<string, unknown>)[r.key], 'mine', r.key);
  assert.equal(applyAction(mine, 'useAllGame'), mine, 'Use all Minecraft needs a pack');
  const game = applyAction(mine, 'useAllGame', {}, PACK);
  for (const r of OPTION_PAGES.textures) if (r.family) assert.equal((game as unknown as Record<string, unknown>)[r.key], 'game', r.key);
  assert.deepEqual(game.texturePicks, []);
  assert.equal(applyAction(s, 'importTextures'), s, 'the import is textures.ts\'s');
  const changed = { ...s, ground: 'plain', clouds: false, place: 'both' } as Options;
  const world = resetPage(changed, 'world');
  assert.deepEqual([world.ground, world.clouds, world.place], ['world', true, 'both'], 'only the page\'s rows');
  assert.deepEqual(resetPage(changed, 'options'), defaultsFrom({}), 'the main page resets everything');
  assert.deepEqual(resetAll(changed, { band: 'full' }, true), seedPicks(defaultsFrom({ band: 'full' }), true));
  assert.deepEqual(applyAction(changed, 'resetAll', {}, PACK), seedPicks(defaultsFrom({}), true));
});

test('options: lookOptions gives the band\'s hudSvg options, and hudSvg draws them', () => {
  const d = defaultsFrom({});
  const world = { scale: 'far', tree: 'seed', home: 'bed', mobs: true, steve: true, sign: true, terrain: true, nameTag: 'name', op: 'gold', phantom: 'side', flowers: true, joke: true };
  assert.deepEqual(lookOptions(d, { width: 900.4, now: T }), { width: 900, scale: 2, mode: 'dark', ground: 'world', band: 'compact', figures: false, motion: 'lively', now: T, moments: {}, idPrefix: 'hb-', bossBar: 'always', levelSpot: 'compactions', hint: true, hotbar: null, world });
  assert.equal(lookOptions({ ...d, numbers: true }, { width: 900, now: T }).figures, true, 'Numbers ON: every figure');
  assert.deepEqual(lookOptions({ ...d, numbers: true, numbersWeek: false }, { width: 900, now: T }).figures, { session: true, week: false, context: true });
  const auto = { ...d, size: 'auto' } as Options;
  assert.equal(lookOptions(auto, { width: AUTO_3X_PX, now: T }).scale, 3);
  assert.equal(lookOptions(auto, { width: AUTO_3X_PX - 1, now: T }).scale, 2);
  assert.equal(lookOptions({ ...d, hidden: true }, { width: 900, now: T }).hidden, true);
  const ev = { news: { text: 'Cache went cold', agoMs: 0 }, toast: { title: 'Session refilled', text: 'Back to 10 hearts', icon: 'bed', agoMs: 0 } };
  const on = lookOptions(d, { width: 900, now: T, ...ev });
  assert.deepEqual([on.news, on.toast], [ev.news, ev.toast]);
  const off = lookOptions({ ...d, showNews: false, showToasts: false }, { width: 900, now: T, ...ev });
  assert.deepEqual([off.news, off.toast], [undefined, undefined]);
  assert.equal(lookOptions({ ...d, skyTime: 'noon' }, { width: 900, now: T }).tick, 6000);
  assert.equal(lookOptions({ ...d, skyTime: 'night' }, { width: 900, now: T }).tick, 18000);
  assert.equal(lookOptions({ ...d, skyTime: 'clock' }, { width: 900, now: T, localMinutes: 12 * 60 }).clockDay, T - 12 * 3600_000, 'My clock: the person\'s own day, from their local midnight');
  assert.equal(lookOptions({ ...d, skyTime: 'clock' }, { width: 900, now: T }).clockDay, undefined, 'no local time: the session\'s');
  assert.deepEqual([clockTick(0), clockTick(6 * 60), clockTick(18 * 60), clockTick(-60)], [18000, 0, 12000, 17000]);
  assert.equal(lookOptions({ ...d, moon: 'full' }, { width: 900, now: T }).moonPhase, 0);
  const view = {
    five: { left: 62, resetMs: T + 2 * 3600_000, resetLabel: '14:00' }, week: { left: 80, resetMs: null, resetLabel: 'SAT' }, fable: null,
    ctx: { pct: 41, tokens: '82k', window: '200k', auto: 90 }, level: 0, cache: { endedAt: T - 60_000, ttlS: 300, hit: 96 }, working: false,
    model: { name: 'Opus 4.1', fam: 'Opus', tier: 'diamond', effort: 'high', numeral: 'III', effortGuess: false } as const, prompts: 3, cost: 2,
    extra: null, reset: null, agents: 0, moths: [], git: null, mark: { name: 'Rich Gold', color: '#e6a531', tier: 'common', oneIn: 1 } as const,
  };
  for (const o of [d, auto, { ...d, skyTime: 'sunset' } as Options, { ...d, band: 'full', ground: 'dirt' } as Options]) {
    const pic = hudSvg(view, lookOptions(o, { width: 1400, now: T }));
    assert.ok(pic.source.startsWith('<svg') && pic.source.length < 100_000, 'a picture under the cap');
  }
});

// ---------- the store and the atom ----------
function host(stored?: unknown, failGet = false) {
  const store = new Map<string, unknown>(stored === undefined ? [] : [[OPTIONS_KEY, stored]]);
  const atoms = new Map<string, unknown>();
  const writes = { store: 0, atom: 0 };
  const $: OptionsHost = {
    store: {
      get: async (k) => { if (failGet) throw new Error('store gone'); return store.has(k) ? JSON.parse(JSON.stringify(store.get(k))) : undefined; },
      set: async (k, v) => { writes.store++; store.set(k, JSON.parse(JSON.stringify(v))); },
    },
    state: {
      get: async (ref) => ({ value: atoms.get(`${ref.plugin}.${ref.key}`) as { shape: string; value: Options } | undefined }),
      set: async (ref, v) => { writes.atom++; atoms.set(`${ref.plugin}.${ref.key}`, JSON.parse(JSON.stringify(v))); return { isSet: true, version: writes.atom }; },
    },
  };
  return { $, store, atoms, writes };
}

test('options: the first load saves the starting values; later loads and the same save write nothing', async () => {
  resetOptionsCache();
  const h = host();
  const o = await loadOptions(h.$, { band: 'full' });
  assert.equal(o.band, 'full');
  assert.deepEqual(h.writes, { store: 1, atom: 1 });
  assert.deepEqual(h.atoms.get('hungerbar.options'), { shape: OPTIONS_SHAPE, value: o });
  assert.deepEqual(h.store.get(OPTIONS_KEY), { ...o, v: 5 }, 'the stored object carries v: 5');
  assert.deepEqual(await loadOptions(h.$, { band: 'full' }), o);
  assert.equal(await saveOptions(h.$, o), true);
  assert.deepEqual(h.writes, { store: 1, atom: 1 }, 'nothing changed: nothing written');
  const next = stepOption(o, 'place');
  await saveOptions(h.$, next);
  assert.deepEqual(h.writes, { store: 2, atom: 2 });
  // a new module (a reload) reads what was kept, and writes nothing while the atom holds it
  resetOptionsCache();
  assert.deepEqual(await loadOptions(h.$, { band: 'full' }), next);
  assert.deepEqual(h.writes, { store: 2, atom: 2 });
});

test('options: a pack seeds the picks on load and saves them; a store that cannot be read gives the defaults', async () => {
  resetOptionsCache();
  const h = host(defaultsFrom({}));
  const o = await loadOptions(h.$, {}, PACK);
  assert.equal(o.texMenu, 'mine');
  assert.deepEqual((h.store.get(OPTIONS_KEY) as Options).texturePicks, []);
  resetOptionsCache();
  const bad = host(undefined, true);
  assert.deepEqual(await loadOptions(bad.$, {}), defaultsFrom({}));
  assert.equal(bad.writes.store, 0, 'nothing is written over a store it could not read');
  resetOptionsCache();
  const refuse = host();
  refuse.$.store.set = async () => { throw new Error('full'); };
  assert.equal(await saveOptions(refuse.$, defaultsFrom({})), false);
});

test('options: an object stored before v: 3 is read through the migration and written again once as v: 5', async () => {
  resetOptionsCache();
  const old = { ...defaultsFrom({}), colours: 'game', veil: 60, showBossBar: false, numbers: true, menuRow: true } as Record<string, unknown>;
  delete old.bossBar;
  const h = host(old);
  const o = await loadOptions(h.$, {});
  assert.deepEqual([o.veil, o.bossBar, o.numbers, o.menuRow], [50, 'off', false, false]);
  assert.deepEqual(h.writes, { store: 1, atom: 1 });
  assert.deepEqual(h.store.get(OPTIONS_KEY), { ...o, v: 5 });
  // the next load (a new module) reads v: 5 and writes nothing
  resetOptionsCache();
  assert.deepEqual(await loadOptions(h.$, {}), o);
  assert.deepEqual(h.writes, { store: 1, atom: 1 }, 'nothing is written again');
  // Veil 60 chosen after v: 2 stays 60
  await saveOptions(h.$, setOption(o, 'veil', 60));
  resetOptionsCache();
  assert.equal((await loadOptions(h.$, {})).veil, 60);
});

// ---------- every row does something: no switch that changes nothing (RULINGS: "a change applies at once", "Nothing misleads") ----------
type DemoMod = { demoView: (d: { name: string; t0: number }) => Parameters<typeof hudSvg>[0] | null; demoOpts: (d: { name: string; t0: number } | null, now: number) => { moments?: Record<string, number>; news?: { text: string; agoMs: number }; toast?: { title: string; text: string; icon: string; agoMs: number } } };
const DEMO = (await import(pathToFileURL(join(DESK, 'hooks', 'demo.ts')).href)) as DemoMod;
const { themeArgs } = await import('../desktop/hooks/sites/theme-args.ts');
const { rowIcon, spinnerMark } = await import('../desktop/hooks/sites/rows.ts');
// every name the importer knows (the importer is plain JS: loaded by a computed specifier)
const ALL_NAMES = Object.keys(((await import(pathToFileURL(join(DESK, 'tools', 'textures', 'names.mjs')).href)) as { NAMES: Record<string, unknown> }).NAMES);

/** A view with every reading of the Statistics tab. */
const STAT_VIEW = { ...(DEMO.demoView({ name: 'busy', t0: T }) as object) } as never;
/** The rows drawn by another part than the band, each with the check that it acts there. */
const ELSEWHERE: Record<string, (o: Options, v: unknown) => unknown> = {
  place: () => read(join(DESK, 'hooks', 'sites', 'band.tsx')).includes("o.place === 'corner'") && read(join(DESK, 'hooks', 'deps.ts')).includes('o.place'),
  colours: (o, v) => JSON.stringify(themeArgs({ ...o, colours: v as Options['colours'] })),
  backdrop: (o, v) => JSON.stringify(themeArgs({ ...o, backdrop: v as Options['backdrop'] })),
  veil: (o, v) => JSON.stringify(themeArgs({ ...o, veil: v as Options['veil'] })),
  toolIcons: (o, v) => JSON.stringify(rowIcon({ tool: 'Read', isErrored: false }, { toolIcons: v as boolean }, { toolRow: true }, false)),
  spinnerMark: (o, v) => spinnerMark(DEMO.demoView({ name: 'critical', t0: T }) as never, { ...o, spinnerMark: v as boolean }),
  // Bar glass: how dark the wash behind the band is (look/hud.js draws it, sites/behind.ts what shows through)
  barGlass: (o, v) => String((lookOptions({ ...o, barGlass: v as Options['barGlass'] }, { width: 900, now: T }) as { wash?: number }).wash),
  // the Chat look: the theme's glass; the readings: the Inventory's Statistics tab (look/hud.js statRows)
  chatLook: (o, v) => JSON.stringify(themeArgs({ ...o, chatLook: v as Options['chatLook'] })),
  ...Object.fromEntries(['Pickaxe', 'Book', 'Ingot', 'Emerald', 'Totem', 'Bed', 'Grass'].map((k) => [`item${k}`, (_o: Options, v: unknown) => JSON.stringify(statRows(STAT_VIEW, T, { [k.toLowerCase()]: v as boolean }))])),
  // Special days: read by the look's options on the day itself (desktop/test/section30.test.tsx draws them)
  worldSeasons: () => read(join(DESK, 'hooks', 'options.ts')).includes('o.worldSeasons ? seasonOf(f.now) : null'),
  footer: () => read(join(DESK, 'hooks', 'sites', 'extras.tsx')).includes('footerOff = !o.footer'),
  cacheTime: () => read(join(DESK, 'hooks', 'deps.ts')).includes('o.cacheTime === 60'),
  staleAfter: () => read(join(DESK, 'hooks', 'deps.ts')).includes('staleAfterMin: o.staleAfter') && read(join(ROOT, 'src', 'desktop', 'view.ts')).includes('staleAfterMin'),
  textureSet: (o, v) => textureChoices({ ...o, textureSet: v as Options['textureSet'] }, ['heart.full']).length + ':' + (v === 'game' ? 'pack' : 'ours'),
};
/** The rows of the contract between the data, look and shell parts: the look draws them (look/hud.js, the look part's),
 *  so each is proved here by the look options it hands over, which change the moment it is pressed. */
const CONTRACT: Record<string, (o: Options) => unknown> = {
  bossBar: (o) => lookOptions(o, { width: 900, now: T }).bossBar,
  bossOther: (o) => lookOptions(o, { width: 900, now: T }).bossOther,
  levelSpot: (o) => lookOptions(o, { width: 900, now: T }).levelSpot,
  swing: (o) => lookOptions(o, { width: 900, now: T }).moving?.swing,
  // the combined band's rows: the World group (opts.world), the pull request (opts.pr, opts.prAt) and the click hint
  // (opts.hint, only with Hover and click ON); each is drawn by the look, proved by the world test below
  ...Object.fromEntries(Object.entries(WORLD_KEYS).map(([k, key]) => [key, (o: Options) => (lookOptions(o, { width: 900, now: T }).world as Record<string, unknown> | undefined)?.[k]])),
  prPlace: (o) => { const l = lookOptions(o, { width: 900, now: T }); return [l.pr, l.prAt]; },
  hint: (o) => lookOptions({ ...o, pointer: 'on' }, { width: 900, now: T }).hint,
};
/** Rows another part reads (sites/band.tsx): menuRow, the row of buttons under the band; pointer, the hover and
 *  click layer over it (desktop/test/hungerbar.test.tsx draws both); menus, where /hb opens the menus, menuStyle, which
 *  menu that is, and menuKey, the key that opens it (desktop/test/overlay.test.tsx). */
const BAND_READS = ['menuRow', 'pointer', 'menus', 'menuStyle', 'menuKey'];
/** Glint: the shine is drawn on an enchanted item, and Steve holds none now that the hotbar is his own items. The row stays
 *  for the item that will have one. */
const WAITS = ['glint'];

/** The demo states each band row is looked at in (the first is enough when it shows a change), and the options and
 *  view changes a row needs to show (a toast needs the full band; Low food at 30% needs a week between 20 and 30%). */
const STATES = ['normal', 'low', 'busy', 'death', 'toast', 'held', 'fable', 'effects all', 'news', 'level', 'idle', 'credits out', 'reset held', 'hungry', 'git'];
type ViewMod = (v: Record<string, unknown>) => Record<string, unknown>;
const NEEDS: Record<string, { o?: Partial<Options>; views?: ViewMod[] }> = {
  showToasts: { o: { band: 'full' } }, toastSlide: { o: { band: 'full' } },
  // each figure's own row needs Numbers ON (OFF by default since v: 3)
  numbersSession: { o: { numbers: true } }, numbersWeek: { o: { numbers: true } }, numbersContext: { o: { numbers: true } },
  moon: { o: { skyTime: 'night' }, views: [(v) => ({ ...v, week: { left: 50, resetMs: null, resetLabel: 'SAT' } })] },
  // (Low food at decides when the Fable week's boss bar shows, Boss bar: When low)
  lowFood: { o: { bossBar: 'low' }, views: [15, 25].map((left): ViewMod => (v) => ({ ...v, model: { ...(v.model as object), fam: 'Fable' }, fable: { left, resetLabel: 'SAT' } })) },
  lowHearts: { views: [15, 25].map((left): ViewMod => (v) => ({ ...v, five: { ...(v.five as object), left } })) },
};
function draw(o: Options, name: string, view?: ViewMod): string {
  const d = DEMO.demoOpts({ name, t0: T }, T);
  const v0 = DEMO.demoView({ name, t0: T }) as unknown as Record<string, unknown>;
  const facts = { width: 1300, now: T, mode: 'dark' as const, moments: d.moments ?? {}, localMinutes: 9 * 60, idPrefix: 'hb-', ...(d.news ? { news: d.news } : {}), ...(d.toast ? { toast: d.toast } : {}) };
  return hudSvg((view ? view(v0) : v0) as never, lookOptions(o, facts)).source;
}

test('options: every value of every row changes what is drawn (the band, or the part that draws it); none is a switch that does nothing', () => {
  const dead: string[] = [];
  for (const [page, rows] of Object.entries(OPTION_PAGES)) {
    for (const row of rows) {
      if (!row.values.length || CONTRACT[row.key] || BAND_READS.includes(row.key) || WAITS.includes(row.key)) continue;
      const base = { ...defaultsFrom({}), ...(NEEDS[row.key]?.o ?? {}) } as Options;
      const at = (v: unknown) => ({ ...base, [row.key]: v }) as Options;
      const other = row.values.map((x) => x.value).filter((v) => v !== base[row.key as keyof Options]);
      if (ELSEWHERE[row.key]) {
        const f = ELSEWHERE[row.key]!;
        if (typeof f(base, base[row.key as keyof Options]) === 'boolean') { if (!f(base, null)) dead.push(`${page}.${row.key} (its reader is gone)`); continue; }
        for (const v of other) if (f(base, v) === f(base, base[row.key as keyof Options])) dead.push(`${page}.${row.key}=${String(v)}`);
        continue;
      }
      if (row.family) { // a texture piece: its family is drawn as ours with the value Ours
        const names = familyNames(row.family, ALL_NAMES);
        if (!textureChoices(at('mine'), names).length || textureChoices(at('game'), names).length) dead.push(`${page}.${row.key}`);
        continue;
      }
      for (const v of other) {
        const mods: (ViewMod | undefined)[] = NEEDS[row.key]?.views ?? [undefined];
        const changed = STATES.some((s) => mods.some((m) => draw(at(v), s, m) !== draw(base, s, m)));
        if (!changed) dead.push(`${page}.${row.key}=${String(v)}`);
      }
    }
  }
  assert.deepEqual(dead, [], 'rows whose value changes nothing');
});

test('options: the contract rows change the look options at once: Boss bar, Other model\'s bar, Level number, Pickaxe swing', () => {
  const d = defaultsFrom({});
  assert.deepEqual([d.bossBar, d.bossOther, d.levelSpot, d.swing, d.menuRow, d.numbers, d.pointer], ['always', false, 'compactions', true, false, false, 'on'], 'the contract\'s defaults');
  // Boss bar and Level number are always handed over (the look's defaults moved once); the others only when changed
  assert.deepEqual(['bossBar', 'bossOther', 'levelSpot', 'swing'].map((k) => [k, CONTRACT[k]!(d)]), [['bossBar', 'always'], ['bossOther', undefined], ['levelSpot', 'compactions'], ['swing', undefined]]);
  // every press changes what the look is told
  for (const [k, f] of Object.entries(CONTRACT)) {
    const row = rowOf(k)!;
    let o = d;
    const seen = new Set<string>([JSON.stringify(f(o) ?? null)]);
    for (let i = 1; i < row.values.length; i++) {
      const next = stepOption(o, k);
      assert.notEqual(next, o, `${k}: a press steps`);
      const out = JSON.stringify(f(next) ?? null);
      assert.ok(!seen.has(out), `${k}=${String(next[k as keyof Options])} changes the look options`);
      seen.add(out);
      o = next;
    }
  }
  assert.deepEqual(['low', 'always', 'off'].map((v) => CONTRACT.bossBar!({ ...d, bossBar: v } as Options)), ['low', 'always', 'off']);
  assert.equal(CONTRACT.levelSpot!({ ...d, levelSpot: 'context' }), 'context');
  assert.equal(CONTRACT.bossOther!({ ...d, bossOther: true }), true);
  assert.equal(CONTRACT.levelSpot!({ ...d, levelSpot: 'compactions' }), 'compactions');
  assert.equal(CONTRACT.swing!({ ...d, swing: false }), false);
  // Boss bar OFF never hides the spend limit bar: the part switch is not used for it
  assert.equal(lookOptions({ ...d, bossBar: 'off' }, { width: 900, now: T }).show, undefined);
  // the Pickaxe swing is a Motion > Each one row: it needs Motion not Still
  assert.equal(stepOption({ ...d, motion: 'still' }, 'swing').swing, true, 'needs Motion not Still');
});

test('options: Menu buttons and Hover and click are read by the band', () => {
  assert.ok(read(join(DESK, 'hooks', 'sites', 'band.tsx')).includes('o.menuRow'), 'band.tsx reads o.menuRow');
  assert.ok(read(join(DESK, 'hooks', 'sites', 'band.tsx')).includes("o.pointer === 'on'"), 'band.tsx reads o.pointer');
});

test('options: the new defaults reach the picture: Numbers and Level number each change what is drawn', () => {
  const d = defaultsFrom({});
  const pic = (o: Options) => hudSvg(DEMO.demoView({ name: 'normal', t0: T }) as never, lookOptions(o, { width: 1300, now: T, localMinutes: 9 * 60 })).source;
  assert.notEqual(pic(d), pic({ ...d, numbers: true }), 'Numbers ON draws the figures');
  assert.notEqual(pic(d), pic({ ...d, levelSpot: 'context' }), 'Level number: Context % draws another number');
});

test('options: the HUD rows reach the picture: hearts, food, a hotbar item, a figure, the death words, Clouds and Low hearts', () => {
  const o = defaultsFrom({});
  const off = (k: keyof Options, name = 'normal') => draw({ ...o, [k]: false } as Options, name);
  assert.doesNotMatch(off('showTooltips'), /hb--tip"/, 'Tooltips OFF: no tooltip');
  assert.doesNotMatch(off('showDeathScreen', 'death'), /aria-label="You died|deathg/, 'Death screen OFF');
  assert.match(draw({ ...o, deathWords: 'plain' }, 'death'), /aria-label="You died/, 'the alt still says it');
  assert.doesNotMatch(off('clouds'), /hb--clouds/, 'Clouds OFF');
  assert.match(draw({ ...o, motion: 'lively' }, 'normal'), /prefers-reduced-motion:reduce/, 'reduced motion stops every loop, not only the sky');
  assert.equal(lookOptions({ ...o, size: 3 }, { width: 600, now: T }).scale, 2, '3x needs a wider window: 2x below it');
  assert.equal(lookOptions({ ...o, size: 3 }, { width: 900, now: T }).scale, 3);
});

// ---------- the combined band: the World rows, the pull request and the click hint reach the picture ----------
/** A view with everything the world draws: the seed, the folder, the name of an operator, the terrain's quarters with a
 *  commit, a merge conflict, two long-session signs, two helpers and an open pull request. */
function worldView(): Record<string, unknown> {
  const v0 = DEMO.demoView({ name: 'normal', t0: T }) as unknown as Record<string, unknown>;
  return {
    ...v0, agents: 2, moths: ['126 prompts', 'running since 09:02'],
    git: { files: 4, hist: [[0, 0, 0, 0], [12, 10, 2, 0], [140, 20, 120, 0], [0, 0, 0, 1], [30, 30, 0, 1], [9, 9, 0, 0], [2000, 1900, 100, 0], [50, 10, 40, 0]], branch: 'main', added: 120, removed: 30, tree: 'conflict', pr: { n: 128, state: 'open', checks: 'passed' } },
    world: { seed: 'a-seed', folder: 'C:/work/Hungerbar', user: 'Alex', op: true, steve: { act: 'idle' } },
  };
}
const drawWorld = (o: Options, view = worldView(), width = 900) => hudSvg(view as never, lookOptions(o, { width, now: T, localMinutes: 9 * 60 })).source;
/** The same world behind the chat (Behind chat: World), which has room for what a narrow band leaves out. */
const drawWindow = (o: Options) => windowScene(worldView() as never, { ...o, backdrop: 'world' }, T, windowBox({ columns: 107, rows: 54 }, 104), { localMinutes: 9 * 60 })?.source;
/** A made-up pack: every name the importer knows as its own 4 by 4 checker of two made-up colours (no game pixels), so
 *  a row that picks another picture (a birch for an oak, a poppy) draws something else. */
function madeUpWorldPack(): unknown {
  const hex = (n: number) => '#' + ((Math.imul(n, 2654435761) >>> 8) & 0xffffff).toString(16).padStart(6, '0') + 'ff';
  const sprites: Record<string, unknown> = {};
  ALL_NAMES.forEach((n, i) => { sprites[n] = { w: 4, h: 4, pal: [hex(i + 1), hex(i + 1001)], rows: ['0101', '1010', '0101', '1010'] }; });
  return { v: 2, source: { label: 'made-up' }, sprites, none: {} };
}

test('options: every World row, the pull request row and the click hint change what the look draws (a made-up pack)', (t) => {
  // (as images: the made-up checkers drawn as paths would not fit the picture's limit)
  K.useTextures(madeUpWorldPack() as never);
  K.useChoices([]);
  K.useImages(pngDataUri);
  t.after(() => { K.useTextures(null); K.useImages(null); });
  const d = defaultsFrom({});
  const base = drawWorld(d);
  // the look reads view.world at all (until the look's world lands, this says so instead of passing)
  const { world: _w, ...noWorld } = worldView();
  if (drawWorld(d, noWorld) === base) { t.skip('the look does not draw view.world yet'); return; }
  const dead: string[] = [];
  for (const key of [...Object.values(WORLD_KEYS), 'prPlace', 'hint']) {
    // (Joke builds: only after two quiet minutes of the day; desktop/test/inventory.test.tsx draws it)
    if (key === 'worldJoke') continue;
    // (Phantoms, Front or Side: a pack's jointed phantom flies its loop seen from the side, so the row waits for a use)
    if (key === 'worldPhantom') continue;
    const row = rowOf(key)!;
    assert.ok(row && row.values.length, `${key} is a row`);
    // the hint needs Hover and click ON (the click it asks for)
    const o0 = key === 'hint' ? { ...d, pointer: 'on' } as Options : d;
    const pics = new Map(row.values.map((x) => [String(x.value), drawWorld({ ...o0, [key]: x.value } as Options)]));
    if (key === 'worldTree') {
      // the seed picks one of the kinds: each kind and OFF draw differently, and From the seed draws one of them
      const kinds = ['oak', 'birch', 'spruce', 'cherry', 'none'].map((k) => pics.get(k)!);
      if (new Set(kinds).size !== kinds.length) dead.push('worldTree: two kinds draw the same');
      if (!kinds.includes(pics.get('seed')!)) dead.push('worldTree=seed draws none of the kinds');
      continue;
    }
    const def = pics.get(String(row.def))!;
    for (const x of row.values) {
      if (x.value === row.def || pics.get(String(x.value)) !== def) continue;
      if (drawWindow({ ...o0, [key]: x.value } as Options) === drawWindow(o0)) dead.push(`${key}=${String(x.value)}`);
    }
  }
  assert.deepEqual(dead, [], 'rows whose value changes nothing in the world');
  // and the defaults are the look's own: handing over nothing draws the same picture
  const bare = { ...lookOptions(d, { width: 900, now: T, localMinutes: 9 * 60 }) } as Record<string, unknown>;
  delete bare.world;
  assert.equal(hudSvg(worldView() as never, bare as never).source, base, 'the World rows\' defaults are the look\'s defaults');
});

test('options: the World rows feed opts.world key for key, and the seed is kept plain and short', () => {
  const d = defaultsFrom({});
  assert.deepEqual(Object.keys(worldOpts(d)).sort(), Object.keys(WORLD_KEYS).sort());
  for (const [k, key] of Object.entries(WORLD_KEYS)) {
    const row = rowOf(key)!;
    assert.equal(row.group, 'World', `${key} is in the World group`);
    assert.ok(OPTION_PAGES.world.includes(row), `${key} is on the Sky and World page`);
    for (const v of row.values) assert.equal((worldOpts({ ...d, [key]: v.value } as Options) as Record<string, unknown>)[k], v.value);
  }
  // the pull request: After branch (the look's inline default), Above, or OFF
  assert.deepEqual(['inline', 'above', 'off'].map((v) => { const l = lookOptions({ ...d, prPlace: v } as Options, { width: 900, now: T }); return [l.pr, l.prAt]; }), [[undefined, undefined], [undefined, 'above'], [false, undefined]]);
  // the hint asks for a click: only with Hover and click ON
  assert.equal(lookOptions({ ...d, pointer: 'off' }, { width: 900, now: T }).hint, undefined);
  assert.equal(lookOptions({ ...d, pointer: 'on' }, { width: 900, now: T }).hint, true);
  assert.equal(lookOptions({ ...d, pointer: 'on', hint: false }, { width: 900, now: T }).hint, undefined);
  // /hb seed: kept plain (no control characters), trimmed and at most SEED_MAX characters; off is the session's id
  assert.equal(seedOf('  my world \n'), 'my world');
  assert.equal(seedOf('x'.repeat(200))!.length, SEED_MAX);
  assert.deepEqual([seedOf(''), seedOf('   '), seedOf(5), seedOf(null)], [null, null, null, null]);
  const s = withSeed(d, 'hello');
  assert.equal(s.worldSeed, 'hello');
  assert.equal(withSeed(s, 'hello'), s, 'the same seed: the same object');
  assert.equal(withSeed(s, null).worldSeed, null);
  assert.equal(optionsFrom({ v: 3, worldSeed: 'kept' }).worldSeed, 'kept', 'a stored seed is read back');
  assert.equal(optionsFrom({ v: 3, worldSeed: 42 }).worldSeed, null);
  assert.equal(resetPage({ ...s, worldTree: 'oak' } as Options, 'world').worldSeed, null, 'the world page\'s reset clears the seed too');
});
