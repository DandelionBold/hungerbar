// Job 1: the sky follows the real clock for everyone: Sky time is My clock by default, an older version's stored Session
// (its default) moves there once with everything else kept, and the sky glides over. Job 2: New Year's title, the game's big
// numbers in front of the chat for the last ten seconds, then the greeting with the year. Our own drawings only.
import { barAt } from '../hooks/look/winter.js'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { demoView } from '../hooks/demo.ts'
import { GLIDE_MIN, GLIDE_MS, hudSvg, outScreen, shortTicks, skyAt, skySpans, skyTick, windowSvg } from '../hooks/look/hud.js'
import * as K from '../hooks/look/kit.js'
import { AHEAD_MS, standing, TITLE_MS, titleAt, titleNear, titleNextAt, titles, titlesOf } from '../hooks/look/newyear.js'
import { optionDefaults } from '../hooks/look/screens.js'
import { STATES } from '../hooks/look/states.js'
import { windowLayout } from '../hooks/look/world.js'
import { defaultsFrom, hadSessionSky, loadOptions, lookOptions, migrate, OPTIONS_V, optionsFrom, resetOptionsCache, saveOptions, SKY_KEY, skyOpts } from '../hooks/options.ts'
import { windowScene } from '../hooks/sites/backdrop.ts'
import { resetSkyGlide, skyGlideFor } from '../hooks/sites/band.tsx'
import { textRows, titlePlace, titleRows } from '../hooks/sites/title-box.ts'

const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN
const at = (y: number, m: number, d: number, h = 12, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s).getTime()
const T = at(2027, 1, 1, 0)
const mins = (now: number) => { const d = new Date(now); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 + d.getMilliseconds() / MIN }
type Patch = Record<string, unknown>
const normal = STATES.normal!.view as unknown as { five: object; world: object }
const ultra = { ...normal, five: { left: 0, resetMs: null, resetLabel: null, ultra: true }, working: false }
const died = { ...normal, five: { left: 0, resetMs: T + HOUR, resetLabel: '01:00', day: 'out' }, working: false }
const banned = { ...normal, week: { left: 0, resetMs: T + 9 * HOUR, resetLabel: 'FRI' }, working: false }

// ---------- job 1 ----------
test('Sky time is My clock by default: the options, the Options screen and the look agree, and the sky is the time on this PC', () => {
  expect(defaultsFrom().skyTime).toBe('clock')
  expect((optionDefaults() as { skyTime: string }).skyTime).toBe('clock')
  // (Session stays a choice, by the install option too)
  expect(defaultsFrom({ skyTime: 'session' }).skyTime).toBe('session')
  const NOON = at(2026, 6, 3, 12), NIGHT = at(2026, 6, 3, 0)
  // a 5-hour window at its end (its own sky: evening) at noon, and at its start (its own sky: morning) at midnight
  for (const [now, left, tick] of [[NOON, 6, 6000], [NIGHT, 99, 18000]] as const) {
    const v = { ...normal, five: { left, resetMs: now + (left / 100) * 5 * HOUR, resetLabel: 'x' } }
    const sky = skyOpts(defaultsFrom(), { now, localMinutes: mins(now) })
    expect(skyTick(v as never, { ...sky, now } as never)).toBe(tick)
    expect(skyTick(v as never, { ...skyOpts(defaultsFrom({ skyTime: 'session' }), { now, localMinutes: mins(now) }), now } as never)).not.toBe(tick)
  }
})

test('an older version\'s stored Session moves to My clock once, and every other stored value stays; Session chosen since is kept', () => {
  expect(OPTIONS_V).toBe(5)
  const his = { ...defaultsFrom(), skyTime: 'session', motion: 'gentle', worldSeasons: false, veil: 35, backdrop: 'world', worldSeed: 'abc', v: 4 }
  expect(migrate(his)).toEqual({ ...his, skyTime: 'clock' })
  for (const skyTime of ['clock', 'noon', 'sunset', 'night']) expect(migrate({ ...his, skyTime })).toEqual({ ...his, skyTime })
  // (from every older version)
  for (const v of [undefined, 1, 2, 3, 4]) expect(optionsFrom({ v, skyTime: 'session' }, { skyTime: 'session' }).skyTime).toBe('clock')
  // a v: 5 one is a choice
  expect(optionsFrom({ ...his, v: 5 }).skyTime).toBe('session')
  expect([{ v: 4, skyTime: 'session' }, { skyTime: 'session' }, { v: 5, skyTime: 'session' }, { v: 4, skyTime: 'noon' }, null, 'x', []].map(hadSessionSky)).toEqual([true, true, false, false, false, false, false])
})

/** A plain host for loadOptions and the glide: a store and the atom. */
function host(store: Record<string, unknown>) {
  const w = { store: new Map(Object.entries(store)), sets: [] as string[], atom: undefined as unknown }
  const $ = {
    store: { get: async (k: string) => structuredClone(w.store.get(k)), set: async (k: string, v: unknown) => { w.sets.push(k); w.store.set(k, structuredClone(v)) } },
    state: { get: async () => ({ value: w.atom }), set: async (_: unknown, v: unknown) => { w.atom = v } },
  }
  return { w, $: $ as never }
}
test('the store: the older object is written again once as v: 5, and never again; a Session chosen then stays through a new start', async () => {
  resetOptionsCache()
  const { w, $ } = host({ 'options-v1': { ...defaultsFrom(), skyTime: 'session', motion: 'gentle', v: 4 } })
  expect(await loadOptions($)).toMatchObject({ skyTime: 'clock', motion: 'gentle' })
  expect(w.store.get('options-v1')).toMatchObject({ v: 5, skyTime: 'clock', motion: 'gentle' })
  expect(w.store.get(SKY_KEY)).toEqual({ v: 1, glide: null, sky: 'session' })
  await saveOptions($, { ...defaultsFrom(), skyTime: 'session', motion: 'gentle' })
  resetOptionsCache()
  w.sets.length = 0
  expect((await loadOptions($)).skyTime).toBe('session')
  expect(w.sets).toEqual([])
  resetOptionsCache()
})

test('the change glides over an hour from the session\'s sky, never jumps: with the options already moved, before they are, and in a session that was drawing', async () => {
  const START = at(2026, 6, 3, 21), clock = defaultsFrom(), session = defaultsFrom({ skyTime: 'session' })
  // early in its 5 hours: the session's sky is a morning, the clock's a night
  const v = { ...normal, five: { left: 90, resetMs: START + 4.5 * HOUR, resetLabel: 'x' } } as never
  const own = skyTick(v, { ...skyOpts(session, { now: START, localMinutes: mins(START) }), now: START } as never)
  const shownAt = async ($: never, o: typeof clock, now: number) => {
    const skyGlide = await skyGlideFor($, v, o, now)
    return skyTick(v, { ...skyOpts(o, { now, localMinutes: mins(now) }), skyGlide, now } as never)
  }
  const night = skyTick(v, { ...skyOpts(clock, { now: START, localMinutes: mins(START) }), now: START } as never)
  expect(Math.abs(shortTicks(own - night))).toBeGreaterThan(5000)
  const cases: [string, Record<string, unknown>, boolean][] = [
    ['moved', { [SKY_KEY]: { v: 1, glide: null, sky: 'session' }, 'options-v1': { ...clock, v: 5 } }, false],
    ['before', { [SKY_KEY]: { v: 1, glide: null }, 'options-v1': { ...session, v: 4 } }, false],
    ['drawing', { [SKY_KEY]: { v: 1, glide: null }, 'options-v1': { ...session, v: 4 } }, true],
  ]
  for (const [name, store, drawing] of cases) {
    resetSkyGlide()
    const { $ } = host(store)
    if (drawing) expect(await shownAt($, session, START - MIN)).toBe(skyTick(v, { ...skyOpts(session, { now: START - MIN, localMinutes: mins(START - MIN) }), now: START - MIN } as never))
    let last = await shownAt($, clock, START)
    expect([name, Math.abs(shortTicks(last - own)) < GLIDE_MIN]).toEqual([name, true])
    for (let t = START + MIN; t <= START + GLIDE_MS; t += MIN) {
      const now = await shownAt($, clock, t)
      expect([name, t, Math.abs(shortTicks(now - last)) < GLIDE_MIN]).toEqual([name, t, true])
      last = now
    }
    expect([name, last]).toEqual([name, 16000])
  }
  // his clock's sky already chosen: nothing glides from a session's sky that never showed
  resetSkyGlide()
  expect(await skyGlideFor(host({ [SKY_KEY]: { v: 1, glide: null }, 'options-v1': { ...clock, v: 4 } }).$, v, clock, START)).toBe(null)
  resetSkyGlide()
})

test('the world\'s night by the clock is the clock\'s, near the 5-hour reset too', () => {
  const now = at(2026, 6, 3, 18), v = { ...normal, five: { left: 10, resetMs: now + 50 * MIN, resetLabel: 'x', day: 'moon' } } as never
  const spans = skySpans(v, { ...skyOpts(defaultsFrom(), { now, localMinutes: mins(now) }), now } as never, now) as { night: number[][] }
  const dark = (t: number) => 1 - Number((skyAt(skyTick(v, { ...skyOpts(defaultsFrom(), { now: t, localMinutes: mins(t) }), now: t } as never)) as { b: number }).b) > 0.5
  expect(spans.night.length).toBe(1)
  for (const t of [now - HOUR, now, now + 30 * MIN, now + HOUR, now + 110 * MIN]) expect([t, spans.night.some(([a, b]) => t >= a! && t < b!)]).toEqual([t, dark(t)])
})

// ---------- job 2 ----------
test('the titles: 10 to 1, one a second, yellow then red for 3, 2, 1; then the greeting in gold with the year, at the game\'s default times', () => {
  const Y = '#FFFF55', R = '#FF5555'
  const each = Array.from({ length: 10 }, (_, k) => titleAt(T, T - (10 - k) * SEC)!)
  expect(each.map((t) => [t.text, t.color, t.alpha, t.sub])).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => [String(n), n > 3 ? Y : R, 1, null]))
  expect([titleAt(T, T - 10_001), titleAt(T, T - 9001)?.text, titleAt(T, T - 9000)?.text, titleAt(T, T - 1)?.text]).toEqual([null, '10', '9', '1'])
  expect(titleAt(T, T + 1000)).toMatchObject({ text: 'Happy New Year!', color: '#FFAA00', sub: '2027', alpha: 1 })
  // in over 10 ticks, 70 there, out over 20
  expect([0, 100, 400, 500, 3999].map((ms) => titleAt(T, T + ms)!.alpha)).toEqual([0.2, 0.4, 1, 1, 1])
  const out = [4000, 4300, 4600, 4900].map((ms) => titleAt(T, T + ms)!.alpha)
  expect([...out].sort((a, b) => b - a)).toEqual(out)
  expect(out[0]! < 1 && out[3]! > 0 && out[3]! < 0.2).toBe(true)
  expect(titleAt(T, T + TITLE_MS)).toBe(null)
  // Still: no fade
  expect([0, 4900].map((ms) => titleAt(T, T + ms, true)!.alpha)).toEqual([1, 1])
  // a demo's midnight on any day says the year to come
  expect(titlesOf(at(2026, 6, 3, 14)).at(-1)!.sub).toBe('2027')
  // when it changes next; nothing on an ordinary day
  expect([T - 30_000, T - 10_000, T - 1500, T, T + 500, T + 4950, T + 5000].map((t) => titleNextAt(T, t))).toEqual([T - 10_000, T - 9000, T - 1000, T + 100, T + 4000, T + 5000, null])
  expect(titleNextAt(T, T, true)).toBe(T + TITLE_MS)
  expect([titleNear(T, T - HOUR), titleNear(null, T), titleNextAt(T, T - HOUR), titleNear(T, T - AHEAD_MS)]).toEqual([false, false, null, true])
})

test('the action bar: with the title in front, its count ends at 10 and its greeting comes after the title\'s; without it, as it was', () => {
  const band = (now: number, patch: Patch = {}, more: Patch = {}, view: Patch = {}) => hudSvg({ ...ultra, ...view } as never, { ...lookOptions({ ...defaultsFrom(), size: 2, ...patch } as never, { width: 780, now, mode: 'dark', moments: {}, idPrefix: 'hb', localMinutes: mins(now) } as never), ground: 'clear', ...more } as never)
  expect(standing(T, T - MIN, true)).toEqual([{ kind: 'count', from: 0, to: MIN }, { kind: 'happy', from: MIN, to: 2 * MIN }])
  expect(standing(T, T - MIN, true, 0, true)).toEqual([{ kind: 'count', from: 0, to: 50_000 }, { kind: 'happy', from: 65_000, to: 2 * MIN }])
  expect(band(T - MIN, {}, { nyFront: true }).source).toContain('class="hb-aw" style="animation-delay:0.00s;animation-duration:50.00s"')
  // (Still too: each line in its own time, as nothing draws the band again at 10)
  expect(band(T - MIN, { motion: 'still' }, { nyFront: true }).source).toContain('class="hb-aw" style="animation-delay:0.00s;animation-duration:50.00s"')
  const said = (off: number, more: Patch = { nyFront: true }) => { const l = band(T + off, {}, more).alt.split('; ').filter((a) => /New Year/.test(a)), b = barAt(T, T + off)?.text ?? '', i = l.indexOf(b); return l.filter((_, k) => k !== i) }
  expect([-MIN, -10_500, -10_000, -3000, 0, 6000].map((o) => said(o))).toEqual([['New Year in 60 s'], ['New Year in 11 s'], ['New Year in 10 s'], ['New Year in 3 s'], ['Happy New Year!'], ['Happy New Year!']])
  // an ordinary day's band is the same with it, character for character
  for (const now of [at(2026, 12, 20), at(2026, 12, 31, 22), T - 2 * HOUR]) expect(band(now, {}, { nyFront: true }).source).toBe(band(now).source)
})

test('its place: the game\'s Auto GUI scale for the room there is, the middle of the window, clear of the prompt, centred on the chat; smaller, or none, where it would not fit', () => {
  const room = { floatRows: 44, floatColumns: 155, rows: 54, column: 104 }, w = K.textWidth('Happy New Year!') + 1, ten = K.textWidth('10') + 1
  // 1162 x 1026 px: scale 3, so a number's pixel is 12 px, the block 68 x 3 px, in whole rows
  const n = titlePlace(ten, room)!
  expect(n.rows).toBe(11)
  expect(Math.abs(n.cols * 7.5 - ten * 12)).toBeLessThan(8)
  // the greeting as wide as the chat column lets it be, its letters' shape kept
  const g = titlePlace(w, room)!
  expect(g.cols <= 104 && g.cols > 85).toBe(true)
  expect(Math.abs((g.cols * 7.5) / (w * 4) - (g.rows * 19) / 68)).toBeLessThan(0.03)
  for (const p of [n, g]) {
    // the title's top 40 of its 68 parts over the window's middle
    expect(Math.abs(p.bottom + (28 / 68) * p.rows - (44 - 27))).toBeLessThan(0.6)
    expect(Math.abs(p.right - (104 - p.cols) / 2)).toBeLessThan(0.6)
  }
  for (const [floatRows, floatColumns, rows] of [[44, 104, 54], [20, 80, 30], [10, 60, 24], [60, 300, 70], [44, 255, 54]] as const) for (const width of [ten, w]) {
    const column = Math.min(104, floatColumns), q = titlePlace(width, { floatRows, floatColumns, rows, column })!
    expect([q.bottom >= 0, q.bottom + q.rows <= floatRows, q.cols <= column]).toEqual([true, true, true])
  }
  expect([titlePlace(w, { ...room, floatRows: 3 }), titlePlace(w, { ...room, floatColumns: 30 })]).toEqual([null, null])
})

test('its pixels are the font\'s, with the shadow a pixel right and down, in shares of the whole that always add up', () => {
  // the picture back from the runs: 2 the letter, 1 its shadow, 0 nothing
  const grid = (text: string) => textRows(text, '#FFFF55', '#3F3F15', 1).flatMap((r) => Array.from({ length: r.h }, () => (r.runs.length ? r.runs : [{ n: K.textWidth(text) + 1, color: null }]).flatMap((q) => new Array<number>(q.n).fill(q.color === '#FFFF55' ? 2 : q.color ? 1 : 0))))
  for (const text of ['10', '7', 'Happy New Year!']) {
    const g = grid(text)
    expect(g.length).toBe(9)
    for (const row of g) expect(row.length).toBe(K.textWidth(text) + 1)
    let x = 0
    for (const ch of text) {
      const { rows, adv } = K.glyphRows(ch)
      if (ch !== ' ') rows.forEach((row, y) => [...row].forEach((c, i) => { if (c === '#') { expect(g[y]![x + i]).toBe(2); expect(g[y + 1]![x + i + 1]! > 0).toBe(true) } }))
      x += adv
    }
  }
  const all = [...Array.from({ length: 10 }, (_, k) => titleAt(T, T - (k + 1) * SEC)!), titleAt(T, T + 1000)!, titleAt(T, T + 200)!]
  for (const t of all) {
    const rows = titleRows(t)
    expect(rows.reduce((n, r) => n + r.h, 0)).toBe(68)
    const w = (K.textWidth(t.text) + 1) * 4
    for (const r of rows) if (r.runs.length) expect(r.runs.reduce((n, q) => n + q.n, 0)).toBe(w)
    // (a fade is in the colours alone)
    const colours = new Set(rows.flatMap((r) => r.runs.map((q) => q.color)).filter(Boolean))
    expect([...colours].every((c) => (t.alpha < 1 ? /^#[0-9A-F]{8}$/ : /^#[0-9A-F]{6}$/).test(c!))).toBe(true)
  }
})

const WIN = { W: 1920, H: 539, col: 390 }
const optsOf = (now: number, patch: Patch = {}) => ({ ...lookOptions({ ...defaultsFrom(), size: 2, ...patch } as never, { width: 780, now, mode: 'dark', moments: {}, idPrefix: 'x', localMinutes: mins(now) } as never), ground: 'world' })
const world = (now: number, patch: Patch = {}, view: Patch = ultra, max?: number) => windowSvg(view as never, optsOf(now, patch) as never, WIN as never, max)!
test('the world behind the chat counts too, in both free lanes, by CSS alone; Still and reduced motion count without the fade; none on the death screen, the ban, with the HUD hidden or Special days OFF', () => {
  const s = world(T - MIN).source
  // drawn a minute before, it holds all of it: each number in its own second, the greeting for its 5 s
  for (let n = 10; n > 0; n--) expect(s).toContain(`class="xx-tw" style="animation-delay:${60 - n}s;animation-duration:1s"`)
  expect(s).toContain('class="xx-tf" style="animation-delay:60s;animation-duration:5s"')
  expect(world(T - 5000).source).toContain('class="xx-tw" style="animation-delay:0s;animation-duration:1s"')
  // no rule that stops the picture's movements stops the count
  expect(s).toMatch(/\[class\^="x-"\]\{animation:none!important\}/)
  expect(s).toContain('@media (prefers-reduced-motion:reduce){.xx-tf{animation-name:xx-tw}}')
  const still = world(T - 20_000, { motion: 'still' }).source
  expect([still.match(/class="xx-tw"/g)!.length, still.includes('xx-tf')]).toEqual([11, false])
  for (const src of [world(T - 5000, { worldSeasons: false }), world(T - 5000, { hidden: true }), world(T - 5000, {}, died), world(T - 5000, {}, banned), world(T - 2 * MIN), world(T + TITLE_MS), world(at(2026, 12, 20))].map((r) => r.source)) expect(src).not.toContain('xx-')
  expect([outScreen(died as never), outScreen(banned as never), outScreen(ultra as never), outScreen(died as never, { show: { deathScreen: false } }), outScreen(banned as never, { show: { deathScreen: false } })]).toEqual([true, true, false, false, true])
  // each lane's words stay clear of the chat column, on any window
  for (const [W, H, col] of [[1920, 539, 390], [1920, 380, 390], [1920, 539, 600]] as const) {
    const lay = windowLayout(W, H, col)!, d = new K.Defs('q'), g = titles(d as never, lay as never, { T, now: T - 20_000, live: true })
    for (const m of g.matchAll(/<use href="#q-t\w+" x="(\d+)" y="(\d+)"/g)) expect(Number(m[1]) < lay.hide[0]! || Number(m[1]) > lay.hide[1]!).toBe(true)
  }
  // over the wash in the whole scene, once, and under the size limit
  const scene = windowScene(ultra as never, { ...defaultsFrom(), backdrop: 'world' }, T - 10_000, { width: 3840, height: 1078, column: 780 }, { localMinutes: mins(T - 10_000) })!.source
  expect(scene.split('<g class="hbbdx-ti">').length).toBe(2)
  expect(scene.indexOf('<g class="hbbdx-ti">')).toBeGreaterThan(scene.indexOf('id="hbbd-wash"'))
  expect(scene.length).toBeLessThan(100_000)
})

test('the size budget lets the world\'s numbers go after the fireworks and before his creatures', () => {
  const full = world(T - 5000), n = full.source.length
  expect(full.held).toEqual([])
  let r = full
  for (let max = n; max > n - 30_000 && !r.held.includes('world.title'); max -= 500) r = world(T - 5000, {}, ultra, max)
  expect(r.held).toContain('world.title')
  expect(r.held.indexOf('world.fireworks')).toBeLessThan(r.held.indexOf('world.title'))
  expect(r.source).not.toContain('xx-ti')
  expect(world(at(2026, 12, 20), {}, ultra, 30_000)?.held ?? []).not.toContain('world.title')
})

// ---------- the whole mod ----------
const HOME = 'C:/u', ID = '00000000-1111-4222-8333-444444444444'
function engine(on: On, now: number, options: Record<string, unknown>, five?: object) {
  const w = { store: new Map<string, unknown>([['options-v1', options]]), draws: 0, clock: mock.clock(on, { now }) }
  on('store.get', (_, e) => ({ value: w.store.get(e.key) }))
  on('store.set', (_, e) => (w.store.set(e.key, JSON.parse(JSON.stringify(e.value))), { value: undefined }))
  on('store.delete', (_, e) => (w.store.delete(e.key), { value: undefined }))
  on('store.keys', () => ({ value: [...w.store.keys()] }))
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: now - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [...(five ? [five] : []), { kind: 'seven_day', percentUsed: 7, resetsAt: new Date(T + 48 * HOUR).toISOString() }], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
  on('session.id', () => ({ value: ID }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.337' } as never }))
  on('settings.read', () => ({ value: {} as never }))
  on('agent.list', () => ({ value: [] as never }))
  on('fs.read', () => { throw new Error('ENOENT') })
  on('fs.exists', () => ({ value: false }))
  on('fs.stat', () => { throw new Error('ENOENT') })
  on('fs.list', () => { throw new Error('ENOENT') })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } as never }))
  on('command.register', () => ({ value: { command: 'hb' } as never }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', (_, e, next) => (w.draws++, next(e)))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  return w
}
const CELL = { plugin: 'hungerbar', component: 'BesidePrompt', requestId: 'beside', surface: 'desktop', viewport: { columns: 155, rows: 54 }, props: { maxColumns: 24, floatRows: 44, floatColumns: 155, isWorking: false, view: {} } } as const
const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 99, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const
const idle = async ($: Engine) => { await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true }) }
type Mounted = Awaited<ReturnType<Engine['ui']['mount']>>
type Node = { type?: string; props?: Record<string, unknown> & { children?: unknown }; children?: unknown }
/** What the title shows: its letters' colour and the picture's own width in font px, or null when there is none. */
async function big(ui: Mounted): Promise<{ colours: string[]; w: number; props: Record<string, unknown> } | null> {
  const box = (await ui.find({ key: 'hb-title' })) as { props: Record<string, unknown> } | undefined
  if (!box) return null
  const tree = JSON.stringify(box)
  const colours = [...new Set([...tree.matchAll(/"backgroundColor":"(#[0-9A-Fa-f]+)"/g)].map((m) => m[1]!))]
  return { colours, w: Number(box.props.width), props: box.props }
}
test('the whole mod: in an idle session the cell counts by itself, one number a second, then the greeting, and gives the place back; nothing of it takes room or keys, and only the cell is drawn again', async ($, on) => {
  const w = engine(on, T - 97 * SEC, { v: 5, backdrop: 'world' })
  await idle($)
  const ui = await $.ui.mount(CELL as never)
  expect(await big(ui)).toBe(null)
  expect(await ui.find({ type: 'Text' })).toMatchObject({ text: 'engine' })
  // (the band knows the title will count: its own line ends at 10)
  const band = await $.ui.mount(BAND as never)
  await w.clock.set(T - 30_000)
  expect(((await band.find({ type: 'Svg' }))!.props as { source: string }).source).toMatch(/class="hb--aw" style="animation-delay:-?[\d.]+s;animation-duration:50\.00s"/)
  await band.unmount()
  await w.clock.set(T - 10_100)
  expect(await big(ui)).toBe(null)
  const was = w.draws
  const seen: string[] = []
  for (let n = 10; n > 0; n--) {
    await w.clock.set(T - n * SEC + 300)
    const b = await big(ui)
    seen.push(b!.colours.find((c) => c === '#FFFF55' || c === '#FF5555') ?? 'none')
    expect(b!.props).toMatchObject({ position: 'absolute', anchor: 'above' })
    expect(JSON.stringify(b!.props)).not.toMatch(/"focus|autoFocus|onPress/)
  }
  expect(seen).toEqual([...new Array(7).fill('#FFFF55'), ...new Array(3).fill('#FF5555')])
  expect(w.draws - was).toBe(0)
  await w.clock.set(T + 1000)
  expect((await big(ui))!.colours.sort()).toEqual(['#3F2A00', '#3F3F3F', '#FFAA00', '#FFFFFF'])
  await w.clock.set(T + TITLE_MS + 200)
  expect(await big(ui)).toBe(null)
  await ui.unmount()
})

test('the whole mod: the demo shows it on any day, and /hb demo off takes it away', async ($, on) => {
  const now = at(2026, 6, 3, 14), w = engine(on, now, { v: 5, backdrop: 'world' })
  await idle($)
  const ui = await $.ui.mount(CELL as never)
  await $.command.run({ command: 'hb', args: 'demo new year countdown', origin: 'user', presentation: 'text' } as never)
  expect((demoView({ name: 'new year countdown', t0: now })!.world as { newYear?: number }).newYear).toBe(now + 30_000)
  await w.clock.set(now + 19_000)
  expect(await big(ui)).toBe(null)
  await w.clock.set(now + 20_500)
  expect((await big(ui))!.colours).toContain('#FFFF55')
  await w.clock.set(now + 31_000)
  expect((await big(ui))!.colours).toContain('#FFAA00')
  await $.command.run({ command: 'hb', args: 'demo off', origin: 'user', presentation: 'text' } as never)
  await w.clock.set(now + 32_000)
  expect(await big(ui)).toBe(null)
  await ui.unmount()
})

const FIVE_OUT = { kind: 'five_hour', percentUsed: 100, resetsAt: new Date(T + HOUR).toISOString() }
for (const [name, options, five] of [['Special days OFF', { worldSeasons: false }, undefined], ['the HUD hidden', { hidden: true }, undefined], ['the death screen', {}, FIVE_OUT]] as const) {
  test(`the whole mod: ${name}: no title`, async ($, on) => {
    const w = engine(on, T - 40 * SEC, { v: 5, backdrop: 'world', ...options }, five)
    await idle($)
    const ui = await $.ui.mount(CELL as never)
    for (const t of [T - 9500, T - 2500, T + 1000]) {
      await w.clock.set(t)
      expect([t, await big(ui)]).toEqual([t, null])
    }
    await ui.unmount()
  })
}
