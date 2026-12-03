import { describe, expect, test } from 'bun:test'
import { scaleRange } from './tiers'


const device = (over = {}) => ({ mobile: false, dpr: 1, tier: 2, lite: false, software: false, gpu: '', ...over })

describe('render scale range', () => {
  test('a desktop starts below its ceiling and probes up to it', () => {
    for (const dpr of [ 1, 1.5, 2, 3 ])
      for (const tier of [ 1, 2 ]) {
        const r = scaleRange(device({ dpr, tier }))
        expect(r.start).toBeLessThan(r.max)
        expect(r.start).toBeGreaterThanOrEqual(r.min)
      }
  })

  test('a phone starts where it always did, within its ceiling', () => {
    const low = scaleRange(device({ mobile: true, tier: 0, dpr: 3 }))
    expect(low.start).toBe(0.55)
    expect(low.max).toBe(1)

    const r = scaleRange(device({ mobile: true, tier: 1, dpr: 2 }))
    expect(r.start).toBe(0.7)
    expect(r.start).toBeLessThanOrEqual(r.max)
  })

  test('a software rasterizer is held to the lowest tier', () => {
    const r = scaleRange(device({ tier: 0, software: true }))
    expect(r.max).toBeLessThanOrEqual(0.6)
    expect(r.start).toBeLessThanOrEqual(r.max)
  })
})
