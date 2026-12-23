// The attendant (𐕣/glsl/attendant) for a rasterized journey: his outline on one
// quad, standing on the ground and turned to the eye, against the scene's depth.

import { program } from '𐕣/glsl/program'
import { chunk } from '𐕣/glsl/chunk'
import { ATTENDANT_TORN } from '𐕣/glsl/attendant'
import { POST_ENCODE } from '𐕣/glsl/post'
import { createProgramSet } from './program'
import { createFullscreenQuad } from './quad'


const TICKS_PER_SECOND = 12

const attendantVert = `#version 300 es
layout(location = 0) in vec2 position;
uniform mat4 uViewProj;
uniform vec3 uEye;
uniform vec3 uAt;
out vec2 vFigure;
void main () {
  vec2 n  = normalize(uEye.xz - uAt.xz + vec2(1e-4, 0.0));
  vFigure = vec2(position.x * 1.1, 0.96 + position.y * 1.0);
  gl_Position = uViewProj * vec4(uAt + vec3(-n.y * vFigure.x, vFigure.y, n.x * vFigure.x), 1.0);
}
`

const attendantFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    ATTENDANT_TORN,
    POST_ENCODE,
    chunk('figure/attendant quad', /* glsl */`in vec2 vFigure;
uniform vec4  uAir;
uniform float uTear;
uniform float uTick;
uniform float uEncode;
out vec4 fragColor;
void main () {
  float d  = sdAttendantTorn(vFigure, uTear, uTick);
  float aa = max(length(vec2(dFdx(vFigure.x), dFdy(vFigure.y))), 1e-4);
  vec3  c  = mix(vec3(0.003, 0.003, 0.004), uAir.rgb, uAir.a);
  fragColor = vec4(uEncode > 0.5 ? postEncode(c) : c, 1.0 - smoothstep(-aa, aa, d));
}
`),
  ],
})

/** One sighting: where his feet are, what the air does to him, and how far the picture has lost him. */
export interface Standing {
  at: readonly [number, number, number];

  /** The air's colour, and how much of him it has taken (0..1). */
  air:  readonly number[];
  haze: number;

  /** 0 whole, 1 gone. */
  tear: number;
}

export interface AttendantQuad {

  /**
   * Draw him into the bound target. He tests depth and writes none. Leaves
   * culling and blending off and depth writes on.
   */
  draw(view: { viewProj: Float32Array, eye: readonly number[], time: number, encoded: boolean }, who: Standing): void;
  dispose(): void;
}

export function createAttendant (gl: WebGL2RenderingContext): AttendantQuad | null {
  const programs = createProgramSet(gl, { figure: [ attendantVert, attendantFrag, 'attendant' ]})
  if (!programs)
    return null

  const { figure } = programs
  const quad       = createFullscreenQuad(gl)

  return {
    draw ({ viewProj, eye, time, encoded }, { at, air, haze, tear }) {
      figure.use()
      figure.uniformMatrix4fv('uViewProj', viewProj)
      figure.uniform3f('uEye', eye[0], eye[1], eye[2])
      figure.uniform3f('uAt', at[0], at[1], at[2])
      figure.uniform4f('uAir', air[0], air[1], air[2], haze)
      figure.uniform1f('uTear', tear)
      figure.uniform1f('uTick', Math.floor(time * TICKS_PER_SECOND) % 997)
      figure.uniform1f('uEncode', encoded ? 1 : 0)
      gl.enable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
      gl.depthMask(false)
      quad.draw()
      gl.depthMask(true)
      gl.disable(gl.BLEND)
    },
    dispose () {
      quad.dispose()
      figure.dispose()
    },
  }
}
