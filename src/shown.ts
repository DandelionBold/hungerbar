// The shown-file (SPEC §0.13, 1.2.0; version 2): the totem's memory, `<cacheDir>/hud/<sid>.shown.json` (about 100 bytes),
// one per session. It keeps what the HUD drew at its last render: the lit icons (0-10, the engine's icons10) of the
// 5-hour window and the week while live, and of Fable's weekly while Fable is in use and usage.json is at most 900 s old,
// and until when the totem pops. The pop is the one thing the HUD cannot see in a single render: a window a held limit
// reset refills that was above 0 at the last render and is at 0 now is the call seen live, and the totem pops for 30 s
// (round 10's call-pop-gold; the gold sides stay after it while the window is at 0).
//   stepShown  the step itself, pure: the saved file (anything) and this render's values in, the next file out
//              (src/core/shown.ts, which the desktop mod runs too; this module re-exports it)
//   diskShown  reads the saved file, steps it and pushes the write (only when something changed) onto the render's
//              `after` list, which runs after stdout, as the HUD's history file does (src/hud/history.ts)
// The HUD path steps it only with hud.totem on, a limit reset held and a session key (src/hud/history.ts histSid);
// preview, the demos and any render with persist false never read or write it. A saved file whose clock is ahead of now
// (the clock went back) is no file, and so is 1.1.0's version 1 (it kept the credits, which nothing reads since 1.2.0).
// pruneOld's 7-day sweep of hud/ removes old ones with the history files.
import { join } from 'node:path';
import { stepShown, type ShownNow } from './core/shown.ts';
import { readJson, writeJson } from './store.ts';

export * from './core/shown.ts';

export const shownPath = (cacheDir: string, sid: string): string => join(cacheDir, 'hud', `${sid}.shown.json`);

export interface DiskShown {
  cacheDir: string;
  /** The session key (histSid); null: no file. */
  sid: string | null;
  now: number;
  cur: ShownNow;
  /** The render's hooks that run after stdout: the write goes here. */
  after: Array<() => void>;
  /** false (preview, --payload, doctor): neither read nor written. */
  persist: boolean;
}

/**
 * This render's step: until.pop of the file as it stands after it (0 with no session key or persist false, which read
 * nothing). The changed file is written by a hook on `after`, so the write never delays the line; a render killed
 * before it loses only that write.
 */
export function diskShown(o: DiskShown): number {
  if (!o.persist || !o.sid) return 0;
  const path = shownPath(o.cacheDir, o.sid);
  const r = stepShown(readJson<unknown>(path), o.now, o.cur);
  if (r.changed) {
    const next = r.next;
    o.after.push(() => {
      try { writeJson(path, next); } catch { /* the next render tries again */ }
    });
  }
  return r.next.until.pop;
}
