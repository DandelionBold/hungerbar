// claude plugin test desktop: the app's light mode. The plain bugs: the Inventory
// picture with no dim margin (finding 6), the bare Statistics screen ending under its footer line (finding 7), the
// Statistics tab's Model on a line of its own. The 4th Chat look, Game grey. The light-mode
// looks: today's by default, each look drawn only when named, the light-only ones
// only with the light rules on (the probe's Mode answer) and only under prefers-color-scheme: light. Our own drawings:
// no game picture is read or held here.
import { expect, mock, test } from 'claude-code/testing'

import * as K from '../hooks/look/kit.js'
import { CLEAR_WASH, hudSvg, statRows as hudStatRows } from '../hooks/look/hud.js'
import { statRows, statistics } from '../hooks/look/screens.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { CHAT_LOOKS, LIGHT_LOOK, lightLookOf } from '../hooks/look/theme.js'
import { defaultsFrom, lookOptions, setOption } from '../hooks/options.ts'
import { statsPicture, survivalPicture } from '../hooks/screens/pictures.ts'
import { COLUMN_FADE, COLUMN_WASH, windowBox, windowScene } from '../hooks/sites/backdrop.ts'
import { loadProbe, resetProbe } from '../hooks/sites/probe.ts'
import { themeArgs } from '../hooks/sites/theme-args.ts'

void mock // (the kit's import line as the other files have it, so the slow runner gives these tests its time too)
const view = STATES.normal.view
const size = (svg: string) => /^<svg[^>]*? width="(\d+)" height="(\d+)"/.exec(svg)!.slice(1).map(Number)
const band = (o: Record<string, unknown> = {}) =>
  hudSvg(view as never, { ...lookOptions(defaultsFrom(), { width: 742, now: NOW, mode: 'dark', moments: {}, idPrefix: 'hb' }), ...o } as never).source

test('finding 6: the Inventory picture is the game window alone, at 0,0, with no dim margin round it', () => {
  const s = survivalPicture(2, { storage: [{ item: 'dirt', count: '30' }], hotbar: [{ item: 'planks', count: '20' }] })
  // the window's own 176 x 166 GUI px at 2x, nothing round it
  expect(size(s)).toEqual([352, 332])
  expect(s).not.toMatch(/<rect width="184" height="174" fill="#000" fill-opacity="\.6"\/>/)
  expect(s).not.toMatch(/fill-opacity="\.6"/)
})

test('finding 7: the bare Statistics screen ends under its footer line; its list and rows stay where they were', () => {
  const sr = statRows('General', true)
  expect([sr.top, sr.bottom, sr.fit]).toEqual([24, 167, 12])
  // the footer separator's 2 rows are the picture's last: 169 GUI px, no menu dirt under them
  expect(size(statistics(2, 'General', { controls: false }))).toEqual([660, 338])
  // with the drawn tabs and Done it is the game's screen as before
  expect(size(statistics(2, 'General', {}))).toEqual([660, 400])
  for (const tab of ['Blocks', 'Items', 'Mobs']) expect(size(statistics(2, tab, { controls: false }))[1]).toBe(338)
})

test('the Statistics tab: a Model too long for its column gets a line of its own across both; short rows keep two to a line', () => {
  const long = hudStatRows({ ...view, model: { name: 'Opus 5.5', tier: 'diamond', effort: 'xhigh' } } as never, NOW)
  expect(long[0]![1]).toBe('Opus 5.5 (Diamond), effort xhigh')
  const s = statsPicture(2, long)
  // 8 rows: Model alone on line 1, then 7 two to a line (4 lines): 5 lines, 22 + 50 + 6 GUI px
  expect(size(s)).toEqual([640, 156])
  // its faint band runs across both columns (308 wide); the two-column bands are 152 wide
  expect(s).toContain('<rect x="5" y="17" width="308" height="10" fill="#000" fill-opacity=".07"/>')
  expect(s).toContain('<rect x="5" y="37" width="152" height="10" fill="#000" fill-opacity=".07"/>')
  // rows that all fit are laid out as before: two to a line, in order
  const short = statsPicture(2, [['Model', 'Opus'], ['Prompts sent', '97'], ['Cache', 'in use']])
  expect(size(short)).toEqual([640, 96])
  expect(short).toContain('<rect x="161" y="17" width="152" height="10" fill="#000" fill-opacity=".07"/>')
})

test('Game grey: the 4th Chat look sets Colours Grey and Veil 100%; its glass has no tint, so each mode keeps its own panel colour', () => {
  expect(CHAT_LOOKS.grey).toEqual({ tint: null, blur: 16, colours: 'grey', veil: 100 })
  const o = setOption({ ...defaultsFrom(), backdrop: 'dirt' }, 'chatLook', 'grey')
  expect([o.chatLook, o.colours, o.veil]).toEqual(['grey', 'grey', 100])
  const a = themeArgs(o)!
  expect(a.backdrop).toEqual({ scene: 'hb-dirt', glass: { opacity: 1, blur: 16 } })
  // the colours' light half is the game's container grey with its dark grey words; the app's mode is never held
  expect(Object.keys(a)).toEqual(['colors', 'backdrop'])
  expect(JSON.stringify(a)).not.toMatch(/overrideColorScheme/)
})

test('the light-mode looks are the looks in use; a value that is not a look reads as the default', () => {
  expect(LIGHT_LOOK).toEqual({ column: 'panel', world: 'pale', band: 'plates', edge: 'none' })
  expect(lightLookOf({ band: 'footprint', column: 'nope' as never })).toEqual({ column: 'panel', world: 'pale', band: 'footprint', edge: 'none' })
  expect(lightLookOf(null)).toEqual(LIGHT_LOOK)
})

test('finding 2, the HUD-only band (Behind chat: World): the plates by default (dark mode keeps today\'s box); the box and the footprint when named', () => {
  const today = band({ ground: 'clear', lightLook: { band: 'box' } })
  expect(today).toContain(`<rect width="371" height="52" fill="#000" fill-opacity="${CLEAR_WASH}"/>`)
  // the default is the plates: without the light rules, today's box (classed) and no light rule
  expect(band({ ground: 'clear' })).toBe(band({ ground: 'clear', lightLook: { band: 'plates' } }))
  // naming today's look, or turning the light rules on, changes nothing of it
  expect(band({ ground: 'clear', lightLook: { band: 'box' }, lightRules: true })).toBe(today)
  // the footprint: no full-width box; the wash's three passes round the HUD's own parts (.4 inside in all)
  const fp = band({ ground: 'clear', lightLook: { band: 'footprint' } })
  expect(fp).not.toContain('<rect width="371" height="52" fill="#000"')
  const m = /<g fill="#000"><path d="([^"]+)" stroke="#000" stroke-width="4" opacity="\.12"\/><path d="\1" stroke="#000" stroke-width="2" opacity="\.14"\/><path d="\1" opacity="\.2"\/><\/g>/.exec(fp)
  expect(m).not.toBeNull()
  const first = /^M(\d+) (\d+)h(\d+)v(\d+)h-\3z/.exec(m![1]!)!.slice(1).map(Number)
  // round the meters, the bar and the hotbar (the HUD's 182 px and its figures), not the whole band
  expect(first[0]).toBeGreaterThan(40)
  expect(first[2]).toBeLessThan(300)
  expect(Math.abs(1 - 0.88 * 0.86 * 0.8 - CLEAR_WASH)).toBeLessThan(0.01)
  // the same in both modes: no light rule
  expect(fp).not.toMatch(/prefers-color-scheme/)
  // the plates: today's box, which a light-mode rule takes away only with the light rules on
  const pl = band({ ground: 'clear', lightLook: { band: 'plates' } })
  expect(pl).toContain(`<rect class="hb-cw" width="371" height="52" fill="#000" fill-opacity="${CLEAR_WASH}"/>`)
  expect(pl).not.toMatch(/prefers-color-scheme/)
  expect(band({ ground: 'clear', lightLook: { band: 'plates' }, lightRules: true })).toContain('@media (prefers-color-scheme:light){.hb-cw{display:none}}')
  // the band with its own world is not touched by any of them
  const own = band({ ground: 'world' })
  expect(band({ ground: 'world', lightLook: { band: 'footprint' } })).toBe(own)
})

test('finding 2: with the footprint or the plates the git readout sits on a dark backing', () => {
  const v = { ...view, git: { ...(view as { git: object }).git, branch: 'feat/desktop-mod', added: 120, removed: 345, tree: 'changes' } }
  const draw = (b: string) => hudSvg(v as never, { ...lookOptions(defaultsFrom(), { width: 1200, now: NOW, mode: 'dark', moments: {}, idPrefix: 'hb' }), ground: 'clear', lightLook: { band: b } } as never)
  const plate = /<rect x="\d+" y="\d+" width="\d+" height="10" fill="#000" fill-opacity="\.8"\/>/
  const box = draw('box')
  expect(box.alt).toMatch(/git feat\/desktop-mod/)
  expect(box.source).not.toMatch(plate)
  expect(draw('footprint').source).toMatch(plate)
  expect(draw('plates').source).toMatch(plate)
  // the footprint is one box round the HUD: the readout has its own backing, no second box round it
  expect(/<g fill="#000"><path d="M[^"]*z"/.test(draw('footprint').source)).toBe(true)
  expect(/<g fill="#000"><path d="M[^"]*zM/.test(draw('footprint').source)).toBe(false)
})

test('finding 8: a thin dark line round the band\'s own world, in light mode only, only when named and the light rules are on', () => {
  const own = band({ ground: 'world' })
  expect(own).not.toMatch(/prefers-color-scheme/)
  expect(band({ ground: 'world', lightLook: { edge: 'outline' } })).toBe(own)
  const lo = band({ ground: 'world', lightLook: { edge: 'outline' }, lightRules: true })
  expect(lo).toContain('<rect class="hb-lo" x=".25" y=".25" width="370.5" height="51.5" fill="none" stroke="#000" stroke-opacity=".5" stroke-width=".5"/>')
  expect(lo).toContain('.hb-lo{display:none}@media (prefers-color-scheme:light){.hb-lo{display:inline}}')
})

test('findings 1, 4 and 5, the window world: no light rule by default or without the probe\'s yes; with both, the grey behind the column and the pale wash, light mode only', () => {
  const o = defaultsFrom()
  const box = windowBox(null, 104)
  const today = windowScene(view as never, o, NOW, box)!.source
  expect(today).not.toMatch(/prefers-color-scheme/)
  // today's looks named, the light rules on: unchanged
  expect(windowScene(view as never, o, NOW, box, { lightLook: { column: 'none', world: 'dark' }, lightRules: true })!.source).toBe(today)
  // the light rules on with nothing named: the looks in use (the grey panel and the pale wash)
  expect(windowScene(view as never, o, NOW, box, { lightRules: true })!.source).toBe(windowScene(view as never, o, NOW, box, { lightLook: { column: 'panel', world: 'pale' }, lightRules: true })!.source)
  expect(windowScene(view as never, o, NOW, box, { lightLook: { column: 'wash', world: 'pale' }, lightRules: false })!.source).toBe(today)
  const lit = windowScene(view as never, o, NOW, box, { lightLook: { column: 'wash', world: 'pale' }, lightRules: true })!.source
  expect(lit).toContain('.hbbd-lc{display:none}@media (prefers-color-scheme:light){.hbbd-lc{display:inline}#hbbd-wash{fill:#FFF;fill-opacity:.2}}')
  // the grey: the column (780 CSS px, 390 GUI px) and the app's soft sides (170 CSS px, 85 GUI px each), its stops fading
  const g = /<linearGradient id="hbbd-lcg" gradientUnits="userSpaceOnUse" x1="(-?\d+)" x2="(-?\d+)" y1="0" y2="0">(.*?)<\/linearGradient><rect class="hbbd-lc" x="\1" width="(\d+)" height="\d+" fill="url\(#hbbd-lcg\)"\/>/.exec(lit)
  expect(g).not.toBeNull()
  expect(Number(g![2]) - Number(g![1])).toBe(Number(g![4]))
  expect(Math.abs(Number(g![4]) - (box.column / 2 + COLUMN_FADE))).toBeLessThanOrEqual(2)
  expect(g![3]).toContain(`stop-color="#C6C6C6" stop-opacity="${COLUMN_WASH}"`)
  expect(g![3]).toMatch(/^<stop offset="0" stop-color="#C6C6C6" stop-opacity="0"\/>/)
  // the grey lies over the wash, the last thing in the picture; the size rule holds
  expect(lit.indexOf('<rect id="hbbd-wash"')).toBeLessThan(lit.indexOf('<rect class="hbbd-lc"'))
  expect(lit.length).toBeLessThan(100_000)
  // each alone (the other named as the first look)
  expect(windowScene(view as never, o, NOW, box, { lightLook: { world: 'pale', column: 'none' }, lightRules: true })!.source).not.toContain('hbbd-lcg')
  expect(windowScene(view as never, o, NOW, box, { lightLook: { column: 'wash', world: 'dark' }, lightRules: true })!.source).not.toContain('#hbbd-wash{')
  // the other two: the container grey solid behind the column and its sides (a hard edge), and no wash at all
  const panel = windowScene(view as never, o, NOW, box, { lightLook: { column: 'panel', world: 'dark' }, lightRules: true })!.source
  expect(panel).toMatch(new RegExp(`<rect class="hbbd-lc" x="${g![1]}" width="${g![4]}" height="\\d+" fill="#C6C6C6"/></svg>$`))
  expect(panel).toContain('.hbbd-lc{display:none}@media (prefers-color-scheme:light){.hbbd-lc{display:inline}}')
  expect(windowScene(view as never, o, NOW, box, { lightLook: { world: 'clear', column: 'none' }, lightRules: true })!.source).toContain('@media (prefers-color-scheme:light){#hbbd-wash{display:none}}')
  // the looks in use together: the grey panel and the pale wash in one light rule, within the size rule
  const picks = windowScene(view as never, o, NOW, box, { lightRules: true })!.source
  expect(picks).toContain('.hbbd-lc{display:none}@media (prefers-color-scheme:light){.hbbd-lc{display:inline}#hbbd-wash{fill:#FFF;fill-opacity:.2}}')
  expect(picks).toMatch(/fill="#C6C6C6"\/><\/svg>$/)
  expect(picks.length).toBeLessThan(100_000)
})

test('the probe\'s Mode answer turns the light rules on in the kit; anything else leaves them off', async () => {
  const host = (answers: Record<string, boolean | null>) => ({
    store: { get: async () => ({ v: 1, at: NOW, answers }), set: async () => undefined },
    clock: { now: async () => NOW },
    ui: { invalidate: () => undefined },
  })
  try {
    for (const [cs, want] of [[true, true], [false, false], [null, false]] as const) {
      resetProbe()
      expect(K.lightRules()).toBe(false)
      await loadProbe(host({ dataUri: null, colorScheme: cs, hover: null, toolRow: null }))
      expect(K.lightRules()).toBe(want)
    }
  } finally {
    resetProbe()
  }
  expect(K.lightRules()).toBe(false)
})
