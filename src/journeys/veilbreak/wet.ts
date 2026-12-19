// What a pool on the floor gives back: the city itself. A scene pass over the
// HDR picture, before the film. The scene (shader.ts) cannot march a second
// ray for every pool, so it leaves the reflection of what stands in the city
// to this pass and says where: in the picture's alpha, how much a pool gives
// back (Fresnel and the occlusion of the lobe, through the air it is seen
// across; less than nought under the concourse's roof, where it lies calmer),
// and everywhere else one more than how far off what is seen is.
//
// A pool lies on the floor (y = 0), so the pass finds the point from the ray
// through its pixel, tilts the mirror by the same swell the scene rippled it
// with (sky.ts's tideNormal, at the same place in the world) and walks the
// reflected ray out through the picture, a step longer each time, until it
// passes behind what the picture shows there: then, a few halvings later, that
// is what the pool shows. A ray that leaves the picture or runs out of steps
// shows what the picture has where its direction leaves it, past everything:
// the veil, mostly, or the roof. Where a pool reflects nothing (no alpha, or a
// frame the scene has turned round) the pass returns its input.

import type { EffectSpec } from '𐕣/journey/render'
import { cameraRay } from '𐕣/glsl/camera'
import { chunk } from '𐕣/glsl/chunk'
import { HASH21 } from '𐕣/glsl/hash'
import { valueNoise2 } from '𐕣/glsl/noise'
import { program } from '𐕣/glsl/program'
import { eyeGlsl } from './glsl/eye'
import { tideGlsl } from './glsl/sky'
import type { VeilbreakView } from './kinematics'
import { VEILBREAK_LAP } from './timeline'


const WET_SOURCE = /* glsl */`
const float LAP = ${VEILBREAK_LAP.toFixed(1)};

// How many steps the reflected ray takes across the picture, and how many halvings close on what it passed behind.
const int WET_STEPS = 24;
const int WET_HALVE = 4;

// The camera's own basis and lens, for the pixel and for any point of the city.
vec3  gFwd, gRgt, gUp;
float gFocal;

// Where a point (from the eye) is in the picture, 0..1 across and up.
vec2 seen (vec3 q) {
  return (vec2(dot(q, gRgt), dot(q, gUp)) * gFocal / max(dot(q, gFwd), 1e-3) * iResolution.y + 0.5 * iResolution.xy) / iResolution.xy;
}

// How far off what the picture shows at f is: the floor, and anything else that is not a depth, is past everything.
float depthAt (vec4 s) {
  return s.a >= 1.0 ? s.a - 1.0 : 1e9;
}

void main () {
  vec4 c = texture(uScene, vUv);
  fragColor = c;
  if (c.a >= 1.0 || abs(c.a) < 1e-3) return;

  gT = mod(iTime, 3600.0);
  gFocal = lensFocal(uLost * uLost, 0.0);
  vec2  uv    = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
  float yaw   = uLook.x + uPointer.x * 0.5;
  float pitch = uLook.y + uPointer.y * 0.3;
  ${cameraRay({ yaw: 'yaw', pitch: 'pitch', roll: 'uLook.z', focal: 'gFocal', indent: 2 })}
  gFwd = fwd;
  gRgt = rgt;
  gUp  = up;
  if (rd.y > -1e-3) return;

  // The water: a pool on the floor or the tide, how much it gives back, where
  // the ray meets it, and its surface as the scene rippled it there.
  float sea  = step(0.5, abs(c.a));
  float give = 2.0 * (abs(c.a) - 0.5 * sea);
  float tF   = (sea * uRot.y - uEye.y) / rd.y;
  if (tF <= 0.0) return;
  vec3  P    = rd * tF;
  float lap  = floor(uTrack.w - uTrack.x / LAP + 0.5);
  vec2  at   = vec2(uEye.x, lap * LAP + uTrack.x) + P.xz;
  vec3  rip  = tideNormal(at * (0.9 + 0.1 * sea), tF);
  float calm = (c.a < 0.0 ? 0.07 : 0.2) * (1.0 - smoothstep(0.03, 0.12, tF / (gFocal * iResolution.y)));
  vec3  r    = reflect(rd, sea > 0.5 ? rip : normalize(vec3(rip.x * calm, 1.0, rip.z * calm)));
  r.y = max(r.y, 0.002);

  // Out along the reflected ray, until it passes behind what the picture shows.
  float s0  = 0.0;
  float s   = 0.2 + 0.01 * tF;
  float got = 0.0;
  vec3  hit = vec3(0.0);
  for (int i = 0; i < WET_STEPS; i++) {
    vec3 q = P + r * s;
    if (dot(q, gFwd) < 0.05) break;
    vec2 f = seen(q);
    if (f.x < 0.0 || f.x > 1.0 || f.y < 0.0 || f.y > 1.0) break;
    vec4  sc  = texture(uScene, f);
    float dep = depthAt(sc);
    if (length(q) > dep && length(q) - dep < 0.6 + 0.04 * dep + (s - s0)) {
      float a = s0, b = s;
      for (int k = 0; k < WET_HALVE; k++) {
        float m  = 0.5 * (a + b);
        vec3  qm = P + r * m;
        vec2  fm = seen(qm);
        vec4  sm = texture(uScene, fm);
        if (length(qm) > depthAt(sm)) { b = m; f = fm; sc = sm; }
        else a = m;
      }
      vec2 e = min(f, 1.0 - f);
      hit = sc.rgb;
      got = smoothstep(0.0, 0.08, min(e.x, e.y));
      break;
    }
    s0 = s;
    s  = s * 1.25 + 0.1;
  }

  // Past everything: what the picture has where the ray's direction leaves
  // it, or along its top; the air where that is a pool itself.
  float zf = dot(r, gFwd);
  vec2  fi = clamp(zf > 0.02 ? seen(r) : vec2(0.5, 1.0), vec2(0.004), vec2(0.996));
  vec4  fa = texture(uScene, fi);
  vec3  far = fa.a >= 1.0 ? (fa.rgb + texture(uScene, clamp(fi + vec2(0.012, -0.008), vec2(0.004), vec2(0.996))).rgb + texture(uScene, clamp(fi - vec2(0.012, 0.008), vec2(0.004), vec2(0.996))).rgb) / 3.0 : uAir.rgb;

  fragColor = vec4(c.rgb + give * mix(far, hit, got), c.a);
}
`

/** The pools' reflection of the city, before the film: only with heavy effects (the scene gives it nothing to do without), and not once the walk has stopped and the picture comes apart. */
export const veilbreakWet: EffectSpec<VeilbreakView> = {
  name:    'veilbreak/wet',
  stage:   'scene',
  enabled: ({ heavy, custom }) => {
    const end = custom?.uEnd
    return heavy > 0.5 && !((Array.isArray(end) ? end[0] : Number(end ?? 0)) > 0)
  },
  fragment: program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      chunk('veilbreak/wet:head', /* glsl */`in vec2 vUv;
uniform sampler2D uScene;
uniform vec2  iResolution;
uniform float iTime;
uniform vec2  uPointer;
uniform vec4  uTrack;
uniform vec2  uEye;
uniform vec4  uRot;
uniform vec3  uLook;
uniform vec4  uAir;
uniform float uLost;
out vec4 fragColor;
float gT;
`),
      HASH21,
      chunk('veilbreak/wet:noise', valueNoise2('hash21')),
      chunk('veilbreak/eye', eyeGlsl),
      chunk('veilbreak/tide', tideGlsl),
      chunk('veilbreak/wet:main', WET_SOURCE),
    ],
  }),
}

// perf: a pixel that is not a still pool pays one fetch. A pool pays the
// camera's basis, one swell (six value noises), at most WET_STEPS (24) fetches
// out along its reflected ray and WET_HALVE (4) more to close on what it
// passed behind, and three for what is past everything: no map, no march of
// the city. Skipped without heavy effects and once the picture comes apart.
