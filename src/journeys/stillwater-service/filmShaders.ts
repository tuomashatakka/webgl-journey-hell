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

/** The film: exposure, bloom, ACES, and what the warp does to the picture. */
export const compositeFrag = /* glsl */`${HEAD}
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uResolution;
uniform float uExposure;
uniform float uWarp;
uniform float uTime;
out vec4 fragColor;
${ACES}

vec3 tap (vec2 uv) {
  vec3 c = texture(uScene, uv).rgb;
  if (any(isnan(c)) || any(isinf(c)))
    c = vec3(0.0);
  return clamp(c, vec3(0.0), vec3(64.0)) + texture(uBloom, uv).rgb * 0.22;
}

void main () {
  vec2 uv = gl_FragCoord.xy / uResolution;
  vec2 c = uv - 0.5;
  float r2 = dot(c, c);
  float w = uWarp;
  vec2 bent = 0.5 + c * (1.0 + w * 0.22 * r2 * (1.0 + 0.5 * sin(uTime * 0.31)));
  vec2 split = c * w * 0.012 * (1.0 + r2 * 4.0);
  vec3 color = vec3(tap(bent + split).r, tap(bent).g, tap(bent - split).b);
  vec2 ghost = vec2(sin(uTime * 0.23), cos(uTime * 0.17)) * 0.035 * w;
  color = mix(color, tap(bent + ghost) * vec3(0.9, 1.0, 1.08), clamp(w * 0.32, 0.0, 0.45));
  color *= uExposure;
  color = aces(color);
  // The print: colour drained toward a cold blue-grey, blacks gone milky, the
  // corners closing in.
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(luma), color, 0.72) * vec3(0.92, 0.99, 1.0) * 0.93 + vec3(0.014, 0.019, 0.022);
  color *= 1.0 - smoothstep(0.12, 0.6, r2) * (0.42 + 0.25 * w);
  float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453);
  color += (grain - 0.5) * 0.03;
  fragColor = vec4(pow(max(color, 0.0), vec3(1.0 / 2.2)), 1.0);
}
`
