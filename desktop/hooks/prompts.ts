// (the book counted 6 prompts in a session where 39 more had been sent while
// Claude worked): the prompts the person sent. The app's own count, $.session.turns ("user turns in the
// transcript"), leaves out every message delivered into a running turn. The app's `prompt.submit` sees each one, with
// where it came from (`e.origin.kind`, PromptOrigin), whether it was typed over a running turn (`e.turnId`), whether the
// person sees it as typed (`e.isMeta`) and the slash command it runs (`e.command`); what `next(e)` resolves to says
// whether it entered (`{ drop }` when it did not).
//
// His own, counted: an origin the person types (PERSON_KINDS), not isMeta, not /hb (the mod's own menu, which never
// reaches Claude), and entered. Not counted: a background task's notice, another session's message, a schedule, a
// plugin's prompt (asUser too: the words are the plugin's), the app's own follow-ups, and 'unclassified', which the app
// itself could not name. A slash command he types (a skill, /compact) is counted: he sent it.
//
// The figure for this session (the book, the status line, the Inventory's Statistics tab, the corner widget, the
// Debug screen, the long-session phantoms: every reader of HudView.prompts, through RawInputs.turns in collect.ts) is
// the app's count at the first look in this session (`base`, which holds what came before the mod counted) plus each
// prompt of his counted since (`mine`), kept in $.store per session ('prompts@<session id>', pruned with the session's
// world: house.ts sessionKeys). The app's count is never added again, so a prompt typed over a turn that later starts
// a turn of its own is counted once. The Statistics' all-time "Prompts sent" counts the same prompts (screens/index.tsx).
import type { EngineInterface } from 'claude-code'

/** The origins that are the person's own words (PromptOrigin): his Enter at the prompt ('composer'), his phone or the
 *  web through Remote Control ('bridge'), the app that hosts the session through the Agent SDK ('sdk': the desktop app
 *  may hand over what he types this way; which of these two it stamps is not in the types), and the session's owner
 *  pinging it from Slack ('slack-ping'). */
export const PERSON_KINDS: readonly string[] = ['composer', 'bridge', 'sdk', 'slack-ping']

/** What a prompt.submit carries that the count reads. */
export type Submitted = { origin?: { kind?: unknown } | null; isMeta?: unknown; command?: { name?: unknown } | null; turnId?: unknown }

/** The origin's kind, or 'none' when the app gave none. */
export function originOf(e: Submitted): string {
  const k = e.origin?.kind
  return typeof k === 'string' && k ? k : 'none'
}

/** Did the prompt enter? `next(e)` resolves to `{ drop: reason }` when it did not. */
export function entered(r: unknown): boolean {
  return !(r && typeof r === 'object' && typeof (r as { drop?: unknown }).drop === 'string')
}

/** The person's own prompt, and it entered: counted. Pure. */
export function isPersonsPrompt(e: Submitted, r: unknown): boolean {
  if (!entered(r) || e.isMeta === true) return false
  if (e.command && e.command.name === 'hb') return false
  return PERSON_KINDS.includes(originOf(e))
}

/** Typed at this PC, in this session's own prompt box: so this session is the one on its screen. Every other origin may
 *  come while the PC shows another session (a phone, Slack, a program). Pure. */
export function isTypedHere(e: Submitted): boolean {
  return originOf(e) === 'composer'
}

/** This session's count as kept: the app's count at the first look, and his prompts counted since. */
export type PromptRec = { v: 1; base: number; mine: number }
export const promptsKey = (session: string): string => `prompts@${session}`
const whole = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.floor(x) : null)
/** A stored record as kept, or null when it is not one. Pure. */
export function recFrom(v: unknown): PromptRec | null {
  if (!v || typeof v !== 'object') return null
  const o = v as { v?: unknown; base?: unknown; mine?: unknown }
  const base = whole(o.base), mine = whole(o.mine)
  return o.v === 1 && base !== null && mine !== null ? { v: 1, base, mine } : null
}
/** The figure: the record's, else the app's count. Pure. */
export function bookCount(rec: PromptRec | null, appTurns: number | null): number | null {
  return rec ? rec.base + rec.mine : appTurns
}
/** The base when the record is first made from a prompt being counted (no look came first): the app's count now, less
 *  this prompt when it started a turn of its own (the app counts that one, `mine` will). Pure. */
export function baseAt(appTurns: number | null, midTurn: boolean): number {
  return Math.max(0, (appTurns ?? 0) - (midTurn ? 0 : 1))
}

// ---------- the record, one session at a time ----------
let held: { session: string; rec: PromptRec } | null = null
let chain: Promise<unknown> = Promise.resolve()
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const p = chain.then(work, work)
  chain = p.catch(() => undefined)
  return p
}

/** The session's record: held, else the store's, else made from `base()` (written only when `write`). */
async function recordFor($: EngineInterface, session: string, base: () => Promise<number>, write: boolean): Promise<PromptRec> {
  if (held && held.session === session) return held.rec
  let rec: PromptRec | null = null
  try {
    rec = recFrom(await $.store.get(promptsKey(session)))
  } catch {
    rec = null
  }
  if (!rec) {
    rec = { v: 1, base: await base(), mine: 0 }
    if (write) await $.store.set(promptsKey(session), rec).catch(() => undefined)
  }
  held = { session, rec }
  return rec
}

/** The figure for this session (collect.ts gatherInputs): the record's, made at this first look from the app's count
 *  (in memory only: the store gets it with the first prompt counted). The app's count when there is no session id.
 *  Never throws. */
export function promptsSent($: EngineInterface, session: string | null, appTurns: number | null): Promise<number | null> {
  if (!session) return Promise.resolve(appTurns)
  return inTurn(async () => bookCount(await recordFor($, session, async () => appTurns ?? 0, false), appTurns)).catch(() => appTurns)
}

/** One prompt of his entered (register.tsx's prompt.submit, desktop only): `mine` goes up by one and is kept. midTurn:
 *  it was typed over a running turn (`e.turnId`). Never throws. */
export function countPrompt($: EngineInterface, midTurn: boolean): Promise<void> {
  return inTurn(async () => {
    const session = await $.session.id()
    const rec = await recordFor($, session, async () => baseAt(await $.session.turns().catch(() => null), midTurn), false)
    const next: PromptRec = { ...rec, mine: rec.mine + 1 }
    held = { session, rec: next }
    await $.store.set(promptsKey(session), next)
  }).catch(() => undefined)
}

// ---------- what was seen, for /hb status all ----------
const seen: Record<string, { counted: number; not: number }> = {}
/** Each prompt.submit, by origin: counted as his or not. Memory only. */
export function notePromptSeen(e: Submitted, counted: boolean): void {
  const k = originOf(e)
  const s = seen[k] ?? (seen[k] = { counted: 0, not: 0 })
  if (counted) s.counted++
  else s.not++
}
/** "prompts: 4 of yours counted since the mod started (composer 4); not counted: task-notification 2". */
export function promptWords(): string {
  const mine = Object.entries(seen).filter(([, s]) => s.counted > 0)
  const not = Object.entries(seen).filter(([, s]) => s.not > 0)
  const n = mine.reduce((a, [, s]) => a + s.counted, 0)
  const list = (l: [string, { counted: number; not: number }][], f: (s: { counted: number; not: number }) => number) => l.map(([k, s]) => `${k} ${f(s)}`).join(', ')
  return `prompts: ${n} of yours counted since the mod's code started${n ? ` (${list(mine, (s) => s.counted)})` : ''}; not counted: ${not.length ? list(not, (s) => s.not) : 'none'}`
}
