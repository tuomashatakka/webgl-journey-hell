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

  // One of the far planes beside the route, X metres out on the side the ray
  // looks to: towers, which lean and sink as the city comes down and whose
  // windows go out, and between them what has come up and stands swaying.
  // 43 m to a tower, twenty-four of them to the lap.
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

    float fall = uRot.w * fract(h * 7.7);
    float top  = (22.0 + 70.0 * fract(h * 3.3)) * (1.0 - 0.55 * fall);
    float hw   = 4.0 + 6.0 * fract(h * 5.1);
    float x    = lz - (h - 0.5) * 6.0 - (fract(h * 9.3) - 0.5) * 0.36 * fall * q.y;
    float soft = 0.0012 * t;
    float cover = 1.0 - smoothstep(-soft, soft, max(abs(x) - hw, q.y - top));

    // A window in twelve, then fewer.
    vec2  g   = vec2(x, q.y) / vec2(3.1, 4.3);
    vec2  f   = fract(g);
    float lit = step(0.9 + 0.095 * uRot.x, hash21(floor(g) + h * 91.0)) * step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.7);
    vec3  col = uAir.rgb * 0.1 + TEAL * lit * cover * 0.55;

    // What stands between the towers.
    float hs   = hash21(vec2(ci + 51.0, sx * seed));
    float grow = smoothstep(0.0, 0.25, uRot.x + 0.3 - 0.75 * hs);
    if (grow > 0.0) {
      float H  = (40.0 + 62.0 * fract(hs * 3.9)) * grow;
      float u  = sat(q.y / H);
      float zc = (fract(hs * 6.1) - 0.5) * 8.0 + 6.0 * u * u * sin(u * 3.0 + hs * 40.0 + gT * 0.21);
      float st = 1.0 - smoothstep(-soft, soft, max(abs(lz - zc) - mix(3.2, 0.5, u), q.y - H));
      col      = mix(col, uAir.rgb * 0.06, st * (1.0 - cover));
      cover    = max(cover, st);
    }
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
    vec2  v  = vec2(zq - (ci + 0.5) * 100.0 - (h - 0.5) * 8.0, q.y - uRot.y + R * (0.25 + 0.3 * sin(gT * 0.13 + h * 20.0)));
    float r  = length(v);
    float w  = 3.2 + 1.5 * uRot.x;
    float soft  = 0.0012 * t;
    float cover = 1.0 - smoothstep(-soft, soft, abs(r - R) - w);
    float rib   = 0.5 + 0.5 * sin(atan(v.y, v.x) * R * 0.55 + gT * 0.5);
    float plate = smoothstep(0.15, 0.4, (r - R) / w) * smoothstep(0.15, 0.3, rib);
    vec3  col   = mix(uAir.rgb * 0.05, vec3(0.2, 0.19, 0.18) * (uAir.rgb * 9.0 + uSun * 0.03), plate);
    col += VIOLET * (1.0 - smoothstep(0.0, 0.12, rib)) * (0.02 + 0.1 * uRot.x + 0.3 * uPulse.y);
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
  // cover, and in 'halo' the light its eyes put into the air round them.
  vec4 mournerHead (vec2 q, float soft, out vec3 halo) {
    halo = vec3(0.0);
    float outer = length(q) - 13.0;
    float inner = length(q + vec2(0.0, 4.5)) - 12.4;
    float sd    = max(outer, -inner);
    float cover = 1.0 - smoothstep(-soft, soft, sd);
    if (sd > 9.0) return vec4(0.0);

    // A round bone: its face turns away toward both its edges.
    vec2  grad = outer > -inner ? normalize(q) : -normalize(q + vec2(0.0, 4.5));
    float edge = 1.0 - sat(-sd / 1.9);
    vec3  n    = normalize(vec3(grad * edge, 1.0 - 0.75 * edge));
    float pit  = fbm2(q * 0.9 + 3.0);
    vec3  col  = vec3(0.5, 0.48, 0.45) * (0.55 + 0.6 * pit);
    col *= uAir.rgb * 7.0 + uSun * 0.11 * sat(0.45 + 0.75 * n.y) + RED * 0.05 * sat(-n.y);
    col *= 1.0 - 0.5 * smoothstep(0.55, 0.75, pit) * edge;

    // Nine eyes along it, the middle one the largest. They are barely open
    // until the end, and no two blink together.
    for (int i = 0; i < 9; i++) {
      float k   = float(i) - 4.0;
      float ex  = k * 2.35;
      float er  = abs(k) < 0.5 ? 0.95 : 0.62 - 0.04 * abs(k);
      vec2  e   = q - vec2(ex, 0.5 * (sqrt(169.0 - ex * ex) - 4.5 + sqrt(153.76 - ex * ex)));
      float lid = (0.22 + 0.78 * uEnd.y) * (1.0 - smoothstep(0.93, 0.97, sin(gT * (0.31 + 0.07 * k) + k * 2.1)));
      float iris  = 1.0 - smoothstep(-soft, soft, length(e * vec2(1.0, 1.0 / max(lid, 0.05))) - er);
      float pupil = 1.0 - smoothstep(0.0, 0.1 + soft, abs(e.x) - 0.12 * er);
      col   = mix(col, TEAL * (1.0 - 0.92 * pupil) * (0.5 + 2.4 * uEnd.y), iris);
      halo += TEAL * exp(-dot(e, e) / (er * er * 5.0)) * lid * (0.03 + 0.3 * uEnd.y);
    }
    return vec4(col, cover);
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

  // The mourner over what the march found. 'reach' is how far that is, and the
  // mourner goes over it only where it is nearer. The head comes down and comes
  // close as it stoops (uEnd.x).
  vec3 mourner (vec3 col, vec3 ro, vec3 rd, float reach) {
    if (rd.z < 0.04) return col;

    // The legs.
    float tL = uBeast / rd.z;
    if (tL < reach) {
      vec2 q = ro.xy + rd.xy * tL;
      if (q.y > uRot.y && q.y < VEIL_Y) {
        float legs = mournerLegs(q, 0.0012 * tL);
        col = mix(col, uAir.rgb * 0.05, legs * farVis(tL));
      }
    }

    // The head, and what hangs from it.
    float stoop = uEnd.x * uEnd.x * (3.0 - 2.0 * uEnd.x);
    float tH    = mix(uBeast - 6.0, 30.0, stoop) / rd.z;
    if (tH < reach) {
      float hy   = mix(80.0, 7.5, stoop);
      vec2  q    = ro.xy + rd.xy * tH - vec2(0.0, hy);
      float soft = 0.0012 * tH;
      float vis  = farVis(tH);
      float tend = mournerTendrils(q, uRot.y - hy, soft);
      col = mix(col, uAir.rgb * 0.04, tend * vis);
      vec3 halo;
      vec4 head = mournerHead(q, soft, halo);
      col = mix(col, head.rgb, head.a * vis) + halo * vis;
    }
    return col;
  }
`
