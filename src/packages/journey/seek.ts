import { CONFIG } from '𑁦/config/config'

// Replaying a journey to an instant.
//
// Every seek walks one fixed schedule: whole steps of `dt`, step k ending at
// `k * dt`, then a single remainder step that lands exactly on `t`. The state at
// `t` is a pure function of `t` (and `dt`), and so is the state after any whole
// number of steps, which is what lets a snapshot taken on the way to one
// instant stand in for the walk to every later one.


/** Time is a float: a `t` that is a whole number of steps up to rounding is that whole number. */
const SLACK = 1e-9

/** Anything a seek can drive: the JourneySimulation subset it needs. */
export interface Steppable {
  step(dt: number, time: number): void;
}

/** A Steppable whose state can be taken and put back (a run, a simulation). */
export interface Snapshottable extends Steppable {
  snapshot(): unknown;
  restore(state: unknown): void;
}

/**
 * The states a journey has been at after whole numbers of seek steps, kept
 * every `CONFIG.transport.snapshotEvery` seconds of journey time and used by
 * the next seek that reaches past them. Valid for one journey at one `dt`; a
 * seek with another `dt` empties it.
 */
export interface SnapshotCache {

  /** The step the snapshots are on. */
  dt: number;

  /** Steps between snapshots; doubles each time the count is thinned. */
  every: number;

  /** State after this many steps from zero. */
  at: Map<number, unknown>;
}

/** Where a seek to `t` starts on `cache`, and how much it walks from there: what a backward move is judged by before it is made. */
export interface SeekPlan {

  /** The snapshot the walk starts from (its step and state); null from zero. */
  from: { step: number; state: unknown } | null;

  /** Steps still to walk from there, the remainder counted as one. */
  steps: number;

  /** Steps between the snapshots the walk leaves behind. */
  every: number;
}

export function createSnapshotCache (): SnapshotCache {
  return { dt: 0, every: 0, at: new Map() }
}

/** Keep the schedule and its bound: over the cap, every other snapshot goes and the spacing doubles. */
function keep (cache: SnapshotCache, step: number, state: unknown): void {
  cache.at.set(step, state)
  if (cache.at.size <= CONFIG.transport.maxSnapshots)
    return

  cache.every *= 2
  for (const k of cache.at.keys())
    if (k % cache.every !== 0)
      cache.at.delete(k)
}

/** The latest snapshot at or before `step`, as its step count; 0 when there is none. */
function nearest (cache: SnapshotCache, step: number): number {
  let best = 0
  for (const k of cache.at.keys())
    if (k <= step && k > best)
      best = k
  return best
}

/**
 * Walk a fresh simulation from zero to `t`.
 *
 * Replayed rather than jumped to, because an integrating journey cannot be
 * jumped: natatorium advances `dist += speed * dt` and its speed depends on how
 * deep the water is where it already is, so the only way to know where t
 * seconds puts you is to walk it. The steps are whole `dt`s with the remainder
 * last, never `dt` stepped until it overshoots, so t lands exactly and the
 * schedule does not depend on where it is going.
 *
 * With a cache the walk starts from the latest snapshot at or before `t` and
 * leaves new ones behind on the way, so a backward seek replays at most
 * `snapshotEvery` seconds from a snapshot. The result is the same bit for bit:
 * a snapshot is a state on the schedule, nothing else.
 *
 * Returns the number of steps taken, capped so `?t=1e9` cannot hang.
 */
export function seekSimulation (sim: Steppable | null, t: number, dt: number): number
export function seekSimulation (sim: Snapshottable | null, t: number, dt: number, cache: SnapshotCache): number
export function seekSimulation (sim: Steppable | null, t: number, dt: number, cache?: SnapshotCache): number {
  const whole = Math.floor(t / dt + SLACK)
  const steps = Math.min(whole, CONFIG.transport.maxSeekSteps)
  const rest  = steps < whole ? 0 : t - steps * dt
  const state = sim as Snapshottable | null
  const memo  = sim && cache ? cache : null

  let i     = memo ? resume(memo, state!, steps, dt) : 0
  let taken = 0
  for (; ; i++) {
    if (memo && i > 0 && i % memo.every === 0 && !memo.at.has(i))
      keep(memo, i, state!.snapshot())
    if (i >= steps)
      break
    sim?.step(dt, (i + 1) * dt)
    taken++
  }

  if (rest > SLACK * dt) {
    sim?.step(rest, t)
    taken++
  }
  return taken
}

/** Put `sim` at the latest snapshot at or before `steps` (on a cache for this `dt`); the step it is at, 0 if none. */
function resume (cache: SnapshotCache, sim: Snapshottable, steps: number, dt: number): number {
  if (cache.dt !== dt) {
    cache.at.clear()
    cache.dt    = dt
    cache.every = Math.max(1, Math.round(CONFIG.transport.snapshotEvery / dt))
  }

  const from = nearest(cache, steps)
  if (from > 0)
    sim.restore(cache.at.get(from))
  return from
}

/** The plan for a seek to `t` on `cache`, the same one `seekSimulation` would take; it changes nothing. */
export function seekPlan (cache: SnapshotCache, t: number, dt: number): SeekPlan {
  const whole = Math.floor(t / dt + SLACK)
  const steps = Math.min(whole, CONFIG.transport.maxSeekSteps)
  const rest  = steps < whole ? 0 : t - steps * dt
  const same  = cache.dt === dt
  const from  = same ? nearest(cache, steps) : 0

  return {
    from:  from > 0 ? { step: from, state: cache.at.get(from) } : null,
    steps: steps - from + (rest > SLACK * dt ? 1 : 0),
    every: same ? cache.every : Math.max(1, Math.round(CONFIG.transport.snapshotEvery / dt)),
  }
}

/** Keep the snapshots a walk on another thread left behind, on this cache's schedule. */
export function storeSnapshots (cache: SnapshotCache, dt: number, every: number, entries: readonly (readonly [number, unknown])[]): void {
  if (cache.dt !== dt) {
    cache.at.clear()
    cache.dt    = dt
    cache.every = every
  }
  for (const [ step, state ] of entries)
    if (!cache.at.has(step))
      keep(cache, step, state)
}
