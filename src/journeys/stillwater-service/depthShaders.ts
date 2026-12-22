// The depth pass and what reads it. Every opaque surface writes its view
// normal and its true linear depth, taken from the rasterized (so warped)
// depth, so it agrees with the picture on every lap. Ambient occlusion is
// then gathered from it at half size, blurred without bleeding across edges,
// and multiplied into the scene. (The lens's motion blur reads the scene's own
// depth: look.ts.)

import { SECTION } from './route'
import { LIGHT } from './shaders'
import { chunk } from '𐕣/glsl/chunk'
import { program } from '𐕣/glsl/program'


/** The camera's clip planes, shared by the projection and every depth read. */
export const CLIP = { near: 0.05, far: 30000 } as const

/** Occlusion: the world radius it reaches, and the range past which the fog has it. */
const AO = { radius: 0.7, from: 45, to: 90 } as const

const linear = chunk('stillwater/linear', /* glsl */`
float linearDepth (float z) {
  float n = ${f(CLIP.near)};
  float f = ${f(CLIP.far)};
  return 2.0 * n * f / (f + n - (z * 2.0 - 1.0) * (f - n));
}
`)

/**
 * A nearest tap of a picture that fills the corner of its texture (the targets
 * are allocated once, 𐕣/gl/viewRect): the texel under picture uv `uv`, held to
 * the picture's own edge, found by integer arithmetic on the picture's size
 * `size` so that it is the texel a texture of exactly that size would give,
 * which a uv scaled into a larger texture cannot promise where a tap sits on
 * the line between two texels (a half-size tap of a full-size picture always does).
 */
const CORNER = chunk('stillwater/corner', /* glsl */`
vec4 cornerAt (sampler2D s, vec2 uv, vec2 size) {
  ivec2 texel = clamp(ivec2(floor(uv * size)), ivec2(0), ivec2(size) - 1);
  return texelFetch(s, texel, 0);
}
`)

/** Rooms, props, supports: whatever the ending has not yet taken. */
export const worldDepthFrag = prepass('', '  dissolve(p, vDist);')

/** The flume's shell and flanges; the clear tube is not a surface to occlude with. */
export const flumeDepthFrag = prepass('in vec4 vRidge;', `  dissolve(p, vDist);
  if (floor(vRidge.w + 0.5) == ${SECTION.acrylic}.0)
    discard;`)

/** The sea, kept out of the flume exactly as the colour pass keeps it out. */
export const seaDepthFrag = prepass(`uniform highp sampler2D uClear;
uniform vec4 uClearMap;`, `  ivec2 cell = ivec2(floor((p.xz - uClearMap.xy) * uClearMap.z));
  ivec2 size = textureSize(uClear, 0);
  if (all(greaterThanEqual(cell, ivec2(0))) && all(lessThan(cell, size))) {
    vec2 clear = texelFetch(uClear, cell, 0).rg;
    if (p.y > clear.x && p.y < clear.y)
      discard;
  }`, 'centroid ')

/**
 * Twelve cosine-weighted taps in the hemisphere over each pixel, turned per
 * pixel by interleaved gradient noise (no clock: a held frame is the same
 * frame), each counted when the surface seen there stands in front of it and
 * within reach.
 */
export const ssaoFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    CORNER,
    chunk('stillwater/ssaoFrag', /* glsl */`uniform sampler2D uGeom;
uniform vec2 uGeomSize;
uniform vec2 uProj;
uniform vec2 uOut;
out vec4 fragColor;


vec3 viewAt (vec2 uv, float d) {
  vec2 ndc = uv * 2.0 - 1.0;
  return vec3(ndc.x * d / uProj.x, ndc.y * d / uProj.y, -d);
}

void main () {
  vec2 uv = gl_FragCoord.xy * uOut;
  vec4 g = cornerAt(uGeom, uv, uGeomSize);
  float d = g.a;
  if (d <= 0.0 || d > ${f(AO.to)}) {
    fragColor = vec4(1.0, d, 0.0, 1.0);
    return;
  }
  if (dot(g.xyz, g.xyz) < 0.25 || any(isnan(g))) {
    fragColor = vec4(1.0, d, 0.0, 1.0);
    return;
  }
  vec3 P = viewAt(uv, d);
  vec3 N = normalize(g.xyz);
  vec3 T = normalize(cross(N, abs(N.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 B = cross(N, T);
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float occ = 0.0;
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float a = (fi + ign) * 2.3999632;
    float r = sqrt((fi + 0.5) / 12.0);
    vec3 dir = T * (cos(a) * r) + B * (sin(a) * r) + N * sqrt(1.0 - r * r);
    float reach = ${f(AO.radius)} * mix(0.12, 1.0, fract(fi * 0.618034 + ign));
    vec3 S = P + dir * reach;
    vec2 suv = vec2(S.x * uProj.x, S.y * uProj.y) / -S.z * 0.5 + 0.5;
    float sd = cornerAt(uGeom, suv, uGeomSize).a;
    if (sd <= 0.0)
      continue;
    float range = smoothstep(0.0, 1.0, ${f(AO.radius)} / max(abs(d - sd), 1e-3));
    occ += step(0.025 + d * 0.0015, -S.z - sd) * range;
  }
  float ao = 1.0 - occ / 12.0;
  fragColor = vec4(isnan(ao) ? 1.0 : ao, d, 0.0, 1.0);
}
`),
  ],
})

/** A 4 x 4 blur that only averages across similar depths. */
export const aoBlurFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    CORNER,
    chunk('stillwater/aoBlurFrag', /* glsl */`uniform sampler2D uAo;
uniform vec2 uAoSize;
uniform vec2 uTexel;
uniform vec2 uOut;
out vec4 fragColor;


void main () {
  vec2 uv = gl_FragCoord.xy * uOut;
  vec2 c = cornerAt(uAo, uv, uAoSize).rg;
  float sum = 0.0;
  float weight = 0.0;
  for (int y = 0; y < 4; y++)
    for (int x = 0; x < 4; x++) {
      vec2 t = cornerAt(uAo, uv + (vec2(x, y) - 1.5) * uTexel, uAoSize).rg;
      float w = exp(-abs(t.y - c.y) / (0.03 * c.y + 0.05));
      sum += t.x * w;
      weight += w;
    }
  fragColor = vec4(sum / max(weight, 1e-4), c.y, 0.0, 1.0);
}
`),
  ],
})

/**
 * Multiplied into the resolved scene (blend DST_COLOR, ZERO): the blurred
 * occlusion, taken from the nearest of its four half-size texels in depth so
 * it does not halo round silhouettes, and faded out where the fog takes over.
 */
export const aoApplyFrag = program({
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  chunks:    [
    CORNER,
    chunk('stillwater/aoApplyFrag', /* glsl */`uniform sampler2D uGeom;
uniform sampler2D uAo;
uniform vec2 uGeomSize;
uniform vec2 uAoSize;
uniform vec2 uAoTexel;
uniform vec2 uOut;
out vec4 fragColor;


void main () {
  vec2 uv = gl_FragCoord.xy * uOut;
  float d = cornerAt(uGeom, uv, uGeomSize).a;
  if (d <= 0.0) {
    fragColor = vec4(1.0);
    return;
  }
  float ao = 1.0;
  float best = 1e9;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i % 2), float(i / 2)) - 0.5;
    vec2 t = cornerAt(uAo, uv + o * uAoTexel, uAoSize).rg;
    float diff = abs(t.y - d);
    if (diff < best) {
      best = diff;
      ao = t.x;
    }
  }
  float fade = 1.0 - smoothstep(${f(AO.from)}, ${f(AO.to)}, d);
  ao = isnan(ao) ? 1.0 : clamp(ao, 0.0, 1.0);
  fragColor = vec4(vec3(mix(1.0, max(ao * ao, 0.15), fade)), 1.0);
}
`),
  ],
})

/** `sampled` is how the vertex stage declares the varyings, which has to match. */
function prepass (decl: string, body: string, sampled = ''): string {
  return program({
    dialect:   '300',
    stage:     'fragment',
    precision: 'highp',
    chunks:    [
      LIGHT,
      linear,
      chunk('stillwater/prepass', /* glsl */`uniform mat4 uView;
${sampled}in vec3 vWorld;
${sampled}in vec3 vNormal;
${sampled}in float vDist;
${decl}
out vec4 fragColor;

void main () {
  vec3 p = vWorld;
${body}
  vec3 n = mat3(uView) * (dot(vNormal, vNormal) > 1e-12 ? normalize(vNormal) : vec3(0.0, 1.0, 0.0));
  vec3 toEye = -(uView * vec4(p, 1.0)).xyz;
  if (dot(n, toEye) < 0.0)
    n = -n;
  fragColor = vec4(n, linearDepth(gl_FragCoord.z));
}
`),
    ],
  })
}

function f (x: number): string {
  return x.toFixed(4)
}
