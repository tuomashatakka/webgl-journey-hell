'use client'

// THE VEILBREAK — soundtrack.
//
// Built lazily on the first unmute and fed the simulation's view of each frame
// (kinematics.ts), so whatever lands, lands with the picture: the footfalls
// of what is never seen are the ones that shake the camera, the thunder is the lightning's,
// and the heart at the end is the one the vignette closes on.
//
// It opens on a voice (voice.ts): a recording, heard as the walk sets out,
// that breaks up over its last phrase and is cut off.
//
// Layers: a sub drone that sinks and opens with the rot, the air over the city
// (and the lack of it under a roof), the tide, the strips' hum, a wet chitter in
// the brood hall, the congregation, a fly on the glass as it comes and goes,
// and the blows: footfall, thunder, heart,
// the crack of rock or road letting go, the drop into the chute and the slide
// down it, and the shelf going through the road, which is the heaviest thing in it.
//
// The finale (finale.ts) has its own: the static's hiss, which the white cuts
// off, and with it all of the above; the white city's chord, high and clean,
// a note for every scan, and the chord pulled flat as the sky tears; each tear
// a rip, high to low over a falling sub; what comes through them, huge and
// wet; and then the mosh, chirping, as the dark comes back into the mix.

import { JourneyAudio } from '𐕣/audio/engine'
import { bandpass, blip, bufferSource, driftingChord, gainAt, lfo, lowpass, osc, whiteNoise } from '𐕣/audio/nodes'
import { PinnedSample } from '𐕣/audio/pinned'
import { smoothstep } from '𐕣/math/scalar'
import { CRACK, DROP } from './chute'
import { PULSE, REACH_AT, RIP_AT, TEARS, UTOPIA_AT, WHITE_FROM } from './finale'
import { FLY } from './insects'
import type { VeilbreakView } from './kinematics'
import { VEILBREAK_FALL } from './timeline'
import { breakUp, VOICE_AT, VOICE_LEVEL, VOICE_ROOM, VOICE_URL } from './voice'


/** Smoothing constant for the per-frame parameter ramps, in seconds. */
const GLIDE = 0.6

/** Don't re-target a cutoff for a move smaller than this, in Hz. */
const EPS = 0.01

/** The same threshold for gains, which are compared at 200x their scale. */
const GAIN_EPS = EPS / 200

/** The chapters the mix treats differently, as the timeline numbers them. */
const QUAY     = 2
const BROOD    = 3
const MOURNING = 5

/** A footfall is heard this long after it is counted: its envelope's rise (kinematics.ts). */
const TREAD_LAG = 240

/** The white city's chord: A, C sharp, E, B, E, sines; and how far flat each is pulled as the sky tears, cents. */
const PAD  = [ 220, 277.18, 329.63, 493.88, 659.26 ] as const
const SOUR = [ 40, 85, 55, 120, 70 ] as const

/** A scan's note, Hz. */
const PING = 1568

/** Seconds into the shelf's fall at which a further stretch of the road goes after the first, each with a crack. */
const PARTS = [ VEILBREAK_FALL.lands + VEILBREAK_FALL.step, VEILBREAK_FALL.lands + 2 * VEILBREAK_FALL.step ] as const

export class VeilbreakAudioEngine extends JourneyAudio<VeilbreakView> {
  private droneLow:  OscillatorNode | null = null
  private droneHigh: OscillatorNode | null = null
  private droneFilt: BiquadFilterNode | null = null
  private droneGain: GainNode | null = null
  private airFilt:   BiquadFilterNode | null = null
  private airGain:   GainNode | null = null
  private tideGain:  GainNode | null = null
  private humGain:   GainNode | null = null
  private choirGain: GainNode | null = null
  private buzz:      OscillatorNode | null = null
  private buzzGain:  GainNode | null = null
  private wetBus:    GainNode | null = null
  private snowGain:  GainNode | null = null
  private padGain:   GainNode | null = null
  private padVoices: OscillatorNode[] = []

  // The voice at the start: the recording, held to the journey's clock, and where it plays into.
  private voice = new PinnedSample(VOICE_URL, VOICE_AT, breakUp)
  private voiceGain: GainNode | null = null

  // How often the hall chitters, 0..1, set per frame and read by the timer.
  private chitter = 0

  // The counts last seen, so one footfall is one blow and one strike one thunder. -1 until the first frame.
  private lastFootfalls = -1
  private lastStrikes = -1

  // The shelf's clock and the count of broken floors a frame ago: its crack, its landing and each break are heard once.
  private lastFall = -1
  private lastBreaks = -1

  // The chute's clock a frame ago: the crust giving and the drop onto the chute's floor are heard once.
  private lastPlunge = -1

  // The finale's scans counted and its clock a frame ago: a note for each scan, a rip for each tear, one for what comes through.
  private lastScans = -1
  private lastEnded = -1

  // The heart's envelope a frame ago and whether it was rising: a thump lands on each of its two crests.
  private heartWas = 0
  private heartRising = false

  protected readonly name = 'Veilbreak'
  protected readonly bus = true

  /** A long wet room for everything struck: the city is hollow, and then it is under. */
  private buildRoom (): void {
    if (!this.ctx || !this.dry)
      return

    const delay = this.ctx.createDelay(1)
    delay.delayTime.setValueAtTime(0.61, this.ctx.currentTime)

    const feedback = gainAt(this.ctx, 0.38)
    const damp     = lowpass(this.ctx, 1100)
    this.wetBus    = gainAt(this.ctx, 0.9)

    this.wetBus.connect(delay)
    delay.connect(damp)
    damp.connect(feedback)
    feedback.connect(delay)
    damp.connect(this.dry)
    this.wetBus.connect(this.dry)
  }

  /** Two subs a beat apart, under a cutoff the rot opens. */
  private buildDrone (): void {
    if (!this.ctx || !this.dry)
      return
    this.droneLow  = osc(this.ctx, 'sine', 36.7)
    this.droneHigh = osc(this.ctx, 'triangle', 37.4)
    this.droneFilt = lowpass(this.ctx, 70, 4)
    this.droneGain = gainAt(this.ctx, 0.17)

    this.droneLow.connect(this.droneFilt)
    this.droneHigh.connect(this.droneFilt)
    this.droneFilt.connect(this.droneGain)
    this.droneGain.connect(this.dry)
    this.droneLow.start()
    this.droneHigh.start()
  }

  /** The air over the city: brown noise behind a band that wanders. Under a roof it is nearly gone. */
  private buildAir (): void {
    if (!this.ctx || !this.dry)
      return

    const src = this.noiseSource(true)
    if (!src)
      return
    this.airFilt = bandpass(this.ctx, 420, 0.8)
    lfo(this.ctx, 0.07, 140, this.airFilt.frequency)
    this.airGain = gainAt(this.ctx, 0)

    src.connect(this.airFilt)
    this.airFilt.connect(this.airGain)
    this.airGain.connect(this.dry)
    src.start()
  }

  /** The tide: the same noise, dark, on a swell of its own. */
  private buildTide (): void {
    if (!this.ctx || !this.dry)
      return

    const src = this.noiseSource(true)
    if (!src)
      return

    const dark  = lowpass(this.ctx, 240, 1.2)
    const swell = gainAt(this.ctx, 0.6)
    lfo(this.ctx, 0.11, 0.4, swell.gain)
    this.tideGain = gainAt(this.ctx, 0)

    src.connect(dark)
    dark.connect(swell)
    swell.connect(this.tideGain)
    this.tideGain.connect(this.dry)
    src.start()
  }

  /** The strips: mains through a ballast, and a second one a little off it. */
  private buildHum (): void {
    if (!this.ctx || !this.dry)
      return

    const mains  = osc(this.ctx, 'sawtooth', 100)
    const off    = osc(this.ctx, 'sawtooth', 100.7)
    const band   = bandpass(this.ctx, 1500, 1.1)
    this.humGain = gainAt(this.ctx, 0)

    mains.connect(band)
    off.connect(band)
    band.connect(this.humGain)
    this.humGain.connect(this.dry)
    mains.start()
    off.start()
  }

  /** The congregation: four voices that never agree, a long way down the room. */
  private buildChoir (): void {
    if (!this.ctx || !this.wetBus)
      return
    this.choirGain = gainAt(this.ctx, 0)
    this.choirGain.connect(this.wetBus)
    driftingChord(this.ctx, this.choirGain, {
      voices:    [[ 146.83, -9 ], [ 174.61, 7 ], [ 220, -4 ], [ 233.08, 11 ]],
      cutoff:    820,
      voiceGain: 0.05,
      wowRate:   0.11,
      wowDepth:  16,
    })
  }

  /** A fly close to the ear: a sawtooth through a band, its pitch and its loudness wavering. Silent until one is in the air. */
  private buildBuzz (): void {
    if (!this.ctx || !this.dry)
      return
    this.buzz     = osc(this.ctx, 'sawtooth', 180)

    const band    = bandpass(this.ctx, 1100, 0.9)
    const waver   = gainAt(this.ctx, 1)
    this.buzzGain = gainAt(this.ctx, 0)
    lfo(this.ctx, 7.3, 14, this.buzz.frequency)
    lfo(this.ctx, 3.1, 0.35, waver.gain)

    this.buzz.connect(band)
    band.connect(waver)
    waver.connect(this.buzzGain)
    this.buzzGain.connect(this.dry)
    this.buzz.start()
  }

  /** The voice at the start: dry and close, a little of it in the long room. Its recording is fetched here. */
  private buildVoice (): void {
    if (!this.ctx || !this.dry || !this.wetBus)
      return

    const room     = gainAt(this.ctx, VOICE_ROOM)
    this.voiceGain = gainAt(this.ctx, VOICE_LEVEL)
    this.voiceGain.connect(this.dry)
    this.voiceGain.connect(room)
    room.connect(this.wetBus)
    void this.voice.load(this.ctx)
  }

  /** The static: white noise, high and thin, that its front brings up and the white cuts off. */
  private buildSnow (): void {
    if (!this.ctx || !this.dry)
      return

    const src     = bufferSource(this.ctx, whiteNoise(this.ctx, 2), true)
    const band    = bandpass(this.ctx, 5200, 0.45)
    this.snowGain = gainAt(this.ctx, 0)
    src.connect(band)
    band.connect(this.snowGain)
    this.snowGain.connect(this.dry)
    src.start()
  }

  /** The white city: a chord of sines, high and clean, held in the long room. Silent until then. */
  private buildPad (): void {
    if (!this.ctx || !this.wetBus)
      return

    const lp     = lowpass(this.ctx, 3400, 0.7)
    this.padGain = gainAt(this.ctx, 0)
    lp.connect(this.padGain)
    this.padGain.connect(this.wetBus)
    for (const f of PAD) {
      const voice = osc(this.ctx, 'sine', f)
      const level = gainAt(this.ctx, 0.05)
      voice.connect(level)
      level.connect(lp)
      voice.start()
      this.padVoices.push(voice)
    }
  }

  // ---- one-shots ----------------------------------------------------------

  /** Something wet and jointed, close by: a tick through a narrow band, panned. */
  private tick (): void {
    if (!this.ctx || !this.wetBus)
      return

    const now = this.ctx.currentTime
    const src = this.noiseSource(false)
    if (!src)
      return

    const band = bandpass(this.ctx, 900 + Math.random() * 2600, 7)
    const env  = gainAt(this.ctx, 0)
    env.gain.linearRampToValueAtTime(0.05 + Math.random() * 0.05, now + 0.001)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.02 + Math.random() * 0.04)

    const pan = this.ctx.createStereoPanner()
    pan.pan.setValueAtTime(Math.random() * 2 - 1, now)

    src.connect(band)
    band.connect(env)
    env.connect(pan)
    pan.connect(this.wetBus)
    src.start(now)
    src.stop(now + 0.09)
  }

  private scheduleChitter (): void {
    this.every(() => 70 + Math.random() * 240, () => {
      if (this.audible && Math.random() < this.chitter)
        this.tick()
    }, 1500)
  }

  /** Something that is never seen puts a foot down somewhere in the city: felt more than heard, and the ground answers. */
  private footfall (level: number): void {
    if (!this.ctx || !this.dry || !this.wetBus || !this.audible)
      return
    blip(this.ctx, {
      type:    'sine',
      freq:    39,
      sweep:   21,
      sweepAt: 0.5,
      peak:    0.5 * level,
      attack:  0.02,
      decay:   1.3,
      stop:    1.4,
      to:      [ this.dry, this.wetBus ],
    })
    this.noiseHit({
      bands:  [{ f: 64, q: 0.7 }, { f: 170, q: 1.1 }],
      peak:   0.34 * level,
      attack: 0.012,
      decay:  0.7,
      stop:   0.8,
      to:     [ this.wetBus ],
    })
  }

  /** Thunder: the crack, and then the length of the sky under it. */
  private thunder (level: number): void {
    if (!this.ctx || !this.wetBus || !this.audible)
      return
    this.noiseHit({
      bands:  [{ f: 1700, q: 0.8 }],
      peak:   0.2 * level,
      attack: 0.002,
      decay:  0.2,
      stop:   0.26,
      to:     [ this.wetBus ],
    })
    this.noiseHit({
      bands:  [{ f: 85, q: 0.5 }, { f: 230, q: 0.7 }],
      peak:   0.55 * level,
      attack: 0.05,
      decay:  2.8,
      stop:   3,
      to:     [ this.wetBus ],
    })
  }

  /** Rock or road letting go: a dry crack, close. */
  private crack (level: number): void {
    if (!this.ctx || !this.dry || !this.wetBus || !this.audible)
      return
    this.noiseHit({
      bands:  [{ f: 2600, q: 1.2 }, { f: 760, q: 0.9 }],
      peak:   0.42 * level,
      attack: 0.001,
      decay:  0.16,
      stop:   0.22,
      to:     [ this.dry, this.wetBus ],
    })
  }

  /** The shelf through the road: the ground takes it, and goes on taking it. */
  private landing (): void {
    if (!this.ctx || !this.dry || !this.wetBus || !this.audible)
      return
    blip(this.ctx, {
      type:    'sine',
      freq:    46,
      sweep:   19,
      sweepAt: 0.9,
      peak:    0.95,
      attack:  0.008,
      decay:   2.6,
      stop:    2.8,
      to:      [ this.dry, this.wetBus ],
    })
    this.noiseHit({
      bands:  [{ f: 58, q: 0.6 }, { f: 190, q: 0.8 }, { f: 620, q: 0.7 }],
      peak:   0.8,
      attack: 0.004,
      decay:  3.4,
      stop:   3.6,
      to:     [ this.wetBus ],
    })
  }

  /** Onto the chute's floor, and down it: a blow, and the slide, wet and close, the whole way down. */
  private slide (): void {
    if (!this.ctx || !this.dry || !this.wetBus || !this.audible)
      return
    blip(this.ctx, {
      type:    'sine',
      freq:    62,
      sweep:   34,
      sweepAt: 0.3,
      peak:    0.6,
      attack:  0.006,
      decay:   0.5,
      stop:    0.6,
      to:      [ this.dry, this.wetBus ],
    })
    this.noiseHit({
      bands:  [{ f: 420, q: 0.6 }, { f: 1300, q: 0.9 }],
      peak:   0.3,
      attack: 0.35,
      decay:  2.4,
      stop:   2.6,
      to:     [ this.dry, this.wetBus ],
    })
  }

  /** A scan going out over the white city: one clear note, high, that the tearing pulls flat. */
  private ping (flat: number): void {
    if (!this.ctx || !this.dry || !this.wetBus || !this.audible)
      return

    const f = PING * (1 - 0.3 * flat)
    blip(this.ctx, {
      type:    'sine',
      freq:    f,
      sweep:   f * 0.985,
      sweepAt: 0.5,
      peak:    0.1,
      attack:  0.004,
      decay:   1.1,
      stop:    1.2,
      to:      [ this.dry, this.wetBus ],
    })
  }

  /** The sky tearing: a long rip, high and low at once, over a falling sub. */
  private rip (level: number): void {
    if (!this.ctx || !this.dry || !this.wetBus || !this.audible)
      return
    this.noiseHit({
      bands:  [{ f: 2600, q: 1.6 }, { f: 900, q: 1.1 }, { f: 220, q: 0.7 }],
      peak:   0.55 * level,
      attack: 0.02,
      decay:  0.4 + 2.6 * level,
      stop:   3.2,
      to:     [ this.dry, this.wetBus ],
    })
    blip(this.ctx, {
      type:    'sine',
      freq:    64,
      sweep:   24,
      sweepAt: 2.2,
      peak:    0.7 * level,
      attack:  0.03,
      decay:   2.8,
      stop:    3,
      to:      [ this.dry ],
    })
  }

  /** What comes through the tears: something huge and wet moving, low, and a groan under it. */
  private reach (): void {
    if (!this.ctx || !this.dry || !this.wetBus || !this.audible)
      return
    this.noiseHit({
      bands:  [{ f: 140, q: 2.2 }, { f: 420, q: 3 }],
      peak:   0.5,
      attack: 0.9,
      decay:  4.5,
      stop:   5,
      to:     [ this.dry, this.wetBus ],
    })
    blip(this.ctx, {
      type:    'sawtooth',
      freq:    46,
      sweep:   31,
      sweepAt: 3.5,
      peak:    0.16,
      attack:  0.6,
      decay:   4,
      stop:    4.2,
      to:      [ this.wetBus ],
    })
  }

  /** The mosh: a chirp of data where there should be picture. */
  private chirp (): void {
    if (!this.ctx || !this.dry || !this.audible)
      return

    const f = 240 * 2 ** (Math.random() * 4)
    blip(this.ctx, {
      type:    'square',
      freq:    f,
      sweep:   f * (0.5 + Math.random()),
      sweepAt: 0.05,
      peak:    0.035,
      attack:  0.002,
      decay:   0.04 + Math.random() * 0.1,
      stop:    0.16,
      to:      [ this.dry ],
    })
  }

  /** One half of a heartbeat. */
  private thump (level: number, freq: number): void {
    if (!this.ctx || !this.dry || !this.audible)
      return
    blip(this.ctx, {
      type:    'sine',
      freq,
      sweep:   freq * 0.58,
      sweepAt: 0.16,
      peak:    0.55 * level,
      attack:  0.012,
      decay:   0.32,
      stop:    0.36,
      to:      [ this.dry ],
    })
  }

  protected teardown (): void {
    this.voice.stop()
    this.droneLow?.stop()
    this.droneHigh?.stop()
    this.buzz?.stop()
    for (const voice of this.padVoices)
      voice.stop()
    this.padVoices = []
  }

  // ---- construction -------------------------------------------------------

  protected build (): void {
    this.buildRoom()
    this.buildDrone()
    this.buildAir()
    this.buildTide()
    this.buildHum()
    this.buildChoir()
    this.buildBuzz()
    this.buildSnow()
    this.buildPad()
    this.buildVoice()
    this.scheduleChitter()
  }

  // ---- per-frame ----------------------------------------------------------

  /**
   * Called once per rendered frame with the simulation's view of it. The
   * counts are followed whether or not anything is audible, so an unmute never
   * plays what it missed; everything else is a `setTargetAtTime` glide guarded
   * by an epsilon.
   */
  public update (time: number, { chapter, rot, tide, covered, footfalls, strikes, lightning, heartbeat, unravel, ended, fall, breaks, plunge, insect, flight, snow, calm, mosh }: VeilbreakView): void {
    const stepped      = this.lastFootfalls >= 0 && footfalls !== this.lastFootfalls
    const struck       = this.lastStrikes >= 0 && strikes !== this.lastStrikes
    const crest        = this.heartRising && heartbeat < this.heartWas ? this.heartWas : 0
    const loosed       = this.lastFall === 0 && fall > 0
    const landed       = this.lastFall >= 0 && this.lastFall < VEILBREAK_FALL.lands && fall >= VEILBREAK_FALL.lands
    const parted       = this.lastFall > 0 ? PARTS.findIndex(at => this.lastFall < at && fall >= at) : -1
    const broke        = this.lastBreaks >= 0 && breaks !== this.lastBreaks
    const gave         = this.lastPlunge === 0 && plunge > 0
    const dropped      = this.lastPlunge >= 0 && this.lastPlunge < CRACK + DROP && plunge >= CRACK + DROP
    const there        = ended - UTOPIA_AT
    const scans        = there > 0 ? Math.floor(there / PULSE) + 1 : 0
    const scanned      = this.lastScans >= 0 && scans > this.lastScans
    const tore         = this.lastEnded >= 0 ? TEARS.findIndex(at => this.lastEnded < UTOPIA_AT + RIP_AT + at && ended >= UTOPIA_AT + RIP_AT + at) : -1
    const reached      = this.lastEnded >= 0 && this.lastEnded < UTOPIA_AT + REACH_AT && ended >= UTOPIA_AT + REACH_AT
    this.lastScans     = scans
    this.lastEnded     = ended
    this.lastFootfalls = footfalls
    this.lastStrikes   = strikes
    this.lastFall      = fall
    this.lastBreaks    = breaks
    this.lastPlunge    = plunge
    this.heartRising   = heartbeat > this.heartWas
    this.heartWas      = heartbeat

    if (!this.ctx || this.isMuted)
      return

    if (this.voiceGain)
      this.voice.sync(this.ctx, time, this.voiceGain)

    // It stands still at the end: no footfall after the walk has stopped.
    if (stepped && ended < 3) {
      const level = 0.3 + 0.7 * rot
      this.after(TREAD_LAG, () => this.footfall(level))
    }
    if (struck) {
      const level = lightning
      this.after(300 + Math.random() * 900, () => this.thunder(level))
    }
    // The shelf cracks as it lets go and lands once; a piece of floor goes with a crack of its own.
    if (loosed)
      this.crack(1)
    if (landed)
      this.landing()
    if (parted >= 0)
      this.crack(0.75 - 0.15 * (parted % 2))
    if (broke)
      this.crack(0.7)
    // The crust over the chute gives under the walk, and the walk goes down it.
    if (gave)
      this.crack(0.85)
    if (dropped)
      this.slide()
    // The first of a beat's two is the louder, and the higher.
    if (crest > 0.06)
      this.thump(crest, crest > 0.8 * smoothstep(1, 9, ended) ? 50 : 42)
    // The white city: a note for every scan, a rip for every tear, and what comes through.

    const torn = smoothstep(RIP_AT, RIP_AT + 7, there)
    if (scanned)
      this.ping(torn)
    if (tore >= 0)
      this.rip(tore === 0 ? 1 : 0.6)
    if (reached)
      this.reach()
    if (mosh > 0 && Math.random() < 0.3 * mosh)
      this.chirp()

    const open = 1 - covered
    const near = smoothstep(-14, 0.4, tide)
    // The white takes the dark out of the mix, and the tearing lets it back.
    const dark = 1 - calm

    // The static hisses as it comes up, and stops dead in the white; the white city's chord is there while it is calm, and soured.
    this.glide(this.snowGain?.gain, 0.2 * snow * (1 - smoothstep(WHITE_FROM, UTOPIA_AT, ended)), 0.15, GAIN_EPS)
    this.glide(this.padGain?.gain, 0.9 * calm * (there > 0 ? 1 : 0), 0.8, GAIN_EPS)
    for (let i = 0; i < this.padVoices.length; i++)
      this.glide(this.padVoices[i].detune, -SOUR[i] * torn, 0.5, EPS)

    // The drone sinks and opens as the rot comes on, and the ending leans on it.
    this.glide(this.droneLow?.frequency, 36.7 - 5 * rot, 1.5, EPS)
    this.glide(this.droneHigh?.frequency, 37.4 - 5.6 * rot, 1.5, EPS)
    this.glide(this.droneFilt?.frequency, 70 + 150 * rot + 70 * unravel, GLIDE, EPS)
    this.glide(this.droneGain?.gain, (0.17 + 0.1 * rot + 0.1 * unravel) * dark, GLIDE, GAIN_EPS)

    this.glide(this.airFilt?.frequency, 260 + 420 * open + 160 * rot, GLIDE, EPS)
    this.glide(this.airGain?.gain, (0.03 + open * (0.07 + 0.07 * rot)) * dark, GLIDE, GAIN_EPS)
    this.glide(this.tideGain?.gain, ((chapter === QUAY ? 0.1 : 0.02) * open + 0.13 * near * near) * dark, GLIDE, GAIN_EPS)

    // The brood hall has no strips, and the rest have fewer every lap.
    this.glide(this.humGain?.gain, chapter === BROOD ? 0 : 0.02 * (1 - 0.6 * rot) * (1 - unravel), GLIDE, GAIN_EPS)
    this.glide(this.choirGain?.gain, ((chapter === MOURNING ? 0.45 : 0.06 * rot) + 0.5 * unravel) * dark, 1.2, GAIN_EPS)

    this.chitter = (chapter === BROOD ? 0.35 + 0.4 * rot : 0.05 * rot) * dark

    // A fly is heard in the air in front of the glass, landing and taking off; on the glass it is quiet.
    const buzz = insect === FLY ? flight : 0
    this.glide(this.buzz?.frequency, 170 + 70 * buzz, 0.08, EPS)
    this.glide(this.buzzGain?.gain, 0.045 * buzz, 0.12, GAIN_EPS)
  }
}

export function createVeilbreakAudio (): VeilbreakAudioEngine {
  return new VeilbreakAudioEngine()
}

// perf: no draw. A standing graph of about four dozen nodes, built once on the
// first unmute. A frame is eighteen `glide`s, each a compare and at most one
// `setTargetAtTime`, and no allocation; a blow (a footfall, a thunder, a thump,
// a crack, the slide, the shelf's landing, a tick in the hall, a scan's note, a
// rip, what comes through, a chirp of the mosh) makes its few nodes when it
// lands and lets them go when it stops. The scatter of the ticks and the thunder's delay draw on
// Math.random, as every soundtrack here does: the gate seeds it, the picture
// never reads it.
