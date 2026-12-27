// The ground Steve digs and walks over
// (a reach of two blocks; "both with random events" to get out of a
// hole; six columns long, then he fills it back). Pure ES module, shared by the look (world.js draws it) and the hooks
// (events.ts and steve.ts decide it), so both agree on the ground, on where he is and on when he gets there.
//
// THE ZONE: the columns in front of his plot place, side-on. Column 0 is the old plot column (world.js PX), column i
// stands at PX + i * 8. Columns 0 to 5 are the dig zone (the trench); -2, -1, 6 and 7 are kept as well, for the cells a
// staircase out of the trench breaks just outside it. Each column has four rows: 0 above the ground (air, or a block an
// edit placed on top), 1 the ground's top block (grass), 2 the block under it (dirt), 3 the stone (the band shows its top
// half, its last 4 px). Below row 3 there is always more stone. A cell is 'air' or a block's id: 'grass', 'dirt' and
// 'stone' as the ground has them, or a block he placed (dirt, cobble, sand, planks...). A refilled top cell is bare
// dirt until the grass grows back onto it (grass[col], epoch ms).
//
// HIS FEET: a column's floor is the top of its first solid cell from the top: depth -1 on a block on top, 0 on the
// ground, 3 in a column dug through the stone. Positions are GUI px (x across the band, y his feet's drop under the
// ground's top, + down); times are ms.
//
// THE GAME'S FACTS used here (minecraft.wiki: Walking, Jumping, Falling, Breaking, Placement; the working guide's
// mc-player.md): walking 4.317 blocks a second; a jump lifts him 1.25 blocks and lasts 0.6 s (12 ticks), so he climbs one
// block at a time (his feet come back down through one block up at about 8.1 ticks, 0.405 s: a step up and a pillar
// jump land then); a walking jump clears a gap of two blocks; a fall of 3
// blocks or less does no harm; gravity 0.08 blocks a tick with 2% drag, so a fall of 1, 2, 3 blocks takes about 0.23,
// 0.34, 0.43 s; a held use places a block every 4 ticks; survival waits 5 ticks before the next block starts to break; a
// block's break time is ceil(hardness x 30 / the tool's speed) ticks with the right tool.
import * as K from './kit.js'

/** A block, GUI px. */
export const B = 8
/** The game's walking speed, 4.317 blocks a second, at 8 GUI px a block: GUI px per ms. */
export const SPEED = (4.317 * 8) / 1000
/** One full stride (both legs) at that speed: 0.55 s, 18.9 px, so the feet never slide. */
export const STRIDE_MS = 550
/** The jump: 1.25 blocks high (10 GUI px), 0.6 s from take-off to landing (the game's 12 ticks). */
export const JUMP = { h: 10, ms: 600 }
/** A jump up onto a block one higher: he lands on it as his feet come back down through it (8.1 ticks: 0.42 blocks a
 *  tick at take-off, less 0.08 a tick, times 0.98). */
export const STEP_MS = 405
/** A pillar jump: up, the block placed under him at the top of the jump, landed on it (the same 8.1 ticks). */
export const PILLAR_MS = 405
/** When in a pillar jump the block goes under him. */
export const PILLAR_PUT_MS = 250
/** A held use places a block every 4 ticks. */
export const PLACE_MS = 200
/** Up a ladder: about 2.35 blocks a second [likely], GUI px a ms. */
export const LADDER_SPEED = (2.35 * 8) / 1000
/** Survival waits 5 ticks after a block breaks before the next one starts. */
export const DELAY_MS = 250
/** A fall of n blocks (n = 1, 2, 3, 4), ms. */
export const FALL_MS = [0, 230, 340, 430, 500]
export const fallMs = (n) => FALL_MS[Math.max(0, Math.min(4, Math.round(n)))]

// ---------- the zone ----------
/** The first column kept, how many are kept, the rows of each, the dig zone's columns (0 to ZONE - 1). */
export const COL0 = -2, NCOL = 10, NROW = 4, ZONE = 6
const NAT = ['air', 'grass', 'dirt', 'stone']
/** The block under the top where a biome's is not dirt (look/world.js BIOMES under): the desert's sandstone, the
 *  badlands' terracotta. */
export const UNDER = { desert: 'sandstone', badlands: 'terracotta' }
export const underOf = (biome) => UNDER[biome] || 'dirt'
/** The ground's own cell at a row (rows past the kept ones are stone; above the ground is air; row 2 the biome's block
 *  under the top, dirt where it has none). */
export const natural = (r, under) => (r <= 0 ? 'air' : r === 2 && under ? under : NAT[r] || 'stone')
const natOf = (z, r) => (r === 2 && z && z.under ? z.under : NAT[r])
/** The ground's own cell at row r of zone z. */
export const naturalIn = (z, r) => (r < 0 ? 'air' : r >= NROW ? 'stone' : natOf(z, r))
export const inWin = (c) => Number.isInteger(c) && c >= COL0 && c < COL0 + NCOL
/** The untouched ground (under: the biome's block under the top, underOf; kept as z.under when it is not dirt). */
export function zone0(under) {
  const u = under && under !== 'dirt' ? under : null
  const cells = []
  for (let c = 0; c < NCOL; c++) for (let r = 0; r < NROW; r++) cells.push(r === 2 && u ? u : NAT[r])
  return u ? { cells, grass: {}, under: u } : { cells, grass: {} }
}
/** A cell (outside the kept columns: the ground's own). */
export function cellOf(z, c, r) {
  if (r < 0) return 'air'
  if (r >= NROW) return 'stone'
  if (!z || !inWin(c)) return natOf(z, r)
  return z.cells[(c - COL0) * NROW + r] || natOf(z, r)
}
/** The zone with one cell changed (a cell outside the kept ones stays the ground's). Breaking the cell the dig order is
 *  at moves the order on past it (z.at); any other change leaves the order where it is, so a block his climbs put in
 *  the trench behind it stays there and the next command digs on (a pillar out of the trench no longer sends
 *  him back to dig column 0 again). Pure. */
export function withCell(z, c, r, v) {
  if (!inWin(c) || r < 0 || r >= NROW) return z
  const z0 = z || zone0(), cells = [...z0.cells]
  cells[(c - COL0) * NROW + r] = v
  const grass = { ...z0.grass }
  if (r === 1) delete grass[c]
  let at = z0.at
  if (!solid(v)) { const nt = nextTarget(z0); if (nt && nt[0] === c && nt[1] === r) at = idxOf(c, r) + 1 }
  const out = { ...z0, cells, grass }
  if (solid(v) && Array.isArray(z0.lad)) { const lad = z0.lad.filter(([a, b]) => !(a === c && b === r)); if (lad.length) out.lad = lad; else delete out.lad }
  if (Number.isInteger(at)) out.at = at
  else delete out.at
  return out
}
export const solid = (v) => !!v && v !== 'air'
/** (card 5: a ladder only if he has wood for sticks and ladders, else the steps and jumps): the
 *  ladders hung on the back wall of the trench's open cells, as [c, r]. A ladder stays where he hung it (the game's
 *  stays too); a block put back into its cell takes it down first (it drops, and he picks it up). */
export const ladderAt = (z, c, r) => !!z && Array.isArray(z.lad) && z.lad.some(([a, b]) => a === c && b === r)
export function withLadder(z, c, r, on) {
  const z0 = z || zone0(), lad = (z0.lad || []).filter(([a, b]) => !(a === c && b === r))
  if (on && inWin(c) && r >= 1 && r < NROW && !solid(cellOf(z0, c, r))) lad.push([c, r])
  const out = { ...z0 }
  if (lad.length) out.lad = lad
  else delete out.lad
  return out
}
/** A column's floor: the depth of his feet standing in it (-1 on a block on top, 0 on the ground, 3 at the most). */
export function depthOf(z, c) { for (let r = 0; r < NROW; r++) if (solid(cellOf(z, c, r))) return r - 1; return NROW - 1 }
/** A cell as it stands at t: a refilled top cell is grass again once the grass has grown back onto it (grassy: the
 *  biome's top is a grass block; bare dirt elsewhere stays dirt). */
export function cellAt(z, c, r, t, grassy = true) {
  const v = cellOf(z, c, r)
  return r === 1 && v === 'dirt' && grassy && z && z.grass && Number.isFinite(z.grass[c]) && t >= z.grass[c] ? 'grass' : v
}
/** Does the zone differ from the untouched ground? */
export const touched = (z) => !!z && z.cells.some((v, i) => v !== natOf(z, i % NROW))
/** The blocks a cell may hold as kept (anything else is not kept). */
export const CELL_RE = /^(air|grass|dirt|stone|cobble|sand|redSand|sandstone|terracotta|stoneBricks|planks(Birch|Spruce|Cherry|Acacia)?|log(Birch|Spruce|Cherry|Acacia)?)$/
const okCell = (v) => typeof v === 'string' && CELL_RE.test(v)
/** A stored zone as kept, or null. A plot kept by an earlier version (one column: [above, top, under]) is column 0 of an untouched
 *  zone, the stone under it as it was. Pure. */
export function zoneFrom(v) {
  if (v && typeof v === 'object' && !Array.isArray(v) && Array.isArray(v.cells) && v.cells.length === NCOL * NROW && v.cells.every(okCell)) {
    const grass = {}
    if (v.grass && typeof v.grass === 'object') for (const [k, t] of Object.entries(v.grass)) { const c = Number(k); if (inWin(c) && typeof t === 'number' && Number.isFinite(t)) grass[c] = t }
    const out = { cells: [...v.cells], grass }
    if (v.under === 'sandstone' || v.under === 'terracotta') out.under = v.under
    if (Number.isInteger(v.at) && v.at >= 0 && v.at <= ORDER.length) out.at = v.at
    if (Array.isArray(v.lad)) { const lad = v.lad.filter((p) => Array.isArray(p) && inWin(p[0]) && Number.isInteger(p[1]) && p[1] >= 1 && p[1] < NROW && !solid(out.cells[(p[0] - COL0) * NROW + p[1]])).map((p) => [p[0], p[1]]); if (lad.length) out.lad = lad }
    return out
  }
  if (Array.isArray(v) && v.length === 3 && v.every(okCell)) { let z = zone0(); v.forEach((x, r) => { z = withCell(z, 0, r, x) }); return z }
  return null
}

// ---------- the dig order and his reach ----------
/** The cells a command digs, in order: a block placed on top of column 0, then column by column, each column's top,
 *  the block under it, then its stone. */
export const ORDER = (() => { const o = [[0, 0]]; for (let c = 0; c < ZONE; c++) for (let r = 1; r < NROW; r++) o.push([c, r]); return o })()
const idxOf = (c, r) => ORDER.findIndex((cr) => cr[0] === c && cr[1] === r)
/** Where the dig order stands: the index of the cell it digs from (z.at: moved on as the cell it is at breaks, moved back
 *  by an edit's block, to the start by the fill). A zone kept without it (before this fix): its first solid cell's. */
export function cursorOf(z) {
  if (z && Number.isInteger(z.at)) return Math.max(0, Math.min(ORDER.length, z.at))
  for (let i = 0; i < ORDER.length; i++) if (solid(cellOf(z, ORDER[i][0], ORDER[i][1]))) return i
  return ORDER.length
}
/** The next cell a command digs: the first that is not air in the dig order from where it stands (an edit's block comes
 *  out again first; a block his climbs left behind it stays), or null when the zone is dug out (the next command fills
 *  it back). Pure. */
export function nextTarget(z) { for (let i = cursorOf(z); i < ORDER.length; i++) { const cr = ORDER[i]; if (solid(cellOf(z, cr[0], cr[1]))) return cr } return null }
/** Where an edit's block goes: the last dug cell of the dig order behind where it stands (the hole), which is on top of
 *  column 0 while nothing is dug; null when there is none. Pure. */
export function holeSpot(z) { for (let i = cursorOf(z) - 1; i >= 0; i--) { const cr = ORDER[i]; if (!solid(cellOf(z, cr[0], cr[1]))) return cr } return null }
/** An edit's block put in the hole: the dig order goes back to it, so the next command digs it out first. Pure. */
export function putInHole(z, cr, v) {
  const k = cursorOf(z), i = idxOf(cr[0], cr[1]), z1 = withCell(z, cr[0], cr[1], v)
  return i >= 0 ? { ...z1, at: Math.min(k, i) } : z1
}
/** The zone filled back: the dig order starts again at its first cell. Pure. */
export const restart = (z) => (z ? { ...z, at: 0 } : z)
/** Where he stands to dig (or place into) a cell, with his reach of two blocks: column 0's top and the
 *  block under it from the plot place on the grass (column -1); column 0's stone from inside column 0 (he digs down
 *  under his own feet and drops as it breaks); any other column's cells from the column before it, at its floor (the
 *  trench's floor, 3 deep: the top just above his head, the dirt at his head, the stone at his body). A stone whose
 *  column before stands too high to reach it from (put back to the ground by a pillar) he digs from inside its own
 *  column, as column 0's (z: the zone as it stands; without it the column before counts as dug). x: GUI px, 2 px from
 *  the wall he faces (zx: column 0's left edge). */
export function standFor(cr, zx, z) {
  const [c, r] = cr
  if (r === 3 && (c === 0 || (z !== undefined && depthOf(z, c - 1) < 1))) return { c, x: zx + c * B + 4 }
  if (c === 0) return { c: -1, x: zx - 2 }
  return { c: c - 1, x: zx + c * B - 2 }
}
/** Is a cell within his reach, standing in column s.c with his feet at depth d? Only a cell in the column next to his
 *  (the one he faces), or the one under his own feet; at most two blocks below his feet, at his body, or just above
 *  his head. Pure. */
export function inReach(s, d, cr) {
  const [c, r] = cr, dc = c - s.c
  if (!(dc === 1 || dc === -1 || (dc === 0 && r === d + 1))) return false
  return r >= d - 2 && r <= d + 2
}

// ---------- break times ----------
/** The tools' mining speeds by tier (minecraft.wiki Breaking; onyx is the mod's name for Fable's netherite). */
export const SPEEDS = { wood: 2, stone: 4, copper: 5, iron: 6, diamond: 8, onyx: 9, netherite: 9, gold: 12 }
// (card 15: a pumpkin, hardness 1, the axe's: minecraft.wiki Pumpkin)
// (card 22 and the pond's clay: the ores 3, an amethyst cluster 1.5, clay 0.6, the shovel's: minecraft.wiki
// Coal Ore, Iron Ore, Copper Ore, Gold Ore, Amethyst Cluster, Clay)
const HARD = { grass: 0.6, dirt: 0.5, sand: 0.5, redSand: 0.5, stone: 1.5, cobble: 2, stoneBricks: 1.5, sandstone: 0.8, terracotta: 1.25, planks: 2, log: 2, pumpkin: 1,
  coalOre: 3, ironOre: 3, copperOre: 3, goldOre: 3, amethystCluster: 1.5, clay: 0.6 }
const TOOL = { grass: 'shovel', dirt: 'shovel', sand: 'shovel', redSand: 'shovel', planks: 'axe', log: 'axe', pumpkin: 'axe', clay: 'shovel' }
/** A cell's kind (any planks are planks, any log a log). */
export const kindOf = (v) => (/^planks/.test(v) ? 'planks' : /^log/.test(v) ? 'log' : v)
/** The right tool for a block: a shovel for the ground, an axe for wood, the pickaxe for stone and the rest. */
export const toolFor = (v) => TOOL[kindOf(v)] || 'pickaxe'
/** What a command takes to break, as in an earlier version (events.ts BREAK_MS: grass 0.9 s, dirt 0.75 s, planks 3 s, the hand's
 *  times), and stone or cobblestone with the model's pickaxe. */
const HAND = { grass: 900, dirt: 750, sand: 750, redSand: 750, planks: 3000, log: 3000 }
/** A block's break time, ms: a command's (as above), or with the right tool at the model's tier (a staircase's). */
export function breakMs(v, tier, rightTool = false) {
  const k = kindOf(v), h = HARD[k] ?? 1.5
  if (!rightTool && HAND[k] !== undefined) return HAND[k]
  const sp = SPEEDS[tier] ?? 4
  const ticks = sp / h / 30 >= 1 ? 0 : Math.ceil((h * 30) / sp)
  return Math.max(50, ticks * 50)
}

// ---------- blocks he can place ----------
/** What he places to pillar up: dirt first, then cobblestone. */
export const PILLAR_BLOCKS = ['dirt', 'cobble']
/** What he fills the trench back with: dirt first, then cobblestone, then the other blocks his trench gives (sand,
 *  sandstone, terracotta). Not his planks, logs or stone bricks: those are for his edits and his house. */
export const FILL_BLOCKS = ['dirt', 'cobble', 'sand', 'redSand', 'sandstone', 'terracotta']
const pickBlock = (blocks, list) => list.find((id) => (blocks[id] || 0) > 0) || null
/** What breaking a cell gives that he can place again: a grass block drops dirt (the biome's sand where the top is
 *  sand); the stone's cobblestone or ore is the inventory's roll, so it is not counted on the way. top: the biome's top. */
export function dropOf(v, top) {
  if (v === 'grass') return top === 'sand' ? 'sand' : top === 'redSand' ? 'redSand' : 'dirt'
  return FILL_BLOCKS.includes(v) ? v : null
}

// ---------- where he walks: falls, jumps, climbs ----------
/** The column x is in, walking in dir (on a column's edge: the one he is leaving). */
const colAt = (zx, x, dir) => (dir > 0 ? Math.floor((x - zx) / B + 1e-9) : Math.ceil((x - zx) / B - 1e-9) - 1)
/** Is a column kept clear of digging (the farm, the house, the pond, the tree, the sign's spot, the bed: g.keep)? */
const kept = (g, c) => (g.keep || []).some(([a, b]) => g.zx + c * B < b && a < g.zx + (c + 1) * B)
function mover(g, x, y, t) {
  return { g, z: g.z || null, blocks: { ...(g.blocks || {}) }, t, x, y, path: [[t, x, y]], acts: [], edits: [], stuck: false, short: false }
}
const r2 = (v) => Math.round(v * 100) / 100
function pt(m) { m.path.push([r2(m.t), r2(m.x), r2(m.y)]) }
function walkTo(m, x) { if (Math.abs(x - m.x) < 0.005) return; m.t += Math.abs(x - m.x) / SPEED; m.x = x; pt(m) }
const dep = (m, c) => (Number.isFinite(m.g.zx) ? depthOf(m.z, c) : 0)
/** Onto the floor under him: a fall when he is above it, a step up when the ground came up under him. */
function land(m) {
  if (!Number.isFinite(m.g.zx)) return
  const fy = depthOf(m.z, colAt(m.g.zx, m.x, 1)) * B
  if (m.y < fy - 0.01) { const n = (fy - m.y) / B; m.t += fallMs(Math.ceil(n)); m.y = fy; pt(m) }
  else if (m.y > fy + 0.01) { m.t += 50; m.y = fy; pt(m) }
}
/** A jump's arc from where he stands to (x1, y1), over ms, its top 1.25 blocks over where he took off. */
function arc(m, x1, y1, ms) {
  const x0 = m.x, y0 = m.y, t0 = m.t, top = y0 - JUMP.h
  for (const u of [0.25, 0.5]) { m.t = t0 + u * JUMP.ms; m.x = x0 + (x1 - x0) * ((u * JUMP.ms) / ms); m.y = y0 - JUMP.h * 4 * u * (1 - u); pt(m) }
  m.t = t0 + ms; m.x = x1; m.y = y1; pt(m)
  void top
}
/** He walks from where he is to x1 over the ground: down into a hole is a fall; one block up a walking jump; a hole one
 *  or two blocks wide on flat ground he jumps over; two blocks up or more he climbs (a staircase or a pillar). */
function go(m, x1, seed) {
  const g = m.g
  if (!Number.isFinite(g.zx)) { walkTo(m, x1); return }
  for (let guard = 0; guard < 400 && !m.stuck && Math.abs(x1 - m.x) > 0.005; guard++) {
    const dir = x1 > m.x ? 1 : -1
    const c = colAt(g.zx, m.x, dir), d = Math.round(m.y / B)
    const xb = g.zx + (dir > 0 ? c + 1 : c) * B
    if ((x1 - xb) * dir <= 0) { walkTo(m, x1); break }
    const n = c + dir, dn = dep(m, n)
    if (dn === d) { walkTo(m, xb); continue }
    if (dn > d) {
      // a hole: one or two blocks wide with flat ground beyond, and he is going past it: he jumps over (a walking jump
      // covers 2.6 blocks); else he walks off the edge and falls in
      let w = 0
      while (w < 3 && dep(m, n + w * dir) > d) w++
      const far = xb + dir * w * B
      if (w <= 2 && dep(m, n + w * dir) === d && (x1 - far) * dir > 1) {
        const off = Math.abs(xb - m.x) < 4 ? m.x : xb - dir * 4
        walkTo(m, off)
        // he lands on the flat ground past it (not beyond it, nor past where he is going)
        let run = 0
        while (run < NCOL && dep(m, n + (w + run) * dir) === d) run++
        let x = off + dir * SPEED * JUMP.ms
        if ((x - (far + dir * (run * B - 0.5))) * dir > 0) x = far + dir * (run * B - 0.5)
        if ((x - x1) * dir > 0) x = x1
        if ((x - far) * dir < 0.5) x = far + dir * 0.5
        arc(m, x, m.y, JUMP.ms)
        continue
      }
      walkTo(m, xb)
      const F = fallMs(dn - d)
      // he keeps walking as he falls, up to where he is going or the far wall of the hole
      let run = 0
      while (run < NCOL && dep(m, n + run * dir) === dn) run++
      const room = Math.min(Math.abs(x1 - xb), run * B - 1)
      const adv = Math.max(0, Math.min(SPEED * F, room))
      const t0 = m.t
      m.t = t0 + F / 2; m.x = xb + dir * adv / 2; m.y = d * B + (dn - d) * B * 0.25; pt(m)
      m.t = t0 + F; m.x = xb + dir * adv; m.y = dn * B; pt(m)
      continue
    }
    if (dn === d - 1) { stepUp(m, xb, dir, x1); continue }
    climb(m, c, d, dir, xb, seed)
  }
}
/** A walking jump onto the block one higher ahead: off half a block before the edge, landing on it (short of the next
 *  wall, and of where he is going). */
function stepUp(m, xb, dir, x1) {
  const off = Math.abs(xb - m.x) < 4 ? m.x : xb - dir * 4
  walkTo(m, off)
  const n = colAt(m.g.zx, xb, dir), dn = dep(m, n)
  let x = off + dir * SPEED * STEP_MS
  // he lands on the block's top: within the run of columns at its height (short of a wall after it, and not past its
  // edge into the air: from there he walks on, or off)
  let run = 1
  while (run < NCOL && dep(m, n + run * dir) === dn) run++
  const edge = xb + dir * (run * B - (dep(m, n + run * dir) < dn ? 2 : 1))
  if ((x - edge) * dir > 0) x = edge
  if ((x - x1) * dir > 0) x = x1
  if ((x - xb) * dir < 0.5) x = xb + dir * 0.5
  arc(m, x, m.y - B, STEP_MS)
}
/** He is at the foot of a wall two blocks high or more: he gets out at random (seeded by the moment and the spot), by a
 *  staircase or a pillar. A staircase breaks the wall's cells so each rise
 *  is one block, then he jumps up step by step; it never digs into the farm, the house, the pond, the tree, the sign's
 *  spot or the bed, nor outside the kept columns: then he pillars. A pillar: he jumps and places a block he has under
 *  his feet, once per block of height (dirt first, then cobblestone); with nothing to place he digs a staircase. With
 *  neither, he cannot get out there (stuck). */
function climb(m, c, d, dir, xb, seed) {
  const g = m.g
  const steps = []
  let cur = c, cd = d, z = m.z, stairOk = true
  for (let k = 0; k < 6; k++) {
    const n = cur + dir, dn = depthOf(z, n)
    if (dn >= cd - 1) break
    if (!inWin(n) || kept(g, n)) { stairOk = false; break }
    const rows = []
    for (let r = Math.max(dn + 1, 0); r <= cd - 1; r++) rows.push(r)
    if (rows[0] < cd - 2) { stairOk = false; break } // a cell over his reach
    for (const r of rows) z = withCell(z, n, r, 'air')
    steps.push({ n, rows })
    cur = n; cd -= 1
  }
  const top = Math.max(0, dep(m, c + dir))
  const need = d - top
  // (card 5): with ladders (crafted from his wood's sticks) he hangs them on the back wall of the column he is in,
  // from its floor up to the ground beside it, and climbs; the ladders already there are used again
  const missing = []
  for (let r = top + 1; r <= d; r++) if (!ladderAt(m.z, c, r)) missing.push(r)
  if (need > 0 && inWin(c) && !kept(g, c) && d <= NROW - 1 && (m.blocks.ladder || 0) >= missing.length) { ladderUp(m, c, d, top, dir, missing.reverse()); return }
  const have = PILLAR_BLOCKS.reduce((a, id) => a + (m.blocks[id] || 0), 0)
  const pillarOk = need > 0 && have >= need && !kept(g, c) && inWin(c)
  const coin = K.rng(K.hashStr(`exit|${seed}|${Math.round(m.t)}|${c}|${dir}`))() < 0.5 ? 'stair' : 'pillar'
  const kind = coin === 'stair' ? (stairOk ? 'stair' : pillarOk ? 'pillar' : null) : (pillarOk ? 'pillar' : stairOk ? 'stair' : null)
  if (!kind) { m.stuck = true; return }
  if (kind === 'pillar') {
    // by the wall: up a block a jump, the block put under his feet at the top of each
    walkTo(m, xb - dir * 2)
    for (let k = 0; k < need; k++) pillarStep(m, c, dir, PILLAR_BLOCKS, (cc, t) => grassBack(seed, cc, t))
    return
  }
  for (const s of steps) {
    const wall = g.zx + (dir > 0 ? s.n : s.n + 1) * B
    const foot = wall - dir * 2
    if (Math.abs(m.x - foot) > 0.01) walkTo(m, foot)
    s.rows.forEach((r, i) => {
      const v = cellOf(m.z, s.n, r), ms = breakMs(v, g.tier, true)
      if (i > 0) { m.t += DELAY_MS; pt(m) }
      m.acts.push({ t0: r2(m.t), t1: r2(m.t + ms), kind: 'dig', tool: toolFor(v), cell: [s.n, r], dir })
      m.t += ms; pt(m)
      m.edits.push({ c: s.n, r, from: v, to: 'air', t: r2(m.t) })
      m.z = withCell(m.z, s.n, r, 'air')
      // its drop is his at once, so he can place it later on the same way (the fill)
      const drop = dropOf(v, g.top)
      if (drop) m.blocks[drop] = (m.blocks[drop] || 0) + 1
    })
    // up onto the step: he lands short of the next step's wall
    m.t += DELAY_MS; pt(m)
    const x = wall + dir * (B - 2)
    arc(m, x, m.y - B, STEP_MS)
  }
}
/** Up the ladders on the back wall of column c (card 5): each one missing hung first, from the floor (bottom first, a
 *  use each), then the climb, limbs still, at about 2.35 blocks a second [likely], to the ground beside it. */
function ladderUp(m, c, d, top, dir, rows) {
  // (in the ladder's own column, as a player climbs a ladder by walking into it)
  walkTo(m, m.g.zx + c * B + 4)
  for (const r of rows) {
    m.acts.push({ t0: r2(m.t), t1: r2(m.t + PLACE_MS), kind: 'place', item: 'ladder', cell: [c, r], dir })
    m.edits.push({ c, r, from: 'air', to: 'air', lad: 1, t: r2(m.t + 50) })
    m.z = withLadder(m.z, c, r, true)
    m.blocks.ladder = (m.blocks.ladder || 0) - 1
    m.t += PLACE_MS; pt(m)
  }
  const ms = ((d - top) * B) / LADDER_SPEED
  m.acts.push({ t0: r2(m.t), t1: r2(m.t + ms), kind: 'climb', dir })
  m.t += ms; m.y = top * B; pt(m)
}
/** He takes down the ladder in a cell he puts a block back into: it drops, and it is his again. */
function unLadder(m, c, r) {
  if (!ladderAt(m.z, c, r)) return
  m.edits.push({ c, r, from: 'air', to: 'air', lad: -1, t: r2(m.t) })
  m.z = withLadder(m.z, c, r, false)
  m.blocks.ladder = (m.blocks.ladder || 0) + 1
}
/** One pillar jump in column c: up, a block under his feet at the jump's top, landed on it. */
function pillarStep(m, c, dir, list = PILLAR_BLOCKS, grassAt = null) {
  const id = pickBlock(m.blocks, list)
  if (!id) { m.stuck = true; return false }
  const r = Math.round(m.y / B)
  m.blocks[id] -= 1
  unLadder(m, c, r)
  m.acts.push({ t0: r2(m.t), t1: r2(m.t + PILLAR_MS), kind: 'pillar', item: id, dir })
  const t0 = m.t, y0 = m.y
  m.t = t0 + 150; m.y = y0 - 7.5; pt(m)
  m.t = t0 + 300; m.y = y0 - JUMP.h; pt(m)
  const e = { c, r, from: 'air', to: id, t: r2(t0 + PILLAR_PUT_MS) }
  if (r === 1 && id === 'dirt' && grassAt) e.grass = grassAt(c, e.t)
  m.edits.push(e)
  m.z = withCell(m.z, c, r, id)
  if (e.grass) m.z = { ...m.z, grass: { ...m.z.grass, [c]: e.grass } }
  m.t = t0 + PILLAR_MS; m.y = y0 - B; pt(m)
  return true
}
/** When the grass grows back onto a dirt top he put back: a seeded 1 to 5 minutes later (per top
 *  cell). */
export function grassBack(seed, c, t) { return Math.round(t + 60_000 + K.rng(K.hashStr(`grass|${seed}|${c}|${Math.round(t)}`))() * 240_000) }

/**
 * His route from (x0, y0) to x1 over the ground g, starting at ms t0 (pure): { path: [[ms, x, y]...], acts, edits, z,
 * blocks, t, x, y, stuck }. g: { zx (column 0's left edge; absent: flat ground, the route is a plain walk), z (the zone),
 * keep ([x0, x1] spans a staircase never digs), blocks ({ id: count } he can place), tier }. acts: [{ t0, t1, kind: 'dig'
 * (tool, cell) | 'pillar' (item) | 'place' (item, cell), dir }]. edits: [{ c, r, from, to, t, grass? }] in time order:
 * the ground's changes, each when he makes it. The path's points are joined straight; a jump is three points on its arc.
 */
export function route(g, x0, y0, x1, t0 = 0, seed = '') {
  const m = mover(g || {}, x0, y0, t0)
  land(m)
  go(m, x1, seed)
  return m
}

/**
 * The fill (six columns, "then fill back"): when the zone is dug out, he gets out on its right side (a
 * staircase or a pillar, at random), then puts back every dug cell of the zone and of his staircases, from the far end
 * back to the plot place, standing on what he has just filled: a column whose holes are within his reach he fills from
 * the column on its right (a block every 4 ticks, bottom first); a deeper one he drops into and pillars up out of,
 * a block under his feet each jump. Dirt first, then cobblestone, then the ground's other blocks (FILL_BLOCKS). Short of
 * blocks, he closes the surface first: a column whose stone he cannot also afford he fills from the side down to the
 * block under the top only, so its stone's cell stays open under it (a cave, as the game leaves one), and he never
 * drops into a hole he cannot climb out of; when even the surface runs out, the cells by the plot place stay open and he
 * stops on the ground he has filled (short). Then he walks to the plot place. The dig order starts again at its first
 * cell (an open cell is passed over as dug). A dirt top he put back is bare until the grass grows back onto it
 * (edit.grass).
 */
export function fillRoute(g, x0, y0, t0 = 0, seed = '') {
  const m = mover(g || {}, x0, y0, t0)
  if (!Number.isFinite(g && g.zx)) return m
  const zx = g.zx
  land(m)
  go(m, zx + (COL0 + NCOL) * B + 2, seed)
  const grassAt = (c, t) => grassBack(seed, c, t)
  // a column's open cells from its top down (bottom first): a cell under a solid one is a cave he leaves alone
  const airRows = (c) => { const out = []; for (let r = 1; r < NROW; r++) { if (solid(cellOf(m.z, c, r))) break; out.push(r) } return out.reverse() }
  const have = () => FILL_BLOCKS.reduce((a, id) => a + (m.blocks[id] || 0), 0)
  const cols = []
  for (let c = COL0 + NCOL - 1; c >= COL0; c--) if (airRows(c).length) cols.push(c)
  if (!m.stuck && cols.length) {
    go(m, zx + (cols[0] + 1) * B + 2, seed)
    for (let c = cols[0]; c >= cols[cols.length - 1] && !m.stuck && !m.short; c--) {
      const air = airRows(c)
      if (!air.length) { go(m, zx + c * B + 2, seed); continue }
      const d1 = depthOf(m.z, c + 1)
      // the surface cells (top and the block under it) of the columns still to come, which he keeps blocks for
      let later = 0
      for (let k = c - 1; k >= COL0; k--) later += airRows(k).filter((r) => r <= 2).length
      const deep = Math.max(...air) > d1 + 2
      if (!deep || have() - later < air.length) {
        // from the column on its right: bottom first, a block every 4 ticks, facing it (a cell out of his reach stays
        // open, a cave under what he puts back)
        for (const r of air.filter((r) => r <= d1 + 2)) {
          const id = pickBlock(m.blocks, FILL_BLOCKS)
          if (!id) { m.short = true; break }
          m.blocks[id] -= 1
          unLadder(m, c, r)
          m.acts.push({ t0: r2(m.t), t1: r2(m.t + PLACE_MS), kind: 'place', item: id, cell: [c, r], dir: -1 })
          const e = { c, r, from: 'air', to: id, t: r2(m.t + 50) }
          if (r === 1 && id === 'dirt') e.grass = grassAt(c, e.t)
          m.edits.push(e)
          m.z = withCell(m.z, c, r, id)
          if (e.grass) m.z = { ...m.z, grass: { ...m.z.grass, [c]: e.grass } }
          m.t += PLACE_MS; pt(m)
        }
        if (!m.stuck && !m.short) go(m, zx + c * B + 2, seed)
      } else {
        // too deep to reach, and he has the blocks for all of it: he drops in and pillars up out of it, filling it
        // under his feet
        go(m, zx + c * B + 4, seed)
        while (!m.stuck && Math.round(m.y / B) > 0) pillarStep(m, c, -1, FILL_BLOCKS, grassAt)
        if (!m.stuck) walkTo(m, zx + c * B + 2)
      }
    }
  }
  if (!m.stuck && !m.short) go(m, zx - 2, seed)
  m.z = restart(m.z)
  return m
}

// ---------- reading a route ----------
/** Where a path has him at ms t (before it: its start; after it: its end): { x, y }. */
export function pathAt(path, t) {
  if (!path || !path.length) return null
  if (t <= path[0][0]) return { x: path[0][1], y: path[0][2] }
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i]
    if (t < b[0]) { const u = b[0] > a[0] ? (t - a[0]) / (b[0] - a[0]) : 1; return { x: a[1] + (b[1] - a[1]) * u, y: a[2] + (b[2] - a[2]) * u } }
  }
  const L = path[path.length - 1]
  return { x: L[1], y: L[2] }
}
/** The zone as it was before some changes made from it (each change undone where the zone still holds what it made). */
export function before(z, edits) {
  let cur = z
  for (let i = (edits || []).length - 1; i >= 0; i--) { const e = edits[i]; if (e.lad) { cur = withLadder(cur, e.c, e.r, e.lad < 0); continue } if (cellOf(cur, e.c, e.r) === e.to) cur = withCell(cur, e.c, e.r, e.from) }
  if (cur && z && cur !== z) cur = { ...cur, grass: { ...z.grass } }
  return cur
}
/** The zone with the changes made up to t applied. Pure. */
export function upTo(z, edits, t) {
  let cur = z
  for (const e of edits || []) {
    if (e.t > t) break
    if (e.lad) { cur = withLadder(cur, e.c, e.r, e.lad > 0); continue }
    cur = withCell(cur, e.c, e.r, e.to)
    if (e.grass) cur = { ...cur, grass: { ...cur.grass, [e.c]: e.grass } }
  }
  return cur
}

// ---------- his stroll over the ground ----------
const plans = new Map()
/**
 * His stroll over the ground (pure, kept for a few calls): the flat stroll's visits (look/walk.js stroll: the same spots,
 * stays and order), each leg walked over the ground as it is then, lap by lap: a lap that climbs out of the trench
 * changes the ground for the next one, so the laps are worked out until one changes nothing; that one repeats for ever.
 * flat: { D, legs } (walk.js stroll); home: { x, y }; origin: when the stroll began (it seeds his climbs). Returns
 * { pre: [lap...], loop: lap, P (the pre laps' length) }, a lap being { D, legs, path, acts, edits } in ms from its own
 * start (edits' t: ms from the stroll's start).
 */
export function strollPlan(flat, home, g, origin = 0) {
  const key = JSON.stringify([flat.D, flat.legs.map((L) => [Math.round(L.x1 * 10), Math.round(L.p1 - L.t1), L.act]), Math.round(home.x * 10), Math.round(home.y), g.zx, g.keep, g.z && g.z.cells, g.z && g.z.lad, g.blocks && [...PILLAR_BLOCKS, 'ladder'].map((id) => g.blocks[id] || 0), g.tier, g.top, origin])
  const hit = plans.get(key)
  if (hit) return hit
  const laps = []
  let z = g.z, blocks = { ...(g.blocks || {}) }, x = home.x, y = home.y, T = 0
  for (let k = 0; k < 8; k++) {
    const m = mover({ ...g, z, blocks }, x, y, 0)
    land(m)
    const legs = []
    flat.legs.forEach((L, i) => {
      const x0 = m.x, t0 = m.t
      go(m, L.x1, `${origin}|${k}|${i}`)
      const t1 = m.t
      const there = !m.stuck && Math.abs(m.x - L.x1) < 0.5
      m.stuck = false
      m.t += L.p1 - L.t1; pt(m)
      legs.push({ x0, x1: m.x, t0: r2(t0), t1: r2(t1), p1: r2(m.t), act: there ? L.act : 'look', y: m.y })
    })
    const lap = { D: r2(m.t), legs, path: m.path, acts: m.acts, edits: m.edits.map((e) => ({ ...e, t: r2(e.t + T), ...(e.grass ? { grass: r2(e.grass + T) } : {}) })) }
    laps.push(lap)
    const same = !m.edits.length && Math.abs(m.x - x) < 0.5 && Math.abs(m.y - y) < 0.5
    z = m.z; blocks = m.blocks; x = m.x; y = m.y; T += lap.D
    if (same) break
  }
  const loop = laps[laps.length - 1]
  const pre = laps.slice(0, -1)
  const out = { pre, loop, P: pre.reduce((a, L) => a + L.D, 0) }
  plans.set(key, out)
  if (plans.size > 16) plans.delete(plans.keys().next().value)
  return out
}
/** The lap the stroll is in ms after it began: { lap, at (ms into it), t0 (ms its start is after the stroll's) }. */
export function lapAt(plan, ms) {
  let t = 0
  for (const L of plan.pre) { if (ms < t + L.D) return { lap: L, at: ms - t, t0: t, last: false }; t += L.D }
  const D = Math.max(1, plan.loop.D), k = Math.max(0, Math.floor((ms - t) / D))
  return { lap: plan.loop, at: ms - t - k * D, t0: t + k * D, last: true }
}
/** Every change of the ground his stroll makes up to ms after it began (the loop makes none). */
export function strollEdits(plan, ms) { const out = []; for (const L of plan.pre) for (const e of L.edits) if (e.t <= ms) out.push(e); return out }
