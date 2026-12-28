// Hygiene, held from the terminal's side:
//   - no file under desktop/ or src/ holds pixel data from a game pack: no PNG bytes (the signature, raw or in
//     base64), no long base64 run, no pack-shaped sprite ("sprites" with a palette) and no pack "rows" literal with
//     anything in it but a blank row; the one exception is the pack shipped on purpose, desktop/textures/game.json
//     (bundled so the mod shows the real look with no per-user import), which is left out of these scanners;
//     when a real pack exists on this PC (the run-time cache folder), none of its rows is written anywhere either;
//   - the only code that reads game files (a jar, a PNG, a Minecraft folder) is desktop/tools/textures/: nothing else
//     imports it, unzips, inflates or decodes a PNG, or opens a .jar or .png;
//   - nothing in desktop/ or src/desktop calls the network, spawns gh, or makes a banned call ($.prompt.submit,
//     $.session.compact, $.mcp.call); $.theme.clear only in the /hb off path.
// Each scanner is first shown to find what it is for, on samples written here.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESK = join(ROOT, 'desktop');
const TOOLS = join(DESK, 'tools', 'textures');
const rel = (p: string) => relative(ROOT, p).split(sep).join('/');
/** The one game pack shipped on purpose (bundled so the mod shows the real look with no per-user import). It is the
 *  deliberate exception to the "no committed pack" rule: its base64, sprites and rows are expected, so it is skipped. */
const BUNDLED = 'desktop/textures/game.json';

/** Every file under dir: node_modules and the engine-written types (.claude-plugin/types) left out. */
function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) {
      if (n === 'node_modules' || (n === 'types' && dirname(p).endsWith('.claude-plugin'))) continue;
      out.push(...filesUnder(p));
    } else out.push(p);
  }
  return out;
}
const CODE = /\.(ts|tsx|js|mjs|cjs|jsx|json|md|txt|svg|html|css)$/i;
const ALL = [...filesUnder(DESK), ...filesUnder(join(ROOT, 'src'))];
const TEXT = ALL.filter((f) => CODE.test(f)).map((f) => [f, readFileSync(f, 'utf8').replace(/\r\n/g, '\n')] as const);

// ---------- the scanners ----------
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** The PNG signature in base64 (a data URI's start), and a long run of base64 that is not plain hex (a colour table
 *  is hex: make-colors.js has one). */
const PNG_B64 = /iVBORw0KGgo/;
const B64_RUN = /[A-Za-z0-9+/]{100,}={0,2}/g;
function longBase64(t: string): string | null {
  for (const m of t.matchAll(B64_RUN)) if (!/^[0-9a-fA-F]+$/.test(m[0])) return m[0].slice(0, 40);
  return null;
}
/** A pack-shaped sprite: a "sprites" map whose entries carry a palette of colours. */
const PACK_SHAPE = /["']?sprites["']?\s*:\s*\{[\s\S]{0,400}?["']?pal["']?\s*:\s*\[\s*["']#[0-9a-fA-F]{6,8}["']/;
/** A row of a house's design (hooks/house.ts HOUSE_BLOCKS): 7 letters, no picture. */
const HOUSE_ROW = /^[.psbhlctrnwgdD]{7}$/;
/** A pack "rows" literal: `rows: [ '...', ... ]` (or "rows" in JSON), a list of strings, holding one that is not a
 *  blank row. (A list of objects, the Statistics table's rows, or a list that holds lists, a menu page's rows, is not a
 *  picture.) */
function packRow(t: string): string | null {
  for (const m of t.matchAll(/["']?rows["']?\s*:\s*\[(\s*['"`][^\]]*)\]/g)) {
    if (/,\s*\[/.test(m[1]!)) continue;
    for (const s of m[1]!.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) {
      const row = s[1] ?? s[2] ?? s[3] ?? '';
      if (HOUSE_ROW.test(row)) continue;
      if (/[^.]/.test(row)) return row.slice(0, 40);
    }
  }
  return null;
}

/** The game files: reading them is the importer's job alone. */
const IMPORTS_TOOLS = /(?:from\s*|import\s*\(\s*|require\s*\(\s*)['"`][^'"`]*tools\/textures\/[^'"`]*['"`]/;
const DECODES = /\bnode:zlib\b|['"]zlib['"]|\binflate(Raw)?(Sync)?\s*\(|\bunzip\w*\s*\(|\bdecodePng\b|\bopenSource\b|\bopenDir\b/;
const OPENS_GAME_FILE = /\b(readFile|readFileSync|createReadStream|openSync|open)\s*\(|\.fs\s*\.\s*read\s*\(/;
const GAME_PATH = /\.jar\b|\.png\b|\.minecraft\b|minecraft-assets|\/versions\//i;
function readsGameFile(t: string): string | null {
  if (IMPORTS_TOOLS.test(t)) return 'imports tools/textures';
  const d = DECODES.exec(t);
  if (d) return `decodes (${d[0]})`;
  for (const line of t.split('\n')) if (OPENS_GAME_FILE.test(line) && GAME_PATH.test(line)) return `opens a game file: ${line.trim().slice(0, 80)}`;
  return null;
}

/** The network and the calls the mod must never make. */
const BANNED: [string, RegExp][] = [
  ['$.http', /\$\s*\.\s*http\b/],
  ['fetch(', /\bfetch\s*\(/],
  ['XMLHttpRequest / WebSocket / EventSource / sendBeacon', /\b(XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/],
  ['a network module', /['"](node:)?(http|https|http2|net|tls|dgram|dns)['"]/],
  ['a gh, curl or wget spawn', /\[\s*['"`](gh|curl|wget)(\.exe)?['"`]\s*,/],
  ['$.prompt.submit', /\.prompt\s*\.\s*submit\b/],
  ['$.session.compact', /\.session\s*\.\s*compact\b/],
  ['$.mcp.call', /\.mcp\s*\.\s*call\b/],
];
/** The one exception: the update button's look at the mod's own plugin.json on GitHub, when it is pressed. The first of
 *  these calls only (the pattern has no g), and only to that address. */
const UPDATE_CALL = /\$\.http\.fetch\(UPDATE_FILE, /;
const UPDATE_FILE = "export const UPDATE_FILE = 'https://raw.githubusercontent.com/DandelionBold/hungerbar/main/desktop/.claude-plugin/plugin.json'";
const THEME_CLEAR = /\.theme\s*\.\s*clear\b/g;
/** Every $.theme.clear that is not in the /hb off path: inside a function named for "off", or a few lines under the
 *  'off' word of /hb. */
function themeClearsOutsideOff(t: string): number[] {
  const lines = t.split('\n');
  const bad: number[] = [];
  for (const m of t.matchAll(THEME_CLEAR)) {
    const at = t.slice(0, m.index).split('\n').length - 1;
    let fn = '';
    for (let i = at; i >= 0; i--) {
      const f = /^\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)|^\s*(?:export\s+)?const\s+(\w+)\s*=\s*(?:async\s*)?(?:\(|function)/.exec(lines[i]!);
      if (f) { fn = f[1] ?? f[2] ?? ''; break; }
    }
    const near = lines.slice(Math.max(0, at - 12), at + 1).join('\n');
    if (!/off/i.test(fn) && !/(['"`])off\1/.test(near)) bad.push(at + 1);
  }
  return bad;
}

test('hygiene: the scanners find what they are for', () => {
  assert.equal(longBase64('x = "' + 'QUJD'.repeat(40) + '"'), 'QUJD'.repeat(10));
  assert.equal(longBase64('const hex = "' + 'f0e1'.repeat(80) + '"'), null, 'a hex colour table is not base64');
  assert.match('<image href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUg"/>', PNG_B64);
  assert.match('{ "v": 2, "sprites": { "heart.full": { "w": 9, "h": 9, "pal": ["#ff1313ff"], "rows": [] } } }', PACK_SHAPE);
  assert.doesNotMatch('const s = PACK.sprites[name]', PACK_SHAPE);
  assert.equal(packRow("{ w: 3, h: 2, pal, rows: ['...', '.ab'] }"), '.ab');
  assert.equal(packRow('{ "rows": [".........", "........."] }'), null, 'a blank row is no picture');
  assert.equal(packRow("{ rows: [] }"), null);
  assert.equal(packRow("rows: [{ name: 'src/hud.ts', item: 'grass', v: [31, 0, 12] }]"), null, 'a table of objects is no picture');
  assert.equal(packRow("rows: ['Sky and seasons', ['skyTime', 'Time of day', 'noon']]"), null, 'a menu page is no picture');
  assert.equal(readsGameFile("import { decodePng } from '../tools/textures/png.mjs'"), 'imports tools/textures');
  assert.ok(readsGameFile("const z = await import('node:zlib')"));
  assert.ok(readsGameFile("const b = await $.fs.read(`${home}/.minecraft/versions/26.3/26.3.jar`)"));
  assert.equal(readsGameFile("const script = `${root}/tools/textures/import-textures.mjs`"), null, 'running the importer is not reading the game');
  assert.equal(readsGameFile("// a client jar's version ('.../versions/26.3/26.3.jar' -> 26.3)"), null, 'naming a path reads nothing');
  const hits = (s: string) => BANNED.filter(([, re]) => re.test(s)).map(([n]) => n);
  assert.deepEqual(hits('$.http.get(u)'), ['$.http']);
  assert.deepEqual(hits('await fetch(u)'), ['fetch(']);
  assert.deepEqual(hits("import http from 'node:https'"), ['a network module']);
  assert.deepEqual(hits("run(['gh', 'pr', 'view'])"), ['a gh, curl or wget spawn']);
  assert.deepEqual(hits('$.prompt.submit(x)'), ['$.prompt.submit']);
  assert.deepEqual(hits('await $.session.compact()'), ['$.session.compact']);
  assert.deepEqual(hits("await $.mcp.call('x', 'y', {})"), ['$.mcp.call']);
  assert.deepEqual(hits('xmlns="http://www.w3.org/2000/svg"'), [], 'an SVG namespace is not a network call');
  assert.deepEqual(themeClearsOutsideOff('async function setOff($) {\n  await $.theme.clear()\n}\n'), []);
  assert.deepEqual(themeClearsOutsideOff("switch (word) {\n  case 'off':\n    await $.theme.clear()\n}\n"), []);
  assert.deepEqual(themeClearsOutsideOff('async function arm($) {\n  await $.theme.clear()\n}\n'), [2]);
});

test('hygiene: the scan sees the mod and the terminal (the files it is for are there)', () => {
  const names = ALL.map(rel);
  for (const f of ['desktop/hooks/register.tsx', 'desktop/hooks/core.js', 'desktop/hooks/look/kit.js', 'desktop/hooks/look/hud.js', 'desktop/hooks/textures.ts', 'desktop/tools/textures/import-textures.mjs', 'src/desktop/view.ts', 'desktop/.claude-plugin/plugin.json']) {
    assert.ok(names.includes(f), f);
  }
  assert.ok(TEXT.length > 50, `${TEXT.length} text files`);
});

test('hygiene: no file under desktop/ or src/ holds PNG bytes, a long base64 run, a pack-shaped sprite or a pack row', () => {
  const found: string[] = [];
  for (const f of ALL) {
    if (rel(f) === BUNDLED) continue; // the bundled pack is shipped on purpose
    const b = readFileSync(f);
    if (b.includes(PNG_SIG)) found.push(`${rel(f)}: PNG signature bytes`);
    if (/\.png$/i.test(f)) found.push(`${rel(f)}: a PNG file`);
    if (/\.json$/i.test(f) && /"sprites"\s*:/.test(b.toString('utf8'))) found.push(`${rel(f)}: a pack JSON`);
  }
  for (const [f, t] of TEXT) {
    if (rel(f) === BUNDLED) continue; // the bundled pack: base64, a pack shape and rows are expected here
    if (PNG_B64.test(t)) found.push(`${rel(f)}: a PNG in base64`);
    const run = longBase64(t);
    if (run) found.push(`${rel(f)}: a long base64 run (${run}...)`);
    // (the mod's own tests make up small packs in code; the next test holds them against a real pack)
    if (rel(f).startsWith('desktop/test/')) continue;
    if (PACK_SHAPE.test(t)) found.push(`${rel(f)}: a pack-shaped sprite`);
    const row = packRow(t);
    if (row !== null) found.push(`${rel(f)}: a pack row literal ("${row}")`);
  }
  assert.deepEqual(found, []);
});

test('hygiene: no row of a real pack on this PC is written under desktop/ or src/ (skipped when none is here)', (t) => {
  const cache = process.env.HUNGERBAR_CACHE_DIR?.trim() || join(process.env.LOCALAPPDATA || join(os.homedir(), 'AppData', 'Local'), 'hungerbar');
  const candidates = [join(cache, 'textures', 'game.json')];
  const packs = candidates.filter((p) => existsSync(p));
  if (!packs.length) {
    t.skip('no imported pack on this PC');
    return;
  }
  const rows = new Set<string>();
  for (const p of packs) {
    try {
      const pack = JSON.parse(readFileSync(p, 'utf8')) as { sprites?: Record<string, { rows?: string[] }> };
      for (const s of Object.values(pack.sprites ?? {})) for (const r of s.rows ?? []) if (r.length >= 12 && new Set(r).size >= 4) rows.add(r);
    } catch {
      // an unreadable pack has no rows to look for
    }
  }
  const found: string[] = [];
  for (const [f, text] of TEXT) { if (rel(f) === BUNDLED) continue; for (const r of rows) if (text.includes(r)) { found.push(rel(f)); break; } }
  assert.deepEqual(found, [], `${rows.size} rows looked for`);
});

test('hygiene: the only code that reads game files is desktop/tools/textures/', () => {
  const found: string[] = [];
  for (const [f, t] of TEXT) {
    if (f.startsWith(TOOLS + sep) || /\.(md|txt|json)$/i.test(f) || rel(f) === 'desktop/test/big-pack.ts') continue; // (big-pack.ts: the importer's names, for a made-up pack of its size)
    const why = readsGameFile(t);
    if (why) found.push(`${rel(f)}: ${why}`);
  }
  assert.deepEqual(found, []);
  // and the importer is where the reading is
  const tools = TEXT.filter(([f]) => f.startsWith(TOOLS + sep)).map(([, t]) => t).join('\n');
  assert.match(tools, /zlib/, 'the importer inflates the jar and the PNGs');
  assert.match(tools, /\.jar/i, 'the importer opens a jar');
});

test('hygiene: nothing in desktop/ or src/desktop calls the network or a banned call; $.theme.clear only in /hb off', () => {
  const scope = TEXT.filter(([f]) => f.startsWith(DESK + sep) || f.startsWith(join(ROOT, 'src', 'desktop') + sep)).filter(([f]) => !/\.(md|txt)$/i.test(f) && !rel(f).startsWith('desktop/test/')); // (the mod's tests play the app: they submit prompts to it)
  assert.ok(scope.some(([f]) => f.endsWith('core.js')) && scope.some(([f]) => f.endsWith('view.ts')), 'the scan sees the mod and src/desktop');
  const found: string[] = [];
  for (const [f, t] of scope) {
    const own = rel(f) === 'desktop/hooks/update.ts' ? t.replace(UPDATE_CALL, '') : t;
    for (const [name, re] of BANNED) if (re.test(own)) found.push(`${rel(f)}: ${name}`);
    for (const line of themeClearsOutsideOff(t)) found.push(`${rel(f)}:${line}: $.theme.clear outside /hb off`);
  }
  const update = scope.find(([f]) => rel(f) === 'desktop/hooks/update.ts')?.[1] ?? '';
  assert.ok(update.includes(UPDATE_FILE) && UPDATE_CALL.test(update), 'the update button asks for that one file');
  assert.deepEqual(found, []);
});
