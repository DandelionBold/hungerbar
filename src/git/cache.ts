// The diff cache entry written by the background refresher (SPEC §9), with the HUD's git status (SPEC §0.9, 0.7.0). The
// entry's shape, key, freshness and the shortstat parser are src/core/git.ts (pure, the desktop mod runs them too),
// re-exported here; this module finds the entry on disk.
import { join } from 'node:path';
import { gitEntryOf, gitKey, type GitEntry } from '../core/git.ts';
import { readJson } from '../store.ts';

export { gitKey, isFresh, normRoot, parseShortstat, type GitEntry } from '../core/git.ts';

export function entryPath(cacheDir: string, root: string): string {
  return join(cacheDir, 'git', gitKey(root) + '.json');
}

export function lockPath(cacheDir: string, root: string): string {
  return join(cacheDir, 'git', gitKey(root) + '.lock');
}

/** The entry, or null when it is missing or not one; an `st` that is there but not sound reads as null (git failed). */
export function readEntry(cacheDir: string, root: string): GitEntry | null {
  return gitEntryOf(readJson<GitEntry>(entryPath(cacheDir, root)));
}
