// THE ANNEX's walls, and what the water has done to them. `y` is the height up
// the wall in the section's own metres, `h` the height above the flood's level
// surface in the world's: the paint keeps to the floor, the stains to the
// water, which is how the dip the bay lies in shows on its walls.
//
// Tiled faces are the Δ subway tile (0.25 by 1/6 m, every other course half a
// tile along): bottle green to 2.3 m under a black course, cream over it.
// Tiles are gone in patches, more of them low down, down to the render they
// were stuck to. Over the flood stands the band it wets, under a ragged line of
// silt for every height it has stood at before. The concrete overhead leaks:
// damp round every leak, lime where it dried. Past a few centimetres a pixel
// each of these shows its mean.

export const TIDE_GLSL = /* glsl */`
void tideStains (inout Surface s, vec2 uv, float h, float far) {
  float rag = vnoise(vec2(uv.x * 0.9, 3.0)) * 0.22 + mix(vnoise(vec2(uv.x * 7.0, h * 5.0)), 0.5, far) * 0.08;
  float wet = 1.0 - smoothstep(0.05, 0.3 + rag, h);
  float silt = 1.0 - smoothstep(0.7, 1.5 + rag * 2.0, h);
  s.albedo *= mix(vec3(1.0), vec3(0.5, 0.47, 0.36), silt * 0.75);

  // Where it has stood before: a thin dark line with a pale crust over it.
  for (int i = 0; i < 3; i++) {
    float at = h - rag * 0.5 - 0.42 - float(i) * (0.38 + float(i) * 0.07);
    float crust = smoothstep(0.0, 0.015, at) * (1.0 - smoothstep(0.015, 0.09, at));
    float line = smoothstep(-0.12, 0.0, at) * (1.0 - smoothstep(0.0, 0.02, at));
    s.albedo *= 1.0 - line * 0.4 * (1.0 - far);
    s.albedo = mix(s.albedo, vec3(0.3, 0.29, 0.24), crust * 0.35 * (1.0 - far));
  }

  float slime = wet * (0.6 + 0.4 * vnoise(vec2(uv.x * 2.3, h * 1.7)));
  s.albedo = mix(s.albedo, vec3(0.012, 0.022, 0.01), slime * 0.85);
  s.rough = mix(s.rough, 0.16, wet);
}

void tideTile (inout Surface s, vec3 flat_, vec2 uv, float h) {
  float px = max(fwidth(uv.x), fwidth(uv.y));
  float far = smoothstep(0.02, 0.09, px);
  float course = floor(uv.y * 6.0);
  float along = uv.x * 4.0 + 0.5 * mod(course, 2.0);
  vec2 id = vec2(floor(along), course);
  vec2 q = vec2(fract(along), fract(uv.y * 6.0));

  // The scheme: a green dado, a black course over it, cream to the ceiling.
  float aa = max(px, 0.002);
  float over = smoothstep(-aa, aa, uv.y - 14.0 / 6.0);
  float border = smoothstep(-aa, aa, uv.y - 2.0) * (1.0 - smoothstep(-aa, aa, uv.y - 13.0 / 6.0));
  s.albedo *= mix(vec3(0.13, 0.29, 0.21), vec3(0.95, 0.9, 0.76), over);
  s.albedo *= 1.0 - border * 0.8;
  // Tiles were not all fired together.
  s.albedo *= 1.0 + (hash12(id) - 0.5) * 0.3 * (1.0 - far);

  // Run-off down from the beams' ends.
  float run = smoothstep(0.55, 0.85, vnoise(vec2(uv.x * 1.9, uv.y * 0.15))) * smoothstep(1.2, 4.6, uv.y);
  s.albedo *= mix(vec3(1.0), vec3(0.5, 0.36, 0.22), run * 0.75);

  // Gone in patches: the patch is smooth, each tile is in it or out of it.
  float patchy = vnoise(id * vec2(0.13, 0.2) + 5.0) + (hash12(id + 31.0) - 0.5) * 0.35 + (1.0 - smoothstep(0.0, 2.6, h)) * 0.1;
  float gone = step(0.83, patchy);
  float lip = min(min(q.x, 1.0 - q.x) * 0.25, min(q.y, 1.0 - q.y) / 6.0);
  vec3 render = vec3(0.2, 0.185, 0.16) * (0.6 + 0.8 * vnoise(uv * 14.0));
  s.albedo = mix(s.albedo, render * smoothstep(-0.02, 0.03, lip), gone);
  s.normal = normalize(mix(s.normal, flat_, gone));
  s.rough = mix(s.rough, 0.95, gone);

  tideStains(s, uv, h, far);
}

void tideSoffit (inout Surface s, vec2 uv) {
  float px = max(fwidth(uv.x), fwidth(uv.y));
  float far = smoothstep(0.05, 0.3, px);
  float n = vnoise(uv * 0.55) * 0.7 + vnoise(uv * 1.7 + 4.0) * 0.3;
  float damp = smoothstep(0.48, 0.62, n);
  float rim = damp * (1.0 - smoothstep(0.62, 0.7, n));
  mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  float fine = mix(vnoise(turn * uv * 5.3) * 0.5 + vnoise(uv * 13.0) * 0.3 + vnoise(turn * uv * 31.0) * 0.2, 0.5, far);
  s.albedo *= mix(vec3(1.0), vec3(0.36, 0.42, 0.36), damp * 0.85);
  s.albedo = mix(s.albedo, vec3(0.42, 0.41, 0.35), rim * smoothstep(0.3, 0.8, fine) * 0.6);
  s.rough = mix(s.rough, 0.3, damp * 0.7);
}

// A hanging sign, lit from inside: a disc for the line, the way, and a name you cannot read.
vec3 wayBoard (inout Surface s, vec2 p, float seed) {
  float px = max(fwidth(p.x), fwidth(p.y));
  float aa = max(px, 0.002);
  float disc = 1.0 - smoothstep(-aa, aa, length(p - vec2(0.86, 0.0)) - 0.1);
  vec2 a = vec2(-(p.x - 0.62), abs(p.y));
  float head = max(abs(a.x + a.y - 0.07) - 0.022, a.y - 0.085);
  float shaft = max(abs(a.x) - 0.09, a.y - 0.016);
  float arrow = 1.0 - smoothstep(-aa, aa, min(head, shaft));
  // Two lines of lettering: words as runs of strokes, their mean far off.
  float line = p.y > 0.0 ? 0.0 : 1.0;
  float ty = abs(p.y - (line < 0.5 ? 0.055 : -0.06)) / (line < 0.5 ? 0.04 : 0.024);
  float cell = p.x / (line < 0.5 ? 0.062 : 0.04);
  float ink = step(0.16, hash12(vec2(floor(cell), line + floor(seed * 40.0)))) * step(0.22, fract(cell));
  float strokes = step(0.3, vnoise(vec2(p.x * 55.0, p.y * 60.0 + seed * 90.0)));
  float text = step(ty, 1.0) * step(-0.95, p.x) * step(p.x, 0.42) * mix(ink * strokes, 0.5, smoothstep(0.008, 0.03, px));
  vec3 face = mix(vec3(0.012, 0.03, 0.09), vec3(0.8, 0.82, 0.78), clamp(arrow + text, 0.0, 1.0));
  face = mix(face, vec3(0.75, 0.32, 0.03), disc);
  float grime = 0.45 + 0.55 * vnoise(p * vec2(4.0, 7.0) + seed * 30.0);
  s.albedo = face * 0.3;
  s.rough = 0.3;
  return face * grime;
}
`
