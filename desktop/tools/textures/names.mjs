// THE NAME MAP: our sprite names -> where the real texture lives inside a "textures" root (Java Edition 26.3 layout).
// Paths have no ".png". A string or array = candidate paths, the first that exists wins.
// An object can add: additive true (black = see-through, for sun and moon), crop [x,y,w,h], tint "#rrggbb" (multiply, for textures greyscale by design),
// overlay { from, tint } (drawn over the base), layers [{ from, tint }] (bottom first), down n (keep every n-th pixel),
// round true (a tint rounds to the nearest value, as the game's renderer does),
// make + use: a picture put together by code (compose.mjs, the maker of that name) from the textures named in use.
// { none: 'reason' } = no real counterpart: the kit keeps our own drawing for that name.
//
// Naming: <group>.<kit name>. The kit looks up 'item.' + its item name, 'tile.' + its texture name, and so on.

// Plains biome colours (fixed in the game: grass #91BD59, foliage #77AB2F, water #3F76E4).
// Birch and spruce foliage colours are fixed too (#80A755, #619961).
export const TINT = { grass: '#91BD59', foliage: '#77AB2F', water: '#3F76E4', birch: '#80A755', spruce: '#619961' }

const H = 'gui/sprites/hud/', HT = H + 'heart/', W = 'gui/sprites/widget/', CI = 'gui/sprites/container/creative_inventory/'
const tab = (n) => 'gui/container/creative_inventory/' + n
// Pictures the person adds themself (the importer's --extra folder): wiki inventory icons and a coloured-books pack.
const inv = (n) => ({ from: 'extra:invicon/Invicon_' + n, fit: 32 })
const xbook = (c) => ({ from: 'extra:books/book_' + c, down: 4, optional: 'the game has no coloured books; add the coloured book pictures to the extra folder, or the kit keeps its own covers' })
const NO3D = (what) => 'the ' + what + ' is a 3D model in the game with no flat picture; add its inventory icon to the extra folder (invicon/) to use the game look'
const GRASS_TOP = { from: 'block/grass_block_top', tint: '#91BD59' }, GRASS_SIDE = { from: 'block/grass_block_side', overlay: { from: 'block/grass_block_side_overlay', tint: '#91BD59' } }
// (the game animates the command block's faces, 4 frames of 10 ticks blended (its .mcmeta): animate makes a cube a frame)
const CMD = { top: 'block/command_block_side', left: 'block/command_block_front', right: 'block/command_block_side', animate: true }
// entity skins: the 26.x path first, then the older one
const STEVE = ['entity/player/wide/steve', 'entity/steve']
const PHANTOM = { body: ['entity/phantom/phantom', 'entity/phantom'], eyes: ['entity/phantom/phantom_eyes', 'entity/phantom_eyes'] }
const potion = (tint) => ({ layers: [{ from: 'item/potion_overlay', tint }, { from: 'item/potion' }] })

export const NAMES = {
  // ---- hearts (kit heartDefs: box, boxWhite, red, gold, poison, stale, white; each with a half form) ----
  'heart.container': HT + 'container',
  'heart.containerBlinking': HT + 'container_blinking',
  'heart.full': HT + 'full', 'heart.half': HT + 'half',
  'heart.fullBlinking': HT + 'full_blinking', 'heart.halfBlinking': HT + 'half_blinking',
  'heart.absorbingFull': HT + 'absorbing_full', 'heart.absorbingHalf': HT + 'absorbing_half',
  'heart.poisonedFull': HT + 'poisoned_full', 'heart.poisonedHalf': HT + 'poisoned_half',
  'heart.poisonedFullBlinking': HT + 'poisoned_full_blinking', 'heart.poisonedHalfBlinking': HT + 'poisoned_half_blinking',
  'heart.witheredFull': HT + 'withered_full', 'heart.witheredHalf': HT + 'withered_half',
  // (the Wither's hearts blink in their own pale form, as poisoned hearts do)
  'heart.witheredFullBlinking': HT + 'withered_full_blinking', 'heart.witheredHalfBlinking': HT + 'withered_half_blinking',
  'heart.frozenFull': HT + 'frozen_full', 'heart.frozenHalf': HT + 'frozen_half',
  'heart.staleFull': { none: 'the game has no grey "stale data" heart; the kit keeps its own grey' },
  'heart.staleHalf': { none: 'the game has no grey "stale data" heart; the kit keeps its own grey' },
  // ---- food ----
  'food.empty': H + 'food_empty', 'food.half': H + 'food_half', 'food.full': H + 'food_full',
  'food.emptyHunger': H + 'food_empty_hunger', 'food.halfHunger': H + 'food_half_hunger', 'food.fullHunger': H + 'food_full_hunger',
  'food.stale': { none: 'no grey food icon in the game; the kit keeps its own grey' },
  // ---- air, armour, experience ----
  'air.full': H + 'air', 'air.bursting': H + 'air_bursting', 'air.empty': H + 'air_empty',
  'armor.empty': H + 'armor_empty', 'armor.half': H + 'armor_half', 'armor.full': H + 'armor_full',
  'xp.background': H + 'experience_bar_background', 'xp.progress': H + 'experience_bar_progress',
  // ---- locator bar ----
  'locator.background': H + 'locator_bar_background',
  'locator.dot0': H + 'locator_bar_dot/default_0', 'locator.dot1': H + 'locator_bar_dot/default_1',
  'locator.dot2': H + 'locator_bar_dot/default_2', 'locator.dot3': H + 'locator_bar_dot/default_3',
  'locator.bowtie': H + 'locator_bar_dot/bowtie',
  'locator.arrowUp': H + 'locator_bar_arrow_up', 'locator.arrowDown': H + 'locator_bar_arrow_down',
  // ---- hotbar ----
  'hotbar.bar': H + 'hotbar', 'hotbar.selection': H + 'hotbar_selection',
  'hotbar.offhandLeft': H + 'hotbar_offhand_left', 'hotbar.offhandRight': H + 'hotbar_offhand_right',
  // ---- status effects ----
  'effect.background': H + 'effect_background', 'effect.backgroundAmbient': H + 'effect_background_ambient',
  'effect.inventoryBackground': 'gui/sprites/container/inventory/effect_background',
  'effect.inventoryBackgroundAmbient': 'gui/sprites/container/inventory/effect_background_ambient',
  // mob effect icons (18x18) the modes map to, plus the ones the HUD may show
  'mob.speed': 'mob_effect/speed', 'mob.haste': 'mob_effect/haste', 'mob.regeneration': 'mob_effect/regeneration',
  'mob.poison': 'mob_effect/poison', 'mob.absorption': 'mob_effect/absorption', 'mob.hunger': 'mob_effect/hunger',
  'mob.waterBreathing': 'mob_effect/water_breathing', 'mob.nightVision': 'mob_effect/night_vision',
  'mob.luck': 'mob_effect/luck', 'mob.saturation': 'mob_effect/saturation',
  // ---- boss bar ----
  ...Object.fromEntries(['pink', 'blue', 'red', 'green', 'yellow', 'purple', 'white'].flatMap((c) => [
    ['boss.' + c + 'Background', 'gui/sprites/boss_bar/' + c + '_background'], ['boss.' + c + 'Progress', 'gui/sprites/boss_bar/' + c + '_progress']])),
  ...Object.fromEntries([6, 10, 12, 20].flatMap((n) => [
    ['boss.notched' + n + 'Background', 'gui/sprites/boss_bar/notched_' + n + '_background'], ['boss.notched' + n + 'Progress', 'gui/sprites/boss_bar/notched_' + n + '_progress']])),
  // ---- containers ----
  'slot.slot': 'gui/sprites/container/slot',
  'slot.highlightBack': 'gui/sprites/container/slot_highlight_back', 'slot.highlightFront': 'gui/sprites/container/slot_highlight_front',
  'window.inventory': { from: 'gui/container/inventory', crop: [0, 0, 176, 166] },
  'window.creativeSearch': { from: tab('tab_item_search'), crop: [0, 0, 195, 136] },
  'creative.tabTopSelected': CI + 'tab_top_selected_1', 'creative.tabTopUnselected': CI + 'tab_top_unselected_1',
  'creative.tabTopSelectedMid': CI + 'tab_top_selected_2', 'creative.tabTopUnselectedMid': CI + 'tab_top_unselected_2',
  'creative.tabBottomSelected': CI + 'tab_bottom_selected_1', 'creative.tabBottomUnselected': CI + 'tab_bottom_unselected_1',
  'creative.scroller': CI + 'scroller', 'creative.scrollerDisabled': CI + 'scroller_disabled',
  // ---- widgets ----
  'widget.button': W + 'button', 'widget.buttonDisabled': W + 'button_disabled', 'widget.buttonHighlighted': W + 'button_highlighted',
  'widget.slider': W + 'slider', 'widget.sliderHighlighted': W + 'slider_highlighted',
  'widget.sliderHandle': W + 'slider_handle', 'widget.sliderHandleHighlighted': W + 'slider_handle_highlighted',
  'widget.textField': W + 'text_field', 'widget.textFieldHighlighted': W + 'text_field_highlighted',
  'widget.scroller': W + 'scroller', 'widget.scrollerBackground': W + 'scroller_background',
  'widget.tab': W + 'tab', 'widget.tabSelected': W + 'tab_selected', 'widget.tabHighlighted': W + 'tab_highlighted',
  // ---- toasts, tooltip ----
  'toast.advancement': 'gui/sprites/toast/advancement', 'toast.system': 'gui/sprites/toast/system',
  'toast.challenge': { none: 'the game draws a challenge with the same advancement plate; use toast.advancement' },
  'tooltip.background': 'gui/sprites/tooltip/background', 'tooltip.frame': 'gui/sprites/tooltip/frame',
  // ---- menu background and list ----
  'menu.background': 'gui/menu_background', 'menu.listBackground': 'gui/menu_list_background',
  'menu.inworldBackground': 'gui/inworld_menu_background',
  'menu.headerSeparator': 'gui/header_separator', 'menu.footerSeparator': 'gui/footer_separator',
  // ---- statistics icons, server list signal ----
  'stat.header': 'gui/sprites/statistics/header', 'stat.blockMined': 'gui/sprites/statistics/block_mined',
  'stat.itemBroken': 'gui/sprites/statistics/item_broken', 'stat.itemCrafted': 'gui/sprites/statistics/item_crafted',
  'stat.itemUsed': 'gui/sprites/statistics/item_used', 'stat.itemPickedUp': 'gui/sprites/statistics/item_picked_up',
  'stat.itemDropped': 'gui/sprites/statistics/item_dropped', 'stat.sortUp': 'gui/sprites/statistics/sort_up', 'stat.sortDown': 'gui/sprites/statistics/sort_down',
  ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => ['server.ping' + n, 'gui/sprites/server_list/ping_' + n])),
  'server.unreachable': 'gui/sprites/server_list/unreachable',
  // ---- items (kit item() names) ----
  'item.pickaxe-diamond': 'item/diamond_pickaxe', 'item.pickaxe-iron': 'item/iron_pickaxe', 'item.pickaxe-gold': 'item/golden_pickaxe',
  'item.pickaxe-stone': 'item/stone_pickaxe', 'item.pickaxe-onyx': 'item/netherite_pickaxe',
  'item.pickaxe-wood': 'item/wooden_pickaxe', 'item.pickaxe-copper': 'item/copper_pickaxe', 'item.pickaxe-netherite': 'item/netherite_pickaxe',
  // the right tool for each block Steve breaks, at the model's tier
  ...Object.fromEntries(['shovel', 'axe'].flatMap((t) => [['diamond', 'diamond'], ['iron', 'iron'], ['gold', 'golden'], ['stone', 'stone'], ['onyx', 'netherite'], ['wood', 'wooden'], ['copper', 'copper'], ['netherite', 'netherite']].map(([tier, file]) => ['item.' + t + '-' + tier, 'item/' + file + '_' + t]))),
  'item.book': 'item/book', 'item.bookquill': 'item/writable_book', 'item.writtenBook': 'item/written_book', 'item.enchantedBook': 'item/enchanted_book',
  'item.book-red': xbook('red'), 'item.book-blue': xbook('blue'), 'item.book-green': xbook('green'),
  'item.book-orange': xbook('orange'), 'item.book-yellow': xbook('yellow'),
  'item.book-purple': { any: [{ from: 'extra:books/book_purple', down: 4 }, 'item/enchanted_book'] },
  // the kit's fifth cover is teal; the coloured-books pack has no teal, so the Game set shows its yellow one there
  'item.book-teal': xbook('yellow'),
  'item.knowledgeBook': 'item/knowledge_book',
  'item.ingot': 'item/gold_ingot', 'item.emerald': 'item/emerald', 'item.totem': 'item/totem_of_undying',
  'item.bed': { any: [inv('Red_Bed')], optional: NO3D('bed') },
  // blocks: the wiki's inventory icon when the person added it, else rendered here from the block's own textures as the game does
  'item.grass': { any: [inv('Grass_Block'), { cube: { top: GRASS_TOP, left: GRASS_SIDE } }] },
  'item.dirt': { any: [inv('Dirt'), { cube: { top: 'block/dirt', left: 'block/dirt' } }] },
  'item.command': { any: [inv('Command_Block'), { cube: CMD }] },
  'item.commandBlock': { any: [inv('Command_Block'), { cube: CMD }] },
  'item.quill': 'item/feather', 'item.feather': 'item/feather', 'item.paper': 'item/paper',
  'item.sign': ['item/oak_sign'], 'item.spyglass': 'item/spyglass', 'item.compass': 'item/compass_00', 'item.clock': 'item/clock_00',
  'item.map': 'item/filled_map', 'item.emptyMap': 'item/map', 'item.filledMap': 'item/filled_map', 'item.nametag': 'item/name_tag',
  'item.egg': 'item/egg', 'item.egg-explore': 'item/allay_spawn_egg', 'item.egg-plan': ['item/creeper_spawn_egg', 'item/parrot_spawn_egg'], 'item.egg-old': 'item/egg', 'item.spawnEgg': 'item/chicken_spawn_egg',
  'item.shears': 'item/shears', 'item.bucket': 'item/bucket',
  'item.anvil': { any: [inv('Anvil')], optional: NO3D('anvil') },
  'item.chest': { any: [inv('Chest')], optional: NO3D('chest') },
  'item.potion-red': potion('#F82423'), 'item.potion-blue': potion('#3F76E4'), 'item.potion-green': potion('#80C71F'),
  'item.potion-purple': potion('#8932B8'), 'item.potion-yellow': potion('#FFC700'), 'item.potion-aqua': potion('#98DAC0'),
  'item.speed': 'mob_effect/speed',
  'item.bubbleIcon': 'mob_effect/water_breathing',
  'item.glint': { from: 'misc/enchanted_glint_item', down: 4 },
  // ---- blocks: tiles for the world strip and backgrounds (kit texGrid names) ----
  'tile.dirt': 'block/dirt', 'tile.stone': 'block/stone', 'tile.cobble': 'block/cobblestone', 'tile.sand': 'block/sand',
  'tile.grassTop': { from: 'block/grass_block_top', tint: TINT.grass },
  'tile.grassSide': { from: 'block/grass_block_side', overlay: { from: 'block/grass_block_side_overlay', tint: TINT.grass } },
  'tile.leaves': { from: 'block/oak_leaves', tint: TINT.foliage },
  'tile.water': { from: 'block/water_still', tint: TINT.water },
  'tile.log': 'block/oak_log', 'tile.logTop': 'block/oak_log_top', 'tile.planks': 'block/oak_planks', 'tile.ore': ['block/diamond_ore'],
  'tile.cmdTop': 'block/command_block_side', 'tile.cmdSide': 'block/command_block_side', 'tile.cmdFront': 'block/command_block_front',
  // ---- the world strip: more blocks, plants and props (the combined band) ----
  'tile.goldOre': 'block/gold_ore', 'tile.goldBlock': 'block/gold_block',
  'tile.planksSpruce': 'block/spruce_planks', 'tile.planksBirch': 'block/birch_planks', 'tile.planksCherry': 'block/cherry_planks',
  'tile.logBirch': 'block/birch_log', 'tile.logSpruce': 'block/spruce_log', 'tile.logCherry': 'block/cherry_log',
  // birch and spruce foliage have fixed colours in the game; cherry leaves are coloured already
  'tile.leavesBirch': { from: 'block/birch_leaves', tint: TINT.birch, round: true },
  'tile.leavesSpruce': { from: 'block/spruce_leaves', tint: TINT.spruce, round: true },
  'tile.leavesCherry': 'block/cherry_leaves',
  'tile.glass': 'block/glass',
  'tile.doorTop': 'block/oak_door_top', 'tile.doorBottom': 'block/oak_door_bottom',
  // (his house's door is of his tree's wood, look/items.js houseTile; the oak door stands in until these are imported)
  ...Object.fromEntries([['Birch', 'birch'], ['Spruce', 'spruce'], ['Cherry', 'cherry'], ['Acacia', 'acacia']].flatMap(([n, w]) => [['tile.door' + n + 'Top', `block/${w}_door_top`], ['tile.door' + n + 'Bottom', `block/${w}_door_bottom`], ['item.door' + n, `item/${w}_door`]])),
  'tile.nestFront': 'block/bee_nest_front', 'tile.nestSide': 'block/bee_nest_side',
  'tile.poppy': 'block/poppy', 'tile.dandelion': 'block/dandelion',
  'tile.shortGrass': { from: ['block/short_grass', 'block/grass'], tint: TINT.grass, round: true },
  'tile.torch': 'block/torch',
  // the crack overlays: their near-clear wash (alpha 1) is dropped, only the cracks are kept
  ...Object.fromEntries([0, 3, 6, 9].map((n) => ['tile.destroy' + n, { from: 'block/destroy_stage_' + n, cutout: true }])),
  // ---- the world's creatures and props: put together from the entity textures by code (compose.mjs) ----
  'ent.bedSide': { make: 'bedSide', use: { foot: 'block/red_bed_foot_east', head: 'block/red_bed_head_east' } },
  'ent.signBoard': { make: 'signBoard', use: { sign: ['block/oak_sign', 'entity/signs/oak'] } },
  'ent.signPost': { make: 'signPost', use: { sign: ['block/oak_sign', 'entity/signs/oak'] } },
  ...Object.fromEntries(['steveFront', 'steveSide', 'steveArm', 'steveHeadFront'].map((m) => ['ent.' + m, { make: m, use: { skin: STEVE } }])),
  ...Object.fromEntries(['phantomUp', 'phantomDown', 'phantomSide', 'phantomFront'].map((m) => ['ent.' + m, { make: m, use: PHANTOM }])),
  // the jointed Steve and phantom 
  ...Object.fromEntries(['steveHeadSide', 'steveHeadFace', 'steveBodySide', 'steveArmNear', 'steveArmFar', 'steveLegNear', 'steveLegFar'].map((m) => ['ent.' + m, { make: m, use: { skin: STEVE } }])),
  ...Object.fromEntries(['phBodySide', 'phHeadSide', 'phTailBase', 'phTailTip', 'phWingBaseTop', 'phWingBaseUnder', 'phWingTipTop', 'phWingTipUnder', 'phHeadFront', 'phBodyBack', 'phWingBaseEdge', 'phWingTipEdge'].map((m) => ['ent.' + m, { make: m, use: PHANTOM }])),
  'ent.spyglassTube': { make: 'spyglassTube', use: { glass: 'item/spyglass_model' } },
  'tile.cobweb': 'block/cobweb',
  'tile.stoneBricks': 'block/stone_bricks', 'tile.bricks': 'block/bricks', 'tile.whiteWool': 'block/white_wool',
  // the biomes a session's seed picks
  'tile.sandstone': 'block/sandstone', 'tile.redSand': 'block/red_sand', 'tile.terracotta': 'block/terracotta', 'tile.grassSnow': 'block/grass_block_snow',
  'tile.podzolSide': 'block/podzol_side', 'tile.cactus': 'block/cactus_side', 'tile.deadBush': 'block/dead_bush', 'tile.shortDryGrass': 'block/short_dry_grass',
  'tile.logAcacia': 'block/acacia_log', 'tile.leavesAcacia': { from: 'block/acacia_leaves', tint: TINT.foliage }, 'tile.pinkPetals': 'block/pink_petals',
  'ent.wolfStand': { make: 'wolfStand', use: { wolf: 'entity/wolf/wolf_tame', collar: 'entity/wolf/wolf_collar' } }, 'ent.wolfSit': { make: 'wolfSit', use: { wolf: 'entity/wolf/wolf_tame', collar: 'entity/wolf/wolf_collar' } },
  'ent.sheep': { make: 'sheepSide', use: { sheep: 'entity/sheep/sheep', wool: 'entity/sheep/sheep_wool' } }, 'ent.boat': { make: 'boatSide', use: { boat: 'entity/boat/oak' } },
  'ent.pistonBase': { make: 'pistonBaseRight', use: { side: 'block/piston_side' } }, 'ent.pistonHead': { make: 'pistonHeadRight', use: { side: 'block/piston_side' } },
  'ent.endRod': { make: 'endRodRight', use: { rod: 'block/end_rod' } },
  'ent.leverBase': { make: 'leverBaseSide', use: { cobble: 'block/cobblestone' } }, 'ent.leverHandle': { make: 'leverHandle', use: { lever: 'block/lever' } },
  // Steve's quiet time ('all of them'): archery, fishing, farming, chopping and replanting, the joke sheep machine
  'item.bow': 'item/bow', 'item.bowPull': 'item/bow_pulling_2', 'item.fishingRod': 'item/fishing_rod', 'item.fishingRodCast': 'item/fishing_rod_cast',
  'item.cod': 'item/cod', 'item.wheat': 'item/wheat', 'item.wheatSeeds': 'item/wheat_seeds', 'item.boneMeal': 'item/bone_meal', 'item.sapling': 'block/oak_sapling',
  ...Object.fromEntries([['diamond', 'diamond'], ['iron', 'iron'], ['gold', 'golden'], ['stone', 'stone'], ['onyx', 'netherite'], ['wood', 'wooden'], ['copper', 'copper'], ['netherite', 'netherite']].map(([tier, file]) => ['item.hoe-' + tier, 'item/' + file + '_hoe'])),
  // Steve's survival inventory: what he digs, mines,
  // smelts and crafts, as the game shows them in a slot (look/items.js names them; a block is its cube, as the game draws it)
  'item.arrow': 'item/arrow', 'item.stick': 'item/stick', 'item.coal': 'item/coal', 'item.bread': 'item/bread', 'item.door': 'item/oak_door',
  'item.rawCopper': 'item/raw_copper', 'item.rawIron': 'item/raw_iron', 'item.rawGold': 'item/raw_gold',
  'item.copperIngot': 'item/copper_ingot', 'item.ironIngot': 'item/iron_ingot', 'item.amethystShard': 'item/amethyst_shard',
  ...Object.fromEntries([['', 'oak'], ['Birch', 'birch'], ['Spruce', 'spruce'], ['Cherry', 'cherry'], ['Acacia', 'acacia']].flatMap(([n, w]) => [
    ['item.planks' + n, { cube: { top: 'block/' + w + '_planks', left: 'block/' + w + '_planks' } }],
    ['item.log' + n, { cube: { top: 'block/' + w + '_log_top', left: 'block/' + w + '_log' } }]])),
  'item.sand': { cube: { top: 'block/sand', left: 'block/sand' } }, 'item.redSand': { cube: { top: 'block/red_sand', left: 'block/red_sand' } },
  'item.stone': { cube: { top: 'block/stone', left: 'block/stone' } }, 'item.stoneBricks': { cube: { top: 'block/stone_bricks', left: 'block/stone_bricks' } },
  'item.sandstone': { cube: { top: 'block/sandstone_top', left: 'block/sandstone' } }, 'item.glass': { cube: { top: 'block/glass', left: 'block/glass' } },
  'item.goldBlock': { cube: { top: 'block/gold_block', left: 'block/gold_block' } }, 'item.cactus': { cube: { top: 'block/cactus_top', left: 'block/cactus_side' } },
  // the survival inventory window's empty armour and offhand slots (the window itself is window.inventory)
  ...Object.fromEntries(['helmet', 'chestplate', 'leggings', 'boots', 'shield'].map((n) => ['slot.' + n, 'gui/sprites/container/slot/' + n])),
  'tile.target': 'block/target_side', 'tile.farmland': 'block/farmland_moist', 'tile.sapling': 'block/oak_sapling',
  // the wheat at each of its eight stages, as it grows between his harvests (the farm shows what his inventory counts)
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((n) => ['tile.wheat' + n, 'block/wheat_stage' + n])),
  // the acacia planks (savanna), each wood's sapling for a felled tree growing back, and the top faces the
  // band's hotbar builds a block's cube from (look/items.js BLOCK_FACES)
  'tile.planksAcacia': 'block/acacia_planks',
  'tile.saplingBirch': 'block/birch_sapling', 'tile.saplingSpruce': 'block/spruce_sapling', 'tile.saplingCherry': 'block/cherry_sapling', 'tile.saplingAcacia': 'block/acacia_sapling',
  'tile.logBirchTop': 'block/birch_log_top', 'tile.logSpruceTop': 'block/spruce_log_top', 'tile.logCherryTop': 'block/cherry_log_top', 'tile.logAcaciaTop': 'block/acacia_log_top',
  'tile.sandstoneTop': 'block/sandstone_top', 'tile.cactusTop': 'block/cactus_top',
  'tile.piston': 'block/piston_side', 'tile.pistonFace': 'block/piston_top', 'tile.observer': 'block/observer_front', 'tile.observerSide': 'block/observer_side',
  'ent.arrow': { from: 'entity/projectiles/arrow', crop: [0, 0, 16, 5] }, 'ent.hook': { from: 'entity/fishing/fishing_hook', crop: [0, 0, 8, 8] },
  'ent.bee': { make: 'bee', use: { bee: 'entity/bee/bee' } },
  'ent.creeper': { make: 'creeper', use: { creeper: 'entity/creeper/creeper' } },
  'ent.orb': { make: 'orb', use: { orb: ['entity/experience/experience_orb', 'entity/experience_orb'] } },
  // ---- the helpers' creatures, side on, facing right: the
  // faces are crops of each skin's box UV (makers/crew.mjs puts together what needs more than a crop) ----
  // the allay (AllayModel, 32 x 32): its head 5 x 5 x 5, its body 3 x 4 x 2 and the cloak over it, an arm, a wing
  'ent.allayHead': { from: 'entity/allay/allay', crop: [0, 5, 5, 5] }, 'ent.allayBody': { from: 'entity/allay/allay', crop: [0, 12, 2, 4] },
  'ent.allayCloak': { from: 'entity/allay/allay', crop: [0, 18, 2, 5] }, 'ent.allayArm': { from: 'entity/allay/allay', crop: [23, 2, 2, 4] },
  'ent.allayWing': { from: 'entity/allay/allay', crop: [16, 22, 8, 5] },
  // a bee back from the flowers with nectar (its pollen on its sides); the beehive's front, and full of honey
  'ent.beeNectar': { make: 'bee', use: { bee: 'entity/bee/bee_nectar' } },
  'tile.hive': 'block/beehive_front', 'tile.hiveHoney': 'block/beehive_front_honey',
  // the copper golem (CopperGolemModel, 64 x 64) at each stage of its rust: its head (with its nose and lightning rod),
  // body 8 x 6 x 6, arm 3 x 10 x 4, leg 4 x 5 x 4; and the copper chest it sorts between
  ...Object.fromEntries([['', 'copper_golem'], ['Exposed', 'copper_golem_exposed'], ['Weathered', 'copper_golem_weathered'], ['Oxidized', 'copper_golem_oxidized']].flatMap(([k, f]) => [
    ['ent.golemHead' + k, { make: 'golemHead', use: { golem: 'entity/copper_golem/' + f } }],
    ['ent.golemBody' + k, { from: 'entity/copper_golem/' + f, crop: [0, 21, 6, 6] }],
    ['ent.golemArm' + k, { from: 'entity/copper_golem/' + f, crop: [36, 20, 4, 10] }],
    ['ent.golemLeg' + k, { from: 'entity/copper_golem/' + f, crop: [0, 31, 4, 5] }]])),
  'ent.copperChest': { make: 'copperChest', use: { chest: 'entity/chest/copper' } },
  // the plain chest it puts the items into (the game's copper golem takes from a copper chest, puts into a chest)
  'ent.chest': { make: 'copperChest', use: { chest: 'entity/chest/normal' } },
  // the red parrot (ParrotModel, 32 x 32) standing, and its near wing
  'ent.parrot': { make: 'parrotSide', use: { parrot: 'entity/parrot/parrot_red_blue' } }, 'ent.parrotWing': { make: 'parrotWing', use: { parrot: 'entity/parrot/parrot_red_blue' } },
  // the villager (VillagerModel, 64 x 64) in plains clothes, its arms folded; three professions over it, each with its
  // workstation (the cartographer's table, the fletcher's, the toolsmith's smithing table)
  'ent.villBody': { make: 'villBody', use: { base: 'entity/villager/villager', type: 'entity/villager/type/plains' } },
  'ent.villHead': { make: 'villHead', use: { base: 'entity/villager/villager', type: 'entity/villager/type/plains' } },
  ...Object.fromEntries(['cartographer', 'fletcher', 'toolsmith'].flatMap((p) => [
    ['ent.villBody-' + p, { make: 'villBodyOver', use: { prof: 'entity/villager/profession/' + p } }],
    ['ent.villHead-' + p, { make: 'villHeadOver', use: { prof: 'entity/villager/profession/' + p } }]])),
  'tile.cartographyTable': 'block/cartography_table_side3', 'tile.fletchingTable': 'block/fletching_table_front', 'tile.smithingTable': 'block/smithing_table_front',
  // the wood cards: the crafting table, the ladder, the composter, the boats, the apple, the
  // saplings of each wood, and the chest's side faces for its lid on the back hinge (ChestModel, 64 x 64: the base 14 x
  // 10 x 14 at u 0 v 19, the lid 14 x 5 x 14 at 0 0, the latch 2 x 4 x 1 at 0 0; their right faces, drawn turned)
  'tile.craftingTableFront': 'block/crafting_table_front', 'tile.craftingTableSide': 'block/crafting_table_side',
  // (its top, for the cube a slot shows)
  'tile.craftingTableTop': 'block/crafting_table_top',
  'tile.ladder': 'block/ladder', 'item.ladder': 'block/ladder',
  'tile.composterSide': 'block/composter_side', 'tile.composterTop': 'block/composter_top', 'tile.composterReady': 'block/composter_ready',
  'item.boat': 'item/oak_boat', 'item.boatBirch': 'item/birch_boat', 'item.boatSpruce': 'item/spruce_boat', 'item.boatCherry': 'item/cherry_boat', 'item.boatAcacia': 'item/acacia_boat',
  'item.apple': 'item/apple', 'item.saplingBirch': 'block/birch_sapling', 'item.saplingSpruce': 'block/spruce_sapling', 'item.saplingCherry': 'block/cherry_sapling', 'item.saplingAcacia': 'block/acacia_sapling',
  // the farm cards: dry farmland (the garden's, no water near), the berry bush's stages, the sugar cane (its
  // block's texture is green already, drawn as it is) and the plains' other flowers, with the items he picks
  'tile.farmlandDry': 'block/farmland', 'tile.sugarCane': 'block/sugar_cane', 'item.sugarCane': 'item/sugar_cane',
  'tile.berryBush1': 'block/sweet_berry_bush_stage1', 'tile.berryBush2': 'block/sweet_berry_bush_stage2', 'tile.berryBush3': 'block/sweet_berry_bush_stage3', 'item.sweetBerries': 'item/sweet_berries',
  'tile.azureBluet': 'block/azure_bluet', 'tile.oxeyeDaisy': 'block/oxeye_daisy', 'tile.cornflower': 'block/cornflower',
  'item.poppy': 'block/poppy', 'item.dandelion': 'block/dandelion', 'item.azureBluet': 'block/azure_bluet', 'item.oxeyeDaisy': 'block/oxeye_daisy', 'item.cornflower': 'block/cornflower',
  // the food cards: what his rod brings up (the game's fish and junk; the lily pad's item colour #71C35C, the
  // leather boots' undyed #A06540 and the water bottle's #385DC6 are the game's [likely]), the campfire (its item picture
  // is its side, as the page draws it) and its smoke (one of the game's big smoke particles), the cooked fish, the golden
  // apple, the cake (its side and the inside a bite shows), the sugar, the milk bucket, the pumpkin, its seeds and its
  // stem at each of its eight ages (the game tints the grey stem by its age: red age x 32, green 255 - age x 8, blue
  // age x 4; the stem a pumpkin is attached to #E0C71C)
  'item.salmon': 'item/salmon', 'item.cookedCod': 'item/cooked_cod', 'item.cookedSalmon': 'item/cooked_salmon', 'item.pufferfish': 'item/pufferfish', 'item.tropicalFish': 'item/tropical_fish',
  'item.lilyPad': { from: 'block/lily_pad', tint: '#71C35C', round: true }, 'item.bone': 'item/bone', 'item.bowl': 'item/bowl', 'item.leather': 'item/leather',
  'item.leatherBoots': { from: 'item/leather_boots', tint: '#A06540', round: true, overlay: { from: 'item/leather_boots_overlay' } }, 'item.rottenFlesh': 'item/rotten_flesh',
  'item.tripwireHook': 'block/tripwire_hook', 'item.waterBottle': potion('#385DC6'), 'item.string': 'item/string', 'item.inkSac': 'item/ink_sac',
  'item.campfire': 'item/campfire', 'item.charcoal': 'item/charcoal', 'ent.smoke': { from: 'particle/big_smoke_4', down: 2 },
  'item.goldenApple': 'item/golden_apple', 'item.cake': 'item/cake', 'item.sugar': 'item/sugar', 'item.milkBucket': 'item/milk_bucket',
  'tile.cakeSide': 'block/cake_side', 'tile.cakeInner': 'block/cake_inner',
  'item.pumpkinSeeds': 'item/pumpkin_seeds', 'item.pumpkin': { cube: { top: 'block/pumpkin_top', left: 'block/pumpkin_side' } }, 'tile.pumpkinSide': 'block/pumpkin_side', 'tile.pumpkinTop': 'block/pumpkin_top',
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((a) => ['tile.stem' + a, { from: 'block/pumpkin_stem', tint: '#' + [a * 32, 255 - a * 8, a * 4].map((v) => v.toString(16).padStart(2, '0')).join(''), round: true }])),
  'tile.stemAttached': { from: 'block/attached_pumpkin_stem', tint: '#E0C71C', round: true },
  // mining and smelting: the furnace's front, unlit and lit (the page draws it facing out, as the crafting
  // table); the ores a staircase meets (an amethyst cluster for the trench's geode roll); the pond's clay and its balls,
  // the brick, the flower pot (placed, it is drawn as its item picture, as the page does); the torch (its item picture is
  // its block's texture, as the game's item model)
  'tile.furnaceFront': 'block/furnace_front', 'tile.furnaceFrontOn': 'block/furnace_front_on',
  'tile.coalOre': 'block/coal_ore', 'tile.ironOre': 'block/iron_ore', 'tile.copperOre': 'block/copper_ore', 'tile.amethystCluster': 'block/amethyst_cluster',
  'tile.clay': 'block/clay', 'item.clayBall': 'item/clay_ball', 'item.brick': 'item/brick', 'item.flowerPot': 'item/flower_pot', 'item.torch': 'block/torch',
  // (card 10: the water bucket he carries from the pond to his farm)
  'item.waterBucket': 'item/water_bucket',
  // the animals: each mob's whole 26.3 texture, cut by the look (look/mobs.js) onto the Java model's boxes
  // as the game's models have them; the wool, the undercoat and the collar carry the game's
  // tints (Sheep.getColor: white 0xE6E6E6, another dye 0.75 x its colour: red 0x84221C, pink 0xB6687F; the collar red
  // 0xB02E26); the items of the animal cards (red dye, wool; the shears and the egg are above)
  'ent.mCow': 'entity/cow/cow_temperate', 'ent.mChicken': 'entity/chicken/chicken_temperate', 'ent.mSheep': 'entity/sheep/sheep', 'ent.mLamb': 'entity/sheep/sheep_baby',
  'ent.mWolf': 'entity/wolf/wolf_tame', 'ent.mCollar': { from: 'entity/wolf/wolf_collar', tint: '#B02E26', round: true },
  'ent.mBee': 'entity/bee/bee', 'ent.mBeeNectar': 'entity/bee/bee_nectar',
  ...Object.fromEntries([['W', '#E6E6E6'], ['R', '#84221C'], ['P', '#B6687F']].flatMap(([k, c]) => [
    ['ent.mWool' + k, { from: 'entity/sheep/sheep_wool', tint: c, round: true }], ['ent.mUnder' + k, { from: 'entity/sheep/sheep_wool_undercoat', tint: c, round: true }],
    ['ent.mLambWool' + k, { from: 'entity/sheep/sheep_wool_baby', tint: c, round: true }]])),
  'item.redDye': 'item/red_dye', 'item.honeycomb': 'item/honeycomb', 'ent.heart': 'particle/heart',
  // (card 32: the bee nest full of honey, the bottles)
  'tile.nestFrontHoney': 'block/bee_nest_front_honey', 'item.glassBottle': 'item/glass_bottle', 'item.honeyBottle': 'item/honey_bottle',
  'item.whiteWool': { cube: { top: 'block/white_wool', left: 'block/white_wool' } }, 'item.redWool': { cube: { top: 'block/red_wool', left: 'block/red_wool' } }, 'item.pinkWool': { cube: { top: 'block/pink_wool', left: 'block/pink_wool' } },
  'tile.redWool': 'block/red_wool', 'tile.pinkWool': 'block/pink_wool',
  'ent.chestBaseSide': { from: 'entity/chest/normal', crop: [28, 33, 14, 10] }, 'ent.chestLidSide': { from: 'entity/chest/normal', crop: [28, 14, 14, 5] }, 'ent.chestLatchSide': { from: 'entity/chest/normal', crop: [3, 1, 1, 4] },
  // (the same faces of the chest the game shows from 24 to 26 December)
  'ent.xmasBaseSide': { from: 'entity/chest/christmas', crop: [28, 33, 14, 10] }, 'ent.xmasLidSide': { from: 'entity/chest/christmas', crop: [28, 14, 14, 5] }, 'ent.xmasLatchSide': { from: 'entity/chest/christmas', crop: [3, 1, 1, 4] },
  // building and night (cards 34-43): the dirt path's side, the hay bale, the carved pumpkin's and the jack
  // o'lantern's faces (and their cubes for a slot: the face on the left, as the game's orientable block shows it), the
  // lantern (its item picture, standing, as the page draws it), the iron nugget and sword, the painting item and each
  // one-block painting he hangs (look/idle.js PAINTINGS: he picks a spot where only those fit; a bigger one would cost a
  // picture 10,000 to 30,000 characters), the zombie's whole
  // texture (look/mobs.js cuts it onto the humanoid model's boxes, as the page does: its left limbs are its right ones
  // mirrored), the death puff (the page's generic_5), and the fence: the game has no flat picture for it (its slot shows
  // a 3D model), so its inventory model is drawn flat from his oak planks, as the page draws it (compose.mjs fenceItem)
  'tile.dirtPath': 'block/dirt_path_side', 'tile.hayBaleSide': 'block/hay_block_side', 'tile.hayBaleTop': 'block/hay_block_top',
  'tile.carvedPumpkin': 'block/carved_pumpkin', 'tile.jackOLantern': 'block/jack_o_lantern',
  'item.lantern': 'item/lantern', 'item.ironNugget': 'item/iron_nugget', 'item.ironSword': 'item/iron_sword', 'item.painting': 'item/painting',
  'item.hayBale': { cube: { top: 'block/hay_block_top', left: 'block/hay_block_side' } },
  'item.carvedPumpkin': { cube: { top: 'block/pumpkin_top', left: 'block/carved_pumpkin', right: 'block/pumpkin_side' } },
  'item.jackOLantern': { cube: { top: 'block/pumpkin_top', left: 'block/jack_o_lantern', right: 'block/pumpkin_side' } },
  'item.fence': { make: 'fenceItem', use: { planks: 'block/oak_planks' } },
  'ent.mZombie': 'entity/zombie/zombie', 'ent.poof': 'particle/generic_5',
  // the zombie's rare drops (its iron ingot is item.ironIngot) and the two orbs of its 5 experience
  // (compose.mjs orb0, orb1: the sheet's cells 0 and 1); the chick (card 31): the 26.x baby chicken's own 16 x 16 texture,
  // cut by look/mobs.js onto the game's baby chicken model
  'item.carrot': 'item/carrot', 'item.potato': 'item/potato',
  'ent.orb0': { make: 'orb0', use: { orb: ['entity/experience/experience_orb', 'entity/experience_orb'] } },
  'ent.orb1': { make: 'orb1', use: { orb: ['entity/experience/experience_orb', 'entity/experience_orb'] } },
  'ent.mChick': 'entity/chicken/chicken_temperate_baby',
  // New Year's firework rocket, its item's picture as the game's flying rocket shows it
  'item.fireworkRocket': 'item/firework_rocket',
  // The cobweb in his hand and hotbar (the game's cobweb item is its
  // block's picture, flat); the dragon egg side on, his texture cut to its model's outline (compose.mjs eggSide: the world's
  // block, the item he holds, its toast's icon); the snow layer on a snowy world's treetops (its side is the picture's
  // bottom 2 rows); the grass block's side under a snowy world's trees, tinted with the snowy biomes' grass colour
  'item.cobweb': 'block/cobweb', 'item.dragonEgg': { make: 'eggSide', use: { egg: 'block/dragon_egg' } }, 'tile.snow': 'block/snow',
  // the snow golem (SnowGolemModel, 64 x 64): the fronts of its two snow balls and its stick arm (its head is the carved
  // pumpkin's block), and what he makes it of
  'item.snowball': 'item/snowball', 'item.snowBlock': { cube: { top: 'block/snow', left: 'block/snow' } },
  'ent.snowTop': { from: 'entity/snow_golem/snow_golem', crop: [10, 26, 10, 10] }, 'ent.snowBase': { from: 'entity/snow_golem/snow_golem', crop: [12, 48, 12, 12] }, 'ent.snowArm': { from: 'entity/snow_golem/snow_golem', crop: [34, 2, 12, 2] },
  'ent.snowTopSide': { from: 'entity/snow_golem/snow_golem', crop: [0, 26, 10, 10] }, 'ent.snowBaseSide': { from: 'entity/snow_golem/snow_golem', crop: [0, 48, 12, 12] },
  'tile.grassSideSnowy': { from: 'block/grass_block_side', overlay: { from: 'block/grass_block_side_overlay', tint: '#80B497' } },
  ...Object.fromEntries(['alban', 'aztec', 'aztec2', 'bomb', 'kebab', 'meditative', 'plant', 'wasteland'].map((n) => ['paint.' + n, 'painting/' + n])),
  // the tutorial toast (a nine-slice, as its .mcmeta says) and its mouse icon
  'toast.tutorial': 'gui/sprites/toast/tutorial', 'toast.mouse': 'gui/sprites/toast/mouse',
  // ---- sky ----
  // the game draws sun and moon with additive blending: black is see-through
  'sky.sun': { from: 'environment/celestial/sun', additive: true }, 'sky.moon': { from: ['environment/celestial/moon/full_moon'], additive: true },
  // the eight moon phases (26.x: one file each); the band picks one by the week limit
  'sky.moonFull': { from: 'environment/celestial/moon/full_moon', additive: true },
  'sky.moonWaningGibbous': { from: 'environment/celestial/moon/waning_gibbous', additive: true },
  'sky.moonThirdQuarter': { from: 'environment/celestial/moon/third_quarter', additive: true },
  'sky.moonWaningCrescent': { from: 'environment/celestial/moon/waning_crescent', additive: true },
  'sky.moonNew': { from: 'environment/celestial/moon/new_moon', additive: true },
  'sky.moonWaxingCrescent': { from: 'environment/celestial/moon/waxing_crescent', additive: true },
  'sky.moonFirstQuarter': { from: 'environment/celestial/moon/first_quarter', additive: true },
  'sky.moonWaxingGibbous': { from: 'environment/celestial/moon/waxing_gibbous', additive: true },
}

export const FONT_SHEET = ['font/ascii']
