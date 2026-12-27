// The bar brings the piece of the world behind it (hooks/sites/behind.ts): when, how dark, and that it is the very picture
// the window shows, cut to the bar's place, with all that can pass there.
import { expect, test } from 'claude-code/testing'
import { hudSvg } from '../hooks/look/hud.js'
import * as K from '../hooks/look/kit.js'
import { defaultsFrom, lookOptions } from '../hooks/options.ts'
import type { Options } from '../hooks/options.ts'
import { windowScene } from '../hooks/sites/backdrop.ts'
import { ASK_MS, behindFor, behindOld, bringsSky, darkOver, edgeOver, KEEP_MS, later, near, noteWorld, pieceOf, resetBehind, through } from '../hooks/sites/behind.ts'

const NOW = new Date(2026, 11, 27, 22, 10).getTime()
const view = { five: { left: 62, resetMs: NOW + 3_600_000, resetLabel: '21:40', day: 'day' }, week: { left: 71, resetLabel: 'Wed' }, model: { name: 'Opus 5.6', tier: 'diamond', numeral: 'V' }, prompts: 3, moths: [], world: { seed: 's', folder: 'D:/webapp', user: 'steve' } } as never
const long = { ...(view as object), moths: ['running since 01:10', '30 compactions', 'x'] } as never
const box = { width: 3840, height: 1078, column: 773 }
const o = (more: Partial<Options> = {}): Options => ({ ...defaultsFrom({}), backdrop: 'world', veil: 50, reducedMotion: 'move', ...more } as Options)
const world = (v = view, x = o(), now = NOW) => ({ source: windowScene(v, x, now, box, { localMinutes: 1330 })!.source, at: now, state: 'a', box })
const place = { w: 770, h: 170, up: 91, dark: 0 }
const black = (s: string) => Number(/fill="#000" fill-opacity="([\d.]+)"\/><\/svg>$/.exec(s)![1])
// (plain blocks of colour in the places of a pack's pictures: the phantom that flies needs them)
const block = (w: number, h: number, c: string) => ({ w, h, pal: [c], rows: Array.from({ length: h }, () => 'A'.repeat(w)) })
const SIZES: Record<string, [number, number]> = { BodyBack: [5, 3], BodySide: [9, 3], HeadFront: [7, 3], HeadSide: [5, 3], TailBase: [6, 2], TailTip: [6, 1], WingBaseEdge: [9, 2], WingBaseTop: [9, 6], WingBaseUnder: [9, 6], WingTipEdge: [9, 1], WingTipTop: [9, 13], WingTipUnder: [9, 13] }
const PACK = { v: 2, source: { label: 'test' }, sprites: Object.fromEntries(Object.entries(SIZES).map(([n, [w, h]]) => ['ent.ph' + n, block(w, h, '#4a5a90ff')])) }
const flying = (fn: () => void) => { K.useTextures(PACK as never); try { fn() } finally { K.useTextures(null) } }
const phantoms = (s: string) => (s.match(/<g class="hbbd-lx\d/g) ?? []).length

test('the piece is the world\'s own picture, cut to the bar\'s place: the sky, the snow, and the phantoms that cross it', () => flying(() => {
  const w = world(long), b = pieceOf(w, NOW, place)!
  expect(b).toContain('viewBox="767.5 408.5 385 85"')
  expect(b).toContain('width="770" height="170"')
  expect([phantoms(w.source) > 0, phantoms(b)]).toEqual([true, phantoms(w.source)])
  expect(/-snow"/.test(b)).toBe(true)
  const sky = [...w.source.matchAll(/<rect (?:y="\d+" )?width="1920" height="\d+" fill="#[0-9A-F]{6}"[^>]*\/>/gi)].map((m) => m[0])
  expect([sky.length > 4, sky.every((r) => b.includes(r))]).toEqual([true, true])
  // no phantoms in the world, none in the piece
  expect(phantoms(pieceOf(world(), NOW, place)!)).toBe(0)
}))

test('what stands still beside the bar\'s place is left out, with the drawings only it used; what is there or crosses stays', () => {
  const body = '<style>.a-go{animation:a-far 9s linear infinite}@keyframes a-far{0%{transform:translate(0px)}100%{transform:translate(900px)}}.a-in{animation:a-bob 1s linear infinite}@keyframes a-bob{0%{transform:translate(0,-1px)}}</style>'
    + '<defs><path id="house"/><g id="farm"><use href="#hay"/></g><path id="hay"/><path id="bat"/><path id="tree"/></defs>'
    + '<rect width="1920" height="300" fill="#123"/><rect y="503" width="1920" height="8" fill="#0f0"/><rect x="100" y="400" width="50" height="50"/>'
    + '<use href="#house" x="200"/><g class="dim"><g transform="translate(1500 480)"><use href="#farm"/></g></g><use href="#tree" transform="translate(900 480) scale(.5)"/>'
    + '<g class="a-go"><use href="#bat"/></g><g class="a-in" transform="translate(1600 480)"><path d="M0 0"/></g><circle r="3"/>'
  const n = near(body, 767, 1153, 494)
  for (const has of ['height="300"', '#tree', '#bat', 'id="bat"', 'id="tree"', '<circle']) expect([has, n.includes(has)]).toEqual([has, true])
  for (const no of ['y="503"', 'x="100"', 'house', 'farm', 'hay', '1600']) expect([no, n.includes(no)]).toEqual([no, false])
  const w = world(long)
  expect(pieceOf(w, NOW, place)!.length < w.source.length * 0.6).toBe(true)
})

test('a piece made later goes on from where the window\'s picture is by then', () => {
  expect(later('animation:a 9s linear infinite;animation-delay:-2.5s', 3000)).toBe('animation:a 9s linear infinite;animation-delay:-5.5s')
  expect(later('animation:a 9s var(--e) -2.5s infinite', 3000)).toBe('animation:a 9s var(--e) -5.5s infinite')
  expect(later('animation:a 9s cubic-bezier(.3,0,.6,1) 1s infinite,b .5s linear -.25s 1 both', 1500)).toBe('animation:a 9s cubic-bezier(.3,0,.6,1) -0.5s infinite,b .5s linear -1.75s 1 both')
  expect(later('animation-delay:-1s,-2s', 500)).toBe('animation-delay:-1.5s,-2.5s')
  expect(later('animation-duration:9s;animation-timing-function:steps(4)', 500)).toBe('animation-duration:9s;animation-timing-function:steps(4)')
  expect(later('animation-delay:-1s', 0)).toBe('animation-delay:-1s')
})

test('Bar Glass is the black over it: all black at 100%, none at 0%; from 40% on it is one with the chat, under that its edges go over softly', () => {
  expect([through(0), Math.round(through(50) * 100), through(100)]).toEqual([1, 22, 0])
  expect(darkOver(o({ barGlass: 100 }))).toBe(1)
  expect(darkOver(o({ barGlass: 0 })) < darkOver(o({ barGlass: 40 }))).toBe(true)
  expect([darkOver(o({ barGlass: 0 })), darkOver(o({ barGlass: 0, veil: 100 }))]).toEqual([0, 0])
  expect(Math.abs(darkOver(o({ barGlass: 40 })) - (1 - through(50) * 0.6)) < 1e-9).toBe(true)
  expect(darkOver(o({ barGlass: 40, veil: 20 })) < darkOver(o({ barGlass: 40 }))).toBe(true)
  // the edge and the black over the piece come to the chat's own shade
  expect(Math.abs((1 - darkOver(o({ barGlass: 10 }))) * (1 - edgeOver(o({ barGlass: 10 }))) - through(50)) < 1e-9).toBe(true)
  expect([edgeOver(o({ barGlass: 40 })), edgeOver(o({ barGlass: 100 })), edgeOver(o({ barGlass: 0, veil: 0 }))]).toEqual([0, 0, 0])
  resetBehind()
  noteWorld(world())
  const at = (barGlass: number) => black(behindFor(o({ barGlass } as Partial<Options>), NOW, { width: 743, h: 140 })!.source)
  expect([at(100), at(40) < at(80)]).toEqual([1, true])
  const clear = behindFor(o({ barGlass: 0 } as Partial<Options>), NOW, { width: 743, h: 140 })!.source
  expect([/fill="#000" fill-opacity="0"\/>/.test(clear), (clear.match(/id="hbbe-/g) ?? []).length, /hbbe-/.test(behindFor(o(), NOW, { width: 743, h: 140 })!.source)]).toEqual([true, 4, false])
})

test('it is as large as the app\'s box and a pixel more; the same piece while the window shows the same picture', () => {
  resetBehind()
  const at = { width: 743, h: 140 }
  expect(behindFor(o(), NOW, at)).toBe(null)
  const w = world()
  noteWorld(w)
  const a = behindFor(o(), NOW, at)!
  expect([a.w, a.h]).toEqual([770, 170])
  expect(behindFor(o(), NOW + 1000, at)!.source).toBe(a.source)
  expect(behindFor(o({ barGlass: 0 } as Partial<Options>), NOW + 1000, at)!.source === a.source).toBe(false)
  resetBehind()
  expect(behindFor(o(), NOW, at)).toBe(null)
})

test('the band is asked for again when the world has something new in it, or the piece is old; not at every drawing, never in a rush', () => flying(() => {
  resetBehind()
  const at = { width: 743, h: 140 }
  noteWorld(world())
  behindFor(o(), NOW, at)
  expect(behindOld(NOW + 1000)).toBe(false)
  noteWorld({ ...world(), at: NOW + 1000 })
  expect(behindOld(NOW + 1000)).toBe(false)
  noteWorld({ ...world(long), at: NOW + 2000, state: 'b' })
  expect([behindOld(NOW + 2000), behindOld(NOW + 2000 + ASK_MS - 1), behindOld(NOW + 2000 + ASK_MS)]).toEqual([true, false, true])
  expect(phantoms(behindFor(o(), NOW + 4000, at)!.source) > 0).toBe(true)
  expect(behindOld(NOW + 9000)).toBe(false)
  noteWorld({ ...world(long), at: NOW + 9000, state: 'b' })
  expect(behindOld(NOW + 4000 + KEEP_MS)).toBe(true)
}))

test('only with the world behind the chat and the hearts, and only in the chat\'s clear looks', () => {
  expect(bringsSky(o({ chatLook: 'chat' }))).toBe(true)
  for (const x of [{ backdrop: 'dirt' }, { backdrop: 'off' }, { ground: 'dirt' }, { chatLook: 'solid' }, { chatLook: 'frost' }, { chatLook: 'grey' }] as Partial<Options>[]) expect([x, bringsSky(o({ chatLook: 'chat', ...x }))]).toEqual([x, false])
  // the bar's own ground has no black then
  expect(/<rect[^>]*fill="#000" fill-opacity="0.4"/.test(hudSvg(view, { ...(lookOptions(o(), { width: 743, now: NOW, localMinutes: 1330 }) as object), ground: 'clear', wash: 0 } as never).source)).toBe(false)
})
