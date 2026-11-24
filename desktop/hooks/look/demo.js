// Extra demo states for the final kit: the HudView additions from RULINGS.md. base/states.js stays as it is.
import { STATES, NOW } from './states.js'

const H = 3600_000
const base = STATES.normal.view
const w = (patch) => ({ ...base, ...patch })
const gitFull = (patch) => ({ ...base.git, branch: 'hb-desktop', added: 640, removed: 215, tree: 'changes', ...patch })
/** Demos of the newer moments: Steve's kit at the base view's tier (diamond): his four tools, the rod, the bow and arrows. */
const KIT = { 'pickaxe-diamond': 1, 'shovel-diamond': 1, 'axe-diamond': 1, 'hoe-diamond': 1, fishingRod: 1, bow: 1, arrow: 16 }

/** name -> { view, opts?, show?, note }. show: how mock.html draws it (a width or scale); check.mjs ignores it and renders every size. */
export const EXTRA = {
  death: { view: w({ five: { left: 0, resetMs: NOW + 3.6 * H, resetLabel: '21:40', day: 'out' } }), note: 'Session at 0% and no credits: You Died!, the readouts stay under the red veil' },
  banned: { view: w({ week: { left: 0, resetMs: NOW + 5 * 24 * H, resetLabel: 'SAT' }, respawn: { label: 'Sat 21 Nov, 09:00', iso: '2026-11-21 at 09:00', which: 'week' } }), note: 'The week at 0% and no credits: banned from the server, with the date the ban is lifted' },
  'banned both': { view: w({ five: { left: 0, resetMs: NOW + 3.6 * H, resetLabel: '21:40', day: 'out' }, week: { left: 0, resetMs: NOW + 5 * 24 * H, resetLabel: 'SAT' }, respawn: { label: 'Sat 21 Nov, 09:00', iso: '2026-11-21 at 09:00', which: 'both' } }), note: 'Session and week both out: the ban wins, it is the longer wait' },
  'reset held': { view: w({ reset: 'held' }), note: 'A declared reset, held for later (still totem)' },
  'reset suggest': { view: w({ five: { left: 8, resetMs: NOW + 0.5 * H, resetLabel: '18:30' }, reset: 'suggest' }), note: 'A limit at 1-10%: the totem glows slowly' },
  'reset call': { view: w({ five: { left: 0, resetMs: NOW + 0.5 * H, resetLabel: '18:30' }, extra: { dollars: 20, paying: true }, reset: 'call' }), note: 'A limit at 0% (credits paying, so no death screen): the totem pulses fast' },
  'reset pop': { view: w({ five: { left: 100, resetMs: NOW + 5 * H, resetLabel: '23:00' }, reset: 'held', resetMark: 'pop' }), note: 'The reset was just used: sparks for 30 s' },
  'reset last day': { view: w({ reset: 'held', resetMark: 'last' }), note: 'The reset ends today: a red ! on the totem' },
  'credits out': { view: w({ extra: { dollars: 25, paying: false, out: true } }), note: 'Extra credits used up: the emerald goes grey, not green' },
  'week stale': { view: w({ week: { left: 93, resetMs: NOW + 5 * 24 * H, resetLabel: 'SAT', stale: true, ageMin: 14 } }), note: 'An old week reading: the food greys out, the tooltip says why' },
  'stale days': { view: w({ five: { left: 62, resetMs: NOW + 2.2 * H, resetLabel: '21:40', stale: true, ageMin: 3 * 1440 }, week: { left: 93, resetMs: NOW + 5 * 24 * H, resetLabel: 'SAT', stale: true, ageMin: 3 * 1440 } }), note: 'Readings 3 days old: frozen hearts and grey food; the tooltips say read 3 days ago' },
  'day icons': { view: w({ five: { left: 30, resetMs: NOW + 1 * H, resetLabel: '19:00', day: 'late' } }), note: 'The day icon beside the hearts (late sun); the world turns to evening' },
  'day moon': { view: w({ five: { left: 18, resetMs: NOW + 0.7 * H, resetLabel: '18:42', day: 'moon' } }), note: 'Moon: near the end of the window; the world is night' },
  git: { view: w({ git: gitFull() }), note: 'Git readout right of the hotbar: branch in the tree colour (yellow = changes), +added -removed' },
  'git conflict': { view: w({ git: gitFull({ branch: 'main', tree: 'conflict', added: 12, removed: 4 }) }), note: 'Merge conflict: the branch turns red' },
  'world pr': { view: w({ git: gitFull({ pr: { n: 128, state: 'open', checks: 'passed', review: 'approved', counts: { total: 12, done: 12, failed: 0 }, age: '4 min ago' } }), moths: ['4 hours', 'context 74%'], agents: 1, world: { ...base.world, op: true, steve: { act: 'swing', agoMs: 5000 } } }), note: 'The pull request after the branch (checks passed, approved); two phantoms; Steve swings, an operator\'s gold name' },
  'world conflict': { view: w({ git: gitFull({ branch: 'main', tree: 'conflict', added: 12, removed: 40, pr: { n: 77, state: 'open', checks: 'failed', conflict: true, counts: { total: 9, failed: 2 } } }), moths: ['126 prompts', '4 hours', '3 compactions', 'context 88%'], agents: 5, world: { ...base.world, steve: { act: 'hurt', agoMs: 100 } } }), note: 'A merge conflict: the creeper beside Steve, four phantoms, five allays (helpers at work), Steve hurt, a failed pull request' },
  'world look': { view: w({ git: gitFull({ pr: { n: 9, state: 'merged' } }), world: { ...base.world, steve: { act: 'look' } } }), note: 'Steve looks at you; a merged pull request in light purple' },
  christmas: { view: w({ world: { ...base.world, season: 'christmas' } }), note: 'Christmas: a present by his bed (with the world behind the chat), as the game shows its chests from 24 to 26 December' },
  // (their midnight is by the demo's own start; the sky is the night's, whatever the time is)
  'new year countdown': { view: w({ world: { ...base.world, season: 'newyear', newYear: NOW + 30_000 } }), opts: { tick: 18000 }, note: 'New Year: the last 30 seconds before midnight, counted in the action bar until 10, then big numbers in the middle of the screen, the greeting and the fireworks (with the world behind the chat)' },
  'new year fireworks': { view: w({ world: { ...base.world, season: 'newyear', newYear: NOW + 3_000 } }), opts: { tick: 18000 }, note: 'New Year: 3 seconds before midnight, then Happy New Year! and the fireworks behind the chat, as they go on until 1 January ends' },
  modes: { view: w({ modes: ['plan', 'auto'] }), note: 'Plan mode and auto-accept as status effects (top right)' },
  helpers: { view: w({ working: true, agents: 3, helpers: [{ id: 'explore-1', color: '#55FFFF' }, { id: 'plan-2', color: '#FFAA00' }, { id: 'general-3', color: '#FF55FF' }], cache: { endedAt: null, ttlS: 300, hit: null } }), note: 'Three helpers as locator dots; hover shows the context bar and its tick again' },
  'fable other': { view: w({ fableOther: { left: 58, resetLabel: 'SUN' } }), note: 'Opus in use: the Fable week is a grey line in the week tooltip; its grey boss bar only with Boss bar for the other model on' },
  'fable stale': { view: { ...STATES.fable.view, fable: { left: 96, resetLabel: 'SUN 18:00', stale: true, ageMin: 19 * 60 } }, note: 'An old Fable week reading (19 h): the durability bar under the pickaxe is grey, the tooltip says how old; a bar, when drawn, is the grey one with ~' },
  'fable low': { view: { ...STATES.fable.view, fable: { left: 15, resetLabel: 'SUN 18:00' } }, note: 'The Fable week at 15%: at or under Low food at, so its purple boss bar shows; the pickaxe carries it too' },
  'config error': { view: w({ cfgError: true }), note: 'hungerbar.json could not be read: a small red plate' },
  demo: { view: w({ demo: 'Shown by /hb demo' }), note: 'A demo state: a small DEMO plate' },
  hidden: { view: base, opts: { hidden: true }, note: '/hb hide (the game F1): only the world shows' },
  // ---- effects, frozen hearts, the hunger look, the offhand totem, the empty bubble, more pickaxes, the spend bar ----
  'effect poison': { view: STATES.poison.view, note: 'Credits paying: the Poison effect top right, beside the green hearts (hover: until the session is back)' },
  'effect absorption': { view: STATES.ultra.view, note: 'Gold hearts: the Absorption effect says they are a bonus, not a bug' },
  'effect hunger': { view: w({ week: { left: 8, resetMs: NOW + 1 * 24 * H, resetLabel: 'MON' } }), note: 'Week at 8%: the Hunger effect and the game\'s green food (still jittering, fast)' },
  'effect luck': { view: w({ mark: { name: 'Pale Violet', color: '#d5c9e6', tier: 'rare', oneIn: 333 } }), note: 'A rare session colour: the Luck effect (also epic and legendary)' },
  'effects all': { view: w({ five: { left: 0, resetMs: NOW + 1.5 * H, resetLabel: '19:30', poison: 3 }, extra: { dollars: 18, paying: true }, week: { left: 6, resetMs: NOW + 1 * 24 * H, resetLabel: 'MON' }, modes: ['plan', 'auto'], mark: { name: 'Old Gold', color: '#e8b04a', tier: 'legendary', oneIn: 5000 } }), show: { width: 1400 }, note: 'Every effect at once (a wide band): right to left Poison, Hunger, plan, auto, Luck; a narrow band keeps only the first ones' },
  'frozen hearts': { view: w({ five: { left: 62, resetMs: NOW + 2.2 * H, resetLabel: '21:40', stale: true, ageMin: 14 } }), note: 'A stale session reading: the game\'s frozen hearts, with ~ on the figure' },
  'bubble gone': { view: w({ cache: { endedAt: NOW - 60_800, ttlS: 300, hit: 96 } }), note: 'A cache bubble just went: the empty bubble holds its place for 2 s, then it is gone' },
  'reset offhand at 3x': { view: w({ reset: 'held' }), show: { scale: 3, width: 900 }, note: 'The totem in the offhand cell at 3x; the context figure moves left of it' },
  'pickaxe wood': { view: w({ model: { name: 'Haiku 3', fam: 'Haiku', tier: 'wood', effort: '', numeral: '', effortGuess: false } }), note: 'The wooden pickaxe (a demo pick of model and tier)' },
  'pickaxe copper': { view: w({ model: { name: 'Sonnet 4', fam: 'Sonnet', tier: 'copper', effort: 'medium', numeral: 'II', effortGuess: false } }), note: 'The copper pickaxe (a demo pick of model and tier), effort II' },
  'spend limit': { view: w({ spend: { left: 40, resetLabel: 'MON' } }), note: 'A gateway spend limit: a red boss bar named Spend limit' },
  // (the credits' hearts the Wither's once the spend limit is at 0; Haste, Speed and Night Vision)
  withered: { view: { ...STATES.poison.view, spend: { left: 0, resetLabel: 'MON' } }, note: "The spend limit at 0 while the session is used up: the credits' hearts turn black, the game's Wither, a loss every 2 s" },
  'effects new': { view: w({ modes: ['auto'], model: { ...base.model, effort: 'max' } }), opts: { fast: true }, note: 'Auto-accept as Haste, fast mode as Speed, an effort of high or more as Night Vision' },
  'spend and fable': { view: { ...STATES.fable.view, fable: { left: 14, resetLabel: 'SUN' }, spend: { left: 12, resetLabel: null } }, note: 'Spend limit and the Fable week: two boss bars, stacked as in the game; no reset date reported' },
}

/** One-shot moments driven by opts (toast, news, held name). */
export const EXTRA_MOMENTS = {
  toast: { view: base, opts: { toast: { title: 'Helper finished', text: 'Explore: 12 files read', icon: 'egg-explore', agoMs: 0 } }, note: 'A toast slides in top right for 5 s' },
  'reset toast': { view: w({ reset: 'call' }), opts: { toast: { title: 'Reset ready', text: 'Use it: the session is out', icon: 'totem', agoMs: 0 } }, note: 'Reset ready toast' },
  news: { view: base, opts: { news: { text: 'Session back at 21:40', agoMs: 0 } }, note: 'Action bar: one event line, 3 s, then fades' },
  held: { view: STATES.sonnet.view, opts: { moments: { heldAgoMs: 0 } }, note: 'The model changed: its name shows for 2 s, then fades' },
  regeneration: { view: w({ five: { left: 100, resetMs: NOW + 5 * H, resetLabel: '23:00' } }), opts: { moments: { refillAgoMs: 0 } }, note: 'The session refilled: Regeneration shows for 10 s with the heart wave, blinks in its last 2 s, then goes' },
  'regeneration ending': { view: w({ five: { left: 100, resetMs: NOW + 5 * H, resetLabel: '23:00' } }), opts: { moments: { refillAgoMs: 8500 } }, note: 'Regeneration in its last 2 s: it blinks, as the game\'s icons do near their end' },
  'poison hit': { view: STATES.poison.view, opts: { moments: { hitAgoMs: 0 } }, note: 'Credits were just spent: the poisoned hearts blink white three times in one second, the game\'s damage blink' },
  // ---- the used reset's totem, the credits' hearts ----
  totem: { view: w({ five: { left: 100, resetMs: NOW + 5 * H, resetLabel: '23:00' }, reset: 'held', resetMark: 'pop' }), opts: { moments: { totemAgoMs: 0 } }, note: 'The reset was just used: the Totem of Undying flies up to the band and back in 2 s, turning, as 26.x plays it' },
  'system toast': { view: base, opts: { toast: { title: 'Pictures imported', text: '573 from your game', icon: 'system', agoMs: 0 } }, note: "A notice of the mod's own in the game's plain system toast (no icon)" },
  // ---- the item pop, the golden apple ----
  'item pop': { view: w({ world: { ...base.world, inv: { items: { ...KIT, cobble: 12 }, ate: null } } }), opts: { pops: { cobble: 0 } }, note: 'Steve picks up cobblestone: the stack pops in its hotbar slot for 5 ticks, the game\'s squash (half as wide, 1.5 times as tall, back in 0.25 s)' },
  'golden apple': { view: w({ five: { left: 100, resetMs: null, resetLabel: null, ultra: true }, world: { ...base.world, inv: { items: { ...KIT }, ate: NOW, meal: 'goldenApple' } } }), opts: { moments: { goldAgoMs: 0 } }, note: 'Ultra starts: Steve eats his golden apple (1.6 s), two gold hearts come, Regeneration II waves the hearts for 5 s with its icon, and Absorption shows' },
}

/** Demo data for the screens (screens.js). Each inventory entry is a view plus opts for inventoryEffects(view, opts); the
 *  clock is fixed so the pictures repeat. Each options entry is { page, values?, facts?, hover?, note }. */
const clock = (ms) => { const t = new Date(ms); return String(t.getUTCHours()).padStart(2, '0') + ':' + String(t.getUTCMinutes()).padStart(2, '0') }
export const SCREEN_DEMO = {
  inventory: {
    'credits paying': { view: w({ five: { left: 0, resetMs: NOW + 1.5 * H, resetLabel: '19:30', poison: 3 }, extra: { dollars: 18, paying: true }, modes: ['plan'] }), opts: { now: NOW, clock }, hoverEffect: 0, note: 'Credits paying in plan mode, the cache warm: Poison, Plan mode, Water Breathing (hover: what Poison means)' },
    'gold and lucky': { view: w({ ...STATES.ultra.view, mark: { name: 'Old Gold', color: '#e8b04a', tier: 'legendary', oneIn: 5000 } }), opts: { now: NOW, clock }, note: 'Gold hearts and a legendary colour: Absorption (Infinite) and Luck (This session)' },
    'every effect': { view: EXTRA['effects all'].view, opts: { now: NOW, clock, moments: { refillAgoMs: 2000 } }, note: 'Seven at once: the picture grows so every name and time stays readable (the game would close them up)' },
  },
  options: {
    'main': { page: 'options', hover: 'hud', note: 'The main page: Hide HUD, the six categories, Reset everything, Done (HUD... is hovered)' },
    'hud': { page: 'hud', hover: 'band', note: 'HUD: layout, numbers, each part, each hotbar item' },
    'textures': { page: 'textures', hover: 'importTextures', note: 'Textures: the set, each piece by family, import (the line under the title says what was imported)' },
    'textures, no game': { page: 'textures', facts: { pack: false }, hover: 'textureSet', note: 'No game files on this PC: Minecraft cannot be chosen and says why' },
    'world': { page: 'world', hover: 'skyTime', note: 'Sky and World: ground, sky time, clouds, moon. No sky motion row: the sky moving is simply how it works' },
    'motion': { page: 'motion', hover: 'motion', note: 'Motion: one setting for all, then each one' },
    'motion still': { page: 'motion', values: { motion: 'still' }, hover: 'glint', note: 'Motion: Still: the single ones cannot be chosen, and say why' },
    'app look': { page: 'appLook', hover: 'toolIcons', note: 'App Look: the chat look, colours, behind the chat, the veil slider, tool icons (waiting on /hb probe), footer, spinner mark' },
    'readings': { page: 'readings', hover: 'staleAfter', note: 'Readings: the thresholds and times' },
  },
}
