// What the menu's own screens (overlay-screens.ts) show, read from where the panes read it: the same storage, the same rules.
import type { EngineInterface } from 'claude-code'

import { readShown } from './deps.ts'
import type { OverlayRow, OverlaySection } from './overlay-pages.ts'
import { bagRows, houseRows, screenOf, statsRows, statusRows } from './overlay-screens.ts'
import type { ScreenPage } from './overlay-screens.ts'
import { readStats } from './screens/act.ts'
import { emptyCounters } from './screens/counters.ts'
import { debugLines } from './screens/debug-pane.tsx'
import { houseFacts } from './screens/house-pane.tsx'
import { readEffects, readingRows, readLists, shownCounts, steveFacts, storageStacks } from './screens/inventory-pane.tsx'

async function rowsOf($: EngineInterface, id: ScreenPage): Promise<OverlayRow[]> {
  switch (id) {
    case 'house': return houseRows(await houseFacts($))
    case 'inventory': {
      const { inv, plan, tier, wood, view } = await steveFacts($)
      const [effects, lists] = await Promise.all([readEffects($), readLists($)])
      return bagRows({ inv, plan, stacks: storageStacks(inv.items, shownCounts(plan, tier), tier, wood), effects, lists, ...(view?.demo ? { demo: view.demo } : {}) })
    }
    case 'statistics': {
      const now = await $.clock.now(), view = await readShown($)
      return statsRows(await readingRows($), (await readStats($)) ?? emptyCounters(now), view?.demo)
    }
    case 'status': return statusRows((await debugLines($)).all)
  }
}
/** A screen's page as it is now, or its place while it is read (`read` false). Never throws. */
export async function screenPage($: EngineInterface, id: ScreenPage, order: number, read = true): Promise<OverlaySection> {
  if (!read) return screenOf(id, order, null)
  try {
    return screenOf(id, order, await rowsOf($, id))
  } catch {
    return screenOf(id, order, [{ k: 'line', id: 'fail', name: 'This page could not be read just now. Go to another page and come back.' }])
  }
}
