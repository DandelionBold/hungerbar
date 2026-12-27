// The PR status cache (SPEC §0.9, 0.7.0): one small entry per repo and branch, written by the background refresher
// (refresh.ts) and read by the render, stale-while-revalidate. The render reads files only: the entry, and, when it is
// stale, the repo's git config to see that a remote is on GitHub before it asks the refresher for a new answer.
//   - `<cacheDir>/pr/<fnv1a(root + "\n" + branch)>.json`: {v:1, root, branch, at, prAt, pr, why}. `at` is when gh last
//     answered (or failed), `prAt` when `pr` was last confirmed. A passing trouble (a timeout, a network error) keeps
//     the last PR and its prAt, so the badge does not blink out while the network does.
//   - Fresh for PR_TTL (60 s) after `at`, or PR_TTL_LONG (10 min) when gh is missing, not logged in or sees no GitHub
//     remote. A PR is drawn while prAt is under PR_SHOW_MAX (an hour) old, stale or not; after that, nothing.
// The entry's shape, its reading and freshness and the remote hosts' rule are src/core/pr.ts (pure, the desktop mod runs
// them too), re-exported here; this module reads the files.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { githubRemoteText, prEntryOf, type PrEntry } from '../core/pr.ts';
import type { Env } from '../env.ts';
import { normRoot } from '../git/cache.ts';
import { fnv1a, readJson } from '../store.ts';

export {
  onBranch, PR_LOCK_STALE_MS, PR_SHOW_MAX, PR_TIMEOUT_MS, PR_TTL, PR_TTL_LONG, prEntryOf, prFresh, prShown, prTtl, readPr, urlHost, type PrEntry,
} from '../core/pr.ts';

const key = (root: string, branch: string): string => fnv1a(normRoot(root) + '\n' + branch);
export const prPath = (cacheDir: string, root: string, branch: string): string => join(cacheDir, 'pr', key(root, branch) + '.json');
export const prLockPath = (cacheDir: string, root: string, branch: string): string => join(cacheDir, 'pr', key(root, branch) + '.lock');

/** The entry for this repo and branch, or null when it is missing, not one, or another repo's or branch's. */
export function readPrEntry(cacheDir: string, root: string, branch: string): PrEntry | null {
  return prEntryOf(readJson<Record<string, unknown>>(prPath(cacheDir, root, branch)), root, branch);
}

/**
 * Whether a remote of the repo is on GitHub, from `<commonDir>/config` (read up to 64 KiB, no process): a remote's url
 * or pushurl whose host names GitHub (github.com, an ssh alias such as github-work, a GitHub Enterprise host such as
 * github.example.com), is a *.ghe.com host, or is GH_HOST.
 */
export function githubRemote(commonDir: string, env: Env): boolean {
  let text: string;
  try {
    const p = join(commonDir, 'config');
    const st = statSync(p, { throwIfNoEntry: false });
    if (!st || !st.isFile() || st.size > 65536) return false;
    text = readFileSync(p, 'utf8');
  } catch {
    return false;
  }
  return githubRemoteText(text, env);
}
