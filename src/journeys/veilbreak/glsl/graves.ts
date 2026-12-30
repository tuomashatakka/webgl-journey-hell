// The garden's stones: what a grave marker and a stele are cut to, and what is
// cut in them. The mourning (city.ts) stands the stelae and brood.ts the
// markers; light.ts asks 'carved' what a dressed face looks like.
//
// A stone publishes where on its face a sample is (gCut), so what is cut in it
// follows its outline, leans with it and goes with it wherever it is moved.

export const gravesGlsl = /* glsl */`
  // --- what a stone is cut to ------------------------------------------------------

  // Where on a carved stone's broad face the point is: x across it and y up it
  // from its foot, in metres; z how high the stone is (0 for a plinth or a
  // ledger, which carries no carving); w how far inside the face's outline it
  // is, less than nought within. It says something only where the material
  // says the surface is a carved stone's.
  vec4 gCut;

  // An outline s, extruded to a half-thickness th either side of z = 0, its edges worn round by r.
  float extrude (float s, float z, float th, float r) {
    vec2 e = vec2(s, abs(z) - th) + r;
    return min(max(e.x, e.y), 0.0) + length(max(e, 0.0)) - r;
  }

  // A grave marker, H high: a tablet with a round head, a pointed one or a
  // round one between square shoulders, a ringed cross, or an obelisk, by its
  // seed. The ground has let every one of them lean, and one in eight has lost
  // its head, broken across at a slant. q is from its foot, x across the face.
  // Leaves the point's place on the face in 'cut'. The lean's slope is 0.12.
  float sdMarker (vec3 q, float H, float seed, out vec4 cut) {
    q.xz -= (vec2(fract(seed * 29.3), fract(seed * 37.7)) - 0.5) * vec2(0.14, 0.18) * q.y;
    float kind = fract(seed * 17.9);
    float ax   = abs(q.x);
    float w    = 0.29 + 0.07 * fract(seed * 47.3);
    float th   = 0.075 + 0.035 * fract(seed * 53.9);
    float s;
    if (kind < 0.3) s = q.y > H - w ? length(vec2(ax, q.y - H + w)) - w : ax - w;
    else if (kind < 0.55) {
      // Two centres, half a width past the middle: the head rises 1.414 w.
      float up = q.y - H + 1.414 * w;
      s = up > 0.0 ? length(vec2(ax + 0.5 * w, up)) - 1.5 * w : ax - w;
    }
    else if (kind < 0.78) {
      float r  = 0.68 * w;
      float up = q.y - H + r;
      s = min(max(ax - w, up + 0.12), up > 0.0 ? length(vec2(ax, up)) - r : ax - r);
    }
    else if (kind < 0.9) {
      vec2 c = vec2(ax, q.y - H + 0.38);
      s = min(ax - 0.1, max(abs(c.y) - 0.09, ax - w - 0.02));
      s = max(min(s, abs(length(c) - 0.2) - 0.035), q.y - H);
    }
    else {
      float m = max(ax, abs(q.z));
      s   = max(m - 0.2 + 0.05 * q.y / H, 0.8 * (m + q.y - H));
      cut = vec4(q.x, q.y, H, s);
      return s;
    }
    if (fract(seed * 43.1) < 0.125) s = max(s, 0.89 * (q.y - 0.62 * H + 0.5 * q.x));
    cut = vec4(q.x, q.y, H, s);
    return extrude(max(s, -q.y - 0.1), q.z, th, 0.014);
  }

  // What a marker is set in, and is still there when what stood in it is not:
  // a plinth, and in front of nearly half of them a ledger over the length of
  // the grave. q is from the marker's foot, wz from the middle of its place,
  // of which both keep within a metre.
  float sdPlot (vec3 q, float wz, float seed) {
    float d = sdBox(q - vec3(0.0, 0.04, 0.0), vec3(0.42, 0.07, 0.19)) - 0.012;
    if (fract(seed * 23.7) < 0.45) d = min(d, sdBox(vec3(q.x, q.y - 0.02, wz + 0.55), vec3(0.34, 0.05, 0.42)) - 0.012);
    return d;
  }

  // The number of the stele a point is nearest: z is metres into the mourning. Two rows a side, one to 12 m.
  float steleOf (float x, float z) {
    return hash21(vec2(floor(z / 12.0), step(13.5, abs(x)) + 2.0 * step(0.0, x)));
  }

  // A stele: a slab that tapers to a shoulder at 0.72 of its height H and is
  // headed by a pointed arch in its broad face (q is across the row, up, and
  // along it). fl is how far it has woken, 0 for one that has not: it thins
  // by 0.5 across and 0.75 along, rising up it, and round by r. Until it does
  // it is dressed: a lancet sunk 0.09 m in each broad face, and a string
  // course 0.06 m proud at the shoulder. Slopes under 0.3, so the caller
  // scales the distance (asleep 0.95, woken 0.8).
  float sdStele (vec3 q, float H, float fl, float r, out vec4 cut) {
    float u   = q.y / H;
    float az  = abs(q.z);
    float ws  = 1.084 * (1.0 - 0.54 * fl) - r;
    float ris = 0.28 * H - r;
    float c   = (ris * ris - ws * ws) / (2.0 * ws);
    float hd  = q.y > 0.72 * H ? length(vec2(az + c, q.y - 0.72 * H)) - ws - c : -1.0;
    float bd  = max(az - (1.3 - 0.3 * u) * (1.0 - 0.75 * fl * u) + r, hd);
    float sd  = abs(q.x) - (0.45 - 0.11 * u) * (1.0 - 0.5 * fl * u) + r;
    float d   = max(bd, sd) - r;
    cut = vec4(q.z, q.y, H, bd);
    float dressed = 1.0 - sat(4.0 * fl);
    if (dressed <= 0.0) return d;
    d = max(d, min(min(-bd - 0.26, q.y - 1.5), sd + 0.09 * dressed));
    return min(d, max(max(bd, sd) - 0.06 * dressed, abs(q.y - 0.72 * H) - 0.09));
  }

  // The two steps a stele stands on.
  float sdSteps (vec3 q) {
    vec3 a = abs(q);
    return min(max(max(a.x - 0.74, a.z - 1.62), q.y - 0.3), max(max(a.x - 0.6, a.z - 1.46), q.y - 0.62));
  }

  // --- what is cut in it -------------------------------------------------------------

  // A dressed stone's colour: limestone gone grey or a darker slate by its own
  // number, lichen in pale crusts, moss at its foot and on what faces up; and on
  // a broad face a line cut round inside the outline and rows of letters in no
  // hand anyone reads. n is the way the surface faces, px a pixel's width there.
  // A letter goes to its row's mean before it is a pixel wide.
  vec3 carved (vec3 p, vec3 n, vec4 cut, float id, float px, float grime, float fine) {
    vec3  col  = mix(vec3(0.43, 0.42, 0.38), vec3(0.2, 0.215, 0.25), step(0.6, fract(id * 71.3)));
    col *= (0.45 + 0.8 * grime) * (0.8 + 0.4 * fine) * (0.8 + 0.4 * fract(id * 13.9));
    bool  tall = cut.z > 3.0;
    float sc   = tall ? 2.8 : 1.0;
    if (cut.z > 0.0 && (tall ? abs(n.x) : abs(n.z)) > 0.7) {
      vec2  u    = cut.xy / sc;
      float q    = px / sc;
      float s    = cut.w / sc;
      float line = 1.0 - smoothstep(0.006, 0.006 + q, abs(s + (tall ? 0.05 : 0.045)));
      float ink  = 0.7 * line * (1.0 - smoothstep(0.01, 0.03, q));
#ifndef LITE
      float row  = floor(u.y / 0.09);
      float wide = 0.08 + 0.17 * hash11(row + id * 91.0);
      if (s < -0.075 && abs(u.x) < wide && cut.y > 0.32 * cut.z && cut.y < 0.8 * cut.z) {
        vec2  g = vec2(u.x / 0.05, u.y / 0.09);
        float h = hash21(floor(g) + id * 57.0);
        vec2  f = (fract(g) - 0.5) * vec2(0.05, 0.09);
        // A stem, a bar across it and a stroke at a slant, any of which may be missing.
        float up = abs(f.y + 0.02 * (fract(h * 23.0) - 0.5)) - 0.012 - 0.018 * fract(h * 37.0);
        float k  = max(abs(f.x + 0.012 * (fract(h * 7.0) * 2.0 - 1.0)), up);
        if (fract(h * 41.0) < 0.6) k = min(k, max(abs(f.y - 0.05 * (fract(h * 13.0) - 0.5)), abs(f.x) - 0.017));
        if (fract(h * 29.0) < 0.7) k = min(k, max(0.86 * abs(f.x - (fract(h * 17.0) < 0.5 ? 0.5 : -0.5) * f.y), up));
        float cutIn = 1.0 - smoothstep(0.0035, 0.0035 + q, k);
        ink = max(ink, mix(cutIn, 0.3, smoothstep(0.006, 0.016, q)) * step(0.12, h));
      }
#endif
      col *= 1.0 - 0.68 * ink;
    }
    float crust = smoothstep(0.6, 0.68, vnoise3(p * 4.3 + id * 40.0)) * (0.5 + 0.5 * fine);
    col = mix(col, vec3(0.44, 0.46, 0.33), 0.55 * crust * (1.0 - smoothstep(0.03, 0.1, px)));
    float moss = smoothstep(0.5, 0.85, grime + 0.35 * sat(n.y) + 0.45 * exp(-3.0 * max(cut.y, 0.0)) - 0.1);
    return mix(col, vec3(0.05, 0.075, 0.03) * (0.6 + 0.8 * fine), 0.8 * moss);
  }
`

// perf: map-side, one marker (a branch by its kind, at most two square roots,
// and one for its edge) and two boxes for its plot, or one stele and its steps;
// no loop and no noise. Shade-side, once a hit on a carved stone: one vnoise3
// and three hashes; the letters are not in the light build.
