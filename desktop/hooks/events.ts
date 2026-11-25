// The look's one-shots, as pure functions over two successive views and the live facts: the moments (hit, refill, eat,
// level, held), the action bar's news line, and the toasts. No clock and no engine (only the pure walk module): state.ts stores what these
// return in the events atom, and the band turns it into the look's options with eventOpts. The rules (RULINGS.md,
// AUDIT-LESSONS.md): only between two real readings of the same session; nothing from an unknown, stale or changed
// source; nothing that rewards using more; brief, rare and never the same words twice within ten minutes.

import { groundOf, steveAt } from './look/walk.js'
import type { GroundFacts, Places, Walk } from './look/walk.js'
import { breakMs, cellAt, fillRoute, route, solid } from './look/ground.js'
import type { Zone } from './look/ground.js'
/** A one-shot moment: a heart lost, the session refilled, a drumstick eaten, a compaction, the model changed. */
export type MomentKind = 'hit' | 'refill' | 'eat' | 'level' | 'held' | 'bee' | 'commit' | 'totem' | 'gold'
export type Fx = { kind: MomentKind; t0: number }
/** The action bar's line (epoch ms it started). */
export type News = { text: string; t0: number }
/** A toast (epoch ms it shows from: queued toasts start when the one before ends). icon: a kit item name. */
export type Toast = { title: string; text: string; icon: string; t0: number }
/** What the events atom holds. said: each line or toast's words and when they were last used (epoch ms). */
export type Events = { fx: Fx[]; news: News | null; toasts: Toast[]; said: Record<string, number> }

export const EVENTS0: Events = { fx: [], news: null, toasts: [], said: {} }

/** Each moment plays for MOMENT_MS (the look's one-shots are 2 s), but a refill for REFILL_MS: the look shows the
 *  Regeneration effect that long (look/hud.js REGEN_S x 1000; test/desktop-events.test.ts keeps them equal). Moments
 *  are kept a little longer than the longest. */
export const MOMENT_MS = 2_000
export const REFILL_MS = 10_000
export const FX_KEEP_MS = REFILL_MS + 2_000
/** How long a moment of this kind is handed to the look. */
/** A helper's bee flies out over 3 s; a commit's walk to the terrain and back takes 6 s. */
export const momentMs = (kind: MomentKind): number => (kind === 'refill' ? REFILL_MS : kind === 'commit' ? 6_000 : kind === 'bee' ? 3_000 : kind === 'totem' ? TOTEM_MS : kind === 'gold' ? GOLD_MS : MOMENT_MS)
/** Group 4: the totem's activation, 40 ticks (hud-numbers.md row 16); kept twice that, for Motion: Gentle. */
export const TOTEM_MS = 4_000
/** Ultra started: the golden apple's moment, its eat (32 ticks) and its Regeneration II (100 ticks)
 *  (look/hud.js GOLD_EAT_MS, GOLD_REGEN_MS; test/hud-motion.test.tsx keeps them equal). */
export const GOLD_EAT_MS = 1_600
export const GOLD_MS = GOLD_EAT_MS + 5_000
/** The action bar shows a line 3 s; a toast 6.2 s with its slides (the game's 0.6 s in, 5 s, 0.6 s out; look/hud.js
 *  TOAST_MS), one at a time. */
export const NEWS_MS = 3_000
export const TOAST_MS = 6_200
/** The same words are not used again within ten minutes. */
export const QUIET_MS = 10 * 60_000
/** "Session back at 21:40" is said when the refill is this close. */
export const SOON_MS = 10 * 60_000

/** The parts of a HudView these rules read (structural, so this file imports nothing). */
export type ViewLike = {
  agents?: number
  git?: { hist?: number[][] } | null
  five: { left: number; resetMs: number | null; resetLabel: string | null; refilled?: boolean; stale?: boolean; unknown?: boolean; ultra?: boolean; poison?: number }
  week: { left: number; stale?: boolean } | null
  level: number
  cache: { endedAt: number | null; ttlS: number }
  working: boolean
  model: { name: string }
  reset: string | null
  /** 'pop': the declared reset was just used (core.js totemMarks: for 30 s); 'last': its last day. */
  resetMark?: 'pop' | 'last'
  mark: { name: string; color: string }
  demo?: string
}

/** What happened outside the views since the last refresh. */
export type EventFacts = {
  /** This refresh's time and the previous one's (epoch ms; null on the first). */
  now: number
  prevNow: number | null
  /** The names of the helpers that finished since the last refresh. */
  finished: string[]
}

/** A 5-hour reading events may be read from: known, live, plain hearts. */
export const realFive = (f: ViewLike['five']): boolean => !f.unknown && !f.stale && !f.ultra && f.poison === undefined
/** A known, live reading while credits pay (poison hearts). */
export const poisonedFive = (f: ViewLike['five']): boolean => !f.unknown && !f.stale && !f.ultra && f.poison !== undefined

/** Two views of the same session, neither a demo: anything else is a changed source and says nothing. */
export const sameSource = (a: ViewLike, b: ViewLike): boolean => a.mark.name === b.mark.name && a.mark.color === b.mark.color && !a.demo && !b.demo

const cold = (c: ViewLike['cache'], t: number): boolean => c.endedAt !== null && c.endedAt + c.ttlS * 1000 <= t
const quiet = (ev: Events, key: string, now: number): boolean => ev.said[key] === undefined || now - ev.said[key]! >= QUIET_MS

/** Helpers finishing close together are one event: one toast for all that finished in one refresh, a later finish
 *  joins a helper toast still queued or showing, and after that any helper event is quiet HELPER_QUIET_MS. */
export const HELPER_QUIET_MS = 60_000
/** A helper's name in its toast: at most HELPER_NAME_MAX characters, a longer one cut with '...'. */
export const HELPER_NAME_MAX = 20
export const helperName = (name: string): string => {
  const cps = Array.from(name.trim() || 'A helper')
  return cps.length > HELPER_NAME_MAX ? cps.slice(0, HELPER_NAME_MAX - 3).join('') + '...' : cps.join('')
}
/** The helpers a helper toast stands for: 1 for "Helper finished", N for "Helpers finished" / "N helpers". */
const helpersIn = (t: Toast): number => (t.title === 'Helpers finished' ? Number(/^(\d+) helpers$/.exec(t.text)?.[1] ?? 2) : 1)
const HELPER_KEY = 'helpers'

function helperToast(ev: Events, finished: readonly string[], now: number): void {
  if (!finished.length) return
  let i = ev.toasts.length - 1
  while (i >= 0 && !((ev.toasts[i]!.title === 'Helper finished' || ev.toasts[i]!.title === 'Helpers finished') && ev.toasts[i]!.t0 + TOAST_MS > now)) i--
  if (i >= 0) {
    // a finish while a helper toast is queued or showing joins it (its time stays); a new object, so the atom sees it
    const live = ev.toasts[i]!
    ev.toasts[i] = { ...live, title: 'Helpers finished', text: `${helpersIn(live) + finished.length} helpers` }
    ev.said[HELPER_KEY] = now
    return
  }
  const last = ev.said[HELPER_KEY]
  if (last !== undefined && now - last < HELPER_QUIET_MS) return
  const prev = ev.toasts[ev.toasts.length - 1]
  const t0 = prev ? Math.max(now, prev.t0 + TOAST_MS) : now
  ev.toasts.push(finished.length === 1
    ? { title: 'Helper finished', text: helperName(finished[0]!), icon: 'egg', t0 }
    : { title: 'Helpers finished', text: `${finished.length} helpers`, icon: 'egg', t0 })
  ev.said[HELPER_KEY] = now
}

/** The events after one refresh: `moments` are the core's momentsBetween(prev, next) (plus held), filtered here. */
export function eventsBetween(prev: ViewLike | null, next: ViewLike, moments: readonly MomentKind[], facts: EventFacts, ev0: Events): Events {
  const now = facts.now
  // prune: moments past their keep, toasts that ended, words past their quiet time
  const said: Record<string, number> = {}
  for (const [k, t] of Object.entries(ev0.said)) if (now - t < QUIET_MS) said[k] = t
  const ev: Events = {
    fx: ev0.fx.filter((f) => now - f.t0 < FX_KEEP_MS),
    news: ev0.news && now - ev0.news.t0 < NEWS_MS ? ev0.news : null,
    toasts: ev0.toasts.filter((t) => t.t0 + TOAST_MS > now),
    said,
  }
  if (!prev || !sameSource(prev, next)) return ev
  const real = realFive(prev.five) && realFive(next.five)
  // the poison blink: a hit between two live poisoned readings is a real charge of the credits (the core's rule)
  const poisoned = poisonedFive(prev.five) && poisonedFive(next.five)

  for (const kind of moments) {
    // hit and refill only between two real 5-hour readings (a hit also between two poisoned ones); held only between
    // two known models
    if (kind === 'refill' && !real) continue
    if (kind === 'hit' && !real && !poisoned) continue
    if (kind === 'held' && (!prev.model.name || !next.model.name)) continue
    ev.fx.push({ kind, t0: now })
  }
  // group 4: the reset was just used: the Totem of Undying's activation, as the game plays it
  if (next.resetMark === 'pop' && prev.resetMark !== 'pop') ev.fx.push({ kind: 'totem', t0: now })
  // Ultra started (no 5-hour limit now), from a known reading of the same session that was not Ultra:
  // the golden apple's moment, once each time; never from an unknown or stale reading, nor at a session's first one
  if (next.five.ultra && !prev.five.ultra && !prev.five.unknown && !prev.five.stale) ev.fx.push({ kind: 'gold', t0: now })
  // Steve's moments from the world: a helper started (one bee more), a commit landed (the newest quarter of git gained one)
  if ((next.agents ?? 0) > (prev.agents ?? 0)) ev.fx.push({ kind: 'bee', t0: now })
  const lastC = (v: ViewLike): number => { const h = v.git && Array.isArray(v.git.hist) ? v.git.hist[v.git.hist.length - 1] : null; return Array.isArray(h) ? Number(h[3]) || 0 : 0 }
  if (lastC(next) > lastC(prev)) ev.fx.push({ kind: 'commit', t0: now })

  const toast = (title: string, text: string, icon: string): void => {
    const key = `toast:${title}:${text}`
    if (!quiet(ev, key, now)) return
    const last = ev.toasts[ev.toasts.length - 1]
    ev.toasts.push({ title, text, icon, t0: last ? Math.max(now, last.t0 + TOAST_MS) : now })
    ev.said[key] = now
  }
  helperToast(ev, facts.finished, now)
  if (real && moments.includes('refill')) toast('Session refilled', 'Hearts are full again', 'potion-red')
  if (moments.includes('level')) toast('Context compacted', 'Chat summarised', 'book')
  const ready = (r: string | null): boolean => r === 'suggest' || r === 'call' || r === 'use'
  if (ready(next.reset) && !ready(prev.reset) && !next.five.unknown && !next.five.stale) toast('Reset ready', 'Use it to refill', 'totem')

  const say = (text: string): void => {
    if (!quiet(ev, `news:${text}`, now)) return
    ev.news = { text, t0: now }
    ev.said[`news:${text}`] = now
  }
  const f = next.five
  if (realFive(f) && !f.refilled && f.left < 100 && f.resetMs !== null && f.resetLabel !== null && f.resetMs > now && f.resetMs - now <= SOON_MS) {
    say(`Session back at ${f.resetLabel}`)
  }
  if (facts.prevNow !== null && !next.working && prev.cache.endedAt === next.cache.endedAt && !cold(prev.cache, facts.prevNow) && cold(next.cache, now)) {
    say('Cache went cold')
  }
  return ev
}

/** The look's one-shot options (HudOptions moments, news, toast) for the stored events at `now`. */
export type EventOpts = {
  moments: { hitAgoMs?: number; refillAgoMs?: number; eatAgoMs?: number; levelAgoMs?: number; heldAgoMs?: number; beeAgoMs?: number; commitAgoMs?: number; totemAgoMs?: number; goldAgoMs?: number }
  news?: { text: string; agoMs: number }
  toast?: { title: string; text: string; icon: string; agoMs: number }
}

export function eventOpts(ev: Events, now: number): EventOpts {
  const moments: EventOpts['moments'] = {}
  const KEY = { hit: 'hitAgoMs', refill: 'refillAgoMs', eat: 'eatAgoMs', level: 'levelAgoMs', held: 'heldAgoMs', bee: 'beeAgoMs', commit: 'commitAgoMs', totem: 'totemAgoMs', gold: 'goldAgoMs' } as const
  for (const f of ev.fx) {
    const ago = now - f.t0
    if (ago < 0 || ago >= momentMs(f.kind)) continue
    const k = KEY[f.kind]
    if (moments[k] === undefined || ago < moments[k]!) moments[k] = ago
  }
  const out: EventOpts = { moments }
  if (ev.news && now >= ev.news.t0 && now - ev.news.t0 < NEWS_MS) out.news = { text: ev.news.text, agoMs: now - ev.news.t0 }
  const t = ev.toasts.find((x) => now >= x.t0 && now < x.t0 + TOAST_MS)
  if (t) out.toast = { title: t.title, text: t.text, icon: t.icon, agoMs: now - t.t0 }
  return out
}

// ---------- Steve's act (the world behind the HUD, look/world.js view.world.steve) ----------
/** A failed tool leaves Steve hurt this long (the game's red flash is 0.5 s; the pose holds the rest). */
export const HURT_MS = 2_000
/** What the hooks noted of Steve (the live atom's act): a tool running, a tool that failed, Claude asking. */
export type LiveAct = { kind: 'tool' | 'hurt' | 'look'; t0: number; job?: Job; n?: number; until?: number; ended?: number; did?: Did; block?: string; greet?: boolean; cell?: [number, number] } | null
/** What a job did to the ground as it began: a block placed (an edit), the dug-out zone filled back before the command
 *  digs again ('fill'), a block broken (a command that lasted the block's break time, set as it ends), or nothing.
 *  'gather': an edit whose block he did not have (inventory.ts: nothing comes from the air), so he went to chop his tree
 *  for it instead. An old live atom may hold 'refill' (dirt put back on a dug-out plot, in an earlier version) or 'deep' (the stone
 *  under the dug-out plot mined from the surface, in an earlier version: dropped, as it broke his two-block reach); both still read. */
export type Did = 'break' | 'place' | 'refill' | 'deep' | 'none' | 'gather' | 'fill'
/** How a walk goes over the ground: g, the ground now (his zone, the blocks he can place, the tier); g0, the ground
 *  he was on until now (where he is: his stroll was walked over it); dest, where the job has him stand (a command's dig
 *  spot, an edit's); fill: the dug-out zone is filled back on the way; seed: his random climbs'. */
export type Way = { g?: GroundFacts | null; g0?: GroundFacts | null; dest?: number; fill?: boolean; seed?: string }
/** Where Steve goes next (pure): a job walks him to its place (the dig zone to dig and build, the sign to read, the
 *  lookout past the hotbar for the spyglass); a prompt or a question stops him where he is; 30 s after the turn's end his
 *  stroll around the band begins, from where he stands. Other events leave him be. Over the dug ground (way.g and the
 *  band's zone in places) the walk carries its route: falls, jumps and climbs, and the ground's changes they make. */
export function moveAfter(l: { walk?: Walk; strollFrom?: number | null }, what: 'toolStart' | 'toolOk' | 'toolFailed' | 'ask' | 'prompt' | 'turnEnd', now: number, job: Job | undefined, places: Places, gather = false, toHouse?: boolean, way: Way = {}): { walk?: Walk; strollFrom?: number | null } {
  // where he is: on his stroll only when the band drew it (in Still motion, or asleep, it shows him where his walk left
  // him, and his stroll's climbs were not kept: steve.ts strollDone), so the hooks and the look agree
  const pos = steveAt(l.walk, places.stroll === false ? null : l.strollFrom, places, now, way.g0 ?? way.g)
  const at = pos.x
  const gr = groundOf(places, way.g)
  const seed = way.seed ?? String(now)
  const go = (x1: number, fill = false): { walk: Walk; strollFrom: null } => {
    if (!gr) return { walk: { x0: at, x1, t0: now, W: places.W }, strollFrom: null }
    const r = fill ? fillRoute(gr, at, pos.y, 0, seed) : route(gr, at, pos.y, x1, 0, seed)
    const walk: Walk = { x0: at, x1: r.x, t0: now, W: places.W, path: r.path }
    if (r.acts.length) walk.acts = r.acts
    if (r.edits.length) walk.edits = r.edits.map((e) => ({ ...e, t: now + e.t, ...(e.grass ? { grass: now + e.grass } : {}) }))
    if (r.stuck) walk.stuck = true
    return { walk, strollFrom: null }
  }
  // an edit whose block he lacks: he goes to chop his tree for it (he stands right of its trunk)
  if (what === 'toolStart' && gather && places.tree != null) return go(places.tree)
  // an edit goes to his house while it has a block he can place there (toHouse; not given: whenever there is a house),
  // else to his plot
  const house = places.house != null && (toHouse ?? true)
  if (what === 'toolStart') return go(job === 'build' && house ? places.house! : job === 'mine' || job === 'build' ? (way.dest ?? places.plot) : job === 'read' ? (places.sign ?? at) : job === 'web' ? places.lookout : at, job === 'mine' && !!way.fill)
  if (what === 'prompt' || what === 'ask') return go(at)
  // Claude has finished: he stands facing you, waiting for your reply, then gets bored and strolls
  if (what === 'turnEnd') return { walk: gr ? { ...go(at).walk, x1: at } : { x0: at, x1: at, t0: now, W: places.W }, strollFrom: now + WAIT_MS }
  return {}
}
/** A command's break time of each block, as in an earlier version (the hand's speed, minecraft.wiki Breaking): grass block 0.9 s,
 *  dirt 0.75 s, planks 3 s. Stone and cobblestone take the model's pickaxe's time (look/ground.js breakMs). */
export const BREAK_MS: Record<'grass' | 'dirt' | 'planks', number> = { grass: 900, dirt: 750, planks: 3000 }
/** Breaking one block of the stone in his trench with the model's pickaxe (minecraft.wiki Breaking: stone's
 *  hardness 1.5, so ceil(45 / speed) ticks; speed wood 2, stone 4, copper 5, iron 6, diamond 8, netherite 9, gold 12).
 *  An ore (hardness 3) takes twice as long in the game; the mod gives every block of that layer the stone's time. */
export const STONE_MS: Record<string, number> = { wood: 1150, stone: 600, copper: 450, iron: 400, diamond: 300, onyx: 250, netherite: 250, gold: 200 }
/** A quick tool still shows its job this long (a Read is often over in 50 ms). */
export const HOLD_MS = 1_500
/** After Claude's turn: he faces the person this long, waiting for their reply, before he gets bored. */
export const WAIT_MS = 30_000
/** Back after this long a quiet: he greets the person by crouching up and down. */
export const GREET_AFTER_MS = 60_000
/** The cell a command breaks as it ends (pure): its cell (act.cell, chosen as it began: the dig order's next), when the
 *  command lasted that block's break time from when he got to his dig spot (arrive); at most one a command. Null
 *  otherwise. grassy: a bare dirt top he put back is grass again once it has grown back. */
export function digDone(z: Zone | null | undefined, a: LiveAct, now: number, arrive = 0, tier: string | null = null, grassy = true): [number, number] | null {
  if (!a || a.kind !== 'tool' || a.job !== 'mine' || (a.n ?? 1) > 1 || a.did === 'deep' || a.did === 'refill' || a.did === 'none' || !Array.isArray(a.cell)) return null
  const [c, r] = a.cell
  const v = cellAt(z, c, r, now, grassy)
  if (!solid(v)) return null
  return now - Math.max(a.t0, arrive) >= breakMs(v, tier) ? [c, r] : null
}
/** The kind of work a tool is, for Steve's move (the game's own moves): commands mine, edits build,
 *  reading looks at the sign, the web looks through the spyglass, anything else is one use swing. */
export type Job = 'mine' | 'build' | 'read' | 'web' | 'use'
/** A main-loop tool's job, by its name. Pure. */
export function jobOf(tool: unknown): Job {
  const t = String(tool ?? '')
  if (/^(Bash|PowerShell)$/.test(t)) return 'mine'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(t)) return 'build'
  if (/^(Read|Grep|Glob|LS|NotebookRead)$/.test(t)) return 'read'
  if (/^(WebFetch|WebSearch)$/.test(t) || /browser|chrome/i.test(t)) return 'web'
  return 'use'
}
/** The live facts steveOf reads (structural: the live atom). */
export type ActFacts = { working: boolean; askedAt: number | null; act?: LiveAct; strollFrom?: number | null; lastTurnEnd?: number | null }
/** After a turn, this long quiet before Steve may go to bed (only at night, in the look). */
export const SLEEP_AFTER_MS = 120_000
/** Steve's act at `now`, from real events only: hurt for HURT_MS after a failed tool; look while Claude asks or has
 *  told the person something (until the next tool, prompt or answer); swing while a tool or a turn runs; else idle.
 *  agoMs: how long ago the act began (absent when that is not known). */
export type SteveAct = 'idle' | 'swing' | 'look' | 'hurt' | 'mine' | 'build' | 'read' | 'web'
export function steveOf(l: ActFacts, now: number): { act: SteveAct; agoMs?: number; ended?: boolean; did?: string; block?: string; greet?: boolean; cell?: [number, number] } {
  const a = l.act ?? null
  const ago = (t: number) => Math.max(0, now - t)
  if (a && a.kind === 'hurt' && now - a.t0 < HURT_MS) return { act: 'hurt', agoMs: ago(a.t0) }
  if (a && a.kind === 'look' && !(a.until !== undefined && now >= a.until)) return { act: 'look', agoMs: ago(a.t0), ...(a.greet ? { greet: true } : {}) }
  if (a && a.kind === 'tool' && !(a.until !== undefined && now >= a.until)) {
    // other tools (helpers are bees; MCP, the todo list) and the time between tools: he stands ready
    if (!a.job || a.job === 'use') return { act: 'idle' }
    return { act: a.job, agoMs: ago(a.t0), ...(a.ended !== undefined ? { ended: true } : {}), ...(a.did ? { did: a.did } : {}), ...(a.block ? { block: a.block } : {}), ...(Array.isArray(a.cell) ? { cell: a.cell } : {}) }
  }
  // Claude thinking or writing, no tool running: he stands and waits (the game has no thinking pose)
  if (l.working) return { act: 'idle' }
  return { act: 'idle' }
}
/** When Steve's act changes by itself (a hurt ends), or null. */
export function steveNextAt(l: ActFacts, now: number): number | null {
  const a = l.act ?? null
  if (a && (a.kind === 'tool' || a.kind === 'look') && a.until !== undefined && a.until > now) return a.until
  // the stroll begins on its own: draw the band again then
  if (l.strollFrom != null && l.strollFrom > now && !(a && a.kind === 'hurt' && a.t0 + HURT_MS > now)) return l.strollFrom
  // a quiet while after the turn: at night he goes to bed then (the look decides night): draw the band again then
  if (!l.working && l.lastTurnEnd != null && l.lastTurnEnd + SLEEP_AFTER_MS > now && !(a && a.kind === 'hurt' && a.t0 + HURT_MS > now)) return l.lastTurnEnd + SLEEP_AFTER_MS
  return a && a.kind === 'hurt' && a.t0 + HURT_MS > now ? a.t0 + HURT_MS : null
}
/** The act after a hook: a main-loop tool began, one ended (failed or not), Claude asked, a prompt began a turn, the
 *  turn ended. A hurt still showing stays through an ending that is not a failure. Pure. */
export function actAfter(a: LiveAct, what: 'toolStart' | 'toolOk' | 'toolFailed' | 'ask' | 'prompt' | 'turnEnd', now: number, job?: Job): LiveAct {
  const hurt = a && a.kind === 'hurt' && now - a.t0 < HURT_MS ? a : null
  // the newest tool's job shows; parallel tools are counted, so the first to end does not end the job
  if (what === 'toolStart') { const n = (a && a.kind === 'tool' && a.until === undefined ? (a.n ?? 1) : 0) + 1; return job ? { kind: 'tool', t0: now, job, ...(n > 1 ? { n } : {}) } : { kind: 'tool', t0: now, ...(n > 1 ? { n } : {}) } }
  if (what === 'toolOk' && a && a.kind === 'tool' && a.until === undefined) {
    if ((a.n ?? 1) > 1) return { ...a, n: (a.n ?? 1) - 1 }
    // the last one ended: a quick job still shows until HOLD_MS after it began (a mine job stops chopping then)
    if (a.job && a.job !== 'use' && now - a.t0 < HOLD_MS) { const { n: _n, ...rest } = a; return { ...rest, ended: now, until: a.t0 + HOLD_MS } }
  }
  if (what === 'toolFailed') return { kind: 'hurt', t0: now }
  if (what === 'ask') return { kind: 'look', t0: now }
  // the person sent a message: he turns and looks at them for a moment (a hurt still showing goes on)
  if (what === 'prompt' && !hurt) return { kind: 'look', t0: now, until: now + HOLD_MS }
  // Claude has finished and waits for the person: he faces them, then gets bored (moveAfter starts his stroll then)
  if (what === 'turnEnd' && !hurt) return { kind: 'look', t0: now, until: now + WAIT_MS }
  return hurt
}

/** When the band should be drawn again for the events to move on (a moment ends, a line fades, a queued toast starts), or null. */
export function nextEventAt(ev: Events, now: number): number | null {
  const ts: number[] = []
  // a refill is drawn again at 2 s (its heart wave ends) and at 10 s (Regeneration ends); the golden apple at its eat's end
  // and its Regeneration's end; the others at 2 s
  for (const f of ev.fx) for (const end of f.kind === 'refill' ? [MOMENT_MS, REFILL_MS] : f.kind === 'gold' ? [GOLD_EAT_MS, GOLD_MS] : [momentMs(f.kind)]) if (f.t0 + end > now) ts.push(f.t0 + end)
  if (ev.news && ev.news.t0 + NEWS_MS > now) ts.push(ev.news.t0 + NEWS_MS)
  for (const t of ev.toasts) ts.push(t.t0 > now ? t.t0 : t.t0 + TOAST_MS)
  const after = ts.filter((t) => t > now)
  return after.length ? Math.min(...after) : null
}
