// The demo states every attempt must draw, so the attempts can be compared like for like.
// NOW is fixed so pictures are repeatable. Each state is a full HudView (see hud-view.d.ts).
export const NOW = Date.UTC(2026, 10, 15, 18, 0, 0)
const H = 3600_000

const base = {
  five: { left: 62, resetMs: NOW + 2.2 * H, resetLabel: '21:40' },
  week: { left: 93, resetMs: NOW + 5 * 24 * H, resetLabel: 'SAT' },
  fable: null,
  ctx: { pct: 41, tokens: '412k', window: '1.0M', auto: 92 },
  level: 2,
  cache: { endedAt: NOW - 70_000, ttlS: 300, hit: 96 },
  working: false,
  model: { name: 'Opus 5.5', fam: 'Opus', tier: 'diamond', effort: 'high', numeral: 'III', effortGuess: false },
  prompts: 37,
  cost: 43,
  extra: null,
  reset: null,
  agents: 0,
  moths: [],
  git: { files: 14, hist: [[0, 0, 0, 0], [120, 90, 30, 0], [40, 10, 30, 0], [0, 0, 0, 0], [600, 520, 80, 1], [35, 30, 5, 0], [0, 0, 0, 0], [210, 150, 60, 0]] },
  mark: { name: 'Rich Cyan', color: '#46e6e0', tier: 'common', oneIn: 25 },
  // the world behind the HUD (world.js): the name over Steve, the spawn point's folder, what Steve does
  world: { seed: 'demo-world', user: 'Steve', folder: 'C:/code/my-app', op: false, steve: { act: 'idle' } },
}
const with_ = (patch) => ({ ...base, ...patch })

/** name -> { view, note } in the order the page shows them. */
export const STATES = {
  normal: { view: base, note: 'An ordinary afternoon: 62% session, 93% week, context 41%, level 2' },
  working: { view: with_({ working: true, agents: 2, cache: { endedAt: null, ttlS: 300, hit: null } }), note: 'A turn is running with 2 helpers: the pickaxe swings' },
  fresh: { view: with_({ five: { left: 0, resetMs: null, resetLabel: null, unknown: true }, week: null, ctx: null, level: 0, cache: { endedAt: null, ttlS: 300, hit: null }, prompts: 0, cost: 0, git: null }), note: 'Just started: no readings yet (hollow hearts with ?, empty track)' },
  stale: { view: with_({ five: { left: 62, resetMs: NOW + 2.2 * H, resetLabel: '21:40', stale: true } }), note: 'Last known session reading (washed out, ~62%)' },
  refilled: { view: with_({ five: { left: 100, resetMs: null, resetLabel: null, refilled: true } }), note: 'The 5-hour window reset: full, no clock' },
  low: { view: with_({ five: { left: 15, resetMs: NOW + 0.6 * H, resetLabel: '18:36' } }), note: 'Low: 15% session left (hearts jitter, the last one beats)' },
  critical: { view: with_({ five: { left: 5, resetMs: NOW + 0.3 * H, resetLabel: '18:18' }, reset: 'use' }), note: '5% left and a declared reset to use (the hourglass glows)' },
  ultra: { view: with_({ five: { left: 100, resetMs: null, resetLabel: null, ultra: true } }), note: 'A plan with no 5-hour limit: ten gold hearts, still' },
  poison: { view: with_({ five: { left: 0, resetMs: NOW + 1.5 * H, resetLabel: '19:30', poison: 4 }, extra: { dollars: 18, paying: true } }), note: 'Session used up, extra credits paying: 4 green (poisoned) hearts, still, the gem is marked' },
  hungry: { view: with_({ week: { left: 18, resetMs: NOW + 2 * 24 * H, resetLabel: 'TUE' } }), note: 'Week at 18%: the food jitters' },
  starving: { view: with_({ week: { left: 6, resetMs: NOW + 1 * 24 * H, resetLabel: 'MON' } }), note: 'Week at 6%: faster' },
  fable: { view: with_({ model: { name: 'Fable 5.2', fam: 'Fable', tier: 'onyx', effort: 'xhigh', numeral: 'IV', effortGuess: false }, fable: { left: 58, resetLabel: 'SUN' } }), note: 'On the Fable model: onyx pickaxe, effort IV; the Fable week (58%) is its durability bar and a tooltip line' },
  busy: { view: with_({ agents: 6, moths: ['126 prompts', 'running since 14:02', '3 compactions', 'context 88%'], ctx: { pct: 88, tokens: '880k', window: '1.0M', auto: 92 }, level: 3, prompts: 126, cost: 212, extra: { dollars: 40, paying: false }, reset: 'held', mark: { name: 'Pale Violet', color: '#d5c9e6', tier: 'rare', oneIn: 333 } }), note: 'A long, busy session: 6 helpers, night moths, context 88%, a held reset, credits, a rare mark' },
  idle: { view: with_({ cache: { endedAt: NOW - 20 * 60_000, ttlS: 300, hit: 91 } }), note: 'Idle for 20 minutes: the bed with Zz, the cache is cold' },
  sonnet: { view: with_({ model: { name: 'Sonnet 5.5', fam: 'Sonnet', tier: 'iron', effort: 'medium', numeral: 'II', effortGuess: true }, level: 0, git: null }), note: 'Sonnet (iron pickaxe), effort II guessed from settings, no git' },
}

/** The moments section: a state plus which one-shot plays. */
export const MOMENTS = {
  hit: { view: with_({ five: { left: 55, resetMs: NOW + 2.2 * H, resetLabel: '21:40' } }), moments: { hitAgoMs: 0 }, note: 'A heart was just lost' },
  refill: { view: with_({ five: { left: 100, resetMs: NOW + 5 * H, resetLabel: '23:00' } }), moments: { refillAgoMs: 0 }, note: 'The session just refilled' },
  eat: { view: with_({ week: { left: 85, resetMs: NOW + 5 * 24 * H, resetLabel: 'SAT' } }), moments: { eatAgoMs: 0 }, note: 'A piece of food was just eaten' },
  level: { view: with_({ level: 3, ctx: { pct: 12, tokens: '120k', window: '1.0M', auto: 92 } }), moments: { levelAgoMs: 0 }, note: 'A compaction: the bar drains and the level goes up' },
}
