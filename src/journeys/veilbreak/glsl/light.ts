// Light: the red strips, the surfaces, and what the air does with all of it.
//
// The order is the scene's own: the air first (it is the ambient, the fog and
// every reflection), then the one key, the light through the tears, patterned
// by `leak` and shadowed by a short march where the build has one, then the
// lamps, which are lines and so are closed forms. Nothing here is tone mapped:
// the film has the curve (look.ts).

import { ATTENDANT } from '𐕣/glsl/attendant'


export const lightGlsl = /* glsl */`
  // --- the strips --------------------------------------------------------------------

  // A chapter's strips: two lines along the route, each (x, y, mirrored about the route, strength).
  void stripsOf (float ch, out vec4 a, out vec4 b) {
    a = vec4(0.0);
    b = vec4(0.0);
    if (ch < 0.5)      { a = vec4(25.0, 0.5, 1.0, 0.8); b = vec4(18.0, 5.2, 1.0, 0.4); }
    else if (ch < 1.5) { a = vec4(7.0, 1.0, 1.0, 1.0); }
    else if (ch < 2.5) { a = vec4(-8.2, 0.2, 0.0, 1.0); b = vec4(14.0, 5.7, 0.0, 0.8); }
    else if (ch < 3.5) { }
    else if (ch < 4.5) { a = vec4(7.0, 1.0, 1.0, 1.0); }
    else               { a = vec4(7.0, 0.0, 1.0, 0.9); }
  }

  // The colour a chapter's strips are: red, but for the quay's, which are the
  // harbour's green, and the mourning's, which are pale.
  vec3 stripHue (float ch) {
    ch = mod(ch + gSwap, 6.0);
    return ch > 1.5 && ch < 2.5 ? vec3(0.1, 0.8, 0.62) : ch > 4.5 ? vec3(0.62, 0.56, 0.9) : RED;
  }

  // The mourning's lights, all of them together, 0 or 1. They are on the
  // first time round. The second time the walk comes to the stones they go
  // out, at once, as it passes the first of them (6 m in); they stay out for
  // 22 m of walking, and then they flicker, for good: out for spells, and in
  // between on and off seven times a second.
  float mournOn () {
    float lap  = floor(uTrack.w - uTrack.x / LAP + 0.5);
    float pass = floor((lap * LAP + uTrack.x - GATE) / LAP);
    float s    = gCamZ - Z5 - 6.0;
    if (pass < 0.5 || (pass < 1.5 && s < 0.0)) return 1.0;
    if (pass < 1.5 && s < 22.0) return 0.0;
    return step(0.42, vnoise(vec2(gT * 0.9, 3.0))) * step(0.45, hash11(floor(gT * 7.0) * 1.3 + 0.7));
  }

  // Whether a strip's twelve-metre run is lit, 0..1. Runs die with the rot, and the ones about to, stutter.
  float stripOn (float zw, float side) {
    // The ring road's left strip went with the road, a stretch at a time.
    if (abs(side + 1.0) < 0.5 && zw > Z1 + 29.0 && zw < Z1 + 85.0 && uFall >= roadGo(zw - Z1)) return 0.0;
    float seg  = floor(zw / 12.0);
    float h    = hash21(vec2(seg, side + 4.0));
    float dead = 0.8 * uRot.x - 0.08;
    float stut = step(h, dead + 0.14) * step(0.35, hash11(floor(gT * 5.0) + seg * 7.0));
    return smoothstep(dead, dead + 0.02, h) * (1.0 - 0.7 * stut) * (zw > Z5 ? mournOn() : 1.0);
  }

  // What a line of light along the route at 'at' gives a point: the cosine over the distance.
  float lineLight (vec2 p, vec2 n, vec2 at) {
    vec2  v = at - p;
    float d = length(v);
    return max(dot(n, v) / max(d, 1e-3), 0.0) / (0.7 + d);
  }

  // The same line seen in something wet: how near the reflected ray passes it,
  // spread as a microfacet lobe spreads it (a long tail, not a Gaussian's) by
  // 'spread' radians, and no brighter than the line itself where the lobe is
  // wider than the line is seen. Seen through the air along the reflected ray.
  float lineGlint (vec2 p, vec2 r, vec2 at, float spread, float t) {
    vec2  v     = at - p;
    float l     = length(r);
    float along = dot(v, r) / max(l, 1e-3);
    if (along <= 0.0) return 0.0;
    float miss  = abs(v.x * r.y - v.y * r.x) / max(l, 1e-3);
    float path  = along / max(l, 0.05);
    float wl    = 0.05 + 0.0013 * (t + path);
    float w     = wl + spread * path;
    float k2    = 1.0 + miss * miss / (w * w);
    return wl / (w * k2 * sqrt(k2)) * exp(-path * uAir.a);
  }

  // One strip's light, glint and glow at a point t metres off. g is the half-width its glow is drawn at.
  vec3 stripAt (vec3 p, vec3 n, vec3 r, vec4 s, float zw, float tagSide, float spread, float t, float g) {
    if (s.w <= 0.0) return vec3(0.0);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      float sx = i == 0 ? 1.0 : -1.0;
      if (i == 1 && s.z < 0.5) break;
      vec2  at = vec2(s.x * sx, s.y);
      float on = stripOn(zw, sx * tagSide) * s.w;
      acc.x += lineLight(p.xy, n.xy, at) * on;
      acc.y += lineGlint(p.xy, r.xy, at, spread, t) * on;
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
    // Nor down the chute (chute.ts), once the walk has dropped into it.
    e *= 1.0 - smoothstep(CRACK, CRACK + DROP, uPlunge);
    return stripHue(ch) * acc * uAir.a * 1.6 * (1.0 - 0.6 * uRot.x) * e * (ch > 4.5 ? mournOn() : 1.0);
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
  // rgb, and in a how much of the wall it has taken: fibred, slit, wet.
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

  // --- laid stone ------------------------------------------------------------------------

  // Stone that is dressed and laid, block by block: what the portals, the
  // concourse's mouths and its arcade, and the long span's pylons are built
  // of (tag x MASON). In the ring of an arch the joints are the voussoirs',
  // toward the ring's own centre; everywhere else it is coursed, 0.62 m to a
  // course and 1.24 m to a block, the joints of one course broken over the
  // next. No two blocks are a tone, a joint is dark and at least a pixel
  // wide, and the arris beside it is worn a little pale. Gone to its mean by
  // 90 m.
  vec3 ashlar (vec3 p, vec3 n, float zw, float ch, float t, float grime, float fine) {
    // The ring the point may be in: o from the ring's centre (o.y over o.x is
    // the angle the voussoirs divide), its inner radius, its depth, and the
    // angle of one voussoir.
    vec2  o  = vec2(1.0, 0.0);
    float ri = -1.0, th = 0.0, da = 1.0;
    float gate = min(abs(zw - Z2), abs(zw - Z5));
    float cz   = mod(zw, CELL) - 0.5 * CELL;
    if (gate < 1.8) {
      if (p.y > 7.5) { o = vec2(abs(p.x) + 1.2, p.y - 7.5); ri = 8.1; th = 2.6; da = 0.158; }
    }
    else if (min(zw, LAP - zw) < 1.8) { o = vec2(p.y + 12.11, p.x); ri = 19.51; th = 0.9; da = 0.041; }
    else if (abs(zw - Z1) < 1.8)      { o = vec2(p.y + 2.32, p.x); ri = 10.12; th = 0.9; da = 0.079; }
    else if (ch > 3.5 && ch < 4.5) {
      float yr = p.y - 38.5 * step(33.0, p.y);
      if (yr > 13.5) { o = vec2(abs(p.x) + 0.62, yr - 13.5); ri = 8.52; th = 1.4; da = 0.16; }
    }
    else if (ch < 0.5 && abs(abs(cz) - 8.0) < 0.6) {
      if (abs(p.x) < 10.5) { o = vec2(p.y + 22.73, p.x); ri = 31.53; th = 0.7; da = 0.0222; }
      else                 { o = vec2(p.y + 6.7, abs(p.x) - 17.75); ri = 15.5; th = 0.7; da = 0.0452; }
    }
    float rr = length(o);
    float dj, id;
    if (ri > 0.0 && rr > ri - 0.1 && rr < ri + th + 0.03) {
      float fa = atan(o.y, o.x) / da;
      id = floor(fa) + 91.0;
      dj = min(rr * da * (0.5 - abs(fract(fa) - 0.5)), ri + th - rr);
    }
    else {
      float row = floor(p.y / 0.62);
      float u   = (abs(n.x) > abs(n.z) ? zw : p.x) / 1.24 + 0.5 * mod(row, 2.0) + 0.21 * hash11(row + 7.0);
      id = floor(u) * 7.0 + row * 13.0;
      dj = abs(n.y) > 0.7 ? 1.0 : min(0.62 * (0.5 - abs(fract(p.y / 0.62) - 0.5)), 1.24 * (0.5 - abs(fract(u) - 0.5)));
    }
    float w    = 0.011 + 0.0012 * t;
    float far  = 1.0 - smoothstep(45.0, 90.0, t);
    float tone = mix(0.5, hash11(id * 1.37 + 5.0), far);
    vec3  col  = vec3(0.31, 0.29, 0.26) * (0.5 + 0.7 * grime) * (0.78 + 0.44 * tone) * (0.85 + 0.3 * fine);
    col *= 1.0 + 0.14 * far * smoothstep(2.0 * w, 4.0 * w, dj) * (1.0 - smoothstep(4.0 * w, 9.0 * w, dj));
    return col * (1.0 - 0.62 * far * (1.0 - smoothstep(w, 2.0 * w, dj)));
  }

  // --- a surface -------------------------------------------------------------------------

  // 'live' is how far the thing has woken (gLive at the hit).
  vec3 shade (vec3 p, vec3 rd, vec3 n, float t, float mat, vec2 tag, float live) {
    float zw  = lapZ(p.z);
    float ch  = chapterAt(zw);
    float rot = uRot.x;
    float ao  = calcAO(p, n);
    // Whether it is something the black coats, how deep the coat is here, and
    // where the surface under it is: what is laid in a floor or along a wall
    // is still there under it.
    bool  built = mat < 0.5 || abs(mat - M_TOWER) < 0.5 || abs(mat - M_BONE) < 0.5 && tag.y < 0.5;
    float coat  = 0.0;
#ifndef LITE
    if (built && rot > GOO_FROM) coat = gooThick(p, gooField(p));
#endif
    vec3  pu  = p - n * coat;

    // --- what it is made of ---
    // The fine grain goes to its mean before a pixel is wider than a fifth of it: it would crawl.
    float px    = t * gPx;
    float grime = fbm3(p * 0.85);
    float fine  = mix(vnoise3(p * 6.5), 0.5, smoothstep(0.02, 0.06, px));
    vec3  base  = vec3(0.2, 0.205, 0.215) * (0.5 + 0.7 * grime) * (0.82 + 0.36 * fine);
    float gloss = 0.3;
    vec3  glow  = vec3(0.0);
    // How much of it is smooth as glass, whatever it is made of: a pane; and how much a still pool.
    float sheer  = 0.0;
    float mirror = 0.0;
    // How much of a coil is still the stone rib it was built as: it has a laid stone's relief.
    float stony  = 0.0;

    if (mat < 0.5) {
      // Concrete: board marks across every upright face, and what has run down it.
      float up = 1.0 - abs(n.y);
      float run = 1.0 - 0.35 * up * smoothstep(0.45, 0.8, vnoise(vec2((p.x + p.z) * 1.1, p.y * 0.12)));
      base *= (1.0 - 0.22 * up * smoothstep(0.42, 0.5, abs(fract(p.y * 0.7) - 0.5))) * run;
      // What is laid is laid: a portal, a mouth, a pylon, the arcade.
      if (tag.x > 0.2 && tag.x < 0.5) base = ashlar(pu, n, zw, ch, t, grime, fine) * run;
      if (tag.x > 0.5) {
        // Rock: the ground's own, on edge or adrift. Bedded, and cracked
        // through, and what is under the city shows in the cracks and on
        // whatever of a piece faces down.
        // The shelf is read in the frame it hung in, so what it is made of falls with it.
        vec3 q = vec3(p.x, p.y, zw - Z1);
        float seam = 0.0;
        if (tag.y > 1.5) {
          float k = blockOf(q.z);
          q     = shelfRest(q, k);
          grime = fbm3(q * 0.85);
          fine  = mix(vnoise3(q * 6.5), 0.5, smoothstep(0.02, 0.06, px));
          // Where it is about to break across, it is lit from inside before it parts.
          float cut = min(k > 0.5 ? abs(q.z - blockCut(k, q.x)) : 1e5, k < 3.5 ? abs(q.z - blockCut(k + 1.0, q.x)) : 1e5);
          seam = exp(-2.2 * cut) * smoothstep(0.0, FALL_CRACK, uFall);
        }
        float bed = vnoise(vec2(q.y * 1.6 + 2.5 * grime, 0.3 * (q.x + q.z)));
        base = vec3(0.19, 0.175, 0.18) * (0.4 + 0.8 * bed) * (0.8 + 0.4 * fine);
        vec2  u  = abs(n.y) > 0.6 ? q.xz : vec2(q.z + 0.3 * q.x, q.y);
        float ck = crackle(u * 0.23 + 0.7 * grime);
        float w  = 0.011 + 0.0011 * t;
        float in_ = 1.0 - smoothstep(w, 2.0 * w, ck);
        base *= 1.0 - 0.94 * in_;
        // The shelf's spikes are paler the further down them: what the ground is under its skin.
        float fang = tag.y > 1.5 ? smoothstep(SHELF_SOLE - 0.5, SHELF_SOLE - 6.0, q.y) : 0.0;
        base = mix(base, vec3(0.4, 0.42, 0.5) * (0.55 + 0.6 * bed) * (1.0 - 0.8 * in_), fang);
        // Not every crack goes all the way down: it is lit in runs.
        float deep = smoothstep(0.5, 0.72, vnoise(u * 0.11 + 31.0));
        glow += VIOLET * (in_ * deep * 0.5 + 0.3 * min(tag.y, 1.0) * sat(-n.y) * (0.4 + 0.6 * bed))
              * (0.25 + 0.75 * rot + 2.5 * uPulse.y) * (0.65 + 0.35 * sin(gT * 0.7 + 0.37 * q.y + 5.0 * grime));
        // They are charged, too; and where the shelf tore off the wall, the wall is
        // lit for a while: a line under it as it cracks, and then the whole of the scar.
        glow += VIOLET * fang * fang * (0.05 + 0.2 * rot + 1.6 * uPulse.y) * (0.7 + 0.3 * sin(gT * 2.3 + 0.9 * q.x + 1.3 * q.z));
        glow += VIOLET * seam * (2.2 + 0.8 * sin(gT * 17.0 + q.x));
        if (tag.y < 0.5 && uFall > 0.0 && q.z > 25.0 && q.z < 88.0) {
          float torn = exp(-abs(q.y - SHELF_SOLE + 0.5) * 1.1) * smoothstep(0.0, 0.25, uFall) + step(SHELF_SOLE, q.y) * smoothstep(FALL_CRACK, 2.0, uFall) * (0.04 + 0.6 * in_);
          glow += VIOLET * torn * (1.6 - 1.4 * smoothstep(3.0, 30.0, uFall)) * (0.7 + 0.3 * sin(gT * 9.0 + q.z));
        }
      }
    }
    else if (mat < 1.5) {
      // The black: and one of the standing that has not woken is the stone it stood as.
      float fl = fleshOf(live);
      base  = mix(base * 1.15, vec3(0.007, 0.007, 0.01), fl);
      gloss = mix(0.3, 0.93, fl);
      // One of the standing (its tag's y is 4) is a silhouette: it has no shine.
      if (tag.y > 3.5) gloss = mix(0.3, 0.1, fl);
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
      if (tag.y > 1.5) {
        // A growth (brood.ts, threads.ts): a fungus, wet. Its cords are the
        // colour of old rope, fibred along their length; its lace is paler
        // and thin, spotted where it has begun to rot, and lets what is
        // behind it through at its rolled rims; a cap is ochre on top and
        // pale under, where its gills are; its slime is brown and clear.
        // All of it has a cold green light of its own, as rotten wood has,
        // and breathes, most under the caps and in the lace.
        float kind = tag.y - 2.0;
        float thin = 1.0 - sat(dot(n, -rd));
        float fib  = vnoise(vec2(tag.x * 13.0, (p.x + p.y + p.z) * 2.6));
        float spot = smoothstep(0.6, 0.8, vnoise3(p * 6.0 + 3.0));
        float gill = sat(0.5 - 0.6 * n.y);
        vec3  cord = mix(vec3(0.3, 0.25, 0.16), vec3(0.7, 0.66, 0.53), 0.3 + 0.7 * fib) * (0.6 + 0.6 * grime);
        vec3  lace = vec3(0.78, 0.74, 0.6) * (0.75 + 0.35 * fine) * (1.0 - 0.5 * spot);
        vec3  cap  = mix(vec3(0.46, 0.2, 0.06) * (1.0 - 0.45 * spot), vec3(0.8, 0.7, 0.48), gill);
        base  = kind < 0.5 ? cord : kind < 1.5 ? cap : kind < 2.5 ? lace : vec3(0.36, 0.3, 0.13);
        gloss = kind > 2.5 ? 0.96 : kind > 1.5 ? 0.8 : kind > 0.5 ? 0.62 : 0.7;
        float own = kind > 2.5 ? 0.02 : kind > 1.5 ? 0.03 : kind > 0.5 ? 0.02 + 0.12 * gill : 0.02;
        glow += GEL * own * (0.6 + 0.4 * sin(gT * 0.5 + tag.x * 0.9)) * (0.4 + 0.8 * rot);
        glow += (uAir.rgb * 1.5 + uSun * 0.015) * vec3(0.95, 0.82, 0.55) * thin * (kind > 2.5 ? 1.6 : kind > 1.5 ? 0.6 : 0.15);
      }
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
    else if (mat > 7.5) {
      // What crawls the brood hall: its own skin (vermin.ts).
      verminSkin(p, rd, n, tag, base, gloss, glow);
    }
    else if (mat > 6.5) {
      // An eye. One big enough to be seen as one is a wet black ball with its
      // iris on the camera, wherever the camera is, and the pupil in it a slit.
      float lit = 1.0;
      base  = vec3(0.0);
      gloss = 0.95;
      if (tag.y > 1.5) {
        // The thing on the roofs: its iris is where it looks (colossusGaze, whose z is the world's the other way), not on the lens.
        vec3  gz   = colossusGaze() * vec3(-1.0, -1.0, 1.0);
        float at   = sat(dot(n, -gz));
        vec3  side = normalize(cross(vec3(0.0, 1.0, 0.0), gz));
        vec2  e    = vec2(dot(n, side), dot(n, cross(gz, side)));
        float slit = (1.0 - smoothstep(0.02, 0.05, abs(e.x) - 0.05 * (1.0 - e.y * e.y * 6.0))) * (1.0 - smoothstep(0.34, 0.4, abs(e.y)));
        float fib  = 0.55 + 0.45 * sin(atan(e.y, e.x) * 19.0 + 3.0 * vnoise(e * 9.0));
        lit   = smoothstep(0.8, 0.84, at) * (1.0 - slit) * fib * (0.35 + 0.65 * smoothstep(0.84, 0.97, at));
        // Round the iris it is veined.
        base  = vec3(0.05, 0.012, 0.012) * smoothstep(0.55, 0.75, vnoise3(p * 2.6)) * (1.0 - smoothstep(0.8, 0.84, at));
      }
      glow += TEAL * tag.x * lit * (1.5 + 3.0 * uEnd.y);
    }
    else if (mat > 5.5) {
      // A coil, a stalk, a limb. A coil is black, wet, ribbed, and where it is
      // old enough dimly plated down its back, and in the grooves between two
      // ribs lit from inside. A stalk or a limb (tag.y under -1.4) is one dark
      // wet skin, paler on the side that faces the route, and on that side two
      // rows of round suckers run down it, smaller toward its tip: tag.x counts
      // them along it, and tag.y has the cosine of the angle round it. Until it
      // wakes it is what it stood as: a post, a pipe, a cable, of painted steel
      // gone dull, with a band at every joint.
      // One of the ring road's five arms carries its cosine about -4: its suckers are seen from four times as far.
      float tent  = step(tag.y, -1.4);
      float big   = step(tag.y, -3.0);
      float face  = 2.0 * (tag.y + 2.0 + 2.0 * big) * tent;
      float rib   = 0.5 + 0.5 * sin(tag.x);
      float plate = 0.3 * smoothstep(0.25, 0.45, tag.y) * smoothstep(0.1, 0.3, rib);
      vec3  steel = base * (0.8 - 0.25 * smoothstep(0.96, 0.99, sin(tag.x * 0.11)));
      // A coil that has not woken is not steel: it is an arch over the way,
      // built, voussoir by voussoir (one to a rib of what it will be), no two
      // a tone, the joints dark.
      float vf    = tag.x / TAU + 0.25;
      float vj    = 0.5 - abs(fract(vf) - 0.5);
      float vw    = 0.012 + 0.0009 * t;
      vec3  laid  = vec3(0.31, 0.29, 0.26) * (0.5 + 0.7 * grime) * (0.78 + 0.44 * hash11(floor(vf) * 1.37 + 5.0)) * (0.85 + 0.3 * fine);
      laid *= (1.0 + 0.14 * smoothstep(2.0 * vw, 4.0 * vw, vj) * (1.0 - smoothstep(4.0 * vw, 9.0 * vw, vj))) * (1.0 - 0.62 * (1.0 - smoothstep(vw, 2.0 * vw, vj)));
      steel = mix(laid, steel, tent);
      vec3  coil  = mix(vec3(0.012, 0.01, 0.017) * (0.5 + 0.8 * rib), vec3(0.5, 0.48, 0.43) * (0.7 + 0.4 * grime), plate);
      vec3  hide  = vec3(0.012, 0.008, 0.02) * (0.85 + 0.3 * fine) * (1.0 + 2.5 * smoothstep(0.3, 0.9, face));
      // It goes dark and wet from wherever it began to: in patches, not all at once.
      float fl    = fleshOf(live);
      float turn  = smoothstep(0.0, 0.3, fl * 1.3 - 0.6 * fbm3(p * 0.6 + 11.0) * (1.0 - fl));
      // Two rows, 39 degrees (0.675 rad) either side of the way to the route: one cosine for both.
      vec2  sk    = vec2((fract(tag.x / TAU) - 0.5) * 1.5, acos(clamp(face, -1.0, 1.0)) - 0.675);
      float sd    = length(sk);
      float seen  = tent * turn * fl * (1.0 - smoothstep(12.0, 34.0, t * (1.0 - 0.75 * big)));
      float cup   = (1.0 - smoothstep(0.36, 0.48, sd)) * seen;
      float ring  = cup * smoothstep(0.14, 0.26, sd);
      hide  = mix(hide, vec3(0.3, 0.23, 0.3) * (0.7 + 0.5 * fine), ring);
      hide *= 1.0 - 0.7 * cup * (1.0 - ring);
      base  = mix(steel, mix(coil, hide, tent), turn);
      stony = (1.0 - tent) * (1.0 - turn);
      gloss = mix(0.34, mix(mix(0.9, 0.6, plate), 0.93 - 0.25 * ring, tent), turn);
      glow += vec3(0.1, 0.075, 0.11) * ring * (0.5 + 0.5 * face);
      glow += VIOLET * (1.0 - tent) * (1.0 - smoothstep(0.0, 0.14, rib)) * turn * fl * 0.3
            * (0.04 + 0.26 * rot + 0.6 * uPulse.y) * (0.6 + 0.4 * sin(gT * 0.9 + tag.x * 0.15));
    }
    else {
      // A facade: darker concrete, a ledge at every floor, and its windows: two
      // panes and a mullion. Which face decides which way they run.
      // One let down out of the veil is paler, and most of its rooms are lit.
      float hung = step(tag.x, -1.5);
      base *= 0.62 + 0.5 * hung;
      if (abs(n.y) < 0.5) glow += facade(p, n, rd, t, px, tag.x, hung, base, gloss, sheer);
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
    // The black: it comes up from the foot of everything and hangs down every
    // face in tongues, a coat with a depth of its own (goo.ts).
    float jelly = built ? gooCoat(p, rd, n, coat, t, base, gloss, glow) : 0.0;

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

    // --- where a bolt broke the floor: the edge of the hole and its cut faces are lit from under ---
    if (mat < 0.5 && pu.y < 0.04) {
      float brk = breakNear(p, zw);
      if (brk > 0.2) {
        float rim = pu.y < -0.04 ? 0.5 * exp(2.0 * pu.y) * (0.3 + 0.7 * grime) : 0.9 * exp(-max(breakHole(p, zw), 0.0) * 3.0);
        glow += VIOLET * rim * (0.12 + 1.5 * exp(-0.9 * uBreak.z)) * (0.75 + 0.25 * sin(gT * 13.0 + p.x * 3.0));
      }
    }

    // --- the crust over the chute's top end (chute.ts): cracked, thickest at the
    // lip, lit from under in runs, and all of it blazes as it gives ---
    float zq    = zw - Z2;
    float chute = ch > 1.5 && ch < 2.5 && zq > CHUTE_AT - 2.0 && abs(p.x) < CHUTE_R + 0.5 && (p.y < MOUND - 0.3 || zq > bermFace(p)) ? 1.0 : 0.0;
    if (ch > 1.5 && ch < 2.5 && abs(zq - LIP + 1.4) < 1.9 && abs(p.x) < CHUTE_R + 1.2 && abs(pu.y - MOUND) < 0.3 && n.y > 0.6) {
      vec2  u    = vec2(p.x, zq);
      float ck   = crackle(u * 1.1 + 0.9 * vec2(vnoise(u * 1.3), vnoise(u * 1.3 + 17.0)));
      float w    = 0.016 + 0.0011 * t;
      float near = smoothstep(149.4, LIP - 0.2, zq) * (1.0 - smoothstep(CHUTE_R - 0.6, CHUTE_R + 1.2, abs(p.x)));
      float in_  = (1.0 - smoothstep(w, 2.0 * w, ck)) * near;
      float deep = smoothstep(0.42, 0.7, vnoise(u * 0.8 + 31.0));
      base *= 1.0 - 0.9 * in_;
      glow += VIOLET * in_ * (deep * (0.08 + 0.3 * rot) * (0.7 + 0.3 * sin(gT * 1.9 + zq)) + 5.0 * smoothstep(0.0, CRACK, uPlunge));
    }

    // --- its relief: what is built is not smooth, but where the black lies
    // thick on it or the glass of a window is; rock is rougher than concrete ---
    if (mat < 0.5 || abs(mat - M_TOWER) < 0.5 || stony > 0.0) {
      float k = mat > 5.5 ? stony : (1.0 + 0.8 * step(0.5, tag.x) * step(mat, 0.5)) * (1.0 - sat(coat / 0.04)) * (1.0 - sheer);
      if (k > 0.0) n = normalize(n - k * reliefOf(pu, n, px));
    }

    // --- the floor is wet, and then it is under ---
    if (n.y > 0.7 && abs(pu.y) < 0.04) {
      float relief = fbm2(p.xz * 0.42 + 7.0);
      // Under the concourse's roof the floor pools less, and calmer: the hall has enough in it.
      float lip    = mix(0.36, ch < 0.5 ? 0.62 : 0.96, uRot.z);
      float pool   = (1.0 - smoothstep(lip - 0.03, lip + 0.03, relief)) * (1.0 - sat(coat / 0.04));
      // Round every pool the concrete is damp: darker, and with a sheen, before it is under.
      float damp   = (1.0 - smoothstep(lip, lip + 0.16, relief)) * (1.0 - pool) * (1.0 - sat(coat / 0.04));
      // A joint every three metres, where it is a floor that was laid.
      vec2  slab   = abs(fract(p.xz / 3.0) - 0.5) * 3.0;
      float joint  = (1.0 - smoothstep(0.012, 0.03 + 0.0012 * t, min(slab.x, slab.y))) * (1.0 - smoothstep(25.0, 60.0, t));
      base  *= 1.0 - 0.55 * joint * step(mat, 0.5) * (ch > 2.5 && ch < 3.5 ? 0.0 : 1.0);
      base  *= (1.0 - 0.6 * pool) * (1.0 - 0.35 * damp);
      // Where the ground let go the road is cracked through too, and lit from
      // under; and as the city comes down, so is every other floor that is open
      // to the veil.
      // And round where a bolt has broken it, which blazes as it goes.
      float brk  = breakNear(p, zw);
      float torn = max(max(ch > 0.5 && ch < 1.5 ? 1.0 - smoothstep(84.0, 120.0, zw - Z1) : 0.0, 0.8 * uRot.w * (1.0 - covered(zw))), brk);
      if (torn > 0.01 && mat < 0.5 && t < 70.0) {
        float ck = crackle(p.xz * 0.21 + 0.8 * relief);
        float w  = (0.008 + 0.022 * torn * relief + 0.0011 * t) * (0.4 + 0.6 * torn);
        float in_ = (1.0 - smoothstep(w, 2.0 * w, ck)) * (1.0 - smoothstep(40.0, 70.0, t)) * (1.0 - sat(coat / 0.05));
        base *= 1.0 - 0.95 * in_;
        pool *= 1.0 - in_;
        float deep = smoothstep(0.45, 0.7, vnoise(p.xz * 0.09 + 31.0));
        glow += VIOLET * in_ * max(deep, brk) * torn * (0.2 + 0.6 * rot + 2.5 * uPulse.y + 9.0 * brk * exp(-1.4 * uBreak.z)) * (0.6 + 0.4 * sin(gT * 0.9 + 3.0 * relief + 0.2 * p.z));
      }
      gloss  = mix(mix(max(gloss, 0.5), 0.74, damp), 0.985, pool);
      mirror = gSsr * smoothstep(0.8, 0.95, gloss);
      // Heavy water, slow and long. A ripple finer than a few pixels is a
      // shimmer, so the further off it is seen the flatter it lies.
      vec3  rip  = tideNormal(p.xz * 0.9, t);
      float calm = (ch < 0.5 ? 0.07 : 0.2) * (1.0 - smoothstep(0.03, 0.12, px));
      n = normalize(mix(n, vec3(rip.x * calm, 1.0, rip.z * calm), pool));
    }

    // --- the light it is in ---
    // How rough it is, from its gloss: a pool is a mirror and dry concrete is
    // matte. pr is the perceptual roughness, a the microfacets' own (its square).
    float pr  = 0.03 + 0.85 * (1.0 - gloss);
    float a   = pr * pr;
    vec3  v   = -rd;
    vec3  r   = reflect(rd, n);
    float ndv = max(dot(n, v), 1e-3);
    float fe  = envBrdf(pr, ndv);
    float so  = specOcc(ndv, ao, pr);
    float cov = max(covered(zw), chute) * step(p.y, 9.8);

    // The air's own light: from above in the open, from everywhere and less of it under a roof.
    vec3 amb = uAir.rgb * mix(0.7 + 0.9 * sat(0.5 + 0.5 * n.y), 0.5, cov);
    amb += vec3(0.3, 0.22, 0.55) * uPulse.y * (0.5 + 0.5 * n.y) * (1.0 - 0.85 * cov);

    // The tears.
    float lit = leak(p);
    if (ch > 0.5 && ch < 1.5) lit *= shelfLight(vec3(p.x, p.y, zw - Z1));
    float ndl = sat(dot(n, SUN));
    float sh  = 1.0;
#if SHADOW_STEPS > 0
    if (uHeavy > 0.5 && lit * ndl > 0.012) sh = softShadow(p + n * 0.04, SUN);
#endif
    vec3 sun = uSun * lit * sh * LEAK_LIT;

    // The strips.
    vec4 sa, sb;
    stripsOf(ch, sa, sb);
    // A glint is spread by the lobe: twice the roughness, in radians, and a skin's folds spread it more.
    float spread = (mat > 5.5 ? 0.1 : 0.0) + 2.0 * a;
    float gw     = 0.05 + 0.0013 * t;
    vec3 strip   = stripAt(pu, n, r, sa, zw, 1.0, spread, t, gw) + stripAt(pu, n, r, sb, zw, 2.0, spread, t, gw);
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
        glint  += GEL * beat * PI * ggx(n, v, l, min(a + 0.35 * inversesqrt(d2), 1.0));
      }
      clutch *= 1.4 * (0.55 + 0.5 * rot);
      glint  *= 1.6 * (0.55 + 0.5 * rot);
      // The hall's own walls are wet.
      if (mat < 0.5) gloss = max(gloss, 0.62);
    }

    // Down the chute (chute.ts) no strip reaches. The hall's light comes up it
    // from its foot, and its throat has a light of its own: what is slid on is
    // black and runs wet, and what runs down it glows as the hall does.
    if (chute > 0.5) {
      float slick = sat(2.0 * n.y - 0.4);
      float runs  = smoothstep(0.64, 0.9, vnoise(vec2(p.x * 3.4, zq * 0.35 - gT * 0.8))) * slick;
      strip = vec3(0.0);
      base  = mix(base, vec3(0.006, 0.007, 0.008), 0.85 * slick);
      gloss = mix(gloss, 0.94, slick);
      glow += GEL * runs * (0.16 + 0.2 * rot);
      for (int i = 0; i < 2; i++) {
        vec3  v    = i == 0 ? vec3(-p.x, 1.6 - p.y, Z3 - Z2 + 3.0 - zq) : vec3(-p.x, 6.5 - p.y, BERM_FACE - zq);
        float d2   = dot(v, v);
        vec3  l    = v * inversesqrt(d2);
        float beat = (i == 0 ? 2.0 : 0.8) * (0.55 + 0.5 * rot) / (1.0 + (i == 0 ? 0.06 : 0.25) * d2);
        clutch += GEL * beat * max(dot(n, l), 0.0);
        glint  += GEL * beat * PI * ggx(n, v, l, min(a + 0.35 * inversesqrt(d2), 1.0));
      }
    }
    // And up out of the hole: the throat's light, from a metre under the
    // terrace between the crust and the face, is on the berm's face over the
    // hole, on the hole's lip and on what stands round it, so that from down
    // the quay the way in is a mouth that glows, and breathes. And what runs
    // in the chute has come up over its lip: runs of it that glow as the hall
    // does, creeping out over the terrace round the hole and up the face.
    else if (ch > 1.5 && ch < 2.5 && zq > MOUND_TO - 12.0) {
      vec3  v    = vec3(-p.x, MOUND - 1.1 - p.y, 0.5 * (LIP + BERM_FACE) - zq);
      float d2   = dot(v, v);
      vec3  l    = v * inversesqrt(d2);
      float beat = 0.8 + 0.2 * sin(gT * 1.1);
      float k    = 5.0 * (0.55 + 0.5 * rot) * beat / (1.0 + 0.18 * d2);
      clutch += GEL * k * max(dot(n, l), 0.0);
      glint  += GEL * k * PI * ggx(n, v, l, min(a + 0.35 * inversesqrt(d2), 1.0));
      float off  = length(vec2(max(abs(p.x) - CHUTE_R, 0.0), max(LIP - zq, 0.0) + max(p.y - MOUND, 0.0)));
      float runs = smoothstep(0.6, 0.85, vnoise(vec2(p.x * 2.2, (zq - p.y) * 0.9 + gT * 0.35)));
      glow += GEL * runs * (1.0 - smoothstep(0.2, 1.8, off)) * (0.25 + 0.25 * rot) * beat;
    }

    // Round the standing, once they stir, the air gives less.
    if (ch > 4.5) amb *= 1.0 - 0.35 * smoothstep(0.3, 0.62, rot);

    vec3 hue = stripHue(ch);
    // What is not given back at the surface goes into it: the diffuse is what Fresnel leaves.
    vec3 col = base * (1.0 - fe) * (amb * ao + sun * ndl + (hue * strip.x * 1.7 * dim + clutch) * ao + arcLight(p, n));
    // What the black lets through at its edges: a little of the light it is in, and no colour of its own.
    col += vec3(0.11, 0.1, 0.12) * jelly * (amb * 0.6 + sun * 0.05 + (hue * strip.x * dim + clutch) * 0.5);

    // What is given back at the surface. The tear's light through the lobe,
    // no sharper than the tear is wide seen from here.
    col += sun * PI * ggx(n, v, SUN, max(a, 0.06));
    // The surround, along the lobe's own axis (it leans toward the normal as
    // the surface roughens) and blurred toward the air's mean, through the
    // occlusion of the lobe.
    // A still pool gives back the city itself, which the wet pass finds in the picture (wet.ts): here, it gives back none of the surround.
    if (mirror < 1.0) {
      float sf  = (1.0 - a) * (sqrt(1.0 - a) + a);
      vec3  env = chute > 0.5 ? uAir.rgb * 0.45 : envAt(p, normalize(mix(n, r, sf)), zw);
      env  = mix(env, uAir.rgb * mix(1.0, 0.5, cov), smoothstep(0.35, 0.85, pr));
      col += env * fe * so * (1.0 - mirror);
    }
    gWet   = fe * so * mirror * (ch < 0.5 ? -1.0 : 1.0);
    gPlane = 0.0;
    // The strips in it, as bright as they are, and what the clutches give back.
    col += hue * strip.y * fe * (mat > 5.5 ? 0.8 : ch < 0.5 ? 1.6 : 2.6) * dim + glint * so;

    // --- what it gives off ---
    // A tube is brighter than the film can hold: its core goes over, toward white, and its colour is in its light.
    if (mat < 0.5 || abs(mat - M_TOWER) < 0.5) glow += mix(hue, vec3(1.0, 0.8, 0.75), 0.2) * strip.z * 3.4 * dim;
    if (ch < 0.5) {
      // The concourse's stripe down the floor, and a line of light under every step of the stair.
      float stripe = (1.0 - smoothstep(0.07, 0.13, abs(p.x + 2.6))) * step(abs(pu.y), 0.04) * stripOn(zw, 5.0);
      float sz     = zw - 104.0;
      float stair  = step(abs(p.x - 18.0), 3.0) * step(abs(sz), 8.0) * step(0.08, p.y) * step(n.y, 0.99)
                   * (1.0 - smoothstep(0.03, 0.07, abs(fract(p.y * 2.5) - 0.5)));
      glow += RED * (stripe * 0.5 + stair * 1.0) * dim;
    }
    // One of the standing, once it is flesh, is black: nothing of the light it is in comes back from it.
    if (mat > 0.5 && mat < 1.5 && tag.y > 3.5) col *= 1.0 - 0.92 * fleshOf(live);
    return col + glow;
  }
`

// perf: once a pixel. A hit is shaded with one or two fbm3 (the grime, the
// big skin), the black's field (goo.ts), one `leak`, each strip as a
// closed-form line light, in the brood hall the three nearest clutches, and
// on the quay's heap the hole's light (one point and one noise for its runs);
// the shadow march is behind uHeavy and behind the tear. The strips' haze is a
// line integral. No march here and no texture.
