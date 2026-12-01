// What of Steve's inventory the look is given: ONE function, used by the band and the window
// world in the app (sites/band.tsx worldView) and by the offline pictures, so a picture shows
// only what the app passes on. Stage 4's furnace, mine, flower pot, pond floor and farm water were drawn in the offline
// pictures (their scenes handed the look the whole inventory) but never reached the app's look; this keeps the two the
// same. Pure: no engine, no store.
import { trunkOf } from './look/idle.js'

/** The inventory fields the look reads (look/world.js invW.*, look/hud.js): each one the look draws from. */
export const INV_VIEW_KEYS = ['items', 'ate', 'tree', 'farm', 'crowned', 'planted', 'boost', 'table', 'chest', 'compost', 'logs', 'visits', 'fboost', 'garden', 'cane', 'bush', 'picked', 'meal', 'fire', 'cake', 'patch',
  'furnace', 'smelt', 'mine', 'pot', 'floor', 'wet', 'herd', 'nest', 'path', 'fence', 'signal', 'painting', 'torches', 'jack', 'lamp', 'post', 'far', 'grownAt', 'web', 'dragon', 'snow']


/** The look's view of his inventory: what it draws from (his chest only whether it stands; his tree's trunk logs from
 *  his world's wood and seed; his herd's and his nest's rolls with the hooks' seed), and the visits this picture draws
 *  (the one in progress and the next). */
export function invViewOf(inv, visits, o) {
  return {
    items: inv.items, ate: inv.ate, tree: inv.tree, farm: inv.farm, crowned: inv.crowned, planted: inv.planted, boost: inv.boost, table: inv.table, chest: inv.chest != null, compost: inv.compost,
    logs: trunkOf(o.wood ?? null, o.seed, inv.grownAt ?? null), visits, fboost: inv.fboost, garden: inv.garden, cane: inv.cane, bush: inv.bush, picked: inv.picked, meal: inv.meal, fire: inv.fire, cake: inv.cake, patch: inv.patch,
    // (his furnace and its load, his mine, his flower pot, the pond's floor dug, his farm's water)
    furnace: inv.furnace, smelt: inv.smelt, mine: inv.mine, pot: inv.pot, floor: inv.floor, wet: inv.wet,
    // (his herd and his bee nest, with the seed their rolls are drawn with)
    herd: inv.herd ? { ...inv.herd, seed: o.seed } : { s: null, seed: o.seed }, nest: inv.nest ?? null,
    // (his path, his fence, his signal fire, his painting, his torches, his jack o'lantern, his lantern and its post)
    path: inv.path ?? 0, fence: inv.fence ?? 0, signal: inv.signal ?? null, painting: inv.painting ?? null, torches: inv.torches ?? 0, jack: inv.jack ?? null, lamp: inv.lamp ?? null, post: !!inv.post,
    // (the far trees he felled on his home side; his chicks ride in herd.c)
    far: inv.far ?? 0,
    // (whether his tree is the one his world grew (null) or one he grew (snow only on the world's own, in a snowy world);
    // his cobweb's cell on his house; his dragon egg: appeared, taken, where it stands)
    grownAt: inv.grownAt ?? null, web: inv.web ?? null, dragon: inv.dragon ?? null,
    // (the holidays: where he took the snow, his snow golem)
    snow: inv.snow ?? null,
  }
}
