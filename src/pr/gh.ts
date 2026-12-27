// The HUD's pull request and CI status (SPEC §0.9, 0.7.0): what one background `gh pr view` says about the current
// branch's pull request, read down to the few facts the HUD draws. gh is the user's own GitHub CLI with the user's own
// login: Hungerbar runs it and reads its JSON, and never sees or stores a token. Nothing here runs in the render.
//   - The binary: HUNGERBAR_GH (the tests' stub; one ending in .mjs runs under this node), else the first gh in an
//     absolute PATH entry, as git's is found.
//   - The command: `gh pr view --json number,state,isDraft,mergeable,reviewDecision,statusCheckRollup` in the repo's root,
//     with no branch argument, so gh finds the PR as it does for its own `gh pr view` (a fork's branch included).
//   - The checks are summed as `gh pr status` sums them: a failure wins, then a check still waiting or running, else
//     they passed; STARTUP_FAILURE also counts as failed. No checks at all: no CI mark.
// The facts, the checks' sum and the reading of gh's JSON are src/core/pr.ts (pure, the desktop mod runs them too),
// re-exported here; this module finds and runs gh.
import { findOnPath } from '../git/bin.ts';
import type { Env } from '../env.ts';

export * from '../core/pr.ts';

/** HUNGERBAR_GH, else the first gh (gh.exe on Windows) in an absolute PATH entry; null when there is none. */
export function resolveGh(env: Env): string | null {
  if (env.HUNGERBAR_GH) return env.HUNGERBAR_GH;
  return findOnPath(env.PATH ?? env.Path ?? '', 'gh');
}

/** A HUNGERBAR_GH ending in .mjs (the tests' stub) runs under this node. */
export function ghCommand(bin: string, args: readonly string[]): [string, string[]] {
  return bin.endsWith('.mjs') ? [process.execPath, [bin, ...args]] : [bin, [...args]];
}

/** gh with no prompts, no update checks (each one a request to GitHub), no colour and no spinner; git never prompts. */
export function ghEnv(env: Env): Env {
  return {
    ...env, GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_NO_EXTENSION_UPDATE_NOTIFIER: '1', GH_SPINNER_DISABLED: '1',
    NO_COLOR: '1', CLICOLOR: '0', GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never',
  };
}
