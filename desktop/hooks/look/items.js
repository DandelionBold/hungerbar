// Steve's items and the hotbar's layout
// Pure ES module, shared by the look (hud.js draws the layout and the frame), the hooks
// (inventory.ts keeps his items per project, options.ts keeps the layout) and the Inventory screen (it sets the layout).
//
// The hotbar has 9 slots, 9 of his 36, as in the game (it
// "has to come from its inventory not from air he is not in creative mode"). Each holds one of Steve's items, or is
// kept empty, and has a pin. A pinned slot never changes. The unpinned slots are Steve's: he keeps his tools and blocks
// there, and puts the item he needs into the last of them when it is not in the hotbar (as a player moves an item in
// from the inventory). The selection frame is on the slot holding the item in his hand, wherever that slot is. The
// HUD's readings (the model, the prompts, the cache, the cost, the reset, the credits, git's lines) are no longer in it:
// they are on the Inventory screen's Statistics tab.
import * as K from './kit.js'

/** The readings, with the words the Inventory screen's Statistics tab shows (none of them is in the hotbar now). */
export const READINGS = {
  pickaxe: 'Model pickaxe', book: 'Prompts book', bed: 'Cache bed', ingot: 'Cost gold', totem: 'Reset totem', emerald: 'Credits emerald',
  grass: 'Git lines added', cobble: 'Git lines removed',
}
/** The layout before the person picks one: all nine slots Steve's, unpinned (his tools first, as a player keeps
 *  them). Nothing is pinned until the person pins it in the Inventory screen. */
export const DEFAULT_HOTBAR = Object.freeze(Array.from({ length: 9 }, () => Object.freeze({ k: null, pin: false })))

// ---------- growth in his world (shared by the hooks' inventory.ts and the world's drawing) ----------
/** A random tick reaches a block every 68.27 s on average (3 a chunk section each game tick: 4,096 / 3 ticks). */
export const RANDOM_TICK_MS = 68_267
/** A sapling grows in two stages, each a 1 in 7 chance per random tick (in light 9 or more): about 16 minutes. */
export const TREE_GROW_MS = 2 * 7 * RANDOM_TICK_MS
/** A cactus grows a block every 16 random ticks; he leaves the bottom block standing, so two grow back. */
export const CACTUS_STEP_MS = 16 * RANDOM_TICK_MS
/** Wheat: seven stages, each a 1 in 6 chance per random tick on moist farmland beside one more crop (25 / 4.75 points). */
export const WHEAT_GROW_MS = 7 * 6 * RANDOM_TICK_MS
/** (card 9): a lone crop on dry farmland (no water within 4 blocks): 1 point for the crop, 1 for its dry farmland,
 *  so a 1 in 13 chance a random tick (the game's CropBlock growth speed: 25 / 2 points, plus one) [likely: the game's
 *  code; minecraft.wiki says only that crops grow faster on hydrated farmland]: about 104 minutes. */
export const WHEAT_DRY_MS = 7 * 13 * RANDOM_TICK_MS
/** The wheat's stage (0 to 7) at t, planted at `farm` (null: not visited yet, drawn at stage 4 as first seen); boost:
 *  the stages bone meal gave it since (card 11); grow: its time to ripen (dry farmland's is longer). */
export function wheatStage(farm, t, boost = 0, grow = WHEAT_GROW_MS) { return Math.min(7, (farm == null ? 4 : Math.max(0, Math.min(7, Math.floor((7 * (t - farm)) / grow)))) + Math.max(0, Number(boost) || 0)) }
/** (card 10): his farm's two crops on dry farmland, each beside the other: 1 point for the crop, 1 for its
 *  dry farmland, 0.25 for the dry farmland beside it, so a 1 in 12 chance a random tick (25 / 2.25 points, the game's
 *  CropBlock as stage 2's 1 in 6 moist) [likely]: about 96 minutes. Until the water he brings in his bucket hydrates it. */
export const FARM_DRY_MS = 7 * 12 * RANDOM_TICK_MS
/** The farmland turns moist at its next random tick once water is within 4 blocks (the game's FarmBlock) [likely: the
 *  mean, a random tick's 68 s]: when his farm is wet, from the water he placed (inv.wet: { at }), or null. */
export const WET_MS = RANDOM_TICK_MS
export const wetAtOf = (wet) => (wet && Number.isFinite(wet.at) ? wet.at + WET_MS : null)
/** How far his farm's crops have grown at t (1: ripe without bone meal): dry until wetAt, moist from then. Pure. */
export function farmGrowth(planted, t, wetAt = null) {
  if (wetAt == null || t <= wetAt) return (t - planted) / FARM_DRY_MS
  const w = Math.max(planted, wetAt)
  return (w - planted) / FARM_DRY_MS + (t - w) / WHEAT_GROW_MS
}
/** His farm's crop's stage at t (null planted: first seen, at stage 4), bone meal's stages added. Pure. */
export function farmStage(planted, t, boost = 0, wetAt = null) { return Math.min(7, (planted == null ? 4 : Math.max(0, Math.min(7, Math.floor(7 * farmGrowth(planted, t, wetAt))))) + Math.max(0, Number(boost) || 0)) }
/** When his farm's crops reach growth g (stage 7 g, ripe at 1). Pure. */
export function farmAt(planted, g, wetAt = null) {
  const d = planted + g * FARM_DRY_MS
  if (wetAt == null || d <= wetAt) return d
  const w = Math.max(planted, wetAt)
  return w + (g - (w - planted) / FARM_DRY_MS) * WHEAT_GROW_MS
}
/** (card 14): sugar cane grows a block every 16 random ticks, 3 blocks tall at most (minecraft.wiki: Sugar Cane). */
export const CANE_STEP_MS = 16 * RANDOM_TICK_MS
/** The sugar cane by his pond at t: its blocks (1 to 4). cut: when he last cut it down to its bottom block (null: never,
 *  as the world made it: `wild` blocks, 2 to 4). */
export function caneHeight(cut, t, wild = 2) { return cut == null ? wild : Math.min(3, 1 + Math.floor(Math.max(0, t - cut) / CANE_STEP_MS)) }
/** (card 16): a sweet berry bush grows a stage at a random tick 1 time in 5 (minecraft.wiki: Sweet Berries); picked,
 *  it goes back to stage 1 (no berries), then 2 (some), then 3 (full). */
export const BUSH_STEP_MS = 5 * RANDOM_TICK_MS
/** The bush's stage (1 to 3) at t; picked: when he last picked it (null: never, full as the world made it). */
export function bushStage(picked, t) { return picked == null ? 3 : Math.min(3, 1 + Math.floor(Math.max(0, t - picked) / BUSH_STEP_MS)) }
/** The tree at t, felled at `tree` (null: it stands): { grown } and, for a cactus, its blocks (1 to 3). Now a
 *  felled tree grows back only from a sapling he planted (planted: when; null: none yet, the spot is bare; undefined:
 *  a world kept by an earlier version, replanted as it was felled), each bone meal's stage (boost, 0 to 2) taking half of the
 *  sapling's time off: { grown, bare, at (when it grows by itself) }. */
export function treeState(tree, wood, t, planted, boost = 0) {
  if (tree == null) return wood === 'cactus' ? { grown: true, cactus: 3 } : { grown: true }
  if (wood === 'cactus') { const n = Math.min(3, 1 + Math.floor(Math.max(0, t - tree) / CACTUS_STEP_MS)); return { grown: n >= 3, cactus: n } }
  if (planted === null) return { grown: false, bare: true }
  const p = planted === undefined ? tree : planted, at = p + (Math.max(0, 2 - (Number(boost) || 0)) * TREE_GROW_MS) / 2
  return { grown: t >= at, at }
}
/** (card 15): his pumpkin stem on dry farmland grows a stage when a random tick's 1 in 13 comes up (the
 *  game's StemBlock takes the crops' growth speed: 1 for itself, 1 for its dry farmland, a chance of 1 in 25 / 2 + 1)
 *  [likely: the game's code; minecraft.wiki gives no chance], seven stages; grown, each further success sets a pumpkin on
 *  one of its four sides picked at random, if that side is air over soil. The side view shows two of them (left and
 *  right; it has no front or back), so here a stem's pumpkin comes up only left or right: on average 2 x 13 random
 *  ticks after it has grown or was last harvested. */
export const STEM_GROW_MS = 7 * 13 * RANDOM_TICK_MS
export const PUMPKIN_MS = 2 * 13 * RANDOM_TICK_MS
/** His pumpkin stem at t: pt { t (planted), b (bone meal's stages), h (last harvest, or null) }: { age (0 to 7), grown (a
 *  pumpkin stands beside it), at (when that pumpkin grew, or when the next will) }. Null: no stem. */
export function stemState(pt, t) {
  if (!pt || !Number.isFinite(pt.t)) return null
  const b = Math.max(0, Number(pt.b) || 0)
  const age = Math.min(7, Math.max(0, Math.floor((7 * (t - pt.t)) / STEM_GROW_MS)) + b)
  const ripe = pt.t + Math.ceil((Math.max(0, 7 - b) * STEM_GROW_MS) / 7)
  const at = Math.max(ripe, Number.isFinite(pt.h) ? pt.h : -Infinity) + PUMPKIN_MS
  return { age, grown: age >= 7 && t >= at, at }
}
/** The sapling of each wood, as the inventory names it (the same names as the pack's tiles). */
export const SAPLING_OF = { oak: 'sapling', birch: 'saplingBirch', spruce: 'saplingSpruce', cherry: 'saplingCherry', acacia: 'saplingAcacia' }
/** The boat of each wood. */
export const BOAT_OF = { oak: 'boat', birch: 'boatBirch', spruce: 'boatSpruce', cherry: 'boatCherry', acacia: 'boatAcacia' }
/** The door of each wood (the game's: each wood's planks make its own door). */
export const DOOR_OF = { oak: 'door', birch: 'doorBirch', spruce: 'doorSpruce', cherry: 'doorCherry', acacia: 'doorAcacia' }
/** Each wood's planks, log and door, as the inventory names them. */
const WOOD_SET = { oak: ['planks', 'log', 'door'], birch: ['planksBirch', 'logBirch', 'doorBirch'], spruce: ['planksSpruce', 'logSpruce', 'doorSpruce'], cherry: ['planksCherry', 'logCherry', 'doorCherry'], acacia: ['planksAcacia', 'logAcacia', 'doorAcacia'] }
/** (a birch world's house stayed at 0 for ever, waiting for oak): the item a house block takes
 *  in a world whose tree is `wood`. As a player builds with the wood he has, the design's planks, log and door are of his
 *  tree's wood; a block the designer named by a wood stays that wood only where his world gives it, which is his tree's
 *  wood alone. A world with no tree of a wood (none, cactus) keeps the names (the block waits; /hb house says why). Pure. */
export function houseWood(id, wood) {
  const own = WOOD_SET[wood]
  if (!own) return id
  for (const set of Object.values(WOOD_SET)) { const i = set.indexOf(id); if (i >= 0) return own[i] }
  return id
}
/** The tile a house block is drawn with (house.ts HOUSE_BLOCKS: 'planks', 'log', 'doorBottom'...) in a world whose tree is
 *  `wood`, by houseWood: 'planksBirch', 'logBirch', 'doorBirchBottom'. Pure. */
export function houseTile(tile, wood) {
  const m = /^door(Top|Bottom)$/.exec(tile)
  if (m) { const dr = houseWood('door', wood); return dr === 'door' ? tile : dr + m[1] }
  return houseWood(tile, wood)
}

/** The model tiers' names, as the game names its tools (Fable's onyx is netherite). */
export const TIER_NAME = { wood: 'Wooden', stone: 'Stone', copper: 'Copper', iron: 'Iron', gold: 'Golden', diamond: 'Diamond', onyx: 'Netherite', netherite: 'Netherite' }
export const TOOLS = ['pickaxe', 'shovel', 'axe', 'hoe']
const TOOL_NAME = { pickaxe: 'Pickaxe', shovel: 'Shovel', axe: 'Axe', hoe: 'Hoe' }
/** Every item Steve can have that is not a tool, by its id (the kit's item name), with the game's name. */
export const ITEM_NAMES = {
  log: 'Oak Log', logBirch: 'Birch Log', logSpruce: 'Spruce Log', logCherry: 'Cherry Log', logAcacia: 'Acacia Log',
  planks: 'Oak Planks', planksBirch: 'Birch Planks', planksSpruce: 'Spruce Planks', planksCherry: 'Cherry Planks', planksAcacia: 'Acacia Planks',
  dirt: 'Dirt', sand: 'Sand', redSand: 'Red Sand', cobble: 'Cobblestone', stone: 'Stone', stoneBricks: 'Stone Bricks', sandstone: 'Sandstone', terracotta: 'Terracotta',
  glass: 'Glass', cactus: 'Cactus', door: 'Oak Door', goldBlock: 'Block of Gold',
  doorBirch: 'Birch Door', doorSpruce: 'Spruce Door', doorCherry: 'Cherry Door', doorAcacia: 'Acacia Door',
  coal: 'Coal', rawCopper: 'Raw Copper', rawIron: 'Raw Iron', rawGold: 'Raw Gold', copperIngot: 'Copper Ingot', ironIngot: 'Iron Ingot',
  ingot: 'Gold Ingot', amethystShard: 'Amethyst Shard',
  cod: 'Raw Cod', wheat: 'Wheat', wheatSeeds: 'Wheat Seeds', bread: 'Bread',
  fishingRod: 'Fishing Rod', bow: 'Bow', arrow: 'Arrow', spyglass: 'Spyglass',
  // the wood cards: what a tree, the crafting table and the composter give him
  sapling: 'Oak Sapling', saplingBirch: 'Birch Sapling', saplingSpruce: 'Spruce Sapling', saplingCherry: 'Cherry Sapling', saplingAcacia: 'Acacia Sapling',
  stick: 'Stick', apple: 'Apple', boneMeal: 'Bone Meal', ladder: 'Ladder', slab: 'Oak Slab', composter: 'Composter', chest: 'Chest', craftingTable: 'Crafting Table',
  boat: 'Oak Boat', boatBirch: 'Birch Boat', boatSpruce: 'Spruce Boat', boatCherry: 'Cherry Boat', boatAcacia: 'Acacia Boat',
  // the farm cards: the flowers he picks (each drops itself), the sugar cane by the pond, the sweet berries
  poppy: 'Poppy', dandelion: 'Dandelion', azureBluet: 'Azure Bluet', oxeyeDaisy: 'Oxeye Daisy', cornflower: 'Cornflower',
  sugarCane: 'Sugar Cane', sweetBerries: 'Sweet Berries',
  // the food cards: what his rod brings up (the game's fish and junk), the campfire and what it cooks,
  // bread's wheat, the golden apple, the cake and what it takes, the pumpkin patch
  salmon: 'Raw Salmon', cookedCod: 'Cooked Cod', cookedSalmon: 'Cooked Salmon', pufferfish: 'Pufferfish', tropicalFish: 'Tropical Fish',
  lilyPad: 'Lily Pad', bone: 'Bone', bowl: 'Bowl', leather: 'Leather', leatherBoots: 'Leather Boots', rottenFlesh: 'Rotten Flesh',
  tripwireHook: 'Tripwire Hook', waterBottle: 'Water Bottle', string: 'String', inkSac: 'Ink Sac',
  campfire: 'Campfire', charcoal: 'Charcoal', goldenApple: 'Golden Apple', cake: 'Cake', sugar: 'Sugar', egg: 'Egg', bucket: 'Bucket', milkBucket: 'Milk Bucket',
  pumpkin: 'Pumpkin', pumpkinSeeds: 'Pumpkin Seeds',
  // mining and smelting: the furnace he makes and places, the torches from coal or charcoal, the pond's clay
  // balls baked into bricks, the flower pot made of them
  furnace: 'Furnace', torch: 'Torch', clayBall: 'Clay Ball', brick: 'Brick', flowerPot: 'Flower Pot', waterBucket: 'Water Bucket',
  // his animals: the shears (2 iron ingots), the wool they take off his sheep (white, his dyed red sheep's,
  // a pink lamb's), the red dye from a poppy
  shears: 'Shears', whiteWool: 'White Wool', redWool: 'Red Wool', pinkWool: 'Pink Wool', redDye: 'Red Dye',
  // (card 32: what his bee nest gives, and the bottles from his glass)
  honeycomb: 'Honeycomb', glassBottle: 'Glass Bottle', honeyBottle: 'Honey Bottle',
  // building and night: the fence (card 35), the hay bale (card 36), the painting (card 37), the carved
  // pumpkin and the jack o'lantern (card 39), the iron nugget and the lantern (card 42), the iron sword (card 43)
  fence: 'Oak Fence', hayBale: 'Hay Bale', painting: 'Painting', carvedPumpkin: 'Carved Pumpkin', jackOLantern: "Jack o'Lantern", ironNugget: 'Iron Nugget', lantern: 'Lantern', ironSword: 'Iron Sword',
  // the zombie's rare drops besides an iron ingot (card 43)
  carrot: 'Carrot', potato: 'Potato',
  // the cobweb he cuts with his shears in his mine (it cannot be crafted in Java); the dragon egg he takes (a
  // torch under it) when Fable's week reaches 0
  cobweb: 'Cobweb', dragonEgg: 'Dragon Egg',
  // the holidays' snow: what a shovel takes off a snow layer, and four of them made into a block (the snow golem's)
  snowball: 'Snowball', snowBlock: 'Snow Block',
}
/** each food's [hunger points, saturation] when eaten (minecraft.wiki, Java: Apple 4 and 2.4, Bread 5 and 6,
 *  Raw Cod 2 and 0.4, Cooked Cod 5 and 6, Sweet Berries 2 and 0.4, Golden Apple 4 and 9.6, a cake's slice 2 and 0.4, all
 *  checked; [likely]: raw salmon 2 and 0.4, cooked salmon 6 and 9.6, pufferfish and tropical fish 1 and 0.2, rotten flesh
 *  4 and 0.8). 'cakeSlice' is a use of a placed cake, not an item. */
export const FOOD = {
  apple: [4, 2.4], bread: [5, 6], cod: [2, 0.4], cookedCod: [5, 6], salmon: [2, 0.4], cookedSalmon: [6, 9.6], sweetBerries: [2, 0.4],
  goldenApple: [4, 9.6], tropicalFish: [1, 0.2], pufferfish: [1, 0.2], rottenFlesh: [4, 0.8], cakeSlice: [2, 0.4],
  // (card 32: a honey bottle, 6 and 1.2 (minecraft.wiki); drunk, its glass bottle back)
  honeyBottle: [6, 1.2],
  // (the zombie's rare drops: a carrot 3 and 3.6, a raw potato 1 and 0.6 (minecraft.wiki))
  carrot: [3, 3.6], potato: [1, 0.6],
}
/** the flowers he can pick and plant (the near ground's and those bone meal brings up), with the pack's tiles. */
export const FLOWERS = ['poppy', 'dandelion', 'azureBluet', 'oxeyeDaisy', 'cornflower']
/** The game's items that stack to 16 (minecraft.wiki Stack: snowballs, eggs, signs, ender pearls, empty buckets, honey
 *  bottles, banners, armor stands). Now the egg and the bucket are his items (a cake's). */
export const STACK16 = new Set(['snowball', 'egg', 'sign', 'enderPearl', 'bucket', 'honeyBottle', 'banner', 'armorStand'])
/** the game's other items that stack to 1 (minecraft.wiki Stack: a cake in Java, a milk bucket, armour such
 *  as leather boots, a potion such as the water bottle). */
const STACK1 = new Set(['fishingRod', 'bow', 'spyglass', 'cake', 'milkBucket', 'leatherBoots', 'waterBottle', 'waterBucket', 'shears', 'ironSword'])
/** How many of an item one slot holds (the game's stack sizes): a tool, the fishing rod, the bow and the spyglass 1 (as
 *  armour and every tool); the 16-stackers 16; the rest 64 (his blocks, ores, ingots, food, arrows, the oak door). */
export function stackOf(id) { return /^(pickaxe|shovel|axe|hoe)-/.test(id) || /^boat/.test(id) || STACK1.has(id) ? 1 : STACK16.has(id) ? 16 : 64 }
/** The slots of a survival inventory: the hotbar's 9 and the 27 above them (his inventory holds 36
 *  stacks at most, hooks/inventory.ts). */
export const SLOTS = 36
/** A tool's id: '<tool>-<tier>'. */
export const toolId = (tool, tier) => `${tool}-${tier}`
/** Is this an item id Steve can hold? */
export function isItem(id) {
  if (typeof id !== 'string') return false
  const t = /^(pickaxe|shovel|axe|hoe)-([a-z]+)$/.exec(id)
  return t ? t[2] in TIER_NAME : Object.prototype.hasOwnProperty.call(ITEM_NAMES, id)
}
/** The game's name of an item. */
export function itemName(id) {
  const t = /^(pickaxe|shovel|axe|hoe)-([a-z]+)$/.exec(String(id))
  if (t) return `${TIER_NAME[t[2]] || t[2]} ${TOOL_NAME[t[1]]}`
  return ITEM_NAMES[id] || String(id)
}

/** A slot's layout entry: { k: <item id> | null, pin } (a pinned empty slot stays empty). A slot kept by an earlier version that
 *  held a reading ('r:<reading>') is read as one of Steve's, unpinned and empty: his items fill it. Anything else: null. */
function slotOf(v) {
  if (!v || typeof v !== 'object') return null
  if (typeof v.k === 'string' && v.k.startsWith('r:') && v.k.slice(2) in READINGS) return { k: null, pin: false }
  const k = v.k === null || v.k === undefined ? null : typeof v.k === 'string' && isItem(v.k) ? v.k : undefined
  if (k === undefined) return null
  return { k, pin: v.pin === true }
}
/** A stored layout as the look reads it: nine entries, each valid, at least one of them not pinned (Steve needs one
 *  free slot for what he holds: in the game you hold only what a hotbar slot holds), or null (the default then). Pure. */
export function hotbarOf(v) {
  if (!Array.isArray(v) || v.length !== 9) return null
  const out = v.map(slotOf)
  return out.every((s) => s !== null) && out.some((s) => !s.pin) ? out : null
}
/** The layout in use: the stored one, else the default. */
export const layoutOr = (v) => hotbarOf(v) || DEFAULT_HOTBAR.map((s) => ({ ...s }))
/** Do two layout entries hold the same item? (tier: kept for the callers; no reading is in the hotbar now) */
export function sameThing(a, b, _tier) {
  return !!a && !!b && a === b
}

/** The order Steve fills his slots in, after the item in his hand: his tools at the model's tier, then what he works
 *  with (the session's planks, the block he digs), then the rest. Ids he does not have are skipped. */
export function steveOrder(tier, wood) {
  const planks = { birch: 'planksBirch', spruce: 'planksSpruce', cherry: 'planksCherry', acacia: 'planksAcacia' }[wood] || 'planks'
  return [...TOOLS.map((t) => toolId(t, tier)), 'fishingRod', 'bow', planks, 'spyglass', 'goldBlock', 'dirt', 'sand', 'redSand', 'cobble',
    'log', 'logBirch', 'logSpruce', 'logCherry', 'logAcacia', 'planks', 'planksBirch', 'planksSpruce', 'planksCherry', 'planksAcacia', 'ladder', 'boneMeal', ...Object.values(SAPLING_OF), ...Object.values(BOAT_OF), 'cookedSalmon', 'cookedCod', 'bread', 'goldenApple', 'apple', 'sweetBerries', 'salmon', 'cod',
    'campfire', 'cake', 'wheat', 'wheatSeeds', 'pumpkinSeeds', 'pumpkin', 'sugarCane', ...FLOWERS, 'arrow']
}

/**
 * The hotbar's plan (pure): what each of the 9 slots shows, before Steve's hand is known.
 *   layout: the person's (layoutOr), items: Steve's counts ({ id: n }, or null when not known: his slots then hold only
 *   what is in his hand), tier: the model's tier, wood: the session's wood.
 * An item is in one place at a time, as in the game: a slot shows only what he has that no slot before it shows (a tool
 * in the first slot that holds it, the next one empty; a stack of 64 at most, the rest in the next slot that holds it or
 * in his inventory). No slot holds a reading: his pickaxe is a tool like the others, in his first slot.
 * Returns { slots, swap }: each slot { item, count, total } | { empty } with pin and free (unpinned:
 * Steve's); count: what this slot holds, total: all he has of it. swap: the slot Steve puts the item he needs into when
 * it is not in the hotbar (his last free slot that the person did not fill, else the last free one). A layout always has
 * a free slot (hotbarOf), so swap is never -1 for a stored layout.
 */
export function hotbarPlan(layout, items, tier, wood) {
  const L = layoutOr(layout)
  const left = {}
  if (items) for (const [k, v] of Object.entries(items)) { const n = Math.floor(Number(v) || 0); if (n > 0) left[k] = n }
  const total = (id) => Math.floor(Number(items && items[id]) || 0)
  const give = (id) => { const n = Math.min(left[id] || 0, stackOf(id)); if (n > 0) left[id] -= n; return n }
  const slots = L.map((s) => {
    if (s.k) { const n = give(s.k); return n ? { item: s.k, count: n, total: total(s.k), pin: s.pin, free: !s.pin, chosen: true } : { empty: true, pin: s.pin, free: !s.pin, chosen: true } }
    // empty: Steve's when unpinned; pinned, it stays empty (the person keeps it free)
    return { empty: true, pin: s.pin, free: !s.pin, chosen: s.pin }
  })
  // his own slots: the ones the person left empty and unpinned, filled in his order with what he has and no slot shows
  const shown = new Set(slots.filter((s) => s.item).map((s) => s.item))
  const order = items ? [...steveOrder(tier, wood), ...Object.keys(items).sort()] : []
  let o = 0
  for (const s of slots) {
    if (!(s.free && !s.chosen)) continue
    while (o < order.length && (shown.has(order[o]) || !(left[order[o]] > 0))) o++
    if (o >= order.length) break
    const id = order[o++]
    shown.add(id)
    Object.assign(s, { empty: false, item: id, count: give(id), total: total(id) })
  }
  let swap = -1
  for (let i = 8; i >= 0 && swap < 0; i--) if (slots[i].free && !slots[i].chosen) swap = i
  for (let i = 8; i >= 0 && swap < 0; i--) if (slots[i].free) swap = i
  return { slots, swap }
}

/** The slot the frame goes to for the item in his hand (an item id): the first slot that shows it, or the swap slot when none does ({ i, swapped: true }), or null when no slot
 *  can take it (a plan with every slot pinned, which a stored layout never is). */
export function slotForHand(plan, hand, tier) {
  if (!hand) return null
  const i = plan.slots.findIndex((s) => s.item === hand)
  if (i >= 0) return { i, swapped: false }
  return plan.swap >= 0 ? { i: plan.swap, swapped: true } : null
}

/** A block's faces in a slot, as the pack's tiles: [top, side]. The band draws such a block as a cube of those tiles
 *  (kit.js tileCube: the tiles are already in its picture when the world shows the block), which costs a few hundred
 *  characters where the pack's rendered cube costs 2,000 to 5,000. Glass stays the pack's (its see-through sides). */
export const BLOCK_FACES = {
  planks: ['planks', 'planks'], planksBirch: ['planksBirch', 'planksBirch'], planksSpruce: ['planksSpruce', 'planksSpruce'], planksCherry: ['planksCherry', 'planksCherry'], planksAcacia: ['planksAcacia', 'planksAcacia'],
  log: ['logTop', 'log'], logBirch: ['logBirchTop', 'logBirch'], logSpruce: ['logSpruceTop', 'logSpruce'], logCherry: ['logCherryTop', 'logCherry'], logAcacia: ['logAcaciaTop', 'logAcacia'],
  dirt: ['dirt', 'dirt'], cobble: ['cobble', 'cobble'], sand: ['sand', 'sand'], redSand: ['redSand', 'redSand'], stone: ['stone', 'stone'], stoneBricks: ['stoneBricks', 'stoneBricks'],
  sandstone: ['sandstoneTop', 'sandstone'], terracotta: ['terracotta', 'terracotta'], cactus: ['cactusTop', 'cactus'], goldBlock: ['goldBlock', 'goldBlock'],
  pumpkin: ['pumpkinTop', 'pumpkinSide'],
  // (his wool)
  whiteWool: ['whiteWool', 'whiteWool'], redWool: ['redWool', 'redWool'], pinkWool: ['pinkWool', 'pinkWool'],
  // (the hay bale, the carved pumpkin and the jack o'lantern, their face on the side)
  hayBale: ['hayBaleTop', 'hayBaleSide'], carvedPumpkin: ['pumpkinTop', 'carvedPumpkin'], snowBlock: ['snow', 'snow'], jackOLantern: ['pumpkinTop', 'jackOLantern'],
}

/** The kit's picture name for an item, or null when neither the person's pack nor our drawings have one: a tool the pack
 *  lacks is our own drawing of it, an ingot as the gold ingot, a block as our own cube.
 *  cheap: a block whose two tiles the pack has is the cube of those tiles ('cube.<top>.<side>', kit.js tileCube), as
 *  the band draws it (its picture has a size limit); the Inventory screen draws the pack's own rendered cube. */
export function drawName(id, cheap = false) {
  if (!id) return null
  const f = cheap && BLOCK_FACES[id]
  if (f && K.tex('tile.' + f[0]) && K.tex('tile.' + f[1])) return 'cube.' + f[0] + '.' + f[1]
  if (K.tex('item.' + id)) return id
  // (the crafting table): the game's cube, its top, its front on the left and its side on the
  // right, as a slot shows it; until the pack is imported again with its top (tile.craftingTableTop), the oak planks'
  // top stands in for it
  if (id === 'craftingTable' && K.tex('tile.craftingTableFront') && K.tex('tile.craftingTableSide')) {
    const top = K.tex('tile.craftingTableTop') ? 'craftingTableTop' : K.tex('tile.planks') ? 'planks' : null
    if (top) return 'cube3.' + top + '.craftingTableFront.craftingTableSide'
  }
  if (/^(pickaxe|shovel|axe|hoe)-[a-z]+$/.test(id)) return id
  if (OWN.has(id)) return id
  if (id === 'copperIngot' || id === 'ironIngot') return 'ingot'
  // (another wood's door: the oak door stands in until the pack is imported again with that wood's)
  if (/^door[A-Z]/.test(id) && K.tex('item.door')) return 'door'
  return null
}
/** Items our own drawings cover (kit.js item(): the cubes from our tiles, and the kit's own pictures). */
const OWN = new Set(['dirt', 'cobble', 'spyglass', 'cobweb', 'dragonEgg', 'ingot', 'planks', 'planksBirch', 'planksSpruce', 'planksCherry', 'planksAcacia', 'log', 'logBirch', 'logSpruce', 'logCherry', 'logAcacia', 'goldBlock', 'sand', 'redSand', 'stone', 'stoneBricks', 'sandstone', 'glass', 'cactus'])
/** (card 15): the side his stem set the pumpkin that grew at `at` on (seeded per world): 'w' (left, the
 *  wild pumpkin's cell) or 't' (right, under his tree's crown). Pure. */
export function pumpkinSideOf(seed, at) { return K.rng(K.hashStr(`pumpkin|${seed || 'hungerbar'}|${Math.round(at)}`))() < 0.5 ? 'w' : 't' }
