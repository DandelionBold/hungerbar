// The house designer: what its pane offers and draws, and how a
// press changes the design. Pure: no `$`, no store (screens/house-pane.tsx keeps the design being drawn and saves it
// through house.ts and inventory.ts, the same storage and rules /hb house uses).
//   The blocks and the presets are the house code's: its letters are the
// code's (house.ts HOUSE_BLOCKS). A door is two blocks high: its bottom is painted, its top comes with it; clearing either
// half clears the door; it cannot stand in the top row.
//   The picture is the loom: a BORROWED screen. Minecraft has no house designer; the loom's
// window lends its layout and colours (copied from the game's loom picture: the pattern list 4 x 4 cells of 14 px with
// its scroller, the banner preview box and the result slot). Its list holds blocks instead of
// patterns, its banner preview the house small, and the inventory rows give way to the house's front, 16 px a block. The
// three slots on the loom's left (banner, dye, pattern) are left out, as on the page. Not in the game, ours: the pale
// blocks (the plan not built yet), the row and column numbers, the sky behind the front.
//   the picture and the names show the wood his world builds with (look/items.js
// houseWood): in a birch world the planks, the log and the door are birch. The letters stay, so stored designs keep working.
import * as K from '../look/kit.js'
import { houseTile, houseWood, itemName } from '../look/items.js'
import { COTTAGE, HOUSE_BLOCKS, HOUSE_COLS, HOUSE_ROWS, houseOrder } from '../house.ts'
import type { House } from '../house.ts'

/** The blocks the designer offers, in the old designer's order: its letter, the game's name, a short word for a square. */
export const BLOCKS: readonly { k: string; name: string; short: string }[] = [
  { k: '.', name: 'Air (clear)', short: 'air' },
  { k: 'p', name: 'Oak Planks', short: 'Oak' }, { k: 's', name: 'Spruce Planks', short: 'Spruce' },
  { k: 'b', name: 'Birch Planks', short: 'Birch' }, { k: 'h', name: 'Cherry Planks', short: 'Cherry' },
  { k: 'l', name: 'Oak Log', short: 'Log' }, { k: 'c', name: 'Cobblestone', short: 'Cobble' },
  { k: 't', name: 'Stone Bricks', short: 'Stone' }, { k: 'r', name: 'Bricks', short: 'Brick' },
  { k: 'n', name: 'Sandstone', short: 'Sand' }, { k: 'w', name: 'White Wool', short: 'Wool' },
  { k: 'g', name: 'Glass', short: 'Glass' }, { k: 'd', name: 'Oak Door', short: 'Door' },
]
/** The old designer's presets, in its order. */
export const PRESETS: readonly { name: string; rows: readonly string[] }[] = [
  { name: 'Starter hut', rows: ['.......', '.......', '..ccc..', '..cDc..', '..cdc..'] },
  { name: 'Cottage', rows: COTTAGE },
  { name: 'Stone house', rows: ['.ttttt.', '.tgtgt.', '.ttttt.', '.ttDtt.', '.ttdtt.'] },
  { name: 'Tower', rows: ['..ccc..', '..cgc..', '..ccc..', '..cDc..', '..cdc..'] },
  { name: 'Cherry hut', rows: ['..lll..', '.lhhhl.', '.hghgh.', '.hhDhh.', '.hhdhh.'] },
  { name: 'Desert hut', rows: ['.......', '.nnnnn.', '.ngngn.', '.nnDnn.', '.nndnn.'] },
  { name: 'Brick shop', rows: ['rrrrrrr', 'rgggggr', 'rrrrrrr', 'rggDggr', 'rggdggr'] },
  { name: 'Snow hut', rows: ['.......', '..www..', '.wwwww.', '.wgDgw.', '.wwdww.'] },
  { name: 'Empty', rows: ['.......', '.......', '.......', '.......', '.......'] },
]
export const EMPTY_ROWS: readonly string[] = PRESETS[PRESETS.length - 1]!.rows

const byK = new Map(BLOCKS.map((b) => [b.k, b]))
/** A letter's block (a door's top is the door). */
export const blockOf = (k: string) => byK.get(k === 'D' ? 'd' : k) ?? byK.get('.')!
/** The letters of a wood, as the items they name (inventory.ts HOUSE_ITEMS). */
const WOOD_ITEM: Readonly<Record<string, string>> = { p: 'planks', s: 'planksSpruce', b: 'planksBirch', h: 'planksCherry', l: 'log', d: 'door', D: 'door' }
/** A letter's block as his world builds it: in a world whose tree is `wood` the planks, log and door take
 *  its wood's name ("Birch Planks"), by the rule of look/items.js houseWood. A world with no tree keeps the
 *  names. Pure. */
export function builtBlockOf(k: string, wood?: string | null): { k: string; name: string; short: string } {
  const b = blockOf(k), id = WOOD_ITEM[k]
  const own = id ? houseWood(id, wood) : id
  if (!id || own === id) return b
  const name = itemName(own!)
  return { k: b.k, name, short: k === 'l' || k === 'd' || k === 'D' ? b.short : name.split(' ')[0]! }
}
/** The designer's blocks as his world builds them: a block built the same as one before it is left out (in a birch
 *  world the four planks are all Birch Planks: one entry, the first letter). Pure. */
export function blocksFor(wood?: string | null): { k: string; name: string; short: string }[] {
  const seen = new Set<string>()
  return BLOCKS.map((b) => builtBlockOf(b.k, wood)).filter((b) => !seen.has(b.name) && !!seen.add(b.name))
}
/** A design by its preset's name, else "your own design". Pure. */
export function designName(rows: readonly string[] | null | undefined): string {
  if (!rows) return 'no house'
  const p = PRESETS.find((x) => x.rows.join('/') === rows.join('/'))
  return p ? (p.name === 'Empty' ? 'an empty front' : `the ${p.name}`) : 'your own design'
}

/** The design with square (r from the top, c from the left) painted with letter k, or null when it cannot be: a door
 *  in the top row (its top would stand outside the front). Painting a door's half, or over it, clears that door. Pure. */
export function paintRows(rows: readonly string[], r: number, c: number, k: string): string[] | null {
  if (r < 0 || r >= HOUSE_ROWS || c < 0 || c >= HOUSE_COLS || !byK.has(k)) return null
  const g = rows.map((x) => x.split(''))
  const clearDoor = (rr: number) => {
    const at = g[rr]?.[c]
    if (at === 'd' && rr > 0 && g[rr - 1]![c] === 'D') g[rr - 1]![c] = '.'
    if (at === 'D' && rr < HOUSE_ROWS - 1 && g[rr + 1]![c] === 'd') g[rr + 1]![c] = '.'
  }
  if (k === 'd') {
    if (r === 0) return null
    clearDoor(r)
    clearDoor(r - 1)
    g[r]![c] = 'd'
    g[r - 1]![c] = 'D'
  } else {
    clearDoor(r)
    g[r]![c] = k
  }
  return g.map((x) => x.join(''))
}

/** How many of each block a design takes (a door: one, its bottom). Pure. */
export function usesOf(rows: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [, , k] of houseOrder([...rows])) out[k] = (out[k] ?? 0) + 1
  return out
}

/** The squares this session has built already, while the design is its house: the first `built` blocks in building
 *  order (a door's top with its bottom). Another design has none built here (saved for this session, it starts from its
 *  first block). Pure. */
export function builtCells(h: House | null, rows: readonly string[]): boolean[][] {
  const out = Array.from({ length: HOUSE_ROWS }, () => Array<boolean>(HOUSE_COLS).fill(false))
  if (!h || h.rows.join('/') !== rows.join('/')) return out
  const order = houseOrder(h.rows)
  for (const [r, c, k] of order.slice(0, Math.min(h.built, order.length))) {
    out[r]![c] = true
    if (k === 'd' && r > 0 && h.rows[r - 1]![c] === 'D') out[r - 1]![c] = true
  }
  return out
}

// ---------- the picture ----------
/** The loom's colours (the game's loom picture): the list's and the banner box's browns, the slots' greys. */
const LOOM = { dark: '#211D17', mid: '#51493A', light: '#6B614C', frame: '#373737', track: '#8B8B8B', white: '#FFFFFF' }
/** The loom's pattern cell, 14 x 14 (gui/sprites/container/loom/pattern and pattern_selected): its edges and its face. */
const CELL_ROWS = ['AAAAAAAAAAAAAB', ...Array<string>(12).fill('ABBBBBBBBBBBBC'), 'BCCCCCCCCCCCCC']
const CELL = { A: '#E0CA9F', B: '#A09172', C: '#544C3B' }
const CELL_SELECTED = { A: LOOM.dark, B: LOOM.mid, C: LOOM.light }
/** The loom's scroller, 12 x 15 (gui/sprites/container/loom/scroller). */
const SCROLLER = ['AAAAAAAAAAAB', ...Array.from({ length: 13 }, (_, i) => (i % 2 ? 'ACBBBBBBBBCD' : 'ACCCCCCCCCCD')), 'BDDDDDDDDDDD']
const SCROLLER_PAL = { A: '#FFFFFF', B: '#8B8B8B', C: '#C6C6C6', D: '#555555' }

/** A box as the loom draws its list, its banner box and its slots: top and left edges, face, bottom and right edges (the
 *  two odd corners take the face). */
function inset(x: number, y: number, w: number, h: number, tl: string, face: string, br: string): string {
  return K.rect(x, y, w - 1, 1, tl) + K.rect(x, y + 1, 1, h - 2, tl) + K.rect(x + w - 1, y, 1, 1, face) + K.rect(x, y + h - 1, 1, 1, face) +
    K.rect(x + 1, y + 1, w - 2, h - 2, face) + K.rect(x + w - 1, y + 1, 1, h - 1, br) + K.rect(x + 1, y + h - 1, w - 2, 1, br)
}

/** Without a pack: a block's colour, or the kit's own tile (planks, log, cobblestone). */
const OWN: Readonly<Record<string, { tile?: string; k?: number; fill?: string }>> = {
  p: { tile: 'planks' }, s: { tile: 'planks', k: 0.62 }, b: { tile: 'planks', k: 1.28 }, h: { fill: '#E3B4AE' }, l: { tile: 'log' }, c: { tile: 'cobble' },
  t: { tile: 'stone' }, r: { fill: '#965A46' }, n: { fill: '#D8CB98' }, w: { fill: '#E9ECEC' }, g: { fill: '#CDEBF5' }, d: { fill: '#8C6A3A' }, D: { fill: '#8C6A3A' },
}
/** Without a pack, the built wood's planks are drawn as that wood's letter. */
const PLANKS_K: Readonly<Record<string, string>> = { planks: 'p', planksSpruce: 's', planksBirch: 'b', planksCherry: 'h' }
/** A block's 16 x 16 face as a def, of the wood his world builds with (his game's tile of that wood; until the pack has it, the named one, as the world drawing does; else ours). Returns its href. */
function tileOfWood(d: K.Defs, k: string, wood?: string | null): string {
  const named = HOUSE_BLOCKS[k] ?? 'planks', name = houseTile(named, wood), ok = PLANKS_K[name] ?? k
  return K.sprite(d, 'tile.' + name, () => (name !== named ? K.sprite(d, 'tile.' + named) : null) ?? d.add('own-' + ok, (id) => {
    const o = OWN[ok] ?? { fill: '#7F7F7F' }
    let s = o.tile ? K.gridPaths(K.texGrid(o.tile), 0, 0, o.k ?? 1) : K.rect(0, 0, 16, 16, o.fill ?? '#7F7F7F', k === 'g' ? 'fill-opacity=".4"' : '')
    if (k === 'g') s += K.rect(0, 0, 16, 1, '#E8F4FA') + K.rect(0, 15, 16, 1, '#E8F4FA') + K.rect(0, 1, 1, 14, '#E8F4FA') + K.rect(15, 1, 1, 14, '#E8F4FA')
    if (k === 'd' || k === 'D') s += K.rect(0, 0, 16, 1, '#5E4424') + K.rect(0, 0, 1, 16, '#5E4424') + K.rect(15, 0, 1, 16, '#5E4424')
    return `<g id="${id}">${s}</g>`
  }))!
}
/** A block in the loom's list: a door as the game's door item of his wood (the oak door standing in until the pack has
 *  it), any other as its face. */
function iconOf(d: K.Defs, k: string, wood?: string | null): string {
  if (k !== 'd') return tileOfWood(d, k, wood)
  const door = houseWood('door', wood)
  return K.tex('item.' + door) ? K.item(d, door) : K.tex('item.door') ? K.item(d, 'door') : tileOfWood(d, k, wood)
}
/** A def placed at x, y, scaled by s (a block face or an item, 16 x 16). */
const place = (href: string, x: number, y: number, s = 1): string => (s === 1 ? K.use(href, x, y) : `<use href="${href}" transform="matrix(${s} 0 0 ${s} ${x} ${y})"/>`)

export type DesignerPicture = {
  /** The design drawn (five rows of seven letters, top first). */
  rows: readonly string[]
  /** The squares built already (builtCells): drawn solid; the rest of the design pale. Null: all pale. */
  built?: readonly (readonly boolean[])[] | null
  /** The square picked [row from the top, column], or null. */
  at?: readonly [number, number] | null
  /** The letters the loom's list offers, in order. */
  list: readonly string[]
  /** His tree's wood: the planks, log and door are drawn of it. None (no tree): as named. */
  wood?: string | null
  idPrefix?: string
}

/** The house designer's window, the loom borrowed (see the top of this file): 184 x 180 GUI px, times scale. Pure. */
export function designerPicture(scale: number, o: DesignerPicture): string {
  const d = new K.Defs((o.idPrefix || '') + 'hd')
  const W = 176 + 8, H = 172 + 8, X = 4, Y = 4
  const rows = o.rows, at = o.at ?? null, wood = o.wood ?? null
  const tileOf = (dd: K.Defs, k: string) => tileOfWood(dd, k, wood)
  // the game dims the world behind an open screen
  let b = `<rect width="${W}" height="${H}" fill="#000" fill-opacity=".6"/>`
  b += K.panel(X, Y, 176, 172, K.C.panel, d)
  b += K.text('House', X + 8, Y + 6, { defs: d, color: K.C.title, shadow: false })
  // the loom's list: 4 x 4 cells of 14 px, the block at the picked square lit (the loom's selected pattern)
  b += inset(X + 59, Y + 12, 58, 58, LOOM.frame, LOOM.mid, LOOM.light)
  const lit = at ? (rows[at[0]]?.[at[1]] === 'D' ? 'd' : rows[at[0]]?.[at[1]] ?? null) : null
  // (lit by the block as built: in a birch world a Spruce Planks square lights the list's one Birch Planks)
  const litName = lit === null || !byK.has(lit) ? null : builtBlockOf(lit, wood).name
  const cell = d.add('lc', (id) => `<g id="${id}">${K.pixels(CELL_ROWS, CELL)}</g>`)
  const cellSel = d.add('lcs', (id) => `<g id="${id}">${K.pixels(CELL_ROWS, CELL_SELECTED)}</g>`)
  o.list.slice(0, 16).forEach((k, i) => {
    const x = X + 60 + (i % 4) * 14, y = Y + 13 + Math.floor(i / 4) * 14
    b += K.use(builtBlockOf(k, wood).name === litName ? cellSel : cell, x, y) + (k === '.' ? '' : place(iconOf(d, k, wood), x + 1, y + 1, 0.75))
  })
  b += inset(X + 118, Y + 12, 14, 58, LOOM.frame, LOOM.track, LOOM.white) + K.pixels(SCROLLER, SCROLLER_PAL, X + 119, Y + 13)
  // the banner's preview box: the design small, 2 px a block, as the loom shows the banner it will make
  b += inset(X + 141, Y + 8, 20, 40, LOOM.dark, LOOM.mid, LOOM.light)
  rows.forEach((row, r) => [...row].forEach((k, c) => { if (k !== '.') b += place(tileOf(d, k), X + 145 + c * 2, Y + 24 + r * 2, 0.125) }))
  // the result slot, empty: the house is built in the world, one block for each edit Claude makes
  b += inset(X + 138, Y + 52, 26, 26, LOOM.frame, LOOM.track, LOOM.white)
  // the house's front, 16 px a block, on the sky: built blocks solid, the rest of the plan pale; the picked square framed
  // in the dark of the loom's selected cell, as its block is lit in the list (the game's slot highlight, white, was lost
  // on a pale block)
  const S = 16, gx = X + 31, gy = Y + 86
  b += inset(gx - 1, gy - 1, HOUSE_COLS * S + 2, HOUSE_ROWS * S + 2, LOOM.frame, '#9FC3F0', LOOM.white)
  for (let c = 1; c < HOUSE_COLS; c++) b += `<rect x="${gx + c * S}" y="${gy}" width=".4" height="${HOUSE_ROWS * S}" fill="#fff" fill-opacity=".45"/>`
  for (let r = 1; r < HOUSE_ROWS; r++) b += `<rect x="${gx}" y="${gy + r * S}" width="${HOUSE_COLS * S}" height=".4" fill="#fff" fill-opacity=".45"/>`
  for (let c = 0; c < HOUSE_COLS; c++) b += K.text(String(c + 1), gx + c * S + 8, gy - 9, { defs: d, color: K.C.title, shadow: false, align: 'center' })
  for (let r = 0; r < HOUSE_ROWS; r++) b += K.text(String(HOUSE_ROWS - r), gx - 4, gy + r * S + 4, { defs: d, color: K.C.title, shadow: false, align: 'right' })
  // (washed pale, not see-through: the sky through a see-through oak plank read as stone; glass, see-through itself, at half)
  const faded = (k: string) => d.add('fade-' + k, (id) => (k === 'g' ? `<g id="${id}" opacity=".5">${K.use(tileOf(d, k))}</g>` : `<g id="${id}">${K.use(tileOf(d, k))}<rect width="16" height="16" fill="#FFF" fill-opacity=".5"/></g>`))
  rows.forEach((row, r) => [...row].forEach((k, c) => {
    const href = k === '.' ? null : o.built?.[r]?.[c] ? tileOf(d, k) : faded(k)
    if (href) b += K.use(href, gx + c * S, gy + r * S)
  }))
  if (at && at[0] >= 0 && at[0] < HOUSE_ROWS && at[1] >= 0 && at[1] < HOUSE_COLS) {
    // (a light line inside the dark one, so the frame reads on a dark log as on the sky)
    const ring = (i: number, f: string, x = '') => K.rect(i, i, S - 2 * i, 1, f, x) + K.rect(i, S - 1 - i, S - 2 * i, 1, f, x) + K.rect(i, i + 1, 1, S - 2 - 2 * i, f, x) + K.rect(S - 1 - i, i + 1, 1, S - 2 - 2 * i, f, x)
    const pick = d.add('pick', (id) => `<g id="${id}">${ring(0, LOOM.dark)}${ring(1, LOOM.white, 'fill-opacity=".7"')}</g>`)
    b += K.use(pick, gx + at[1] * S, gy + at[0] * S)
  }
  return K.svgDoc(W, H, scale, d, b)
}
