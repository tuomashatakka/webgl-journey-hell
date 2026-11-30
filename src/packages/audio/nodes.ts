// Web Audio building blocks every soundtrack uses.

type WindowWithWebkitAudio = Window & { webkitAudioContext?: typeof AudioContext }

/** A pitched one-shot: a tone that falls by an exponential sweep through a percussive envelope. */
export interface Blip {
  type: OscillatorType;
  freq: number;

  /** Frequency the tone sweeps down to, reached `sweepAt` seconds after it starts. */
  sweep:   number;
  sweepAt: number;

  /** Envelope: linear attack to `peak`, exponential decay to silence. */
  peak:   number;
  attack: number;
  decay:  number;

  /** Seconds from start until the tone is stopped. */
  stop: number;
  to:   readonly AudioNode[];
}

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

/** A source over `buffer`, looping when asked; not yet started. */
export function bufferSource (ctx: BaseAudioContext, buffer: AudioBuffer, loop: boolean): AudioBufferSourceNode {
  const src  = ctx.createBufferSource()
  src.buffer = buffer
  src.loop   = loop
  return src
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

/** Start a blip now and feed it to each node in `to`. */
export function blip (ctx: AudioContext, { type, freq, sweep, sweepAt, peak, attack, decay, stop, to }: Blip): void {
  const now  = ctx.currentTime
  const tone = osc(ctx, type, freq)
  tone.frequency.exponentialRampToValueAtTime(sweep, now + sweepAt)

  const env = gainAt(ctx, 0)
  env.gain.linearRampToValueAtTime(peak, now + attack)
  env.gain.exponentialRampToValueAtTime(0.0001, now + decay)

  tone.connect(env)
  for (const node of to)
    env.connect(node)
  tone.start(now)
  tone.stop(now + stop)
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
  const lp = lowpass(ctx, chord.cutoff, 0.8)
  lp.connect(out)

  for (const [ f, det ] of chord.voices) {
    const voice = osc(ctx, 'triangle', f)
    voice.detune.setValueAtTime(det, ctx.currentTime)

    const wow    = osc(ctx, 'sine', chord.wowRate + f * 0.0004)
    const wowAmt = gainAt(ctx, chord.wowDepth)
    wow.connect(wowAmt)
    wowAmt.connect(voice.detune)
    wow.start()

    const g = gainAt(ctx, chord.voiceGain)
    voice.connect(g)
    g.connect(lp)
    voice.start()
  }
}
