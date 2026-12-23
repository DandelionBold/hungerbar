// claude plugin test desktop: /hb options as the game's own Options screens
// The picture is the whole page as the game draws it,
// with the values in use; under it the app's own Buttons, one for each of the picture's, in its order and words; a
// press steps the value or opens the page, Done goes back a page; every option of the old pages sits on one game page
// World Options opens from the Game Menu. And the command block's icon animated
// the game's way (its .mcmeta: 4 frames of 10 ticks, blended), locked to the clock, still under Motion Still. Never
// with his game files: our own drawings, made-up frames, and the made-up pack of test/big-pack.ts.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'
import type { On } from 'claude-code'

import * as K from '../hooks/look/kit.js'
import { GAME_PAGE_IDS, GAME_PAGES, gameOptionsPage, gamePageLayout, OPTION_PAGES } from '../hooks/look/screens.js'
import type { GamePage } from '../hooks/look/screens.js'
import { defaultsFrom } from '../hooks/options.ts'
import { pageOf } from '../hooks/screens/options-pane.tsx'
import { bigPack } from './big-pack.ts'

const NOW = Date.UTC(2026, 11, 21, 12, 0, 0)
const HOME = 'C:/u'
const PACK_PATH = `${HOME}/AppData/Local/hungerbar/textures/game.json`

type World = { opened: { id: string }[]; closed: string[]; store: Map<string, unknown>; clock: ReturnType<typeof mock.clock> }
function engine(on: On, seed: Record<string, unknown> = {}, pack: string | null = null): World {
  const w: World = { opened: [], closed: [], store: new Map(Object.entries(seed)), clock: mock.clock(on, { now: NOW }) }
  on('store.get', (_, e) => ({ value: w.store.get(e.key) }))
  on('store.set', (_, e) => {
    w.store.set(e.key, JSON.parse(JSON.stringify(e.value)))
    return { value: undefined }
  })
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [{ kind: 'five_hour', percentUsed: 38, resetsAt: new Date(NOW + 7_200_000).toISOString() }], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 3 }))
  on('session.id', () => ({ value: 'opt-21' }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.325' } as never }))
  on('settings.read', () => ({ value: {} as never }))
  on('agent.list', () => ({ value: [] as never }))
  const isPack = (p: unknown) => pack !== null && String(p).split('\\').join('/') === PACK_PATH
  on('fs.read', (_, e) => {
    if (!isPack(e.path)) throw new Error('ENOENT')
    return { value: pack } as never
  })
  on('fs.exists', (_, e) => ({ value: isPack(e.path) }))
  on('fs.stat', (_, e) => {
    if (!isPack(e.path)) throw new Error('ENOENT')
    return { value: { kind: 'file', size: pack!.length, mtimeMs: NOW - 3_600_000, isLink: false } } as never
  })
  on('fs.list', () => { throw new Error('ENOENT') })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } as never }))
  on('command.register', () => ({ value: { command: 'hb' } as never }))
  on('command.list', () => ({ value: [{ name: 'compact', description: 'Squash the context', source: 'builtin' }, { name: 'clear', description: 'Start fresh', source: 'builtin' }] as never }))
  on('tool.list', () => ({ value: [{ name: 'Bash', description: 'Runs a command.', mcp: false }] }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.open', (_, e) => {
    w.opened.push({ id: e.id })
    return { value: { isPlaced: true } }
  })
  on('ui.panes', () => ({ value: [] as never }))
  on('ui.close', (_, e) => {
    w.closed.push(e.id)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  on('command.run', () => ({}))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  return w
}
async function hb($: Engine, args: string): Promise<string> {
  const r = await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as unknown as Parameters<Engine['command']['run']>[0])
  return r.text ?? ''
}
async function started($: Engine, on: On, seed: Record<string, unknown> = {}, pack: string | null = null): Promise<World> {
  const w = engine(on, seed, pack)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  if (pack) await w.clock.settle()
  return w
}
const pane = (id: 'hb-options' | 'hb-menu', cols = 80) => ({ plugin: 'hungerbar', component: 'Pane', requestId: id, surface: 'desktop', props: { title: id, isFocused: true, bodyColumns: cols, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} } }) as const
type Ui = Pick<Mounted, 'find' | 'findAll'>
const buttons = async (ui: Ui) => (await ui.findAll({ type: 'Button' })).map((b) => b.text)
const texts = async (ui: Ui) => (await ui.findAll({ type: 'Text' })).map((t) => t.text).join('\n')
const label = async (ui: Ui, key: string) => (await ui.find({ key }))?.text ?? ''
const svgOf = async (ui: Ui) => ((await ui.find({ type: 'Svg' }))?.props as { source: string; width: number; height: number } | undefined)
/** Elements and depth of a drawn tree (the app's bounds: 20,000 nodes, 32 deep, 100,000 characters). */
function measure(t: unknown, depth = 1): { nodes: number; depth: number } {
  if (!t || typeof t !== 'object') return { nodes: 0, depth: 0 }
  if (Array.isArray(t)) return t.reduce((a: { nodes: number; depth: number }, k) => { const m = measure(k, depth); return { nodes: a.nodes + m.nodes, depth: Math.max(a.depth, m.depth) } }, { nodes: 0, depth: 0 })
  const n = t as { type?: unknown; props?: { children?: unknown }; children?: unknown }
  let nodes = n.type ? 1 : 0, d = n.type ? depth : 0
  for (const kids of [n.children, n.props?.children]) { const m = measure(kids, depth + 1); nodes += m.nodes; d = Math.max(d, m.depth) }
  return { nodes, depth: d }
}
/** The labels a page's Buttons carry, in the picture's order, for these values (Reset everything and Done last). */
const labelsOf = (page: GamePage, values: Record<string, unknown>) => gamePageLayout(page, values, { pack: false, probeToolRow: false }).buttons.map((b) => b.label)

test('Options as the game\'s screens, pure: every option on one page, the game\'s layout and words, each picture within the size rule', () => {
  // every value row and every button that does something, of every old page, sits on exactly one game page
  const all = new Set<string>()
  for (const rows of Object.values(OPTION_PAGES)) for (const r of rows) if (r.values.length || r.action) all.add(r.key)
  const at = new Map<string, string[]>()
  for (const p of GAME_PAGE_IDS) for (const b of gamePageLayout(p).buttons) if (b.row) at.set(b.row.key, [...(at.get(b.row.key) ?? []), p])
  expect([...all].filter((k) => !at.has(k))).toEqual([])
  expect([...at].filter(([, v]) => v.length > 1)).toEqual([])
  expect(at.size).toBe(all.size)
  // the main page: the game's OptionsScreen (61 px header: the title, then a row 8 apart; two columns 8 apart, rows 24;
  // Reset everything and Done in the footer)
  const m = gamePageLayout('options')
  expect(m.title).toBe('Options')
  expect(m.buttons.map((b) => b.label)).toEqual(['Hide HUD: OFF', 'Online...', 'Skin Customization...', 'Music & Sounds...', 'Video Settings...', 'Controls...', 'Language...', 'Chat Settings...', 'Resource Packs...', 'Accessibility Settings...', 'Telemetry Data...', 'Credits & Attribution...', 'Reset everything', 'Done'])
  const cx = m.W / 2
  expect(m.buttons.slice(0, 2).map((b) => [b.x, b.y, b.w])).toEqual([[cx - 154, 29, 150], [cx + 4, 29, 150]])
  expect(m.buttons.slice(2, 12).map((b) => b.y - m.buttons[2]!.y)).toEqual([0, 0, 24, 24, 48, 48, 72, 72, 96, 96])
  expect(m.buttons.filter((b) => b.kind === 'grey').map((b) => b.label)).toEqual(['Music & Sounds...', 'Telemetry Data...', 'Credits & Attribution...'])
  expect(m.buttons.at(-1)).toMatchObject({ kind: 'done', y: m.H - 27 })
  expect(m.H).toBe(240)
  // a page: the game's OptionsSubScreen (the title in 33 px, rows 25 apart, two of 150 ten apart; Done 200 wide)
  const v = gamePageLayout('video')
  expect(v.title).toBe('Video Settings')
  expect(v.groups.map((g) => g.t)).toEqual(['Display', 'Quality & Performance', 'Preferences'])
  expect(v.buttons.slice(0, 3).map((b) => [b.label, b.x, b.y])).toEqual([['GUI Scale: 2x', cx - 155, 53], ['Band: Compact', cx + 5, 53], ['Place: Band', cx - 155, 78]])
  expect(v.buttons.at(-1)).toMatchObject({ kind: 'done', label: 'Done', x: cx - 100, w: 200, y: v.H - 27 })
  // where Done goes
  expect(Object.fromEntries(GAME_PAGE_IDS.map((p) => [p, GAME_PAGES[p].parent]))).toEqual({ options: null, online: 'options', skin: 'options', video: 'options', controls: 'options', mouse: 'controls', language: 'options', chat: 'options', packs: 'options', access: 'options', worldOptions: 'menu' })
  // an older page id (before the game's pages) reads as the main page
  expect([pageOf('hud'), pageOf('appLook'), pageOf('video'), pageOf(undefined)]).toEqual(['options', 'options', 'video', 'options'])
  // every page's picture: the whole page, under the size rule, ours and with a pack the size of his
  const values = defaultsFrom({}) as unknown as Record<string, unknown>
  try {
    for (const pack of [null, bigPack()]) {
      K.useTextures(pack as never)
      for (const p of GAME_PAGE_IDS) {
        const s = gameOptionsPage(p, 2, { values, facts: { pack: !!pack }, idPrefix: 'hbo-' })
        const L = gamePageLayout(p, values, { pack: !!pack })
        expect(s).toMatch(new RegExp(`^<svg [^>]*width="${L.W * 2}" height="${L.H * 2}"`))
        expect(s.length).toBeLessThan(90_000)
      }
    }
  } finally {
    K.useTextures(null)
  }
})

test('the pane: the whole page as the picture, its buttons under it in its order and words; a press redraws both; Done goes back a page', async ($, on) => {
  const w = await started($, on)
  expect(await hb($, 'options')).toBe('Options opened.')
  const ui = await $.ui.mount(pane('hb-options'))
  const values = () => ({ ...(defaultsFrom({}) as unknown as Record<string, unknown>), ...((w.store.get('options-v1') as Record<string, unknown>) ?? {}) })
  let svg = await svgOf(ui)
  expect(svg?.source).toMatch(/^<svg [^>]*width="660" height="480"/)
  expect(await buttons(ui)).toEqual(labelsOf('options', values()))
  await ui.press({ key: 'opt-video' })
  svg = await svgOf(ui)
  const L = gamePageLayout('video')
  expect(svg?.source).toMatch(new RegExp(`^<svg [^>]*height="${L.H * 2}"`))
  expect(await buttons(ui)).toEqual(labelsOf('video', values()))
  // the headings stand before their buttons, as in the picture
  expect(await texts(ui)).toMatch(/Display[\s\S]*Quality & Performance[\s\S]*Preferences/)
  // a press: the value steps, the Button and the picture show it
  const before = svg!.source
  await ui.press({ key: 'opt-clouds' })
  expect(await label(ui, 'opt-clouds')).toBe('Clouds: OFF')
  expect((w.store.get('options-v1') as { clouds: boolean }).clouds).toBe(false)
  expect((await svgOf(ui))?.source).not.toBe(before)
  expect((await svgOf(ui))?.source).toBe(gameOptionsPage('video', 2, { values: values(), facts: { pack: false, probeToolRow: false }, idPrefix: 'hbo-' }))
  // the Chat look still sets Colours and Veil, beside them on the same page (Game grey too)
  for (let i = 0; i < 3; i++) await ui.press({ key: 'opt-chatLook' })
  expect([await label(ui, 'opt-chatLook'), await label(ui, 'opt-colours'), await label(ui, 'opt-veil')]).toEqual(['Chat look: Game grey', 'Colours: Grey', 'Veil: 100%'])
  // Done: back a page; the main page's Done says the options were saved and closes the pane
  await ui.press({ key: 'opt-done' })
  expect(await buttons(ui)).toEqual(labelsOf('options', values()))
  await ui.press({ key: 'opt-done' })
  expect(w.closed).toContain('hb-options')
  await ui.unmount()
})

test('World Options opens from the Game Menu (26.3\'s place), holds the world\'s rows, and its Done goes back to the Game Menu', async ($, on) => {
  const w = await started($, on)
  await hb($, '')
  const ui = await $.ui.mount(pane('hb-menu'))
  await ui.press({ key: 'menu-world' })
  expect(await buttons(ui)).toEqual(['Sky time: My clock', 'Moon: Follows week', 'Tree: From the seed', 'Bed: ON', 'Mobs: ON', 'Sign: ON', 'Terrain: ON', 'Phantoms: Side', 'Flowers: ON', 'Joke builds: ON', 'Special days: ON', 'Done'])
  expect((await svgOf(ui))?.source.length).toBeLessThan(100_000)
  await ui.press({ key: 'opt-skyTime' })
  expect(await label(ui, 'opt-skyTime')).toBe('Sky time: Session')
  expect((w.store.get('options-v1') as { skyTime: string }).skyTime).toBe('session')
  expect(await texts(ui)).toMatch(/Done goes back to the Game Menu/)
  await ui.press({ key: 'opt-done' })
  expect(await buttons(ui)).toContain('Back to Game')
  // Options... in the Game Menu: its main page's Done comes back to the Game Menu too
  await ui.press({ key: 'menu-options' })
  expect(await label(ui, 'opt-online')).toBe('Online...')
  await ui.press({ key: 'opt-done' })
  expect(await buttons(ui)).toContain('World Options...')
  await ui.unmount()
})

test('the pane keeps the app\'s bounds (nodes, depth, characters) on its longest pages, with a pack the size of his', async ($, on) => {
  await started($, on, {}, JSON.stringify(bigPack()))
  await hb($, 'options')
  const ui = await $.ui.mount(pane('hb-options', 120))
  for (const key of ['opt-video', 'opt-packs']) {
    await ui.press({ key })
    const src = (await svgOf(ui))?.source ?? ''
    expect(src.length).toBeGreaterThan(20_000)
    const tree = await ui.drawn()
    const m = measure(tree)
    const chars = JSON.stringify(tree).length
    expect(m.nodes).toBeLessThan(400)
    expect(m.depth).toBeLessThan(12)
    expect(chars).toBeLessThan(100_000)
    console.log(`options pane ${key}: ${m.nodes} nodes, ${m.depth} deep, ${chars} characters (picture ${src.length})`)
    await ui.press({ key: 'opt-done' })
  }
  await ui.unmount()
})

// ---------- the command block, the game's way ----------
/** A made-up animated item: frame 0 and three more of one colour each (no game picture). */
const frame = (c: string) => ({ pal: [c], rows: ['00', '00'] })
const animPack = (interpolate = true, bad = false) => ({ v: 2, source: { label: 'made up' }, sprites: { 'item.command': { w: 2, h: 2, pal: ['#ff0000ff'], rows: ['00', '00'], anim: { frametime: 10, interpolate, frames: [frame('#00ff00ff'), bad ? { pal: ['#0000ffff'], rows: ['00'] } : frame('#0000ffff'), frame('#ffffffff')] } } } })
const drawn = (pack: unknown, clock: [number, boolean] | null) => {
  K.useTextures(pack as never)
  try {
    const d = new K.Defs('t')
    if (clock) K.withClock(clock[0], clock[1], () => K.item(d, 'command'))
    else K.item(d, 'command')
    return d.toString()
  } finally {
    K.useTextures(null)
  }
}

test('the command block, the game\'s way: its 4 frames of 10 ticks blended over 2 s, locked to the clock; Still, no clock or a damaged frame: frame 0', () => {
  const s = drawn(animPack(), [1250, true])
  // frame 0, then frames 1 to 3 and frame 0 again, each fading in over the one before during its own half second
  expect(s.match(/class="t-af4b\d"/g)).toEqual(['class="t-af4b1"', 'class="t-af4b2"', 'class="t-af4b3"', 'class="t-af4b4"'])
  expect(s).toContain('@keyframes t-af4b1{0%{opacity:0}25%,100%{opacity:1}}')
  expect(s).toContain('@keyframes t-af4b2{0%,25%{opacity:0}50%,100%{opacity:1}}')
  expect(s).toContain('@keyframes t-af4b3{0%,50%{opacity:0}75%,100%{opacity:1}}')
  expect(s).toContain('@keyframes t-af4b4{0%,75%{opacity:0}100%{opacity:1}}')
  expect(s).toContain('.t-af4b1{opacity:0;animation:t-af4b1 2s linear infinite both}')
  expect(s).toContain('<g class="t-af4b4" style="animation-delay:-1.25s"><use href="#t-it0-command"/></g>')
  expect(s).toContain('@media (prefers-reduced-motion:reduce){[class^="t-af"]{animation:none!important}}')
  // locked to the clock: a picture drawn 2 s later is at the same place in the loop, 0.5 s later half a second on
  expect(drawn(animPack(), [3250, true]).match(/animation-delay:-[\d.]+s/g)?.[0]).toBe('animation-delay:-1.25s')
  expect(drawn(animPack(), [1750, true]).match(/animation-delay:-[\d.]+s/g)?.[0]).toBe('animation-delay:-1.75s')
  // not blended: each frame shows at its own start, frame 0 at the loop's
  const st = drawn(animPack(false), [0, true])
  expect(st.match(/class="t-af4s\d"/g)).toEqual(['class="t-af4s1"', 'class="t-af4s2"', 'class="t-af4s3"'])
  expect(st).toContain('@keyframes t-af4s2{0%,49.999%{opacity:0}50%,100%{opacity:1}}')
  // Still, no clock, a damaged frame: frame 0 alone, as before
  for (const t of [drawn(animPack(), [1250, false]), drawn(animPack(), null), drawn(animPack(true, true), [1250, true])]) {
    expect(t).not.toContain('t-af')
    expect(t).toContain('<g id="t-it-command" transform="translate(7 7)"><path stroke="#ff0000"')
  }
})

test('in the panes: the Inventory\'s command block moves with a pack whose command block has frames; under Motion Still it holds frame 0', async ($, on) => {
  const pack = bigPack() as unknown as { sprites: Record<string, { w: number; h: number; pal: string[]; rows: string[]; anim?: unknown }> }
  const c = pack.sprites['item.command']!
  c.anim = { frametime: 10, interpolate: true, frames: [1, 2, 3].map((k) => ({ pal: c.pal.map((p, i) => (i === 0 ? ['#204060ff', '#406080ff', '#6080a0ff'][k - 1]! : p)), rows: c.rows })) }
  const w = await started($, on, {}, JSON.stringify(pack))
  await hb($, 'inventory')
  const ui = await $.ui.mount(pane('hb-menu', 100))
  await ui.press({ key: 'inv-creative' })
  const moving = (await svgOf(ui))?.source ?? ''
  // (the test's clock is a whole loop: the delay is 0 there)
  expect(moving).toMatch(/class="hbi-cr-af4b1" style="animation-delay:-?[\d.]+s"/)
  expect(moving.length).toBeLessThan(100_000)
  // Motion Still (Accessibility Settings: Lively, Gentle, Still): the same picture, frame 0 only
  await ui.press({ key: 'inv-done' })
  await ui.press({ key: 'menu-options' })
  await ui.press({ key: 'opt-access' })
  await ui.press({ key: 'opt-motion' })
  await ui.press({ key: 'opt-motion' })
  expect((w.store.get('options-v1') as { motion: string }).motion).toBe('still')
  await hb($, 'inventory')
  // (the Inventory may open at the view it was left on)
  if (await ui.find({ key: 'inv-creative' })) await ui.press({ key: 'inv-creative' })
  const still = (await svgOf(ui))?.source ?? ''
  expect(still).toContain('hbi-cr-it-command')
  expect(still).not.toContain('-af4b')
  await ui.unmount()
})
