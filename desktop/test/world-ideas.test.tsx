// claude plugin test desktop: small things of the world: the cobweb Steve
// cuts with his shears in his mine (an old mineshaft's: a cobweb cannot be crafted in Java), places where his roof's logs
// meet its corner log (place A, from a jump's top) and looks at through his spyglass during web searches; snow on the
// snowy world's spruce the game's way (a layer on the highest block of each column, the ground under the crown bare);
// Fable's week as the Ender Dragon's pink bar, its egg appearing on his mine's third block when the week reaches 0, taken
// the torch way with the game's toast, placed as a block by his house. A made-up pack: no game picture is read here.
import { expect, mock, test } from 'claude-code/testing'

import { applyOp, count, decideVisit, INV0, nextWorldChange, settle, withItem, withKit } from '../hooks/inventory.ts'
import type { Inv } from '../hooks/inventory.ts'
import { fallPx, fallTicks, mineOpen, placeOf, STAY, visitPlan, WEB_MS, webCol, webSpot } from '../hooks/look/idle.js'
import { hudSvg, windowSvg } from '../hooks/look/hud.js'
import { invViewOf } from '../hooks/inv-view.js'
import { biomeOf } from '../hooks/look/world.js'
import { WORLD_W } from '../hooks/sites/backdrop.ts'
import * as K from '../hooks/look/kit.js'
import { NOW, STATES } from '../hooks/look/states.js'

void mock // (the kit's import line as the other files have it, so the slow runner gives these tests its time too)

const KEYS = '0123456789abcdefghijklmnopqrstuvwxyz'
const noisy = (w: number, h: number, seed: number) => {
  let x = seed * 9973 + 17
  const r = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648
  const pal = Array.from({ length: 4 }, (_, i) => '#' + [0, 1, 2].map((k) => (((seed * 37 + i * 53 + k * 91) % 200) + 40).toString(16).padStart(2, '0')).join('') + 'ff')
  return { w, h, pal, rows: Array.from({ length: h }, () => Array.from({ length: w }, () => KEYS[Math.floor(r() * 4)]).join('')) }
}
const STEVE: Record<string, [number, number]> = { 'ent.steveHeadSide': [8, 8], 'ent.steveHeadFace': [8, 8], 'ent.steveBodySide': [4, 12], 'ent.steveArmNear': [4, 12], 'ent.steveArmFar': [4, 12], 'ent.steveLegNear': [4, 12], 'ent.steveLegFar': [4, 12], 'ent.spyglassTube': [12, 2] }
const TILES = ['grassSide', 'grassSnow', 'grassSideSnowy', 'snow', 'dirt', 'stone', 'cobble', 'planks', 'log', 'leaves', 'logSpruce', 'leavesSpruce', 'glass', 'cobweb', 'poppy', 'destroy0', 'destroy3', 'destroy6', 'destroy9']
const ITEMS = ['pickaxe-diamond', 'shovel-diamond', 'axe-diamond', 'spyglass', 'cobweb', 'dragonEgg', 'torch', 'poppy', 'shears']
const BOSS = ['pinkBackground', 'pinkProgress', 'purpleBackground', 'purpleProgress', 'redBackground', 'redProgress', 'notched10Background', 'notched10Progress']
const PACK = (() => {
  const sprites: Record<string, ReturnType<typeof noisy>> = {}
  let i = 1
  for (const [n, [w, h]] of Object.entries(STEVE)) sprites[n] = noisy(w, h, i++)
  for (const n of TILES) sprites['tile.' + n] = noisy(16, 16, i++)
  for (const n of ITEMS) sprites['item.' + n] = noisy(16, 16, i++)
  for (const n of BOSS) sprites['boss.' + n] = noisy(182, 5, i++)
  return { v: 2, source: { label: 'test' }, sprites }
})()

const base = STATES.normal.view
const FRAME = WORLD_W / 2
const OPTS = { scale: 2 as const, mode: 'dark' as const, ground: 'world' as const, motion: 'lively' as const, now: NOW, idPrefix: 'hbbd', moments: {} }
const COTTAGE = { rows: ['..lll..', '.lpppl.', '.pgpgp.', '.ppDpp.', '.lpdpl.'], built: 22 }
const KIT = { 'pickaxe-diamond': 1, 'shovel-diamond': 1, 'axe-diamond': 1, 'hoe-diamond': 1, fishingRod: 1, bow: 1, arrow: 16, dirt: 20, planks: 20 }
/** The window world's picture of a view: seed, his inventory (as the band hands it to the look), the rest of the world. */
const view = (seed: string, inv: Record<string, unknown> = {}, w: Record<string, unknown> = {}, top: Record<string, unknown> = {}) => ({ ...base, ...top, working: false, cache: { endedAt: NOW - 30_000, ttlS: 300, hit: 96 }, world: { ...base.world, seed, house: COTTAGE, inv: invViewOf({ ...INV0, items: { ...KIT }, table: true, ...inv } as never, [], { wood: 'oak', seed }), ...w } }) as never
const pic = (v: never) => windowSvg(v, OPTS, { W: FRAME, H: 539, col: 390 })!
const uses = (s: string, id: string) => (s.match(new RegExp(`href="#${id}"`, 'g')) || []).length
const facts = (places: unknown, seed = 'hb-0') => ({ wood: 'oak', seed, tier: 'diamond', places: places as never })
const run = (inv: Inv, v: ReturnType<typeof decideVisit>, f: ReturnType<typeof facts>): Inv => {
  let cur = inv
  for (const [at, op] of visitPlan(v!, placeOf(f.places, v!.stop, {})).ops) cur = applyOp(cur, op, v!, v!.t0 + at, f)
  return cur
}
const T = NOW

test('the cobweb cut with his shears in the old mineshaft his mine meets, placed where his roof\'s logs meet its corner log from a jump\'s top, looked at through his spyglass during a web search (the scope\'s round view the moon card\'s); nothing from the air', () => {
  K.useTextures(PACK as never)
  try {
    // the corridor his tunnel meets: every world's, between its 2nd and 7th column (ours, as the ores' rates); the corridor's
    // column stands open once his tunnel reaches it
    const cols = Array.from({ length: 200 }, (_, i) => webCol('s' + i))
    expect(Math.min(...cols)).toBe(2)
    expect(Math.max(...cols)).toBe(7)
    const W = webCol('hb-0')
    expect(mineOpen(W, W)).toContainEqual([4 + W, 2])
    expect(mineOpen(W)).not.toContainEqual([4 + W, 2])
    expect(mineOpen(W + 1, W)).toContainEqual([4 + W, 2])
    // place A: the empty cell where the top logs meet the corner log, placed from half a block right of the house at the
    // jump's top (from the ground the corner log hides the face it goes on); none before the corner is built, none on a box
    const P0 = pic(view('hb-0')), places = P0.places!, six = places.spots!.six!
    expect(six.web).toEqual({ cell: [5, 5], k: 0.5 })
    expect(webSpot(COTTAGE.rows, six.wall!.cells.filter(([, r]) => r < 5))).toBe(null)
    expect(webSpot(['lllllll', 'lpppppl', 'lpgpgpl', 'lppDppl', 'lppdppl'], [[0, 5, 'l'], [6, 5, 'l'], [6, 4, 'l']])).toBe(null)
    const f = facts(places)
    // (his corner's other cards done: a chest, his composter, his campfire, his farm's water, a boat)
    const inv0: Inv = { ...withItem(withItem(withItem(withKit(INV0, 'diamond'), 'dirt', 20), 'planks', 20), 'boat', 1), table: true, chest: {}, compost: 0, fire: { at: [] }, wet: { at: T - 600_000, cover: 'slab' }, mine: { n: W, c: T - 600_000, cover: 'dirt' } }
    // his mine at the corridor: without shears it waits; with them the cobweb is cut (0.4 s) and his, the corridor's air
    // under it nothing to break, no ore roll used up
    expect(decideVisit(inv0, 'mine', T, 0, f)!.act).toBe('wait')
    const sh = withItem(inv0, 'shears', 1)
    const mv = decideVisit(sh, 'mine', T, 0, f)!
    expect(mv).toMatchObject({ act: 'mine', p: { n: W, n1: W + 1, web: W, shears: 'shears' } })
    expect((mv.p as { cells: unknown[] }).cells).toContainEqual([4 + W, 2, 'cobweb', 'cobweb', 1])
    expect((mv.p as { cells: unknown[] }).cells).toContainEqual([4 + W, 3, 'air', null, 0])
    const mp = visitPlan(mv, placeOf(places, 'mine', {}))
    expect(mp.ms).toBeLessThanOrEqual(STAY.mine)
    expect(mp.tl.segs.some((s) => s.mine === WEB_MS && s.hand === 'shears')).toBe(true)
    const m1 = run(sh, mv, f)
    expect([count(m1, 'cobweb'), m1.mine!.n, m1.dug]).toEqual([1, W + 1, sh.dug])
    // (no sheep in his world: shears are still made for it, from 2 iron ingots, his first bucket made)
    const noSheep = facts({ ...places, spots: { ...places.spots, herd: [] } })
    expect(decideVisit({ ...inv0, items: { ...inv0.items, ironIngot: 2, bucket: 1 } }, 'craft', T, 0, noSheep)).toMatchObject({ act: 'craft', p: { make: 'shears' } })
    expect(JSON.stringify(decideVisit({ ...inv0, mine: { n: W + 1, c: T, cover: 'dirt' }, items: { ...inv0.items, ironIngot: 2, bucket: 1 } }, 'craft', T, 0, noSheep))).not.toContain('"make":"shears"')
    // at his corner: the cobweb placed in its cell, one swing at the jump's top, facing the house
    const cv = decideVisit(m1, 'craft', T, 0, f)!
    expect(cv).toMatchObject({ act: 'cobweb', p: { at: [5, 5] } })
    const cp = visitPlan(cv, placeOf(places, 'craft', {}))
    expect(cp.ms).toBeLessThanOrEqual(STAY.craft)
    const jump = cp.tl.segs.find((s) => 'jump' in s)!
    expect([jump.use, jump.face, jump.hand, (jump.look as number) < -20]).toEqual([200, -1, 'cobweb', true])
    const c1 = run(m1, cv, f)
    expect([c1.web, count(c1, 'cobweb')]).toEqual([[5, 5], 0])
    expect(applyOp(sh, { web: [5, 5] }, cv, T, f).web).toBe(null)
    // the look: the web in its cell from his inventory; with his spyglass a web search's lookout is beside his house
    const L0 = P0.places!.lookout
    const withWeb = pic(view('hb-0', { web: [5, 5], items: { ...KIT, spyglass: 1 } }))
    expect(uses(withWeb.source, 'hbbd-x-tile.cobweb')).toBe(1)
    const hx = six.wall!.x, look = Math.round(hx + 5 * 8 + 4 + 36)
    expect(withWeb.places!.lookout).toBe(look)
    expect(pic(view('hb-0', { web: [5, 5] })).places!.lookout).toBe(L0)
    expect(uses(P0.source, 'hbbd-x-tile.cobweb')).toBe(0)
    // the web search: he stands there facing the web, his head pitched up to it, the spyglass at his eye, the scope beside him
    const walk = { x0: look, x1: look, t0: NOW - 6_000, W: FRAME }
    const job = pic(view('hb-0', { web: [5, 5], items: { ...KIT, spyglass: 1 } }, { steve: { act: 'web', agoMs: 2_000 }, walk }, { working: true }))
    expect(job.source).toMatch(/style="transform:rotate\(-\d+deg\)"/)
    expect(job.source).toContain('<circle r="9" fill="#78A7FF" stroke="#C6C6C6" stroke-width=".8"/>')
    expect(job.source).toContain('x-ent.spyglassTube')
    expect(job.source).toMatch(/scale\(-0?\.5 \.5\)/)
    expect(JSON.stringify(job.hand)).toMatch(/spyglass/)
    // his mine between visits: the corridor open, its cobweb in it until he cuts it
    const mine = pic(view('hb-0', { mine: { n: W, c: T - 600_000, cover: 'dirt' } }))
    expect(uses(mine.source, 'hbbd-x-tile.cobweb')).toBe(1)
    expect(uses(pic(view('hb-0', { mine: { n: W + 1, c: T - 600_000, cover: 'dirt' } })).source, 'hbbd-x-tile.cobweb')).toBe(0)
    for (const p of [withWeb, job, mine]) expect(p.source.length).toBeLessThan(100_000)
  } finally {
    K.useTextures(null)
  }
})

test('in a snowy world the spruce the world grew carries a snow layer on the highest block of each column (Java has no white leaves), his tree and the far trees; the ground under their crowns stays bare grass; one he grew himself has none; a felling takes each layer with the block under it', () => {
  K.useTextures(PACK as never)
  try {
    const snowy = Array.from({ length: 40 }, (_, i) => 'hb-' + i).find((s) => biomeOf(s) === 'snowy')!
    const plains = Array.from({ length: 40 }, (_, i) => 'hb-' + i).find((s) => biomeOf(s) === 'plains')!
    const own = pic(view(snowy)).source
    // his tree: five columns (its widest row two blocks either side), each capped once; the far tree's three columns once
    // in its picture, used for every far tree
    expect(own).toMatch(/<g id="hbbd-snowcap"><svg width="8" height="1" viewBox="0 14 16 2" preserveAspectRatio="none">/)
    expect(uses(own, 'hbbd-snowcap')).toBe(5 + 3)
    expect(own).toMatch(/url\(#hbbd-[^)]*grassSideSnowy[^)]*\)/)
    expect(pic(view(plains)).source).not.toContain('snowcap')
    // a tree he grew from a sapling: no snow on it (the game's comes with a snowfall; his world has no weather)
    const grown = pic(view(snowy, { tree: NOW - 3_600_000, planted: NOW - 3_000_000, grownAt: NOW - 2_000_000 })).source
    expect(uses(grown, 'hbbd-snowcap')).toBe(3)
    expect(own.length).toBeLessThan(100_000)
    // a pack imported before these pictures: a white layer of our own, the bare ground his plain grass side; no pack at all:
    // no snowy ground and no spruce (the kit's own drawings), so no snow
    K.useTextures({ ...PACK, sprites: Object.fromEntries(Object.entries(PACK.sprites).filter(([k]) => k !== 'tile.snow' && k !== 'tile.grassSideSnowy')) } as never)
    const older = pic(view(snowy)).source
    expect(older).toContain('<g id="hbbd-snowcap"><rect width="8" height="1" fill="#F4FCFC"/></g>')
    expect(older).not.toContain('grassSideSnowy')
    K.useTextures(null)
    expect(pic(view(snowy)).source).not.toContain('snowcap')
    K.useTextures(PACK as never)
    // his felling: a layer on each column's top, gone with the leaf (or log) under it; only for the world's own tree
    const places = pic(view(snowy)).places!
    const inv: Inv = { ...withKit(INV0, 'diamond'), table: true }
    const fv = decideVisit(inv, 'chop', T, 0, { wood: 'spruce', seed: snowy, tier: 'diamond', places: { ...places, wood: 'spruce' } as never })!
    expect(fv).toMatchObject({ act: 'fell', p: { snow: true, kind: 'spruce' } })
    expect(decideVisit({ ...inv, grownAt: T - 10_000_000 }, 'chop', T, 0, { wood: 'spruce', seed: snowy, tier: 'diamond', places: { ...places, wood: 'spruce' } as never })!.p).not.toHaveProperty('snow')
    const plan = visitPlan(fv, placeOf(places, 'chop', { wood: 'spruce' }))
    const caps = plan.things.filter((t) => t.draw.k === 'snow')
    expect(caps.length).toBe(5)
    for (const c of caps) { expect(c.fn(0).o).toBe(1); expect(c.fn(plan.ms).o).toBe(0) }
  } finally {
    K.useTextures(null)
  }
})

test('Fable\'s week as the Ender Dragon\'s pink bar (no notches), gone at 0; the egg appears on his mine\'s third block, taken the torch way (a torch under it, made first from his coal or charcoal when he has none; the egg falling like sand, an item) with the game\'s toast, then placed as a block by his house; one egg only; nothing from the air', () => {
  K.useTextures(PACK as never)
  try {
    // the bar: the game's pink pictures, no notched overlay on it; at 0 (live) it is gone, the band one bar shorter
    const F = STATES.fable.view
    const bar = hudSvg(F as never, { ...OPTS, width: 742 } as never)
    expect(bar.source).toContain('x-boss.pinkProgress')
    expect(bar.source).not.toContain('x-boss.purpleProgress')
    expect(bar.source).not.toContain('x-boss.notched10Progress')
    const dead = hudSvg({ ...F, fable: { left: 0, resetLabel: 'SUN' } } as never, { ...OPTS, width: 742 } as never)
    expect(dead.source).not.toContain('x-boss.pinkProgress')
    expect(dead.h).toBeLessThan(bar.h)
    // (an old reading at 0 is not the dragon's death: its grey bar stays)
    expect(hudSvg({ ...F, fable: { left: 0, resetLabel: 'SUN', stale: true } } as never, { ...OPTS, width: 742 } as never).h).toBe(bar.h)
    K.useTextures(null)
    expect(hudSvg(F as never, { ...OPTS, width: 742 } as never).source).toContain('fill="#EC00B8"')
    K.useTextures(PACK as never)
    // the drawing reads the week at 0: the dragon is dead; his inventory keeps the egg from then (the game's: one egg only)
    const W = webCol('hb-0')
    const fable0 = { model: { name: 'Fable 5.2', fam: 'Fable', tier: 'onyx' }, fable: { left: 0, resetLabel: 'SUN' } }
    const P0 = pic(view('hb-0', { mine: { n: 5, c: T - 600_000, cover: 'dirt' } }, {}, fable0))
    expect(P0.places!.fable0).toBe(true)
    expect(pic(view('hb-0')).places!.fable0).toBeUndefined()
    const places = P0.places!, f = facts(places)
    const inv0: Inv = { ...withItem(withItem(withItem(withKit(INV0, 'diamond'), 'dirt', 20), 'torch', 2), 'boat', 1), table: true, chest: {}, compost: 0, fire: { at: [] }, wet: { at: T - 600_000, cover: 'slab' }, counted: T - 1, mine: { n: 5, c: T - 600_000, cover: 'dirt' } }
    const s1 = settle(inv0, {}, places, T, { seed: 'hb-0', wood: 'oak', tier: 'diamond' })
    expect(s1.dragon).toEqual({ t: T })
    expect(settle({ ...s1, dragon: { t: T, got: T + 5, at: 'ground' } }, {}, places, T + 10, { seed: 'hb-0', wood: 'oak', tier: 'diamond' }).dragon).toEqual({ t: T, got: T + 5, at: 'ground' })
    expect(settle(inv0, {}, pic(view('hb-0')).places!, T, { seed: 'hb-0', wood: 'oak', tier: 'diamond' }).dragon).toBe(null)
    // the egg on his mine's third block (the look's), until he takes it
    const waits = pic(view('hb-0', { mine: { n: 5, c: T - 600_000, cover: 'dirt' }, dragon: { t: T } }))
    expect(waits.source).toMatch(/id="hbbd-it-dragonEgg"/)
    expect(pic(view('hb-0', { dragon: { t: T, got: T + 1 } })).source).not.toMatch(/it-dragonEgg/)
    // his mine: the egg first, the torch way: only its cover broken, his torch under it; with no torch, four made first from
    // his coal (or charcoal) and a stick; with neither his mine waits (breaking its block would drop the egg into the steps)
    const e0: Inv = { ...inv0, dragon: { t: T } }
    const ev = decideVisit(e0, 'mine', T, 0, f)!
    expect(ev).toMatchObject({ act: 'mine', p: { n: 5, n1: 5, egg: { under: 'torch' } } })
    expect((ev.p as { egg: Record<string, unknown> }).egg).not.toHaveProperty('make')
    expect((ev.p as { cells: [number, number][] }).cells.map(([c, r]) => [c, r])).toEqual([[1, 0], [2, 0], [3, 0]])
    const k0: Inv = { ...e0, items: { ...e0.items, torch: 0, coal: 1, planks: 4 } }
    const kv = decideVisit(k0, 'mine', T, 0, f)!
    expect(kv).toMatchObject({ p: { egg: { under: 'torch', make: 'coal' } } })
    expect(visitPlan(kv, placeOf(places, 'mine', {})).ms).toBeLessThanOrEqual(STAY.mine)
    const k1 = run(k0, kv, f)
    expect([count(k1, 'torch'), count(k1, 'coal'), count(k1, 'dragonEgg')]).toEqual([4, 0, 1])
    expect(decideVisit({ ...e0, items: { ...e0.items, torch: 0 } }, 'mine', T, 0, f)!.act).toBe('wait')
    // (his mine not open yet: the first visit's staircase with the egg's block left for last, the two under it first)
    const fresh = decideVisit({ ...e0, mine: null }, 'mine', T, 0, f)!
    expect((fresh.p as { cells: [number, number][] }).cells.map(([c, r]) => c + ',' + r).join(' ')).toBe('1,0 2,0 2,1 3,1 3,2 3,0 4,2 4,3')
    expect(visitPlan(fresh, placeOf(places, 'mine', {})).ms).toBeLessThanOrEqual(STAY.mine)
    // the plan: the egg falls once its block is gone (2 ticks later), as sand falls (0.04 blocks a tick more each tick, 98%
    // kept), 3 blocks into the torch's space, where it drops; he picks it up, then his torch back
    expect(Math.abs(fallPx(50) - 0.04 * 8)).toBeLessThan(1e-9)
    expect(fallTicks(3)).toBeGreaterThan(5)
    const ep = visitPlan(ev, placeOf(places, 'mine', {}))
    expect(ep.ms).toBeLessThanOrEqual(STAY.mine)
    const egg = ep.things.find((t) => t.draw.k === 'egg')!
    const brk = ep.tl.segs.find((s) => s.id === 'c2')!, tS = brk.t0 + (brk.t1 - brk.t0)
    expect([egg.fn(tS).y, egg.fn(tS + 100).y]).toEqual([-8, -8])
    expect(egg.fn(tS + 400).y!).toBeGreaterThan(-8)
    const got = ep.ops.find(([, op]) => op.dragon === 'got')!
    expect(got[0]).toBeGreaterThan(tS + 100 + fallTicks(3) * 50)
    expect(ep.hand.map((h) => h[1])).toEqual(['shovel-diamond', 'torch', 'shovel-diamond', 'dirt', null])
    const e1 = run(e0, ev, f)
    expect([count(e1, 'dragonEgg'), count(e1, 'torch'), count(e1, 'dirt'), e1.dragon!.got]).toEqual([1, 2, 20, T + got[0]])
    // the band is drawn again as he takes it; its toast: the game's goal "The Next Generation", over its 6.2 s
    expect(nextWorldChange({ ...e0, visit: { ...ev, o: 0, done: 0 } } as Inv, {}, { ...places, stroll: false }, T, 600_000, 'diamond', 'hb-0')).toBe(T + got[0])
    const toast = hudSvg({ ...base, world: { ...base.world, inv: { items: {}, dragon: { t: T, got: NOW - 1_000 } } } } as never, { ...OPTS, width: 742, band: 'full' } as never)
    expect(toast.alt).toContain('Goal Reached!: The Next Generation')
    expect(hudSvg({ ...base, world: { ...base.world, inv: { items: {}, dragon: { t: T, got: NOW - 7_000 } } } } as never, { ...OPTS, width: 742, band: 'full' } as never).alt).not.toContain('Next Generation')
    // at his corner: placed on the block right of his house's corner (on his jack o'lantern when it stands there)
    const pv = decideVisit(e1, 'craft', T + 60_000, 0, f)!
    expect(pv).toMatchObject({ act: 'dragon', p: { on: 'ground' } })
    expect(decideVisit({ ...e1, jack: T }, 'craft', T + 60_000, 0, f)).toMatchObject({ act: 'dragon', p: { on: 'jack' } })
    expect(visitPlan(pv, placeOf(places, 'craft', {})).ms).toBeLessThanOrEqual(STAY.craft)
    const e2 = run(e1, pv, f)
    expect([e2.dragon!.at, count(e2, 'dragonEgg')]).toEqual(['ground', 0])
    // (his jack o'lantern's block taken by the egg: no jack o'lantern there)
    expect(decideVisit({ ...e2, items: { ...e2.items, pumpkin: 1, shears: 1, torch: 2 } }, 'craft', T + 90_000, 0, f)?.act).not.toBe('jack')
    const by = pic(view('hb-0', { dragon: { t: T, got: T + 1, at: 'ground' } }))
    expect(by.source).toMatch(/id="hbbd-it-dragonEgg"/)
    expect(by.source.length).toBeLessThan(100_000)
    void W
  } finally {
    K.useTextures(null)
  }
})

test('without a pack the four tools are four drawings of our own, in the hotbar and in Steve\'s hand', () => {
  K.useTextures(null)
  const rows = ['pickaxe', 'shovel', 'axe', 'hoe'].map((t) => K.toolRows(`${t}-iron`)!)
  for (const r of rows) {
    expect(r).toHaveLength(16)
    for (const line of r) expect(line).toHaveLength(16)
  }
  expect(new Set(rows.map((r) => r.join('\n'))).size).toBe(4)
  expect(K.toolRows('spyglass')).toBe(null)
  const d = new K.Defs('t')
  expect(new Set(['pickaxe-iron', 'shovel-iron', 'axe-iron', 'hoe-iron'].map((n) => K.item(d, n))).size).toBe(4)
})
