// The Screens part's pure modules (desktop/hooks/screens/): the Statistics counters (counters.ts: what each event
// counts, the store's shape read back, the caps, the tables and their words), the Inventory's items (inventory.ts: the
// tabs, the search, what a press puts in the prompt box), and the pictures drawn from real data (pictures.ts: the
// creative inventory, the F3 screen, the scoreboard, and statistics() with the counters) under the size rule with our
// drawings, a made-up pack, and the pack imported on this PC when there is one (read only, never copied).
import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as K from '../desktop/hooks/look/kit.js';
import type { TexPack, TexSprite } from '../desktop/hooks/look/kit.js';
import * as S from '../desktop/hooks/look/screens.js';
import { SCREEN_DEMO } from '../desktop/hooks/look/demo.js';
import {
  addCompaction, addPrompt, addSession, addSkill, addTool, addTurn, countersFrom, dayLabel, emptyCounters, fileLabel, generalRows, MAX_FILES,
  noteKind, PICTURE_ROWS, scopeLine, short, spent, statsTables, tabLines, toolIcon, type Counters,
} from '../desktop/hooks/screens/counters.ts';
import { fillFor, filledLine, filterItems, firstLine, itemsOf, TABS, type Item, type Lists } from '../desktop/hooks/screens/inventory.ts';
import { creativePicture, cutLine, debugPicture, fit, PICTURE_MAX, scoreboardPicture } from '../desktop/hooks/screens/pictures.ts';

const DESK = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'desktop');
const T0 = Date.UTC(2026, 10, 16, 12, 0, 0);
const EMPTY = /\b(undefined|null|NaN)\b/;

// ---------- the counters ----------
test('counters: each event counts what it says, and a tool call counts its file and its helper', () => {
  let c = emptyCounters(T0);
  assert.equal(c.since, T0);
  c = addSession(addPrompt(addPrompt(addCompaction(c))));
  assert.deepEqual([c.sessions, c.prompts, c.compactions], [1, 2, 1]);
  c = addTurn(c, { durationMs: 90_000, usage: { input_tokens: 1000, output_tokens: 300, cache_read_input_tokens: 8000, cache_creation_input_tokens: 1000 } });
  assert.deepEqual([c.turns, c.busyMs, c.tokensIn, c.tokensOut, c.cacheRead], [1, 90_000, 10_000, 300, 8000]);
  // no usage: the turn and its time only
  c = addTurn(c, { durationMs: 1000 });
  assert.deepEqual([c.turns, c.tokensIn], [2, 10_000]);
  c = addTool(c, 'Read', { file_path: 'C:/w/src/a.ts' }, false, 5);
  c = addTool(c, 'Edit', { file_path: 'C:/w/src/a.ts' }, false, 5);
  c = addTool(c, 'Write', { file_path: 'C:/w/b.md' }, false, 5);
  c = addTool(c, 'NotebookEdit', { notebook_path: 'C:/w/n.ipynb' }, false, 5);
  // a failed edit is a failed call, not a change
  c = addTool(c, 'Edit', { file_path: 'C:/w/src/a.ts' }, true, 5);
  assert.deepEqual(c.files['C:/w/src/a.ts'], { changed: 1, written: 0, read: 1 });
  assert.deepEqual(c.files['C:/w/b.md'], { changed: 0, written: 1, read: 0 });
  assert.deepEqual(c.files['C:/w/n.ipynb'], { changed: 1, written: 0, read: 0 });
  assert.deepEqual(c.tools.Edit, { used: 2, failed: 1 });
  c = addTool(c, 'Agent', { subagent_type: 'Explore', prompt: 'look' }, false, 60_000);
  c = addTool(c, 'Agent', { prompt: 'do it' }, false, 1000);
  c = addTool(c, 'Task', { subagent_type: 'Explore' }, false, 30_000);
  assert.deepEqual(c.helpers, { Explore: { runs: 2, ms: 90_000 }, 'general-purpose': { runs: 1, ms: 1000 } });
  c = addSkill(addSkill(c, 'drawio'), 'drawio');
  assert.equal(c.skills.drawio, 2);
  // nothing named: nothing counted, the same object back
  assert.equal(addTool(c, '', {}, false, 0), c);
  assert.equal(addSkill(c, ''), c);
});

test('counters: a helper type is kept once, the same object back when it is already known', () => {
  const c = noteKind(emptyCounters(T0), 'Explore', 'Looks around the code');
  assert.equal(c.kinds.Explore, 'Looks around the code');
  assert.equal(noteKind(c, 'Explore', 'Looks around the code'), c);
  assert.notEqual(noteKind(c, 'Explore', 'Something new'), c);
});

test('counters: the store read back: ours kept, anything else a fresh set; bad figures are zero; the files are capped', () => {
  for (const raw of [null, undefined, 3, 'x', [], {}, { v: 2, since: 1 }, { v: 1 }, { v: 1, since: Number.NaN }]) assert.deepEqual(countersFrom(raw, T0), emptyCounters(T0));
  let c = addTool(addPrompt(emptyCounters(T0 - 86_400_000)), 'Read', { file_path: 'a' }, false, 0);
  assert.deepEqual(countersFrom(JSON.parse(JSON.stringify(c)), T0), c);
  const bad = countersFrom({ v: 1, since: 5, prompts: -3, turns: 'x', tools: { Read: { used: Number.NaN, failed: 2 }, __proto__: { used: 1 } }, skills: { a: 0, b: 2 } }, T0);
  assert.equal(bad.prompts, 0);
  assert.equal(bad.turns, 0);
  assert.deepEqual(bad.tools, { Read: { used: 0, failed: 2 } });
  assert.deepEqual(bad.skills, { b: 2 });
  for (let i = 0; i < MAX_FILES + 25; i++) c = addTool(c, 'Read', { file_path: `f${i}` }, false, 0);
  assert.equal(Object.keys(c.files).length, MAX_FILES);
});

test('counters: the words: every General figure names what it counts, the scope says where and since when, empty tabs say so', () => {
  const fresh = emptyCounters(T0);
  const rows = generalRows(fresh);
  assert.equal(rows[0]![0], 'Counted since');
  assert.equal(rows[0]![1], dayLabel(T0));
  for (const [n, v] of rows) assert.ok(n && v && !EMPTY.test(n + v), `${n}: ${v}`);
  assert.equal(rows.find(([n]) => n === 'Cache hit')![1], '-');
  assert.match(scopeLine(fresh), /^Counted by Hungerbar in the desktop app on this PC since \d+ \w{3} \d{4}, helpers' work included\. Nothing from before is counted\.$/);
  assert.deepEqual(tabLines(fresh, 'Blocks'), ['No files touched yet.']);
  assert.deepEqual(tabLines(fresh, 'Items'), ['No tools used yet.']);
  assert.deepEqual(tabLines(fresh, 'Mobs'), ['No helpers ran yet.']);
  assert.equal(short(512), '512');
  assert.equal(short(96_400), '96.4k');
  assert.equal(short(1500), '1.5k');
  assert.equal(short(1_820_000), '1.82M');
  assert.equal(spent(40_000), '40 s');
  assert.equal(spent(12 * 60_000), '12 m');
  assert.equal(spent((3 * 60 + 58) * 60_000), '3 h 58 m');
  assert.equal(fileLabel('C:\\work\\desktop\\hooks\\register.tsx'), 'hooks/register.tsx');
  assert.equal(toolIcon('Read'), 'book');
  assert.equal(toolIcon('mcp__x__y'), 'chest');
});

/** Counters with many files, tools and helpers, long names included. */
function busy(): Counters {
  let c = emptyCounters(T0);
  for (let i = 0; i < 40; i++) {
    c = addTool(c, i % 3 ? 'Read' : 'Edit', { file_path: `C:/work/a/very/long/folder/name/with/parts/file-number-${i}-of-the-project.ts` }, i % 7 === 0, 10);
    c = addTool(c, `mcp__server__tool_with_a_long_name_${i}`, {}, false, 10);
    c = addTool(c, 'Agent', { subagent_type: `helper-type-${i % 9}` }, false, 1000 * i);
  }
  return addTurn(addPrompt(c), { durationMs: 3_600_000, usage: { input_tokens: 2_000_000, output_tokens: 99_000, cache_read_input_tokens: 9_000_000, cache_creation_input_tokens: 1 } });
}

test('counters: the tables hold as many rows as the picture has room for, the busiest first; the lines list them all', () => {
  const c = busy();
  const t = statsTables(c);
  assert.equal(t.General.length, PICTURE_ROWS.General);
  assert.equal(t.Blocks.rows.length, PICTURE_ROWS.Blocks);
  assert.equal(t.Items.rows.length, PICTURE_ROWS.Items);
  assert.equal(t.Mobs.length, PICTURE_ROWS.Mobs);
  assert.equal(t.Items.rows[0]!.name, 'Agent');
  assert.equal(tabLines(c, 'Items', 40).at(-1), 'and 3 more');
  for (const tab of ['General', 'Blocks', 'Items', 'Mobs'] as const) for (const l of tabLines(c, tab)) assert.ok(!EMPTY.test(l), l);
});

// ---------- the inventory ----------
const LISTS: Lists = {
  commands: [{ name: 'compact', description: 'Clear the history but keep a summary. Takes a while.', source: 'builtin' }, { name: 'drawio', description: 'Draw a diagram', source: 'user' }, { name: 'hb', description: 'Hungerbar', source: 'plugin' }],
  tools: [{ name: 'Read', description: 'Reads a file from the local filesystem.\nMore lines.', mcp: false }, { name: 'mcp__docs__search', description: 'Searches docs', mcp: true }],
  skills: ['drawio', 'tiktok'],
  kinds: { Explore: 'Fast agent for exploring codebases.' },
  agentTypes: ['Plan', 'Explore', 'teammate'],
};

test('inventory: the tabs from the real lists; a command seen run as a skill is a skill; helpers from what was offered and what ran', () => {
  const t = itemsOf(LISTS);
  assert.deepEqual(TABS, ['Commands', 'Skills', 'Tools', 'Helpers']);
  assert.deepEqual(t.Commands.map((i) => i.name), ['compact', 'hb']);
  assert.equal(t.Commands[0]!.about, 'Clear the history but keep a summary.');
  assert.deepEqual(t.Skills.map((i) => [i.name, i.about]), [['drawio', 'Draw a diagram'], ['tiktok', 'A skill Claude ran']]);
  assert.deepEqual(t.Tools.map((i) => [i.name, i.about, i.icon]), [['Read', 'Reads a file from the local filesystem.', 'book'], ['mcp__docs__search', 'Searches docs', 'chest']]);
  assert.deepEqual(t.Helpers.map((i) => [i.name, i.icon]), [['Explore', 'egg-explore'], ['Plan', 'egg-plan']]);
  assert.deepEqual(filterItems(t.Commands, 'SUMM').map((i) => i.name), ['compact']);
  assert.equal(filterItems(t.Commands, '  ').length, 2);
  assert.equal(firstLine('x'.repeat(100), 20).length, 20);
});

test('inventory: a press puts the command first and keeps the draft, a tool or helper at the caret; never anything that sends', () => {
  const cmd: Item = { kind: 'command', name: 'compact', about: '', icon: 'command' };
  assert.deepEqual(fillFor(cmd, { text: '', cursor: 0 }), { text: '/compact ', mode: 'replace' });
  assert.deepEqual(fillFor(cmd, { text: '   ', cursor: 3 }), { text: '/compact ', mode: 'replace' });
  assert.deepEqual(fillFor(cmd, { text: 'keep the tests', cursor: 4 }), { text: '/compact keep the tests', mode: 'replace', cursor: 9 });
  // a draft that is already a command: at the caret, nothing lost
  assert.deepEqual(fillFor(cmd, { text: '/model', cursor: 6 }), { text: ' /compact ', mode: 'insert' });
  const tool: Item = { kind: 'tool', name: 'Grep', about: '', icon: 'spyglass' };
  assert.deepEqual(fillFor(tool, { text: 'find it', cursor: 7 }), { text: ' use the Grep tool ', mode: 'insert' });
  assert.deepEqual(fillFor(tool, { text: 'find it ', cursor: 8 }), { text: 'use the Grep tool ', mode: 'insert' });
  const helper: Item = { kind: 'helper', name: 'Explore', about: '', icon: 'egg' };
  assert.deepEqual(fillFor(helper, { text: '', cursor: 0 }), { text: '@agent-Explore ', mode: 'insert' });
  for (const t of ['\n', '\r']) for (const i of [cmd, tool, helper]) assert.ok(!fillFor(i, { text: 'a', cursor: 1 }).text.includes(t), 'no line break: nothing is sent');
  assert.match(filledLine(cmd, true), /Press Enter to run it; nothing was sent/);
  assert.match(filledLine(helper, true), /Nothing was sent/);
  assert.match(filledLine(tool, false), /Nothing was sent/);
});

// ---------- the pictures ----------
const load = (rel: string): Promise<unknown> => import(pathToFileURL(path.join(DESK, rel)).href);
const { NAMES } = (await load('tools/textures/names.mjs')) as { NAMES: Record<string, { none?: boolean } | null> };
const { ALPHA } = (await load('tools/textures/pack.mjs')) as { ALPHA: string };

/** A made-up pack from the importer's names (the shapes test/desktop-budget.test.ts uses): no game file is read. */
function madeUpPack(): TexPack {
  const size = (n: string): [number, number] => (n.startsWith('item.') || n.startsWith('tile.') ? [16, 16] : n === 'window.creativeSearch' ? [195, 136] : n.startsWith('creative.tab') ? [26, 32]
    : n.startsWith('creative.') ? [12, 15] : n.startsWith('effect.') ? [24, 24] : n.startsWith('mob.') || n.startsWith('stat.') || n === 'slot.slot' ? [18, 18] : n.startsWith('widget.') ? [200, 20]
      : n.startsWith('tooltip.') || n.startsWith('slot.') ? [24, 24] : n.startsWith('menu.') ? [16, 16] : [10, 8]);
  const sprites: Record<string, TexSprite> = {};
  let seed = 11;
  const r = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
  for (const [n, spec] of Object.entries(NAMES)) {
    if (spec && spec.none) continue;
    const [w, h] = size(n);
    const pal = Array.from({ length: 4 }, (_, i) => '#' + [r(), r(), r()].map((v) => Math.floor(v * 255).toString(16).padStart(2, '0')).join('') + (i === 3 ? '80' : 'ff'));
    const rows = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => ((x + y) % 7 === 0 ? '.' : ALPHA[((x >> 3) + (y >> 2)) % 4]!)).join(''));
    const s = { w, h, pal, rows } as TexSprite & Record<string, unknown>;
    if (/^(widget|tooltip|slot.highlight)/.test(n)) s.nine = { w, h, border: { l: 3, t: 3, r: 3, b: 3 }, stretch: n === 'tooltip.frame', srcW: w, srcH: h };
    sprites[n] = s;
  }
  const glyphs: Record<string, { w: number; adv: number; rows: string[] }> = {};
  for (let c = 33; c < 127; c++) glyphs[String.fromCharCode(c)] = { w: 4, adv: 5, rows: ['1111', '1001', '1001', '1111', '1001', '1001', '1001', '0000'] };
  glyphs[' '] = { w: 3, adv: 4, rows: [] };
  return { v: 2, source: { label: 'made-up' }, sprites, font: { cell: 8, glyphs }, none: {} } as unknown as TexPack;
}
const SETS: [string, TexPack | null][] = [['ours', null], ['made-up pack', madeUpPack()]];
{
  const cache = process.env.HUNGERBAR_CACHE_DIR?.trim() || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'hungerbar');
  const local = path.join(DESK, '..', '..', '..', '..', 'share', 'design', 'desktop-theme', 'local');
  const found = [path.join(cache, 'textures', 'game.json'), ...(existsSync(local) ? readdirSync(local).filter((n) => /^game.*\.json$/i.test(n)).map((n) => path.join(local, n)) : [])].find((p) => existsSync(p));
  if (found) {
    try {
      const real = JSON.parse(readFileSync(found, 'utf8').replace(/^\uFEFF/, '')) as TexPack;
      if (real && real.sprites) SETS.push(['the pack imported on this PC', real]);
    } catch {
      // the made-up pack stands in
    }
  }
}
function withSet<T>(pack: TexPack | null, fn: () => T): T {
  K.useTextures(pack);
  try {
    return fn();
  } finally {
    K.useTextures(null);
  }
}

const ICONS = ['command', 'compass', 'nametag', 'bookquill', 'book-teal', 'book-blue', 'book-red', 'book-purple', 'book-green', 'book', 'quill', 'spyglass', 'shears', 'map', 'sign', 'egg', 'egg-explore', 'egg-plan', 'chest', 'anvil'];

test('pictures: the creative inventory with 45 real items and every effect, the F3 screen, the scoreboard and Statistics stay under the size rule in every set', () => {
  const items = Array.from({ length: 60 }, (_, i) => ({ icon: ICONS[i % ICONS.length]!, name: `item-${i}` }));
  const effects = Object.values(SCREEN_DEMO.inventory).flatMap((d) => {
    const m = (d.opts as unknown as { moments?: Record<string, number> }).moments;
    return S.inventoryEffects(d.view as never, { now: T0, clock: () => '21:40', ...(m ? { moments: m } : {}) });
  });
  const fx = [...new Map(effects.map((e) => [e.key, e])).values()];
  assert.ok(fx.length >= 6, 'every kind of effect');
  const lines = Array.from({ length: 30 }, (_, i) => `Line ${i}: a reading with a long tail of words that runs past the half of the screen`);
  const c = busy();
  for (const [name, pack] of SETS) {
    withSet(pack, () => {
      for (const scale of [2, 3]) {
        for (const tab of TABS) for (const q of ['', 'a very long search that runs past the field']) {
          const s = creativePicture(scale, tab, TABS, items.slice(0, 45), q, { effects: fx, idPrefix: 'hbi-' });
          assert.ok(s.length < PICTURE_MAX, `${name}: inventory ${tab} at ${scale}x: ${s.length}`);
          assert.ok(!/NaN|undefined/.test(s));
        }
        const d = debugPicture(scale, lines, lines);
        assert.ok(d.length < PICTURE_MAX, `${name}: debug ${d.length}`);
        const sb = scoreboardPicture(scale, [{ name: 'Session', value: '~62%', grey: true }, { name: 'Week', value: '93%' }, { name: 'Context', value: '41%' }, { name: 'Cost', value: '$1234' }, { name: 'Credits', value: '$45' }]);
        assert.ok(sb.length < PICTURE_MAX, `${name}: scoreboard ${sb.length}`);
        for (const tab of S.STAT_TABS) {
          const st = S.statistics(scale, tab, { data: statsTables(c), idPrefix: 'hbs-' });
          assert.ok(st.length < PICTURE_MAX, `${name}: statistics ${tab} ${st.length}`);
          assert.ok(!/NaN|undefined/.test(st));
        }
      }
    });
  }
});

test('pictures: the F3 lines are cut to their half; no reading draws a placeholder row; fit() scales a picture down to the pane', () => {
  const cut = cutLine('x'.repeat(200));
  assert.ok(cut.endsWith('..') && K.textWidth(cut) <= 194, cut);
  assert.equal(cutLine('Session: 62% left'), 'Session: 62% left');
  assert.ok(debugPicture(2, ['x'.repeat(200)], []).length < PICTURE_MAX);
  assert.ok(scoreboardPicture(2, []).length > 0);
  assert.deepEqual(fit('<svg xmlns="x" width="660" height="66" viewBox="0 0 330 33">', 1000), { w: 660, h: 66 });
  assert.deepEqual(fit('<svg xmlns="x" width="660" height="66" viewBox="0 0 330 33">', 330), { w: 330, h: 33 });
  assert.deepEqual(fit('not a picture', 1000), { w: 300, h: 150 });
});

// ---------- the contract ----------
test('the counters\' type is the contract\'s: counters.ts Counters has the fields of types/index.d.ts HbStats', () => {
  const body = (src: string, name: string) => {
    const m = new RegExp(`export type ${name} = \\{([\\s\\S]*?)\\n\\}`).exec(src);
    assert.ok(m, name);
    return [...m[1]!.replace(/\/\*\*[\s\S]*?\*\//g, '').matchAll(/^\s*(\w+):/gm)].map((x) => x[1]).sort();
  };
  const counters = readFileSync(path.join(DESK, 'hooks', 'screens', 'counters.ts'), 'utf8');
  const types = readFileSync(path.join(DESK, 'types', 'index.d.ts'), 'utf8');
  assert.deepEqual(body(counters, 'Counters'), body(types, 'HbStats'));
});
