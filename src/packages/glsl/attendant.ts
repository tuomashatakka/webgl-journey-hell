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
// (`attendantOn`). docs/the-attendant.md says where each one does.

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
