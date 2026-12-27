// the look's code warmed outside the hooks after a start. A function's first run (compiled, then run cold)
// costs several times a warm run, so the first band and window world after a reload cost three to six times a later one
// (the app's own runtime: the band 46 to 71 ms cold against 13 to 15 warm, the world 140 to 149 against 21 to 33; the
// first picture with the pack 136 against 22 in Node). Each piece here draws a small band or a small window world and
// throws it away: with our own drawings (sites/kept.ts, while the kept pictures stand in) or with the pack (textures.ts,
// once its sprites are worked out and before it is called warm). Pure but for the look's caches; no engine import, so
// it runs anywhere. Never throws.
import * as K from '../look/kit.js'
import { hudSvg } from '../look/hud.js'
import { NOW as DEMO_NOW, STATES } from '../look/states.js'
import { defaultsFrom, lookOptions } from '../options.ts'
import { windowScene } from './backdrop.ts'

/** The warm-up's window: backdrop.ts windowBox's narrowest (3840 CSS px), 432 tall, a chat column of 150: the same code
 *  as any window, less ground. */
export const WARM_BOX = { width: 3840, height: 432, column: 150 }
/** The warm-up's band width, CSS px. */
export const WARM_BAND_PX = 320

const shown = (pack: boolean, f: () => unknown): void => {
  try {
    if (pack) f()
    else K.withoutPack(f, new Set())
  } catch {
    // drawn cold later, as before
  }
}
/** A small band (the HUD only, as with the world behind the chat), with the pack or with our own drawings. */
export function warmBand(pack = false): void {
  const view = STATES.normal?.view
  if (!view) return
  shown(pack, () => hudSvg(view as never, { ...lookOptions(defaultsFrom(), { width: WARM_BAND_PX, now: DEMO_NOW, mode: 'dark', moments: {}, idPrefix: 'hb-' }), ground: 'clear' } as never))
}
/** A small window world, with the pack or with our own drawings. */
export function warmWorld(pack = false): void {
  const view = STATES.normal?.view
  if (!view) return
  shown(pack, () => windowScene(view as never, { ...defaultsFrom(), backdrop: 'world' }, DEMO_NOW, WARM_BOX))
}
