// The film: the bloom pyramid, and the composite that turns the HDR scene
// into a picture the way a camera would: exposure, motion blur over the
// shutter, the lens, ACES, the print and the sensor.

import { ACES } from '@wjh/glsl/color'
import { HEAD } from './shaders'


/** Bloom: a soft-knee bright pass into the first level, then box halvings. */
export const downFrag = /* glsl */`${HEAD}
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform vec2 uOut;
uniform float uKnee;
out vec4 fragColor;

void main () {
  vec2 uv = gl_FragCoord.xy * uOut;
  vec2 o = uTexel * 0.5;
  vec3 c = (texture(uSource, uv + vec2(-o.x, -o.y)).rgb + texture(uSource, uv + vec2(o.x, -o.y)).rgb
    + texture(uSource, uv + vec2(-o.x, o.y)).rgb + texture(uSource, uv + vec2(o.x, o.y)).rgb) * 0.25;
  if (uKnee > 0.0) {
    // Nothing non-finite may enter the pyramid: one bad pixel blooms a disc.
    if (any(isnan(c)) || any(isinf(c)))
      c = vec3(0.0);
    c = clamp(c, vec3(0.0), vec3(64.0));
    float b = max(c.r, max(c.g, c.b));
    c *= smoothstep(uKnee, uKnee * 2.5, b);
  }
  fragColor = vec4(c, 1.0);
}
`

export const upFrag = /* glsl */`${HEAD}
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform vec2 uOut;
out vec4 fragColor;

void main () {
  vec2 uv = gl_FragCoord.xy * uOut;
  vec2 o = uTexel;
  vec3 c = texture(uSource, uv).rgb * 4.0;
  c += (texture(uSource, uv + vec2(o.x, 0.0)).rgb + texture(uSource, uv - vec2(o.x, 0.0)).rgb
    + texture(uSource, uv + vec2(0.0, o.y)).rgb + texture(uSource, uv - vec2(0.0, o.y)).rgb) * 2.0;
  c += texture(uSource, uv + o).rgb + texture(uSource, uv - o).rgb
    + texture(uSource, uv + vec2(o.x, -o.y)).rgb + texture(uSource, uv + vec2(-o.x, o.y)).rgb;
  fragColor = vec4(c / 16.0, 1.0);
}
`

/**
 * The film: exposure, the shutter, the lens, ACES, the print and the sensor.
 * Motion blur is the camera's own: each pixel's world point (from the depth
 * pass) is put back through the view a shutter interval earlier and the
 * picture is smeared along the difference, so it is the same on every replay
 * of the same instant. The lens always bends and fringes a little toward the
 * corners, the warp much more.
 */
export const compositeFrag = /* glsl */`${HEAD}
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uGeom;
uniform vec2 uResolution;
uniform float uExposure;
uniform float uWarp;
uniform float uTime;
uniform float uShutter;
uniform mat4 uInverse;
uniform mat4 uPrevious;
uniform vec3 uEye;
uniform vec3 uCamForward;
out vec4 fragColor;
${ACES}

vec3 tap (vec2 uv) {
  vec3 c = texture(uScene, uv).rgb;
  if (any(isnan(c)) || any(isinf(c)))
    c = vec3(0.0);
  return clamp(c, vec3(0.0), vec3(64.0)) + texture(uBloom, uv).rgb * 0.22;
}

/** How far this pixel's point has crossed the frame during the shutter, in uv. */
vec2 travel (vec2 uv) {
  vec4 far = uInverse * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(far.xyz / far.w - uEye);
  float d = texture(uGeom, uv).a;
  vec3 world = uEye + dir * (d > 0.0 ? d / max(dot(dir, uCamForward), 1e-3) : 1e4);
  vec4 before = uPrevious * vec4(world, 1.0);
  if (before.w <= 1e-4)
    return vec2(0.0);
  vec2 v = uv - (before.xy / before.w * 0.5 + 0.5);
  float len = length(v);
  return len > 0.04 ? v * (0.04 / len) : v;
}

void main () {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  float w = uWarp;
  float k = 0.03 + w * 0.22 * (1.0 + 0.5 * sin(uTime * 0.31));
  vec2 bent = 0.5 + c * (1.0 + k * r2) / (1.0 + k * 0.5);
  vec2 split = c * (0.0016 + w * 0.012) * (1.0 + r2 * 4.0);
  vec2 v = uShutter > 0.5 ? travel(uv) : vec2(0.0);
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 color = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec2 at = bent + v * ((float(i) + ign) / 6.0 - 0.5);
    color += vec3(tap(at + split).r, tap(at).g, tap(at - split).b);
  }
  color /= 6.0;
  vec2 ghost = vec2(sin(uTime * 0.23), cos(uTime * 0.17)) * 0.035 * w;
  color = mix(color, tap(bent + ghost) * vec3(0.9, 1.0, 1.08), clamp(w * 0.32, 0.0, 0.45));
  color *= uExposure;
  color = aces(color);
  // The print: colour drained toward a cold blue-grey, blacks a little milky,
  // the corners closing in.
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(luma), color, 0.72) * vec3(0.92, 0.99, 1.0) * 0.94 + vec3(0.01, 0.014, 0.016);
  color *= 1.0 - smoothstep(0.12, 0.6, r2) * (0.36 + 0.25 * w);
  vec3 shown = pow(max(color, 0.0), vec3(1.0 / 2.2));
  // The sensor: noise in the picture, not on it, heavier in the shadows, a
  // little colour in it.
  vec2 cell = gl_FragCoord.xy + fract(uTime * 7.31) * 113.0;
  float n1 = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  float n2 = fract(sin(dot(cell, vec2(39.3468, 11.135))) * 24634.6345);
  float n3 = fract(sin(dot(cell, vec2(73.156, 52.235))) * 13579.2468);
  float amount = 0.012 + 0.035 * (1.0 - smoothstep(0.0, 0.6, dot(shown, vec3(0.2126, 0.7152, 0.0722))));
  shown += ((n1 + n2 - 1.0) + vec3(-0.15, 0.0, 0.15) * (n3 - 0.5)) * amount;
  fragColor = vec4(shown, 1.0);
}
`
