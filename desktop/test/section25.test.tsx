// the drawings on a slow host. His /hb status all on a busy PC: ui.render spinner 10.3 s, the
// band 5.3 s, the world behind the chat 5.3 s, mostly waits on the host. Here every host call the drawings make is
// answered late (DELAY_MS, in real time): once each atom has been read,
// a drawing awaits nothing of the state, so its time does not grow with the delay; and a write still draws each site
// again with the new value (held.ts: from the state.set hook, as the subscription did).
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, MockClock } from 'claude-code/testing'
import type { On } from 'claude-code'

import { forgetSpeed } from '../hooks/speed.ts'
import { resetKept } from '../hooks/sites/kept.ts'
import { resetTextures } from '../hooks/textures.ts'
import { allHeld, clockDue, forgetHeld, heldClock, heldRead, heldSession, heldWrote } from '../hooks/held.ts'

/** How late the host answers each call the drawings make. */
const DELAY_MS = 300
const HOME = 'C:/u'
const T0 = Date.now()

/** The host of start-speed.test.tsx, every state read, session id and store read answered `delay.ms` late (in
 *  real time). The clock itself is the kit's (its hook takes no other
 *  beside it): answered at once. It is not the wall clock, so the band and the world still ask it here, once a
 *  drawing; in the app, where it is, they do not (held.ts heldClock). */
function slowHost(on: On, delay: { ms: number }) {
  const late = async (): Promise<void> => {
    // (real time, not the kit's clock: with Hover and click ON the band awaits one read of the zone pointed at, and a
    // redraw a timer started would wait for a clock that waits for that redraw)
    if (delay.ms > 0) await new Promise<void>((r) => (globalThis as unknown as { setTimeout: (f: () => void, ms: number) => void }).setTimeout(() => r(), delay.ms))
  }
  const clock = mock.clock(on, { now: Date.now() })
  began.real = performance.now()
  began.kit = clock.now()
  on('state.get', async (_, e, next) => (await late(), next(e)))
  on('session.id', async () => (await late(), { value: 'slow-host-session' }))
  // the store in memory (mock.store's, its reads late)
  const store = new Map<string, unknown>([['options-v1', { backdrop: 'world' }]])
  on('store.get', async (_, e) => (await late(), { value: store.get(e.key) as never }))
  on('store.set', (_, e) => (store.set(e.key, e.value), { value: undefined }))
  on('store.delete', (_, e) => (store.delete(e.key), { value: undefined }))
  on('store.keys', () => ({ value: [...store.keys()] }))
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: T0 - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [{ kind: 'five_hour', percentUsed: 38, resetsAt: new Date(T0 + 7_200_000).toISOString() }], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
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
  // the engine's own drawing: the spinner's suffix as the mod handed it on
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>{e.component === 'Spinner' ? `spin${String((e.props as { suffix?: unknown }).suffix ?? '')}` : 'engine'}</Text>
  })
  return clock
}
const hb = async ($: Engine, args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''
const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: true, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const
const BACK = { plugin: 'hungerbar', component: 'Backdrop', requestId: 'b1', surface: 'desktop', viewport: { columns: 255, rows: 54 }, props: { scene: 'hb-world', plugin: 'hungerbar', glass: { blur: 16, opacity: 1 } } } as const
const SPIN = { plugin: 'hungerbar', component: 'Spinner', requestId: 'spin', surface: 'desktop', props: { word: 'Working', message: null, suffix: '…', state: 'tool-use' } } as const

type Found = { find: (q: { type: string }) => Promise<{ props?: unknown; text?: string } | null | undefined>; findAll: (q: { type: string }) => Promise<readonly { props?: unknown }[]> }
const svgOf = async (m: Found): Promise<string> => (((await m.findAll({ type: 'Svg' })).at(-1)?.props as { source?: string } | undefined)?.source ?? '')
const textOf = async (m: Found): Promise<string> => (await m.find({ type: 'Text' }))?.text ?? ''
/** One step of the kit's clock: on by the real time passed since the test began (performance.now: the kit's Date may
 *  follow its own clock), never past it, so a late answer takes its real time; else the event loop let run. */
const began = { real: 0, kit: 0 }
const step = async (clock: MockClock): Promise<void> => {
  const t = began.kit + (performance.now() - began.real)
  if (t > clock.now() + 1) await clock.set(t)
  else await clock.settle()
}
/** `p` awaited while the kit's clock moves on with real time (the host's late answers, the mod's timers). */
async function during<T>(clock: MockClock, p: Promise<T>): Promise<T> {
  let done = false
  const r = p.finally(() => {
    done = true
  })
  while (!done) await step(clock)
  return r
}
/** Waits (real time) until `ok` holds, at most `ms`, the kit's clock moving on meanwhile. */
async function until(clock: MockClock, ok: () => Promise<boolean>, ms: number): Promise<boolean> {
  const end = performance.now() + ms
  while (performance.now() < end) {
    if (await during(clock, ok())) return true
    await step(clock)
  }
  return during(clock, ok())
}
/** "speed, <kind>: 0.31 s (timed ...)" in /hb status all, in ms; null when not timed. */
const figure = (all: string, kind: string): number | null => {
  const m = new RegExp(`^speed, ${kind.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}: ([\\d.]+) s`, 'm').exec(all)
  return m ? Math.round(Number(m[1]) * 1000) : null
}

test('with every host call 300 ms late, the band, the world behind the chat and the spinner each draw in under 1 s once read, and a write still draws them again', async ($, on) => {
  resetKept()
  resetTextures()
  // the start on a quick host (its first drawings await their reads, as before); then every call late
  const delay = { ms: 0 }
  const clock = slowHost(on, delay)
  const st = $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const [back, band, spin] = await Promise.all([$.ui.mount(BACK as never), $.ui.mount(BAND as never), $.ui.mount(SPIN as never)])
  await st
  expect(await until(clock, async () => (await svgOf(band)).length > 10_000 && (await svgOf(back)).length > 10_000, 60_000)).toBe(true)
  // let the start's own work end (the warm-up, the first timers), then measure only what follows
  await until(clock, async () => false, 3_000)
  forgetSpeed()
  delay.ms = DELAY_MS
  const band0 = await during(clock, svgOf(band))
  expect(await during(clock, textOf(spin))).toBe('spin…')
  // a write: the demo's low hearts. Every site is drawn again with it, the spinner's heart too
  await during(clock, hb($, 'demo low'))
  const lowSeen = await until(clock, async () => (await textOf(spin)).includes('♥') && (await svgOf(band)) !== band0, 30_000)
  expect(lowSeen).toBe(true)
  await during(clock, hb($, 'demo off'))
  expect(await until(clock, async () => (await textOf(spin)) === 'spin…', 30_000)).toBe(true)
  await until(clock, async () => false, 1_500)
  delay.ms = 0
  const all = await during(clock, hb($, 'status all'))
  const got = { band: figure(all, 'ui.render band'), world: figure(all, 'ui.render behind the chat'), spinner: figure(all, 'ui.render spinner') }
  console.log(`slow host, ${DELAY_MS} ms late: ${JSON.stringify(got)}; world drawing ${String(figure(all, 'drawing the world behind the chat'))}, band drawing ${String(figure(all, 'drawing the band'))}; ${all.split(String.fromCharCode(10)).find((l) => l.startsWith('drawings read from memory')) ?? 'no held line'}`)
  // each was drawn again after the writes, every one in under 1 s
  expect(got.band).not.toBe(null)
  expect(got.world).not.toBe(null)
  expect(got.spinner).not.toBe(null)
  expect(got.spinner!).toBeLessThan(1_000)
  expect(got.band!).toBeLessThan(1_000)
  expect(got.world!).toBeLessThan(1_000)
  expect(all).toMatch(/^band error: none$/m)
  await spin.unmount()
  await back.unmount()
  await band.unmount()
  resetKept()
})

test('the held memory: read once, then from memory without a read; copies in and out; the wall clock and the session without a wait', async () => {
  forgetHeld()
  const a = { ref: { plugin: 'hungerbar', key: 'h25' }, initial: null as { n: number } | null, shape: 'h25-1' }
  // not held: the read itself, awaited, and its answer held
  let asked = 0
  const ask = (v: { n: number }) => () => (asked++, Promise.resolve(v))
  const r0 = heldRead(a, ask({ n: 1 }))
  expect(allHeld([r0])).toBe(false)
  expect(await r0).toEqual({ n: 1 })
  expect(asked).toBe(1)
  // held: at once, with no read, a copy each time (a drawing that changes its copy changes nothing held)
  const r1 = heldRead(a, ask({ n: 2 }))
  expect(allHeld([r1])).toBe(true)
  expect(r1).toEqual({ n: 1 })
  ;(r1 as { n: number }).n = 99
  expect(heldRead(a, ask({ n: 3 }))).toEqual({ n: 1 })
  expect(asked).toBe(1)
  // a read that fails is the caller's to see, and holds nothing
  forgetHeld()
  await expect(heldRead(a, () => Promise.reject(new Error('gone'))) as Promise<unknown>).rejects.toThrow('gone')
  expect(allHeld([heldRead(a, ask({ n: 4 }))])).toBe(false)
  // a write: held at once; a read asked before it does not overwrite it; a changed value a drawing took from memory
  // draws everything again, once per moment; the same value, or one no drawing took from memory, draws nothing
  forgetHeld()
  let redraws = 0
  const host = { ui: { invalidate: () => void redraws++ } }
  heldWrote(host, a, { n: 0 })
  const late = heldRead(a, ask({ n: 1 }))
  heldWrote(host, a, { n: 5 })
  await late
  expect(heldRead(a, ask({ n: 6 }))).toEqual({ n: 5 })
  heldWrote(host, a, { n: 5 })
  await Promise.resolve()
  expect(redraws).toBe(0)
  heldWrote(host, a, { n: 7 })
  heldWrote(host, a, { n: 8 })
  await Promise.resolve()
  expect(redraws).toBe(1)
  expect(heldRead(a, ask({ n: 9 }))).toEqual({ n: 8 })
  // a write of an atom no drawing reads holds nothing
  heldWrote(host, { ref: { plugin: 'hungerbar', key: 'h25-none' }, initial: null }, { n: 1 })
  expect(allHeld([heldRead({ ref: { plugin: 'hungerbar', key: 'h25-none' }, initial: null }, ask({ n: 2 }))])).toBe(false)
  // the clock: asked, not awaited once it has been the wall clock
  forgetHeld()
  expect(clockDue()).toBe(true)
  const c0 = heldClock(Promise.resolve(Date.now()))
  expect(c0 instanceof Promise).toBe(true)
  await c0
  expect(clockDue()).toBe(false)
  expect(typeof heldClock(null)).toBe('number')
  // a mock clock (not the wall clock) is awaited again
  forgetHeld()
  await heldClock(Promise.resolve(Date.UTC(2026, 10, 15, 18)))
  expect(clockDue()).toBe(true)
  expect(heldClock(Promise.resolve(Date.UTC(2026, 10, 15, 18))) instanceof Promise).toBe(true)
  // the session: awaited once, then held; a changed id is taken and draws again
  forgetHeld()
  let redrawn = 0
  expect(await heldSession(Promise.resolve('s1'), () => redrawn++)).toBe('s1')
  expect(heldSession(null, () => redrawn++)).toBe('s1')
  expect(heldSession(Promise.resolve('s2'), () => redrawn++)).toBe('s1')
  await Promise.resolve()
  await Promise.resolve()
  expect(heldSession(null, () => redrawn++)).toBe('s2')
  expect(redrawn).toBe(1)
  forgetHeld()
})
