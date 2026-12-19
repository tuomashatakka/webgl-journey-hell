// Web/workerJobs — one dedicated worker, many jobs, each answered by its id.
//
// A job is a message carrying an id; the worker answers with the same id, and
// with `error` set when the job failed. The worker is made by the first job. It
// is never made again once that fails or the worker dies: every job in flight is
// rejected, and each later job is rejected at once, so the caller can run the
// work where it stands. Nothing here knows what a job is.

interface Answer {
  readonly id:     number;
  readonly error?: string;
}

interface Waiting<A> {
  resolve(answer: A): void;
  reject(err: Error): void;
}

/**
 * A function that sends a job to the worker `start` makes, and resolves with its
 * answer. `start` runs once, on the first job; it may throw where workers are not
 * supported, which is what every later job is rejected for.
 */
export function workerJobs<Q extends object, A extends Answer> (start: () => Worker): (request: Q) => Promise<A> {
  const waiting = new Map<number, Waiting<A>>()
  let worker: Worker | null | undefined
  let nextId = 0

  const open = (): Worker | null => {
    if (worker !== undefined)
      return worker

    try {
      worker = start()
    }
    catch {
      worker = null
      return null
    }

    worker.onmessage = (event: MessageEvent<A>) => {
      const job = waiting.get(event.data.id)
      waiting.delete(event.data.id)
      if (!job)
        return
      if (event.data.error === undefined)
        job.resolve(event.data)
      else
        job.reject(new Error(event.data.error))
    }

    worker.onerror = event => {
      worker?.terminate()
      worker = null
      for (const job of waiting.values())
        job.reject(new Error(`worker failed: ${event.message}`))
      waiting.clear()
    }

    return worker
  }

  return request => new Promise<A>((resolve, reject) => {
    const w = open()
    if (!w) {
      reject(new Error('no worker'))
      return
    }

    const id = ++nextId
    waiting.set(id, { resolve, reject })
    w.postMessage({ ...request, id })
  })
}
