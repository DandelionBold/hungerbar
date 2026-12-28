// claude plugin test desktop: speed (measured on a busy PC: right after the mod's start the world behind
// the chat took 2.2 to 3.5 s to draw and the band 3.2 s, later ones 0.2 s; past the app's 5 s the hooks worker is
// replaced). A picture with the pack used to work out every sprite it showed (its indices, its merged colours, its
// paths) the first time, and its paths again at every picture. Now: what a sprite gives is kept with it (look/kit.js);
// a picture drawn before the pack is warm is drawn with our own drawings, noting what it needs (textures.ts drawWarm);
// that is worked out off the drawing, a slice at a time (warmTextures), then everything is drawn again with the pack;
// the pack is checked a slice at a time and read again only when its file changed. The pack here is one the size of a
// real import, built from the mod's own drawings (test/big-pack.ts): no game picture is used.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { bigPack, bigPackText } from './big-pack.ts'
import * as K from '../hooks/look/kit.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { hudSvg } from '../hooks/look/hud.js'
import { pngDataUri } from '../hooks/sites/png.ts'
import { LIMIT_MS } from '../hooks/speed.ts'
import { checkPack, checkPackSliced, drawWarm, packReady, resetTextures, startTextures, WARM_SLICE_MS, warmWords } from '../hooks/textures.ts'
import type { TexHost } from '../hooks/textures.ts'

const HOME = 'C:/u'
// the pack now lives in the mod folder: its path ends here, whatever the plugin root is
const PACK_PATH = '/textures/game.json'
const TEXT = bigPackText()
/** The pack's pictures: every name the importer knows (573). */
const COUNT = Object.keys((JSON.parse(TEXT) as ReturnType<typeof bigPack>).sprites).length

// ---------- through the engine: a start, as after a reload ----------
function engine(on: On, files: { reads: number }) {
  const clock = mock.clock(on, { now: NOW })
  mock.store(on, { 'options-v1': { backdrop: 'world' } })
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [{ kind: 'five_hour', percentUsed: 38, resetsAt: new Date(NOW + 7_200_000).toISOString() }], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
  on('session.id', () => ({ value: 'first-render-session' }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.325' } }))
  on('settings.read', () => ({ value: {} }))
  on('agent.list', () => ({ value: [] as never }))
  const isPack = (p: unknown) => String(p).split('\\').join('/').endsWith(PACK_PATH)
  on('fs.read', (_, e) => {
    if (!isPack(e.path)) throw new Error('ENOENT')
    files.reads++
    return { value: TEXT } as never
  })
  on('fs.exists', (_, e) => ({ value: isPack(e.path) }))
  on('fs.stat', (_, e) => {
    if (!isPack(e.path)) throw new Error('ENOENT')
    return { value: { kind: 'file', size: TEXT.length, mtimeMs: NOW - 3_600_000, isLink: false } } as never
  })
  on('fs.list', () => { throw new Error('ENOENT') })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.register', () => ({ value: { command: 'hb' } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  // (ui.invalidate is the engine's own: the warm-up's redraw must reach the mounted pictures)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  return clock
}
const hb = async ($: Engine, args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''
const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const
const BACK = { plugin: 'hungerbar', component: 'Backdrop', requestId: 'b1', surface: 'desktop', viewport: { columns: 255, rows: 54 }, props: { scene: 'hb-world', plugin: 'hungerbar', glass: { blur: 16, opacity: 1 } } } as const
/** The slowest time /hb status all gives for a kind of hook, in ms. */
const slowestOf = (status: string, kind: string): number => {
  const m = new RegExp(`^speed, ${kind.replace(/[.()]/g, '\\$&')}: ([\\d.]+) s`, 'm').exec(status)
  return m ? Math.round(Number(m[1]) * 1000) : -1
}
const strokes = (s: string): number => (s.match(/stroke="#/g) ?? []).length

test('speed: a start with a pack the size of his (573 pictures): the band and the world behind the chat are drawn at once, far inside the app\'s 5 s; the pack is worked out off the drawing and then drawn', async ($, on) => {
  resetTextures()
  const files = { reads: 0 }
  const clock = engine(on, files)
  // as after a reload: the session starts and both pictures are asked for at once, while the mod arms
  const t0 = performance.now()
  const st = $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const [back, band] = await Promise.all([$.ui.mount(BACK as never), $.ui.mount(BAND as never)])
  await st
  await clock.settle()
  const wall = performance.now() - t0
  const all = await hb($, 'status all')
  // the pack: read once, all of it good
  expect(all).toMatch(new RegExp(`^Textures: Minecraft\\. From your game: test, ${COUNT} pictures`, 'm'))
  expect(files.reads).toBe(1)
  // what the pictures used was worked out, a slice at a time, off the drawing
  expect(all).toMatch(new RegExp(`^pictures warmed: \\d+ pictures the band and the world use worked out in \\d+ ms of work \\(\\d+ slices of at most ${WARM_SLICE_MS} ms`, 'm'))
  // each hook's own time, the slowest of the start (the first pictures among them): far inside the app's limit
  const world = slowestOf(all, 'ui.render behind the chat'), hud = slowestOf(all, 'ui.render band')
  expect(world).toBeGreaterThanOrEqual(0)
  expect(hud).toBeGreaterThanOrEqual(0)
  expect(world).toBeLessThan(LIMIT_MS)
  expect(hud).toBeLessThan(LIMIT_MS)
  expect(all).toMatch(/^band error: none$/m)
  // once warm, both are drawn with the pack: its sprites as stroke runs (our own drawings have almost none)
  const w = (await back.find({ type: 'Svg' }))?.props as { source: string }
  // (the bar's own picture is the last: the piece of the world behind it comes first, sites/behind.ts)
  const b = (await band.findAll({ type: 'Svg' })).at(-1)?.props as { source: string }
  expect(strokes(w.source)).toBeGreaterThan(100)
  expect(strokes(b.source)).toBeGreaterThan(100)
  expect(w.source.length).toBeLessThan(100_000)
  expect(b.source.length).toBeLessThan(100_000)
  // (the whole start, in the test's own time, for the record)
  expect(wall).toBeGreaterThan(0)
  await back.unmount()
  await band.unmount()
  resetTextures()
})

test('no flash of our own icons at a start: until the pack is read and worked out the band keeps its place, empty, and the world waits; then both come with the pack', async ($, on) => {
  resetTextures()
  const clock = engine(on, { reads: 0 })
  const st = $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const [back, band] = await Promise.all([$.ui.mount(BACK as never), $.ui.mount(BAND as never)])
  const now = async (ui: typeof band) => ((await ui.findAll({ type: 'Svg' })).at(-1)?.props as { source: string } | undefined)?.source
  const early = [await now(band)], earlyWorld = await now(back)
  await st
  early.push(await now(band))
  await clock.settle()
  const last = (await now(band))!
  expect(strokes(last)).toBeGreaterThan(100)
  // nothing drawn before it was ours: no picture yet, the empty place (as large as the band), or the pack's own
  for (const s of early) if (s !== undefined && strokes(s) <= 100) expect(s).toMatch(/^<svg [^>]*><\/svg>$/)
  if (earlyWorld !== undefined) expect(strokes(earlyWorld)).toBeGreaterThan(100)
  expect(strokes((await now(back))!)).toBeGreaterThan(100)
  await back.unmount()
  await band.unmount()
  resetTextures()
})

// ---------- the parts, without the engine ----------
/** A host for textures.ts: the pack in the cache dir (its time as the test says), the reads and the pauses counted. */
function host(t: { mtime: number; reads: number; pauses: number; redraws: number }): TexHost {
  const store = new Map<string, unknown>()
  return {
    env: { get: async (n: string) => (n === 'LOCALAPPDATA' ? `${HOME}/AppData/Local` : undefined) },
    fs: {
      read: async (p: string) => { if (!p.split('\\').join('/').endsWith(PACK_PATH)) throw new Error('ENOENT'); t.reads++; return TEXT },
      write: async () => undefined,
      exists: async (p: string) => p.split('\\').join('/').endsWith(PACK_PATH),
      stat: async () => ({ size: TEXT.length, mtimeMs: t.mtime }),
    },
    process: { run: async () => ({ exitCode: 1, stdout: '', stderr: '' }) },
    plugin: { root: 'C:/mod' },
    store: { get: async (k: string) => store.get(k), set: async (k: string, v: unknown) => { store.set(k, v) } },
    state: { get: async () => ({ value: undefined }), set: async () => undefined },
    clock: { now: async () => { t.pauses++; return NOW } },
    ui: { invalidate: () => { t.redraws++ } },
  } as unknown as TexHost
}
const view = () => ({ ...STATES.normal.view, world: { ...STATES.normal.view.world, inv: { items: { 'pickaxe-diamond': 1, planks: 20 }, ate: null } } }) as never
const OPTS = { width: 742, scale: 2, mode: 'dark', ground: 'world', motion: 'lively', now: NOW, idPrefix: 'hb-', moments: {} } as never

test('speed: the pack is read and checked once while its file is the same, a slice at a time; a changed file is read again', async () => {
  resetTextures()
  const t = { mtime: 1000, reads: 0, pauses: 0, redraws: 0 }
  const $ = host(t)
  try {
    const a = await startTextures($)
    expect(a.state).toEqual({ status: 'loaded', label: 'test', count: COUNT })
    expect(t.reads).toBe(1)
    // the check paused at least once (after the parse), so the hooks that came meanwhile were answered
    expect(t.pauses).toBeGreaterThanOrEqual(1)
    // the same file again (another session in this worker, an Options press): not read again
    const b = await startTextures($)
    expect(b.state).toEqual(a.state)
    expect(t.reads).toBe(1)
    // its time moved (an import): read again
    t.mtime = 2000
    await startTextures($)
    expect(t.reads).toBe(2)
    // sliced or not, the same pack; with no time between pauses, one pause per sprite (and one after the parse)
    let n = 0
    const sliced = await checkPackSliced(TEXT, async () => { n++ }, 0)
    expect(JSON.stringify(sliced)).toBe(JSON.stringify(checkPack(TEXT)))
    expect(n).toBe(1 + COUNT)
  } finally {
    resetTextures()
  }
})

test('speed: before the pack is warm a picture is drawn with our own drawings (and the names it asks for are warmed first); then it is drawn with the pack, the same picture as an unwarmed pack gives', async () => {
  resetTextures()
  K.useImages(null)
  const t = { mtime: 1000, reads: 0, pauses: 0, redraws: 0 }
  const $ = host(t)
  try {
    // our own drawings, as the reference
    const ours = hudSvg(view(), OPTS).source
    await startTextures($)
    // the warm-up the start began has nothing asked for yet: it waits (the pack is not called warm)
    for (let i = 0; i < 10; i++) await $.clock.now()
    expect(packReady()).toBe(false)
    expect(t.redraws).toBe(0)
    // a picture now: our own drawings, at once
    const t0 = performance.now()
    const cold = drawWarm($, () => hudSvg(view(), OPTS)).source
    const coldMs = performance.now() - t0
    expect(cold).toBe(ours)
    // the warm-up works out what it asked for, in slices, then has everything drawn again
    for (let i = 0; i < 200 && !packReady(); i++) await $.clock.now()
    expect(packReady()).toBe(true)
    expect(t.redraws).toBe(1)
    expect(warmWords()).toMatch(/^\d+ pictures the band and the world use worked out/)
    const t1 = performance.now()
    const warm = drawWarm($, () => hudSvg(view(), OPTS)).source
    const warmMs = performance.now() - t1
    expect(strokes(warm)).toBeGreaterThan(100)
    // the same picture as a copy of the pack nothing was worked out for gives (what is kept changes nothing drawn)
    const fresh = JSON.parse(TEXT)
    K.useTextures(fresh)
    expect(hudSvg(view(), OPTS).source).toBe(warm)
    // and drawn again from what is kept, the same again
    expect(drawWarm($, () => hudSvg(view(), OPTS)).source).toBe(warm)
    // both pictures far inside the app's limit
    expect(coldMs).toBeLessThan(LIMIT_MS)
    expect(warmMs).toBeLessThan(LIMIT_MS)
  } finally {
    resetTextures()
  }
})

test('speed: what a sprite gives is worked out once and kept: its crops are the same object, its drawing the same text, with paths or with images', () => {
  const pack = JSON.parse(TEXT) as ReturnType<typeof bigPack>
  const kk = K as unknown as { texCrop: (s: unknown, x: number, y: number, w: number, h: number) => unknown; texDraw: (s: unknown) => string; texPaths: (s: unknown) => string; texImage: (s: unknown) => string }
  try {
    for (const s of Object.values(pack.sprites).slice(0, 80)) {
      const c = kk.texCrop(s, 0, 0, Math.ceil(s.w / 2), Math.ceil(s.h / 2))
      expect(kk.texCrop(s, 0, 0, Math.ceil(s.w / 2), Math.ceil(s.h / 2))).toBe(c)
      K.warmSprite(s as never)
      expect(kk.texDraw(s)).toBe(kk.texPaths(s))
    }
    K.useImages(pngDataUri)
    for (const s of Object.values(pack.sprites).slice(0, 20)) {
      K.warmSprite(s as never)
      expect(kk.texDraw(s)).toBe(kk.texImage(s))
    }
  } finally {
    K.useImages(null)
  }
})
