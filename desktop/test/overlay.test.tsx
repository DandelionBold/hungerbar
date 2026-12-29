// claude plugin test desktop: the menu over the window (hooks/overlay.ts), its program played by this test: what it is
// told, what a press, a slider and Reset everything make of the options, that it goes before a question of Claude's, and
// that the panes open wherever it cannot run. The program itself (tools/overlay, C#) is not run here.
// The played program is overlay-world.ts; the menu's key has its own file (overlay-key.test.tsx).
import { expect, test } from 'claude-code/testing'
import type { Mounted } from 'claude-code/testing'
import { gameFolder } from '../hooks/screens/options-pane.tsx'
import type { Engine } from 'claude-code/testing'

import * as K from '../hooks/look/kit.js'
import { gamePageLayout } from '../hooks/look/screens.js'
import { daysOpen, defaultsFrom, OPTION_KEYS, rowOf, setOption } from '../hooks/options.ts'
import type { Options } from '../hooks/options.ts'
import { LOOKS, lookNow, OPTIONS_AT, OVERLAY_PAGES, overlayLook, overlayMore, overlaySections, OVERLAY_PICTURES, OVERLAY_SPRITES } from '../hooks/overlay-pages.ts'
import { creditsText, LINKS, rollLines } from '../hooks/credits.ts'
import { GAME_MENU } from '../hooks/overlay-game.ts'
import { hudSvg } from '../hooks/look/hud.js'
import { lookOptions } from '../hooks/options.ts'
import { bagRows, houseRows, screenOf, SCREEN_PAGES } from '../hooks/overlay-screens.ts'
import { hotbarPlan, isItem, steveOrder } from '../hooks/look/items.js'
import { PRESETS } from '../hooks/screens/house-design.ts'
import { ADDON, addonFiles, listWith, shellVersion } from '../hooks/overlay-gnome.ts'
import { compileArgv, macArgv, OVERLAY_SOURCES, takeLines } from '../hooks/overlay-run.ts'
import { closes, DIR, GJS_HERE, GNOME_HERE, hb, kept, last, lastPage, MAC_HERE, NOW, opens, row, started, value } from './overlay-world.ts'
import type { Mode, World } from './overlay-world.ts'

test('the pages, pure: every option is on a page once, under a plain name with one short sentence, with the option\'s own values', () => {
  const o = defaultsFrom({}), facts = { pack: false, probeToolRow: false, overlay: true }
  const pages = overlaySections(o, facts)
  expect(pages.map((p) => p.id)).toEqual([...OVERLAY_PAGES])
  // (the menu's own screens go between the home page and the options)
  expect(pages.map((p) => p.order)).toEqual(pages.map((_, i) => (i ? OPTIONS_AT + i - 1 : 0)))
  const rows = pages.flatMap((p) => p.rows)
  const off = ['hidden'] // (its row is the home page's own)
  for (const key of OPTION_KEYS.filter((k) => rowOf(k) && !off.includes(k))) expect([key, pages.slice(1).flatMap((p) => p.rows).filter((r) => r.id === key).length]).toEqual([key, 1])
  expect(rows.some((r) => r.id === 'hidden')).toBe(true)
  for (const r of rows.filter((x) => x.values && x.id !== 'hidden')) {
    expect([r.id, r.values!.length]).toEqual([r.id, rowOf(r.id)!.values.length])
    expect([r.id, r.at! >= 0 && r.at! < r.values!.length, !!r.say, r.name.length <= 30, r.say!.length <= 75]).toEqual([r.id, true, true, true, true])
    // the words a person reads are not the game's ("Online...", "Veil"), nor ON and OFF in capitals
    expect([r.id, /\.\.\.$/.test(r.name) || r.values!.includes('ON')]).toEqual([r.id, false])
  }
  // a row that cannot be used says why, in words, on the row
  expect(row(pages.find((p) => p.id === 'pictures')!, 'texHearts').why).toBe('Get the pictures from your game first')
})

test('the game\'s own menu, pure: every option is on one of its pages, once; every button leads somewhere, and a row on it exists', () => {
  const o = defaultsFrom({}), pages = overlaySections(o, { pack: true, probeToolRow: false, overlay: true })
  const rows = pages.flatMap((p) => p.rows), all = GAME_MENU.flatMap((p) => [...(p.top ?? []), ...p.items, ...(p.foot ? [p.foot] : [])])
  const ids = all.flatMap((i) => ('id' in i ? [i.id] : []))
  for (const key of OPTION_KEYS.filter((k) => rowOf(k))) expect([key, ids.filter((i) => i === key).length]).toEqual([key, 1])
  for (const id of ids) expect([id, rows.some((r) => r.id === id)]).toEqual([id, true])
  for (const i of all) if ('card' in i) { const [of, card] = i.card.split('.'); expect([i.card, !!rows.find((r) => r.id === of)?.cards?.some((c) => c.id === card)]).toEqual([i.card, true]) }
  const known = new Set<string>(['back', ...GAME_MENU.map((p) => p.id), ...SCREEN_PAGES])
  for (const i of all) if ('go' in i) expect([i.go, known.has(i.go)]).toEqual([i.go, true])
  // every page can be reached from the Game Menu, and each has its page in the other look
  const seen = new Set<string>(), walk = (id: string): void => { if (seen.has(id)) return; seen.add(id); for (const i of GAME_MENU.find((p) => p.id === id)?.items ?? []) if ('go' in i && i.go !== 'back') walk(i.go) }
  walk('menu')
  expect([...GAME_MENU.map((p) => p.id), ...SCREEN_PAGES].filter((id) => !seen.has(id))).toEqual([])
  for (const p of GAME_MENU) expect([p.id, (OVERLAY_PAGES as readonly string[]).includes(p.side)]).toEqual([p.id, true])
})

test('special days, pure: only the one whose time it is can be started; the others wait, shut, and the New Year show is gone when its days are over', () => {
  const at = (...d: [number, number, number, number]) => daysOpen(new Date(...d).getTime())
  expect([at(2026, 11, 23, 23), at(2026, 11, 24, 0), at(2026, 11, 27, 1), at(2027, 0, 1, 23), at(2027, 0, 2, 0), at(2027, 0, 8, 23), at(2027, 0, 9, 0)]).toEqual([
    { christmas: false, newyear: false }, { christmas: true, newyear: true }, { christmas: true, newyear: true }, { christmas: true, newyear: true }, { christmas: true, newyear: false }, { christmas: true, newyear: false }, { christmas: false, newyear: false },
  ])
  const pages = (days: { christmas: boolean; newyear: boolean }, show: 'new year' | null = null) => overlaySections(defaultsFrom({}), { pack: true, probeToolRow: false, overlay: true }, { days, show })
  const cards = (days: { christmas: boolean; newyear: boolean }, show: 'new year' | null = null) => pages(days, show).flatMap((p) => p.rows).find((r) => r.id === 'day')!.cards!.map((c) => [c.name, !!c.off, c.say])
  const tiles = (days: { christmas: boolean; newyear: boolean }, show: 'new year' | null = null) => row(pages(days, show)[0]!, 'open').cards!.map((c) => c.id)
  const now = 'About a minute, over your own world, then it goes by itself'
  expect(cards({ christmas: true, newyear: false })).toEqual([['Show me Christmas', false, now], ['New Year: 31 December', true, 'It comes by itself on 31 December']])
  expect(cards({ christmas: false, newyear: false })).toEqual([['Christmas: 24 December', true, 'It comes by itself on 24 December'], ['New Year: 31 December', true, 'It comes by itself on 31 December']])
  expect([tiles({ christmas: true, newyear: true }).includes('show'), tiles({ christmas: true, newyear: false }).includes('show')]).toEqual([true, false])
  // (one that runs can be stopped on any day)
  expect([cards({ christmas: false, newyear: false }, 'new year')[1], tiles({ christmas: false, newyear: false }, 'new year').includes('show')]).toEqual([['Stop it', false, ''], true])
  // Credits is the Game Menu's last button, under the New Year show
  expect(GAME_MENU[0]!.items.slice(-2).map((i) => ('card' in i ? i.card : 'go' in i ? i.go : ''))).toEqual(['open.show', 'credits'])
})

test('the credits, pure: his name, his mail, the code and his links; the same in text', () => {
  const page = overlaySections(defaultsFrom({}), { pack: false, probeToolRow: false, overlay: true }, undefined, 'Hungerbar 9.9.9').find((p) => p.id === 'credits')!
  expect(page.say).toBe('Made by Kamal Nady (DandelionBold)')
  expect(LINKS.map((l) => l.url)).toEqual(['https://kamalnady.com', 'mailto:me@kamalnady.com', 'https://github.com/DandelionBold', 'https://www.linkedin.com/in/kamal-nady/', 'https://www.tiktok.com/@dandelionbold_dev', 'https://links.kamalnady.me', 'https://github.com/DandelionBold/hungerbar', 'https://github.com/DandelionBold/hungerbar/issues'])
  for (const l of LINKS) expect([l.id, row(page, l.id).url]).toEqual([l.id, l.url])
  const roll = rollLines('Hungerbar 9.9.9').map((l) => l.t ?? '')
  for (const t of ['HUNGERBAR', 'Version 9.9.9', 'Kamal Nady', 'kamalnady.com', 'me@kamalnady.com', 'github.com/DandelionBold/hungerbar']) expect([t, roll.includes(t)]).toEqual([t, true])
  const text = creditsText('9.9.9')
  for (const l of LINKS) expect(text.includes(l.url.replace('mailto:', ''))).toBe(true)
  expect(text.includes('Email: me@kamalnady.com')).toBe(true)
  expect(/not an official Minecraft product/.test(text)).toBe(true)
})

test('Bar glass: 40% draws the bar as it was, another value only changes how dark it is, 0% leaves nothing of ours behind the hearts', () => {
  const view = { five: { left: 62, resetMs: NOW + 3_600_000, resetLabel: '21:40', day: 'day' }, week: { left: 71, resetLabel: 'Wed' }, model: { name: 'Opus 5.6', tier: 'Diamond', numeral: 'V' }, prompts: 3, moths: [] }
  const svg = (barGlass: number) => hudSvg(view as never, { ...lookOptions({ ...defaultsFrom({}), barGlass } as Options, { width: 760, now: NOW }), ground: 'clear' } as never).source
  const wash = (s: string) => /<rect class="[^"]*-cw"[^>]*fill-opacity="([\d.]+)"/.exec(s)?.[1] ?? null
  expect(lookOptions(defaultsFrom({}), { width: 760, now: NOW })).not.toHaveProperty('wash')
  expect([40, 0, 10, 100].map((n) => wash(svg(n)))).toEqual(['0.4', null, '0.1', '1'])
  expect(svg(10).replace('fill-opacity="0.1"', 'fill-opacity="0.4"')).toBe(svg(40))
})

test('the looks, pure: the defaults are the first one, each is seen when it is on, and each sets the same options', () => {
  let o = defaultsFrom({})
  expect(lookNow(o)).toBe(0)
  const keys = Object.keys(LOOKS[0]!.set).sort()
  LOOKS.forEach((l, i) => {
    expect(Object.keys(l.set).sort()).toEqual(keys)
    o = Object.entries(l.set).reduce((n, [k, v]) => setOption(n, k, v, { overlay: true }), o)
    expect([l.id, lookNow(o)]).toEqual([l.id, i])
  })
})

test('the look, pure: without a pack every part and picture the menu needs is our own drawing, and every letter of every page is there', () => {
  K.useTextures(null as never)
  const pages = overlaySections(defaultsFrom({}), { overlay: true }), look = overlayLook(pages)
  // (the shade behind the menu and its lists, and the tabs, the program draws itself where the pack has none)
  for (const name of [...OVERLAY_SPRITES.filter((n) => /^widget\.(button|slider|scroller)|^menu\./.test(n) && !/Background$/.test(n)), ...OVERLAY_PICTURES]) expect([name, !!look.sprites[name]]).toEqual([name, true])
  for (const p of pages) for (const r of p.rows) for (const c of [r.name, r.say, r.why, r.button, r.ask, ...(r.values ?? [])].join('')) expect([c, c in look.font]).toEqual([c, true])
})

test('the compiler\'s line and the program\'s lines, pure', () => {
  const argv = compileArgv('C:\\W\\csc.exe', 'C:/a b/tools/overlay', 'C:/c d/x.exe')
  expect(argv[0]).toBe('C:\\W\\csc.exe')
  expect(argv).toContain('/out:C:\\c d\\x.exe')
  // (a path with forward slashes is read wrongly by this compiler)
  expect(argv.slice(1).filter((a) => a.slice(1).includes('/'))).toEqual([])
  expect(argv.slice(-OVERLAY_SOURCES.length)).toEqual(OVERLAY_SOURCES.map((f) => `C:\\a b\\tools\\overlay\\${f}`))
  expect(takeLines('{"t":"slide","id":"a","step":1}\n{"t":"slide","id":"a","step":2}\nnot ours\n{"t":"undo"}\n{"t":"sh')).toEqual({ lines: [{ t: 'slide', id: 'a', step: 2 }, { t: 'undo' }], rest: '{"t":"sh' })
})

test('/hb opens the Game Menu over the window: the program is made once, told the look and every page, and no pane opens', async ($, on) => {
  const w = await started($, on)
  expect(w.started).toEqual([]) // nothing runs before it is asked for
  expect(await hb($, '')).toBe('Game Menu opened.')
  expect(w.runs.length).toBe(1)
  expect(w.started.length).toBe(1)
  expect(w.started[0]![0]!.split('\\').join('/').startsWith(DIR)).toBe(true)
  expect(w.started[0]!.length).toBe(1)
  expect(w.got[0]!.t).toBe('look')
  // every page is in one menu: the options, and the house, the inventory, the statistics and the status page
  expect([...new Set(w.got.filter((m) => m.t === 'section').map((m) => m.id))].sort()).toEqual([...OVERLAY_PAGES, ...SCREEN_PAGES].sort())
  expect(opens(w)).toEqual(['menu'])
  // where each row is in the game's own look, and that it is the look in use
  expect(w.got.filter((m) => m.t === 'game').length).toBe(1)
  expect(w.got.filter((m) => m.t === 'style').map((m) => m.game)).toEqual([true])
  expect(w.opened).toEqual([])
  // closed and opened again: the same program, and nothing is sent twice
  w.say({ t: 'closed', why: 'esc' })
  await w.clock.settle()
  const before = w.got.length
  expect(await hb($, 'options')).toBe('Options opened.')
  expect(w.started.length).toBe(1)
  expect(w.runs.length).toBe(1)
  expect(w.got.slice(before).map((m) => m.t)).toEqual(['last', 'open'])
  expect(w.opened).toEqual([])
})

test('a press sets that value, keeps it and sends the page back with the change in words; a slider sets its step; leaving says it is saved', async ($, on) => {
  const w = await started($, on)
  await hb($, 'options')
  expect(value(lastPage(w, 'hud'), 'size')).toBe('Small')
  expect(last(w)).toEqual({ t: 'last', text: '', undo: false } as never)
  w.say({ t: 'set', id: 'size', i: 1 })
  await w.clock.settle()
  expect(kept(w).size).toBe(3)
  expect(value(lastPage(w, 'hud'), 'size')).toBe('Big')
  expect(last(w)).toEqual({ t: 'last', text: 'Size: Big', undo: true } as never)
  w.say({ t: 'set', id: 'clouds', i: row(lastPage(w, 'world'), 'clouds').off })
  await w.clock.settle()
  expect(kept(w).clouds).toBe(false)
  expect(last(w).text).toBe('Clouds: Off')
  const veil = row(lastPage(w, 'chat'), 'veil')
  expect(veil.k).toBe('slide')
  w.say({ t: 'slide', id: 'veil', step: 3 })
  await w.clock.settle()
  expect(value(lastPage(w, 'chat'), 'veil')).toBe(veil.values![3])
  // a name that is no option, or a value it does not have, changes nothing
  const now = JSON.stringify(kept(w)), words = last(w).text
  for (const m of [{ id: 'nothing', i: 1 }, { id: 'size', i: 9 }, { id: 'size', i: -1 }, { id: 'texHearts', i: 1 }]) w.say({ t: 'set', ...m })
  await w.clock.settle()
  expect(JSON.stringify(kept(w))).toBe(now)
  expect(last(w).text).toBe(words)
  expect(w.notices).toEqual([])
  w.say({ t: 'closed', why: 'esc' })
  await w.clock.settle()
  expect(w.notices).toEqual(['Options saved'])
  expect(await hb($, 'status all')).toContain('menu over the window: shown')
})

test('Undo takes back one change at a time, a whole look and a whole drag too, and still can after the menu was closed', async ($, on) => {
  const w = await started($, on)
  await hb($, '')
  const at0 = JSON.stringify(lastPage(w, 'chat')), home0 = row(lastPage(w, 'home'), 'looks').at
  w.say({ t: 'act', id: 'looks.bars' })
  await w.clock.settle()
  expect(kept(w).backdrop).toBe('off')
  expect(row(lastPage(w, 'home'), 'looks').at).toBe(2)
  for (const step of [1, 2, 4]) { w.say({ t: 'slide', id: 'veil', step }); await w.clock.settle() }
  w.say({ t: 'closed', why: 'outside' })
  await w.clock.settle()
  await hb($, '')
  expect(last(w).undo).toBe(true)
  w.say({ t: 'undo' })
  await w.clock.settle()
  expect(JSON.stringify(lastPage(w, 'chat'))).toBe(at0)
  expect(last(w).text).toBe('Look: Only the bar')
  w.say({ t: 'undo' })
  await w.clock.settle()
  expect(row(lastPage(w, 'home'), 'looks').at).toBe(home0)
  expect(kept(w).backdrop).toBe('world')
  expect(last(w)).toEqual({ t: 'last', text: '', undo: false } as never)
  // nothing left to take back
  w.say({ t: 'undo' })
  await w.clock.settle()
  expect(kept(w).backdrop).toBe('world')
})

test('Reset everything puts every option back, and Undo brings them back again', async ($, on) => {
  const w = await started($, on)
  await hb($, 'options')
  w.say({ t: 'set', id: 'size', i: 1 })
  w.say({ t: 'set', id: 'skyTime', i: 3 })
  await w.clock.settle()
  w.say({ t: 'act', id: 'resetAll' })
  await w.clock.settle()
  expect([kept(w).size, value(lastPage(w, 'world'), 'skyTime')]).toEqual([2, 'Real time'])
  expect(last(w).text).toBe('Everything reset')
  w.say({ t: 'undo' })
  await w.clock.settle()
  expect([kept(w).size, value(lastPage(w, 'world'), 'skyTime')]).toEqual([3, 'Sunset'])
})

test('Menu: Side List is the other look, at once and for the next time, and each opens at its own first page', async ($, on) => {
  const w = await started($, on)
  await hb($, '')
  w.say({ t: 'set', id: 'menuStyle', i: 1 })
  await w.clock.settle()
  expect([kept(w).menuStyle, w.got.filter((m) => m.t === 'style').at(-1)!.game]).toEqual(['side', false])
  w.say({ t: 'closed', why: 'esc' })
  await w.clock.settle()
  await hb($, 'options')
  expect(opens(w).at(-1)).toBe('home')
  w.say({ t: 'set', id: 'menuStyle', i: 0 })
  await w.clock.settle()
  w.say({ t: 'closed', why: 'esc' })
  await w.clock.settle()
  await hb($, 'options')
  expect([w.got.filter((m) => m.t === 'style').at(-1)!.game, opens(w).at(-1), w.started.length]).toEqual([true, 'options', 1])
})

test('/hb credits opens the credits; in text, with every link, where the menu cannot be over the window', async ($, on) => {
  const w = await started($, on)
  expect(await hb($, 'credits')).toBe('Credits opened.')
  expect(opens(w)).toEqual(['credits'])
  expect(w.opened).toEqual([])
})

test('/hb credits without the menu over the window: the text', async ($, on) => {
  const w = await started($, on, { platform: 'macos' })
  const said = await hb($, 'credits')
  for (const l of LINKS) expect(said.includes(l.url.replace('mailto:', ''))).toBe(true)
  expect(w.opened).toEqual([])
})

test('the panel\'s side is kept for the next time', async ($, on) => {
  const w = await started($, on)
  await hb($, '')
  expect(w.got.filter((m) => m.t === 'open').at(-1)!.right).toBe(false)
  w.say({ t: 'side', right: true })
  w.say({ t: 'closed', why: 'esc' })
  await w.clock.settle()
  await hb($, '')
  expect(w.got.filter((m) => m.t === 'open').at(-1)!.right).toBe(true)
})

test('Show Hungerbar hides the band and brings it back', async ($, on) => {
  const w = await started($, on)
  await hb($, '')
  w.say({ t: 'set', id: 'hidden', i: 1 })
  await w.clock.settle()
  expect([kept(w).hidden, last(w).text]).toEqual([true, 'Show Hungerbar: Off'])
  w.say({ t: 'undo' })
  await w.clock.settle()
  expect(kept(w).hidden).toBe(false)
})

test('the house, the inventory, the statistics and the status page are pages of the menu: each command opens it there, and no pane opens', async ($, on) => {
  const w = await started($, on)
  for (const [args, id, said] of [['house', 'house', 'House designer opened.'], ['inventory', 'inventory', 'Inventory opened.'], ['stats', 'statistics', 'Statistics opened.'], ['debug', 'status', 'Debug opened.']] as const) {
    expect(await hb($, args)).toBe(said)
    expect([args, opens(w).at(-1), lastPage(w, id).rows.length > 1]).toEqual([args, id, true])
    w.say({ t: 'closed', why: 'esc' })
    await w.clock.settle()
  }
  expect(w.opened).toEqual([])
  expect(w.started.length).toBe(1)
  // the home page's cards go to them inside the menu: no line to the mod is needed, and none shuts the menu
  const cards = row(lastPage(w, 'home'), 'open').cards!
  expect(cards.slice(0, 3).map((c) => [c.go, c.shut])).toEqual([['house', undefined], ['inventory', undefined], ['statistics', undefined]])
})

test('where the menu cannot be over the window, the same commands open the panes', async ($, on) => {
  const w = await started($, on, { platform: 'macos' })
  for (const [args, pane] of [['house', 'hb-house'], ['inventory', 'hb-menu'], ['stats', 'hb-menu'], ['debug', 'hb-menu']] as const) {
    await hb($, args)
    expect([args, w.opened.at(-1)]).toEqual([args, pane])
  }
})

test('the house page: a stroke of the mouse is kept as the drawing, a ready-made house too, Undo takes each back, and Build it here gives it to Steve', async ($, on) => {
  const w = await started($, on)
  await hb($, 'house')
  const design = () => row(lastPage(w, 'house'), 'house').design
  const first = design()
  const mine = 'ppppppp/.lpppl./.pgpgp./.ppDpp./.lpdpl.'
  w.say({ t: 'house', rows: mine })
  await w.clock.settle()
  expect(design()).toBe(mine)
  expect(last(w)).toEqual({ t: 'last', text: 'You drew on the house', undo: true } as never)
  w.say({ t: 'act', id: 'houses.tower' })
  await w.clock.settle()
  expect(design()).toBe(PRESETS.find((p) => p.name === 'Tower')!.rows.join('/'))
  // rows that are no house change nothing
  w.say({ t: 'house', rows: 'xx/yy' })
  await w.clock.settle()
  expect(last(w).text).toBe('Started from: Tower')
  w.say({ t: 'undo' })
  await w.clock.settle()
  expect(design()).toBe(mine)
  w.say({ t: 'act', id: 'house.here' })
  await w.clock.settle()
  expect((w.store.get('house@over-1') as { rows: string[] }).rows.join('/')).toBe(mine)
  // built is built: Undo does not go behind it
  expect(last(w).undo).toBe(false)
  expect(first).not.toBe(mine)
})

test('a house drawn and left without building: it is kept, and a line says so', async ($, on) => {
  const w = await started($, on)
  await hb($, 'house')
  w.say({ t: 'house', rows: 'ppppppp/.lpppl./.pgpgp./.ppDpp./.lpdpl.' })
  w.say({ t: 'closed', why: 'esc' })
  await w.clock.settle()
  expect(w.notices).toEqual(['Steve waits for you'])
})

test('the inventory page: a thing put in a hotbar slot, a slot kept empty, Steve picks again, and Undo', async ($, on) => {
  const w = await started($, on)
  await hb($, 'inventory')
  const slot = (i: number) => row(lastPage(w, 'inventory'), 'inv').hot![i]!
  w.say({ t: 'act', id: 'slot.4.empty' })
  await w.clock.settle()
  expect([slot(4).id ?? null, slot(4).pin, last(w).text]).toEqual([null, true, 'Hotbar slot 5: kept empty'])
  w.say({ t: 'undo' })
  await w.clock.settle()
  expect(slot(4).pin).toBe(undefined)
  w.say({ t: 'act', id: 'slot.2.put', item: 'spyglass' })
  await w.clock.settle()
  expect((kept(w) as { hotbar?: { k: string | null; pin: boolean }[] }).hotbar![2]).toEqual({ k: 'spyglass', pin: true })
  w.say({ t: 'act', id: 'slot.9.empty' })
  w.say({ t: 'act', id: 'slot.2.put', item: 'nothing' })
  await w.clock.settle()
  expect((kept(w) as { hotbar?: { k: string | null; pin: boolean }[] }).hotbar![2]!.k).toBe('spyglass')
  w.say({ t: 'act', id: 'hotbar.first' })
  await w.clock.settle()
  expect(slot(2).pin).toBe(undefined)
})

test('without the game\'s pictures every thing Steve can have, and every block of the house, has our own drawing', () => {
  K.useTextures(null as never)
  const ids = [...new Set(['wood', 'gold', 'diamond'].flatMap((t) => ['', 'Birch', 'Spruce', 'Cherry', 'Acacia'].flatMap((w) => steveOrder(t, w.toLowerCase() || null))))].filter((id) => isItem(id))
  const items = Object.fromEntries(ids.map((id) => [id, 1])), plan = hotbarPlan(null, items, 'gold', null)
  const bag = screenOf('inventory', 2, bagRows({ inv: { items } as never, plan, stacks: ids.map((id) => ({ id, n: 1 })), effects: [], lists: { commands: [], tools: [], skills: [], kinds: {}, agentTypes: [] } as never }))
  const house = screenOf('house', 1, houseRows({ rows: [...PRESETS[1]!.rows], home: null, wood: null, start: { rows: [...PRESETS[1]!.rows], saved: true }, have: null, said: null }))
  const pics = new Set<string>()
  for (const s of [bag, house]) for (const r of s.rows) for (const n of [...(r.slots ?? []).map((x) => x.pic), ...(r.hot ?? []).map((x) => x.pic), ...Object.values(r.tiles ?? {})]) if (n) pics.add(n)
  expect(pics.size).toBeGreaterThan(20)
  const got = overlayMore([bag, house], new Set())!.sprites, look = overlayLook([]).sprites
  expect([...pics].filter((n) => !got[n] && !look[n])).toEqual([])
})

test('the pictures from the game: the folder typed in the menu is read, and the answer is said there', async ($, on) => {
  const w = await started($, on)
  await hb($, 'options')
  expect(row(lastPage(w, 'pictures'), 'importTextures').text).toBe('%APPDATA%\\.minecraft')
  w.say({ t: 'act', id: 'importTextures', text: 'C:/no/such/folder' })
  await w.clock.settle()
  const toasts = w.got.filter((m) => m.t === 'toast').map((m) => m.title)
  expect(toasts).toEqual(['One moment', 'That did not work'])
  expect(w.opened).toEqual([])
})

test('Show me Christmas: over the person\'s own world, stopped from the same button', async ($, on) => {
  const w = await started($, on)
  await hb($, 'options')
  const names = () => row(lastPage(w, 'world'), 'day').cards!.map((c) => c.name)
  expect(names()).toEqual(['Show me Christmas', 'Show me New Year'])
  w.say({ t: 'act', id: 'day.christmas' })
  await w.clock.settle()
  expect(await hb($, 'status')).toContain('demo: christmas')
  expect(names()).toEqual(['Stop it', 'Show me New Year'])
  w.say({ t: 'act', id: 'day.christmas' })
  await w.clock.settle()
  expect(await hb($, 'status')).not.toContain('demo:')
})

test('the New Year show starts at a press, can be stopped from the menu, and ends by itself', async ($, on) => {
  const w = await started($, on)
  const cards = () => row(lastPage(w, 'home'), 'open').cards!.map((c) => c.name)
  await hb($, '')
  expect(cards()[3]).toBe('New Year show')
  w.say({ t: 'act', id: 'open.show' })
  await w.clock.settle()
  expect(await hb($, 'status')).toContain('demo: new year countdown')
  expect(cards()[3]).toBe('Stop the show')
  w.say({ t: 'act', id: 'open.show' })
  await w.clock.settle()
  expect(await hb($, 'status')).not.toContain('demo:')
  w.say({ t: 'act', id: 'open.show' })
  await w.clock.settle()
  await w.clock.advance(76_000)
  expect(await hb($, 'status')).not.toContain('demo:')
})

for (const [what, ask] of [
  ['a permission request', ($: Engine) => $.classic.PermissionRequest({ tool_name: 'Bash', tool_input: {} } as never)],
  ['its question tool', ($: Engine) => $.tool.call({ tool: 'AskUserQuestion', questions: [] } as never)],
  ['the session waiting for the person', ($: Engine) => $.session.state({ status: 'waiting', waitingFor: 'input needed' } as never)],
] as const) {
  test(`Claude asks the person something (${what}): the menu is told to close at once`, async ($, on) => {
    const w = await started($, on)
    await hb($, '')
    expect(closes(w)).toBe(0)
    await ask($)
    expect(closes(w)).toBe(1)
    await w.clock.settle()
    expect(w.opened).toEqual([])
  })
}

test('a question in a session beside this one closes this menu too, within a second', async ($, on) => {
  const w = await started($, on)
  await hb($, '')
  await w.clock.settle()
  expect(typeof w.store.get('menu-open-v1')).toBe('number')
  w.store.set('menu-asked-v1', w.clock.now() + 1) // the other session's mod writes this
  await w.clock.advance(1_100)
  expect(closes(w)).toBe(1)
  expect(w.store.has('menu-open-v1')).toBe(false)
})

for (const [why, mode] of [
  ['a Mac with no compiler', { platform: 'macos' }], ['a Linux with no gjs', { platform: 'linux' }], ['another system', { platform: 'freebsd' }], ['a screen reader', { reader: true }], ['a question waits', { waiting: true }],
  ['no compiler', { noCompiler: true }], ['the compiler refuses', { refuses: true }], ['the program may not start', { blocked: true }],
  ['the program finds no window', { fails: 'the app\'s window was not found' }],
] as const satisfies readonly (readonly [string, Mode])[]) {
  test(`the pane opens as before, with the same words: ${why}`, async ($, on) => {
    const w = await started($, on, mode)
    expect(await hb($, '')).toBe('Game Menu opened.')
    expect(await hb($, 'options')).toBe('Options opened.')
    expect(w.opened).toEqual(['hb-menu', 'hb-options'])
    // what cannot work on this PC is tried once only
    expect(w.runs.length).toBeLessThanOrEqual(1)
  })
}

test('Open this menu: beside the chat opens the panes and starts nothing; the pane\'s row says when over the window cannot be', async ($, on) => {
  const w = await started($, on)
  await hb($, 'options')
  expect(value(lastPage(w, 'more'), 'menus')).toBe('Over the window')
  w.say({ t: 'set', id: 'menus', i: 1 })
  w.say({ t: 'closed', why: 'esc' })
  await w.clock.settle()
  expect(kept(w).menus).toBe('chat')
  await hb($, '')
  expect(w.opened).toEqual(['hb-menu'])
  const label = (facts: object) => gamePageLayout('controls', defaultsFrom({}), facts).buttons.find((b) => b.id === 'menus')!.label
  // (elsewhere it is the app's own whole window: the choice stands on every system)
  expect(label({ overlay: false })).toBe('Menus: Over the window')
})

// ---------- the other systems' own programs ----------
const ends = (argv: readonly string[]) => argv.map((a) => a.split('\\').join('/').replace(/^.*\/tools\//, 'tools/').replace(/^.*\/overlay\/[0-9a-f]{16}\//, 'made/'))
test('Linux: the menu over the window is run by the desktop\'s own JavaScript, nothing made', async ($, on) => {
  const w = await started($, on, GJS_HERE)
  await hb($, '')
  expect([w.runs, w.started.map(ends), w.opened]).toEqual([[], [['/usr/bin/gjs', 'tools/menu/linux.js']], []])
  expect(opens(w).length).toBe(1)
})
test('a Mac: its program is made once by Apple\'s compiler, then started with the menu\'s file', async ($, on) => {
  const w = await started($, on, MAC_HERE)
  await hb($, '')
  const made = w.runs.filter((r) => r[0] === '/usr/bin/clang')
  expect(made.length).toBe(1)
  expect(ends(made[0]!).slice(0, -1)).toEqual(macArgv('tools/menu/mac.m', '').slice(0, -1))
  expect([w.started.map(ends), w.opened]).toEqual([[['made/hungerbar-menu', 'tools/menu/menu.js']], []])
})
test('a Mac that keeps the picked key says once which one it is, and the Controls page says it too', async ($, on) => {
  const w = await started($, on, MAC_HERE)
  await hb($, 'options')
  for (let i = 0; i < 2; i++) { w.say({ t: 'instead', key: 'ctrl+alt+e' }); await w.clock.settle() }
  expect(w.notices.filter((n) => n === 'Control+Option+E opens the menu').length).toBe(1)
  expect(lastPage(w, 'more').rows.find((r) => r.id === 'menuKey')!.say).toBe('This Mac gives it with Control too: Control+Option+E')
})
test('GNOME: the one step is told once, stands under the key, and its button writes the extension and turns it on', async ($, on) => {
  const w = await started($, on, { ...GJS_HERE, answers: { 'gnome-shell --version': 'GNOME Shell 46.0\n', 'gsettings get': "['ding@rastersoft.com']\n", 'gsettings set': '' } })
  await hb($, 'options')
  for (let i = 0; i < 2; i++) { w.say({ t: 'eyes', kind: 'none', addon: true }); await w.clock.settle() }
  expect(w.notices.filter((n) => n === 'One step for the menu\'s key').length).toBe(1)
  w.say({ t: 'set', id: 'numbers', i: 1 })
  await w.clock.settle()
  expect(lastPage(w, 'more').rows.find((r) => r.id === 'menuAddon')!.button).toBe('Set up')
  w.say({ t: 'act', id: 'menuAddon' })
  await w.clock.settle()
  expect([...w.files.keys()].filter((f) => f.includes(ADDON)).map((f) => f.split('/').pop()).sort()).toEqual(['extension.js', 'metadata.json'])
  expect(w.runs.at(-1)).toEqual(['gsettings', 'set', 'org.gnome.shell', 'enabled-extensions', `['ding@rastersoft.com', '${ADDON}']`])
  expect(w.got.filter((l) => l.t === 'toast').at(-1)).toEqual({ t: 'toast', title: 'Almost there', text: 'Log out and in once' })
})
/** The words on the game menu's button for the extension, and on the side list's; undefined where there is none. */
const setUp = (w: World) => {
  const game = w.got.filter((m) => m.t === 'game').at(-1) as unknown as { pages: { id: string; items?: { id?: string; label?: string }[] }[] }
  return [game.pages.find((p) => p.id === 'controls')!.items!.find((i) => i.id === 'menuAddon')?.label, lastPage(w, 'more').rows.find((r) => r.id === 'menuAddon')?.button]
}
for (const [when, eyes] of [['as the program starts', 'start'], ['while the menu opens', 'opening'], ['with the menu open', undefined]] as const) {
  test(`GNOME: the button of that step is in the menu that opens first: the program says it ${when}`, async ($, on) => {
    const w = await started($, on, { ...GJS_HERE, ...(eyes ? { eyes } : {}) })
    await hb($, '')
    // (long after the pages were sent again, which comes right behind the opening)
    if (!eyes) { await w.clock.settle(); w.say({ t: 'eyes', kind: 'none', addon: true }) }
    await w.clock.settle()
    expect(setUp(w)).toEqual(['Set Up Alt+E...', 'Set up'])
    expect(opens(w).length).toBe(1)
  })
}
const addonHere = (w: World) => [...w.files.keys()].filter((f) => f.includes(ADDON)).map((f) => f.split('/').pop()).sort()
const listNow = (w: World) => w.runs.filter((r) => r[1] === 'set').map((r) => r.at(-1))
test('GNOME: once it is in, its button says Remove, the menu asks first, and a press takes it all out', async ($, on) => {
  const w = await started($, on, GNOME_HERE)
  await hb($, 'setup')
  expect(addonHere(w)).toEqual(['extension.js', 'metadata.json'])
  await hb($, '')
  w.say({ t: 'eyes', kind: 'gnome', addon: false })
  await w.clock.settle()
  expect(setUp(w)).toEqual(['Remove Alt+E...', 'Take it out...'])
  // (the program asks this before it says "act")
  expect(row(lastPage(w, 'more'), 'menuAddon').ask).toMatch(/^Take the GNOME extension out\?/)
  w.say({ t: 'act', id: 'menuAddon' })
  await w.clock.settle()
  expect([addonHere(w), listNow(w).at(-1)]).toEqual([[], "['ding@rastersoft.com']"])
  expect(w.got.filter((l) => l.t === 'toast').at(-1)).toEqual({ t: 'toast', title: 'Taken out', text: 'Log out and in once' })
  // the words follow at once, in the open menu
  expect(setUp(w)).toEqual(['Set Up Alt+E...', 'Set up'])
})
test('GNOME: beside the chat the Controls page has the button too: one press sets it up, and taking it out asks for a second', async ($, on) => {
  const w = await started($, on, { ...GNOME_HERE, eyes: 'start' }, { 'options-v1': { ...defaultsFrom({}), menuStyle: 'game' } })
  await hb($, '')
  await w.clock.settle()
  const pane = { plugin: 'hungerbar', component: 'Pane', requestId: 'hb-options', surface: 'desktop', props: { title: 'hb-options', isFocused: true, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} } } as const
  const ui: Pick<Mounted, 'find' | 'findAll' | 'press' | 'unmount'> = await $.ui.mount(pane)
  const text = async () => (await ui.findAll({ type: 'Text' })).map((x) => x.text).join('\n')
  const button = async () => (await ui.find({ key: 'opt-menuAddon' }))?.text
  await ui.press({ key: 'opt-controls' })
  expect(await button()).toBe('Set Up Alt+E...')
  await ui.press({ key: 'opt-menuAddon' })
  expect([addonHere(w), listNow(w).length, /Almost there: Log out and in once/.test(await text())]).toEqual([['extension.js', 'metadata.json'], 1, true])
  // after the next login GNOME has it: an open pane shows the other words by itself
  w.say({ t: 'eyes', kind: 'gnome', addon: false })
  await w.clock.settle()
  await ui.press({ key: 'opt-done' })
  await ui.press({ key: 'opt-controls' })
  expect(await button()).toBe('Remove Alt+E...')
  await ui.press({ key: 'opt-menuAddon' })
  expect([addonHere(w).length, listNow(w).length, /Press it again to take the GNOME extension out/.test(await text())]).toEqual([2, 1, true])
  await ui.press({ key: 'opt-menuAddon' })
  expect([addonHere(w), listNow(w).at(-1), await button()]).toEqual([[], "['ding@rastersoft.com']", 'Set Up Alt+E...'])
  await ui.unmount()
})
test('/hb setup does the step wherever the menu opens, and says what is missing or that nothing is asked for', async ($, on) => {
  const w = await started($, on, GNOME_HERE)
  expect(await hb($, 'setup')).toMatch(/^hb: almost there\. Log out of your computer and in once/)
  expect([addonHere(w), listNow(w)]).toEqual([['extension.js', 'metadata.json'], [`['ding@rastersoft.com', '${ADDON}']`]])
  expect(await hb($, 'setup remove')).toMatch(/extension is out/)
  expect([addonHere(w), listNow(w).at(-1)]).toEqual([[], "['ding@rastersoft.com']"])
  expect(await hb($, 'setup now')).toBe('hb: /hb setup, or /hb setup remove')
  expect(await hb($, 'help')).toMatch(/\/hb setup {2}Ubuntu/)
})
for (const [where, mode, says] of [
  ['Windows', {}, /^hb: nothing to set up here\. \/hb opens the menu/],
  ['KDE', { ...GJS_HERE, desktop: 'KDE' }, /^hb: nothing to set up here\. Only GNOME/],
  ['a GNOME without gjs', { ...GNOME_HERE, has: [] }, /sudo apt install gjs gir1\.2-gtk-3\.0\)\. Then type \/hb setup again\.$/],
] as const) {
  test(`/hb setup on ${where} changes nothing and says why`, async ($, on) => {
    const w = await started($, on, mode as Mode)
    expect(await hb($, 'setup')).toMatch(says)
    expect([addonHere(w), listNow(w)]).toEqual([[], []])
  })
}
test('the extension is written as this GNOME wants it, and its list keeps the others', () => {
  expect([shellVersion('GNOME Shell 42.9'), shellVersion('GNOME Shell 49.1'), shellVersion('?')]).toEqual([42, 49, 0])
  const old = addonFiles('BODY', 44)['extension.js'], now = addonFiles('BODY', 45)['extension.js']
  expect([old.includes('imports.ui.main'), old.includes('function init()'), /^import /m.test(old)]).toEqual([true, true, false])
  expect([now.includes("from 'gi://Meta'"), now.includes('export default class'), now.includes('imports.')]).toEqual([true, true, false])
  expect(JSON.parse(addonFiles('', 49)['metadata.json'])['shell-version']).toEqual(['49'])
  expect([listWith('@as []', true), listWith(`['a', '${ADDON}']`, true), listWith(`['${ADDON}']`, false), listWith("['a']", false)]).toEqual([`['${ADDON}']`, `['a', '${ADDON}']`, '@as []', "['a']"])
})

// ---------- where its program cannot be: the app's own whole window ----------
for (const [why, mode, store, full] of [
  ['macOS', { platform: 'macos' }, {}, true], ['Linux', { platform: 'linux' }, {}, true], ['a Windows with no compiler', { noCompiler: true }, {}, true],
  ['Linux, the menu beside the chat', { platform: 'linux' }, { menus: 'chat' }, false], ['Windows, the menu beside the chat', {}, { menus: 'chat' }, false],
  ['Windows with a screen reader', { reader: true }, {}, false],
] as const satisfies readonly (readonly [string, Mode, object, boolean])[]) {
  test(`the menus ${full ? 'ask the app for its whole window' : 'open beside the chat'}: ${why}`, async ($, on) => {
    const w = await started($, on, mode, { 'options-v1': { ...defaultsFrom({}), ...store } })
    for (const [args, id] of [['', 'hb-menu'], ['options', 'hb-options'], ['house', 'hb-house']] as const) {
      await hb($, args)
      expect([args, w.seats.at(-1)]).toEqual([args, { id, focus: true, closeOnEscape: true, ...(full ? { placement: 'full' } : {}) }])
    }
  })
}

test('the menu in the whole window stands in the middle, its rows together; beside the chat it is as wide as its pane', async ($, on) => {
  await started($, on, { platform: 'linux' })
  const at = (placement: 'full' | 'dock', bodyColumns: number) => $.ui.mount({ plugin: 'hungerbar', component: 'Pane', requestId: 'hb-menu', surface: 'desktop', props: { title: 'Game Menu', isFocused: true, bodyColumns, placement, scroll: { offset: 0, bodyRows: 60 }, view: {} } } as never)
  const seen = async (placement: 'full' | 'dock', bodyColumns: number) => {
    const m = await at(placement, bodyColumns)
    const widths = (await m.findAll({ type: 'Box' })).map((b) => (b.props as { width?: unknown }).width).filter((x) => x !== undefined)
    const buttons = (await m.findAll({ type: 'Button' })).map((b) => b.text)
    await m.unmount()
    return { widths, buttons }
  }
  const full = await seen('full', 240), dock = await seen('dock', 240)
  expect([full.widths, dock.widths, (await seen('full', 90)).widths]).toEqual([[110], [], [90]])
  expect(full.buttons.length).toBeGreaterThan(5)
  expect(full.buttons).toEqual(dock.buttons)
})

test('the folder field shows where the game is on this system', () => {
  expect(['windows', 'macos', 'linux'].map((s) => gameFolder(s))).toEqual(['C:\\Users\\you\\AppData\\Roaming\\.minecraft', '~/Library/Application Support/minecraft', '~/.minecraft'])
})

test('a program that says nothing holds the command a moment only, then the pane opens and the program is ended', async ($, on) => {
  const w = await started($, on, { silent: true })
  const run = hb($, '')
  await w.clock.advance(1_600)
  expect(await run).toBe('Game Menu opens in a moment (the first time takes a little longer).')
  expect(w.opened).toEqual([])
  await w.clock.advance(15_000)
  expect(w.opened).toEqual(['hb-menu'])
  expect(w.ended).toBe(1)
})

test('the program ends while the menu is open: the pane takes its place; ended while closed, nothing opens and the next /hb starts it again', async ($, on) => {
  const w = await started($, on)
  await hb($, 'options')
  w.say({ t: 'go', page: 'hud' })
  w.exit()
  await w.clock.settle()
  expect(w.opened).toEqual(['hb-options'])
  await hb($, '')
  expect(w.started.length).toBe(2)
  w.say({ t: 'closed', why: 'esc' })
  w.exit()
  await w.clock.settle()
  expect(w.opened).toEqual(['hb-options'])
  await hb($, '')
  expect(w.started.length).toBe(3)
  expect(w.runs.length).toBe(1)
})

test('the model\'s own /hb never opens a menu over the window', async ($, on) => {
  const w = await started($, on)
  await $.tool.call({ tool: 'mcp__hungerbar__hb', args: '' } as never)
  expect(w.started).toEqual([])
  expect(w.opened).toEqual(['hb-menu'])
})

