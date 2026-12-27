// A pack the size and shape of a real import (566 pictures), built only from the mod's own drawings: every name
// the importer knows (tools/textures/names.mjs), its pixels the kit's own 16x16 tiles (look/kit.js texGrid, drawn
// with no pack in use) repeated to the sprite's size and shaded in bands (kit.js mix) until it has as many colours as
// the game's pictures of that kind tend to have. No game picture is read or held here.
//   Sizes and palettes follow the counts of a real import (not its pictures): tiles and items 16 x 16, the HUD's pieces
//   at the game's GUI sizes (the hotbar 182 x 22, the XP and boss bars 182 x 5, hearts 9 x 9), the entity
//   parts the world draws at their model sizes, the screens' pictures larger (25 of 64 x 64, a 128 x 96 and two GUI
//   backgrounds of 176 x 166 and 192 x 136), about 300,000 pixels in all; palettes about as large as the game's for each
//   group (a real import's medians: tiles 8, items 10, entities 7; the XP bar, hotbar, tooltip and paintings 120 to
//   230, two characters a pixel past 91, as the importer writes them).
import { NAMES } from '../tools/textures/names.mjs'
import * as K from '../hooks/look/kit.js'

type Sprite = { w: number; h: number; pal: string[]; rows: string[]; cpp?: 2 }
export type BigPack = { v: 2; source: { label: string }; sprites: Record<string, Sprite> }

const TILES = ['dirt', 'stone', 'sand', 'grassTop', 'leaves', 'water', 'cobble', 'planks', 'log', 'ore', 'grassSide', 'goldBlock']
const ALPHA = K.TEX_ALPHA
/** The entity parts the world draws, at their model sizes (as test/window.test.tsx's made-up pack has them). */
const ENT: Record<string, [number, number]> = {
  'ent.steveHeadSide': [8, 8], 'ent.steveHeadFace': [8, 8], 'ent.steveBodySide': [4, 12], 'ent.steveArmNear': [4, 12], 'ent.steveArmFar': [4, 12], 'ent.steveLegNear': [4, 12], 'ent.steveLegFar': [4, 12], 'ent.steveFront': [16, 32],
  'ent.wolfStand': [28, 16], 'ent.wolfSit': [26, 16], 'ent.bedSide': [32, 9], 'ent.sheep': [24, 23], 'ent.boat': [32, 9], 'ent.arrow': [16, 5], 'ent.hook': [8, 8], 'ent.bee': [12, 10],
  'ent.phBodySide': [9, 3], 'ent.phHeadSide': [5, 3], 'ent.phWingBaseTop': [6, 9], 'ent.phWingTipTop': [13, 9], 'ent.orb': [16, 16], 'ent.spyglassTube': [12, 2],
}

/** The size of a sprite: tiles and items 16 x 16, entity parts at their model sizes, the screens' pictures as a real
 *  import's (`k`: the how-many-th of those). */
function sizeOf(name: string, k: number, last: boolean[]): [number, number] {
  const g = name.split('.')[0]
  if (g === 'tile' || g === 'item') return [16, 16]
  if (g === 'heart' || g === 'food' || g === 'air' || g === 'armor') return [9, 9]
  if (g === 'effect' || g === 'mob') return [18, 18]
  if (g === 'xp' || g === 'boss') return [182, 5]
  if (g === 'hotbar') return name === 'hotbar.bar' ? [182, 22] : name === 'hotbar.selection' ? [24, 23] : [29, 24]
  if (g === 'ent') return ENT[name] ?? [16, 16]
  if (last[0]) return [176, 166]
  if (last[1]) return [192, 136]
  if (last[2]) return [128, 96]
  if (k < 25) return [64, 64]
  return k % 2 ? [32, 32] : [16, 16]
}
/** How many colours a sprite should have: about what the game's pictures of its group have. */
function coloursOf(name: string, i: number, big: boolean): number {
  const g = name.split('.')[0]
  if (big || ['xp', 'hotbar', 'tooltip', 'paint'].includes(g!)) return 120 + (i % 100)
  if (g === 'sky') return 40 + (i % 10)
  if (g === 'item') return i % 18 === 0 ? 40 + (i % 30) : 6 + (i % 10)
  if (g === 'tile') return i % 15 === 0 ? 30 + (i % 20) : 4 + (i % 8)
  if (g === 'ent') return 4 + (i % 8)
  if (g === 'widget' || g === 'stat') return 10 + (i % 20)
  return 2 + (i % 8)
}

/** One sprite: the tile's colours repeated to w x h, shaded in bands (rows, then columns), see-through here and there. */
function spriteOf(i: number, w: number, h: number, want: number): Sprite {
  const g = K.texGrid(TILES[i % TILES.length]!) as string[][]
  const tones = new Set(g.flat()).size
  const shades = Math.max(1, Math.floor(want / Math.max(1, tones)))
  const sy = Math.min(h, Math.ceil(Math.sqrt(shades))), sx = Math.min(w, Math.ceil(shades / sy))
  const pal: string[] = []
  const at = new Map<string, number>()
  const idx: number[][] = []
  for (let y = 0; y < h; y++) {
    const row: number[] = []
    for (let x = 0; x < w; x++) {
      if ((x + y) % 23 === 0 && i % 3 === 0) { row.push(-1); continue }
      const band = Math.floor((y * sy) / h) * sx + Math.floor((x * sx) / w)
      const k = shades > 1 ? 0.5 + (1.0 * band) / (sy * sx) : 1
      const c = `${K.mix(g[y % 16]![x % 16]!, k)}ff`
      let v = at.get(c)
      if (v === undefined) { v = pal.length; at.set(c, v); pal.push(c) }
      row.push(v)
    }
    idx.push(row)
  }
  const N = ALPHA.length, cpp = pal.length > N ? 2 : 1
  const enc = (v: number) => (v < 0 ? (cpp === 2 ? '..' : '.') : cpp === 1 ? ALPHA[v]! : ALPHA[Math.floor(v / N)]! + ALPHA[v % N]!)
  return { w, h, pal, rows: idx.map((r) => r.map(enc).join('')), ...(cpp === 2 ? { cpp: 2 as const } : {}) }
}

let built: BigPack | null = null
/** The pack (built once, from our own drawings: no pack is handed to the kit here). */
export function bigPack(): BigPack {
  if (built) return built
  const names = Object.entries(NAMES as Record<string, unknown>).filter(([, v]) => !(v && typeof v === 'object' && 'none' in (v as object))).map(([k]) => k)
  const screens = names.filter((n) => !/^(tile|item|ent|heart|food|air|armor|effect|mob)\./.test(n))
  const sprites: Record<string, Sprite> = {}
  K.withoutTex(names, () => {
    names.forEach((name, i) => {
      const k = screens.indexOf(name), n = screens.length
      const last = [k === n - 1, k === n - 2, k === n - 3]
      const [w, h] = sizeOf(name, k, last)
      sprites[name] = spriteOf(i, w, h, coloursOf(name, i, last.some(Boolean)))
    })
  })
  built = { v: 2, source: { label: 'test' }, sprites }
  return built
}
/** The pack as the file the importer writes. */
export const bigPackText = (): string => JSON.stringify(bigPack())
