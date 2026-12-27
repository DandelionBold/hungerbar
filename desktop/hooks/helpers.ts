// The helpers book: when each helper was last listed alive, and which finished (pure: no engine, no imports), so the
// core's 60 s window and +N see a finished helper linger as the terminal's agent files do.

const ALIVE = new Set(['running', 'waiting', 'pending'])

/** One helper as the core reads it (core.js RawAgent). */
export type SeenAgent = { id: string; status: string; seenMs: number }

/** A helper not listed alive for this long is forgotten (the HUD's own window is 60 s). */
export const HELPER_FORGET_MS = 120_000

/** Each helper's last time listed alive and its name, and the names of those that finished since the last take. */
export type HelperBook = { seen: Map<string, { at: number; name: string; alive: boolean }>; finished: string[] }
export const newHelperBook = (): HelperBook => ({ seen: new Map(), finished: [] })

/**
 * One listing into the book (pure over `book`): an alive helper is stamped `now`; one that was alive and is not now
 * finished (its name is queued once); each is reported as running at its last-seen time, so the core's 60 s window
 * and +N keep a finished helper as long as the terminal does, then drop it.
 */
export function trackAgents(book: HelperBook, list: readonly { id: string; status: string; description?: string }[], now: number): SeenAgent[] {
  const alive = new Set<string>()
  for (const a of list) {
    if (!ALIVE.has(a.status)) continue
    alive.add(a.id)
    book.seen.set(a.id, { at: now, name: (a.description ?? '').trim(), alive: true })
  }
  for (const [id, h] of book.seen) {
    if (!alive.has(id) && h.alive) {
      h.alive = false
      book.finished.push(h.name)
    }
    if (now - h.at > HELPER_FORGET_MS) book.seen.delete(id)
  }
  return [...book.seen].map(([id, h]) => ({ id, status: 'running', seenMs: h.at }))
}

/** The finished helpers' names since the last call. */
export function takeFinished(book: HelperBook): string[] {
  const out = book.finished
  book.finished = []
  return out
}

