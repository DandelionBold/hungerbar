// Statistics: the game's four tabs (General / Blocks = files / Items = tools / Mobs = helpers) from the counters the
// mod keeps itself (screens/counters.ts), since it first counted on this PC. The look's picture shows a page of rows
// (with the game's scroll bar beside them when they pass the list, Scroll up and Scroll down under it);
// the lines under it show every figure, and the scope line says where and since when they were counted.
import type { EngineInterface, RenderElement } from 'claude-code'

import { statistics, statRows, STAT_TABS } from '../look/screens.js'
import { readScreens, readStats, setScreens } from './act.ts'
import type { HbScreens } from './act.ts'
import { emptyCounters, scopeLine, statsTables, tabLines } from './counters.ts'
import { openScreen } from './menu.tsx'
import { picture } from './parts.tsx'
import type { Site } from './parts.tsx'

const TAB_WORDS: Readonly<Record<HbScreens['statsTab'], string>> = { General: 'General', Blocks: 'Blocks: the files Claude touched', Items: 'Items: the tools Claude used', Mobs: 'Mobs: the helpers that ran' }

export async function pickStatsTab($: EngineInterface, tab: HbScreens['statsTab']): Promise<void> {
  await setScreens($, { statsTab: tab })
}

/** the first row the picture shows, per tab (this worker's memory: a reload starts at the top). */
const firstRow: Partial<Record<HbScreens['statsTab'], number>> = {}
export const statsFirstRow = (tab: HbScreens['statsTab']): number => firstRow[tab] ?? 0
/** How many rows a tab has, as the picture lists them. Pure. */
export function statsRowCount(data: ReturnType<typeof statsTables>, tab: HbScreens['statsTab']): number {
  const t = (data as Record<string, unknown>)[tab]
  if (Array.isArray(t)) return t.length
  const rows = (t as { rows?: unknown[] } | undefined)?.rows
  return Array.isArray(rows) ? rows.length : 0
}
/** Scroll up or down a page (as far as the rows go), then draw the pane again. */
export async function scrollStats($: EngineInterface, tab: HbScreens['statsTab'], down: boolean): Promise<void> {
  const c = (await readStats($)) ?? emptyCounters(await $.clock.now())
  const n = statsRowCount(statsTables(c), tab), fit = statRows(tab, true).fit
  const next = Math.max(0, Math.min(Math.max(0, n - fit), statsFirstRow(tab) + (down ? fit : -fit)))
  if (next === statsFirstRow(tab)) return
  firstRow[tab] = next
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // the next change draws it
  }
}

export async function drawStatistics($: EngineInterface, site: Site): Promise<RenderElement> {
  const { Box, Button, Text } = site.ui
  const s = await readScreens($)
  const tab = s.statsTab
  const c = (await readStats($)) ?? emptyCounters(await $.clock.now())
  const data = statsTables(c)
  const paged = statsRowCount(data, tab) > statRows(tab, true).fit
  const pic = picture(site, 'Statistics', () => statistics(2, tab, { data, idPrefix: 'hbs-', controls: false, first: statsFirstRow(tab) }), `Statistics, ${TAB_WORDS[tab]}`)
  return (
    <Box flexDirection="column" gap={1}>
      {pic ?? <Text bold>Statistics</Text>}
      {paged ? (
        <Box flexDirection="row" gap={1}>
          <Button key="st-up" onPress={() => void scrollStats($, tab, false)}>Scroll up</Button>
          <Button key="st-down" onPress={() => void scrollStats($, tab, true)}>Scroll down</Button>
        </Box>
      ) : null}
      <Box flexDirection="row" gap={1}>
        {STAT_TABS.map((t) => (
          <Button key={`st-tab-${t}`} variant={t === tab ? 'primary' : undefined} onPress={() => void pickStatsTab($, t)}>{t}</Button>
        ))}
      </Box>
      <Text bold>{TAB_WORDS[tab]}</Text>
      <Box flexDirection="column">
        {tabLines(c, tab).map((l, i) => <Text key={`st-${i}`}>{l}</Text>)}
      </Box>
      <Text dimColor>{scopeLine(c)}</Text>
      <Button key="st-done" variant="primary" onPress={() => void openScreen($, 'menu')}>Done</Button>
    </Box>
  )
}
