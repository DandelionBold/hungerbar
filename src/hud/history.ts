// The HUD's git-terrain history (plan §6): the per-session, per-repo file that remembers the last two hours in
// quarter-hour buckets, and the gold column a commit leaves. The render steps it once per HUD render, in-process, from
// the bytes git appended to `<gitDir>/logs/HEAD` since the last render: no git process, no refs or packed-refs read.
//   stepHistory   the step itself, pure apart from the LogSource it is handed (an in-memory one in the tests); it is
//                 src/core/history.ts (Uint8Array, no Buffer: the desktop mod runs it too), re-exported here
//   fileLog       the LogSource over the real logs/HEAD: one stat, then positioned reads of at most 64 KiB + 1 or 4 KiB
//   diskHistory   reads the saved file, steps it and pushes the write (only when something changed) onto the render's
//                 `after` list, which runs after stdout
// Bounds per render: 1 stat, 1 read of the ~300-byte file, at most 64 KiB + 1 bytes of reflog (only when it grew on the
// same branch) and then at most 4 KiB to re-anchor, at most one small write after stdout, 0 processes.
// Deliberate deviations from the spec's CACHE UPDATE (test/reference/hud4-cache.mjs cacheStep), each pinned by
// hud.history.test.ts: a `commit (merge):` line is no commit (round-6 issue 3); only the appended window is read, so a
// shrunk log, an append over 64 KiB, a window that does not continue from the saved line and a repo switch see no
// commit (issues 1, 2 and the unbounded read); an unborn repo's first commit is seen through the empty-log anchor
// (issue 5). A log emptied by reflog expire or gc keeps its saved head, so the first commit after it is seen, as in
// cacheStep. The buckets themselves follow cacheStep exactly.
import { closeSync, openSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stepHistory, type LogSource, type StepOut } from '../core/history.ts';
import { gitKey, normRoot } from '../git/cache.ts';
import type { Repo } from '../git/head.ts';
import { readJson, writeJson } from '../store.ts';
import type { Hist } from './input.ts';

export * from '../core/history.ts';

export const histPath = (cacheDir: string, sid: string, root: string): string => join(cacheDir, 'hud', `${sid}.${gitKey(root)}.json`);

/** logs/HEAD on disk: stat now, open on the first read, close() when done. A failed stat throws (diskHistory: no history). */
export function fileLog(path: string): LogSource & { close(): void } {
  const size = statSync(path, { throwIfNoEntry: false })?.size ?? 0;
  let fd: number | undefined;
  return {
    size,
    read(from: number, to: number): Buffer | null {
      try {
        fd ??= openSync(path, 'r');
        const buf = Buffer.allocUnsafe(Math.max(0, to - from));
        let n = 0;
        while (n < buf.length) {
          const k = readSync(fd, buf, n, buf.length - n, from + n);
          if (k === 0) break;
          n += k;
        }
        return buf.subarray(0, n);
      } catch {
        return null;
      }
    },
    close(): void {
      if (fd !== undefined) try { closeSync(fd); } catch { /* already closed */ }
    },
  };
}

export interface DiskHistory {
  cacheDir: string;
  sid: string | null;
  repo: Repo | undefined;
  branch: string | null;
  add: number;
  del: number;
  now: number;
  /** The render's hooks that run after stdout: the write goes here. */
  after: Array<() => void>;
  /** false (preview, --payload, doctor): read, never write. */
  persist: boolean;
  /** Test hook: how logs/HEAD is opened (the bounded-read tests count the bytes). */
  open?: (path: string) => LogSource & { close(): void };
}

/**
 * This render's history (plan §6): null outside a repo or with no session key. The changed file is written by a hook on
 * `after`, so the write never delays the line; a render killed before it loses only that write, and the next render
 * reads the same appended window again.
 */
export function diskHistory(o: DiskHistory): Hist | null {
  if (!o.repo || o.branch === null || !o.sid) return null;
  const root = normRoot(o.repo.root), path = histPath(o.cacheDir, o.sid, o.repo.root);
  let r: StepOut;
  try {
    const log = (o.open ?? fileLog)(join(o.repo.gitDir, 'logs', 'HEAD'));
    try {
      r = stepHistory(readJson<unknown>(path), { now: o.now, root, branch: o.branch, add: o.add, del: o.del }, log);
    } finally {
      log.close();
    }
  } catch {
    return null;
  }
  if (r.changed && o.persist) {
    const next = r.next;
    o.after.push(() => {
      try { writeJson(path, next); } catch { /* the next render tries again */ }
    });
  }
  return r.hist;
}
