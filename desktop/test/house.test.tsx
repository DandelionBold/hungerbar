// claude plugin test desktop: the house per session with a default
// (a session that placed no block yet takes a new default at once, one that placed a
// block keeps building its own; /hb house use-default switches a session to the default on purpose). Each session's
// design and how far it built it are kept together ('house@<session>', pruned with its world); one default for new
// sessions, his own ('house-default'); with none saved, the Cottage (the house page's first preset). A project's design
// kept by an earlier version ('house:<project>') is read as the start of its sessions until a default is saved. With a house in
// every world, cards 26 (the glass it needs), 37 (the painting on its wall) and 38 (the torch on its wall) happen.
import { expect, test } from 'claude-code/testing'
import type { EngineInterface } from 'claude-code'

import { buildNext, checkDefault, COTTAGE, DEFAULT_KEY, houseCode, houseCommand, houseOrder, loadHouse, peekHouse, progressKey, projectKey, recFrom, resetHouseCache, resetWorlds, shownOf, startRows, WORLDS_KEY } from '../hooks/house.ts'
import { changeInv, count, decideVisit, houseWithInventory, INV0, loadInv, resetInvCache, withItem, withKit } from '../hooks/inventory.ts'
import type { Inv } from '../hooks/inventory.ts'
import { windowSvg } from '../hooks/look/hud.js'
import { paintingSpot, wallTorchSpot } from '../hooks/look/idle.js'
import { NOW, STATES } from '../hooks/look/states.js'

const T = NOW
const CASTLE = ['c.c.c.c', 'ccccccc', 'c.....c', 'c..d..c', 'ccccccc']
const TOWER = ['..ttt..', '..tgt..', '..ttt..', '..tDt..', '..tdt..']
const code = (rows: readonly string[]) => houseCode(rows)

/** A store in memory (get, set, delete, keys), a clock, a session's id and folder: one session's process. */
function memStore(data = new Map<string, unknown>(), session = 's1', folder = 'C:/work') {
  const at = { now: T, session, folder, redraws: 0 }
  const $ = {
    store: {
      get: async (k: string) => data.get(k),
      set: async (k: string, v: unknown) => { data.set(k, JSON.parse(JSON.stringify(v ?? null))) },
      delete: async (k: string) => { data.delete(k) },
      keys: async () => [...data.keys()],
    },
    clock: { now: async () => at.now },
    session: { id: async () => at.session, cwd: async () => at.folder },
    ui: { invalidate: () => { at.redraws++ } },
  } as unknown as EngineInterface
  return { $, data, at }
}
/** Another process (another session of the app) starts: its module's memory is its own; the store is shared. */
const reload = () => { resetInvCache(); resetHouseCache(); resetWorlds() }
const W = (session: string, folder = 'C:/work') => ({ session, folder })

test('a new session starts from the Cottage while no default is saved; each session keeps its own design and how far it built it, together', async () => {
  reload()
  const m = memStore()
  const A = W('sess-a'), B = W('sess-b')
  // pure: a session's record, the start, what it shows
  expect(startRows(null, null)).toEqual([...COTTAGE])
  expect(shownOf(null, COTTAGE)).toEqual({ rows: [...COTTAGE], built: 0, free: 0 })
  expect(recFrom({ rows: COTTAGE, built: 3, free: 0 })).toEqual({ rows: [...COTTAGE], built: 3, free: 0, own: false })
  expect(recFrom({ rows: null })).toEqual({ rows: null, built: 0, free: 0, own: true })
  expect(recFrom({ rows: ['bad'], built: 1 })).toBeNull()
  expect(houseOrder([...COTTAGE]).length).toBe(22)
  // a new session: the Cottage from its first block, nothing stored until it builds
  expect(await loadHouse(m.$, A)).toEqual({ rows: [...COTTAGE], built: 0, free: 0 })
  expect(m.data.has(progressKey('sess-a'))).toBe(false)
  const said = await houseCommand(m.$, A, '')
  expect(said).toMatch(/^house here: the Cottage \(v1:\.\.lll\.\.\/\.lpppl\.\/\.pgpgp\.\/\.ppDpp\.\/\.lpdpl\.\), 0 of 22 blocks built/)
  expect(said).toMatch(/^default for new sessions: the Cottage \(v1:[^)]*\), as no default has been saved yet$/m)
  // two edits in A: its record holds the design it builds and how far, together
  expect(await buildNext(m.$, A)).toBe(true)
  expect(await buildNext(m.$, A)).toBe(true)
  expect(m.data.get(progressKey('sess-a'))).toEqual({ rows: [...COTTAGE], built: 2, free: 0, own: false })
  // B sets its own design: A is not touched
  expect(await houseCommand(m.$, B, code(TOWER))).toMatch(/^house: Steve will build it here, \d+ blocks/)
  expect(m.data.get(progressKey('sess-b'))).toEqual({ rows: TOWER, built: 0, free: 0, own: true })
  expect(await loadHouse(m.$, A)).toEqual({ rows: [...COTTAGE], built: 2, free: 0 })
  // nothing is written per project, and no default was saved
  expect([...m.data.keys()].some((k) => k.startsWith('house:'))).toBe(false)
  expect(m.data.has(DEFAULT_KEY)).toBe(false)
  // the band peeks without waiting: read, then drawn again
  reload()
  expect(peekHouse(m.$, A)).toBeNull()
  await loadHouse(m.$, A)
  expect(peekHouse(m.$, A)).toEqual({ rows: [...COTTAGE], built: 2, free: 0 })
  // off: no house in this session
  expect(await houseCommand(m.$, B, 'off')).toMatch(/^house: none in this session/)
  expect(await loadHouse(m.$, B)).toBeNull()
  expect(await buildNext(m.$, B)).toBe(false)
  expect(await houseCommand(m.$, B, 'v1:nonsense')).toMatch(/^house: that is not a house code/)
  reload()
})

test('one default, his own: /hb house <code> default and /hb house default save it; sessions that placed no block take it at once, one that placed a block or chose its own keeps its design', async () => {
  reload()
  const data = new Map<string, unknown>()
  const m = memStore(data)
  const A = W('sess-a'), B = W('sess-b', 'D:/other'), C = W('sess-c'), E = W('sess-e')
  // A placed a block of the Cottage; E chose its own design and placed none; C is new
  await buildNext(m.$, A)
  await houseCommand(m.$, E, code(TOWER))
  // B (another project) sets the castle as its design and the default
  expect(await houseCommand(m.$, B, `${code(CASTLE)} default`)).toMatch(/it is the default for new sessions too$/)
  expect(data.get(DEFAULT_KEY)).toEqual({ rows: CASTLE })
  expect(await loadHouse(m.$, B)).toEqual({ rows: CASTLE, built: 0, free: 0 })
  // one default for every project: C (a new session in another folder) starts from it
  expect(await loadHouse(m.$, C)).toEqual({ rows: CASTLE, built: 0, free: 0 })
  // A keeps building the Cottage (its block placed); E keeps its own tower
  expect(await loadHouse(m.$, A)).toEqual({ rows: [...COTTAGE], built: 1, free: 0 })
  expect(await loadHouse(m.$, E)).toEqual({ rows: TOWER, built: 0, free: 0 })
  expect(await houseCommand(m.$, C, '')).toMatch(/^default for new sessions: v1:c\.c\.c\.c\/ccccccc/m)
  // /hb house default: E's tower is the default now
  expect(await houseCommand(m.$, E, 'default')).toMatch(/^house: v1:\.\.ttt\.\.[^ ]* is the default/)
  expect(data.get(DEFAULT_KEY)).toEqual({ rows: TOWER })
  expect(await loadHouse(m.$, C)).toEqual({ rows: TOWER, built: 0, free: 0 })
  // a default saved in another session (a process of its own) reaches this one with the 15 s timer's check
  const other = memStore(data, 'sess-x')
  reload()
  expect((await loadHouse(m.$, C))!.rows).toEqual(TOWER)
  data.set(DEFAULT_KEY, { rows: CASTLE })
  expect((await loadHouse(m.$, C))!.rows).toEqual(TOWER) // (this process read it before)
  expect(await checkDefault(m.$)).toBe(true)
  expect(await checkDefault(m.$)).toBe(false)
  expect((await loadHouse(m.$, C))!.rows).toEqual(CASTLE)
  void other
  // C places a block: from now on it keeps building the castle, whatever the default does
  await buildNext(m.$, C)
  data.set(DEFAULT_KEY, { rows: TOWER })
  await checkDefault(m.$)
  expect(await loadHouse(m.$, C)).toEqual({ rows: CASTLE, built: 1, free: 0 })
  // a session with no house of its own has none to make the default
  await houseCommand(m.$, B, 'off')
  expect(await houseCommand(m.$, B, 'default')).toMatch(/has none to make the default/)
  reload()
})

test('/hb house use-default switches the session to the default; Steve takes down what he built and has it back, then builds the default from its first block', async () => {
  reload()
  const m = memStore()
  const A = W('sess-a')
  // A built three blocks of the Cottage from its inventory: the bottom row's log, planks and door
  await changeInv(m.$, A, (inv) => withItem(inv, 'dirt', 2))
  for (let i = 0; i < 3; i++) await buildNext(m.$, A)
  await houseCommand(m.$, W('sess-b'), `${code(CASTLE)} default`)
  const said = await houseWithInventory(m.$, A, 'use-default')
  expect(said).toMatch(/^house: this session builds the default, v1:c\.c\.c\.c[^ ]*, from its first block\. Steve took down what he built and has it back: /)
  expect(await loadHouse(m.$, A)).toEqual({ rows: CASTLE, built: 0, free: 0 })
  const inv = await loadInv(m.$, A)
  expect([count(inv, 'log'), count(inv, 'planks'), count(inv, 'door'), count(inv, 'dirt')]).toEqual([1, 1, 1, 2])
  // it follows the default until it places a block
  await houseCommand(m.$, W('sess-b'), `${code(TOWER)} default`)
  expect((await loadHouse(m.$, A))!.rows).toEqual(TOWER)
  // /hb house default changes nothing in this session's house: nothing comes down
  await buildNext(m.$, A)
  const before = await loadInv(m.$, A)
  expect(await houseWithInventory(m.$, A, 'default')).not.toMatch(/took down/)
  expect(await loadInv(m.$, A)).toEqual(before)
  reload()
})

test('a project\'s design kept by an earlier version is the start of its sessions until a default is saved; a session part-way through keeps its design and progress; the sessions\' records are pruned with their worlds, the default never', async () => {
  reload()
  const ROWS = ['.ppppp.', '.ppppp.', '.ppppp.', '.ppppp.', '.ppppp.']
  const day = 86_400_000
  const data = new Map<string, unknown>(Object.entries({
    [projectKey('C:/work')]: { rows: ROWS, was: { rows: ROWS, built: 5, free: 0 } },
    [progressKey('old')]: { rows: CASTLE, built: 7, free: 0 },
    [WORLDS_KEY]: { v: 1, s: { gone: { at: T - 70 * day, p: 'c:/work' } } },
    [progressKey('gone')]: { rows: CASTLE, built: 2, free: 0 },
  }))
  const m = memStore(data)
  // the session part-way through (in an earlier version): its design and progress as they were
  expect(await loadHouse(m.$, W('old'))).toEqual({ rows: CASTLE, built: 7, free: 0 })
  // a new session of that project: the project's design from its first block; another project's: the Cottage
  expect(await loadHouse(m.$, W('new'))).toEqual({ rows: ROWS, built: 0, free: 0 })
  expect(await houseCommand(m.$, W('new'), '')).toMatch(/^default for new sessions: v1:\.ppppp\.[^ ]*, this project's design from before; no default saved yet$/m)
  expect(await loadHouse(m.$, W('elsewhere', 'D:/x'))).toEqual({ rows: [...COTTAGE], built: 0, free: 0 })
  // once a default is saved it is every new session's start; the session part-way through still keeps its own
  await houseCommand(m.$, W('b', 'D:/x'), `${code(TOWER)} default`)
  expect(await loadHouse(m.$, W('new'))).toEqual({ rows: TOWER, built: 0, free: 0 })
  expect(await loadHouse(m.$, W('old'))).toEqual({ rows: CASTLE, built: 7, free: 0 })
  // the prune (60 days, 100 worlds) takes a session's house record with its world; the default stays
  await buildNext(m.$, W('new'))
  expect(data.has(progressKey('gone'))).toBe(false)
  expect(data.get(DEFAULT_KEY)).toEqual({ rows: TOWER })
  reload()
})

// ---------- with a house in every world: cards 26, 37 and 38 ----------
const H1 = 3_600_000
const OPTS = { scale: 2, mode: 'dark', ground: 'world', motion: 'lively', now: T, idPrefix: 'hbbd', moments: {} } as never
/** The window world's places for a session's house as loadHouse gives it (the app's own path: look/hud.js windowSvg). */
function placesWith(house: unknown) {
  const base = STATES.normal.view
  const v = { ...base, working: false, world: { ...base.world, seed: 'hb-0', folder: 'C:/work', house, inv: { items: {}, ate: null } } }
  return windowSvg(v as never, OPTS, { W: 1920, H: 539, col: 390 })!.places as unknown as { glass?: number; spots: { six?: { wall: { cells: [number, number, string][] } }; floor?: string[] } }
}

test('with a house in every world, cards 26, 37 and 38 happen: a new session\'s Cottage needs its glass (sand dug for it); built by its edits, its wall takes his torch at dusk and his painting', async () => {
  reload()
  const m = memStore()
  const A = W('sess-a')
  // a new session's house: the Cottage, nothing built: the world asks for its 2 glass blocks (card 26)
  const h0 = await loadHouse(m.$, A)
  const p0 = placesWith(h0)
  expect(p0.glass).toBe(2)
  const kit: Inv = { ...withItem(withKit(INV0, 'diamond'), 'coal', 4), table: true, chest: {}, compost: 0, furnace: true, fire: { at: [] } }
  const sandy = { ...p0, top: 'grassSide', biome: 'plains', spots: { ...p0.spots, floor: ['sand', 'sand', 'sand', 'sand'] } }
  const dv = decideVisit(kit, 'fish', T, 0, { wood: 'oak', seed: 'p', tier: 'diamond', places: sandy } as never)
  expect(dv).toMatchObject({ act: 'dig', p: { cells: [[0, 'sand', 'sand', 1], [1, 'sand', 'sand', 1]] } })
  // without a house (in an earlier version, a session with no /hb house): no glass asked for, no sand dug
  const pn = placesWith(null)
  expect(pn.glass).toBeUndefined()
  expect(decideVisit(kit, 'fish', T, 0, { wood: 'oak', seed: 'p', tier: 'diamond', places: { ...pn, spots: { ...pn.spots, floor: ['sand', 'sand', 'sand', 'sand'] } } } as never)?.act).not.toBe('dig')
  // its edits build it, all 22 blocks
  for (let i = 0; i < 22; i++) await buildNext(m.$, A)
  const h22 = await loadHouse(m.$, A)
  expect(h22!.built).toBe(22)
  const p22 = placesWith(h22)
  // (its wall: every block built but the door)
  const wall = p22.spots.six!.wall.cells
  expect(wall.length).toBe(21)
  expect(wallTorchSpot(wall)).toEqual([5, 2])
  expect(paintingSpot(wall, [[5, 2]])).toEqual([5, 4])
  // what he has done of his other building cards already, and what he holds (as test/inventory.test.tsx's stage 6)
  const base: Inv = { ...withItem(withItem(withItem(withItem(withKit(INV0, 'diamond'), 'planks', 30), 'log', 6), 'boat', 1), 'torch', 8), table: true, chest: {}, compost: 0, furnace: true, fire: { at: [] }, wet: { at: T - 600_000, cover: 'slab' }, path: 3, fence: 11, signal: T, lamp: T } as Inv
  const at = (sky: unknown) => ({ wood: 'oak', seed: 'p', tier: 'diamond', places: { ...p22, sky } }) as never
  // card 38: as it gets dark, his torch on the house's wall
  const dusk = { night: [[T + H1, T + 2 * H1]], dusk: [[T - H1, T + H1]] }
  expect(decideVisit({ ...base, painting: ['kebab', 5, 4] } as Inv, 'craft', T, 0, at(dusk))).toMatchObject({ act: 'torch', p: { at: 'house', cell: [5, 2] } })
  // card 37: by day, his painting on its wall (8 sticks and his wool)
  const w0 = withItem(withItem(base, 'stick', 8), 'whiteWool', 1)
  expect(decideVisit(w0, 'craft', T, 0, at({ night: [], dusk: [] }))).toMatchObject({ act: 'painting', p: { at: [5, 4], wool: 'whiteWool' } })
  reload()
})
