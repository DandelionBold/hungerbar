// Steve's walking: where he is at any moment. Pure ES module, shared by the look (to draw him) and the hooks (to know
// where a new walk starts and when he arrives). He walks across the whole band,
// and he may be partly hidden behind the HUD while he does.
//
// A walk is { x0, x1, t0, W }: from x0 to x1 (GUI px, in a band W GUI px wide), starting at t0 (epoch ms), at the game's
// walking speed. Now a walk over the ground he digs carries its route (look/ground.js route: path [[ms, x, y]...],
// acts, edits): his feet follow the ground's top, he falls into holes, jumps one block up, jumps over a narrow hole, and
// climbs out of a deep one (a staircase or a pillar), which takes its own time. Once Claude's turn has ended and he is
// home, he strolls: a closed loop from home through spots across the whole band and back, with a pause at each spot,
// repeating; strollFrom is when the loop starts. Over a dug trench the stroll is worked out lap by lap (ground.js
// strollPlan): a lap that climbs out changes the ground for the next.
import * as K from './kit.js'
import { B, depthOf, JUMP, lapAt, pathAt, SPEED, STRIDE_MS, strollPlan, touched } from './ground.js'
import { STAY } from './idle.js'

export { JUMP, SPEED, STRIDE_MS }

/** When a walker going from x0 (at t0) to x1 (at t1) passes the middle of [lo, hi], or null if he never does. */
export function passAt(x0, x1, t0, t1, lo, hi) {
  const mid = (lo + hi) / 2
  if (x1 === x0 || (mid - x0) * (mid - x1) > 0) return null
  return t0 + ((mid - x0) / (x1 - x0)) * (t1 - t0)
}
/** When a walk ends (its route's end, climbs and all). */
export const arrival = (w) => (Array.isArray(w.path) && w.path.length ? w.t0 + w.path[w.path.length - 1][0] : w.t0 + Math.abs(w.x1 - w.x0) / SPEED)
/** Where a walk has him at t, in a band W wide (a walk noted in a band of another width is scaled to it). */
export function walkAt(w, t, W) {
  const k = W && w.W ? W / w.W : 1
  if (Array.isArray(w.path) && w.path.length) return pathAt(w.path, t - w.t0).x * k
  const a = arrival(w)
  const u = a > w.t0 ? Math.min(1, Math.max(0, (t - w.t0) / (a - w.t0))) : 1
  return (w.x0 + (w.x1 - w.x0) * u) * k
}

/** His stroll in a band laid out as `places` ({ W, home, xMin, xMax }): legs of { x0, x1, t0, t1, p1 } in ms from the
 *  loop's start (walking t0..t1, standing t1..p1), and the loop's length D. The same band gives the same stroll. */
export function stroll(places) {
  const { W, home, xMin, xMax } = places
  const r = K.rng(K.hashStr(`stroll|${Math.round(W)}|${Math.round(home)}`))
  // (the window world: places.hide is the chat column, which his looking spots keep out of; he walks across
  // behind it, hidden there, but never stops there)
  const hide = Array.isArray(places.hide) && places.hide[1] > places.hide[0] ? places.hide : null
  const gap = hide ? Math.max(0, Math.min(xMax, hide[1]) - Math.max(xMin, hide[0])) : 0
  const anywhere = () => { const x = xMin + r() * (xMax - xMin - gap); return hide && x >= hide[0] ? x + gap : x }
  // the visits, each with its job and how long he stays; a job the band has no room for is left out
  let stops = [{ act: 'look', x: anywhere(), ms: 2000 + r() * 3000 }]
  if (Number.isFinite(places.pond)) stops.push({ act: 'fish', x: places.pond, ms: STAY.fish })
  stops.push({ act: 'look', x: anywhere(), ms: 2000 + r() * 3000 })
  if (Number.isFinite(places.farm)) stops.push({ act: 'farm', x: places.farm, ms: STAY.farm })
  // (the composter's block beside the farm, and the craft corner in the house's spot, where the window has them)
  if (Number.isFinite(places.compost)) stops.push({ act: 'compost', x: places.compost, ms: STAY.compost })
  if (Number.isFinite(places.range)) stops.push({ act: 'archery', x: places.range, ms: 8_000 })
  // (card 22: his mine right of the dig zone, on his way back from the range, where the window has one)
  // (his animals' ground between the range and his mine, where the window has one: he comes to it from the
  // range, so his wolf stops on his right, away from the mine's steps)
  if (Number.isFinite(places.pen)) stops.push({ act: 'pen', x: places.pen, ms: STAY.pen })
  if (Number.isFinite(places.mine)) stops.push({ act: 'mine', x: places.mine, ms: STAY.mine })
  // (the garden by the house, on his way from the farm to his tree, where the window has one)
  if (Number.isFinite(places.garden)) stops.push({ act: 'garden', x: places.garden, ms: STAY.garden })
  if (Number.isFinite(places.tree)) stops.push({ act: 'chop', x: places.tree, ms: STAY.chop })
  if (Number.isFinite(places.craft)) stops.push({ act: 'craft', x: places.craft, ms: STAY.craft })
  // in the window he visits his home side's spots first, then crosses behind the chat once to the other side's, and
  // comes back: the chat is crossed twice a loop, not at every visit
  if (hide) { const side = (x) => (x < hide[0] ? -1 : 1), hs = side(home); stops = [...stops.filter((s) => side(s.x) === hs), ...stops.filter((s) => side(s.x) !== hs)] }
  stops.push({ act: 'rest', x: home, ms: 6_000 })
  const legs = []
  let x = home, t = 0
  for (const s of stops) {
    const dur = Math.abs(s.x - x) / SPEED
    legs.push({ x0: x, x1: s.x, t0: t, t1: t + dur, p1: t + dur + s.ms, act: s.act })
    t += dur + s.ms
    x = s.x
  }
  return { D: t, legs }
}
/** Where the stroll has him ms into it (it repeats; one worked out over the ground: its laps, then its loop). */
export function strollAt(s, ms) {
  if (s.plan) { const l = lapAt(s.plan, ms); return pathAt(l.lap.path, l.at).x }
  const m = ((ms % s.D) + s.D) % s.D
  for (const L of s.legs) {
    if (m < L.t1) return L.x0 + (L.x1 - L.x0) * ((m - L.t0) / Math.max(1, L.t1 - L.t0))
    if (m < L.p1) return L.x1
  }
  return s.legs[0].x0
}
/** The ground for the routes (ground.js): the band's dig zone where its last drawing put it (places.zone), the spans no
 *  staircase digs into (places.keep), and g's zone, blocks and tier. Null without a zone (flat ground). */
export function groundOf(places, g) {
  return places && Number.isFinite(places.zone) && g ? { zx: places.zone, keep: places.keep || [], z: g.z || null, blocks: g.blocks || {}, tier: g.tier || 'stone', top: places.top } : null
}
/** The floor's drop under the ground's top at x (GUI px), or 0 on flat ground. */
export function floorAt(gr, x) { return gr && gr.z ? depthOf(gr.z, Math.floor((x - gr.zx) / B + 1e-9)) * B : 0 }
/** His feet's drop under the ground's top at t on a walk (GUI px, + down): along its route; after it, the floor where it
 *  left him, as the ground now stands. */
export function feetAt(w, t, places, g) {
  const gr = groundOf(places, g)
  if (w && Array.isArray(w.path) && w.path.length && t < arrival(w)) return pathAt(w.path, t - w.t0).y
  return floorAt(gr, w ? walkAt(w, t, places ? places.W : w.W) : places ? places.plot : 0)
}
/** The stroll that starts where his last walk left him (the loop comes back there). With the ground (g: { z, blocks,
 *  tier }, the band's zone in places), over a touched zone, it is walked over the ground lap by lap: plan (ground.js
 *  strollPlan), and D and legs are its repeating lap's. origin: when it began (it seeds his climbs). */
export function strollFor(walk, places, g, origin = 0) {
  const home = walk ? walkAt(walk, Number.MAX_SAFE_INTEGER, places.W) : places.home
  const flat = stroll({ ...places, home })
  const gr = groundOf(places, g)
  if (!gr || !touched(gr.z)) return flat
  const plan = strollPlan(flat, { x: home, y: floorAt(gr, home) }, gr, origin)
  return { D: plan.loop.D, legs: plan.loop.legs, plan }
}
/** Where Steve is at t, { x, y } (y: his feet's drop under the ground's top): strolling once strollFrom has come, else
 *  where his last walk has him, else at his plot. g: the ground (strollFor). */
export function steveAt(walk, strollFrom, places, t, g) {
  const along = (s, ms) => {
    if (!s.plan) { const x = strollAt(s, ms); return { x, y: floorAt(groundOf(places, g), x) } }
    const l = lapAt(s.plan, ms)
    return pathAt(l.lap.path, l.at)
  }
  if (strollFrom != null && t >= strollFrom) return along(strollFor(walk, places, g, strollFrom), t - strollFrom)
  // a session that has had no walk and no turn yet: he strolls from the start of time, so the hooks and the look agree
  if (!walk && strollFrom == null) return along(strollFor(null, places, g, 0), t)
  if (walk) return { x: walkAt(walk, t, places.W), y: feetAt(walk, t, places, g) }
  return { x: places.plot, y: floorAt(groundOf(places, g), places.plot) }
}
/** Where Steve is at t, across the band (steveAt's x). */
export function steveX(walk, strollFrom, places, t, g) {
  return steveAt(walk, strollFrom, places, t, g).x
}
/** (card 17): the first moment in [from, to) that his stroll brings him within `reach` of x on the ground
 *  (an item lying there is picked up then: the game takes an item whose box is within a block of his), or null. Each
 *  leg is taken as his straight walk from x0 to x1, then his stay at x1 (over a dug trench the legs' x are the route's
 *  ends; what lies by his house is far from the trench). Pure. */
export function passBy(walk, strollFrom, places, g, x, from, to, reach = B + 4) {
  if (strollFrom == null || !(to > from) || !places) return null
  const s = strollFor(walk, places, g, strollFrom)
  if (!(s.D > 0)) return null
  const first = (legs, base) => {
    for (const L of legs) {
      const a = base + L.t0, b = base + L.t1, c = base + L.p1
      if (b > from && a < to) {
        const lo = Math.min(L.x0, L.x1) - reach, hi = Math.max(L.x0, L.x1) + reach
        if (x >= lo && x <= hi) {
          // (walking: when the gap to x first closes to reach; standing by it from the start: at once)
          const d0 = Math.abs(L.x0 - x), at = d0 <= reach ? a : a + ((d0 - reach) / Math.max(1e-6, Math.abs(L.x1 - L.x0))) * (b - a)
          const t = Math.max(from, at)
          if (t < Math.min(b, to) && Math.abs(walkLegX(L, t - base) - x) <= reach + 0.01) return t
        }
      }
      if (c > from && b < to && Math.abs(L.x1 - x) <= reach) return Math.max(from, b)
    }
    return null
  }
  let base = strollFrom
  if (s.plan) for (const lap of s.plan.pre) { const t = first(lap.legs, base); if (t !== null) return t; base += lap.D; if (base >= to) return null }
  for (let k = Math.max(0, Math.floor((from - base) / s.D)); base + k * s.D < to && k < 10_000; k++) { const t = first(s.legs, base + k * s.D); if (t !== null) return t }
  return null
}
const walkLegX = (L, ms) => (ms <= L.t0 ? L.x0 : ms >= L.t1 ? L.x1 : L.x0 + (L.x1 - L.x0) * ((ms - L.t0) / Math.max(1e-6, L.t1 - L.t0)))
