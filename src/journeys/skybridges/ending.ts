// The skybridges' ending, as a display pass on the finished picture: the
// white-out, the afterimage (the eyes coming back, and the burn the fireball
// left on the retina), the crown's seam, and the run's own falloff. The shader
// used to do these in gamma space at the end of main(), after the tone curve,
// and they stay there in the same order and on the same numbers.
//
// The pass reads the clock, not the scene: the route is a pure function of
// iTime (glsl/route.ts), so the blast's direction and the runner's heading are
// recomputed here, the way blast.ts and camera.ts compute them. The index's
// preview (preview.ts) draws its own picture and is never given this pass.

import type { EffectSpec } from '𐕣/journey/render'
import { ROUTE_GLSL } from './glsl/route'
import { SKYBRIDGES_BLAST_T, SKYBRIDGES_LOOP_Z, SKYBRIDGES_SPEED } from './kinematics'
import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'


const f = (n: number) => n.toFixed(3)

export const skybridgesEnding: EffectSpec = {
  name:     'skybridges ending',
  stage:    'display',
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('skybridges/skybridges ending', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform vec2 iResolution;
uniform float iTime;
uniform vec2 uPointer;
out vec4 fragColor;

const float PI = 3.14159265359;
const float SPEED = ${f(SKYBRIDGES_SPEED)};
const float LOOP_Z = ${f(SKYBRIDGES_LOOP_Z)};
const float BLAST_T = ${f(SKYBRIDGES_BLAST_T)};
// As blast.ts and camera.ts.
const float GZ_DIST = 16000.0;
const float GZ_HEADING = 0.42;
const float FRONT_SPEED = 1600.0;
const float LOOKAHEAD = 14.0;
${ROUTE_GLSL}

float capH (float e) { return 0.4 + 7.5 * (1.0 - exp(-max(e, 0.0) / 18.0)); }
float flashFirst (float e) { return e < 0.0 ? 0.0 : exp(-e / 0.03); }
float flashSecond (float e) {
  return e < 0.0 ? 0.0 : smoothstep(0.05, 0.18, e) * exp(-max(e - 0.18, 0.0) / 0.38);
}
float wrapPi (float a) { return a - 2.0 * PI * floor((a + PI) / (2.0 * PI)); }

void main () {
  float gZ  = iTime * SPEED;
  float gE  = iTime - BLAST_T;
  float gCamH = turnHeading(gZ);
  vec2 gCamW  = routeW(gZ);
  vec2 gGZ    = routeW(BLAST_T * SPEED) + vec2(sin(GZ_HEADING), cos(GZ_HEADING)) * GZ_DIST;
  vec2 to     = gGZ - gCamW;
  float hitE  = gE - length(to) / FRONT_SPEED;

  // The shove and the ring-down of the shockfront move the whole picture, the falloff and the burn with it.
  float shove = exp(-hitE * hitE * 60.0);
  float ringDown = hitE > 0.0 ? exp(-hitE * 3.0) * sin(hitE * 70.0) : 0.0;
  vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  uv += vec2(shove * 0.06 + ringDown * 0.012, ringDown * 0.018 - shove * 0.03);

  vec3 col = texture(uScene, vUv).rgb;

  if (gE > 0.0) {
    // The eyes coming back: no colour at first, and the afterimage.
    float blind = exp(-gE / 3.0);
    col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))) * vec3(1.04, 1.0, 0.94), blind * 0.85);

    // Where the blast stands on the screen: its heading, against the runner's.
    vec2 u = to / max(length(to), 1.0);
    vec3 bw = normalize(vec3(u.x, capH(gE) * 600.0 / GZ_DIST, u.y));
    vec2 bdir = turnXZ(bw.xz, -gCamH);
    float pathYaw = turnHeading(gZ + LOOKAHEAD) - gCamH;
    float a0 = wrapPi(atan(bdir.x, bdir.y) - pathYaw - uPointer.x * 0.45);
    vec2 burnAt = vec2(tan(clamp(a0, -1.2, 1.2)) * 1.25, 0.02);
    vec2 db = uv - burnAt;
    float burn = exp(-dot(db, db) / 0.003) * smoothstep(0.25, 1.0, gE) * exp(-gE / 9.0) * step(abs(a0), 0.9);
    col *= 1.0 - burn * vec3(0.55, 0.75, 0.45);
  }

  // The white-out, a pulse for the fireball and a longer one for the shock.
  float flash = clamp(max(flashFirst(gE), 0.93 * flashSecond(gE)), 0.0, 1.0);
  col = mix(col, vec3(1.0), flash * 0.97);

  // The crown dissolves into light across the seam (from the second lap: the first starts in the dawn).
  float z = mod(gZ, LOOP_Z);
  float seam = smoothstep(522.0, 540.0, z) + (1.0 - smoothstep(0.0, 9.0, z)) * step(LOOP_Z, gZ);
  col = mix(col, vec3(1.0, 0.98, 0.95), clamp(seam, 0.0, 1.0) * 0.55);

  col *= 1.0 - 0.25 * dot(uv, uv);
  fragColor = vec4(col, 1.0);
}
`),
    ],
  }),
}
