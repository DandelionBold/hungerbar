// The mod's atoms and its one refresh: RawInputs -> the terminal's own rules (core.js) -> HudView, written only when
// it changed, so the band is redrawn only when something visible moved. The reset countdowns are in the footer instead.
// The events (moments, news, toasts) are hooks/events.ts's pure rules over two successive views; they are re-exported
// here so the hooks have one place to take them from.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { HbEvents as Events, HudView, HudViewExtra, Live } from '../types'
import { gatherInputs, gitNow, helpers, lastListing, loadMemory, readAuto, readSettingsFast, refreshGit, saveMemory, takeFinished, withEarlyReset } from './collect.ts'
import type { AgentRow } from './collect.ts'
import { crewOf, listed, pruned } from './look/crew.js'
import type { Crew } from './look/crew.js'
import type { Settings } from './collect.ts'
import { desktopRender, momentsBetween } from './core.js'
import { EVENTS0, eventsBetween } from './events.ts'
import { changeInv, crown, eat, eatGolden, flushInv, worldFacts } from './inventory.ts'
import type { WorldId } from './inventory.ts'
import { placesOf } from './places.ts'
import { defaultsFrom } from './options.ts'
import { timed } from './speed.ts'
import { heldWrote } from './held.ts'
import type { Options } from './options.ts'

export { EVENTS0, eventOpts, eventsBetween, nextEventAt, realFive, sameSource } from './events.ts'
export type { EventFacts, EventOpts, MomentKind } from './events.ts'

// register.tsx declares the same atoms (the validator's rule): keep keys and tags equal.
// bump a tag whenever its value's shape changes: a value an older version stored is then declined, not drawn
const hudA = atom({ plugin: 'hungerbar', key: 'hud' } as const, null, { shape: 'hud-4' })
const extraA = atom({ plugin: 'hungerbar', key: 'extra' } as const, null, { shape: 'extra-2' })
const eventsA = atom({ plugin: 'hungerbar', key: 'events' } as const, EVENTS0, { shape: 'events-1' })
export const LIVE0: Live = { working: false, lastTurnEnd: null, askedAt: null, hit: null, compactions: 0, effort: null, mode: null, act: null }
const liveA = atom({ plugin: 'hungerbar', key: 'live' } as const, LIVE0, { shape: 'live-5' })
const offA = atom({ plugin: 'hungerbar', key: 'off' } as const, false)
// the footer reads whether the band is drawn: the same keys and tags as register.tsx's and sites/band.tsx's
const OPT0: Options = defaultsFrom()
const optionsA = atom({ plugin: 'hungerbar', key: 'options' } as const, OPT0, { shape: 'options-9' })
const widgetA = atom({ plugin: 'hungerbar', key: 'widget' } as const, false)

let settings: Settings = { cacheTtl: '5m' }
export function setSettings(s: Settings): void {
  settings = s
}

let running = false
let again = false
let gitWanted = false
/** How many times the hud atom, the live atom and the memory were written (a test reads them through /hb status). */
let writes = 0
let liveWrites = 0
let memWrites = 0
export const hudWrites = () => writes
export const liveWriteCount = () => liveWrites
export const memoryWrites = () => memWrites
/** The memory's JSON as last saved, the same without limits.at (the refresh time, which moves every refresh), and when
 *  it was saved: it is written when anything but that time changed, and when only the time moved at most once a minute. */
let savedMemory: string | null = null
let savedMemoryKey: string | null = null
let savedMemoryAt = -Infinity
export const MEMORY_AT_EVERY_MS = 60_000
/** The memory as compared: limits.at taken out. */
export function memoryKey(m: { limits?: unknown } & Record<string, unknown>): string {
  const l = m.limits && typeof m.limits === 'object' ? { ...(m.limits as Record<string, unknown>), at: 0 } : m.limits
  return JSON.stringify({ ...m, limits: l })
}
/** True when the memory must be saved: something but limits.at changed, or only it moved and a minute has passed. */
export function memoryDue(json: string, key: string, now: number, last: { json: string | null; key: string | null; at: number }): boolean {
  if (key !== last.key) return true
  return json !== last.json && now - last.at >= MEMORY_AT_EVERY_MS
}
/** The last refresh's time (epoch ms), for the events' "since the last refresh". */
let lastRefresh: number | null = null

/** Ask git on the next refresh (a turn just ended); the collector still keeps it to once a minute. */
export function wantGit(): void {
  gitWanted = true
}

/** The local time's offset from UTC in minutes (east positive), for the fixed clock labels. */
export function tzOffset(now: number): number {
  return -new Date(now).getTimezoneOffset()
}

/** The live facts as they stand (steve.ts reads them for Steve's inventory before it writes the act). */
export async function readLiveFacts($: EngineInterface): Promise<Live> {
  return { ...LIVE0, ...(await read($, liveA)) }
}
/** Motion: Still (the look draws no stroll then, so his stroll's visits gather nothing). */
export async function motionStill($: EngineInterface): Promise<boolean> {
  try {
    return (await read($, optionsA))?.motion === 'still'
  } catch {
    return false
  }
}

/** Changes the live atom only when the change changes it (a step or a repeated event writes nothing). Never throws. */
export async function setLive($: EngineInterface, f: (l: Live) => Live): Promise<void> {
  try {
    const cur = await read($, liveA)
    if (JSON.stringify(f({ ...LIVE0, ...cur })) === JSON.stringify(cur)) return
    liveWrites++
    // the change is made again on the value the write lands on (update tries again on a version miss), so two writers
    // at once (the crew's notes, Steve's acts, a refresh) never write over one another's change
    heldWrote($, liveA, await update($, liveA, (v) => f({ ...LIVE0, ...v })))
  } catch {
    // the live facts are a help: the next event sets them again
  }
}

// ---------- the permission mode across a new start of the session's process ----------
// The mode (Haste: auto-accept; the map: plan) is learnt only from the classic hooks of a turn (UserPromptSubmit,
// Stop, PostCompact), into the live atom, which the session's process holds. The desktop app stops an idle session's
// process and starts it again when the session is used (seen: a session stopped and started again
// at 17:15:42 for /hb options, which starts no turn): the new process began with no mode, so Haste went until the next
// prompt. Now the mode is also kept per session in the store, and a new start takes it back: from the classic
// SessionStart of this process when it says one, else the one kept.
/** The store key of a session's last mode ({ v: 1, mode }); pruned with the session's world (house.ts sessionKeys). */
export const modeKey = (session: string): string => `mode@${session}`
let keptMode: string | null = null
let startMode: string | null = null
/** The classic SessionStart's permission_mode, heard before the mod is armed (restoreMode takes it). */
export function noteStartMode(m: unknown): void {
  if (typeof m === 'string' && m) startMode = m
}
/** Keeps the session's mode in the store when it changed (one write per change). Never throws. */
export async function keepMode($: EngineInterface, session: string | null, mode: string): Promise<void> {
  if (!session || !mode || keptMode === `${session}\n${mode}`) return
  keptMode = `${session}\n${mode}`
  try {
    await $.store.set(modeKey(session), { v: 1, mode })
  } catch {
    keptMode = null
  }
}
/** A mode as kept, or null. Pure. */
export function modeFrom(v: unknown): string | null {
  const m = v && typeof v === 'object' && !Array.isArray(v) && (v as { v?: unknown }).v === 1 ? (v as { mode?: unknown }).mode : null
  return typeof m === 'string' && m.length > 0 && m.length < 40 ? m : null
}
/** At the arm (a new start of the session's process, or a reload): while the live atom has no mode, it takes this
 *  process's SessionStart mode, else the one kept for this session. The mode taken, or null. Never throws. */
export async function restoreMode($: EngineInterface): Promise<string | null> {
  try {
    if ((await read($, liveA))?.mode) return null
    const session = await $.session.id().catch(() => null)
    const m = startMode ?? (session ? modeFrom(await $.store.get(modeKey(session))) : null)
    if (!m) return null
    await setLive($, (l) => (l.mode ? l : { ...l, mode: m }))
    if (startMode) await keepMode($, session, m)
    else if (session) keptMode = `${session}\n${m}`
    return m
  } catch {
    return null
  }
}
/** Forgets the kept mode (a test, or a module reload, starts clean). */
export function resetModeCache(): void {
  keptMode = null
  startMode = null
}

/** The crew as the live atom keeps it: absent while there is none (so a session with no helpers writes nothing). */
export function crewField(c: Crew): Live['crew'] {
  const n = c.subs.length + c.runs.length + c.jobs.length + c.watches.length + c.mates.length
  return n ? (c as Live['crew']) : undefined
}
/** The live facts with the session's helpers (look/crew.js) changed by f (the field left out when there is none).
 *  Pure. */
export function withCrew(l: Live, f: (c: Crew) => Crew): Live {
  const next = crewField(f(crewOf(l.crew)))
  const { crew: _c, ...rest } = l
  return next ? { ...rest, crew: next } : rest
}
/** The live facts after a refresh's agent listing (null: it failed or is not this refresh's): the subagents and
 *  teammates it shows, and what has gone by now. Pure. */
export function crewListed(l: Live, rows: readonly AgentRow[] | null, now: number): Live {
  if (!l.crew && !(rows ?? []).some((a) => !['completed', 'failed', 'killed'].includes(a.status))) return l
  return withCrew(l, (c) => (rows ? listed(c, rows, now) : pruned(c, now)))
}

async function refreshOnce($: EngineInterface): Promise<void> {
  const now = await $.clock.now()
  const live: Live = { ...LIVE0, ...(await read($, liveA)) }
  const memory = await loadMemory($)
  // /hb off: the readings go on, but the usage refresh is not asked
  let off = false
  try {
    off = (await read($, offA)) === true
  } catch {
    off = false
  }
  const raw = await gatherInputs($, live, now, settings, off)
  // (fast mode, for the band's Speed effect)
  const fast = await readSettingsFast($)
  if (Boolean(live.fast) !== fast) await setLive($, (l) => ({ ...l, fast }))
  // the helpers by kind (look/crew.js): the subagents and teammates the app lists, and what has gone by now
  const lst = lastListing()
  await setLive($, (l) => crewListed(l, lst && lst.at === now ? lst.rows : null, now))
  const auto = await readAuto($, now)
  // the terminal's rules over the readings, in one piece of work after a hook (speed.ts)
  const r = timed('reading the HUD (a refresh)', () => desktopRender(raw, Math.floor(now / 1000), withEarlyReset(memory, raw.usage), tzOffset(now), auto))
  const mem = JSON.stringify(r.memory), memKey = memoryKey(r.memory as unknown as Record<string, unknown>)
  if (memoryDue(mem, memKey, now, { json: savedMemory, key: savedMemoryKey, at: savedMemoryAt })) {
    savedMemory = mem
    savedMemoryKey = memKey
    savedMemoryAt = now
    memWrites++
    await saveMemory($, r.memory)
  }
  // compared with what the atom holds (not a module copy), so a reload does not rewrite an unchanged picture
  const prev: HudView | null = await read($, hudA)
  const ev0: Events = await read($, eventsA)
  const moments = prev ? momentsBetween(prev, r.view) : []
  let ev = eventsBetween(prev, r.view, moments, { now, prevNow: lastRefresh, finished: takeFinished(helpers) }, ev0)
  lastRefresh = now
  // Steve's commit and his meal take from his inventory (inventory.ts: nothing from the air): a gold block for the
  // commit (made from 9 gold ingots when he must), placed as the top of that quarter's terrain column (inv.crowned: the
  // world draws gold only there); a cod or bread for the drumstick. Without one, his walk to place the gold is not drawn
  // and the column keeps its own top; without food, no crumbs (the world reads inv.ate). The HUD's eat blink is the
  // reading's.
  // (this session's world: house.ts)
  const where = { session: raw.sessionId ?? null, folder: raw.cwd ?? null }
  ev = await withInventory($, ev, now, where)
  // what the band counted of his stroll since the last change goes to the store, so a close or a restart keeps it
  await flushInv($, where)
  if (JSON.stringify(ev) !== JSON.stringify(ev0)) heldWrote($, eventsA, await update($, eventsA, () => ev))
  if (JSON.stringify(prev) !== JSON.stringify(r.view)) {
    writes++
    heldWrote($, hudA, await update($, hudA, () => r.view))
  }
  if (JSON.stringify(await read($, extraA)) !== JSON.stringify(r.extra)) {
    await update($, extraA, () => r.extra as HudViewExtra)
  }
  // git last, off the drawing's path: a new reading folds into one more refresh
  if (gitWanted && raw.cwd) {
    gitWanted = false
    const before = gitNow()
    if (await refreshGit($, raw.cwd, now, r.due.git)) {
      if (gitNow() !== before) again = true
    }
  }
}

/** The events after Steve's inventory had its say on a new commit or meal (see refreshOnce). Never throws. */
async function withInventory($: EngineInterface, ev: Events, now: number, where: WorldId): Promise<Events> {
  const fresh = (k: string) => ev.fx.some((f) => f.kind === k && f.t0 === now)
  if (!fresh('commit') && !fresh('eat') && !fresh('gold')) return ev
  const noWalk = { ...ev, fx: ev.fx.filter((f) => !(f.kind === 'commit' && f.t0 === now)) }
  try {
    const w = worldFacts(await placesOf($))
    let placed = true
    await changeInv($, where, (inv) => {
      let cur = inv
      if (fresh('eat')) cur = eat(cur, now, w.wood) ?? cur
      // (Ultra started: he eats a golden apple he holds, the HUD's moment shows it)
      if (fresh('gold')) cur = eatGolden(cur, now)
      if (fresh('commit')) { const c = crown(cur, now, w.wood); placed = c.placed; cur = c.inv }
      return cur
    })
    return placed ? ev : noWalk
  } catch {
    // his inventory could not be read: no gold to place, so no walk (the meal's crumbs wait on inv.ate as well)
    return noWalk
  }
}

let current: Promise<void> = Promise.resolve()

/** Rebuilds the HUD. Calls made while one runs fold into one more, and resolve when that one is done. Never throws. */
export function refreshHud($: EngineInterface): Promise<void> {
  if (running) {
    again = true
    return current
  }
  running = true
  current = (async () => {
    try {
      do {
        again = false
        await refreshOnce($)
        await tickFooter($)
      } while (again)
    } catch {
      // a failed refresh keeps the last picture
    } finally {
      running = false
    }
  })()
  return current
}

/** "2h14m", "3d6h", "41m": a time left, the terminal's way. */
export function dur(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000))
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h >= 24) return `${Math.floor(h / 24)}d${h % 24}h`
  return `${h}h${String(m % 60).padStart(2, '0')}m`
}

/** Said under the prompt until the person has used /hb once. */
export const HB_HINT = 'type /hb for the menu'
/** Said at the end of the footer while the HUD is hidden (/hb hide draws no band). */
export const HIDDEN_NOTE = 'HUD hidden, /hb show'
/** The line while nothing has been read yet. */
export const WAITING = 'waiting for the first reading from the app'

/**
 * The footer line, plain text. While the band is drawn it says only what the band cannot: when the session and the
 * week reset ("session resets in 2h12m · week resets in 6d0h", "Fable resets SUN 18:00" when its reset differs from the
 * week's); undefined when there is none. While the band is not drawn (hidden, or the corner widget holds the HUD, or
 * /hb status) it spells out every figure ("session 62% left, resets in 2h12m · week 93% left · context 41% used ·
 * cache 4 min"). Minutes only, so it changes at most once a minute. Until /hb was first used (used false), the line
 * ends with the hint that /hb opens the menu.
 */
export function footerText(view: HudView, now: number, bandShown = false, used = true): string | undefined {
  const f = view.five
  const hint = used ? '' : HB_HINT
  if (f.unknown && !view.week && !view.ctx) return hint ? `${WAITING} · ${hint}` : WAITING
  const resets = f.resetMs !== null && f.resetMs !== undefined ? `resets in ${dur(f.resetMs - now)}` : ''
  const parts: string[] = []
  if (bandShown) {
    if (resets && !f.ultra && !f.unknown && !f.refilled) parts.push(`session ${resets}`)
    if (view.week?.resetMs !== null && view.week?.resetMs !== undefined) parts.push(`week resets in ${dur(view.week.resetMs - now)}`)
    if (view.fable && view.fable.resetLabel && view.fable.resetLabel !== view.week?.resetLabel) parts.push(`Fable resets ${view.fable.resetLabel}`)
  } else {
    const mark = f.stale ? '~' : ''
    parts.push(f.ultra ? 'session: no limit'
      : f.unknown ? 'session: no reading yet'
        : f.refilled ? 'session 100% left'
          : f.poison !== undefined ? `session 0% left, extra credits paying${resets ? `, ${resets}` : ''}`
            : `session ${mark}${f.left}% left${resets ? `, ${resets}` : ''}`)
    parts.push(view.week ? `week ${view.week.stale ? '~' : ''}${view.week.left}% left` : 'week: no reading yet')
    if (view.ctx) parts.push(`context ${view.ctx.pct}% used`)
    if (view.cache.endedAt !== null) {
      const left = view.cache.ttlS - (now - view.cache.endedAt) / 1000
      parts.push(left > 0 ? `cache ${Math.ceil(left / 60)} min` : 'cache cold')
    }
  }
  if (hint) parts.push(hint)
  return parts.length ? parts.join(' · ') : undefined
}

/** The footer and the refresh work only once a desktop session armed the mod (register.tsx): a terminal session gets
 *  no footer line, no git run and no store write from it. */
let desktopArmed = false
export function setArmed(on: boolean): void {
  desktopArmed = on
}
export const isArmed = (): boolean => desktopArmed

/** Has the person used /hb (register.tsx keeps it in the store under 'hb-used')? Until then the footer carries the hint. */
let used = true
export function setUsed(on: boolean): void {
  used = on
}
export const isUsed = (): boolean => used

/** The footer line last sent (undefined: none, or cleared), so the same text is not sent again every tick. */
let lastFooter: string | undefined
/** The line was cleared from outside (Footer line OFF, the start): the next tick sends it again. */
export function forgetFooter(): void {
  lastFooter = undefined
}

/** Sends the footer line when it changed (force: send it even when it did not, after the line was cleared). The band
 *  counts as drawn unless the HUD is hidden or the corner widget holds it. Footer line OFF clears it. Never throws. */
export async function tickFooter($: EngineInterface, force = false): Promise<void> {
  if (!desktopArmed) return
  try {
    if (await read($, offA)) {
      if (lastFooter !== undefined || force) $.ui.status(undefined)
      lastFooter = undefined
      return
    }
    const view = await read($, hudA)
    if (!view) return
    const o: Options = { ...OPT0, ...(await read($, optionsA)) }
    // Footer line OFF: our line is cleared (once), and the next tick after it is back ON sends it again
    if (!o.footer) {
      if (lastFooter !== undefined || force) $.ui.status(undefined)
      lastFooter = undefined
      return
    }
    const widget = await read($, widgetA)
    const bandShown = !o.hidden && !(o.place === 'corner' && widget)
    const said = footerText(view, await $.clock.now(), bandShown, used)
    // hidden draws no band at all: the line says so, and how to bring it back
    const text = o.hidden && said !== undefined ? `${said} · ${HIDDEN_NOTE}` : said
    if (text === lastFooter && !force) return
    lastFooter = text
    $.ui.status(text)
  } catch {
    // the footer comes back on the next tick
  }
}
