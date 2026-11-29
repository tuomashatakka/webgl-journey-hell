import { ACES } from '@wjh/glsl/color'
import { HASH12 } from '@wjh/glsl/hash'
import { HEADER } from './header'

// --- post chain ---------------------------------------------------------------------

export const postVert = HEADER + /* glsl */`
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main () {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

/**
 * First bloom level: a soft-knee bright pass with a 13-tap downsample (Jimenez,
 * "Next Generation Post Processing in Call of Duty: Advanced Warfare", 2014),
 * which is what stops a single hot pixel from blinking as the train moves.
 */
export const bloomDownFrag = HEADER + /* glsl */`
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uThreshold;   // < 0 for plain downsample levels
uniform float uDecode;      // 1 when the source is the Reinhard-encoded LDR fallback
out vec4 fragColor;

vec3 fetch (vec2 uv) {
  vec3 c = texture(uSrc, uv).rgb;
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

/** Tent-filter upsample, added onto the level above. */
export const bloomUpFrag = HEADER + /* glsl */`
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uRadius;
out vec4 fragColor;
void main () {
  vec2 t = uTexel * uRadius;
  vec3 c = texture(uSrc, vUv + vec2(-t.x, -t.y)).rgb
    + texture(uSrc, vUv + vec2(0.0, -t.y)).rgb * 2.0
    + texture(uSrc, vUv + vec2(t.x, -t.y)).rgb
    + texture(uSrc, vUv + vec2(-t.x, 0.0)).rgb * 2.0
    + texture(uSrc, vUv).rgb * 4.0
    + texture(uSrc, vUv + vec2(t.x, 0.0)).rgb * 2.0
    + texture(uSrc, vUv + vec2(-t.x, t.y)).rgb
    + texture(uSrc, vUv + vec2(0.0, t.y)).rgb * 2.0
    + texture(uSrc, vUv + vec2(t.x, t.y)).rgb;
  fragColor = vec4(c / 16.0, 1.0);
}
`

/**
 * The composite: exposure, a radial speed blur, chromatic aberration, bloom,
 * ACES, vignette, grain, the power cuts. Everything that is a property of the
 * picture rather than of a surface.
 */
export const compositeFrag = HEADER + /* glsl */`
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec4 uDecay;
uniform vec4 uRide;
uniform float uTime;
uniform float uExposure;
uniform float uDecode;
uniform float uHeavy;
uniform vec2 uAspect;
out vec4 fragColor;

${HASH12}

vec3 fetch (vec2 uv) {
  vec3 c = texture(uScene, uv).rgb;
  if (uDecode > 0.5) c = c / max(1.0 - c, 1e-3);
  return c;
}

// Narkowicz's fitted ACES curve.
${ACES}

void main () {
  vec2 c = vUv - 0.5;
  float r = length(c * uAspect);

  // Speed: a radial smear that only touches the edges of the frame, the way
  // the eye loses the periphery and keeps the vanishing point.
  float speed = clamp(uRide.x / 26.0, 0.0, 1.0);
  float amount = speed * speed * smoothstep(0.18, 0.75, r) * 0.045;
  int taps = uHeavy > 0.5 ? 7 : 3;
  vec3 col = vec3(0.0);
  float wsum = 0.0;
  float ca = (0.0009 + uDecay.z * 0.006) * (0.4 + speed);
  for (int i = 0; i < 7; i++) {
    if (i >= taps) break;
    float k = float(i) / float(max(taps - 1, 1));
    vec2 uv = vUv - c * amount * k;
    vec3 s;
    s.r = fetch(uv + c * ca).r;
    s.g = fetch(uv).g;
    s.b = fetch(uv - c * ca).b;
    float w = 1.0 - k * 0.6;
    col += s * w;
    wsum += w;
  }
  col /= wsum;

  col += texture(uBloom, vUv).rgb * (0.075 + uDecay.z * 0.05);
  col *= uExposure;

  // Power cuts, arriving a lap at a time, on a 15 Hz clock so they read as a
  // supply fault rather than as an animation.
  col *= 1.0 - uDecay.y * 0.35 * step(0.965, hash12(vec2(floor(mod(uTime, 997.0) * 15.0), 3.0)));

  col = aces(col);
  col *= 1.0 - smoothstep(0.42, 1.05, r) * (0.42 + speed * 0.2);

  // Rot reaches the grade last.
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, vec3(lum) * vec3(1.02, 1.0, 0.96), uDecay.z * 0.55);

  col = pow(col, vec3(1.0 / 2.2));
  col += (hash12(gl_FragCoord.xy + fract(uTime * 7.13) * 91.0) - 0.5) * 0.02;
  fragColor = vec4(col, 1.0);
}
`

// --- the hover preview -----------------------------------------------------------------
