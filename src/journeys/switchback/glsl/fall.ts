/** The shaft's geometry: read by the rooms' air and props, so it comes before them. */
export const fallFrameGlsl = `  // ---- the fall: a lined shaft, split down its length ----------------------
  //
  // A shaft sunk by the same railway: a round bore lined in cast segments,
  // steel rings holding it open. It has split twice from top to bottom, the
  // lining has gone where the splits run, and what light there is comes through
  // them. Everything is measured in one frame that is still in the world: how
  // far off the axis, how far round from the first split, how far down.

  const float FALL_SEG   = 20.0;   // segments round the lining
  const float FALL_CAST  = 4.0;    // and how tall one is: divides PHASE_WRAP
  const float FALL_RING  = 16.0;   // the rings' pitch: divides it too
  const float FALL_DEEP  = 3.4;    // how far a split goes into the rock
  const float FALL_SKIN  = 4.4;    // the masonry round it, past the splits' ends
  const float FALL_CREST = 4.0;    // the furthest anything stands off the wall
  const float FALL_DROP  = 22.0;   // a piece of wall to this much of the fall
  const float FALL_TURN  = 6.2831853 / 2560.0;   // one turn a PHASE_WRAP

  /**
   * The corkscrew, at one rate for the depth ridden and the depth ahead (the
   * simulation's twist is 0.0055 a metre), so the wall stands still and the
   * cart goes past it. The rotation is an isometry; the snake after it is a
   * shear whose slope is held under 0.05.
   */
  float fallTwist(float z) { return uFall.z + z * 0.0055; }

  vec3 fallWarp(vec3 q) {
    float a = fallTwist(q.z);
    float c = cos(a), sn = sin(a);
    q.xy = vec2(c * q.x - sn * q.y, sn * q.x + c * q.y);
    q.x += sin(a * 4.0) * 2.2 * uFall.x;
    return q;
  }

  /** The same turn for a direction, which has no snake in it. */
  vec3 fallWarpDir(vec3 v, float z) {
    float a = fallTwist(z);
    float c = cos(a), sn = sin(a);
    return vec3(c * v.x - sn * v.y, sn * v.x + c * v.y, v.z);
  }

  /**
   * How much of a pattern along the fall the speed has taken: 0 still there,
   * 1 smeared out. A pitch that goes past in two frames stands still or runs
   * backwards, so each is gone before the cart is fast enough for that, and
   * what runs down the shaft (the staves, the splits) is what is left.
   */
  float fallSmear(float pitch) { return smoothstep(12.0, 27.0, uCart.y / pitch); }

  /** The bearing the first split is on at a depth. Whole turns in PHASE_WRAP. */
  float fallSplit(float zp) { return 0.42 * sin(zp * FALL_TURN * 8.0) + 0.2 * sin(zp * FALL_TURN * 13.0 + 1.3); }

  /** ...and how far round from it the second is. */
  float fallOther(float zp) { return 2.45 + 0.30 * sin(zp * FALL_TURN * 10.0 + 2.1); }

  /** Half the width of each split at a depth: metres here, a hand's width there. */
  vec2 fallGape(float zp) {
    vec2 s = 0.5 + 0.5 * sin(zp * FALL_TURN * vec2(21.0, 26.0) + vec2(0.4, 2.7));
    return (0.16 + 1.25 * s * s) * uFall.w;
  }

  /**
   * Warped point to (off the axis, round from the first split, down). The
   * angle is 0..2 pi with its seam in the split, where there is no wall for it
   * to show on.
   */
  vec3 fallPolar(vec3 w) {
    float zp = phaseAt(w.z);
    return vec3(length(w.xy), mod(atan(w.y, w.x) - fallSplit(zp), 6.2831853), zp);
  }

  /** How far round from each split a bearing is, signed. */
  vec2 fallBearing(vec3 s) {
    return vec2(s.y > PI ? s.y - 2.0 * PI : s.y, s.y - fallOther(s.z));
  }

  /**
   * How far one segment is set back into the wall: the pan every casting has
   * between its flanges, or the hole where the casting was. They have gone
   * where the splits run and here and there besides.
   */
  float fallPan(vec3 s) {
    vec2 id  = floor(vec2(s.y * FALL_SEG / 6.2831853, s.z / FALL_CAST));
    float at = (id.x + 0.5) * 6.2831853 / FALL_SEG;
    vec2 b   = abs(fallBearing(vec3(s.x, at, s.z)));
    float out1 = step(hash21(id + 3.7), 0.05 + 0.40 * smoothstep(0.75, 0.2, min(b.x, b.y)));
    return mix(0.20, 1.5, out1 * (1.0 - fallSmear(FALL_CAST * 2.0)));
  }

  /** The air of the shaft: the bore, the segments' pans, and the two splits. */
  float fallBore(vec3 w, float bore) {
    // Everything past the bore only adds air to it, so well inside it the bore
    // on its own is a bound, and no angle is taken for it.
    float rad = length(w.xy);
    if (rad < bore - 1.5) return rad - bore;

    vec3  s   = fallPolar(w);
    float pan = fallPan(s);
    float la  = latt(s.y, 6.2831853 / FALL_SEG) * rad;
    float hz  = mix(FALL_CAST * 0.5 - 0.16, FALL_CAST, fallSmear(FALL_CAST));
    float air = min(rad - bore, sdBox(vec3(la, latt(s.z, FALL_CAST), rad - bore),
                                      vec3(PI * bore / FALL_SEG - 0.17, hz, pan)));

    // The splits: a wedge into the rock, torn along both lips.
    vec2  b    = fallBearing(s);
    float side = step(PI * 0.4, s.y) * step(s.y, PI * 1.35);
    float at   = mix(b.x, b.y, side);
    vec2  gape = fallGape(s.z);
    float torn = (vnoise(vec2(s.z * 0.45, sign(at) * 3.0 + side * 9.0)) - 0.5) * 0.9 * (1.0 - fallSmear(FALL_CAST));
    float wide = mix(gape.x, gape.y, side) * (1.0 + torn) * mix(1.0, 0.35, clamp((rad - bore) / FALL_DEEP, 0.0, 1.0));
    return min(air, max(abs(at) * rad - wide, rad - bore - FALL_DEEP) / 1.15);
  }

  /**
   * The steel that was holding it open: a rolled ring every FALL_RING, each
   * buckled off its circle and out of its plane its own way, with a length
   * torn out of it. Two flanges and a web.
   */
  float fallRings(vec3 w, float bore) {
    float rad = length(w.xy);
    if (rad < bore - FALL_CREST - 1.5) return bore - FALL_CREST - rad;

    float zp = phaseAt(w.z);
    float h  = hash21(vec2(floor(zp / FALL_RING), 5.3));
    float lz = latt(zp, FALL_RING);
    float a  = atan(w.y, w.x);
    float up = 0.55 + (0.5 + 0.5 * sin(2.0 * a + h * 40.0)) * 2.0 * h;
    // The smear takes a ring back into the wall it stands off.
    vec2  p  = vec2(rad - bore + up * (1.0 - 1.9 * fallSmear(FALL_RING)), lz - 0.9 * sin(3.0 * a + h * 23.0) * h);
    float ring = min(sdBox2(p, vec2(0.36, 0.05)), sdBox2(vec2(abs(p.x) - 0.36, p.y), vec2(0.05, 0.24)));
    float gone = abs(mod(a - h * 57.0, 6.2831853) - PI);
    ring = max(ring, ((0.35 + 0.7 * h) - gone) * rad);
    // No further than the next ring could be.
    return min(ring, FALL_RING - 1.3 - abs(lz)) / 1.15;
  }

  /**
   * The pieces of wall that are no longer in it. They came away as the cart
   * went in and they are falling with it, so they hang beside it and turn
   * while the shaft goes by: the one thing near the cart that no speed smears.
   * One to a stretch of FALL_DROP, inside its own stretch with room to spare.
   */
  float fallPieces(vec3 q, float bore) {
    float z  = q.z + iTime * 0.8;
    float id = floor(z / FALL_DROP);
    float h  = hash21(vec2(id, 7.7));
    float k  = hash21(vec2(id, 1.9));
    float a  = h * 40.0;
    float r  = mix(bore + 6.0, 5.6 + 5.0 * k, smoothstep(0.02 + 0.3 * h, 0.35 + 0.5 * h, uFall.x));
    float lz = latt(z, FALL_DROP);
    vec3  p  = vec3(q.xy - r * vec2(cos(a), sin(a)), lz - (k - 0.5) * 6.0);

    // Clear of its ball the ball is the answer, and no turning is paid for.
    float ball = length(p) - 3.3;
    float next = FALL_DROP - 6.5 - abs(lz);
    if (ball > 1.0) return min(ball, next);

    float ta = iTime * (0.16 + 0.22 * k) + h * 9.0, tb = iTime * 0.13 + k * 17.0;
    float c1 = cos(ta), s1 = sin(ta), c2 = cos(tb), s2 = sin(tb);
    p.yz = vec2(c1 * p.y - s1 * p.z, s1 * p.y + c1 * p.z);
    p.xz = vec2(c2 * p.x - s2 * p.z, s2 * p.x + c2 * p.z);

    // A segment, or most of one: its flanges proud of the pan, a corner gone.
    vec3  hs  = vec3(1.5 + 0.9 * k, 0.24, 1.3 + 0.5 * h);
    float slab = max(sdBox(p, hs), -sdBox(p - vec3(0.0, 0.24, 0.0), vec3(hs.x - 0.2, 0.16, hs.z - 0.2)));
    float bite = dot(p.xz, normalize(vec2(1.0, 0.7 + k))) - hs.x * 0.75
               + (vnoise(p.xz * 2.1 + id) - 0.5) * 0.5;
    return min(max(slab, bite / 1.3), next);
  }

  float fallProps(vec3 q, float bore) {
    // A piece still on its way in is in the wall, and not out the other side.
    return min(fallRings(fallWarp(q), bore), max(fallPieces(q, bore), length(q.xy) - bore - 1.0));
  }

  /**
   * The shaft's mouth: the depth it is at, a long way off if it is not in the
   * window, and the bore. Read off the resident slots, since the question is
   * not "what room is at this z" but "where does the last one end".
   */
  vec2 fallMouth() {
    for (int i = 0; i < 3; i++)
      if (uSecA[i].z > T_FALL - 0.5) return uSecA[i].xw;
    return vec2(1e5, 0.0);
  }

  /** ...which is also where the rails stop. */
  float railEndZ() { return fallMouth().x; }

  /**
   * How far outside the shaft's own masonry a point is. There is no hill for it
   * to be sunk in: past the end of the overlook it stands in the weather as a
   * tower lying on its side, FALL_SKIN of stone round the bore (and the snake's
   * reach besides, once the cart is in it and there is no outside to see).
   */
  float fallOutside(vec3 q, vec2 mouth) {
    if (q.z < mouth.x - 40.0) return -1e5;
    return length(q.xy) - mouth.y - FALL_SKIN - 3.0 * uFall.x;
  }
`

/** What it is made of and how it is lit, read by the shading. */
export const fallGlsl = `  // ---- the fall: surface and light -----------------------------------------

  vec3 fallHot() { return vec3(1.00, 0.085, 0.040); }

  /**
   * The lining: cast iron, black where it is dry and rust where the water has
   * run, which it has done down the shaft for as long as there was one. Behind
   * it raw rock with the heat in its joints. rad past the bore says which.
   */
  vec3 fallShell(vec3 q, vec3 n, Room r, float t, out float rough, out vec3 emit) {
    vec3  s    = fallPolar(fallWarp(q));
    float in1  = s.x - r.bore;
    float arc  = s.y * r.bore;
    float calm = 1.0 - fallSmear(FALL_CAST);
    float far  = smoothstep(60.0, 18.0, t);

    float run  = fbm(vec2(arc * 0.75, s.z * 0.05));
    float spot = mix(0.5, fbm(vec2(arc, s.z) * 1.7), calm * far);
    vec3  c    = mix(vec3(0.115, 0.105, 0.105), vec3(0.24, 0.115, 0.065), smoothstep(0.40, 0.66, run * 0.6 + spot * 0.4));
    c *= 0.62 + 0.76 * spot;
    c *= mix(1.0, 0.72 + 0.56 * hash21(floor(vec2(s.y * FALL_SEG / 6.2831853, s.z / FALL_CAST)) + 11.0), calm);
    rough = mix(0.34, 0.70, smoothstep(0.35, 0.62, run));

    // Bolts along the flanges.
    vec2 fl  = vec2(lattAbs(s.y + PI / FALL_SEG, 6.2831853 / FALL_SEG) * r.bore, lattAbs(s.z + 0.5 * FALL_CAST, FALL_CAST));
    if (in1 < 0.05) {
      float bolt = min(length(vec2(fl.x, latt(s.z, 0.5))), length(vec2(latt(arc, 0.53), fl.y)));
      c *= 1.0 - 0.55 * smoothstep(0.10, 0.06, bolt) * calm * smoothstep(26.0, 10.0, t);
    }

    emit = vec3(0.0);
    float deep = smoothstep(0.35, 0.9, in1);
    if (deep > 0.0) {
      // Past the lining: rock, and the same crack field every wall of the
      // railway has had since the second lap, close to at last.
      vec3 rock = mix(vec3(0.075, 0.058, 0.056), vec3(0.020, 0.015, 0.016), fbm(vec2(arc, s.z) * 0.9));
      c = mix(c, rock, deep);
      rough = mix(rough, 0.9, deep);
      emit += fallHot() * fissure(vec2(s.z * 0.42, arc * 0.8), 1.0) * deep * 0.9 * calm;

      // Down in a split it is the light itself, hottest at the bottom.
      vec2  b   = abs(fallBearing(s));
      float lip = smoothstep(1.7, 0.2, min(b.x, b.y) * s.x);
      float hot = smoothstep(0.4, FALL_DEEP, in1);
      emit += (fallHot() * hot * 2.6 + vec3(0.9, 0.34, 0.10) * hot * hot * hot * 1.5) * lip;
    }
    return c;
  }

  /** The rings are scaled steel, the pieces what the lining is. */
  vec3 fallMetal(vec3 q, vec3 n, float t, out float rough) {
    float grain = fbm(vec2(q.x + q.y, q.z + iTime * 0.8) * 1.9);
    rough = 0.42 + 0.3 * grain;
    return mix(vec3(0.17, 0.155, 0.15), vec3(0.25, 0.12, 0.07), smoothstep(0.35, 0.65, grain));
  }

  /**
   * The two splits as what they are to anything in the shaft: a line of light
   * each, standing in the wall. A long line falls off as one over the distance,
   * so the near lip of a pan burns and the far wall is only told. No ray is
   * marched: the occlusion does the pans, and nothing else is ever large enough.
   */
  vec3 fallLight(vec3 q, vec3 n, vec3 vdir, float rough) {
    vec3  w  = fallWarp(q);
    float zp = phaseAt(q.z);
    vec3  nw = fallWarpDir(n, q.z), vw = fallWarpDir(vdir, q.z);
    float bore  = fallMouth().y;
    float first = fallSplit(zp);
    vec2  at    = vec2(first, first + fallOther(zp));
    vec2  gape  = fallGape(zp);
    float sum = 0.0, shine = 0.0;
    for (int i = 0; i < 2; i++) {
      float a = i == 0 ? at.x : at.y;
      float g = 0.35 + (i == 0 ? gape.x : gape.y);
      vec2  l = vec2(cos(a), sin(a)) * (bore + 0.3) - w.xy;
      float d = max(length(l), 0.6);
      l /= d;
      // Wrapped a little: the light is as tall as the shaft, not a point on it.
      float k = g / (0.25 + d * 0.16);
      sum   += max(dot(nw.xy, l) * 0.85 + 0.15, 0.0) * k;
      vec2 hv = normalize(l + vw.xy + 1e-4);
      shine += pow(max(dot(normalize(nw.xy + 1e-4), hv), 0.0), mix(60.0, 6.0, rough)) * length(nw.xy) * k * (1.0 - rough);
    }
    return fallHot() * (sum * 6.0 + shine * 5.0) + vec3(0.10, 0.030, 0.026) * sum;
  }

  /**
   * The light standing in the shaft: a blade out of each split, from the wall
   * toward the axis, as wide as the split under it. Its own loop, on a step
   * that grows, and nothing in it touches the map.
   */
  vec3 fallBlades(vec3 rd, float tMax) {
    vec2 mouth = fallMouth();
    if (mouth.x > T_MAX) return vec3(0.0);
    float acc = 0.0;
    float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float t = 2.0;
    for (int k = 0; k < NAVE_STEPS; k++) {
      float dt = (1.1 + 0.16 * float(k) * NAVE_STRIDE) * NAVE_STRIDE;
      float ts = t + j * dt;
      t += dt;
      if (ts > tMax) break;
      vec3 q = toTrack(rd * ts);
      if (q.z < mouth.x) continue;
      vec3  s = fallPolar(fallWarp(q));
      if (s.x > mouth.y + FALL_DEEP) continue;
      vec2  b = fallBearing(s);
      vec2  g = fallGape(s.z);
      vec2  soft = g * 0.7 + 0.35 + 0.10 * dt;
      vec2  off  = s.x * sin(b) / soft;
      vec2  fan  = g * exp(-off * off) * step(vec2(0.0), cos(b));
      float into = smoothstep(2.0, mouth.y, s.x);
      acc += (fan.x + fan.y) * into * into * exp(-ts * 0.030) * dt;
    }
    return fallHot() * acc * 0.11;
  }

  /**
   * What is at the bottom: nothing, with a red core in it, straight ahead,
   * where both splits run together. It is the air's colour in the shaft, so the
   * wall goes to it with distance and no edge is drawn where the march gives up.
   * rd is in track space at 45 m; the core sits on the axis where the fog ends.
   */
  vec3 fallAbyss(vec3 rd) {
    vec2  axis = bendAt(75.0) / 75.0 - bendDot(45.0);
    float off  = length(rd.xy / max(rd.z, 0.05) - axis);
    float core = exp(-off * 6.5);
    return vec3(0.012, 0.0024, 0.0028) + vec3(0.36, 0.020, 0.011) * core * (0.4 + 0.6 * uFall.x);
  }
`
