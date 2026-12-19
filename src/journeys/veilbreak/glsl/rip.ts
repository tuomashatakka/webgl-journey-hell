// The sky over the white city (finale.ts), and its tearing. A clear sky, pale
// and high, the sun to the left; then from RIP_AT tears across it, each a
// hairline that runs out both ways from where it starts and opens. Inside,
// black, something slow and violet moving in the black, and eyes; at the
// lips, violet; round them the sky bruised; and out of their lower lips the
// black runs down the sky, in drips and in smoke. The tears are one wound in
// a skin: where two cross they are one hole, its lips turn in and are lit as
// the sun finds them, the skin is cut through to its flesh, pieces of it fall,
// and the thin cloud over the city draws back from it. It is the city's tears in the
// veil turned inside out: there the veil was dark and what came through it was
// light; here the sky is the light, and what comes through is not. From
// REACH_AT what was behind the veil the whole walk comes through the first
// tear: arms, black and wet, that the white sky shines in, violet at their
// edges, suckers down the side toward the city, writhing as they come down;
// two of them thin and long, with an eye at the end.
//
// All of it is in the sky's own angles, azimuth and elevation, as a sky is:
// the tears are lines in them and the arms tubes, shaded as tubes, so nothing
// here is marched, and whatever stands in front of it in the city hides it.

import { REACH_AT, RIP_AT, TEARS } from '../finale'

/** The sun over the white city: low on the left, a little ahead. */
const SUN   = [ -0.82, 0.53, 0.22 ]
const SUN_N = Math.hypot(SUN[0], SUN[1], SUN[2])

/** A number as GLSL spells a float. */
const f = (n: number): string => n.toFixed(4)

export const ripGlsl = /* glsl */`
  const float RIP_AT   = ${f(RIP_AT)};
  const float REACH_AT = ${f(REACH_AT)};
  // Half a tear's length, radians of azimuth, and how fast it runs out, radians a second.
  const float RIP_LEN = 1.35;
  const float RIP_RUN = 0.75;
  // The arms that come through the first tear: the last two are the thin ones.
  const int   ARMS = 8;
  const vec3  SUN_U  = vec3(${SUN.map(v => f(v / SUN_N)).join(', ')});
  const vec3  HAZE_U = vec3(1.02, 1.08, 1.2);
  const vec3  TORN    = vec3(1.05, 0.3, 2.3);
  const vec3  INK    = vec3(0.01, 0.0, 0.022);
  const vec3  SMOKE  = vec3(0.16, 0.05, 0.27);
  // The sky is a skin: its underside where it turns in at a tear, pale; and
  // the flesh of it, dark, where it is cut through.
  const vec3  TISSUE = vec3(0.66, 0.58, 0.76);
  const vec3  FLESH  = vec3(0.17, 0.035, 0.09);
  // Where the sun is, in the sky's own angles; and how many pieces each tear sheds.
  const vec2  SUN_AE = vec2(${f(Math.atan2(SUN[0], SUN[2]))}, ${f(Math.asin(SUN[1] / SUN_N))});
  const int   FLAKES = 7;

  // Seconds in the white city, and how far its sky has torn, 0..1: utopia() sets both.
  float gU;
  float gRip;

  // What the tearing takes of the day: the sky and its haze go a little violet, and darker.
  vec3 tintU () {
    return mix(vec3(1.0), vec3(0.8, 0.72, 0.94), 0.7 * gRip);
  }

  // The sky as it was: pale and high, white at the horizon, the sun's light in it.
  vec3 skyU (vec3 rd) {
    vec3  c = mix(vec3(1.15, 1.2, 1.32), vec3(0.18, 0.4, 1.5), pow(max(rd.y, 0.0), 0.35));
    float s = max(dot(rd, SUN_U), 0.0);
    c += vec3(1.0, 0.95, 0.86) * (pow(max(s, 0.0), 300.0) * 8.0 + pow(max(s, 0.0), 12.0) * 0.5 + s * s * 0.2);
    return mix(c, HAZE_U, 1.0 - smoothstep(-0.02, 0.06, rd.y)) * tintU();
  }

  // Tear k starts at (k.x, k.y), azimuth and elevation, runs with slope k.z,
  // and is its own k.w. Its line's elevation s radians of azimuth from its start.
  float tearLine (float s, vec4 k) {
    return k.y + k.z * s + 0.05 * sin(s * 4.7 + k.w) + 0.03 * (vnoise(vec2(s * 19.0 + k.w, k.w)) - 0.5) + 0.012 * (vnoise(vec2(s * 57.0 - k.w, 3.0)) - 0.5);
  }

  // A direction ae against tear k, tr seconds after it began: x how far above
  // its line, radians across it; y how far open it is there, half its width;
  // z how far along it from its start, 0..1 of its half-length.
  vec3 tearAt (vec2 ae, vec4 k, float tr) {
    float s    = ae.x - k.x;
    float al   = abs(s) / RIP_LEN;
    float open = smoothstep(0.0, 0.1, tr * RIP_RUN - abs(s)) * max(1.0 - al * al, 0.0);
    float w    = open * (0.003 + 0.07 * smoothstep(0.3, 6.0, tr) * (0.4 + 0.6 * vnoise(vec2(s * 5.0, k.w + 9.0))));
    // The sky is a roof over the city, not a sphere: what is low in it is further off, and thinner.
    w *= 0.5 + 0.5 * sat(sin(max(ae.y, 0.0)) / 0.55);
    return vec3((ae.y - tearLine(s, k)) * inversesqrt(1.0 + k.z * k.z), w, al);
  }

  // The three tears: the long one ahead, one high on the left, one low on the right; and when each begins after the first.
  vec4 tearSpec (int i) {
    if (i == 0) return vec4(0.08, 0.48, 0.24, 1.3);
    if (i == 1) return vec4(-0.62, 0.84, -0.42, 7.1);
    return vec4(0.7, 0.2, 0.1, 4.4);
  }
  float tearFrom (int i) {
    return i == 0 ? ${f(TEARS[0])} : (i == 1 ? ${f(TEARS[1])} : ${f(TEARS[2])});
  }

  // What is in the tears: black, something slow and violet moving in it, and eyes that open and shut.
  vec3 voidAt (vec2 ae) {
    float n = fbm2(ae * 7.0 + vec2(gU * 0.05, -gU * 0.11));
    vec3  c = INK + vec3(0.05, 0.005, 0.11) * n * n * n * n;
    vec2  g  = ae * 38.0;
    vec2  id = floor(g);
    float h  = hash21(id + 3.7);
    if (h < 0.08) {
      vec2  o     = fract(g) - 0.5 - (vec2(hash21(id + 1.1), hash21(id + 2.3)) - 0.5) * 0.5;
      float blink = smoothstep(-0.2, 0.2, sin(gU * (0.7 + h * 9.0) + h * 40.0));
      float r     = length(o * vec2(1.0, 1.0 + 4.0 * (1.0 - blink)));
      c += mix(VIOLET * 2.0, vec3(0.3, 0.9, 1.2), step(0.04, h)) * (exp(-r * r * 160.0) * 3.0 + exp(-r * 8.0) * 0.1) * blink;
    }
    return c;
  }

  // What runs down out of tear t's lower lip, tr seconds after it began: x the
  // drips, each its own, thin, most short and a few long, wavering as they
  // run, a drop at the foot; y the smoke that comes off the lip and sinks; z
  // the drips that are lit, violet; w where across its drip the direction
  // is, -1..1, for its gloss. 'lit' is how much the smoke there has the sky's
  // light on it: what is over it is thinner.
  vec4 leakAt (vec2 ae, vec3 t, float tr, float salt, out float lit) {
    lit = 0.0;
    if (t.x > 0.0 || t.y < 1e-4) return vec4(0.0);
    float dn   = -t.x - t.y;
    float c    = ae.x * 46.0 + salt;
    float ci   = floor(c);
    float h    = hash11(ci * 1.37 + salt);
    float h2   = hash11(ci * 2.71 + salt * 1.3);
    float len  = h * h * h * 0.45 * smoothstep(0.6, 6.0, tr - 2.5 * h2) * smoothstep(0.0, 0.012, t.y);
    float x    = fract(c) - 0.5 - (h2 - 0.5) * 0.5 + 0.08 * sin(dn * 30.0 + ci);
    float q    = (dn - len) / 0.01;
    float wid  = (0.07 + 0.1 * h2) * (0.6 + 0.4 * sqrt(max(1.0 - dn / max(len, 1e-4), 0.0))) + 0.16 * exp(-q * q);
    float drip = (1.0 - smoothstep(wid - 0.06, wid, abs(x))) * step(dn, len + 0.015) * step(0.55, h);
    vec2  sq   = vec2(ae.x * 9.0 + salt, (ae.y + gU * 0.014) * 13.0);
    float body = fbm2(sq);
    float sm   = smoothstep(0.5, 0.85, body) * exp(-dn / (0.04 + 0.018 * tr)) * smoothstep(0.0, 0.02, t.y);
    lit = sat(0.5 + 4.0 * (body - fbm2(sq + vec2(0.0, 0.18))));
    return vec4(drip, sm, drip * step(0.85, h2), clamp(x / max(wid, 1e-3), -1.0, 1.0));
  }

  // The arms, over col: tubes in the sky's angles, hanging from tear k, each
  // coming down out of it from REACH_AT and its own delay (the ones near where
  // the tear began first), writhing as they come. They start at its upper lip
  // (w, its half-width here), and the black inside is drawn over them, so they
  // come out of the black. An arm's suckers and its sheen are counted from its
  // tip, so they come down with it.
  vec3 armsOver (vec3 col, vec2 ae, vec4 k, float w) {
    float ta = gU - REACH_AT;
    if (ta <= 0.0) return col;
    float ce   = cos(ae.y);
    vec3  glow = vec3(0.0);
    for (int i = 0; i < ARMS; i++) {
      float fi   = float(i);
      float h1   = hash11(fi * 3.17 + 0.5);
      float h2   = hash11(fi * 5.31 + 1.7);
      float h3   = hash11(fi * 7.73 + 2.9);
      float thin = step(5.5, fi);
      float s0   = (h1 - 0.5) * 1.6;
      float te   = ta - 1.6 * h2 - abs(s0) * 0.5;
      if (te <= 0.0) continue;
      float el0  = tearLine(s0, k);
      float sg   = el0 - ae.y;
      float L    = mix(0.35 + 0.4 * h3, 0.85, thin) * smoothstep(0.0, 4.0, te);
      float r0   = mix(0.035 + 0.035 * h2, 0.011, thin);
      float amp  = mix(0.1, 0.28, thin);
      float lean = (h3 - 0.5) * 0.7;
      if (sg < -w || sg > L + 0.05 || abs(ae.x - k.x - s0 - lean * sg) > amp * max(sg, 0.0) + r0 + 0.03) continue;
      float kk   = mix(7.0, 11.0, thin) + 3.0 * h3;
      float ph   = gU * mix(1.1, 1.8, thin) + h1 * 20.0;
      float sw   = smoothstep(0.0, 0.12, sg);
      float wave = sin(kk * sg - ph);
      float ac   = k.x + s0 + lean * sg + amp * sg * wave * sw;
      float dac  = (lean + amp * (wave + kk * sg * cos(kk * sg - ph)) * sw) * ce;
      float x    = (ae.x - ac) * ce * inversesqrt(1.0 + dac * dac);
      float rad  = r0 * pow(max(1.0 - max(sg, 0.0) / (L * 1.04 + 1e-4), 0.0), 0.7);
      float cov  = 1.0 - smoothstep(rad - gPx, rad + gPx, abs(x));
      float tip  = L - sg;

      // Black and glossy, like wet latex: the white sky in it at its rims, and one wet stripe down the side the sun is on.
      float xn   = clamp(x / max(rad, 1e-5), -1.0, 1.0);
      float nz   = sqrt(1.0 - xn * xn);
      float spec = 0.5 * pow(max(1.0 - nz, 0.0), 3.0) + 0.85 * pow(max(1.0 - abs(xn + 0.45) * 2.2, 0.0), 6.0);
      vec3  c    = vec3(0.005, 0.003, 0.009) + vec3(0.85, 0.88, 0.95) * spec * tintU();
      // Violet from the tear it came out of, along its edges, near the tear.
      c += TORN * 0.3 * pow(abs(xn), 3.0) * exp(-max(sg, 0.0) * 4.0);
      // Suckers down the side toward the city: pale rings in a row, dark in the middle.
      vec2  sp = vec2((xn - 0.6) * 2.4, fract(tip / (r0 * 1.8)) - 0.5);
      float sl = length(sp);
      float su = (1.0 - smoothstep(0.3, 0.42, sl)) * step(0.25, xn) * (1.0 - thin);
      c = mix(c, vec3(0.75, 0.55, 0.8) * (0.35 + 0.65 * nz) * (0.35 + 0.65 * smoothstep(0.1, 0.24, sl)), su * 0.9);
      // Wet: a sheen that runs down it.
      c += vec3(0.7) * pow(max((vnoise(vec2(xn * 3.0 + fi * 7.0, tip * 60.0 + gU * 3.0)) - 0.6) * 2.5, 0.0), 3.0) * nz;

      // The thin ones end in an eye, lit, with a slit; it looks about.
      if (thin > 0.5) {
        float se = max(L - 0.014, 0.0);
        float ex = (ae.x - (k.x + s0 + lean * se + amp * se * sin(kk * se - ph))) * ce;
        float ey = ae.y - (el0 - se);
        float er = length(vec2(ex, ey));
        vec3  ec = mix(VIOLET * 3.0, vec3(0.35, 1.0, 1.4) * 2.0, step(0.5, h3));
        float iris = 1.0 - smoothstep(0.009, 0.011, er);
        float slit = 1.0 - smoothstep(0.0012, 0.0024, abs(ex + 0.003 * sin(gU * 0.9 + fi)));
        c     = mix(c, ec * (1.0 - 0.9 * slit), iris);
        cov   = max(cov, iris);
        glow += ec * exp(-er * 70.0) * 0.25 * smoothstep(0.1, 0.3, L);
      }
      col = mix(col, c, cov);
    }
    return col + glow;
  }

  // Pieces of the sky that break off at tear k's line, tr seconds after it
  // began, and fall, turning, the sky's side of them and its underside by
  // turns, and edge on between: shards a little longer than wide, each
  // falling for a few seconds and then another from the same place.
  vec3 flakesOver (vec3 col, vec2 ae, vec3 sky, vec4 k, float tr) {
    float ce = cos(ae.y);
    for (int j = 0; j < FLAKES; j++) {
      float fj   = float(j);
      float h1   = hash11(fj * 3.1 + k.w * 7.0);
      float h2   = hash11(fj * 5.7 + k.w * 3.0);
      float h3   = hash11(fj * 9.1 + k.w);
      float s0   = (h1 * 2.0 - 1.0) * RIP_LEN * 0.75;
      float life = 4.0 + 3.0 * h3;
      float tau  = tr - abs(s0) / RIP_RUN - 0.8 - 2.5 * h2;
      if (tau <= 0.0) continue;
      tau = mod(tau, life);
      float r    = 0.003 + 0.006 * h2;
      vec2  c    = vec2(k.x + s0 + 0.012 * tau * (h3 - 0.5), tearLine(s0, k) - 0.006 * tau * tau - 0.004 * tau);
      vec2  d    = (ae - c) * vec2(ce, 1.0);
      if (dot(d, d) > 2.6 * r * r) continue;
      float spin = tau * (1.2 + 2.5 * h1) + h2 * 6.0;
      float face = cos(spin);
      d = rot(0.4 * spin + h3 * 6.0) * d;
      float fs   = max(abs(face), 0.15);
      d.x /= fs;
      float sh   = max(abs(d.x) + 0.55 * abs(d.y), 0.85 * abs(d.y)) - r;
      float cov  = (1.0 - smoothstep(-gPx, gPx, sh * fs)) * (1.0 - smoothstep(0.75, 1.0, tau / life));
      vec3  fc   = face > 0.0 ? sky * (0.78 + 0.3 * face) : mix(FLESH, TISSUE * 0.7, sat(-face * 1.5));
      col = mix(col, fc, cov);
    }
    return col;
  }

  // The sky over the white city along rd, torn as far as it has been. The
  // tears are one wound: each bruises the sky round it and runs down it, but
  // where any is open the sky is gone, and the edge is the nearest of their
  // edges. There the skin turns in toward the black, its underside pale and
  // lit on the side the sun is, and is cut through: a band of its flesh inside
  // the lip, with a seam of violet where the flesh meets the black, which
  // the sky's light spills a little way into. Where a tear is still narrow,
  // strands of the skin still cross it. All of it is behind the haze.

  vec3 wound (vec3 col, vec3 sky, vec2 ae, float tr, out float sd, out float hole, out float w0) {
    sd   = 1e5;
    hole = 0.0;
    w0   = 0.0;
    vec3  tn = vec3(0.0);
    vec4  kn = vec4(0.0);
    for (int i = 0; i < 3; i++) {
      vec4  k  = tearSpec(i);
      float ti = tr - tearFrom(i);
      if (ti <= 0.0) continue;
      vec3  t  = tearAt(ae, k, ti);
      if (t.y <= 0.0) continue;
      if (i == 0) w0 = t.y;
      float e  = abs(t.x) - t.y;
      // The sky bruised round it, darker and going violet.
      col *= mix(vec3(1.0), vec3(0.6, 0.48, 0.78), exp(-max(e, 0.0) / (0.015 + 0.9 * t.y)) * smoothstep(0.0, 0.006, t.y) * (0.55 + 0.6 * vnoise(ae * 40.0 + k.w)));
      // What runs out of it: smoke, lit from over it, and drips of the black,
      // glossy, the white sky along their sides.
      float lit;
      vec4  lk = leakAt(ae, t, ti, k.w, lit);
      col = mix(col, mix(SMOKE * 0.3, mix(SMOKE, sky * 0.55, 0.45), lit), lk.y * 0.8);
      float nz = sqrt(max(1.0 - lk.w * lk.w, 0.0));
      vec3  dc = INK + sky * (0.03 * nz + 0.4 * pow(max(1.0 - nz, 0.0), 3.0) + 0.55 * pow(max(1.0 - abs(lk.w + 0.45) * 2.2, 0.0), 6.0)) + TORN * 0.3 * lk.z;
      col = mix(col, dc, lk.x);
      if (e < sd) { sd = e; tn = t; kn = k; }
    }

    if (sd < 0.2) {
      float w     = tn.y;
      float above = step(0.0, tn.x);
      // Which way is out of the wound here, and how much that faces the sun.
      vec2  out2  = (above * 2.0 - 1.0) * normalize(vec2(-kn.z, 1.0));
      float sunny = dot(out2, normalize(SUN_AE - ae));
      // Its edge is ragged at the scale of the skin's fibres.
      float along = ae.x - kn.x;
      float e     = sd + (vnoise(vec2(along * 260.0 + kn.w, sd * 900.0)) - 0.5) * (0.001 + 0.06 * w);
      float fp    = gPx * 1.5;
      // Round it the skin is stretched: streaked across the lip, and veined, dark, the veins finer further out.
      float near  = exp(-max(e, 0.0) / (0.01 + 0.6 * w)) * smoothstep(0.0, 0.004, w);
      float vein  = 1.0 - abs(2.0 * fbm2(ae * 55.0 + kn.w) - 1.0);
      vein *= vein; vein *= vein; vein *= vein;
      col *= 1.0 - near * (0.1 * (vnoise(vec2(along * 160.0 + kn.w, max(e, 0.0) * 12.0)) - 0.5) + 0.45 * vein * smoothstep(0.2, 0.6, near));
      // The lip: the skin turns in toward the black, a thin pale edge of its
      // underside where it faces the sun and a shadow where it turns away.
      float curl  = 0.0008 + 0.03 * w;
      vec3  under = TISSUE * (0.5 + 0.6 * sat(0.5 + 0.8 * sunny)) * tintU();
      col = mix(col, under, exp(-max(e, 0.0) / curl) * 0.45 * sat(0.3 + sunny) * smoothstep(0.0, 0.004, w));
      col *= 1.0 - 0.5 * exp(-max(e, 0.0) / (0.0006 + 0.012 * w)) * sat(0.7 - 0.8 * sunny);
      // The cut: the flesh of the sky, seen inside the far lip more than the near one, layered across and fibrous along.
      float thick = (0.003 + 0.26 * w) * mix(0.3, 1.0, above);
      float dep   = -e / thick;
      float fib   = 0.65 + 0.35 * vnoise(vec2(along * 700.0, dep * 3.0 + kn.w));
      vec3  cut   = mix(vec3(0.62, 0.44, 0.52), FLESH, smoothstep(0.15, 0.95, dep)) * fib * (0.55 + 0.6 * sat(0.5 - 0.8 * sunny)) * tintU();
      col = mix(col, cut, smoothstep(-fp, fp, -e));
      // Where the flesh meets the black, a seam of violet, in runs.
      float seam = exp(-abs(dep - 1.0) * thick / (0.0009 + 0.006 * w)) * smoothstep(0.35, 0.75, vnoise(vec2(along * 35.0, kn.w)));
      col += TORN * 0.55 * seam * step(0.0, -e);
      // The black inside, with the sky's light spilt a little way into it.
      float deep = -e - thick;
      // The black is far behind the air: some of the sky's own light is over it, and spilt into it at its edges.
      vec3  black = voidAt(ae) + sky * (0.006 + 0.12 * exp(-max(deep, 0.0) / (0.002 + 0.06 * w)));
      hole = smoothstep(-fp, fp, deep);
      col  = mix(col, black, hole);
      // Strands of the skin across it where it is still narrow, sagging, and gone as it opens.
      float cs = along * 70.0 + kn.w;
      float ci = floor(cs);
      float hs = hash11(ci * 4.1 + kn.w);
      float sx = (fract(cs) - 0.5 - 0.3 * (hs - 0.5) - 0.12 * (1.0 - (tn.x / max(w, 1e-4)) * (tn.x / max(w, 1e-4)))) / 70.0;
      float strand = (1.0 - smoothstep(0.0003, 0.0003 + fp, abs(sx))) * step(0.6, hs) * step(0.0, -e) * (1.0 - smoothstep(0.004, 0.012 + 0.02 * hs, w));
      col = mix(col, TISSUE * 0.6 * tintU(), strand);
    }

    // Pieces of it, falling.
    for (int i = 0; i < 3; i++) {
      float ti = tr - tearFrom(i);
      if (ti > 0.0) col = flakesOver(col, ae, sky, tearSpec(i), ti);
    }
    return col;
  }

  // A deck of cirrus high over the city, the only thing in its sky: wisps
  // drawn out along the wind, on a plane, so they crowd toward the horizon,
  // and thin, so the sky shows through. The wound, which is behind them,
  // clears them from round itself, and lights the edge of the clearing violet.
  vec3 cloudsOver (vec3 col, vec3 rd, float sd) {
    if (rd.y < 0.03) return col;
    vec2  uv  = rd.xz / rd.y * 0.7 + vec2(gU * 0.01, gU * 0.004);
    vec2  wv  = vec2(uv.x * 0.94 + uv.y * 0.34, uv.y * 0.94 - uv.x * 0.34);
    float pat = smoothstep(0.45, 0.78, fbm2(wv * 0.8 + 5.0));
    if (pat < 0.003) return col;
    // Finer the higher: low down, a wisp is squeezed to a streak finer than a pixel, so it is let go.
    float fib = 0.75 * vnoise(vec2(wv.x * 1.4 + 0.4 * vnoise(wv * 2.0), wv.y * 11.0)) + 0.25 * vnoise(vec2(wv.x * 3.1, wv.y * 25.0));
    // The wound draws the deck away from itself: it is clear round it, and lit violet at the edge of the clearing.
    float den = pat * smoothstep(0.38, 0.82, fib) * smoothstep(0.12, 0.45, rd.y) * smoothstep(0.02, 0.12, sd);
    vec3  cc  = vec3(1.18, 1.2, 1.26) * (0.92 + 0.12 * fib) * tintU();
    cc += TORN * 0.3 * exp(-max(sd, 0.0) / 0.08) * gRip;
    return mix(col, cc, den * 0.42);
  }

  vec3 heavens (vec3 rd) {
    vec3  sky = skyU(rd);
    float tr  = gU - RIP_AT;
    vec2  ae  = vec2(atan(rd.x, rd.z), asin(clamp(rd.y, -1.0, 1.0)));
    vec3  col = sky;
    float sd  = 1e5, hole = 0.0, w0 = 0.0;
    if (tr > 0.0 && rd.y > -0.05) col = wound(col, sky, ae, tr, sd, hole, w0);
    col = cloudsOver(col, rd, sd);
    // All of it is behind the air: low in the sky it is half gone into the haze.
    float haze = 1.0 - smoothstep(-0.02, 0.4, ae.y);
    col = mix(col, sky, 0.5 * haze);
    // What has come through the first tear comes down in front of the cloud
    // and most of the air, out of the black: where the black is, it is not yet through.
    if (w0 > 0.0) col = mix(mix(armsOver(col, ae, tearSpec(0), w0), sky, 0.2 * haze), col, hole);
    return col;
  }
`

// perf: nothing here is marched. A sky pixel in the white city pays the sky (a
// few pows) and the cirrus (two fbm2 for where a patch is and its warp, two
// noises for its fibres; most pixels stop after the first), and once the
// tearing has begun three tears (two noises each, a third for the width), the
// leak under each (a hash and four octaves or six of noise, for the smoke and
// its light), the edge of the nearest (five noises and an fbm2 for its veins,
// near it only), the void inside, seven falling flakes a tear (a compare
// each, then a few sines), and eight arms, each skipped by a compare unless
// the pixel is within its reach (then a few sines, a noise and four pows).
// The glass of the city's towers asks it once more for what they reflect.
