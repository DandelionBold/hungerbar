// claude plugin test desktop: the house designer pane (a click
// in the band can never reach a grid). /hb house opens it beside the chat; its text answer stays for the terminal, the
// model's hb tool and a pane the app did not place. The pane: the loom borrowed as its picture (the design with his
// blocks, what this session built solid, the picked square lit), the squares as 35 Buttons (narrow: rows and columns),
// the old designer's blocks and presets, the switch "only blocks he holds" (way A), and This session only, Make default,
// Use the default here and Clear through /hb house's own storage and rules. Never with his game files: the made-up pack
// of test/big-pack.ts stands for his.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'
import type { On } from 'claude-code'

import * as K from '../hooks/look/kit.js'
import { COTTAGE, houseCode, houseOrder, resetHouseCache, resetWorlds } from '../hooks/house.ts'
import { INV0, resetInvCache, withItem } from '../hooks/inventory.ts'
import { BLOCKS, builtCells, designerPicture, designName, PRESETS, paintRows, usesOf } from '../hooks/screens/house-design.ts'
import { heldOf, lackOf, plainSaid } from '../hooks/screens/house-pane.tsx'
import { bigPack, bigPackText } from './big-pack.ts'

const NOW = Date.UTC(2026, 11, 20, 12, 0, 0)
const HOME = 'C:/u'
const TOWER = ['..ccc..', '..cgc..', '..ccc..', '..cDc..', '..cdc..']

type World = { opened: { id: string; focus?: boolean; closeOnEscape?: boolean }[]; closed: string[]; store: Map<string, unknown>; clock: ReturnType<typeof mock.clock> }
/** Where the mod reads his imported pack (here, the made-up one: no game picture). */
const PACK_PATH = `${HOME}/AppData/Local/hungerbar/textures/game.json`

/** One session's engine on desktop or the terminal: the store in memory, the session's id and folder, the panes; with
 *  `pack`, that text as his imported pack's file. */
function engine(on: On, session: string, seed: Record<string, unknown> = {}, pack: string | null = null): World {
  const w: World = { opened: [], closed: [], store: new Map(Object.entries(seed)), clock: mock.clock(on, { now: NOW }) }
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
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [{ kind: 'five_hour', percentUsed: 38, resetsAt: new Date(NOW + 7_200_000).toISOString() }], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 3 }))
  on('session.id', () => ({ value: session }))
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
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.open', (_, e) => {
    w.opened.push({ id: e.id, ...(e.focus ? { focus: true } : {}), ...(e.closeOnEscape ? { closeOnEscape: true } : {}) })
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
/** A process of its own: the house's, the inventory's and the worlds' memory start empty. */
const fresh = () => { resetHouseCache(); resetInvCache(); resetWorlds() }

async function hb($: Engine, args: string): Promise<string> {
  const r = await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as unknown as Parameters<Engine['command']['run']>[0])
  return r.text ?? ''
}
async function started($: Engine, on: On, session: string, seed: Record<string, unknown> = {}, pack: string | null = null): Promise<World> {
  fresh()
  const w = engine(on, session, seed, pack)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  // (the pack read and worked out, as after a start in the app)
  if (pack) await w.clock.settle()
  return w
}
const pane = (cols = 80) => ({ plugin: 'hungerbar', component: 'Pane', requestId: 'hb-house', surface: 'desktop', props: { title: 'House', isFocused: true, bodyColumns: cols, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} } }) as const
type Ui = Pick<Mounted, 'find' | 'findAll'>
const buttons = async (ui: Ui) => (await ui.findAll({ type: 'Button' })).map((b) => b.text)
const texts = async (ui: Ui) => (await ui.findAll({ type: 'Text' })).map((t) => t.text).join('\n')
const source = async (ui: Ui) => ((await ui.find({ type: 'Svg' }))?.props as { source: string } | undefined)?.source ?? ''
/** A session's record as stored ('house@<session>'). */
const rec = (w: World, s: string) => w.store.get('house@' + s) as { rows: string[] | null; built: number; own: boolean } | undefined
/** Elements, depth and characters of a drawn tree (the app's bounds: 20,000 nodes, 32 deep, 100,000 characters). */
function measure(t: unknown, depth = 1): { nodes: number; depth: number } {
  if (!t || typeof t !== 'object') return { nodes: 0, depth: 0 }
  if (Array.isArray(t)) return t.reduce((a: { nodes: number; depth: number }, k) => { const m = measure(k, depth); return { nodes: a.nodes + m.nodes, depth: Math.max(a.depth, m.depth) } }, { nodes: 0, depth: 0 })
  const n = t as { type?: unknown; props?: { children?: unknown }; children?: unknown }
  let nodes = n.type ? 1 : 0, d = n.type ? depth : 0
  for (const kids of [n.children, n.props?.children]) { const m = measure(kids, depth + 1); nodes += m.nodes; d = Math.max(d, m.depth) }
  return { nodes, depth: d }
}

test('designer, pure: the old designer\'s blocks and presets with four more, a door two blocks high, what a design takes, what is built, the loom\'s picture within the size rule', () => {
  // the old designer's list and presets, in its order
  expect(BLOCKS.map((b) => b.k).join('')).toBe('.psbhlctrnwgd')
  expect(PRESETS.map((p) => p.name)).toEqual(['Starter hut', 'Cottage', 'Stone house', 'Tower', 'Cherry hut', 'Desert hut', 'Brick shop', 'Snow hut', 'Empty'])
  expect(PRESETS[1]!.rows).toEqual(COTTAGE)
  // a door: its top comes with it; never in the top row; painting over either half clears it
  expect(paintRows(COTTAGE, 0, 3, 'd')).toBeNull()
  expect(paintRows(COTTAGE, 2, 1, 'd')).toEqual(['..lll..', '.Dpppl.', '.dgpgp.', '.ppDpp.', '.lpdpl.'])
  expect(paintRows(COTTAGE, 3, 3, 'p')).toEqual(['..lll..', '.lpppl.', '.pgpgp.', '.ppppp.', '.lp.pl.'])
  expect(paintRows(COTTAGE, 4, 3, '.')).toEqual(['..lll..', '.lpppl.', '.pgpgp.', '.pp.pp.', '.lp.pl.'])
  expect(paintRows(COTTAGE, 2, 2, 'x')).toBeNull()
  expect(usesOf(COTTAGE)).toEqual({ l: 7, p: 12, g: 2, d: 1 })
  expect(designName(COTTAGE)).toBe('the Cottage')
  expect(designName(TOWER)).toBe('the Tower')
  expect(designName(['c......', '.......', '.......', '.......', '.......'])).toBe('your own design')
  // built: the first blocks in building order where the design keeps them (the door's top with its bottom)
  const b = builtCells({ rows: [...COTTAGE], built: 4, free: 0 }, COTTAGE)
  expect(b[4]).toEqual([false, true, true, true, true, false, false])
  expect(b[3]![3]).toBe(true)
  expect(builtCells({ rows: [...COTTAGE], built: 4, free: 0 }, TOWER)[4]).toEqual([false, false, false, false, false, false, false])
  // /hb house's answers as the pane's lines: no codes
  expect(plainSaid('house: this session builds the default, the Cottage (v1:..lll../.lpppl./.pgpgp./.ppDpp./.lpdpl.), from its first block')).toBe('This session builds the default, the Cottage, from its first block.')
  expect(plainSaid('house: v1:c.c.c.c/ccccccc/c.....c/c..d..c/ccccccc is the default')).toBe('That design is the default.')
  // way A: what he has (his items, and what his house gives back when it comes down: glass nothing)
  const inv = withItem(withItem(INV0, 'planks', 3), 'glass', 1)
  const have = heldOf(inv, { rows: [...COTTAGE], built: 6, free: 0 })
  expect(have.p).toBe(3 + 3)
  expect(have.l).toBe(2)
  expect(have.d).toBe(1)
  expect(have.g).toBe(1)
  expect(lackOf(COTTAGE, have)).toBe('5 Oak Log, 6 Oak Planks, 1 Glass')
  expect(lackOf(['.......', '.......', '.......', '.......', 'ppp.g..'], have)).toBeNull()
  // the picture: the loom's parts, the picked square lit, the plan pale; ours and with a pack the size of his
  const o = { rows: COTTAGE, built: b, at: [2, 2] as [number, number], list: BLOCKS.map((x) => x.k), idPrefix: 'hbh-' }
  const ours = designerPicture(2, o)
  expect(ours).toMatch(/^<svg[^>]* width="368" height="360"/)
  expect(ours).toContain('id="hbh-hd-lcs"')
  expect(ours).toContain('id="hbh-hd-fade-p"')
  // the picked square: the loom's selected dark round it, placed once
  expect(ours).toContain('id="hbh-hd-pick"')
  expect(ours.match(/href="#hbh-hd-pick"/g)?.length).toBe(1)
  expect(designerPicture(2, { ...o, at: null })).not.toContain('hd-pick')
  expect(ours.length).toBeLessThan(40_000)
  K.useTextures(bigPack() as never)
  try {
    const game = designerPicture(2, o)
    expect(game).toContain('x-tile.planks')
    expect(game).toContain('x-tile.doorBottom')
    expect(game).toContain('id="hbh-hd-pick"')
    expect(game.length).toBeLessThan(60_000)
    // way A: only what he holds in the list
    const few = designerPicture(2, { ...o, list: ['.', 'p', 'g'] })
    expect(few).not.toContain('x-tile.bricks')
  } finally {
    K.useTextures(null)
  }
})

test('designer: /hb house opens the pane beside the chat; a square picked, then a block paints it; This session only keeps it for this session through /hb house', async ($, on) => {
  const w = await started($, on, 'hd-a')
  expect(await hb($, 'house')).toBe('House designer opened beside the chat.')
  expect(w.opened.find((p) => p.id === 'hb-house')).toEqual({ id: 'hb-house', focus: true, closeOnEscape: true })
  const ui = await $.ui.mount(pane(80))
  // a new session: the Cottage, nothing built, no default saved
  expect(await texts(ui)).toMatch(/This session builds the Cottage: 0 of 22 blocks built/)
  expect(await texts(ui)).toMatch(/New sessions start from the Cottage \(no default saved yet\)/)
  const all = await buttons(ui)
  expect(all.filter((t) => t === 'Log').length).toBe(7)
  // (the list names the blocks as his world builds them; this oak world builds every planks as oak, so one Oak Planks)
  expect(all.filter((t) => /Planks$/.test(t))).toEqual(['Oak Planks'])
  expect(all).toEqual(expect.arrayContaining(['Air (clear)', 'Oak Planks', 'Oak Door', 'Starter hut', 'Cottage', 'Stone house', 'Tower', 'Empty', 'Only blocks he holds: Off', 'This session only', 'Make default', 'Use the default here', 'Clear', 'Done']))
  expect((await ui.findAll({ type: 'Button' })).filter((x) => /^hd-sq-/.test(String(x.key ?? ''))).length).toBe(35)
  // a block first: it asks for a square
  await ui.press({ key: 'hd-blk-g' })
  expect(await texts(ui)).toMatch(/Press a square first, then a block\./)
  // row 3, column 4 (the Cottage's planks between its windows): picked, lit in the picture, then glass
  const before = await source(ui)
  await ui.press({ key: 'hd-sq-2-3' })
  expect(await texts(ui)).toMatch(/Square: row 3, column 4, Oak Planks\. Press a block to paint it\./)
  expect(await source(ui)).not.toBe(before)
  await ui.press({ key: 'hd-blk-g' })
  expect(await texts(ui)).toMatch(/Row 3, column 4: Glass\./)
  expect(await texts(ui)).toMatch(/Your changes are not kept yet/)
  expect((await ui.find({ key: 'hd-sq-2-3' }))?.text).toBe('Glass')
  // nothing stored until a save
  expect(rec(w, 'hd-a')).toBeUndefined()
  await ui.press({ key: 'hd-here' })
  expect(rec(w, 'hd-a')).toEqual({ rows: ['..lll..', '.lpppl.', '.pgggp.', '.ppDpp.', '.lpdpl.'], built: 0, free: 0, own: true })
  expect(await texts(ui)).toMatch(/Steve will build it here, 22 blocks, one for each edit Claude makes\./)
  expect(await texts(ui)).not.toMatch(/not kept yet/)
  expect(await texts(ui)).toMatch(/This session builds your own design: 0 of 22 blocks built/)
  // a door cannot go in the top row
  await ui.press({ key: 'hd-sq-0-0' })
  await ui.press({ key: 'hd-blk-d' })
  expect(await texts(ui)).toMatch(/A door is two blocks high/)
  // the text answer still says it all
  expect(await hb($, 'house off')).toMatch(/^house: none in this session/)
  await ui.press({ key: 'hd-done' })
  expect(w.closed).toEqual(['hb-house'])
  await ui.unmount()
})

test('designer: Make default saves the default only; a session that placed blocks keeps its house, Use the default here builds it (what he built comes back), Clear leaves none', async ($, on) => {
  // this session placed 5 blocks of the Cottage (it follows no default of its own choice)
  const w = await started($, on, 'hd-b', { 'house@hd-b': { rows: [...COTTAGE], built: 5, free: 0, own: false } })
  await hb($, 'house')
  const ui = await $.ui.mount(pane(80))
  expect(await texts(ui)).toMatch(/This session builds the Cottage: 5 of 22 blocks built/)
  // the built blocks solid, the rest pale
  expect(await source(ui)).toContain('fade-p')
  await ui.press({ key: 'hd-preset-tower' })
  expect(await texts(ui)).toMatch(/The Tower, 14 blocks\. Press This session only or Make default to keep it\./)
  await ui.press({ key: 'hd-default' })
  expect(w.store.get('house-default')).toEqual({ rows: TOWER })
  expect(rec(w, 'hd-b')).toMatchObject({ rows: [...COTTAGE], built: 5 })
  expect(await texts(ui)).toMatch(/That design is the default|The Tower|is the default; new sessions start from it/)
  expect(await texts(ui)).toMatch(/this session keeps its own house \(5 of 22 blocks built\)/)
  expect(await texts(ui)).toMatch(/New sessions start from the Tower\./)
  // the design stays in the pane and is kept (it is the default), so no warning
  expect(await texts(ui)).not.toMatch(/not kept yet/)
  // Use the default here: the Tower from its first block; his 5 blocks come down and back to him
  await ui.press({ key: 'hd-use-default' })
  expect(rec(w, 'hd-b')).toMatchObject({ rows: TOWER, built: 0, own: false })
  expect(await texts(ui)).toMatch(/This session builds the default, the Tower|this session builds the default/i)
  expect(await texts(ui)).toMatch(/Steve took down what he built and has it back: /)
  const inv = w.store.get('inv@hd-b') as { items: Record<string, number> }
  expect(inv.items.log).toBeGreaterThanOrEqual(2)
  expect(await texts(ui)).toMatch(/This session builds the Tower: 0 of 14 blocks built/)
  // Clear: no house here
  await ui.press({ key: 'hd-clear' })
  expect(rec(w, 'hd-b')).toMatchObject({ rows: null })
  expect(await texts(ui)).toMatch(/This session has no house \(Clear\)/)
  await ui.unmount()
})

test('designer: a session that placed no block takes a new default at once; /hb house default <code> is the text way', async ($, on) => {
  const w = await started($, on, 'hd-c')
  expect(await hb($, `house default ${houseCode(TOWER)}`)).toMatch(/^house: v1:\.\.ccc\.\.[^ ]* is the default; new sessions start from it, and sessions that placed no block yet take it now; this session takes it now$/)
  expect(w.store.get('house-default')).toEqual({ rows: TOWER })
  expect(rec(w, 'hd-c')).toBeUndefined()
  await hb($, 'house')
  const ui = await $.ui.mount(pane(80))
  expect(await texts(ui)).toMatch(/This session builds the Tower: 0 of 14 blocks built/)
  // Make default from the pane: the Cottage again, taken here at once
  await ui.press({ key: 'hd-preset-cottage' })
  await ui.press({ key: 'hd-default' })
  expect(await texts(ui)).toMatch(/this session takes it now/)
  expect(await texts(ui)).toMatch(/This session builds the Cottage: 0 of 22 blocks built/)
  expect(await hb($, 'house default nonsense')).toMatch(/^house: that is not a house code/)
  await ui.unmount()
})

test('designer, way A: Only blocks he holds lists what he has with how many, and refuses a block or a preset he lacks', async ($, on) => {
  const inv = withItem(withItem(INV0, 'planks', 3), 'glass', 1)
  const w = await started($, on, 'hd-d', { 'inv@hd-d': JSON.parse(JSON.stringify(inv)) })
  await hb($, 'house')
  const ui = await $.ui.mount(pane(80))
  await ui.press({ key: 'hd-held' })
  const list = await buttons(ui)
  expect(list).toContain('Only blocks he holds: On')
  expect(list).toEqual(expect.arrayContaining(['Air (clear)', 'Oak Planks (3)', 'Glass (1)']))
  expect(list).not.toContain('Bricks')
  expect(list.some((t) => /^Oak Log/.test(t))).toBe(false)
  // the Cottage takes more than he has
  await ui.press({ key: 'hd-preset-cottage' })
  expect(await texts(ui)).toMatch(/Only blocks he holds is on: the Cottage takes 7 Oak Log, 9 Oak Planks, 1 Oak Door, 1 Glass more than he has\./)
  await ui.press({ key: 'hd-preset-empty' })
  for (const c of [0, 1, 2]) {
    await ui.press({ key: `hd-sq-4-${c}` })
    await ui.press({ key: 'hd-blk-p' })
  }
  await ui.press({ key: 'hd-sq-4-3' })
  await ui.press({ key: 'hd-blk-p' })
  expect(await texts(ui)).toMatch(/he has 3 Oak Planks, and the design would take 4\./)
  await ui.press({ key: 'hd-blk-g' })
  await ui.press({ key: 'hd-here' })
  expect(rec(w, 'hd-d')).toMatchObject({ rows: ['.......', '.......', '.......', '.......', 'pppg...'], own: true })
  // off again: every block
  await ui.press({ key: 'hd-held' })
  expect(await buttons(ui)).toContain('Bricks')
  await ui.unmount()
})

test('designer: a narrow pane picks the square with 7 column and 5 row Buttons', async ($, on) => {
  const w = await started($, on, 'hd-e')
  await hb($, 'house')
  const narrow = await $.ui.mount(pane(50))
  expect((await narrow.findAll({ type: 'Button' })).filter((x) => /^hd-sq-/.test(String(x.key ?? ''))).length).toBe(0)
  await narrow.press({ key: 'hd-col-1' })
  await narrow.press({ key: 'hd-rowb-3' })
  expect(await texts(narrow)).toMatch(/Square: row 2, column 2, Oak Planks\./)
  await narrow.press({ key: 'hd-blk-w' })
  expect(await texts(narrow)).toMatch(/Row 2, column 2: White Wool\./)
  await narrow.unmount()
  expect(w.opened.filter((p) => p.id === 'hb-house').length).toBe(1)
})

test('designer: the pane keeps the app\'s bounds (nodes, depth, characters) at its widest, with a pack the size of his', async ($, on) => {
  await started($, on, 'hd-g', {}, bigPackText())
  await hb($, 'house')
  // the widest drawing: 35 squares, every block, a square picked, the made-up pack in use
  const ui = await $.ui.mount(pane(120))
  await ui.press({ key: 'hd-sq-1-3' })
  const src = await source(ui)
  expect(src).toContain('x-tile.planks')
  const tree = await ui.drawn()
  const m = measure(tree)
  const chars = JSON.stringify(tree).length
  expect(m.nodes).toBeGreaterThan(100)
  expect(m.nodes).toBeLessThan(400)
  expect(m.depth).toBeLessThan(12)
  expect(chars).toBeLessThan(100_000)
  expect(src.length).toBeLessThan(60_000)
  console.log(`house designer pane: ${m.nodes} nodes, ${m.depth} deep, ${chars} characters (picture ${src.length})`)
  await ui.unmount()
})

test('designer: the terminal and the model\'s hb tool get the text answer, and no pane opens', async ($, on) => {
  fresh()
  const w = engine(on, 'hd-f')
  await $.session.start({ cwd: 'C:/work', surface: 'terminal', isInteractive: true })
  expect(await hb($, 'house')).toMatch(/^house here: the Cottage \(v1:[^)]*\), 0 of 22 blocks built/)
  expect(w.opened.length).toBe(0)
  // a desktop session: the model's hb house is text too (a tool's open is not the person's)
  await $.session.attach({ surface: 'desktop', clientId: 'c1' })
  await hb($, 'status')
  const r = (await $.tool.call({ tool: 'mcp__hungerbar__hb', args: 'house' } as never)) as { result?: unknown }
  expect(String(r.result)).toMatch(/^house here: the Cottage/)
  expect(w.opened.length).toBe(0)
  expect(houseOrder([...COTTAGE]).length).toBe(22)
  // off desktop the pane says where it is drawn
  const term = await $.ui.mount({ ...pane(80), surface: 'terminal' })
  expect(await texts(term)).toMatch(/The house designer is drawn in the Claude desktop app/)
  await term.unmount()
})
