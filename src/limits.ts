// 5h and weekly limits: stdin first, then the last-known values for this account (SPEC §5, §10). The rules are
// src/core/limits.ts (pure, the desktop mod runs them too); this module reads and writes limits.json around them.
import { join } from 'node:path';
import { stepLimits, type Evidence, type Limits, type LimitsFile } from './core/limits.ts';
import type { Payload } from './payload.ts';
import { readJson, writeJson } from './store.ts';

export * from './core/limits.ts';

/**
 * Resolves both windows (src/core/limits.ts stepLimits, whose comment gives the rules) against `<acct>/limits.json`,
 * which is written only when it changes, a window came on stdin and `persist` is set.
 */
export function resolveLimits(p: Payload, acct: string, now: number, persist: boolean, evidence: Evidence = {}): Limits {
  const path = join(acct, 'limits.json');
  const r = stepLimits(p, readJson<LimitsFile>(path), now, evidence);
  if (persist && r.write) {
    try { writeJson(path, r.next); } catch { /* a read-only cache dir only costs the fallback */ }
  }
  return r.limits;
}
