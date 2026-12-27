// The tamed wolf from its side, facing right: its right side towards you, its nose on the right, standing and sitting
// the way the game's wolf model poses them. Code only: no picture lives here; the pixels come from the person's own
// wolf skin (entity/wolf/wolf_tame, 64 x 32, Java Edition box UV) and, when it is given, the collar's
// (entity/wolf/wolf_collar, same layout).
//
// The model (WolfModel, model units, y down, the ground at y = 24, the nose towards -z, the wolf's right towards -x):
//   head        texOffs(0, 0)   box 6 x 6 x 4 at (-2, -3, -2), pivot (-1, 13.5, -7): y 10.5..16.5, z -9..-5
//   ears        texOffs(16, 14) box 2 x 2 x 1 at (-2 | 2, -5, 0) on the head: y 8.5..10.5, z -7..-6
//   snout       texOffs(0, 10)  box 3 x 3 x 4 at (-0.5, -0.001, -5) on the head: y 13.5..16.5, z -12..-8
//   upper_body  texOffs(21, 0)  box 8 x 6 x 7 at (-3, -3, -3), pivot (-1, 14, -3), xRot pi/2: the mane, y 10..17, z -6..0
//   body        texOffs(18, 14) box 6 x 9 x 6 at (-3, -2, -3), pivot (0, 14, 2), xRot pi/2: y 11..17, z 0..9
//   legs        texOffs(0, 18)  box 2 x 8 x 2 at (0, 0, -1), pivots (-2.5 | 0.5, 16, -4) front, (.., 16, 7) hind
//   tail        texOffs(9, 18)  box 2 x 8 x 2 at (0, 0, -1), pivot (-1, 12, 8), xRot = the wolf's tail angle
// A tame wolf's tail angle is (0.55 - 0.4 x its share of health lost) x pi: 0.55 pi at full health, the tail held out
// behind, a little above level (a wild wolf's hangs at pi/5).
// Sitting (setupAnim): upper_body pivot (-1, 16, -3) xRot 2pi/5; body pivot (0, 18, 0) xRot pi/4 (the front up, the
// rump down); tail pivot (-1, 21, 6); hind legs pivot (.., 22.7, 2) xRot 3pi/2 (laid flat on the ground, paws forward);
// front legs pivot (.., 17, -4) xRot 5.811947 (slanted forward); the head stays where it is.
//
// Seen from the side: every box only turns about x, so the face it shows is its right (-x) face, (u, v + d), d wide
// and h tall, with u running from the box's back (+z) to its front, turned by the box's xRot. Where faces overlap the
// one nearest the eye (the smallest x) wins: the mane (x -4), then head, ear and body (x -3), the near legs (-2.5), the
// snout (-1.5), the tail (-1), the far legs (0.5). The far legs stand exactly behind the near ones, so straight from
// the side only two legs show; the mane hides the head's back texel column; the head hides the snout's back one.
// The picture samples each texel at the screen texel's centre (nearest, as the game draws at one texel a pixel), so a
// turned box comes out with the game's own stair-stepped edges. The head's half-texel height (13.5) is drawn a half
// texel higher (rows from y = 10); whatever pokes into the ground (the sitting rump's corner, the front paws' toes) is
// cut at y = 24, as the block under the wolf hides it.
// Unsure: whether the model mirrors the right legs' texture (one reading of the 1.20.5+ code adds .mirror() to them;
// then the near legs would show the 2 x 8 strip at 4,20 flipped instead of 0,20 — the two differ only in fur noise).
// The adult model here is the 1.20.5..1.21 one; 26.3 is taken to keep it (its new files are the babies').
//
// The pictures (each cut tight; the bottom row is the ground row, model y 23..24; the top row is the ear's tip, y 8;
// the right edge is the snout's tip in both, so the head stays put when the two are swapped by their bottom-right):
//   wolfStand  28 x 16: the paws on the bottom row (row 15), the hind leg x 8..9, the front leg x 19..20; the body
//              rows 2..8, the legs rows 9..15; the tail's tip is the left edge (rows 2..3).
//   wolfSit    26 x 16: the head, ear and snout on the same rows as standing; the near hind leg lies along the two
//              bottom rows (x 12..19, paw forward), the front paw slants forward to the bottom row (x 20..21), the rump
//              meets the ground at x 9..11; the tail lies out behind, rows 11..13, its tip the left edge.
// With the collar given ({ wolf, collar }) its ring shows as the mane's front texel column, tinted the game's default
// red (DyeColor.RED's texture tint, 0xB02E26) the way the collar layer tints it.
import { blank, get, put, cut } from '../compose.mjs'

const PI = Math.PI
/** A box's right face: its texOffs (u, v), its height h and depth d, its corner (y0, z0) on its part, and how near the
 *  eye the face sits (x, model units; the smaller the nearer). */
const box = (u, v, h, d, y0, z0, x) => ({ u, v, h, d, y0, z0, x })
const HEAD = box(0, 0, 6, 4, -3, -2, -3)
const EAR = box(16, 14, 2, 1, -5, 0, -3)
const SNOUT = box(0, 10, 3, 4, -0.001, -5, -1.5)
const MANE = box(21, 0, 6, 7, -3, -3, -4)
const BODY = box(18, 14, 9, 6, -2, -3, -3)
const LEG = box(0, 18, 8, 2, 0, -1, -2.5) // the near (right) legs, read unmirrored (see the note on mirroring below)
const FAR_LEG = { ...LEG, x: 0.5 }       // the far (left) legs show their right face too, from behind the near ones
const TAIL = box(9, 18, 8, 2, 0, -1, -1)
const TAIL_UP = 0.55 * PI // a tame wolf at full health

// [face, pivot y, pivot z, xRot] for each pose
const STAND = [
  [FAR_LEG, 16, 7, 0], [FAR_LEG, 16, -4, 0], [TAIL, 12, 8, TAIL_UP], [SNOUT, 13.5, -7, 0],
  [LEG, 16, 7, 0], [LEG, 16, -4, 0], [BODY, 14, 2, PI / 2], [EAR, 13.5, -7, 0], [HEAD, 13.5, -7, 0], [MANE, 14, -3, PI / 2],
]
const SIT = [
  [FAR_LEG, 22.7, 2, 1.5 * PI], [FAR_LEG, 17, -4, 5.811947], [TAIL, 21, 6, TAIL_UP], [SNOUT, 13.5, -7, 0],
  [LEG, 22.7, 2, 1.5 * PI], [LEG, 17, -4, 5.811947], [BODY, 18, 0, PI / 4], [EAR, 13.5, -7, 0], [HEAD, 13.5, -7, 0],
  [MANE, 16, -3, (2 * PI) / 5],
]
const COLLAR_RED = [0xb0, 0x2e, 0x26]

export const wolfStand = ({ wolf, collar }) => sideOn(wolf, STAND, collar)
export const wolfSit = ({ wolf, collar }) => sideOn(wolf, SIT, collar)

// The canvas: column c is z = BACK - c - 0.5 (the nose's way to the right), row r is y = r + 0.5; the ground is y = 24.
const BACK = 20, W = 40, H = 24

function sideOn(wolf, pose, collar) {
  const o = blank(W, H)
  const parts = pose.map(([f, py, pz, rot], i) => ({ f, py, pz, rot, i })).sort((a, b) => b.f.x - a.f.x || a.i - b.i)
  for (const { f, py, pz, rot } of parts) face(o, wolf, f, py, pz, rot)
  if (collar) { const [, py, pz, rot] = pose.find(([f]) => f === MANE); face(o, collar, MANE, py, pz, rot, COLLAR_RED) }
  return tight(o)
}

/** Draw one box's right face, turned by rot about x around its pivot (py, pz), multiplied by tint if given. */
function face(o, tex, { u, v, h, d, y0, z0 }, py, pz, rot, tint) {
  const c = Math.cos(rot), s = Math.sin(rot)
  for (let r = 0; r < H; r++) for (let col = 0; col < W; col++) {
    const dy = r + 0.5 + 1e-6 - py, dz = BACK - col - 0.5 - pz // the nudge: a half-texel edge (the head) goes up a row
    const ly = dy * c + dz * s - y0, lz = dz * c - dy * s - z0    // back into the box's own frame
    if (ly < 0 || ly >= h || lz < 0 || lz >= d) continue
    const t = get(tex, u + Math.min(d - 1, Math.floor(d - lz)), v + d + Math.floor(ly))
    put(o, col, r, tint ? [0, 1, 2].map((k) => Math.round((t[k] * tint[k]) / 255)).concat(t[3]) : t)
  }
}

/** The picture cut to its drawn texels. */
function tight(o) {
  let x0 = o.w, y0 = o.h, x1 = -1, y1 = -1
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) if (o.px[(y * o.w + x) * 4 + 3]) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
  }
  return x1 < 0 ? blank(1, 1) : cut(o, x0, y0, x1 - x0 + 1, y1 - y0 + 1)
}
