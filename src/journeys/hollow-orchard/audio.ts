'use client'

// THE HOLLOW ORCHARD — soundtrack.
//
// Lives in its own module rather than inline in page.tsx (which is how
// liminal and stairwell do it) because the journey shell reduces the route to
// eleven lines, and there is no reason to put 250 lines of Web Audio back into
// it. The HOC builds this lazily on the first unmute — an AudioContext may only
// start from a user gesture — and calls `update` once per rendered frame with
// the very uniforms the shader is being drawn with, so the mix and the geometry
// stay on one clock. In particular the heartbeat is phase-locked to `uPulse.x`,
// the same value that makes the walls inhale.
//
// Layers: a wet sub-drone, a spore haze, wall plops, fibrous creak, chitin
// clicks, a heartbeat, and a delay that opens as you fall.

import { JourneyAudio } from '𑁦/audio/engine'
import { bandpass, gainAt, lfo, lowpass, osc } from '𑁦/audio/nodes'
import type { CustomUniforms } from '𑁦/gl/uniforms'
import {
  STAGE_CATHEDRAL,
  STAGE_COMPOST,
  STAGE_FRUITING,
  STAGE_HOST,
  STAGE_MARROW,
  STAGE_MYCELIAL,
  STAGE_NURSERY,
  STAGE_ROOTS

} from './kinematics'


/** Smoothing constant for the per-frame parameter ramps, in seconds. */
const GLIDE = 0.7

/** Don't re-target the cutoff for a move smaller than this, in Hz. */
const EPS = 0.01

/** The same threshold for gains, which are compared at 200x their scale. */
const GAIN_EPS = EPS / 200

export class HollowOrchardAudioEngine extends JourneyAudio {
  private droneLow: OscillatorNode | null = null


  private droneHigh: OscillatorNode | null = null
  private droneFilt: BiquadFilterNode | null = null
  private droneGain: GainNode | null = null
  private hazeFilt:  BiquadFilterNode | null = null

  private hazeGain:  GainNode | null = null
  private creakGain: GainNode | null = null
  private wetBus:    GainNode | null = null
  private delayFb:   GainNode | null = null
  // The stage last seen, so a change of stage fires one burst.
  private lastStage = 0


  private plopDensity = 0.2


  private clickDensity = 0

  private beatAmount = 0


  private beatSlow = 0

  protected readonly name = 'Hollow Orchard'

  /** A wet room: everything one-shot goes through here, and it opens in the abyss. */
  private buildDelay (): void {
    if (!this.ctx || !this.main)
      return

    const delay = this.ctx.createDelay(1)
    delay.delayTime.setValueAtTime(0.42, this.ctx.currentTime)

    this.delayFb = gainAt(this.ctx, 0.12)

    const damp  = lowpass(this.ctx, 1600)
    this.wetBus = gainAt(this.ctx, 0.9)

    this.wetBus.connect(delay)
    delay.connect(damp)
    damp.connect(this.delayFb)
    this.delayFb.connect(delay)
    damp.connect(this.main)
    this.wetBus.connect(this.main)
  }

  /** Two detuned sub oscillators through a cutoff that opens as you descend. */
  private buildDrone (): void {
    if (!this.ctx || !this.main)
      return
    this.droneLow  = osc(this.ctx, 'sine', 41.2)
    this.droneHigh = osc(this.ctx, 'triangle', 42.5)

    this.droneFilt = lowpass(this.ctx, 95, 3)
    this.droneGain = gainAt(this.ctx, 0.16)

    this.droneLow.connect(this.droneFilt)
    this.droneHigh.connect(this.droneFilt)
    this.droneFilt.connect(this.droneGain)
    this.droneGain.connect(this.main)
    this.droneLow.start()
    this.droneHigh.start()
  }

  /** Brown noise through a slowly sweeping bandpass — the air is full of spores. */
  private buildHaze (): void {
    if (!this.ctx || !this.main)
      return

    const src = this.noiseSource(true)
    if (!src)
      return

    this.hazeFilt = bandpass(this.ctx, 520, 1.4)
    lfo(this.ctx, 0.05, 260, this.hazeFilt.frequency)

    this.hazeGain = gainAt(this.ctx, 0)

    src.connect(this.hazeFilt)
    this.hazeFilt.connect(this.hazeGain)
    this.hazeGain.connect(this.main)
    src.start()
  }

  /** High-Q sawtooth: wood and bone under load. Only audible in the dry scapes. */
  private buildCreak (): void {
    if (!this.ctx || !this.main)
      return

    const saw  = osc(this.ctx, 'sawtooth', 62)
    const band = bandpass(this.ctx, 240, 9)

    this.creakGain = gainAt(this.ctx, 0)

    saw.connect(band)
    band.connect(this.creakGain)
    this.creakGain.connect(this.main)
    saw.start()

    // Random-walk the pitch so it never settles into a note.
    const walk = () => {
      if (!this.ctx)
        return

      const next = 44 + Math.random() * 46
      saw.frequency.setTargetAtTime(next, this.ctx.currentTime, 1.1)
    }
    walk()
    this.every(() => 2000 + Math.random() * 2600, walk)
  }

  // ---- one-shots ----------------------------------------------------------


  /** A wet drop landing on meat — pitch falls fast, unlike liminal's ringing drip. */
  private plop (gain: number): void {
    if (!this.ctx || !this.wetBus || this.isMuted)
      return

    const now  = this.ctx.currentTime
    const tone = osc(this.ctx, 'sine', 380 + Math.random() * 180)
    tone.frequency.exponentialRampToValueAtTime(70, now + 0.12)

    const env = gainAt(this.ctx, 0)
    env.gain.linearRampToValueAtTime(gain, now + 0.006)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)

    tone.connect(env)
    env.connect(this.wetBus)
    tone.start(now)
    tone.stop(now + 0.25)
  }

  private schedulePlops (): void {
    this.every(() => 240 + Math.random() * 1400 * (1 - this.plopDensity), () => {
      if (!this.isMuted && Math.random() < 0.55)
        this.plop(0.1 + Math.random() * 0.16)
    }, 900)
  }

  /** Dry chitin ticks, panned. Dense in the root labyrinth. */
  private click (): void {
    if (!this.ctx || !this.main || this.isMuted)
      return

    const now = this.ctx.currentTime
    const src = this.noiseSource(false)
    if (!src)
      return

    const band = bandpass(this.ctx, 1800 + Math.random() * 2600, 6)

    const env = gainAt(this.ctx, 0)
    env.gain.linearRampToValueAtTime(0.06 + Math.random() * 0.05, now + 0.001)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.02 + Math.random() * 0.03)

    const pan = this.ctx.createStereoPanner()
    pan.pan.setValueAtTime(Math.random() * 2 - 1, now)

    src.connect(band)
    band.connect(env)
    env.connect(pan)
    pan.connect(this.main)
    src.start(now)
    src.stop(now + 0.08)
  }

  private scheduleClicks (): void {
    this.every(() => 60 + Math.random() * 220, () => {
      if (!this.isMuted && Math.random() < this.clickDensity)
        this.click()
    }, 1500)
  }

  /** Two thumps, phase-locked to the same breath value that moves the walls. */
  private thump (gain: number, freq: number): void {
    if (!this.ctx || !this.main || this.isMuted)
      return

    const now  = this.ctx.currentTime
    const tone = osc(this.ctx, 'sine', freq)
    tone.frequency.exponentialRampToValueAtTime(freq * 0.6, now + 0.16)

    const env = gainAt(this.ctx, 0)
    env.gain.linearRampToValueAtTime(gain, now + 0.012)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.3)

    tone.connect(env)
    env.connect(this.main)
    tone.start(now)
    tone.stop(now + 0.34)
  }

  private scheduleHeartbeat (): void {
    // Slows toward a stop as the descent runs out — the body is giving up.
    this.every(() => 700 + this.beatSlow * 1500, () => {
      if (!this.isMuted && this.beatAmount > 0.05) {
        this.thump(0.22 * this.beatAmount, 48)
        this.after(190, () => this.thump(0.15 * this.beatAmount, 40))
      }
    }, 2000)
  }

  /** A soft burst of spores — fired when the stage changes under you. */
  private burst (): void {
    if (!this.ctx || !this.wetBus || this.isMuted)
      return

    const now = this.ctx.currentTime
    const src = this.noiseSource(false)
    if (!src)
      return

    const band = this.ctx.createBiquadFilter()
    band.type  = 'bandpass'
    band.frequency.setValueAtTime(700, now)
    band.frequency.exponentialRampToValueAtTime(180, now + 1.4)
    band.Q.setValueAtTime(1.2, now)

    const env = gainAt(this.ctx, 0)
    env.gain.linearRampToValueAtTime(0.3, now + 0.05)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.6)

    src.connect(band)
    band.connect(env)
    env.connect(this.wetBus)
    src.start(now)
    src.stop(now + 1.7)
  }

  protected teardown (): void {
    this.droneLow?.stop()
    this.droneHigh?.stop()
  }

  // ---- construction -------------------------------------------------------

  protected build (): void {
    this.buildDelay()
    this.buildDrone()
    this.buildHaze()
    this.buildCreak()
    this.schedulePlops()
    this.scheduleClicks()
    this.scheduleHeartbeat()
  }

  // ---- per-frame ----------------------------------------------------------

  /**
   * Called once per rendered frame by the journey shell with the simulation's
   * uniform map. Everything here is a `setTargetAtTime` glide guarded by an
   * epsilon, so a 60 Hz call rate costs almost nothing.
   */
  public update (_time: number, state?: CustomUniforms): void {
    if (!this.ctx || this.isMuted || !state)
      return

    const stageArr = state.uStage as number[] | undefined
    const walkArr  = state.uWalk as number[] | undefined
    const pulseArr = state.uPulse as number[] | undefined
    if (!stageArr || !walkArr || !pulseArr)
      return

    const stage   = stageArr[0]
    const descent = walkArr[2]
    const rot     = walkArr[3]
    const breath  = pulseArr[0]
    const now     = this.ctx.currentTime

    if (stage !== this.lastStage) {
      this.lastStage = stage
      this.burst()
    }

    // The room opens up as you fall.
    this.glide(this.droneFilt?.frequency, 95 + descent * 260 + rot * 90, GLIDE, EPS)
    this.glide(this.droneGain?.gain, 0.16 + descent * 0.12 + rot * 0.06, GLIDE, GAIN_EPS)
    this.glide(this.hazeGain?.gain,
               0.04 + (stage === STAGE_CATHEDRAL ? 0.16 : 0) + rot * 0.09 + descent * 0.05,
               GLIDE, GAIN_EPS)
    this.glide(this.creakGain?.gain,
               stage === STAGE_NURSERY || stage === STAGE_MARROW ? 0.05 + rot * 0.03 : 0,
               GLIDE, GAIN_EPS)

    if (this.delayFb)
      this.delayFb.gain.setTargetAtTime(0.12 + descent * 0.42, now, GLIDE)

    // The drone falls toward 32 Hz through the abyss.
    this.droneLow?.frequency.setTargetAtTime(41.2 - descent * 9, now, 1.5)
    this.droneHigh?.frequency.setTargetAtTime(42.5 - descent * 9.4, now, 1.5)

    const fleshy      = stage === STAGE_FRUITING || stage === STAGE_HOST
    this.plopDensity  = Math.min(0.9, (fleshy ? 0.6 : 0.15) + rot * 0.3)
    this.clickDensity = stage === STAGE_ROOTS ? 0.55 : stage === STAGE_MYCELIAL ? 0.3 : 0.06

    // Heartbeat: audible wherever the walls are alive, and it drags to a halt
    // in COMPOST, where the simulation has already stopped moving you.
    this.beatAmount = Math.min(1, (fleshy ? 0.9 : 0.25) + rot * 0.5) * (0.55 + 0.9 * breath)
    this.beatSlow   = stage === STAGE_COMPOST ? Math.min(1, descent * 1.2) : 0
  }
}

export function createHollowOrchardAudio (): HollowOrchardAudioEngine {
  return new HollowOrchardAudioEngine()
}
