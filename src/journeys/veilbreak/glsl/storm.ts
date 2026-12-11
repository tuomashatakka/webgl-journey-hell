// The arcs: what is high and pointed in the city has a charge on it, and it
// goes to ground. The shader's own, a function of the clock: the simulation
// carries none of it. Filled once a pixel (arcsNow) before anything is shaded,
// so a surface can be lit by the nearest of them (arcLight).
//
// Needs the cliff's hungAt.

export const stormGlsl = /* glsl */`
  // --- the arcs --------------------------------------------------------------------------

  // What is high and pointed in this city has a charge on it: the spikes
  // under the ring road's shelf and then the spires of the towers let down where it was, the long span's pylons, the
  // ringed spire of the mourning, the quay's gantries. It goes to ground in arcs, a quarter of a
  // second at a time, each on its own clock and to somewhere else every time,
  // more often every lap, and all of them when the storm strikes. And every
  // strike is seen: a bolt out of the veil, ahead and off to one side.

  // The arcs there are to draw: ARCS of them, from gArcA to gArcB, struck as
  // hard as gArcP (0: not at all). Filled once a pixel by arcsNow(), before
  // anything is shaded, so a surface can be lit by the nearest of them.
  const int ARCS = 7;
  vec3  gArcA[7];
  vec3  gArcB[7];
  float gArcP[7];

  // The world's z of a place zw metres past the first gate: the lap of it nearest the eye.
  float nearZ (float zw) { return gRo.z + lapDz(zw, gCamZ); }

  void arcsNow () {
    for (int k = 0; k < ARCS; k++) {
      float fk  = float(k);
      gArcP[k]  = 0.0;
      if (k == 4) {
        // The last of them is the storm's own: the bolt that breaks the floor
        // (uBreak), out of the veil and down to where the piece goes, for 0.3 s;
        // and for three seconds after, what is left of it, up out of the hole.
        if (uBreak.w < 0.5 || uBreak.z > 3.3) continue;
        float hb = hash11(uBreak.w + 5.0);
        gArcB[k] = vec3(uBreak.x, -0.6, nearZ(uBreak.y));
        if (uBreak.z < 0.3) {
          gArcA[k] = gArcB[k] + vec3(18.0 * (hb - 0.5), VEIL_Y, 16.0);
          gArcP[k] = 0.7 + 0.3 * hash11(floor(gT * 24.0) + 3.0);
        }
        else {
          gArcA[k] = gArcB[k] + vec3(3.0 * (hb - 0.5), 5.0 + 5.0 * hb, 2.0 * (fract(hb * 7.7) - 0.5));
          gArcP[k] = 0.55 * exp(-1.1 * (uBreak.z - 0.3)) * step(0.3, hash11(floor(gT * 17.0) + 9.0));
        }
        continue;
      }
      if (k == 6) {
        // The strike itself, while its light lasts: out of the veil, 90 to 260 m
        // ahead and up to 60 m off to one side, down the way to the road or
        // onto a roof beside it; where it falls is the strike's own, so its
        // second and third strokes come down the same way, kinked anew.
        if (uPulse.y < 0.25) continue;
        float hs = hash11(uPulse.w * 1.37 + 0.5);
        float sx = (hash11(uPulse.w * 2.11 + 1.7) < 0.5 ? -1.0 : 1.0) * (4.0 + 56.0 * fract(hs * 7.3));
        gArcB[k] = vec3(sx, abs(sx) < 14.0 ? 0.0 : 30.0 + 40.0 * fract(hs * 3.1), gRo.z + 90.0 + 170.0 * hs);
        gArcA[k] = vec3(gArcB[k].x + 60.0 * (fract(hs * 5.7) - 0.5), VEIL_Y, gArcB[k].z + 40.0 * (fract(hs * 9.3) - 0.5));
        gArcP[k] = 1.6 * uPulse.y;
        continue;
      }
      // Each has its own period, and a turn to strike in every one of them.
      float per = 1.7 + 0.31 * fk;
      float ph  = gT / per + fk * 0.37;
      float ev  = floor(ph);
      float age = fract(ph) * per;
      float h   = hash21(vec2(ev, fk + 3.0));
      float h2  = fract(h * 7.3), h3 = fract(h * 13.7), h4 = fract(h * 29.1), h5 = fract(h * 53.3);
      // A rung of light between a pylon's legs or a gantry's takes its time; the others are a crack.
      bool  rung = (k == 2 && h4 < 0.55) || (k == 5 && h4 < 0.4);
      float dur  = rung ? 1.1 + 0.8 * h2 : 0.16 + 0.34 * h2;
      // It takes nearly one turn in two at the start and nearly all of them by the end, and any turn the storm strikes in.
      float p = step(age, dur) * step(fract(h * 71.9), 0.45 + 0.5 * uRot.x);
      p = max(p * (0.55 + 0.45 * hash11(floor(gT * 24.0) + fk * 7.0)), step(0.35, uPulse.y) * uPulse.y);
      // Most of the time it is not struck, and where it would go is not worked out.
      if (p <= 0.0) continue;

      vec3 a, b;
      if (k < 2) {
        // While the shelf hangs, one of its spikes; once it has gone, the spire of
        // a tower let down in its place. Across the drop to the wall's face, or to one of the road's parapets.
        float ci = 2.0 * fk + 1.0;
        float zb = (h3 - 0.5) * 30.0;
        float zc = nearZ(Z1 + (ci + 0.5) * CELL);
        if (uFall <= 0.0)
          a = vec3(-9.0 - CLIFF_OFF - 14.0 * h5, SHELF_SOLE - 9.0, zc + 6.0 * (h5 - 0.5));
        else {
          vec3 at = hungAt(ci);
          if (at.y > VEIL_Y - 20.0) continue;
          a = vec3(at.x - 17.0 * at.z, at.y - 17.0, zc);
        }
        b = h4 < 0.45 ? vec3(-13.0 - CLIFF_OFF, 8.0 + 24.0 * h2, zc + zb) : vec3(h4 < 0.8 || uFall > 0.0 ? 7.2 : -7.2, 1.2, zc + zb);
      }
      else if (k == 2) {
        // A pylon: a rung of light between its legs, climbing; or off its top to the deck.
        float zc = nearZ(Z4 + (h5 < 0.5 ? 1.5 : 6.5) * CELL);
        if (rung) {
          float y = mix(24.0, 58.0, sat(age / dur));
          a = vec3(-8.1, y, zc);
          b = vec3(8.1, y + 4.0 * (h3 - 0.5), zc);
        }
        else {
          float sx = h3 < 0.5 ? -1.0 : 1.0;
          a = vec3(sx * 9.0, 64.0, zc);
          b = vec3(sx * 7.2 * (h2 < 0.5 ? 1.0 : -1.0), 1.2, zc + (h3 - 0.5) * 44.0);
        }
      }
      else if (k == 5) {
        // A gantry of the quay: a rung of light climbing between its legs; or
        // off the end of its beam over the water, down to the tide; or off a
        // leg to a bollard.
        float zc = nearZ(Z2 + (1.0 + 2.0 * floor(h5 * 3.0) + 0.5) * CELL);
        if (rung) {
          float y = mix(1.5, 13.5, sat(age / dur));
          a = vec3(-7.6, y, zc);
          b = vec3(11.6, y + 2.5 * (h3 - 0.5), zc);
        }
        else if (h4 < 0.75) {
          a = vec3(-20.0, 14.4, zc);
          b = vec3(-20.0 + 8.0 * (h2 - 0.5), uRot.y, zc + 10.0 * (h3 - 0.5));
        }
        else {
          a = vec3(-7.0, 6.0 + 6.0 * h2, zc);
          b = vec3(-8.0, 0.85, zc + 6.0 * floor((h3 - 0.5) * 4.0 + 0.5));
        }
      }
      else {
        // The mourning's spire: off one of its rings, to the other, to a stele, to the far side of the way.
        float zc = nearZ(Z5 + 96.0);
        float th = h * 40.0;
        float y  = h2 < 0.5 ? 20.0 : 44.0;
        a = vec3(34.0 + 7.0 * cos(th), y, zc + 7.0 * sin(th));
        if (h4 < 0.3)       b = vec3(34.0 + 7.0 * cos(th + 0.7), 64.0 - y, zc + 7.0 * sin(th + 0.7));
        else if (h4 < 0.75) b = vec3(10.0 + 7.0 * step(0.5, h3), 6.0 + 3.0 * h5, zc + (h3 - 0.5) * 60.0);
        else                b = vec3(-10.0 - 7.0 * step(0.5, h3), 6.0 + 3.0 * h5, zc + (h5 - 0.5) * 50.0);
      }
      gArcA[k] = a;
      gArcB[k] = b;
      gArcP[k] = p * step(length(0.5 * (a + b) - gRo), 230.0);
    }
  }

  // A number between -1 and 1 at x, straight from one whole x to the next: a kink at each.
  float kink (float x) {
    float i = floor(x);
    return mix(hash11(i), hash11(i + 1.0), x - i) * 2.0 - 1.0;
  }

  // Where an arc from a to b is, s of the way along it: off its straight
  // line by kinks of three sizes, most in the middle, none at its ends, and
  // not where it was a twentieth of a second ago.
  vec3 arcAt (vec3 a, vec3 b, float s, float seed) {
    vec3  ab = b - a;
    float L  = length(ab);
    vec3  e1 = normalize(cross(ab, vec3(0.31, 0.9, 0.3)));
    vec3  e2 = cross(ab / L, e1);
    float k  = seed + 17.0 * floor(gT * 20.0);
    vec2  j  = vec2(kink(s * 6.0 + k) + 0.45 * kink(s * 17.0 + k * 1.7) + 0.2 * kink(s * 43.0 + k * 2.3),
                    kink(s * 6.0 + k + 51.0) + 0.45 * kink(s * 17.0 + k * 1.7 + 51.0) + 0.2 * kink(s * 43.0 + k * 2.3 + 51.0));
    return a + ab * s + (e1 * j.x + e2 * j.y) * 0.075 * L * sqrt(max(sin(PI * s), 0.0));
  }

  // How much of one arc a ray sees, as far as 'reach': a thread, and the air
  // round it; wide is how much thicker than a coil's arc it is (a bolt's is three times).
  float arcGlow (vec3 ro, vec3 rd, float reach, vec3 a, vec3 b, float seed, float wide) {
    vec3  ab  = b - a;
    vec3  w0  = ro - a;
    float bq  = dot(rd, ab), cq = dot(ab, ab);
    float den = cq - bq * bq;
    float s   = den > 1e-4 ? clamp((dot(ab, w0) - bq * dot(rd, w0)) / den, 0.0, 1.0) : 0.5;
    // Twice: the nearest of the straight line, then the nearest of the line through where the arc is there.
    vec3  c   = arcAt(a, b, s, seed);
    float t   = dot(c - ro, rd);
    s = clamp(dot(ro + rd * t - a - (c - a - ab * s), ab) / cq, 0.0, 1.0);
    c = arcAt(a, b, s, seed);
    t = dot(c - ro, rd);
    if (t < 0.0 || t > reach) return 0.0;
    float dist = length(c - ro - rd * t);
    float w    = (0.035 + 0.0015 * t) * wide;
    float g    = w / (dist + w);
    return (g * g * 2.2 + 0.1 * exp(-dist * 0.55)) * exp(-t * 0.004) * (1.0 - smoothstep(reach - 1.5, reach, t));
  }

  // All of them along a ray, each with a fork off its middle.
  vec3 arcs (vec3 ro, vec3 rd, float reach) {
    float sum = 0.0;
    for (int k = 0; k < ARCS; k++) {
      float p = gArcP[k];
      if (p <= 0.0) continue;
      float fk = float(k) * 9.0;
      float wd = k == 6 ? 3.0 : 1.0;
      vec3  a  = gArcA[k], b = gArcB[k];
      sum += p * arcGlow(ro, rd, reach, a, b, fk, wd);
      vec3  f  = arcAt(a, b, 0.42, fk);
      vec3  ab = b - a;
      float h  = hash11(fk + floor(gT * 6.0));
      vec3  to = f + 0.38 * ab + 0.3 * length(ab) * normalize(vec3(h - 0.5, -0.35, fract(h * 9.1) - 0.5));
      sum += 0.45 * p * arcGlow(ro, rd, reach, f, to, fk + 3.0, wd);
    }
    return mix(VIOLET, vec3(0.86, 0.74, 1.0), sat(sum * 0.5)) * sum * 1.6;
  }

  // What the arcs put on a surface at p: each a light at its own middle.
  vec3 arcLight (vec3 p, vec3 n) {
    vec3 sum = vec3(0.0);
    for (int k = 0; k < ARCS; k++) {
      if (gArcP[k] <= 0.0) continue;
      vec3  v  = 0.5 * (gArcA[k] + gArcB[k]) - p;
      float d2 = dot(v, v);
      sum += VIOLET * gArcP[k] * (0.3 + 0.7 * max(dot(n, v) * inversesqrt(d2), 0.0)) * (26.0 / (26.0 + d2));
    }
    return sum * 1.5;
  }
`

// perf: arcsNow is four hashes for each of the five coils and, for an arc
// that is struck, a handful more; the bolt and the strike are a compare each
// until there is one. An arc along a ray is two closed-form nearest points
// (twelve hashes each) and its fork the same again, only while it is struck.
// No map.
