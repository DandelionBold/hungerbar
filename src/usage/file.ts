// usage.json, written by the opt-in background refresher and read by the render (SPEC §10, §11). Its shape and when it
// is due are src/core/usage.ts (pure, the desktop mod runs them too), re-exported here; this module reads the file.
import { join } from 'node:path';
import { usageDue, usageOf, type UsageFile } from '../core/usage.ts';
import { lockLive, readJson } from '../store.ts';

export { usageDue, usageOf, usageTtl, type UsageExtra, type UsageFile, type UsageScoped } from '../core/usage.ts';

export const usagePath = (acct: string): string => join(acct, 'usage.json');
export const usageLockPath = (acct: string): string => join(acct, 'usage.lock');

export function readUsage(acct: string): UsageFile | null {
  return usageOf(readJson<UsageFile>(usagePath(acct)));
}

export function usageNeedsRefresh(acct: string, u: UsageFile | null, now: number, ttlSeconds: number, scopedWeekly: boolean, hungry = false): boolean {
  if (!usageDue(u, now, ttlSeconds, scopedWeekly, hungry)) return false;
  return !lockLive(usageLockPath(acct), 30_000, Date.now());
}
