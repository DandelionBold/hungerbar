// The band above the prompt: Minecraft's HUD, laid out as the game lays it out (GUI pixels, integer scale).
// Pure ES module. hudSvg(view, opts) -> { source, w, h, alt, texts }.
import * as K from './kit.js'
import * as I from './items.js'
import { windowLayout, worldScene } from './world.js'
import { lightLookOf } from './theme.js'
import { fireworks, HAPPY, markLine, newYearIn, standing, standingLine, titleAt, titles } from './newyear.js'
import { barAt, winterIn } from './winter.js'

function clamp(n) { n = Number(n); return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0 }
const HALVES = (pct) => Math.max(0, Math.min(20, Math.round(clamp(pct) / 5))) // 10 icons = 20 halves, 5% each
// a hotbar count: at most 3 glyphs, as the game's stack counts (1-999 exact, then 1k-99k; the tooltip has the exact figure)
const kfmt = (n) => (n < 1000 ? String(n) : n < 100000 ? Math.floor(n / 1000) + 'k' : null)
const has = (v) => v !== undefined && v !== null

/** A boss bar with no words takes 8 GUI px: the 5 px bar and a 3 px gap; the bars sit at the top from y 2, the first
 *  bar's gap and 1 px more keep them clear of the row under them. */
export const BOSS_PITCH = 8
/** The words over the holidays' bar (the only bar with words: they are the count). */
export const BOSS_NAME = 10
/** Band size in GUI px. Compact: 52 tall, 8 more for each boss bar. Full at 2x: 96 (the first bar fits in its top),
 *  8 more for each bar after the first. Full at 3x: 76, 8 more for each bar.
 *  boss: true/false or how many boss bars; named: 1 when the holidays' bar is one of them (its words take BOSS_NAME more). */
export function bandSize(width, scale, boss, band = 'compact', named = 0) {
  const W = Math.floor(Math.max(570, Math.min(2000, width || 760)) / scale)
  const nb = boss === true ? 1 : Math.max(0, Math.floor(Number(boss) || 0)), g = nb * BOSS_PITCH + (named ? BOSS_NAME : 0)
  if (band !== 'full') return { W, H: 52 + g } // compact: the HUD rows and a thin ground strip
  const H = scale === 3 ? 76 + g : 96 + Math.max(0, g - (nb ? BOSS_PITCH : 0))
  return { W, H }
}

/** The game's HUD offsets, measured from the bottom of the screen (Gui layout). */
export function layout(W, H) {
  const hx = Math.floor((W - 182) / 2), hy = H - 22
  return { hx, hy, xpY: H - 29, levelY: H - 35, heartY: H - 39, bubbleY: H - 49, heldY: H - 59, actionY: H - 68 }
}

/** Where the Far world goes in the ground (build replaces it once the lanes are known). */
const WORLD_MARK = '\u0001world\u0001'
/** Where the HUD's footprint wash goes (ground 'clear' with the band look 'footprint', theme.js LIGHT_LOOK):
 *  build lays it once the HUD's parts are placed. */
const FP_MARK = '\u0001fp\u0001'
/** Where the hotbar's selection frame and Steve's swap slot go (build fills them once the world says what he holds). */
const SEL_MARK = '\u0001sel\u0001', SWAP_MARK = '\u0001swap\u0001'
/** A HUD figure as drawn (a stack count, the level, a figure beside the rows, the git readout), with its box
 *  ("21:4016": the hotbar's count read on after the death screen's yellow time): the figures stay under the death
 *  screen's veil as the game keeps its HUD there, but one within DEATH_GAP of a death screen line is left out (keepFigs),
 *  so the lines read alone; with no death screen every figure is kept. The marks never reach the picture. */
const FIG_A = '\u0004', FIG_B = '\u0005', FIG_C = '\u0006'
const figMark = (x, y, w, h, svg, ts = []) => (svg ? `${FIG_A}${x},${y},${w},${h}${ts.map((t) => '\u0007' + t).join('')}${FIG_B}${svg}${FIG_C}` : '')
/** The clear gap beside a death screen line, GUI px: across, the game's space (4); up and down, 1. */
export const DEATH_GAP = 4
/** The body with each figure kept but those near a death screen line (rows: [x, y, w, h]), the marks gone; kept and
 *  left: the figures' boxes; gone: the words of those left out. Pure. */
function keepFigs(body, rows) {
  const kept = [], left = [], gone = []
  const out = body.replace(/\u0004(-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)([^\u0005]*)\u0005([\s\S]*?)\u0006/g, (_, x, y, w, h, ts, svg) => {
    const b = [+x, +y, +w, +h]
    const near = rows.some(([rx, ry, rw, rh]) => b[0] < rx + rw + DEATH_GAP && rx - DEATH_GAP < b[0] + b[2] && b[1] < ry + rh + 1 && ry - 1 < b[1] + b[3])
    ;(near ? left : kept).push(b)
    if (near) gone.push(...ts.split('\u0007').slice(1))
    return near ? '' : svg
  })
  return { body: out, kept, left, gone }
}
/** A slot's stack count, the game's way (right-aligned at the slot's x + 16, 9 down), as a figure. */
function countFig(d, t, x, y, color) {
  const w = K.textWidth(t)
  return figMark(x + 16 - w, y + 9, w + 1, 9, K.text(t, x + 16, y + 9, { defs: d, align: 'right', color }), [t])
}
/** The world's budget steps, before the older ladder: first the hidden tooltips (CSS :hover does not reach the band in
 *  the app, so nobody sees them there; the one being pointed at comes with opts.tip and stays), then the world's
 *  decoration, the part that means nothing: the flowers, the tree, the bed; then the helpers' creatures
 *  (look/crew-look.js) hold still (each drawn where it is, and drawn again at its next place: look/crew.js crewNextAt),
 *  then only one of each kind is drawn (the allays' count and the Debug screen still say how many). Past these the
 *  older ladder runs (the sky's clouds, the sun's and moon's pictures...); the creatures go entirely before the effects
 *  that are readings and before the world falls back to dirt, and always before any picture of Steve's own slots. */
export const WORLD_LADDER = ['flowers', 'tree', 'bed', 'crew.still', 'crew.few']
/** Never emit a picture over 100,000 characters. Now (the hotbar holds only his own things, as in
 *  the game) his items ARE the hotbar: they are drawn as the readings were before them, and the budget's steps (the
 *  hidden tooltips, the world's decoration, the helpers' creatures, then the older ladder) pay for them; the creatures
 *  still never cost a picture of his items. Only past the whole ladder, as the very last step, his slots' pictures go
 *  ('world.swap', 'world.steve': the frame still moves to the slot of the item in his hand). */
export function hudSvg(view, opts) {
  const r = hudSvgSteps(view, opts)
  if (r.source.length < 99000 || opts._steveOff) return bare(r)
  const s = hudSvgSteps(view, { ...opts, _steveOff: true })
  s.held = s.held.concat(['world.swap', 'world.steve'])
  return bare(s)
}
/** Whether the view has helpers' creatures to draw (look/crew.js; a demo's view.agents are allays). */
function crewIn(view) {
  const c = view.world && view.world.crew
  if (!c || typeof c !== 'object') return Number(view.agents) > 0
  return ['subs', 'runs', 'jobs', 'watches', 'mates'].some((n) => Array.isArray(c[n]) && c[n].length > 0)
}
/** Night Vision shows while the effort is high or more. */
function nightVisionIn(view) { const e = view && view.model && view.model.effort; return typeof e === 'string' && /^(high|xhigh|max)$/.test(e) }
/** A result without the ladder's own notes. */
function bare(r) { delete r.knobs; return r }
/** The budget's steps (hudSvg): the hidden tooltips, the world's decoration, then the older ladder (game pieces held
 *  back, the sky's clouds and stars, the minor effects, then world -> dirt -> plain). The result's knobs say how its
 *  last picture was built (its options and the textures held back), so hudSvg can build it again. */
function hudSvgSteps(view, opts) {
  // the steps are decided on the picture without opts.tip, so pointing at a part never changes the world under it
  // (the shown tooltip pays with the sky's clouds and stars in the ladder below, as before)
  const { tip: _t, ...plain } = opts
  let cur = {}
  const held = []
  const size = () => build(view, { ...plain, ...cur }).source.length
  // (the first picture is kept: when it fits and no tooltip is shown it is the ladder's first picture too,
  // which built it a second time, so every band was drawn twice)
  const first = build(view, plain)
  let r
  if (first.source.length >= 99000) {
    cur = { _dropHidden: true }; held.push('tooltips.hidden')
    // (then Night Vision, which only says the effort, before anything of the world)
    if (size() >= 99000 && nightVisionIn(view)) { cur = { ...cur, _noNightVision: true }; held.push('effect.nightVision') }
    for (const step of WORLD_LADDER) { if (step.startsWith('crew') && !crewIn(view)) continue; if (size() < 99000) break; cur = { ...cur, _worldDrop: [...(cur._worldDrop || []), step] }; held.push('world.' + step) }
    r = hudSvgLadder(view, { ...opts, ...cur })
  } else if (opts.tip === undefined) {
    r = first; r.knobs = { opts, tex: [] }; r.held = []
  } else r = hudSvgLadder(view, { ...opts, ...cur })
  r.held = held.concat(r.held || [])
  // the steps after the world's (the sky's pictures...) may have freed room enough: the creatures get their one of each
  // kind back, then their motion (never the decoration: it went first)
  for (const step of ['crew.few', 'crew.still']) {
    const k = r.knobs, wd = (k && k.opts._worldDrop) || []
    if (!wd.includes(step) || wd.includes('crew')) continue
    const o = { ...k.opts, _worldDrop: wd.filter((s) => s !== step) }
    const x = k.tex.length ? K.withoutTex(k.tex, () => build(view, o)) : build(view, o)
    if (x.source.length >= 99000) break
    x.knobs = { opts: o, tex: k.tex }; x.held = r.held.filter((h) => h !== 'world.' + step); r = x
  }
  return r
}
function hudSvgLadder(view, opts) {
  // each picture notes how it was built (its options, the textures held back), for hudSvg to build it again
  const mk = (o, tex) => { const x = tex.length ? K.withoutTex(tex, () => build(view, o)) : build(view, o); x.knobs = { opts: o, tex }; return x }
  // with the hidden tooltips dropped, holding the tooltip sprites back changes nothing (the shown one keeps them): no step
  const TL = opts._dropHidden ? TEX_LADDER.map((l) => l.filter((n) => !n.startsWith('tooltip.'))) : TEX_LADDER
  // opts.tip: the one tooltip a person sees where :hover does not work keeps the game's tooltip look while the hidden ones
  // fall back to ours; only the sky's clouds and stars may go to pay for it. When that is not enough it is drawn as the
  // hidden ones are, and the ladder below runs as without it (it never costs the sun, the moon, the glint or an effect).
  if (typeof opts.tip === 'string' && !opts._tipLadder) {
    const { tip: _tip, ...plain } = opts
    let r = mk(opts, []) // the game look for the shown tooltip, nothing held
    if (!(r.tips || []).some((t) => t.shown)) return hudSvgLadder(view, plain) // no tooltip to show (an unknown id, an empty cell): as without opts.tip
    if (K.textureSet() === 'game') {
      const world = (opts.ground || 'world') === 'world'
      const steps = [[TL[0], null], [TL[0], { clouds: false, stars: true }], [TL[0], { clouds: false, stars: false }]]
      r.held = []
      for (const [held, sky] of steps) {
        if (r.source.length < 99000) return r
        if (sky && !world) break
        r = mk(sky ? { ...opts, _sky: sky } : opts, held)
        r.held = held.concat(sky ? (sky.stars ? ['sky.clouds'] : ['sky.clouds', 'sky.stars']) : [])
      }
      if (r.source.length < 99000) return r
    }
    const full = hudSvgLadder(view, { ...opts, _tipLadder: true, _plainTip: true })
    // the tooltip may cost the sky's clouds and stars and nothing else: when its lines would cost more (the offhand
    // frame, an effect), its shortest form is drawn in their place
    if (opts._tipShort) return full
    const base = hudSvgLadder(view, plain)
    const more = (p) => p.fxShown !== base.fxShown || p.held.some((h) => !base.held.includes(h) && h !== 'sky.clouds' && h !== 'sky.stars')
    if (!more(full)) return full
    const least = hudSvgLadder(view, { ...opts, _tipShort: true })
    return more(least) ? full : least
  }
  let r = mk(opts, []), cur = opts
  r.held = []
  // Game textures first: if the picture is too big, hold back the costliest game pieces (our drawing for those only)
  // one ladder: tooltip sprites, then the clouds, then sun/moon/glint, then the stars; the XP bar is context, a real
  // figure, so it is never held back (past the ladder the ground falls back to dirt, then plain)
  const world = (opts.ground || 'world') === 'world', game = () => K.textureSet() === 'game'
  const steps = [[TL[0], null], [TL[0], { clouds: false, stars: true }], [TL[1], { clouds: false, stars: true }], [TL[1], { clouds: false, stars: false }], [TL[2], { clouds: false, stars: false }]]
  // a forced tooltip (opts.tip) pays with the sky's clouds and stars before the sun, the moon and the glint go
  if (opts._tipLadder) steps.splice(2, 0, [TL[0], { clouds: false, stars: false }])
  for (const [held, sky] of steps) {
    if (r.source.length < 99000) break
    if (!game() && !sky) continue
    if (!world && !game()) break
    const h = game() ? held : [], sk = world ? sky : null
    cur = sk ? { ...opts, _sky: sk } : opts
    r = mk(cur, h)
    r.held = h.concat(sk ? (sk.stars ? ['sky.clouds'] : ['sky.clouds', 'sky.stars']) : [])
  }
  // then the status effects that only explain what is already drawn (Luck, Absorption, Regeneration), the least
  // important first: a lucky session colour must never cost the world
  const cut = (minorOnly) => {
    const held = r.held.filter((n) => !n.startsWith('effect.')), base = cur._fxCut || 0, n = minorOnly ? r.fxMinor : r.fxShown
    for (let k = 1; k <= n && r.source.length >= 99000; k++) { cur = { ...cur, _fxCut: base + k }; r = mk(cur, held); r.held = held.concat(r.fxCutNames.map((e) => 'effect.' + e)) }
  }
  // then the rest of the effects, the least important first: each one only repeats what a meter or a plate already
  // shows, and the whole ground jumping from the world to dirt is the bigger change to see (it stays the last step)
  cut(true)
  // before the effects that are readings (poison, hunger...) and before the whole world goes, the helpers' creatures do
  // (the Debug screen still lists their helpers); the minor effects cut for them come back where they now fit
  if (r.source.length >= 99000 && world && crewIn(view) && !(cur._worldDrop || []).includes('crew')) {
    const held = r.held.filter((n) => !n.startsWith('effect.')), { _fxCut: _f, ...rest } = cur
    cur = { ...rest, _worldDrop: [...(cur._worldDrop || []), 'crew'] }; r = mk(cur, held); r.held = held.concat(['world.crew'])
    cut(true)
  }
  cut(false)
  for (const g of ['dirt', 'plain']) { if (r.source.length < 99000) break; const held = r.held; cur = { ...cur, ground: g }; r = mk(cur, held); r.held = held }
  return r
}
/** What the band holds back, step by step, when the game set would pass the budget. */
const MOONS = K.MOON_PHASES.map((p) => 'sky.moon' + p)
export const TEX_LADDER = [['tooltip.background', 'tooltip.frame'], ['tooltip.background', 'tooltip.frame', 'sky.sun', 'sky.moon', ...MOONS, 'item.glint']]
// last: the offhand cell's frame and the effect frames and icons (our drawings are a few hundred characters each)
TEX_LADDER.push([...TEX_LADDER[1], 'hotbar.offhandLeft', 'effect.background', ...K.EFFECTS.map((e) => 'mob.' + e)])

const NO_FX = { fxShown: 0, fxMinor: 0, fxCutNames: [] }
function build(view, opts) {
  // the person's Options (each part, hotbar item, figure and moving part can be turned off; missing means on)
  const sh = (k) => !opts.show || opts.show[k] !== false
  const scale = opts.scale === 3 ? 3 : 2
  // the Fable week: the model in use (view.fable while Fable is the model), or the one not in use (view.fableOther)
  const fableAny = view.model?.fam === 'Fable' && view.fable ? { ...view.fable, other: false } : view.fableOther ? { ...view.fableOther, other: true } : null
  // Boss bar: the terminal's rule (README anatomy 1): the week of the model in use shows as a bar while that model is in
  // use ('always', the default), or only at or under Low food at ('low'), or never ('off'); the other model's bar only when asked for
  const lowF0 = Number(opts.lowFood) || 20, bossWhen = opts.bossBar === 'low' || opts.bossBar === 'off' ? opts.bossBar : 'always'
  const bites = (fa) => fa.other ? opts.bossOther === true : bossWhen === 'always' || (bossWhen === 'low' && clamp(fa.left) <= lowF0)
  // boss bars, top down as the game stacks them: a spend limit (red), then the Fable week (the Ender
  // Dragon's pink bar; grey while another model is in use or the reading is old). At 0, live, the dragon is dead:
  // its bar is gone, as the game's goes when the dragon dies (its egg appears in his world: look/world.js)
  const bosses = []
  if (view.spend && has(view.spend.left) && Number.isFinite(Number(view.spend.left))) bosses.push({ kind: 'spend', left: view.spend.left, resetLabel: view.spend.resetLabel })
  const dragonDead = !!fableAny && !fableAny.stale && has(fableAny.left) && Number.isFinite(Number(fableAny.left)) && clamp(fableAny.left) === 0
  if (fableAny && bites(fableAny) && !dragonDead) bosses.push({ kind: 'fable', left: fableAny.left, resetLabel: fableAny.resetLabel, other: fableAny.other, stale: !!fableAny.stale, ageMin: fableAny.ageMin })
  // (the holidays' bar, counting to New Year: under the others, in the same place: look/winter.js)
  const toNY = winterIn(opts, view), nyBar = toNY ? barAt(toNY, Number(opts.now) || 0) : null
  if (nyBar) bosses.push({ kind: 'newyear', left: nyBar.share * 100, text: nyBar.text, done: !!nyBar.done })
  if (!sh('bossBar') || opts.hidden) bosses.length = 0 // F1 hides the HUD: no room kept for a bar
  const boss = bosses.length, bossMore = bosses.some((b) => b.kind === 'newyear') ? BOSS_NAME : 0
  const band = opts.band === 'full' ? 'full' : 'compact'
  const { W, H } = bandSize(opts.width, scale, boss, band, bossMore)
  const compact = band === 'compact'
  const P = opts.idPrefix || 'hb'
  const d = new K.Defs(P)
  const mode = opts.mode === 'light' || opts.mode === 'auto' ? opts.mode : 'dark' // auto: both, by prefers-color-scheme
  const motion = opts.motion || 'lively'
  const live = motion !== 'still'
  const slow = motion === 'gentle' ? 2 : 1
  const now = Number(opts.now) || 0
  const mo = opts.moments || {}
  const mv = (k) => live && (!opts.moving || opts.moving[k] !== false)
  const figOn = (k) => opts.figures !== false && (!opts.figures || typeof opts.figures !== 'object' || opts.figures[k] !== false)
  const lowH = Math.round((Number(opts.lowHearts) || 20) / 5) // Readings: Low hearts at (the food hops at every level, as the game's; Low food at decides the boss bar only)
  const L = layout(W, H)
  // compact: one line at the top; under a boss bar it sits in the bubble row (rows 17 to 26), clear of the bar's name
  if (compact && boss) { L.heldY = L.bubbleY + 1; L.actionY = L.bubbleY + 1 } else if (L.heldY < 0) { L.heldY = 3; L.actionY = 3 }
  // every tooltip fits the band: a tooltip is 10n + 8 px tall, so a band of H holds floor((H - 8) / 10) lines. Over that,
  // the last line marked opt goes first; with none left, the last line before the source that is not marked keep
  // (the source line, the last one, always stays). Then no tooltip is wider than the band: a tooltip is its widest line
  // + 8 px, so a line wider than W - 8 gets the action line's tail cut ('...')
  const maxLines = Math.max(3, Math.floor((H - 8) / 10))
  const fitTip = (ls) => {
    ls = ls.slice()
    while (ls.length > maxLines) {
      let k = -1
      for (let i = ls.length - 2; i > 0 && k < 0; i--) if (ls[i].opt) k = i
      for (let i = ls.length - 2; i > 0 && k < 0; i--) if (!ls[i].keep) k = i
      if (k < 0) break
      ls.splice(k, 1)
    }
    return ls.map((l) => K.textWidth(l.t) + 8 > W ? { ...l, t: tailCut(l.t, W - 8) } : l)
  }
  const tipBoxes = []
  // zones: one box per thing a person can point at (GUI px here, CSS px in the result), so the shell can tell which one
  // the pointer is over. opts.tip names a zone: its tooltip is drawn visible (no :hover needed) and its hover highlight is on.
  const zones = []
  const zone = (id, x, y, w, h) => { if (w > 0 && h > 0) zones.push({ id, x, y, w, h }) }
  const forced = typeof opts.tip === 'string' ? opts.tip : null
  const isTip = (...ids) => !!forced && sh('tooltips') && ids.includes(forced) // Tooltips: OFF draws none, forced or not
  // id: the zone ids whose tooltip this is (the first names it in the picture's tips); more: extra hover rects for the same tooltip
  const keepTip = !opts._plainTip // the shown tooltip keeps the game look (hudSvg's ladder may take it back)
  // A tooltip never covers the part it describes, so where it goes is worked out at the end, once the HUD's column (the
  // hearts' and the food's zones) is known: tipAt leaves a mark in the tip layer that the end replaces (placeTip).
  // rect: the hover area; kind: 'low' (beside the hotbar) or 'up' (the rows over it); boxOf: each id's own box, the one
  // the tooltip keeps clear of (the forced id's, else the first id's, else rect); kindOf: a kind per id; short: one line
  // to fall back on when the full tooltip has no clear spot in the band
  const tipSpecs = []
  // with the hidden tooltips dropped (the budget's first step), a tooltip nobody is pointing at is not drawn at all (its
  // words would still cost their glyph runs in <defs>); where it would go is still listed in the picture's tips
  const tipAt = (rect, lines, kind, ids = [], more = [], boxOf = {}, short = null, kindOf = {}) => {
    tipSpecs.push({ rect, lines: fitTip(lines), kind, ids, more, boxOf, short: short && fitTip(short), kindOf, drop: !!opts._dropHidden && !isTip(...ids) })
    return `\u0001${tipSpecs.length - 1}\u0001`
  }
  const css = []
  const alt = []
  const tipLayer = []
  // Every looping animation is phased by the clock, so a redraw continues it where it was.
  const loop = (dur, seed = 0) => `animation-duration:${dur}s;animation-delay:-${(((now / 1000) + seed) % dur).toFixed(2)}s`
  const once = (ago) => `animation-delay:-${(Math.max(0, ago) / 1000).toFixed(2)}s`
  const f = view.five || { left: 0, unknown: true }
  // credits used up (extra.out) do not pay: an account fully out sees the death screen and when it comes back
  const paying = !!(view.extra && view.extra.paying && !view.extra.out)
  const sessionOut = !f.unknown && !f.ultra && !f.poison && !f.refilled && !f.stale && clamp(f.left) === 0 && !paying
  const weekOut = !!view.week && !view.week.stale && clamp(view.week.left) === 0 && !paying && !f.poison
  const dead = sessionOut && !weekOut
  // (the spend limit's red bar at 0: the credits can pay no more, their hearts are the Wither's)
  const spendOut = !!view.spend && has(view.spend.left) && Number.isFinite(Number(view.spend.left)) && clamp(view.spend.left) === 0
  const deathShown = dead && sh('deathScreen') && !opts.hidden
  // on the death screen the sun and the moon stay out of the sky: nothing over "You Died!"
  // the Far world is drawn last, once the lanes are known (the status effects, the hotbar's left edge): the ground leaves
  // WORLD_MARK in its spot, under everything, and worldAt puts the world there
  const skyOut = {}
  // (the light-mode looks, theme.js LIGHT_LOOK, today's unless opts.lightLook names others; the light-only rules
  // only once /hb probe's Mode question said yes, kit.js lightRules, or opts.lightRules for a test or a picture)
  const LL = lightLookOf(opts.lightLook), lightOn = typeof opts.lightRules === 'boolean' ? opts.lightRules : K.lightRules()
  const clearLook = (opts.ground || 'world') === 'clear' ? LL.band : null
  let body = ground(d, W, H, opts.ground || 'world', mode, view, now, live, loop, { ...opts, ...(deathShown ? { _noBodies: true } : {}), _worldMark: skyOut, _clear: clearLook })
  // (finding 8: a thin dark line round the band's own world, under the HUD, in light mode only)
  if (LL.edge === 'outline' && lightOn && (opts.ground || 'world') === 'world') {
    body += `<rect class="${P}-lo" x=".25" y=".25" width="${W - 0.5}" height="${H - 0.5}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width=".5"/>`
    css.push(`.${P}-lo{display:none}@media (prefers-color-scheme:light){.${P}-lo{display:inline}}`)
  }
  // (group 4: the reset just used plays the Totem of Undying's activation, drawn after the HUD (below, before the
  // toasts): the game draws it before its GUI, but the band is nearly all HUD where the game's screen is world, so under
  // the HUD it would hardly be seen; a departure, on purpose. 40 ticks (Gentle twice as long), each tick a keyframe of totemPoses, its two random
  // offsets seeded by the moment; Still: none)
  let totemSvg = ''
  const totemAgo = live && has(mo.totemAgoMs) && mo.totemAgoMs >= 0 && mo.totemAgoMs < 2000 * slow ? mo.totemAgoMs : null
  if (totemAgo !== null) {
    const r = javaRandom(Math.floor((now - totemAgo) / 50) % 2147483647), offX = r.nextFloat() * 2 - 1, offY = r.nextFloat() * 2 - 1
    const n = keyOnce(css, `${P}-tot${Math.round((offX + 1) * 500)}x${Math.round((offY + 1) * 500)}`, totemPoses(W, H, offX, offY).map((p, k) => `${k * 2.5}%{opacity:${k < 40 ? 1 : 0};transform:translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) skewX(${p.sk.toFixed(1)}deg) scale(${(p.k * p.cy).toFixed(3)},${(p.k * p.cr).toFixed(3)}) rotate(${p.rot.toFixed(1)}deg)}`).join(''))
    totemSvg = `<g class="${P}-totem" opacity="0" style="animation:${n} ${2 * slow}s linear 1;animation-delay:-${(totemAgo / 1000).toFixed(3)}s"><g transform="scale(-1 1)">${K.use(K.item(d, 'totem'), -8, -8)}</g></g>`
    alt.push('the Totem of Undying: the reset was just used')
  }
  // (Ultra just started: the golden apple's moment. goldIn: s
  // until the eat is done (0 or less: done); Still: none, the gold hearts as before)
  const goldAgo = live && f.ultra && !dead && has(mo.goldAgoMs) && mo.goldAgoMs >= 0 && mo.goldAgoMs < GOLD_EAT_MS + GOLD_REGEN_MS ? mo.goldAgoMs : null
  const goldIn = goldAgo === null ? 0 : (GOLD_EAT_MS - goldAgo) / 1000
  const worldAt = (lanes) => {
    if (!body.includes(WORLD_MARK)) return null
    const wd = worldScene(d, { W, H, view, opts, sky: skyOut.sk, now, live, slow, mode, L, lanes })
    body = body.replace(WORLD_MARK, () => wd.svg)
    // (the world's night and dusk around now, for the hooks' night cards)
    if (wd.places) wd.places.sky = skySpans(view, opts, now)
    return wd
  }

  if (opts.hidden) { // the game's F1: the HUD is hidden, the world stays
    body = body.replace(FP_MARK, '') // (no HUD, no footprint)
    const wdH = worldAt({ leftEnd: L.hx - 3, rightX: L.hx + 186, fx: [], hint: null, avoid: [] })
    const a = 'HUD hidden. /hb show brings it back.'
    // its places too: his walks over the dug ground are worked out from where this drawing put the zone
    return { source: wrap(d, body, W, H, scale, a), w: W * scale, h: H * scale, alt: a, texts: d.texts, zones: [], ...NO_FX, places: (wdH && wdH.places) || null }
  }

  // ---------- banned: the week limit is out and no credits pay. The game's disconnect screen fills the band:
  // the menu background, a grey title, the message, the reason and when the ban is lifted. No HUD, as in the game. ----------
  if (weekOut) {
    const when = (view.respawn && (view.respawn.iso || view.respawn.label)) || (view.week && view.week.resetLabel) || '?'
    const lines = [['Connection Lost', K.C.gray, 4], ['You are banned from this server!', K.C.white, 0]]
    lines.push(['Reason: The week limit is used up', K.C.white, 0]) // a band too short for it drops it first (below)
    const last = `Your ban will be removed on ${when}`
    if (K.textWidth(last) > W - 8) lines.push(['Your ban will be removed on', K.C.white, 0], [when, K.C.white, 0]); else lines.push([last, K.C.white, 0])
    while (lines.length * 10 + 4 > H - 2 && lines.length > 3) lines.splice(2, 1) // a short band drops the reason first
    let b2 = K.menuBackground(d, 0, 0, W, H), y = Math.max(1, Math.floor((H - (lines.length * 10 + 4)) / 2))
    for (const [t, c, gap] of lines) { b2 += K.text(t, Math.floor(W / 2), y, { defs: d, align: 'center', color: c }); y += 10 + gap }
    if (view.demo) { const w = K.textWidth('DEMO') + 6; b2 += `<rect x="2" y="2" width="${w}" height="12" fill="#000" fill-opacity=".7"/><rect x="2" y="2" width="${w}" height="1" fill="${K.C.yellow}" fill-opacity=".6"/>` + K.text('DEMO', 5, 4, { defs: d, color: K.C.yellow }) }
    const a = `Banned: the week limit is used up. The ban will be removed on ${when}.${view.demo ? ' Demo readings.' : ''}`
    return { source: wrap(d, b2, W, H, scale, a), w: W * scale, h: H * scale, alt: a, texts: d.texts, zones: [], ...NO_FX }
  }
  const hearts = K.heartDefs(d), food = K.foodDefs(d), bub = K.bubbleDef(d)

  // ---------- hotbar ----------
  // only Steve's own items, laid out by the person's layout and pins
  // (the Inventory screen, look/items.js), from his inventory (view.world.inv). The readings (R) are no longer drawn in
  // it: they are on the Inventory screen's Statistics tab; R keeps them for the tooltips' words only
  const raw = hotbarCells(view, now, opts.items)
  const R = Object.fromEntries(Object.entries(ITEM_CELL).map(([k, i]) => [k, raw[i]]))
  const tier = (view.model && view.model.tier) || 'stone'
  // (no inventory known, as in a demo: he has his kit, the model's tools as crafted before, the rod, the bow and arrows)
  const invItems = view.world && view.world.inv && view.world.inv.items ? view.world.inv.items
    : view.world && view.world.inv ? null : { ...Object.fromEntries(I.TOOLS.map((t) => [I.toolId(t, tier), 1])), fishingRod: 1, bow: 1, arrow: 16 }
  // (the golden apple he ate as Ultra started stays in its slot until the eat is done, as the game's does:
  // the plan holds it until then. Only his own: inventory.ts eatGolden took it as the moment began; none, no apple)
  const winv = view.world && view.world.inv
  const ateGold = goldAgo !== null && goldIn > 0 && !!invItems && !!winv && winv.meal === 'goldenApple' && Number.isFinite(winv.ate) && Math.abs(now - goldAgo - winv.ate) < 1000
  const plan = I.hotbarPlan(opts.hotbar, ateGold ? { ...invItems, goldenApple: (Number(invItems.goldenApple) || 0) + 1 } : invItems, tier)
  // (what just landed in his slots, by item id, ms ago: sites/band.tsx popsAt)
  const pops = live && opts.pops && typeof opts.pops === 'object' ? opts.pops : null
  // the budget's last step (hudSvg 'world.steve'): his own slots' pictures go (what the person chose for a slot stays)
  const steveOff = opts._steveOff === true
  const cells = plan.slots.map((s) => (s.reading ? R[s.reading] || null : s.item && !(steveOff && !s.chosen) ? steveCell(s.item, s.count, s.total) : null))
  // the Fable week on the tool that spends it: while Fable is the model in use, its pickaxe carries the week as a
  // durability bar and one tooltip line; an old reading is grey and says how old
  const fableAge = fableAny && fableAny.stale ? (ageWords(fableAny.ageMin) ? `read ${ageWords(fableAny.ageMin)}` : 'last known reading') : ''
  const fableLine = fableAny ? `Fable week: ${fableAny.stale ? '~' : ''}${clamp(fableAny.left)}% left, resets ${fableAny.resetLabel || '?'}` : ''
  if (R.pickaxe && fableAny && !fableAny.other) {
    // the model's own source line stays; the week's source is the last line (a short band drops Efficiency, then the effort)
    // with its boss bar drawn, the bar's own tooltip carries the reset and the source: the pickaxe keeps the figure only
    // (the picture stays inside its size budget instead of dropping the sun, the moon and the glint)
    const barred = bosses.some((b) => b.kind === 'fable' && !b.other)
    const t = R.pickaxe.tip, src = t.pop()
    t.push({ t: barred ? `Fable week: ${fableAny.stale ? '~' : ''}${clamp(fableAny.left)}% left` : fableLine, color: fableAny.stale ? K.C.gray : K.C.lightPurple, keep: true })
    if (fableAny.stale) t.push({ t: `Greyed: ${fableAge}`, color: K.C.gray, keep: true })
    t.push(src)
    if (!barred) t.push({ t: 'Fable week from usage limits', color: K.C.darkGray })
  }
  const hb = sh('hotbar')
  // the totem (a declared reset) sits in the offhand cell left of the hotbar, where players hold one; cell 5 is then free.
  // Only a band too narrow for it (3x at the smallest width) keeps the totem in cell 5 (index 4).
  const offX = L.hx - 29
  const totemAt = plan.slots.findIndex((s) => s.reading === 'totem')
  const offhand = hb && totemAt >= 0 && cells[totemAt] && offX >= 0 ? cells[totemAt] : null
  if (offhand) cells[totemAt] = null
  // the context figure beside the hotbar (Numbers: On, and the level spot shows the compactions): left of the hotbar, or
  // left of the offhand cell when the totem is there; with no room there, right of the hotbar (the git readout moves over)
  const ctx = view.ctx
  const pct = ctx ? clamp(ctx.pct) : 0
  const spotCtx = opts.levelSpot === 'context'
  const figsOn = opts.figures !== false && L.hx >= 30
  let ctxFig = null, ctxRight = 0
  if (figsOn && figOn('context') && !spotCtx) {
    let cT = ctx ? `${pct}%` : '?'
    const cRoom = offhand ? offX - 2 : L.hx - 3
    if (K.textWidth(cT) + 1 > cRoom && cT.endsWith('%')) cT = cT.slice(0, -1)
    if (K.textWidth(cT) + 1 <= cRoom) ctxFig = { t: cT, x: cRoom, align: 'right', x0: cRoom - K.textWidth(cT) }
    else { cT = ctx ? `${pct}%` : '?'; ctxRight = K.textWidth(cT) + 5; ctxFig = { t: cT, x: L.hx + 185, align: 'left', x0: L.hx + 185 } }
  }
  // the git readout's plan (what fits right of the hotbar decides whether the pile in the hotbar carries the counts)
  const RO = readoutPlan(view, W, L, opts, ctxRight)
  if (!(RO && RO.pileCounts)) for (const c of cells) if (c && c.pile) c.count = null
  if (hb) body += hotbar(L.hx, L.hy, d)
  if (offhand) body += K.offhandSlot(d, offX, L.hy - 1)
  if (hb) body += SEL_MARK // the frame: on the slot of the item in Steve's hand (filled once the world is drawn); hover never moves it
  let swapBase = ''
  const slots = hb ? cells.map((c, i) => [c, i, L.hx + 3 + i * 20]) : []
  if (offhand) slots.push([offhand, 9, offX + 3])
  slots.forEach(([c, i, x]) => {
    const y = L.hy + 3
    let g = ''
    if (c) {
      let itm = K.use(K.item(d, c.item), x, y)
      if (c.grey) itm = `<g opacity=".45">${itm}</g>`
      // (the pickaxe here stays still while Claude works: the game never moves an item in the hotbar; Steve's own
      // pickaxe in the world swings instead)
      // (an item that just landed in this slot pops, the game's squash round the slot's point (8, 12);
      // its count is drawn after, not squashed, as the game's decorations)
      const popAgo = pops && c.steve && has(pops[c.steve]) ? Number(pops[c.steve]) : null
      if (popAgo !== null && popAgo >= 0 && popAgo < POP_MS * slow) itm = `<g class="${P}-pop" style="transform-origin:${x + 8}px ${y + 12}px;animation-delay:-${(popAgo / 1000).toFixed(3)}s">${itm}</g>`
      g += itm
      if (c.glint && K.tex('item.glint') && glintFits(d)) {
        K.itemMask(d, c.item)
        g += `<g transform="translate(${x} ${y})" mask="url(#${P}-mask-${c.item})"><rect${mv('glint') ? ` class="${P}-glint" style="${loop(3 * slow, 0.3)}"` : ''} x="-32" y="0" width="64" height="16" fill="url(${K.spritePattern(d, 'item.glint', 0.5)})" opacity=".75" style="mix-blend-mode:screen"/></g>`
      } else if (c.glint) {
        const gp = d.add('glintg', (id) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="12" y2="6" spreadMethod="repeat"><stop offset="0" stop-color="#8040FF" stop-opacity="0"/><stop offset=".45" stop-color="#A070FF" stop-opacity=".38"/><stop offset=".55" stop-color="#C090FF" stop-opacity=".38"/><stop offset="1" stop-color="#8040FF" stop-opacity="0"/></linearGradient>`)
        K.itemMask(d, c.item)
        g += `<g transform="translate(${x} ${y})" mask="url(#${P}-mask-${c.item})"><rect${mv('glint') ? ` class="${P}-glint" style="${loop(3 * slow, 0.3)}"` : ''} x="-24" y="0" width="48" height="16" fill="url(${gp})"/></g>`
      }
      // (no glow on the totem: an item in the game's hotbar never glows or pulses; group 4: nor
      // sparks round its cell: the game's use is the activation over the band, below)
      // the game's durability bar: 13x2 black at the item's foot, a 1 px line from green (full) to red; grey for an old
      // reading; none at full, as in the game. It stays put while the pickaxe swings.
      if (c === R.pickaxe && fableAny && !fableAny.other && clamp(fableAny.left) < 100) {
        const fl = clamp(fableAny.left) / 100, bw = Math.round(13 * fl)
        g += `<rect x="${x + 2}" y="${y + 13}" width="13" height="2" fill="#000"/>` + (bw ? `<rect x="${x + 2}" y="${y + 13}" width="${bw}" height="1" fill="${fableAny.stale ? K.C.gray : `hsl(${Math.round(120 * fl)} 100% 50%)`}"/>` : '')
      }
      if (ateGold && c.steve === 'goldenApple') {
        // (the apple being eaten: its stack until the eat is done, then one less; the last one leaves the slot empty)
        const left = Number(invItems.goldenApple) || 0, cnt = (n) => (n > 1 ? countFig(d, String(Math.min(n, 64)), x, y, K.C.white) : '')
        const until = `animation-delay:0s;animation-duration:${goldIn.toFixed(2)}s`
        g = left ? `${g}<g class="${P}-aw" style="${until}">${cnt(left + 1)}</g><g class="${P}-ae" style="animation-delay:${goldIn.toFixed(2)}s">${cnt(left)}</g>` : `<g class="${P}-aw" style="${until}">${g}${cnt(left + 1)}</g>`
      } else if (c.count != null) g += countFig(d, String(c.count), x, y, c.countColor || K.C.white)
    }
    // Steve's swap slot: what it shows depends on his hand, known once the world is drawn
    if (hb && i === plan.swap) { swapBase = g; g = SWAP_MARK }
    // the game's slot hover: a white 50% overlay on the 16x16, and the tooltip (opts.tip: both on, with no :hover)
    const zid = i === 9 ? 'offhand' : 'cell:' + i, on = !!c && isTip(zid)
    zone(zid, x - 2, y - 2, 20, 20)
    body += `<g class="${P}-cell ${P}-c${i}">${g}<rect class="${P}-hov"${on ? ' style="opacity:1"' : ''} x="${x}" y="${y}" width="16" height="16" fill="#FFF" fill-opacity=".5"/><rect x="${x - 2}" y="${y - 2}" width="20" height="20" fill="#000" fill-opacity="0"/></g>`
    if (c && opts._dropHidden && !on) { // the budget's first step: no hidden tooltip is drawn (its place is still listed)
      const pl = placeTip(fitTip(c.tip), { x: x - 2, y: y - 2, w: 20, h: 20 }, 'low', W, H), tl = pl.lines, sz = tipSize(tl)
      tipBoxes.push({ x: pl.x, y: pl.y, w: sz.w, h: sz.h, last: tl[tl.length - 1].t, lines: tl.map((l) => l.t), id: zid })
      alt.push(c.alt)
    } else if (c) {
      // above and right of the slot, as the game puts it right of and above the pointer; never over the slot (placeTip)
      const pl = placeTip(fitTip(c.tip), { x: x - 2, y: y - 2, w: 20, h: 20 }, 'low', W, H), tl = pl.lines, tip = shownTip(d, tl, on && keepTip)
      const tx = pl.x, ty = pl.y
      tipBoxes.push({ x: tx, y: ty, w: tip.w, h: tip.h, last: tl[tl.length - 1].t, lines: tl.map((l) => l.t), id: zid, ...(on ? { shown: true } : {}) })
      tipLayer.push(`<g class="${P}-tipfor" data-i="${i}"${on ? ' style="opacity:1"' : ''} transform="translate(${tx} ${ty})">${tip.svg}</g>`)
      alt.push(c.alt)
    }
  })

  // ---------- held item name: 2 s after the model changes, then fades ----------
  // compact: the one line sits over the bubble row, so it gets a dark backing while it shows
  // (under a boss bar the backing is exactly the bubble row, so it never covers the bar or the hearts)
  // (with the band looks that take the box away, in Full too: the line may sit on the app's light row)
  const backing = (t, y) => compact || (clearLook && clearLook !== 'box') ? `<rect x="${Math.floor(W / 2) - Math.floor(K.textWidth(t) / 2) - 3}" y="${boss ? y - 1 : y - 2}" width="${K.textWidth(t) + 6}" height="${boss ? 10 : 12}" fill="#000" fill-opacity=".72"/>` : ''
  // the action bar's line: a news line for 3 s, or in Compact (no room for a toast frame) the toast's event as one line
  const toastAll = sh('toasts') ? toastData(view, opts, mo) : null
  let news = opts.news && opts.news.text && has(opts.news.agoMs) && opts.news.agoMs < 3000 ? opts.news
    : compact && toastAll && toastAll[3] < 3000 ? { text: toastLine(toastAll[0], toastAll[1]), agoMs: toastAll[3], toast: true } : null
  // (New Year: the last hour's minutes are said as a news line is; a real event's line keeps the row)
  const nyT = opts.world && opts.world.quiet ? null : newYearIn(opts, view)
  if (nyT !== null && !news) news = markLine(nyT, now)
  if (news && K.textWidth(news.text) > W - 8) { // too wide: the toast's text alone, then the tail cut
    const t = news.toast ? String(toastAll[1]) : news.text
    news = { ...news, text: K.textWidth(t) > W - 8 ? tailCut(t, W - 8) : t }
  }
  const lineOn = !deathShown // the death screen's lines sit where the held name and the action line would
  const lineRows = [] // the lines shown now, for the bubble row they may sit on: [y, agoMs, how long it shows (ms)]
  // (the model changed, so his tools changed tier: the name of his pickaxe, the game's item name, when he has it)
  const heldName = invItems && (Number(invItems['pickaxe-' + tier]) || 0) > 0 ? I.itemName('pickaxe-' + tier) : null
  // (the game's 40 ticks: full for 30, then its alpha is timer x 256 / 10 a tick, gone at 2 s)
  if (lineOn && sh('heldName') && has(mo.heldAgoMs) && mo.heldAgoMs < HELD_MS && heldName && L.heldY >= 0 && !(news && L.heldY === L.actionY)) {
    lineRows.push([L.heldY, mo.heldAgoMs, HELD_MS])
    body += `<g class="${P}-held" style="${once(mo.heldAgoMs)}">${backing(heldName, L.heldY)}${K.text(heldName, Math.floor(W / 2), L.heldY, { defs: d, align: 'center', color: K.C.white })}</g>`
    css.push(`.${P}-held{animation:${P}-held ${HELD_MS / 1000}s steps(1) both}@keyframes ${P}-held{${HELD_KEYS}}`)
  }

  // (New Year's standing lines: the last minute's count, then the greeting; they wait while an event's line or
  // the held name has their row, and there is none on the death screen)
  const busy = Math.max(news ? 3000 - news.agoMs : 0, ...lineRows.filter(([y]) => y === L.actionY).map(([, ago, dur]) => dur - ago))
  // (opts.nyFront: the last ten seconds and the greeting are the title's, in the middle of the screen)
  const front = !!opts.nyFront
  const nyLines = nyT !== null && lineOn && L.actionY >= 0 ? standing(nyT, now, live, busy, front) : []

  // ---------- experience bar (empty track with its notches) / locator bar ----------
  const notches = (y, col, op) => { let s = ''; for (let n = 1; n < 10; n++) s += `<rect x="${L.hx + n * 18 + 1}" y="${y + 1}" width="1" height="3" fill="${col}" fill-opacity="${op}"/>`; return s }
  const gxp = K.tex('xp.background') && K.tex('xp.progress')
  let xp = gxp ? K.use(K.texDef(d, 'xp.background'), L.hx, L.xpY) : `<rect x="${L.hx}" y="${L.xpY}" width="182" height="5" fill="#000"/><rect x="${L.hx + 1}" y="${L.xpY + 1}" width="180" height="3" fill="#2E3A16"/><rect x="${L.hx + 1}" y="${L.xpY + 1}" width="180" height="1" fill="#1C250A"/>`
  const fillW = gxp ? Math.round(182 * pct / 100) : Math.round(180 * pct / 100)
  const fillBar = gxp ? (w) => K.piece(K.texDef(d, 'xp.progress'), L.hx, L.xpY, w, 5, 0, 0) : (w) => `<rect x="${L.hx + 1}" y="${L.xpY + 1}" width="${w}" height="1" fill="#B6FF72"/><rect x="${L.hx + 1}" y="${L.xpY + 2}" width="${w}" height="1" fill="#80FF20"/><rect x="${L.hx + 1}" y="${L.xpY + 3}" width="${w}" height="1" fill="#4E9E12"/>`
  // (the game's bar jumps to the new reading and the level number just changes: a compaction no longer
  // drains the bar nor pops the number)
  if (fillW) xp += fillBar(fillW)
  if (!gxp) xp += notches(L.xpY, '#000', 0.6)
  const tick = ctx ? `<rect x="${L.hx + 1 + Math.round(179 * clamp(ctx.auto) / 100)}" y="${L.xpY}" width="1" height="5" fill="${view.mark?.color || '#FFF'}"/>` : ''
  const helpers0 = Array.isArray(view.helpers) && view.helpers.length ? view.helpers : view.agents > 0 ? Array.from({ length: view.agents }, (_, a) => ({ id: 'helper-' + a, color: null })) : []
  const helpers = sh('helperDots') ? helpers0 : []
  if (!sh('xp')) { /* Experience bar: OFF */ } else if (helpers.length) {
    const gloc = K.tex('locator.background') && K.tex('locator.dot0')
    let loc = gloc ? K.nine(d, 'locator.background', L.hx, L.xpY, 182, 5) : `<rect x="${L.hx}" y="${L.xpY}" width="182" height="5" fill="#000"/><rect x="${L.hx + 1}" y="${L.xpY + 1}" width="180" height="3" fill="#3A3A3A"/><rect x="${L.hx + 1}" y="${L.xpY + 1}" width="180" height="1" fill="#2A2A2A"/>`
    helpers.forEach((h) => {
      const hsh = K.hashStr(h.id)
      const col = h.color || `hsl(${hsh % 360} 75% 60%)`
      const ax = L.hx + 12 + Math.round(((hsh >>> 9) % 1000) / 1000 * 156)
      if (gloc) { // the game's dot, tinted by the helper's colour (multiply), centred on the bar
        const ds = K.tex('locator.dot0'), fid = d.add('tint' + K.hashStr(col).toString(36), (id) => `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feFlood flood-color="${col}"/><feComposite in2="SourceGraphic" operator="arithmetic" k1="1"/></filter>`)
        loc += K.use(K.texDef(d, 'locator.dot0'), ax - (ds.w >> 1), L.xpY + 2 - (ds.h >> 1), `filter="url(${fid})"`)
        return
      }
      loc += `<rect x="${ax - 2}" y="${L.xpY - 1}" width="5" height="7" fill="#000"/><rect x="${ax - 1}" y="${L.xpY}" width="3" height="5" fill="${col}"/><rect x="${ax - 1}" y="${L.xpY}" width="1" height="1" fill="#FFF" fill-opacity=".6"/>`
    })
    body += `<g class="${P}-xpwrap"><g class="${P}-xp">${xp}</g><g class="${P}-loc">${loc}</g>${tick}</g>`
    css.push(`.${P}-xpwrap .${P}-xp{opacity:0}.${P}-xpwrap:hover .${P}-xp{opacity:1}.${P}-xpwrap:hover .${P}-loc{opacity:0}`)
  } else body += xp + tick
  // the game's level spot (centred over the bar, the level's green with its black outline) shows the compactions, as the
  // terminal's level does (README anatomy 8: nothing there before the first compaction), by default; or, with Level spot:
  // Context and the numbers on, the context %. The % is in the tooltip either way. Between the last heart and the first
  // food there are 20 px; "100%" is 23 px, so it keeps its '%' and overlaps the last heart by 1 px and the first food by
  // 2 px (the game does not cut a wide level number either).
  const spotT = spotCtx ? (ctx && figOn('context') ? `${pct}%` : '') : view.level > 0 ? String(view.level) : ''
  let levelBox = null
  if (spotT && sh('level') && !(deathShown && compact)) { // compact death screen: the respawn line is there
    const tw = K.textWidth(spotT)
    levelBox = [Math.floor(W / 2) - Math.floor(tw / 2) - 1, L.levelY - 1, tw + 2, 10]
    const lv = K.text(spotT, Math.floor(W / 2), L.levelY, { defs: d, align: 'center', color: K.C.xp, outline: '#000' })
    body += figMark(...levelBox, lv, [spotT])
  }
  const ctxBox = ctxFig ? [ctxFig.x0 - 1, L.hy + 6, K.textWidth(ctxFig.t) + 2, 10] : null
  // 4 lines in every state (the band holds 4): the helper count shares the title line, the compactions keep their own.
  // No line is wider than 130 px, so the tooltip fits beside the level number in the smallest band (D8).
  const xpHead = helpers.length ? { t: `Context, ${helpers.length} helper${helpers.length > 1 ? 's (dots)' : ' (dot)'}`, color: K.C.aqua } : { t: 'Context', color: K.C.white }
  const lv = Number(view.level) > 0 ? view.level : 0
  const xpTip = ctx ? [xpHead, { t: `${pct}% used, ${ctx.tokens} of ${ctx.window}` }, { t: `Level ${lv}, compacts at ${clamp(ctx.auto)}%`, keep: true }, { t: 'The tick on the bar marks it', opt: true }, { t: 'From the transcript', color: K.C.darkGray }] : [xpHead, { t: 'No reading from the app yet' }, { t: 'From the transcript', color: K.C.darkGray }]
  // where a 4 line tooltip has no spot clear of the bar (a short band whose sides are narrower than it), one line over the hotbar
  const xpShort = [{ t: ctx ? `Context: ${pct}% used, level ${lv}, from the transcript` : 'Context: no reading yet, from the transcript', color: K.C.white }]
  // one tooltip for the bar, the level number over it and the context figure (pointing at any shows the context, its % and the level)
  const xpRect = [L.hx, L.xpY - 1, 182, 7]
  if (sh('xp')) zone('xp', ...xpRect)
  if (levelBox) zone('level', ...levelBox)
  if (ctxBox) zone('context', ...ctxBox)
  if (sh('xp') || levelBox || ctxBox) {
    const parts = [sh('xp') && ['xp', xpRect], levelBox && ['level', levelBox], ctxBox && ['context', ctxBox]].filter(Boolean)
    tipLayer.push(tipAt(parts[0][1], xpTip, 'up', parts.map((p) => p[0]), parts.slice(1).map((p) => p[1]), Object.fromEntries(parts), xpShort, { context: 'low' }))
  }
  alt.push(ctx ? `context ${pct}% used, level ${view.level || 0}` : 'context unknown')
  if (helpers0.length) alt.push(`${helpers0.length} helpers at work`)

  // ---------- hearts (halves, 5% each) ----------
  let hrow = ''
  const low = dead || (!f.unknown && !f.ultra && !f.poison && !f.stale && !f.refilled && HALVES(f.left) <= lowH) // at Low hearts or less; the empty row shakes on the death screen
  let kind = 'red', halves = HALVES(f.left)
  // (Ultra is the game's Absorption I, a golden apple's: the red row full and two gold
  // hearts, still, in a row of their own above it, from the left, as Gui.renderHearts draws absorbing hearts)
  const goldHalves = f.ultra && !dead ? 4 : 0
  if (f.ultra) halves = 20
  // (the credits' hearts turn black, the game's Wither, once the spend limit's red bar is at 0)
  else if (f.poison) { kind = spendOut ? 'withered' : 'poison'; halves = Math.max(0, Math.min(10, f.poison)) * 2 } else if (f.stale) kind = 'frozen' // a stale reading: the game's frozen hearts
  else if (f.refilled) halves = 20
  if (f.unknown) halves = 0
  if (dead) { halves = 0; kind = 'red' } // dead means no hearts, as in the game, also when the week is what ran out
  // (poisoned hearts flash in Poison I's steady beat, a loss every 25 ticks, each
  // with the hit's 1 s flash; the hearts stay. So a fall of the credits brings no flash of its own)
  // (withered hearts the same way in Wither I's beat, a loss every 40 ticks: the page's "half a heart every 2 s, each
  // with its flash", minecraft.wiki Wither)
  const beat = (kind === 'poison' || kind === 'withered') && live
  const hitLive = has(mo.hitAgoMs) && mo.hitAgoMs < 2000 && live && !f.stale && !f.unknown && !f.refilled && !beat
  // (health up within a second of a hit flashes the boxes again, 10 ticks: Gui.renderPlayerHealth)
  const healLive = live && hitLive && has(mo.refillAgoMs) && mo.refillAgoMs < 500 && mo.hitAgoMs > mo.refillAgoMs && mo.hitAgoMs - mo.refillAgoMs < 1000
  const lostKind = kind === 'poison' ? 'poisonWhite' : kind === 'withered' ? 'witheredWhite' : 'white' // the game blinks a heart in its own kind: poisoned hearts flash their pale poisoned form
  // (at Low hearts every heart drops 0 or 1 px, a new pick every tick: the game's own picks, its Random
  // seeded with the tick x 312871, over a 1 s loop of 20 ticks locked to the clock; Gentle: half speed)
  const shakeOn = mv('shakeHearts') && low
  // (Regeneration's wave, while its icon shows (REGEN_S after a refill): one heart a tick 2 px up, left
  // to right, again every 25 ticks (tick % (20 health + 5)); locked to the clock, over when Regeneration ends)
  const regenLeft = live && kind === 'red' && has(mo.refillAgoMs) && mo.refillAgoMs >= 0 && mo.refillAgoMs < REGEN_S * 1000 && !f.ultra ? REGEN_S - mo.refillAgoMs / 1000 : 0
  const picks = shakeOn ? heartPicks() : null
  // (the heal's flash: the hit's (blinkEnd = hit + 20) until the heal, then the heal's (blinkEnd = heal + 10), lit while
  // floor((blinkEnd - tick) / 3) is odd; each heart's white box, as the hit's flash)
  let heal = ''
  if (healLive) {
    const H0 = Math.round((mo.hitAgoMs - mo.refillAgoMs) / 50)
    const on = Array.from({ length: H0 + 10 }, (_, k) => { const end = k < H0 ? 20 : H0 + 10; return Math.floor((end - k) / 3) % 2 === 1 ? 1 : 0 })
    const n = keyOnce(css, `${P}-hl${H0}`, on.map((o, k) => `${(k * 100 / on.length).toFixed(3)}%{opacity:${o}}`).join('') + '100%{opacity:0}')
    heal = `animation-name:${n};animation-duration:${(on.length / 20).toFixed(2)}s;animation-delay:-${(mo.hitAgoMs / 1000).toFixed(2)}s`
  }
  // (the beat: every box white together, between the boxes and the hearts; poisoned hearts neither shake nor wave here)
  let boxes = '', fills = ''
  for (let i = 0; i < 10; i++) {
    const x = L.hx + i * 8, y = L.heartY
    let h = K.use(hearts.box, x, y)
    if (beat) { boxes += h; h = '' }
    if (heal) h += `<g class="${P}-heal" style="${heal}">${K.use(hearts.boxWhite, x, y)}</g>`
    else if (hitLive) h += `<g class="${P}-blink" style="${once(mo.hitAgoMs)}">${K.use(hearts.boxWhite, x, y)}</g>`
    const v = halves - i * 2
    // the lost part flashes under the hearts that are left, as the game draws it (the blinking heart first, then the current one)
    if (hitLive && (v === 0 || v === 1) && i === Math.floor(halves / 2)) h += `<g class="${P}-blink" style="${once(mo.hitAgoMs)}">${K.use(hearts[lostKind], x, y)}</g>`
    if (v >= 2) h += K.use(hearts[kind], x, y)
    else if (v === 1) h += K.use(hearts[kind + 'Half'], x, y)
    let cls = '', st = ''
    if (shakeOn) { const n = keyOnce(css, `${P}-hk${picks[i].join('')}`, picks[i].map((p, j) => `${j * 5}%{transform:translateY(${p}px)}`).join('')); cls = `${P}-shk`; st = `animation-name:${n};${loop(slow, 0)}` }
    if (regenLeft > 0) {
      const dur = 1.25 * slow, ph = (((now / 1000) - i * 0.05 * slow) % dur + dur) % dur
      cls = `${P}-wave`; st = `animation-duration:${dur}s;animation-delay:-${ph.toFixed(2)}s;animation-iteration-count:${((ph + regenLeft) / dur).toFixed(3)}`
    } else if (goldAgo !== null && kind === 'red') {
      // (Regeneration II's wave from the eat's end for 5 s, the same wave locked to the clock: heart i is up at the
      // ticks where tick % 25 is i; its first up-tick in that span starts it, so a picture drawn before the eat is done
      // carries it too)
      const dur = 1.25 * slow, end = goldIn + GOLD_REGEN_MS / 1000
      const up = ((-((now / 1000) - i * 0.05 * slow)) % dur + dur) % dur, r = (((up - goldIn) % dur) + dur) % dur
      const D = goldIn + (r > dur - 1e-6 ? 0 : r)
      if (D < end) { cls = `${P}-wave`; st = `animation-duration:${dur}s;animation-delay:${D.toFixed(3)}s;animation-iteration-count:${((end - D) / dur).toFixed(3)}` }
    }
    if (beat) fills += h
    else hrow += cls ? `<g class="${cls}" style="${st}">${h}</g>` : h
  }
  if (beat) hrow += boxes + `<g class="${P}-${kind === 'withered' ? 'wbeat' : 'pbeat'}" style="${loop((kind === 'withered' ? 2 : 1.25) * slow, 0)}">${Array.from({ length: 10 }, (_, i) => K.use(hearts.boxWhite, L.hx + i * 8, L.heartY)).join('')}</g>` + fills
  // the gold row: its boxes and its hearts, still (absorbing hearts never flash nor wave: they are not health)
  let goldRow = ''
  for (let i = 0; i < goldHalves / 2; i++) { const x = L.hx + i * 8, y = L.heartY - 10; goldRow += K.use(hearts.box, x, y) + K.use(goldHalves - i * 2 >= 2 ? hearts.gold : hearts.goldHalf, x, y) }
  // (in the golden apple's moment they come when the eat is done, both at once, as Absorption gives them)
  hrow += goldIn > 0 && goldRow ? `<g class="${P}-ae" style="animation-delay:${goldIn.toFixed(2)}s">${goldRow}</g>` : goldRow
  if (sh('hearts')) body += hrow
  const dayShown = sh('hearts') && f.day && !f.ultra && f.day !== 'out' && !dead
  if (dayShown) body += dayIcon(f.day, L.hx - 11, L.heartY)
  const dayWord = { sun: 'Day icon: sun, plenty of time', late: 'Day icon: late sun', moon: 'Day icon: moon, near the end', out: 'Day icon: used up' }[f.day]
  const fiveTip = f.unknown ? [{ t: 'Session (5 hours)', color: K.C.white }, { t: 'No reading from the app yet' }]
    : f.ultra ? [{ t: 'Session (5 hours)', color: K.C.gold }, { t: 'No 5-hour limit on this plan' }]
      : f.poison && kind === 'withered' ? [{ t: 'Session (5 hours)', color: K.C.white }, { t: `Used up, back at ${f.resetLabel || '?'}` }, { t: 'Wither: the spend limit is reached', color: K.C.gray }]
      : f.poison ? [{ t: 'Session (5 hours)', color: K.C.white }, { t: `Used up, back at ${f.resetLabel || '?'}` }, { t: `Credits paying: ${f.poison} hearts` + (view.extra ? `, ${view.extra.dollars} left` : ''), color: K.C.green }]
        : [{ t: 'Session (5 hours)', color: K.C.white }, { t: `${f.stale ? '~' : ''}${clamp(f.left)}% left, ` + (f.refilled ? 'just refilled' : `resets ${f.resetLabel || '?'}`) }]
  if (f.stale) fiveTip.push({ t: ageWords(f.ageMin) ? `Frozen: read ${ageWords(f.ageMin)}` : 'Frozen: last known reading', color: K.C.gray, keep: true })
  if (dayWord && dayShown) fiveTip.push({ t: dayWord, color: K.C.gray, opt: true })
  fiveTip.push({ t: 'From usage limits', color: K.C.darkGray })
  // the figures beside the rows (Numbers: On), worked out here so pointing at a figure shows its row's tooltip
  const sT = f.unknown ? '?' : `${f.stale ? '~' : ''}${clamp(f.left)}%`, sx = L.hx - (dayShown ? 13 : 2)
  const sFig = figsOn && !f.ultra && !f.poison && figOn('session') // gold and poisoned hearts carry no figure
  const wk = view.week
  const wkT = wk ? `${wk.stale ? '~' : ''}${clamp(wk.left)}%` : '?', wFig = figsOn && figOn('week')
  if (sh('hearts')) {
    const x0 = Math.max(0, Math.min(L.hx - (dayShown ? 11 : 0), sFig ? sx - K.textWidth(sT) - 2 : Infinity))
    zone('hearts', x0, L.heartY, L.hx + 81 - x0, 9)
    tipLayer.push(tipAt([x0, L.heartY, L.hx + 81 - x0, 9], fiveTip, 'up', ['hearts']))
  }
  alt.push(f.unknown ? 'session unknown' : f.ultra ? 'session: no limit' : f.poison ? (kind === 'withered' ? 'session used up, withered: the spend limit is reached' : 'session used up, credits paying') : `session ${f.stale ? '~' : ''}${clamp(f.left)}% left`)

  // ---------- food (right-aligned, drawn right to left; hops the game's way, faster as the week runs low) ----------
  const fh = wk ? HALVES(wk.left) : 0
  const starving = !!(wk && !wk.stale && clamp(wk.left) <= 10) // the Hunger effect: the game's green food
  const fFull = starving ? food.hunger : food.full, fHalf = starving ? food.hungerHalf : food.half, fBox = starving ? food.hungerBox : food.box
  // (the game's hop. Saturation is never drawn and the band has none (0), so the food always hops: every
  // (3 x food + 1) ticks each shank moves -1, 0 or +1 px for that one tick (Gui.renderFood), the game's own picks;
  // every 3.05 s at a full bar, faster as the week runs low, every tick at 0. Four hops a loop, locked to the clock.
  // The band's own flash when the week goes up is gone: the game's food just fills)
  const hop = mv('jitterFood') && wk && !wk.stale
  const hopT = (3 * fh + 1) * 0.05 * slow, hopPicks = hop ? foodPicks(fh, low) : null
  let frow = ''
  for (let i = 0; i < 10; i++) {
    const x = L.hx + 182 - 9 - i * 8, y = L.heartY
    let h = K.use(fBox, x, y)
    const v = fh - i * 2
    if (v >= 2) h += K.use(wk?.stale ? food.stale : fFull, x, y)
    else if (v === 1) h += K.use(wk?.stale ? food.staleHalf : fHalf, x, y)
    const pk = hop ? hopPicks[i] : null
    if (pk && pk.some((p) => p !== 0)) {
      // hop k at k/4 of the loop, for one tick (1/(4 x (3 x food + 1)) of it)
      // (at an empty bar it hops every tick: no rest between the hops)
      const one = 100 / (4 * (3 * fh + 1)), stops = pk.map((p, k) => `${(k * 25).toFixed(3)}%{transform:translateY(${p}px)}` + (fh ? `${(k * 25 + one).toFixed(3)}%{transform:translateY(0)}` : '')).join('')
      const n = keyOnce(css, `${P}-fh${fh}x${pk.map((p) => p + 1).join('')}`, stops)
      frow += `<g class="${P}-hop" style="animation-name:${n};${loop(4 * hopT, 0)}">${h}</g>`
    } else frow += h
  }
  if (sh('food')) body += frow
  const wkTip = wk ? [{ t: 'Week', color: K.C.white }, { t: `${wk.stale ? '~' : ''}${clamp(wk.left)}% left, resets ${wk.resetLabel || '?'}` }].concat(wk.stale ? [{ t: ageWords(wk.ageMin) ? `Greyed: read ${ageWords(wk.ageMin)}` : 'Greyed: last known reading', color: K.C.gray, keep: true }] : []) : [{ t: 'Week', color: K.C.white }, { t: 'No reading from the app yet' }]
  // the Fable week while another model is in use: one grey line here, the first to go when the band is short
  if (fableAny && fableAny.other) wkTip.push({ t: fableAny.stale ? `Fable week: ~${clamp(fableAny.left)}% left, ${fableAge}` : fableLine, color: K.C.gray, opt: true })
  wkTip.push({ t: 'From usage limits', color: K.C.darkGray })
  if (sh('food')) {
    const w0 = 81 + (wFig ? K.textWidth(wkT) + 5 : 0)
    zone('food', L.hx + 101, L.heartY, w0, 9)
    tipLayer.push(tipAt([L.hx + 101, L.heartY, w0, 9], wkTip, 'up', ['food']))
  }
  alt.push(wk ? `week ${wk.stale ? '~' : ''}${clamp(wk.left)}% left` : 'week unknown')

  // ---------- figures: the plain numbers beside the rows, readable without hovering ----------
  if (figsOn) {
    // the session and week figures sit on the game's text background (black at 50%, 2 px each side) with their normal
    // shadow, so a 3 never reads as an 8 on a bright sky; the green context figure keeps the level's black outline
    const fig = (t, x, y, color, align, maxR) => {
      const w = K.textWidth(t), l = align === 'right' ? x - w : align === 'center' ? x - Math.floor(w / 2) : x
      if (color === K.C.xp) return figMark(l - 1, y - 1, w + 2, 10, K.text(t, x, y, { defs: d, color, align, outline: '#000' }), [t])
      const rw = Math.min(w + 4, (maxR ?? Infinity) - (l - 2))
      return figMark(l - 2, y - 1, rw, 10, `<rect x="${l - 2}" y="${y - 1}" width="${rw}" height="10" fill="#000" fill-opacity=".5"/>` + K.text(t, x, y, { defs: d, color, align }), [t])
    }
    // gold hearts and poisoned hearts carry no figure: the hearts and their tooltip say it (poison: the credits paying)
    if (sFig) body += fig(sT, sx, L.heartY + 1, f.stale || f.unknown ? K.C.gray : K.C.white, 'right', dayShown ? L.hx - 12 : L.hx)
    if (wFig) body += fig(wkT, L.hx + 184, L.heartY + 1, wk && !wk.stale ? K.C.white : K.C.gray, 'left')
    // context (worked out with the experience bar, whose tooltip it shares)
    if (ctxFig) body += fig(ctxFig.t, ctxFig.x, L.hy + 7, ctx ? K.C.xp : K.C.gray, ctxFig.align)
  }

  // ---------- air bubbles (prompt cache; each pops at its own time, even with motion off) ----------
  const cache = view.cache || {}
  const elapsed = has(cache.endedAt) ? (now - cache.endedAt) / 1000 : null
  const warm = !view.working && elapsed != null && elapsed < cache.ttlS
  // (the game's air. When a turn ends the row fills as air comes back out of water, 4 a tick (3.75 s,
  // bubble by bubble from the right, the popping picture for a tick where the game's sum gives one); then each bubble
  // goes at its tenth of the cache time, the popping picture for its last 2 ticks, and stays as an empty bubble. Cold,
  // the ten empty bubbles stay (the game's drowning row). Their wobble is left out: its rule is not confirmed)
  const cold = !view.working && elapsed != null && elapsed >= cache.ttlS
  let bubBox = null // where the bubbles are drawn: the death screen's lines keep clear of them
  if ((warm || cold) && sh('bubbles')) { // on the death screen too: a readout stays under the red veil
    bubBox = { x: L.hx + 101, y: L.bubbleY, w: 81, h: 9 }
    let brow = ''
    const empty = K.bubbleEmptyDef(d), popDef = K.tex('air.bursting') ? K.bubblePopDef(d) : null
    // a picture shown over [a, b) s after the turn's end (b Infinity: from a on), drawn only while it still matters
    const win = (href, x, a, b) => {
      if (b <= elapsed) return ''
      const s = Math.max(0, a - elapsed), u = K.use(href, x, L.bubbleY)
      if (b === Infinity) return s ? `<g class="${P}-ae" style="animation-delay:${s.toFixed(2)}s">${u}</g>` : u
      return `<g class="${P}-aw" style="animation-delay:${s.toFixed(2)}s;animation-duration:${(b - Math.max(a, elapsed)).toFixed(2)}s">${u}</g>`
    }
    // (all ten empty, the game's drowning row, the cold cache: the empties wobble the game's way,
    // wobblePicks, a step a tick over its 1 s loop locked to the clock, as the hearts' shake; drawn in a picture drawn cold:
    // the band is drawn again the moment the cache goes cold, sites/band.tsx cacheColdAt. Still: none)
    const wob = cold && live ? wobblePicks(fh, low) : null
    for (let i = 0; i < 10; i++) {
      const x = L.hx + 182 - 9 - i * 8
      const full = Math.ceil((30 * i + 3) / 4) * 0.05, popR = (30 * i + 2) % 4 === 0 ? full - 0.05 : full
      const gone = cache.ttlS * (10 - i) / 10, popC = Math.max(full, gone - (popDef ? 0.1 : 0))
      let one = win(empty, x, -1e9, popR) + (popDef && popR < full ? win(popDef, x, popR, full) : '') + win(bub, x, full, popC) + (popDef ? win(popDef, x, popC, gone) : '') + win(empty, x, gone, Infinity)
      if (wob && wob[i].some((p) => p)) {
        const n = keyOnce(css, `${P}-wb${wob[i].join('')}`, wob[i].map((p, j) => `${j * 5}%{transform:translateY(${p}px)}`).join(''))
        one = `<g class="${P}-wob" style="animation-name:${n};${loop(slow, 0)}">${one}</g>`
      }
      brow += one
    }
    // (the same for New Year's standing lines, from when the first begins until the last ends; a class the
    // system's reduced motion leaves alone, so no figure ever lies under a line)
    const nyRow = nyLines.length && Math.abs(L.actionY - L.bubbleY) < 10 ? [nyLines[0].from / 1000, nyLines[nyLines.length - 1].to / 1000] : null
    if (nyRow && !live) brow = ''
    else if (nyRow) {
      brow = `<g class="${P}-ae" style="opacity:1;animation:${P}-nyb ${(nyRow[1] - nyRow[0]).toFixed(2)}s steps(1,end) ${nyRow[0].toFixed(2)}s forwards">${brow}</g>`
      css.push(`@keyframes ${P}-nyb{0%{opacity:0}100%{opacity:1}}`)
    }
    if (/-a[we]"/.test(brow)) css.push(AW_CSS(P))
    // a line on the bubble row (Compact has no row of its own for it): the bubbles step aside while it shows, as no
    // two things share those pixels, and come back when it is gone (Still keeps the line until the next picture: they wait too)
    if (lineOn && news && L.actionY >= 0) lineRows.push([L.actionY, news.agoMs, 3000])
    const onRow = lineRows.filter(([y]) => Math.abs(y - L.bubbleY) < 10)
    if (onRow.length) {
      const left = Math.max(...onRow.map(([, a, dur]) => dur - a))
      brow = `<g class="${P}-under" style="animation-duration:${(left / 1000).toFixed(2)}s">${brow}</g>`
      css.push(`.${P}-under{opacity:0;animation:${P}-under 3s steps(1,end) both}@keyframes ${P}-under{0%{opacity:0}100%{opacity:1}}`)
    }
    body += brow
    const leftS = Math.max(0, Math.round(cache.ttlS - elapsed))
    const ct = [{ t: 'Prompt cache', color: K.C.white }, { t: warm ? `Warm, about ${Math.max(1, Math.ceil(leftS / 60))} min left (estimate)` : 'Cold (estimate)' }]
    if (has(cache.hit)) ct.push({ t: `Last turn: ${cache.hit}% from cache` })
    ct.push({ t: 'From the last reply', color: K.C.darkGray })
    zone('bubbles', L.hx + 101, L.bubbleY, 81, 9)
    tipLayer.push(tipAt([L.hx + 101, L.bubbleY, 81, 9], ct, 'up', ['bubbles']))
    alt.push(warm ? 'cache warm' : 'cache cold')
  }

  // ---------- action bar: event lines only, 3 s, then fade ----------
  if (lineOn && news && L.actionY >= 0) {
    body += `<g class="${P}-news" style="${once(news.agoMs)}">${backing(news.text, L.actionY)}${K.text(news.text, Math.floor(W / 2), L.actionY, { defs: d, align: 'center' })}</g>`
    css.push(`.${P}-news{animation:${P}-news 3s linear both}@keyframes ${P}-news{0%,66%{opacity:1}100%{opacity:0}}`)
    alt.push(news.text)
  }

  // (New Year's last minute, counted each second, then its greeting: look/newyear.js)
  for (const s of nyLines) {
    const g = standingLine(d, s, Math.floor(W / 2), L.actionY, { T: nyT, now, live, plain: !motionAnyway(opts), backing: (t) => backing(t, L.actionY) })
    // (each only in its own span of time, so a picture that holds both shows one after the other)
    body += live || front ? `<g class="${P}-aw" style="animation-delay:${(s.from / 1000).toFixed(2)}s;animation-duration:${((s.to - s.from) / 1000).toFixed(2)}s">${g}</g>` : g
    if ((live || front) && !css.includes(AW_CSS(P))) css.push(AW_CSS(P))
    if (s.from <= 0) alt.push(s.kind === 'count' ? `New Year in ${Math.ceil((nyT - now) / 1000)} s` : HAPPY)
  }
  // (the title's words, for a screen reader: it is drawn in front of the chat, not here)
  const nyTitle = front && nyLines.length && nyLines[0].from > 0 ? titleAt(nyT, now) : null
  if (nyTitle) alt.push(nyTitle.fade ? HAPPY : `New Year in ${nyTitle.text} s`)

  // ---------- git readout, right of the hotbar: branch, pull request, counts (one row, on the ground under the terrain) ----------
  // The pull request sits inline after the branch (the terminal's order) while the world shows the terrain: the terrain
  // rises from the grass line above, the readout runs on the dirt below, so the two never share a spot.
  if (RO) {
    const draw = (segs, x, y) => { let s = ''; for (const sg of segs) { if (sg.t !== ' ') s += K.text(sg.t, x, y, { defs: d, color: sg.color }); x += K.textWidth(sg.t) + 1 } return s }
    const gy = L.hy + 7, gx = L.hx + 186 + ctxRight
    // (with the band looks that take the box away, the readout sits on a dark backing, as the held
    // name's (.72; .8 here, so its red reads on the app's light row too: 4.6 : 1), 2 px each side as the figures' plates)
    const plated = clearLook && clearLook !== 'box', wOf = (segs) => segs.reduce((n, sg) => n + K.textWidth(sg.t) + 1, -1)
    const plate = (segs, y) => { const w = wOf(segs); return plated && w > 0 ? `<rect x="${gx - 2}" y="${y - 1}" width="${w + 4}" height="10" fill="#000" fill-opacity=".8"/>` : '' }
    // (each row a figure: the death screen's lines keep clear of it)
    const row = (segs, y) => { const w = wOf(segs); return w > 0 ? figMark(gx - 2, y - 1, w + 4, 10, plate(segs, y) + draw(segs, gx, y), segs.map((sg) => sg.t).filter((t) => t !== ' ')) : '' }
    body += row(RO.line, gy)
    if (RO.above.length) body += row(RO.above, L.heartY + 1)
    const g = view.git, tc = RO.tc
    const treeWord = { clean: 'Clean: nothing to commit', changes: 'Changes not committed', untracked: 'New files not tracked', conflict: 'Merge conflict' }[g.tree]
    // added and removed are lines in tracked files only; the new files are a count of files, said on a line of their own
    // (a short band drops the tree's words first: the branch's colour says it too)
    const fresh = newFilesLine(g)
    const nums = has(g.added) ? `+${g.added || 0} -${g.removed || 0}` : ''
    const bl = [{ t: `Branch ${g.branch || '?'}`, color: tc }].concat(nums ? [{ t: `${nums} in tracked files`, keep: true }] : []).concat(fresh ? [fresh] : []).concat(treeWord ? [{ t: treeWord, opt: true }] : []).concat([{ t: 'From git', color: K.C.darkGray }])
    const brW = RO.pr && !RO.above.length ? Math.max(0, RO.prX - 5) : RO.lineW
    const gBox = brW > 0 ? [gx - 2, gy - 2, brW + 4, 11] : null
    if (gBox) zone('git', ...gBox)
    tipLayer.push(tipAt(gBox || [gx - 2, gy - 2, 1, 11], bl, 'low', gBox ? ['git'] : [], [], gBox ? { git: gBox } : {}))
    if (RO.pr) {
      const pw = K.textWidth(RO.prText) + 4, pBox = [RO.above.length ? gx - 2 : gx - 2 + RO.prX, RO.above.length ? L.heartY - 1 : gy - 2, pw, 11]
      zone('pr', ...pBox)
      tipLayer.push(tipAt(pBox, prTip(RO.pr), 'low', ['pr'], [], { pr: pBox }))
    }
    alt.push(`git ${g.branch || ''}${nums ? ' ' + nums : ''}${treeWord ? ', ' + treeWord.toLowerCase() : ''}${RO.pr ? ', pull request ' + RO.pr.n : ''}`)
  }

  // ---------- boss bars: a spend limit (red), the Fable weekly allowance (the Ender Dragon's pink, its plain progress
  // overlay with no notches, as the game's dragon bar (BossBarColor.PINK, BossBarOverlay.PROGRESS); grey while another model
  // is in use) ----------
  // No words over a bar (but the holidays' count): the bar, its notches and its colour only, at the top of the band; the tooltip
  // carries every word. Stacked 8 px apart (5 px bar, 3 px gap); the band grew 8 px for each, so the rows under them keep
  // their places. On the death screen too: its lines move down under the bars.
  bosses.forEach((bb, k) => {
    const holiday = bb.kind === 'newyear', bx = L.hx, by = 2 + k * BOSS_PITCH + (holiday ? BOSS_NAME : 0)
    const spend = bb.kind === 'spend', lf = clamp(bb.left), grey = !spend && (bb.other || bb.stale) // an old reading is the game's grey bar, never current
    const pf = Math.round(180 * lf / 100)
    // (our own colours without a pack: the dragon's from the game's pink bar picture, its three rows and its ground)
    if (holiday) body += K.text(bb.text, bx + 91, by - BOSS_NAME, { defs: d, align: 'center' })
    const [c1, c2, c3, bg] = holiday && bb.done ? ['#F5F27A', '#E6E32E', '#A8A512', '#4A4310'] : spend || holiday ? ['#FF8A8A', '#E83030', '#A81414', '#4A1010'] : grey ? ['#F0F0F0', '#C8C8C8', '#8E8E8E', '#3A3A3A'] : ['#EC00B8', '#B90090', '#8C006D', '#490039']
    const bc = holiday ? (bb.done ? 'yellow' : 'red') : spend ? 'red' : grey ? 'white' : 'pink', notched = spend
    if (K.tex(`boss.${bc}Background`) && K.tex(`boss.${bc}Progress`)) {
      const pw = Math.round(182 * lf / 100), n1 = notched && K.tex('boss.notched10Background') ? K.use(K.texDef(d, 'boss.notched10Background'), bx, by) : ''
      body += K.use(K.texDef(d, `boss.${bc}Background`), bx, by) + n1 + K.piece(K.texDef(d, `boss.${bc}Progress`), bx, by, pw, 5, 0, 0) + (notched && K.tex('boss.notched10Progress') ? K.piece(K.texDef(d, 'boss.notched10Progress'), bx, by, pw, 5, 0, 0) : '')
    } else body += `<rect x="${bx}" y="${by}" width="182" height="5" fill="#000"/><rect x="${bx + 1}" y="${by + 1}" width="180" height="3" fill="${bg}"/>` +
      `<rect x="${bx + 1}" y="${by + 1}" width="${pf}" height="1" fill="${c1}"/><rect x="${bx + 1}" y="${by + 2}" width="${pf}" height="1" fill="${c2}"/><rect x="${bx + 1}" y="${by + 3}" width="${pf}" height="1" fill="${c3}"/>` + (notched ? notches(by, '#000', 0.5) : '')
    const tip = holiday ? [{ t: 'New Year', color: K.C.yellow }, { t: bb.text }, { t: 'Special days', color: K.C.darkGray }] : spend ? [{ t: 'Spend limit', color: K.C.red }, { t: `${lf}% left, ` + (bb.resetLabel ? `resets ${bb.resetLabel}` : 'no reset date reported') }, { t: 'From usage limits', color: K.C.darkGray }]
      : [{ t: 'Fable week', color: grey ? K.C.gray : K.C.lightPurple }, { t: `${bb.stale ? '~' : ''}${lf}% left, resets ${bb.resetLabel || '?'}` }]
        .concat(bb.stale ? [{ t: `Greyed: ${fableAge}`, color: K.C.gray, keep: true }] : []).concat(bb.other ? [{ t: 'Another model is in use now', color: K.C.gray, opt: true }] : []).concat([{ t: 'From usage limits', color: K.C.darkGray }])
    const zid = k ? 'boss:' + k : 'boss'
    zone(zid, bx, by - 1, 182, 7)
    tipLayer.push(tipAt([bx, by - 1, 182, 7], tip, 'up', [zid]))
    alt.push(holiday ? bb.text : spend ? `spend limit ${lf}% left` : `Fable week ${bb.stale ? 'about ' : ''}${lf}% left${bb.stale ? ', ' + fableAge : ''}`)
  })
  const bossTop = boss ? boss * BOSS_PITCH + bossMore + 1 : 0 // the first row clear of the bars and their gap

  // ---------- status effects, top right, in the game's effect frames: the permission modes, and what the readings say ----------
  // Drawn right to left by importance; the ones that do not fit beside the HUD are left out (the hearts, food and plates say it too).
  const modes = Array.isArray(view.modes) ? view.modes : []
  const effects = []
  const src = (t) => ({ t, color: K.C.darkGray })
  if ((paying || f.poison) && !spendOut) effects.push({ fx: 'poison', tip: [{ t: 'Poison', color: K.C.white }, { t: 'Extra credits are paying' + (view.extra && has(view.extra.dollars) ? `: ${view.extra.dollars} left` : '') }, { t: f.resetLabel ? `Until ${f.resetLabel}, when the session is back` : 'Until the session is back' }, src('From usage limits')], alt: 'Poison: credits paying' })
  if (starving) effects.push({ fx: 'hunger', tip: [{ t: 'Hunger', color: K.C.white }, { t: `The week is nearly used up` }, { t: wk.resetLabel ? `Until it resets ${wk.resetLabel}` : 'Until the week resets' }, src('From usage limits')], alt: 'Hunger: the week is nearly used up' })
  if (modes.includes('plan')) effects.push({ icon: 'map', tip: [{ t: 'Plan mode', color: K.C.white }, { t: 'Claude plans; files stay as they are' }, src('From the session mode')], alt: 'Plan mode on' })
  // (Auto-accept is the game's Haste, its own effect icon where an item stood; fast mode is
  // Speed; an effort of high or more is Night Vision, the icon only)
  if (modes.includes('auto')) effects.push({ fx: 'haste', tip: [{ t: 'Haste', color: K.C.white }, { t: 'Auto-accept: edits go in without asking' }, src('From the session mode')], alt: 'Haste: auto-accept on' })
  if (opts.fast) effects.push({ fx: 'speed', tip: [{ t: 'Speed', color: K.C.white }, { t: 'Fast mode is on' }, src('From the settings')], alt: 'Speed: fast mode on' })
  const eff = view.model && typeof view.model.effort === 'string' ? view.model.effort : ''
  if (!opts._noNightVision && nightVisionIn(view)) effects.push({ fx: 'nightVision', minor: true, tip: [{ t: 'Night Vision', color: K.C.white }, { t: `Effort: ${eff}` }, src(view.model.effortGuess ? 'From the settings (a guess)' : 'From the session')], alt: `Night Vision: effort ${eff}` })
  const regenAgo = has(mo.refillAgoMs) && mo.refillAgoMs >= 0 && mo.refillAgoMs < REGEN_S * 1000 && !f.ultra ? mo.refillAgoMs : null
  if (regenAgo !== null) effects.push({ fx: 'regeneration', minor: true, end: regenAgo, tip: [{ t: 'Regeneration', color: K.C.white }, { t: 'The session just refilled' }, { t: `For ${REGEN_S} s` }, src('From usage limits')], alt: 'Regeneration: the session refilled' })
  if (f.ultra) effects.push({ fx: 'absorption', minor: true, ...(goldIn > 0 ? { from: goldIn } : {}), tip: [{ t: 'Absorption', color: K.C.white }, { t: 'No 5-hour limit on this plan' }, src('From usage limits')], alt: 'Absorption: no 5-hour limit' })
  // (the golden apple's Regeneration II, from the eat's end for 5 s, left of Absorption as the card has it)
  if (goldAgo !== null) effects.push({ fx: 'regeneration', minor: true, gold: true, tip: [{ t: 'Regeneration II', color: K.C.white }, { t: 'A golden apple: no 5-hour limit now' }, { t: 'For 5 s' }, src('From usage limits')], alt: 'Regeneration II: a golden apple, the 5-hour limit is gone' })
  const mk = view.mark
  if (mk && ['rare', 'epic', 'legendary'].includes(mk.tier)) effects.push({ fx: 'luck', minor: true, tip: [{ t: 'Luck', color: K.C.white }, { t: `${mk.name || 'A'} session colour`, color: K.RARITY[mk.tier] }, { t: `${mk.tier[0].toUpperCase() + mk.tier.slice(1)}${has(mk.oneIn) ? `: 1 in ${mk.oneIn}` : ''}` }, src('From the session id')], alt: `Luck: a ${mk.tier} session colour` })
  // (in the golden apple's moment its two effects come first; Night Vision, the first effect the band holds back,
  // waits at the end of the row, so a Compact band shows Absorption and Regeneration II, as the card)
  if (goldAgo !== null) { const k = effects.findIndex((e) => e.fx === 'nightVision'); if (k >= 0) effects.push(...effects.splice(k, 1)) }
  const toastOn = compact ? null : toastAll // Compact has no room for the frame: its event is the action line
  const fy = toastOn ? 34 : 1
  const weekFigW = figsOn && figOn('week') ? K.textWidth(wk ? `${wk.stale ? '~' : ''}${clamp(wk.left)}%` : '?') + 4 : 2
  const plateEnd = 2 + (view.cfgError ? K.textWidth('Config error') + 9 : 0) + (view.demo ? K.textWidth('DEMO') + 9 : 0)
  // room: right of the HUD and its week figure; a full band at 2x with nothing over the top row can use the whole top
  const fxMin = !compact && scale === 2 && !boss && !toastOn ? plateEnd + 2 : L.hx + 182 + weekFigW + 1
  const fit = sh('effects') ? effects.filter((e, i) => i < Math.max(0, Math.floor((W - 25 - fxMin) / 25) + 1)) : []
  const cutN = Math.min(fit.length, opts._fxCut || 0), fxShown = fit.slice(0, fit.length - cutN), fxCutNames = fit.slice(fit.length - cutN).map((e) => e.fx || e.icon)
  fxShown.forEach((e, fxN) => {
    const x = W - 25 - fxN * 25, y = fy
    let icon = e.fx ? K.use(K.effectIcon(d, e.fx), x + 3, y + 3) : K.use(K.item(d, e.icon), x + 4, y + 4)
    // (an effect in its last 10 s, the game's way (Gui.renderEffects): the icon, not its frame, at
    // clamp(n / 100, 0, .5) + cos(n x pi / 5) x clamp((10 - n / 20) / 10 x .25, 0, .25), n its ticks left, a step a tick)
    if (has(e.end) && live) {
      const k0 = Math.floor(e.end / 50), n0 = REGEN_S * 20 - k0
      if (n0 > 0) {
        const a = (n) => n > 200 ? 1 : Math.max(0, Math.min(1, Math.min(0.5, n / 100) + Math.cos((n * Math.PI) / 5) * Math.min(0.25, Math.max(0, ((10 - Math.floor(n / 20)) / 10) * 0.25))))
        const nm = keyOnce(css, `${P}-fx${n0}`, Array.from({ length: n0 }, (_, j) => `${(j * 100 / n0).toFixed(2)}%{opacity:${+a(n0 - j).toFixed(3)}}`).join('') + '100%{opacity:0}')
        icon = `<g class="${P}-fxic" style="animation-name:${nm};animation-duration:${(n0 / 20).toFixed(2)}s;animation-delay:-${((e.end % 50) / 1000).toFixed(3)}s">${icon}</g>`
      }
    }
    // (the golden apple's Regeneration II: its icon at the game's alpha a tick over its 100 ticks, all inside its last
    // 10 s, from the eat's end (goldIn s from now, or that long ago))
    if (e.gold && live) {
      const k0 = goldIn < 0 ? Math.floor(-goldIn * 20) : 0, n0 = Math.max(1, GOLD_REGEN_MS / 50 - k0)
      const a = (n) => Math.max(0, Math.min(1, Math.min(0.5, n / 100) + Math.cos((n * Math.PI) / 5) * Math.min(0.25, Math.max(0, ((10 - Math.floor(n / 20)) / 10) * 0.25))))
      const nm = keyOnce(css, `${P}-fx${n0}`, Array.from({ length: n0 }, (_, j) => `${(j * 100 / n0).toFixed(2)}%{opacity:${+a(n0 - j).toFixed(3)}}`).join('') + '100%{opacity:0}')
      const dl = goldIn < 0 ? -(((-goldIn * 1000) % 50) / 1000) : goldIn
      icon = `<g class="${P}-fxic" style="animation-name:${nm};animation-duration:${(n0 / 20).toFixed(2)}s;animation-delay:${dl.toFixed(3)}s">${icon}</g>`
      const fr = `.${P}-fxic{animation-timing-function:steps(1);animation-fill-mode:both}`
      if (!css.includes(fr)) css.push(fr)
    }
    let g = K.effectFrame(x, y, false, d) + icon
    zone('effect:' + fxN, x, y, 24, 24)
    let t = tipAt([x, y, 24, 24], e.tip, 'up', ['effect:' + fxN])
    // (shown from the eat's end: Absorption on, Regeneration II for its 5 s)
    if (e.gold) { const st = `animation-delay:${goldIn.toFixed(2)}s;animation-duration:${GOLD_REGEN_MS / 1000}s`; g = `<g class="${P}-aw" style="${st}">${g}</g>`; t = `<g class="${P}-aw" style="${st}">${t}</g>` }
    else if (has(e.from)) { const st = `animation-delay:${e.from.toFixed(2)}s`; g = `<g class="${P}-ae" style="${st}">${g}</g>`; t = `<g class="${P}-ae" style="${st}">${t}</g>` }
    else if (goldIn > 0) {
      // (until the eat is done the effects after the moment's two stand where they stood before it, then move along
      // to make room for them, as the game's row does when two effects come)
      const before = fxShown.slice(0, fxN).filter((q) => q.gold || has(q.from)).length
      if (before) {
        const x0 = W - 25 - (fxN - before) * 25, ic0 = e.fx ? K.use(K.effectIcon(d, e.fx), x0 + 3, y + 3) : K.use(K.item(d, e.icon), x0 + 4, y + 4)
        g = `<g class="${P}-aw" style="animation-delay:0s;animation-duration:${goldIn.toFixed(2)}s">${K.effectFrame(x0, y, false, d) + ic0}</g><g class="${P}-ae" style="animation-delay:${goldIn.toFixed(2)}s">${g}</g>`
        t = `<g class="${P}-ae" style="animation-delay:${goldIn.toFixed(2)}s">${t}</g>`
      }
    }
    if (has(e.end)) { // shown for REGEN_S after the refill, then gone, with no redraw needed (the band also redraws then); its icon fades above
      const st = `animation-delay:-${(e.end / 1000).toFixed(2)}s`
      g = `<g class="${P}-fxend" style="${st}">${g}</g>`; t = `<g class="${P}-fxend" style="${st}">${t}</g>`
      css.push(`.${P}-fxend{animation:${P}-fxend ${REGEN_S}s steps(1,end) both}@keyframes ${P}-fxend{0%{opacity:1}100%{opacity:0}}`)
      if (live) css.push(`.${P}-fxic{animation-timing-function:steps(1);animation-fill-mode:both}`)
    }
    body += g
    tipLayer.push(t)
    alt.push(e.alt)
  })

  // ---------- small plates: config error, demo ----------
  let px = 2, plateN = 0
  // 11 tall from y 1, so a 1 px gap stays above the session figure's backing (it starts at heartY, 13 in Compact); under
  // boss bars that would reach them, the plates sit in the row under the bars
  const py = boss && plateEnd > L.hx - 2 ? bossTop + 1 : 1
  const plate = (label, color, tip) => {
    const w = K.textWidth(label) + 6, zid = 'plate:' + plateN++
    const s = `<rect x="${px}" y="${py}" width="${w}" height="11" fill="#000" fill-opacity=".7"/><rect x="${px}" y="${py}" width="${w}" height="1" fill="${color}" fill-opacity=".6"/>` + K.text(label, px + 3, py + 2, { defs: d, color })
    zone(zid, px, py, w, 11)
    tipLayer.push(tipAt([px, py, w, 11], tip, 'low', [zid]))
    px += w + 3
    return s
  }
  if (view.cfgError) { body += plate('Config error', K.C.red, [{ t: 'Config error', color: K.C.red }, { t: 'hungerbar.json could not be read' }, { t: 'Defaults are in use', color: K.C.gray, keep: true }, { t: 'From hungerbar.json', color: K.C.darkGray }]); alt.push('config error, defaults in use') }
  if (view.demo) { body += plate('DEMO', K.C.yellow, [{ t: 'Demo', color: K.C.yellow }, { t: String(view.demo) }, { t: 'Not your real readings', color: K.C.gray, keep: true }, { t: 'From /hb demo', color: K.C.darkGray }]); alt.push('demo readings') }

  // ---------- death screen across the band: the readouts stay under the red veil ----------
  let deathRows = []
  if (deathShown) {
    const gid = d.add('deathg', (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#500000" stop-opacity=".376"/><stop offset="1" stop-color="#803030" stop-opacity=".627"/></linearGradient>`)
    body += `<rect x="0" y="0" width="${W}" height="${H}" fill="url(${gid})"/>`
    // which limit ran out, and when the person can work again: view.respawn from the data layer, else worked out here
    const which = 'session'
    const lbl = 'Respawn: ', tm = (view.respawn && view.respawn.label) || (which === 'session' ? f.resetLabel : view.week && view.week.resetLabel) || '?'
    // (the time left in the white line over Respawn, both limits as the page has
    // it: "Back in 3 h 36 min; the week resets in 2 d 5 h"; the game's three lines stay three; a band too narrow for both
    // keeps the session's)
    const leftAll = deathLeftLine(view, now), leftShort = deathLeftLine(view, now, true)
    const left = leftAll && K.textWidth(leftAll) <= W - 4 ? leftAll : leftShort && K.textWidth(leftShort) <= W - 4 ? leftShort : null
    const why = which === 'both' ? 'The session and the week are used up' : which === 'week' ? 'The week limit is used up' : 'The 5-hour session is used up'
    const cx = Math.floor(W / 2), line = (y) => { const rx = cx - Math.floor(K.textWidth(lbl + tm) / 2); return K.text(lbl, rx, y, { defs: d }) + K.text(tm, rx + K.textWidth(lbl) + 1, y, { defs: d, color: K.C.yellow }) }
    // stacked and centred, as in the game: the title, then the respawn line under it (never side by side)
    // Death screen words: the game's "You Died!", or the plain words (then the reason is the title)
    const plain = opts.deathWords === 'plain', title = plain ? 'Session used up' : 'You Died!'
    // under boss bars the lines move down with the band, clear of the bars. The readouts stay under the veil: where the
    // lines would cross the air bubbles (Compact, Full at 3x), they move under them (over the dimmed hearts and hotbar,
    // as the game's lines sit over the dimmed world); the bubbles are never hidden for them
    const top0 = compact ? 1 + boss * BOSS_PITCH + bossMore : Math.max((scale === 3 ? 2 : 6) + (scale === 3 ? boss : Math.max(0, boss - 1)) * BOSS_PITCH, bossTop)
    const withWhy = !compact && !plain
    // the rows a layout draws: [text, y, text scale]; the respawn line under the title (and the reason, in Full)
    const lay = (top) => [[title, top, 2]].concat(withWhy ? [[why, top + 19, 1], [lbl + tm, top + 29, 1]] : [[lbl + tm, top + (compact ? 19 : 22), 1]])
    const layC = (top) => [[title, top, 2], [left, top + 19, 1], [lbl + tm, top + 29, 1]]
    const crosses = (rows) => !!bubBox && rows.some(([t, y, k]) => { const w = (K.textWidth(t) + 1) * k, x = cx - Math.floor(w / 2); return x < bubBox.x + bubBox.w && bubBox.x < x + w && y < bubBox.y + bubBox.h && bubBox.y < y + 9 * k })
    const fitsIn = (rows) => rows.every(([, y, k]) => y >= 0 && y + 8 * k <= H)
    const tries = (left ? [layC(top0), layC(bubBox ? bubBox.y + bubBox.h + 1 : top0)] : []).concat([lay(top0), lay(bubBox ? bubBox.y + bubBox.h + 1 : top0)])
    const rows = tries.find((r) => fitsIn(r) && !crosses(r)) || lay(top0)
    for (const [t, y, k] of rows) body += k === 2 ? K.text(t, cx, y, { defs: d, align: 'center', scale: 2 }) : t === why || t === left ? K.text(t, cx, y, { defs: d, align: 'center' }) : line(y)
    // (each line's box, its shadow in it: the HUD's figures keep clear of them, keepFigs)
    deathRows = rows.map(([t, y, k]) => { const w = K.textWidth(t, k); return [cx - Math.floor(w / 2), y, w + k, 9 * k] })
    alt.unshift(`You died: ${why.toLowerCase()}.${left && rows.some(([t]) => t === left) ? ` ${left}.` : ''} Respawn: ${tm}.`)
  }

  // (group 4: the totem's activation over the HUD, under the toasts)
  body += totemSvg
  // ---------- toast: one at a time, 6.2 s with its slides (TOAST_MS), top right ----------
  if (toastOn) {
    const [l1, l2, ic, ago] = toastOn
    // (the mod's own notices in the game's plain system toast, no icon)
    body += `<g class="${P}-toast" style="${once(ago)}">${ic === 'system' ? K.systemToast(d, W - 160, 0, l1, l2) : K.toast(d, W - 160, 0, l1, l2, K.item(d, ic))}</g>`
    // (the game's slide, TOAST_MS in all.) Toast slide OFF: it just shows for its time, then is gone
    const tin = (60000 / TOAST_MS).toFixed(3), tout = (100 - 60000 / TOAST_MS).toFixed(3)
    css.push(mv('toastSlide') ? `.${P}-toast{animation:${P}-toast ${TOAST_MS / 1000}s linear both}@keyframes ${P}-toast{0%{transform:translateX(160px);animation-timing-function:${SQUARE}}${tin}%{transform:translateX(0)}${tout}%{transform:translateX(0);animation-timing-function:${SQUARE}}100%{transform:translateX(160px)}}`
      : `.${P}-toast{animation:${P}-toast ${TOAST_MS / 1000}s steps(1,end) both}@keyframes ${P}-toast{0%{opacity:1}100%{opacity:0}}`)
    alt.push(toastLine(l1, l2))
  }

  // ---------- the first-run hint: the game's tutorial toast, in a lane where it covers no reading ----------
  // It lies over the world only: the left zone (Steve, the sign, the home) or, failing that, the right zone's sky when no
  // status effect is there. 160 wide where it fits; narrower, the same toast with shorter words; under 32 px, none.
  let hintBox = null
  const leftEnd = Math.min(L.hx - 3, offhand ? offX - 3 : Infinity, dayShown ? L.hx - 14 : Infinity, sFig ? sx - K.textWidth(sT) - 4 : Infinity)
  if (opts.hint && !deathShown && body.includes(WORLD_MARK)) {
    const titleL = 'Open your inventory', lineL = 'Click the hotbar', titleS = 'Inventory', lineS = 'Click a slot'
    const need = (t, l) => 30 + Math.max(K.textWidth(t), K.textWidth(l)) + 4
    const rightFree = fxShown.length || toastOn ? 0 : W - (L.hx + 186) - 1
    const room = Math.max(leftEnd - 1, rightFree), atLeft = leftEnd - 1 >= rightFree
    const [t1, t2, w] = room >= 160 ? [titleL, lineL, 160] : room >= need(titleS, lineS) ? [titleS, lineS, need(titleS, lineS)] : room >= 28 ? ['', '', 28] : [null, null, 0]
    if (t1 !== null) {
      const tx = atLeft ? 1 : W - w - 1, ty = atLeft ? 1 : 1 + bossTop
      hintBox = { x: tx, y: ty, w, h: 32 }
      body += K.tutorialToast(d, tx, ty, t1, t2, K.mouseIcon(tx + (w === 28 ? 4 : 6), 6 + ty), w)
      alt.push('Open your inventory: click the hotbar')
    }
  }

  // ---------- the world (Far scale), in the spot the ground left for it ----------
  const weekEnd = figsOn && figOn('week') && sh('food') ? L.hx + 184 + K.textWidth(wkT) + 4 : 0
  const plates = px > 2 ? [{ x: 2, y: py, w: px - 3, h: 11 }] : []
  const wd = worldAt({ leftEnd, rightX: Math.max(L.hx + 186, weekEnd + 2), fx: fxShown.map((e, i) => ({ x: W - 25 - i * 25, y: fy, w: 24, h: 24 })).concat(toastOn ? [{ x: W - 160, y: 0, w: 160, h: 32 }] : []), hint: hintBox, avoid: plates })
  // the frame goes to the slot of the item in Steve's hand (look/items.js slotForHand); the swap slot shows that item
  // when no other slot holds it. Over his stroll both follow his visits, phased by the same clock as the world's.
  if (body.includes(SEL_MARK) || body.includes(SWAP_MARK)) {
    // (with the world behind the chat, the band has none: what he holds is the window world's, opts._hand)
    const ho = handOverlay(d, P, plan, L, wd && wd.hand ? wd.hand : opts._hand || null, tier, now, swapBase, live, invItems, opts._steveOff === true ? true : opts._steveOff === 'swap' ? 'swap' : false)
    body = body.replace(SEL_MARK, () => ho.frame).replace(SWAP_MARK, () => ho.swap)
  }
  // (the HUD's figures, each kept but one within DEATH_GAP of a death screen line; the rest of the HUD stays)
  const figs = keepFigs(body, deathRows)
  body = figs.body
  for (const t of figs.gone) { const i = d.texts.lastIndexOf(t); if (i >= 0) d.texts.splice(i, 1) } // (texts: only what shows)
  if (wd && wd.terrain) {
    const t = wd.terrain, tb = [t.x, t.y, t.w, t.h]
    zone('terrain', ...tb)
    tipLayer.push(tipAt(tb, terrainTip(t), 'up', ['terrain'], [], { terrain: tb }))
  }
  if (wd && wd.spawn) {
    const vw = view.world || {}, full = String(vw.folder || ''), sb = [wd.spawn.x, wd.spawn.y, wd.spawn.w, wd.spawn.h]
    const who = vw.user ? [{ t: vw.op ? `${vw.user}, an operator (runs as admin)` : String(vw.user), color: vw.op ? K.C.gold : K.C.white, opt: true }] : []
    zone('spawn', ...sb)
    tipLayer.push(tipAt(sb, [{ t: 'Spawn point', color: K.C.white }, ...(full ? [{ t: full, keep: true }] : []), ...who, { t: 'From the session', color: K.C.darkGray }], 'up', ['spawn'], [], { spawn: sb }))
    alt.push(`spawn point ${full}`)
  }

  // the tooltips' places, now that the HUD's column is known: its left edge is the hearts' zone (with the session figure
  // and the day icon), its right edge the food's (with the week figure)
  const zh = zones.find((z) => z.id === 'hearts'), zf = zones.find((z) => z.id === 'food')
  const col = { l: zh ? zh.x : L.hx, r: zf ? zf.x + zf.w : L.hx + 182 }
  const placed = tipSpecs.map((s) => {
    const f = s.ids.find((id) => isTip(id)), at = f || s.ids[0]
    const b = (at && s.boxOf[at]) || s.rect
    const lines = opts._tipShort && f ? (s.short || leastLines(s.lines)) : s.lines
    const pl = placeTip(lines, { x: b[0], y: b[1], w: b[2], h: b[3] }, (at && s.kindOf[at]) || s.kind, W, H, col, s.short)
    if (s.drop) { const sz = tipSize(pl.lines); tipBoxes.push({ x: pl.x, y: pl.y, w: sz.w, h: sz.h, last: pl.lines[pl.lines.length - 1].t, lines: pl.lines.map((l) => l.t), ...(s.ids[0] ? { id: s.ids[0] } : {}) }); return '' }
    return hoverTip(d, P, s.rect, pl, tipBoxes, s.ids[0], !!f, s.more, keepTip)
  })
  const tips = tipLayer.map((t) => t.replace(/\u0001(\d+)\u0001/g, (_, k) => placed[Number(k)]))
  // the forced tooltip (opts.tip) last, so nothing is drawn over it
  const isShown = (t) => t.includes(' style="opacity:1" transform=')
  if (sh('tooltips')) body += tips.filter((t) => !isShown(t)).join('') + tips.filter(isShown).join('')

  // ---------- the band looks for the world behind the chat (ground 'clear') ----------
  // 'footprint': the wash (CLEAR_WASH) only behind the HUD's own parts, now placed: one box round the meters, the bar
  // and the hotbar with their figures, 1 px out, with a soft 2 px edge (three passes of the same shape: .12 out to 2 px,
  // .14 out to 1 px, .2 inside: .4 in all, as the box's). The git readout has its own backing. No full-width box in
  // either mode
  if (body.includes(FP_MARK)) {
    const boxOf = (re) => {
      const zs = zones.filter((z) => re.test(z.id))
      if (!zs.length) return null
      const x0 = Math.min(...zs.map((z) => z.x)) - 1, y0 = Math.min(...zs.map((z) => z.y)) - 1
      return [x0, y0, Math.max(...zs.map((z) => z.x + z.w)) + 1 - x0, Math.max(...zs.map((z) => z.y + z.h)) + 1 - y0]
    }
    const rects = [boxOf(/^(hearts|food|bubbles|xp|level|context|offhand|cell:\d)$/)].filter(Boolean)
    const dp = rects.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h-${w}z`).join('')
    body = body.replace(FP_MARK, () => (dp ? `<g fill="#000"><path d="${dp}" stroke="#000" stroke-width="4" opacity=".12"/><path d="${dp}" stroke="#000" stroke-width="2" opacity=".14"/><path d="${dp}" opacity=".2"/></g>` : ''))
  }
  // 'plates': the box goes in light mode only (the HUD then sits on the app's light row as the game's HUD sits on a bright
  // world; its figures and the readout keep their dark backings)
  if (clearLook === 'plates' && lightOn) css.push(`@media (prefers-color-scheme:light){.${P}-cw{display:none}}`)

  // ---------- CSS: only the rules for what is drawn (each costs characters in every picture) ----------
  const uses = (name) => body.includes(`${P}-${name}"`) || body.includes(`${P}-${name} `)
  // (the low hearts' shake and the food's hop: each element names its own keyframes, keyOnce; these give the timing)
  if (uses('shk')) css.push(`.${P}-shk{animation-timing-function:steps(1);animation-iteration-count:infinite}`)
  if (uses('hop')) css.push(`.${P}-hop{animation-timing-function:steps(1);animation-iteration-count:infinite}`)
  // (the empty bubbles' wobble; an item's pop as it lands in a slot. the golden apple's moment uses
  // the air row's timers, AW_CSS, for its apple, its gold hearts and its effects)
  if (uses('wob')) css.push(`.${P}-wob{animation-timing-function:steps(1);animation-iteration-count:infinite}`)
  if (uses('pop')) css.push(`.${P}-pop{animation:${P}-pop ${(POP_MS * slow) / 1000}s linear 1 both}@keyframes ${P}-pop{${POP_KEYS}}`)
  // (only while the moment plays; the band's own world's allays no longer share the name, their wings are
  // ${P}-alw, look/crew-look.js)
  if (goldAgo !== null && !css.includes(AW_CSS(P))) css.push(AW_CSS(P))
  css.push(`.${P}-hov,.${P}-tipfor,.${P}-tip{opacity:0;pointer-events:none}.${P}-cell:hover .${P}-hov{opacity:1}`)
  if (sh('tooltips')) {
    for (let i = 0; i < 10; i++) if (body.includes(`${P}-tipfor" data-i="${i}"`)) css.push(`svg:has(.${P}-c${i}:hover) .${P}-tipfor[data-i="${i}"]{opacity:1}`) // 9 = the offhand
    css.push(`.${P}-hot:hover .${P}-tip{opacity:1;transition:opacity 0s .25s}`)
  }
  const inf = (name, tf, frames) => { if (uses(name)) css.push(`.${P}-${name}{animation-name:${P}-${name};animation-timing-function:${tf};animation-iteration-count:infinite}@keyframes ${P}-${name}{${frames}}`) }
  inf('swing', 'steps(5)', '0%{transform:rotate(0)}50%{transform:rotate(-35deg)}100%{transform:rotate(0)}')
  inf('glint', 'linear', '0%{transform:translateX(0)}100%{transform:translateX(24px)}')
  inf('cloudS', 'steps(1)', `0%{transform:translateX(0)}100%{transform:translateX(${Math.ceil(W / 4) * 4}px)}`)
  if (uses('blink')) css.push(`.${P}-blink{animation:${P}-blink 1s steps(1) both}@keyframes ${P}-blink{0%,30%,60%,90%,100%{opacity:0}15%,45%,75%{opacity:1}}`) // the game toggles every 3 ticks for 20 ticks
  // (Regeneration's wave, a tick (4% of 25) up; group 7: Poison I's beat, the hit's flash every 25 ticks;
  // the heal's flash names its keyframes)
  if (uses('wave')) css.push(`.${P}-wave{animation-name:${P}-wave;animation-timing-function:steps(1)}@keyframes ${P}-wave{0%{transform:translateY(-2px)}4%,100%{transform:translateY(0)}}`)
  if (uses('wbeat')) css.push(`.${P}-wbeat{opacity:0;animation-name:${P}-wbeat;animation-timing-function:steps(1);animation-iteration-count:infinite}@keyframes ${P}-wbeat{0%,15%,30%,45%,100%{opacity:0}7.5%,22.5%,37.5%{opacity:1}}`)
  if (uses('pbeat')) css.push(`.${P}-pbeat{opacity:0;animation-name:${P}-pbeat;animation-timing-function:steps(1);animation-iteration-count:infinite}@keyframes ${P}-pbeat{0%,24%,48%,72%,100%{opacity:0}12%,36%,60%{opacity:1}}`)
  if (uses('heal')) css.push(`.${P}-heal{opacity:0;animation-timing-function:steps(1)}`)
  // Still, and the system's reduced motion, stop every loop; the bubbles, the empty bubble and the regeneration timer keep their meaning
  // (When Windows animations are off: Move anyway leaves the reduced-motion rule out)
  const still = `[class^="${P}-"]:not(.${P}-aw):not(.${P}-ae):not(.${P}-fxend){animation:none!important}`
  if (!live) css.push(still)
  else if (!motionAnyway(opts)) css.push(`@media (prefers-reduced-motion:reduce){${still}}`)
  d.style(css.join(''))

  const a = alt.join('; ')
  const zs = zones.map((z) => ({ id: z.id, x: z.x * scale, y: z.y * scale, w: z.w * scale, h: z.h * scale }))
  return { source: wrap(d, body, W, H, scale, a), w: W * scale, h: H * scale, alt: a, texts: d.texts, tips: tipBoxes, zones: zs, fxShown: fxShown.length, fxMinor: fxShown.filter((e) => e.minor).length, fxCutNames, places: (wd && wd.places) || null, ...(nyLines.length ? { newYear: true } : {}), ...(deathShown ? { death: { rows: deathRows, kept: figs.kept, left: figs.left } } : {}) }
}


// ---------- the sky (Java Edition facts: ../SKY-FACTS.md; [code] values are unconfirmed on the wiki) ----------
const DAY_TICKS = 24000
const SKY_PLAINS = '#78A7FF', FOG_DAY = '#C0D8FF' // [wiki: Sky, Biome, Fog]
const FIVE_MS = 5 * 3600 * 1000
/** Celestial angle 0..1 (0 = noon, 0.5 = midnight). [code] */
export function celestial(t) {
  const f = (((t / DAY_TICKS - 0.25) % 1) + 1) % 1
  return f + ((1 - (Math.cos(f * Math.PI) + 1) / 2) - f) / 3
}
const cosA = (t) => Math.cos(celestial(t) * 2 * Math.PI)
// Horizon: the sun's centre crosses it at the wiki's ticks (sets ~13,702, rises ~22,300: the same angle), the moon's at ~11,834.
const SUN_H0 = cosA(13702), MOON_H0 = -cosA(11834), MOON_SET0 = -cosA(23000) // the moon sets around the start of sunrise [wiki: Daylight_cycle]
/** Names of the parts of the day [wiki: Daylight_cycle]. */
export function tickName(t) {
  t = ((t % DAY_TICKS) + DAY_TICKS) % DAY_TICKS
  return t === 0 ? 'day starts' : t === 6000 ? 'noon' : t === 18000 ? 'midnight' : t < 12000 ? (t < 6000 ? 'morning' : 'afternoon') : t < 13000 ? 'sunset' : t < 23000 ? (t < 18000 ? 'night' : 'late night') : 'sunrise'
}
/** (the sky follows the clock): his clock's day. A
 *  real day, 24 h from his local midnight (opts.clockDay, epoch ms): the sky's tick there (06:00 is 0, noon 6000,
 *  midnight 18000), a game tick every 3.6 s; its frames every 15 minutes (as fine as the session's sunset). */
export const DAY_MS = 24 * 3600_000
export const CLOCK_GRID = Array.from({ length: 97 }, (_, i) => i / 96)
/** A big change of the sky's time (the session's sky to his clock's, a reload onto a frozen noon, Sky time changed)
 *  glides over GLIDE_MS, a frame every 12 minutes, never snaps; one under GLIDE_MIN ticks (15 minutes of his clock) just happens.
 *  (slow enough that nobody notices: an hour, so a
 *  catch-up sunset fades over minutes, not in two.) */
export const GLIDE_MS = 60 * 60_000, GLIDE_MIN = 250
const GLIDE_FRAME_MS = 12 * 60_000
/** A tick difference the short way round the day, in [-12000, 12000). Pure. */
export const shortTicks = (dt) => ((((Math.round(dt) % DAY_TICKS) + DAY_TICKS + DAY_TICKS / 2) % DAY_TICKS) - DAY_TICKS / 2)
const clockKnown = (opts) => typeof opts.clockDay === 'number' && Number.isFinite(opts.clockDay)
/** Does the sky follow his clock (Sky time My clock, or Session with no 5-hour window), with the clock known? */
const onClock = (view, opts) => {
  if (!clockKnown(opts) || (typeof opts.tick === 'number' && Number.isFinite(opts.tick))) return false
  const f = (view && view.five) || { unknown: true }
  return !!opts.skyClock || !!(f.unknown || f.ultra || f.refilled)
}
/** Which tick of the game's day the band shows. The 5-hour session is the day (table in README); with no 5-hour window
 *  (or Sky time My clock) his clock's day; opts.tick overrides; a glide (opts.skyGlide: { lag, at }) adds
 *  lag ticks at `at`, less and less until GLIDE_MS later. */
export function skyTick(view, opts = {}) {
  const t = skyTick0(view, opts), g = opts.skyGlide
  if (!g || !Number.isFinite(g.lag) || !Number.isFinite(g.at)) return t
  const now = Number(opts.now) || 0, k = now < g.at ? 1 : Math.max(0, 1 - (now - g.at) / GLIDE_MS)
  return k > 0 ? ((Math.round(t + g.lag * k) % DAY_TICKS) + DAY_TICKS) % DAY_TICKS : t
}
function skyTick0(view, opts = {}) {
  if (typeof opts.tick === 'number' && Number.isFinite(opts.tick)) return ((Math.round(opts.tick) % DAY_TICKS) + DAY_TICKS) % DAY_TICKS
  const f = view.five || { unknown: true }
  if (onClock(view, opts)) return ((Math.round((((Number(opts.now) || 0) - opts.clockDay) / 3600) - 6000) % DAY_TICKS) + DAY_TICKS) % DAY_TICKS
  if (f.unknown || f.ultra || f.refilled) return 6000
  const paying = !!(view.extra && view.extra.paying && !view.extra.out)
  if (f.day === 'out' || (!f.poison && !paying && clamp(f.left) === 0)) return 18000
  const now = Number(opts.now) || 0
  const e = has(f.resetMs) ? Math.max(0, Math.min(1, 1 - (f.resetMs - now) / FIVE_MS)) : Math.max(0, Math.min(1, 1 - clamp(f.left) / 100))
  const rise = (k) => 23000 + Math.round(1000 * k), dayT = (k) => Math.round(12000 * k), set = (k) => 12000 + Math.round(1000 * k)
  const part = (k, a, b) => Math.max(0, Math.min(0.999, (k - a) / (b - a)))
  const t = f.day === 'moon' ? 13000 + Math.round(5000 * e)
    : f.day === 'late' ? set(part(e, 0.9, 1))
      : f.day === 'sun' ? (e < 0.05 ? rise(part(e, 0, 0.05)) : dayT(part(e, 0.05, 0.9)))
        : e < 0.05 ? rise(part(e, 0, 0.05)) : e < 0.9 ? dayT(part(e, 0.05, 0.9)) : set(part(e, 0.9, 1))
  return t % DAY_TICKS
}
/** Moon phase by the week limit: 100-81 full ... 20-0 new; unknown week = full. opts.moonPhase (index or name) overrides. */
export function moonPhase(view, opts = {}) {
  if (opts.moonPhase !== undefined) return typeof opts.moonPhase === 'number' ? K.MOON_PHASES[((opts.moonPhase % 8) + 8) % 8] : opts.moonPhase
  const w = view.week
  if (!w || !has(w.left) || !Number.isFinite(Number(w.left))) return 'Full'
  const l = clamp(w.left)
  return l >= 81 ? 'Full' : l >= 61 ? 'WaningGibbous' : l >= 41 ? 'ThirdQuarter' : l >= 21 ? 'WaningCrescent' : 'New'
}
const hx2 = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()
const rgbOf = (h) => { const n = parseInt(h.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255] }
const mixHex = (a, b, k) => { const x = rgbOf(a), y = rgbOf(b); return hx2(...x.map((v, i) => v + (y[i] - v) * k)) }
/** The colours and amounts at tick t. */
export function skyAt(t) {
  const a = celestial(t), c = Math.cos(a * 2 * Math.PI), sn = Math.sin(a * 2 * Math.PI)
  const b = Math.max(0, Math.min(1, c * 2 + 0.5)) // [code]
  const [sr, sg, sb] = rgbOf(SKY_PLAINS), [fr, fg, fb] = rgbOf(FOG_DAY)
  const sky = hx2(sr * b, sg * b, sb * b)
  const fog = hx2(fr * (b * 0.94 + 0.06), fg * (b * 0.94 + 0.06), fb * (b * 0.91 + 0.09)) // [code]
  let glow = null
  if (c > -0.4 && c < 0.4) { // [code]
    const q = c / 0.4 * 0.5 + 0.5
    glow = { color: hx2((q * 0.3 + 0.7) * 255, (q * q * 0.7 + 0.2) * 255, 0.2 * 255), alpha: (1 - (1 - Math.sin(q * Math.PI)) * 0.99) ** 2, west: sn > 0 }
  }
  const stars = Math.max(0, Math.min(1, 1 - (c * 2 + 0.25))) ** 2 * 0.5 // [code]
  const cloud = Math.max(0, Math.min(1, c * 2 + 0.5)) * 0.9 + 0.1 // [code]
  return { a, c, sn, b, sky, fog, glow, stars, cloud }
}

/** The session-day grid the sky animation samples (fraction of the 5-hour window); dense at sunrise and sunset. */
export const SKY_GRID = [0, 0.025, 0.05, 0.12, 0.3, 0.5, 0.7, 0.86, 0.9, 0.925, 0.95, 0.975, 1]
/** how far ahead a picture's sun and moon are kept although under the horizon (it is drawn again sooner). */
export const SKY_SOON_MS = 20 * 60 * 1000
/** a picture whose sky moves is drawn again once it is this old (sites/band.tsx redrawStaleSky,
 *  from the 15 s refresh, the first after the PC wakes too), well inside SKY_SOON_MS: nothing it left out comes before. */
export const SKY_REDRAW_MS = 10 * 60 * 1000
/** Is a picture drawn at drawnAt, whose sky moves (skyMotion), due to be drawn again at now? Pure. */
export function skyRedrawDue(view, opts, now, drawnAt) {
  if (!Number.isFinite(drawnAt) || now - drawnAt < SKY_REDRAW_MS) return false
  return skyMotion(view, opts, now, (opts && opts.motion || 'lively') !== 'still') !== null
}
/** the world's own sky around now, as its pictures show it, for the night cards (hooks/inventory.ts picks
 *  them by it): { night: [[from, to]...], dusk: [[from, to]...] } (epoch ms, a minute apart, two hours either side of now).
 *  Night: the sky's light under half (world.js nightNow: he sleeps then); dusk: the sunset before it (ticks 12,000 to
 *  13,000, its glow in the west). The session's sky moves on with its window: the sun until 60% of the 5 hours, a late
 *  sun until 80%, then the moon (core.js day: the picture is drawn again as each comes); a fixed sky (noon, sunset,
 *  night, or the clock's, which moves a game tick every 3.6 s) holds as it is now. Pure. */
export function skySpans(view, opts = {}, now = Number(opts.now) || 0) {
  const f = (view && view.five) || {}
  const fixed = typeof opts.tick === 'number' && Number.isFinite(opts.tick)
  const session = !fixed && !onClock(view, opts) && has(f.resetMs) && !f.unknown && !f.ultra && !f.refilled && f.day !== 'out' && !(clamp(f.left) === 0 && !f.poison)
  const tickAt = (t) => {
    // (his clock's sky, and a glide, move with t; a fixed sky is the same at any t)
    if (!session) return skyTick(view, { ...opts, now: t })
    const e = 1 - (f.resetMs - t) / FIVE_MS
    if (e < 0 || e >= 1) return skyTick(view, opts)
    return skyTick({ ...view, five: { ...f, day: e < 0.6 ? 'sun' : e < 0.8 ? 'late' : 'moon' } }, { ...opts, tick: undefined, now: t })
  }
  const out = { night: [], dusk: [] }
  const add = (list, a, b) => { const L = list[list.length - 1]; if (L && L[1] >= a) L[1] = b; else list.push([a, b]) }
  const STEP = 60_000, from = Math.floor(now / STEP) * STEP - 2 * 3600_000
  for (let t = from; t < from + 4 * 3600_000; t += STEP) {
    const k = tickAt(t), S = skyAt(k)
    if (1 - S.b > 0.5) add(out.night, t, t + STEP)
    else if (k >= 12000 && k < 13000) add(out.dusk, t, t + STEP)
  }
  return out
}
/** How the sky moves: null when it holds still (no clock, a fixed tick, Still motion, opts.skySteps, window over),
 *  else { startMs, durS, delayS, frames: [{ pct, t }] } over the whole 5-hour window, so every redraw shares the same
 *  keyframes and only the delay moves with now. */
export function skyMotion(view, opts = {}, now = Number(opts.now) || 0, live = (opts.motion || 'lively') !== 'still') {
  if (!live || opts.skySteps) return null
  // (his clock's day, 24 h from his local midnight, every redraw sharing its keyframes as the session's do;
  // and a glide's frames, 2 minutes apart, laid into whichever period the sky has: its own when the sky stands still)
  const g = opts.skyGlide && Number.isFinite(opts.skyGlide.lag) && Number.isFinite(opts.skyGlide.at) && now < opts.skyGlide.at + GLIDE_MS + 2 * SKY_SOON_MS ? opts.skyGlide : null
  if (onClock(view, opts)) return withGlide(view, opts, now, opts.clockDay, DAY_MS, CLOCK_GRID, g)
  const fixed = typeof opts.tick === 'number' && Number.isFinite(opts.tick)
  const f = view.five
  if (fixed || !f || !has(f.resetMs) || f.unknown || f.ultra || f.refilled || now >= f.resetMs) return g ? withGlide(view, opts, now, g.at, GLIDE_MS, [], g) : null
  const startMs = f.resetMs - FIVE_MS
  if (g) return withGlide(view, opts, now, startMs, FIVE_MS, SKY_GRID, g)
  const frames = SKY_GRID.map((e) => ({ pct: +(e * 100).toFixed(3), t: skyTick(view, { ...opts, tick: undefined, now: startMs + e * FIVE_MS }) }))
  if (frames.every((x) => x.t === frames[0].t)) return null
  return { startMs, durS: FIVE_MS / 1000, delayS: Math.max(0, (now - startMs) / 1000), frames }
}
/** The sky's frames over a period [startMs, startMs + dur) of the grid's fractions, a glide's (one every 2 minutes) laid in;
 *  each frame's tick at the moment its rounded percent names, so every picture of the period has the same frames. */
function withGlide(view, opts, now, startMs, dur, grid, g) {
  const pcts = grid.map((e) => +(e * 100).toFixed(3))
  if (g) for (let t = g.at; t <= g.at + GLIDE_MS; t += GLIDE_FRAME_MS) if (t >= startMs && t <= startMs + dur) pcts.push(+(((t - startMs) / dur) * 100).toFixed(3))
  const frames = [...new Set(pcts)].sort((a, b) => a - b).map((pct) => ({ pct, t: skyTick(view, { ...opts, now: startMs + (pct / 100) * dur }) }))
  if (frames.length < 2 || now >= startMs + dur || frames.every((x) => x.t === frames[0].t)) return null
  return { startMs, durS: dur / 1000, delayS: Math.max(0, (now - startMs) / 1000), frames }
}
/**
 * the glide the next picture's sky takes (pure; the band keeps the state, sites/band.tsx skyGlideFor).
 *   prev: the last picture's sky in this process ({ view, opts }: its five, its sky options and its glide), or null;
 *   stored: the store's record, { glide } or null when there is none (the first picture since the sky followed his
 *   clock: what showed before was the frozen noon of the old rule, a Session sky with no 5-hour window);
 *   view, opts: this picture's (opts without skyGlide), now.
 * What the last picture shows now is held against this one's: a change of GLIDE_MIN ticks or more starts a glide from
 * what showed ({ lag, at: now }); else a glide under way goes on. Returns the glide or null.
 */
export function nextGlide(prev, stored, view, opts, now) {
  const base = { ...opts, skyGlide: undefined, now }
  const cur = prev ? (prev.opts.skyGlide || null) : stored ? stored.glide || null : null
  const shown = prev ? skyTick(prev.view, { ...prev.opts, now })
    : stored ? skyTick(view, { ...base, skyGlide: cur })
      : skyTick(view, opts.skyClock ? base : { ...base, clockDay: undefined })
  const going = cur && now < cur.at + GLIDE_MS + 2 * SKY_SOON_MS ? cur : null
  if (Math.abs(shortTicks(shown - skyTick(view, { ...base, skyGlide: going }))) < GLIDE_MIN) return going
  const lag = shortTicks(shown - skyTick(view, base))
  return Math.abs(lag) < GLIDE_MIN ? null : { lag, at: now }
}

function skyLayer(d, W, gy, H, view, opts, now, live, loop, parts) {
  const t = skyTick(view, opts), S = skyAt(t)
  const M = skyMotion(view, opts, now, live)
  const P = d.p, css = []
  let n = 0
  // one animated element: base attributes = the state now (what Still and reduced motion show), keyframes = the window
  // (only the frames round the next 20 minutes, the one before them and the one after: the picture is drawn
  // again sooner, and a session's other hours were a third of the sky's characters; the browser fills the ends from them)
  const at = (i) => M.startMs + (M.frames[i].pct / 100) * (M.durS * 1000)
  const near = M ? M.frames.map((_, i) => (at(i) >= now && at(i) <= now + SKY_SOON_MS) || (i + 1 < M.frames.length && at(i) < now && at(i + 1) > now) || (i > 0 && at(i) > now + SKY_SOON_MS && at(i - 1) <= now + SKY_SOON_MS)) : []
  const anim = (props) => {
    if (!M) return ''
    const ks0 = M.frames.map((fr, i) => [fr.pct, props(fr.t, i)]).filter((_, i) => near[i])
    if (ks0.length && ks0.every((k) => k[1] === ks0[0][1])) return ''
    const cls = `${P}-sk${n++}`
    // a frame equal to both its neighbours changes nothing (linear between equal values): left out, it saves characters
    const ks = ks0
    const kept = ks.filter((k, i) => i === 0 || i === ks.length - 1 || ks[i - 1][1] !== k[1] || ks[i + 1][1] !== k[1])
    css.push(`@keyframes ${cls}{${kept.map(([pct, v]) => `${pct}%{${v}}`).join('')}}`)
    css.push(`.${cls}{animation-name:${cls}}`)
    return ` class="${P}-sk ${cls}"`
  }
  const SS = M ? M.frames.map((fr) => skyAt(fr.t)) : []
  // (the frames round the next 20 minutes: a sunset glow or the stars that come only later are left out)
  const SN = SS.filter((_, i) => near[i])
  const arc = opts._arc && Number.isFinite(opts._arc.cx) && opts._arc.w > 0 ? opts._arc : null
  let s = ''
  // stepped fade: the sky colour at the top, the fog colour from 7 degrees down (the strip spans 0..90 degrees). In the
  // window world (opts._skyH) the fade spans only the lower part of its tall sky, as the game's fog blends into the
  // sky near the horizon; above it the sky's own colour goes on up
  const SH = Math.max(1, Math.min(gy, Number(opts._skyH) || gy))
  const el = [90, 69.25, 48.5, 27.75, 7, 0], yOf = (e) => Math.round(gy - (SH * e) / 90)
  for (let i = 0; i < 5; i++) {
    const mid = (el[i] + el[i + 1]) / 2, k = i === 4 ? 0 : (mid - 7) / 83
    const y0 = i === 0 ? 0 : yOf(el[i]), y1 = i === 4 ? gy + 2 : yOf(el[i + 1])
    s += `<rect y="${y0}" width="${W}" height="${y1 - y0}" fill="${mixHex(S.fog, S.sky, k)}"${anim((_, j) => `fill:${mixHex(SS[j].fog, SS[j].sky, k)}`)}/>`
  }
  // sunrise / sunset glow: wide and low, on the sun's side (always drawn while the sky moves through one)
  const glowOn = (X) => X.glow && X.glow.alpha > 0.02
  if (glowOn(S) || SN.some(glowOn)) {
    const gh = Math.max(6, Math.round(SH * 0.3)), G = S.glow || SN.find(glowOn).glow
    const AW = arc ? arc.w : W, AX = arc ? arc.cx : W / 2
    const gxOf = (west) => Math.round(AX + (west ? 1 : -1) * AW * 0.42)
    for (let i = 0; i < 3; i++) {
      const w = Math.round(AW * (0.75 - i * 0.2)), h = Math.round(gh * (1 - i * 0.33))
      const gx = gxOf(G.west), op = glowOn(S) ? S.glow.alpha * 0.45 : 0
      const a2 = anim((_, j) => { const g = SS[j].glow, on = glowOn(SS[j]); return `fill:${on ? g.color : G.color};fill-opacity:${on ? (g.alpha * 0.45).toFixed(2) : 0};transform:translateX(${on ? gxOf(g.west) - gx : 0}px)` })
      s += `<rect x="${gx - Math.round(w / 2)}" y="${gy - h}" width="${w}" height="${h + 2}" fill="${G.color}" fill-opacity="${op.toFixed(2)}"${a2}/>`
    }
  }
  // stars: fixed seeded squares, defined once, turning with the sky (three copies so a whole turn never shows a gap)
  const starsOn = (X) => X.stars > 0.005
  if (parts.stars && (starsOn(S) || SN.some(starsOn))) {
    // (the same squares as one stroke a pixel wide, each a relative move from the last, in reading order: the
    // same pixels in about 40% fewer characters, for every picture with stars, each night picture's)
    const st = d.add('stars', (id) => { const r = K.rng(10842), q = []; for (let i = 0; i < Math.floor(W / 7); i++) { const x = Math.floor(r() * W), y = Math.floor(r() * (gy - 2)); q.push([x, y]) } q.sort((a, b) => a[1] - b[1] || a[0] - b[0]); let p = '', px = 0, py = 0; q.forEach(([x, y], i) => { p += i ? `m${x - px} ${y - py}h1` : `M${x} ${y + 0.5}h1`; px = x + 1; py = y }); return `<path id="${id}" d="${p}" stroke="#FFF" fill="none"/>` })
    // the angle unwrapped along the window, so the stars turn one way only
    const au = []; let last = null
    for (const X of SS) { let v = X.a; if (last !== null) while (v < last - 0.5) v += 1; au.push(v); last = v }
    // with motion the copies sit where the window starts and every frame is an absolute turn from there, so all
    // redraws share the keyframes; the transform attribute is the turn now (what reduced motion shows)
    let aNow = S.a; if (au.length) while (aNow < au[0] - 0.5) aNow += 1
    const off = Math.round((au.length ? au[0] - Math.floor(au[0]) : S.a) * W) % W
    const now0 = M ? ` transform="translate(${Math.round((aNow - au[0]) * W)} 0)"` : ''
    s += `<g opacity="${S.stars.toFixed(2)}"${now0}${anim((_, j) => `opacity:${SS[j].stars.toFixed(2)};transform:translateX(${Math.round((au[j] - au[0]) * W)}px)`)}>${K.use(st, off - 2 * W, 0)}${K.use(st, off - W, 0)}${K.use(st, off, 0)}${M ? K.use(st, off + W, 0) : ''}</g>`
  }
  // sun and moon on their arc: sun 3/4 of the 32 px file (30 units), moon 1/2 (20 units) [code sizes]
  // (the window world's arc, opts._arc: his window's width around the picture's middle)
  const cx = arc ? arc.cx : W / 2, rx = (arc ? arc.w : W) * 0.42
  const pos = (k, x, cosv, h0, top) => { const sz = 32 * k; return [x - sz / 2, gy - ((cosv - h0) / (1 - h0)) * (gy - top) - sz / 2] }
  const sunAt = (X) => pos(0.75, cx + X.sn * rx, X.c, SUN_H0, 12)
  const moonAt = (X) => pos(0.5, cx - X.sn * rx, -X.c, X.sn > 0 ? MOON_H0 : MOON_SET0, 8)
  const body = (which, k, at) => {
    const [x, y] = at(S)
    if (!M && y >= gy) return ''
    // (a body under the horizon now and for the next 20 minutes of the session's sky is left out: the
    // picture is drawn again long before that (at every visit of his stroll, every tool Claude runs), and the full moon
    // alone is about 8,400 characters of a daytime picture that never shows it)
    const soon = (i) => { const a = M.startMs + (M.frames[i].pct / 100) * (M.durS * 1000), b = M.startMs + (M.frames[Math.min(M.frames.length - 1, i + 1)].pct / 100) * (M.durS * 1000); return b >= now && a <= now + SKY_SOON_MS }
    if (M && y >= gy && SS.every((X, i) => !soon(i) || (at(X)[1] >= gy && at(SS[Math.min(SS.length - 1, i + 1)])[1] >= gy))) return ''
    // (the same for a body behind the chat column now and for the next 20 minutes: the column's mask hides it
    // there (below); the session's moon at night stands over the middle of the window, so a night picture does not carry
    // its 8,400 characters for nothing)
    const colC = opts._col && opts._col.w > 0 ? opts._col : null, half = (32 * k) / 2
    const hid = (p) => !!colC && p[0] >= colC.x && p[0] + 2 * half <= colC.x + colC.w
    if (colC && hid(at(S)) && (!M || SS.every((X, i) => !soon(i) || (hid(at(X)) && hid(at(SS[Math.min(SS.length - 1, i + 1)])))))) return ''
    const tr = (p) => `translate(${p[0].toFixed(1)}px,${Math.min(p[1], gy + 4).toFixed(1)}px) scale(${k})`
    // the base is the state now; below the grass it hides behind the ground strip drawn after
    return `<g transform="translate(${x.toFixed(1)} ${Math.min(y, gy + 4).toFixed(1)}) scale(${k})"${anim((_, j) => `transform:${tr(at(SS[j]))}`)}><use href="${K.skyBody(d, which)}"/></g>`
  }
  // the HUD's column of the sky: the clouds show there at 30% only, and the sun and the moon not at all, so nothing
  // bright or pale is ever behind a meter or a figure (the arc crosses the middle at noon and midnight)
  // (the window world's: the chat column, opts._col)
  const colMask = (name, fill) => d.add(name, (id) => { const L = layout(W, H), c = opts._col || { x: L.hx - 40, w: 262 }; return `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#FFF"/><rect x="${c.x}" width="${c.w}" height="${H}" fill="${fill}"/></mask>` })
  const hudMask = () => colMask('cloudmask', '#4D4D4D')
  if (!opts._noBodies) { // the death screen: no sun or moon over its title
    const bodies = body('sun', 0.75, sunAt) + body(moonPhase(view, opts), 0.5, moonAt)
    if (bodies) s += `<g class="${P}-bodies" mask="url(${colMask('bodymask', '#000')})">${bodies}</g>`
  }
  // clouds: flat 4x4 cells, the game's colour by time, drifting west (right) one cell per 20 s (0.03 blocks a tick, 12 blocks a cell),
  // moved one GUI px every 5 s so they glide instead of jumping a whole cell
  if (parts.clouds) {
    const PW = Math.ceil(W / 4) * 4, cells = PW / 4, dur = cells * 20
    const cl = d.add('clouds', (id) => {
      const r = K.rng(192); let p = ''
      for (let row = 0; row < 2; row++) { let i = Math.floor(r() * 6); while (i < cells) { const run = 2 + Math.floor(r() * (row ? 4 : 7)); const x1 = Math.min(cells, i + run); p += `M${i * 4} ${3 + row * 4}h${(x1 - i) * 4}v4h-${(x1 - i) * 4}z`; i = x1 + 3 + Math.floor(r() * 12) } }
      return `<path id="${id}" d="${p}"/>`
    })
    const mk = hudMask()
    const g = Math.round(S.cloud * 255), col = hx2(g, g, g)
    const stepNow = Math.floor(((((now / 1000) % dur) + dur) % dur) / 5)
    const inner = `${K.use(cl, 0, 0)}${K.use(cl, -PW, 0)}`
    const drift = live && !(opts.moving && opts.moving.cloudDrift === false) // Cloud drift: OFF holds them where they are now
    // (in the window world, opts._cloudY: they float lower, under the app's title bar)
    const cy = Number(opts._cloudY) || 0
    s += `<g mask="url(${mk})" fill="${col}" fill-opacity=".8">${cy ? `<g transform="translate(0 ${cy})">` : ''}${drift ? `<g class="${d.p}-cloudS" style="${loop(dur, 0)};animation-timing-function:steps(${cells * 4})">${inner}</g>` : `<g transform="translate(${stepNow} 0)">${inner}</g>`}${cy ? '</g>' : ''}</g>`
    parts.cloudPW = PW
  }
  // one shared rule for timing and phase (every sky animation shares the window and the delay), so each element pays only its keyframes
  if (css.length) s = `<style>.${P}-sk{animation:linear both;animation-duration:${M.durS}s;animation-delay:-${M.delayS.toFixed(2)}s}${css.join('')}${motionAnyway(opts) ? '' : `@media (prefers-reduced-motion:reduce){.${P}-sk{animation:none!important}}`}</style>` + s
  return { svg: s, S, t, motion: M }
}

// ---------- the window world: Behind chat: World draws Steve's world for the whole
// window behind the chat, and the band keeps only the HUD ----------
/** How dark the band's ground is while the world is behind the chat (ground 'clear'): the app's band shows through. */
export const CLEAR_WASH = 0.4
/** How much of the window world's sky the fade from the sky's colour to the fog's spans, from the horizon up (the
 *  band's sky is all fade: it is that low part of the sky). */
export const WIN_FADE = 0.4
/** The window world's clouds float this far down (GUI px), under the app's title bar (52 CSS px), high in its sky. */
export const WIN_CLOUDS = 40
/** The window world: the world drawn for the whole window behind the chat (win: W x H GUI px, at the band's 2 CSS px a
 *  GUI px, so a block is the same size in both), with the chat column (win.col GUI px wide) kept clear in the middle
 *  (world.js windowLayout): the sky over all of it, moving as the band's does, the ground along its foot, home on the
 *  left side, the dig zone and the creatures on the right. No HUD, no tooltips, no pointer zones. Its own budget, apart
 *  from the band's: under max characters, it sheds the sugar cane on the pond's far bank and the far ground's flowers
 *  and trees (only a wide window shows them), then the world's decoration (the flowers, the tree, the bed), then the
 *  sky's clouds and stars, then the creatures' motion and all but one of each kind, then the creatures, the phantoms,
 *  then the sky's pictures (the sun, the moon); null when the window is too narrow for it (windowLayout) or even then
 *  it would not fit. The result:
 *  { source (one <svg> filling its box: xMidYMax slice), w, h (CSS px), alt, places (for the hooks, as the band's),
 *  hand (what Steve holds, for the band's hotbar frame), held (what the budget held back), lay (the layout), crewAt
 *  (where its creatures and the joke machine stand) }. */
export function windowSvg(view, opts, win, max = 99000) {
  const lay = windowLayout(win && win.W, win && win.H, win && win.col)
  if (!lay) return null
  const mk = (o, tex) => (tex.length ? K.withoutTex(tex, () => buildWindow(view, o, lay)) : buildWindow(view, o, lay))
  const drop = (s) => (o) => ({ ...o, _worldDrop: [...(o._worldDrop || []), s] })
  let cur = opts, tex = [], held = [], r = mk(cur, tex)
  // (a cane drawn, the one this world has, with its picture)
  const cane = !!(r.places && r.places.spots && r.places.spots.cane) && !!K.tex('tile.sugarCane')
  // (his pumpkin patch left of his tree, which only a wide window shows too: shed right after the cane)
  const patch = !!(r.places && r.places.spots && r.places.spots.patch)
  // (the pond's floor his world has, its sand and clay, which only a wide window shows too: after the patch)
  const floor = !!(r.places && r.places.spots && r.places.spots.floor)
  // (first the next visit of his stroll, drawn ahead of time: the picture is drawn again as it begins
  // (inventory.ts nextWorldChange), so until then nothing on screen changes; his animals' visit before his mine's was
  // too much for one picture)
  const vis = view && view.world && view.world.inv && Array.isArray(view.world.inv.visits) ? view.world.inv.visits.filter(Boolean) : []
  const steps = [
    ...(vis.length > 1 ? [['world.next', drop('next')]] : []),
    // (first the far ground's flowers and trees, which only a wide window shows)
    // (never his tree nor his bed in the window: they are the places of his idle activities, and a picture without
    // them would change his stroll's stops)
    // (before them, his sugar cane on the pond's far bank, which only a wide window shows too; drawn again
    // while he cuts it)
    ...[...(cane ? ['cane'] : []), ...(patch ? ['patch'] : []), ...(floor ? ['floor'] : []), 'far', 'flowers'].map((s) => ['world.' + s, drop(s)]),
    ['sky.clouds', (o) => ({ ...o, _sky: { clouds: false, stars: true } })],
    // (New Year's fireworks before the stars and anything that tells him something: half of them, then all)
    ...(r.fireworks ? [['world.fireworks.few', drop('fireworks.few')], ['world.fireworks', drop('fireworks')]] : []),
    ...(winterIn(opts, view) !== null ? [['world.snow', drop('snow')]] : []),
    ['sky.stars', (o) => ({ ...o, _sky: { clouds: false, stars: false } })],
    // (New Year's big numbers beside the chat: the ones in front of it stay)
    ...(r.title ? [['world.title', drop('title')]] : []),
    ...(crewIn(view) ? ['crew.still', 'crew.few', 'crew'].map((s) => ['world.' + s, drop(s)]) : []),
    ['world.phantoms', drop('phantoms')],
  ]
  for (const [name, f] of steps) {
    if (r.source.length < max) break
    cur = f(cur); held.push(name); r = mk(cur, tex)
  }
  if (r.source.length >= max && K.textureSet() === 'game') { tex = TEX_LADDER[1].filter((n) => !n.startsWith('tooltip.')); held.push(...tex); r = mk(cur, tex) }
  if (r.source.length >= max) return null
  r.held = held
  return r
}
function buildWindow(view, opts, lay) {
  const { W, H, gy } = lay
  const P = opts.idPrefix || 'hbbd'
  const d = new K.Defs(P)
  const mode = opts.mode === 'light' ? 'light' : 'dark'
  const live = (opts.motion || 'lively') !== 'still'
  const slow = opts.motion === 'gentle' ? 2 : 1
  const now = Number(opts.now) || 0
  const loop = (dur, seed = 0) => `animation-duration:${dur}s;animation-delay:-${(((now / 1000) + seed) % dur).toFixed(2)}s`
  const parts = { ...(opts._sky || { clouds: true, stars: true }) }
  if (opts.clouds === false) parts.clouds = false // Clouds: OFF
  // the sky over the whole window: the sun, the moon and the clouds' brightest stay out of the chat column (and the panel
  // margin beside it, where the chat may sit), as they stay out of the HUD's column in the band; the sun's and the
  // moon's arc spans his window's width around the middle (lay.view), so they rise and set where a window shows them
  const col = { x: lay.hide[0], w: lay.hide[1] - lay.hide[0] }
  const sk = skyLayer(d, W, gy, H, view, { ...opts, _col: col, _skyH: Math.round(gy * WIN_FADE), _cloudY: WIN_CLOUDS, _arc: { cx: lay.M, w: lay.view } }, now, live, loop, parts)
  // (New Year's fireworks, behind Steve and his creatures: worldScene lays them)
  const nyT = newYearIn(opts, view), less = opts._worldDrop || []
  const fw = nyT !== null && !less.includes('fireworks') ? fireworks(d, lay, { T: nyT, now, live, slow, anyway: motionAnyway(opts), few: less.includes('fireworks.few') }) : ''
  const wd = worldScene(d, { W, H, view, opts, sky: sk.S ? sk : null, now, live, slow, mode, L: null, fw, lanes: { leftEnd: lay.leftEnd, rightX: lay.rightX, fx: [], hint: null, avoid: [], win: lay } })
  // (New Year's big numbers, over everything as the game's title is, but not with the HUD hidden (its F1 hides the title
  // too) nor beside the death screen or the ban)
  const ti = nyT !== null && !less.includes('title') && !opts.hidden && !outScreen(view, opts) ? titles(d, lay, { T: nyT, now, live, anyway: motionAnyway(opts) }) : ''
  // (written short, the same picture: K.tidyBody)
  const body = K.tidyBody(sk.svg + wd.svg + ti)
  const css = []
  if (body.includes(`${P}-cloudS"`) || body.includes(`${P}-cloudS `)) css.push(`.${P}-cloudS{animation-name:${P}-cloudS;animation-timing-function:steps(1);animation-iteration-count:infinite}@keyframes ${P}-cloudS{0%{transform:translateX(0)}100%{transform:translateX(${Math.ceil(W / 4) * 4}px)}}`)
  // Still, and the system's reduced motion, stop every loop (unless Move anyway)
  const still = `[class^="${P}-"]{animation:none!important}`
  if (!live) css.push(still)
  else if (!motionAnyway(opts)) css.push(`@media (prefers-reduced-motion:reduce){${still}}`)
  if (css.length) d.style(css.join(''))
  // (the pack sprites drawn whole pixels big everywhere in it take the painter's drawing: K.markPaint. The
  // picture is shown at 2 CSS px a unit or a little more: windowScene's box is twice its size, its rows a little
  // short of the window's, sliced: the window's height decides)
  K.markPaint(d, body, 2)
  const alt = 'The world behind the conversation, dimmed: Steve and his world, the sky following the 5-hour session'
  // (the world's sine easing named once: K.tidyEasing)
  const source = K.tidyEasing(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges" role="img" aria-label="${K.esc(alt)}">${d}${body}</svg>`)
  // (the world's night and dusk around now, for the hooks' night cards)
  if (wd.places) wd.places.sky = skySpans(view, opts, now)
  // (each block's picture starts on the ground's own top row: the ground's height over the page is not always whole blocks)
  const off = gy % 8
  const grounded = off ? source.replaceAll('patternUnits="userSpaceOnUse" patternTransform="scale(0.5)"', `patternUnits="userSpaceOnUse" patternTransform="translate(0 ${off})scale(.5)"`) : source
  return { source: grounded, w: W * 2, h: H * 2, alt, places: wd.places || null, hand: wd.hand || null, lay, crewAt: wd.crewAt || null, held: [], ...(fw ? { fireworks: true } : {}), ...(ti ? { title: true } : {}) }
}

function wrap(d, body, W, H, scale, alt) {
  K.markPaint(d, body, scale) // (the painter's drawing where it gives the same pixels)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * scale}" height="${H * scale}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges" role="img" aria-label="${K.esc(alt)}">${d}${body}</svg>`
}

/** A hover area (rect) and its tooltip at the place placeTip chose (pl: its lines and its top left).
 *  boxes: where each tooltip landed (the picture's tips, for the checks). */
function hoverTip(d, P, rect, pl, boxes, id, shown, more = [], keep = true) {
  const lines = pl.lines, tip = shownTip(d, lines, shown && keep)
  if (boxes) boxes.push({ x: pl.x, y: pl.y, w: tip.w, h: tip.h, last: lines[lines.length - 1].t, lines: lines.map((l) => l.t), ...(id ? { id } : {}), ...(shown ? { shown: true } : {}) })
  const area = (r) => `<rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" fill="#000" fill-opacity="0"/>`
  // shown (opts.tip): visible without :hover (an inline style wins over the hiding rule)
  return `<g class="${P}-hot">${area(rect)}${more.map(area).join('')}<g class="${P}-tip"${shown ? ' style="opacity:1"' : ''} transform="translate(${pl.x} ${pl.y})">${tip.svg}</g></g>`
}

/** A tooltip's size in GUI px (K.tooltip's): its widest line + 8, and 16 for one line, 10 per line + 8 for more. */
const tipSize = (ls) => ({ w: Math.max(...ls.map((l) => K.textWidth(l.t))) + 8, h: ls.length > 1 ? ls.length * 10 + 8 : 16 })
/** The line a short spot drops first: the last marked opt, else the last not marked keep, else the last marked keep;
 *  never the title, the line under it (the figure) or the source line; -1 when none can go. */
function dropLine(ls) {
  for (let i = ls.length - 2; i > 1; i--) if (ls[i].opt) return i
  for (let i = ls.length - 2; i > 1; i--) if (!ls[i].keep) return i
  return ls.length > 3 ? ls.length - 2 : -1
}
/** A tooltip's lines with every line a short spot may drop taken out (dropLine, until none can go). */
function leastLines(ls) {
  for (let k = dropLine(ls); k >= 0; k = dropLine(ls)) ls = ls.slice(0, k).concat(ls.slice(k + 1))
  return ls
}
/** Where a tooltip goes, so that it never covers the part it describes (z, GUI px), inside the band (W x H).
 *  'low' (a hotbar cell, the offhand, the git readout, the context figure, a plate): above and right of the zone, as
 *  the game puts it 12 px right of and above the pointer; moved left only as far as the band's edge needs, and to the
 *  zone's left side (the game's flip) when that would cover the zone.
 *  'up' (the rows over the hotbar): beside the HUD's column (col: its left and right edge) on the side with room, right
 *  of the food for the right half and left of the hearts for the left half; else over the hotbar beside the zone, else
 *  under or over the zone. With no clear spot the lines a short band drops go one at a time (dropLine), then the one
 *  line `short`; with none at all (3x in the narrowest bands), the spot that covers the least of the zone.
 *  Returns { lines, x, y }. */
function placeTip(lines, z, kind, W, H, col = { l: 0, r: W }, short = null) {
  const G = 1
  const spots = (w, h) => {
    const cy = (y) => Math.max(0, Math.min(H - h, y)), cxz = Math.max(0, Math.min(W - w, Math.round(z.x + z.w / 2 - w / 2)))
    const right = z.x + z.w + G, left = z.x - G - w
    if (kind === 'low') { const y = cy(z.y - h); return [[right, y], [W - w, y], [left, y], [right, cy(z.y + z.h + G)], [W - w, cy(z.y - G - h)], [left, cy(z.y - G - h)]] }
    const yc = cy(Math.round(z.y + z.h / 2) - 12), low = H - h
    const R = [[Math.max(col.r, z.x + z.w) + G, yc]].concat(left >= col.r + G ? [[left, yc]] : [])
    const Lf = [[Math.min(col.l, z.x) - G - w, yc]].concat(right + w <= col.l - G ? [[right, yc]] : [])
    const rightHalf = z.x + z.w / 2 > W / 2
    const over = rightHalf ? [[left, low], [right, low]] : [[right, low], [left, low]]
    return (rightHalf ? R.concat(Lf) : Lf.concat(R)).concat(over, [[cxz, low], [cxz, z.y + z.h + G], [cxz, z.y - G - h]])
  }
  const clearOf = (x, y, w, h) => x >= 0 && y >= 0 && x + w <= W && y + h <= H && (x + w <= z.x || z.x + z.w <= x || y + h <= z.y || z.y + z.h <= y)
  const find = (ls) => {
    for (let cur = ls; ;) {
      const { w, h } = tipSize(cur)
      for (const [x, y] of spots(w, h)) if (clearOf(x, y, w, h)) return { lines: cur, x, y }
      const k = dropLine(cur)
      if (k < 0) return null
      cur = cur.slice(0, k).concat(cur.slice(k + 1))
    }
  }
  const got = find(lines) || (short && find(short))
  if (got) return got
  // no clear spot in this band: the spot, moved into the band, that covers the least of the zone
  const { w, h } = tipSize(lines)
  let best = null
  for (const [x0, y0] of spots(w, h)) {
    const x = Math.max(0, Math.min(W - w, x0)), y = Math.max(0, Math.min(H - h, y0))
    const a = Math.max(0, Math.min(x + w, z.x + z.w) - Math.max(x, z.x)) * Math.max(0, Math.min(y + h, z.y + z.h) - Math.max(y, z.y))
    if (!best || a < best.a) best = { lines, x, y, a }
  }
  return { lines, x: best.x, y: best.y }
}

/** A tooltip; the one shown by opts.tip keeps the game's tooltip sprites while the budget ladder holds them back for
 *  the hidden ones (only it can be seen where :hover does not work). */
function shownTip(d, lines, shown) {
  return shown ? K.keepTex(TEX_LADDER[0], () => K.tooltip(d, 0, 0, lines)) : K.tooltip(d, 0, 0, lines)
}

/** One of Steve's items as a hotbar cell: its picture (look/items.js drawName, a block as the cube of its tiles), the
 *  game's stack count of this slot (n: at most a stack; the rest is in another slot or his inventory), and its tooltip
 *  (total: all he has). Null when there is no picture for it. */
function steveCell(id, n, total = n) {
  const pic = I.drawName(id, true)
  if (!pic) return null
  const name = I.itemName(id), shown = Math.min(Number(n) || 0, I.stackOf(id)), all = Math.max(shown, Number(total) || 0)
  return { item: pic, steve: id, count: shown > 1 ? String(shown) : null, tip: [{ t: name, color: K.C.white }, ...(all > shown ? [{ t: `${all} in his inventory`, color: K.C.gray, opt: true }] : []), { t: "From Steve's inventory", color: K.C.darkGray }], alt: `${name}${all > 1 ? ' ' + all : ''}` }
}

/** The selection frame and Steve's swap slot, once the world said what is in his hand (hand: { now, tl }; tl: his
 *  stroll's visits as [from %, to %, item] over D s, phased by seed as the world's loops are). The frame jumps between
 *  slots as the game's does (no glide). Without a hand (no world drawn): on the model's pickaxe, else the first slot. */
function handOverlay(d, P, plan, L, hand, tier, now, swapBase, live, items, noSwap = false) {
  const sx = (i) => L.hx + 3 + i * 20, sy = L.hy + 3
  const at = (id) => I.slotForHand(plan, id, tier)
  const pk = at('pickaxe-' + tier), rest = pk && !pk.swapped ? pk.i : 0
  // an item swapped in, as the game's hotbar shows it: its plain picture (the hotbar shows the drawn bow or the cast rod
  // only while it is in use; between his shots and casts it is the plain one), a block as the cube of its tiles.
  // noSwap 'swap' (the budget's step 'world.swap', hudSvg): the rod and the bow as his hand in the world holds them
  // (the cast rod, the drawn bow), whose pictures the band already has; true ('world.steve'): his slot keeps what it
  // held, and the frame still goes there
  const IN_USE = { fishingRod: 'fishingRodCast', bow: 'bowPull' }
  const pic = (id) => { const n = noSwap === true ? null : noSwap === 'swap' && IN_USE[id] && K.tex('item.' + IN_USE[id]) ? IN_USE[id] : I.drawName(id, true); return n ? K.item(d, n) : null }
  const one = (id, x) => { const h = pic(id); return h ? K.use(h, x, sy) : '' }
  const tl = live && hand && hand.tl && plan.swap >= 0 ? hand.tl : null
  if (!tl) {
    const s = hand && hand.now ? at(hand.now) : null
    const fi = s ? s.i : rest
    // a block he swapped in carries its stack count, as the game's slot does
    const n = s && s.swapped && items ? Math.min(Number(items[hand.now]) || 0, I.stackOf(hand.now)) : 0
    const cnt = n > 1 ? countFig(d, String(n), sx(s.i), sy, K.C.white) : ''
    return { frame: selFrame(L.hx - 1 + fi * 20, L.hy - 1, d), swap: s && s.swapped && noSwap !== true ? one(hand.now, sx(s.i)) + cnt : swapBase }
  }
  // his stroll: the frame's slot and the swap slot's item at each change, as step keyframes over the loop
  const ph = `animation-delay:-${((((now / 1000) + tl.seed) % tl.D) + tl.D) % tl.D}s`.replace(/(\.\d{3})\d+s$/, '$1s')
  const walkAt = at(tl.pick), wi = walkAt ? walkAt.i : rest
  const marks = [] // [%, frame slot, swapped item or null]
  // (when his pickaxe is not in the hotbar either, he swaps it back in for the walk)
  for (const [a, b, id] of tl.segs) { const s = at(id); marks.push([a, s ? s.i : wi, s && s.swapped ? id : null], [b, wi, walkAt && walkAt.swapped ? tl.pick : null]) }
  const U = [...new Set(marks.map((m) => m[2]).filter(Boolean))]
  const nowPct = ((((now / 1000) + tl.seed) % tl.D) + tl.D) % tl.D / tl.D * 100
  const frameAt = (p) => { let f = wi; for (const m of marks) if (m[0] <= p) f = m[1]; return f }
  const lastSwap = (p) => { let k = U.length ? U.indexOf(marks.filter((m) => m[2]).slice(-1)[0][2]) : -1; for (const m of marks) if (m[0] <= p && m[2]) k = U.indexOf(m[2]); return k }
  // (one keyframe per offset, the later change winning: a step's end and the next one's start often meet)
  const once = (list) => [...new Map(list.map(([p, v]) => [+(+p).toFixed(3), v])).entries()]
  const fk = once([[0, frameAt(0)], ...marks.map((m) => [m[0], m[1]])]).map(([p, i]) => `${p}%{transform:translate(${(i - rest) * 20}px,0)}`).join('')
  d.style(`@keyframes ${P}-fs{${fk}}`)
  const frame = `<g class="${P}-fs" transform="translate(${(frameAt(nowPct) - rest) * 20} 0)" style="animation:${P}-fs ${tl.D.toFixed(3)}s step-end infinite;${ph}">${selFrame(L.hx - 1 + rest * 20, L.hy - 1, d)}</g>`
  if (!U.length || noSwap === true) return { frame, swap: swapBase }
  // the swap slot: a strip of the items he swaps in, one slot wide, moved to the one in his hand at each swap
  const x0 = sx(plan.swap)
  const clip = d.add('swc', (id) => `<clipPath id="${id}"><rect x="${x0}" y="${sy}" width="18" height="18"/></clipPath>`)
  const sk = once([[0, lastSwap(0)], ...marks.filter((m) => m[2]).map((m) => [m[0], U.indexOf(m[2])])]).map(([p, k]) => `${p}%{transform:translate(${-k * 20}px,0)}`).join('')
  d.style(`@keyframes ${P}-st{${sk}}`)
  const strip = U.map((id, k) => one(id, x0 + k * 20)).join('')
  return { frame, swap: `<g clip-path="url(${clip})"><g class="${P}-st" transform="translate(${-lastSwap(nowPct) * 20} 0)" style="animation:${P}-st ${tl.D.toFixed(3)}s step-end infinite;${ph}">${strip}</g></g>` }
}

/** The selection frame: 24x23, drawn at the cell's x-1, y-1. */
function selFrame(x, y, d) {
  if (d && K.tex('hotbar.selection')) return K.use(K.texDef(d, 'hotbar.selection'), x, y)
  return `<path fill="#000" d="M${x} ${y}h24v23h-24zM${x + 1} ${y + 1}v21h22v-21z" fill-rule="evenodd"/>` +
    `<path fill="#FFFFFF" d="M${x + 1} ${y + 1}h22v2h-20v19h-2z"/><path fill="#C8C8C8" d="M${x + 23} ${y + 1}v21h-22v-2h20v-19z"/>` +
    `<path fill="#000" fill-opacity=".45" d="M${x + 3} ${y + 3}h18v17h-18zM${x + 4} ${y + 4}v15h16v-15z" fill-rule="evenodd"/>`
}

/** The hotbar: a light grey frame with dividers and a black edge; the nine floors are dark and see-through. */
/** Game set: the 182x22 hotbar from ONE imported 20px cell, placed nine times, and its two 1px end caps; each piece
 *  is defined once in <defs> (the whole strip would cost about 20,000 characters). A strip of another size is defined once whole. */
const HOTBAR = new WeakMap()
function hotbarPieces(s) {
  let p = HOTBAR.get(s); if (p) return p
    const periodic = s.w === 182 && s.h === 22 // 26.3's strip has stone noise that differs cell to cell; the first cell stands for all nine
  p = periodic ? { left: K.texCrop(s, 0, 0, 1, 22), cell: K.texCrop(s, 1, 0, 20, 22), right: K.texCrop(s, 181, 0, 1, 22) } : { whole: s }
  HOTBAR.set(s, p); return p
}
function hotbar(x, y, d) {
  const hs = d && K.tex('hotbar.bar')
  if (hs) {
    const p = hotbarPieces(hs)
    if (p.whole) return K.use(K.texDef(d, 'hotbar.bar'), x, y)
    const cell = K.texDef(d, 'hotbar.bar', p.cell, 'hotbar.cell')
    let s = K.use(K.texDef(d, 'hotbar.bar', p.left, 'hotbar.left'), x, y) + K.use(K.texDef(d, 'hotbar.bar', p.right, 'hotbar.right'), x + 181, y)
    for (let i = 0; i < 9; i++) s += K.use(cell, x + 1 + i * 20, y)
    return s
  }
  let holes = ''
  for (let i = 0; i < 9; i++) holes += `M${x + 2 + i * 20} ${y + 2}v18h18v-18z`
  // one strip: black edge, grey frame, 2px grey dividers shared by the cells, one dark see-through floor
  let s = `<path fill="#000" fill-opacity=".85" d="M${x} ${y}h182v22h-182zM${x + 1} ${y + 1}v20h180v-20z" fill-rule="evenodd"/>` +
    `<path fill="#8B8B8B" fill-opacity=".95" d="M${x + 1} ${y + 1}h180v20h-180z${holes}" fill-rule="evenodd"/>` +
    `<rect x="${x + 1}" y="${y + 1}" width="180" height="1" fill="#C6C6C6"/><rect x="${x + 1}" y="${y + 20}" width="180" height="1" fill="#555"/>` +
    `<path fill="#000" fill-opacity=".55" d="${holes}"/>`
  return s
}

/** The game's glint texture is used only when its pattern is small enough for the band's budget. */
function glintFits() { const g = K.tex('item.glint'); return !!g && K.texPaths(g).length <= GLINT_MAX }
export const GLINT_MAX = 9000
/** How long a gone cache bubble showed as the empty bubble (s), in an earlier version (the game's empty bubble now stays). */
export const EMPTY_S = 2
/** the held item's name, the game's 40 ticks (Gui.renderSelectedItemName at Notification Time 1.0): full
 *  while 10 ticks or more are left, then alpha = ticks left x 256 / 10 (of 255), a step a tick. */
export const HELD_MS = 2000
export const HELD_KEYS = '0%{opacity:1}' + Array.from({ length: 9 }, (_, j) => { const k = 31 + j; return `${(k * 2.5).toFixed(1)}%{opacity:${+(Math.min(255, Math.floor(((40 - k) * 256) / 10)) / 255).toFixed(3)}}` }).join('') + '100%{opacity:0}'
/** a toast, the game's (ToastManager): 600 ms in, eased by the square, 5 s once fully in
 *  (AdvancementToast.DEFAULT_DURATION_MS, Notification Time 1.0), 600 ms out: it starts out at 5.6 s, gone at 6.2 s. */
export const TOAST_MS = 6200
/** The square ease as a cubic Bezier (x = t, y = t squared exactly). */
const SQUARE = 'cubic-bezier(.333,0,.667,.333)'
/** How long Regeneration shows after the session refills (s); it blinks in its last 2 s, as the game's icons do near their end. */
export const REGEN_S = 10
/** an item that lands in a hotbar slot pops, the game's way (hud-numbers.md rows 9 and 10; 26.3's
 *  Hud.extractItemHotbar as the Horizon port draws it, its parity test run against the game's own Hud): popTime 5 when the
 *  stack grows, a tick less each tick, drawn with f = popTime - the partial tick, so f falls smoothly from 5 to 0 over 5
 *  ticks (0.25 s; Gentle twice as long); g = 1 + f / 5, the item (not its count) scaled 1/g wide and (g + 1)/2 tall round
 *  the slot's point (8, 12): half as wide and 1.5 times as tall at first. */
export const POP_MS = 250
export function popScale(f) { const g = 1 + Math.max(0, Math.min(5, f)) / 5; return [1 / g, (g + 1) / 2] }
/** The pop's keyframes: a stop every half tick (the width's 1/g is not straight in time; between stops it is off by less
 *  than a hundredth of a pixel), linear between. */
export const POP_KEYS = Array.from({ length: 11 }, (_, k) => { const [sx, sy] = popScale(5 - k / 2); return `${k * 10}%{transform:scale(${+sx.toFixed(4)},${+sy.toFixed(4)})}` }).join('')
/** Ultra starts: the golden apple's moment. The eat,
 *  32 ticks (1.6 s, minecraft.wiki Food: a golden apple is eaten in 1.6 s like other food; not stretched by Gentle, as the
 *  world's crumbs are not); then Absorption I's two gold hearts and Regeneration II for 100 ticks (5 s, minecraft.wiki
 *  Golden Apple), its heart wave and its icon, all of its 5 s inside its last 10, so the icon pulses the game's way. */
export const GOLD_EAT_MS = 1600
export const GOLD_REGEN_MS = 5000
/** The air row's timers (shown over a span of a picture's time, or from a moment on); exempt from Still: they keep their
 *  meaning. Written once a picture, where it uses them. */
/** Accessibility Settings > When Windows animations are off: Move anyway (opts.reducedMotion 'move'): the
 *  pictures carry no rule for the system's reduced motion, so Lively or Gentle plays even then. */
export function motionAnyway(opts) { return !!opts && opts.reducedMotion === 'move' }
const AW_CSS = (P) => `.${P}-aw{opacity:0;animation-name:${P}-aw;animation-timing-function:steps(1,end)}.${P}-ae{opacity:0;animation:${P}-aw .01s steps(1,end) forwards}@keyframes ${P}-aw{0%,100%{opacity:1}}`

/** An old reading's age in plain words: 25 min, 19 h, 3 days (minutes up to 90, hours up to 2 days). */
function ageWords(min) {
  const m = Math.round(Number(min))
  if (min === null || min === undefined || !Number.isFinite(m) || m < 0) return null
  return m < 90 ? `${Math.max(1, m)} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`
}

/** a keyframes rule written once in a picture's CSS; returns its name. */
function keyOnce(css, name, frames) { const k = `@keyframes ${name}{`; if (!css.some((c) => c.startsWith(k))) css.push(k + frames + '}'); return name }
/** Java's java.util.Random, the game's (Gui keeps one and seeds it with tickCount x 312871 every frame): the
 *  same picks as the game for the same tick. */
export function javaRandom(seed) {
  const M = (1n << 48n) - 1n
  let s = (BigInt(seed) ^ 0x5DEECE66Dn) & M
  const next = (bits) => { s = (s * 0x5DEECE66Dn + 0xBn) & M; return Number(s >> BigInt(48 - bits)) }
  return {
    /** java.util.Random.nextFloat: next(24) / 2^24 (the totem's offsets). */
    nextFloat() { return next(24) / 16777216 },
    nextInt(bound) {
      if ((bound & -bound) === bound) return Number((BigInt(bound) * BigInt(next(31))) >> 31n)
      let bits, val
      do { bits = next(31); val = bits % bound } while (bits - val + (bound - 1) > 0x7fffffff)
      return val
    },
  }
}
/** the low hearts' drops, heart by heart (0 the leftmost), for the ticks 0 to 19 of a 1 s loop: the
 *  game's renderHearts draws the hearts from the last to the first, each taking nextInt(2) px. */
let HEART_PICKS = null
export function heartPicks() {
  if (HEART_PICKS) return HEART_PICKS
  const out = Array.from({ length: 10 }, () => [])
  for (let t = 0; t < 20; t++) { const r = javaRandom(t * 312871); for (let l = 9; l >= 0; l--) out[l].push(r.nextInt(2)) }
  return (HEART_PICKS = out)
}
/** the food's hops, shank by shank (0 the rightmost, as renderFood draws them), at the ticks of `hops`
 *  hops (hop k at tick k x (3 x food + 1)): nextInt(3) - 1 px each, after the hearts' picks when they are low. */
export function foodPicks(food, lowHearts, hops = 4) {
  const out = Array.from({ length: 10 }, () => [])
  for (let k = 0; k < hops; k++) {
    const r = javaRandom((k * (3 * food + 1) * 312871) | 0)
    if (lowHearts) for (let l = 0; l < 10; l++) r.nextInt(2)
    for (let i = 0; i < 10; i++) out[i].push(r.nextInt(3) - 1)
  }
  return out
}
/** the empty bubbles' wobble, while all ten are empty (the game's drowning row; the band's cold cache).
 *  26.3's Hud.extractAirBubbles as the Horizon port has it, line by line (its parity test runs the game's own Hud; the
 *  NeoForge 26.3 patch keeps the line that draws AIR_EMPTY_SPRITE at yLineAir + wobbleYOffset): on an even tick each
 *  empty bubble moves nextInt(2) px down, the bubbles drawn right to left (0 the rightmost), from the one Random the hearts
 *  and the food used before them that tick: the hearts' picks when they are low (10), the food's on its hop tick (10).
 *  Ticks 0 to 19 of a 1 s loop, as the hearts' shake. Pure. */
export function wobblePicks(food, lowHearts) {
  const out = Array.from({ length: 10 }, () => [])
  for (let t = 0; t < 20; t++) {
    if (t % 2) { for (const o of out) o.push(0); continue }
    const r = javaRandom(t * 312871)
    if (lowHearts) for (let l = 0; l < 10; l++) r.nextInt(2)
    if (t % (3 * food + 1) === 0) for (let i = 0; i < 10; i++) r.nextInt(3)
    for (let i = 0; i < 10; i++) out[i].push(r.nextInt(2))
  }
  return out
}
/** Group 4: the Totem of Undying's activation as 26.x draws it (hud-numbers.md row 16: ScreenEffectRenderer,
 *  as Horizon's item_activation.rs ports it): 40 ticks, t = tick / 40 on the game's quintic, c = 10.25t^5 - 24.95t^4 +
 *  25.5t^3 - 13.8t^2 + 4t, a = c pi; the item at 0.8 scale, depth 10 - 9 sin a (from 10 out to 1 and back), drifting by its
 *  two random offsets x 0.3 x |sin 2a|, turned 900 |sin a| degrees about the upright and rocked 6 cos 8t degrees about
 *  the other two, in that order (translate, scale, Y, X, Z). The projection is the hand's, 70 degrees high [likely: the
 *  game's hand FOV], and the band is the screen. Drawn flat: the turn and the rocks are the orthographic squash and shear
 *  of the item (no perspective across the item itself). One pose a tick, 0 to 40: its centre (GUI px), k (the 16 px
 *  picture's scale), cy and cr (the cosines of the turn and the rock), sk (the shear the rock about X gives a turned
 *  item, degrees) and rot (the rock about Z in the picture's own y-down terms, degrees). The item's own fixed display turn
 *  (item/generated: 180 degrees about the upright [likely]) comes first: build draws it mirrored inside, so it shows its
 *  back while small and its face when close. Pure. */
export function totemPoses(W, H, offX, offY) {
  const T35 = Math.tan((35 * Math.PI) / 180), out = []
  for (let k = 0; k <= 40; k++) {
    const t = k / 40, t2 = t * t, t3 = t2 * t
    const a = (10.25 * t3 * t2 - 24.95 * t2 * t2 + 25.5 * t3 - 13.8 * t2 + 4 * t) * Math.PI
    const depth = 10 - 9 * Math.sin(a), ndc = (0.3 * Math.abs(Math.sin(a * 2))) / (depth * T35)
    const yaw = (900 * Math.abs(Math.sin(a)) * Math.PI) / 180, rock = (6 * Math.cos(t * 8) * Math.PI) / 180
    out.push({ x: W / 2 + offX * ndc * (W / 2), y: H / 2 - offY * ndc * (H / 2), k: (0.8 * (H / 2)) / (depth * T35) / 16, cy: Math.cos(yaw), cr: Math.cos(rock), sk: (Math.atan2(-Math.sin(rock) * Math.sin(yaw), Math.cos(rock)) * 180) / Math.PI, rot: -6 * Math.cos(t * 8) })
  }
  return out
}
/** "3 h 36 min", "2 d 5 h", "12 min": a time left in whole minutes, rounded up (the line never says 0 before it is
 *  there). Pure. */
export function timeLeftWords(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null
  const m = Math.max(1, Math.ceil(ms / 60000)), dd = Math.floor(m / 1440), hh = Math.floor((m % 1440) / 60), mm = m % 60
  return dd ? `${dd} d ${hh} h` : hh ? `${hh} h ${mm} min` : `${mm} min`
}
/** Group 8 (place C): the death screen's white line, "Back in 3 h 36 min; the week resets in 2 d 5 h" (short:
 *  the session's part only); null without the session's reset time. Pure. */
export function deathLeftLine(view, now, short = false) {
  const f = view && view.five, wk = view && view.week
  const back = f && has(f.resetMs) ? timeLeftWords(f.resetMs - now) : null
  if (!back) return null
  const week = !short && wk && has(wk.resetMs) && wk.resetMs > now ? timeLeftWords(wk.resetMs - now) : null
  return `Back in ${back}` + (week ? `; the week resets in ${week}` : '')
}
/** What a view is out of, by build's own rule: 'week' (the ban), 'session' (the death screen), or null. Pure. */
function outOf(view) {
  const f = (view && view.five) || { left: 0, unknown: true }
  const paying = !!(view && view.extra && view.extra.paying && !view.extra.out)
  if (!!(view && view.week) && !view.week.stale && clamp(view.week.left) === 0 && !paying && !f.poison) return 'week'
  return !f.unknown && !f.ultra && !f.poison && !f.refilled && !f.stale && clamp(f.left) === 0 && !paying ? 'session' : null
}
/** Is the band the ban's screen or the death screen (opts.show.deathScreen: false draws none)? Pure. */
export function outScreen(view, opts = {}) {
  const out = outOf(view)
  return out === 'week' || (out === 'session' && !(opts.show && opts.show.deathScreen === false))
}
/** When the death screen's time left next changes (its minute), so the band is drawn again then; null when the band
 *  shows no death screen for this view. The same rule as build's: the session out, the week not. Pure. */
export function deathLineNextAt(view, now) {
  const f = (view && view.five) || { left: 0, unknown: true }
  if (outOf(view) !== 'session' || !has(f.resetMs) || f.resetMs <= now) return null
  const r = (f.resetMs - now) % 60000
  return now + (r > 0 ? r : 60000) + 1
}
/** The terminal's day icon (7x7 on a dark 9x9 plate) beside the session figure. */
function dayIcon(day, x, y) {
  const P = {
    sun: ['#FFE34A', '..#.#..|.#####.|##ooo##|.#ooo#.|##ooo##|.#####.|..#.#..'],
    late: ['#FF9A3A', '.......|..###..|.#ooo#.|#ooooo#|#######|.......|.......'],
    moon: ['#DDE6F0', '..###..|.##....|##.....|##.....|##.....|.##....|..###..'],
    out: ['#8A8A8A', '#.....#|.#...#.|..#.#..|...#...|..#.#..|.#...#.|#.....#'],
  }[day]
  if (!P) return ''
  const [col, map] = P
  let s = `<rect x="${x - 1}" y="${y}" width="9" height="9" fill="#000" fill-opacity=".45"/>`
  map.split('|').forEach((row, j) => { for (let i = 0; i < 7; i++) if (row[i] !== '.') s += `<rect x="${x + i}" y="${y + 1 + j}" width="1" height="1" fill="${row[i] === 'o' ? K.mix(col, 1.3) : col}"/>` })
  return s
}

/** The toast showing now: [title, text, icon, agoMs], or null. Full draws its frame; Compact shows it as the action line. */
function toastData(view, opts, mo) {
  const t = opts.toast
  if (t && has(t.agoMs) && t.agoMs < TOAST_MS) return [t.title, t.text, t.icon || 'book', t.agoMs]
  // (the game's toast as he takes the dragon egg into his inventory: the goal 'The Next Generation'; the band is drawn
  // again at that moment: inventory.ts nextWorldChange)
  const eg = view.world && view.world.inv && view.world.inv.dragon, ego = eg && has(eg.got) ? Number(opts.now) - eg.got : NaN
  if (ego >= 0 && ego < TOAST_MS) return ['Goal Reached!', 'The Next Generation', 'dragonEgg', ego]
  if (has(mo.refillAgoMs) && mo.refillAgoMs < TOAST_MS) return ['Session refilled', 'Hearts are full again', 'bed', mo.refillAgoMs]
  if (has(mo.levelAgoMs) && mo.levelAgoMs < TOAST_MS) return ['Context compacted', `Level ${view.level || 0} now`, 'book', mo.levelAgoMs]
  return null
}

/** git.untracked is how many new files git does not track yet; their lines are not in added and removed. */
function newFilesLine(g) {
  const n = Math.floor(Number(g && g.untracked))
  return Number.isFinite(n) && n > 0 ? { t: `${n} new file${n > 1 ? 's' : ''} or folder${n > 1 ? 's' : ''} not counted`, color: K.C.gray, keep: true } : null
}
/** The toast as one action line with one colon: "Helper finished: Explore, 12 files read". */
function toastLine(title, text) { return `${title}: ${String(text).replace(': ', ', ')}` }
/** The game's tail cut: as many letters as fit in max px, then '...'. */
function tailCut(t, max) {
  t = String(t)
  while (t.length > 1 && K.textWidth(t.trimEnd() + '...') > max) t = t.slice(0, -1)
  return t.trimEnd() + '...'
}

// no counted item sits right of another counted one, so two counts never run together (the bed and the totem carry none)
// (the pile's two counts sit side by side in cells 8 and 9, as the game's stacks do; they show only at the narrowest bands)
export const ITEM_CELL = { pickaxe: 0, book: 1, bed: 2, ingot: 3, totem: 4, emerald: 5, grass: 7, cobble: 8 }
/** The readings' cells as the band draws them (the Inventory screen draws the same pictures and counts). */
export function hotbarCells(v, now, items) {
  const cells = Array(9).fill(null)
  const m = v.model || {}
  // Efficiency is the game's word for the effort; the line under it says it plainly (a short band drops Efficiency first)
  const effort = m.numeral ? [{ t: `Efficiency ${m.numeral}`, color: K.C.gray, opt: true }] : []
  // the effort on a line of its own (one long source line made the tooltip too wide to sit beside the slot in a small band)
  const effLine = m.effort ? [{ t: `Effort ${m.effort}${m.effortGuess ? ' (guessed)' : ''}`, color: K.C.gray }] : []
  const mname = m.name || 'Model'
  cells[ITEM_CELL.pickaxe] = { item: 'pickaxe-' + (m.tier || 'stone'), name: mname, nameColor: m.numeral ? K.C.aqua : K.C.white, glint: !!m.numeral, swing: v.working, tip: [{ t: mname, color: m.numeral ? K.C.aqua : K.C.white }, ...effort, ...effLine, { t: 'From the session', color: K.C.darkGray }], alt: `${mname}${m.numeral && m.effort ? ' effort ' + m.effort : ''}${v.working ? ', working' : ''}` }
  if (v.prompts > 0) cells[ITEM_CELL.book] = { item: 'book', count: v.prompts > 1 ? kfmt(v.prompts) : null, tip: [{ t: 'Book', color: K.C.white }, { t: `${v.prompts} prompt${v.prompts > 1 ? 's' : ''} this session` }, ...(v.moths || []).filter((t) => !/^\d+ prompts?$/.test(t)).slice(0, 3).map((t) => ({ t, color: K.C.gray, opt: true })), { t: 'From the transcript', color: K.C.darkGray }], alt: `${v.prompts} prompts` }
  if (v.cost > 0) cells[ITEM_CELL.ingot] = { item: 'ingot', count: v.cost > 1 ? kfmt(v.cost) : null, tip: [{ t: 'Gold Ingot', color: K.C.white }, { t: `$${v.cost} of usage this session` }, { t: 'From usage', color: K.C.darkGray }], alt: `$${v.cost} of usage` }
  if (v.extra && v.extra.dollars >= 1) {
    const out = !!v.extra.out
    cells[ITEM_CELL.emerald] = { item: 'emerald', count: v.extra.dollars > 1 ? kfmt(v.extra.dollars) : null, countColor: out ? K.C.gray : K.C.white, grey: out, tip: [{ t: 'Emerald', color: out ? K.C.gray : K.C.green }, { t: out ? 'Extra credits used up' : `$${v.extra.dollars} extra credits` }, { t: v.extra.paying && !out ? 'Paying now' : 'Not in use', color: v.extra.paying && !out ? K.C.green : K.C.gray }, { t: 'From limits.json', color: K.C.darkGray }], alt: out ? 'extra credits used up' : `$${v.extra.dollars} credits${v.extra.paying ? ', paying' : ''}` }
  }
  if (v.reset) {
    const r = v.reset === 'use' ? 'call' : v.reset
    const word = { held: 'Held for later', suggest: 'A limit is low: worth using soon', call: 'A limit is out: use it now' }[r] || 'Held for later'
    cells[ITEM_CELL.totem] = { item: 'totem', name: 'Totem of Reset', pulse: r === 'suggest' || r === 'call' ? r : null, spark: v.resetMark === 'pop', count: v.resetMark === 'last' ? '!' : null, countColor: K.C.red, tip: [{ t: 'Totem of Reset', color: K.C.yellow }, { t: word }].concat(v.resetMark === 'pop' ? [{ t: 'Just used: the limit is reset', color: K.C.green }] : v.resetMark === 'last' ? [{ t: 'Last day to use it', color: K.C.red }] : []).concat([{ t: 'From hungerbar.json', color: K.C.darkGray }]), alt: `reset ${r}${v.resetMark ? ', ' + (v.resetMark === 'pop' ? 'just used' : 'last day') : ''}` }
  }
  const c = v.cache || {}
  if (!v.working && has(c.endedAt) && (now - c.endedAt) / 1000 >= c.ttlS) cells[ITEM_CELL.bed] = { item: 'bed', tip: [{ t: 'Bed', color: K.C.white }, { t: `Idle ${Math.round((now - c.endedAt) / 60000)} min` }, { t: 'The cache is cold', color: K.C.gray }, { t: 'From the last reply', color: K.C.darkGray }], alt: 'idle' }
  // Grass = the lines added (cell 8), cobblestone = the lines removed (cell 9); the smaller is a part of
  // its block (pileOf). Their stack counts are the game's: white with its shadow, the exact figure, and only when the
  // readout beside the hotbar had no room for +added -removed (build clears them otherwise: the figure is on the band once)
  const pile = pileOf(v.git)
  if (pile) {
    const fresh = newFilesLine(v.git), files = v.git.files > 0 ? `${v.git.files} file${v.git.files > 1 ? 's' : ''} changed` : null
    const src = { t: 'From git', color: K.C.darkGray }
    const share = (n) => `${Math.round((100 * n) / pile.big)}% of ${pile.big}, as tall as its share`
    if (pile.add) cells[ITEM_CELL.grass] = { item: pile.addH < 8 ? 'slab-grass-' + pile.addH : 'grass', pile: true, count: String(pile.add), tip: [{ t: 'Grass Block', color: K.C.white }, { t: `${pile.add} line${pile.add > 1 ? 's' : ''} added` }, ...(pile.addH < 8 ? [{ t: share(pile.add), color: K.C.gray, opt: true }] : files ? [{ t: files, color: K.C.gray, opt: true }] : []), ...(fresh ? [fresh] : []), src], alt: `${pile.add} lines added` }
    if (pile.del) cells[ITEM_CELL.cobble] = { item: pile.delH < 8 ? 'slab-cobble-' + pile.delH : 'cobble', pile: true, count: String(pile.del), tip: [{ t: pile.delH < 8 ? 'Cobblestone Slab' : 'Cobblestone', color: K.C.white }, { t: `${pile.del} line${pile.del > 1 ? 's' : ''} removed` }, ...(pile.delH < 8 ? [{ t: `Fewer than added (${pile.add})`, color: K.C.gray, opt: true }] : []), src], alt: `${pile.del} lines removed` }
  }
  // Hotbar items: each one can be turned off (its cell stays empty). The grass row turns off the whole pile (grass and cobblestone).
  if (items) for (const [k, i] of Object.entries(ITEM_CELL)) if (items[k] === false || (k === 'cobble' && items.grass === false)) cells[i] = null
  return cells
}

/**
 * The readings as the Inventory screen's Statistics tab shows them (the readings go only there: a
 * grey panel of names and values in two columns): [name, value, reading] in the hotbar's old
 * order. A reading with nothing to show says so ('none yet'); items (Options' rows for the readings) leaves one out.
 * Pure.
 */
export function statRows(v, now, items) {
  const on = (k) => !items || items[k] !== false
  const rows = []
  const m = v.model || {}
  const tierWord = m.tier ? I.TIER_NAME[m.tier] : null
  if (on('pickaxe')) rows.push(['Model', m.name ? `${m.name}${tierWord ? ` (${tierWord})` : ''}${m.effort ? `, effort ${m.effort}` : ''}` : 'not read yet', 'pickaxe'])
  if (on('book')) rows.push(['Prompts sent', v.prompts > 0 ? String(v.prompts) : 'none yet', 'book'])
  const c = v.cache || {}
  if (on('bed')) {
    const left = has(c.endedAt) && has(c.ttlS) ? Math.round(c.ttlS - (now - c.endedAt) / 1000) : null
    rows.push(['Cache', v.working ? 'in use' : left === null ? 'not read yet' : left > 0 ? `warm for ${left >= 60 ? Math.round(left / 60) + 'm' : left + 's'}` : `cold, idle ${Math.round((now - c.endedAt) / 60000)} min`, 'bed'])
  }
  if (on('ingot')) rows.push(['Money spent', v.cost > 0 ? '$' + v.cost : '$0', 'ingot'])
  if (on('totem')) {
    const r = v.reset === 'use' ? 'call' : v.reset
    rows.push(['Reset totem', !r ? 'none' : ({ held: 'held for later', suggest: 'worth using soon', call: 'use it now' }[r] || 'held for later') + (v.resetMark === 'pop' ? ', just used' : v.resetMark === 'last' ? ', last day' : ''), 'totem'])
  }
  if (on('emerald')) rows.push(['Extra credits', v.extra && v.extra.dollars >= 1 ? (v.extra.out ? 'used up' : '$' + v.extra.dollars + (v.extra.paying ? ', paying' : '')) : 'none', 'emerald'])
  const g = v.git || null
  if (on('grass')) {
    rows.push(['Lines added', g && Number.isFinite(g.added) ? String(g.added) : 'none yet', 'grass'])
    rows.push(['Lines removed', g && Number.isFinite(g.removed) ? String(g.removed) : 'none yet', 'cobble'])
  }
  return rows
}

// ---------- the ground behind the HUD ----------
/** In-game menus since 1.20.5: the world, blurred, under a dark wash (not the old dirt). */
export function worldBackdrop(d, W, H) {
  const fid = d.add('blur', (id) => `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.5"/></filter>`)
  return `<g filter="url(${fid})">${ground(d, W, H, 'world', 'dark', { five: { left: 62 } }, 0, false, () => '', { tick: 6000 })}</g><rect width="${W}" height="${H}" fill="#000" fill-opacity=".45"/>`
}

function ground(d, W, H, kind, mode, view, now, live, loop, opts = {}) {
  const light = mode === 'light', auto = mode === 'auto', P = d.p
  // auto: the dark ground, and the light one under the picture's own prefers-color-scheme (once /hb probe said it works)
  const lightCss = (rules) => auto ? `<style>@media (prefers-color-scheme:light){${rules}}</style>` : ''
  if (kind === 'plain') return `<rect${auto ? ` class="${P}-gp"` : ''} width="${W}" height="${H}" fill="${light ? '#C6C6C6' : '#404040'}"/>` + lightCss(`.${P}-gp{fill:#C6C6C6}`)
  // the world behind the chat: the band keeps only the HUD, over the app's own band ground, darkened a little so the
  // game's figures keep the dark ground they are drawn for (what lies behind the band shows through)
  // ('footprint' leaves its mark for build, which lays the wash behind the HUD's parts once they are
  // placed; 'plates' keeps the box, which a light-mode rule takes away)
  if (kind === 'clear' && opts._clear === 'footprint') return FP_MARK
  const wash = Number.isFinite(opts.wash) ? clamp(opts.wash * 100) / 100 : CLEAR_WASH
  if (kind === 'clear' && !wash) return ''
  if (kind === 'clear') return `<rect${opts._clear === 'plates' ? ` class="${P}-cw"` : ''} width="${W}" height="${H}" fill="#000" fill-opacity="${wash}"/>`
  if (kind === 'dirt') return `<rect${auto ? ` class="${P}-gd"` : ''} width="${W}" height="${H}" fill="url(${K.texPattern(d, 'dirt', light ? 0.55 : 0.25, 32)})"/>` +
    (auto ? `<rect class="${P}-gl" width="${W}" height="${H}" fill="url(${K.texPattern(d, 'dirt', 0.55, 32)})" style="display:none"/>` + lightCss(`.${P}-gd{display:none}.${P}-gl{display:inline!important}`) : '')
  // world: the game's sky (skyTick: the 5-hour session is the day) over a side-on strip of blocks
  const gy = H - 20 // the grass line runs behind the hotbar
  const parts = { ...(opts._sky || { clouds: true, stars: true }) }
  if (opts.clouds === false) parts.clouds = false // Clouds: OFF
  const sk = skyLayer(d, W, gy, H, view, opts, now, live, loop, parts)
  let s = sk.svg
  // the band's own ground (build passes _worldMark): the Far world, drawn by build once it knows the lanes, in this spot.
  // Every other caller (the screens' blurred backdrop) keeps the plain strip of blocks below.
  if (opts._worldMark && (!opts.world || opts.world.scale !== 'near')) { opts._worldMark.sk = sk; return s + WORLD_MARK }
  const gs =K.texPattern(d, 'grassSide'), dt = K.texPattern(d, 'dirt'), st = K.texPattern(d, 'stone'), lg = K.texPattern(d, 'log'), lv = K.texPattern(d, 'leaves'), wa = K.texPattern(d, 'water')
  const hill = K.mix('#4E7A3A', 0.2 + 0.8 * sk.S.b)
  s += `<rect x="0" y="${gy - 6}" width="${W}" height="6" fill="${hill}" fill-opacity=".55"/><rect x="${Math.floor(W * 0.3)}" y="${gy - 10}" width="${Math.floor(W * 0.18)}" height="4" fill="${hill}" fill-opacity=".45"/>`
  s += `<rect x="0" y="${gy}" width="${W}" height="16" fill="url(${gs})"/><rect x="0" y="${gy + 16}" width="${W}" height="${H}" fill="url(${dt})"/>`
  const tx = 16
  s += `<rect x="${tx + 16}" y="${gy - 48}" width="16" height="48" fill="url(${lg})"/><rect x="${tx}" y="${gy - 80}" width="48" height="32" fill="url(${lv})"/><rect x="${tx + 16}" y="${gy - 96}" width="16" height="16" fill="url(${lv})"/>`
  s += `<rect x="${W - 64}" y="${gy + 2}" width="48" height="14" fill="url(${wa})" fill-opacity=".85"/><rect x="${W - 80}" y="${gy + 16}" width="80" height="${H}" fill="url(${st})"/>`
  // the veil lies on the blocks only; the sky keeps the game's colours in both modes
  const vf = `${auto ? `class="${P}-gv" ` : ''}fill="${light ? '#FFFFFF' : '#000000'}" fill-opacity="${light ? 0.35 : 0.55}"`
  s += `<path d="M0 ${gy - 6}h${W}V${H}H0zM${tx} ${gy - 80}h48v32h-48zM${tx + 16} ${gy - 96}h16v16h-16zM${tx + 16} ${gy - 48}h16v42h-16zM${Math.floor(W * 0.3)} ${gy - 10}h${Math.floor(W * 0.18)}v4h-${Math.floor(W * 0.18)}z" ${vf}/>`
  s += lightCss(`.${P}-gv{fill:#FFF;fill-opacity:.35}`)
  return s
}

// ---------- the pile, the pull request, the terrain's tooltip, the readout's plan ----------
/** The larger count is a whole block, the smaller one a part of its block. Cobblestone uses the game's
 *  own Cobblestone Slab (a real item, always half a block). Grass has no slab in the game, so the grass block is cut
 *  to its share in 2 px steps (2, 4, 6 of 8): the terminal's picture, not a game item. At 7/8 or more of the larger
 *  count the smaller one is a whole block too. null with no counts. */
function pileOf(g) {
  if (!g || !has(g.added)) return null
  const add = Math.max(0, Math.floor(Number(g.added) || 0)), del = Math.max(0, Math.floor(Number(g.removed) || 0))
  if (!add && !del) return null
  const big = Math.max(add, del)
  const addH = !add ? 0 : add === big || add / big >= 0.875 ? 8 : Math.max(2, Math.min(6, Math.round((add / big) * 4) * 2))
  const delH = !del ? 0 : del === big || del / big >= 0.875 ? 8 : 4
  return { add, del, addH, delH, big }
}
/** '#128', then the checks (gold running, green passed, red failed), then at most one more mark (a
 *  conflict, changes requested, a draft, approved); merged all light purple, closed all dark grey. A stale reading
 *  is all grey. Segments [{ t, color }]; { t: ' ' } is a space. */
function prSegs(p) {
  const st = p.state || 'open'
  const grey = (segs) => (p.stale ? segs.map((s) => (s.t === ' ' ? s : { ...s, color: K.C.gray })) : segs)
  if (st === 'merged') return grey([{ t: '#' + p.n, color: K.C.lightPurple }])
  if (st === 'closed') return [{ t: '#' + p.n, color: K.C.darkGray }]
  const marks = []
  const ck = { running: ['●', K.C.gold], passed: ['✓', K.C.green], failed: ['×', K.C.red] }[p.checks]
  if (ck) marks.push({ t: ck[0], color: ck[1] })
  const more = p.conflict ? ['‼', K.C.red] : p.review === 'changes' ? ['±', K.C.gold] : p.draft ? ['◌', K.C.gray] : p.review === 'approved' ? ['✓', K.C.green] : null
  if (more) marks.push({ t: more[0], color: more[1] })
  return grey([{ t: '#' + p.n, color: p.draft ? K.C.gray : K.C.white }].concat(marks.length ? [{ t: ' ' }, ...marks] : []))
}
function prTip(p) {
  const st = p.state || 'open'
  const head = { t: `Pull Request #${p.n}`, color: st === 'merged' ? K.C.lightPurple : st === 'closed' ? K.C.gray : K.C.white }
  const src = { t: `From gh${p.age ? ', ' + p.age : ''}`, color: K.C.darkGray }
  const old = p.stale ? [{ t: 'Greyed: an old reading', color: K.C.gray, keep: true }] : []
  if (st === 'merged') return [head, { t: `Merged${p.when ? ' ' + p.when : ''}` }, ...old, ...(p.title ? [{ t: String(p.title), color: K.C.gray, opt: true }] : []), src]
  if (st === 'closed') return [head, { t: 'Closed, not merged' }, ...old, ...(p.title ? [{ t: String(p.title), color: K.C.gray, opt: true }] : []), src]
  const c = p.counts || {}
  const ck = p.checks === 'running' ? { t: `Checks running: ${c.done ?? '?'} of ${c.total ?? '?'} done`, color: K.C.gold } : p.checks === 'passed' ? { t: `Checks passed: ${c.total ?? '?'} of ${c.total ?? '?'}`, color: K.C.green } : p.checks === 'failed' ? { t: `Checks failed: ${c.failed ?? '?'} of ${c.total ?? '?'}`, color: K.C.red } : { t: 'No checks', color: K.C.gray }
  const more = p.conflict ? { t: 'Conflicts with the base branch', color: K.C.red } : p.review === 'changes' ? { t: 'Changes requested', color: K.C.gold } : p.draft ? { t: 'Draft', color: K.C.gray } : p.review === 'approved' ? { t: 'Approved', color: K.C.green } : { t: 'Waiting for review', color: K.C.gray }
  return [head, ck, { ...more, keep: true }, ...old, src]
}
/** The tooltip of the world's terrain columns (world.js terrainColumn). */
function terrainTip(T) {
  const commits = T.cols.filter((c) => c.kind === 'commit').length, gold = T.cols.filter((c) => c.crowned).length, busiest = Math.max(0, ...T.cols.map((c) => c.total))
  // gold only where Steve placed a gold block he had (world.js terrainColumn): the line says how many of the commits
  const what = !commits ? 'No commits' : gold === commits ? `${commits} commit${commits > 1 ? 's' : ''} (the gold)` : `${commits} commit${commits > 1 ? 's' : ''}, ${gold || 'no'} gold from Steve`
  const span = T.span * 15, when = span % 60 ? `${span} min` : `${span / 60} hour${span > 60 ? 's' : ''}`
  return [{ t: 'Terrain', color: K.C.white }, { t: `The last ${when}, 15 min a column` }, { t: busiest ? `The tallest: ${busiest} lines` : 'No lines changed', color: K.C.gray, opt: true }, { t: what, color: commits ? K.C.gold : K.C.gray, keep: true }, { t: 'From git', color: K.C.darkGray }]
}
/** What the git readout right of the hotbar draws, as segments: the branch, the pull request inline
 *  after it (opts.prAt 'above': over the food row's end instead), and +added -removed. When it does not fit:
 *  the counts go first (the pile in the hotbar carries them then), then the branch is cut (to 4 letters and the
 *  game's '...'), then the pull request's extra mark, then the pull request drops to its first mark, then it goes;
 *  the branch's stub goes last. null with no git. */
function readoutPlan(view, W, L, opts, ctxRight = 0) {
  const g = view.git
  if (!g || !(g.branch || has(g.added))) return null
  const tc = { clean: K.C.green, changes: K.C.yellow, untracked: K.C.aqua, conflict: K.C.red }[g.tree] || K.C.white
  const room = W - (L.hx + 182) - 6 - ctxRight
  const wOf = (segs) => Math.max(0, segs.reduce((a, sg) => a + K.textWidth(sg.t) + 1, 0) - 1)
  const nums = has(g.added) ? [{ t: `+${g.added || 0}`, color: K.C.green }, { t: ' ' }, { t: `-${g.removed || 0}`, color: K.C.red }] : []
  const pr = g.pr && opts.pr !== false && has(g.pr.n) ? g.pr : null
  const prAll = pr ? prSegs(pr) : []
  const above = opts.prAt === 'above'
  if (room <= 24) return { tc, line: [], above: [], pr: null, prText: '', prX: 0, lineW: 0, pileCounts: !!nums.length }
  const full = g.branch || ''
  let br = full, prs = prAll, showNums = !!nums.length, line = []
  const join = (...parts) => parts.filter((p) => p.length).reduce((a, p) => (a.length ? a.concat([{ t: ' ' }], p) : p), [])
  const make = () => { line = above ? join(br ? [{ t: br, color: tc }] : [], showNums ? nums : []) : join(br ? [{ t: br, color: tc }] : [], prs, showNums ? nums : []) }
  const fits = () => wOf(line) <= room
  // the branch, whole when it fits, else cut to what fits (never under 4 letters) with the game's '...'
  const cut = () => {
    br = full; make(); if (fits() || !full) return
    const rest = wOf(line) - K.textWidth(full)
    while (br.length > 4 && K.textWidth(br + '...') + rest > room) br = br.slice(0, -1)
    if (br !== full) br += '...'
    make()
  }
  make()
  if (!fits() && showNums) { showNums = false; make() }
  if (!fits()) cut()
  const marks = prAll.slice(2) // [#n, ' ', ...marks]
  if (!fits() && !above && marks.length > 1) { prs = prAll.slice(0, 3); cut() } // the extra mark goes, the checks stay
  if (!fits() && !above && marks.length) { prs = [marks[0]]; cut() } // the pull request drops to its first mark
  if (!fits() && !above && prs.length) { prs = []; cut() }
  if (!fits()) { br = ''; make() } // a stub under 4 letters says nothing
  if (!fits()) line = []
  const shownPr = above ? prAll : prs
  const prText = shownPr.map((sg) => sg.t).join('')
  const prX = !above && prs.length && line.length ? (br ? K.textWidth(br) + 6 : 0) : 0
  return { tc, line, above: above && pr ? prAll : [], pr: shownPr.length && (above || line.length) ? pr : null, prText, prX, lineW: wOf(line), pileCounts: !!nums.length && !showNums }
}
