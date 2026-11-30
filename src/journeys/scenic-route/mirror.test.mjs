import { describe, expect, test } from 'bun:test'
import { mirrorDue } from './scene/shared'


describe('the rear view on a cutting tier', () => {
  test('a live frame draws it every third frame', () => {
    const drawn = Array.from({ length: 9 }, (_, t) => mirrorDue(t, 3, false))
    expect(drawn).toEqual([ true, false, false, true, false, false, true, false, false ])
  })

  test('every frame when the tier does not cut it', () => {
    expect(Array.from({ length: 4 }, (_, t) => mirrorDue(t, 1, false))).toEqual([ true, true, true, true ])
  })

  test('a pinned frame always draws it, whatever the tier', () => {
    expect(Array.from({ length: 6 }, (_, t) => mirrorDue(t, 3, true))).toEqual([ true, true, true, true, true, true ])
  })
})
