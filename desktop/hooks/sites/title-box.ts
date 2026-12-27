// New Year's title in front of the chat, its pure part (sites/title.tsx draws it): where the box lies in the app's cells, and
// the letters' pixels as rows of runs. Reads no clock and no engine.
import * as K from '../look/kit.js'
import { SUB_K, SUB_Y, TITLE_K, TITLE_Y } from '../look/newyear.js'
import { CELL_PX, ROW_PX } from './backdrop.ts'

// ---------- its size and place ----------
/** What the app says of the room (BesidePrompt's props and viewport), in cells: the rows over what stands on the prompt, the
 *  conversation's whole width, the window's rows, and the chat column's width (the band's). */
export type TitleRoom = { floatRows: number; floatColumns: number; rows: number; column: number }
/** A title's box in cells: its size, and how far its foot is over the prompt and its right side from the prompt's right edge
 *  (under 0: past it). */
export type TitlePlace = { cols: number; rows: number; bottom: number; right: number }
/** The title's block in GUI px: from the title's top to the subtitle's foot (each text 8 px of its own and its shadow's one),
 *  and how much of it lies over the screen's middle. */
const TEXT_H = 9
const OVER = -TITLE_Y * TITLE_K, UNDER = SUB_Y * SUB_K + TEXT_H * SUB_K, BLOCK = OVER + UNDER
/** The title's width in font px, its shadow's one with it. */
export const wide = (text: string) => K.textWidth(text) + 1
/** The box for a title w font px wide: the game's Auto GUI scale for a screen the size of the conversation (the largest whole
 *  one that leaves 320 x 240), in whole rows; smaller, a row at a time, until it is no wider than the chat column, so it never
 *  lies over the titles beside the chat (look/newyear.js titles). Its middle is the window's, or as near it as the room allows.
 *  null when there is no room for it at scale 1. Pure. */
export function titlePlace(w: number, room: TitleRoom): TitlePlace | null {
  const s = Math.max(1, Math.floor(Math.min((room.floatColumns * CELL_PX) / 320, (room.rows * ROW_PX) / 240)))
  for (let rows = Math.round((BLOCK * s) / ROW_PX); rows * ROW_PX >= BLOCK; rows--) {
    const px = (rows * ROW_PX) / BLOCK, cols = Math.round((w * TITLE_K * px) / CELL_PX)
    if (rows > room.floatRows || cols > Math.min(room.column, room.floatColumns - 2)) continue
    // (the window's middle, in rows over the line the box is counted from)
    const mid = room.floatRows - room.rows / 2
    const bottom = Math.min(room.floatRows - rows, Math.max(0, Math.round(mid - (UNDER * px) / ROW_PX)))
    return { cols, rows, bottom, right: Math.round((room.column - cols) / 2) }
  }
  return null
}

// ---------- its pixels ----------
/** A run of n pixels in a colour (null: nothing there), and a row of them `h` high. */
export type Run = { n: number; color: string | null }
export type Row = { h: number; runs: Run[] }
/** A text's pixels as rows of runs, its shadow one pixel right and down as the game's; rows alike are one, h times as high.
 *  k: px a font pixel, pad: px left and right of it. Pure. */
export function textRows(text: string, color: string, shade: string, k: number, pad = 0): Row[] {
  const w = wide(text), ink = Array.from({ length: TEXT_H }, () => new Array<0 | 1 | 2>(w).fill(0))
  let x = 0
  const put = (at: number, y: number, v: 1 | 2) => { const row = ink[y]; if (row && at < w && row[at]! < v) row[at] = v }
  for (const ch of text) {
    const g = K.glyphRows(ch)
    if (ch !== ' ') g.rows.forEach((row, y) => [...row].forEach((c, i) => { if (c === '#') { put(x + i, y, 2); put(x + i + 1, y + 1, 1) } }))
    x += g.adv
  }
  const out: (Row & { key: string })[] = []
  for (const row of ink) {
    const key = row.join('')
    const last = out[out.length - 1]
    if (last && last.key === key) { last.h += k; continue }
    const runs: Run[] = pad ? [{ n: pad, color: null }] : []
    for (let i = 0; i < w;) {
      let n = 1
      while (row[i + n] === row[i]) n++
      runs.push({ n: n * k, color: row[i] === 2 ? color : row[i] === 1 ? shade : null })
      i += n
    }
    if (pad) runs.push({ n: pad, color: null })
    out.push({ h: k, runs, key })
  }
  return out.map(({ h, runs }) => ({ h, runs: runs.every((r) => r.color === null) ? [] : runs }))
}
/** A colour at a strength (0 to 1), as the title fades. */
const faded = (hex: string, alpha: number) => (alpha >= 1 ? hex : hex + Math.round(Math.max(0, alpha) * 255).toString(16).padStart(2, '0').toUpperCase())
/** The whole title's rows, the block's height in all: the title, the gap, the subtitle (empty when there is none). Pure. */
export function titleRows(t: { text: string; color: string; sub: string | null; alpha: number }): Row[] {
  const rows = (text: string, color: string, k: number, pad = 0) => textRows(text, faded(color, t.alpha), faded(K.shadowOf(color), t.alpha), k, pad)
  const head = rows(t.text, t.color, TITLE_K), gap = BLOCK - TEXT_H * TITLE_K - TEXT_H * SUB_K
  if (t.sub === null) return [...head, { h: gap + TEXT_H * SUB_K, runs: [] }]
  return [...head, { h: gap, runs: [] }, ...rows(t.sub, K.C.white, SUB_K, (wide(t.text) * TITLE_K - wide(t.sub) * SUB_K) / 2)]
}
