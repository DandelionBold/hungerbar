// The texture pack from the person's own game: found in the Hungerbar cache dir (<cache>/textures/game.json, written
// there by the importer and never anywhere else), loaded, held for the look (K.useTextures), and the person's picks
// handed to it (K.useChoices). A small atom says what is in use. With no pack everything is drawn with our own
// drawings. The import runs the mod's own Node script (tools/textures/import-textures.mjs) through $.process.run,
// 60 s at most; a failed import says so in plain words and changes nothing. Takes the engine's `$` by shape only (no
// import of the engine), so node:test can run all of it. Never throws.
import { hungerbarCacheDir } from './cache-dir.ts'
import * as K from './look/kit.js'
import type { TexPack } from './look/kit.js'
import { loadOptions, textureChoices } from './options.ts'
import type { OptionFacts, Options, OptionsHost } from './options.ts'
import { heldWrote } from './held.ts'
import { warmBand, warmWorld } from './sites/look-warm.ts'

/** What is in use (kept equal to desktop/types/index.d.ts's copy by test/desktop-options.test.ts). */
export type TexState = { status: 'none' | 'loaded' | 'error'; label: string; count: number }
export const TEX_SHAPE = 'tex-1'
export const TEX0: TexState = { status: 'none', label: '', count: 0 }
/** The importer's longest run. */
export const IMPORT_TIMEOUT_MS = 60_000
/** Inside the cache dir: the pack, and where an import writes first (copied over the pack only when it is good). */
export const PACK_FILE = 'textures/game.json'
export const IMPORT_FILE = 'textures/import.json'

/** The atom (declared in PluginState as Shaped<TexState>): literal plugin and key, as the validator asks. */
const TEX_REF = { plugin: 'hungerbar', key: 'textures' } as const

/** What the warm-up needs of the engine's `$`: a call through the host to pause on (so the hooks that come
 *  meanwhile are answered), and a redraw once the pack is warm. */
export type WarmHost = { clock: { now: () => Promise<number> }; ui: { invalidate: (event: 'ui.render') => void } }
/** What this file needs of the engine's `$`. */
export type TexHost = OptionsHost & WarmHost & {
  env: { get: (name: string) => Promise<string | undefined> }
  fs: { read: (path: string) => Promise<string>; write: (path: string, text: string) => Promise<void>; exists: (path: string) => Promise<boolean>; stat: (path: string) => Promise<{ size: number; mtimeMs: number }> }
  process: { run: (argv: readonly string[], init?: { timeoutMs?: number }) => Promise<{ exitCode: number; stdout: string; stderr: string }> }
  clock: { after: (ms: number, f: () => void) => unknown }
  plugin: { root: string }
  state: OptionsHost['state'] & {
    get: (ref: typeof TEX_REF) => Promise<{ value?: { shape: string; value: TexState } | undefined }>
    set: (ref: typeof TEX_REF, value: { shape: string; value: TexState }) => Promise<unknown>
  }
}

// ---------- held ----------
/** The pack, held for the session (a hot reload drops it: startTextures reads it again). */
let held: TexPack | null = null
let heldLabel = ''
/** The pack file's path, size and time when it was read: the same file is not read and checked again. */
let heldStamp: string | null = null
/** The state last written to the atom, so it is written only when it changed. */
let stateJson: string | null = null

/** How many of the held pack's sprites were damaged and left out (our own drawing is used for those). */
let dropped = 0
export const heldPack = (): TexPack | null => held
export const heldDropped = (): number => dropped
/** The facts the Options pages and stepOption need about this PC's pack. */
export function packFacts(): OptionFacts {
  return held ? { pack: true, packLabel: heldLabel, packCount: Object.keys(held.sprites).length } : { pack: false }
}
/** Forgets the held pack and what was written (a test starts clean). */
export function resetTextures(): void {
  held = null
  heldLabel = ''
  heldStamp = null
  dropped = 0
  stateJson = null
  warmedFor = null
  warming = null
  wanted.clear()
  K.useTextures(null)
  K.useChoices([])
}

// ---------- the pack warmed outside the drawing ----------
// Measured on a busy PC: right after the mod's start the band and the world behind the chat took 2 to 3.5 s to
// draw (later ones 0.2 s), and past the app's 5 s the hooks worker is replaced. A picture with the pack works out every
// sprite it shows the first time (its indices, its merged colours, its paths or PNG), which was most of that, on a PC
// running several sessions (each session is a process of its own: they all start at once after a reload). So: a
// picture drawn before the pack is warm is drawn with our own drawings (drawWarm: cheap, nothing to work out), noting
// which of the pack's sprites it asked for; those are worked out here, a slice at a time between calls through the host
// (warmTextures: only what the pictures use, not the whole pack), and then everything is drawn again with the game's
// pictures. What is worked out stays with the pack's sprites (look/kit.js: later pictures only place them; a sprite a
// later picture needs first is worked out then, once), and the pack is held for the worker's life (read again only when
// its file changed: readPack), so every session a worker serves draws from the same warm pack.
/** The warm-up works this long between two pauses (ms). */
export const WARM_SLICE_MS = 20
/** After this long (ms) the pack is used as it is, warm or not (a warm-up that cannot pause must not hold it back). */
export const WARM_MAX_MS = 30_000
/** Pauses with nothing asked for before the pack is called warm: the pictures drawn in the same moment (the band and
 *  the world behind the chat) have each said what they need. */
export const WARM_QUIET = 2
/** A clock for durations: the worker's own, monotonic; the wall clock where there is none. */
const tick: () => number = typeof performance === 'object' && performance !== null && typeof performance.now === 'function' ? () => performance.now() : () => Date.now()
/** The pack (and the drawing mode, images or paths) the warm-up has finished, or null. */
let warmedFor: { pack: TexPack; images: boolean } | null = null
/** The warm-up running now: for which pack and mode. */
let warming: { pack: TexPack; images: boolean } | null = null
/** The names a picture drawn cold asked for: warmed first. */
const wanted = new Set<string>()
/** How the last warm-up went, for /hb status all. */
let warmNote = 'not run'
export const warmWords = (): string => warmNote

/** True when the pack in use can be drawn at once: our own drawings are on, or the pack is warm for this mode. Pure
 *  over the module's state. */
export function packReady(): boolean {
  if (K.textureSet() !== 'game' || !held) return true
  return !!warmedFor && warmedFor.pack === held && warmedFor.images === K.imagesOn()
}
/** at a start, with
 *  Minecraft's textures chosen, nothing is shown in our own drawings while the pack is still read and worked out: the
 *  band keeps its place empty, the world waits. Only at a start (an import later swaps as before), at most this long (a
 *  pack that never comes ready is no reason for no band), and never once the read says there is no pack. */
export const PACK_WAIT_MAX_MS = 8_000
let packRead = false
let startOver = false
let waitFrom: number | null = null
export function packWaiting(set: string): boolean {
  if (startOver || set !== 'game') return false
  waitFrom ??= tick()
  if ((packRead && packReady()) || tick() - waitFrom > PACK_WAIT_MAX_MS) {
    startOver = true
    return false
  }
  return true
}
/** A test, or a module's new life, starts as a start does. */
export function resetPackWait(): void {
  packRead = startOver = false
  waitFrom = null
}
/** Everything drawn again. Never throws. */
function drawAgain($: WarmHost): void {
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // the next change draws it
  }
}
/** One pause: a call through the host, so a hook that came meanwhile is answered first. Never throws. */
async function pause($: WarmHost): Promise<void> {
  try {
    await $.clock.now()
  } catch {
    // a refused call is still a pause
  }
}
/** Works out the sprites the pictures drawn cold asked for (drawWarm), a slice at a time, then calls the pack warm and
 *  has everything drawn again with it. Nothing asked for: it ends and waits for the next cold picture. One warm-up per
 *  pack and mode at a time; a new pack (an import) or mode ends the old one. Never throws, never writes state. */
export async function warmTextures($: WarmHost): Promise<void> {
  const pack = held
  const images = K.imagesOn()
  if (!pack || K.textureSet() !== 'game') return
  if ((warming && warming.pack === pack && warming.images === images) || (warmedFor && warmedFor.pack === pack && warmedFor.images === images)) return
  const me = { pack, images }
  warming = me
  const t0 = tick()
  let n = 0, slices = 0, quiet = 0, ms = 0, drawMs = 0
  let ready = false
  // (the names worked out in this run: a picture drawn cold again asks for them again, and that is no new work)
  const done = new Set<string>()
  try {
    for (;;) {
      // a pause first: a picture that started the warm-up is answered before any of it runs
      await pause($)
      if (held !== pack || warming !== me || K.imagesOn() !== images || K.textureSet() !== 'game') return
      const s0 = tick()
      let fresh = 0
      for (const name of wanted) {
        wanted.delete(name)
        if (done.has(name)) continue
        done.add(name)
        fresh++
        const s = pack.sprites[name]
        if (s) {
          try { K.warmSprite(s as never) } catch { /* drawn as it can be later */ }
          n++
        }
        if (tick() - s0 >= WARM_SLICE_MS) break
      }
      if (fresh) {
        quiet = 0
        ms += tick() - s0
        slices++
      } else if (++quiet >= WARM_QUIET) {
        // the pictures of this moment have said what they need: warm (none asked for anything: wait for one that does)
        ready = n > 0
        break
      }
      if (tick() - t0 > WARM_MAX_MS) { ready = true; break }
    }
    if (ready) {
      // (the pack's own drawing code warmed too, a small band and a small window world with the pack, each
      // after a pause, before the pack is called warm: the first picture with the pack ran that code cold in its hook,
      // six times a later one; sites/look-warm.ts)
      for (const piece of [warmBand, warmWorld]) {
        await pause($)
        if (held !== pack || warming !== me || K.imagesOn() !== images || K.textureSet() !== 'game') return
        const p0 = tick()
        piece(true)
        drawMs += tick() - p0
      }
      warmedFor = me
      warmNote = `${n} pictures the band and the world use worked out in ${Math.round(ms)} ms of work (${slices} slices of at most ${WARM_SLICE_MS} ms, ${Math.round(tick() - t0)} ms in all); the pack's others as they are first drawn; its drawing code warmed with a small band and world in ${Math.round(drawMs)} ms`
    }
  } catch {
    ready = true
    warmedFor = me
    warmNote = 'stopped by an error: the pack is drawn as it is'
  } finally {
    if (warming === me) warming = null
  }
  if (!ready) return
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // the next change draws it
  }
}
/** A picture through the pack: drawn at once when the pack is warm; else with our own drawings (cheap: no sprite to
 *  work out), noting the pack's names it asked for, and the warm-up started (it draws everything again when done). */
export function drawWarm<T>($: WarmHost, f: () => T): T {
  if (packReady()) return f()
  void warmTextures($).catch(() => undefined)
  return K.withoutPack(f, wanted)
}

const slash = (p: string) => p.replace(/\\/g, '/')
/** The Hungerbar cache dir: collect.ts pathsOf's rule (cache-dir.ts, the terminal's src/store.ts cacheDir). */
export async function cacheDirOf($: Pick<TexHost, 'env'>): Promise<string> {
  return hungerbarCacheDir($)
}

const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i
/** Each of the pack's characters with its index (a lookup, not a search, for each of a pack's 300,000 pixels). */
const ALPHA_IX = new Map([...K.TEX_ALPHA].map((c, i) => [c, i] as const))
const MAX_SIDE = 1024
const isSide = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= MAX_SIDE
/** True when a sprite can be drawn exactly as it says: w and h whole and positive, h rows of w pixels each, every
 *  character one of the pack's (TEX_ALPHA, '.' see-through), every index inside its palette of '#rrggbb(aa)' colours.
 *  The kit is guarded as well (look/kit.js texIndices), but a sprite that fails here is never handed to it. */
export function goodSprite(s: unknown): boolean {
  if (!s || typeof s !== 'object') return false
  const o = s as { w?: unknown; h?: unknown; pal?: unknown; rows?: unknown; cpp?: unknown }
  if (!isSide(o.w) || !isSide(o.h)) return false
  const cpp = o.cpp === undefined ? 1 : o.cpp
  if (cpp !== 1 && cpp !== 2) return false
  if (!Array.isArray(o.pal) || o.pal.length === 0 || o.pal.length > K.TEX_ALPHA.length ** cpp || !o.pal.every((c) => typeof c === 'string' && HEX.test(c))) return false
  if (!Array.isArray(o.rows) || o.rows.length !== o.h) return false
  const N = K.TEX_ALPHA.length, P = o.pal.length, W = o.w * cpp
  for (const r of o.rows) {
    if (typeof r !== 'string' || r.length !== W) return false
    for (let i = 0; i < r.length; i += cpp) {
      if (r[i] === '.' && (cpp === 1 || r[i + 1] === '.')) continue
      const a = ALPHA_IX.get(r[i]!), b = cpp === 2 ? ALPHA_IX.get(r[i + 1]!) : 0
      if (a === undefined || b === undefined) return false
      const v = cpp === 1 ? a : a * N + b
      if (v >= P) return false
    }
  }
  return true
}
/** A glyph of the pack's font: whole sizes, rows of 0 and 1 (the space has none). */
function goodGlyph(g: unknown): boolean {
  if (!g || typeof g !== 'object') return false
  const o = g as { w?: unknown; adv?: unknown; rows?: unknown }
  const whole = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 64
  if (!whole(o.w) || (o.adv !== undefined && !whole(o.adv)) || !Array.isArray(o.rows) || o.rows.length > 64) return false
  return o.rows.every((r) => typeof r === 'string' && r.length <= 64 && /^[01]*$/.test(r))
}

type PackJson = { v?: unknown; sprites?: unknown; font?: unknown; source?: unknown }
/** A pack's JSON parsed, or null when it is not a pack's shape. */
function packJson(text: string): PackJson | null {
  const p = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) as unknown
  if (!p || typeof p !== 'object') return null
  const o = p as PackJson
  if ((o.v !== 1 && o.v !== 2) || !o.sprites || typeof o.sprites !== 'object' || Array.isArray(o.sprites)) return null
  return o
}
/** What a check of a pack's JSON found: the pack with only its good sprites (null when it is not a pack, or none of
 *  its sprites is good), and how many sprites were dropped. */
export function checkPack(text: string): { pack: TexPack | null; dropped: number } {
  try {
    const o = packJson(text)
    if (!o) return { pack: null, dropped: 0 }
    const sprites: Record<string, unknown> = {}
    let dropped = 0
    for (const [name, s] of Object.entries(o.sprites as Record<string, unknown>)) {
      if (goodSprite(s)) sprites[name] = s
      else dropped++
    }
    return packOf(o, sprites, dropped)
  } catch {
    return { pack: null, dropped: 0 }
  }
}
/** checkPack's answer, a slice at a time: `pause` is awaited each `sliceMs` of checking, so the hooks
 *  that come meanwhile are answered (the check of a 566-picture pack is a fifth of a second here, more on a busy PC). */
export async function checkPackSliced(text: string, pause: () => Promise<unknown>, sliceMs = WARM_SLICE_MS): Promise<{ pack: TexPack | null; dropped: number }> {
  try {
    const o = packJson(text)
    if (!o) return { pack: null, dropped: 0 }
    await pause()
    const sprites: Record<string, unknown> = {}
    let dropped = 0, t0 = tick()
    for (const [name, s] of Object.entries(o.sprites as Record<string, unknown>)) {
      if (goodSprite(s)) sprites[name] = s
      else dropped++
      if (tick() - t0 >= sliceMs) {
        await pause()
        t0 = tick()
      }
    }
    return packOf(o, sprites, dropped)
  } catch {
    return { pack: null, dropped: 0 }
  }
}
/** The checked pack from its parsed JSON and its good sprites. */
function packOf(o: PackJson, sprites: Record<string, unknown>, dropped: number): { pack: TexPack | null; dropped: number } {
  try {
    if (Object.keys(sprites).length === 0) return { pack: null, dropped }
    const out: Record<string, unknown> = { ...o, sprites }
    // the font: kept only when it is a glyph table; a bad glyph is dropped (our own glyph is drawn for it)
    const glyphs = o.font && typeof o.font === 'object' ? (o.font as { glyphs?: unknown }).glyphs : undefined
    if (glyphs && typeof glyphs === 'object' && !Array.isArray(glyphs)) {
      const kept: Record<string, unknown> = {}
      for (const [ch, g] of Object.entries(glyphs as Record<string, unknown>)) if (goodGlyph(g)) kept[ch] = g
      out.font = { ...(o.font as object), glyphs: kept }
    } else delete out.font
    if (out.source !== undefined && (!out.source || typeof out.source !== 'object')) delete out.source
    return { pack: out as unknown as TexPack, dropped }
  } catch {
    return { pack: null, dropped: 0 }
  }
}
/** A pack from its JSON text with only its good sprites, or null when it is not one or none of them is good. */
export function parsePack(text: string): TexPack | null {
  return checkPack(text).pack
}
/** The label Options shows for a pack ("26.3"), from its source, else "your game". */
export function packLabel(p: TexPack): string {
  const l = p.source && typeof p.source.label === 'string' ? p.source.label.trim() : ''
  return (l || 'your game').slice(0, 40)
}

/** Hands the look the set and the picks: the pack while the options say Minecraft and a pack is held, else our own
 *  drawings; then the names drawn as ours. Returns which set is on. */
export function applyTextures(o: Options): 'game' | 'mine' {
  const set = K.useTextures(o.textureSet === 'game' ? held : null)
  K.useChoices(set === 'game' && held ? textureChoices(o, Object.keys(held.sprites)) : [])
  return set
}

/** Writes the atom only when its value changed. Never throws. */
async function setState($: TexHost, s: TexState): Promise<void> {
  const json = JSON.stringify(s)
  if (json === stateJson) return
  try {
    const cur = await $.state.get(TEX_REF)
    if (!(cur.value && cur.value.shape === TEX_SHAPE && JSON.stringify(cur.value.value) === json)) await $.state.set(TEX_REF, { shape: TEX_SHAPE, value: s })
    // (the drawings hold the pack's state in memory, held.ts)
    heldWrote($ as never, { ref: { plugin: 'hungerbar', key: 'textures' }, initial: null }, s)
    stateJson = json
  } catch {
    // a refused write (while drawing) is tried again on the next change
  }
}

/** Reads the pack from the cache dir and holds it (none: no file; error: a file that is not a pack, and nothing is
 *  held). Never throws. */
export async function readPack($: TexHost): Promise<TexState> {
  let s: TexState = TEX0
  try {
    const path = `${await cacheDirOf($)}/${PACK_FILE}`
    if (!(await $.fs.exists(path))) {
      held = null
      heldLabel = ''
      heldStamp = null
    } else {
      // the same file as the one held (its size and time): kept as it is, warm
      const stamp = await stampOf($, path)
      if (held && stamp !== null && stamp === heldStamp) {
        s = { status: 'loaded', label: heldLabel, count: Object.keys(held.sprites).length }
      } else {
        // only the sprites that can be drawn as they say are held; a pack with none is an error, never "0 pictures";
        // checked a slice at a time, so the hooks that come meanwhile are answered
        const { pack: p, dropped: n } = await checkPackSliced(await $.fs.read(path), () => pause($))
        held = p
        heldLabel = p ? packLabel(p) : ''
        heldStamp = p ? stamp : null
        dropped = p ? n : 0
        s = p ? { status: 'loaded', label: heldLabel, count: Object.keys(p.sprites).length } : { status: 'error', label: '', count: 0 }
      }
    }
  } catch {
    held = null
    heldLabel = ''
    heldStamp = null
    s = { status: 'error', label: '', count: 0 }
  }
  await setState($, s)
  return s
}
/** A file's path, size and time ("path|size|time"), or null when the engine cannot say. Never throws. */
async function stampOf($: TexHost, path: string): Promise<string | null> {
  try {
    const st = await $.fs.stat(path)
    return typeof st?.size === 'number' && typeof st?.mtimeMs === 'number' ? `${path}|${st.size}|${st.mtimeMs}` : null
  } catch {
    return null
  }
}

/** Applies options to a pack already held (a press on the Textures page): no file is read. */
export async function loadTextures($: TexHost, o: Options): Promise<TexState> {
  applyTextures(o)
  // (the game's set turned on: warmed off the drawing)
  void warmTextures($).catch(() => undefined)
  const s: TexState = held ? { status: 'loaded', label: heldLabel, count: Object.keys(held.sprites).length } : TEX0
  if (held) await setState($, s)
  return s
}

/** At session.start (desktop), after a hot reload, and after an import: read the pack, load the options (the
 *  starting picks seeded the first time a pack is present), hand both to the look. Never throws. */
export async function startTextures($: TexHost, userConfig: Readonly<Record<string, unknown>> = {}): Promise<{ options: Options; state: TexState }> {
  try {
    // (past the longest wait the band is drawn whatever the pack does)
    $.clock.after(PACK_WAIT_MAX_MS + 100, () => {
      if (!startOver) drawAgain($)
    })
  } catch {
    // the refresh draws it soon enough
  }
  const state = await readPack($)
  const options = await loadOptions($, userConfig, packFacts())
  applyTextures(options)
  const waited = !packRead && !startOver
  packRead = true
  // (nothing to wait for: no pack, or our own set; the warm-up draws again itself when it is done)
  if (waited && packReady()) drawAgain($)
  // the pack worked out off the drawing, a slice at a time; nothing waits on it
  void warmTextures($).catch(() => undefined)
  return { options, state }
}
/** The same as startTextures: the pack read again, the options and the look with it. */
export const reloadTextures = startTextures

// ---------- import ----------
/** The label for a pack from the path the person gave: a client jar's version (".../versions/26.3/26.3.jar" -> 26.3),
 *  else the last folder or file name without its extension. */
export function labelOf(from: string): string {
  const parts = slash(from).replace(/\/+$/, '').split('/').filter(Boolean)
  const last = parts.at(-1) ?? ''
  const base = last.replace(/\.(jar|zip)$/i, '')
  const generic = /^(textures|minecraft|assets)$/i.test(base)
  const v = generic ? (parts.find((p, i) => parts[i - 1]?.toLowerCase() === 'versions') ?? base) : base
  return (v || 'your game').slice(0, 40)
}
export type ImportResult = { ok: boolean; message: string; state: TexState; options?: Options }

const shortReason = (stderr: string) => {
  const line = stderr.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).find((l) => l.startsWith('import failed:')) ?? stderr.trim().split(/\r?\n/).at(-1) ?? ''
  return line.replace(/^import failed:\s*/, '').replace(/\s+/g, ' ').slice(0, 160)
}

/**
 * `/hb textures import <path> [extra path]` and the Options page: runs the importer on the person's own game (a
 * textures or assets folder, or a client .jar), into a file of its own first; only a pack with pictures in it is
 * copied over the one in use. Then everything is read again. Says what happened in plain words. Never throws.
 */
export async function importTextures($: TexHost, from: string, extra: string | null = null, userConfig: Readonly<Record<string, unknown>> = {}): Promise<ImportResult> {
  const now = (): TexState => (held ? { status: 'loaded', label: heldLabel, count: Object.keys(held.sprites).length } : TEX0)
  const src = typeof from === 'string' ? from.trim().replace(/^"(.*)"$/, '$1') : ''
  if (!src) return { ok: false, message: 'Say where your game is: a Minecraft folder or its .jar file. Nothing was changed.', state: now() }
  let cache: string
  try {
    cache = await cacheDirOf($)
  } catch {
    return { ok: false, message: 'The Hungerbar folder on this PC could not be found. Nothing was changed.', state: now() }
  }
  const out = `${cache}/${IMPORT_FILE}`
  const script = `${slash($.plugin.root).replace(/\/+$/, '')}/tools/textures/import-textures.mjs`
  const argv = ['node', script, '--from', src, ...(extra && extra.trim() ? ['--extra', extra.trim()] : []), '--out', out, '--version', labelOf(src)]
  let r: { exitCode: number; stdout: string; stderr: string }
  try {
    r = await $.process.run(argv, { timeoutMs: IMPORT_TIMEOUT_MS })
  } catch (e) {
    const msg = String((e as Error)?.message ?? e)
    const timedOut = /time ?out|timed out|still running/i.test(msg)
    // only a missing program is Node's absence; any other refusal says what it was (cut short), so nobody installs
    // Node.js for a problem it does not fix
    const noNode = /ENOENT|not found|not recognized/i.test(msg)
    return {
      ok: false,
      message: timedOut ? 'The import took longer than a minute and was stopped. Nothing was changed.'
        : noNode ? 'Node.js was not found, so nothing was imported. Install Node.js 20 or newer, then try again.'
          : `The importer could not start (${msg.slice(0, 120)}). Nothing was changed.`,
      state: now(),
    }
  }
  if (r.exitCode !== 0) {
    const why = shortReason(r.stderr)
    return { ok: false, message: `The import did not work${why ? `: ${why}` : ''}. Nothing was changed.`, state: now() }
  }
  let text: string
  try {
    text = await $.fs.read(out)
  } catch {
    return { ok: false, message: 'The import wrote nothing that could be read. Nothing was changed.', state: now() }
  }
  const p = parsePack(text)
  const count = p ? Object.keys(p.sprites).length : 0
  if (!p || count === 0) return { ok: false, message: 'No Minecraft pictures were found there. Nothing was changed. Give your game\'s folder or its .jar file.', state: now() }
  try {
    await $.fs.write(`${cache}/${PACK_FILE}`, text)
    await $.fs.write(out, '')
  } catch {
    return { ok: false, message: 'The pictures could not be saved on this PC. Nothing was changed.', state: now() }
  }
  // a new file: read and checked again, whatever its stamp says
  heldStamp = null
  const { options, state } = await startTextures($, userConfig)
  if (state.status !== 'loaded') return { ok: false, message: 'The pictures were saved but could not be read back. Our own drawings are used.', state, options }
  return { ok: true, message: `Imported ${state.count} pictures from ${state.label}. They stay on this PC.`, state, options }
}
