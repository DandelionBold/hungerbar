// claude plugin test desktop: the menu's key (hooks/overlay.ts "the menu's key"): which session's program waits for it, how a
// session learns its own name, and that no other one takes the key. The program is played (overlay-world.ts).
import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { gamePageLayout } from '../hooks/look/screens.js'
import { defaultsFrom } from '../hooks/options.ts'
import { NAME_TAIL, nameIn } from '../hooks/overlay.ts'
import { closes, GJS_HERE, GNOME_HERE, hb, kept, lastPage, MAC_HERE, opens, row, started, titled, value } from './overlay-world.ts'
import type { Mode, World } from './overlay-world.ts'

// ---------- the menu's key ----------
const keys = (w: World) => w.got.filter((m) => m.t === 'key')
const seat = (w: World) => w.store.get('menu-key-v1') as { name: string; by: string | null; taken?: string } | undefined
/** The person sends a prompt in this session, and Claude Code says to its hook what the session is called. */
async function prompt($: Engine, w: World, title?: string): Promise<void> {
  await $.classic.UserPromptSubmit({ prompt: 'hello', ...(title ? { session_title: title } : {}) } as never)
  await promptOnly($, w)
}
/** The same on a PC where that hook never runs: `kind` says where the prompt was typed. */
async function promptOnly($: Engine, w: World, kind = 'composer'): Promise<void> {
  await $.prompt.submit({ text: 'hello', wait: false, origin: { kind } } as never)
  for (let i = 0; i < 3; i++) await w.clock.settle()
}
/** This session's bar, and what its pointer region says. */
async function bar($: Engine): Promise<(more: object) => Promise<void>> {
  const desk = await $.ui.mount({ plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} } })
  return async (more) => { await desk.post({ hover: null, i: 'a', cols: 90, rows: 1, ...more }, { in: 'hb-pointer' }) }
}
const TICK = 5_100
/** Until the program was told the key `n` times (its start takes real time, which the test's clock does not count). */
async function told(w: World, n: number): Promise<void> {
  for (let i = 0; i < 40 && keys(w).length < n; i++) await w.clock.settle()
}

test('the menu\'s key: a prompt starts the program without /hb, told the key and the session\'s name; the key opens the Game Menu, and closes it', async ($, on) => {
  const w = await started($, on)
  expect(w.started).toEqual([])
  // from a phone, with no name known, nothing is started: the program could not know this session on the screen
  await promptOnly($, w, 'bridge')
  expect(w.started).toEqual([])
  await prompt($, w, 'My session')
  expect([w.runs.length, w.started.length]).toEqual([1, 1])
  // (no pictures and no pages before the menu is opened)
  expect(w.got).toEqual([{ t: 'key', key: 'alt+e', name: 'My session', seen: '', here: true }] as never)
  w.say({ t: 'on', name: 'My session', mine: true })
  await w.clock.settle()
  expect(seat(w)).toEqual({ name: 'My session', by: 'over-1' })
  w.say({ t: 'key' })
  await w.clock.settle()
  expect([opens(w), w.opened, w.started.length]).toEqual([['menu'], [], 1])
  w.say({ t: 'key' })
  await w.clock.settle()
  expect(closes(w)).toBe(1)
  // nothing is said twice, and it stays there: no rest ends it
  await prompt($, w, 'My session')
  await w.clock.advance(TICK * 3)
  expect([keys(w).length, w.started.length, w.ended]).toEqual([1, 1, 0])
  expect(await hb($, 'status all')).toContain('its key: alt+e, for this session')
})

test('the menu\'s key goes with the session on the screen: another\'s name is passed on, and the session called so starts its own program', async ($, on) => {
  const w = await started($, on, {}, { 'menu-key-v1': { name: 'Another', by: null } })
  await $.classic.SessionStart({ source: 'resume', session_title: 'My session' } as never)
  await w.clock.advance(TICK)
  expect(w.started).toEqual([])
  // the program of the session that was there says this one's name
  w.store.set('menu-key-v1', { name: 'My session', by: null })
  await w.clock.advance(TICK)
  expect([w.started.length, keys(w).at(-1)!.name]).toEqual([1, 'My session'])
  w.say({ t: 'on', name: 'My session', mine: true })
  w.say({ t: 'on', name: 'Third', mine: false })
  await w.clock.settle()
  expect(seat(w)).toEqual({ name: 'Third', by: null })
  // it ends by itself, once the third has its own; nothing is opened, and it is not started again
  w.store.set('menu-key-v1', { name: 'Third', by: 'over-3' })
  w.exit()
  await w.clock.advance(TICK * 2)
  expect([w.started.length, w.opened]).toEqual([1, []])
  // two sessions of one name: the one whose program has the key keeps it
  w.store.set('menu-key-v1', { name: 'My session', by: 'over-9' })
  await w.clock.advance(TICK)
  expect(w.started.length).toBe(1)
})

test('the menu\'s key taken by another program: one toast, the row says so, another key takes its place at once; free again, the row is as before', async ($, on) => {
  const w = await started($, on)
  await prompt($, w, 'My session')
  // (the program says so only once it was told the key)
  await told(w, 1)
  w.say({ t: 'taken', key: 'alt+e' })
  w.say({ t: 'taken', key: 'alt+e' })
  await w.clock.settle()
  expect([w.notices, seat(w)!.taken]).toEqual([['Alt+E is taken'], 'alt+e'])
  await hb($, 'options')
  const key = () => row(lastPage(w, 'more'), 'menuKey')
  expect([value(lastPage(w, 'more'), 'menuKey'), key().say]).toEqual(['Alt+E (taken)', 'Another program has this key: pick another one'])
  const label = gamePageLayout('controls', defaultsFrom({}), { overlay: true, keyTaken: 'alt+e' }).buttons.find((b) => b.id === 'menuKey')!.label
  expect(label).toBe('Open Menu: Alt+E (taken)')
  // the next is taken too: said in the open menu; the one after it is free
  w.say({ t: 'set', id: 'menuKey', i: 1 })
  await w.clock.settle()
  expect([kept(w).menuKey, keys(w).at(-1)!.key, value(lastPage(w, 'more'), 'menuKey')]).toEqual(['alt+m', 'alt+m', 'Alt+M'])
  w.say({ t: 'taken', key: 'alt+m' })
  await w.clock.settle()
  expect([w.got.filter((m) => m.t === 'toast').map((m) => m.title), value(lastPage(w, 'more'), 'menuKey')]).toEqual([['Alt+M is taken'], 'Alt+M (taken)'])
  w.say({ t: 'set', id: 'menuKey', i: 3 })
  await w.clock.settle()
  expect([keys(w).at(-1)!.key, value(lastPage(w, 'more'), 'menuKey'), key().say]).toEqual(['ctrl+shift+h', 'Ctrl+Shift+H', 'Opens and closes this menu, only while Claude is in front'])
  w.say({ t: 'taken', key: 'ctrl+shift+h' })
  w.say({ t: 'free', key: 'ctrl+shift+h' })
  await w.clock.settle()
  expect(seat(w)!.taken).toBe(undefined)
})

test('the menu\'s key Off: the program is told, and ends with the menu; then only /hb starts it', async ($, on) => {
  const w = await started($, on)
  await prompt($, w, 'My session')
  await hb($, 'options')
  w.say({ t: 'set', id: 'menuKey', i: 4 })
  await w.clock.settle()
  expect([kept(w).menuKey, keys(w).at(-1)!.key, w.ended]).toEqual(['off', '', 0])
  w.say({ t: 'closed', why: 'esc' })
  await w.clock.settle()
  expect(w.ended).toBe(1)
  await prompt($, w, 'My session')
  await w.clock.advance(TICK)
  expect(w.started.length).toBe(1)
  await hb($, '')
  expect([w.started.length, opens(w).length, keys(w).length]).toEqual([2, 2, 2])
})

for (const [why, mode, seed] of [
  ['a Mac with no compiler', { platform: 'macos' }, {}], ['a Linux with no gjs', { platform: 'linux' }, {}], ['a screen reader', { reader: true }, {}], ['the menu beside the chat', {}, { menus: 'chat' }], ['Off', {}, { menuKey: 'off' }],
] as const satisfies readonly (readonly [string, Mode, object])[]) {
  test(`no program is started for the menu\'s key: ${why}`, async ($, on) => {
    const w = await started($, on, mode, { 'options-v1': { ...defaultsFrom({}), v: 3, ...seed }, 'menu-key-v1': { name: 'My session', by: null } })
    await prompt($, w, 'My session')
    await (await bar($))({ born: true })
    await w.clock.advance(TICK * 2)
    expect([w.runs, w.started]).toEqual([[], []])
  })
}

test('a session\'s name, pure: the last one in the end of its file; not one a chat speaks of, nor a line that is cut', () => {
  const said = `${JSON.stringify({ type: 'user', message: { content: titled('In a chat') } })}\n`
  expect([nameIn(''), nameIn(said), nameIn(titled('One') + said + titled('  Two ') + said)]).toEqual(['', '', 'Two'])
  expect([nameIn(titled('One') + titled('Two').slice(0, 40)), nameIn(titled('One').slice(5) + said)]).toEqual(['One', ''])
})
const SYSTEMS: readonly (readonly [string, Mode])[] = [['Windows', {}], ['Linux', GJS_HERE], ['GNOME', GNOME_HERE], ['a Mac', MAC_HERE]]
for (const [where, mode] of SYSTEMS) {
  test(`the menu\'s key on ${where} where Claude Code runs no prompt hook: the first message starts the program, with the name from the session\'s own file`, async ($, on) => {
    const long = `${JSON.stringify({ type: 'user', message: { content: 'x'.repeat(3 * NAME_TAIL) } })}\n`
    const w = await started($, on, { ...mode, file: titled('Older') + long + titled('My session') })
    expect([w.started, w.reads]).toEqual([[], []])
    await promptOnly($, w)
    expect(w.got).toEqual([{ t: 'key', key: 'alt+e', name: 'My session', seen: '', here: true }] as never)
    // (never more than the end of it)
    expect(w.reads).toEqual([[w.mode.file!.length - NAME_TAIL, NAME_TAIL]])
    w.say({ t: 'on', name: 'My session', mine: true })
    w.say({ t: 'key' })
    await w.clock.settle()
    expect([seat(w), opens(w), w.started.length]).toEqual([{ name: 'My session', by: 'over-1' }, ['menu'], 1])
  })
  test(`a message from a phone on ${where}: the session that is not on the screen does not take the key`, async ($, on) => {
    const w = await started($, on, { ...mode, file: titled('My session') }, { 'menu-key-v1': { name: 'Another', by: 'over-2' } })
    await promptOnly($, w, 'bridge')
    // the program looks at the window itself, and is never told that the person is here; a Mac's cannot look
    expect(w.got).toEqual((where === 'a Mac' ? [] : [{ t: 'key', key: 'alt+e', name: 'My session', seen: '' }]) as never)
    if (where !== 'a Mac') w.say({ t: 'on', name: 'Another', mine: false })
    await w.clock.settle()
    expect([seat(w), opens(w)]).toEqual([{ name: 'Another', by: 'over-2' }, []])
  })
}
test('a new session\'s first message starts the program before the session has a name; it is told the name a moment later, and another one after a rename', async ($, on) => {
  const w = await started($, on, { file: '' })
  await promptOnly($, w)
  expect(w.got).toEqual([{ t: 'key', key: 'alt+e', name: '', seen: '', here: true }] as never)
  await w.clock.advance(TICK)
  expect(keys(w).length).toBe(1)
  w.mode.file = titled('Named now')
  await w.clock.advance(TICK)
  expect([keys(w).length, keys(w).at(-1)]).toEqual([2, { t: 'key', key: 'alt+e', name: 'Named now', seen: '' }] as never)
  w.say({ t: 'on', name: 'Named now', mine: true })
  await w.clock.settle()
  w.mode.file += titled('Another name')
  w.say({ t: 'on', name: 'Another name', mine: false })
  await w.clock.advance(TICK)
  expect([keys(w).at(-1)!.name, w.started.length]).toEqual(['Another name', 1])
})
test('the bar comes to the screen: with a name in the session\'s file the program starts at once; with none, as soon as there is one', async ($, on) => {
  const w = await started($, on, { file: '' })
  const ptr = await bar($)
  await ptr({ born: true })
  await w.clock.advance(TICK)
  expect(w.started).toEqual([])
  w.mode.file = titled('My session')
  await w.clock.advance(TICK)
  await told(w, 1)
  // (it is not told that the person is here: it looks at the window itself)
  expect(w.got).toEqual([{ t: 'key', key: 'alt+e', name: 'My session', seen: '' }] as never)
  w.exit()
  await w.clock.settle()
  await ptr({ born: true })
  await told(w, 2)
  expect([w.started.length, keys(w).length]).toEqual([2, 2])
})
test('GNOME with the step done: the bar of a session with no name starts the program too, and it learns the name from the window', async ($, on) => {
  const w = await started($, on, GNOME_HERE)
  const ptr = await bar($)
  await ptr({ born: true })
  await w.clock.settle()
  expect(w.started).toEqual([])
  expect(await hb($, 'status all')).toContain("not waited for here now (this session's name is not known yet)")
  await hb($, 'setup')
  await ptr({ born: true })
  await told(w, 1)
  expect(w.got).toEqual([{ t: 'key', key: 'alt+e', name: '', seen: '' }] as never)
  // back from another new session: it asks again, for the last one that asked has the key
  await ptr({ born: true })
  await w.clock.settle()
  expect(keys(w).length).toBe(2)
  await promptOnly($, w)
  expect(keys(w).at(-1)!.here).toBe(true)
  w.say({ t: 'name', name: 'From the window' })
  w.say({ t: 'on', name: 'From the window', mine: true })
  await w.clock.settle()
  expect(seat(w)).toEqual({ name: 'From the window', by: 'over-1' })
})
test('two sessions: the one on the screen has the key; it goes to the other one with the window', async ($, on) => {
  const w = await started($, on, { ...GNOME_HERE, file: titled('My session') })
  await promptOnly($, w)
  w.say({ t: 'on', name: 'My session', mine: true })
  await w.clock.settle()
  expect(await hb($, 'status all')).toContain('its key: alt+e, for this session')
  // (it has the key: its file is not read any more)
  await w.clock.advance(TICK)
  expect(w.reads.length).toBe(1)
  w.say({ t: 'on', name: 'Another', mine: false })
  await w.clock.settle()
  expect(seat(w)).toEqual({ name: 'Another', by: null })
  expect(await hb($, 'status all')).toContain('its key: alt+e, another session is in front')
  // a message from a phone changes nothing of that
  const sent = keys(w).length
  await w.clock.advance(TICK)
  await promptOnly($, w, 'bridge')
  expect([keys(w).length, seat(w)]).toEqual([sent, { name: 'Another', by: null }])
})

test('the menu\'s key while Claude waits for an answer opens nothing; a program that cannot be made is tried once; one that ends at once, three times', async ($, on) => {
  const w = await started($, on)
  await prompt($, w, 'My session')
  w.mode.waiting = true
  w.say({ t: 'key' })
  await w.clock.settle()
  expect([opens(w), w.opened]).toEqual([[], []])
  delete w.mode.waiting
  // (one that says another session's has the key ends by itself: no failure)
  for (let i = 0; i < 4; i++) { w.store.set('menu-key-v1', { name: 'My session', by: null }); w.say({ t: 'spare' }); await w.clock.settle(); w.exit(); await w.clock.settle(); await w.clock.advance(TICK) }
  expect(w.started.length).toBe(5)
  for (let i = 0; i < 6; i++) { w.store.set('menu-key-v1', { name: 'My session', by: null }); w.exit(); await w.clock.settle(); await w.clock.advance(TICK) }
  expect(w.started.length).toBe(7)
})

test('the menu\'s key where the program cannot be made: tried once, and nothing is said', async ($, on) => {
  const w = await started($, on, { refuses: true })
  await prompt($, w, 'My session')
  await prompt($, w, 'My session')
  await w.clock.advance(TICK)
  expect([w.runs.length, w.started.length, w.notices, w.opened]).toEqual([1, 0, [], []])
})

test('the pointer on the bar says the person is here: the program reads the name from the window, and it is kept', async ($, on) => {
  const w = await started($, on)
  const ptr = await bar($)
  await ptr({ born: true })
  await w.clock.settle()
  expect(w.started).toEqual([])
  await ptr({ hover: 'hearts' })
  await w.clock.settle()
  expect(w.got).toEqual([{ t: 'key', key: 'alt+e', name: '', seen: '', here: true }] as never)
  w.say({ t: 'name', name: 'From the window' })
  w.say({ t: 'on', name: 'From the window', mine: true })
  await w.clock.settle()
  expect(seat(w)).toEqual({ name: 'From the window', by: 'over-1' })
  // the program gone: started again with that name
  w.exit()
  await w.clock.advance(TICK)
  expect([w.started.length, keys(w).at(-1)!.seen]).toEqual([2, 'From the window'])
})
