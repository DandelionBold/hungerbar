// THE WORLD behind the HUD: a small Minecraft world, side-on, at the game's own proportions (Far scale).
// One block = 8 GUI px, so one texel = 0.5 GUI px = 1 CSS px at 2x (Steve is two blocks tall, as in the game).
// Pure ES module, same rules as hud.js. The figures move as the game moves them (their numbers from the Java client's
// own code): Steve in six parts on his joints, the phantoms with hinged wings, every loop phased by the clock.
//
// THE TEXTURE RULE: no game pixel lives here. Every picture of the game (Steve, the bee, the phantom, the bed, the
// flowers, the trees' wood) comes from the pack the person imported from their own game, by name through K.tex.
// A name the pack lacks is drawn as our own simple version in the game's style, or, for a decoration (flowers, the
// nest), not at all. With Textures: Ours (no pack) the world still reads: terrain, our tree, Steve, the sign, the bed.
//
// view.world (all optional; a field the data cannot fill is left out and nothing is drawn for it):
//   seed     string  the world seed (picks the tree and where the flowers grow)
//   user     string  the name over Steve's head;  op: true while Claude Code runs elevated (the operator)
//   folder   string  the folder Claude Code runs in (the spawn point's sign)
//   steve    { act, agoMs, ended, did }  act: idle | swing | look | hurt | mine | build | read | web (agoMs: how long ago
//            the act began; ended: the tool is over and the job only shows for a moment; did: what it did to the plot)
//   zone     his dig zone (look/ground.js): six columns in front of his plot place and the cells a staircase broke
//            beside them, each above the ground, its top, the block under it, the stone; dug by commands, built on by
//            edits, filled back once dug out (absent: untouched ground). steve.cell: the cell a command digs.
//   walk, strollFrom  where he walks (look/walk.js; over the dug ground a walk carries its route and the changes it makes)
//   inv      { items, ate, tree, farm, crowned, loading }: his inventory (hooks/inventory.ts; absent: not known, as in a
//            demo, and he holds what the job needs; loading: not read yet, so he has nothing). He holds and uses only what
//            he has: the spyglass once he made one, the
//            crumbs only for a meal he had, gold on a commit's column only where he placed his (crowned). The one declared
//            exception is the joke sheep machine (opts.world.joke): a joke build with a switch of its own; its blocks come
//            from nowhere and it neither takes from his inventory nor gives to it. His tree is a sapling while it grows
//            back (tree: when he felled it), his wheat at its stage (farm: when it was planted). The result's hand says
//            what is in his hand, for the hotbar's frame; its places say whether the stroll is drawn (stroll), so his
//            visits are counted only then.
// view.git.hist: quarter hours, oldest first: [touched, added, removed, commit]   view.git.tree 'conflict': the creeper
// view.moths: the signs of a long session (phantoms);  view.world.crew: the session's helpers by kind (look/crew.js):
// allays, beehives and bees, copper golems, the parrot on his shoulder, villagers (look/crew-look.js); without
//   it (a demo), view.agents helpers at work are allays
// opts.world: tree 'seed' | 'oak' | 'birch' | 'spruce' | 'cherry' | 'none';  home 'bed' | 'none';  mobs, steve, sign,
//   terrain, flowers, joke (Joke builds: the sheep machine): booleans;  nameTag 'name' | 'off';  op 'gold' | 'tag' | 'off';
//   phantom 'front' | 'side'
// lanes (from hud.js, so nothing in the world sits behind a reading):
//   leftEnd  the left zone is x 0..leftEnd;  rightX  the right zone starts here;  fx  the status effects' boxes;
//   hint     the first-run toast's box or null;  avoid  other boxes the sky's mobs keep clear of (the plates)
import * as K from './kit.js'
import { newYearIn, STAGES } from './newyear.js'
import * as I from './items.js'
import { arrival, passBy, steveAt, steveX, strollFor, SPEED } from './walk.js'
import * as GR from './ground.js'
import * as CR from './crew.js'
import * as CL from './crew-look.js'
import { crewScene } from './crew-look.js'
import * as IDLE from './idle.js'
import * as MOBS from './mobs.js'
import { golemFigure, golemPic } from './snowgolem.js'
import { snowfall, winterIn } from './winter.js'

const B = 8 // a block, GUI px
/** The sign's board: at most 4 blocks wide (the game's sign is 1.5 blocks; its words would be unreadable at that
 *  size here), at least 1.5 blocks. GUI px. */
export const SIGN_MAX_W = 32, SIGN_MIN_W = 12
/** The project's name for the sign, in at most two lines that each fit the board, as a sign's text wraps. A worktree's
 *  folder (<repo>/.claude/worktrees/<name>) names its repository, not the worktree. Words break after a space, '-', '_'
 *  or '.'; a word longer than a line is cut; a name past two lines ends its second line with '..'. Pure. */
export function signText(folder) {
  const parts = String(folder).replace(/[\\/]+$/, '').split(/[\\/]/)
  const wt = parts.lastIndexOf('worktrees')
  const name = (wt >= 2 && parts[wt - 1] === '.claude' ? parts[wt - 2] : parts[parts.length - 1]) || String(folder)
  const fits = (s) => K.textWidth(s) / 2 + 4 <= SIGN_MAX_W
  // words with their separator kept at the end: "quiet-river" -> ["strange-", "euclid"]
  const words = []
  for (const piece of name.split(/([\s\-_.])/)) { if (!piece) continue; if (/^[\s\-_.]$/.test(piece) && words.length) words[words.length - 1] += piece; else words.push(piece) }
  const lines = []
  let cur = ''
  for (const w of words) {
    if (fits(cur + w)) { cur += w; continue }
    if (cur.trim()) lines.push(cur.trim())
    cur = w
    while (cur && !fits(cur)) { let i = cur.length - 1; while (i > 1 && !fits(cur.slice(0, i))) i--; lines.push(cur.slice(0, i)); cur = cur.slice(i) }
  }
  if (cur.trim()) lines.push(cur.trim())
  if (lines.length <= 2) return lines
  let second = lines[1]
  while (second.length > 1 && !fits(second + '..')) second = second.slice(0, -1)
  return [lines[0], second + '..']
}
const TREES = ['oak', 'birch', 'spruce', 'cherry', 'acacia']
const WOOD = { oak: ['log', 'leaves'], birch: ['logBirch', 'leavesBirch'], spruce: ['logSpruce', 'leavesSpruce'], cherry: ['logCherry', 'leavesCherry'], acacia: ['logAcacia', 'leavesAcacia'] }
/** The biomes a session's seed picks (its id unless /hb seed sets one): the ground's top and the block under it, the trees
 *  that grow there (a cactus in the dry ones) and the small plants. As in the game, plains come up most often. */
export const BIOMES = {
  plains: { top: 'grassSide', under: 'dirt', trees: ['oak', 'birch'], plants: ['poppy', 'dandelion', 'shortGrass'] },
  desert: { top: 'sand', under: 'sandstone', trees: ['cactus'], plants: ['deadBush'] },
  snowy: { top: 'grassSnow', under: 'dirt', trees: ['spruce'], plants: [] },
  taiga: { top: 'podzolSide', under: 'dirt', trees: ['spruce'], plants: ['shortGrass'] },
  cherry: { top: 'grassSide', under: 'dirt', trees: ['cherry'], plants: ['pinkPetals', 'shortGrass'] },
  badlands: { top: 'redSand', under: 'terracotta', trees: ['cactus'], plants: ['deadBush'] },
  savanna: { top: 'grassSide', under: 'dirt', trees: ['acacia'], plants: ['shortDryGrass'] },
}
const BIOME_PICK = ['plains', 'plains', 'plains', 'desert', 'snowy', 'taiga', 'cherry', 'badlands', 'savanna', 'plains']
/** The biome of a seed: the same seed always gives the same one. Pure. */
export function biomeOf(seed) { const r = K.rng(K.hashStr('biome|' + (seed || 'hungerbar'))); return BIOME_PICK[Math.floor(r() * BIOME_PICK.length)] }

// ---------- our own drawings (texels; drawn at half a GUI px each) ----------
const STEVE_PAL = { H: '#3B2A1A', h: '#4E3622', S: '#C8946E', s: '#A9775A', E: '#3D3A8C', W: '#E8E8E8', C: '#13A3A3', c: '#0E7E7E', L: '#3B3D9E', l: '#2C2E78', G: '#555555' }
// Steve side-on, facing right: 8 wide (the head), the body and legs 4 wide
const STEVE_SIDE = ['HHHHHHHH', 'HHHHHHHH', 'HHHSSSSS', 'HHSSSSSS', 'HHSSSSES', 'HHSSSSSS', 'HSSSSSsS', 'HSSSSSSS']
  .concat(Array(12).fill('..cCCC..'), Array(10).fill('..lLLL..'), Array(2).fill('..GGGG..'))
const STEVE_ARM = ['cCCC', 'cCCC', 'cCCC', 'cCCC', 'sSSS', 'sSSS', 'sSSS', 'sSSS', 'sSSS', 'sSSS', 'sSSS', 'sSSS']
// Steve facing you (the inventory doll's pose): 16 wide
const STEVE_FRONT = ['....HHHHHHHH....', '....HHHHHHHH....', '....HSSSSSSH....', '....SSSSSSSS....', '....SWESSEWS....', '....SSSssSSS....', '....SSsSSsSS....', '....SSssssSS....']
  .concat(Array(4).fill('CCCCCCCCCCCCCCCC'), Array(8).fill('SSSScCCCCCCcSSSS'), Array(10).fill('....LLLllLLL....'), Array(2).fill('....GGGGGGGG....'))
// the creeper, side-on: 8 wide head, 4 wide body, four feet
const CREEPER_PAL = { g: '#4FA53A', G: '#6CC24A', d: '#2E6A22', k: '#111111' }
const CREEPER = ['gGgggGgg', 'ggdgggGg', 'gGgggkkg', 'gggggkkg', 'gdggGggk', 'gggkkkkg', 'gGgkggkg', 'gggggdgg']
  .concat(Array.from({ length: 12 }, (_, i) => (i % 3 ? '..gGgg..' : '..ggdg..')), Array(6).fill('gggg.ggg'))
// a bee, side-on, 12 x 10
const BEE_PAL = { y: '#E8C23A', k: '#2A2014', w: '#DDEEFF', e: '#111111', s: '#9A9A9A' }
const BEE = ['....ww.ww...', '...wwwwwww..', '....ww.ww...', '.kyykyykyyk.', 'skyykyykyeyk', 'skyykyykyyyk', '.kyykyykyyk.', '..k..k..k...', '............', '............']
// a phantom: front-on (45 x 13) and side-on (26 x 14); blue grey wings, green eyes
const PH_PAL = { b: '#43507E', B: '#5F6FA0', l: '#9AA8CC', e: '#7CFF3C', k: '#1E2238' }
function phantomFront() {
  const g = K.grid(45, 13, '.')
  for (let x = 0; x < 45; x++) {
    const d = Math.abs(x - 22), y = Math.round(9 - d * 0.38) // a wide shallow V: the wing tips high, the body low
    for (let k = 0; k < (d < 4 ? 3 : 2); k++) if (y + k >= 0 && y + k < 13) g[y + k][x] = k === 0 ? (d % 5 === 0 ? 'l' : 'B') : 'b'
  }
  for (const x of [20, 21, 23, 24]) g[10][x] = 'k'
  g[10][20] = 'e'; g[10][24] = 'e'
  return K.gridRows(g)
}
const PHANTOM_SIDE = ['...........ll.............', '..........lBBl............', '.........lBBBl............', '........lBBBb.............', '.......lBBBb..............', '......BBBbb...............', 'kbbbbbbbbbbbbbbbbbbbbb....', '.kbbbbbbbbbbbbbbbbbbbbbbb.', '..bbbbbbbbbbbbbbbbbbbbebbb', '...bbbbbbbbbbbbbbbbbbbbbb.', '......bBBb................', '.......bBBb...............', '........bb................', '..........................']
// a bed, side-on (32 x 9): the red blanket, the white pillow at the head, oak legs
const BED_PAL = { R: '#B02E26', r: '#8E211B', W: '#E9E9E9', w: '#C8C8C8', O: '#A2834F', o: '#7A5E38' }
const BED = ['RRRRRRRRRRRRRRRRRRRRRRRRWWWWWWWW', 'RRRRRRRRRRRRRRRRRRRRRRRRWWWWWWWW', 'rrrrrrrrrrrrrrrrrrrrrrrrwwwwwwww', 'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO', 'OOOOOOOOOOOOOOOOOOOOOOOOOOOOOOOO', 'oooooooooooooooooooooooooooooooo', 'OOO..........................OOO', 'OOO..........................OOO', 'ooo..........................ooo']
// Steve's jointed parts, our own stand-ins cut from the drawings above (the pack's are cut from the person's skin)
const cols = (rows, a, b) => rows.map((r) => r.slice(a, b))
const STEVE_PARTS = {
  'ent.steveHeadSide': STEVE_SIDE.slice(0, 8), 'ent.steveHeadFace': cols(STEVE_FRONT.slice(0, 8), 4, 12),
  'ent.steveBodySide': cols(STEVE_SIDE.slice(8, 20), 2, 6), 'ent.steveArmNear': STEVE_ARM, 'ent.steveArmFar': STEVE_ARM,
  'ent.steveLegNear': cols(STEVE_SIDE.slice(20, 32), 2, 6), 'ent.steveLegFar': cols(STEVE_SIDE.slice(20, 32), 2, 6),
}
const SIZES = { 'ent.steveSide': [8, 32], 'ent.steveArm': [4, 12], 'ent.steveFront': [16, 32], 'ent.creeper': [8, 26], 'ent.bee': [12, 10], 'ent.phantomFront': [45, 13], 'ent.phantomSide': [26, 14], 'ent.bedSide': [32, 9],
  ...Object.fromEntries(Object.entries(STEVE_PARTS).map(([k, rows]) => [k, [rows[0].length, rows.length]])) }
const OURS = { 'ent.steveSide': [STEVE_SIDE, STEVE_PAL], 'ent.steveArm': [STEVE_ARM, STEVE_PAL], 'ent.steveFront': [STEVE_FRONT, STEVE_PAL], 'ent.creeper': [CREEPER, CREEPER_PAL], 'ent.bee': [BEE, BEE_PAL], 'ent.phantomSide': [PHANTOM_SIDE, PH_PAL], 'ent.bedSide': [BED, BED_PAL],
  ...Object.fromEntries(Object.entries(STEVE_PARTS).map(([k, rows]) => [k, [rows, STEVE_PAL]])) }

// ---------- how the game moves them (numbers from the Java client's own model
// and animation code). Angles in degrees; forward (the way he faces) is negative. ----------
export const SINE = 'cubic-bezier(.37,0,.63,1)' // a cosine swing between two keyframes
export const MOVES = {
  idle: { period: 4.7, near: [-15, -21], far: [3, -3] }, // the arms sway 3 degrees each way; a held item rests 18 forward
  walk: { period: 0.55, leg: 69, arm: 50, held: [7, -43], blocksPerS: 4.317 }, // a held item halves that arm's swing
  chop: { period: 0.2, keys: [[0, -18], [25, -102], [50, -84], [75, -61], [100, -18]] }, // held mining: a chop each 4 ticks
  swing: { dur: 0.3, keys: [-18, -102, -84, -61, -47, -33, -18] }, // one swing, tick by tick (6 ticks)
  glass: -110, // the spyglass arm: 110 forward of hanging (20 above level)
  think: { period: 0.6 }, // while Claude thinks: one swing (0.3 s), then 0.3 s at rest
  hurtS: 0.5, // the red tint: 10 ticks
}
export const PHANTOM_BEAT = 2.42 // a full wing beat; the tail nods twice in it
/** how long one use of the spyglass lasts, in ticks (SpyglassItem's use duration, 1,200: 60 s). */
export const SPYGLASS_TICKS = 1200
/** Breaking a block of the stone under his dug-out plot, by the model's pickaxe, in s (the same as hooks/events.ts
 *  STONE_MS: stone's hardness 1.5, ceil(45 / the pickaxe's speed) ticks). */
export const STONE_S = { wood: 1.15, stone: 0.6, copper: 0.45, iron: 0.4, diamond: 0.3, onyx: 0.25, netherite: 0.25, gold: 0.2 }
/** The held tool, from the game's numbers (the hand layer, then handheld's third-person transform): seen from his right
 *  side its picture is mirrored, its middle 6 px in front of the arm and 9.5 below the shoulder, the handle through the
 *  fist. In the arm's frame (origin at the shoulder), for a 16 x 16 item. */
export const TOOL_IN_HAND = 'matrix(0.6966 -0.4875 -0.4875 -0.6966 4.327 18.973)'
/** A held fishing rod, by the same chain with the rod's own model (handheld_rod: translation 0 4 2.5, rotation 0 90 55,
 *  scale 0.85): the rod points forward and a little up from the fist. In the arm's frame, for a 16 x 16 item. */
export const ROD_IN_HAND = [0.6963, 0.4875, -0.4875, 0.6963, 4.3301, -1.9706]
/** The rod's tip (its picture's texel 14.5, 1) on his figure, in texels from his head's top centre, with the arm in the
 *  ITEM pose (-18 degrees about the shoulder at 0, 10): where the line starts. */
export const ROD_TIP = (() => { const [a, b, c, d, e, f] = ROD_IN_HAND, x = a * 14.5 + c + e, y = b * 14.5 + d + f, r = (-18 * Math.PI) / 180
  return [x * Math.cos(r) - y * Math.sin(r), 10 + x * Math.sin(r) + y * Math.cos(r)] })()
/** A held block (a 6 px cube, turned corner-on): its two visible faces, each a 16 x 16 tile, and the game's face shade. */
export const BLOCK_IN_HAND = [['matrix(0.2561 0.0686 -0.0971 0.3622 1.179 6.004)', 0.2], ['matrix(0.2561 0.0686 -0.0971 0.3622 5.277 7.102)', 0.4]]

/** Keyframes of rotate() at [percent, degrees] stops, each segment eased as a cosine swing. */
function rotKeys(name, stops) {
  return `@keyframes ${name}{${stops.map(([p, a]) => `${p}%{transform:rotate(${a}deg)}`).join('')}}`
}
/** A loop phased by the clock: it continues where it was when the picture is drawn again (period in s, seed in s). */
function phased(name, period, now, seed = 0, timing = 'linear') {
  return `animation:${name} ${period.toFixed(3)}s ${timing} infinite;animation-delay:-${(((((now / 1000) + seed) % period) + period) % period).toFixed(3)}s`
}
/** A one-shot that began ago ms earlier, held at its end. */
function oneShot(name, dur, agoMs, timing = 'linear') { return `animation:${name} ${dur}s ${timing} 1 both;animation-delay:${(-agoMs / 1000).toFixed(3)}s` }

/** Keyframes of a route's moves (look/ground.js path [[ms, x, y]...] over a timeline of D ms): translate(x, y) at each
 *  point, never two at one offset. */
export function routeKeys(name, path, D) {
  let last = -1, s = ''
  // (printed short: no y on the ground, no .0; it pays for the stays' ends kept below)
  const tr = (x, y) => `translate(${+(+x).toFixed(1)}px${Math.abs(y) < 0.05 ? '' : `,${+(+y).toFixed(1)}px`})`
  // (a point on the straight line between its neighbours, within 0.05 px, adds nothing and is left out: a walk
  // pushed in pieces, the wolf standing on the ground while he climbs; the picture's budget is tight)
  // (measured from the last point KEPT, not the one before it: a stay's end and the next walk's start
  // are the same point twice, and judged by their first neighbours both went, so he slid all through his stay)
  let prev = path[0]
  const kept = path.filter((q, i) => {
    if (i === 0 || i === path.length - 1) return true
    const a = prev, b = path[i + 1], u = b[0] > a[0] ? (q[0] - a[0]) / (b[0] - a[0]) : 0
    const keepIt = Math.abs(a[1] + (b[1] - a[1]) * u - q[1]) > 0.05 || Math.abs(a[2] + (b[2] - a[2]) * u - q[2]) > 0.05
    if (keepIt) prev = q
    return keepIt
  })
  for (const [t, x, y] of kept) {
    // (compared as printed, so two points closer than the print's step never share an offset)
    let p = +Math.max(0, Math.min(100, (t / Math.max(1, D)) * 100)).toFixed(3)
    if (p <= last) { p = +(last + 0.001).toFixed(3); if (p > 100) continue }
    s += `${p.toFixed(3)}%{transform:${tr(x, y)}}`
    last = p
  }
  const L = path[path.length - 1]
  if (last < 99.9995) s += `100%{transform:${tr(L[1], L[2])}}`
  return `@keyframes ${name}{${s}}`
}
/** Step keyframes of a value over a timeline of D ms, from its changes [[ms, value]...] (a later change at the same
 *  moment wins); css(value) is the keyframe's body. Never two keyframes at one offset. step: the animation runs step-end,
 *  so each value holds until the next keyframe by itself and the keyframe that held it just before a change is left out
 *  (the same pixels, about 20 characters a change fewer). */
export function stepKeys(name, changes, D, css, step = false) {
  const at = new Map()
  for (const [t, v] of [...changes].sort((a, b) => a[0] - b[0])) at.set(Math.max(0, Math.min(D, t)), v)
  const pts = []
  let prev
  for (const [t, v] of at) {
    if (pts.length && v === prev) continue
    const p = (t / Math.max(1, D)) * 100
    if (pts.length && !step) pts.push([p - 0.001, prev])
    pts.push([p, v]); prev = v
  }
  if (!pts.length) return `@keyframes ${name}{}`
  pts.push([100, prev])
  let last = -1, s = ''
  for (const [p0, v] of pts) { let p = +Math.max(0, p0).toFixed(3); if (p <= last) p = +(last + 0.001).toFixed(3); if (p > 100) continue; s += `${p.toFixed(3)}%{${css(v)}}`; last = p }
  return `@keyframes ${name}{${s}}`
}
/** Spans [a, b] less the spans cut out of them. */
function minus(spans, cuts) {
  let out = spans.map((x) => [...x])
  for (const [c0, c1] of cuts) out = out.flatMap(([a, b]) => (c1 <= a || c0 >= b ? [[a, b]] : [...(c0 > a ? [[a, c0]] : []), ...(c1 < b ? [[c1, b]] : [])]))
  return out.filter(([a, b]) => b - a > 0.5)
}
/** A figure's visibility over a timeline: shown in the spans, hidden between them. */
const showIn = (spans) => [[0, 0], ...spans.flatMap(([a, b]) => [[a, 1], [b, 0]])]
/** Which way he faces along a route: the way he moves, and at work the way he works (acts' dir). */
function facesOf(path, acts) {
  const out = []
  for (let i = 0; i + 1 < path.length; i++) { const dx = path[i + 1][1] - path[i][1]; if (Math.abs(dx) > 0.01) out.push([path[i][0], dx > 0 ? 1 : -1]) }
  for (const a of acts) out.push([a.t0, a.dir < 0 ? -1 : 1])
  out.sort((a, b) => a[0] - b[0])
  return out.length ? [[0, out[0][1]], ...out] : [[0, 1]]
}
/** A flat stroll's legs as a route's path. */
const legsPath = (legs) => legs.flatMap((L) => [[L.t0, L.x0, 0], [L.t1, L.x1, 0], [L.p1, L.x1, 0]])

/** What sits on his near shoulder while the world is drawn (the parrot of a watcher: look/crew-look.js), in his
 *  rig's texels; set by worldScene for its own drawing only, '' otherwise. */
let SHOULDER = ''
/** A parrot that left his shoulder may ride it again 100 ticks later (the game's ShoulderRidingEntity cooldown). */
const PERCH_MS = 5_000
/** Steve side on, facing right, in texels: his head's top centre at (0, 0), feet at y 32. Each limb hangs from its joint
 *  (shoulder 0,10; hip 0,20) and turns there. limb: { rest: degrees, cls, style } for nearArm, farArm, nearLeg, farLeg.
 *  held: { kind: 'tool' | 'block', href } in the near hand. headFront: the head turned to you. atEye: drawn after the head.
 *  faceStyle: an animation that shows his face turned to you over the side head at moments (its opacity). shoulder:
 *  what sits on his near shoulder (default: the world's, while it is drawn). */
export function steveRig(d, P, { nearArm, farArm, nearLeg, farLeg, held, headFront = false, atEye = '', nearArmExtra = '', faceStyle = '', shoulder = SHOULDER, head: headJoint = null } = {}) {
  const part = (n) => sprite(d, n)
  const joint = (y, limb, inner) => {
    const l = limb || {}
    const r = l.rest ? ` transform="rotate(${l.rest})"` : ''
    return `<g transform="translate(0 ${y})"><g${l.cls ? ` class="${P}-${l.cls}"` : ''}${r}${l.style ? ` style="${l.style}"` : ''}>${inner}</g></g>`
  }
  const armAt = (n) => K.use(part(n).href, -2, -2)
  const legAt = (n) => K.use(part(n).href, -2, 0)
  // what is in his near hand: one item, or (an idle visit's timeline) several, each shown at its moments (style)
  const inHand = (h) => {
    if (h && h.kind === 'tool' && h.href) return `<g transform="${TOOL_IN_HAND}">${K.use(h.href)}</g>`
    if (h && h.kind === 'rod' && h.href) return `<g transform="matrix(${ROD_IN_HAND.join(' ')})">${K.use(h.href)}</g>`
    if (h && h.kind === 'block' && h.href) return BLOCK_IN_HAND.map(([m, sh]) => `<g transform="${m}">${K.use(h.href)}<rect width="16" height="16" fill="#000" opacity="${sh}"/></g>`).join('')
    return ''
  }
  const tool = Array.isArray(held) ? held.map((h) => `<g class="${P}-s" opacity="0" style="${h.style}">${inHand(h)}</g>`).join('') : inHand(held)
  let head = K.use(part(headFront ? 'ent.steveHeadFace' : 'ent.steveHeadSide').href, -4, 0) +
    (faceStyle && !headFront ? `<g class="${P}-m" opacity="0" style="${faceStyle}">${K.use(part('ent.steveHeadFace').href, -4, 0)}</g>` : '')
  // (his head turns at the neck, looking up at a log or down at a sapling)
  // (the spyglass at his eye turns with his head)
  if (headJoint && headJoint.style) { head = `<g transform="translate(0 8)"><g class="${P}-s" style="${headJoint.style}"><g transform="translate(0 -8)">${head}${atEye}</g></g></g>`; atEye = '' }
  return joint(20, farLeg, legAt('ent.steveLegFar')) + joint(10, farArm, armAt('ent.steveArmFar')) +
    K.use(part('ent.steveBodySide').href, -2, 8) + joint(20, nearLeg, legAt('ent.steveLegNear')) + head + atEye +
    (nearArmExtra ? `<g transform="translate(0 10)"><g class="${P}-s" style="${nearArmExtra}"><g transform="translate(0 -10)">${joint(10, nearArm, tool + armAt('ent.steveArmNear'))}</g></g></g>` : joint(10, nearArm, tool + armAt('ent.steveArmNear'))) +
    (headFront ? '' : shoulder)
}

/** The phantom's keyframes, written once per picture (mc-mobs-sky.md: each wing two pieces, the inner turning 16
 *  degrees each way at the shoulder and the tip 16 more at its joint, 2.42 s a beat; the tail nods 0 to 10 twice a beat).
 *  Side on, a wing turning about the body's long axis is seen foreshortened: scaleY = the sine of its angle. */
export function phantomKeys(P) {
  const sc = (n, a) => `@keyframes ${n}{0%,100%{transform:scale(1,${a})}50%{transform:scale(1,${-a})}}`
  return sc(`${P}-pi`, 0.276) + sc(`${P}-ps`, 0.53) +
    `@keyframes ${P}-py{0%,100%{transform:translate(0,-1.66px)}50%{transform:translate(0,1.66px)}}` +
    `@keyframes ${P}-pu{0%,24.9%{opacity:1}25%,74.9%{opacity:0}75%,100%{opacity:1}}@keyframes ${P}-pd{0%,24.9%{opacity:0}25%,74.9%{opacity:1}75%,100%{opacity:0}}` +
    rotKeys(`${P}-pn`, [[0, 0], [50, -10], [100, 0]]) + rotKeys(`${P}-fw`, [[0, -16], [50, 16], [100, -16]])
}
/** A phantom side on, facing right, in its texels: the hinge line (the body's top) at y 0, the body x -4.5..4.5.
 *  live: the wings beat and the tail nods, phased by the clock (seed: its own beat); still: the wings held raised. */
/** The style rules one wing beat uses (tag names it; seed: where in its beat it is), phased by the clock. Written once
 *  per picture, so each phantom's parts carry only a short class (the picture's budget is tight). */
export function phantomBeatCss(P, tag, now, seed, slow = 1) {
  const bt = PHANTOM_BEAT * slow
  const r = (n, per, t = SINE) => `.${P}-${n}${tag}{${phased(`${P}-${n}`, per, now, seed, t)}}`
  return r('pi', bt) + r('py', bt) + r('ps', bt) + r('pu', bt, 'linear') + r('pd', bt, 'linear') + r('pn', bt / 2) + r('fw', bt)
}
export function phantomSideRig(d, P, tag, live) {
  const part = (n) => sprite(d, n, false)
  const c = (n) => (live ? ` class="${P}-${n}${tag}"` : '')
  const span = (n) => `<g transform="translate(-4.5 0) rotate(-90)">${K.use(part(n).href)}</g>`
  const faces = (up, down) => `<g${c('pu')}>${up}</g>` + (live ? `<g${c('pd')} opacity="0">${down}</g>` : '')
  const wing = `<g transform="scale(1 .276)"${c('pi')}>${faces(span('ent.phWingBaseUnder'), span('ent.phWingBaseTop'))}</g>` +
    `<g transform="translate(0 -1.66)"${c('py')}><g transform="scale(1 .53)"${c('ps')}>${faces(span('ent.phWingTipUnder'), span('ent.phWingTipTop'))}</g></g>`
  const nod = c('pn')
  const tail = `<g transform="translate(-4.5 1)"><g${nod}>${K.use(part('ent.phTailBase').href, -6, -1)}<g transform="translate(-6 0)"><g${nod}>${K.use(part('ent.phTailTip').href, -6, -0.5)}</g></g></g></g>`
  return tail + K.use(part('ent.phBodySide').href, -4.5, 0) + K.use(part('ent.phHeadSide').href, 4.5, -0.5) + wing
}
/** A phantom end on: its face with the glowing eyes (face) or its back; the wings out to both sides, each turning at the
 *  shoulder and at its joint. Origin at the body's middle. */
export function phantomEndRig(d, P, tag, live, face) {
  const part = (n) => sprite(d, n, false)
  const st = live ? ` class="${P}-fw${tag}"` : ' transform="rotate(-8)"'
  const wing = `<g${st}>${K.use(part('ent.phWingBaseEdge').href, 0, -1)}<g transform="translate(6 0)"><g${st}>${K.use(part('ent.phWingTipEdge').href, 0, -0.5)}</g></g></g>`
  const centre = face ? K.use(part('ent.phHeadFront').href, -3.5, -1.5) : K.use(part('ent.phBodyBack').href, -2.5, -1.5)
  return `<g transform="translate(2.5 0)">${wing}</g><g transform="translate(-2.5 0) scale(-1 1)">${wing}</g>` + centre
}
/** Does the pack hold the jointed phantom? (Else the world keeps the old whole picture.) */
export const jointedPhantom = () => ['ent.phBodySide', 'ent.phWingBaseTop', 'ent.phWingTipTop', 'ent.phHeadFront'].every((n) => !!K.tex(n))

/** The keyframes of Steve's moves, by name (in, if: idle; wl, wa, wh: walking; ch: held mining; sw: one swing). */
export function steveKey(P, n) {
  const { idle, walk, chop, swing } = MOVES
  const two = (a, b) => [[0, a], [50, b], [100, a]]
  if (n === 'in') return rotKeys(`${P}-in`, two(idle.near[0], idle.near[1]))
  if (n === 'if') return rotKeys(`${P}-if`, two(idle.far[0], idle.far[1]))
  if (n === 'wl') return rotKeys(`${P}-wl`, two(-walk.leg, walk.leg))
  if (n === 'wa') return rotKeys(`${P}-wa`, two(walk.arm, -walk.arm))
  if (n === 'wh') return rotKeys(`${P}-wh`, two(walk.held[0], walk.held[1]))
  if (n === 'ch') return rotKeys(`${P}-ch`, chop.keys)
  if (n === 'sw') return rotKeys(`${P}-sw`, swing.keys.map((a, i) => [+((i / (swing.keys.length - 1)) * 100).toFixed(1), a]))
  if (n === 'tk') return rotKeys(`${P}-tk`, [...swing.keys.map((a, i) => [+((i / (swing.keys.length - 1)) * 50).toFixed(1), a]), [100, swing.keys[0]]])
  return ''
}

// ---------- an idle visit of his stroll (look/idle.js), drawn as the page draws it ----------
/** The chest side on, closed or open (the game's chest model, its texture's side faces; a block's sides lie upside
 *  down in it): the base 14 x 10 model px, the lid 14 x 5 turning on its back hinge at y 9, the latch at the front.
 *  Its front faces right (he placed it from the right) unless faceLeft; lid: the lid's rotation as an attribute or a
 *  style (degrees; the front goes up). x: the cell's left edge; gy: the ground's top. */
export function chestPic(d, x, gy, ang = 0, faceLeft = false, lidAttr = '', part = '') {
  // (at Christmas every chest is a present, as in the game; an older pack has no such picture: the plain one)
  const face = (n) => (d.xmas && sprite(d, `ent.xmas${n}`, false)) || sprite(d, `ent.chest${n}`, false)
  const base = face('BaseSide'), lid = face('LidSide'), latch = face('LatchSide')
  const piece = (sp, px, py, w, h, fill) => (sp ? `<g transform="translate(${px} ${py}) rotate(180 ${w / 2} ${h / 2}) scale(.5)">${K.use(sp.href)}</g>` : `<rect x="${px}" y="${py}" width="${w}" height="${h}" fill="${fill}"/>`)
  const turn = lidAttr || (ang ? ` transform="rotate(${ang})"` : '')
  // (part 'lid': the lid and its latch round the hinge at the origin, its front to the left; 'base': the base alone)
  const lidOnly = piece(lid, -7, -2.5, 7, 2.5, d.xmas ? '#B02E26' : '#9C6A2E') + piece(latch, -7.5, -1, 0.5, 2, d.xmas ? '#E9ECEC' : '#8A8A8A')
  if (part === 'lid') return lidOnly
  const inner = piece(base, x + 0.5, gy - 5, 7, 5, d.xmas ? '#8E1F1B' : '#7E5426') + (part === 'base' ? '' : `<g transform="translate(${x + 7.5} ${gy - 4.5})"><g${turn}>${lidOnly}</g></g>`)
  return faceLeft ? inner : `<g transform="translate(${2 * x + 8} 0) scale(-1 1)">${inner}</g>`
}
/** The samples worth a keyframe: the first, the last, and any whose dropping would bend the line by more than eps.
 *  (mobs.js keepIx, one pass; this was its own copy that checked every sample again for each later one.) */
const keep = (vals, eps) => MOBS.keepIx(vals, eps)
const f2 = (v) => +(+v).toFixed(2)
/** how far (degrees) a visit's joint keyframes may stray from his motion: 3 is 0.3 px at his foot (it was 1.2) */
const JOINT_EPS = 3


/** A visit's picture (look/idle.js visitPlan): Steve (absolute, outside his stroll's route) and the things around him,
 *  each a one-shot over the visit's own timeline, phased from its start, so a picture drawn again mid-visit carries on.
 *  Still: each where it is now, held. Returns { fig, back, front } (fig: Steve with his name tag). */
export function visitPicture(d, P, n, plan, v, now, live, x) {
  const sim = IDLE.simulate(plan.tl)
  const N = sim.length - 1, D = (N * IDLE.TICK) / 1000, ago = now - v.t0
  const at = Math.max(0, Math.min(N, Math.round(ago / IDLE.TICK)))
  const pc = (i) => ((i / Math.max(1, N)) * 100).toFixed(3)
  const shot = (name, timing = 'linear') => `animation:${name} ${D.toFixed(2)}s ${timing} 1 both;animation-delay:${(-ago / 1000).toFixed(3)}s`
  const anim = (name, vals, eps, css) => {
    if (!live) return null
    const ks = keep(vals, eps)
    if (ks.length <= 2 && Math.abs(vals[0] - vals[N]) < eps) return null
    d.style(`@keyframes ${name}{${ks.map((i) => `${PC(i)}%{${css(i)}}`).join('')}}`)
    return shot(name)
  }
  const steps = (name, vals, css) => {
    if (!live) return null
    const ch = []
    vals.forEach((v2, i) => { if (!i || v2 !== vals[i - 1]) ch.push(i) })
    if (ch.length <= 1) return null
    // (step-end holds each value until the next keyframe, so no keyframe holds it just before a change)
    d.style(`@keyframes ${name}{${ch.map((i) => `${pc(i)}%{${css(vals[i])}}`).join('')}100%{${css(vals[N])}}}`)
    // (a switch is a step at its moment: no two of him, nor two items in his hand, half drawn at once)
    return shot(name, 'step-end')
  }
  // ---- Steve: where he is (his feet), which way he faces, his joints, what is in his hand ----
  const cur = sim[at]
  const xs = sim.map((s) => s.x), ys = sim.map((s) => s.y - x.gy)
  // (a visit may ask for coarser keyframes where its motion still reads: plan.eps, his mine's)
  const PE = (plan.eps && plan.eps.pos) || 0.15, JE = (plan.eps && plan.eps.joint) || JOINT_EPS
  // (its keyframes' numbers then to a tenth: a tenth of a degree, of a GUI px, of a per cent of the visit)
  const F = plan.eps ? (v) => +(+v).toFixed(1) : f2, PC = plan.eps ? (i) => +((i / Math.max(1, N)) * 100).toFixed(2) : pc
  const kx = keep(xs, PE), ky = keep(ys, PE), kxy = [...new Set([...kx, ...ky])].sort((a, b) => a - b)
  let pos = null
  if (live && kxy.length > 2) { d.style(`@keyframes ${n}p{${kxy.map((i) => `${PC(i)}%{transform:translate(${F(xs[i])}px,${F(ys[i])}px)}`).join('')}}`); pos = shot(`${n}p`) }
  const face = steps(`${n}f`, sim.map((s) => s.face), (f) => `transform:scale(${f},1)`)
  // (while he walks, the stroll's own walking figure is shown (its shared loops: a stride 0.55 s), and the
  // figure of his visit holds a straight line under it: the same walk without a keyframe a tick for each limb)
  const walks = live && x.walkLimbs ? plan.tl.segs.filter((q) => 'walk' in q && q.dur > 700).map((q) => [Math.ceil(q.t0 / IDLE.TICK), Math.min(N, Math.floor(q.t1 / IDLE.TICK)), q.hand]) : []
  const under = (vals) => {
    if (!walks.length) return vals
    const o2 = vals.slice()
    for (const [a, b] of walks) { const i0 = Math.max(0, a - 1), i1 = Math.min(N, b + 1); for (let i = i0 + 1; i < i1; i++) o2[i] = vals[i0] + ((vals[i1] - vals[i0]) * (i - i0)) / (i1 - i0) }
    return o2
  }
  const joint = (k, sign) => { const vals = under(sim.map((s) => s[k])); const st = anim(`${n}${k}`, vals, JE, (i) => `transform:rotate(${F(sign * vals[i])}deg)`); return st ? { rest: 0, cls: 's', style: st } : { rest: f2(sign * cur[k]) } }
  const items = [...new Set(plan.hand.map((h) => h[1]).filter(Boolean))]
  const held = items.map((id) => {
    const h = x.heldOf(id)
    if (!h) return null
    const on = sim.map((s) => (s.hand === id ? 1 : 0))
    return { ...h, style: steps(`${n}h${items.indexOf(id)}`, on, (o) => `opacity:${o}`) || `opacity:${on[at]}` }
  }).filter(Boolean)
  const head = anim(`${n}hd`, sim.map((s) => s.head), (plan.eps && plan.eps.head) || 1.2, (i) => `transform:rotate(${F(sim[i].head)}deg)`)
  let rig = steveRig(d, P, { nearArm: joint('armN', -1), farArm: joint('armF', -1), nearLeg: joint('legN', -1), farLeg: joint('legF', -1), held, head: head ? { style: head } : cur.head ? { style: `transform:rotate(${cur.head}deg)` } : null })
  if (walks.length) {
    // (each walk: the walking figure with what he holds on it, shown only then; the visit's figure hidden then)
    const onWalk = (k) => sim.map((_, i) => (k < 0 ? (walks.some(([a, b]) => i >= a && i < b) ? 0 : 1) : i >= walks[k][0] && i < walks[k][1] ? 1 : 0))
    rig = `<g class="${P}-m" style="${steps(`${n}wo`, onWalk(-1), (o) => `opacity:${o}`)}">${rig}</g>` + walks.map(([, , h], k) => {
      const hh = h ? x.heldOf(h) : null
      return `<g class="${P}-m" opacity="0" style="${steps(`${n}w${k}`, onWalk(k), (o) => `opacity:${o}`) || ""}">${steveRig(d, P, { ...x.walkLimbs(!!hh), held: hh })}</g>`
    }).join('')
  }
  const fig = `<g transform="translate(${f2(cur.x)} ${f2(cur.y - x.gy)})"${pos ? ` class="${P}-w" style="${pos}"` : ''}><g${x.dim}><g transform="scale(${cur.face} 1)"${face ? ` class="${P}-w" style="${face}"` : ''}>` +
    `<g transform="translate(0 ${x.gy - 16}) scale(.5)">${rig}</g></g></g>${x.tag}</g>`
  // ---- the things around him ----
  const out = { back: '', front: '' }
  const sec = (ms) => (ms / 1000).toFixed(3)
  plan.things.forEach((t, j) => {
    const nm0 = `${n}t${j}`, p0 = t.fn(0) || {}
    // the cracks over a block: the shared stages (look/world.js crackKeys), from when its breaking begins
    if (t.draw.k === 'cracks') { if (live) out.back += x.cracks(p0.x, p0.y, t.draw.dur / 1000, ago - t.draw.t0); return }
    // (a meal's crumbs at his mouth, as the world draws a meal's: look/world.js crumbsAt)
    if (t.draw.k === 'crumbs') { if (live && x.crumbs && ago - t.draw.t0 < 1600) out.front += x.crumbs(p0.x, p0.y, ago - t.draw.t0, t.draw.n, t.draw.face); return }
    // (card 43: an experience orb on its path (look/idle.js orbFlight), keyed over its own short life from
    // where it starts, shown from its start to its end on the shared one-step fades: a few hundred characters an orb)
    if (t.draw.k === 'orb' && Array.isArray(t.draw.pts) && t.draw.pts.length > 1) {
      const q = t.draw.pts, a = q[0][0], e = Number.isFinite(t.draw.end) ? t.draw.end : q[q.length - 1][0], oy = (t.draw.gy || 0)
      const inner = x.thingInner(t.draw, n + 't' + j)
      if (!inner) return
      if (!live) { if (ago < a || ago >= e) return; const i = Math.min(q.length - 1, Math.round((ago - a) / IDLE.TICK)); out.front += `<g transform="translate(${f2(q[i][1])} ${f2(q[i][2] + oy)})">${inner}</g>`; return }
      const D = Math.max(IDLE.TICK, q[q.length - 1][0] - a), xs = q.map((p) => p[1] - q[0][1]), ys = q.map((p) => p[2] - q[0][2])
      const ks = [...new Set([...keep(xs, 0.3), ...keep(ys, 0.3)])].sort((u, w) => u - w), f1 = (v) => +(+v).toFixed(1)
      d.style(`@keyframes ${nm0}{${ks.map((i) => `${f1(((q[i][0] - a) / D) * 100)}%{transform:translate(${f1(xs[i])}px,${f1(ys[i])}px)}`).join('')}}`)
      x.fade('ap'); x.fade('dp')
      out.front += `<g class="${P}-m" opacity="0" style="animation:${P}-ap .01s linear 1 both;animation-delay:${sec(a - ago)}s"><g class="${P}-m" style="animation:${P}-dp .01s linear 1 both;animation-delay:${sec(e - ago)}s">` +
        `<g transform="translate(${f2(q[0][1])} ${f2(q[0][2] + oy)})"><g class="${P}-w" style="animation:${nm0} ${sec(D)}s linear 1 both;animation-delay:${sec(a - ago)}s">${inner}</g></g></g></g>`
      return
    }
    // (card 31: an egg breaking: 8 bits of its picture, as the game's item particles)
    if (t.draw.k === 'shards') { if (live && x.shards && ago - t.draw.t0 < 2000) out.front += x.shards(p0.x, p0.y, ago - t.draw.t0, t.draw.n, t.draw.t0); return }
    const inner = x.thingInner(t.draw, n + 't' + j)
    if (!inner) return
    // a drop (look/idle.js): it pops out, then bobs and turns on the shared loops, and flies into him when picked up
    if (t.draw.drop && live) {
      const q = t.draw.drop
      x.fade('ap'); x.fade('dp'); x.dropKeys()
      // (a cheap drop, his mine's many: it is there from its moment, bobbing and turning, and gone as he takes
      // it; its pop out and its flight to him left out)
      if (!q.cheap) d.style(`@keyframes ${nm0}a{0%{transform:translate(${f2(q.fx - q.x)}px,${f2(q.fy - q.rest)}px)}50%{transform:translate(${f2((q.fx - q.x) / 2)}px,${f2((q.fy - q.rest) / 2 - 2.5)}px)}100%{transform:translate(0px,0px)}}`)
      let g = `${q.cheap ? '' : `<g class="${P}-w" style="animation:${nm0}a .45s linear 1 both;animation-delay:${sec(q.t0 - ago)}s">`}<g transform="translate(${f2(q.x)} ${f2(q.rest)})"><g class="${P}-w" style="animation:${P}-db 3.14s ${SINE} infinite;animation-delay:${sec(q.t0 + 450 - ago)}s">` +
        (t.draw.cube ? inner : `<g class="${P}-w" style="animation:${P}-dt 3.14s ${SINE} infinite;animation-delay:${sec(q.t0 - ago)}s">${inner}</g>`) + `</g></g>${q.cheap ? '' : '</g>'}`
      if (q.tp != null && q.tx != null && !q.cheap) { d.style(`@keyframes ${nm0}f{0%{transform:translate(0px,0px)}100%{transform:translate(${f2(q.tx - q.x)}px,${f2(q.ty - q.rest)}px)}}`); g = `<g class="${P}-w" style="animation:${nm0}f .15s ease-in 1 both;animation-delay:${sec(q.tp - ago)}s">${g}</g>` }
      const el2 = `<g class="${P}-m" opacity="0" style="animation:${P}-ap .01s linear 1 both;animation-delay:${sec(q.t0 - ago)}s">` + (q.tp != null ? `<g class="${P}-m" style="animation:${P}-dp .01s linear 1 both;animation-delay:${sec(q.tp + 150 - ago)}s">${g}</g>` : g) + '</g>'
      if (t.layer === 'back') out.back += el2
      else out.front += el2
      return
    }
    const S = sim.map((s) => t.fn(s.t) || {})
    const val = (k, def) => S.map((s) => (s[k] === undefined ? def : s[k]))
    const X = val('x', 0), Y = val('y', 0), R = val('r', 0), SX = val('sx', 1), SY = val('sy', 1), O = val('o', 1)
    const moves = [X, Y, R, SX, SY].some((a) => a.some((q) => Math.abs(q - a[0]) > 1e-6))
    const tf = (i) => `translate(${f2(X[i])}px,${f2(Y[i])}px)${R[i] ? ` rotate(${f2(R[i])}deg)` : ''}${SX[i] !== 1 || SY[i] !== 1 ? ` scale(${f2(SX[i])},${f2(SY[i])})` : ''}`
    let el
    const oSteps = O.every((o) => o === 0 || o === 1)
    const nm = `${n}t${j}`
    if (!moves && oSteps) {
      // a block shown or gone at its moments: the shared one-step fades (cheap)
      const flips = []
      O.forEach((o, i) => { if (i && o !== O[i - 1]) flips.push(i) })
      let g2 = `<g transform="translate(${f2(X[0])} ${f2(Y[0])})">${inner}</g>`
      if (!live) { if (!O[at]) return; el = g2 } else if (!flips.length) { if (!O[0]) return; el = g2 } else if (flips.length === 1) {
        const i = flips[0], show = O[i] === 1, name = show ? `${P}-ap` : `${P}-dp`
        x.fade(show ? 'ap' : 'dp')
        el = `<g class="${P}-m"${show ? ' opacity="0"' : ''} style="animation:${name} .01s linear 1 both;animation-delay:${((i * IDLE.TICK - ago) / 1000).toFixed(3)}s">${g2}</g>`
      } else el = `<g class="${P}-m" style="${steps(nm + 'o', O, (o) => `opacity:${o}`)}">${g2}</g>`
    } else {
      if (!live) { if (!O[at]) return; el = `<g transform="translate(${f2(X[at])} ${f2(Y[at])})${R[at] ? ` rotate(${f2(R[at])})` : ''}${SX[at] !== 1 || SY[at] !== 1 ? ` scale(${f2(SX[at])} ${f2(SY[at])})` : ''}">${inner}</g>` }
      else {
        const fixed = (a) => a.every((q) => Math.abs(q - a[0]) <= 1e-6)
        let body
        if (fixed(X) && fixed(Y) && fixed(SX) && fixed(SY)) {
          // (only its turn changes, as a chest's lid on its hinge: its place and its mirror held by attributes
          // and the keyframes the angle alone; the same motion in fewer characters)
          d.style(`@keyframes ${nm}{${keep(R, 0.5).map((i) => `${pc(i)}%{transform:rotate(${f2(R[i])}deg)}`).join('')}}`)
          const sc = SX[0] !== 1 || SY[0] !== 1 ? `<g transform="scale(${f2(SX[0])} ${f2(SY[0])})">${inner}</g>` : inner
          body = `<g transform="translate(${f2(X[0])} ${f2(Y[0])})"><g class="${P}-w" style="transform:rotate(${f2(R[0])}deg);${shot(nm)}">${sc}</g></g>`
        } else {
          const pe = t.draw.eps || 0.1, kk = [...new Set([...keep(X, pe), ...keep(Y, pe), ...keep(R, 0.5), ...keep(SX, 0.04), ...keep(SY, 0.04)])].sort((a, b) => a - b)
          d.style(`@keyframes ${nm}{${kk.map((i) => `${pc(i)}%{transform:${tf(i)}}`).join('')}}`)
          body = `<g class="${P}-w" style="transform:${tf(0)};${shot(nm)}">${inner}</g>`
        }
        const os = oSteps ? steps(nm + 'o', O, (o) => `opacity:${o}`) : anim(nm + 'o', O, 0.04, (i) => `opacity:${f2(O[i])}`)
        el = `<g class="${P}-m"${os ? ` style="${os}"` : O[0] ? '' : ' opacity="0"'}>${body}</g>`
      }
    }
    if (t.layer === 'back') out.back += el
    else out.front += el
  })
  return { fig, ...out }
}
/** A world sprite's href and its size in texels: the pack's when the person's pack has it, else our own drawing
 *  ('own-' ids). Decorations pass mine = false: no picture then (null). */
function sprite(d, name, mine = true) {
  const s = K.tex(name)
  if (s) return { href: K.texDef(d, name, s), w: s.w, h: s.h }
  if (!mine) return null
  const [w, h] = SIZES[name] || [16, 16]
  const href = d.add('own-' + name.replace(/\./g, '-'), (id) => {
    if (name === 'ent.phantomFront') return `<g id="${id}">${K.pixels(phantomFront(), PH_PAL)}</g>`
    const o = OURS[name]
    return `<g id="${id}">${o ? K.pixels(o[0], o[1]) : ''}</g>`
  })
  return { href, w, h }
}
/** A pack tile the world may use: oak's log and leaves always (ours when the pack lacks them), the other woods,
 *  the nest and the flowers only from the pack. */
const hasTile = (n) => !!K.tex('tile.' + n)
const overlaps = (a, b) => !!a && !!b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

/** One terrain column from a quarter hour [touched, added, removed, commit] (the terminal's rule, in whole blocks):
 *  h blocks over the ground (one per digit of lines: 10, 100, 1k, 10k), the top block and what is under it.
 *  A quiet quarter is flat: the ground block itself shows dirt. A commit's column is gold on top only where Steve
 *  placed a gold block he had (crowned: "nothing gets from air"; a demo, with no inventory, crowns every commit);
 *  else it keeps its own top (a commit with no lines: the flat dirt) and the tooltip still names the commit. */
export function terrainColumn(b, crowned = true) {
  if (!Array.isArray(b)) return null // Hungerbar did not see that quarter: the ground stays grass
  const [t, a, r, c] = b
  const fill = (a || 0) >= (r || 0) ? 'dirt' : 'stone'
  const gold = !!c && crowned
  if (!t) return { h: 0, top: gold ? 'goldBlock' : 'dirt', fill: null, kind: c ? 'commit' : 'quiet', total: 0, ...(gold ? { crowned: true } : {}) } // a crowned commit with no lines: one gold block on the ground
  const h = Math.max(1, Math.min(4, Math.round(Math.log10(1 + t))))
  const top = (a || 0) >= (r || 0) ? { top: 'grassSide', fill: 'dirt', kind: 'added' } : { top: 'stone', fill: 'stone', kind: 'removed' }
  if (c) return { h, top: gold ? 'goldBlock' : top.top, fill, kind: 'commit', total: t, ...(gold ? { crowned: true } : {}) }
  return { h, ...top, total: t }
}

/** The window world: with
 *  Behind chat: World the world is drawn for the whole window behind the chat, at the band's own scale (a block is
 *  8 GUI px, 2 CSS px a GUI px, so a block is the same size in both), with the chat column kept clear in the middle.
 *  foot: the ground's top line is this far over the window's bottom edge: the deepest floor he stands on, his mine's
 *  tunnel (DIG_DEEPEST blocks down: the top block, the block under it, the tunnel's two stone rows), and half a block
 *  more, so Steve shows whole wherever he digs (at 28, the tunnel's floor was 4 px under the edge and only
 *  the top of him showed; his trench, 3 deep, keeps 12 px under him); sky: the band's sky over the ground (a full
 *  band's), where the mobs fly; edge: what is kept clear beside the chat column; side: the least a side needs (the dig
 *  zone with its kept columns and his way out, then the pond and the target). */
export const WIN = { foot: IDLE.DIG_DEEPEST * B + B / 2, sky: 76, edge: B, side: 140, margin: 75, view: 960, creatures: 19 * B, machine: 7 * B }
/** (card 7, across the pond by boat or swimming): the window's pond is 4 blocks wide and 2 deep (the page drew 7;
 *  4 keeps the target in a 2560 window; a pond of 2 blocks has nothing to cross); the band's stays 2 wide. */
export const POND_W = 4
/** (cards 25, 26): what his pond's floor is (its row under the water), by his world's seed: the game lays
 *  disks of sand (three tries a chunk) and of clay (one) on the floor under water in most of its biomes, so a pond this
 *  small has one only by chance [unsure: our 1 in 3 for sand, 1 in 4 for clay]; a desert's is sand; a snowy world's
 *  pond is ice. [cell 0 .. POND_W - 1]: 'clay', 'sand' or null (stone), clay at the near bank's cell; null: none. Pure. */
export function pondFloor(seed, biome) {
  if (biome === 'snowy') return null
  const r = K.rng(K.hashStr(`floor|${seed || 'hungerbar'}`))
  const sand = biome === 'desert' || r() < 1 / 3, clay = r() < 1 / 4
  if (!sand && !clay) return null
  return Array.from({ length: POND_W }, (_, i) => (i === 0 && clay ? 'clay' : sand ? 'sand' : null))
}
/** The far ground's flowers repeat every this many blocks (one pattern). */
const FAR_FLOWERS = 13
/** the far ground's trees (the band's small stand-in tree, look/world.js treePic: its trunk one block in
 *  from the spot's left), each side's spots (left x, GUI px), nearest his places first: seeded by his world, 6 to 14
 *  blocks apart, after the far flowers' 13 rolls (which come first whether they are drawn or not). home: left of his tree,
 *  away: right of his target. Pure. */
export function farTrees(seed, near, W) {
  const rf = K.rng(K.hashStr('far|' + (seed || 'hungerbar')))
  for (let i = 0; i < FAR_FLOWERS; i++) rf()
  const home = [], away = []
  for (let x = Math.floor((near[0] - 5 * B - Math.floor(rf() * 4) * B) / B) * B; x >= 0; x -= (6 + Math.floor(rf() * 9)) * B) home.push(x)
  for (let x = Math.ceil((near[1] + 3 * B + Math.floor(rf() * 4) * B) / B) * B; x + 3 * B <= W; x += (6 + Math.floor(rf() * 9)) * B) away.push(x)
  return { home, away }
}
/** The window world's places (GUI px), from the picture's size and the chat column's width (W, H, colW). The size
 *  of the screen is the render distance: the picture is wider than any window (backdrop.ts WORLD_W) and
 *  the app's slice crops it to the real window around its middle, so the world is laid out from the middle OUTWARD at
 *  fixed distances in blocks: what matters sits near the chat, far things show only on a wider window, and a block is
 *  always the band's size. The chat column is centred; the chat may sit up to about 150 CSS px either side of the
 *  window's middle (a docked panel: WIN.margin, 75 GUI px), so the first piece on each side starts past that margin.
 *    right of the chat, on the block grid: his dig zone (column 0 at zone; its kept columns -2 to 7 span rightX to
 *      rightX + 80, his way out of it to rightX + 82), then the creatures' ground (free: the golems' lane, the hives and
 *      the villagers, a block apart, room for all of them), the joke machine at its end, the pond, the spot between
 *      the pond and the target, the target; past them (near[1]) only plain ground, flowers and trees.
 *    left of the chat: the git columns (the last two hours), then home: the creeper's spot (a merge conflict), the sign
 *      (its board right-aligned in its spot), the farm, the bed, the house (its spot kept even before one is designed,
 *      so nothing moves when he designs one), the tree; past them (near[0]) only plain ground, flowers and trees.
 *  hide: the chat column with the margin on both sides: his stroll's looking spots keep out of it (he walks across
 *  behind the chat, under the app's scrim, but never stops there). view: the width the sun's and the moon's arc spans
 *  (his window's), so they rise and set where a window shows them. null when the picture is too narrow or too low for
 *  the pieces (the band then keeps its own world). Pure. */
export function windowLayout(W, H, colW) {
  W = Math.max(0, Math.round(Number(W) || 0)); H = Math.max(0, Math.round(Number(H) || 0))
  const cw = Math.max(0, Math.min(W, Math.round(Number(colW) || 0)))
  const M = Math.round(W / 2 / B) * B, hw = Math.ceil(cw / 2)
  const colL = M - hw, colR = M + hw, m = WIN.margin
  const gy = H - WIN.foot
  // the right side, on the block grid
  const rightX = Math.ceil((colR + m + WIN.edge) / B) * B
  const zone = rightX + 2 * B
  // (the creatures' ground starts past his mine's steps, its column 4, so a hive or a villager never stands
  // over them while he digs; it ends where it did: the pond and the target stay put)
  const free0 = rightX + 14 * B, free1 = rightX + 11 * B + WIN.creatures + WIN.machine
  const pond = free1 + B, target = pond + (POND_W + 2) * B
  // the left side: the git columns (eight quarter hours), then home outward, each piece on its own ground
  const terrainX = Math.floor((colL - m - WIN.edge) / B) * B - 8 * B
  let x = terrainX - 4
  const creeper = [x - 4, x]; x -= 6
  const sign = [x - SIGN_MAX_W, x]; x -= SIGN_MAX_W + 2
  // (card 6: the composter's block right of the farm, between it and the sign)
  const fx = Math.floor(x / B) * B, compost = [fx - B, fx], farm = [fx - 3 * B, fx - B]; x = fx - 3 * B - 2
  const bed = [x - 16, x]; x -= 18
  const hx = Math.floor(x / B) * B, house = [hx - 7 * B, hx]; x = hx - 7 * B - 4
  // (card 1: the game's small oak, its crown 5 blocks wide, the trunk in the middle)
  const tx = Math.floor(x / B) * B, tree = [tx - 5 * B, tx]
  const near = [tree[0] - B, target + 2 * B]
  if (near[0] < 0 || near[1] > W || H < WIN.foot + WIN.sky) return null
  // (card 22: his mine's stand, the block right of the dig zone's kept columns; its staircase and tunnel
  // run under the creatures' ground)
  return {
    W, H, gy, M, colL, colR, leftEnd: terrainX - 12, terrainX, rightX, zone, mine: rightX + 10 * B, free: [free0, free1], between: [pond + POND_W * B, pond + (POND_W + 2) * B], pond, target,
    // (his animals' ground, the creatures' ground's first eleven blocks: what a 1915 window shows of it)
    pen: [free0, free0 + 11 * B],
    home: { creeper, sign, farm, bed, house, tree, compost }, near, skyTop: Math.max(0, gy - WIN.sky), hide: [colL - m, colR + m], view: Math.min(W, WIN.view),
  }
}

/** The world: returns { svg, terrain, spawn } (terrain and spawn: the boxes a pointer can name, or null). lanes.win: the
 *  window world's layout (windowLayout), for the world behind the chat; without it, the band's world. */
export function worldScene(d, ctx) {
  const { W, H, view, opts, sky, mode, lanes } = ctx
  const win = lanes.win || null
  const wo = { tree: 'seed', home: 'bed', mobs: true, steve: true, sign: true, terrain: true, nameTag: 'name', op: 'gold', phantom: 'side', flowers: true, joke: true, ...(opts.world || {}) }
  const drop = new Set(opts._worldDrop || []) // the budget ladder's steps (hud.js WORLD_LADDER)
  const vw = view.world || {}
  // Fable's week as this drawing reads it (the model in use's, else the other's): at 0, live (not an old reading), the
  // Ender Dragon's bar is gone (look/hud.js) and its egg appears in his world
  const fab = view.model && view.model.fam === 'Fable' && view.fable ? view.fable : view.fableOther || null
  const fable0 = !!fab && !fab.stale && Number.isFinite(Number(fab.left)) && Math.round(Number(fab.left)) <= 0
  const P = d.p, gy = win ? win.gy : H - 20
  SHOULDER = '' // (set below once his parrot is known; never one from another drawing)
  const r = K.rng(K.hashStr(vw.seed || 'hungerbar'))
  const light = mode === 'light'
  // the backdrop's blocks: calm behind the HUD (in the window world, no HUD lies over them: they are as bright as
  // the band's terrain, and the backdrop's wash over the window does the calming, lighter beside the chat)
  const k = win ? 0.85 : light ? 0.8 : 0.5
  // the terrain is a reading (part 21): drawn brighter than the backdrop so its colours read, with the backdrop's own
  // patterns under a brightness filter (a second set of patterns would cost about 8,000 characters)
  const lift = win ? 1 : light ? 1.25 : 1.7
  const pat = (n, kk = k) => `url(${K.texPattern(d, n, kk, B)})`
  const blk = (x, y, n, w = B, h = B, kk) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${pat(n, kk)}"/>`
  const live = !!ctx.live
  const now = Number(ctx.now) || 0, slow = Number(ctx.slow) || 1 // the clock that phases every loop; 2 under Gentle
  const hint = lanes.hint || null
  let back = '', front = '', mobs = ''
  // (the light his torches, his jack o'lantern and his lantern give at night, over the night's veil)
  let lights6 = ''
  // (the building and night cards' places in the window, and their pictures, for the visits)
  let six6 = null, six6Pics = null
  // (a cobweb in a block's cell, the pack's block picture, else our own threads; the dragon egg side on, as a block:
  // his texture in its model's outline (the importer's item.dragonEgg), else our own)
  const webPic = (x, y) => { const sp = sprite(d, 'tile.cobweb', false); return `<g transform="translate(${x} ${y}) scale(.5)">${K.use(sp ? sp.href : K.item(d, 'cobweb'))}</g>` }
  const eggPic = (x, y) => `<g transform="translate(${x} ${y}) scale(.5)">${K.use(K.item(d, 'dragonEgg'))}</g>`

  // ---------- the ground: grass on dirt, all along ----------
  // the biome the seed picks: its ground (a pack without that picture keeps grass on dirt)
  const bio = BIOMES[biomeOf(vw.seed)] || BIOMES.plains
  const topT = K.tex('tile.' + bio.top) ? bio.top : 'grassSide', underT = K.tex('tile.' + bio.under) ? bio.under : 'dirt'
  // (the holidays: snow falls and lies: look/winter.js. Only what is seen changes: his world's own top block stays, so his
  // farm, his digging and his animals' grass go on as on any other day)
  const winter = win && !drop.has('snow') && winterIn(opts, view) !== null
  const seenTop = winter && topT === 'grassSide' && K.tex('tile.grassSnow') ? 'grassSnow' : topT
  if (winter) back += snowfall(d, W, gy, { now, live, slow })
  // (the window shows the whole stone row and more: its ground is the top block, the block under it, then stone, as
  // the dig zone's rows are; the band's bottom edge shows only the top of the stone row, drawn as the block above it)
  back += win
    ? `<rect x="0" y="${gy}" width="${W}" height="${B}" fill="${pat(seenTop)}"/><rect x="0" y="${gy + B}" width="${W}" height="${B}" fill="${pat(underT)}"/><rect x="0" y="${gy + 2 * B}" width="${W}" height="${H - gy - 2 * B}" fill="${pat('stone')}"/>`
    : `<rect x="0" y="${gy}" width="${W}" height="${B}" fill="${pat(topT)}"/><rect x="0" y="${gy + B}" width="${W}" height="${H - gy - B}" fill="${pat(underT)}"/>`

  const groundEnd = back.length // (the snow he took off his animals' ground is put here: plain grass)

  // ---------- the left zone: the spawn point. Steve stands nearest the HUD; then the sign, the bed, the tree ----------
  const Zw = Math.max(0, lanes.leftEnd)
  const st = vw.steve || {}, act = ['swing', 'look', 'hurt', 'mine', 'build', 'read', 'web'].includes(st.act) ? st.act : 'idle'
  // the seed's tree, among the woods the pack has (oak is always there: ours when the pack lacks it)
  const woods = TREES.filter((t) => t === 'oak' || (hasTile(WOOD[t][0]) && hasTile(WOOD[t][1])))
  const pickT = woods[Math.floor(r() * woods.length)]
  const bioTrees = bio.trees.filter((t) => (t === 'cactus' ? hasTile('cactus') : woods.includes(t)))
  const kind = wo.tree === 'seed' ? (bioTrees.length ? bioTrees[Math.floor(r() * bioTrees.length)] : pickT) : woods.includes(wo.tree) ? wo.tree : wo.tree === 'none' ? null : 'oak'
  const wood = kind && kind !== 'cactus' ? WOOD[kind] : kind === 'cactus' ? ['cactus', null] : null
  // his inventory (absent: not known, as in a demo; loading: not read yet). His tree as he left it: felled, it is a
  // sapling until it has grown back (a cactus grows back a block at a time); while he chops it for an edit's wood it
  // still stands. His wheat at its stage.
  const invW = vw.inv && vw.inv.items ? vw.inv : null
  // (a felled tree grows back only from the sapling he planted, invW.planted; null: the spot is bare)
  const tNow = I.treeState(invW ? invW.tree : null, kind, now, invW ? invW.planted : undefined, invW ? invW.boost : 0)
  const chopping = vw.steve && vw.steve.act === 'build' && vw.steve.did === 'gather'
  const felled = !!kind && !tNow.grown && !chopping
  // his stroll's visits this picture draws (the one in progress and the next, hooks/inventory.ts settle; a demo's
  // are the page's), and whether one of them draws his tree itself (felling it, or growing it with bone meal)
  // (the budget's first step leaves out the next visit, drawn as it begins: what it would draw itself, his
  // tree, his crops, an animal, is drawn as it stands until then)
  const visitsW = invW && Array.isArray(invW.visits) ? (drop.has('next') ? invW.visits.filter((v) => v && v.t0 <= now) : invW.visits) : null
  const treeByVisit = !!visitsW && visitsW.some((v) => v && v.stop === 'chop' && /^(fell|plant|bonemeal)$/.test(v.act) && v.t0 + 30_000 > now)
  // (a far tree his visit fells, drawn by the visit (its index on his home side), and those he felled)
  const farByVisit = visitsW ? visitsW.filter((v) => v && v.stop === 'chop' && v.act === 'farfell' && v.t0 + 30_000 > now && v.p && Number.isFinite(v.p.i)).map((v) => v.p.i) : []
  const farGone = invW && Number.isFinite(invW.far) ? Math.max(0, Math.floor(invW.far)) : 0
  // the trunk's logs (the game's range for its kind, seeded per tree: hooks/inventory.ts; 5 in a demo)
  const trunkN = invW && Number.isFinite(invW.logs) ? invW.logs : 5
  const flowerSeed = [r(), r(), r(), r(), r(), r()]
  const used = [] // [x0, x1) taken on the ground row
  // (the window's home side: each piece on its own spot at a fixed distance from the chat, windowLayout's home;
  // his house's spot is kept even before he designs one)
  const hasHouse = !!(vw.house && Array.isArray(vw.house.rows) && vw.house.rows.length === 5)
  const homeFloor = 1
  const home = win ? win.home : null
  // the farm cards: the garden by the house (the window's; the band has no room): G1, the free block
  // between the house and the tree's spot, G0 the tree spot's last block beside it, S his tree stand's block; what the
  // biome grows there (a hoe tills grass, not podzol, snow or sand; a spruce world's berry bush; bone meal's flowers by
  // the biome, minecraft.wiki: Flower); his farm's, garden's and cane's visits in this picture draw those themselves
  const bioName = biomeOf(vw.seed)
  const GB = { plains: { till: true, flowers: ['dandelion', 'poppy', 'azureBluet', 'oxeyeDaisy', 'cornflower'] }, cherry: { till: true, flowers: [] }, savanna: { till: true, flowers: ['dandelion', 'poppy'] }, taiga: { bush: true, flowers: [] }, snowy: { bush: true, flowers: [] } }[bioName]
  const gardenG = win && home && GB ? { g1: home.house[0] - B, g0: home.house[0] - 2 * B, s: home.house[0] - 3 * B, till: !!GB.till, bush: !!GB.bush, flowers: GB.flowers, w1: null, wild: [] } : null
  const gd = (invW && invW.garden) || {}
  const visitNow = (stop, re) => (visitsW || []).filter((v) => v && v.stop === stop && re.test(v.act) && v.t0 + 30_000 > now)
  // (the band draws no farm visit: a visit costs it about 14,000 characters, and its picture has 8,000 to spare)
  const farmByVisit = !!win && visitNow('farm', /^(harvest|bonewheat)$/).length > 0
  const gVisits = visitNow('garden', /^(harvest|bonewheat|till|berries|flowers|garden)$/)
  const caneByVisit = (visitsW || []).some((v) => v && v.stop === 'fish' && v.p && v.p.cane && v.t0 + 30_000 > now)
  const gHides = (what) => gVisits.some((v) => (what === 'g0' ? /^(harvest|bonewheat|till|berries)$/.test(v.act) : what === 'g1' ? v.act === 'garden' : what === 's' ? v.act === 'garden' && v.p && v.p.from && v.p.from[2] === 's' : v.act === 'garden' && v.p && v.p.from && v.p.from[0] === what))
  const picked = new Set((invW && Array.isArray(invW.picked) ? invW.picked : []).filter(Number.isFinite))
  // the food cards: the campfire in front of the house's left part (its third block) and the cake on the
  // house's floor (its second block); card 15, his pumpkin patch left of his tree, where the world has grass he can till
  // (a wild pumpkin there, the game's patch: minecraft.wiki Pumpkin; the page's every world: these): w the wild one's cell
  // (the far ground's first), p the stem's (the near ground's last), t the cell under the tree's crown
  const fireX = win && home ? home.house[0] + 2 * B : null, cakeX = win && home ? home.house[0] + B : null
  // his furnace at the house's left (its spot's first block, the page's place: left of its wall), the pond's
  // floor his world has (sand, clay or neither: pondFloor), the visits of this picture that draw his furnace's load, his
  // mine, the pond's floor or his flower pot themselves
  const furnaceX = win && home ? home.house[0] : null
  // (card 10: the cell for his farm's water, two blocks right of his crops, past the composter: within 4 blocks of both)
  const wetX = win && home && home.compost ? home.compost[1] : null
  const floorG = win ? pondFloor(vw.seed, bioName) : null
  const v4 = (stop, re) => (visitsW || []).some((v) => v && v.stop === stop && re.test(v.act) && v.t0 + 30_000 > now)
  const patchG = win && home && GB && GB.till ? { w: home.tree[0] - 2 * B, p: home.tree[0] - B, t: home.tree[0] } : null
  const pk = (invW && invW.patch) || null, pVisits = patchG ? visitNow('garden', /^(wildpumpkin|stem|pumpkin|bonestem)$/) : []
  const spot = (sp) => { used.push([sp[0], sp[1]]); return sp[0] }
  if (home && hasHouse) used.push([home.house[0], home.house[1]])
  // a piece the first-run toast would partly cover is not drawn at all (no stub poking out of it)
  const take = (w, top) => { const x1 = used.length ? used[used.length - 1][0] - 2 : Zw - 1; const x0 = x1 - w; if (x0 < homeFloor) return null; if (overlaps({ x: x0, y: top, w, h: gy - top }, hint)) return null; used.push([x0, x1]); return x0 }
  // Steve's column: his side view (4 px) and the pickaxe he holds out. In the window it is his plot place by the dig
  // zone, on the right side (the zone's column 0 is 4 px right of it, as in the band)
  const sx = wo.steve ? (win ? win.zone - 4 : take(13, gy - 26)) : null
  // the creeper (a merge conflict) stands on its own spot beside Steve, never on the sign
  const g = view.git
  const crX = wo.mobs && g && g.tree === 'conflict' && sx !== null && !drop.has('creeper') ? (home ? spot(home.creeper) : take(4, gy - 13)) : null
  // the sign: a standing oak sign on its post, at the game's proportions (a board about 3 blocks wide at most, never
  // a long plank), with the project's name in up to
  // two lines, as a sign's text wraps. The project: a worktree's folder (.claude/worktrees/<name>) names its repository.
  let signW = 0, signLines = []
  if (wo.sign && vw.folder && !drop.has('sign')) {
    signLines = signText(String(vw.folder))
    const room = home ? home.sign[1] - home.sign[0] : Math.max(0, (sx !== null ? sx - 2 : Zw) - 2)
    signW = signLines.length ? Math.min(SIGN_MAX_W, Math.max(SIGN_MIN_W, Math.ceil(Math.max(...signLines.map((l) => K.textWidth(l) / 2))) + 4)) : 0
    if (signW > room) { signW = 0; signLines = [] }
  }
  const signT = signLines.join(' ')
  const signH = signLines.length > 1 ? 11 : 7
  // (in the window, the board right-aligned in its spot: nearest the chat)
  const signX = signW ? (home ? (used.push([home.sign[1] - signW, home.sign[1]]), home.sign[1] - signW) : take(signW, gy - 7 - signH)) : null
  // his wheat farm: two blocks left of the plot place's column in the band (on the zone's grid); in the window, at home,
  // left of the sign, on the block grid
  const farmX = sx === null ? null : home ? spot(home.farm) : Math.max(2, sx + 4 - 3 * B)
  const bedX = wo.home === 'bed' && !drop.has('bed') ? (home ? spot(home.bed) : take(16, gy - 5)) : null
  // a special day's look (options.ts seasonOf; a demo names its own). Christmas: a present stands at the
  // foot of his bed, in every session, and any chest of his is one too. It is nobody's: his inventory never counts it
  // (a demo's own day first, whatever the day is)
  const season = (view.demo && vw.season) || wo.season || vw.season || null
  d.xmas = season === 'christmas'
  const giftX = d.xmas && win && bedX !== null && bedX >= B ? bedX - B : null
  if (giftX !== null) used.push([giftX, giftX + B])
  let treeX = wood && !drop.has('tree') ? (home ? spot(home.tree) : take(24, Math.max(0, gy - 6 * B))) : null
  if (!win && treeX === null && wood && !drop.has('tree') && W - 30 > (lanes.rightX || 0) + 8 * B) treeX = W - 30
  // ---------- the session's helpers by kind (look/crew.js): their creatures' ground on the left zone, left of
  // everything above (and of his house and his farm): a beehive for each live workflow run, a villager at its
  // workstation for each teammate. Where the band has no room left they are not drawn (the Debug screen lists them).
  // A demo's helpers (view.agents, no crew) are allays. ----------
  // (a live session's view always has a crew, an empty one when there is none: sites/band.tsx withSteve; only a demo's
  // view, with none at all, has its view.agents drawn as allays)
  const crew0 = vw.crew ? CR.pruned(vw.crew, now) : { ...CR.crewOf(null), subs: Array.from({ length: Math.min(8, Number(view.agents) || 0) }, (_, i) => ({ id: 'helper-' + i, t0: now - 60_000 - i * 7_000, slot: i })) }
  // (the budget's last steps, hud.js WORLD_LADDER: they hold still, then only one of each kind is drawn; the allays'
  // count still says how many there are)
  const crew = drop.has('crew.few') ? { subs: crew0.subs.filter((a) => (a.slot ?? 0) < CR.SHOWN.allays).slice(-1), runs: crew0.runs.slice(-1).map((r) => ({ ...r, a: r.a.filter((a) => a.end !== undefined && a.end <= now).concat(r.a.filter((a) => a.end === undefined || a.end > now).slice(-1)) })), jobs: crew0.jobs.slice(-1), watches: crew0.watches, mates: crew0.mates.slice(-1) } : crew0
  const crewOn = wo.mobs && !drop.has('crew')
  const spots = { hives: [], villagers: [], flowers: [], lane: null }
  let ownFlower = null, ownFlowerR = null, rzFront = ''
  // the right zone's free ground (a narrow band has no other): left of the pond, from just under the HUD's right label
  // (its right edge is about rightX - 3: a chest may stand under it, a golem's lightning rod must not reach it), and
  // between the pond and the target. The golems' lane takes the first, a hive with its flower the second, one villager
  // what is left (in front of the git columns there, as the target and Steve stand).
  const rz = win ? { a: null, b: null } : { a: [(lanes.rightX || 0) - 11, W - 45], b: [W - 28, W - 12] }
  if (!win && crewOn && crew.jobs.length && rz.a[1] - rz.a[0] >= CL.LANE.w) { spots.lane = rz.a[1] - CL.LANE.w; rz.a = null }
  const farm0 = farmX
  // (the band's house stands at its far left; the window's has its own spot)
  const floor = hasHouse && !win ? 2 + 7 * B + 2 : win ? win.near[0] : 1
  let x1 = null
  // the home side's free ground, left of everything above (a creature's spot, right to left)
  const room = (w) => {
    if (x1 === null) x1 = (used.length ? Math.min(...used.map((u) => u[0])) : Zw) - 2
    // (never on his farm: it is drawn by its own spot, left of his plot)
    if (farm0 !== null && x1 > farm0 && x1 - w < farm0 + 2 * B) x1 = farm0 - 2
    const x0 = x1 - w
    if (x0 < floor || overlaps({ x: x0, y: gy - 17, w, h: 17 }, hint)) return null
    used.push([x0, x1]); x1 = x0 - 2; return x0
  }
  // ---------- the window: the creatures stand on the right side, by his dig zone (win.free, left to right, a block
  // apart, then the one spot between the pond and the target), with room for each: nothing overlaps (in the band the
  // golems' lane and the joke machine could). What the right side has no room for stands on the home side's free
  // ground; what neither has room for is not drawn (the Debug screen still lists it). The joke machine keeps its own
  // spot at the free ground's right end, by the pond, while Joke builds is on, never where a creature stands; when that
  // would leave a creature with no ground at all, the creature has it and the machine is not built. ----------
  let machineAt = null
  let rUsed = [] // [x0, x1) taken on the right side (its flowers keep off them)
  if (win) {
    // one packing, with or without the machine's spot kept: a creature the packing with it has no ground for gets it
    // (a helper says what is at work; the machine is a joke)
    const pack = (machine) => {
      const out = { lane: null, hives: [], villagers: [], own: null, ownR: null, machineAt: null, rUsed: [], lost: 0 }
      let rx = win.free[0], rEnd = win.free[1], between = true
      // (the lever left of the piston, the piston and its rod, the pit two blocks wide; he stands 6 px left of the lever)
      if (machine && rEnd - 48 >= rx) { out.machineAt = rEnd - 40; out.rUsed.push([rEnd - 48, rEnd]); rEnd -= 48 + B }
      const rTake = (w) => { if (rx + w > rEnd) return null; const x0 = rx; rx += w + B; out.rUsed.push([x0, x0 + w]); return x0 }
      const bTake = () => { if (!between) return null; between = false; out.rUsed.push([win.between[0], win.between[1]]); return win.between[0] }
      if (crewOn && crew.jobs.length) { const x = rTake(CL.LANE.w); out.lane = x !== null ? x : room(CL.LANE.w); if (out.lane === null) out.lost++ }
      // the first hive with a block beside it for a flower of its own (its bees work by their hive, never across the chat)
      const runsN = crewOn ? Math.min(CR.SHOWN.hives, crew.runs.length) : 0
      if (runsN) {
        const x = rTake(2 * B), y = x === null ? bTake() : null
        if (x !== null) { out.hives.push(x + B); out.ownR = x } else if (y !== null) { out.hives.push(y); out.ownR = y + B }
        else { const z = room(2 * B); if (z !== null) { out.hives.push(z + B); out.own = z } }
      }
      for (let i = out.hives.length; i < runsN && out.hives.length; i++) { const x = rTake(B); const y = x !== null ? x : room(B); if (y === null) break; out.hives.push(y) }
      const matesN = crewOn ? Math.min(CR.SHOWN.villagers, crew.mates.length) : 0
      for (let i = 0; i < matesN; i++) { const x = rTake(2 * B); const y = x !== null ? x : bTake(); const z = y !== null ? y : room(2 * B); if (z === null) break; out.villagers.push(z) }
      out.lost += runsN - out.hives.length + matesN - out.villagers.length
      return out
    }
    const wantMachine = !!wo.joke && !!K.tex('ent.sheep'), usedN = used.length, x1was = x1
    let p = pack(wantMachine)
    if (p.lost && p.machineAt !== null) { used.length = usedN; x1 = x1was; p = pack(false) }
    spots.lane = p.lane; spots.hives = p.hives; spots.villagers = p.villagers; machineAt = p.machineAt; rUsed = p.rUsed
    ownFlowerR = p.ownR; ownFlower = p.own
    if (farm0 !== null && (p.hives.length || p.villagers.length)) spots.farm = farm0 + 4
  } else if (crewOn && (crew.runs.length || crew.mates.length)) {
    // the first hive keeps a block beside it for a flower of its own, used when the band shows none (the bees need one)
    const runsN = Math.min(CR.SHOWN.hives, crew.runs.length)
    if (runsN) { const x = room(2 * B); if (x !== null) { spots.hives.push(x + B); ownFlower = x } else { const y = room(B); if (y !== null) spots.hives.push(y) } }
    for (let i = spots.hives.length; i < runsN && spots.hives.length; i++) { const x = room(B); if (x === null) break; spots.hives.push(x) }
    // no ground left on the left (a narrow band): the first hive stands in the right zone, between the pond and the
    // target, with a flower of its own beside it (its bees work by their hive, not behind the HUD)
    if (runsN && !spots.hives.length && rz.b && rz.b[0] > (lanes.rightX || 0)) { spots.hives.push(rz.b[0]); ownFlowerR = rz.b[0] + B; rz.b = null }
    for (let i = 0; i < Math.min(CR.SHOWN.villagers, crew.mates.length); i++) { const x = room(2 * B); if (x === null) break; spots.villagers.push(x) }
    // and none for a villager: one stands at its workstation in the right zone, where there is room
    if (crew.mates.length && !spots.villagers.length) {
      if (rz.b && rz.b[0] > (lanes.rightX || 0)) spots.villagers.push(rz.b[0])
      else if (rz.a && rz.a[1] - rz.a[0] >= 2 * B) spots.villagers.push(rz.a[1] - 2 * B)
    }
    // where the bees go when the band shows no flower and the hive has none of its own: his wheat
    if (farm0 !== null) spots.farm = farm0 + 4
  }

  // the tree: a trunk and a crown that stay inside the sky (a short band gets a short tree)
  let crownBox = null
  // (Java's way): in a snowy world a tree the world grew carries a snow
  // layer, 2 texels tall (a GUI px), on the highest block of each column (the game's freeze_top_layer puts it on the top
  // block the motion-blocking heightmap finds: the leaves); Java draws no white leaves. The ground under its crown got no
  // snow: its grass block is the plain one (in the snowy biomes' grass colour), not the snowy one. A tree he grew himself
  // has none (snow comes with the game's snowfall; his world has no weather)
  const snowy = bioName === 'snowy' && topT === 'grassSnow'
  const snowDef = () => d.add('snowcap', (id) => { const sp = sprite(d, 'tile.snow', false); return `<g id="${id}">${sp ? `<svg width="${B}" height="1" viewBox="0 14 16 2" preserveAspectRatio="none">${K.use(sp.href)}</svg>` : `<rect width="${B}" height="1" fill="#F4FCFC"/>`}</g>` })
  const snowCaps = (x, cells) => { const top = new Map(); for (const [c, rr] of cells) if (!top.has(c) || rr > top.get(c)) top.set(c, rr); let s = ''; for (const [c, rr] of top) s += K.use(snowDef(), x + c * B, gy - rr * B - 1); return s }
  const bareUnder = (x, c0, c1) => blk(x + c0 * B, gy, K.tex('tile.grassSideSnowy') ? 'grassSideSnowy' : 'grassSide', (c1 - c0 + 1) * B, B)
  /** A standing tree of a kind at x (its trunk at x + B), or a cactus; snow: its treetops' snow. */
  const treePic = (x, kd, snow = false) => {
    const wd = kd && kd !== 'cactus' ? WOOD[kd] : null
    if (kd === 'cactus') return blk(x + B, gy - 3 * B, 'cactus', B, 3 * B, light ? 0.95 : 0.8)
    if (!wd) return ''
    const trunkH = Math.max(1, Math.min(3, Math.floor(gy / B) - 2)), top = gy - trunkH * B
    const crown = (cx, y, w, h) => `<rect x="${cx}" y="${y}" width="${w}" height="${h}" fill="${light ? '#3F6A2A' : '#1E3214'}"/>` + blk(cx, y, wd[1], w, h, light ? 0.95 : 0.7)
    let t = blk(x + B, top, wd[0], B, trunkH * B)
    if (kd === 'spruce') {
      const hi = top - 2 * B >= -4
      t += crown(x, top, 3 * B, B) + crown(x + B, top - B, B, B) + (hi ? crown(x, top - 2 * B, 3 * B, B) : '')
      if (snow) t += snowCaps(x + B, hi ? [[-1, trunkH + 2], [0, trunkH + 2], [1, trunkH + 2]] : [[-1, trunkH], [0, trunkH + 1], [1, trunkH]])
    }
    else if (kd === 'cherry') t += crown(x - 4, top - B, 3 * B + 8, B) + crown(x, top - 2 * B, 3 * B, B)
    else t += crown(x, top - 2 * B, 3 * B, 2 * B) + (top - 3 * B >= -4 ? crown(x + B, top - 3 * B, B, B) : '')
    return t
  }
  /** (card 1, "fell the whole tree"): in the window his tree is the game's own small tree, side on, its trunk
   *  logs high (look/idle.js treeCells: the oak's crown 5 wide below, 3 wide above, one block over the top log), on its
   *  5-block spot, the trunk in the middle; its leaves on a dark backing, as the fancy leaves read from afar. */
  const realTree = (x, kd, logs, snow = false) => {
    const wd = WOOD[kd] || WOOD.oak, { L, V } = IDLE.treeCells(logs, kd)
    let t = blk(x, gy - logs * B, wd[0], B, logs * B)
    // the leaves, a rect for each run of cells in a row
    const rows = new Map()
    for (const [c, rr] of V) {
      if (nestW && c === -1 && rr === nestW.r) continue
      if (!rows.has(rr)) rows.set(rr, []); rows.get(rr).push(c) }
    for (const [rr, cs] of rows) {
      cs.sort((a, b) => a - b)
      let a = cs[0], prev = cs[0]
      for (const c of [...cs.slice(1), Infinity]) { if (c === prev + 1) { prev = c; continue } const cx = x + a * B, w = (prev - a + 1) * B; t += `<rect x="${cx}" y="${gy - rr * B}" width="${w}" height="${B}" fill="${light ? '#3F6A2A' : '#1E3214'}"/>` + blk(cx, gy - rr * B, wd[1], w, B, light ? 0.95 : 0.7); a = prev = c }
    }
    // (its treetops' snow, the world's own tree's in a snowy world)
    if (snow) t += snowCaps(x, [...L, ...V.filter(([c, rr]) => !(nestW && c === -1 && rr === nestW.r))])
    return t
  }
  // (the window's tree spot is 5 blocks: the trunk in its middle; the band's 3, the trunk in its middle too)
  const trunkX = treeX !== null ? treeX + (win ? 2 : 1) * B : null
  // card 32: his bee nest on his tree's west side (look/idle.js nestOf: grown with it from his sapling near a
  // flower, else his world's own), the window's; its cell keeps no leaf, and it stays when the tree is felled (a block
  // needs nothing under it). Rolled with the hooks' seed (inv-view.js)
  const rollSeed = (invW && invW.herd && invW.herd.seed) || vw.seed || 'hungerbar'
  const nestW = win && trunkX !== null && kind && kind !== 'cactus' && !drop.has('nest') ? IDLE.nestOf(invW, rollSeed, kind, bioName) : null
  // (in a snowy world the ground under his tree spot's crown as the world grew it (the window's 5 blocks, the band's 3)
  // stays a plain grass block: the snow never reached it)
  const ownSnow = (snowy && kind === 'spruce' && (!invW || invW.grownAt == null)) || (winter && kind !== 'cactus')
  if (snowy && kind === 'spruce' && treeX !== null) back += win ? bareUnder(trunkX, -2, 2) : bareUnder(treeX, 0, 2)
  if (treeX !== null && kind === 'cactus') {
    // a cactus, three blocks tall (as the game grows them), on the sand; after he took two, the bottom one grows back
    const ch = felled ? tNow.cactus || 1 : 3
    back += blk(trunkX, gy - ch * B, 'cactus', B, ch * B, light ? 0.95 : 0.8)
  } else if (treeX !== null && wood && treeByVisit) {
    // (his visit draws the tree itself: felled log by log, or grown with bone meal; look/idle.js)
    if (win) crownBox = { x: treeX, y: 0, w: 5 * B, h: gy }
  } else if (treeX !== null && wood && felled && tNow.bare) {
    // felled, and no sapling planted yet (he plants one on his next visit): the bare spot
  } else if (treeX !== null && wood && felled) {
    // felled: the sapling he planted, where the trunk stood, until it has grown (about 16 minutes, less with bone meal)
    const sap = sprite(d, 'tile.' + ({ oak: 'sapling', birch: 'saplingBirch', spruce: 'saplingSpruce', cherry: 'saplingCherry', acacia: 'saplingAcacia' }[kind] || 'sapling'), false)
    back += sap ? `<g transform="translate(${trunkX} ${gy - B}) scale(.5)">${K.use(sap.href)}</g>` : `<rect x="${trunkX + 3.5}" y="${gy - 3}" width="1" height="3" fill="#6B4A2B"/><rect x="${trunkX + 2}" y="${gy - 6}" width="4" height="3" fill="#3F7A2A"/>`
  } else if (treeX !== null && wood) {
    crownBox = win ? { x: treeX, y: 0, w: 5 * B, h: gy } : { x: treeX - 4, y: 0, w: 3 * B + 8, h: gy }
    // (the bees' nest that hung here for the helpers is gone: a subagent is an allay now, a workflow's bees have a hive)
    back += win ? realTree(trunkX, kind, trunkN, ownSnow) : treePic(treeX, kind, ownSnow)
  }
  // ---------- the window's far ground (the render distance): past his places on both sides, only plain ground,
  // flowers and trees, shown by a wider window; the first thing the budget sheds ('far'). The trees are of his tree's
  // kind (the biome's), at seeded spots 6 to 14 blocks apart, never his own: he never walks out there ----------
  if (win && !drop.has('far')) {
    const rf = K.rng(K.hashStr('far|' + (vw.seed || 'hungerbar')))
    // its flowers: one strip of FAR_FLOWERS blocks, seeded, repeated along the far ground on both sides (one pattern:
    // each flower drawn once), under the trees
    if (wo.flowers && !drop.has('flowers') && bio.plants.length) {
      let strip = ''
      for (let i = 0; i < FAR_FLOWERS; i++) {
        const f = rf()
        if (f < 0.55) continue
        const fl = sprite(d, 'tile.' + bio.plants[Math.floor(((f - 0.55) / 0.45) * bio.plants.length) % bio.plants.length], false)
        if (fl) strip += `<g transform="translate(${i * B} 0) scale(.5)">${K.use(fl.href)}</g>`
      }
      if (strip) {
        const fp = d.add('farfl', (id) => `<pattern id="${id}" patternUnits="userSpaceOnUse" x="0" y="${gy - B}" width="${FAR_FLOWERS * B}" height="${B}">${strip}</pattern>`)
        // (none on his pumpkin patch's left cell, the wild pumpkin's)
        back += `<rect y="${gy - B}" width="${patchG ? patchG.w : win.near[0]}" height="${B}" fill="url(${fp})"/><rect x="${win.near[1]}" y="${gy - B}" width="${W - win.near[1]}" height="${B}" fill="url(${fp})"/>`
      }
    }
    // (his tree's own kind, whose pictures the picture has already: another wood's would cost its own patterns)
    // (one tree drawn once, each far tree a use of it: on the block grid, so its textures line up with the ground's)
    // (their spots as farTrees has them; on his home side the nearest he felled are gone, and the one his
    // visit fells is the visit's to draw)
    if (kind) {
      const ft = d.add('fartree', (id) => `<g id="${id}">${treePic(0, kind, snowy || (winter && kind !== 'cactus'))}</g>`), fT = farTrees(vw.seed, win.near, W)
      // (in a snowy world the ground under each far tree's crown as the world grew it, felled or not, stays bare)
      if (snowy && kind === 'spruce') for (const x of [...fT.home, ...fT.away]) back += bareUnder(x, 0, 2)
      fT.home.forEach((x, i) => { if (i >= farGone && !farByVisit.includes(i)) back += K.use(ft, x, 0) })
      for (const x of fT.away) back += K.use(ft, x, 0)
    }
  }
  // card 14: his sugar cane on the pond's far bank, where nothing of the creatures' stands (no flower there then):
  // the game puts cane beside water in these biomes; a natural cane is 2 to 4 blocks tall, 11, 5 and 2 times in 18
  // (minecraft.wiki: Sugar Cane); seeded per world
  const caneU = K.rng(K.hashStr('cane|' + (vw.seed || 'hungerbar')))()
  const caneG = win && /^(plains|desert|taiga|badlands|savanna)$/.test(bioName) && !rUsed.some(([a, b]) => win.between[0] + B > a && win.between[0] < b) ? { x: win.between[0], h: caneU < 11 / 18 ? 2 : caneU < 16 / 18 ? 3 : 4 } : null
  // what grows wild by his garden, whether the near ground's flowers are drawn or not (the hooks pick his
  // visits from it): the plant on G1 and the flowers within 12 blocks of it, by the same seeded slots as below
  if (gardenG && bio.plants.length) for (let i = Math.ceil(win.near[0] / B); i * B < Zw - B; i++) {
    const x = i * B, f = flowerSeed[i % 6]
    if (f < 0.55 || Math.abs(x - gardenG.g1) > 12 * B || used.some(([a, b]) => x + B > a && x < b) || (treeX !== null && x >= treeX - 4 && x < treeX + 3 * B + 4)) continue
    const kindP = bio.plants[Math.floor(((f - 0.55) / 0.45) * bio.plants.length) % bio.plants.length]
    if (x === gardenG.g1) gardenG.w1 = kindP
    else if (I.FLOWERS.includes(kindP) && !picked.has(x)) gardenG.wild.push([x, kindP])
  }
  // flowers and short grass where nothing stands (the seed decides); only the pack's, a decoration has no stand-in
  if (wo.flowers && !drop.has('flowers')) {
    // (in the window, the home side's near ground: from his tree's spot to the git columns; the far ground's below)
    for (let i = win ? Math.ceil(win.near[0] / B) : 0; i * B < Zw - B; i++) {
      const x = i * B, f = flowerSeed[i % 6]
      if (f < 0.55 || used.some(([a, b]) => x + B > a && x < b) || (treeX !== null && x >= treeX - 4 && x < treeX + 3 * B + 4) || overlaps({ x, y: gy - B, w: B, h: B }, hint)) continue
      const plants = bio.plants
      if (!plants.length) continue
      const kindP = plants[Math.floor(((f - 0.55) / 0.45) * plants.length) % plants.length]
      // (the wild plant on his garden's G1 is the garden's to draw; a wild flower he picked is gone)
      if ((gardenG && x === gardenG.g1) || picked.has(x) || gHides(x)) continue
      const fl = sprite(d, 'tile.' + kindP, false)
      if (fl) back += `<g transform="translate(${x} ${gy - B}) scale(.5)">${K.use(fl.href)}</g>`
      // (a flower a bee can take nectar from: the bees of a workflow's hive fly to the nearest)
      if (fl && /^(poppy|dandelion|pinkPetals)$/.test(kindP)) spots.flowers.push(x)
    }
    // the window's right side too, past his dig zone, where nothing stands (not on the pond's ground, nor the target's)
    if (win) for (let x = win.free[0]; x + B <= win.target; x += B) {
      const f = flowerSeed[(x / B) % 6 | 0]
      // (none over his mine's steps, the three blocks he digs and covers again)
      if (f < 0.55 || rUsed.some(([a, b]) => x + B > a && x < b) || (x + B > win.pond && x < win.pond + POND_W * B) || (caneG && x === caneG.x) || (x + B > win.mine + B && x < win.mine + 4 * B)) continue
      const plants = bio.plants
      if (!plants.length) continue
      const kindP = plants[Math.floor(((f - 0.55) / 0.45) * plants.length) % plants.length]
      const fl = sprite(d, 'tile.' + kindP, false)
      if (fl) back += `<g transform="translate(${x} ${gy - B}) scale(.5)">${K.use(fl.href)}</g>`
      if (fl && /^(poppy|dandelion|pinkPetals)$/.test(kindP)) spots.flowers.push(x)
    }
  }
  for (const [x, need] of [[ownFlower, !spots.flowers.length], [ownFlowerR, true]]) {
    if (x === null || !need) continue
    const fk = bio.plants.find((p) => /^(poppy|dandelion|pinkPetals)$/.test(p) && hasTile(p)) || (hasTile('dandelion') ? 'dandelion' : null)
    const fl = fk ? sprite(d, 'tile.' + fk, false) : null
    // (the right zone's in front of the git columns there, with its hive)
    if (fl) { const pic = `<g transform="translate(${x} ${gy - B}) scale(.5)">${K.use(fl.href)}</g>`; if (x === ownFlowerR) rzFront += pic; else back += pic; spots.flowers.push(x) }
  }
  // (one class with the filter in the stylesheet, not the same inline style on every dimmed group: the same
  // filter on the same groups, about 15 characters fewer each)
  const dim = light ? '' : ` class="${P}-br"`
  if (!light) d.style(`.${P}-br{filter:brightness(.82)}`)
  if (giftX !== null) front += `<g${dim}>${chestPic(d, giftX, gy)}</g>`
  if (bedX !== null) { const bed = sprite(d, 'ent.bedSide'); front += `<g transform="translate(${bedX} ${gy - bed.h / 2}) scale(.5)"${dim}>${K.use(bed.href)}</g>` }

  // the sign on its post, standing on the grass: black words on oak, no shadow (as signs are written)
  if (signX !== null && signT) {
    const bh = signH, by = gy - 7 - bh, px = signX + Math.floor(signW / 2) - 0.5
    // the board's planks: a grain line every 2 px, as the oak sign's texture
    let grain = ''
    for (let gy2 = by + 2.5; gy2 < by + bh - 0.5; gy2 += 2) grain += `M${signX + 0.5} ${gy2}h${signW - 1}`
    front += `<g${dim}><rect x="${px}" y="${by + bh}" width="1" height="${gy - by - bh}" fill="${pat('log')}"/>` +
      `<rect x="${signX}" y="${by}" width="${signW}" height="${bh}" fill="#5E4426"/><rect x="${signX + 0.5}" y="${by + 0.5}" width="${signW - 1}" height="${bh - 1}" fill="#B8945F"/><path d="${grain}" stroke="#9C7A48" stroke-width=".5"/></g>`
    signLines.forEach((line, i) => {
      front += `<g transform="translate(${signX + signW / 2} ${by + 1.25 + i * 4.5}) scale(.5)">${K.text(line, 0, 0, { defs: d, color: '#000000', shadow: false, align: 'center' })}</g>`
    })
  }
  const spawn = used.length && (sx !== null || signX !== null) ? { x: Math.min(...used.map((u) => u[0])), y: gy - 26, w: Math.max(...used.map((u) => u[1])) - Math.min(...used.map((u) => u[0])), h: 26 } : null

  // the helpers' creatures (look/crew-look.js), drawn once his place is known; empty without any
  let crewOut = null, parrotBy = ''
  const runCrew = (steve) => {
    const none = { back: '', front: '', mobs: '', shoulder: '', flyer: '', watch: 0, notes: [] }
    if (!crewOn || !(crew.subs.length + crew.runs.length + crew.jobs.length + crew.watches.length + crew.mates.length)) return none
    // (in the window: the right side's sky over his dig zone and the creatures' ground, the band's sky over the ground)
    // (over the near ground, never out over the far ground a narrow window does not show)
    const rx = (lanes.rightX || 0) + 8, sky = win ? [rx, win.near[1] - 10, win.skyTop] : W - 10 - rx >= 30 ? [rx, W - 10] : [8, W - 10]
    try {
      return crewScene({ d, P, W, gy, now, live: live && !drop.has('crew.still'), slow, dim, crew, total: { subs: crew0.subs.length }, rightX: lanes.rightX || 0, sprite, phased, oneShot, routeKeys, stepKeys, SINE, steve, spots, sky })
    } catch {
      return none // a creature that cannot be drawn never takes the world with it
    }
  }
  // ---------- Steve: idle, swing, look or hurt; his pickaxe is the model's (the hotbar's first slot) ----------
  // the name tag sits over his head. (It rose 3 px over the raised pickaxe; with Steve still, he never raises
  // it, and the lift left a gap.) Its highest spot is still kept clear of the sky's phantoms, for the motion to come.
  const tagX = sx !== null ? sx + 4 : 0, tagY = gy - 16, tagYTop = gy - 19
  const name = sx !== null && vw.user && wo.nameTag !== 'off' ? String(vw.user) : ''
  const op = !!vw.op && wo.op !== 'off'
  const label = op && wo.op === 'tag' ? '[OP] ' + name : name
  const tw = label ? K.textWidth(label) / 2 : 0
  const tagLeft = Math.max(0.5, Math.min(Zw - tw - 1, tagX - tw / 2))
  let places = null // where things stand, for the hooks (look/walk.js Places)
  let hand = null // what he holds (an item id, look/items.js), and over his stroll when he strolls: the hotbar's frame follows it
  let props = null // the quiet-time props: { target, pondX, farmX }
  let houseAt = null // where he stands to build his house, while it is not done
  let phantomDive = null // { t: s into the lap, x, headY, LAP }: the first phantom dives at Steve as it passes over him
  const histCols = wo.terrain && g && Array.isArray(g.hist) ? g.hist.slice(-8).map(terrainColumn) : []
  // (the git columns stand right of the HUD in the band; in the window, on the home side beside the chat)
  const terrainX = win ? win.terrainX : (lanes.rightX || 0)
  const nFit = Math.max(0, Math.min(histCols.length, Math.floor((W - 1 - terrainX) / B)))
  const newest = nFit > 0 && histCols[histCols.length - 1] ? { x: terrainX + (nFit - 1) * B, h: histCols[histCols.length - 1].h } : null
  const nightNow = sky && sky.S ? (1 - sky.S.b) > 0.5 : false
  // git's quarter hours (core.js quarters: epoch s / 900): the newest column is now's; placing: the one his commit walk
  // puts his gold block on, drawn with its own top until the block goes on
  const qNow = Math.floor(now / 900_000)
  let placing = null
  const phantomsUp = wo.mobs && Array.isArray(view.moths) && view.moths.length > 0 && !drop.has('phantoms')
  // the jointed Steve: the pack's six parts, or our own when there is no pack (an older pack keeps his old pictures)
  const jointed = sx !== null && (['ent.steveHeadSide', 'ent.steveArmNear', 'ent.steveLegNear'].every((n) => !!K.tex(n)) || !K.tex('ent.steveSide'))
  if (sx !== null && jointed) {
    // ---------- Steve's moves, the game's own  ----------
    // His head's top centre is his origin, in texels (half a GUI px). Each limb turns at its joint; every loop is phased
    // by the clock, so a redraw continues it. What he does follows the kind of work Claude is doing:
    //   a command runs: he mines (a chop every 0.2 s);  an edit: one swing placing a block, the planks in his hand;
    //   reading: he turns to the sign;  the web: the spyglass at his eye;  waiting for you: he faces you;
    //   a tool failed: the red flash (0.5 s);  thinking or idle: he stands, his arms swaying 3 degrees.
    const feet = gy, tier = (view.model && view.model.tier) || 'stone'
    const red = d.add('hurtf3', (id) => `<filter id="${id}" x="-50%" y="0" width="200%" height="100%"><feFlood flood-color="#FF0000" flood-opacity=".3"/><feComposite in2="SourceAlpha" operator="in"/><feComposite in2="SourceGraphic" operator="over"/></filter>`)
    const keysOn = new Set(), key = (n) => { if (live && !keysOn.has(n)) { keysOn.add(n); d.style(steveKey(P, n)) } }
    const actAgo = Number.isFinite(st.agoMs) ? st.agoMs : 0
    // where he is (look/walk.js): his last walk, or his stroll once Claude's turn has ended and he has rested at home
    const walk = vw.walk && Number.isFinite(vw.walk.t0) && Number.isFinite(vw.walk.x0) ? vw.walk : null
    const strollFrom = Number.isFinite(vw.strollFrom) ? vw.strollFrom : null
    const arrive = walk ? arrival(walk) : 0
    // a job's move begins when he arrives at its place (the hooks break the plot's block by the same clock)
    const ago = act !== 'hurt' && act !== 'look' && walk ? now - Math.max(now - actAgo, arrive) : actAgo
    const loopS = (n, per, seed = 0, t = SINE) => { key(n); return phased(`${P}-${n}`, per * slow, now, seed, t) }
    const swingOnce = () => { key('sw'); return oneShot(`${P}-sw`, MOVES.swing.dur * slow, ago) }
    const sway = { near: { rest: -18, cls: 's', style: live ? loopS('in', MOVES.idle.period) : '' }, far: { rest: 0, cls: 's', style: live ? loopS('if', MOVES.idle.period) : '' } }
    const pick = { kind: 'tool', href: K.item(d, 'pickaxe-' + tier) }
    // the right tool for the block: a shovel for grass and dirt, an axe for wood, the pickaxe for stone and
    // for the rest, all at the model's tier; the same timings, only the look differs.
    const toolOf = (t) => ({ kind: 'tool', href: K.item(d, t + '-' + tier) })
    const toolFor = (cell) => { const t = GR.toolFor(cell); return t === 'pickaxe' ? pick : toolOf(t) }
    // planks of the seed's wood (the tree's kind), for the plot and his hand; the item id is the inventory's own
    // (planksAcacia for acacia), and the oak picture stands in when the pack has none of that wood
    const plankName = { oak: 'planks', birch: 'planksBirch', spruce: 'planksSpruce', cherry: 'planksCherry', acacia: 'planksAcacia' }[kind] || 'planks'
    // each picture is put in the defs only when it is drawn (the budget is tight)
    const plankPic = {}
    const planksOf = (id = plankName) => plankPic[id] !== undefined ? plankPic[id] : (plankPic[id] = sprite(d, 'tile.' + id, false) || sprite(d, 'tile.planks', false))
    const dirtOf = () => sprite(d, 'tile.dirt', false)
    // with his inventory known the plot names each planks cell's wood ('planks' is oak); else 'planks' is the session's
    const ids = !!invW && !invW.loading
    const plankId = (c) => (c === 'planks' && !ids ? plankName : c)

    // ---------- his dig zone (look/ground.js):
    // six columns in front of his plot place (column 0 is the old plot column, in his own column), each its
    // top, the block under it and the stone (the band's last 4 px). Commands dig it a cell at a time, at the game's break
    // times, from where his reach of two blocks lets him; edits put planks in its last dug cell; dug out, it is filled
    // back. Kept per project in his inventory (hooks/inventory.ts). Its cells are drawn once his places are known (his
    // stroll's climbs change them); the zone as his walk has made it by now gives the cell a command digs. ----------
    const PX = sx + 4, cX = (c) => PX + c * B, cY = (r) => gy + (r - 1) * B
    // (untouched ground in the desert or the badlands: its block under the top is sandstone or terracotta, not dirt)
    const underId = GR.underOf(biomeOf(vw.seed))
    const zone = GR.zoneFrom(vw.zone) || (underId !== 'dirt' ? GR.zone0(underId) : null)
    const grassy = topT === 'grassSide' || topT === 'grassSnow'
    const wEd = walk && Array.isArray(walk.edits) ? walk.edits : []
    // the changes his walk still has to make (each when he gets there): the zone kept already holds them, so they are
    // undone to draw the ground as it stands now; a change already made is never drawn again (a block his walk
    // placed and a command then broke stays broken)
    const wFut = wEd.filter((e) => e.t > now)
    const zWalk = wFut.length ? GR.before(zone, wFut) : zone
    const target = Array.isArray(st.cell) && st.cell.length === 2 ? st.cell : GR.nextTarget(zWalk)
    // the block a command digs, as it is once he gets there (the fill puts back the cell it digs first)
    const tCell = target ? GR.cellAt(zone, target[0], target[1], now, grassy) : 'air'
    // (an old live atom's 'deep' breaks nothing, as the hooks' digDone; 'none': his way there was shut, nothing to dig)
    const mining = act === 'mine' && live && !st.ended && st.did !== 'refill' && st.did !== 'deep' && st.did !== 'none' && !!target && GR.solid(tCell)
    const shade = (c, r, o) => `<rect x="${cX(c)}" y="${cY(r)}" width="${B}" height="${B}" fill="#000" fill-opacity="${o}"/>`
    // an open cell: what is behind it (dirt, the stone in the stone's row), in shadow
    // (the block under the top is the biome's: sandstone in the desert, terracotta in the badlands; a sand top's is sand)
    const holePic = (c, r) => (r <= 0 ? '' : blk(cX(c), cY(r), r === 3 ? 'stone' : r === 2 ? underT : /^(sand|redSand)$/.test(topT) ? topT : 'dirt') + shade(c, r, 0.62))
    const blockPic = (v, c, r) => {
      if (v === 'grass') return blk(cX(c), cY(r), seenTop)
      if (/^(dirt|stone|cobble|sand)$/.test(v) || v === underT) return blk(cX(c), cY(r), v)
      const sp = /^planks/.test(v) ? planksOf(plankId(v)) : sprite(d, 'tile.' + v, false)
      return sp ? `<g transform="translate(${cX(c)} ${cY(r)}) scale(.5)"${dim}>${K.use(sp.href)}</g>` : blk(cX(c), cY(r), /^(sand|redSand|sandstone)$/.test(v) ? 'sand' : 'dirt')
    }
    // the game's cracks over a block's break time (T s), from ago ms
    // (each stage shown for its quarter; never two keyframes at one offset, none past 100%)
    const crackKeys = () => d.style([0, 1, 2, 3].map((i) => `@keyframes ${P}-k${i}{${i ? `0%,${i * 25}%{opacity:0}${i * 25 + 0.01}%,` : '0%{opacity:0}0.01%,'}${(i + 1) * 25}%{opacity:1}${i < 3 ? `${(i + 1) * 25 + 0.01}%,100%{opacity:0}` : ''}}`).join(''))
    const cracksAt = (c, r, T, agoMs) => [0, 3, 6, 9].map((n, i) => { const cr = sprite(d, 'tile.destroy' + n, false); return cr ? `<g class="${P}-m" opacity="0" style="${oneShot(`${P}-k${i}`, T, agoMs)}" transform="translate(${cX(c)} ${cY(r)}) scale(.5)">${K.use(cr.href)}</g>` : '' }).join('')
    let digFx = '', dropS = null
    // ---------- his house (the designer page's code, /hb house), at the band's left edge (in the window: its own spot
    // past the bed), as far as he has built it: bottom row first, left to right, a block for each edit; a door's top
    // comes with its bottom ----------
    const hx = home ? home.house[0] : 2
    // (card 26: the glass his house's design still needs, for his furnace's sand: hooks/inventory.ts)
    let houseGlass = 0
    // (his house's built wall, [col, row from its bottom 1, letter] of each solid block: his painting and his
    // wall torch hang on it; a door is no wall)
    let houseWall = []
    if (hasHouse) {
      const HB = { p: 'planks', s: 'planksSpruce', b: 'planksBirch', h: 'planksCherry', l: 'log', c: 'cobble', t: 'stoneBricks', r: 'bricks', n: 'sandstone', w: 'whiteWool', g: 'glass', d: 'doorBottom', D: 'doorTop' }
      const rows = vw.house.rows, order = []
      for (let rr = 4; rr >= 0; rr--) for (let cc = 0; cc < 7; cc++) { const k = rows[rr][cc]; if (k !== '.' && k !== 'D') order.push([rr, cc, k]) }
      const n = Math.min(order.length, Math.max(0, Number(vw.house.built) || 0))
      // (the design's planks, log and door of his tree's wood, as he builds them: items.js houseTile; the named
      // block's picture stands in when the pack has none of that wood's)
      const put = (rr, cc, k) => { const own = I.houseTile(HB[k], kind), sp = sprite(d, 'tile.' + own, false) || (own !== HB[k] ? sprite(d, 'tile.' + HB[k], false) : null); return sp ? `<g transform="translate(${hx + cc * B} ${gy - (5 - rr) * B}) scale(.5)"${dim}>${K.use(sp.href)}</g>` : blk(hx + cc * B, gy - (5 - rr) * B, 'planks') }
      for (let i = 0; i < n; i++) { const [rr, cc, k] = order[i]; back += put(rr, cc, k); if (k === 'd' && rr > 0 && rows[rr - 1][cc] === 'D') back += put(rr - 1, cc, 'D') }
      houseGlass = order.slice(n).filter((q) => q[2] === 'g').length
      if (winter) back += snowCaps(hx, order.slice(0, n).filter((q) => q[2] !== 'd').map(([rr, cc]) => [cc, 5 - rr]))
      houseWall = order.slice(0, n).filter((q) => q[2] !== 'd' && q[2] !== 'D').map(([rr, cc, k]) => [cc, 5 - rr, k])
      if (n < order.length) houseAt = hx + 7 * B + 3 // he builds from its right side
    }
    // The cobweb he put where his roof's logs meet its corner log, while his design
    // keeps that cell empty (a visit placing it draws it itself)
    const webAt = hasHouse && invW && Array.isArray(invW.web) && (vw.house.rows[5 - invW.web[1]] || '')[invW.web[0]] === '.' ? { x: hx + invW.web[0] * B, y: gy - invW.web[1] * B } : null
    if (webAt && !(visitsW || []).some((v) => v && v.stop === 'craft' && v.act === 'cobweb' && v.t0 + 30_000 > now)) back += `<g${dim}>${webPic(webAt.x, webAt.y)}</g>`
    // farmland side on (the page's: its dirt side, the top's edge a pixel high), and a plant on a block's top
    // (a crop at its stage, the nearest younger one a pack has; a flower, a bush, the cane), the pack's only: a
    // decoration has no stand-in, as the near ground's flowers
    const farmDef = (n) => { const m = K.tex('tile.' + n) ? n : 'farmland', ft = sprite(d, 'tile.' + m, false); return ft ? d.add('fs-' + m, (id) => `<g id="${id}">${blk(0, 1, 'dirt', B, B - 1)}<svg width="${B}" height="1" viewBox="0 0 16 16" preserveAspectRatio="none">${K.use(ft.href)}</svg></g>`) : null }
    const farmPic = (x, n) => { const f = farmDef(n); return f ? K.use(f, x, gy) : '' }
    const plantTile = (n) => { if (/^wheat\d$/.test(n)) { let k = +n.slice(5); while (k > 0 && !K.tex('tile.wheat' + k)) k--; return 'wheat' + k } if (/^berryBush\d$/.test(n) && !K.tex('tile.' + n)) return 'berryBush3'; return n }
    // card 15: the pumpkin stem at its age (the game's stem_growth model: the grey stem's top 2 x (age + 1)
    // texels, standing on the farmland, tinted by its age), or bent to the pumpkin it set (the attached stem, its side
    // face; mirrored for a pumpkin on its right)
    const stemDef = (a, side) => {
      const n = side ? 'stemAttached' : 'stem' + a, sp = sprite(d, 'tile.' + n, false)
      if (!sp) return null
      if (side) return d.add('stem-' + n + (side === 't' ? 'r' : ''), (id) => `<g id="${id}">${side === 't' ? `<g transform="translate(${B} 0) scale(-1 1)">` : '<g>'}<g transform="scale(.5)">${K.use(sp.href)}</g></g></g>`)
      return d.add('stem-' + n, (id) => `<g id="${id}"><svg y="${B - (a + 1)}" width="${B}" height="${a + 1}" viewBox="0 0 16 ${2 * (a + 1)}" preserveAspectRatio="none">${K.use(sp.href)}</svg></g>`)
    }
    const stemPic = (x, a, side) => { const u = stemDef(a, side); return u ? K.use(u, x, gy - B) : '' }
    const plantPic = (x, n, y = gy - B) => { const sp = sprite(d, 'tile.' + plantTile(n), false); return sp ? `<g transform="translate(${x} ${y}) scale(.5)">${K.use(sp.href)}</g>` : '' }
    {
      const tT = sprite(d, 'tile.target', false), fl = farmX !== null ? K.tex('tile.farmland') : null
      // (in the window: at their fixed distances past the creatures' ground)
      const tgt = win ? win.target : W - 12, pX = win ? win.pond : W - 44, fX = farmX
      if (tT) front += `<g transform="translate(${tgt} ${gy - B}) scale(.5)"${dim}>${K.use(tT.href)}</g>`
      // (the window's pond is 6 blocks wide and 2 deep, card 7; the band's 2 blocks of one)
      back += win ? `<rect x="${pX}" y="${gy}" width="${POND_W * B}" height="${2 * B}" fill="#1c2f5c"/>` + blk(pX, gy, 'water', POND_W * B, 2 * B) : blk(pX, gy, 'water', B, B) + blk(pX + B, gy, 'water', B, B)
      // his two crops, each at its stage (card 11: bone meal's stages too); a farm visit in this picture draws them
      // (card 10: dry farmland, growing slower, until the water he poured beside it has made it moist)
      const wetAt = invW ? I.wetAtOf(invW.wet) : null, moist = wetAt !== null && now >= wetAt
      if (fl) for (let i = 0; i < 2; i++) back += farmPic(fX + i * B, moist ? 'farmland' : 'farmlandDry') + (farmByVisit ? '' : plantPic(fX + i * B, 'wheat' + I.farmStage(invW ? invW.farm : null, now, invW && Array.isArray(invW.fboost) ? invW.fboost[i] : 0, wetAt)))
      // the garden by the house: G0's dry farmland and its wheat (card 9) or his spruce world's berry bush
      // (card 16), the plants on G1 and on his tree stand's block (cards 12, 13)
      if (gardenG) {
        const g0 = gd.g0 && Number.isFinite(gd.g0.t) ? gd.g0 : null
        if (g0 && !gVisits.some((v) => v.act === 'till')) back += farmPic(gardenG.g0, 'farmlandDry')
        if (g0 && !gHides('g0')) back += plantPic(gardenG.g0, 'wheat' + I.wheatStage(g0.t, now, g0.b, I.WHEAT_DRY_MS))
        if (gardenG.bush && !gHides('g0')) back += plantPic(gardenG.g0, 'berryBush' + I.bushStage(invW ? invW.bush : null, now))
        // (G1's wild plant, as the world made it, is the near ground's decoration: it goes with the budget's flowers)
        const g1 = typeof gd.g1 === 'string' ? gd.g1 : wo.flowers && !drop.has('flowers') ? gardenG.w1 : null
        if (g1 && !gHides('g1')) back += plantPic(gardenG.g1, g1)
        if (gd.s && !gHides('s')) back += plantPic(gardenG.s, gd.s)
        if (g1 && I.FLOWERS.includes(g1)) spots.flowers.push(gardenG.g1)
      }
      // card 15: his pumpkin patch: the wild pumpkin the world made, until he breaks it; his stem on dry
      // farmland at its age, and the pumpkin it set beside it, the stem bent to it; a visit there draws it itself
      // (only a wide window shows it: the budget sheds it right after the cane, look/hud.js windowSvg)
      if (patchG && !pVisits.length && !drop.has('patch')) {
        if (!pk || pk.wild == null) back += plantPic(patchG.w, 'pumpkinSide')
        const st = I.stemState(pk, now)
        if (st) { const sd = st.grown ? I.pumpkinSideOf(vw.seed, st.at) : null; back += farmPic(patchG.p, 'farmlandDry') + stemPic(patchG.p, st.age, sd) + (sd ? plantPic(sd === 't' ? patchG.t : patchG.w, 'pumpkinSide') : '') }
      }
      // card 14: his sugar cane on the pond's far bank, where the biome grows it (minecraft.wiki: Sugar Cane, not in a
      // cherry grove; a snowy world's water is ice), as tall as it has grown; a crossing that cuts it draws it itself
      // (only a wide window shows the pond's far bank: the budget sheds the cane first, look/hud.js windowSvg)
      if (caneG && !caneByVisit && !drop.has('cane')) for (let r = 1; r <= I.caneHeight(invW ? invW.cane : null, now, caneG.h); r++) back += plantPic(caneG.x, 'sugarCane', gy - r * B)
    }
    // ---------- what he made and placed: the crafting table and the chest in the house's corner, the composter by
    // the farm (in the window; the band has no room for them). A visit that places one draws it itself ----------
    const craftSpot = win && home ? { table: home.house[1] - 2 * B, chest: home.house[1] - 3 * B } : null
    const boxX = win && home && home.compost ? home.compost[0] : null
    const visitAt = (stop, act) => !!visitsW && visitsW.some((v) => v && v.stop === stop && v.act === act && v.t0 + 30_000 > now)
    if (craftSpot && invW && invW.table && !visitAt('craft', 'table')) { const ct = sprite(d, 'tile.craftingTableFront', false); back += ct ? `<g transform="translate(${craftSpot.table} ${gy - B}) scale(.5)"${dim}>${K.use(ct.href)}</g>` : blk(craftSpot.table, gy - B, 'planks') }
    if (craftSpot && invW && invW.chest && !visitAt('craft', 'chest') && !visitAt('craft', 'store')) back += `<g${dim}>${chestPic(d, craftSpot.chest, gy, 0)}</g>`
    // card 17: his campfire, lit (its item picture is its side, as the page draws it), and its smoke: the
    // game's cosy smoke rises 0.07 blocks a tick for 80 to 130 ticks, fading at its end (minecraft.wiki: about 10
    // blocks; the particle's own numbers [likely]); six puffs on a 5 s loop locked to the clock (the page's six; the game
    // makes more). y0: the ground's top (a visit draws it in its own cell)
    // (card 36: tall, a signal fire on a hay bale: its smoke rises about 24 blocks, its particles living 280 to
    // 330 ticks against the cosy smoke's 80 to 130 (minecraft.wiki Campfire) [likely]; ten puffs on a 16.5 s loop)
    const campfirePic = (x, y0 = gy, tall = false) => {
      const cf = sprite(d, 'item.campfire', false)
      let s = cf ? `<g transform="translate(${x} ${y0 - B}) scale(.5)">${K.use(cf.href)}</g>` : `<rect x="${x + 0.5}" y="${y0 - 3.5}" width="7" height="3.5" fill="#6B4A2B"/>`
      if (!live) return s
      if (tall) {
        if (!d.has('smk')) campfirePic(-99, gy, false)
        if (!d.has('sgk')) { d.add('sgk', () => ''); d.style(`@keyframes ${P}-sg{0%{transform:translate(0,0);opacity:0}5%{opacity:.8}75%{opacity:.6}100%{transform:translate(var(--dx),-184px);opacity:0}}`) }
        s += `<g transform="translate(${x + 4} ${y0 - 4})">`
        for (let i = 0; i < 10; i++) s += `<g class="${P}-m" style="--dx:${[-1.5, 1, -0.5, 2, -2, 0.5, 1.5, -1, 0, 2.5][i]}px;${phased(`${P}-sg`, 16.5 * slow, now, (i * 16.5) / 10)}">${K.use('#' + d.id('smk'))}</g>`
        return s + '</g>'
      }
      if (!d.has('smk')) {
        const sm = sprite(d, 'ent.smoke', false)
        d.add('smk', (id) => `<g id="${id}">${sm ? `<g transform="translate(-2 -2) scale(.5)">${K.use(sm.href)}</g>` : '<rect x="-1.5" y="-1.5" width="3" height="3" fill="#9A9A9A"/>'}</g>`)
        d.style(`@keyframes ${P}-sm{0%{transform:translate(0,0);opacity:0}8%{opacity:.8}70%{opacity:.6}100%{transform:translate(var(--dx),-56px);opacity:0}}`)
      }
      s += `<g transform="translate(${x + 4} ${y0 - 4})">`
      for (let i = 0; i < 6; i++) s += `<g class="${P}-m" style="--dx:${[-1.5, 1, -0.5, 2, -2, 0.5][i]}px;${phased(`${P}-sm`, 5 * slow, now, (i * 5) / 6)}">${K.use('#' + d.id('smk'))}</g>`
      return s + '</g>'
    }
    // card 32: his bee nest (its front with honey once full: look/idle.js honeyLevel; the band is drawn
    // again then) and his campfire on the ground under it, its smoke rising to it; a visit taking its honey draws the
    // nest itself, one placing the campfire the campfire
    const nestPic = (x, y, honey) => { const sp = sprite(d, honey ? 'tile.nestFrontHoney' : 'tile.nestFront', false) || sprite(d, 'tile.nestFront', false); return sp ? `<g transform="translate(${x} ${y}) scale(.5)">${K.use(sp.href)}</g>` : `<rect x="${x}" y="${y}" width="${B}" height="${B}" fill="${honey ? '#E0A030' : '#C8A050'}"/><rect x="${x}" y="${y + 3}" width="${B}" height="1" fill="#6B4A2B"/>` }
    if (nestW) {
      const nx = trunkX - B, ny = gy - nestW.r * B
      if (!visitAt('chop', 'honey')) back += `<g${dim}>${nestPic(nx, ny, IDLE.honeyLevel(nestW, now) >= 5)}</g>`
      if (nestW.fire && !visitAt('chop', 'nestfire')) back += `<g${dim}>${campfirePic(nx)}</g>`
    }
    // card 20: his cake side on, as many slices gone as he ate (each takes 2 of its 14 texels from its west
    // side; the page shows the inside a bite leaves at its edge)
    const cakePic = (x, b, y0 = gy) => {
      const sd = sprite(d, 'tile.cakeSide', false), inn = b ? sprite(d, 'tile.cakeInner', false) : null, w = 7 - b
      if (!sd) return `<rect x="${x + 0.5 + b}" y="${y0 - 4}" width="${w}" height="4" fill="#E9D5B5"/>`
      return `<svg x="${x + 0.5 + b}" y="${y0 - 4}" width="${w}" height="4" viewBox="${1 + 2 * b} 8 ${14 - 2 * b} 8">${K.use(sd.href)}</svg>` + (inn ? `<svg x="${x + 0.5 + b}" y="${y0 - 4}" width=".5" height="4" viewBox="1 8 1 8" preserveAspectRatio="none">${K.use(inn.href)}</svg>` : '')
    }
    const craftAt = (re) => !!visitsW && visitsW.some((v) => v && v.stop === 'craft' && re.test(v.act) && v.t0 + 30_000 > now)
    // his furnace (unlit; lit over it while sm smelts, until its last item is done), his flower pot (its item
    // picture standing on y, as the page draws it, with its flower in it), open cells (the block behind each, the ground's
    // own, in shadow; each row's run one rect), the pond's floor (its sand one rect, its clay the block; a cell he dug is
    // water one block deeper)
    let foKeys = false
    const furnacePic = (x, sm) => {
      const f0 = sprite(d, 'tile.furnaceFront', false)
      let s = f0 ? `<g transform="translate(${x} ${gy - B}) scale(.5)">${K.use(f0.href)}</g>` : blk(x, gy - B, 'cobble')
      const done = sm && Number.isFinite(sm.t) ? sm.t + (Number(sm.n) || 1) * IDLE.SMELT_MS : 0
      const f1 = done > now ? sprite(d, 'tile.furnaceFrontOn', false) : null
      if (f1) {
        if (live && !foKeys) { foKeys = true; d.style(`@keyframes ${P}-fo{to{opacity:0}}`) }
        s += `<g${live ? ` class="${P}-m" style="animation:${P}-fo .01s linear 1 both;animation-delay:${((done - now) / 1000).toFixed(2)}s"` : ''} transform="translate(${x} ${gy - B}) scale(.5)">${K.use(f1.href)}</g>`
      }
      return s
    }
    const potPic = (cx, y, fl) => {
      const pt = sprite(d, 'item.flowerPot', false), fs = fl ? sprite(d, 'tile.' + fl, false) : null
      return (fs ? `<g transform="translate(${cx - 3} ${y - 10}) scale(.375)">${K.use(fs.href)}</g>` : '') + (pt ? `<g transform="translate(${cx - 3} ${y - 6}) scale(.375)">${K.use(pt.href)}</g>` : `<rect x="${cx - 1.5}" y="${y - 3}" width="3" height="3" fill="#7C4536"/>`)
    }
    const behind = (r) => (r >= 2 ? 'stone' : r === 1 ? underT : /^(sand|redSand)$/.test(topT) ? topT : 'dirt')
    const holeAt = (x, y, r, w = B) => blk(x, y, behind(r), w, B) + `<rect x="${x}" y="${y}" width="${w}" height="${B}" fill="#000" fill-opacity=".62"/>`
    const holesPic = (x0, cells) => {
      let s = ''
      for (const r of [...new Set(cells.map((q) => q[1]))]) {
        const cs = cells.filter((q) => q[1] === r).map((q) => q[0]).sort((a, b) => a - b)
        for (let i = 0; i < cs.length;) { let j = i; while (j + 1 < cs.length && cs[j + 1] === cs[j] + 1) j++; s += holeAt(x0 + cs[i] * B, gy + r * B, r, (j - i + 1) * B); i = j + 1 }
      }
      return s
    }
    // card 10: his farm's water in its hole (a source's surface a block's 8/9 up: the hole's back over it),
    // a lily pad on it (the game draws a lily pad flat on the water: side on, a thin line of its green), or a slab in the
    // hole's upper half (its planks' side) with the water under it
    const wetPic = (x, cover, y0 = gy) => {
      let s = holeAt(x, y0, 0) + `<rect x="${x}" y="${y0 + 1}" width="${B}" height="${B - 1}" fill="#1c2f5c"/>` + blk(x, y0 + 1, 'water', B, B - 1)
      if (cover === 'lilyPad') s += `<rect x="${x + 0.5}" y="${y0 + 0.4}" width="${B - 1}" height=".6" fill="${lilyGreen()}"/>`
      else if (cover === 'slab') { const pl = planksOf(); s += pl ? `<svg x="${x}" y="${y0}" width="${B}" height="${B / 2}" viewBox="0 0 16 8">${K.use(pl.href)}</svg>` : blk(x, y0, 'planks', B, B / 2) }
      return s
    }
    // (the lily pad's own green: the mean of its picture's pixels, the pack's; the game's lily pad colour without one)
    const lilyGreen = () => { const t = K.tex('item.lilyPad'); if (!t) return '#71C35C'; const g = K.texIndices(t), c = [0, 0, 0]; let n = 0; for (const row of g) for (const v of row) if (v >= 0) { const h = t.pal[v]; if (h.length > 7 && h.slice(7, 9) !== 'ff') continue; for (let k = 0; k < 3; k++) c[k] += parseInt(h.slice(1 + 2 * k, 3 + 2 * k), 16); n++ } return n ? '#' + c.map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('') : '#71C35C' }
    const deepPic = (x, y) => `<rect x="${x}" y="${y}" width="${B}" height="${B}" fill="#1c2f5c"/>` + blk(x, y, 'water')
    const floorPic = (x0, fl, dugBits, skip = 0) => {
      let s = ''
      const y = gy + 2 * B
      for (let i = 0; i < fl.length;) {
        if (skip & (1 << i)) { i++; continue }
        if (dugBits & (1 << i)) { s += deepPic(x0 + i * B, y); i++; continue }
        if (fl[i] === 'clay') { const cl = sprite(d, 'tile.clay', false); s += cl ? `<g transform="translate(${x0 + i * B} ${y}) scale(.5)">${K.use(cl.href)}</g>` : `<rect x="${x0 + i * B}" y="${y}" width="${B}" height="${B}" fill="#A0A6B3"/>`; i++; continue }
        if (fl[i] === 'sand') { let j = i; while (j + 1 < fl.length && fl[j + 1] === 'sand' && !((dugBits | skip) & (1 << (j + 1)))) j++; s += blk(x0 + i * B, y, 'sand', (j - i + 1) * B, B); i = j + 1; continue }
        i++
      }
      return s
    }
    if (fireX !== null && invW && invW.fire && !craftAt(/^campfire$/)) back += `<g${dim}>${campfirePic(fireX)}</g>`
    if (cakeX !== null && invW && Number.isFinite(invW.cake) && invW.cake < 7 && !craftAt(/^(cake|slice)$/)) back += `<g${dim}>${cakePic(cakeX, invW.cake)}</g>`
    if (boxX !== null && invW && Number.isFinite(invW.compost) && !visitsW?.some((v) => v && v.stop === 'compost' && v.p && v.p.place && v.t0 + 30_000 > now)) { const cs = sprite(d, 'tile.composterSide', false); back += cs ? `<g transform="translate(${boxX} ${gy - B}) scale(.5)"${dim}>${K.use(cs.href)}</g>` : blk(boxX, gy - B, 'planks') }
    // ---------- what his mining and smelting left in his world (a visit there draws its own) ----------
    // his furnace at the house's left, its front lit while it smelts (out when its last item is done: a picture standing
    // longer shows it out); his flower pot on the table's top, with its flower; his mine right of the dig zone: the cells
    // standing open (the block behind each in shadow, as the dig zone's), the cover he put back over its steps (dirt
    // until the grass has grown over it again); the pond's floor his world has (sand, clay; a cell he dug is water)
    if (furnaceX !== null && invW && invW.furnace) back += `<g${dim}>${furnacePic(furnaceX, invW.smelt)}</g>`
    if (craftSpot && invW && typeof invW.pot === 'string' && !craftAt(/^pot$/)) back += `<g${dim}>${potPic(craftSpot.table + B / 2, gy - B, invW.pot)}</g>`
    if (win && invW && invW.mine && Number.isFinite(invW.mine.n) && !v4('mine', /^mine$/)) {
      const mn = invW.mine, grassy4 = /^(grassSide|grassSnow|podzolSide)$/.test(topT)
      // (once his tunnel reaches the old mineshaft's corridor (webCol, with the hooks' seed), the corridor stands open, its
      // cobweb in its upper cell until he cuts it)
      const wc = IDLE.webCol(rollSeed)
      back += holesPic(win.mine, IDLE.mineOpen(mn.n, wc))
      if (mn.n === wc) back += webPic(win.mine + (4 + wc) * B, gy + 2 * B)
      for (const [c] of IDLE.MINE_COVER) if (mn.cover === 'cobble' || !grassy4 || now < IDLE.coverGrass(c, mn.c)) back += blk(win.mine + c * B, gy, mn.cover === 'cobble' ? 'cobble' : /^(sand|redSand)$/.test(topT) ? topT : 'dirt')
    }
    // (the dragon egg on his mine's third block, there since Fable's week read 0, until he takes it the torch way (his
    // visit to his mine draws it then); without an inventory (a demo), while the week reads 0)
    const eggWaits = invW ? !!invW.dragon && !Number.isFinite(invW.dragon.got) : fable0
    if (win && eggWaits && !(visitsW || []).some((v) => v && v.stop === 'mine' && v.p && v.p.egg && v.t0 + 30_000 > now)) back += `<g${dim}>${eggPic(win.mine + 3 * B, gy - B)}</g>`
    // (a dig visit in this picture draws the cells it digs; the rest as they are)
    const digging = floorG ? (visitsW || []).filter((v) => v && v.stop === 'fish' && v.act === 'dig' && v.t0 + 30_000 > now).flatMap((v) => (v.p && Array.isArray(v.p.cells) ? v.p.cells.map((q) => q[0]) : [])) : []
    if (wetX !== null && invW && invW.wet && !(visitsW || []).some((v) => v && v.stop === 'farm' && v.act === 'water' && v.t0 + 30_000 > now)) back += `<g${dim}>${wetPic(wetX, invW.wet.cover)}</g>`
    if (floorG && !drop.has('floor')) back += floorPic(win.pond, floorG, invW ? Number(invW.floor) || 0 : 0, digging.reduce((a, i) => a | (1 << i), 0))
    // ---------- what his building and night cards left in his world (a visit there draws its own) ----------
    // (the window's places: his path's blocks from his corner toward his farm, his jack o'lantern's block by his house's
    // corner, his signal fire's by his sign (the creeper's spot: a creeper stands in front of it), his lantern post's right
    // of his mine (the first block of his animals' ground), his fence's blocks along its back, his torches' by his farm
    // (right of its water) and by his trench (left of his dig zone), his house's built wall)
    six6 = win && home ? { path: [0, 1, 2].map((i) => home.house[1] + i * B), jack: home.house[1], signal: home.creeper[0], lamp: win.pen[0], fence: Array.from({ length: 11 }, (_, i) => win.pen[0] + i * B),
      torch: { farm: home.compost[1] + B, trench: win.rightX - B }, wall: { x: hx, cells: houseWall }, web: hasHouse ? IDLE.webSpot(vw.house.rows, houseWall) : null } : null
    const v6 = (stop, re) => (visitsW || []).some((v) => v && v.stop === stop && re.test(v.act) && v.t0 + 30_000 > now)
    // his dirt path: its side, 15/16 of a block (the dirt_path model's side faces, uv rows 1 to 16); the grass of the row
    // behind it shows over it
    const pathPic = (x) => { const sp = sprite(d, 'tile.dirtPath', false); return sp ? `<svg x="${x}" y="${gy + 0.5}" width="${B}" height="${B - 0.5}" viewBox="0 1 16 15" preserveAspectRatio="none">${K.use(sp.href)}</svg>` : `<rect x="${x}" y="${gy + 0.5}" width="${B}" height="${B - 0.5}" fill="#94703F"/>` }
    // a fence post on block x (the game's fence model: a post 4 texels wide the block's full height, rails 3 texels tall at 6
    // and 12 over its foot, joining a post beside it), cut from his planks as the model's faces are
    const postPic = (x, railR, railL) => blk(x + 3, gy - B, plankName, 2, B) + (railR ? blk(x + 5, gy - 7.5, plankName, 6, 1.5) + blk(x + 5, gy - 4.5, plankName, 6, 1.5) : '') + (railL ? blk(x - 3, gy - 7.5, plankName, 6, 1.5) + blk(x - 3, gy - 4.5, plankName, 6, 1.5) : '')
    const tilePic = (n, x, y, own) => { const sp = sprite(d, 'tile.' + n, false); return sp ? `<g transform="translate(${x} ${y}) scale(.5)">${K.use(sp.href)}</g>` : `<rect x="${x}" y="${y}" width="${B}" height="${B}" fill="${own}"/>` }
    // a torch, standing on a block's top (y: its block's top-left), or on a wall's front (the wall torch's foot 3.5 texels up)
    const torchPic = (x, y, wall) => { const sp = sprite(d, 'item.torch', false); return sp ? `<g transform="translate(${x} ${y - (wall ? 1.75 : 0)}) scale(.5)">${K.use(sp.href)}</g>` : `<rect x="${x + 3.5}" y="${y + 3 - (wall ? 1.75 : 0)}" width="1" height="5" fill="#FFC94A"/>` }
    // the lantern on its post's top (its item picture standing, as the page draws it)
    const lanternPic = (x) => { const sp = sprite(d, 'item.lantern', false); return sp ? `<g transform="translate(${x + 1} ${gy - B - 6}) scale(.375)">${K.use(sp.href)}</g>` : `<rect x="${x + 2.5}" y="${gy - B - 4}" width="3" height="4" fill="#4A4A55"/>` }
    // his painting (its picture, 16 px a block), or our own frame without a pack
    const paintPic = (x, y, v) => { const sp = sprite(d, 'paint.' + v, false); return sp ? `<g transform="translate(${x} ${y}) scale(.5)">${K.use(sp.href)}</g>` : `<rect x="${x + 0.5}" y="${y + 0.5}" width="${B - 1}" height="${B - 1}" fill="#C9A86A" stroke="#6B4A2B" stroke-width=".5"/>` }
    // the light round a torch (14), a jack o'lantern and a lantern (15) at night: a warm glow over the night's veil, as the
    // page draws it (the game lights the blocks round it, a level less a block)
    const glowPic = (x, y, rad) => `<circle cx="${x}" cy="${y}" r="${rad}" fill="url(${d.add('glow6', (id) => `<radialGradient id="${id}"><stop offset="0" stop-color="#FFD27A" stop-opacity=".55"/><stop offset=".45" stop-color="#FFB347" stop-opacity=".22"/><stop offset="1" stop-color="#FFB347" stop-opacity="0"/></radialGradient>`)})" style="mix-blend-mode:screen"/>`
    six6Pics = { pathPic, postPic, tilePic, torchPic, lanternPic, paintPic, glowPic }
    // (only where the night's veil is drawn: in the day a light shows nothing, and its gradient would cost the picture)
    const lit6 = !!sky && !!sky.S && (1 - sky.S.b) * 0.6 > 0.02, light = (x, y, rad) => { if (lit6) lights6 += glowPic(x, y, rad) }
    if (six6 && invW) {
      if ((Number(invW.path) || 0) > 0 && !v6('craft', /^path$/)) for (const x of six6.path.slice(0, invW.path)) back += pathPic(x)
      const posts = IDLE.postsOf ? IDLE.postsOf(invW, six6.fence) : []
      if (posts.length) { const ps = new Set(posts); for (const x of posts) back += `<g${dim}>${postPic(x, ps.has(x + B), false)}</g>` }
      if (Number.isFinite(invW.signal) && !v6('compost', /^signal$/)) back += `<g${dim}>${tilePic('hayBaleSide', six6.signal, gy - B, '#C9A33B')}${campfirePic(six6.signal, gy - B, true)}</g>`
      if (Array.isArray(invW.painting) && !v6('craft', /^painting$/)) back += `<g${dim}>${paintPic(hx + invW.painting[1] * B, gy - invW.painting[2] * B, invW.painting[0])}</g>`
      const tb = Number(invW.torches) || 0, wt = IDLE.wallTorchSpot(houseWall)
      if (tb & 1 && wt) { back += `<g${dim}>${torchPic(hx + wt[0] * B, gy - wt[1] * B, true)}</g>`; light(hx + wt[0] * B + 4, gy - wt[1] * B + 2, 16) }
      if (tb & 2) { back += `<g${dim}>${torchPic(six6.torch.farm, gy - B, false)}</g>`; light(six6.torch.farm + 4, gy - 4, 16) }
      if (tb & 4) { back += `<g${dim}>${torchPic(six6.torch.trench, gy - B, false)}</g>`; light(six6.torch.trench + 4, gy - 4, 16) }
      if (Number.isFinite(invW.jack)) { back += `<g${dim}>${tilePic('jackOLantern', six6.jack, gy - B, '#E08A1E')}</g>`; light(six6.jack + 4, gy - 4, 18) }
      if (invW.post && !posts.includes(six6.lamp)) back += `<g${dim}>${postPic(six6.lamp, false, false)}</g>`
      if (Number.isFinite(invW.lamp)) { back += `<g${dim}>${lanternPic(six6.lamp)}</g>`; light(six6.lamp + 4, gy - B - 3, 18) }
      // (the dragon egg he placed by his house: on the block right of its corner, or on his jack o'lantern there)
      if (invW.dragon && invW.dragon.at && !v6('craft', /^dragon$/)) back += `<g${dim}>${eggPic(six6.jack, gy - (invW.dragon.at === 'jack' ? 2 : 1) * B)}</g>`
    }
    // (the band: the egg he placed by his house, on the first free block right of it, as in the window)
    if (!win && hasHouse && invW && invW.dragon && invW.dragon.at) { let ex = hx + 7 * B; while (ex < W - B && used.some(([a, b]) => ex + B > a && ex < b)) ex += B; if (ex < W - B) back += `<g${dim}>${eggPic(ex, gy - B)}</g>` }
    // his inventory (absent: not known, so he holds what the job needs, as before); the item ids of what he holds
    const inv = invW, has = (id) => !inv || (Number(inv.items[id]) || 0) > 0
    // (where he stands to look at his cobweb through his spyglass during a web search: 4.5 blocks right of it, on his
    // near ground; his head's pitch up to it from there (degrees, - up) and the way he faces; with no web or no spyglass,
    // his lookout as before. The window's: in the band that spot is under the HUD, so its lookout stays past the hotbar)
    const webLook = win && webAt && has('spyglass') ? Math.round(Math.max(win.near[0] + 6, Math.min(win.near[1] - 10, webAt.x + B / 2 + 4.5 * B))) : null
    const webAim = webLook !== null ? { x: webLook, f: webLook < webAt.x + B / 2 ? 1 : -1, hp: -Math.round(Math.max(0, Math.min(80, (Math.atan2(gy - 13 - (webAt.y + B / 2), Math.max(4, Math.abs(webLook - webAt.x - B / 2))) * 180) / Math.PI))) } : null
    let webScope = ''
    const pickId = 'pickaxe-' + tier, toolIdFor = (cell) => GR.toolFor(cell) + '-' + tier
    const gathering = act === 'build' && st.did === 'gather'
    let pose = { nearArm: sway.near, farArm: sway.far, held: pick }, turn = false, handId = pickId
    if (act === 'mine' && st.did === 'refill') { pose = { ...pose, held: dirtOf() ? { kind: 'block', href: dirtOf().href } : pick, nearArm: { rest: -18, cls: 's', style: live ? swingOnce() : '' } }; handId = 'dirt' }
    else if (mining) {
      // he digs until the block breaks (the cracks in the game's stages over its break time), then stands: at most one
      // block a command. Under it, what is there once it is gone, so the break shows by itself. Column 0's stone is under
      // his own feet: he drops into its place as it breaks, as in the game when you dig straight down. After the fill the
      // cell he digs is the one he has just put back: it shows once he is there.
      const [tc, tr] = target, T = GR.breakMs(tCell, tier) / 1000, chops = (T / MOVES.chop.period).toFixed(2)
      d.style(`@keyframes ${P}-kb{0%,99.9%{opacity:1}100%{opacity:0}}`)
      crackKeys()
      const later = st.did === 'fill' && arrive > now
      if (later) d.style(`@keyframes ${P}-ap{to{opacity:1}}`)
      digFx = holePic(tc, tr) + (later ? `<g class="${P}-m" opacity="0" style="animation:${P}-ap .01s linear 1 both;animation-delay:${((arrive - now) / 1000).toFixed(3)}s">` : '<g>') +
        `<g class="${P}-m" style="${oneShot(`${P}-kb`, T * slow, ago)}">${blockPic(tCell, tc, tr)}${cracksAt(tc, tr, T * slow, ago)}</g></g>`
      if (GR.standFor(target, PX, zWalk).c === tc) dropS = T * slow
      key('in'); key('ch'); handId = toolIdFor(tCell)
      pose = { ...pose, held: toolFor(tCell), nearArm: { rest: -18, cls: 's', style: `animation:${P}-in ${(MOVES.idle.period * slow).toFixed(3)}s ${SINE} infinite,${P}-ch ${(MOVES.chop.period * slow).toFixed(3)}s linear ${chops};animation-delay:-${((now / 1000) % (MOVES.idle.period * slow)).toFixed(3)}s,-${(ago / 1000).toFixed(3)}s` } }
    }
    else if (gathering) {
      // an edit whose block he did not have: he chops his tree for the wood instead (the axe, a chop every 0.2 s, facing
      // the trunk on his left)
      if (live) key('ch')
      pose = { ...pose, held: toolOf('axe'), nearArm: { rest: -18, cls: 's', style: live ? phased(`${P}-ch`, MOVES.chop.period, now, 0, 'linear') : '' } }
      handId = 'axe-' + tier
    }
    else if (act === 'build' && st.did === 'none') { /* nothing he can place: he stands, his pickaxe in hand */ }
    else if (act === 'build') {
      // one swing placing the block: the house's (its kind) or the planks he took for his plot (st.block: their item id;
      // an older act without it: his tree's wood)
      const dm = st.block ? /^(door[A-Za-z]*?)(Top|Bottom)$/.exec(st.block) : null
      const blk = st.block ? (/^planks/.test(st.block) ? planksOf(st.block) : sprite(d, 'tile.' + st.block, false) || (dm ? sprite(d, 'tile.door' + dm[2], false) : null)) : null
      const held = blk || planksOf()
      pose = { ...pose, held: held ? { kind: 'block', href: held.href } : pick, nearArm: { rest: -18, cls: 's', style: live ? swingOnce() : '' } }
      handId = st.block ? (dm ? dm[1] : st.block) : plankName
    }
    else if (act === 'swing') pose = { ...pose, nearArm: { rest: -18, cls: 's', style: live ? swingOnce() : '' } }
    else if (act === 'idle' && view.working && live) {
      // Claude is thinking or writing (no tool running): he swings his pickaxe at the air in front of him, a swing
      // every 0.6 s, as a player clicking while he waits (his pickaxe moves, not the hotbar's)
      key('tk')
      pose = { ...pose, nearArm: { rest: -18, cls: 's', style: loopS('tk', MOVES.think.period, 0, 'linear') } }
    }
    else if (act === 'web' && has('spyglass')) {
      // the spyglass at his eye, only once he made one (from mined copper and an amethyst shard); without it he looks out
      handId = 'spyglass'
      const tube = sprite(d, 'ent.spyglassTube', false)
      pose = { nearArm: { rest: MOVES.glass }, farArm: sway.far, held: null, atEye: tube ? `<g transform="translate(4 3.85) scale(.625)">${K.use(tube.href)}</g>` : '' }
      // With his cobweb in his house's corner he looks at it, from his lookout beside
      // the house (webLook), facing it, his head pitched up to it and the spyglass arm 110 degrees over his head's pitch (the
      // game's spyglass pose, as at the moon: card 41); the scope's round view beside him, the moon card's frame (the window's)
      if (webAim) {
        pose = { ...pose, nearArm: { rest: MOVES.glass + webAim.hp }, head: { style: `transform:rotate(${webAim.hp}deg)` } }
        const wsp = sprite(d, 'tile.cobweb', false)
        if (win) webScope = `<g transform="translate(${-14 * webAim.f} ${gy - 36})"><circle r="9" fill="${nightNow ? '#05081A' : '#78A7FF'}" stroke="#C6C6C6" stroke-width=".8"/><g transform="translate(-6 -6) scale(.75)">${K.use(wsp ? wsp.href : K.item(d, 'cobweb'))}</g></g>`
      }
      // (the spyglass's use ends after 1,200 ticks, 60 s (minecraft.wiki Spyglass: "can be used for up to
      // 1 minute"); with the use key still held the game starts it again at once (Minecraft.handleKeybinds: no use in
      // progress, the key down, the right-click delay at 0), so on a long web search he lowers it for a tick [likely: the
      // server's next tick] and raises it again, every 1,201 ticks from when he raised it (Gentle: twice as long, as his
      // break times). In that tick the spyglass is in his hand as any item, his arm at its rest, the scope's view gone; the
      // pose switches at once, as HumanoidModel's spyglass pose does. Still: up all along)
      if (live) {
        const per = (SPYGLASS_TICKS + 1) * 0.05 * slow, pc = +((SPYGLASS_TICKS / (SPYGLASS_TICKS + 1)) * 100).toFixed(3)
        const run = (n) => `animation:${P}-${n} ${per.toFixed(2)}s step-end infinite;animation-delay:${(-ago / 1000).toFixed(3)}s`
        d.style(`@keyframes ${P}-gd{0%{transform:rotate(0)}${pc}%,100%{transform:rotate(${-18 - pose.nearArm.rest}deg)}}@keyframes ${P}-gh{0%{opacity:0}${pc}%,100%{opacity:1}}@keyframes ${P}-ge{0%{opacity:1}${pc}%,100%{opacity:0}}`)
        pose = { ...pose, nearArmExtra: run('gd'), held: [{ kind: 'tool', href: K.item(d, 'spyglass'), style: run('gh') }], atEye: pose.atEye ? `<g class="${P}-s" style="${run('ge')}">${pose.atEye}</g>` : '' }
        if (webScope) webScope = `<g class="${P}-s" style="${run('ge')}">${webScope}</g>`
      }
    }

    // ---------- where he goes: each job has its place, across the whole band
    // (the HUD may hide him in part as he passes behind it). The plot is his column; the sign's place is just
    // right of the sign; home is beside the bed; the lookout is past the hotbar, under open sky. He walks there at the
    // game's walking speed, legs and arms swinging; once Claude's turn has ended he walks home, rests, then strolls the
    // band, pausing at each spot. The places go back to the hooks (places.ts) for his next walk. ----------
    // (in the window his lookout is past his dig zone, under the right side's open sky; the chat column and the panel
    // margin beside it are a span his stroll's looking spots keep out of: he walks across behind the chat, under the
    // app's scrim, but never stops there; his stroll keeps to the near ground, xMin..xMax, never the far ground a
    // narrow window does not show)
    places = { W, plot: sx + 2, sign: signX !== null ? signX + signW + 3 : null, home: bedX !== null ? bedX + 19 : sx + 2, lookout: Math.round(win ? Math.min(W - 14, win.rightX + 10 * B + 6) : Math.max(sx + 2, Math.min(W - 14, lanes.rightX + 30))), xMin: win ? win.near[0] + 6 : 6, xMax: win ? win.near[1] - 10 : W - 10, ...(win ? { hide: win.hide } : {}) }
    // (with his cobweb in his house's corner and a spyglass, a web search's lookout is beside his house, looking at it)
    if (webLook !== null) places.lookout = webLook
    // (this drawing reads Fable's week at 0: the dragon is dead, its egg appears; inventory.ts settle keeps it)
    if (fable0) places.fable0 = true
    // the quiet-time props, where the band has ground: a target at the right end and a pond beside it, a wheat farm left of
    // his plot (in the window, at home), the tree's trunk (he stands right of it); he shoots from about 12 blocks off,
    // behind the HUD if it must be
    const tgtX = win ? win.target : W - 12, pondX = win ? win.pond : W - 44
    places.range = Math.max(8, tgtX - 12 * B); places.pond = pondX - 4
    if (farmX !== null) places.farm = farmX + 2 * B + 3
    if (treeX !== null) places.tree = trunkX + B + 2
    if (houseAt !== null) places.house = houseAt
    // the craft corner (he stands in the house's last block, the table and the chest left of him) and the
    // composter's block (he stands right of it); where each visit's things stand (look/idle.js placeOf)
    if (craftSpot) places.craft = craftSpot.table + B + 4
    if (boxX !== null) places.compost = boxX + B + 4
    places.spots = { ...(trunkX !== null ? { trunk: trunkX } : {}), ...(craftSpot || {}), ...(boxX !== null ? { box: boxX } : {}), water: [pondX, pondX + (win ? POND_W : 2) * B] }
    // the farm's two crops; the garden by the house (he stands in G1, by the house's wall: look/idle.js);
    // his sugar cane on the pond's far bank
    if (farmX !== null) places.spots.farm = [farmX, farmX + B]
    if (gardenG) { places.garden = gardenG.g1 + 6; places.spots.garden = gardenG }
    if (caneG) places.spots.cane = caneG
    // the campfire's and the cake's cells by his house; his pumpkin patch left of his tree
    if (fireX !== null) { places.spots.fire = fireX; places.spots.cake = cakeX }
    if (patchG) places.spots.patch = patchG
    // his mine right of the dig zone (he stands on its first block), his furnace at the house's left, what
    // the pond's floor is, the glass his house still needs
    if (win) { places.mine = win.mine + B / 2; places.spots.mine = win.mine }
    if (furnaceX !== null) places.spots.furnace = furnaceX
    if (wetX !== null) places.spots.wet = wetX
    // (card 32: his bee nest's cell)
    if (nestW) places.spots.nest = { x: trunkX - B, r: nestW.r }
    // (the far trees on his home side, nearest first, whether a narrow window or the budget shows them or
    // not: where he goes for a sapling when his tree spot is bare)
    if (win && trunkX !== null && kind && kind !== 'cactus') places.spots.far = farTrees(vw.seed, win.near, W).home.slice(0, 8)
    if (floorG) places.spots.floor = floorG
    // (the building and night cards' places)
    if (six6) places.spots.six = six6
    if (hasHouse) places.glass = houseGlass
    // his animals on their ground (the window's; look/idle.js herdOf: his world's spawn), where he stands
    // among them, the lamb's spot
    if (win && win.pen && !drop.has('herd')) {
      const hd = IDLE.herdOf(bioName)
      if (hd.length) {
        places.spots.herd = hd.map(([k, at, f]) => [k, win.pen[0] + at * B, f])
        places.pen = win.pen[0] + IDLE.PEN_STAND * B
        places.spots.lamb = win.pen[0] + IDLE.LAMB_SPOT * B
        // (card 31: where the chicks from his eggs stand, where his chickens are)
        if (hd.some(([k]) => k === 'chicken')) places.spots.chicks = IDLE.CHICK_SPOTS.map((b) => win.pen[0] + b * B)
      }
    }
    props = { target: tgtX, pondX, farmX }
    // what his gathering gives (hooks/inventory.ts): the wood of his tree, the ground's top block, the biome
    places.wood = kind || null; places.top = topT; places.biome = biomeOf(vw.seed)
    // (the holidays' snow on his grass, where a snow golem lives: it melts in the hot biomes, minecraft.wiki Snow Golem)
    if (winter && topT === 'grassSide' && !/^(savanna|desert|badlands)$/.test(places.biome)) places.snow = true
    // the dig zone, and what no staircase out of it may dig into: the farm, the pond, the target, the tree, the sign's
    // spot (its post: the board hangs over the ground and needs no block under its ends), the bed and the house
    // (look/ground.js). The farm sits on the zone's grid, two blocks left of the plot place's column (it was
    // half a block off it, so column -1 counted as the farm's and no staircase ever went out on the left)
    places.zone = PX
    const postX = signX !== null ? signX + Math.floor(signW / 2) - 0.5 : null
    places.keep = [...(farmX !== null ? [[farmX, farmX + 2 * B]] : []), [pondX, pondX + (win ? POND_W : 2) * B], [tgtX, tgtX + B], ...(treeX !== null ? [[treeX, treeX + (win ? 5 : 3) * B]] : []), ...(postX !== null ? [[postX, postX + 1]] : []), ...(boxX !== null ? [[boxX, boxX + B]] : []),
      ...(bedX !== null ? [[bedX, bedX + 16]] : []), ...(hasHouse ? [[hx, hx + 7 * B]] : [])]
    const idleNow = act === 'idle' && !view.working
    const strolling = live && idleNow && (strollFrom !== null ? now >= strollFrom : !walk)
    const strollT0 = strollFrom !== null ? strollFrom : 0
    // the ground for his routes (look/walk.js steveAt): his zone, the blocks he can place (a demo, with no inventory:
    // enough dirt), the model's tier
    const gf = { z: zone, blocks: invW ? (invW.loading ? {} : invW.items) : { dirt: 64, cobble: 64 }, tier }
    const atNow = steveAt(walk, strolling ? strollFrom : null, places, now, gf)
    const xNow = atNow.x, yNow = atNow.y
    // card 17: what lies on his campfire and beside it (his inventory's record, and the puts of a cooking
    // visit this picture draws): each raw fish cooks 30 s on the fire, then pops off cooked and lies beside it (bobbing
    // 3.14 s and turning 6.28 s, as any dropped item) until his stroll next brings him within a block of it (look/walk.js
    // passBy: inventory.ts makes it his then, and it flies to him) or 5 minutes have passed (the game's despawn)
    if (fireX !== null && invW && (invW.fire || craftAt(/^cook$/))) {
      const puts = new Map()
      for (const [t, id] of (invW.fire && Array.isArray(invW.fire.at) ? invW.fire.at : [])) if (Number.isFinite(t)) puts.set(Math.round(t), id)
      for (const v of visitsW || []) if (v && v.stop === 'craft' && v.act === 'cook') for (const [at, op] of IDLE.visitPlan(v, IDLE.placeOf(places, 'craft', { gy })).ops) if (op.cook && !puts.has(Math.round(v.t0 + at))) puts.set(Math.round(v.t0 + at), op.cook)
      const sec = (ms) => (ms / 1000).toFixed(3)
      if (puts.size && !d.has('fkf')) {
        d.add('fkf', () => '')
        d.style(`@keyframes ${P}-fa{to{opacity:1}}@keyframes ${P}-fd{to{opacity:0}}@keyframes ${P}-fb{0%,100%{transform:translate(0,-.8px)}25%{transform:translate(0,-1.6px)}75%{transform:translate(0,0)}}@keyframes ${P}-ft{0%,100%{transform:scale(1,1)}50%{transform:scale(.15,1)}}`)
      }
      const one = (name, at) => `animation:${P}-${name} .01s linear 1 both;animation-delay:${sec(at - now)}s`
      ;[...puts.entries()].sort((a, b) => a[0] - b[0]).slice(-4).forEach(([t, id], i) => {
        const pop = t + IDLE.COOK_MS, cooked = IDLE.COOKED[id] || id, gone = pop + IDLE.DESPAWN_MS
        const tp = I.isItem(cooked) ? passBy(walk, strollFrom, places, gf, fireX + 4, pop + 500, gone) : null
        const end = tp ?? gone
        if (end <= now) return
        const raw = I.drawName(id), ck = I.drawName(cooked)
        // the raw fish on the fire's top (its four places: two drawn side on), from its put until it is done
        if (raw && now < pop) { let g2 = `<g class="${P}-m" style="${one('fd', pop)}"><g transform="translate(${fireX + [2.5, 5.5][i % 2]} ${gy - 4.2}) scale(${3 / 16})">${K.use(K.item(d, raw))}</g></g>`; if (t > now) g2 = `<g class="${P}-m" opacity="0" style="${one('fa', t)}">${g2}</g>`; back += g2 }
        // (what comes after the next drawing is that drawing's: his stroll's next visit is always less than 90 s away)
        if (!ck || pop > now + 90_000) return
        // the cooked one pops off (the shared arc: from the fire's top, by its own offsets) and lies beside the fire; at tp
        // it flies into him
        const rx = fireX + [1, 7, 2.5, 5.5][i], rest = gy - 2 - 1.2, fx = fireX + 4, fy = gy - 5
        const me = tp != null && tp < now + 90_000 ? steveAt(walk, strollFrom, places, tp, gf) : null
        if (!d.has('fpk')) { d.add('fpk', () => ''); d.style(`@keyframes ${P}-fp{0%{transform:translate(var(--fx),var(--fy))}50%{transform:translate(calc(var(--fx) * .5),calc(var(--fy) * .5 - 2.5px))}100%{transform:translate(0px,0px)}}@keyframes ${P}-fy{to{transform:translate(var(--tx),var(--ty))}}`) }
        let el = `<g class="${P}-w" style="--fx:${f2(fx - rx)}px;--fy:${f2(fy - rest)}px;animation:${P}-fp .45s linear 1 both;animation-delay:${sec(pop - now)}s"><g transform="translate(${f2(rx)} ${f2(rest)})"><g class="${P}-w" style="${phased(`${P}-fb`, 3.14 * slow, now, 0, SINE)}"><g class="${P}-w" style="${phased(`${P}-ft`, 6.28 * slow, now)}"><g transform="translate(-2 -2) scale(.25)">${K.use(K.item(d, ck))}</g></g></g></g></g>`
        if (me) el = `<g class="${P}-w" style="--tx:${f2(me.x - rx)}px;--ty:${f2(me.y - 8 - rest)}px;animation:${P}-fy .15s ease-in 1 both;animation-delay:${sec(tp - now)}s">${el}</g>`
        const off = me ? tp + 150 : tp == null && gone < now + 90_000 ? gone : null
        front += `<g class="${P}-m" opacity="0" style="${one('fa', pop)}">${off !== null ? `<g class="${P}-m" style="${one('fd', off)}">${el}</g>` : el}</g>`
      })
    }
    const dir = walk && walk.x1 < walk.x0 - 0.5 ? -1 : 1
    // which way he faces at his job: the plot and the lookout are on his right; at the sign he faces it (it is on his left)
    const face = act === 'read' || gathering ? -1 : act === 'web' && webAim ? webAim.f : act === 'mine' || act === 'build' || act === 'web' || act === 'swing' ? 1 : dir
    // the helpers' creatures (look/crew-look.js), now that he stands where he is: the parrot of a watcher sits on
    // his shoulder in every figure of him drawn below (not asleep: it is set aside for his bed)
    crewOut = runCrew({ x: xNow, y: yNow, f: face })
    SHOULDER = crewOut.shoulder
    // the parrot leaves his shoulder when he is hurt (the game's Player.removeEntitiesOnShoulder) and may ride it again
    // only 100 ticks later (ShoulderRidingEntity's cooldown, PERCH_MS): it flies beside him meanwhile, then lands back
    const perch = crewOut.shoulder && act === 'hurt' && actAgo < PERCH_MS ? PERCH_MS - actAgo : 0
    if (perch > 0) {
      if (live) d.style(`@keyframes ${P}-pa{0%,99.9%{opacity:0}100%{opacity:1}}@keyframes ${P}-pb{0%,99.9%{opacity:1}100%{opacity:0}}`)
      SHOULDER = live ? `<g class="${P}-m" opacity="0" style="animation:${P}-pa .01s linear 1 both;animation-delay:${(perch / 1000).toFixed(3)}s">${crewOut.shoulder}</g>` : ''
      parrotBy = `<g${live ? ` class="${P}-m" style="animation:${P}-pb .01s linear 1 both;animation-delay:${(perch / 1000).toFixed(3)}s"` : ''}><g transform="translate(${(xNow + 7 * face).toFixed(1)} ${(gy - 21 + yNow).toFixed(1)}) scale(${face < 0 ? -1 : 1} 1)">${crewOut.flyer}</g></g>`
    }
    const rigAt = (inner, f) => `<g transform="translate(0 ${feet - 16}) scale(${f < 0 ? -0.5 : 0.5} .5)">${inner}</g>`
    // ---------- the zone's cells as they stand now, then each change his walk or his stroll makes while this picture
    // lasts (look/ground.js edits), at its moment: a cell he breaks opens, a block he places goes in ----------
    {
      let E = [], base = zone, until = now
      if (strolling && zone && GR.touched(zone)) {
        const s0 = strollFor(walk, places, gf, strollT0)
        if (s0.plan) {
          const li = GR.lapAt(s0.plan, now - strollT0)
          until = strollT0 + li.t0 + li.lap.D
          E = GR.strollEdits(s0.plan, Infinity).map((e) => ({ ...e, t: strollT0 + e.t, ...(e.grass ? { grass: strollT0 + e.grass } : {}) }))
        }
      } else if (!strolling && wFut.length) { E = wFut; base = zWalk; until = arrive + 1000 }
      const zNow = GR.upTo(base, E, now)
      const fut = live ? E.filter((e) => e.t > now && e.t <= until) : []
      const zEnd = fut.length ? GR.upTo(base, E, until) : zNow
      // the stone shows as the floor of a column dug down to it; beside a hole the band's own bottom edge goes on
      // (no stone lip sticking out past the hole)
      const exposed = (z, c) => !GR.solid(GR.cellOf(z, c, 2))
      const ladP = GR.touched(zone) || (zone && zone.lad) ? sprite(d, 'tile.ladder', false) : null
      const ladder = (c, r) => (ladP ? `<g transform="translate(${cX(c)} ${cY(r)}) scale(.5)">${K.use(ladP.href)}</g>` : `<path d="M${cX(c) + 1.5} ${cY(r)}v${B}M${cX(c) + 6.5} ${cY(r)}v${B}M${cX(c) + 1.5} ${cY(r) + 2}h5M${cX(c) + 1.5} ${cY(r) + 6}h5" stroke="#8F6B3A" stroke-width="1"/>`)
      const pic = (z, c, r, t) => {
        const v = GR.cellAt(z, c, r, t, grassy)
        if (v === 'air') return holePic(c, r) + (GR.ladderAt(z, c, r) ? ladder(c, r) : '')
        if ((r === 1 && v === 'grass') || (r === 2 && v === GR.naturalIn(z, 2))) return '' // the ground as it is: the backdrop shows it
        if (r === 3 && v === 'stone') return exposed(z, c) || exposed(zEnd, c) ? blk(cX(c), cY(3), 'stone') + shade(c, 3, 0.3) : ''
        return blockPic(v, c, r)
      }
      const fades = new Set()
      const at = (n, t, inner, hidden) => { if (!fades.has(n)) { fades.add(n); d.style(`@keyframes ${P}-${n}{to{opacity:${n === 'ap' ? 1 : 0}}}`) } return `<g class="${P}-m"${hidden ? ' opacity="0"' : ''} style="animation:${P}-${n} .01s linear 1 both;animation-delay:${((t - now) / 1000).toFixed(3)}s">${inner}</g>` }
      let cells = ''
      for (let c = GR.COL0; c < GR.COL0 + GR.NCOL; c++) for (let r = 0; r < GR.NROW; r++) {
        if (mining && target[0] === c && target[1] === r) continue
        const ev = fut.filter((e) => e.c === c && e.r === r)
        if (!ev.length) {
          const s0 = pic(zNow, c, r, now)
          // a bare dirt top he put back: the grass grows back onto it at its moment
          const gt = zNow && zNow.grass ? zNow.grass[c] : undefined
          cells += live && grassy && r === 1 && s0 && GR.cellOf(zNow, c, 1) === 'dirt' && Number.isFinite(gt) && gt > now && gt - now < 60_000 ? at('dp', gt, s0) : s0
          continue
        }
        // each state of the cell while it lasts: the one now, then each change's at its moment
        const states = [[now, pic(zNow, c, r, now)], ...ev.map((e) => [e.t, pic(GR.upTo(base, E, e.t), c, r, e.t)])]
        states.forEach(([t0, s0], i) => {
          if (!s0) return
          let g2 = s0
          if (i + 1 < states.length) g2 = at('dp', states[i + 1][0], g2)
          if (i > 0) g2 = at('ap', t0, g2, true)
          cells += g2
        })
      }
      // the ground's cells are ground: drawn with it, under the night's veil (Steve and the wolf stay in front)
      back += cells + digFx
    }
    // column 0's stone breaking under his feet: he drops into its place (a fall of one block, 0.23 s)
    const dropWrap = (inner) => (dropS !== null && live ? (d.style(`@keyframes ${P}-dr{0%,${((dropS / (dropS + 0.23)) * 100).toFixed(2)}%{transform:translate(0,0)}100%{transform:translate(0,${B}px)}}`), `<g class="${P}-m" style="${oneShot(`${P}-dr`, (dropS + 0.23).toFixed(3), ago)}">${inner}</g>`) : inner)
    /** Figures at work on a route (look/ground.js acts: digging a staircase's cell, a pillar jump, a block put back), one
     *  for each kind and tool or block, each shown while it works. anim(name): its timeline's animation. */
    const workFigs = (acts, Dm, anim, pre) => {
      const groups = new Map()
      for (const a of acts) { const k2 = a.kind === 'climb' ? 'climb' : a.kind === 'dig' ? 'dig:' + (a.tool || 'pickaxe') : 'put:' + (a.item || 'dirt'); if (!groups.has(k2)) groups.set(k2, []); groups.get(k2).push(a) }
      let out = '', i = 0
      for (const [k2, list] of groups) {
        const n = `${pre}${i++}`
        d.style(stepKeys(n, showIn(list.map((a) => [a.t0, a.t1])), Dm, (v) => `opacity:${v}`, true))
        let held = pick
        if (k2.startsWith('dig:')) { const t2 = k2.slice(4); held = t2 === 'pickaxe' ? pick : toolOf(t2) }
        else if (k2 === 'put:ladder') { const nm = I.drawName('ladder'); held = nm ? { kind: 'tool', href: K.item(d, nm) } : pick }
        else if (k2 !== 'climb') { const id = k2.slice(4), sp = /^planks/.test(id) ? planksOf(plankId(id)) : sprite(d, 'tile.' + id, false) || dirtOf(); held = sp ? { kind: 'block', href: sp.href } : pick }
        // (up a ladder his limbs are still: the game swings them only as he moves sideways)
        if (k2 === 'climb') { out += `<g class="${P}-w" opacity="0" style="${anim(n)}">${rigAt(steveRig(d, P, { nearArm: { rest: -18 }, farArm: { rest: 0 }, held }), 1)}</g>`; continue }
        const arm = live ? (k2.startsWith('dig:') ? loopS('ch', MOVES.chop.period, 0, 'linear') : loopS('tk', k2 === 'put:' ? 0.45 : 0.45, 0, 'linear')) : ''
        out += `<g class="${P}-w" opacity="0" style="${anim(n)}">${rigAt(steveRig(d, P, { nearArm: { rest: -18, cls: 's', style: arm }, farArm: sway.far, held }), 1)}</g>`
      }
      return out
    }
    let jobFig = act === 'look'
      ? (st.greet && live
        ? (d.style(`@keyframes ${P}-cr2{0%,100%{transform:translate(0,0)}25%,75%{transform:translate(0,1.4px)}50%{transform:translate(0,0)}}`), `<g class="${P}-m" style="animation:${P}-cr2 .66s linear 3 both;animation-delay:-${(actAgo / 1000).toFixed(3)}s"><g transform="translate(0 ${feet - 16}) scale(.5)">${K.use(sprite(d, 'ent.steveFront').href, -8, 0)}</g></g>`)
        : `<g transform="translate(0 ${feet - 16}) scale(.5)">${K.use(sprite(d, 'ent.steveFront').href, -8, 0)}</g>`) // he faces you: the inventory doll's pose
      : rigAt(steveRig(d, P, pose), face)
    // walking: legs 69 degrees and arms 50, opposite, the arm with the pickaxe half that, one stride 0.55 s for 2.36
    // blocks, so his feet never slide (no Gentle here: the walk's length is the game's speed)
    const walkFig = (held = pick) => {
      key('wl'); key('wa'); key('wh')
      const per = MOVES.walk.period, half = per / 2, w = (n, seed) => phased(`${P}-${n}`, per, now, seed, SINE)
      return rigAt(steveRig(d, P, { nearLeg: { rest: 0, cls: 's', style: w('wl', 0) }, farLeg: { rest: 0, cls: 's', style: w('wl', half) }, nearArm: { rest: -18, cls: 's', style: w('wh', 0) }, farArm: { rest: 0, cls: 's', style: w('wa', half) }, held }), 1)
    }
    // whether a route jumps or falls anywhere (its feet leave the ground's line), and the parrot flying over his head
    const airborne = (path) => Array.isArray(path) && path.some((p) => Math.abs(p[2] || 0) > 0.01)
    const flyAbove = () => `<g transform="translate(-3 ${gy - 22})">${crewOut.flyer}</g>`
    // his name tag goes with him, over his head, never mirrored
    const tag = name ? (() => {
      const x = -tw / 2, y = tagY - 6
      const t = (str, dx, c) => `<g transform="translate(${x + dx} ${y}) scale(.5)">${K.text(str, 0, 0, { defs: d, color: c, shadow: false })}</g>`
      return `<rect x="${x - 0.5}" y="${y - 0.5}" width="${tw + 1}" height="5" fill="#000" fill-opacity=".25"/>` + (op && wo.op === 'tag' ? t('[OP] ', 0, K.C.red) + t(name, K.textWidth('[OP] ') / 2, K.C.white) : t(name, 0, op ? K.C.gold : K.C.white))
    })() : ''
    const red3 = act === 'hurt' && !live ? ` filter="url(${red})"` : ''
    const hurtFlash = act === 'hurt' && live && actAgo < MOVES.hurtS * 1000
      ? (d.style(`@keyframes ${P}-hu{0%,99%{opacity:1}100%{opacity:0}}`), `<g class="${P}-hu" filter="url(${red})" opacity="0" style="${oneShot(`${P}-hu`, MOVES.hurtS, actAgo)}">${rigAt(steveRig(d, P, { ...pose, held: null }), face)}</g>`)
      : ''
    // the crumbs of a meal, from in front of his face (feet at x, y), agoMs into its 1.6 s: each burst hops up a little and
    // falls. bits of the food he ate (the colours of its picture: the game's crumbs are pieces of its
    // texture), cooked meat's when not known
    const crumbsAt = (x, y, agoMs, food, f) => {
      if (!d.has('crk')) { d.add('crk', () => ''); d.style(`@keyframes ${P}-cr{0%{transform:translate(0,0);opacity:1}30%{transform:translate(calc(var(--cx) * .5),-1.5px)}100%{transform:translate(var(--cx),5px);opacity:0}}`) }
      const tx = food ? K.tex('item.' + food) : null
      const pal = tx && Array.isArray(tx.pal) ? tx.pal.filter((c) => typeof c === 'string' && c.length === 9 && parseInt(c.slice(7), 16) > 160).map((c) => c.slice(0, 7)) : []
      const col = pal.length >= 2 ? pal.slice(Math.max(0, Math.floor(pal.length / 2) - 2), Math.floor(pal.length / 2) + 2) : ['#6B3A1E', '#8E5330', '#B5713F', '#4E2A15'], fx = f < 0 ? -1 : 1
      let s = ''
      for (let b = 0; b < 6; b++) for (let i = 0; i < 3; i++) {
        const t0 = 0.4 + b * 0.2, cx = (fx * (0.5 + ((b * 3 + i) % 5) * 0.6)).toFixed(1)
        s += `<rect class="${P}-m" x="${(x + fx * 2.5).toFixed(1)}" y="${(y - 13).toFixed(1)}" width="1" height="1" fill="${col[(b + i) % col.length]}" opacity="0" style="--cx:${cx}px;animation:${P}-cr .45s linear 1 both;animation-delay:${(t0 - agoMs / 1000).toFixed(3)}s"/>`
      }
      return s
    }
    // (card 31): an egg breaking on the ground at (x, y), agoMs since: the game's 8 item particles of its
    // picture (BreakingItemParticle: a speed of 0.06 to 0.18 blocks a tick, 0.1 more upward, falling 0.04 a tick, keeping
    // 0.98 of it; lying on the ground once down; each lives 4 to 40 ticks), seen side on; each a bit of one of its colours,
    // its hop drawn as three points on one shared keyframe set
    const shardsAt = (x, y, agoMs, item, seedT) => {
      if (!d.has('esk')) { d.add('esk', () => ''); d.style(`@keyframes ${P}-es{0%{transform:translate(0,0)}45%{transform:translate(var(--a),var(--b))}99%{transform:translate(var(--c),var(--e));opacity:1}100%{transform:translate(var(--c),var(--e));opacity:0}}`) }
      const tx = item ? K.tex('item.' + item) : null
      const pal = tx && Array.isArray(tx.pal) ? tx.pal.filter((c) => typeof c === 'string' && c.length === 9 && parseInt(c.slice(7), 16) > 160).map((c) => c.slice(0, 7)) : []
      const col = pal.length ? pal : ['#F2E6C4', '#D9C79C', '#BFA97A']
      const r = K.rng(K.hashStr(`shards|${Math.round(seedT)}`))
      let s = ''
      for (let i = 0; i < 8; i++) {
        // (its speed: a random way, scaled to the game's, then 0.1 up; side on its sideways part shows)
        let vx = r() * 2 - 1, vy = r() * 2 - 1, vz = r() * 2 - 1
        const m = Math.hypot(vx, vy, vz) || 1, sp = (r() + r() + 1) * 0.15 * 0.4
        vx = (vx / m) * sp; vy = (vy / m) * sp + 0.1; vz = (vz / m) * sp
        const life = Math.max(4, Math.floor(4 / (r() * 0.9 + 0.1)))
        let px = 0, py = 0, top = [0, 0]
        for (let k = 0; k < life; k++) { px += vx; py = Math.max(0, py + vy); if (py === 0 && k) { vx *= 0.7 } vx *= 0.98; vy = vy * 0.98 - 0.04; if (py > top[1]) top = [px, py] }
        void vz
        const f3 = (v) => +(v * B).toFixed(1)
        s += `<rect class="${P}-m" x="${(x - 0.4).toFixed(1)}" y="${(y - 0.4).toFixed(1)}" width=".8" height=".8" fill="${col[i % col.length]}" style="--a:${f3(top[0])}px;--b:${f3(-top[1])}px;--c:${f3(px)}px;--e:${f3(-py)}px;animation:${P}-es ${((life * IDLE.TICK) / 1000).toFixed(2)}s linear 1 both;animation-delay:${(-agoMs / 1000).toFixed(3)}s"/>`
      }
      return s
    }
    // ---------- moments: a compaction's experience orbs glide into him (within 7.25 blocks, faster as they near, one
    // taken every 2 ticks); a drumstick gone: he eats, which in Java shows only the food's crumbs at his mouth (no arm
    // move), in bursts every 4 ticks from tick 8 to 28, then he is done (1.6 s) ----------
    const mo = opts.moments || {}
    if (live && Number.isFinite(mo.levelAgoMs) && mo.levelAgoMs < 2600) {
      const orb = sprite(d, 'ent.orb', false)
      if (orb) {
        const r = K.rng(K.hashStr('orbs|' + Math.round(now / 60000)))
        d.style(`@keyframes ${P}-ob{0%{transform:translate(var(--ox),var(--oy));opacity:1}96%{opacity:1}100%{transform:translate(0px,0px);opacity:0}}`)
        for (let i = 0; i < 6; i++) {
          const ox = ((r() < 0.5 ? -1 : 1) * (14 + r() * 40)).toFixed(1), oy = (6 + r() * 4).toFixed(1), dur = 0.6 + i * 0.1
          front += `<g transform="translate(${xNow.toFixed(1)} ${(gy - 10 + yNow).toFixed(1)})"><g class="${P}-m" style="--ox:${ox}px;--oy:${oy}px;animation:${P}-ob ${dur.toFixed(2)}s cubic-bezier(.55,0,1,.45) 1 both;animation-delay:-${(mo.levelAgoMs / 1000).toFixed(3)}s"><g transform="translate(-2 -2) scale(.25)">${K.use(orb.href)}</g></g></g>`
        }
      }
    }
    const fed = !inv || (Number.isFinite(inv.ate) && Math.abs(now - mo.eatAgoMs - inv.ate) < 50)
    if (live && Number.isFinite(mo.eatAgoMs) && mo.eatAgoMs < 1600 && act !== 'hurt' && fed) front += crumbsAt(xNow, gy + yNow, mo.eatAgoMs, inv && inv.meal, face)
    // (Ultra started and he ate his golden apple then (inventory.ts eatGolden): its crumbs, 1.6 s, as the
    // HUD's moment shows the apple eaten from his hotbar)
    else if (live && Number.isFinite(mo.goldAgoMs) && mo.goldAgoMs < 1600 && act !== 'hurt' && inv && inv.meal === 'goldenApple' && Number.isFinite(inv.ate) && Math.abs(now - mo.goldAgoMs - inv.ate) < 50) front += crumbsAt(xNow, gy + yNow, mo.goldAgoMs, 'goldenApple', face)
    // ---------- a helper starts: its allay flies off (look/crew-look.js); he turns to watch it ----------
    const watch = live ? crewOut.watch : 0
    // ---------- a commit landed: he walks to the newest terrain column and places a gold block on it, then walks back ----------
    let excursion = ''
    if (live && newest && Number.isFinite(mo.commitAgoMs) && mo.commitAgoMs < 6000) {
      placing = qNow // the terrain draws this column's own top until his block goes on (below)
      const xT = newest.x - 3, go = Math.abs(xT - xNow) / (SPEED * 1000), T = 6, tGo = Math.min(2.6, go), tSwing = tGo + 0.1
      const f = xT >= xNow ? 1 : -1, p = (t) => ((t / T) * 100).toFixed(2)
      d.style(`@keyframes ${P}-cx{0%{transform:translate(${xNow.toFixed(1)}px,0)}${p(tGo)}%{transform:translate(${xT.toFixed(1)}px,0)}${p(T - tGo)}%{transform:translate(${xT.toFixed(1)}px,0)}100%{transform:translate(${xNow.toFixed(1)}px,0)}}` +
        `@keyframes ${P}-cw{0%,${p(tGo)}%{opacity:1}${(+p(tGo) + 0.01).toFixed(2)}%,${p(T - tGo)}%{opacity:0}${(+p(T - tGo) + 0.01).toFixed(2)}%,100%{opacity:1}}` +
        `@keyframes ${P}-cs{0%,${p(tGo)}%{opacity:0}${(+p(tGo) + 0.01).toFixed(2)}%,${p(T - tGo)}%{opacity:1}${(+p(T - tGo) + 0.01).toFixed(2)}%,100%{opacity:0}}` +
        `@keyframes ${P}-cg{0%,${p(tSwing)}%{opacity:0}${(+p(tSwing) + 0.01).toFixed(2)}%,100%{opacity:1}}`)
      key('sw')
      const gold = sprite(d, 'tile.goldBlock', false)
      handId = 'goldBlock'
      const place = steveRig(d, P, { nearArm: { rest: -18, cls: 's', style: `animation:${P}-sw ${MOVES.swing.dur}s linear 1 both;animation-delay:${(tSwing - mo.commitAgoMs / 1000).toFixed(3)}s` }, farArm: sway.far, held: { kind: 'block', href: gold ? gold.href : pick.href } })
      // his block becomes the column's top (on the ground for a commit with no lines), and stays there: the terrain draws
      // gold on that column from now on (inventory.ts crowned)
      const gy0 = gy - Math.max(1, newest.h) * B
      excursion = `<g class="${P}-w" style="${oneShot(`${P}-cx`, T, mo.commitAgoMs)}"><g${dim}>` +
        `<g class="${P}-w" style="${oneShot(`${P}-cw`, T, mo.commitAgoMs, 'step-end')}"><g transform="scale(${f} 1)">${walkFig(gold ? { kind: 'block', href: gold.href } : pick)}</g></g>` +
        `<g class="${P}-w" opacity="0" style="${oneShot(`${P}-cs`, T, mo.commitAgoMs, 'step-end')}">${rigAt(place, f)}</g></g>${tag}</g>` +
        `<g class="${P}-m" opacity="0" style="${oneShot(`${P}-cg`, T, mo.commitAgoMs)}">${gold ? `<g transform="translate(${newest.x} ${gy0}) scale(.5)">${K.use(gold.href)}</g>` : blk(newest.x, gy0, 'goldBlock', B, B, 1)}<rect x="${newest.x}" y="${gy0 - 2}" width="${B}" height="1.5" fill="#FFF38A"/><rect x="${newest.x}" y="${gy0 - 0.5}" width="${B}" height=".5" fill="#F5CC27"/></g>`
    }
    // ---------- night, and a quiet while after the turn: he goes to bed and sleeps, lying on his back, head on the
    // pillow (not with the creeper about or phantoms in the sky: the game does not let you, and sleeping clears them) ----------
    const quietFor = Number.isFinite(view.cache && view.cache.endedAt) ? now - view.cache.endedAt : 0
    // (New Year's Eve: he stays up for it, from the countdown's last hour to the end of everyone's fireworks, ten minutes
    // past midnight; then he walks to his bed)
    const nyEnd = newYearIn({ world: wo }, view), upTill = nyEnd === null ? 0 : nyEnd + STAGES[0].to
    const bedT = Number.isFinite(view.cache && view.cache.endedAt) ? Math.max(view.cache.endedAt + 120_000, upTill) : Infinity
    const asleep = idleNow && nightNow && bedX !== null && crX === null && !phantomsUp && now >= bedT
    // (his wolf stands by while he sleeps: the game's tame wolf sits only when told to)
    function wolfStaticLater(x, f) { return `<g transform="translate(${x.toFixed(1)} 0) scale(${f < 0 ? -1 : 1} 1)"${dim}><g transform="translate(-11 ${gy})">${MOBS.wolfFigure(d, P, `${P}-m`, now, live, 'R', 'stand')}</g></g>` }
    let sleeper = ''
    // the joke sheep machine: a joke build with a switch of its own (Options > Sky and World > Joke builds,
    // opts.world.joke). It is the one declared exception to his survival inventory: its parts (an observer, a
    // piston, the boat, the sheep) are nothing his world can give, so they come from nowhere, and it neither takes from
    // his inventory nor gives to it (inventory.ts knows nothing of it). He holds his planks while he builds only when he
    // has some, else his pickaxe, so the hotbar never shows a block he lacks. Switched OFF it is never built.
    // (in the window it stands on its own spot by the pond, kept for it: with no spot left there it is not built)
    const machineOn = !!wo.joke && live && idleNow && !nightNow && quietFor >= 120_000 && Number.isFinite(view.cache && view.cache.endedAt) && (!win || machineAt !== null) && !!sprite(d, 'ent.sheep', false)
    const machinePlanks = machineOn && has(plankName)
    if (machineOn) {
      // the spot: right of the terrain's columns when there is room before the pond (so it hides none of the reading),
      // else a little left of the pond, in front of the columns. From left to right: a lever Steve flips, a sticky
      // piston facing right with an end rod on its face, then a pit one block deep and two wide with the boat in it and
      // the sheep riding in the boat, both facing away from the piston. It is
      // drawn in front, with
      // Steve, so no column covers it.
      const pondAt = props ? props.pondX : W - 44, tEnd = (lanes.rightX || 0) + nFit * B
      const mX = win ? machineAt : tEnd + 8 <= pondAt - 44 ? pondAt - 44 : Math.max(6, pondAt - 48), tB = view.cache.endedAt + 120_000
      const xS = steveX(walk, strollFrom !== null ? strollFrom : (walk ? null : 0), places, tB, gf), xM = mX - 6
      const go = Math.abs(xM - xS) / SPEED, tA = tB + go, since = now - tB
      const at = (k) => tA + 600 + k * 900 // each block a swing, 0.9 s apart
      const appear = (k, inner) => `<g class="${P}-m" opacity="0" style="animation:${P}-ap .01s linear 1 both;animation-delay:${((at(k) - now) / 1000).toFixed(3)}s">${inner}</g>`
      // Steve works the machine by hand
      // a loop of 7 s from when the lever is
      // down. He flips the lever six times, 0.7 s apart (a use swing each: the game's 6-tick swing); the lever's handle
      // jumps to its other side at once (a block state); the sticky piston follows it, out in 2 ticks (0.1 s) when on, back
      // in 2 ticks when off (the rod comes back with it); as the rod comes out, boat and sheep give a pixel. Then he stops
      // and turns his head to you for 2.2 s, the awkward look, and goes on.
      const LOOP = 7, FLIPS = [0, 0.7, 1.4, 2.1, 2.8, 3.5], LOOK = [4.2, 6.4], t0 = at(5) + 900
      const pc = (t) => `${((t / LOOP) * 100).toFixed(3)}%`
      const sw = MOVES.swing.keys, tick = MOVES.swing.dur / (sw.length - 1)
      const armK = FLIPS.map((f) => sw.map((a, i) => `${pc(f + i * tick)}{transform:rotate(${a}deg)}`).join('')).join('')
      const flipAt = FLIPS.map((f) => f + 0.05) // the lever turns as the click lands
      const handK = flipAt.map((t, i) => `${pc(t)}{transform:rotate(${i % 2 ? 45 : -45}deg)}${pc(t + 0.01)}{transform:rotate(${i % 2 ? -45 : 45}deg)}`).join('')
      const pushK = flipAt.map((t, i) => `${pc(t)}{transform:translate(${i % 2 ? 8 : 0}px,0)}${pc(t + 0.1)}{transform:translate(${i % 2 ? 0 : 8}px,0)}`).join('')
      const bumpK = flipAt.filter((_, i) => i % 2 === 0).map((t) => `${pc(t + 0.08)}{transform:translate(0,0)}${pc(t + 0.13)}{transform:translate(1px,0)}${pc(t + 0.25)}{transform:translate(0,0)}`).join('')
      d.style(`@keyframes ${P}-ap{to{opacity:1}}` +
        `@keyframes ${P}-lva{0%{transform:rotate(-18deg)}${armK}100%{transform:rotate(-18deg)}}` +
        `@keyframes ${P}-lvh{0%{transform:rotate(-45deg)}${handK}100%{transform:rotate(-45deg)}}` +
        `@keyframes ${P}-lvp{0%{transform:translate(0,0)}${pushK}100%{transform:translate(0,0)}}` +
        `@keyframes ${P}-lvb{0%{transform:translate(0,0)}${bumpK}100%{transform:translate(0,0)}}` +
        `@keyframes ${P}-lvf{0%,${pc(LOOK[0] - 0.01)}{opacity:0}${pc(LOOK[0])},${pc(LOOK[1])}{opacity:1}${pc(LOOK[1] + 0.01)},100%{opacity:0}}`)
      const loop = (n) => `animation:${P}-${n} ${LOOP}s linear infinite both;animation-delay:${((t0 - now) / 1000).toFixed(3)}s`
      const lvB = sprite(d, 'ent.leverBase', false), lvH = sprite(d, 'ent.leverHandle', false), base = sprite(d, 'ent.pistonBase', false), head = sprite(d, 'ent.pistonHead', false)
      const rod = sprite(d, 'ent.endRod', false), boat = sprite(d, 'ent.boat', false), sheep = sprite(d, 'ent.sheep', false), pl = planksOf()
      const pis = base && head ? null : sprite(d, 'tile.piston', false) // a pack from an earlier version: the plain side, turned here, still
      const bx = mX + 8, half = (sp, x, y) => `<g transform="translate(${x} ${y}) scale(.5)">${K.use(sp.href)}</g>`
      let m = appear(0, `<rect x="${mX + 24}" y="${gy}" width="16" height="${B}" fill="#000" fill-opacity=".45"/>`) // the pit
      // the moving parts first, so the base and the observer hide the arm while it is in: the head (its plate where the
      // block's band stands, the arm behind it) and the end rod in the next block, both pushed one block out each beat
      // clipped to the piston's block and the one in front:
      // retracted, the arm's back end would show 2 px behind the piston, where the observer used to hide it
      if (head) m += appear(3, `<clipPath id="${P}-arm"><rect x="${bx}" y="${gy - B}" width="${2 * B}" height="${B}"/></clipPath><g clip-path="url(#${P}-arm)"><g class="${P}-m" style="${loop('lvp')}">${half(head, bx - 2, gy - B)}</g></g>`)
      m += appear(4, `<g class="${P}-m" style="${loop('lvp')}">${rod ? half(rod, bx + 8, gy - B) : `<rect x="${bx + 8}" y="${gy - 5}" width=".5" height="2" fill="#C9B7A0"/><rect x="${bx + 8.5}" y="${gy - 4.5}" width="7.5" height="1" fill="#F2EEE6"/>`}</g>`)
      if (base) m += appear(3, half(base, bx, gy - B))
      else if (pis) m += appear(3, `<g transform="translate(${bx + B} ${gy - B}) rotate(90) scale(.5)">${K.use(pis.href)}</g>`)
      // the lever on the ground left of the piston (it powers the piston beside it): its handle first, its base over the
      // handle's foot; the handle turns about its foot, 1 texel over the floor
      m += appear(5, `<g transform="translate(${mX + 4} ${gy - 0.5})"><g class="${P}-m" style="${loop('lvh')}">` +
        (lvH ? `<g transform="scale(.5) translate(-1 -10)">${K.use(lvH.href)}</g>` : `<rect x="-.5" y="-5" width="1" height="5" fill="#8F6B3A"/>`) + '</g></g>' +
        (lvB ? half(lvB, mX, gy - B) : `<rect x="${mX + 2}" y="${gy - 1.5}" width="4" height="1.5" fill="#7A7A7A"/>`))
      // the boat in the pit and the sheep riding in it, facing right, away from the piston
      // (a rider faces the way its boat faces): the sheep's feet on the boat's floor line
      // (3 px under its rim), the boat's side in front of its legs, as the game seats a rider. Boat and sheep float half a
      // block over the pit's floor, nothing under them (as in the
      // real machine), so the end rod hits the sheep's body
      const keel = gy + B / 2
      // (the game's sheep model, look/mobs.js, standing in the boat, its feet on the floor line; an older pack's
      // flat picture else)
      const rider = MOBS.hasMobTex('ent.mSheep') ? MOBS.mobStill(d, 'sheep', 8, keel - 1.5, 'R', { coat: 'white' }) : sheep ? half(sheep, 2, keel - 4.5 + 3 - 11.5) : ''
      const ride = (rider ? appear(2, rider) : '') + (boat ? appear(1, half(boat, 0, keel - 4.5)) : '')
      m += `<g class="${P}-m" style="${loop('lvb')}"><g transform="translate(${mX + 24} 0)">${ride}</g></g>`
      front += `<g${dim}>${m}</g>`
      // he walks there, then faces the machine and swings once per block; then he works the lever (the loop above)
      key('sw')
      const swings = [0, 1, 2, 3, 4, 5].map((k) => `animation:${P}-sw ${MOVES.swing.dur}s linear 1 both;animation-delay:${((at(k) - now) / 1000).toFixed(3)}s`)
      const working = now >= t0 - 300
      const builder = steveRig(d, P, { nearArm: { rest: -18, cls: 's', style: working ? loop('lva') : swings[Math.min(5, Math.max(0, Math.floor((now - tA - 600) / 900)))] }, farArm: sway.far, held: pl && machinePlanks ? { kind: 'block', href: pl.href } : pick, faceStyle: working ? loop('lvf').replace(' linear ', ' step-end ') : '' })
      const f = xM < mX + 8 ? 1 : -1
      if (now < tA) {
        d.style(`@keyframes ${P}-mx{0%{transform:translate(${xS.toFixed(1)}px,0)}100%{transform:translate(${xM.toFixed(1)}px,0)}}@keyframes ${P}-mo{0%,99.9%{opacity:1}100%{opacity:0}}@keyframes ${P}-mi{0%,99.9%{opacity:0}100%{opacity:1}}`)
        sleeper = `<g class="${P}-w" transform="translate(${xS.toFixed(1)} 0)" style="${oneShot(`${P}-mx`, go / 1000, since)}"><g${dim}>` +
          `<g class="${P}-w" style="${oneShot(`${P}-mo`, go / 1000, since, 'step-end')}"><g transform="scale(${xM >= xS ? 1 : -1} 1)">${walkFig()}</g></g>` +
          `<g class="${P}-w" opacity="0" style="${oneShot(`${P}-mi`, go / 1000, since, 'step-end')}">${rigAt(builder, f)}</g></g>${tag}</g>`
      } else sleeper = wolfStaticLater(xM, f) + `<g transform="translate(${xM.toFixed(1)} 0)"${dim}>${rigAt(builder, f)}${tag}</g>`
    }
    if (asleep && !machineOn) {
      // the bed's picture has its pillow on the right: he lies with his head there, seen from his left (his skin mirrored)
      // (a parrot does not ride a sleeping player's shoulder)
      const lying = `<g transform="translate(${bedX + 15} ${gy - 5.5}) scale(-1 1) rotate(-90) scale(${0.5 * 0.9375})"${dim}>${steveRig(d, P, { held: null, shoulder: '' })}</g>`
      // card 40: he walks to his bed from where his stroll had him when he went (2 minutes after the turn), uses
      // it from beside it (a swing, facing it) and lies down; his wolf stands by. The game skips the night after 5 s asleep;
      // his world's sky is his session's, so he sleeps on until it ends, as a player does where the others stay up
      const tB = bedT, xH = places.home
      const xS = steveX(walk, strollFrom !== null ? strollFrom : (walk ? null : 0), places, tB, gf)
      const go = Math.abs(xH - xS) / SPEED, tA = tB + go, tL = tA + 400, since = now - tB
      if (live && now < tL && go > 50) {
        const T = (tL - tB) / 1000, p = (t) => (((t - tB) / (tL - tB)) * 100).toFixed(2)
        d.style(`@keyframes ${P}-bx{0%{transform:translate(${xS.toFixed(1)}px,0)}${p(tA)}%,100%{transform:translate(${xH.toFixed(1)}px,0)}}@keyframes ${P}-bo{0%,${p(tA)}%{opacity:1}${(+p(tA) + 0.01).toFixed(2)}%,100%{opacity:0}}@keyframes ${P}-bi{0%,${p(tA)}%{opacity:0}${(+p(tA) + 0.01).toFixed(2)}%,100%{opacity:1}}@keyframes ${P}-bl{0%,99.9%{opacity:0}100%{opacity:1}}@keyframes ${P}-bu{0%,99.9%{opacity:1}100%{opacity:0}}`)
        key('sw')
        const use = steveRig(d, P, { nearArm: { rest: -18, cls: 's', style: `animation:${P}-sw ${MOVES.swing.dur}s linear 1 both;animation-delay:${((tA - now) / 1000).toFixed(3)}s` }, farArm: sway.far, held: null })
        sleeper = `<g class="${P}-m" style="${oneShot(`${P}-bu`, T, since, 'step-end')}"><g class="${P}-w" transform="translate(${xS.toFixed(1)} 0)" style="${oneShot(`${P}-bx`, T, since)}"><g${dim}>` +
          `<g class="${P}-w" style="${oneShot(`${P}-bo`, T, since, 'step-end')}"><g transform="scale(${xH >= xS ? 1 : -1} 1)">${walkFig(null)}</g></g>` +
          `<g class="${P}-w" opacity="0" style="${oneShot(`${P}-bi`, T, since, 'step-end')}">${rigAt(use, -1)}</g></g>${tag}</g></g>` +
          `<g class="${P}-m" opacity="0" style="${oneShot(`${P}-bl`, T, since, 'step-end')}">${lying}</g>`
      } else sleeper = lying
      sleeper += wolfStaticLater(xH + 8, -1)
    }
    // ---------- a long session: once a lap the first phantom dives at him as it passes over; he swings at it ----------
    if (live && phantomsUp && !strolling && !asleep && !excursion && !(walk && now < arrive)) {
      // (the phantoms' flight below: in the window, over the near ground)
      const LAP = 14 * slow, xa = win ? win.near[0] + 8 : 8, run = Math.max(16, (win ? win.near[1] : W) - 20 - xa), u = (xNow - xa) / run
      if (u > 0.02 && u < 0.98) {
        const tPass = (Math.acos(1 - 2 * u) / Math.PI) * (LAP / 2) // the near pass, cosine-eased like the flight
        phantomDive = { t: tPass, x: xNow, headY: gy - 18 + yNow, LAP }
        key('sw')
        const sw = MOVES.swing.keys, P1 = ((tPass + 0.12) / LAP) * 100, step = (0.05 / LAP) * 100
        d.style(`@keyframes ${P}-dk{0%,${P1.toFixed(3)}%{transform:rotate(0deg)}${sw.map((a, i) => `${(P1 + i * step).toFixed(3)}%{transform:rotate(${a - sw[0]}deg)}`).join('')}100%{transform:rotate(0deg)}}`)
        pose = { ...pose, nearArmExtra: phased(`${P}-dk`, LAP, now, 0) }
      }
    }
    // his figure, now that the moments above have set his pose (a dive's swing) and which way he looks (a bee)
    if (act !== 'look') jobFig = rigAt(steveRig(d, P, pose), watch && act === 'idle' ? watch : face) + webScope
    // ---------- what he does at each visit of his stroll: only during that stay (the rest of the time he walks) ----------
    // the activity of each visit is picked from what he holds (hooks/inventory.ts settle, look/idle.js); this
    // picture draws only the visit in progress and the next one (the band is drawn again as each begins:
    // inventory.ts nextWorldChange), each from its own timeline; any other stay shows him standing. A demo's visits
    // are the page's (look/idle.js demoVisit).
    // (the food cards at the craft corner, fishing's real catch at the pond, his pumpkin patch)
    // (his mine, his furnace, torches, the flower pot, the pond's floor)
    const GENERIC = /^(fell|plant|bonemeal|table|craft|chest|store|compost|boat|swim|harvest|bonewheat|till|berries|flowers|garden|campfire|cook|gapple|cake|slice|fish|wildpumpkin|stem|pumpkin|bonestem|mine|furnace|smelt|collect|torches|pot|potplant|dig|fill|water|shear|dye|breed|milk|nestfire|honey|path|painting|jack|signal|torch|lamp|fence|zombie|egg|farfell|cobweb|dragon|snow|snowman)$/
    const faded = new Set()
    // (his animals a visit of this picture draws itself, by their place in IDLE.herdState)
    const herdByVisit = new Set()
    const BLOCK_HELD = { craftingTable: 'craftingTableFront', composter: 'composterSide', chest: 'planks', dirt: 'dirt', cobble: 'cobble', pumpkin: 'pumpkinSide', furnace: 'furnaceFront',
      // (a log or planks he smelts or burns in his furnace, as the world draws them)
      log: 'log', logBirch: 'logBirch', logSpruce: 'logSpruce', logCherry: 'logCherry', logAcacia: 'logAcacia', planks: 'planks', planksBirch: 'planksBirch', planksSpruce: 'planksSpruce', planksCherry: 'planksCherry', planksAcacia: 'planksAcacia',
      // (the hay bale, the carved pumpkin, the jack o'lantern)
      hayBale: 'hayBaleSide', carvedPumpkin: 'carvedPumpkin', jackOLantern: 'jackOLantern', snowBlock: 'snow' }
    const heldOf = (id) => {
      // (the rod as the game holds it, the arm in the item pose: cast while its line is out)
      if (id === 'fishingRod' || id === 'fishingRodCast') { const nm = I.drawName(id); return nm ? { kind: 'rod', href: K.item(d, nm) } : pick }
      // (a block of the ground's own, dirt, cobblestone or sand, is the ground's pattern in a box of one block: the
      // same texture, already in the picture, where its own sprite would cost about 1,900 characters)
      if (id === 'slab') { const pl = planksOf(); return pl ? { kind: 'block', href: d.add('hb-slab', (hid) => `<g id="${hid}"><svg y="8" width="16" height="8" viewBox="0 8 16 8">${K.use(pl.href)}</svg></g>`) } : null }
      if (/^(dirt|cobble|sand|redSand)$/.test(id) && K.tex('tile.' + id)) return { kind: 'block', href: d.add('hb-' + id, (hid) => `<g id="${hid}"><svg width="16" height="16" viewBox="0 0 ${B} ${B}"><rect width="${B}" height="${B}" fill="${pat(id)}"/></svg></g>`) }
      if (BLOCK_HELD[id]) { const sp = id === 'chest' ? planksOf() : sprite(d, 'tile.' + BLOCK_HELD[id], false); return sp ? { kind: 'block', href: sp.href } : null }
      if (/^(pickaxe|shovel|axe|hoe)-/.test(id) && !K.tex('item.' + id)) return pick
      // (the dragon egg is a block: held as one, its side-on picture)
      if (id === 'dragonEgg') return { kind: 'block', href: K.item(d, 'dragonEgg') }
      // (a flower in his hand is its block's picture, which the world has already)
      if (I.FLOWERS.includes(id) && K.tex('tile.' + id)) return { kind: 'tool', href: sprite(d, 'tile.' + id, false).href }
      const nm = I.drawName(id)
      return nm ? { kind: 'tool', href: K.item(d, nm) } : null
    }
    const inset = (grid, out) => {
      // the table's window as his screen shows it, drawn small beside him (the page's): the 3x3 grid, the arrow, the result
      const s = 7, g = 1, icon = (id, x, y, z) => {
        if (!id) return ''
        if (id === 'slab') { const p = planksOf(); return p ? `<svg x="${x}" y="${y + z / 2}" width="${z}" height="${z / 2}" viewBox="0 0 16 8" preserveAspectRatio="none">${K.use(p.href)}</svg>` : '' }
        const tile = { composter: 'composterSide', craftingTable: 'craftingTableFront', furnace: 'furnaceFront' }[id]
        if (tile) { const sp = sprite(d, 'tile.' + tile, false); return sp ? `<g transform="translate(${x} ${y}) scale(${z / 16})">${K.use(sp.href)}</g>` : '' }
        const nm = I.drawName(id === 'planks' ? plankName : id, true)
        return nm ? `<g transform="translate(${x} ${y}) scale(${z / 16})">${K.use(K.item(d, nm))}</g>` : ''
      }
      // (his own 2x2 grid for a recipe of four cells, as the page draws it)
      const n = grid && grid.length === 4 ? 2 : 3
      let t = `<rect x="-2" y="-2" width="${n * (s + g) + 22}" height="${n * (s + g) + 3}" fill="#C6C6C6" stroke="#2B2B2B" stroke-width=".6"/>`
      ;(grid || []).forEach((it, i) => { const cx = (i % n) * (s + g), cy = Math.floor(i / n) * (s + g); t += `<rect x="${cx}" y="${cy}" width="${s}" height="${s}" fill="#8B8B8B"/>` + icon(it, cx + 0.5, cy + 0.5, s - 1) })
      const ax = n * (s + g) + 1, ay = (n * (s + g)) / 2 - 2
      return t + `<path d="M${ax} ${ay + 1}h4v-1.5l3 2.5l-3 2.5v-1.5h-4z" fill="#8B8B8B"/><rect x="${ax + 9}" y="${ay - 2}" width="${s + 2}" height="${s + 2}" fill="#8B8B8B"/>` + icon(out, ax + 9.5, ay - 1.5, s + 1)
    }
    const thingInner = (dr) => {
      // (a cobweb; the dragon egg side on, as a block; a snow layer on the block under it)
      if (dr.k === 'tile' && dr.n === 'cobweb') return webPic(0, 0)
      if (dr.k === 'egg') return eggPic(0, 0)
      if (dr.k === 'snow') return K.use(snowDef(), 0, -1)
      // (his snow golem as it stands up; from the picture drawn then it is the one that walks, below)
      if (dr.k === 'snowgolem') return invW && invW.snow && Number.isFinite(invW.snow.g) ? '' : K.use(golemFigure(d, 'f'))
      if (dr.k === 'tile' && dr.n === 'snow' && !K.tex('tile.snow')) return `<rect width="${B}" height="${B}" fill="#F4FCFC"/>`
      if (dr.k === 'tile') {
        if (/^log/.test(dr.n)) return blk(0, 0, dr.n)
        // (a leaf block on its dark backing, defined once and placed for each leaf)
        if (/^leaves/.test(dr.n)) return K.use(d.add('leaf-' + dr.n, (id) => `<g id="${id}"><rect width="${B}" height="${B}" fill="${light ? '#3F6A2A' : '#1E3214'}"/>${blk(0, 0, dr.n, B, B, light ? 0.95 : 0.7)}</g>`))
        // (a plant, a crop at its stage, a flower, the cane: the pack's only, as the world draws them)
        const plant = /^(wheat\d|berryBush|sugarCane|shortGrass)/.test(dr.n) || I.FLOWERS.includes(dr.n)
        const sp = sprite(d, 'tile.' + (plant ? plantTile(dr.n) : dr.n), false)
        // (an amethyst cluster stands in its geode's dark; an ore the pack lacks is the stone it lies in)
        if (dr.n === 'amethystCluster') return `<rect width="${B}" height="${B}" fill="#2A2233"/>` + (sp ? `<g transform="scale(.5)">${K.use(sp.href)}</g>` : '')
        if (!sp && /Ore$/.test(dr.n)) return blk(0, 0, 'stone')
        return sp ? `<g transform="scale(.5)">${K.use(sp.href)}</g>` : plant ? '' : `<rect width="${B}" height="${B}" fill="#8F6B3A"/>`
      }
      if (dr.k === 'farm') { const f = farmDef(dr.n); return f ? K.use(f) : '' }
      if (dr.k === 'item' && I.FLOWERS.includes(dr.n) && K.tex('tile.' + dr.n)) { const z = dr.size || 4; return `<g transform="translate(${-z / 2} ${-z / 2}) scale(${z / 16})">${K.use(sprite(d, 'tile.' + dr.n, false).href)}</g>` }
      // (a dropped block of the ground's own (dirt, cobblestone, sand) is a square of its pattern: its side, as
      // the game's small cube shows it side on; the pattern is in the picture already)
      if (dr.k === 'item' && dr.cube && /^(dirt|cobble|sand|redSand)$/.test(dr.n)) { const z = dr.size || 4; return blk(-z / 2, -z / 2, dr.n, z, z) }
      if (dr.k === 'item') { const nm = I.drawName(dr.n, !!dr.cube), z = dr.size || 4; return nm ? `<g transform="translate(${-z / 2} ${-z / 2}) scale(${z / 16})">${K.use(K.item(d, nm))}</g>` : '' }
      if (dr.k === 'crack') { const cr = sprite(d, 'tile.destroy' + dr.i, false); return cr ? `<g transform="scale(.5)">${K.use(cr.href)}</g>` : '' }
      if (dr.k === 'chestBase') return chestPic(d, dr.x, gy, 0, dr.faceLeft, '', 'base')
      if (dr.k === 'chestLid') return chestPic(d, 0, 0, 0, true, '', 'lid')
      if (dr.k === 'inset') return inset(dr.grid, dr.out)
      if (dr.k === 'spark') return '<path d="M-1.2 -.3h2.4v.6h-2.4zM-.3 -1.2h.6v2.4h-.6z" fill="#5EE05E"/>'
      // (a heart over an animal in love, the game's particle; ours a small red one)
      if (dr.k === 'heart') { const h = sprite(d, 'ent.heart', false); return h ? `<g transform="translate(-1.2 -1.2) scale(${2.4 / h.w})">${K.use(h.href)}</g>` : '<path d="M-1 -.6h.8v.4h.4v-.4h.8v.8l-1 1l-1 -1z" fill="#E0303A"/>' }
      if (dr.k === 'speck') return '<rect x="-.45" y="-.45" width=".9" height=".9" fill="#7FCF3F"/>'
      if (dr.k === 'boat') { const bt = sprite(d, 'ent.boat', false); return bt ? `<g transform="translate(-8 -4.5) scale(.5)">${K.use(bt.href)}</g>` : '<rect x="-8" y="-4.5" width="16" height="4.5" fill="#8F6B3A"/>' }
      if (dr.k === 'oar') return '<rect x="-.4" y="0" width=".8" height="6" fill="#7A5A32"/>'
      if (dr.k === 'water') return `<g opacity=".45"><rect y=".5" width="${dr.w}" height="${2 * B - 1}" fill="#20407E"/>${blk(0, 0.5, 'water', dr.w, 2 * B - 1)}</g>`
      // the campfire and its smoke, the cake at its slices, the pumpkin stem at its age (each in its own cell)
      if (dr.k === 'campfire') return campfirePic(0, B)
      // (card 32: his bee nest, full of honey or not; one of its bees, drifting)
      if (dr.k === 'nest') return nestPic(0, 0, !!dr.honey)
      if (dr.k === 'bee') return `<g transform="translate(0 2.75)">${MOBS.beeFigure(d, P, `${P}-m`, now, live, dr.face < 0 ? 'L' : 'R')}</g>`
      if (dr.k === 'cake') return cakePic(0, dr.b || 0, B)
      if (dr.k === 'stem') { const u = stemDef(dr.a || 0, dr.side || null); return u ? K.use(u) : '' }
      // a block of the ground's own patterns (his mine's cover), an open cell (or all those of his mine that
      // stand open: absolute), the pond's floor dug (water a block deeper), his flower pot and its flower
      if (dr.k === 'blk') return blk(0, 0, dr.n)
      if (dr.k === 'hole') return holeAt(0, 0, dr.r || 0)
      if (dr.k === 'holes') return holesPic(dr.x || 0, dr.cells || [])
      if (dr.k === 'deep') return deepPic(0, 0)
      if (dr.k === 'wet') return wetPic(0, dr.cover || null, 0)
      if (dr.k === 'pot') return potPic(0, 0, null)
      if (dr.k === 'potflower') { const fs = sprite(d, 'tile.' + dr.n, false); return fs ? `<g transform="translate(-3 -10) scale(.375)">${K.use(fs.href)}</g>` : '' }
      // his path's block, a fence post (its rails to the posts beside it), his signal fire (the hay bale is a
      // tile), a torch, his lantern, his painting, the light round them at night, the zombie's death puff
      if (six6Pics) {
        const X = six6Pics
        if (dr.k === 'path') return X.pathPic(0).replace(`y="${gy + 0.5}"`, 'y=".5"')
        // (a post is drawn where it stands, so its planks' texels are the world's own: fn places it at 0, 0)
        if (dr.k === 'post') return X.postPic(dr.x || 0, !!dr.rail, !!dr.railL)
        if (dr.k === 'signal') return campfirePic(0, 0, true)
        if (dr.k === 'torch') return X.torchPic(0, 0, !!dr.wall)
        if (dr.k === 'lantern') return `<g transform="translate(0 ${B - gy})">${X.lanternPic(0)}</g>`
        if (dr.k === 'painting') return X.paintPic(0, 0, dr.v || 'kebab')
        if (dr.k === 'glow') return sky && sky.S && (1 - sky.S.b) * 0.6 > 0.02 ? X.glowPic(0, 0, dr.r || 16) : ''
      }
      if (dr.k === 'poof') {
        // (the zombie's death puff: the game's poof particles, the page's eight, spreading and fading over 0.9 s; one group on
        // one shared one-shot)
        const pf = sprite(d, 'ent.poof', false), one = pf ? (x, y) => `<g transform="translate(${x - 1.5} ${y - 1.5}) scale(.375)">${K.use(pf.href)}</g>` : (x, y) => `<rect x="${x - 1}" y="${y - 1}" width="2" height="2" fill="#F2F2F2"/>`
        if (live && !faded.has('pf')) { faded.add('pf'); d.style(`@keyframes ${P}-pf{0%{transform:translate(0,1px) scale(.4);opacity:1}100%{transform:translate(0,-4px) scale(1.5);opacity:0}}`) }
        const puffs = [[-3, 0], [3, 0], [0, -3], [-2, 2], [2, 2], [0, 1], [-4, -2], [4, -2]].map(([x, y]) => one(x, y)).join('')
        return live && Number.isFinite(dr.at) ? `<g class="${P}-m" style="animation:${P}-pf .9s ease-out ${((dr.at - now) / 1000).toFixed(3)}s 1 both">${puffs}</g>` : puffs
      }
      // (card 43: an experience orb, its picture by its value (the game's sheet, tinted as the compaction's
      // orbs are), its 16-texel cell drawn 0.3 blocks wide round its centre as the game's renderer draws it; it does not
      // bob. Without a pack: a small green-yellow square of the orb's own size)
      if (dr.k === 'orb') {
        const ob = sprite(d, 'ent.orb' + (dr.icon === 1 ? 1 : 0), false), z = dr.icon === 1 ? 1.5 : 1.2
        return ob ? `<g transform="translate(-1.2 -1.2) scale(.15)">${K.use(ob.href)}</g>` : `<rect x="${-z / 2}" y="${-z / 2}" width="${z}" height="${z}" fill="#C8F03C"/>`
      }
      return ''
    }
    const fade = (nm) => { if (!faded.has(nm)) { faded.add(nm); d.style(`@keyframes ${P}-${nm}{to{opacity:${nm === 'ap' ? 1 : 0}}}`) } }
    // an item lying on the ground bobs (3.14 s) and turns (6.28 s, so a flat item narrows to its edge twice): the game's
    const dropKeys = () => { if (!faded.has('db')) { faded.add('db'); d.style(`@keyframes ${P}-db{0%,100%{transform:translate(0,-.8px)}25%{transform:translate(0,-1.6px)}75%{transform:translate(0,0)}}@keyframes ${P}-dt{0%,100%{transform:scale(1,1)}50%{transform:scale(.15,1)}}`) } }
    // the cracks over a block (px), from agoMs into its break time of T s
    // (all gone once the block has broken)
    const cracksPx = (px, py, T, agoMs) => {
      if (!faded.has('k')) { faded.add('k'); crackKeys() }
      fade('dp')
      return `<g class="${P}-m" style="animation:${P}-dp .01s linear 1 both;animation-delay:${(T - agoMs / 1000).toFixed(3)}s">` + [0, 3, 6, 9].map((k, i) => { const cr = sprite(d, 'tile.destroy' + k, false); return cr ? `<g class="${P}-m" opacity="0" style="${oneShot(`${P}-k${i}`, T, agoMs)}" transform="translate(${px} ${py}) scale(.5)">${K.use(cr.href)}</g>` : '' }).join('') + '</g>'
    }
    // (the stroll's walking limbs for a visit's walks, look/world.js visitPicture: the shared loops, a
    // stride 0.55 s; the near arm half its swing when it holds something)
    const walkLimbs = (holding) => {
      key('wl'); key('wa'); key('wh')
      const per = MOVES.walk.period, half = per / 2, w = (nm, seed) => phased(`${P}-${nm}`, per, now, seed, SINE)
      return { nearLeg: { rest: 0, cls: 's', style: w('wl', 0) }, farLeg: { rest: 0, cls: 's', style: w('wl', half) }, nearArm: holding ? { rest: -18, cls: 's', style: w('wh', 0) } : { rest: 0, cls: 's', style: w('wa', 0) }, farArm: { rest: 0, cls: 's', style: w('wa', half) } }
    }
    const red0 = red
    const zombiePic = (mb, plan, v) => {
      const sim = MOBS.simMob('zombie', mb.tl, plan.ms, { start: mb.start || {} })
      const m = { live, D: plan.ms, ago: now - v.t0 }, sec = (ms) => (ms / 1000).toFixed(3)
      const fig = MOBS.mobAnim(d, P, 'zombie', sim, m, `${P}-m`, {})
      const D = plan.ms, pcz = (ms) => +Math.max(0, Math.min(100, (ms / D) * 100)).toFixed(2), red = mb.red || []
      // (one of it at every moment: its own figure hidden while the red one shows, each switch a step at its instant)
      let redStyle = '', ownStyle = ''
      if (live && red.length) {
        const nm = `${P}-zr${K.hashStr(red.join()).toString(36)}`, flip = (on) => `0%{opacity:${on ? 0 : 1}}${red.map(([a, b]) => `${pcz(a)}%{opacity:${on ? 1 : 0}}${pcz(b)}%{opacity:${on ? 0 : 1}}`).join('')}100%{opacity:${on ? 0 : 1}}`
        d.style(`@keyframes ${nm}{${flip(true)}}@keyframes ${nm}o{${flip(false)}}`)
        redStyle = ` class="${P}-m" style="animation:${nm} ${sec(D)}s step-end ${sec(-m.ago)}s 1 both"`
        ownStyle = ` class="${P}-m" style="animation:${nm}o ${sec(D)}s step-end ${sec(-m.ago)}s 1 both"`
      }
      const nowIn = (q) => now - v.t0 >= q[0] && now - v.t0 < q[1]
      const hurt = live ? `<g filter="url(${red0})" opacity="0"${redStyle}>${MOBS.mobAnim(d, P, 'zombie', sim, m, `${P}-m`, {})}</g>` : red.some(nowIn) ? `<g filter="url(${red0})">${fig}</g>` : ''
      let tip = ''
      if (mb.die) {
        const t0 = mb.die[0], sy = (u) => +(1 - 0.8 * Math.sqrt(Math.max(0, Math.min(1, u)))).toFixed(3)
        if (live) { const nm = `${P}-zd${Math.round(t0)}`; d.style(`@keyframes ${nm}{0%,${pcz(t0)}%{transform:scale(1,1)}${[0.1, 0.25, 0.5, 0.75, 1].map((u) => `${pcz(t0 + u * 675)}%{transform:scale(1,${sy(u)})}`).join('')}100%{transform:scale(1,.2)}}`); tip = ` class="${P}-m" style="transform-origin:0px ${gy}px;animation:${nm} ${sec(D)}s linear ${sec(-m.ago)}s 1 both"` }
        else if (now - v.t0 >= t0) tip = ` transform="translate(0 ${gy}) scale(1 ${sy((now - v.t0 - t0) / 675)}) translate(0 ${-gy})"`
      }
      const own = live ? `<g${ownStyle}>${fig}</g>` : red.some(nowIn) ? '' : fig
      return `<g${dim}><g${tip}>${own}${hurt}</g></g>`
    }
    // (card 41: his spyglass at the moon at night; where the moon is on its arc in his sky (look/hud.js skyLayer's
    // own: the arc over his window's width round the middle, high at midnight); its picture, the sky's)
    const spyNight = nightNow && has('spyglass') && !!sky && !!sky.S && -sky.S.c > 0.05 && !!sprite(d, 'ent.spyglassTube', false)
    const moonAt6 = () => { const S = sky.S, cx = win ? win.M : W / 2, rx = (win ? Math.min(W, WIN.view) : W) * 0.42; return [cx - S.sn * rx, Math.max(4, gy - Math.max(0, -S.c) * (gy - 8))] }
    const wk = view.week && Number(view.week.left), moonDef6 = spyNight ? K.skyBody(d, opts.moonPhase !== undefined ? (typeof opts.moonPhase === 'number' ? K.MOON_PHASES[((opts.moonPhase % 8) + 8) % 8] : opts.moonPhase) : !Number.isFinite(wk) ? 'Full' : wk >= 81 ? 'Full' : wk >= 61 ? 'WaningGibbous' : wk >= 41 ? 'ThirdQuarter' : wk >= 21 ? 'WaningCrescent' : 'New') : null
    function visits(sr, an, pc, L0, last, anS = an) {
      let out = '', outside = '', i = 0
      const tier2 = tier, Dm = Math.max(1, sr.D), segs = [], plain = [], own = [], wolfSit = []
      // each leg's stay, as an epoch time: in this lap, or (a lap that repeats) the next time it comes round
      // (the laps passed are skipped in one step, then at most a step or two by the old loop: a stroll with no
      // start of its own begins at 0, the epoch, and the old loop alone took 1970's laps one by one, about 300 ms a picture)
      const stayAt = (L) => {
        let t = L0 + L.t1
        const len = L.p1 - L.t1
        if (last && (now - t - len) / Dm > 1000) t += (Math.floor((now - t - len) / Dm) - 1) * Dm
        if (last) while (t + len <= now) t += Dm
        return t
      }
      const legs = sr.legs.map((L) => ({ L, t: stayAt(L) }))
      const cur = legs.find((x) => x.t <= now && now < x.t + (x.L.p1 - x.L.t1))
      const next = legs.filter((x) => x.t > now).sort((a, b) => a.t - b.t)[0]
      // (the budget's first step leaves the next one out: it is drawn as it begins)
      const near = new Set([cur, drop.has('next') ? null : next].filter(Boolean).map((x) => x.L))
      for (const { L, t: abs } of legs) {
        const n = `${P}-v${i++}`, a = +pc(L.t1), b = +pc(L.p1), at = (ms) => (((L.t1 + ms) / sr.D) * 100).toFixed(3)
        const vis = (inner) => { d.style(`@keyframes ${n}{0%{opacity:0}${a}%{opacity:1}${b}%,100%{opacity:0}}`); out += `<g class="${P}-w" opacity="0" style="${anS(n)}">${inner}</g>` }
        const fig = (p, f) => rigAt(steveRig(d, P, p), f)
        const swingAt = (ms) => { key('sw'); const k = `${n}s`; d.style(`@keyframes ${k}{0%,${at(ms)}%{transform:rotate(-18deg)}${MOVES.swing.keys.map((g, j) => `${at(ms + j * 50)}%{transform:rotate(${g}deg)}`).join('')}100%{transform:rotate(-18deg)}}`); return an(k) }
        const item = (name) => (K.tex('item.' + name) || K.toolRows(name) ? { kind: 'tool', href: K.item(d, name) } : pick)
        if (!near.has(L)) { plain.push([L.t1, L.p1]); continue }
        // the visit there: the hooks' (this one, or the next as his inventory will pick it), or a demo's
        const v = visitsW ? visitsW.find((q) => q && q.stop === L.act && Math.abs(q.t0 - abs) < 5) : !invW ? IDLE.demoVisit(L.act, Math.floor((abs - strollT0) / Dm), abs) : null
        // (the band draws his farm visits as his stay there, looking at his crops, which it draws as his
        // inventory has them: a visit's own figure and keyframes would cost the band its tree, its bed and its sky)
        // (and his fishing, drawn below as before, with his visit's own bite and catch)
        if (v && GENERIC.test(v.act) && v.act !== 'fish' && (!/^(swim|boat|harvest|bonewheat)$/.test(v.act) || win)) {
          const plan = IDLE.visitPlan(v, IDLE.placeOf(places, v.stop, { gy, tier, wood: kind && kind !== 'cactus' ? kind : 'oak' }))
          const pic = visitPicture(d, P, `${n}i`, plan, v, now, live, { gy, dim, tag, heldOf, thingInner, fade, dropKeys, cracks: cracksPx, crumbs: crumbsAt, shards: shardsAt, walkLimbs })
          // (the animals his visit moves, each on its own timeline over the visit's (look/idle.js plan.mobs), drawn
          // at every moment of this picture, its start held before the visit and its end after: their standing figures are
          // left out; card 33: the wolf sits from his use of it to his next)
          if (plan.mobs) for (const mb of plan.mobs) {
            // (card 43: the zombie, on its own timeline: red at each hit (the game's hurt overlay, as his own:
            // the same figure again under the red filter, shown while it is hurt), tipping over as it dies (seen side on: it
            // falls to its side, its height going as the square root of the time, over 13.5 ticks), gone in its puff)
            if (mb.kind === 'zombie') { back += zombiePic(mb, plan, v); continue }
            herdByVisit.add(mb.h)
            const sim = MOBS.simMob(mb.kind, mb.tl, plan.ms, { start: mb.start || {} })
            // (a sheep in love: two hearts over it rising and fading on a shared loop, from his feeding to the lamb, as the game's
            // heart particles)
            let extra = ''
            if (mb.hearts && live) {
              fade('ap'); fade('dp')
              if (!faded.has('ht')) { faded.add('ht'); d.style(`@keyframes ${P}-ht{0%{transform:translate(0,0);opacity:1}85%{transform:translate(0,-3.4px);opacity:1}86%,100%{transform:translate(0,-4px);opacity:0}}`) }
              const [h0, h1] = mb.hearts, at = (ms) => ((v.t0 + ms - now) / 1000).toFixed(3)
              extra = `<g class="${P}-m" opacity="0" style="animation:${P}-ap .01s linear ${at(h0)}s 1 both"><g class="${P}-m" style="animation:${P}-dp .01s linear ${at(h1)}s 1 both">` + [-1.5, 1.5].map((dx, i) => `<g transform="translate(${dx} -11)"><g class="${P}-m" style="animation:${P}-ht 1s linear ${-i * 0.5}s infinite">${thingInner({ k: 'heart' })}</g></g>`).join('') + '</g></g>'
            }
            back += `<g${dim}>${MOBS.mobAnim(d, P, mb.kind, sim, { live, D: plan.ms, ago: now - v.t0, extra }, `${P}-m`, plan.eps ? { pos: 0.6, r: 6 } : {})}</g>`
          }
          if (plan.wolf) wolfSit.push([L.t1 + plan.wolf[0], L.t1 + plan.wolf[1]])
          d.style(`@keyframes ${n}{0%{opacity:0}${a}%{opacity:1}${b}%,100%{opacity:0}}`)
          outside += `<g class="${P}-w" opacity="0" style="${anS(n)}">${pic.fig}</g>` + pic.front
          back += pic.back
          own.push([L.t1, L.p1])
          // the hotbar's frame on what he holds at each moment of it
          // (a cast rod is his fishing rod's slot)
          plan.hand.forEach(([h0, id], k) => { if (!id) return; const h1 = k + 1 < plan.hand.length ? plan.hand[k + 1][0] : L.p1 - L.t1; segs.push([+pc(Math.min(L.p1, L.t1 + h0)), +pc(Math.min(L.p1, L.t1 + h1)), id === 'fishingRodCast' ? 'fishingRod' : id]) })
          continue
        }
        const act = v && v.act === 'wait' ? 'wait' : L.act
        if (act === 'fish') {
          // the rod cast at the pond; the bobber floats, dips at a bite, he reels in: a cod flies to him. The rod is held as
          // the game holds it (handheld_rod, the arm in the ITEM pose) and the line runs from its tip to the bobber, sagging
          // as the game draws it (it came from over his head)
          // (card 21: his visit's casts, bites and catches, look/idle.js, in the window and the band alike: a
          // swing casts, the bobber is in the water with its line until he reels in (its flights out and back are left out:
          // they cost the picture more than it has), it is pulled under at a bite, a swing reels in, the catch flies to
          // him; the rod is the cast one while its line is out. None known (a demo): a bite at 7 s, a cod, the line out
          // all the stay, as before)
          const fp = v && v.act === 'fish' ? IDLE.visitPlan(v, IDLE.placeOf(places, 'fish', { gy })).fish : null
          const casts = fp ? fp.casts : [{ cast: null, land: 0, bite: 7000, reel: 7800, caught: true, id: 'cod' }]
          const hook = sprite(d, 'ent.hook', false), bx = (props.pondX + 8 - L.x1).toFixed(1)
          // (out: the bobber and the line, and the cast rod in his hand, from each landing until its reel)
          const flip = (on) => `0%{opacity:${fp ? (on ? 0 : 1) : 1}}` + (fp ? casts.map((c) => `${(+at(c.land) - 0.001).toFixed(3)}%{opacity:${on ? 0 : 1}}${at(c.land)}%{opacity:${on ? 1 : 0}}${at(c.reel + 60)}%{opacity:${on ? 1 : 0}}${(+at(c.reel + 60) + 0.001).toFixed(3)}%{opacity:${on ? 0 : 1}}`).join('') : '') + `100%{opacity:${fp ? (on ? 0 : 1) : 1}}`
          if (fp) d.style(`@keyframes ${n}o{${flip(true)}}@keyframes ${n}n{${flip(false)}}`)
          const dips = casts.filter((c) => c.bite !== null && c.bite < c.reel).map((c) => `${at(c.bite)}%{transform:translate(0,0)}${at(c.bite + 200)}%{transform:translate(0,1.5px)}${at(c.reel + 60)}%{transform:translate(0,1.5px)}${at(c.reel + 100)}%{transform:translate(0,0)}`).join('')
          d.style(`@keyframes ${n}b{0%{transform:translate(0,0)}${dips}100%{transform:translate(0,0)}}`)
          let got = ''
          casts.forEach((c, k) => {
            const nm = c.caught ? I.drawName(c.id) : null
            if (!nm) return
            d.style(`@keyframes ${n}c${k}{0%,${at(c.reel)}%{opacity:0;transform:translate(${bx}px,${gy - 2}px)}${at(c.reel + 10)}%{opacity:1}${at(c.reel + 600)}%{transform:translate(0px,${gy - 14}px);opacity:1}${at(c.reel + 700)}%,100%{opacity:0}}`)
            got += `<g class="${P}-w" opacity="0" style="${an(`${n}c${k}`)}"><g transform="scale(.4)">${K.use(K.item(d, nm))}</g></g>`
          })
          // (a swing for each cast and each reel)
          key('sw')
          const sws = casts.flatMap((c) => (c.cast != null ? [c.cast, c.reel] : [c.reel]))
          // (each swing its lift a tick and its fall over the other five, a straight line: the game's curve within 7 degrees)
          const sk = MOVES.swing.keys, up = sk.reduce((b2, g, j) => (Math.abs(g) > Math.abs(sk[b2]) ? j : b2), 0), top = sk[up]
          d.style(`@keyframes ${n}s{0%{transform:rotate(-18deg)}${sws.map((ms) => `${at(Math.max(0, ms - 1))}%{transform:rotate(${sk[0]}deg)}${at(ms + up * 50)}%{transform:rotate(${top}deg)}${at(ms + (sk.length - 1) * 50)}%{transform:rotate(${sk[sk.length - 1]}deg)}`).join('')}100%{transform:rotate(-18deg)}}`)
          const rodIn = K.tex('item.fishingRodCast') ? { kind: 'rod', href: K.item(d, 'fishingRodCast') } : item('fishingRodCast')
          const rodOut = fp && K.tex('item.fishingRod') ? { kind: 'rod', href: K.item(d, 'fishingRod') } : null
          const held = rodOut ? [{ ...rodIn, style: anS(`${n}o`) }, { ...rodOut, style: anS(`${n}n`) }] : rodIn
          const tx = ROD_TIP[0] / 2, ty = gy - 16 + ROD_TIP[1] / 2, hx = +bx, hy = gy - 1
          const line = Array.from({ length: 17 }, (_, i) => { const f = i / 16; return `${i ? 'L' : 'M'}${(hx + (tx - hx) * f).toFixed(2)} ${(hy + (ty - hy) * ((f * f + f) / 2)).toFixed(2)}` }).join('')
          const out = (inner) => (fp ? `<g class="${P}-w" opacity="0" style="${anS(`${n}o`)}">${inner}</g>` : inner)
          vis(fig({ nearArm: { rest: -18, cls: 's', style: an(`${n}s`) }, farArm: sway.far, held }, 1) +
            out(`<path d="${line}" fill="none" stroke="#000" stroke-width=".3" opacity=".8"/>` +
            (hook ? `<g class="${P}-w" style="${an(`${n}b`)}"><g transform="translate(${(+bx - 1.5).toFixed(1)} ${gy - 2}) scale(.4)">${K.use(hook.href)}</g></g>` : '')) + got)
          segs.push([a, b, 'fishingRod'])
        } else if (act === 'farm' || act === 'garden') {
          // (his farm visit is picked from what he holds, look/idle.js; a stay drawn without one, a stroll
          // whose visit is not known here, shows him looking at his crops, his pickaxe in hand: the old hoe swing at
          // growing wheat was no move of the game's)
          vis(fig({ nearArm: sway.near, farArm: sway.far, held: pick }, -1))
        } else if (act === 'archery') {
          // both arms up to the bow, level with his head; every 2.5 s an arrow flies across the band to the target
          const arrow = sprite(d, 'ent.arrow', false), dx = (props.target - L.x1).toFixed(1)
          d.style(`@keyframes ${n}a{0%{transform:translate(0px,0px);opacity:1}50%{transform:translate(calc(${dx}px * .5),-6px)}99%{transform:translate(${dx}px,0px);opacity:1}100%{transform:translate(${dx}px,0px);opacity:0}}`)
          let arrows = ''
          if (arrow) for (let k = 0; k < 3; k++) arrows += `<g class="${P}-m" opacity="0" style="animation:${n}a .7s linear infinite;animation-delay:-${((((now - L0 - L.t1 - k * 2500) / 1000) % 2.5) + 2.5) % 2.5}s"><g transform="translate(4 ${gy - 12}) scale(.5)">${K.use(arrow.href)}</g></g>`
          vis(fig({ nearArm: { rest: -90 }, farArm: { rest: -90 }, held: item('bowPull') }, 1) + arrows)
          segs.push([a, b, 'bow'])
        } else if (act === 'chop' && kind === 'cactus' && !felled) {
          // the axe at the cactus, a chop every 0.2 s (he faces it on his left)
          key('ch')
          vis(fig({ nearArm: { rest: -18, cls: 's', style: phased(`${P}-ch`, MOVES.chop.period, now, 0, 'linear') }, farArm: sway.far, held: item('axe-' + tier2) }, -1))
          segs.push([a, b, 'axe-' + tier])
        } else if (act === 'chop' || act === 'wait') {
          // nothing to do at his tree now (a sapling growing, no bone meal; or the spot bare and no sapling): he stands by it
          vis(fig({ nearArm: sway.near, farArm: sway.far, held: pick }, -1))
        } else if (act === 'look' && spyNight) {
          // card 41: at night, at a stop of his stroll with nothing to do, he holds his spyglass to his eye and looks
          // at the moon (the game: the arm follows the head, 110 degrees over it: HumanoidModel's spyglass pose); what his
          // screen shows, drawn small beside him, as the page does: the moon in the scope's round view
          const [mx, my] = moonAt6(), dx = mx - L.x1, f = dx >= 0 ? 1 : -1
          const hp = Math.round(-Math.max(0, Math.min(80, (Math.atan2(gy - 13 - my, Math.max(4, Math.abs(dx))) * 180) / Math.PI)))
          const tube = sprite(d, 'ent.spyglassTube', false)
          // (the scope's view only in the window: the band has no room over him)
          const scope = !win ? '' : `<g transform="translate(${-14 * f} ${gy - 36})"><circle r="9" fill="#05081A" stroke="#C6C6C6" stroke-width=".8"/>${moonDef6 ? `<g transform="translate(-6 -6) scale(.375)">${K.use(moonDef6)}</g>` : ''}</g>`
          vis(fig({ nearArm: { rest: MOVES.glass + hp }, farArm: sway.far, held: null, atEye: tube ? `<g transform="translate(4 3.85) scale(.625)">${K.use(tube.href)}</g>` : '', head: { style: `transform:rotate(${hp}deg)` } }, f) + scope)
          segs.push([a, b, 'spyglass'])
        } else plain.push([L.t1, L.p1])
      }
      // every other stay: he stands, arms swaying (one figure for all of them)
      if (plain.length) { d.style(stepKeys(`${P}-vp`, showIn(plain), Dm, (q) => `opacity:${q}`, true)); out += `<g class="${P}-w" opacity="0" style="${anS(`${P}-vp`)}">${jobFig}</g>` }
      return { inside: out, outside, segs, own, wolfSit }
    }
    // ---------- his tamed wolf (red collar): it follows him 0.8 s behind and sits when he stops ----------
    // (the game's own wolf model, look/mobs.js,  It follows
    // him 0.8 s behind, 11 px back (the page's: his place 0.8 s before, less 11 px), its legs and tail on the stride loop
    // as it walks; when he stops it stands by him, looking up at him (before, it sat by itself: not the game's way); it
    // sits only when he tells it to (card 33: his animals' visits). Seen going left it is its right side mirrored: its
    // own left side would cost about 4,500 more characters in every picture)
    const wolfAt = (which) => `<g transform="translate(-11 ${gy})">${MOBS.wolfFigure(d, P, `${P}-m`, now, live, 'R', which)}</g>`
    const wolfStatic = (x, f) => `<g transform="translate(${x.toFixed(1)} 0) scale(${f < 0 ? -1 : 1} 1)"${dim}>${wolfAt('stand')}</g>`
    // the wolf's own way: his steps, on the ground's top only. Where he goes down into the trench, jumps or
    // climbs, it waits where it was, on the ground; once he is back on the ground it is with him again (the game
    // teleports a wolf left behind). Never in the air, never inside a block he placed, never down in the trench.
    const wolfRest = (x) => { let c = Math.floor((x - PX) / B); while (c > GR.COL0 - 3 && GR.depthOf(zWalk, c) !== 0) c--; return PX + c * B + 12 }
    const wolfWay = (path) => { let lx = null; return path.map(([t, x, y]) => { if (Math.abs(y) < 0.5) lx = x; return [t, lx === null ? wolfRest(x) : lx, 0] }) }
    const wolfX = Math.abs(yNow) < 0.5 ? xNow : wolfRest(xNow)
    // the climbs' cracks: each staircase cell he breaks shows the game's destroy stages over its break time
    const routeCracks = (acts, t0) => { let s = ''; for (const a of acts) if (a.kind === 'dig' && Array.isArray(a.cell) && a.t1 > a.t0 && t0 + a.t1 > now) { if (!s) crackKeys(); s += cracksAt(a.cell[0], a.cell[1], (a.t1 - a.t0) / 1000, now - (t0 + a.t0)) } return s }
    // what he holds at each climb's work, for the hotbar's frame: the tool he digs with, the block he places
    const actItem = (a) => (a.kind === 'dig' ? (a.tool || 'pickaxe') + '-' + tier : a.kind === 'climb' ? pickId : a.item || 'dirt')
    if (machinePlanks) handId = plankName
    if (!hand) hand = { now: handId, tl: null }
    // whether this picture shows his stroll (until it is drawn again): the hooks count his visits' gains only then
    places.stroll = !!(strolling && !sleeper)
    // (card 40: when he will go to bed, so the band is drawn again then: hooks/inventory.ts nextWorldChange)
    if (strolling && !sleeper && nightNow && bedX !== null && now < bedT && Number.isFinite(bedT)) places.bedAt = bedT
    if (sleeper) front += sleeper
    else if (excursion) front += wolfStatic(wolfX, face) + excursion
    else if (strolling) {
      // the stroll: one lap of keyframes, phased so that it began when it did; he faces the way he walks, and stands
      // (arms swaying) at each spot. Over his dug trench the laps are worked out one by one (look/ground.js strollPlan):
      // he falls in, jumps a block up, jumps a narrow hole, climbs out by a staircase or a pillar, each block at its
      // moment; the lap that changes nothing repeats for ever (a lap before it plays once; the band is drawn again within
      // 15 s anyway)
      const sr = strollFor(walk, places, gf, strollT0)
      const li = sr.plan ? GR.lapAt(sr.plan, now - strollT0) : { lap: { D: sr.D, legs: sr.legs, path: legsPath(sr.legs), acts: [] }, t0: 0, last: true }
      const lap = li.lap, Dm = Math.max(1, lap.D), D = Dm / 1000
      const L0 = strollT0 + (sr.plan && li.last ? sr.plan.P : li.t0)
      const seed = -L0 / 1000, pc = (t) => ((t / Dm) * 100).toFixed(3)
      const an = (n, lag = 0) => (li.last ? phased(n, D, now, seed - lag) : `animation:${n} ${D.toFixed(3)}s linear 1 both;animation-delay:${(-(now - L0) / 1000 + lag).toFixed(3)}s`)
      // (every switch of a figure on or off, and of the way he faces, is a step at its moment: the game never
      // shows two of him, nor one half drawn; a linear ramp between two keyframes 0.001% apart did, for 2 ms of a lap)
      const anS = (n, lag = 0) => an(n, lag).replace(' linear ', ' step-end ')
      // his visits (the one in progress and the next, each from its own timeline; look/idle.js)
      const vz = visits(lap, an, pc, L0, li.last, anS)
      // his hand at each visit (the rod, the hoe, the bow, what an idle activity takes), the pickaxe while he walks
      // (and at his climbs' work: the shovel or pickaxe he digs a step with, the block he pillars on, the ladder)
      const acts = lap.acts || []
      const segs = [...vz.segs, ...acts.map((a) => [+pc(a.t0), +pc(a.t1), actItem(a)])].sort((a, b) => a[0] - b[0])
      const mNow = ((((now - L0) % Dm) + Dm) % Dm), pNow = (mNow / Dm) * 100, atSeg = segs.find((q) => pNow >= q[0] && pNow < q[1])
      hand = { now: atSeg ? atSeg[2] : pickId, tl: segs.length ? { D, seed, segs, pick: pickId } : null }
      if (live && !li.last) back += routeCracks(acts, L0)
      const wp = wolfWay(lap.path)
      // (where its way is his, on the ground's top, it plays his own keyframes 0.8 s later: written once)
      const sameWay = !acts.length && wp.length === lap.path.length && wp.every((q, i) => Math.abs(q[1] - lap.path[i][1]) < 0.01)
      if (!sameWay) d.style(routeKeys(`${P}-yx`, wp, Dm) + stepKeys(`${P}-yf`, facesOf(wp, []), Dm, (f) => `transform:scale(${f},1)`, true))
      const moving = minus(lap.legs.map((L) => [L.t0, L.t1]), acts.map((a) => [a.t0, a.t1]))
      const standing = minus([[0, Dm]], moving)
      d.style(routeKeys(`${P}-sx`, lap.path, Dm) + stepKeys(`${P}-sf`, facesOf(lap.path, acts), Dm, (f) => `transform:scale(${f},1)`, true) +
        stepKeys(`${P}-sv`, showIn(moving), Dm, (v) => `opacity:${v}`, true) + stepKeys(`${P}-sv0`, showIn(standing), Dm, (v) => `opacity:${v}`, true))
      const ph = (n) => an(`${P}-${n}`), phS = (n) => anS(`${P}-${n}`)
      const phW = (n) => an(`${P}-${n}`, 0.8), phWS = (n) => anS(`${P}-${n}`, 0.8)
      // (card 33: it sits from his use of it until his next, in his animals' visits; its clock runs 0.8 s behind his)
      const sitK = minus(standing, minus(standing, (vz.wolfSit || []).map(([a, b]) => [a - 800, b - 800])))
      let wStand = 'sv0', wSit = ''
      if (sitK.length) { d.style(stepKeys(`${P}-y0`, showIn(minus(standing, sitK)), Dm, (v) => `opacity:${v}`, true) + stepKeys(`${P}-ys`, showIn(sitK), Dm, (v) => `opacity:${v}`, true)); wStand = 'y0'; wSit = `<g class="${P}-w" opacity="0" style="${phWS('ys')}">${wolfAt('sit')}</g>` }
      front += `<g class="${P}-w" transform="translate(${wolfX.toFixed(1)} 0)" style="${phW(sameWay ? 'sx' : 'yx')}"><g${dim}><g class="${P}-w" style="${phWS(sameWay ? 'sf' : 'yf')}">` +
        `<g class="${P}-w" style="${phWS('sv')}">${wolfAt('walk')}</g><g class="${P}-w" opacity="0" style="${phWS(wStand)}">${wolfAt('stand')}</g>${wSit}</g></g></g>`
      // a lap that jumps or falls (over his trench) takes the parrot off his shoulder (the game's: a fall past half a block,
      // Player.removeEntitiesOnShoulder): it flies along over his head the whole lap
      const airS = !!crewOut.shoulder && airborne(lap.path), sh0 = SHOULDER
      if (airS) SHOULDER = ''
      const works = workFigs(acts, Dm, (n) => anS(n), `${P}-gs`)
      front += `<g class="${P}-w" transform="translate(${xNow.toFixed(1)} ${yNow.toFixed(1)})" style="${ph('sx')}"><g${dim}><g class="${P}-w" style="${phS('sf')}">` +
        `<g class="${P}-w" style="${phS('sv')}">${walkFig()}</g>${works}</g>${vz.inside}</g>${airS ? flyAbove() : ''}${vz.own.length ? (d.style(stepKeys(`${P}-vt`, showIn(minus([[0, Dm]], vz.own)), Dm, (q) => `opacity:${q}`, true)), `<g class="${P}-w" style="${phS('vt')}">${tag}</g>`) : tag}</g>` + vz.outside
      SHOULDER = sh0
    } else if (live && walk && now < arrive && (Math.abs(walk.x1 - walk.x0) > 0.5 || (Array.isArray(walk.path) && walk.path.length > 1))) {
      // on his way: along his route (look/ground.js: he falls into a hole, jumps a block up, jumps a narrow hole, climbs
      // out of a deep one by a staircase or a pillar, each block at its moment), then his job's move from the moment he
      // arrives
      const k = walk.W ? W / walk.W : 1, Dm = Math.max(1, arrive - walk.t0), dur = Dm / 1000, since = now - walk.t0
      const path = Array.isArray(walk.path) && walk.path.length ? walk.path.map(([t, x, y]) => [t, x * k, y]) : [[0, walk.x0 * k, 0], [Dm, walk.x1 * k, 0]]
      const acts = Array.isArray(walk.acts) ? walk.acts : []
      const moving = minus([[0, Dm]], acts.map((a) => [a.t0, a.t1]))
      const wp = wolfWay(path)
      d.style(routeKeys(`${P}-wx`, path, Dm) + stepKeys(`${P}-wf`, facesOf(path, acts), Dm, (f) => `transform:scale(${f},1)`) +
        stepKeys(`${P}-wo`, showIn(moving), Dm, (v) => `opacity:${v}`) + `@keyframes ${P}-wi{0%,99.9%{opacity:0}100%{opacity:1}}` + stepKeys(`${P}-wq`, showIn(minus([[0, Dm]], moving)), Dm, (v) => `opacity:${v}`) +
        routeKeys(`${P}-zx`, wp, Dm) + stepKeys(`${P}-zf`, facesOf(wp, []), Dm, (f) => `transform:scale(${f},1)`))
      back += routeCracks(acts, walk.t0)
      // the hotbar's frame on what he holds at each climb's work (the tool for a step, the block for a pillar), then on
      // his job's (a timeline long past his walk, so it does not come round again before the band is drawn anew)
      if (acts.length) { const Dl = dur + 600, pcl = (t) => +((t / 1000 / Dl) * 100).toFixed(3), atA = acts.find((a) => since >= a.t0 && since < a.t1); hand = { now: atA ? actItem(atA) : handId, tl: { D: Dl, seed: -walk.t0 / 1000, segs: acts.map((a) => [pcl(a.t0), pcl(a.t1), actItem(a)]), pick: handId } } }
      front += `<g class="${P}-w" transform="translate(${wolfX.toFixed(1)} 0)" style="${oneShot(`${P}-zx`, dur, since - 800)}"><g${dim}><g class="${P}-w" style="${oneShot(`${P}-zf`, dur, since - 800, 'step-end')}">` +
        `<g class="${P}-w" style="${oneShot(`${P}-wo`, dur, since - 800, 'step-end')}">${wolfAt('walk')}</g><g class="${P}-w" opacity="0" style="${oneShot(`${P}-wq`, dur, since - 800, 'step-end')}">${wolfAt('stand')}</g></g></g></g>`
      // a way that jumps or falls takes the parrot off his shoulder until he gets there: it flies along over his head
      const airW = !!crewOut.shoulder && airborne(path), sh0 = SHOULDER
      if (airW) { SHOULDER = ''; d.style(`@keyframes ${P}-wn{0%,99.9%{opacity:1}100%{opacity:0}}`) }
      const works = workFigs(acts, Dm, (n) => oneShot(n, dur, since, 'step-end'), `${P}-gw`)
      const wFig = walkFig(handId === 'spyglass' ? { kind: 'tool', href: K.item(d, 'spyglass') } : pose.held || pick)
      SHOULDER = sh0
      front += `<g class="${P}-w" transform="translate(${xNow.toFixed(1)} ${yNow.toFixed(1)})" style="${oneShot(`${P}-wx`, dur, since)}"><g${dim}>` +
        `<g class="${P}-w" style="${oneShot(`${P}-wf`, dur, since, 'step-end')}"><g class="${P}-w" style="${oneShot(`${P}-wo`, dur, since, 'step-end')}">${wFig}</g>${works}</g>` + (airW ? `<g class="${P}-w" style="${oneShot(`${P}-wn`, dur, since, 'step-end')}">${flyAbove()}</g>` : '') +
        `<g class="${P}-w" opacity="0" style="${oneShot(`${P}-wi`, dur, since, 'step-end')}">${dropWrap(jobFig)}${hurtFlash}</g></g>${tag}</g>`
    } else {
      front += wolfStatic(wolfX, Math.abs(yNow) < 0.5 ? face : 1) + `<g transform="translate(${xNow.toFixed(1)} ${yNow.toFixed(1)})"${red3 || dim}>${dropWrap(jobFig)}${hurtFlash}${tag}</g>`
    }
    // ---------- his animals, standing on their ground (cards 27 to 31) ----------
    // each at its spot, its head looking about (MOBS.herdFigure: the game's model, as the page draws it); a sheep as his
    // inventory has it (white, dyed, shorn; a lamb until 20 minutes after its birth); a shorn sheep eating grass when its
    // wool comes back (the grass under it dirt for a while); the eggs his chickens laid, lying by them until he passes or
    // they are gone (5 minutes). An animal a visit of this picture moves is drawn by that visit (herdByVisit).
    // (the holidays: the snow he took off his animals' ground, plain grass until it lies again; his snow golem, which walks
    // about in front of his house: from its left end to the block before his composter)
    if (win && invW && invW.snow) {
      if (winter && topT === 'grassSide') { const bare = IDLE.snowGone(invW.snow, now).map(([c]) => blk(win.pen[0] + c * B, gy, topT)).join(''); back = back.slice(0, groundEnd) + bare + back.slice(groundEnd) }
      if (six6 && Number.isFinite(invW.snow.g)) back += `<g${dim}>${golemPic(d, IDLE.golemWalk(vw.seed || 'hungerbar', IDLE.golemCell(six6) + B / 2, win.home.house[0] + B, win.home.compost[0] - B), now - invW.snow.g, gy, now, live, { routeKeys, stepKeys, phased })}</g>`
    }
    if (places.spots && places.spots.herd) back += herdPic()
    /** His animals' picture. */
    function herdPic() {
    const sp = places.spots, list = sp.herd, seed = (invW && invW.herd && invW.herd.seed) || vw.seed || 'hungerbar', st = IDLE.herdState(invW, list, sp.lamb, sp.chicks)
    const grass = /^grass/.test(topT) && topT !== 'grassSnow'
    let out = ''
    const cls = `${P}-m`
    st.forEach((a, j) => {
      if (herdByVisit.has(j)) return
      void a.j
      const face = a.f < 0 ? 'L' : 'R'
      // (card 31: a chick from his eggs, the game's baby chicken, until 20 minutes after it hatched)
      const chick = a.k === 'chicken' && a.b > 0 && now < a.b + IDLE.GROW_MS
      if (a.k !== 'sheep') { out += `<g${dim}>${MOBS.herdFigure(d, P, cls, chick ? 'chick' : a.k, a.x, gy, face, {}, now, live, j * 3.7)}</g>`; return }
      const lamb = a.b > 0 && now < a.b + IDLE.GROW_MS, kind = lamb ? 'lamb' : 'sheep'
      const re = a.sh > 0 && grass ? IDLE.regrowAt(seed, a.j, a.sh) : null
      const shorn = a.sh > 0 && (re === null || now < re)
      const coat = (c) => (c ? 'shorn' + a.c[0].toUpperCase() + a.c.slice(1) : a.c)
      // (its eating: the head down to the grass over 40 ticks; the wool back at its end, the block dirt from then)
      if (re !== null && live && now >= re - IDLE.EAT_MS - 1000 && now < re + 500 && kind === 'sheep') {
        const t0 = re - IDLE.EAT_MS - 1000, tl = IDLE.timeline([{ idle: 1000 }, { idle: IDLE.EAT_MS, eat: true }, { idle: 600, coat: coat(false) }], { x: a.x, y: gy, face: a.f })
        const sim = MOBS.simMob(kind, tl, tl.D, { start: { coat: coat(true) } })
        out += `<g${dim}>${MOBS.mobAnim(d, P, kind, sim, { live: true, D: tl.D, ago: now - t0 }, cls)}</g>`
      } else out += `<g${dim}>${MOBS.herdFigure(d, P, cls, kind, a.x, gy, face, { coat: coat(shorn) }, now, live, j * 3.7)}</g>`
      if (re !== null && now < IDLE.coverGrass(Math.floor(a.x / B), re) && re - now < 130_000) {
        const cx = Math.floor(a.x / B) * B, back0 = IDLE.coverGrass(Math.floor(a.x / B), re)
        fade('ap'); fade('dp')
        out += `<g class="${P}-m"${now < re ? ' opacity="0"' : ''} style="animation:${P}-ap .01s linear ${((re - now) / 1000).toFixed(3)}s 1 both"><g class="${P}-m" style="animation:${P}-dp .01s linear ${((back0 - now) / 1000).toFixed(3)}s 1 both">${blk(cx, gy, underT === 'dirt' ? 'dirt' : underT)}</g></g>`
      }
    })
    // the eggs: from each laying until he passes within reach (look/walk.js passBy, as the hooks count them) or 5 minutes
    // (a chicken grown from his chick lays from then: look/idle.js layersOf, as the hooks count them)
    if (live && I.drawName('egg')) {
      IDLE.layersOf(invW, list, sp.lamb, sp.chicks).forEach((a) => {
        for (const T of IDLE.eggLays(seed, a.j, Math.max(now - IDLE.DESPAWN_MS, a.from), now + 130_000)) {
          const ex = a.x - a.f * 2, tp = passBy(walk, strollFrom, places, gf, ex, T + 500, T + IDLE.DESPAWN_MS)
          const gone = tp !== null ? tp : T + IDLE.DESPAWN_MS
          if (gone <= now) continue
          fade('ap'); fade('dp'); dropKeys()
          out += `<g class="${P}-m"${now < T ? ' opacity="0"' : ''} style="animation:${P}-ap .01s linear ${((T - now) / 1000).toFixed(3)}s 1 both"><g class="${P}-m" style="animation:${P}-dp .01s linear ${((gone - now) / 1000).toFixed(3)}s 1 both">` +
            `<g transform="translate(${f2(ex)} ${gy - 3.2})"><g class="${P}-m" style="animation:${P}-db 3.14s ${SINE} infinite;animation-delay:${((T - now) / 1000).toFixed(3)}s"><g transform="translate(-1.5 -1.5) scale(.1875)">${K.use(K.item(d, I.drawName('egg')))}</g></g></g></g></g>`
        }
      })
    }
    return out
  }
  }
  if (sx !== null && !jointed) {
    const feet = gy, held = 'pickaxe-' + ((view.model && view.model.tier) || 'stone')
    const side = sprite(d, 'ent.steveSide'), armS = sprite(d, 'ent.steveArm')
    const red = d.add('hurtf', (id) => `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feFlood flood-color="#FF0000" flood-opacity=".4"/><feComposite in2="SourceAlpha" operator="in"/><feComposite in2="SourceGraphic" operator="over"/></filter>`)
    // the arm hangs from the shoulder (4, 9); deg turns it there. anim: the swing, played once from where it is now
    const arm = (deg, anim = '') => `<g transform="translate(4 9)"><g${deg ? ` transform="rotate(${deg})"` : ''}${anim}><g transform="translate(-2 -1)">${K.use(armS.href)}<g transform="translate(2 11) rotate(45) translate(-3 -13)">${K.use(K.item(d, held))}</g></g></g></g>`
    let body
    if (act === 'look') body = K.use(sprite(d, 'ent.steveFront').href) // he turns to face you: the inventory doll's pose
    else {
      // Still: the first swing loop and
      // idle sway did not move like the game. He stands holding the model's pickaxe, whatever Claude does; hurt keeps its tint.
      const a = arm(act === 'hurt' ? 15 : 0)
      body = `<g transform="translate(4 0)">${K.use(side.href)}${a}</g>`
    }
    // hurt: the game's red tint. Moving: one flash (0.5 s) over him, then gone; Still: the tint holds while the act does
    front += `<g transform="translate(${sx + (act === 'hurt' ? -1 : 0)} ${feet - 16}) scale(.5)"${act === 'hurt' && !live ? ` filter="url(${red})"` : dim}>${body}</g>`
    if (act === 'hurt' && live && Number.isFinite(st.agoMs) && st.agoMs < 500) {
      d.style(`@keyframes ${P}-hu{0%,99%{opacity:1}100%{opacity:0}}`)
      front += `<g class="${P}-hu" transform="translate(${sx - 1} ${feet - 16}) scale(.5)" filter="url(${red})" opacity="0" style="animation:${P}-hu .5s 1 both;animation-delay:-${(st.agoMs / 1000).toFixed(2)}s">${body}</g>`
    }
  }
  // the name tag: the game's dark plate (black, 25%) and the name, no shadow; an operator's name in gold (a team colour)
  if (name && !jointed) {
    const x = tagLeft, y = tagY - 6
    front += `<rect x="${x - 0.5}" y="${y - 0.5}" width="${tw + 1}" height="5" fill="#000" fill-opacity=".25"/>`
    const t = (s, dx, c) => `<g transform="translate(${x + dx} ${y}) scale(.5)">${K.text(s, 0, 0, { defs: d, color: c, shadow: false })}</g>`
    front += op && wo.op === 'tag' ? t('[OP] ', 0, K.C.red) + t(name, K.textWidth('[OP] ') / 2, K.C.white) : t(name, 0, op ? K.C.gold : K.C.white)
  }

  // ---------- the creeper: a merge conflict. It stands still beside Steve ----------
  if (crX !== null) { const cr = sprite(d, 'ent.creeper'); front += `<g transform="translate(${crX} ${gy - cr.h / 2}) scale(.5)"${dim}>${K.use(cr.href)}</g>` }

  // ---------- the helpers' creatures (look/crew-look.js): drawn where he stands (or at his spot when he is not drawn) ----------
  if (!crewOut) crewOut = runCrew({ x: sx !== null ? sx + 4 : Math.max(8, Zw - 8), y: 0, f: 1 })
  SHOULDER = ''
  back += crewOut.back; front += rzFront + crewOut.front + parrotBy; mobs += crewOut.mobs

  // ---------- phantoms: one for each sign of a long session; one sign is a small dim one far off ----------
  // Their spots are kept once, in the left zone's sky: clear of the name tag at its highest, of Steve with his pickaxe
  // raised, the sign, the tree's crown, the plates and the toast. Never over the hearts: they do not move with an act.
  const signs = Array.isArray(view.moths) ? view.moths.length : 0
  if (wo.mobs && signs > 0 && !drop.has('phantoms')) {
    const fr = wo.phantom !== 'side', spr = jointedPhantom() ? { w: 26, h: 14 } : sprite(d, fr ? 'ent.phantomFront' : 'ent.phantomSide')
    const keepOut = [hint, crownBox, ...(lanes.avoid || [])].filter(Boolean)
    if (name) keepOut.push({ x: tagLeft - 1.5, y: tagYTop - 7.5, w: tw + 3, h: 7 })
    if (sx !== null) keepOut.push({ x: sx - 1, y: gy - 24, w: 15, h: 24 })
    if (signX !== null) keepOut.push({ x: signX - 1, y: gy - 8 - signH, w: signW + 2, h: 8 + signH })
    const want = signs === 1 ? 1 : Math.min(4, signs)
    // big ones at full size when they fit, else a little smaller, so that many fly
    const sizes = signs === 1 ? [0.25] : [0.5, 0.375, 0.3]
    let best = []
    for (const sc of sizes) {
      const pw = spr.w * sc, ph = spr.h * sc, slots = []
      for (let y = (win ? win.skyTop : 0) + 1; y + ph <= gy - 10 && slots.length < want; y += ph + 1) for (let x = 1; x + pw <= Zw - 1 && slots.length < want; x += pw + 2) {
        const box = { x, y, w: pw, h: ph }
        if (!keepOut.some((o) => overlaps(box, o))) slots.push([x, y, sc])
      }
      if (slots.length > best.length) best = slots
      if (best.length >= want) break
    }
    if (jointedPhantom()) {
      // They fly : a long loop high over the player, seen edge-on. Across the sky side
      // on, then its back as it turns away at the far end, smaller on the way back (mirrored), then its face and eyes as
      // it turns towards you. A phantom never hovers. 14 s a lap, each on its own beat. Still: each where it is now.
      const LAP = 14 * slow, sc0 = signs === 1 ? 0.25 : 0.5
      // across the whole band's sky, behind the HUD where it stands
      // (in the window: across the near ground's sky, which every window shows most of)
      const xa = win ? win.near[0] + 8 : 8, xb = Math.max(xa + 16, (win ? win.near[1] : W) - 20), run = xb - xa
      // (in the window, the band's sky over the ground: never up by the window's top)
      const yTop = (win ? win.skyTop : 0) + 3, yLow = Math.max(yTop, (name ? tagYTop - 10 : gy - 28))
      const at = (p) => (p < 0.5 ? p * 2 : (1 - p) * 2) // 0 at the near end, 1 at the far end
      const cosEase = (u) => (1 - Math.cos(Math.PI * u)) / 2
      const pc = (s) => +((s / 14) * 100).toFixed(2) // a moment of the 14 s lap, as a percent
      if (live) {
        d.style(phantomKeys(P))
        d.style(`@keyframes ${P}-lx{0%,100%{transform:translate(0px,0)}50%{transform:translate(${run}px,0)}}` +
          `@keyframes ${P}-ls{0%,50%,100%{transform:scale(.87)}25%{transform:scale(1)}75%{transform:scale(.75)}}` +
          `@keyframes ${P}-vn{0%,${pc(0.6) - 0.01}%{opacity:0}${pc(0.6)}%,${pc(6.4) - 0.01}%{opacity:1}${pc(6.4)}%,100%{opacity:0}}` +
          `@keyframes ${P}-vb{0%,${pc(6.4) - 0.01}%{opacity:0}${pc(6.4)}%,${pc(7.6) - 0.01}%{opacity:1}${pc(7.6)}%,100%{opacity:0}}` +
          `@keyframes ${P}-vf{0%,${pc(7.6) - 0.01}%{opacity:0}${pc(7.6)}%,${pc(13.4) - 0.01}%{opacity:1}${pc(13.4)}%,100%{opacity:0}}` +
          `@keyframes ${P}-vt{0%,${pc(0.6) - 0.01}%{opacity:1}${pc(0.6)}%,${pc(13.4) - 0.01}%{opacity:0}${pc(13.4)}%,100%{opacity:1}}`)
      }
      // Each wing beat is drawn once in the picture's defs and reused (two beats, half a beat apart, so they do not flap
      // as one); each phantom carries only its flight and its four views, as short classes.
      const beats = 1, rig = [] // one beat for all (each extra beat costs about 2,000 characters)
      for (let v = 0; v < beats; v++) {
        const tag = String(v)
        if (live) d.style(phantomBeatCss(P, tag, now, v * 1.21 * slow, slow))
        rig.push({
          side: d.add('phs' + tag, (id) => `<g id="${id}">${phantomSideRig(d, P, tag, live)}</g>`),
          back: d.add('phb' + tag, (id) => `<g id="${id}">${phantomEndRig(d, P, tag, live, false)}</g>`),
          face: d.add('phf' + tag, (id) => `<g id="${id}">${phantomEndRig(d, P, tag, live, true)}</g>`),
        })
      }
      for (let i = 0; i < want; i++) {
        const seed = i * 5.3, y = Math.min(yLow, yTop + i * 7) + 4 * sc0 * 2, r = rig[i % beats]
        const p = ((((now / 1000) + seed) % LAP) + LAP) % LAP / LAP
        const dim = signs === 1 ? ' opacity=".55"' : ''
        const mirrored = K.use(r.side, 0, 0, 'transform="scale(-1 1)"')
        if (!live) {
          // where it is now, in the view it shows there
          const s = p * 14, x = xa + run * cosEase(at(p)), k = s < 7 ? 0.87 + 0.13 * Math.sin(Math.PI * (s / 7)) : 0.87 - 0.12 * Math.sin(Math.PI * ((s - 7) / 7))
          const v = s >= 0.6 && s < 6.4 ? K.use(r.side) : s >= 6.4 && s < 7.6 ? K.use(r.back) : s >= 7.6 && s < 13.4 ? mirrored : K.use(r.face)
          mobs += `<g transform="translate(${x.toFixed(1)} ${y}) scale(${(sc0 * k).toFixed(3)})"${dim}>${v}</g>`
          continue
        }
        d.style(['lx', 'ls', 'vn', 'vb', 'vf', 'vt'].map((n) => `.${P}-${n}${i}{${phased(`${P}-${n}`, LAP, now, seed, n === 'lx' || n === 'ls' ? SINE : 'linear')}}`).join(''))
        const v = (n, inner) => `<g class="${P}-${n}${i}" opacity="0">${inner}</g>`
        // the dive: down to his head in about 0.2 s (it flies 20 blocks a second), a bite, then a slower climb back
        let dive = '<g>'
        if (i === 0 && phantomDive && Math.abs(phantomDive.LAP - LAP) < 0.01) {
          const dy = Math.max(0, phantomDive.headY - y), pc2 = (t) => (((t % LAP) + LAP) % LAP / LAP * 100).toFixed(3), t = phantomDive.t
          d.style(`@keyframes ${P}-dv{0%,${pc2(t - 0.25)}%{transform:translate(0,0)}${pc2(t)}%{transform:translate(0,${dy.toFixed(1)}px)}${pc2(t + 0.15)}%{transform:translate(0,${dy.toFixed(1)}px)}${pc2(t + 1.2)}%,100%{transform:translate(0,0)}}`)
          dive = `<g class="${P}-dv0" style="${phased(`${P}-dv`, LAP, now, seed)}">`
        }
        mobs += `<g transform="translate(${xa} ${y})"${dim}><g class="${P}-lx${i}"><g class="${P}-ls${i}">${dive}<g transform="scale(${sc0})">` +
          v('vn', K.use(r.side)) + v('vb', K.use(r.back)) + v('vf', mirrored) + v('vt', K.use(r.face)) + '</g></g></g></g></g>'
      }
    } else {
      // an old pack without the jointed phantom: its whole picture, still
      for (const [x, y, sc] of best) mobs += `<g transform="translate(${x} ${y}) scale(${sc})"${signs === 1 ? ' opacity=".55"' : ''}>${K.use(spr.href)}</g>`
    }
  }

  // ---------- the right zone: the terrain (the last two hours of git), clear of the status effects ----------
  // A column is never cut short: where an effect hangs over the zone, only the newest columns that fit beside it at
  // their full height are drawn (a flat column would say "no diff", which is not true).
  let terrain = null
  if (wo.terrain && g && Array.isArray(g.hist) && g.hist.some((b) => Array.isArray(b) && (b[0] > 0 || b[3])) && !drop.has('terrain')) {
    const x0 = terrainX
    // gold only where he placed a gold block he had (his inventory's crowned quarters; a demo crowns every commit)
    const crowned = invW && Array.isArray(invW.crowned) ? new Set(invW.crowned) : null
    const all = g.hist.slice(-8).map((b, j, arr) => { const q = qNow - (arr.length - 1 - j); return terrainColumn(b, q === placing ? false : !crowned || crowned.has(q)) })
    const top = (c) => (c ? (c.h === 0 ? (c.top === 'goldBlock' ? 1 : 0) : c.h) : 0)
    const tall = Math.max(0, ...all.map(top))
    // the right edge: the first effect (or toast) a column of the tallest height would reach
    const reach = gy - tall * B - 2
    const blockers = [...(lanes.fx || []), ...(hint ? [hint] : [])].filter((f) => f.y + f.h > reach && f.x + f.w > x0)
    const xEnd = Math.min(W - 1, ...blockers.map((f) => f.x - 1))
    const n = Math.max(0, Math.min(all.length, Math.floor((xEnd - x0) / B)))
    const cols = []
    let ter = '', gold = '', lids = ''
    all.slice(all.length - n).forEach((c, i) => {
      if (!c) return
      const x = x0 + i * B, h = c.h
      cols.push(c)
      // the top face, seen a little from above, in the block's top colour, so a grass column reads green and a commit gold
      const LID = { grassSide: ['#91BD59', '#6E9440'], stone: ['#8C8C8C', '#6A6A6A'], goldBlock: ['#FFF38A', '#F5CC27'], dirt: ['#9A6E4C', '#7A5236'] }
      const lid = (nm, yy) => { const [c1, c2] = LID[nm] || LID.dirt; lids += `<rect x="${x}" y="${yy}" width="${B}" height="1.5" fill="${c1}"/><rect x="${x}" y="${yy + 1.5}" width="${B}" height=".5" fill="${c2}"/>` }
      // the ground row is the readout's row: it stays the dim backdrop (bare dirt for a quiet quarter); a commit with no
      // lines is one gold block placed on the ground, never a bright block behind the branch's words
      back += blk(x, gy, 'dirt') // grass under a block turns to dirt, as in the game
      if (h === 0 && c.top !== 'goldBlock') return
      if (h === 0) { gold += blk(x, gy - B, 'goldBlock', B, B, 1); lid('goldBlock', gy - B - 2); return }
      for (let j = 0; j < h; j++) { const tp = j === h - 1; if (tp && c.top === 'goldBlock') gold += blk(x, gy - (j + 1) * B, 'goldBlock', B, B, 1); else ter += blk(x, gy - (j + 1) * B, tp ? c.top : c.fill) }
      lid(c.top, gy - h * B - 2)
    })
    back += (ter ? `<g style="filter:brightness(${lift})">${ter}</g>` : '') + gold + lids
    if (n > 0) terrain = { x: x0, y: gy - 4 * B - 2, w: n * B, h: 4 * B + 2, cols, span: n }
  }

  // ---------- night: the blocks darken with the sky (the game's sky light) ----------
  const night = sky && sky.S ? Math.max(0, Math.min(0.6, (1 - sky.S.b) * 0.6)) : 0
  const veil = night > 0.02 ? `<rect width="${W}" height="${H}" fill="#000" fill-opacity="${night.toFixed(2)}" style="mix-blend-mode:multiply"/>` : ''
  // (the window's: where its creatures and the joke machine stand, for the checks)
  const crewAt = win ? { lane: spots.lane, hives: spots.hives, villagers: spots.villagers, machine: machineAt } : null
  // (a firework's sparks light themselves, as the game's: over the night's veil, behind him and his creatures)
  return { svg: back + veil + (ctx.fw || '') + (night > 0.02 ? lights6 : '') + front + mobs, terrain, spawn, places, hand, crewAt }
}
