// The continuity of a journey's simulation: the uniforms it emits move
// continuously, frame to frame, so a channel that jumps is a bug the eye sees as
// a pop: a camera that teleports, a wall that snaps to a new section, a debris
// field that re-seeds.
//
// A journey declares how each channel is held (`continuity` on its definition):
// 'C1' smooth, the default; 'C0' continuous but allowed to kink; 'step' discrete
// by design. A smooth channel is judged by its worst per-step change over its
// median per-step change (`analyse`, `judge`). The tests and `wjh sweep` both
// walk a journey this way, so they agree on what a jump is.

import { CONFIG } from '𑁦/config/config'
import type { CustomUniforms } from '𑁦/gl/uniforms'
import type { JourneyDefinition } from './definition'
import type { JourneyMarks } from './types'


/** Called once per walked step: the step's index, its time and the marks after it. */
export type StepObserver = (k: number, t: number, marks: JourneyMarks | null) => void

/**
 * A walk that can be paused between steps: `walk` in one call, or a caller that
 * steps it in chunks (the devtools' precomputed timeline does, so the page
 * never stalls). Stepping is the same whichever way it is driven.
 */
export interface Walker {

  /** Steps the simulation to the next instant, (steps + 1) * dt. */
  step(): void;

  /** Steps walked so far. */
  readonly steps: number;

  /** The channels as walked so far; their arrays grow as the walk does. */
  channels(): Channel[];

  /** Releases the simulation. The walker is spent. */
  finish(): Channel[];
}

/** How a channel is held: see JourneyDefinition.continuity. */
export type ContinuityKind = NonNullable<JourneyDefinition['continuity']>[string]

/** 'ok' within its bound, 'jump' over it, 'step' for a channel that is discrete by design (not judged). */
export type Verdict = 'ok' | 'jump' | 'step'

/** One numeric component of one uniform, sampled after every step. */
export interface Channel {

  /** The uniform's name as the shader declares it, `uCam`. */
  channel: string

  /** The component's name: `uCam` for a scalar, `uCam.x` for a vec, `uCam[7]` for a longer array. */
  label: string

  /** values[k] is the value at time (k + 1) * dt. */
  values: number[]
}

export interface Analysis {
  min: number
  max: number

  /** The median per-step change, floored at `floor` of the range. */
  median: number

  /** The worst per-step change over the median. 0 for a constant. */
  ratio: number

  /** The index into `values` that the worst change lands on: values[at] - values[at - 1]. */
  at: number
}

/** The record's kind for a channel; a channel it does not name is smooth. */
export function kindOf (record: JourneyDefinition['continuity'], channel: string): ContinuityKind {
  return record?.[channel] ?? 'C1'
}

/** Whether a channel of the given kind and ratio is within its bound. */
export function judge (kind: ContinuityKind, ratio: number): Verdict {
  if (kind === 'step')
    return 'step'

  const { bound, kinkBound } = CONFIG.tools.continuity
  return ratio > (kind === 'C0' ? kinkBound : bound) ? 'jump' : 'ok'
}

/**
 * The worst per-step change of a series over its median per-step change. The
 * median is floored at `floor` of the series' own range: a plateau that moves
 * only in the last float digits has a median of rounding noise, and a ratio
 * taken over that is meaningless.
 */
export function analyse (values: number[]): Analysis {
  let min = Infinity
  let max = -Infinity
  for (const v of values) {
    min = Math.min(min, v)
    max = Math.max(max, v)
  }

  const deltas: number[] = []
  let worst = 0
  let at    = 0
  for (let k = 1; k < values.length; k++) {
    const d = Math.abs(values[k] - values[k - 1])
    deltas.push(d)
    if (d > worst) {
      worst = d
      at    = k
    }
  }
  if (deltas.length === 0)
    return { min, max, median: 0, ratio: 0, at }

  const median = Math.max(sortedMedian(deltas), CONFIG.tools.continuity.floor * (max - min))
  return { min, max, median, ratio: worst === 0 ? 0 : worst / median, at }
}

/**
 * Walks a journey for `seconds` at `dt` and returns the sampled channels of its
 * simulation. Each step calls `observe` with the step's index, its time and the
 * journey's marks (the simulation's, else `marksAt`'s), so a caller can read
 * the structure alongside the uniforms.
 *
 * The step is the one the contract test walks: `step(dt, (k + 1) * dt)`.
 */
export function walk (
  definition: JourneyDefinition,
  seconds: number,
  dt: number,
  observe?: StepObserver,
): Channel[] {
  const walker = createWalker(definition, dt, observe)
  const steps  = Math.round(seconds / dt)
  for (let k = 0; k < steps; k++)
    walker.step()
  return walker.finish()
}

export function createWalker (definition: JourneyDefinition, dt: number, observe?: StepObserver): Walker {
  const sim                 = definition.createSimulation?.() ?? null
  const index               = new Map<string, Channel>()
  const channels: Channel[] = []
  let steps      = 0

  return {
    step () {
      const t = (steps + 1) * dt
      sim?.step(dt, t)
      observe?.(steps, t, sim?.marks?.() ?? definition.marksAt?.(t) ?? null)
      if (sim)
        record(index, channels, sim.uniforms())
      steps += 1
    },
    get steps () {
      return steps
    },
    channels: () => channels,
    finish () {
      sim?.dispose?.()
      return channels
    },
  }
}

/** Appends one step's components to each channel's series, creating the series on first sight. */
function record (index: Map<string, Channel>, channels: Channel[], uniforms: CustomUniforms): void {
  for (const { channel, label, value } of flatten(uniforms)) {
    let entry = index.get(label)
    if (!entry) {
      entry = { channel, label, values: []}
      index.set(label, entry)
      channels.push(entry)
    }
    entry.values.push(value)
  }
}

/** Every numeric component of a uniform map. Booleans count as 0 or 1. */
function flatten (uniforms: CustomUniforms): { channel: string, label: string, value: number }[] {
  const out: { channel: string, label: string, value: number }[] = []
  for (const [ channel, value ] of Object.entries(uniforms)) {
    const isArray = Array.isArray(value)
    const parts   = isArray ? value : [ value ]
    parts.forEach((v, i) => {
      const n = typeof v === 'boolean' ? Number(v) : v
      if (typeof n === 'number')
        out.push({ channel, label: labelOf(channel, isArray, i, parts.length), value: n })
    })
  }
  return out
}

/** The label of one component of a uniform: `uCam`, `uCam.x` for a vec of up to four, `uCam[7]` beyond. */
export function labelOf (channel: string, isArray: boolean, i: number, length: number): string {
  if (!isArray)
    return channel
  return length <= 4 ? `${channel}.${'xyzw'[i]}` : `${channel}[${i}]`
}

function sortedMedian (values: number[]): number {
  const sorted = [ ...values ].sort((a, b) => a - b)
  const mid    = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
