import { HASH11, HASH21 } from '𑁦/glsl/hash'
import { ROT, SD_BOX, SD_SPHERE, SMAX, SMIN } from '𑁦/glsl/sdf'
import { LOD } from '𑁦/glsl/lod'
import { POST_ENCODE } from '𑁦/glsl/post'
import { HOLLOW_ORCHARD_UNIFORMS } from '../uniforms'


export const foundationGlsl = `
  // The stage pair this program is built for (shader.ts: one program per pair,
  // chosen by the renderer). STAGE_A is the stage under the eye and STAGE_B the one
  // it is crossfading into; undefined, the pair is the first one. Only the
  // two stages' code is in the program: STAGE_HAS(n) is whether stage n is.
#ifndef STAGE_A
#define STAGE_A 1
#define STAGE_B 2
#endif
#define STAGE_HAS(n) (STAGE_A == n || STAGE_B == n)

  precision highp float;

  uniform vec2  iResolution;
  uniform float iTime;
  uniform vec2  uPointer;
  uniform float uHeavy;     // 1.0 = heavyEffects (extra fbm octaves, SSS, filaments)
  uniform float uEncode;    // 1.0 when the scene is the encoded 8-bit fallback (postEncode)
${LOD}

${HOLLOW_ORCHARD_UNIFORMS.glsl}

  const float PI  = 3.14159265;
  const float TAU = 6.28318531;

  // Written by the SDF at the nearest hit, read by shading. Saved off before any
  // extra map() taps (normals, AO, SSS) clobber them.
  float gMat;   // 0 flesh · 1 bark/bone · 2 soil (2.4 root) · 3 wet fruit · 4 spore crust
  float gWet;
  float gGlow;  // above 1: a lantern's body, emitting 1 + power

  // Ray origin, published by main() so the SDFs can cheapen themselves with
  // distance. Every fbm tap costs ~32 hashes and the far field is where the
  // march spends its steps, so fading displacement out past ~16 units is the
  // single biggest win available — and fading (not clipping) keeps the distance
  // field continuous, which a hard cutoff would not.
  vec3 gRo;

  // The displaced shell: every stage fades its fbm out from 16 to this far from
  // the eye (and the breach's warp moves a point by less than WARP_SLACK).
  const float SHELL_FAR  = 30.0;
  const float WARP_SLACK = 1.0;

  float lodAt(vec3 p) {
    return 1.0 - smoothstep(16.0, SHELL_FAR, length(p - gRo));
  }

  // How much of stage id is on screen, 0..1 through a crossfade. For what a
  // stage owns outside its SDF: a lamp, a sheen, its own fog.
  float stageOn(float id) {
    return (abs(uStage.x - id) < 0.5 ? 1.0 - uStage.z : 0.0)
         + (abs(uStage.y - id) < 0.5 ? uStage.z : 0.0);
  }

  // --- the route -----------------------------------------------------------
  // Coefficients, not a table: kinematics.ts owns the shape and uploads it, and
  // this evaluates it at any marched z. Every stage below is authored around a
  // straight axis and mapScene bends the domain underneath them, so the whole
  // world snakes and no SDF has to know the route exists.
  float pathX(float z) {
    return sin(z * uPath.y) * uPath.x + sin(z * uPath.w) * uPath.z;
  }

  // Where the camera sits *within* the bent frame. Same expression the CPU uses
  // for camX, so the aisle below is centred on the line actually walked rather
  // than on the axis the camera only averages out to.
  float trackX(float z) {
    return sin(z * 0.055) * uAisle.x + sin(z * 0.017) * uAisle.x * 0.6;
  }

  // --- hash / noise --------------------------------------------------------
  ${HASH11}
  ${HASH21}
  ${POST_ENCODE}
  float hash31(vec3 p) {
    p = fract(p * 0.1031);
    p += dot(p, p.yzx + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float vnoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n = i.x + i.y * 57.0 + i.z * 113.0;
    float a = mix(hash11(n),         hash11(n + 1.0),   f.x);
    float b = mix(hash11(n + 57.0),  hash11(n + 58.0),  f.x);
    float c = mix(hash11(n + 113.0), hash11(n + 114.0), f.x);
    float d = mix(hash11(n + 170.0), hash11(n + 171.0), f.x);
    return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);
  }
  // Octave count rides uHeavy: 2 octaves light, 4 heavy. The bound stays constant
  // (ES 1.00 requirement) — only the early break moves. The light build's bound is 2.
  float fbm3(vec3 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < FBM_OCTAVES; i++) {
      if (float(i) > 1.0 + uHeavy * 2.0) break;
      s += a * vnoise3(p);
      p *= 2.03;
      a *= 0.5;
    }
    return s;
  }
  // Ridged noise — filaments and veins. Shading only, never the SDF.
  float ridge(vec3 p) {
    return 1.0 - abs(fbm3(p) * 2.0 - 1.0);
  }

  ${ROT}
  // Signed domain repetition that behaves for negative coordinates.
  float repS(float x, float s) {
    return mod(x + 0.5 * s, s) - 0.5 * s;
  }
  ${SMIN}
  ${SMAX}

  // --- primitives ----------------------------------------------------------
  ${SD_SPHERE}
  float sdEllipsoid(vec3 p, vec3 r) {
    float k0 = length(p / r);
    float k1 = length(p / (r * r));
    return k0 * (k0 - 1.0) / k1;
  }
  ${SD_BOX}
  float sdCapsule(vec3 p, vec3 a, vec3 b, float r) {
    vec3 pa = p - a, ba = b - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h) - r;
  }
  float sdVertCone(vec3 p, float h, float r0, float r1) {
    float t = clamp(p.y / h, 0.0, 1.0);
    float r = mix(r0, r1, t);
    float d = length(p.xz) - r;
    return max(d, max(-p.y, p.y - h));
  }
  float sdTorus(vec3 p, vec2 t) {
    vec2 q = vec2(length(p.xz) - t.x, p.y);
    return length(q) - t.y;
  }

  // --- organic operators ---------------------------------------------------
  // The rooms inhale. Phase comes from the CPU so the audio can lock to it.
  float breathe(vec3 p) {
    return sin(uPulse.x * TAU + p.z * 0.28) * (0.06 + 0.22 * uPulse.z);
  }
  // Subtractive decay: eats holes rather than adding lumps. Amplitude is clamped
  // because fbm breaks the SDF's Lipschitz bound and the march has to survive it.
  float rotDisp(vec3 p, float amt) {
    return fbm3(p * 1.7 + vec3(0.0, 0.0, iTime * 0.04)) * min(amt, 0.45);
  }
  // A mushroom cap: squashed dome, hollowed underside, rim softened.
  // Gills are a *shading* term (see shadeSurface) — putting them in the SDF
  // costs the distance bound and the march falls apart on grazing rays. (THE
  // BLOOM's gills are in its SDF, but as plates measured straight across,
  // which keep the bound; see gillFamily.)
  float sdCap(vec3 p, float r, float h) {
    float dome   = sdEllipsoid(p, vec3(r, h, r));
    float hollow = sdEllipsoid(p - vec3(0.0, -h * 0.35, 0.0), vec3(r * 0.86, h * 0.8, r * 0.86));
    return smax(dome, -hollow, 0.06 * r);
  }

  // Gills as plates in the SDF (THE BLOOM, SPORE CATHEDRAL).
  // Arc distance to the nearest of n planes through the axis, offset by off
  // of a pitch. n is whole, so the family meets itself across the atan seam.
  float gillFamily(float a, float r, float n, float off) {
    float c = a * n / TAU + off;
    return abs(c - floor(c + 0.5)) * TAU / n * r;
  }

  // One plate of a family, hy above the surface it grows from: th thick at
  // its foot and a third of that at its free edge, gh tall.
  float gillPlate(float across, float hy, float th, float gh) {
    float u = clamp(hy / gh, 0.0, 1.0);
    return max(across - th * (1.0 - 0.66 * u), hy - gh);
  }

`
