// env > hungerbar.json > defaults (SPEC §12). Strict JSON; unknown keys are ignored. The config's shape, defaults, merge
// and env overrides are src/core/config.ts (pure, the desktop mod runs it too); this module reads the file.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyEnv, defaults, merge, type Config } from './core/config.ts';
import { claudeDir, type Env } from './env.ts';

export * from './core/config.ts';

export interface Loaded {
  cfg: Config;
  path: string;
  /** Set when the file exists but is not valid JSON; the render adds a dim "cfg!" tag. */
  error: string | null;
}

export function configPath(env: Env): string {
  return env.HUNGERBAR_CONFIG || join(claudeDir(env), 'hungerbar.json');
}

export function loadConfig(env: Env): Loaded {
  const path = configPath(env);
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return { cfg: applyEnv(defaults(), env), path, error: null };
  }
  try {
    return { cfg: applyEnv(merge(JSON.parse(text.replace(/^﻿/, ''))), env), path, error: null };
  } catch (e) {
    return { cfg: applyEnv(defaults(), env), path, error: (e as Error).message };
  }
}
