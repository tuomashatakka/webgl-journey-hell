// Extends a timeline in idle time: the walk runs in slices, each under a time
// budget, scheduled while the browser has nothing else to do, so the page never
// stalls while a journey is precomputed. Asked for a longer timeline, it keeps
// going until the timeline covers it; asked for less, it stops.

import { stepsFor } from './timeline'
import type { Timeline } from './timeline'


/** Steps per slice between two clock reads; a walk step is far cheaper than a clock read. */
const CHUNK = 32

export interface Pump {

  /** Asks for the timeline to cover `seconds`; work starts (or goes on) in idle time. */
  want(seconds: number): void;

  /** Stops scheduling. The timeline keeps what it has. */
  stop(): void;
}

/** Runs `work` when the browser is idle; setTimeout where there is no idle callback. */
export type IdleScheduler = (work: () => void) => () => void

export const idleScheduler: IdleScheduler = work => {
  if (typeof window === 'undefined')
    return () => {}

  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(() => work(), { timeout: 250 })
    return () => window.cancelIdleCallback(handle)
  }

  const handle = window.setTimeout(work, 16)
  return () => window.clearTimeout(handle)
}


/**
 * `onGrow` runs after each slice that walked something, so the view can show
 * the longer timeline. `budgetMs` bounds one idle callback.
 */
export function createPump (timeline: Timeline, budgetMs: number, onGrow: () => void, schedule: IdleScheduler = idleScheduler): Pump {
  let target                      = 0
  let cancel: (() => void) | null = null
  let stopped                     = false

  const covered = () => timeline.steps >= stepsFor(target, timeline.dt)

  const slice = () => {
    cancel = null
    if (stopped)
      return

    const started = performance.now()
    let grew      = false
    while (!covered() && performance.now() - started < budgetMs) {
      timeline.advance(CHUNK)
      grew = true
    }
    if (grew)
      onGrow()
    if (!covered())
      queue()
  }

  const queue = () => {
    if (cancel === null && !stopped)
      cancel = schedule(slice)
  }

  return {
    want (seconds) {
      if (seconds > target)
        target = seconds
      if (!covered())
        queue()
    },
    stop () {
      stopped = true
      cancel?.()
      cancel = null
    },
  }
}
