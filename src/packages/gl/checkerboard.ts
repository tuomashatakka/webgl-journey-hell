// Checkerboard rendering of a raymarch: half the pixels each frame (docs/pipeline.md).
//
// The expensive part of a raymarched frame is the march, and the picture changes
// little between two frames. Each frame the shader (built with WJH_CHECKER,
// 𑁦/glsl/checker) marches one colour of a checkerboard, into a target half as
// wide (so half the fragments run; a discard would leave the other half of every
// 2x2 quad idling in its lane and save nothing), and this module composes the
// whole frame:
//
//   a marched pixel        is its colour and its hit distance, as drawn
//   the pixel beside it    is the last frame's picture moved to where the camera
//                          now sees it: its four neighbours were marched this
//                          frame, so their median distance says where the surface
//                          is; that point, seen from the previous camera, is a
//                          pixel of the previous composed frame. It is kept if the
//                          distance stored there agrees (anything else is a surface
//                          that moved into view, or left the screen) and then held
//                          to the range of the four fresh neighbours' colours, so
//                          a stale pixel can be wrong by no more than its
//                          surroundings are. Otherwise it is the neighbours'
//                          average, weighted by how near their distance is.
//
// The camera is read back from the shader itself, never rebuilt on the CPU: a
// 4x1 float target the program draws (mode 2) in front of each frame, kept for
// the next. Everything the effects and the film see is the composed frame.

import { withDefines } from '𑁦/glsl/program'
import { createGlProgram, startGlProgram, takeGlFailure } from './program'
import type { GlProgram, GlProgramJob } from './program'
import { QUAD_VS_300, createFullscreenQuad } from './quad'
import { createRenderTarget } from './targets'
import type { ColorFormat, RenderTarget } from './targets'
import type { SceneTarget } from './scene'
import type { FrameUniforms } from './uniforms'


/** A pixel of the previous frame is kept if its distance is within this share of the expected one, plus the slack (metres). */
const DEPTH_TOLERANCE = 0.05
const DEPTH_SLACK     = 0.05

/** A step of the clock longer than this (seconds) is a jump, and the history is not carried across it. */
const LONGEST_STEP = 0.25

/** The shader's modes (`uCheckerMode`, 𑁦/glsl/checker). */
const FULL   = 0
const HALF   = 1
const CAMERA = 2

const COMPOSE = /* glsl */`#version 300 es
precision highp float;
precision highp sampler2D;

uniform sampler2D uMarch;
uniform sampler2D uHist;
uniform sampler2D uCamNow;
uniform sampler2D uCamPrev;
uniform vec2 iResolution;
uniform vec2 uAlloc;
uniform float uCheckerParity;
uniform vec2 uTolerance;
out vec4 fragColor;

ivec2 size;
vec4 eyeN, eyeP;
vec3 rtN, upN, fwN, rtP, upP, fwP;
vec3 rd;

vec4 marched (ivec2 p) {
  return texelFetch(uMarch, ivec2(p.x >> 1, p.y), 0);
}

// The neighbour a step away, mirrored at the frame's edge so that it keeps its parity.
ivec2 beside (ivec2 p, ivec2 step) {
  ivec2 q = p + step;
  return any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, size)) ? p - step : q;
}

// This pixel if its surface is t away: where the last frame saw that point, as that frame's colour
// and how far its distance there is from the one this point should have (relative; over 1 is a miss).
vec4 reproject (float t) {
  vec3 v  = rd * t + (eyeN.xyz - eyeP.xyz);
  float z = dot(v, fwP);
  if (z <= 1e-3)
    return vec4(0.0, 0.0, 0.0, 1e9);

  vec2 at = vec2(dot(v, rtP), dot(v, upP)) * eyeP.w / z * iResolution.y + 0.5 * iResolution;
  ivec2 q = ivec2(floor(at));
  if (any(lessThan(q, ivec2(0))) || any(greaterThanEqual(q, size)))
    return vec4(0.0, 0.0, 0.0, 1e9);

  float e = length(v);
  float h = texelFetch(uHist, q, 0).a;
  // The history is a rectangle of a larger target: held to its own edge texels, as a clamped sampler would.
  vec2 hv = clamp(at, vec2(0.5), iResolution - 0.5) / uAlloc;
  return vec4(texture(uHist, hv).rgb, abs(h - e) / (uTolerance.x * e + uTolerance.y));
}

void main () {
  size = ivec2(iResolution + 0.5);
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (((p.x + p.y) & 1) == int(uCheckerParity)) {
    fragColor = marched(p);
    return;
  }

  vec4 a = marched(beside(p, ivec2(-1, 0)));
  vec4 b = marched(beside(p, ivec2(1, 0)));
  vec4 c = marched(beside(p, ivec2(0, -1)));
  vec4 d = marched(beside(p, ivec2(0, 1)));

  eyeN = texelFetch(uCamNow, ivec2(0, 0), 0);
  rtN  = texelFetch(uCamNow, ivec2(1, 0), 0).xyz;
  upN  = texelFetch(uCamNow, ivec2(2, 0), 0).xyz;
  fwN  = texelFetch(uCamNow, ivec2(3, 0), 0).xyz;
  eyeP = texelFetch(uCamPrev, ivec2(0, 0), 0);
  rtP  = texelFetch(uCamPrev, ivec2(1, 0), 0).xyz;
  upP  = texelFetch(uCamPrev, ivec2(2, 0), 0).xyz;
  fwP  = texelFetch(uCamPrev, ivec2(3, 0), 0).xyz;

  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution) / iResolution.y;
  rd = normalize(uv.x * rtN + uv.y * upN + eyeN.w * fwN);

  // Where the surface is: one of the four neighbours' distances, or the median of them. The one the
  // last frame agrees with is the right one.
  float lo = min(min(a.a, b.a), min(c.a, d.a));
  float hi = max(max(a.a, b.a), max(c.a, d.a));
  float m  = (a.a + b.a + c.a + d.a - lo - hi) * 0.5;
  vec4 best = reproject(m);
  float t   = m;
  vec4 r;
  r = reproject(a.a); if (r.a < best.a) { best = r; t = a.a; }
  r = reproject(b.a); if (r.a < best.a) { best = r; t = b.a; }
  r = reproject(c.a); if (r.a < best.a) { best = r; t = c.a; }
  r = reproject(d.a); if (r.a < best.a) { best = r; t = d.a; }

  vec3 kept = clamp(best.rgb, min(min(a.rgb, b.rgb), min(c.rgb, d.rgb)), max(max(a.rgb, b.rgb), max(c.rgb, d.rgb)));
  if (best.a >= 1.0) {
    vec4 w = exp(-8.0 / (m + 0.05) * abs(vec4(a.a, b.a, c.a, d.a) - m)) + 1e-4;
    kept   = (a.rgb * w.x + b.rgb * w.y + c.rgb * w.z + d.rgb * w.w) / (w.x + w.y + w.z + w.w);
    t      = m;
  }
  fragColor = vec4(kept, t);
}
`

export interface Checkerboard {

  /**
   * Draw this frame as a checkerboard into `target` and say so, or draw
   * nothing and say false: the frame is pinned or was not asked for, the
   * program is still linking (or will not link), or the target is not
   * half-float. The caller then draws it whole. `bind` readies what the quad
   * keeps in its own draw (its textures, `uEnvLoaded`, `uEncode`) for the
   * program about to draw.
   */
  draw(frame: FrameUniforms, target: SceneTarget, bind: (program: GlProgram) => void): boolean;
  dispose(): void;
}

/** What the checkerboard keeps, at the scene target's allocation: the frame is a rectangle of it. */
interface Buffers {
  w:      number;
  h:      number;
  march:  RenderTarget;
  full:   RenderTarget[];
  camera: RenderTarget[];
}

/**
 * The checkerboard of `source`, a build of a shader that has the hooks of
 * 𑁦/glsl/checker. The program is built (as `source` with WJH_CHECKER) when a
 * frame first asks for it, and until it has linked the frames are the caller's.
 */
export function createCheckerboard (gl: WebGL2RenderingContext, source: string, tag: string): Checkerboard {
  const quad                = createFullscreenQuad(gl)
  const colour: ColorFormat = { internal: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT, hdr: true }
  const eye: ColorFormat    = { internal: gl.RGBA32F, format: gl.RGBA, type: gl.FLOAT, hdr: true }

  let job: GlProgramJob | null  = null
  let march: GlProgram | null   = null
  let compose: GlProgram | null = null
  let failed                    = false
  let buffers: Buffers | null   = null
  let parity                    = 0
  let now                       = 0
  let history                   = false
  let last                      = -Infinity

  // The rectangle of the last frame: a history of another size is not one.
  let rectW = 0
  let rectH = 0

  const release = () => {
    if (!buffers)
      return
    buffers.march.dispose()
    buffers.full.forEach(t => t.dispose())
    buffers.camera.forEach(t => t.dispose())
    buffers = null
  }

  /** The buffers for a frame `rw` × `rh` in a target allocated at `w` × `h`; a history of another rectangle is not one. */
  const fit = (w: number, h: number, rw: number, rh: number): Buffers => {
    if (rectW !== rw || rectH !== rh) {
      rectW   = rw
      rectH   = rh
      history = false
    }
    if (buffers && buffers.w === w && buffers.h === h)
      return buffers

    release()
    history = false

    const near = { filter: gl.NEAREST }
    return buffers = {
      w,
      h,
      march:  createRenderTarget(gl, Math.ceil(w / 2), h, colour, near),
      full:   [ createRenderTarget(gl, w, h, colour), createRenderTarget(gl, w, h, colour) ],
      camera: [ createRenderTarget(gl, 4, 1, eye, near), createRenderTarget(gl, 4, 1, eye, near) ],
    }
  }

  /** The programs, once the driver has them; false while they are still linking, or for good if they will not. */
  const linked = (): boolean => {
    if (failed)
      return false
    if (march)
      return true

    job ??= startGlProgram(gl, QUAD_VS_300, withDefines(source, [[ 'WJH_CHECKER' ]]), `${tag} checkerboard`)
    if (!job || !job.ready())
      return false

    const built = job.finish()
    job         = null

    const second = built && createGlProgram(gl, QUAD_VS_300, COMPOSE, `${tag} compose`)
    if (!built || !second) {
      built?.dispose()
      failed = true
      takeGlFailure()
      return false
    }
    march   = built
    compose = second
    return true
  }

  /** The march into the corner `vw` × `vh` of `to`, for a frame `w` × `h`. */
  const drawMarch = (to: RenderTarget, frame: FrameUniforms, w: number, h: number, vw: number, vh: number, mode: number, bind: (p: GlProgram) => void) => {
    to.bind(vw, vh)
    march!.use()
    bind(march!)
    march!.frame(frame, w, h)
    march!.uniform1f('uCheckerMode', mode)
    march!.uniform1f('uCheckerParity', parity)
    quad.draw()
  }

  const copy = (from: RenderTarget, to: SceneTarget) => {
    to.bind()
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from.fbo)
    gl.blitFramebuffer(0, 0, to.width, to.height, 0, 0, to.width, to.height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    to.bind()
  }

  return {
    draw (frame, target, bind) {
      if (frame.pinned || !frame.checkerboard || !target.hdr || target.encoded || !linked()) {
        history = false
        return false
      }

      const { width: w, height: h } = target

      const buf  = fit(target.allocWidth, target.allocHeight, w, h)
      const prev = now
      now        = 1 - now
      parity     = 1 - parity

      // A history is the frame before, in order: a rewound or a jumped clock starts it again.
      const jump = !(frame.time > last && frame.time - last < LONGEST_STEP)
      last       = frame.time

      drawMarch(buf.camera[now], frame, w, h, 4, 1, CAMERA, bind)

      if (!history || jump) {
        drawMarch(buf.full[now], frame, w, h, w, h, FULL, bind)
        history = true
        copy(buf.full[now], target)
        return true
      }

      drawMarch(buf.march, frame, w, h, Math.ceil(w / 2), h, HALF, bind)

      const out = buf.full[now]
      out.bind(w, h)
      compose!.use()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, buf.march.tex)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, buf.full[prev].tex)
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, buf.camera[now].tex)
      gl.activeTexture(gl.TEXTURE3)
      gl.bindTexture(gl.TEXTURE_2D, buf.camera[prev].tex)
      gl.activeTexture(gl.TEXTURE0)
      compose!.uniform1i('uMarch', 0)
      compose!.uniform1i('uHist', 1)
      compose!.uniform1i('uCamNow', 2)
      compose!.uniform1i('uCamPrev', 3)
      compose!.uniform2f('iResolution', w, h)
      compose!.uniform2f('uAlloc', buf.w, buf.h)
      compose!.uniform1f('uCheckerParity', parity)
      compose!.uniform2f('uTolerance', DEPTH_TOLERANCE, DEPTH_SLACK)
      quad.draw()

      copy(out, target)
      return true
    },

    dispose () {
      job?.cancel()
      march?.dispose()
      compose?.dispose()
      release()
      quad.dispose()
    },
  }
}
