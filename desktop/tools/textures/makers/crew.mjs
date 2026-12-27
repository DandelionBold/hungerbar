// The helpers' creatures, side on and facing right, put together from the person's own entity skins (Java
// Edition box UV). Code only: no picture lives here. The plain faces (the allay's, the copper golem's body, arm and
// legs, the bee) are crops in names.mjs; these makers are the pictures that need more than a crop: the copper golem's
// head with its nose and lightning rod, the copper chest's front, the parrot (its turned body, tail and plume, as its
// model poses it) and its wing, and the villager's body and head (its arms crossed, its robe and hat), each with a
// profession's overlay apart.
//
// Seen from the right side (the -x side), a box shows its right face, box UV (u, v + d), d wide and h tall, its left
// column the box's back (+z) and its right column its front (-z): so the creature faces right, its front on the right.
// A turned part is drawn as the game draws it: the canvas texel's centre is taken back into the box's own frame (the
// model's xRot about the part's pivot) and the face's texel under it is used, so a turned box keeps the game's
// stair-stepped edges (the same way makers/wolf.mjs does).
import { blank, blit, get, put } from '../compose.mjs'

/** A canvas over the model's side: column c is z = Z - c - 0.5, row r is y = Y + r + 0.5. */
const canvas = (w, h, Z, Y) => ({ ...blank(w, h), Z, Y })

/** One face of a box drawn onto the canvas. f: the face's texels { u, v, w, h } in the skin; box: its corner (y0, z0)
 *  and size (h, d) in its part's frame, grown by g on every side (a CubeDeformation); pivot (py, pz) and xRot a;
 *  flip: the face's left column is the box's front (a part turned round by yRot pi shows its other side, the box's
 *  left face, whose left column is the box's front edge). */
function face(o, tex, f, box, pivot, a = 0, flip = false) {
  const c = Math.cos(a), s = Math.sin(a), g = box.g || 0
  const y0 = box.y0 - g, z0 = box.z0 - g, H = box.h + 2 * g, D = box.d + 2 * g
  for (let r = 0; r < o.h; r++) for (let col = 0; col < o.w; col++) {
    const dy = o.Y + r + 0.5 + 1e-6 - pivot[0], dz = o.Z - col - 0.5 - pivot[1]
    // world = pivot + R(a) local, R: y' = y cos - z sin, z' = y sin + z cos; so local = R(-a) (world - pivot)
    const ly = dy * c + dz * s - y0, lz = dz * c - dy * s - z0
    if (ly < 0 || ly >= H || lz < 0 || lz >= D) continue
    const tx = flip ? Math.floor((lz / D) * f.w) : Math.floor(((D - lz) / D) * f.w)
    put(o, col, r, get(tex, f.u + Math.min(f.w - 1, Math.max(0, tx)), f.v + Math.min(f.h - 1, Math.floor((ly / H) * f.h))))
  }
}
const strip = (o) => ({ w: o.w, h: o.h, px: o.px })

// ---------- the copper golem (CopperGolemModel, 64 x 64; the ground at y 24): head 8 x 5 x 10 at (0, 0) over y 8..13,
// z -5..5; its nose 2 x 3 x 2 at (56, 0), y 11..14, z -6..-4; the lightning rod's stem 2 x 4 x 2 at (37, 8), y 4..8, and
// its ball 4 x 4 x 4 at (37, 0), y 0..4. The picture: 11 x 14, z 5 at its left edge, y 0 at its top. ----------
export function golemHead({ golem: t }) {
  const o = blank(11, 14)
  blit(o, t, 56, 2, 2, 3, 9, 11) // the nose (behind the head's side where they meet)
  blit(o, t, 0, 10, 10, 5, 0, 8) // the head's right side
  blit(o, t, 37, 10, 2, 4, 4, 4) // the rod's stem
  blit(o, t, 37, 4, 4, 4, 3, 0) // its ball
  return o
}

// ---------- the copper chest's front (ChestModel, 64 x 64): the lid's front (14, 14) 14 x 5 over the body's (14, 33)
// 14 x 10, whose top row the lid covers, and the latch (1, 1) 2 x 4; the chest skins are stored upside down, as the
// game's chest model turns them over. 14 x 14. ----------
export function copperChest({ chest: t }) {
  const o = blank(14, 14)
  for (let r = 0; r < 9; r++) blit(o, t, 14, 41 - r, 14, 1, 0, 5 + r)
  for (let r = 0; r < 5; r++) blit(o, t, 14, 18 - r, 14, 1, 0, r)
  for (let r = 0; r < 4; r++) blit(o, t, 1, 4 - r, 2, 1, 6, 3 + r)
  return o
}

// ---------- the parrot (ParrotModel, 32 x 32; standing, as it sits on a player's shoulder; the ground at y 24). The
// picture: 12 x 15, z 5 at its left edge, y 9 at its top (its feet on the bottom row). Faces nearest the eye last: the
// plume (x 0), the beak (-0.5), the head and its crest (-1), the tail and the body (-1.5), the near leg. ----------
const PARROT = [
  // [face u v w h, box y0 z0 h d, pivot y z, xRot]
  [[2, 22, 4, 5], { y0: -4, z0: -2, h: 5, d: 4 }, [13.54, -2.61], -0.2214], // the plume (a plane on the head)
  [[16, 8, 1, 2], { y0: 0, z0: -0.5, h: 2, d: 1 }, [13.94, -5.21], 0], // the upper beak
  [[11, 8, 1, 2], { y0: -1, z0: -0.5, h: 2, d: 1 }, [15.19, -4.26], 0], // the lower beak
  [[2, 4, 2, 3], { y0: -1.5, z0: -1, h: 3, d: 2 }, [15.69, -2.76], 0], // the head
  [[10, 4, 4, 1], { y0: -0.5, z0: -2, h: 1, d: 4 }, [13.69, -3.76], 0], // the crest on its top
  [[22, 2, 1, 4], { y0: -1, z0: -1, h: 4, d: 1 }, [21.07, 1.16], 1.015], // the tail
  // the leg: its skin colours only its back and bottom faces (14, 18: the sides are clear), so its back face stands for it
  [[17, 19, 1, 2], { y0: 0, z0: -0.5, h: 2, d: 1 }, [22, -1.05], 0],
  [[2, 11, 3, 6], { y0: 0, z0: -1.5, h: 6, d: 3 }, [16.5, -3], 0.4937], // the body
]
export function parrotSide({ parrot: t }) {
  const o = canvas(12, 15, 5, 9)
  for (const [[u, v, w, h], box, pivot, a] of PARROT) face(o, t, { u, v, w, h }, box, pivot, a)
  return strip(o)
}
// its near wing (1 x 5 x 3 at (19, 8)), turned round (yRot -pi) and back (xRot -0.6981) at its pivot (16.94, -2.76): its
// other side shows, the left face (23, 11). The picture: 8 x 7, z 1.24 at its left edge, y 15.94 at its top, so the
// pivot is at (4, 1): the look turns it there to flap.
export function parrotWing({ parrot: t }) {
  const o = canvas(8, 7, 1.24, 15.94)
  // yRot pi after xRot: the turned part's z runs the other way; drawn as the xRot of -a on the mirrored box
  const a = -0.6981, c = Math.cos(a), s = Math.sin(a), py = 16.94, pz = -2.76
  for (let r = 0; r < o.h; r++) for (let col = 0; col < o.w; col++) {
    const dy = o.Y + r + 0.5 + 1e-6 - py, dzw = o.Z - col - 0.5 - pz, dz = -dzw // undo the turn round
    const ly = dy * c + dz * s, lz = dz * c - dy * s + 1.5 // local, box y 0..5, z -1.5..1.5 (lz from its front)
    if (ly < 0 || ly >= 5 || lz < 0 || lz >= 3) continue
    put(o, col, r, get(t, 23 + Math.min(2, Math.floor(lz)), 11 + Math.min(4, Math.floor(ly))))
  }
  return strip(o)
}

// ---------- the villager (VillagerModel, 64 x 64; the feet at y 24, the neck at y 0). Its right side: the legs 4 x 12 x 4
// at (0, 22), y 12..24; the body 8 x 12 x 6 at (16, 20), y 0..12, z -3..3; the robe over it 8 x 20 x 6 grown 0.5 at
// (0, 38); the folded arms (the near arm's box 4 x 8 x 4 at (44, 22), y -2..6, z -2..2) at their pivot (3, -1), turned
// -0.75 about x; the head 8 x 10 x 8 at (0, 0), y -10..0, z -4..4, its hat over it grown 0.51 at (32, 0), its nose
// 2 x 4 x 2 at (24, 0), y -3..1, z -6..-4. Each picture is drawn from one skin; the base and its biome's clothes are
// layered (the type over the villager), a profession's own picture goes over both in the look.
// body: 11 x 25, z 4 at its left edge, y -1 at its top; head: 11 x 12, z 5 at its left edge, y -11 at its top (the neck,
// where it nods, at (5, 11)). ----------
function villBodyOn(o, t) {
  face(o, t, { u: 0, v: 26, w: 4, h: 12 }, { y0: 0, z0: -2, h: 12, d: 4 }, [12, 0]) // the leg
  face(o, t, { u: 16, v: 26, w: 6, h: 12 }, { y0: 0, z0: -3, h: 12, d: 6 }, [0, 0]) // the body
  face(o, t, { u: 0, v: 44, w: 6, h: 20 }, { y0: 0, z0: -3, h: 20, d: 6, g: 0.5 }, [0, 0]) // the robe
  face(o, t, { u: 44, v: 26, w: 4, h: 8 }, { y0: -2, z0: -2, h: 8, d: 4 }, [3, -1], -0.75) // the folded arms
}
function villHeadOn(o, t) {
  face(o, t, { u: 24, v: 2, w: 2, h: 4 }, { y0: -1, z0: -6, h: 4, d: 2 }, [-2, 0]) // the nose
  face(o, t, { u: 0, v: 8, w: 8, h: 10 }, { y0: -10, z0: -4, h: 10, d: 8 }, [0, 0]) // the head
  face(o, t, { u: 32, v: 8, w: 8, h: 10 }, { y0: -10, z0: -4, h: 10, d: 8, g: 0.51 }, [0, 0]) // the hat
}
export function villBody({ base, type }) { const o = canvas(11, 25, 4, -1); villBodyOn(o, base); if (type) villBodyOn(o, type); return strip(o) }
export function villHead({ base, type }) { const o = canvas(11, 12, 5, -11); villHeadOn(o, base); if (type) villHeadOn(o, type); return strip(o) }
export function villBodyOver({ prof }) { const o = canvas(11, 25, 4, -1); villBodyOn(o, prof); return strip(o) }
export function villHeadOver({ prof }) { const o = canvas(11, 12, 5, -11); villHeadOn(o, prof); return strip(o) }
