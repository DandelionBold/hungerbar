// The desktop core's public surface: what the mod's hooks module imports from desktop/hooks/core.js
// (scripts/build-desktop-core.mjs bundles this file; desktop/hooks/core.d.ts declares it).
import type { Config } from '../core/config.ts';
import type { HudView } from './hud-view.ts';
import { desktopModel, type DesktopModel } from './model.ts';
import { buildSources, type MemoryV1, type RawInputs } from './sources.ts';
import { hudView, hudViewExtra, type HudViewExtra } from './view.ts';

export { DESKTOP_MODEL_VERSION, desktopModel, memorySources, once, parsePayload } from './model.ts';
export type { DesktopInput, DesktopModel, SourcesData } from './model.ts';
export { buildSources, displayName, emptyMemory, epochSecs, loadDesktopConfig, memoryOf, parseText, payloadOf, prFileName, refilledOf } from './sources.ts';
export type { Built, Due, MemoryV1, RawAgent, RawGit, RawInputs, RawRateLimit, RawTurn, RawUsage } from './sources.ts';
export { clockLabel, dayLabel, hudView, hudViewExtra, quarters, scopedAge, weekLabel } from './view.ts';
export { agoWords, USAGE_OLD_SECS, usageRefreshPlan, usageRefreshWords } from './usage-refresh.ts';
export type { UsageRefreshInput, UsageRefreshPlan } from './usage-refresh.ts';
export type { HudViewExtra, ViewInputs } from './view.ts';
export { momentsBetween, sessionMark } from './moments.ts';
export type { Moment } from './moments.ts';
export type { HudOptions, HudView } from './hud-view.ts';
export { defaults } from '../core/config.ts';

/** One render for the mod: what it read and its memory in, the view, the extra states, the next memory and the notes out. */
export function desktopRender(raw: RawInputs, now: number, memory: unknown, tzOffsetMinutes: number, autoPct: number | null = null, cfg: Config | null = null):
  { view: HudView; extra: HudViewExtra; model: DesktopModel; memory: MemoryV1; notes: string[]; due: { git: boolean; usage: boolean; agents: boolean } } {
  const b = buildSources(raw, cfg, now, memory);
  const model = desktopModel({ payload: b.payload, sources: b.sources, env: b.env, cwd: raw.cwd ?? '', cfgError: b.cfgError, budget: null }, b.cfg, now);
  return { view: hudView(model, { tzOffsetMinutes, facts: b.facts, autoPct }), extra: hudViewExtra(model), model, memory: b.memory, notes: b.notes, due: b.due };
}
