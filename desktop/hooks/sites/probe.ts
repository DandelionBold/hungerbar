// /hb probe: what only the real app can show. A small labelled test strip takes the band's place and asks, one check
// at a time, with the app's own buttons, what the person sees:
//   1 Picture   a PNG as a data URI inside the picture (a made-up checkered square, made here in code). Yes: pack
//               sprites are drawn as images (look/kit.js useImages): exact, and far under the size cap.
//   2 Mode      prefers-color-scheme inside the picture: the box says Dark or Light by the picture's own CSS.
//   3 Hover     a tooltip on hover inside the band.
//   4 Tool row  a small picture before a tool row in the chat (the ToolUse hook draws one on every row while this
//               check is asked). Yes: "Tool icons" can be turned on in Options > Chat Settings.
// The answers go to $.store "probe-v1" ({ v: 1, at, answers }) and stay; a check never asked stays unknown (null).
// Nothing here sends, spends or changes the model. Never throws into a turn.

import * as K from '../look/kit.js'
import { pngDataUri } from './png.ts'

/** What the probe needs of the engine's `$` (written by shape, so the node tests need no engine types). */
export type ProbeHost = {
  store: { get: (key: string) => Promise<unknown>; set: (key: string, value: unknown) => Promise<unknown> }
  clock: { now: () => Promise<number> }
  ui: { invalidate: (event: 'ui.render') => void }
}

export const PROBE_KEY = 'probe-v1'
export type ProbeCheck = 'dataUri' | 'colorScheme' | 'hover' | 'toolRow'
export type ProbeAnswers = Record<ProbeCheck, boolean | null>
export type ProbeRecord = { v: 1; at: number; answers: ProbeAnswers }
export const NO_ANSWERS: ProbeAnswers = { dataUri: null, colorScheme: null, hover: null, toolRow: null }

/** The checks in the order they are asked, each with its question and the words on its buttons. */
export const CHECKS: readonly { key: ProbeCheck; ask: string; skip?: string }[] = [
  { key: 'dataUri', ask: 'Box 1 should show a small green and black checkered square. Do you see it?' },
  { key: 'colorScheme', ask: 'Box 2 says Dark or Light. Does it say the mode the app is in right now?' },
  { key: 'hover', ask: 'Point at box 3. Does a small tooltip saying "Hover works" show?' },
  { key: 'toolRow', ask: 'Look at a tool row in the chat (a Read or Bash line). Is there a small checkered square before it?', skip: 'No tool row to look at' },
]

// ---------- what is known and what is asked ----------
let answers: ProbeAnswers = { ...NO_ANSWERS }
/** null: the probe is not running; 0..3: the check asked; CHECKS.length: the summary. */
let step: number | null = null
let loaded = false

export const probeAnswers = (): ProbeAnswers => ({ ...answers })
export const probeStep = (): number | null => step
/** The facts the Options pages need (OPTION_NEEDS probeToolRow): Tool icons can be chosen only after a yes. */
export const probeFacts = (): { probeToolRow: boolean } => ({ probeToolRow: answers.toolRow === true })
/** The checks' state while it is asked: the ToolUse hook draws the test picture on every row during check 4. */
export const askingToolRow = (): boolean => step !== null && CHECKS[step]?.key === 'toolRow'

/** A reload or a test starts clean. */
export function resetProbe(): void {
  answers = { ...NO_ANSWERS }
  step = null
  loaded = false
  K.useImages(null)
  K.useLightRules(false)
}

/** Reads a stored record (anything else: no answers). Pure. */
export function parseProbe(raw: unknown): ProbeAnswers {
  const r = raw as Partial<ProbeRecord> | null | undefined
  const a = r && r.v === 1 && r.answers && typeof r.answers === 'object' ? r.answers : null
  const out: ProbeAnswers = { ...NO_ANSWERS }
  if (a) for (const k of Object.keys(NO_ANSWERS) as ProbeCheck[]) out[k] = typeof a[k] === 'boolean' ? a[k] : null
  return out
}

/** The kit draws pack sprites as images only after a yes to check 1, and a picture carries light-mode rules (look/theme.js
 *  LIGHT_LOOK) only after a yes to check 2. */
function applyAnswers(): void {
  K.useImages(answers.dataUri === true ? pngDataUri : null)
  K.useLightRules(answers.colorScheme === true)
}

/** Reads probe-v1 once a session (and after a reload), then switches the image path. Never throws. */
export async function loadProbe($: ProbeHost): Promise<ProbeAnswers> {
  if (loaded) return probeAnswers()
  try {
    answers = parseProbe(await $.store.get(PROBE_KEY))
    loaded = true
  } catch {
    // no answers: every feature that needs one stays off
  }
  applyAnswers()
  return probeAnswers()
}

async function saveProbe($: ProbeHost): Promise<void> {
  try {
    const rec: ProbeRecord = { v: 1, at: await $.clock.now(), answers: probeAnswers() }
    await $.store.set(PROBE_KEY, rec)
  } catch {
    // kept for this session; asked again next time
  }
}

function redraw($: ProbeHost): void {
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // the next real event draws it
  }
}

/** Starts the checks from the first (no `$`: the command, then a redraw). */
export function beginProbe(): void {
  step = 0
}

/** /hb probe: the strip goes up in the band. The words the command answers. */
export async function probeCommand($: ProbeHost): Promise<string> {
  await loadProbe($)
  beginProbe()
  redraw($)
  return 'The probe is in the band above the prompt: answer each check with the buttons there. Nothing is sent.'
}

/** A button's answer to the check asked: saved at once, then the next check (or the summary). */
export async function answerProbe($: ProbeHost, value: boolean | null): Promise<void> {
  if (step === null || step >= CHECKS.length) return
  const c = CHECKS[step]!
  answers = { ...answers, [c.key]: value }
  step++
  await saveProbe($)
  if (c.key === 'dataUri' || c.key === 'colorScheme') applyAnswers()
  redraw($)
}

/** Stop or Done: the band goes back to the HUD; what was answered is kept. */
export async function stopProbe($: ProbeHost): Promise<void> {
  if (step === null) return
  step = null
  redraw($)
}

// ---------- the pictures ----------
/** The made-up test image: an 8x8 green and black checker of 2x2 squares, as RGBA, made here. */
export function checkerRgba(): Uint8Array {
  const px = new Uint8Array(8 * 8 * 4)
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const on = ((x >> 1) + (y >> 1)) % 2 === 0
      px.set(on ? [0x55, 0xff, 0x55, 0xff] : [0x10, 0x10, 0x10, 0xff], (y * 8 + x) * 4)
    }
  }
  return px
}

/** The same checker drawn as rectangles (no data URI): the tool row's test picture, 16 x 16. */
export function rowTestSvg(): string {
  let r = ''
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2 === 0) r += `<rect x="${x * 4}" y="${y * 4}" width="4" height="4" fill="#55FF55"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" shape-rendering="crispEdges"><rect width="16" height="16" fill="#101010"/>${r}</svg>`
}

export const STRIP = { w: 190, h: 44, scale: 2 } as const

/** The test strip: three labelled boxes on the menu background. */
export function probeStrip(): { source: string; w: number; h: number; alt: string } {
  const d = new K.Defs('hbp')
  const { w: W, h: H } = STRIP
  let s = K.menuBackground(d, 0, 0, W, H)
  const box = (i: number) => 6 + i * 62
  const frame = (x: number) => `<rect x="${x}" y="14" width="54" height="26" fill="#000" fill-opacity=".6"/><rect x="${x}" y="14" width="54" height="1" fill="#555"/><rect x="${x}" y="39" width="54" height="1" fill="#C6C6C6" fill-opacity=".4"/>`
  ;['1 Picture', '2 Mode', '3 Hover'].forEach((label, i) => {
    s += frame(box(i)) + K.text(label, box(i) + 27, 3, { defs: d, align: 'center' })
  })
  // 1: the made-up PNG as a data URI, 8 px drawn at 16
  s += `<image x="${box(0) + 19}" y="19" width="16" height="16" href="${pngDataUri(8, 8, checkerRgba())}" style="image-rendering:pixelated"/>`
  // 2: the picture's own prefers-color-scheme says Dark or Light; "?" when it says neither
  s += `<g class="hbp-q">${K.text('?', box(1) + 27, 23, { defs: d, align: 'center', color: K.C.gray })}</g>`
  s += `<g class="hbp-d">${K.text('Dark', box(1) + 27, 23, { defs: d, align: 'center', color: K.C.yellow })}</g>`
  s += `<g class="hbp-l">${K.text('Light', box(1) + 27, 23, { defs: d, align: 'center', color: K.C.yellow })}</g>`
  // 3: a target with a hover tooltip
  const tip = K.tooltip(d, 0, 0, [{ t: 'Hover works', color: K.C.white }])
  const tx = Math.max(0, Math.min(W - tip.w, box(2) + 27 - Math.floor(tip.w / 2)))
  s += `<g class="hbp-hot"><rect x="${box(2) + 19}" y="19" width="16" height="16" fill="#8B8B8B"/><rect x="${box(2) + 21}" y="21" width="12" height="12" fill="#C6C6C6"/><g class="hbp-tip" transform="translate(${tx} 0)">${tip.svg}</g></g>`
  d.style('.hbp-d,.hbp-l,.hbp-tip{display:none}.hbp-hot:hover .hbp-tip{display:inline}@media (prefers-color-scheme:dark){.hbp-d{display:inline}.hbp-q{display:none}}@media (prefers-color-scheme:light){.hbp-l{display:inline}.hbp-q{display:none}}')
  const alt = 'Hungerbar probe: box 1 a small checkered picture, box 2 the app\'s mode, box 3 a tooltip on hover'
  const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * STRIP.scale}" height="${H * STRIP.scale}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" role="img" aria-label="${K.esc(alt)}">${String(d)}${s}</svg>`
  return { source, w: W * STRIP.scale, h: H * STRIP.scale, alt }
}

const word = (v: boolean | null) => (v === true ? 'yes' : v === false ? 'no' : 'not checked')

/** The summary after the last check, in plain words. */
export function probeSummary(a: ProbeAnswers = answers): string {
  return [
    `Pictures inside the band: ${word(a.dataUri)}${a.dataUri ? ' (the game\'s pictures are now drawn as images)' : ''}.`,
    `The band follows the app's mode: ${word(a.colorScheme)}.`,
    `Hover tooltips: ${word(a.hover)}.`,
    `Pictures in tool rows: ${word(a.toolRow)}${a.toolRow ? ' (Tool icons can now be turned on in Options, Chat Settings)' : ''}.`,
  ].join(' ')
}
