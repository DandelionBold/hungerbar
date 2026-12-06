// The joke sheep machine's moving parts from their side, facing right
// Code only: no picture lives here; the pixels come from the person's own
// block textures (block/piston_side, block/end_rod), laid out as the game's block models read them.
//
// The piston (block/piston_side: rows 0..3 the head's wooden band, rows 4..15 the base). Facing right, the block is
// turned a quarter clockwise, so the band stands on the right. Extended, the game draws two models:
//   piston_base  the block without its band, 12 texels deep, the inner face toward the head
//   piston_head  the head plate (4 texels thick, its sides the band) and the arm behind it: 4 x 4 texels across,
//                16 long, its faces the band strip laid along it
// The end rod (block/end_rod: the rod's side is the strip x 0..1, y 0..14; the base's side the row x 2..5, y 6). Its
// model: a base 4 x 1 x 4 texels on the block's face, then the rod 2 x 15 x 2 out of the base's middle. On a piston's
// face, facing right: the base against the face (x 0), the rod out to x 15, at the block's middle height (y 7..8).
import { blank, get, put } from '../compose.mjs'

/** The piston's side turned a quarter clockwise (its band on the right): the texel at (x, y) of the turned block. */
const turned = (side, x, y) => get(side, y, 15 - x)

/** The extended piston's base: the turned block without its band (x 0..11), 16 x 16. */
export function pistonBaseRight({ side }) {
  const o = blank(16, 16)
  for (let y = 0; y < 16; y++) for (let x = 0; x < 12; x++) put(o, x, y, turned(side, x, y))
  return o
}
/** The piston's head facing right, 20 x 16: the arm (x 0..15, rows 6..9: the band laid along it) and the head plate
 *  (x 16..19: the turned band). Placed with the plate where the band stands on the block (retracted: x - 4 of the
 *  block, so the arm hides inside the base) or one block further (extended). */
export function pistonHeadRight({ side }) {
  const o = blank(20, 16)
  for (let t = 0; t < 4; t++) for (let x = 0; x < 16; x++) put(o, x, 6 + t, get(side, x, t))
  for (let y = 0; y < 16; y++) for (let x = 16; x < 20; x++) put(o, x, y, turned(side, x - 4, y))
  return o
}
/** The end rod lying on its side, facing right, 16 x 16: its base against the left face, the rod out to the right. */
export function endRodRight({ rod }) {
  const o = blank(16, 16)
  for (let i = 0; i < 4; i++) put(o, 0, 6 + i, get(rod, 2 + i, 6))
  for (let v = 0; v < 15; v++) for (let u = 0; u < 2; u++) put(o, 15 - v, 7 + u, get(rod, u, v))
  return o
}

// The lever on the ground, from its side (block/lever: the handle is the strip x 7..8, y 6..15, its knob the top row;
// the base is cobblestone). The model: a base 8 x 3 texels on the block's floor (seen along its length), and the handle
// 2 x 10 standing out of the base's middle, tilted 45 degrees one way when off and the other way when on.
/** The lever's base, 16 x 16: cobblestone 8 wide and 3 high on the block's floor (x 4..11, rows 13..15). */
export function leverBaseSide({ cobble }) {
  const o = blank(16, 16)
  for (let y = 0; y < 3; y++) for (let x = 0; x < 8; x++) put(o, 4 + x, 13 + y, get(cobble, 4 + x, y))
  return o
}
/** The lever's handle, 2 x 10: its knob on top; the band turns it about its foot. */
export function leverHandle({ lever }) {
  const o = blank(2, 10)
  for (let y = 0; y < 10; y++) for (let x = 0; x < 2; x++) put(o, x, y, get(lever, 7 + x, 6 + y))
  return o
}
