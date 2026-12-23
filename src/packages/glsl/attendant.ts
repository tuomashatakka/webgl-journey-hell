// The attendant: the one figure every journey has in common.
//
// A man, or the shape of one: tall, narrow, in a long coat, his arms straight
// down and a little too long, standing still and turned to whoever is looking.
// He is only ever a silhouette, a long way off, somewhere the route does not
// go, and he is not there the second time. This is his outline, so that he is
// the same man in every journey: a signed distance on the plane he stands in,
// in metres, his feet at the origin and the top of his head 1.91 m up.
//
// A journey draws him where it wants him, on a plane that faces the eye
// (`attendantOn`), torn where the picture lets go of him (`attendantTorn`). A
// rasterized journey stands the same outline up as a quad (𐕣/gl/attendant).
// docs/the-attendant.md says where each one does.

import { chunk } from './chunk'


export const ATTENDANT = chunk('figure/attendant', /* glsl */`
float attendantSeg (vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
}

// His outline, under zero inside it. q is across and up from between his feet, in metres.
float sdAttendant (vec2 q) {
  vec2 m = vec2(abs(q.x), q.y);
  // The head, a little long, and the neck.
  float d = length((q - vec2(0.0, 1.79)) * vec2(1.0, 0.84)) - 0.1;
  d = min(d, attendantSeg(q, vec2(0.0, 1.6), vec2(0.0, 1.7)) - 0.045);
  // The coat: the shoulders, and straight down to the shin.
  float w = mix(0.2, 0.235, clamp((q.y - 0.42) / 1.1, 0.0, 1.0)) - 0.09 * clamp((q.y - 1.47) / 0.11, 0.0, 1.0);
  d = min(d, max(m.x - w, max(0.42 - q.y, q.y - 1.585)));
  // The arms, straight down.
  d = min(d, attendantSeg(m, vec2(0.235, 1.5), vec2(0.265, 0.7)) - 0.047);
  // The legs, together, and the shoes.
  d = min(d, attendantSeg(m, vec2(0.075, 0.45), vec2(0.07, 0.06)) - 0.062);
  d = min(d, attendantSeg(m, vec2(0.07, 0.035), vec2(0.1, 0.03)) - 0.04);
  return d;
}

// How much of a ray he covers, standing with his feet at 'at', 'tall' times
// life size, turned to the eye: none where the ray misses him or reaches
// something else first ('reach'). px is what a pixel takes of a metre, one
// metre off, for his edge. Leaves how far off he is in 'far'.
float attendantOn (vec3 ro, vec3 rd, vec3 at, float tall, float reach, float px, out float far) {
  vec2  toEye = ro.xz - at.xz;
  float len   = length(toEye);
  far = 0.0;
  if (len < 1e-3) return 0.0;
  vec2  n   = toEye / len;
  float den = dot(rd.xz, n);
  if (den > -1e-4) return 0.0;
  far = -len / den;
  if (far > reach) return 0.0;
  vec3  h  = ro + rd * far;
  vec2  q  = vec2(dot(h.xz - at.xz, vec2(-n.y, n.x)), h.y - at.y) / tall;
  float aa = px * far / tall;
  return 1.0 - smoothstep(-aa, aa, sdAttendant(q));
}
`)

export const ATTENDANT_TORN = chunk('figure/attendant torn', /* glsl */`
float attendantHash (float n) { return fract(sin(mod(n, 997.0) * 12.9898) * 43758.5453); }

// His outline with the picture losing hold of it: 'tear' of 0 is the man, and
// toward 1 he comes apart in slices, thrown sideways and dropped, a new set
// with every tick.
float sdAttendantTorn (vec2 q, float tear, float tick) {
  if (tear > 0.0) {
    float h = attendantHash(floor(q.y * 13.0) + tick * 31.0);
    if (fract(h * 17.3) < tear * tear) return 1.0;
    q.x += (h - 0.5) * tear * 1.6;
  }
  return sdAttendant(q);
}

// attendantOn, torn.
float attendantTorn (vec3 ro, vec3 rd, vec3 at, float tall, float reach, float px, float tear, float tick, out float far) {
  vec2  toEye = ro.xz - at.xz;
  float len   = length(toEye);
  far = 0.0;
  if (len < 1e-3 || tear >= 1.0) return 0.0;
  vec2  n   = toEye / len;
  float den = dot(rd.xz, n);
  if (den > -1e-4) return 0.0;
  far = -len / den;
  if (far > reach) return 0.0;
  vec3  h  = ro + rd * far;
  vec2  q  = vec2(dot(h.xz - at.xz, vec2(-n.y, n.x)), h.y - at.y) / tall;
  float aa = px * far / tall;
  return 1.0 - smoothstep(-aa, aa, sdAttendantTorn(q, tear, tick));
}

// Him over a picture: black, in 'air' of density 'den' as far as he stands.
vec3 attendantOver (vec3 col, vec3 air, float den, float far, float cover) {
  return mix(col, mix(air, vec3(0.003, 0.003, 0.004), exp(-far * den)), cover);
}
`, [ ATTENDANT ])
