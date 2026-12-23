// THE TURNBACK's rock. The Δ rock layer repeats every couple of metres, and a
// face a hundred and fifty metres wide shows that as a tint; what tells rock
// at that range is what the layer has none of: beds of different stone, the
// black run-off under a ledge, and pale scars where a block has gone.
//
// p is the face's own frame in metres (geometry/cliff.ts): left, up, along.

export const CLIFF_GLSL = /* glsl */`
void cliffFace (inout Surface s, vec3 p) {
  float px = max(fwidth(p.x), fwidth(p.y));
  float warp = vnoise(p.xy * 0.045) * 6.0;
  float bed = (p.y + p.x * 0.16 + warp) / 3.2;
  float stone = mix(hash11(floor(bed) + 40.0), hash11(floor(bed) + 41.0), smoothstep(0.8, 1.0, fract(bed)));
  float broad = vnoise(p.xy * 0.11 + 9.0);
  float grit = mix(vnoise(vec2(p.x + p.z, p.y) * 1.3), 0.5, smoothstep(0.2, 0.8, px));

  s.albedo *= (0.5 + stone * 0.75) * (0.7 + broad * 0.6) * (0.75 + grit * 0.5);
  s.albedo *= mix(vec3(1.0, 0.93, 0.84), vec3(0.86, 0.95, 1.04), stone);

  // Run-off: long black streaks, of a length and a wetness of their own.
  float wet = smoothstep(0.55, 0.8, vnoise(vec2((p.x + p.z * 0.6) * 0.55, p.y * 0.035)));
  wet *= smoothstep(0.25, 0.6, vnoise(vec2(p.x * 0.05 + 3.0, p.y * 0.06)));
  s.albedo *= 1.0 - wet * 0.6;
  s.rough = mix(s.rough, 0.32, wet * 0.7);

  float scar = smoothstep(0.74, 0.84, vnoise(vec2(p.x * 0.17 + 21.0, p.y * 0.23)));
  s.albedo *= 1.0 + scar * 0.7 * (1.0 - wet);
}
`
