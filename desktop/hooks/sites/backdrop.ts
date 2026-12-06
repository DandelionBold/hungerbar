// Behind the chat (Options > App Look > Behind chat): the scene the Backdrop hook draws. Pure: the options, the view
// and the time in, one <svg> under 100,000 characters out.
//   Dirt   the classic menu dirt, tiled and still: the game's dirt block when Blocks is Minecraft, our drawing when Ours
//          (K.texPattern asks the kit), darkened as the game's menu darkens it. Nothing in it moves.
//   World  Steve's world, drawn for the window itself
//         look/hud.js windowSvg lays it out with the chat column kept clear in the middle, at the
//          band's own scale (2 CSS px a GUI px, so a block is the same size in both). The size of the screen
//          is the render distance: the picture is WORLD_W CSS px wide, wider than his window, laid out from the
//          middle outward at fixed distances (look/world.js windowLayout), and the app's slice (xMidYMax slice) crops it
//          to the real window around its middle: a bigger window shows more of the world, a smaller one less, and
//          nothing gets bigger (for any window up to WORLD_W wide). The sky moves with the 5-hour session in steps (a
//          backdrop the size of the window must not repaint every frame); Steve and his world move as the band's do,
//          by CSS inside the picture phased by the clock; Motion: Still or reduced motion stops both. One light, even
//          wash lies over the whole picture (sideWash): the app itself darkens behind the chat, wherever the chat really
//          is (its scrim, measured in a window of the app), so the mod no longer draws a dark strip where it guessed it.
// The veil over either is the theme's glass (app-theme.ts glassOf): the app's panels, at the Veil option's opacity.
import type { HudView } from '../core.js'
import { skyMotion, windowSvg } from '../look/hud.js'
import type { HudMoments, HudOpts, SkyGlide, WindowPicture } from '../look/hud.js'
import * as K from '../look/kit.js'
import { lightLookOf } from '../look/theme.js'
import type { LightLook } from '../look/theme.js'
import { lookOptions } from '../options.ts'
import type { Options } from '../options.ts'

/** A backdrop picture must stay under this (the rule; the Svg cap is 131,072). */
export const BACKDROP_MAX = 100_000
/** The dirt scene's box: one unit = one GUI pixel at the mod's 2x: the tile is the game's 32 GUI px = 64 px, 4 px per
 *  dirt pixel at 1920x1080, as the band's ban screen and the panes draw it. The window is covered by `slice`. */
export const DIRT_BOX = { w: 960, h: 540 } as const
/** The world's wash behind the chat column. Now it is not drawn: the app's own scrim darkens behind the
 *  chat where it really is, and one light wash (sideWash) lies over the whole picture. Kept for the Veil's scale. */
export const WORLD_WASH = 0.75
/** The wash at Veil 0%: the panels let more of the world through, so the world itself is darker. */
export const WORLD_WASH_MAX = 0.9
/** The world's wash for a Veil (0-100%): WORLD_WASH from 60% up, rising in a straight line to WORLD_WASH_MAX at 0%. */
export function worldWash(veil: unknown): number {
  const v = Number(veil)
  if (!Number.isFinite(v) || v >= 60) return WORLD_WASH
  const k = Math.max(0, v) / 60
  return Math.round((WORLD_WASH_MAX - (WORLD_WASH_MAX - WORLD_WASH) * k) * 1000) / 1000
}
/** The one wash over the whole window world: light, so the world reads clearly and the chat stays
 *  readable over the app's own scrim. At Veil 60% and above; the app's panels (the title bar, a docked panel) let more
 *  through at a low Veil, so it rises to WORLD_WASH_SIDE_MAX at 0%. */
export const WORLD_WASH_SIDE = 0.35
export const WORLD_WASH_SIDE_MAX = 0.55
export function sideWash(veil: unknown): number {
  const v = Number(veil)
  if (!Number.isFinite(v) || v >= 60) return WORLD_WASH_SIDE
  const k = Math.max(0, v) / 60
  return Math.round((WORLD_WASH_SIDE_MAX - (WORLD_WASH_SIDE_MAX - WORLD_WASH_SIDE) * k) * 1000) / 1000
}
/** How many steps each part of the sky's day takes (in place of a smooth change every frame). */
export const SKY_STEPS = 60
/** (LIGHT_LOOK.column 'wash'): the container grey's opacity behind the chat column in light
 *  mode, and how far its sides fade, CSS px: the app's own soft sides, measured in a dark window (about
 *  170 px); the light window's were never measured. */
export const COLUMN_WASH = 0.6
export const COLUMN_FADE = 170

/** A row of the app's code font, CSS px: the viewport's rows are the conversation's height over it (the d.ts:
 *  "the pane's width and height over the advance and line height of its code font"). Not measured in the app: the
 *  spike read 54 rows, and the conversation is 1028 px tall (a 1080 px window less
 *  the 52 px title bar), 19.04 px a row; an 18 px picture fits one row (the spike). Confirmed since: the
 *  app gives 54 rows, 54 x 19 + 52 = 1078. */
export const ROW_PX = 19
/** The window's title bar (measured: 52 CSS px): the backdrop lies under it too, so it is added to the rows'
 *  height. Too tall is harmless: the picture is anchored at its foot and only the sky's top is cut. */
export const TITLE_PX = 52
/** The viewport when the app has not measured one: his window, 1915 x 1080 (255 columns, 54 rows). */
export const VIEWPORT0 = { columns: 255, rows: 54 } as const
/** The chat column, in cells, before the band has been drawn: his (bodyColumns 99 and the engine's five). */
export const COLUMN0 = 104
/** One cell of the app's code font, CSS px: the band's (look.ts COLUMN_PX, the spike's measure). */
export const CELL_PX = 7.5
/** The window world's width, CSS px (the render distance): wider than his window (1915), as wide as a 4K screen
 *  at 100% (3840), so every window up to it shows the world at the band's scale, cropped around its middle by the
 *  picture's slice; the world is laid out from the middle outward, so a narrower window shows less of its far
 *  ground. A window wider than this would scale the picture up. */
export const WORLD_W = 3840

/** The picture's size in CSS px from the Backdrop event's viewport (cells; VIEWPORT0 when absent): WORLD_W wide (or
 *  wider, when the viewport's columns say so), the rows at ROW_PX with the title bar; and the chat column (cells: the
 *  band's bodyColumns and the engine's five; COLUMN0 when unknown) in CSS px. Pure. */
export function windowBox(viewport: { columns?: unknown; rows?: unknown } | null | undefined, columnCells: number | null | undefined): { width: number; height: number; column: number } {
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : d)
  const columns = num(viewport?.columns, VIEWPORT0.columns), rows = num(viewport?.rows, VIEWPORT0.rows)
  // the viewport's columns are the conversation's width, not the window's (measured: 107 columns, about 800 px),
  // and the window's width is not told to a mod: the world is drawn WORLD_W wide, and the picture's slice crops its
  // sides to the real window around its middle; its height is the window's (the rows are the window's height)
  const width = Math.max(Math.round(columns * CELL_PX), WORLD_W)
  return { width, height: Math.round(rows * ROW_PX) + TITLE_PX, column: Math.min(width, Math.round(num(columnCells, COLUMN0) * CELL_PX)) }
}

/** The window picture without its New Year's fireworks, and the fireworks' group (look/newyear.js), '' when it has none; with
 *  cls, another group of it. Pure. */
export function fireworksOf(source: string, cls = 'hbbd-fw'): [string, string] {
  const a = source.indexOf(`<g class="${cls}"`)
  if (a < 0) return [source, '']
  const tag = /<g[\s>]|<\/g>/g
  tag.lastIndex = a
  for (let depth = 0, m = tag.exec(source); m; m = tag.exec(source)) {
    depth += m[0] === '</g>' ? -1 : 1
    if (depth === 0) return [source.slice(0, a) + source.slice(tag.lastIndex), source.slice(a, tag.lastIndex)]
  }
  return [source, '']
}

export type Scene = { source: string; alt: string; moves: boolean }
/** The window world's scene, with what the hooks and the band take from it: its places (Steve's walks), what he holds
 *  (the band's hotbar frame), what its budget held back, the box it was drawn for. */
export type WindowScene = Scene & { places: WindowPicture['places']; hand: WindowPicture['hand']; held: string[]; box: { width: number; height: number; column: number } }

/** The menu dirt, tiled over the window, still; anchored top-left so each dirt pixel starts on a whole pixel. With `light` (the probe showed the picture follows the app's
 *  mode) the light mode shows the game's container grey instead, as the light Code tab's look does. */
export function dirtScene(light = false): Scene {
  const d = new K.Defs('hbbg')
  const body = `<rect width="${DIRT_BOX.w}" height="${DIRT_BOX.h}" fill="url(${K.texPattern(d, 'dirt', 0.25, 32)})"/>`
  const lightRule = light ? `<style>.hbbg-l{display:none}@media (prefers-color-scheme:light){.hbbg-l{display:inline}}</style><rect class="hbbg-l" width="${DIRT_BOX.w}" height="${DIRT_BOX.h}" fill="#C6C6C6"/>` : ''
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DIRT_BOX.w} ${DIRT_BOX.h}" preserveAspectRatio="xMinYMin slice" shape-rendering="crispEdges" role="img" aria-label="The game's menu background">${String(d)}${body}${lightRule}</svg>`
  return { source, alt: 'The game\'s menu background, dark dirt, behind the conversation', moves: false }
}

/** A view with no reading: the sky shows noon, nothing else is read. */
const NO_READING = { five: { left: 0, unknown: true, resetMs: null, resetLabel: null }, week: null } as unknown as HudView

/** The world behind the chat: Steve's world laid out for the picture (box, CSS px: its size and the chat
 *  column's width), the sky's steps and one light wash over it; null when the picture is too narrow for it (look/world.js
 *  windowLayout) or it cannot be drawn under the budget. f: the moments the band's world plays (a level's orbs, a meal,
 *  a commit's walk) and the clock's minutes for Sky time: My clock. */
export function windowScene(view: HudView | null, o: Options, now: number, box: { width: number; height: number; column: number }, f: { moments?: HudMoments; localMinutes?: number; lightLook?: Partial<LightLook>; lightRules?: boolean; skyGlide?: SkyGlide | null; tick?: number } = {}): WindowScene | null {
  const v = view ?? NO_READING
  const facts = { width: box.width, now, mode: 'dark' as const, moments: f.moments ?? {}, idPrefix: 'hbbd', ...(f.localMinutes === undefined ? {} : { localMinutes: f.localMinutes }) }
  const opts: HudOpts = { ...lookOptions({ ...o, size: 2, ground: 'world' }, facts), moments: f.moments ?? {} }
  // (the band's sky glide, only while one is under way: sites/band.tsx skyGlideFor)
  if (f.skyGlide) opts.skyGlide = f.skyGlide
  // (a demo with its own time of day)
  if (f.tick !== undefined) opts.tick = f.tick
  // (the light-mode looks, only once /hb probe's Mode question said yes: look/theme.js
  // LIGHT_LOOK, today's unless f.lightLook names others)
  const LL = lightLookOf(f.lightLook), lightOn = typeof f.lightRules === 'boolean' ? f.lightRules : K.lightRules()
  const column = lightOn && LL.column !== 'none' ? LL.column : null, world = lightOn && LL.world !== 'dark' ? LL.world : null
  // (the wash and the sky's steps add about 150 characters; the light rules about 600 more)
  const pic = windowSvg(v, opts, { W: Math.floor(box.width / 2), H: Math.floor(box.height / 2), col: Math.round(box.column / 2) }, BACKDROP_MAX - (column || world ? 1100 : 500))
  if (!pic) return null
  const { W, H } = pic.lay
  const open = /^<svg [^>]*>/
  if (!open.test(pic.source) || !pic.source.endsWith('</svg>')) throw new Error('the window world is not the shape the backdrop expects')
  // the wash: one light, even wash over the whole picture (the app's own scrim darkens behind the chat, where it is)
  const wash = `<rect id="hbbd-wash" width="${W}" height="${H}" fill="#000" fill-opacity="${sideWash(o.veil)}"/>`
  let css = `.hbbd-sk{animation-timing-function:steps(${SKY_STEPS})!important}`
  // finding 4 ('pale'): in light mode the wash is white at .2, so the world sits nearer the app's light title bar;
  // ('clear'): no wash in light mode
  // findings 1 and 5 ('wash'): in light mode the game's container grey at .6 behind the chat column, its sides fading as
  // the app's own soft sides do (COLUMN_FADE), so the chat's glass meets grey, not the black night or a fog over the sky;
  // ('panel'): the container grey solid under the column and the app's soft sides, ending in a hard edge, so the app's
  // fade lies on grey and the column reads as one panel
  let lightPart = ''
  if (column) {
    const fade = Math.round(COLUMN_FADE / 2), x0 = pic.lay.colL - fade, w = pic.lay.colR - pic.lay.colL + 2 * fade, k = Math.round((fade / w) * 1000) / 1000
    const stop = (at: number, op: number) => `<stop offset="${at}" stop-color="#C6C6C6" stop-opacity="${op}"/>`
    lightPart = column === 'panel' ? `<rect class="hbbd-lc" x="${x0}" width="${w}" height="${H}" fill="#C6C6C6"/>`
      : `<linearGradient id="hbbd-lcg" gradientUnits="userSpaceOnUse" x1="${x0}" x2="${x0 + w}" y1="0" y2="0">${stop(0, 0)}${stop(k, COLUMN_WASH)}${stop(1 - k, COLUMN_WASH)}${stop(1, 0)}</linearGradient><rect class="hbbd-lc" x="${x0}" width="${w}" height="${H}" fill="url(#hbbd-lcg)"/>`
  }
  const washRule = world === 'pale' ? '#hbbd-wash{fill:#FFF;fill-opacity:.2}' : world === 'clear' ? '#hbbd-wash{display:none}' : ''
  if (column || world) css += `${column ? '.hbbd-lc{display:none}' : ''}@media (prefers-color-scheme:light){${column ? '.hbbd-lc{display:inline}' : ''}${washRule}}`
  // (New Year's fireworks lie over the wash: a spark lights itself, so it is as bright as the game's)
  const [dark, sparks] = fireworksOf(pic.source)
  // (and its title over them, as bright: the game draws it over the whole screen)
  const [rest, title] = fireworksOf(dark, 'hbbdx-ti')
  // (and the holidays' boss bar, as every boss bar over the screen)
  const [world2, bar] = fireworksOf(rest, 'hbbdy-bar')
  const source = world2.replace(open, (m) => `${m}<style>${css}</style>`).replace(/<\/svg>$/, () => `${wash}${sparks}${bar}${title}${lightPart}</svg>`)
  if (source.length >= BACKDROP_MAX) return null
  const live = o.motion !== 'still'
  return { source, alt: pic.alt, moves: live || !!skyMotion(v, opts, now), places: pic.places, hand: pic.hand, held: pic.held, box }
}

/** The dirt scene for Behind chat: Dirt, or in the world's place when the window world cannot be drawn; null when even
 *  it would pass the budget. */
export function dirtFor(light = false): Scene | null {
  const dirt = dirtScene(light)
  return dirt.source.length < BACKDROP_MAX ? dirt : null
}
