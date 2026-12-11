// The white city (finale.ts): what the static goes to. The walk is on the top
// terrace of a needle, TERRACE metres over a city of them, white, in a clear
// day's light and its haze, with lower white blocks between, some domed; every
// needle has a disc round it and a ring over that. A scan goes out from the
// terrace every PULSE seconds, a shell lit where it passes through anything,
// reading a grid onto what it has passed for a moment; the first is the one
// that resolves the city out of the white. As the sky tears (rip.ts) the
// light over the city goes from it, violet.
//
// And how the city of the walk goes to it: the static comes up out of the
// tide over everything (snowOver), what it has taken still there in it as a
// picture is under the snow on a dead channel, and all of it goes white.
//
// The white city has its own frame: its ground is y = 0, the needle the walk
// stands on is the y axis, and the walk looks along +z from BACK metres in from
// the terrace's edge. It is its own march (cityU): plots of UCELL metres, each
// holding a needle, a block or nothing, bounded by the plot's edge as the
// city's cells are; the ground is a plane and not in the map.

import { march } from '𐕣/glsl/march'
import { BACK, PULSE, SCAN, TERRACE, TERRACE_R, UTOPIA_AT } from '../finale'

/** The rail's posts round the terrace, a little under a metre apart. */
const POSTS = Math.floor(2 * Math.PI * (TERRACE_R - 0.12) / 0.92)

/** A number as GLSL spells a float. */
const f = (n: number): string => n.toFixed(4)

export const utopiaGlsl = /* glsl */`
  const float TERRACE   = ${f(TERRACE)};
  const float TERRACE_R = ${f(TERRACE_R)};
  const float BACK      = ${f(BACK)};
  const float UTOPIA_AT = ${f(UTOPIA_AT)};
  const float PULSE     = ${f(PULSE)};
  const float SCAN      = ${f(SCAN)};
  const float POSTS     = ${f(POSTS)};
  // The white the static goes to, linear: past anything the film can show.
  const float WHITE = 3.4;
  // The plots, metres, what each keeps clear of its edge, and how their rows are turned from the way the walk looks.
  const float UCELL  = 120.0;
  const float UCLEAR = 14.0;
  const float UTURN  = 0.42;
  // Nothing stands higher than this; the march goes no further than U_FAR, and the haze has the rest.
  const float U_TOP = 530.0;
  const float U_FAR = 3400.0;
  // A scan's light: cyan, and not so bright that the white it crosses swallows it.
  const vec3  SCAN_C = vec3(0.12, 0.7, 1.2);

  // What the nearest thing is: 0 the ground, 1 a needle or a block, 2 the terrace, 3 its rail.
  float gUm;

  // The static, over the city of the walk: its front climbs out of the tide
  // (uFinale.x) in fingers that crawl, a seam of brighter grain along it; under
  // it the snow of a dead channel with what it has taken still in it, faint;
  // and then all of it goes white (uFinale.y). How high a pixel is, is how high
  // what it sees is, or the sky 400 m out.
  vec3 snowOver (vec3 col, vec3 ro, vec3 rd, float reach) {
    if (uFinale.x <= 0.0) return col;
    float far   = min(reach, 400.0);
    float hy    = ro.y + rd.y * far;
    float front = mix(uRot.y - 0.6, 360.0, pow(max(uFinale.x, 0.0), 2.2));
    float az    = atan(rd.x, rd.z);
    float rag   = (vnoise(vec2(az * 14.0, gT * 1.7)) - 0.5) * (0.8 + 0.04 * far) + (vnoise(vec2(az * 3.0 + 5.0, gT * 0.4)) - 0.5) * (2.0 + 0.12 * far);
    float h     = hy + rag - front;
    float edge  = 0.12 + 0.01 * far;
    float m     = 1.0 - smoothstep(-edge, edge, h);
    // A new grain every frame, from a frame count that stays small: a hash of a large float is no noise at all.
    float fr    = mod(floor(gT * 60.0), 61.0);
    float n     = hash21(gl_FragCoord.xy * 0.0137 + vec2(fr * 0.71, fr * 0.37));
    float line  = hash11(floor(gl_FragCoord.y * 0.5) * 0.37 + fr * 1.37);
    float lum   = dot(col, vec3(0.3, 0.55, 0.15));
    vec3  snow  = vec3(0.92, 1.0, 1.1) * n * (0.5 + 0.5 * line) * (0.55 + 0.9 * lum / (lum + 0.05)) * mix(0.06, 1.1, uFinale.x);
    vec3  res   = mix(col, snow, m);
    res += vec3(0.5, 0.85, 1.3) * n * 1.5 * exp(-h * h / (edge * edge * 5.0)) * (1.0 - uFinale.y);
    return mix(res, vec3(WHITE), uFinale.y);
  }

  // A needle on its plot: a shaft tapering from rb at the ground to rt at h,
  // the needle over it s more, a disc round it at dy as wide as ro, and a ring
  // standing free over the disc.
  float sdNeedle (vec3 q, float h, float rb, float rt, float s, float dy, float ro) {
    float r    = length(q.xz);
    float sh   = max(r - mix(rb, rt, clamp(q.y / h, 0.0, 1.0)), q.y - h);
    float nd   = max(r - rt * 0.45 * (1.0 - clamp((q.y - h) / s, 0.0, 1.0)), max(h - q.y, q.y - h - s));
    float disc = length(vec2(max(r - ro, 0.0), abs(q.y - dy) - 1.6)) - 0.5;
    float ring = length(vec2(r - ro - 3.0, q.y - dy - 7.0)) - 0.35;
    return min(min(sh, nd), min(disc, ring));
  }

  // A block: a rounded box b (half-sizes) on the ground, and a dome on it if dome is its radius.
  float sdBlock (vec3 q, vec3 b, float dome) {
    float d = sdBox(q - vec3(0.0, b.y, 0.0), b - 2.0) - 2.0;
    return dome > 0.0 ? min(d, length(q - vec3(0.0, 2.0 * b.y, 0.0)) - dome) : d;
  }

  // The needle the walk stands on, in its plot's frame: the shaft, flaring
  // under the terrace into it, and the rail round its edge (a handrail, a
  // rail at the knee, and posts).
  float terraceU (vec3 q) {
    float r    = length(q.xz);
    float y    = q.y - TERRACE;
    float fl   = (r - mix(2.8, TERRACE_R, clamp((y + 10.0) / 9.5, 0.0, 1.0))) * 0.9;
    float sh   = max(min(r - mix(14.0, 2.8, clamp(q.y / (TERRACE - 10.0), 0.0, 1.0)), fl), y);
    float ra   = r - (TERRACE_R - 0.12);
    float top  = length(vec2(ra, y - 1.08)) - 0.035;
    float knee = length(vec2(ra, y - 0.55)) - 0.018;
    float cs   = TAU / POSTS;
    float a    = mod(atan(q.z, q.x) + 0.5 * cs, cs) - 0.5 * cs;
    float post = max(length(vec2(r * cos(a) - (TERRACE_R - 0.12), r * sin(a))) - 0.025, abs(y - 0.54) - 0.54);
    float rail = min(min(top, knee), post);
    gUm = rail < sh ? 3.0 : 2.0;
    return min(sh, rail);
  }

  // The white city's map, but for its ground. A plot holds a needle, a block
  // or nothing, set off its middle by a hash, in rows turned from the way the
  // walk looks; the plots straight ahead of the terrace hold no needle, so the
  // eye has the city. What is on the next plot is never nearer than this one's
  // edge and the room each keeps clear.
  float cityU (vec3 p) {
    EVAL_TICK
    vec2  xz = rot(UTURN) * p.xz;
    vec2  id = floor(xz / UCELL + 0.5);
    vec3  q  = vec3(xz.x - id.x * UCELL, p.y, xz.y - id.y * UCELL);
    float b  = 1e5;
    gUm = 1.0;
    if (id.x == 0.0 && id.y == 0.0)
      b = terraceU(q);
    else {
      float h1 = hash21(id + 0.37);
      float h2 = hash21(id * 1.71 + 2.9);
      float h3 = hash21(id * 0.83 + 7.3);
      float h4 = hash21(id * 2.37 + 4.1);
      vec3  o  = q - vec3(h3 - 0.5, 0.0, h4 - 0.5) * 36.0;
      vec2  ah = rot(-UTURN) * id;
      bool  ahead = abs(ah.x) < 0.8 && ah.y > 0.5 && ah.y < 3.5;
      if (h1 < 0.4 && !ahead) {
        float h  = 170.0 + 280.0 * h2 * h2;
        float rt = 3.2 + 2.2 * h4;
        b = sdNeedle(o, h, 10.0 + 6.0 * h3, rt, 20.0 + 40.0 * h2, h * (0.6 + 0.3 * h4), rt * 2.2 + 4.0);
      }
      else if (h1 < 0.84) {
        vec3 bx = vec3(12.0 + 12.0 * h2, 12.0 + 34.0 * h3 * h3, 12.0 + 12.0 * h4);
        b = sdBlock(o, bx, h4 > 0.55 ? min(bx.x, bx.z) * 0.9 : 0.0);
      }
    }
    return min(b, UCELL * 0.5 - max(abs(q.x), abs(q.z)) + UCLEAR);
  }

  vec3 normalU (vec3 p, float t) {
    float e = 0.0015 * t + 0.002;
    vec2  k = vec2(1.0, -1.0);
    return normalize(k.xyy * cityU(p + k.xyy * e) + k.yyx * cityU(p + k.yyx * e) + k.yxy * cityU(p + k.yxy * e) + k.xxx * cityU(p + k.xxx * e));
  }

  // What is between p and the sun, softly, from t metres out: the long shadows
  // of the needles on the white. (The terrace starts past its own rail, whose
  // posts are too thin for a soft shadow to be anything but blots.)
  float shadowU (vec3 p, vec3 n, float t) {
    float s = 1.0;
    for (int i = 0; i < U_SHADOW; i++) {
      float h = cityU(p + n * 0.05 + SUN_U * t);
      s  = min(s, 18.0 * h / t);
      t += clamp(h, 0.8, 40.0);
      if (s < 0.02 || t > 420.0) break;
    }
    return clamp(s, 0.0, 1.0);
  }

  // How much of the sky a point sees past what stands round it, the ground with them.
  float occU (vec3 p, vec3 n) {
    float o = 0.0;
    for (int i = 1; i <= AO_TAPS; i++) {
      float h = 1.8 * float(i);
      vec3  x = p + n * h;
      o += (h - min(cityU(x), x.y)) / h;
    }
    return clamp(1.0 - 0.3 * o, 0.0, 1.0);
  }

  // A point of the white city, lit: white, in the sun, the sky over and the
  // white under; the needles' glass in ribbons round every floor, with the sky
  // in it (what is torn in it too); the ground paved.
  vec3 shadeU (vec3 p, vec3 rd, vec3 n, float t, float m) {
    float sun = max(dot(n, SUN_U), 0.0);
#ifdef LITE
    float sh  = 1.0;
#else
    float sh  = sun > 0.0 ? shadowU(p, n, m == 2.0 ? 1.6 : 0.3) : 0.0;
#endif
    float ao  = occU(p, n);
    vec3  alb = vec3(0.86, 0.87, 0.89);
    float gl  = 0.0;
    if (m == 1.0) {
      float fl = fract(p.y / 4.2);
      gl = mix(smoothstep(0.58, 0.62, fl) * (1.0 - smoothstep(0.92, 0.96, fl)), 0.3, smoothstep(0.1, 0.35, gPx * t / 4.2));
    }
    else if (m == 0.0) {
      vec2 g = abs(fract(p.xz / 12.0) - 0.5) * 12.0;
      alb *= 1.0 - 0.06 * (1.0 - smoothstep(0.04, 0.1 + gPx * t, min(g.x, g.y))) * (1.0 - smoothstep(0.3, 1.5, gPx * t));
    }
    else if (m == 3.0)
      alb = vec3(0.93);
    vec3 sunC = vec3(1.0, 0.95, 0.88) * 1.3 * (1.0 - 0.45 * gRip);
    vec3 skyC = mix(vec3(0.3, 0.3, 0.33), vec3(0.2, 0.26, 0.38), 0.5 + 0.5 * n.y) * tintU();
    vec3 col  = alb * (sunC * sun * sh + skyC * ao);
    if (gl > 0.0) {
      float fr = 0.05 + 0.95 * pow(clamp(1.0 + dot(rd, n), 0.0, 1.0), 5.0);
      col = mix(col, vec3(0.1, 0.14, 0.19) * (0.4 + 0.6 * ao) + heavens(reflect(rd, n)) * (0.18 + 0.7 * fr), gl);
    }
    return col;
  }

  // How far the scan k has gone: the first goes out faster and faster,
  // resolving the city out of the white; the rest at SCAN metres a second.
  float scanR (float k) {
    float s = gU - k * PULSE;
    return k < 0.5 ? SCAN * gU * (1.0 + 0.6 * gU) : SCAN * s;
  }

  // The scans at a point r metres from the terrace: x how much of a shell is
  // passing there, y how much of its light is left on what it has passed, for
  // a moment, in the grid it reads where that is finer than a pixel no longer.
  // The two latest, each fainter the further it has gone.
  vec2 scanU (vec3 p, float t, float r) {
    float k    = floor(gU / PULSE);
    vec3  g    = abs(fract(p / 6.0 + 0.5) - 0.5) * 6.0;
    float grid = (1.0 - smoothstep(0.05, 0.12 + gPx * t, min(min(g.x, g.y), g.z))) * (1.0 - smoothstep(0.5, 2.0, gPx * t));
    vec2  s    = vec2(0.0);
    for (int i = 0; i < 2; i++) {
      float ki = k - float(i);
      if (ki < 0.0) continue;
      float R  = scanR(ki);
      float x  = (r - R) / (2.0 + 0.008 * R + 2.0 * gPx * t);
      float fa = exp(-R / 2600.0);
      s = max(s, vec2(exp(-x * x) + 0.3 * exp(-abs(x) * 0.35), exp(-max(R - r, 0.0) / 140.0) * step(r, R) * (0.35 + 0.65 * grid)) * fa);
    }
    return s;
  }

  // The haze of the white city between the eye and t along rd: thick on the
  // ground and thin up here, so the city goes white as it goes away.
  float fogU (vec3 ro, vec3 rd, float t) {
    float k = abs(rd.y) > 1e-4 ? (1.0 - exp(-rd.y * t / 130.0)) * 130.0 / rd.y : t;
    return max(1.0 - exp(-0.0009 * exp(-ro.y / 130.0) * k), smoothstep(0.55 * U_FAR, U_FAR, t));
  }

  // The white city along rd from the terrace at ro: what is hit, lit, scanned
  // and in its haze, or the sky; and the white it came out of, which the first
  // scan takes away as it goes out (the sky's, as the first scan is past it).
  vec3 utopia (vec3 ro, vec3 rd) {
    gU   = uFinale.z - UTOPIA_AT;
    gRip = smoothstep(RIP_AT, RIP_AT + 7.0, gU);
    float tEnd = rd.y > 1e-3 ? min(U_FAR, (U_TOP - ro.y) / rd.y) : (rd.y < -1e-3 ? min(U_FAR, -ro.y / rd.y) : U_FAR);
    float t    = 0.02;
    float d    = 0.0;
    bool  hit  = false;
    ${march({ map: 'cityU', steps: 'U_STEPS', lod: 'lodSteps(float(U_STEPS))', p: 'p', field: { declared: true }, eps: '0.0012 * t + 0.002', hit: 'hit = true;', step: 'd * 0.95', tMax: 'tEnd', indent: 4 })}
    float m      = gUm;
    bool  ground = !hit && rd.y < -1e-3 && t >= tEnd && tEnd < U_FAR;
    vec3  col;
    float veil;
    if (hit || ground) {
      if (ground) { t = tEnd; m = 0.0; }
      vec3 p = ro + rd * t;
      vec3 n = ground ? vec3(0.0, 1.0, 0.0) : normalU(p, t);
      float r = length(p - vec3(0.0, TERRACE, 0.0));
      vec2 sc = scanU(p, t, r);
      col  = shadeU(p, rd, n, t, m);
      col  = mix(col, col * vec3(0.45, 0.8, 1.05), 0.8 * sc.y);
      col  = mix(col, mix(SCAN_C, TORN * 0.4, gRip), min(0.95 * sc.x, 0.95));
      col  = mix(col, HAZE_U * tintU(), fogU(ro, rd, t));
      veil = smoothstep(scanR(0.0) - 30.0, scanR(0.0) + 30.0, r);
    }
    else {
      col  = heavens(rd);
      t    = U_FAR * 4.0;
      veil = 1.0 - smoothstep(0.6, 2.0, gU);
    }
    // The latest scan in the air: what is further than it has gone is a little in its light, so it is seen going out.
    float R = scanR(floor(gU / PULSE));
    col *= mix(vec3(1.0), vec3(0.8, 0.94, 1.06), 0.7 * exp(-R / 900.0) * smoothstep(R - 20.0, R + 20.0, t));
    return mix(col, vec3(WHITE), max(uFinale.y, veil));
  }
`

// perf: one march of its own, up to U_STEPS (110; 72 on the light build) of a
// map that is a plot's hashes and one needle, block or terrace, a ray up
// leaving at U_TOP and one down stopping at the ground's plane; then four taps
// for the normal, AO_TAPS for the occlusion and up to U_SHADOW (18; none on the
// light build) toward the sun, and the sky (rip.ts) for what misses and for
// the glass. snowOver is two noises and two hashes a pixel while the static
// is coming up, and nothing before.
