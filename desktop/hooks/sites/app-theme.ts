// The app's look: the ONE caller of $.theme.set. It always sends the whole theme in one call (the colours from
// look/theme.js THEME through makeColors, and the backdrop scene with its glass: the Veil's opacity, the Chat look's tint
// and blur), at session.start on desktop and when Chat look, Colours,
// Behind the chat or Veil changes; "Colours: App's own" and "Behind the chat: OFF" leave those parts out.
// /hb off takes the look away (its one theme clear) and /hb on puts it back. Never throws.
import type { EngineInterface } from 'claude-code'

import { isOff, readOptions } from '../deps.ts'
import type { Options } from '../options.ts'
import { NO_LOOK, themeArgs, themeColors } from './theme-args.ts'
import type { ThemeSetArgs } from './theme-args.ts'

export { glassOf, NO_LOOK, SCENES, themeArgs, themeColors } from './theme-args.ts'

// ---------- what stands ----------
/** True once a desktop surface started or attached: the look is sent only to one. */
let desktop = false
/** The key of the theme of ours that stands (what was last sent), or null when none does. */
let sent: string | null = null
/** Whether the app took the last set (false: it refused, and the next start or attach sends it again). */
let stood = false
/** Every call made, in order: what a set sent, or a clear. Each also goes to the debug log as one line (themeLine),
 *  which is how the plugin tests see them: the test kit's engine has no $.theme to hook. */
export type ThemeCall = { kind: 'set'; args: ThemeSetArgs } | { kind: 'clear' }
let calls: ThemeCall[] = []
/** the app refused the message boxes (a build that does not take `style` refuses the whole set, so
 *  it was set again without them): why, for /hb status all and the lab's test 14; null when it took them or none were sent. */
let boxesRefused: string | null = null
export const messageBoxesRefused = (): string | null => boxesRefused
/** The app's answer to the last set or clear ($.theme.set returns { isDrawn, ... } and, when not drawn, why), as one
 *  line for /hb status all; null before any call. */
let answer: string | null = null
export const themeAnswer = (): string | null => answer
/** Words for an answer: "drawn", or "not drawn: <why>" with whatever the app says. Pure. */
export function answerLine(r: unknown): string {
  const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>
  if (o.isDrawn === true) return 'drawn'
  const rest = Object.entries(o).filter(([k]) => k !== 'isDrawn' && k !== 'requestId').map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
  return `not drawn${rest.length ? ': ' + rest.join(', ') : ''}`
}
let queue: Promise<void> = Promise.resolve()

/** The calls made so far (the last 50), and whether a look of ours stands. */
export const themeCalls = (): readonly ThemeCall[] => calls
export const themeStands = (): boolean => sent !== null
/** A reload or a test starts clean. */
export function resetTheme(): void {
  desktop = false
  sent = null
  stood = false
  calls = []
  answer = null
  boxesRefused = null
  queue = Promise.resolve()
}
/** One line for the debug log: "theme set: colours grey, behind chat hb-world, veil 50% tint #000000 blur 0", "theme
 *  set: colours game, behind chat hb-dirt, veil 100% blur 16" or "theme clear". Pure. */
export function themeLine(c: ThemeCall): string {
  if (c.kind === 'clear') return 'theme clear'
  const b = c.args.backdrop as { scene?: string; color?: string; glass?: { opacity?: number; tint?: string; blur?: number } } | undefined
  const behind = b?.scene ?? (b?.color ? `the app's ${b.color}` : 'none')
  const g = b?.glass
  const veil = g?.opacity === undefined ? '' : `, veil ${Math.round(g.opacity * 100)}%${g.tint ? ` tint ${g.tint}` : ''}${g.blur === undefined ? '' : ` blur ${g.blur}`}`
  const colours = !c.args.colors ? 'app' : c.args.colors === themeColors('grey').colors ? 'grey' : 'game'
  // (the Chat look's box behind each message and tool row)
  const boxes = c.args.style ? `, message boxes ${c.args.style.UserMessage.backgroundColor}` : ''
  return `theme set: colours ${colours}, behind chat ${behind}${veil}${boxes}`
}
function noteCall($: EngineInterface, c: ThemeCall): void {
  calls.push(c)
  if (calls.length > 50) calls.shift()
  try {
    $.ui.log(`hungerbar: ${themeLine(c)}`, { to: 'debug' })
  } catch {
    // the line is kept in themeCalls
  }
}
export function onDesktop(): void {
  desktop = true
}
export const isDesktop = (): boolean => desktop

/** /hb theme: forgets what was sent and sends the whole theme again now; the app's answer, as a line. */
export async function resendTheme($: EngineInterface): Promise<string> {
  sent = null
  stood = false
  await syncTheme($, undefined, true)
  return answer ?? (desktop ? 'theme: nothing to send (Colours: App\'s own and Behind chat: OFF)' : 'theme: not on the desktop app')
}
/** Sends the whole theme when it differs from what stands; with Hungerbar off, takes ours away. `given`: the options
 *  to use in place of the atom's (at the start, read from the store before the atom has them). Calls queue one after
 *  another, so two changes never cross. Never throws. */
export function syncTheme($: EngineInterface, given?: Options, retry = false): Promise<void> {
  queue = queue.then(() => syncOnce($, given, retry)).catch(() => undefined)
  return queue
}

async function syncOnce($: EngineInterface, given?: Options, retry = false): Promise<void> {
  if (!desktop) return
  if (await isOff($)) {
    await themeOff($)
    return
  }
  const args = themeArgs(given ?? (await readOptions($)))
  const key = args ? JSON.stringify(args) : 'none'
  if (key === sent && (stood || !retry)) return
  // both parts left out and nothing of ours stands: there is nothing to send
  if (!args && sent === null) return
  // what was asked for is kept, and whether the app took it: a set it refused (while it loads, say) is sent again when a
  // desktop surface starts or attaches (retry), never on every write of the options, so a session is not left without the look
  sent = key
  stood = false
  noteCall($, { kind: 'set', args: args ?? NO_LOOK })
  let r: unknown
  let sentArgs: ThemeSetArgs = args ?? NO_LOOK
  try {
    r = await $.theme.set(sentArgs)
    if (sentArgs.style) boxesRefused = null
  } catch (err) {
    r = { isDrawn: false, error: String(err instanceof Error ? err.message : err) }
    // (a build that does not take `style` refuses the whole set: the look is set again without the
    // message boxes, and why is kept for /hb status all and the lab)
    if (sentArgs.style) {
      boxesRefused = String(err instanceof Error ? err.message : err).slice(0, 200) || 'no reason given'
      const { style: _s, ...rest } = sentArgs
      sentArgs = rest
      noteCall($, { kind: 'set', args: sentArgs })
      try {
        r = await $.theme.set(sentArgs)
      } catch (err2) {
        r = { isDrawn: false, error: String(err2 instanceof Error ? err2.message : err2) }
      }
    }
  }
  answer = `${themeLine({ kind: 'set', args: sentArgs })}: ${answerLine(r)}${boxesRefused && args?.style ? ` (the message boxes were refused: ${boxesRefused})` : ''}`
  // the app's answer says whether the look stands: a set it refused is sent again on the next start or attach
  stood = !!(r && typeof r === 'object' && (r as { isDrawn?: unknown }).isDrawn === true)
}

/** /hb off: the person asked for Hungerbar to go, so its look goes too (its one theme clear, and only when a look
 *  of ours stands: a clear takes whatever theme stands, and another plugin's is not ours to take). */
async function themeOff($: EngineInterface): Promise<void> {
  if (sent === null) return
  sent = null
  stood = false
  noteCall($, { kind: 'clear' })
  answer = `theme clear: ${answerLine(await $.theme.clear().catch((err: unknown) => ({ error: String(err) })))}`
}
