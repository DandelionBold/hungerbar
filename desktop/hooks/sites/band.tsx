// The band above the prompt: the look's HUD picture (look/hud.js hudSvg) for the view (a demo's in its place while
// /hb demo is on), sized from the body's columns and drawn with the person's options (options.ts lookOptions). It reads
// every atom it draws from (the view, the events, the demo, the options, the textures, /hb off, the widget), so a
// change of any of them draws it again. Any throw, or a picture past the size budget, draws the plain text line instead
// (it says the HUD could not be drawn, and /hb status says why: bandError): the band never goes blank. Under the
// picture, while Menu buttons is ON, a slim row of the app's own buttons opens the Game Menu, Statistics or Options.
// The HUD hidden (/hb hide, the game's F1) draws no band at all: the row goes back to the app.
// Behind chat: World: Steve's world is drawn for the whole window behind the chat
// (the Backdrop hook's world, sites/extras.tsx, from this file's windowInputs: the same atoms as the band); once it has
// been drawn (noteWindow) the band draws only the HUD (its ground 'clear', the hotbar's frame on what he holds in the
// window world) and the window world's places are the session's (places.ts). With Dirt or OFF the band draws its
// world as before.
// The one-shot timer: after each refresh, when a moment, the action bar's line or a toast
// ends within 10 s, ONE $.clock.after is armed for that moment (never two pending) and the band is drawn again then.
//
// Hover and click (Options > HUD, ON by default): a picture cannot be pressed and its CSS :hover did not work in the
// real app, so while it is ON the band lays a see-through Client (sites/pointer.tsx) over the picture. That region
// turns the pointer into the zone under it (hudSvg's zones) and posts it: notePointer keeps the zone pointed at in the
// "pointer" atom, which draws the picture again with that zone's own tooltip shown (opts.tip); a click on a zone opens
// its screen (zoneOpens). OFF, or a picture with no zones: the band is drawn exactly as before.
// Only zones with a tooltip are marked for hover (an empty hotbar cell is not), so pointing at the others writes
// nothing and draws nothing; a press works on every zone. The zone kept is shown only while the layer stays in the
// band's tree: it carries the time it was noted, and one noted before the layer last came back is never drawn (the
// band hidden, /hb off, the ban screen, the corner widget, a survey, Hover and click turned off and on). Those also
// clear it.
import { getPlaces, placesFrom, sessionKey, setPlaces } from '../places.ts'
import { peekHouse, seedOf } from '../house.ts'
import { nextVisit, nextWorldChange, noteSettled, peekInv, settle, worldFacts } from '../inventory.ts'
import { invViewOf } from '../inv-view.js'
import type { Places } from '../look/walk.js'
import { atom, read, update } from 'claude-code'
import type { Elements, EngineInterface, RenderElement, RenderViewport } from 'claude-code'

import type { HbDemo, HbPointer, HudView, Live } from '../../types'
import { applyDemo, demoNextAt, demoOpts } from '../demo.ts'
import { EVENTS0, eventOpts, nextEventAt, steveNextAt, steveOf } from '../events.ts'
import { CREW0, crewNextAt, pruned } from '../look/crew.js'
import { deathLineNextAt, hudSvg, nextGlide, POP_MS, skyRedrawDue } from '../look/hud.js'
import type { HudMoments, HudOpts, SkyGlide, WindowPicture } from '../look/hud.js'
import { newYearIn, newYearNextAt } from '../look/newyear.js'
import { barNextAt } from '../look/winter.js'
import { COLUMN_PX, ID_PREFIX } from '../look.ts'
import { defaultsFrom, hadSessionSky, lookOptions, newYearOf, OPTIONS_KEY, saveOptions, setOption, SKY_KEY, skyOpts, winterOf } from '../options.ts'
import type { LookFacts, Options } from '../options.ts'
import { openFromBand } from '../screens/menu.tsx'
import { footerText, LIVE0 } from '../state.ts'
import { clockMs, noteSince, timed } from '../speed.ts'
import { buttonWords, layerWords, mergeLog, seenOf } from './pointer-log.ts'
import type { PointerEntry, PointerWhat } from './pointer-log.ts'
import { drawWarm, packWaiting, TEX0 } from '../textures.ts'
import { allHeld, clockDue, heldClock, heldRead, heldSession, sessionDue } from '../held.ts'
import { behindFor, behindOld, bringsSky, noteWorld, REACH_X, REACH_Y, resetBehind } from './behind.ts'
import { ROW_PX } from './backdrop.ts'
import { coldBand, noteBandPicture } from './kept.ts'
import type { HbKeptBand } from './kept.ts'
import { noteTitleColumn, titleReady } from './title.tsx'

// The atoms this file reads (the validator's rule: declared in the file that reads them; keys and shape tags equal to
// register.tsx's and state.ts's).
const OPT0: Options = defaultsFrom()
const hudA = atom({ plugin: 'hungerbar', key: 'hud' } as const, null, { shape: 'hud-4' })
const eventsA = atom({ plugin: 'hungerbar', key: 'events' } as const, EVENTS0, { shape: 'events-1' })
const demoA = atom({ plugin: 'hungerbar', key: 'demo' } as const, null, { shape: 'demo-2' })
const offA = atom({ plugin: 'hungerbar', key: 'off' } as const, false)
const optionsA = atom({ plugin: 'hungerbar', key: 'options' } as const, OPT0, { shape: 'options-9' })
const texA = atom({ plugin: 'hungerbar', key: 'textures' } as const, TEX0, { shape: 'tex-1' })
const widgetA = atom({ plugin: 'hungerbar', key: 'widget' } as const, false)
const liveA = atom({ plugin: 'hungerbar', key: 'live' } as const, LIVE0, { shape: 'live-5' })
/** The zone of the band the pointer is on (Hover and click ON) and when it was noted, written by notePointer only when
 *  it changes. */
export const POINTER0: HbPointer = { hover: null, at: 0 }
const pointerA = atom({ plugin: 'hungerbar', key: 'pointer' } as const, POINTER0, { shape: 'pointer-2' })

/** The pointer region's key (the ui.message hook in register.tsx is matched to it). */
export const POINTER_KEY = 'hb-pointer'
/** One zone of the picture, as hudSvg lists them (CSS px from the picture's top left); tip: it has a tooltip. */
export type Zone = { id: string; x: number; y: number; w: number; h: number; tip?: boolean }
/** The picture as this file reads it: hudSvg's, with the zones and tips the look may not list yet. */
type Picture = ReturnType<typeof hudSvg> & { zones?: unknown; tips?: unknown }
/** hudSvg's options with the zone whose tooltip is shown (the look's contract: opts.tip). */
type BandOpts = HudOpts & { tip?: string }

/** The zone ids of a picture that have a tooltip: each tooltip's id, and 'level' when the XP bar's tooltip is there
 *  (the bar and the level number share it). Pure. */
export function tipIdsOf(tips: unknown): Set<string> {
  const out = new Set<string>()
  if (!Array.isArray(tips)) return out
  for (const t of tips as { id?: unknown }[]) if (t && typeof t.id === 'string') out.add(t.id)
  if (out.has('xp')) out.add('level')
  return out
}

/** The zones of a picture as fractions of its size (what the pointer region takes), each marked tip when `tips` holds
 *  its id, or [] when there are none or the picture has no size. Anything malformed is left out. Pure. */
export function zoneFractions(zones: unknown, w: number, h: number, tips: ReadonlySet<string> = new Set()): Zone[] {
  if (!Array.isArray(zones) || !(w > 0) || !(h > 0)) return []
  const r = (n: number) => Math.round(n * 10_000) / 10_000
  const out: Zone[] = []
  for (const z of zones as Partial<Zone>[]) {
    if (!z || typeof z.id !== 'string' || ![z.x, z.y, z.w, z.h].every((n) => typeof n === 'number' && Number.isFinite(n))) continue
    if (z.w! <= 0 || z.h! <= 0) continue
    out.push({ id: z.id, x: r(z.x! / w), y: r(z.y! / h), w: r(z.w! / w), h: r(z.h! / h), ...(tips.has(z.id) ? { tip: true } : {}) })
  }
  return out.slice(0, 64)
}

// ---------- the layer's place in the band's tree ----------
/** When the pointer layer last came into the band's tree (epoch ms), or null while it is not in it. */
let layerSince: number | null = null
/** The last drawing put the layer in the tree (drawBand sets it; bandSite reads it). */
let layerDrawn = false
/** A hover is kept in the atom (notePointer wrote one, clearPointer not yet run): a band drawn without the layer clears
 *  it. */
let hoverKept = false
/** The zone ids with a tooltip in the last picture drawn with the layer. */
let tipIds: ReadonlySet<string> = new Set()
/** The layer is in the band's tree, and since when (null: not now). For /hb status and the tests. */
export const layerShownSince = (): number | null => layerSince

/** The band was drawn (or given back) without the layer: a hover kept from before is never shown again, and it is
 *  cleared, after this drawing, off its path. Never throws. */
function leaveLayer($: EngineInterface): void {
  layerSince = null
  if (!hoverKept) return
  hoverKept = false
  void clearPointer($).catch(() => undefined)
}

/** A picture longer than this is not drawn (the rule; the Svg cap is 131,072): the text line is. */
export const PICTURE_MAX = 100_000
/** The one-shot timer looks this far ahead; anything later waits for the next refresh (every 15 s). */
export const ONE_SHOT_WITHIN_MS = 130_000 // a moment's end (within 10 s), or Steve's bedtime (2 min after a turn)

/** The figures as one line, in plain words: the band's fallback, /hb status and the widget off desktop. */
export function bandLine(v: HudView): string {
  const f = v.five
  const five = f.unknown ? '5h ?'
    : f.ultra ? '5h no limit'
    : f.refilled ? '5h 100% full'
    : f.poison !== undefined ? `5h 0% · extra lights ${f.poison}`
    : `5h ${f.stale ? '~' : ''}${f.left}%${f.resetLabel ? ` back ${f.resetLabel}` : ''}`
  const parts = [five]
  parts.push(v.week ? `week ${v.week.stale ? '~' : ''}${v.week.left}%${v.week.resetLabel ? ` back ${v.week.resetLabel}` : ''}` : 'week ?')
  if (v.fable) parts.push(`Fable ${v.fable.left}% back ${v.fable.resetLabel}`)
  if (v.ctx) parts.push(`context ${v.ctx.pct}% (${v.ctx.tokens}/${v.ctx.window})`)
  if (v.level) parts.push(`level ${v.level}`)
  parts.push(`${v.model.name} ${v.model.tier} ${v.model.numeral}${v.model.effortGuess ? '?' : ''}`)
  parts.push(`${v.prompts} prompts`)
  if (v.cost) parts.push(`$${v.cost}`)
  if (v.extra) parts.push(`extra $${v.extra.dollars}${v.extra.out ? ' used up' : v.extra.paying ? ' paying' : ''}`)
  if (v.reset) parts.push(v.reset === 'held' ? 'reset held' : v.reset === 'suggest' ? 'reset: use it soon' : 'reset: use it now')
  if (v.respawn) parts.push(v.respawn.which === 'session' ? `respawn ${v.respawn.label}` : `ban lifted ${v.respawn.iso}`)
  if (v.helpers?.length) parts.push(`${v.helpers.length} helpers at work`)
  if (v.modes?.length) parts.push(v.modes.join(' + '))
  if (v.cfgError) parts.push('config error')
  if (v.demo) parts.push(`DEMO ${v.demo}`)
  if (v.agents && !v.helpers?.length) parts.push(`${v.agents} helpers`)
  if (v.moths.length) parts.push(`moths: ${v.moths.join(', ')}`)
  if (v.git) parts.push(`${v.git.branch ? `${v.git.branch} ` : ''}${v.git.files} files changed${v.git.added || v.git.removed ? ` +${v.git.added ?? 0} -${v.git.removed ?? 0}` : ''}`)
  if (v.working) parts.push('working')
  return parts.join(' · ')
}

/** The first words of the text line: it says the HUD failed, and where to read why. */
export const FAILED_LINE = 'Hungerbar could not draw the HUD this time (/hb status says why)'

/** The text line, which itself never throws: it says the HUD failed, then the figures in the footer's plain words,
 *  the action bar's line and the toast. */
export function textLine(view: HudView, opts: Pick<HudOpts, 'news' | 'toast'>, now: number | null): string {
  let figures = ''
  try {
    if (now !== null) figures = footerText(view, now, false, true) ?? ''
  } catch {
    // the first words alone
  }
  return [FAILED_LINE, figures, opts.news ? opts.news.text : '', opts.toast ? `${opts.toast.title}: ${opts.toast.text}` : ''].filter(Boolean).join(' · ')
}

/** Why the band last fell back to its text line, or null since a good drawing (/hb status reads it). */
let lastError: string | null = null
export const bandError = (): string | null => lastError
/** A test starts clean. */
export function resetBandError(): void {
  lastError = null
}

/** The row of buttons under the picture: the app's own, dim, right-aligned. A press only opens a pane. */
export function menuButtons($: EngineInterface, ui: Elements['desktop']): RenderElement {
  const { Box, Button } = ui
  return (
    <Box flexDirection="row" justifyContent="flex-end" columnGap={1}>
      <Button key="hb-row-menu" dimColor onPress={() => void openFromBand($, 'menu')}>Menu</Button>
      <Button key="hb-row-stats" dimColor onPress={() => void openFromBand($, 'statistics')}>Statistics</Button>
      <Button key="hb-row-options" dimColor onPress={() => void openFromBand($, 'options')}>Options</Button>
    </Box>
  )
}

/** The picture for one band: hudSvg as an image Svg (an interactive one is a frame that goes blank on every change of picture: a flicker; its :hover never worked in the app), with the row of buttons under it when one
 *  is given, or the text line alone on any throw. With `pointer` (Hover and click ON) and a picture that lists its
 *  zones, the see-through pointer region lies over the picture (and layerDrawn says so). */
/** The last drawing's layout (look/world.js places), for bandTree to note. */
let lastPlaces: Places | null = null
/** The last picture drawn (kept for the first drawing after a reload, sites/kept.ts), or null on a throw. */
let lastPic: Picture | null = null

/** The row of buttons under the band, CSS px (about: what is too much is cut). */
const ROW_H = 40
/** What a band brings from behind it, for its picture's height (sites/behind.ts), or null. */
type Behind = (h: number) => { source: string; w: number; h: number } | null
export function drawBand(view: HudView, opts: BandOpts, ui: Elements['desktop'], now: number, row: RenderElement | null = null, pointer = false, behind: Behind | null = null): RenderElement {
  const { Box, Client, Svg, Text } = ui
  layerDrawn = false
  try {
    const pic: Picture = hudSvg(view, opts)
    lastPlaces = (pic as { places?: Places }).places ?? null
    if (typeof pic.source !== 'string') throw new Error('the look gave no picture')
    if (pic.source.length >= PICTURE_MAX) throw new Error(`the picture was too long (${pic.source.length} characters, the most is ${PICTURE_MAX - 1})`)
    lastError = null
    lastPic = pic
    const tips = pointer ? tipIdsOf(pic.tips) : new Set<string>()
    const zones = pointer ? zoneFractions(pic.zones, pic.w, pic.h, tips) : []
    if (zones.length) {
      layerDrawn = true
      tipIds = tips
    }
    const band = zones.length ? (
      <Box justifyContent="center">
        <Box position="relative">
          <Svg source={pic.source} alt={pic.alt} width={pic.w} height={pic.h} />
          <Box mono position="absolute" top={0} left={0} right={0} bottom={0} overflow="hidden">
            <Client key={layerKey()} module="./pointer.tsx" props={{ zones, rows: Math.round((pic.h / ROW_PX) * 100) / 100 }} width="100%" height={Math.ceil(pic.h / ROW_PX)} />
          </Box>
        </Box>
      </Box>
    ) : (
      <Box justifyContent="center">
        <Svg source={pic.source} alt={pic.alt} width={pic.w} height={pic.h} />
      </Box>
    )
    const whole = row ? (
      <Box flexDirection="column">
        {band}
        {row}
      </Box>
    ) : band
    const sky = behind?.(pic.h + (row ? ROW_H : 0)) ?? null
    if (!sky) return whole
    // (the piece of the world behind the band reaches past the band's place, over the app's box, and is cut there; the
    // band is laid over it)
    return (
      <Box position="relative" flexDirection="column">
        <Box position="absolute" top={-REACH_Y / ROW_PX} bottom={-REACH_Y / ROW_PX} left={-REACH_X / COLUMN_PX} right={-REACH_X / COLUMN_PX} overflow="hidden" justifyContent="center" alignItems="center">
          <Svg source={sky.source} alt="" width={sky.w} height={sky.h} />
        </Box>
        <Box position="relative" flexDirection="column">{whole}</Box>
      </Box>
    )
  } catch (e) {
    layerDrawn = false
    lastPic = null
    lastError = String((e as Error)?.message ?? e).slice(0, 200) || 'unknown'
    return (
      <Box>
        <Text key="hb-line">{textLine(view, opts, now)}</Text>
      </Box>
    )
  }
}

/** Minutes since local midnight (for Sky time: My clock), with their fraction (every picture of a day names
 *  the same midnight, so its sky goes on where the last one was). */
export function localMinutes(now: number): number {
  const d = new Date(now)
  return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 + d.getMilliseconds() / 60_000
}

// ---------- the sky's glide ----------
/** The store's record of the sky's glide (options.ts SKY_KEY), { v: 1, glide }: there is none before the first glide's
 *  picture (the old rule's frozen noon showed); a reload goes on with a glide under way. With sky: 'session', or while the
 *  stored options are still an older version's with Session, the session's sky showed until now (Sky time is My clock by
 *  default since): the first picture glides from it. */
export { SKY_KEY }
type SkySeen = { view: { five?: unknown; extra?: unknown }; opts: HudOpts }
let skyStored: { glide: SkyGlide | null } | null = null
let skyWasSession = false
let skyRead: Promise<void> | null = null
let skyPrev: SkySeen | null = null
let skyKept: string | null = null
const glideFrom = (v: unknown): SkyGlide | null => {
  const g = v as Partial<SkyGlide> | null
  return g && typeof g === 'object' && Number.isFinite(g.lag) && Number.isFinite(g.at) ? { lag: Number(g.lag), at: Number(g.at) } : null
}
/** The glide this picture's sky takes (look/hud.js nextGlide), the band's and the window world's alike (one sky): the
 *  last picture's sky is kept here; the store's record is read once a process. Never throws. */
export async function skyGlideFor($: EngineInterface, view: HudView | null, o: Options, now: number): Promise<SkyGlide | null> {
  try {
    if (!skyRead) {
      skyRead = (async () => {
        try {
          const r = (await $.store.get(SKY_KEY)) as { v?: number; glide?: unknown } | null | undefined
          skyStored = r && typeof r === 'object' && r.v === 1 ? { glide: glideFrom(r.glide) } : null
          skyWasSession = (r as { sky?: unknown } | null | undefined)?.sky === 'session' || hadSessionSky(await $.store.get(OPTIONS_KEY))
        } catch {
          skyStored = { glide: null } // (not read: no glide, rather than one from a noon that may never have shown)
        }
      })()
    }
    await skyRead
    const v = { five: view?.five, extra: view?.extra }
    const sky = skyOpts(o, { now, localMinutes: localMinutes(now) }) as HudOpts
    // (nothing drawn here yet, and the session's sky showed until now: that is the last picture's)
    const was: SkySeen | null = skyPrev ?? (skyWasSession ? { view: v, opts: { ...(skyOpts({ ...o, skyTime: 'session' }, { now, localMinutes: localMinutes(now) }) as HudOpts), skyGlide: skyStored?.glide ?? null } } : null)
    const glide = nextGlide(was, skyStored, v, sky, now)
    skyPrev = { view: v, opts: { ...sky, skyGlide: glide } }
    return glide
  } catch {
    return null
  }
}
/** From the refresh, off the drawing: the store gets the sky's glide when it changed, and the record once (so a reload
 *  knows the clock's sky showed, and goes on with a glide under way). Never throws. */
export async function keepSkyGlide($: EngineInterface): Promise<void> {
  if (!skyPrev) return
  const glide = skyPrev.opts.skyGlide ?? null, rec = JSON.stringify({ v: 1, glide })
  if (rec === skyKept) return
  try {
    await $.store.set(SKY_KEY, { v: 1, glide })
    skyKept = rec
    skyStored = { glide }
  } catch {
    // the next refresh tries again
  }
}
/** Forgets the sky's glide as a reload does (tests; the store is kept). */
export function resetSkyGlide(): void {
  skyStored = null
  skyWasSession = false
  skyRead = null
  skyPrev = null
  skyKept = null
}

/** The live view with Steve's act at `now` (events.ts steveOf over the live atom's facts): the world's one field that
 *  moves with time, so it is added when the band draws, never stored. Pure. */
export function withSteve(view: HudView, live: Pick<Live, 'working' | 'askedAt' | 'act' | 'walk' | 'strollFrom' | 'crew'>, now: number): HudView {
  // (and the session's helpers by kind: the look draws each one's creature from it, look/crew.js)
  // (always a crew, an empty one when there is none: the look draws a demo's stand-in allays from view.agents only when
  // the view has no crew at all, and a real session's view.agents, the last listing's count, must never stand in)
  const crew = live.crew ? pruned(live.crew, now) : CREW0
  return { ...view, world: { ...(view.world ?? {}), steve: steveOf(live, now), ...(live.walk ? { walk: live.walk } : {}), ...(live.strollFrom != null ? { strollFrom: live.strollFrom } : {}), crew } }
}

/** The view the world is drawn from, the band's and the window's alike: the live view with Steve's act at now (a demo's
 *  view as it is), his house (this project's design) as far as this session has built it (house.ts), and this
 *  session's inventory (inventory.ts; each session keeps its own world, house.ts) with what his stroll has
 *  gathered since it was last counted (by what the last picture showed: its places say whether it drew the stroll; kept
 *  in memory for the next change, or the refresh, to store). A demo's world has none (he holds what the job needs);
 *  before it is read, he has nothing (loading), and the band is drawn again once it is. His dig zone is the
 *  inventory's (look/ground.js). Reads no atom (the caller has), never awaits the store. */
async function worldView($: EngineInterface, view: HudView, demo: HbDemo | null, liveNow: Live, now: number, o: Options, sessionNow?: string | null): Promise<HudView> {
  drawnAt = now
  // (New Year at a time he named is drawn over his own world: a demo of the day only)
  const own = !demo || typeof demo.at === 'number'
  const shown0 = own ? applyDemo(withSteve(view, liveNow, now), demo) : applyDemo(view, demo)
  // this session's world (kept per session, house.ts): its house as far as it built it, its inventory
  const session = sessionNow !== undefined ? sessionNow : await sessionKey($)
  const where = { session, folder: view.world?.folder ?? null }
  const house = !own ? null : peekHouse($, where)
  const inv0 = !own ? null : peekInv($, where)
  const placesNow = getPlaces(session) ?? lastPlaces
  const so = { still: o.motion === 'still', seed: seedOf(where), wood: worldFacts(placesNow).wood, tier: view.model?.tier ?? null }
  const inv = inv0 ? settle(inv0, liveNow, placesNow, now, so) : null
  if (inv0 && inv) noteSettled(where, inv0, inv)
  // the visits of his stroll this picture draws: the one in progress (settle keeps it) and the next, as his
  // inventory will pick it when it begins (settle run ahead to its start; pure, nothing kept)
  const visits = inv && placesNow ? [inv.visit, nextVisit(inv, liveNow, placesNow, now, so)].filter((v) => !!v) : []
  // (one function says what of his inventory the look is given, here and in the offline pictures)
  const invView = inv ? invViewOf(inv as never, visits, { wood: worldFacts(placesNow).wood, seed: so.seed }) : !own ? null : { items: {}, ate: null, loading: true }
  return house || invView ? { ...shown0, world: { ...(shown0.world ?? {}), ...(house ? { house } : {}), ...(invView ? { inv: invView } : {}), ...(inv && inv.zone ? { zone: inv.zone } : {}) } } : shown0
}

/** What the AbovePrompt hook reads of its props. */
export type BandProps = { hasSurvey: boolean; bodyColumns: number }

/**
 * The band's drawing on desktop, or null to leave the row to the engine: a survey is up, /hb off, the HUD hidden
 * (/hb hide), the HUD is in the corner widget (Place: Corner widget, and the widget is placed), or no reading yet.
 * Whatever it draws, it keeps whether the pointer layer is in the tree: drawn without it (or not drawn, or a throw),
 * a hover kept from before is never shown again.
 */
export async function bandSite($: EngineInterface, props: BandProps, ui: Elements['desktop']): Promise<RenderElement | null> {
  const drawn = { layer: false }
  // the chat column's width, for the world behind the chat (whatever the band draws, a survey or the HUD hidden too)
  noteColumn($, props.bodyColumns)
  bandHand = null
  try {
    return await bandTree($, props, ui, drawn)
  } finally {
    if (!drawn.layer) leaveLayer($)
  }
}

/** (held.ts): the time for a drawing: the wall clock without a wait in the app (its clock checked at most
 *  every 5 s, not awaited), the engine's clock awaited where it is not the wall clock (a test's mock clock). */
function nowOf($: EngineInterface): number | Promise<number> {
  return heldClock(clockDue() ? $.clock.now() : null)
}
/** (held.ts): this session's id, held once read (asked again at most every minute, not awaited; a change
 *  draws everything again). */
function sessionOf($: EngineInterface): string | null | Promise<string | null> {
  return heldSession(sessionDue() ? sessionKey($) : null, () => redrawSoon($))
}

async function bandTree($: EngineInterface, props: BandProps, ui: Elements['desktop'], drawn: { layer: boolean }): Promise<RenderElement | null> {
  // (the hook's parts timed, speed.ts: its reads, its world view, its drawing)
  const r0 = clockMs()
  if (props.hasSurvey) return null
  // (every atom the band may need read at once: one wait on the host, not ten one after another, each of
  // which let the other hooks of a start run first and counted their time as the band's; the texture atom is read so a
  // new pack (an import) draws the band again, the look holds the pack itself)
  // (held.ts: once each atom has been read, its value comes from memory, kept true by the writes, which
  // draw the band again when a value changes: no wait on the host)
  const asked = [
    heldRead(offA, () => read($, offA)), heldRead(optionsA, () => read($, optionsA)), heldRead(texA, () => read($, texA)), heldRead(widgetA, () => read($, widgetA)), heldRead(hudA, () => read($, hudA)),
    heldRead(demoA, () => read($, demoA)), heldRead(eventsA, () => read($, eventsA)), nowOf($), heldRead(liveA, () => read($, liveA)), sessionOf($),
  ] as const
  const [off, o0, , widget, view, demo, ev, now, live0, session] = (allHeld(asked) ? asked : await Promise.all(asked)) as [
    boolean, Options, unknown, boolean, HudView | null, HbDemo | null, typeof EVENTS0, number, Live, string | null,
  ]
  if (off) return null
  const o = { ...OPT0, ...o0 }
  // (the pointer's zone only with Hover and click ON, read and awaited as before: the band
  // is subscribed to it, so a hover draws the band alone, not everything)
  const pointerNow = o.pointer === 'on' ? await read($, pointerA) : POINTER0
  // hidden (the game's F1): no band at all, so the room goes back to the conversation; the footer spells the figures
  if (o.hidden) return null
  if (o.place === 'corner' && widget) return null
  if (view === null) return null
  // while a demo is on, its own one-shots play and the live ones wait: the picture is the demo's alone
  const width = Math.round(props.bodyColumns * COLUMN_PX)
  // (while the look's code is cold after a start, the kept picture of this width stands in and the code is
  // warmed off the hooks, sites/kept.ts; a demo, or Hover and click ON with its layer, is drawn at once)
  if (!demo && o.pointer !== 'on') {
    const k = await coldBand($, width, now)
    if (k) return keptBand(ui, k, o.menuRow ? menuButtons($, ui) : null)
  }
  const live = demo && typeof demo.at !== 'number' ? { moments: {} } : eventOpts(ev, now)
  const d = demoOpts(demo, now)
  // the game's dark ground in both app modes: its figures are drawn for it (on the light ground they washed out)
  const mode = 'dark'
  const facts: LookFacts = { width, now, mode, moments: { ...live.moments, ...(d.moments ?? {}) }, localMinutes: localMinutes(now), idPrefix: ID_PREFIX }
  const news = d.news ?? ('news' in live ? live.news : undefined)
  const toast = d.toast ?? ('toast' in live ? live.toast : undefined)
  if (news) facts.news = news
  if (toast) facts.toast = toast
  // (fast mode is the Speed effect: the refresh keeps the setting in the live atom)
  if (live0?.fast || d.fast) facts.fast = true
  const opts: BandOpts = lookOptions(o, facts)
  if (d.hidden) opts.hidden = true
  if (d.scale) opts.scale = d.scale
  // the world is behind the chat: the band keeps only the HUD, its hotbar frame on what he holds there
  const behind = worldBehind(o)
  if (behind && opts.ground === 'world') opts.ground = 'clear'
  if (behind && windowHand) opts._hand = windowHand
  // (the band brings the world behind it, darkened as Bar Glass says: then its own ground has no black of its own)
  const brings = behind && !opts.hidden && !!windowNote && bringsSky(o)
  if (brings) opts.wash = 0
  // a layer the app reported as failed is left out (the engine draws the band again unasked after the fault)
  const pointer = o.pointer === 'on' && layerFault === null
  if (pointer) {
    // the zone pointed at shows its own tooltip, drawn visible (no CSS :hover needed), only when it was noted while
    // the layer has been in the tree (a layer coming back now shows none from before)
    const p = pointerNow
    if (p.hover && layerSince !== null && p.at >= layerSince) opts.tip = p.hover
  }
  // Steve's act comes from the live facts; a demo draws its own view as it is
  const liveNow = { ...LIVE0, ...live0 }
  noteSince('the band: reading its atoms', r0)
  const w0 = clockMs()
  const shown = await worldView($, view, demo, liveNow, now, o, session)
  noteSince('the band: its world view (his house and inventory)', w0)
  // (a big change of the sky's time glides; set only while one is under way, so other pictures stay the same)
  // (a demo with its own time of day shows it at once: no glide, and the live sky's is left as it is)
  const glide = d.tick === undefined ? await skyGlideFor($, shown, o, now) : null
  if (glide) opts.skyGlide = glide
  if (d.tick !== undefined) opts.tick = d.tick
  // (New Year's last seconds are the title's, in front of the chat, where the app gives it a place)
  if (titleReady() && newYearIn(opts, shown) !== null) opts.nyFront = true
  // (what just landed in his hotbar pops: from the first picture that shows its count grown)
  const pops = demo ? d.pops : popsAt(session ?? '', shown.world?.inv, now, 2 * POP_MS)
  if (pops) opts.pops = pops
  // the band's picture is the mod's most frequent heavy work, timed on its own (speed.ts)
  const row = o.menuRow ? menuButtons($, ui) : null
  // (with our own drawings until the pack is warm, then drawn again with it: textures.ts drawWarm)
  const tree = timed('drawing the band', () => drawWarm($, () => drawBand(shown, opts, ui, now, row, pointer, brings ? (h) => behindFor(o, now, { width, h }) : null)))
  // (at a start, while his game's pictures are still being read, the band's place stays empty, as large as
  // the band will be, so nothing jumps and our own icons never flash by; the drawing above told the pack what is wanted)
  if (!demo && packWaiting(o.textureSet) && lastPic) {
    const { Box, Svg } = ui
    // (no name `h` here: the JSX is made by a function of that name)
    const { w, h: tall, alt } = lastPic as { w: number; h: number; alt: string }
    return (
      <Box justifyContent="center">
        <Svg source={`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${tall}" viewBox="0 0 ${w} ${tall}"></svg>`} alt={alt} width={w} height={tall} />
      </Box>
    )
  }
  // (kept for the first drawing after a reload; a demo's never)
  // (nor one that counts New Year in: shown later it would count from there again)
  if (lastPic) noteBandPicture(demo || (lastPic as { newYear?: boolean }).newYear ? null : lastPic, width, now)
  // the hand the hotbar's frame was drawn with (the window world's): the window world checks it against its own
  bandHand = behind && lastError === null ? JSON.stringify(opts._hand ?? null) : null
  // where things stand in this band, for Steve's next walk (steve.ts): read at once, as drawBand is synchronous (with
  // the world behind the chat the band draws none: the window world's places stand)
  if (!demo && lastPlaces && !behind) setPlaces(session, lastPlaces, 'band')
  // read at once (drawBand is synchronous): another drawing cannot have run in between
  drawn.layer = layerDrawn
  if (drawn.layer && layerSince === null) layerSince = now
  return tree
}

// ---------- the item pop ----------
/** Each session's world as the band last drew his items, and when each item's count last grew in a drawing (epoch ms). */
const popSeen = new Map<string, { items: Record<string, number>; at: Record<string, number> }>()
/** Steve's items that just landed (look/hud.js opts.pops: by id, ms since): an item pops from the first picture that
 *  shows more of it than the picture before (the game pops a hotbar slot whose stack grew). The first drawing after a
 *  reload, or of a session's world, only notes what he has; an inventory still loading is not looked at. Kept keepMs.
 *  (resetOneShot clears it, as a reload does.) */
export function popsAt(key: string, inv: unknown, now: number, keepMs: number): Record<string, number> | null {
  const iv = inv as { items?: Record<string, unknown>; loading?: boolean } | null | undefined
  if (!iv || iv.loading || !iv.items || typeof iv.items !== 'object') return null
  const items: Record<string, number> = {}
  for (const [id, n] of Object.entries(iv.items)) { const v = Math.floor(Number(n) || 0); if (v > 0) items[id] = v }
  const seen = popSeen.get(key)
  const at: Record<string, number> = {}
  if (seen) {
    for (const [id, t] of Object.entries(seen.at)) if (now >= t && now - t < keepMs) at[id] = t
    for (const [id, n] of Object.entries(items)) if (n > (seen.items[id] ?? 0)) at[id] = now
  }
  popSeen.set(key, { items, at })
  const out: Record<string, number> = {}
  for (const [id, t] of Object.entries(at)) out[id] = now - t
  return Object.keys(out).length ? out : null
}
/** when the prompt cache goes cold (its last air bubble gone), so the band is drawn again then and the
 *  ten empty bubbles wobble the game's way from that moment (look/hud.js wobblePicks); null when it is not ahead, while
 *  Claude works, or with nothing known of it. Pure. */
export function cacheColdAt(view: Pick<HudView, 'cache' | 'working'> | null, now: number): number | null {
  const c = view && !view.working ? view.cache : null
  if (!c || typeof c.endedAt !== 'number' || !Number.isFinite(c.endedAt) || !Number.isFinite(Number(c.ttlS))) return null
  const at = c.endedAt + Number(c.ttlS) * 1000 + 1
  return at > now ? at : null
}

/** The kept band (sites/kept.ts) as drawBand lays a picture out, with the row of buttons when one is given. */
function keptBand(ui: Elements['desktop'], k: HbKeptBand, row: RenderElement | null): RenderElement {
  const { Box, Svg } = ui
  const band = (
    <Box justifyContent="center">
      <Svg source={k.source} alt={k.alt} width={k.w} height={k.h} />
    </Box>
  )
  if (!row) return band
  return (
    <Box flexDirection="column">
      {band}
      {row}
    </Box>
  )
}

// ---------- the world behind the chat (Behind chat: World) ----------
/** The chat column's width in cells (the band's bodyColumns and the engine's five at its right end), as the band last
 *  saw it; null before the band's first drawing. The window world keeps this middle of the window clear. */
let columnCells: number | null = null
/** When the window world was last drawn behind the chat (epoch ms), or null (never in this run, or the window was too
 *  narrow for it): until then the band keeps its own world. */
let windowAt: number | null = null
/** What the window world drew, as the band and /hb status take it (backdrop.ts WindowScene). */
export type WindowDrawn = { places: WindowPicture['places']; hand: WindowPicture['hand']; held: string[]; box: { width: number; height: number; column: number }; source: string; state: string }
/** What Steve holds in the window world's last drawing (its hand), for the band's hotbar frame. */
let windowHand: WindowPicture['hand'] = null
/** The hand the band's hotbar frame was last drawn with (JSON), or null when the band last drew no HUD-only picture. */
let bandHand: string | null = null
/** The window world's hand last checked against the band's (once per hand: a check never repeats itself). */
let handChecked: string | null = null
/** What the window world was last drawn for (/hb status). */
let windowNote: { box: WindowDrawn['box']; viewport: RenderViewport | null; held: string[] } | null = null
/** Why the last drawing of the world behind the chat failed, with the size the app gave (for /hb status); null when it
 *  was drawn or none was tried. */
let windowMiss: string | null = null

/** Whether the world is behind the chat: Behind chat is World and the window world has been drawn. The band then draws
 *  only the HUD, and the window world's places are the session's. */
export function worldBehind(o: Pick<Options, 'backdrop'>): boolean {
  return o.backdrop === 'world' && windowAt !== null
}

/** A redraw of every hooked site (the band and the backdrop), off the drawing's own path. Never throws. */
function redrawSoon($: EngineInterface): void {
  void Promise.resolve().then(() => {
    try {
      $.ui.invalidate('ui.render')
    } catch {
      // the next event draws it
    }
  })
}

/** The band's props say how wide the chat column is: kept for the window world, which is drawn again when it changed
 *  while it stands (the band and the backdrop are not drawn in a known order). */
function noteColumn($: EngineInterface, bodyColumns: unknown): void {
  if (typeof bodyColumns !== 'number' || !Number.isFinite(bodyColumns) || bodyColumns <= 0) return
  const cells = Math.round(bodyColumns) + 5
  if (cells === columnCells) return
  const had = columnCells !== null
  columnCells = cells
  noteTitleColumn(cells)
  if (had && windowAt !== null) redrawSoon($)
}

/** A moment after the window world changed what Steve holds: when the band (drawn HUD-only) still shows another hand
 *  in its hotbar frame, everything is drawn again once (the band and the backdrop are not drawn in a known order).
 *  Never throws. */
function checkHandSoon($: EngineInterface, key: string): void {
  if (bandHand === null || key === bandHand || key === handChecked) return
  handChecked = key
  try {
    $.clock.after(300, () => checkHand($, key))
  } catch {
    // the next event draws the band again anyway
  }
}
function checkHand($: EngineInterface, key: string): void {
  if (bandHand !== null && bandHand !== key && JSON.stringify(windowHand ?? null) === key) redrawSoon($)
}

/** What the world behind the chat is drawn from (the Backdrop hook's world, sites/extras.tsx, drawn by backdrop.ts
 *  windowScene): read from the same atoms as the band, so any write of them draws it again (as the one-shot timer's
 *  invalidate does): the view with Steve, his house and his inventory as the band's world has them (a demo's as it is),
 *  the options, the moments his world plays, the clock, and the chat column the band last saw (cells). note: its
 *  places and hand are this session's (not a demo's, not before a reading). null with /hb off. Awaits the store once a
 *  process (the sky's glide), never writes state. */
export async function windowInputs($: EngineInterface): Promise<{ view: HudView | null; o: Options; now: number; moments: HudMoments; localMinutes: number; column: number | null; note: boolean; skyGlide: SkyGlide | null; tick?: number; session: string | null } | null> {
  // (read at once, as the band's: one wait on the host; the texture atom so a new pack (an import) draws it
  // again, the look holds the pack itself)
  // (held.ts: from memory once each atom has been read; a write that changes one draws it again)
  const asked = [
    heldRead(offA, () => read($, offA)), heldRead(optionsA, () => read($, optionsA)), heldRead(texA, () => read($, texA)), heldRead(hudA, () => read($, hudA)), heldRead(demoA, () => read($, demoA)),
    heldRead(eventsA, () => read($, eventsA)), heldRead(liveA, () => read($, liveA)), nowOf($), sessionOf($),
  ] as const
  const [off, o0, , view, demo, ev, live0, now, session] = (allHeld(asked) ? asked : await Promise.all(asked)) as [
    boolean, Options, unknown, HudView | null, HbDemo | null, typeof EVENTS0, Live, number, string | null,
  ]
  if (off) return null
  const o = { ...OPT0, ...o0 }
  const liveNow = { ...LIVE0, ...live0 }
  const live = demo && typeof demo.at !== 'number' ? { moments: {} } : eventOpts(ev, now)
  const d = demoOpts(demo, now)
  const shown = view ? await worldView($, view, demo, liveNow, now, o, session) : null
  // (the band's sky glide; the store's record is read once a process)
  // (a demo's own time of day, with no glide)
  const skyGlide = d.tick === undefined ? await skyGlideFor($, shown, o, now) : null
  return { view: shown, o, now, moments: { ...live.moments, ...(d.moments ?? {}) }, localMinutes: localMinutes(now), column: columnCells, note: !!view && !demo, skyGlide, ...(d.tick === undefined ? {} : { tick: d.tick }), session }
}

/** The world behind the chat was drawn (w), or could not be (null: the window too narrow for it, or past the budget;
 *  the dirt is drawn in its place). Drawn: its places become this session's (his walks, strolls, digging and creatures
 *  go by them; noted only when `note`), what he holds goes to the band's hotbar frame, and the band draws only the HUD
 *  from now on (drawn again at once the first time). Not drawn: the band takes its world back. Never throws. */
export async function noteWindow($: EngineInterface, w: WindowDrawn | null, viewport: RenderViewport | null, note: boolean, now: number, why?: string, session?: string | null): Promise<void> {
  windowMiss = w ? null : why ?? null
  try {
    if (!w) {
      if (windowAt !== null) redrawSoon($)
      windowAt = null
      windowNote = null
      noteWorld(null)
      return
    }
    const first = windowAt === null
    windowAt = now
    windowNote = { box: w.box, viewport, held: w.held }
    // (the bar shows its piece of this picture: sites/behind.ts)
    noteWorld({ source: w.source, at: now, state: w.state, box: w.box })
    // (the session the world was drawn for, held: no wait on the host; read only when none is given)
    if (note && w.places) setPlaces(session !== undefined ? session : await sessionKey($), w.places, 'window')
    windowHand = w.hand
    // the band gives up its world now (it was drawn with it); else its hotbar frame follows what he holds here
    if (first || behindOld(now)) redrawSoon($)
    else checkHandSoon($, JSON.stringify(w.hand ?? null))
  } catch {
    // the next drawing notes it
  }
}

/** /hb status: where Steve's world is drawn, and what for. Pure over the module's notes. */
export function windowWords(o: Pick<Options, 'backdrop'>, from: 'band' | 'window' | null): string {
  const places = `Steve's places from ${from === 'window' ? 'the window world' : from === 'band' ? 'the band' : 'no drawing yet'}`
  if (o.backdrop !== 'world') return `world: in the band (Behind chat is not World); ${places}`
  if (o.backdrop === 'world' && !windowNote && windowMiss) return `world: in the band (the world behind the chat was not drawn: ${windowMiss}); ${places}`
  if (!worldBehind(o) || !windowNote) return `world: in the band (the world behind the chat is not drawn yet, or the window is too narrow for it); ${places}`
  const { box, viewport, held } = windowNote
  const vp = viewport ? `the app's viewport ${viewport.columns} x ${viewport.rows} cells` : 'no viewport from the app: his window assumed'
  return `world: behind the chat, for ${box.width} x ${box.height} CSS px (${vp}), the chat column ${box.column} px kept clear${held.length ? `, held back: ${held.join(', ')}` : ''}; the band draws the HUD only; ${places}`
}
/** /hb status: this session's places' source. */
export async function placesSource($: EngineInterface): Promise<'band' | 'window' | null> {
  return placesFrom(await sessionKey($))
}

// ---------- the pointer region's posts (register.tsx's ui.message hook) ----------
/** What a zone opens when it is clicked: a hotbar cell, the offhand or an effect the Inventory; the meters, a boss bar
 *  (the look names a second one 'boss:1'), the git readout, the world's terrain and the spawn point Statistics (the
 *  context figure too: it is the XP bar's, and shows its tooltip, but a click on it opened nothing); the
 *  pull request ('pr') nothing, as the app gives a picture no way to open a web address; anything else (a plate:
 *  'plate:0') nothing, its tooltip says it all. Pure. */
export function zoneOpens(id: string): 'inventory' | 'statistics' | null {
  if (/^cell:[0-8]$/.test(id) || id === 'offhand' || /^effect:\d{1,2}$/.test(id)) return 'inventory'
  if (['hearts', 'food', 'xp', 'level', 'context', 'bubbles', 'git', 'terrain', 'spawn'].includes(id) || /^boss(:\d{1,2})?$/.test(id)) return 'statistics'
  return null
}

/** The first press on the band ends the first-run hint (Options > HUD > Click hint goes OFF). Writes only when it was
 *  ON. Never throws. */
async function endHint($: EngineInterface): Promise<void> {
  try {
    const o = { ...OPT0, ...(await read($, optionsA)) }
    if (o.hint) await saveOptions($, setOption(o, 'hint', false))
  } catch {
    // the next press ends it
  }
}

/** A zone id as the region may post it: a short plain string, else null. Pure. */
const zoneId = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 && v.length <= 32 && /^[a-z]+(:\d{1,2})?$/.test(v) ? v : null)

/** A press as the region tags it (its instance and its count), or null when the post carries none or a malformed one.
 *  Pure. */
export function pressKey(d: { i?: unknown; n?: unknown }): string | null {
  if (typeof d.i !== 'string' || !/^[a-z0-9]{1,16}$/.test(d.i)) return null
  if (typeof d.n !== 'number' || !Number.isInteger(d.n) || d.n < 1) return null
  return `${d.i}:${d.n}`
}

/** The last press acted on (pressKey), so the same press carried in later posts opens nothing again. */
const pressSeen = new Map<string, number>()

/** A post of the pointer region (sites/pointer.tsx PointerPost: its whole state). The hover keeps the zone pointed at,
 *  written only when it changed from the one shown (so the picture is drawn again only then), only for a zone with a
 *  tooltip, and only while the layer is in the band's tree (a late post from a region that is gone changes nothing).
 *  A press not seen before opens that zone's pane, and nothing else. Anything malformed is ignored. What the buttons did
 *  is only logged, and last, so the log never holds a pane up. Never throws. */
export async function notePointer($: EngineInterface, data: unknown): Promise<void> {
  try {
    const d = (data && typeof data === 'object' && !Array.isArray(data) ? data : {}) as { hover?: unknown; press?: unknown; n?: unknown; i?: unknown; born?: unknown; cols?: unknown; rows?: unknown; y?: unknown; seen?: unknown }
    const seen = seenOf(d.seen)
    if (d.born === true) {
      notePointerBorn()
      layersMade++
      await logPointer($, 'started', { cols: d.cols, rows: d.rows, buttons: true })
    }
    if ('hover' in d && layerSince !== null) {
      const since = layerSince
      const id = d.hover === null ? null : zoneId(d.hover)
      if (id !== null || d.hover === null) {
        const want = id !== null && tipIds.has(id) ? id : null
        const cur = await read($, pointerA)
        const shown = cur.hover !== null && cur.at >= since ? cur.hover : null
        if (shown !== want) {
          const at = await $.clock.now()
          hoverKept = want !== null
          await update($, pointerA, () => ({ hover: want, at }))
          // (awaited: a hook's $ is over when the hook is)
          if (want !== null) await logPointer($, 'first tooltip', { zone: want })
          // (that the lower parts answer too, which they once did not)
          if (want !== null && typeof d.y === 'number' && d.y > 1.5) await logPointer($, 'tooltip lower down', { zone: want, down: d.y })
        }
      }
    }
    if ('press' in d) {
      const id = zoneId(d.press)
      const key = pressKey(d)
      const inst = key === null ? '' : key.slice(0, key.lastIndexOf(':')), n = key === null ? 0 : Number(key.slice(key.lastIndexOf(':') + 1))
      if (id !== null && key !== null && n > (pressSeen.get(inst) ?? 0)) {
        if (pressSeen.size >= 32 && !pressSeen.has(inst)) pressSeen.clear()
        pressSeen.set(inst, n)
        const opens = zoneOpens(id)
        await endHint($)
        // (the pane is asked for first and the log written while it opens; both are awaited)
        const opening = opens ? openFromBand($, opens) : null
        await logSeen($, seen)
        await logPointer($, 'first click', { zone: id })
        const got = opening ? await opening : { placed: false, why: '' }
        if (!got.placed) await logPointer($, 'click opened nothing', { zone: id, ...(opens ? { screen: opens, why: String(got.why ?? '').slice(0, 160) } : {}) })
      } else if (id === null || key === null) await logPointer($, 'click opened nothing', { why: 'the message about it could not be read' })
    }
    await logSeen($, seen)
  } catch {
    // the next post tries again
  }
}

/** Why the app said the pointer layer failed (ui.fault), or null: while set, the band is drawn without it. /hb pointer on
 *  (or a reload) tries it again. */
let layerFault: string | null = null
export const pointerFault = (): string | null => layerFault
/** The app may say "its module frame did not answer ... waited 10000ms" (a PC at 100%), and one
 *  such failure left the session without hover until /hb pointer on. Now the layer is tried again by itself, later each
 *  time; the last gap repeats (a session nobody looks at fails too, and works once it is looked at). */
export const LAYER_RETRY_MS = [5_000, 15_000, 45_000, 120_000, 300_000] as const
let layerTries = 0
/** Which try this is. Each has a key of its own (hb-pointer, hb-pointer-2, ...): the app's types say an element that
 *  failed to load waits for a reload, so the same key again would be answered with the old failure. */
let layerRun = 1
export const layerKey = (): string => (layerRun === 1 ? POINTER_KEY : `${POINTER_KEY}-${layerRun}`)
/** How often it failed since it last started, for /hb status. */
export const pointerTries = (): number => layerTries
/** register.tsx's ui.fault hook: the band's pointer region failed on a surface. The reason is the app's text: kept
 *  only to be shown in /hb status. Returns how long to wait before it is tried again. */
export function notePointerFault(reason: unknown): number {
  layerFault = (typeof reason === 'string' && reason ? reason : 'no reason given').slice(0, 200)
  layerTries++
  return LAYER_RETRY_MS[Math.min(layerTries, LAYER_RETRY_MS.length) - 1]!
}
/** The wait is over: true when the layer was out and may be laid again (the caller draws the band again). */
export function retryPointer(): boolean {
  if (layerFault === null) return false
  layerFault = null
  layerRun++
  return true
}
/** The pointer layer, when it was out, laid again: after its wait, and at once when the person opens the session or sends a
 *  prompt (somebody is there to point at things). True when it was out. Never throws. */
export function layerBack($: EngineInterface): boolean {
  try {
    if (!retryPointer()) return false
    $.ui.invalidate('ui.render')
    return true
  } catch {
    return false // the wait's own try comes
  }
}
/** The region itself says it started (its first post). */
export function notePointerBorn(): void {
  layerFault = null
  layerTries = 0
}
/** What the layer did, the last of all sessions, in the store: whether it starts in the app at all, whether a tooltip and
 *  a click ever came, and what the mouse buttons did over it, can then be read without asking him. Each kind
 *  once a start. */
export const POINTER_LOG_KEY = 'pointer-log-v1'
const logged = new Set<string>()
/** This session's own entries since its start: each write puts them all in, so of two writes at once (a button's down and
 *  its up come a tenth of a second apart, and the store may be slower) none loses the other's. */
let ownLog: PointerEntry[] = []
/** How many times the layer was made in this session (each instance says so once). */
let layersMade = 0
/** For /hb status all: what happened to the layer, then what the buttons did on it, of every session. Never throws. */
export async function pointerLogLines($: EngineInterface): Promise<string[]> {
  try {
    const list = mergeLog(await $.store.get(POINTER_LOG_KEY), ownLog)
    const now = await $.clock.now()
    return [layerWords(list, now, layersMade), buttonWords(list, now)]
  } catch {
    return ['hover and click, what happened: could not be read']
  }
}
/** One thing the layer did, once a start (`kind` tells two of one name apart; a failure is logged each time). Never
 *  throws. */
export async function logPointer($: EngineInterface, what: PointerWhat, more: Record<string, unknown> = {}, kind = ''): Promise<void> {
  const once = `${what} ${kind}`
  if (what !== 'failed' && logged.has(once)) return
  logged.add(once)
  try {
    const at = await $.clock.now()
    ownLog = mergeLog(ownLog, [{ at, what, ...more }])
    const was = await $.store.get(POINTER_LOG_KEY)
    await $.store.set(POINTER_LOG_KEY, mergeLog(was, ownLog))
  } catch {
    // only a record
  }
}
/** What the buttons did, as the region's post carries it (already read by seenOf): each kind once a start. */
async function logSeen($: EngineInterface, seen: ReturnType<typeof seenOf>): Promise<void> {
  for (const { did, ...s } of seen) await logPointer($, `button ${did}`, s, `${s.b} ${did === 'down' ? s.on !== null : ''} ${s.end ?? ''}`)
}
/** /hb pointer on, or a test: the layer is tried again. */
export function resetPointerFault(): void {
  if (layerFault !== null) layerRun++
  layerFault = null
  layerTries = 0
  logged.clear()
}

/** Forgets the zone pointed at (Hover and click turned off, /hb hide, /hb off, Place: Corner widget, a band drawn
 *  without the layer): no tooltip stays drawn. Writes only when one is kept. Never throws. */
export async function clearPointer($: EngineInterface): Promise<void> {
  try {
    hoverKept = false
    if ((await read($, pointerA)).hover !== null) await update($, pointerA, () => POINTER0)
  } catch {
    // the band shows none from before the layer came back anyway
  }
}

/** The text line from the stored view, when even reading the options or the events failed; null with no view. */
export async function bandFallback($: EngineInterface, ui: Elements['desktop'], why?: unknown): Promise<RenderElement | null> {
  if (why !== undefined) lastError = String((why as Error)?.message ?? why).slice(0, 200) || 'unknown'
  try {
    const view = await read($, hudA)
    if (view === null) return null
    const { Box, Text } = ui
    let now: number | null = null
    try {
      now = await $.clock.now()
    } catch {
      // the first words alone
    }
    return (
      <Box>
        <Text key="hb-line">{textLine(view, {}, now)}</Text>
      </Box>
    )
  } catch {
    return null
  }
}

// ---------- the sky's redraw ----------
/** When the band or the window world was last drawn, and how many times the refresh drew it again for its sky: the look
 *  draws only the sky's next 20 minutes (look/hud.js SKY_SOON_MS: a moon, stars or a glow further off are left out). */
let drawnAt: number | null = null
let skyRedraws = 0
export const skyStats = () => ({ drawnAt, redraws: skyRedraws })
/** From the 15 s refresh (and its first run after the PC wakes): the picture is drawn again once it is SKY_REDRAW_MS
 *  (10 minutes) old while its sky moves, whatever else happens (a long tool run, a sleep, nothing else to draw), so its
 *  sky never runs past what it holds. Motion Still draws the sky as it is, with nothing left out. Never throws. */
export async function redrawStaleSky($: EngineInterface): Promise<void> {
  try {
    if (drawnAt === null || (await read($, offA))) return
    const now = await $.clock.now()
    const view = await read($, hudA)
    const o = { ...OPT0, ...(await read($, optionsA)) }
    // (his clock's sky moves too, and a glide)
    if (!view || !skyRedrawDue(view, { motion: o.motion, ...skyOpts(o, { now, localMinutes: localMinutes(now) }), skyGlide: skyPrev?.opts.skyGlide ?? null }, now, drawnAt)) return
    drawnAt = now
    skyRedraws++
    $.ui.invalidate('ui.render')
  } catch {
    // the next refresh asks again
  }
}

// ---------- the one-shot timer ----------
/** The one timer pending (its moment, and how to stop it), and how many were armed (for /hb status and the tests). */
let pending: { at: number; cancel: () => void } | null = null
let armedCount = 0
let firedCount = 0
export const oneShotStats = () => ({ armed: armedCount, fired: firedCount, pendingAt: pending ? pending.at : null })

/** When the band should next be drawn for a one-shot to move on: an event's, the demo's or Steve's (a hurt ends), or null. */
export async function nextOneShotAt($: EngineInterface, now: number): Promise<number | null> {
  const live = { ...LIVE0, ...(await read($, liveA)) }
  // (and the moment the cache goes cold, for the empty bubbles' wobble; a demo's view in its place)
  const demo = await read($, demoA), view = await read($, hudA)
  const at = [nextEventAt(await read($, eventsA), now), demoNextAt(demo, now), steveNextAt(live, now), await worldChangeAt($, live, now), crewNextAt(live.crew, now), cacheColdAt(demo && view ? applyDemo(view, demo) : view, now), await newYearAhead($, now)]
  const ts = at.filter((t): t is number => t !== null)
  return ts.length ? Math.min(...ts) : null
}

/** New Year's next moment (its countdown's first line an hour before midnight, each line after it,
 *  midnight, each stage of the fireworks: look/newyear.js), so a session that only stands there draws it on time; null with
 *  Special days OFF. */
async function newYearAhead($: EngineInterface, now: number): Promise<number | null> {
  const o = { ...OPT0, ...(await read($, optionsA)) }
  if (!o.worldSeasons) return null
  // (and the holidays' boss bar, when its words change)
  const ts = [newYearNextAt(newYearOf(now), now), winterOf(now) ? barNextAt(winterOf(now), now) : null].filter((t): t is number => t !== null)
  return ts.length ? Math.min(...ts) : null
}

/** When Steve's world changes by itself (inventory.ts nextWorldChange: his stroll fells the tree or harvests the wheat,
 *  the sapling grows back, the wheat reaches its next stage), so the picture shows what his inventory counts; null
 *  without a demo-free inventory read yet. Never throws. */
async function worldChangeAt($: EngineInterface, live: Live, now: number): Promise<number | null> {
  try {
    if ((await read($, demoA)) !== null) return null
    const view = await read($, hudA)
    const session = await sessionKey($)
    const inv = view ? peekInv($, { session, folder: view.world?.folder ?? null }) : null
    return inv ? nextWorldChange(inv, live, getPlaces(session) ?? lastPlaces, now, ONE_SHOT_WITHIN_MS, view?.model?.tier ?? null, seedOf({ session, folder: view?.world?.folder ?? null })) : null
  } catch {
    return null
  }
}

/** When the death screen's time left next changes (look/hud.js deathLineNextAt), for the view the band draws (a demo's
 *  in its place); null with no death screen. Never throws. */
async function deathTickAt($: EngineInterface, now: number): Promise<number | null> {
  try {
    const demo = await read($, demoA)
    const view = await read($, hudA)
    const shown = demo ? (view ? applyDemo(view, demo) : null) : view
    return shown ? deathLineNextAt(shown, now) : null
  } catch {
    return null
  }
}

/** After each refresh (and when a one-shot fires): arms ONE timer for the next moment within 10 s. A timer already
 *  pending for that moment or an earlier one stands; a later one is replaced, so never two are pending. Never throws. */
export async function armOneShot($: EngineInterface): Promise<void> {
  try {
    // nothing to move on while nothing of the band is drawn: /hb off, the HUD hidden (F1), or the band given to the widget
    if (await read($, offA)) return
    const o = { ...OPT0, ...(await read($, optionsA)) }
    // (with the world behind the chat, it is drawn there whatever the band shows)
    if ((o.hidden || (o.place === 'corner' && (await read($, widgetA)))) && !worldBehind(o)) return
    const now = await $.clock.now()
    let at = await nextOneShotAt($, now)
    if (at !== null && (at <= now || at - now > ONE_SHOT_WITHIN_MS)) at = null
    // (the death screen's time left counts down: its next minute, however far, as the
    // 15 s refresh may never fall within 10 s of it)
    const death = await deathTickAt($, now)
    if (death !== null && (at === null || death < at)) at = death
    if (at === null) return
    if (pending && pending.at > now && pending.at <= at) return
    if (pending) pending.cancel()
    pending = null
    const timer = $.clock.after(Math.max(1, at - now), () => void fireOneShot($, at))
    pending = { at, cancel: () => timer.cancel() }
    armedCount++
  } catch {
    // the 15 s refresh draws the band again anyway
  }
}

async function fireOneShot($: EngineInterface, at: number): Promise<void> {
  try {
    if (pending && pending.at === at) pending = null
    firedCount++
    $.ui.invalidate('ui.render')
  } catch {
    // a refused redraw: the next event draws it
  }
  await armOneShot($)
}

/** Forgets the pending timer (a module reload drops timers with it; a test starts clean). */
export function resetOneShot(): void {
  resetBehind()
  drawnAt = null
  skyRedraws = 0
  if (pending) {
    try {
      pending.cancel()
    } catch {
      // already gone
    }
  }
  pending = null
  armedCount = 0
  firedCount = 0
  popSeen.clear()
}
