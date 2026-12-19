import type { GlProgram } from '𐕣/gl/program'
import type { Mat4 } from '𐕣/math/mat4'
import { DIAL, SPEEDO, TACHO, needleAngle } from '../cockpit'

import type { CockpitRig } from './rig'


interface CockpitArgs {
  viewProj: Mat4;
  camPos:   number[];
  sun:      number[];
  env:      number[];
  fogCol:   number[];
  time:     number;
  shadowOn: number;
  ride:     number[];
  loop:     number[];
  car:      number[];
  fall:     number[];
  carPos:   number[];
  carFwd:   number[];
  carRight: number[];
  carUp:    number[];
  cockpitP: GlProgram;
  bindLit:  (prog: GlProgram, camPos: number[], sun: number[], env: number[], fogCol: number[], time: number, shadowOn: number) => void;
}

/** The cockpit draws over a fresh depth buffer, back faces culled. */
function beginCockpitDepth (gl: WebGL2RenderingContext): void {
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  gl.depthMask(true)
  gl.clear(gl.DEPTH_BUFFER_BIT)
  gl.enable(gl.CULL_FACE)
  gl.cullFace(gl.BACK)
}

/** The dial face on unit 3 and the mirror's render target on unit 4. */
function bindCockpitTextures (gl: WebGL2RenderingContext, program: GlProgram, dialTex: WebGLTexture, mirrorTex: WebGLTexture): void {
  gl.activeTexture(gl.TEXTURE3)
  gl.bindTexture(gl.TEXTURE_2D, dialTex)
  program.uniform1i('uDial', 3)
  gl.activeTexture(gl.TEXTURE4)
  gl.bindTexture(gl.TEXTURE_2D, mirrorTex)
  program.uniform1i('uMirror', 4)
}

/**
 * The cockpit, straight into the scene target after the world, over a fresh
 * depth buffer: where it has drawn, the scene's depth is the cockpit's, and
 * everywhere else it is the far plane, which is how the lens (look.ts) keeps its
 * smear and its drops off the dashboard.
 */
export function cockpitPass (gl: WebGL2RenderingContext, rig: CockpitRig, a: CockpitArgs): void {
  const { viewProj, camPos, sun, env, fogCol, time, shadowOn, ride, loop, car, fall, carPos, carFwd, carRight, carUp, cockpitP, bindLit } = a
  const { carMat, dialTex, mirror, cockpit, cabinMesh, wheelMesh, dialN, speedoPivot, tachoPivot, speedoMesh, tachoMesh }                 = rig

  // The car's frame is the model matrix: columns right, up, forward, position.
  carMat.set([
    carRight[0], carRight[1], carRight[2], 0,
    carUp[0], carUp[1], carUp[2], 0,
    carFwd[0], carFwd[1], carFwd[2], 0,
    carPos[0], carPos[1], carPos[2], 1,
  ])
  beginCockpitDepth(gl)
  cockpitP.use()
  cockpitP.uniformMatrix4fv('uViewProj', viewProj)
  cockpitP.uniformMatrix4fv('uCarMat', carMat)
  bindLit(cockpitP, camPos, sun, env, fogCol, time, shadowOn)
  bindCockpitTextures(gl, cockpitP, dialTex, mirror.tex)
  cockpitP.uniform4f('uMirrorRect', -0.105, 1.378, 0.21, 0.064)
  cockpitP.uniform4f('uDialRect', DIAL.cx, DIAL.cy, DIAL.cz, DIAL.w / 2)

  // Warning lamps come on by lap: check engine, oil, temperature, then the
  // reception lamp with the signal loss; the red ones blink.
  const lapF = ride[1]
  cockpitP.uniform4f('uLamps',
                     lapF > 0.9 ? 1 : 0,
                     lapF > 1.9 ? 1 : 0,
                     lapF > 2.4 ? 1 : 0,
                     loop[2] >= 3 ? 1 : 0,
  )
  cockpitP.uniform1f('uBlink', 0.55 + 0.45 * Math.sign(Math.sin(time * 5.5)))
  cockpitP.uniform1f('uAngle', 0)
  cockpitP.uniform3f('uPivot', 0, 0, 0)
  cockpitP.uniform3f('uAxis', 0, 1, 0)
  gl.disable(gl.CULL_FACE)
  cabinMesh.draw(gl)
  // The wheel by steer: a lock and a half each way over the steer range.
  cockpitP.uniform3f('uPivot', cockpit.wheelCentre.x, cockpit.wheelCentre.y, cockpit.wheelCentre.z)
  cockpitP.uniform3f('uAxis', cockpit.wheelAxis.x, cockpit.wheelAxis.y, cockpit.wheelAxis.z)
  cockpitP.uniform1f('uAngle', -car[2] * 2.6 + fall[3] * 0.09 * Math.sin(time * 31))
  wheelMesh.draw(gl)
  // Needles by reading.
  cockpitP.uniform3f('uAxis', dialN.x, dialN.y, dialN.z)
  cockpitP.uniform3f('uPivot', speedoPivot.x, speedoPivot.y, speedoPivot.z)
  cockpitP.uniform1f('uAngle', needleAngle(SPEEDO, ride[0] * 3.6))
  speedoMesh.draw(gl)
  cockpitP.uniform3f('uPivot', tachoPivot.x, tachoPivot.y, tachoPivot.z)
  cockpitP.uniform1f('uAngle', needleAngle(TACHO, car[0] * 7800))
  tachoMesh.draw(gl)
}
