import { march, normalLoop } from '𐕣/glsl/march'
import { facadesGlsl } from './facades'

// The scene map, normals, sunlight, and how each material takes the light:
// glass that reflects the world-fixed sky and shows what is behind it, curtain
// walls with rooms behind them, steel, concrete, the train, frosted glass.
// Cracks are shading on top of all the glass (cracks.ts decides when).

export const materialsGlsl = /* glsl */`
  void keep(float d, inout float best) {
    if (d < best) { best = d; gMat = cMat; gInfo = cInfo; gBoxC = cBoxC; gBoxH = cBoxH; }
  }

  #ifdef LITE
  #define FROST_STEPS 6
  #else
  #define FROST_STEPS 10
  #endif

  float ssd(float a, float b, float z) { float u = clamp((z - a) / (b - a), 0.0, 1.0); return 6.0 * u * (1.0 - u) / (b - a); }

  /** How fast the route turns at z (rad/m): unbend stretches space by this times the distance from the runner. */
  float turnRate(float z) {
    z = mod(z, LOOP_Z);
    return -PI / 3.0 * ssd(188.0, 224.0, z) + PI * 2.0 / 3.0 * ssd(366.0, 414.0, z)
      + PI * ssd(420.0, 480.0, z) + PI * 2.0 / 3.0 * ssd(488.0, 532.0, z);
  }

  float map(vec3 w) {
    EVAL_TICK
    #ifdef STUB_MAP
    gMat = 0.0;
    return w.y + 2.0;
    #endif
    vec3 p = unbend(w);
    float best = 1e5;
    keep(mapDeck(p), best);
    keep(mapNode(p), best);
    keep(mapCrossings(p), best);
    keep(mapFacade(p), best);
    keep(mapWire(p), best);
    keep(mapTrain(p), best);
    keep(mapCanyon(p), best);
    keep(mapTube(p), best);
    keep(mapHelix(p), best);
    keep(mapCrown(p), best);
    keep(mapTowers(p), best);
    return best;
  }

  /**
   * How much faster than the ray its image goes by in canonical space, at w
   * along rd: the length of rd under unbend's derivative. map is a distance
   * there, not in the bent world, so a march divides by this. Exact for the ray
   * it is asked about; what every direction needs is far more, and spent the
   * far side of a bend in steps so short that the rays ran out in mid-air.
   */
  float stretchAlong(vec3 w, vec3 rd) {
    float k = turnRate(w.z);
    vec2 r = w.xz - vec2(0.0, gZ);
    #ifdef WJH_PREMARCH
    return 1.0 + length(r) * abs(k);   // the coarse pass speaks for a cone of rays: any direction's
    #else
    return max(length(vec3(rd.xz - k * rd.z * vec2(r.y, -r.x), rd.y)), 1.0);
    #endif
  }

  /**
   * The scene's distance as a ray along rd may step it. The stretch is taken
   * over the step, not at its start: a long step out of the straight into a
   * bend began at 1, ended at 6, and went clean through the tower there.
   */
  float mapAlong(vec3 w, vec3 rd) {
    float d = map(w);
    float k = stretchAlong(w, rd);
    return 2.0 * d / (k + stretchAlong(w + rd * d / k, rd));
  }

  /**
   * The tetrahedral normal, its four taps in a loop. Written out as four calls
   * it is four inlined copies of the whole city, twice over (the view and the
   * see-through march), and an Adreno 722 would not link that: the probe that
   * stubbed either the shading or the map linked, every other one did not.
   */
  ${normalLoop({ map: 'map', eps: '0.0015 + t * 0.0004' })}

  /** 1 inside the station's hall (canonical p), 0 outside it: the roof over the train. */
  float hallCover(vec3 p) {
    float zl = mod(p.z, LOOP_Z);
    return step(262.0, zl) * step(zl, 284.0) * step(abs(p.x), 9.05) * step(p.y, 9.05);
  }

  // --- sunlight: closed form, no march ---------------------------------------------
  /** 1 if a ray from ro along rd misses the box (c, h), else 0. */
  float boxClear(vec3 ro, vec3 rd, vec3 c, vec3 h) {
    vec3 m = 1.0 / rd;
    vec3 n = m * (ro - c);
    vec3 k = abs(m) * h;
    vec3 t1 = -n - k, t2 = -n + k;
    float tn = max(max(t1.x, t1.y), t1.z);
    float tf = min(min(t2.x, t2.y), t2.z);
    return (tn > tf || tf < 0.0) ? 1.0 : 0.0;
  }

  /**
   * The space frame's shadow on the plaza (canonical p, sun sd): the glass, and
   * each member where the sun puts it. Points are carried up the sun's ray to
   * the bottom chords' plane, where a bottom node is itself and a top node lies
   * half a bay off and shifted back by the frame's depth along the sun.
   */
  float crownShade(vec3 p, vec3 sd, float top) {
    vec2 s = sd.xz / sd.y;
    vec2 gt = vec2(p.x, mod(p.z, LOOP_Z) - 510.0) + s * (top + CROWN_TOP - p.y);
    if (abs(gt.x) > 6.4 || abs(gt.y) > 14.0) return 1.0;
    float hb = CROWN_BAY * 0.5;
    vec2 gb = gt - s * CROWN_DEPTH;
    vec2 ft = abs(fract(gt / CROWN_BAY) - 0.5) * CROWN_BAY;
    vec2 fb = abs(fract(gb / CROWN_BAY + 0.5) - 0.5) * CROWN_BAY;
    float chords = min(min(ft.x, ft.y), max(min(fb.x, fb.y), max(abs(gb.x) - 4.85, abs(gb.y) - 12.05))) - 0.05;
    vec2 l = gb - clamp(floor(gb / CROWN_BAY + 0.5), vec2(-2.0, -5.0), vec2(2.0, 5.0)) * CROWN_BAY;
    float diag = 1e3;
    for (int i = 0; i < 4; i++) {
      vec2 k = vec2(i < 2 ? hb : -hb, i == 0 || i == 2 ? hb : -hb) - s * CROWN_DEPTH;
      diag = min(diag, length(l - k * clamp(dot(l, k) / dot(k, k), 0.0, 1.0)));
    }
    return mix(0.12, 0.82, smoothstep(-0.015, 0.015, min(chords, diag - 0.035)));
  }

  /** The sun reaching render-space w: the towers and set pieces in its way, the handrails' and the space frame's shadows. */
  float sunlight(vec3 w) {
    if (gSunW.y < 0.02) return 0.0;
    vec3 p = unbend(w);
    vec2 sxz = turnXZ(gSunW.xz, -turnHeading(p.z));
    vec3 sd = normalize(vec3(sxz.x, gSunW.y, sxz.y)) + vec3(1e-5);
    float zl = mod(p.z, LOOP_Z);
    float base = p.z - zl;
    float lit = 1.0;
    vec3 c, h;
    float side = sd.x < 0.0 ? -1.0 : 1.0;
    float k0 = floor(p.z / 36.0);
    float dir = sd.z < 0.0 ? -1.0 : 1.0;
    for (int i = 0; i < 4; i++) {
      if (towerBox(k0 + (float(i) - 1.0) * dir, side, c, h) > 0.5) lit *= boxClear(p, sd, c, h);
    }
    if (zl > 90.0 && zl < 215.0) lit *= boxClear(p, sd, vec3(-19.5, -85.0, base + 151.0), vec3(15.0, 155.0, 47.0));
    if (zl > 240.0 && zl < 300.0) {
      // Inside the station's hall the sun comes in only through the end it faces.
      if (hallCover(p) > 0.0) {
        float te = ((sd.z > 0.0 ? 284.0 : 262.0) - zl) / sd.z;
        vec2 e = vec2(p.x, p.y) + sd.xy * max(te, 0.0);
        lit *= step(abs(e.x), 9.0) * step(e.y, 9.0);
      } else lit *= boxClear(p, sd, vec3(0.0, -82.5, base + 273.0), vec3(22.0, 157.5, 11.0));
    }
    if (zl > 270.0 && zl < 350.0) lit *= boxClear(p, sd, vec3(-22.0, -97.5, base + 311.0), vec3(15.0, 142.5, 29.0))
      * boxClear(p, sd, vec3(22.0, -97.5, base + 311.0), vec3(15.0, 142.5, 29.0));
    if (zl > 405.0 && zl < 495.0) lit *= boxClear(p, sd, vec3(27.0, -90.0, base + 450.0), vec3(20.0, 150.0, 36.0));

    float top = deckTop(p.z);
    if (top < 9000.0 && abs(p.y - top) < 0.25) {
      float hw = deckHalfW(zl);
      vec3 rails = railsAt(zl);
      float off = sd.x / sd.y * rails.z;
      for (int s = 0; s < 2; s++) {
        float sx = s == 0 ? -1.0 : 1.0;
        if ((s == 0 ? rails.x : rails.y) < 0.5) continue;
        float xr = sx * (hw - 0.04);
        float xs = xr - off;
        if (abs(p.x - xs) < 0.035) lit *= 0.15;
        else if ((p.x - xr) * (p.x - xs) < 0.0) lit *= 0.86;
      }
      if (zl > 494.0 && zl < 526.0) lit *= crownShade(p, sd, top);
    }
    return lit;
  }

  // --- light -------------------------------------------------------------------
  float fresnel(float c, float f0) { float m = 1.0 - c; float m2 = m * m; return f0 + (1.0 - f0) * m2 * m2 * m; }

  /** Sky above, the bright cloud sea below (it is most of the bounce light up here). */
  vec3 ambient(vec3 n) {
    vec3 below = mix(gHorizon, vec3(1.0), 0.25) * 0.5 * (1.0 - 0.8 * gNight) + vec3(0.6, 0.3, 0.12) * 0.05 * gNight;
    return mix(below, mix(gHorizon, gZenith, 0.55), n.y * 0.5 + 0.5);
  }

  /** What lights a surface inside the hall: daylight from the open ends, warm lamps under every slab. */
  vec3 hallAmbient(vec3 n, vec3 pc) {
    float zl = mod(pc.z, LOOP_Z);
    float open = max(smoothstep(268.0, 262.0, zl), smoothstep(278.0, 284.0, zl));
    return ambient(n) * mix(0.3, 0.8, open) + vec3(1.0, 0.78, 0.52) * (0.13 + 0.07 * max(-n.y, 0.0));
  }

  vec3 direct(vec3 n, float sun) {
    return gSunCol * 0.1 * max(dot(n, gSun), 0.0) * sun + gBlastCol * 0.1 * max(dot(n, gBlastDir), 0.0);
  }

  /** The sun's glint in a reflection R, and the fireball's. */
  vec3 glint(vec3 R, float sun, float rough) {
    float c = max(dot(R, gSun), 0.0);
    float sharp = smoothstep(0.9994 - rough * 0.02, 0.99995, c);
    return gSunCol * (sharp * 6.0 + 0.4 * pow(c, mix(400.0, 40.0, rough))) * sun
      + gBlastCol * 0.3 * pow(max(dot(R, gBlastDir), 0.0), 60.0);
  }

  /** A canonical direction from a render-space one, at canonical z. */
  vec3 canonDir(vec3 d, float z) {
    vec2 r = turnXZ(d.xz, gCamH - turnHeading(z));
    return vec3(r.x, d.y, r.y);
  }
  vec3 renderDir(vec3 d, float z) {
    vec2 r = turnXZ(d.xz, turnHeading(z) - gCamH);
    return vec3(r.x, d.y, r.y);
  }

  // --- glass -------------------------------------------------------------------
  /** Tilt a normal per shard, so a cracked pane's reflection breaks into facets. */
  vec3 shardNormal(vec3 n, vec4 cr) {
    if (cr.w <= 0.0) return n;
    vec3 t1 = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 t2 = cross(n, t1);
    return normalize(n + (t1 * (fract(cr.z * 7.31) - 0.5) + t2 * (fract(cr.z * 3.17) - 0.5)) * 0.09);
  }

  /** Flat glass: the sky it reflects, the world through it (behind), its cracks (cr). */
  vec3 shadeGlass(vec3 w, vec3 n, vec3 rd, vec3 behind, vec4 cr, float sun) {
    vec3 nn = shardNormal(n, cr);
    float F = fresnel(clamp(dot(nn, -rd), 0.0, 1.0), 0.04);
    vec3 R = reflect(rd, nn);
    vec3 col = mix(behind * vec3(0.90, 0.96, 0.94), sky(R, w.y, 0.0) + glint(R, sun, 0.0), F);
    vec3 lit = ambient(nn) + direct(nn, sun);
    col = mix(col, lit * 0.95 + 0.03, cr.x * 0.85);
    return mix(col, lit * 1.2, cr.y);
  }

  /** Glass in panels (the hall, spokes, spans, canopy, balustrades): a front of cracks spreading out from the runner's path. */
  vec4 panelCracks(vec3 pc, vec3 nc, float px, float kind) {
    vec2 uv = abs(nc.y) > 0.7 ? pc.xz : vec2(pc.x * abs(nc.z) + pc.z * abs(nc.x), pc.y);
    vec2 id = floor(uv / 1.5);
    float h = hash21(id + kind * 5.1);
    float h2 = hash21(id.yx + 3.7);
    if (h > 0.3 + 0.6 * damageAt(pc.z / SPEED)) return vec4(0.0);
    float tc = pc.z / SPEED - 1.0 + abs(pc.x) * 0.25 + max(pc.y - deckTop(pc.z), 0.0) * 0.08 + h2 * 3.0;
    tc = min(tc, BLAST_T + gArrive + h * 0.3);
    vec2 imp = (id + 0.25 + 0.5 * vec2(h2, fract(h * 9.7))) * 1.5;
    return spiderweb(uv - imp, iTime - tc, h2, px, kind > 4.5 ? 1.5 : 0.9);
  }

  /** The hall floor: rainbow caustics from the light through its ribs and dome. */
  vec3 caustics(vec2 q) {
    float a = sin(q.x * 3.1 + gTm * 0.2) + sin(q.y * 2.7 - gTm * 0.15) + sin((q.x + q.y) * 1.9);
    return (0.5 + 0.5 * cos(vec3(0.0, 2.094, 4.188) + a * 2.0)) * smoothstep(1.2, 2.6, a);
  }

  /**
   * What frosted glass lets through along rd: the overcast, and the towers
   * outside as soft dark shapes. A short march of the towers alone, kept as a
   * cone (the soft-shadow trick): the frost scatters what crosses it by about a
   * fifth of a radian, so nothing sharper than that survives, and the snow in
   * the air takes what is left within a few tens of metres.
   */
  vec3 frostBeyond(vec3 w, vec3 rd) {
    vec3 d = toWorld(rd);
    vec3 air = skyBase(normalize(vec3(d.x, max(d.y, 0.0) + 0.04, d.z)));
    vec3 col = mix(air, 0.9 * mix(gHorizon, gZenith, 0.35), smoothstep(0.02, -0.2, d.y));
    vec3 p0 = unbend(w);
    vec3 rc = canonDir(rd, p0.z);
    float t = 0.6, cover = 1.0, tc = 60.0;
    for (int i = 0; i < FROST_STEPS; i++) {
      float dt = mapTowers(p0 + rc * t);
      float k = dt / (0.2 * t);
      if (k < cover) { cover = k; tc = t; }
      if (dt < 0.05) break;
      t += clamp(dt, 1.0, 12.0);
      if (t > 80.0) break;
    }
    float shape = (1.0 - smoothstep(0.0, 1.0, cover)) * exp(-tc * 0.03);
    // the floors, smeared to bands: lit rooms are a warmth, not windows
    float fy = (p0.y + rc.y * tc) / 3.6;
    vec3 tower = gHorizon * 0.32 + vec3(1.0, 0.8, 0.55) * 0.05 * (0.5 + 0.5 * sin(fy * 2.0 * PI)) * step(0.5, hash21(vec2(floor(fy), floor(tc))));
    return mix(col, tower, shape);
  }

  /**
   * The frost gallery's glass. Hoarfrost grows inward from every ring (the
   * cold steel), lies thick where the cold air pools low and feathers into
   * fern at its front; even where it is thinnest the glass is frosted, so
   * the world is only ever blurred shapes. Snow lies on the crown outside and
   * dims the light through it. Light arrives through the glass from outside,
   * so the tube glows with the overcast: bright overhead, the cloud sea's
   * paler bounce below. Crystals glint, flakes slide past outside, and the
   * fractures are white and run through the frost.
   */
  vec3 shadeFrost(vec3 w, vec3 n, vec3 rd, float px) {
    vec3 pc = unbend(w);
    vec2 rc = vec2(pc.x, pc.y - deckTop(pc.z) - 1.25);
    float ang = atan(rc.x, rc.y);                                 // 0 at the crown, +-pi under the deck
    vec2 uv = vec2(ang * 2.6, pc.z);
    vec3 o = renderDir(vec3(normalize(rc), 0.0), pc.z);          // outward
    float dz = abs(fract(uv.y / 3.0 + 0.5) - 0.5) * 3.0;           // to the nearest ring

    // How thick the frost is: from the rings, from below, and in fern at its front.
    float grow = 1.2 * exp(-dz / 0.4) + 0.5 * smoothstep(1.4, 2.8, abs(ang)) + (fbm(uv * 1.3) - 0.5) * 0.7 + 0.12 * gDamage;
    float fa = vnoise(vec2(uv.x * 34.0 + vnoise(uv * 5.0) * 4.0, dz * 6.0));
    float fb = vnoise(vec2((uv.x + dz) * 26.0, (uv.x - dz) * 4.0) + 3.1);
    float fc = vnoise(vec2((uv.x - dz) * 26.0, (uv.x + dz) * 4.0) + 7.7);
    float fern = max(fa, max(fb, fc) * 0.9);
    float frost = smoothstep(0.25, 0.8, grow + (fern - 0.5) * 0.9);
    frost = max(frost, 0.45 + 0.1 * vnoise(uv * 9.0));
    float drift = smoothstep(1.0, 0.65, abs(ang) + (vnoise(vec2(uv.y * 0.8, ang * 3.0)) - 0.5) * 0.4);

    vec3 col;
    if (dot(rd, o) > 0.0) {
      // Inside, looking out: what comes through is the overcast, and what lies on the glass dims it.
      vec3 through = ambient(o) * mix(vec3(1.0), vec3(0.55, 0.6, 0.68), drift);
      vec3 beyond = frostBeyond(w, rd);
      col = mix(beyond, through * 0.92, frost);
      col = mix(col, through * 0.8, drift * 0.85);
      // Flakes sliding over the outside, soft through the frost.
      vec2 fg = uv * 2.2 + vec2(gTm * 0.35, -gTm * 0.6);
      float fh = hash21(floor(fg) + 4.2);
      float flake = step(0.86, fh) * smoothstep(0.22, 0.02, length(fract(fg) - 0.5 - (vec2(fh, fract(fh * 17.0)) - 0.5) * 0.55));
      col *= 1.0 - 0.16 * flake * (1.0 - 0.6 * frost);
      // The crystals' own edges catch the light: the fern reads white at the frost's front.
      col += through * 0.12 * smoothstep(0.45, 0.7, frost) * (1.0 - smoothstep(0.75, 1.0, frost));
    } else {
      // Outside: snow on the crown, frosted glass round the rest.
      vec3 lit = ambient(o) + direct(o, 1.0);
      col = mix(lit * vec3(0.62, 0.66, 0.70), lit * vec3(0.95, 0.97, 1.0), max(drift, frost * 0.35));
    }

    // Crystals catching the light: a point here and there, gone once smaller than a pixel.
    vec2 sg = uv * 130.0;
    float sh = hash21(floor(sg) + 0.7);
    float spark = step(0.996, sh) * smoothstep(0.25, 0.0, length(fract(sg) - 0.5)) * frost * (1.0 - drift);
    spark *= clamp(0.004 / max(px, 1e-4), 0.0, 1.0) * (0.5 + 0.5 * sin(gTm * 2.0 + sh * 80.0 + dot(rd, vec3(30.0, 23.0, 41.0))));
    col += vec3(1.0, 0.98, 0.94) * spark * 0.8;

    // White fracture lines through the frost, crystalline, as the tube flexes.
    vec2 id = floor(vec2(uv.x / 1.6, uv.y / 3.0));
    float h = hash21(id + 2.2);
    vec4 cr = spiderweb((uv - (id + vec2(0.3 + 0.4 * h, 0.5)) * vec2(1.6, 3.0)), iTime - ((id.y + 0.5) * 3.0 / SPEED - 1.2 + h * 3.0), h, px, 1.2);
    vec3 lit = ambient(o) + direct(o, 1.0);
    col = mix(col, lit * 1.2 + 0.05, cr.x * 0.9);
    col = mix(col, lit * 0.95, cr.y * 0.6);
    float F = fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.03);
    return col + ambient(reflect(rd, n)) * F * 0.35;
  }

${facadesGlsl}
  // --- the rest ------------------------------------------------------------------
  /** Steel. rime > 0 on the frost gallery's rings: the cold metal furred white, thickest underneath. */
  vec3 shadeSteel(vec3 w, vec3 n, vec3 rd, float rime) {
    float sun = sunlight(w + n * 0.05);
    vec3 R = reflect(rd, n);
    float F = fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.45);
    vec3 col = vec3(0.22, 0.23, 0.25) * (ambient(n) + direct(n, sun)) * 0.8
      + skyBase(toWorld(R)) * F * 0.3 + glint(R, sun, 0.5) * F * 0.3;
    if (rime > 0.5) {
      vec3 pc = unbend(w);
      float fur = vnoise(vec2(pc.x * 17.0 + pc.y * 11.0, pc.z * 23.0)) * 0.6 + vnoise(vec2(pc.x * 61.0 - pc.y * 47.0, pc.z * 71.0)) * 0.4;
      float a = smoothstep(0.3, 0.7, fur + 0.25 - 0.2 * n.y);
      col = mix(col, vec3(0.86, 0.9, 0.95) * (ambient(n) * 1.1 + direct(n, sun)), a);
    }
    return col;
  }

  /**
   * Concrete. The viaduct (info.x 0): board joints along the girder, a stain
   * of rust and rain below the rails. The station (info.x 1, y its level):
   * terrazzo on top with a yellow edge on the platform, a fascia, and a soffit
   * with a line of lamps under every balcony.
   */
  vec3 shadeConcrete(vec3 w, vec3 n, vec4 info) {
    float sun = sunlight(w + n * 0.05);
    vec3 pc = unbend(w);
    float zl = mod(pc.z, LOOP_Z);
    float grain = 0.85 + 0.3 * vnoise(pc.xz * 3.0 + pc.y * 2.0);
    if (info.x < 0.5) {
      float lift = 1.0 - 0.25 * smoothstep(0.03, 0.0, abs(fract(pc.y / 0.6) - 0.5) * 0.6 - 0.27);
      float joint = 1.0 - 0.3 * smoothstep(0.04, 0.0, abs(fract(zl / 6.0) - 0.5) * 6.0 - 2.96);
      float stain = smoothstep(-6.4, -7.6, pc.y) * (0.6 + 0.4 * vnoise(vec2(zl * 1.7, pc.y * 0.4)));
      vec3 base = mix(vec3(0.44, 0.43, 0.41), vec3(0.30, 0.24, 0.19), stain * 0.5);
      return base * grain * lift * joint * (ambient(n) * 0.8 + direct(n, sun));
    }
    vec3 lightIn = hallAmbient(n, pc) + direct(n, sun);
    if (n.y > 0.5) {
      vec2 tq = pc.xz * 1.6;
      float terr = 0.8 + 0.2 * vnoise(tq * 6.0) + 0.25 * step(0.82, vnoise(tq * 23.0));
      vec3 col = vec3(0.55, 0.53, 0.50) * terr;
      float tile = step(0.97, max(fract(pc.x / 1.2), fract(zl / 1.2)));
      col *= 1.0 - 0.25 * tile;
      if (info.y < 0.5) {
        float ex = abs(pc.x) - 1.6;
        col = mix(col, vec3(0.80, 0.62, 0.10), step(ex, 0.4) * step(0.12, ex));
        col = mix(col, vec3(0.62, 0.62, 0.60), step(ex, 0.12));
      }
      vec3 R = reflect(normalize(w - vec3(0.0, pathY(gZ), gZ)), n);
      return col * lightIn + vec3(1.0, 0.8, 0.55) * 0.05 * smoothstep(0.6, 1.0, R.y);
    }
    if (n.y < -0.5) {
      // the soffit: a lamp line along each balcony, its glow round it
      float lx = abs(abs(pc.x) - (info.y < 0.5 ? 4.6 : 7.6));
      float seg = step(0.12, fract(zl / 2.4));
      vec3 lamp = vec3(1.0, 0.84, 0.62) * 3.2 * step(lx, 0.06) * seg;
      return vec3(0.6, 0.58, 0.55) * grain * lightIn * (1.0 + 0.8 * exp(-lx * 2.0)) + lamp;
    }
    return vec3(0.75, 0.75, 0.74) * lightIn;   // the painted fascia
  }

  /**
   * The train: fluted stainless with a livery stripe, a ribbon of windows onto a
   * lit saloon with a pair of doors each side, a raked cab glazed dark on the end
   * cars, rubber bellows between cars. info.xyz is the car's own frame, w the
   * car (-1 the bellows).
   */
  vec3 shadeTrain(vec3 w, vec3 n, vec3 rd, vec4 info) {
    float sun = sunlight(w + n * 0.05);
    vec3 pc = unbend(w);
    vec3 c = info.xyz;
    vec3 lightIn = mix(ambient(n), hallAmbient(n, pc), hallCover(pc)) + direct(n, sun);
    float cv = clamp(dot(n, -rd), 0.0, 1.0);
    if (info.w < -0.5) {
      float fold = 0.55 + 0.45 * sin(c.z * 55.0);
      return vec3(0.05, 0.05, 0.055) * fold * lightIn;
    }
    float cab = info.w > 3.5 ? c.z : info.w < 0.5 ? -c.z : -9.0;
    float side = step(0.6, abs(n.x));
    float roof = step(0.5, n.y) * (1.0 - side) * step(cab, 3.3);
    float az = abs(c.z);
    // Flutes on the roof and below the windows bend the normal; a cab face is smooth.
    vec3 nn = n;
    if (roof > 0.5) nn = normalize(n + vec3(0.12 * sin(c.x * 52.0), 0.0, 0.0));
    else if (side > 0.5 && c.y < -0.55) nn = normalize(n + vec3(0.0, 0.1 * sin(c.y * 48.0), 0.0));
    vec3 R = reflect(rd, nn);
    float F = fresnel(cv, 0.35);
    vec3 env = sky(R, w.y, 0.0) * mix(1.0, 0.25, hallCover(pc));
    float dirt = 0.75 + 0.25 * vnoise(vec2(c.z * 2.3, c.y * 9.0 + c.x * 3.0));
    vec3 steel = vec3(0.50, 0.52, 0.54) * dirt;
    vec3 col = steel * lightIn * 0.7 + env * F * 0.55 + glint(R, sun, 0.25) * F * 0.4;
    if (side > 0.5) {
      float stripe = step(abs(c.y + 0.75), 0.11);
      col = mix(col, vec3(0.06, 0.32, 0.55) * lightIn * 0.8 + env * 0.08, stripe);
      // two doors each side at a quarter of the car, a ribbon of windows between
      float dz = abs(az - 2.25);
      float door = step(dz, 0.68);
      float doorEdge = (step(abs(dz - 0.68), 0.025) + step(dz, 0.015)) * step(c.y, 0.95);
      float winY = step(abs(c.y - 0.28), 0.42);
      float pane = winY * step(az, 4.0) * (1.0 - door) * step(0.08, fract(az / 1.05 + 0.1));
      float dwin = door * step(abs(c.y - 0.35), 0.45) * step(dz, 0.5);
      float glassM = max(pane, dwin);
      if (glassM > 0.5 && cab < 3.0) {
        // the saloon: a lit ceiling, grab rails, seat backs below the sill
        float on = step(0.25, hash21(vec2(info.w, 3.1)));
        float yy = (c.y - 0.28) / 0.42;
        vec3 inner = vec3(0.95, 0.92, 0.82) * (0.06 + 0.5 * on * smoothstep(0.2, 1.0, yy));
        inner *= 1.0 - 0.6 * step(yy, -0.45) * step(0.5, fract(az / 0.9));
        float Fg = fresnel(cv, 0.05);
        col = mix(inner, env + glint(R, sun, 0.0), Fg) * 0.9;
      }
      col *= 1.0 - 0.7 * doorEdge;
    }
    if (cab > 3.2 && side < 0.5 && roof < 0.5) {
      // the cab: a dark raked windscreen and two lamps under it
      float Fg = fresnel(cv, 0.05);
      vec3 wind = mix(vec3(0.01, 0.012, 0.015), env + glint(R, sun, 0.0), Fg);
      col = mix(col, wind, step(-0.05, c.y) * step(abs(c.x), 1.15));
      float lamp = smoothstep(0.14, 0.08, length(vec2(abs(c.x) - 0.85, c.y + 0.45)));
      col += vec3(1.0, 0.95, 0.85) * 4.0 * lamp;
    }
    if (roof > 0.5) {
      // hatches and the grime of the walkway down the middle
      float hatch = step(abs(abs(c.x) - 0.45), 0.012) * step(az, 0.9) + step(abs(az - 0.9), 0.012) * step(abs(c.x), 0.45);
      col *= (1.0 - 0.5 * hatch) * (1.0 - 0.25 * smoothstep(0.6, 0.0, abs(c.x)) * vnoise(c.xz * 4.0));
    }
    return col;
  }

  // --- through the glass -----------------------------------------------------------
  /** Heavy effects: carry on through a pane and light what is behind it plainly. */
  vec3 throughGlass(vec3 w, vec3 rd, vec3 n) {
    vec3 ro = w + rd * (0.18 / max(abs(dot(rd, n)), 0.15));
    ${march({ map: 'mapAlong', mapArgs: ', rd', t0: '0.0', steps: 'SEETHRU_STEPS', p: 'p', eps: '0.002 + 0.002 * t', relax: '0.85', tMax: 'SEETHRU_DIST', exit: false, indent: 4, hit: `
      // A phone's build lights what it sees through the glass as if it faced
      // the eye: one copy of the city fewer for its compiler to swallow.
      #ifdef LITE
      vec3 nn = -rd;
      #else
      vec3 nn = normalAt(p, t);
      #endif
      vec3 col;
      if (abs(gMat - M_FACADE) < 0.5) col = skyBase(toWorld(reflect(rd, nn))) * 0.35 + vec3(0.03, 0.035, 0.04);
      else if (gMat < 0.5 || abs(gMat - M_FROST) < 0.5) col = mix(sky(rd, p.y, 1.0), skyBase(toWorld(reflect(rd, nn))), 0.2);
      else col = vec3(0.3) * (ambient(nn) + direct(nn, 1.0));
      return mix(col, fogCol(rd), 1.0 - exp(-(t + 0.5) * gHaze));` })}
    return sky(rd, w.y, 1.0);
  }

  /** Light the surface the march stopped at. The scene globals hold its material. */
  vec3 shade(vec3 w, vec3 rd, float t) {
    #ifdef STUB_SHADE
    return vec3(0.5);
    #endif
    float mat = gMat;
    vec4 info = gInfo;
    vec3 bc = gBoxC, bh = gBoxH;
    vec3 n = normalAt(w, t);
    if (!(dot(n, n) > 0.5)) n = -rd;   // a flat field has none: a NaN, which the bloom would spread
    gMat = mat; gInfo = info; gBoxC = bc; gBoxH = bh;
    float px = t / (iResolution.y * 1.25);

    if (abs(mat - M_FACADE) < 0.5) return shadeFacade(w, n, rd, t, px);
    if (abs(mat - M_STEEL) < 0.5) return shadeSteel(w, n, rd, step(5.5, info.x));
    // Frost lets nothing sharp through, so it is not seen through: it blurs what is there (frostBeyond).
    if (abs(mat - M_FROST) < 0.5) return shadeFrost(w, n, rd, px);
    if (abs(mat - M_CONCRETE) < 0.5) return shadeConcrete(w, n, info);
    if (abs(mat - M_TRAIN) < 0.5) return shadeTrain(w, n, rd, info);

    vec3 behind = uHeavy > 0.5 ? throughGlass(w, rd, n) : sky(rd, w.y, 1.0);

    vec3 pc = unbend(w);
    float sun = sunlight(w + n * 0.05);
    vec4 cr = vec4(0.0);
    if (info.x > 0.5 && info.x < 1.5) {
      if (info.w > 0.0) {
        cr = vec4(0.6, 0.0, fract(info.y * 0.37 + info.z * 0.61), 1.0);   // falling: wholly crazed
      } else {
        float ix = info.y, iz = info.z;
        vec4 fate = deckPane(ix, iz, (iz + 0.5) * PANE_L);
        cr = spiderweb(vec2(pc.x - ix * PANE_W, pc.z - (iz + 0.5) * PANE_L) - fate.zw, iTime - fate.x, hash21(vec2(ix, iz) + 0.37), px, 0.95);
        cr.x = max(cr.x, runningCrack(pc, px));
      }
    } else if (info.x > 1.5) {
      cr = panelCracks(pc, canonDir(n, pc.z), px, info.x);
      cr.x *= 0.6;
      if (info.x > 4.5) cr = max(cr, vec4(0.5, 0.0, 0.5, 1.0));
    }
    vec3 col = shadeGlass(w, n, rd, behind, cr, sun);
    if (info.x > 3.5 && info.x < 4.5) col += caustics(pc.xz) * gSunCol * 0.012 * sun;
    return col;
  }
`
