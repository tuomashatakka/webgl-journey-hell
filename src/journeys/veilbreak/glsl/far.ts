// What stands over the horizon: the far city coming down, what has come up
// through it, and the sea's own.
//
// None of it is in the map. Each is a figure drawn on a plane the ray meets
// once, beside the route. A figure is a silhouette with an eased edge, a few
// lit things on it, and the air between: seen over the fog, not through it, or
// it would not be seen at all.

export const farGlsl = /* glsl */`
  // How much of a thing gets through the air to the eye from 'dist' metres off.
  float farVis (float dist) {
    return exp(-dist * 0.0036);
  }

  // How far off the nearest of these figures along the ray stands: the air is
  // seen as far as that and no further, so a shaft behind a tower is behind it.
  float gFar;

  // One of the far planes beside the route, X metres out on the side the ray
  // looks to: towers, which lean and sink as the city comes down and whose
  // windows go out. Four in ten of them are not towers: such a one sways as it
  // wakes, more the higher, thins to its top and stands taller, and the only
  // windows it keeps lit are the ones at its head. Between them, what has come
  // up and stands swaying, and what is let down from the veil: nothing of
  // either in the first lap but a thread or two. 43 m to a tower, twenty-four
  // of them to the lap.
  vec4 farSide (vec3 ro, vec3 rd, float X, float seed) {
    if (abs(rd.x) < 1e-3) return vec4(0.0);
    float sx = rd.x < 0.0 ? -1.0 : 1.0;
    float t  = (sx * X - ro.x) / rd.x;
    vec2  q  = vec2(ro.z + rd.z * t, ro.y + rd.y * t);
    if (q.y < uRot.y || q.y > VEIL_Y) return vec4(0.0);

    float zq = lapZ(q.x);
    float ci = floor(zq / 43.0);
    float lz = zq - (ci + 0.5) * 43.0;
    float h  = hash21(vec2(ci, sx * seed));

    float live = step(fract(h * 13.7), 0.4) * wakeOf(fract(h * 29.1));
    float fall = uRot.w * fract(h * 7.7);
    float fl   = fleshOf(live);
    float top  = (22.0 + 70.0 * fract(h * 3.3)) * (1.0 - 0.55 * fall) * (1.0 + 0.22 * fl);
    float u    = sat(q.y / top);
    float hw   = (4.0 + 6.0 * fract(h * 5.1)) * (1.0 - 0.62 * fl * u);
    float x    = lz - (h - 0.5) * 6.0 - (fract(h * 9.3) - 0.5) * 0.36 * fall * q.y;
    if (live > 0.0)
      x -= smoothstep(0.0, 0.6, live) * u * u * (4.0 + 7.0 * fract(h * 2.3)) * (0.3 + sin(gT * 0.17 + h * 50.0 + 2.2 * u) * unseen(vec3(sx * X, 20.0, q.x - x)));
    float soft = 0.0012 * t;
    float cover = 1.0 - smoothstep(-soft, soft, max(abs(x) - hw, q.y - top));

    // A window in twelve, then fewer.
    vec2  g   = vec2(x, q.y) / vec2(3.1, 4.3);
    vec2  f   = fract(g);
    float lit = step(0.9 + 0.095 * uRot.x, hash21(floor(g) + h * 91.0)) * step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.7);
    lit       = mix(lit, step(0.86, u) * step(0.5, hash21(floor(g) + h * 91.0)) * step(0.3, f.x) * step(f.x, 0.7) * step(0.3, f.y) * step(f.y, 0.7), fl);
    vec3  col = uAir.rgb * 0.1 + TEAL * lit * cover * (0.55 + 0.5 * fl);

    // What stands between the towers.
    float hs   = hash21(vec2(ci + 51.0, sx * seed));
    float grow = smoothstep(0.0, 0.25, 1.25 * uRot.x - 0.2 - 0.6 * hs);
    if (grow > 0.0) {
      float H  = (40.0 + 62.0 * fract(hs * 3.9)) * grow;
      float v  = sat(q.y / H);
      float zc = (fract(hs * 6.1) - 0.5) * 8.0 + 6.0 * v * v * sin(v * 3.0 + hs * 40.0 + gT * 0.21);
      float st = 1.0 - smoothstep(-soft, soft, max(abs(lz - zc) - mix(3.2, 0.5, v), q.y - H));
      col      = mix(col, uAir.rgb * 0.06, st * (1.0 - cover));
      cover    = max(cover, st);
    }

    // What is let down from the veil.
    float hd   = hash21(vec2(ci + 97.0, sx * seed));
    float down = smoothstep(0.0, 0.3, 1.25 * uRot.x - 0.06 - 0.7 * hd);
    if (down > 0.0) {
      float H  = (26.0 + 66.0 * fract(hd * 3.9)) * down;
      float v  = sat((VEIL_Y - q.y) / H);
      float zc = (fract(hd * 6.1) - 0.5) * 30.0 + 7.0 * v * v * sin(v * 2.6 + hd * 40.0 + gT * 0.19);
      float st = 1.0 - smoothstep(-soft, soft, max(abs(lz - zc) - mix(2.6, 0.35, v), VEIL_Y - H - q.y));
      col      = mix(col, uAir.rgb * 0.06, st * (1.0 - cover));
      cover    = max(cover, st);
    }
    // A tower let down out of the veil, roof first: one place in eight from
    // the start, and most of them by the end. A window here and there is lit.
    float hu  = hash21(vec2(ci + 143.0, sx * seed));
    float let = smoothstep(0.0, 0.2, 0.33 + 0.5 * uRot.x - hu);
    if (let > 0.0) {
      float low = VEIL_Y - (28.0 + 46.0 * fract(hu * 3.9)) * let;
      float xh  = lz - (fract(hu * 6.1) - 0.5) * 22.0 - (fract(hu * 8.3) - 0.5) * 0.3 * (q.y - low);
      float wh  = 3.5 + 4.5 * fract(hu * 5.3);
      float st  = 1.0 - smoothstep(-soft, soft, min(max(abs(xh) - wh, low - q.y), max(abs(xh + 0.5 * wh) - 0.25, abs(q.y - low + 5.0) - 5.0)));
      vec2  gh  = vec2(xh, q.y) / vec2(3.1, 4.3);
      vec2  fh  = fract(gh);
      float on  = step(0.9, hash21(floor(gh) + hu * 71.0)) * step(0.25, fh.x) * step(fh.x, 0.75) * step(0.3, fh.y) * step(fh.y, 0.7) * step(low, q.y);
      col       = mix(col, uAir.rgb * 0.08 + TEAL * on * 0.5, st * (1.0 - cover));
      cover     = max(cover, st);
    }
    if (cover > 0.5) gFar = min(gFar, t);
    return vec4(col, cover * farVis(t));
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
// past what the march found: two far skylines at three hashes each and the
// sea's loops at one. No march.
