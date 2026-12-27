// claude plugin test desktop: the Theme part (hooks/sites/extras.tsx and the files beside it) over the engine's own $:
// the whole theme set once per change, /hb off and on, the backdrop on desktop, the tool row untouched by default, the
// spinner's heart, the footer line, the probe's answers in the store, and the image path's pixels.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import * as K from '../hooks/look/kit.js'
import { crc32, pngDataUri } from '../hooks/sites/png.ts'
import { PROBE_KEY } from '../hooks/sites/probe.ts'
import { themeArgs } from '../hooks/sites/theme-args.ts'
import { optionsFrom } from '../hooks/options.ts'


const NOW = Date.UTC(2026, 10, 16, 12, 0, 0)
const HOME = 'C:/u'

type Limit = { kind: string; percentUsed: number; resetsAt?: string }
type World = {
  rateLimits: Limit[]
  store?: Record<string, unknown>
  status: (string | undefined)[]
  /** an options write the test rewrites on its way (a change the Options page would make) */
  rewrite?: Record<string, unknown> | null
  /** how many $.process.run calls the mod made */
  runs?: number
}

const world = (five = 38): World => ({
  rateLimits: [
    { kind: 'five_hour', percentUsed: five, resetsAt: new Date(NOW + 2 * 3600_000).toISOString() },
    { kind: 'seven_day', percentUsed: 7, resetsAt: new Date(NOW + 3 * 86400_000).toISOString() },
  ],
  status: [],
})

/** The theme's calls, as app-theme.ts logs each one before it makes it (the test kit's engine has no $.theme to
 *  hook, and the plugin's modules are not the test's). */
let logged: string[] = []
const sets = () => logged.filter((l) => l.startsWith('hungerbar: theme set: '))
const clears = () => logged.filter((l) => l === 'hungerbar: theme clear').length

/** Answers every engine call the mod makes; records the footer line. */
function engine(on: On, w: World) {
  logged = []
  const clock = mock.clock(on, { now: NOW })
  const store: Record<string, unknown> = { ...(w.store ?? {}) }
  w.store = store
  on('store.get', (_, e) => ({ value: store[e.key] as never }))
  on('store.set', (_, e) => {
    store[e.key] = e.value
    return { value: undefined }
  })
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: w.rateLimits, cost: { usd: 3.2 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 12 }))
  on('session.id', () => ({ value: '069a79f4-44e9-4726-a5be-fca90e38aaf5' }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.325' } }))
  on('settings.read', () => ({ value: { effortLevel: 'high' } }))
  on('agent.list', () => ({ value: [] as never }))
  on('command.list', () => ({ value: [] as never }))
  on('fs.read', () => {
    throw new Error('ENOENT')
  })
  on('fs.exists', () => ({ value: false }))
  on('fs.stat', () => {
    throw new Error('ENOENT')
  })
  on('process.run', () => (w.runs = (w.runs ?? 0) + 1, { value: { exitCode: 128, stdout: '', stderr: 'not a repo', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.register', () => ({ value: { command: 'hb' } }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('ui.status', (_, e) => {
    w.status.push(e.text)
    return { value: undefined }
  })
  on('ui.log', (_, e) => {
    logged.push(e.text)
    return { value: undefined }
  })
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.panes', () => ({ value: [] as never }))
  on('ui.close', () => ({ value: undefined }))
  on('state.set', { plugin: 'hungerbar', key: 'options' }, (_, e, next) => {
    const v = e.value as { shape: string; value: Record<string, unknown> }
    return w.rewrite ? next({ ...e, value: { ...v, value: { ...v.value, ...w.rewrite } } as never }) : next(e)
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  // the engine's own drawing of every site: its props, so a rewrite shows
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const p = e.props as { word?: string; suffix?: string }
    return <Text>{e.component === 'Spinner' ? `${p.word}${p.suffix}` : 'engine'}</Text>
  })
  return clock
}

async function hb($: Engine, args: string): Promise<string> {
  const r = await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as unknown as Parameters<Engine['command']['run']>[0])
  return r.text ?? ''
}

async function started($: Engine, on: On, w: World = world()) {
  const clock = engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  return { clock, w }
}

const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const
const backdrop = (scene: string, plugin = 'hungerbar') => ({ plugin: 'hungerbar', component: 'Backdrop', requestId: 'b1', props: { scene, plugin, glass: { blur: 16, opacity: 0.6 } } }) as const
const ROW = { plugin: 'hungerbar', component: 'ToolUse', requestId: 'tu1', props: { tool_use_id: 'tu1', tool: 'Read', input: { file_path: 'a.ts' }, isRunning: false, isErrored: false, isInterrupted: false, isExpanded: false } } as const
const SPIN = { plugin: 'hungerbar', component: 'Spinner', requestId: 'sp', props: { word: 'Working', message: null, suffix: '\u2026', mode: 'thinking' } } as const

/** The default now: the game's chat, black glass at 50% with no blur; the app's own mode stands. */
const GAME_CHAT = (scene: string) => `hungerbar: theme set: colours grey, behind chat ${scene}, veil 50% tint #000000 blur 0`
/** the Chat look Black boxes: no glass, the world clear, a black box at 50% behind each message. */
const BOXES_LINE = (scene: string) => `hungerbar: theme set: colours grey, behind chat ${scene}, veil 0% blur 0, message boxes rgba(0,0,0,0.5)`
/** Waits (up to 2 s) for the detached work after a hook (the theme's sync, the options' first save) to have done `ok`. */
async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => (globalThis as unknown as { setTimeout: (f: (v: unknown) => void, ms: number) => void }).setTimeout(r, 20))
}
/** The theme's last set once the detached sync has run (a press's write reaches it through the state.set hook). */
async function lastSet(want: string): Promise<string | undefined> {
  await until(() => sets().at(-1) === want)
  return sets().at(-1)
}

test('an update that raises no desktop start: the band drawing on the desktop sets the theme too, the world behind the chat with it', async ($, on) => {
  const clock = engine(on, world())
  await $.session.start({ cwd: 'C:/work', surface: null, isInteractive: false } as never)
  expect(sets().length).toBe(0)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' } as never)
  await clock.advance(10)
  await until(() => sets().length > 0)
  await ui.unmount()
  expect(sets()).toEqual([GAME_CHAT('hb-world')])
})

test('the theme is set once at the start, whole: the colours and Steve\'s world under the game\'s chat', async ($, on) => {
  const { w } = await started($, on)
  expect(sets().length).toBe(1)
  expect(sets()[0]).toBe(GAME_CHAT('hb-world'))
  // an options write that changes nothing of the theme sends nothing; a change sends the whole theme once
  await hb($, 'hide')
  await hb($, 'show')
  expect(sets().length).toBe(1)
  w.rewrite = { colours: 'app', backdrop: 'dirt', veil: 30 }
  await hb($, 'hide')
  expect(sets().length).toBe(2)
  expect(sets()[1]).toBe('hungerbar: theme set: colours app, behind chat hb-dirt, veil 30% tint #000000 blur 0')
  // both parts left out: the app's own page colour replaces ours, once
  w.rewrite = { colours: 'app', backdrop: 'off' }
  await hb($, 'show')
  await hb($, 'hide')
  expect(sets().length).toBe(3)
  expect(sets()[2]).toBe("hungerbar: theme set: colours app, behind chat the app's surface-0")
  expect(clears()).toBe(0)
})

test('/hb off takes the look away with one clear, /hb on puts the whole theme back', async ($, on) => {
  const { w } = await started($, on)
  expect(sets().length).toBe(1)
  await hb($, 'off')
  expect(clears()).toBe(1)
  await hb($, 'off')
  expect(clears()).toBe(1)
  await hb($, 'on')
  expect(sets().length).toBe(2)
  expect(sets()[1]).toEqual(sets()[0])
})

test('stored App\'s own colours and Behind chat OFF: nothing is sent at all', async ($, on) => {
  const w = world()
  w.store = { 'options-v1': { colours: 'app', backdrop: 'off' } }
  await started($, on, w)
  expect(sets().length).toBe(0)
  await hb($, 'off')
  expect(clears()).toBe(0)
})

test('a terminal-only session: the turns pass through and the mod does no work (no footer line, no git, no store write)', async ($, on) => {
  const w = world()
  w.runs = 0
  engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'terminal', isInteractive: true })
  const before = JSON.stringify(w.store)
  expect((await $.turn.start({ text: 'go', turnId: 't1' })).turnId).toBe('t1')
  expect((await $.turn.complete({ turnId: 't1', answer: 'done', durationMs: 5, isAborted: false, reason: 'answer' })).text).toBe('done')
  await new Promise((r) => (globalThis as unknown as { setTimeout: (f: (v: unknown) => void, ms: number) => void }).setTimeout(r, 100)) // the detached work after next(e) has had its chance
  expect(w.status.length).toBe(0)
  expect(w.runs).toBe(0)
  expect(JSON.stringify(w.store)).toBe(before)
})

const words = async (ui: { findAll: (q: { type: string }) => Promise<{ text: string }[]> }) => (await ui.findAll({ type: 'Text' })).map((x) => x.text).join(String.fromCharCode(10))

test('/hb probe: the strip in the band, four answers saved; the band keeps the game\'s dark ground and Tool icons can be turned on', async ($, on) => {
  const { w } = await started($, on)
  expect(await hb($, 'probe')).toMatch(/^The probe is in the band/)
  let band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  for (let i = 0; i < 4; i++) {
    expect(await words(band)).toMatch(new RegExp(`Check ${i + 1} of 4`))
    await band.press({ key: 'hb-probe-yes' })
    await band.unmount()
    band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  }
  expect(await words(band)).toMatch(/Probe done/)
  expect((w.store!['probe-v1'] as { answers: Record<string, boolean> }).answers).toEqual({ dataUri: true, colorScheme: true, hover: true, toolRow: true })
  await band.press({ key: 'hb-probe-close' })
  await band.unmount()
  // the band is the HUD again; even with colorScheme answered yes it keeps the game's dark ground (the light
  // ground washed out the git readout and the context figure), so no light-mode ground rule is in the picture
  band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const svg = (await band.find({ type: 'Svg' }))?.props as { source: string; alt: string }
  expect(svg.alt).toMatch(/session 62% left/)
  // ("no box in light mode" may hide the HUD-only band's box in light mode; that is no ground)
  expect(svg.source.replace('@media (prefers-color-scheme:light){.hb-cw{display:none}}', '')).not.toMatch(/prefers-color-scheme: ?light/)
  await band.unmount()
  // Options > Chat Settings > Tool icons: no longer dimmed, it steps to ON
  await hb($, 'options')
  const pane = await $.ui.mount({ plugin: 'hungerbar', component: 'Pane', requestId: 'hb-options', surface: 'desktop', props: { title: 'hb-options', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } } as const)
  await pane.press({ key: 'opt-chat' })
  expect((await pane.find({ key: 'opt-toolIcons' }))?.text).toBe('Tool icons: OFF')
  await pane.press({ key: 'opt-toolIcons' })
  expect((await pane.find({ key: 'opt-toolIcons' }))?.text).toBe('Tool icons: ON')
  await pane.unmount()
})

const OPTIONS_PANE = { plugin: 'hungerbar', component: 'Pane', requestId: 'hb-options', surface: 'desktop', props: { title: 'hb-options', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} } } as const

test('Chat look: the game\'s chat by default; a pick sets Colours and Veil and sends its glass, Veil moves after it, Behind chat OFF sends no glass; the help text says it is for dark mode', async ($, on) => {
  await started($, on)
  expect(sets()[0]).toBe(GAME_CHAT('hb-world'))
  await hb($, 'options')
  const pane = await $.ui.mount(OPTIONS_PANE)
  // (Chat look, Colours, Behind chat and Veil sit together on Video Settings, Quality & Performance)
  await pane.press({ key: 'opt-video' })
  const shown = async () => Promise.all(['chatLook', 'colours', 'veil'].map(async (k) => (await pane.find({ key: `opt-${k}` }))?.text))
  expect(await shown()).toEqual(['Chat look: The game\'s chat', 'Colours: Grey', 'Veil: 50%'])
  // the help text says how it works with Veil
  expect(await words(pane)).toMatch(/A pick also sets Colours and Veil; move Veil after it to make the glass more or less see-through/)
  // and that the game's chat is for dark mode (the app's mode is never held: the mod is not told it); in light
  // mode the help text points to Game grey
  expect(await words(pane)).toMatch(/The game's chat, for dark mode: black at 50%, the world sharp behind it \(in light mode pick Game grey\)/)
  await pane.press({ key: 'opt-chatLook' })
  expect(await shown()).toEqual(['Chat look: Frosted brown', 'Colours: Minecraft', 'Veil: 60%'])
  expect(await lastSet('hungerbar: theme set: colours game, behind chat hb-world, veil 60% blur 16')).toBe('hungerbar: theme set: colours game, behind chat hb-world, veil 60% blur 16')
  await pane.press({ key: 'opt-chatLook' })
  expect(await shown()).toEqual(['Chat look: Solid brown', 'Colours: Minecraft', 'Veil: 100%'])
  expect(await lastSet('hungerbar: theme set: colours game, behind chat hb-world, veil 100% blur 16')).toBe('hungerbar: theme set: colours game, behind chat hb-world, veil 100% blur 16')
  // Veil after a pick: the glass's opacity alone, the Chat look stays
  await pane.press({ key: 'opt-veil' })
  expect(await shown()).toEqual(['Chat look: Solid brown', 'Colours: Minecraft', 'Veil: 0%'])
  expect(await lastSet('hungerbar: theme set: colours game, behind chat hb-world, veil 0% blur 16')).toBe('hungerbar: theme set: colours game, behind chat hb-world, veil 0% blur 16')
  // Game grey, for light mode: Colours Grey, solid, no tint (each mode keeps its own panel colour)
  await pane.press({ key: 'opt-chatLook' })
  expect(await shown()).toEqual(['Chat look: Game grey', 'Colours: Grey', 'Veil: 100%'])
  expect(await lastSet('hungerbar: theme set: colours grey, behind chat hb-world, veil 100% blur 16')).toBe('hungerbar: theme set: colours grey, behind chat hb-world, veil 100% blur 16')
  // (a choice in the settings): Black boxes, no glass and a black box
  // at 50% behind each message and tool row
  await pane.press({ key: 'opt-chatLook' })
  expect(await shown()).toEqual(['Chat look: Black boxes', 'Colours: Grey', 'Veil: 0%'])
  await until(() => sets().includes(BOXES_LINE('hb-world')))
  expect(sets()).toContain(BOXES_LINE('hb-world'))
  // round to the game's chat again: its Colours and Veil come back with it
  await pane.press({ key: 'opt-chatLook' })
  expect(await shown()).toEqual(['Chat look: The game\'s chat', 'Colours: Grey', 'Veil: 50%'])
  expect(await lastSet(GAME_CHAT('hb-world'))).toBe(GAME_CHAT('hb-world'))
  // Behind chat OFF: with no backdrop there is no glass; then Dirt, with it again
  await pane.press({ key: 'opt-backdrop' })
  expect(await lastSet('hungerbar: theme set: colours grey, behind chat none')).toBe('hungerbar: theme set: colours grey, behind chat none')
  await pane.press({ key: 'opt-backdrop' })
  expect(await lastSet(GAME_CHAT('hb-dirt'))).toBe(GAME_CHAT('hb-dirt'))
  await pane.unmount()
})

test('Black boxes: the theme carries a black box at 50% for each message and tool row (style), the glass off; an app that refuses style gets the look without it; /hb lab test 14 tries it and keeps his answer', async ($, on) => {
  // what the theme sends: the style's three rules, no glass (Veil 0%, no blur, no tint), Colours Grey; with nothing else
  // asked for (App's own colours, Behind chat OFF) the boxes still go
  const o = optionsFrom({ v: 5, chatLook: 'boxes', colours: 'grey', veil: 0, backdrop: 'world' })
  const args = themeArgs(o, null)!
  expect(args.style).toEqual({ UserMessage: { backgroundColor: 'rgba(0,0,0,0.5)' }, AssistantMessage: { backgroundColor: 'rgba(0,0,0,0.5)' }, ToolUse: { backgroundColor: 'rgba(0,0,0,0.5)' } })
  expect(args.backdrop).toEqual({ scene: 'hb-world', glass: { opacity: 0, blur: 0 } })
  expect(themeArgs(optionsFrom({ v: 5, chatLook: 'boxes', colours: 'app', backdrop: 'off' }), null)).toEqual({ style: args.style })
  expect(themeArgs(optionsFrom({ v: 5, chatLook: 'chat' }), null)!.style).toBeUndefined()
  // the app: a build that does not take style refuses the whole set, so the look goes again without it (the test kit's
  // engine has no $.theme: its every set fails, as such a build's would)
  const { w } = await started($, on)
  expect(await hb($, 'lab')).toBe('Hungerbar lab opened.')
  const lab = await $.ui.mount({ plugin: 'hungerbar', component: 'Pane', requestId: 'hb-lab', surface: 'desktop', props: { title: 'hb-lab', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} } } as const)
  expect(await lab.find({ type: 'Text', text: /^14\.  A black box per message/ })).toBeDefined()
  expect((await lab.find({ type: 'Text', text: /^Test 14 so far: / }))?.text).toBe('Test 14 so far: 14 not answered')
  await lab.press({ key: 'lab-14-try' })
  await until(() => sets().includes(BOXES_LINE('hb-world')))
  expect((w.store!['options-v1'] as Record<string, unknown>).chatLook).toBe('boxes')
  // sent with the boxes, refused, then sent again without them; the lab and /hb status all say so
  await until(() => sets().at(-1) === 'hungerbar: theme set: colours grey, behind chat hb-world, veil 0% blur 0')
  expect(sets().slice(-2)).toEqual([BOXES_LINE('hb-world'), 'hungerbar: theme set: colours grey, behind chat hb-world, veil 0% blur 0'])
  expect(await words(lab)).toMatch(/Your app refused the black boxes: \S/)
  expect(await words(lab)).toMatch(/Test 14 so far: 14 not answered; your app refused them \(\S/)
  expect(await hb($, 'status all')).toMatch(/^theme: theme set: colours grey, behind chat hb-world, veil 0% blur 0: not drawn: .* \(the message boxes were refused: \S/m)
  // the answer is kept, apart from the summary line of the other tests
  await lab.press({ key: 'lab-14-no' })
  expect((await lab.find({ type: 'Text', text: /^Kept: / }))?.text).toBe('Kept: 14 does not.')
  expect((await lab.find({ type: 'Text', text: /^Test 14 so far: / }))?.text).toMatch(/^Test 14 so far: 14 does not/)
  expect((w.store!['lab-v1'] as { answers: Record<string, boolean> }).answers['14']).toBe(false)
  expect((await lab.find({ type: 'Text', text: /^So far: / }))?.text).toBe('So far: 1 not answered · 3 not answered · 4 not answered · 9 not answered · 10 not answered · 10b not answered · typing after a click not answered')
  // Back: the look before the test (the game's chat)
  await lab.press({ key: 'lab-14-back' })
  await until(() => (w.store!['options-v1'] as Record<string, unknown>).chatLook === 'chat')
  expect((w.store!['options-v1'] as Record<string, unknown>).chatLook).toBe('chat')
  await lab.unmount()
})

test('his stored options (Veil 100%, Colours Minecraft: the defaults until 20 Dec, stored whole) get the game\'s chat, kept as v: 5', async ($, on) => {
  const w = world()
  w.store = { 'options-v1': { v: 3, veil: 100, colours: 'game', backdrop: 'world', footer: true } }
  await started($, on, w)
  const kept = () => w.store!['options-v1'] as Record<string, unknown>
  await until(() => sets().length > 0 && kept().v === 5)
  expect(sets()[0]).toBe(GAME_CHAT('hb-world'))
  expect([kept().v, kept().chatLook, kept().colours, kept().veil, kept().backdrop]).toEqual([5, 'chat', 'grey', 50, 'world'])
  // the whole theme sent: the glass alone, never the app's mode (the app's light or dark is his own)
  const args = themeArgs(optionsFrom(kept()), null)!
  expect(Object.keys(args)).toEqual(['backdrop'])
  expect(args.backdrop).toEqual({ scene: 'hb-world', glass: { tint: '#000000', opacity: 0.5, blur: 0 } })
})

for (const [why, stored, look, line] of [
  ['a Veil someone moved (60%) keeps their look, as Frosted brown', { v: 3, veil: 60, colours: 'game' }, ['frost', 'game', 60], 'hungerbar: theme set: colours game, behind chat hb-world, veil 60% blur 16'],
  ['Colours someone moved (App\'s own) keeps their look, as Solid brown at 100%', { v: 3, veil: 100, colours: 'app' }, ['solid', 'app', 100], 'hungerbar: theme set: colours app, behind chat hb-world, veil 100% blur 16'],
] as const) {
  test(`stored before the Chat look: ${why}`, async ($, on) => {
    const w = world()
    w.store = { 'options-v1': stored }
    await started($, on, w)
    const kept = () => w.store!['options-v1'] as Record<string, unknown>
    await until(() => sets().length > 0 && kept().v === 5)
    expect(sets()[0]).toBe(line)
    expect([kept().v, kept().chatLook, kept().colours, kept().veil]).toEqual([5, ...look])
  })
}

test('a terminal session sends no theme', async ($, on) => {
  const w = world()
  engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'terminal', isInteractive: true })
  expect(sets().length).toBe(0)
})

test('the backdrop draws on desktop, still dirt or the moving world, and passes for another plugin\'s scene', async ($, on) => {
  await started($, on)
  const dirt = await $.ui.mount({ ...backdrop('hb-dirt'), surface: 'desktop' })
  const d = (await dirt.find({ type: 'Svg' }))?.props as { source: string; alt: string; isInteractive?: boolean }
  expect(d.source.length).toBeLessThan(100_000)
  expect(d.source).toMatch(/viewBox="0 0 960 540" preserveAspectRatio="xMinYMin slice"/)
  expect(d.isInteractive).toBeUndefined()
  expect(d.alt).toMatch(/menu background/)
  await dirt.unmount()
  // the world: Steve's world drawn for the window, its sky moving in steps; an image, as the band's is (a frame
  // goes blank at each change of picture, and the window world changes at each of Steve's acts)
  const world_ = await $.ui.mount({ ...backdrop('hb-world'), surface: 'desktop' })
  const v = (await world_.find({ type: 'Svg' }))?.props as { source: string; isInteractive?: boolean }
  expect(v.source.length).toBeLessThan(100_000)
  // (its sky's keyframes cover the next 20 minutes only; where its colours hold through them none are
  // written, but the steps it moves in are)
  expect(v.source).toMatch(/\.hbbd-sk\{animation-timing-function:steps\(60\)!important\}/)
  expect(v.isInteractive).toBeUndefined()
  await world_.unmount()
  const other = await $.ui.mount({ ...backdrop('lagoon', 'someone-else'), surface: 'desktop' })
  expect(await other.find({ type: 'Svg' })).toBeUndefined()
  expect((await other.find({ type: 'Text' }))?.text).toBe('engine')
  await other.unmount()
  await hb($, 'off')
  const off = await $.ui.mount({ ...backdrop('hb-dirt'), surface: 'desktop' })
  expect(await off.find({ type: 'Svg' })).toBeUndefined()
  await off.unmount()
})

test('a tool row passes through untouched by default (Tool icons OFF)', async ($, on) => {
  await started($, on)
  const row = await $.ui.mount({ ...ROW, surface: 'desktop' })
  expect(await row.find({ type: 'Svg' })).toBeUndefined()
  expect((await row.find({ type: 'Text' }))?.text).toBe('engine')
  await row.unmount()
  const term = await $.ui.mount({ ...ROW, surface: 'terminal' })
  expect((await term.find({ type: 'Text' }))?.text).toBe('engine')
  await term.unmount()
})

test('the item shows before a tool row once Tool icons is ON and the probe said yes; expanded or errored rows stay', async ($, on) => {
  const w = world()
  w.store = { 'options-v1': { toolIcons: true }, [PROBE_KEY]: { v: 1, at: NOW, answers: { dataUri: false, colorScheme: null, hover: null, toolRow: true } } }
  await started($, on, w)
  const row = await $.ui.mount({ ...ROW, surface: 'desktop' })
  const svg = (await row.find({ type: 'Svg' }))?.props as { alt: string; width: number }
  expect(svg.alt).toBe('Read: book')
  expect(svg.width).toBe(16)
  expect((await row.find({ type: 'Text' }))?.text).toBe('engine')
  await row.unmount()
  for (const p of [{ isExpanded: true }, { isErrored: true }, { tool: 'mcp__x__y' }]) {
    const r = await $.ui.mount({ ...ROW, props: { ...ROW.props, ...p }, surface: 'desktop' })
    expect(await r.find({ type: 'Svg' })).toBeUndefined()
    await r.unmount()
  }
})

test('the spinner: a heart while the hearts are low, none when the option is OFF', async ($, on) => {
  await started($, on, world(85))
  const s = await $.ui.mount({ ...SPIN, surface: 'desktop' })
  expect((await s.find({ type: 'Text' }))?.text).toBe('Working\u2026 \u2665 15%')
  await s.unmount()
  const t = await $.ui.mount({ ...SPIN, surface: 'terminal' })
  expect((await t.find({ type: 'Text' }))?.text).toBe('Working\u2026')
  await t.unmount()
})

test('the spinner keeps its words when the hearts are fine', async ($, on) => {
  await started($, on)
  const s = await $.ui.mount({ ...SPIN, surface: 'desktop' })
  expect((await s.find({ type: 'Text' }))?.text).toBe('Working\u2026')
  await s.unmount()
})

test('Footer line OFF: our own footer line is cleared', async ($, on) => {
  const w = world()
  w.store = { 'options-v1': { footer: false } }
  await started($, on, w)
  expect(w.status.length).toBeGreaterThan(0)
  expect(w.status.every((t) => t === undefined)).toBe(true)
})

test('Footer line ON: the footer line shows the reset times the band does not, and the /hb hint until /hb is used', async ($, on) => {
  const w = world()
  const clock = engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await clock.advance(5_000)
  // before /hb was used: the hint; the figures are the band's, so only the times are said
  expect(w.status.at(-1)).toBe('session resets in 2h00m · week resets in 3d0h · type /hb for the menu')
  expect(w.store?.['hb-used']).toBeUndefined()
  await hb($, 'status')
  expect(w.status.at(-1)).toBe('session resets in 2h00m · week resets in 3d0h')
  expect(w.status.some((t) => typeof t === 'string' && /62%|93%|41%/.test(t))).toBe(false)
  expect(w.store?.['hb-used']).toBe(true)
  // the same text is not sent again on the next tick
  const n = w.status.length
  await hb($, 'status')
  expect(w.status.length).toBe(n)
})

test('a new session after /hb was used: no hint', async ($, on) => {
  const w = world()
  w.store = { 'hb-used': true }
  await started($, on, w)
  expect(w.status.some((t) => typeof t === 'string' && /type \/hb/.test(t))).toBe(false)
})

test('Hide HUD: the footer spells out every figure and says how to show it; Show: back to the times', async ($, on) => {
  const { w } = await started($, on)
  await hb($, 'hide')
  expect(w.status.at(-1)).toBe('session 62% left, resets in 2h00m · week 93% left · context 41% used · HUD hidden, /hb show')
  expect(w.status.at(-1)).toMatch(/HUD hidden, \/hb show$/)
  await hb($, 'show')
  expect(w.status.at(-1)).toBe('session resets in 2h00m · week resets in 3d0h')
})

test('Footer line OFF then ON: the line is back at once', async ($, on) => {
  const { w } = await started($, on)
  w.rewrite = { footer: false }
  await hb($, 'hide')
  expect(w.status.at(-1)).toBeUndefined()
  w.rewrite = { footer: true, hidden: false }
  await hb($, 'show')
  expect(w.status.at(-1)).toBe('session resets in 2h00m · week resets in 3d0h')
})

test('/hb off then /hb on: the line is cleared, then back at once', async ($, on) => {
  const { w } = await started($, on)
  await hb($, 'off')
  expect(w.status.at(-1)).toBeUndefined()
  await hb($, 'on')
  expect(w.status.at(-1)).toBe('session resets in 2h00m · week resets in 3d0h')
})

test('no probe running: the band is the HUD; the Theme part leaves it to the band', async ($, on) => {
  await started($, on)
  const band = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(((await band.find({ type: 'Svg' }))?.props as { alt: string }).alt).toMatch(/session 62% left/)
  expect(await band.find({ type: 'Button', key: 'hb-probe-yes' })).toBeUndefined()
  await band.unmount()
})

// ---------- the image path ----------
/** The pixels of a PNG the encoder wrote (stored blocks, filter 0, palette or RGBA), read back here. */
function readPng(bytes: Uint8Array): { w: number; h: number; rgba: number[] } {
  const u32 = (o: number) => ((bytes[o]! << 24) | (bytes[o + 1]! << 16) | (bytes[o + 2]! << 8) | bytes[o + 3]!) >>> 0
  let o = 8
  let w = 0, h = 0, depth = 0, type = 0
  let plte: Uint8Array = new Uint8Array(0), trns: Uint8Array = new Uint8Array(0)
  const z: number[] = []
  while (o < bytes.length) {
    const n = u32(o)
    const name = String.fromCharCode(...bytes.subarray(o + 4, o + 8))
    if (u32(o + 8 + n) !== crc32(bytes, o + 4, o + 8 + n)) throw new Error(`${name}: bad CRC`)
    const d = bytes.subarray(o + 8, o + 8 + n)
    if (name === 'IHDR') { w = u32(o + 8); h = u32(o + 12); depth = d[8]!; type = d[9]! }
    if (name === 'PLTE') plte = d
    if (name === 'tRNS') trns = d
    if (name === 'IDAT') z.push(...d)
    o += 12 + n
  }
  // the stored blocks, one after another, after the 2-byte header
  const raw: number[] = []
  let p = 2
  for (;;) {
    const last = z[p]! & 1
    const len = z[p + 1]! | (z[p + 2]! << 8)
    raw.push(...z.slice(p + 5, p + 5 + len))
    p += 5 + len
    if (last) break
  }
  const rgba: number[] = []
  const stride = type === 3 ? Math.ceil((w * depth) / 8) : w * 4
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const row = y * (stride + 1) + 1
    if (type === 6) rgba.push(...raw.slice(row + x * 4, row + x * 4 + 4))
    else {
      const bit = x * depth
      const v = (raw[row + (bit >> 3)]! >> (8 - depth - (bit & 7))) & ((1 << depth) - 1)
      rgba.push(plte[v * 3]!, plte[v * 3 + 1]!, plte[v * 3 + 2]!, v < trns.length ? trns[v]! : 255)
    }
  }
  return { w, h, rgba }
}
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
function unbase64(s: string): Uint8Array {
  const out: number[] = []
  for (let i = 0; i < s.length; i += 4) {
    const n = [0, 1, 2, 3].map((k) => (s[i + k] === '=' || s[i + k] === undefined ? 0 : B64.indexOf(s[i + k]!)))
    const v = (n[0]! << 18) | (n[1]! << 12) | (n[2]! << 6) | n[3]!
    out.push(v >> 16)
    if (s[i + 2] !== '=') out.push((v >> 8) & 255)
    if (s[i + 3] !== '=') out.push(v & 255)
  }
  return Uint8Array.from(out)
}

test('the image path draws the same pixels as the path route on a made-up sprite', async () => {
  // made up here: near colours the draw merges, a half see-through colour, see-through pixels
  const pal = ['#ff0000ff', '#fe0101ff', '#00ff0080', '#0000ffff', '#ffffffff']
  const lines: string[] = []
  for (let y = 0; y < 5; y++) lines.push(Array.from({ length: 7 }, (_, x) => ((x + y) % 4 === 3 ? '.' : String((x * 3 + y) % pal.length))).join(''))
  const s = { w: 7, h: 5, pal, rows: lines }
  // the path route's pixels: each 1 px run in its colour, drawn in order (a later colour over an earlier one)
  // (after a colour's first run each is a relative move from where the last one ended, 'm dx dy';
  // no space before a minus, no leading zero: 'm2-15', 'M.5 1')
  const read = (paths: string): number[] => {
    const px4: number[] = Array(7 * 5 * 4).fill(0)
    for (const m of paths.matchAll(/<path stroke="#([0-9a-fA-F]{6})"(?: stroke-opacity="([\d.]+)")? d="([^"]+)"\/>/g)) {
      const n = parseInt(m[1]!, 16)
      const c = [n >> 16, (n >> 8) & 255, n & 255, m[2] === undefined ? 255 : Math.round(Number(m[2]) * 255)]
      let px = 0, py = 0
      for (const r of m[3]!.matchAll(/([Mm])(-?(?:\d+\.?\d*|\.\d+)) ?(-?(?:\d+\.?\d*|\.\d+))([hv])(\d+)/g)) {
        const x0 = Number(r[2]) + (r[1] === 'm' ? px : 0), y0 = Number(r[3]) + (r[1] === 'm' ? py : 0), n = Number(r[5])
        for (let k = 0; k < n; k++) {
          const x = Math.floor(x0) + (r[4] === 'h' ? k : 0)
          const y = Math.floor(y0) + (r[4] === 'v' ? k : 0)
          px4.splice((y * 7 + x) * 4, 4, ...c)
        }
        px = x0 + (r[4] === 'h' ? n : 0); py = y0 + (r[4] === 'v' ? n : 0)
      }
    }
    return px4
  }
  K.useImages(null)
  const paths = K.texDraw(s)
  const want = read(paths)
  // (the painter's drawing, where markPaint allows it, ends on the same pixels: its runs pass over pixels an opaque
  // colour drawn later paints again, never over a see-through one nor under one)
  const painted = K.texPaint(s)
  expect(painted).not.toBe(paths)
  expect(read(painted)).toEqual(want)
  K.useImages(pngDataUri)
  const img = K.texDraw(s)
  K.useImages(null)
  const m = /^<image width="7" height="5" href="data:image\/png;base64,([^"]+)" style="image-rendering:pixelated"\/>$/.exec(img)
  expect(m).toBeDefined()
  const back = readPng(unbase64(m![1]!))
  expect([back.w, back.h]).toEqual([7, 5])
  expect(back.rgba).toEqual(want)
})

const LIGHT_LINE = /^light mode: the dirt stays dark until \/hb probe question 2 is answered$/m
test('while the probe\'s Mode question has no answer, /hb status says the dirt stays dark in light mode', async ($, on) => {
  await started($, on)
  expect(await hb($, 'status')).toMatch(LIGHT_LINE)
})

test('once the Mode question has an answer, /hb status says nothing of it', async ($, on) => {
  const w = world()
  w.store = { [PROBE_KEY]: { v: 1, at: NOW, answers: { dataUri: null, colorScheme: false, hover: null, toolRow: null } } }
  await started($, on, w)
  expect(await hb($, 'status')).not.toMatch(LIGHT_LINE)
})
