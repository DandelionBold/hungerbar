// What happened between two HudViews (the look's one-shot effects), and the session's own colour. The terminal has no
// animations, so these are the desktop's only rules of their own, kept honest: a moment is read only between two real
// readings, never from an unknown, stale (last known) or Ultra window (a poisoned one plays a hit only for a real charge
// of the credits), so a reading arriving, going stale or coming back never plays as a hit or a refill.
import type { HudView } from './hud-view.ts';
import { icons10 } from '../hud/mix.ts';

export type Moment = 'hit' | 'refill' | 'eat' | 'level' | 'held';

/** A 5-hour reading a moment may be read from: known, live, and drawn as plain hearts. */
const real = (f: HudView['five']): boolean => !f.unknown && !f.stale && !f.ultra && f.poison === undefined;
/** A known, live reading (poisoned or not; not Ultra). */
const live = (f: HudView['five']): boolean => !f.unknown && !f.stale && !f.ultra;
/** Credits paying in a view, and the whole dollars they have left (null when not paying). */
const payingDollars = (v: HudView): number | null => (v.extra && v.extra.paying ? v.extra.dollars : null);

/**
 * The moments between `prev` and `next`: hit, a heart lost (the terminal's icons10 lit hearts fell), or credits
 * paying dropped (the poison blink: both readings live, both poisoned or both not, credits paying in both, and the
 * hearts the credits light or the dollars they have left fell: a real charge); refill, the window came back (the
 * refilled flag turned on, or the hearts jumped by 4 or more); eat, a drumstick eaten (the week's lit drumsticks fell,
 * both readings live); level, a compaction (the count rose).
 */
export function momentsBetween(prev: HudView, next: HudView): Moment[] {
  const out: Moment[] = [];
  const a = prev.five, b = next.five;
  if (real(a) && real(b)) {
    const ha = icons10(a.left), hb = icons10(b.left);
    if (hb < ha) out.push('hit');
    if ((!a.refilled && b.refilled) || hb - ha >= 4) out.push('refill');
  }
  if (live(a) && live(b) && !out.includes('hit') && (a.poison === undefined) === (b.poison === undefined)) {
    const da = payingDollars(prev), db = payingDollars(next);
    const poisonFell = a.poison !== undefined && b.poison !== undefined && b.poison < a.poison;
    if (da !== null && db !== null && (poisonFell || db < da)) out.push('hit');
  }
  const wa = prev.week, wb = next.week;
  if (wa && wb && !wa.stale && !wb.stale && icons10(wb.left) < icons10(wa.left)) out.push('eat');
  if (next.level > prev.level) out.push('level');
  // held: the model in hand changed (the held item's name shows), never from or to a model not yet known
  if (prev.model.name && next.model.name && prev.model.name !== next.model.name) out.push('held');
  return out;
}

// The session colour, the way the game's locator bar colours a player, as fan sites describe it: Java's
// UUID.hashCode() (the XOR of the UUID's four 32-bit words), its low three bytes as RGB, then the HSV brightness set
// to 0.9 keeping hue and saturation. Checked against the published example (Notch's UUID gives #E66185).
// The session id is a UUID, so a session keeps one colour for life. The rarity is measured, not invented: over
// 2,000,000 simulated ids each of 12 hues comes up equally, and how vivid or pale the colour is sets the tier.
const HUES = ['Red', 'Orange', 'Gold', 'Yellow', 'Lime', 'Green', 'Teal', 'Cyan', 'Sky', 'Blue', 'Violet', 'Pink'];
const BANDS: { name: string; below: number; tier: HudView['mark']['tier']; oneIn: number }[] = [
  { name: 'Ghost', below: 0.06, tier: 'legendary', oneIn: 282 }, // 0.36% of sessions, any hue
  { name: 'Pale', below: 0.2, tier: 'rare', oneIn: 333 }, // 3.6% in all: 1 in 333 for one named hue
  { name: 'Soft', below: 0.5, tier: 'uncommon', oneIn: 58 }, // 20.8%
  { name: 'Rich', below: 0.85, tier: 'common', oneIn: 25 }, // 47.1%
  { name: 'Vivid', below: 1.01, tier: 'common', oneIn: 43 }, // 28.2%
];

/** 32-bit FNV-1a over UTF-16 code units, seeded: the four words a helper id without a UUID's shape is spread into. */
function fnvWord(s: string, seed: number): string {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** A helper's colour: sessionMark's own hash (the UUID's four words XORed, brightness 0.9) over the helper's id; an
 *  id that is not a UUID is first spread into four words, so every helper gets a stable colour of its own. */
export function helperColor(id: string): string {
  const hex = id.replace(/-/g, '').toLowerCase();
  return sessionMark(/^[0-9a-f]{32}$/.test(hex) ? id : [1, 2, 3, 4].map((k) => fnvWord(id, k)).join('')).color;
}

export function sessionMark(id: string): HudView['mark'] {
  const hex = id.replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) return { name: 'Rich Gold', color: '#e6a531', tier: 'common', oneIn: 25 };
  const w = [0, 8, 16, 24].map((i) => parseInt(hex.slice(i, i + 8), 16) >>> 0);
  const x = ((w[0]! ^ w[1]! ^ w[2]! ^ w[3]!) >>> 0) & 0xffffff;
  const r = (x >> 16) & 255, g = (x >> 8) & 255, b = x & 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const f = mx ? (0.9 * 255) / mx : 0;
  const hx = (v: number): string => Math.round(v * f).toString(16).padStart(2, '0');
  const color = mx ? `#${hx(r)}${hx(g)}${hx(b)}` : '#e6e6e6';
  const sat = mx ? (mx - mn) / mx : 0;
  const band = BANDS.find((bd) => sat < bd.below) ?? BANDS[BANDS.length - 1]!;
  if (band.name === 'Ghost') return { name: 'Ghost', color, tier: band.tier, oneIn: band.oneIn };
  const d = mx - mn;
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360 + 15) % 360;
  return { name: `${band.name} ${HUES[Math.floor(h / 30)]}`, color, tier: band.tier, oneIn: band.oneIn };
}
