// the spare copy of the mod's saved data and putting it back after a power cut. The fake disk
// and store below answer as the app itself did when a throwaway plugin damaged its own store (2.1.337): a file that is no
// JSON makes $.store.get and set reject with "store file <path> is malformed", and a conditional write lands once.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'
import { defaultsFrom } from '../hooks/options.ts'
import { damagedPath, keepSpare, rescuedWords, rescueStore, resetSpare, SPARE_EVERY_MS, SPARE_FIRST_MS, SPARE_LOOK_MS, spareFrom, spareWords } from '../hooks/spare.ts'

const T0 = Date.UTC(2026, 11, 22, 7, 0, 0)
const FILE = 'C:/u/.claude/plugins/store/hungerbar_inline-abc123.json'
const DIR = 'C:/u/AppData/Local/hungerbar/spare'
const HIS = { 'options-v1': { ...defaultsFrom(), backdrop: 'world', reducedMotion: 'move', v: 5 }, 'house@s1': { rows: ['..lll..'] }, 'inv@s1': { items: { dirt: 6 } }, 'stats-v1': { prompts: 37 }, 'mode@s1': { v: 1, mode: 'auto' }, 'arm-log-v1': [{ at: 1 }] }

/** A PC: files with times and versions, and the app's store over one of them. */
function pc(store: Record<string, unknown> | string = HIS) {
  const files = new Map<string, { text: string; mtimeMs: number; version: number }>()
  const w = { now: T0, v: 1, files, writes: [] as string[], toasts: [] as string[], onWait: null as null | (() => void), gets: 0 }
  const put = (p: string, text: string) => { files.set(p, { text, mtimeMs: w.now, version: ++w.v }) }
  const need = (p: string) => { const f = files.get(p); if (!f) throw new Error(`fs failed: ENOENT ${p}`); return f }
  put(FILE, typeof store === 'string' ? store : JSON.stringify(store, null, 2))
  const parsed = (): Record<string, unknown> => {
    try { return JSON.parse(need(FILE).text) as Record<string, unknown> } catch { throw new Error(`hungerbar@inline: store file ${FILE.replace(/\//g, '\\')} is malformed (JSON Parse error: Unrecognized token)`) }
  }
  const $ = {
    env: { get: async (n: string) => ({ LOCALAPPDATA: 'C:\\u\\AppData\\Local' })[n] },
    store: { get: async (k: string) => { w.gets++; return parsed()[k] }, keys: async () => Object.keys(parsed()) },
    fs: {
      read: async (p: string) => need(p).text,
      write: async (p: string, d: string, o?: { ifVersion: number }) => {
        if (o) { if ((files.get(p)?.version ?? 0) !== o.ifVersion) return { isSet: false, version: files.get(p)?.version ?? 0 } }
        w.writes.push(p); put(p, d); return o ? { isSet: true, version: w.v } : undefined
      },
      stat: async (p: string) => { const f = need(p); return { size: f.text.length, mtimeMs: f.mtimeMs, version: f.version } },
      copy: async (a: string, b: string) => { files.set(b, { ...need(a), version: ++w.v }) },
      rename: async (a: string, b: string) => { files.set(b, need(a)); files.delete(a) },
    },
    clock: { now: async () => w.now, after: (_ms: number, f: () => void) => { w.onWait?.(); f() } },
    ui: { toast: (t: string) => { w.toasts.push(t) } },
  }
  return { w, $: $ as never, put, saved: () => parsed() }
}
const zeros = (n: number) => '\u0000'.repeat(n)
const slots = (files: Map<string, unknown>) => [...files.keys()].filter((p) => p.startsWith(DIR)).map((p) => p.slice(DIR.length + 1)).sort()
/** Lets a copy be made: the first look, then the copy. */
async function copyNow(p: ReturnType<typeof pc>) { await keepSpare(p.$); p.w.now += SPARE_FIRST_MS; return keepSpare(p.$) }

test('one copy a day, two files taking turns, everything in it but the passing keys', async () => {
  resetSpare()
  const p = pc()
  expect(await keepSpare(p.$)).toBe(false) // not in the first 2 minutes of a start
  expect(p.w.writes).toEqual([])
  p.w.now += SPARE_FIRST_MS
  expect(await keepSpare(p.$)).toBe(true)
  expect(slots(p.w.files)).toEqual(['saved-a.json']) // no part file left
  const a = spareFrom(p.w.files.get(`${DIR}/saved-a.json`)!.text)!
  expect(Object.keys(a.store).sort()).toEqual(['house@s1', 'inv@s1', 'options-v1', 'stats-v1'])
  expect(a.store['options-v1']).toEqual(HIS['options-v1'])
  expect(spareWords()).toMatch(/^spare copy of your settings and worlds: 22 Dec/)
  // the timer every 15 s costs nothing until the next look, and a look within the day writes nothing
  const gets = p.w.gets
  for (let i = 0; i < 20; i++) { p.w.now += 15_000; expect(await keepSpare(p.$)).toBe(false) }
  p.w.now += SPARE_LOOK_MS
  expect(await keepSpare(p.$)).toBe(false)
  expect(p.w.gets).toBe(gets)
  p.w.now += SPARE_EVERY_MS
  expect(await keepSpare(p.$)).toBe(true)
  expect(slots(p.w.files)).toEqual(['saved-a.json', 'saved-b.json'])
  p.w.now += SPARE_EVERY_MS
  expect(await keepSpare(p.$)).toBe(true) // the older one, a, is written again
  expect(p.w.files.get(`${DIR}/saved-a.json`)!.mtimeMs).toBeGreaterThan(p.w.files.get(`${DIR}/saved-b.json`)!.mtimeMs)
})

test('a damaged or an empty store never takes a good copy\'s place', async () => {
  resetSpare()
  const p = pc()
  await copyNow(p)
  const good = p.w.files.get(`${DIR}/saved-a.json`)!.text
  for (const bad of [zeros(500), '{}', '{"stats-v1":{}}', '{"options-v1":']) {
    p.put(FILE, bad)
    p.w.now += SPARE_EVERY_MS + SPARE_LOOK_MS
    expect(await keepSpare(p.$)).toBe(false)
  }
  expect(slots(p.w.files)).toEqual(['saved-a.json'])
  expect(p.w.files.get(`${DIR}/saved-a.json`)!.text).toBe(good)
})

test('after a power cut (a file of zeros) the next start puts the newest good copy back and keeps the damaged file', async () => {
  resetSpare()
  const p = pc()
  await copyNow(p)
  p.put(FILE, JSON.stringify({ ...HIS, 'stats-v1': { prompts: 50 } }))
  p.w.now += SPARE_EVERY_MS
  expect(await keepSpare(p.$)).toBe(true)
  p.put(FILE, zeros(173_521))
  resetSpare() // the PC started again
  expect(await rescueStore(p.$)).toBe('put back')
  expect(p.saved()['options-v1']).toEqual(HIS['options-v1'])
  expect(p.saved()['stats-v1']).toEqual({ prompts: 50 }) // the newer of the two
  expect(slots(p.w.files).filter((s) => s.startsWith('damaged-'))).toHaveLength(1)
  expect(rescuedWords()).toMatch(/^saved settings: were damaged, put back at this start from the spare copy of 23 Dec/)
  expect(p.w.toasts).toHaveLength(1)
  // the newest copy cut short too: the day before's serves
  p.put(`${DIR}/saved-b.json`, zeros(900))
  p.put(FILE, zeros(10))
  expect(await rescueStore(p.$)).toBe('put back')
  expect(p.saved()['stats-v1']).toEqual({ prompts: 37 })
})

test('it writes nothing when the store reads, is only busy, has no copy, is still being written, or another session was first', async () => {
  resetSpare()
  const fine = pc()
  expect(await rescueStore(fine.$)).toBe('fine')
  const busy = pc()
  ;(busy.$ as { store: { get: unknown } }).store.get = async () => { throw new Error('hungerbar@inline: store lock ELOCKED') }
  expect(await rescueStore(busy.$)).toBe('fine')
  const none = pc(zeros(40))
  expect(await rescueStore(none.$)).toBe('none')
  for (const p of [fine, busy, none]) expect(p.w.writes).toEqual([])
  const writing = pc()
  await copyNow(writing)
  writing.put(FILE, '{"options-v1":')
  writing.w.onWait = () => { writing.w.now += 1; writing.put(FILE, '{"options-v1":{"a":') }
  const n = writing.w.writes.length
  expect(await rescueStore(writing.$)).toBe('none')
  expect(writing.w.writes).toHaveLength(n)
  writing.w.onWait = () => { writing.put(FILE, JSON.stringify(HIS)) }
  expect(await rescueStore(writing.$)).toBe('put back')
  expect(writing.w.writes).toHaveLength(n)
  expect(rescuedWords()).toBeNull()
  // only the mod's own file in the app's store folder
  expect(damagedPath('x: store file C:\\u\\.claude\\plugins\\store\\other_inline-1.json is malformed (y)')).toBeNull()
  expect(damagedPath('x: store file C:\\u\\notes\\hungerbar.json is malformed (y)')).toBeNull()
  resetSpare()
})

// ---------- the whole mod, started on a damaged store ----------
const NOW = T0 + SPARE_EVERY_MS
const HOME = 'C:/u'
const ID = 's1'
type Limit = { kind: string; percentUsed: number; resetsAt?: string | null }
type World = { store: Map<string, unknown>; sets: string[]; optionAtomSets: number; rateLimits: Limit[]; clock: ReturnType<typeof mock.clock> }
/** The engine of section22.test.tsx, its store and files answered by the PC above. */
function engine(on: On, seed: Record<string, unknown> = {}, rateLimits: Limit[] = []): World {
  const w: World = { store: new Map(Object.entries(seed)), sets: [], optionAtomSets: 0, rateLimits, clock: mock.clock(on, { now: NOW }) }
  on('state.set', async (_, e, next) => {
    if ((e as { key?: string }).key === 'options') w.optionAtomSets++
    return next(e)
  })
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: w.rateLimits, cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
  on('session.id', () => ({ value: ID }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.330' } as never }))
  on('settings.read', () => ({ value: {} as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } as never }))
  on('command.register', () => ({ value: { command: 'hb' } as never }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: [] as never }))
  on('ui.close', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  on('command.run', () => ({}))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('classic.Stop', () => ({}) as never)
  on('classic.SessionStart', () => ({}) as never)
  return w
}

test('the whole mod started after a power cut: the copy is back before anything reads the store, so his options and his world show from the first reading and nothing of his is written over', async ($, on) => {
  resetSpare()
  const p = pc()
  await copyNow(p)
  p.put(FILE, zeros(173_521))
  const d = p.$ as { store: { get: (k: string) => Promise<unknown>; keys: () => Promise<string[]> }; fs: Record<string, (...a: unknown[]) => Promise<unknown>> }
  const w = engine(on, {}, [])
  const change = (f: (o: Record<string, unknown>) => void) => { const o = p.saved(); f(o); p.put(FILE, JSON.stringify(o, null, 2)) }
  // (a hook that throws is skipped by the kit; a deny reaches the mod as the app's own refusal does)
  const u = (x: unknown) => String(x).replace(/\\/g, '/') // the engine hands a path over the system's way
  const deny = (x: unknown) => ({ deny: String((x as Error).message) }) as never
  on('store.get', async (_, e) => { try { return { value: await d.store.get(e.key) } } catch (x) { return deny(x) } })
  on('store.keys', async () => { try { return { value: await d.store.keys() } } catch (x) { return deny(x) } })
  on('store.set', async (_, e) => { try { change((o) => { o[e.key] = JSON.parse(JSON.stringify(e.value)) }); return { value: undefined } } catch (x) { return deny(x) } })
  on('store.delete', async (_, e) => { try { change((o) => { delete o[e.key] }); return { value: undefined } } catch (x) { return deny(x) } })
  on('fs.read', async (_, e) => ({ value: (await d.fs.read!(u(e.path))) as never }))
  on('fs.stat', async (_, e) => ({ value: (await d.fs.stat!(u(e.path))) as never }))
  on('fs.exists', async (_, e) => ({ value: p.w.files.has(u(e.path)) }))
  on('fs.list', () => { throw new Error('ENOENT') })
  on('fs.write', async (_, e) => ({ value: (await d.fs.write!(u(e.path), (e as { data?: unknown; text?: unknown }).data ?? (e as { text?: unknown }).text, (e as { ifVersion?: number }).ifVersion === undefined ? undefined : { ifVersion: (e as { ifVersion?: number }).ifVersion })) as never }))
  on('fs.copy', async (_, e) => { await d.fs.copy!(u((e as { from: string }).from), u((e as { to: string }).to)); return { value: undefined } })
  on('ui.toast', () => ({ value: undefined }))
  const started = $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  for (let i = 0; i < 6; i++) await w.clock.advance(1_000)
  await started
  const hb = async (args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''
  const all = await hb('status all')
  expect(all).toMatch(/^saved settings: were damaged, put back at this start from the spare copy of 22 Dec/m)
  expect(all).not.toMatch(/could not be read/)
  expect(JSON.parse(/^options: (.*)$/m.exec(all)![1]!)).toMatchObject({ backdrop: 'world', reducedMotion: 'move' })
  expect(p.saved()['options-v1']).toMatchObject({ backdrop: 'world', reducedMotion: 'move' })
  expect(p.saved()['house@s1']).toMatchObject({ rows: ['..lll..'] })
  expect((p.saved()['inv@s1'] as { items: { dirt?: number } }).items.dirt).toBe(6)
  resetSpare()
})
