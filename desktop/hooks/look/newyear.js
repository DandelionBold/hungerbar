// New Year. The band's action bar counts the
// last hour down, then says Happy New Year!; the world behind the chat shoots the game's fireworks. Pure ES module: the
// midnight comes in (hooks/options.ts seasonOf, newYearOf; a demo names its own), nothing here reads a clock.
//
// The game's numbers. [wiki] minecraft.wiki; [likely] the game's code as known, not confirmed there (the particle counts it
// gives, 98, 387 and 266, are what these shapes come to):
//   the rocket [wiki: Firework Rocket]: starts at 0.05 blocks a tick, 0.04 more each tick, no gravity; it lives
//     10 x (gunpowder + 1) + 0..5 + 0..6 ticks, so it bursts 8 to 20, 18 to 34 or 32 to 52 blocks up; a white spark a tick
//     falls behind it at half its speed [likely]; its item's picture, facing you, half a block big [likely]
//   the burst: a small ball of 98 sparks, a large one of 386, a star of 121, a creeper's face of 265, a burst of 70 thrown
//     upward; a spark leaves at 0.25 blocks a tick (small) or 0.5, keeps 91% of its speed a tick, falls 0.004 a tick more
//     each tick, lives 48 to 59 ticks, fades from half its life to half its strength, shrinks as its picture goes from
//     spark_7 to spark_0 [likely]; a flash of the star's first colour, 14 blocks wide, for 4 ticks [likely]
//   the colours: the dyes' firework colours [wiki: Dye, Firework color code]
//   the action bar: a line stands 3 s and fades over its last second, as the band's news line does; a line sent again each
//     second stands, which is how a map counts down
//   the title [wiki: Commands/title]: big words in the middle of the screen, over everything: the title at 4 times the GUI's
//     text size, its top 10 of its own font pixels over the middle, the subtitle at 2 times, 5 of its own under it [likely];
//     it fades in for 10 ticks, stays 70 and fades out for 20 unless told other times. A map's countdown sends a number
//     each second with no fade, the last ones red
import * as K from './kit.js'

const MIN = 60_000, SEC = 1000
/** A block of the world, GUI px (look/world.js B). */
const B = 8
/** The countdown starts this long before midnight. */
export const COUNT_MS = 60 * MIN
/** The minutes left at which the action bar says so, 3 s each: more often as midnight comes. The last minute counts each
 *  second. (In Compact the action bar shares its row with the air bubbles, which step aside while a line shows: a line that
 *  stood the whole hour would hide the prompt cache for it.) */
export const MARKS = [60, 45, 30, 20, 15, 10, 9, 8, 7, 6, 5, 4, 3, 2]
export const MARK_MS = 3 * SEC
/** "Happy New Year!" stands as long as the last minute's count did. */
export const HAPPY_MS = MIN
/** A picture holds what starts this soon after it, so a late redraw on a busy PC still counts and bursts on time. */
export const AHEAD_MS = 65 * SEC
/** The game's yellow (the splash "Happy new year!" its title screen shows on 1 January is yellow). */
const YELLOW = K.C.yellow

/** The New Year's midnight this picture is about (epoch ms), or null on every other day: a demo's own first. */
export function newYearIn(opts, view) {
  const wo = (opts && opts.world) || {}, vw = (view && view.world) || {}
  const s = view && view.demo && vw.season ? vw : wo.season ? wo : vw
  return s.season === 'newyear' && Number.isFinite(s.newYear) ? s.newYear : null
}
/** The stages of the fireworks, from midnight: everyone's at once for ten minutes, now and then for the rest of the hour,
 *  then a rocket a minute until 1 January ends. cycle: s from one rocket of a tube to its next; hold: how many bursts
 *  stand still where nothing may move (the first ones, which never lie over each other). */
export const STAGES = [
  { from: 0, to: 10 * MIN, cycle: 7, hold: 5 },
  { from: 10 * MIN, to: 60 * MIN, cycle: 14, hold: 2 },
  { from: 60 * MIN, to: 24 * 60 * MIN, cycle: 120, hold: 1 },
]
/** The next moment the pictures must be drawn again by themselves (a line begins or ends, a stage of the fireworks begins, 1
 *  January is over), after now; null when there is none. T: the midnight. */
export function newYearNextAt(T, now) {
  if (!Number.isFinite(T)) return null
  const ts = [...MARKS.flatMap((m) => [T - m * MIN, T - m * MIN + MARK_MS]), T - MIN, T, T + HAPPY_MS, ...STAGES.map((s) => T + s.to)].filter((t) => t > now)
  return ts.length ? Math.min(...ts) : null
}

// ---------- the action bar ----------
/** The minutes' line now: { text, agoMs } as the band's news line, or null. */
export function markLine(T, now) {
  const m = MARKS.find((q) => now >= T - q * MIN && now < T - q * MIN + MARK_MS)
  return m === undefined ? null : { text: m === 60 ? 'New Year in 1 hour' : `New Year in ${m} minutes`, agoMs: now - (T - m * MIN) }
}
/** The standing lines a picture drawn now holds: the last minute's count and the greeting, each [from, to) in ms from now
 *  (from under 0: it began before), none before `free` ms from now (another line has the row until then). live false (Motion:
 *  Still): only the one of this moment. front: the title counts the last ten seconds in the middle of the screen and says the
 *  greeting there, so the lines leave that time to it (each in its own span of the picture's time, in Still too: nothing
 *  draws the band again for it). */
export function standing(T, now, live, free = 0, front = false) {
  return [{ kind: 'count', from: T - MIN - now, to: (front ? T - TITLE_FROM * SEC : T) - now }, { kind: 'happy', from: (front ? T + TITLE_MS : T) - now, to: T + HAPPY_MS - now }]
    .map((s) => (free > 0 && s.from < free ? { ...s, from: free } : s))
    .filter((s) => s.to > Math.max(0, s.from) && s.from <= (live || front ? AHEAD_MS : 0))
}
export const HAPPY = 'Happy New Year!', COUNT = 'New Year in ', SOON = 'New Year in under a minute'
const adv = (s) => [...s].reduce((n, ch) => n + K.glyphAdvance(ch), 0)
/** A standing line at y, centred on cx: its picture for this drawing. The count's seconds roll by CSS inside the one
 *  picture, phased by the clock, so nothing is drawn again for them: a strip of the figures behind a window a figure high, a
 *  step a second for the ones and a step every ten for the tens. still: no movement; plain: the system's reduced motion may
 *  stop the figures, so the words without them stand by for it. backing(text): the line's dark plate. */
export function standingLine(d, s, cx, y, { T, now, live, plain, backing }) {
  const P = d.p, text = (t, x, color) => K.text(t, x, y, { defs: d, color })
  const at = (t) => cx - Math.floor(K.textWidth(t) / 2)
  if (s.kind === 'happy') return backing(HAPPY) + text(HAPPY, at(HAPPY), YELLOW)
  const words = () => backing(SOON) + text(SOON, at(SOON), K.C.white)
  if (!live) return words()
  // "New Year in 0:59": the words white, the time yellow, as the death screen's respawn line
  const x0 = at(COUNT + '0:59'), xt = x0 + adv(COUNT), x10 = xt + adv('0:'), x1 = x10 + K.glyphAdvance('5')
  // the strip: 0, 9, 8 ... 1, 0, each 10 px under the last
  const strip = d.add('nyd', (id) => `<g id="${id}">${[0, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((n, i) => K.use(K.glyph(d, String(n)), 0, i * 10)).join('')}</g>`)
  const clip = d.add('nyc', (id) => `<clipPath id="${id}"><rect x="${x10}" y="${y}" width="${2 * K.glyphAdvance('5') + 1}" height="9"/></clipPath>`)
  const e = (now - (T - MIN)) / SEC // seconds into the last minute (under 0: before it)
  d.style(`.${P}-nyo{animation:${P}-nyo 10s steps(10) ${(-e).toFixed(2)}s infinite}.${P}-nyt{animation:${P}-nyt 60s steps(6) ${(1 - e).toFixed(2)}s both}` +
    `@keyframes ${P}-nyo{0%{transform:translateY(0)}100%{transform:translateY(-100px)}}@keyframes ${P}-nyt{0%{transform:translateY(-50px)}100%{transform:translateY(-110px)}}`)
  const fig = (cls, x) => `<g class="${P}-${cls}">${K.use(strip, x + 1, y + 1, `fill="${K.shadowOf(YELLOW)}"`)}${K.use(strip, x, y, `fill="${YELLOW}"`)}</g>`
  const win = (a, b, inner) => `<g class="${P}-aw" style="animation-delay:${a.toFixed(2)}s;animation-duration:${(b - a).toFixed(2)}s">${inner}</g>`
  const run = backing(COUNT + '0:59') + text(COUNT.trim(), x0, K.C.white) +
    (e < 1 ? win(-e, 1 - e, text('1:00', xt, YELLOW)) : '') + win(1 - e, 60 - e, text('0:', xt, YELLOW) + `<g clip-path="url(${clip})">${fig('nyt', x10)}${fig('nyo', x1)}</g>`)
  if (!plain) return run
  d.style(`.${P}-nys{display:none}@media (prefers-reduced-motion:reduce){.${P}-nys{display:inline}.${P}-nyr{display:none}}`)
  return `<g class="${P}-nyr">${run}</g><g class="${P}-nys">${words()}</g>`
}

// ---------- the title ----------
/** The title counts from this many seconds before midnight. */
export const TITLE_FROM = 10
/** The game's default times (10, 70 and 20 ticks), for the greeting. */
export const TITLE_IN = 500, TITLE_STAY = 3500, TITLE_OUT = 1000
export const TITLE_MS = TITLE_IN + TITLE_STAY + TITLE_OUT
/** The title's and the subtitle's size, in GUI px a font pixel, and where their tops lie from the screen's middle (each in
 *  its own font pixels). */
export const TITLE_K = 4, SUB_K = 2, TITLE_Y = -10, SUB_Y = 5
/** The greeting's fade is drawn again this often (two ticks). */
export const FADE_STEP = 100
/** The year a midnight begins: a demo's midnight, on any day, says the year to come. Pure but for the time zone. */
function yearOf(T) {
  const d = new Date(T)
  return d.getMonth() === 0 && d.getDate() === 1 ? d.getFullYear() : d.getFullYear() + 1
}
/** Every title of a New Year, each [from, to) (epoch ms): 10 to 4 in the game's yellow, 3, 2, 1 in its red, then the greeting
 *  in its gold with the year under it in white. fade: with the game's default times; the others just change. */
export function titlesOf(T) {
  const out = []
  for (let n = TITLE_FROM; n > 0; n--) out.push({ text: String(n), color: n > 3 ? K.C.yellow : K.C.red, sub: null, from: T - n * SEC, to: T - (n - 1) * SEC, fade: false })
  out.push({ text: HAPPY, color: K.C.gold, sub: String(yearOf(T)), from: T, to: T + TITLE_MS, fade: true })
  return out
}
/** Is a title on, or due within AHEAD_MS? */
export const titleNear = (T, now) => Number.isFinite(T) && now >= T - TITLE_FROM * SEC - AHEAD_MS && now < T + TITLE_MS
/** The title of this moment with how strongly it shows (alpha, 0 to 1), or null. still: no fade. */
export function titleAt(T, now, still = false) {
  if (!titleNear(T, now)) return null
  const t = titlesOf(T).find((q) => now >= q.from && now < q.to)
  if (!t) return null
  const age = now - t.from, step = (ms) => Math.floor(ms / FADE_STEP) + 1
  const alpha = !t.fade || still ? 1 : age < TITLE_IN ? step(age) / (TITLE_IN / FADE_STEP) : age < TITLE_IN + TITLE_STAY ? 1 : 1 - step(age - TITLE_IN - TITLE_STAY) / (TITLE_OUT / FADE_STEP + 1)
  return { ...t, alpha: Math.round(alpha * 100) / 100 }
}
/** When the title next changes (a number, the greeting, a step of its fade, its end), after now; null when no title is on or
 *  near. */
export function titleNextAt(T, now, still = false) {
  if (!titleNear(T, now)) return null
  const ts = [...titlesOf(T).map((t) => t.from), T + TITLE_MS]
  if (!still) for (let ms = FADE_STEP; ms < TITLE_MS; ms += FADE_STEP) if (ms <= TITLE_IN || ms >= TITLE_IN + TITLE_STAY) ts.push(T + ms)
  const after = ts.filter((t) => t > now)
  return after.length ? Math.min(...after) : null
}
/** The same titles in the world behind the chat, large, one in each free lane beside the chat column, at the height of the
 *  one in front; each in its own span of the picture's time, so one picture counts them all; '' when none is on or near.
 *    lay: the window's layout. live false (Motion: Still), and the system's reduced motion unless anyway: no fade; the numbers
 *    change all the same (a timer, not a movement: their classes do not begin with the prefix the picture's still rule stops).
 *  Their size: the game's title on a screen of this size (4 at GUI scale 4, 8 of the picture's px a font pixel), less where
 *  the lane is too narrow for the words. */
export const LANE_K = 8
export function titles(d, lay, { T, now, live, anyway = false }) {
  if (!titleNear(T, now)) return ''
  const P = d.p + 'x', seen = lay.view / 2, mid = Math.round(lay.H / 2) + 13
  const lanes = [[Math.max(0, lay.M - seen), lay.hide[0]], [lay.hide[1], Math.min(lay.W, lay.M + seen)]]
  let out = '', fades = false
  for (const t of titlesOf(T)) {
    if (t.to <= now || t.from > now + AHEAD_MS) continue
    let g = ''
    for (const [a, b] of lanes) {
      const k = Math.min(LANE_K, Math.floor((b - a - 8) / (K.textWidth(t.text) + 1)))
      if (k < 2) continue
      const cx = Math.round((a + b) / 2), s = Math.floor(k / 2)
      g += K.text(t.text, cx, mid + TITLE_Y * k, { defs: d, scale: k, align: 'center', color: t.color })
      if (t.sub) g += K.text(t.sub, cx, mid + SUB_Y * s, { defs: d, scale: s, align: 'center' })
    }
    if (!g) continue
    const fade = t.fade && live
    fades ||= fade
    out += `<g class="${P}-${fade ? 'tf' : 'tw'}" style="animation-delay:${((t.from - now) / SEC).toFixed(2)}s;animation-duration:${((t.to - t.from) / SEC).toFixed(2)}s">${g}</g>`
  }
  if (!out) return ''
  d.style(`.${P}-tw{opacity:0;animation-name:${P}-tw;animation-timing-function:steps(1,end)}@keyframes ${P}-tw{0%,100%{opacity:1}}`)
  if (fades) d.style(`.${P}-tf{opacity:0;animation-name:${P}-tf;animation-timing-function:linear}@keyframes ${P}-tf{0%,100%{opacity:0}${(TITLE_IN / TITLE_MS) * 100}%,${((TITLE_IN + TITLE_STAY) / TITLE_MS) * 100}%{opacity:1}}` + (anyway ? '' : `@media (prefers-reduced-motion:reduce){.${P}-tf{animation-name:${P}-tw}}`))
  return `<g class="${P}-ti">${out}</g>`
}

// ---------- the fireworks ----------
/** The rocket's height after n ticks, in blocks. */
export const rise = (n) => 0.05 * n + 0.02 * n * (n - 1)
const speedAt = (n) => 0.05 + 0.04 * n
/** The share of its whole way a spark has gone after n ticks (it keeps 91% of its speed a tick), and its fall, in blocks. */
export const spread = (n) => 1 - 0.91 ** n
export const fall = (n) => (0.004 / 0.09) * (n - (0.91 / 0.09) * (1 - 0.91 ** n))
/** How far a spark goes in all, GUI px, by its first speed in blocks a tick. */
const reach = (v) => (v / 0.09) * B
/** The longest a spark lives, and the longest a rocket flies, in ticks. */
export const SPARK_TICKS = 59
const MAX_FLY = 51
/** Half the flash's width, and so the most room a burst needs either side, GUI px. */
export const FLASH_R = 7.1 * B
/** The dyes' firework colours, two a star. */
export const DYES = { white: '#F0F0F0', orange: '#EB8844', magenta: '#C354CD', lightBlue: '#6689D3', yellow: '#DECF2A', lime: '#41CD34', pink: '#D88198', red: '#B3312C', purple: '#7B2FBE' }
const PAIRS = [['red', 'yellow'], ['lightBlue', 'white'], ['lime', 'magenta'], ['orange', 'pink']].map((p) => p.map((n) => DYES[n]))

const STAR_AT = [[0, 1], [0.3455, 0.309], [0.9511, 0.309], [0.3795918367346939, -0.12653061224489795], [0.6122448979591837, -0.8040816326530612], [0, -0.35918367346938773]]
const CREEPER_AT = [[0, 0.2], [0.2, 0.2], [0.2, 0.6], [0.6, 0.6], [0.6, 0.2], [0.2, 0.2], [0.2, 0], [0.4, 0], [0.4, -0.6], [0.2, -0.6], [0.2, -0.4], [0, -0.4]]
/** A burst's sparks where they come to rest seen side on, GUI px, up is under 0: half of them. The other half is the same
 *  mirrored (a ball through its middle, the rest left to right), so one drawing serves both and each half has a colour. */
export function sparks(shape, n = 21) {
  const r = K.rng(K.hashStr('firework|' + shape)), gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r())
  const out = [], put = (vx, vy) => out.push([reach(vx), -reach(vy)])
  if (shape === 'small' || shape === 'large') {
    // the shell of a cube of points, each pushed a little and thrown out at the one speed
    const size = shape === 'large' ? 4 : 2, v = shape === 'large' ? 0.5 : 0.25
    for (let i = -size; i <= size; i++) for (let j = -size; j <= size; j++) for (let k = -size; k <= size; k++) {
      if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) !== size) continue
      // (one of each pair opposite each other, whichever comes up)
      if (i < 0 || (i === 0 && (j < 0 || (j === 0 && k < 0)))) continue
      const a = i + (r() - r()) * 0.5, b = j + (r() - r()) * 0.5, c = k + (r() - r()) * 0.5, D = Math.hypot(a, b, c) / v + gauss() * 0.05, s = r() < 0.5 ? -1 : 1
      put((s * b) / D, (s * a) / D)
    }
  } else if (shape === 'star' || shape === 'creeper') {
    // its outline drawn three times, turned about the middle: a star's far apart, a creeper's face nearly flat
    const at = shape === 'star' ? STAR_AT : CREEPER_AT, turn = shape === 'star' ? 0.34 : 0.034
    put(at[0][0] * 0.5, at[0][1] * 0.5)
    for (let i = 0; i < 3; i++) for (let j = 1; j < at.length; j++) for (let f = 0.25; f <= 1; f += 0.25) {
      const x = at[j - 1][0] + (at[j][0] - at[j - 1][0]) * f, y = at[j - 1][1] + (at[j][1] - at[j - 1][1]) * f
      put(x * 0.5 * Math.cos(i * Math.PI * turn), y * 0.5)
    }
  } else {
    // burst: thrown up and a little to the sides, with half the rocket's own speed
    for (let i = 0; i < 35; i++) put(gauss() * 0.15, speedAt(n) * 0.5 + r() * 0.5)
  }
  return out
}
const PATHS = new Map()
/** Dots as one path (each a line of no length, drawn by its round-the-point cap), on a grid of half a GUI px,
 *  written as short moves in reading order; the same spot twice is one dot. */
function dots(key, make) {
  let p = PATHS.get(key)
  if (p === undefined) {
    const q = [...new Map(make().map(([x, y]) => [Math.round(x * 2) + ' ' + Math.round(y * 2), [Math.round(x * 2), Math.round(y * 2)]])).values()].sort((a, b) => a[1] - b[1] || a[0] - b[0])
    let px = 0, py = 0
    p = q.map(([x, y], i) => { const s = `${i ? 'm' : 'M'}${x - px}${y - py < 0 ? '' : ' '}${y - py}h0`; px = x; py = y; return s }).join('')
    PATHS.set(key, p)
  }
  return p
}
/** The trail's sparks of ticks [a, b): where they hang once they have slowed down, from the ground up, GUI px. */
function trail(a, b) {
  const r = K.rng(K.hashStr('trail|' + a)), gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()), out = []
  for (let k = a; k < b; k++) out.push([reach(gauss() * 0.05) * spread(15), -rise(k) * B + reach(speedAt(k) * 0.5) * spread(15) + fall(15) * B])
  return out.filter(([, y]) => y < 0)
}
/** The trail's pieces, in ticks: the first is every rocket's, each next one a rocket still flying. */
const PIECES = [[0, 20], [20, 30], [30, 40], [40, 50]]

/** The tubes a stage shoots from: what each one's star is, how long its rocket flies (ticks, the game's for one, two or three
 *  gunpowder), when in the cycle it goes off (s), and how many places it has. few: the budget's first step. */
function tubesOf(stage, few) {
  if (stage === 0) {
    const all = [
      { shape: 'large', n: 41, t: 0, places: 5 }, { shape: 'star', n: 30, t: 0.6, places: 3 }, { shape: 'large', n: 50, t: 1.7, places: 4, twinkle: true },
      { shape: 'small', n: 22, t: 2.9, places: 5 }, { shape: 'creeper', n: 32, t: 4.1, places: 4, dye: DYES.lime }, { shape: 'burst', n: 21, t: 5.3, places: 3 },
    ]
    return few ? [all[0], { ...all[2], twinkle: false }, all[3]] : all
  }
  if (stage === 1) return [{ shape: 'large', n: 41, t: 0, places: 5 }, { shape: few ? 'large' : 'star', n: 31, t: 7.5, places: 4 }]
  return [{ shape: 'large', n: 41, t: 0, places: 5 }, { shape: few ? 'large' : 'creeper', n: 31, t: 60, places: 4, ...(few ? {} : { dye: DYES.lime }) }]
}
/** Our own rocket, in the 16 px of an item: a red paper tube, its cap and its stick (the pack's is the game's). */
const OWN_ROCKET = '<path fill="#B3312C" d="M7 2h2v1h1v1h1v2h-6v-2h1v-1h1z"/><path fill="#E9E4D8" d="M6 6h4v7h-4z"/><path fill="#B3312C" d="M6 8h4v1h-4zM6 11h4v1h-4z"/><path fill="#6E4F2A" d="M10 11h1v4h-1z"/>'

/**
 * The fireworks of a picture drawn now, for the window world (look/world.js lays them over the night's veil, as a spark is
 * as bright by night as by day in the game, and behind Steve and his creatures). '' when there are none now or within
 * AHEAD_MS.
 *   lay: the window's layout (look/world.js windowLayout). Every rocket and burst stays in the two free lanes of his window,
 *        left and right of the chat column with its margin (lay.hide): none ever comes behind the chat.
 *   live: false (Motion: Still) holds each burst open, no movement; the system's reduced motion the same, by the picture's
 *        own rule (every class of it starts with the prefix), unless anyway.
 *   slow: 2 for Gentle. few: the budget's first step.
 * Every rocket is a loop of its stage's cycle, phased by the clock, so a picture drawn again goes on where the last one was;
 * each tube moves to its next place and its next two colours between two rockets.
 */
export function fireworks(d, lay, { T, now, live, slow = 1, anyway = false, few = false }) {
  const st = STAGES.findIndex((s, i) => now >= T + s.from - (live && i === 0 ? AHEAD_MS : 0) && now < T + s.to)
  if (st < 0) return ''
  const S = STAGES[st], P = d.p, C = S.cycle * slow, { gy } = lay
  const seen = lay.view / 2, lanes = [[Math.max(FLASH_R, lay.M - seen + FLASH_R / 2), lay.hide[0] - FLASH_R - 1], [lay.hide[1] + FLASH_R + 1, Math.min(lay.W - FLASH_R, lay.M + seen - FLASH_R / 2)]].filter(([a, b]) => b >= a)
  if (!lanes.length) return ''
  // a rocket that would burst over the window's top flies a gunpowder less
  const fit = (n) => { while (n > 30 && rise(n) * B + reach(0.5) > gy) n -= 10; return n }
  const tubes = tubesOf(st, few).map((t) => ({ ...t, n: fit(t.n) }))
  // ticks as a percent of the cycle
  const pc = (t) => +((t / (S.cycle * 20)) * 100).toFixed(3)
  const shapeDef = (t) => d.add('fw-' + t.shape, (id) => `<path id="${id}" d="${dots(t.shape + (t.shape === 'burst' ? t.n : ''), () => sparks(t.shape, t.n))}" vector-effect="non-scaling-stroke"/>`)
  // the sparks' size, CSS px (a spark's picture is 1.8 GUI px wide on average, its drawn part 7 of 8 px at first, 3 at the
  // end [likely]); the line of a dot keeps its width while the burst opens
  const wide = (n) => +(2.7 - (1.3 * n) / SPARK_TICKS).toFixed(2)
  const open = (n) => [`translateY(${+(fall(n) * B).toFixed(1)}px)`, `scale(${+(spread(n) / 2).toFixed(4)})`]
  const HOLD = 16, css = [], names = new Set()
  const anim = (name, frames) => { if (!names.has(name)) { names.add(name); css.push(`@keyframes ${P}-${name}{${frames}}`) } return `${P}-${name}` }
  let out = ''
  tubes.forEach((t, k) => {
    const r = K.rng(K.hashStr(`tube|${T}|${st}|${k}`)), h = +(rise(t.n) * B).toFixed(1)
    // its places: this side, the other, this side...
    const xs = Array.from({ length: t.places }, (_, j) => { const [a, b] = lanes[(k + j) % lanes.length]; return Math.round(a + r() * (b - a)) })
    const pair = PAIRS[k % PAIRS.length], href = shapeDef(t), solo = t.shape === 'star' || t.shape === 'creeper'
    const flip = t.shape === 'small' || t.shape === 'large' ? 'scale(-1)' : 'scale(-1 1)'
    const [ho1, ho2] = open(HOLD)
    // (each half its colour; a star and a creeper's face one: their halves are left and right)
    const half = (tf, own) => `<use href="${href}"${tf ? ` transform="${tf}"` : ''}${own || solo ? ' stroke="currentColor"' : ''}/>`
    const ink = `color:${t.dye || pair[0]};stroke:${pair[1]}`
    if (!live) {
      if (k < S.hold) out += `<g transform="translate(${xs[0]} ${gy - h})" style="${ink}"><g transform="translate(0 ${+(fall(HOLD) * B).toFixed(1)}) scale(${+(spread(HOLD) / 2).toFixed(4)})" stroke-width="${wide(HOLD)}">${half('', true)}${half(flip)}</g></g>`
      return
    }
    // its first rocket, and how many it shoots until the stage is over, the last burst gone by then
    const t0 = T + S.from + t.t * slow * SEC, life = ((t.n + SPARK_TICKS + 1) / 20) * slow
    const shots = Math.floor((T + S.to - t0) / SEC / C - life / C) + 1
    if (shots < 1) return
    const delay = (ms) => `${+((ms - now) / SEC).toFixed(2)}s`
    anim('fy', `0%{transform:translateY(0);animation-timing-function:cubic-bezier(.333,.0095,.667,.343)}${pc(MAX_FLY)}%,100%{transform:translateY(-${+(rise(MAX_FLY) * B).toFixed(1)}px)}`)
    // (not there until it goes up)
    const on = anim('fo' + t.n, `0%{opacity:0}${pc(0.2)}%{opacity:1}${pc(t.n)}%,100%{opacity:0}`)
    const hop = anim('fx' + k, xs.map((x, j) => `${+((j * 100) / xs.length).toFixed(2)}%{transform:translateX(${x - xs[0]}px)}`).join(''))
    const dye = t.dye ? null : anim('fc', PAIRS.map((p, j) => `${j * 25}%{color:${p[0]};stroke:${p[1]}}`).join(''))
    anim('ft', `0%{opacity:0}${pc(1)}%,${pc(27)}%{opacity:1}${pc(48)}%{opacity:.6;transform:translateY(5px)}${pc(SPARK_TICKS)}%,100%{opacity:0;transform:translateY(8px)}`)
    anim('fs', `0%{opacity:.6;transform:scale(0)}${pc(1)}%{transform:scale(.7)}${pc(2)}%{transform:scale(1)}${pc(3)}%{transform:scale(.7)}${pc(4)}%{opacity:.1;transform:scale(0)}${pc(4.1)}%,100%{opacity:0;transform:scale(0)}`)
    const alpha = (n) => (n <= 27 ? 1 : n <= 48 ? 1 - (n - 27) / 54 : (0.61 * (SPARK_TICKS - n)) / (SPARK_TICKS - 48))
    anim('fb', `0%{opacity:0;transform:${open(0).join(' ')}}` + [0.5, 1, 2, 3, 5, 7, 10, 14, 19, 27, 37, 48, SPARK_TICKS].map((n) => `${pc(n)}%{opacity:${+Math.max(0, alpha(n)).toFixed(2)};transform:${open(n).join(' ')};stroke-width:${wide(n)}px}`).join('') + '100%{opacity:0}')
    if (t.twinkle) anim('fk', Array.from({ length: 13 }, (_, i) => `${pc(19 + i * 3)}%{opacity:${i % 2 ? 1 : 0}}`).join(''))
    const flight = PIECES.filter(([a]) => a < t.n - 2 || a === 0)
    const tw = (inner, i) => (t.twinkle ? `<g class="${P}-fk"${i ? ` style="animation-delay:calc(var(--t) + var(--n) + ${0.15 * slow}s)"` : ''}>${inner}</g>` : inner)
    out += `<g transform="translate(${xs[0]} ${gy})"><g class="${P}-fx" style="--t:${delay(t0)};--n:${+((t.n / 20) * slow).toFixed(2)}s;--i:${shots};${ink};animation:${hop} ${+(C * xs.length).toFixed(2)}s steps(1) var(--t) infinite${dye ? `,${dye} ${C * PAIRS.length}s steps(1) ${delay(t0 - (k % PAIRS.length) * C * SEC)} infinite` : ''}">` +
      `<g class="${P}-fr" opacity="0" style="animation-name:${P}-fy,${on}"><use href="#${P}-fwr"/></g>` +
      flight.map(([a], i) => `<use class="${P}-ft ${P}-f${i}" opacity="0" href="${d.add('fwt' + i, (id) => `<path id="${id}" d="${dots('trail' + i, () => trail(...PIECES[i]))}" transform="scale(.5)" vector-effect="non-scaling-stroke"/>`)}"/>`).join('') +
      `<g transform="translate(0 -${h})"><use class="${P}-fs" opacity="0" href="#${P}-fwg" fill="currentColor" stroke="none"/>` +
      `<g class="${P}-fb" style="transform:${ho1} ${ho2};stroke-width:${wide(HOLD)}px"${k < S.hold ? '' : ' opacity="0"'}>${tw(half('', true), 0)}${tw(half(flip), 1)}</g></g></g></g>`
  })
  if (!live) return `<g fill="none" stroke-linecap="square">${out}</g>`
  if (!out) return ''
  // the rocket: its item's picture facing you, half a block big, and the sparks just born under it
  const pack = K.tex('item.fireworkRocket') ? K.item(d, 'fireworkRocket') : null
  d.add('fwr', (id) => `<g id="${id}"><g transform="translate(-2 -2) scale(.25)" stroke="none">${pack ? K.use(pack) : OWN_ROCKET}</g><path d="M0 3h0M.8 5h0M-.7 8h0M.4 12h0" stroke="#FFF" stroke-width="1.1"/></g>`)
  // (the game's flash picture: a soft round light, here in five rings of its strength)
  d.add('fwg', (id) => `<g id="${id}">${[[1, 0.06], [0.8, 0.15], [0.6, 0.3], [0.4, 0.45], [0.2, 0.5]].map(([q, a]) => `<circle r="${+(FLASH_R * q).toFixed(1)}" opacity="${a}"/>`).join('')}</g>`)
  const sel = (...n) => n.map((q) => `.${P}-${q}`).join(',')
  css.push(`${sel('fr', 'ft', 'fs', 'fb', 'fk')}{animation:${C}s linear var(--t) var(--i) both}.${P}-fr{animation-timing-function:linear,steps(1)}` +
    `.${P}-ft{animation-name:${P}-ft;stroke:#FFF;stroke-width:1.8px}.${P}-fs{animation-name:${P}-fs}.${P}-fb{animation-name:${P}-fb}` +
    `${sel('fs', 'fb')}${tubes.some((t) => t.twinkle) ? `,.${P}-fk` : ''}{animation-delay:calc(var(--t) + var(--n))}` +
    (tubes.some((t) => t.twinkle) ? `.${P}-fk{animation-name:${P}-fk;animation-timing-function:steps(1)}` : '') +
    PIECES.map(([, b], i) => `.${P}-f${i}{animation-delay:calc(var(--t) + ${+(((b - 4) / 20) * slow).toFixed(2)}s)}`).join(''))
  // (before midnight a picture already holds them; where nothing may move they would stand there at once: not until then)
  if (now < T && !anyway) css.push(`@media (prefers-reduced-motion:reduce){.${P}-fw{display:none}}`)
  d.style(css.join(''))
  // (cut at the ground's top: nothing of a rocket just going up lies over the soil)
  d.add('fwc', (id) => `<clipPath id="${id}"><rect width="${lay.W}" height="${gy}"/></clipPath>`)
  return `<g class="${P}-fw" clip-path="url(#${P}-fwc)" fill="none" stroke-linecap="square">${out}</g>`
}
