// The pictures of the screens whose look/screens.js function draws the mock's own data: the creative inventory with
// the app's real items, the F3 screen with the real readings, and the scoreboard with words beside its figures. Each is
// that function's drawing, line for line, with the data handed in (the look's kit draws every pixel; no game pixel is
// here). Pure. Also fit(): a picture's size, scaled down to fit a pane.
import * as K from '../look/kit.js'
import { CREATIVE_LADDER } from '../look/screens.js'
import type { InventoryEffect } from '../look/screens.js'

/** A picture this long or longer is not drawn (the rule; the Svg cap is 131,072): the pane's words stand alone. */
export const PICTURE_MAX = 100_000

/** A picture's size in CSS px (svgDoc's width and height), scaled down to `maxW` when wider. */
export function fit(source: string, maxW: number): { w: number; h: number } {
  const m = /^<svg[^>]*?\swidth="([\d.]+)"[^>]*?\sheight="([\d.]+)"/.exec(source)
  const w = m ? Number(m[1]) : 300
  const h = m ? Number(m[2]) : 150
  if (!(maxW > 0) || w <= maxW) return { w, h }
  return { w: Math.floor(maxW), h: Math.max(1, Math.round((h * maxW) / w)) }
}

const mid = (W: number) => Math.floor(W / 2)

/** The creative inventory (look/screens.js creative) with these items in its grid: the first 45 that match. */
export function creativePicture(scale: number, tab: string, tabs: readonly string[], items: readonly { icon: string; name: string }[], query: string, o: { effects?: InventoryEffect[]; idPrefix?: string } = {}): string {
  // Game set: past 99,000 characters hold back the look's ladder (tooltip sprites, the effect bars' plates, the effect
  // icons); then draw fewer rows of the grid, nine items at a time (the pane's buttons still list every item)
  let r = creativeBuild(scale, tab, tabs, items, query, o)
  for (const held of CREATIVE_LADDER) {
    if (r.length < 99000 || K.textureSet() !== 'game') break
    r = K.withoutTex(held, () => creativeBuild(scale, tab, tabs, items, query, o))
  }
  const last = CREATIVE_LADDER[CREATIVE_LADDER.length - 1] ?? []
  for (let n = Math.min(items.length, 45) - 9; r.length >= 99000 && n >= 0; n -= 9) {
    const some = items.slice(0, n)
    r = K.textureSet() === 'game' ? K.withoutTex(last, () => creativeBuild(scale, tab, tabs, some, query, o)) : creativeBuild(scale, tab, tabs, some, query, o)
  }
  return r
}

const TAB_ICON: Readonly<Record<string, string>> = { Commands: 'command', Skills: 'book-purple', Tools: 'pickaxe-iron', Helpers: 'egg' }

function creativeBuild(scale: number, tab: string, tabs: readonly string[], items: readonly { icon: string; name: string }[], query: string, o: { effects?: InventoryEffect[]; idPrefix?: string }): string {
  const fx = Array.isArray(o.effects) ? o.effects : []
  const step = 33
  const W = 195 + 8 + (fx.length ? 122 : 0)
  const H = Math.max(136 + 34, fx.length ? 30 + (fx.length - 1) * step + 34 : 0)
  const d = new K.Defs((o.idPrefix || '') + 'cr')
  const ox = 4, oy = 30
  let b = `<rect width="${W}" height="${H}" fill="#000" fill-opacity=".6"/>`
  const gw = K.tex('window.creativeSearch') && K.tex('creative.tabTopSelected') && K.tex('creative.tabTopUnselected')
  const tabAt = (i: number) => (gw ? ox + i * 27 : ox + i * 29)
  const drawTab = (i: number, sel: boolean): string => {
    const x = tabAt(i), y = oy - 28, icon = K.item(d, TAB_ICON[tabs[i]!] ?? 'chest')
    if (gw) {
      const n = 'creative.tabTop' + (sel ? 'Selected' : 'Unselected') + (i > 0 && K.tex('creative.tabTopSelectedMid') ? 'Mid' : '')
      return K.use(K.texDef(d, n), x, y) + K.use(icon, x + 5, y + 9)
    }
    let s = K.panel(x, y, 28, sel ? 32 : 30)
    if (sel) s += `<rect x="${x + 1}" y="${oy}" width="26" height="4" fill="${K.C.panel}"/><rect x="${x + 1}" y="${oy}" width="2" height="4" fill="#FFF"/>`
    return s + K.use(icon, x + 6, y + 9)
  }
  tabs.forEach((t, i) => { if (t !== tab) b += drawTab(i, false) })
  b += gw ? K.use(K.texDef(d, 'window.creativeSearch'), ox, oy) : K.panel(ox, oy, 195, 136)
  tabs.forEach((t, i) => { if (t === tab) b += drawTab(i, true) })
  b += K.text(tab, ox + 8, oy + 6, { defs: d, color: K.C.title, shadow: false })
  if (!gw) b += `<rect x="${ox + 81}" y="${oy + 4}" width="89" height="12" fill="#000"/><rect x="${ox + 81}" y="${oy + 4}" width="89" height="1" fill="#373737"/>`
  let q = query
  while (q && K.textWidth(q) > 80) q = q.slice(1)
  b += q ? K.text(q, ox + 83, oy + 6, { defs: d }) + K.text('_', ox + 84 + K.textWidth(q), oy + 6, { defs: d }) : K.text('Search...', ox + 83, oy + 6, { defs: d, color: K.C.darkGray, shadow: false })
  for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) {
    const it = items[r * 9 + c]
    b += K.slot(d, ox + 8 + c * 18, oy + 17 + r * 18, it ? { item: K.item(d, it.icon), bare: !!gw } : { bare: !!gw })
  }
  if (gw && K.tex('creative.scroller')) b += K.use(K.texDef(d, 'creative.scroller'), ox + 175, oy + 18)
  else b += `<rect x="${ox + 174}" y="${oy + 17}" width="14" height="112" fill="#8B8B8B"/><rect x="${ox + 174}" y="${oy + 17}" width="14" height="1" fill="#373737"/><rect x="${ox + 174}" y="${oy + 17}" width="1" height="112" fill="#373737"/><rect x="${ox + 187}" y="${oy + 18}" width="1" height="111" fill="#FFF"/><rect x="${ox + 175}" y="${oy + 128}" width="13" height="1" fill="#FFF"/>`
  if (!gw) b += `<rect x="${ox + 175}" y="${oy + 18}" width="12" height="15" fill="#C6C6C6"/><rect x="${ox + 175}" y="${oy + 18}" width="11" height="1" fill="#FFF"/><rect x="${ox + 175}" y="${oy + 18}" width="1" height="14" fill="#FFF"/><rect x="${ox + 176}" y="${oy + 32}" width="11" height="1" fill="#555"/><rect x="${ox + 186}" y="${oy + 19}" width="1" height="14" fill="#555"/>`
  for (let c = 0; c < 9; c++) b += K.slot(d, ox + 8 + c * 18, oy + 111, { bare: !!gw })
  const ex = ox + 195 + 2
  fx.forEach((e, i) => {
    const y = oy + i * step, icon = e.fx ? K.effectIcon(d, e.fx) : K.item(d, e.icon ?? 'potion-red')
    // the kit reads itemIcon as a flag (an item drawn 1 px in), typed as a string in kit.d.ts
    b += K.effectBar(d, ex, y, { icon, ...(e.fx ? {} : { itemIcon: 'item' }), name: e.name, timer: e.timer, ambient: !!e.ambient })
  })
  return K.svgDoc(W, H, scale, d, b)
}

/** One slot of the survival inventory: a kit item picture and its stack count, or empty. */
export type SurvivalSlot = { item: string; count?: string | null } | null

/**
 * Steve's survival inventory as the game draws it: the
 * window from the person's own game (window.inventory, gui/container/inventory), his doll in the black box (he faces
 * you, as the game's doll does with the pointer in front of him), the four armour slots and the offhand with the game's
 * empty-slot outlines (he has no armour: nothing comes from the air), the 2x2 crafting grid and its result (empty) under
 * "Crafting", the 27 storage slots with his items and their stack counts, and the hotbar row as laid out. Slot places
 * are the game's (InventoryMenu: storage 8 + 18c, 84 + 18r; hotbar y 142; armour x 8; offhand 77, 62; grid 98, 18;
 * result 154, 28). Without the window picture, the kit's own panel and slots. Over 99,000 characters, fewer storage
 * items are drawn (the screen's words list them all). Pure.
 */
export function survivalPicture(scale: number, s: { storage: readonly SurvivalSlot[]; hotbar: readonly SurvivalSlot[]; idPrefix?: string }): string {
  let r = survivalBuild(scale, s, s.storage.length, true)
  for (let n = Math.min(27, s.storage.length) - 3; r.length >= 99000 && n >= 0; n -= 3) r = survivalBuild(scale, s, n, true)
  if (r.length >= 99000) r = survivalBuild(scale, s, 0, false)
  return r
}

function survivalBuild(scale: number, s: { storage: readonly SurvivalSlot[]; hotbar: readonly SurvivalSlot[]; idPrefix?: string }, nItems: number, doll: boolean): string {
  // (the window alone, at 0,0. The game dims the world behind an open screen, but a pane has no world
  // behind it: the dim margin was a dark frame round the window in a light pane, and the game has no such frame)
  const W = 176, H = 166, ox = 0, oy = 0
  const d = new K.Defs((s.idPrefix || '') + 'sv')
  const win = !!K.tex('window.inventory')
  let b = win ? K.use(K.texDef(d, 'window.inventory'), ox, oy) : K.panel(ox, oy, 176, 166)
  // a slot at the game's item place (x, y): its frame (ours only without the window), its item and count
  const slot = (x: number, y: number, it: SurvivalSlot) => K.slot(d, ox + x - 1, oy + y - 1, { ...(it ? { item: K.item(d, it.item), count: (it.count ?? undefined) as unknown as number } : {}), bare: win })
  const outline = (x: number, y: number, n: string) => (K.tex('slot.' + n) ? K.use(K.texDef(d, 'slot.' + n), ox + x, oy + y) : '')
  if (!win) b += `<rect x="${ox + 26}" y="${oy + 8}" width="49" height="70" fill="#000"/>`
  if (doll && K.tex('ent.steveFront')) {
    // the doll: 30 GUI px a block (the game's scale), so his 32 texels are 60 px tall, centred in the box, feet near its foot
    const k = 60 / 32
    b += `<g transform="translate(${ox + 50.5 - 8 * k} ${oy + 13}) scale(${k})">${K.use(K.texDef(d, 'ent.steveFront'))}</g>`
  }
  ;(['helmet', 'chestplate', 'leggings', 'boots'] as const).forEach((n, i) => { b += slot(8, 8 + i * 18, null) + outline(8, 8 + i * 18, n) })
  b += slot(77, 62, null) + outline(77, 62, 'shield')
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) b += slot(98 + j * 18, 18 + i * 18, null)
  b += slot(154, 28, null)
  b += K.text('Crafting', ox + 97, oy + 8, { defs: d, color: K.C.title, shadow: false })
  for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) { const k = r * 9 + c; b += slot(8 + c * 18, 84 + r * 18, k < nItems ? s.storage[k] ?? null : null) }
  for (let c = 0; c < 9; c++) b += slot(8 + c * 18, 142, s.hotbar[c] ?? null)
  return K.svgDoc(W, H, scale, d, b)
}

/**
 * The Inventory screen's Statistics tab: the readings that left the hotbar, on the game's
 * grey panel as the page drew it: the title "Statistics", then a name and its value in each of two columns, every other
 * row on a faint band, dark grey letters with no shadow (the game's container text). Pure.
 */
export function statsPicture(scale: number, rows: readonly (readonly [string, string, ...unknown[]])[], o: { idPrefix?: string } = {}): string {
  const W = 320, colW = 156, pitch = 10
  // (a row too long for its column, the Model with its tier and effort, gets a line of its own across both
  // columns, in its place in the order; the rest keep two to a line. Only a value too long for the whole line is cut)
  const fits = (n: string, v: string, w: number) => K.textWidth(n) + 6 + K.textWidth(v) <= w - 6
  const at: { n: string; v: string; line: number; col: number; w: number }[] = []
  let line = 0, col = 0
  for (const [n, v] of rows) {
    const val = String(v)
    if (fits(n, val, colW)) {
      at.push({ n, v: val, line, col, w: colW })
      if (++col === 2) { col = 0; line++ }
      continue
    }
    if (col) { col = 0; line++ }
    at.push({ n, v: val, line, col: 0, w: 2 * colW })
    line++
  }
  const lines = Math.max(1, line + (col ? 1 : 0)), H = 22 + lines * pitch + 6
  const d = new K.Defs((o.idPrefix || '') + 'sp')
  let b = K.panel(0, 0, W, H, K.C.panel, d) + K.text('Statistics', 8, 6, { defs: d, color: K.C.title, shadow: false })
  for (const r of at) {
    const x = 6 + r.col * colW, y = 18 + pitch * r.line
    // (a value too long for its line is cut, the name kept)
    let val = r.v
    while (val.length > 1 && !fits(r.n, val, r.w)) val = val.slice(0, -1)
    if (r.line % 2 === 0) b += `<rect x="${x - 1}" y="${y - 1}" width="${r.w - 4}" height="${pitch}" fill="#000" fill-opacity=".07"/>`
    b += K.text(r.n, x + 2, y, { defs: d, color: K.C.title, shadow: false }) + K.text(val === r.v ? val : val.slice(0, -1) + '..', x + r.w - 8, y, { defs: d, color: K.C.title, shadow: false, align: 'right' })
  }
  return K.svgDoc(W, H, scale, d, b)
}

/** A line cut to `px` GUI pixels of the game font, ".." where it was cut (an F3 column is half the screen). */
export function cutLine(s: string, px = 194): string {
  let t = s
  while (t.length > 1 && K.textWidth(t) > px) t = t.slice(0, -1)
  return t === s ? s : `${t.slice(0, -2)}..`
}

/** The F3 screen (look/screens.js debug) with these lines: left-aligned on the left, right-aligned on the right. */
export function debugPicture(scale: number, left: readonly string[], right: readonly string[]): string {
  const W = 400, rows = Math.max(left.length, right.length), H = Math.max(40, 6 + rows * 9), d = new K.Defs('hbdb')
  let b = `<rect width="${W}" height="${H}" fill="url(${K.texPattern(d, 'dirt', 0.45)})"/>`
  const line = (raw: string, x: number, y: number, rightSide: boolean) => {
    if (!raw) return ''
    const s = cutLine(raw), w = K.textWidth(s), lx = rightSide ? x - w - 1 : x
    return `<rect x="${lx - 1}" y="${y - 1}" width="${w + 2}" height="9" fill="#505050" fill-opacity=".56"/>` + K.text(s, lx, y, { defs: d, color: K.C.fieldText, shadow: false })
  }
  left.forEach((s, i) => { b += line(s, 2, 2 + i * 9, false) })
  right.forEach((s, i) => { b += line(s, W - 2, 2 + i * 9, true) })
  return K.svgDoc(W, H, scale, d, b)
}

/** The scoreboard sidebar (look/screens.js scoreboard) with a word for each figure ("62%", "~40%", "$3", "?"). A grey
 *  figure is a stale or missing reading; the game's red otherwise. */
export function scoreboardPicture(scale: number, rows: readonly { name: string; value: string; grey?: boolean }[], title = 'Hungerbar'): string {
  const d = new K.Defs('hbsb')
  const list = rows.length ? rows : [{ name: 'No reading yet', value: '' }]
  const wName = Math.max(...list.map((r) => K.textWidth(r.name + ': ') + K.textWidth(r.value)), K.textWidth(title))
  const W = wName + 4, H = 9 + list.length * 9 + 1
  let b = `<rect width="${W}" height="9" fill="#000" fill-opacity=".4"/><rect y="9" width="${W}" height="${H - 9}" fill="#000" fill-opacity=".3"/>`
  b += K.text(title, mid(W), 1, { defs: d, align: 'center' })
  list.forEach((r, i) => {
    const y = 10 + i * 9
    b += K.text(r.name, 2, y, { defs: d }) + (r.value ? K.text(r.value, W - 1, y, { defs: d, align: 'right', color: r.grey ? K.C.gray : K.C.red }) : '')
  })
  return K.svgDoc(W, H, scale, d, b)
}
