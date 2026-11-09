// The PR status's pure half (SPEC §0.9, 0.7.0): what the HUD draws of a pull request, gh's JSON read down to it, the
// cache entry's shape and freshness, and the git config's remote hosts. src/pr/gh.ts and cache.ts run gh and read the
// files, and re-export these; the desktop mod runs them too.
import type { Env } from './env.ts';
import { normRoot, type Repo } from './git.ts';


/** What the HUD draws of a pull request. */
export interface PrInfo {
  /** Its number, 1 to MAX_PR. */
  n: number;
  state: 'open' | 'draft' | 'merged' | 'closed';
  /** The checks on its head commit: failed, running (one still waits or runs) or passed; null when it has none. */
  ci: 'running' | 'passed' | 'failed' | null;
  /** The review decision: approved, changes requested, or null (none needed yet, or none given). */
  review: 'approved' | 'changes' | null;
  /** GitHub says it conflicts with its base branch (mergeable CONFLICTING). */
  conflict: boolean;
}

/** Why an entry says what it says: ok (a PR), none (no PR for the branch) or why gh could not tell. */
export type PrWhy = 'ok' | 'none' | 'auth' | 'no-gh' | 'no-github' | 'error' | 'timeout' | 'parse';
export const PR_WHYS: readonly PrWhy[] = ['ok', 'none', 'auth', 'no-gh', 'no-github', 'error', 'timeout', 'parse'];

/** The largest PR number drawn: 9 digits keep the badge at most 19 cells, so a cut branch always keeps 10 (gitstate.ts). */
export const MAX_PR = 999_999_999;
/** gh's JSON is read up to this size (a PR with hundreds of checks is well under it); more is a parse error. */
export const MAX_OUT = 4 << 20;

export const PR_FIELDS = 'number,state,isDraft,mergeable,reviewDecision,statusCheckRollup';
export const PR_ARGS: readonly string[] = ['pr', 'view', '--json', PR_FIELDS];

/** What a gh run answered, as classify reads it (src/proc.ts RunResult has this shape). */
export interface RunAnswer {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

const PASS = new Set(['SUCCESS', 'NEUTRAL', 'SKIPPED']);
const FAIL = new Set(['ERROR', 'FAILURE', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE']);

/**
 * The checks' sum, from statusCheckRollup: a status (StatusContext) by its state, a check run by its conclusion once
 * COMPLETED, else by its status. Any failure: failed; else any other state (queued, waiting, in progress, expected,
 * pending, stale): running; else passed. null with no checks.
 */
export function rollup(v: unknown): PrInfo['ci'] {
  if (!Array.isArray(v)) return null;
  let n = 0, failing = 0, pending = 0;
  for (const c of v) {
    if (!isObj(c)) continue;
    const state = str(c.state) || (c.status === 'COMPLETED' ? str(c.conclusion) : str(c.status));
    n++;
    if (FAIL.has(state)) failing++;
    else if (!PASS.has(state)) pending++;
  }
  return !n ? null : failing ? 'failed' : pending ? 'running' : 'passed';
}

/** gh's JSON as the HUD's facts, or null when it is not a pull request gh describes. */
export function parsePr(v: unknown): PrInfo | null {
  if (!isObj(v)) return null;
  const n = v.number;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_PR) return null;
  const s = v.state;
  const state: PrInfo['state'] | null = s === 'MERGED' ? 'merged' : s === 'CLOSED' ? 'closed' : s === 'OPEN' ? (v.isDraft === true ? 'draft' : 'open') : null;
  if (!state) return null;
  const review = v.reviewDecision === 'APPROVED' ? 'approved' : v.reviewDecision === 'CHANGES_REQUESTED' ? 'changes' : null;
  return { n, state, ci: rollup(v.statusCheckRollup), review, conflict: v.mergeable === 'CONFLICTING' };
}

/**
 * What one gh run says. Exit 0 with a PR in its JSON: ok. gh's own words decide the rest: no PR for the branch (none),
 * a login that is missing or refused (auth; gh exits 4 without one) and no GitHub remote it knows (no-github); a
 * timeout, unreadable JSON and anything else are passing troubles.
 */
export function classify(r: RunAnswer): { why: PrWhy; pr: PrInfo | null } {
  if (r.timedOut) return { why: 'timeout', pr: null };
  if (r.code === 0) {
    let pr: PrInfo | null = null;
    try { pr = parsePr(JSON.parse(r.stdout)); } catch { /* parse */ }
    return pr ? { why: 'ok', pr } : { why: 'parse', pr: null };
  }
  const err = r.stderr;
  if (r.code === 4 || /gh auth login|HTTP 401|Bad credentials/i.test(err)) return { why: 'auth', pr: null };
  if (/no (open )?pull requests? found/i.test(err)) return { why: 'none', pr: null };
  if (/none of the git remotes configured for this repository|not a git repository/i.test(err)) return { why: 'no-github', pr: null };
  return { why: 'error', pr: null };
}


export interface PrEntry {
  v: 1;
  /** normRoot of the repo's root, and the branch: a hash that collides reads as no entry. */
  root: string;
  branch: string;
  at: number;
  prAt: number;
  pr: PrInfo | null;
  why: PrWhy;
}

export const PR_TTL = 60;
export const PR_TTL_LONG = 600;
export const PR_SHOW_MAX = 3600;
export const PR_LOCK_STALE_MS = 30_000;
export const PR_TIMEOUT_MS = 10_000;

const time = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** HEAD is on a local branch (refs/heads/…): not detached, and not some other ref, which gh could not find a PR for. */
export function onBranch(repo: Pick<Repo, 'head' | 'detached'>): boolean {
  return !repo.detached && /^ref:\s*refs\/heads\/\S/.test(repo.head);
}

/** A stored PR as read back: the facts when every field is sound, else null. */
export function readPr(v: unknown): PrInfo | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const n = o.n;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > MAX_PR) return null;
  if (o.state !== 'open' && o.state !== 'draft' && o.state !== 'merged' && o.state !== 'closed') return null;
  if (o.ci !== null && o.ci !== 'running' && o.ci !== 'passed' && o.ci !== 'failed') return null;
  if (o.review !== null && o.review !== 'approved' && o.review !== 'changes') return null;
  if (typeof o.conflict !== 'boolean') return null;
  return { n, state: o.state, ci: o.ci, review: o.review, conflict: o.conflict };
}

/** An entry as read back (anything: the parsed file) for this repo and branch, or null when it is not one, or another repo's or branch's. */
export function prEntryOf(v: unknown, root: string, branch: string): PrEntry | null {
  const e = v as Record<string, unknown> | null | undefined;
  if (!e || typeof e !== 'object' || e.v !== 1 || e.root !== normRoot(root) || e.branch !== branch || !time(e.at) || !time(e.prAt)) return null;
  if (!PR_WHYS.includes(e.why as PrWhy)) return null;
  const pr = e.pr === null ? null : readPr(e.pr);
  if (e.pr !== null && !pr) return null;
  return { v: 1, root: e.root, branch, at: e.at, prAt: e.prAt, pr, why: e.why as PrWhy };
}

/** How long an answer stands: 10 minutes when gh is missing, not logged in or sees no GitHub remote, else 60 s. */
export function prTtl(why: PrWhy): number {
  return why === 'no-gh' || why === 'auth' || why === 'no-github' ? PR_TTL_LONG : PR_TTL;
}

export function prFresh(e: PrEntry, now: number): boolean {
  return now >= e.at && now - e.at < prTtl(e.why);
}

/** The PR to draw: the entry's, while it was confirmed under an hour ago. */
export function prShown(e: PrEntry | null, now: number): PrInfo | null {
  return e && e.pr && now >= e.prAt && now - e.prAt < PR_SHOW_MAX ? e.pr : null;
}

/** The host of a remote URL (`https://host/…`, `ssh://user@host:22/…`, `user@host:path`), lower case; null for a path. */
export function urlHost(url: string): string | null {
  const u = url.trim();
  const scheme = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/]*@)?(\[[^\]]*\]|[^/:?#]*)/i.exec(u);
  if (scheme) return scheme[1]!.toLowerCase() || null;
  const scp = /^(?:[^@/:]+@)?([^/:]+):(?!\/\/)/.exec(u);
  // a Windows drive (C:\repo, C:/repo) is a path, not a host
  return scp && !/^[a-z]$/i.test(scp[1]!) ? scp[1]!.toLowerCase() : null;
}

/**
 * Whether git config text (a repo's `<commonDir>/config`) has a remote on GitHub: a remote's url or pushurl whose host
 * names GitHub (github.com, an ssh alias such as github-work, a GitHub Enterprise host such as github.example.com), is
 * a *.ghe.com host, or is GH_HOST.
 */
export function githubRemoteText(text: string, env: Env): boolean {
  const ghHost = (env.GH_HOST ?? '').trim().toLowerCase();
  let inRemote = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const section = /^\[\s*([^\s\]"]+)/.exec(line);
    if (section) {
      inRemote = section[1]!.toLowerCase() === 'remote';
      continue;
    }
    if (!inRemote) continue;
    const kv = /^(url|pushurl)\s*=\s*(.*)$/i.exec(line);
    if (!kv) continue;
    const host = urlHost(kv[2]!.replace(/^"(.*)"$/, '$1'));
    if (host && (host.includes('github') || host.endsWith('.ghe.com') || host === ghHost)) return true;
  }
  return false;
}
