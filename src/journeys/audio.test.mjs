// The audio gate: what every journey's soundtrack does, recorded and compared.
//
// Nobody can listen in the container, so the sound is checked as the graph it
// builds. A fake AudioContext records every node created, every connection,
// every parameter set and ramp (with its time and value), every start and stop,
// every buffer, and every timer scheduled, fired or cleared, against a virtual
// clock. Each journey's audio is driven through one fixed script: created,
// unmuted, fed the uniforms its own simulation produces at 30 fps for 60 s of
// journey time, paused, muted and unmuted again, then destroyed. The log is
// committed in `baselines/audio/<slug>.log.gz`, and a refactor is held to it.
//
// Regenerate the logs only when the sound is meant to change:
//   AUDIO_GATE_UPDATE=1 bun test src/journeys/audio.test.mjs
//
// Numbers are logged to nine significant digits (`SIG`), and each frame's
// uniforms are digested on a coarser grid (`DIGEST_FLOOR`), so a last-bit
// difference in libm or the JIT does not fail the gate while any audible change
// still does.
//
// Creation order is part of the log. A refactor may move a creation call only
// where the order cannot change the graph (no shared random draw, no timer, no
// parameter, no buffer fill between the two); `docs/architecture.md` says so
// where it does.

import { describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { buildFrame } from '𑁦/journey/frame'
import { createRun } from '𑁦/journey/run'
import { qualityForTier } from '𑁦/quality/tiers'
import { JOURNEYS } from './catalog'
import { loadJourney } from './load'


const HERE   = path.dirname(fileURLToPath(import.meta.url))
const LOGS   = path.join(HERE, '..', '..', 'baselines', 'audio')
const UPDATE = process.env.AUDIO_GATE_UPDATE === '1'

const FPS     = 30
const SECONDS = 60
const FRAMES  = FPS * SECONDS
const DT      = 1 / FPS

/**
 * Significant digits a recorded number keeps. Transcendental maths (sin, exp,
 * pow, atan2...) may differ in the last bit between CPUs and JS engines, so a
 * log written at full precision would fail on a runner it was not recorded on.
 * Nine digits sit far above that (about 1 ulp) and far below any audible change.
 */
const SIG = 9

/**
 * The finest grid each frame's uniforms are digested on: six significant digits
 * of each value, but never finer than DIGEST_FLOOR. Coarser than `SIG`, because
 * a frame holds far more numbers than the log does and a last-bit difference that
 * crosses a rounding boundary changes the digest. The floor matters: a near-zero
 * component of a rotation is a cancellation, so its last-bit error is large
 * relative to itself and relative rounding alone flips it.
 */
const DIGEST_FLOOR = 1e-6

/** The journey time at which each script step happens, in seconds. */
const SCRIPT = [
  [ 0, 'toggle' ],
  [ 8, 'pause' ],
  [ 10, 'resume' ],
  [ 18, 'toggle' ],
  [ 26, 'toggle' ],
  [ 34, 'toggle' ],
  [ 36, 'pause' ],
  [ 40, 'resume' ],
  [ 44, 'toggle' ],
  [ 50, 'toggle' ],
  [ 57, 'toggle' ],
  [ 58, 'destroy' ],
]

/** AudioParam names the fake gives a parameter object; anything else is a plain property. */
const PARAMS = new Set([ 'gain', 'frequency', 'Q', 'detune', 'delayTime', 'playbackRate', 'pan', 'threshold', 'knee', 'ratio', 'attack', 'release' ])

/** The inputs a frame takes from outside the journey, the same as a shell's pinned frame at tier 2. */
const INPUTS = { pointer: { x: 0.5, y: 0.5 }, heavy: 1, lod: 1, quality: qualityForTier(2), checkerboard: false, pinned: true }

// ---- the recorder -----------------------------------------------------------

const DEFINITIONS = await Promise.all(JOURNEYS.map(async meta => [ meta.slug, await loadJourney(meta.slug) ]))
const WITH_AUDIO  = DEFINITIONS.filter(([ , def ]) => def?.createAudio)

const rec = { lines: [], ids: 0, clock: 0, timers: [], timerSeq: 0 }

const emit = line => rec.lines.push(`@${round(rec.clock)} ${line}`)

/** A number as the log writes it: rounded to SIG digits, canonical text, -0 read as 0. */
const round = v => {
  const r = Number(v.toPrecision(SIG))
  return String(r === 0 ? 0 : r)
}

/** A number, string or node as the log writes it. */
const fmt = v => {
  if (v === null || v === undefined)
    return String(v)
  if (typeof v === 'object')
    return v.__id ?? JSON.stringify(v)
  if (typeof v === 'number')
    return round(v)
  return String(v)
}

/** JSON replacer that puts every number on the digest grid, so the digest is portable too. */
const roundNumbers = (_, v) => {
  if (typeof v !== 'number' || v === 0 || !Number.isFinite(v))
    return v

  // The decade's grid (six digits), built from an exact decimal string so it is the same on every machine.
  const decade = Math.floor(Math.log10(Math.abs(v)))
  const q      = Math.max(DIGEST_FLOOR, Number(`1e${decade - 5}`))
  return Math.round(v / q) * q
}

/** A sum over a buffer's samples: the noise a buffer holds is part of the sound. */
const bufferSum = buffer => {
  let sum = 0
  for (const x of buffer.data)
    sum += x
  return sum
}

function fakeParam (id) {
  let value = 1
  return {
    __id: id,
    get value () {
      return value
    },
    set value (v) {
      value = v
      emit(`${id}.value = ${fmt(v)}`)
    },
    setValueAtTime (v, t) {
      emit(`${id}.setValueAtTime(${fmt(v)}, ${fmt(t)})`)
    },
    setTargetAtTime (v, t, tau) {
      emit(`${id}.setTargetAtTime(${fmt(v)}, ${fmt(t)}, ${fmt(tau)})`)
    },
    linearRampToValueAtTime (v, t) {
      emit(`${id}.linearRampToValueAtTime(${fmt(v)}, ${fmt(t)})`)
    },
    exponentialRampToValueAtTime (v, t) {
      emit(`${id}.exponentialRampToValueAtTime(${fmt(v)}, ${fmt(t)})`)
    },
    cancelScheduledValues (t) {
      emit(`${id}.cancelScheduledValues(${fmt(t)})`)
    },
  }
}

function fakeNode (kind) {
  const id     = `${kind}#${rec.ids++}`
  const params = new Map()

  const methods = {
    connect (dst) {
      emit(`connect ${id} -> ${fmt(dst)}`)
      return dst
    },
    disconnect (...args) {
      emit(`disconnect ${id} ${args.map(fmt).join(' ')}`)
    },
    start (...args) {
      emit(`start ${id} ${args.map(fmt).join(' ')}`)
    },
    stop (...args) {
      emit(`stop ${id} ${args.map(fmt).join(' ')}`)
    },
  }

  return new Proxy({}, {
    get (_, key) {
      if (key === '__id')
        return id
      if (key in methods)
        return methods[key]
      if (PARAMS.has(key)) {
        if (!params.has(key))
          params.set(key, fakeParam(`${id}.${key}`))
        return params.get(key)
      }
      return undefined
    },
    set (_, key, value) {
      if (key === 'buffer')
        emit(`set ${id}.buffer = ${fmt(value)} sum=${round(bufferSum(value))}`)
      else
        emit(`set ${id}.${String(key)} = ${fmt(value)}`)
      return true
    },
  })
}

function fakeBuffer (channels, length, sampleRate) {
  const id   = `Buffer#${rec.ids++}`
  const data = new Float32Array(length)
  emit(`createBuffer ${id} ch=${channels} len=${length} sr=${fmt(sampleRate)}`)
  return {
    __id: id,
    data,
    getChannelData () {
      return data
    },
  }
}

function fakeContext () {
  let state = 'suspended'
  const ctx = {
    __id:       'Context#0',
    sampleRate: 48000,
    get currentTime () {
      return rec.clock / 1000
    },
    get state () {
      return state
    },
    destination:              fakeNode('Destination'),
    createGain:               () => fakeNode('Gain'),
    createBiquadFilter:       () => fakeNode('Biquad'),
    createOscillator:         () => fakeNode('Osc'),
    createBufferSource:       () => fakeNode('Source'),
    createDelay:              () => fakeNode('Delay'),
    createDynamicsCompressor: () => fakeNode('Compressor'),
    createStereoPanner:       () => fakeNode('Panner'),
    createBuffer:             (channels, length, sampleRate) => fakeBuffer(channels, length, sampleRate),
    resume () {
      emit('resume')
      state = 'running'
      return Promise.resolve()
    },
    suspend () {
      emit('suspend')
      state = 'suspended'
      return Promise.resolve()
    },
    close () {
      emit('close')
      state = 'closed'
      return Promise.resolve()
    },
  }
  return ctx
}

function fakeSetTimeout (fn, ms = 0) {
  const id  = ++rec.timerSeq
  const due = rec.clock + Number(ms)
  rec.timers.push({ id, due, fn })
  emit(`timer+ #${id} ms=${round(Number(ms))} due=${round(due)}`)
  return id
}

function fakeClearTimeout (id) {
  const at = rec.timers.findIndex(t => t.id === id)
  if (at >= 0) {
    rec.timers.splice(at, 1)
    emit(`timer- #${id}`)
  }
}

/** Fire every timer due by `ms`, in due order then creation order, at its own due time. */
function advance (ms) {
  for (;;) {
    let next = null
    for (const t of rec.timers)
      if (t.due <= ms && (next === null || t.due < next.due || t.due === next.due && t.id < next.id))
        next = t
    if (next === null)
      break
    rec.timers.splice(rec.timers.indexOf(next), 1)
    rec.clock = next.due
    emit(`fire #${next.id}`)
    next.fn()
  }
  rec.clock = ms
}

/** A seeded generator for Math.random: the same draws on every run, in the same order. */
function seeded (seed) {
  let s = seed >>> 0
  return () => {
    s = s + 0x6d2b79f5 >>> 0

    let t = s
    t = Math.imul(t ^ t >>> 15, t | 1)
    t ^= t + Math.imul(t ^ t >>> 7, t | 61)
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

const digest = custom => createHash('sha1').update(JSON.stringify(custom, roundNumbers))
  .digest('hex')
  .slice(0, 10)

/** Drive one journey's audio through the script and return its log. */
async function record (definition) {
  rec.lines    = []
  rec.ids      = 0
  rec.clock    = 0
  rec.timers   = []
  rec.timerSeq = 0

  const realRandom = Math.random
  const realSet    = globalThis.setTimeout
  const realClear  = globalThis.clearTimeout
  const hadWindow  = 'window' in globalThis
  const realWindow = globalThis.window

  Math.random             = seeded(20261130)
  globalThis.setTimeout   = fakeSetTimeout
  globalThis.clearTimeout = fakeClearTimeout
  globalThis.window       = { AudioContext: function FakeAudioContext () {
    return fakeContext()
  } }

  try {
    const run   = createRun(definition)
    const audio = definition.createAudio()
    let step  = 0
    let ended = false

    for (let frame = 0; frame < FRAMES && !ended; frame++) {
      const t = frame * DT
      advance(t * 1000)

      while (step < SCRIPT.length && SCRIPT[step][0] <= t + 1e-9) {
        const action = SCRIPT[step++][1]
        emit(`script ${action}`)
        if (action === 'toggle')
          audio.toggleMute()
        else if (action === 'pause')
          audio.setPaused?.(true)
        else if (action === 'resume')
          audio.setPaused?.(false)
        else if (action === 'destroy') {
          audio.destroy()
          ended = true
        }
      }
      if (ended)
        break

      run.step(DT, t)

      const built = buildFrame(run, t, INPUTS)
      emit(`update t=${t.toFixed(4)} u=${digest(built.custom)}`)
      audio.update?.(t, built.state)
    }
    advance(SECONDS * 1000)
    return rec.lines.join('\n') + '\n'
  }
  finally {
    Math.random             = realRandom
    globalThis.setTimeout   = realSet
    globalThis.clearTimeout = realClear
    if (hadWindow)
      globalThis.window = realWindow
    else
      delete globalThis.window
  }
}

// ---- the gate ---------------------------------------------------------------

describe('journey audio, gated as a recorded graph', () => {
  test('every audio journey is in the gate', () => {
    expect(WITH_AUDIO.map(([ slug ]) => slug).sort()).toEqual([
      'hollow-orchard',
      'liminal',
      'loop-line',
      'natatorium',
      'scenic-route',
      'stairwell',
      'stillwater-service',
      'switchback',
      'veilbreak',
    ])
  })

  for (const [ slug, definition ] of WITH_AUDIO)
    test(`${slug} sounds the same graph`, async () => {
      const log  = await record(definition)
      const file = path.join(LOGS, `${slug}.log.gz`)

      if (UPDATE) {
        mkdirSync(LOGS, { recursive: true })
        writeFileSync(file, gzipSync(log))
        return
      }
      expect(existsSync(file)).toBe(true)

      const expected = gunzipSync(readFileSync(file)).toString('utf8')
      expect(log.length).toBe(expected.length)
      expect(log === expected).toBe(true)
    })
})
