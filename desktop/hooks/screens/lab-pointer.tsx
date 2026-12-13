// The lab's test 9 (a surface module: it runs on the app's drawing thread, with no `$`): a region that prints what its
// pointer listener gets, live. Line 1 the last event ("move x 12 y 1 (fine 12.4, 1.2)", "enter", "leave",
// "down left"), line 2 how many of each came, line 3 the clicks and the region's size in cells ("region 40 columns x 3
// rows"; the lab says one cell's size in px under it, from test 10). It takes the pointer only (no key listener). It posts nothing and
// keeps no timer; if it shows nothing, or never changes, the app has no Client or sends it no pointer events.
import type { ClientModule, ClientPointerEvent, ClientSurface } from 'claude-code'

/** What the region shows. */
export type LabPointerState = { last: string; enter: number; leave: number; move: number; down: number; clicks: number }
const START: LabPointerState = { last: 'Point here, then click', enter: 0, leave: 0, move: 0, down: 0, clicks: 0 }

const one = (n: number) => (Math.round(n * 10) / 10).toFixed(1)

/** One event in words (at most 38 characters). Pure. */
export function eventWords(e: ClientPointerEvent): string {
  const at = `x ${e.x} y ${e.y}`
  const fine = e.fine && Number.isFinite(e.fine.x) && Number.isFinite(e.fine.y) ? ` (fine ${one(e.fine.x)}, ${one(e.fine.y)})` : ''
  if (e.type === 'enter' || e.type === 'leave') return e.type
  if (e.type === 'move') return `move ${at}${fine}`
  return `${e.type} ${e.button ?? 'no button'} ${at}`.slice(0, 38)
}

/** The state after one event. Pure. */
export function nextState(s: LabPointerState, e: ClientPointerEvent): LabPointerState {
  const n = { ...s, last: eventWords(e) }
  if (e.type === 'enter') n.enter++
  else if (e.type === 'leave') n.leave++
  else if (e.type === 'move') n.move++
  else if (e.type === 'down') n.down++
  else if (e.type === 'up' && e.button === 'left') n.clicks++
  return n
}

const armed = new WeakSet<object>()

const LabPointer: ClientModule<null, LabPointerState> = (_props, surface: ClientSurface<LabPointerState>) => {
  const { Box, Text } = surface.elements
  try {
    if (!armed.has(surface)) {
      armed.add(surface)
      surface.onPointer((e) => {
        try {
          surface.setState(nextState(surface.state ?? START, e))
        } catch {
          // a bad event changes nothing
        }
      })
    }
  } catch {
    // drawn all the same
  }
  const s = surface.state ?? START
  return (
    <Box flexDirection="column" width="100%" height="100%">
      <Text>{s.last}</Text>
      <Text dimColor>{`enter ${s.enter} · leave ${s.leave} · move ${s.move} · down ${s.down}`}</Text>
      <Text dimColor>{`clicks ${s.clicks} · region ${surface.columns} columns x ${surface.rows} rows`}</Text>
    </Box>
  )
}
export default LabPointer
