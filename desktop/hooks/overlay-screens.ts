// The menu's own screens as the program over the window draws them (tools/overlay, Screens.cs): Steve's house, his
// inventory with the app's commands, the statistics, and the status page. Pure: overlay-facts.ts reads what they show, and
// the presses are overlay.ts's.
import { HOUSE_BLOCKS, houseOrder } from './house.ts'
import type { House } from './house.ts'
import type { Inv } from './inventory.ts'
import * as K from './look/kit.js'
import { drawName, houseTile, houseWood, itemName, stackOf } from './look/items.js'
import type { HotbarPlan } from './look/items.js'
import type { InventoryEffect } from './look/screens.js'
import type { OverlayRow, OverlaySection, OverlaySlot } from './overlay-pages.ts'
import { generalRows, scopeLine, statsLists } from './screens/counters.ts'
import type { Counters } from './screens/counters.ts'
import { blocksFor, designName, PRESETS } from './screens/house-design.ts'
import type { HouseFacts } from './screens/house-pane.tsx'
import { itemsOf, TABS } from './screens/inventory.ts'
import type { Item, Lists } from './screens/inventory.ts'

export const SCREEN_PAGES = ['house', 'inventory', 'statistics', 'status'] as const
export type ScreenPage = (typeof SCREEN_PAGES)[number]
export const isScreen = (id: string): id is ScreenPage => (SCREEN_PAGES as readonly string[]).includes(id)

const HEADS: Record<ScreenPage, Pick<OverlaySection, 'name' | 'icon' | 'say' | 'also'>> = {
  house: { name: 'House', icon: 'item.door', say: 'Draw with the mouse. Steve adds a block for each edit Claude makes', also: 'steve\'s home design build paint blocks' },
  inventory: { name: 'Inventory', icon: 'item.chest', say: 'What Steve has, and everything you can ask Claude for', also: 'items hotbar commands skills tools helpers' },
  statistics: { name: 'Statistics', icon: 'item.writtenBook', say: 'Your numbers now, and since you began', also: 'stats tokens files money' },
  status: { name: 'Status', icon: 'item.paper', say: 'Every reading, and where it comes from', also: 'debug help problem version' },
}
/** A screen's page; `rows` null: its facts are still being read. */
export const screenOf = (id: ScreenPage, order: number, rows: OverlayRow[] | null): OverlaySection => ({ t: 'section', id, order, ...HEADS[id], ...(id === 'house' ? { foot: 'Drawings are kept until you build them' } : id === 'inventory' ? {} : { foot: 'Read just now' }), rows: rows ?? [{ k: 'line', id: 'wait', name: 'One moment...' }] })

/** An item's picture by its pack name: the flat face of a block the pack has no item for. */
export function picOf(id: string | null): string {
  const n = id ? drawName(id) : null
  if (!n) return id ? `item.${id}` : ''
  const cube = /^cube3?\.[^.]+\.([^.]+)/.exec(n)
  if (cube) return `tile.${cube[1]}`
  return !K.tex(`item.${n}`) && K.tex(`tile.${n}`) ? `tile.${n}` : `item.${n}`
}

// ---------- the house ----------
const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-')
export const presetOf = (id: string) => PRESETS.find((p) => slug(p.name) === id)
const same = (a: readonly string[] | null | undefined, b: readonly string[] | null | undefined) => !!a && !!b && a.join('/') === b.join('/')
const builtOf = (h: House) => Math.min(h.built, houseOrder(h.rows).length)

export function houseRows(f: HouseFacts): OverlayRow[] {
  const { rows, wood, home, start, have, said } = f
  const tiles: Record<string, string> = {}
  for (const [k, named] of Object.entries(HOUSE_BLOCKS)) { const own = `tile.${houseTile(named, wood)}`; tiles[k] = K.tex(own) || !K.tex(`tile.${named}`) ? own : `tile.${named}` }
  const door = `item.${houseWood('door', wood)}`
  const slots = blocksFor(wood).map((b): OverlaySlot => ({
    id: b.k, name: b.k === '.' ? 'Take a block away' : b.name, pic: b.k === '.' ? 'item.pickaxe-iron' : b.k === 'd' ? (K.tex(door) ? door : 'item.door') : tiles[b.k]!, ...(have ? { n: have[b.k] ?? 0 } : {}),
  }))
  const design = rows.join('/'), here = same(rows, home?.rows), usual = start.saved && same(rows, start.rows)
  const blocks = houseOrder([...rows]).length, total = home ? houseOrder(home.rows).length : 0
  const bar: OverlayRow = here && home
    ? { k: 'bar', id: 'built', name: builtOf(home) >= total ? 'Built, every block' : `${builtOf(home)} of ${total} blocks built`, at: builtOf(home), of: total }
    : { k: 'bar', id: 'built', name: blocks ? `Your drawing: ${blocks} block${blocks === 1 ? '' : 's'}, not started` : 'Nothing drawn yet', at: 0, of: Math.max(1, blocks) }
  return [
    { k: 'house', id: 'house', name: 'The front', design, slots, tiles, ...(have ? { held: true as const } : {}) },
    bar,
    {
      k: 'acts', id: 'house', name: 'Keep it',
      cards: [
        { id: 'here', name: here ? (builtOf(home!) >= total ? 'It is built' : 'Steve is on it') : 'Build it here', say: here ? '' : 'Steve starts it now. What he built before comes down, and goes back to him', pic: '', ...(here || !blocks ? { off: true as const } : { on: true as const }) },
        { id: 'default', name: usual ? 'My usual house' : 'Use it everywhere', say: usual ? '' : 'Every new session starts with this house', pic: '', ...(usual || !blocks ? { off: true as const } : {}) },
      ],
    },
    ...(said ? [{ k: 'line' as const, id: 'said', name: said.text, head: true as const }] : []),
    { k: 'head', id: 'head:ready', name: 'Ready-made, a start for yours' },
    { k: 'houses', id: 'houses', name: 'Ready-made', design, tiles, cards: PRESETS.filter((p) => p.name !== 'Empty').map((p) => ({ id: slug(p.name), name: p.name, say: `${houseOrder([...p.rows]).length} blocks`, pic: p.rows.join('/') })) },
    {
      k: 'acts', id: 'front', name: 'Start again',
      cards: [
        { id: 'clear', name: 'Clear', say: 'An empty front. Undo brings the drawing back', pic: '', ...(blocks ? {} : { off: true as const }) },
        { id: 'usual', name: 'My usual', say: `This session builds ${designName(start.rows)}, as new sessions do`, pic: '', ...(same(home?.rows, start.rows) && here ? { off: true as const } : {}) },
        { id: 'none', name: 'No house', say: 'No house in this session. The blocks go back to Steve', pic: '', ...(home ? {} : { off: true as const }) },
      ],
    },
    { k: 'switch', id: 'held', name: 'Only blocks he has', say: have ? 'The numbers are what he has left' : 'Off: he gathers what is missing while he builds', values: ['On', 'Off'], at: have ? 0 : 1, on: 0, off: 1 },
  ]
}

// ---------- the inventory ----------
/** stacks: his things as the game's stacks, without what the hotbar shows. */
export type BagFacts = { inv: Inv; plan: HotbarPlan; stacks: readonly { id: string; n: number }[]; effects: InventoryEffect[]; lists: Lists; demo?: string }
export const itemKey = (i: Pick<Item, 'kind' | 'name'>) => `fill.${i.kind}.${i.name}`
const NONE: Record<(typeof TABS)[number], string> = {
  Commands: 'No commands listed yet.', Skills: 'A skill shows here once Claude has run it.', Tools: 'No tools listed yet.', Helpers: 'Helpers show here once Claude has started a turn.',
}
/** How many of one tab's things are sent at most; the app lists fewer. */
const LIST_MAX = 400

export function bagRows(f: BagFacts): OverlayRow[] {
  const { inv, plan } = f
  const thing = (id: string, n: number): OverlaySlot => ({ id, name: itemName(id), pic: picOf(id), ...(n > 1 ? { n } : {}) })
  const hot = plan.slots.map((p): OverlaySlot => ({ ...(p.item ? { ...thing(p.item, Math.min(p.count ?? 0, stackOf(p.item))), say: p.pin ? 'You keep it here' : 'Steve put it here' } : p.pin ? { say: 'You keep it empty' } : {}), ...(p.pin ? { pin: true as const } : {}) }))
  const stacks = f.stacks.slice(0, 27).map((s) => thing(s.id, s.n))
  const made = [inv.table && 'crafting table', inv.furnace && 'furnace', inv.chest && 'chest', inv.compost !== null && 'composter'].filter(Boolean).join(', ')
  const all = itemsOf(f.lists)
  return [
    { k: 'tabs', id: 'bag', name: 'Inventory', values: ['Steve', ...TABS], at: 0 },
    { k: 'inv', id: 'inv', name: 'Inventory', tab: 0, slots: stacks, hot },
    ...(inv.chest ? [{ k: 'grid' as const, id: 'chest', name: 'His chest', tab: 0, slots: Object.entries(inv.chest).map(([id, n]) => thing(id, n)) }] : []),
    { k: 'acts', id: 'hotbar', name: 'Hotbar', tab: 0, cards: [{ id: 'first', name: 'Let Steve choose every slot', say: 'The hotbar goes back to how it came', pic: '', ...(plan.slots.some((p) => p.pin || p.chosen) ? {} : { off: true as const }) }] },
    { k: 'head', id: 'head:fx', name: f.demo ? 'Working on you now (a demo)' : 'Working on you now', tab: 0 },
    ...(f.effects.length ? f.effects.map((e): OverlayRow => ({ k: 'item', id: '', name: `${e.name}: ${e.timer}`, say: e.tip[1]?.t ?? '', pic: e.fx ? `mob.${e.fx}` : `item.${e.icon}`, tab: 0 })) : [{ k: 'line' as const, id: 'nofx', name: 'Nothing. Plan mode, auto-accept and paying with credits show here.', tab: 0 }]),
    { k: 'head', id: 'head:made', name: 'What he did in this session', tab: 0 },
    { k: 'stat', id: 'dug', name: 'Blocks mined', values: [String(inv.dug || 0)], at: 0, tab: 0 },
    { k: 'stat', id: 'made', name: 'Made', values: [made || 'nothing yet'], at: 1, tab: 0 },
    ...TABS.flatMap((t, i): OverlayRow[] => [
      { k: 'line', id: `say:${t}`, name: 'A press puts it in your prompt. Nothing is sent.', tab: i + 1 },
      ...(all[t].length
        ? all[t].slice(0, LIST_MAX).map((x): OverlayRow => ({ k: 'item', id: itemKey(x), name: x.kind === 'command' || x.kind === 'skill' ? `/${x.name}` : x.name, say: x.about, pic: `item.${x.icon}`, shut: true, tab: i + 1 }))
        : [{ k: 'line' as const, id: `none:${t}`, name: NONE[t], tab: i + 1 }]),
    ]),
  ]
}

// ---------- the statistics ----------
export function statsRows(now: readonly (readonly [string, string, string])[], c: Counters, demo?: string): OverlayRow[] {
  const table = (tab: number, id: string, head: [string, string[]], rows: readonly { name: string; pic?: string; v: string[] }[], none: string): OverlayRow[] => [
    { k: 'stat', id: `${id}:head`, name: head[0], values: head[1], head: true, tab },
    ...(rows.length ? rows.map((r, i): OverlayRow => ({ k: 'stat', id: `${id}:${i}`, name: r.name, values: r.v, at: i, ...(r.pic ? { pic: r.pic } : {}), tab })) : [{ k: 'line' as const, id: `${id}:none`, name: none, tab }]),
  ]
  const l = statsLists(c), n = (...v: number[]) => v.map((x) => x.toLocaleString('en-US'))
  return [
    { k: 'tabs', id: 'stats', name: 'Statistics', values: ['Now', 'Totals', 'Files', 'Tools', 'Helpers'], at: 0 },
    ...(demo ? [{ k: 'line' as const, id: 'demo', name: `These are the demo "${demo}", not your readings.`, tab: 0 }] : []),
    ...(now.length ? now.map(([name, v, pic], i): OverlayRow => ({ k: 'stat', id: `now:${i}`, name, values: [v], at: i, pic: picOf(pic === 'pickaxe' ? 'pickaxe-iron' : pic), tab: 0 })) : [{ k: 'line' as const, id: 'now:none', name: 'No reading from the app yet.', tab: 0 }]),
    ...generalRows(c).map(([name, v], i): OverlayRow => ({ k: 'stat', id: `all:${i}`, name, values: [v], at: i, tab: 1 })),
    ...table(2, 'files', ['File', ['Changed', 'Written', 'Read']], l.files.map((f) => ({ name: f.name, v: n(...f.v) })), 'No files touched yet.'),
    ...table(3, 'tools', ['Tool', ['Used', 'Failed']], l.tools.map((t) => ({ name: t.name, pic: `item.${t.item}`, v: n(...t.v) })), 'No tools used yet.'),
    ...table(4, 'helpers', ['Helper', ['Runs', 'Time']], l.helpers.map((h) => ({ name: h.name, v: [String(h.runs), h.time] })), 'No helpers ran yet.'),
    ...[1, 2, 3, 4].map((tab): OverlayRow => ({ k: 'line', id: `scope:${tab}`, name: scopeLine(c), tab })),
  ]
}

// ---------- the status page ----------
export function statusRows(all: readonly string[]): OverlayRow[] {
  return [
    ...all.map((l, i): OverlayRow => (l.trim() ? { k: 'line', id: `l:${i}`, name: l.trim(), ...(l.startsWith('  ') ? { at: 8 } : { head: true as const }) } : { k: 'head', id: `h:${i}`, name: '' })),
    { k: 'acts', id: 'status', name: 'Test page', cards: [{ id: 'lab', name: 'Test page', say: 'What this app can draw', pic: '', shut: true }] },
  ]
}
