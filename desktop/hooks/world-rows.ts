// The Options rows of the combined band that look/screens.js does not list yet: the World group on the Sky and World
// page (every opts.world key look/world.js reads), the pull request and the click hint on the HUD page, and the Mobs
// texture piece (the importer's ent.* pictures). OPTION_PAGES is the one list the Options pictures and options.ts
// read, so these are added to it once, at load, before options.ts reads it; a row the look already lists (the same
// key) is left as the look has it. Plain data: the values, the tips and the defaults look/world.js and look/hud.js use.
import { OPTION_PAGES } from './look/screens.js'
import type { OptionPage, OptionRow } from './look/screens.js'

const ONOFF = [{ value: true, label: 'ON' }, { value: false, label: 'OFF' }]
const world = (key: string, label: string, values: OptionRow['values'], def: OptionRow['def'], tip: string): OptionRow =>
  ({ key, label, values, def, tip, group: 'World' }) as OptionRow

/** The World group: each row is one key of the look's opts.world, with the look's own default. */
export const WORLD_ROWS: readonly OptionRow[] = [
  world('worldScale', 'Scale', [{ value: 'far', label: 'Far' }, { value: 'near', label: 'Near' }], 'far', 'Far: a small world at the game\'s size, with Steve, the terrain and the mobs. Near: big blocks close up, with no figures'),
  world('worldTree', 'Tree', [{ value: 'seed', label: 'From the seed' }, { value: 'oak', label: 'Oak' }, { value: 'birch', label: 'Birch' }, { value: 'spruce', label: 'Spruce' }, { value: 'cherry', label: 'Cherry' }, { value: 'none', label: 'OFF' }], 'seed', 'The tree at the spawn point. From the seed: the world seed picks the kind (/hb seed sets it)'),
  world('worldHome', 'Bed', [{ value: 'bed', label: 'ON' }, { value: 'none', label: 'OFF' }], 'bed', 'A bed at the spawn point, when there is room'),
  world('worldMobs', 'Mobs', ONOFF, true, 'Creatures for helpers at work (allays, bees, copper golems, a parrot, villagers), phantoms for a long session, a creeper for a merge conflict'),
  world('worldSteve', 'Steve', ONOFF, true, 'You at the spawn point. He swings while a turn or a tool runs, is hurt when a tool fails, looks at you when Claude needs you'),
  world('worldSign', 'Sign', ONOFF, true, 'A sign with the name of the folder Claude Code runs in'),
  world('worldTerrain', 'Terrain', ONOFF, true, 'Your recent git work, 15 min a column: grass where more lines were added, stone where more were removed, gold for a commit'),
  world('worldNameTag', 'Name tag', [{ value: 'name', label: 'Name' }, { value: 'off', label: 'OFF' }], 'name', 'Your user name over Steve\'s head'),
  world('worldOp', 'Operator', [{ value: 'gold', label: 'Gold' }, { value: 'tag', label: '[OP] tag' }, { value: 'off', label: 'OFF' }], 'gold', 'While Claude Code runs as Administrator: your name in gold, or with a red [OP] before it'),
  world('worldPhantom', 'Phantoms', [{ value: 'front', label: 'Front' }, { value: 'side', label: 'Side' }], 'side', 'How a phantom is drawn: seen from the front, or from the side'),
  world('worldFlowers', 'Flowers', ONOFF, true, 'Poppies, dandelions and short grass where nothing stands'),
  // a joke build with a switch of its own: the one thing Steve builds that does not come from his inventory
  world('worldJoke', 'Joke builds', ONOFF, true, 'By day, after 2 quiet minutes, Steve builds a joke: a sheep in a boat, pumped by a piston. Its blocks come from nowhere and never touch his inventory'),
  // the special days
  world('worldSeasons', 'Special days', ONOFF, true, 'Special days show by themselves. From 24 December to 8 January it snows, and a boss bar in the sky counts the days to New Year. Christmas (24 to 26 December, and 6 to 8 January): a present by his bed, and his chests are presents. New Year: a countdown in the last hour, big numbers for the last 10 seconds, then fireworks through 1 January'),
]

/** The HUD page's new rows: the pull request after the branch, and the first-run click hint. */
export const HUD_ROWS: readonly OptionRow[] = [
  { key: 'prPlace', label: 'Pull request', values: [{ value: 'inline', label: 'After branch' }, { value: 'above', label: 'Above' }, { value: 'off', label: 'OFF' }], def: 'inline', tip: 'Your branch\'s pull request, when the terminal Hungerbar has one (its hud.pr ON): after the branch, on the row above, or OFF', group: 'Show each part' } as OptionRow,
  { key: 'hint', label: 'Click hint', values: ONOFF, def: true, tip: 'The game\'s tutorial card that says to click the hotbar, while Hover and click is ON. It goes after your first click', group: 'Show each part' } as OptionRow,
]

/** The Textures page's new piece: the importer's ent.* pictures (Steve, the mobs, the bed and the sign). */
export const TEXTURE_ROWS: readonly OptionRow[] = [
  { key: 'texMobs', label: 'Mobs', values: [{ value: 'game', label: 'Minecraft', needs: 'pack' }, { value: 'mine', label: 'Ours' }], def: 'game', tip: 'Steve, the bees, the phantoms, the creeper, the bed and the sign in the world', group: 'Items and blocks', needs: 'pack', family: 'mobs' } as OptionRow,
]

/** Adds the rows to OPTION_PAGES once: the World rows at the end of the Sky and World page, the HUD rows after the
 *  last 'Show each part' row, the texture piece after Blocks. A key a page already has is skipped. */
export function addRows(pages: Readonly<Record<OptionPage, readonly OptionRow[]>> = OPTION_PAGES): void {
  const put = (page: OptionPage, rows: readonly OptionRow[], after: (r: OptionRow) => boolean) => {
    const list = pages[page] as OptionRow[]
    const have = new Set(Object.values(pages).flat().map((r) => r.key))
    const add = rows.filter((r) => !have.has(r.key))
    if (!add.length) return
    let at = -1
    list.forEach((r, i) => {
      if (after(r)) at = i
    })
    list.splice(at < 0 ? list.length : at + 1, 0, ...add)
  }
  put('world', WORLD_ROWS, () => true)
  put('hud', HUD_ROWS, (r) => r.group === 'Show each part')
  put('textures', TEXTURE_ROWS, (r) => r.key === 'texBlocks')
}

addRows()
