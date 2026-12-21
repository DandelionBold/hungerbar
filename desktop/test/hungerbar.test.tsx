// claude plugin test desktop: the mod's wiring over the engine's own $, with every engine noun the mod reads answered
// here (usage, the session, files, env, store, clock, agents, git).
import { layerKey, notePointerBorn, notePointerFault, pointerFault, pointerTries, resetPointerFault, retryPointer } from '../hooks/sites/band.tsx'
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { fnv1a } from '../hooks/collect.ts'
import { newRec, onEvent } from '../hooks/sites/pointer.tsx'
import { footerText } from '../hooks/state.ts'
import { signText, steveRig, MOVES } from '../hooks/look/world.js'
import { Defs } from '../hooks/look/kit.js'
import { parseHouse, houseOrder, projectKey } from '../hooks/house.ts'
import { jobOf, digDone, steveOf, steveNextAt, actAfter, moveAfter, eventsBetween, eventOpts, HOLD_MS, WAIT_MS, SLEEP_AFTER_MS, EVENTS0 } from '../hooks/events.ts'
import { cellOf, holeSpot, nextTarget, withCell, zone0 } from '../hooks/look/ground.js'
import { arrival, strollFor, strollAt, steveX, SPEED } from '../hooks/look/walk.js'
import { boxOf, labBandNext, LB0, parseLabBand, SQUARES, squaresWords, STRIP, unreachable } from '../hooks/screens/lab-band.tsx'
import { MOVING_PARTS, optionsFrom, rowOf } from '../hooks/options.ts'
import type { HudView } from '../types/index.d.ts'

const NOW = Date.UTC(2026, 10, 16, 12, 0, 0)
const S = NOW / 1000
const HOME = 'C:/u'
const ACCT = `${HOME}/AppData/Local/hungerbar/acct-${fnv1a(`${HOME}/.claude`.toLowerCase())}`
const ID = '069a79f4-44e9-4726-a5be-fca90e38aaf5'

type Limit = { kind: string; percentUsed: number; resetsAt?: string }
type World = {
  rateLimits: Limit[]; files: Record<string, string>; agents?: { id: string; status: string; description: string; type: string }[]; registered?: number; broken?: boolean
  /** what $.ui.open answers: placed or not */
  placeOk?: boolean
  /** the store at the start */
  store?: Record<string, unknown>
  opened?: { id: string; placement?: string }[]
  closed?: string[]
  invalidated?: number
}

const live = (): World => ({
  rateLimits: [
    { kind: 'five_hour', percentUsed: 38, resetsAt: new Date(NOW + 2 * 3600_000).toISOString() },
    { kind: 'seven_day', percentUsed: 7, resetsAt: new Date(NOW + 3 * 86400_000).toISOString() },
  ],
  files: {},
})

/** Answers every engine call the mod makes, from `w` (read again on each call, so a test can change it). */
function engine(on: On, w: World) {
  const clock = mock.clock(on, { now: NOW })
  mock.store(on, w.store ?? {})
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  const usage = () => ({ startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: w.rateLimits, cost: { usd: 3.2 } })
  on('session.usage', () => {
    if (w.broken) throw new Error('usage failed')
    return { value: usage() }
  })
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 12 }))
  on('session.id', () => ({ value: ID }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.325' } }))
  on('settings.read', () => ({ value: { effortLevel: 'high' } }))
  on('agent.list', () => {
    if (w.broken) throw new Error('list failed')
    return { value: (w.agents ?? []) as never }
  })
  on('fs.read', (_, e) => {
    // the engine hands the path on in the platform's own spelling
    const t = w.files[e.path.split('\\').join('/')]
    if (t === undefined) throw new Error('ENOENT')
    return { value: t }
  })
  on('fs.exists', (_, e) => ({ value: w.files[e.path.split('\\').join('/')] !== undefined }))
  on('fs.stat', () => {
    throw new Error('ENOENT')
  })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: 'not a repo', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.register', () => {
    w.registered = (w.registered ?? 0) + 1
    return { value: { command: 'hb' } }
  })
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  // (counted, then handed to the kit, which draws again what the mod hooks, as the app does: the band and
  // the world draw from memory and are drawn again on a change through it, sites held.ts)
  on('ui.invalidate', (_, e, next) => {
    w.invalidated = (w.invalidated ?? 0) + 1
    return next(e)
  })
  on('ui.open', (_, e) => {
    ;(w.opened ??= []).push({ id: e.id, ...(e.placement ? { placement: e.placement } : {}) })
    return { value: w.placeOk === false ? { isPlaced: false, reason: 'no room' } : { isPlaced: true } }
  })
  on('ui.panes', () => ({ value: (w.opened ?? []).filter((p) => !(w.closed ?? []).includes(p.id)).map((p) => ({ id: p.id, title: p.id, isShown: true, isFocused: false, isPlaced: w.placeOk !== false })) as never }))
  on('ui.close', (_, e) => {
    ;(w.closed ??= []).push(e.id)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  on('classic.Stop', () => ({}) as never)
  return clock
}

const statusOf = (out: string, k: string) => JSON.parse(new RegExp(`^${k}: (.*)$`, "m").exec(out)![1]!)

const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const

async function hb($: Engine, args: string): Promise<string> {
  const r = await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as unknown as Parameters<Engine['command']['run']>[0])
  return r.text ?? ''
}

/** Hungerbar's own row of the band as drawn (the band holds one row per plugin), or undefined. */
async function ourRow(ui: { drawn: () => Promise<unknown> }): Promise<unknown> {
  const t = (await ui.drawn()) as { children?: { part?: { plugin?: string } }[]; part?: { plugin?: string } }
  if (t.part?.plugin === 'hungerbar') return t
  return (t.children ?? []).find((c) => c?.part?.plugin === 'hungerbar')
}

/** The band's picture as drawn, or undefined. */
async function picture($: Engine): Promise<{ source: string; alt: string; width: number; height: number; isInteractive?: boolean } | undefined> {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const svg = await ui.find({ type: 'Svg' })
  await ui.unmount()
  return svg ? (svg.props as { source: string; alt: string; width: number; height: number; isInteractive?: boolean }) : undefined
}

/** The engine answered, a desktop session started and read once; the engine's own row is the text "engine". */
async function started($: Engine, on: On, w: World = live()) {
  const clock = engine(on, w)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  return { clock, w }
}

test('the band draws the look\'s picture as an Svg on desktop, and passes on terminal', async ($, on) => {
  await started($, on)
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const svg = await desk.find({ type: 'Svg' })
  expect(svg).toBeDefined()
  const p = svg!.props as { source: string; alt: string; width: number; height: number; isInteractive?: boolean }
  expect(p.source.startsWith('<svg')).toBe(true)
  expect(p.source.length).toBeLessThan(100_000)
  // an image, never the sandboxed frame: a frame goes blank each time the picture changes (the flicker)
  expect(p.isInteractive).toBeFalsy()
  // 100 columns x 7.5 px, the compact band at 2x
  expect(p.width).toBe(750)
  expect(p.height).toBe(104)
  expect(p.alt).toMatch(/session 62% left; week 93% left/)
  // the band is one row per plugin: ours is the picture, with the engine's own node not handed on in it (the test's
  // own row, "engine", may sit beside it now that Menu buttons is OFF and leaves room)
  expect(JSON.stringify(await ourRow(desk))).not.toMatch(/engine/)
  await desk.unmount()
  const term = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect((await term.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  expect(await term.find({ type: 'Svg' })).toBeUndefined()
  await term.unmount()
})

test('the band draws the plain text line when hudSvg throws', async ($, on) => {
  let broken = false
  // a stored view the look cannot draw (a helper with no id): hudSvg throws on it, the text line does not
  on('state.get', async (_, e, next) => {
    const r = await next(e)
    if (!broken || e.key !== 'hud') return r
    // the answer is { value: { value: <the shaped value>, version } }
    const got = r.value as { value?: { shape: string; value: Record<string, unknown> }; version: number } | undefined
    if (!got?.value) return r
    return { value: { ...got, value: { ...got.value, value: { ...got.value.value, helpers: [null] } } } } as never
  })
  await started($, on)
  broken = true
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  // it says it failed and where to read why, then the figures in the footer's plain words; no row of buttons
  const line = (await ui.find({ type: 'Text', text: /^Hungerbar could not draw the HUD this time \(\/hb status says why\) · / }))?.text
  expect(line).toMatch(/ · session 62% left, resets in 2h00m · week 93% left · context 41% used/)
  expect(await ui.find({ key: 'hb-row-menu' })).toBeUndefined()
  await ui.unmount()
  // /hb status says why (the look's own error), in words, with no JSON
  const s = await hb($, 'status')
  expect(s).toMatch(/^band error: (?!none$).+/m)
  broken = false
  expect(await picture($)).toBeDefined()
  expect(await hb($, 'status')).toMatch(/^band error: none$/m)
})

test('/hb status is short and in words; /hb status all adds the raw data', async ($, on) => {
  await started($, on)
  const s = await hb($, 'status')
  expect(s).not.toMatch(/[{}]/)
  expect(s).toMatch(/^writes: \d+$/m)
  expect(s).toMatch(/^band error: none$/m)
  expect(s).toMatch(/^folder: .+/m)
  expect(s.split('\n').at(-1)).toBe('More: /hb debug, or /hb status all')
  expect(s).not.toMatch(/^demo: /m)
  const all = await hb($, 'status all')
  expect(all).toMatch(/^writes: \d+$/m)
  for (const k of ['live', 'view', 'extra', 'events', 'options']) expect(typeof statusOf(all, k)).toBe('object')
  expect(all).toMatch(/^one-shot timers: /m)
})

test('/hb hide draws no band at all (the game\'s F1), /hb show draws the HUD again', async ($, on) => {
  await started($, on)
  // (drawn once first: a first drawing knows no places yet, so it draws none of his stroll's visits)
  await picture($)
  const shown = await picture($)
  expect(await hb($, 'hide')).toBe('The HUD is hidden (the game\'s F1). /hb show brings it back.')
  // the row goes back to the app: no picture, no buttons, the engine's own row
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  expect(await ui.find({ key: 'hb-row-menu' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await ui.unmount()
  expect(await hb($, 'status')).toMatch(/^drawing: hidden \(F1\)$/m)
  expect(await hb($, 'show')).toMatch(/shown/)
  expect((await picture($))?.source).toBe(shown?.source)
})

test('an options change draws the mounted band again', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await hb($, 'hide')
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  await hb($, 'show')
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await ui.unmount()
})

test('the stored options are read at the start: Size 3x draws the band at 3x', async ($, on) => {
  const w = live()
  w.store = { 'options-v1': { size: 3 } }
  await started($, on, w)
  const p = await picture($)
  // the compact band is 52 GUI px tall at any scale
  expect(p?.height).toBe(156)
})

test('/hb demo shows the look\'s demo states by name with the DEMO plate, and demo off ends it', async ($, on) => {
  await started($, on)
  const liveAlt = (await picture($))!.alt
  expect(await hb($, 'demo ultra')).toMatch(/Showing the demo "ultra"/)
  expect((await picture($))?.alt).toMatch(/demo readings/)
  expect(await hb($, 'status')).toMatch(/^demo: ultra$/m)
  expect(await hb($, 'demo Reset  Held')).toMatch(/"reset held"/)
  expect(await hb($, 'demo off')).toMatch(/Demo off/)
  expect((await picture($))?.alt).toBe(liveAlt)
  expect(await hb($, 'demo nope')).toMatch(/There is no demo "nope"\. Demo states: normal \| .*poison hit/)
  const list = await hb($, 'demo')
  for (const name of ['death', 'banned', 'spend and fable', 'regeneration ending', 'hit']) expect(list).toContain(name)
})

test('a reload that raises no desktop start: the band drawing on the desktop starts the mod (the pack, the options, /hb)', async ($, on) => {
  const w = live()
  const clock = engine(on, w)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  // the app hosts the session headless: its start names no surface, and no attach follows (a hot reload)
  await $.session.start({ cwd: 'C:/work', surface: null, isInteractive: false } as never)
  expect(w.registered ?? 0).toBe(0)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await clock.advance(10)
  await ui.unmount()
  // started once, by the band, outside the drawing: /hb is registered, and it says what started it
  expect(w.registered).toBe(1)
  expect(await hb($, 'status')).toMatch(/^started by: the band$/m)
  // drawing again starts nothing more
  const again = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await clock.advance(10)
  await again.unmount()
  expect(w.registered).toBe(1)
})

test('a desktop start names what started the mod in /hb status', async ($, on) => {
  await started($, on)
  expect(await hb($, 'status')).toMatch(/^started by: session\.start$/m)
})

test('the one-shot timer: one $.clock.after for the moment\'s end, never two pending, and the band drawn then', async ($, on) => {
  const { clock, w } = await started($, on)
  const timers = (s: string) => /^one-shot timers: (\d+) armed, (\d+) fired/m.exec(s)!.slice(1).map(Number)
  expect(timers(await hb($, 'status all'))).toEqual([0, 0])
  await hb($, 'demo hit')
  // refreshes while the moment plays arm nothing more
  await hb($, 'status')
  await hb($, 'status')
  let t = await hb($, 'status all')
  expect(timers(t)).toEqual([1, 0])
  expect(t).toMatch(/next in 2000 ms/)
  const drawnBefore = w.invalidated ?? 0
  await clock.advance(2_000)
  t = await hb($, 'status all')
  expect(timers(t)).toEqual([1, 1])
  expect(t).toMatch(/none pending/)
  expect((w.invalidated ?? 0) - drawnBefore).toBe(1)
  // a toast demo: one timer, at the toast's end (6.2 s, the game's 0.6 s in, 5 s, 0.6 s out)
  await hb($, 'demo toast')
  t = await hb($, 'status all')
  expect(timers(t)).toEqual([2, 1])
  expect(t).toMatch(/next in 6200 ms/)
})

test('/hb off draws nothing and /hb on draws again; /hb opens the Game Menu, /hb options the Options', async ($, on) => {
  const { w } = await started($, on)
  expect(await hb($, 'off')).toMatch(/off/)
  expect(await hb($, 'status')).toMatch(/^drawing: off$/m)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await ui.unmount()
  expect(await hb($, 'on')).toMatch(/on/)
  expect(await picture($)).toBeDefined()
  expect(await hb($, '')).toBe('Game Menu opened.')
  expect(await hb($, 'options')).toBe('Options opened.')
  expect(w.opened?.map((p) => p.id)).toEqual(['hb-menu', 'hb-options'])
  const menu = await $.ui.mount({ plugin: 'hungerbar', component: 'Pane', requestId: 'hb-menu', surface: 'desktop', props: { title: 'Game Menu', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} } })
  // the Screens part draws the Game Menu on desktop (test/screens.test.tsx presses its buttons)
  expect((await menu.find({ key: 'menu-back' }))?.text).toBe('Back to Game')
  await menu.unmount()
  expect(await hb($, 'textures')).toMatch(/no game files found/)
  expect(await hb($, 'textures import')).toMatch(/Say where your game is/)
  expect(await hb($, 'what')).toMatch(/there is no "\/hb what"/)
})

const WIDGET = { plugin: 'hungerbar', component: 'Pane', requestId: 'hb-widget', props: { title: 'Hungerbar', isFocused: false, bodyColumns: 30, placement: 'widget', scroll: { offset: 0, bodyRows: 8 }, view: {} } } as const

test('/hb widget opens the scoreboard as a widget, and Place becomes Both', async ($, on) => {
  const w = live()
  await started($, on, w)
  expect(await hb($, 'widget')).toMatch(/widget is open\. Place is now Both/)
  expect(w.opened?.at(-1)?.id).toBe('hb-widget')
  const pane = await $.ui.mount({ ...WIDGET, surface: 'desktop' })
  const sb = (await pane.find({ type: 'Svg' }))?.props as { alt: string; source: string }
  // the Screens part's scoreboard (screens/scoreboard.tsx) draws the widget on desktop
  expect(sb.alt).toMatch(/^Hungerbar scoreboard: Session 62% left, resets .+; Week 93% left, resets .+; Context 41% used; Cost \$3 this session$/)
  await pane.unmount()
  const term = await $.ui.mount({ ...WIDGET, surface: 'terminal' })
  expect(await term.find({ type: 'Text', text: /5h 62%/ })).toBeDefined()
  await term.unmount()
  // Both: the band stays
  expect(await picture($)).toBeDefined()
})

test('Place: Corner widget: the band gives way to a placed widget, and comes back when it is not placed', async ($, on) => {
  const w = live()
  w.store = { 'options-v1': { place: 'corner' } }
  await started($, on, w)
  expect(w.opened?.some((p) => p.id === 'hb-widget')).toBe(true)
  expect(await picture($)).toBeUndefined()
  expect(await hb($, 'status')).toMatch(/^place: corner \(widget placed\)$/m)
  // the window got narrow: the surface no longer places it, and the next refresh gives the band the HUD back
  w.placeOk = false
  expect(await hb($, 'status')).toMatch(/^place: corner \(widget not placed: the band shows the HUD\)$/m)
  expect(await picture($)).toBeDefined()
  // asked for, a widget that cannot be placed says so, and the HUD stays in the band
  expect(await hb($, 'widget')).toMatch(/stays in the band/)
  expect(await picture($)).toBeDefined()
})

test('a refresh with unchanged data does not rewrite the atom', async ($, on) => {
  engine(on, live())
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const first = await hb($, 'status')
  const n = Number(/writes: (\d+)/.exec(first)?.[1])
  expect(n).toBeGreaterThanOrEqual(1)
  await hb($, 'status')
  const again = await hb($, 'status')
  expect(Number(/writes: (\d+)/.exec(again)?.[1])).toBe(n)
})

test('five_hour missing and a saved window past its reset: refilled, not unknown', async ($, on) => {
  const w = live()
  w.rateLimits = w.rateLimits.filter((r) => r.kind !== 'five_hour')
  w.files[`${ACCT}/limits.json`] = JSON.stringify({ v: 1, five_hour: { pct: 70, resets_at: S - 600 }, seven_day: null, at: S - 900 })
  engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const out = await hb($, 'status all')
  const view = JSON.parse(/view: (.*)/.exec(out)![1]!) as { five: { refilled?: boolean; unknown?: boolean; left: number } }
  expect(view.five.refilled).toBe(true)
  expect(view.five.unknown).toBeUndefined()
  expect(view.five.left).toBe(100)
})

test('askedAt is set only by the person\'s prompt on the main turn, never by a helper\'s turn', async ($, on) => {
  engine(on, live())
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await $.turn.start({ text: 'helper work', turnId: 'h1', agentId: 'a1' })
  let l = statusOf(await hb($, 'status all'), 'live')
  expect(l.askedAt).toBe('none') // /hb status says none, never the word null
  await $.turn.start({ text: 'my prompt', turnId: 't1' })
  l = statusOf(await hb($, 'status all'), 'live')
  expect(l.askedAt).toBe(NOW)
  expect(l.working).toBe(true)
})

test('a hook never rejects into a turn: failing reads leave turn.start and turn.complete passing through', async ($, on) => {
  const w = live()
  engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  w.broken = true
  const r = await $.turn.start({ text: 'go', turnId: 't9' })
  expect(r.turnId).toBe('t9')
  const c = await $.turn.complete({ turnId: 't9', answer: 'done', durationMs: 5, isAborted: false, reason: 'answer' })
  expect(c.text).toBe('done')
  expect(await hb($, 'status all')).toMatch(/view: /)
})

test('nothing is rewritten when nothing changed: the hud, the live facts and the memory', async ($, on) => {
  engine(on, live())
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const a = await hb($, 'status')
  await $.turn.start({ text: 'one', turnId: 't1' })
  const b = await hb($, 'status')
  await hb($, 'status')
  const c = await hb($, 'status')
  const n = (s: string, k: string) => Number(new RegExp(`^${k}: (\d+)$`, 'm').exec(s)?.[1])
  expect(n(c, 'writes')).toBe(n(b, 'writes'))
  expect(n(c, 'memory writes')).toBe(n(b, 'memory writes'))
  expect(n(c, 'live writes')).toBe(n(b, 'live writes'))
  expect(n(b, 'live writes')).toBe(n(a, 'live writes') + 1)
})

test('session.attach arms the clocks and /hb once when session.start was not on desktop', async ($, on) => {
  const w = live()
  engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'terminal', isInteractive: true })
  expect(w.registered ?? 0).toBe(0)
  await $.session.attach({ surface: 'desktop', clientId: 'c1' })
  await $.session.attach({ surface: 'desktop', clientId: 'c2' })
  expect(w.registered).toBe(1)
  await hb($, 'status')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await ui.unmount()
})

test('poison hearts from usage.json of the terminal\'s shape, with the usage API on in hungerbar.json', async ($, on) => {
  const w = live()
  w.rateLimits[0] = { kind: 'five_hour', percentUsed: 100, resetsAt: new Date(NOW + 3900_000).toISOString() }
  w.files[`${HOME}/.claude/hungerbar.json`] = JSON.stringify({ network: { usageApi: true } })
  w.files[`${ACCT}/usage.json`] = JSON.stringify({ v: 1, at: S - 60, extra: { enabled: true, usedCents: 420, limitCents: 5000, currency: 'USD' }, scoped: [], lockUntil: 0 })
  engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const view = statusOf(await hb($, 'status all'), 'view')
  expect(view.five.poison).toBe(9)
  expect(view.extra).toEqual({ dollars: 45, paying: true })
})

test('the permission mode seen on a classic hook becomes the view\'s modes; none seen is unknown', async ($, on) => {
  engine(on, live())
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  expect(statusOf(await hb($, 'status all'), 'view').modes).toBeUndefined()
  await $.classic.Stop({ permission_mode: 'plan' } as never)
  expect(statusOf(await hb($, 'status all'), 'view').modes).toEqual(['plan'])
})

test('a finished helper lingers in the 60 s window and raises one Helper finished toast', async ($, on) => {
  const w = live()
  w.agents = [{ id: 'a1', status: 'running', description: 'Explore the repo', type: 'Explore' }]
  const clock = engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  expect(statusOf(await hb($, 'status all'), 'view').agents).toBe(1)
  w.agents = []
  await clock.advance(16_000)
  const out = await hb($, 'status all')
  expect(statusOf(out, 'view').agents).toBe(1)
  const ev = statusOf(out, 'events')
  expect(ev.toasts.map((t: { title: string; text: string }) => `${t.title}: ${t.text}`)).toEqual(['Helper finished: Explore the repo'])
  await clock.advance(50_000)
  expect(statusOf(await hb($, 'status all'), 'view').agents).toBe(0)
})

// ---------- the row of buttons under the band (Menu buttons) ----------
const PANE = (id: string) => ({ plugin: 'hungerbar', component: 'Pane', requestId: id, surface: 'desktop', props: { title: id, isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } }) as const

/** A world whose stored options are these (v: 3, so they are read as chosen). */
const withOptions = (o: Record<string, unknown>): World => ({ ...live(), store: { 'options-v1': { v: 3, ...o } } })

test('the band\'s row: Menu, Statistics and Options under the picture on desktop, dim, right-aligned; none on the terminal', async ($, on) => {
  await started($, on, withOptions({ menuRow: true }))
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await desk.find({ type: 'Svg' })).toBeDefined()
  for (const [key, text] of [['hb-row-menu', 'Menu'], ['hb-row-stats', 'Statistics'], ['hb-row-options', 'Options']]) {
    const b = await desk.find({ key: key! })
    expect(b?.text).toBe(text)
    expect((b?.props as { dimColor?: boolean }).dimColor).toBe(true)
  }
  await desk.unmount()
  // the terminal keeps the engine's own row: no picture, no buttons
  const term = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await term.find({ key: 'hb-row-menu' })).toBeUndefined()
  expect((await term.find({ type: 'Text', text: /engine/ }))?.text).toBe('engine')
  await term.unmount()
})

test('the band\'s row: each press opens its pane and nothing else', async ($, on) => {
  const { w } = await started($, on, withOptions({ menuRow: true }))
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await band.press({ key: 'hb-row-menu' })
  expect(w.opened?.map((p) => p.id)).toEqual(['hb-menu'])
  let menu = await $.ui.mount(PANE('hb-menu'))
  expect((await menu.find({ key: 'menu-back' }))?.text).toBe('Back to Game')
  await menu.unmount()
  await band.press({ key: 'hb-row-stats' })
  expect(w.opened?.map((p) => p.id)).toEqual(['hb-menu', 'hb-menu'])
  menu = await $.ui.mount(PANE('hb-menu'))
  expect(await menu.find({ key: 'st-done' })).toBeDefined()
  expect(await menu.find({ key: 'menu-back' })).toBeUndefined()
  await menu.unmount()
  await band.press({ key: 'hb-row-options' })
  expect(w.opened?.map((p) => p.id)).toEqual(['hb-menu', 'hb-menu', 'hb-options'])
  const opts = await $.ui.mount(PANE('hb-options'))
  expect(await opts.find({ key: 'opt-video' })).toBeDefined()
  await opts.unmount()
  // a press sends nothing and changes no option: the band is drawn as before
  expect(await band.find({ type: 'Svg' })).toBeDefined()
  expect(await hb($, 'status')).toMatch(/^drawing: shown$/m)
  await band.unmount()
})

for (const [why, store] of [['the default', {}], ['a v: 2 ON, which was our old default', { 'options-v1': { v: 2, menuRow: true } }]] as const) {
  test(`Menu buttons OFF (${why}): the band has no row, the picture stays`, async ($, on) => {
    const w = live()
    w.store = store
    await started($, on, w)
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    expect(await ui.find({ type: 'Svg' })).toBeDefined()
    for (const key of ['hb-row-menu', 'hb-row-stats', 'hb-row-options']) expect(await ui.find({ key })).toBeUndefined()
    await ui.unmount()
  })
}

// ---------- Hover and click: the pointer region over the picture ----------
type Found = { props: unknown } | undefined
const svgSource = async (ui: { find: (q: { type: string }) => Promise<Found> }) => ((await ui.find({ type: 'Svg' }))?.props as { source: string } | undefined)?.source ?? ''

test('Hover and click ON: the pointer region lies over the picture and the engine takes the tree; OFF: no Client', async ($, on) => {
  await started($, on, withOptions({ pointer: 'on' }))
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const row = JSON.stringify(await ourRow(desk))
  // the picture, then over it an absolute Box from edge to edge holding the Client, inside a relative Box
  expect(row).toMatch(/"position":"relative".*"type":"Svg".*"position":"absolute"/)
  const client = await desk.find({ type: 'Client' })
  expect(client).toBeDefined()
  const cp = client!.props as { module: string; width: string; height: string; props: { zones: { id: string; x: number; y: number; w: number; h: number }[] } }
  expect([client!.key ?? (client!.props as { key?: string }).key, cp.width, cp.height]).toEqual(['hb-pointer', '100%', 6]) // (104 px over rows of 19)
  const ids = cp.props.zones.map((z) => z.id)
  for (const id of ['hearts', 'food', 'xp', 'cell:0', 'cell:8']) expect(ids).toContain(id)
  for (const z of cp.props.zones) for (const n of [z.x, z.y, z.x + z.w, z.y + z.h]) expect(n >= 0 && n <= 1.0001).toBe(true)
  await desk.unmount()
  // /hb pointer off: the band as before, no Client
  expect(await hb($, 'pointer off')).toMatch(/^Hover and click is OFF/)
  const off = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await off.find({ type: 'Svg' })).toBeDefined()
  expect(await off.find({ type: 'Client' })).toBeUndefined()
  await off.unmount()
  expect(await hb($, 'pointer on')).toMatch(/^Hover and click is ON/)
  expect(await hb($, 'pointer')).toMatch(/^Hover and click is ON\./)
  // the terminal: the engine's own row, no region
  const term = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await term.find({ type: 'Client' })).toBeUndefined()
  await term.unmount()
})

test('Hover and click ON by default: the band has its Client, and /hb says so', async ($, on) => {
  await started($, on)
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await desk.find({ type: 'Svg' })).toBeDefined()
  expect(await desk.find({ type: 'Client' })).toBeDefined()
  await desk.unmount()
  expect(await hb($, 'pointer')).toMatch(/^Hover and click is ON\./)
  expect(await hb($, 'status')).toMatch(/^hover and click: ON/m)
  expect(await hb($, 'help')).toMatch(/^\/hb pointer on, \/hb pointer off /m)
})

/** A post as the region sends it (sites/pointer.tsx PointerPost): its whole state. */
const ptr = (hover: string | null, press?: { id: string; n: number; i?: string }): Record<string, string | number | null> =>
  (press ? { hover, press: press.id, n: press.n, i: press.i ?? 'tst1', cols: 100, rows: 5 } : { hover, i: 'tst1', cols: 100, rows: 5 })

test('Hover and click: a hover on cell 0 draws its tooltip in the next picture, a hover off takes it away', async ($, on) => {
  const { w } = await started($, on, withOptions({ pointer: 'on' }))
  // (drawn once first: a first drawing knows no places yet, so it draws none of his stroll's visits)
  await picture($)
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const plain = await svgSource(desk)
  const redraws = w.invalidated ?? 0
  await desk.post(ptr('cell:0'), { in: 'hb-pointer' })
  const tipped = await svgSource(desk)
  expect(tipped).not.toBe(plain)
  expect(tipped.length).toBeLessThan(100_000)
  // the same hover again writes nothing, and draws nothing new
  await desk.post(ptr('cell:0'), { in: 'hb-pointer' })
  expect(await svgSource(desk)).toBe(tipped)
  // a made-up id or a bad post is ignored
  await desk.post(ptr('<script>'), { in: 'hb-pointer' })
  await desk.post({ nope: 1 }, { in: 'hb-pointer' })
  expect(await svgSource(desk)).toBe(tipped)
  // a zone with no tooltip (cell 7 holds nothing in this world: his four tools fill the first slots) is no hover:
  // as pointing at nothing
  await desk.post(ptr('cell:6'), { in: 'hb-pointer' })
  expect(await svgSource(desk)).toBe(plain)
  await desk.post(ptr('cell:0'), { in: 'hb-pointer' })
  expect(await svgSource(desk)).toBe(tipped)
  await desk.post(ptr(null), { in: 'hb-pointer' })
  expect(await svgSource(desk)).toBe(plain)
  expect(w.invalidated ?? 0).toBe(redraws)
  await desk.unmount()
})

test('Hover and click: the zones with a tooltip are marked tip, the empty hotbar cells are not', async ($, on) => {
  await started($, on, withOptions({ pointer: 'on' }))
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const zones = ((await desk.find({ type: 'Client' }))!.props as { props: { zones: { id: string; tip?: boolean }[] } }).props.zones
  const tip = (id: string) => zones.find((z) => z.id === id)?.tip === true
  for (const id of ['hearts', 'food', 'xp', 'cell:0']) expect(tip(id)).toBe(true)
  expect(zones.some((z) => /^cell:/.test(z.id) && !z.tip)).toBe(true)
  // a level zone counts as the XP bar's tooltip when both are drawn
  if (zones.some((z) => z.id === 'level')) expect(tip('level')).toBe(true)
  await desk.unmount()
})

test('Hover and click: no tooltip is left drawn with nobody pointing (/hb hide, /hb off, a survey, the ban screen, the layer turned off and on)', async ($, on) => {
  const { clock } = await started($, on, withOptions({ pointer: 'on' }))
  // the tooltip opts.tip shows is the one drawn visible with no :hover
  const shown = (src: string) => /-tip(for" data-i="\d+)?" style="opacity:1"/.test(src)
  let desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const steps: [string, boolean][] = []
  const point = async (name: string) => {
    await desk.post(ptr('cell:0'), { in: 'hb-pointer' })
    steps.push([name + ': pointed, tooltip shown', shown(await svgSource(desk))])
  }
  const again = async (name: string) => {
    await desk.unmount()
    await clock.advance(1_000)
    desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
    steps.push([name + ': layer back', (await desk.find({ type: 'Client' })) !== undefined])
    steps.push([name + ': no tooltip after', !shown(await svgSource(desk))])
  }
  steps.push(['at first: no tooltip', !shown(await svgSource(desk))])
  // /hb hide, then /hb show
  await point('hide')
  expect(await hb($, 'hide')).toMatch(/hidden/)
  expect(await hb($, 'show')).toBe('The HUD is shown.')
  await again('hide')
  // /hb off, then /hb on
  await point('off')
  expect(await hb($, 'off')).toMatch(/^Hungerbar is off/)
  expect(await hb($, 'on')).toBe('Hungerbar is on.')
  await again('off')
  // a survey takes the row, then gives it back
  await point('survey')
  const survey = await $.ui.mount({ ...BAND, requestId: 'band-2', surface: 'desktop', props: { ...BAND.props, hasSurvey: true } })
  steps.push(['survey: no band', (await survey.find({ type: 'Svg' })) === undefined])
  await survey.unmount()
  await again('survey')
  // the ban screen has no zones, so no layer: then the live band again
  await point('ban')
  expect(await hb($, 'demo banned')).toMatch(/^Showing the demo "banned"/)
  const ban = await $.ui.mount({ ...BAND, requestId: 'band-2', surface: 'desktop' })
  steps.push(['ban: no layer', (await ban.find({ type: 'Client' })) === undefined])
  await ban.unmount()
  expect(await hb($, 'demo off')).toMatch(/^Demo off/)
  await again('ban')
  // the layer turned off and on again
  await point('pointer')
  expect(await hb($, 'pointer off')).toMatch(/^Hover and click is OFF/)
  expect(await hb($, 'pointer on')).toMatch(/^Hover and click is ON/)
  await again('pointer')
  // and a hover after the layer came back shows as before
  await point('last')
  await desk.unmount()
  expect(steps.filter(([, ok]) => !ok).map(([n]) => n)).toEqual([])
  expect(steps.length).toBe(19)
})

test('Hover and click: the region (sites/pointer.tsx) ignores enter, posts no hover for a zone with no tooltip, and carries hover and press in one post', () => {
  const zones = [
    { id: 'cell:0', x: 0, y: 0, w: 0.5, h: 1, tip: true },
    { id: 'cell:2', x: 0.5, y: 0, w: 0.5, h: 1 },
  ]
  const rec = newRec({ zones }, 'abc1')
  // enter says where the last move was, not where the pointer is: nothing
  expect(onEvent(rec, { type: 'enter', x: 2, y: 0 }, 10, 1)).toBeNull()
  expect(rec.hover).toBeNull()
  // over the empty cell: no post at all
  expect(onEvent(rec, { type: 'move', x: 7, y: 0 }, 10, 1)).toBeNull()
  // over cell 0: the hover
  expect(onEvent(rec, { type: 'move', x: 2, y: 0 }, 10, 1)).toEqual({ hover: 'cell:0', i: 'abc1', cols: 10, rows: 1 })
  // a click on cell 0: one post with the hover and the press
  expect(onEvent(rec, { type: 'down', x: 2, y: 0, button: 'left' }, 10, 1)).toBeNull()
  expect(onEvent(rec, { type: 'up', x: 2, y: 0, button: 'left' }, 10, 1)).toEqual({ hover: 'cell:0', press: 'cell:0', n: 1, i: 'abc1', cols: 10, rows: 1 })
  // the next post (a hover change) still carries that press, so a post that replaced it loses nothing
  expect(onEvent(rec, { type: 'move', x: 7, y: 0 }, 10, 1)).toEqual({ hover: null, press: 'cell:0', n: 1, i: 'abc1', cols: 10, rows: 1 })
  // a click on the empty cell works: a press, no hover
  onEvent(rec, { type: 'down', x: 7, y: 0, button: 'left' }, 10, 1)
  expect(onEvent(rec, { type: 'up', x: 7, y: 0, button: 'left' }, 10, 1)).toEqual({ hover: null, press: 'cell:2', n: 2, i: 'abc1', cols: 10, rows: 1 })
  // leaving with no hover: nothing new
  expect(onEvent(rec, { type: 'leave', x: 7, y: 0 }, 10, 1)).toBeNull()
})

test('the region is measured by the band\'s own rows: where the app says one row whatever its height, every part answers where it is drawn', async ($, on) => {
  // the band is 104 px, 5.47 rows of 19: hearts 26 to 44 px down, the hotbar 62 to 102
  const zones = [{ id: 'hearts', x: 0.2, y: 0.25, w: 0.27, h: 0.17, tip: true }, { id: 'cell:0', x: 0.2, y: 0.6, w: 0.05, h: 0.38, tip: true }]
  const rec = newRec({ zones, rows: 5.47 }, 'abc1')
  const move = (px: number) => onEvent(rec, { type: 'move', x: 22, y: Math.floor(px / 19), fine: { x: 22, y: px / 19 } }, 100, 1)
  expect(move(35)).toEqual({ hover: 'hearts', i: 'abc1', cols: 100, rows: 1, y: 1.8 })
  expect(move(82)).toEqual({ hover: 'cell:0', i: 'abc1', cols: 100, rows: 1, y: 4.3 })
  // over the top edge there is nothing here: it was the whole band squeezed into it before
  expect(move(12)?.hover).toBe(null)
  // and in the band itself: the layer is as many rows tall as the picture, and is told so
  await started($, on, withOptions({ pointer: 'on', hint: false }))
  await picture($)
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const plain = await svgSource(desk)
  const c = (await desk.find({ type: 'Client' }))!.props as { height: unknown; props: { rows: number } }
  expect([c.height, c.props.rows]).toEqual([6, 5.47])
  await desk.resize({ columns: 100, rows: 1, in: 'hb-pointer' })
  await desk.pointer({ type: 'move', x: 28, y: 4, in: 'hb-pointer' })
  expect(await svgSource(desk)).not.toBe(plain)
  expect(await hb($, 'status all')).toMatch(/tooltip lower down \(hotbar slot 1\), 4\.5 rows down/)
  await desk.unmount()
})

test('Hover and click: the region turns the pointer into zones, end to end; a click on cell 0 opens the Inventory, on the hearts Statistics', async ($, on) => {
  const { w } = await started($, on, withOptions({ pointer: 'on', hint: false }))
  // (drawn once first: a first drawing knows no places yet, so it draws none of his stroll's visits)
  await picture($)
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const plain = await svgSource(desk)
  // the band is 100 columns; say the picture takes 5 rows. cell 0 is 194 to 234 of 750 px across, 62 to 102 of 104 down
  await desk.resize({ columns: 100, rows: 5, in: 'hb-pointer' })
  // enter carries no position of its own: nothing yet; the first move shows cell 0's tooltip
  await desk.pointer({ type: 'enter', x: 28, y: 3, in: 'hb-pointer' })
  expect(await svgSource(desk)).toBe(plain)
  await desk.pointer({ type: 'move', x: 28, y: 3, in: 'hb-pointer' })
  expect(await svgSource(desk)).not.toBe(plain)
  // a press: down and up on the same zone
  await desk.pointer({ type: 'down', x: 28, y: 3, button: 'left', in: 'hb-pointer' })
  await desk.pointer({ type: 'up', x: 28, y: 3, button: 'left', in: 'hb-pointer' })
  expect(w.opened?.map((p) => p.id)).toEqual(['hb-menu'])
  let pane = await $.ui.mount(PANE('hb-menu'))
  expect(await pane.find({ key: 'inv-done' })).toBeDefined()
  await pane.unmount()
  // down on cell 0, up somewhere else: no press
  await desk.pointer({ type: 'down', x: 28, y: 3, button: 'left', in: 'hb-pointer' })
  await desk.pointer({ type: 'up', x: 90, y: 0, button: 'left', in: 'hb-pointer' })
  expect(w.opened?.length).toBe(1)
  // the hearts (150 to 354 px across, 26 to 44 down): Statistics
  await desk.post(ptr('hearts', { id: 'hearts', n: 1 }), { in: 'hb-pointer' })
  expect(w.opened?.map((p) => p.id)).toEqual(['hb-menu', 'hb-menu'])
  pane = await $.ui.mount(PANE('hb-menu'))
  expect(await pane.find({ key: 'st-done' })).toBeDefined()
  await pane.unmount()
  // the same press carried again in the next post (a hover change) opens nothing more
  await desk.post(ptr(null, { id: 'hearts', n: 1 }), { in: 'hb-pointer' })
  expect(w.opened?.length).toBe(2)
  // leaving the region takes the tooltip away
  await desk.pointer({ type: 'leave', x: 90, y: 0, in: 'hb-pointer' })
  expect(await svgSource(desk)).toBe(plain)
  // a press on nothing it knows opens nothing; a press with no count or tag is not taken
  await desk.post(ptr(null, { id: 'sky', n: 2 }), { in: 'hb-pointer' })
  await desk.post({ hover: null, press: 'cell:0' }, { in: 'hb-pointer' })
  expect(w.opened?.length).toBe(2)
  // the look's ids past the first list: a plate (Config error, DEMO) opens nothing, a second boss bar opens Statistics
  await desk.post(ptr(null, { id: 'plate:0', n: 3 }), { in: 'hb-pointer' })
  expect(w.opened?.length).toBe(2)
  await desk.post(ptr(null, { id: 'boss:1', n: 4 }), { in: 'hb-pointer' })
  expect(w.opened?.map((p) => p.id)).toEqual(['hb-menu', 'hb-menu', 'hb-menu'])
  // an empty hotbar cell has no tooltip but a click on it still opens the Inventory; another region's first press counts
  await desk.post(ptr(null, { id: 'cell:2', n: 1, i: 'tst2' }), { in: 'hb-pointer' })
  expect(w.opened?.length).toBe(4)
  await desk.unmount()
})

test('Hover and click: the world\'s zones: the terrain and the spawn point open Statistics, the pull request nothing', async ($, on) => {
  const { w } = await started($, on, withOptions({ pointer: 'on', hint: false }))
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await svgSource(desk)
  await desk.post(ptr(null, { id: 'terrain', n: 1 }), { in: 'hb-pointer' })
  expect(w.opened?.map((p) => p.id)).toEqual(['hb-menu'])
  let pane = await $.ui.mount(PANE('hb-menu'))
  expect(await pane.find({ key: 'st-done' })).toBeDefined()
  await pane.unmount()
  await desk.post(ptr(null, { id: 'spawn', n: 2 }), { in: 'hb-pointer' })
  expect(w.opened?.length).toBe(2)
  pane = await $.ui.mount(PANE('hb-menu'))
  expect(await pane.find({ key: 'st-done' })).toBeDefined()
  await pane.unmount()
  // a picture cannot open a web address: a press on the pull request opens nothing
  await desk.post(ptr(null, { id: 'pr', n: 3 }), { in: 'hb-pointer' })
  expect(w.opened?.length).toBe(2)
  await desk.unmount()
})

test('the click hint: shown while Hover and click is ON until the first press on the band, then Click hint is OFF for good', async ($, on) => {
  await started($, on, withOptions({ pointer: 'on' }))
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const alt = async () => ((await desk.find({ type: 'Svg' }))?.props as { alt: string }).alt
  expect(await alt()).toMatch(/Open your inventory/)
  await desk.post(ptr(null, { id: 'cell:0', n: 1 }), { in: 'hb-pointer' })
  expect(await alt()).not.toMatch(/Open your inventory/)
  expect(statusOf(await hb($, 'status all'), 'options').hint).toBe(false)
  await desk.unmount()
})

test('Steve: a failed main-loop tool hurts him for a moment, Claude asking turns him to look, a prompt and a tool that ends bring him back', async ($, on) => {
  // the engine's answers first (they are registered before the test's first call), then the desktop start
  const clock = engine(on, live())
  on('tool.call', (_, e) => (String(e.tool) === 'Bash' ? { result: 'no shell', isError: true, text: 'no shell' } : { result: {}, text: 'ok' }) as never)
  on('classic.Notification', () => ({}) as never)
  on('classic.PermissionRequest', () => ({}) as never)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  // the act is noted detached (the hook never waits on it): read until it settles, a few reads at most
  const act = async (): Promise<unknown> => { let a: unknown, prev = ''; for (let i = 0; i < 8; i++) { a = statusOf(await hb($, 'status all'), 'live').act; const cur = JSON.stringify(a); if (i > 0 && cur === prev) break; prev = cur } return a }
  expect(await act()).toBe('none')
  const idle = await picture($)
  // a helper's tool is not Steve's
  await $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a1' } as never)
  expect(await act()).toBe('none')
  // the main loop's tool fails: hurt, and the band draws him so (the look's view.world.steve)
  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  expect(await act()).toEqual({ kind: 'hurt', t0: NOW })
  expect((await picture($))?.source).not.toBe(idle?.source)
  // Claude asks for a permission: he looks; the person's next prompt ends the look
  await $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {} } as never)
  expect(await act()).toEqual({ kind: 'look', t0: NOW })
  await $.turn.start({ text: 'go on', turnId: 't1' })
  expect(await act()).toEqual({ kind: 'look', t0: NOW, until: NOW + 1_500 })
  // a notification: look again; a tool that runs and ends well: none (he swings while the turn works)
  await $.classic.Notification({ message: 'Claude is waiting for your input', notification_type: 'idle_prompt' } as never)
  expect(await act()).toEqual({ kind: 'look', t0: NOW })
  await $.tool.call({ tool: 'Read', file_path: 'C:/work/a.ts' } as never)
  expect(await act()).toMatchObject({ kind: 'tool', job: 'read', t0: NOW, until: NOW + 1_500 })
  // a hurt within its moment stays through a prompt (the band stops drawing it HURT_MS after it began)
  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  await clock.advance(1_000)
  await $.turn.start({ text: 'again', turnId: 't2' })
  expect(await act()).toEqual({ kind: 'hurt', t0: NOW })
})

test('/hb seed sets the world\'s seed (kept with the Options), /hb seed off goes back to the session\'s id', async ($, on) => {
  await started($, on)
  const world = async () => statusOf(await hb($, 'status all'), 'view').world
  expect((await world()).seed).toBe(ID)
  expect((await world()).folder).toBe('C:/work')
  expect(await hb($, 'seed')).toMatch(/this session's id/)
  expect(await hb($, 'seed  my world ')).toMatch(/"my world"/)
  expect((await world()).seed).toBe('my world')
  expect(statusOf(await hb($, 'status all'), 'options').worldSeed).toBe('my world')
  expect(await hb($, 'seed off')).toMatch(/this session's id/)
  expect((await world()).seed).toBe(ID)
})

// ---------- the lab ----------
test('/hb lab opens the lab pane, which draws its numbered tests on desktop with no refusal; an answer is kept', async ($, on) => {
  const { w } = await started($, on)
  expect(await hb($, 'lab')).toBe('Hungerbar lab opened.')
  expect(w.opened?.at(-1)?.id).toBe('hb-lab')
  const lab = await $.ui.mount(PANE('hb-lab'))
  // the Screens part drew it (register.tsx's stand-in says it failed)
  expect(await lab.find({ type: 'Text', text: /could not be drawn/ })).toBeUndefined()
  // 1 to 10, then 10b (the region beside the slots), then 11 to 13 (they run in the band)
  for (const n of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '10b', '11', '12', '13']) expect(await lab.find({ type: 'Text', text: new RegExp(`^${n}\\.  `) })).toBeDefined()
  expect(await lab.find({ type: 'Svg' })).toBeDefined()
  for (const key of ['lab-1-yes', 'lab-3-no', 'lab-4-yes', 'lab-7-primary', 'lab-7-hotkey', 'lab-9-yes', 'lab-10b-no', 'lab-type-yes', 'lab-type-no', 'lab-band-start', 'lab-band-stop', 'lab-pointer-on', 'lab-pointer-off', 'lab-close']) expect(await lab.find({ key })).toBeDefined()
  expect((await lab.findAll({ type: 'Text', text: /^Found: / })).map((t) => t.text)).toEqual(['Found: not run yet', 'Found: not tried yet', 'Found: not run yet'])
  expect((await lab.find({ type: 'Text', text: /^So far: / }))?.text).toBe('So far: 1 not answered · 3 not answered · 4 not answered · 9 not answered · 10 not answered · 10b not answered · typing after a click not answered')
  await lab.press({ key: 'lab-3-no' })
  expect((await lab.find({ type: 'Text', text: /^So far: / }))?.text).toBe('So far: 1 not answered · 3 does not · 4 not answered · 9 not answered · 10 not answered · 10b not answered · typing after a click not answered')
  // test 10's question: after a click on the picture, does typing reach the prompt? kept with the other answers
  expect(await lab.find({ type: 'Text', text: 'Click the picture, then type in the prompt: do your letters arrive in the prompt?' })).toBeDefined()
  expect((await lab.find({ key: 'lab-type-yes' }))?.text).toBe('Yes, I can type')
  expect((await lab.find({ key: 'lab-type-no' }))?.text).toBe('No, typing is stuck (Esc frees it)')
  await lab.press({ key: 'lab-type-no' })
  expect((await lab.find({ type: 'Text', text: /^So far: / }))?.text).toMatch(/· typing after a click is stuck$/)
  expect((await lab.find({ type: 'Text', text: /^Kept: / }))?.text).toBe('Kept: typing after a click is stuck.')
  await lab.press({ key: 'lab-7-primary' })
  expect((await lab.find({ type: 'Text', text: /^Pressed: / }))?.text).toBe('Pressed: Primary.')
  await lab.press({ key: 'lab-close' })
  expect(w.closed).toContain('hb-lab')
  await lab.unmount()
  // the Game Menu has its way in, and /hb's help names it
  const menu = await $.ui.mount(PANE('hb-menu'))
  // the lab is the last button of the Game Menu, in its own row with its dim line
  const keys = (await menu.findAll({ type: 'Button' })).map((b) => b.key)
  expect(keys.at(-1)).toBe('menu-lab')
  expect(await menu.find({ type: 'Text', text: 'Test page: shows what this app can draw' })).toBeDefined()
  await menu.press({ key: 'menu-lab' })
  expect(w.opened?.at(-1)?.id).toBe('hb-lab')
  await menu.unmount()
  expect(await hb($, 'help')).toMatch(/^\/hb lab /m)
})

test('the lab\'s pointer tests: 9 prints what its region gets; 10 and 10b light the slot pointed at through the hook; the buttons turn Hover and click on and off', async ($, on) => {
  await started($, on)
  const lab = await $.ui.mount(PANE('hb-lab'))
  // 9: the region prints each event, live
  await lab.resize({ columns: 40, rows: 3, in: 'lab-9' })
  expect(await lab.find({ type: 'Text', text: 'Point here, then click', in: 'lab-9' })).toBeDefined()
  await lab.pointer({ type: 'enter', x: 12, y: 1, in: 'lab-9' })
  await lab.pointer({ type: 'move', x: 12, y: 1, fine: { x: 12.4, y: 1.2 }, in: 'lab-9' })
  // the sub-cell position shows where the surface gives one (this kit's desktop gives none)
  expect(await lab.find({ type: 'Text', text: /^move x 12 y 1( \(fine 12\.4, 1\.2\))?$/, in: 'lab-9' })).toBeDefined()
  await lab.pointer({ type: 'down', x: 12, y: 1, button: 'left', in: 'lab-9' })
  expect(await lab.find({ type: 'Text', text: /^down left x 12 y 1$/, in: 'lab-9' })).toBeDefined()
  await lab.pointer({ type: 'up', x: 12, y: 1, button: 'left', in: 'lab-9' })
  await lab.pointer({ type: 'leave', x: 12, y: 1, in: 'lab-9' })
  expect(await lab.find({ type: 'Text', text: 'leave', in: 'lab-9' })).toBeDefined()
  expect(await lab.find({ type: 'Text', text: 'enter 1 · leave 1 · move 1 · down 1', in: 'lab-9' })).toBeDefined()
  expect((await lab.findAll({ type: 'Text', in: 'lab-9' })).map((t) => t.text).at(-1)).toBe('clicks 1 · region 40 columns x 3 rows')
  // one cell's size in px: not known until test 10's region has posted
  expect((await lab.find({ type: 'Text', text: /^One cell/ }))?.text).toBe('One cell in px: not known yet. Point at test 10 once and it is worked out from that region.')
  // 10: the region over the slots; the slot pointed at lights and the hook's line says so
  const slots = async () => (await lab.findAll({ type: 'Svg' })).map((s) => (s.props as { source: string; alt: string })).filter((p) => /^Test 10b?:/.test(p.alt))
  const before = (await slots()).map((p) => p.source)
  expect(before[0]).toMatch(/point at a slot/)
  await lab.resize({ columns: 40, rows: 2, in: 'lab-10' })
  await lab.pointer({ type: 'move', x: 6, y: 1, in: 'lab-10' })
  let now = await slots()
  expect(now[0]!.source).toMatch(/>Book</)
  expect(now[1]!.source).toBe(before[1]!)
  expect(await lab.find({ type: 'Text', text: 'The hook last got: 10: hover Book' })).toBeDefined()
  // 300 x 44 px over 40 columns x 2 rows: 7.5 x 22 px a cell
  expect((await lab.find({ type: 'Text', text: /^One cell/ }))?.text).toBe('One cell: about 7.5 x 22 px (worked out from test 10\'s region, which covers a 300 x 44 px picture).')
  // 10b: the region beside the slots, a quarter each
  await lab.resize({ columns: 20, rows: 2, in: 'lab-10b' })
  await lab.pointer({ type: 'move', x: 16, y: 0, in: 'lab-10b' })
  now = await slots()
  expect(now[1]!.source).toMatch(/>Grass block</)
  await lab.pointer({ type: 'down', x: 16, y: 0, button: 'left', in: 'lab-10b' })
  await lab.pointer({ type: 'up', x: 16, y: 0, button: 'left', in: 'lab-10b' })
  expect(await lab.find({ type: 'Text', text: 'The hook last got: 10b: click on Grass block' })).toBeDefined()
  // the buttons: Hover and click on for the band, and off
  await lab.press({ key: 'lab-pointer-on' })
  expect(await hb($, 'pointer')).toMatch(/^Hover and click is ON\./)
  expect(await lab.find({ type: 'Text', text: /^Hover and click is ON for the band/ })).toBeDefined()
  await lab.press({ key: 'lab-pointer-off' })
  expect(await hb($, 'pointer')).toMatch(/^Hover and click is OFF\./)
  await lab.unmount()
})

// ---------- the lab's tests 11 to 13, in the band ----------
test('lab 11 (pure): 44 squares the game\'s 18 px apart; whole text cells over his band reach every one, a coarser pointer cannot; a post moves the state', () => {
  expect(SQUARES.length).toBe(44)
  expect(boxOf('s:0')).toEqual({ x: 138, y: 4, w: 18, h: 18 })
  expect(boxOf('g:34')).toEqual({ x: 4 + 6 * 18, y: 4 + 4 * 18, w: 18, h: 18 })
  expect(boxOf('g:35')).toBeNull()
  expect(boxOf('a:scroll')).toEqual({ x: 179, y: 49, w: 38, h: 14 })
  // his band at scale 2: the picture 608 x 196 px, cells about 7.5 x 18 px: 81 x 11 cells reach every square
  expect(unreachable(81, 11)).toEqual([])
  // cells of about 40 x 39 px (15 x 5) step over a slot and the grid's last column
  expect(squaresWords(unreachable(15, 5))).toBe('slot 3; row 1 col 7; row 2 col 7; row 3 col 7; row 4 col 7; row 5 col 7')
  expect(squaresWords(['s:0', 's:1', 's:2', 's:4', 'g:0', 'g:8', 'g:9'])).toBe('slots 1-3, 5; row 1 col 1; row 2 col 2-3')
  expect(squaresWords([])).toBe('none')
  // the region's first words give its size only; a hover reaches a square; a click marks it; 12, 13 and 13's answers act
  const s0 = { ...LB0, on: true, at: 1 }
  let r = labBandNext(s0, { born: true, hover: 'g:3', cols: 81, rows: 11 }, 5)
  expect(r.next).toEqual({ ...s0, cols: 81, rows: 11 })
  r = labBandNext(r.next, { hover: 'g:3' }, 6)
  expect(r.next).toMatchObject({ hover: 'g:3', reached: ['g:3'], marked: [], at: 6 })
  r = labBandNext(r.next, { hover: 's:8', press: 's:8' }, 7)
  expect(r.next).toMatchObject({ hover: 's:8', reached: ['g:3', 's:8'], marked: ['s:8'], at: 7 })
  expect(r.act).toBeNull()
  expect(labBandNext(r.next, { hover: 'pane', press: 'pane' }, 8).act).toBe('pane')
  expect(labBandNext(r.next, { press: 'tall' }, 8).act).toBe('tall')
  expect(labBandNext(r.next, { press: 'a:cut' }, 8).act).toBe('cut')
  // what is kept: anything malformed reads as not run
  expect(parseLabBand({ v: 1, t11: { at: 3, reached: ['s:0', 'x:9', 7], marked: [], cols: 81, rows: 11, scale: 2 } }).t11?.reached).toEqual(['s:0'])
  expect(parseLabBand({ v: 2, t12: { at: 1, opened: true } })).toEqual({ v: 1 })
  expect(parseLabBand('nothing')).toEqual({ v: 1 })
})

/** The pointer cell whose middle is in a zone of the lab strip, for a region of cols x rows cells. */
const cellIn = (id: string, cols: number, rows: number) => {
  const b = boxOf(id)!
  return { x: Math.floor(((b.x + b.w / 2) / STRIP.w) * cols), y: Math.floor(((b.y + b.h / 2) / STRIP.h) * rows) }
}
const LAB_BAND = { ...BAND, surface: 'desktop', viewport: { columns: 107, rows: 54 } } as const
const altOf = async (ui: { find: (q: { type: string }) => Promise<Found> }) => ((await ui.find({ type: 'Svg' }))?.props as { alt?: string } | undefined)?.alt ?? ''

test('lab 11: /hb lab band puts the squares in the band\'s place with the pointer region over them; a point lights a square, a click marks it; /hb status all names every square reached and missed; /hb lab stop gives the band back', async ($, on) => {
  await started($, on, withOptions({ pointer: 'off' }))
  expect(await hb($, 'lab band')).toMatch(/^Tests 11 to 13 are in the band above the prompt\./)
  const desk = await $.ui.mount(LAB_BAND)
  expect(await altOf(desk)).toMatch(/^Hungerbar lab, tests 11 to 13: /)
  // at the band's scale (2 at 100 columns): 16 px blocks in 18 px slots, 32 and 36 CSS px
  const pic = (await desk.find({ type: 'Svg' }))!.props as { width: number; height: number; source: string }
  expect([pic.width, pic.height]).toEqual([STRIP.w * 2, STRIP.h * 2])
  expect(pic.source).not.toMatch(/<image|href=/)
  const client = (await desk.find({ type: 'Client' }))!
  const cp = client.props as { module: string; width: string; height: string; props: { zones: { id: string; tip?: boolean }[] } }
  expect([client.key ?? (client.props as { key?: string }).key, cp.width, cp.height]).toEqual(['lab-band', '100%', '100%'])
  expect(cp.props.zones.length).toBe(44 + 2 + 4)
  expect(cp.props.zones.every((z) => z.tip === true)).toBe(true)
  // his pointer: whole text cells, 81 x 11 over the 608 x 196 px picture
  await desk.resize({ columns: 81, rows: 11, in: 'lab-band' })
  await desk.pointer({ type: 'move', ...cellIn('s:0', 81, 11), in: 'lab-band' })
  expect(await altOf(desk)).toMatch(/on slot 1 · reached 1\/44 · clicked 0$/)
  expect(await svgSource(desk)).toMatch(/fill="#FFFFFF" fill-opacity="0.5"/)
  // a click: down and up on one square
  await desk.pointer({ type: 'down', ...cellIn('g:8', 81, 11), button: 'left', in: 'lab-band' })
  await desk.pointer({ type: 'up', ...cellIn('g:8', 81, 11), button: 'left', in: 'lab-band' })
  expect(await altOf(desk)).toMatch(/on row 2 col 2 · reached 2\/44 · clicked 1$/)
  expect(await svgSource(desk)).toMatch(/fill="#55FF55"/)
  // the grid's first row, as the region posts it
  for (let i = 0; i < 7; i++) await desk.post({ hover: `g:${i}`, i: 'tst1', cols: 81, rows: 11 }, { in: 'lab-band' })
  const out = await hb($, 'status all')
  expect(out).toMatch(/^lab 11 to 13: running in the band now$/m)
  const l11 = /^lab 11 \(squares in the band\): .*$/m.exec(out)![0]
  expect(l11).toContain('reached 9 of 44: slot 1; row 1 col 1-7; row 2 col 2. ')
  expect(l11).toContain('Missed: slots 2-9; row 2 col 1, 3-7; row 3 col 1-7; row 4 col 1-7; row 5 col 1-7. ')
  expect(l11).toContain('Clicked 1: row 2 col 2. ')
  expect(l11).toContain('one pointer cell about 7.5 x 17.8 px, so every square can be pointed at; the band could take 3 rows')
  // the lab pane says it in one line
  const lab = await $.ui.mount(PANE('hb-lab'))
  expect(await lab.find({ type: 'Text', text: /^Found: 9 of 44 squares reached \(missed: slots 2-9; / })).toBeDefined()
  expect(await lab.find({ type: 'Text', text: 'Tests 11 to 13, in the band (running in the band now)' })).toBeDefined()
  await lab.press({ key: 'lab-band-stop' })
  await lab.unmount()
  // stopped: the band is the HUD again (Hover and click is OFF here: no region), and what was found stays
  expect(await altOf(desk)).not.toMatch(/^Hungerbar lab/)
  expect(await desk.find({ type: 'Client' })).toBeUndefined()
  expect(await hb($, 'status all')).toMatch(/^lab 11 to 13: not running$/m)
  expect(await hb($, 'status all')).toMatch(/^lab 11 \(squares in the band\): reached 9 of 44: /m)
  await desk.unmount()
})

test('lab 12: a click on "12 Open a pane" asks the app for a small pane; held back, it is closed at once, its reason and the width kept; placed, it draws its line and closes', async ($, on) => {
  const w = live()
  w.placeOk = false
  await started($, on, w)
  await hb($, 'lab band')
  const desk = await $.ui.mount(LAB_BAND)
  await desk.post({ hover: 'pane', press: 'pane', n: 1, i: 'tst1', cols: 81, rows: 11 }, { in: 'lab-band' })
  expect(w.opened?.map((p) => p.id)).toEqual(['hb-lab-12'])
  expect(w.closed).toEqual(['hb-lab-12'])
  expect(await hb($, 'status all')).toMatch(/^lab 12 \(a pane from a click in the band\): the app held the pane back at 107 columns \(the band 100\): no room$/m)
  expect(await svgSource(desk)).toContain('12: held back · 13: not run')
  // the same press carried in the next post asks for nothing more
  await desk.post({ hover: null, press: 'pane', n: 1, i: 'tst1', cols: 81, rows: 11 }, { in: 'lab-band' })
  expect(w.opened?.length).toBe(1)
  // the app places it: it opens and stays
  w.placeOk = true
  await desk.post({ hover: 'pane', press: 'pane', n: 2, i: 'tst1', cols: 81, rows: 11 }, { in: 'lab-band' })
  expect(w.opened?.map((p) => p.id)).toEqual(['hb-lab-12', 'hb-lab-12'])
  expect(w.closed).toEqual(['hb-lab-12'])
  expect(await hb($, 'status all')).toMatch(/^lab 12 \(a pane from a click in the band\): the pane opened, at 107 columns \(the band 100\)$/m)
  const pane = await $.ui.mount(PANE('hb-lab-12'))
  expect(await pane.find({ type: 'Text', text: 'Test 12: this pane was opened by a click in the band. It worked.' })).toBeDefined()
  await pane.press({ key: 'lab-12-close' })
  expect(w.closed).toEqual(['hb-lab-12', 'hb-lab-12'])
  await pane.unmount()
  const lab = await $.ui.mount(PANE('hb-lab'))
  expect(await lab.find({ type: 'Text', text: 'Found: the pane opened, at 107 columns (the band 100)' })).toBeDefined()
  await lab.unmount()
  await desk.unmount()
})

test('lab 13: a click on "13 Tall band" draws the band 14 rows tall for 20 s (a row as tall as the region found), then the squares come back; the rows the app gave are kept, and his answer', async ($, on) => {
  const { clock } = await started($, on)
  await hb($, 'lab band')
  const desk = await $.ui.mount(LAB_BAND)
  // the region says its size: 81 x 11 cells over 196 px, a row of 17.8 px
  await desk.post({ hover: null, i: 'tst1', cols: 81, rows: 11, born: true }, { in: 'lab-band' })
  await desk.post({ hover: 'tall', press: 'tall', n: 1, i: 'tst1', cols: 81, rows: 11 }, { in: 'lab-band' })
  const tall = (await desk.find({ type: 'Svg' }))!.props as { alt: string; width: number; height: number; source: string }
  expect(tall.alt).toMatch(/^Hungerbar lab, test 13: the band 14 rows tall for 20 seconds/)
  expect([tall.width, tall.height]).toEqual([750, Math.round(14 * 17.8)])
  expect(tall.source.match(/<rect y=/g)?.length).toBe(14)
  expect(tall.source).toMatch(/>14<\/text>/)
  expect(await desk.find({ type: 'Client' })).toBeUndefined()
  expect(await hb($, 'status all')).toMatch(/^lab 13 \(a 14-row band\): not run yet$/m)
  await clock.advance(20_000)
  // the squares are back, with their region
  expect(await altOf(desk)).toMatch(/^Hungerbar lab, tests 11 to 13: /)
  expect(await desk.find({ type: 'Client' })).toBeDefined()
  expect(await hb($, 'status all')).toMatch(/^lab 13 \(a 14-row band\): the app gave the band 3 rows \(3 before the "n more" row\), so by its types a 14-row band scrolls; you saw: not answered yet$/m)
  expect(await svgSource(desk)).toContain('13: click what you saw')
  // the person's answer, from the strip
  await desk.post({ hover: 'a:scroll', press: 'a:scroll', n: 2, i: 'tst1', cols: 81, rows: 11 }, { in: 'lab-band' })
  expect(await hb($, 'status all')).toMatch(/^lab 13 \(a 14-row band\): .*; you saw: it scrolled \(part showed, the rest by scrolling\)$/m)
  expect(await svgSource(desk)).toContain('13: you saw Scrolls')
  await desk.unmount()
})

test('lab 11 to 13 give the band back by themselves 15 minutes after the last point or click, and never draw while Hungerbar is off', async ($, on) => {
  const { clock } = await started($, on)
  await hb($, 'lab band')
  let desk = await $.ui.mount(LAB_BAND)
  expect(await altOf(desk)).toMatch(/^Hungerbar lab/)
  await desk.unmount()
  await clock.advance(15 * 60_000 + 1_000)
  desk = await $.ui.mount(LAB_BAND)
  expect(await altOf(desk)).not.toMatch(/^Hungerbar lab/)
  await desk.unmount()
  expect(await hb($, 'status all')).toMatch(/^lab 11 to 13: ended by itself \(15 minutes with no point or click\)$/m)
  // off: nothing of the mod is drawn, the tests included
  expect(await hb($, 'off')).toMatch(/^Hungerbar is off/)
  expect(await hb($, 'lab band')).toBe('Hungerbar is off. /hb on turns it back on first.')
  expect(await hb($, 'help')).toMatch(/\/hb lab band puts tests 11 to 13 in the band, \/hb lab stop gives the band back$/m)
})

// ---------- the Options after the HUD update ----------
test('Options: Level pop is gone (the game has no level pop) and a saved file that still holds it loads as before; Low food at says it only decides the boss bar', async ($, on) => {
  await started($, on, withOptions({ levelPop: false, swing: false, lowFood: 30 }))
  const o = statusOf(await hb($, 'status all'), 'options')
  expect('levelPop' in o).toBe(false)
  expect([o.swing, o.lowFood]).toEqual([false, 30])
  // an older file too, and the look is never handed it
  expect('levelPop' in optionsFrom({ v: 2, levelPop: true, toastSlide: false })).toBe(false)
  expect(optionsFrom({ v: 2, levelPop: true, toastSlide: false }).toastSlide).toBe(false)
  expect(MOVING_PARTS as readonly string[]).not.toContain('levelPop')
  expect(rowOf('levelPop')).toBeNull()
  expect(rowOf('lowFood')!.tip).toMatch(/^Only for the boss bar \(Video Settings > Boss bar: When low\): it shows when the week has this much left or less/)
  expect(rowOf('jitterFood')!.tip).not.toMatch(/Low food at/)
  // the Options pane: the motion rows (Accessibility Settings) have no Level pop; Low food at (Online...)
  // keeps his 30% and says what it does
  expect(await hb($, 'options')).toMatch(/opened/)
  const pane = await $.ui.mount(PANE('hb-options'))
  await pane.press({ key: 'opt-access' })
  expect(await pane.find({ key: 'opt-swing' })).toBeDefined()
  expect(await pane.find({ key: 'opt-levelPop' })).toBeUndefined()
  expect(await pane.find({ type: 'Button', text: /^Level pop/ })).toBeUndefined()
  await pane.press({ key: 'opt-done' })
  await pane.press({ key: 'opt-online' })
  expect((await pane.find({ key: 'opt-lowFood' }))?.text).toBe('Low food at: 30%')
  expect(await pane.find({ type: 'Text', text: /^Only for the boss bar/ })).toBeDefined()
  await pane.unmount()
})

// ---------- the footer line ----------
const H = 3600_000
/** The owner's band: no 5-hour limit, week 25% left resetting in 6 days, Fable 96%, context 87%. */
const noLimit = {
  five: { left: 100, resetMs: null, resetLabel: null, ultra: true },
  week: { left: 25, resetMs: NOW + 6 * 24 * H, resetLabel: 'SUN 18:00' },
  fable: { left: 96, resetLabel: 'SUN 18:00' },
  ctx: { pct: 87, tokens: '870k', window: '1.0M', auto: 92 },
  cache: { endedAt: NOW - 60_000, ttlS: 300, hit: 96 },
} as unknown as HudView

test('footer: while the band shows, only the reset times; the figures are the band\'s', async () => {
  const t = footerText(noLimit, NOW, true)
  expect(t).toBe('week resets in 6d0h')
  expect(t).not.toMatch(/25%|87%|cache/)
  // a session with a real reset, and a Fable week that resets on another day
  const v = { ...noLimit, five: { left: 62, resetMs: NOW + 2 * H + 12 * 60_000, resetLabel: '14:12' }, fable: { left: 96, resetLabel: 'MON 09:00' } } as unknown as HudView
  expect(footerText(v, NOW, true)).toBe('session resets in 2h12m · week resets in 6d0h · Fable resets MON 09:00')
  // no reset known anywhere: no line
  expect(footerText({ ...noLimit, week: { left: 25, resetMs: null, resetLabel: 'SUN 18:00' } } as unknown as HudView, NOW, true)).toBeUndefined()
})

test('footer: while the band is hidden, every figure spelled out', async () => {
  expect(footerText(noLimit, NOW, false)).toBe('session: no limit · week 25% left · context 87% used · cache 4 min')
  const v = { ...noLimit, five: { left: 62, resetMs: NOW + 2 * H, resetLabel: '14:00', stale: true }, cache: { endedAt: NOW - 400_000, ttlS: 300, hit: 96 } } as unknown as HudView
  expect(footerText(v, NOW, false)).toBe('session ~62% left, resets in 2h00m · week 25% left · context 87% used · cache cold')
})

test('footer: a first run waits for the first reading, with the /hb hint until /hb is used', async () => {
  const fresh = { five: { left: 0, unknown: true, resetMs: null, resetLabel: null }, week: null, ctx: null, cache: { endedAt: null, ttlS: 300, hit: null } } as unknown as HudView
  expect(footerText(fresh, NOW, true, false)).toBe('waiting for the first reading from the app · type /hb for the menu')
  expect(footerText(fresh, NOW, true, true)).toBe('waiting for the first reading from the app')
  expect(footerText(noLimit, NOW, true, false)).toBe('week resets in 6d0h · type /hb for the menu')
})

test('the sign: the project, not the worktree, on a board of the game\'s proportions in at most two lines', async () => {
  // a worktree's folder names its repository
  expect(signText('C:/work/Hungerbar/.claude/worktrees/quiet-river-1a2b3c')).toEqual(['Hungerbar'])
  expect(signText(String.raw`D:\webapp\ `.trim())).toEqual(['webapp'])
  // a long name wraps after a '-' or '_', and past two lines its second line ends with ..
  const lines = signText('C:/p/open-source-link-aggregator-platform')
  expect(lines.length).toBe(2)
  expect(lines[0]).toBe('open-')
  expect(lines[1]!.endsWith('..')).toBe(true)
  // a word longer than a line is cut, never drawn past the board
  for (const l of signText('D:/x/averyveryverylongfoldernamewithoutbreaks')) expect(l.length).toBeLessThan(14)
})

test('Steve\'s jobs: each tool is a kind of work; quick ones show for a moment; parallel ones are counted', async () => {
  expect(jobOf('Bash')).toBe('mine')
  expect(jobOf('PowerShell')).toBe('mine')
  expect(jobOf('Edit')).toBe('build')
  expect(jobOf('NotebookEdit')).toBe('build')
  expect(jobOf('Grep')).toBe('read')
  expect(jobOf('WebFetch')).toBe('web')
  expect(jobOf('Agent')).toBe('use')
  expect(jobOf('BashOutput')).toBe('use')
  const t0 = 1_000_000
  // a Read that ends at once still shows for HOLD_MS, then he stands; the one-shot draws the band again then
  let a = actAfter(null, 'toolStart', t0, 'read')
  expect(steveOf({ working: true, askedAt: null, act: a }, t0)).toMatchObject({ act: 'read' })
  a = actAfter(a, 'toolOk', t0 + 50)
  expect(a).toMatchObject({ kind: 'tool', job: 'read', until: t0 + HOLD_MS })
  expect(steveOf({ working: true, askedAt: null, act: a }, t0 + 100)).toMatchObject({ act: 'read', ended: true })
  expect(steveNextAt({ working: true, askedAt: null, act: a }, t0 + 100)).toBe(t0 + HOLD_MS)
  expect(steveOf({ working: true, askedAt: null, act: a }, t0 + HOLD_MS)).toEqual({ act: 'idle' })
  // two tools at once: the first to end does not end the job
  let b = actAfter(null, 'toolStart', t0, 'mine')
  b = actAfter(b, 'toolStart', t0 + 10, 'read')
  expect(b).toMatchObject({ job: 'read', n: 2 })
  b = actAfter(b, 'toolOk', t0 + 20)
  expect(b).toMatchObject({ job: 'read', n: 1 })
  // other tools and the time between tools: he stands ready
  expect(steveOf({ working: true, askedAt: null, act: actAfter(null, 'toolStart', t0, 'use') }, t0)).toEqual({ act: 'idle' })
  expect(steveOf({ working: true, askedAt: null, act: null }, t0)).toEqual({ act: 'idle' })
})

test('the dig zone in front of Steve: a command breaks the next cell if it lasts its break time; an edit fills the last dug one', async () => {
  const t0 = 2_000_000
  // a command as it ends: its cell (chosen as it began) breaks when it lasted that block's break time (rule as before
  // grass 0.9 s, dirt 0.75 s, planks 3 s; the stone with the model's pickaxe)
  const mine = (z: any, ms: number, tier: string | null = null) => {
    const act = { ...actAfter(null, 'toolStart', t0, 'mine')!, cell: nextTarget(z)! }
    const c = digDone(z, act as any, t0 + ms, 0, tier)
    return c ? withCell(z, c[0], c[1], 'air') : z
  }
  const col0 = (z: any) => [0, 1, 2, 3].map((r) => cellOf(z, 0, r))
  // grass breaks in 0.9 s: a shorter command leaves it whole
  expect(col0(mine(zone0(), 500))).toEqual(['air', 'grass', 'dirt', 'stone'])
  let z = mine(zone0(), 1_000)
  expect(col0(z)).toEqual(['air', 'air', 'dirt', 'stone'])
  // the dirt under it next (0.75 s), one block a command however long it runs
  z = mine(z, 60_000)
  expect(col0(z)).toEqual(['air', 'air', 'air', 'stone'])
  // then column 0's stone (diamond pickaxe 0.3 s), then column 1's top: the trench moves on, it is not the same spot
  z = mine(z, 400, 'diamond')
  expect(col0(z)).toEqual(['air', 'air', 'air', 'air'])
  expect(nextTarget(z)).toEqual([1, 1])
  // an edit fills the last dug cell first; with nothing dug, on top of column 0; a block on top is dug out first
  expect(holeSpot(z)).toEqual([0, 3])
  expect(holeSpot(zone0())).toEqual([0, 0])
  const top = withCell(zone0(), 0, 0, 'planks')
  expect(holeSpot(top)).toBe(null)
  expect(nextTarget(top)).toEqual([0, 0])
  expect(col0(mine(top, 2_000))).toEqual(['planks', 'grass', 'dirt', 'stone'])
  expect(col0(mine(top, 3_000))).toEqual(['air', 'grass', 'dirt', 'stone'])
})

test('the jointed Steve: six parts on their joints, the held tool in the fist, the game\'s timings', async () => {
  const parts = steveRig(new Defs('hb-') as any, 'hb-', {
    nearArm: { rest: -18 }, farArm: { rest: 0 }, held: { kind: 'tool', href: '#pick' },
  })
  // shoulders at 10 texels, hips at 20 below the head's top; the tool drawn in the arm's frame, under the arm
  expect((parts.match(/translate\(0 10\)/g) || []).length).toBe(2)
  expect((parts.match(/translate\(0 20\)/g) || []).length).toBe(2)
  expect(parts).toContain('rotate(-18)')
  expect(parts.indexOf('#pick')).toBeLessThan(parts.lastIndexOf('steveArmNear'))
  expect(MOVES.walk.period).toBe(0.55)
  expect(MOVES.chop.period).toBe(0.2)
})

test('Steve walks the whole band: to each job\'s place at the game\'s speed, home when the turn ends, then strolls', async () => {
  const places = { W: 370, plot: 80, sign: 40, home: 20, lookout: 300, xMin: 6, xMax: 360 }
  const t0 = 3_000_000
  // a command walks him to the plot; the game's walking speed is 4.317 blocks a second (34.5 GUI px)
  // a fresh session: he has been strolling since the start of time; a command walks him from there to the plot
  const m = moveAfter({}, 'toolStart', t0, 'mine', places)
  expect(m.walk).toEqual({ x0: steveX(null, null, places, t0), x1: 80, t0, W: 370 })
  const r = moveAfter(m, 'toolStart', arrival(m.walk!) + 10, 'read', places)
  expect(r.walk).toMatchObject({ x0: 80, x1: 40 })
  expect(Math.round(arrival(r.walk!) - r.walk!.t0)).toBe(Math.round(40 / SPEED))
  // web work: the lookout past the hotbar; halfway there he is halfway
  const w = moveAfter({ walk: r.walk }, 'toolStart', t0 + 10_000, 'web', places)
  expect(w.walk).toMatchObject({ x0: 40, x1: 300 })
  expect(Math.round(steveX(w.walk, null, places, t0 + 10_000 + (130 / SPEED)))).toBe(170)
  // the turn ends: he walks home, rests 3 s, then strolls; the stroll starts and ends at home, so nothing jumps
  const e = moveAfter({ walk: w.walk }, 'turnEnd', t0 + 20_000, undefined, places)
  // he stays where he is (300, the lookout), facing you 30 s, then strolls from there; the loop comes back to that spot
  expect(Math.round(e.walk!.x1)).toBe(300)
  expect(e.strollFrom).toBe(t0 + 20_000 + WAIT_MS)
  const sr = strollFor(e.walk, places)
  expect(Math.round(strollAt(sr, 0))).toBe(300)
  expect(Math.round(strollAt(sr, sr.D - 1))).toBe(300)
  expect(Math.round(steveX(e.walk, e.strollFrom, places, e.strollFrom! + 1))).toBe(300)
  for (const L of sr.legs) { expect(L.x1).toBeGreaterThanOrEqual(6); expect(L.x1).toBeLessThanOrEqual(360) }
  // a prompt stops him where he is
  const p = moveAfter({ walk: w.walk }, 'prompt', t0 + 10_000 + (130 / SPEED), undefined, places)
  expect(Math.round(p.walk!.x0)).toBe(170)
  expect(Math.round(p.walk!.x1)).toBe(170)
  // the band draws again when the stroll begins
  expect(steveNextAt({ working: false, askedAt: null, act: null, strollFrom: e.strollFrom }, t0 + 20_000)).toBe(e.strollFrom)
  // a command that has to walk first breaks its block only after he has arrived and swung for the break time
  const far = { x0: 300, x1: 80, t0, W: 370 }
  const act = { kind: 'tool' as const, t0, job: 'mine' as const, cell: [0, 1] as [number, number] }
  const there = arrival(far)
  expect(digDone(zone0(), act, there - 1, there)).toBe(null)
  expect(digDone(zone0(), act, there + 900, there)).toEqual([0, 1])
})

test('Steve\'s quiet time and his moments: he faces you when Claude is done, a helper\'s bee, a commit, bedtime', async () => {
  const t0 = 4_000_000
  // Claude finished: he faces you, waiting, for WAIT_MS; then the band draws again for his stroll
  const a = actAfter(null, 'turnEnd', t0)
  expect(a).toEqual({ kind: 'look', t0, until: t0 + WAIT_MS })
  expect(steveOf({ working: false, askedAt: null, act: a }, t0 + 10)).toMatchObject({ act: 'look' })
  expect(steveOf({ working: false, askedAt: null, act: a }, t0 + WAIT_MS)).toEqual({ act: 'idle' })
  expect(steveNextAt({ working: false, askedAt: null, act: a }, t0 + 10)).toBe(t0 + WAIT_MS)
  // after that, the next redraw is his bedtime (the look decides whether it is night)
  expect(steveNextAt({ working: false, askedAt: null, act: null, lastTurnEnd: t0 }, t0 + WAIT_MS + 1)).toBe(t0 + SLEEP_AFTER_MS)
  expect(steveNextAt({ working: true, askedAt: null, act: null, lastTurnEnd: t0 }, t0 + WAIT_MS + 1)).toBe(null)
  // a helper starting (one bee more) and a commit landing (the newest quarter gained one) are moments the look draws
  const base: any = { five: { left: 50, resetMs: null, resetLabel: null }, week: null, level: 1, cache: { endedAt: null, ttlS: 300 }, working: true, model: { name: 'Opus' }, mark: { name: 'Rich Lime', color: '#2fe635' }, agents: 0, git: { hist: [[1, 1, 0, 0]] } }
  const ev = eventsBetween(base, { ...base, agents: 1, git: { hist: [[3, 2, 1, 1]] } }, [], { now: t0, prevNow: t0 - 5_000, finished: [] } as any, EVENTS0)
  expect(ev.fx.map((f) => f.kind).sort()).toEqual(['bee', 'commit'])
  const m = eventOpts(ev, t0 + 1_000).moments
  expect(m.beeAgoMs).toBe(1_000)
  expect(m.commitAgoMs).toBe(1_000)
  expect(eventOpts(ev, t0 + 4_000).moments.beeAgoMs).toBe(undefined)
  expect(eventOpts(ev, t0 + 4_000).moments.commitAgoMs).toBe(4_000)
})

test('the house: the designer\'s code, built bottom row first, kept per project (a worktree is its repository)', async () => {
  const rows = parseHouse('v1:..lll../.lpppl./.pgpgp./.ppDpp./.lpdpl.')
  expect(rows).toEqual(['..lll..', '.lpppl.', '.pgpgp.', '.ppDpp.', '.lpdpl.'])
  expect(parseHouse('v1:abc')).toBe(null)
  expect(parseHouse('..lll../.lpppl./.pgpgp./.ppDpp./.lpdpl.')).toBe(null)
  const order = houseOrder(rows!)
  // the bottom row first, left to right; the door's top is not a step of its own
  expect(order.slice(0, 3)).toEqual([[4, 1, 'l'], [4, 2, 'p'], [4, 3, 'd']])
  expect(order.some(([, , k]) => k === 'D')).toBe(false)
  expect(projectKey('C:/work/Hungerbar/.claude/worktrees/quiet-river-1a2b3c')).toBe(projectKey('C:/work/Hungerbar'))
})

test('a picture whose sky moves is drawn again by the refresh once it is 10 minutes old (a long tool run, the PC asleep: nothing else draws it), not before; the look draws only the sky\'s next 20 minutes', async ($, on) => {
  const { clock } = await started($, on)
  expect(await picture($)).toBeDefined()
  const redraws = async () => Number(/^sky: drawn again (\d+) times/m.exec(await hb($, 'status all'))![1])
  const r0 = await redraws()
  await clock.advance(5 * 60_000)
  expect(await redraws()).toBe(r0)
  await clock.advance(5 * 60_000 + 30_000)
  expect(await redraws()).toBeGreaterThan(r0)
})

// ---------- the layer failed to start in the app, once, and stayed out ----------
test('a layer that failed is tried again by itself, later each time, under a new key each time; a start clears the count', () => {
  resetPointerFault()
  const first = layerKey()
  expect(retryPointer()).toBe(false) // nothing failed: nothing to do
  const waits: number[] = [], keys = [first]
  for (let i = 0; i < 7; i++) {
    waits.push(notePointerFault('its module frame did not answer; waited 10000ms'))
    expect(pointerFault()).toMatch(/did not answer/)
    expect(pointerTries()).toBe(i + 1)
    expect(retryPointer()).toBe(true)
    expect(pointerFault()).toBeNull()
    keys.push(layerKey())
  }
  expect(waits).toEqual([5_000, 15_000, 45_000, 120_000, 300_000, 300_000, 300_000])
  expect(new Set(keys).size).toBe(8)
  for (const k of keys) expect(k).toMatch(/^hb-pointer(-\d+)?$/) // what register.tsx's hooks listen for
  notePointerBorn()
  expect(pointerTries()).toBe(0)
  expect(notePointerFault('again')).toBe(5_000)
  // /hb pointer on: at once, and new again
  const before = layerKey()
  resetPointerFault()
  expect([pointerFault(), pointerTries()]).toEqual([null, 0])
  expect(layerKey()).not.toBe(before)
})

test('the store keeps whether the layer started, and the first tooltip and click it brought, each once a start', async ($, on) => {
  await started($, on, withOptions({ pointer: 'on', hint: false }))
  await picture($)
  const desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  for (let i = 0; i < 2; i++) {
    await desk.post({ hover: null, i: 'tst1', cols: 100, rows: 5, born: true }, { in: 'hb-pointer' })
    await desk.post(ptr('cell:0'), { in: 'hb-pointer' })
    await desk.post(ptr('cell:0', { id: 'cell:0', n: i + 1 }), { in: 'hb-pointer' })
    await desk.post(ptr(null), { in: 'hb-pointer' })
  }
  const all = (await hb($, 'status all')).replace(/\d\d:\d\d /g, '')
  // (the region says it started before the app has measured it: its size may be missing; the clicks have a
  // line of their own, in plain words)
  expect(/^hover and click, what happened: (.*)$/m.exec(all)![1]!).toMatch(/^started( \(\d+ x \d+ cells\))?; first tooltip \(hotbar slot 1\)(; in this session it was made \d+ times)?$/)
  expect(/^clicks on the band: (.*)$/m.exec(all)![1]!).toMatch(/^a click on hotbar slot 1 reached the mod(; the click on hotbar slot 1 opened nothing: .*)?$/)
})
