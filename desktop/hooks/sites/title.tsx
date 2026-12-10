// New Year's title: the game's /title, big numbers in the middle of the screen in front of the chat. The last ten seconds
// before midnight, one number a second, then "Happy New Year!" with the year under it (look/newyear.js titlesOf: the
// words, the game's colours and times).
//
// Where it is drawn: a cell beside the prompt (the app's BesidePrompt site) that is 0 wide, so it takes no room, with one
// Box in it that floats over the conversation. The app's own words for that site: such a Box moves nothing, never has the
// keys, and its blank parts pass the pointer on. The band cannot do it (a Box outside the band is cut off, and a taller
// band pushes the conversation up), and a pane or a dialog takes room or the keys.
//
// How it is drawn: that site takes only Box and Text, no picture, so each run of the letters' pixels is a Box with a
// background (sites/title-box.ts): the game's own font when it is imported, ours otherwise. Their sizes are shares of the
// whole (flexGrow), so only the whole one lies on the app's cells and the letters keep their shape.
//
// When it is drawn: a timer writes the "title" atom at each number; the cell reads it, so only the cell is drawn again, not
// the band nor the world. What it shows is always worked out from the clock, so a late timer on a busy PC skips a number and
// never runs behind. On every other day this file does nothing but a comparison.
import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, RenderElement, RenderViewport } from 'claude-code'

import type { HbDemo, HudView } from '../../types'
import { applyDemo, demoView } from '../demo.ts'
import { allHeld, clockDue, heldClock, heldPeek, heldRead } from '../held.ts'
import { outScreen } from '../look/hud.js'
import { HAPPY, TITLE_FROM, titleAt, titleNear, titleNextAt } from '../look/newyear.js'
import { defaultsFrom, newYearOf } from '../options.ts'
import type { Options } from '../options.ts'
import { COLUMN0, VIEWPORT0 } from './backdrop.ts'
import { titlePlace, titleRows, wide } from './title-box.ts'
import type { TitleRoom } from './title-box.ts'

// The atoms this file reads (keys and shape tags equal to state.ts's).
const OPT0: Options = defaultsFrom()
const hudA = atom({ plugin: 'hungerbar', key: 'hud' } as const, null, { shape: 'hud-4' })
const demoA = atom({ plugin: 'hungerbar', key: 'demo' } as const, null, { shape: 'demo-2' })
const offA = atom({ plugin: 'hungerbar', key: 'off' } as const, false)
const optionsA = atom({ plugin: 'hungerbar', key: 'options' } as const, OPT0, { shape: 'options-9' })
/** The moment (epoch ms) the title last changed: written by the timer, read by the cell. */
const titleA = atom({ plugin: 'hungerbar', key: 'title' } as const, 0)

// ---------- what the band asks and tells ----------
let column: number | null = null
let room: TitleRoom | null = null
let ready = false
/** The chat column's width in cells, as the band saw it: the title is centred on it. */
export function noteTitleColumn(cells: number): void {
  column = cells
}
/** Has the app given this site, with room for the title? The action bar then leaves the last ten seconds to it. */
export const titleReady = (): boolean => ready
/** /hb status all: whether the title can be drawn in front of the chat here. */
export function titleWords(): string {
  if (!room) return 'New Year\'s big numbers: this app has not given the place beside the prompt yet (the action bar counts instead)'
  return `New Year's big numbers: ${ready ? 'ready' : 'no room, the action bar counts instead'} (${room.floatColumns} x ${room.floatRows} cells over the prompt, the window ${room.rows} rows)`
}

// ---------- its timer ----------
let timer: { at: number; cancel: () => void } | null = null
/** The midnight the cell last read the atom for: only then does a write of it draw the cell again. */
let watching: number | null = null
function arm($: EngineInterface, T: number, now: number, still: boolean): void {
  const at = titleNextAt(T, now, still)
  if (at === null || (timer && timer.at > now && timer.at <= at)) return
  timer?.cancel()
  timer = null
  const t = $.clock.after(Math.max(1, at - now), () => void fire($, T, at, still))
  timer = { at, cancel: () => t.cancel() }
}
async function fire($: EngineInterface, T: number, at: number, still: boolean): Promise<void> {
  timer = null
  try {
    // (the next one first, so one slow write never holds the count up)
    arm($, T, Math.max(at, await $.clock.now()), still)
    if (watching === T) await update($, titleA, () => at)
    else $.ui.invalidate('ui.render')
  } catch {
    // the next number draws it
  }
}
/** The midnight the title is about now: a New Year demo's own, else his own New Year's while Special days is ON. */
function midnight(o: Options, demo: HbDemo | null, now: number): number | null {
  const own = demo ? (demoView(demo)?.world as { newYear?: number } | undefined)?.newYear : undefined
  return typeof own === 'number' ? own : o.worldSeasons ? newYearOf(now) : null
}
/** From the refresh: starts the timer in the title's last minute when no drawing of the cell has (memory only but for the
 *  clock). Never throws. */
export async function titleAhead($: EngineInterface): Promise<void> {
  try {
    if (!ready || timer || heldPeek(offA)?.v) return
    const now = await $.clock.now(), o = { ...OPT0, ...(heldPeek(optionsA)?.v ?? {}) }
    const T = midnight(o, heldPeek(demoA)?.v ?? null, now)
    if (T !== null && titleNear(T, now)) arm($, T, now, o.motion === 'still')
  } catch {
    // the next refresh asks again
  }
}

// ---------- the cell ----------
export type TitleProps = { floatRows: number; floatColumns: number }
const num = (v: unknown, or: number): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : or)
/** The cell beside the prompt on the desktop, or null to leave it to the engine (every day but the last minute before New
 *  Year and its first seconds; /hb off; the HUD hidden, as the game's F1 hides its title; Special days OFF; the death screen
 *  and the ban). */
export async function titleSite($: EngineInterface, props: TitleProps, viewport: RenderViewport | undefined, ui: Elements['desktop']): Promise<RenderElement | null> {
  const asked = [
    heldClock(clockDue() ? $.clock.now() : null), heldRead(offA, () => read($, offA)), heldRead(optionsA, () => read($, optionsA)), heldRead(demoA, () => read($, demoA)), heldRead(hudA, () => read($, hudA)),
  ] as const
  const [now, off, o0, demo, view] = (allHeld(asked) ? asked : await Promise.all(asked)) as [number, boolean, Options, HbDemo | null, HudView | null]
  const o = { ...OPT0, ...o0 }
  const T = off || o.hidden ? null : midnight(o, demo, now), near = T !== null && titleNear(T, now)
  room = { floatRows: num(props.floatRows, 0), floatColumns: num(props.floatColumns, 0), rows: num(viewport?.rows, VIEWPORT0.rows), column: column ?? COLUMN0 }
  const was = ready
  ready = [String(TITLE_FROM), HAPPY].every((t) => titlePlace(wide(t), room!) !== null)
  // (the action bar's lines change with it: the band is drawn again when that matters)
  if (near && was !== ready) void Promise.resolve().then(() => $.ui.invalidate('ui.render')).catch(() => undefined)
  if (T === null || !near || !ready) {
    watching = null
    return null
  }
  const still = o.motion === 'still'
  await read($, titleA)
  watching = T
  arm($, T, now, still)
  const { Box } = ui
  const t = outScreen(view ? applyDemo(view, demo) : null, { show: { deathScreen: o.showDeathScreen } }) ? null : titleAt(T, now, still)
  const at = t && titlePlace(wide(t.text), room)
  if (!t || !at) return <Box width={0} height={0} />
  return (
    <Box width={0} height={0}>
      <Box key="hb-title" position="absolute" anchor="above" bottom={at.bottom} right={at.right} width={at.cols} height={at.rows} flexDirection="column" alignItems="stretch">
        {titleRows(t).map((row) => (
          <Box flexDirection="row" alignItems="stretch" flexGrow={row.h}>
            {row.runs.map((r) => (r.color === null ? <Box flexGrow={r.n} /> : <Box flexGrow={r.n} backgroundColor={r.color} />))}
          </Box>
        ))}
      </Box>
    </Box>
  )
}
