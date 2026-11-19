/** One helper's creature: its id, when it started, when it ended (absent while it works). */
export type CrewItem = { id: string; t0: number; end?: number }
/** A workflow run (its runId) and its agents. end: the run's own notification said it is over. */
export type CrewRun = CrewItem & { task?: string; a: CrewItem[] }
/** A background job or a watcher; lim: when it is taken as over with no word (its own limit, and a grace). */
export type CrewJob = CrewItem & { lim?: number }
export type CrewWatch = CrewItem & { lim?: number; pings: number[] }
export type CrewMate = CrewItem & { busy: boolean }
/** The session's helpers by kind (look/crew.js): subagents (allays), workflow runs (bees and a hive), background jobs
 *  (copper golems), watchers (the parrot), teammates (villagers). */
export type CrewSub = CrewItem & { slot?: number }
export type Crew = { subs: CrewSub[]; runs: CrewRun[]; jobs: CrewJob[]; watches: CrewWatch[]; mates: CrewMate[] }
export type RunState = { running: CrewItem[]; finished: number; honey: number; live: boolean; doneAt: number | null }
export const ALLAY_SPEED: number
export const ALLAY_BACK_MS: number
export const ALLAY_STAY_MS: number
export const RUN_QUIET_MS: number
export const HIVE_STAY_MS: number
export const RUST_MS: number[]
export const RUST: string[]
export const STATUE_MS: number
export const PARROT_OFF_MS: number
export const FLAP_MS: number
export const AGENT_MAX_MS: number
export const RUN_SILENT_MS: number
export const STEP_MS: number
export const WATCH_MS: number
export const LIMIT_GRACE_MS: number
export const LIST_GRACE_MS: number
export const PERSIST_MS: number
export const SHOWN: { allays: number; hives: number; golems: number; villagers: number }
export const CREW0: Crew
export function crewOf(c: unknown): Crew
export function endOf(x: { end?: number; lim?: number }, now: number): number | null
export function agentEnd(a: CrewItem, now: number): number | undefined
export function runState(r: CrewRun, now: number): RunState
export function rustStage(ms: number): number
export function rustNextAt(t0: number, now: number): number | null
export function goneAt(kind: 'sub' | 'run' | 'job' | 'watch' | 'mate', x: unknown, now: number): number | null
export function pruned(c: Crew | null | undefined, now: number): Crew
export function spawned(c: Crew | null | undefined, s: { id?: string; run?: string; mate?: boolean }, now: number): Crew
export function runBegan(c: Crew | null | undefined, r: { id?: string; task?: string }, now: number): Crew
export function turnBegan(c: Crew | null | undefined, id: string, now: number): Crew
export function turnEnded(c: Crew | null | undefined, id: string, now: number): Crew
export function listed(c: Crew | null | undefined, list: readonly { id: string; status?: string; taskStatus?: string; kind?: string; type?: string; teammateId?: string; startTime?: number }[], now: number): Crew
export function jobBegan(c: Crew | null | undefined, j: { id?: string; limitMs?: number | null }, now: number): Crew
export function watchBegan(c: Crew | null | undefined, w: { id?: string; limitMs?: number | null }, now: number): Crew
export function notified(c: Crew | null | undefined, n: { id?: string; status?: string }, now: number): Crew
export function stopped(c: Crew | null | undefined, id: string, now: number): Crew
export function settled(c: Crew | null | undefined, tasks: unknown, now: number): Crew
export function noticesIn(text: unknown): { id: string; status?: string }[]
export function crewNextAt(c: Crew | null | undefined, now: number): number | null
export function crewWords(c: Crew | null | undefined, now: number): string[]
