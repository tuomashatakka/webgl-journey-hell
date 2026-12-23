// THE DIVING WELL (the one tiled hall over eight metres high): what stands in
// it, what lights it, and the air that is blown up through it. The geometry
// goes ahead of the fittings, which call it; the light needs the water and the
// distance fades, so it is a piece of its own.

/** The tower, the springboards and the lamps' bezels, in the map. */
export const wellGlsl = `  // --- the diving well ------------------------------------------------------

  // The tower stands astride the walked line at WELL_TZ, its piers WELL_PIER off
  // it, the high platform across both and a low one out to each side. A pair of
  // springboards stands WELL_BX off the line at the shallow end. The lamps are
  // set in both side walls every WELL_LAMP, on one level a metre under the
  // first lap's water. Heights are level ones, over the floor at the entry: the
  // floor falls 2.5 m under them.
  const float WELL_TZ    = 16.0;
  const float WELL_PIER  = 2.3;
  const float WELL_HIGH  = 4.75;
  const float WELL_LOW   = 2.90;
  const float WELL_BX    = -5.0;
  const float WELL_LAMP  = 5.2;
  const float WELL_LAMPY = 0.65;
  const float WELL_LENS  = 0.27;

  // One more on each pier's face, toward the shallow end and the walk.
  const float WELL_PIERY = 0.35;
  const float WELL_PIERZ = 15.28;

  // Where air comes up through the floor: under the springboards' tips, and
  // before the tower on the other side.
  const vec4 WELL_AIR = vec4(-5.0, 8.4, 3.7, 11.6);

  bool isWell(vec4 B, vec4 C) { return C.y < 0.5 && B.z > 8.0; }

  // A board that came off its stand and went to the bottom, in its own frame.
  vec3 sunkBoard(vec3 qs) {
    vec2 b = qs.xz - vec2(3.9, 8.9);
    return vec3(0.42 * b.x - 0.9075 * b.y, qs.y - 0.06, 0.9075 * b.x + 0.42 * b.y);
  }

  float wellTower(vec3 p, inout float d) {
    float x = abs(p.x);
    float z = p.z - WELL_TZ;
    float b = max(x - 4.75, abs(z + 0.9) - 2.65);
    if (b > BOUND_SLACK) return min(d, b);

    // Two concrete piers, a tie beam between them over the walker's head, the
    // platforms run out toward the shallow end, each on a haunch.
    PUT(sdRoundBox(vec3(x - WELL_PIER, p.y - 0.60, z), vec3(0.24, 4.20, 0.70), 0.04), MAT_CONC)
    PUT(sdTorus(vec3(x - WELL_PIER, p.y - WELL_PIERY, p.z - WELL_PIERZ), 0.165, 0.028), MAT_METAL)
    PUT(sdRoundBox(vec3(p.x, p.y - 1.35, z), vec3(WELL_PIER, 0.22, 0.28), 0.03), MAT_CONC)
    PUT(sdRoundBox(vec3(p.x, p.y - WELL_HIGH, z + 1.0), vec3(2.75, 0.13, 2.45), 0.02), MAT_CONC)
    PUT(sdRoundBox(vec3(x - 3.55, p.y - WELL_LOW, z + 0.9), vec3(1.10, 0.11, 2.15), 0.02), MAT_CONC)

    // Rails down both sides of each platform, and the ladder up each pier's back.
    vec2  hi = vec2(x - 2.68, p.y - WELL_HIGH - 1.0);
    vec2  lo = vec2(x - 4.58, p.y - WELL_LOW - 1.0);
    vec2  rl = dot(hi, hi) < dot(lo, lo) ? hi : lo;
    PUT(sdCapsuleZ(vec3(rl, z + 0.8), 2.0, 0.024), MAT_METAL)
    PUT(sdCapsuleY(vec3(rl.x, rl.y + 0.5, lattN(z + 0.8, 1.0, 2.0)), 0.5, 0.020), MAT_METAL)
    vec3  lp = vec3(abs(x - WELL_PIER), p.y - 1.0, z - 0.84);
    PUT(sdCapsuleY(vec3(lp.x - 0.20, lp.yz), 3.9, 0.024), MAT_METAL)
    PUT(sdCapsuleX(vec3(lp.x, lattN(lp.y, 0.30, 13.0), lp.z), 0.20, 0.016), MAT_METAL)
    return d;
  }

  float wellBoards(vec3 p, inout float d) {
    float b = max(abs(p.x - WELL_BX) - 1.75, abs(p.z - 4.6) - 2.75);
    if (b > BOUND_SLACK) return min(d, b);

    // Two springboards side by side: a concrete deck on two legs, a roller to
    // set the spring, a plank half of which is over the water, a pair of rails.
    vec3 q = vec3(abs(p.x - WELL_BX) - 1.3, p.y, p.z);
    PUT(sdRoundBox(q - vec3(0.0, 2.26, 3.1), vec3(0.34, 0.16, 1.05), 0.03), MAT_CONC)
    PUT(sdRoundBox(vec3(q.x, q.y, abs(q.z - 3.1) - 0.72), vec3(0.24, 2.20, 0.15), 0.03), MAT_CONC)
    PUT(sdCapsuleX(q - vec3(0.0, 2.49, 3.95), 0.27, 0.055), MAT_METAL)
    PUT(sdRoundBox(q - vec3(0.0, 2.57, 4.6), vec3(0.25, 0.028, 2.6), 0.012), MAT_BOARD)
    PUT(sdCapsuleZ(vec3(abs(q.x) - 0.33, q.y - 3.42, q.z - 3.0), 0.8, 0.022), MAT_METAL)
    PUT(sdCapsuleY(vec3(abs(q.x) - 0.33, q.y - 2.92, abs(q.z - 3.0) - 0.8), 0.5, 0.022), MAT_METAL)
    return d;
  }

  // p is the level frame (a dive tower does not lean with the floor), qs the
  // sheared one, for what lies on the floor.
  float wellFittings(vec3 p, vec3 qs, vec4 B, float d) {
    d = wellTower(p, d);
    d = wellBoards(p, d);

    vec3  sb = sunkBoard(qs);
    float fb = max(qs.y - 0.12, abs(sb.z) - 2.6);
    if (fb > BOUND_SLACK) d = min(d, fb);
    else PUT(sdRoundBox(sb, vec3(0.25, 0.028, 2.4), 0.012), MAT_BOARD)

    float wx = B.y - abs(p.x);
    if (wx - 0.06 > BOUND_SLACK) d = min(d, wx - 0.06);
    else PUT(sdTorus(vec3(latt(p.z, WELL_LAMP), p.y - WELL_LAMPY, wx), WELL_LENS + 0.03, 0.035), MAT_METAL)
    return d;
  }

`

/** The lamps' light on a surface and in the water, their lenses, the bubbles and the floor. */
export const wellLightGlsl = `  // --- the well's light -----------------------------------------------------

  // Water takes the light on its way as well as the picture on its way back.
  const float WELL_FADE = 0.06;

  // Lamp bi of the wall on this side: dead, or lit. One in five has gone on the
  // first lap and more go every lap after; none of them flickers.
  float wellLampOn(float bi, float side) {
    return step(0.20 + 0.11 * uWave.y, hash21(vec2(bi, side * 3.0) + 2.6));
  }

  // The lamp bank's direct light at p. Each throws a wide beam square off its
  // wall and is under water with what it lights.
  vec3 wellLight(vec3 p, vec3 n, vec3 alb, vec4 B) {
    float wy = waterYIn(B);
    if (p.y > wy) return vec3(0.0);
    float acc  = 0.0;
    float band = floor(p.z / WELL_LAMP);
    for (int k = 0; k < 6; k++) {
      float side = k < 3 ? -1.0 : 1.0;
      float bi   = band - 1.0 + mod(float(k), 3.0);
      float lz   = (bi + 0.5) * WELL_LAMP;
      if (lz < 0.0 || lz > B.w) continue;
      vec3  ld = vec3(side * B.y, WELL_LAMPY, lz) - p;
      float ds = max(length(ld), 0.05);
      ld /= ds;
      float beam = clamp(ld.x * side, 0.0, 1.0);
      acc += wellLampOn(bi, side) * beam * clamp(dot(n, ld), 0.0, 1.0)
           * exp(-ds * WELL_FADE) / (1.0 + ds * ds * 0.06);
    }
    for (int k = 0; k < 2; k++) {
      vec3  ld = vec3(k < 1 ? -WELL_PIER : WELL_PIER, WELL_PIERY, WELL_PIERZ - 0.05) - p;
      float ds = max(length(ld), 0.05);
      ld /= ds;
      acc += clamp(ld.z, 0.0, 1.0) * clamp(dot(n, ld), 0.0, 1.0) * exp(-ds * WELL_FADE) / (1.0 + ds * ds * 0.10);
    }
    return alb * vec3(0.62, 0.95, 0.90) * acc * 3.2;
  }

  // A lens in the wall: how much of this point is glass, and its light. It is
  // held to what the film can still tell from white at the range it is seen
  // from (the S after the shoulder turns back over past one, and a clipped lamp
  // comes out pink).
  float lensLight(float e) { return min(e, 2.0 * exp(gDist * 0.115)); }

  vec2 wellLens(vec3 p, vec4 B) {
    if (abs(p.z - WELL_PIERZ) < 0.05) {
      float pr = length(vec2(abs(p.x) - WELL_PIER, p.y - WELL_PIERY));
      return vec2(1.0 - smoothstep(0.145, 0.150, pr), lensLight(7.0 + 9.0 * exp(-pr * pr * 90.0)));
    }
    if (B.y - abs(p.x) > 0.05) return vec2(0.0);
    float r  = length(vec2(latt(p.z, WELL_LAMP), p.y - WELL_LAMPY));
    float rg = 0.85 + 0.15 * sin(r * 130.0) * (1.0 - lodFade(0.03));
    float on = wellLampOn(floor(p.z / WELL_LAMP), sign(p.x));
    return vec2(1.0 - smoothstep(WELL_LENS - 0.01, WELL_LENS, r),
                0.03 + on * rg * lensLight(8.0 + 16.0 * exp(-r * r * 40.0)));
  }

  // Light the water scatters toward the eye out of each beam between t0 and t1:
  // the closed form for a point source in a thin medium, the beam's spread and
  // the water's loss read where the ray passes nearest the lamp.
  vec3 wellBeams(vec3 o, vec3 r, float t0, float t1, vec4 B) {
    float acc = 0.0;
    for (int k = 0; k < 12; k++) {
      float side = mod(float(k), 2.0) * 2.0 - 1.0;
      float bi   = floor(float(k) * 0.5);
      bool  pier = k > 9;
      if (!pier && wellLampOn(bi, side) < 0.5) continue;
      vec3  v  = o - (pier ? vec3(side * WELL_PIER, WELL_PIERY, WELL_PIERZ) : vec3(side * B.y, WELL_LAMPY, (bi + 0.5) * WELL_LAMP));
      float b  = dot(v, r);
      float h  = sqrt(max(dot(v, v) - b * b, 0.02));
      float tc = clamp(-b, t0, t1);
      vec3  c  = v + r * tc;
      float dc = length(c);
      float lobe = clamp((pier ? -c.z : -side * c.x) / max(dc, 0.05), 0.0, 1.0);
      acc += (atan((t1 + b) / h) - atan((t0 + b) / h)) / h * (0.05 + 0.95 * lobe * lobe)
           * exp(-(dc + tc) * WELL_FADE) * (pier ? 0.35 : 1.0);
    }
    return vec3(0.34, 0.80, 0.78) * acc * 0.40;
  }

  // The two columns of air: three sheets of bubbles through each, on the plane
  // where the ray passes its axis. A bubble under water is a bright rim round a
  // clear middle, with the lamp in its shoulder. They swell and spread as they
  // rise and are gone at the surface.
  vec3 wellBubbles(vec3 o, vec3 r, float t0, float t1, vec4 B, float slope) {
    float acc = 0.0;
    float rr  = max(dot(r.xz, r.xz), 1e-4);
    vec2  per = vec2(r.z, -r.x) / sqrt(rr);
    float wy  = waterYIn(B);
    for (int k = 0; k < 6; k++) {
      float j  = mod(float(k), 3.0);
      vec2  c  = k < 3 ? WELL_AIR.xy : WELL_AIR.zw;
      float t  = dot(c - o.xz, r.xz) / rr + (j - 1.0) * 0.3;
      if (t < t0 + 0.3 || t > t1) continue;
      vec3  p  = o + r * t;
      float hy = p.y + slope * c.y;
      if (hy < 0.0 || p.y > wy) continue;
      float lat = dot(p.xz - c, per);
      float env = exp(-lat * lat / (0.05 + 0.07 * hy));
      vec2  g   = vec2(lat + sin(p.y * 3.0 + iTime * 1.7 + j * 2.0) * 0.05, p.y - iTime * (0.42 + j * 0.09)) * (8.0 - j * 1.5);
      vec2  id  = floor(g);
      float h   = hash21(vec2(id.x + j * 17.0, mod(id.y, 1009.0)));
      if (h > env * 0.75) continue;
      vec2  f   = fract(g) - 0.5 - (vec2(fract(h * 71.0), fract(h * 137.0)) - 0.5) * 0.4;
      float rad = 0.12 + 0.16 * fract(h * 313.0);
      float q   = length(f * vec2(0.85, 1.15)) / rad;
      float rim = smoothstep(0.45, 0.95, q) * (1.0 - smoothstep(0.95, 1.10, q));
      float dot1 = 1.0 - smoothstep(0.10, 0.30, length(f / rad - vec2(-0.35, 0.40)));
      acc += (rim * 0.55 + dot1 * 0.8 + 0.06 * step(q, 1.0)) * exp(-t * 0.13);
    }
    return vec3(0.50, 0.80, 0.80) * acc * 0.90;
  }

  // Both, for a ray in the camera's frame: every resident room is asked, so
  // nothing changes on the frame that crosses into the well or out of it.
  vec3 wellWater(vec3 ro, vec3 rd, float t0, float t1) {
    vec3 acc = vec3(0.0);
    if (t1 <= t0) return acc;
    for (int i = 0; i < 3; i++) {
      if (!isWell(uSecB[i], uSecC[i])) continue;
      vec3 o = toLocal(ro, uSecA[i], uSecB[i].x);
      vec3 r = dirToLocal(rd, uSecA[i]);
      acc += wellBeams(o, r, t0, t1, uSecB[i]) + wellBubbles(o, r, t0, t1, uSecB[i], uSecC[i].x);
    }
    return acc;
  }

  // The floor: no lanes. A navy border round the pit, a perforated steel plate
  // where each column of air comes up, and the main drain's grating.
  void wellFloor(vec3 qs, vec4 B, float far, inout vec3 alb, inout float rough) {
    float e  = min(B.y - abs(qs.x), min(qs.z, B.w - qs.z));
    float bd = 1.0 - smoothstep(0.18, 0.20, abs(e - 1.5));
    alb = mix(alb, vec3(0.05, 0.08, 0.22), bd * 0.85);

    float pr = min(length(qs.xz - WELL_AIR.xy), length(qs.xz - WELL_AIR.zw));
    float pl = 1.0 - smoothstep(0.70, 0.71, pr);
    float ho = 1.0 - smoothstep(0.018, 0.026, length(vec2(latt(qs.x, 0.10), latt(qs.z, 0.10))));
    alb   = mix(alb, vec3(0.34, 0.37, 0.38) * (1.0 - 0.85 * mix(ho, 0.2, far)), pl);
    alb  *= 1.0 - 0.45 * smoothstep(0.95, 0.72, pr) * (1.0 - pl);

    vec2  g  = abs(vec2(qs.x, qs.z - 20.5));
    float gm = max(g.x, g.y);
    float gr = 1.0 - smoothstep(0.80, 0.81, gm);
    float br = smoothstep(0.012, 0.018, abs(latt(qs.x, 0.08)));
    alb   = mix(alb, vec3(0.40, 0.42, 0.42) * mix(1.0 - 0.92 * br, 0.35, far), gr);
    rough = mix(rough, 0.35, max(pl, gr));
  }

`
