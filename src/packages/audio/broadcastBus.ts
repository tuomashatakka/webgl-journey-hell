// The broadcast's shared audio bus: one graph for the whole night.
//
// Each journey's soundtrack builds its own graph in its own AudioContext
// (`JourneyAudio`), and that stays exactly as it is: the bus is additive. While
// a bus is installed, a soundtrack's master gain goes into a lane instead of
// the speakers: the programme's context writes into a MediaStream, and the
// bus's own long-lived context carries it in. The lane is a fade, and the sum
// of the lanes goes to the speakers through one master, with one shared reverb
// beside them (`./room`) that is retuned for each seam.
//
//   programme's context:  main ──► MediaStreamDestination
//   bus context:          MediaStreamSource ─► lane ─┬──────────► mix ─► speakers
//                                                    └─► reverb ─┘
//
// A seam thins the programme on air and retunes the reverb to the room of the
// seam's shape; when the programme's page is taken down its lane fades out over
// `crossfadeMs` (the context behind it is closed only after), while the next
// programme's lane fades in. A browser that cannot carry a stream between
// contexts gets no lane and the soundtrack goes straight to the speakers, as it
// does without a bus.

import { CONFIG } from '𐕣/config/config'
import { createAudioContext } from './nodes'
import { createRoomReverb } from './room'
import type { RoomReverb, RoomTone } from './room'


const { audio } = CONFIG.broadcast

/** Points on an equal-power fade, so a crossfade does not dip in the middle. */
const CURVE_POINTS = 32

const FADE_IN  = Float32Array.from({ length: CURVE_POINTS }, (_, i) => Math.sin(Math.PI / 2 * i / (CURVE_POINTS - 1)))
const FADE_OUT = Float32Array.from({ length: CURVE_POINTS }, (_, i) => Math.cos(Math.PI / 2 * i / (CURVE_POINTS - 1)))

/** The bus soundtracks are built into, while the broadcast is on. */
let installed: BroadcastBus | null = null

type Room = keyof typeof audio.rooms

export interface BusLane {

  /** Connect a soundtrack's master here, in the soundtrack's own context. */
  readonly input: AudioNode;

  /** Fade out over the crossfade, then call `done` (which closes the soundtrack's context). */
  retire(done: () => void): void;
}

export interface BroadcastBus {

  /** A lane for a soundtrack built in `from`, fading in; null where a stream cannot be carried across. */
  lane(from: AudioContext): BusLane | null;

  /**
   * A seam out of a programme with this cue shape, `ms` long: the programme
   * thins out, the reverb is retuned to the shape's room, and it goes back to
   * rest when the next programme's lane opens.
   */
  seam(shape: Room, ms: number): void;
  dispose(): void;
}

interface Live {
  gain:    GainNode;
  retired: boolean;
}

/** A bus for one run of the broadcast. Its context is built with the first lane, which needs a gesture. */
export function createBroadcastBus (): BroadcastBus {
  let ctx: AudioContext | null  = null
  let mix: GainNode | null      = null
  let reverb: RoomReverb | null = null
  let seamed                    = false
  const lanes  = new Set<Live>()
  const timers = new Set<ReturnType<typeof setTimeout>>()

  const open = (): AudioContext | null => {
    if (ctx)
      return ctx

    ctx = createAudioContext()
    if (!ctx)
      return null

    mix = ctx.createGain()
    mix.connect(ctx.destination)
    reverb = createRoomReverb(ctx, mix, audio.rest, audio.rest.wet)
    return ctx
  }

  const tune = (room: RoomTone): void => {
    if (ctx && reverb)
      reverb.tune(room, ctx.currentTime, audio.retuneMs / 3000)
  }

  return {
    lane (from) {
      const bus = open()
      if (!bus || !mix || !reverb || typeof from.createMediaStreamDestination !== 'function' || typeof bus.createMediaStreamSource !== 'function')
        return null

      const input = from.createMediaStreamDestination()
      const gain  = bus.createGain()
      const now   = bus.currentTime
      gain.gain.setValueAtTime(0, now)
      gain.gain.setValueCurveAtTime(FADE_IN, now, audio.crossfadeMs / 1000)
      bus.createMediaStreamSource(input.stream).connect(gain)
      gain.connect(mix)
      gain.connect(reverb.wet)
      if (bus.state === 'suspended')
        void bus.resume()

      if (seamed) {
        seamed = false
        tune(audio.rest)
      }

      const live: Live = { gain, retired: false }
      lanes.add(live)
      return {
        input,
        retire (done) {
          live.retired = true

          const at    = bus.currentTime
          const level = gain.gain.value
          gain.gain.cancelScheduledValues(at)
          gain.gain.setValueAtTime(level, at)
          gain.gain.setValueCurveAtTime(FADE_OUT.map(v => v * level), at, audio.crossfadeMs / 1000)

          const timer = setTimeout(() => {
            timers.delete(timer)
            lanes.delete(live)
            gain.disconnect()
            done()
          }, audio.crossfadeMs)
          timers.add(timer)
        },
      }
    },

    seam (shape, ms) {
      if (!ctx)
        return

      const at = ctx.currentTime
      for (const { gain, retired } of lanes)
        if (!retired) {
          gain.gain.cancelScheduledValues(at)
          gain.gain.setValueAtTime(gain.gain.value, at)
          gain.gain.linearRampToValueAtTime(audio.seamLevel, at + ms / 1000)
        }
      seamed = true
      tune(audio.rooms[shape])
    },

    dispose () {
      for (const t of timers)
        clearTimeout(t)
      timers.clear()
      lanes.clear()
      void ctx?.close()
      ctx    = null
      mix    = null
      reverb = null
    },
  }
}

/** Put a bus in front of every soundtrack built from now on, or take it away with null. */
export function installBroadcastBus (bus: BroadcastBus | null): void {
  installed = bus
}

/** The bus a soundtrack is being built into, if the broadcast is on. */
export function activeBroadcastBus (): BroadcastBus | null {
  return installed
}
