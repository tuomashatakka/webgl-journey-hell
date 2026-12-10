// What is on the glass: between the picture and whoever is looking at it, in
// screen space, drawn over the finished picture.

export const glassGlsl = /* glsl */`
  float sdSeg2 (vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a, ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
  }

  // Something small on the glass, between the picture and whoever is looking
  // at it. It walks in four darts, stops, and then it is not there. uGlitch.y
  // is how far through its time it is; uSpot is where it starts (xy, in
  // heights of the picture from its middle), its heading (z) and how far it
  // goes (w). A body in three parts and six legs, a hundredth of the picture
  // long: it is on the glass, so it is sharp, black, and has a little of its
  // own shadow.
  vec3 crawler (vec3 col, vec2 uv) {
    float k    = min(uGlitch.y * 1.25, 1.0) * 4.0;
    float go   = (floor(k) + smoothstep(0.0, 0.45, fract(k))) * 0.25;
    float busy = step(0.02, fract(k)) * step(fract(k), 0.45) * step(k, 3.99);
    vec2  dir  = vec2(cos(uSpot.z), sin(uSpot.z));
    vec2  at   = uSpot.xy + dir * go * uSpot.w + vec2(-dir.y, dir.x) * 0.012 * sin(go * 11.0);
    vec2  q    = uv - at;
    q = vec2(dot(q, dir), dir.x * q.y - dir.y * q.x) / 0.0105;
    if (dot(q, q) > 9.0) return col;
    float d = length((q - vec2(-0.3, 0.0)) * vec2(1.0, 1.8)) - 0.72;
    d = min(d, length(q - vec2(0.55, 0.0)) - 0.3);
    d = min(d, length(q - vec2(0.93, 0.0)) - 0.2);
    vec2 m = vec2(q.x, abs(q.y));
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float x0 = 0.6 - 0.42 * fi;
      float sw = 0.2 * busy * sin(gT * 55.0 + fi * PI + (q.y < 0.0 ? PI : 0.0));
      vec2  kn = vec2(x0 + 0.3 * (1.0 - fi) + 0.5 * sw, 0.72);
      vec2  ft = vec2(kn.x + 0.16 * (1.0 - fi) + sw, 1.3);
      d = min(d, min(sdSeg2(m, vec2(x0, 0.2), kn) - 0.055, sdSeg2(m, kn, ft) - 0.035));
    }
    col *= 1.0 - 0.3 * exp(-max(d, 0.0) * 2.2);
    return mix(col, vec3(0.0015), 1.0 - smoothstep(-0.09, 0.09, d));
  }
`

// perf: once a pixel and only during the slip: a rejection by a square, then
// three ellipses and six segments. No map.
