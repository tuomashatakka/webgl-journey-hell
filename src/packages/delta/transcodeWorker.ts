// Δ/transcodeWorker — the KTX2 transcode on its worker (compressed.worker.ts).
//
// The worker is started here and nowhere else. compressed.worker.ts imports
// compressed.ts, so a module that started it must not be imported by
// compressed.ts: Turbopack hangs on that cycle (the build stops in its compile
// stage). This file imports compressed.ts and is imported by gl.ts.

import { transcodeArray } from './compressed'
import type { TranscodedArray, TranscodeJob, TranscodeReply } from './compressed'
import { workerJobs } from '𑁦/web/workerJobs'


/** The transcode, on the worker: one job per map, answered by its levels. */
const transcodeOnWorker = workerJobs<TranscodeJob, TranscodeReply>(() => new Worker(new URL('./compressed.worker.ts', import.meta.url), { type: 'module' }))

/**
 * transcodeArray, on a worker when one can be made: the same pages and block
 * format, the levels returned as transferred buffers. A worker that cannot start,
 * or fails, hands the transcode back to this thread, so the answer does not
 * depend on where it ran.
 */
export async function transcodeInWorker (urls: readonly string[], size: number, target: number): Promise<TranscodedArray | null> {
  try {
    const reply = await transcodeOnWorker({ urls, size, target })
    return reply.array
  }
  catch (err) {
    console.warn('[Δ] transcode worker unavailable, transcoding on the main thread', err)
    return transcodeArray(urls, size, target)
  }
}
