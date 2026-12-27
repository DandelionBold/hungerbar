// the game's mobs in Steve's world (his sheep, cow, chickens, the lamb, his tame wolf, the helpers' bees),
// as the game draws them. Each mob is the
// game's own model: its boxes (size and texture origin), their pivots and rest turns, from the Java model classes; each
// box's side face is cut from his game's own 26.3 entity texture (names.mjs 'ent.m*': the whole texture, cut here as the
// page cuts it). Seen from the side like Steve: each part is a <g> that turns only at its joint; far parts behind the
// body, near parts in front (sorted by how near each box is, as the page does). Moves use the model code's own numbers
// (mobPose) and the game's walk (simMob: the limb swing follows how far it moved each tick, closing 40% of the gap a tick;
// a baby's legs run three times as fast; the look turns the head up to 40 degrees of pitch and 10 of yaw a tick).
//
// The page draws on canvas-like SVG with a keyframe a tick; the world draws CSS keyframes, so every motion is sampled a
// tick and only the samples that bend the line are kept (world.js keep). Pure ES module; nothing here reads state.
// Without a pack each face is a flat colour of the same box (the mod's own drawing, same parts).
import * as K from './kit.js'

export const B = 8, TICK = 50
/** Screen (GUI) px per model px: 16 model px = a block = 8 px. The rig itself is drawn in model px, scaled once. */
export const MS = 0.5
const RAD = 180 / Math.PI
const r2 = (v) => Math.round(v * 100) / 100

// the game's wool tints (Sheep.getColor: white 0xE6E6E6; any other dye 0.75 x its colour: red 0xB02E26 -> 0x84221C, pink
// 0xF38BAA -> 0xB6687F); the wolf's collar is the dye's own colour (red until dyed). names.mjs bakes them in at import.
export const WOOL = { white: '#E6E6E6', red: '#84221C', pink: '#B6687F' }
/** The pack's names of the mob textures (names.mjs). */
export const MOB_TEX = {
  cow: 'ent.mCow', chicken: 'ent.mChicken', sheep: 'ent.mSheep', lamb: 'ent.mLamb', wolf: 'ent.mWolf', collar: 'ent.mCollar', bee: 'ent.mBee', beeNectar: 'ent.mBeeNectar',
  woolwhite: 'ent.mWoolW', woolred: 'ent.mWoolR', woolpink: 'ent.mWoolP', underwhite: 'ent.mUnderW', underred: 'ent.mUnderR', underpink: 'ent.mUnderP',
  lambWoolwhite: 'ent.mLambWoolW', lambWoolred: 'ent.mLambWoolR', lambWoolpink: 'ent.mLambWoolP',
  // (card 31: the chick)
  chick: 'ent.mChick',
}

/** movement_speed attribute -> blocks a tick when it walks (a mob's forward input is its speed, so it accelerates by
 *  speed squared; ground drag 0.546) [likely: worked from the movement code; the player's 0.1 gives the known 4.317 b/s]. */
export const mobStep = (attr, mod = 1) => (0.98 * (attr * mod) ** 2) / 0.454
/** The same in GUI px a ms. */
export const mobPxMs = (attr, mod = 1) => (mobStep(attr, mod) * B) / TICK

/** A box: texture origin uv, min corner o, size s [w, h, d] (part-local, model px, y down), m mirrored, g grown by. */
const bx = (uv, o, s, x = {}) => ({ uv, o, s, ...x })
const leg4 = (uv, o, s, pts, mirrorLeft, extra = {}) => ['rh', 'lh', 'rf', 'lf'].map((n, i) => ({ n, p: pts[i], leg: n, boxes: [bx(Array.isArray(uv[0]) ? uv[i] : uv, o, s, { m: mirrorLeft && n[0] === 'l' })], ...extra }))
const T = MOB_TEX

/** The models (the page's MODELS, its texture names the pack's). */
export const MODELS = {
  // CowModel since 1.21.5 (the temperate cow, texture 64 x 64): snout box (1, 33), horns (22, 0); left legs mirrored
  cow: { tex: T.cow, attr: 0.2, parts: [
    { n: 'head', p: [0, 4, -8], look: true, boxes: [bx([0, 0], [-4, -4, -6], [8, 8, 6]), bx([1, 33], [-3, 1, -7], [6, 3, 1]), bx([22, 0], [-5, -5, -5], [1, 3, 1]), bx([22, 0], [4, -5, -5], [1, 3, 1])] },
    { n: 'body', p: [0, 5, 2], rx: 90, boxes: [bx([18, 4], [-6, -10, -7], [12, 18, 10]), bx([52, 0], [-2, 2, -8], [4, 6, 1])] },
    ...leg4([0, 16], [-2, 0, -2], [4, 12, 4], [[-4, 12, 7], [4, 12, 7], [-4, 12, -5], [4, 12, -5]], true),
  ] },
  // SheepModel (QuadrupedModel, 64 x 32) and SheepFurModel (wool head 6x6x6 +0.6, body +1.75, legs 4x6x4 +0.5)
  sheep: { tex: T.sheep, attr: 0.23, parts: [
    { n: 'head', p: [0, 6, -8], look: true, boxes: [bx([0, 0], [-3, -4, -6], [6, 6, 8])] },
    { n: 'body', p: [0, 5, 2], rx: 90, boxes: [bx([28, 8], [-4, -10, -7], [8, 16, 6])] },
    ...leg4([0, 16], [-2, 0, -2], [4, 12, 4], [[-3, 12, 7], [3, 12, 7], [-3, 12, -5], [3, 12, -5]], false),
  ], coats: {
    // the wool layer (tinted), and the undercoat on the plain model (tinted)
    wool: (t) => [{ n: 'wHead', like: 'head', tex: t, boxes: [bx([0, 0], [-3, -4, -4], [6, 6, 6], { g: 0.6 })] }, { n: 'wBody', like: 'body', tex: t, boxes: [bx([28, 8], [-4, -10, -7], [8, 16, 6], { g: 1.75 })] },
      ...leg4([0, 16], [-2, 0, -2], [4, 6, 4], [[-3, 12, 7], [3, 12, 7], [-3, 12, -5], [3, 12, -5]], false).map((q) => ({ ...q, n: 'w' + q.n, like: q.n, tex: t, boxes: q.boxes.map((b) => ({ ...b, g: 0.5 })) }))],
    under: (t) => [{ n: 'uHead', like: 'head', tex: t, boxes: [bx([0, 0], [-3, -4, -6], [6, 6, 8])] }, { n: 'uBody', like: 'body', tex: t, boxes: [bx([28, 8], [-4, -10, -7], [8, 16, 6])] },
      ...leg4([0, 16], [-2, 0, -2], [4, 12, 4], [[-3, 12, 7], [3, 12, 7], [-3, 12, -5], [3, 12, -5]], false).map((q) => ({ ...q, n: 'u' + q.n, like: q.n, tex: t }))],
  } },
  // the 26.x baby sheep: its own model (Mojang's baby_sheep geometry, the same boxes as sheep_baby.png): head 5x5x5,
  // body 6x4x9 (not turned), four legs 2x5x2 each with its own texture; the baby wool on the same boxes
  lamb: { tex: T.lamb, attr: 0.23, baby: true, parts: [
    { n: 'head', p: [0, 15.5, -2.5], look: true, boxes: [bx([0, 0], [-2.5, -4.5, -3.5], [5, 5, 5])] },
    { n: 'body', p: [0, 16, 2.5], boxes: [bx([0, 10], [-3, -1, -6.5], [6, 4, 9])] },
    ...leg4([[0, 23], [24, 12], [8, 23], [24, 5]], [-1, 0, -1], [2, 5, 2], [[-1.975, 19, 3], [2.025, 19, 3], [-1.975, 19, -2], [2.025, 19, -2]], false),
  ], coats: {
    wool: (t) => [{ n: 'wHead', like: 'head', tex: t, boxes: [bx([0, 0], [-2.5, -4.5, -3.5], [5, 5, 5], { g: 0.2 })] }, { n: 'wBody', like: 'body', tex: t, boxes: [bx([0, 10], [-3, -1, -6.5], [6, 4, 9], { g: 0.2 })] },
      ...leg4([[0, 23], [24, 12], [8, 23], [24, 5]], [-1, 0, -1], [2, 5, 2], [[-1.975, 19, 3], [2.025, 19, 3], [-1.975, 19, -2], [2.025, 19, -2]], false).map((q) => ({ ...q, n: 'w' + q.n, like: q.n, tex: t, boxes: q.boxes.map((b) => ({ ...b, g: 0.2 })) }))],
  } },
  // ChickenModel (the temperate chicken keeps the classic 64 x 32 model): beak and wattle turn with the head
  chicken: { tex: T.chicken, attr: 0.25, parts: [
    { n: 'head', p: [0, 15, -4], look: true, boxes: [bx([0, 0], [-2, -6, -2], [4, 6, 3]), bx([14, 0], [-2, -4, -4], [4, 2, 2]), bx([14, 4], [-1, -2, -3], [2, 2, 2])] },
    { n: 'body', p: [0, 16, 0], rx: 90, boxes: [bx([0, 9], [-3, -4, -3], [6, 8, 6])] },
    { n: 'r', p: [-2, 19, 1], leg: 'r', chickLeg: true, boxes: [bx([26, 0], [-1, 0, -3], [3, 5, 3])] },
    { n: 'l', p: [1, 19, 1], leg: 'l', chickLeg: true, boxes: [bx([26, 0], [-1, 0, -3], [3, 5, 3])] },
    { n: 'rw', p: [-4, 13, 0], wing: 'r', boxes: [bx([24, 13], [0, 0, -3], [1, 4, 6])] },
    { n: 'lw', p: [4, 13, 0], wing: 'l', boxes: [bx([24, 13], [-1, 0, -3], [1, 4, 6])] },
  ] },
  // (card 31): the 26.x baby chicken, its own model (Mojang's baby_chicken geometry, 'geometry.chicken.baby':
  // the same boxes as chicken_temperate_baby.png, 16 x 16; checked texel by texel against his 26.3 texture): one body 4 x 4 x
  // 4 with the beak (2 x 1 x 1) on its front (its eyes are on the front face only, so side on it shows none); two legs, each
  // a flat 1 x 2 plane facing forward over a flat 1 x 1 foot; two wings, flat 1 x 2 planes level at its sides. Side on the
  // flat parts are edge-on: drawn a hair off side-on, thin, as the chicken's legs are (babyLeg: the leg's front face and the
  // foot's top face; babyWing: the wing's top face). Its legs walk as the chicken's [likely: Java's model not seen]
  chick: { tex: T.chick, attr: 0.25, baby: true, parts: [
    { n: 'body', p: [0, 20.25, -1.25], boxes: [bx([0, 0], [-2, -2.25, -0.75], [4, 4, 4]), bx([10, 8], [-1, -0.25, -1.75], [2, 1, 1])] },
    { n: 'r', p: [-1, 22, 0.5], leg: 'r', babyLeg: [0, 2, 1, 0], boxes: [bx([0, 2], [-0.5, 0, 0], [1, 2, 0]), bx([0, 0], [-0.5, 2, -1], [1, 0, 1])] },
    { n: 'l', p: [1, 22, 0.5], leg: 'l', babyLeg: [2, 2, 1, 1], boxes: [bx([2, 2], [-0.5, 0, 0], [1, 2, 0]), bx([0, 1], [-0.5, 2, -1], [1, 0, 1])] },
    { n: 'rw', p: [-2, 20, 0], babyWing: [6, 8], boxes: [bx([4, 8], [-1, 0, -1], [1, 0, 2])] },
    { n: 'lw', p: [2, 20, 0], babyWing: [8, 8], boxes: [bx([6, 8], [0, 0, -1], [1, 0, 2])] },
  ] },
  // WolfModel (tame texture, 64 x 32): head with ears and snout, the body and the mane (upper body) turned 90 degrees,
  // the tail; the collar layer on the mane, tinted red
  wolf: { tex: T.wolf, attr: 0.3, parts: [
    { n: 'head', p: [-1, 13.5, -7], look: true, boxes: [bx([0, 0], [-2, -3, -2], [6, 6, 4]), bx([16, 14], [-2, -5, 0], [2, 2, 1]), bx([16, 14], [2, -5, 0], [2, 2, 1]), bx([0, 10], [-0.5, -0.001, -5], [3, 3, 4])] },
    { n: 'body', p: [0, 14, 2], rx: 90, boxes: [bx([18, 14], [-3, -2, -3], [6, 9, 6])] },
    { n: 'mane', p: [-1, 14, -3], rx: 90, boxes: [bx([21, 0], [-3, -3, -3], [8, 6, 7])] },
    { n: 'collar', like: 'mane', tex: T.collar, p: [-1, 14, -3], rx: 90, boxes: [bx([21, 0], [-3, -3, -3], [8, 6, 7], { g: 0.01 })] },
    ...leg4([0, 18], [0, 0, -1], [2, 8, 2], [[-2.5, 16, 7], [0.5, 16, 7], [-2.5, 16, -4], [0.5, 16, -4]], false),
    { n: 'tail', p: [-1, 12, 8], rx: 36, boxes: [bx([9, 18], [0, 0, -1], [2, 8, 2])] },
  ] },
  // BeeModel (64 x 64): everything hangs from the 'bone' (it bobs); the wings are flat 9 x 6 planes on top
  bee: { tex: T.bee, attr: 0.3, parts: [
    { n: 'bone', p: [0, 19, 0], boxes: [] },
    { n: 'body', parent: 'bone', p: [0, 0, 0], boxes: [bx([0, 0], [-3.5, -4, -5], [7, 7, 10]), bx([26, 7], [0, -1, 5], [0, 1, 2])] },
    { n: 'lant', parent: 'body', p: [0, -2, -5], boxes: [bx([2, 0], [1.5, -2, -3], [1, 2, 3])] },
    { n: 'rant', parent: 'body', p: [0, -2, -5], boxes: [bx([2, 3], [-2.5, -2, -3], [1, 2, 3])] },
    { n: 'rw', parent: 'bone', p: [-1.5, -4, -3], beeWing: 'r', boxes: [bx([0, 18], [-9, 0, 0], [9, 0, 6])] },
    { n: 'lw', parent: 'bone', p: [1.5, -4, -3], beeWing: 'l', boxes: [bx([0, 18], [0, 0, 0], [9, 0, 6], { m: true })] },
    { n: 'fl', parent: 'bone', p: [1.5, 3, -2], beeLeg: [26, 1], boxes: [bx([26, 1], [-5, 0, 0], [7, 2, 0])] },
    { n: 'ml', parent: 'bone', p: [1.5, 3, 0], beeLeg: [26, 3], boxes: [bx([26, 3], [-5, 0, 0], [7, 2, 0])] },
    { n: 'bl', parent: 'bone', p: [1.5, 3, 2], beeLeg: [26, 5], boxes: [bx([26, 5], [-5, 0, 0], [7, 2, 0])] },
  ] },
  // (card 43): the zombie, the game's humanoid model (HumanoidModel.createMesh, its 64 x 64 texture, as the
  // page's engine draws it): head 8 x 8 x 8, body 8 x 12 x 4, arms and legs 4 x 12 x 4 at the player's pivots; its left arm
  // and leg are the right ones mirrored (its texture has no left-limb pixels, and no outer layer)
  zombie: { tex: 'ent.mZombie', attr: 0.23, parts: [
    { n: 'body', p: [0, 0, 0], boxes: [bx([16, 16], [-4, 0, -2], [8, 12, 4])] },
    { n: 'head', p: [0, 0, 0], look: true, boxes: [bx([0, 0], [-4, -8, -4], [8, 8, 8])] },
    { n: 'ra', p: [-5, 2, 0], boxes: [bx([40, 16], [-3, -2, -2], [4, 12, 4])] },
    { n: 'la', p: [5, 2, 0], boxes: [bx([40, 16], [-1, -2, -2], [4, 12, 4], { m: true })] },
    { n: 'rl', p: [-1.9, 12, 0], boxes: [bx([0, 16], [-2, 0, -2], [4, 12, 4])] },
    { n: 'll', p: [1.9, 12, 0], boxes: [bx([0, 16], [-2, 0, -2], [4, 12, 4], { m: true })] },
  ] },
}

// ---------- drawing (in model px; the mob's root scales it by MS) ----------
/** The mod's own flat colours when the pack lacks a mob's texture: [part name -> colour], '*' for the rest. */
const OWN = {
  [T.cow]: { head: '#3B2A20', body: '#4A3426', '*': '#3B2A20' },
  [T.sheep]: { '*': '#CDB79E' }, [T.lamb]: { '*': '#D4BFA6' },
  [T.chicken]: { head: '#F2F2F2', body: '#F2F2F2', r: '#E8A33A', l: '#E8A33A', '*': '#E6E6E6' },
  [T.chick]: { body: '#FFD732', r: '#8A6234', l: '#8A6234', rw: '#ED9E0C', lw: '#ED9E0C', '*': '#FFD732' },
  [T.wolf]: { '*': '#D7CFC6' }, [T.collar]: { '*': '#B02E26' },
  [T.bee]: { body: '#E8B92B', rw: '#DCEBF5', lw: '#DCEBF5', '*': '#3A2A14' },
  'ent.mZombie': { body: '#2E8F8F', rl: '#3C3A8C', ll: '#3C3A8C', '*': '#4E7A3E' }, [T.beeNectar]: { body: '#E8B92B', rw: '#DCEBF5', lw: '#DCEBF5', '*': '#3A2A14' },
  ...Object.fromEntries(Object.entries(WOOL).flatMap(([c, hex]) => [[T['wool' + c], { '*': hex }], [T['under' + c], { '*': hex }], [T['lambWool' + c], { '*': hex }]])),
}
const ownColour = (tex, part) => { const o = OWN[tex] || {}; return o[part] || o[(part || '').replace(/^[wu]/, '')] || o['*'] || '#888888' }
/** Is a mob's texture in the pack (else the mod's own flat drawing)? */
export const hasMobTex = (tex) => !!K.tex(tex)
const mirrorRows = (c, rows) => rows.map((r) => { let o = ''; for (let i = r.length - c; i >= 0; i -= c) o += r.slice(i, i + c); return o })
/** The cut (tu, tv, tw, th) of a mob texture, defined once in the picture: { href } | { empty } | null (no pack). A cut
 *  whose pixels are another cut's mirrored (a box's left face painted as its right one, as most of the game's skins are)
 *  is drawn as that one, mirrored: the same pixels, one definition (the picture's budget is tight). */
function cutOf(d, tex, tu, tv, tw, th, twin = null) {
  const s = K.tex(tex)
  if (!s) return null
  const cache = d._mobCuts || (d._mobCuts = new Map())
  const key = `${tex}-${tu}-${tv}-${tw}-${th}`
  if (cache.has(key)) return cache.get(key)
  const c = K.texCrop(s, tu, tv, tw, th), cpp = s.cpp || 1
  let out
  if (c.rows.every((r) => !r || /^\.*$/.test(r))) out = { empty: true }
  else if (twin) {
    const t = K.texCrop(s, twin[0], twin[1], tw, th)
    const m = mirrorRows(cpp, t.rows)
    out = m.length === c.rows.length && m.every((r, i) => r === c.rows[i]) ? { ...cutOf(d, tex, twin[0], twin[1], tw, th), mirror: true } : null
  }
  if (!out) out = { href: K.texDef(d, tex, c, 'm' + key.slice(5)) }
  cache.set(key, out)
  return out
}
/** A cut drawn at (x, y, w, h) model px; flip: mirrored left to right. part: the part's name (the own colour). */
function texRect(d, tex, tu, tv, tw, th, x, y, w, h, flip, part, twin) {
  if (tw <= 0 || th <= 0 || w <= 0.001 || h <= 0.001) return ''
  const c = cutOf(d, tex, tu, tv, tw, th, twin)
  if (!c) return `<rect x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}" fill="${ownColour(tex, part)}"/>`
  if (c.empty) return ''
  const f = flip !== !!c.mirror, sx = r2(w / tw), sy = r2(h / th)
  if (!f && sx === 1 && sy === 1) return K.use(c.href, r2(x), r2(y))
  return `<use href="${c.href}" transform="matrix(${f ? -sx : sx} 0 0 ${sy} ${r2(f ? x + w : x)} ${r2(y)})"/>`
}
/** The side face of box b seen from facing R (the mob's right side, facing right) or L, in part-local model px; twin:
 *  the other side's cut (for the mirrored reuse). */
function sideFace(b, face) {
  const [u, v] = b.uv, [w, h, d] = b.s, g = b.g || 0, [, oy, oz] = b.o, right = face === 'R'
  const useRight = right ? !b.m : !!b.m
  return { tu: useRight ? u : u + d + w, tv: v + d, tw: d, th: h, flip: !!b.m, twin: [useRight ? u + d + w : u, v + d], x: right ? -(oz + d + g) : oz - g, y: oy - g, w: d + 2 * g, h: h + 2 * g }
}
/** How near box b (in a part at absolute x ax) is to the viewer: bigger is nearer. */
const nearOf = (b, ax, face) => (face === 'R' ? -(ax + b.o[0] - (b.g || 0)) : ax + b.o[0] + b.s[0] + (b.g || 0))

/** The parts a mob wears: its model's, and for a sheep or a lamb its coats' layers (coats: the coats it shows over the
 *  picture: 'white' | 'red' | 'pink' woolly, 'shornWhite' | 'shornRed' | 'shornPink' its undercoat only). Each layer part
 *  is named '<part>_<coat>' and carries layer: its coat. */
export function wornParts(kind, coats = []) {
  const md = MODELS[kind]
  const parts = md.parts.map((p) => ({ ...p }))
  if (md.coats) for (const ct of coats) {
    const shorn = /^shorn/.test(ct), col = shorn ? ct.slice(5).toLowerCase() : ct
    if (!WOOL[col]) continue
    const under = (t) => (md.coats.under ? md.coats.under(t) : [])
    const L = shorn ? under(T['under' + col]) : [...under(T['under' + col]), ...md.coats.wool(kind === 'lamb' ? T['lambWool' + col] : T['wool' + col])]
    for (const q of L) parts.push({ ...q, n: q.n + '_' + ct, layer: ct })
  }
  // a layer sits on its part's own pivot and rest turn, and a layer on the head turns toward the viewer with it
  for (const q of parts) if (q.like) { const lp = md.parts.find((p) => p.n === q.like); if (lp.look) q.look = true; if (!q.p) q.p = lp.p; if (q.rx == null) q.rx = lp.rx }
  return parts
}

/**
 * One facing's drawing of a mob (model px, its feet at 0, 0; the caller scales it by MS): each part a <g>, near parts
 * after far ones. attrs(part, face) -> the part's <g> attributes (its transform, class and style: its pose, still or
 * moving); yaw(part, i, which, face) -> the attributes of a look part's box faces turned toward the viewer ('k' back,
 * 's' side, 'f' front), or null to draw its side face alone (the head looking straight ahead). Without a pack each
 * face is a flat colour.
 */
export function mobRig(d, kind, parts, face, attrs, yaw = null, mirror = false) {
  const md = MODELS[kind]
  const byName = Object.fromEntries(parts.map((p) => [p.n, p]))
  const kids = (name) => parts.filter((p) => (p.parent || null) === name)
  const absX = (p) => p.p[0] + (p.parent ? absX(byName[p.parent]) : 0)
  const near = (p) => { const ax = absX(p); const own = p.boxes.map((b) => nearOf(b, ax, face)); const ch = kids(p.n).map(near); const all = [...own, ...ch]; return all.length ? Math.max(...all) : -99 }
  // the painter's order, as the page's: each part's boxes and its children by nearness (equal nearness keeps the parts'
  // order: the model's own, then its coats' layers over it)
  const tree = (p) => {
    const ax = absX(p), items = []
    p.boxes.forEach((b, i) => items.push({ near: nearOf(b, ax, face), box: b, i }))
    for (const c of kids(p.n)) items.push({ near: near(c), node: tree(c) })
    items.forEach((q, i) => { q.k = i })
    items.sort((x, z) => x.near - z.near || x.k - z.k)
    return { p, items }
  }
  const roots = kids(null).map((p, i) => ({ p, i, n: near(p) })).sort((x, z) => x.n - z.n || x.i - z.i).map((q) => tree(q.p))
  const order = []
  const walk = (nd) => { for (const q of nd.items) if (q.node) walk(q.node); else order.push({ p: nd.p, b: q.box, i: q.i }) }
  roots.forEach(walk)
  const seen = hidden(d, md, order, face, yaw)
  const draw = (nd) => {
    const p = nd.p, tex = p.tex || md.tex
    const inner = nd.items.map((q) => (q.node ? draw(q.node) : boxSVG(d, p, q.box, q.i, tex, face, yaw, seen.get(p.n + '/' + q.i), mirror && face === 'L'))).join('')
    if (!inner) return ''
    // (attrs may give [outer, inner] attributes: the pivot held still outside, only the turn moving inside)
    const at = attrs(p, face)
    return Array.isArray(at) ? `<g${at[0]}><g${at[1]}>${inner}</g></g>` : `<g${at}>${inner}</g>`
  }
  return roots.map(draw).join('')
}
/** What of each box's side face shows: a face is drawn without the texels that a nearer face of the same part (a
 *  sheep's wool over its undercoat over its skin, a horn behind the near one) covers with opaque texels: the same
 *  pixels on screen, fewer characters. Returns part/box -> { none } | { cut: rows, rect } | undefined (whole). */
function hidden(d, md, order, face, yaw) {
  const out = new Map()
  const multi = new Set(order.map((q) => q.p.layer).filter(Boolean)).size > 1
  const recs = []
  for (const { p, b, i } of order) {
    if (p.beeWing || p.beeLeg || p.chickLeg || p.babyLeg || p.babyWing || (p.look && yaw)) continue
    const tex = p.tex || md.tex, s = K.tex(tex)
    if (!s) continue
    const f = sideFace(b, face)
    if (f.tw <= 0 || f.th <= 0) continue
    const c = K.texCrop(s, f.tu, f.tv, f.tw, f.th), ix = K.texIndices(c)
    const op = ix.map((row) => row.map((v) => v >= 0 && (s.pal[v].length < 9 || s.pal[v].slice(7, 9) === 'ff')))
    recs.push({ key: p.n + '/' + i, grp: p.like || p.n, layer: p.layer || null, f, c, ix, op, s })
  }
  // the screen rectangle of texel (cx, cy) of record r (its cut's own columns; a mirrored face runs right to left)
  const cell = (r, cx, cy) => { const sx = r.f.w / r.f.tw, sy = r.f.h / r.f.th, col = r.f.flip ? r.f.tw - 1 - cx : cx; return [r.f.x + col * sx, r.f.y + cy * sy, r.f.x + (col + 1) * sx, r.f.y + (cy + 1) * sy] }
  const covers = (q, [x0, y0, x1, y1]) => {
    const e = 1e-6, sx = q.f.w / q.f.tw, sy = q.f.h / q.f.th
    if (x0 < q.f.x - e || y0 < q.f.y - e || x1 > q.f.x + q.f.w + e || y1 > q.f.y + q.f.h + e) return false
    const c0 = Math.floor((x0 - q.f.x) / sx + e), c1 = Math.ceil((x1 - q.f.x) / sx - e) - 1, r0 = Math.floor((y0 - q.f.y) / sy + e), r1 = Math.ceil((y1 - q.f.y) / sy - e) - 1
    for (let yy = r0; yy <= r1; yy++) for (let xx = c0; xx <= c1; xx++) { const cc = q.f.flip ? q.f.tw - 1 - xx : xx; if (!(q.op[yy] && q.op[yy][cc])) return false }
    return true
  }
  recs.forEach((r, a) => {
    // (a coat's layer hides only what is shown with it: its own layer's parts, or all when the mob wears one coat)
    const later = recs.slice(a + 1).filter((q) => q.grp === r.grp && (!q.layer || !multi || q.layer === r.layer))
    if (!later.length) return
    let any = false, vis = 0
    const keep = r.ix.map((row, cy) => row.map((v, cx) => { if (v < 0) return false; if (later.some((q) => covers(q, cell(r, cx, cy)))) { any = true; return false } vis++; return true }))
    if (!any) return
    if (!vis) { out.set(r.key, { none: true }); return }
    // the cut's texels that still show, the rest see-through, cropped to their box
    let x0 = 99, y0 = 99, x1 = -1, y1 = -1
    keep.forEach((row, cy) => row.forEach((k, cx) => { if (k) { x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy) } }))
    const cpp = r.s.cpp || 1, dot = '.'.repeat(cpp)
    const rows = r.c.rows.slice(y0, y1 + 1).map((row, j) => { let o = ''; for (let cx = x0; cx <= x1; cx++) o += keep[y0 + j][cx] ? row.slice(cx * cpp, (cx + 1) * cpp) : dot; return o })
    out.set(r.key, { sub: { w: x1 - x0 + 1, h: y1 - y0 + 1, pal: r.s.pal, cpp, rows }, cx: x0, cy: y0, key: `${r.f.tu}-${r.f.tv}-${r.f.tw}-${r.f.th}-${x0}-${y0}-${K.hashStr(rows.join('/')).toString(36)}` })
  })
  return out
}
function boxSVG(d, p, b, i, tex, face, yaw, seen, mir = false) {
  // (mir: the L facing drawn as R's mirror image: its own side's faces, placed mirrored; the bee's and chicken's flat
  // parts are the same seen from either side, so they are drawn as R's)
  const R = face === 'R' || mir
  if (p.beeWing) {
    // a flat wing seen side-on: its top face, turned so the wing's length runs along the body; the beat scales its height
    const [u, v] = b.uv, [w, , dd] = b.s
    // (p.beat: the beat's class and style, or its still scale; the page's: scale(1, sin of the beat) about the pivot)
    return `<g${p.beat || ' transform="scale(1 .45)"'}><g transform="matrix(0 1 ${R ? 1 : -1} 0 ${R ? -dd : dd} ${-w})">${texRect(d, tex, u + dd, v, w, dd, 0, 0, w, dd, false, p.n)}</g></g>`
  }
  if (p.beeLeg) {
    // a flat 7 x 2 leg plane seen edge-on: a thin dark line 2 model px long
    const [u, v] = p.beeLeg
    return texRect(d, tex, u + 3, v, 1, 2, -0.3, 0, 0.6, 2, false, p.n)
  }
  if (p.chickLeg) {
    // the leg's texture is a 1 px stripe on the box's back face and the toes on its bottom face; side-on both are nearly
    // edge-on: the stripe as a thin upright line, the toes as a thin line on the ground [likely: the look from a hair off side-on]
    const back = R ? -(b.o[2] + b.s[2]) : b.o[2] + b.s[2]
    const z0 = R ? -(b.o[2] + b.s[2]) : b.o[2]
    return texRect(d, tex, 36, 3, 1, 5, back - (R ? 0.2 : 0.8), 0, 1, 5, false, p.n) + texRect(d, tex, 32, 1, 3, 2, z0, 5 - 0.8, b.s[2], 0.8, false, p.n)
  }
  if (p.babyLeg) {
    // (the chick): its flat leg seen edge-on, a thin upright line (its front face's texels), and its flat foot
    // a thin line on the ground reaching forward (its top face's); both drawn with its first box
    if (i > 0) return ''
    const [lu, lv, fu, fv] = p.babyLeg
    return texRect(d, tex, lu, lv, 1, 2, -0.3, 0, 0.6, 2, false, p.n) + texRect(d, tex, fu, fv, 1, 1, face === 'R' ? 0 : -1, 2 - 0.6, 1, 0.6, false, p.n)
  }
  if (p.babyWing) {
    // (the chick's flat wing level at its side, edge-on: a thin line along its body, its top face's two texels front to back)
    const c = cutOf(d, tex, p.babyWing[0], p.babyWing[1], 1, 2)
    if (!c) return `<rect x="-1" y="-.3" width="2" height=".6" fill="${ownColour(tex, p.n)}"/>`
    return c.empty ? '' : `<use href="${c.href}" transform="matrix(0 .6 ${face === 'R' ? -1 : 1} 0 ${face === 'R' ? 1 : -1} -.3)"/>`
  }
  const f = sideFace(b, face)
  if (seen && seen.none) return ''
  // (placed in the face's own frame, as the page; mirrored for the L facing drawn as R's mirror image)
  const put = (x, w, flip) => (mir ? [-(x + w), !flip] : [x, flip])
  let side
  if (seen && seen.sub) {
    // (only the texels no nearer face of the part hides: hidden())
    const q = seen.sub, sx = f.w / f.tw, sy = f.h / f.th, col = f.flip ? f.tw - seen.cx - q.w : seen.cx
    const href = K.texDef(d, tex, q, 'm' + tex.slice(5) + '-' + seen.key), w = q.w * sx, [x, fl] = put(f.x + col * sx, w, f.flip), y = f.y + seen.cy * sy
    side = !fl && sx === 1 && sy === 1 ? K.use(href, r2(x), r2(y)) : `<use href="${href}" transform="matrix(${r2(fl ? -sx : sx)} 0 0 ${r2(sy)} ${r2(fl ? x + w : x)} ${r2(y)})"/>`
  } else { const [x, fl] = put(f.x, f.w, f.flip); side = texRect(d, tex, f.tu, f.tv, f.tw, f.th, x, f.y, f.w, f.h, fl, p.n, f.twin) }
  const at = p.look && yaw ? yaw(p, i, face) : null
  if (!at) return side
  // a head turns toward or away from the viewer too: its side face narrows, its front (or back) face widens
  const [u, v] = b.uv, [w, h, dd] = b.s, g = b.g || 0, [ox, oy] = b.o
  const [fx, ff] = put(ox - g, w + 2 * g, false), [kx, kf] = put(-(ox + w + g), w + 2 * g, false)
  const front = texRect(d, tex, u + dd, v + dd, w, h, fx, oy - g, w + 2 * g, h + 2 * g, ff, p.n)
  const back = texRect(d, tex, u + 2 * dd + w, v + dd, w, h, kx, oy - g, w + 2 * g, h + 2 * g, kf, p.n)
  return `<g${at.k}>${back}</g><g${at.s}>${side}</g><g${at.f}>${front}</g>`
}

// ---------- moving ----------
const tailProj = (a, b) => { // tail turned a (pitch) then b (yaw): its side-on angle and length (rigid turn, seen side-on)
  const zz = Math.sin(a) * Math.cos(b), yy = Math.cos(a)
  return { rx: Math.atan2(zz, yy), sy: Math.hypot(zz, yy) }
}
/** Each part's turn (rx, radians, the game's sign), pivot and side-on scale, for one moment s of a mob of kind: the
 *  page's mobPose (the model classes' setupAnim). s: { pos, amt, pitch, eat, sit, age, flap, flapSpeed }. */
export function mobPose(kind, s, parts = MODELS[kind].parts) {
  const P = {}
  for (const p of MODELS[kind].parts) P[p.n] = { rx: (p.rx || 0) / RAD, p: p.p.slice(), sy: 1 }
  const ph = (s.pos || 0) * 0.6662, A = 1.4 * (s.amt || 0)
  const quad = () => { const c = Math.cos(ph) * A, c2 = Math.cos(ph + Math.PI) * A; if (P.rh) { P.rh.rx = c; P.lh.rx = c2; P.rf.rx = c2; P.lf.rx = c } }
  if (P.head) P.head.rx = (s.pitch || 0) / RAD
  if (kind === 'cow' || kind === 'lamb') quad()
  if (kind === 'sheep') {
    quad()
    // the eat-grass move (SheepModel): over 40 ticks the head drops 9 px in 4 ticks, nods pi/5 + 0.22 sin(28.7 f), comes back up
    if (s.eat > 0) {
      const tk = s.eat
      const posS = tk <= 0 ? 0 : tk >= 4 && tk <= 36 ? 1 : tk < 4 ? tk / 4 : (40 - tk) / 4
      const ang = tk > 4 && tk <= 36 ? Math.PI / 5 + 0.21991149 * Math.sin(((tk - 4) / 32) * 28.7) : Math.PI / 5
      P.head.p[1] = 6 + 9 * posS; P.head.rx = ang
    }
  }
  if (kind === 'chicken') {
    P.r.rx = Math.cos(ph) * A; P.l.rx = Math.cos(ph + Math.PI) * A
    const z = (Math.sin(s.flap || 0) + 1) * (s.flapSpeed || 0) // the wings open only in the air
    P.rw.sy = Math.cos(z); P.lw.sy = Math.cos(z)
  }
  // (the chick's legs walk as the chicken's [likely]; its flat wings stay level on the ground)
  if (kind === 'chick') { P.r.rx = Math.cos(ph) * A; P.l.rx = Math.cos(ph + Math.PI) * A }
  if (kind === 'wolf') {
    quad()
    const tail = 0.55 * Math.PI // a tame wolf at full health holds its tail at 0.55 pi
    if (s.sit) {
      // WolfModel.setSittingPose
      P.mane.p = [-1, 16, -3]; P.mane.rx = (Math.PI * 2) / 5; P.body.p = [0, 18, 0]; P.body.rx = Math.PI / 4; P.tail.p = [-1, 21, 6]
      P.rh.p = [-2.5, 22.7, 2]; P.lh.p = [0.5, 22.7, 2]; P.rh.rx = P.lh.rx = (Math.PI * 3) / 2
      P.rf.p = [-2.49, 17, -4]; P.lf.p = [0.51, 17, -4]; P.rf.rx = P.lf.rx = 5.811947
      P.tail.rx = tail
    } else { const tp = tailProj(tail, Math.cos(ph) * A); P.tail.rx = tp.rx; P.tail.sy = tp.sy }
    P.collar.p = P.mane.p; P.collar.rx = P.mane.rx
  }
  if (kind === 'bee') {
    // BeeModel, flying and calm: the bone bobs (y 19 - 0.9 cos, pitch 0.1 + 0.025 pi cos, cos of age x 0.18)
    const f1 = Math.cos((s.age || 0) * 0.18)
    P.bone.p[1] = 19 - f1 * 0.9; P.bone.rx = 0.1 + f1 * Math.PI * 0.025
    P.lant.rx = P.rant.rx = f1 * Math.PI * 0.03
    P.fl.rx = -f1 * Math.PI * 0.1 + Math.PI / 8; P.ml.rx = Math.PI / 4; P.bl.rx = -f1 * Math.PI * 0.05 + Math.PI / 4
  }
  if (kind === 'zombie') {
    // HumanoidModel's walk (each leg 1.4 x its amount, cos of 0.6662 x its walk) and the zombie's arms (AnimationUtils
    // animateZombieArms: both raised to -pi/1.5 while it has a target, -pi/2.25 as it wanders; bobArms: +-0.05 rad, sin of
    // 0.067 x its age, the two arms opposite)
    P.rl.rx = Math.cos(ph) * A; P.ll.rx = Math.cos(ph + Math.PI) * A
    const up = -Math.PI / (s.calm ? 2.25 : 1.5), bob = Math.sin((s.age || 0) * 0.067) * 0.05
    P.ra.rx = up + bob; P.la.rx = up - bob
  }
  for (const p of parts) if (p.like && P[p.like]) P[p.n] = { rx: P[p.like].rx, p: P[p.like].p, sy: P[p.like].sy }
  return P
}
/** A part's transform, from its pose q, on facing face (model px; a root part's pivot is measured from the feet). */
export function partTf(p, q, face) {
  const sg = face === 'R' ? 1 : -1, root = !p.parent
  const x = r2(-sg * q.p[2]), y = r2(q.p[1] - (root ? 24 : 0)), r = r2(sg * q.rx * RAD), sy = r2(q.sy)
  return { x, y, r, sy }
}
const tfStr = (t) => `translate(${t.x} ${t.y})${t.r ? ` rotate(${t.r})` : ''}${t.sy !== 1 ? ` scale(1 ${t.sy})` : ''}`
/** The look-at for a mob that looks at a point dx px ahead and dy px up from its eyes: its head's pitch, degrees (+ down). */
export const lookPitch = (dx, dy) => r2(-Math.max(-40, Math.min(40, (Math.atan2(dy, Math.max(4, Math.abs(dx))) * 180) / Math.PI)))

/** A mob standing still, drawn at (x, y) (its feet; GUI px) facing face ('R' | 'L'), in pose s (mobPose's moment, with
 *  coat: the one it wears). extra: more attributes on its outer group. */
export function mobStill(d, kind, x, y, face, s = {}, extra = '') {
  const coats = MODELS[kind].coats ? [s.coat || 'white'] : []
  const parts = wornParts(kind, coats)
  const P = mobPose(kind, s, parts)
  const inner = mobRig(d, kind, parts, face, (p) => ` transform="${tfStr(partTf(p, P[p.n], face))}"`)
  return `<g transform="translate(${r2(x)} ${r2(y)}) scale(${MS})"${extra}>${inner}</g>`
}

// ---------- a mob's timeline, a tick at a time (the page's simMob) ----------
/**
 * The mob's state each tick of a timeline tl (look/idle.js timeline: walk, idle...; each segment may set pitch, yaw
 * (degrees, held until changed; yaw turns the head toward the viewer), eat (a sheep's 40 ticks), sit (a wolf), coat (a
 * sheep's), o (shown or not), flap): its place, its walk's amount and phase (the game's: the amount closes 40% of the gap
 * to 4 x the blocks it moved a tick; a baby's legs run three times as fast), its head (pitch up to 40 degrees a tick, yaw
 * up to 10). D: the ms to sample (N = D / TICK ticks, N + 1 samples). loop: the samples wrap round (two passes, and a walk
 * still going at the seam fits a whole number of strides), so the last equals the first. fx: per-tick overrides
 * { x(k, t), face(k, t), pitch(t, k), yaw, sit, coat, o }. start: { pitch, yaw, amt, pos, sit, coat }.
 */
export function simMob(kind, tl, D, { loop = false, fx = {}, start = {}, ageAt = 0 } = {}) {
  const md = MODELS[kind], N = Math.max(1, Math.round(D / TICK)), segs = tl.segs
  let c = { pitch: start.pitch || 0, yaw: start.yaw || 0, sit: !!start.sit, coat: start.coat || null, o: 1, eatAt: null, flap: 0 }
  for (const s of segs) { for (const k of ['pitch', 'yaw', 'sit', 'coat', 'o', 'flap']) if (k in s) c[k] = s[k]; s.c = { ...c, eatAt: s.eat ? s.t0 : null } }
  const segAt = (t) => { for (const q of segs) if (t < q.t1) return q; return segs[segs.length - 1] }
  let amt = start.amt || 0, pos = start.pos || 0, pitch = start.pitch || 0, yaw = start.yaw || 0, px = null, lastFace = null
  const out = new Array(N + 1)
  for (let pass = 0; pass < (loop ? 2 : 1); pass++) for (let k = 0; k <= (loop ? N - 1 : N); k++) {
    const t = Math.min(tl.D, (k * D) / N), st = tl.state(t), s = segAt(t)
    let x = st.x, face = st.face < 0 ? 'L' : 'R'
    if (fx.x) { x = fx.x(k, t); if (px != null && Math.abs(x - px) > 0.05) lastFace = x > px ? 'R' : 'L'; face = lastFace || face }
    if (fx.face) face = fx.face(k, t) || face
    const cc = { ...s.c }
    for (const key of ['coat', 'sit', 'pitch', 'yaw', 'o']) if (fx[key]) cc[key] = fx[key](t, k)
    const jump = px == null ? 0 : Math.abs(x - px)
    const moved = (jump / B) * (TICK / (D / N))
    px = x
    const f = D / N / TICK
    if (jump < 2 * B) amt += (Math.min(1, 4 * moved) - amt) * (1 - Math.pow(0.6, f)) // the game: speed closes 40% of the gap a tick
    pos += amt * (md.baby ? 3 : 1) * f
    pitch += Math.max(-40 * f, Math.min(40 * f, cc.pitch - pitch))
    yaw += Math.max(-10 * f, Math.min(10 * f, cc.yaw - yaw))
    const eat = cc.eatAt != null && t - cc.eatAt < 2000 ? 40 - (t - cc.eatAt) / TICK : 0
    if (pass === (loop ? 1 : 0)) out[k] = { t, x, y: st.y, face, amt, pos, pitch, yaw, eat, sit: !!cc.sit, coat: cc.coat, o: cc.o, flap: cc.flap || 0, age: ageAt + t / TICK }
  }
  if (loop) {
    // the walk must come round to where it began: if it is still walking at the loop's seam, fit a whole number of strides
    const dP = pos - out[0].pos + out[0].amt * (md.baby ? 3 : 1)
    if (out[0].amt > 0.05 && dP > 1) {
      const cyc = (2 * Math.PI) / 0.6662, n = Math.max(1, Math.round(dP / cyc)), k0 = out[0].pos
      for (const o of out) if (o) o.pos = k0 + (o.pos - k0) * ((n * cyc) / dP)
    }
    out[N] = { ...out[0], t: D }
  }
  return out
}

// ---------- drawing a mob's timeline as CSS keyframes ----------
/** The samples worth a keyframe (world.js keep): the first, the last, and any whose dropping would bend the line by
 *  more than eps. */
// (the same samples in one pass. The line from a to i + 1 keeps every sample between within eps exactly when
// its slope lies inside the window of slopes those samples allow (lo, hi: each sample narrows it as it comes), so a
// sample is checked once, not again for every later end of the line: a visit of 184 ticks took 150 to 480 ms of the app's
// runtime in world.js's own copy. Where the slope is within a hair of the window's edge, the old check decides, so no
// sample changes. world.js keep is this one.)
export function keepIx(vals, eps) {
  const n = vals.length, out = [0]
  let a = 0, lo = -Infinity, hi = Infinity
  for (let i = 1; i < n - 1; i++) {
    const dj = i - a, l = (vals[i] - vals[a] - eps) / dj, h = (vals[i] - vals[a] + eps) / dj
    if (l > lo) lo = l
    if (h < hi) hi = h
    const s = (vals[i + 1] - vals[a]) / (i + 1 - a)
    const m = 1e-9 * (1 + Math.abs(s) + Math.abs(lo) + Math.abs(hi))
    let ok
    if (s > lo + m && s < hi - m) ok = true
    else if (s < lo - m || s > hi + m) ok = false
    else {
      ok = true
      for (let j = a + 1; j <= i && ok; j++) { const u = (j - a) / (i + 1 - a); if (Math.abs(vals[j] - (vals[a] + (vals[i + 1] - vals[a]) * u)) > eps) ok = false }
    }
    if (!ok) { out.push(i); a = i; lo = -Infinity; hi = Infinity }
  }
  if (n > 1) out.push(n - 1)
  return out
}
/** The sine-shaped ease between two keyframes (world.js SINE: cubic-bezier(.37,0,.63,1)): its value at progress u. */
export const SINE = 'cubic-bezier(.37,0,.63,1)'
function sineAt(u) {
  if (u <= 0) return 0
  if (u >= 1) return 1
  // x(t) = 3(1-t)^2 t .37 + 3(1-t) t^2 .63 + t^3; y(t) the same with 0 and 1: solve x(t) = u by bisection
  let lo = 0, hi = 1, t = u
  for (let i = 0; i < 30; i++) { t = (lo + hi) / 2; const x = 3 * (1 - t) * (1 - t) * t * 0.37 + 3 * (1 - t) * t * t * 0.63 + t * t * t; if (x < u) lo = t; else hi = t }
  return 3 * (1 - t) * t * t + t * t * t
}
const SINE_T = Array.from({ length: 101 }, (_, i) => sineAt(i / 100))
const sine = (u) => { const i = Math.max(0, Math.min(99, Math.floor(u * 100))), f2 = u * 100 - i; return SINE_T[i] + (SINE_T[i + 1] - SINE_T[i]) * f2 }
/** The keyframes of channels sampled a tick, when each step between keyframes is eased the sine way (a joint's swing):
 *  at each turn of each channel (where it stops rising or falling: its peak found between the ticks, as the game draws
 *  between its ticks), then at the sample that strays most, until none strays by more than its channel's eps. chans:
 *  [[values, eps]...]. Returns [{ at (a fractional sample index), v: [value of each channel] }]: two keyframes a stride. */
function keepSine(chans) {
  const n = chans[0][0].length
  const lin = (v, p) => { const i = Math.max(0, Math.min(n - 2, Math.floor(p))); return v[i] + (v[i + 1] - v[i]) * (p - i) }
  const pts = new Map() // at -> per-channel overrides (a peak's own value)
  const add = (at, ci = -1, val = 0) => { const k = Math.round(at * 100) / 100; if (!pts.has(k)) pts.set(k, {}); if (ci >= 0) pts.get(k)[ci] = val }
  add(0); add(n - 1)
  chans.forEach(([v], ci) => {
    let dir = 0
    for (let i = 1; i < n; i++) {
      const dv = v[i] - v[i - 1], nd = Math.abs(dv) < 1e-9 ? 0 : Math.sign(dv)
      if (nd === dir) continue
      const j = i - 1
      if (dir !== 0 && nd !== 0 && j > 0) {
        // a peak or a trough at sample j: the parabola through j - 1, j, j + 1 finds it between the ticks
        const A = v[j - 1], Bv = v[j], C = v[j + 1], den = A - 2 * Bv + C
        const dl = Math.abs(den) > 1e-9 ? Math.max(-0.5, Math.min(0.5, (A - C) / (2 * den))) : 0
        add(j + dl, ci, Bv - ((A - C) * dl) / 4)
      } else add(j)
      dir = nd
    }
  })
  const val = (at, ci) => { const o = pts.get(at); return o && ci in o ? o[ci] : lin(chans[ci][0], at) }
  let kk = [...pts.keys()].sort((x, y) => x - y)
  // (two points closer than a third of a tick are one)
  kk = kk.filter((x, i) => i === 0 || i === kk.length - 1 || x - kk[i - 1] > 0.33)
  for (let guard = 0; guard < n; guard++) {
    let worst = 1, wi = -1
    for (let j = 0; j + 1 < kk.length; j++) {
      const a0 = kk[j], b0 = kk[j + 1]
      for (let i = Math.floor(a0) + 1; i < b0; i++) {
        if (i - a0 < 0.33 || b0 - i < 0.33) continue
        const u = sine((i - a0) / (b0 - a0))
        chans.forEach(([v, e], ci) => { const va = val(a0, ci), vb = val(b0, ci), err = Math.abs(va + (vb - va) * u - v[i]) / e; if (err > worst) { worst = err; wi = i } })
      }
    }
    if (wi < 0) break
    kk = [...kk, wi].sort((x, y) => x - y)
  }
  return kk.map((at) => ({ at, v: chans.map((_, ci) => val(at, ci)) }))
}
/** Keyframes registered once a picture by their content (two parts, two facings or two mobs that move alike share one
 *  rule): returns the name. */
export function keyName(d, P, body) {
  const seen = d._mobKf || (d._mobKf = new Map())
  if (seen.has(body)) return seen.get(body)
  const name = `${P}-k${K.hashStr(body).toString(36)}`
  seen.set(body, name)
  d.style(`@keyframes ${name}{${body}}`)
  return name
}
/** An element's animation as a class written once a picture (the same motion on many parts, both facings and several
 *  mobs costs one rule): ` class="<cls> <its class>"`. */
export function animClass(d, P, cls, value) {
  const seen = d._mobAn || (d._mobAn = new Map())
  if (!seen.has(value)) { const c = `${P}-a${K.hashStr(value).toString(36)}`; seen.set(value, c); d.style(`.${c}{animation:${value}}`) }
  return ` class="${cls} ${seen.get(value)}"`
}
/** How the mob's timeline plays: { loop: true, D (ms), now } a loop locked to the clock (its sample 0 at time 0, mod D);
 *  { D, ago } a one-shot that began ago ms before now, held at both ends. */
const timing = (m, name, ease = 'linear') => m.loop
  ? `${name} ${(m.D / 1000).toFixed(3)}s ${ease} -${(((m.now % m.D) + m.D) % m.D / 1000).toFixed(3)}s infinite`
  : `${name} ${(m.D / 1000).toFixed(3)}s ${ease} ${(-m.ago / 1000).toFixed(3)}s 1 both`
const pcOf = (N) => (i) => +((i / Math.max(1, N)) * 100).toFixed(N > 900 ? 3 : 2)
/** Steps of a value over the samples (an on/off switch at its moment, step-end: no two of one figure half drawn). */
function stepBody(vals, N, css) {
  const pc = pcOf(N), ch = []
  vals.forEach((v, i) => { if (!i || v !== vals[i - 1]) ch.push(i) })
  if (ch.length <= 1) return null
  return ch.map((i) => `${pc(i)}%{${css(vals[i])}}`).join('') + `100%{${css(vals[vals.length - 1])}}`
}

/**
 * A mob over its samples (simMob), drawn with keyframes: its place (GUI px, its feet), the facing it shows (R, or L as
 * R's mirror image with its own side's faces: so both facings share every joint's keyframes), each part's turn and pivot,
 * a coat's layers shown while it wears that coat, the head turned toward the viewer (yaw). m: { live, D, loop, now } or
 * { live, D, ago }; P: the picture's prefix; cls: the class the motion option stops. Not live: drawn as it is at
 * sample m.at (or the first). eps: how far keyframes may stray (model px, degrees).
 */
export function mobAnim(d, P, kind, sim, m, cls, eps = {}) {
  // (a keyframe's moment to a tenth of a per cent on a long timeline: a fifth of a tick)
  const N = sim.length - 1, pc = pcOf(N), pcA = (at) => +((at / Math.max(1, N)) * 100).toFixed(N > 180 ? 1 : 2)
  const at = Math.max(0, Math.min(N, m.at ?? (m.loop ? Math.round(((((m.now % m.D) + m.D) % m.D) / m.D) * N) : Math.round(m.ago / TICK))))
  const md = MODELS[kind]
  const coats = md.coats ? [...new Set(sim.map((s) => s.coat || 'white'))] : []
  const live = !!m.live
  const used = live ? sim : [sim[at]]
  const parts = wornParts(kind, md.coats ? (live ? coats : [sim[at].coat || 'white']) : [])
  const poses = used.map((s) => mobPose(kind, s, parts))
  // (a joint's keyframes may stray 5 degrees: a quarter of a GUI px at a sheep's foot)
  const EP = eps.pos ?? 0.3, ER = eps.r ?? 5
  const anim = (list) => (list.length ? animClass(d, P, cls, list.join(',')) : '')
  const yawOn = live && sim.some((s) => Math.abs(s.yaw) > 0.5)
  const attrs = (p) => {
    const tfs = poses.map((Q) => partTf(p, Q[p.n], 'R'))
    const t0 = tfs[0]
    const os = p.layer ? used.map((s) => ((s.coat || 'white') === p.layer ? 1 : 0)) : null
    if (!live) return ` transform="${tfStr(t0)}"`
    const list = []
    const X = tfs.map((t) => t.x), Y = tfs.map((t) => t.y), Rr = tfs.map((t) => t.r), SY = tfs.map((t) => t.sy)
    const still = (a, e) => a.every((v) => Math.abs(v - a[0]) <= e / 2)
    if (!(still(X, EP) && still(Y, EP) && still(Rr, ER) && still(SY, 0.04))) {
      // (each step eased the sine way: a leg's swing, a nod, a head going down to the grass)
      // (a pivot that stays put is held outside: its turn's keyframes are then the same for parts that swing alike, as a
      // quadruped's diagonal legs, and are written once)
      const fixedP = still(X, 0.01) && still(Y, 0.01)
      if (fixedP) {
        const kk = keepSine([[Rr, ER], [SY, 0.04]])
        const tf = ([r, sy]) => `transform:rotate(${+r.toFixed(1)}deg)${Math.abs(sy - 1) > 0.004 ? ` scale(1,${r2(sy)})` : ''}`
        list.push(timing(m, keyName(d, P, kk.map((q) => `${pcA(q.at)}%{${tf(q.v)}}`).join('')), SINE))
        const inner = `${os && !os[0] ? ' opacity="0"' : ''}${t0.r || t0.sy !== 1 ? ` transform="${tfStr({ x: 0, y: 0, ...t0, x: 0, y: 0 }).replace('translate(0 0)', '').trim()}"` : ''}`
        if (os) { const b = stepBody(os, N, (o) => `opacity:${o}`); if (b) list.push(timing(m, keyName(d, P, b), 'step-end')) }
        return [` transform="translate(${t0.x} ${t0.y})"`, inner + anim(list)]
      }
      const kk = keepSine([[X, EP], [Y, EP], [Rr, ER], [SY, 0.04]])
      const tf = ([x, y, r, sy]) => `transform:translate(${r2(x)}px,${r2(y)}px)${Math.abs(r) > 0.004 ? ` rotate(${r2(r)}deg)` : ''}${Math.abs(sy - 1) > 0.004 ? ` scale(1,${r2(sy)})` : ''}`
      list.push(timing(m, keyName(d, P, kk.map((q) => `${pcA(q.at)}%{${tf(q.v)}}`).join('')), SINE))
    }
    if (os) { const b = stepBody(os, N, (o) => `opacity:${o}`); if (b) list.push(timing(m, keyName(d, P, b), 'step-end')) }
    return ` transform="${tfStr(t0)}"${os && !os[0] ? ' opacity="0"' : ''}${anim(list)}`
  }
  // the head's faces turned toward the viewer (only when it turns its head at some moment)
  const yaw = yawOn ? (p, i, face) => {
    const b = p.boxes[i], g = b.g || 0, [ox, , oz] = b.o, [w, , dd] = b.s
    const xs = face === 'R' ? ox - g : -(ox + w + g), z0 = oz - g, z1 = oz + dd + g
    const one = (fn, o) => {
      const v = used.map((s) => { const a = (s.yaw * Math.PI) / 180; return fn(Math.sin(a), Math.cos(a)) })
      const tf = (q) => `transform:translate(${r2(q.x)}px,0px) scale(${r2(Math.max(0.001, q.sx))},1)` + (o ? `;opacity:${q.o}` : '')
      const kk = [...new Set([...keepIx(v.map((q) => q.x), EP), ...keepIx(v.map((q) => q.sx), 0.04), ...(o ? v.map((q, i) => (i && q.o !== v[i - 1].o ? [i - 1, i] : [])).flat() : [])])].sort((a, z) => a - z)
      return ` transform="translate(${r2(v[0].x)} 0) scale(${r2(Math.max(0.001, v[0].sx))} 1)"${o && !v[0].o ? ' opacity="0"' : ''}${animClass(d, P, cls, timing(m, keyName(d, P, kk.map((i) => `${pc(i)}%{${tf(v[i])}}`).join(''))))}`
    }
    return { s: one((sn, cs) => ({ x: xs * sn, sx: cs })), f: one((sn, cs) => ({ x: -z0 * cs, sx: sn, o: sn > 0.01 ? 1 : 0 }), true), k: one((sn, cs) => ({ x: -z1 * cs, sx: -sn, o: sn < -0.01 ? 1 : 0 }), true) }
  } : null
  const faces = [...new Set(used.map((s) => s.face))]
  let inner = ''
  for (const face of faces) {
    const rig = mobRig(d, kind, parts, face, attrs, yaw, true)
    const on = used.map((s) => (s.face === face ? 1 : 0)), b = faces.length > 1 ? stepBody(on, N, (o) => `opacity:${o}`) : null
    inner += `<g${face === 'L' ? ' transform="scale(-1 1)"' : ''}${b ? `${on[0] ? '' : ' opacity="0"'}${animClass(d, P, cls, timing(m, keyName(d, P, b), 'step-end'))}` : ''}>${rig}</g>`
  }
  // its place (and whether it is there at all)
  const S0 = used[0], xs = used.map((s) => s.x), ys = used.map((s) => s.y), os = used.map((s) => (s.o ? 1 : 0))
  const list = []
  if (live) {
    const kk = [...new Set([...keepIx(xs, 0.15), ...keepIx(ys, 0.15)])].sort((a, b) => a - b)
    if (kk.length > 2 || Math.abs(xs[0] - xs[N]) > 0.15 || Math.abs(ys[0] - ys[N]) > 0.15) list.push(timing(m, keyName(d, P, kk.map((i) => `${pc(i)}%{transform:translate(${r2(xs[i])}px,${r2(ys[i])}px)}`).join(''))))
    const ob = stepBody(os, N, (o) => `opacity:${o}`)
    if (ob) list.push(timing(m, keyName(d, P, ob), 'step-end'))
  }
  // (m.extra: more drawn with it, in GUI px from its feet: the hearts of a sheep in love)
  return `<g transform="translate(${r2(S0.x)} ${r2(S0.y)})"${!os[0] ? ' opacity="0"' : ''}${anim(list)}><g transform="scale(${MS})">${inner}</g>${m.extra || ''}</g>`
}

// ---------- the world's own figures ----------
/** Samples of a stride loop: a mob walking on the spot at a steady pace (its walk's amount amt), N even samples over one
 *  stride (2 pi / 0.6662 of its walk's phase); the caller moves it along. extra: more of each sample (pitch...). */
function strideSamples(kind, amt, extra = {}) {
  const N = 24, cyc = (2 * Math.PI) / 0.6662
  return Array.from({ length: N + 1 }, (_, k) => ({ t: 0, x: 0, y: 0, face: 'R', amt, pos: (k / N) * cyc, pitch: 0, yaw: 0, eat: 0, sit: false, o: 1, ...extra }))
}
/** The ms one stride takes for a mob walking at its own speed (mod x its movement attribute): its walk's amount (4 x the
 *  blocks it moves a tick, at most 1) runs its legs' phase that much a tick (a baby's three times as fast). */
export function strideOf(kind, mod = 1) {
  const md = MODELS[kind], amt = Math.min(1, 4 * mobStep(md.attr, mod))
  return { amt, ms: ((2 * Math.PI) / 0.6662 / (amt * (md.baby ? 3 : 1))) * TICK }
}
/**
 * His tame wolf as the world draws it with his stroll (the game's
 * wolf model): three figures of its own facing (face 'R' | 'L'; each its side's faces):
 * walking (legs and tail on a stride loop locked to the clock: the game's follow speed, 1.0 x its 0.3), standing, and
 * sitting (only when he tells it to: card 33). All look up at him (pitch: the page's look at his eyes from 1.4 blocks).
 * Returns { walk, stand, sit } (SVG at its feet, GUI px), or null without the wolf's texture in the pack (the mod's own
 * flat drawing then: the same parts).
 */
export const WOLF_LOOK = -34
export function wolfFigure(d, P, cls, now, live, face = 'R', which = 'stand') {
  const look = { pitch: WOLF_LOOK }
  if (which === 'walk' && live) { const st = strideOf('wolf'); return mobAnim(d, P, 'wolf', strideSamples('wolf', st.amt, look).map((q) => ({ ...q, face })), { live: true, loop: true, D: st.ms, now }, cls) }
  return mobStill(d, 'wolf', 0, 0, face, which === 'sit' ? { ...look, sit: true } : look)
}
export const wolfFigures = (d, P, cls, now, live, face = 'R') => ({ walk: wolfFigure(d, P, cls, now, live, face, 'walk'), stand: wolfFigure(d, P, cls, now, live, face, 'stand'), sit: wolfFigure(d, P, cls, now, live, face, 'sit') })
/** A bee of the helpers' hives (crew-look.js), its BeeModel: the body bobbing and nodding (cos of its age x 0.18 a tick:
 *  1.745 s), the wings beating (120.3 degrees a tick: 0.15 s a beat, too fast for the tick: their own loop), facing face;
 *  nectar: the bee coming home with pollen (bee_nectar). At its feet's 0, 0, GUI px. */
export const BEE_BOB_MS = ((2 * Math.PI) / 0.18) * TICK
export function beeFigure(d, P, cls, now, live, face = 'R', nectar = false) {
  const md = { ...MODELS.bee, tex: nectar ? T.beeNectar : T.bee }
  const kind = 'bee'
  const parts = md.parts.map((p) => ({ ...p, tex: md.tex }))
  // (the wings' beat: scale their height by sin of the beat angle, 0.15 pi each way; written once a picture)
  const beat = live ? keyName(d, P, Array.from({ length: 9 }, (_, i) => { const a = Math.cos((i / 8) * 2 * Math.PI) * Math.PI * 0.15; return `${+((i / 8) * 100).toFixed(1)}%{transform:scale(1,${r2(Math.sin(a))})}` }).join('')) : null
  for (const p of parts) if (p.beeWing) p.beat = live ? animClass(d, P, cls, `${beat} ${((360 / 120.32113) * TICK / 1000).toFixed(3)}s linear infinite`) : ' transform="scale(1 .45)"'
  const N = 24, cyc = (2 * Math.PI) / 0.18
  const sims = Array.from({ length: N + 1 }, (_, k) => ({ t: 0, x: 0, y: 0, face, amt: 0, pos: 0, pitch: 0, yaw: 0, eat: 0, age: (k / N) * cyc, o: 1 }))
  const m = { live, loop: true, D: BEE_BOB_MS, now }
  const used = live ? sims : [sims[Math.round(((((now % BEE_BOB_MS) + BEE_BOB_MS) % BEE_BOB_MS) / BEE_BOB_MS) * N)]]
  const poses = used.map((s) => mobPose(kind, s, parts))
  const attrs = (p) => {
    const tfs = poses.map((Q) => partTf(p, Q[p.n], 'R'))
    if (!live || tfs.every((t) => Math.abs(t.r - tfs[0].r) < 0.5 && Math.abs(t.y - tfs[0].y) < 0.1)) return ` transform="${tfStr(tfs[0])}"`
    const kk = keepSine([[tfs.map((t) => t.x), 0.3], [tfs.map((t) => t.y), 0.1], [tfs.map((t) => t.r), 1]])
    const body = kk.map((q) => `${+((q.at / N) * 100).toFixed(1)}%{transform:translate(${r2(q.v[0])}px,${r2(q.v[1])}px) rotate(${+q.v[2].toFixed(1)}deg)}`).join('')
    return ` transform="${tfStr(tfs[0])}"${animClass(d, P, cls, timing(m, keyName(d, P, body), SINE))}`
  }
  void N
  // (the L facing drawn as R's mirror image with its own side's faces, as mobAnim does)
  const rig = mobRig(d, kind, parts.map((p) => ({ ...p })), face, attrs, null, true)
  return `<g transform="scale(${MS})"><g${face === 'L' ? ' transform="scale(-1 1)"' : ''}>${rig}</g></g>`
}
/**
 * An animal standing on its ground (his herd), cheap: its parts before the head and after it in the page's
 * order, each set defined once in the picture (two animals that look alike share them), and its head between, turning on
 * a slow look loop locked to the clock (the game's look-around: the head up a little, down to the grass, ahead; pitch
 * only). x: its feet (GUI px); s: its pose (coat, sit...). seed: where in its loop it is (s).
 */
export const LOOK_MS = 11_000
export function herdFigure(d, P, cls, kind, x, y, face, s = {}, now = 0, live = false, seed = 0) {
  const coats = MODELS[kind].coats ? [s.coat || 'white'] : []
  const parts = wornParts(kind, coats)
  const Q = mobPose(kind, s, parts)
  const key = `${kind}-${face}-${coats.join('')}-${s.sit ? 's' : ''}`
  const heads = new Set(parts.filter((p) => p.n === 'head' || p.like === 'head').map((p) => p.n))
  const sides = { before: '', head: '', after: '' }
  let seen = false
  // (the parts in the page's order; the head's own groups kept apart)
  const order = []
  mobRig(d, kind, parts, face, (p) => { order.push(p.n); return ` data-p="${p.n}"` }, null, false)
  const svgOf = (names) => mobRig(d, kind, parts.filter((p) => names.has(p.n) || p.parent), face, (p) => ` transform="${tfStr(partTf(p, Q[p.n], face))}"`, null, false)
  const before = new Set(), after = new Set()
  for (const n of order) { if (heads.has(n)) { seen = true; continue } (seen ? after : before).add(n) }
  const defOf = (nm, names) => (names.size ? K.use(d.add(`mob-${key}-${nm}`, (id) => `<g id="${id}">${svgOf(names)}</g>`)) : '')
  sides.before = defOf('a', before); sides.after = defOf('b', after)
  // the head at its pivot, its look turning it there (pitch)
  const hp = parts.find((p) => p.n === 'head')
  // (a model with no head of its own, the chick: standing still, all of it one definition shared)
  if (!hp) return `<g transform="translate(${r2(x)} ${r2(y)}) scale(${MS})">${sides.before}</g>`
  const ht = partTf(hp, Q.head, face)
  const headSvg = mobRig(d, kind, parts.filter((p) => heads.has(p.n)), face, (p) => ` transform="${tfStr({ ...partTf(p, Q[p.n], face), x: 0, y: 0, r: 0 })}"`.replace(' transform="translate(0 0)"', ''), null, false)
  const look = live && !s.sit && !s.eat
    ? ` class="${cls}" style="animation:${keyName(d, P, LOOK.map(([u, a]) => `${u}%{transform:rotate(${(face === 'R' ? 1 : -1) * (a + (s.pitch || 0))}deg)}`).join(''))} ${(LOOK_MS / 1000).toFixed(1)}s ${SINE} ${(-((((now / 1000 + seed) % (LOOK_MS / 1000)) + LOOK_MS / 1000) % (LOOK_MS / 1000))).toFixed(2)}s infinite"`
    : ht.r ? ` transform="rotate(${ht.r})"` : ''
  sides.head = `<g transform="translate(${ht.x} ${ht.y})"><g${look}>${headSvg}</g></g>`
  return `<g transform="translate(${r2(x)} ${r2(y)}) scale(${MS})">${sides.before}${sides.head}${sides.after}</g>`
}
/** The look loop of a standing animal: [per cent, head pitch (degrees, + down)]: ahead, up a little, down to the grass
 *  [the game's RandomLookAroundGoal and the grazing look: our own rhythm, as the page's strip has it]. */
const LOOK = [[0, 0], [30, 0], [36, -12], [50, -12], [56, 25], [76, 25], [82, 0], [100, 0]]
