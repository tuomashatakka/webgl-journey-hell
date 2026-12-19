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
//
// A window is a stretch of time, not a count of frames (a frame is 8 ms on one
// screen and 60 on another, and a count would take a second and a half to
// notice a slideshow): it closes after `windowSeconds`. When the frames so far
// are far over budget it closes after `fastSeconds` instead, and steps further,
// so a hopeless start is mended in a quarter of a second; near the budget it
// takes its time. A move costs nothing to make (the targets are kept, the
// picture only fills more or less of them), so the limit on how often it moves
// is the quality of the measurement: the frames still in flight when a move
// is made are not counted, and between the thresholds (`holdBudget` to
// `overBudget`) nothing is done at all.

import { CONFIG } from '𐕣/config/config'
import { clamp } from '𐕣/math/scalar'


export interface GovernorOptions {

  /** Render scale bounds and starting point (multiples of CSS pixels). */
  min:   number;
  max:   number;
  start: number;

  /** Frame rate to hold. */
  targetFps: number;

  /** The renderer has the checkerboard rung (`RendererSpec.checkerboard`). */
  checkerboard?: boolean;
}

export interface Governor {
  readonly scale: number;

  /** The largest scale it will ask for (what the pipeline's targets are allocated for). */
  readonly max: number;

  /** 1 everything; lower when even the floor scale is too dear (cfg.lodStep). */
  readonly lod: number;

  /** The checkerboard rung is engaged: below the scale's floor, ahead of `lod`. */
  readonly checker: boolean;

  /** Feed one real frame time. True when the scale changed. */
  sample(dt: number): boolean;

  /** Retarget (the frame cap changed) and re-measure from where it is. */
  setTarget(fps: number): void;
}


export function createGovernor (opts: GovernorOptions): Governor {
  const { governor: cfg } = CONFIG

  const frames = new Float32Array(cfg.maxFrames)
  const sorted = new Float32Array(cfg.maxFrames)
  let count             = 0
  let elapsed           = 0
  let settling          = 0
  let budget            = 1 / Math.max(1, opts.targetFps)
  let scale             = quantise(clamp(opts.start, opts.min, opts.max))
  let lod               = 1
  let checker           = false
  let holding           = 0
  let probeWait: number = cfg.probeAfter

  // A probe up, and where it came from: the scale, or a rung of the ladder.
  let probeFrom: { scale: number; lod: number; checker: boolean } | null = null

  function quantise (s: number): number {
    return Math.round(s / cfg.scaleQuantum) * cfg.scaleQuantum
  }

  /** Mean of the middle of the window so far: one hitch must not move the scale. */
  const trimmedMean = (): number => {
    // Insertion sort into `sorted`: a window is a few dozen frames, and this allocates nothing.
    for (let i = 0; i < count; i++) {
      const v = frames[i]

      let j = i - 1
      while (j >= 0 && sorted[j] > v) {
        sorted[j + 1] = sorted[j]
        j--
      }
      sorted[j + 1] = v
    }

    const lo = Math.floor(count * 0.2)
    const hi = Math.ceil(count * 0.8)
    let sum  = 0
    for (let i = lo; i < hi; i++)
      sum += sorted[i]
    return sum / (hi - lo)
  }

  /** A fresh window; the frames still in flight after a move are not counted in it. */
  const restart = (settle: boolean) => {
    count   = 0
    elapsed = 0
    if (settle)
      settling = cfg.settleFrames
  }

  const set = (next: number): boolean => {
    const q = quantise(clamp(next, opts.min, opts.max))
    if (Math.abs(q - scale) < cfg.scaleQuantum * 0.5)
      return false
    scale = q
    return true
  }

  /** Over budget with nothing to take back: down the scale while there is any; then the checkerboard, where the renderer has it; then down the ladder. */
  const down = (mean: number, far: boolean): boolean => {
    if (scale > opts.min + cfg.scaleQuantum * 0.5)
      return set(scale * clamp(Math.sqrt(budget / mean), far ? cfg.farStepMin : cfg.stepMin, 0.95))
    if (opts.checkerboard && !checker) {
      checker = true
      return false
    }
    lod = Math.max(0, lod - cfg.lodStep)
    return false
  }

  /**
   * One rung up, in the order they went: detail first (it went last), then the
   * checkerboard (a picture that is not all fresh), then the resolution.
   */
  const up = (): boolean => {
    if (lod < 1) {
      lod = Math.min(1, lod + cfg.lodStep)
      return false
    }
    if (checker) {
      checker = false
      return false
    }
    return set(scale * cfg.probeStep)
  }

  /** What a closed window says, `mean` its trimmed mean frame time and `far` that it closed early for being far over. True when the scale moved. */
  const decide = (mean: number, far: boolean): boolean => {
    if (mean > budget * cfg.overBudget) {
      holding = 0
      if (probeFrom !== null) {
        // The probe cost more than there was: go back, wait longer next time.
        const back = probeFrom
        probeFrom  = null
        probeWait  = Math.min(cfg.probeAfterMax, probeWait * 2)
        lod        = back.lod
        checker    = back.checker
        return set(back.scale)
      }
      return down(mean, far)
    }

    if (mean <= budget * cfg.holdBudget) {
      probeFrom = null
      holding  += 1
      if (holding >= probeWait && (lod < 1 || checker || scale < opts.max)) {
        holding   = 0
        probeFrom = { scale, lod, checker }
        return up()
      }
    }
    return false
  }

  return {
    get scale () {
      return scale
    },

    get max () {
      return opts.max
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
      if (settling > 0) {
        settling--
        return false
      }
      if (count < frames.length) {
        frames[count++] = dt
        elapsed        += dt
      }

      // The window closes when it has run its time (or filled), or sooner when what it holds is far over.
      const ripe = elapsed >= cfg.windowSeconds || count >= frames.length
      const fast = !ripe && elapsed >= cfg.fastSeconds && count >= cfg.minFrames
      if (!ripe && !fast)
        return false

      const mean = trimmedMean()
      if (fast && mean <= budget * cfg.farOver)
        return false

      // Anything that changes what a frame costs is followed by frames still paying the old price.
      const before = { scale, lod, checker }
      const moved  = decide(mean, fast)
      restart(moved || lod !== before.lod || checker !== before.checker)
      return moved
    },

    setTarget (fps) {
      budget    = 1 / Math.max(1, fps)
      restart(false)
      holding   = 0
      probeFrom = null
      probeWait = cfg.probeAfter
    },
  }
}
