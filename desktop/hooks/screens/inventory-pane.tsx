// The Inventory (the Game Menu's pane). Now its third tab, Statistics, holds the HUD's
// readings that left the hotbar (the model, the prompts, the cache, the cost, the reset, the credits, git's lines): the
// hotbar holds only Steve's own items, as in the game. First Steve's survival inventory
// the game's inventory window with his items (screens/pictures.ts survivalPicture), and
// under it the app's own Buttons, since a picture cannot be pressed: for each hotbar slot, what it holds, Choose... and
// Pin or Unpin. Choose lists the readings and the items he has; picking one puts it there and pins it (Options.hotbar,
// look/items.js). Beside the window, as in the game, the active effects. One press away, the creative inventory: the
// app's real commands, skills, tools and helper types in the game's four tabs, a search that filters, each item an app
// Button with its name. A press puts the command (or the tool's name, or the helper's @agent- mention) in the prompt box
// and never sends it; the draft the person typed stays.
import type { EngineInterface, RenderElement } from 'claude-code'

import { readEvents, readLive, readOptions, readShown, saveOptions } from '../deps.ts'
import { eventOpts } from '../events.ts'
import { INV0, loadInv, seedOf, settle, worldFacts, worldOf } from '../inventory.ts'
import type { Inv } from '../inventory.ts'
import { statRows } from '../look/hud.js'
import { drawName, hotbarPlan, itemName, layoutOr, READINGS, sameThing, stackOf, steveOrder } from '../look/items.js'
import type { HotbarPlan, HotbarSlot } from '../look/items.js'
import { inventoryEffects } from '../look/screens.js'
import type { InventoryEffect } from '../look/screens.js'
import { HOTBAR_ITEMS, withHotbar } from '../options.ts'
import type { Options } from '../options.ts'
import { placesOf } from '../places.ts'
import { readScreens, readStats, say, setScreens } from './act.ts'
import type { HbScreens } from './act.ts'
import { emptyCounters } from './counters.ts'
import { fillFor, filledLine, filterItems, itemsOf, TABS } from './inventory.ts'
import type { InvTab, Item, Lists } from './inventory.ts'
import { openScreen } from './menu.tsx'
import { picture, saidLine } from './parts.tsx'
import type { Site } from './parts.tsx'
import { creativePicture, statsPicture, survivalPicture } from './pictures.ts'
import type { SurvivalSlot } from './pictures.ts'

/** How many item buttons a tab shows at most (the search narrows the rest). */
export const SHOWN_MAX = 60
const HERE = 'inventory'

/** What the app lists now: its commands, tools and helpers, and the skills and helper types the mod saw. */
export async function readLists($: EngineInterface): Promise<Lists> {
  const commands = await $.command.list().catch(() => [])
  const tools = await $.tool.list().catch(() => [])
  const agents = await $.agent.list().catch(() => [])
  const c = (await readStats($).catch(() => null)) ?? emptyCounters(0)
  return {
    commands: commands.map((x) => ({ name: x.name, description: x.description, source: x.source })),
    tools: tools.map((t) => ({ name: t.name, description: t.description, mcp: t.mcp })),
    skills: Object.keys(c.skills),
    kinds: c.kinds,
    agentTypes: agents.map((a) => a.type),
  }
}

/** The active effects, as the band shows them. */
export async function readEffects($: EngineInterface): Promise<InventoryEffect[]> {
  try {
    const view = await readShown($)
    if (!view) return []
    const now = await $.clock.now()
    return inventoryEffects(view, { now, moments: eventOpts(await readEvents($), now).moments })
  } catch {
    return []
  }
}

/** A tab, or the search. */
export async function pickTab($: EngineInterface, tab: InvTab): Promise<void> {
  await setScreens($, { tab, said: null })
}
export async function search($: EngineInterface, query: string): Promise<void> {
  await setScreens($, { query })
}
/** Steve's inventory, or the creative one (the app's commands, tools and helpers). */
export async function pickView($: EngineInterface, invView: HbScreens['invView']): Promise<void> {
  await setScreens($, { invView, invSlot: null, said: null })
}

/** A press on an item: into the prompt box at once, never sent, the draft kept. */
export async function pressItem($: EngineInterface, item: Item): Promise<void> {
  try {
    const draft = await $.prompt.read()
    const f = fillFor(item, draft)
    const r = await $.prompt.fill(f.cursor === undefined ? { text: f.text, mode: f.mode } : { text: f.text, mode: f.mode, cursor: f.cursor })
    await say($, HERE, filledLine(item, r.isFilled))
  } catch {
    await say($, HERE, filledLine(item, false))
  }
}

// ---------- the hotbar's layout (kept with the Options) ----------
/** What a layout entry is, in plain words. */
export function entryWords(e: HotbarSlot): string {
  if (e.k && e.k.startsWith('r:')) return READINGS[e.k.slice(2) as keyof typeof READINGS] ?? e.k
  if (e.k) return itemName(e.k)
  return e.pin ? 'nothing (kept empty)' : "Steve's"
}
/** Steve needs one free (unpinned) slot for what he holds: in the game you hold only what a hotbar slot holds. */
export const NEEDS_FREE = 'Steve needs one free slot for what he holds'
/** Puts `entry` in hotbar slot i (0-8) and keeps it with the options. As the game moves an item (it does not copy it),
 *  another slot that held the same thing gives it up and becomes Steve's. The pick is pinned, unless it is the last
 *  free slot (NEEDS_FREE): then it stays unpinned. Never throws. */
export async function setHotbarSlot($: EngineInterface, i: number, entry: HotbarSlot): Promise<void> {
  try {
    const o = await readOptions($)
    const tier = (await readShown($))?.model?.tier || 'stone'
    const lay = layoutOr(o.hotbar)
    const moved: number[] = []
    if (entry.k) lay.forEach((e, j) => { if (j !== i && sameThing(e.k, entry.k, tier)) { lay[j] = { k: null, pin: false }; moved.push(j + 1) } })
    const last = entry.pin && lay.every((e, j) => j === i || e.pin)
    lay[i] = { k: entry.k, pin: entry.pin && !last }
    await saveOptions($, withHotbar(o, lay))
    const from = moved.length ? ` (moved from slot ${moved.join(', ')})` : ''
    const how = last ? `, not pinned: ${NEEDS_FREE}` : lay[i]!.pin && lay[i]!.k ? ', pinned: Steve will not move it' : ''
    await setScreens($, { invSlot: null, said: { pane: HERE, text: `Slot ${i + 1} holds ${entryWords(lay[i]!)}${from}${how}.` } })
  } catch {
    await say($, HERE, 'That did not work this time; try again.')
  }
}
/** Pins or unpins hotbar slot i. Pinning one of Steve's slots keeps what it shows there now (the plan the screen draws);
 *  the last free slot cannot be pinned (NEEDS_FREE). Never throws. */
export async function togglePin($: EngineInterface, i: number): Promise<void> {
  try {
    const f = await steveFacts($)
    const lay = layoutOr(f.o.hotbar)
    const e = lay[i]!
    if (!e.pin && lay.every((x, j) => j === i || x.pin)) { await say($, HERE, `Slot ${i + 1} stays free: ${NEEDS_FREE}.`); return }
    lay[i] = e.pin ? { k: e.k, pin: false } : { k: e.k ?? f.plan.slots[i]?.item ?? null, pin: true }
    await saveOptions($, withHotbar(f.o, lay))
    await say($, HERE, lay[i]!.pin ? `Slot ${i + 1} is pinned with ${entryWords(lay[i]!)}: it never changes.` : `Slot ${i + 1} is unpinned: Steve may put his tools there.`)
  } catch {
    await say($, HERE, 'That did not work this time; try again.')
  }
}
/** The hotbar as it was before any choice (all nine slots Steve's, none pinned). Never throws. */
export async function resetHotbar($: EngineInterface): Promise<void> {
  try {
    const o = await readOptions($)
    await saveOptions($, withHotbar(o, null))
    await setScreens($, { invSlot: null, said: { pane: HERE, text: 'The hotbar is back to its first layout.' } })
  } catch {
    await say($, HERE, 'That did not work this time; try again.')
  }
}

/** His items as the game's stacks, in his order (tools, then what he works with), leaving out what the hotbar shows
 *  (shown: how many of each item its slots hold). Pure. */
export function storageStacks(items: Readonly<Record<string, number>>, shown: Readonly<Record<string, number>>, tier: string, wood?: string | null): { id: string; n: number }[] {
  const order = [...new Set([...steveOrder(tier, wood), ...Object.keys(items).sort()])]
  const out: { id: string; n: number }[] = []
  for (const id of order) {
    let left = (Number(items[id]) || 0) - (shown[id] ?? 0)
    while (left > 0) { const n = Math.min(left, stackOf(id)); out.push({ id, n }); left -= n }
  }
  return out
}
/** How many of each item the hotbar's slots hold. Pure. (tier: kept for the callers) */
export function shownCounts(plan: HotbarPlan, _tier: string): Record<string, number> {
  const out: Record<string, number> = {}
  for (const p of plan.slots) if (p.item) out[p.item] = (out[p.item] ?? 0) + (p.count ?? 0)
  return out
}
/** What the Inventory screen draws Steve's part from: the options, his inventory (with his stroll's gains counted, as the
 *  band counts them), the model's tier, his world's wood, and the hotbar's plan. */
export async function steveFacts($: EngineInterface): Promise<{ o: Options; inv: Inv; tier: string; wood: string | null; plan: HotbarPlan; now: number; view: Awaited<ReturnType<typeof readShown>> }> {
  const now = await $.clock.now()
  // this session's world (house.ts)
  const where = await worldOf($)
  const o = await readOptions($)
  const live = await readLive($)
  const places = await placesOf($).catch(() => null)
  const w = worldFacts(places)
  let inv: Inv
  try {
    inv = settle(await loadInv($, where), live, places, now, { still: o.motion === 'still', seed: seedOf(where), wood: w.wood })
  } catch {
    inv = { ...INV0 }
  }
  const view = await readShown($)
  const tier = view?.model?.tier || 'stone'
  return { o, inv, tier, wood: w.wood, plan: hotbarPlan(o.hotbar, inv.items, tier, w.wood), now, view }
}

/** The readings as the Statistics tab shows them (look/hud.js statRows), with Options' rows for each reading. */
function readingsOf(view: Awaited<ReturnType<typeof readShown>>, now: number, o: Options): [string, string, string][] {
  if (!view) return []
  const off: Record<string, boolean> = {}
  for (const [k, item] of HOTBAR_ITEMS) if (o[k] === false) off[item] = false
  return statRows(view, now, off as Parameters<typeof statRows>[2])
}

/** The same, read now (the menu over the window). */
export async function readingRows($: EngineInterface): Promise<[string, string, string][]> {
  return readingsOf(await readShown($), await $.clock.now(), await readOptions($))
}

async function drawSteve($: EngineInterface, site: Site, s: HbScreens): Promise<RenderElement> {
  const { Box, Button, Text } = site.ui
  const { o, inv, tier, wood, plan, now, view } = await steveFacts($)
  const w = { wood }
  const layout = layoutOr(o.hotbar)
  const hot: SurvivalSlot[] = plan.slots.map((p) => {
    const pic = p.item ? drawName(p.item) : null
    if (!p.item || !pic) return null
    const n = Math.min(p.count ?? 0, stackOf(p.item))
    return { item: pic, count: n > 1 ? String(n) : null }
  })
  const stacks = storageStacks(inv.items, shownCounts(plan, tier), tier, w.wood)
  const storage: SurvivalSlot[] = stacks.slice(0, 27).map((t) => { const pic = drawName(t.id); return pic ? { item: pic, count: t.n > 1 ? String(t.n) : null } : null })
  const effects = await readEffects($)
  const have = Object.keys(inv.items).length
  const pic = picture(site, 'the Inventory', () => survivalPicture(2, { storage, hotbar: hot, idPrefix: 'hbi-' }), `Steve's inventory: ${have ? `${have} kinds of items` : 'empty'}, the hotbar as laid out`)
  const rowWords = (i: number): string => {
    const e = layout[i]!, p = plan.slots[i]!
    if (e.k) return `${itemName(e.k)}${(p.count ?? 0) > 1 ? ` x${p.count}` : p.count ? '' : (inv.items[e.k] ?? 0) > 0 ? ' (none left for this slot)' : ' (he has none now)'}`
    if (p.item) return `Steve's: ${itemName(p.item)}${(p.count ?? 0) > 1 ? ` x${p.count}` : ''}`
    return e.pin ? 'Kept empty' : "Steve's (empty)"
  }
  const choosing = typeof s.invSlot === 'number' && s.invSlot >= 0 && s.invSlot < 9 ? s.invSlot : null
  const owned = [...new Set([...steveOrder(tier, w.wood), ...Object.keys(inv.items).sort()])].filter((id) => (inv.items[id] ?? 0) > 0)
  // (what he placed in his world: the crafting table, the chest, the composter)
  const made = [inv.table ? 'a crafting table' : '', inv.furnace ? 'a furnace' : '', inv.chest ? 'a chest' : '', inv.compost !== null ? 'a composter' : ''].filter(Boolean)
  const all = owned.map((id) => `${itemName(id)}${(inv.items[id] ?? 0) > 1 ? ` ${inv.items[id]}` : ''}`).join(', ')
  const kept = inv.chest ? Object.entries(inv.chest).map(([id, n]) => `${itemName(id)} ${n}`).join(', ') : ''
  return (
    <Box flexDirection="column" gap={1}>
      {pic ?? <Text bold>Inventory</Text>}
      <Text>Steve's inventory in this session's world: 36 slots, a stack each. All of it he dug, mined, chopped, fished, farmed or crafted: nothing comes from the air.</Text>
      <Text dimColor>{all ? `He has: ${all}.` : 'He has nothing yet.'}{made.length ? ` He made ${made.join(' and ')}.` : ''}{kept ? ` In his chest: ${kept}.` : ''}{inv.dug ? ` He has mined ${inv.dug} block${inv.dug > 1 ? 's' : ''} of stone in his trench.` : ''}</Text>
      <Text bold>Hotbar: choose what each slot holds. A pinned slot never changes; Steve uses the unpinned ones.</Text>
      <Box flexDirection="column">
        {layout.map((e, i) => (
          <Box key={`inv-row-${i}`} flexDirection="row" gap={1} alignItems="center">
            <Text>{`${i + 1}. ${rowWords(i)}${e.pin ? ' (pinned)' : ''}`}</Text>
            <Button key={`inv-slot-${i}`} onPress={() => void setScreens($, { invSlot: choosing === i ? null : i, said: null })}>Choose...</Button>
            <Button key={`inv-pin-${i}`} onPress={() => void togglePin($, i)}>{e.pin ? 'Unpin' : 'Pin'}</Button>
          </Box>
        ))}
      </Box>
      {choosing !== null ? (
        <Box flexDirection="column">
          <Text bold>{`Slot ${choosing + 1}: what should it hold? Your pick is pinned.`}</Text>
          <Button key="inv-put-steve" plain onPress={() => void setHotbarSlot($, choosing, { k: null, pin: false })}>Steve's slot (he puts his tools there)</Button>
          <Button key="inv-put-empty" plain onPress={() => void setHotbarSlot($, choosing, { k: null, pin: true })}>Nothing (keep it empty)</Button>
          {owned.map((id) => (
            <Button key={`inv-put-${id}`} plain onPress={() => void setHotbarSlot($, choosing, { k: id, pin: true })}>{`${itemName(id)}${(inv.items[id] ?? 0) > 1 ? ` x${inv.items[id]}` : ''}`}</Button>
          ))}
          <Button key="inv-put-cancel" onPress={() => void setScreens($, { invSlot: null })}>Cancel</Button>
        </Box>
      ) : null}
      {saidLine(site, s.said, HERE)}
      <Box flexDirection="row" gap={1}>
        <Button key="inv-hotbar-reset" onPress={() => void resetHotbar($)}>First layout</Button>
        <Button key="inv-stats" onPress={() => void pickView($, 'stats')}>Statistics</Button>
        <Button key="inv-creative" onPress={() => void pickView($, 'creative')}>Commands, tools and helpers</Button>
      </Box>
      {effectsBox(site, effects, view?.demo)}
      <Button key="inv-done" variant="primary" onPress={() => void openScreen($, 'menu')}>Done</Button>
    </Box>
  )
}

/** The active effects with their names and times (beside the window, as the game shows them). */
function effectsBox(site: Site, effects: InventoryEffect[], demo?: string): RenderElement {
  const { Box, Text } = site.ui
  return (
    <Box flexDirection="column">
      <Text bold>{demo ? `Active effects (the demo "${demo}", not your readings)` : 'Active effects'}</Text>
      {effects.length ? effects.map((fx) => <Text key={`fx-${fx.key}`}>{`${fx.name}: ${fx.timer}`} <Text dimColor>{fx.tip.slice(1).map((l) => l.t).join('. ')}</Text></Text>) : <Text dimColor>None right now.</Text>}
    </Box>
  )
}

async function drawCreative($: EngineInterface, site: Site, s: HbScreens): Promise<RenderElement> {
  const { Box, Button, Input, Text } = site.ui
  const tab: InvTab = (TABS as readonly string[]).includes(s.tab) ? s.tab : 'Commands'
  const all = itemsOf(await readLists($))
  const shown = filterItems(all[tab], s.query)
  const effects = await readEffects($)
  const demo = (await readShown($))?.demo
  const pic = picture(site, 'the Inventory', () => creativePicture(2, tab, TABS, shown.slice(0, 45), s.query, { effects, idPrefix: 'hbi-' }), `Inventory, ${tab}: ${shown.length} items${s.query ? ` matching "${s.query}"` : ''}`)
  const empty = tab === 'Skills' ? 'No skills yet: a skill shows here once Claude has run it in this app.' : tab === 'Helpers' ? 'No helper types listed yet: they show once Claude has started a turn.' : s.query ? 'Nothing matches the search.' : 'The app lists none.'
  return (
    <Box flexDirection="column" gap={1}>
      {pic ?? <Text bold>Inventory</Text>}
      <Box flexDirection="row" gap={1}>
        {TABS.map((t) => (
          <Button key={`inv-tab-${t}`} variant={t === tab ? 'primary' : undefined} onPress={() => void pickTab($, t)}>{`${t} (${all[t].length})`}</Button>
        ))}
      </Box>
      <Input key="inv-search" label="Search" placeholder="Search..." value={s.query} onInput={(v) => void search($, v)} onSubmit={(v) => void search($, v)} />
      <Box flexDirection="column">
        {shown.length ? shown.slice(0, SHOWN_MAX).map((it) => (
          <Button key={`inv-${it.kind}-${it.name}`} label={it.name} plain onPress={() => void pressItem($, it)}>{it.kind === 'command' || it.kind === 'skill' ? `/${it.name}` : it.name} <Text dimColor>{it.about}</Text></Button>
        )) : <Text dimColor>{empty}</Text>}
        {shown.length > SHOWN_MAX ? <Text dimColor>{`Showing ${SHOWN_MAX} of ${shown.length}: search to narrow.`}</Text> : null}
      </Box>
      <Text dimColor>A press puts it in the prompt box. Nothing is sent.</Text>
      {saidLine(site, s.said, HERE)}
      {effectsBox(site, effects, demo)}
      <Box flexDirection="row" gap={1}>
        <Button key="inv-steve" onPress={() => void pickView($, 'steve')}>Steve's inventory</Button>
        <Button key="inv-stats" onPress={() => void pickView($, 'stats')}>Statistics</Button>
        <Button key="inv-done" variant="primary" onPress={() => void openScreen($, 'menu')}>Done</Button>
      </Box>
    </Box>
  )
}

/** The Statistics tab: the readings that left the hotbar, as the game's grey panel, and the same
 *  lines as words under it (a picture cannot be read by a screen reader or copied). */
async function drawStats($: EngineInterface, site: Site, s: HbScreens): Promise<RenderElement> {
  const { Box, Button, Text } = site.ui
  const now = await $.clock.now()
  const o = await readOptions($)
  const view = await readShown($)
  const rows = readingsOf(view, now, o)
  const pic = rows.length ? picture(site, 'the Statistics tab', () => statsPicture(2, rows, { idPrefix: 'hbi-' }), `Statistics: ${rows.map(([n, v]) => `${n} ${v}`).join(', ')}`) : null
  return (
    <Box flexDirection="column" gap={1}>
      {pic ?? <Text bold>Statistics</Text>}
      <Text>{view?.demo ? `The HUD's readings, from the demo "${view.demo}" (not your readings).` : "The HUD's readings. His hotbar holds only his own things, as in the game, so they live here."}</Text>
      <Box flexDirection="column">
        {rows.length ? rows.map(([n, v]) => <Text key={`stat-${n}`}>{`${n}: ${v}`}</Text>) : <Text dimColor>No reading from the app yet.</Text>}
      </Box>
      {saidLine(site, s.said, HERE)}
      <Box flexDirection="row" gap={1}>
        <Button key="inv-steve" onPress={() => void pickView($, 'steve')}>Steve's inventory</Button>
        <Button key="inv-creative" onPress={() => void pickView($, 'creative')}>Commands, tools and helpers</Button>
        <Button key="inv-done" variant="primary" onPress={() => void openScreen($, 'menu')}>Done</Button>
      </Box>
    </Box>
  )
}

export async function drawInventory($: EngineInterface, site: Site): Promise<RenderElement> {
  const s = await readScreens($)
  return s.invView === 'creative' ? drawCreative($, site, s) : s.invView === 'stats' ? drawStats($, site, s) : drawSteve($, site, s)
}
