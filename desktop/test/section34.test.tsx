// hover works in the app, yet no click was ever
// logged, and only a complete click was logged at all. The log now tells a button going down, coming up, a click that
// reached the mod and one that opened nothing apart; a click is no longer lost to a `leave` between its down and its up,
// nor on the context figure.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { zoneOpens } from '../hooks/sites/band.tsx'
import { buttonWords, entryWords, layerWords, LOG_KEEP, mergeLog, partName, seenOf } from '../hooks/sites/pointer-log.ts'
import type { PointerEntry } from '../hooks/sites/pointer-log.ts'
import { newRec, noteButton, onEvent, postOf } from '../hooks/sites/pointer.tsx'
import type { PointerPost, PointerRec } from '../hooks/sites/pointer.tsx'

const NOW = Date.UTC(2026, 10, 16, 12, 0, 0)
const HOME = 'C:/u'
const LOG = 'pointer-log-v1'
type World = { opened: string[]; store: Map<string, unknown>; refuse?: string; slow?: () => Promise<void> }
function engine(on: On, seed: Record<string, unknown>) {
  const w: World = { opened: [], store: new Map(Object.entries(seed)) }
  const clock = mock.clock(on, { now: NOW })
  on('store.get', async (_, e) => { const value = w.store.get(e.key); if (e.key === LOG) await w.slow?.(); return { value } })
  on('store.set', (_, e) => { w.store.set(e.key, JSON.parse(JSON.stringify(e.value))); return { value: undefined } })
  on('store.delete', (_, e) => { w.store.delete(e.key); return { value: undefined } })
  on('store.keys', () => ({ value: [...w.store.keys()] }))
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [{ kind: 'five_hour', percentUsed: 38, resetsAt: new Date(NOW + 2 * 3600_000).toISOString() }], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
  on('session.id', () => ({ value: '00000000-1111-4222-8333-444444444444' }))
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
  on('ui.invalidate', (_, e, next) => next(e))
  on('ui.open', (_, e) => { w.opened.push(e.id); return { value: w.refuse ? { isPlaced: false, reason: w.refuse } : { isPlaced: true } } })
  on('ui.panes', () => ({ value: [] as never }))
  on('ui.close', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  on('command.run', () => ({}))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('classic.Stop', () => ({}) as never)
  on('classic.SessionStart', () => ({}) as never)
  on('ui.render', ($, e) => { const { Text } = $.ui.resolve(e); return <Text>engine</Text> })
  return { w, clock }
}
const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 97, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const
const hb = async ($: Engine, args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''

type Ev = Parameters<typeof onEvent>[1]
/** The region as sites/pointer.tsx runs it: 100 cells by 1, cell 0 on the left half, the food on the right quarter. */
const ZONES = [{ id: 'cell:0', x: 0, y: 0, w: 0.5, h: 1, tip: true }, { id: 'food', x: 0.75, y: 0, w: 0.25, h: 1, tip: true }]
const region = (rec: PointerRec = newRec({ zones: ZONES }, 'abc1')) => ({
  rec,
  send(type: string, x: number, more: Record<string, unknown> = {}): PointerPost | null {
    const e = { type, x: Math.floor(x), y: 0, ...(type === 'enter' || type === 'leave' ? {} : { fine: { x, y: 0.5 } }), ...(type === 'down' || type === 'up' ? { button: 'left' } : {}), ...more } as Ev
    const news = noteButton(rec, e, 100, 1)
    return onEvent(rec, e, 100, 1) ?? (news ? postOf(rec, 100, 1) : null)
  },
})

test('the region tells a button going down and coming up, each kind once, and every later post carries it', () => {
  const r = region()
  // pointing alone posts what it always did
  expect(r.send('move', 10)).toEqual({ hover: 'cell:0', i: 'abc1', cols: 100, rows: 1 })
  const down = { did: 'down', b: 'left', on: 'cell:0', x: 10, y: 50 }, up = { did: 'up', b: 'left', on: 'cell:0', to: 'cell:0', end: 'same', x: 11, y: 50 }
  expect(r.send('down', 10)).toEqual({ hover: 'cell:0', i: 'abc1', cols: 100, rows: 1, seen: [down] })
  // the app keeps one post a frame: had that one been replaced, the next one still tells of the down
  expect(r.send('up', 11)).toEqual({ hover: 'cell:0', press: 'cell:0', n: 1, i: 'abc1', cols: 100, rows: 1, seen: [down, up] })
  expect(r.send('move', 60)).toMatchObject({ hover: null, press: 'cell:0', n: 1, seen: [down, up] })
  // the same again says nothing new: no post for a down, the press alone for an up
  expect(r.send('move', 10)).not.toBeNull()
  expect(r.send('down', 10)).toBeNull()
  expect(r.send('up', 10)).toMatchObject({ n: 2, seen: [down, up] })
  // on nothing; from one part to another; another button; no coming up in between; an up the instance has no down for
  r.send('move', 60)
  expect(r.send('down', 60)!.seen!.at(-1)).toEqual({ did: 'down', b: 'left', on: null, x: 60, y: 50 })
  expect(r.send('up', 61)!.seen!.at(-1)).toMatchObject({ did: 'up', on: null, to: null, end: 'none' })
  r.send('down', 10)
  expect(r.send('up', 80)!.seen!.at(-1)).toMatchObject({ did: 'up', on: 'cell:0', to: 'food', end: 'other' })
  expect(r.rec.n).toBe(2)
  expect(r.send('down', 80, { button: 'right' })!.seen!.at(-1)).toMatchObject({ did: 'down', b: 'right', on: 'food' })
  r.send('down', 80)
  expect(r.rec.seen!.at(-1)).toMatchObject({ did: 'again', b: 'right', on: 'food' })
  const fresh = region()
  expect(fresh.send('up', 10)!.seen).toEqual([{ did: 'up', b: 'left', on: null, to: 'cell:0', end: 'alone', x: 10, y: 50 }])
  expect(fresh.rec.n).toBe(0)
  // the cell alone, with no exact place; no size yet: no place at all
  const rough = region()
  expect(rough.send('down', 10, { fine: undefined })!.seen).toEqual([{ did: 'down', b: 'left', on: 'cell:0', x: 11, y: 50, rough: true }])
  const none = newRec({ zones: ZONES }, 'abc2')
  noteButton(none, { type: 'down', x: 3, y: 0, button: 'left' }, 0, 0)
  expect(none.seen).toEqual([{ did: 'down', b: 'left', on: null, x: null, y: null, rough: true }])
  // however long it goes on, the list stays a short one the app takes
  const long = region()
  for (let i = 0; i < 400; i++) long.send(['down', 'up', 'move', 'leave', 'down', 'up', 'down'][i % 7]!, (i * 37) % 100, i % 3 ? {} : { button: ['left', 'right', 'middle', undefined][i % 4] })
  expect(long.rec.seen!.length).toBeLessThanOrEqual(32)
  expect(seenOf(long.rec.seen)).toEqual(long.rec.seen!)
})

test('a leave between a button\'s down and its up no longer loses the click; coming up elsewhere is still none', () => {
  const r = region()
  r.send('move', 10)
  r.send('down', 10)
  expect(r.send('leave', 10)!.seen!.at(-1)).toEqual({ did: 'left', b: 'left', on: 'cell:0', x: null, y: null })
  expect(r.send('up', 10)).toMatchObject({ press: 'cell:0', n: 1 })
  // held, taken out of the band and let go there: the app hands over that up too, with its place outside
  r.send('down', 10)
  r.send('leave', 10)
  r.send('up', 140)
  expect([r.rec.n, r.rec.down]).toEqual([1, null])
  expect(r.rec.seen!.at(-1)).toMatchObject({ did: 'up', on: 'cell:0', to: null, end: 'other' })
  // a leave with nothing held says nothing
  expect(r.send('leave', 10)).toBeNull()
})

const e = (what: string, more: Record<string, unknown> = {}, at = NOW): PointerEntry => ({ at, what, ...more })
test('the log in plain words: none since when, a lost click told from none, a click that opened nothing and why', () => {
  const now = new Date(2026, 11, 23, 21, 0).getTime(), t = (h: number, m: number, d = 23) => new Date(2026, 11, d, h, m).getTime()
  // starts of the older build cannot say there was no click: they noted none
  expect(buttonWords([e('started', {}, t(16, 46))], now)).toBe('clicks on the band: nothing noted yet')
  const starts = [e('started', { buttons: true }, t(18, 5, 22)), e('started', { buttons: true }, t(20, 10))]
  expect(buttonWords(starts, now)).toBe('clicks on the band: none. No mouse button went down on it since 22 Dec 18:05 (2 starts of the layer)')
  const left = { b: 'left', on: 'cell:0', x: 29, y: 78 }
  const log = [...starts, e('button down', left, t(20, 11)), e('button up', { ...left, to: 'xp', end: 'other', x: 30, y: 49, rough: true }, t(20, 11))]
  expect(buttonWords(log, now)).toBe('clicks on the band: 20:11 the left button went down on hotbar slot 1 (29% across, 78% down); 20:11 the left button went down on hotbar slot 1 and came up on the experience bar (30% across, 49% down, place not exact): not taken as a click')
  expect(entryWords(e('button up', { ...left, to: 'cell:0', end: 'same' }))).toBe('the left button came up on the same part (hotbar slot 1): a click')
  expect(entryWords(e('button up', { b: 'right', on: 'food', to: 'food', end: 'same' }))).toMatch(/only the left button opens a screen$/)
  expect(entryWords(e('button up', { b: 'left', on: null, to: 'food', end: 'alone', x: 1, y: 2 }))).toMatch(/came up on the food .*never saw it go down/)
  expect(entryWords(e('button left', left))).toMatch(/^the pointer left the band while the left button was still down/)
  expect(entryWords(e('button again', left))).toMatch(/never seen coming up/)
  expect(entryWords(e('first click', { zone: 'effect:0' }))).toBe('a click on effect 1 reached the mod')
  expect(entryWords(e('click opened nothing', { zone: 'plate:0' }))).toBe('the click on a small label opened nothing: that part has no screen')
  expect(entryWords(e('click opened nothing', { zone: 'food', screen: 'statistics', why: 'it waits: 144 columns' }))).toBe('the click on the food opened nothing: the app did not show Statistics (it waits: 144 columns)')
  // the layer's own line: as before, in the parts' names
  expect(layerWords([e('started', { cols: 97, rows: 1 }, t(16, 46)), e('first tooltip', { zone: 'cell:0' }, t(16, 51))], now, 3)).toBe('hover and click, what happened: 16:46 started (97 x 1 cells); 16:51 first tooltip (hotbar slot 1); in this session it was made 3 times')
  // every part the band lists has a name of its own
  for (const id of ['hearts', 'food', 'xp', 'level', 'context', 'bubbles', 'git', 'pr', 'terrain', 'spawn', 'offhand', 'cell:8', 'effect:3', 'boss', 'boss:1', 'plate:0']) expect(partName(id)).not.toBe(id)
})

test('many starts never push a click out of the log, nothing is in it twice, and a bad line or post is left out', () => {
  const click = e('button down', { b: 'left', on: 'cell:0' }, 1)
  const starts = Array.from({ length: 60 }, (_, i) => e('started', {}, 100 + i))
  const log = mergeLog([click, ...starts], [click, e('first click', { zone: 'cell:0' }, 2)])
  expect(log).toHaveLength(LOG_KEEP + 2)
  expect(log.slice(0, 2).map((x) => x.what)).toEqual(['button down', 'first click'])
  expect(log.at(-1)!.at).toBe(159)
  expect(mergeLog('nonsense', [])).toEqual([])
  expect(mergeLog([null, 3, { at: 'x', what: 'started' }, { at: 5 }], [click])).toEqual([click])
  expect(seenOf([null, { did: 'jump', b: 'left' }, { did: 'up', b: 'left' }, { did: 'down', b: 'left', on: '<script>', x: 1e9, y: 2 }])).toEqual([{ did: 'down', b: 'left', on: null, x: null, y: 2 }])
  expect(seenOf('no')).toEqual([])
})

/** The mod started with Hover and click ON, the band drawn, its region 97 cells by 1 as in the app. */
async function band($: Engine, on: On, options: Record<string, unknown> = {}) {
  const { w, clock } = engine(on, { 'options-v1': { pointer: 'on', v: 5, ...options } })
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  let desk = await $.ui.mount({ ...BAND, surface: 'desktop' })
  // (a busy PC can make the kit's 1 s for the region's first call run out: the layer is then out, as in the app; again)
  for (let i = 0; i < 5 && !(await desk.find({ type: 'Client' })); i++) { await desk.unmount(); await hb($, 'pointer on'); desk = await $.ui.mount({ ...BAND, surface: 'desktop' }) }
  const key = (await desk.find({ type: 'Client' }))!.key as string
  await desk.resize({ columns: 97, rows: 1, in: key })
  w.store.set(LOG, (w.store.get(LOG) as PointerEntry[]).filter((x) => x.what !== 'failed'))
  const { zones, rows } = ((await desk.find({ type: 'Client' }))!.props as { props: { rows: number; zones: { id: string; x: number; y: number; w: number; h: number }[] } }).props
  const ev = (type: string, id: string, button = 'left') => {
    const z = zones.find((q) => q.id === id)!, x = (z.x + z.w / 2) * 97, y = (z.y + z.h / 2) * rows
    return desk.pointer({ type, x: Math.floor(x), y: Math.floor(y), ...(type === 'leave' ? {} : { fine: { x, y } }), ...(type === 'down' || type === 'up' ? { button } : {}), in: key } as never)
  }
  const log = () => (w.store.get(LOG) as PointerEntry[]).map((x) => x.what)
  const clicks = async () => (await hb($, 'status all')).split('\n').find((l) => l.startsWith('clicks on the band'))!
  return { w, clock, desk, key, zones, ev, log, clicks }
}

test('the whole mod: a button down is in the log before it comes up, then the click and its screen; a tooltip redraw between them loses nothing', async ($, on) => {
  const b = await band($, on)
  expect(await b.clicks()).toMatch(/^clicks on the band: none\. No mouse button went down on it since .* \(1 start of the layer\)$/)
  // no move first: the down itself brings the tooltip, so the band is drawn again before the up
  await b.ev('down', 'cell:0')
  expect(((await b.desk.find({ type: 'Svg' }))!.props as { source: string }).source).toMatch(/style="opacity:1"/)
  expect(b.log()).toEqual(['started', 'first tooltip', 'tooltip lower down', 'button down'])
  expect(await b.clicks()).toMatch(/^clicks on the band: (\d+ \w+ )?\d\d:\d\d the left button went down on hotbar slot 1 \(\d+% across, \d+% down\)$/)
  await b.ev('up', 'cell:0')
  expect(b.w.opened).toEqual(['hb-menu'])
  expect(b.log()).toEqual(['started', 'first tooltip', 'tooltip lower down', 'button down', 'button up', 'first click'])
  expect(await b.clicks()).toMatch(/came up on the same part \(hotbar slot 1\): a click; .* a click on hotbar slot 1 reached the mod$/)
  // once a start: the next click opens its screen and writes nothing more
  await b.ev('move', 'food')
  await b.ev('down', 'food')
  await b.ev('leave', 'food')
  await b.ev('up', 'food')
  expect(b.w.opened).toEqual(['hb-menu', 'hb-menu']) // (a leave between the two: nothing opened before this section)
  expect(b.log()).toEqual(['started', 'first tooltip', 'tooltip lower down', 'button down', 'button up', 'first click', 'button left'])
  await b.desk.unmount()
})

test('the whole mod: a click whose screen the app does not show says so and why; a part with no screen too; the context figure opens Statistics', async ($, on) => {
  const b = await band($, on, { numbers: true })
  expect(b.zones.some((z) => z.id === 'context')).toBe(true)
  b.w.refuse = 'it waits undrawn: 97 columns, 144 needed'
  await b.ev('down', 'context')
  await b.ev('up', 'context')
  expect(b.w.opened).toEqual(['hb-menu'])
  expect(b.log().at(-1)).toBe('click opened nothing')
  expect(await b.clicks()).toMatch(/the click on the context figure opened nothing: the app did not show Statistics \(it waits undrawn: 97 columns, 144 needed\)$/)
  await b.desk.unmount()
  // every part with a tooltip but a label and the pull request has a screen
  for (const z of b.zones) expect([z.id, zoneOpens(z.id) !== null]).toEqual([z.id, !/^(plate|pr)/.test(z.id)])
})

test('the whole mod: a down and its up on their way to a slow store at once: neither line is lost', async ($, on) => {
  const b = await band($, on)
  // each read of the log takes a while, and what it hands back is what stood there when it was asked
  b.w.slow = () => new Promise<void>((go) => setTimeout(go, 40))
  const seen = [{ did: 'down', b: 'left', on: 'plate:0', x: 1, y: 1 }]
  const post = (more: object) => b.desk.post({ hover: null, i: 'tst1', cols: 97, rows: 1, ...more } as never, { in: b.key })
  await Promise.all([post({ seen }), post({ press: 'plate:0', n: 1, seen: [...seen, { did: 'up', b: 'left', on: 'plate:0', to: 'plate:0', end: 'same', x: 1, y: 1 }] })])
  // (the kit hands a post over and does not wait for a hook that waits on real time: the last line is waited for here)
  for (let i = 0; i < 400 && !b.log().includes('click opened nothing'); i++) await new Promise<void>((go) => setTimeout(go, 25))
  b.w.slow = undefined
  expect(b.log()).toEqual(['started', 'button down', 'button up', 'first click', 'click opened nothing'])
  expect(await b.clicks()).toMatch(/the click on a small label opened nothing: that part has no screen$/)
  await b.desk.unmount()
})
