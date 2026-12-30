// Light per section and the sky behind everything. The sky is looked up in
// true-world directions (toWorld), so it stays put while the route turns under
// it — the sun swings across the frame through every bend.
//
// Units: sunCol is the sun's strength such that a white surface square to it
// reads sunCol * 0.1; the sky colours are radiance as seen. Exposure, then
// the film's tone curve, happen once at the end of main() (look.ts).

export const atmosphereGlsl = /* glsl */`
  vec3 sunAt(float az, float el) { return vec3(sin(az) * cos(el), sin(el), cos(az) * cos(el)); }

  void setupLight() {
    float z = gZL;
    gW1 = sectionW(z, 0.0, 60.0);    gW2 = sectionW(z, 60.0, 120.0);  gW3 = sectionW(z, 120.0, 180.0);
    gW4 = sectionW(z, 180.0, 240.0); gW5 = sectionW(z, 240.0, 300.0); gW6 = sectionW(z, 300.0, 360.0);
    gW7 = sectionW(z, 360.0, 420.0); gW8 = sectionW(z, 420.0, 480.0); gW9 = sectionW(z, 480.0, 540.0);

    vec3 sun = vec3(0.0), sc = vec3(0.0), ze = vec3(0.0), ho = vec3(0.0);
    float hz = 0.0, ex = 0.0, cl = 0.0, bl = 0.0;
    float w;
    // 1 DAWN APPROACH — 4 degrees up, ahead-left, gold
    w = gW1; sun += w * sunAt(-0.44, 0.07); sc += w * vec3(1.0, 0.58, 0.32) * 7.0;
    ze += w * vec3(0.10, 0.16, 0.34); ho += w * vec3(0.95, 0.62, 0.42); hz += w * 0.0022; ex += w * 0.9; cl += w * 0.35; bl += w * 0.6;
    // 2 THE INTERCHANGE — cool white, 28 degrees
    w = gW2; sun += w * sunAt(-0.17, 0.49); sc += w * vec3(1.0, 0.96, 0.9) * 9.0;
    ze += w * vec3(0.13, 0.30, 0.62); ho += w * vec3(0.62, 0.74, 0.88); hz += w * 0.0016; ex += w * 0.75; cl += w * 0.3; bl += w * 0.45;
    // 3 THE CURTAIN WALL — high, from the right, so the facade is a mirror
    w = gW3; sun += w * sunAt(1.22, 0.79); sc += w * vec3(1.0, 0.97, 0.93) * 10.0;
    ze += w * vec3(0.10, 0.28, 0.62); ho += w * vec3(0.60, 0.74, 0.90); hz += w * 0.0014; ex += w * 0.7; cl += w * 0.25; bl += w * 0.4;
    // 4 THE WIRE — thin high-altitude teal, deep zenith
    w = gW4; sun += w * sunAt(2.79, 1.08); sc += w * vec3(0.95, 0.98, 1.0) * 10.0;
    ze += w * vec3(0.04, 0.17, 0.42); ho += w * vec3(0.45, 0.70, 0.78); hz += w * 0.0010; ex += w * 0.72; cl += w * 0.15; bl += w * 0.4;
    // 5 THE GLASS LINE — low, hard, from the right
    w = gW5; sun += w * sunAt(0.52, 0.21); sc += w * vec3(1.0, 0.82, 0.60) * 8.5;
    ze += w * vec3(0.12, 0.22, 0.45); ho += w * vec3(0.85, 0.70, 0.58); hz += w * 0.0018; ex += w * 0.85; cl += w * 0.4; bl += w * 0.55;
    // 6 THE CANYON — golden, 3 degrees, ahead-right
    w = gW6; sun += w * sunAt(-0.52, 0.05); sc += w * vec3(1.0, 0.50, 0.20) * 7.0;
    ze += w * vec3(0.14, 0.14, 0.32); ho += w * vec3(1.0, 0.55, 0.30); hz += w * 0.0024; ex += w * 0.95; cl += w * 0.45; bl += w * 0.7;
    // 7 FROST GALLERY — overcast, snow
    w = gW7; sun += w * sunAt(1.05, 0.31); sc += w * vec3(0.85, 0.90, 1.0) * 1.2;
    ze += w * vec3(0.30, 0.34, 0.40); ho += w * vec3(0.46, 0.50, 0.56); hz += w * 0.009; ex += w * 0.85; cl += w * 1.0; bl += w * 0.3;
    // 8 NIGHT HELIX — the moon, the tower's windows, aurora
    w = gW8; sun += w * sunAt(2.62, 0.61); sc += w * vec3(0.55, 0.65, 0.95) * 0.5;
    ze += w * vec3(0.004, 0.008, 0.022); ho += w * vec3(0.02, 0.03, 0.06); hz += w * 0.0012; ex += w * 3.2; cl += w * 0.2; bl += w * 0.8;
    // 9 THE CROWN — noon, brilliant
    w = gW9; sun += w * sunAt(-1.05, 1.22); sc += w * vec3(1.0, 0.98, 0.95) * 12.0;
    ze += w * vec3(0.12, 0.32, 0.70); ho += w * vec3(0.75, 0.85, 0.95); hz += w * 0.0012; ex += w * 0.75; cl += w * 0.2; bl += w * 0.9;

    gSunW = normalize(sun);
    gSunCol = sc; gZenith = ze; gHorizon = ho;
    gHaze = hz; gExposure = ex; gCloud = cl; gBloom = bl;
    gNight = gW8; gFrost = gW7; gAurora = gW8;

    // The end, applied to the light rather than painted on the sky: every surface
    // on the run takes its key and its ambient from here.
    if (gE > 0.0) {
      float warm = smoothstep(0.5, 6.0, gE);
      float pall = smoothstep(12.0, 45.0, gE);
      gZenith = mix(gZenith, vec3(0.16, 0.10, 0.08), warm * 0.55 + pall * 0.3);
      gHorizon = mix(gHorizon, vec3(0.62, 0.34, 0.18), warm * 0.6);
      gHorizon = mix(gHorizon, vec3(0.30, 0.20, 0.15), pall * 0.6);
      gSunCol *= 1.0 - 0.7 * pall;
      gHaze += 0.0035 * smoothstep(9.0, 30.0, gE);
      gNight *= 1.0 - warm;
      gAurora *= 1.0 - warm;
    }
    gSun = toRender(gSunW);
  }

  // --- the sky ---------------------------------------------------------------
  /** Sky radiance without clouds or discs, for true-world direction d. */
  vec3 skyBase(vec3 d) {
    float hz = exp(-max(d.y, 0.0) * 7.0);
    vec3 col = mix(gZenith, gHorizon, hz);
    float cs = dot(d, gSunW);
    float mie = 0.0028 / pow(max(1.0001 - 0.96 * cs, 1e-4), 1.5);
    col += gSunCol * (mie * (0.35 + 0.65 * hz) + 0.012 * (1.0 + cs * cs) * hz) * (1.0 - gNight * 0.85);
    float cb = max(dot(d, gBlastW), 0.0);
    float cb2 = cb * cb;
    col += gBlastCol * 0.02 * (cb2 * cb2 + 0.15 * cb);
    return col;
  }

  vec3 sunDisc(vec3 d) {
    float disc = smoothstep(0.99990, 0.99996, dot(d, gSunW));
    vec3 c = gSunCol * 40.0 * (1.0 - gNight) + vec3(0.9, 0.95, 1.0) * 3.0 * gNight;
    return c * disc * (1.0 - 0.9 * gFrost);
  }

  /** Cumulus 1.6 km up, lit from the sun's side, silver at the edge. */
  vec4 cloudLayer(vec3 d, float camY) {
    if (d.y < 0.015) return vec4(0.0);
    float t = (1600.0 - camY) / d.y;
    vec2 p = (gCamW + d.xz * t) * 0.00032 + vec2(gTm * 0.004, gTm * 0.0016);
    float n = fbm(p) + 0.35 * (vnoise(p * 5.3) - 0.5);
    float cov = smoothstep(0.78 - gCloud * 0.42, 0.98 - gCloud * 0.30, n);
    float sunUp = clamp(gSunW.y * 3.0 + 0.2, 0.0, 1.0);
    float cs = max(dot(d, gSunW), 0.0);
    float cs2 = cs * cs;
    vec3 col = mix(gHorizon, gZenith, 0.6) * 1.1 + gSunCol * (0.11 * sunUp * (1.2 - cov * 0.6) + 0.05 * cs2 * cs2 * cs2 * cs2);
    return vec4(col, cov * smoothstep(0.015, 0.14, d.y) * (0.9 - gNight * 0.5));
  }

  // --- the cloud sea -----------------------------------------------------------
  // Cumulus tops: mounds a few hundred metres across, puffed into billows and
  // turrets, the highest at SEA_Y and the troughs SEA_DEPTH under it. The view
  // marches it as a heightfield (cloudSeaView, once per pixel in main); a
  // reflection meets the plane of the tops and shades the field there.
  const float SEA_DEPTH = 34.0;

  /** Height of the tops at true-world p (metres), 0 trough to 1 top; det fades the small octaves out with range. */
  float seaH(vec2 p, float det) {
    vec2 q = p * 0.0024 + vec2(gTm * 0.0058, gTm * 0.0024);
    float m = vnoise(q) * 0.62 + vnoise(q * 2.3 + vec2(5.2, 1.3)) * 0.38;
    // abs() of a noise: rounded heads with a crease between them, the way a
    // cumulus field bulges; squared out so the heads are broad and the creases tight.
    float b = 1.0 - abs(vnoise(q * 5.1 + vec2(1.7, 8.3)) * 2.0 - 1.0);
    b = 1.0 - b * b;
    float c = 1.0 - abs(vnoise(q * 13.0 + vec2(9.1, 2.6)) * 2.0 - 1.0);
    c = 1.0 - c * c;
    return smoothstep(0.12, 0.92, m) * mix(0.82, 0.6, det) + det * (b * 0.27 + c * 0.13);
  }

  /** The cauliflower on the heads, metres: too fine to move the march, only the normal. */
  float seaFine(vec2 p) {
    vec2 q = p * 0.034 + vec2(gTm * 0.08, gTm * 0.03);
    float a = 1.0 - abs(vnoise(q) * 2.0 - 1.0);
    float b = 1.0 - abs(vnoise(q * 2.7 + vec2(3.3, 7.1)) * 2.0 - 1.0);
    return 2.6 * (1.0 - a * a) + 0.9 * (1.0 - b * b);
  }

  /** World height of the tops at p. */
  float seaY(vec2 p, float det) { return SEA_Y - SEA_DEPTH * (1.0 - seaH(p, det)); }

  /**
   * The light on the tops at pw, met at range t along d: the sun on its side
   * of each head (wrapped, cloud scatters round its own shoulder), the heads
   * upsun in the way of it, the sky in the creases, silver on the edges
   * against the sun, the haze over the range.
   */
  vec3 seaShade(vec3 d, vec2 pw, float t, float h, vec3 n, float shadow) {
    float far = smoothstep(1500.0, 7000.0, t);
    n = normalize(mix(n, vec3(0.0, 1.0, 0.0), far));
    shadow = mix(shadow, 0.8, far);
    // A low sun still lights the sides of the heads that face it: only the
    // tops go dim with it, so the relief is strongest at dawn and dusk.
    float sunUp = smoothstep(-0.04, 0.08, gSunW.y);
    float ndl = clamp(dot(n, gSunW) * 0.85 + 0.15, 0.0, 1.0);
    float ao = 0.3 + 0.7 * h;
    vec3 sky = mix(gHorizon, gZenith, 0.25 + 0.45 * n.y);
    vec3 col = 0.92 * 0.75 * sky * ao * (0.55 + 0.45 * n.y);
    col += 0.92 * gSunCol * 0.1 * sunUp * ndl * shadow * (0.75 + 0.25 * h);
    // Against the sun the thin edges of the heads light up from behind.
    float cs = max(dot(d, gSunW), 0.0);
    float cs2 = cs * cs;
    float rim = clamp(1.0 - n.y, 0.0, 1.0);
    col += gSunCol * 0.05 * cs2 * cs2 * cs2 * (0.3 + rim) * shadow * sunUp;
    // At night the city burns through where the deck is thinnest.
    col += vec3(1.0, 0.45, 0.16) * 0.12 * gNight * (1.0 - h) * (1.0 - h);
    col = seaShock(pw, col, ndl * shadow);
    return mix(col, gHorizon, 1.0 - exp(-t * (gHaze * 0.25 + 0.00004)));
  }

  /** The cloud sea for a reflection: the plane of the tops, the field's relief shaded there, nothing marched. */
  vec3 cloudSea(vec3 d, float camY) {
    float t = (camY - SEA_Y) / max(-d.y, 0.0006);
    vec2 pw = gCamW + d.xz * t;
    float h = seaH(pw, 1.0 - smoothstep(300.0, 2500.0, t));
    return seaShade(d, pw, t, h, vec3(0.0, 1.0, 0.0), 0.6 + 0.4 * h);
  }

  #ifdef LITE
  #define SEA_STEPS 7
  #else
  #define SEA_STEPS 12
  #endif

  /**
   * The cloud sea along the view (true-world d from eye height camY): the
   * ray marched through the slab of the tops in even steps, the crossing
   * refined, a normal from the field and two taps towards the sun for the
   * heads that shade it. Built once per pixel; sky() reuses it.
   */
  vec3 cloudSeaView(vec3 d, float camY) {
    float dy = max(-d.y, 0.0006);
    float t0 = (camY - SEA_Y) / dy;
    float t1 = min((camY - SEA_Y + SEA_DEPTH) / dy, t0 + 900.0);
    float det = 1.0 - smoothstep(300.0, 2500.0, t0);
    float dt = (t1 - t0) / float(SEA_STEPS);
    float ta = t0, ga = camY - dy * t0 - seaY(gCamW + d.xz * t0, det);
    float tb = t1, gb = -1.0;
    for (int i = 1; i <= SEA_STEPS; i++) {
      float tt = t0 + dt * float(i);
      float g = camY - dy * tt - seaY(gCamW + d.xz * tt, det);
      if (g < 0.0) { tb = tt; gb = g; break; }
      ta = tt; ga = g;
    }
    // One secant step between the last sample above the tops and the first below.
    float t = gb < 0.0 ? ta + (tb - ta) * ga / max(ga - gb, 1e-4) : t1;
    vec2 pw = gCamW + d.xz * t;
    float h = seaH(pw, det);
    float e = max(2.0, t * 0.004);
    float hx = seaH(pw + vec2(e, 0.0), det);
    float hz = seaH(pw + vec2(0.0, e), det);
    float fw = 1.0 - smoothstep(120.0, 700.0, t);
    float f0 = fw > 0.0 ? seaFine(pw) : 0.0;
    float fx = fw > 0.0 ? seaFine(pw + vec2(0.7, 0.0)) - f0 : 0.0;
    float fz = fw > 0.0 ? seaFine(pw + vec2(0.0, 0.7)) - f0 : 0.0;
    vec3 n = normalize(vec3(-(hx - h) * SEA_DEPTH / e - fx * fw / 0.7, 1.0, -(hz - h) * SEA_DEPTH / e - fz * fw / 0.7));
    // The heads between here and the sun: the sun's ray climbs tan(elevation)
    // per metre, and a head that stands above it there shades this one.
    vec2 sxz = gSunW.xz / max(length(gSunW.xz), 1e-3);
    float rise = gSunW.y / max(length(gSunW.xz), 0.05);
    float y = SEA_Y - SEA_DEPTH * (1.0 - h);
    float o1 = seaY(pw + sxz * 22.0, det) - (y + 22.0 * rise);
    float o2 = seaY(pw + sxz * 70.0, det) - (y + 70.0 * rise);
    float shadow = 1.0 - 0.85 * smoothstep(-2.0, 8.0, max(o1, o2));
    return seaShade(d, pw, t, h, n, shadow);
  }

  /** Glass towers standing in the cloud sea all the way round the horizon. */
  vec3 skyline(vec3 d, vec3 col) {
    float az = atan(d.x, d.z);
    vec2 sunH = normalize(gSunW.xz + 1e-4);
    vec2 dH = normalize(d.xz + 1e-4);
    for (int layer = 0; layer < 2; layer++) {
      float fl = float(layer);
      float u = az * (34.0 + fl * 21.0) + fl * 17.0;
      float cell = floor(u);
      float fu = fract(u);
      float h1 = hash21(vec2(cell, 3.7 + fl));
      float body = step(0.3, hash21(vec2(cell, 1.3 + fl))) * step(0.10 + 0.1 * h1, fu) * step(fu, 0.9 - 0.08 * h1);
      float top = (0.004 + 0.03 * h1 * h1 + 0.008 * hash21(vec2(cell, 9.1))) * (0.6 + 0.6 * fl);
      float m = body * step(d.y, top) * step(-0.006, d.y);
      vec3 g = mix(gHorizon * 0.55, gZenith * 0.9, 0.35 + 0.3 * h1);
      g += gSunCol * 0.03 * smoothstep(0.92, 1.0, dot(dH, sunH)) * (1.0 - gNight);
      // Lit windows, six across a tower; where they are finer than a pixel, the mean of them.
      vec2 wg = vec2(fu * 6.0, d.y * 420.0);
      float pane = step(0.62, hash21(floor(wg) + vec2(cell * 7.0, fl))) * step(0.25, fract(wg.x)) * step(0.4, fract(wg.y));
      pane = mix(pane, 0.17, smoothstep(0.3, 0.8, 420.0 / (iResolution.y * 1.25)));
      g += mix(vec3(1.0, 0.72, 0.42), vec3(0.8, 0.88, 1.0), step(0.8, h1)) * 0.3 * gNight * pane;
      col = mix(col, mix(g, gHorizon, 0.55 - fl * 0.2), m);
    }
    return col;
  }

  /** Stars and aurora curtains, at night. */
  vec3 nightSky(vec3 d) {
    if (gNight < 0.01 || d.y < 0.0) return vec3(0.0);
    vec2 s = vec2(atan(d.x, d.z), asin(clamp(d.y, -1.0, 1.0))) * 160.0;
    vec2 cell = floor(s);
    float h = hash21(cell);
    vec2 off = fract(s) - 0.5 - (vec2(hash21(cell + 7.1), hash21(cell + 3.3)) - 0.5) * 0.6;
    vec3 col = vec3(step(0.985, h) * smoothstep(0.12, 0.0, length(off)) * (0.4 + 0.6 * fract(h * 37.0)) * 0.6);
    float az = atan(d.x, d.z);
    float curtain = fbm(vec2(az * 2.6 + gTm * 0.02, gTm * 0.015));
    float rays = vnoise(vec2(az * 70.0, gTm * 0.25));
    float hb = smoothstep(0.06, 0.22, d.y) * (1.0 - smoothstep(0.3, 0.75, d.y));
    vec3 ac = mix(vec3(0.12, 1.0, 0.45), vec3(0.85, 0.22, 0.75), smoothstep(0.2, 0.55, d.y));
    col += ac * hb * smoothstep(0.42, 0.78, curtain) * (0.45 + 0.55 * rays) * 0.18 * gAurora;
    return col * gNight;
  }

  /** The env map as highlight detail only: it was shot in one light and this run has nine. */
  vec3 envTex(vec3 d) {
    if (uEnvLoaded < 0.5) return vec3(0.0);
    vec2 uv = vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, acos(clamp(d.y, -1.0, 1.0)) / PI);
    return max(texture2D(uEnv, uv).rgb - 0.6, 0.0) * 1.5 * (1.0 - gNight);
  }

  /**
   * Everything beyond the scene in render direction rd, seen from eye height
   * camY. direct = 1 for the view itself; 0 for reflections, which take the sun
   * from the specular term instead of the disc.
   */
  vec3 sky(vec3 rd, float camY, float direct) {
    #ifdef STUB_SKY
    return skyBase(toWorld(rd));
    #endif
    // direct is a constant at every call site, so each inlined copy keeps one
    // branch below: the view's (built once in main, flat glass bends nothing)
    // or a reflection's cheap cloud.
    vec3 d = toWorld(rd);
    vec3 col = skyBase(d) + (sunDisc(d) + nightSky(d)) * direct + envTex(d) * (1.0 - direct);
    vec4 cl = cloudLayer(d, camY);
    col = mix(col, cl.rgb, cl.a);
    col = skyline(d, col);
    #ifdef PROBE_NO_VIEW
    if (d.y < 0.0) col = mix(col, cloudSea(d, camY), smoothstep(0.0, -0.004, d.y));
    #else
    if (d.y < 0.0) col = mix(col, direct > 0.5 ? gViewSea : cloudSea(d, camY), smoothstep(0.0, -0.004, d.y));
    if (direct > 0.5) {
      col = mix(col, gViewCloud.rgb, gViewCloud.a);
      return mix(col, gViewWall.rgb, gViewWall.a);
    }
    #endif
    vec4 mc = mushroomLite(d);
    return mix(col, mc.rgb, mc.a);
  }

  /** The colour distance fades to: the sky low in that direction. */
  vec3 fogCol(vec3 rd) {
    vec3 d = toWorld(rd);
    return skyBase(normalize(vec3(d.x, max(d.y, 0.0) * 0.4 + 0.02, d.z)));
  }
`
