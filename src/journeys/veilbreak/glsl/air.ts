// The air between the eye and what it sees: the shafts through the tears and
// the roofs' own openings, the clutches' haze, the ash. All closed forms: no
// march and no grain.

export const airGlsl = /* glsl */`
  // Narrows [ta, tb] to where lo <= o + t * v <= hi; empty is tb < ta.
  void slab (inout float ta, inout float tb, float lo, float hi, float o, float v) {
    if (abs(v) < 1e-5) {
      if (o < lo || o > hi) tb = -1.0;
      return;
    }
    float t0 = (lo - o) / v, t1 = (hi - o) / v;
    ta = max(ta, min(t0, t1));
    tb = min(tb, max(t0, t1));
  }

  // The mean of cos(k x + ph) for x between xa and xb.
  float cosMean (float xa, float xb, float k, float ph) {
    float h = 0.5 * (xb - xa) * k;
    return cos(0.5 * (xa + xb) * k + ph) * (abs(h) < 1e-3 ? 1.0 : sin(h) / h);
  }

  // The light down through the openings a roof has of its own: the concourse's
  // seven skylights and the three rips in the brood hall's crown. In the frame
  // the light falls straight down in, each is a box from its roof to the floor,
  // and the ray is still a straight line: what it scatters is the ray's length
  // in each box, weighed by the air it is seen through and by the mean of the
  // joists' slots along it, all in closed form. No sample, so no grain: these
  // are the shafts the walk goes under, and a ray that runs with a slot sees
  // it as a beam.
  float roofShafts (vec3 ro, vec3 rd, float T) {
    vec2  K   = SUN.xz / SUN.y;
    vec2  rv  = rd.xz - K * rd.y;
    float s   = uAir.a * 0.7;
    float acc = 0.0;

    // The concourse, from either side of its first gate.
    float zh = gCamZ > 0.5 * LAP ? gCamZ - LAP : gCamZ;
    if (zh > -200.0 && zh < Z1) {
      vec2  r0 = vec2(ro.x, zh) + K * (9.8 - ro.y);
      float ta = 0.0, tb = T;
      slab(ta, tb, -6.85, 6.85, r0.x, rv.x);
      slab(ta, tb, 0.0, 9.8, ro.y, rd.y);
      if (tb > ta) {
        for (int i = 0; i < 7; i++) {
          float c = (float(i) + 0.5) * CELL;
          float a = ta, b = tb;
          slab(a, b, c - 2.5, c + 2.5, r0.y, rv.y);
          if (b > a) {
            // The middle of the ray's run in the box is as deep in it as the ray gets: a shaft has no hard side.
            vec2  mid   = r0 + rv * (0.5 * (a + b));
            float deep  = min(6.85 - abs(mid.x), 2.5 - abs(mid.y - c));
            float share = 0.2 + 0.8 * hash11(float(i) + 5.0);
            float xa    = r0.x + rv.x * a, xb = r0.x + rv.x * b;
            float slots = 0.5 - 0.4 * cosMean(xa, xb, SLOT_K, 0.0) + 0.1 * cosMean(xa, xb, 0.882, float(i) * 1.7);
            acc += 0.6 * share * share * slots * (exp(-s * a) - exp(-s * b)) * smoothstep(0.0, 1.6, deep) * (0.75 + 0.5 * vnoise(mid * 1.7 + gT * 0.03));
          }
        }
      }
    }

    // The brood hall.
    float zb = gCamZ - Z3;
    if (zb > -160.0 && zb < Z4 - Z3) {
      vec2 r0 = vec2(ro.x, zb) + K * (8.6 - ro.y);
      for (int i = 0; i < 3; i++) {
        float l  = float(i);
        vec2  c  = vec2(1.2 * sin(l * 2.4), (l + 0.5) * 2.0 * CELL);
        float a  = 0.0, b = T;
        slab(a, b, c.x - 1.4, c.x + 1.4, r0.x, rv.x);
        slab(a, b, 0.0, 8.6, ro.y, rd.y);
        slab(a, b, c.y - 2.2, c.y + 2.2, r0.y, rv.y);
        if (b > a) {
          vec2  mid  = r0 + rv * (0.5 * (a + b));
          float deep = min(1.4 - abs(mid.x - c.x), 2.2 - abs(mid.y - c.y));
          acc += 0.35 * (exp(-s * a) - exp(-s * b)) * smoothstep(0.0, 1.0, deep) * (0.75 + 0.5 * vnoise(mid * 1.7 + gT * 0.03));
        }
      }
    }
    return acc / s;
  }

  // The clutches' light in the hall's air, each of them a point, and the
  // chute's on the way down to it: the integral of one over the square of the
  // distance to it along the ray, in closed form.
  vec3 clutchHaze (vec3 ro, vec3 rd, float T) {
    float zb = gCamZ - Z3;
    if (zb < -60.0 || zb > Z4 - Z3 + 6.0) return vec3(0.0);
    vec3  o     = vec3(ro.x, ro.y, zb);
    float first = max(floor(zb / 6.0) - 1.0, 0.0);
    float acc   = 0.0;
    // And the chute's (chute.ts), until the walk is out of it: its throat, the
    // hall's light at its foot, and the glow that stands over the hole while
    // the walk comes up the heap to it (gone as the walk goes in).
    float mouth = 0.45 * (1.0 - smoothstep(Z2 + 149.5 - Z3, Z2 + 153.5 - Z3, zb));
    for (int j = 0; j < 3; j++) {
      if (zb > 10.0) break;
      vec3  v = (j == 0 ? vec3(0.0, 6.5, BERM_FACE - Z3 + Z2) : j == 1 ? vec3(0.0, 1.6, 2.0) : vec3(0.0, MOUND + 0.4, 0.5 * (LIP + BERM_FACE) - Z3 + Z2)) - o;
      float a = dot(v, rd);
      float k = sqrt(max(dot(v, v) - a * a, 0.09));
      acc += (j == 0 ? 0.6 : j == 1 ? 0.9 : mouth) * (atan((T - a) / k) + atan(a / k)) / k;
    }
    for (int i = 0; i < 12; i++) {
      vec4 c = clutchAt(first + float(i));
      if (c.w <= 0.0) continue;
      vec3  v = vec3(c.x, 1.1 * c.w, c.z) - o;
      float a = dot(v, rd);
      float k = sqrt(max(dot(v, v) - a * a, 0.09));
      acc += c.w * (0.65 + 0.35 * sin(gT * 1.1 + fract(c.z * 0.37) * 31.0)) * (atan((T - a) / k) + atan(a / k)) / k;
    }
    return GEL * acc * uAir.a * 0.7 * (0.55 + 0.5 * uRot.x);
  }

  // The run of a ray that is under a roof, x where it goes under and y where
  // it comes out: nothing if y < x. Only one roof is ever within a ray's reach.
  vec2 underRoof (vec3 ro, vec3 rd, float T) {
    float a = 0.0, b = T;
    slab(a, b, 0.0, Z1, gCamZ > 0.5 * LAP ? gCamZ - LAP : gCamZ, rd.z);
    slab(a, b, -1e3, 9.8, ro.y, rd.y);
    slab(a, b, -27.0, 27.0, ro.x, rd.x);
    if (b > a) return vec2(a, b);
    a = 0.0;
    b = T;
    slab(a, b, 0.0, Z4 - Z3, gCamZ - Z3, rd.z);
    slab(a, b, -1e3, 8.6, ro.y, rd.y);
    slab(a, b, -7.0, 7.0, ro.x, rd.x);
    return vec2(a, b);
  }

  // A shaft's own bell, across it and along it: (1 - r^2 / SHAFT_R2)^4 in the
  // tear's frame, where r = 1 is the tear's lip. It is the Gaussian
  // exp(-2.6 r^2) to within a few hundredths, and it is nothing at 1.28 tear
  // lengths: 33.3 m at the most, and a tear keeps 33.5 m clear of its cell's
  // ends. So a tear lights no ray that does not cross its own cell, and the
  // walk below, which asks only the cells a ray crosses, leaves no edge in the
  // veil where it steps from one to the next.
  const float SHAFT_R2 = 1.64;

  // The integral of (c - s^2)^4 from 0 to s: a chord of the bell, c = SHAFT_R2 less the miss squared.
  float chord (float c, float s) {
    float s2 = s * s;
    return s * (c * c * c * c + s2 * (-1.3333 * c * c * c + s2 * (1.2 * c * c + s2 * (-0.5714 * c + s2 * 0.1111))));
  }

  // What one cell's tear puts into the air along a ray, in closed form. In the
  // frame the light falls straight down in, the shaft is a bell about the
  // tear's own line and the ray is still a straight line: the area of the
  // bell's chord the ray runs through. 'run' is the ray's two lit runs,
  // (from, to, from, to). Seen where the ray is nearest: the air it is seen
  // through, how thick it hangs there, and the fibres a ragged lip combs the
  // light into.
  float tearShaft (vec2 id, vec2 q0, vec2 qv, vec4 run, vec3 ro, vec3 rd) {
    vec2 c, dir, size;
    float a = tearOf(id, c, dir, size);
    if (a <= 0.0) return 0.0;
    vec2  d0   = q0 - id * TEAR - c;
    vec2  n0   = vec2(dot(d0, dir), dir.x * d0.y - dir.y * d0.x) / size;
    vec2  nv   = vec2(dot(qv, dir), dir.x * qv.y - dir.y * qv.x) / size;
    float l    = max(length(nv), 1e-4);
    float miss = (n0.x * nv.y - n0.y * nv.x) / l;
    float cc   = SHAFT_R2 - miss * miss;
    if (cc <= 0.0) return 0.0;
    float ts   = -dot(n0, nv) / (l * l);
    float hc   = sqrt(cc);
    vec4  s    = clamp((run - ts) * l, -hc, hc);
    // Over SHAFT_R2^4, and 1.057 so a ray through the middle of a tear takes what the Gaussian gave it.
    float area = (chord(cc, s.y) - chord(cc, s.x) + chord(cc, s.w) - chord(cc, s.z)) * 0.1461;
    if (area < 1e-4) return 0.0;
    float tm   = clamp(ts, run.x, run.w);
    vec3  pm   = ro + rd * tm;
    float den  = exp(-max(pm.y, 0.0) * 0.014 - tm * uAir.a * 0.7);
    den *= 0.45 + 1.1 * vnoise(vec2((n0.x + nv.x * ts) * 9.0 + id.x * 13.0, id.y * 7.0 + gT * 0.03));
#ifndef LITE
    if (uHeavy > 0.5) den *= 0.6 + 0.8 * vnoise3(pm * 0.13 + vec3(gT * 0.05, -gT * 0.02, 0.0));
#endif
    return a * area / l * den;
  }

  // The shafts: what the air between the eye and what it sees scatters of the
  // light through the tears, a cell of the veil at a time along the ray's own
  // shadow on the floor. No sample and no map, so no grain, and a shaft far
  // off costs what a near one does. What comes down through a roof's own
  // openings is added whole (roofShafts).
  vec3 shafts (vec3 ro, vec3 rd, float tEnd) {
    float g     = max(dot(rd, SUN), 0.0);
    float phase = 0.34 + 2.4 * g * g * g;
    float under = roofShafts(ro, rd, min(tEnd, T_MAX));
    if (rd.y > 1e-4) tEnd = min(tEnd, (VEIL_Y - ro.y) / rd.y);
    vec2  roof  = underRoof(ro, rd, tEnd);
    vec4  run   = roof.y > roof.x ? vec4(0.0, roof.x, roof.y, tEnd) : vec4(0.0, tEnd, tEnd, tEnd);

    vec2  K    = SUN.xz / SUN.y;
    vec2  q0   = ro.xz - K * ro.y;
    vec2  qv   = rd.xz - K * rd.y;
    vec2  cell = q0 / TEAR;
    vec2  id   = floor(cell);
    vec2  sg   = vec2(qv.x < 0.0 ? -1.0 : 1.0, qv.y < 0.0 ? -1.0 : 1.0);
    vec2  pace = TEAR / max(abs(qv), vec2(1e-5));
    vec2  next = (0.5 + sg * (0.5 - (cell - id))) * pace;
    float acc  = 0.0;
    for (int i = 0; i < SHAFT_CELLS; i++) {
      acc += tearShaft(id, q0, qv, run, ro, rd);
      if (min(next.x, next.y) > tEnd) break;
      if (next.x < next.y) { id.x += sg.x; next.x += pace.x; }
      else                 { id.y += sg.y; next.y += pace.y; }
    }
    // Down the chute (chute.ts) the berm is over the eye, and no shaft comes down it.
    float lid = gCamZ > Z2 + CHUTE_AT && gCamZ < Z3 + 2.0 ? smoothstep(MOUND + 0.5, MOUND - 1.0, ro.y) : 0.0;
    return uSun * (acc + 0.5 * under) * uAir.a * phase * LEAK * (1.0 - lid);
  }

  // Ash, going up toward the tears. Screen-space and additive: at this size it
  // is out of focus at every distance.
  vec3 ash (vec2 uv) {
    vec3  acc  = vec3(0.0);
    // Under the concourse's roof there is less of it.
    float rare = chapterAt(gCamZ) < 0.5 ? 0.1 : 0.0;
    for (int i = 0; i < ASH_LAYERS; i++) {
      float fi    = float(i);
      float depth = 0.5 + fi * 0.35;
      vec2  g     = uv * (5.0 + fi * 3.4) + vec2(sin(gT * 0.09 + fi) * 0.5, -gT * 0.1 / depth) + fi * 3.1;
      vec2  id    = floor(g);
      float rnd   = hash21(id + fi * 17.0);
      if (rnd < 0.82 - 0.2 * uRot.x + rare) continue;
      vec2  off   = vec2(sin(gT * 0.5 + rnd * 30.0), cos(gT * 0.4 + rnd * 21.0)) * 0.3;
      float m     = 1.0 - smoothstep(0.0, 0.045, length(fract(g) - 0.5 - off));
      acc += (uAir.rgb * 3.0 + uSun * 0.012) * m * (0.6 / depth) * (0.3 + 0.7 * rnd);
    }
    return acc;
  }
`

// perf: once a pixel, and no map: SHAFT_CELLS cells of the veil along a ray
// (9, light 6), each one tear's bell as a polynomial chord, the roofs'
// openings as sheared boxes, the haze of the chute's three lights and of up
// to twelve clutches as closed forms, and ASH_LAYERS of ash (6, light 3).
