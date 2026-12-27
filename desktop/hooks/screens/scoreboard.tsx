// The corner widget's content (Place: Corner widget or Both): the game's scoreboard sidebar, titled Hungerbar, with a
// row for each reading: Session and Week (% left), Context (% used), Cost (this session) and, while they pay, the extra
// credits. A stale reading is grey with ~; a missing one is a grey ?; gold hearts (no 5-hour limit) have no row, as
// they carry no number. Laid against the corner the widget is anchored in. Nothing in it can be pressed.
import type { EngineInterface, RenderElement } from 'claude-code'

import type { HudView } from '../../types'
import { isOff, readShown } from '../deps.ts'
import { notePicture } from './parts.tsx'
import type { Ui } from './parts.tsx'
import { fit, PICTURE_MAX, scoreboardPicture } from './pictures.ts'

export type ScoreRow = { name: string; value: string; grey?: boolean; words: string }

const pct = (n: number) => `${Math.max(0, Math.min(100, Math.round(Number(n) || 0)))}%`

/** The scoreboard's rows from the view, each with the words a reader hears. */
export function scoreRows(v: HudView): ScoreRow[] {
  const rows: ScoreRow[] = []
  // a demo is marked in the picture itself, not only in its alt text
  if (v.demo) rows.push({ name: 'Demo', value: 'on', words: `Demo readings (${v.demo}), not yours` })
  const f = v.five
  if (f.unknown) rows.push({ name: 'Session left', value: '?', grey: true, words: 'Session: no reading yet' })
  else if (f.poison !== undefined) rows.push({ name: 'Session left', value: '0%', words: `Session used up${f.resetLabel ? `, back at ${f.resetLabel}` : ''}` })
  else if (!f.ultra) rows.push({ name: 'Session left', value: `${f.stale ? '~' : ''}${pct(f.left)}`, grey: !!f.stale, words: `Session ${pct(f.left)} left${f.stale ? ' (last known)' : ''}${f.resetLabel ? `, resets ${f.resetLabel}` : ''}` })
  const w = v.week
  rows.push(w ? { name: 'Week left', value: `${w.stale ? '~' : ''}${pct(w.left)}`, grey: !!w.stale, words: `Week ${pct(w.left)} left${w.stale ? ' (last known)' : ''}${w.resetLabel ? `, resets ${w.resetLabel}` : ''}` } : { name: 'Week left', value: '?', grey: true, words: 'Week: no reading yet' })
  // the context is the one figure that counts up (as the experience bar fills): its name says so
  if (v.ctx) rows.push({ name: 'Context used', value: pct(v.ctx.pct), words: `Context ${pct(v.ctx.pct)} used` })
  if (v.cost > 0) rows.push({ name: 'Cost', value: `$${v.cost}`, words: `Cost $${v.cost} this session` })
  if (v.extra?.paying && !v.extra.out) rows.push({ name: 'Credits', value: `$${v.extra.dollars}`, words: `Extra credits paying, $${v.extra.dollars} left` })
  return rows
}

/** The widget's drawing on desktop: the scoreboard picture, or its words when the picture cannot be drawn. */
export async function drawScoreboard($: EngineInterface, ui: Ui, props: { bodyColumns?: number; anchoredEdges?: readonly string[] }): Promise<RenderElement> {
  const { Box, Svg, Text } = ui
  if (await isOff($)) return <Box><Text dimColor>Hungerbar is off. /hb on turns it back on.</Text></Box>
  const view = await readShown($)
  if (!view) return <Box><Text dimColor>No reading yet</Text></Box>
  const rows = scoreRows(view)
  const alt = `Hungerbar scoreboard: ${rows.map((r) => r.words).join('; ')}${view.demo ? ` (demo ${view.demo})` : ''}`
  const align = props.anchoredEdges?.includes('right') ? 'flex-end' : 'flex-start'
  try {
    const source = scoreboardPicture(2, rows)
    if (source.length >= PICTURE_MAX) throw new Error('picture over budget')
    notePicture('the scoreboard widget', source.length)
    const size = fit(source, Math.max(80, Math.floor((props.bodyColumns ?? 40) * 7.5)))
    return <Box justifyContent={align}><Svg source={source} alt={alt} width={size.w} height={size.h} /></Box>
  } catch {
    return <Box justifyContent={align}><Text>{rows.map((r) => `${r.name} ${r.value}`).join('  ')}</Text></Box>
  }
}
