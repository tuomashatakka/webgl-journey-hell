// The wearing tape is a pure function of where the night is.

import { describe, expect, test } from 'bun:test'
import { CONFIG } from '𑁦/config/config'
import { tapeLook, tapeWear } from './tape'


const { programmes, tape } = CONFIG.broadcast
const N                    = programmes.length

describe('the wearing tape', () => {
  test('wear is a pure, monotonic function of the programme and the time on air', () => {
    expect(tapeWear(3, N, 100)).toBe(tapeWear(3, N, 100))

    for (let p = 0; p < N; p++) {
      expect(tapeWear(p, N, 120)).toBeGreaterThan(tapeWear(p, N, 60))
      expect(tapeWear(p, N, 1000)).toBeGreaterThanOrEqual(tapeWear(p, N, 240))
    }
    expect(tapeWear(0, N, 0)).toBe(0)
    expect(tapeWear(N - 1, N, tape.programmeSeconds)).toBe(1)
    expect(tapeWear(4, N, 0)).toBeGreaterThanOrEqual(tapeWear(3, N, 1000))
  })

  test('every parameter runs from fresh to worn', () => {
    const fresh = tapeLook(0)
    const worn  = tapeLook(1)
    for (const k of [ 'noise', 'wobble', 'bleed', 'headSwitch', 'dropouts' ]) {
      expect(fresh[k]).toBe(tape[k].fresh)
      expect(worn[k]).toBe(tape[k].worn)
      expect(tapeLook(0.5)[k]).toBeGreaterThanOrEqual(fresh[k])
      expect(tapeLook(0.5)[k]).toBeLessThanOrEqual(worn[k])
    }
  })

  test('the first programme is fresher than the sixth', () => {
    const early = tapeLook(tapeWear(0, N, 120))
    const late  = tapeLook(tapeWear(5, N, 120))
    expect(late.noise).toBeGreaterThan(early.noise)
    expect(late.headSwitch).toBeGreaterThan(early.headSwitch)
  })
})
