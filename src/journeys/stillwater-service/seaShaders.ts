// The sea's program: eight Gerstner swells on a grid to the horizon, and on
// it a short chop, foam lace, whitecaps, and surf wherever it meets tile or
// the breakwater; seen from below, a Snell window.

import { breakwater, LIGHT, WARP } from './shaders'
import { SURF } from './tiledSea'
import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'


const surfMin = [ Math.min(...SURF.map(b => b[0] - b[2])), Math.min(...SURF.map(b => b[1] - b[3])) ]
const surfMax = [ Math.max(...SURF.map(b => b[0] + b[2])), Math.max(...SURF.map(b => b[1] + b[3])) ]

const surf = `const vec2 SURF_MIN = vec2(${surfMin.map(v => v.toFixed(3)).join(', ')});
const vec2 SURF_MAX = vec2(${surfMax.map(v => v.toFixed(3)).join(', ')});
const int SURF_COUNT = ${SURF.length};
const vec4 SURF[${SURF.length}] = vec4[${SURF.length}](
${SURF.map(b => `  vec4(${b.map(v => v.toFixed(3)).join(', ')})`).join(',\n')}
);`

const GERSTNER = chunk('stillwater/GERSTNER', /* glsl */`
uniform float uSwell;

// Eight swells, long to short, from the south-west. Amplitude by steepness,
// speed by deep-water dispersion. Returns displacement; normal by out.
vec3 sea (vec2 p, float dist, out vec3 normal) {
  vec3 offset = vec3(0.0);
  vec3 n = vec3(0.0, 1.0, 0.0);
  float t = uTime;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float lambda = 64.0 * pow(0.7, fi);
    float k = 6.2831853 / lambda;
    float a = 0.13 * fi * 1.7 + 0.4 + sin(fi * 2.3) * 0.5;
    vec2 dir = normalize(vec2(cos(a + 3.6), sin(a + 3.6)));
    float amp = lambda * 0.012 * uSwell * (1.0 - smoothstep(lambda * 6.0, lambda * 24.0, dist));
    float w = sqrt(9.81 * k);
    float phase = k * dot(dir, p) - w * t + fi * 1.7;
    float c = cos(phase);
    float s = sin(phase);
    float q = 0.55 / (k * max(amp, 1e-4) * 8.0);
    q = min(q, 1.0);
    offset += vec3(dir.x * q * amp * c, amp * s, dir.y * q * amp * c);
    n -= vec3(dir.x * k * amp * c, q * k * amp * s, dir.y * k * amp * c);
  }
  normal = normalize(n);
  return offset;
}
`)

export const seaVert = program({
  dialect:   '300',
  stage:     'vertex',
  precision: 'highp',
  chunks:    [
    chunk('stillwater/seaVert:0', /* glsl */`layout(location = 0) in vec3 aPosition;
// Centroid: toward the horizon a triangle is thinner than a pixel, and a
// varying taken at the pixel's centre, off the triangle, runs to infinity.
centroid out vec3 vWorld;
centroid out vec3 vNormal;
centroid out float vDist;
centroid out float vCrest;
`),
    WARP,
    GERSTNER,
    chunk('stillwater/seaVert:1', /* glsl */`
void main () {
  vec2 base = aPosition.xz;
  float dist = length(base - uEye.xz);
  vec3 n;
  vec3 offset = sea(base, dist, n);
  vec3 p = vec3(base.x + offset.x, offset.y, base.y + offset.z);
  vWorld = p;
  vNormal = n;
  vDist = length(p - uEye);
  vCrest = offset.y / max(uSwell, 0.2);
  gl_Position = uViewProjection * vec4(warpWorld(p), 1.0);
}
`),
  ],
})

export const seaFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    LIGHT,
    chunk('stillwater/seaFrag', /* glsl */`centroid in vec3 vWorld;
centroid in vec3 vNormal;
centroid in float vDist;
centroid in float vCrest;
${breakwater}
${surf}
uniform highp sampler2D uClear;
uniform vec4 uClearMap;
out vec4 fragColor;

vec2 hash22 (vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy);
}

/** Distance from a cell edge in a drifting Voronoi: 0 on the vein. */
float vein (vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y);
      vec2 o = 0.5 + 0.42 * sin(uTime * 0.3 + 6.2831 * hash22(i + g));
      float d = length(g + o - f);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      }
      else if (d < d2)
        d2 = d;
    }
  return d2 - d1;
}

/** The lace a broken sea leaves: white veins, in patches, thicker where it is churned. */
float lace (vec2 p, float churn) {
  vec2 q = p + vec2(noise2(p * 0.9), noise2(p * 0.9 + 3.7)) * 1.4;
  float a = vein(q);
  float b = vein(q * 2.3 + 5.0);
  float wa = fwidth(a) + 0.02;
  float wb = fwidth(b) + 0.02;
  float lines = max(1.0 - smoothstep(0.03, wa + 0.09 + 0.08 * churn, a), (1.0 - smoothstep(0.0, wb + 0.04, b)) * 0.55);
  float clump = smoothstep(0.42, 0.7, noise2(p * 0.17 + vec2(uTime * 0.02, 0.0)) + churn * 0.6);
  return lines * clump;
}

/** Plan distance to the nearest tiled block in the water; far from all of them, just far. */
float shoreAt (vec2 p) {
  float d = 1e4;
  if (any(lessThan(p, SURF_MIN - 40.0)) || any(greaterThan(p, SURF_MAX + 40.0)))
    return d;
  for (int i = 0; i < SURF_COUNT; i++) {
    vec2 q = abs(p - SURF[i].xy) - SURF[i].zw;
    d = min(d, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0));
  }
  return d;
}

void main () {
  vec3 p = vWorld;
  // Never inside the flume: the trough and the tube are always clear of the sea.
  ivec2 cell = ivec2(floor((p.xz - uClearMap.xy) * uClearMap.z));
  ivec2 size = textureSize(uClear, 0);
  if (all(greaterThanEqual(cell, ivec2(0))) && all(lessThan(cell, size))) {
    vec2 clear = texelFetch(uClear, cell, 0).rg;
    if (p.y > clear.x && p.y < clear.y)
      discard;
  }
  vec3 V = normalize(uEye - p);
  float detail = 1.0 - smoothstep(30.0, 260.0, vDist);
  vec2 q = p.xz * 0.45;
  vec2 ripple = vec2(noise2(q + uTime * 0.5) - noise2(q + vec2(0.6, uTime * 0.5)),
    noise2(q * 1.7 - uTime * 0.4) - noise2(q * 1.7 + vec2(0.0, 0.6) - uTime * 0.4));
  // A short chop over the swell: the sea is never still enough to mirror.
  vec2 r = p.xz * 1.6;
  ripple += vec2(noise2(r + uTime * 0.9) - noise2(r + vec2(0.5, uTime * 0.9)),
    noise2(r * 1.3 - uTime * 0.8) - noise2(r * 1.3 + vec2(0.0, 0.5) - uTime * 0.8)) * 0.6 * detail;
  vec3 N = normalize(vNormal + vec3(ripple.x, 0.0, ripple.y) * 0.6 * detail);
  vec3 color;
  if (!gl_FrontFacing && uEye.y < p.y) {
    // From below: the bright window overhead, mirror-dark outside it.
    float up = -V.y;
    float window = smoothstep(0.6, 0.72, up);
    vec3 bent = refract(-V, -N, 1.33);
    vec3 through = dot(bent, bent) > 1e-4 ? skyAt(normalize(bent), 2.0) * 0.55 : DEEP;
    color = mix(DEEP * 1.6, through, window) * lapGrade();
  }
  else {
    float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
    vec3 R = reflect(-V, N);
    R.y = abs(R.y);
    vec3 sky = skyAt(R, 0.5) * lapGrade();
    // No sun gets through: where it would glint, a dull sheen.
    float glint = pow(max(dot(R, uSunDir), 0.0), 24.0) * 0.5 * detail;
    vec3 body = DEEP * skyLight(vec3(0.0, 1.0, 0.0)) * 2.6 * lapGrade();
    body += vec3(0.02, 0.09, 0.08) * smoothstep(0.2, 1.2, vCrest) * max(dot(uSunDir, -V) + 0.4, 0.0);
    float torn = noise2(p.xz * 0.12 + vec2(uTime * 0.3, -uTime * 0.2)) * 0.6 + noise2(p.xz * 0.9 - uTime * 0.3) * 0.4 * detail;
    float foam = smoothstep(1.1, 1.6, vCrest + torn * 0.7) * smoothstep(0.3, 0.6, torn);
    // Surf where the swell runs up the breakwater's armour, thinning seaward.
    float along = smoothstep(BW_NORTH + 2.0, BW_NORTH - 4.0, p.z) * smoothstep(BW_SOUTH - 10.0, BW_SOUTH + 2.0, p.z);
    float wash = exp(-max(p.x - BW_SURF, 0.0) * 0.45) * along;
    float churn = noise2(p.xz * vec2(0.7, 0.35) + vec2(-uTime * 0.6, uTime * 0.15)) * 0.6 + noise2(p.xz * 2.2 - uTime * 0.9) * 0.4;
    foam = max(foam, wash * smoothstep(0.35, 0.75, churn + vCrest * 0.25 + wash * 0.3));
    // Against tile it breaks white and leaves lace far out round it; the open
    // sea laces in drifting patches and whitecaps on the crests.
    float shore = shoreAt(p.xz);
    float surf = exp(-max(shore, 0.0) * 0.7);
    foam = max(foam, surf * smoothstep(0.3, 0.7, churn + vCrest * 0.3 + surf * 0.25));
    float laced = detail > 0.0 ? lace(p.xz * 0.32, surf + wash) * detail * (0.5 + 0.5 * smoothstep(0.0, 1.0, vCrest + 0.6)) : 0.0;
    foam = max(foam, laced * (0.55 + 0.45 * exp(-max(shore, 0.0) * 0.08)));
    foam = max(foam, smoothstep(1.45, 1.9, vCrest + torn * 0.5) * 0.7);
    // The overcast in it is dull: a rough, dark sea gives back little of the sky.
    color = body * (1.0 - fresnel) + sky * fresnel * 0.3 + uSunColor * glint * lapGrade();
    color = mix(color, skyLight(vec3(0.0, 1.0, 0.0)) * 1.05 * lapGrade(), foam * 0.88);
  }
  // The sea's own troughs lie under the mean level, not under water: seen from
  // above there is no murk before them. Eased in as the eye comes up through it.
  float level = mix(p.y, max(p.y, 0.0), smoothstep(0.0, 1.0, uEye.y));
  fragColor = vec4(sceneOut(fogged(color, vec3(p.x, level, p.z), vDist)), 1.0);
}
`),
  ],
})
