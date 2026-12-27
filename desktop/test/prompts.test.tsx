// claude plugin test desktop: the prompts the person sent. The app's own count ($.session.turns) leaves out the
// messages delivered into a running turn; the mod counts the person's prompt.submit itself (hooks/prompts.ts), for the
// book and the status line (HudView.prompts) and for Statistics' "Prompts sent". Made-up prompts only.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { baseAt, bookCount, entered, isPersonsPrompt, PERSON_KINDS, promptsKey, recFrom } from '../hooks/prompts.ts'
import { sessionKeys } from '../hooks/house.ts'

const NOW = Date.UTC(2026, 10, 16, 12, 0, 0)
const HOME = 'C:/u'
const ID = '0b1c2d3e-0000-4000-8000-00000000abcd'

type World = { turns: number; store: Map<string, unknown> }

function engine(on: On, w: World) {
  const clock = mock.clock(on, { now: NOW })
  on('store.get', (_, e) => ({ value: w.store.get(e.key) }))
  on('store.set', (_, e) => {
    w.store.set(e.key, JSON.parse(JSON.stringify(e.value)))
    return { value: undefined }
  })
  on('store.delete', (_, e) => {
    w.store.delete(e.key)
    return { value: undefined }
  })
  on('store.keys', () => ({ value: [...w.store.keys()] }))
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  // the app's count: user turns in the transcript, which a test moves as the app would
  on('session.turns', () => ({ value: w.turns }))
  on('session.id', () => ({ value: ID }))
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
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  // core: a prompt enters, unless it says "drop me" (a hook beneath refused it)
  on('prompt.submit', (_, e) => (e.text === 'drop me' ? { drop: 'refused beneath' } : { text: e.text }) as never)
  return clock
}

const hb = async ($: Engine, args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''
type Kind = string
const send = ($: Engine, text: string, kind: Kind, extra: Record<string, unknown> = {}) => $.prompt.submit({ text, wait: false, origin: { kind }, ...extra } as never)
/** The book's figure as /hb status's first line says it ("... · 4 prompts · ..."), read until the detached counting
 *  settled. */
async function book($: Engine, clock: { settle: () => Promise<void> }): Promise<number> {
  let prev = -1, cur = -1
  for (let i = 0; i < 10; i++) {
    await clock.settle()
    const m = / (\d+) prompts( ·|$)/m.exec((await hb($, 'status')).split('\n')[0] ?? '')
    cur = m ? Number(m[1]) : -1
    if (i > 0 && cur === prev) break
    prev = cur
  }
  return cur
}

test('whose prompt is counted: the person\'s own origins, entered, not isMeta, not /hb; never a notice, a peer, a plugin or an unnamed one', () => {
  expect([...PERSON_KINDS]).toEqual(['composer', 'bridge', 'sdk', 'slack-ping'])
  const ok = { text: 'hi' }
  for (const kind of PERSON_KINDS) expect(isPersonsPrompt({ origin: { kind } }, ok)).toBe(true)
  // typed over a running turn: counted the same
  expect(isPersonsPrompt({ origin: { kind: 'composer' }, turnId: 't1' }, ok)).toBe(true)
  for (const kind of ['task-notification', 'peer', 'peer-send-message', 'projects-relay', 'channel', 'coordinator', 'observer', 'observer-activity', 'auto-continuation', 'unclassified', 'scheduled-trigger', 'plugin']) {
    expect(isPersonsPrompt({ origin: { kind } }, ok)).toBe(false)
  }
  // a plugin's prompt sent as the person's words is still the plugin's
  expect(isPersonsPrompt({ origin: { kind: 'plugin', name: 'x', asUser: true } as never }, ok)).toBe(false)
  expect(isPersonsPrompt({}, ok)).toBe(false)
  expect(isPersonsPrompt({ origin: { kind: 'composer' }, isMeta: true }, ok)).toBe(false)
  // the mod's own menu never reaches Claude; another slash command he types is sent
  expect(isPersonsPrompt({ origin: { kind: 'composer' }, command: { name: 'hb' } }, ok)).toBe(false)
  expect(isPersonsPrompt({ origin: { kind: 'composer' }, command: { name: 'compact' } }, ok)).toBe(true)
  // refused: it did not enter
  expect(entered({ drop: 'no' })).toBe(false)
  expect(isPersonsPrompt({ origin: { kind: 'composer' } }, { drop: 'no' })).toBe(false)
})

test('the session\'s record: the app\'s count at the first look plus his prompts since; read back only when whole', () => {
  expect(promptsKey('s1')).toBe('prompts@s1')
  expect(recFrom({ v: 1, base: 6, mine: 39 })).toEqual({ v: 1, base: 6, mine: 39 })
  expect(recFrom({ v: 2, base: 6, mine: 39 })).toBe(null)
  expect(recFrom({ v: 1, base: -1, mine: 3 })).toBe(null)
  expect(recFrom(null)).toBe(null)
  // as seen in a real session: the app said 6, the person had sent 39 more while Claude worked
  expect(bookCount({ v: 1, base: 0, mine: 45 }, 6)).toBe(45)
  // no record (no session id): the app's count
  expect(bookCount(null, 6)).toBe(6)
  // made from a prompt that started its own turn (the app counts it already) or one typed into a running turn
  expect(baseAt(6, false)).toBe(5)
  expect(baseAt(6, true)).toBe(6)
  expect(baseAt(null, false)).toBe(0)
  // pruned with the session's world
  expect(sessionKeys('s1')).toContain('prompts@s1')
})

test('through the engine: three messages sent during one turn add three; a notice, a peer, a plugin, isMeta and a refused one add none; the book, the status line and Statistics agree', async ($, on) => {
  const w: World = { turns: 0, store: new Map() }
  const clock = engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  expect(await book($, clock)).toBe(0)
  // his first prompt starts a turn (the app's count goes to 1)
  await send($, 'fix the band', 'composer')
  w.turns = 1
  await $.turn.start({ text: 'fix the band', turnId: 't1' })
  expect(await book($, clock)).toBe(1)
  // three more while Claude works: delivered into the running turn, the app's count stays 1
  await send($, 'also the sign', 'composer', { turnId: 't1' })
  await send($, 'and the tree', 'composer', { turnId: 't1' })
  await send($, 'from my phone', 'bridge', { turnId: 't1' })
  expect(await book($, clock)).toBe(4)
  // none of these is his typing, or it did not enter
  await send($, '<task-notification><task-id>b1</task-id><status>completed</status></task-notification>', 'task-notification', { turnId: 't1' })
  await send($, 'Another Claude session sent a message', 'peer', { turnId: 't1' })
  await send($, 'a plugin speaks', 'plugin', { turnId: 't1' })
  await send($, 'idle notice', 'unclassified', { turnId: 't1' })
  await send($, 'hidden', 'composer', { turnId: 't1', isMeta: true })
  await send($, 'drop me', 'composer', { turnId: 't1' })
  expect(await book($, clock)).toBe(4)
  await $.turn.complete({ turnId: 't1', answer: 'done', durationMs: 60_000, isAborted: false, reason: 'answer' } as never)
  // one typed over the turn that waited and started a turn of its own: the app counts it too, the book once
  await send($, 'then the sky', 'composer', { turnId: 't1', wait: true })
  w.turns = 2
  await $.turn.start({ text: 'then the sky', turnId: 't2' })
  await $.turn.complete({ turnId: 't2', answer: 'done', durationMs: 1_000, isAborted: false, reason: 'answer' } as never)
  expect(await book($, clock)).toBe(5)
  // kept for this session, so a reload or a restart of the app goes on from here
  expect(w.store.get(`prompts@${ID}`)).toEqual({ v: 1, base: 0, mine: 5 })
  // Statistics: the same five (a notice that started a turn would have been one more in an earlier version)
  await clock.settle()
  expect((w.store.get('stats-v1') as { prompts: number; turns: number }).prompts).toBe(5)
  expect((w.store.get('stats-v1') as { prompts: number; turns: number }).turns).toBe(2)
  // what was seen, by origin, in /hb status all
  const all = await hb($, 'status all')
  expect(all).toMatch(/^prompts: 5 of yours counted since the mod's code started \(composer 4, bridge 1\); not counted: composer 2, task-notification 1, peer 1, plugin 1, unclassified 1$/m)
})

test('through the engine: a session that ran before the mod counted starts from the app\'s count; a kept record is read back', async ($, on) => {
  const w: World = { turns: 7, store: new Map() }
  const clock = engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  expect(await book($, clock)).toBe(7)
  await send($, 'one more while it works', 'composer', { turnId: 't9' })
  expect(await book($, clock)).toBe(8)
  expect(w.store.get(`prompts@${ID}`)).toEqual({ v: 1, base: 7, mine: 1 })
})

test('through the engine: after a reload the kept record stands, not the app\'s lower count', async ($, on) => {
  const w: World = { turns: 6, store: new Map<string, unknown>([[`prompts@${ID}`, { v: 1, base: 0, mine: 45 }]]) }
  const clock = engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  expect(await book($, clock)).toBe(45)
  await send($, 'still here', 'composer', { turnId: 't7' })
  expect(await book($, clock)).toBe(46)
})

test('a terminal session counts nothing and writes nothing', async ($, on) => {
  const w: World = { turns: 3, store: new Map() }
  const clock = engine(on, w)
  await $.session.start({ cwd: 'C:/work', surface: 'terminal', isInteractive: true })
  await send($, 'hello', 'composer')
  await clock.settle()
  expect(w.store.has(`prompts@${ID}`)).toBe(false)
  expect(w.store.has('stats-v1')).toBe(false)
})
