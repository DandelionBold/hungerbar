// The Screens part (owner: the Screens job): the Game Menu (/hb) and the screens it opens in its pane (Inventory,
// Statistics, Options, Debug), the Options pane (/hb options), the corner widget's scoreboard, the lab (/hb lab), and
// the counters behind Statistics. Each screen is a pane drawn on desktop (the look's picture at the top, the app's own buttons, inputs and
// text for everything pressable) and passed on elsewhere, so register.tsx's own drawing stands there.
//
// register.tsx calls registerScreens before it registers its own drawing hooks, so these are outer and answer first.
// Every hook hands next(e) on untouched (the panes' opens gain focus and closeOnEscape: Esc closes them), and the
// counting after next(e) runs detached and caught: nothing here can throw into a turn. The counters are kept only in
// a desktop session (screens/act.ts), in $.store; nothing is sent anywhere.
//
// deps (hooks/deps.ts, type Deps) is register.tsx's one object; the functions in it that take `$` are called as
// imports from '../deps.ts' (the validator's rule), the rest from the object.
import type { EngineInterface, On, RenderElement } from 'claude-code'

import type { Deps } from '../deps.ts'
import { readOptions } from '../deps.ts'
import { noteAct } from '../steve.ts'
import { jobOf } from '../events.ts'
import { isPersonsPrompt } from '../prompts.ts'
import { below, hookIn, hookOut, noteCaught } from '../speed.ts'
import { bump, flushStats, noteDesktop, readScreens, setScreens, startStats } from './act.ts'
import { addCompaction, addPrompt, addSession, addSkill, addTool, addTurn, noteKind } from './counters.ts'
import { drawDebug } from './debug-pane.tsx'
import { drawHouseDesigner, startEdit } from './house-pane.tsx'
import { drawInventory } from './inventory-pane.tsx'
import { clearLabFaults, drawLab, noteLabFault, noteLabPost } from './lab.tsx'
import { LAB_PANE_ID, noteLabBand, noteLabBandFault } from './lab-band.tsx'
import { drawMenu } from './menu.tsx'
import { drawOptions } from './options-pane.tsx'
import { closePane, noteBand, svgIn } from './parts.tsx'
import type { Site, Ui } from './parts.tsx'
import { drawScoreboard } from './scoreboard.tsx'
import { endOverlay } from '../overlay.ts'
import { wantsWholeWindow } from '../overlay-run.ts'
import { drawStatistics } from './stats-pane.tsx'

/** Runs the work after a hook's next(e) detached and caught. */
function later(work: () => Promise<unknown>): void {
  void work().catch(() => undefined)
}

/** A pane's site: its elements, its width, and the time its pictures are drawn for and whether they may move
 *  (Motion is not Still), so an animated sprite carries on where the last picture was. Never throws. */
async function siteOf($: EngineInterface, ui: Ui, cols: number): Promise<Site> {
  try {
    const [now, o] = await Promise.all([$.clock.now(), readOptions($)])
    return { ui, cols, clock: { now, live: o.motion !== 'still', ...(o.reducedMotion === 'move' ? { anyway: true } : {}) } }
  } catch {
    return { ui, cols }
  }
}

/** What a menu's open gains: the keys, Esc closes it, and the app's whole window where the Windows program cannot draw
 *  over it (overlay-run.ts wantsWholeWindow). A place the caller named stays. Never throws. */
async function seat($: EngineInterface, placement: 'widget' | 'full' | undefined): Promise<{ focus: true; closeOnEscape: true; placement?: 'widget' | 'full' }> {
  const has = { focus: true, closeOnEscape: true } as const
  if (placement) return { ...has, placement }
  try {
    return wantsWholeWindow((await readOptions($)).menus) ? { ...has, placement: 'full' } : has
  } catch {
    return has
  }
}

/** The widest a menu is drawn when it has the whole window, in columns: its rows stay together in the middle. */
export const FULL_COLS = 110
const isFull = (placement: unknown) => placement === 'full'
const colsOf = (p: { bodyColumns: number; placement?: unknown }) => (isFull(p.placement) ? Math.min(FULL_COLS, p.bodyColumns) : p.bodyColumns)
/** In the whole window the menu stands in the middle; elsewhere it is handed on as drawn. */
function middle(ui: Ui, p: { bodyColumns: number; placement?: unknown }, drawn: RenderElement): RenderElement {
  if (!isFull(p.placement)) return drawn
  const { Box } = ui
  return <Box flexDirection="row" justifyContent="center"><Box flexDirection="column" width={colsOf(p)}>{drawn}</Box></Box>
}

/** The Game Menu pane: the screen it shows now. */
async function menuPane($: EngineInterface, site: Site): Promise<RenderElement> {
  const s = await readScreens($)
  switch (s.menu) {
    case 'inventory': return drawInventory($, site)
    case 'statistics': return drawStatistics($, site)
    case 'debug': return drawDebug($, site)
    case 'options': return drawOptions($, site, 'hb-menu')
    default: return drawMenu($, site)
  }
}

/** A tool call was answered: its use, the file, the helper, and how long it took. */
async function countTool($: EngineInterface, e: unknown, r: unknown, t0: number): Promise<void> {
  const call = (e ?? {}) as Record<string, unknown> & { tool?: unknown }
  const res = (r ?? {}) as { isError?: unknown; deny?: unknown }
  const failed = res.isError === true || typeof res.deny === 'string'
  const ms = Math.max(0, (await $.clock.now()) - t0)
  await bump($, (c) => addTool(c, String(call.tool ?? ''), call, failed, ms))
}

async function onSessionStart($: EngineInterface): Promise<void> {
  noteDesktop()
  await startStats($)
  await bump($, addSession)
}

async function onAttach($: EngineInterface): Promise<void> {
  noteDesktop()
  await startStats($)
}

type TurnFacts = { durationMs?: number; usage?: Parameters<typeof addTurn>[1]['usage'] }
async function onTurnDone($: EngineInterface, e: TurnFacts): Promise<void> {
  await bump($, (c) => addTurn(c, { durationMs: e.durationMs, usage: e.usage }))
  await flushStats($)
}

/** Registers the screens' hooks. */
export function registerScreens(on: On, _deps: Deps): void {
  // (speed.ts): each hook times its own part (hookIn, below around next(e), hookOut), memory only; each .catch keeps
  // what the app said when the hook failed, then hands the event on as before.
  // ---------- the panes open as dialogs that Esc closes; /hb starts at the Game Menu, /hb options at the main page ----------
  on('ui.open', { id: 'hb-menu' }, async ($, e, next) => {
    const t = hookIn()
    await setScreens($, { menu: 'menu', said: null })
    return hookOut(t, 'ui.open menu', await below(t, next({ ...e, ...(await seat($, e.placement)) })))
  }).catch(($, e, next) => (noteCaught('ui.open menu', next.error), next(e)))
  on('ui.open', { id: 'hb-options' }, async ($, e, next) => {
    const t = hookIn()
    await setScreens($, { page: 'options', said: null })
    return hookOut(t, 'ui.open options', await below(t, next({ ...e, ...(await seat($, e.placement)) })))
  }).catch(($, e, next) => (noteCaught('ui.open options', next.error), next(e)))
  // the house designer (/hb house): it starts from this session's house as it is
  on('ui.open', { id: 'hb-house' }, async ($, e, next) => {
    const t = hookIn()
    await startEdit($)
    return hookOut(t, 'ui.open house', await below(t, next({ ...e, ...(await seat($, e.placement)) })))
  }).catch(($, e, next) => (noteCaught('ui.open house', next.error), next(e)))
  on('ui.open', { id: 'hb-lab' }, async ($, e, next) => {
    const t = hookIn()
    await setScreens($, { said: null })
    // regions the app refused last time are tried again
    await clearLabFaults($)
    return hookOut(t, 'ui.open lab', await below(t, next({ ...e, focus: true, closeOnEscape: true })))
  }).catch(($, e, next) => (noteCaught('ui.open lab', next.error), next(e)))

  // ---------- the counters (Statistics), after next(e), detached ----------
  // (register.tsx hooks some of these events too: a second hook of an event needs a matcher, so each here has one that
  // every event of the kind meets, the surface where it matters)
  on('session.start', { surface: 'desktop' }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => onSessionStart($))
    return hookOut(t, 'session.start (statistics)', r)
  }).catch(($, e, next) => (noteCaught('session.start (statistics)', next.error), next(e)))
  on('session.attach', { surface: 'desktop' }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => onAttach($))
    return hookOut(t, 'session.attach (statistics)', r)
  }).catch(($, e, next) => (noteCaught('session.attach (statistics)', next.error), next(e)))
  on('session.end', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => flushStats($))
    endOverlay($)
    return hookOut(t, 'session.end', r)
  }).catch(($, e, next) => (noteCaught('session.end', next.error), next(e)))
  // Prompts sent: every prompt of the person's that entered, typed into a running turn or not (prompts.ts says
  // whose; the app's turns leave out the ones sent while Claude works, and a background notice starts a turn too). The
  // matcher (wait is true or false on every prompt) only makes this the event's second hook.
  on('prompt.submit', { wait: [true, false] }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (isPersonsPrompt(e, r)) later(() => bump($, addPrompt))
    return hookOut(t, 'prompt.submit (statistics)', r)
  }).catch(($, e, next) => (noteCaught('prompt.submit (statistics)', next.error), next(e)))
  on('turn.complete', { turnId: /./ }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (e.agentId === undefined) later(() => onTurnDone($, e as TurnFacts))
    return hookOut(t, 'turn.complete (statistics)', r)
  }).catch(($, e, next) => (noteCaught('turn.complete (statistics)', next.error), next(e)))
  on('classic.PostCompact', { trigger: ['manual', 'auto'] }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => bump($, addCompaction))
    return hookOut(t, 'classic.PostCompact (statistics)', r)
  }).catch(($, e, next) => (noteCaught('classic.PostCompact (statistics)', next.error), next(e)))
  on('tool.call', async ($, e, next) => {
    const t = hookIn()
    const t0 = await $.clock.now().catch(() => 0)
    // Steve's act in the world behind the HUD: a main-loop tool runs (swing), fails (hurt); noted, never awaited
    const main = (e as { agentId?: unknown }).agentId === undefined
    if (main) noteAct($, 'toolStart', jobOf((e as { tool?: unknown }).tool))
    const r = await below(t, next(e))
    if (main) noteAct($, (r as { isError?: unknown } | null)?.isError === true ? 'toolFailed' : 'toolOk')
    later(() => countTool($, e, r, t0))
    return hookOut(t, 'tool.call', r)
  }).catch(($, e, next) => (noteCaught('tool.call', next.error), next(e)))
  on('skill.prompt', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    later(() => bump($, (c) => addSkill(c, String(e.skill ?? ''))))
    return hookOut(t, 'skill.prompt', r)
  }).catch(($, e, next) => (noteCaught('skill.prompt', next.error), next(e)))
  on('agent.offer', async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (r.isOffered) later(() => bump($, (c) => noteKind(c, String(e.agent ?? ''), String(e.description ?? ''))))
    return hookOut(t, 'agent.offer', r)
  }).catch(($, e, next) => (noteCaught('agent.offer', next.error), next(e)))

  // ---------- the band, watched for Debug (its drawings and its picture's size); handed on as drawn ----------
  on('ui.render', { component: 'AbovePrompt', surface: 'desktop' }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    try {
      const s = svgIn(r)
      if (s) noteBand(s.length)
    } catch {
      // not counted
    }
    return hookOut(t, 'ui.render band (watched)', r)
  }).catch(($, e, next) => (noteCaught('ui.render band (watched)', next.error), next(e)))

  // ---------- the panes: drawn on desktop, handed on elsewhere ----------
  on('ui.render', { component: 'Pane', requestId: 'hb-menu', surface: 'desktop' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const t = hookIn()
    const ui: Ui = $.ui.resolve(e)
    return hookOut(t, 'ui.render menu', middle(ui, e.props, await menuPane($, await siteOf($, ui, colsOf(e.props)))))
  }).catch(($, e, next) => (noteCaught('ui.render menu', next.error), next(e)))
  on('ui.render', { component: 'Pane', requestId: 'hb-options', surface: 'desktop' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const t = hookIn()
    const ui: Ui = $.ui.resolve(e)
    return hookOut(t, 'ui.render options', middle(ui, e.props, await drawOptions($, await siteOf($, ui, colsOf(e.props)), 'hb-options')))
  }).catch(($, e, next) => (noteCaught('ui.render options', next.error), next(e)))
  on('ui.render', { component: 'Pane', requestId: 'hb-house', surface: 'desktop' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const t = hookIn()
    const ui: Ui = $.ui.resolve(e)
    return hookOut(t, 'ui.render house', middle(ui, e.props, await drawHouseDesigner($, { ui, cols: colsOf(e.props) })))
  }).catch(($, e, next) => (noteCaught('ui.render house', next.error), next(e)))
  on('ui.render', { component: 'Pane', requestId: 'hb-lab', surface: 'desktop' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const t = hookIn()
    const ui: Ui = $.ui.resolve(e)
    return hookOut(t, 'ui.render lab', await drawLab($, { ui, cols: e.props.bodyColumns }))
  }).catch(($, e, next) => (noteCaught('ui.render lab', next.error), next(e)))
  // the lab's pointer tests 10 and 10b: their regions post the slot pointed at, or a click on one
  on('ui.message', { element: /^lab-10b?$/ }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (e.surface === 'desktop') await noteLabPost($, e.element, e.data)
    return hookOut(t, 'ui.message lab', r)
  }).catch(($, e, next) => (noteCaught('ui.message lab', next.error), next(e)))
  // the app refused a region of tests 9, 10 or 10b: why is kept and shown under that test, and the region is left out
  on('ui.fault', { element: /^lab-(9|10b?)$/ }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (e.surface === 'desktop') later(() => noteLabFault($, e.element, e.phase, e.reason))
    return hookOut(t, 'ui.fault lab', r)
  }).catch(($, e, next) => (noteCaught('ui.fault lab', next.error), next(e)))
  // the lab's tests 11 to 13 in the band (lab-band.tsx): the strip's region posts the square pointed at and each click
  on('ui.message', { element: 'lab-band' }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (e.surface === 'desktop') await noteLabBand($, e.data)
    return hookOut(t, 'ui.message lab band', r)
  }).catch(($, e, next) => (noteCaught('ui.message lab band', next.error), next(e)))
  // the app refused the strip's region: the strip is drawn without it and says why (the app draws the band again)
  on('ui.fault', { element: 'lab-band' }, async ($, e, next) => {
    const t = hookIn()
    const r = await below(t, next(e))
    if (e.surface === 'desktop') noteLabBandFault(e.reason)
    return hookOut(t, 'ui.fault lab band', r)
  }).catch(($, e, next) => (noteCaught('ui.fault lab band', next.error), next(e)))
  // test 12's small pane, opened from a click in the band: one line and Close, on any surface that draws it
  on('ui.render', { component: 'Pane', requestId: 'hb-lab-12' }, async ($, e) => {
    const t = hookIn()
    const { Box, Button, Text } = $.ui.resolve(e)
    return hookOut(t, 'ui.render lab 12', (
      <Box flexDirection="column" gap={1}>
        <Text>Test 12: this pane was opened by a click in the band. It worked.</Text>
        <Box flexDirection="row">
          <Button key="lab-12-close" onPress={() => void closePane($, LAB_PANE_ID)}>Close</Button>
        </Box>
      </Box>
    ))
  }).catch(($, e, next) => (noteCaught('ui.render lab 12', next.error), next(e)))
  on('ui.render', { component: 'Pane', requestId: 'hb-widget', surface: 'desktop' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    const t = hookIn()
    const ui: Ui = $.ui.resolve(e)
    return hookOut(t, 'ui.render widget', await drawScoreboard($, ui, { bodyColumns: e.props.bodyColumns, anchoredEdges: e.props.anchoredEdges }))
  }).catch(($, e, next) => (noteCaught('ui.render widget', next.error), next(e)))
}
