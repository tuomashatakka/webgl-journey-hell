// What crawls the brood hall: its floor, its walls and its crown.
//
// Maggots as fat as a thigh, roaches, leeches, centipedes and bloated ticks,
// sludging over everything the clutches light: the bore's walls and crown in
// four lanes of the bore's own angle, and a lane of floor either side of the
// walk. The map asks sdVermin of every sample in the hall, after the hall's own
// clutches and slugs, and shade asks verminSkin of whatever it hit that is
// M_LARVA.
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
// The tag a creature leaves: x is (lane + its own random 0..0.98) / 6, so the
// skin can tell how the lane slid and which one it is; y is its kind (0 maggot,
// 1 roach, 2 leech, 3 centipede, 4 tick) plus 0.98 of how far along it the
// point is (nose = 1; a tick is 0 at its foot and 1 at its crown).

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

  // --- the creatures ------------------------------------------------------------------
  // Each is in its own frame at its own size (L its length, nose to +z), and
  // gives back a distance scaled by what bends it.

  // Whether what a creature gave back was a leg, a feeler or a fang (1) or its body (0).
  float gVmLimb;

  // A maggot: pointed before, where its hooks are, and blunt behind, where it
  // breathes; twelve rings, a wave of squeezing running forward down it as it
  // hauls itself on, and its fore end lifting and casting about. Its radius
  // is 0.13 L, and the rings are a ripple whose slope is under 0.45.
  float sdVmMaggot (vec3 q, float L, float seed) {
    float hl = 0.5 * L;
    float R  = 0.13 * L;
    float t  = clamp(q.z / hl, -1.0, 1.0);
    float w  = smoothstep(0.2, 1.0, t);
    q.x -= 0.16 * L * w * w * sin(gT * 1.1 + seed * 30.0) + 0.03 * L * sin(q.z * 1.7 - gT * 0.9 + seed * 30.0);
    q.y -= 0.1 * L * w * w * (0.5 + 0.5 * sin(gT * 0.7 + seed * 17.0));
    float u  = 0.5 + 0.5 * t;
    float f  = (1.0 - 0.62 * smoothstep(0.35, 1.0, t)) * (1.0 + 0.1 * sin(TAU * (3.0 * u + gT * 0.45) + seed * 40.0));
    float d  = sdEllipsoid(vec3(q.x / f, (q.y - 0.85 * R) / f, q.z), vec3(R, 0.85 * R, hl)) * f;
    d += 0.045 * R * cos(TAU * 12.0 * u);
    gVmLimb = 0.0;
    return d * 0.6;
  }

  // A roach: a shield over its head, the wing-cases over the rest, a small
  // head under the shield's rim and two cerci behind; six legs on a tripod
  // gait (the front and hind of one side with the middle of the other), each
  // out to a knee at the height of its back and down to the surface, the two
  // asked that are on the sample's side and half; two feelers as long as it
  // is, swept out and back and whipping. act is 0 at rest, 1 in a dart. L is
  // its length; nothing of it is further than 0.88 L from 0.15 L over its
  // middle, and past that a ball is all of it.
  float sdVmRoach (vec3 q, float L, float act, float seed) {
    float bs = length(q - vec3(0.0, 0.15 * L, 0.0)) - 0.88 * L;
    gVmLimb = 0.0;
    if (bs > 0.25) return bs;
    float ab = sdEllipsoid(vec3(q.x, q.y - 0.16 * L, q.z + 0.04 * L), vec3(0.21, 0.07, 0.34) * L);
    float pn = sdEllipsoid(vec3(q.x, q.y - 0.17 * L, q.z - 0.24 * L), vec3(0.19, 0.055, 0.12) * L);
    float hd = sdEllipsoid(vec3(q.x, q.y - 0.12 * L, q.z - 0.37 * L), vec3(0.065, 0.055, 0.06) * L);
    float bd = smin(smin(ab, pn, 0.025 * L), hd, 0.02 * L) * 0.85;

    vec3  a  = vec3(abs(q.x), q.y, q.z);
    float sd = q.x < 0.0 ? -1.0 : 1.0;
    float ce = sdCapsule(a, vec3(0.04, 0.14, -0.34) * L, vec3(0.1, 0.11, -0.46) * L, 0.012 * L + 0.003);
    float wv = sin(gT * (2.0 + 7.0 * act) + seed * 50.0 + (sd < 0.0 ? 1.9 : 0.0));
    vec3  f1 = vec3(0.2 + 0.05 * wv, 0.27, 0.62 - 0.03 * wv) * L;
    float an = min(sdCapsule(a, vec3(0.04, 0.16, 0.42) * L, f1, 0.008 * L + 0.004),
                   sdCapsule(a, f1, vec3(0.5 + 0.08 * wv, 0.2, 0.46 - 0.1 * wv) * L, 0.006 * L + 0.003));

    // The legs: in the air for the first half of a stride, swung forward; on
    // the surface for the second, where the body goes over it.
    float lg = 1e4;
    for (int i = 0; i < 2; i++) {
      float j  = (q.z > 0.0 ? 0.0 : 1.0) + float(i);
      vec3  hp = j < 0.5 ? vec3(0.1, 0.14, 0.24) : j < 1.5 ? vec3(0.13, 0.14, 0.02) : vec3(0.12, 0.14, -0.12);
      vec3  ft = j < 0.5 ? vec3(0.4, 0.0, 0.5) : j < 1.5 ? vec3(0.56, 0.0, -0.02) : vec3(0.46, 0.0, -0.6);
      float ph = fract(gT * 7.0 + seed * 7.0 + ((abs(j - 1.0) < 0.5 ? -sd : sd) > 0.0 ? 0.0 : 0.5));
      ft.z += 0.2 * act * (ph < 0.5 ? smoothstep(0.0, 1.0, 2.0 * ph) - 0.5 : 1.5 - 2.0 * ph);
      ft.y += 0.1 * act * max(sin(TAU * ph), 0.0);
      vec3  kn = vec3(mix(hp.x, ft.x, 0.55), 0.24, mix(hp.z, ft.z, 0.4));
      lg = min(lg, min(sdCapsule(a, hp * L, kn * L, 0.024 * L + 0.004), sdCapsule(a, kn * L, ft * L, 0.017 * L + 0.004)));
    }
    float limbs = min(min(lg, an), ce) * 0.7;
    gVmLimb = step(limbs, bd);
    return min(bd, limbs);
  }

  // A leech: long, taper-ended and low, inching: it stretches and bunches as
  // a wave of thickening goes down it. A sucker at its tail, two feelers at
  // its head. 1.9 to 3.4 m.
  float sdVmLeech (vec3 q, float L, float seed) {
    float inch = 1.0 + 0.2 * sin(gT * 0.9 + seed * 30.0);
    float hl   = 0.5 * L * inch;
    float R    = 0.1 * L;
    float t    = clamp(q.z / hl, -1.0, 1.0);
    float f    = (1.0 - 0.4 * smoothstep(0.0, 1.0, t)) * (1.0 + 0.2 * sin(q.z * 3.0 - gT * 1.3 + seed * 20.0)) / inch;
    q.x += 0.03 * L * sin(q.z * 1.4 - gT * 0.7 + seed * 11.0);
    float d  = sdEllipsoid(vec3(q.x / f, (q.y - 0.55 * R) / f, q.z), vec3(R, 0.6 * R, hl)) * f * 0.68;
    float sk = sdEllipsoid(vec3(q.x, q.y - 0.2 * R, q.z + hl - 0.3 * R), vec3(1.05 * R, 0.25 * R, 0.8 * R)) * 0.7;
    vec3  e  = vec3(abs(q.x), q.y, q.z);
    float fe = sdCapsule(e, vec3(0.4 * R, 0.6 * R, hl * 0.92), vec3(0.8 * R, 1.3 * R + 0.2 * R * sin(gT * 1.3 + seed * 5.0), hl + 0.12 * L), 0.12 * R) * 0.7;
    gVmLimb = 0.0;
    return min(d, min(sk, fe));
  }

  // A centipede: a chain of eighteen plates that snakes, a pair of legs to
  // each plate, out to a knee over its edge and down splayed back, a beat
  // behind the pair before (two plates' pairs are asked: they reach back over
  // the next); a head with its fangs folded under and feelers, and the last
  // pair trailing. 1.7 to 3 m.
  float sdVmCentipede (vec3 q, float L, float seed) {
    float hl = 0.5 * L;
    q.x -= 0.08 * L * sin(q.z * 2.2 - gT * 3.2 + seed * 40.0);
    float sg = L / 18.0;
    float li = clamp(floor(q.z / sg), -9.0, 8.0);
    vec3  s  = vec3(q.x, q.y - 0.045 * L, q.z - (li + 0.5) * sg);
    float d  = sdEllipsoid(s, vec3(0.055 * L, 0.025 * L, 0.6 * sg)) * 0.8;
    float lg = 1e4;
    for (int i = 0; i < 2; i++) {
      float pl = min(li + float(i), 8.0);
      float tl = step(pl, -8.5);
      float sw = sin(gT * 11.0 - pl * 0.8 + (q.x < 0.0 ? PI : 0.0)) * 0.05 * L;
      vec3  l  = vec3(abs(q.x), q.y, q.z - (pl + 0.5) * sg);
      vec3  kn = vec3(0.12 * L, 0.075 * L, 0.3 * sw - (0.02 + 0.08 * tl) * L);
      vec3  ft = vec3((0.2 - 0.1 * tl) * L, 0.0, sw - (0.06 + 0.2 * tl) * L);
      lg = min(lg, min(sdCapsule(l, vec3(0.045 * L, 0.045 * L, 0.0), kn, 0.008 * L + 0.004), sdCapsule(l, kn, ft, 0.006 * L + 0.003)));
    }
    float hd = sdEllipsoid(vec3(q.x, q.y - 0.045 * L, q.z - hl - 0.02 * L), vec3(0.06 * L, 0.03 * L, 0.05 * L)) * 0.8;
    vec3  e  = vec3(abs(q.x), q.y, q.z);
    float fe = sdCapsule(e, vec3(0.03 * L, 0.05 * L, hl + 0.05 * L), vec3(0.1 * L + 0.02 * L * sin(gT * 5.0 + seed * 9.0), 0.08 * L, hl + 0.22 * L), 0.005 * L + 0.004);
    float fg = sdCapsule(e, vec3(0.03 * L, 0.03 * L, hl), vec3(0.012 * L, 0.025 * L, hl + 0.07 * L), 0.008 * L + 0.003);
    float limbs = min(min(lg, fe), fg) * 0.7;
    float body  = min(d, hd);
    gVmLimb = step(limbs, body);
    return min(body, limbs) * 0.9;
  }

  // A tick: a bloated sac that swells and shrinks, with blisters grown on its
  // sides, one after the other, and four stub legs under it. R is the sac's
  // radius, 0.4 to 0.6 m; the blisters stand out to 1.5 R.
  float sdVmTick (vec3 q, float R, float seed) {
    float pu = 1.0 + 0.1 * sin(gT * 1.6 + seed * 30.0);
    float d  = length(q - vec3(0.0, 0.62 * R, 0.0)) - R * pu;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float a  = seed * TAU + fi * 2.1;
      float bl = R * (0.42 + 0.14 * sin(gT * 2.3 + seed * 9.0 + fi * 2.0));
      d = smin(d, length(q - vec3(cos(a) * 0.95 * R, (0.3 + 0.1 * fi) * R, sin(a) * 0.95 * R)) - bl, 0.25 * R);
    }
    vec3  l  = vec3(abs(q.x), q.y, abs(q.z));
    float lg = sdCapsule(l, vec3(0.55 * R, 0.25 * R, 0.35 * R), vec3(1.0 * R, 0.02 * R, 0.7 * R), 0.06 * R) * 0.7;
    gVmLimb = step(lg, d * 0.8);
    return min(d * 0.8, lg);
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
    float kind;
    if (h2 < 0.27) {
      // A knot of three, each hauling itself back and forth across the others
      // and casting about with its fore end; smaller on the floor, where the
      // lane is narrower.
      kind = 0.0;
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
        if (dk < dd) { dd = dk; u = 0.5 + sk.z / L; }
      }
    }
    else if (h2 < 0.5) {
      // It stands, feelers going; then darts: forward, a stop, a turn on the
      // spot that its legs walk round, and a dart back.
      kind = 1.0;
      float L  = g * (0.6 + 1.1 * sz) * mix(0.68, 1.0, wall);
      float ph = gT * (0.2 + 0.14 * h4) + h3 * 9.0;
      float n  = mod(floor(ph), 2.0);
      float fr = fract(ph);
      float mv = smoothstep(0.0, 0.12, fr);
      float yw = PI * (1.0 + n + smoothstep(0.5, 0.6, fr));
      float act = smoothstep(0.0, 0.02, fr) * (1.0 - smoothstep(0.1, 0.14, fr)) + 0.7 * smoothstep(0.49, 0.51, fr) * (1.0 - smoothstep(0.59, 0.62, fr));
      s = verminYaw(vec3(q.x, q.y, q.z - 0.4 * L * cos(PI * (n + mv))), yw);
      dd = sdVmRoach(s, L, act, h4);
      u  = 0.5 + s.z / (0.9 * L);
    }
    else if (h2 < 0.72) {
      kind = 2.0;
      float L = g * (1.1 + 2.3 * sz);
      s = vec3(q.x - wall * 0.3 * g * sin(gT * 0.19 + h1 * 30.0), q.y, face * (q.z - 0.3 * g * sin(gT * 0.4 + h4 * 30.0)));
      s = verminYaw(s, yaw);
      dd = sdVmLeech(s, L, h4);
      u  = 0.5 + s.z / L;
    }
    else if (h2 < 0.88) {
      kind = 3.0;
      float L = g * (1.0 + 2.0 * sz);
      s = vec3(q.x - wall * 0.2 * g * sin(gT * 0.27 + h1 * 30.0), q.y, face * (q.z - 0.5 * g * sin(gT * 0.6 + h4 * 30.0)));
      s = verminYaw(s, yaw);
      dd = sdVmCentipede(s, L, h4);
      u  = 0.5 + s.z / L;
    }
    else {
      kind = 4.0;
      float R = g * (0.3 + 0.3 * sz);
      s = vec3(q.x, q.y, q.z - 0.3 * g * sin(gT * 0.3 + h4 * 30.0));
      dd = sdVmTick(s, R, h4);
      u  = s.y / (1.8 * R);
    }
    // What it stands and feels with is told apart: its u is 0, and a body's never is.
    tag = vec2((lane + 0.98 * h4) / 6.0, kind + 0.98 * (gVmLimb > 0.5 ? 0.0 : clamp(u, 0.01, 1.0)));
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
  // It is seen into. Where the ray crosses most of the body (n faces the eye)
  // the skin lets most through and what is under it shows: a dark gut, or
  // blood, a way under along the ray, so it slides against the skin as the
  // walk goes by; at the rim the ray only grazes the skin, which is pale and
  // brighter. Rings along it, veins in it, and a little of the clutches' green
  // that has got in and comes out again.
  void verminSkin (vec3 p, vec3 rd, vec3 n, vec2 tag, inout vec3 base, inout float gloss, inout vec3 glow) {
    float lane = floor(tag.x * 6.0);
    float rnd  = fract(tag.x * 6.0) / 0.98;
    float kind = floor(tag.y + 0.001);
    float u    = sat((tag.y - kind) / 0.98);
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

    vec3  skin   = vec3(0.6, 0.55, 0.4);
    vec3  inside = vec3(0.04, 0.03, 0.015);
    vec3  tint   = vec3(0.8, 0.9, 0.6);
    float seams  = 1.0;
    float organ  = gut * (0.3 + 0.7 * thick);
    float sub    = 1.0;
    // What is shelled is not seen into: its colour is its own, and it shines.
    float shell  = 0.0;
    // What it stands and feels with (verminCreature leaves its u at 0).
    float limb   = step(tag.y - kind, 0.004);
    gloss = 0.86;

    if (kind < 0.5) {
      // A maggot: cream and seen into, the rings creased, the gut a dark line
      // under it; at its point two black hooks, and at its blunt end, where it
      // breathes, two dark plates.
      float f = fract(u * 12.0);
      seams = smoothstep(0.0, 0.25, f) * smoothstep(0.0, 0.25, 1.0 - f);
      skin  = vec3(0.74, 0.68, 0.54) * (0.85 + 0.3 * fine);
      skin  = mix(skin, vec3(0.04, 0.025, 0.02), smoothstep(0.955, 0.985, u));
      skin  = mix(skin, vec3(0.28, 0.17, 0.07), (1.0 - smoothstep(0.02, 0.05, u)) * smoothstep(0.35, 0.7, fine));
      tint  = vec3(0.9, 0.85, 0.7);
    }
    else if (kind < 1.5) {
      // A roach: dark mahogany, lacquered; the shield over its head with a
      // pale rim, the wing-cases creased across; its legs and feelers redder,
      // banded at the joints.
      float f = fract(u * 7.0);
      seams = 0.8 + 0.2 * smoothstep(0.0, 0.08, f) * smoothstep(0.0, 0.08, 1.0 - f);
      skin  = mix(vec3(0.06, 0.022, 0.009), vec3(0.2, 0.08, 0.025), rim * rim) * (0.8 + 0.4 * fine);
      skin  = mix(skin, vec3(0.46, 0.32, 0.14) * (0.8 + 0.3 * fine), smoothstep(0.74, 0.78, u) * (1.0 - smoothstep(0.88, 0.92, u)) * smoothstep(0.3, 0.7, rim));
      skin  = mix(skin, vec3(0.2, 0.075, 0.03) * (0.7 + 0.6 * fine), limb);
      inside = vec3(0.02, 0.01, 0.005);
      tint   = vec3(1.0, 0.6, 0.3);
      shell  = 1.0;
      sub    = 0.15;
      gloss  = mix(0.97, 0.8, limb);
    }
    else if (kind < 2.5) {
      // A leech: olive-black and slick, fine rings, orange spots down its back.
      float f = fract(u * 26.0);
      seams = 0.7 + 0.3 * smoothstep(0.0, 0.3, f);
      float spot = smoothstep(0.74, 0.8, vnoise3(pb * 4.0 + rnd * 30.0));
      skin   = mix(vec3(0.07, 0.08, 0.045), vec3(0.6, 0.28, 0.06), spot) * (0.85 + 0.3 * fine);
      inside = vec3(0.025, 0.012, 0.03);
      tint   = vec3(0.7, 0.8, 0.9);
      sub    = 0.4;
      gloss  = 0.95;
    }
    else if (kind < 3.5) {
      // A centipede: near black plates, each paler at its hind edge, a
      // red-orange head, and legs and feelers the yellow of old bone.
      float f = fract(u * 18.0);
      seams = 0.55 + 0.45 * smoothstep(0.0, 0.12, f);
      skin   = mix(vec3(0.07, 0.025, 0.012), vec3(0.32, 0.11, 0.035), (1.0 - smoothstep(0.0, 0.18, f)) * 0.8) * (0.85 + 0.3 * fine);
      skin   = mix(skin, vec3(0.42, 0.11, 0.035), smoothstep(0.93, 0.96, u));
      skin   = mix(skin, vec3(0.66, 0.44, 0.13) * (0.8 + 0.3 * fine), limb);
      inside = vec3(0.03, 0.015, 0.005);
      tint   = vec3(1.0, 0.8, 0.4);
      shell  = 1.0;
      sub    = 0.2;
      gloss  = 0.92;
    }
    else {
      // A tick: grey-blue and tight, the blood in it dark and a great deal of it, and it beats.
      skin   = mix(vec3(0.34, 0.32, 0.44), vec3(0.6, 0.55, 0.62), 0.5 * u) * (0.85 + 0.3 * fine);
      skin   = mix(skin, vec3(0.12, 0.06, 0.04), limb);
      inside = vec3(0.14, 0.012, 0.02);
      tint   = vec3(0.9, 0.7, 0.8);
      organ  = smoothstep(0.3, 0.62, vnoise3(deep * 2.6 + rnd * 40.0)) * (0.4 + 0.6 * thick) * (1.0 - limb);
      live   = 0.7 + 0.3 * sin(gT * 1.6 + rnd * 30.0);
    }

    // Pale at the rim and darker where the gut shows through; veined; seamed.
    // A shell is none of that: it is its own colour, creased.
    base  = skin * mix(0.3 + 0.55 * rim, 1.0, shell);
    base  = mix(base, inside, 0.8 * organ * (1.0 - shell));
    base  = mix(base, vec3(0.2, 0.04, 0.05), 0.5 * vein * (1.0 - organ) * (1.0 - shell));
    base *= 0.6 + 0.4 * seams;
    // What the clutches' light has got into it and comes out again: little, most at the rim, and its own colour more than theirs.
    glow += mix(GEL, tint * 0.5, 0.75) * (0.03 + 0.08 * thick * (1.0 - 0.8 * organ) + 0.15 * rim3) * live * sub * (0.6 + 0.5 * uRot.x);
  }
`

// perf: map-side, a sample in the hall pays one length, one comparison and one
// box distance when it is more than 0.4 m from the walls' shell and the floor's
// box (the middle of the bore: nothing else). Near the wall it adds an atan, a
// lane's hash, the black's field once for the coat the creature stands on
// (verminLift: from the first tenth of the rot, and never on the light build)
// and one creature: four hashes, then a roach is a ball until a sample is
// within a quarter metre of it and then three ellipsoids, two legs of two
// bones, two feeler bones and a cercus; a knot of maggots three ellipsoids; a
// centipede a plate, its head, two pairs of legs, a feeler and a fang; a tick
// a ball, three blisters and a leg; with a few sines, scaled by 0.6 to 0.9 of
// what bends them. An empty cell stops after the hashes. Shading adds two
// noises (veins, gut) and a fine one; a clutch's skin is the model.
