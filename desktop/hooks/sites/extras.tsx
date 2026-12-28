// The Theme part: the backdrop scene behind the chat, the app's colours, the tool-row icons, the spinner mark, the
// footer line and the probe (owner: the Theme job). The parts live beside this file: app-theme.ts (the one caller of
// $.theme.set) with theme-args.ts (the whole theme, pure), backdrop.ts (the scenes), rows.ts (tool icons, the spinner
// mark), probe.ts and probe-band.tsx (/hb probe), png.ts (the PNG encoder kit.js draws pack sprites with once the probe
// said yes). register.tsx calls it once, before it registers its own drawing hooks
// (the band, the widget, the screens' stubs): a plugin's registrations nest in order, first outermost, so a hook here
// on a site the mod draws (the band's AbovePrompt) answers first and may wrap what `await next(e)` draws.
//
// deps (hooks/deps.ts, type Deps): one object, handed by register.tsx to this part and the other.
//   version                 the mod's version ("1.9.1")
//   panes                   the pane ids: menu 'hb-menu' (the Game Menu, /hb), options 'hb-options' (/hb options),
//                           widget 'hb-widget' (the corner widget, drawn by sites/widget.tsx). Spell them as literals
//                           in a matcher (`{ component: 'Pane', requestId: 'hb-menu' }`) so the validator reads them.
//   userConfig              the install options (the starting values of Options)
//   readHud($)              the live view (HudView | null)
//   readShown($)            the view the band draws: a demo's in its place while /hb demo is on
//   readExtra($)            what the view cannot carry (bubbles, the bed, git state)
//   readOptions($)          the person's Options, every key present
//   readTextures($)         the pack in use: { status: 'none' | 'loaded' | 'error', label, count }
//   readEvents($)           the one-shots (moments, the action bar's line, toasts); events.ts eventOpts makes look options
//   readLive($)             what the turn events saw (working, last turn's end, cache hit, compactions, effort, mode)
//   readDemo($)             the demo on ({ name, t0 }) or null
//   isOff($)                /hb off: the mod draws nothing
//   windowInputs($)         what the world behind the chat is drawn from (the band's atoms, sites/band.tsx), or null
//   noteWindow($, w, viewport, note, now)   the world behind the chat was drawn (its places, what he holds; the band
//                           then draws only the HUD) or not (the band keeps its world)
//   saveOptions($, o)       keeps changed Options (store and atom, only on a change), applies the texture choices, the
//                           cache time and the widget; false when the store refused; never throws. From a press or a
//                           command, never while drawing.
//   refresh($)              reads everything again and re-arms the one-shot timer; never throws
//   openPane($, id, title, placement?)   opens or shows a pane ('widget' starts it small); resolves { placed, reason? }
//   note($, text)           a line for the debug log (the last few show in /hb status)
//   textures.facts        { pack, packLabel, packCount } for the Options pages
//   textures.importFrom($, from, extra?)  /hb textures import: { ok, message, state, options? }
//   look                    the look's modules: K (kit), hud, screens, theme, colors (make-colors), demo, states
// THE VALIDATOR'S RULE: `$` goes only to a top-level function it can see, so `deps.readOptions($)` is refused. Call
// every function above that takes `$` as an import of the same name from '../deps.ts' (`readOptions($)`), and use
// the object for the rest (deps.version, deps.panes, deps.textures.facts, deps.look.screens...). Each reader reads
// its atom, so a drawing that calls one is drawn again when that atom changes. An atom of your own is declared in the
// file that reads it, its plugin and key spelt as literals.
//
// /hb probe: register.tsx's /hb answers every word itself and never calls next(e), and its hook is outer to this
// part's, so this part cannot add the word. probe.ts exports probeCommand($) for it: register.tsx's switch needs the
// one line `case 'probe': return await probeCommand($)`. Until then the strip, its buttons and the answers all work
// once beginProbe runs. probe.ts probeFacts gives the Options pages their probeToolRow fact.
import type { EngineInterface, On, RenderViewport } from 'claude-code'

import type { Deps } from '../deps.ts'
import { packWaiting } from '../textures.ts'
import { drawWarm, getUserConfig, noteWindow, offNow, optionsNow, readOptions, shownNow, texturesNow, windowInputs } from '../deps.ts'
import { OPTIONS_KEY, optionsFrom } from '../options.ts'
import type { Options } from '../options.ts'
import { forgetFooter, tickFooter } from '../state.ts'
import { below, clockMs, hookIn, hookOut, noteCaught, noteSince, timed } from '../speed.ts'
import { isDesktop, onDesktop, syncTheme } from './app-theme.ts'
import { SCENES } from './theme-args.ts'
import { dirtFor, windowBox, windowScene } from './backdrop.ts'
import { coldWorld, lookCold, noteWorldPicture } from './kept.ts'
import { windowLayout } from '../look/world.js'
import type { Scene } from './backdrop.ts'
import { probeBand } from './probe-band.tsx'
import { askingToolRow, loadProbe, probeAnswers, probeStep, rowTestSvg } from './probe.ts'
import { rowIcon, spinnerMark } from './rows.ts'
import type { RowProps } from './rows.ts'
import type { HudView } from '../../types'

export { probeCommand, probeFacts } from './probe.ts'

/** Runs the work after a hook's next(e) detached and caught: it can never throw or reject into the turn. */
function later(work: () => Promise<unknown>): void {
  void work().catch(() => undefined)
}

/** The person's options at the start, read from the store (the atom may not hold them yet: register.tsx loads them in
 *  the same breath), over the install options; the atom's when the store cannot be read. */
async function startOptions($: EngineInterface): Promise<Options> {
  try {
    return optionsFrom(await $.store.get(OPTIONS_KEY), getUserConfig())
  } catch {
    return readOptions($)
  }
}

/** A desktop surface started or attached: the probe's answers (the image path), then the whole theme, once. */
async function onSurface($: EngineInterface): Promise<void> {
  onDesktop()
  const o = await startOptions($)
  footerOff = !o.footer
  if (footerOff) {
    forgetFooter()
    $.ui.status(undefined)
  }
  const a = await loadProbe($)
  // what was drawn before the answers were read (tool rows, the pack as paths) is drawn again with them
  if (a.toolRow === true || a.dataUri === true) $.ui.invalidate('ui.render')
  await syncTheme($, o, true)
}

/** The band found itself on the desktop with no start heard (a hot reload may raise none): the theme starts too. */
export function startSurface($: EngineInterface): void {
  if (!isDesktop()) later(() => onSurface($))
}

/** Footer line OFF, as last seen: the ui.status hook reads it without a call. */
let footerOff = false
async function onOptions($: EngineInterface): Promise<void> {
  await syncTheme($)
  const o = await readOptions($)
  if (footerOff !== !o.footer) {
    footerOff = !o.footer
    // back ON: sent again at once, though its text did not change while it was cleared
    if (o.footer) await tickFooter($, true)
    else {
      forgetFooter()
      $.ui.status(undefined)
    }
  } else if (o.footer) {
    // Hide HUD or Place changed what the band shows: the footer follows at once (sent only when its text changed)
    await tickFooter($)
  }
}

// ---------- behind the chat ----------
/** What tells one moment of the window's world from another, for the bar's piece of it (sites/behind.ts): his world with all
 *  that is in it, the signs of a long session, the moments that play, a demo's hour. */
const worldState = (w: { view: HudView | null; moments: object; tick?: number }): string => JSON.stringify([w.view?.world, w.view?.moths, w.view?.working, Object.keys(w.moments), w.tick])
let memo: { key: string; scene: Scene | null } | null = null
/** The scene the theme named: the dirt from the options and the textures, memoised, so a redraw that changes nothing
 *  it shows gives the same picture; the world is Steve's world drawn for the window (its size from the event's
 *  viewport, the chat column the band last saw: backdrop.ts windowBox), from the same atoms as the band (sites/band.tsx
 *  windowInputs), drawn anew on each of their changes as the band is. Its places become the session's, the band then
 *  draws only the HUD (noteWindow); where it cannot be drawn (a window too narrow for it, past the budget) the dirt is
 *  drawn and the band keeps its world. */
async function backdropScene($: EngineInterface, scene: string, viewport?: RenderViewport, desktop = true): Promise<Scene | null> {
  // (from memory once held, deps.ts offNow: no wait on the host)
  if (await offNow($)) return null
  const which = scene === SCENES.world ? 'world' : scene === SCENES.dirt ? 'dirt' : null
  if (!which) return null
  const light = probeAnswers().colorScheme === true
  if (which === 'world') {
    // (while the look's code is cold after a start, the kept picture for this viewport stands in and the code
    // is warmed off the hooks, sites/kept.ts)
    if (desktop && lookCold().world) {
      const k = await coldWorld($, viewport)
      if (k) return { source: k.source, alt: k.alt, moves: true }
    }
    // (the hook's parts timed, speed.ts: its reads, its drawing, its note)
    const r0 = clockMs()
    const w = await windowInputs($)
    noteSince('the world behind the chat: reading its atoms', r0)
    if (!w) return null
    let s: ReturnType<typeof windowScene> = null
    const box = windowBox(viewport, w.column)
    let why = ''
    try {
      // the largest picture the mod draws, timed (speed.ts)
      // (with our own drawings until the pack is warm, then drawn again with it: textures.ts drawWarm)
      s = timed('drawing the world behind the chat', () => drawWarm($, () => windowScene(w.view, w.o, w.now, box, { moments: w.moments, localMinutes: w.localMinutes, skyGlide: w.skyGlide, ...(w.tick === undefined ? {} : { tick: w.tick }) })))
    } catch (err) {
      s = null
      why = `it failed (${String(err instanceof Error ? err.message : err).slice(0, 160)})`
    }
    // (at a start the world waits for his game's pictures: the app's own plain ground until then)
    if (s && w.note && packWaiting(w.o.textureSet)) return null
    // why the world behind the chat was not drawn, with the size the app gave, for /hb status
    if (!s && !why) why = windowLayout(Math.floor(box.width / 2), Math.floor(box.height / 2), Math.round(box.column / 2)) ? 'the picture is past its budget' : 'the window is too narrow for it'
    if (!s) why += `; the app's viewport ${viewport ? `${String(viewport.columns)} x ${String(viewport.rows)} cells` : 'none'}, taken as ${box.width} x ${box.height} CSS px with the chat column ${box.column} px`
    // (only the desktop app's: the band and Steve's places are the desktop's; a phone's screen draws its own, unnoted)
    const n0 = clockMs()
    // (kept for the first drawing after a reload; a demo's never)
    if (desktop && s) noteWorldPicture(w.note ? s : null, viewport, w.now)
    if (desktop) await noteWindow($, s && { ...s, state: worldState(w) }, viewport ?? null, w.note, w.now, why || undefined, w.session)
    noteSince('the world behind the chat: noting its places', n0)
    return s ?? dirtFor(light)
  }
  const [o, tex] = await Promise.all([optionsNow($), texturesNow($)])
  const key = JSON.stringify(['dirt', light, tex, o.textureSet, o.texBlocks, o.texturePicks])
  if (memo?.key !== key) memo = { key, scene: dirtFor(light) }
  return memo.scene
}

/** /hb status (light mode): while /hb probe's Mode question (2) has no answer, one plain line
 *  says the dirt behind the chat stays dark in the app's light mode until it does (the mod is never told the app's mode:
 *  only the person's yes says the picture follows it). None once it is answered. Never throws. */
export async function lightWords($: EngineInterface): Promise<string[]> {
  const a = await loadProbe($)
  return a.colorScheme === null ? ['light mode: the dirt stays dark until /hb probe question 2 is answered'] : []
}

/** Registers the theme's hooks. */
/** The app's Backdrop asks this session heard (for /hb status all): how many, the last one, and what the hook gave. */
let backdropAsks = 0
let backdropLast = ''
export function backdropWords(): string {
  return backdropAsks ? `${backdropAsks} asks from the app since the last reload; the last: ${backdropLast}` : 'the app has not asked for it since the last reload'
}
export function registerExtras(on: On, _deps: Deps): void {
  // (speed.ts): each hook times its own part (hookIn, below around next(e), hookOut), memory only; each .catch keeps
  // what the app said when the hook failed, then hands the event on as the app does for a failed hook.
  // a matcher on the surface: register.tsx hooks both events without one, and the same event twice needs one
  on('session.start', { surface: 'desktop' }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => onSurface($))
    return hookOut(t, 'session.start (theme)', r)
  }).catch(($, e, next) => (noteCaught('session.start (theme)', next.error), next(e)))

  on('session.attach', { surface: 'desktop' }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (!isDesktop()) later(() => onSurface($))
    return hookOut(t, 'session.attach (theme)', r)
  }).catch(($, e, next) => (noteCaught('session.attach (theme)', next.error), next(e)))

  // the one module that sets the theme hears each change of the options and of /hb off (on the atoms' writes)
  on('state.set', { plugin: 'hungerbar', key: 'options' }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (isDesktop()) later(() => onOptions($))
    return hookOut(t, 'state.set options', r)
  }).catch(($, e, next) => (noteCaught('state.set options', next.error), next(e)))

  on('state.set', { plugin: 'hungerbar', key: 'off' }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (isDesktop()) later(() => syncTheme($))
    return hookOut(t, 'state.set off', r)
  }).catch(($, e, next) => (noteCaught('state.set off', next.error), next(e)))

  // the footer line: our own line is cleared while Footer line is OFF
  on('ui.status', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, footerOff && e.text !== undefined && next.origin.plugin === 'hungerbar' && isDesktop() ? next({ ...e, text: undefined }) : next(e))
    return hookOut(t, 'ui.status', r)
  }).catch(($, e, next) => (noteCaught('ui.status', next.error), next(e)))

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    backdropAsks++
    const vp = e.viewport ? `${String(e.viewport.columns)} x ${String(e.viewport.rows)} cells` : 'no viewport'
    backdropLast = `${String(e.surface)}, set by ${String(e.props.plugin)}, scene ${String(e.props.scene)}, ${vp}`
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.plugin !== 'hungerbar') return next(e)
    const t = hookIn()
    try {
      const s = await backdropScene($, e.props.scene, e.viewport, e.surface === 'desktop')
      backdropLast += s ? `: gave a picture of ${s.source.length} characters` : ': gave nothing (the app draws its own)'
      if (!s) return hookOut(t, 'ui.render behind the chat', await below(t, next(e)), next)
      const { Svg } = $.ui.resolve(e)
      // an image, as the band's is: its CSS moves in an image too, and a sandboxed frame goes blank each time the
      // picture changes (a flicker), which the window world does at each of Steve's acts
      return hookOut(t, 'ui.render behind the chat', <Svg source={s.source} alt={s.alt} />, next)
    } catch (err) {
      backdropLast += `: failed (${String(err instanceof Error ? err.message : err).slice(0, 120)})`
      return hookOut(t, 'ui.render behind the chat', await below(t, next(e)), next)
    }
  }).catch(($, e, next) => (noteCaught('ui.render behind the chat', next.error), next(e)))

  // the probe takes the band's place while it asks
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const t = hookIn()
    // after a reload no surface starts or attaches: the band's own redraw on the desktop app says where we are, and
    // the first one runs a surface's start (the theme is sent, so Behind chat and Colours take effect)
    if (e.surface === 'desktop' && !isDesktop()) later(() => onSurface($))
    if (e.surface !== 'desktop' || probeStep() === null || e.props.hasSurvey) return hookOut(t, 'ui.render band (probe)', await below(t, next(e)))
    try {
      return hookOut(t, 'ui.render band (probe)', probeBand($, $.ui.resolve(e)))
    } catch {
      return hookOut(t, 'ui.render band (probe)', await below(t, next(e)))
    }
  }).catch(($, e, next) => (noteCaught('ui.render band (probe)', next.error), next(e)))

  // a tool row: the tool's item before the app's own row, only when asked for and shown to work; else untouched
  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    // the default (the probe has not shown a picture works in a row): nothing is read, the row is the app's own
    if (e.surface !== 'desktop' || (!askingToolRow() && probeAnswers().toolRow !== true)) return next(e)
    const t = hookIn()
    let icon: { source: string; alt: string } | null = null
    try {
      const p = e.props as RowProps
      if (askingToolRow() && p.isExpanded !== true) icon = { source: rowTestSvg(), alt: 'Hungerbar probe: a test picture' }
      else {
        // (from memory once held, no wait on the host)
        const [o, off] = await Promise.all([optionsNow($), offNow($)])
        icon = rowIcon(p, o, probeAnswers(), off)
      }
    } catch {
      icon = null
    }
    if (!icon) return hookOut(t, 'ui.render tool row', await below(t, next(e)))
    const row = await below(t, next(e))
    try {
      const { Box, Svg } = $.ui.resolve(e)
      return hookOut(t, 'ui.render tool row', (
        <Box flexDirection="row" alignItems="flex-start" columnGap={1}>
          <Svg source={icon.source} alt={icon.alt} width={16} height={16} />
          {row}
        </Box>
      ))
    } catch {
      return hookOut(t, 'ui.render tool row', row)
    }
  }).catch(($, e, next) => (noteCaught('ui.render tool row', next.error), next(e)))

  // the spinner: a small heart while the hearts are low
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const t = hookIn()
    let mark = ''
    try {
      // (from memory once held, deps.ts, else read at once: his 10.3 s were four waits on a busy host one
      // after another, for a mark that is plain arithmetic)
      const asked = [offNow($), shownNow($), optionsNow($)] as const
      const [off, view, o] = asked.some((v) => v instanceof Promise) ? await Promise.all(asked) : (asked as unknown as [boolean, Awaited<typeof asked[1]>, Awaited<typeof asked[2]>])
      if (!off) mark = spinnerMark(view, o)
    } catch {
      mark = ''
    }
    return hookOut(t, 'ui.render spinner', await below(t, mark ? next({ ...e, props: { ...e.props, suffix: `${e.props.suffix}${mark}` } }) : next(e)))
  }).catch(($, e, next) => (noteCaught('ui.render spinner', next.error), next(e)))
}
