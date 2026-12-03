// The base every journey's soundtrack extends.
//
// The engines all had the same skeleton — an AudioContext built on the first
// unmute (it may only start from a user gesture), a master gain faded in and
// out, a set of timers to cancel on teardown, a brown-noise buffer to filter
// wind and hiss from, and often a master lowpass with a dry bus into it, which
// is how a journey closes the whole mix down (submersion, the laps). That
// skeleton lives here; an engine builds its graph in `build()` and modulates
// it in `update()`.

import type { JourneyAudioEngine } from '𑁦/journey/types'
import { activeBroadcastBus } from './broadcastBus'
import type { BusLane } from './broadcastBus'
import { brownNoise, bufferSource, createAudioContext } from './nodes'

/** Longest gap between the two impacts of one joint, seconds. */
const MAX_AXLE_GAP = 0.4

/** The second axle's level relative to the first. */
const REAR_AXLE_LEVEL = 0.72

/** Attack of a joint's impact, seconds. */
const JOINT_ATTACK = 0.004

/** The value each AudioParam was last glided to, for `JourneyAudio.glide`. */
const lastGlide = new WeakMap<AudioParam, number>()

/** One resonant bandpass: centre frequency Hz and Q. */
interface Band {
  f: number;
  q: number;
}

/** A burst of noise through parallel bandpasses and a percussive envelope. */
export interface NoiseHit {

  /** AudioContext time to start at; now when omitted. */
  at?:    number;
  bands:  readonly Band[];
  peak:   number;
  attack: number;

  /** Seconds from `at` until the envelope has fallen to silence. */
  decay: number;

  /** Seconds from `at` until the source is stopped. */
  stop: number;
  to:   readonly AudioNode[];
}

/** Two impacts a wheelbase apart, the second a touch softer. */
export interface RailJoint {
  gap:   number;
  level: number;
  body:  () => Band;
  ring:  () => Band;
  decay: number;
  stop:  number;
  to:    readonly AudioNode[];
}

/** `V` is the simulation's view of the frame (`JourneySimulation.state`), which `update` reads. */
export abstract class JourneyAudio<V = unknown> implements JourneyAudioEngine<V> {
  private timers = new Set<ReturnType<typeof setTimeout>>()

  /** The broadcast's lane for this soundtrack, when it is on air as a programme (./broadcastBus). */
  private lane: BusLane | null = null

  protected ctx:         AudioContext | null = null
  protected main:        GainNode | null = null
  protected masterLP:    BiquadFilterNode | null = null
  protected dry:         GainNode | null = null
  protected noiseBuffer: AudioBuffer | null = null
  protected isMuted = true

  protected isPaused = false

  /** For the error log if the graph fails to build. */
  protected abstract readonly name: string

  /** Master level when unmuted, and the time constant of the mute fade. */
  protected readonly level: number = 0.85
  protected readonly fade:  number = 0.25

  /**
   * Build a master lowpass (open, at 18 kHz) and a dry bus into it before
   * `build()`. Engines that close the whole mix down ask for it.
   */
  protected readonly bus: boolean = false

  private init (): void {
    try {
      const ctx = createAudioContext()
      if (!ctx)
        return
      this.ctx  = ctx

      const now = ctx.currentTime

      this.main = ctx.createGain()
      this.main.gain.setValueAtTime(0, now)
      // On the broadcast the master goes into a lane of the night's shared bus;
      // anywhere else, straight to the speakers.
      this.lane = activeBroadcastBus()?.lane(ctx) ?? null
      this.main.connect(this.lane?.input ?? ctx.destination)

      if (this.bus) {
        this.masterLP      = ctx.createBiquadFilter()
        this.masterLP.type = 'lowpass'
        this.masterLP.frequency.setValueAtTime(18000, now)
        this.masterLP.Q.setValueAtTime(0.7, now)
        this.masterLP.connect(this.main)

        this.dry = ctx.createGain()
        this.dry.gain.setValueAtTime(1, now)
        this.dry.connect(this.masterLP)
      }

      this.noiseBuffer = brownNoise(ctx)
      this.build()
    }
    catch (e) {
      console.error(`${this.name} audio init failed:`, e)
    }
  }

  toggleMute (): boolean {
    if (!this.ctx)
      this.init()
    this.isMuted = !this.isMuted

    const ctx    = this.ctx
    if (ctx && this.main) {
      this.glide(this.main.gain, this.isMuted ? 0 : this.level, this.fade)
      if (!this.isMuted && !this.isPaused && ctx.state === 'suspended')
        void ctx.resume()
    }
    return this.isMuted
  }

  /**
   * A paused journey is silent: the context is suspended, which stops every
   * scheduled source where it is, so it picks up from the same sample.
   */
  setPaused (paused: boolean): void {
    this.isPaused = paused

    const ctx     = this.ctx
    if (!ctx)
      return
    if (paused && ctx.state === 'running')
      void ctx.suspend()
    else if (!paused && !this.isMuted && ctx.state === 'suspended')
      void ctx.resume()
  }

  destroy (): void {
    for (const t of this.timers)
      clearTimeout(t)
    this.timers.clear()

    // A programme's lane fades out first, and its context closes after, so the
    // sound runs under the next programme's coming up.
    const ctx  = this.ctx
    const lane = this.lane
    if (!lane) {
      this.teardown()
      void ctx?.close()
    }
    else {
      lane.retire(() => {
        this.teardown()
        void ctx?.close()
      })
      this.lane = null
    }
    this.ctx  = null
    this.main = null
  }

  /** Per-frame modulation from the simulation's view of the frame. Optional. */
  update? (time: number, state: V): void

  /** Build the graph into `this.main` (or `this.dry` when `bus`). Called once. */
  protected abstract build (): void

  /** Anything to stop before the context closes. */
  protected teardown (): void {}

  /**
   * setTimeout that destroy() cancels. A timer forgets itself when it fires,
   * so the chains that reschedule all night do not pile up handles.
   */
  protected after (ms: number, fn: () => void): void {
    const id = setTimeout(() => {
      this.timers.delete(id)
      fn()
    }, ms)
    this.timers.add(id)
  }

  /**
   * A repeating timer: `tick` runs `first` ms from now, then after every
   * `delay()` ms. The chain stops once the context is gone, and `delay` is read
   * after `tick` so a tick can change what the next gap is.
   */
  protected every (delay: () => number, tick: () => void, first = delay()): void {
    const run = (): void => {
      if (!this.ctx)
        return
      tick()
      this.after(delay(), run)
    }
    this.after(first, run)
  }

  /**
   * `setTargetAtTime` toward `value`, skipped when it is within `epsilon` of
   * the value last sent to this parameter. With no epsilon every call is sent.
   */
  protected glide (param: AudioParam | null | undefined, value: number, tau: number, epsilon = 0): void {
    if (!param || !this.ctx)
      return

    const last = lastGlide.get(param)
    if (last !== undefined && Math.abs(value - last) < epsilon)
      return
    lastGlide.set(param, value)
    param.setTargetAtTime(value, this.ctx.currentTime, tau)
  }

  /** True while there is a running graph and it is not muted. */
  protected get audible (): boolean {
    return this.ctx !== null && !this.isMuted
  }

  /** A source over the shared noise buffer, not yet started. */
  protected noiseSource (loop: boolean): AudioBufferSourceNode | null {
    if (!this.ctx || !this.noiseBuffer)
      return null
    return bufferSource(this.ctx, this.noiseBuffer, loop)
  }

  /** One percussive noise burst. Does nothing without a running graph. */
  protected noiseHit ({ at, bands, peak, attack, decay, stop, to }: NoiseHit): void {
    const ctx = this.ctx
    const src = this.noiseSource(false)
    if (!ctx || !src)
      return

    const t   = at ?? ctx.currentTime
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(peak, t + attack)
    env.gain.exponentialRampToValueAtTime(0.0001, t + decay)

    for (const band of bands) {
      const bp = ctx.createBiquadFilter()
      bp.type  = 'bandpass'
      bp.frequency.setValueAtTime(band.f, t)
      bp.Q.setValueAtTime(band.q, t)
      src.connect(bp)
      bp.connect(env)
    }
    for (const node of to)
      env.connect(node)
    src.start(t)
    src.stop(t + stop)
  }

  /**
   * One rail joint. The click is a noise burst through a resonant bandpass
   * rather than a synthesised thump, because what you actually hear is not the
   * impact — it is the whole cart ringing afterwards, and a high-Q filter *is*
   * a ringing.
   */
  protected railJoint ({ gap, level, body, ring, decay, stop, to }: RailJoint): void {
    const now = this.ctx?.currentTime ?? 0
    for (let axle = 0; axle < 2; axle++)
      this.noiseHit({
        at:     now + axle * Math.min(gap, MAX_AXLE_GAP),
        bands:  [ body(), ring() ],
        peak:   level * (axle === 0 ? 1 : REAR_AXLE_LEVEL),
        attack: JOINT_ATTACK,
        decay,
        stop,
        to,
      })
  }
}

/**
 * Counts the events a distance crosses. Feed it the total distance travelled
 * on each frame and it returns how many `pitch`-long steps were passed since
 * the last call. The remainder carries over; a rewind (a total that falls)
 * restarts the count; at most `maxPerFrame` fire in one call. The excess is
 * dropped so a frame that comes back after a stall does not fire them all:
 * without `stall`, the whole pitches beyond the cap are forgotten and the
 * fraction kept; with `stall`, a backlog of more than `stall` pitches is
 * forgotten entirely.
 */
export function createOdometer (pitch: number, maxPerFrame: number, stall?: number): (total: number) => number {
  let last = 0
  let rest = 0
  return total => {
    const delta = total - last
    last        = total
    rest        = delta < 0 ? 0 : rest + delta

    let fired = 0
    while (rest >= pitch && fired < maxPerFrame) {
      rest -= pitch
      fired++
    }
    if (stall === undefined) {
      if (fired === maxPerFrame)
        rest %= pitch
    }
    else if (rest > stall * pitch)
      rest = 0
    return fired
  }
}
