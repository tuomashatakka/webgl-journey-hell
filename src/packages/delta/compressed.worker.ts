// Δ/compressed.worker — the KTX2 transcode on a worker thread (compressed.ts,
// transcodeInWorker). It runs transcodeArray, the same code the main thread runs
// as its fallback, and hands each level back as a transferred buffer, so the
// main thread receives bytes it does not copy and only uploads them.
//
// Imported on a page or by a tool it does nothing: a message handler on the main
// thread would keep the process alive, so the handler is set only in the worker.

import { transcodeArray } from './compressed'
import type { TranscodeJob, TranscodeReply } from './compressed'


const scope = self as unknown as WorkerScope

/** The part of the worker's global scope this file uses. */
interface WorkerScope {
  onmessage: ((event: MessageEvent<TranscodeJob & { id: number }>) => void) | null;
  postMessage(message: TranscodeReply, transfer: Transferable[]): void;
}

if (typeof (globalThis as { DedicatedWorkerGlobalScope?: unknown }).DedicatedWorkerGlobalScope === 'function')
  scope.onmessage = event => {
    const { id, urls, size, target } = event.data
    transcodeArray(urls, size, target).then(
      array => scope.postMessage({ id, array }, array ? array.levels.map(level => level.buffer) : []),
      err => scope.postMessage({ id, array: null, error: err instanceof Error ? err.message : String(err) }, []),
    )
  }
