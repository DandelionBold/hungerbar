// The HUD's git state (SPEC §0.9, 0.7.0): what one background `git status --porcelain=v2 --branch` says, counted, and
// what the git dir's own files say is in progress, read in the render with no process.
//   - The status runs in the git refresher (refresh.ts), next to the diff, only for the HUD, and lands in the same cache
//     entry as `st`. Its output is counted as it streams in, so a huge tree costs no memory: `1` and `2` entries are
//     changed files (staged or not, renames included), `u` entries are conflicts, `?` entries are untracked (as git
//     status lists them: a new folder counts once, and status.showUntrackedFiles=no shows none), and `# branch.ab +A -B`
//     is the upstream's ahead and behind (absent with no upstream).
//   - In progress (readOp): a rebase (rebase-merge/, or rebase-apply/ unless it is `git am`), with its step from
//     msgnum/end or next/last and the branch it rebases from head-name; else a merge (MERGE_HEAD); else a cherry-pick
//     (CHERRY_PICK_HEAD). The order is git-prompt.sh's. They live in the per-worktree git dir.
// The counter, the shapes and the parsers of those files' text are src/core/git.ts (pure, the desktop mod runs them
// too), re-exported here; this module reads the git dir.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { opHeadName, opNumber, type GitOp } from '../core/git.ts';
import { statSafe } from '../store.ts';

export { parseStatus, readStatus, statusArgs, statusCounter, type GitOp, type GitStatus } from '../core/git.ts';

function text(p: string): string | null {
  try {
    const st = statSync(p, { throwIfNoEntry: false });
    return st && st.isFile() && st.size <= 4096 ? readFileSync(p, 'utf8') : null;
  } catch {
    return null;
  }
}
// statSafe: the git dir may come from a .git file's gitdir line, and a bad one must not end the render
const isDir = (p: string): boolean => statSafe(p)?.isDirectory() ?? false;
const isFile = (p: string): boolean => statSafe(p)?.isFile() ?? false;
/** A whole number written by git (`2\n`), else null. */
const int = (p: string): number | null => opNumber(text(p));
/** rebase's head-name: `refs/heads/main` is main; `detached HEAD` (a rebase of a detached HEAD) and anything else, null. */
const headName = (p: string): string | null => opHeadName(text(p));

/**
 * What is in progress in this worktree, from its git dir's files, or null: 4 stats when nothing is, a few more and at most
 * 3 small reads (4 KiB each) during a rebase, no process. A step and total are kept only when both read as whole numbers.
 */
export function readOp(gitDir: string): GitOp | null {
  const step = (a: string, b: string, dir: string): Pick<GitOp, 'step' | 'total'> => {
    const s = int(join(dir, a)), t = int(join(dir, b));
    return s !== null && t !== null ? { step: s, total: t } : { step: null, total: null };
  };
  const rm = join(gitDir, 'rebase-merge');
  if (isDir(rm)) return { kind: 'rebase', ...step('msgnum', 'end', rm), head: headName(join(rm, 'head-name')) };
  const ra = join(gitDir, 'rebase-apply');
  if (isDir(ra)) {
    if (isFile(join(ra, 'applying'))) return null;                    // git am: not a rebase
    return { kind: 'rebase', ...step('next', 'last', ra), head: headName(join(ra, 'head-name')) };
  }
  if (isFile(join(gitDir, 'MERGE_HEAD'))) return { kind: 'merge', step: null, total: null, head: null };
  if (isFile(join(gitDir, 'CHERRY_PICK_HEAD'))) return { kind: 'pick', step: null, total: null, head: null };
  return null;
}
