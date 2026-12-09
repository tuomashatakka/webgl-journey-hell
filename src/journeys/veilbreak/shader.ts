// THE VEILBREAK: one raymarch of a city that is being taken.
//
// A single pass on 𑁦/gl/shaderQuad, driven by createVeilbreakSimulation
// (kinematics.ts). Written as GLSL ES 1.00 and converted to 3.00 by es300:
// constant loop bounds, no switch, no dynamic indexing.
//
// The shader owns geometry and light. Where the walk is, which lap, how far the
// rot, the tide and the collapse have got, the air's colour and the camera all
// arrive as uniforms (uniforms.ts), so there is no table here to keep in step
// with the simulation.
//
//   glsl/foundation  the frame, the lap and its bands, noise, the light through the veil
//   glsl/city        six chapters of architecture and the gates between them
//   glsl/brood       what has come through
//   glsl/dispatch    the map: one chapter per sample, and the normal, occlusion and shadow
//   glsl/sky         the air, the veil, the black tide
//   glsl/light       the strips, a surface, the shafts
//   glsl/far         the far city, the sea's own, the mourner
//
// What costs: the march (RM_STEPS, cut by the quality ladder), seven map taps
// to shade a hit, the shadow toward the tears (heavy only, and only where a
// tear lights the point), and the shafts, which are VOL_STEPS closed-form
// samples and no map at all.

import { cameraRay } from '𑁦/glsl/camera'
import { chunk } from '𑁦/glsl/chunk'
import { WJH_EVALS } from '𑁦/glsl/evals'
import { march } from '𑁦/glsl/march'
import { builds } from '𑁦/glsl/program'
import { broodGlsl } from './glsl/brood'
import { cityGlsl } from './glsl/city'
import { dispatchGlsl } from './glsl/dispatch'
import { farGlsl } from './glsl/far'
import { foundationGlsl } from './glsl/foundation'
import { lightGlsl } from './glsl/light'
import { skyGlsl } from './glsl/sky'
import { VEILBREAK_UNIFORMS } from './uniforms'


const SCENE = chunk('veilbreak/scene', /* glsl */`
  // What is past the march along a ray: the tide out to the horizon, the veil
  // over it, each already in its own air.
  vec3 beyond (vec3 ro, vec3 rd, float tSea) {
    vec3 col = tSea < 1e4 ? mix(airAt(rd), tideAt(ro, rd, tSea), exp(-tSea * uAir.a)) : veilAt(ro, rd);
    vec4 f   = farSide(ro, rd, 260.0, 1.0);
    col      = mix(col, f.rgb, f.a);
    f        = farSide(ro, rd, 150.0, 2.0);
    col      = mix(col, f.rgb, f.a);
    f        = serpents(ro, rd);
    return mix(col, f.rgb, f.a);
  }

  void main () {
    gT = mod(iTime, 3600.0);
    vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;

    // The eye. Which lap it is on is the laps walked less the way round this
    // one: a whole number, however the two were rounded.
    float lap = floor(uTrack.w - uTrack.x / LAP + 0.5);
    vec3  ro  = vec3(uEye.x, uEye.y, lap * LAP + uTrack.x);
    gRo       = ro;
    gCamZ     = lapZ(uTrack.x);

    float yaw   = uLook.x + uPointer.x * 0.5;
    float pitch = uLook.y + uPointer.y * 0.3;
    float roll  = uLook.z;
    ${cameraRay({ yaw: 'yaw', pitch: 'pitch', roll: 'roll', focal: '0.9', indent: 4 })}

    // The tide is a plane, and not in the map: a ray that reaches it stops there.
    float tide = uRot.y;
    float tSea = rd.y < -1e-4 && ro.y > tide ? (tide - ro.y) / rd.y : 1e5;
    float tFar = min(T_MAX, tSea);

    float t   = 0.05;
    float d   = 0.0;
    bool  hit = false;
    ${march({ map: 'mapScene', steps: 'RM_STEPS', lod: 'lodSteps(float(RM_STEPS))', p: 'p', field: { declared: true }, eps: '0.0014 * t + 0.0012', hit: 'hit = true;', step: 'd * 0.92', tMax: 'tFar', indent: 4 })}
    // Out of steps and close to something: it was crawling along it, and that is what is seen.
    if (!hit && t < tFar && d < 0.02 * t + 0.05) hit = true;

    vec3  col;
    float reach;
    if (hit) {
      vec3  p   = ro + rd * t;
      float mat = gMat;
      vec2  tag = gTag;
      vec3  n   = calcNormal(p, t);
      col   = shade(p, rd, n, t, mat, tag);
      col   = mix(airAt(rd), col, exp(-t * uAir.a));
      // The last of the march's reach gives way to what is past it: nothing arrives at the far plane.
      float gone = smoothstep(0.7 * T_MAX, T_MAX, t);
      if (gone > 0.0) col = mix(col, beyond(ro, rd, tSea), gone);
      reach = t;
    }
    else {
      col   = beyond(ro, rd, tSea);
      reach = min(tSea, T_MAX);
    }
    // The mourner keeps ahead of the walk, and stands in front of whatever is further off than it is.
    col = mourner(col, ro, rd, hit ? t : tSea);

    // The air between: the shafts, the strips' haze, the ash.
    float seed = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + gT * 7.31);
    col += shafts(ro, rd, reach, seed);
    col += stripHaze(ro, rd, reach);
    col += ash(uv);

    if (uEncode > 0.5) col = postEncode(col);
    gl_FragColor = vec4(col, 1.0);
  }
`)

const CHUNKS = [
  WJH_EVALS,
  chunk('veilbreak/foundation', foundationGlsl),
  chunk('veilbreak/city', cityGlsl),
  chunk('veilbreak/brood', broodGlsl),
  chunk('veilbreak/dispatch', dispatchGlsl),
  chunk('veilbreak/sky', skyGlsl),
  chunk('veilbreak/light', lightGlsl),
  chunk('veilbreak/far', farGlsl),
  SCENE,
]

// Heaviest first: the full build, then the light one a phone or a tier 0 GPU
// starts at. The light build marches 64 steps for 96, takes the normal in a
// loop and two occlusion taps for three, has no shadow toward the tears, two
// octaves of noise, and half the shafts' samples at twice the stride.
const FULL = [
  [ 'RM_STEPS', 96 ],
  [ 'AO_TAPS', 3 ],
  [ 'FBM_OCTAVES', 3 ],
  [ 'SHADOW_STEPS', 12 ],
  [ 'VOL_STEPS', 32 ],
  [ 'VOL_STEP', '3.5' ],
  [ 'ASH_LAYERS', 6 ],
] as const

const LITE = [
  [ 'RM_STEPS', 64 ],
  [ 'AO_TAPS', 2 ],
  [ 'FBM_OCTAVES', 2 ],
  [ 'SHADOW_STEPS', 0 ],
  [ 'VOL_STEPS', 16 ],
  [ 'VOL_STEP', '7.0' ],
  [ 'ASH_LAYERS', 3 ],
  [ 'LITE' ],
] as const

export const VEILBREAK_BUILDS = builds({ dialect: '300', stage: 'fragment', precision: 'highp', uniforms: VEILBREAK_UNIFORMS, chunks: CHUNKS }, [ FULL, LITE ])
