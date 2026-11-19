// THE CREW
// every helper of the session by its kind, as the hooks learn of them, and when each one's creature
// comes and goes. Pure (no engine, no clock, no imports): the hooks keep a Crew in the session's live atom (Live.crew)
// and change it with these functions; the band hands it to the look (view.world.crew), which draws each kind with the
// same functions, so every redraw agrees.
//
//   kind              what the app tells a mod                                   creature
//   a subagent        agent.spawn (no workflow, not a teammate) -> agentId;      an allay
//                     its end: its turn.complete (agentId), its notification,
//                     or $.agent.list showing it no longer running
//   a workflow        tool.call Workflow answered with its taskId and runId;     bees from a beehive, one hive a run
//                     agent.spawn with e.workflow (runId, agentIndex) -> the
//                     agentId next settles with; each agent's end: its
//                     turn.complete. A run the Workflow call was seen for is live
//                     until its task's notification or a TaskStop of it (a
//                     stalled agent's retry runs under an id the mod never sees);
//                     one seen only by its agents (a reload) is live while one of
//                     them runs and RUN_QUIET_MS after the last one ended
//   a background job  tool.call Bash / PowerShell answered with a               a copper golem
//                     backgroundTaskId (run_in_background, or put in the
//                     background by the person); its end: the task's
//                     notification (prompt.submit, origin task-notification,
//                     <task-id> and <status>), a TaskStop of it, a turn's end
//                     at which the app no longer lists it (settled), or its own
//                     time limit passing with no word (LIMIT_GRACE_MS after)
//   a watcher         tool.call Monitor answered with a taskId; each event it   a parrot on Steve's shoulder
//                     reports is a notification with that id (a flap), its end
//                     one with a final status, a TaskStop, or its time limit
//   a teammate        agent.spawn with isTeammate; busy while its turn runs     a villager at a workstation
//                     (turn.start / turn.complete with its agentId) and while
//                     $.agent.list says running; it ends when the list drops it
//                     or says it is done
//
// Times are epoch ms. Each list is capped, and what has gone is dropped (pruned), so the atom stays small.

/** The allays' flight, GUI px a second (4 blocks a second, about a player's walk; our choice: the game's allay flies
 *  by its flying speed attribute 0.1, which we do not turn into blocks a second here). */
export const ALLAY_SPEED = 32
/** A subagent ended: its allay flies back to Steve holding a book (the answer) over this long, stays by him a moment,
 *  then is gone. */
export const ALLAY_BACK_MS = 3_000
export const ALLAY_STAY_MS = 1_500
/** A workflow run is done when its last agent ended and none started for this long (phases of one run follow each
 *  other within seconds; a minute keeps the hive from blinking between them). */
export const RUN_QUIET_MS = 60_000
/** Safety ends, where a missed event would keep a creature for ever: a workflow's agent with no turn.complete is taken
 *  as ended AGENT_MAX_MS after it started (a reload, a mod re-armed, a stalled agent); a run held by its task with no
 *  word at all (no agent starting or ending) for RUN_SILENT_MS is taken as done. */
export const AGENT_MAX_MS = 60 * 60_000
export const RUN_SILENT_MS = 3 * 3_600_000
/** A done run's hive stays this long with its honey, then goes. */
export const HIVE_STAY_MS = 60_000
/** The copper golem's copper by the job's running time (the game's four stages; the times are ours): unaffected under
 *  5 min, exposed to 20 min, weathered to 60 min, oxidized after. */
export const RUST_MS = [5 * 60_000, 20 * 60_000, 60 * 60_000]
export const RUST = ['', 'Exposed', 'Weathered', 'Oxidized']
/** An oxidized golem whose job ended stands as a statue this long (the game turns a fully oxidized one into a statue
 *  at random; here once, when its job ends). */
export const STATUE_MS = 30_000
/** The parrot flies off its shoulder over this long when the watcher ends. */
export const PARROT_OFF_MS = 2_000
/** A report of the watcher: the parrot flaps its wings this long. */
export const FLAP_MS = 1_200
/** How long after a limit with no word a job or a watcher is taken as over. A watcher's limit is its answer's timeoutMs
 *  (none when it is persistent). A background shell has no limit the app states (its types no longer bound one: a dev
 *  server or a watcher runs until it ends or is stopped), so it gets PERSIST_MS, as a persistent watcher. */
export const LIMIT_GRACE_MS = 60_000
/** A shell or a persistent watcher with no limit is taken as gone after this long with no word (the session that ran
 *  it ended). */
export const PERSIST_MS = 12 * 3_600_000
/** The band shows a moving creature at its place now when its motion is held still (Still, or the budget's crew.still):
 *  it is drawn again at these steps while an allay flies out or back, so the flight shows as a few places. */
export const STEP_MS = 1_000
/** Steve turns to watch a new allay fly off this long (look/crew-look.js). */
export const WATCH_MS = 3_000
/** How many of each the band draws (then a count, for the allays). */
export const SHOWN = { allays: 4, hives: 2, golems: 3, villagers: 3 }
const CAP = { subs: 16, runs: 4, agents: 48, jobs: 8, watches: 4, mates: 8, pings: 4 }

export const CREW0 = Object.freeze({ subs: [], runs: [], jobs: [], watches: [], mates: [] })

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v) => (typeof v === 'string' && v ? v.slice(0, 80) : null)
const arr = (v) => (Array.isArray(v) ? v : [])
/** Each allay keeps the place in the sky it got when it came (the lowest one free), so none moves when another comes
 *  or goes (look/crew-look.js). */
const slotted = (subs) => {
  const used = new Set(subs.filter((x) => x.slot !== undefined).map((x) => x.slot))
  return subs.map((x) => { if (x.slot !== undefined) return x; let k = 0; while (used.has(k)) k++; used.add(k); return { ...x, slot: k } })
}
/** A stored crew made safe to read (an old or broken value gives the empty crew). */
export function crewOf(c) {
  if (!c || typeof c !== 'object') return { subs: [], runs: [], jobs: [], watches: [], mates: [] }
  const item = (x, more = (o) => o) => { const id = str(x && x.id), t0 = num(x && x.t0); if (id === null || t0 === null) return null; const end = num(x.end); return more({ id, t0, ...(end !== null ? { end } : {}) }, x) }
  const lim = (o, x) => { const l = num(x.lim); return l !== null ? { ...o, lim: l } : o }
  const slot = (o, x) => { const k = num(x.slot); return k !== null ? { ...o, slot: k } : o }
  const task = (o, r) => { const t = str(r.task); return t !== null ? { ...o, task: t } : o }
  return {
    subs: slotted(arr(c.subs).map((x) => item(x, slot)).filter(Boolean).slice(-CAP.subs)),
    runs: arr(c.runs).map((x) => item(x, (o, r) => ({ ...task(o, r), a: arr(r.a).map((y) => item(y)).filter(Boolean).slice(-CAP.agents) }))).filter(Boolean).slice(-CAP.runs),
    jobs: arr(c.jobs).map((x) => item(x, lim)).filter(Boolean).slice(-CAP.jobs),
    watches: arr(c.watches).map((x) => item(x, (o, w) => ({ ...lim(o, w), pings: arr(w.pings).map(num).filter((p) => p !== null).slice(-CAP.pings) }))).filter(Boolean).slice(-CAP.watches),
    mates: arr(c.mates).map((x) => item(x, (o, m) => ({ ...o, busy: m.busy === true }))).filter(Boolean).slice(-CAP.mates),
  }
}

/** When a job or a watcher is over: its end, else its limit once passed (with the grace). */
export const endOf = (x, now) => (x.end !== undefined ? x.end : x.lim !== undefined && now >= x.lim ? x.lim : null)

/** When a workflow's agent ended: its turn.complete, else AGENT_MAX_MS after it started once that has passed. */
export const agentEnd = (a, now) => (a.end !== undefined ? a.end : now >= a.t0 + AGENT_MAX_MS ? a.t0 + AGENT_MAX_MS : undefined)
/** A run's state at `now`: its agents running, how many finished (the honey, up to 5), whether it is live, and when it
 *  turned done (null while live). A run held by its task (the Workflow call was seen) is live until its task ends (or
 *  RUN_SILENT_MS of no word); one known only by its agents until RUN_QUIET_MS after its last agent ended. */
export function runState(r, now) {
  const ends = r.a.map((a) => agentEnd(a, now))
  const running = r.a.filter((a, i) => ends[i] === undefined || ends[i] > now)
  const finished = ends.filter((e) => e !== undefined && e <= now).length
  const last = Math.max(r.t0, ...r.a.map((a, i) => Math.max(a.t0, ends[i] !== undefined && ends[i] <= now ? ends[i] : a.t0)))
  const doneAt = r.end !== undefined ? (running.length ? null : r.end)
    : running.length ? null : last + (r.task !== undefined ? RUN_SILENT_MS : RUN_QUIET_MS)
  return { running, finished, honey: Math.min(5, finished), live: doneAt === null || now < doneAt, doneAt }
}

/** The copper's stage (0 unaffected, 1 exposed, 2 weathered, 3 oxidized) after running ms, and when it next changes. */
export const rustStage = (ms) => RUST_MS.filter((t) => ms >= t).length
export const rustNextAt = (t0, now) => { const n = RUST_MS.find((t) => now - t0 < t); return n === undefined ? null : t0 + n }

/** When each one's creature is gone (null: not yet known, it still works). */
export function goneAt(kind, x, now) {
  if (kind === 'sub') return x.end !== undefined ? x.end + ALLAY_BACK_MS + ALLAY_STAY_MS : null
  if (kind === 'run') { const s = runState(x, now); return s.doneAt === null ? null : s.doneAt + HIVE_STAY_MS }
  if (kind === 'job') { const e = endOf(x, now); return e === null ? null : e + (rustStage(e - x.t0) >= 3 ? STATUE_MS : 0) }
  if (kind === 'watch') { const e = endOf(x, now); return e === null ? null : e + PARROT_OFF_MS }
  return x.end !== undefined ? x.end : null
}
const KINDS = [['subs', 'sub'], ['runs', 'run'], ['jobs', 'job'], ['watches', 'watch'], ['mates', 'mate']]

/** The crew without what has gone by `now`. */
export function pruned(c0, now) {
  const c = crewOf(c0)
  for (const [k, kind] of KINDS) c[k] = c[k].filter((x) => { const g = goneAt(kind, x, now); return g === null || g > now })
  return c
}

const upd = (list, id, f) => list.map((x) => (x.id === id ? f(x) : x))
const has = (list, id) => list.some((x) => x.id === id)
const ended = (x, now) => (x.end === undefined ? { ...x, end: now } : x)

/** An agent the app started (agent.spawn's answer): a workflow's agent joins its run (a run is new at its first agent),
 *  a teammate is a villager, any other a subagent. A resumed one that ended starts again. s: { id, run?, mate? }. */
export function spawned(c0, s, now) {
  const c = pruned(c0, now), id = str(s && s.id)
  if (id === null) return c
  const run = str(s.run)
  if (run !== null) {
    if (!has(c.runs, run)) c.runs = [...c.runs, { id: run, t0: now, a: [] }].slice(-CAP.runs)
    // (a run said done that starts an agent again is live again)
    c.runs = upd(c.runs, run, (r) => ({ id: r.id, t0: r.t0, ...(r.task !== undefined ? { task: r.task } : {}), a: [...r.a.filter((a) => a.id !== id), { id, t0: now }].slice(-CAP.agents) }))
    return c
  }
  if (s.mate) {
    c.mates = has(c.mates, id) ? upd(c.mates, id, (m) => ({ id: m.id, t0: m.t0, busy: true })) : [...c.mates, { id, t0: now, busy: true }].slice(-CAP.mates)
    return c
  }
  c.subs = slotted(has(c.subs, id) ? upd(c.subs, id, (x) => (x.end !== undefined ? { id, t0: now } : x)) : [...c.subs, { id, t0: now }].slice(-CAP.subs))
  return c
}

/** A workflow launched (the Workflow tool answered with its taskId and runId): its hive, held by its task. A resumed
 *  run (its runId kept, a new task) is live again. r: { id: runId, task: taskId }. */
export function runBegan(c0, r, now) {
  const c = pruned(c0, now), id = str(r && r.id), task = str(r && r.task)
  if (id === null || task === null) return c
  if (!has(c.runs, id)) c.runs = [...c.runs, { id, t0: now, task, a: [] }].slice(-CAP.runs)
  else c.runs = upd(c.runs, id, (x) => ({ id: x.id, t0: x.t0, task, a: x.a }))
  return c
}

/** An agent's loop began a turn (turn.start with its agentId): a teammate is busy. */
export function turnBegan(c0, id, now) {
  const c = pruned(c0, now)
  if (has(c.mates, id)) c.mates = upd(c.mates, id, (m) => (m.end === undefined ? { ...m, busy: true } : m))
  return c
}

/** An agent's turn ended (turn.complete with its agentId): a subagent or a workflow's agent is done; a teammate waits. */
export function turnEnded(c0, id, now) {
  const c = pruned(c0, now)
  if (has(c.subs, id)) c.subs = upd(c.subs, id, (x) => ended(x, now))
  c.runs = c.runs.map((r) => (has(r.a, id) ? { ...r, a: upd(r.a, id, (a) => ended(a, now)) } : r))
  if (has(c.mates, id)) c.mates = upd(c.mates, id, (m) => ({ ...m, busy: false }))
  return c
}

const ALIVE = new Set(['running', 'waiting', 'pending', 'idle'])
/** A listing read while an agent was being started may not hold it yet: one younger than this is not ended by it. */
export const LIST_GRACE_MS = 20_000
const OVER = new Set(['completed', 'failed', 'killed'])
/** What $.agent.list() shows (every 15 s): a subagent no longer listed or done is over; one listed alive that the mod
 *  did not see start (a reload) is added; a teammate is busy while running, and over once dropped or done. */
export function listed(c0, list, now) {
  const c = pruned(c0, now)
  const rows = arr(list).filter((a) => a && typeof a.id === 'string')
  const by = new Map(rows.map((a) => [a.id, a]))
  const over = (a) => !a || OVER.has(a.taskStatus) || !ALIVE.has(a.status)
  const young = (x) => now - x.t0 < LIST_GRACE_MS && !by.has(x.id)
  c.subs = c.subs.map((x) => (x.end === undefined && !young(x) && over(by.get(x.id)) ? ended(x, now) : x))
  c.mates = c.mates.map((m) => { const a = by.get(m.id); if (m.end !== undefined || young(m)) return m; if (!a || OVER.has(a.taskStatus) || !ALIVE.has(a.status)) return { ...ended(m, now), busy: false }; return { ...m, busy: a.status === 'running' } })
  for (const a of rows) {
    if (over(a)) continue
    const t0 = num(a.startTime) ?? now
    if (a.kind === 'in_process_teammate' || a.type === 'teammate' || typeof a.teammateId === 'string') { if (!has(c.mates, a.id)) c.mates = [...c.mates, { id: a.id, t0, busy: a.status === 'running' }].slice(-CAP.mates) }
    else if (!has(c.subs, a.id) && !c.runs.some((r) => has(r.a, a.id))) c.subs = [...c.subs, { id: a.id, t0 }].slice(-CAP.subs)
  }
  c.subs = slotted(c.subs)
  return c
}

/** A shell put in the background (Bash or PowerShell answered with a backgroundTaskId): a copper golem. limitMs: a
 *  limit the app stated for it (none: PERSIST_MS). */
export function jobBegan(c0, j, now) {
  const c = pruned(c0, now), id = str(j && j.id)
  if (id === null || has(c.jobs, id)) return c
  const limit = num(j.limitMs) || PERSIST_MS
  c.jobs = [...c.jobs, { id, t0: now, lim: now + limit + LIMIT_GRACE_MS }].slice(-CAP.jobs)
  return c
}

/** A watcher started (Monitor answered with a taskId): the parrot. limitMs: its timeout (null or 0: persistent). */
export function watchBegan(c0, w, now) {
  const c = pruned(c0, now), id = str(w && w.id)
  if (id === null || has(c.watches, id)) return c
  // (a persistent one runs until it is stopped or the session ends: past PERSIST_MS with no word it is taken as gone)
  const limit = num(w.limitMs) || PERSIST_MS
  c.watches = [...c.watches, { id, t0: now, lim: now + limit + LIMIT_GRACE_MS, pings: [] }].slice(-CAP.watches)
  return c
}

const FINAL = /^(completed|complete|failed|killed|stopped|timeout|timed[_ ]?out|error|cancell?ed|exited|done|expired)$/i
/** A whole run over (its task's notification, a TaskStop): every agent of it ends, and the run with them. */
const runOver = (r, now) => ({ ...r, end: r.end ?? now, a: r.a.map((a) => ended(a, now)) })
/** A task's notification ({ id, status? }): a job is over; a watcher's report is a flap, its final word its end; a
 *  subagent's ends it; a workflow's (its taskId; its runId too) ends the run unless it says it still runs. */
export function notified(c0, n, now) {
  const c = pruned(c0, now), id = str(n && n.id)
  if (id === null) return c
  const st = typeof n.status === 'string' ? n.status.trim() : ''
  const fin = FINAL.test(st)
  if (has(c.jobs, id) && (fin || st === '' || !/^running$/i.test(st))) c.jobs = upd(c.jobs, id, (x) => ended(x, now))
  if (has(c.watches, id)) c.watches = upd(c.watches, id, (w) => (w.end !== undefined ? w : fin ? ended(w, now) : { ...w, pings: [...w.pings, now].slice(-CAP.pings) }))
  if (has(c.subs, id) && (fin || st === '')) c.subs = upd(c.subs, id, (x) => ended(x, now))
  if (fin || st === '' || !/^running$/i.test(st)) c.runs = c.runs.map((r) => (r.id === id || r.task === id ? runOver(r, now) : r))
  return c
}

/** TaskStop of a task: a job or a watcher is over (a subagent or a teammate it names too). */
export function stopped(c0, id, now) {
  const c = pruned(c0, now)
  c.jobs = upd(c.jobs, id, (x) => ended(x, now))
  c.watches = upd(c.watches, id, (w) => ended(w, now))
  c.subs = upd(c.subs, id, (x) => ended(x, now))
  c.mates = upd(c.mates, id, (m) => ({ ...ended(m, now), busy: false }))
  c.runs = c.runs.map((r) => (r.id === id || r.task === id ? runOver(r, now) : r))
  return c
}

/** The app's own list of what still runs in the background, given as a turn of Claude's ends (its Stop hook's
 *  background_tasks): a job or a watcher that is not on it is over. Some ends never reach the mod as a notification (one
 *  taken in while Claude worked), and their golems stayed. A list that names none of the helpers held here, or no list,
 *  changes nothing; one younger than LIST_GRACE_MS is left alone. */
export function settled(c0, tasks, now) {
  const c = pruned(c0, now)
  if (!Array.isArray(tasks)) return c
  const on = new Set(tasks.map((x) => str(x && x.id)).filter(Boolean))
  const held = [...c.jobs, ...c.watches, ...c.subs, ...c.mates, ...c.runs, ...c.runs.map((r) => ({ id: r.task }))]
  if (tasks.length && !held.some((x) => on.has(x.id))) return c
  const f = (x) => (on.has(x.id) || now - x.t0 < LIST_GRACE_MS ? x : ended(x, now))
  c.jobs = c.jobs.map(f)
  c.watches = c.watches.map(f)
  return c
}

/** The task notifications in a prompt's text (the engine's <task-notification> envelope): each one's task id and status
 *  (absent: none written). Anything else in the text is ignored. */
export function noticesIn(text) {
  const out = []
  if (typeof text !== 'string' || !text.includes('task-notification')) return out
  const re = /<task-notification>([\s\S]*?)(?:<\/task-notification>|$)/g
  let m
  while ((m = re.exec(text)) && out.length < 16) {
    const body = m[1]
    const id = /<task-id>\s*([^<\s]{1,80})\s*<\/task-id>/.exec(body)
    if (!id) continue
    const st = /<status>\s*([^<]{1,40}?)\s*<\/status>/.exec(body)
    out.push(st ? { id: id[1], status: st[1] } : { id: id[1] })
  }
  return out
}

/** When the next creature comes or goes, turns done or rusts (the one-shot timer draws the band again then), or null. */
export function crewNextAt(c0, now) {
  const c = crewOf(c0), ts = []
  for (const [k, kind] of KINDS) for (const x of c[k]) { const g = goneAt(kind, x, now); if (g !== null) ts.push(g) }
  for (const r of c.runs) { const s = runState(r, now); if (s.doneAt !== null) ts.push(s.doneAt); for (const a of r.a) if (a.end === undefined) ts.push(a.t0 + AGENT_MAX_MS) }
  // an allay just sent off: Steve stops watching it; while one flies out or back, its next place (a picture held still)
  for (const x of c.subs) {
    if (x.end === undefined) { ts.push(x.t0 + WATCH_MS); for (let k = 1; k <= 3; k++) ts.push(x.t0 + k * STEP_MS) }
    else for (let k = 1; k * STEP_MS < ALLAY_BACK_MS; k++) ts.push(x.end + k * STEP_MS)
  }
  for (const j of c.jobs) { if (endOf(j, now) === null) { const r = rustNextAt(j.t0, now); if (r !== null) ts.push(r); if (j.lim !== undefined) ts.push(j.lim) } }
  for (const w of c.watches) { if (endOf(w, now) === null && w.lim !== undefined) ts.push(w.lim); for (const p of w.pings) ts.push(p + FLAP_MS) }
  const after = ts.filter((t) => t > now)
  return after.length ? Math.min(...after) : null
}

/** How long, in words ("40 s", "12 min", "2 h"). */
const span = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s} s` : s < 7200 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h` }
/** The helpers by kind, in words (the Debug screen and /hb status all). */
export function crewWords(c0, now) {
  const c = pruned(c0, now)
  const n = (list, f) => list.filter(f).length
  const subsOn = n(c.subs, (x) => x.end === undefined)
  const lines = [`Helpers sent off (subagents, allays): ${subsOn} at work${c.subs.length > subsOn ? `, ${c.subs.length - subsOn} coming back` : ''}`]
  if (!c.runs.length) lines.push('Workflows (bees and a hive): none')
  for (const r of c.runs) { const s = runState(r, now); lines.push(`Workflow ${r.id}: ${s.live ? `${s.running.length} agent${s.running.length === 1 ? '' : 's'} at work` : 'done'}, ${s.finished} finished (honey ${s.honey} of 5), for ${span(now - r.t0)}`) }
  const jobs = c.jobs.map((j) => { const e = endOf(j, now); return e === null ? `${j.id} running ${span(now - j.t0)} (${['unaffected', 'exposed', 'weathered', 'oxidized'][rustStage(now - j.t0)]})` : `${j.id} ended` })
  lines.push(`Background jobs (copper golems): ${jobs.length ? jobs.join('; ') : 'none'}`)
  const ws = c.watches.map((w) => (endOf(w, now) === null ? `${w.id} watching ${span(now - w.t0)}, ${w.pings.length} report${w.pings.length === 1 ? '' : 's'} lately` : `${w.id} ended`))
  lines.push(`Watchers (a parrot on his shoulder): ${ws.length ? ws.join('; ') : 'none'}`)
  const ms = c.mates.map((m) => `${m.id.slice(0, 24)} ${m.end !== undefined ? 'gone' : m.busy ? 'working' : 'waiting'}`)
  lines.push(`Teammates (villagers): ${ms.length ? ms.join('; ') : 'none'}`)
  return lines
}
