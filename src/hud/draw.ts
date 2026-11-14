// The HUD path of one render (plan §2) without its writer: what look.ts renderHudLook draws, as spans, and the inputs of
// every layer. Pure: it reads only the State, the payload, the Sources it is handed and the config, so the terminal's
// render (look.ts, which encodes the result) and the desktop mod's model (src/desktop/model.ts) run the same code.
import type { Config } from '../core/config.ts';
import { str, type Payload } from '../core/payload.ts';
import type { PrInfo } from '../core/pr.ts';
import type { ShownNow } from '../core/shown.ts';
import type { Sources, State } from '../core/state.ts';
import { held, type Held } from '../core/totems.ts';
import { adapt, type HudState } from './adapter.ts';
import { agentMarks, agentsHud, NO_AGENTS, type AgentMarks } from './agents.ts';
import { hudOffset } from './align.ts';
import { renderHud } from './fable.ts';
import { frameHud } from './frame.ts';
import { gitHud, gitMarks, type GitMarks } from './gitstate.ts';
import { fromState, type Sit } from './input.ts';
import { offhandHud, offhandMarks, type OffhandMarks } from './offhand.ts';
import { signs } from './phantoms.ts';
import { away, playerHud, sessionSecs, type PlayerMarks } from './player.ts';
import { prBadge } from './prci.ts';
import type { Span } from './spans.ts';
import { tierMarks, tiersHud, type TierMarks } from './tiers.ts';
import { NO_TOTEM, shownNow, totemHud, totemMarks, type TotemMarks } from './totem.ts';
import { heartsHud, vitalMarks, type VitalMarks } from './vitals.ts';

/**
 * What the HUD path drew: the engine's input (with its hist), the git state's input (marks), the pull request (null: no
 * badge), the player's layers' input, the vitals', the offhand's, the totem's, the agents' and the tiers' inputs, the
 * engine's lines, the lines with every layer and the hotbar's frame, and the centring's offset (0 unless hud.align is
 * center and the budget leaves room). Beside them, what the layers were read from: the engine's own reading of its input
 * (`sit`, fromState's), the limit resets held at now, and, when the totem asked the shown-file, what it was handed
 * (`shown`, else null) and the second its pop ends (`pop`, 0: none).
 */
export interface HudDrawn {
  input: HudState; sit: Sit; held: Held; shown: ShownNow | null; pop: number;
  git: GitMarks; pr: PrInfo | null; player: PlayerMarks; vitals: VitalMarks; offhand: OffhandMarks; totem: TotemMarks; agents: AgentMarks; tiers: TierMarks;
  lines: Span[][]; framed: Span[][]; offset: number;
}

/**
 * What the player's layers draw this render (SPEC §0.9, 0.7.0). Each part is read only when its option draws it: the
 * names (hud.user) and the elevation check (hud.op) from the sources' WhoSource (none: nothing), the last message's time
 * and whether a tool call is running (hud.bed) from stdin's prompt cache and the transcript's summary, the signs
 * (hud.phantoms) from the engine's input and the session's age (stdin's cost.total_duration_ms, else the history's
 * sessionStart).
 */
export function playerMarks(st: State, p: Payload, sources: Sources, cfg: Config, input: HudState): PlayerMarks {
  const h = cfg.hud, w = sources.who;
  const user = w && h.user !== 'off' ? w.user() || null : null;
  const host = w && user && h.user === 'user@host' ? w.host() || null : null;
  const op = w && h.op !== 'off' && w.elevated() ? h.op : null;
  const bed = h.bed === 'on' && away(st.now, p, sources.transcript());
  const phantoms = h.phantoms === 'on' ? signs({ turns: input.turns, compactions: input.compactions, ctxPct: input.ctxPct, secs: sessionSecs(p, st.now, input.hist) }) : 0;
  return { who: { user, host, op }, bed, phantoms };
}

/**
 * The HUD path of one render (plan §2), look.ts renderHudLook's comment tells it in full: the engine's input and its
 * history step, the git state and the PR's badge, the player's layers, the vitals, the offhand, the totem (with this
 * render's step of the shown-file while a reset is held and hud.totem is on), the agents, the pickaxe's tiers, the frame,
 * and the centring's offset from `budget` (null when the width is unknown). The sources are asked in the terminal's
 * order: counts, history, pr, who, transcript, totems, shown, agents.
 */
export function drawHud(st: State, p: Payload, sources: Sources, cfg: Config, budget: number | null): HudDrawn {
  const input = adapt(st, p, sources.counts());
  const sit = fromState(input), g = sit.git;
  const full: HudState = { ...input, hist: sources.history(st.git.repo, g ? g.branch : null, g ? g.add : 0, g ? g.rem : 0) };
  const git = gitMarks(st.git, str(p.worktree?.branch) !== null);
  const pr = g && sources.pr ? sources.pr(st.git.repo) : null;
  const player = playerMarks(st, p, sources, cfg, full), vitals = vitalMarks(st, cfg.hud, sit);
  const offhand = offhandMarks(st, sit);
  const h = held(sources.totems ? sources.totems() : cfg.totems, st.now), holding = cfg.hud.totem === 'on' && h.count > 0;
  const shown = holding && sources.shown ? shownNow(st, sit, h.refills) : null;
  const pop = shown && sources.shown ? sources.shown(shown) : 0;
  const totem = holding ? totemMarks(st.now, cfg.hud, h, sit, pop) : NO_TOTEM;
  const agents = cfg.hud.agents === 'off' ? NO_AGENTS : agentMarks(st.now, cfg.hud, sources.agents ? sources.agents() : null);
  const tiers = tierMarks(cfg.hud, sit);
  const lines = renderHud(full, cfg.hud.fable);
  const layered = totemHud(offhandHud(heartsHud(playerHud(g ? gitHud(lines, git, g.branch, prBadge(pr)) : lines, player, sit.cwd), vitals), offhand), totem, offhand, sit);
  const framed = frameHud(tiersHud(agentsHud(layered, agents), tiers, sit.model));
  const offset = hudOffset(cfg.hud.align, budget, framed);
  return { input: full, sit, held: h, shown, pop, git, pr, player, vitals, offhand, totem, agents, tiers, lines, framed, offset };
}
