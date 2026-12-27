// Lazy, incremental transcript reader, used when a stdin field is missing (SPEC §5) and for the HUD's prompt and
// compaction counts (plan §7). A render reads at most TX_BUDGET new bytes; a bigger delta keeps the saved summary and
// asks for the detached `hungerbar refresh transcript` worker, which folds the rest under a lock. Asked with `agents`
// (SPEC §0.12, 1.1.0), the worker also looks at the session's subagents folder for the HUD's agents at work: the names
// and mtimes of its agent files, never what is in them (agentMtimes). The render itself reads no folder.
// The state, the fold and the summary are src/core/transcript.ts (pure, the desktop mod runs them too), re-exported
// here; this module reads the transcript and the subagents folder.
import { closeSync, fstatSync, opendirSync, openSync, readSync, utimesSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import {
  AGENTS_ENTRIES, AGENTS_FLOWS, AGENTS_KEPT, AGENTS_STATS, foldBytes, freshTx, summarize, TX_BUDGET, TX_ID, TX_LOCK_STALE_MS, txId, type TxState,
  type TxSummary,
} from './core/transcript.ts';
import { readJson, statSafe, tryLock, unlock, writeJson } from './store.ts';

export * from './core/transcript.ts';

const CHUNK = 4 * 1024 * 1024;
/** An agent's transcript: agent-<id>.jsonl (its .meta.json and .prefix.json beside it are not counted). */
const AGENT_FILE = /^agent-[\w-]{1,128}\.jsonl$/;
const FLOW_DIR = /^wf_[\w-]{1,128}$/;

export const txStatePath = (cacheDir: string, id: string): string => join(cacheDir, 'transcript', id + '.json');
export const txLockPath = (cacheDir: string, id: string): string => join(cacheDir, 'transcript', id + '.lock');

/**
 * The subagents folder of a transcript (1.1.0): the folder beside it named after the file without `.jsonl`, which
 * Claude Code names after the session id, as it names the transcript (`<dir>/<session>.jsonl`, `<dir>/<session>/subagents`).
 */
export const subagentsDir = (transcript: string): string => join(dirname(transcript), basename(transcript, '.jsonl'), 'subagents');

/**
 * The first `max` entry names of a folder that `keep` matches, as the folder lists them (none when it cannot be read): a
 * name it does not match is skipped and does not count.
 */
function names(dir: string, max: number, keep: RegExp): string[] {
  const out: string[] = [];
  try {
    const d = opendirSync(dir);
    try {
      for (let e = d.readSync(); e !== null && out.length < max; e = d.readSync()) if (keep.test(e.name)) out.push(e.name);
    } finally {
      d.closeSync();
    }
  } catch { /* no folder (no agent has run), or one that cannot be read: no agents */ }
  return out;
}

/**
 * The newest agent files' mtimes in a subagents folder (1.1.0), in seconds, newest first, at most AGENTS_KEPT: its own
 * agent-<id>.jsonl files (plain subagents), then those of its workflows/wf_<id> folders (a workflow's agents), the
 * newest folder first. Bounded: at most AGENTS_ENTRIES agent files per folder and AGENTS_ENTRIES workflow folders
 * listed (each counted after the name filter), the newest AGENTS_FLOWS of those read, and AGENTS_STATS stats in all,
 * each through statSafe (`statPath`, which the tests count); only names and mtimes are read, never a file. A missing
 * folder is no agents, silently.
 */
export function agentMtimes(sub: string, statPath: typeof statSafe = statSafe): number[] {
  const out: number[] = [];
  let stats = 0;
  const stat = (p: string): ReturnType<typeof statSafe> => (stats++ < AGENTS_STATS ? statPath(p) : undefined);
  const files = (dir: string): void => {
    for (const name of names(dir, AGENTS_ENTRIES, AGENT_FILE)) {
      const s = stat(join(dir, name));
      if (s?.isFile()) out.push(Math.floor(s.mtimeMs / 1000));
    }
  };
  files(sub);
  const flows = join(sub, 'workflows');
  const found = names(flows, AGENTS_ENTRIES, FLOW_DIR)
    .flatMap((n) => { const s = stat(join(flows, n)); return s?.isDirectory() ? [{ n, at: s.mtimeMs }] : []; });
  for (const f of found.sort((a, b) => b.at - a.at).slice(0, AGENTS_FLOWS)) files(join(flows, f.n));
  return out.sort((a, b) => b - a).slice(0, AGENTS_KEPT);
}

/** The saved state when it is this transcript's v2 state and the file has not shrunk; else a fresh one (a v1 file is rescanned). */
function load(statePath: string, path: string, size: number): { st: TxState; saved: TxState | null } {
  const saved = readJson<TxState>(statePath);
  const ok = saved && saved.v === 2 && saved.path === path && saved.offset <= size;
  return ok ? { st: saved, saved } : { st: freshTx(path), saved: null };
}

/**
 * Folds the complete lines in [st.offset, size), reading at most `max` bytes, or more only while one line is longer
 * than that. Returns the bytes consumed: 0 when no complete line has been written yet (it is left for the next read).
 */
function advance(fd: number, st: TxState, size: number, max: number): number {
  let want = Math.min(max, size - st.offset);
  for (;;) {
    const buf = Buffer.alloc(want);
    let got = 0;
    while (got < want) {
      const k = readSync(fd, buf, got, want - got, st.offset + got);
      if (k <= 0) break;
      got += k;
    }
    const used = foldBytes(st, buf.subarray(0, got));
    if (used > 0) {
      st.offset += used;
      return used;
    }
    if (got < want || st.offset + want >= size) return 0;
    want = Math.min(want * 2, size - st.offset);
  }
}

/**
 * Reads only the bytes added since the last render, cut at the last complete line. When more than TX_BUDGET bytes are
 * new, nothing is read: the saved summary comes back with needsWorker set (zero counts on a fresh state).
 */
export function readTranscript(path: string, sessionId: string | null, cacheDir: string, persist: boolean): TxSummary | null {
  const statePath = txStatePath(cacheDir, txId(path, sessionId));
  let fd: number;
  try {
    fd = openSync(path, 'r');
  } catch {
    return null;
  }
  try {
    const size = fstatSync(fd).size;
    const loaded = load(statePath, path, size);
    let st = loaded.st;
    if (size === st.offset) return summarize(st);
    if (size - st.offset > TX_BUDGET) return { ...summarize(st), needsWorker: true };
    if (st === loaded.saved) st = { ...st, recentIds: [...st.recentIds] };
    if (advance(fd, st, size, size - st.offset) === 0) return summarize(st);
    st.size = size;
    if (persist) {
      try { writeJson(statePath, st); } catch { /* the next render rescans */ }
    }
    return summarize(st);
  } finally {
    closeSync(fd);
  }
}

/**
 * `hungerbar refresh transcript <path> <id> [agents]`: folds everything the render left, in chunks, under
 * transcript/<id>.lock, and writes the state atomically. With `agents` (1.1.0) it then looks at the subagents folder
 * (agentMtimes) and keeps that look with when it was taken (`now`, seconds), and writes the state even when no byte was
 * new. A render racing it writes a state that is just as consistent (its offset matches its sums; its look is the
 * previous one, so the next render asks again), so the worst case is work done twice. Returns null when the lock is
 * held or the transcript cannot be read.
 */
export function refreshTranscript(path: string, id: string, cacheDir: string, agents = false, now = Date.now() / 1000): TxSummary | null {
  if (!TX_ID.test(id)) return null;
  const lock = txLockPath(cacheDir, id);
  if (!tryLock(lock, TX_LOCK_STALE_MS)) return null;
  try {
    let fd: number;
    try {
      fd = openSync(path, 'r');
    } catch {
      return null;
    }
    try {
      const statePath = txStatePath(cacheDir, id);
      const size = fstatSync(fd).size;
      const { st } = load(statePath, path, size);
      const start = st.offset;
      while (st.offset < size && advance(fd, st, size, CHUNK) > 0) {
        try { const t = new Date(); utimesSync(lock, t, t); } catch { /* the lock just ages */ }
      }
      if (agents) st.agents = { at: Math.floor(now), mtimes: agentMtimes(subagentsDir(path)) };
      if (st.offset !== start || agents) {
        st.size = size;
        writeJson(statePath, st);
      }
      return summarize(st);
    } finally {
      closeSync(fd);
    }
  } finally {
    unlock(lock);
  }
}
