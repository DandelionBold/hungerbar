// a power cut left his saved settings unreadable (a file of zeros), so every session started on
// the starting values, kept them after the file was put back, and a press there would have saved them over his.
// Checked here: the follow makes good a start that could not read the store; a press before that puts only what it
// changed over his; nothing is written while the store cannot be read; /hb status says so. Our own data only.
import { expect, test } from 'claude-code/testing'
import { defaultsFrom, followStore, loadOptions, OPTIONS_KEY, resetOptionsCache, saveOptions, setOption, unreadWords } from '../hooks/options.ts'
import type { Options } from '../hooks/options.ts'

const HIS = { ...defaultsFrom(), backdrop: 'world', reducedMotion: 'move', veil: 50, v: 5 }
function host(value: unknown) {
  const h = {
    broken: true, value, writes: [] as unknown[], atom: null as Options | null,
    $: {
      store: {
        get: async (k: string) => { if (h.broken) throw new Error('unreadable'); return k === OPTIONS_KEY ? h.value : undefined },
        set: async (_k: string, v: unknown) => { if (h.broken) throw new Error('unreadable'); h.writes.push(v); h.value = v },
      },
      state: { get: async () => ({ value: undefined }), set: async (_r: unknown, v: { value: Options }) => { h.atom = v.value } },
    } as never,
  }
  return h
}

test('a start that could not read the store takes his options as soon as it answers, and says so until then', async () => {
  resetOptionsCache()
  try {
    const h = host(HIS)
    expect((await loadOptions(h.$)).backdrop).toBe(defaultsFrom().backdrop)
    expect(unreadWords()).toMatch(/^saved settings: could not be read/)
    expect(await followStore(h.$)).toBeNull() // still damaged
    expect(unreadWords()).not.toBeNull()
    h.broken = false
    const seen: Options[] = []
    expect(await followStore(h.$, {}, async (x) => { seen.push(x) })).toMatchObject({ backdrop: 'world', reducedMotion: 'move', veil: 50 })
    expect(seen).toHaveLength(1) // the look gets them too
    expect(h.atom).toMatchObject({ backdrop: 'world', reducedMotion: 'move' })
    expect(unreadWords()).toBeNull()
    expect(await followStore(h.$)).toBeNull()
    expect(h.writes).toEqual([])
  } finally { resetOptionsCache() }
})

test('a press in such a session never saves the starting values over his: nothing while unreadable, then only what it changed', async () => {
  resetOptionsCache()
  try {
    const h = host(HIS)
    const o = await loadOptions(h.$)
    expect(await saveOptions(h.$, setOption(o, 'clouds', false))).toBe(false)
    expect(h.writes).toEqual([])
    h.broken = false
    // the next press, before the follow has read the store
    expect(await saveOptions(h.$, setOption(h.atom!, 'glint', false))).toBe(true)
    expect(h.value).toMatchObject({ backdrop: 'world', reducedMotion: 'move', veil: 50, glint: false })
    expect(h.atom).toMatchObject({ backdrop: 'world', glint: false })
    expect(await followStore(h.$)).toMatchObject({ backdrop: 'world', reducedMotion: 'move', glint: false })
    expect(h.writes).toHaveLength(1)
  } finally { resetOptionsCache() }
})

test('a store that answers and holds no options (a new person) keeps the starting values and saves as before', async () => {
  resetOptionsCache()
  try {
    const h = host(undefined)
    const o = await loadOptions(h.$)
    h.broken = false
    expect(await followStore(h.$)).toBeNull()
    expect(unreadWords()).toBeNull()
    expect(await saveOptions(h.$, setOption(o, 'clouds', false))).toBe(true)
    expect(h.value).toMatchObject({ clouds: false })
  } finally { resetOptionsCache() }
})
