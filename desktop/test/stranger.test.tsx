// claude plugin test desktop: the first start on a new PC: nothing saved, no Minecraft pictures, no terminal Hungerbar,
// and a session with no reading yet. The band and Steve's world come with our own drawings, in time, with no error, and
// nothing asks for the game's files.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { NOW } from '../hooks/look/states.js'
import { LIMIT_MS } from '../hooks/speed.ts'
import { resetOptionsCache } from '../hooks/options.ts'
import { resetTextures } from '../hooks/textures.ts'

const HOME = 'C:/u'
function engine(on: On, said: string[]) {
  const clock = mock.clock(on, { now: NOW })
  mock.store(on, {})
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW, context: null, rateLimits: [], cost: null } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 0 }))
  on('session.id', () => ({ value: 'a-new-session' }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.354' } }))
  on('settings.read', () => ({ value: {} }))
  on('agent.list', () => ({ value: [] as never }))
  for (const k of ['fs.read', 'fs.stat', 'fs.list'] as const) on(k, () => { throw new Error('ENOENT') })
  on('fs.exists', () => ({ value: false }))
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.register', () => ({ value: { command: 'hb' } }))
  on('ui.status', (_, e) => { said.push(JSON.stringify(e)); return { value: undefined } })
  on('ui.notify' as never, ((_: unknown, e: unknown) => { said.push(JSON.stringify(e)); return { value: undefined } }) as never)
  on('ui.log', (_, e) => { said.push(JSON.stringify(e)); return { value: undefined } })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  return clock
}
const hb = async ($: Engine, args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''
const BAND = { plugin: 'hungerbar', component: 'AbovePrompt', requestId: 'band', surface: 'desktop', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 3, bodyColumns: 100, scroll: { offset: 0, bodyRows: 3 }, view: {} } } as const
const BACK = { plugin: 'hungerbar', component: 'Backdrop', requestId: 'b1', surface: 'desktop', viewport: { columns: 255, rows: 54 }, props: { scene: 'hb-world', plugin: 'hungerbar', glass: { blur: 0, opacity: 0.5 } } } as const
const slowestOf = (status: string, kind: string): number => {
  const m = new RegExp(`^speed, ${kind.replace(/[.()]/g, '\\$&')}: ([\\d.]+) s`, 'm').exec(status)
  return m ? Math.round(Number(m[1]) * 1000) : -1
}

test('a new person\'s first start, with nothing saved and no Minecraft pictures: the band and the world are drawn with our own drawings, in time, with no error', async ($, on) => {
  resetTextures()
  resetOptionsCache()
  const said: string[] = []
  const clock = engine(on, said)
  const st = $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  const [back, band] = await Promise.all([$.ui.mount(BACK as never), $.ui.mount(BAND as never)])
  await st
  await clock.settle()
  const all = await hb($, 'status all')
  expect(all).toMatch(/^band error: none$/m)
  for (const kind of ['ui.render behind the chat', 'ui.render band']) {
    expect(slowestOf(all, kind)).toBeGreaterThanOrEqual(0)
    expect(slowestOf(all, kind)).toBeLessThan(LIMIT_MS)
  }
  for (const part of [back, band]) {
    const svg = (await part.find({ type: 'Svg' }))?.props as { source: string; alt?: string }
    expect(svg.source.length).toBeGreaterThan(5_000)
    expect(svg.source.length).toBeLessThan(100_000)
    expect(svg.source).not.toMatch(/undefined|NaN|data:image/)
    // (no reading yet: nothing in the picture's words says a number it does not know)
    expect(svg.alt ?? '').not.toMatch(/undefined|NaN|null/)
  }
  // nothing speaks up by itself: no error, and nothing asks for Minecraft's files
  expect(said.join('\n')).not.toMatch(/minecraft|\.jar|import|error/i)
  await back.unmount()
  await band.unmount()
  resetOptionsCache()
  resetTextures()
})
