// claude plugin test desktop: the Screens part (hooks/screens/) over the engine's own $: every app Button of the Game
// Menu, the Options pages, the Textures page, the Inventory, Statistics and Debug pressed as a person would, the
// counters, the corner widget's scoreboard, and the panes passing on the terminal.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine, Mounted } from 'claude-code/testing'
import type { On } from 'claude-code'

import { gamePageLayout, OPTION_PAGES } from '../hooks/look/screens.js'
import type { GamePage } from '../hooks/look/screens.js'

const NOW = Date.UTC(2026, 10, 16, 12, 0, 0)
const HOME = 'C:/u'

type World = {
  opened: { id: string; focus?: boolean; closeOnEscape?: boolean; placement?: string }[]
  closed: string[]
  fills: { text: string; mode?: string; cursor?: number }[]
  submits: number
  draft: string
  runs: string[][]
  /** $.store, as the mod wrote it */
  store: Map<string, unknown>
}

function engine(on: On): World {
  const w: World = { opened: [], closed: [], fills: [], submits: 0, draft: '', runs: [], store: new Map() }
  mock.clock(on, { now: NOW })
  on('store.get', (_, e) => ({ value: w.store.get(e.key) }))
  on('store.set', (_, e) => {
    w.store.set(e.key, JSON.parse(JSON.stringify(e.value)))
    return { value: undefined }
  })
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  const rateLimits = [
    { kind: 'five_hour', percentUsed: 38, resetsAt: new Date(NOW + 2 * 3600_000).toISOString() },
    { kind: 'seven_day', percentUsed: 7, resetsAt: new Date(NOW + 3 * 86400_000).toISOString() },
  ]
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits, cost: { usd: 3.2 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 12 }))
  on('session.id', () => ({ value: '069a79f4-44e9-4726-a5be-fca90e38aaf5' }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.325' } as never }))
  on('settings.read', () => ({ value: { effortLevel: 'high' } as never }))
  on('agent.list', () => ({ value: [{ id: 'a1', status: 'running', description: 'Look around', type: 'Explore' }] as never }))
  on('fs.read', () => {
    throw new Error('ENOENT')
  })
  on('fs.exists', () => ({ value: false }))
  on('fs.stat', () => {
    throw new Error('ENOENT')
  })
  on('process.run', (_, e) => {
    w.runs.push([...((e as { argv?: string[] }).argv ?? [])])
    return { value: { exitCode: 2, stdout: '', stderr: 'import failed: no client jar there', isStdoutTruncated: false, isStderrTruncated: false } as never }
  })
  on('command.register', () => ({ value: { command: 'hb' } as never }))
  on('command.list', () => ({ value: [
    { name: 'compact', description: 'Clear the history but keep a summary. Takes a while.', source: 'builtin' },
    { name: 'clear', description: 'Start fresh', source: 'builtin' },
    { name: 'hb', description: 'Hungerbar', source: 'plugin', plugin: 'hungerbar' },
    { name: 'drawio', description: 'Draw a diagram', source: 'user' },
  ] as never }))
  on('tool.list', () => ({ value: [
    { name: 'Read', description: 'Reads a file.', mcp: false },
    { name: 'Grep', description: 'Searches text.', mcp: false },
    { name: 'Bash', description: 'Runs a command.', mcp: false },
  ] }))
  on('prompt.read', () => ({ value: { text: w.draft, cursor: w.draft.length } }))
  on('prompt.fill', (_, e) => {
    w.fills.push({ text: e.text, ...(e.mode ? { mode: e.mode } : {}), ...(e.cursor !== undefined ? { cursor: e.cursor } : {}) })
    return { isFilled: true }
  })
  on('prompt.submit', (_, e) => {
    w.submits++
    // a prompt the person typed enters (Statistics counts it); anything else is held back here
    return (e.origin?.kind === 'composer' ? { text: e.text } : { drop: 'not in a test' }) as never
  })
  on('tool.call', (_, e) => (String(e.tool) === 'Bash' ? { result: 'no shell here', isError: true, text: 'no shell here' } : { result: {}, text: 'ok' }) as never)
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('ui.open', (_, e) => {
    w.opened.push({ id: e.id, ...(e.focus ? { focus: true } : {}), ...(e.closeOnEscape ? { closeOnEscape: true } : {}), ...(e.placement ? { placement: e.placement } : {}) })
    return { value: { isPlaced: true } }
  })
  on('ui.panes', () => ({ value: w.opened.filter((p) => !w.closed.includes(p.id)).map((p) => ({ id: p.id, title: p.id, isShown: true, isFocused: false, isPlaced: true })) as never }))
  on('ui.close', (_, e) => {
    w.closed.push(e.id)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.attach', (_, e) => ({ clientId: e.clientId }))
  on('command.run', () => ({}))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  return w
}

async function hb($: Engine, args: string): Promise<string> {
  const r = await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as unknown as Parameters<Engine['command']['run']>[0])
  return r.text ?? ''
}

async function started($: Engine, on: On): Promise<World> {
  const w = engine(on)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  return w
}

const pane = (id: 'hb-menu' | 'hb-options' | 'hb-widget', surface: 'desktop' | 'terminal' = 'desktop', extra: Record<string, unknown> = {}) =>
  ({ plugin: 'hungerbar', component: 'Pane', requestId: id, surface, props: { title: id, isFocused: true, bodyColumns: 80, placement: id === 'hb-widget' ? 'widget' : 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {}, ...extra } }) as const

type Ui = Pick<Mounted, 'find' | 'findAll'>
const buttons = async (ui: Ui) => (await ui.findAll({ type: 'Button' })).map((b) => b.text)
const label = async (ui: Ui, key: string) => (await ui.find({ key }))?.text ?? ''
const texts = async (ui: Ui) => (await ui.findAll({ type: 'Text' })).map((t) => t.text).join('\n')

test('the Game Menu: its picture, the game\'s six buttons; each opens its screen and Done comes back; Back to Game closes; Esc closes', async ($, on) => {
  const w = await started($, on)
  expect(await hb($, '')).toBe('Game Menu opened.')
  // the open is a dialog Esc closes
  expect(w.opened.find((p) => p.id === 'hb-menu')).toEqual({ id: 'hb-menu', focus: true, closeOnEscape: true })
  const ui = await $.ui.mount(pane('hb-menu'))
  const svg = await ui.find({ type: 'Svg' })
  expect((svg?.props as { source: string }).source.length).toBeLessThan(100_000)
  // the game's six, in its layout (World Options... beside Options..., Debug in the row of the small buttons);
  // then, dim and apart, the lab (ours, not the game's)
  expect(await buttons(ui)).toEqual(['Back to Game', 'Inventory', 'Statistics', 'Debug', 'Options...', 'World Options...', 'Hungerbar lab'])
  const screens: [string, RegExp, string][] = [['menu-inventory', /Active effects/, 'inv-done'], ['menu-statistics', /Counted by Hungerbar/, 'st-done'], ['menu-options', /Hides the band/, 'opt-done'], ['menu-world', /the 5 hours are one day/, 'opt-done'], ['menu-debug', /Hungerbar \d+\.\d+\.\d+ \(desktop mod\)/, 'db-done']]
  for (const [open, shows, done] of screens) {
    await ui.press({ key: open })
    expect(await texts(ui)).toMatch(shows)
    await ui.press({ key: done })
    expect(await buttons(ui)).toContain('Back to Game')
  }
  await ui.press({ key: 'menu-back' })
  expect(w.closed).toEqual(['hb-menu'])
  // /hb again starts at the Game Menu, whatever screen was left open
  await ui.press({ key: 'menu-debug' })
  await hb($, '')
  expect(await buttons(ui)).toContain('Back to Game')
  await ui.unmount()
  expect(w.submits).toBe(0)
})

test('/hb inventory, /hb stats and /hb debug open the Game Menu pane at that screen; help names them and the probe', async ($, on) => {
  await started($, on)
  expect(await hb($, 'debug')).toBe('Debug opened.')
  const ui = await $.ui.mount(pane('hb-menu'))
  expect(await texts(ui)).toMatch(/Hungerbar \d+\.\d+\.\d+ \(desktop mod\)/)
  expect(await hb($, 'inventory')).toBe('Inventory opened.')
  expect(await texts(ui)).toMatch(/Active effects/)
  expect(await hb($, 'stats')).toBe('Statistics opened.')
  expect(await texts(ui)).toMatch(/Counted by Hungerbar/)
  await ui.unmount()
  const help = await hb($, 'help')
  expect(help).toMatch(/\/hb inventory, \/hb stats, \/hb debug/)
  expect(help).toMatch(/\/hb probe/)
  // off desktop the panes say where the screens are, never "not built"
  const term = await $.ui.mount(pane('hb-menu', 'terminal'))
  expect(await texts(term)).toMatch(/drawn in the Claude desktop app/)
  await term.unmount()
})

test('Options: the game\'s Options screen; a press steps the value, applies at once, persists in the store and redraws; an unmet need or a greyed-out button says why and changes nothing; Done goes back a page', async ($, on) => {
  const w = await started($, on)
  await hb($, 'options')
  expect(w.opened.find((p) => p.id === 'hb-options')).toEqual({ id: 'hb-options', focus: true, closeOnEscape: true })
  const ui = await $.ui.mount(pane('hb-options'))
  // the game's Options screen: its buttons, in its order and its words
  expect(await buttons(ui)).toEqual(['Hide HUD: OFF', 'Online...', 'Skin Customization...', 'Music & Sounds...', 'Video Settings...', 'Controls...', 'Language...', 'Chat Settings...', 'Resource Packs...', 'Accessibility Settings...', 'Telemetry Data...', 'Credits & Attribution...', 'Reset everything', 'Done'])
  expect(await label(ui, 'opt-hidden')).toBe('Hide HUD: OFF')
  await ui.press({ key: 'opt-hidden' })
  expect(await label(ui, 'opt-hidden')).toBe('Hide HUD: ON')
  expect((w.store.get('options-v1') as { hidden: boolean }).hidden).toBe(true)
  expect(await hb($, 'status')).toMatch(/drawing: hidden \(F1\)/)
  await ui.press({ key: 'opt-hidden' })
  // a greyed-out button of the game's: it says why and changes nothing
  await ui.press({ key: 'opt-sounds' })
  expect(await texts(ui)).toMatch(/Hungerbar makes no sound, so nothing of it is here/)
  expect(await label(ui, 'opt-sounds')).toBe('Music & Sounds...')
  await ui.press({ key: 'opt-video' })
  expect(await label(ui, 'opt-place')).toBe('Place: Band')
  await ui.press({ key: 'opt-place' })
  expect(await label(ui, 'opt-place')).toBe('Place: Corner widget')
  expect((w.store.get('options-v1') as { place: string }).place).toBe('corner')
  // Place moved off the band: the widget opened
  expect(w.opened.some((p) => p.id === 'hb-widget')).toBe(true)
  // the game's word for Size
  expect(await label(ui, 'opt-size')).toBe('GUI Scale: 2x')
  // Numbers OFF (the default): the session number cannot step, and says why; ON, it steps
  expect(await label(ui, 'opt-numbers')).toBe('Numbers: OFF')
  await ui.press({ key: 'opt-numbersSession' })
  expect(await label(ui, 'opt-numbersSession')).toBe('Session number: ON')
  expect(await texts(ui)).toMatch(/Numbers are OFF/)
  await ui.press({ key: 'opt-numbers' })
  expect(await label(ui, 'opt-numbers')).toBe('Numbers: ON')
  // Done: back a page, to the main page
  await ui.press({ key: 'opt-done' })
  expect(await label(ui, 'opt-video')).toBe('Video Settings...')
  // Controls > Mouse Settings: Hover and click, ON until turned off, with a tip that says how to turn it off
  await ui.press({ key: 'opt-controls' })
  await ui.press({ key: 'opt-mouse' })
  expect(await label(ui, 'opt-pointer')).toBe('Hover and click: ON')
  expect(await texts(ui)).toMatch(/Turn it off here or with \/hb pointer off/)
  await ui.press({ key: 'opt-pointer' })
  expect(await label(ui, 'opt-pointer')).toBe('Hover and click: OFF')
  // Done goes back one page at a time: Mouse Settings, Controls, Options, then out
  await ui.press({ key: 'opt-done' })
  expect(await label(ui, 'opt-mouse')).toBe('Mouse Settings...')
  await ui.press({ key: 'opt-keys' })
  expect(await texts(ui)).toMatch(/Hungerbar has one key: Open Menu, on this page/)
  await ui.press({ key: 'opt-done' })
  expect(await label(ui, 'opt-controls')).toBe('Controls...')
  await ui.press({ key: 'opt-done' })
  expect(w.closed).toContain('hb-options')
  await ui.unmount()
})

test('Options: every button of every page can be pressed: each value row steps or says why, each page opens and Done comes back, each greyed-out button says why', async ($, on) => {
  await started($, on)
  await hb($, 'options')
  const ui = await $.ui.mount(pane('hb-options'))
  const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const seen = new Set<string>()
  const visit = async (page: GamePage): Promise<void> => {
    seen.add(page)
    for (const b of gamePageLayout(page).buttons) {
      if (b.kind === 'row' && b.row && !b.row.action && b.row.values.length) {
        const before = await label(ui, `opt-${b.id}`)
        expect(before).toMatch(new RegExp(`^${esc(b.row.label)}: `))
        await ui.press({ key: `opt-${b.id}` })
        const after = await label(ui, `opt-${b.id}`)
        // stepped, or left as it was with the reason said on the page
        if (after === before) expect(await texts(ui)).toMatch(/Only where its small program can run|import them first|run \/hb probe first|Numbers are OFF|hotbar is hidden|Motion is Still|nothing else to choose/)
      } else if (b.kind === 'opens') {
        await ui.press({ key: `opt-${b.id}` })
        await visit(b.opens!)
        await ui.press({ key: 'opt-done' })
        expect(await label(ui, `opt-${b.id}`)).toBe(b.label)
      } else if (b.kind === 'grey') {
        await ui.press({ key: `opt-${b.id}` })
        expect(await texts(ui)).toMatch(new RegExp(esc(b.why!)))
      }
    }
  }
  await visit('options')
  // every page but World Options (the Game Menu's) opens from Options
  expect([...seen].sort()).toEqual(['access', 'chat', 'controls', 'language', 'mouse', 'online', 'options', 'packs', 'skin', 'video'])
  expect(await label(ui, 'opt-reset')).toBe('Reset everything')
  // Reset everything on the main page: the first press asks, the second does it (the visit pressed Hide HUD: ON)
  expect(await label(ui, 'opt-hidden')).toBe('Hide HUD: ON')
  await ui.press({ key: 'opt-reset' })
  expect(await label(ui, 'opt-hidden')).toBe('Hide HUD: ON')
  expect(await texts(ui)).toMatch(/Press Reset everything again/)
  await ui.press({ key: 'opt-reset' })
  expect(await label(ui, 'opt-hidden')).toBe('Hide HUD: OFF')
  expect(await texts(ui)).toMatch(/Every option is back/)
  await ui.unmount()
})

test('Textures: one Minecraft / Ours button per piece family, Use all ours, Use all Minecraft needs a pack, the status line, and the import', async ($, on) => {
  const w = await started($, on)
  await hb($, 'options')
  const ui = await $.ui.mount(pane('hb-options'))
  // (the game's Resource Packs...)
  await ui.press({ key: 'opt-packs' })
  const families = OPTION_PAGES.textures.filter((r) => r.family)
  for (const f of families) expect(await label(ui, `opt-${f.key}`)).toMatch(/: (Minecraft|Ours)/)
  expect(await texts(ui)).toMatch(/No game files found on this PC/)
  // no pack: Set and Use all Minecraft say why
  await ui.press({ key: 'opt-textureSet' })
  expect(await texts(ui)).toMatch(/No game files found: import them first/)
  await ui.press({ key: 'opt-useAllGame' })
  expect(await texts(ui)).toMatch(/import them first/)
  // Use all ours: every piece our own drawing
  await ui.press({ key: 'opt-useAllMine' })
  const stored = w.store.get('options-v1') as Record<string, unknown>
  for (const f of families) expect(stored[f.key]).toBe('mine')
  // the import: nothing typed, then a folder typed and Import pressed
  await ui.press({ key: 'tex-import' })
  expect(await texts(ui)).toMatch(/Type where your game is first/)
  await ui.input({ key: 'tex-path', text: 'D:/games/.minecraft', kind: 'change' })
  await ui.press({ key: 'tex-import' })
  expect(w.runs.at(-1)).toContain('D:/games/.minecraft')
  expect(await texts(ui)).toMatch(/The import did not work: no client jar there\. Nothing was changed\./)
  // Enter in the field imports too
  await ui.input({ key: 'tex-path', text: 'D:/other' })
  expect(w.runs.at(-1)).toContain('D:/other')
  await ui.unmount()
})

test('Inventory: the app\'s commands, tools and helpers in tabs; the search filters; a press fills the prompt box, keeps the draft and never sends', async ($, on) => {
  const w = await started($, on)
  await hb($, '')
  const ui = await $.ui.mount(pane('hb-menu'))
  await ui.press({ key: 'menu-inventory' })
  // (now the Inventory opens on Steve's survival inventory; the app's commands, tools and helpers are one press away)
  await ui.press({ key: 'inv-creative' })
  expect(await label(ui, 'inv-tab-Commands')).toBe('Commands (4)')
  expect(await label(ui, 'inv-tab-Tools')).toBe('Tools (3)')
  expect(await label(ui, 'inv-tab-Helpers')).toBe('Helpers (1)')
  expect((await ui.find({ type: 'Svg' }))?.props).toMatchObject({ alt: 'Inventory, Commands: 4 items' })
  // the search
  await ui.input({ key: 'inv-search', text: 'comp', kind: 'change' })
  expect((await ui.findAll({ type: 'Button' })).filter((b) => b.key?.startsWith('inv-command-')).map((b) => b.key)).toEqual(['inv-command-compact'])
  // a command goes first, the draft after it, the caret after the command
  w.draft = 'keep the tests'
  await ui.press({ key: 'inv-command-compact' })
  expect(w.fills.at(-1)).toEqual({ text: '/compact keep the tests', mode: 'replace', cursor: 9 })
  expect(await texts(ui)).toMatch(/\/compact is in the prompt box\. Press Enter to run it; nothing was sent\./)
  // with an empty box the command alone
  w.draft = ''
  await ui.press({ key: 'inv-command-compact' })
  expect(w.fills.at(-1)).toEqual({ text: '/compact ', mode: 'replace' })
  // a tool goes in at the caret
  await ui.input({ key: 'inv-search', text: '', kind: 'change' })
  await ui.press({ key: 'inv-tab-Tools' })
  w.draft = 'find the bug'
  await ui.press({ key: 'inv-tool-Grep' })
  expect(w.fills.at(-1)).toEqual({ text: ' use the Grep tool ', mode: 'insert' })
  // a helper is its @agent- mention
  await ui.press({ key: 'inv-tab-Helpers' })
  await ui.press({ key: 'inv-helper-Explore' })
  expect(w.fills.at(-1)).toEqual({ text: ' @agent-Explore ', mode: 'insert' })
  await ui.press({ key: 'inv-tab-Skills' })
  expect(await texts(ui)).toMatch(/No skills yet/)
  expect(w.submits).toBe(0)
  await ui.press({ key: 'inv-done' })
  expect(await buttons(ui)).toContain('Back to Game')
  await ui.unmount()
})

test('Inventory: Steve\'s survival inventory first, his kit from the session\'s start; each hotbar slot chosen and pinned with the app\'s Buttons; the readings on its Statistics tab', async ($, on) => {
  const w = await started($, on)
  await hb($, '')
  const ui = await $.ui.mount(pane('hb-menu'))
  await ui.press({ key: 'menu-inventory' })
  const svg = (await ui.find({ type: 'Svg' }))?.props as { alt: string; source: string }
  expect(svg.alt).toMatch(/^Steve's inventory: 7 kinds of items/)
  expect(svg.source.length).toBeLessThan(100_000)
  // his kit, kept in this session's world (per session, under the session's id): the model's four tools (Opus:
  // diamond), the rod, the bow and 16 arrows; the project's world (from an earlier version) is not written
  const inv = w.store.get('inv@069a79f4-44e9-4726-a5be-fca90e38aaf5') as { items: Record<string, number>; counted: number }
  expect(w.store.get('inv:c:/work')).toBeUndefined()
  expect(inv.items).toEqual({ 'pickaxe-diamond': 1, 'shovel-diamond': 1, 'axe-diamond': 1, 'hoe-diamond': 1, fishingRod: 1, bow: 1, arrow: 16 })
  expect(inv.counted).toBe(NOW)
  const t = await texts(ui)
  expect(t).toMatch(/nothing comes from the air/)
  expect(t).toMatch(/He has: Diamond Pickaxe, Diamond Shovel, Diamond Axe, Diamond Hoe, Fishing Rod, Bow, Arrow 16\./)
  // the hotbar holds only his own things: all nine slots his, his tools first, nothing pinned
  expect(t).toMatch(/1\. Steve's: Diamond Pickaxe/)
  expect(t).toMatch(/2\. Steve's: Diamond Shovel/)
  expect(t).toMatch(/7\. Steve's: Arrow x16/)
  expect(t).toMatch(/8\. Steve's \(empty\)/)
  expect(t).not.toMatch(/Model pickaxe|Prompts book/)
  expect(t).toMatch(/Active effects/)
  // nine slots, each with Choose... and Pin
  for (let i = 0; i < 9; i++) { expect(await label(ui, `inv-slot-${i}`)).toBe('Choose...'); expect(await label(ui, `inv-pin-${i}`)).toBe('Pin') }
  const hotbar = () => (w.store.get('options-v1') as { hotbar: { k: string | null; pin: boolean }[] | null } | undefined)?.hotbar ?? null
  // the 7th slot: his axe, pinned; no reading is offered any more
  await ui.press({ key: 'inv-slot-6' })
  expect((await buttons(ui)).some((x) => /a reading/.test(x))).toBe(false)
  await ui.press({ key: 'inv-put-axe-diamond' })
  expect(hotbar()![6]).toEqual({ k: 'axe-diamond', pin: true })
  expect(await texts(ui)).toMatch(/Slot 7 holds Diamond Axe, pinned: Steve will not move it\./)
  expect(await texts(ui)).toMatch(/3\. Steve's: Diamond Hoe/)
  // pinning one of his slots keeps what it shows there (his pickaxe), not an empty slot
  await ui.press({ key: 'inv-pin-0' })
  expect(hotbar()![0]).toEqual({ k: 'pickaxe-diamond', pin: true })
  expect(await texts(ui)).toMatch(/Slot 1 is pinned with Diamond Pickaxe: it never changes\./)
  await ui.press({ key: 'inv-pin-0' })
  expect(hotbar()![0]).toEqual({ k: 'pickaxe-diamond', pin: false })
  expect(await texts(ui)).toMatch(/Slot 1 is unpinned: Steve may put his tools there\./)
  // the axe chosen again for the 6th slot moves there: the 7th gives it up
  await ui.press({ key: 'inv-slot-5' })
  await ui.press({ key: 'inv-put-axe-diamond' })
  expect(hotbar()![5]).toEqual({ k: 'axe-diamond', pin: true })
  expect(hotbar()![6]).toEqual({ k: null, pin: false })
  // the readings: on the Statistics tab, the game's grey panel and the same lines in words
  await ui.press({ key: 'inv-stats' })
  const st = (await ui.find({ type: 'Svg' }))?.props as { alt: string; source: string }
  expect(st.alt).toMatch(/^Statistics: Model .+, Prompts sent .+, Cache .+, Money spent .+, Reset totem .+, Extra credits .+, Lines added .+, Lines removed .+$/)
  expect(st.source.length).toBeLessThan(100_000)
  expect(await texts(ui)).toMatch(/Prompts sent: /)
  expect(await texts(ui)).toMatch(/His hotbar holds only his own things/)
  await ui.press({ key: 'inv-steve' })
  // the first layout again
  await ui.press({ key: 'inv-hotbar-reset' })
  expect(hotbar()).toBe(null)
  // the app's commands, tools and helpers are one press away, and back
  await ui.press({ key: 'inv-creative' })
  expect(await label(ui, 'inv-tab-Commands')).toBe('Commands (4)')
  await ui.press({ key: 'inv-steve' })
  expect(((await ui.find({ type: 'Svg' }))?.props as { alt: string }).alt).toMatch(/^Steve's inventory/)
  await ui.press({ key: 'inv-done' })
  expect(await buttons(ui)).toContain('Back to Game')
  await ui.unmount()
  expect(w.submits).toBe(0)
})

test('Statistics: the counters the mod keeps, by tab, with their scope; a turn writes them to the store', async ($, on) => {
  const w = await started($, on)
  // Prompts sent counts the person's prompt.submit, no longer the turn.start (a turn alone is not a prompt)
  await $.prompt.submit({ text: 'go', wait: false, origin: { kind: 'composer' } } as never)
  await $.turn.start({ text: 'go', turnId: 't1' })
  await $.tool.call({ tool: 'Read', file_path: 'C:/work/src/a.ts' } as never)
  await $.tool.call({ tool: 'Read', file_path: 'C:/work/src/a.ts' } as never)
  await $.tool.call({ tool: 'Bash', command: 'ls' } as never)
  await $.turn.complete({ turnId: 't1', answer: 'done', durationMs: 65_000, isAborted: false, reason: 'answer', usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 9000, cache_creation_input_tokens: 0, model: 'claude-opus-4-1' } } as never)
  await hb($, '')
  const ui = await $.ui.mount(pane('hb-menu'))
  await ui.press({ key: 'menu-statistics' })
  const general = await texts(ui)
  expect(general).toMatch(/Prompts sent: 1/)
  expect(general).toMatch(/Tool calls: 3/)
  expect(general).toMatch(/Cache hit: 90%/)
  expect(general).toMatch(/Time Claude worked: 1 m/)
  expect(general).toMatch(/Counted by Hungerbar in the desktop app on this PC since/)
  await ui.press({ key: 'st-tab-Items' })
  expect(await texts(ui)).toMatch(/Read: used 2 times, failed 0 times/)
  expect(await texts(ui)).toMatch(/Bash: used 1 time, failed 1 time/)
  await ui.press({ key: 'st-tab-Blocks' })
  expect(await texts(ui)).toMatch(/src\/a\.ts: changed 0 times, written whole 0 times, read 2 times/)
  await ui.press({ key: 'st-tab-Mobs' })
  expect(await texts(ui)).toMatch(/No helpers ran yet/)
  expect((await ui.find({ type: 'Svg' }))?.props).toMatchObject({ alt: 'Statistics, Mobs: the helpers that ran' })
  const stored = w.store.get('stats-v1') as { prompts: number; tools: Record<string, { used: number }> }
  expect(stored.prompts).toBe(1)
  expect(stored.tools.Read!.used).toBe(2)
  await ui.press({ key: 'st-done' })
  await ui.unmount()
})

test('Debug: the raw readings and their sources, the drawing counts, the pack, the probe and the version', async ($, on) => {
  const w = await started($, on)
  await hb($, '')
  const ui = await $.ui.mount(pane('hb-menu'))
  await ui.press({ key: 'menu-debug' })
  const t = await texts(ui)
  expect(t).toMatch(/Hungerbar \d+\.\d+\.\d+ \(desktop mod\)/)
  expect(t).toMatch(/Session: 62% left/)
  expect(t).toMatch(/from the app's usage reading: 38% used/)
  expect(t).toMatch(/limits\.json: not found/)
  expect(t).toMatch(/View writes \(band redraws from data\): \d+/)
  expect(t).toMatch(/Largest picture: [\d,]+ characters/)
  expect(t).toMatch(/Textures: Ours; no pack found/)
  expect(t).toMatch(/Probe: not run on this PC yet/)
  expect(t).not.toMatch(/undefined|NaN|null/)
  // the probe's answers, once /hb probe has kept them
  w.store.set('probe-v1', { v: 1, at: NOW - 120_000, answers: { dataUri: true, colorScheme: false, hover: null, toolRow: null } })
  await ui.press({ key: 'db-done' })
  await ui.press({ key: 'menu-debug' })
  const p = await texts(ui)
  expect(p).toMatch(/Probe answers, given 2 min ago:/)
  expect(p).toMatch(/A picture drawn inside the band: works/)
  expect(p).toMatch(/light or dark mode inside the picture: does not work/)
  expect(p).toMatch(/Tooltips on hover in the band: not asked yet/)
  await ui.unmount()
})

test('the corner widget: the scoreboard with Session, Week, Context and Cost, against its corner; the terminal keeps the text line', async ($, on) => {
  await started($, on)
  const ui = await $.ui.mount(pane('hb-widget', 'desktop', { anchoredEdges: ['bottom', 'right'] }))
  const svg = (await ui.find({ type: 'Svg' }))?.props as { source: string; alt: string }
  expect(svg.alt).toMatch(/^Hungerbar scoreboard: Session 62% left, resets .+; Week 93% left, resets .+; Context 41% used; Cost \$3 this session$/)
  expect(svg.source.length).toBeLessThan(100_000)
  expect((await ui.drawn()) as unknown).toMatchObject({ type: 'Box', props: { justifyContent: 'flex-end' } })
  await ui.unmount()
  const term = await $.ui.mount(pane('hb-widget', 'terminal'))
  expect(await term.find({ type: 'Svg' })).toBeUndefined()
  await term.unmount()
})

test('off desktop the screens pass: the terminal draws what register.tsx draws there', async ($, on) => {
  await started($, on)
  for (const id of ['hb-menu', 'hb-options'] as const) {
    const ui = await $.ui.mount(pane(id, 'terminal'))
    expect(await ui.findAll({ type: 'Button' })).toEqual([])
    expect(await ui.find({ type: 'Svg' })).toBeUndefined()
    await ui.unmount()
  }
})
