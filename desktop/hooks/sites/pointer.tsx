// The pointer layer (a surface module: it runs on the app's drawing thread, with no `$`). It draws an empty,
// see-through region as large as it is given, and turns where the pointer is into the zone under it: the zones come in
// its props as fractions (0 to 1) of the region's width and height, and the region's size in cells is
// surface.columns and surface.rows.
//
// It takes the pointer only: it never sets a key listener (surface.onKey), so it reads no key the person types. (The
// app itself may still give a clicked region the keyboard until Escape; the lab's test 10 asks about that.)
//
// The app sends at most one post per frame and a later post replaces one not yet delivered, so every post carries the
// region's whole state: the zone WITH A TOOLTIP under the pointer (null: none, or a zone without one, such as an empty
// hotbar cell, so pointing at those posts nothing new), the last press (a left button down and up on one zone, any
// zone) with its count and this instance's tag (the hook acts on each press once), and the region's size in cells. It
// posts only when the hover changes, a press happens, or a button does something it has not said yet. An `enter` carries
// no position of its own (the types: "the last column a move reported"), so it changes nothing; the first move does. No
// timers, and nothing here can throw.
//
// What the buttons did: no click was ever logged in the app, and a press is told only when it is complete,
// so a click lost here looked like none at all. Each kind of thing a button did (noteButton) goes in the posts from then
// on, so a post that is replaced before it is delivered loses none of them; the hook logs each kind once a start.
import type { ClientModule, ClientPointerEvent, ClientSurface } from 'claude-code'

/** One zone, in fractions of the region (0 to 1). tip: the zone has a tooltip (only those are posted as the hover). */
export type PointerZone = { id: string; x: number; y: number; w: number; h: number; tip?: boolean }
/** The props the band (or the lab) hands the region. */
/** rows: how tall the picture under the region is, in cells (whole or part). The app says one row for a region sized "100%"
 *  whatever its height, so the whole band was squeezed into its top row; with this, a place is measured from the top. */
export type PointerProps = { zones?: PointerZone[]; rows?: number }
/** What the region posts: its whole state in one message. hover: the zone with a tooltip under the pointer, or null.
 *  press, n: the last zone pressed and how many presses this instance has seen (absent before the first). i: this
 *  instance's tag. cols, rows: the region's size in cells. */
export type PointerPost = { hover: string | null; press?: string; n?: number; i: string; cols: number; rows: number; /** with a hover: how far down it is, in rows (only where the props say the picture's). */ y?: number; born?: true; seen?: PointerSeen[] }

/** One kind of thing a button did over the region. did: it went `down`; it came `up`; the pointer `left` the region while
 *  it was down; it went down `again` with no coming up in between. b: which button (`none`: the app did not say). on: the
 *  zone it went down on (up: where it had gone down), or null. to (up only): the zone it came up on, or null. end (up
 *  only): on the `same` zone, on an `other` one, down and up on `none`, or `alone`: this instance never saw it go down.
 *  x, y: where, in percent of the region (null: no size yet). rough: the app gave no exact place, only the cell. */
export type PointerSeen = {
  did: 'down' | 'up' | 'left' | 'again'; b: 'left' | 'middle' | 'right' | 'none'; on: string | null
  to?: string | null; end?: 'same' | 'other' | 'none' | 'alone'; x: number | null; y: number | null; rough?: true
}

/** What one instance keeps between events: the hover last posted, the zone the left button went down on, the last
 *  press and the count of presses, and the instance's tag. */
export type PointerRec = {
  props: PointerProps; hover: string | null; down: string | null; press: string | null; n: number; i: string
  /** the button held now and the zone it went down on; each kind of thing the buttons did, the first of each. */
  held?: { b: PointerSeen['b']; on: string | null } | null
  seen?: PointerSeen[]
  /** how far down the last hover was, in rows. */
  y?: number
}
/** The rows a place is measured over: the picture's own, else the region's as the app says. Pure. */
export const rowsOf = (rec: Pick<PointerRec, 'props'>, rows: number): number => { const n = num(rec.props.rows); return n !== null && n > 0 ? n : rows }
const recs = new WeakMap<object, PointerRec>()

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** A new instance's tag: a few letters and digits, different for each instance (so a new region's first press is
 *  never taken for an old one's). */
let made = 0
export function newTag(): string {
  made = (made + 1) % 1_000_000
  let r = ''
  try {
    r = Math.random().toString(36).slice(2, 8)
  } catch {
    // the count alone
  }
  return `${r}${made.toString(36)}`.replace(/[^a-z0-9]/g, '').slice(0, 16) || 'x'
}

/** A fresh record for an instance. */
export function newRec(props: PointerProps, tag = newTag()): PointerRec {
  return { props, hover: null, down: null, press: null, n: 0, i: tag }
}

/** The zone at a point of the region (fractions), or null: the smallest zone that holds it, so a small part drawn over a
 *  bigger one (the level number over the bar) wins. Pure. */
export function zoneHit(zones: readonly PointerZone[] | undefined, fx: number, fy: number): PointerZone | null {
  if (!Array.isArray(zones) || !Number.isFinite(fx) || !Number.isFinite(fy)) return null
  let best: PointerZone | null = null
  let area = Infinity
  for (const z of zones) {
    const x = num(z?.x), y = num(z?.y), w = num(z?.w), h = num(z?.h)
    if (typeof z?.id !== 'string' || x === null || y === null || w === null || h === null || w <= 0 || h <= 0) continue
    if (fx < x || fx >= x + w || fy < y || fy >= y + h) continue
    if (w * h < area) {
      best = z
      area = w * h
    }
  }
  return best
}

/** The id of the zone at a point (zoneHit), or null. Pure. */
export function zoneAt(zones: readonly PointerZone[] | undefined, fx: number, fy: number): string | null {
  return zoneHit(zones, fx, fy)?.id ?? null
}

/** Where a pointer event is in the region, as fractions: the sub-cell position when the app gives one, else the
 *  cell's middle. Null before the region has a size. Pure. */
export function fractionOf(e: Pick<ClientPointerEvent, 'x' | 'y' | 'fine'>, columns: number, rows: number): { fx: number; fy: number } | null {
  if (!(columns > 0) || !(rows > 0)) return null
  const x = num(e.fine?.x) ?? (num(e.x) ?? NaN) + 0.5
  const y = num(e.fine?.y) ?? (num(e.y) ?? NaN) + 0.5
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { fx: x / columns, fy: y / rows }
}

/** The post for the record's whole state. Pure. */
export function postOf(rec: PointerRec, columns: number, rows: number): PointerPost {
  const cols = num(columns) ?? 0, rws = num(rows) ?? 0
  const seen = { ...(rec.hover !== null && rec.y !== undefined ? { y: rec.y } : {}), ...(rec.seen?.length ? { seen: rec.seen.map((s) => ({ ...s })) } : {}) }
  return rec.press !== null
    ? { hover: rec.hover, press: rec.press, n: rec.n, i: rec.i, cols, rows: rws, ...seen }
    : { hover: rec.hover, i: rec.i, cols, rows: rws, ...seen }
}

const button = (b: unknown): PointerSeen['b'] => (b === 'left' || b === 'middle' || b === 'right' ? b : 'none')

/** what a button did, for the log alone (nothing here changes what a press is, onEvent decides that): called
 *  with each event before onEvent. True when it is of a kind this instance has not said yet; `rec.seen` then holds it, and
 *  every later post with it. The kinds are few (what, which button, on a zone or on none, how it ended), so the list stays
 *  short. Changes `rec`. */
export function noteButton(rec: PointerRec, e: ClientPointerEvent, columns: number, rows: number): boolean {
  if (e.type !== 'down' && e.type !== 'up' && !(e.type === 'leave' && rec.held)) return false
  const at = e.type === 'leave' ? null : fractionOf(e, columns, rowsOf(rec, rows))
  const z = at ? zoneAt(rec.props.zones, at.fx, at.fy) : null
  const pc = (v: number | undefined) => (v === undefined ? null : Math.round(Math.max(-9, Math.min(9, v)) * 100))
  const where = { x: pc(at?.fx), y: pc(at?.fy), ...(e.type !== 'leave' && num(e.fine?.x) === null ? { rough: true as const } : {}) }
  const held = rec.held ?? null
  const news: PointerSeen[] = []
  if (e.type === 'down') {
    if (held) news.push({ did: 'again', b: held.b, on: held.on, ...where })
    news.push({ did: 'down', b: button(e.button), on: z, ...where })
    rec.held = { b: button(e.button), on: z }
  } else if (e.type === 'up') {
    const on = held?.on ?? null
    news.push({ did: 'up', b: button(e.button), on, to: z, end: !held ? 'alone' : on === null && z === null ? 'none' : on === z ? 'same' : 'other', ...where })
    rec.held = null
  } else news.push({ did: 'left', b: held!.b, on: held!.on, ...where })
  const kind = (s: PointerSeen) => `${s.did} ${s.b} ${s.did === 'down' ? s.on !== null : ''} ${s.end ?? ''}`
  const list = (rec.seen ??= [])
  const fresh = news.filter((s) => !list.some((was) => kind(was) === kind(s)))
  list.push(...fresh)
  return fresh.length > 0
}

/** One pointer event: the post to send (the whole state), or null when nothing a post carries changed. Changes `rec`.
 *  Pure but for `rec`. */
export function onEvent(rec: PointerRec, e: ClientPointerEvent, columns: number, rows: number): PointerPost | null {
  // enter carries the last column a move reported, not where the pointer came in: the first move says where it is
  if (e.type === 'enter') return null
  let pressed = false
  let hover: string | null = null
  if (e.type === 'leave') {
    // (a button held stays held: the app hands this instance the `up` wherever it comes, ClientPointerEvent
    // says, and the up's own place says whether it was a press. Forgetting the down here lost the click when a leave came
    // between the two.)
  } else {
    const at = fractionOf(e, columns, rowsOf(rec, rows))
    if (at && num(rec.props.rows) !== null) rec.y = Math.round(at.fy * rowsOf(rec, rows) * 10) / 10
    const z = at ? zoneHit(rec.props.zones, at.fx, at.fy) : null
    const id = z ? z.id : null
    hover = z && z.tip === true ? z.id : null
    if (e.type === 'down') {
      rec.down = e.button === 'left' ? id : null
    } else if (e.type === 'up') {
      const down = rec.down
      rec.down = null
      if (e.button === 'left' && id !== null && id === down) {
        rec.press = id
        rec.n++
        pressed = true
      }
    }
  }
  if (!pressed && hover === rec.hover) return null
  rec.hover = hover
  return postOf(rec, columns, rows)
}

const PointerLayer: ClientModule = (props, surface: ClientSurface) => {
  const { Box } = surface.elements
  // (as many rows as the picture, for an app that makes the region as tall as what it draws)
  let tall: number | string = '100%'
  try {
    const p = (props && typeof props === 'object' && !Array.isArray(props) ? props : {}) as PointerProps
    let rec = recs.get(surface)
    if (!rec) {
      rec = newRec(p)
      recs.set(surface, rec)
      // a new instance says so once (nobody is pointing yet): the hook drops a tooltip kept from an instance that is gone
      try {
        surface.post({ ...postOf(rec, surface.columns, surface.rows), born: true })
      } catch {
        // the first move says it
      }
      const r = rec
      // the pointer only: no surface.onKey here, ever
      surface.onPointer((e) => {
        try {
          const news = noteButton(r, e, surface.columns, surface.rows)
          const post = onEvent(r, e, surface.columns, surface.rows) ?? (news ? postOf(r, surface.columns, surface.rows) : null)
          if (post) surface.post(post)
        } catch {
          // a bad event changes nothing
        }
      })
    }
    rec.props = p
    if (num(p.rows) !== null && p.rows! > 0) tall = Math.ceil(p.rows!)
  } catch {
    // drawn empty all the same
  }
  return <Box width="100%" height={tall} />
}
export default PointerLayer
