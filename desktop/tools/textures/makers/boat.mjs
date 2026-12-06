// The oak boat from its side, facing right: the boat's right flank with its bow on the right, as the game's boat
// model shows it from that side. Code only: no picture lives here; the pixels come from the person's own boat skin
// (entity/boat/oak, 128 x 64, Java Edition box UV).
//
// The model (BoatModel, model units, y down; the renderer turns it so +x is the bow and -z is the boat's right):
//   bottom  texOffs(0, 0)   box 28 x 16 x 3, laid flat (xRot 90): x -14..14, y 3..6 (the floor plate)
//   right   texOffs(0, 35)  box 28 x 6 x 2, turned 180 deg: x -14..14, y -3..3, z -10..-8 (the near side panel)
//   front   texOffs(0, 27)  box 16 x 6 x 2, turned 90 deg: x 14..16, y -3..3 (the bow plank, seen end on)
//   back    texOffs(0, 19)  box 18 x 6 x 2, turned 270 deg: x -16..-14, y -3..3 (the stern plank, seen end on)
// From the right side the faces turned towards you are: the right panel's outer face, the floor plate's edge under
// it, and the bow and stern planks' 2-wide ends at either tip. Each copies straight (no mirror) with the stern on
// the left. The far panel, the planks' broad faces and the inside are hidden behind them; the paddles are left out.
//
// The picture: 32 x 9. Rows 0..5 the side panel (x 2..29) with the stern end (x 0..1) and bow end (x 30..31);
// rows 6..8 the floor plate's edge (x 2..29), the ends' columns see-through there.
// The floor line is y = 6: the top of the floor plate, 3 texels above the keel. A rider stands there (its lowest
// texel in row 5), the panel's 6 rows in front of its legs.
import { blank, blit } from '../compose.mjs'

export function boatSide({ boat: b }) {
  const o = blank(32, 9)
  blit(o, b, 32, 37, 28, 6, 2, 0) // the right panel's outer face (box 28 x 6 x 2 at 0,35: its +z face, turned outward)
  blit(o, b, 3, 0, 28, 3, 2, 6)   // the floor plate's edge (box 28 x 16 x 3 at 0,0: its 28 x 3 face at 3,0)
  blit(o, b, 0, 21, 2, 6, 0, 0)   // the stern plank's end (box 18 x 6 x 2 at 0,19: its -x face)
  blit(o, b, 18, 29, 2, 6, 30, 0) // the bow plank's end (box 16 x 6 x 2 at 0,27: its +x face)
  return o
}
