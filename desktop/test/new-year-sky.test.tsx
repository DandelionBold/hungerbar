// claude plugin test desktop: New Year's Eve under Sky time: Session. The 5-hour session's day could put noon over the
// midnight fireworks, whose sparks hardly show on a blue sky: from an hour before midnight until an hour after it the sky
// is the person's own clock's, reached and left by the sky's ordinary one-hour glide. Our own drawings only.
import { expect, test } from 'claude-code/testing'

import { GLIDE_MIN, GLIDE_MS, nextGlide, shortTicks, skyAt, skyRedrawDue, skyTick } from '../hooks/look/hud.js'
import { STATES } from '../hooks/look/states.js'
import { defaultsFrom, lookOptions, skyOpts } from '../hooks/options.ts'
import { fireworksOf, windowScene } from '../hooks/sites/backdrop.ts'
import type { Options } from '../hooks/options.ts'
import { resetSkyGlide, skyGlideFor } from '../hooks/sites/band.tsx'

const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN
const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s).getTime()
const T = at(2027, 1, 1)
const mins = (now: number) => { const d = new Date(now); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60 + d.getMilliseconds() / MIN }
// (Session, chosen: My clock, the default, has the night there by itself)
const D: Options = { ...defaultsFrom(), skyTime: 'session' }
type View = never
/** A session whose 5-hour window ends at resetMs, its use even over the window; past the reset, a new full window. named: the
 *  part of the day in words too, as a real reading has it (its sky steps, and glides, where the word changes). */
const session = (resetMs: number, named = false) => (now: number): View => {
  const e = 1 - (resetMs - now) / (5 * HOUR)
  const five = e >= 1 ? { left: 100, resetMs: null, resetLabel: null, refilled: true } : { left: Math.round(100 - 60 * e), resetMs, resetLabel: 'x', ...(named ? { day: e < 0.6 ? 'sun' : e < 0.8 ? 'late' : 'moon' } : {}) }
  return { ...(STATES.normal!.view as unknown as object), five } as never
}
const skyOf = (o: Options, now: number) => skyOpts(o, { now, localMinutes: mins(now) })
/** Is it dark there (look/world.js's night: the sky's light under half)? */
const dark = (tick: number) => 1 - Number((skyAt(tick) as { b: number }).b) > 0.5
/** The sky as the band and the world draw it from `open` on: a picture every ten minutes and at 23:00, 00:00 and 01:00
 *  (look/newyear.js newYearNextAt), each one's glide the next one's start. Gives the tick shown at each time asked. */
function shown(view: (now: number) => View, o: Options, open: number, times: number[], stored: { glide: null } | null = { glide: null }) {
  const draws = [...new Set([open, T - HOUR, T, T + HOUR, ...Array.from({ length: 60 }, (_, k) => open + k * 10 * MIN)])].filter((t) => t >= open && t <= T + 4 * HOUR).sort((a, b) => a - b)
  let prev: never | null = null
  const out = new Map<number, number>()
  for (const [i, t] of draws.entries()) {
    const sky = skyOf(o, t), glide = nextGlide(prev, stored as never, view(t), sky as never, t)
    const opts = { ...sky, skyGlide: glide }
    for (const q of times) if (q >= t && q < (draws[i + 1] ?? Infinity)) out.set(q, skyTick(view(t), { ...opts, now: q } as never))
    prev = { view: view(t), opts } as never
  }
  return out
}
const TIMES = { '22:59': T - 61 * MIN, '23:00': T - HOUR, '23:30': T - 30 * MIN, '23:50': T - 10 * MIN, '00:00:01': T + SEC, '00:59': T + 59 * MIN, '01:00': T + HOUR, '02:00': T + 2 * HOUR } as const
const own = (view: (now: number) => View, now: number) => skyTick(view(now), { ...skyOpts({ ...D, worldSeasons: false }, { now, localMinutes: mins(now) }), now } as never)
const near = (a: number, b: number, by: number) => Math.abs(shortTicks(a - b)) <= by

test('New Year\'s Eve: a session open since the evening glides to the clock\'s night by 23:50, whatever its own sky; the fireworks have a dark sky; by 02:00 its own sky is back, and nothing jumps', () => {
  // the windows end at 02:30 (began 21:30), 03:00 (22:00: 62% of it left at midnight), 03:45, 04:30 and 00:20
  for (const named of [false, true]) for (const reset of [T + 2.5 * HOUR, T + 3 * HOUR, T + 3.75 * HOUR, T + 4.5 * HOUR, T + 20 * MIN]) {
    const v = session(reset, named), open = reset - 5 * HOUR + 5 * MIN
    const step = Array.from({ length: 5 * 60 + 1 }, (_, k) => T - 2 * HOUR + k * MIN).filter((t) => t >= open)
    const sky = shown(v, D, open, [...Object.values(TIMES), ...step])
    const tick = (k: keyof typeof TIMES) => sky.get(TIMES[k])!
    if (TIMES['22:59'] >= open) {
      // its own sky until 23:00, and the clock's comes in by the glide: at 23:00 what showed still shows
      if (!named) expect(tick('22:59')).toBe(own(v, TIMES['22:59']))
      expect(near(tick('23:00'), tick('22:59'), GLIDE_MIN)).toBe(true)
      // half-way at 23:30
      const lag = Math.abs(shortTicks(tick('23:00') - 17000)), left = Math.abs(shortTicks(tick('23:30') - 17500))
      expect(Math.abs(left - lag / 2)).toBeLessThan(200)
    }
    // night well before midnight, and through the hour everyone's fireworks go up
    expect(dark(tick('23:50'))).toBe(true)
    expect(tick('00:00:01')).toBe(18000)
    expect(tick('00:59')).toBe(18983)
    expect(near(tick('01:00'), 19000, GLIDE_MIN)).toBe(true)
    // an hour later its own again
    if (!named) expect(near(tick('02:00'), own(v, TIMES['02:00']), 20)).toBe(true)
    // never a jump: from a minute to the next no more than the glide's own share (12,000 ticks an hour) and the day's
    // (a reset of the window in between is the session's own change, which glides as on any day)
    const ts = [...sky.keys()].filter((t) => step.includes(t)).sort((a, b) => a - b)
    for (let i = 1; i < ts.length; i++) expect(Math.abs(shortTicks(sky.get(ts[i]!)! - sky.get(ts[i - 1]!)!))).toBeLessThan(GLIDE_MIN + 12000 / (GLIDE_MS / MIN) + 60)
  }
})

test('New Year\'s Eve: a session opened at 23:55 has the night at once, with no glide from a noon that never showed; one opened after 01:00 has its own sky', () => {
  const v = session(T + 3 * HOUR)
  for (const stored of [{ glide: null }, null]) {
    const sky = shown(v, D, T - 5 * MIN, [T - 5 * MIN, T + SEC, TIMES['00:59'], TIMES['02:00']], stored)
    expect(sky.get(T - 5 * MIN)).toBe(17917)
    expect(sky.get(T + SEC)).toBe(18000)
    expect(sky.get(TIMES['00:59'])).toBe(18983)
    expect(near(sky.get(TIMES['02:00'])!, own(v, TIMES['02:00']), 20)).toBe(true)
  }
  expect(shown(v, D, T + HOUR + MIN, [T + HOUR + MIN]).get(T + HOUR + MIN)).toBe(own(v, T + HOUR + MIN))
})

test('New Year\'s Eve: Special days OFF, every other day, and the other Sky times are as they were', () => {
  const plain = (now: number) => ({ clockDay: Math.round(now - mins(now) * MIN) })
  // the two hours, and only those
  for (const t of [T - HOUR, T - 30 * MIN, T - SEC, T, T + 59 * MIN, T + HOUR - 1]) expect(skyOf(D, t)).toEqual({ ...plain(t), skyClock: true })
  for (const t of [T - HOUR - 1, T + HOUR, T + 5 * HOUR, at(2026, 12, 30, 23, 30), at(2027, 1, 2, 0, 30), at(2026, 12, 25, 0, 10), at(2026, 6, 30, 23, 30)]) expect(skyOf(D, t)).toEqual(plain(t))
  const off = { ...D, worldSeasons: false }, v = session(T + 3 * HOUR)
  for (const t of Object.values(TIMES)) {
    expect(skyOf(off, t)).toEqual(plain(t))
    expect(shown(v, off, T - 100 * MIN, [t]).get(t)).toBe(own(v, t))
    expect(skyOf({ ...D, skyTime: 'clock' }, t)).toEqual({ ...plain(t), skyClock: true })
    for (const [skyTime, tick] of [['noon', 6000], ['sunset', 12500], ['night', 18000]] as const) expect(skyOf({ ...D, skyTime }, t)).toEqual(skyOf({ ...off, skyTime }, at(2026, 6, 30)) as never)
  }
  // no clock known: nothing to follow
  expect(skyOpts(D, { now: T })).toEqual({})
})

test('New Year\'s Eve: the picture\'s options and the glide the band and the world share follow the same rule', async () => {
  const v = session(T + 3 * HOUR), $ = { store: { get: async () => ({ v: 1, glide: null }) } } as never
  const opts = (now: number) => lookOptions(D, { width: 742, now, localMinutes: mins(now) } as never) as { skyClock?: boolean; clockDay?: number }
  expect([opts(T - HOUR - 1).skyClock, opts(T - HOUR).skyClock, opts(T).skyClock, opts(T + HOUR).skyClock]).toEqual([undefined, true, true, undefined])
  resetSkyGlide()
  const seen: number[] = []
  for (const t of [T - 61 * MIN, T - HOUR, T - 10 * MIN, T + SEC, T + HOUR, T + 90 * MIN, T + 121 * MIN]) {
    const skyGlide = await skyGlideFor($, v(t), D, t)
    // (asked again for the other picture of the same moment: the same glide)
    expect(await skyGlideFor($, v(t), D, t)).toEqual(skyGlide)
    seen.push(skyTick(v(t), { ...opts(t), skyGlide, now: t } as never))
  }
  resetSkyGlide()
  expect(near(seen[1]!, seen[0]!, GLIDE_MIN)).toBe(true)
  expect([seen[2]!, seen[3]!].every(dark)).toBe(true)
  expect(near(seen[4]!, 19000, GLIDE_MIN)).toBe(true)
  expect(seen[6]).toBe(own(v, T + 121 * MIN))
  // a picture ten minutes old is drawn again while the clock's sky moves
  expect(skyRedrawDue(v(T - 20 * MIN), { motion: 'lively', ...skyOf(D, T - 20 * MIN) } as never, T - 20 * MIN, T - 30 * MIN)).toBe(true)
})

test('the fireworks lie over the wash that dims the world, whole and once; a picture without them is as it was', () => {
  const box = { width: 3840, height: 1078, column: 780 }, scene = (now: number) => windowScene(session(T + 3 * HOUR)(now), D, now, box, { localMinutes: mins(now) })!.source
  const s = scene(T + 3 * SEC), wash = s.indexOf('id="hbbd-wash"'), fw = s.indexOf('<g class="hbbd-fw"')
  expect(wash).toBeGreaterThan(0)
  expect(fw).toBeGreaterThan(wash)
  expect(s.split('<g class="hbbd-fw"').length).toBe(2)
  // every group closed: the picture is still one well-formed tree
  expect((s.match(/<g[\s>]/g) ?? []).length).toBe((s.match(/<\/g>/g) ?? []).length)
  const [rest, sparks] = fireworksOf(s)
  expect(rest.length + sparks.length).toBe(s.length)
  expect(sparks.endsWith('</g>')).toBe(true)
  const plain = '<svg><g class="hbbd-x"></g></svg>'
  expect(fireworksOf(plain)).toEqual([plain, ''])
})
