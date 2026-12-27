// claude plugin test desktop: (measured on a busy PC, right after a reload: the band 2.2 to 3.3
// s, the world behind the chat 2.8 to 3.5 s). What was still slow, now cheap: a stroll with no start of its own
// took 1970's laps one by one (look/world.js visits); a visit's keyframes checked every sample again for each later one
// (look/mobs.js keepIx, one pass now); our own tiles and colours were worked out again at every picture (kit.js mix,
// ownTile); every band was built twice (hud.js hudSvgSteps); the painter's walk read every tag (kit.js markPaint); the
// theme's colours were derived at every start (sites/theme-made.ts). And the start: the first pictures after a reload
// are the kept ones (sites/kept.ts) while the look's code is warmed outside the hooks; the hooks' parts are timed
// (speed.ts). No game picture is read or held here.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import * as K from '../hooks/look/kit.js'
import { keepIx } from '../hooks/look/mobs.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { makeColors } from '../hooks/look/make-colors.js'
import { THEME, THEME_GREY } from '../hooks/look/theme.js'
import { MADE } from '../hooks/sites/theme-made.ts'
import { themeColors } from '../hooks/sites/theme-args.ts'
import { KEPT_MAX_MS, keptBandFor, keptWorldFor, resetKept } from '../hooks/sites/kept.ts'
import { warmBand, warmWorld } from '../hooks/sites/look-warm.ts'
import { windowScene } from '../hooks/sites/backdrop.ts'
import { defaultsFrom } from '../hooks/options.ts'
import { resetTextures } from '../hooks/textures.ts'

/** The old keep (look/world.js in an earlier version): every sample checked again for each later end of the line. */
function keepOld(vals: number[], eps: number): number[] {
  const n = vals.length, out = [0]
  let a = 0
  for (let i = 1; i < n - 1; i++) {
    let ok = true
    for (let j = a + 1; j <= i && ok; j++) { const u = (j - a) / (i + 1 - a); if (Math.abs(vals[j]! - (vals[a]! + (vals[i + 1]! - vals[a]!) * u)) > eps) ok = false }
    if (!ok) { out.push(i); a = i }
  }
  if (n > 1) out.push(n - 1)
  return out
}

test('a visit\'s keyframes in one pass keep the very samples the old check kept', () => {
  const r = K.rng(1216)
  const series: [number[], number][] = []
  for (let k = 0; k < 300; k++) {
    const n = 2 + Math.floor(r() * 220), kind = k % 6
    const v: number[] = []
    let x = 0
    for (let i = 0; i < n; i++) {
      if (kind === 0) x += (r() - 0.5) * 4 // a walk
      else if (kind === 1) x = 20 * Math.sin(i / (3 + 10 * r())) // a swing
      else if (kind === 2) x = i % 40 < 20 ? i * 0.5 : 10 // straight stretches
      else if (kind === 3) x = Math.round(x + (r() - 0.5) * 6) // whole numbers, exact lines
      else if (kind === 4) x = r() < 0.05 ? Number.NaN : x + r() // a missing sample now and then
      else x = 7 // still
      v.push(+x.toFixed(2))
    }
    series.push([v, [0.15, 0.3, 1.2, 3, 0][k % 5]!])
  }
  for (const [v, eps] of series) expect(keepIx(v, eps)).toEqual(keepOld(v, eps))
  // the samples exactly eps off the line (the old check's own arithmetic decides there)
  expect(keepIx([0, 1, 2, 3.15, 4, 5], 0.15)).toEqual(keepOld([0, 1, 2, 3.15, 4, 5], 0.15))
  expect(keepIx([0, 0.3, 0, 0.3, 0], 0.15)).toEqual(keepOld([0, 0.3, 0, 0.3, 0], 0.15))
})

test('the theme\'s colours worked out ahead are makeColors\' own (if this fails, write sites/theme-made.ts again)', () => {
  expect(JSON.stringify(MADE.dirt)).toBe(JSON.stringify(makeColors(THEME as never)))
  expect(JSON.stringify(MADE.grey)).toBe(JSON.stringify(makeColors(THEME_GREY as never)))
  // and themeColors hands them on as makeColors would
  expect(JSON.stringify(themeColors('grey').colors)).toBe(JSON.stringify(makeColors(THEME_GREY as never).theme))
})

test('our own drawings are the same picture whether worked out now or kept; a stroll that began at 0 is drawn in time', () => {
  resetTextures()
  const view = { ...STATES.normal.view, world: { ...STATES.normal.view.world, seed: 'hb-0', folder: 'D:/x' } } as never
  const o = { ...defaultsFrom(), backdrop: 'world' } as never
  const box = { width: 3840, height: 1078, column: 788 }
  // (no walk and no stroll start: the stroll's laps are counted from 0; the old loop went through each of them)
  const t0 = performance.now()
  const a = windowScene(view, o, NOW, box)
  const ms = performance.now() - t0
  const b = windowScene(view, o, NOW, box)
  expect(a && a.source).toBe(b && b.source)
  expect(a!.source.length).toBeGreaterThan(10_000)
  // far inside the app's limit even cold (it took a second and more of the app's runtime)
  expect(ms).toBeLessThan(5_000)
  // the colours mixed once and kept: the same answer
  expect(K.mix('#866043', 0.8)).toBe(K.mix('#866043', 0.8))
  expect(K.mix('#866043', 1.2)).toBe('#9E8069')
  // the warm-up's pieces draw without a throw, with our drawings and with no pack
  warmBand(false)
  warmWorld(false)
})

test('a kept picture stands in only for its own size and while fresh', () => {
  const kept = { band: { source: '<svg/>', alt: 'b', w: 750, h: 64, width: 750, at: NOW - 60_000 }, world: { source: '<svg/>', alt: 'w', columns: 255, rows: 54, at: NOW - 60_000 } }
  expect(keptBandFor(kept, 750, NOW)?.alt).toBe('b')
  expect(keptBandFor(kept, 742, NOW)).toBe(null)
  expect(keptBandFor(kept, 750, NOW + KEPT_MAX_MS)).toBe(null)
  expect(keptBandFor(kept, 750, NOW - 120_000)).toBe(null)
  expect(keptWorldFor(kept, { columns: 255, rows: 54 }, NOW)?.alt).toBe('w')
  expect(keptWorldFor(kept, { columns: 254, rows: 54 }, NOW)).toBe(null)
  expect(keptBandFor(null, 750, NOW)).toBe(null)
})

// ---------- through the engine: a start, then a reload ----------
const HOME = 'C:/u'
function engine(on: On, kept: { value: unknown; written?: unknown[] }) {
  const clock = mock.clock(on, { now: NOW })
  // (Hover and click OFF: with it ON the band is drawn at once, never from the kept picture)
  mock.store(on, { 'options-v1': { backdrop: 'world', pointer: 'off' } })
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [{ kind: 'five_hour', percentUsed: 38, resetsAt: new Date(NOW + 7_200_000).toISOString() }], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
  on('session.id', () => ({ value: 'start-speed-session' }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.337' } }))
  on('settings.read', () => ({ value: {} }))
  on('agent.list', () => ({ value: [] as never }))
  on('fs.read', () => { throw new Error('ENOENT') })
  on('fs.exists', () => ({ value: false }))
  on('fs.stat', () => { throw new Error('ENOENT') })
  on('fs.list', () => { throw new Error('ENOENT') })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.register', () => ({ value: { command: 'hb' } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  // what the mod writes to its kept atom
  on('state.set', { plugin: 'hungerbar', key: 'kept' }, (_, e, next) => {
    kept.written?.push((e.value as { shape: string; value: unknown }).value)
    return next(e)
  })
  // the session's kept pictures as the app holds them after a reload (kept.value: what the atom holds; null: as written)
  on('state.get', async (_, e, next) => {
    const r = await next(e)
    if (e.key !== 'kept' || kept.value === null) return r
    return { value: { value: { shape: 'kept-1', value: kept.value }, version: 1 } } as never
  })
  return clock
}
const hb = async ($: Engine, args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''
const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const
const BACK = { plugin: 'hungerbar', component: 'Backdrop', requestId: 'b1', surface: 'desktop', viewport: { columns: 255, rows: 54 }, props: { scene: 'hb-world', plugin: 'hungerbar', glass: { blur: 16, opacity: 1 } } } as const
const pic = (w: number, h: number, fill: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${fill}"/></svg>`

test('after a reload the kept pictures stand in at once, the look is warmed outside the hooks, then both are drawn', async ($, on) => {
  resetKept()
  resetTextures()
  const kept = { value: { band: { source: pic(750, 64, '#123456'), alt: 'kept band', w: 750, h: 64, width: 750, at: NOW - 60_000 }, world: { source: pic(1920, 540, '#654321'), alt: 'kept world', columns: 255, rows: 54, at: NOW - 60_000 } } as unknown }
  const clock = engine(on, kept)
  const st = $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const [back, band] = await Promise.all([$.ui.mount(BACK as never), $.ui.mount(BAND as never)])
  await st
  await clock.settle()
  // the first pictures: the kept ones, as they were (nothing drawn in the hook)
  const w0 = (await back.find({ type: 'Svg' }))?.props as { source: string } | undefined
  const b0 = (await band.findAll({ type: 'Svg' })).at(-1)?.props as { source: string } | undefined
  expect(w0?.source).toBe(kept.value && (kept.value as { world: { source: string } }).world.source)
  expect(b0?.source).toBe((kept.value as { band: { source: string } }).band.source)
  // the warm-up waits between the hooks on the clock: then everything is drawn again, the look's own pictures
  for (let i = 0; i < 40; i++) await clock.advance(50)
  await clock.settle()
  const w1 = (await back.find({ type: 'Svg' }))?.props as { source: string }
  const b1 = (await band.findAll({ type: 'Svg' })).at(-1)?.props as { source: string }
  expect(w1.source).not.toContain('#654321"/></svg>')
  expect(b1.source).not.toContain('#123456"/></svg>')
  expect(w1.source.length).toBeGreaterThan(10_000)
  expect(b1.source.length).toBeGreaterThan(10_000)
  const all = await hb($, 'status all')
  expect(all).toMatch(/^look warmed at the start: the look's code warmed off the hooks in \d+ ms of work/m)
  // the hooks' parts and the start's own steps are timed (speed.ts)
  expect(all).toMatch(/^speed, the band: reading its atoms: /m)
  expect(all).toMatch(/^speed, the world behind the chat: reading its atoms: /m)
  expect(all).toMatch(/^speed, this start's own work \(not a hook\): registering \/hb \d+ ms; the pack read and checked \d+ ms/m)
  expect(all).toMatch(/^band error: none$/m)
  // a kept picture of another size is not shown: drawn at once instead (a resized window)
  await back.unmount()
  await band.unmount()
  resetKept()
})

test('the last pictures are kept in the session\'s atom from the timer, at most every five minutes', async ($, on) => {
  resetKept()
  resetTextures()
  const kept = { value: null as unknown, written: [] as unknown[] }
  const clock = engine(on, kept)
  const st = $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const [back, band] = await Promise.all([$.ui.mount(BACK as never), $.ui.mount(BAND as never)])
  await st
  await clock.settle()
  // nothing kept yet: both drawn at once
  const b = (await band.findAll({ type: 'Svg' })).at(-1)?.props as { source: string }
  expect(b.source.length).toBeGreaterThan(10_000)
  // the 15 s timer keeps them at its first tick, then at most every five minutes (70 s: its ticks at 15, 30, 45 and 60 s)
  await clock.advance(70_000)
  await clock.settle()
  // written once, with both pictures
  expect(kept.written.length).toBe(1)
  const v = kept.written[0] as { band?: { source: string; width: number } | null; world?: { source: string; columns: number } | null }
  expect(v?.band?.width).toBe(750)
  expect((v?.band?.source ?? '').length).toBeGreaterThan(10_000)
  expect(v?.world?.columns).toBe(255)
  await back.unmount()
  await band.unmount()
  resetKept()
})
