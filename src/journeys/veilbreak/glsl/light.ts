// Light: the red strips, the surfaces, and what the air does with all of it.
//
// The order is the scene's own: the air first (it is the ambient, the fog and
// every reflection), then the one key, the light through the tears, patterned
// by `leak` and shadowed by a short march where the build has one, then the
// lamps, which are lines and so are closed forms. Nothing here is tone mapped:
// the film has the curve (look.ts).

import { ATTENDANT } from '𐕣/glsl/attendant'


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
    return mix(dark, uAir.rgb * 2.0 + uSun * 0.12, open);
  }

  // --- the arcs --------------------------------------------------------------------------

  // What is high and pointed in this city has a charge on it: the spires of
  // the towers let down over the ring road, the long span's pylons, the
  // ringed spire of the mourning. It goes to ground in arcs, a quarter of a
  // second at a time, each on its own clock and to somewhere else every time,
  // more often every lap, and all of them when the storm strikes.

  // The arcs there are to draw: ARCS of them, from gArcA to gArcB, struck as
  // hard as gArcP (0: not at all). Filled once a pixel by arcsNow(), before
  // anything is shaded, so a surface can be lit by the nearest of them.
  const int ARCS = 4;
  vec3  gArcA[4];
  vec3  gArcB[4];
  float gArcP[4];

  // The world's z of a place zw metres past the first gate: the lap of it nearest the eye.
  float nearZ (float zw) { return gRo.z + lapDz(zw, gCamZ); }

  void arcsNow () {
    for (int k = 0; k < ARCS; k++) {
      float fk  = float(k);
      // Each has its own period, and a turn to strike in every one of them.
      float per = 1.7 + 0.31 * fk;
      float ph  = gT / per + fk * 0.37;
      float ev  = floor(ph);
      float age = fract(ph) * per;
      float h   = hash21(vec2(ev, fk + 3.0));
      float h2  = fract(h * 7.3), h3 = fract(h * 13.7), h4 = fract(h * 29.1), h5 = fract(h * 53.3);
      // A pylon's rung of light between its legs takes its time; the others are a crack.
      bool  rung = k == 2 && h4 < 0.55;
      float dur  = rung ? 1.1 + 0.8 * h2 : 0.16 + 0.34 * h2;
      // It takes one turn in three at the start and most of them by the end, and any turn the storm strikes in.
      float p = step(age, dur) * step(fract(h * 71.9), 0.3 + 0.55 * uRot.x);
      p = max(p * (0.55 + 0.45 * hash11(floor(gT * 24.0) + fk * 7.0)), step(0.35, uPulse.y) * uPulse.y);
      gArcP[k] = 0.0;
      // Most of the time it is not struck, and where it would go is not worked out.
      if (p <= 0.0) continue;

      vec3 a, b;
      if (k < 2) {
        // A tower's spire, to the cliff's top or to one of the road's parapets.
        float ci = 2.0 * fk + 1.0;
        if (h5 < 0.5 && hungAt(ci - 1.0).y < VEIL_Y - 20.0) ci -= 1.0;
        vec3  at = hungAt(ci);
        float zc = nearZ(Z1 + (ci + 0.5) * CELL);
        a = vec3(at.x - 17.0 * at.z, at.y - 17.0, zc);
        float zb = (h3 - 0.5) * 30.0;
        b = h4 < 0.45 ? vec3(-15.8, cliffTop((ci + 0.5) * CELL + zb), zc + zb) : vec3(h4 < 0.8 ? -7.2 : 7.2, 1.2, zc + zb);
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

  // How much of one arc a ray sees, as far as 'reach': a thread, and the air round it.
  float arcGlow (vec3 ro, vec3 rd, float reach, vec3 a, vec3 b, float seed) {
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
    float w    = 0.035 + 0.0015 * t;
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
      vec3  a  = gArcA[k], b = gArcB[k];
      sum += p * arcGlow(ro, rd, reach, a, b, fk);
      vec3  f  = arcAt(a, b, 0.42, fk);
      vec3  ab = b - a;
      float h  = hash11(fk + floor(gT * 6.0));
      vec3  to = f + 0.38 * ab + 0.3 * length(ab) * normalize(vec3(h - 0.5, -0.35, fract(h * 9.1) - 0.5));
      sum += 0.45 * p * arcGlow(ro, rd, reach, f, to, fk + 3.0);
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

  // --- what is on the tide at the end ----------------------------------------------------

  // A number for a whole place on a plane. hash21 comes round again every
  // fifty whole numbers one way and twenty the other, which a field this fine
  // shows as rows.
  float hashAt (vec2 i) { return hash11(i.x + 7100.0 * hash11(i.y + 0.5)); }

  // How much of the tide at zw, in the last of the third lap, has them on it:
  // in patches as the long span ends, and all of it by the stop.
  float matOf (vec2 x, float zw) {
    float far = 1.0 - smoothstep(96.0, 130.0, abs(lapDz(zw, Z5 + 84.0)));
    float th  = mix(0.95, -0.25, smoothstep(0.905, 0.985, uRot.x));
    return far * smoothstep(th - 0.08, th + 0.08, fbm2(x * 0.06 + 13.0));
  }

  // What the tide is covered in there: grubs, a finger long, pale, each one
  // bending and turning in its own time, on top of one another. x is metres
  // on the tide (across the route, and past the first gate: the field's seam is
  // under the gate), px how much of it a pixel takes. Their cover in a and their
  // colour before the light in rgb; n is the way the nearest of them faces.
  // A long way off they are less than a pixel each, and what is left of them
  // is that they do not keep still.
  vec4 maggots (vec2 x, float px, out vec3 n) {
    const float C = 0.11;
    vec2  g    = x / C;
    vec2  id   = floor(g);
    vec2  f    = g - id;
    float aa   = px / C;
    float best = -1.0;
    float band = 0.0;
    float tone = 0.0;
    vec2  lean = vec2(0.0);
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2  o   = vec2(float(i), float(j));
        float h   = hashAt(id + o);
        float th  = h * 40.0 + 0.8 * sin(gT * (1.4 + 2.0 * fract(h * 7.1)) + h * 90.0);
        vec2  dir = vec2(cos(th), sin(th));
        vec2  c   = o + 0.5 + 0.8 * (vec2(fract(h * 13.3), fract(h * 29.7)) - 0.5) + dir * 0.1 * sin(gT * 0.9 + h * 50.0);
        vec2  q   = f - c;
        float u   = dot(q, dir);
        float v   = dot(q, vec2(-dir.y, dir.x)) + 0.07 * sin(u * 8.0 + gT * (3.5 + 3.0 * fract(h * 3.7)) + h * 70.0);
        float len = 0.3 + 0.16 * fract(h * 5.3);
        float r   = 0.15 * (1.0 - 0.5 * sat(abs(u) / len) * sat(abs(u) / len));
        float d   = length(vec2(max(abs(u) - len, 0.0), v)) - r;
        // The one on top is the one that stands highest here.
        float up  = sat(-d / r) + 0.3 * h;
        if (d < aa && up > best) {
          best = up;
          band = 0.8 + 0.2 * sin(u * 52.0 + h * 9.0);
          tone = 0.75 + 0.5 * fract(h * 17.9);
          lean = vec2(-dir.y, dir.x) * v / r;
        }
      }
    }
    float cover = best > -0.5 ? 1.0 : 0.0;
    float dome  = sqrt(sat(1.0 - dot(lean, lean)));
    n = normalize(vec3(lean.x, 1.2 * dome + 0.25, lean.y));
    vec3 col = vec3(0.8, 0.72, 0.56) * tone * band * (0.22 + 0.78 * dome);
    // Past where one can be told from the next: their mean, and it seethes.
    float blur = smoothstep(0.25, 1.1, aa);
    float see  = hashAt(floor(gl_FragCoord.xy) + 19.0 * floor(gT * 14.0));
    col   = mix(col, vec3(0.8, 0.72, 0.56) * (0.3 + 0.4 * see), blur);
    cover = mix(cover, 0.7 + 0.3 * see, blur);
    n     = normalize(mix(n, vec3(0.0, 1.0, 0.0), blur));
    return vec4(col, cover);
  }

  // Every now and then, for a few frames, there are no grubs: what was taken
  // for them is the picture's own noise. One burst in every 4.3 s, a tenth to
  // a third of a second of it, and one in three of them comes twice.
  float snow () {
    float ev  = floor(gT / 4.3);
    float h   = hash11(ev + 7.0);
    float age = gT - ev * 4.3 - 3.6 * fract(h * 9.7);
    float dur = 0.1 + 0.22 * h;
    return step(0.0, age) * step(age, dur) + step(0.67, h) * step(dur + 0.12, age) * step(age, dur + 0.2);
  }

  // The tide where a ray meets it, t along it: black, and the veil in it;
  // and at the end, what is on it.
  vec3 seaAt (vec3 ro, vec3 rd, float t) {
    vec3  col = tideAt(ro, rd, t);
    vec3  p   = ro + rd * t;
    float zw  = lapZ(p.z);
    float mat = uRot.x > 0.9 ? matOf(p.xz, zw) : 0.0;
    if (mat <= 0.0) return col;

    if (snow() > 0.5) {
      // Snow: the same every way it is looked at, because it is not out there.
      vec2  cell = floor(gl_FragCoord.xy * (540.0 / iResolution.y) * vec2(0.5, 1.0));
      float s    = hashAt(cell + 31.0 * floor(gT * 30.0));
      float line = step(0.93, hash11(cell.y + 5.0 * floor(gT * 30.0)));
      return mix(col, vec3(0.015 + 0.4 * s * s + 0.2 * line * s), mat);
    }

    vec3  n;
    float px = t / (0.9 * iResolution.y) / max(abs(rd.y), 0.08);
    vec4  m  = maggots(vec2(p.x, zw), px, n);
    // They are lit as anything is: the air, the tear overhead, the strips, an arc.
    float ch = chapterAt(zw);
    vec4  sa, sb;
    stripsOf(ch, sa, sb);
    vec3  r     = reflect(rd, n);
    float gw    = 0.05 + 0.0013 * t;
    vec3  strip = stripAt(p, n, r, sa, zw, 1.0, 0.3, gw) + stripAt(p, n, r, sb, zw, 2.0, 0.3, gw);
    vec3  light = uAir.rgb * (6.0 + 6.0 * n.y) + uSun * leak(p) * sat(dot(n, SUN)) + stripHue(ch) * strip.x * 1.7 * (1.0 - 0.45 * uRot.x) + arcLight(p, n);
    vec3  wet   = (uSun * leak(p) * pow(max(dot(r, SUN), 0.0), 40.0) + stripHue(ch) * strip.y + uAir.rgb * 14.0 * pow(clamp(r.y, 0.0, 1.0), 6.0)) * 0.5;
    return mix(col, m.rgb * light + wet, mat * m.a);
  }

  // --- the attendant ---------------------------------------------------------------------

  ${ATTENDANT}

  // The man who is in every journey (docs/the-attendant.md), in front of what
  // the march found. He is in this one three times, once a lap, each time
  // nearer, never where he was, and always with a light behind him:
  //   the first lap   on the red stair, against its lit steps, until the walk is 19 m off
  //   the second      in the road, far down the long span, against where its strips meet, until it is 28 m off
  //   the third       in the road, in the brood hall, ten metres ahead, for a slip's few frames
  // Black: he is lit by nothing. The air is seen only as far as he stands.
  vec3 attendant (vec3 col, vec3 ro, vec3 rd, inout float reach) {
    vec3  at   = vec3(0.0);
    float near = 0.0;
    float tall = 1.0;
    if (slip(3.0) > 0.5) {
      at   = vec3(uSpot.x, max(uRot.y, 0.0) - 0.02, nearZ(uSpot.z));
      tall = uSpot.w;
    }
    else if (uRot.x < 0.3) {
      at   = vec3(18.0, 3.25, nearZ(106.0));
      near = 19.0;
    }
    else if (uRot.x < 0.62) {
      at   = vec3(0.3, 0.0, nearZ(Z4 + 150.0));
      near = 28.0;
    }
    else return col;
    vec3 off = at - ro;
    if (dot(off, off) < near * near || dot(off, off) > 160.0 * 160.0) return col;
    float far;
    float cover = attendantOn(ro, rd, at, tall, reach, 1.0 / (0.9 * iResolution.y), far);
    if (cover > 0.5) reach = far;
    return mix(col, mix(airAt(rd), vec3(0.003, 0.003, 0.004), exp(-far * uAir.a)), cover);
  }

  // --- the slips' own pictures ------------------------------------------------------------

  // An eye in a wall: e is across the wall and up it, in half-widths of the
  // eye, 'open' its lids and 'look' where its iris has gone to. Its light in
  // rgb, and in a how much of the wall it has taken. The mourner's eye, near
  // enough: fibred, slit, wet.
  vec4 wallEye (vec2 e, float open, vec2 look) {
    float lid   = 0.52 * open * (1.0 - e.x * e.x);
    float cover = (1.0 - smoothstep(-0.03, 0.03, abs(e.y) - lid)) * step(abs(e.x), 1.0);
    vec2  ip    = e - look;
    float pr    = length(ip) / 0.46;
    float fib   = 0.6 + 0.4 * sin(atan(ip.y, ip.x) * 17.0 + 3.0 * vnoise(ip * 9.0));
    vec3  iris  = TEAL * (0.35 + 0.65 * fib) * (1.0 - 0.6 * smoothstep(0.55, 0.95, pr)) + TEAL * exp(-pr * pr * 9.0) * 0.6;
    iris *= 1.0 - smoothstep(0.94, 1.04, pr);
    float pupil = 1.0 - smoothstep(0.0, 0.05, abs(ip.x) - 0.075 * sqrt(max(1.0 - pr * pr * 1.3, 0.0)));
    iris  = mix(iris, vec3(0.0), pupil * step(pr, 0.86));
    iris += vec3(0.9, 1.0, 0.95) * (1.0 - smoothstep(0.0, 0.05, length(e - vec2(-0.2, 0.2 * open))));
    return vec4(iris, cover);
  }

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

  // How near u is to the edge of its cell in a field of scattered points, 0
  // on the edge: what a thing that has cracked through is cracked into.
  float crackle (vec2 u) {
    vec2  i  = floor(u);
    vec2  f  = fract(u);
    float f1 = 8.0, f2 = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2  g = vec2(float(x), float(y));
        vec2  o = g + vec2(hash21(i + g), hash21(i + g + 37.0)) - f;
        float d = dot(o, o);
        if (d < f1) { f2 = f1; f1 = d; }
        else if (d < f2) f2 = d;
      }
    }
    return sqrt(f2) - sqrt(f1);
  }

  // --- a surface -------------------------------------------------------------------------

  // 'live' is how far the thing has woken (gLive at the hit).
  vec3 shade (vec3 p, vec3 rd, vec3 n, float t, float mat, vec2 tag, float live) {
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
      if (tag.x > 0.5) {
        // Rock: the ground's own, on edge or adrift. Bedded, and cracked
        // through, and what is under the city shows in the cracks and on
        // whatever of a piece faces down.
        float bed = vnoise(vec2(p.y * 1.6 + 2.5 * grime, 0.3 * (p.x + p.z)));
        base = vec3(0.19, 0.175, 0.18) * (0.4 + 0.8 * bed) * (0.8 + 0.4 * fine);
        vec2  u  = abs(n.y) > 0.6 ? p.xz : vec2(p.z + 0.3 * p.x, p.y);
        float ck = crackle(u * 0.23 + 0.7 * grime);
        float w  = 0.011 + 0.0011 * t;
        float in_ = 1.0 - smoothstep(w, 2.0 * w, ck);
        base *= 1.0 - 0.94 * in_;
        // Not every crack goes all the way down: it is lit in runs.
        float deep = smoothstep(0.5, 0.72, vnoise(u * 0.11 + 31.0));
        glow += VIOLET * (in_ * deep * 0.5 + 0.3 * tag.y * sat(-n.y) * (0.4 + 0.6 * bed))
              * (0.25 + 0.75 * rot + 2.5 * uPulse.y) * (0.65 + 0.35 * sin(gT * 0.7 + 0.37 * p.y + 5.0 * grime));
      }
    }
    else if (mat < 1.5) {
      // The black: and one of the standing that has not woken is the stone it stood as.
      float fl = fleshOf(live);
      base  = mix(base * 1.15, vec3(0.007, 0.007, 0.01), fl);
      gloss = mix(0.3, 0.93, fl);
    }
    else if (mat < 2.5) {
      // A slug, and the one the size of a street (tag.y): the same skin, grown.
      float big  = step(0.5, tag.y);
      float skin = big > 0.5 ? fbm3(p * 0.17 + 5.0) : grime;
      base  = mix(vec3(0.045, 0.055, 0.03), vec3(0.17, 0.14, 0.075), smoothstep(0.35, 0.7, skin)) * (0.7 + 0.5 * fine);
      // The big one is banded along its length, and pale underneath: its foot is what the road sees of it.
      base *= 1.0 - 0.35 * big * (0.5 + 0.5 * sin(p.z * 2.3 + 6.0 * skin));
      base  = mix(base, vec3(0.34, 0.3, 0.24) * (0.55 + 0.6 * skin), big * (1.0 - smoothstep(-0.5, 0.1, n.y)));
      // Asleep, the big one is dull and dark: a length of something along the roofs.
      base *= 0.45 + 0.55 * live;
      gloss = mix(0.3, 0.78, live);
      // Nodules, lit: down the back of a small one, and in the big one's flanks.
      glow += TEAL * smoothstep(0.7, 0.8, vnoise3(p * mix(4.6, 0.6, big) + tag.x * 30.0)) * sat(mix(n.y * 2.0, 1.0 - 1.2 * abs(n.y), big))
            * (0.25 + 0.2 * sin(gT * 1.3 + tag.x * 40.0)) * (1.0 + 1.2 * big) * live;
    }
    else if (mat < 3.5) {
      base  = vec3(0.62, 0.6, 0.55) * (0.72 + 0.36 * grime);
      gloss = 0.42;
    }
    else if (mat < 4.5) {
      // A clutch: lit from inside. It lets most through where the ray crosses
      // most of it, and least at its edge, where the ray only grazes the skin.
      // What is in each egg is dark and curled, and lies a way under the skin
      // along the ray, so it slides against the skin as the walk goes by. The
      // skin is veined.
      float s     = tag.y;
      float ndv0  = sat(dot(n, -rd));
      float thick = ndv0 * ndv0 * (3.0 - 2.0 * ndv0);
      float rim   = 1.0 - ndv0;
      vec3  deep  = (p + rd * s * (0.25 + 0.5 * thick)) / s;
      float young = smoothstep(0.4, 0.78, vnoise3(deep * 1.7 + tag.x * 40.0));
      float vein  = 1.0 - smoothstep(0.0, 0.022, abs(vnoise3(p * 3.4 / s + tag.x * 17.0) - 0.5));
      base  = mix(vec3(0.012, 0.035, 0.025), vec3(0.05, 0.08, 0.045), thick);
      gloss = 0.9;
      glow += GEL * ((0.05 + 0.62 * thick) * (1.0 - 0.68 * young) * (1.0 - 0.45 * vein) + 0.22 * rim * rim * rim)
            * (0.65 + 0.35 * sin(gT * 1.1 + tag.x * 31.0)) * (0.55 + 0.5 * rot);
    }
    else if (mat > 6.5) {
      // An eye. One big enough to be seen as one is a wet black ball with its
      // iris on the camera, wherever the camera is, and the pupil in it a slit.
      float lit = 1.0;
      base  = vec3(0.0);
      gloss = 0.95;
      if (tag.y > 1.5) {
        float at   = sat(dot(n, -rd));
        vec3  side = normalize(cross(vec3(0.0, 1.0, 0.0), rd));
        vec2  e    = vec2(dot(n, side), dot(n, cross(rd, side)));
        float slit = (1.0 - smoothstep(0.02, 0.05, abs(e.x) - 0.05 * (1.0 - e.y * e.y * 6.0))) * (1.0 - smoothstep(0.34, 0.4, abs(e.y)));
        float fib  = 0.55 + 0.45 * sin(atan(e.y, e.x) * 19.0 + 3.0 * vnoise(e * 9.0));
        lit   = smoothstep(0.8, 0.84, at) * (1.0 - slit) * fib * (0.35 + 0.65 * smoothstep(0.84, 0.97, at));
        // Round the iris it is veined.
        base  = vec3(0.05, 0.012, 0.012) * smoothstep(0.55, 0.75, vnoise3(p * 2.6)) * (1.0 - smoothstep(0.8, 0.84, at));
      }
      glow += TEAL * tag.x * lit * (1.5 + 3.0 * uEnd.y);
    }
    else if (mat > 5.5) {
      // A coil: black, wet, ribbed. Where it is old enough it is plated down its
      // back, and in the grooves between two ribs it is lit from inside.
      // Until it wakes it is what it stood as: a post, a pipe, a cable, of
      // painted steel gone dull, with a band at every joint.
      float rib   = 0.5 + 0.5 * sin(tag.x);
      float plate = smoothstep(0.25, 0.45, tag.y) * smoothstep(0.1, 0.3, rib);
      vec3  steel = base * (0.8 - 0.25 * smoothstep(0.96, 0.99, sin(tag.x * 0.11)));
      vec3  skin  = mix(vec3(0.012, 0.01, 0.017) * (0.5 + 0.8 * rib), vec3(0.5, 0.48, 0.43) * (0.7 + 0.4 * grime), plate);
      // It goes dark and wet from wherever it began to: in patches, not all at once.
      float fl    = fleshOf(live);
      float turn  = smoothstep(0.0, 0.3, fl * 1.3 - 0.6 * fbm3(p * 0.6 + 11.0) * (1.0 - fl));
      base  = mix(steel, skin, turn);
      gloss = mix(0.34, mix(0.9, 0.6, plate), turn);
      glow += mix(VIOLET, TEAL, step(0.25, tag.y)) * (1.0 - smoothstep(0.0, 0.14, rib)) * turn * fl
            * (0.04 + 0.26 * rot + 0.6 * uPulse.y) * (0.6 + 0.4 * sin(gT * 0.9 + tag.x * 0.15));
    }
    else {
      // A facade: darker concrete, a ledge at every floor, and its windows: two
      // panes and a mullion. Which face decides which way they run.
      // One let down out of the veil is paler, and most of its rooms are lit.
      float hung = step(tag.x, -1.5);
      base *= 0.62 + 0.5 * hung;
      if (abs(n.y) < 0.5) {
        vec2  g    = (abs(n.x) > abs(n.z) ? vec2(p.z, p.y) : vec2(p.x, p.y)) / vec2(2.5, 3.1);
        vec2  id   = floor(g);
        vec2  f    = fract(g);
        float far  = smoothstep(50.0, 120.0, t);
        base *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.07, f.y)) * (1.0 - far);
        float pane = smoothstep(0.12, 0.16, f.x) * (1.0 - smoothstep(0.84, 0.88, f.x)) * smoothstep(0.34, 0.38, f.y) * (1.0 - smoothstep(0.76, 0.8, f.y))
                   * smoothstep(0.012, 0.03, abs(f.x - 0.5));
        float h    = hash21(id + tag.x * 53.0);
        // A floor is lit or it is not, most of it: then a window here and there. Fewer every lap, and the sheds have theirs high up only.
        float flr  = hash11(id.y * 7.0 + tag.x * 131.0);
        float on   = step(0.82 + 0.17 * rot - 0.3 * step(0.72, flr) - 0.42 * hung, h) * (tag.x > 2.5 ? step(9.5, p.y) : 1.0);
        on *= 1.0 - 0.7 * step(0.965, h) * step(0.5, hash11(floor(gT * 9.0) + h * 91.0));
        // What is in the room: a blind part way down, a lamp that is strong or is not.
        float lamp = hash21(id + 9.0);
        float room = smoothstep(0.0, 0.5, f.y - 0.34 + 0.4 * hash21(id + 5.0)) * (0.12 + 0.88 * lamp * lamp);
        // A pane far off is less than a pixel: it goes to its mean before it can crawl.
        vec3 hueW = mix(mix(TEAL, vec3(0.3, 0.9, 0.95), lamp), RED, step(0.985, h));
        glow += hueW * mix(pane * on * room, 0.018 * (1.0 - rot), far) * 0.75;
        base  = mix(base, vec3(0.012), pane * (1.0 - far));
        gloss = mix(gloss, 0.9, pane * (1.0 - far));
      }
    }

    // What lies along three of the ring road's roofs has run down them.
    if (abs(mat - M_TOWER) < 0.5 && ch > 0.5 && ch < 1.5 && p.x < 0.0 && abs(zw - Z1 - COLOSSUS_Z) < 37.0) {
      float along = abs(n.x) > abs(n.z) ? p.z : p.x;
      float run   = (2.0 + 26.0 * vnoise(vec2(along * 0.8, 3.0)) * vnoise(vec2(along * 0.21, 9.0))) * (0.45 + 0.55 * rot);
      float slime = 1.0 - smoothstep(run - 1.2, run, COLOSSUS_Y - p.y);
      base  = mix(base, vec3(0.007, 0.007, 0.01), slime);
      gloss = mix(gloss, 0.93, slime);
      glow *= 1.0 - slime;
    }

    // --- the rot ---
    // It comes up from the foot of everything, in patches, and it is black. The
    // patches' edges are where it is still working: they are lit violet.
    if (mat < 0.5 || abs(mat - M_TOWER) < 0.5 || abs(mat - M_BONE) < 0.5 && tag.y < 0.5) {
      float creep = fbm3(p * vec3(0.33, 0.21, 0.33) + 3.0) + 0.16 * (1.0 - smoothstep(0.0, 3.0 + 16.0 * rot, p.y));
      float edge  = 0.76 - 0.64 * rot;
      float taken = smoothstep(edge - 0.035, edge + 0.035, creep);
      glow += VIOLET * exp(-abs(creep - edge) * 45.0) * (0.006 + 0.2 * rot) * (1.0 + 2.5 * uPulse.y) * (0.6 + 0.4 * sin(gT * 1.7 + creep * 40.0));
      base  = mix(base, vec3(0.007, 0.007, 0.01), taken);
      gloss = mix(gloss, 0.93, taken);
    }

    // It runs down every upright face as well, from wherever it has got in: a
    // thread here and there, then streaks, then curtains of it, and it is moving.
    if ((mat < 0.5 || abs(mat - M_TOWER) < 0.5) && abs(n.y) < 0.5) {
      float along = abs(n.x) > abs(n.z) ? p.z : p.x;
      float run   = 0.75 * vnoise(vec2(along * 2.3, p.y * 0.05 + gT * 0.005)) + 0.25 * vnoise(vec2(along * 9.0, p.y * 0.3 + gT * 0.02));
      float edge  = 0.93 - 0.5 * rot;
      float ooze  = smoothstep(edge, edge + 0.05, run);
      base  = mix(base, vec3(0.007, 0.007, 0.01), ooze);
      gloss = mix(gloss, 0.93, ooze);
      glow *= 1.0 - ooze;
    }

    // --- a slip: an eye, in whatever upright face is nearest the spot ---
    float lids = step(abs(uGlitch.x - 1.0), 0.5) * uGlitch.y;
    if (lids > 0.0 && abs(n.y) < 0.4 && (uGlitch.z < 0.5 ? abs(n.x) : abs(n.z)) > 0.7 && (mat < 0.5 || abs(mat - M_TOWER) < 0.5)) {
      vec3  v   = vec3(p.x - uSpot.x, p.y - uSpot.y, lapDz(zw, uSpot.z));
      float off = dot(v, n);
      vec3  tx  = normalize(cross(vec3(0.0, 1.0, 0.0), n));
      vec2  e   = vec2(dot(v, tx), v.y) / uSpot.w;
      if (abs(off) < 7.0 && dot(e, e) < 3.0) {
        vec3 toC = gRo - p + v;
        vec4 eye = wallEye(e, lids, clamp(vec2(dot(toC, tx), toC.y) * 0.03, -0.3, 0.3));
        // The wall is drawn back from it, and lit by it.
        float lip = exp(-max(abs(e.y) - 0.52 * lids * (1.0 - e.x * e.x), 0.0) * 7.0) * step(abs(e.x), 1.15);
        base  = mix(base * (1.0 - 0.75 * lip), vec3(0.003, 0.002, 0.005), eye.a);
        gloss = mix(gloss, 0.95, eye.a);
        glow  = glow * (1.0 - eye.a) + eye.rgb * eye.a * 2.4 + TEAL * 0.12 * lids * exp(-dot(e, e) * 1.3) * (1.0 - eye.a);
      }
    }

    // --- the floor is wet, and then it is under ---
    if (n.y > 0.9 && abs(p.y) < 0.04) {
      float relief = fbm2(p.xz * 0.42 + 7.0);
      float lip    = mix(0.36, 0.96, uRot.z);
      float pool   = 1.0 - smoothstep(lip - 0.03, lip + 0.03, relief);
      // A joint every three metres, where it is a floor that was laid.
      vec2  slab   = abs(fract(p.xz / 3.0) - 0.5) * 3.0;
      float joint  = (1.0 - smoothstep(0.012, 0.03 + 0.0012 * t, min(slab.x, slab.y))) * (1.0 - smoothstep(25.0, 60.0, t));
      base  *= 1.0 - 0.55 * joint * step(mat, 0.5) * (ch > 2.5 && ch < 3.5 ? 0.0 : 1.0);
      base  *= 1.0 - 0.6 * pool;
      // Where the ground let go the road is cracked through too, and lit from
      // under; and as the city comes down, so is every other floor that is open
      // to the veil.
      float torn = max(ch > 0.5 && ch < 1.5 ? 1.0 - smoothstep(84.0, 120.0, zw - Z1) : 0.0, 0.8 * uRot.w * (1.0 - covered(zw)));
      if (torn > 0.01 && mat < 0.5 && t < 70.0) {
        float ck = crackle(p.xz * 0.21 + 0.8 * relief);
        float w  = (0.008 + 0.022 * torn * relief + 0.0011 * t) * (0.4 + 0.6 * torn);
        float in_ = (1.0 - smoothstep(w, 2.0 * w, ck)) * (1.0 - smoothstep(40.0, 70.0, t));
        base *= 1.0 - 0.95 * in_;
        pool *= 1.0 - in_;
        float deep = smoothstep(0.45, 0.7, vnoise(p.xz * 0.09 + 31.0));
        glow += VIOLET * in_ * deep * torn * (0.2 + 0.6 * rot + 2.5 * uPulse.y) * (0.6 + 0.4 * sin(gT * 0.9 + 3.0 * relief + 0.2 * p.z));
      }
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
    float rough = (mat > 5.5 ? 0.16 : 0.035) + 0.25 * (1.0 - gloss) * (1.0 - gloss);
    float gw    = 0.05 + 0.0013 * t;
    vec3 strip  = stripAt(p, n, r, sa, zw, 1.0, rough, gw) + stripAt(p, n, r, sb, zw, 2.0, rough, gw);
    float dim   = 1.0 - 0.45 * rot;

    // The clutches, in the hall: the bay the point is in and the two either side of it.
    vec3 clutch = vec3(0.0);
    vec3 glint  = vec3(0.0);
    if (ch > 2.5 && ch < 3.5) {
      float zb = zw - Z3;
      float b0 = floor(zb / 6.0);
      for (int i = -1; i <= 1; i++) {
        vec4 c = clutchAt(b0 + float(i));
        if (c.w <= 0.0) continue;
        vec3  v    = vec3(c.x - p.x, 1.1 * c.w - p.y, c.z - zb);
        float d2   = dot(v, v);
        vec3  l    = v / sqrt(d2);
        float beat = c.w * (0.65 + 0.35 * sin(gT * 1.1 + fract(c.z * 0.37) * 31.0)) / (1.0 + 0.11 * d2);
        clutch += GEL * beat * max(dot(n, l), 0.0);
        glint  += GEL * beat * pow(max(dot(n, normalize(l - rd)), 0.0), 36.0);
      }
      clutch *= 1.4 * (0.55 + 0.5 * rot);
      glint  *= 1.6 * (0.55 + 0.5 * rot);
      // The hall's own walls are wet.
      if (mat < 0.5) gloss = max(gloss, 0.62);
    }

    vec3 hue = stripHue(ch);
    vec3 col = base * (amb * ao + sun * ndl + (hue * strip.x * 1.7 * dim + clutch) * ao + arcLight(p, n));

    // What is glossy shows the tear, the strips and the air itself.
    vec3  h    = normalize(SUN - rd);
    float shin = mix(10.0, 260.0, gloss * gloss);
    col += sun * pow(max(dot(n, h), 0.0), shin) * (0.03 + 2.2 * gloss * gloss) * step(0.0, ndl);
    col += envAt(p, r, zw) * (0.03 + 0.97 * fre) * gloss * gloss * (0.4 + 0.6 * ao);
    col += hue * strip.y * gloss * gloss * (mat > 5.5 ? 0.3 : 1.3) * dim + glint * gloss * ao;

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
            acc += share * share * slots * (exp(-s * a) - exp(-s * b)) * smoothstep(0.0, 1.6, deep) * (0.75 + 0.5 * vnoise(mid * 1.7 + gT * 0.03));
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

  // The clutches' light in the hall's air, each of them a point: the integral
  // of one over the square of the distance to it along the ray, in closed form.
  vec3 clutchHaze (vec3 ro, vec3 rd, float T) {
    float zb = gCamZ - Z3;
    if (zb < -60.0 || zb > Z4 - Z3 + 6.0) return vec3(0.0);
    vec3  o     = vec3(ro.x, ro.y, zb);
    float first = max(floor(zb / 6.0) - 1.0, 0.0);
    float acc   = 0.0;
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
    float phase = 0.34 + 1.5 * g * g * g;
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
    return uSun * (acc + 0.5 * under) * uAir.a * phase * 1.5;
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
      float m     = 1.0 - smoothstep(0.0, 0.045, length(fract(g) - 0.5 - off));
      acc += (uAir.rgb * 3.0 + uSun * 0.012) * m * (0.6 / depth) * (0.3 + 0.7 * rnd);
    }
    return acc;
  }
`

// perf: once a pixel. A hit is shaded with two or three fbm3 (the grime, the
// rot's creep, the big skin), one `leak`, each strip as a closed-form line
// light, and in the brood hall the three nearest clutches; the shadow march is
// behind uHeavy and behind the tear. The air is closed form too: SHAFT_CELLS
// cells of the veil along a ray (9, light 6), each one tear's bell as a polynomial chord,
// the roofs' openings as sheared boxes, the strips' haze as line integrals, and
// ASH_LAYERS of ash (6, light 3). No march here and no texture.
