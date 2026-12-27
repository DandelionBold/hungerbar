// THE HELPERS' CREATURES in the world behind the HUD
// Each kind of helper the session
// has (look/crew.js) is a creature of the game that does what that helper does:
//   a subagent (the Agent tool)     an allay: you give it an item, it flies off, finds more and brings them back. It
//                                   appears by Steve and flies off along the band (behind the HUD where it passes), flies
//                                   about away from him while its helper works, and when it ends flies back to him with
//                                   a book (the answer) and is gone. Each keeps the place in the sky it got when it came
//                                   (look/crew.js slot). At most SHOWN.allays, then a count.
//   a workflow run                  a beehive on the ground (the left zone's free ground, near the flowers; on a narrow
//                                   band the right zone's, between the pond and the target, with a flower of its own),
//                                   one per live run (at most two); a bee per running agent (three at most, as a hive
//                                   holds) flies to the nearest flower, stays there a while, flies back with nectar and
//                                   goes in. Its honey counts the run's finished agents, up to 5: the front shows honey
//                                   at 5. A done run's hive stays a while with its honey, then goes.
//   a background job                a copper golem between a copper chest and a chest, right of the HUD and left of the
//                                   pond, carrying an item from the copper chest to the chest over and over (the game's
//                                   copper golem sorts out of copper chests into chests); its copper rusts with the job's
//                                   time. Ended, it is gone; a fully rusted one stands a moment as a statue first.
//   a watcher (Monitor)             a parrot on Steve's near shoulder (it moves with him: world.js puts it in his rig);
//                                   each report it flaps its wings; when the watcher ends it flies off. As in the game it
//                                   leaves his shoulder while he jumps or falls, and when he is hurt (world.js: it then
//                                   flies beside him, crewScene's flyer), and lands back after.
//   a teammate                      a villager at its workstation on free ground (the left zone's; on a narrow band the
//                                   right zone's): arms folded while the teammate waits, nodding while it works; gone
//                                   when the teammate ends.
// Their looks are the person's own game's (names.mjs: ent.allay*, ent.bee, ent.beeNectar, tile.hive*, ent.golem*,
// ent.copperChest, ent.chest, ent.parrot*, ent.villager*, the workstations); a creature whose pictures the pack lacks is
// left out (the Debug screen still lists its helper). Everything here is pure: crewScene returns the SVG for the
// world's layers.
//
// Every moving group carries, as its own transform (and opacity), where it is at the moment drawn, and its keyframes
// on top: with the motion held still (reduced motion stops every animation) each creature stays where it is now. The
// keyframes that every creature of a kind shares are written once (the budget is tight).
//
// The motions, from the game's models (texels; 0.5 GUI px each, as the band's other figures):
//   allay   AllayModel: its wings beat (yRot -0.61 +- 0.47 rad, a beat every 18 ticks: 0.9 s), the wing tilted 25
//           degrees (xRot 0.436); its body bobs 0.25 texel over 40 ticks (2 s); holding an item its arms reach forward
//           (xRot -60 degrees). Seen side on a wing turning about the vertical shows narrower: scaleX by its cosine.
//           The figure eight it flies while its helper works is ours (LOOP_A wide, LOOP_H tall, every LOOP_S s).
//   bee     BeeModel's flight bob: 0.9 texel over 35 ticks (1.75 s). It stays at a flower 20 s (the game's 400 ticks of
//           pollinating); inside the hive 10 s (the game keeps a bee with nectar in 2 minutes: shortened, our choice, so
//           the bees are seen). Flying 3 blocks a second (our choice).
//   golem   our choice where the game's keyframed animations were not read: it walks 1 block a second, its legs
//           swinging 25 degrees each way, a stride a second; carrying, it holds the item in front of it at chest height,
//           both arms reaching forward (80 degrees); 1 s at a chest to take or put.
//   parrot  ParrotModel standing (the shoulder pose); a report flaps its wings: three beats in FLAP_MS (our choice:
//           a parrot on the shoulder does not flap in the game). A wing beats about the body's long axis (its zRot):
//           seen side on it folds up past its hinge and back.
//   villager VillagerModel's folded arms; while its teammate works it nods, 12 degrees, once a second (our choice).
import * as K from './kit.js'
import { beeFigure } from './mobs.js'
import { ALLAY_BACK_MS, ALLAY_SPEED, ALLAY_STAY_MS, FLAP_MS, PARROT_OFF_MS, RUST, SHOWN, WATCH_MS, agentEnd, endOf, runState, rustStage } from './crew.js'

const B = 8
/** The bees' flight, GUI px a second (3 blocks a second, our choice), their time at a flower and in the hive. */
export const BEE_SPEED = 24, BEE_FLOWER_MS = 20_000, BEE_HIVE_MS = 10_000
/** The copper golem's walk (GUI px a second: a block a second), and its time at a chest. */
export const GOLEM_SPEED = 8, GOLEM_AT_MS = 1_000
/** The golems' lane, from its copper chest's left edge (GUI px): where a golem stands at the copper chest (xa) and at
 *  the chest (xb), the chest's left edge, the lane's width. A golem is 5.5 px wide, a chest 7. */
export const LANE = { xa: 11, xb: 25.5, chest: 29, w: 36 }
/** The allays' loop while their helper works: a figure eight 2 x LOOP_A wide and 2 x LOOP_H tall every LOOP_S s. */
export const LOOP_S = 8, LOOP_H = 2, LOOP_A = 6
/** The professions the villagers take, in turn, and each one's workstation. */
export const TRADES = [['cartographer', 'tile.cartographyTable'], ['fletcher', 'tile.fletchingTable'], ['toolsmith', 'tile.smithingTable']]
/** What the golems carry (plain items of a chest; the cheapest pictures). */
const ITEMS = ['stick', 'wheatSeeds', 'arrow']

/** Where an allay is on its figure eight at u (0..1 of a loop), from where the loop begins, and which way it faces: x
 *  A(1 - cos 2 pi u), y LOOP_H sin 4 pi u (the keyframes' own curve: two cosine swings, the second a quarter ahead). */
export const loopAt = (u, A) => [A * (1 - Math.cos(2 * Math.PI * u)), LOOP_H * Math.sin(4 * Math.PI * u), (((u % 1) + 1) % 1) < 0.5 ? 1 : -1]

/** Where an allay is (GUI px) at time t: out from S to Q (where its loop begins), then on its loop (A wide). out: its
 *  flight's ms. */
export function allayAt(a, t, S, Q, A) {
  const out = Math.max(1000, (Math.hypot(Q[0] - S[0], Q[1] - S[1]) / ALLAY_SPEED) * 1000)
  const age = t - a.t0
  if (age < out) { const k = Math.max(0, age / out); return { x: S[0] + (Q[0] - S[0]) * k, y: S[1] + (Q[1] - S[1]) * k - 6 * Math.sin(Math.PI * k), f: Q[0] >= S[0] ? 1 : -1, out } }
  const [dx, dy, f] = loopAt((((age - out) / 1000) % LOOP_S) / LOOP_S, A)
  return { x: Q[0] + dx, y: Q[1] + dy, f, out }
}
/** An allay's place in the sky (its slot, kept from when it came): where its loop begins, and the loop's width. */
export function allayPlace(slot, sky) {
  const [ra, rb] = sky, top = Number(sky[2]) || 0, span = Math.max(8, rb - ra), A = Math.max(2, Math.min(LOOP_A, span / 8 - 2))
  // (its head 2.5 px over its middle and the loop LOOP_H each way: never past the band's top; sky[2]: where the sky's
  // top is, in the window world the band's sky over the ground)
  return { Q: [ra + ((slot % SHOWN.allays) + 0.5) * (span / SHOWN.allays) - A, top + 6 + (slot % 2) * 3], A }
}

/** The bee's cycle for one hive: out to the flower, at the flower, back, inside; ms of each and the whole. */
export function beeCycle(hx, fx) {
  const fly = Math.max(800, (Math.abs(fx - hx) / BEE_SPEED) * 1000)
  return { fly, at: BEE_FLOWER_MS, home: BEE_HIVE_MS, D: 2 * fly + BEE_FLOWER_MS + BEE_HIVE_MS }
}
/** Where a bee is in its cycle at ms m: its x share of the way (0 at the hive, 1 at the flower), whether it carries
 *  nectar, whether it is inside. */
export function beeAt(cy, m) {
  const t = ((m % cy.D) + cy.D) % cy.D
  if (t < cy.fly) return { k: t / cy.fly, nectar: false, inside: false, f: 1 }
  if (t < cy.fly + cy.at) return { k: 1, nectar: false, inside: false, f: 1, at: true }
  if (t < 2 * cy.fly + cy.at) return { k: 1 - (t - cy.fly - cy.at) / cy.fly, nectar: true, inside: false, f: -1 }
  return { k: 0, nectar: true, inside: true, f: -1 }
}
/** A bee's own lane (0..2) from its agent's id: kept when another bee of its hive comes or goes. */
export const beeLane = (id) => K.hashStr('bee|' + id) % 3

/** The golem's cycle between its chests (xa, xb: where it stands at each): take at A, walk to B carrying, put, walk
 *  back. Each part's start and the whole, ms. */
export function golemCycle(xa, xb) {
  const walk = Math.max(500, (Math.abs(xb - xa) / GOLEM_SPEED) * 1000)
  return { take: 0, go: GOLEM_AT_MS, put: GOLEM_AT_MS + walk, back: 2 * GOLEM_AT_MS + walk, D: 2 * GOLEM_AT_MS + 2 * walk, walk }
}
/** Where the golem is at ms m of its cycle: x, facing, walking, carrying. */
export function golemAt(cy, xa, xb, m) {
  const t = ((m % cy.D) + cy.D) % cy.D
  if (t < cy.go) return { x: xa, f: -1, walking: false, carry: t >= 600 }
  if (t < cy.put) return { x: xa + ((xb - xa) * (t - cy.go)) / cy.walk, f: 1, walking: true, carry: true }
  if (t < cy.back) return { x: xb, f: 1, walking: false, carry: t - cy.put < 600 }
  return { x: xb - ((xb - xa) * (t - cy.back)) / cy.walk, f: -1, walking: true, carry: false }
}
/** A golem's own share of the cycle (0..2, thirds) and its item, from its job's id: kept when another golem goes. */
export const golemKey = (id) => K.hashStr('golem|' + id) % 3
/** Its own share of the cycle (0..1), from its job's id: golems started together walk apart, and keep their places. */
export const golemShift = (id) => (K.hashStr('walk|' + id) % 997) / 997

const f2 = (v) => (+v).toFixed(2)

/**
 * The creatures' SVG. ctx: { d, P, W, gy, now, live, slow, dim, crew (look/crew.js, pruned), total ({ subs }: how many
 * there are before the budget's crew.few), sprite(d, name, mine), phased, oneShot, routeKeys, stepKeys (world.js's),
 * steve: { x, y, f } (where his feet are now, and which way he faces), spots: { hives: [x], villagers: [x], flowers:
 * [x], farm?, lane (the golems' copper chest's x, or null) } (ground left free, GUI px), sky: [ra, rb] (the span of sky
 * away from him where the allays fly about), rightX (where the right zone begins) }.
 * Returns { back, front, mobs, shoulder (Steve's rig, texels: the parrot on his near shoulder), flyer (the parrot flying,
 * GUI px about its middle, for world.js to place by him when it leaves his shoulder), watch (the way he turns to watch
 * an allay fly off, or 0), notes }.
 */
export function crewScene(ctx) {
  const { d, P, W, gy, now, live, dim, crew, sprite, phased, oneShot, routeKeys, stepKeys, steve, spots } = ctx
  const SINE = ctx.SINE || 'linear'
  let back = '', front = '', mobs = '', shoulder = '', flyer = '', watch = 0
  const notes = []
  // a picture goes into the picture's defs only when it is drawn (the budget is tight): has() only asks the pack
  const sp = (n) => sprite(d, n, false), has = (n) => !!K.tex(n)
  const at = (x, y, inner, sc = 0.5) => `<g transform="translate(${f2(x)} ${f2(y)}) scale(${sc})">${inner}</g>`
  const keyOnce = new Set(), key = (name, css) => { if (!keyOnce.has(name)) { keyOnce.add(name); d.style(css) } }
  // gone at t: one shared keyframe, each its own delay (with the motion held still it stays until the next drawing)
  const fade = (t) => { key(`${P}-fo`, `@keyframes ${P}-fo{0%,99.9%{opacity:1}100%{opacity:0}}`); return `animation:${P}-fo .01s linear 1 both;animation-delay:${((t - now) / 1000).toFixed(3)}s` }
  const tr = (x, y) => `translate(${f2(x)} ${f2(y)})`
  // a spot in the right zone (the git columns stand there, drawn after the ground's other pieces)
  const rightZone = (x) => Number.isFinite(ctx.rightX) && x >= ctx.rightX - 11

  // ---------- allays ----------
  const allays = crew.subs.filter((a) => (a.slot ?? 0) < SHOWN.allays)
  const total = Math.max(crew.subs.length, (ctx.total && ctx.total.subs) || 0)
  if (allays.length && has('ent.allayHead') && has('ent.allayBody') && has('ent.allayWing')) {
    const aH = sp('ent.allayHead'), aB = sp('ent.allayBody'), aC = has('ent.allayCloak') ? sp('ent.allayCloak') : null, aA = has('ent.allayArm') ? sp('ent.allayArm') : null, aW = sp('ent.allayWing')
    const S = [steve.x, gy - 14 + steve.y]
    // (the book only once an allay brings one back)
    const book = allays.some((a) => a.end !== undefined && a.end <= now) ? K.item(d, 'book') : null
    // its wings beat and its body bobs, the game's way (phased by the clock: one rule for all)
    // (the wing's class and keyframes are ${P}-alw: ${P}-aw is the HUD's air row timers, look/hud.js AW_CSS,
    // in the same picture when the band draws its own world; with both, the wings stopped and a gone bubble could stay)
    if (live) {
      key(`${P}-alw`, `@keyframes ${P}-alw{0%,100%{transform:scale(.99,1) rotate(25deg)}50%{transform:scale(.47,1) rotate(25deg)}}@keyframes ${P}-ab{0%,100%{transform:translate(0,0)}50%{transform:translate(0,.25px)}}` +
        `.${P}-alw{${phased(`${P}-alw`, 0.9, now, 0, SINE)}}.${P}-ab{${phased(`${P}-ab`, 2, now, 0, SINE)}}`)
    }
    // one allay, texels, facing right, its origin at its body's top centre; holding: its arms forward with the book
    const fig = (holding) => {
      const wing = (far) => `<g transform="translate(-.6 0)"${far ? ' opacity=".85"' : ''}><g${live ? ` class="${P}-alw"` : ' transform="scale(.8 1) rotate(25)"'}>${K.use(aW.href, -8, 1)}</g></g>`
      const arm = (near) => aA ? `<g transform="translate(0 .5)${holding ? ' rotate(-60)' : ''}">${K.use(aA.href, -1, -0.5)}${near && holding && book ? `<g transform="translate(-1.6 2.6) scale(.4)">${K.use(book)}</g>` : ''}</g>` : ''
      return `<g${live ? ` class="${P}-ab"` : ''}>` + wing(true) + arm(false) + K.use(aB.href, -1, 0) + (aC ? `<g transform="translate(-1.2 -.2) scale(1.2 1.08)">${K.use(aC.href)}</g>` : '') + K.use(aH.href, -2.5, -5) + arm(true) + wing(false) + '</g>'
    }
    let fl0 = null, ho0 = null
    const flierOf = () => (fl0 !== null ? fl0 : (fl0 = fig(false))), holderOf = () => (ho0 !== null ? ho0 : (ho0 = fig(true)))
    // a helper just sent off: he turns to watch its allay fly away (look/crew.js arms a drawing when that ends)
    const fresh = allays.find((a) => a.end === undefined && now - a.t0 < WATCH_MS)
    if (fresh) watch = allayPlace(fresh.slot ?? 0, ctx.sky).Q[0] >= S[0] ? 1 : -1
    let loopKeys = false
    allays.forEach((a) => {
      const slot = a.slot ?? 0, { Q, A } = allayPlace(slot, ctx.sky)
      const ended = a.end !== undefined && a.end <= now
      if (!ended) {
        const p = allayAt(a, now, S, Q, A)
        if (!live) { mobs += at(p.x, p.y, `<g transform="scale(${p.f} 1)">${flierOf()}</g>`); return }
        // the loop while its helper works: a figure eight about where it began, two cosine swings shared by every allay
        // (x over LOOP_S, y over half of it a quarter ahead), each allay its own phase; it faces the way it flies
        if (!loopKeys) {
          loopKeys = true
          key(`${P}-alx${Math.round(A * 10)}`, `@keyframes ${P}-alx${Math.round(A * 10)}{0%,100%{transform:translate(0,0)}50%{transform:translate(${2 * A}px,0)}}@keyframes ${P}-aly{0%,100%{transform:translate(0,-${LOOP_H}px)}50%{transform:translate(0,${LOOP_H}px)}}@keyframes ${P}-alf{0%,49.999%{transform:scale(1,1)}50%,100%{transform:scale(-1,1)}}`)
        }
        const age = now - a.t0, inLoop = age >= p.out
        const into = (age - p.out) / 1000 // s into its loop (less than 0: it is still on its way there)
        // (each swing at its own time into the loop; while it flies out, the delay is how long until the loop begins)
        const dl = (n, per, lead, timing) => { const t = into + lead; return `animation:${n} ${per}s ${timing} infinite;animation-delay:${(t >= 0 ? -(t % per) : -t).toFixed(3)}s` }
        // where it is on its loop now (or where the loop begins, facing the way it flies out, while on its way)
        const [lx, ly, lf] = inLoop ? loopAt(((into % LOOP_S) / LOOP_S), A) : [0, 0, p.f]
        const loop = `<g class="${P}-m" transform="${tr(lx, 0)}" style="${dl(`${P}-alx${Math.round(A * 10)}`, LOOP_S, 0, SINE)}"><g class="${P}-m" transform="${tr(0, ly)}" style="${dl(`${P}-aly`, LOOP_S / 2, LOOP_S / 8, SINE)}">` +
          `<g transform="scale(.5)"><g class="${P}-m" transform="scale(${lf} 1)" style="${dl(`${P}-alf`, LOOP_S, 0, 'linear')}">${flierOf()}</g></g></g></g>`
        if (inLoop) { mobs += `<g transform="${tr(Q[0], Q[1])}">${loop}</g>`; return }
        // out: from him to where its loop begins (an arc), then the loop (its keyframes wait until it gets there)
        const nm = `${P}-ao${slot}`
        d.style(routeKeys(nm, [0, 0.25, 0.5, 0.75, 1].map((k) => [k * p.out, S[0] + (Q[0] - S[0]) * k, S[1] + (Q[1] - S[1]) * k - 6 * Math.sin(Math.PI * k)]), p.out))
        mobs += `<g class="${P}-m" transform="${tr(p.x, p.y)}" style="${oneShot(nm, p.out / 1000, age)}">${loop}</g>`
        return
      }
      // its helper is done: it flies back to him with a book (the answer), stays by him a moment, and is gone
      const P0 = allayAt(a, a.end, S, Q, A), dest = [steve.x + 7 * (steve.f || 1), gy - 13 + steve.y], f = dest[0] >= P0.x ? 1 : -1
      const since = now - a.end, T = ALLAY_BACK_MS + ALLAY_STAY_MS, k = Math.min(1, since / ALLAY_BACK_MS)
      const x = P0.x + (dest[0] - P0.x) * k, y = P0.y + (dest[1] - P0.y) * k
      if (!live) { mobs += at(x, y, `<g transform="scale(${f} 1)">${holderOf()}</g>`); return }
      const nm = `${P}-ar${slot}`
      d.style(routeKeys(nm, [[0, P0.x, P0.y], [ALLAY_BACK_MS, dest[0], dest[1]], [T, dest[0], dest[1]]], T))
      mobs += `<g class="${P}-m" style="${fade(a.end + T)}"><g class="${P}-m" transform="${tr(x, y)}" style="${oneShot(nm, T / 1000, since)}"><g transform="scale(${0.5 * f} .5)">${holderOf()}</g></g></g>`
    })
    // more than are drawn: the count, in the game's stack-count style (white, its dark shadow), clear of the clouds' top
    if (total > allays.length) mobs += `<g transform="translate(${f2(Math.min(W - 2, ctx.sky[1] + 2))} ${(Number(ctx.sky[2]) || 0) + 3}) scale(.5)">${K.text(String(total), 0, 0, { defs: d, align: 'right', shadow: true })}</g>`
  } else if (crew.subs.length) notes.push('allays: no pictures in the pack')

  // ---------- beehives and their bees ----------
  const runs = crew.runs.slice(-SHOWN.hives)
  let bee = null, beeN = null
  runs.forEach((r, i) => {
    const hx = spots.hives[i]
    if (hx === undefined || !has('tile.hive')) { notes.push(`hive ${i + 1}: ${has('tile.hive') ? 'no free ground' : 'no picture'}`); return }
    const s = runState(r, now)
    // its front shows honey once it is full (honey level 5), as the game's beehive_front_honey
    // (in the right zone it stands in front of the git columns there, as the target does)
    const hive = `<g${dim}>` + at(hx, gy - B, K.use(sp(s.honey >= 5 && has('tile.hiveHoney') ? 'tile.hiveHoney' : 'tile.hive').href)) + '</g>'
    if (rightZone(hx)) front += hive; else back += hive
    // the nearest flower; where the band shows none, his wheat (bees fly over crops in the game too)
    const fx = spots.flowers.length ? spots.flowers.reduce((b, x) => (Math.abs(x - hx) < Math.abs(b - hx) ? x : b)) : Number.isFinite(spots.farm) ? spots.farm : null
    if (fx === null || !has('ent.bee')) return
    const cy = beeCycle(hx, fx), y0 = gy - 6, y1 = gy - 9
    // (the game's bee model, look/mobs.js, the page's: its body bobbing and nodding, its wings beating; with
    // pollen on it coming home; drawn where the flat picture's middle was)
    void bee; void beeN
    const figs = (nectar, f) => `<g transform="translate(${f < 0 ? -3 : 3} 5.25)">${beeFigure(d, P, `${P}-m`, now, live, f < 0 ? 'L' : 'R', nectar)}</g>`
    const xOf = (k) => hx + 4 + (fx - hx) * k
    // the bees of its running agents (three at most, as a hive holds), and those of agents just done flying home
    const bees = r.a.filter((a) => { const e = agentEnd(a, now); return e === undefined || e > now - cy.fly }).slice(-3)
    // (its bob is the model's own now: look/mobs.js beeFigure)
    const bob = ''
    // one cycle as keyframes, shared by the hive's bees (each its own phase and lane): out, a wobble at the flower,
    // back with nectar, in
    const nm = `${P}-bc${i}`, D = cy.D
    let cycleKeys = false
    bees.forEach((a) => {
      // its own lane: a little higher and further along at the flower, the same whichever bees come and go
      const j = beeLane(a.id), lane = (inner) => `<g transform="${tr((j - 1) * 3, -j * 2.5)}">${inner}</g>`
      const e = agentEnd(a, now)
      if (e !== undefined && e <= now) {
        // done: from where it was, home, and in
        const b0 = beeAt(cy, e - a.t0)
        if (b0.inside) return
        const since = now - e, T = Math.max(300, b0.k * cy.fly), x0 = xOf(b0.k)
        if (since >= T) return
        if (!live) { mobs += lane(at(x0 + (hx + 4 - x0) * (since / T), y1, figs(true, -1), 1)); return }
        const hn = `${P}-bh${i}${j}`
        d.style(routeKeys(hn, [[0, x0, y1], [T, hx + 4, y0]], T))
        mobs += lane(`<g class="${P}-m" style="${fade(e + T)}"><g class="${P}-m" transform="${tr(x0 + (hx + 4 - x0) * (since / T), y1)}" style="${oneShot(hn, T / 1000, since)}"><g${bob}>${figs(true, -1)}</g></g></g>`)
        return
      }
      const m = now - a.t0, b = beeAt(cy, m)
      if (!live) { if (!b.inside) mobs += lane(at(xOf(b.k), y1, figs(b.nectar, b.f), 1)); return }
      if (!cycleKeys) {
        cycleKeys = true
        const w = (t, x, y) => [t, x, y]
        const path = [w(0, xOf(0), y0), w(cy.fly * 0.5, xOf(0.5), y1 - 3), w(cy.fly, xOf(1), y1)]
        for (let k = 1; k <= 8; k++) path.push(w(cy.fly + (cy.at * k) / 8, xOf(1) + (k % 2 ? 1.5 : -1), y1 - (k % 3) * 0.7))
        path.push(w(cy.fly + cy.at + cy.fly * 0.5, xOf(0.5), y1 - 3), w(2 * cy.fly + cy.at, xOf(0), y0), w(D, xOf(0), y0))
        d.style(routeKeys(nm, path, D) +
          stepKeys(`${nm}p`, [[0, 1], [cy.fly + cy.at, 0]], D, (v) => `opacity:${v}`) +
          stepKeys(`${nm}n`, [[0, 0], [cy.fly + cy.at, 1], [2 * cy.fly + cy.at, 0]], D, (v) => `opacity:${v}`))
      }
      const ph = (n) => phased(n, D / 1000, now, -a.t0 / 1000)
      // where it is now, and which picture shows now (with nectar, or none inside)
      const yNow = b.inside || b.k === 0 ? y0 : y1
      mobs += lane(`<g class="${P}-m" transform="${tr(xOf(b.k), yNow)}" style="${ph(nm)}"><g${bob}><g class="${P}-m"${b.nectar || b.inside ? ' opacity="0"' : ''} style="${ph(`${nm}p`)}">${figs(false, 1)}</g>` +
        `<g class="${P}-m"${b.nectar && !b.inside ? '' : ' opacity="0"'} style="${ph(`${nm}n`)}">${figs(true, -1)}</g></g></g>`)
    })
  })

  // ---------- copper golems between a copper chest and a chest ----------
  const jobs = crew.jobs.slice(-SHOWN.golems)
  const x0 = spots.lane ?? null
  if (jobs.length && x0 !== null && has('ent.golemHead') && has('ent.golemBody') && has('ent.golemArm') && has('ent.golemLeg')) {
    const copper = has('ent.copperChest') ? sp('ent.copperChest') : null, plain = has('ent.chest') ? sp('ent.chest') : copper
    const xa = x0 + LANE.xa, xb = x0 + LANE.xb, cy = golemCycle(xa, xb), D = cy.D
    // it takes from the copper chest (left) and puts into the chest (right), as the game's copper golem sorts
    if (copper) front += `<g${dim}>` + at(x0, gy - 7, K.use(copper.href)) + (plain ? at(x0 + LANE.chest, gy - 7, K.use(plain.href)) : '') + '</g>'
    let keys = false
    jobs.forEach((j) => {
      const e = endOf(j, now), runMs = (e === null ? now : e) - j.t0, st = rustStage(runMs), sfx = RUST[st], gk = golemKey(j.id)
      const part = (n) => (has(n + sfx) ? sp(n + sfx) : sp(n))
      const head = part('ent.golemHead'), body = part('ent.golemBody'), arm = part('ent.golemArm'), leg = part('ent.golemLeg')
      // (only from the pack: our own drawings have no such item)
      const itN = ITEMS[gk], it = K.tex('item.' + itN) ? K.item(d, itN) : null
      const shift = golemShift(j.id) * D, m = (e === null ? now : e) - j.t0 + shift, g = golemAt(cy, xa, xb, m)
      const moving = live && e === null
      const ph = (n) => phased(n, D / 1000, now, (-j.t0 + shift) / 1000)
      if (moving && !keys) {
        keys = true
        key(`${P}-gml`, `@keyframes ${P}-gml{0%,100%{transform:rotate(25deg)}50%{transform:rotate(-25deg)}}@keyframes ${P}-gmr{0%,100%{transform:rotate(-25deg)}50%{transform:rotate(25deg)}}` +
          `.${P}-gml{${phased(`${P}-gml`, 1, now, 0, SINE)}}.${P}-gmr{${phased(`${P}-gmr`, 1, now, 0, SINE)}}`)
        // one cycle, shared by every golem (each its own third of it): its place, its facing, its arms forward while it
        // carries (the item in its hands), its legs swinging while it walks
        d.style(routeKeys(`${P}-gmc`, [[0, xa, 0], [cy.go, xa, 0], [cy.put, xb, 0], [cy.back, xb, 0], [D, xa, 0]], D) +
          stepKeys(`${P}-gmf`, [[0, -1], [cy.go, 1], [cy.back, -1]], D, (f) => `transform:scale(${f},1)`) +
          stepKeys(`${P}-gma`, [[0, 0], [600, -80], [cy.put + 600, 0]], D, (v) => `transform:rotate(${v}deg)`) +
          stepKeys(`${P}-gmi`, [[0, 0], [600, 1], [cy.put + 600, 0]], D, (v) => `opacity:${v}`) +
          stepKeys(`${P}-gmw`, [[0, 0], [cy.go, 1], [cy.put, 0], [cy.back, 1]], D, (v) => `opacity:${v}`) +
          stepKeys(`${P}-gms`, [[0, 1], [cy.go, 0], [cy.put, 1], [cy.back, 0]], D, (v) => `opacity:${v}`))
      }
      const anim = (n) => (moving ? ` class="${P}-m" style="${ph(`${P}-${n}`)}"` : '')
      // texels, facing right, the feet on y 24 at x 0: each part as it is now, its keyframes on top
      const carry = g.carry && e === null, walking = g.walking && e === null
      const armG = (near) => `<g transform="translate(0 14)"><g${anim('gma')} transform="rotate(${carry ? -80 : 0})">${K.use(arm.href, -2, -1)}` +
        (near && it ? `<g${anim('gmi')}${carry ? '' : ' opacity="0"'}><g transform="translate(-3.2 6) scale(.4)">${K.use(it)}</g></g>` : '') + '</g></g>'
      const legG = (cls) => `<g transform="translate(0 19)"><g class="${P}-${cls}">${K.use(leg.href, -2, 0)}</g></g>`
      const legS = () => `<g transform="translate(0 19)">${K.use(leg.href, -2, 0)}</g>`
      // its legs: swinging while it walks, still while it stands (the far leg is the near leg's picture, in the shade)
      const legs = (far) => {
        const still = legS(), swing = legG(far ? 'gmr' : 'gml')
        const inner = moving ? `<g${anim('gmw')}${walking ? '' : ' opacity="0"'}>${swing}</g><g${anim('gms')}${walking ? ' opacity="0"' : ''}>${still}</g>` : still
        return far ? `<g opacity=".8">${inner}</g>` : inner
      }
      const fig = armG(false) + legs(true) + K.use(body.href, -3, 13) + legs(false) + K.use(head.href, -5, 0) + armG(true)
      // its job ended: an oxidized one stands as a statue a moment where it stopped (no motion); any other is gone
      if (e !== null && st < 3) return
      front += `<g${dim}><g${anim('gmc')} transform="${tr(g.x, 0)}"><g transform="translate(0 ${gy - 12}) scale(.5)"><g${anim('gmf')} transform="scale(${g.f} 1)">${fig}</g></g></g></g>`
    })
  } else if (jobs.length) notes.push(x0 === null ? 'golems: no ground by the pond' : 'golems: no pictures in the pack')

  // ---------- the parrot on his shoulder ----------
  const watcher = crew.watches.filter((w) => endOf(w, now) === null).slice(-1)[0]
  const gone = crew.watches.filter((w) => endOf(w, now) !== null && endOf(w, now) + PARROT_OFF_MS > now).slice(-1)[0]
  if ((watcher || gone) && has('ent.parrot')) {
    const par = sp('ent.parrot'), wing = has('ent.parrotWing') ? sp('ent.parrotWing') : null
    // in his rig (texels from his head's top centre, facing right): its feet on his shoulder (the body's top, y 8), over
    // his middle; its wing hinged at its top (-1.24 + 4, 0.94). A beat folds the wing up past its hinge and back (its
    // zRot seen side on), three beats in a flap
    const flapK = (n, beats) => `@keyframes ${n}{${Array.from({ length: beats }, (_, b) => { const p = (q) => +((b + q) / beats * 100).toFixed(2); return `${p(0)}%{transform:scale(1,1)}${p(0.5)}%{transform:scale(1,-1)}` }).join('')}100%{transform:scale(1,1)}}`
    const wingAt = (attrs) => (wing ? `<g transform="translate(2.76 .94)"><g${attrs}>${K.use(wing.href, -4, -1)}</g></g>` : '')
    const body = `<g transform="translate(-5 -7)">${K.use(par.href)}</g>`
    if (live) key(`${P}-pw`, flapK(`${P}-pw`, 1))
    // flying (off his shoulder, or away): its wings beating, the game's flying parrot
    const flying = body + wingAt(live ? ` class="${P}-m" style="animation:${P}-pw .4s linear infinite"` : ' transform="scale(1 -1)"')
    if (watcher) {
      const last = watcher.pings.filter((p) => p <= now && now - p < FLAP_MS).slice(-1)[0]
      let w = wingAt('')
      if (last !== undefined && live) { key(`${P}-pf`, flapK(`${P}-pf`, 3)); w = wingAt(` class="${P}-m" style="${oneShot(`${P}-pf`, FLAP_MS / 1000, now - last)}"`) }
      shoulder = body + w
      flyer = `<g transform="scale(.5)">${flying}</g>`
    } else if (gone && live) {
      // the watcher ended: it flies off his shoulder, up and away, flapping, and is gone
      const e = endOf(gone, now), since = now - e, f = steve.f || 1
      const xs = steve.x, ys = gy - 16 + steve.y, nm = `${P}-po`, k = Math.min(1, since / PARROT_OFF_MS)
      d.style(routeKeys(nm, [[0, xs, ys], [PARROT_OFF_MS * 0.5, xs + f * 14, ys - 8], [PARROT_OFF_MS, xs + f * 34, ys - 14]], PARROT_OFF_MS))
      mobs += `<g class="${P}-m" style="${fade(e + PARROT_OFF_MS)}"><g class="${P}-m" transform="${tr(xs + f * 34 * k, ys - 14 * k)}" style="${oneShot(nm, PARROT_OFF_MS / 1000, since)}"><g transform="scale(${0.5 * f} .5)">${flying}</g></g></g>`
    }
  } else if (watcher) notes.push('parrot: no picture in the pack')

  // ---------- villagers at their workstations ----------
  const mates = crew.mates.filter((m) => m.end === undefined || m.end > now).slice(-SHOWN.villagers)
  const vOK = has('ent.villBody') && has('ent.villHead')
  mates.forEach((m, i) => {
    const x = spots.villagers[i]
    if (x === undefined || !vOK) { notes.push(`villager ${i + 1}: ${vOK ? 'no free ground' : 'no picture'}`); return }
    const vb = sp('ent.villBody'), vh = sp('ent.villHead')
    const [trade, table] = TRADES[i % TRADES.length]
    const opt = (n) => (has(n) ? sp(n) : null)
    const ws = opt(table), ob = opt('ent.villBody-' + trade), oh = opt('ent.villHead-' + trade)
    if (ws) { const w = `<g${dim}>${at(x, gy - B, K.use(ws.href))}</g>`; if (rightZone(x)) front += w; else back += w }
    let nod = ''
    if (m.busy && live) { key(`${P}-vnd`, `@keyframes ${P}-vnd{0%,40%,100%{transform:rotate(0deg)}20%{transform:rotate(12deg)}}`); nod = ` class="${P}-m" style="${phased(`${P}-vnd`, 1, now, i * 0.3, SINE)}"` }
    // facing its workstation (on its left), its neck at y 0, feet on the ground (y 24)
    const fig = K.use(vb.href, -4, -1) + (ob ? K.use(ob.href, -4, -1) : '') + `<g${nod}>${K.use(vh.href, -5, -11)}${oh ? K.use(oh.href, -5, -11) : ''}</g>`
    front += `<g${dim}><g transform="translate(${x + 12} ${gy - 12}) scale(-.5 .5)">${fig}</g></g>`
  })

  return { back, front, mobs, shoulder, flyer, watch, notes }
}
