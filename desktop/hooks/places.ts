// Where things stand in each session's band, as its last drawing laid them out (GUI px): Steve's plot, the sign, his
// home, the lookout past the hotbar, and the band's edges. The band notes it after each drawing; the act hooks read it
// to know where a walk goes and when Steve arrives (steve.ts, register.tsx). A plain module map, not state: it is only
// the layout of the last picture, and a session that has not drawn yet has none (Steve then stays at his plot).
// With Behind chat: World the world is drawn for the window, behind the chat: the places are that drawing's
// (sites/band.tsx windowSite), and the band, which then draws only the HUD, notes none.
import type { EngineInterface } from 'claude-code'
import type { Places } from './look/walk.js'

const PLACES = new Map<string, Places>()
/** Which drawing each session's places came from: the band's world, or the window world behind the chat. */
const FROM = new Map<string, 'band' | 'window'>()

export function setPlaces(session: string | null, p: Places | null | undefined, from: 'band' | 'window' = 'band'): void {
  if (session && p && Number.isFinite(p.W)) { PLACES.set(session, p); FROM.set(session, from) }
}
/** Which drawing this session's places came from, or null before any (/hb status). */
export function placesFrom(session: string | null): 'band' | 'window' | null {
  return (session && FROM.get(session)) || null
}
export function getPlaces(session: string | null): Places | null {
  return (session && PLACES.get(session)) || null
}
/** This session's id, or null when the engine cannot tell (never throws). */
export async function sessionKey($: EngineInterface): Promise<string | null> {
  try {
    const id = await $.session.id()
    return typeof id === 'string' && id ? id : null
  } catch {
    return null
  }
}
/** This session's places, or null (never throws). */
export async function placesOf($: EngineInterface): Promise<Places | null> {
  return getPlaces(await sessionKey($))
}
