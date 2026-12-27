// When the mod may ask the terminal Hungerbar to refresh usage.json (the owner's ruling of 2026-11-15: "read from the
// CLI's cache, with hungerbar refresh usage. No OAuth from the mod"). The engine gives a mod only the five_hour and
// seven_day windows, so the per-model weekly figures (Fable's) come from usage.json alone, and that file is only as new
// as the terminal's last fetch. This module decides, from text the mod read, whether the reading is old and whether the
// terminal's own rules allow a fetch: its opt-in (network.usageApi through usageEnabled, which is also off while
// non-essential traffic is off) and its back-off (usage.json's lockUntil after a refused, limited or failed fetch). The
// mod itself never fetches and never reads a credential: it only runs the terminal's `hungerbar refresh usage`.
// Pure: no clock, no I/O.
import { usageEnabled } from '../core/config.ts';
import { offline, type Env } from '../core/env.ts';
import { usageOf } from '../core/usage.ts';
import { loadDesktopConfig, parseText } from './sources.ts';

/** usage.json older than this asks for a refresh. */
export const USAGE_OLD_SECS = 10 * 60;

/** What the mod read and knows, for one decision. */
export interface UsageRefreshInput {
  /** usage.json's and hungerbar.json's text, null when missing or unreadable. */
  usageText: string | null;
  configText: string | null;
  env: Env;
  /** Epoch seconds. */
  now: number;
}

/** The decision. ageMin: usage.json's age in whole minutes (null: no file, no time, or a time ahead). */
export interface UsageRefreshPlan {
  ageMin: number | null;
  /** The reading is older than USAGE_OLD_SECS, from the future, or missing. */
  old: boolean;
  /** The terminal's rules allow a fetch now. */
  allowed: boolean;
  /** Why not, in words a person reads ('' when allowed). */
  why: string;
}

/** A plain age: "4 min", "19 h", "3 days". */
export function agoWords(min: number): string {
  return min < 90 ? `${min} min` : min < 2880 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} days`;
}

export function usageRefreshPlan(x: UsageRefreshInput): UsageRefreshPlan {
  const { cfg } = loadDesktopConfig(x.configText, x.env, null);
  const v = parseText(x.usageText), u = v === undefined ? null : usageOf(v);
  const ageMin = u && u.at <= x.now ? Math.floor((x.now - u.at) / 60) : null;
  const old = !u || u.at > x.now || x.now - u.at >= USAGE_OLD_SECS;
  const no = (why: string): UsageRefreshPlan => ({ ageMin, old, allowed: false, why });
  if (offline(x.env)) return no('non-essential traffic is off here');
  if (!usageEnabled(cfg, x.env)) return no("the terminal's usage option is off");
  if (u && u.lockUntil > x.now) return no(`the usage API asked to wait ${agoWords(Math.max(1, Math.ceil((u.lockUntil - x.now) / 60)))}`);
  return { ageMin, old, allowed: true, why: '' };
}

/** The words for /hb status and Debug: "Fable reading: 19 h old; refresh: not allowed (the terminal's usage option is off)". */
export function usageRefreshWords(p: UsageRefreshPlan, refresh: string): string {
  const age = p.ageMin === null ? 'no time known' : p.ageMin < 1 ? 'new' : `${agoWords(p.ageMin)} old`;
  return `Fable reading: ${age}; refresh: ${refresh}`;
}
