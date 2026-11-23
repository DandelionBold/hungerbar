// The holidays, from Christmas Eve to 8 January: snow falls in the world behind the chat, lies on its ground, its trees
// and his roof, and a boss bar in the sky counts the days to New Year. Pure ES module: the day comes in
// (hooks/options.ts winterOf; a demo names its own), nothing here reads a clock.
//
// The game's numbers [likely: its code as known]: its snowfall is one picture, 64 px wide and 256 tall with about 130 white
// flakes a pixel big, which falls its own height in 512 ticks (25.6 s), and drifts by itself in each column. Snow lies one
// layer deep, 2 texels, on the highest block of each column (look/world.js snowCaps). The flakes' places here are our own.
// A map counts down with a boss bar (minecraft.wiki: Commands/bossbar): its words over it, the bar emptying to the moment.
import * as K from './kit.js'

const HOUR = 3600_000, DAY = 24 * HOUR
export const FALL_S = 25.6
// (three of its pictures side by side, each with its own flakes, so no pattern shows)
const TW = 200, TH = 256, FLAKES = 330
/** The bar is full this long before midnight: Christmas Eve's start. */
export const BAR_MS = 8 * DAY

/** The holidays this picture is in: New Year's midnight to count to, 0 with nothing to count, null on any other day. A
 *  demo's special day is its own: its midnight, or Christmas with the real day's count. */
export function winterIn(opts, view) {
  const wo = (opts && opts.world) || {}, vw = (view && view.world) || {}
  const real = wo.winter ?? null
  return view && view.demo && vw.season ? (Number.isFinite(vw.newYear) ? vw.newYear : real ?? 0) : real
}

/** The falling snow over a box W wide down to y gy (the ground, drawn after it, hides its foot). Three depths, as the game's snow has
 *  round the player: the farther, the smaller, the slower and the fainter. live false: it hangs still. */
export function snowfall(d, W, gy, { now, live, slow = 1 }) {
  const P = d.p
  const tile = d.add('snowT', (id) => {
    const r = K.rng(1224); let p = ''
    for (let i = 0; i < FLAKES; i++) p += `M${Math.floor(r() * TW)} ${Math.floor(r() * TH)}.5h1`
    return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${TW}" height="${TH}"><path d="${p}" stroke="#fff"/></pattern>`
  })
  if (live) d.style(`.${P}-snow{animation:${P}-snow ${FALL_S * slow}s steps(${TH}) infinite}@keyframes ${P}-snow{to{transform:translateY(${TH}px)}}`)
  const at = (k, s) => (live ? ` style="animation-duration:${(FALL_S * slow * k).toFixed(1)}s;animation-delay:-${(((now / 1000) + s) % (FALL_S * slow * k)).toFixed(2)}s"` : '')
  const layer = (sc, op, k, s) => `<g transform="scale(${sc})" opacity="${op}"><rect class="${P}-snow"${at(k, s)} y="${-TH}" width="${Math.ceil(W / sc)}" height="${Math.ceil(gy / sc) + TH}" fill="url(${tile})"/></g>`
  return layer(0.5, 0.5, 2, 9) + layer(1, 0.85, 1.25, 0) + layer(2, 1, 1.25, 4)
}

/** The bar's words and how full it is (0 to 1), or null when there is nothing to count. T: New Year's midnight. */
export function barAt(T, now) {
  if (!Number.isFinite(T)) return null
  const left = T - now
  if (left <= 0) return left > -DAY ? { text: 'Happy New Year!', share: 1, done: true } : null
  if (left > BAR_MS) return null
  const n = (v, w) => `${v} ${w}${v === 1 ? '' : 's'}`
  const days = Math.floor(left / DAY), hours = Math.floor((left % DAY) / HOUR), mins = Math.ceil(left / 60_000)
  const text = days ? n(days, 'day') + (hours ? ' ' + n(hours, 'hour') : '') : mins > 60 ? n(Math.floor(left / HOUR), 'hour') : n(mins, 'minute')
  return { text: 'New Year in ' + text, share: left / BAR_MS }
}
/** When its words change next, after now (each hour, each minute in the last hour, midnight, 1 January's end), or null. */
export function barNextAt(T, now) {
  if (!Number.isFinite(T) || now >= T + DAY) return null
  if (now >= T) return T + DAY
  const left = T - now
  if (left > BAR_MS) return T - BAR_MS
  // (an hour's words last until it is past; the last hour's are the minutes still to go, begun ones with them)
  if (left > HOUR) { const k = Math.floor(left / HOUR); return k === 1 ? T - HOUR : T - k * HOUR + 1 }
  return T - (Math.ceil(left / 60_000) - 1) * 60_000
}
/** The boss bar in the free lane left of the chat, at the game's size; '' where the lane is too narrow. lay: the window's. */
export function bossBar(d, lay, T, now) {
  const b = barAt(T, now)
  if (!b) return ''
  const a = Math.max(0, lay.M - lay.view / 2), z = lay.hide[0]
  if (z - a < 190) return ''
  const cx = Math.round((a + z) / 2), x = cx - 91, y = 74, w = Math.max(1, Math.round(182 * b.share)), c = b.done ? 'yellow' : 'red'
  const pics = K.tex(`boss.${c}Background`) && K.tex(`boss.${c}Progress`)
  const bar = pics ? K.use(K.texDef(d, `boss.${c}Background`), x, y) + K.piece(K.texDef(d, `boss.${c}Progress`), x, y, w, 5, 0, 0)
    : `<rect x="${x}" y="${y}" width="182" height="5" fill="#000"/><rect x="${x + 1}" y="${y + 1}" width="180" height="3" fill="${b.done ? '#4A4310' : '#4A1010'}"/><rect x="${x + 1}" y="${y + 1}" width="${Math.max(0, w - 2)}" height="3" fill="${b.done ? '#E8D830' : '#E83030'}"/>`
  return `<g class="${d.p}y-bar">${K.text(b.text, cx, y - 10, { defs: d, align: 'center' })}${bar}</g>`
}
