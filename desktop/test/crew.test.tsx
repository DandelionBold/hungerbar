// claude plugin test desktop: the helpers by kind
// what the app tells the mod about each kind of helper and
// how the session keeps it (hooks/look/crew.js, hooks/crew.ts, the hooks in hooks/register.tsx), and the band drawing
// each one's creature (hooks/look/crew-look.js, hooks/look/world.js) with and without a pack.
import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { AGENT_MAX_MS, ALLAY_BACK_MS, ALLAY_STAY_MS, CREW0, crewNextAt, crewOf, crewWords, FLAP_MS, goneAt, HIVE_STAY_MS, jobBegan, PERSIST_MS, runBegan, RUN_SILENT_MS, STEP_MS, WATCH_MS, LIMIT_GRACE_MS, LIST_GRACE_MS, listed, noticesIn, notified, PARROT_OFF_MS, pruned, RUN_QUIET_MS, runState, settled, rustNextAt, rustStage, spawned, STATUE_MS, stopped, turnBegan, turnEnded, watchBegan } from '../hooks/look/crew.js'
import type { Crew } from '../hooks/look/crew.js'
import { allayAt, allayPlace, BEE_SPEED, beeAt, beeCycle, GOLEM_SPEED, golemAt, golemCycle, loopAt } from '../hooks/look/crew-look.js'
import { onAgentTurn, onNotice, onSpawn, onToolAnswer } from '../hooks/crew.ts'
import { crewListed, withCrew, LIVE0 } from '../hooks/state.ts'
import { hudSvg } from '../hooks/look/hud.js'
import { withSteve } from '../hooks/sites/band.tsx'
import { steveRig } from '../hooks/look/world.js'
import { Defs } from '../hooks/look/kit.js'
import * as K from '../hooks/look/kit.js'
import { NOW, STATES } from '../hooks/look/states.js'
import { fnv1a } from '../hooks/collect.ts'

const M = 60_000
const C0 = crewOf(null)

test('a subagent is an allay: it starts at agent.spawn, ends at its turn.complete, and is gone once it flew back', () => {
  let c = spawned(C0, { id: 'a1' }, NOW)
  expect(c.subs).toEqual([{ id: 'a1', t0: NOW, slot: 0 }])
  // its turn ends: it flies back with the answer, stays a moment, then it is gone
  c = turnEnded(c, 'a1', NOW + 30_000)
  expect(c.subs[0]!.end).toBe(NOW + 30_000)
  expect(goneAt('sub', c.subs[0], NOW + 30_000)).toBe(NOW + 30_000 + ALLAY_BACK_MS + ALLAY_STAY_MS)
  expect(pruned(c, NOW + 30_000 + ALLAY_BACK_MS + ALLAY_STAY_MS - 1).subs.length).toBe(1)
  expect(pruned(c, NOW + 30_000 + ALLAY_BACK_MS + ALLAY_STAY_MS).subs.length).toBe(0)
  // a resumed one starts again; a second end is the first's (an end is never moved)
  c = spawned(c, { id: 'a1' }, NOW + 31_000)
  expect(c.subs).toEqual([{ id: 'a1', t0: NOW + 31_000, slot: 0 }])
  c = turnEnded(turnEnded(c, 'a1', NOW + 40_000), 'a1', NOW + 41_000)
  expect(c.subs[0]!.end).toBe(NOW + 40_000)
  // its notification ends it too
  expect(notified(spawned(C0, { id: 'a2' }, NOW), { id: 'a2', status: 'completed' }, NOW + 5).subs[0]!.end).toBe(NOW + 5)
})

test('the app\'s agent listing: a subagent no longer listed or done is over (not one just started), one not seen start is added, a teammate is busy while running', () => {
  let c = spawned(C0, { id: 'a1' }, NOW)
  // a listing read while it was starting does not hold it yet: not ended
  expect(listed(c, [], NOW + 1_000).subs[0]!.end).toBe(undefined)
  // past the grace, not listed: over; listed as completed: over
  expect(listed(c, [], NOW + LIST_GRACE_MS).subs[0]!.end).toBe(NOW + LIST_GRACE_MS)
  expect(listed(c, [{ id: 'a1', status: 'completed', taskStatus: 'completed' }], NOW + 2_000).subs[0]!.end).toBe(NOW + 2_000)
  expect(listed(c, [{ id: 'a1', status: 'running', taskStatus: 'running' }], NOW + 60_000).subs[0]!.end).toBe(undefined)
  // a reload: one running that the mod did not see start is added from the listing (its own start), a teammate too
  c = listed(C0, [{ id: 'x', status: 'running', kind: 'local_agent', type: 'Explore', startTime: NOW - 5_000 }, { id: 't', status: 'idle', kind: 'in_process_teammate', type: 'teammate', teammateId: 'scout@team' }], NOW)
  expect(c.subs).toEqual([{ id: 'x', t0: NOW - 5_000, slot: 0 }])
  expect(c.mates).toEqual([{ id: 't', t0: NOW, busy: false }])
  // a teammate: busy while its turn runs, waiting between; gone once the listing drops it (past the grace)
  c = turnBegan(c, 't', NOW + 1)
  expect(c.mates[0]!.busy).toBe(true)
  c = turnEnded(c, 't', NOW + 2)
  expect(c.mates[0]!.busy).toBe(false)
  expect(c.mates[0]!.end).toBe(undefined)
  c = listed(c, [{ id: 't', status: 'running', kind: 'in_process_teammate' }], NOW + 30_000)
  expect(c.mates[0]!.busy).toBe(true)
  c = listed(c, [], NOW + 60_000)
  expect(c.mates).toEqual([{ id: 't', t0: NOW, busy: false, end: NOW + 60_000 }])
  expect(pruned(c, NOW + 60_001).mates).toEqual([])
  // a teammate is a villager from agent.spawn (isTeammate)
  expect(spawned(C0, { id: 'm', mate: true }, NOW).mates).toEqual([{ id: 'm', t0: NOW, busy: true }])
})

test('a workflow is a beehive: its agents are its bees, its honey the agents finished (up to 5), done a minute after its last agent, gone a minute later', () => {
  let c = C0
  for (let i = 1; i <= 7; i++) c = spawned(c, { id: 'w' + i, run: 'wf_1' }, NOW + i * 1_000)
  expect(c.runs.length).toBe(1)
  expect(c.runs[0]!.a.length).toBe(7)
  expect(runState(c.runs[0]!, NOW + 8_000)).toMatchObject({ finished: 0, honey: 0, live: true, doneAt: null })
  for (let i = 1; i <= 6; i++) c = turnEnded(c, 'w' + i, NOW + 10_000 + i * 1_000)
  let s = runState(c.runs[0]!, NOW + 20_000)
  expect(s.running.map((a) => a.id)).toEqual(['w7'])
  expect(s.finished).toBe(6)
  expect(s.honey).toBe(5) // a hive's honey stops at 5: its front shows honey
  // the last agent ends: the run stays live RUN_QUIET_MS (the next phase may start), then it is done
  c = turnEnded(c, 'w7', NOW + 30_000)
  s = runState(c.runs[0]!, NOW + 30_000)
  expect(s.live).toBe(true)
  expect(s.doneAt).toBe(NOW + 30_000 + RUN_QUIET_MS)
  // a next phase within the quiet time: live again
  const again = spawned(c, { id: 'w8', run: 'wf_1' }, NOW + 50_000)
  expect(runState(again.runs[0]!, NOW + 50_000).doneAt).toBe(null)
  // done: the hive stays HIVE_STAY_MS with its honey, then goes
  expect(goneAt('run', c.runs[0], NOW + 30_000)).toBe(NOW + 30_000 + RUN_QUIET_MS + HIVE_STAY_MS)
  expect(pruned(c, NOW + 30_000 + RUN_QUIET_MS + HIVE_STAY_MS).runs).toEqual([])
  // a run whose Workflow call was seen (its taskId and runId) is held by its task: live between its phases however long,
  // until its task's notification (its taskId) or a TaskStop of it ends the run and every agent of it at once
  let t = runBegan(C0, { id: 'wf_2', task: 'tw2' }, NOW)
  t = spawned(t, { id: 'w1', run: 'wf_2' }, NOW + 1_000)
  t = turnEnded(t, 'w1', NOW + 2_000)
  expect(runState(t.runs[0]!, NOW + 2_000 + 10 * RUN_QUIET_MS).live).toBe(true)
  t = spawned(t, { id: 'w2', run: 'wf_2' }, NOW + 3_000) // (a retry under an id never raised: the run stays live anyway)
  const n = notified(t, { id: 'tw2', status: 'completed' }, NOW + 5_000)
  expect(runState(n.runs[0]!, NOW + 5_000)).toMatchObject({ finished: 2, doneAt: NOW + 5_000 })
  expect(runState(stopped(t, 'tw2', NOW + 6_000).runs[0]!, NOW + 6_000)).toMatchObject({ running: [], doneAt: NOW + 6_000 })
  // a run's progress word ('running') does not end it
  expect(runState(notified(t, { id: 'tw2', status: 'running' }, NOW + 5_000).runs[0]!, NOW + 5_000).live).toBe(true)
  // missed ends never keep a bee or a hive for ever: an agent with no turn.complete is taken as ended AGENT_MAX_MS after
  // it started; a run held by its task with no word at all is done RUN_SILENT_MS after its last agent's end
  const lost = spawned(runBegan(C0, { id: 'wf_3', task: 'tw3' }, NOW), { id: 'z1', run: 'wf_3' }, NOW)
  expect(runState(lost.runs[0]!, NOW + AGENT_MAX_MS - 1).running.length).toBe(1)
  expect(runState(lost.runs[0]!, NOW + AGENT_MAX_MS)).toMatchObject({ running: [], finished: 1 })
  expect(crewNextAt(lost, NOW + 1)).toBe(NOW + AGENT_MAX_MS)
  expect(runState(lost.runs[0]!, NOW + AGENT_MAX_MS).doneAt).toBe(NOW + AGENT_MAX_MS + RUN_SILENT_MS)
  expect(pruned(lost, NOW + AGENT_MAX_MS + RUN_SILENT_MS + HIVE_STAY_MS).runs).toEqual([])
  // a run seen only by its agents (a reload) by their own ids still ends at its runId's notification
  expect(runState(notified(spawned(C0, { id: 'w1', run: 'wf_4' }, NOW), { id: 'wf_4', status: 'completed' }, NOW + 5_000).runs[0]!, NOW + 5_000).doneAt).toBe(NOW + 5_000)
  // two runs, two hives at most kept per drawing (the list keeps four)
  expect(crewNextAt(c, NOW + 31_000)).toBe(NOW + 30_000 + RUN_QUIET_MS)
})

test('a background job is a copper golem: it rusts with the job\'s time, ends at its notification, a TaskStop or its limit, and an oxidized one stands as a statue a moment', () => {
  expect([0, 4 * M, 5 * M, 19 * M, 20 * M, 59 * M, 60 * M, 300 * M].map(rustStage)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  expect(rustNextAt(NOW, NOW + M)).toBe(NOW + 5 * M)
  expect(rustNextAt(NOW, NOW + 61 * M)).toBe(null)
  let c = jobBegan(C0, { id: 'b1', limitMs: null }, NOW)
  const long = jobBegan(C0, { id: 'b1', limitMs: 3 * 3_600_000 }, NOW)
  // (the app states no limit for a background shell: its safety end is PERSIST_MS with no word)
  expect(c.jobs).toEqual([{ id: 'b1', t0: NOW, lim: NOW + PERSIST_MS + LIMIT_GRACE_MS }])
  expect(crewNextAt(c, NOW + 1)).toBe(NOW + 5 * M) // its copper's next stage: draw the band again then
  // the notification ends it; a short job is gone at once
  const done = notified(c, { id: 'b1', status: 'completed' }, NOW + 2 * M)
  expect(done.jobs[0]!.end).toBe(NOW + 2 * M)
  expect(pruned(done, NOW + 2 * M).jobs).toEqual([])
  // an oxidized one stands STATUE_MS as a statue
  const old = notified(long, { id: 'b1', status: 'failed' }, NOW + 70 * M)
  expect(goneAt('job', old.jobs[0], NOW + 70 * M)).toBe(NOW + 70 * M + STATUE_MS)
  // TaskStop; or no word at all past its limit
  expect(stopped(c, 'b1', NOW + 3).jobs[0]!.end).toBe(NOW + 3)
  expect(pruned(c, NOW + PERSIST_MS + LIMIT_GRACE_MS + STATUE_MS).jobs).toEqual([]) // (12 h on: oxidized, a statue a moment)
  c = jobBegan(C0, { id: 'b2', limitMs: 120_000 }, NOW)
  expect(c.jobs[0]!.lim).toBe(NOW + 120_000 + LIMIT_GRACE_MS)
})

test('a turn\'s end: a job or a watcher the app no longer lists is over; no list, a list of strangers or a young one changes nothing', () => {
  let c = jobBegan(C0, { id: 'b1', limitMs: null }, NOW)
  c = jobBegan(c, { id: 'b2', limitMs: null }, NOW)
  c = watchBegan(c, { id: 'm1', limitMs: null }, NOW)
  const at = NOW + 2 * M
  const ends = (x: Crew) => [...x.jobs, ...x.watches].map((j) => [j.id, j.end ?? null])
  // b2 still runs: b1 (gone at once, not yet rusted through) and the watcher are over
  expect(ends(settled(c, [{ id: 'b2', type: 'shell', status: 'running' }], at))).toEqual([['b1', at], ['b2', null], ['m1', at]])
  // nothing runs at all
  expect(ends(settled(c, [], at))).toEqual([['b1', at], ['b2', at], ['m1', at]])
  expect(crewWords(settled(c, [], at), at)).toContain('Background jobs (copper golems): none')
  // no list; names the mod does not know; a job of a moment ago
  for (const l of [undefined, null, 'x', [{ id: 'other' }], [null]]) expect(ends(settled(c, l, at))).toEqual([['b1', null], ['b2', null], ['m1', null]])
  expect(ends(settled(c, [], NOW + 5_000))).toEqual([['b1', null], ['b2', null], ['m1', null]])
  expect(settled(null, [], NOW).jobs).toEqual([])
})

test('a watcher is the parrot: each report is a flap, its final word its end (it flies off), as are TaskStop and its limit', () => {
  let c = watchBegan(C0, { id: 'm1', limitMs: 300_000 }, NOW)
  expect(c.watches[0]).toEqual({ id: 'm1', t0: NOW, lim: NOW + 300_000 + LIMIT_GRACE_MS, pings: [] })
  c = notified(c, { id: 'm1' }, NOW + 1_000)
  c = notified(c, { id: 'm1', status: 'running' }, NOW + 2_000)
  expect(c.watches[0]!.pings).toEqual([NOW + 1_000, NOW + 2_000])
  expect(crewNextAt(c, NOW + 2_000)).toBe(NOW + 1_000 + FLAP_MS)
  c = notified(c, { id: 'm1', status: 'completed' }, NOW + 3_000)
  expect(c.watches[0]!.end).toBe(NOW + 3_000)
  expect(goneAt('watch', c.watches[0], NOW + 3_000)).toBe(NOW + 3_000 + PARROT_OFF_MS)
  // a persistent one (no limit) is taken as gone only after many hours with no word
  expect(watchBegan(C0, { id: 'm2', limitMs: null }, NOW).watches[0]!.lim! - NOW).toBeGreaterThan(6 * 3_600_000)
})

test('the task notification\'s envelope: each <task-notification>\'s id and status, nothing else', () => {
  const text = 'x <task-notification>\n<task-id>bq1z9</task-id>\n<tool-use-id>toolu_1</tool-use-id>\n<status>completed</status>\n<summary>Background command "npm test" completed (exit code 0)</summary>\n</task-notification>' +
    '<task-notification><task-id>m7</task-id><summary>Monitor event</summary><event>line</event></task-notification>'
  expect(noticesIn(text)).toEqual([{ id: 'bq1z9', status: 'completed' }, { id: 'm7' }])
  expect(noticesIn('a prompt with no envelope')).toEqual([])
  expect(noticesIn(null)).toEqual([])
})

test('the hooks\' side: an agent.spawn\'s answer, a background shell\'s and a Monitor\'s tool answers, TaskStop, a notification', () => {
  let c: Crew = onSpawn('a1', {})(C0, NOW)
  c = onSpawn('w1', { workflow: { runId: 'wf_9' } })(c, NOW)
  c = onSpawn('t1', { isTeammate: true })(c, NOW)
  c = onSpawn(undefined, {})(c, NOW)
  expect([c.subs.length, c.runs.length, c.mates.length]).toEqual([1, 1, 1])
  c = onAgentTurn('a1', false)(c, NOW + 1)
  expect(c.subs[0]!.end).toBe(NOW + 1)
  // Bash run in the background: its backgroundTaskId; a foreground one, a failed one and a deny are nothing
  // (its input's timeout is a foreground limit: one the person backgrounded with Ctrl+B, or moved to the background at
  // its timeout, runs on past it; the golem's safety end is PERSIST_MS)
  expect(onToolAnswer({ tool: 'Bash', timeout: 600_000, run_in_background: true } as never, { result: { stdout: '', backgroundTaskId: 'b7' } })!(C0, NOW).jobs).toEqual([{ id: 'b7', t0: NOW, lim: NOW + PERSIST_MS + LIMIT_GRACE_MS }])
  expect(onToolAnswer({ tool: 'Bash', timeout: 120_000 }, { result: { stdout: '', backgroundTaskId: 'b9', backgroundedByUser: true } })!(C0, NOW).jobs[0]!.lim).toBe(NOW + PERSIST_MS + LIMIT_GRACE_MS)
  // Workflow: its taskId and runId hold the run's hive; its agents join by the runId; a remote one (no runId) is nothing
  const wf = onToolAnswer({ tool: 'Workflow' }, { result: { status: 'async_launched', taskId: 'tk1', runId: 'wf_9' } })!(C0, NOW)
  expect(wf.runs).toEqual([{ id: 'wf_9', t0: NOW, task: 'tk1', a: [] }])
  expect(onToolAnswer({ tool: 'Workflow' }, { result: { status: 'remote_launched', taskId: 'tk2' } })).toBe(null)
  expect(onToolAnswer({ tool: 'TaskStop', task_id: 'tk1' }, { result: { task_id: 'tk1' } })!(onSpawn('w1', { workflow: { runId: 'wf_9' } })(wf, NOW), NOW + 7).runs[0]!.end).toBe(NOW + 7)
  expect(onToolAnswer({ tool: 'PowerShell' }, { result: { backgroundTaskId: 'p1' } })!(C0, NOW).jobs[0]!.id).toBe('p1')
  expect(onToolAnswer({ tool: 'Bash' }, { result: { stdout: 'x' } })).toBe(null)
  expect(onToolAnswer({ tool: 'Bash' }, { result: { backgroundTaskId: 'b8' }, isError: true })).toBe(null)
  expect(onToolAnswer({ tool: 'Bash' }, { deny: 'no' })).toBe(null)
  // Monitor: its taskId and timeout (persistent: none)
  expect(onToolAnswer({ tool: 'Monitor' }, { result: { taskId: 'm1', timeoutMs: 300_000 } })!(C0, NOW).watches[0]!.lim).toBe(NOW + 300_000 + LIMIT_GRACE_MS)
  // TaskStop names the task stopped
  const j = jobBegan(C0, { id: 'b7' }, NOW)
  expect(onToolAnswer({ tool: 'TaskStop', task_id: 'b7' }, { result: { message: 'stopped', task_id: 'b7', task_type: 'local_bash' } })!(j, NOW + 9).jobs[0]!.end).toBe(NOW + 9)
  expect(onNotice('<task-notification><task-id>b7</task-id><status>killed</status></task-notification>')!(j, NOW + 4).jobs[0]!.end).toBe(NOW + 4)
  expect(onNotice('hello')).toBe(null)
  // the live atom keeps the crew only while there is one (no write for a session with no helpers)
  expect(withCrew(LIVE0, (x) => x)).toEqual(LIVE0)
  const l = withCrew(LIVE0, (x) => spawned(x, { id: 'a1' }, NOW))
  expect(l.crew!.subs.length).toBe(1)
  expect(crewListed(LIVE0, [], NOW)).toBe(LIVE0)
  expect(crewListed(l, [], NOW + LIST_GRACE_MS).crew!.subs[0]!.end).toBe(NOW + LIST_GRACE_MS)
  // the Debug screen's words, one line a kind
  const words = crewWords(spawned(jobBegan(l.crew!, { id: 'b1' }, NOW - 25 * M), { id: 'w1', run: 'wf_1' }, NOW), NOW)
  expect(words.join('\n')).toMatch(/subagents, allays\): 1 at work/)
  expect(words.join('\n')).toMatch(/Workflow wf_1: 1 agent at work, 0 finished \(honey 0 of 5\)/)
  expect(words.join('\n')).toMatch(/b1 running 25 min \(weathered\)/)
  expect(words.join('\n')).toMatch(/Watchers \(a parrot on his shoulder\): none/)
})

test('the creatures\' moves: the allay out and on its loop, the bee\'s cycle, the golem between its chests', () => {
  const S: [number, number] = [50, 20], L: [number, number] = [300, 6]
  const a = { id: 'a', t0: NOW }
  const out = allayAt(a, NOW, S, L, 10)
  expect([out.x, out.y]).toEqual(S)
  const there = allayAt(a, NOW + out.out, S, L, 10)
  expect([Math.round(there.x), Math.round(there.y)]).toEqual([300, 6])
  expect(Math.round(loopAt(0.25, 10)[0])).toBe(10)
  const cy = beeCycle(10, 58)
  expect(cy.fly).toBe((48 / BEE_SPEED) * 1_000) // from the hive to the flower at the bees' speed
  expect(beeAt(cy, 1_000)).toMatchObject({ k: 0.5, nectar: false, inside: false })
  expect(beeAt(cy, cy.fly + 5_000)).toMatchObject({ k: 1, at: true })
  expect(beeAt(cy, cy.fly * 1.5 + cy.at)).toMatchObject({ k: 0.5, nectar: true, f: -1 })
  expect(beeAt(cy, cy.D - 1)).toMatchObject({ inside: true })
  const g = golemCycle(100, 116)
  expect(g.walk).toBe((16 / GOLEM_SPEED) * 1_000) // between its chests at its walking speed
  expect(golemAt(g, 100, 116, 700)).toMatchObject({ x: 100, carry: true, walking: false })
  expect(golemAt(g, 100, 116, g.go + 1_000)).toMatchObject({ x: 108, walking: true, carry: true, f: 1 })
  expect(golemAt(g, 100, 116, g.back + 1_000)).toMatchObject({ x: 108, walking: true, carry: false, f: -1 })
})

// a tiny pack with the creatures' pictures (plain colours: no game pixels in the tests)
const block = (w: number, h: number, c: string) => ({ w, h, pal: [c], rows: Array.from({ length: h }, () => '0'.repeat(w)) })
const PACK = {
  v: 2, source: { label: 'test' }, sprites: {
    'ent.allayHead': block(5, 5, '#22ccffff'), 'ent.allayBody': block(2, 4, '#22aaffff'), 'ent.allayCloak': block(2, 5, '#2288ffff'), 'ent.allayArm': block(2, 4, '#22aaffff'), 'ent.allayWing': block(8, 5, '#aaeeffff'),
    'tile.hive': block(16, 16, '#c09050ff'), 'tile.hiveHoney': block(16, 16, '#f0a020ff'), 'ent.bee': block(12, 10, '#e8c23aff'), 'ent.beeNectar': block(12, 10, '#e8d23aff'), 'ent.mBee': block(64, 64, '#e8c23aff'), 'ent.mBeeNectar': block(64, 64, '#e8d23aff'), 'tile.dandelion': block(16, 16, '#ffee00ff'),
    'ent.golemHead': block(11, 14, '#c06040ff'), 'ent.golemBody': block(6, 6, '#c06040ff'), 'ent.golemArm': block(4, 10, '#c06040ff'), 'ent.golemLeg': block(4, 5, '#c06040ff'),
    'ent.golemHeadOxidized': block(11, 14, '#40a080ff'), 'ent.golemBodyOxidized': block(6, 6, '#40a080ff'), 'ent.golemArmOxidized': block(4, 10, '#40a080ff'), 'ent.golemLegOxidized': block(4, 5, '#40a080ff'),
    'ent.copperChest': block(14, 14, '#b06040ff'), 'ent.parrot': block(12, 15, '#ff2020ff'), 'ent.parrotWing': block(8, 7, '#2040ffff'),
    'ent.villBody': block(11, 25, '#704020ff'), 'ent.villHead': block(11, 12, '#c09070ff'), 'tile.cartographyTable': block(16, 16, '#604020ff'),
  },
}
const crewAll = (): Crew => ({
  subs: [{ id: 'a1', t0: NOW - 20_000 }, { id: 'a2', t0: NOW - 40_000, end: NOW - 1_000 }],
  runs: [{ id: 'wf_1', t0: NOW - 5 * M, a: [1, 2, 3, 4, 5].map((i) => ({ id: 'w' + i, t0: NOW - 4 * M, end: NOW - 3 * M })).concat([{ id: 'w6', t0: NOW - 30_000 }]) }],
  jobs: [{ id: 'b1', t0: NOW - 90 * M, lim: NOW + M }], watches: [{ id: 'm1', t0: NOW - M, lim: NOW + M, pings: [NOW - 100] }], mates: [{ id: 't1', t0: NOW - M, busy: true }],
})
const draw = (crew: Crew | null, opts: Record<string, unknown> = {}, view: Record<string, unknown> = {}) => {
  const v = STATES.working.view as Record<string, unknown> & { world: Record<string, unknown> }
  return hudSvg({ ...v, ...view, world: { ...v.world, ...((view.world as object | undefined) ?? {}), ...(crew ? { crew } : {}) } } as never, { width: 1400, scale: 2, mode: 'dark', ground: 'world', band: 'compact', figures: true, motion: 'lively', now: NOW, idPrefix: 'hb-', ...opts } as never)
}

test('the band draws each kind\'s creature from the pack, and leaves out what the pack lacks; never past the budget', () => {
  K.useTextures(PACK as never)
  try {
    const pic = draw(crewAll())
    expect(pic.source.length).toBeLessThan(100_000)
    // the allays, the full hive (honey 5) and a bee, the oxidized golem and its chests, the parrot, the villager at its table
    // (a bee is the game's bee model, cut from its texture: look/mobs.js, the page's)
    for (const n of ['ent.allayHead', 'ent.allayWing', 'tile.hiveHoney', 'mBee', 'ent.golemHeadOxidized', 'ent.copperChest', 'ent.parrot', 'ent.villBody', 'tile.cartographyTable']) expect(pic.source).toContain(`x-${n}`)
    expect(pic.source).not.toContain('x-tile.hive"') // full: the honey front only
    // its helper done, the allay brings the answer back: its arms reach forward with the book
    expect(pic.source).toContain('rotate(-60)')
    // no creature, no picture of one
    const none = draw(null, {}, { agents: 0 })
    for (const n of ['ent.allayHead', 'tile.hive', 'ent.parrot', 'ent.golemHead', 'ent.villBody']) expect(none.source).not.toContain(n)
    // a demo's helpers (view.agents, no crew) are allays
    expect(draw(null, {}, { agents: 3 }).source).toContain('x-ent.allayHead')
    // Still: no creature moves (no keyframes of theirs), each is where it is now
    const still = draw(crewAll(), { motion: 'still' })
    expect(still.source).toContain('x-ent.allayHead')
    expect(still.source).not.toMatch(/@keyframes hb-[a-z]*-(ao|alx|aly|alf|bc|gmc|pf)\d*/)
    // with every animation stopped (reduced motion), each creature stays where it is now: every moving group carries its
    // place as its own transform, and the golem's half scale is never in its keyframes
    const moving = [...pic.source.matchAll(/<g [^>]*animation:hb--(ao\d|ar\d|bc\d|bh\d+|gmc|po|alx\d+|aly)\b[^>]*>/g)].map((m) => m[0])
    expect(moving.length).toBeGreaterThan(3)
    for (const g of moving) expect(g).toContain('transform=')
    expect(pic.source).not.toMatch(/@keyframes hb--gm[a-z]*\{[^}]*scale\(\.5/)
    // never two keyframes at one offset in their timelines
    for (const m of pic.source.matchAll(/@keyframes ([^{]+)\{((?:[^{}]*\{[^}]*\})*)\}/g)) {
      const offs = [...m[2]!.matchAll(/([\d.]+%(?:,[\d.]+%)*)\{/g)].flatMap((x) => x[1]!.split(','))
      expect(new Set(offs).size).toBe(offs.length)
    }
    // the parrot sits in his rig while the world is drawn, and only then
    expect(steveRig(new Defs('t'), 't', {})).not.toContain('ent.parrot')
  } finally {
    K.useTextures(null)
  }
  // without a pack: the allays, the hive, the golems, the parrot and the villagers are left out; the band still draws
  const ours = draw(crewAll())
  expect(ours.source.length).toBeGreaterThan(1_000)
  for (const n of ['ent.allay', 'tile.hive', 'ent.golem', 'ent.parrot', 'ent.villBody']) expect(ours.source).not.toContain(n)
})

test('each allay keeps its place in the sky when another comes or goes; a held-still picture is drawn again at each step of a flight', () => {
  let c = spawned(spawned(C0, { id: 'a1' }, NOW), { id: 'a2' }, NOW + 1_000)
  expect(c.subs.map((x) => x.slot)).toEqual([0, 1])
  // the first one ends and is gone: the second keeps its slot, a newcomer takes the free one
  c = pruned(turnEnded(c, 'a1', NOW + 2_000), NOW + 2_000 + ALLAY_BACK_MS + ALLAY_STAY_MS)
  c = spawned(c, { id: 'a3' }, NOW + 9_000)
  expect(c.subs.map((x) => [x.id, x.slot])).toEqual([['a2', 1], ['a3', 0]])
  // a slot's place does not depend on how many allays there are, and its head never passes the band's top
  expect(allayPlace(1, [300, 700]).Q[1] - 2 - 2.5).toBeGreaterThan(0)
  // Steve stops watching a new allay WATCH_MS after it set off; its flight out and back are drawn again step by step
  const one = spawned(C0, { id: 'a1' }, NOW)
  expect(crewNextAt(one, NOW)).toBe(NOW + STEP_MS)
  expect(crewNextAt(one, NOW + 2_500)).toBe(NOW + WATCH_MS)
  expect(crewNextAt(turnEnded(one, 'a1', NOW + 10_000), NOW + 10_000)).toBe(NOW + 10_000 + STEP_MS)
})

test('a live session never draws its listing\'s count as allays: its view always has a crew, an empty one when there is none', () => {
  K.useTextures(PACK as never)
  try {
    const v = STATES.working.view as never as Parameters<typeof withSteve>[0]
    const shown = withSteve({ ...(v as object), agents: 2 } as never, { ...LIVE0, working: true } as never, NOW)
    expect((shown.world as { crew?: unknown }).crew).toEqual(CREW0)
    const pic = hudSvg(shown as never, { width: 1400, scale: 2, mode: 'dark', ground: 'world', band: 'compact', figures: true, motion: 'lively', now: NOW, idPrefix: 'hb-' } as never)
    expect(pic.source).not.toContain('ent.allayHead')
  } finally {
    K.useTextures(null)
  }
})

test('the creatures never cost a picture of Steve\'s own slots: his slots are drawn as on the band without them', () => {
  K.useTextures(PACK as never)
  try {
    for (const st of ['normal', 'working', 'idle'] as const) for (const width of [742, 1400]) {
      const v = STATES[st].view as Record<string, unknown> & { world: Record<string, unknown> }
      const o = { width, scale: 2, mode: 'dark', ground: 'world', band: 'compact', figures: true, motion: 'lively', now: NOW, idPrefix: 'hb-' }
      const slots = (h: string[]) => h.filter((x) => x === 'world.swap' || x === 'world.steve')
      const none = hudSvg({ ...v, world: { ...v.world, crew: CREW0 } } as never, o as never)
      const all = hudSvg({ ...v, world: { ...v.world, crew: crewAll() } } as never, o as never)
      expect(slots(all.held)).toEqual(slots(none.held))
      expect(all.source.length).toBeLessThan(100_000)
    }
  } finally {
    K.useTextures(null)
  }
})

test('the parrot leaves his shoulder when he is hurt and lands back after the game\'s cooldown; on a way that jumps it flies over him', () => {
  K.useTextures(PACK as never)
  try {
    const world = (STATES.working.view as { world: object }).world
    const watch: Crew = { ...crewOf(null), watches: [{ id: 'm1', t0: NOW - M, lim: NOW + M, pings: [] }] }
    const hurt = draw(watch, {}, { world: { ...world, crew: watch, steve: { act: 'hurt', agoMs: 300 } } })
    // the parrot on his shoulder shows only once the cooldown is over; meanwhile it flies beside him
    expect(hurt.source).toMatch(/@keyframes hb--pa\{/)
    expect(hurt.source).toMatch(/animation:hb--pb \.01s linear 1 both;animation-delay:4\.700s/)
    expect(draw(watch).source).not.toMatch(/hb--pa\{/)
    // a way with a jump in it (its feet off the ground's line): the parrot flies along until he gets there
    const walk = { t0: NOW - 500, x0: 40, x1: 90, W: 700, path: [[0, 40, 0], [400, 48, -4], [800, 56, 0], [3_000, 90, 0]] }
    expect(draw(watch, {}, { world: { ...world, crew: watch, walk } }).source).toMatch(/@keyframes hb--wn\{/)
    expect(draw(watch, {}, { world: { ...world, crew: watch, walk: { ...walk, path: [[0, 40, 0], [3_000, 90, 0]] } } }).source).not.toMatch(/hb--wn\{/)
  } finally {
    K.useTextures(null)
  }
})

// ---------- through the engine: the hooks note each helper in the live atom, /hb status all lists them by kind ----------
const HOME = 'C:/u'
function engine(on: On) {
  const clock = mock.clock(on, { now: NOW })
  mock.store(on, {})
  mock.env(on, { USERPROFILE: HOME, LOCALAPPDATA: `${HOME}/AppData/Local` })
  on('session.usage', () => ({ value: { startedAt: NOW - 600_000, context: { percent: 41, tokens: 82_000, window: 200_000 }, rateLimits: [], cost: { usd: 1 } } as never }))
  on('session.model', () => ({ value: 'claude-opus-4-1' }))
  on('session.turns', () => ({ value: 1 }))
  on('session.id', () => ({ value: 'id-1' }))
  on('session.cwd', () => ({ value: 'C:/work' }))
  on('session.version', () => ({ value: { version: '2.1.325' } }))
  on('settings.read', () => ({ value: {} }))
  on('agent.list', () => ({ value: [] as never }))
  on('fs.read', () => { throw new Error('ENOENT') })
  on('fs.exists', () => ({ value: false }))
  on('fs.stat', () => { throw new Error('ENOENT') })
  on('process.run', () => ({ value: { exitCode: 128, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('command.register', () => ({ value: { command: 'hb' } }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.log', () => ({ value: undefined }))
  on('ui.invalidate', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('command.run', () => ({}))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  // core's answers: a spawned agent's id, a background shell's task id, a monitor's
  on('agent.spawn', () => ({ model: 'claude-haiku', agentId: 'agent-7' }) as never)
  on('tool.call', (_, e) => {
    const t = (e as { tool?: string }).tool
    if (t === 'Bash') return { result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'bash-1' } } as never
    if (t === 'Monitor') return { result: { taskId: 'mon-1', timeoutMs: 300_000 } } as never
    return { result: {} } as never
  })
  on('prompt.submit', (_, e) => ({ text: e.text }) as never)
  return clock
}
const hb = async ($: Engine, args: string) => ((await $.command.run({ command: 'hb', args, origin: 'user', presentation: 'text' } as never)) as { text?: string }).text ?? ''
const crewNow = async ($: Engine): Promise<Crew | null> => {
  // the hooks note detached: read until it settles
  let prev = '', cur: Crew | null = null
  for (let i = 0; i < 10; i++) { const out = await hb($, 'status all'); cur = JSON.parse(/^live: (.*)$/m.exec(out)![1]!).crew ?? null; const s = JSON.stringify(cur); if (i > 0 && s === prev) break; prev = s }
  return cur
}

test('through the engine: agent.spawn, a helper\'s turn, a background shell, a monitor and their notifications go into the session\'s crew; /hb status all lists them', async ($, on) => {
  void fnv1a
  engine(on)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  expect(await crewNow($)).toBe(null)
  await $.agent.spawn({ prompt: 'look around', description: 'Explore' } as never)
  expect((await crewNow($))!.subs).toEqual([{ id: 'agent-7', t0: NOW, slot: 0 }])
  await $.tool.call({ tool: 'Bash', command: 'npm run watch', run_in_background: true } as never)
  await $.tool.call({ tool: 'Monitor', description: 'watch the log', timeout_ms: 300_000, command: 'tail -f x' } as never)
  let c = (await crewNow($))!
  expect(c.jobs.map((j) => j.id)).toEqual(['bash-1'])
  expect(c.watches.map((w) => w.id)).toEqual(['mon-1'])
  // the helper's turn ends; the monitor reports; the shell's notification ends it
  await $.turn.complete({ turnId: 'h1', agentId: 'agent-7', answer: 'found it', durationMs: 5, isAborted: false, reason: 'answer' } as never)
  await $.prompt.submit({ text: '<task-notification><task-id>mon-1</task-id><event>ERROR</event></task-notification>', wait: false, origin: { kind: 'task-notification' } } as never)
  await $.prompt.submit({ text: '<task-notification><task-id>bash-1</task-id><status>completed</status></task-notification>', wait: false, origin: { kind: 'task-notification' } } as never)
  c = (await crewNow($))!
  expect(c.subs[0]!.end).toBe(NOW)
  expect(c.watches[0]!.pings).toEqual([NOW])
  expect(c.jobs).toEqual([]) // ended: a golem not yet rusted through is gone at once
  // a person's own prompt that quotes an envelope is not a notification
  await $.prompt.submit({ text: '<task-notification><task-id>mon-1</task-id><status>completed</status></task-notification>', wait: false, origin: { kind: 'composer' } } as never)
  expect((await crewNow($))!.watches[0]!.end).toBe(undefined)
  const out = await hb($, 'status all')
  expect(out).toMatch(/^helpers: Helpers sent off \(subagents, allays\): 0 at work, 1 coming back$/m)
  expect(out).toMatch(/^helpers: Watchers \(a parrot on his shoulder\): mon-1 watching 0 s, 1 report lately$/m)
})

test('through the engine: a background shell whose end was never told is over at the turn\'s end, by the app\'s list', async ($, on) => {
  const clock = engine(on)
  on('classic.Stop', () => ({}) as never)
  await $.session.start({ cwd: 'C:/work', surface: 'desktop', isInteractive: true })
  await hb($, 'status')
  await $.tool.call({ tool: 'Bash', command: 'npm run watch', run_in_background: true } as never)
  expect((await crewNow($))!.jobs.map((j) => j.id)).toEqual(['bash-1'])
  await clock.advance(10 * M)
  await $.classic.Stop({ background_tasks: [{ id: 'bash-1', type: 'shell', status: 'running', description: 'x' }] } as never)
  expect((await crewNow($))!.jobs.map((j) => j.end ?? null)).toEqual([null])
  await $.classic.Stop({} as never)
  expect((await crewNow($))!.jobs.length).toBe(1)
  await $.classic.Stop({ background_tasks: [] } as never)
  expect((await crewNow($))?.jobs ?? []).toEqual([]) // (nobody is left: the crew itself is put away)
})
