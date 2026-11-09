// The git readers' pure half (SPEC §9, §0.9): the repo and status shapes, the cache entry's key and freshness, and the
// parsers of git's own text (HEAD, `git diff --shortstat`, `git status --porcelain=v2 --branch`, the rebase files'
// numbers and head-name). src/git/head.ts, cache.ts and status.ts read the files and re-export these; the desktop mod
// runs them too.
import { fnv1a } from './hash.ts';

/** A repo as read from disk (src/git/head.ts findRepo). */
export interface Repo {
  root: string;
  gitDir: string;
  commonDir: string;
  /** The trimmed HEAD text, used to tell when the diff cache is out of date. */
  head: string;
  /** What to show: the branch, another ref without "refs/", or a 7-character sha. */
  branch: string;
  detached: boolean;
}

/**
 * HEAD's text as the repo reads it: the trimmed text, the branch (refs/heads/ dropped, another ref without "refs/", or
 * a detached HEAD's 7-character sha) and whether it is detached; null when it is neither a ref nor a sha.
 */
export function headOf(raw: string): Pick<Repo, 'head' | 'branch' | 'detached'> | null {
  const head = raw.trim();
  let branch: string, detached = false;
  const ref = /^ref:\s*(\S+)$/.exec(head);
  if (ref && ref[1]) branch = ref[1].startsWith('refs/heads/') ? ref[1].slice(11) : ref[1].replace(/^refs\//, '');
  else if (/^[0-9a-f]{40}([0-9a-f]{24})?$/i.test(head)) {
    branch = head.slice(0, 7);
    detached = true;
  } else return null;
  return { head, branch, detached };
}

/** What `git status --porcelain=v2 --branch` counted; ahead and behind are null with no upstream. */
export interface GitStatus {
  changed: number;
  untracked: number;
  conflicts: number;
  ahead: number | null;
  behind: number | null;
}

/** The refresher's status command (after `--no-optional-locks -C <root>`, like the diff's). */
export function statusArgs(root: string): string[] {
  return ['--no-optional-locks', '-C', root, 'status', '--porcelain=v2', '--branch'];
}

/** A line is classified by its first characters only; the rest of a long line is never kept. */
const HEAD = 64;

/** A streaming counter: feed it stdout as it comes, then read the counts with done(). */
export function statusCounter(): { feed(chunk: string): void; done(): GitStatus } {
  const st: GitStatus = { changed: 0, untracked: 0, conflicts: 0, ahead: null, behind: null };
  let line = '';
  const end = (): void => {
    const ab = /^# branch\.ab \+(\d+) -(\d+)\r?$/.exec(line);
    if (ab) {
      st.ahead = Number(ab[1]);
      st.behind = Number(ab[2]);
    } else if (line.startsWith('1 ') || line.startsWith('2 ')) st.changed++;
    else if (line.startsWith('u ')) st.conflicts++;
    else if (line.startsWith('? ')) st.untracked++;
    line = '';
  };
  return {
    feed(chunk: string): void {
      for (let i = 0; i < chunk.length; ) {
        const nl = chunk.indexOf('\n', i), stop = nl < 0 ? chunk.length : nl;
        if (line.length < HEAD) line += chunk.slice(i, Math.min(stop, i + HEAD - line.length));
        if (nl < 0) return;
        end();
        i = nl + 1;
      }
    },
    done(): GitStatus {
      if (line) end();
      return { ...st };
    },
  };
}

/** The counts of a whole status output (the tests and the inline `sync` mode). */
export function parseStatus(out: string): GitStatus {
  const c = statusCounter();
  c.feed(out);
  return c.done();
}

const count = (v: unknown): boolean => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** A cache entry's `st` as read back: the counts when every field is sound, else null. */
export function readStatus(v: unknown): GitStatus | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const ab = (x: unknown): boolean => x === null || count(x);
  if (!count(o.changed) || !count(o.untracked) || !count(o.conflicts) || !ab(o.ahead) || !ab(o.behind)) return null;
  return { changed: o.changed as number, untracked: o.untracked as number, conflicts: o.conflicts as number, ahead: o.ahead as number | null, behind: o.behind as number | null };
}

/** What git is in the middle of: a rebase (step of total, when its files say), a merge or a cherry-pick. */
export interface GitOp {
  kind: 'rebase' | 'merge' | 'pick';
  step: number | null;
  total: number | null;
  /** The branch a rebase works on (rebase's head-name, without refs/heads/), null when it is a detached HEAD or unknown. */
  head: string | null;
}

/** A whole number written by git (`2\n`) in a rebase file's text (null: no file), else null. */
export function opNumber(text: string | null): number | null {
  const m = /^\s*(\d{1,9})\s*$/.exec(text ?? '');
  return m ? Number(m[1]) : null;
}

/** rebase's head-name text: `refs/heads/main` is main; `detached HEAD` (a rebase of a detached HEAD) and anything else, null. */
export function opHeadName(text: string | null): string | null {
  const m = /^refs\/heads\/(\S.*?)\s*$/.exec(text ?? '');
  return m ? m[1]! : null;
}

/** The diff cache entry written by the background refresher (SPEC §9), with the HUD's git status (SPEC §0.9, 0.7.0). */
export interface GitEntry {
  v: 1;
  at: number;
  head: string;
  indexMtimeMs: number | null;
  edits: string;
  added: number;
  removed: number;
  files: number;
  /**
   * The HUD's `git status --porcelain=v2 --branch` counts, written only when the HUD asked (the refresher's `status`
   * argument): null when that git failed, absent when nobody asked. Classic never asks, and an entry without it (one
   * classic or 0.6.0 wrote) is stale for the HUD.
   */
  st?: GitStatus | null;
}

/** The form of a repo root that gitKey hashes (and the HUD's history file records): slashes, no trailing one, lower case. */
export function normRoot(root: string): string {
  return root.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

export function gitKey(root: string): string {
  return fnv1a(normRoot(root));
}

/**
 * A cache entry as read back (anything: the parsed file), or null when it is not one; an `st` that is there but not
 * sound reads as null (git failed).
 */
export function gitEntryOf(v: unknown): GitEntry | null {
  const e = v as GitEntry | null | undefined;
  if (!e || typeof e !== 'object' || e.v !== 1 || typeof e.added !== 'number' || typeof e.removed !== 'number') return null;
  if ('st' in e) e.st = readStatus(e.st);
  return e;
}

/** A commit, a stage or a Claude edit makes the entry stale at once; so does age. */
export function isFresh(e: GitEntry, head: string, indexMtimeMs: number | null, edits: string, now: number, ttl: number): boolean {
  return e.head === head && e.indexMtimeMs === indexMtimeMs && e.edits === edits && now - e.at < ttl && now >= e.at;
}

/** "3 files changed, 1208 insertions(+), 279 deletions(-)"; empty output means clean. */
export function parseShortstat(out: string): { files: number; added: number; removed: number } {
  const n = (re: RegExp): number => Number(re.exec(out)?.[1] ?? 0);
  return { files: n(/(\d+) files? changed/), added: n(/(\d+) insertions?\(\+\)/), removed: n(/(\d+) deletions?\(-\)/) };
}
