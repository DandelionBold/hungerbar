// Process-wide flags and the clock. Everything that reads the environment goes through here. The pure part (the flags,
// the test map, the clock from a time handed in) is src/core/env.ts, which the desktop mod runs too.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { nowAt, type Env } from './core/env.ts';

export * from './core/env.ts';

declare const __HUNGERBAR_VERSION__: string;

export const VERSION: string = typeof __HUNGERBAR_VERSION__ !== 'undefined' ? __HUNGERBAR_VERSION__ : '0.0.0-dev';

/** Epoch seconds; HUNGERBAR_NOW pins it for tests. */
export function nowSec(env: Env): number {
  return nowAt(env, Date.now());
}

/** ${CLAUDE_CONFIG_DIR:-~/.claude} */
export function claudeDir(env: Env): string {
  const d = env.CLAUDE_CONFIG_DIR;
  return d && d.trim() ? d.trim() : join(homedir(), '.claude');
}
