// Our own drawings for the menu over the window, for a person without the game's pictures: Steve, his things, the house's
// blocks. As pixels in the pack's own form. Shapes in a few letters, coloured per thing; blocks as cubes of our own tiles.
import * as K from './look/kit.js'

export type OwnPicture = { w: number; h: number; pal: string[]; rows: string[]; cpp?: undefined; nine?: undefined }
type Grid = (string | null)[][]

function packed(g: Grid): OwnPicture {
  const pal: string[] = []
  const rows = g.map((r) => r.map((c) => { if (!c) return '.'; let i = pal.indexOf(c); if (i < 0) i = pal.push(c) - 1; return K.TEX_ALPHA[i]! }).join(''))
  return { w: g[0]!.length, h: g.length, pal, rows }
}
const shaded = (hex: string, by: number) => `#${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by))).toString(16).padStart(2, '0')).join('')}`

// ---------- blocks ----------
/** Tiles the kit has no drawing of: a colour, and the course its joints run in. */
const FLAT: Record<string, string> = {
  planksSpruce: '#7A5A35', planksBirch: '#D7C185', planksCherry: '#E3B4AE', planksAcacia: '#AD5D32', stoneBricks: '#7B7B7B', cobble: '#7F7F7F', bricks: '#965A46', sandstone: '#D8CB98', sand: '#DBCFA0', redSand: '#BE6621',
  logBirch: '#D8D5CB', logSpruce: '#3B2712', logCherry: '#37202B', logAcacia: '#676157', goldBlock: '#F7D33E', snow: '#F4FBFB', craftingTable: '#A2834F', furnace: '#6E6E6E', whiteWool: '#E9ECEC', pumpkin: '#D9811F', stone: '#7D7D7D',
}
const PLAIN = new Set(['whiteWool', 'snow', 'sand', 'redSand', 'goldBlock', 'stone'])
function tile(what: string): Grid | null {
  if (what === 'glass') return Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => (x % 15 === 0 || y % 15 === 0 ? '#CDEBF5' : x + y === 9 || x + y === 10 ? '#FFFFFF' : null)))
  if (/^door/.test(what)) return door(what)
  const c = FLAT[what] ?? (/^log/.test(what) ? '#6B5232' : null)
  if (!c) return what === 'planks' || what === 'dirt' || what === 'grassTop' ? K.texGrid(what) : null
  const dark = shaded(c, 0.74), soft = shaded(c, 0.92)
  return Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => {
    if (/^log/.test(what)) return (x * 7 + (y >> 2) * 3) % 5 === 0 ? dark : (x + y) % 7 === 0 ? soft : c
    if (what === 'pumpkin') return x % 5 === 0 ? dark : c
    if (what === 'craftingTable') return x % 15 === 0 || y === 0 ? shaded(c, 0.5) : (x > 3 && x < 6 && y > 4 && y < 13) || (x > 8 && x < 13 && y > 4 && y < 7) ? '#8F8F8F' : y % 4 === 3 ? dark : c
    if (what === 'furnace') return y > 8 && y < 14 && x > 3 && x < 12 ? '#1C1C1C' : x % 15 === 0 || y % 15 === 0 || y === 7 ? dark : c
    if (PLAIN.has(what)) return (x * 5 + y * 3) % 11 === 0 ? soft : c
    return y % 4 === 3 || x === ((y >> 2) % 2) * 8 + 3 ? dark : (x * 5 + y * 3) % 11 === 0 ? soft : c
  }))
}
const WOOD: Record<string, string> = { '': '#A2834F', Birch: '#D7C185', Spruce: '#7A5A35', Cherry: '#E3B4AE', Acacia: '#AD5D32' }
/** A door's half: panels in a frame, the upper one with its window, a handle. */
function door(what: string): Grid {
  const wood = WOOD[/(Birch|Spruce|Cherry|Acacia)/.exec(what)?.[1] ?? '']!, dark = shaded(wood, 0.7), top = /Top/.test(what)
  return Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => {
    if (x === 0 || x === 15 || (top && y === 0) || (!top && y === 15)) return dark
    if (!top && y < 3 && x === 12) return '#4A4A4A'
    const inside = (x > 2 && x < 7) || (x > 8 && x < 13)
    if (inside && y > 3 && y < 13) return top ? (y === 4 || y === 12 || x === 3 || x === 6 || x === 9 || x === 12 ? dark : '#BFE3F2') : y === 4 || x === 3 || x === 9 ? dark : shaded(wood, 0.88)
    return wood
  }))
}
/** A block as a slot shows it: its top and two sides, 16 x 16. */
function cube(top: Grid, side: Grid): Grid {
  const g: Grid = Array.from({ length: 16 }, () => Array<string | null>(16).fill(null))
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const a = (x + 0.5) / 8, b = (y + 0.5) / 4, u = (a + b - 1) / 2, v = (b - a + 1) / 2
    if (u >= 0 && u < 1 && v >= 0 && v < 1) { g[y]![x] = top[Math.floor(v * 16)]![Math.floor(u * 16)] ?? null; continue }
    const left = x < 8, s = left ? x + 0.5 : x - 7.5, t = y + 0.5 - (left ? 4 + s / 2 : 8 - s / 2)
    if (t < 0 || t >= 8) continue
    const c = side[Math.floor(t * 2)]![Math.floor(s * 2)]
    g[y]![x] = c ? shaded(c, left ? 0.78 : 0.6) : null
  }
  return g
}

// ---------- things ----------
/** o: the outline, a: the thing's colour, b: its shade, c: its light, d and e: a second colour and its shade. */
const SHAPES: Record<string, string[]> = {
  loaf: ['................', '................', '................', '..........ooo...', '........oocaao..', '......oocadaao..', '.....ocaadaaao..', '....ocadaaaabo..', '...ocaadaaabo...', '..ocadaaaabo....', '..oaadaaabo.....', '..oaaaabbo......', '...obbboo.......', '....ooo.........', '................', '................'],
  fish: ['................', '................', '................', '.....ooooo...o..', '....ocaaaao.oao.', '...ocaaaaaaoaao.', '..oaoaaaaaaaabo.', '..oaaaaaaaaabo..', '..oaaaaaaaaabo..', '...obbaaaabaabo.', '....obbbbbo.obo.', '.....ooooo...o..', '................', '................', '................', '................'],
  round: ['................', '.........d......', '........d.......', '.....oooeooo....', '....oaaaeaaao...', '...oacaaaaaabo..', '...occaaaaaabo..', '...oacaaaaaabo..', '...oaaaaaaaabo..', '...oaaaaaaabbo..', '....oaaaaabbo...', '....obaaabbbo...', '.....obbobbo....', '......oo.oo.....', '................', '................'],
  lump: ['................', '................', '................', '......oooo......', '....oocaaao.....', '...ocaaaaabo....', '...oaacaaabbo...', '..oaaaaabaabo...', '..oaabaaaaaabo..', '..obaaaacaaabo..', '...obaaaaabbo...', '...obbaaabbo....', '....oobbboo.....', '......ooo.......', '................', '................'],
  dust: ['................', '................', '................', '................', '.......a........', '......aca.......', '.....aacaa..a...', '....aacaaba.....', '...aaaabaaaa....', '..acaaaaacaab...', '..aabaacaaabb...', '.baaaaabaaaabb..', '..bbbaaabbbbb...', '................', '................', '................'],
  sheaf: ['................', '...a...c...a....', '..aca.aca.aca...', '..aba.aba.aba...', '...a.caac.a.....', '...bacaacab.....', '....bacaab......', '.....baab.......', '....oddddo......', '.....baab.......', '....baabab......', '....babbab......', '...ba.ba.ab.....', '...b..b...b.....', '................', '................'],
  cane: ['................', '......cb..cb....', '..cb..aab.ab....', '..ab.aaab.ab....', '..ab..ab..ba....', '..ba..ab..ab....', '..ab..ba..ab....', '..ab..ab..ab....', '..ba..ab..ba....', '..ab..ba..ab....', '..ab..ab..ab....', '..ba..ab..ba....', '..ab..ba..ab....', '..ab..ab..ab....', '................', '................'],
  flower: ['................', '................', '.....aa.aa......', '....acaaaba.....', '....aaaddaa.....', '.....aaddab.....', '....abaaaba.....', '.....bb.bb......', '.......e........', '....e..e..e.....', '....ee.e.ee.....', '.....eeeee......', '.......e........', '.......e........', '................', '................'],
  sapling: ['................', '......aca.......', '....acaaab......', '...aaabacaa.....', '..acaaaaabaa....', '..aabacaaaab....', '...aaaabaabb....', '....baaadab.....', '......adb.......', '.......d........', '......dd........', '.......de.......', '.......d........', '......dde.......', '................', '................'],
  boat: ['................', '................', '................', '................', '................', '.oo..........oo.', '.oao........oao.', '.ocaoooooooocao.', '.oaccccccccccao.', '..oaaaaaaaaaao..', '..obbbbbbbbbbo..', '...obaaaaaabo...', '....oooooooo....', '................', '................', '................'],
  ladder: ['...ob......ob...', '...oaccccccab...', '...obbbbbbbob...', '...oa......ab...', '...oa......ab...', '...oaccccccab...', '...obbbbbbbob...', '...oa......ab...', '...oa......ab...', '...oaccccccab...', '...obbbbbbbob...', '...oa......ab...', '...oa......ab...', '...oaccccccab...', '...obbbbbbbob...', '...ob......ob...'],
  stick: ['................', '................', '............oo..', '...........oao..', '..........oao...', '.........oab....', '........oab.....', '.......oab......', '......oab.......', '.....oab........', '....oab.........', '...oab..........', '..oab...........', '..oo............', '................', '................'],
  arrow: ['................', '............ddd.', '...........ddde.', '..........oadde.', '.........oa.de..', '........oa......', '.......oa.......', '......oa........', '.....oa.........', '..c.oa..........', '..cca...........', '.cccc...........', '..ccc...........', '...c............', '................', '................'],
  torch: ['................', '................', '................', '.......cc.......', '......cddc......', '......dddd......', '.......ee.......', '.......ab.......', '.......ab.......', '.......ab.......', '.......ab.......', '.......ab.......', '.......ab.......', '.......ab.......', '................', '................'],
  rod: ['.............oo.', '............oa..', '...........oa.d.', '..........oa..d.', '.........oa...d.', '........oa....d.', '.......oa.....d.', '......oa......d.', '.....oa.......d.', '....oa........d.', '...oa.........d.', '..oab........dd.', '..oo.........d..', '................', '................', '................'],
  bow: ['................', '......oooooo....', '.....oaaaaado...', '....oab....do...', '...oab....d.....', '..oab....d......', '..oa....d.......', '..oa...d........', '..oa..d.........', '..oa.d..........', '..oad...........', '..odo...........', '...o............', '................', '................', '................'],
  fire: ['................', '.......d........', '......dd..d.....', '..d...dcd.d.....', '..dd.dccd.dd....', '...ddccccdcd....', '...dccccccd.....', '....deecced.....', '..oaadeeedaao...', '..obaaaaaaabo...', '.oaaobbbbbbaao..', '.obaaaaaaaaabo..', '..oobbbbbbboo...', '................', '................', '................'],
  cake: ['................', '................', '................', '....cccccccc....', '...ccdcccdccc...', '..cccccdccccdc..', '..cdccccccdccc..', '..occcccccccco..', '..oacacaacacao..', '..oaaaaaaaaaao..', '..obbbbbbbbbbo..', '..oaaaaaaaaaao..', '...oobbbbbboo...', '.....oooooo.....', '................', '................'],
  paper: ['................', '..........oo....', '........ooaco...', '......oocaaao...', '....oocaaaaaco..', '..oocaabaaaaao..', '..ocaaaaabaaaco.', '..oaabaaaaaaaao.', '...oaaaabaaacoo.', '...ocaaaaaaoo...', '....oaabaoo.....', '....ocaoo.......', '.....oo.........', '................', '................', '................'],
  egg: ['................', '................', '.......oo.......', '......occo......', '.....ocaaao.....', '.....ocaaao.....', '....ocaaaaao....', '....oaaaaabo....', '....oaaaaabo....', '....oaaaabbo....', '.....oaabbo.....', '......oooo......', '................', '................', '................', '................'],
}
/** Each thing: its shape, its colour, and the shape's second colour. */
const THINGS: Record<string, [string, string, string?]> = {
  bread: ['loaf', '#C68A3A', '#8A5A20'], salmon: ['fish', '#B5514B'], cookedSalmon: ['fish', '#D8743C'], cod: ['fish', '#C9A57E'], cookedCod: ['fish', '#E0C38E'], rottenFlesh: ['lump', '#A3502C'],
  apple: ['round', '#D8232F', '#4B7A2A'], goldenApple: ['round', '#F2C73A', '#6B8F2A'], sweetBerries: ['round', '#A8201F', '#3F7A2C'], coal: ['lump', '#3A3A3A'], rawIron: ['lump', '#D8AF93'], rawGold: ['lump', '#F0C043'], rawCopper: ['lump', '#C1693F'],
  boneMeal: ['dust', '#DEDEE6'], wheatSeeds: ['dust', '#6F9A2C'], pumpkinSeeds: ['dust', '#E3DCB0'], wheat: ['sheaf', '#D5B345', '#8A6A1E'], sugarCane: ['cane', '#8FC25B'],
  poppy: ['flower', '#D92B20', '#2A2A2A'], dandelion: ['flower', '#F6D836', '#E0A81C'], azureBluet: ['flower', '#E8EAF0', '#E6D34A'], oxeyeDaisy: ['flower', '#F1F1F1', '#F1C72E'], cornflower: ['flower', '#466AEB', '#2A3F9A'],
  sapling: ['sapling', '#4F8A2E', '#7A5A35'], saplingBirch: ['sapling', '#7FA84A', '#D8D5CB'], saplingSpruce: ['sapling', '#3E6A46', '#4A3018'], saplingCherry: ['sapling', '#E9A6C4', '#4A2C38'], saplingAcacia: ['sapling', '#7D9A2A', '#8A6A4A'],
  boat: ['boat', WOOD['']!], boatBirch: ['boat', WOOD.Birch!], boatSpruce: ['boat', WOOD.Spruce!], boatCherry: ['boat', WOOD.Cherry!], boatAcacia: ['boat', WOOD.Acacia!],
  ladder: ['ladder', '#A2834F'], stick: ['stick', '#8A6A3C'], arrow: ['arrow', '#8A6A3C', '#E6E6E6'], torch: ['torch', '#8A6A3C', '#FFB32C'], fishingRod: ['rod', '#8A6A3C', '#C8C8C8'], bow: ['bow', '#8A6A3C', '#D8D8D8'],
  campfire: ['fire', '#6B5232', '#F08A24'], cake: ['cake', '#A9682F', '#D92B20'], paper: ['paper', '#ECECEC'], egg: ['egg', '#E3D3A4'], snowball: ['egg', '#F3FAFA'],
}
const LIGHT: Record<string, string> = { arrow: '#9A9A9A', torch: '#FFF2A0', fire: '#FFE27A', cake: '#FFFFFF' }
function thing(id: string): Grid | null {
  const t = THINGS[id]
  if (!t) return null
  const [shape, a, d] = t
  const second = shape === 'flower' ? { d: d!, e: '#3F7A2C' } : d ? { d, e: shaded(d, 0.75) } : { d: shaded(a, 0.6), e: shaded(a, 0.5) }
  const ink: Record<string, string> = { o: shaded(a, 0.35), a, b: shaded(a, 0.75), c: LIGHT[shape] ?? shaded(a, 1.25), ...second }
  return SHAPES[shape]!.map((r) => Array.from({ length: 16 }, (_, x) => ink[r[x] ?? '.'] ?? null))
}
const TIERS: Record<string, string> = { wood: '#896727', stone: '#8A8A8A', copper: '#D07A50', iron: '#D8D8D8', gold: '#F0D43A', diamond: '#3FD8CC', netherite: '#4C444A', onyx: '#3A3346' }
function tool(what: string): Grid | null {
  const rows = K.toolRows(what), c = TIERS[/-([a-z]+)$/.exec(what)?.[1] ?? '']
  if (!rows || !c) return null
  const ink: Record<string, string> = { l: shaded(c, 1.2), m: c, d: shaded(c, 0.7), o: shaded(c, 0.35), w: '#896727', W: '#5E4520' }
  return rows.map((r) => [...r].map((ch) => ink[ch] ?? null))
}

// ---------- Steve, as he faces you ----------
const STEVE_INK: Record<string, string> = { H: '#3B2A1A', S: '#C8946E', s: '#A9775A', E: '#3D3A8C', W: '#E8E8E8', C: '#13A3A3', c: '#0E7E7E', L: '#3B3D9E', l: '#2C2E78', G: '#555555' }
const STEVE = ['....HHHHHHHH....', '....HHHHHHHH....', '....HSSSSSSH....', '....SSSSSSSS....', '....SWESSEWS....', '....SSSssSSS....', '....SSsSSsSS....', '....SSssssSS....',
  ...Array<string>(4).fill('CCCCCCCCCCCCCCCC'), ...Array<string>(8).fill('SSSScCCCCCCcSSSS'), ...Array<string>(10).fill('....LLLllLLL....'), ...Array<string>(2).fill('....GGGGGGGG....')]

const made = new Map<string, OwnPicture | null>()
/** Our own drawing by the picture's name (item.<thing>, tile.<block>, ent.steveFront); null: we have none. */
export function ownDrawing(name: string): OwnPicture | null {
  if (!made.has(name)) {
    const [kind, what = ''] = name.split('.')
    let g: Grid | null = null
    if (name === 'ent.steveFront') g = STEVE.map((r) => [...r].map((ch) => STEVE_INK[ch] ?? null))
    else if (kind === 'tile') g = tile(what)
    else if (kind === 'effect') g = SHAPES.round!.map((r) => [...r].map((ch) => ({ o: '#1B4F6B', a: '#5FB8E8', b: '#3F8FBF', c: '#D8F2FF' })[ch] ?? null))
    else if (kind === 'item') {
      const face = thing(what) || tool(what) ? null : tile(what)
      g = thing(what) ?? tool(what) ?? (/^door/.test(what) ? face : face && cube(/^log/.test(what) || what === 'craftingTable' ? tile('planks')! : what === 'furnace' ? tile('stone')! : face, face))
    }
    made.set(name, g && packed(g))
  }
  return made.get(name)!
}
