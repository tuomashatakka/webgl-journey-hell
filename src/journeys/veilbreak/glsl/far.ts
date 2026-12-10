// What stands over the horizon: the far city coming down, what has come up
// through it and what is let down from the veil, and the sea's own.
//
// None of it is in the map. Each is a figure drawn on a plane the ray meets
// once, beside the route. A figure is a silhouette with an eased edge, a few
// lit things on it, and the air between: seen over the fog, not through it, or
// it would not be seen at all. A tower is a block, not a card: its front is on
// the plane and its turned side is found by walking the ray on back to it.

export const farGlsl = /* glsl */`
  // How much of a thing gets through the air to the eye from 'dist' metres off.
  float farVis (float dist) {
    return exp(-dist * 0.0036);
  }

  // How far off the nearest of these figures along the ray stands: the air is
  // seen as far as that and no further, so a shaft behind a tower is behind it.
  float gFar;

  // How much of the veil's skin has not yet taken what stands under it: 1 well
  // below, 0 in it. Over the last thirty metres the edge is torn about, never
  // a line, and it moves a little.
  float veilMelt (vec2 q) {
    float c = (q.y - (VEIL_Y - 30.0)) / 30.0;
    if (c <= 0.0) return 1.0;
    float n = 0.6 * vnoise(vec2(q.x * 0.085, q.y * 0.06 + gT * 0.02)) + 0.4 * vnoise(vec2(q.x * 0.31 + 7.0, q.y * 0.22 - gT * 0.03));
    return (1.0 - smoothstep(0.15, 0.7, c + (n - 0.5))) * (1.0 - smoothstep(0.82, 1.0, c));
  }

  // The skin swollen round what comes through it: a soft dark boss, wider than
  // the thing, 'x' metres across from the thing's middle at the veil and 'wb'
  // its half width. Returns how much of it there is.
  float veilBoss (vec2 q, float x, float wb) {
    float dy = (q.y - (VEIL_Y - 2.0)) / 24.0;
    if (abs(dy) > 1.4) return 0.0;
    float n = vnoise(vec2(q.x * 0.17, q.y * 0.15 + gT * 0.015));
    float r = length(vec2(x / wb, dy)) + (n - 0.5) * 0.8;
    return 0.8 * (1.0 - smoothstep(0.2, 1.0, r));
  }

  // A block's tiers: the width at height y, narrower at the first setback and
  // again at the crown. 'ts' is 0 for what has no setbacks.
  float tierW (float y, float hw, float ta, float tb, float ts) {
    return hw * (1.0 - ts * (0.22 * step(ta, y) + 0.2 * step(tb, y)));
  }

  // A block's turned face. The ray has met the plane 'xq' metres across from the
  // block's middle and goes on back 'kk' metres across for each metre it goes;
  // beyond the block's edge it meets the face that turns toward it: 'a' metres
  // past the edge at the plane is 's' metres back, and sg is which edge. The
  // cover rises exactly as the front's falls, so there is no seam. 'room'
  // keeps the face inside its own 43 m.
  float sideFace (float xq, float kk, float W, float D, float room, float soft, out float s, out float sg) {
    s  = 0.0;
    sg = 1.0;
    if (abs(kk) < 0.02) return 0.0;
    sg = kk > 0.0 ? 1.0 : -1.0;
    float a  = -W - sg * xq;
    float ak = abs(kk);
    s = max(a, 0.0) / ak;
    return smoothstep(-soft, soft, a) * smoothstep(-soft, soft, min(D * ak, room) - a);
  }

  // Where a strand's middle is, across from its root, at v along it (0 at the
  // root, 1 at the tip): a slow big sway of the whole, and toward the tip a
  // faster curl that runs down it as a wave, so it S-bends and unbends.
  float strandOff (float v, float h) {
    float slow = (7.0 + 7.0 * fract(h * 2.3)) * v * sqrt(v) * sin(gT * 0.28 + h * 50.0 + 1.6 * v);
    float curl = 5.0 * v * v * sin(gT * 0.9 + h * 31.0 - 6.5 * v);
    return slow + curl;
  }

  // A strand: thick at the root, tapering smoothly to a thin tip, one tone.
  // 'lzs' is across, 'v' how far along it, 'H' its length in metres, 'w0' its
  // root's half width. Returns the cover.
  float strand (float lzs, float v, float x0, float w0, float H, float h, float soft) {
    float vc = sat(v);
    float va = min(vc + 0.02, 1.0);
    float vb = max(vc - 0.02, 0.0);
    float sl = (strandOff(va, h) - strandOff(vb, h)) / ((va - vb + 1e-4) * H);
    float f  = 1.0 - vc;
    float w  = 0.3 + (w0 - 0.3) * f * (0.4 + 0.6 * f);
    float d  = abs(lzs - x0 - strandOff(vc, h)) / sqrt(1.0 + sl * sl) - w;
    d = max(d, (v - 1.0) * H);
    return 1.0 - smoothstep(-soft, soft, d);
  }

  // Goo from a point: a thread that lengthens as the drop on its end swells,
  // then lets go, the thread snapping back and the drop falling. 'p' is from
  // where it hangs, 'cyc' its own clock 0..1, 'L' how long the thread gets.
  float goo (vec2 p, float cyc, float L, float soft) {
    if (p.y > 0.6 || p.y < -L - 65.0 || abs(p.x) > 3.0) return 0.0;
    float hang = 0.6;
    float a    = sat(cyc / hang);
    float e    = a * a * (3.0 - 2.0 * a);
    float tau  = max(cyc - hang, 0.0) / (1.0 - hang);
    float len  = L * e * (1.0 - smoothstep(0.0, 0.16, tau));
    float dy   = -L * e - tau * tau * 60.0;
    float r    = 0.5 + 0.9 * e * e;
    float sy   = 1.0 + 1.1 * tau;
    float dd   = length(vec2(p.x, (p.y - dy) / sy)) - r;
    float dth  = max(abs(p.x + 0.12 * sin(p.y * 0.5 + gT)) - (0.13 + 0.5 * soft), max(p.y - 0.4, -len - p.y));
    float k    = 0.7;
    float m    = max(k - abs(dd - dth), 0.0) / k;
    float d    = min(dd, dth) - m * m * k * 0.25;
    return (1.0 - smoothstep(-soft, soft, d)) * (1.0 - smoothstep(0.7, 1.0, tau));
  }

  // One of the far planes beside the route, X metres out on the side the ray
  // looks to. Towers: blocks of some depth, whose front is on the plane and
  // whose side, the one turned toward the walk, shows wider the more
  // obliquely it is seen. They are stepped, they carry masts and tanks, and
  // they lean and sink as the city comes down and their windows go out. Four
  // in ten of them are not towers: such a one sways as it wakes, more the
  // higher, thins to its top and stands taller, and the only windows it keeps
  // lit are the ones at its head. Between them, what has come up and stands
  // swaying, and what is let down from the veil, thick at its root and thin at
  // its tip, with goo running off it: nothing of either in the first lap but a
  // thread or two. Everything that reaches the veil goes into it, melting
  // ragged over its last thirty metres, in a dark swelling of the skin. 43 m
  // to a tower, twenty-four of them to the lap.
  vec4 farSide (vec3 ro, vec3 rd, float X, float seed) {
    if (abs(rd.x) < 1e-3) return vec4(0.0);
    float sx = rd.x < 0.0 ? -1.0 : 1.0;
    float t  = (sx * X - ro.x) / rd.x;
    vec2  q  = vec2(ro.z + rd.z * t, ro.y + rd.y * t);
    if (q.y < uRot.y || q.y > VEIL_Y + 26.0) return vec4(0.0);

    float zq   = lapZ(q.x);
    float ci   = floor(zq / 43.0);
    float lz   = zq - (ci + 0.5) * 43.0;
    float nb   = lz > 0.0 ? 1.0 : -1.0;
    float soft = 0.0012 * t;
    float melt = veilMelt(q);
    float ik   = 1.0 / abs(rd.x);
    float kz   = rd.z * ik;
    float ky   = rd.y * ik;
    vec3  air  = uAir.rgb;
    vec3  dark = air * 0.06;
    float pool = 1.0 - smoothstep(0.0, 40.0, q.y - uRot.y);
    float bA   = 0.0;

    // --- the tower
    float h    = hash21(vec2(ci, sx * seed));
    float live = step(fract(h * 13.7), 0.4) * wakeOf(fract(h * 29.1));
    float fall = uRot.w * fract(h * 7.7);
    float fl   = fleshOf(live);
    float top  = (22.0 + 70.0 * fract(h * 3.3)) * (1.0 - 0.55 * fall) * (1.0 + 0.22 * fl);
    float u    = sat(q.y / top);
    float hw   = (4.0 + 6.0 * fract(h * 5.1)) * (1.0 - 0.62 * fl * u);
    float lc   = (fract(h * 9.3) - 0.5) * 0.36 * fall;
    float x    = lz - (h - 0.5) * 6.0 - lc * q.y;
    if (live > 0.0)
      x -= smoothstep(0.0, 0.6, live) * u * u * (4.0 + 7.0 * fract(h * 2.3)) * (0.3 + sin(gT * 0.17 + h * 50.0 + 2.2 * u) * unseen(vec3(sx * X, 20.0, q.x - x)));

    // Setbacks, and what is on the roof: a mast, a tank.
    float ts = step(0.3, fract(h * 41.3)) * (1.0 - fl);
    float ta = top * (0.5 + 0.22 * fract(h * 17.3));
    float tb = top * (0.82 + 0.1 * fract(h * 23.9));
    float W  = tierW(q.y, hw, ta, tb, ts);
    float Wt = hw * (1.0 - 0.42 * ts);
    float fur = 1.0 - fl;
    float dm = max(abs(x - (fract(h * 53.1) - 0.5) * 1.4 * Wt) - (0.22 + 0.6 * soft), q.y - top - (4.0 + 11.0 * fract(h * 61.7)) * fur);
    float dt = max(abs(x - (fract(h * 67.3) - 0.5) * 1.2 * Wt) - Wt * (0.18 + 0.12 * fract(h * 89.3)), q.y - top - 2.4 * fur * step(0.4, fract(h * 71.9)));
    float dF = min(max(abs(x) - W, q.y - top), min(dm, dt));
    float fc = 1.0 - smoothstep(-soft, soft, dF);

    // The face turned toward the walk, behind the plane.
    float D  = (5.0 + 9.0 * fract(h * 83.7)) * (1.0 - 0.5 * fl * u);
    float s  = 0.0;
    float sg = 1.0;
    float sc = sideFace(x, kz - lc * ky, W, D, max(0.0, 17.0 - hw - 11.0 * live), soft, s, sg);
    float yh = q.y + ky * s;
    sc *= 1.0 - smoothstep(-soft, soft, yh - top);
    float tc = sat(fc + sc);

    vec3  col = dark;
    float cover = 0.0;
    if (tc > 0.0) {
      // Front: catches the light through the tears, a little, and the air.
      float poolH = 1.0 - smoothstep(0.0, 40.0, yh - uRot.y);
      vec3  cF = air * 0.11 + uSun * 0.01 * sat(-sx * SUN.x * 1.5 + 0.1);
      cF = mix(cF * (1.0 - 0.3 * u), air * 0.4, 0.5 * pool);
      cF += vec3(0.55, 0.5, 1.0) * uPulse.y * 0.16 * (1.0 - smoothstep(0.0, 0.8, -dF));
      vec2  g  = vec2(x, q.y) / vec2(3.1, 4.3);
      vec2  f  = fract(g);
      float hg = hash21(floor(g) + h * 91.0);
      float lit = step(0.9 + 0.095 * uRot.x, hg) * step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.7);
      lit       = mix(lit, step(0.86, u) * step(0.5, hg) * step(0.3, f.x) * step(f.x, 0.7) * step(0.3, f.y) * step(f.y, 0.7), fl);
      cF += TEAL * lit * step(abs(x), W) * step(q.y, top) * (0.55 + 0.5 * fl) * (1.0 - 0.7 * pool);
      // Side: the darker, and the one that turns from the light.
      vec3  cS = air * 0.065 + uSun * 0.008 * sat(-sg * SUN.z + 0.05);
      cS = mix(cS * (1.0 - 0.3 * sat(yh / top)), air * 0.35, 0.5 * poolH);
      float a  = -W - sg * x;
      cS += vec3(0.55, 0.5, 1.0) * uPulse.y * 0.1 * ((1.0 - smoothstep(0.0, 0.9, a)) + (1.0 - smoothstep(0.0, 0.9, (D - s) * abs(kz - lc * ky))));
      vec2  gs = vec2(s, yh) / vec2(3.1, 4.3);
      vec2  fs = fract(gs);
      float ls = step(0.9 + 0.095 * uRot.x, hash21(floor(gs) + h * 91.0 + 17.0 * sg)) * step(0.25, fs.x) * step(fs.x, 0.75) * step(0.3, fs.y) * step(fs.y, 0.7) * step(yh, top) * (1.0 - fl);
      cS += TEAL * ls * 0.4 * (1.0 - 0.7 * poolH);
      col   = mix(cS, cF, fc / max(tc, 1e-3));
      cover = tc * melt;
    }

    // --- what stands between the towers, and what is let down from the veil:
    // a strand is as long as its cell's neighbour's may be, so both are looked at.
    for (int k = 0; k < 2; k++) {
      float lj = k == 0 ? lz : lz - nb * 43.0;
      float cj = k == 0 ? ci : ci + nb;

      float hs   = hash21(vec2(cj + 51.0, sx * seed));
      float grow = smoothstep(0.0, 0.25, 1.25 * uRot.x - 0.2 - 0.6 * hs);
      if (grow > 0.0) {
        float H = (50.0 + 75.0 * fract(hs * 3.9)) * grow;
        if (q.y < H + 2.0) {
          float x0 = (fract(hs * 6.1) - 0.5) * 16.0;
          float st = strand(lj, q.y / H, x0, 3.4 + 2.0 * fract(hs * 8.7), H, hs, soft) * melt;
          col      = mix(col, dark, st * (1.0 - cover));
          cover    = max(cover, st);
          bA = max(bA, smoothstep(VEIL_Y - 26.0, VEIL_Y - 4.0, H) * veilBoss(q, lj - x0 - strandOff(min(VEIL_Y / H, 1.0), hs), 7.0 + 4.0 * fract(hs * 8.7)));
        }
      }

      float hd   = hash21(vec2(cj + 97.0, sx * seed));
      float down = smoothstep(0.0, 0.3, 1.25 * uRot.x - 0.06 - 0.7 * hd);
      if (down > 0.0) {
        float H  = (30.0 + 70.0 * fract(hd * 3.9)) * down;
        float v  = (VEIL_Y - q.y) / H;
        float x0 = (fract(hd * 6.1) - 0.5) * 26.0;
        float w0 = 3.6 + 1.8 * fract(hd * 8.7);
        float st = 0.0;
        if (v < 1.0 + 3.0 / H) st = strand(lj, v, x0, w0, H, hd, soft) * melt;
        // Goo: from the tip, and from one or two places along it, each on its
        // own clock (a whole number of turns to the hour, so it never jumps).
        if (q.y < VEIL_Y - 0.2 * H && q.y > VEIL_Y - H - 70.0) {
          float N0 = floor(420.0 + 380.0 * fract(hd * 7.3));
          float cy = fract(gT * N0 / 3600.0 + fract(hd * 31.7));
          st = max(st, goo(vec2(lj - x0 - strandOff(1.0, hd), q.y - VEIL_Y + H), cy, 6.0 + 8.0 * fract(hd * 11.9), soft));
          float v1 = 0.35 + 0.2 * fract(hd * 12.7);
          float N1 = floor(420.0 + 380.0 * fract(hd * 9.7));
          float c1 = fract(gT * N1 / 3600.0 + fract(hd * 43.1));
          st = max(st, goo(vec2(lj - x0 - strandOff(v1, hd), q.y - VEIL_Y + v1 * H), c1, 5.0 + 6.0 * fract(hd * 14.3), soft) * step(0.35, fract(hd * 19.1)));
          float v2 = 0.68 + 0.2 * fract(hd * 15.9);
          float N2 = floor(420.0 + 380.0 * fract(hd * 5.3));
          float c2 = fract(gT * N2 / 3600.0 + fract(hd * 53.9));
          st = max(st, goo(vec2(lj - x0 - strandOff(v2, hd), q.y - VEIL_Y + v2 * H), c2, 5.0 + 6.0 * fract(hd * 16.3), soft) * step(0.6, fract(hd * 21.7)));
          st *= melt;
        }
        col   = mix(col, dark, st * (1.0 - cover));
        cover = max(cover, st);
        bA = max(bA, down * veilBoss(q, lj - x0, w0 * 2.6 + 5.0));
      }
    }

    // A tower let down out of the veil, roof first: one place in eight from
    // the start, and most of them by the end. A window here and there is lit.
    float hu  = hash21(vec2(ci + 143.0, sx * seed));
    float let = smoothstep(0.0, 0.2, 0.33 + 0.5 * uRot.x - hu);
    if (let > 0.0) {
      float low = VEIL_Y - (28.0 + 46.0 * fract(hu * 3.9)) * let;
      float ho  = lz - (fract(hu * 6.1) - 0.5) * 22.0;
      float lh  = (fract(hu * 8.3) - 0.5) * 0.3;
      float xh  = ho - lh * (q.y - low);
      float wh  = 3.5 + 4.5 * fract(hu * 5.3);
      float dh  = min(max(abs(xh) - wh, low - q.y), max(abs(xh + 0.5 * wh) - 0.25, abs(q.y - low + 5.0) - 5.0));
      float fh  = 1.0 - smoothstep(-soft, soft, dh);
      float s2, g2;
      float sh  = sideFace(xh, kz - lh * ky, wh, 4.0 + 6.0 * fract(hu * 7.7), max(0.0, 17.0 - wh), soft, s2, g2);
      float y2  = q.y + ky * s2;
      sh *= (1.0 - smoothstep(-soft, soft, low - y2)) * step(0.0, y2);
      float st  = sat(fh + sh);
      if (st > 0.0) {
        vec2  gh  = vec2(xh, q.y) / vec2(3.1, 4.3);
        vec2  fq  = fract(gh);
        float on  = step(0.9, hash21(floor(gh) + hu * 71.0)) * step(0.25, fq.x) * step(fq.x, 0.75) * step(0.3, fq.y) * step(fq.y, 0.7) * step(low, q.y);
        vec2  gt  = vec2(s2, y2) / vec2(3.1, 4.3);
        vec2  ft  = fract(gt);
        float on2 = step(0.9, hash21(floor(gt) + hu * 71.0 + 17.0 * g2)) * step(0.25, ft.x) * step(ft.x, 0.75) * step(0.3, ft.y) * step(ft.y, 0.7);
        vec3  cF  = air * 0.08 + uSun * 0.008 * sat(-sx * SUN.x * 1.5 + 0.1) + TEAL * on * 0.5;
        vec3  cS  = air * 0.05 + TEAL * on2 * 0.3;
        st       *= melt;
        col       = mix(col, mix(cS, cF, fh / max(fh + sh, 1e-3)), st * (1.0 - cover));
        cover     = max(cover, st);
      }
      bA = max(bA, let * veilBoss(q, ho - lh * (VEIL_Y - low), wh * 2.2 + 5.0));
    }

    if (cover > 0.5) gFar = min(gFar, t);
    // The cloud under it all, swollen and dark where something comes through.
    float A = cover + bA * (1.0 - cover);
    if (A <= 0.0) return vec4(0.0);
    col = (col * cover + air * 0.14 * bA * (1.0 - cover)) / A;
    return vec4(col, A * farVis(t));
  }

  // The sea's own, off the quay: loops of something long, rolling, half out of
  // the water, plated down their backs.
  vec4 serpents (vec3 ro, vec3 rd) {
    if (rd.x > -1e-3) return vec4(0.0);
    float t  = (-95.0 - ro.x) / rd.x;
    vec2  q  = vec2(ro.z + rd.z * t, ro.y + rd.y * t);
    float zq = lapZ(q.x) - Z2;
    if (q.y < uRot.y || zq < -50.0 || zq > Z3 - Z2 + 50.0) return vec4(0.0);

    float ci = floor(zq / 100.0);
    float h  = hash11(ci + 5.0);
    float R  = 20.0 + 12.0 * h + 6.0 * uRot.x;
    // They keep under in the first lap: a back now and then, and that is all.
    float deep = 1.0 - smoothstep(0.16, 0.5, uRot.x);
    vec2  v  = vec2(zq - (ci + 0.5) * 100.0 - (h - 0.5) * 8.0, q.y - uRot.y + R * (0.25 + 0.72 * deep + 0.3 * sin(gT * 0.13 + h * 20.0)));
    float r  = length(v);
    float w  = 3.2 + 1.5 * uRot.x;
    float soft  = 0.0012 * t;
    float cover = 1.0 - smoothstep(-soft, soft, abs(r - R) - w);
    float rib   = 0.5 + 0.5 * sin(atan(v.y, v.x) * R * 0.55 + gT * 0.5);
    float plate = smoothstep(0.15, 0.4, (r - R) / w) * smoothstep(0.15, 0.3, rib);
    vec3  col   = mix(uAir.rgb * 0.05, vec3(0.2, 0.19, 0.18) * (uAir.rgb * 9.0 + uSun * 0.03), plate);
    col += VIOLET * (1.0 - smoothstep(0.0, 0.12, rib)) * (0.02 + 0.1 * uRot.x + 0.3 * uPulse.y);
    if (cover > 0.5) gFar = min(gFar, t);
    return vec4(col, cover * farVis(t));
  }
`

// perf: closed forms on planes the ray meets once, a pixel at a time and only
// past what the march found. A far skyline pays three hashes for its tower and
// two window hashes (front and side), then, per strand cell (its own and its
// neighbour's), two hashes and, only where the pixel is inside a strand's
// height, three strandOff taps (two sines each) and, under a hanging one, up
// to three goo threads, each behind a box test; a let-down tower is one hash
// and a second window pair; the veil's melt and boss are three noise taps, and
// only in the last thirty metres under it. About 40 ALU-ish lines a pixel
// off the veil, and two noise taps more under it. The sea's loops are one hash.
// No march.
