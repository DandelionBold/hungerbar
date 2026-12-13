// The Game Menu (/hb): the look's picture, then the game's buttons as the app's own, in the game's layout and words:
// Back to Game across the top; Inventory | Statistics; Debug (in the row of the game's small buttons, where 26.3 has
// Report Bugs); Options... | World Options... (26.3's place for the world's own settings, as the game-screens page has
// it [likely]: the world's rows of the old Sky and World page sit there). Each press opens that
// screen in this pane (Back to Game closes it; Esc closes it too: the pane is opened with closeOnEscape). Under them,
// dim, the lab (/hb lab), which is ours and not the game's. Also the opens the band's row of buttons uses (sites/band.tsx).
import type { EngineInterface, RenderElement } from 'claude-code'

import { gameMenu, OPTION_TITLES } from '../look/screens.js'
import { openOverlay } from '../overlay.ts'
import { setScreens } from './act.ts'
import type { HbScreens } from './act.ts'
import { LAB_ID, LAB_TITLE } from './lab.tsx'
import { closePane, picture } from './parts.tsx'
import type { Site } from './parts.tsx'

export const MENU_ID = 'hb-menu'

/** Opens a screen of the Game Menu pane (the Options main page for Options...). */
export async function openScreen($: EngineInterface, menu: HbScreens['menu']): Promise<void> {
  await setScreens($, menu === 'options' ? { menu, menuPage: 'options', said: null } : { menu, said: null })
}

/** World Options...: the Options screens' World Options page in this pane (its Done comes back to the Game Menu). */
export async function openWorldOptions($: EngineInterface): Promise<void> {
  await setScreens($, { menu: 'options', menuPage: 'worldOptions', said: null })
}

/** A press on the band's row, or a click on a part of the band (Hover and click): opens the Game Menu, the Game Menu
 *  at Statistics or at the Inventory, or the Options pane. Never throws. */
export async function openFromBand($: EngineInterface, which: 'menu' | 'statistics' | 'inventory' | 'options'): Promise<{ placed: boolean; why?: string }> {
  try {
    // (over the window where that can be: overlay.ts)
    if ((await openOverlay($, which)) !== 'no') return { placed: true }
    if (which === 'options') {
      const o = await $.ui.open({ id: 'hb-options', title: OPTION_TITLES.options ?? 'Options' })
      return o.isPlaced ? { placed: true } : { placed: false, why: o.reason }
    }
    const r = await $.ui.open({ id: MENU_ID, title: which === 'menu' ? 'Game Menu' : which === 'inventory' ? 'Inventory' : 'Statistics' })
    // the pane's open hook starts it at the Game Menu: the screen is set after it
    if (which !== 'menu' && r.isPlaced) await openScreen($, which)
    return r.isPlaced ? { placed: true } : { placed: false, why: r.reason }
  } catch (e) {
    // nothing opened; /hb still does
    return { placed: false, why: String((e as Error)?.message ?? e) }
  }
}

/** Opens the lab pane (/hb lab, and the Game Menu's dim button). Never throws. */
export async function openLab($: EngineInterface): Promise<{ placed: boolean; reason?: string }> {
  try {
    const r = await $.ui.open({ id: LAB_ID, title: LAB_TITLE })
    return r.isPlaced ? { placed: true } : { placed: false, reason: r.reason }
  } catch (e) {
    return { placed: false, reason: String((e as Error)?.message ?? e) }
  }
}

export function drawMenu($: EngineInterface, site: Site): RenderElement {
  const { Box, Button, Text } = site.ui
  // the title strip only: every pressable thing is an app Button below, in the game's layout and words
  const pic = picture(site, 'the Game Menu', () => gameMenu(2, '', { part: 'header', idPrefix: 'hbm-' }), 'Game Menu')
  return (
    <Box flexDirection="column" gap={1}>
      {pic ?? <Text bold>Game Menu</Text>}
      <Box flexDirection="column" gap={1}>
        <Button key="menu-back" variant="primary" hotkey="b" onPress={() => void closePane($, MENU_ID)}>Back to Game</Button>
        <Box flexDirection="row" gap={1}>
          <Button key="menu-inventory" hotkey="i" onPress={() => void openScreen($, 'inventory')}>Inventory</Button>
          <Button key="menu-statistics" hotkey="s" onPress={() => void openScreen($, 'statistics')}>Statistics</Button>
        </Box>
        <Box flexDirection="row" gap={1}>
          <Button key="menu-debug" hotkey="d" onPress={() => void openScreen($, 'debug')}>Debug</Button>
        </Box>
        <Box flexDirection="row" gap={1}>
          <Button key="menu-options" hotkey="o" onPress={() => void openScreen($, 'options')}>Options...</Button>
          <Button key="menu-world" hotkey="w" onPress={() => void openWorldOptions($)}>World Options...</Button>
        </Box>
      </Box>
      <Box flexDirection="row" gap={1} alignItems="center">
        <Text dimColor>Test page: shows what this app can draw</Text>
        <Button key="menu-lab" dimColor onPress={() => void openLab($)}>Hungerbar lab</Button>
      </Box>
      <Text dimColor>Esc closes this menu.</Text>
    </Box>
  )
}
