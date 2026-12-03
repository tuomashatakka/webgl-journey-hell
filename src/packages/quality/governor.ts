// Adaptive resolution, and below it a quality ladder: hold the frame rate by
// moving the render scale; when the scale is at its floor and frames still run
// over, by the checkerboard (a renderer that has it marks half the pixels each
// frame and moves the rest from the last: the picture keeps its resolution and
// loses a little of its freshness); and when that is on and frames still run
// over, by lowering `lod` (0..1), which the renderers spend on their step
// budgets, shadows, reflections and volumetrics. Back up the other way: `lod`
// first, then the checkerboard, then the scale.
//
// Fragment cost is proportional to pixel count, so the scale that would turn a
// frame time `t` into the budget `b` is √(b / t). The governor measures a
// window of frames, steps down by that (clamped) when it is over budget, and
// steps back up carefully — vsync quantises frame times, so a GPU with headroom
// and a GPU exactly at the budget both read as 16.7 ms. The only way to find
// headroom is to try a little more and see. A probe that fails is reverted and
// the next one waits twice as long, so a device that is exactly at its limit
// settles instead of oscillating.

import { CONFIG } from '𑁦/config/config'
import { clamp } from '𑁦/math/scalar'


export interface GovernorOptions {

  /** Render scale bounds and starting point (multiples of CSS pixels). */
  min:   number;
  max:   number;
  start: number;

  /** Frame rate to hold. */
  targetFps: number;

  /** The renderer has the checkerboard rung (`RenderSpec.checkerboard`). */
  checkerboard?: boolean;
}

export interface Governor {
  readonly scale: number;

  /** 1 everything; lower when even the floor scale is too dear (CONFIG.governor.lodStep). */
  readonly lod: number;

  /** The checkerboard rung is engaged: below the scale's floor, ahead of `lod`. */
  readonly checker: boolean;

  /** Feed one real frame time. True when the scale changed. */
  sample(dt: number): boolean;

  /** Retarget (the frame cap changed) and re-measure from where it is. */
  setTarget(fps: number): void;
}


export function createGovernor (opts: GovernorOptions): Governor {
  const frames = new Float32Array(CONFIG.governor.windowFrames)
  const sorted = new Float32Array(CONFIG.governor.windowFrames)
  let count             = 0
  let budget            = 1 / Math.max(1, opts.targetFps)
  let scale             = quantise(clamp(opts.start, opts.min, opts.max))
  let lod               = 1
  let checker           = false
  let holding           = 0
  let probeWait: number = CONFIG.governor.probeAfter

  // A probe up, and where it came from: the scale, or a rung of the ladder.
  let probeFrom: { scale: number; lod: number; checker: boolean } | null = null

  function quantise (s: number): number {
    return Math.round(s / CONFIG.governor.scaleQuantum) * CONFIG.governor.scaleQuantum
  }

  /** Mean of the middle of the window: one hitch must not move the scale. */
  const trimmedMean = (): number => {
    sorted.set(frames)
    sorted.sort()

    const lo = Math.floor(CONFIG.governor.windowFrames * 0.2)
    const hi = Math.ceil(CONFIG.governor.windowFrames * 0.8)
    let sum  = 0
    for (let i = lo; i < hi; i++)
      sum += sorted[i]
    return sum / (hi - lo)
  }

  const set = (next: number): boolean => {
    const q = quantise(clamp(next, opts.min, opts.max))
    if (Math.abs(q - scale) < CONFIG.governor.scaleQuantum * 0.5)
      return false
    scale = q
    return true
  }

  /** Over budget with nothing to take back: down the scale while there is any; then the checkerboard, where the renderer has it; then down the ladder. */
  const down = (mean: number): boolean => {
    if (scale > opts.min + CONFIG.governor.scaleQuantum * 0.5)
      return set(scale * clamp(Math.sqrt(budget / mean), 0.72, 0.95))
    if (opts.checkerboard && !checker) {
      checker = true
      return false
    }
    lod = Math.max(0, lod - CONFIG.governor.lodStep)
    return false
  }

  /**
   * One rung up, in the order they went: detail first (it went last), then the
   * checkerboard (a picture that is not all fresh), then the resolution.
   */
  const up = (): boolean => {
    if (lod < 1) {
      lod = Math.min(1, lod + CONFIG.governor.lodStep)
      return false
    }
    if (checker) {
      checker = false
      return false
    }
    return set(scale * CONFIG.governor.probeStep)
  }


  return {
    get scale () {
      return scale
    },

    get lod () {
      return lod
    },

    get checker () {
      return checker
    },

    sample (dt) {
      // A hidden tab or a breakpoint is not a slow GPU.
      if (!(dt > 0) || dt > 0.25)
        return false
      frames[count++] = dt
      if (count < CONFIG.governor.windowFrames)
        return false
      count = 0

      const mean = trimmedMean()

      if (mean > budget * CONFIG.governor.overBudget) {
        holding = 0
        if (probeFrom !== null) {
          // The probe cost more than there was: go back, wait longer next time.
          const back = probeFrom
          probeFrom  = null
          probeWait  = Math.min(CONFIG.governor.probeAfterMax, probeWait * 2)
          lod        = back.lod
          checker    = back.checker
          return set(back.scale)
        }
        return down(mean)
      }

      if (mean <= budget * CONFIG.governor.holdBudget) {
        probeFrom = null
        holding  += 1
        if (holding >= probeWait && (lod < 1 || checker || scale < opts.max)) {
          holding   = 0
          probeFrom = { scale, lod, checker }
          return up()
        }
      }
      return false
    },

    setTarget (fps) {
      budget    = 1 / Math.max(1, fps)
      count     = 0
      holding   = 0
      probeFrom = null
      probeWait = CONFIG.governor.probeAfter
    },
  }
}
