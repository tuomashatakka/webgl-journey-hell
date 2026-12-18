import { describe, expect, test } from 'bun:test'
import { seekSimulation } from './seek'
import { createJourneyTransport } from './transport'


// A route with five 10-unit sections to a 50-unit lap, walked at 2 units/s.
const SPEED = 2

function createSim () {
  let z = 0
  return {
    get z () {
      return z
    },
    step (dt) {
      z += SPEED * dt
    },
    snapshot () {
      return { z }
    },
    restore (saved) {
      z = saved.z
    },
    marks () {
      const local = z % 50
      return { loop: Math.floor(z / 50), section: Math.floor(local / 10), sectionCount: 5, progress: local / 50 }
    },
  }
}

function rig (extra = {}) {
  let sim  = createSim()
  let time = 0
  const transport = createJourneyTransport({
    createSimulation: () => createSim(),
    adopt:            (s, t) => {
      sim  = s
      time = t
    },
    current: () => ({ sim, time }),
    advance: dt => {
      time += dt
      sim.step(dt, time)
    },
    ...extra,
  })
  // Live playback, observed every frame the way the shell does it.
  const play = seconds => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      transport.observe(time, sim.marks())
      transport.tick(1 / 60)
      time += 1 / 60
      sim.step(1 / 60, time)
    }
  }
  // A move shuttles over real frames: tick until the tape has settled, and say how it settled.
  const settle = () => {
    for (let i = 0; i < 600; i++) {
      const { mode } = transport.tick(1 / 60)
      if (mode !== 'scrub')
        return mode
    }
    return 'scrub'
  }
  return { transport, play, settle, now: () => ({ time, marks: sim.marks(), z: sim.z }) }
}

describe('journey transport', () => {
  test('next chapter goes to the start of the next section, not a fixed time ahead', () => {
    const r = rig()
    r.play(1)
    r.transport.request('next')
    expect(r.settle()).toBe('flash')

    const { marks, z } = r.now()
    expect(marks.section).toBe(1)
    expect(z).toBeGreaterThanOrEqual(10)
    expect(z).toBeLessThan(10.2)
  })

  test('a move shuttles: the playhead runs there over real frames, the tape spinning, and the clock is held', () => {
    const r = rig()
    r.play(1)
    r.transport.skip(5) // from 1 s to 6 s

    const seen = []
    for (let i = 0; i < 20; i++) {
      expect(r.transport.tick(1 / 60).mode).toBe('scrub')
      seen.push(r.now().time)
    }
    expect(r.transport.isScrubbing()).toBe(true)
    // on the way, and never back
    expect(seen.at(-1)).toBeGreaterThan(1.05)
    expect(seen.at(-1)).toBeLessThan(5.5)
    for (let i = 1; i < seen.length; i++)
      expect(seen[i]).toBeGreaterThanOrEqual(seen[i - 1])
    expect(r.settle()).toBe('flash')
    expect(r.now().time).toBeGreaterThanOrEqual(6)
    expect(r.now().time).toBeLessThan(6.1)
  })

  test('a seek pressed again while one runs carries it on', () => {
    const r = rig()
    r.play(1)
    r.transport.skip(5)
    r.transport.tick(1 / 60)
    r.transport.skip(5)
    r.settle()
    expect(r.now().time).toBeGreaterThanOrEqual(11)
    expect(r.now().time).toBeLessThan(11.1)

    r.transport.skip(-4)
    r.transport.tick(1 / 60)
    r.transport.skip(-4)
    expect(r.settle()).toBe('flash')
    expect(r.now().time).toBeCloseTo(3, 6)
  })

  test('next lap goes to the next lap', () => {
    const r = rig()
    r.play(2)
    r.transport.request('next-lap')
    r.settle()
    expect(r.now().marks.loop).toBe(1)
    expect(r.now().marks.section).toBe(0)
  })

  test('previous chapter restarts the chapter, or goes one further inside the grace', () => {
    const r = rig()
    r.play(13) // z = 26: section 2, 3 s in
    r.transport.request('prev')
    r.settle()
    expect(r.now().z).toBeCloseTo(20, 1)

    r.transport.tick(1)
    r.play(0.5) // just inside section 2 again
    r.transport.request('prev')
    r.settle()
    expect(r.now().marks.section).toBe(1)
    expect(r.now().z).toBeCloseTo(10, 1)
  })

  test('previous lap goes back to where the lap began', () => {
    const r = rig()
    r.play(30) // z = 60: lap 1, 5 s in
    r.transport.request('prev-lap')
    r.settle()
    expect(r.now().marks.loop).toBe(1)
    expect(r.now().z).toBeCloseTo(50, 1)
  })

  test('scrubbing moves the playhead to a fraction of the lap, both ways', () => {
    const r = rig()
    r.play(5) // progress 0.2
    r.transport.scrub(0.7)
    expect(r.transport.tick(1 / 60).mode).toBe('scrub')
    expect(r.now().marks.progress).toBeGreaterThanOrEqual(0.7)
    expect(r.now().marks.progress).toBeLessThan(0.71)

    // Back, through the track recorded on the way out.
    r.transport.scrub(0.4)
    r.transport.tick(1 / 60)
    expect(r.now().marks.progress).toBeCloseTo(0.4, 1)

    r.transport.release()
    expect(r.transport.tick(1 / 60).mode).toBe('play')
    expect(r.now().marks.loop).toBe(0)
  })

  test('a scrub only applies once per frame, the latest position winning', () => {
    const r = rig()
    r.play(1)
    r.transport.scrub(0.9)
    r.transport.scrub(0.3)
    r.transport.tick(1 / 60)
    expect(r.now().marks.progress).toBeCloseTo(0.3, 1)
  })
})

const flush = () => new Promise(resolve => setTimeout(resolve, 0))

/** Tick real frames, letting replays away on the worker land between them, until the tape settles. */
async function settleAway (r, answerPending = () => {}) {
  for (let i = 0; i < 600; i++) {
    const { mode } = r.transport.tick(1 / 60)
    if (mode !== 'scrub')
      return mode
    answerPending()
    await flush()
  }
  return 'scrub'
}

describe('a backward move that is long enough replays on the worker', () => {
  // The worker's replay, here: the same walk from zero, answered as a promise.
  const replayHere = request => {
    const sim = createSim()
    seekSimulation(sim, request.t, request.dt)

    const snapshots = []
    return Promise.resolve({ state: sim.snapshot(), snapshots })
  }

  test('the tape spins while the states land, the clock held, and the move lands where it was going', async () => {
    const requests = []
    const r        = rig({
      replay: request => {
        requests.push(request)
        return replayHere(request)
      },
    })
    r.play(60)
    r.transport.skip(-10)

    expect(r.transport.tick(1 / 60).mode).toBe('scrub')
    expect(requests.length).toBe(1)
    expect(r.transport.isScrubbing()).toBe(true)
    expect(r.now().time).toBeCloseTo(60, 6)

    expect(await settleAway(r)).toBe('flash')
    expect(requests.at(-1).t).toBeCloseTo(50, 6)
    for (let i = 1; i < requests.length; i++)
      expect(requests[i].t).toBeLessThan(requests[i - 1].t)
    expect(r.now().time).toBeCloseTo(50, 6)
    expect(r.now().z).toBeCloseTo(100, 6)
  })

  test('a short move replays here, and the worker is not asked', () => {
    const requests = []
    const r        = rig({
      replay: request => {
        requests.push(request)
        return replayHere(request)
      },
    })
    r.play(3)
    r.transport.skip(-1)
    r.settle()
    expect(requests.length).toBe(0)
    expect(r.now().time).toBeCloseTo(2, 6)
  })
})

describe('a replay that lands after the engine let go of it', () => {
  const waiting = pending => () => {
    for (const d of pending.splice(0))
      d.resolve(answer(d.request.t))
  }

  /** A worker reply the test decides when to send. */
  const deferred = request => {
    let resolve
    const promise = new Promise(done => {
      resolve = done
    })
    return { request, promise, resolve }
  }

  /** What the worker would send for `t`: the walk from zero. */
  const answer = t => {
    const sim = createSim()
    seekSimulation(sim, t, 1 / 60)

    const snapshots = []
    return { state: sim.snapshot(), snapshots }
  }

  test('disposed: the result is dropped, the move with it, and nothing is adopted', async () => {
    const pending = []
    const r       = rig({
      replay: request => {
        const d = deferred(request)
        pending.push(d)
        return d.promise
      },
    })
    r.play(60)
    r.transport.skip(-10)
    r.transport.tick(1 / 60)
    expect(pending.length).toBe(1)

    r.transport.dispose()
    waiting(pending)()
    await flush()
    expect(r.transport.tick(1 / 60).mode).not.toBe('scrub')
    expect(r.now().time).toBeCloseTo(60, 6)
    expect(r.now().z).toBeCloseTo(120, 6)
  })

  test('superseded: a result from before a dispose never lands over a newer move', async () => {
    const pending = []
    const r       = rig({
      replay: request => {
        const d = deferred(request)
        pending.push(d)
        return d.promise
      },
    })
    r.play(60)
    r.transport.skip(-10) // toward 50 s, on the worker
    r.transport.tick(1 / 60)
    r.transport.dispose() // the engine is torn down and attached again

    const stale = pending.splice(0)
    r.transport.skip(-20) // toward 40 s, on the worker, after the dispose
    r.transport.tick(1 / 60)
    expect(pending.length).toBe(1)

    stale[0].resolve(answer(stale[0].request.t))
    await flush()
    expect(r.now().time).toBeCloseTo(60, 6)

    expect(await settleAway(r, waiting(pending))).toBe('flash')
    expect(r.now().time).toBeCloseTo(40, 6)
    expect(r.now().z).toBeCloseTo(80, 6)
  })
})
