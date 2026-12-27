// App colours, the menu background tile, the conversation veil, and tool-row item icons.
import * as K from './kit.js'

/** makeColors input. Dark = the menu screen (dark dirt ground, white text, green accent).
 *  Light = a container window (#C6C6C6 ground, #404040 text).
 *  Text stops are set by hand where the seeded ramp missed 4.5:1 on our grounds: dark text uses the game's own
 *  bright colours (green #55FF55, pink #FF77FF); light text uses deeper shades that read on the grey. Git colours
 *  likewise (dark: pale enough to read on their own 20% tint over surface-3; light: deep enough for the grey).
 *  check.mjs fails on any text-contrast miss the theme can move. */
export const THEME = {
  label: 'Hungerbar',
  id: 'hungerbar',
  dark: {
    gray: { anchors: { 'surface-0': '#1C1610', 'text-primary': '#FFFFFF', 'text-secondary': '#D0D0D0', 'text-muted': '#B8B8B8' } },
    roles: {
      accent: { seed: '#55FF55', stops: { 300: '#55FF55' } }, // text-accent
      danger: '#FF6B6B',
      success: { seed: '#55FF55', stops: { 400: '#55FF55' } }, // text-success
      warning: '#FFAA00',
      pro: { seed: '#FF77FF', stops: { 300: '#FF77FF' } }, // text-pro
    },
    git: { added: '#55FF55', removed: '#FF9090', modified: '#FFFF55', merged: '#FFA0FF', closed: '#FFA080', conflicting: '#FFBB33', draft: '#D0D0D0' },
  },
  light: {
    gray: { anchors: { 'surface-0': '#C6C6C6', 'text-primary': '#202020', 'text-secondary': '#2E2E2E', 'text-muted': '#404040' } },
    roles: {
      accent: { seed: '#006E00', stops: { 600: '#005400' } }, // text-accent
      danger: '#8A0000',
      success: { seed: '#006E00', stops: { 600: '#005400' } }, // text-success
      warning: { seed: '#7A4A00', stops: { 600: '#5E3800' } }, // text-warning
      pro: '#7A007A',
    },
    git: { added: '#005400', removed: '#8A0000', modified: '#5E4600', merged: '#6E006E', closed: '#8A0000', conflicting: '#703400', draft: '#404040' },
  },
}

/** Colours: Grey. The same as THEME on a neutral grey ground in place of the dirt-brown one (the game's own menus are
 *  black washes over the world, so grey is as much the game's as brown). Light mode is unchanged. */
export const THEME_GREY = { ...THEME, dark: { ...THEME.dark, gray: { anchors: { ...THEME.dark.gray.anchors, 'surface-0': '#181818' } } } }

/** The darkened dirt menu background, 16x16 at 2x = a 32x32 tile. mode 'light' draws the window grey instead. */
export function tileSvg(mode = 'dark') {
  const d = new K.Defs('tile')
  const g = K.texGrid('dirt')
  const body = mode === 'light' ? `<rect width="16" height="16" fill="#C6C6C6"/>` : K.gridPaths(g, 0, 0, 0.25)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 16 16" shape-rendering="crispEdges">${d}${body}</svg>`
}

/** Veil over the backdrop so the conversation stays readable. */
export const VEIL = { dark: 'rgba(0,0,0,0.12)', light: 'rgba(198,198,198,0.0)' }

/** Options > App Look > Chat look
 * Each look: the glass of the app's panels over the backdrop (tint and blur; the Veil
 *  option is its opacity), and the Colours and Veil a pick of it sets. The app's own mode always stands.
 *    chat   the game's chat: black behind the words at the game's default Text Background Opacity (50%), no blur, so
 *           the world stays sharp. Colours Grey: no brown under the black (the look as the page showed it). It is for
 *           dark mode (white words on black): the app does not tell the mod its mode and the glass is one for both
 *           modes, so it cannot change by itself in light mode, where the dark words would sit on black; its help
 *           text says to pick Game grey there.
 *    frost  frosted brown: the app's own panel colour (no tint: it follows the app's mode), the app's blur (16), 60%.
 *    solid  solid brown: the same at 100%, nothing shows through (the mod's first look).
 *    grey   Game grey, for the app in light mode: the game's container grey, as the Inventory's window
 *           (#C6C6C6, its dark grey words #202020 and #404040: THEME's light half, the same in both Colours), solid at
 *           100% as the game's container is. No tint, so each mode keeps its own panel colour: in light mode the
 *           container grey, in dark mode Colours Grey's dark grey (a raw light tint would put the dark mode's white words
 *           on light grey). The app's mode is never held: the mod is not told it.
 *    boxes  black boxes (the chat-look page's look "A black box per message", a choice
 *           in the settings): the glass off (Veil 0%, no blur, no tint), so the world is clear behind
 *           the chat, and each message and each tool row on a box of its own, black at 50% (the app's `style`:
 *           UserMessage, AssistantMessage, ToolUse; the game's chat draws black at its Text Background Opacity, 50%, behind
 *           each line, and one box per message is the most the app allows). Colours Grey. For dark mode, as the game's
 *           chat. The app never says whether it drew the boxes: /hb lab test 14 asks his eyes once. */
export const CHAT_LOOKS = {
  chat: { tint: '#000000', blur: 0, colours: 'grey', veil: 50 },
  frost: { tint: null, blur: 16, colours: 'game', veil: 60 },
  solid: { tint: null, blur: 16, colours: 'game', veil: 100 },
  grey: { tint: null, blur: 16, colours: 'grey', veil: 100 },
  boxes: { tint: null, blur: 0, colours: 'grey', veil: 0, box: 'rgba(0,0,0,0.5)' },
}
/** The look a value names; anything else is the default, the game's chat. */
export function chatLookOf(value) {
  return Object.prototype.hasOwnProperty.call(CHAT_LOOKS, value) ? CHAT_LOOKS[value] : CHAT_LOOKS.chat
}

/** The light-mode looks. Each look is one
 *  value here, so another is a change of one line. The mod is never told
 *  the app's mode: column, world and edge draw only under the picture's own prefers-color-scheme: light, and only once
 *  /hb probe's Mode question (2) said the picture follows the app's mode (kit.js lightRules), as the dirt's light rule
 *  does (sites/backdrop.ts dirtScene). band draws in both modes (it is his own setting, Behind chat: World).
 *    column  1 and 5 (the chat column at night a grey slab; its soft sides a fog): 'none' today; 'wash' the game's
 *            container grey #C6C6C6 at .6 in the window world behind the chat column, its sides fading over the app's
 *            own 170 px (measured in his dark window; the light one never was); 'panel' the container grey
 *            solid behind the column and the app's soft sides, a hard edge where they end, as a container's panel
 *    world   4 (a hard light-on-black edge under the title bar): 'dark' today, black at .35 over the world; 'pale' white
 *            at .2 over it in light mode; 'clear' no wash in light mode
 *    band    2 (the HUD-only band a mid-grey box, its red git count hard to read): 'box' today, black at .4 across the
 *            whole band; 'footprint' the wash only behind the HUD's own parts with a soft 2 px edge, the git readout on
 *            the held name's dark backing; 'plates' today's box in dark mode, no wash in light mode, the readout's backing
 *    edge    8 (the band's own world a dark picture pasted on a light page): 'none' today; 'outline' a thin dark line
 *            round the band in light mode */
export const LIGHT_LOOK = { column: 'panel', world: 'pale', band: 'plates', edge: 'none' } // the looks in use
const LIGHT_VALUES = { column: ['none', 'wash', 'panel'], world: ['dark', 'pale', 'clear'], band: ['box', 'footprint', 'plates'], edge: ['none', 'outline'] }
/** The looks a picture is drawn with: the given ones over LIGHT_LOOK, anything unknown as today's. Pure. */
export function lightLookOf(given) {
  const out = { ...LIGHT_LOOK }
  for (const k of Object.keys(LIGHT_VALUES)) if (given && LIGHT_VALUES[k].includes(given[k])) out[k] = given[k]
  for (const k of Object.keys(LIGHT_VALUES)) if (!LIGHT_VALUES[k].includes(out[k])) out[k] = LIGHT_VALUES[k][0]
  return out
}

const TOOL_ITEM = { Read: 'book', Edit: 'quill', Write: 'bookquill', Bash: 'command', Grep: 'spyglass', Glob: 'shears', WebSearch: 'compass', WebFetch: 'map', Task: 'egg', Agent: 'egg', TodoWrite: 'sign' }
/** A 16x16 item for a tool row, at 2x (32px). */
export function toolIcon(tool, scale = 1) {
  const name = TOOL_ITEM[tool] || 'book'
  const d = new K.Defs('ti-' + name)
  const href = K.item(d, name)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${16 * scale}" height="${16 * scale}" viewBox="0 0 16 16" shape-rendering="crispEdges" role="img" aria-label="${tool}">${d}${K.use(href)}</svg>`
}
