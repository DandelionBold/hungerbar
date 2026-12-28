// /hb lab: a pane of numbered experiments that show, with one screenshot and a few hovers, what the real app can draw.
// Each one has a number and one line saying what should be seen; where it can, a still screenshot shows the answer.
// The hover experiments (1, 3 and 4) are answered with the buttons under them, kept in $.store under LAB_KEY.
// Every picture here is plain shapes and the system's own text: nothing comes from the game's pictures or the pack.
// Nothing here sends, spends or changes the model; a press only answers, closes, or says which button it was.
//
// Tests 9, 10 and 10b ask what the app does with a Client, the one way a mod hears the pointer, before the band leans on
// it (Hover and click): 9 prints what a region's pointer listener gets; 10 lays a see-through region over a small
// picture exactly as the band does (sites/pointer.tsx), so the slot pointed at lights up through post, the hook and a
// redraw; 10b puts the same region beside the picture, to tell "the layer does not work" from "an overlay does not work"
// (it was 11 at first). Under 9: one cell's size in px, worked out from 10's region
// over its picture of known size. Under 10: does typing still reach the prompt after a click on the picture (the app may
// give a clicked region the keyboard until Esc; the band's layer never listens to keys). A region the app refuses
// (ui.fault) is left out, and why is said in its place.
// Tests 11 to 13 run in the band itself (screens/lab-band.tsx): a clickable grid, a pane from a click at his width, a
// band 14 rows tall. Here they have their lines, what each found, and Start and Stop.
// Test 14: the Chat look Black boxes, a black box at 50% behind each message and tool row (the app's
// theme `style`, which the app never says it drew): Try puts it on, Back puts the look before it back, and he answers once.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderElement } from 'claude-code'

import type { HbLabPointer } from '../../types'
import { readOptions, saveOptions } from '../deps.ts'
import { messageBoxesRefused, syncTheme } from '../sites/app-theme.ts'
import { setOption } from '../options.ts'
import { clearPointer } from '../sites/band.tsx'
import { pngDataUri } from '../sites/png.ts'
import { checkerRgba } from '../sites/probe.ts'
import { readScreens, say } from './act.ts'
import { labBandNow, startLabBand, stopLabBand } from './lab-band.tsx'
import { closePane } from './parts.tsx'
import type { Site } from './parts.tsx'

export const LAB_ID = 'hb-lab'
export const LAB_TITLE = 'Hungerbar lab'
export const LAB_KEY = 'lab-v1'

/** Tests 9, 10 and 10b: the slot each region of 10 and 10b points at, what the hook last got, one cell's size in px,
 *  and why the app refused a region (written only when it changed). */
export const LABP0: HbLabPointer = { at10: null, at10b: null, last: null, cell: null, faults: {} }
const labPointerA = atom({ plugin: 'hungerbar', key: 'labPointer' } as const, LABP0, { shape: 'labptr-3' })

/** The experiments the owner answers: by number, and 'type' (test 10: after a click on the picture, does typing
 *  still reach the prompt?). */
export const LAB_ASKED = ['1', '3', '4', '9', '10', '10b', 'type'] as const
/** Test 14's answer, kept in the same record; apart from the summary line of the others. */
export const LAB_BOXES = '14'
export type LabKey = (typeof LAB_ASKED)[number] | typeof LAB_BOXES
export type LabAnswers = Partial<Record<LabKey, boolean>>
export type LabRecord = { v: 1; at: number; answers: LabAnswers }

let answers: LabAnswers = {}
let loaded = false

/** A reload or a test starts clean. */
export function resetLab(): void {
  answers = {}
  loaded = false
}

/** Reads a stored record (anything else: no answers). Pure. */
export function parseLab(raw: unknown): LabAnswers {
  const r = raw as Partial<LabRecord> | null | undefined
  const out: LabAnswers = {}
  if (!r || r.v !== 1 || !r.answers || typeof r.answers !== 'object') return out
  for (const k of [...LAB_ASKED, LAB_BOXES] as const) if (typeof r.answers[k] === 'boolean') out[k] = r.answers[k]
  // the region beside the slots was test 11 at first: an answer kept under that number is 10b's
  const old = (r.answers as Record<string, unknown>)['11']
  if (out['10b'] === undefined && typeof old === 'boolean') out['10b'] = old
  return out
}

async function loadLab($: EngineInterface): Promise<LabAnswers> {
  if (loaded) return answers
  try {
    answers = parseLab(await $.store.get(LAB_KEY))
    loaded = true
  } catch {
    // none yet; asked again on the next drawing
  }
  return answers
}

/** One answer in words: "3 works", "3 does not", "typing after a click works", "typing after a click is stuck". Pure. */
export function answerWords(k: LabKey, v: boolean | undefined): string {
  if (k === 'type') return `typing after a click ${v === true ? 'works' : v === false ? 'is stuck' : 'not answered'}`
  return `${k} ${v === true ? 'works' : v === false ? 'does not' : 'not answered'}`
}

/** The answers in words: "1 works · 3 does not · 4 not answered · ... · typing after a click not answered". Pure. */
export function labSummary(a: LabAnswers): string {
  return LAB_ASKED.map((k) => answerWords(k, a[k])).join(' · ')
}

/** A press on "1 works" and the rest: kept in the store, then said under the buttons (which draws the pane again). */
export async function answerLab($: EngineInterface, which: LabKey, works: boolean): Promise<void> {
  try {
    await loadLab($)
    answers = { ...answers, [which]: works }
    const rec: LabRecord = { v: 1, at: await $.clock.now(), answers }
    await $.store.set(LAB_KEY, rec)
    await say($, LAB_ID, `Kept: ${answerWords(which, works)}.`)
  } catch {
    // kept for this session only
  }
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // the next event draws it
  }
}

/** A press on one of experiment 7's buttons: says which one the app sent. */
/** Test 15: the Game Menu, asking the app for its whole window (a place the caller names stays: index.tsx seat). */
async function openWhole($: EngineInterface): Promise<void> {
  try {
    const r = await $.ui.open({ id: 'hb-menu', title: 'Game Menu', placement: 'full' })
    if (!r.isPlaced) await say($, LAB_ID, `15: not shown here (${r.reason}).`)
  } catch (e) {
    await say($, LAB_ID, `15: ${String((e as Error)?.message ?? e)}`)
  }
}

async function pressed($: EngineInterface, name: string): Promise<void> {
  await say($, LAB_ID, `Pressed: ${name}.`)
}

// ---------- the pictures: plain shapes and the system's text only ----------
const svg = (w: number, h: number, body: string, style = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="monospace" font-size="12">${style ? `<style>${style}</style>` : ''}${body}</svg>`

/** 1 (and 2 at twice the width): a grey square that shows "Hover works" beside it while pointed at. */
export function hoverSvg(): string {
  return svg(200, 40,
    '<g class="hot"><rect x="4" y="4" width="32" height="32" fill="#8B8B8B"/><rect x="8" y="8" width="24" height="24" fill="#C6C6C6"/>'
    + '<g class="tip"><rect x="44" y="8" width="104" height="24" fill="#100010"/><rect x="45" y="9" width="102" height="22" fill="none" stroke="#5000FF" stroke-width="2"/><text x="96" y="24" fill="#FFFF55" text-anchor="middle">Hover works</text></g></g>'
    + '<text x="44" y="24" class="rest" fill="#AAAAAA">point at the square</text>',
    '.tip{display:none}.hot:hover .tip{display:inline}.hot:hover~.rest{display:none}')
}

/** 2: twice as wide as its box: LEFT on the left half, RIGHT on the right half, a ruler between. */
export function wideSvg(): string {
  let ticks = ''
  for (let x = 0; x <= 300; x += 30) ticks += `<rect x="${Math.min(x, 298)}" y="30" width="2" height="${x === 150 ? 10 : 5}" fill="#FFFFFF"/>`
  return svg(300, 40, `<rect width="150" height="40" fill="#1E3A8A"/><rect x="150" width="150" height="40" fill="#7F1D1D"/><text x="75" y="22" fill="#FFFFFF" text-anchor="middle">LEFT</text><text x="225" y="22" fill="#FFFFFF" text-anchor="middle">RIGHT</text>${ticks}`)
}

/** 4: a small game-style tooltip (the game's tooltip colours, the system's text). */
export function tipSvg(): string {
  return svg(120, 24, '<rect width="120" height="24" fill="#100010"/><rect x="1" y="1" width="118" height="22" fill="none" stroke="#5000FF" stroke-width="2"/><text x="60" y="16" fill="#FFFFFF" text-anchor="middle">Card 4 shows</text>')
}

/** 5: one 40 x 40 tile, solid to its edges, so a seam between two shows the pane behind. */
export function tileSvg(i: number): string {
  const fill = i % 2 === 0 ? '#3C8527' : '#6B4A2B'
  return svg(40, 40, `<rect width="40" height="40" fill="${fill}"/><text x="20" y="25" fill="#FFFFFF" text-anchor="middle">${i + 1}</text>`)
}

/** 6: a made-up 8 x 8 checker PNG (sites/probe.ts checkerRgba) as a data URI, drawn at 32 x 32. */
export function imageSvg(): string {
  return svg(120, 40, `<rect width="120" height="40" fill="#202020"/><image x="4" y="4" width="32" height="32" href="${pngDataUri(8, 8, checkerRgba())}" style="image-rendering:pixelated"/><text x="44" y="24" fill="#AAAAAA">checker?</text>`)
}

/** 8: says Dark or Light by the picture's own prefers-color-scheme; "neither" when it says neither. */
export function modeSvg(): string {
  return svg(120, 30,
    '<rect width="120" height="30" fill="#404040"/><text class="q" x="60" y="19" fill="#FFFFFF" text-anchor="middle">neither</text><text class="d" x="60" y="19" fill="#FFFF55" text-anchor="middle">Dark</text><text class="l" x="60" y="19" fill="#FFFF55" text-anchor="middle">Light</text>',
    '.d,.l{display:none}@media (prefers-color-scheme:dark){.d{display:inline}.q{display:none}}@media (prefers-color-scheme:light){.l{display:inline}.q{display:none}}')
}

// ---------- 9, 10 and 10b: the pointer ----------
/** The four slots of tests 10 and 10b, by the id the region posts. */
export const LAB_SLOTS = [
  { id: 'slot:0', name: 'Pickaxe', fill: '#5DECF5' },
  { id: 'slot:1', name: 'Book', fill: '#A0522D' },
  { id: 'slot:2', name: 'Gold ingot', fill: '#FCDB05' },
  { id: 'slot:3', name: 'Grass block', fill: '#5B8731' },
] as const
/** The slots picture's size (CSS px), and each slot's place in it. */
export const SLOTS_W = 300
export const SLOTS_H = 44
const slotX = (i: number) => 4 + i * 40

/** Test 10's zones: each slot as fractions of the picture (the region over it is the picture's size); each has a
 *  tooltip (its name), so the region posts it as the hover. */
export const LAB_ZONES_OVER = LAB_SLOTS.map((s, i) => ({ id: s.id, x: slotX(i) / SLOTS_W, y: 4 / SLOTS_H, w: 36 / SLOTS_W, h: 36 / SLOTS_H, tip: true }))
/** Test 10b's zones: the region beside the picture stands for the four slots, a quarter each. */
export const LAB_ZONES_BESIDE = LAB_SLOTS.map((s, i) => ({ id: s.id, x: i / 4, y: 0, w: 0.25, h: 1, tip: true }))

/** 10 and 10b: four slots in plain shapes; the slot `lit` shows the game's slot hover (white at half strength) and its
 *  name as a drawn tooltip on the right. */
export function slotsSvg(lit: string | null): string {
  let body = `<rect width="${SLOTS_W}" height="${SLOTS_H}" fill="#202020"/>`
  LAB_SLOTS.forEach((s, i) => {
    const x = slotX(i)
    body += `<rect x="${x}" y="4" width="36" height="36" fill="#8B8B8B"/><rect x="${x + 2}" y="6" width="32" height="32" fill="#373737"/><rect x="${x + 10}" y="14" width="16" height="16" fill="${s.fill}"/>`
    if (s.id === lit) body += `<rect x="${x + 2}" y="6" width="32" height="32" fill="#FFFFFF" fill-opacity="0.5"/>`
  })
  const hit = LAB_SLOTS.find((s) => s.id === lit)
  body += hit
    ? `<rect x="172" y="8" width="124" height="28" fill="#100010"/><rect x="173" y="9" width="122" height="26" fill="none" stroke="#5000FF" stroke-width="2"/><text x="234" y="27" fill="#FFFFFF" text-anchor="middle">${hit.name}</text>`
    : '<text x="172" y="27" fill="#AAAAAA">point at a slot</text>'
  return svg(SLOTS_W, SLOTS_H, body)
}

/** A region's post as the lab reads it (sites/pointer.tsx PointerPost). */
type LabPost = { hover?: unknown; press?: unknown; n?: unknown; i?: unknown; cols?: unknown; rows?: unknown }
const asPost = (data: unknown): LabPost => (data && typeof data === 'object' && !Array.isArray(data) ? data : {}) as LabPost

/** What a region of test 10 or 10b posted, in words for the line under them: a click when the post carries a press
 *  not seen before (`newPress`), else the hover. Pure. */
export function labPostWords(element: string, data: unknown, newPress = false): string {
  const d = asPost(data)
  const n = element.replace(/^lab-/, '')
  const name = (id: unknown) => LAB_SLOTS.find((s) => s.id === id)?.name
  if (newPress) return `${n}: click on ${name(d.press) ?? 'nothing'}`
  if ('hover' in d) return `${n}: hover ${name(d.hover) ?? 'none'}`
  return `${n}: something else`
}

/** One cell's size in px, from test 10's region (its size in cells) over the slots picture (its size in px), to one
 *  decimal; null when the region has no size yet. Pure. */
export function cellSize(cols: unknown, rows: unknown): { w: number; h: number } | null {
  if (typeof cols !== 'number' || typeof rows !== 'number' || !(cols > 0) || !(rows > 0) || !Number.isFinite(cols) || !Number.isFinite(rows)) return null
  const one = (n: number) => Math.round(n * 10) / 10
  return { w: one(SLOTS_W / cols), h: one(SLOTS_H / rows) }
}

/** The last press each region was seen to carry (instance tag and count), so a press is told once. */
const labPressSeen: Record<string, string> = {}

/** A post of test 10's or 10b's region: the slot it points at, the words for what the hook got, and (test 10) one
 *  cell's size. Written only when it changed. Never throws. */
export async function noteLabPost($: EngineInterface, element: string, data: unknown): Promise<void> {
  try {
    if (element !== 'lab-10' && element !== 'lab-10b') return
    // a region's first words (it was just made, nobody has pointed yet) are not something the hook got from the pointer
    if ((data as { born?: unknown } | null)?.born === true) return
    const d = asPost(data)
    const key = typeof d.i === 'string' && typeof d.n === 'number' && 'press' in d ? `${d.i}:${d.n}` : null
    const newPress = key !== null && labPressSeen[element] !== key
    if (newPress) labPressSeen[element] = key
    const cur = { ...LABP0, ...(await read($, labPointerA)) }
    const next: HbLabPointer = { ...cur, last: labPostWords(element, data, newPress) }
    if ('hover' in d) {
      const at = LAB_SLOTS.some((s) => s.id === d.hover) ? (d.hover as string) : null
      if (element === 'lab-10') next.at10 = at
      else next.at10b = at
    }
    if (element === 'lab-10') next.cell = cellSize(d.cols, d.rows) ?? cur.cell
    if (JSON.stringify(next) !== JSON.stringify(cur)) await update($, labPointerA, () => next)
  } catch {
    // the next post tries again
  }
}

/** The lab's three regions in the pane, by the key their Client has. */
const LAB_REGIONS = { 'lab-9': '9', 'lab-10': '10', 'lab-10b': '10b' } as const

/** The app refused a region of tests 9, 10 or 10b (ui.fault): its phase and reason are kept under that test, and the
 *  region is left out of the next drawing. Written only when it changed. Never throws. */
export async function noteLabFault($: EngineInterface, element: string, phase: string, reason: string): Promise<void> {
  try {
    const k = (LAB_REGIONS as Record<string, '9' | '10' | '10b' | undefined>)[element]
    if (!k) return
    const words = `${String(phase).slice(0, 12)}: ${String(reason || 'no reason given').slice(0, 200)}`
    const cur = { ...LABP0, ...(await read($, labPointerA)) }
    if (cur.faults[k] === words) return
    await update($, labPointerA, () => ({ ...cur, faults: { ...cur.faults, [k]: words } }))
  } catch {
    // the region stays; the next fault tries again
  }
}

/** The lab opens again: its regions are tried again. Writes only when a fault was kept. Never throws. */
export async function clearLabFaults($: EngineInterface): Promise<void> {
  try {
    const cur = { ...LABP0, ...(await read($, labPointerA)) }
    if (Object.keys(cur.faults).length) await update($, labPointerA, () => ({ ...cur, faults: {} }))
  } catch {
    // the regions stay left out until the next open
  }
}

/** The lab's buttons for the band's Hover and click: on, or off. Says what it did. */
export async function labPointer($: EngineInterface, on: boolean): Promise<void> {
  try {
    const o = await readOptions($)
    const want = on ? 'on' : 'off'
    if (o.pointer !== want && !(await saveOptions($, setOption(o, 'pointer', want)))) {
      await say($, LAB_ID, 'That could not be saved just now; try again.')
      return
    }
    if (!on) await clearPointer($)
    await say($, LAB_ID, on ? 'Hover and click is ON for the band. /hb pointer off turns it off.' : 'Hover and click is OFF: the band is drawn as before.')
  } catch {
    // nothing changed; /hb pointer still does it
  }
}

/** Test 14: the Chat look before Try, put back by Back (this run only; the game's chat after a reload). */
let lookBefore: string | null = null
/** Test 14's buttons: Try sets the Chat look Black boxes (its Colours and Veil come with it) and sends the theme at
 *  once; Back puts the look before it back. Says what it did. Never throws. */
export async function labBoxes($: EngineInterface, on: boolean): Promise<void> {
  try {
    const o = await readOptions($)
    if (on && o.chatLook !== 'boxes') lookBefore = o.chatLook
    const want = on ? 'boxes' : lookBefore && lookBefore !== 'boxes' ? lookBefore : 'chat'
    const next = setOption(o, 'chatLook', want)
    if (next !== o && !(await saveOptions($, next))) {
      await say($, LAB_ID, 'That could not be saved just now; try again.')
      return
    }
    if (next !== o) await syncTheme($, next)
    const refused = messageBoxesRefused()
    await say($, LAB_ID, on ? (refused ? `Your app refused the black boxes: ${refused}` : 'Black boxes are on: look at the messages in this chat, then answer 14.') : 'The look before the test is back.')
  } catch {
    // nothing changed; Options > Video Settings > Chat look still does it
  }
}

/** Start or Stop of tests 11 to 13 (lab-band.tsx), said under the lab's buttons. Never throws. */
export async function labBandButton($: EngineInterface, start: boolean): Promise<void> {
  try {
    await say($, LAB_ID, start ? await startLabBand($) : await stopLabBand($))
  } catch {
    // /hb lab band and /hb lab stop still do it
  }
}

// ---------- the pane ----------
/** The lab pane on desktop. */
export async function drawLab($: EngineInterface, site: Site): Promise<RenderElement> {
  const { Box, Button, Client, Svg, Text } = site.ui
  const a = await loadLab($)
  const s = await readScreens($)
  const lp: HbLabPointer = { ...LABP0, ...(await read($, labPointerA)) }
  // tests 11 to 13: whether they hold the band, and what each found (read so a change draws the pane again)
  const band = await labBandNow($)
  const got = (n: string) => <Text key={`lab-got-${n}`} dimColor>{`The hook last got: ${lp.last ?? 'nothing yet'}`}</Text>
  // a region the app refused (ui.fault) is left out, and why is said in its place
  const refused = (k: '9' | '10' | '10b') => {
    const f = lp.faults[k]
    return f ? <Text key={`lab-fault-${k}`} color="error">{`The app refused this region (${f}). /hb lab tries it again.`}</Text> : null
  }
  const cell = lp.cell
    ? `One cell: about ${lp.cell.w} x ${lp.cell.h} px (worked out from test 10's region, which covers a ${SLOTS_W} x ${SLOTS_H} px picture).`
    : 'One cell in px: not known yet. Point at test 10 once and it is worked out from that region.'
  const said = s.said && s.said.pane === LAB_ID ? s.said.text : null
  const line = (n: string, what: string) => <Text>{`${n}.  ${what}`}</Text>
  const answer = (k: (typeof LAB_ASKED)[number]) => (
    <Box flexDirection="row" columnGap={1}>
      <Button key={`lab-${k}-yes`} onPress={() => void answerLab($, k, true)}>{`${k} works`}</Button>
      <Button key={`lab-${k}-no`} onPress={() => void answerLab($, k, false)}>{`${k} does not`}</Button>
    </Box>
  )
  return (
    <Box flexDirection="column" gap={1}>
      <Text>Take one screenshot of this pane. Then point at 1, 3, 4, 9, 10 and 10b, click in 9, 10 and 10b, and press what you saw. Tests 11 to 13 run in the band: start them near the bottom.</Text>

      <Box flexDirection="column">
        {line('1', 'An interactive picture. Point at the grey square: "Hover works" shows beside it.')}
        <Svg source={hoverSvg()} alt="Test 1: a grey square with a tooltip on hover" width={200} height={40} isInteractive />
      </Box>

      <Box flexDirection="column">
        {line('2', 'A picture twice as wide as its box. Both words, squeezed: it shrinks. LEFT only: it cuts.')}
        <Box width={20} borderStyle="single">
          <Svg source={wideSvg()} alt="Test 2: LEFT and RIGHT, twice as wide as its box" width={300} height={40} isInteractive />
        </Box>
      </Box>

      <Box flexDirection="column">
        {line('3', 'A hover scope. Point at the box: a green line shows inside it.')}
        <Box key="lab-scope-3" flexDirection="column" borderStyle="round" paddingX={1}>
          <Text>Point here (3).</Text>
          <Box display="none" hover={{ display: 'flex' }}>
            <Text color="success">Card 3 shows.</Text>
          </Box>
        </Box>
      </Box>

      <Box flexDirection="column">
        {line('4', 'A placed card. Point at the box: a dark tooltip shows over the line above it.')}
        <Box key="lab-scope-4" borderStyle="round" paddingX={1}>
          <Text>Point here (4).</Text>
          <Box position="absolute" top={-2} left={2} display="none" hover={{ display: 'flex' }}>
            <Svg source={tipSvg()} alt="Test 4: a small tooltip" width={120} height={24} />
          </Box>
        </Box>
      </Box>

      <Box flexDirection="column">
        {line('5', 'Four tiles in a row with no gap. 5a pictures, 5b frames. Do they touch, or is there a line between?')}
        <Box flexDirection="row" gap={0}>
          <Svg source={tileSvg(0)} alt="Test 5a: tile 1" width={40} height={40} />
          <Svg source={tileSvg(1)} alt="Test 5a: tile 2" width={40} height={40} />
          <Svg source={tileSvg(2)} alt="Test 5a: tile 3" width={40} height={40} />
          <Svg source={tileSvg(3)} alt="Test 5a: tile 4" width={40} height={40} />
        </Box>
        <Box flexDirection="row" gap={0}>
          <Svg source={tileSvg(0)} alt="Test 5b: tile 1" width={40} height={40} isInteractive />
          <Svg source={tileSvg(1)} alt="Test 5b: tile 2" width={40} height={40} isInteractive />
          <Svg source={tileSvg(2)} alt="Test 5b: tile 3" width={40} height={40} isInteractive />
          <Svg source={tileSvg(3)} alt="Test 5b: tile 4" width={40} height={40} isInteractive />
        </Box>
      </Box>

      <Box flexDirection="column">
        {line('6', 'A PNG inside a picture: a green and black checker. 6a picture, 6b frame.')}
        <Box flexDirection="row" columnGap={1}>
          <Svg source={imageSvg()} alt="Test 6a: a checker picture" width={120} height={40} />
          <Svg source={imageSvg()} alt="Test 6b: a checker picture in a frame" width={120} height={40} isInteractive />
        </Box>
      </Box>

      <Box flexDirection="column">
        {line('7', 'The app\'s buttons, each drawn its own way. A press says which one it was.')}
        <Box flexDirection="row" columnGap={1}>
          <Button key="lab-7-default" onPress={() => void pressed($, 'Default')}>Default</Button>
          <Button key="lab-7-primary" variant="primary" onPress={() => void pressed($, 'Primary')}>Primary</Button>
          <Button key="lab-7-plain" plain onPress={() => void pressed($, 'Plain')}>Plain</Button>
          <Button key="lab-7-dim" dimColor onPress={() => void pressed($, 'Dim')}>Dim</Button>
          <Button key="lab-7-hotkey" hotkey="k" onPress={() => void pressed($, 'With hotkey k')}>With hotkey k</Button>
        </Box>
        <Box flexDirection="row" columnGap={1}>
          <Box borderStyle="round" backgroundColor="#202020" paddingX={1}>
            <Button key="lab-7-boxed" onPress={() => void pressed($, 'In a box')}>In a box</Button>
          </Box>
          <Box width={40}>
            <Button key="lab-7-wide" onPress={() => void pressed($, 'In a box 40 wide')}>In a box 40 wide</Button>
          </Box>
        </Box>
      </Box>

      <Box flexDirection="column">
        {line('8', 'The picture\'s own light or dark mode: 8a picture, 8b frame. It should say the app\'s mode.')}
        <Box flexDirection="row" columnGap={1}>
          <Svg source={modeSvg()} alt="Test 8a: Dark or Light" width={120} height={30} />
          <Svg source={modeSvg()} alt="Test 8b: Dark or Light in a frame" width={120} height={30} isInteractive />
        </Box>
      </Box>

      <Box flexDirection="column">
        {line('9', 'A pointer region in a frame. Point, move and click in it: its lines change with every move and click. Its last line says its size in cells.')}
        {refused('9') ?? (
          <Box borderStyle="single" width={42}>
            <Client key="lab-9" module="./lab-pointer.tsx" width={40} height={3} />
          </Box>
        )}
        <Text key="lab-cell" dimColor>{cell}</Text>
      </Box>

      <Box flexDirection="column">
        {line('10', 'Four slots with a see-through region over them, as on the band. Point at a slot: it lights up and its name shows.')}
        {refused('10') ?? (
          <Box flexDirection="row">
            <Box position="relative">
              <Svg source={slotsSvg(lp.at10)} alt="Test 10: four slots under a pointer region" width={SLOTS_W} height={SLOTS_H} />
              <Box position="absolute" top={0} left={0} right={0} bottom={0}>
                <Client key="lab-10" module="../sites/pointer.tsx" props={{ zones: LAB_ZONES_OVER }} width="100%" height="100%" />
              </Box>
            </Box>
          </Box>
        )}
        {got('10')}
        <Text>Click the picture, then type in the prompt: do your letters arrive in the prompt?</Text>
        <Box flexDirection="row" columnGap={1}>
          <Button key="lab-type-yes" onPress={() => void answerLab($, 'type', true)}>Yes, I can type</Button>
          <Button key="lab-type-no" onPress={() => void answerLab($, 'type', false)}>No, typing is stuck (Esc frees it)</Button>
        </Box>
      </Box>

      <Box flexDirection="column">
        {line('10b', 'The same slots with the region beside them, in a frame. Point at its four quarters: the slots light up one by one.')}
        <Box flexDirection="row" columnGap={1} alignItems="center">
          <Svg source={slotsSvg(lp.at10b)} alt="Test 10b: four slots, the pointer region beside them" width={SLOTS_W} height={SLOTS_H} />
          {refused('10b') ?? (
            <Box borderStyle="single" width={22}>
              <Client key="lab-10b" module="../sites/pointer.tsx" props={{ zones: LAB_ZONES_BESIDE }} width={20} height={2} />
            </Box>
          )}
        </Box>
        {got('10b')}
      </Box>

      <Box flexDirection="column" gap={1}>
        <Text bold>{`Tests 11 to 13, in the band (${band.state})`}</Text>
        <Text dimColor>They take the band's place until you press Stop (or 15 minutes after your last click there).</Text>
        <Box flexDirection="row" columnGap={1}>
          <Button key="lab-band-start" variant="primary" onPress={() => void labBandButton($, true)}>Start 11 to 13 in the band</Button>
          <Button key="lab-band-stop" onPress={() => void labBandButton($, false)}>Stop them</Button>
        </Box>
        <Box flexDirection="column">
          {line('11', 'In the band: 9 slots and a 7 x 5 grid, each square one game block. Point at every square in turn and click it: it lights up, and a click marks it green.')}
          <Text key="lab-found-11" dimColor>{`Found: ${band.f11}`}</Text>
        </Box>
        <Box flexDirection="column">
          {line('12', 'In the band: click "12 Open a pane". A small pane opens, or the app holds it back at your window\'s width.')}
          <Text key="lab-found-12" dimColor>{`Found: ${band.f12}`}</Text>
        </Box>
        <Box flexDirection="column">
          {line('13', 'In the band: click "13 Tall band". The band turns 14 rows tall for 20 s, then comes back: click what you saw (All 14, Scrolls, Cut or None).')}
          <Text key="lab-found-13" dimColor>{`Found: ${band.f13}`}</Text>
        </Box>
      </Box>

      <Box flexDirection="column">
        {line('14', 'A black box per message (Options > Video Settings > Chat look: Black boxes). Press Try: each message and each tool row in this chat sits on its own black box at half strength, the world clear between them.')}
        <Box flexDirection="row" columnGap={1}>
          <Button key="lab-14-try" variant="primary" onPress={() => void labBoxes($, true)}>Try the black boxes</Button>
          <Button key="lab-14-back" onPress={() => void labBoxes($, false)}>Back to the look before</Button>
        </Box>
        <Box flexDirection="row" columnGap={1}>
          <Button key="lab-14-yes" onPress={() => void answerLab($, LAB_BOXES, true)}>14 works: a black box per message</Button>
          <Button key="lab-14-no" onPress={() => void answerLab($, LAB_BOXES, false)}>14 does not</Button>
        </Box>
        <Text key="lab-found-14" dimColor>{`Test 14 so far: ${answerWords(LAB_BOXES, a[LAB_BOXES])}${messageBoxesRefused() ? `; your app refused them (${messageBoxesRefused()})` : ''}`}</Text>
      </Box>

      <Box flexDirection="column">
        {line('15', 'The menu over the whole window without the Windows program (as on macOS and Linux). Press it: the Game Menu should cover the chat, and Esc should close it.')}
        <Box flexDirection="row" columnGap={1}>
          <Button key="lab-15-full" variant="primary" onPress={() => void openWhole($)}>Open the Game Menu over the window</Button>
        </Box>
      </Box>

      <Box flexDirection="column" gap={1}>
        <Text bold>Hover and click on the band</Text>
        <Box flexDirection="row" columnGap={1}>
          <Button key="lab-pointer-on" onPress={() => void labPointer($, true)}>Turn hover and click on for the band</Button>
          <Button key="lab-pointer-off" onPress={() => void labPointer($, false)}>Turn it off</Button>
        </Box>
      </Box>

      <Box flexDirection="column" gap={1}>
        <Text bold>Your answers</Text>
        {answer('1')}
        {answer('3')}
        {answer('4')}
        {answer('9')}
        {answer('10')}
        {answer('10b')}
        <Text key="lab-answers">{`So far: ${labSummary(a)}`}</Text>
        {said ? <Text key="lab-said" dimColor>{said}</Text> : null}
        <Box flexDirection="row">
          <Button key="lab-close" onPress={() => void closePane($, LAB_ID)}>Close</Button>
        </Box>
      </Box>
    </Box>
  )
}
