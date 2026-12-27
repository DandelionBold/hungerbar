// The totems' one write (SPEC §0.13, 1.2.0): `totem use` makes limits.json forget the windows a used reset refilled. The
// rest, the strict reading of `totems`, what is held, the times and the list operations, is pure and lives in
// src/core/totems.ts (the desktop mod runs it too); this path re-exports it.
import { join } from 'node:path';
import { readJson, writeJson } from './store.ts';
import type { LimitsFile } from './limits.ts';
import { refillsOf, type TotemKind } from './core/totems.ts';

export * from './core/totems.ts';

// ---------------------------------------------------------------------------------------------------------------------
// totem use: limits.json forgets the windows it refilled
// ---------------------------------------------------------------------------------------------------------------------

/**
 * The windows a used reset of this kind refilled that `<acct>/limits.json` still keeps a last-known use for: five_hour,
 * seven_day or both, in the file's names; none when the file is not there or they are null already. Fable's weekly
 * lives in usage.json and is left to the refresher.
 */
export function forgettable(acct: string, kind: TotemKind): Array<'five_hour' | 'seven_day'> {
  const r = refillsOf(kind);
  const f = readJson<LimitsFile>(join(acct, 'limits.json'));
  if (!f || f.v !== 1) return [];
  return ([['five_hour', r.h5], ['seven_day', r.week]] as const).flatMap(([k, on]) => (on && f[k] !== null && f[k] !== undefined ? [k] : []));
}

/**
 * `totem use`: sets the forgettable windows to null in `<acct>/limits.json`, an atomic rewrite only when there is one;
 * the fiveHourNone flag and `at` are kept. The next live render writes the fresh value, and until then a render without
 * live limits draws `?`, not the old use. The windows forgotten.
 */
export function forgetWindows(acct: string, kind: TotemKind): Array<'five_hour' | 'seven_day'> {
  const gone = forgettable(acct, kind);
  if (!gone.length) return [];
  const path = join(acct, 'limits.json');
  writeJson(path, { ...readJson<LimitsFile>(path), ...Object.fromEntries(gone.map((k) => [k, null])) });
  return gone;
}
