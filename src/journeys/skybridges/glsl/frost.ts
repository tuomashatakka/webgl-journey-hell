import { FERN_ROW } from '𐕣/glsl/fern'
// 7, the frost gallery: a glazed tube round the deck in a snowstorm. The
// geometry (tubeGlsl) goes with the structures and the shading (frostGlsl) with
// the materials. The glass is panes, 3 m by a tenth of the round, between steel
// hoops and glazing bars, and everything about the frost follows from that:
// steel is what is cold, so the ice grows out of every pane's edges.
//
// cInfo.x on steel is 6 on the tube's own, which carries rime (y how much: the
// handrails less than the hoops); on frost it is 0 on a pane and 1 on an icicle.

export const tubeGlsl = /* glsl */`
  #if !defined(LITE) && !defined(NO_BLAST)
  #define FROST_FULL                         // the light builds: no icicles, half the ferns
  #endif
  #define TUBE_R 2.6                         // the glass
  #define TUBE_Y 1.25                        // the axis, over the deck
  #define TUBE_BAY 3.0                       // hoop to hoop
  #define TUBE_ARC 0.62831853                // glazing bar to glazing bar: ten round, one pane square on the crown

  /** The icicles under a hoop: q from the tube's axis and the hoop's plane, hoop its number. */
  float icicles(vec3 q, float hoop) {
    const float W = 0.13;
    float d = 0.25;                                          // to the next pair over, at the least
    float u = q.x / W;
    for (int i = 0; i < 2; i++) {
      float k = floor(u) + (i == 0 ? 0.0 : fract(u) < 0.5 ? -1.0 : 1.0);
      float h = hash21(vec2(k + 0.5, hoop * 0.37));
      float cx = (k + 0.5 + (fract(h * 7.3) - 0.5) * 0.5) * W;
      // they come in clumps, where the drip has found its way, and none on the steep of the hoop
      float len = 0.03 + 0.42 * h * h * smoothstep(0.35, 0.8, vnoise(vec2(cx * 1.7, hoop * 3.1)));
      len *= 1.0 - smoothstep(1.3, 1.9, abs(cx));
      if (len < 0.015) continue;
      float up = q.y - sqrt(6.2 - cx * cx) + len;             // from the tip
      float rad = 0.003 + 0.018 * clamp(up / len, 0.0, 1.0);
      d = min(d, length(vec3(q.x - cx, min(up, 0.0), q.z - (fract(h * 13.7) - 0.5) * 0.05)) - rad);
    }
    d = max(d, length(q.xy) - 2.52);                          // rooted in the hoop, not through it
    return d * 0.9;
  }

  float mapTube(vec3 p) {
    float zl = mod(p.z, LOOP_Z);
    float bz = max(356.0 - zl, zl - 424.0);
    if (bz > 0.0) return bz + 6.0;
    float y = p.y - deckTop(p.z);
    vec2 c = vec2(p.x, y - TUBE_Y);
    float r = length(c);
    float ends = max(363.0 - zl, zl - 417.0);
    if (r > 3.1) return max(r - 2.75, ends);

    float hoop = floor(zl / TUBE_BAY + 0.5);
    float hz = zl - hoop * TUBE_BAY;
    cMat = M_STEEL; cInfo = vec4(6.0, 0.35, 0.0, 0.0);

    // Inside: a handrail each side, carrying the balustrades' line on through.
    float ax = abs(p.x) - 1.56;
    float pz = (fract(zl / PANE_L + 0.5) - 0.5) * PANE_L;
    float d = min(length(vec2(ax, y - 1.1)) - 0.028, length(vec2(ax, y - 0.58)) - 0.014);
    d = min(d, sdBox(vec3(ax, y - 0.55, pz), vec3(0.012, 0.55, 0.022)));
    d = max(d, max(360.0 - zl, zl - 420.0));
    if (r < 2.1) d = min(d, max(2.46 - r, ends));              // a bound: nothing of the wall comes further in
    else {
      // the hoops, the glazing bars between them, and the deck's arms out to the hoops
      float da = (fract(atan(c.x, c.y) / TUBE_ARC) - 0.5) * TUBE_ARC;
      vec2 h = abs(vec2(r - 2.57, hz)) - vec2(0.075, 0.035);
      vec2 b = abs(vec2(r * sin(da), r * cos(da) - 2.57)) - vec2(0.022, 0.05);
      float steel = min(length(max(h, 0.0)) + min(max(h.x, h.y), 0.0), length(max(b, 0.0)) + min(max(b.x, b.y), 0.0)) - 0.01;
      steel = max(steel, ends - 0.045);
      if (steel < d) { d = steel; cInfo.y = 1.0; }
      float shell = max(abs(r - TUBE_R) - 0.015, ends);
      if (shell < d) { d = shell; cMat = M_FROST; cInfo = vec4(0.0); }
    }
    float arm = max(sdBox(vec3(abs(p.x) - 1.86, y + 0.25, hz), vec3(0.3, 0.06, 0.045)), ends - 0.05);
    if (arm < d) { d = arm; cMat = M_STEEL; cInfo = vec4(6.0, 1.0, 0.0, 0.0); }
    #ifdef FROST_FULL
    float near = max(length(max(vec3(2.0 - r, abs(hz) - 0.05, 0.9 - c.y), 0.0)), ends);
    if (near > 0.2) d = min(d, near);
    else {
      float ice = max(icicles(vec3(c, hz), hoop), ends - 0.1);
      if (ice < d) { d = ice; cMat = M_FROST; cInfo = vec4(1.0, 0.0, 0.0, 0.0); }
    }
    #endif
    return d;
  }
`

export const frostGlsl = /* glsl */`
  #ifdef FROST_FULL
  #define FROST_STEPS 10
  #define FROST_ROWS 4
  #else
  #define FROST_STEPS 6
  #define FROST_ROWS 2
  #endif
  ${FERN_ROW}
  /**
   * Ice on a pane: l from its centre and h its half size (metres), grow how far
   * it has come (it lengthens the ferns; their roots stay put). A row of ferns from the nearest edge each way, large ones and
   * then small ones over their roots, on a rime that is a crust where the glass
   * meets the steel and thins out under them. x is how much, yz the slope of
   * its relief along l.
   */
  vec3 paneFrost(vec2 l, vec2 h, float seed, float grow, float px) {
    vec2 e = h - abs(l);
    vec2 s = vec2(l.x < 0.0 ? -1.0 : 1.0, l.y < 0.0 ? -1.0 : 1.0);
    vec2 bend = vec2(vnoise(l * 3.1 + seed), vnoise(l * 3.1 - seed)) - 0.5;
    vec3 ice = vec3(0.0);
    for (int i = 0; i < FROST_ROWS; i++) {
      bool across = i == 0 || i == 2;
      float cell = i < 2 ? 0.21 : 0.075;
      vec2 q = (across ? vec2(l.y, e.x / grow) : vec2(l.x, e.y / grow)) + bend * cell * (across ? vec2(1.5, 0.9) : vec2(1.5, -0.9));
      vec3 f = fernRow(q, cell, seed + float(i) * 3.7 + (across ? s.x : s.y) * 1.3, px);
      f.yz = across ? vec2(-s.x * f.z, f.y) : vec2(f.y, -s.y * f.z);
      if (f.x > ice.x) ice = f;
    }
    float edge = min(e.x, e.y) / grow + bend.x * 0.09 + (vnoise(l * 41.0 + seed) - 0.5) * 0.035;
    float crust = 1.0 - smoothstep(0.015, 0.07, edge);
    float under = 0.5 * exp(-max(edge, 0.0) / 0.13);
    return vec3(max(max(ice.x, crust * 0.95), under + 0.4 * ice.x), ice.yz * (1.0 - crust));
  }

  /**
   * What frosted glass lets through along rd: the storm, and the towers
   * outside as soft dark shapes. A short march of the towers alone, kept as a
   * cone (the soft-shadow trick): the frost scatters what crosses it by about a
   * fifth of a radian, so nothing sharper than that survives, and the snow in
   * the air takes what is left within a few tens of metres.
   */
  vec3 frostBeyond(vec3 w, vec3 rd) {
    vec3 d = toWorld(rd);
    vec3 air = mix(gHorizon, gZenith, smoothstep(-0.1, 0.5, d.y)) * vec3(0.24, 0.30, 0.38);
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
    float shape = (1.0 - smoothstep(0.0, 1.0, cover)) * exp(-tc * 0.022);
    // the floors, smeared to bands: lit rooms are a warmth, not windows
    float fy = (p0.y + rc.y * tc) / 3.6;
    vec3 tower = gHorizon * vec3(0.10, 0.12, 0.15) + vec3(1.0, 0.72, 0.42) * 0.06 * (0.5 + 0.5 * sin(fy * 2.0 * PI)) * step(0.5, hash21(vec2(floor(fy), floor(tc * 0.2))));
    return mix(air, tower, shape);
  }

  /** The day outside the glass, on its outward normal o: the overcast, and the sun a pale smear in the snow. */
  vec3 frostDay(vec3 o, vec3 rd) {
    float s = max(dot(o, gSun), 0.0), v = max(dot(rd, gSun), 0.0);
    return ambient(o) + gSunCol * vec3(1.1, 0.98, 0.84) * (0.30 * s * s + 0.28 * v * v * v * v);
  }

  /** Rime on steel, amount 0 to 1: the cold metal furred white in patches, thickest where it faces down. */
  vec3 rimed(vec3 col, vec3 w, vec3 n, float sun, float amount) {
    vec3 pc = unbend(w);
    // Noise in two planes, so it wraps a bar whichever way the bar runs.
    float fur = (vnoise(pc.xz * 2.7) + vnoise(pc.yz * 2.7 + 5.3)) * 0.40 + vnoise(pc.xz * 17.0 + pc.y * 13.0) * 0.11 + vnoise(pc.yz * 43.0 + 9.1) * 0.09;
    float a = smoothstep(0.34, 0.62, fur + 0.10 * (amount - 0.5) - 0.12 * n.y) * (0.55 + 0.4 * amount);
    vec3 lit = ambient(n) * (0.35 + 0.35 * abs(n.y) + 0.7 * fur) + direct(n, sun);
    return mix(col * 0.7, vec3(0.86, 0.92, 1.0) * lit, a);
  }

  /**
   * The deck inside the tube: the cold frame has grown its own ferns over each
   * pane (info: across, along), less of them where the run goes. The cracks,
   * cr, are newer than the ice and cut through it.
   */
  vec3 frostedDeck(vec3 col, vec3 pc, vec3 n, vec4 info, vec4 cr, float px) {
    float on = win(mod(pc.z, LOOP_Z), 357.0, 364.0, 416.0, 423.0);
    if (on < 0.01 || info.w > 0.0) return col;
    vec2 l = vec2(pc.x - info.y * PANE_W, pc.z - (info.z + 0.5) * PANE_L);
    float seed = hash21(vec2(info.y + 3.5, mod(info.z, 97.0))) * 19.0;
    float walked = 1.0 - smoothstep(0.15, 0.75, abs(pc.x));
    vec3 ice = paneFrost(l, vec2(PANE_W, PANE_L) * 0.5 - 0.03, seed, 0.95 - 0.35 * walked, px);
    float film = (0.12 + 0.3 * vnoise(l * 3.1 + seed) + 0.1 * vnoise(l * 27.0)) * (1.0 - 0.6 * walked);
    vec3 lit = (ambient(n) * 0.95 + direct(n, 1.0)) * vec3(0.90, 0.96, 1.04) * (1.0 + 0.5 * dot(ice.yz, vec2(0.4, 0.8)));
    return mix(col, lit, on * max(ice.x * 0.92, film) * (1.0 - 0.8 * cr.x));
  }

  /**
   * The gallery's glass. Light comes in from outside, so a pane is a lamp with
   * things in front of it: ferns that glow where they are thick and show the
   * dark of the storm between them, a film of ice over the rest (nothing sharp
   * is ever seen through it), and the snow that has caught on the bars outside,
   * a blue wedge that lets the day through only at its thin edge. An icicle
   * (info.x 1) is a lens of the same day.
   */
  vec3 shadeFrost(vec3 w, vec3 n, vec3 rd, float px, vec4 info) {
    vec3 pc = unbend(w);
    vec2 rc = vec2(pc.x, pc.y - deckTop(pc.z) - TUBE_Y);
    vec3 o = renderDir(vec3(normalize(rc), 0.0), pc.z);          // outward
    vec3 day = frostDay(o, rd);
    float F = fresnel(clamp(dot(n, -rd), 0.0, 1.0), 0.04);
    if (info.x > 0.5) return mix(frostDay(refract(rd, n, 0.76), rd) * vec3(0.62, 0.72, 0.80), ambient(reflect(rd, n)) * 1.5, F) + glint(reflect(rd, n), 1.0, 0.4) * 0.4;

    // The pane: l from its centre (along the arc, along the tube).
    float ang = atan(rc.x, rc.y);                                 // 0 at the crown, +-pi under the deck
    vec2 id = vec2(floor(ang / TUBE_ARC + 0.5), floor(mod(pc.z, LOOP_Z) / TUBE_BAY));
    vec2 h = vec2(TUBE_ARC * TUBE_R, TUBE_BAY) * 0.5;
    vec2 l = vec2((ang - id.x * TUBE_ARC) * TUBE_R, mod(pc.z, TUBE_BAY) - h.y);
    if (id.x < -4.5) id.x = 5.0;                                   // the pane under the deck is one, not two halves
    float seed = hash21(id + 2.2) * 19.0;
    float pg = px / max(abs(dot(n, rd)), 0.12);                   // the footprint along the glass

    // Cold air pools: more of it lower down, and more as the run goes on.
    float grow = 0.8 + 0.3 * smoothstep(0.8, 2.4, abs(ang)) + 0.25 * gDamage;
    vec3 ice = paneFrost(l, h - vec2(0.02, 0.03), seed, grow, pg);
    float film = 0.16 + 0.30 * vnoise(l * 2.3 + seed) + 0.12 * vnoise(l * 23.0 + seed);

    // Snow outside: all over the crown, a wedge on the bar below each pane down to the horizontal.
    float low = h.x - (ang < 0.0 ? -l.x : l.x);                    // up the glass from the pane's lower bar
    float ragged = (vnoise(vec2(l.y * 1.9 + seed, id.x)) - 0.5) * 0.7 + (vnoise(vec2(l.y * 13.0, low * 9.0) + seed) - 0.5) * 0.16 + (vnoise(vec2(l.y, low) * 57.0) - 0.5) * 0.05;
    float lies = abs(id.x) < 0.5 ? 3.0 : abs(id.x) < 1.5 ? 1.05 : abs(id.x) < 2.5 ? 0.42 : 0.0;
    float deep = lies * (1.0 + ragged) - low;
    float snow = lies > 0.0 ? smoothstep(-0.006, 0.014, deep) : 0.0;

    vec3 lit = day * 1.25;
    vec3 col;
    if (length(rc) < TUBE_R) {   // the glass's inner face (by where it is: the bend shears o, far off)
      vec3 beyond = frostBeyond(w, rd);
      // Snow swept past outside, soft: a dimming of what comes through.
      vec2 fg = vec2(l.x, pc.z) * 1.7 + vec2(gTm * 0.5, -gTm * 1.3);
      beyond *= 0.86 + 0.28 * vnoise(fg) * (0.5 + vnoise(fg * 2.7));
      beyond = mix(beyond, lit * mix(vec3(0.17, 0.23, 0.33), vec3(0.72, 0.82, 0.92), exp(-max(deep, 0.0) * 5.0)) * (0.92 + 0.16 * vnoise(l * 31.0)), snow);
      col = mix(beyond, day * vec3(0.78, 0.86, 0.96), film * (1.0 - 0.55 * snow));
      // The ferns: lit from behind, their slopes towards the light bright and the others dark.
      vec3 up = renderDir(vec3(normalize(vec2(rc.y, -rc.x)), 0.0), pc.z);
      vec2 towards = vec2(dot(up, vec3(0.0, 0.7, 0.0) + gSun * 0.5), renderDir(vec3(0.0, 0.0, 1.0), pc.z).x * gSun.x + 0.3);
      float relief = dot(ice.yz, towards);
      col = mix(col, lit * vec3(0.93, 0.98, 1.04) * (1.0 + 0.55 * relief) * mix(1.0, 0.55, snow), clamp(ice.x * 1.05, 0.0, 0.96));
      // The bars and hoops stand in front of their own light.
      vec2 e = h - abs(l);
      col *= 0.72 + 0.28 * smoothstep(0.0, 0.22, min(e.x, e.y));
    } else {
      // Outside: snow on the crown, frosted glass round the rest.
      vec3 out3 = ambient(o) + direct(o, 1.0);
      col = mix(out3 * vec3(0.50, 0.55, 0.60), out3 * vec3(0.95, 0.97, 1.0), max(snow, max(ice.x, film) * 0.6));
    }

    // Crystals catching the light: a point here and there, gone once smaller than a pixel.
    vec2 sg = l * 130.0;
    float sh = hash21(floor(sg) + seed);
    float spark = step(0.994, sh) * smoothstep(0.3, 0.0, length(fract(sg) - 0.5)) * ice.x * (1.0 - snow);
    spark *= clamp(0.004 / max(px, 1e-4), 0.0, 1.0) * (0.5 + 0.5 * sin(gTm * 2.0 + sh * 80.0 + dot(rd, vec3(30.0, 23.0, 41.0))));
    col += vec3(1.0, 0.98, 0.94) * spark;

    // White fracture lines through the frost, crystalline, as the tube flexes.
    float hs = fract(seed * 1.37);
    float zMid = pc.z - l.y;
    vec4 cr = hs < 0.35 + 0.5 * gDamage ? spiderweb(l - (vec2(hs, fract(hs * 7.9)) - 0.5) * h, iTime - (zMid / SPEED - 1.2 + hs * 3.0), hs, pg, 1.2) : vec4(0.0);
    col = mix(col, lit * 1.35 + 0.05, cr.x * 0.9);
    col = mix(col, lit, cr.y * 0.6);
    return col + ambient(reflect(rd, n)) * F * 0.35;
  }
`
