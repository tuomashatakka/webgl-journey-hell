// What stands over the horizon: the far city coming down, what has come up
// through it, the sea's own, and the mourner.
//
// None of it is in the map. Each is a figure drawn on a plane the ray meets
// once: a plane beside the route for the skylines, a plane across it for the
// mourner, which keeps ahead of the walk. A figure is a silhouette with an
// eased edge, a few lit things on it, and the air between: seen over the fog,
// not through it, or it would not be seen at all.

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

  // --- the mourner -------------------------------------------------------------------

  // Its legs: three a side, down out of the veil to the ground either side of
  // the route, uBeast metres ahead of the walk. q is across the route and up.
  // Returns the cover.
  float mournerLegs (vec2 q, float soft) {
    float u    = sat(q.y / VEIL_Y);
    float sx   = q.x < 0.0 ? -1.0 : 1.0;
    float ax   = abs(q.x);
    float knee = exp(-(u - 0.56) * (u - 0.56) * 260.0);
    float cover = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi  = float(i);
      float h   = hash21(vec2(fi, sx + 3.0));
      float xf  = 20.0 + 27.0 * fi + 7.0 * (h - 0.5);
      float xt  = 13.0 + 13.0 * fi;
      float bow = (5.0 + 6.0 * fi) * (1.0 + 0.12 * sin(gT * 0.21 + fi * 2.0 + sx));
      float cx  = mix(xf, xt, u * sqrt(u)) + bow * sin(PI * u);
      float w   = mix(1.1, 3.4, u) + 1.1 * knee;
      cover = max(cover, 1.0 - smoothstep(-soft, soft, abs(ax - cx) - w));
    }
    return cover;
  }

  // Its head: a pale crescent, horns down, on the end of what comes down out of
  // the veil. q is from the crescent's own centre. Returns its colour and
  // cover, and in 'halo' the light its eyes put into the air round them. It
  // is drawn to be stood under: plated, pitted, black running off its lip, and
  // every eye an eye.
  vec4 mournerHead (vec2 q, float soft, out vec3 halo) {
    halo = vec3(0.0);
    vec2  qi    = q + vec2(0.0, 4.5);
    float outer = length(q) - 13.0;
    float inner = length(qi) - 12.4;
    float sd    = max(outer, -inner);
    if (sd > 9.0) return vec4(0.0);
    float cover = 1.0 - smoothstep(-soft, soft, sd);

    // A round bone: its face turns away toward both its edges.
    vec2  grad = outer > -inner ? normalize(q) : -normalize(qi);
    float edge = 1.0 - sat(-sd / 1.9);
    vec3  n    = normalize(vec3(grad * edge, 1.0 - 0.75 * edge));
    float pit  = fbm2(q * 0.9 + 3.0);
    float fine = fbm2(q * 5.5 + 9.0);
    // Plates, grown round the crescent, and the sutures between them.
    float ang   = atan(qi.x, qi.y);
    float plate = ang * 9.0 + 0.6 * pit;
    float sut   = smoothstep(0.0, 0.03 + 2.0 * soft, abs(fract(plate) - 0.5) - 0.47);
    float ring  = 0.5 + 0.5 * sin(length(qi) * 5.0 + 2.0 * pit + hash11(floor(plate)) * 9.0);
    vec3  col   = vec3(0.5, 0.48, 0.45) * (0.5 + 0.5 * pit + 0.2 * fine) * (0.86 + 0.14 * ring);
    // Lit by the air and from above, and by its own eyes, more as they open.
    vec3  bone  = col;
    col *= uAir.rgb * 9.0 + uSun * 0.13 * sat(0.45 + 0.75 * n.y) + RED * 0.05 * sat(-n.y);
    col *= 1.0 - 0.5 * smoothstep(0.55, 0.75, pit) * edge;
    col *= 1.0 - 0.8 * sut;
    // What it is turning into has got into it from its lip.
    float low  = sat(inner * 0.5);
    float rotn = (1.0 - smoothstep(0.4, 0.52, fbm2(q * vec2(1.3, 0.5) + 21.0) + 0.5 * low)) * (1.0 - smoothstep(1.2, 3.2, inner));
    col  = mix(col, uAir.rgb * 0.05, rotn);
    bone = mix(bone, vec3(0.015), rotn);

    // Nine eyes along it, the middle one the largest. They are barely open
    // until the end, no two blink together, and every one of them is on the
    // camera.
    for (int i = 0; i < 9; i++) {
      float k   = float(i) - 4.0;
      float ex  = k * 2.35;
      float er  = abs(k) < 0.5 ? 0.95 : 0.62 - 0.04 * abs(k);
      vec2  e   = q - vec2(ex, 0.5 * (sqrt(169.0 - ex * ex) - 4.5 + sqrt(153.76 - ex * ex)));
      float lid = (0.2 + 0.46 * uEnd.y) * (1.0 - smoothstep(0.93, 0.97, sin(gT * (0.31 + 0.07 * k) + k * 2.1)));
      float rr  = length(e) / er;
      // The socket: bone goes dark round it, and past that the eye lights it.
      col *= 1.0 - 0.6 * (1.0 - smoothstep(0.9, 1.5, rr));
      col += bone * TEAL * lid * (0.05 + 0.6 * uEnd.y) * (1.0 - 0.8 * sut) / (1.0 + 0.9 * rr * rr) * smoothstep(1.0, 1.6, rr);
      float open = 1.0 - smoothstep(-soft, soft, length(e * vec2(1.0, 1.0 / max(lid, 0.05))) - er);
      if (open <= 0.0) continue;
      // Where it looks: at the lens, and down at it.
      vec2  look  = vec2(clamp((gRo.x - ex) * 0.04, -0.3, 0.3), -0.16) * er;
      vec2  ep    = e - look;
      float fib   = 0.6 + 0.4 * sin(atan(ep.y, ep.x) * 17.0 + k * 3.0);
      float pr    = length(ep) / er;
      vec3  iris  = TEAL * (0.35 + 0.65 * fib) * (1.0 - 0.6 * smoothstep(0.55, 0.95, pr)) + vec3(0.5, 0.9, 0.8) * exp(-pr * pr * 9.0) * 0.5;
      float pupil = 1.0 - smoothstep(0.0, 0.05 * er + soft, abs(ep.x) - (0.05 + 0.1 * (1.0 - uEnd.y)) * er * sqrt(max(1.0 - pr * pr * 1.3, 0.0)));
      iris  = mix(iris, vec3(0.0), pupil * step(pr, 0.86));
      // Wet: one light on each.
      iris += vec3(0.9, 1.0, 0.95) * (1.0 - smoothstep(0.0, 0.1 * er + soft, length(e - vec2(-0.3, 0.33 * lid) * er)));
      col   = mix(col, iris * (0.5 + 2.4 * uEnd.y), open);
      halo += TEAL * exp(-dot(e, e) / (er * er * 5.0)) * lid * (0.03 + 0.3 * uEnd.y);
    }
    return vec4(col, cover);
  }

  // What runs off the head's lip: threads of it, a column a hand wide, no two
  // a length. q is from the crescent's centre. Returns the cover.
  float mournerDrips (vec2 q, float soft) {
    float cx  = floor(q.x / 0.55);
    float h   = hash11(cx + 71.0);
    if (h < 0.45) return 0.0;
    float x0  = (cx + 0.25 + 0.5 * hash11(cx + 3.0)) * 0.55;
    if (abs(x0) > 12.2) return 0.0;
    float lip = sqrt(153.76 - x0 * x0) - 4.5;
    float len = (0.3 + 3.6 * (h - 0.45) * (h - 0.45) * 3.3) * (0.7 + 0.3 * sin(gT * 0.4 + h * 30.0));
    float u   = (lip - q.y) / len;
    if (u < -0.1 || u > 1.0) return 0.0;
    float w   = mix(0.09, 0.025, sat(u)) + 0.05 * smoothstep(0.82, 1.0, u);
    return 1.0 - smoothstep(-soft, soft, abs(q.x - x0) - w);
  }

  // What hangs from the head: seven of them, swaying more the lower they are.
  // q is from the crescent's centre, low how far down the ground is.
  float mournerTendrils (vec2 q, float low, float soft) {
    float cover = 0.0;
    for (int i = 0; i < 7; i++) {
      float k   = float(i) - 3.0;
      float h   = hash11(k + 12.0);
      float x0  = k * 3.3;
      float top = sqrt(153.76 - x0 * x0) - 4.5;
      float bot = max(-(26.0 + 40.0 * h) * (0.6 + 0.4 * uRot.x) - 60.0 * uEnd.x, low);
      float u   = sat((top - q.y) / (top - bot));
      float cx  = x0 + (1.2 + 2.6 * u) * u * sin(q.y * 0.11 + gT * 0.45 + k * 1.7);
      float w   = mix(0.55, 0.16, u) + soft;
      cover = max(cover, (1.0 - smoothstep(-soft, soft, abs(q.x - cx) - w)) * step(bot, q.y) * step(q.y, top));
    }
    return cover;
  }

  // The mourner over what the march found. 'reach' is how far that is: the
  // mourner goes over it only where it is nearer, and then the air is seen
  // only as far as the mourner. As it stoops (uEnd.x) the
  // head comes forward first, over the gate while it is still high, and then
  // down in front of it: it is never seen coming through the wall, and what
  // hangs from it is let down only once it is on this side.
  vec3 mourner (vec3 col, vec3 ro, vec3 rd, inout float reach) {
    if (rd.z < 0.04) return col;

    // The legs.
    float tL = uBeast / rd.z;
    if (tL < reach) {
      vec2 q = ro.xy + rd.xy * tL;
      if (q.y > uRot.y && q.y < VEIL_Y) {
        float legs = mournerLegs(q, 0.0012 * tL);
        col = mix(col, uAir.rgb * 0.05, legs * farVis(tL));
        if (legs > 0.5) reach = tL;
      }
    }

    // The head, and what hangs from it.
    float tH = mix(uBeast - 6.0, 15.0, smoothstep(0.0, 0.75, uEnd.x)) / rd.z;
    if (tH < reach) {
      float hy   = mix(80.0, 0.5, smoothstep(0.1, 1.0, uEnd.x));
      vec2  q    = ro.xy + rd.xy * tH - vec2(0.0, hy);
      float soft = 0.0012 * tH;
      float vis  = farVis(tH);
      float foot = mix(13.5, uRot.y, smoothstep(0.6, 0.9, uEnd.x));
      float tend = max(mournerTendrils(q, foot - hy, soft), mournerDrips(q, soft) * step(uRot.y - hy, q.y));
      col = mix(col, uAir.rgb * 0.04, tend * vis);
      vec3 halo;
      vec4 head = mournerHead(q, soft, halo);
      col = mix(col, head.rgb, head.a * vis) + halo * vis;
      if (max(tend, head.a) > 0.5) reach = tH;
    }
    return col;
  }
`

// perf: closed forms on planes the ray meets once, a pixel at a time and only
// past what the march found: two far skylines at three hashes each, the sea's
// loops at one, and the mourner (three legs a side, seven cords, nine
// eyes) behind an early return nine metres off its head. No march.
