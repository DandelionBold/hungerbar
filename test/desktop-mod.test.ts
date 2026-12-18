// The desktop mod's folder (desktop/), held from the terminal's side:
//   - desktop/hooks/core.js is current against src/ (scripts/build-desktop-core.mjs --check);
//   - the mod's HudView (desktop/types/index.d.ts) is src/desktop/hud-view.ts's, and its HudViewExtra is core.d.ts's;
//   - nonet: the mod's files and the core bundle hold no network ($.http, fetch), no gh spawn, and none of the calls the
//     mod must never make ($.prompt.submit, $.session.compact; $.theme.clear only in the /hb off path);
//   - the atoms register.tsx and state.ts each declare (the validator's rule) carry the same keys and shape tags.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESK = join(ROOT, 'desktop');
const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

/** Every code file of the mod, the engine-written types left out. */
function modFiles(dir = DESK): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) {
      if (n === '.claude-plugin' || n === 'node_modules') continue;
      out.push(...modFiles(p));
    } else if (/\.(ts|tsx|js|mjs|cjs|jsx|json)$/.test(n)) out.push(p);
  }
  return out;
}

test('desktop/hooks/core.js is current against src/ (a stale bundle fails here)', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-desktop-core.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

test('the mod\'s HudView is src/desktop/hud-view.ts\'s, and its HudViewExtra is core.d.ts\'s', () => {
  const block = (s: string, start: string, end: string) => {
    const i = s.indexOf(start);
    assert.ok(i >= 0, `found ${start}`);
    const j = s.indexOf(end, i);
    assert.ok(j > i, `found ${end}`);
    return s.slice(i, j).trim();
  };
  const types = read(join(DESK, 'types', 'index.d.ts'));
  assert.equal(block(types, '/** What the HUD draws.', '/** A one-shot moment'), block(read(join(ROOT, 'src', 'desktop', 'hud-view.ts')), '/** What the HUD draws.', 'export type HudOptions'));
  const ex = (s: string) => block(s, 'export interface HudViewExtra {', '\n}\n');
  assert.equal(ex(types), ex(read(join(DESK, 'hooks', 'core.d.ts'))));
});

test('nonet: no network but the update button, no gh, and none of the banned calls in the mod or the core bundle', () => {
  const files = modFiles().filter((f) => !f.includes(`${join('desktop', 'test')}`));
  assert.ok(files.some((f) => f.endsWith('core.js')) && files.some((f) => f.endsWith('register.tsx')), 'the scan sees the mod');
  const banned: [string, RegExp][] = [
    ['$.http', /\$\s*\.\s*http\b/],
    ['fetch(', /\bfetch\s*\(/],
    ['a gh spawn', /\[\s*['"`]gh(\.exe)?['"`]\s*,/],
    ['$.prompt.submit', /\.prompt\s*\.\s*submit\b/],
    ['$.session.compact', /\.session\s*\.\s*compact\b/],
    ['XMLHttpRequest / WebSocket', /\b(XMLHttpRequest|WebSocket|EventSource)\b/],
  ];
  const found: string[] = [];
  for (const f of files) {
    const text = read(f);
    for (const [name, re] of banned) if (re.test(text)) found.push(`${relative(ROOT, f)}: ${name}`);
    // $.theme.clear only in the /hb off path: inside a function named for "off"
    for (const line of clearsOutsideOff(text)) found.push(`${relative(ROOT, f)}:${line}: $.theme.clear outside /hb off`);
  }
  // the update button is the one exception: one question to GitHub, for one file of this project, and only from a press
  const update = join('desktop', 'hooks', 'update.ts');
  assert.deepEqual(found.filter((x) => !x.startsWith(`${update}: `)), []);
  const code = read(join(ROOT, update)).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  assert.equal(code.match(/\bfetch\s*\(/g)?.length, 1, 'one fetch in update.ts');
  assert.match(code, /\.fetch\(UPDATE_FILE\b/, 'it asks for the one file');
  assert.match(code, /UPDATE_FILE = 'https:\/\/raw\.githubusercontent\.com\/DandelionBold\/hungerbar\/main\/desktop\/\.claude-plugin\/plugin\.json'/);
  assert.deepEqual(files.filter((f) => !f.endsWith(update) && /\bpressUpdate\b/.test(read(f))).map((f) => relative(DESK, f)), [join('hooks', 'overlay.ts')], 'only the menu presses it');
  // the scan finds what it is for
  assert.ok(banned.every(([, re], i) => re.test(['$.http.get(u)', 'await fetch(u)', "run(['gh', 'pr'])", '$.prompt.submit(x)', '$.session.compact()', 'new WebSocket(u)'][i]!)));
  assert.deepEqual(clearsOutsideOff('async function reset() {\n  await $.theme.clear()\n}'), [2]);
  assert.deepEqual(clearsOutsideOff('$.theme.clear()'), [1]);
  assert.deepEqual(clearsOutsideOff('async function themeOff() {\n  await $.theme.clear()\n}'), []);
});

/** Lines (1-based) of a $.theme.clear that is not inside a function whose name says "off". */
function clearsOutsideOff(t: string): number[] {
  const lines = t.split('\n');
  const bad: number[] = [];
  lines.forEach((l, i) => {
    if (!/\.theme\s*\.\s*clear\b/.test(l)) return;
    for (let j = i; j >= 0; j--) {
      const f = /^\s*(?:export\s+)?(?:async\s+)?function\s+(\w+)/.exec(lines[j]!);
      if (f) {
        if (!/off/i.test(f[1]!)) bad.push(i + 1);
        return;
      }
    }
    bad.push(i + 1);
  });
  return bad;
}

test('register.tsx and state.ts declare the same atoms, with the same shape tags', () => {
  const atoms = (f: string) => [...read(join(DESK, 'hooks', f)).matchAll(/atom\(\{ plugin: '([^']+)', key: '([^']+)' \} as const, [^)]*?(?:\{ shape: '([^']+)' \})?\)/g)]
    .map((m) => `${m[1]}.${m[2]}:${m[3] ?? ''}`).sort();
  const reg = atoms('register.tsx'), st = atoms('state.ts');
  assert.ok(reg.length >= 6, 'register.tsx declares the atoms');
  assert.deepEqual(st, reg.filter((a) => st.some((s) => s.split(':')[0] === a.split(':')[0])), 'every atom state.ts uses matches register.tsx');
  for (const a of [...reg, ...st]) assert.ok(a.startsWith('hungerbar.'), `${a} is the plugin's own`);
});

test('plain names: nothing the Desktop user sees says phantom, netherite or totem', () => {
  const seen = ['hooks/register.tsx', 'hooks/state.ts', 'hooks/demo.ts', 'hooks/sites/band.tsx', 'hooks/collect.ts', 'hooks/look.ts', 'hooks/helpers.ts', '.claude-plugin/plugin.json']
    .map((f) => [f, read(join(DESK, f))] as const);
  // only string literals and template text count: what can reach the screen
  const shown = (s: string) => [...s.matchAll(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g)].map((m) => m[0]).join('\n');
  for (const [f, s] of seen) assert.doesNotMatch(shown(s), /phantom|netherite|totem/i, f);
});
