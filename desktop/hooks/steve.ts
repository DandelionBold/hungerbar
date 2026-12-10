// Steve's act in the world behind the HUD (look/world.js view.world.steve), from real events of the main loop only:
// screens/index.tsx's tool.call hook (a tool runs, ends, fails) and register.tsx's turn and classic hooks (a prompt, the
// turn's end, a permission question, a notification). Each event is noted in the live atom (written only when it
// changes it), in order, detached and caught, so a hook never waits on it and nothing reaches a turn. The band adds the
// act to the view when it draws (sites/band.tsx withSteve, events.ts steveOf); a hurt ends by itself, so the one-shot
// timer draws the band again then. Nothing here runs before a desktop session armed the mod.
//
// Now each act goes through
// his inventory first (inventory.ts): the stroll this event ends gives what its visits gathered; a block he places is
// taken from it (crafted from what he has when he must); a block he breaks goes into it. What he does not have he does
// not place: he gathers instead (an edit sends him to chop his tree for wood, or to dig his trench for stone and sand).
// Now the ground he digs is a trench of
// six columns (look/ground.js), dug cell by cell from where his reach lets him, filled back once dug out, and every walk
// goes over the ground as the game lets him: falls, one-block jumps, and a staircase or a pillar out of a deep hole.
import type { EngineInterface } from 'claude-code'

import { actAfter, digDone, moveAfter, type Did, type Job, type LiveAct } from './events.ts'
import { arrival, strollFor } from './look/walk.js'
import type { Places, Walk } from './look/walk.js'
import { B, cellAt, holeSpot, inReach, nextTarget, PILLAR_MS, PILLAR_PUT_MS, putInHole, restart, standFor, strollEdits, underOf, withCell, zone0 } from './look/ground.js'
import type { Edit, Zone } from './look/ground.js'
import { placesOf } from './places.ts'
import { buildNext, seedOf, worldIdOf } from './house.ts'
import { applyEdits, changeInv, chop, craftOne, dig, gatherBy, givesOf, groundFacts, kitDue, nextHouseBlock, planksOf, settle, take, takeSomePlanks, tierOf, withKit, worldFacts, zoneOf } from './inventory.ts'
import type { Inv } from './inventory.ts'
import { winterOf } from './options.ts'
import { armOneShot } from './sites/band.tsx'
import { isArmed, setLive, readLiveFacts, motionStill } from './state.ts'

/** The act's changes run one after another, so a quick tool's end never lands before its start. */
let chain: Promise<void> = Promise.resolve()

/** Notes one event of Steve's act. Returns at once; never throws. */
export function noteAct($: EngineInterface, what: Parameters<typeof actAfter>[1], job?: Job): void {
  chain = chain.then(() => applyAct($, what, job)).catch(() => undefined)
}

/** What the inventory decided for this event: the job as it is done (an edit that must dig is a dig), whether a block
 *  goes on the house, what it did, the block in his hand, whether he walks to his tree to gather, his dig zone after it
 *  (kept per project in his inventory, look/ground.js), the cell a command digs or an edit fills, and his walk (moved:
 *  events.ts moveAfter over the ground, its climbs' changes already his). */
export type InvPlan = { job?: Job; toHouse?: boolean; did?: Did; block?: string; gather?: boolean; zone: Zone | null; cell?: [number, number]; moved?: { walk?: Walk; strollFrom?: number | null } }

/** Is the world's top block one grass grows back onto? */
const grassy = (top: string | undefined): boolean => top === 'grassSide' || top === 'grassSnow'
/** The ground's changes his stroll has made by now, when he is strolling and the band drew it (look/ground.js
 *  strollPlan; times epoch ms). */
export function strollDone(l: { walk?: Walk; strollFrom?: number | null }, places: Places, g: ReturnType<typeof groundFacts>, now: number): Edit[] {
  const on = l.strollFrom != null ? now >= l.strollFrom : !l.walk
  // as his stroll's visits are counted (inventory.ts settle): only a stroll the band drew (not asleep, not Still)
  if (!on || places.stroll === false) return []
  const origin = l.strollFrom ?? 0
  const s = strollFor(l.strollFrom != null ? l.walk : null, places, g, origin)
  if (!s.plan) return []
  return strollEdits(s.plan, now - origin).map((e) => ({ ...e, t: origin + e.t, ...(e.grass ? { grass: origin + e.grass } : {}) }))
}

/** The inventory's part of an event (pure: it is handed the inventory and returns the next one, with his walk). l: the
 *  live facts (his act, his walk, his stroll); tier: the model's, for the stone (its break time, and the ores it can
 *  harvest) and his climbs' break times. Now a command digs the next cell of his trench from where his reach of
 *  two blocks lets him (look/ground.js), or, once the trench is dug out, fills it back first; an edit's planks go into
 *  the last dug cell (on top of column 0 while nothing is dug); and every walk goes over the ground, climbing out of a
 *  hole by a staircase or a pillar at random. */
export function invPlan(inv: Inv, what: Parameters<typeof actAfter>[1], job: Job | undefined, l: { act?: LiveAct; walk?: Walk; strollFrom?: number | null }, now: number, w: ReturnType<typeof worldFacts>, seed: string, house: { item: string; tile: string } | null, tier: string | null = null): { inv: Inv; plan: InvPlan } {
  const places = w.places
  const wf = { top: w.top, wood: w.wood, biome: w.biome, tier }
  const g0 = groundFacts(inv, tier)
  const gives = givesOf(w)
  // his stroll ends here (or starts again): the ground's changes it made up to now become his
  let cur = inv
  const ends = what === 'toolStart' || what === 'prompt' || what === 'ask' || what === 'turnEnd'
  if (ends && places) cur = applyEdits(cur, strollDone(l, places, g0, now), seed, wf)
  // untouched ground in the desert or the badlands: its block under the top is the biome's (sandstone, terracotta)
  if (!cur.zone && underOf(w.biome) !== 'dirt') cur = { ...cur, zone: zone0(underOf(w.biome)) }
  const zone = (): Zone => zoneOf(cur)
  const out = (p: Omit<InvPlan, 'zone'>): { inv: Inv; plan: InvPlan } => ({ inv: cur, plan: { ...p, zone: cur.zone } })
  // his walk (events.ts moveAfter) over the ground as it is now; its climbs' changes are his at once (drops in, blocks
  // out), and the band draws each when he gets there (walk.edits)
  const move = (j: Job | undefined, gather = false, toHouse?: boolean, way: { dest?: number; fill?: boolean } = {}): InvPlan['moved'] => {
    if (!places) return undefined
    const m = moveAfter(l, what, now, j, places, gather, toHouse, { g0, g: groundFacts(cur, tier), seed: `${seed}|${now}`, ...way })
    if (m.walk && m.walk.edits) cur = applyEdits(cur, m.walk.edits, seed, wf)
    return m
  }
  // a walk that could not get there (stuck in the trench: no staircase allowed, nothing to pillar on): he does nothing
  // at the place he never reached (no tree chopped, no block placed nor broken from inside the trench); what
  // this event took for the job goes back, and only his climbs' changes on the way stay his
  const shut = (moved: InvPlan['moved']): boolean => !!(moved && moved.walk && moved.walk.stuck)
  const undo = (snap: Inv, moved: InvPlan['moved']): Inv => applyEdits(snap, moved && moved.walk ? moved.walk.edits : null, seed, wf)
  // he chops his tree for wood (an edit whose block he lacks): its logs when it stands; while the sapling grows back
  // there is nothing to chop, and he stands
  const chopFor = (): { inv: Inv; plan: InvPlan } => {
    const snap = cur
    const c = chop(cur, w.wood, now, seed)
    if (c === cur) return out({ did: 'none', moved: move('build', false, false, { dest: places ? places.plot : undefined }) })
    cur = c
    const moved = move('build', true)
    if (shut(moved)) { cur = undo(snap, moved); return out({ did: 'none', moved }) }
    return out({ did: 'gather', gather: true, moved })
  }
  if (what === 'toolStart' && job === 'build') {
    if (house) {
      // the house's next block, from his inventory (crafted from what he has when he must)
      const snap = cur
      const got = take(cur, house.item, 1, w.wood)
      if (got) {
        cur = got
        const moved = move('build', false, true)
        if (shut(moved)) { cur = undo(snap, moved); return out({ did: 'none', moved }) }
        return out({ toHouse: true, did: 'place', block: house.tile, moved })
      }
      // he lacks it: he gathers what it is made from (his tree's wood, or the stone and sand he digs). The dig is a
      // command's, from the inventory as this event found it (its stroll's changes are applied there once, not twice)
      const by = gatherBy(house.item, gives)
      if (by === 'chop') return chopFor()
      if (by === 'dig') { const m = invPlan(inv, what, 'mine', l, now, w, seed, null, tier); return { inv: m.inv, plan: { ...m.plan, job: 'mine' } } }
      // his world cannot give it (another wood, sand where there is none, bricks, wool): the house waits for it (/hb house
      // says why), and the edit places planks in his trench as it does without a house
    }
    // the last dug cell of his trench (on top of column 0 while nothing is dug), from where he reaches it
    const hole = holeSpot(zone())
    const stand = hole && places && Number.isFinite(places.zone) ? standFor(hole, places.zone!, zone()) : null
    const dest = stand ? stand.x : places ? places.plot : undefined
    if (hole === null) return out({ did: 'none', moved: move('build', false, false, { dest }) })
    const snap = cur
    const got = takeSomePlanks(cur, w.wood)
    if (got) {
      cur = got.inv
      const moved = move('build', false, false, { dest })
      if (shut(moved)) { cur = undo(snap, moved); return out({ did: 'none', moved }) }
      // the dig order goes back to it: the next command digs it out first
      cur = { ...cur, zone: putInHole(zoneOf(cur), hole, got.id) }
      if (moved && moved.walk) {
        const wk = moved.walk
        const L = wk.path && wk.path.length ? wk.path[wk.path.length - 1]! : null
        if (L && stand && stand.c === hole[0]) {
          // the hole is the cell he stands in: as the game lets him, he jumps and places it under his feet (a pillar
          // jump), and lands on it (no pop up without a jump)
          const [tl, xl, yl] = L
          moved.walk = { ...wk, path: [...wk.path!, [tl + 150, xl, yl - 7.5], [tl + 300, xl, yl - 10], [tl + PILLAR_MS, xl, yl - B]], acts: [...(wk.acts ?? []), { t0: tl, t1: tl + PILLAR_MS, kind: 'pillar', item: got.id, dir: 1 }], edits: [...(wk.edits ?? []), { c: hole[0], r: hole[1], from: 'air', to: got.id, t: Math.round(wk.t0 + tl + PILLAR_PUT_MS) }] }
        } else {
          // the band shows the block go in with his swing, once he is there
          moved.walk = { ...wk, edits: [...(wk.edits ?? []), { c: hole[0], r: hole[1], from: 'air', to: got.id, t: Math.round(arrival(wk) + 150) }] }
        }
      }
      return out({ did: 'place', block: got.id, cell: hole, moved })
    }
    // no planks and no logs: he chops his tree for them, when his world has one of its wood
    if (gatherBy(planksOf(w.wood), gives) === 'chop') return chopFor()
    return out({ did: 'none', moved: move('build', false, false, { dest }) })
  }
  if (what === 'toolStart' && job === 'mine') {
    // can he reach the cell from where his walk left him (his reach of two blocks)? A walk that could not get there
    // breaks nothing
    const reaches = (moved: InvPlan['moved'], cr: [number, number]): boolean => {
      if (shut(moved)) return false
      const wk = moved && moved.walk
      if (!wk || !wk.path || !wk.path.length || !places || !Number.isFinite(places.zone)) return true
      const L = wk.path[wk.path.length - 1]!
      return inReach({ c: Math.floor((L[1] - places.zone!) / B) }, Math.round(L[2] / B), cr)
    }
    const target = nextTarget(zone())
    if (target === null) {
      // the trench is dug out (six columns, then fill it back): out on its right side, every dug cell put
      // back from the far end to the plot place, then this command digs column 0's top again (the dig order starts
      // again at its first cell; one left open is passed over as dug)
      const moved = move('mine', false, undefined, { fill: true })
      cur = { ...cur, zone: restart(zone()) }
      const next = nextTarget(zone())
      return out({ did: 'fill', moved, ...(next && reaches(moved, next) ? { cell: next } : {}) })
    }
    const dest = places && Number.isFinite(places.zone) ? standFor(target, places.zone!, zone()).x : undefined
    const moved = move('mine', false, undefined, { dest })
    // a climb on the way may have changed the dig order: the command digs what is next once he is there
    const next = nextTarget(zone()) ?? target
    if (!reaches(moved, next)) return out({ did: 'none', moved })
    return out({ cell: next, moved })
  }
  if (what === 'toolStart' && job === 'web') {
    // the spyglass: made the first time he needs it, from mined copper and an amethyst shard; else he looks without it
    cur = craftOne(cur, 'spyglass', w.wood) ?? cur
    return out({ moved: move('web') })
  }
  const a = l.act ?? null
  if (what === 'toolOk' && a && a.kind === 'tool' && a.job === 'mine') {
    // a command that lasted its block's break time (from when he got to his dig spot): the block breaks, its drop is his
    const c = digDone(zone(), a, now, l.walk ? arrival(l.walk) : 0, tier, grassy(w.top))
    if (c) {
      const v = cellAt(zone(), c[0], c[1], now, grassy(w.top))
      cur = dig(cur, v, 0, seed, wf)
      cur = { ...cur, zone: withCell(zoneOf(cur), c[0], c[1], 'air') }
    }
    return out({})
  }
  if (ends) return out({ moved: move(job) })
  return out({})
}

async function applyAct($: EngineInterface, what: Parameters<typeof actAfter>[1], job?: Job): Promise<void> {
  if (!isArmed()) return
  const now = await $.clock.now()
  let held = false
  const places = await placesOf($)
  // this session's world (house.ts: kept per session) and the seed of its own rolls
  const where = await worldIdOf($)
  const seed = seedOf(where)
  const w = worldFacts(places)
  // his inventory first (inventory.ts): the stroll this event may end, the model's tools when its tier is new, then
  // what this event takes or gives, and his walk over the ground. When it cannot be read (the store is busy), nothing
  // is placed, broken or given, and he walks as on flat ground.
  let plan: InvPlan | null = null
  try {
    const live = await readLiveFacts($)
    const tier = await tierOf($)
    const still = await motionStill($)
    // (an edit: this session's house, its own design or the default it follows, gets its next block)
    const house = what === 'toolStart' && job === 'build' ? await nextHouseBlock($, where, w.wood) : null
    await changeInv($, where, (inv0) => {
      let inv = settle(inv0, live, places, now, { still, seed, wood: w.wood, tier })
      if (kitDue(where, tier)) inv = withKit(inv, tier!, winterOf(now) !== null)
      const r = invPlan(inv, what, job, live, now, w, seed, house, tier)
      plan = r.plan
      return r.inv
    })
  } catch {
    plan = null
  }
  const p = plan as InvPlan | null
  // an edit with a house to build (this session's design, or the default it follows): its next block goes on this
  // session's house, not in his trench
  if (p && p.toHouse) await buildNext($, where)
  const j = (p && p.job) ?? job
  await setLive($, (l0) => {
    // the copy of the plot the live atom held by an earlier version is not kept (the band reads his zone from his inventory)
    const { plot: _old, ...l } = l0 as typeof l0 & { plot?: unknown }
    const did = p ? p.did : what === 'toolStart' && j === 'build' ? 'none' as Did : undefined
    const moved = p && p.moved ? p.moved : places ? moveAfter(l, what, now, j, places, !!(p && p.gather), p ? !!p.toHouse : undefined) : {}
    let act = actAfter(l.act, what, now, j)
    if (act && act.kind === 'tool' && what === 'toolStart') act = { ...act, ...(did ? { did } : {}), ...(p && p.block ? { block: p.block } : {}), ...(p && p.cell ? { cell: p.cell } : {}) }
    held = !!act && act.kind === 'tool' && act.until !== undefined
    return { ...l, act, ...moved }
  })
  if (what === 'toolFailed' || held || what === 'turnEnd') await armOneShot($)
}

/** The acts noted so far have been written (a test awaits it). */
export function actsDone(): Promise<void> {
  return chain
}
