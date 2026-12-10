// The city: six chapters of architecture and the gates between them. The map
// that asks one chapter per sample is dispatch.ts.
//
// Every chapter is authored about the +z axis with its floor at y = 0, takes
// `z`, metres into its own band, and is built from exact primitives joined with
// `min`. What repeats, repeats in cells of CELL metres, and a cell's own things
// keep clear of its ends, so one cell is asked per sample and the distance to
// the cell's end, plus that clearance, is handed back for its neighbours.

export const cityGlsl = /* glsl */`
  // --- what the route runs on ------------------------------------------------------

  // The deck the ring road and the long span share: a slab and two parapets.
  float sdDeck (vec3 p) {
    float slab = sdBox2(vec2(p.x, p.y + 0.8), vec2(7.4, 0.8));
    float wall = sdBox2(vec2(abs(p.x) - 7.2, p.y - 0.5), vec2(0.2, 0.65));
    return min(slab, wall);
  }

  // Open ground out to 64 m either side: the plaza's, and what the concourse stands on.
  float sdGround (vec3 p) {
    return sdBox2(vec2(p.x, p.y + 20.0), vec2(64.0, 20.0));
  }

  // --- the gates -------------------------------------------------------------------

  // What stands on a boundary: three metres of it, both chapters' floors meeting
  // on its threshold. zg is metres past the boundary, k the chapter it opens.
  //   0, 1  the concourse's two faces, a mouth in each
  //   2, 5  an open frame: two piers and a lintel
  //   3, 4  the brood hall's bulkheads, bored through, and the bore has teeth
  float sdGate (vec3 p, float zg, float k) {
    float d = sdBox(vec3(p.x, p.y + 20.0, zg), vec3(64.0, 20.0, 1.5));
    gGate = M_STONE;
    if (k < 1.5) {
      vec2  o    = k < 0.5 ? vec2(9.0, 7.0) : vec2(6.4, 8.0);
      float wall = sdBox(vec3(p.x, p.y - 6.4, zg), vec3(64.0, 6.4, 1.5));
      float hole = sdBox2(vec2(p.x, p.y - 0.5 * o.y + 1.0), vec2(o.x, 0.5 * o.y + 1.0));
      d = min(d, max(wall, -hole));
    }
    else if (k < 2.5 || k > 4.5) {
      float pier = sdBox(vec3(abs(p.x) - 8.8, p.y - 8.0, zg), vec3(1.9, 8.0, 1.2));
      float beam = sdBox(vec3(p.x, p.y - 15.0, zg), vec3(10.7, 1.1, 1.2));
      d = min(d, min(pier, beam));
    }
    else {
      vec2  o    = vec2(p.x, p.y - 1.6);
      float r    = length(o);
      float wall = sdBox(vec3(p.x, p.y - 7.0, zg), vec3(64.0, 7.0, 1.5));
      d = min(d, max(wall, 6.6 - r));
      // Eighteen teeth round the bore, no two a length, each leaning in the way the hall lies.
      float sect = TAU / 18.0;
      float ang  = atan(o.y, o.x);
      float ti   = floor(ang / sect);
      float a    = ang - (ti + 0.5) * sect;
      float len  = 1.3 + 2.0 * hash11(ti + 9.0 * k);
      vec2  q    = vec2(r * cos(a), r * sin(a));
      float h    = clamp((6.9 - q.x) / len, 0.0, 1.0);
      float lean = (k < 3.5 ? 0.9 : -0.9) * h * h;
      float tooth = (length(vec3(q.x - clamp(q.x, 6.9 - len, 6.9), q.y, zg - lean)) - 0.5 * (1.0 - h)) * 0.8;
      if (tooth < d) { d = tooth; gGate = M_BONE; }
    }
    return d;
  }

  // --- I: THE RED CONCOURSE --------------------------------------------------------

  // One of the concourse's columns, four to a cell: the one in p's quarter of
  // it. A third of them are not columns. Such a one bows as it wakes, between
  // the floor and the roof it has hold of, rounds, and works: 'live' is how far
  // it has woken, 0 for a column that is one. In a slip the one at the spot
  // stands nearer the way than it did.
  float sdColumn (vec3 p, float z, float cz, out float live) {
    float ci = floor(z / CELL);
    float sx = p.x < 0.0 ? -1.0 : 1.0;
    float sz = cz < 0.0 ? -1.0 : 1.0;
    float h  = hash21(vec2(ci * 4.0 + sx + 0.5 * sz, 71.0));
    vec2  q  = vec2(abs(p.x) - 10.5, abs(cz) - 8.0);
    live     = step(h, 0.34) * wakeOf(fract(h * 23.0));
    if (slip(2.0) > 0.5 && uSpot.z < Z1 && abs(lapDz(z - cz + sz * 8.0, uSpot.z)) < 1.0 && sx * uSpot.x > 0.0)
      q.x += uSpot.w;
    if (live <= 0.0) return sdBox2(q, vec2(0.75));
    float work = 0.6 + 0.4 * sin(gT * 0.37 + h * 40.0) * unseen(vec3(sx * 10.5, 1.7, p.z - cz + sz * 8.0));
    float bow  = live * (0.5 + 0.9 * fract(h * 7.0)) * work * sin(PI * sat(p.y / 9.3));
    q -= bow * vec2(cos(h * 50.0), sin(h * 50.0));
    // The bow's own slope bounds it: 1.4 m in 9.3, a half turn.
    return mix(sdBox2(q, vec2(0.75)), length(q) - 0.8, fleshOf(live)) * 0.9;
  }

  // A hall: two walls, a roof with a skylight to a cell, beams and columns under
  // it, a gallery along each wall.
  float sdConcourse (vec3 p, float z) {
    float cz = mod(z, CELL) - 0.5 * CELL;
    float ax = abs(p.x);
    float d  = sdGround(p);
    d = min(d, sdBox2(vec2(ax - 26.0, p.y - 5.7), vec2(1.0, 5.7)));
    float roof = max(sdBox2(vec2(p.x, p.y - 10.6), vec2(27.0, 0.8)), -sdBox2(vec2(p.x, cz), vec2(7.0, 2.6)));
    d = min(d, roof);
    // Joists across every skylight, running with the route: the light comes down between them.
    d = min(d, max(sdBox2(vec2(repS(p.x, SLOT), p.y - 10.6), vec2(0.17, 0.5)), ax - 7.0));
    d = min(d, sdBox2(vec2(p.y - 9.3, abs(cz) - 8.0), vec2(0.5, 0.45)));
    d = min(d, sdBox2(vec2(ax - 21.5, p.y - 5.2), vec2(3.5, 0.3)));
    // The stair: a ramp of steps up to the right-hand gallery, in the fourth and fifth cells.
    float sz  = z - 104.0;
    float run = clamp(sz * 0.325 + 2.6, 0.0, 5.2);
    d = min(d, max(sdBox(vec3(p.x - 18.0, p.y - 2.6, sz), vec3(3.0, 2.6, 8.0)), (p.y - run) * 0.95));
    gMat = M_STONE;
    float live;
    float col = sdColumn(p, z, cz, live);
    if (col < d) {
      d = col;
      if (live > 0.0) { gMat = M_COIL; gTag = vec2(p.y * 6.0, -2.0); gLive = live; }
    }
    return d;
  }

  // --- II: THE RING ROAD -----------------------------------------------------------

  // One tower: sx is its side. It leans toward the road and sinks as the city
  // comes down, and is bitten through. Its lean is a shear, so the distance is
  // divided by the shear's own bound. Three on the left are held: something
  // lies along their roofs (the brood's), and they go nowhere.
  float sdTower (vec3 p, float cz, float ci, float sx) {
    float h1   = hash21(vec2(ci, sx + 2.0));
    float h2   = hash21(vec2(ci + 31.0, sx));
    float h3   = hash21(vec2(ci, sx + 77.0));
    bool  held = sx < 0.0 && abs(ci - 5.0) < 1.5;
    float hw   = held ? 6.5 : 5.0 + 2.5 * h3;
    float cx   = held ? 21.5 : 20.0 + 9.0 * h1;
    float top  = held ? COLOSSUS_Y : 26.0 + 62.0 * h2 - uRot.w * 26.0 * h3;
    float lean = held ? 0.0 : min(uRot.w * max(h3 - 0.3, 0.0) * 0.5, (cx - hw - 1.5) / (top + 10.0));
    vec3  q    = vec3(p.x * sx - cx + lean * (p.y + 10.0), p.y, cz);
    float d    = sdBox(vec3(q.x, q.y - 0.5 * (top - 80.0), q.z), vec3(hw, 0.5 * (top + 80.0), 7.5 + 2.5 * h1));
    // The bite: out of the face that looks at the road.
    float rb = held ? 0.0 : (3.5 + 6.0 * h2) * smoothstep(0.15 + 0.5 * h1, 1.0, uRot.w);
    if (rb > 0.2)
      d = max(d, rb - length(vec3(q.x + hw, q.y - (6.0 + 0.5 * top * h3), q.z - 4.0 * (h1 - 0.5))));
    if (d < gTag.y) gTag = vec2(h1 + sx, d);
    return d / sqrt(1.0 + lean * lean);
  }

  // A triangle wave between 0 and 1, of period 1: what a broken edge is cut to. Its slope is 2.
  float tri (float u) { return abs(fract(u) - 0.5) * 2.0; }

  // q turned by 'a' about a unit axis: what floats, turns as it does.
  vec3 turned (vec3 q, vec3 axis, float a) {
    return mix(dot(axis, q) * axis, q, cos(a)) + cross(axis, q) * sin(a);
  }

  // The cliff: what the ground on the left of the ring road's first four cells
  // has become. It let go of the city, and stands on edge beside the road, as
  // tall as a low tower, leaning over it and coming apart from the top. Its
  // face and its top are cut to triangle waves, so each is a distance divided
  // by the bound of its slopes, and its two ends are planes.
  const float CLIFF_END = 94.0;
  float cliffTop (float z) {
    return 15.0 + 9.0 * tri(z / 41.0 + 0.2) + 4.0 * tri(z / 12.7) + 1.4 * tri(z / 3.3);
  }
  float sdCliff (vec3 p, float z) {
    float face = 14.5 + 2.6 * tri(z / 14.3) + 1.1 * tri(z / 4.7 + 0.3) + 0.9 * tri(p.y / 4.1) - 0.1 * p.y;
    float d    = max((p.x + face) / 1.42, (p.y - cliffTop(z)) / 2.17);
    return max(d, (p.y + 4.0 - 1.6 * min(z - 2.0, CLIFF_END - z)) / 1.89);
  }

  // Where the tower let down over cell ci hangs: x across the route, y how far
  // down its roof has come (the veil's own height while it is not let down at
  // all), z its lean. Two of the four are there from the start, the others
  // are let down in the second lap, and all of them are lower every lap.
  vec3 hungAt (float ci) {
    float h   = hash21(vec2(ci, 57.0));
    float let = mod(ci, 2.0) > 0.5 ? 1.0 : smoothstep(0.24, 0.5, uRot.x);
    return vec3(-4.0 - 9.0 * fract(h * 9.3), mix(VEIL_Y, mix(38.0, 28.0, fract(h * 3.7)) - 9.0 * uRot.x, let), (fract(h * 13.1) - 0.5) * 0.24);
  }

  // What has come off the cliff and not fallen: five pieces to a cell, each
  // hanging where it is and turning. They are on their way from the cliff's
  // top to whatever hangs over it: most have only just left, one is down
  // beside the road, and every lap they are further along. Each is asked
  // through a ball.
  float sdChunks (vec3 p, float cz, float ci) {
    if (p.x > 2.5) return p.x - 1.4;
    float d   = 1e5;
    vec3  to  = hungAt(ci);
    vec3  top = vec3(-16.5, cliffTop((ci + 0.5) * CELL) + 0.6, 0.0);
    for (int i = 0; i < 5; i++) {
      float h  = hash21(vec2(ci, float(i) + 19.0));
      float s  = 0.7 + 2.1 * fract(h * 7.3);
      float up = fract(h * 5.7);
      float w  = min((0.03 + up * up) * (0.5 + 1.1 * uRot.x), 0.96);
      vec3  c  = mix(top, vec3(to.x - 5.0, min(to.y, 70.0) - 9.0, 0.0), w) + vec3(2.5 * (fract(h * 3.1) - 0.5), 0.5 * sin(gT * 0.23 + h * 40.0), (fract(h * 11.9) - 0.5) * 11.0);
      if (i == 0) { c.xy = vec2(-9.4 - 1.8 * fract(h * 3.1), 1.4 + 4.5 * up + 0.3 * sin(gT * 0.23 + h * 40.0)); s *= 0.6; }
      vec3  q  = vec3(p.x, p.y, cz) - c;
      float bb = length(q) - 1.5 * s;
      if (bb > 0.4) { d = min(d, bb); continue; }
      vec3 ax = normalize(vec3(h - 0.5, fract(h * 17.0) - 0.5, fract(h * 29.0) - 0.5) + 1e-3);
      q = turned(q, ax, gT * (0.04 + 0.09 * fract(h * 13.0)) + h * 30.0);
      d = min(d, sdBox(q, vec3(0.92, 0.5, 0.74) * s) - 0.07 * s);
    }
    return d;
  }

  // A tower let down out of the veil, roof first, over the road's left side:
  // the city's, from somewhere else. What was its top is the lowest of it:
  // two setbacks, and a spire, eleven metres of it, pointing at the road.
  float sdHung (vec3 p, float cz, float ci) {
    vec3  at   = hungAt(ci);
    if (at.y > VEIL_Y - 1.0) return 1e5;
    float h    = hash21(vec2(ci, 57.0));
    float hw   = 4.5 + 2.5 * fract(h * 5.1);
    vec3  q    = vec3(p.x - at.x - at.z * (p.y - at.y), p.y - at.y, cz);
    float tall = 0.5 * (VEIL_Y - at.y);
    float d    = sdBox(vec3(q.x, q.y - tall, q.z), vec3(hw, tall, 6.0 + 2.0 * h));
    d = min(d, sdBox(vec3(q.x, q.y + 1.5, q.z), vec3(0.72 * hw, 1.5, 4.4)));
    d = min(d, sdBox(vec3(q.x, q.y + 4.5, q.z), vec3(0.44 * hw, 1.5, 2.7)));
    d = min(d, max(length(q.xz) - mix(0.9, 0.05, sat((-6.0 - q.y) / 11.0)), abs(q.y + 11.5) - 5.5));
    // Its tag is under -2: a facade that is lived in, the wrong way up.
    if (d < gTag.y) gTag = vec2(h - 3.0, d);
    return d / sqrt(1.0 + at.z * at.z);
  }

  float sdRingRoad (vec3 p, float z) {
    float ci = floor(z / CELL);
    float cz = z - (ci + 0.5) * CELL;
    float d  = sdDeck(p);
    gMat = M_STONE;
    gTag = vec2(0.0, 1e5);
    // The left of the first four cells is the cliff's, and what hangs over it.
    bool  torn = ci < 3.5;
    float tw   = min(torn ? sdHung(p, cz, ci) : sdTower(p, cz, ci, -1.0), sdTower(p, cz, ci, 1.0));
    float id   = gTag.x;
    gTag = vec2(0.0);
    if (tw < d) { d = tw; gMat = M_TOWER; gTag.x = id; }
    if (torn) {
      // Rock is stone with a 1 in its tag, and a piece of it adrift has another in y.
      float cl = sdCliff(p, z);
      float fl = sdChunks(p, cz, ci);
      if (min(cl, fl) < d) { d = min(cl, fl); gMat = M_STONE; gTag = vec2(1.0, step(fl, cl)); }
    }
    return min(d, 0.5 * CELL - abs(cz) + 2.0);
  }

  // --- III: BLACKWATER QUAY --------------------------------------------------------

  // The ground from the quay's lip to the sheds, a bollard every six metres, a
  // shed to a cell with a door in it, and a gantry over every other cell.
  float sdQuay (vec3 p, float z) {
    float ci = floor(z / CELL);
    float cz = z - (ci + 0.5) * CELL;
    float d  = sdBox2(vec2(p.x - 27.5, p.y + 20.0), vec2(36.5, 20.0));
    d = min(d, sdBox2(vec2(p.x + 8.6, p.y - 0.15), vec2(0.4, 0.2)));
    d = min(d, max(length(vec2(p.x + 8.0, mod(z, 6.0) - 3.0)) - 0.2, p.y - 0.85));
    if (mod(ci, 2.0) > 0.5) {
      float leg  = max(sdBox2(vec2(abs(p.x - 2.0) - 9.6, cz), vec2(0.45, 0.6)), p.y - 16.0);
      float beam = sdBox(vec3(p.x + 3.0, p.y - 15.2, cz), vec3(17.0, 0.8, 0.7));
      d = min(d, min(leg, beam));
    }
    gMat = M_STONE;
    gTag = vec2(0.0);
    float h    = hash11(ci + 9.0);
    float shed = sdBox(vec3(p.x - 39.0, p.y - 9.0 - 3.0 * h, cz), vec3(25.0, 9.0 + 3.0 * h, 11.0));
    shed = max(shed, -sdBox(vec3(p.x - 14.0, p.y - 2.7, cz - 3.0 * (h - 0.5)), vec3(1.6, 2.7, 3.2)));
    if (shed < d) { d = shed; gMat = M_TOWER; gTag.x = 3.0 + h; }
    return min(d, 0.5 * CELL - abs(cz) + EDGE);
  }

  // --- IV: THE BROOD HALL ----------------------------------------------------------

  // A berm with a bore through it, seven metres about a point 1.6 m up, a rib
  // every six metres, and the crown torn through in every other cell.
  float sdBroodHall (vec3 p, float z) {
    float r    = length(vec2(p.x, p.y - 1.6));
    float bore = max(r - 7.0, -p.y);
    float d    = max(sdBox2(vec2(p.x, p.y + 13.0), vec2(64.0, 27.0)), -bore);
    float rib  = max(length(vec2(r - 7.0, mod(z, 6.0) - 3.0)) - 0.42, -p.y);
    d = smin(d, rib, 0.5);
    float lane = floor(z / (2.0 * CELL));
    float rip  = sdBox2(vec2(p.x - 1.2 * sin(lane * 2.4), z - (lane + 0.5) * 2.0 * CELL), vec2(1.4, 2.3));
    d = max(d, -max(rip, 1.0 - p.y));
    gMat = M_STONE;
    return d;
  }

  // --- V: THE LONG SPAN ------------------------------------------------------------

  // The deck again, and two pylons: legs outside the parapets, a beam at 22 m and at 60.
  float sdLongSpan (vec3 p, float z) {
    float ci = floor(z / CELL);
    float cz = z - (ci + 0.5) * CELL;
    float d  = sdDeck(p);
    if (abs(ci - 1.0) < 0.5 || abs(ci - 6.0) < 0.5) {
      float leg  = max(sdBox2(vec2(abs(p.x) - 9.0, cz), vec2(0.9, 1.3)), p.y - 64.0);
      float beam = sdBox(vec3(p.x, abs(p.y - 41.0) - 19.0, cz), vec3(9.0, 1.2, 1.0));
      d = min(d, min(leg, beam));
    }
    gMat = M_STONE;
    return min(d, 0.5 * CELL - abs(cz) + 2.0);
  }

  // --- VI: THE MOURNING ------------------------------------------------------------

  // A plaza, an avenue of stelae two rows a side, and the spire: the one pale
  // thing in the city, ringed twice. Four stelae in ten are not stelae: such a
  // one sways as it wakes, across the route and more the higher, thins toward
  // its top and stands taller. It keeps a metre clear of the line between its
  // row and the next, which is what stands in for the other row.
  float sdMourning (vec3 p, float z) {
    float ci = floor(z / 12.0);
    float cz = z - (ci + 0.5) * 12.0;
    float ax = abs(p.x);
    float d  = sdGround(p);
    gMat = M_STONE;
    float row  = step(13.5, ax);
    float hh   = hash21(vec2(ci, row + 2.0 * step(0.0, p.x)));
    float live = step(fract(hh * 31.7), 0.4) * wakeOf(fract(hh * 17.3));
    float fl   = fleshOf(live);
    float hs   = (2.6 + 2.4 * hh) * (1.0 + 0.35 * fl);
    vec3  q    = vec3(abs(ax - 13.5) - 3.5, p.y - hs, cz);
    float st;
    if (live > 0.0) {
      float u    = sat(0.5 * p.y / hs);
      vec3  at   = vec3((p.x < 0.0 ? -1.0 : 1.0) * (10.0 + 7.0 * row), 1.7, p.z - cz);
      float sway = smoothstep(0.0, 0.6, live) * (0.5 + 1.1 * fract(hh * 5.3)) * (0.35 + sin(gT * (0.33 + 0.2 * fract(hh * 9.1)) + hh * 40.0) * unseen(at));
      q.x -= sway * u * u;
      float r    = 0.15 * fl * u;
      st = (sdBox(q, vec3(0.45 * (1.0 - 0.5 * fl * u) - r, hs, 1.3 * (1.0 - 0.75 * fl * u) - r)) - r) * 0.8;
      st = min(st, abs(ax - 13.5) + 1.0);
      if (st < d) { d = st; gMat = M_COIL; gTag = vec2(p.y * 5.0, -2.0); gLive = live; }
    }
    else d = min(d, min(sdBox(q, vec3(0.45, hs, 1.3)), abs(ax - 13.5) + 1.0));
    vec2  sp    = vec2(p.x - 34.0, z - 96.0);
    float sr    = length(sp);
    float spire = max(sr - max(2.8 - 0.018 * p.y, 0.5), p.y - 116.0);
    spire = min(spire, max(sr - 7.0, abs(abs(p.y - 32.0) - 12.0) - 0.3));
    pick(d, spire, M_BONE);
    return min(d, 6.0 - abs(cz) + 4.0);
  }
`

// perf: map-side, so the cost of a march step. A sample pays for one chapter
// (four to ten primitives, no loop and no noise; the ring road's two towers
// are six hashes) and for the gate on its nearer boundary (three or four
// boxes, and one atan where the gate is a toothed bore).
