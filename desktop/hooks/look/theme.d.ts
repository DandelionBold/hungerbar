// Types of theme.js (hand-written; keep in step with it). The app's colours and the small pictures beside the chat.

type Role = string | { seed?: string; stops?: Record<number, string> }
type ThemeMode = {
  gray: { anchors: { 'surface-0': string; 'text-primary': string } & Partial<Record<'surface-1' | 'surface-2' | 'surface-3' | 'text-secondary' | 'text-muted', string>> }
  roles: Partial<Record<'accent' | 'danger' | 'success' | 'warning' | 'pro', Role>>
  git: Partial<Record<'added' | 'removed' | 'modified' | 'merged' | 'closed' | 'conflicting' | 'draft', string>>
}
/** The makeColors input (make-colors.d.ts): green accent, yellow stays the warning role. */
export const THEME: { label: string; id: string; dark: ThemeMode; light: ThemeMode }
/** Colours: Grey: THEME with a neutral grey dark ground (#181818) in place of the dirt brown; light unchanged. */
export const THEME_GREY: { label: string; id: string; dark: ThemeMode; light: ThemeMode }
/** The 32x32 menu dirt tile (light: the window grey). */
export function tileSvg(mode?: 'dark' | 'light'): string
export const VEIL: { dark: string; light: string }
/** One Chat look: the glass's tint (null: the app's own panel colour) and blur, and the Colours and Veil a pick of it
 *  sets. */
export type ChatLook = { tint: `#${string}` | null; blur: number; colours: 'game' | 'grey'; veil: 0 | 50 | 60 | 100; box?: `rgb${string}` }
/** Options > App Look > Chat look, by value: the game's chat, frosted brown, solid brown, Game grey (for light mode),
 *  black boxes (a black box at 50% behind each message and tool row, the app's `style`). */
export const CHAT_LOOKS: { chat: ChatLook; frost: ChatLook; solid: ChatLook; grey: ChatLook; boxes: ChatLook }
/** The look a value names; anything else is the default, the game's chat. */
export function chatLookOf(value: unknown): ChatLook
/** The light-mode looks, each value
 *  one look. column, world and edge draw only in the app's light mode once /hb probe's Mode
 *  question said yes (kit.js lightRules); band draws in both modes ('plates' drops its wash in light mode only). */
export type LightLook = {
  /** 1 and 5: 'none' today; 'wash' the container grey at .6 behind the chat column, its sides fading as the app's;
   *  'panel' the container grey solid behind the column and the app's soft sides, a hard edge where they end. */
  column: 'none' | 'wash' | 'panel'
  /** 4: 'dark' today, black at .35 over the world; 'pale' white at .2 in light mode; 'clear' no wash in light mode. */
  world: 'dark' | 'pale' | 'clear'
  /** 2 (Behind chat: World, the band the HUD only): 'box' today, black at .4 across the band; 'footprint' the wash only
   *  behind the HUD's own parts, a soft edge, the git readout on a backing; 'plates' the box in dark mode, no wash in
   *  light mode, the git readout on a backing. */
  band: 'box' | 'footprint' | 'plates'
  /** 8 (Behind chat: Dirt, the band's own world): 'none' today; 'outline' a thin dark line round it in light mode. */
  edge: 'none' | 'outline'
}
export const LIGHT_LOOK: LightLook
/** The looks a picture is drawn with: the given ones over LIGHT_LOOK, anything unknown as today's. */
export function lightLookOf(given?: Partial<Record<keyof LightLook, unknown>> | null): LightLook
/** A tool's item (Read: a book, Edit: a quill...) as a 16x16 picture. */
export function toolIcon(tool: string, scale?: number): string
