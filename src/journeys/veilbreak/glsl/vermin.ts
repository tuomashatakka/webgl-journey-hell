// What crawls the brood hall: its floor, its walls and its crown.
//
// Maggots as fat as a thigh, roaches, leeches, centipedes and ticks gorged to
// the size of a barrel, sludging over everything the clutches light: the
// bore's walls and crown in four lanes of the bore's own angle, and a lane of
// floor either side of the walk. The map asks sdVermin of every sample in the
// hall, after the hall's own clutches and slugs, and shade asks verminSkin of
// whatever it hit that is M_LARVA.
//
// One creature to a cell (a maggot is a knot of three), and a cell is a piece of a lane: 7 m of it along the
// hall, as wide as the lane. A lane slides along the hall at its own pace and
// direction (verminLaneSpeed), and takes its cells with it, so the walls are
// never still. The creature keeps inside its cell by 0.5 m, so the cell's
// edge plus that stands in for every neighbour (the way broodHall's slugs and
// clutches are asked). How many: a cell has one when its number is under the
// rot's density, and it grows in as the density passes it; they thicken and
// lengthen with the rot as well.
//
// The frame of a creature is q: x across its lane, y up off the surface (the
// bore's wall, or the floor), z along the lane, nose to +z. On the wall q.x is
// the angle from the lane's middle at the nominal radius of 7 m and q.y is
// 7 - r: so the shapes are the same shapes on the crown as on the floor.
//
// They are built as the animals are. A maggot is twelve rolls, each a disc
// with a rounded rim, creased where two meet; a roach has its shield over the
// front of its wing-cases and a step where one ends, a thigh, a shin and a
// foot to each leg; a centipede is flat plates lapped like tiles; a leech
// holds its fore end up and casts about with it; a tick is a gorged sac with
// its small dark shield and its mouthparts at the front and eight legs
// crowded there. Each is a distance scaled by the bound of what bends it.
//
// What a creature keeps clear of (all in its own frame, at full size):
//   wall:  |x| < 1.6 (the lane is 2 x 2.25 m wide at the wall and narrows by
//          the radius: the 1.6 leaves 0.5 m to its planes), |z| < 3.0 (of 3.5),
//          height off the wall under 1.3 (the shell stands at r = 5.35,
//          for the coat of the black it stands on: verminLift);
//   floor: |x - 3.5| < 0.9 (of 1.2), |z| < 3.0, height under 1.2 over the
//          coat (the box tops at 1.85): so nothing is within 2.6 m of the
//          walk's middle;
//   the wall's lanes end at 1.29 rad either side of straight up: y = 3.6 at
//   the lowest, over the clutches (they stand under 2.8 m);
//   a creature is full size only between z = 9 and 135 and is nothing at 6
//   and 138, so the hall's ends keep their 3 m.
//
// The tag a creature leaves: x is (lane + 0.98 (its own number, one of
// sixteen, + how far across its body the point is, 0..1, a half on its middle
// line) / 16) / 6, so the skin can tell how the lane slid, which one it is and
// where on its back the point lies; y is its kind (0 maggot, 1 roach, 2 leech,
// 3 centipede, 4 tick) plus 0.98 of how far along it the point is (nose = 1).
// What it stands and feels with carries 0 along, and across says which part:
// 0.1 a thigh, 0.3 a shin, 0.5 a foot, 0.7 a feeler, 0.9 a fang or a cercus.

export const verminGlsl = /* glsl */`
  // --- the lanes --------------------------------------------------------------------

  // How fast a lane slides along the hall, metres a second, and which way: the
  // four of the wall are 0..3 across the bore from the left, the floor's two 4 and 5.
  float verminLaneSpeed (float lane) {
    float h = hash11(lane * 5.7 + 1.3);
    return (h < 0.5 ? -1.0 : 1.0) * (0.03 + 0.17 * fract(h * 13.7));
  }

  // A point turned about the vertical by a: the body's own frame.
  vec3 verminYaw (vec3 q, float a) {
    float c = cos(a), s = sin(a);
    return vec3(c * q.x - s * q.z, q.y, s * q.x + c * q.z);
  }

  // Which of them a cell's number makes it: 0 a knot of maggots, 1 a roach, 2
  // a leech, 3 a centipede, 4 a tick.
  float verminKind (float h) {
    return h < 0.27 ? 0.0 : h < 0.5 ? 1.0 : h < 0.72 ? 2.0 : h < 0.88 ? 3.0 : 4.0;
  }

  // --- the creatures ------------------------------------------------------------------
  // Each is in its own frame at its own size (L its length, nose to +z), and
  // gives back a distance scaled by what bends it.

  // Whether what a creature gave back was a leg, a feeler or a fang (1) or its
  // body (0); and how far across its body the point is, 0..1 with a half on
  // its middle line (for a limb: which part of it, as the tag says).
  float gVmLimb;
  float gVmLat;

  // One bone of a leg, from a to b, ra thick at a and rb at b.
  float sdVmBone (vec3 p, vec3 a, vec3 b, float ra, float rb) {
    vec3  pa = p - a, ba = b - a;
    float h  = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
    return length(pa - ba * h) - mix(ra, rb, h);
  }

  // A maggot: twelve rolls, each a disc with a rounded rim, so that it is
  // creased where two of them meet and bulges between; blunt behind, where it
  // breathes, fattest a third of the way up it and tapering to a point before,
  // where its hooks are; flattened where it lies. A wave of squeezing runs
  // forward down it as it hauls itself on, and its fore end lifts and casts
  // about. Its radius is 0.143 L at the most. A roll is exact but for the
  // flattening (0.85); the casting about has a slope of 0.8.
  float sdVmMaggot (vec3 q, float L, float seed) {
    float hl = 0.5 * L;
    float R  = 0.13 * L;
    float t  = clamp(q.z / hl, -1.0, 1.0);
    float w  = smoothstep(0.2, 1.0, t);
    q.x -= 0.16 * L * w * w * sin(gT * 1.1 + seed * 30.0) + 0.03 * L * sin(q.z * 1.7 - gT * 0.9 + seed * 30.0);
    q.y -= 0.1 * L * w * w * (0.5 + 0.5 * sin(gT * 0.7 + seed * 17.0));
    float sg = L / 12.4;
    float fi = clamp(floor(q.z / sg), -6.0, 5.0);
    float nb = q.z > (fi + 0.5) * sg ? 1.0 : -1.0;
    float d  = 1e4;
    // The roll the point is in, and the nearer of its neighbours.
    for (int k = 0; k < 2; k++) {
      float i  = clamp(fi + float(k) * nb, -6.0, 5.0);
      float u  = (i + 6.5) / 12.0;
      float pr = (0.8 + 0.2 * smoothstep(0.0, 0.25, u)) * (1.0 - 0.62 * smoothstep(0.45, 1.0, u)) * (1.0 + 0.1 * sin(TAU * (3.0 * u + gT * 0.45) + seed * 40.0));
      float Ri = R * pr;
      float rr = min(0.7 * sg, 0.8 * Ri);
      vec2  c  = vec2(length(vec2(q.x, (q.y - 0.85 * Ri) / 0.85)) - (Ri - rr), q.z - (i + 0.5) * sg);
      d = smin(d, length(vec2(max(c.x, 0.0), c.y)) - rr, 0.12 * sg);
    }
    gVmLimb = 0.0;
    gVmLat  = 0.5 + 0.5 * clamp(q.x / R, -1.0, 1.0);
    return d * 0.6;
  }

  // A roach: flat and long. The wing-cases over its back, narrowing to the
  // rear; the shield over the front of them, a step higher where it ends; a
  // small head under the shield's front, turned down; two cerci behind. Six
  // legs on a tripod gait (the front and hind of one side with the middle of
  // the other), each a stout thigh out to a knee no higher than its back, a
  // shin down to the surface and a foot along it, the two asked that are on
  // the sample's side and half; two feelers as long as it is, swept out and
  // back and whipping. act is 0 at rest, 1 in a dart. L is its length;
  // nothing of it is further than 0.88 L from 0.15 L over its middle, and
  // past that a ball is all of it. It carries itself low: its back is 0.18 L
  // off the surface and its knees no higher.
  float sdVmRoach (vec3 q, float L, float act, float seed) {
    float bs = length(q - vec3(0.0, 0.15 * L, 0.0)) - 0.88 * L;
    gVmLimb = 0.0;
    gVmLat  = 0.5 + 0.5 * clamp(q.x / (0.23 * L), -1.0, 1.0);
    if (bs > 0.25) return bs;
    float ab = smin(sdEllipsoid(vec3(q.x, q.y - 0.11 * L, q.z), vec3(0.23, 0.066, 0.25) * L),
                    sdEllipsoid(vec3(q.x, q.y - 0.1 * L, q.z + 0.2 * L), vec3(0.185, 0.054, 0.23) * L), 0.05 * L);
    float pn = sdEllipsoid(vec3(q.x, q.y - 0.13 * L, q.z - 0.25 * L), vec3(0.2, 0.048, 0.125) * L);
    float hd = sdEllipsoid(vec3(q.x, q.y - 0.075 * L, q.z - 0.375 * L), vec3(0.075, 0.055, 0.06) * L);
    float bd = smin(smin(ab, pn, 0.012 * L), hd, 0.015 * L) * 0.85;

    vec3  a  = vec3(abs(q.x), q.y, q.z);
    float sd = q.x < 0.0 ? -1.0 : 1.0;
    float ce = sdVmBone(a, vec3(0.05, 0.09, -0.4) * L, vec3(0.13, 0.07, -0.52) * L, 0.016 * L + 0.003, 0.005 * L + 0.003);
    float wv = sin(gT * (2.0 + 7.0 * act) + seed * 50.0 + (sd < 0.0 ? 1.9 : 0.0));
    vec3  f1 = vec3(0.2 + 0.05 * wv, 0.2, 0.62 - 0.03 * wv) * L;
    float an = min(sdVmBone(a, vec3(0.04, 0.09, 0.42) * L, f1, 0.009 * L + 0.004, 0.007 * L + 0.004),
                   sdVmBone(a, f1, vec3(0.46 + 0.08 * wv, 0.12, 0.6 - 0.1 * wv) * L, 0.007 * L + 0.004, 0.003 * L + 0.003));

    // The legs: in the air for the first half of a stride, swung forward; on
    // the surface for the second, where the body goes over it.
    float lg   = 1e4;
    float part = 0.1;
    for (int i = 0; i < 2; i++) {
      float j  = (q.z > 0.0 ? 0.0 : 1.0) + float(i);
      vec3  hp = j < 0.5 ? vec3(0.1, 0.08, 0.24) : j < 1.5 ? vec3(0.13, 0.08, 0.04) : vec3(0.12, 0.08, -0.1);
      vec3  ft = j < 0.5 ? vec3(0.33, 0.0, 0.42) : j < 1.5 ? vec3(0.43, 0.0, -0.08) : vec3(0.36, 0.0, -0.52);
      vec3  to = j < 0.5 ? vec3(0.07, 0.0, 0.06) : j < 1.5 ? vec3(0.08, 0.0, -0.04) : vec3(0.05, 0.0, -0.09);
      float ph = fract(gT * 7.0 + seed * 7.0 + ((abs(j - 1.0) < 0.5 ? -sd : sd) > 0.0 ? 0.0 : 0.5));
      ft.z += 0.2 * act * (ph < 0.5 ? smoothstep(0.0, 1.0, 2.0 * ph) - 0.5 : 1.5 - 2.0 * ph);
      ft.y += 0.1 * act * max(sin(TAU * ph), 0.0) + 0.012;
      vec3  kn = vec3(mix(hp.x, ft.x, 0.6), 0.15, mix(hp.z, ft.z, 0.3));
      float fm = sdVmBone(a, hp * L, kn * L, 0.036 * L + 0.004, 0.022 * L + 0.004);
      float tb = sdVmBone(a, kn * L, ft * L, 0.017 * L + 0.004, 0.011 * L + 0.004);
      float ts = sdVmBone(a, ft * L, (ft + to) * L, 0.009 * L + 0.004, 0.005 * L + 0.003);
      if (fm < lg) { lg = fm; part = 0.1; }
      if (tb < lg) { lg = tb; part = 0.3; }
      if (ts < lg) { lg = ts; part = 0.5; }
    }
    if (an < lg) { lg = an; part = 0.7; }
    if (ce < lg) { lg = ce; part = 0.9; }
    float limbs = lg * 0.7;
    gVmLimb = step(limbs, bd);
    if (gVmLimb > 0.5) gVmLat = part;
    return min(bd, limbs);
  }

  // A leech: long, flat and taper-ended, inching: it stretches and bunches as
  // a wave of thickening goes down it. Its hind sucker, a broad disc, holds
  // the surface; its fore third is up off it, swaying, casting about for
  // whatever is warm, with the small sucker of its mouth at the end. 1.9 to
  // 3.4 m. The casting about has a slope of 0.75, over the 0.68 its thickening had.
  float sdVmLeech (vec3 q, float L, float seed) {
    float inch = 1.0 + 0.2 * sin(gT * 0.9 + seed * 30.0);
    float hl   = 0.5 * L * inch;
    float R    = 0.1 * L;
    float t    = clamp(q.z / hl, -1.0, 1.0);
    float w    = smoothstep(0.25, 1.0, t);
    q.x += 0.03 * L * sin(q.z * 1.4 - gT * 0.7 + seed * 11.0) - 0.1 * L * w * w * sin(gT * 0.8 + seed * 23.0);
    q.y -= 0.085 * L * w * w * (0.6 + 0.4 * sin(gT * 0.55 + seed * 7.0));
    float f  = (1.0 - 0.5 * smoothstep(0.0, 1.0, t)) * (1.0 + 0.2 * sin(q.z * 3.0 - gT * 1.3 + seed * 20.0)) / inch;
    float d  = sdEllipsoid(vec3(q.x / f, (q.y - 0.5 * R) / f, q.z), vec3(R, 0.52 * R, hl)) * f;
    float sk = sdEllipsoid(vec3(q.x, q.y - 0.2 * R, q.z + hl - 0.3 * R), vec3(1.1 * R, 0.25 * R, 0.85 * R));
    float mo = sdEllipsoid(vec3(q.x, q.y - 0.3 * R, q.z - hl + 0.15 * R), vec3(0.46 * R, 0.3 * R, 0.32 * R));
    gVmLimb = 0.0;
    gVmLat  = 0.5 + 0.5 * clamp(q.x / (R * f), -1.0, 1.0);
    return min(smin(d, mo, 0.2 * R), sk) * 0.55;
  }

  // A centipede: a chain of eighteen flat plates, lapped like tiles, that
  // snakes; a pair of legs to each plate, out to a knee over its edge and
  // down splayed back, a beat behind the pair before (two plates' pairs are
  // asked: they reach back over the next); a broad head plate with its fangs
  // curved in under it and two long jointed feelers, and the last pair of
  // legs trailing, thick. 1.7 to 3 m.
  float sdVmCentipede (vec3 q, float L, float seed) {
    float hl = 0.5 * L;
    q.x -= 0.08 * L * sin(q.z * 2.2 - gT * 3.2 + seed * 40.0);
    float sg = L / 18.0;
    float li = clamp(floor(q.z / sg), -9.0, 8.0);
    vec3  s  = vec3(q.x, q.y - 0.045 * L, q.z - (li + 0.5) * sg);
    // A plate is a little higher at its hind edge, where it laps the next: a shear of 0.1.
    float d  = (sdBox(vec3(s.x, s.y + 0.1 * s.z, s.z), vec3(0.05, 0.012, 0.0165) * L) - 0.011 * L) * 0.8;
    float lg   = 1e4;
    float part = 0.3;
    for (int i = 0; i < 2; i++) {
      float pl = min(li + float(i), 8.0);
      float tl = step(pl, -8.5);
      float sw = sin(gT * 11.0 - pl * 0.8 + (q.x < 0.0 ? PI : 0.0)) * 0.05 * L;
      vec3  l  = vec3(abs(q.x), q.y, q.z - (pl + 0.5) * sg);
      vec3  kn = vec3(0.125 * L, 0.078 * L, 0.3 * sw - (0.02 + 0.08 * tl) * L);
      vec3  ft = vec3((0.2 - 0.1 * tl) * L, 0.0, sw - (0.06 + 0.2 * tl) * L);
      float th = sdVmBone(l, vec3(0.045 * L, 0.045 * L, 0.0), kn, (0.011 + 0.008 * tl) * L + 0.004, (0.008 + 0.006 * tl) * L + 0.004);
      float sh = sdVmBone(l, kn, ft, (0.007 + 0.006 * tl) * L + 0.004, (0.003 + 0.003 * tl) * L + 0.003);
      if (th < lg) { lg = th; part = 0.1; }
      if (sh < lg) { lg = sh; part = 0.3; }
    }
    float hd = (sdBox(vec3(q.x, q.y - 0.045 * L, q.z - hl - 0.022 * L), vec3(0.05, 0.012, 0.03) * L) - 0.016 * L) * 0.8;
    vec3  e  = vec3(abs(q.x), q.y, q.z);
    float fw = 0.02 * L * sin(gT * 5.0 + seed * 9.0 + (q.x < 0.0 ? 2.0 : 0.0));
    vec3  fm = vec3(0.11 * L + 0.5 * fw, 0.1 * L, hl + 0.14 * L);
    float fe = min(sdVmBone(e, vec3(0.03 * L, 0.05 * L, hl + 0.05 * L), fm, 0.008 * L + 0.004, 0.006 * L + 0.004),
                   sdVmBone(e, fm, vec3(0.19 * L + fw, 0.04 * L, hl + 0.24 * L), 0.006 * L + 0.004, 0.002 * L + 0.003));
    float fg = sdVmBone(e, vec3(0.05 * L, 0.03 * L, hl + 0.01 * L), vec3(0.012 * L, 0.02 * L, hl + 0.075 * L), 0.014 * L + 0.003, 0.004 * L + 0.003);
    if (fe < lg) { lg = fe; part = 0.7; }
    if (fg < lg) { lg = fg; part = 0.9; }
    float limbs = lg * 0.7;
    float body  = min(d, hd);
    gVmLimb = step(limbs, body);
    gVmLat  = gVmLimb > 0.5 ? part : 0.5 + 0.5 * clamp(q.x / (0.061 * L), -1.0, 1.0);
    return min(body, limbs) * 0.9;
  }

  // A tick, gorged: a sac the shape of a bean, taut, longer than it is wide
  // and widest behind its middle, that swells and slackens as it breathes; at
  // its front the small hard shield it had before it fed, and the mouthparts
  // out ahead of that, turned down; and eight legs, four a side, crowded
  // under the front third of it, too small for what it has become (the two
  // nearest the sample are asked). R is the sac's half-width, 0.4 to 0.6 m;
  // nothing of it is further than 1.5 R from its middle.
  float sdVmTick (vec3 q, float R, float seed) {
    float pu = 1.0 + 0.05 * sin(gT * 1.6 + seed * 30.0);
    float d  = sdEllipsoid(vec3(q.x, q.y - 0.6 * R, q.z + 0.12 * R), vec3(0.92, 0.6, 1.2) * R * pu);
    d = smin(d, sdEllipsoid(vec3(q.x, q.y - 0.5 * R, q.z - 0.6 * R), vec3(0.62, 0.42, 0.62) * R), 0.3 * R);
    float sc = sdEllipsoid(vec3(q.x, q.y - 0.56 * R, q.z - 0.98 * R), vec3(0.4, 0.2, 0.3) * R);
    d = smin(d, sc, 0.06 * R) * 0.85;
    vec3  l  = vec3(abs(q.x), q.y, q.z);
    float lg = sdVmBone(l, vec3(0.0, 0.42 * R, 1.2 * R), vec3(0.03 * R, 0.24 * R, 1.42 * R), 0.085 * R, 0.04 * R);
    float part = 0.9;
    lg = min(lg, sdVmBone(l, vec3(0.1 * R, 0.4 * R, 1.2 * R), vec3(0.13 * R, 0.27 * R, 1.38 * R), 0.045 * R, 0.03 * R));
    float fi = clamp(floor((0.93 * R - q.z) / (0.24 * R)), 0.0, 2.0);
    for (int i = 0; i < 2; i++) {
      float j  = min(fi + float(i), 3.0);
      float hz = (0.9 - 0.22 * j) * R;
      float st = 0.05 * R * sin(gT * 2.1 + seed * 13.0 + j * 1.7 + (q.x < 0.0 ? 2.4 : 0.0));
      vec3  kn = vec3((0.95 + 0.08 * j) * R, 0.42 * R, hz + (0.36 - 0.3 * j) * R + 0.5 * st);
      vec3  ft = vec3((1.16 + 0.07 * j) * R, 0.0, hz + (0.52 - 0.42 * j) * R + st);
      float th = sdVmBone(l, vec3(0.45 * R, 0.25 * R, hz), kn, 0.07 * R, 0.05 * R);
      float sh = sdVmBone(l, kn, ft, 0.045 * R, 0.022 * R);
      if (th < lg) { lg = th; part = 0.1; }
      if (sh < lg) { lg = sh; part = 0.3; }
    }
    lg *= 0.7;
    gVmLimb = step(lg, d);
    gVmLat  = gVmLimb > 0.5 ? part : 0.5 + 0.5 * clamp(q.x / (0.92 * R), -1.0, 1.0);
    return min(d, lg);
  }

  // --- a cell's creature --------------------------------------------------------------

  // The creature of one cell, at q in its frame (x across, y up off the
  // surface, z along the lane) in a cell of ci along the lane, which slides at
  // sp; wall is 1 on the bore and 0 on the floor, where there is a lane's
  // width less to spare. 1e4 when the cell is empty. tag is left holding what
  // verminSkin reads.
  float verminCreature (vec3 q, float lane, float ci, float sp, float wall, out vec2 tag) {
    tag = vec2(0.0);
    vec2  key = vec2(ci + 0.37, lane * 7.0 + 1.9);
    float h1  = hash21(key + 3.7);
    float h2  = hash21(key + 41.3);
    float h3  = hash21(key + 17.9);
    float h4  = hash21(key + 71.1);

    // How many, from the rot: a cell has one when its number is under the
    // density, and it grows in as the density comes by. And none near the
    // hall's ends: where this one is now, at the hall's metres.
    float dens = 0.15 + 0.8 * uRot.x;
    float zw   = (ci + 0.5) * 7.0 - gT * sp;
    float gs   = smoothstep(0.0, 0.12, dens - h1) * smoothstep(6.0, 9.0, zw) * (1.0 - smoothstep(135.0, 138.0, zw));
    if (gs < 0.03) return 1e4;

    float sz = (0.55 + 0.45 * h3) * (0.62 + 0.38 * uRot.x);
    float g  = gs * mix(0.85, 1.0, wall);
    float yaw = wall * 0.2 * sin(gT * 0.31 + h4 * 20.0);
    float face = sp > 0.0 ? 1.0 : -1.0;
    vec3  s;
    float dd;
    float u;
    float lat  = 0.5;
    float kind = verminKind(h2);
    if (kind < 0.5) {
      // A knot of three, each hauling itself back and forth across the others
      // and casting about with its fore end; smaller on the floor, where the
      // lane is narrower.
      dd   = 1e4;
      u    = 0.0;
      float k0 = mix(0.5, 1.0, wall);
      for (int k = 0; k < 3; k++) {
        float fk = float(k);
        float hk = fract(h4 * 7.3 + fk * 0.37);
        float L  = g * (0.9 + 1.3 * sz) * (0.75 + 0.35 * hk) * mix(0.7, 1.0, wall);
        vec3  sk = vec3(q.x - (fk - 1.0) * 0.42 * g * (1.0 + sz) * k0, q.y, face * (q.z - (hk - 0.5) * 0.8 * g - 0.4 * g * sin(gT * 0.45 + hk * 30.0)));
        sk = verminYaw(sk, ((hk - 0.5) * 1.2 + wall * 0.2 * sin(gT * 0.31 + hk * 20.0)) * k0);
        float dk = sdVmMaggot(sk, L, hk);
        if (dk < dd) { dd = dk; u = 0.5 + sk.z / L; lat = gVmLat; }
      }
      gVmLimb = 0.0;
    }
    else if (kind < 1.5) {
      // It stands, feelers going; then darts: forward, a stop, a turn on the
      // spot that its legs walk round, and a dart back.
      float L  = g * (0.6 + 1.1 * sz) * mix(0.68, 1.0, wall);
      float ph = gT * (0.2 + 0.14 * h4) + h3 * 9.0;
      float n  = mod(floor(ph), 2.0);
      float fr = fract(ph);
      float mv = smoothstep(0.0, 0.12, fr);
      float yw = PI * (1.0 + n + smoothstep(0.5, 0.6, fr));
      float act = smoothstep(0.0, 0.02, fr) * (1.0 - smoothstep(0.1, 0.14, fr)) + 0.7 * smoothstep(0.49, 0.51, fr) * (1.0 - smoothstep(0.59, 0.62, fr));
      s = verminYaw(vec3(q.x, q.y, q.z - 0.4 * L * cos(PI * (n + mv))), yw);
      dd  = sdVmRoach(s, L, act, h4);
      u   = 0.5 + s.z / (0.9 * L);
      lat = gVmLat;
    }
    else if (kind < 2.5) {
      float L = g * (1.1 + 2.3 * sz);
      s = vec3(q.x - wall * 0.3 * g * sin(gT * 0.19 + h1 * 30.0), q.y, face * (q.z - 0.3 * g * sin(gT * 0.4 + h4 * 30.0)));
      s = verminYaw(s, yaw);
      dd  = sdVmLeech(s, L, h4);
      u   = 0.5 + s.z / (L * (1.0 + 0.2 * sin(gT * 0.9 + h4 * 30.0)));
      lat = gVmLat;
    }
    else if (kind < 3.5) {
      float L = g * (1.0 + 2.0 * sz);
      s = vec3(q.x - wall * 0.2 * g * sin(gT * 0.27 + h1 * 30.0), q.y, face * (q.z - 0.5 * g * sin(gT * 0.6 + h4 * 30.0)));
      s = verminYaw(s, yaw);
      dd  = sdVmCentipede(s, L, h4);
      u   = 0.5 + s.z / L;
      lat = gVmLat;
    }
    else {
      float R = g * (0.3 + 0.3 * sz);
      s = vec3(q.x, q.y, face * (q.z - 0.3 * g * sin(gT * 0.3 + h4 * 30.0)));
      dd  = sdVmTick(s, R, h4);
      u   = 0.5 + (s.z + 0.12 * R) / (2.9 * R);
      lat = gVmLat;
    }
    // What it stands and feels with is told apart: its u is 0, and a body's never is.
    tag = vec2((lane + 0.98 * (floor(h4 * 15.99) + clamp(lat, 0.02, 0.98)) / 16.0) / 6.0, kind + 0.98 * (gVmLimb > 0.5 ? 0.0 : clamp(u, 0.01, 1.0)));
    return dd;
  }

  // --- the map ----------------------------------------------------------------------

  // How far the black has swollen the surface a creature stands on at c, the
  // middle of its cell (goo.ts): it stands on the coat, not in it.
  float verminLift (vec3 c) {
#ifndef LITE
    if (uRot.x > GOO_FROM) return gooThick(c, gooField(c));
#endif
    return 0.0;
  }

  // The hall's vermin, joined to what the hall already holds. p is the world's
  // point, z metres into the hall's band, d the distance so far.
  //
  // Two places they live: the wall and crown (the bore's own angle, four lanes of
  // 0.645 rad from -1.29 to 1.29 about straight up, off the clutches) and a lane of
  // floor a side. Anywhere else the distance to those places, plus what a creature
  // keeps clear of their edges, stands in for all of them.
  float sdVermin (vec3 p, float z, float d) {
    vec2  rv = vec2(p.x, p.y - 1.6);
    float r  = length(rv);
    float dv = 1e4;
    vec2  tg;
    float dw;

    // The wall. Under 5.0 m from the bore's axis the shell the creatures keep
    // 5.35 m or more from (1.3 m off the wall, on a coat of the black a third
    // of a metre thick at most) is all there is.
    if (r < 5.0) dv = 5.35 - r;
    else {
      float th  = atan(rv.x, rv.y);
      float ath = abs(th);
      if (ath > 1.29) dv = r * sin(min(ath - 1.29, 1.5)) + 0.5;
      else {
        float j   = min(floor((th + 1.29) / 0.645), 3.0);
        float sp  = verminLaneSpeed(j);
        float zs  = z + gT * sp;
        float ci  = floor(zs / 7.0);
        float b   = zs - (ci + 0.5) * 7.0;
        float thc = (j + 0.5) * 0.645 - 1.29;
        float dth = th - thc;
        dv = min(r * sin(max(0.3225 - abs(dth), 0.0)), 3.5 - abs(b)) + 0.5;
        // Its scale along the wall is r / 7 of the frame's: 0.76 at the shell.
        float up = verminLift(vec3(7.0 * sin(thc), 1.6 + 7.0 * cos(thc), p.z - b));
        dw = verminCreature(vec3(dth * 7.0, 7.0 - r - up, b), j, ci, sp, 1.0, tg) * 0.74;
        if (dw < d) { d = dw; gMat = M_LARVA; gTag = tg; gLive = 1.0; }
      }
    }

    // The floor: a lane 2.4 m wide a side, 2.3 to 4.7 m from the middle, under 1.85 m.
    float ax = abs(p.x);
    vec2  fb = vec2(abs(ax - 3.5) - 1.2, p.y - 1.85);
    if (max(fb.x, fb.y) > 0.0) dv = min(dv, length(max(fb, 0.0)) + 0.3);
    else {
      float sx = p.x < 0.0 ? -1.0 : 1.0;
      float j  = 4.0 + step(0.0, p.x);
      float sp = verminLaneSpeed(j);
      float zs = z + gT * sp;
      float ci = floor(zs / 7.0);
      float b  = zs - (ci + 0.5) * 7.0;
      dv = min(dv, min(-fb.x + 0.3, 3.5 - abs(b) + 0.5));
      float up = verminLift(vec3(sx * 3.5, 0.0, p.z - b));
      dw = verminCreature(vec3(p.x - sx * 3.5, p.y - up, b), j, ci, sp, 0.0, tg);
      if (dw < d) { d = dw; gMat = M_LARVA; gTag = tg; gLive = 1.0; }
    }
    return min(d, dv);
  }

  // --- the skin ----------------------------------------------------------------------

  // The skin of one of them (M_LARVA) at p, seen along rd, facing n; tag is
  // what the map left in gTag. Fills what shade lights: its colour, how wet it
  // is, and what it gives off.
  //
  // What is soft is seen into. Where the ray crosses most of the body (n faces
  // the eye) the skin lets most through and what is under it shows: a dark
  // gut, or blood, a way under along the ray, so it slides against the skin as
  // the walk goes by; at the rim the ray only grazes the skin, which is pale
  // and brighter. What is shelled is not: it is its own colour, lacquered,
  // and drawn as the animal is marked, by where along and across its back the
  // point is. A little of the clutches' green has got into all of them and
  // comes out again, and the hall's air lights them from its middle.
  void verminSkin (vec3 p, vec3 rd, vec3 n, vec2 tag, inout vec3 base, inout float gloss, inout vec3 glow) {
    float lane = floor(tag.x * 6.0);
    float pk   = fract(tag.x * 6.0) / 0.98 * 16.0;
    float rnd  = floor(pk) / 16.0;
    float lat  = fract(pk);
    float kind = floor(tag.y + 0.001);
    float u    = sat((tag.y - kind) / 0.98);
    // How far from its middle line toward its side the point is, 0..1.
    float ax   = abs(lat - 0.5) * 2.0;
    // Fixed to the body, which rides its lane.
    vec3  pb   = vec3(p.x, p.y, p.z + gT * verminLaneSpeed(lane));

    float ndv   = sat(dot(n, -rd));
    float thick = ndv * ndv * (3.0 - 2.0 * ndv);
    float rim   = 1.0 - ndv;
    float rim3  = rim * rim * rim;
    float live  = 0.75 + 0.25 * sin(gT * 1.1 + rnd * 31.0);

    // What lies a way under the skin along the ray, and the veins in it.
    vec3  deep  = pb + rd * (0.1 + 0.4 * thick);
    float gut   = smoothstep(0.38, 0.74, vnoise3(deep * vec3(2.2, 2.2, 0.9) + rnd * 40.0));
    float vein  = 1.0 - smoothstep(0.0, 0.03, abs(vnoise3(pb * 3.6 + rnd * 17.0) - 0.5));
    float fine  = vnoise3(pb * 9.0 + rnd * 5.0);
    float mott  = vnoise3(pb * 2.7 + rnd * 23.0);

    vec3  skin   = vec3(0.6, 0.55, 0.4);
    vec3  inside = vec3(0.04, 0.03, 0.015);
    vec3  tint   = vec3(0.8, 0.9, 0.6);
    float seams  = 1.0;
    float organ  = gut * (0.3 + 0.7 * thick);
    float sub    = 1.0;
    // What is shelled is not seen into: its colour is its own, and it shines.
    float shell  = 0.0;
    // What it stands and feels with (verminCreature leaves its u at 0, and which part across).
    float limb   = step(tag.y - kind, 0.004);
    gloss = 0.88;

    if (kind < 0.5) {
      // A maggot: cream, and seen into. Each roll is paler on its crown and
      // dark in the crease; under the skin the fat lies in pale lobes along
      // its flanks, the gut is a dark line that wanders down its back, and
      // two silver windpipes run its length from the brown plates it breathes
      // by on its blunt end; in its point, the black hooks.
      float f  = fract((u - 0.5) * 12.4);
      float cr = min(f, 1.0 - f);
      seams = smoothstep(0.0, 0.17, cr);
      skin  = vec3(0.78, 0.71, 0.56) * (0.85 + 0.3 * fine);
      float fat = smoothstep(0.42, 0.7, vnoise3(pb * 6.0 + rnd * 9.0)) * smoothstep(0.15, 0.6, ax);
      skin  = mix(skin, vec3(0.93, 0.89, 0.77), 0.55 * fat);
      float gl  = (lat - 0.5 - 0.07 * sin(u * 11.0 + rnd * 30.0)) / (0.06 + 0.09 * exp(-(u - 0.4) * (u - 0.4) / 0.03));
      organ = max(0.6 * organ, exp(-gl * gl) * smoothstep(0.08, 0.2, u) * smoothstep(0.92, 0.75, u) * (0.6 + 0.4 * mott));
      float tr  = (1.0 - smoothstep(0.0, 0.035, abs(ax - mix(0.4, 0.14, u)))) * step(0.04, u) * step(u, 0.9);
      skin  = mix(skin, vec3(0.97, 0.97, 0.92), 0.4 * tr);
      skin  = mix(skin, vec3(0.035, 0.022, 0.018), smoothstep(0.945, 0.975, u) * (1.0 - smoothstep(0.1, 0.2, abs(ax - 0.28 * (1.0 - u) / 0.055))));
      skin  = mix(skin, vec3(0.26, 0.13, 0.05), (1.0 - smoothstep(0.03, 0.06, u)) * (1.0 - smoothstep(0.12, 0.2, abs(ax - 0.36))));
      tint  = vec3(0.9, 0.85, 0.7);
      gloss = 0.93;
    }
    else if (kind < 1.5) {
      // A roach: mahogany, lacquered. The wing-cases darkest down the middle,
      // where the body is under them, and clear amber toward their edges,
      // veined in a fan from the shoulders, with the seam where the left lies
      // on the right; the shield over its head pale, with a dark mask of two
      // lobes on its disc; the head black. Its legs redder, the shins dark
      // where their spines are, its feelers ringed.
      float pron = smoothstep(0.625, 0.64, u) * (1.0 - smoothstep(0.895, 0.91, u));
      float head = smoothstep(0.9, 0.915, u);
      vec3  wing = mix(vec3(0.085, 0.03, 0.012), vec3(0.3, 0.115, 0.035), smoothstep(0.1, 0.95, ax)) * (0.8 + 0.4 * fine);
      float fan  = fract(ax * (7.0 + 5.0 * u) + 1.5 * u + rnd);
      float vn2  = 1.0 - smoothstep(0.0, 0.3, abs(fan - 0.5) * 2.0);
      wing  = mix(wing, wing * 1.9 + 0.01, 0.4 * vn2 * (0.4 + 0.6 * mott));
      wing *= 1.0 - 0.7 * (1.0 - smoothstep(0.0, 0.035, abs(lat - 0.5 + 0.1 * (0.63 - u))));
      seams = 1.0;
      float pu   = (u - 0.765) / 0.135;
      float mask = 1.0 - smoothstep(0.7, 1.0, min(length(vec2(pu * 0.95 + 0.1, (ax - 0.34) / 0.3)), length(vec2(pu * 1.3 + 0.45, ax / 0.3))) + 0.25 * (mott - 0.5));
      vec3  shld = mix(vec3(0.5, 0.33, 0.12), vec3(0.1, 0.036, 0.014), mask) * (0.85 + 0.3 * fine);
      shld *= 0.6 + 0.4 * smoothstep(-1.0, -0.8, pu);
      skin  = mix(mix(wing, shld, pron), vec3(0.03, 0.014, 0.008), head);
      if (limb > 0.5) {
        float band = 0.5 + 0.5 * sin(dot(pb, vec3(23.0, 31.0, 27.0)));
        skin = vec3(0.24, 0.085, 0.03) * (0.7 + 0.6 * fine);
        skin = mix(skin, vec3(0.07, 0.025, 0.01), step(0.2, lat) * step(lat, 0.4) * smoothstep(0.55, 0.8, vnoise3(pb * 14.0)));
        skin = mix(skin, skin * (0.55 + 0.6 * band), step(0.6, lat) * step(lat, 0.8));
      }
      inside = vec3(0.02, 0.01, 0.005);
      tint   = vec3(1.0, 0.6, 0.3);
      shell  = 1.0;
      sub    = 0.15;
      gloss  = mix(0.97, 0.82, limb);
    }
    else if (kind < 2.5) {
      // A leech: olive black and slick, ringed finely, five rings to a
      // segment; down its back two rust-red stripes a side, broken at every
      // segment by black, and a yellow edge along each flank; its suckers pale.
      float f  = fract(u * 95.0);
      seams = 0.72 + 0.28 * smoothstep(0.0, 0.5, min(f, 1.0 - f) * 2.0);
      float st  = max(1.0 - smoothstep(0.035, 0.085, abs(ax - 0.27 - 0.03 * (mott - 0.5))), 0.75 * (1.0 - smoothstep(0.03, 0.07, abs(ax - 0.6))));
      float brk = smoothstep(0.1, 0.25, fract(u * 19.0 + 0.3 * fine)) * (1.0 - smoothstep(0.8, 0.95, fract(u * 19.0 + 0.3 * fine))) * (0.55 + 0.45 * mott);
      skin   = mix(vec3(0.035, 0.045, 0.022), vec3(0.085, 0.1, 0.04), mott) * (0.8 + 0.4 * fine);
      skin   = mix(skin, vec3(0.6, 0.2, 0.035) * (0.7 + 0.5 * fine), st * brk);
      skin   = mix(skin, vec3(0.5, 0.4, 0.1), smoothstep(0.84, 0.97, ax) * 0.8);
      skin   = mix(skin, vec3(0.45, 0.4, 0.3), max(smoothstep(0.965, 0.99, u), 1.0 - smoothstep(0.012, 0.03, u)) * 0.6);
      inside = vec3(0.025, 0.012, 0.03);
      tint   = vec3(0.7, 0.8, 0.9);
      sub    = 0.4;
      gloss  = 0.96;
    }
    else if (kind < 3.5) {
      // A centipede: plates of a dark bottle green, each paler along its hind
      // edge and its sides, with the two fine furrows that run down them all;
      // the head and the plate behind it a rusty orange, and the last plates
      // too; legs the yellow of old bone, darker toward the foot, and feelers
      // of rust.
      float f  = fract(u * 18.0);
      seams = 0.5 + 0.5 * smoothstep(0.0, 0.1, min(f, 1.0 - f));
      skin   = mix(vec3(0.03, 0.05, 0.04), vec3(0.075, 0.1, 0.06), mott);
      skin   = mix(skin, vec3(0.2, 0.2, 0.09), max((1.0 - smoothstep(0.0, 0.22, f)) * 0.7, smoothstep(0.75, 1.0, ax) * 0.8));
      skin  *= 1.0 - 0.45 * (1.0 - smoothstep(0.02, 0.06, abs(ax - 0.24)));
      skin   = mix(skin, vec3(0.5, 0.13, 0.03), max(smoothstep(0.885, 0.9, u), 1.0 - smoothstep(0.1, 0.12, u)));
      skin  *= 0.85 + 0.3 * fine;
      if (limb > 0.5) {
        skin = mix(vec3(0.68, 0.45, 0.13), vec3(0.4, 0.2, 0.05), step(0.2, lat) * step(lat, 0.4) * 0.6) * (0.8 + 0.3 * fine);
        skin = mix(skin, vec3(0.5, 0.15, 0.04), step(0.6, lat) * step(lat, 0.8));
        skin = mix(skin, vec3(0.1, 0.02, 0.01), step(0.8, lat));
      }
      inside = vec3(0.03, 0.015, 0.005);
      tint   = vec3(1.0, 0.8, 0.4);
      shell  = 1.0;
      sub    = 0.2;
      gloss  = 0.93;
    }
    else {
      // A tick, gorged: the sac grey as putty and tight, finely wrinkled
      // across, the dark of the blood in it showing through, and a great deal
      // of it; a groove a little in from its edge all the way round, and its
      // hind edge cut into festoons. At its front the shield it had before it
      // fed, small, hard and dark, pale-marked; and its mouthparts and legs a
      // dark red-brown, paler at the joints. It beats.
      float wr  = 0.5 + 0.5 * sin(u * 170.0 + 9.0 * mott);
      float gr  = 1.0 - smoothstep(0.015, 0.045, abs(ax - 0.8 + 0.25 * (u - 0.4) * (u - 0.4)));
      float fes = (1.0 - smoothstep(0.0, 0.12, abs(fract(lat * 9.0) - 0.5))) * (1.0 - smoothstep(0.1, 0.22, u));
      skin   = mix(vec3(0.24, 0.24, 0.19), vec3(0.47, 0.44, 0.33), mott) * (0.88 + 0.12 * wr) * (0.8 + 0.4 * fine);
      skin  *= 1.0 - 0.5 * max(gr, fes);
      float sc  = smoothstep(0.8, 0.82, u + 0.1 * ax * ax);
      vec3  scu = mix(vec3(0.12, 0.045, 0.02), vec3(0.5, 0.42, 0.3), smoothstep(0.55, 0.7, vnoise3(pb * 7.0 + rnd * 3.0)) * 0.7);
      skin   = mix(skin, scu, sc);
      skin   = mix(skin, vec3(0.13, 0.045, 0.02) * (0.6 + 0.9 * smoothstep(0.4, 0.7, vnoise3(pb * 9.0))), limb);
      inside = vec3(0.14, 0.012, 0.02);
      tint   = vec3(0.9, 0.7, 0.8);
      organ  = 0.5 * smoothstep(0.3, 0.62, vnoise3(deep * 2.6 + rnd * 40.0)) * (0.4 + 0.6 * thick) * (1.0 - limb) * (1.0 - sc);
      shell  = max(sc, limb);
      sub    = 0.5 - 0.3 * shell;
      gloss  = mix(0.72, 0.95, shell);
      live   = 0.7 + 0.3 * sin(gT * 1.6 + rnd * 30.0);
    }

    // Pale at the rim and darker where the gut shows through; veined; seamed.
    // A shell is none of that: it is its own colour, creased.
    base  = skin * mix(0.48 + 0.45 * rim, 1.0, max(shell, step(3.5, kind) * 0.6));
    base  = mix(base, inside, 0.8 * organ * (1.0 - shell));
    base  = mix(base, vec3(0.2, 0.04, 0.05), 0.5 * vein * (1.0 - organ) * (1.0 - shell));
    base *= 0.55 + 0.45 * seams;
    // What the clutches' light has got into it and comes out again: little, most at the rim, and its own colour more than theirs.
    glow += mix(GEL, tint * 0.5, 0.75) * (0.03 + 0.08 * thick * (1.0 - 0.8 * organ) + 0.15 * rim3) * live * sub * (0.6 + 0.5 * uRot.x);
    // And the hall's own air, which the clutches have filled: its light is on
    // them from the middle of the bore, low down, so the side of each that is
    // turned to the walk is the lit one, and what is wet has a glint of it.
    vec3  mid  = normalize(vec3(-p.x, 0.6 - p.y, 0.0) + vec3(0.0, 1e-3, 0.0));
    float fill = 0.5 + 0.5 * dot(n, mid);
    float wet  = pow(max(dot(reflect(rd, n), mid), 0.0), mix(10.0, 70.0, sat((gloss - 0.7) / 0.27)));
    glow += (base * fill * fill * 0.22 + 0.2 * wet * (gloss - 0.6)) * mix(GEL, vec3(0.7, 0.85, 0.75), 0.5) * (0.6 + 0.5 * uRot.x);
  }
`

// perf: map-side, a sample in the hall pays one length, one comparison and one
// box distance when it is more than 0.4 m from the walls' shell and the floor's
// box (the middle of the bore: nothing else). Near the wall it adds an atan, a
// lane's hash, the black's field once for the coat the creature stands on
// (verminLift: from the first tenth of the rot, and never on the light build)
// and one creature: four hashes, then a roach is a ball until a sample is
// within a quarter metre of it and then four ellipsoids, two legs of three
// bones, two feeler bones and a cercus; a knot of maggots six rolls (two
// lengths each); a centipede two boxes, two pairs of legs, two feeler bones
// and a fang; a tick four ellipsoids, two legs of two bones and its
// mouthparts; a leech three ellipsoids; with a few sines, scaled by 0.55 to
// 0.9 of what bends them. An empty cell stops after the hashes. Shading adds
// four noises (veins, gut, a mottle and a fine one) and one or two more for
// what marks each kind; a clutch's skin is the model.
