// The desktop mod's model (src/desktop/model.ts, milestone M1), held to three promises:
//   (a) purity: every module it reaches by its static imports is in src/core, src/hud or src/desktop and uses nothing
//       the mod's runtime lacks (no node:*, no process, no Buffer, no Date.now, no timers, no dynamic import());
//   (b) parity: for every golden fixture case the model's State is the terminal's (renderPayload's), and its marks,
//       engine lines, framed lines and offset are the ones renderHudLook computes for the same input, read from the
//       same sources (recorded from the terminal's own disk sources and replayed: the model asks exactly what the
//       terminal asked); its spans encode to the terminal's bytes, and memorySources over the recorded data gives the
//       same model;
//   (c) the bundle: esbuild bundles it for the neutral platform with no externals, the bundle holds no 'node:',
//       'process.', 'Buffer', 'import(' or 'require(', and it runs in a bare context with only the ES built-ins and
//       TextEncoder, TextDecoder and URL, drawing what the in-process model draws.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { build, type BuildOptions } from 'esbuild';
import ts from 'typescript';
import { detectDepth } from '../src/color.ts';
import { defaults, loadConfig, type Config } from '../src/config.ts';
import { DEMO_NOW, DEMOS, demoSources } from '../src/demo.ts';
import { desktopModel, memorySources, type DesktopModel, type SourcesData } from '../src/desktop/model.ts';
import { nowSec } from '../src/env.ts';
import { shiftHud } from '../src/hud/align.ts';
import { histSid } from '../src/hud/history.ts';
import { encode, hudGate, renderHudLook, type HudRender } from '../src/hud/look.ts';
import { budget } from '../src/layout.ts';
import { parsePayload, str } from '../src/payload.ts';
import { diskSources, renderPayload } from '../src/render.ts';
import { shownPath } from '../src/shown.ts';
import type { Sources } from '../src/state.ts';
import { cacheDir, readJson } from '../src/store.ts';
import { caseNames, loadCase, prepare, ROOT } from './harness.ts';

const MODEL = join(ROOT, 'src', 'desktop', 'model.ts');
const rel = (p: string): string => relative(ROOT, p).replace(/\\/g, '/');
const plain = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)) as T);

// ---------------------------------------------------------------------------------------------------------------------
// (a) purity
// ---------------------------------------------------------------------------------------------------------------------

/** Globals the mod's runtime does not have (or that read the clock or the process), as identifiers in code. */
const FORBIDDEN = new Set(['process', 'Buffer', 'require', 'module', 'exports', '__dirname', '__filename', 'global', 'globalThis', 'setTimeout', 'setInterval',
  'setImmediate', 'clearTimeout', 'clearInterval', 'clearImmediate', 'queueMicrotask', 'structuredClone', 'fetch', 'performance']);
/** Date's local-time readers and the locale's formatters: src/desktop takes the local time as an offset instead. */
const LOCAL_TIME = /^(?:get(?:FullYear|Month|Date|Day|Hours|Minutes|Seconds|Milliseconds|TimezoneOffset|Year)|toLocale\w*|toDateString|toTimeString)$/;
/** The desktop core's entry (src/desktop/index.ts): every file of it is held to the guard, and to the local-time rules. */
const CORE = join(ROOT, 'src', 'desktop', 'index.ts');
/** The folders the model may reach. */
const ALLOWED = ['src/core/', 'src/hud/', 'src/desktop/'];

/** An identifier that only names a property (x.process, { process: 1 }), not the global. */
function propertyName(n: ts.Identifier): boolean {
  const p = n.parent;
  return (ts.isPropertyAccessExpression(p) && p.name === n) || ((ts.isPropertyAssignment(p) || ts.isPropertySignature(p) || ts.isPropertyDeclaration(p)
    || ts.isMethodDeclaration(p) || ts.isMethodSignature(p) || ts.isEnumMember(p)) && p.name === n) || (ts.isQualifiedName(p) && p.right === n);
}

/** One module's static import specifiers (import and export ... from, types included) and what it uses that the mod lacks. */
function scan(file: string): { specs: string[]; problems: string[] } {
  const sf = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const specs: string[] = [], problems: string[] = [];
  const desk = rel(file).startsWith('src/desktop/');
  const at = (n: ts.Node): string => `${rel(file)}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`;
  const visit = (n: ts.Node): void => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) specs.push(n.moduleSpecifier.text);
    else if (ts.isImportEqualsDeclaration(n)) problems.push(`${at(n)}: import = require`);
    else if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) problems.push(`${at(n)}: import()`);
    else if (ts.isMetaProperty(n)) problems.push(`${at(n)}: import.meta`);
    else if (ts.isIdentifier(n) && FORBIDDEN.has(n.text) && !propertyName(n)) problems.push(`${at(n)}: ${n.text}`);
    else if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'Date' && n.name.text === 'now') problems.push(`${at(n)}: Date.now`);
    else if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'Date' && !n.arguments?.length) problems.push(`${at(n)}: new Date() (the clock)`);
    else if (desk && ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'Date') problems.push(`${at(n)}: Date() (the clock, as text)`);
    else if (desk && ts.isIdentifier(n) && n.text === 'Intl' && !propertyName(n)) problems.push(`${at(n)}: Intl (the locale)`);
    else if (desk && ts.isPropertyAccessExpression(n) && LOCAL_TIME.test(n.name.text)) problems.push(`${at(n)}: ${n.name.text} (local time)`);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { specs, problems };
}

/** Every module reached from `entry` by static imports, and the problems found on the way. */
function walk(entry: string): { files: string[]; problems: string[] } {
  const seen = new Set<string>(), problems: string[] = [], todo = [entry];
  while (todo.length) {
    const file = todo.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (!ALLOWED.some((d) => rel(file).startsWith(d))) problems.push(`${rel(file)}: outside ${ALLOWED.join(', ')}`);
    const s = scan(file);
    problems.push(...s.problems);
    for (const spec of s.specs) {
      if (!spec.startsWith('./') && !spec.startsWith('../')) { problems.push(`${rel(file)}: imports '${spec}'`); continue; }
      const to = resolve(dirname(file), spec);
      if (!existsSync(to)) { problems.push(`${rel(file)}: '${spec}' is not a file`); continue; }
      todo.push(to);
    }
  }
  return { files: [...seen].map(rel).sort(), problems };
}

test('(a) purity: the model, and every module of src/core, reaches only src/core, src/hud and src/desktop, and none of them uses node:*, process, Buffer, Date.now, timers or import()', (t) => {
  const w = walk(MODEL);
  assert.deepEqual(w.problems, [], 'nothing the mod lacks');
  for (const f of ['src/hud/draw.ts', 'src/core/state.ts', 'src/core/limits.ts', 'src/core/config.ts', 'src/core/totems.ts', 'src/core/shown.ts', 'src/hud/fable.ts', 'src/hud/vitals.ts'])
    assert.ok(w.files.includes(f), `it runs ${f}`);
  for (const f of ['src/hud/look.ts', 'src/hud/history.ts', 'src/render.ts', 'src/state.ts']) assert.ok(!w.files.includes(f), `it never reaches ${f}`);
  t.diagnostic(`the model reaches ${w.files.length} modules: ${w.files.join(', ')}`);
  // the whole desktop core (sources, view, moments, the HudView copy, the index) is pure too, with no local time
  const core = walk(CORE);
  assert.deepEqual(core.problems, [], 'nothing the mod lacks in the desktop core');
  for (const f of ['src/desktop/sources.ts', 'src/desktop/view.ts', 'src/desktop/moments.ts', 'src/desktop/hud-view.ts', 'src/desktop/index.ts', 'src/core/limits.ts', 'src/core/history.ts', 'src/core/shown.ts', 'src/core/git.ts', 'src/core/usage.ts'])
    assert.ok(core.files.includes(f), `the core runs ${f}`);
  for (const f of readdirSync(join(ROOT, 'src', 'desktop')).filter((n) => n.endsWith('.ts'))) assert.ok(core.files.includes(`src/desktop/${f}`), `src/desktop/${f} is guarded`);
  // the local-time rules find what they are for (a scratch scan of src/core/totems.ts's own local stamp, read as desktop code)
  const probe = ts.createSourceFile('x.ts', 'const d = new Date(1); d.getHours(); Date(); Intl.DateTimeFormat; d.getUTCHours();', ts.ScriptTarget.Latest, true);
  const hits: string[] = [];
  const look = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'Date') hits.push('Date()');
    if (ts.isIdentifier(n) && n.text === 'Intl') hits.push('Intl');
    if (ts.isPropertyAccessExpression(n) && LOCAL_TIME.test(n.name.text)) hits.push(n.name.text);
    ts.forEachChild(n, look);
  };
  look(probe);
  assert.deepEqual(hits.sort(), ['Date()', 'Intl', 'getHours'], 'the rules catch Date(), Intl and a local getter, and not getUTCHours');
  // every module of src/core is pure, the ones the model does not reach yet included (the history step, for one)
  for (const f of readdirSync(join(ROOT, 'src', 'core')).filter((n) => n.endsWith('.ts'))) assert.deepEqual(walk(join(ROOT, 'src', 'core', f)).problems, [], `src/core/${f}`);
  // the guard itself finds what it is for: the terminal's history reader uses node:fs and Buffer, look.ts reaches the env
  const io = walk(join(ROOT, 'src', 'hud', 'history.ts'));
  assert.ok(io.problems.some((p) => p.endsWith("imports 'node:fs'")) && io.problems.some((p) => p.endsWith(': Buffer')), io.problems.join('\n'));
  assert.ok(walk(join(ROOT, 'src', 'hud', 'look.ts')).problems.some((p) => p.startsWith('src/env.ts: outside')));
});

// ---------------------------------------------------------------------------------------------------------------------
// (b) parity over every golden fixture case
// ---------------------------------------------------------------------------------------------------------------------

/** The methods a Sources may have, then who's three. */
const METHODS = ['git', 'limits', 'usage', 'transcript', 'counts', 'history', 'pr', 'totems', 'shown', 'agents'] as const;
type Calls = Map<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

/** The sources with every answer recorded (a copy taken when it is given, before collect changes it), keyed by call. */
function record(src: Sources): { sources: Sources; calls: Calls } {
  const calls: Calls = new Map();
  const wrap = (name: string, f: AnyFn): AnyFn => (...a) => {
    const r = f(...a), key = `${name} ${JSON.stringify(a)}`;
    if (!calls.has(key)) calls.set(key, plain(r));
    return r;
  };
  const out: Record<string, unknown> = {};
  for (const m of METHODS) if (src[m]) out[m] = wrap(m, src[m] as AnyFn);
  if (src.who) out.who = { user: wrap('who.user', src.who.user), host: wrap('who.host', src.who.host), elevated: wrap('who.elevated', src.who.elevated) };
  return { sources: out as unknown as Sources, calls };
}

/** Sources that answer only what was recorded, with the same methods as `shape`; `asked` collects what they were asked. */
function replay(shape: Sources, calls: Calls, asked: Set<string>): Sources {
  const answer = (name: string): AnyFn => (...a) => {
    const key = `${name} ${JSON.stringify(a)}`;
    asked.add(key);
    assert.ok(calls.has(key), `the model asked ${key}, which the terminal never asked`);
    return plain(calls.get(key));
  };
  const out: Record<string, unknown> = {};
  for (const m of METHODS) if (shape[m]) out[m] = answer(m);
  if (shape.who) out.who = { user: answer('who.user'), host: answer('who.host'), elevated: answer('who.elevated') };
  return out as unknown as Sources;
}

/** The recorded answer of the first call to `name`, whatever its arguments. */
const first = <T>(calls: Calls, name: string): T | undefined => {
  for (const [k, v] of calls) if (k.startsWith(name + ' ')) return v as T;
  return undefined;
};

/** What renderHudLook drew, as the model keeps it. */
const marksOf = (h: HudRender): Record<string, unknown> => ({
  input: h.input, git: h.git, pr: h.pr, player: h.player, vitals: h.vitals, offhand: h.offhand, totem: h.totem, agents: h.agents, tiers: h.tiers,
  lines: h.lines, framed: h.framed, offset: h.offset,
});
const modelMarks = (m: DesktopModel): Record<string, unknown> => ({ input: m.input, ...m.marks, lines: m.lines, framed: m.framed, offset: m.offset });

/** Widths each case is drawn at: unknown (no centring), and 200 columns (a budget of 196: hud.align center moves it). */
const WIDTHS: ReadonlyArray<Record<string, string>> = [{}, { COLUMNS: '200' }];

let hudCases = 0, classicCases = 0, noData = 0;

for (const name of caseNames()) {
  test(`(b) parity: ${name}`, () => {
    const c = loadCase(name);
    const p0 = prepare(c);
    try {
      for (const width of WIDTHS) {
        // the case's own env, in colour unless it says otherwise, so the HUD's gate passes wherever the case allows it
        const env = { ...p0.env, FORCE_COLOR: p0.env.FORCE_COLOR ?? '3', ...width };
        const spawns: string[][] = [];
        let rec: ReturnType<typeof record> | undefined;
        const r = renderPayload(p0.stdin, { env, sources: (p, cfg, now, after) => (rec = record(diskSources(p, env, cfg, now, spawns, after))).sources });
        const p = parsePayload(p0.stdin);
        if (!r.state) {
          assert.equal(p, null, 'the terminal\'s no data is parsePayload\'s null');
          assert.equal(rec, undefined, 'no data reads no source');
          noData++;
          continue;
        }
        assert.ok(p && rec, 'a payload');
        const loaded = loadConfig(env), cfg = loaded.cfg, now = nowSec(env), b = budget(env, cfg);
        const gate = hudGate(cfg, loaded.error, detectDepth(cfg.color, cfg.colorDepth, env), env);
        // the marks the terminal's HUD path computes: drawn when its gate passed, else asked of it for the same State
        assert.equal(!!r.hud, gate.ok, 'the HUD drew exactly when its gate passed');
        const h: HudRender = r.hud ? { ...r.hud, text: r.text } : renderHudLook(r.state, p, rec.sources, cfg, 'truecolor', b);
        if (r.hud) hudCases++; else classicCases++;

        const asked = new Set<string>();
        const input = { payload: p, env, cwd: process.cwd(), cfgError: loaded.error !== null, budget: b };
        const m = desktopModel({ ...input, sources: replay(rec.sources, rec.calls, asked) }, cfg, now);
        assert.deepEqual([...asked].sort(), [...rec.calls.keys()].sort(), 'the model asks the sources exactly what the terminal asked');
        assert.deepEqual(plain(m.state), plain(r.state), 'the State is the terminal\'s');
        assert.deepEqual(plain(modelMarks(m)), plain(marksOf(h)), 'the engine\'s input, every layer\'s marks, the lines, the frame and the offset are renderHudLook\'s');
        if (r.hud && gate.ok) assert.equal(encode(m.offset ? shiftHud(m.framed, m.offset) : m.framed, gate.depth, cfg), r.text, 'the model\'s spans are the terminal\'s bytes');
        assert.equal(m.cfgError, loaded.error !== null);

        // memorySources over the recorded data (the shown-file as the disk source reads it) gives the same model
        const sid = histSid(str(p.session_id), str(p.transcript_path));
        const raw: Record<string, unknown> = {
          git: first(rec.calls, 'git'), limits: first(rec.calls, 'limits'), usage: first(rec.calls, 'usage') ?? null, transcript: first(rec.calls, 'transcript') ?? null,
          counts: first(rec.calls, 'counts'), hist: first(rec.calls, 'history') ?? null, pr: first(rec.calls, 'pr') ?? null,
          who: { user: first(rec.calls, 'who.user') ?? '', host: first(rec.calls, 'who.host') ?? '', elevated: first(rec.calls, 'who.elevated') ?? false },
          totems: first(rec.calls, 'totems'), agents: first(rec.calls, 'agents') ?? null,
          ...(sid ? { shown: readJson<unknown>(shownPath(cacheDir(env), sid)) } : {}),
        };
        for (const k of Object.keys(raw)) if (raw[k] === undefined) delete raw[k];
        const data = raw as SourcesData;
        assert.deepEqual(plain(desktopModel({ ...input, sources: memorySources(data, now) }, cfg, now)), plain(m), 'memorySources over the same data');
      }
    } finally {
      p0.cleanup();
    }
  });
}

test('(b) parity: the cases cover the HUD, classic and no data', (t) => {
  if (hudCases + classicCases + noData === 0) {
    t.skip('no parity case ran (a name pattern left them out)');
    return;
  }
  t.diagnostic(`renders: ${hudCases} drew the HUD, ${classicCases} were classic (the model held to renderHudLook on their State), ${noData} had no data`);
  assert.ok(hudCases >= 40 && classicCases >= 20 && noData >= 2, `${hudCases} HUD, ${classicCases} classic, ${noData} no data`);
});

// ---------------------------------------------------------------------------------------------------------------------
// (c) the bundle
// ---------------------------------------------------------------------------------------------------------------------

/** A demo situation as memorySources data, for the bundle's own run. */
function demoData(id: string, cfg: Config): SourcesData {
  const d = DEMOS[id]!, s = demoSources(d)(d.payload, cfg, DEMO_NOW);
  return {
    git: s.git(''), limits: { h5None: false, ...s.limits() }, usage: s.usage(), transcript: null, counts: s.counts(), hist: d.hist ?? null, pr: s.pr!(undefined),
    totems: s.totems!(), agents: s.agents!(),
  };
}

test('(c) bundle: esbuild bundles the model for the neutral platform with no Node in it, and the bundle runs in a bare context', async (t) => {
  /** The model bundled for esbuild's neutral platform with no externals: its text. */
  const bundle = async (o: BuildOptions): Promise<string> => {
    const r = await build({ entryPoints: [MODEL], bundle: true, platform: 'neutral', target: 'es2022', logLevel: 'silent', ...o, write: false });
    return r.outputFiles[0]!.text;
  };
  const code = await bundle({ format: 'esm' }), bytes = (s: string): number => new TextEncoder().encode(s).length;
  for (const bad of ['node:', 'process.', 'Buffer', 'import(', 'require(']) assert.ok(!code.includes(bad), `the bundle holds '${bad}'`);
  t.diagnostic(`src/desktop/model.ts bundled (neutral, ESM): ${bytes(code)} bytes, ${bytes(await bundle({ format: 'esm', minify: true }))} minified`);

  // a context with the ES built-ins and only the web APIs the mod's runtime has
  const ctx = vm.createContext({ TextEncoder, TextDecoder, URL });
  vm.runInContext(await bundle({ format: 'iife', globalName: 'HB' }), ctx);
  const HB = (ctx as { HB: typeof import('../src/desktop/model.ts') }).HB;
  assert.equal(vm.runInContext('typeof process + typeof Buffer + typeof setTimeout', ctx), 'undefinedundefinedundefined', 'a bare context');
  const cfg = defaults();
  cfg.network.scopedWeekly = true;
  cfg.hud.pr = 'on';
  for (const id of Object.keys(DEMOS)) {
    const d = DEMOS[id]!;
    const here = desktopModel({ payload: d.payload, sources: memorySources(demoData(id, cfg), DEMO_NOW) }, cfg, DEMO_NOW);
    const there = HB.desktopModel({ payload: d.payload, sources: HB.memorySources(demoData(id, cfg), DEMO_NOW) }, cfg, DEMO_NOW);
    assert.equal(JSON.stringify(there), JSON.stringify(here), `${id}: the bundle draws what the model draws`);
    // and the demo's own sources draw the same, but for the shown-file's step, which the demo has none of
    const demo = desktopModel({ payload: d.payload, sources: demoSources(d)(d.payload, cfg, DEMO_NOW) }, cfg, DEMO_NOW);
    assert.deepEqual(plain({ ...demo, totem: { ...demo.totem, shown: null } }), plain({ ...here, totem: { ...here.totem, shown: null } }), `${id}: the demo's sources`);
    assert.equal(demo.totem.shown, null);
    assert.equal(HB.parsePayload(JSON.stringify(d.payload)) !== null, true);
  }
  assert.equal(HB.parsePayload('﻿'), null, 'no data');
});
