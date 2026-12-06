// The world's creatures and props, put together at import time from the person's own game textures: crops, mirrors
// and blits out of the entity skins (Java Edition box-UV layout), the same way the game's models read them.
// Code only: no picture lives here. Every maker takes the images it names in names.mjs ({ make, use }) and returns
// a new image { w, h, px: RGBA }. A maker never reads a file itself.

import { wolfStand, wolfSit } from './makers/wolf.mjs'
import { sheepSide } from './makers/sheep.mjs'
import { boatSide } from './makers/boat.mjs'
import { pistonBaseRight, pistonHeadRight, endRodRight, leverBaseSide, leverHandle } from './makers/machine.mjs'
import { golemHead, copperChest, parrotSide, parrotWing, villBody, villHead, villBodyOver, villHeadOver } from './makers/crew.mjs'

export const blank = (w, h) => ({ w, h, px: new Uint8Array(w * h * 4) })
/** the dragon egg's outline side on, a row [from, to) a texel row from the top (the same as look/kit.js EGG_ROWS). */
const EGG_ROWS = [[6, 10], [5, 11], [4, 12], [3, 13], [3, 13], [2, 14], [2, 14], [2, 14], [1, 15], [1, 15], [1, 15], [1, 15], [1, 15], [2, 14], [2, 14], [3, 13]]
/** One texel as [r, g, b, a]; outside the image it is see-through. */
export const get = (im, x, y) => (x < 0 || y < 0 || x >= im.w || y >= im.h ? [0, 0, 0, 0] : [...im.px.subarray((y * im.w + x) * 4, (y * im.w + x) * 4 + 4)])
/** Set one texel (a see-through one is skipped, so a blit never punches holes). Cutout copy: no blending. */
export const put = (im, x, y, c) => { if (x < 0 || y < 0 || x >= im.w || y >= im.h || c[3] === 0) return; im.px.set(c, (y * im.w + x) * 4) }
/** Copy a w x h rectangle from src (sx, sy) to dst (dx, dy), mirrored left to right if flipX. */
export function blit(dst, src, sx, sy, w, h, dx, dy, flipX = false) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(dst, dx + x, dy + y, get(src, sx + (flipX ? w - 1 - x : x), sy + y))
}
/** A rectangle of an image as its own image. */
export const cut = (im, x, y, w, h) => { const o = blank(w, h); blit(o, im, x, y, w, h, 0, 0); return o }

/** Each maker: the inputs it needs (names in names.mjs give their paths) and how it builds the picture. */
export const MAKERS = {
  // the pet wolf, the sheep and the boat (side on, facing right), cut in makers/ by their own modules
  wolfStand, wolfSit, sheepSide, boatSide,
  // the joke machine's piston (base and head with its arm) and end rod, facing right (makers/machine.mjs)
  pistonBaseRight, pistonHeadRight, endRodRight, leverBaseSide, leverHandle,
  // the helpers' creatures: the copper golem's head, the copper chest, the parrot and its wing, the villager
  golemHead, copperChest, parrotSide, parrotWing, villBody, villHead, villBodyOver, villHeadOver,
  // the bed from its side, foot then head (the pillow at the head end): the 9 rows the bed's side face fills
  bedSide({ foot, head }) {
    const o = blank(32, 9)
    blit(o, foot, 0, 7, 16, 9, 0, 0); blit(o, head, 0, 7, 16, 9, 16, 0)
    return o
  },
  // the sign's board front face (24 x 12) and its post (2 x 14), out of the sign's skin
  signBoard: ({ sign }) => cut(sign, 1, 1, 24, 12),
  signPost: ({ sign }) => cut(sign, 1, 15, 2, 14),
  // (card 35): the fence's slot picture, flat: its inventory model's two posts (4 px wide, the full height) and
  // two rails between them (2 px tall, at 4 and 9 px down), each cut from the planks as the model's faces are
  fenceItem({ planks }) {
    const o = blank(16, 16)
    for (const x0 of [2, 10]) blit(o, planks, x0, 0, 4, 16, x0, 0)
    for (const y0 of [4, 9]) blit(o, planks, 6, y0, 4, 2, 6, y0)
    return o
  },
  // the dragon egg side on (the game has no flat picture for it: a slot shows its small 3D model): its 16 x 16 texture
  // kept inside its model's outline seen from the side (block/dragon_egg.json's boxes: 4, 6, 8, 10, 10, 12, 12, 12, 14 x5,
  // 12, 12, 10 texels wide from the top, centred), as the world ideas page draws it (look/kit.js EGG_ROWS)
  eggSide({ egg }) {
    const o = blank(16, 16)
    EGG_ROWS.forEach(([a, b], y) => blit(o, egg, a, y, b - a, 1, a, y))
    return o
  },

  // ---- the player skin (the standard 64x64 layout) ----
  // front view 16 x 32, as the inventory doll stands
  steveFront({ skin }) {
    const o = blank(16, 32)
    blit(o, skin, 8, 8, 8, 8, 4, 0)      // head front
    blit(o, skin, 20, 20, 8, 12, 4, 8)   // body front
    blit(o, skin, 44, 20, 4, 12, 0, 8)   // right arm front (the viewer's left)
    blit(o, skin, 36, 52, 4, 12, 12, 8)  // left arm front
    blit(o, skin, 4, 20, 4, 12, 4, 20)   // right leg front
    blit(o, skin, 20, 52, 4, 12, 8, 20)  // left leg front
    return o
  },
  // side view facing right (his right side); the arm is a picture of its own so it can swing
  steveSide({ skin }) {
    const o = blank(8, 32)
    blit(o, skin, 0, 8, 8, 8, 0, 0)      // head right side
    blit(o, skin, 16, 20, 4, 12, 2, 8)   // body right side
    blit(o, skin, 0, 20, 4, 12, 2, 20)   // right leg side
    return o
  },
  steveArm: ({ skin }) => cut(skin, 40, 20, 4, 12),
  steveHeadFront: ({ skin }) => cut(skin, 8, 8, 8, 8),

  // ---- Steve in six jointed parts, side on (his right side towards you, facing right), each with the skin's outer
  // layer over it as the game draws it (hat, jacket, sleeves, trousers; see-through on skins that have none). The
  // far arm and leg show their inner face (the left limbs' right face). The look turns each part at its joint. ----
  steveHeadSide: ({ skin }) => layered(skin, [0, 8], [32, 8], 8, 8),
  steveHeadFace: ({ skin }) => layered(skin, [8, 8], [40, 8], 8, 8),
  steveBodySide: ({ skin }) => layered(skin, [16, 20], [16, 36], 4, 12),
  steveArmNear: ({ skin }) => layered(skin, [40, 20], [40, 36], 4, 12),
  steveArmFar: ({ skin }) => layered(skin, [32, 52], [48, 52], 4, 12),
  steveLegNear: ({ skin }) => layered(skin, [0, 20], [0, 36], 4, 12),
  steveLegFar: ({ skin }) => layered(skin, [16, 52], [0, 52], 4, 12),

  // ---- the phantom in its jointed pieces (box UV of the 64 x 64 texture). Side on, facing right: ----
  phBodySide: ({ body: ph }) => cut(ph, 0, 17, 9, 3),
  phHeadSide({ body: ph, eyes: ey }) { const o = cut(ph, 0, 5, 5, 3); put(o, 4, 1, get(ey, 5, 6)); return o }, // the eye glows from the side too
  phTailBase: ({ body: ph }) => cut(ph, 3, 26, 6, 2),
  phTailTip: ({ body: ph }) => cut(ph, 4, 35, 6, 1),
  // a wing piece's top face and underside (span x chord); the tip's underside is mostly see-through in the game's file
  phWingBaseTop: ({ body: ph }) => cut(ph, 32, 12, 6, 9),
  phWingBaseUnder: ({ body: ph }) => cut(ph, 38, 12, 6, 9),
  phWingTipTop: ({ body: ph }) => cut(ph, 25, 24, 13, 9),
  phWingTipUnder({ body: ph }) { const o = cut(ph, 25, 24, 13, 9); blit(o, ph, 38, 24, 13, 9, 0, 0); return o }, // the ribs over the top face seen through
  // head on (its face and glowing eyes) and tail on (its back): the head's front, the body's back, the wings' front edges
  phHeadFront({ body: ph, eyes: ey }) { const o = cut(ph, 5, 5, 7, 3); blit(o, ey, 5, 5, 7, 3, 0, 0); return o },
  phBodyBack: ({ body: ph }) => cut(ph, 23, 17, 5, 3),
  phWingBaseEdge: ({ body: ph }) => cut(ph, 32, 21, 6, 2),
  phWingTipEdge: ({ body: ph }) => cut(ph, 25, 33, 13, 1),

  // the spyglass held at the eye: the side of its tube (the model texture's 2-wide strip: the dark eyepiece, then the
  // gold body), laid along x
  spyglassTube({ glass }) { const o = blank(12, 2); for (let y = 0; y < 12; y++) for (let x = 0; x < 2; x++) put(o, y, 1 - x, get(glass, x, 2 + y)); return o },

  // ---- the phantom seen from below as it circles: the wings' planform (top faces) squashed by the angle, the
  // head's front with its glowing eyes at the leading edge; frame 0 wings level, frame 1 wings raised ----
  phantomUp: ({ body, eyes }) => phantomBelow(body, eyes, 0),
  phantomDown: ({ body, eyes }) => phantomBelow(body, eyes, 1),
  // side on, facing right, the wings raised: the near wing's underside shows as a sail
  phantomSide({ body: ph, eyes: ey }) {
    const o = blank(26, 14), by = 10 // the body line: rows by..by+2
    blit(o, ph, 4, 35, 6, 1, 0, by)     // tail tip side (6 x 1)
    blit(o, ph, 3, 26, 6, 2, 6, by)     // tail base side (6 x 2)
    blit(o, ph, 0, 17, 9, 3, 12, by)    // body side (9 x 3)
    blit(o, ph, 0, 5, 5, 3, 21, by - 1) // head side (5 x 3), a texel higher
    // the sail: the underside of the wing base (38,12, 6 x 9) then of the tip (38,24, 13 x 9), the span squashed to
    // 3 + 7 rows, the chord (9, along the body) across x 12..20, the tip at the top
    let y = by - 10, row = 0
    for (const [u, v, span, n] of [[38, 24, 13, 7], [38, 12, 6, 3]]) {
      for (let r = 0; r < n; r++) {
        const sx = u + Math.min(span - 1, Math.floor(((n - 1 - r) * span) / n)), back = Math.floor((10 - row) / 2.5)
        for (let z = 0; z < 9; z++) { const c = get(ph, sx, v + z); put(o, 12 + z - back, y, c[3] > 16 ? c : get(ph, 38, 13)) }
        y++; row++
      }
    }
    put(o, 25, by, get(ey, 5, 6)) // the eye glows from every side: one texel at the head's front edge
    return o
  },
  // front on: the head's front with its two eyes, the wings spread in a shallow V, each wing its front edge and two
  // rows of its underside (seen a little from below)
  phantomFront({ body: ph, eyes: ey }) {
    const o = blank(45, 13), cx = 19, hy = 8
    for (const side of [-1, 1]) { // -1: the viewer's left wing
      for (let i = 0; i < 19; i++) { // outward texels: the base 6 (rises 1 in 3), the tip 13 (rises 1 in 2)
        const base = i < 6, rise = base ? Math.floor(i / 3) : 2 + Math.floor((i - 6) / 2)
        const x = side < 0 ? cx - 1 - i : cx + 7 + i
        const fx = base ? 32 + (side < 0 ? 5 - i : i) : 25 + (side < 0 ? 12 - (i - 6) : i - 6), fy = base ? 21 : 33
        put(o, x, hy - rise, get(ph, fx, fy))
        const ux = base ? 38 + (side < 0 ? 5 - i : i) : 38 + (side < 0 ? 12 - (i - 6) : i - 6), uy = base ? 12 : 24
        let r = 0
        for (let z = 0; z < 9 && r < 2; z++) { const c = get(ph, ux, uy + z); if (c[3] > 16) { put(o, x, hy - rise + 1 + r, c); r++ } }
      }
    }
    blit(o, ph, 9, 17, 5, 3, cx + 1, hy) // body front, behind the head
    blit(o, ph, 5, 5, 7, 3, cx, hy - 1)  // head front
    blit(o, ey, 5, 5, 7, 3, cx, hy - 1)  // the eyes over it
    return o
  },

  // the bee from its side, facing right: the body's side (10 x 7), an antenna, a wing tilted up, the stinger behind
  bee({ bee: b }) {
    const o = blank(12, 10)
    blit(o, b, 0, 10, 10, 7, 1, 3)
    blit(o, b, 3, 1, 1, 2, 9, 1)
    for (let x = 0; x < 6; x++) for (let y = 0; y < 3; y++) { const c = get(b, x, 18 + y); if (c[3]) put(o, 3 + x, y, c) }
    put(o, 0, 6, get(b, 26, 7))
    return o
  },
  // the creeper from the front: head 8 x 8, body 8 x 12, the two front legs 4 x 6; its noisy skin in fewer tones
  // (steps of 24) so the picture stays small
  creeper({ creeper: c }) {
    const o = blank(8, 26)
    blit(o, c, 8, 8, 8, 8, 0, 0); blit(o, c, 20, 20, 8, 12, 0, 8); blit(o, c, 4, 20, 4, 6, 0, 20); blit(o, c, 4, 20, 4, 6, 4, 20, true)
    for (let i = 0; i < o.w * o.h; i++) for (let k = 0; k < 3; k++) o.px[i * 4 + k] = Math.min(255, Math.round(o.px[i * 4 + k] / 24) * 24)
    return o
  },
  // an experience orb: the sheet's first, biggest frame (16, 32), tinted green-yellow as the game draws it
  orb({ orb: e }) {
    const o = blank(16, 16)
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = get(e, 16 + x, 32 + y); if (c[3]) put(o, x, y, [Math.round(c[0] * 0.75), c[1], Math.round(c[2] * 0.15), c[3]]) }
    return o
  },
  // (card 43): the orbs of a zombie's 5 experience, the sheet's cells 0 (an orb of 1 or 2) and 1 (3 to 6)
  // (ExperienceOrb.getIcon: cell i at (i % 4 x 16, i / 4 x 16)), each whole 16 x 16 cell, tinted as the orb above
  orb0({ orb: e }) { return orbCell(e, 0) },
  orb1({ orb: e }) { return orbCell(e, 1) },
}

/** An experience orb's cell i of the orb sheet, tinted green-yellow as the orb maker does. */
function orbCell(e, i) {
  const o = blank(16, 16), u = (i % 4) * 16, v = Math.floor(i / 4) * 16
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = get(e, u + x, v + y); if (c[3]) put(o, x, y, [Math.round(c[0] * 0.75), c[1], Math.round(c[2] * 0.15), c[3]]) }
  return o
}
/** A skin part: its base face with the outer layer's face over it (the outer layer's see-through texels skipped). */
function layered(skin, [bx, by], [ox, oy], w, h) {
  const o = cut(skin, bx, by, w, h)
  if (skin.h >= 64) blit(o, skin, ox, oy, w, h, 0, 0)
  return o
}

function phantomBelow(ph, ey, lift) {
  const top = (u, v, d) => ({ x: u + d, y: v }) // a box's top face in box UV: (u + depth, v)
  const body = top(0, 8, 9), wb = top(23, 12, 9), wt = top(16, 24, 9), tb = top(3, 20, 6), tt = top(4, 29, 6)
  const full = blank(43, 30)
  blit(full, ph, body.x, body.y, 5, 9, 19, 0)
  blit(full, ph, tb.x, tb.y, 3, 6, 20, 9); blit(full, ph, tt.x, tt.y, 1, 6, 21, 15)
  blit(full, ph, wb.x, wb.y, 6, 9, 24, 0); blit(full, ph, wb.x, wb.y, 6, 9, 13, 0, true)
  blit(full, ph, wt.x, wt.y, 13, 9, 30, 0); blit(full, ph, wt.x, wt.y, 13, 9, 0, 0, true)
  const o = blank(43, 14)
  for (let y = 0; y < 11; y++) for (let x = 0; x < 43; x++) {
    const wing = x < 19 || x >= 24, tip = x < 13 || x >= 30
    const dy = wing ? (tip ? lift * 2 : lift) : 0
    put(o, x, 3 + y - dy, get(full, x, 20 - y * 2 < 0 ? 0 : Math.min(29, y * 2)))
  }
  blit(o, ph, 5, 5, 7, 3, 18, 0); blit(o, ey, 5, 5, 7, 3, 18, 0) // the head's front (7 x 3) and the eyes over it
  return o
}

/** Snap near-clear and near-solid alpha the way a cutout texture renders: under 16 is see-through, over 240 solid. */
export function cutout(img) {
  const px = new Uint8Array(img.px)
  for (let i = 3; i < px.length; i += 4) { if (px[i] < 16) { px[i - 3] = px[i - 2] = px[i - 1] = px[i] = 0 } else if (px[i] > 240) px[i] = 255 }
  return { w: img.w, h: img.h, px }
}
