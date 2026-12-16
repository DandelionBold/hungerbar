// Snow in the menu over the window, on the holidays: it falls behind the game's buttons and lies on them; the pointer rolls
// it into snow blocks, each as big as the snow in it; two on each other are a snow golem (tools/overlay/Snow.cs does all of
// it). Here: whether it snows, whether it may move, and the pictures that takes. Pure.
import { winterOf } from './options.ts'
import type { Options } from './options.ts'
import { overlayMore } from './overlay-pages.ts'
import type { OverlaySection } from './overlay-pages.ts'

/** Its pictures: the pack's, else ours; the program draws one it does not get in a plain colour. */
export const SNOW_PICTURES = [
  'tile.snow', 'ent.snowBase', 'ent.snowTop', 'ent.snowBaseSide', 'ent.snowTopSide', 'ent.snowArm', 'tile.carvedPumpkin', 'tile.pumpkinSide', 'item.snowball', 'ent.poof', 'heart.container', 'heart.full', 'heart.half',
] as const

/** What the program is told. on: it snows, from Christmas Eve until 8 January is over with Special days on, or while a
 *  special day is shown. live: it moves (Movement is not Still); anyway: also where Windows' animations are off, which only
 *  the program can see; slow: Movement is Gentle. */
export type SnowLine = { t: 'snow'; on: boolean; live: boolean; anyway: boolean; slow: boolean }
export function snowLine(o: Pick<Options, 'worldSeasons' | 'motion' | 'reducedMotion'>, now: number, shown: boolean): SnowLine {
  return { t: 'snow', on: shown || (o.worldSeasons && winterOf(now) !== null), live: o.motion !== 'still', anyway: o.reducedMotion === 'move', slow: o.motion === 'gentle' }
}
/** The line with its pictures that were not sent yet, before it (had: overlay-pages.ts overlayMore). */
export function snowLines(line: SnowLine, had: Set<string>): object[] {
  const more = line.on ? overlayMore([{ t: 'section', id: 'snow', order: 0, name: '', icon: SNOW_PICTURES[0], say: '', rows: SNOW_PICTURES.map((pic) => ({ k: 'line', id: '', name: '', pic })) } as OverlaySection], had) : null
  return more ? [more, line] : [line]
}
