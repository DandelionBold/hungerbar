// The v1 screens (panes). Pure: each returns an SVG string at the given scale.
import * as K from './kit.js'
import { worldBackdrop, REGEN_S } from './hud.js'

const doc = (W, H, scale, d, body) => K.svgDoc(W, H, scale, d, body)
const mid = (W) => Math.floor(W / 2)

/** Game Menu (pause): /hb */
export function gameMenu(scale = 2, hover = 'Back to Game', o = {}) {
  // part 'header': the title over the world only, for a pane whose buttons are the app's own (a drawn button that
  // cannot be pressed above the real one would be pressed and do nothing)
  if (o.part === 'header') {
    const W = 300, H = 36, d = new K.Defs((o.idPrefix || '') + 'gm')
    return doc(W, H, scale, d, worldBackdrop(d, W, H) + K.text('Game Menu', mid(W), 14, { defs: d, align: 'center' }))
  }
  const W = 300, H = 170, d = new K.Defs('gm')
  let b = worldBackdrop(d, W, H)
  b += K.text('Game Menu', mid(W), 24, { defs: d, align: 'center' })
  const x = mid(W) - 102, y0 = 48
  const st = (l) => (l === hover ? 'hover' : 'normal')
  b += K.button(d, x, y0, 204, 'Back to Game', st('Back to Game'))
  b += K.button(d, x, y0 + 24, 98, 'Inventory', st('Inventory')) + K.button(d, x + 106, y0 + 24, 98, 'Statistics', st('Statistics'))
  b += K.button(d, x, y0 + 48, 98, 'Options...', st('Options...')) + K.button(d, x + 106, y0 + 48, 98, 'Debug', st('Debug'))
  b += K.text('Hungerbar 1.9.3', 2, H - 10, { defs: d, color: K.C.gray })
  return doc(W, H, scale, d, b)
}

/** Creative inventory: Commands / Skills / Tools / Helpers, a search field, a grid, a scroll bar. */
export const CREATIVE_TABS = {
  Commands: [['anvil', '/compact', 'Squash the context'], ['bucket', '/clear', 'Start fresh'], ['pickaxe-diamond', '/model', 'Pick a model'], ['nametag', '/hb', 'Open the Game Menu'], ['ingot', '/cost', 'Show spend'], ['potion-red', '/review', 'Review a change'], ['chest', '/init', 'Write CLAUDE.md'], ['potion-blue', '/memory', 'Edit memory'], ['clock', '/resume', 'Open an old session'], ['potion-purple', '/effort', 'Set effort'], ['potion-green', '/plan', 'Plan mode']],
  Skills: [['book-teal', 'second-brain', 'My notes vault'], ['book-blue', 'drawio', 'Draw a diagram'], ['book-red', 'hyperframes', 'Make a video'], ['book-purple', 'tiktok', 'Run the page'], ['book-green', 'skill-picker', 'Install a skill']],
  Tools: [['book', 'Read', 'Read a file'], ['quill', 'Edit', 'Change a file'], ['bookquill', 'Write', 'Write a file'], ['command', 'Bash', 'Run a command'], ['spyglass', 'Grep', 'Search text'], ['shears', 'Glob', 'Find files'], ['compass', 'WebSearch', 'Search the web'], ['map', 'WebFetch', 'Read a page'], ['sign', 'TodoWrite', 'Task list']],
  Helpers: [['egg', 'general', 'A general helper'], ['egg-explore', 'Explore', 'Look around the code'], ['egg-plan', 'Plan', 'Make a plan']],
}
/** o.effects: the active effects drawn right of the window as the game's effect bars (from inventoryEffects(view, opts),
 *  or any list of the same shape); o.hoverEffect: an index, its tooltip says what the effect means; o.idPrefix. */
export function creative(scale = 2, tab = 'Commands', query = '', hoverIndex = 2, o = {}) {
  // Game set: past 99,000 characters hold back (our drawing for those only) the tooltip sprites, then the effect bars'
  // plates, then the effect icons: the window and its items stay the game's
  let r = creativeBuild(scale, tab, query, hoverIndex, o)
  for (const held of CREATIVE_LADDER) { if (r.length < 99000 || K.textureSet() !== 'game') break; r = K.withoutTex(held, () => creativeBuild(scale, tab, query, hoverIndex, o)) }
  return r
}
const FX_MOB = ['poison', 'absorption', 'regeneration', 'hunger', 'luck', 'waterBreathing'].map((e) => 'mob.' + e)
export const CREATIVE_LADDER = [['tooltip.background', 'tooltip.frame'], ['tooltip.background', 'tooltip.frame', 'effect.inventoryBackground', 'effect.inventoryBackgroundAmbient'], ['tooltip.background', 'tooltip.frame', 'effect.inventoryBackground', 'effect.inventoryBackgroundAmbient', ...FX_MOB]]
function creativeBuild(scale, tab, query, hoverIndex, o) {
  const fx = Array.isArray(o.effects) ? o.effects : []
  // the game: bars 33 apart, 2 px right of the window. The game closes them up past five, which covers their times;
  // here the picture grows instead, so every name and time stays readable
  const step = 33
  const W = 195 + 8 + (fx.length ? 122 : 0), H = Math.max(136 + 34, fx.length ? 30 + (fx.length - 1) * step + 34 : 0), d = new K.Defs((o.idPrefix || '') + 'cr')
  const ox = 4, oy = 30
  let b = `<rect width="${W}" height="${H}" fill="#000" fill-opacity=".6"/>`
  const tabs = Object.keys(CREATIVE_TABS)
  const tabIcon = { Commands: 'command', Skills: 'book-purple', Tools: 'pickaxe-iron', Helpers: 'egg' }
  // Game set: the real creative window (search tab), the real tab sprites (26x32, every 27 px) and scroller
  const gw = K.tex('window.creativeSearch') && K.tex('creative.tabTopSelected') && K.tex('creative.tabTopUnselected')
  // unselected tabs behind the panel
  const tabAt = (i) => (gw ? ox + i * 27 : ox + i * 29)
  const drawTab = gw ? (i, sel) => {
    const n = 'creative.tabTop' + (sel ? 'Selected' : 'Unselected') + (i > 0 && K.tex('creative.tabTopSelectedMid') ? 'Mid' : '')
    const x = tabAt(i), y = oy - 28
    return K.use(K.texDef(d, n), x, y) + K.use(K.item(d, tabIcon[tabs[i]]), x + 5, y + 9)
  } : (i, sel) => {
    const x = tabAt(i), y = oy - 28, h = sel ? 32 : 30
    let s = K.panel(x, y, 28, h)
    if (sel) s += `<rect x="${x + 1}" y="${oy}" width="26" height="4" fill="${K.C.panel}"/><rect x="${x + 1}" y="${oy}" width="2" height="4" fill="#FFF"/>`
    return s + K.use(K.item(d, tabIcon[tabs[i]]), x + 6, y + 9)
  }
  tabs.forEach((t, i) => { if (t !== tab) b += drawTab(i, false) })
  b += gw ? K.use(K.texDef(d, 'window.creativeSearch'), ox, oy) : K.panel(ox, oy, 195, 136)
  tabs.forEach((t, i) => { if (t === tab) b += drawTab(i, true) })
  b += K.text(tab, ox + 8, oy + 6, { defs: d, color: K.C.title, shadow: false })
  // search field (the game's 89x12 box; part of the real window in the game set)
  if (!gw) b += `<rect x="${ox + 81}" y="${oy + 4}" width="89" height="12" fill="#000"/><rect x="${ox + 81}" y="${oy + 4}" width="89" height="1" fill="#373737"/>`
  b += query ? K.text(query, ox + 83, oy + 6, { defs: d }) + K.text('_', ox + 84 + K.textWidth(query), oy + 6, { defs: d }) : K.text('Search...', ox + 83, oy + 6, { defs: d, color: K.C.darkGray, shadow: false })
  const list = CREATIVE_TABS[tab].filter(([, n]) => !query || n.toLowerCase().includes(query.toLowerCase()))
  let tipSvg = ''
  for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) {
    const i = r * 9 + c, x = ox + 8 + c * 18, y = oy + 17 + r * 18
    const it = list[i]
    b += K.slot(d, x, y, { item: it ? K.item(d, it[0]) : null, hover: i === hoverIndex && !!it, bare: gw })
    if (i === hoverIndex && it) { const ln = [{ t: it[1], color: K.C.white }, { t: it[2] }, { t: 'Press: puts it in the prompt', color: K.C.darkGray }]; const tw = K.tooltip(new K.Defs('tmp'), 0, 0, ln).w; tipSvg = K.tooltip(d, Math.min(x + 12, W - tw - 1), y + 12, ln).svg }
  }
  // scroll bar
  if (gw && K.tex('creative.scroller')) b += K.use(K.texDef(d, 'creative.scroller'), ox + 175, oy + 18)
  else b += `<rect x="${ox + 174}" y="${oy + 17}" width="14" height="112" fill="#8B8B8B"/><rect x="${ox + 174}" y="${oy + 17}" width="14" height="1" fill="#373737"/><rect x="${ox + 174}" y="${oy + 17}" width="1" height="112" fill="#373737"/><rect x="${ox + 187}" y="${oy + 18}" width="1" height="111" fill="#FFF"/><rect x="${ox + 175}" y="${oy + 128}" width="13" height="1" fill="#FFF"/>`
  if (!gw) b += `<rect x="${ox + 175}" y="${oy + 18}" width="12" height="15" fill="#C6C6C6"/><rect x="${ox + 175}" y="${oy + 18}" width="11" height="1" fill="#FFF"/><rect x="${ox + 175}" y="${oy + 18}" width="1" height="14" fill="#FFF"/><rect x="${ox + 176}" y="${oy + 32}" width="11" height="1" fill="#555"/><rect x="${ox + 186}" y="${oy + 19}" width="1" height="14" fill="#555"/>`
  // hotbar row of the inventory
  for (let c = 0; c < 9; c++) b += K.slot(d, ox + 8 + c * 18, oy + 111, { item: c === 0 ? K.item(d, 'pickaxe-diamond') : null, bare: gw })
  // the active effects, right of the window (the game's EffectsInInventory, large bars)
  const ex = ox + 195 + 2
  fx.forEach((e, i) => {
    const y = oy + i * step, icon = e.fx ? K.effectIcon(d, e.fx) : K.item(d, e.icon)
    b += K.effectBar(d, ex, y, { icon, itemIcon: !e.fx, name: e.name, timer: e.timer, ambient: e.ambient })
    if (o.hoverEffect === i && e.tip) { const t = K.tooltip(new K.Defs('tmp'), 0, 0, e.tip); tipSvg = K.tooltip(d, Math.max(1, Math.min(ex + 12, W - t.w - 1)), Math.min(y + 26, H - t.h - 1), e.tip).svg }
  })
  b += tipSvg
  return doc(W, H, scale, d, b)
}

/** The effects the Inventory lists, from the same facts as the band's icons (hud.js), in the same order, plus the warm
 *  prompt cache (Water Breathing). Times are clock times, not countdowns: a picture is only redrawn on real events.
 *  opts: { now, moments: { refillAgoMs }, clock(ms) -> 'HH:MM' (default: this PC's time) }.
 *  Returns [{ key, fx | icon, name, timer, ambient, tip: [{ t, color }] }]. */
export function inventoryEffects(view, opts = {}) {
  const now = Number(opts.now) || 0, mo = opts.moments || {}, out = []
  const hhmm = opts.clock || ((ms) => { const t = new Date(ms); return String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') })
  const src = (t) => ({ t, color: K.C.darkGray }), f = view.five || {}, wk = view.week, cl = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)))
  const paying = !!(view.extra && view.extra.paying && !view.extra.out) // credits used up do not pay
  if (paying || f.poison) out.push({ key: 'poison', fx: 'poison', name: 'Poison', timer: f.resetLabel ? `Until ${f.resetLabel}` : 'Until the reset', tip: [{ t: 'Poison', color: K.C.white }, { t: 'Extra credits are paying' + (view.extra && view.extra.dollars != null ? `: $${view.extra.dollars} left` : '') }, { t: f.resetLabel ? `Until ${f.resetLabel}, when the session is back` : 'Until the session is back' }, src('From usage limits')] })
  if (wk && !wk.stale && cl(wk.left) <= 10) out.push({ key: 'hunger', fx: 'hunger', name: 'Hunger', timer: wk.resetLabel ? `Until ${wk.resetLabel}` : 'Until the reset', tip: [{ t: 'Hunger', color: K.C.white }, { t: `The week is nearly used up: ${cl(wk.left)}% left` }, { t: wk.resetLabel ? `Until it resets ${wk.resetLabel}` : 'Until the week resets' }, src('From usage limits')] })
  const modes = Array.isArray(view.modes) ? view.modes : []
  if (modes.includes('plan')) out.push({ key: 'plan', icon: 'map', ambient: true, name: 'Plan mode', timer: 'Until turned off', tip: [{ t: 'Plan mode', color: K.C.white }, { t: 'Claude plans; files stay as they are' }, src('From the session mode')] })
  if (modes.includes('auto')) out.push({ key: 'auto', icon: 'speed', ambient: true, name: 'Auto-accept', timer: 'Until turned off', tip: [{ t: 'Auto-accept', color: K.C.white }, { t: 'Edits go in without asking' }, src('From the session mode')] })
  const c = view.cache, end = c && c.endedAt != null && !view.working ? c.endedAt + (Number(c.ttlS) || 0) * 1000 : null
  if (end && end > now) out.push({ key: 'cache', fx: 'waterBreathing', name: 'Water Breathing', timer: `Until ${hhmm(end)}`, tip: [{ t: 'Water Breathing', color: K.C.white }, { t: 'The prompt cache is warm: a prompt now costs less' }, { t: `Until ${hhmm(end)}` + (c.hit != null ? `, last hit ${cl(c.hit)}%` : '') }, src('From the transcript')] })
  if (mo.refillAgoMs != null && mo.refillAgoMs >= 0 && mo.refillAgoMs < REGEN_S * 1000 && !f.ultra) out.push({ key: 'regeneration', fx: 'regeneration', name: 'Regeneration', timer: 'Just now', tip: [{ t: 'Regeneration', color: K.C.white }, { t: 'The session just refilled' }, src('From usage limits')] })
  if (f.ultra) out.push({ key: 'absorption', fx: 'absorption', name: 'Absorption', timer: 'Infinite', tip: [{ t: 'Absorption', color: K.C.white }, { t: 'No 5-hour limit on this plan' }, src('From usage limits')] })
  const mk = view.mark
  if (mk && ['rare', 'epic', 'legendary'].includes(mk.tier)) out.push({ key: 'luck', fx: 'luck', name: 'Luck', timer: 'This session', tip: [{ t: 'Luck', color: K.C.white }, { t: `${mk.name || 'A'} session colour`, color: K.RARITY[mk.tier] }, { t: `${mk.tier[0].toUpperCase() + mk.tier.slice(1)}${mk.oneIn ? `: 1 in ${mk.oneIn}` : ''}` }, src('From the session id')] })
  return out
}

// ======================================================================================================
// OPTIONS: the game's own way. Every option is a button reading "Name: Value" that steps to the next value when
// pressed; a short main page of category buttons opens one page each; Reset to defaults and Done on every page.
// OPTION_PAGES is plain data (no functions): the one list the mod's options.ts and these pictures both read.
// (the Options pane shows the game's own screens, GAME_PAGES below, each row placed by its key;
// the mod's pages here stay the data, and optionsPage draws them for the look's demo pictures.)
// Row: { key, label, values: [{ value, label, needs? }], tip, def, needs?, group?, opens?, action?, slider?, footer?,
//        family?, look? }
//   values  the steps, in order (an empty list for a button that opens a page or does something)
//   def     the first-load value (an install option of the same key, when the person set one, wins)
//   needs   a name in OPTION_NEEDS: while it is unmet the row (or that value) cannot be chosen and says why
//   group   a small heading over the rows that share it        opens   the page id a "..." button opens
//   action  what a plain button does (resetAll, importTextures, useAllGame, useAllMine)  footer  drawn in the footer
//   slider  drawn as the game's slider (a percent)             look    the hudSvg option it feeds, when there is one
//   family  a texture piece: the compare page's family key (the pack names it covers are that family's list)
//   wide    drawn across the list (310), on a row of its own
// ======================================================================================================
const ONOFF = [{ value: true, label: 'ON' }, { value: false, label: 'OFF' }]
const MC = [{ value: 'game', label: 'Minecraft', needs: 'pack' }, { value: 'mine', label: 'Ours' }]
/** What a row or a value can need. fact: true on this PC (the mod sets the facts); option: another option's value. */
export const OPTION_NEEDS = {
  pack: { fact: 'pack', why: 'No game files found: import them first', short: 'no game found' },
  probeToolRow: { fact: 'probeToolRow', why: 'Not shown to work in this app yet: run /hb probe first' },
  overlay: { fact: 'overlay', why: 'Only where its small program can run', short: 'not on this PC' },
  menuWindow: { fact: 'overlay', option: 'menus', is: 'window', why: 'Only with the menu over the window' },
  numbers: { option: 'numbers', is: true, why: 'Numbers are OFF' },
  hotbar: { option: 'showHotbar', is: true, why: 'The hotbar is hidden' },
  worldBehind: { option: 'backdrop', is: 'world', why: 'Only with Steve\'s world behind the chat' },
  moving: { option: 'motion', not: 'still', why: 'Motion is Still: nothing moves' },
}
/** Page ids in the order the main page lists them, and the title each page draws. */
export const OPTION_TITLES = { options: 'Options', hud: 'HUD', textures: 'Textures', world: 'Sky and World', motion: 'Motion', appLook: 'App Look', readings: 'Readings' }
const show = (key, label, tip, look) => ({ key, label, values: ONOFF, def: true, tip, group: 'Show each part', ...(look ? { look } : {}) })
// (the readings left the hotbar for the Inventory screen's Statistics tab; each row still leaves one out there)
const hot = (key, label, tip) => ({ key, label, values: ONOFF, def: true, tip, group: 'Statistics tab' })
const piece = (key, label, family, tip, group, def = 'game') => ({ key, label, values: MC, def, tip, group, needs: 'pack', family })
const each = (key, label, tip) => ({ key, label, values: ONOFF, def: true, tip, group: 'Each one', needs: 'moving' })
const pct = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => ({ value: from + i * step, label: (from + i * step) + '%' }))
export const OPTION_PAGES = {
  options: [
    { key: 'hidden', label: 'Hide HUD', values: [{ value: false, label: 'OFF' }, { value: true, label: 'ON' }], def: false, tip: 'Hides the band. /hb show brings it back (the game\'s F1)', look: 'hidden' },
    { key: 'hud', label: 'HUD...', values: [], opens: 'hud', tip: 'Where the HUD sits, how big it is, and which parts it shows' },
    { key: 'textures', label: 'Textures...', values: [], opens: 'textures', tip: 'Minecraft pictures from your own game, or our own drawings' },
    { key: 'world', label: 'Sky and World...', values: [], opens: 'world', tip: 'The ground behind the HUD, the time of day, the clouds and the moon' },
    { key: 'motion', label: 'Motion...', values: [], opens: 'motion', tip: 'How much moves: all of it, at half speed, or nothing' },
    { key: 'appLook', label: 'App Look...', values: [], opens: 'appLook', tip: 'The app\'s colours, what is behind the chat, and the small extras' },
    { key: 'readings', label: 'Readings...', values: [], opens: 'readings', tip: 'When the hearts count as low, when the boss bar shows, the cache time, and when a reading is old' },
    { key: 'resetAll', label: 'Reset everything', values: [], action: 'resetAll', footer: true, tip: 'Puts every option on every page back to how it was at install' },
  ],
  hud: [
    { key: 'place', label: 'Place', values: [{ value: 'band', label: 'Band' }, { value: 'corner', label: 'Corner widget' }, { value: 'both', label: 'Both' }], def: 'band', tip: 'The band above the prompt, the small corner widget, or both', group: 'Layout' },
    { key: 'band', label: 'Band', values: [{ value: 'compact', label: 'Compact' }, { value: 'full', label: 'Full' }], def: 'compact', tip: 'Compact is short. Full has room for the held item name, the news line and toasts', group: 'Layout', look: 'band' },
    { key: 'size', label: 'Size', values: [{ value: 2, label: '2x' }, { value: 3, label: '3x' }, { value: 'auto', label: 'Auto' }], def: 2, tip: 'How big the game pixels are. Auto picks 3x when the window is wide; 3x needs one at least 726 px wide', group: 'Layout', look: 'scale' },
    { key: 'menuRow', label: 'Menu buttons', values: ONOFF, def: false, tip: 'Three small app buttons under the band: Menu, Statistics and Options. /hb opens the menu too', group: 'Layout' },
    { key: 'menus', label: 'Menus', values: [{ value: 'window', label: 'Over the window' }, { value: 'chat', label: 'In the chat' }], def: 'window', tip: 'Where /hb opens the Game Menu and the Options: over the whole window, as the game does, or beside the chat', group: 'Layout' },
    { key: 'menuStyle', label: 'Menu', values: [{ value: 'game', label: 'Game Menu' }, { value: 'side', label: 'Side List' }], def: 'game', needs: 'overlay', tip: 'The menu over the window: the game\'s own Esc menu, or a list at the side that leaves your chat in view', group: 'Layout' },
    { key: 'menuKey', label: 'Menu key', values: [{ value: 'alt+e', label: 'Alt+E' }, { value: 'alt+m', label: 'Alt+M' }, { value: 'alt+h', label: 'Alt+H' }, { value: 'ctrl+shift+h', label: 'Ctrl+Shift+H' }, { value: 'off', label: 'OFF' }], def: 'alt+e', needs: 'menuWindow', tip: 'This key opens and closes the menu, only while Claude is in front', group: 'Layout' },
    { key: 'pointer', label: 'Hover and click', values: [{ value: 'off', label: 'OFF' }, { value: 'on', label: 'ON' }], def: 'on', tip: 'Point at a part of the band for its tooltip, click it to open its screen. Turn it off here or with /hb pointer off', group: 'Layout' },
    { key: 'numbers', label: 'Numbers', values: ONOFF, def: false, tip: 'The figures beside the meters. OFF: with Hover and click ON, point at a meter and its tooltip has the figure; with it OFF, Debug and /hb status have them', group: 'Numbers', look: 'figures' },
    { key: 'numbersSession', label: 'Session number', values: ONOFF, def: true, tip: 'The session % left of the hearts', group: 'Numbers', needs: 'numbers' },
    { key: 'numbersWeek', label: 'Week number', values: ONOFF, def: true, tip: 'The week % right of the food', group: 'Numbers', needs: 'numbers' },
    { key: 'numbersContext', label: 'Context number', values: ONOFF, def: true, tip: 'The context % used, left of the hotbar (or as the level number)', group: 'Numbers', needs: 'numbers' },
    { key: 'levelSpot', label: 'Level number', values: [{ value: 'compactions', label: 'Compactions' }, { value: 'context', label: 'Context %' }], def: 'compactions', tip: 'The green number over the bar: how many times the context was compacted, as in the terminal, or the context % used', group: 'Numbers' },
    show('showHearts', 'Hearts', 'The 5-hour session: ten hearts'),
    show('showFood', 'Food', 'The week: ten pieces of food'),
    show('showBubbles', 'Bubbles', 'The prompt cache: the bubbles go one by one as it cools'),
    show('showXp', 'Experience bar', 'How full the context is'),
    show('showLevel', 'Level', 'The green number over the experience bar (Level number says which)'),
    show('showHotbar', 'Hotbar', 'Steve\'s own items, 9 of his 36 slots, the one in his hand selected'),
    show('showHeldName', 'Held item name', 'His pickaxe\'s name, for 2 s when the model changes (his tools change tier)'),
    show('showNews', 'News line', 'One short line when something changes, for 3 s', 'news'),
    { key: 'bossBar', label: 'Boss bar', values: [{ value: 'always', label: 'Always' }, { value: 'low', label: 'When low' }, { value: 'off', label: 'OFF' }], def: 'always', tip: 'The week of the model in use as a boss bar: always while that model is in use, only when it is low (Online... > Low food at), or never', group: 'Show each part' },
    { key: 'bossOther', label: 'Other model\'s bar', values: [{ value: false, label: 'OFF' }, { value: true, label: 'ON' }], def: false, tip: 'A grey bar for a model\'s week while you use another model', group: 'Show each part' },
    show('showEffects', 'Status effects', 'The icons top right: plan mode, auto-accept, credits paying and more'),
    show('showToasts', 'Toasts', 'A card for 5 s on a real event, like the session refilling (Full band only)', 'toast'),
    show('showHelperDots', 'Helper dots', 'A dot on the bar for each helper at work'),
    show('showTooltips', 'Tooltips', 'The figure, the reset time and the source of the part you point at. They need Hover and click ON'),
    show('showDeathScreen', 'Death screen', 'You Died! when the session is used up, and when it is back'),
    hot('itemPickaxe', 'Model', 'The model in use and its effort (his own pickaxe in the hotbar is of the model\'s tier)'),
    hot('itemBook', 'Prompts', 'How many prompts you sent'),
    hot('itemIngot', 'Money spent', 'Dollars spent this session'),
    hot('itemEmerald', 'Extra credits', 'Extra credits left'),
    hot('itemTotem', 'Reset totem', 'A reset you declared'),
    hot('itemBed', 'Cache', 'How long the cache stays warm, or how long Claude has been idle'),
    hot('itemGrass', 'Git lines', 'Lines added and removed'),
  ],
  textures: [
    { key: 'textureSet', label: 'Set', values: MC, def: 'game', tip: 'Minecraft: the pictures from your own game, kept on this PC. Ours: our own drawings' },
    piece('texHearts', 'Hearts', 'hearts', 'Every kind of heart: red, gold, poison, frozen, the blink', 'The HUD'),
    piece('texFood', 'Food', 'food', 'The food row and its Hunger look', 'The HUD'),
    piece('texAir', 'Air bubbles', 'air', 'The cache bubbles, the pop and the empty bubble', 'The HUD'),
    piece('texHotbar', 'Hotbar strip', 'hotbar', 'The nine cells', 'The HUD'),
    piece('texOffhand', 'Offhand cell', 'offhand', 'The cell left of the hotbar that holds the totem', 'The HUD'),
    piece('texSelection', 'Selection frame', 'selection', 'The frame on the held cell', 'The HUD'),
    piece('texXp', 'Experience bar', 'xp', 'The bar and the level number', 'The HUD'),
    piece('texLocator', 'Locator bar', 'locator', 'The dots for helpers at work', 'The HUD'),
    piece('texBoss', 'Boss bars', 'boss', 'The Fable and spend limit bars', 'The HUD'),
    piece('texEffectFrames', 'Effect frames', 'effect', 'The frames the status effects sit in', 'The HUD'),
    piece('texEffects', 'Effect icons', 'effects', 'Poison, Absorption, Regeneration, Hunger, Luck', 'The HUD'),
    piece('texToast', 'Toast', 'toast', 'The card that slides in on a real event', 'The HUD'),
    piece('texTooltip', 'Tooltip', 'tooltip', 'The box you see on hover', 'The HUD'),
    piece('texFont', 'Font', 'font', 'Every number and word in the pictures', 'The HUD'),
    piece('texSunMoon', 'Sun and moon', 'sky', 'The sun and the eight moon phases', 'The HUD'),
    piece('texButtons', 'Buttons', 'buttons', 'The buttons in these screens', 'Windows and buttons'),
    piece('texSlider', 'Slider', 'slider', 'The slider in Options', 'Windows and buttons'),
    piece('texTextField', 'Text field', 'textfield', 'The search box', 'Windows and buttons'),
    piece('texSlots', 'Slots', 'slots', 'The item slots', 'Windows and buttons'),
    piece('texWindow', 'Window panel', 'window', 'The grey window', 'Windows and buttons'),
    piece('texInventory', 'Inventory window', 'creative', 'Its tabs, search box and scroll bar', 'Windows and buttons'),
    piece('texMenu', 'Backgrounds', 'menu', 'The menu backgrounds behind the lists in these screens. Ours at first, with your game\'s pictures too', 'Windows and buttons', 'mine'),
    piece('texItems', 'Items', 'items', 'Every item: the pickaxes, the book, the gold and the rest', 'Items and blocks'),
    piece('texBlocks', 'Blocks', 'blocks', 'The blocks of the world in the band, and the dirt behind the chat', 'Items and blocks'),
    { key: 'importTextures', label: 'Import from my game...', values: [], action: 'importTextures', group: 'From your game', tip: 'Reads the pictures from your own Minecraft: Java Edition. They stay on this PC' },
    { key: 'useAllGame', label: 'Use all Minecraft', values: [], action: 'useAllGame', group: 'From your game', needs: 'pack', tip: 'Every piece above from your game' },
    { key: 'useAllMine', label: 'Use all ours', values: [], action: 'useAllMine', group: 'From your game', tip: 'Every piece above as our own drawing' },
  ],
  world: [
    { key: 'ground', label: 'Ground', values: [{ value: 'world', label: 'World' }, { value: 'dirt', label: 'Dirt' }, { value: 'plain', label: 'Plain' }], def: 'world', tip: 'Behind the HUD: the world, the dirt of the menus, or nothing', look: 'ground' },
    { key: 'barGlass', label: 'Bar glass', values: pct(0, 100, 10), def: 40, slider: true, needs: 'worldBehind', tip: 'How dark the glass behind the HUD is. At 0% there is none: you see the world as clear as beside the chat' },
    { key: 'skyTime', label: 'Sky time', values: [{ value: 'clock', label: 'My clock' }, { value: 'session', label: 'Session' }, { value: 'noon', label: 'Noon' }, { value: 'sunset', label: 'Sunset' }, { value: 'night', label: 'Night' }], def: 'clock', tip: 'My clock: the time on this PC, as outside. Session: the 5 hours are one day (with no 5-hour limit, your clock). Or always noon, sunset or night' },
    { key: 'clouds', label: 'Clouds', values: ONOFF, def: true, tip: 'The game\'s flat clouds over the world' },
    { key: 'moon', label: 'Moon', values: [{ value: 'week', label: 'Follows week' }, { value: 'full', label: 'Always full' }], def: 'week', tip: 'Follows week: the moon wanes as the week is used. Or always a full moon' },
  ],
  motion: [
    { key: 'motion', label: 'Motion', values: [{ value: 'lively', label: 'Lively' }, { value: 'gentle', label: 'Gentle' }, { value: 'still', label: 'Still' }], def: 'lively', tip: 'Lively: as in the game. Gentle: half speed. Still: nothing moves but the timers', look: 'motion' },
    // (Windows' "Show animations" OFF makes the app report reduced motion, and then nothing moved; the mod
    // cannot read that, so the person decides. Stay still is the default: a stored object without the key reads so)
    { key: 'reducedMotion', label: 'When Windows animations are off', values: [{ value: 'still', label: 'Stay still' }, { value: 'move', label: 'Move anyway' }], def: 'still', needs: 'moving', wide: true, tip: 'Windows animations are off on many PCs (Windows settings: Show animations, or Animation effects). Then the app asks pictures to keep still, and nothing in Hungerbar moves. Stay still: do as Windows asks. Move anyway: Motion Lively or Gentle plays all the same. Still always stays still', look: 'reducedMotion' },
    each('shakeHearts', 'Low-heart shake', 'The hearts shake when they are low (Online... > Low hearts at)'),
    each('jitterFood', 'Food jitter', 'The food hops as in the game, faster as the week runs low'),
    each('glint', 'Glint', 'The shine on the pickaxe when an effort is set'),
    each('cloudDrift', 'Cloud drift', 'The clouds drift slowly'),
    each('toastSlide', 'Toast slide', 'Toasts slide in instead of just showing'),
    // (Level pop is gone: the game has no level pop; a stored levelPop is ignored, options.ts optionsFrom)
    each('swing', 'Pickaxe swing', 'The pickaxe swings while a turn runs'),
  ],
  appLook: [
    // (the game's chat by default, the rest a choice. Each look is theme.js CHAT_LOOKS: a pick also
    // sets Colours and Veil to the look's own, options.ts withValue; Veil stays the glass's opacity after it)
    { key: 'chatLook', label: 'Chat look', values: [{ value: 'chat', label: 'The game\'s chat' }, { value: 'frost', label: 'Frosted brown' }, { value: 'solid', label: 'Solid brown' }, { value: 'grey', label: 'Game grey' }, { value: 'boxes', label: 'Black boxes' }], def: 'chat', tip: 'The glass behind the chat. The game\'s chat, for dark mode: black at 50%, the world sharp behind it (in light mode pick Game grey). Frosted brown: brown at 60%, the world blurred. Solid brown: nothing shows through. Game grey, for light mode: the game\'s container grey, as the Inventory, solid. Black boxes, for dark mode: no glass, a black box at 50% behind each message and tool row, the world clear between them (/hb lab test 14 checks that your app draws them). A pick also sets Colours and Veil; move Veil after it to make the glass more or less see-through' },
    { key: 'colours', label: 'Colours', values: [{ value: 'game', label: 'Minecraft' }, { value: 'grey', label: 'Grey' }, { value: 'app', label: 'App\'s own' }], def: 'grey', tip: 'Minecraft: the game\'s colours on dirt-brown panels. Grey: the same on neutral grey. App\'s own: the app\'s colours' },
    { key: 'backdrop', label: 'Behind chat', values: [{ value: 'dirt', label: 'Dirt' }, { value: 'world', label: 'World' }, { value: 'off', label: 'OFF' }], def: 'world', tip: 'Behind the conversation: Steve\'s world across the window (the band then keeps only the HUD), the menu dirt, or nothing. In a small window the chat covers most of the world: pick Dirt, and the band shows Steve' },
    { key: 'veil', label: 'Veil', values: pct(0, 100, 10), def: 50, slider: true, tip: 'How solid the glass of the Chat look is over the backdrop (a Chat look sets it). At 100% nothing shows through' },
    { key: 'toolIcons', label: 'Tool icons', values: [{ value: false, label: 'OFF' }, { value: true, label: 'ON' }], def: false, needs: 'probeToolRow', tip: 'An item beside each tool row in the chat: a book for Read, a quill for Edit' },
    { key: 'footer', label: 'Footer line', values: ONOFF, def: true, tip: 'The short line under the prompt: when the session and the week reset (every figure while the HUD is hidden)' },
    { key: 'spinnerMark', label: 'Spinner mark', values: ONOFF, def: true, tip: 'A small heart on the spinner while the hearts are low' },
  ],
  readings: [
    { key: 'lowHearts', label: 'Low hearts at', values: pct(10, 30, 10), def: 20, tip: 'At this or less the hearts count as low and shake' },
    { key: 'lowFood', label: 'Low food at', values: pct(10, 30, 10), def: 20, tip: 'Only for the boss bar (Video Settings > Boss bar: When low): it shows when the week has this much left or less. The food itself is drawn as in the game at every level' },
    { key: 'cacheTime', label: 'Cache time', values: [{ value: 5, label: '5 min' }, { value: 60, label: '1 hour' }], def: 5, tip: 'How long the prompt cache lasts on your plan: the bubbles count it down' },
    { key: 'deathWords', label: 'Death screen', values: [{ value: 'game', label: 'You Died!' }, { value: 'plain', label: 'Plain' }], def: 'game', tip: 'You Died!, as the game says it, or the plain words Session used up' },
    { key: 'staleAfter', label: 'Stale after', values: [{ value: 5, label: '5 min' }, { value: 15, label: '15 min' }, { value: 60, label: '60 min' }], def: 15, tip: 'A reading older than this is greyed out and shows ~ (the Fable week: never before 15 min)' },
  ],
}
/** The first-load value of every key (the mod's defaultsFrom lays the install options over this). */
export function optionDefaults() { const o = {}; for (const rows of Object.values(OPTION_PAGES)) for (const r of rows) if (r.values.length) o[r.key] = r.def; return o }
/** Is a need met? needs: a name in OPTION_NEEDS; values: the options; facts: { pack, probeToolRow }. */
export function needMet(needs, values, facts) {
  const n = needs && OPTION_NEEDS[needs]; if (!n) return true
  if (n.fact && !(facts && facts[n.fact])) return false
  if (!n.option) return true
  return 'is' in n ? values[n.option] === n.is : values[n.option] !== n.not
}
/** Another program on this PC has the menu's key (facts.keyTaken: the key it was). */
export const keyIsTaken = (values, facts) => !!(facts && facts.keyTaken) && facts.keyTaken === values.menuKey
export const KEY_TAKEN = 'Another program has this key: pick another one'
/** The words on a row's button: "Name: Value", or the label alone for a button that opens a page or does something.
 *  A value that cannot be chosen now shows the value in use instead, with a short why when there is one. */
export function optionLabel(row, values = optionDefaults(), facts = {}) {
  if (!row.values.length) return row.label
  let v = row.values.find((x) => x.value === values[row.key]) || row.values.find((x) => x.value === row.def) || row.values[0]
  let why = ''
  if (v.needs && !needMet(v.needs, values, facts)) { why = needMet(row.needs, values, facts) ? OPTION_NEEDS[v.needs].short || '' : ''; v = row.values.find((x) => !x.needs || needMet(x.needs, values, facts)) || v }
  if (row.key === 'menuKey' && keyIsTaken(values, facts)) why = 'taken'
  return `${row.label}: ${v.label}${why ? ` (${why})` : ''}`
}
const wrapWords = (s, max) => { const out = []; let line = ''; for (const w of String(s).split(' ')) { const t = line ? line + ' ' + w : w; if (line && K.textWidth(t) > max) { out.push(line); line = w } else line = t } if (line) out.push(line); return out }
/** The facts these pictures assume when the caller gives none: a pack when the Game set is on, no probe yet. */
const factsNow = () => ({ pack: !!K.packInfo(), probeToolRow: false })
export const OPTION_W = 330, OPTION_HEAD = 33, OPTION_FOOT = 33, OPTION_ROW = 25, OPTION_GROUP = 16

/** One Options page, the game's layout (OptionsSubScreen): the title in a 33 px header, a list of "Name: Value" buttons in
 *  two columns of 150 (rows 25 apart), a small heading over each group, and a footer with Reset to defaults and Done.
 *  The main page is the game's OptionsScreen: Hide HUD across the top, the category buttons in a grid, no list.
 *  o: { values (the options; default the first-load values), facts ({ pack, probeToolRow, packLabel, packCount }),
 *       hover (a row key, or 'reset' / 'done'), idPrefix (so many pictures share a page), part: 'all' | 'header' (the title strip alone: the real pane puts the
 *       app's own buttons under it) }. Returns an SVG string. */
export function optionsPage(page = 'options', scale = 2, o = {}) {
  const rows = OPTION_PAGES[page] || OPTION_PAGES.options, title = OPTION_TITLES[page] || 'Options'
  const values = { ...optionDefaults(), ...(o.values || {}) }, facts = { ...factsNow(), ...(o.facts || {}) }
  const W = OPTION_W, d = new K.Defs((o.idPrefix || '') + 'op' + page.slice(0, 3))
  const info = page === 'textures' ? texturesInfo(facts) : ''
  const head = OPTION_HEAD + (info ? 8 : 0)
  const body = rows.filter((r) => !r.footer), foot = rows.filter((r) => r.footer)
  const L = mid(W) - 155, R = mid(W) + 5
  const place = [] // { row, x, y, w } or { group, y }
  let y = 0
  if (page === 'options') {
    y = head + 6
    body.forEach((r, i) => {
      if (i === 0) { place.push({ row: r, x: L, y, w: 310 }); return }
      const k = i - 1; place.push({ row: r, x: k % 2 ? R : L, y: y + 32 + Math.floor(k / 2) * 24, w: 150 })
    })
    y += 32 + Math.ceil((body.length - 1) / 2) * 24 + 4
  } else {
    y = head + 2; let col = 0, grp = null
    for (const r of body) {
      if ((r.group || null) !== grp) { if (col) { y += OPTION_ROW; col = 0 } grp = r.group || null; if (grp) { place.push({ group: grp, y }); y += OPTION_GROUP } }
      // (a wide row on a row of its own)
      if (r.wide) { if (col) { y += OPTION_ROW; col = 0 } place.push({ row: r, x: L, y: y + 2, w: 310 }); y += OPTION_ROW; continue }
      place.push({ row: r, x: col ? R : L, y: y + 2, w: 150 }); col = 1 - col; if (!col) y += OPTION_ROW
    }
    if (col) y += OPTION_ROW
    y += 2
  }
  const H = o.part === 'header' ? head : y + OPTION_FOOT
  let b = worldBackdrop(d, W, H)
  b += K.text(title, mid(W), info ? 9 : 13, { defs: d, align: 'center' })
  if (info) b += K.text(info, mid(W), 21, { defs: d, align: 'center', color: K.C.gray })
  if (o.part === 'header') return doc(W, H, scale, d, b + sep(d, 0, head - 2, W, 'menu.headerSeparator'))
  if (page !== 'options') b += listArea(d, 0, head, W, y - head)
  let tip = ''
  for (const p of place) {
    if (p.group) { b += K.text(p.group, mid(W), p.y + 5, { defs: d, align: 'center' }); continue }
    const r = p.row, ok = needMet(r.needs, values, facts), hov = o.hover === r.key, st = !ok ? 'disabled' : hov ? 'hover' : 'normal'
    const label = optionLabel(r, values, facts)
    if (r.slider) { const v = Number(values[r.key]), lo = r.values[0].value, hi = r.values[r.values.length - 1].value; b += K.slider(d, p.x, p.y, p.w, label, (v - lo) / (hi - lo), hov ? 'hover' : 'normal') } else b += K.button(d, p.x, p.y, p.w, label, st)
    if (hov) tip = optionTip(d, r, values, facts, p.x + 10, p.y + 22, W, H)
  }
  const fy = H - 27, rk = foot[0] ? foot[0].key : 'reset'
  b += K.button(d, L, fy, 150, foot[0] ? foot[0].label : 'Reset to defaults', o.hover === rk || o.hover === 'reset' ? 'hover' : 'normal') + K.button(d, R, fy, 150, 'Done', o.hover === 'done' ? 'hover' : 'normal')
  if (!tip && (o.hover === rk || o.hover === 'reset')) tip = optionTip(d, foot[0] || { tip: 'Puts the options on this page back to how they were at install', values: [] }, values, facts, L + 10, fy + 22, W, H, true)
  return doc(W, H, scale, d, b + tip)
}
/** The words under the Textures title: what was imported, or that nothing was. */
export function texturesInfo(f) {
  if (!f.pack) return 'No game files found on this PC'
  const p = K.packInfo() || {}, label = f.packLabel || p.label, count = f.packCount || p.count
  return `From your game: ${label || 'imported'}${count ? `, ${count} pictures` : ''}`
}
/** An option's tooltip (the game's: the words in white, wrapped at 200 px); a row that cannot be chosen says why in grey.
 *  Placed under the button, or over it when under would reach the footer and over it would not cover the title. */
function optionTip(d, r, values, facts, x, y, W, H, above = false) {
  const lines = wrapWords(r.tip, 200).map((t) => ({ t, color: K.C.white }))
  const why = [r.needs, ...r.values.map((v) => v.needs)].find((n) => n && !needMet(n, values, facts))
  if (why && (r.needs === why || !r.values.some((v) => v.value === values[r.key] && !v.needs))) lines.push(...wrapWords(OPTION_NEEDS[why].why, 200).map((t) => ({ t, color: K.C.gray })))
  if (r.key === 'menuKey' && !why && keyIsTaken(values, facts)) lines.push(...wrapWords(KEY_TAKEN, 200).map((t) => ({ t, color: K.C.gray })))
  const t = K.tooltip(new K.Defs('tmp'), 0, 0, lines)
  // under the button; over it when under would reach the footer and over it stays clear of the title; else under, kept inside
  const up = y - 22 - t.h, ty = above ? up : y + t.h > H - OPTION_FOOT && up >= OPTION_HEAD ? up : Math.min(y, H - t.h - 1)
  return K.tooltip(d, Math.max(1, Math.min(x, W - t.w - 1)), Math.max(1, ty), lines).svg
}
/** A list area the game's way: the list background, a separator over and under it. */
function listArea(d, x, y, w, h) {
  const lb = K.spritePattern(d, 'menu.listBackground')
  return (lb ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(${lb})"/>` : K.rect(x, y, w, h, '#000', 'fill-opacity=".45"')) + sep(d, x, y - 2, w, 'menu.headerSeparator') + sep(d, x, y + h, w, 'menu.footerSeparator')
}
function sep(d, x, y, w, name) {
  const p = K.spritePattern(d, name), s = K.tex(name)
  if (p) return `<rect x="${x}" y="${y}" width="${w}" height="${s.h}" fill="url(${p})"/>`
  return name === 'menu.headerSeparator' ? K.rect(x, y, w, 1, '#FFFFFF', 'fill-opacity=".25"') + K.rect(x, y + 1, w, 1, '#000', 'fill-opacity=".8"') : K.rect(x, y, w, 1, '#000', 'fill-opacity=".8"') + K.rect(x, y + 1, w, 1, '#FFFFFF', 'fill-opacity=".25"')
}
/** One function per page: the mock, and with { part: 'header' } the title strip of the real pane. */
export const optionsMain = (scale = 2, o = {}) => optionsPage('options', scale, o)
export const optionsHud = (scale = 2, o = {}) => optionsPage('hud', scale, o)
export const optionsTextures = (scale = 2, o = {}) => optionsPage('textures', scale, o)
export const optionsWorld = (scale = 2, o = {}) => optionsPage('world', scale, o)
export const optionsMotion = (scale = 2, o = {}) => optionsPage('motion', scale, o)
export const optionsAppLook = (scale = 2, o = {}) => optionsPage('appLook', scale, o)
export const optionsReadings = (scale = 2, o = {}) => optionsPage('readings', scale, o)
export const OPTION_SCREENS = { options: optionsMain, hud: optionsHud, textures: optionsTextures, world: optionsWorld, motion: optionsMotion, appLook: optionsAppLook, readings: optionsReadings }
/** The old name: the main page. hover: a row key. */
export function options(scale = 2, hover = 'hud') { return optionsMain(scale, { hover }) }

// ======================================================================================================
// OPTIONS AS THE GAME'S OWN SCREENS
// The game's Options screen with its ten buttons, and its pages, each holding the mod's options
// where the game keeps the same kind of thing: the game's own map. Every
// value row is OPTION_PAGES's own (its key, values, needs, tip and default): a page here only says where a row sits.
// Item: a row key | { group } | { key, label } (the game's word for that row) | { opens, label, tip } (a "..." button) |
//       { grey, label, why } (a button of the game's with nothing of the mod's behind it: drawn greyed out).
// The layout is the game's (1.21 code as recalled [likely]): OptionsScreen has a 61 px header (the title, then FOV and
// Online... in one row, 8 apart), a grid of two columns of 150 (8 apart, rows 24) centred in the room between header and
// footer, and Done (200) in a 33 px footer; an OptionsSubScreen has the title in a 33 px header, the list (rows 25, two
// buttons of 150, 10 apart) and Done (200). The picture is the game's smallest GUI screen, 240 tall, or as tall as the
// whole list (no list is scrolled: every value shows at once). Where the game's screen is not a list of buttons (the
// packs, the languages), the mod's rows are drawn as one: the departure is said under those pages.
// ======================================================================================================
const GREY = {
  sounds: { grey: 'sounds', label: 'Music & Sounds...', why: 'Hungerbar makes no sound, so nothing of it is here' },
  telemetry: { grey: 'telemetry', label: 'Telemetry Data...', why: 'Hungerbar sends nothing anywhere, so nothing of it is here' },
  credits: { grey: 'credits', label: 'Credits & Attribution...', why: 'Type /hb credits for who made Hungerbar, and his links' },
  keys: { grey: 'keys', label: 'Key Binds...', why: 'Hungerbar has one key: Open Menu, on this page' },
}
/** The game's pages. parent: where Done goes ('menu': the Game Menu). from: the rows of an OPTION_PAGES page, as listed
 *  there with its own groups. top: the main page's header row. footer: the main page's footer buttons before Done. */
export const GAME_PAGES = {
  options: {
    title: 'Options', parent: null, main: true,
    top: ['hidden', { opens: 'online', label: 'Online...', tip: 'The readings: when the hearts count as low, the boss bar\'s low food, the cache time, when a reading is old; and which readings the Statistics tab shows' }],
    items: [
      { opens: 'skin', label: 'Skin Customization...', tip: 'Steve in the world, the name tag over him, the operator\'s gold name' },
      GREY.sounds,
      { opens: 'video', label: 'Video Settings...', tip: 'The HUD\'s size and place, the ground, the clouds, the world\'s scale, the chat\'s look, what is behind the chat, the veil, and which parts the HUD shows' },
      { opens: 'controls', label: 'Controls...', tip: 'Hover and click, the tooltips, the menu buttons under the band, the click hint' },
      { opens: 'language', label: 'Language...', tip: 'The death screen\'s words' },
      { opens: 'chat', label: 'Chat Settings...', tip: 'The news line, the tool icons in the chat, the footer line, the spinner mark' },
      { opens: 'packs', label: 'Resource Packs...', tip: 'Minecraft pictures from your own game, or our own drawings, piece by piece; the import' },
      { opens: 'access', label: 'Accessibility Settings...', tip: 'How much moves, each moving thing, and the toasts' },
      GREY.telemetry,
      GREY.credits,
    ],
    footer: ['resetAll'],
  },
  online: { title: 'Online Options', parent: 'options', items: ['lowHearts', 'lowFood', 'cacheTime', 'staleAfter', { group: 'Statistics tab' }, 'itemPickaxe', 'itemBook', 'itemIngot', 'itemEmerald', 'itemTotem', 'itemBed', 'itemGrass'] },
  skin: { title: 'Skin Customization', parent: 'options', items: ['worldSteve', 'worldNameTag', 'worldOp'] },
  video: {
    title: 'Video Settings', parent: 'options',
    items: [
      { group: 'Display' }, { key: 'size', label: 'GUI Scale' }, 'band', 'place',
      { group: 'Quality & Performance' }, 'ground', 'barGlass', 'clouds', { key: 'worldScale', label: 'World Scale' }, 'chatLook', 'colours', 'backdrop', 'veil',
      { group: 'Preferences' }, 'showHearts', 'showFood', 'showBubbles', 'showXp', 'showLevel', 'showHotbar', 'showHeldName', 'bossBar', 'bossOther', 'showEffects', 'showHelperDots', 'showDeathScreen', 'prPlace', 'numbers', 'numbersSession', 'numbersWeek', 'numbersContext', 'levelSpot',
    ],
  },
  controls: { title: 'Controls', parent: 'options', items: [{ opens: 'mouse', label: 'Mouse Settings...', tip: 'Hover and click, and the tooltips it shows' }, GREY.keys, 'menuRow', 'hint', 'menus', 'menuStyle', { key: 'menuKey', label: 'Open Menu' }] },
  mouse: { title: 'Mouse Settings', parent: 'controls', items: ['pointer', 'showTooltips'] },
  language: { title: 'Language', parent: 'options', list: true, items: ['deathWords'] },
  chat: { title: 'Chat Settings', parent: 'options', items: ['showNews', 'toolIcons', 'footer', 'spinnerMark'] },
  packs: { title: 'Select Resource Packs', parent: 'options', list: true, from: 'textures', items: [] },
  // (Motion and "When Windows animations are off" each across the list, as the game's Music & Sounds page
  // has its Master Volume (OptionsList.addBig [likely]): the second's words need the room; Motion above it, as its master)
  access: { title: 'Accessibility Settings', parent: 'options', items: [{ key: 'motion', wide: true }, 'reducedMotion', 'shakeHearts', 'jitterFood', 'glint', 'cloudDrift', 'toastSlide', 'swing', 'showToasts'] },
  // (the Game Menu's World Options..., 26.3's place for the world's own settings, as the game-screens page has it [likely])
  worldOptions: { title: 'World Options', parent: 'menu', items: ['skyTime', 'moon', 'worldTree', 'worldHome', 'worldMobs', 'worldSign', 'worldTerrain', 'worldPhantom', 'worldFlowers', 'worldJoke', 'worldSeasons'] },
}
export const GAME_PAGE_IDS = Object.keys(GAME_PAGES)
/** GNOME's one step (overlay-gnome.ts), the last button of Controls while facts.menuAddon says it can be done ('ask') or
 *  undone ('in'). */
export const ADDON_STEP = {
  ask: { label: 'Set Up Alt+E...', tip: 'Puts the menu over Claude and gives it its key: adds a small GNOME extension, then log out and in once' },
  in: { label: 'Remove Alt+E...', tip: 'Takes the small GNOME extension out: the menu then has no key' },
}
/** The row of a key: its value row first (the old main page's "Motion..." shares a key with the Motion row), else a
 *  button that does something. Read at call time: rows added to OPTION_PAGES at load (world-rows.ts) are found. */
export function rowByKey(key) {
  let act = null
  for (const rows of Object.values(OPTION_PAGES)) for (const r of rows) if (r.key === key) { if (r.values.length) return r; if (r.action && !act) act = r }
  return act
}
/** A page's items as listed: its own, or an OPTION_PAGES page's rows with their groups (no footer rows). */
export function pageItems(page) {
  const P = GAME_PAGES[page] || GAME_PAGES.options
  if (!P.from) return P.items
  const out = []
  let grp = null
  for (const r of OPTION_PAGES[P.from] || []) {
    if (r.footer) continue
    if ((r.group || null) !== grp) { grp = r.group || null; if (grp) out.push({ group: grp }) }
    out.push(r.key)
  }
  return out
}
/** is a page item drawn across the list (310)? Its own wide, else its value row's. */
function isWide(it) {
  if (!it || it.group !== undefined || it.opens || it.grey) return false
  if (typeof it === 'object' && it.wide !== undefined) return !!it.wide
  const r = rowByKey(typeof it === 'string' ? it : it.key)
  return !!(r && r.wide)
}
/** The game's Options screens laid out: every button in the game's reading order (row by row, left then right), with
 *  where it is drawn. Each button: { id, kind: 'row' | 'opens' | 'grey' | 'reset' | 'done', label, tip, x, y, w,
 *  row?, opens?, why?, disabled? }; groups: { t, y }. The pane lists the same buttons in the same order. Pure. */
export function gamePageLayout(page = 'options', values = optionDefaults(), facts = factsNow()) {
  const P = GAME_PAGES[page] || GAME_PAGES.options, W = OPTION_W, cx = mid(W)
  const info = page === 'packs' ? texturesInfo(facts) : ''
  const buttons = [], groups = []
  const make = (it, x, y, w) => {
    if (typeof it === 'string' || it.key) {
      const key = typeof it === 'string' ? it : it.key, base = rowByKey(key)
      if (!base) return
      const row = typeof it === 'string' || !it.label ? base : { ...base, label: it.label }
      const why = row.needs && !needMet(row.needs, values, facts) ? OPTION_NEEDS[row.needs].why : null
      const label = optionLabel(row, values, facts)
      buttons.push({ id: row.action === 'resetAll' ? 'reset' : key, kind: row.action === 'resetAll' ? 'reset' : 'row', label, tip: row.tip, x, y, w, row, ...(why ? { why, disabled: true } : {}) })
    } else if (it.opens) buttons.push({ id: it.opens, kind: 'opens', label: it.label, tip: it.tip, x, y, w, opens: it.opens })
    else if (it.act) buttons.push({ id: it.act, kind: 'act', label: it.label, tip: it.tip, x, y, w })
    else if (it.grey) buttons.push({ id: it.grey, kind: 'grey', label: it.label, tip: it.why, x, y, w, why: it.why, disabled: true })
  }
  let H, head
  if (P.main) {
    // OptionsScreen: the header's title and its row (9 + 8 + 20 = 37) centred in 61; the grid centred under it
    head = 61
    const grid = Math.ceil(P.items.length / 2) * 24
    H = Math.max(240, head + grid + OPTION_FOOT)
    const L = cx - 154, R = cx + 4, gy = head + Math.floor((H - head - OPTION_FOOT - grid) / 2)
    P.top.forEach((it, i) => make(it, i ? R : L, 29, 150))
    P.items.forEach((it, i) => make(it, i % 2 ? R : L, gy + Math.floor(i / 2) * 24, 150))
    const fy = H - 27
    ;(P.footer || []).forEach((k) => make(k, L, fy, 150))
    buttons.push({ id: 'done', kind: 'done', label: 'Done', tip: 'Goes back', x: P.footer && P.footer.length ? R : cx - 100, y: fy, w: P.footer && P.footer.length ? 150 : 200 })
  } else {
    // OptionsSubScreen: the list's rows two to a row (a group starts a new row under its heading)
    head = OPTION_HEAD + (info ? 8 : 0)
    const L = cx - 155, R = cx + 5
    let y = head + 2, col = 0, grp = null
    const step = page === 'controls' && ADDON_STEP[facts.menuAddon]
    for (const it of step ? [...pageItems(page), { act: 'menuAddon', wide: true, ...step }] : pageItems(page)) {
      if (it.group !== undefined) { if (col) { y += OPTION_ROW; col = 0 } grp = it.group; groups.push({ t: grp, y }); y += OPTION_GROUP; continue }
      const n = buttons.length
      // (a wide row, 310 across the list, on a row of its own: the item's wide, or its row's)
      if (isWide(it)) {
        if (col) { y += OPTION_ROW; col = 0 }
        make(it, L, y + 2, 310)
        if (buttons.length !== n) y += OPTION_ROW
        continue
      }
      make(it, col ? R : L, y + 2, 150)
      if (buttons.length === n) continue
      col = 1 - col; if (!col) y += OPTION_ROW
    }
    if (col) y += OPTION_ROW
    y += 2
    H = Math.max(240, y + OPTION_FOOT)
    buttons.push({ id: 'done', kind: 'done', label: 'Done', tip: 'Goes back', x: cx - 100, y: H - 27, w: 200 })
  }
  return { page: GAME_PAGES[page] ? page : 'options', title: P.title, W, H, head, info, buttons, groups, parent: P.parent }
}
/** One of the game's Options screens as a picture, with the values in use. o: { values, facts, hover (a button id),
 *  idPrefix }. Returns an SVG string. */
export function gameOptionsPage(page = 'options', scale = 2, o = {}) {
  const values = { ...optionDefaults(), ...(o.values || {}) }, facts = { ...factsNow(), ...(o.facts || {}) }
  const L = gamePageLayout(page, values, facts), { W, H, head, info } = L
  const d = new K.Defs((o.idPrefix || '') + 'go' + L.page.slice(0, 3))
  let b = worldBackdrop(d, W, H)
  const main = !!GAME_PAGES[L.page].main
  b += K.text(L.title, mid(W), main ? 12 : info ? 9 : 12, { defs: d, align: 'center' })
  if (info) b += K.text(info, mid(W), 21, { defs: d, align: 'center', color: K.C.gray })
  if (!main) b += listArea(d, 0, head, W, H - OPTION_FOOT - head)
  for (const g of L.groups) b += K.text(g.t, mid(W), g.y + 5, { defs: d, align: 'center' })
  let tip = ''
  for (const p of L.buttons) {
    const hov = o.hover === p.id, st = p.disabled ? 'disabled' : hov ? 'hover' : 'normal'
    if (p.row && p.row.slider) { const r = p.row, v = Number(values[r.key]), lo = r.values[0].value, hi = r.values[r.values.length - 1].value; b += K.slider(d, p.x, p.y, p.w, p.label, (v - lo) / (hi - lo), hov ? 'hover' : 'normal') } else b += K.button(d, p.x, p.y, p.w, p.label, st)
    if (hov && p.row) tip = optionTip(d, p.row, values, facts, p.x + 10, p.y + 22, W, H)
  }
  return doc(W, H, scale, d, b + tip)
}

// ======================================================================================================
// STATISTICS: the game's four tabs (General / Blocks / Items / Mobs) in a tab bar at the top, a list, Done.
// Blocks and Items have the game's column headers (stat.header with a stat.* icon; the sorted column shows sort_down).
// ======================================================================================================
export const STATS = {
  General: [['Prompts', '37'], ['Tokens in', '1.82M'], ['Tokens out', '96.4k'], ['Money spent', '$43.10'], ['Cache hit', '96%'], ['Compactions', '2'], ['Time played', '3 h 58 m'], ['Files changed', '14']],
  Blocks: {
    cols: [{ icon: 'stat.blockMined', name: 'Times changed' }, { icon: 'stat.itemCrafted', name: 'Times written whole' }, { icon: 'stat.itemPickedUp', name: 'Times read' }],
    rows: [{ name: 'src/hud.ts', item: 'grass', v: [31, 0, 12] }, { name: 'src/limits.ts', item: 'grass', v: [12, 0, 9] }, { name: 'mock.html', item: 'grass', v: [9, 1, 4] }, { name: 'kit.js', item: 'grass', v: [8, 0, 6] }, { name: 'README.md', item: 'grass', v: [2, 0, 3] }],
  },
  Items: {
    cols: [{ icon: 'stat.itemUsed', name: 'Times used' }, { icon: 'stat.itemBroken', name: 'Times it failed' }],
    rows: [{ name: 'Read', item: 'book', v: [212, 3] }, { name: 'Edit', item: 'quill', v: [88, 4] }, { name: 'Bash', item: 'command', v: [61, 7] }, { name: 'Grep', item: 'spyglass', v: [40, 0] }, { name: 'Write', item: 'bookquill', v: [9, 0] }],
  },
  Mobs: [{ name: 'general', lines: ['Ran 4 times', 'Busy for 18 min'] }, { name: 'Explore', lines: ['Ran 2 times', 'Busy for 6 min'] }, { name: 'Plan', lines: ['Ran 1 time', 'Busy for 3 min'] }],
}
export const STAT_TABS = ['General', 'Blocks', 'Items', 'Mobs']
/** statistics(scale, tab, o): o.data (default STATS), o.hoverColumn (a column index: its name as a tooltip), o.hoverTab, o.idPrefix. */
/** a Statistics tab's rows: how tall each is and how many the list shows (the rest are scrolled to). */
export function statRows(tab, bare = true) {
  const H = bare ? 172 : 200, top = 24, bottom = bare ? H - 5 : H - 33
  const [first, each] = tab === 'General' ? [6, 11] : tab === 'Mobs' ? [6, 36] : [23, 20]
  return { top, bottom, first, each, fit: Math.max(1, Math.floor((bottom - top - first) / each)) }
}
/** the game's list scroll bar (AbstractSelectionList, 1.20 [likely]): a 6 px track the list's height,
 *  its knob (list height)^2 / (content height), at least 32 and at most the height less 8, placed at its scroll in px.
 *  The pack's widget/scroller_background and widget/scroller; ours the game's older colours (black, #808080 lit #C0C0C0). */
export function scrollBar(d, x, y0, y1, content, scrolled) {
  const h = y1 - y0, kh = Math.max(32, Math.min(h - 8, Math.floor((h * h) / Math.max(1, content))))
  const max = Math.max(1, content - (h - 4)), ky = Math.max(y0, Math.floor((Math.min(scrolled, max) * (h - kh)) / max) + y0)
  const track = K.tex('widget.scrollerBackground') ? K.nine(d, 'widget.scrollerBackground', x, y0, 6, h) : K.rect(x, y0, 6, h, '#000')
  const knob = K.tex('widget.scroller') ? K.nine(d, 'widget.scroller', x, ky, 6, kh) : K.rect(x, ky, 6, kh, '#808080') + K.rect(x, ky, 5, kh - 1, '#C0C0C0')
  return track + knob
}
export function statistics(scale = 2, tab = 'General', o = {}) {
  // controls false: no tabs and no Done (a pane whose tabs and Done are the app's own buttons): the tab's name is the title
  const bare = o.controls === false
  // (bare, the picture ends under the footer separator, its 2 rows: the 5 rows of menu dirt that were
  // under it read as a frayed strip on a light pane; the list and its rows are where they were, statRows)
  const data = o.data || STATS, W = 330, top = 24, bottom = statRows(tab, bare).bottom, H = bare ? bottom + 2 : 200, d = new K.Defs((o.idPrefix || '') + 'st')
  const tw = 76, tx = 14
  let b = K.menuBackground(d, 0, 0, W, H)
  // the tab bar (the game's TabNavigationBar): black behind the tabs, the header separator only beside them
  b += listArea(d, 0, top, W, bottom - top) + K.rect(0, 0, W, top - 2, '#000') + (bare ? '' : K.rect(tx, top - 2, tw * 4, 2, '#000'))
  if (bare) b += K.text(`Statistics: ${tab}`, mid(W), 8, { defs: d, align: 'center' })
  else STAT_TABS.forEach((t, i) => { b += K.tab(d, tx + i * tw, 0, tw, t, t === tab ? 'selected' : o.hoverTab === t ? 'hover' : 'normal') })
  let tip = ''
  const rx = 15, rw = 300, alt = (i) => (i % 2 ? '#BABABA' : K.C.white)
  // (a tab whose rows pass the list shows a page of them from o.first, the game's scroll bar beside it)
  const sr = statRows(tab, bare), all = tab === 'General' ? data.General : tab === 'Mobs' ? data.Mobs : data[tab].rows
  const paged = all.length > sr.fit, from = paged ? Math.max(0, Math.min(all.length - sr.fit, Math.floor(Number(o.first) || 0))) : 0
  const shown = (arr) => (paged ? arr.slice(from, from + sr.fit) : arr)
  if (tab === 'General') {
    const gx = mid(W) - 110
    shown(data.General).forEach(([n, v], i0) => { const i = i0 + from; const y = top + 6 + i0 * 11; b += K.text(n, gx + 2, y, { defs: d, color: alt(i) }) + K.text(v, gx + 218, y, { defs: d, align: 'right', color: alt(i) }) })
  } else if (tab === 'Mobs') {
    shown(data.Mobs).forEach((m, i0) => { const y = top + 6 + i0 * 36; b += K.text(m.name, rx + 2, y, { defs: d }); m.lines.forEach((l, j) => { b += K.text(l, rx + 12, y + 11 + j * 10, { defs: d, color: '#909090' }) }) })
  } else {
    const t = data[tab], n = t.cols.length, colR = (i) => rx + rw - (n - 1 - i) * 40 - 4, hy = top + 3
    t.cols.forEach((c, i) => {
      const hx = colR(i) - 17
      b += K.use(K.statHeader(d), hx, hy) + K.use(K.statIcon(d, c.icon), hx, hy)
      if (i === 0) b += K.use(K.statIcon(d, 'stat.sortDown'), hx, hy)
      if (o.hoverColumn === i) { const ln = [{ t: c.name, color: K.C.white }], w = K.tooltip(new K.Defs('tmp'), 0, 0, ln).w; tip = K.tooltip(d, Math.max(1, hx - w - 2), hy + 1, ln).svg }
    })
    shown(t.rows).forEach((r, i0) => {
      const i = i0 + from, y = top + 23 + i0 * 20
      b += K.slot(d, rx, y, { item: K.item(d, r.item) }) + K.text(r.name, rx + 22, y + 5, { defs: d, color: alt(i) })
      r.v.forEach((v, j) => { b += K.text(v ? String(v) : '-', colR(j), y + 5, { defs: d, align: 'right', color: alt(i) }) })
    })
  }
  if (paged) b += scrollBar(d, rx + rw + 4, top, bottom, sr.first + all.length * sr.each, from * sr.each)
  if (!bare) b += K.button(d, mid(W) - 100, H - 27, 200, 'Done')
  return doc(W, H, scale, d, b + tip)
}

/** Debug screen (F3): two columns of small text lines, each on its own translucent grey strip. */
export function debug(scale = 2) {
  const W = 400, H = 150, d = new K.Defs('db')
  let b = `<rect width="${W}" height="${H}" fill="url(${K.texPattern(d, 'dirt', 0.45)})"/>`
  const leftLines = ['Hungerbar 1.9.3 (desktop mod)', 'Redraws: 412 (last 3s ago)', '', 'Session: 62% left, resets 21:40', '  from usage limits, read 12s ago', 'Week: 93% left, resets SAT', '  from usage limits, read 12s ago', 'Context: 41% (412k / 1.0M)', '  from the transcript, 4s ago', 'Cache: warm, 3m50s left, hit 96%']
  const rightLines = ['Model: Opus 5.5', 'Effort: high (set)', 'Plan: Max', '', 'Band: 760 x 192 px, 2x', 'Picture: 38,214 chars', 'Ground: world, day', 'Motion: lively']
  const line = (s, x, y, right) => {
    if (!s) return ''
    const w = K.textWidth(s)
    const lx = right ? x - w - 1 : x
    return `<rect x="${lx - 1}" y="${y - 1}" width="${w + 2}" height="9" fill="#505050" fill-opacity=".56"/>` + K.text(s, lx, y, { defs: d, color: K.C.fieldText, shadow: false })
  }
  leftLines.forEach((s, i) => { b += line(s, 2, 2 + i * 9) })
  rightLines.forEach((s, i) => { b += line(s, W - 2, 2 + i * 9, true) })
  return doc(W, H, scale, d, b)
}

/** Scoreboard sidebar: the optional corner widget. Each row is [what it is, the figure as drawn]: the figure is drawn
 *  as given (with its unit: "62%", "$43"), red and right-aligned. */
export function scoreboard(scale = 2, rows = [['Session left', '62%'], ['Week left', '93%'], ['Context used', '41%'], ['Cost', '$43']]) {
  const d = new K.Defs('sb')
  const title = 'Hungerbar'
  const wName = Math.max(...rows.map(([n, v]) => K.textWidth(n + ': ') + K.textWidth(String(v))), K.textWidth(title))
  const W = wName + 4, H = 9 + rows.length * 9 + 1
  let b = `<rect width="${W}" height="9" fill="#000" fill-opacity=".4"/><rect y="9" width="${W}" height="${H - 9}" fill="#000" fill-opacity=".3"/>`
  b += K.text(title, mid(W), 1, { defs: d, align: 'center' })
  rows.forEach(([n, v], i) => {
    const y = 10 + i * 9
    b += K.text(n, 2, y, { defs: d }) + K.text(String(v), W - 1, y, { defs: d, align: 'right', color: K.C.red })
  })
  return doc(W, H, scale, d, b)
}
