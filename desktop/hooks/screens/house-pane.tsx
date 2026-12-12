// The house designer pane: /hb house opens it beside the
// chat. A click in the band can never reach a grid (tested: the app gives the band one pointer row), so
// everything pressable here is the app's own text Button; the picture (house-design.ts designerPicture, the loom
// borrowed) only shows. Its parts, top to bottom:
//   - the picture: the design as drawn with his game's blocks, the blocks this session built solid, the rest pale, the
//     picked square lit;
//   - the squares: 35 small Buttons in the front's 7 x 5 shape (in a narrow pane, 7 column and 5 row Buttons); a press
//     picks a square, marked in the picture;
//   - the blocks: the old designer's list as Buttons; a press paints the picked square. "Only blocks he holds" (way A, a
//     switch on the same window) lists only what he has, with how many, and refuses a design that takes more;
//   - the presets, then This session only, Make default, Use the default here and Clear, which go through /hb house's own
//     storage and rules (inventory.ts houseWithInventory, house.ts): what he built comes down and back to him when this
//     session's house changes; Make default saves the default only, and this session follows it like any
//     other (it takes the new default while it placed no block, else it keeps its house).
// The design being drawn is this session's (the houseEdit atom, held by the app for the session); nothing is kept until a
// save Button is pressed. Every press is caught: a failure says so in the answer line.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderElement } from 'claude-code'

import type { HbHouseEdit } from '../../types'
import { HOUSE_COLS, HOUSE_ROWS, houseCode, houseOrder, loadHouse, parseHouse, startDesign } from '../house.ts'
import type { House } from '../house.ts'
import { count, HOUSE_ITEMS, houseDrops, houseItemOf, houseWithInventory, loadInv, worldFacts, worldOf } from '../inventory.ts'
import { placesOf } from '../places.ts'
import type { Inv } from '../inventory.ts'
import { blocksFor, builtBlockOf, builtCells, designerPicture, designName, EMPTY_ROWS, paintRows, PRESETS, usesOf } from './house-design.ts'
import { closePane, picture } from './parts.tsx'
import type { Site } from './parts.tsx'

export const HOUSE_ID = 'hb-house'
export const HOUSE_TITLE = 'House'
export const EDIT0: HbHouseEdit = { rows: null, at: null, held: false, said: null }
const editA = atom({ plugin: 'hungerbar', key: 'houseEdit' } as const, EDIT0, { shape: 'house-edit-1' })
/** The pane's width (cells) from which the squares are 35 Buttons in the front's shape; narrower, rows and columns. */
export const GRID_MIN_COLS = 62

async function readEdit($: EngineInterface): Promise<HbHouseEdit> {
  return { ...EDIT0, ...(await read($, editA)) }
}
/** Changes the pane's state; writes only when something changed. Never throws. */
async function setEdit($: EngineInterface, patch: Partial<HbHouseEdit>): Promise<void> {
  try {
    const now = await readEdit($)
    const next = { ...now, ...patch }
    if (JSON.stringify(now) !== JSON.stringify(next)) await update($, editA, () => next)
  } catch {
    // the pane keeps what it shows
  }
}
async function say($: EngineInterface, text: string, ok = true): Promise<void> {
  await setEdit($, { said: { text, ok } })
}

/** The pane opens (/hb house): the design starts from this session's house as it is; the switch is kept. */
export async function startEdit($: EngineInterface): Promise<void> {
  const s = await readEdit($)
  await setEdit($, { ...EDIT0, held: s.held })
}

const same = (a: readonly string[] | null | undefined, b: readonly string[] | null | undefined): boolean => !!a && !!b && a.join('/') === b.join('/')
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
/** /hb house's answer as a line of the pane: no "house:" lead, a design by its name, not its code. Pure. */
export function plainSaid(said: string): string {
  const t = said.replace(/^house:\s*/, '').replace(/\s*\(v1:[^)]*\)/g, '').replace(/v1:[^\s,;)]+/g, 'that design')
    .replace(/\/hb house use-default/g, 'Use the default here').replace(/\/hb house off/g, 'Clear').replace(/\s+$/, '')
  return cap(/[.!?]$/.test(t) ? t : t + '.')
}

/** What he has of each block for way A: in his inventory, and what comes back to him when his house comes down (the
 *  game's drops: glass none). wood: his tree's: the design's planks, log and door are built of it. Pure. */
export function heldOf(inv: Inv | null, home: House | null, wood?: string | null): Record<string, number> {
  const back = home ? houseDrops(home, wood) : {}
  const out: Record<string, number> = {}
  for (const k of Object.keys(HOUSE_ITEMS)) { const id = houseItemOf(k, wood); out[k] = count(inv, id) + (back[id] ?? 0) }
  return out
}
/** What a design takes beyond what he has, in words (the blocks named as his world builds them), or null
 *  when he has it all. Pure. */
export function lackOf(rows: readonly string[], have: Readonly<Record<string, number>>, wood?: string | null): string | null {
  const lack = Object.entries(usesOf(rows)).filter(([k, n]) => n > (have[k] ?? 0)).map(([k, n]) => `${n - (have[k] ?? 0)} ${builtBlockOf(k, wood).name}`)
  return lack.length ? lack.join(', ') : null
}

/** This session's world, its house as built, the design being drawn and his tree's wood (the build's: steve.ts). */
async function facts($: EngineInterface) {
  const s = await readEdit($)
  const w = await worldOf($)
  const home = await loadHouse($, w)
  const rows = s.rows ?? (home ? [...home.rows] : [...EMPTY_ROWS])
  const wood = worldFacts(await placesOf($).catch(() => null)).wood
  return { s, w, h: home, rows, wood }
}
async function haveOf($: EngineInterface, w: Awaited<ReturnType<typeof worldOf>>, home: House | null, wood: string | null): Promise<Record<string, number>> {
  return heldOf(await loadInv($, w).catch(() => null), home, wood)
}

/** What the menu over the window draws the designer from: the design as drawn, this session's house, what new sessions
 *  start from, what he has of each block (null: any block may be used), and the answer to the last press. */
export type HouseFacts = { rows: readonly string[]; home: House | null; wood: string | null; start: { rows: string[]; saved: boolean }; have: Record<string, number> | null; said: HbHouseEdit['said'] }
export async function houseFacts($: EngineInterface): Promise<HouseFacts> {
  const f = await facts($)
  return { rows: f.rows, home: f.h, wood: f.wood, start: await startDesign($, f.w), have: f.s.held ? await haveOf($, f.w, f.h, f.wood) : null, said: f.s.said }
}
/** The design drawn by hand over the window, or one taken back; null: this session's house as it is. False when it is no design. */
export async function drawDesign($: EngineInterface, rows: readonly string[] | null): Promise<boolean> {
  const ok = rows === null ? null : parseHouse(houseCode(rows))
  if (rows !== null && !ok) return false
  await setEdit($, { rows: ok ? [...ok] : null, at: null, said: null })
  return true
}
/** The design drawn and not kept, or null. */
export async function drawnDesign($: EngineInterface): Promise<string[] | null> {
  return (await readEdit($)).rows
}

// ---------- the presses ----------
/** A square picked (r from the top, c from the left). */
export async function pickSquare($: EngineInterface, r: number, c: number): Promise<void> {
  await setEdit($, { at: [r, c], said: null })
}
/** A row or a column picked (the narrow pane): the other kept; at first the bottom row and the first column. */
export async function pickLine($: EngineInterface, which: 'row' | 'col', n: number): Promise<void> {
  const s = await readEdit($)
  const at = s.at ?? [HOUSE_ROWS - 1, 0]
  await setEdit($, { at: which === 'row' ? [n, at[1]] : [at[0], n], said: null })
}
/** A block pressed: the picked square takes it. */
export async function paintSquare($: EngineInterface, k: string): Promise<void> {
  try {
    const f = await facts($)
    if (!f.s.at) return await say($, 'Press a square first, then a block.', false)
    const [r, c] = f.s.at
    const next = paintRows(f.rows, r, c, k)
    if (!next) return await say($, 'A door is two blocks high: it needs the square above it, so it cannot go in the top row.', false)
    if (f.s.held && k !== '.') {
      const have = await haveOf($, f.w, f.h, f.wood)
      const n = usesOf(next)[k === 'D' ? 'd' : k] ?? 0
      if (n > (have[k] ?? 0)) return await say($, `Only blocks he holds is on: he has ${have[k] ?? 0} ${builtBlockOf(k, f.wood).name}, and the design would take ${n}.`, false)
    }
    await setEdit($, { rows: next, said: { text: `Row ${HOUSE_ROWS - r}, column ${c + 1}: ${k === '.' ? 'cleared' : builtBlockOf(k, f.wood).name}.`, ok: true } })
  } catch {
    await say($, 'That did not work this time; try again.', false)
  }
}
/** A preset pressed: the design becomes it (not kept yet). */
export async function pickPreset($: EngineInterface, name: string): Promise<void> {
  try {
    const p = PRESETS.find((x) => x.name === name)
    if (!p) return
    const f = await facts($)
    if (f.s.held) {
      const lack = lackOf(p.rows, await haveOf($, f.w, f.h, f.wood), f.wood)
      if (lack) return await say($, `Only blocks he holds is on: ${designName(p.rows)} takes ${lack} more than he has.`, false)
    }
    const n = houseOrder([...p.rows]).length
    await setEdit($, { rows: [...p.rows], said: { text: `${cap(designName(p.rows))}, ${n} block${n === 1 ? '' : 's'}. Press This session only or Make default to keep it.`, ok: true } })
  } catch {
    await say($, 'That did not work this time; try again.', false)
  }
}
/** The switch "only blocks he holds" (way A), on or off. */
export async function toggleHeld($: EngineInterface): Promise<void> {
  const s = await readEdit($)
  await setEdit($, { held: !s.held, said: { text: s.held ? 'Any block the game has: Steve gathers what he lacks while he builds, one block for each edit.' : 'Only the blocks he holds: the list shows what he has, and how many.', ok: true } })
}
/** This session only: Steve builds the design here (/hb house <code>). */
export async function applyHere($: EngineInterface): Promise<void> {
  try {
    const f = await facts($)
    if (f.h && same(f.rows, f.h.rows) && f.h.built > 0) return await say($, `This session already builds ${designName(f.rows)}: nothing changed.`)
    if (f.s.held) {
      const lack = lackOf(f.rows, await haveOf($, f.w, f.h, f.wood), f.wood)
      if (lack) return await say($, `Only blocks he holds is on: this design takes ${lack} more than he has.`, false)
    }
    const said = await houseWithInventory($, f.w, houseCode(f.rows))
    await setEdit($, { rows: null, said: { text: plainSaid(said), ok: /^house: Steve will build/.test(said) } })
  } catch {
    await say($, 'That did not work this time; try again.', false)
  }
}
/** Make default: the default for new sessions only (/hb house default <code>). The design stays in the pane. */
export async function makeDefault($: EngineInterface): Promise<void> {
  try {
    const f = await facts($)
    const said = await houseWithInventory($, f.w, `default ${houseCode(f.rows)}`)
    await say($, plainSaid(said), / is the default;/.test(said))
  } catch {
    await say($, 'That did not work this time; try again.', false)
  }
}
/** Use the default here (/hb house use-default) or Clear: no house in this session (/hb house off). */
export async function houseAct($: EngineInterface, what: 'use-default' | 'off'): Promise<void> {
  try {
    const w = await worldOf($)
    const said = await houseWithInventory($, w, what)
    await setEdit($, { rows: null, said: { text: plainSaid(said), ok: !/no session/.test(said) } })
  } catch {
    await say($, 'That did not work this time; try again.', false)
  }
}

// ---------- the drawing ----------
export async function drawHouseDesigner($: EngineInterface, site: Site): Promise<RenderElement> {
  const { Box, Button, Text } = site.ui
  const f = await facts($)
  const { s, rows } = f, home = f.h
  const start = await startDesign($, f.w)
  const wood = f.wood
  const have = s.held ? await haveOf($, f.w, home, wood) : null
  // (the blocks named and drawn as his world builds them, look/items.js houseWood)
  const list = blocksFor(wood).filter((b) => !have || b.k === '.' || (have[b.k] ?? 0) > 0)
  const at = s.at
  const total = houseOrder([...rows]).length
  const built = home ? Math.min(home.built, houseOrder(home.rows).length) : 0
  const pic = picture(site, 'the house designer', () => designerPicture(2, { rows, built: builtCells(home, rows), at, list: list.map((b) => b.k), wood, idPrefix: 'hbh-' }),
    `The house's front: ${designName(rows)}, ${total} blocks${home && same(home.rows, rows) ? `, ${built} built` : ''}${at ? `; row ${HOUSE_ROWS - at[0]}, column ${at[1] + 1} picked` : ''}`)
  const kept = same(rows, home?.rows) || (start.saved && same(rows, start.rows))
  const here = home ? `This session builds ${designName(home.rows)}: ${built} of ${houseOrder(home.rows).length} blocks built (solid in the picture; pale ones are still to build). Each edit Claude makes places the next one.` : 'This session has no house (Clear). Paint one or pick a preset, then press This session only.'
  const atWords = at ? `Square: row ${HOUSE_ROWS - at[0]}, column ${at[1] + 1}, ${rows[at[0]]![at[1]] === '.' ? 'air' : builtBlockOf(rows[at[0]]![at[1]]!, wood).name}. Press a block to paint it.` : 'Press a square to pick it.'
  const wide = site.cols >= GRID_MIN_COLS
  const perRow = Math.max(2, Math.min(4, Math.floor(site.cols / 20)))
  const blockRows: typeof list[] = []
  list.forEach((b, i) => { if (i % perRow === 0) blockRows.push([]); blockRows[blockRows.length - 1]!.push(b) })
  const keyOf = (k: string) => (k === '.' ? 'air' : k)
  return (
    <Box flexDirection="column" gap={1}>
      {pic ?? <Text bold>House</Text>}
      <Text dimColor>{here}</Text>
      <Text dimColor>{`New sessions start from ${designName(start.rows)}${start.saved ? '' : ' (no default saved yet)'}.`}</Text>
      {kept ? null : <Text color="warning">Your changes are not kept yet: press This session only or Make default.</Text>}
      <Text bold>1. Pick a square</Text>
      {wide ? (
        <Box flexDirection="column">
          <Box flexDirection="row">
            <Box width={4}><Text dimColor>row</Text></Box>
            {Array.from({ length: HOUSE_COLS }, (_, c) => <Box key={`hd-colh-${c}`} width={8}><Text dimColor>{String(c + 1)}</Text></Box>)}
          </Box>
          {rows.map((row, r) => (
            <Box key={`hd-row-${r}`} flexDirection="row" alignItems="center">
              <Box width={4}><Text dimColor>{String(HOUSE_ROWS - r)}</Text></Box>
              {[...row].map((k, c) => {
                const picked = !!at && at[0] === r && at[1] === c
                return (
                  <Box key={`hd-cell-${r}-${c}`} width={8}>
                    <Button key={`hd-sq-${r}-${c}`} label={`Row ${HOUSE_ROWS - r}, column ${c + 1}: ${k === '.' ? 'air' : builtBlockOf(k, wood).name}`} variant={picked ? 'primary' : undefined} dimColor={k === '.' && !picked} onPress={() => void pickSquare($, r, c)}>{builtBlockOf(k, wood).short}</Button>
                  </Box>
                )
              })}
            </Box>
          ))}
        </Box>
      ) : (
        <Box flexDirection="column">
          <Box flexDirection="row" gap={1} alignItems="center">
            <Text>Column</Text>
            {Array.from({ length: HOUSE_COLS }, (_, c) => <Button key={`hd-col-${c}`} variant={at && at[1] === c ? 'primary' : undefined} onPress={() => void pickLine($, 'col', c)}>{String(c + 1)}</Button>)}
          </Box>
          <Box flexDirection="row" gap={1} alignItems="center">
            <Text>Row</Text>
            {Array.from({ length: HOUSE_ROWS }, (_, r) => <Button key={`hd-rowb-${r}`} variant={at && at[0] === r ? 'primary' : undefined} onPress={() => void pickLine($, 'row', r)}>{String(HOUSE_ROWS - r)}</Button>)}
            <Text dimColor>(1 is on the ground)</Text>
          </Box>
        </Box>
      )}
      <Text>{atWords}</Text>
      <Text bold>2. Press a block to paint it</Text>
      <Box flexDirection="column">
        {blockRows.map((line, i) => (
          <Box key={`hd-blocks-${i}`} flexDirection="row" gap={1}>
            {line.map((b) => <Button key={`hd-blk-${keyOf(b.k)}`} onPress={() => void paintSquare($, b.k)}>{have && b.k !== '.' ? `${b.name} (${have[b.k] ?? 0})` : b.name}</Button>)}
          </Box>
        ))}
      </Box>
      <Box flexDirection="row" gap={1} alignItems="center">
        <Button key="hd-held" onPress={() => void toggleHeld($)}>{`Only blocks he holds: ${s.held ? 'On' : 'Off'}`}</Button>
        <Text dimColor>{s.held ? 'Only what he has now, with how many.' : 'Any block: Steve gathers what he lacks while he builds.'}</Text>
      </Box>
      <Text bold>Start from</Text>
      <Box flexDirection="row" gap={1}>
        {PRESETS.map((p) => <Button key={`hd-preset-${p.name.replace(/\s+/g, '-').toLowerCase()}`} onPress={() => void pickPreset($, p.name)}>{p.name}</Button>)}
      </Box>
      {s.said ? <Text color={s.said.ok ? undefined : 'warning'}>{s.said.text}</Text> : null}
      <Box flexDirection="row" gap={1}>
        <Button key="hd-here" variant="primary" onPress={() => void applyHere($)}>This session only</Button>
        <Button key="hd-default" onPress={() => void makeDefault($)}>Make default</Button>
        <Button key="hd-use-default" onPress={() => void houseAct($, 'use-default')}>Use the default here</Button>
        <Button key="hd-clear" onPress={() => void houseAct($, 'off')}>Clear</Button>
      </Box>
      <Box flexDirection="column">
        <Text dimColor>This session only: Steve builds it here from its first block; what he built comes down and goes back to him.</Text>
        <Text dimColor>Make default: new sessions start from it. A session that placed no block yet takes it now; one that placed blocks keeps its house.</Text>
        <Text dimColor>Use the default here: this session builds the default. Clear: no house in this session.</Text>
      </Box>
      <Button key="hd-done" onPress={() => void closePane($, HOUSE_ID)}>Done</Button>
    </Box>
  )
}
