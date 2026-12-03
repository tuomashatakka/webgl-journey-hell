// The broadcast's audio bus, as the graph it builds: a fake AudioContext (one
// for the bus, one for each programme) records every node, connection and
// parameter schedule, and the bus is held to the crossfade and the reverb
// retune it promises. The journeys' own graphs are gated by journeys/audio.test.

import { afterEach, describe, expect, test } from 'bun:test'
import { CONFIG } from '𑁦/config/config'
import { createBroadcastBus, installBroadcastBus } from './broadcastBus'
import { JourneyAudio } from './engine'


const { audio } = CONFIG.broadcast

const PARAM_METHODS = [ 'setValueAtTime', 'linearRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues' ]

const timers = []

const realWindow = globalThis.window
const realSet    = globalThis.setTimeout
const realClear  = globalThis.clearTimeout

/** A soundtrack with nothing in it: only the skeleton's master gain. */
class Bare extends JourneyAudio {
  name = 'bare'
  build () {}
}

/** A recording fake: nodes log their connections and params their schedules, on one shared clock. */
function world () {
  const log   = []
  const clock = { now: 0 }
  let ids     = 0

  const param = id => {
    const p = { value: 1 }
    for (const method of PARAM_METHODS)
      p[method] = (...args) => {
        log.push({ at: clock.now, op: `${id}.${method}`, args })
      }
    return p
  }

  const node = (ctxId, kind) => {
    const id = `${ctxId}:${kind}#${ids++}`
    return {
      id,
      kind,
      gain:      param(`${id}.gain`),
      delayTime: param(`${id}.delayTime`),
      frequency: param(`${id}.frequency`),
      Q:         param(`${id}.Q`),
      stream:    { of: id },
      connect (dst) {
        log.push({ at: clock.now, op: 'connect', from: id, to: dst.id })
        return dst
      },
      disconnect () {
        log.push({ at: clock.now, op: 'disconnect', from: id })
      },
    }
  }

  const context = name => {
    const state = { value: 'suspended' }
    return {
      name,
      get currentTime () {
        return clock.now
      },
      get state () {
        return state.value
      },
      destination:                  { id: `${name}:destination` },
      createGain:                   () => node(name, 'Gain'),
      createDelay:                  () => node(name, 'Delay'),
      createBiquadFilter:           () => node(name, 'Biquad'),
      createMediaStreamDestination: () => node(name, 'StreamOut'),
      createMediaStreamSource:      () => node(name, 'StreamIn'),
      createBuffer:                 () => ({ getChannelData: () => new Float32Array(8) }),
      createBufferSource:           () => node(name, 'Source'),
      resume () {
        state.value = 'running'
        return Promise.resolve()
      },
      close () {
        log.push({ at: clock.now, op: 'close', ctx: name })
        state.value = 'closed'
        return Promise.resolve()
      },
    }
  }
  return { log, clock, context }
}

function install (w) {
  let made          = 0
  globalThis.window = { AudioContext: function Ctx () {
    return w.context(`ctx${made++}`)
  } }
  globalThis.setTimeout = (fn, ms) => {
    timers.push({ fn, due: w.clock.now * 1000 + ms })
    return timers.length
  }
  globalThis.clearTimeout = () => {}
}

/** Advance the shared clock, firing the timers that fall due. */
function advance (w, seconds) {
  w.clock.now += seconds
  for (const t of timers.splice(0))
    if (t.due <= w.clock.now * 1000)
      t.fn()
    else
      timers.push(t)
}

const tuned = (w, room) => w.log.find(e => e.op.endsWith('delayTime.setTargetAtTime') && e.args[0] === room.time)

afterEach(() => {
  installBroadcastBus(null)
  globalThis.window       = realWindow
  globalThis.setTimeout   = realSet
  globalThis.clearTimeout = realClear
  timers.length           = 0
})

describe('the broadcast bus', () => {
  test('a programme goes into a lane of the bus, not the speakers', () => {
    const w = world()
    install(w)
    installBroadcastBus(createBroadcastBus())

    new Bare().toggleMute()

    // ctx0 is the programme's (made first), ctx1 the bus's: the master feeds the stream out, the bus carries it in.
    const connects = w.log.filter(e => e.op === 'connect')
    expect(connects.find(e => e.from.startsWith('ctx0:Gain')).to).toMatch(/^ctx0:StreamOut/)
    expect(connects.some(e => e.to === 'ctx1:destination')).toBe(true)
    expect(connects.some(e => e.to === 'ctx0:destination')).toBe(false)
  })

  test('a seam retunes the shared reverb to the cue shape and thins the programme', () => {
    const w = world()
    install(w)

    const bus = createBroadcastBus()
    installBroadcastBus(bus)
    new Bare().toggleMute()
    w.log.length = 0

    advance(w, 5)
    bus.seam('water', 1800)

    expect(tuned(w, audio.rooms.water)).toBeDefined()

    const thin = w.log.find(e => e.op.endsWith('gain.linearRampToValueAtTime'))
    expect(thin.args).toEqual([ audio.seamLevel, 5 + 1.8 ])
  })

  test('the outgoing lane fades over the crossfade as the incoming one comes up, and the reverb returns to rest', () => {
    const w = world()
    install(w)

    const bus = createBroadcastBus()
    installBroadcastBus(bus)

    const out = new Bare()
    out.toggleMute()
    advance(w, 10)
    bus.seam('doorway', 1300)
    advance(w, 1.3)
    w.log.length = 0

    // The swap: the old page comes down, the new one's sound is built.
    out.destroy()
    new Bare().toggleMute()

    const curves = w.log.filter(e => e.op.endsWith('gain.setValueCurveAtTime'))
    expect(curves.length).toBe(2)
    for (const c of curves)
      expect(c.args[2]).toBe(audio.crossfadeMs / 1000)

    // One falls, one rises from silence; both start together.
    const [ down, up ] = curves
    expect(down.args[1]).toBe(up.args[1])
    expect(up.args[0][0]).toBe(0)
    expect(up.args[0].at(-1)).toBeCloseTo(1, 6)
    expect(down.args[0].at(-1)).toBeCloseTo(0, 6)

    // The reverb is back at rest for the next programme.
    expect(tuned(w, audio.rest)).toBeDefined()

    // The outgoing context closes only once its fade is done.
    expect(w.log.some(e => e.op === 'close')).toBe(false)
    advance(w, audio.crossfadeMs / 1000 + 0.01)
    expect(w.log.filter(e => e.op === 'close').map(e => e.ctx)).toEqual([ 'ctx0' ])
  })

  test('without a bus a soundtrack goes to its own speakers and closes at once', () => {
    const w = world()
    install(w)

    const a = new Bare()
    a.toggleMute()
    expect(w.log.some(e => e.op === 'connect' && e.to === 'ctx0:destination')).toBe(true)
    a.destroy()
    expect(w.log.some(e => e.op === 'close')).toBe(true)
  })
})
