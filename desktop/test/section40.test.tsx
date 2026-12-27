// New Year's Eve in Steve's world: he does not sleep through it. From the countdown's last hour until everyone's
// fireworks end, ten minutes past midnight, he stays up however quiet Claude is; then he goes to bed. Our drawings only.
import { expect, mock, test } from 'claude-code/testing'
import { INV0 } from '../hooks/inventory.ts'
import { invViewOf } from '../hooks/inv-view.js'
import { windowSvg } from '../hooks/look/hud.js'
import { STATES } from '../hooks/look/states.js'
import { defaultsFrom, skyOpts } from '../hooks/options.ts'

void mock // (the kit's import line as the other files have it, so the slow runner gives these tests its time too)

const MIN = 60_000, T = new Date(2027, 0, 1).getTime()
const base = STATES.normal!.view as unknown as { world: Record<string, unknown>; cache: object }
const HOUSE = { rows: ['..lll..', '.lpppl.', '.pgpgp.', '.ppDpp.', '.lpdpl.'], built: 22 }
/** The window's world at `now`, Claude quiet since `endedAt`: is he up (on his stroll), and when does he go to bed? */
const at = (now: number, endedAt: number, eve = true) => {
  const d = new Date(now), localMinutes = d.getHours() * 60 + d.getMinutes()
  const v = { ...base, working: false, cache: { ...base.cache, endedAt }, world: { ...base.world, seed: 'hb-0', house: HOUSE, steve: { act: 'idle' }, walk: null, strollFrom: endedAt, inv: invViewOf({ ...INV0, table: true } as never, [] as never, { seed: 'hb-0', wood: 'oak' } as never) } }
  const r = windowSvg(v as never, { scale: 2, mode: 'dark', ground: 'world', motion: 'lively', now, idPrefix: 'hbbd', moments: {}, ...skyOpts(defaultsFrom(), { now, localMinutes }), localMinutes, world: eve ? { season: 'newyear', newYear: T } : {} } as never, { W: 1920, H: 539, hide: [690, 1230] } as never)
  return { up: r.places!.stroll === true, bedAt: (r.places as unknown as { bedAt?: number }).bedAt }
}

test('he stays up for New Year: from 23:00 he is up though Claude has been quiet for hours, and goes to bed ten minutes past midnight', () => {
  // any other night: two quiet minutes, and he is in bed
  expect(at(T - 5 * MIN, T - 180 * MIN, false).up).toBe(false)
  for (const now of [T - 59 * MIN, T - 5 * MIN, T, T + 9 * MIN]) expect(at(now, T - 180 * MIN)).toEqual({ up: true, bedAt: T + 10 * MIN })
  expect(at(T + 11 * MIN, T - 180 * MIN).up).toBe(false)
})

test('a turn that ends in the fireworks: two quiet minutes count again from their end, and 1 January\'s next night is an ordinary one', () => {
  expect(at(T + 9.5 * MIN, T + 9 * MIN).bedAt).toBe(T + 11 * MIN)
  expect(at(T + 20 * MIN, T + 19 * MIN).bedAt).toBe(T + 21 * MIN)
  expect(at(T + 21 * 60 * MIN, T + 20 * 60 * MIN).up).toBe(false)
})
