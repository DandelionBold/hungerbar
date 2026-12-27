// usage.json's pure half (SPEC §10, §11): its shape, when it is due for a refresh (but for the lock), and the reading of
// the usage API's answer into it. src/usage/file.ts and refresh.ts read, fetch and write it, and re-export these; the
// desktop mod runs them too.

export interface UsageExtra {
  enabled: boolean;
  usedCents: number;
  limitCents: number | null;
  currency: string;
}

export interface UsageScoped {
  name: string;
  pct: number;
  resets_at: number | null;
}

export interface UsageFile {
  v: 1;
  at: number;
  extra: UsageExtra | null;
  scoped: UsageScoped[];
  /** No refresh before this time (401/403, 429 or a transient error). */
  lockUntil: number;
  error?: string;
  /**
   * The answer's five_hour (1.2.1): true when it was null (the account has no 5-hour window, as an Ultra plan's answer
   * shows), false when it was a window; absent when the answer had no five_hour key or before 1.2.1. limits.ts reads it.
   */
  fiveHourNone?: boolean;
}

/** A parsed usage.json, or null when it is not one (version 1 with a numeric `at`). */
export function usageOf(v: unknown): UsageFile | null {
  const u = v as UsageFile | null | undefined;
  return u && u.v === 1 && typeof u.at === 'number' ? u : null;
}

/**
 * ttlSeconds (180 s) normally; an hour while there is nothing on the line that changes often: extra usage off,
 * scopedWeekly off, and no limit hungry (limits.ts hungry: 10% left or less, 1.1.0).
 */
export function usageTtl(u: UsageFile | null, ttlSeconds: number, scopedWeekly: boolean, hungry = false): number {
  return u && !u.extra?.enabled && !scopedWeekly && !hungry ? Math.max(ttlSeconds, 3600) : ttlSeconds;
}

/** The file asks for a fetch at `now` (no lockUntil ahead, older than its TTL, or from a clock ahead), the refresh lock aside. */
export function usageDue(u: UsageFile | null, now: number, ttlSeconds: number, scopedWeekly: boolean, hungry = false): boolean {
  if (u && u.lockUntil > now) return false;
  if (u && now - u.at < usageTtl(u, ttlSeconds, scopedWeekly, hungry) && now >= u.at) return false;
  return true;
}

export interface ApiLimit {
  kind?: unknown;
  percent?: unknown;
  resets_at?: unknown;
  scope?: { model?: { display_name?: unknown } | null } | null;
}

export interface ApiBody {
  five_hour?: unknown;
  extra_usage?: { is_enabled?: unknown; used_credits?: unknown; monthly_limit?: unknown; currency?: unknown } | null;
  limits?: unknown;
}

/** usage.json's fiveHourNone, only when there is a word. */
export const word = (v: boolean | undefined): { fiveHourNone?: boolean } => (typeof v === 'boolean' ? { fiveHourNone: v } : {});

export const numOr = (v: unknown, d: number | null): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** The answer's five_hour (1.2.1): null is no 5-hour window (true), an object is one (false), anything else no word. */
export function fiveHourWord(body: ApiBody): boolean | undefined {
  if (!body || typeof body !== 'object' || !('five_hour' in body)) return undefined;
  const f = body.five_hour;
  return f === null ? true : typeof f === 'object' && !Array.isArray(f) ? false : undefined;
}

export function parseBody(body: ApiBody): { extra: UsageExtra | null; scoped: UsageScoped[] } {
  const x = body.extra_usage;
  const extra: UsageExtra | null = x
    ? {
        enabled: x.is_enabled === true,
        usedCents: numOr(x.used_credits, 0) ?? 0,
        limitCents: numOr(x.monthly_limit, null),
        currency: typeof x.currency === 'string' && x.currency ? x.currency : 'USD',
      }
    : null;
  const scoped: UsageScoped[] = [];
  if (Array.isArray(body.limits)) {
    for (const l of body.limits as ApiLimit[]) {
      const name = l?.scope?.model?.display_name;
      if (l?.kind !== 'weekly_scoped' || typeof name !== 'string' || !name) continue;
      const t = typeof l.resets_at === 'string' ? Date.parse(l.resets_at) : NaN;
      // An entry with percent 0 and no reset that names a model is real data (ccstatusline's rule).
      scoped.push({ name, pct: numOr(l.percent, 0) ?? 0, resets_at: Number.isFinite(t) ? Math.floor(t / 1000) : null });
    }
  }
  return { extra, scoped };
}
