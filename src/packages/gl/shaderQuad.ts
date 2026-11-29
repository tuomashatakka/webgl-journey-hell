// A journey that is one fragment shader: the full-screen quad runner.
//
// Shared by the landing page's hover previews (one program per journey, all in
// one context) and by the single-pass journeys. Fragment shaders may read:
//   uniform vec2      iResolution;  // scene target size
//   uniform float     iTime;        // seconds
//   uniform vec2      uPointer;     // normalized pointer, -1..1 (y up)
//   uniform float     uHeavy;       // 1.0 when heavyEffects is on, else 0.0
//   uniform sampler2D uEnv;         // optional equirect environment map (unit 0)
//   uniform float     uEnvLoaded;   // 1.0 once uEnv's image has uploaded
//   uniform float     uEncode;      // 1.0 when the scene target is the encoded 8-bit fallback (postEncode)
// plus anything in the frame's custom uniform map.
//
// The env map is opt-in; it loads asynchronously and uEnvLoaded gates its use,
// so the first frames fall back to a procedural environment. `ready()` says
// whether it has arrived, so a frozen `?t=` frame is never of the fallback.

import { createGlProgram } from './program'
import { QUAD_VS_100, QUAD_VS_300, createFullscreenQuad } from './quad'
import { loadImageTexture } from './texture'
import type { SceneRenderer } from './scene'


export interface ShaderQuadOptions {

  /** Optional equirectangular environment map URL, bound to `uEnv` on unit 0. */
  envUrl?: string;

  /** Names the program in logs and on the failure screen. */
  tag?: string;
}

/** A scene renderer that is one quad; `ready()` is false while the env map loads. */
export type ShaderQuad = SceneRenderer & { ready(): boolean }

/**
 * Build a renderable quad from a fragment shader. Null when it does not
 * compile or link; callers fall back to a static poster.
 */
export function createShaderQuad (gl: WebGL2RenderingContext, fragmentSource: string, options: ShaderQuadOptions = {}): ShaderQuad | null {
  const prog = createGlProgram(gl, fragmentSource.trimStart().startsWith('#version 300 es') ? QUAD_VS_300 : QUAD_VS_100, fragmentSource, options.tag ?? 'shaderQuad')
  if (!prog)
    return null

  const quad = createFullscreenQuad(gl)
  const env  = options.envUrl ? loadImageTexture(gl, options.envUrl) : null

  return {
    draw (frame, target) {
      target.bind()
      prog.use()
      if (env) {
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, env.tex)
        prog.uniform1i('uEnv', 0)
      }
      prog.uniform1f('uEnvLoaded', env?.loaded() ? 1 : 0)
      prog.uniform1f('uEncode', target.encoded ? 1 : 0)
      prog.frame(frame, target.width, target.height)
      quad.draw()
    },

    ready: () => !env || env.loaded(),

    dispose () {
      quad.dispose()
      prog.dispose()
      env?.dispose()
    },
  }
}
