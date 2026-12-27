// Types of kit.js (hand-written; keep in step with it). The look's building blocks: colours, the <defs> registry,
// the font, the texture seam (Mine / Game) and the game's UI parts. Every function returns SVG text.

/** A parsed texture pack (tools/textures/pack.mjs, v1 or v2): sprites by name, the font, what has no counterpart. */
export type TexSprite = {
  w: number; h: number; pal: string[]; rows: string[]; cpp?: number
  frames?: number; frametime?: number; k?: number
  nine?: { w: number; h: number; border: { l: number; t: number; r: number; b: number }; stretch?: boolean; srcW: number; srcH: number }
  tile?: { w: number; h: number }
}
export type TexPack = {
  v: 1 | 2
  source?: { label?: string; importedAt?: string }
  sprites: Record<string, TexSprite>
  font?: { cell: number; glyphs: Record<string, { w: number; adv: number; rows: string[] }> } | null
  none?: Record<string, string>
}

export const C: Record<
  | 'white' | 'gray' | 'darkGray' | 'black' | 'yellow' | 'gold' | 'green' | 'aqua' | 'red' | 'lightPurple' | 'darkRed'
  | 'darkGreen' | 'blue' | 'darkAqua' | 'darkBlue' | 'darkPurple' | 'title' | 'panel' | 'panelLight' | 'panelDark'
  | 'slotDark' | 'slotFill' | 'xp' | 'tipFill' | 'tipTop' | 'tipBottom' | 'field' | 'fieldEdge' | 'fieldText'
  | 'disabledText' | 'toastLine1' | 'challenge',
  string
>
export const RARITY: Record<'common' | 'uncommon' | 'rare' | 'epic' | 'legendary', string>
export function shadowOf(hex: string): string
/** k < 1 darker, k > 1 lighter. */
export function mix(hex: string, k: number): string
export function esc(s: unknown): string
export function rng(seed: number): () => number
export function hashStr(s: unknown): number

/** Each sprite and glyph once, placed with <use>. String(defs) = <defs> + <style>. */
export class Defs {
  constructor(prefix?: string)
  p: string
  texts: string[]
  id(name: string): string
  /** Register once; make(id) returns the element. Returns '#id'. */
  add(name: string, make: (id: string) => string): string
  has(name: string): boolean
  style(css: string): void
  toString(): string
}

// ---- the texture seam ----
export const TEX_ALPHA: string
/** Switch the set: a parsed pack, or null for our own drawings. Returns which set is on. */
export function useTextures(pack: TexPack | null | undefined): 'game' | 'mine'
export function textureSet(): 'game' | 'mine'
/** The pack's sprite for a name, or null (then the caller draws ours). */
export function tex(name: string): TexSprite | null
/** Names drawn as our drawing even while the Game set is on ('font' = our glyphs). Returns the names in use. */
export function useChoices(names: readonly string[] | null | undefined): string[]
export function choices(): string[]
/** Run fn with some pack sprites held back (our drawing used for them): the budget ladder. */
export function withoutTex<T>(names: readonly string[], fn: () => T): T
/** fn() with these names usable again while a withoutTex holds them back; the person's own picks still apply. */
export function keepTex<T>(names: readonly string[], fn: () => T): T
/** fn drawn with our own drawings while the pack is not warmed yet; the pack's names it asks for go into
 *  `want` (the warm-up does those first). */
export function withoutPack<T>(fn: () => T, want?: Set<string>): T
/** works out now what drawing a pack sprite needs (indices, merged colours, its drawing in <defs>). */
export function warmSprite(s: TexSprite): void
export const TEX_MERGE: number
export function texDef(defs: Defs, name: string, s?: TexSprite | null, key?: string): string
/** A pack sprite as 1 px stroke runs, one path per colour. */
export function texPaths(s: TexSprite, ox?: number, oy?: number): string
/** A pack sprite as rows of palette indices with near colours merged (what both drawing paths draw); -1 = see-through. */
export function texDrawIndices(s: TexSprite): number[][]
// ---- the image path (once /hb probe showed a data URI shows inside a picture) ----
/** Draw pack sprites as <image>s with this PNG encoder ((w, h, rgba) -> a data URI), or with null as paths. */
export function useImages(encode: ((w: number, h: number, rgba: Uint8Array) => string) | null): boolean
export function imagesOn(): boolean
/** the picture may carry light-mode rules (/hb probe's Mode question answered yes). Returns it. */
export function useLightRules(on: boolean): boolean
export function lightRules(): boolean
/** the time pictures are drawn for (ms) and whether they may move; an animated pack sprite (the command block)
 *  moves only while one is set, locked to it. null for a time that is not a number. */
export function useClock(now: number, live?: boolean, anyway?: boolean): { now: number; live: boolean; anyway?: true } | null
/** fn() drawn with this clock, the one before it after. */
export function withClock<T>(now: number, live: boolean, fn: () => T, anyway?: boolean): T
/** An animated pack sprite's later frames as sprites, or null (none, or a damaged one). */
export function animFrames(s: unknown): unknown[] | null
/** A pack sprite's pixels as drawn, as RGBA bytes (row by row). */
export function texRgba(s: TexSprite): Uint8Array
/** A pack sprite as one pixelated <image> (needs useImages on). */
export function texImage(s: TexSprite, ox?: number, oy?: number): string
/** THE switch: paths, or one <image> while images are on. */
export function texDraw(s: TexSprite, ox?: number, oy?: number): string
export function sprite(defs: Defs, name: string, mine?: () => string): string | null
/** What the Game set holds, for the Textures page's line: null while our drawings are on. */
export function packInfo(): { label: string; count: number } | null

// ---- drawing primitives ----
export function use(href: string, x?: number, y?: number, extra?: string): string
export function rect(x: number, y: number, w: number, h: number, fill: string, extra?: string): string
export function pixels(rows: readonly string[], pal: Record<string, string>, ox?: number, oy?: number): string
export function grid(w: number, h: number, fill?: string): string[][]
export function gridRows(g: string[][]): string[]
export function outline(g: string[][], ch?: string): string[][]
export function texGrid(name: string): string[][]
export function gridPaths(g: string[][], ox?: number, oy?: number, k?: number): string
export function texPattern(defs: Defs, name: string, k?: number, size?: number): string

// ---- the font ----
export type TextOpts = {
  defs: Defs; color?: string; shadow?: boolean; scale?: number; align?: 'left' | 'center' | 'right'; outline?: string | null; extra?: string
}
export function text(s: unknown, x: number, y: number, opts: TextOpts): string
export function textWidth(s: unknown, scale?: number): number
export function glyphAdvance(ch: string): number
export function glyph(defs: Defs, ch: string): string
export function glyphRows(ch: string): { rows: string[]; adv: number }

// ---- the game's UI parts ----
export type ButtonState = 'normal' | 'hover' | 'disabled'
export function panel(x: number, y: number, w: number, h: number, fill?: string, defs?: Defs | null): string
export function slotDef(defs: Defs): string
export function slot(defs: Defs, x: number, y: number, o?: { item?: string; count?: number; wear?: number; hover?: boolean; bare?: boolean }): string
export function wearBar(ix: number, iy: number, left: number): string
export type TipLine = { t: string; color?: string }
export function tooltip(defs: Defs, x: number, y: number, lines: readonly TipLine[]): { svg: string; w: number; h: number }
export function button(defs: Defs, x: number, y: number, w: number, label: string, state?: ButtonState, h?: number): string
/** value: 0-1 along the track. */
/** Our own drawing of a menu part (a button, a slider, the list's pictures) as pixels in the pack's form, or null. */
export function ownWidget(name: string): TexSprite | null
export function ownPicture(name: string): TexSprite | null
export function slider(defs: Defs, x: number, y: number, w: number, label: string, value: number, state?: ButtonState): string
export function textField(defs: Defs, x: number, y: number, w: number, value: string, focused?: boolean, h?: number, placeholder?: string): string
export function toastFrame(x: number, y: number, defs?: Defs | null): string
export function toast(defs: Defs, x: number, y: number, line1: string, line2: string, icon: string, kind?: string): string
export function systemToast(defs: Defs, x: number, y: number, line1: string, line2: string): string
export function listBand(x: number, y: number, w: number, h: number, defs?: Defs | null): string
/** The menu dirt: quarter brightness, 2x. */
export function menuBackground(defs: Defs, x: number, y: number, w: number, h: number): string
export function tab(defs: Defs, x: number, y: number, w: number, label: string, state?: 'normal' | 'hover' | 'selected', h?: number): string
export function statHeader(defs: Defs): string
export function statIcon(defs: Defs, name: string): string
export function effectBar(defs: Defs, x: number, y: number, o?: { icon?: string; itemIcon?: string; name?: string; timer?: string; ambient?: boolean; w?: number }): string
export function effectFrame(x: number, y: number, ambient?: boolean, defs?: Defs | null): string
export function svgDoc(w: number, h: number, scale: number, defs: Defs, body: string, extra?: string): string

// ---- sprites ----
export const PICK_NAMES: Record<'onyx' | 'diamond' | 'iron' | 'gold' | 'stone' | 'wood' | 'copper', string>
export function pickaxeRows(tier: string): string[]
/** Our own drawing of a tool by its name ('shovel-iron'): its rows, null for a name that is no tool. */
export function toolRows(name: string): string[] | null
/** An item sprite (16x16), registered once. Returns its href. */
export function item(defs: Defs, name: string): string
/** the dragon egg's outline side on, a row [from, to) a texel row from the top */
export const EGG_ROWS: readonly [number, number][]
/** A block in a slot as a cube of two pack tiles (top, side), each a <use> of the tile; returns its href. */
export function tileCube(defs: Defs, top: string, side: string): string
export function tileCube3(defs: Defs, top: string, left: string, right: string): string
export function itemMask(defs: Defs, name: string): string
export function isoBlock(top: string[][], side: string[][]): string[][]
/** A part of a block (a slab) as the game draws it in a slot: h of 8 px tall (1..8). Paths, 16x16. */
export function isoSlab(top: string, side: string, h: number): string
/** The game's tutorial toast, w wide (160 at full size) and 32 tall: the pack's frame and mouse when present, else ours. */
export function tutorialToast(defs: Defs | null, x: number, y: number, title: string, line: string, icon?: string, w?: number): string
/** The tutorial's mouse icon (20x20), our own drawing. */
export function mouseIcon(x: number, y: number): string
export const HEART: string[]
export const FOOD: string[]
export const BUBBLE: string[]
export const HEART_TEX: Record<string, string>
export const FOOD_TEX: Record<string, string>
export function heartDefs(defs: Defs): Record<string, string>
export function foodDefs(defs: Defs): Record<string, string>
export function bubbleDef(defs: Defs): string
export function bubbleEmptyDef(defs: Defs): string
export function bubblePopDef(defs: Defs): string
export const EFFECTS: readonly ('poison' | 'absorption' | 'regeneration' | 'hunger' | 'luck' | 'haste' | 'speed' | 'nightVision')[]
export function effectIcon(defs: Defs, name: string): string
export function offhandSlot(defs: Defs, x: number, y: number): string
export const MOON_PHASES: readonly string[]
export function skyBody(defs: Defs, which: string): string
