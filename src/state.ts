// normalize(): stdin first, then each item's fallback chain (SPEC §5, §0.2). The State, the Sources and collect() are
// src/core/state.ts (pure, the desktop mod runs them too), re-exported here; this collect() hands it the process's folder.
import type { Config } from './config.ts';
import { collect as collectWith, type Sources, type State } from './core/state.ts';
import type { Env } from './env.ts';
import type { Payload } from './payload.ts';

export * from './core/state.ts';

/** The State both looks draw from (src/core/state.ts collect), with the process's folder when stdin names none. */
export function collect(p: Payload, now: number, cfg: Config, env: Env, src: Sources, cfgError: boolean): State {
  return collectWith(p, now, cfg, env, src, cfgError, () => process.cwd());
}
