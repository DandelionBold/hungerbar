// The whole theme for a set of options: pure, so the node tests read it (app-theme.ts sends it).
import { makeColors } from '../look/make-colors.js'
import { chatLookOf, THEME, THEME_GREY } from '../look/theme.js'
import { MADE } from './theme-made.ts'
import type { Options } from '../options.ts'

// The theme's shapes, written out here (so the node tests need no engine types); each fits the engine's ThemeSetArgs.
/** The colours makeColors makes (the engine's ThemeColors). */
export type ThemeColors = ReturnType<typeof makeColors>['theme']
/** The glass of the app's panels over the backdrop (the engine's ThemeBackdropGlass): the Veil is its opacity, the Chat
 *  look its tint (left out: the app's own panel colour) and its blur. */
export type ThemeGlass = { tint?: string; opacity: number; blur: number }
/** What app-theme.ts sends: the colours and the scene with its glass, or the app's own page colour alone. The person's
 *  own mode always stands: the mod never holds the app light or dark. */
export type ThemeSetArgs = {
  colors?: ThemeColors
  backdrop?: { scene: string; glass: ThemeGlass } | { color: 'surface-0' }
  /** The Chat look's box behind each message and each tool row (the engine's ThemeStyle). */
  style?: MessageBoxes
}
/** The black boxes' rules (the engine's ThemeStyle: UserMessage, AssistantMessage, ToolUse, each a backgroundColor). */
export type MessageBoxes = { UserMessage: { backgroundColor: `rgb${string}` }; AssistantMessage: { backgroundColor: `rgb${string}` }; ToolUse: { backgroundColor: `rgb${string}` } }
/** The rules for a box colour: the person's messages, each run of Claude's reply (no box until a rule gives it one) and
 *  each tool row, the same box. Pure. */
export function messageBoxes(color: `rgb${string}`): MessageBoxes {
  return { UserMessage: { backgroundColor: color }, AssistantMessage: { backgroundColor: color }, ToolUse: { backgroundColor: color } }
}

/** The backdrop scenes, by option value: what the Backdrop hook is asked to draw (e.props.scene). */
export const SCENES = { dirt: 'hb-dirt', world: 'hb-world' } as const

/** When both parts are left out but a look of ours stands, this replaces it: the app's own page colour, nothing else. */
export const NO_LOOK: ThemeSetArgs = { backdrop: { color: 'surface-0' } }

/** The ground the game's colours sit on: Colours: Minecraft is the dirt brown, Colours: Grey a neutral grey. */
export type Tint = 'dirt' | 'grey'
/** The makeColors result per tint, made once each (from theme-made.ts, worked out ahead, when it has the
 *  tint); null when it threw or Desktop would not paint it (the colours are
 *  then left out). */
const made: Partial<Record<Tint, { colors: ThemeColors | null; problems: string[] }>> = {}
export function themeColors(tint: Tint = 'dirt'): { colors: ThemeColors | null; problems: string[] } {
  const had = made[tint]
  if (had) return had
  let out: { colors: ThemeColors | null; problems: string[] }
  try {
    const r = (MADE[tint] as ReturnType<typeof makeColors> | undefined) ?? makeColors(tint === 'grey' ? THEME_GREY : THEME)
    const blocking = r.problems.filter((p) => /won.t paint/i.test(p))
    out = { colors: blocking.length ? null : r.theme, problems: r.problems }
  } catch (e) {
    out = { colors: null, problems: [String((e as Error)?.message ?? e)] }
  }
  made[tint] = out
  return out
}

/** The glass for these options: the Veil option (0-100%) is its opacity; the Chat look (look/theme.js CHAT_LOOKS) gives
 *  its tint and blur. The game's chat: black, no blur, so the world stays sharp. The browns: no tint, so the surface uses
 *  its own panel colour in each mode (a fixed raw tint would darken the light mode's panels too), and the app's blur, 16. */
export function glassOf(o: Pick<Options, 'veil' | 'chatLook'>): ThemeGlass {
  const v = Number(o.veil)
  const look = chatLookOf(o.chatLook)
  const opacity = Number.isFinite(v) ? Math.max(0, Math.min(100, v)) / 100 : 1
  return look.tint ? { tint: look.tint, opacity, blur: look.blur } : { opacity, blur: look.blur }
}

/** The whole theme for these options, or null when Colours is App's own, Behind the chat is OFF and the Chat look draws
 *  no boxes. Pure. The Chat look Black boxes adds its box behind each message and tool row (style),
 *  whatever is behind the chat. colors: the
 *  colours to send in place of the tint's own (a test hands its own). The game's chat's black glass is for dark mode: the
 *  app does not tell the mod its mode, and the glass is one for both modes, so in light mode the person picks Game grey
 *  (the Chat look's help text says so): no tint, so the light mode's panels are THEME's light half, the container grey. */
export function themeArgs(o: Pick<Options, 'colours' | 'backdrop' | 'veil' | 'chatLook'>, colors?: ThemeColors | null): ThemeSetArgs | null {
  const a: ThemeSetArgs = {}
  if (o.colours === 'game' || o.colours === 'grey') {
    const c = colors === undefined ? themeColors(o.colours === 'grey' ? 'grey' : 'dirt').colors : colors
    if (c) a.colors = c
  }
  if (o.backdrop === 'dirt' || o.backdrop === 'world') a.backdrop = { scene: SCENES[o.backdrop], glass: glassOf(o) }
  const box = chatLookOf(o.chatLook).box
  if (box) a.style = messageBoxes(box)
  return a.colors || a.backdrop || a.style ? a : null
}
