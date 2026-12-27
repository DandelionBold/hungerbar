// The session's helpers by kind: the hooks' side of look/crew.js. Each event register.tsx hears about a helper
// (agent.spawn, an agent's turn.start and turn.complete, a background shell's or a Monitor's tool.call, TaskStop, a
// task notification at prompt.submit, $.agent.list at each refresh) changes the crew kept in the live atom
// (Live.crew), in order, detached and caught, so no hook waits on it and nothing reaches a turn; then the one-shot timer
// is armed for the next moment a creature comes, goes, turns done or rusts (look/crew.js crewNextAt). The band adds the
// crew to the view when it draws (sites/band.tsx withSteve). Nothing here runs before a desktop session armed the mod.
import type { EngineInterface } from 'claude-code'

import { jobBegan, noticesIn, notified, runBegan, settled, spawned, stopped, turnBegan, turnEnded, watchBegan } from './look/crew.js'
import type { Crew } from './look/crew.js'
import { armOneShot } from './sites/band.tsx'
import { isArmed, setLive, withCrew } from './state.ts'

/** The changes run one after another, so an agent's end never lands before its start. */
let chain: Promise<void> = Promise.resolve()

/** Notes one change of the crew. Returns at once; never throws. */
export function noteCrew($: EngineInterface, f: (c: Crew, now: number) => Crew): void {
  chain = chain.then(() => applyCrew($, f)).catch(() => undefined)
}

async function applyCrew($: EngineInterface, f: (c: Crew, now: number) => Crew): Promise<void> {
  if (!isArmed()) return
  const now = await $.clock.now()
  await setLive($, (l) => withCrew(l, (c) => f(c, now)))
  // a creature's next moment (its flight home, a hive going, the copper rusting): draw the band again then
  await armOneShot($)
}

/** What a hook saw, as the crew's change. */
export const onSpawn = (agentId: unknown, e: { workflow?: { runId?: unknown }; isTeammate?: unknown }) => (c: Crew, now: number): Crew =>
  typeof agentId === 'string' && agentId ? spawned(c, { id: agentId, ...(typeof e.workflow?.runId === 'string' && e.workflow.runId ? { run: e.workflow.runId } : {}), ...(e.isTeammate === true ? { mate: true } : {}) }, now) : c
export const onAgentTurn = (agentId: string, begins: boolean) => (c: Crew, now: number): Crew => (begins ? turnBegan(c, agentId, now) : turnEnded(c, agentId, now))

/** A tool call's answer: a shell put in the background, a watcher started, a workflow launched, a task stopped. Pure
 *  over (call, result). A background shell's limit is not taken from its input's timeout: the app's current types bound
 *  only a foreground command with it (a shell the person backgrounded, or one moved to the background at its timeout,
 *  carries its foreground limit there), so the golem's safety end is look/crew.js PERSIST_MS. */
export function onToolAnswer(e: { tool?: unknown; timeout?: unknown; timeout_ms?: unknown; task_id?: unknown; shell_id?: unknown }, r: unknown): ((c: Crew, now: number) => Crew) | null {
  const res = (r && typeof r === 'object' ? (r as { result?: unknown; isError?: unknown; deny?: unknown }) : {})
  if (res.isError === true || typeof res.deny === 'string') return null
  const out = (res.result && typeof res.result === 'object' ? res.result : {}) as Record<string, unknown>
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null)
  if ((e.tool === 'Bash' || e.tool === 'PowerShell') && typeof out.backgroundTaskId === 'string' && out.backgroundTaskId) {
    const id = out.backgroundTaskId
    return (c, now) => jobBegan(c, { id, limitMs: null }, now)
  }
  // a workflow launched in this process: its task id (its notification and TaskStop name it) and its run id (its agents'
  // e.workflow.runId); a remote one has no run id here and no agents the mod sees
  if (e.tool === 'Workflow' && typeof out.taskId === 'string' && out.taskId && typeof out.runId === 'string' && out.runId) {
    const task = out.taskId, run = out.runId
    return (c, now) => runBegan(c, { id: run, task }, now)
  }
  if (e.tool === 'Monitor' && typeof out.taskId === 'string' && out.taskId) {
    const id = out.taskId, limitMs = out.persistent === true ? null : num(out.timeoutMs) ?? num(e.timeout_ms)
    return (c, now) => watchBegan(c, { id, limitMs }, now)
  }
  if (e.tool === 'TaskStop') {
    const id = [out.task_id, e.task_id, e.shell_id].find((v): v is string => typeof v === 'string' && !!v)
    return id ? (c, now) => stopped(c, id, now) : null
  }
  return null
}

/** A turn's end (classic.Stop): the app's list of what still runs, when it gives one. */
export const onTurnsEnd = (e: { background_tasks?: unknown }): ((c: Crew, now: number) => Crew) | null =>
  Array.isArray(e.background_tasks) ? (c, now) => settled(c, e.background_tasks, now) : null

/** A prompt that is a task notification: each task it reports on. */
export function onNotice(text: unknown): ((c: Crew, now: number) => Crew) | null {
  const ns = noticesIn(text)
  return ns.length ? (c, now) => ns.reduce((acc, n) => notified(acc, n, now), c) : null
}
