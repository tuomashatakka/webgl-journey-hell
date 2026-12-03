import { describe, expect, test } from 'bun:test'
import { createGovernor } from './governor'


/** Frames of `dt` seconds for `seconds` of them; true if the scale moved at any. */
const feed = (g, dt, seconds) => {
  let changed = false
  for (let i = 0, n = Math.round(seconds / dt); i < n; i++)
    changed = g.sample(dt) || changed
  return changed
}

/** Frames of `dt` until the scale moves: the seconds that took, or Infinity past `limit`. */
const until = (g, dt, limit = 10) => {
  let t = 0
  while (t < limit) {
    t += dt
    if (g.sample(dt))
      return t
  }
  return Infinity
}

/**
 * A GPU whose frame costs `ms` at scale 1 and scales with the pixels, on a
 * display that shows at multiples of `vsync`: the frame time the governor
 * sees at its current scale. Returns how often the scale moved after `settleBy`.
 */
function drive (g, { ms, vsync = 1 / 60, seconds = 60, settleBy = 10 }) {
  let t    = 0
  let late = 0
  const trace = []
  while (t < seconds) {
    const cost = ms / 1000 * g.scale * g.scale
    const dt   = Math.max(vsync, Math.ceil(cost / vsync - 1e-9) * vsync)
    t += dt
    if (g.sample(dt)) {
      trace.push([ t, g.scale ])
      if (t > settleBy)
        late++
    }
  }
  return { late, trace, dt: Math.max(vsync, Math.ceil(ms / 1000 * g.scale * g.scale / vsync - 1e-9) * vsync) }
}

describe('resolution governor', () => {
  test('steps the scale down when frames run over budget', () => {
    const g = createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 60 })
    expect(feed(g, 1 / 30, 1)).toBe(true)
    expect(g.scale).toBeLessThan(1)
    expect(g.scale).toBeGreaterThanOrEqual(0.3)
  })

  test('holds steady at the budget, then probes up, and reverts a probe that fails', () => {
    const g = createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 60 })
    for (let i = 0; i < 600 && g.scale <= 1; i++)
      g.sample(1 / 60)
    expect(g.scale).toBeGreaterThan(1)

    // A probe that is far over goes back at once, not by a step down from it.
    expect(until(g, 1 / 30)).toBeLessThanOrEqual(0.5)
    expect(g.scale).toBeCloseTo(1, 5)
  })

  test('never leaves its bounds', () => {
    const g = createGovernor({ min: 0.4, max: 0.8, start: 0.6, targetFps: 60 })
    feed(g, 1 / 5, 30)
    expect(g.scale).toBeGreaterThanOrEqual(0.4)
    feed(g, 1 / 120, 120)
    expect(g.scale).toBeLessThanOrEqual(0.8)
  })

  test('ignores a hidden tab or a breakpoint', () => {
    const g = createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 60 })
    expect(feed(g, 2, 20)).toBe(false)
    expect(g.scale).toBe(1)
  })

  test('below the scale floor, lowers lod instead, and climbs back before the scale', () => {
    const g = createGovernor({ min: 0.4, max: 0.8, start: 0.4, targetFps: 60 })
    expect(g.lod).toBe(1)
    feed(g, 1 / 20, 1)
    expect(g.scale).toBeCloseTo(0.4, 5)
    expect(g.lod).toBeLessThan(1)
    feed(g, 1 / 5, 10)
    expect(g.lod).toBe(0)

    feed(g, 1 / 120, 120)
    expect(g.lod).toBe(1)
    expect(g.scale).toBeGreaterThan(0.4)
  })

  test('with a checkerboard, takes that rung first below the floor, and gives it back after lod and before the scale', () => {
    const g = createGovernor({ min: 0.4, max: 0.8, start: 0.4, targetFps: 60, checkerboard: true })
    expect(g.checker).toBe(false)
    feed(g, 1 / 20, 0.4)
    expect(g.checker).toBe(true)
    expect(g.lod).toBe(1)
    feed(g, 1 / 20, 0.7)
    expect(g.lod).toBeLessThan(1)

    // Back up: lod to the top, then the checkerboard, with the scale still at the floor, then the scale.
    for (let i = 0; i < 120 * 120 && g.lod < 1; i++)
      g.sample(1 / 120)
    expect(g.checker).toBe(true)
    for (let i = 0; i < 120 * 120 && g.checker; i++)
      g.sample(1 / 120)
    expect(g.scale).toBeCloseTo(0.4, 5)
    feed(g, 1 / 120, 120)
    expect(g.scale).toBeGreaterThan(0.4)
  })

  test('a checkerboard probe that costs too much goes back on', () => {
    const g = createGovernor({ min: 0.4, max: 0.8, start: 0.4, targetFps: 60, checkerboard: true })
    feed(g, 1 / 20, 0.4)
    expect(g.checker).toBe(true)
    for (let i = 0; i < 120 * 60 && g.checker; i++)
      g.sample(1 / 70)
    expect(g.checker).toBe(false)
    feed(g, 1 / 20, 1)
    expect(g.checker).toBe(true)
  })

  test('without one, the checkerboard never engages', () => {
    const g = createGovernor({ min: 0.4, max: 0.8, start: 0.4, targetFps: 60 })
    feed(g, 1 / 20, 3)
    expect(g.checker).toBe(false)
  })
})

describe('governor timing', () => {
  test('far over budget, it steps within half a second, and steps hard', () => {
    const g = createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 60 })
    const t = until(g, 1 / 15)
    expect(t).toBeLessThanOrEqual(0.5)
    expect(g.scale).toBeLessThanOrEqual(0.6)
  })

  test('a little over budget, it takes a whole window and steps gently', () => {
    const g = createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 60 })
    const t = until(g, 1.3 / 60)
    expect(t).toBeGreaterThanOrEqual(0.5)
    expect(t).toBeLessThanOrEqual(0.7)
    expect(g.scale).toBeGreaterThanOrEqual(0.7)
  })

  test('the time it takes does not depend on the frame rate', () => {
    const slow = until(createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 30 }), 1.3 / 30)
    const fast = until(createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 144 }), 1.3 / 144)
    expect(Math.abs(slow - fast)).toBeLessThan(0.1)
  })

  test('between the hold and the over-budget thresholds, nothing is done', () => {
    const g = createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 60 })
    expect(feed(g, 1.12 / 60, 60)).toBe(false)
    expect(g.scale).toBe(1)
  })

  test('one hitch in a window moves nothing', () => {
    const g = createGovernor({ min: 0.3, max: 1, start: 1, targetFps: 60 })
    for (let i = 0; i < 20; i++) {
      for (let k = 0; k < 40; k++)
        expect(g.sample(1 / 60)).toBe(false)
      expect(g.sample(0.2)).toBe(false)
    }
    expect(g.scale).toBe(1)
  })

  test('the frames still in flight after a move are not counted', () => {
    const g = createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 60 })
    expect(until(g, 1 / 15)).toBeLessThan(Infinity)

    // Two frames at the old price, then the new one: the move is not judged by them.
    const scale = g.scale
    g.sample(1 / 15)
    g.sample(1 / 15)
    feed(g, 1 / 120, 0.3)
    expect(g.scale).toBeLessThanOrEqual(scale)
  })

  test('a GPU a quarter too slow settles without oscillating', () => {
    const g                   = createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 60 })
    const { late, trace, dt } = drive(g, { ms: 25 })
    expect(late).toBeLessThanOrEqual(8)
    expect(g.scale).toBeGreaterThan(0.6)
    expect(g.scale).toBeLessThan(0.95)
    expect(dt).toBeLessThanOrEqual(1 / 60 + 1e-9)
    expect(trace.length).toBeGreaterThan(0)
  })

  test('a GPU exactly at its limit stops probing more and more rarely', () => {
    const g = createGovernor({ min: 0.3, max: 1.5, start: 0.8, targetFps: 60 })

    // 16.7 ms at scale 0.816: a probe to 0.85 misses a vsync, and goes back.
    const { trace } = drive(g, { ms: 25, seconds: 120, settleBy: 0 })
    const gaps      = trace.slice(1).map(([ t ], i) => t - trace[i][0])
    const late      = trace.filter(([ t ]) => t > 60).length
    expect(late).toBeLessThanOrEqual(8)

    // Each probe waits twice as long as the last, up to a ceiling: the gaps open out.
    expect(gaps.length).toBeGreaterThan(2)
    expect(Math.max(...gaps.slice(-4))).toBeGreaterThan(Math.min(...gaps.slice(0, 4)) * 2)
  })

  test('a GPU with headroom climbs to the maximum, and stays', () => {
    const g        = createGovernor({ min: 0.3, max: 1.2, start: 0.6, targetFps: 60 })
    const { late } = drive(g, { ms: 6, seconds: 60, settleBy: 30 })
    expect(g.scale).toBeCloseTo(1.2, 5)
    expect(late).toBe(0)
  })

  test('a fast GPU that starts low reaches its limit in seconds', () => {
    const g = createGovernor({ min: 0.5, max: 1.5, start: 0.8 * 1.5, targetFps: 60 })
    let t = 0
    while (t < 30 && g.scale < 1.5) {
      t += 1 / 60
      g.sample(1 / 60)
    }
    expect(g.scale).toBeCloseTo(1.5, 5)
    expect(t).toBeLessThan(10)
  })

  test('retargeting measures afresh', () => {
    const g = createGovernor({ min: 0.3, max: 1.5, start: 1, targetFps: 60 })
    g.setTarget(30)

    // At 30 fps the frames hold the budget: nothing goes down (and it may probe up).
    feed(g, 1 / 30, 3)
    expect(g.scale).toBeGreaterThanOrEqual(1)
  })
})
