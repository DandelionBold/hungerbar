// The corner widget: with Place: Corner widget or Both, a pane opened as the desktop app's small form (placement
// 'widget') that shows the look's scoreboard picture (look/screens.js scoreboard: Session left, Week left, Context used,
// Cost; each figure carries its own unit, so no number has to be guessed).
// It opens from /hb widget (asked: placed at any width) and at session.attach (unasked: placed only in a wide window).
// Whether it is placed is kept in the widget atom; with Place: Corner widget the band gives way only while it is, so the
// HUD never vanishes: a widget that is not placed, or that the person closed, leaves the band drawn.
import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, RenderElement } from 'claude-code'

import type { HudView } from '../../types'
import { applyDemo } from '../demo.ts'
import { heldWrote } from '../held.ts'
import { scoreboard } from '../look/screens.js'
import { defaultsFrom } from '../options.ts'
import type { Options } from '../options.ts'
import { bandLine, PICTURE_MAX } from './band.tsx'

// The atoms this file reads (keys and shape tags equal to register.tsx's).
const OPT0: Options = defaultsFrom()
const hudA = atom({ plugin: 'hungerbar', key: 'hud' } as const, null, { shape: 'hud-4' })
const demoA = atom({ plugin: 'hungerbar', key: 'demo' } as const, null, { shape: 'demo-2' })
const offA = atom({ plugin: 'hungerbar', key: 'off' } as const, false)
const optionsA = atom({ plugin: 'hungerbar', key: 'options' } as const, OPT0, { shape: 'options-9' })
const widgetA = atom({ plugin: 'hungerbar', key: 'widget' } as const, false)

/** The widget's pane id (deps.ts PANES.widget). */
export const WIDGET_ID = 'hb-widget'
/** What an open says: placed (drawn), or why not. */
export type Opened = { placed: boolean; reason?: string }
export const WIDGET_TITLE = 'Hungerbar'

/** The scoreboard's rows from the view, [what it is, the figure with its unit]: each figure that has a reading (gold
 *  hearts have no number). */
export function scoreRows(v: HudView): [string, string][] {
  const rows: [string, string][] = []
  const f = v.five
  if (!f.unknown && !f.ultra) rows.push(['Session left', `${f.poison !== undefined ? 0 : f.left}%`])
  if (v.week) rows.push(['Week left', `${v.week.left}%`])
  if (v.ctx) rows.push(['Context used', `${v.ctx.pct}%`])
  if (v.cost > 0) rows.push(['Cost', `$${v.cost}`])
  if (!rows.length) rows.push(['Prompts', String(v.prompts)])
  return rows
}

/** A row in words for a reader: "Week 25% left", "Context 87% used", "Cost $514". Pure. */
export function rowWords([name, text]: [string, string]): string {
  const m = /^(.+) (left|used)$/.exec(name)
  return m ? `${m[1]} ${text} ${m[2]}` : `${name} ${text}`
}

/** The scoreboard picture at 2x: its source, its size in CSS px and its words for a reader. */
export function widgetPicture(v: HudView): { source: string; w: number; h: number; alt: string } {
  const rows = scoreRows(v)
  const source = scoreboard(2, rows)
  const size = /^<svg[^>]*?\swidth="([\d.]+)"[^>]*?\sheight="([\d.]+)"/.exec(source)
  return {
    source,
    w: size ? Number(size[1]) : 120,
    h: size ? Number(size[2]) : 60,
    alt: `Hungerbar: ${rows.map(rowWords).join(', ')}${v.demo ? ` (demo ${v.demo})` : ''}`,
  }
}

type PictureUi = Pick<Elements['desktop'], 'Box' | 'Svg' | 'Text'>
type TextUi = Pick<Elements['terminal'], 'Box' | 'Text'>

/** The widget pane's drawing: the scoreboard picture where the surface draws an Svg, the text line elsewhere, and the
 *  text line on any throw. */
export async function widgetSite($: EngineInterface, ui: { picture: PictureUi } | { text: TextUi }): Promise<RenderElement> {
  const view = await read($, hudA)
  const shown = view ? applyDemo(view, await read($, demoA)) : null
  const T = 'picture' in ui ? ui.picture : ui.text
  const { Box, Text } = T
  if (!shown) return <Box><Text dimColor>No reading yet</Text></Box>
  if ('picture' in ui) {
    try {
      const pic = widgetPicture(shown)
      if (pic.source.length >= PICTURE_MAX) throw new Error('picture over budget')
      const { Svg } = ui.picture
      return <Box><Svg source={pic.source} alt={pic.alt} width={pic.w} height={pic.h} /></Box>
    } catch {
      // the text line below
    }
  }
  let line = 'Hungerbar'
  try {
    line = bandLine(shown)
  } catch {
    // the name alone
  }
  return <Box><Text>{line}</Text></Box>
}

/** True when the options want the widget: Place: Corner widget or Both, and the mod is not off. */
export async function wantsWidget($: EngineInterface): Promise<boolean> {
  const o = { ...OPT0, ...(await read($, optionsA)) }
  return o.place !== 'band' && !(await read($, offA))
}

/** Writes the widget atom only when it changes. */
async function setPlaced($: EngineInterface, placed: boolean): Promise<void> {
  if ((await read($, widgetA)) !== placed) heldWrote($, widgetA, await update($, widgetA, () => placed))
}

/** Opens the widget (asked: by /hb widget; unasked: at session.attach) and keeps whether it is placed. Never throws. */
export async function openWidget($: EngineInterface): Promise<Opened> {
  try {
    const r = await $.ui.open({ id: WIDGET_ID, title: WIDGET_TITLE, placement: 'widget' })
    await setPlaced($, r.isPlaced)
    return r.isPlaced ? { placed: true } : { placed: false, reason: r.reason }
  } catch (e) {
    try {
      await setPlaced($, false)
    } catch {
      // the band reads false by default
    }
    return { placed: false, reason: String((e as Error)?.message ?? e) }
  }
}

/** Reads again whether the widget is placed (a window that grew places it): run with each refresh. Never throws. */
export async function syncWidget($: EngineInterface): Promise<void> {
  try {
    const mine = (await $.ui.panes()).find((p) => p.id === WIDGET_ID)
    await setPlaced($, !!mine && mine.isPlaced)
  } catch {
    // kept as it was
  }
}

/** Closes the widget (/hb off, or Place: Band). Never throws. */
export async function closeWidget($: EngineInterface): Promise<void> {
  try {
    await $.ui.close({ id: WIDGET_ID })
  } catch {
    // not open, or the close was refused
  }
  await widgetGone($)
}

/** The widget was closed (by the person, or by the mod): the band takes the HUD back. Never throws. */
export async function widgetGone($: EngineInterface): Promise<void> {
  try {
    await setPlaced($, false)
  } catch {
    // the band reads false by default
  }
}
