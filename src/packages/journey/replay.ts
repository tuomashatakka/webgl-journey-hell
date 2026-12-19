// A journey's replay to an instant, as a function of its definition alone.
//
// The transport replays a backward move from the nearest snapshot. A replay
// that is long enough to hold the tape (CONFIG.transport.workerReplayMs) runs
// here instead, in the journey's worker (src/journeys/replayWorker.ts), which
// calls this same function. A journey's simulation is deterministic and
// framework-free, so the state this returns is bit for bit the state the main
// thread's seekSimulation reaches from the same snapshot (src/journeys/replay.test.mjs).
//
// Nothing here touches the DOM, the frame or the transport: the caller decides
// what to do with the state and the snapshots it gets back.

import { createRun } from './run'
import type { RunDefinition } from './run'
import { seekSimulation } from './seek'
import type { SnapshotCache } from './seek'


/** A replay: the state at `t` on the seek schedule, from a snapshot on that schedule when one is given. */
export interface ReplayRequest {

  /** Journey time to replay to, in seconds. */
  readonly t: number;

  /** The seek's fixed step (CONFIG.transport.seekDt). */
  readonly dt: number;

  /** The snapshot to start from: the state after `step` whole steps. null replays from zero. */
  readonly from: { readonly step: number; readonly state: unknown } | null;

  /** Steps between the snapshots the walk leaves behind, as the caller's cache spaces them. */
  readonly every: number;
}

export interface ReplayResult {

  /** The run's snapshot at `t`: what `restore` takes. */
  readonly state: unknown;

  /** The snapshots the walk left behind, as [step, state], for the caller's cache. */
  readonly snapshots: readonly (readonly [number, unknown])[];
}

/** A replay sent to a worker: which journey, and the request. */
export interface ReplayJob extends ReplayRequest {
  readonly slug: string;
}

/** The worker's answer: the result, or the failure's message. */
export interface ReplayAnswer extends Partial<ReplayResult> {
  readonly id:     number;
  readonly error?: string;
}

/** Walk a fresh run of `definition` to `request.t` (from its snapshot, if given). The same answer on any thread. */
export function replay (definition: RunDefinition, request: ReplayRequest): ReplayResult {
  const run = createRun(definition)

  const cache: SnapshotCache = { dt: request.dt, every: request.every, at: new Map() }
  if (request.from)
    cache.at.set(request.from.step, request.from.state)

  seekSimulation(run, request.t, request.dt, cache)

  const state     = run.snapshot()
  const snapshots = [ ...cache.at ].filter(([ step ]) => step !== request.from?.step)
  run.dispose()
  return { state, snapshots }
}
