// The mod's collectors with a fake engine (desktop/hooks/collect.ts): the Fable reading's background refresh through the
// terminal's own `hungerbar refresh usage` (no OAuth from the mod), at most once in
// 10 minutes for every session (a stamp file) and never while Hungerbar is off; and git's numbers (tracked files only,
// the new files counted from git status, no other git call).
import assert from 'node:assert/strict';
import { test } from 'node:test';

// collect.ts imports the engine's types ('claude-code'), which only the mod's own tsconfig resolves: it is loaded by a
// path the root type check does not follow, and typed here by what this file uses.
type EngineInterface = { readonly __engine: unique symbol };
type Live = { working: boolean; lastTurnEnd: number | null; askedAt: number | null; hit: number | null; compactions: number; effort: string | null; mode: string | null };
interface Collect {
  commandWords(cmd: string): string[];
  USAGE_RUN_TIMEOUT_MS: number; USAGE_TRY_EVERY_MS: number; USAGE_STAMP: string;
  dropFileCache(path?: string): void;
  fableReadingWords(): string; gitCountWords(): string; gitCountWordsOf(untracked: number | null): string;
  findTerminal($: EngineInterface): Promise<{ node: string; program: string } | null>;
  gatherInputs($: EngineInterface, live: Live, now: number, settings: { cacheTtl: '5m' | '1h' }, off?: boolean): Promise<unknown>;
  gitNow(): { status: string | null; shortstat: string | null } | null;
  maybeRefreshUsage($: EngineInterface, now: number, usagePath: string, x: { usageText: string | null; configText: string | null; env: Record<string, string | undefined>; stamp: string }): void;
  readCached($: EngineInterface, path: string, now: number): Promise<string | null>;
  refreshGit($: EngineInterface, cwd: string, now: number, due: boolean): Promise<boolean>;
  refreshResult(r: { exitCode: number; stdout: string; stderr: string }): string;
  resetGitCount(): void; resetUsageRefresh(): void; untrackedOf(status: string | null): number | null; usageRefreshing(): Promise<void>;
  readWho($: EngineInterface): Promise<{ user: string; host: string; elevated: boolean }>; resetWho(): void;
  readPrText($: EngineInterface, cacheDir: string, g: { root: string; head: string | null } | null, now: number): Promise<string | null>;
}
const COLLECT: string = '../desktop/hooks/collect.ts';
const {
  commandWords, dropFileCache, fableReadingWords, findTerminal, gatherInputs, gitCountWords, gitCountWordsOf, gitNow, maybeRefreshUsage, readCached,
  refreshGit, refreshResult, resetGitCount, resetUsageRefresh, untrackedOf, USAGE_RUN_TIMEOUT_MS, USAGE_STAMP, USAGE_TRY_EVERY_MS, usageRefreshing,
  readWho, resetWho, readPrText,
} = (await import(COLLECT)) as Collect;
import { prFileName } from '../src/desktop/sources.ts';

const NOW = Date.UTC(2026, 10, 16, 16, 10);   // ms
const S = Math.floor(NOW / 1000);
const NODE = 'C:/Program Files/nodejs/node.exe';
const PROG = 'C:/Users/u/AppData/Roaming/npm/node_modules/hungerbar/dist/hungerbar.mjs';
const USAGE = 'C:/Users/u/AppData/Local/hungerbar/acct-1/usage.json';
const CACHE = 'C:/Users/u/AppData/Local/hungerbar';
const STAMP = `${CACHE}/desktop-usage-try.json`;

type Run = { argv: readonly string[]; init?: { env?: Record<string, string>; timeoutMs?: number } };
interface Fake { $: EngineInterface; runs: Run[]; files: Map<string, string> }
function fake(o: { files?: Record<string, string>; statusLine?: unknown; env?: Record<string, string>; run?: (r: Run) => Promise<{ exitCode: number; stdout: string; stderr: string }>; noWrite?: boolean } = {}): Fake {
  const files = new Map(Object.entries({ [NODE]: '', [PROG]: '', ...o.files }));
  const runs: Run[] = [];
  const $ = {
    env: { get: async (k: string) => o.env?.[k] },
    fs: {
      read: async (p: string) => { const t = files.get(p); if (t === undefined) throw new Error('ENOENT'); return t; },
      exists: async (p: string) => files.has(p),
      write: async (p: string, t: string) => { if (o.noWrite) throw new Error('EACCES'); files.set(p, t); },
    },
    settings: { read: async (a: { key?: string }) => (a.key === 'statusLine' ? o.statusLine : undefined) },
    process: {
      run: async (argv: readonly string[], init?: Run['init']) => {
        const r: Run = { argv, ...(init ? { init } : {}) };
        runs.push(r);
        return o.run ? o.run(r) : { exitCode: 0, stdout: 'extra usage is off for this account; Fable 5\'s weekly 16% left (fetched now)\n', stderr: '' };
      },
    },
  } as unknown as EngineInterface;
  return { $, runs, files };
}
const usageText = (atS: number, lockUntil = 0) => JSON.stringify({ v: 1, at: atS, extra: null, scoped: [{ name: 'Fable', pct: 4, resets_at: S + 86400 }], lockUntil });
const ON = JSON.stringify({ network: { usageApi: true, scopedWeekly: true } });
const statusLine = { type: 'command', command: `"${NODE}" "${PROG}"` };
const kick = (f: Fake, now: number, usage: string | null, config: string | null = ON, env: Record<string, string | undefined> = {}) =>
  maybeRefreshUsage(f.$, now, USAGE, { usageText: usage, configText: config, env, stamp: STAMP });

test('usage refresh: an old reading with the opt-in on runs the terminal\'s program once, in the background', async () => {
  resetUsageRefresh();
  const f = fake({ statusLine });
  kick(f, NOW, usageText(S - 19 * 3600));
  assert.match(fableReadingWords(), /^Fable reading: 19 h old; refresh: running/);
  await usageRefreshing();
  assert.equal(f.runs.length, 1);
  assert.deepEqual(f.runs[0]!.argv, [NODE, PROG, 'refresh', 'usage']);
  assert.equal(f.runs[0]!.init?.timeoutMs, USAGE_RUN_TIMEOUT_MS);
  assert.match(fableReadingWords(), /refresh: ran just now: done \(extra usage is off/);
  // at most once in 10 minutes, while the file still reads old
  kick(f, NOW + 60_000, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(f.runs.length, 1);
  assert.match(fableReadingWords(), /refresh: waiting \(at most once in 10 min\); last try 1 min ago: done/);
  kick(f, NOW + USAGE_TRY_EVERY_MS, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(f.runs.length, 2, 'after 10 minutes it may run again');
});

test('usage refresh: the file is read again after a run (the read cache drops it)', async () => {
  resetUsageRefresh();
  dropFileCache();
  const f = fake({ statusLine, files: { [USAGE]: usageText(S - 19 * 3600) } });
  assert.equal(await readCached(f.$, USAGE, NOW), usageText(S - 19 * 3600));
  f.files.set(USAGE, usageText(S));
  assert.equal(await readCached(f.$, USAGE, NOW + 1000), usageText(S - 19 * 3600), 'cached for a minute');
  kick(f, NOW + 1000, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(await readCached(f.$, USAGE, NOW + 2000), usageText(S), 'read again after the run');
  dropFileCache();
});

test('usage refresh: a fresh reading, the opt-in off, offline, the back-off or no program: nothing runs, and the words say why', async () => {
  resetUsageRefresh();
  const f = fake({ statusLine });
  kick(f, NOW, usageText(S - 120));
  await usageRefreshing();
  assert.equal(f.runs.length, 0);
  assert.equal(fableReadingWords(), 'Fable reading: 2 min old; refresh: not needed');
  kick(f, NOW, usageText(S - 19 * 3600), JSON.stringify({ network: { usageApi: false } }));
  assert.equal(fableReadingWords(), "Fable reading: 19 h old; refresh: not allowed (the terminal's usage option is off)");
  kick(f, NOW, usageText(S - 19 * 3600), null);
  assert.equal(fableReadingWords(), "Fable reading: 19 h old; refresh: not allowed (the terminal's usage option is off)", 'no config: the defaults, off');
  kick(f, NOW, usageText(S - 19 * 3600), ON, { HUNGERBAR_OFFLINE: '1' });
  assert.equal(fableReadingWords(), 'Fable reading: 19 h old; refresh: not allowed (non-essential traffic is off here)');
  kick(f, NOW, usageText(S - 19 * 3600, S + 600), ON);
  assert.equal(fableReadingWords(), 'Fable reading: 19 h old; refresh: not allowed (the usage API asked to wait 10 min)');
  await usageRefreshing();
  assert.equal(f.runs.length, 0);
  const none = fake({ statusLine: { type: 'command', command: 'ccstatusline' }, files: { [PROG]: undefined as unknown as string } });
  none.files.delete(PROG);
  kick(none, NOW, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(none.runs.length, 0);
  assert.equal(fableReadingWords(), 'Fable reading: 19 h old; refresh: ran just now: not run (the terminal Hungerbar was not found)');
});

test('usage refresh: a failure is swallowed and reported', async () => {
  resetUsageRefresh();
  const boom = fake({ statusLine, run: async () => { throw new Error('timed out'); } });
  assert.doesNotThrow(() => kick(boom, NOW, usageText(S - 19 * 3600)));
  await usageRefreshing();
  assert.equal(boom.runs.length, 1);
  assert.equal(fableReadingWords(), 'Fable reading: 19 h old; refresh: ran just now: failed (it did not start or did not end in 20 s)');
  resetUsageRefresh();
  const exit = fake({ statusLine, run: async () => ({ exitCode: 1, stdout: '', stderr: 'boom\n' }) });
  kick(exit, NOW, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.match(fableReadingWords(), /failed \(exit 1: boom\)$/);
  // a broken engine (the settings throw, the env throws): still no throw
  resetUsageRefresh();
  const broken = { env: { get: async () => { throw new Error('x'); } }, settings: { read: async () => { throw new Error('x'); } }, fs: { read: async () => { throw new Error('x'); }, write: async () => undefined } } as unknown as EngineInterface;
  assert.doesNotThrow(() => maybeRefreshUsage(broken, NOW, USAGE, { usageText: usageText(S - 19 * 3600), configText: ON, env: {}, stamp: STAMP }));
  await usageRefreshing();
  assert.match(fableReadingWords(), /failed$/);
  // with no file access at all either: no throw, and no run
  resetUsageRefresh();
  const bare = { env: { get: async () => { throw new Error('x'); } } } as unknown as EngineInterface;
  assert.doesNotThrow(() => maybeRefreshUsage(bare, NOW, USAGE, { usageText: usageText(S - 19 * 3600), configText: ON, env: {}, stamp: STAMP }));
  await usageRefreshing();
  assert.match(fableReadingWords(), /not run \(the stamp file could not be written\)$/);
  // no usage.json at all: old, no time known
  resetUsageRefresh();
  kick(fake({ statusLine }), NOW, null);
  await usageRefreshing();
  assert.match(fableReadingWords(), /^Fable reading: no time known; refresh: ran just now: done/);
});

test('findTerminal: the statusLine command, setup\'s launcher, else the global npm folder; only a program that exists', async () => {
  assert.deepEqual(commandWords(`"${NODE}" "${PROG}"`), [NODE, PROG]);
  assert.deepEqual(commandWords(`'/usr/bin/node' '/usr/lib/node_modules/hungerbar/dist/hungerbar.mjs'`), ['/usr/bin/node', '/usr/lib/node_modules/hungerbar/dist/hungerbar.mjs']);
  assert.deepEqual(await findTerminal(fake({ statusLine }).$), { node: NODE, program: PROG });
  const cmd = `${CACHE}/statusline.cmd`;
  const launcher = fake({ statusLine: { command: `exec "${cmd}"` }, files: { [cmd]: `@echo off\r\n"${NODE.replace(/\//g, '\\')}" "${PROG.replace(/\//g, '\\')}"\r\n` } });
  launcher.files.set(PROG.replace(/\//g, '\\'), '');
  launcher.files.set(NODE.replace(/\//g, '\\'), '');
  assert.deepEqual(await findTerminal(launcher.$), { node: NODE.replace(/\//g, '\\'), program: PROG.replace(/\//g, '\\') });
  const npm = fake({ statusLine: undefined, env: { APPDATA: 'C:/Users/u/AppData/Roaming' } });
  assert.deepEqual(await findTerminal(npm.$), { node: 'node', program: PROG });
  const gone = fake({ statusLine });
  gone.files.delete(PROG);
  assert.equal(await findTerminal(gone.$), null);
});

test('usage refresh: a refused or failed fetch is not "done": exit 0 with "nothing fetched" or "usage API:" is "not fetched"', async () => {
  const ok = (stdout: string) => refreshResult({ exitCode: 0, stdout, stderr: '' });
  assert.equal(ok("extra usage is off for this account; Fable 5's weekly 16% left (fetched now)\n"), "done (extra usage is off for this account; Fable 5's weekly 16% left (fetched now))");
  // the terminal's own words (src/usage/refresh.ts usageSummary, refreshUsageNow; src/main.ts prints the one line, exit 0)
  assert.equal(ok('usage API: the login token was refused; the next try is in 10m\n'), 'not fetched (usage API: the login token was refused; the next try is in 10m)');
  assert.equal(ok('usage API: no Claude login token was found; the next try is in 10m\n'), 'not fetched (usage API: no Claude login token was found; the next try is in 10m)');
  assert.equal(ok('usage API: rate-limited; the next try is in 5m (nothing fetched now)\n'), 'not fetched (usage API: rate-limited; the next try is in 5m (nothing fetched now))');
  assert.equal(ok('a usage refresh is already running; nothing fetched\n'), 'not fetched (a usage refresh is already running; nothing fetched)');
  assert.equal(ok('the usage API is off (network.usageApi); nothing fetched\n'), 'not fetched (the usage API is off (network.usageApi); nothing fetched)');
  assert.match(ok('non-essential traffic is off here (HUNGERBAR_OFFLINE or CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC); nothing fetched\n'), /^not fetched \(non-essential traffic is off here/);
  assert.equal(ok(''), 'done (the terminal said nothing)');
  // a long fetched line is cut for the words, but still read whole for "(fetched now)"
  assert.match(ok('extra credits $1,234.00 left of $2,000.00; ' + 'Fable 5\'s weekly 16% left, '.repeat(6) + 'Opus 4\'s weekly 40% left (fetched now)'), /^done \(.{99}\.\.\.\)$/);
  // a non-zero exit is failed, with its code
  assert.equal(refreshResult({ exitCode: 2, stdout: '', stderr: '' }), 'failed (exit 2)');
  assert.equal(refreshResult({ exitCode: 1, stdout: '(fetched now)', stderr: 'hungerbar: boom\n' }), 'failed (exit 1: hungerbar: boom)');
  // and through a run: /hb status says not fetched while the reading stays old
  resetUsageRefresh();
  const refused = fake({ statusLine, run: async () => ({ exitCode: 0, stdout: 'usage API: the login token was refused; the next try is in 10m\n', stderr: '' }) });
  kick(refused, NOW, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(fableReadingWords(), 'Fable reading: 19 h old; refresh: ran just now: not fetched (usage API: the login token was refused; the next try is in 10m)');
  resetUsageRefresh();
  const exit3 = fake({ statusLine, run: async () => ({ exitCode: 3, stdout: '', stderr: '' }) });
  kick(exit3, NOW, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(fableReadingWords(), 'Fable reading: 19 h old; refresh: ran just now: failed (exit 3)');
});

test('usage refresh: at most once in 10 minutes across sessions and reloads, by the stamp file written before the run', async () => {
  resetUsageRefresh();
  const f = fake({
    statusLine,
    run: async () => {
      // the stamp is on disk before the terminal runs
      assert.deepEqual(JSON.parse(f.files.get(STAMP)!), { v: 1, at: stampWant });
      return { exitCode: 0, stdout: 'x (fetched now)\n', stderr: '' };
    },
  });
  let stampWant = NOW;
  assert.equal(USAGE_STAMP, 'desktop-usage-try.json');
  kick(f, NOW, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(f.runs.length, 1);
  // a reload (or another session: the module's memory is new, the files are the same): no run within 10 minutes
  for (const later of [1, 5, 9.9]) {
    resetUsageRefresh();
    kick(f, NOW + later * 60_000, usageText(S - 19 * 3600));
    await usageRefreshing();
    assert.equal(f.runs.length, 1, `${later} min later, after a reload: no run`);
  }
  assert.match(fableReadingWords(), /refresh: waiting \(at most once in 10 min\); last try 9 min ago$/);
  // and that session does not read the stamp again every 15 s: it waits on what the stamp said
  const reads = f.runs.length;
  kick(f, NOW + 10 * 60_000 - 1000, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(f.runs.length, reads);
  // 10 minutes after the stamp: another session may run, and writes the stamp first
  resetUsageRefresh();
  stampWant = NOW + USAGE_TRY_EVERY_MS;
  kick(f, NOW + USAGE_TRY_EVERY_MS, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(f.runs.length, 2);
  // a clock set back under 10 minutes holds too; a broken stamp does not stop the refresh for good
  resetUsageRefresh();
  kick(f, NOW + USAGE_TRY_EVERY_MS - 5 * 60_000, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(f.runs.length, 2, 'clock set back 5 min: no run');
  resetUsageRefresh();
  f.files.set(STAMP, 'not json');
  stampWant = NOW + 3 * USAGE_TRY_EVERY_MS;
  kick(f, stampWant, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(f.runs.length, 3, 'a stamp that does not read: run, and write a good one');
  // a stamp that cannot be written: no run (the 10 minute rule could not hold for the other sessions)
  resetUsageRefresh();
  const ro = fake({ statusLine, noWrite: true });
  kick(ro, NOW, usageText(S - 19 * 3600));
  await usageRefreshing();
  assert.equal(ro.runs.length, 0);
  assert.equal(fableReadingWords(), 'Fable reading: 19 h old; refresh: ran just now: not run (the stamp file could not be written)');
});

test('usage refresh: never while Hungerbar is off (gatherInputs with off)', async () => {
  const live: Live = { working: false, lastTurnEnd: null, askedAt: null, hit: null, compactions: 0, effort: 'high', mode: null };
  const engine = (f: Fake) => Object.assign(f.$ as object, {
    session: {
      usage: async () => { throw new Error('none'); }, model: async () => null, turns: async () => null, id: async () => 's',
      cwd: async () => null, version: async () => ({ version: 'x' }),
    },
    agent: { list: async () => [] },
  }) as unknown as EngineInterface;
  const acct = (usage: string) => {
    const f = fake({ statusLine, env: { USERPROFILE: 'C:/Users/u', LOCALAPPDATA: 'C:/Users/u/AppData/Local' } });
    // the account folder is the terminal's: write usage.json wherever the mod looks for it
    const base = engine(f);
    const read = (base as unknown as { fs: { read: (p: string) => Promise<string> } }).fs;
    const orig = read.read;
    read.read = async (p: string) => (/\/acct-[0-9a-f]{8}\/usage\.json$/.test(p) ? usage : p.endsWith('hungerbar.json') ? ON : orig(p));
    return { f, $: base };
  };
  resetUsageRefresh();
  dropFileCache();
  const off = acct(usageText(S - 19 * 3600));
  await gatherInputs(off.$, live, NOW, { cacheTtl: '5m' }, true);
  await usageRefreshing();
  assert.equal(off.f.runs.length, 0, 'off: the terminal is not asked');
  assert.equal(off.f.files.has(STAMP), false, 'off: no stamp written');
  assert.equal(fableReadingWords(), 'Fable reading: refresh not run (Hungerbar is off)');
  resetUsageRefresh();
  dropFileCache();
  const on = acct(usageText(S - 19 * 3600));
  await gatherInputs(on.$, live, NOW, { cacheTtl: '5m' }, false);
  await usageRefreshing();
  assert.equal(on.f.runs.length, 1, 'on: the refresh runs');
  assert.ok(on.f.files.has(STAMP), 'on: the stamp is in the Hungerbar cache folder');
  dropFileCache();
  resetUsageRefresh();
});

test('git: added and removed are git diff HEAD --shortstat (tracked files only); new files are counted from git status, with no other git call', async () => {
  resetGitCount();
  assert.equal(gitCountWords(), 'git numbers: not read yet');
  const STATUS = '# branch.oid abc\n# branch.head main\n1 .M N... 100644 100644 100644 a a a.txt\n? new.txt\n? docs/\n? b c.txt\n';
  const SHORT = ' 1 file changed, 1481 insertions(+), 345 deletions(-)\n';
  const f = fake({
    run: async (r) => {
      const a = r.argv;
      if (a.includes('rev-parse')) return { exitCode: 0, stdout: 'D:/w\nD:/w/.git\n.git\n', stderr: '' };
      if (a.includes('status')) return { exitCode: 0, stdout: STATUS, stderr: '' };
      if (a.includes('diff')) return { exitCode: 0, stdout: SHORT, stderr: '' };
      return { exitCode: 1, stdout: '', stderr: 'unexpected' };
    },
  });
  assert.equal(await refreshGit(f.$, 'D:/w', NOW, true), true);
  assert.deepEqual(f.runs.map((r) => r.argv.slice(1).filter((w) => !w.startsWith('-') && w !== 'D:/w')[0]), ['rev-parse', 'status', 'diff']);
  for (const r of f.runs) {
    assert.equal(r.argv[0], 'git');
    assert.ok(r.argv.includes('--no-optional-locks'), 'no optional locks');
    assert.equal(r.init?.env, undefined, 'no scratch index, no other environment');
    assert.ok(!r.argv.some((w) => /alias|read-tree|update-index|ls-files/.test(w)), 'no index work');
  }
  assert.equal(f.files.size, 2, 'no file written');
  assert.equal(gitNow()?.shortstat, SHORT, 'the shortstat as git gave it');
  assert.equal(gitCountWords(), 'git numbers: tracked files only; 3 new files not counted (a new folder counts as one)');
  // the words and the count
  assert.equal(untrackedOf(null), null);
  assert.equal(untrackedOf('# branch.head main\n'), 0);
  assert.equal(untrackedOf(STATUS), 3);
  assert.equal(untrackedOf('1 .M N... 100644 100644 100644 a a ?odd.txt\n'), 0, 'only lines that start with "? "');
  assert.equal(gitCountWordsOf(null), 'git numbers: tracked files only');
  assert.equal(gitCountWordsOf(0), 'git numbers: tracked files only; no new files');
  assert.equal(gitCountWordsOf(1), 'git numbers: tracked files only; 1 new file not counted (a new folder counts as one)');
  assert.equal(gitCountWordsOf(12), 'git numbers: tracked files only; 12 new files not counted (a new folder counts as one)');
  resetGitCount();
});

test('who: the names from the environment (the terminal\'s order), elevated by the terminal\'s own check, once per load', async () => {
  const lists: string[] = [];
  const who = (env: Record<string, string>, listOk: boolean) => {
    const f = fake({ env });
    Object.assign((f.$ as unknown as { fs: object }).fs, { list: async (p: string) => { lists.push(p); if (!listOk) throw new Error('EPERM'); return []; } });
    return readWho(f.$);
  };
  resetWho();
  assert.deepEqual(await who({ USERNAME: 'Alex', COMPUTERNAME: 'DESK', SystemRoot: 'C:\\Windows' }, false), { user: 'Alex', host: 'DESK', elevated: false });
  assert.deepEqual(lists, ['C:/Windows/System32/config/systemprofile'], 'the LocalSystem profile folder, listed once');
  assert.equal((await who({ USERNAME: 'Alex', SystemRoot: 'C:\\Windows' }, true)).elevated, false, 'found once per load: not asked again');
  assert.equal(lists.length, 1);
  resetWho();
  assert.equal((await who({ USERNAME: 'Alex', SystemRoot: 'C:\\Windows' }, true)).elevated, true, 'the folder lists: elevated');
  resetWho();
  assert.equal((await who({ USER: 'alex', HOSTNAME: 'box' }, true)).elevated, false, 'not Windows: the terminal reads the user id, which the mod cannot: false');
  assert.equal(lists.length, 2, 'and nothing is listed there');
  resetWho();
  assert.deepEqual(await who({ HUNGERBAR_USER: 'steve', HUNGERBAR_HOST: 'h', HUNGERBAR_ELEVATED: '1', USERNAME: 'Alex' }, false), { user: 'steve', host: 'h', elevated: true }, 'the terminal\'s test names win');
  resetWho();
  assert.deepEqual(await who({ LOGNAME: 'l' }, false), { user: 'l', host: '', elevated: false });
  resetWho();
});

test('the pull request: the terminal\'s PR cache file for the repo and branch, read like its other files; never gh', async () => {
  const head = 'ref: refs/heads/main\n';
  const name = prFileName('C:/work', head)!;
  const f = fake({ files: { [`${CACHE}/pr/${name}`]: '{"v":1}' } });
  dropFileCache();
  assert.equal(await readPrText(f.$, CACHE, { root: 'C:/work', head }, NOW), '{"v":1}');
  assert.equal(await readPrText(f.$, CACHE, { root: 'C:/work', head: '0123456789012345678901234567890123456789\n' }, NOW), null, 'a detached HEAD: none');
  assert.equal(await readPrText(f.$, CACHE, null, NOW), null, 'no git reading: none');
  assert.equal(await readPrText(f.$, CACHE, { root: 'C:/other', head }, NOW), null, 'another repo\'s file is not there');
  assert.equal(f.runs.length, 0, 'no process at all');
  dropFileCache();
});
