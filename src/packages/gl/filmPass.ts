// The film: what every journey shares between its HDR scene and the display.
//
// A bloom chain under the scene (a soft-knee bright pass with a 13-tap
// downsample, Jimenez, "Next Generation Post Processing in Call of Duty:
// Advanced Warfare", 2014, then tent upsamples added back down the chain), then
// one composite: bloom, exposure, the tone curve, vignette, contrast,
// saturation, lift/gamma/gain and grain, as a journey's `Look` asks. The maths
// that every single-pass journey used to carry in its own shader is 𐕣/glsl/post.

import { ACES } from '𐕣/glsl/color'
import { HASH21 } from '𐕣/glsl/hash'
import { POST_ENCODE, POST_GRAIN, POST_LUMA, POST_REINHARD, POST_VIGNETTE } from '𐕣/glsl/post'
import { createProgramSet } from './program'
import type { GlProgram } from './program'
import { QUAD_UV_VS_300, createFullscreenQuad } from './quad'
import { createRenderTarget } from './targets'
import type { ColorFormat, RenderTarget } from './targets'
import type { Look } from './look'
import { VIEW_UV, viewRect } from './viewRect'


const HEADER = `#version 300 es
precision highp float;
precision highp int;
`

const BLOOM_DOWN = `${HEADER}
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec4 uView;         // the source's rectangle in its texture (𐕣/gl/viewRect)
uniform vec2 uTexel;
uniform float uThreshold;   // < 0 for plain downsample levels
uniform float uDecode;      // 1 when the source is the Reinhard-encoded 8-bit fallback
out vec4 fragColor;

${VIEW_UV}

vec3 fetch (vec2 uv) {
  vec3 c = texture(uSrc, viewUv(uv, uView)).rgb;
  if (uDecode > 0.5) c = c / max(1.0 - c, 1e-3);
  return c;
}

void main () {
  vec2 t = uTexel;
  vec3 a = fetch(vUv + t * vec2(-2.0, -2.0));
  vec3 b = fetch(vUv + t * vec2(0.0, -2.0));
  vec3 c = fetch(vUv + t * vec2(2.0, -2.0));
  vec3 d = fetch(vUv + t * vec2(-1.0, -1.0));
  vec3 e = fetch(vUv + t * vec2(1.0, -1.0));
  vec3 f = fetch(vUv + t * vec2(-2.0, 0.0));
  vec3 g = fetch(vUv);
  vec3 h = fetch(vUv + t * vec2(2.0, 0.0));
  vec3 i = fetch(vUv + t * vec2(-1.0, 1.0));
  vec3 j = fetch(vUv + t * vec2(1.0, 1.0));
  vec3 k = fetch(vUv + t * vec2(-2.0, 2.0));
  vec3 l = fetch(vUv + t * vec2(0.0, 2.0));
  vec3 m = fetch(vUv + t * vec2(2.0, 2.0));
  vec3 col = (d + e + i + j) * 0.125 + (a + c + k + m) * 0.03125 +
    (b + f + h + l) * 0.0625 + g * 0.125;
  if (uThreshold >= 0.0) {
    float br = max(col.r, max(col.g, col.b));
    float knee = uThreshold * 0.5;
    float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    col *= max(soft, br - uThreshold) / max(br, 1e-4);
    col = min(col, vec3(60.0));
  }
  fragColor = vec4(col, 1.0);
}
`

const BLOOM_UP = `${HEADER}
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec4 uView;
uniform vec2 uTexel;
uniform float uRadius;
out vec4 fragColor;

${VIEW_UV}

vec3 tap (vec2 uv) {
  return texture(uSrc, viewUv(uv, uView)).rgb;
}

void main () {
  vec2 t = uTexel * uRadius;
  vec3 c = tap(vUv + vec2(-t.x, -t.y))
    + tap(vUv + vec2(0.0, -t.y)) * 2.0
    + tap(vUv + vec2(t.x, -t.y))
    + tap(vUv + vec2(-t.x, 0.0)) * 2.0
    + tap(vUv) * 4.0
    + tap(vUv + vec2(t.x, 0.0)) * 2.0
    + tap(vUv + vec2(-t.x, t.y))
    + tap(vUv + vec2(0.0, t.y)) * 2.0
    + tap(vUv + vec2(t.x, t.y));
  fragColor = vec4(c / 16.0, 1.0);
}
`

const FILM = `${HEADER}
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec4  uSceneView;   // the scene's and the bloom's rectangles in their textures (𐕣/gl/viewRect)
uniform vec4  uBloomView;
uniform vec2  uRes;
uniform float uTime;
uniform float uDecode;
uniform float uBloomGain;
uniform float uExposure;
uniform int   uTone;        // 0 none, 1 reinhard, 2 aces
uniform float uWhite;
uniform float uContrast;
uniform float uSaturation;
uniform vec3  uLift;
uniform vec3  uGamma;
uniform vec3  uGain;
uniform float uVignette;
uniform float uVignetteLate; // 1 darkens after the gamma encode
uniform vec3  uVignetteShape;   // inner, outer, 1 when measured in fractions of the frame
uniform float uGrain;
out vec4 fragColor;

${HASH21}
${POST_LUMA}
${POST_ENCODE}
${POST_REINHARD}
${POST_VIGNETTE}
${POST_GRAIN}
${ACES}
${VIEW_UV}

void main () {
  vec2 uv  = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 col = texture(uScene, viewUv(vUv, uSceneView)).rgb;
  if (uDecode > 0.5) col = postDecode(col);
  col += texture(uBloom, viewUv(vUv, uBloomView)).rgb * uBloomGain;
  col  = max(col * uExposure, 0.0);

  if (uTone == 1)
    col = postReinhard(col, uWhite);
  else if (uTone == 2)
    col = aces(col);
  col = clamp(col, 0.0, 1.0);

  vec2 vuv = uVignetteShape.z > 0.5 ? (gl_FragCoord.xy - 0.5 * uRes) / uRes : uv;
  float vig = postVignette(vuv, uVignetteShape.x, uVignetteShape.y, uVignette);
  if (uVignetteLate < 0.5) col *= vig;
  col  = mix(col, col * col * (3.0 - 2.0 * col), uContrast);
  col  = mix(vec3(postLuma(col)), col, uSaturation);
  col  = pow(max(col * uGain + uLift, 0.0), 1.0 / uGamma);
  if (uVignetteLate > 0.5) col *= vig;
  col += postGrain(gl_FragCoord.xy, uTime, uGrain);
  fragColor = vec4(col, 1.0);
}
`

const TONES = { none: 0, reinhard: 1, aces: 2 } as const

interface FilmInput {

  /** The scene colour: the corner `width` × `height` of a texture allocated at `allocWidth` × `allocHeight`. */
  tex:         WebGLTexture;
  width:       number;
  height:      number;
  allocWidth:  number;
  allocHeight: number;

  /** The scene is the encoded 8-bit fallback (`SceneTarget.encoded`). */
  encoded: boolean;
  time:    number;

  /** Bloom levels to build under the scene, when the look has any bloom. */
  levels: number;
}

export interface FilmPass {

  /** Bloom and composite `input` into the same corner of `out` (8-bit, allocated the same) as `look` says. */
  draw(input: FilmInput, out: RenderTarget, look: Look): void;
  dispose(): void;
}

/** Null when a program fails to build (the caller names the failure). */
export function createFilmPass (gl: WebGL2RenderingContext, format: ColorFormat): FilmPass | null {
  const programs = createProgramSet(gl, {
    down: [ QUAD_UV_VS_300, BLOOM_DOWN, 'film bloom down' ],
    up:   [ QUAD_UV_VS_300, BLOOM_UP, 'film bloom up' ],
    film: [ QUAD_UV_VS_300, FILM, 'film' ],
  })
  if (!programs)
    return null

  const quad                  = createFullscreenQuad(gl)
  const chain: RenderTarget[] = []
  let chainKey               = ''

  const releaseChain = () => {
    chain.forEach(t => t.dispose())
    chain.length = 0
    chainKey     = ''
  }

  /** The chain, allocated at the scene's allocation: each level half the last, as the picture's own halves, in its corner. */
  const ensureChain = (w: number, h: number, levels: number) => {
    const key = `${w}x${h}x${levels}`
    if (key === chainKey)
      return
    releaseChain()

    let bw = w
    let bh = h
    for (let i = 0; i < levels; i++) {
      bw = Math.max(1, bw >> 1)
      bh = Math.max(1, bh >> 1)
      chain.push(createRenderTarget(gl, bw, bh, format))
    }
    chainKey = key
  }

  /** The size of the picture in level `i` of the chain (-1 is the scene's): halved down from the scene's own. */
  const levelSize = (input: FilmInput, i: number): [number, number] => {
    let w = input.width
    let h = input.height
    for (let k = 0; k <= i; k++) {
      w = Math.max(1, w >> 1)
      h = Math.max(1, h >> 1)
    }
    return [ w, h ]
  }

  const bloom = (input: FilmInput, look: Look) => {
    ensureChain(input.allocWidth, input.allocHeight, input.levels)

    const { down, up } = programs as Record<'down' | 'up', GlProgram>

    down.use()
    down.uniform1i('uSrc', 0)
    gl.activeTexture(gl.TEXTURE0)

    let srcTex   = input.tex
    let srcSize  = [ input.width, input.height ]
    let srcAlloc = [ input.allocWidth, input.allocHeight ]
    for (let i = 0; i < chain.length; i++) {
      const [ w, h ] = levelSize(input, i)
      chain[i].bind(w, h)
      gl.bindTexture(gl.TEXTURE_2D, srcTex)
      down.uniform4f('uView', ...viewRect(srcSize[0], srcSize[1], srcAlloc[0], srcAlloc[1]))
      down.uniform2f('uTexel', 1 / srcSize[0], 1 / srcSize[1])
      down.uniform1f('uThreshold', i === 0 ? look.bloom.threshold : -1)
      down.uniform1f('uDecode', i === 0 && input.encoded ? 1 : 0)
      quad.draw()
      srcTex   = chain[i].tex
      srcSize  = [ w, h ]
      srcAlloc = [ chain[i].width, chain[i].height ]
    }
    up.use()
    up.uniform1i('uSrc', 0)
    up.uniform1f('uRadius', look.bloom.radius)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE)
    for (let i = chain.length - 1; i > 0; i--) {
      const [ w, h ]   = levelSize(input, i)
      const [ ow, oh ] = levelSize(input, i - 1)
      chain[i - 1].bind(ow, oh)
      gl.bindTexture(gl.TEXTURE_2D, chain[i].tex)
      up.uniform4f('uView', ...viewRect(w, h, chain[i].width, chain[i].height))
      up.uniform2f('uTexel', 1 / w, 1 / h)
      quad.draw()
    }
    gl.disable(gl.BLEND)
  }

  return {
    draw (input, out, look) {
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)
      gl.disable(gl.BLEND)

      const bloomed = look.bloom.strength > 0
      if (bloomed)
        bloom(input, look)

      const film = programs.film
      out.bind(input.width, input.height)
      film.use()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, input.tex)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, bloomed ? chain[0].tex : input.tex)
      gl.activeTexture(gl.TEXTURE0)
      film.uniform1i('uScene', 0)
      film.uniform1i('uBloom', 1)

      const sceneView  = viewRect(input.width, input.height, input.allocWidth, input.allocHeight)
      const [ bw, bh ] = bloomed ? levelSize(input, 0) : [ input.width, input.height ]
      film.uniform4f('uSceneView', ...sceneView)
      film.uniform4f('uBloomView', ...bloomed ? viewRect(bw, bh, chain[0].width, chain[0].height) : sceneView)
      film.uniform2f('uRes', input.width, input.height)
      film.uniform1f('uTime', input.time)
      film.uniform1f('uDecode', input.encoded ? 1 : 0)
      film.uniform1f('uBloomGain', bloomed ? look.bloom.strength : 0)
      film.uniform1f('uExposure', look.exposure)
      film.uniform1i('uTone', TONES[look.tone])
      film.uniform1f('uWhite', look.white)
      film.uniform1f('uContrast', look.contrast)
      film.uniform1f('uSaturation', look.saturation)
      film.uniform3f('uLift', ...look.lift)
      film.uniform3f('uGamma', ...look.gamma)
      film.uniform3f('uGain', ...look.gain)
      film.uniform1f('uVignette', look.vignette)
      film.uniform1f('uVignetteLate', look.vignetteAfterEncode ? 1 : 0)
      film.uniform3f('uVignetteShape', look.vignetteInner, look.vignetteOuter, look.vignetteFrame ? 1 : 0)
      film.uniform1f('uGrain', look.grain)
      quad.draw()
    },

    dispose () {
      releaseChain()
      quad.dispose()
      Object.values(programs).forEach(p => p.dispose())
    },
  }
}
