// Light: the red strips, the surfaces, and what the air does with all of it.
//
// The order is the scene's own: the air first (it is the ambient, the fog and
// every reflection), then the one key, the light through the tears, patterned
// by `leak` and shadowed by a short march where the build has one, then the
// lamps, which are lines and so are closed forms. Nothing here is tone mapped:
// the film has the curve (look.ts).

export const lightGlsl = /* glsl */`
  const vec3 RED    = vec3(1.0, 0.055, 0.045);
  const vec3 TEAL   = vec3(0.1, 0.85, 0.78);
  const vec3 VIOLET = vec3(0.5, 0.2, 1.0);
  const vec3 GEL    = vec3(0.2, 0.95, 0.5);

  // --- the strips --------------------------------------------------------------------

  // A chapter's strips: two lines along the route, each (x, y, mirrored about the route, strength).
  void stripsOf (float ch, out vec4 a, out vec4 b) {
    a = vec4(0.0);
    b = vec4(0.0);
    if (ch < 0.5)      { a = vec4(25.0, 0.5, 1.0, 1.0); b = vec4(18.0, 5.2, 1.0, 0.8); }
    else if (ch < 1.5) { a = vec4(7.0, 1.0, 1.0, 1.0); }
    else if (ch < 2.5) { a = vec4(-8.2, 0.2, 0.0, 1.0); b = vec4(14.0, 5.7, 0.0, 0.8); }
    else if (ch < 3.5) { }
    else if (ch < 4.5) { a = vec4(7.0, 1.0, 1.0, 1.0); }
    else               { a = vec4(7.0, 0.0, 1.0, 0.9); }
  }

  // The colour a chapter's strips are: red, but for the quay's, which are the
  // harbour's green, and the mourning's, which are pale.
  vec3 stripHue (float ch) {
    return ch > 1.5 && ch < 2.5 ? vec3(0.1, 0.8, 0.62) : ch > 4.5 ? vec3(0.62, 0.56, 0.9) : RED;
  }

  // Whether a strip's twelve-metre run is lit, 0..1. Runs die with the rot, and the ones about to, stutter.
  float stripOn (float zw, float side) {
    float seg  = floor(zw / 12.0);
    float h    = hash21(vec2(seg, side + 4.0));
    float dead = 0.8 * uRot.x - 0.08;
    float stut = step(h, dead + 0.14) * step(0.35, hash11(floor(gT * 11.0) + seg * 7.0));
    return smoothstep(dead, dead + 0.02, h) * (1.0 - 0.7 * stut);
  }

  // What a line of light along the route at 'at' gives a point: the cosine over the distance.
  float lineLight (vec2 p, vec2 n, vec2 at) {
    vec2  v = at - p;
    float d = length(v);
    return max(dot(n, v) / max(d, 1e-3), 0.0) / (0.7 + d);
  }

  // The same line seen in something wet: how near the reflected ray passes it.
  float lineGlint (vec2 p, vec2 r, vec2 at, float rough) {
    vec2  v = at - p;
    float l = length(r);
    float along = dot(v, r) / max(l, 1e-3);
    if (along <= 0.0) return 0.0;
    float miss = abs(v.x * r.y - v.y * r.x) / max(l, 1e-3);
    float w    = 0.05 + rough * along;
    return exp(-miss * miss / (w * w)) / (1.0 + 0.12 * along);
  }

  // One strip's light, glint and glow at a point. g is the half-width its glow is drawn at.
  vec3 stripAt (vec3 p, vec3 n, vec3 r, vec4 s, float zw, float tagSide, float rough, float g) {
    if (s.w <= 0.0) return vec3(0.0);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      float sx = i == 0 ? 1.0 : -1.0;
      if (i == 1 && s.z < 0.5) break;
      vec2  at = vec2(s.x * sx, s.y);
      float on = stripOn(zw, sx * tagSide) * s.w;
      acc.x += lineLight(p.xy, n.xy, at) * on;
      acc.y += lineGlint(p.xy, r.xy, at, rough) * on;
      acc.z += (1.0 - smoothstep(g, g * 1.7, length(p.xy - at))) * on;
    }
    return acc;
  }

  // The halo a line of light makes of the air along a ray, in closed form: the
  // integral of one over the square of the distance to the line, as far as T.
  float lineHaze (vec3 ro, vec3 rd, vec2 at, float T) {
    vec2  c = ro.xy - at;
    vec2  v = rd.xy;
    float l = max(length(v), 1e-3);
    float k = max(abs(c.x * v.y - c.y * v.x) / l, 0.1);
    float a = dot(c, v) / l;
    return (atan((a + T * l) / k) - atan(a / k)) / (k * l);
  }

  // The strips' haze, for the chapter the camera is in: none at its gates,
  // where the strips end and the next chapter's begin.
  vec3 stripHaze (vec3 ro, vec3 rd, float T) {
    float ch = chapterAt(gCamZ);
    vec2  ab = bandOf(ch);
    vec4 a, b;
    stripsOf(ch, a, b);
    float acc = 0.0;
    T = min(T, 90.0);
    if (a.w > 0.0) {
      acc += lineHaze(ro, rd, a.xy, T) * a.w;
      if (a.z > 0.5) acc += lineHaze(ro, rd, vec2(-a.x, a.y), T) * a.w;
    }
    if (b.w > 0.0) {
      acc += lineHaze(ro, rd, b.xy, T) * b.w;
      if (b.z > 0.5) acc += lineHaze(ro, rd, vec2(-b.x, b.y), T) * b.w;
    }
    float e = smoothstep(0.0, 16.0, gCamZ - ab.x) * smoothstep(0.0, 16.0, ab.y - gCamZ);
    return stripHue(ch) * acc * uAir.a * 1.6 * (1.0 - 0.6 * uRot.x) * e;
  }

  // --- what a roof does to a reflection ------------------------------------------------

  // What something wet or black reflects along r: the veil in the open, and
  // under a roof the dark of it and whatever sky it has had cut in it.
  vec3 envAt (vec3 p, vec3 r, float zw) {
    if (covered(zw) < 0.5 || p.y > 9.8)
      return veilAt(p, r);
    vec3 dark = uAir.rgb * 0.45;
    if (r.y < 0.04) return dark;
    bool  hall = zw < Z1;
    float top  = hall ? 9.8 : 8.6;
    vec2  q    = p.xz + r.xz * ((top - p.y) / r.y);
    float open = hall ? hallSky(q) : broodSky(q);
    return mix(dark, uAir.rgb * 2.0 + uSun * 0.35, open);
  }

  // --- a surface -------------------------------------------------------------------------

  vec3 shade (vec3 p, vec3 rd, vec3 n, float t, float mat, vec2 tag) {
    float zw  = lapZ(p.z);
    float ch  = chapterAt(zw);
    float rot = uRot.x;
    float ao  = calcAO(p, n);

    // --- what it is made of ---
    float grime = fbm3(p * 0.85);
    float fine  = vnoise3(p * 6.5);
    vec3  base  = vec3(0.2, 0.205, 0.215) * (0.5 + 0.7 * grime) * (0.82 + 0.36 * fine);
    float gloss = 0.3;
    vec3  glow  = vec3(0.0);

    if (mat < 0.5) {
      // Concrete: board marks across every upright face, and what has run down it.
      float up = 1.0 - abs(n.y);
      base *= 1.0 - 0.22 * up * smoothstep(0.42, 0.5, abs(fract(p.y * 0.7) - 0.5));
      base *= 1.0 - 0.35 * up * smoothstep(0.45, 0.8, vnoise(vec2((p.x + p.z) * 1.1, p.y * 0.12)));
    }
    else if (mat < 1.5) {
      base  = vec3(0.007, 0.007, 0.01);
      gloss = 0.93;
    }
    else if (mat < 2.5) {
      base  = mix(vec3(0.045, 0.055, 0.03), vec3(0.17, 0.14, 0.075), smoothstep(0.35, 0.7, grime)) * (0.7 + 0.5 * fine);
      gloss = 0.78;
      // Nodules down its back, lit.
      glow += TEAL * smoothstep(0.7, 0.8, vnoise3(p * 4.6 + tag.x * 30.0)) * sat(n.y * 2.0) * (0.25 + 0.2 * sin(gT * 1.3 + tag.x * 40.0));
    }
    else if (mat < 3.5) {
      base  = vec3(0.62, 0.6, 0.55) * (0.72 + 0.36 * grime);
      gloss = 0.42;
    }
    else if (mat < 4.5) {
      // A clutch: lit from inside, and what is in each of them is dark.
      float rim = 1.0 - sat(dot(n, -rd));
      base  = vec3(0.01, 0.03, 0.025);
      gloss = 0.9;
      glow += GEL * (0.1 + 0.9 * rim * rim) * (0.65 + 0.35 * sin(gT * 1.1 + tag.x * 31.0)) * (0.55 + 0.5 * rot);
    }
    else if (mat > 6.5) {
      base  = vec3(0.0);
      gloss = 0.95;
      glow += TEAL * tag.x * (1.5 + 3.0 * uEnd.y);
    }
    else if (mat > 5.5) {
      // A coil: black, wet, ribbed. Where it is old enough it is plated down its
      // back, and in the grooves between two ribs it is lit from inside.
      float rib   = 0.5 + 0.5 * sin(tag.x);
      float plate = smoothstep(0.25, 0.45, tag.y) * smoothstep(0.1, 0.3, rib);
      base  = mix(vec3(0.012, 0.01, 0.017) * (0.5 + 0.8 * rib), vec3(0.5, 0.48, 0.43) * (0.7 + 0.4 * grime), plate);
      gloss = mix(0.9, 0.6, plate);
      glow += mix(VIOLET, TEAL, step(0.25, tag.y)) * (1.0 - smoothstep(0.0, 0.14, rib))
            * (0.04 + 0.26 * rot + 0.6 * uPulse.y) * (0.6 + 0.4 * sin(gT * 0.9 + tag.x * 0.15));
    }
    else {
      // A facade: darker concrete, and its windows. Which face decides which way they run.
      base *= 0.62;
      if (abs(n.y) < 0.5) {
        vec2  g    = (abs(n.x) > abs(n.z) ? vec2(p.z, p.y) : vec2(p.x, p.y)) / vec2(1.9, 3.1);
        vec2  id   = floor(g);
        vec2  f    = fract(g);
        float pane = smoothstep(0.14, 0.2, f.x) * smoothstep(0.86, 0.8, f.x) * smoothstep(0.24, 0.3, f.y) * smoothstep(0.84, 0.78, f.y);
        float h    = hash21(id + tag.x * 53.0);
        // A floor is lit or it is not, most of it: then a window here and there. Fewer every lap, and the sheds have theirs high up only.
        float flr  = hash11(id.y * 7.0 + tag.x * 131.0);
        float on   = step(0.8 + 0.19 * rot - 0.3 * step(0.7, flr), h) * (tag.x > 2.5 ? step(9.5, p.y) : 1.0);
        on *= 1.0 - 0.7 * step(0.965, h) * step(0.5, hash11(floor(gT * 9.0) + h * 91.0));
        // What is in the room: a blind half down, something standing at the glass.
        float room = (0.35 + 0.65 * smoothstep(0.3, 0.75, f.y + 0.3 * hash21(id + 5.0))) * (0.55 + 0.45 * hash21(id + 9.0));
        // A pane far off is less than a pixel: it goes to its mean before it can crawl.
        float far = smoothstep(50.0, 120.0, t);
        glow += mix(TEAL, RED, step(0.985, h)) * mix(pane * on * room, 0.035 * (1.0 - rot), far) * 0.9;
        base  = mix(base, vec3(0.015), pane * (1.0 - far));
        gloss = mix(gloss, 0.9, pane * (1.0 - far));
      }
    }

    // --- the rot ---
    // It comes up from the foot of everything, in patches, and it is black. The
    // patches' edges are where it is still working: they are lit violet.
    if (mat < 0.5 || abs(mat - M_TOWER) < 0.5 || abs(mat - M_BONE) < 0.5 && tag.y < 0.5) {
      float creep = fbm3(p * vec3(0.33, 0.21, 0.33) + 3.0) + 0.16 * (1.0 - smoothstep(0.0, 3.0 + 16.0 * rot, p.y));
      float edge  = 0.76 - 0.64 * rot;
      float taken = smoothstep(edge - 0.035, edge + 0.035, creep);
      glow += VIOLET * exp(-abs(creep - edge) * 90.0) * (0.015 + 0.3 * rot) * (1.0 + 2.5 * uPulse.y) * (0.6 + 0.4 * sin(gT * 1.7 + creep * 40.0));
      base  = mix(base, vec3(0.007, 0.007, 0.01), taken);
      gloss = mix(gloss, 0.93, taken);
    }

    // --- the floor is wet, and then it is under ---
    if (n.y > 0.9 && abs(p.y) < 0.04) {
      float relief = fbm2(p.xz * 0.42 + 7.0);
      float lip    = mix(0.36, 0.96, uRot.z);
      float pool   = 1.0 - smoothstep(lip - 0.03, lip + 0.03, relief);
      base  *= 1.0 - 0.6 * pool;
      gloss  = mix(max(gloss, 0.5), 0.985, pool);
      vec3 rip = tideNormal(p.xz * 2.2, t);
      n = normalize(mix(n, vec3(rip.x * 0.35, 1.0, rip.z * 0.35), pool));
    }

    // --- the light it is in ---
    vec3  r   = reflect(rd, n);
    float ndv = sat(dot(n, -rd));
    float fre = pow(clamp(1.0 - ndv, 0.0, 1.0), 5.0);
    float cov = covered(zw) * step(p.y, 9.8);

    // The air's own light: from above in the open, from everywhere and less of it under a roof.
    vec3 amb = uAir.rgb * mix(0.7 + 0.9 * sat(0.5 + 0.5 * n.y), 0.5, cov);
    amb += vec3(0.3, 0.22, 0.55) * uPulse.y * (0.5 + 0.5 * n.y) * (1.0 - 0.85 * cov);

    // The tears.
    float lit = leak(p);
    float ndl = sat(dot(n, SUN));
    float sh  = 1.0;
#if SHADOW_STEPS > 0
    if (uHeavy > 0.5 && lit * ndl > 0.012) sh = softShadow(p + n * 0.04, SUN);
#endif
    vec3 sun = uSun * lit * sh;

    // The strips.
    vec4 sa, sb;
    stripsOf(ch, sa, sb);
    float rough = 0.012 + 0.2 * (1.0 - gloss) * (1.0 - gloss);
    float gw    = 0.05 + 0.0013 * t;
    vec3 strip  = stripAt(p, n, r, sa, zw, 1.0, rough, gw) + stripAt(p, n, r, sb, zw, 2.0, rough, gw);
    float dim   = 1.0 - 0.45 * rot;

    // The clutches, in the hall: the bay the point is in and the two either side of it.
    vec3 clutch = vec3(0.0);
    if (ch > 2.5 && ch < 3.5) {
      float zb = zw - Z3;
      float b0 = floor(zb / 6.0);
      for (int i = -1; i <= 1; i++) {
        vec4 c = clutchAt(b0 + float(i));
        if (c.w <= 0.0) continue;
        vec3  v  = vec3(c.x - p.x, 1.1 * c.w - p.y, c.z - zb);
        float d2 = dot(v, v);
        clutch += GEL * c.w * max(dot(n, v) / sqrt(d2), 0.0) / (1.0 + 0.5 * d2) * (0.65 + 0.35 * sin(gT * 1.1 + fract(c.z * 0.37) * 31.0));
      }
      clutch *= 2.4 * (0.55 + 0.5 * rot);
    }

    vec3 hue = stripHue(ch);
    vec3 col = base * (amb * ao + sun * ndl + (hue * strip.x * 1.7 * dim + clutch) * ao);

    // What is glossy shows the tear, the strips and the air itself.
    vec3  h    = normalize(SUN - rd);
    float shin = mix(10.0, 260.0, gloss * gloss);
    col += sun * pow(max(dot(n, h), 0.0), shin) * (0.03 + 2.2 * gloss * gloss) * step(0.0, ndl);
    col += envAt(p, r, zw) * (0.03 + 0.97 * fre) * gloss * gloss * (0.4 + 0.6 * ao);
    col += hue * strip.y * gloss * gloss * 1.3 * dim;

    // --- what it gives off ---
    if (mat < 0.5 || abs(mat - M_TOWER) < 0.5) glow += hue * strip.z * 2.6 * dim;
    if (ch < 0.5) {
      // The concourse's stripe down the floor, and a line of light under every step of the stair.
      float stripe = (1.0 - smoothstep(0.07, 0.13, abs(p.x + 2.6))) * step(abs(p.y), 0.04) * stripOn(zw, 5.0);
      float sz     = zw - 104.0;
      float stair  = step(abs(p.x - 18.0), 3.0) * step(abs(sz), 8.0) * step(0.08, p.y) * step(n.y, 0.99)
                   * (1.0 - smoothstep(0.03, 0.07, abs(fract(p.y * 2.5) - 0.5)));
      glow += RED * (stripe * 1.2 + stair * 1.6) * dim;
    }
    return col + glow;
  }

  // --- the air ---------------------------------------------------------------------------

  // The shafts: what the air between the eye and what it sees scatters of the
  // light through the tears. A fixed step with its start jittered, the last
  // sample faded in, and no map: 'leak' is closed-form.
  vec3 shafts (vec3 ro, vec3 rd, float tEnd, float seed) {
    float g     = max(dot(rd, SUN), 0.0);
    float phase = 0.34 + 1.5 * g * g * g;
    float acc   = 0.0;
    float t     = VOL_STEP * seed;
    for (int i = 0; i < VOL_STEPS; i++) {
      if (t >= tEnd) break;
      vec3  p = ro + rd * t;
      float w = sat((tEnd - t) / VOL_STEP);
      // Thicker by the floor, and it hangs in drifts.
      float den = exp(-max(p.y, 0.0) * 0.03);
#ifndef LITE
      if (uHeavy > 0.5) den *= 0.55 + 0.9 * vnoise3(p * 0.21 + vec3(gT * 0.05, -gT * 0.02, 0.0));
#endif
      acc += leak(p) * w * den * exp(-t * uAir.a * 0.7);
      t += VOL_STEP;
    }
    return uSun * acc * VOL_STEP * uAir.a * phase * 1.5;
  }

  // Ash, going up toward the tears. Screen-space and additive: at this size it
  // is out of focus at every distance.
  vec3 ash (vec2 uv) {
    vec3 acc = vec3(0.0);
    for (int i = 0; i < ASH_LAYERS; i++) {
      float fi    = float(i);
      float depth = 0.5 + fi * 0.35;
      vec2  g     = uv * (5.0 + fi * 3.4) + vec2(sin(gT * 0.09 + fi) * 0.5, -gT * 0.1 / depth) + fi * 3.1;
      vec2  id    = floor(g);
      float rnd   = hash21(id + fi * 17.0);
      if (rnd < 0.82 - 0.2 * uRot.x) continue;
      vec2  off   = vec2(sin(gT * 0.5 + rnd * 30.0), cos(gT * 0.4 + rnd * 21.0)) * 0.3;
      float m     = smoothstep(0.045, 0.0, length(fract(g) - 0.5 - off));
      acc += (uAir.rgb * 3.0 + uSun * 0.012) * m * (0.6 / depth) * (0.3 + 0.7 * rnd);
    }
    return acc;
  }
`
