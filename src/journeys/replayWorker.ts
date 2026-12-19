// Journeys/replayWorker — the replay of a journey on its worker (replay.worker.ts):
// what a long backward move waits for, while the tape spins. One worker serves
// every journey; each job names its own slug.
//
// It rejects where no worker can run, and the transport then replays on the main
// thread, so a browser without workers loses nothing but the wait.

import { workerJobs } from '𐕣/web/workerJobs'
import type { ReplayAnswer, ReplayJob, ReplayRequest, ReplayResult } from '𐕣/journey/replay'


const onWorker = workerJobs<ReplayJob, ReplayAnswer>(() => new Worker(new URL('./replay.worker.ts', import.meta.url), { type: 'module' }))

/** The replay of journey `slug` to `request.t`, on its worker. */
export async function replayOnWorker (slug: string, request: ReplayRequest): Promise<ReplayResult> {
  const answer    = await onWorker({ slug, ...request })
  const snapshots = answer.snapshots ?? []
  return { state: answer.state, snapshots }
}
