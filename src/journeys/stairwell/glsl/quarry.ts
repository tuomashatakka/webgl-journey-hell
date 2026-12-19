export const quarryGlsl = `// IV · THE CONVEYOR ESCARPMENT — extraction, warm and dusty, under a low sun.
// The flight goes down a working bench between the two halves of an open
// quarry, everything placed against the act's own rail. To its right (-x) the
// escarpment: QB_N benches QB_H high stepping up and away, each face battered
// back and wandering along the act, talus at its toe. In front of it the
// conveyor gallery follows the flight on trestle bents as far as the transfer
// tower, and from the tower a second gallery climbs away over the benches. To
// its left (+x) the pit: two benches down to a floor with a far wall rising
// out of it, stockpiles on the floor and a bucket-wheel excavator cutting the
// lower face, its wheel turning.
const float QB_BASE = -3.2;   // the working bench, under the rail
const float QB_H = 6.0;       // a bench's height
const float QB_W = 7.0;       // toe to toe
const float QB_BAT = 0.3;     // a face's batter, across per unit up
const float QB_TOE = 11.0;    // the first face's toe, off the line (right)
const float QB_N = 5.0;       // benches up to the escarpment's top
const float QP_EDGE = 5.0;    // the pit's first crest, off the line (left)
const float QP_FLOOR = -17.2; // the pit floor, under the rail
const float QG_X = -7.0;      // the gallery's axis off the line
const float QG_Y = 4.0;       // its floor over the rail
const float QT_Z = 58.0;      // the transfer tower's station
const float QE_Z = 40.0;      // the excavator's station
const float QE_X = 17.0;      // its wheel's centre off the line (left)
const float QE_R = 4.6;       // the wheel's radius to the bucket lips

float segment (vec3 p, vec3 a, vec3 b, float r) {
  vec3 pa = p - a;
  vec3 ba = b - a;
  return length(pa - ba * saturate(dot(pa, ba) / dot(ba, ba))) - r;
}

// The face lines wander along the act, so a bench is not ruled.
float benchWander (float z, float k) { return sin(z * 0.11 + k * 1.7) * 1.1 + sin(z * 0.29 + k) * 0.4; }

// The escarpment, in (u off the line, h over the rail): the working bench and
// the nearest two blocks. A block is solid past its face and under its top,
// with a wedge of talus at its toe on the bench below.
float escarpment (float u, float h, float z) {
  float d = h - QB_BASE;
  float k0 = clamp(floor((u - QB_TOE) / QB_W), 0.0, QB_N - 2.0);
  for (int i = 0; i < 2; i++) {
    float k = k0 + float(i);
    float toe = QB_TOE + k * QB_W + benchWander(z, k);
    float bottom = QB_BASE + k * QB_H;
    float face = (toe + (h - bottom) * QB_BAT - u) * 0.958;
    float block = max(face, h - bottom - QB_H);
    float talus = max((h - bottom - (u - toe + 3.0) * 0.55) * 0.87, toe - 3.5 - u);
    d = min(d, min(block, talus));
  }
  return d;
}

// The pit, the other way: the working bench out to its crest, one bench down,
// the floor, and the far wall climbing out of it in benches of its own.
float quarryPit (float u, float h, float z) {
  float d = escarpment(u - 46.0, h - QP_FLOOR + QB_BASE, z + 31.0);
  for (int i = 0; i < 2; i++) {
    float k = float(i);
    float crest = QP_EDGE + k * (QB_W + 0.5) - benchWander(z, k + 7.0);
    float top = QB_BASE - k * (QB_H + 1.0);
    float block = max((u - crest - (top - h) * QB_BAT) * 0.958, h - top);
    float toe = crest + (QB_H + 1.0) * QB_BAT;
    float talus = max((h - top + QB_H + 1.0 - (toe + 3.0 - u) * 0.55) * 0.87, u - toe - 3.5);
    d = min(d, min(block, talus));
  }
  return d;
}

// A conveyor gallery in its own frame (x across, y up from its floor, z
// along): a truss box clad in corrugated sheet with a strip of openings down
// each side, a pitched roof, the bottom chords and the floor beams under it,
// and the belt on its idlers inside. Returns (clad, frame).
vec2 gallery (vec3 q) {
  float side = sdBox(vec3(abs(q.x) - 1.9, q.y - 1.15, q.z), vec3(0.05, 1.0, 1e4));
  side = max(side, -sdBox(vec3(abs(q.x) - 1.9, q.y - 1.45, mod(q.z, 3.0) - 1.5), vec3(0.3, 0.22, 1.1)));
  vec3 r = vec3(abs(q.x), q.y - 2.62, q.z);
  r.xy *= rot(0.26);
  float roof = sdBox(r - vec3(1.0, 0.0, 0.0), vec3(1.12, 0.05, 1e4));
  float deck = sdBox(vec3(q.x, q.y - 0.06, q.z), vec3(1.9, 0.06, 1e4));
  float chord = sdBox(vec3(abs(q.x) - 1.9, q.y + 0.12, q.z), vec3(0.11, 0.2, 1e4));
  float beam = sdBox(vec3(q.x, q.y + 0.12, mod(q.z, 3.0) - 1.5), vec3(1.9, 0.14, 0.08));
  float post = sdBox(vec3(abs(q.x) - 1.97, q.y - 1.15, mod(q.z, 3.0) - 1.5), vec3(0.07, 1.05, 0.08));
  float belt = sdBox(vec3(q.x + 0.4, q.y - 0.62, q.z), vec3(0.65, 0.07, 1e4));
  return vec2(min(min(side, roof), deck), min(min(chord, beam), min(post, belt)));
}

// A trestle bent under a gallery, in the gallery's frame with z at the bent:
// two legs splayed down into the ground, a strut, an X of bracing and a
// cross-head under the chords.
float trestle (vec3 q, float legDown) {
  float lean = 0.09;
  vec3 l = vec3(abs(q.x) - 1.75 + q.y * lean, q.y + legDown * 0.5, q.z);
  float legs = sdBox(l, vec3(0.16, legDown * 0.5, 0.2)) * 0.95;
  float head = sdBox(vec3(q.x, q.y + 0.45, q.z), vec3(2.2, 0.16, 0.22));
  float strut = sdBox(vec3(q.x, q.y + 3.8, q.z), vec3(2.1, 0.1, 0.12));
  float xb = min(brace(vec3(q.x, q.y + 2.1, q.z), 0.85, vec3(2.4, 0.06, 0.06)),
                 brace(vec3(q.x, q.y + 2.1, q.z), -0.85, vec3(2.4, 0.06, 0.06)));
  return min(min(legs, head), min(strut, xb));
}

// The work lamps, which the shading also asks after (they burn sodium, where
// a machine face the decay has lit burns the rift's blue): one on each front
// corner of the transfer tower, a flood under the boom's head lighting the
// cut, and one on the excavator's cab.
float quarryLamps (vec3 p) {
  float hy = p.y - pathY(3.0, p.z);
  vec3 t = vec3(p.x - pathX(3.0, QT_Z) - QG_X, hy, p.z - QT_Z);
  vec3 e = vec3(p.x - pathX(3.0, p.z) - QE_X, hy - QP_FLOOR, p.z - QE_Z);
  float d = sdBox(vec3(abs(t.x) - 2.2, t.y - 3.6, t.z + 2.75), vec3(0.22, 0.14, 0.08));
  d = min(d, sdBox(e - vec3(6.0, 6.0, 0.0), vec3(0.3, 0.16, 0.3)));
  return min(d, sdBox(e - vec3(12.15, 8.2, -1.6), vec3(0.05, 0.3, 0.6)));
}

vec2 conveyorEscarpment (vec3 p) {
  float px = pathX(3.0, p.z);
  float py = pathY(3.0, p.z);
  float dx = p.x - px;
  float hy = p.y - py;
  // The faces' wander leans the field by a quarter along the act.
  float rock = (dx < 0.0 ? escarpment(-dx, hy, p.z) : quarryPit(dx, hy, p.z)) * 0.97;
  float clad = 1e4;
  float frame = 1e4;
  float concrete = 1e4;

  // The gallery down the flight, to the transfer tower, on a bent every 12.
  float gb = max(abs(dx - QG_X) - 4.0, max(abs(hy - 1.5) - 6.5, p.z - QT_Z - 3.0));
  if (gb < 1.0) {
    vec3 q = vec3(dx - QG_X, hy - QG_Y, p.z);
    vec2 g = gallery(q);
    g = max(g, vec2(p.z - QT_Z));
    clad = g.x;
    frame = g.y;
    vec3 tq = vec3(q.x, q.y, mod(p.z + 6.0, 12.0) - 6.0);
    frame = min(frame, max(trestle(tq, 10.0), p.z - QT_Z + 3.0));
    concrete = sdBox(vec3(abs(tq.x) - 2.4, hy - QB_BASE, tq.z), vec3(0.6, 0.3, 0.6));
  } else {
    clad = gb;
  }

  // The transfer tower: four columns braced at every level, a clad head house
  // with both galleries' ends in it, and a work lamp on each front corner.
  float tx0 = pathX(3.0, QT_Z);
  vec3 t = vec3(p.x - tx0 - QG_X, hy, p.z - QT_Z);
  float tb = max(max(abs(t.x), abs(t.z)) - 3.4, abs(t.y - 3.4) - 7.2);
  if (tb < 1.0) {
    vec3 c = vec3(abs(t.x) - 2.4, t.y, abs(t.z) - 2.4);
    float cols = sdBox(c - vec3(0.0, 3.15, 0.0), vec3(0.16, 6.35, 0.16));
    // Two levels of perimeter beams, and an X in every face of both panels.
    float lv = t.y - 0.5 - clamp(floor((t.y - 0.5) / 3.1 + 0.5), 0.0, 1.0) * 3.1;
    float ring = min(sdBox(vec3(abs(t.x) - 2.4, lv, t.z), vec3(0.12, 0.13, 2.5)),
                     sdBox(vec3(t.x, lv, abs(t.z) - 2.4), vec3(2.5, 0.13, 0.12)));
    float pc = t.y + 1.05 - clamp(floor((t.y + 2.6) / 3.1), 0.0, 1.0) * 3.1;
    vec3 xa = vec3(t.x, pc, abs(t.z) - 2.4);
    vec3 xc = vec3(t.z, pc, abs(t.x) - 2.4);
    float xb = min(min(brace(xa, 0.57, vec3(2.8, 0.05, 0.05)), brace(xa, -0.57, vec3(2.8, 0.05, 0.05))),
                   min(brace(xc, 0.57, vec3(2.8, 0.05, 0.05)), brace(xc, -0.57, vec3(2.8, 0.05, 0.05))));
    xb = max(xb, max(t.y - 3.6, -2.6 - t.y));
    float house = sdBox(vec3(t.x, t.y - 6.6, t.z), vec3(2.65, 2.9, 2.65));
    house = max(house, -sdBox(vec3(t.x, t.y - 6.6, t.z), vec3(2.55, 2.8, 2.55)));
    float roofT = sdBox(vec3(t.x, t.y - 9.6, t.z), vec3(2.95, 0.1, 2.95));
    clad = min(clad, min(house, roofT));
    frame = min(frame, min(cols, min(ring, xb)));
    concrete = min(concrete, sdBox(c - vec3(0.0, QB_BASE, 0.0), vec3(0.55, 0.35, 0.55)));
  } else {
    clad = min(clad, tb);
  }

  // From the tower a second gallery climbs away over the benches to the right.
  vec2 dir = vec2(-0.6, 0.8);
  vec2 g2 = vec2(p.x - tx0 - QG_X, p.z - QT_Z);
  float s = dot(g2, dir);
  float across = g2.x * dir.y - g2.y * dir.x;
  float rise = 0.42;
  vec3 q2 = vec3(across, hy - QG_Y - 1.0 - s * rise, s);
  float gb2 = max(abs(across) - 3.5, max(max(q2.y - 3.6, -14.0 - q2.y), max(2.8 - s, s - 90.0)));
  if (gb2 < 1.0) {
    // Its section is upright: what the climb leans is the frame along it.
    vec2 g = gallery(vec3(q2.x, q2.y, s));
    g = max(g, vec2(2.6 - s));
    float bz = mod(s + 7.0, 14.0) - 7.0;
    float bent = trestle(vec3(q2.x, q2.y + bz * rise, bz), 40.0);
    clad = min(clad, g.x * 0.92);
    frame = min(frame, min(g.y * 0.92, max(bent, 6.0 - s)));
  } else {
    clad = min(clad, gb2);
  }

  // The bucket-wheel excavator, down on the pit floor, cutting the lower face.
  float machine = 1e4;
  vec3 e = vec3(dx - QE_X, hy - QP_FLOOR, p.z - QE_Z);
  float eb = max(max(e.x - 33.0, -6.0 - e.x), max(abs(e.z) - 6.0, e.y - 23.0));
  if (eb < 1.0) {
    vec3 wc = vec3(0.0, QE_R, -1.6);
    // The wheel: a rim, eight spokes, a hub, and ten buckets with their lips.
    vec3 w = e - wc;
    float wr = length(w.xy);
    float wheel = max(wr - QE_R - 0.4, abs(w.z - 0.4) - 1.6);
    if (wheel < 0.6) {
      float wa = atan(w.y, w.x) - animTime() * 0.35;
      float rim = max(abs(wr - QE_R + 0.75) - 0.3, abs(w.z) - 0.55);
      float sa = mod(wa + 0.3927, 0.7854) - 0.3927;
      float spoke = sdBox(vec3(wr * cos(sa) - 2.0, wr * sin(sa), w.z), vec3(1.9, 0.13, 0.13));
      float hub = sdCylinderX(vec3(w.z - 0.8, w.y, w.x), 1.0, 0.7);
      float ba = mod(wa + 0.3142, 0.6283) - 0.3142;
      vec3 bq = vec3(wr * cos(ba) - QE_R + 0.45, wr * sin(ba), w.z);
      float bucket = sdBox(bq, vec3(0.5, 0.48, 0.6)) - 0.06;
      bucket = max(bucket, -sdBox(bq - vec3(0.25, 0.3, 0.0), vec3(0.38, 0.32, 0.5)));
      float teeth = sdBox(vec3(bq.x - 0.48, bq.y - 0.5, mod(bq.z + 0.2, 0.4) - 0.2), vec3(0.12, 0.05, 0.06));
      teeth = max(teeth, abs(bq.z) - 0.6);
      wheel = min(min(rim, spoke), min(min(hub, bucket), teeth));
    }

    // The bucket-wheel boom, a lattice of four chords and their bracing, up
    // from the wheel to the turntable's pivot; the counterweight boom back
    // from it; the mast over the pivot and the stays to both booms' ends.
    vec2 pivot = vec2(15.0, 9.2);
    vec2 axis = normalize(pivot - wc.xy);
    float bl = length(pivot - wc.xy);
    vec2 bp = e.xy - wc.xy;
    float bu = dot(bp, axis);
    float bv = dot(bp, vec2(-axis.y, axis.x));
    vec3 lq = vec3(bu - bl * 0.5, bv, e.z);
    float boom = sdBox(lq, vec3(bl * 0.5 - 0.9, 0.85, 0.9));
    if (boom < 0.6) {
      float chords = sdBox(vec3(lq.x, abs(lq.y) - 0.65, abs(lq.z) - 0.7), vec3(bl * 0.5 - 1.0, 0.1, 0.1));
      float cell = mod(lq.x + 0.7, 1.4) - 0.7;
      vec3 lw = vec3(cell, lq.y, abs(lq.z) - 0.7);
      float lattice = min(brace(lw, 0.75, vec3(0.95, 0.05, 0.05)), brace(lw, -0.75, vec3(0.95, 0.05, 0.05)));
      vec3 lt = vec3(cell, abs(lq.y) - 0.65, lq.z);
      lattice = min(lattice, brace(lt.xzy, 0.785, vec3(0.99, 0.05, 0.05)));
      lattice = max(lattice, abs(lq.x) - bl * 0.5 + 1.0);
      boom = min(chords, lattice);
    }
    // The counterweight boom and its block, the mast and the stays.
    float cw = sdBox(e - vec3(22.5, 10.4, 0.0), vec3(6.5, 0.45, 0.6));
    float block = sdBox(e - vec3(29.0, 9.2, 0.0), vec3(1.6, 1.8, 1.5));
    vec3 mq = vec3(e.x - 17.5 + (e.y - 10.0) * 0.12, e.y - 15.5, abs(e.z) - 0.9);
    float mast = sdBox(mq, vec3(0.2, 5.8, 0.18));
    vec3 top = vec3(16.8, 21.2, 0.0);
    vec3 ez = vec3(e.xy, abs(e.z));
    float stays = min(segment(ez, top + vec3(0.0, 0.0, 0.9), vec3(3.8, 6.5, 0.7), 0.06),
                      segment(ez, top + vec3(0.0, 0.0, 0.9), vec3(29.0, 11.0, 0.7), 0.06));
    // The superstructure on its turntable, and the crawlers under it.
    float house = sdBox(e - vec3(18.5, 7.4, 0.0), vec3(3.6, 2.2, 2.4)) - 0.08;
    float cab = sdBox(e - vec3(13.2, 7.9, -1.6), vec3(1.0, 0.8, 0.8)) - 0.05;
    float turn = sdCylinderY(e - vec3(18.0, 4.6, 0.0), 0.6, 3.3);
    float crawl = sdBox(vec3(e.x - 18.0, e.y - 1.1, abs(e.z) - 2.6), vec3(4.6, 1.0, 0.9)) - 0.12;
    float frameE = sdBox(e - vec3(18.0, 2.9, 0.0), vec3(3.0, 0.9, 2.0));
    machine = min(min(wheel, boom), min(min(cw, block), min(mast, stays)));
    machine = min(machine, min(min(house, cab), min(turn, min(crawl, frameE))));
  } else {
    machine = eb;
  }

  float lamp = min(tb, eb) < 1.0 ? quarryLamps(p) : 1e4;

  // Stockpiles on the pit floor, beyond the excavator: cones at their angle of repose.
  float sz = mod(p.z + 15.0, 50.0) - 25.0;
  float pile = (hy - QP_FLOOR - 7.0 + length(vec2(dx - 40.0, sz)) * 0.72) * 0.8;
  rock = min(rock, pile);

  vec2 res = rock < clad ? vec2(rock, M_ROCK) : vec2(clad, M_STEEL);
  float steel = min(frame, machine);
  if (steel < res.x) res = vec2(steel, M_MACHINE);
  if (concrete < res.x) res = vec2(concrete, M_CONCRETE);
  if (lamp < res.x) res = vec2(lamp, M_EMISSIVE);
  return res;
}
`
