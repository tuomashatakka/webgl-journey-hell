// Web Audio building blocks every soundtrack uses.

type WindowWithWebkitAudio = Window & { webkitAudioContext?: typeof AudioContext }

/** A chord of triangle voices, each detuned and wobbling by its own slow LFO. */
export interface DriftingChord {

  /** [frequency Hz, static detune cents] per voice. */
  voices: readonly (readonly [number, number])[];

  /** Lowpass cutoff (Hz) the whole chord sits behind. */
  cutoff:    number;
  voiceGain: number;

  /** Wow LFO rate is `wowRate + frequency * 0.0004` Hz. */
  wowRate: number;

  /** Wow depth, cents. */
  wowDepth: number;
}

/** A new AudioContext (webkit-prefixed on older Safari), or null without Web Audio. */
export function createAudioContext (): AudioContext | null {
  if (typeof window === 'undefined')
    return null

  const Ctor = window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext
  return Ctor ? new Ctor() : null
}

/**
 * Brown(ish) noise: integrated white, leaky so it cannot wander off. The one
 * recipe every journey's wind, hiss and rumble is filtered from.
 */
export function brownNoise (ctx: BaseAudioContext, seconds = 2, gain = 3.5, leak = 0.02): AudioBuffer {
  const size   = Math.floor(seconds * ctx.sampleRate)
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate)
  const out    = buffer.getChannelData(0)
  let last     = 0
  for (let i = 0; i < size; i++) {
    last   = (last + leak * (Math.random() * 2 - 1)) / (1 + leak)
    out[i] = last * gain
  }
  return buffer
}

/** Flat white noise. */
export function whiteNoise (ctx: BaseAudioContext, seconds = 2): AudioBuffer {
  const size   = Math.floor(seconds * ctx.sampleRate)
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate)
  const out    = buffer.getChannelData(0)
  for (let i = 0; i < size; i++)
    out[i] = Math.random() * 2 - 1
  return buffer
}

/** A bandpass filter at `f` with quality `q`. */
export function bandpass (ctx: BaseAudioContext, f: number, q: number): BiquadFilterNode {
  const bp = ctx.createBiquadFilter()
  bp.type  = 'bandpass'
  bp.frequency.setValueAtTime(f, ctx.currentTime)
  bp.Q.setValueAtTime(q, ctx.currentTime)
  return bp
}

/** A lowpass filter at `f`, with a resonance `q` when one is given. */
export function lowpass (ctx: BaseAudioContext, f: number, q?: number): BiquadFilterNode {
  const lp = ctx.createBiquadFilter()
  lp.type  = 'lowpass'
  lp.frequency.setValueAtTime(f, ctx.currentTime)
  if (q !== undefined)
    lp.Q.setValueAtTime(q, ctx.currentTime)
  return lp
}

/** A gain node starting at `value`. */
export function gainAt (ctx: BaseAudioContext, value: number): GainNode {
  const g = ctx.createGain()
  g.gain.setValueAtTime(value, ctx.currentTime)
  return g
}

/** An oscillator of `type` at `freq`, not yet started or connected. */
export function osc (ctx: BaseAudioContext, type: OscillatorType, freq: number): OscillatorNode {
  const o = ctx.createOscillator()
  o.type  = type
  o.frequency.setValueAtTime(freq, ctx.currentTime)
  return o
}

/**
 * A sine LFO at `rate` Hz, scaled by `depth` into `target` and started now. It
 * returns the oscillator, so a caller that retunes the rate keeps the handle.
 */
export function lfo (ctx: BaseAudioContext, rate: number, depth: number, target: AudioParam): OscillatorNode {
  const o = osc(ctx, 'sine', rate)
  o.connect(gainAt(ctx, depth)).connect(target)
  o.start()
  return o
}

/**
 * The muzak recipe: every voice detuned by a different amount so the chord
 * beats against itself instead of sounding played, and a tape wow that makes
 * it read as a recording rather than as oscillators. Starts immediately and
 * feeds `out` through a dark lowpass.
 */
export function driftingChord (ctx: AudioContext, out: AudioNode, chord: DriftingChord): void {
  const now = ctx.currentTime

  const lp = ctx.createBiquadFilter()
  lp.type  = 'lowpass'
  lp.frequency.setValueAtTime(chord.cutoff, now)
  lp.Q.setValueAtTime(0.8, now)
  lp.connect(out)

  for (const [ f, det ] of chord.voices) {
    const osc = ctx.createOscillator()
    osc.type  = 'triangle'
    osc.frequency.setValueAtTime(f, now)
    osc.detune.setValueAtTime(det, now)

    const wow = ctx.createOscillator()
    wow.frequency.setValueAtTime(chord.wowRate + f * 0.0004, now)

    const wowAmt = ctx.createGain()
    wowAmt.gain.setValueAtTime(chord.wowDepth, now)
    wow.connect(wowAmt)
    wowAmt.connect(osc.detune)
    wow.start()

    const g = ctx.createGain()
    g.gain.setValueAtTime(chord.voiceGain, now)
    osc.connect(g)
    g.connect(lp)
    osc.start()
  }
}
