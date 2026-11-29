// One room, as a pair of damped feedback delays that can be retuned in flight.
//
// A convolver per room would be better and is not affordable; a delay pair per
// room would be affordable and would all have to be muted, which is a feedback
// loop per room ringing into nothing. Sweeping one pair means a portal is a
// *transition* rather than a switch.

/** The second, longer tap, at a ratio that never lines up into a pitch. */
const TAIL_RATIO    = 3.7
const TAIL_FEEDBACK = 0.8


/** Per-room reverb: delay time, feedback, damping cutoff, wet level. */
export interface RoomTone {
  time: number;
  fb:   number;
  damp: number;
  wet:  number;
}

export interface RoomReverb {

  /** Send into here; the tail comes out of `out`. */
  readonly wet: GainNode;

  /** Glide every parameter to a room. Only call it when the room changes. */
  tune(room: RoomTone, now: number, glide: number): void;

  /**
   * `tune`, but only when `key` differs from the key last tuned to. The key is
   * whatever says which room the mix is in (a section, a bay); a retune at 60 Hz
   * would turn the reverb into a chorus, so a key is never retuned to itself.
   */
  tuneIfChanged(key: number, room: RoomTone, now: number, glide: number): void;
}

/** Build the reverb into `out`, tuned to `room` and sending at `wetLevel`. */
export function createRoomReverb (ctx: AudioContext, out: AudioNode, room: RoomTone, wetLevel: number): RoomReverb {
  const now = ctx.currentTime
  let tuned = -1

  const wet = ctx.createGain()
  wet.gain.setValueAtTime(wetLevel, now)

  const tap = ctx.createDelay(0.5)
  tap.delayTime.setValueAtTime(room.time, now)

  const damp = ctx.createBiquadFilter()
  damp.type  = 'lowpass'
  damp.frequency.setValueAtTime(room.damp, now)

  const tapFb = ctx.createGain()
  tapFb.gain.setValueAtTime(room.fb, now)

  const tail = ctx.createDelay(2)
  tail.delayTime.setValueAtTime(room.time * TAIL_RATIO, now)

  const tailFb = ctx.createGain()
  tailFb.gain.setValueAtTime(room.fb * TAIL_FEEDBACK, now)

  wet.connect(tap)
  tap.connect(damp)
  damp.connect(tapFb)
  tapFb.connect(tap)
  damp.connect(tail)
  tail.connect(tailFb)
  tailFb.connect(tail)
  tail.connect(out)
  damp.connect(out)

  const tune = (r: RoomTone, at: number, glide: number): void => {
    tap.delayTime.setTargetAtTime(r.time, at, glide)
    tail.delayTime.setTargetAtTime(r.time * TAIL_RATIO, at, glide)
    tapFb.gain.setTargetAtTime(r.fb, at, glide)
    tailFb.gain.setTargetAtTime(r.fb * TAIL_FEEDBACK, at, glide)
    damp.frequency.setTargetAtTime(r.damp, at, glide)
    wet.gain.setTargetAtTime(r.wet, at, glide)
  }

  return {
    wet,
    tune,
    tuneIfChanged (key, r, at, glide) {
      if (key === tuned)
        return
      tuned = key
      tune(r, at, glide)
    },
  }
}
