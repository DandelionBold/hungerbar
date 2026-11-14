// The rules the Day & Night spans draw (mix.ts), as plain answers: mix.ts calls them, so the terminal's bytes are these
// rules' and nothing else's, and the desktop mod's view (src/desktop/view.ts) reads the same answers. Kept out of
// mix.ts, whose exports are the oracle's own functions (hud.oracle.test.ts).
import type { CacheSit } from './input.ts';
import { B2 } from './mix.ts';
import { divmod, pyFixed, pyRound, pyStr } from './py.ts';

/** The warm cache's bubbles of ten: full, draining (0 or 1) and spent, and the m:ss left (f2Line1). */
export function bubbles(c: Pick<CacheSit, 'ttl_left' | 'ttl'>): { full: number; drain: number; spent: number; mm: number; ss: number } {
  const left = c.ttl_left / (c.ttl / 10);
  const full = Math.trunc(left), drain = left - full > 1e-9 ? 1 : 0, spent = 10 - full - drain;
  const [mm, ss] = divmod(c.ttl_left, 60);
  return { full, drain, spent, mm, ss };
}
/** The XP bar's lit cells of 46 for the context % used (f2Line3). */
export const xpFill = (pct: number): number => pyRound(pct * B2 / 100);
/** The week's % is drawn red at 10% left or less (f2Line2). */
export const weekLow = (left: number): boolean => left <= 10;
/** A count as a well or the compaction box draws it: 100 or more is a yellow 99 (f2Well, f2Line2). */
export const capCount = (n: number): { text: string; capped: boolean } => (n < 100 ? { text: pyStr(n), capped: false } : { text: '99', capped: true });
/** The gold's count for a cost above $0: whole dollars, at least 1 (f2Gold). */
export const goldCount = (cost: number): number => Math.max(1, Math.trunc(cost));
/** The context's tokens as its label writes them ('0', '81k'). */
export const ctxTokens = (k: number): string => (k === 0 ? '0' : `${pyStr(Math.floor(k / 1000))}k`);
/** The context window as its label writes it ('200k', '1.0M'). */
export const ctxWindow = (win: number): string => (win >= 1000000 ? `${pyFixed(win / 1e6, 1)}M` : `${pyStr(Math.floor(win / 1000))}k`);
