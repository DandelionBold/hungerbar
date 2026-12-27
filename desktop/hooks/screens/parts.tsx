// What every screen pane shares: the picture at the top (fitted to the pane, never over the size rule), the answer
// line under the buttons, the size record Debug shows, closing a pane, and the pane's width in CSS px.
import type { Elements, EngineInterface, RenderElement } from 'claude-code'

import { withClock } from '../look/kit.js'
import { COLUMN_PX } from '../look.ts'
import { fit, PICTURE_MAX } from './pictures.ts'

export type Ui = Elements['desktop']
/** What a screen's drawing is handed: the surface's elements, the pane's width in columns, and the time its
 *  pictures are drawn for and whether they may move (Motion is not Still): an animated pack sprite (the command block)
 *  moves only with it. (anyway, When Windows animations are off: Move anyway, leaves out the rule for the
 *  system's reduced motion.) */
export type Site = { ui: Ui; cols: number; clock?: { now: number; live: boolean; anyway?: boolean } }

/** The largest picture drawn since the mod loaded, and how many band drawings were seen (Debug). */
const record = { chars: 0, where: '', bandDraws: 0, bandChars: 0 }
export const pictureRecord = (): Readonly<typeof record> => record
export function notePicture(where: string, chars: number): void {
  if (chars > record.chars) {
    record.chars = chars
    record.where = where
  }
}
export function noteBand(chars: number): void {
  record.bandDraws++
  record.bandChars = chars
  notePicture('the band', chars)
}

/** The first Svg source in a drawn tree, or null (the band's picture, for the size record). */
export function svgIn(node: unknown, depth = 0): string | null {
  if (!node || typeof node !== 'object' || depth > 12) return null
  const n = node as { type?: unknown; props?: { source?: unknown; children?: unknown }; children?: unknown }
  if (n.type === 'Svg' && typeof n.props?.source === 'string') return n.props.source
  for (const kids of [n.children, n.props?.children]) {
    for (const k of Array.isArray(kids) ? kids : [kids]) {
      const s = svgIn(k, depth + 1)
      if (s) return s
    }
  }
  return null
}

/** A screen's picture as an Svg fitted to the pane, or nothing when it is too long or cannot be drawn. */
export function picture(site: Site, where: string, make: () => string, alt: string): RenderElement | null {
  const { Box, Svg } = site.ui
  try {
    const source = site.clock ? withClock(site.clock.now, site.clock.live, make, site.clock.anyway === true) : make()
    if (typeof source !== 'string' || source.length >= PICTURE_MAX) return null
    notePicture(where, source.length)
    const size = fit(source, Math.max(120, Math.floor(site.cols * COLUMN_PX)))
    return (
      <Box justifyContent="center">
        <Svg source={source} alt={alt} width={size.w} height={size.h} />
      </Box>
    )
  } catch {
    return null
  }
}

/** The answer to the last press on this screen, or nothing. */
/** A line that says something worked (or is under way); every other line is a refusal, a failure or a question. */
export const goodLine = (t: string): boolean =>
  /^(Imported |Importing |Every option is back|Slot \d holds |Slot \d is (pinned|unpinned)|The hotbar is back|\/\S+ is in the prompt box|@agent-\S+ is in the prompt box|The .+ tool is named in the prompt box)/.test(t)

/** The answer to the last press: the warning colour only for a refusal, a failure or a question; plain otherwise. */
export function saidLine(site: Site, said: { pane: string; text: string } | null, here: string): RenderElement | null {
  const { Text } = site.ui
  if (!said || said.pane !== here) return null
  return goodLine(said.text) ? <Text>{said.text}</Text> : <Text color="warning">{said.text}</Text>
}

/** Closes one of the mod's panes (Back to Game, Done). Never throws. */
export async function closePane($: EngineInterface, id: string): Promise<void> {
  try {
    await $.ui.close({ id })
  } catch {
    // the person closes it
  }
}
