// The long run's windows: steel sashes high in both walls, onto the bays next
// door. The bay to the right has its floodlights on and nobody in it, and its
// light comes through in shafts that lie across the hall; the one to the left
// is dark. Everything in the air and on the floor asks the same mask (bayMask,
// bayBack), so a shaft lands where its pool is.
//
// Two chunks, because the field needs the openings before the halls are built
// and the light needs the surfaces' helpers.

export const bayOpeningsGlsl = /* glsl */`
  // ========================= THE WINDOWS ===================================
  // One window in each of the long run's first three bays, on the bay's centre
  // (9, 18 and 27 m in, under the roof trusses): two lights either side of a
  // pier, between the stanchions, from BAY_BOT to BAY_TOP under the ceiling.
  const float BAY_TOP = 2.5;
  const float BAY_BOT = 7.5;
  const float BAY_IN = 0.55;    // the pier's half width
  const float BAY_OUT = 3.35;   // the outer jamb, off the bay's centre
  const float BAY_DEEP = 0.30;  // the reveal
  const float BAY_Z0 = 72.0;    // where the hall starts in the lap

  /** Distance along the hall from the nearest bay's centre; only the first three have a window. */
  float bayAlong(float zc) {
    float local = zc - BAY_Z0;
    return local - 9.0 * clamp(floor(local / 9.0 + 0.5), 1.0, 3.0);
  }

  /** The hall's wall with the reveals cut into it: positive inside, a lower bound. */
  float bayWall(float wall, float y, float zc, float H) {
    if (wall > 0.6) return wall;
    float along = (BAY_OUT - BAY_IN) * 0.5 - abs(abs(bayAlong(zc)) - (BAY_OUT + BAY_IN) * 0.5);
    float up = (BAY_BOT - BAY_TOP) * 0.5 - abs(y - H + (BAY_BOT + BAY_TOP) * 0.5);
    return max(wall, min(wall + BAY_DEEP, min(along, up)));
  }

`

export const bayLightGlsl = /* glsl */`
  // ======================= LIGHT THROUGH THE WINDOWS =======================
  // The floodlights are far off and high, so their light is taken as parallel:
  // for every metre out of the wall it has come down BAY_FALL and back toward
  // the walker BAY_SLANT. That makes a shaft a sheared box, and the length of a
  // ray inside one a closed form.
  const float BAY_FALL = 1.06;
  const float BAY_SLANT = 0.34;
  const float BAY_AIR = 0.0085;  // in-scatter per metre of shaft
  float lineCov(float x, float per, float w, float fw);

  /** The floodlights' radiance: they strike bay by bay, further ahead than the hall's own lamps. */
  vec3 bayRadiance(float worldZ) {
    return lampRadiance(2.0) * smoothstep(0.15, 0.75, deployAt(cycd(worldZ - walkZ()) - 14.0));
  }

  /** How much of a point (y, zc) in the wall's plane is window, softened over b. */
  float bayMask(float y, float zc, float H, float b) {
    float a = abs(bayAlong(zc));
    float along = smoothstep(BAY_IN - b, BAY_IN + b, a) * (1.0 - smoothstep(BAY_OUT - b, BAY_OUT + b, a));
    float up = smoothstep(H - BAY_BOT - b, H - BAY_BOT + b, y) * (1.0 - smoothstep(H - BAY_TOP - b, H - BAY_TOP + b, y));
    return along * up;
  }

  /** What the windows throw on a surface: pools across the floor, blurring with the distance they have come. */
  vec3 bayLight(vec3 p, Surface s, vec3 V, float zc, float W, float H) {
    float u = W - p.x;
    float y0 = p.y + BAY_FALL * u;
    float z0 = zc + BAY_SLANT * u;
    float m = bayMask(y0, z0, H, 0.03 + 0.022 * u) * step(0.02, u);
    if (m < 0.002) return vec3(0.0);
    // The glazing bars, which the distance has all but dissolved.
    float bars = lineCov(bayAlong(z0) - BAY_IN, 0.70, 0.07, 0.03 * u) + lineCov(y0 - H + BAY_TOP, 0.625, 0.07, 0.03 * u);
    vec3 l = normalize(vec3(1.0, BAY_FALL, BAY_SLANT));
    return shadeBrdf(s, V, l) * bayRadiance(p.z + BAY_SLANT * u) * m * (1.0 - bars * 0.6) * 0.80 * PI;
  }

  /** Clip [t.x, t.y] to where a + b t lies within h of c. */
  vec2 bayClip(vec2 t, float a, float b, float c, float h) {
    float ib = 1.0 / (abs(b) < 1e-5 ? 1e-5 : b);
    float m = (c - a) * ib, w = h * abs(ib);
    return vec2(max(t.x, m - w), min(t.y, m + w));
  }

  /** The shafts in the air along the ray, in a long run that starts at world z0: six sheared boxes. */
  vec3 bayShafts(vec3 ro, vec3 rd, float tmax, float z0) {
    vec2 pr = secProfile(2.0) * (1.0 - decay() * 0.18);
    float u = pr.x - ro.x;
    float ya = ro.y + BAY_FALL * u, yb = rd.y - BAY_FALL * rd.x;
    float za = ro.z + BAY_SLANT * u, zb = rd.z - BAY_SLANT * rd.x;
    vec2 tall = bayClip(vec2(0.0, tmax), ya, yb, pr.y - (BAY_BOT + BAY_TOP) * 0.5, (BAY_BOT - BAY_TOP) * 0.5);
    if (tall.y <= tall.x) return vec3(0.0);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float bay = floor(float(i) * 0.5) + 1.0;
      float side = mod(float(i), 2.0) * 2.0 - 1.0;
      float c = z0 + bay * 9.0;
      vec2 t = bayClip(tall, za, zb, c + side * (BAY_OUT + BAY_IN) * 0.5, (BAY_OUT - BAY_IN) * 0.5);
      if (t.y <= t.x) continue;
      // Dust drifting through it, and the haze between it and the eye.
      float tm = (t.x + t.y) * 0.5;
      vec3 q = ro + rd * tm;
      float dust = 0.70 + 0.60 * vnoise(vec2(q.x * 0.5 + q.z * 0.4 - iTime * 0.10, q.y * 0.6 + iTime * 0.05 + float(i) * 7.0));
      acc += bayRadiance(c) * (t.y - t.x) * dust * exp(-tm * 0.030);
    }
    return acc * BAY_AIR;
  }

  /**
   * The sash itself, over the wall's own shading: wired glass in steel bars. On
   * the lit side the glass glows, brightest about the floodlights behind it,
   * under years of dirt, with a pane out here and there. On the dark side it is
   * black, and carries the lit windows' reflection.
   */
  vec3 baySash(vec3 col, vec3 p, vec3 rd, float zc, float W, float H, float fw) {
    float a = bayAlong(zc);
    vec2 g = vec2(abs(a) - BAY_IN, p.y - H + BAY_BOT);
    float bars = max(lineCov(g.x, 0.70, 0.045, fw), lineCov(g.y, 0.625, 0.045, fw));
    // The frame round each light and the transom an opening section hangs from.
    float rim = min(min(g.x, BAY_OUT - BAY_IN - g.x), min(g.y, BAY_BOT - BAY_TOP - g.y));
    rim = min(rim, abs(g.y - 3.125) - 0.01);
    bars = max(bars, 1.0 - smoothstep(0.06, 0.06 + fw, rim));
    vec2 id = floor(vec2(g.x / 0.70, g.y / 0.625)) + vec2(floor(zc / 4.5) * 5.0, p.x > 0.0 ? 0.0 : 31.0);
    float h = hash21(id);
    float dirt = 0.45 + 0.55 * vnoise(vec2(zc * 1.9, p.y * 0.8)) - 0.25 * smoothstep(0.55, 0.9, vnoise(vec2(zc * 6.0, p.y * 0.5)));
    vec3 glass;
    if (p.x > 0.0) {
      // Two floodlights to a window, hung well back: they slide behind the bars as you pass.
      vec2 f = vec2(p.y + rd.y / max(rd.x, 0.15) * 3.0 - H + 3.6, abs(a + rd.z / max(rd.x, 0.15) * 3.0) - 1.9);
      float lamp = exp(-dot(f, f) * 0.35);
      float pane = h > 0.93 ? 0.10 : 0.60 + 0.55 * fract(h * 17.0);
      glass = bayRadiance(p.z) * (0.16 + 0.75 * lamp) * pane * dirt;
    } else {
      // The lit wall, seen in the glass: the mirrored ray back across the hall.
      float t = 2.0 * W / max(-rd.x, 0.05);
      vec2 r = vec2(p.y + rd.y * t, zc + rd.z * t) + (h - 0.5) * 0.5;
      glass = vec3(0.002, 0.0025, 0.004) + bayRadiance(p.z) * bayMask(r.x, r.y, H, 0.4) * 0.05 * dirt;
      if (h > 0.90) glass = vec3(0.0004);
    }
    return mix(glass, col * 0.35, bars);
  }

  /**
   * The long run's floor: a slab in 4.5 m pours with sawn joints, and a pair of
   * rails let into it down the left, where the bogies came through under the hooks.
   */
  void baySlab(inout Surface s, vec3 p, float zc, float fw) {
    float tint = hash21(floor(vec2(zc / 4.5, p.x / 3.75 + 0.5)));
    s.albedo *= (0.62 + 0.30 * tint) * (1.0 - 0.6 * min(lineCov(zc, 4.5, 0.02, fw) + lineCov(p.x - 1.875, 3.75, 0.02, fw), 1.0));
    s.rough *= 0.72;
    float g = abs(abs(p.x + 3.6) - 0.72);
    float way = 1.0 - smoothstep(0.085, 0.085 + fw, g);
    float head = 1.0 - smoothstep(0.035, 0.035 + fw, g);
    float worn = 0.7 + 0.3 * vnoise(vec2(zc * 0.8, p.x));
    s.albedo = mix(s.albedo, mix(vec3(0.010), vec3(0.42, 0.41, 0.40) * worn, head), way);
    s.metal = mix(s.metal, head, way);
    s.rough = mix(s.rough, mix(0.9, 0.28, head), way);
  }

`
