import { describe, expect, test } from 'bun:test'
import { audio, float, uniformBlock, vec3, vec4 } from './uniforms'


describe('a uniform block', () => {
  const block = uniformBlock({ uZ: float(), uSeam: audio(float()), uCam: vec4(), uSec: vec4(3), uCol: vec3() })

  test('declares what a shader needs, in schema order, and leaves the audio-only keys out', () => {
    expect(block.glsl).toBe([ 'uniform float uZ;', 'uniform vec4 uCam;', 'uniform vec4 uSec[3];', 'uniform vec3 uCol;' ].join('\n'))
  })

  test('creates zeroed values in schema order, of the width declared', () => {
    const u = block.create()
    expect(Object.keys(u)).toEqual([ 'uZ', 'uSeam', 'uCam', 'uSec', 'uCol' ])
    expect(u.uZ).toBe(0)
    expect(u.uCam).toEqual([ 0, 0, 0, 0 ])
    expect(u.uSec).toHaveLength(12)
    expect(u.uCol).toHaveLength(3)
  })
})
