// Debug (the game's F3 screen): the raw readings, where each came from and how old it is, the drawing counts (view and
// memory writes, the band drawings seen, the one-shot timers), the largest picture, the pack, the probe's answers and
// the mod's version. The F3 picture shows the first lines; the lines under it show everything.
import type { EngineInterface, RenderElement } from 'claude-code'

import type { HudView, Live } from '../../types'
import { fableReadingWords, gitCountWords, pathsOf, readCached } from '../collect.ts'
import { readDemo, readLive, readOptions, readShown, readTextures, VERSION } from '../deps.ts'
import { packFacts } from '../textures.ts'
import { oneShotStats } from '../sites/band.tsx'
import { hudWrites, liveWriteCount, memoryWrites } from '../state.ts'
import { openScreen } from './menu.tsx'
import { picture, pictureRecord } from './parts.tsx'
import type { Site } from './parts.tsx'
import { debugPicture } from './pictures.ts'
import { crewWords } from '../look/crew.js'

export const PROBE_KEY = 'probe-v1'

/** "just now", "40 s ago", "15 min ago", "3 h ago". */
export function ago(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return 'just now'
  const s = Math.floor(ms / 1000)
  if (s < 5) return 'just now'
  if (s < 60) return `${s} s ago`
  const m = Math.floor(s / 60)
  return m < 120 ? `${m} min ago` : `${Math.floor(m / 60)} h ago`
}
const clockOf = (ms: number) => {
  const d = new Date(ms)
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':')
}

type Raw = { rateLimits?: readonly { kind: string; percentUsed: number; resetsAt?: string }[]; context?: { percent?: number; tokens?: number; window?: number } | null; cost?: { usd?: number } | null }

/** The session and week lines from the view, with the app's own figures beside them. */
function limitLines(v: HudView | null, raw: Raw | null): string[] {
  const out: string[] = []
  const lim = (k: string) => raw?.rateLimits?.find((r) => r.kind === k)
  const app = (k: string) => {
    const r = lim(k)
    return r ? `from the app's usage reading: ${Math.round(r.percentUsed)}% used${r.resetsAt ? `, resets ${r.resetsAt}` : ''}, read just now` : 'the app gave no figure: from the terminal Hungerbar\'s files when they are there'
  }
  if (!v) return ['No reading yet.']
  const f = v.five
  const five = f.unknown ? 'Session: ? (no reading)' : f.ultra ? 'Session: no 5-hour limit on this plan (gold hearts)' : f.poison !== undefined ? `Session: used up, extra credits paying (${f.poison} hearts of credits)` : `Session: ${f.stale ? '~' : ''}${f.left}% left${f.resetLabel ? `, resets ${f.resetLabel}` : ''}${f.refilled ? ' (refilled)' : ''}`
  out.push(five, `  ${f.stale ? `last known, read ${f.ageMin ?? '?'} min ago; ` : ''}${app('five_hour')}`)
  const w = v.week
  out.push(w ? `Week: ${w.stale ? '~' : ''}${w.left}% left${w.resetLabel ? `, resets ${w.resetLabel}` : ''}` : 'Week: ? (no reading)', `  ${w?.stale ? `last known, read ${w.ageMin ?? '?'} min ago; ` : ''}${app('seven_day')}`)
  out.push(v.ctx ? `Context: ${v.ctx.pct}% used (${v.ctx.tokens} of ${v.ctx.window}), auto-compact at ${v.ctx.auto}%` : 'Context: ? (no reading)', `  from the app's usage reading${raw?.context ? `: ${raw.context.tokens ?? '?'} tokens of ${raw.context.window ?? '?'}` : ''}`)
  out.push(`Cost: $${v.cost} this session (whole dollars)`, `  from the app's usage reading${raw?.cost?.usd !== undefined ? `: $${raw.cost.usd.toFixed(2)}` : ''}`)
  if (v.extra) out.push(`Extra credits: $${v.extra.dollars} left${v.extra.paying ? ', paying now' : ''}${v.extra.out ? ', used up' : ''}`, '  from the terminal Hungerbar\'s usage.json')
  const fb = v.fable ?? v.fableOther
  if (fb) out.push(`Fable week: ${fb.stale ? '~' : ''}${fb.left}% left, resets ${fb.resetLabel}${v.fable ? '' : ' (another model is in use)'}`, `  ${fb.stale ? `last known, read ${fb.ageMin ?? '?'} min ago; ` : ''}from the terminal Hungerbar's usage.json`)
  if (v.spend) out.push(`Spend limit: ${v.spend.left}% left${v.spend.resetLabel ? `, resets ${v.spend.resetLabel}` : ''}`)
  out.push(`Model: ${v.model.name}${v.model.effort ? `, effort ${v.model.effort}${v.model.effortGuess ? ' (from settings, a guess)' : ' (set)'}` : ''}`, '  from the session')
  out.push(`Prompts: ${v.prompts}; helpers at work: ${v.agents}; level (compactions): ${v.level}`)
  out.push(`Cache: ${v.cache.hit !== null ? `last hit ${v.cache.hit}%, ` : ''}lasts ${Math.round(v.cache.ttlS / 60)} min${v.cache.endedAt !== null ? `, went quiet at ${clockOf(v.cache.endedAt)}` : ''}`, '  from the turn events')
  return out
}

function liveLines(l: Live, now: number): string[] {
  return [
    `Turn running: ${l.working ? 'yes' : 'no'}`,
    `Last turn ended: ${l.lastTurnEnd !== null ? `${clockOf(l.lastTurnEnd)} (${ago(now - l.lastTurnEnd)})` : 'not yet'}`,
    `Last prompt: ${l.askedAt !== null ? `${clockOf(l.askedAt)} (${ago(now - l.askedAt)})` : 'not yet'}`,
    `Compactions seen: ${l.compactions}; permission mode: ${l.mode ?? 'none seen yet'}; effort seen: ${l.effort ?? 'none yet'}`,
    // the session's helpers by kind, and the creature each is in the world (look/crew.js)
    ...crewWords(l.crew, now),
  ]
}

/** A terminal Hungerbar file: found or not, and its own time when it has one. */
async function fileLine($: EngineInterface, name: string, path: string, now: number): Promise<string> {
  const text = await readCached($, path, now).catch(() => null)
  if (text === null) return `${name}: not found`
  try {
    const at = (JSON.parse(text) as { at?: unknown }).at
    return typeof at === 'number' ? `${name}: found, written ${ago(now - at * 1000)}` : `${name}: found`
  } catch {
    return `${name}: found, but it is not JSON`
  }
}

/** What each probe check asks (the Theme part's /hb probe keeps { v: 1, at, answers } in the store under probe-v1). */
const PROBE_WORDS: Readonly<Record<string, string>> = { dataUri: 'A picture drawn inside the band', colorScheme: "The app's light or dark mode inside the picture", hover: 'Tooltips on hover in the band', toolRow: 'A small picture in a tool row' }

/** The probe's answers, or that it has not run. */
async function probeLines($: EngineInterface, now: number): Promise<string[]> {
  try {
    const p = (await $.store.get(PROBE_KEY)) as { at?: unknown; answers?: unknown } | null | undefined
    const answers = p && typeof p === 'object' && p.answers && typeof p.answers === 'object' ? (p.answers as Record<string, unknown>) : null
    if (!answers) return ['Probe: not run on this PC yet (/hb probe).']
    const word = (x: unknown) => (x === true ? 'works' : x === false ? 'does not work' : 'not asked yet')
    return [`Probe answers${typeof p?.at === 'number' ? `, given ${ago(now - p.at)}` : ''}:`, ...Object.entries(answers).map(([k, v]) => `  ${PROBE_WORDS[k] ?? k}: ${word(v)}`)]
  } catch {
    return ['Probe: its answers could not be read.']
  }
}

/** Every Debug line, in order: the readings, the turn, the files, the drawing, the pack, the probe. */
export async function debugLines($: EngineInterface): Promise<{ left: string[]; right: string[]; all: string[] }> {
  const now = await $.clock.now()
  const view = await readShown($)
  const raw = (await $.session.usage().catch(() => null)) as Raw | null
  const live = await readLive($)
  const o = await readOptions($)
  const tex = await readTextures($)
  const facts = packFacts()
  const demo = await readDemo($)
  const paths = await pathsOf($).catch(() => null)
  const files = paths ? [await fileLine($, 'limits.json', paths.limits, now), await fileLine($, 'usage.json', paths.usage, now), await fileLine($, 'hungerbar.json', paths.config, now)] : ['The terminal Hungerbar\'s folder could not be found.']
  const rec = pictureRecord()
  const t = oneShotStats()
  const drawing = [
    `View writes (band redraws from data): ${hudWrites()}`,
    `Live writes: ${liveWriteCount()}; memory writes: ${memoryWrites()}`,
    `Band drawings seen: ${rec.bandDraws}${rec.bandDraws ? `, the last ${rec.bandChars.toLocaleString('en-US')} characters` : ''}`,
    `Largest picture: ${rec.chars ? `${rec.chars.toLocaleString('en-US')} characters (${rec.where}); the rule is under 100,000` : 'none drawn yet'}`,
    `One-shot timers: ${t.armed} armed, ${t.fired} fired, ${t.pendingAt === null ? 'none pending' : `next in ${Math.max(0, t.pendingAt - now)} ms`}`,
  ]
  const pack = tex.status === 'loaded' ? `Textures: ${o.textureSet === 'game' ? 'Minecraft' : 'Ours'}; pack from your game: ${tex.label}, ${tex.count} pictures` : tex.status === 'error' ? 'Textures: Ours; the imported pack could not be read' : `Textures: Ours; no pack found${facts.pack ? '' : ' on this PC'}`
  const head = `Hungerbar ${VERSION} (desktop mod)`
  const lim = limitLines(view, raw)
  const all = [head, `Read at ${clockOf(now)}${demo ? `; demo "${demo.name}" is on: the view is the demo's` : ''}`, '', ...lim, '', ...liveLines(live, now), '', 'Terminal Hungerbar files:', ...files.map((f) => `  ${f}`), `  ${fableReadingWords()}`, `  ${gitCountWords()}`, '', ...drawing, '', pack, ...(await probeLines($, now)), `Place: ${o.place}; band: ${o.band}; size: ${o.size}; ground: ${o.ground}; motion: ${o.motion}`]
  const left = [head, `Redraws: ${hudWrites()} (band ${rec.bandDraws})`, '', ...lim.filter((l) => !l.startsWith('  ')).slice(0, 6)]
  const right = [view ? `Model: ${view.model.name}` : 'Model: ?', `Place: ${o.place}, ${o.band}`, `Ground: ${o.ground}`, `Motion: ${o.motion}`, '', rec.chars ? `Picture: ${rec.chars.toLocaleString('en-US')} chars` : 'Picture: none yet', tex.status === 'loaded' ? `Pack: ${tex.label}, ${tex.count}` : 'Pack: none']
  return { left, right, all }
}

export async function drawDebug($: EngineInterface, site: Site): Promise<RenderElement> {
  const { Box, Button, Text } = site.ui
  const lines = await debugLines($)
  const pic = picture(site, 'Debug', () => debugPicture(2, lines.left, lines.right), lines.left.filter(Boolean).join('. '))
  return (
    <Box flexDirection="column" gap={1}>
      {pic ?? <Text bold>Debug</Text>}
      <Box flexDirection="column">
        {lines.all.map((l, i) => <Text key={`db-${i}`} mono>{l || ' '}</Text>)}
      </Box>
      <Button key="db-done" variant="primary" onPress={() => void openScreen($, 'menu')}>Done</Button>
    </Box>
  )
}
