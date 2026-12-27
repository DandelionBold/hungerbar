// claude plugin test desktop: Job 1: Windows' "Show animations" OFF makes the app report reduced
// motion, and the pictures' own rule then stopped every loop. Options > Accessibility Settings > When Windows animations
// are off: Stay still (the default, as before) or Move anyway (Motion Lively or Gentle plays all the same; Still stays
// still), in the band, its sky, the window world and an animated item; /hb status all says the band cannot know. Job 2:
// the band's own allays had the air row's timer class (hb--aw); their wings are hb--alw now, and no picture defines one
// keyframes name twice. No game picture is read or held here: made-up pictures only.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import * as K from '../hooks/look/kit.js'
import { hudSvg, motionAnyway } from '../hooks/look/hud.js'
import { GAME_PAGES, gameOptionsPage, gamePageLayout, OPTION_ROW } from '../hooks/look/screens.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { defaultsFrom, loadOptions, lookOptions, optionsFrom, pageOf, reducedMotionWords, resetOptionsCache, rowOf, stepOption } from '../hooks/options.ts'
import type { Options } from '../hooks/options.ts'
import { windowScene } from '../hooks/sites/backdrop.ts'
import { demoOpts, demoView } from '../hooks/demo.ts'
import { PICTURE_MAX } from '../hooks/screens/pictures.ts'

void mock // (the kit's import line as the other files have it, so the slow runner gives these tests its time too)
const RULE = '@media (prefers-reduced-motion:reduce)'
const o0 = (patch: Partial<Options> = {}): Options => ({ ...defaultsFrom(), ...patch })
const band = (view: unknown, o: Options, extra: Record<string, unknown> = {}) =>
  hudSvg(view as never, { ...lookOptions(o, { width: 742, now: NOW, mode: 'dark', moments: {}, idPrefix: 'hb-' }), ground: 'world', ...extra } as never).source
const BOX = { width: 3840, height: 1078, column: 780 }

// ---------- Job 1: the setting ----------
test('Accessibility Settings has "When Windows animations are off" under Motion: Stay still by default, Move anyway; across the list; the tip says Windows animations are off on many PCs', () => {
  const row = rowOf('reducedMotion')!
  expect(row.label).toBe('When Windows animations are off')
  expect(row.values.map((v) => [v.value, v.label])).toEqual([['still', 'Stay still'], ['move', 'Move anyway']])
  expect(row.def).toBe('still')
  expect(row.tip).toMatch(/^Windows animations are off on many PCs/)
  expect(row.tip).toContain('Move anyway: Motion Lively or Gentle plays all the same')
  expect(pageOf('reducedMotion')).toBe('motion')
  expect(defaultsFrom().reducedMotion).toBe('still')
  // the game's page: Motion, then this row, each across the list (the game's Master Volume), then the moving parts two
  // to a row as before
  const items = GAME_PAGES.access.items
  expect(items[0]).toEqual({ key: 'motion', wide: true })
  expect(items[1]).toBe('reducedMotion')
  const L = gamePageLayout('access', o0() as never)
  const [m, r, a, b] = L.buttons
  expect([m!.id, m!.w, r!.id, r!.w, r!.x]).toEqual(['motion', 310, 'reducedMotion', 310, m!.x])
  expect(r!.y - m!.y).toBe(OPTION_ROW)
  expect(m!.label).toBe('Motion: Lively')
  expect(r!.label).toBe('When Windows animations are off: Stay still')
  expect([a!.id, a!.w, b!.id, b!.w, b!.y]).toEqual(['shakeHearts', 150, 'jitterFood', 150, a!.y])
  expect(a!.y - r!.y).toBe(OPTION_ROW)
  expect(L.buttons.map((x) => x.id)).toEqual(['motion', 'reducedMotion', 'shakeHearts', 'jitterFood', 'glint', 'cloudDrift', 'toastSlide', 'swing', 'showToasts', 'done'])
  // its words fit its button, both values; the page stays under the size rule
  for (const v of ['Stay still', 'Move anyway']) expect(K.textWidth(`When Windows animations are off: ${v}`)).toBeLessThan(300)
  const pic = gameOptionsPage('access', 2, { values: o0({ reducedMotion: 'move' }) as never })
  expect(pic).not.toBe(gameOptionsPage('access', 2, { values: o0() as never }))
  expect(pic.length).toBeLessThan(PICTURE_MAX)
  // a press steps it and back; with Motion Still it cannot be changed, and says why
  const moved = stepOption(o0(), 'reducedMotion')
  expect(moved.reducedMotion).toBe('move')
  expect(stepOption(moved, 'reducedMotion').reducedMotion).toBe('still')
  expect(stepOption(o0({ motion: 'still' }), 'reducedMotion').reducedMotion).toBe('still')
  const greyed = gamePageLayout('access', o0({ motion: 'still' }) as never).buttons[1]!
  expect([greyed.disabled, greyed.why]).toEqual([true, 'Motion is Still: nothing moves'])
})

test('his stored options are not changed: an object kept before the setting reads Stay still and is not written again', async () => {
  const stored = { v: 5, motion: 'lively', chatLook: 'chat', veil: 50, colours: 'grey', backdrop: 'world', texturePicks: [] }
  expect(optionsFrom(stored).reducedMotion).toBe('still')
  const writes: unknown[] = []
  const host = {
    store: { get: async () => stored, set: async (_k: string, v: unknown) => { writes.push(v) } },
    state: { get: async () => ({ value: undefined }), set: async () => undefined },
  }
  resetOptionsCache()
  const o = await loadOptions(host as never)
  expect(o.reducedMotion).toBe('still')
  expect(writes).toEqual([])
  // a kept Move anyway reads back
  expect(optionsFrom({ ...stored, reducedMotion: 'move' }).reducedMotion).toBe('move')
  expect(optionsFrom({ ...stored, reducedMotion: 'sideways' }).reducedMotion).toBe('still')
  resetOptionsCache()
})

// ---------- Job 1: the pictures ----------
test('Move anyway leaves the reduced-motion rule out of the band and its sky; Stay still keeps it (the same picture as before); Still stays still', () => {
  const view = STATES.low.view
  // Stay still: the look is handed nothing new, so the picture is the one it was
  expect('reducedMotion' in lookOptions(o0(), { width: 742, now: NOW })).toBe(false)
  expect(lookOptions(o0({ reducedMotion: 'move' }), { width: 742, now: NOW }).reducedMotion).toBe('move')
  expect(motionAnyway({ reducedMotion: 'move' })).toBe(true)
  expect(motionAnyway({ reducedMotion: 'still' })).toBe(false)
  expect(motionAnyway(null)).toBe(false)
  const stay = band(view, o0())
  expect(stay).toContain(`${RULE}{[class^="hb--"]:not(.hb--aw):not(.hb--ae):not(.hb--fxend){animation:none!important}}`)
  expect(stay).toMatch(/\.hb--sk\{animation:linear both/) // the sky moves in this picture
  expect(stay).toContain(`${RULE}{.hb--sk{animation:none!important}}`)
  // Move anyway: no such rule anywhere, the same motion otherwise (Lively and Gentle)
  for (const motion of ['lively', 'gentle'] as const) {
    const s = band(view, o0({ motion }))
    const move = band(view, o0({ motion, reducedMotion: 'move' }))
    expect(move).not.toContain('prefers-reduced-motion')
    expect(move).toMatch(/class="hb--shk"/)
    expect(move).toMatch(/\.hb--sk\{animation:linear both/)
    expect(move.replace(/<style>[^<]*<\/style>/g, '')).toBe(s.replace(/<style>[^<]*<\/style>/g, ''))
  }
  // Still: nothing moves, whatever this row says (the still rule with no media query)
  for (const reducedMotion of ['still', 'move'] as const) {
    const s = band(view, o0({ motion: 'still', reducedMotion }))
    expect(s).toContain('[class^="hb--"]:not(.hb--aw):not(.hb--ae):not(.hb--fxend){animation:none!important}')
    expect(s).not.toContain(RULE)
  }
})

test('the window world and an animated item follow it too', () => {
  const view = STATES.normal.view
  const stay = windowScene(view as never, o0({ backdrop: 'world' }), NOW, BOX)!.source
  expect(stay).toContain(`${RULE}{[class^="hbbd-"]{animation:none!important}}`)
  const move = windowScene(view as never, o0({ backdrop: 'world', reducedMotion: 'move' }), NOW, BOX)!.source
  expect(move).not.toContain('prefers-reduced-motion')
  expect(move).toMatch(/animation/)
  const still = windowScene(view as never, o0({ backdrop: 'world', motion: 'still', reducedMotion: 'move' }), NOW, BOX)!.source
  expect(still).toContain('[class^="hbbd-"]{animation:none!important}')
  expect(still).not.toContain(RULE)
  // an item with frames in a pane (the command block): the pane's clock carries Move anyway
  const frame = (c: string) => ({ pal: [c], rows: ['00', '00'] })
  K.useTextures({ v: 2, source: { label: 'made up' }, sprites: { 'item.command': { w: 2, h: 2, pal: ['#ff0000ff'], rows: ['00', '00'], anim: { frametime: 10, interpolate: true, frames: [frame('#00ff00ff'), frame('#0000ffff'), frame('#ffffffff')] } } } } as never)
  try {
    const drawn = (anyway?: boolean) => { const d = new K.Defs('t'); K.withClock(1250, true, () => K.item(d, 'command'), anyway); return d.toString() }
    expect(drawn()).toContain('@media (prefers-reduced-motion:reduce){[class^="t-af"]{animation:none!important}}')
    const a = drawn(true)
    expect(a).toContain('class="t-af4b1"')
    expect(a).not.toContain('prefers-reduced-motion')
    expect(K.useClock(5, true)).toEqual({ now: 5, live: true })
    expect(K.useClock(5, true, true)).toEqual({ now: 5, live: true, anyway: true })
    K.useClock(NaN)
  } finally {
    K.useTextures(null)
  }
})

// ---------- Job 1: /hb status all ----------
const HOME = 'C:/u'
function engine(on: On) {
  mock.clock(on, { now: NOW })
  mock.store(on, {})
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
  on('session.id', () => ({ value: 'id-21' }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.325' } }))
  on('settings.read', () => ({ value: {} }))
  on('agent.list', () => ({ value: [] as never }))
  on('fs.read', () => { throw new Error('ENOENT') })
  on('fs.exists', () => ({ value: false }))
  on('fs.stat', () => { throw new Error('ENOENT') })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.register', () => ({ value: { command: 'hb' } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
}
const hb = async ($: Engine, args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''

test('/hb status all says the band cannot know about reduced motion, and where the setting is; /hb status stays short', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true } as never)
  await hb($, 'status')
  const all = await hb($, 'status all')
  expect(all).toMatch(/^reduced motion: the band cannot know; if nothing moves, see Accessibility Settings \(When Windows animations are off: Stay still\)$/m)
  expect(await hb($, 'status')).not.toMatch(/^reduced motion:/m)
  expect(reducedMotionWords({ motion: 'gentle', reducedMotion: 'move' })).toBe('reduced motion: the band cannot know; if nothing moves, see Accessibility Settings (When Windows animations are off: Move anyway)')
  expect(reducedMotionWords({ motion: 'still', reducedMotion: 'move' })).toBe('reduced motion: the band cannot know; if nothing moves, see Accessibility Settings (Motion is Still)')
})

// ---------- Job 2: the allays and the air row ----------
// made-up pictures of the allay (plain colours, no game pixels)
const block = (w: number, h: number, c: string) => ({ w, h, pal: [c], rows: Array.from({ length: h }, () => '0'.repeat(w)) })
const PACK = { v: 2, source: { label: 'test' }, sprites: { 'ent.allayHead': block(5, 5, '#22ccffff'), 'ent.allayBody': block(2, 4, '#22aaffff'), 'ent.allayCloak': block(2, 5, '#2288ffff'), 'ent.allayArm': block(2, 4, '#22aaffff'), 'ent.allayWing': block(8, 5, '#aaeeffff') } }
/** Every @keyframes name in a picture, as many times as it is defined. */
const keyNames = (src: string) => [...src.matchAll(/@keyframes ([\w-]+)\{/g)].map((m) => m[1]!)

test('with helpers out and a warm cache, the band\'s own allays and the air row\'s timers have their own classes; no keyframes name is defined twice', () => {
  K.useTextures(PACK as never)
  try {
    const base = STATES.normal.view as Record<string, unknown> & { world: Record<string, unknown> }
    const crew = { subs: [{ id: 'a1', t0: NOW - 20_000 }, { id: 'a2', t0: NOW - 40_000, end: NOW - 1_000 }], runs: [], jobs: [], watches: [], mates: [] }
    // a turn just ended: each bubble comes back on its own timer (hb--aw), while the helpers' allays fly
    const view = { ...base, cache: { endedAt: NOW, ttlS: 300, hit: 96 }, world: { ...base.world, crew } }
    const pics = [
      band(view, o0()),
      // the demos with both, as /hb demo draws them in the band's own world
      ...['busy', 'world pr', 'world conflict'].map((name) => {
        const dm = { name, t0: NOW }, dop = demoOpts(dm as never, NOW)
        return hudSvg(demoView(dm as never) as never, { ...lookOptions(o0({ backdrop: 'dirt' }), { width: 742, now: NOW, mode: 'dark', moments: dop.moments ?? {}, idPrefix: 'hb-' }), ground: 'world' } as never).source
      }),
    ]
    for (const src of pics) {
      expect(src).toMatch(/<g class="hb--aw" style="animation-delay:/) // the air row's timers
      expect(src).toMatch(/<g class="hb--alw"><use href="#[^"]*ent\.allayWing/) // the allays' wings
      // each name once: the air row's timer keyframes show the bubble, the wings' turn them
      const names = keyNames(src)
      expect(new Set(names).size).toBe(names.length)
      expect(src).toMatch(/@keyframes hb--aw\{0%,100%\{opacity:1\}\}/)
      expect(src).toMatch(/@keyframes hb--alw\{0%,100%\{transform:scale\(\.99,1\) rotate\(25deg\)\}/)
      // the air row's class rule is its own: no wing beat in it
      for (const m of src.matchAll(/(?:^|[}>])\.hb--aw\{([^}]*)\}/g)) expect(m[1]).not.toContain('animation:hb--')
      // reduced motion (Stay still) now stops the wings: only the air row's timers are kept going
      expect(src).toContain(`${RULE}{[class^="hb--"]:not(.hb--aw):not(.hb--ae):not(.hb--fxend){animation:none!important}}`)
    }
    // Still: the wings are drawn held, with no class
    const still = band(view, o0({ motion: 'still' }))
    expect(still).toContain('x-ent.allayWing')
    expect(still).not.toMatch(/hb--alw/)
  } finally {
    K.useTextures(null)
  }
})
