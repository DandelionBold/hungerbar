// the house designer shows the wood his world builds with. The build takes his
// tree's wood (look/items.js houseWood); the designer's list and picture still showed the design's named oak. Now, in a
// birch world, the list names Birch Planks, Birch Log and Birch Door (one planks entry: all four build as birch) and the
// picture draws birch tiles; the letters stay, so stored designs keep working; a world with no tree keeps the names.
import { expect, test } from 'claude-code/testing'

import * as K from '../hooks/look/kit.js'
import { COTTAGE } from '../hooks/house.ts'
import { BLOCKS, blocksFor, builtBlockOf, designerPicture } from '../hooks/screens/house-design.ts'
import { lackOf } from '../hooks/screens/house-pane.tsx'

test('in a birch world the house designer shows birch: its list, its words and its picture; no tree keeps the names', () => {
  // the list: birch names, the four planks one entry (the first letter), the letters kept
  const birch = blocksFor('birch')
  expect(birch.map((b) => b.name)).toEqual(['Air (clear)', 'Birch Planks', 'Birch Log', 'Cobblestone', 'Stone Bricks', 'Bricks', 'Sandstone', 'White Wool', 'Glass', 'Birch Door'])
  expect(birch.map((b) => b.k)).toEqual(['.', 'p', 'l', 'c', 't', 'r', 'n', 'w', 'g', 'd'])
  expect(['p', 's', 'b', 'h', 'l', 'd', 'D'].map((k) => builtBlockOf(k, 'birch').short)).toEqual(['Birch', 'Birch', 'Birch', 'Birch', 'Log', 'Door', 'Door'])
  expect(lackOf(COTTAGE, { p: 6 }, 'birch')).toBe('7 Birch Log, 6 Birch Planks, 1 Birch Door, 2 Glass')
  // a world with no tree (none, cactus): today's names, every block
  for (const w of [null, 'cactus']) expect(blocksFor(w)).toEqual(BLOCKS.map((b) => ({ ...b })))
  // the picture, with a made-up pack (no birch door yet: the oak door's picture stands in, as in the world)
  const pal = ['#203040ff', '#405060ff', '#607080ff', '#a0b0c0ff']
  const sprites: Record<string, unknown> = {}
  let i = 1
  for (const n of ['planks', 'log', 'planksBirch', 'logBirch', 'doorTop', 'doorBottom', 'glass']) {
    const s = i++
    sprites['tile.' + n] = { w: 16, h: 16, pal, rows: Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => '0123'[(x * s + y) % 4]).join('')) }
  }
  K.useTextures({ v: 2, source: { label: 'test' }, sprites } as never)
  try {
    const tiles = (wood: string | null) => {
      const list = blocksFor(wood).map((b) => b.k)
      const svg = designerPicture(2, { rows: COTTAGE, built: null, at: [2, 3], list, wood, idPrefix: 'hbh-' })
      return [...new Set([...svg.matchAll(/id="hbh-hd-x-(tile\.(?:planks|log|door)[A-Za-z]*)[-"]/g)].map((q) => q[1]!))].sort()
    }
    expect(tiles('birch')).toEqual(['tile.doorBottom', 'tile.doorTop', 'tile.logBirch', 'tile.planksBirch'])
    // (no tree: as named; the list's own Birch Planks is the only birch)
    expect(tiles(null)).toEqual(['tile.doorBottom', 'tile.doorTop', 'tile.log', 'tile.planks', 'tile.planksBirch'])
  } finally {
    K.useTextures(null)
  }
})
