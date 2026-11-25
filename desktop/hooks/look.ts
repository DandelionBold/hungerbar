// The mod's install options and the look's HudOptions built from them (pure: no engine, no imports), for
// sites/band.tsx. The figures, sizes and names are final/README.md's.
import type { EventOpts } from './events.ts'

/** The mod's install options, as plugin.json's userConfig lists them, each read with the manifest's default. */
export type ModConfig = {
  hud: 'band' | 'float' | 'both'
  ground: 'world' | 'dirt' | 'plain'
  backdrop: 'earth' | 'world' | 'none'
  band: 'compact' | 'full'
  scale: 2 | 3
  figures: boolean
  motion: 'lively' | 'gentle' | 'still'
  colors: 'on' | 'off'
  cacheTtl: '5m' | '1h'
}

/** One install option: an allowed value, else the default. */
export function pick<T extends string>(v: unknown, allowed: readonly T[], d: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : d
}

/** The install options from what the app handed register() (anything). plugin.json names them as options.ts's
 *  Options keys (place, size, numbers, colours, cacheTime, backdrop dirt/world/off); the first names (hud, scale,
 *  figures, colors, cacheTtl, ground earth/sky, backdrop earth/none) still read when the new one is not given. */
export function modConfig(o: Record<string, unknown>): ModConfig {
  const ground0 = o.ground === 'earth' ? 'dirt' : o.ground === 'sky' ? 'world' : o.ground
  const str = (v: unknown) => (typeof v === 'number' ? String(v) : v)
  const hud0 = o.place === 'corner' ? 'float' : o.place !== undefined ? o.place : o.hud
  const backdrop0 = o.backdrop === 'dirt' ? 'earth' : o.backdrop === 'off' ? 'none' : o.backdrop
  const scale0 = o.size !== undefined ? (o.size === 'auto' ? '2' : str(o.size)) : str(o.scale)
  const figures0 = o.numbers !== undefined ? o.numbers : o.figures
  const colors0 = o.colours === 'game' || o.colours === 'grey' ? 'on' : o.colours === 'app' ? 'off' : o.colors
  const ttl0 = o.cacheTime !== undefined ? ({ 5: '5m', 60: '1h' } as Record<string, string>)[String(o.cacheTime)] : o.cacheTtl
  return {
    hud: pick(hud0, ['band', 'float', 'both'] as const, 'band'),
    ground: pick(ground0, ['world', 'dirt', 'plain'] as const, 'world'),
    backdrop: pick(backdrop0, ['earth', 'world', 'none'] as const, 'world'),
    band: pick(o.band, ['compact', 'full'] as const, 'compact'),
    scale: pick(scale0, ['2', '3'] as const, '2') === '3' ? 3 : 2,
    figures: pick(figures0 === true ? 'on' : figures0 === false ? 'off' : figures0, ['on', 'off'] as const, 'off') === 'on',
    motion: pick(o.motion, ['lively', 'gentle', 'still'] as const, 'lively'),
    colors: pick(colors0, ['on', 'off'] as const, 'on'),
    cacheTtl: pick(ttl0, ['5m', '1h'] as const, '5m'),
  }
}

/** The look's options (final/README.md's opts), structural so the look's own type can take it. */
export type LookOptions = {
  width: number
  scale: 2 | 3
  mode: 'dark' | 'light'
  ground: 'world' | 'dirt' | 'plain'
  band: 'compact' | 'full'
  figures: boolean
  motion: 'lively' | 'gentle' | 'still'
  now: number
  moments: EventOpts['moments']
  news?: EventOpts['news']
  toast?: EventOpts['toast']
  idPrefix: string
}

/** One code-tab column is about 7.5 CSS px wide. */
export const COLUMN_PX = 7.5
/** Every id in the band's picture starts with this. */
export const ID_PREFIX = 'hb-'

/**
 * The look's options for one band: the width from the body's columns, the mode (the mod API exposes no app colour
 * scheme, so 'dark' until one does), the install options, and the one-shots of the stored events.
 */
export function hudOptionsOf(cfg: ModConfig, bodyColumns: number, now: number, ev: EventOpts, mode: 'dark' | 'light' = 'dark'): LookOptions {
  const o: LookOptions = {
    width: Math.round(bodyColumns * COLUMN_PX), scale: cfg.scale, mode, ground: cfg.ground, band: cfg.band, figures: cfg.figures,
    motion: cfg.motion, now, moments: ev.moments, idPrefix: ID_PREFIX,
  }
  if (ev.news) o.news = ev.news
  if (ev.toast) o.toast = ev.toast
  return o
}
