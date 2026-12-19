// Journeys/replay.worker — a journey's replay on a worker thread (replayWorker.ts).
// It loads the journey by slug, with the loader a page uses, and runs the same
// replay (𐕣/journey/replay) the transport would run on the main thread.
//
// Imported on a page or by a tool it does nothing: a message handler on the main
// thread would keep the process alive (delta/compressed.worker.ts).

import { replay } from '𐕣/journey/replay'
import type { ReplayAnswer, ReplayJob } from '𐕣/journey/replay'
import { loadJourney } from './load'


const scope = self as unknown as WorkerScope

/** The part of the worker's global scope this file uses. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<ReplayJob & { id: number }>) => void) | null;
  postMessage(message: ReplayAnswer): void;
}

if (typeof (globalThis as { DedicatedWorkerGlobalScope?: unknown }).DedicatedWorkerGlobalScope === 'function')
  scope.onmessage = event => {
    const { id, slug, ...request } = event.data
    loadJourney(slug)
      .then(definition => {
        if (!definition)
          throw new Error(`no journey ${slug}`)
        scope.postMessage({ id, ...replay(definition, request) })
      })
      .catch(err => scope.postMessage({ id, error: err instanceof Error ? err.message : String(err) }))
  }
