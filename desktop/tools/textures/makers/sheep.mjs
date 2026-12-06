// The white sheep from its side, facing right: its right flank with the head on the right, the wool coat over the
// body, head and upper legs as the game draws it. Code only: no picture lives here; the pixels come from the person's
// own sheep skins (entity/sheep/sheep and entity/sheep/sheep_wool, 64 x 32 each, Java Edition box UV).
//
// The models (model units, y down, the head towards -z; seen from the sheep's right, the -x side):
//   SheepModel (sheep)       head  texOffs(0, 0)   box 6 x 6 x 8, pivot (0, 6, -8): y 2..8,  z -14..-6
//                            body  texOffs(28, 8)  box 8 x 16 x 6, turned 90 deg about x, pivot (0, 5, 2): y 6..12, z -8..8
//                            legs  texOffs(0, 16)  box 4 x 12 x 4 at x -3 / 3, z -5 (front) and 7 (hind): y 12..24
//   SheepFurModel (wool)     head  texOffs(0, 0)   box 6 x 6 x 6 grown 0.6:  y 1.4..8.6,  z -12.6..-5.4
//                            body  texOffs(28, 8)  box 8 x 16 x 6 grown 1.75, turned like the body: y 4.25..13.75, z -9.75..9.75
//                            legs  texOffs(0, 16)  box 4 x 6 x 4 grown 0.5:  y 11.5..18.5 (the upper half of the leg)
// From the right the faces turned towards you are each box's right face (box UV: u, v + depth; its left column the
// box's back, its top row the box's top), nearest last: the wool body (x -5.75), the wool legs (-5.5), the legs (-5),
// the body (-4), the wool head (-3.6), the head (-3). The body's right face is laid along its length: the face's rows
// run front to back, its columns top to bottom. A grown box stretches its face over the bigger box (the game's own
// look: the coat's texels are larger than the skin's); a pixel takes the texel under its centre. The leg wool's 0.5
// lands on pixel centres: its fifth column goes behind the leg (one texel), none in front.
// The far (left) legs stand exactly behind the near ones (same z and height), so a still side view hides them.
// The game tints a white sheep's coat E6E6E6 (Sheep.getColor(WHITE)); the skin under it is not tinted.
// sheep_wool_undercoat is not used: it is the skin's woolly parts alone, drawn tinted on the skin only for a dyed
// (non-white) sheep, so a sheared dyed sheep keeps its colour; a white sheep never shows it.
//
// The picture: 24 x 23, the sheep's back on the left (x 0), its nose on the right (x 23).
//   rows 0..2   the wool head's top above the coat (x 15..22)
//   rows 3..12  the coat (x 0..19), the head (x 20..23) in front of it: the wool head x 15..22 rows 0..7, the skin's
//               face edge x 23 rows 1..6 (the face, eyes and ear are on faces the coat or the side view hides)
//   rows 13..16 the leg wool (hind x 0..4, front x 12..16), rows 17..22 the bare legs with their hooves
//   (hind x 1..4, front x 13..16). The feet stand on y = 23, the picture's bottom edge (their last texel in row 22).
import { blank, get, put } from '../compose.mjs'

const WHITE_WOOL = 230 // the coat's tint for a white sheep, of 255 (E6E6E6)

export function sheepSide({ sheep: s, wool: w }) {
  // picture x = 10 - z (the nose to the right), picture y = y - 1 (the wool head's top in row 0)
  const o = blank(24, 23), X = 10, Y = 1
  // paint one right face over the box seen side on: zf..zb front..back, yt..yb top..bottom (model units)
  const face = (im, [u, v, fw, fh], zf, zb, yt, yb, { along = false, tint = 255 } = {}) => {
    const x0 = X - zb, x1 = X - zf, y0 = yt - Y, y1 = yb - Y
    for (let py = Math.ceil(y0 - 0.5); py + 0.5 < y1; py++) for (let px = Math.ceil(x0 - 0.5); px + 0.5 < x1; px++) {
      const fx = (px + 0.5 - x0) / (x1 - x0), fy = (py + 0.5 - y0) / (y1 - y0) // 0..1 back to front, top to bottom
      const c = along
        ? get(im, u + Math.floor(fy * fw), v + Math.floor((1 - fx) * fh)) // the body: rows front to back, columns top to bottom
        : get(im, u + Math.floor(fx * fw), v + Math.floor(fy * fh))
      put(o, px, py, tint === 255 ? c : [Math.round((c[0] * tint) / 255), Math.round((c[1] * tint) / 255), Math.round((c[2] * tint) / 255), c[3]])
    }
  }
  const coat = { tint: WHITE_WOOL }
  face(s, [0, 8, 8, 6], -14, -6, 2, 8)                                      // head (right face 8 x 6)
  face(w, [0, 6, 6, 6], -12.6, -5.4, 1.4, 8.6, coat)                        // wool head (6 x 6)
  face(s, [28, 14, 6, 16], -8, 8, 6, 12, { along: true })                   // body (6 x 16, laid along)
  for (const z of [-5, 7]) {                                                // front leg, hind leg
    face(s, [0, 20, 4, 12], z - 2, z + 2, 12, 24)                           // leg (4 x 12)
    face(w, [0, 20, 4, 6], z - 2.5, z + 2.5, 11.5, 18.5, coat)              // leg wool (4 x 6)
  }
  face(w, [28, 14, 6, 16], -9.75, 9.75, 4.25, 13.75, { along: true, ...coat }) // wool body (6 x 16, laid along)
  return o
}
