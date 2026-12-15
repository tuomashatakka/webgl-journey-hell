// THE VEILBREAK — the voice at the start.
//
// A recording (voice.mp3, ten seconds, one voice) is heard as the walk sets
// out. It is clean until its last phrase. Then the signal starts to go, as the
// picture will: a slice of it is held and said again and again, or is not
// there at all; it is sampled more and more coarsely; and it is driven into
// its ceiling until it is square. After the last word the last of it is said
// over and over, faster and faster, and is cut off.
//
// The recording itself is not touched: `breakUp` is the treatment the
// soundtrack gives its samples once they are decoded (audio.ts, 𐕣/audio/pinned),
// a pure function of them, so it is the same every time.

import { mulberry32 } from '𐕣/math/rng'
import { clamp, mix } from '𐕣/math/scalar'
import { staticUrl } from '𐕣/web/assetUrl'
import recording from './voice.mp3'


export const VOICE_URL = staticUrl(recording)

/** When the voice starts, seconds of journey time. */
export const VOICE_AT = 1.5

/** Its level in the mix (the recording peaks at 0.31), and how much of it goes to the long room. */
export const VOICE_LEVEL = 1.7
export const VOICE_ROOM  = 0.22

/** What counts as the voice still speaking, of its peak: the end of the last word is found by it. */
const SPEAKING = 0.04

/** How long before the end of the last word it starts to go, seconds. */
const GOING = 2.5

/** Clean speech between two faults, seconds: at the start of the going and at its end. */
const BETWEEN = [ 0.34, 0.05 ] as const

/** A held slice's length, seconds, at the start and at the end; and the most times one is said. */
const SLICE   = [ 0.09, 0.024 ] as const
const REPEATS = 7

/** This many of the faults are a gap, not a held slice; a gap is one or two slices long. */
const GAP = 0.22

/** How hard it is driven by the end, the ceiling it is driven into (of its peak), and the coarsest it is sampled, Hz. */
const DRIVE   = 9
const CEILING = [ 1, 0.36 ] as const
const COARSE  = 5200

/**
 * The slice said over after the last word: its length, seconds, how loud the
 * voice must have been where it ends (of its peak: it is the last of a vowel,
 * not the breath after it), how much shorter each saying is than the last,
 * and the length at which it stops.
 */
const LAST   = 0.075
const VOWEL  = 0.5
const SHRINK = 0.88
const STOP   = 0.003

const SEED = 0x7e11

/**
 * The recording with its end broken up: the same samples until GOING before
 * the last word ends, then the faults, and past the last word its last vowel
 * over and over until that is too short to say, where it stops dead.
 */
export function breakUp (samples: Float32Array, rate: number): Float32Array {
  let peak = 0
  for (const x of samples)
    peak = Math.max(peak, Math.abs(x))

  let end = samples.length - 1
  while (end > 0 && Math.abs(samples[end]) < SPEAKING * peak)
    end--

  let vowel = end
  while (vowel > 0 && Math.abs(samples[vowel]) < VOWEL * peak)
    vowel--

  // What comes after the last word: the slice's sayings, each SHRINK of the one before, down to STOP.
  const last = Math.floor(LAST * rate)
  const stop = Math.floor(STOP * rate)
  let after = 0
  for (let length = last; length > stop; length = Math.floor(length * SHRINK))
    after += length

  const from   = Math.max(0, end - Math.floor(GOING * rate))
  const out    = new Float32Array(end + after)
  const random = mulberry32(SEED)
  out.set(samples.subarray(0, end))

  // The faults: a held slice, or a gap, and then clean speech until the next.
  let at = from + Math.floor(0.5 * BETWEEN[0] * rate)
  while (at < end) {
    const g      = (at - from) / (end - from)
    const length = Math.max(8, Math.floor(mix(SLICE[0], SLICE[1], g) * (0.7 + 0.6 * random()) * rate))
    const gap    = random() < GAP
    const said   = gap ? 1 + Math.floor(2 * random()) : 2 + Math.floor(random() * (1 + (REPEATS - 2) * g))
    const span   = Math.min(end - at, length * said)
    for (let i = 0; i < span; i++)
      out[at + i] = gap ? 0 : samples[at - length + i % length]
    at += span + Math.floor(mix(BETWEEN[0], BETWEEN[1], g) * (0.5 + random()) * rate)
  }

  // After the last word: the last of its last vowel, over and over, each saying shorter.
  let length = last
  for (let i = end, k = 0; i < out.length; i++, k++) {
    if (k >= length) {
      k      = 0
      length = Math.floor(length * SHRINK)
    }
    out[i] = samples[Math.max(0, vowel - last) + k]
  }

  // The crush and the clip, both from nothing where the going starts.
  let held = 0
  for (let i = from; i < out.length; i++) {
    const g     = clamp((i - from) / (end - from), 0, 1)
    const every = Math.max(1, Math.round(rate / mix(rate, COARSE, g * g)))
    if (i % every === 0)
      held = out[i]

    const ceiling = peak * mix(CEILING[0], CEILING[1], g)
    out[i]        = clamp(held * (1 + (DRIVE - 1) * g * g), -ceiling, ceiling)
  }
  return out
}
