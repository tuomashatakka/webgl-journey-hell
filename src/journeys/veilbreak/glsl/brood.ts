// The brood: what has come through the veil and into the city.
//
// Each chapter has its own, joined to what the chapter is built of by the same
// rule the city keeps: what repeats is asked of one cell, and the distance to
// the cell's end, plus what the thing keeps clear of it, stands in for its
// neighbours. A thing that is one of a kind is asked through a sphere round it.
//
// Nothing here is exact, so each returns its distance scaled by the bound of
// what bends it: a stalk by its wander, a coil by its pitch.
//
// Everything grows with the rot (uRot.x), from nothing: a threshold on the
// rot is eased, so a thing rises where it stands and is never suddenly there.

export const broodGlsl = /* glsl */`
  // --- the makings of a creature ---------------------------------------------------

  // The nearer of two surfaces, with its material and what it carries.
  void pickT (inout float d, float dn, float m, vec2 tag) {
    if (dn < d) { d = dn; gMat = m; gTag = tag; }
  }

  // What the last stalk or coil carries: x the phase of its ribs, y how far out
  // on it the point is (a coil is plated down its back; -2 for a stalk, which is not).
  vec2 gCoil;

  // A stalk: a tube about a line that wanders more the further it is from its
  // root, tapering to its tip and ribbed all the way. yRoot may be above yTip: a
  // stalk hangs as well as it stands. amp is how far the tip strays, and stays
  // under a fifth of the length, which is what the bound allows.
  float sdStalk (vec3 p, vec2 base, float yRoot, float yTip, float r0, float amp, float seed) {
    float h   = clamp((p.y - yRoot) / (yTip - yRoot), 0.0, 1.0);
    float ph  = seed * 37.0 + gT * 0.31;
    vec2  off = amp * h * h * vec2(sin(h * 2.9 + ph), cos(h * 2.2 + ph * 0.83 + seed * 9.0));
    gCoil     = vec2(p.y * 5.0 / r0, -2.0);
    float r   = r0 * (1.0 - 0.8 * h) * (1.0 + 0.055 * sin(gCoil.x));
    float dy  = p.y - clamp(p.y, min(yRoot, yTip), max(yRoot, yTip));
    return (length(vec2(length(p.xz - base - off), dy)) - r) * 0.62;
  }

  // A coil about an axis: q is across the axis and s along it. R is the coil's
  // radius, pitch the metres to a turn, tube its thickness and taper how much of
  // that is there, turn how far round it has screwed.
  float sdCoil (vec2 q, float s, float R, float pitch, float tube, float taper, float turn) {
    float ang = atan(q.y, q.x) + turn;
    float m   = pitch / (TAU * R);
    float w   = sqrt(1.0 + m * m);
    float ds  = s - pitch * ang / TAU;
    float n   = floor(ds / pitch + 0.5);
    ds       -= n * pitch;
    float r   = length(q);
    // The length of coil up to here, which is what its ribs count.
    gCoil     = vec2((ang + TAU * n) * R * w * 2.6 / tube, (r - R) / tube);
    return (length(vec2(r - R, ds / w)) - tube * taper * (1.0 + 0.06 * sin(gCoil.x))) * 0.8;
  }

  // A slug: q is from the middle of its foot, and it lies along z with its head
  // at +z. L is half its length. It works its way along. Leaves the distance to
  // its eyes in gBulb.
  float gBulb;
  float sdSlug (vec3 q, float L, float seed) {
    float wave = 1.0 + 0.08 * sin(q.z * 4.0 / L - gT * 1.5 + seed * 9.0);
    float body = sdEllipsoid(vec3(q.x, q.y - 0.1 * L, q.z), vec3(0.42 * L, 0.36 * L * wave, L));
    float head = length(q - vec3(0.0, 0.34 * L, 0.7 * L)) - 0.26 * L;
    float d    = smin(body, head, 0.3 * L);
    vec3  e    = vec3(abs(q.x) - 0.12 * L, q.y - 0.5 * L, q.z - 0.84 * L);
    vec3  tip  = vec3(0.07 * L, 0.3 * L + 0.03 * L * sin(gT * 0.9 + seed * 5.0), 0.12 * L);
    d          = smin(d, sdCapsule(e, vec3(0.0), tip, 0.032 * L), 0.06 * L);
    gBulb      = length(e - tip) - 0.058 * L;
    return d * 0.85;
  }

  // The thing on the roofs: a slug the length of a street. q is from the middle
  // of its foot, its head at +z, L half its length. It has two eyes on stalks:
  // one comes down over the road to whoever is on it, the other keeps watch
  // past them. 'eye' is where that is, in q's frame. gBulb again.
  float sdColossus (vec3 q, float L, vec3 eye) {
    float wave = 1.0 + 0.05 * sin(q.z * 5.0 / L - gT * 0.6);
    float d    = sdEllipsoid(vec3(q.x, q.y - 0.12 * L, q.z), vec3(0.4 * L, 0.34 * L * wave, L));
    d = smin(d, sdEllipsoid(vec3(q.x, q.y - 0.3 * L, q.z - 0.15 * L), vec3(0.3 * L, 0.26 * L, 0.5 * L)), 0.2 * L);
    d = smin(d, length(q - vec3(0.0, 0.2 * L, 0.86 * L)) - 0.24 * L, 0.3 * L);
    gBulb = 1e5;
    for (int i = 0; i < 2; i++) {
      float sx   = i == 0 ? 1.0 : -1.0;
      vec3  root = vec3(sx * 0.1 * L, 0.36 * L, 0.98 * L);
      vec3  aim  = eye + (i == 0 ? vec3(0.0, 5.0, -14.0) : vec3(-5.0, 24.0, -52.0)) - root;
      float far  = length(aim);
      float len  = min(0.9 * far, (i == 0 ? 1.15 : 0.7) * L);
      vec3  tip  = root + aim * (len / far) + 0.02 * L * vec3(sin(gT * 0.7 + sx), cos(gT * 0.53), sin(gT * 0.41 + 2.0 * sx));
      vec3  knee = 0.5 * (root + tip) + vec3(0.0, 0.16 * len, 0.0);
      d = smin(d, min(sdCapsule(q, root, knee, 0.05 * L), sdCapsule(q, knee, tip, 0.038 * L)), 0.08 * L);
      gBulb = min(gBulb, length(q - tip) - (i == 0 ? 0.075 : 0.042) * L);
    }
    return d * 0.8;
  }

  // A watcher: something standing in a wet black shroud, too tall, with a pale
  // mask where a face would be. q is from its feet, and face is the way the
  // mask looks, a unit vector on the floor.
  void addWatcher (inout float d, vec3 q, vec2 face, float tall, float seed) {
    float y    = q.y / tall;
    float robe = max(length(q.xz) - mix(0.34, 0.13, sat(y * 1.15)), q.y - 0.86 * tall) * 0.9;
    vec3  hq   = q - vec3(0.0, 0.9 * tall, 0.0);
    pickT(d, smin(robe, length(hq) - 0.165, 0.1), M_GOO, vec2(seed, 0.0));
    // The mask, in its own frame: x across the face, z out of it.
    vec3  m    = hq - vec3(face.x, 0.0, face.y) * 0.12;
    vec3  l    = vec3(m.x * face.y - m.z * face.x, m.y, m.x * face.x + m.z * face.y);
    pickT(d, sdEllipsoid(l, vec3(0.12, 0.18, 0.05)), M_BONE, vec2(seed, 1.0));
    pickT(d, length(vec3(abs(l.x) - 0.048, l.y - 0.03, l.z - 0.035)) - 0.022, M_EYE, vec2(1.0, seed));
  }

  // The way a watcher at 'foot' looks: along the route, toward what stands over
  // it, until the walk comes within 'near' metres. Then the mask goes round to
  // the walk, whichever way is shorter, and it can go all the way round.
  vec2 watching (vec2 foot, float near) {
    vec2  toC = gRo.xz - foot;
    float a   = atan(toC.x, toC.y) * (1.0 - smoothstep(0.5 * near, near, length(toC)));
    return vec2(sin(a), cos(a));
  }

  // --- I: THE RED CONCOURSE --------------------------------------------------------

  // What hangs through the skylights, one to a skylight and a second with the
  // rot, none of them over the way through; who stands by a column; and who
  // waits at the head of the red stair.
  float broodConcourse (vec3 p, float z, float d) {
    float ci = floor(z / CELL);
    float cz = z - (ci + 0.5) * CELL;
    if (p.y > 0.8 && abs(p.x) < 9.0) {
      for (int i = 0; i < 2; i++) {
        float h    = hash11(ci * 3.0 + float(i) * 7.0 + 21.0);
        float grow = i == 0 ? step(0.5, ci) * (0.75 + 0.25 * uRot.x) : smoothstep(0.08 + 0.6 * h, 0.22 + 0.6 * h, uRot.x);
        if (grow <= 0.0) continue;
        vec2  base = vec2((h < 0.5 ? -1.0 : 1.0) * (3.3 + 2.5 * fract(h * 7.3)), (fract(h * 13.7) - 0.5) * 2.4);
        float tip  = mix(4.8, 1.2, sat(0.2 + 0.5 * fract(h * 5.1) + 0.6 * uRot.x));
        float st   = sdStalk(vec3(p.x, p.y, cz), base, 12.6, mix(12.4, tip, grow), (0.5 + 0.45 * uRot.x) * grow, 1.5, h);
        pickT(d, st, M_COIL, gCoil);
      }
    }
    d = min(d, 0.5 * CELL - abs(cz) + 5.0);

    // By a column, in one cell and then in most of them.
    float hw   = hash11(ci + 47.0);
    float grow = smoothstep(hw - 0.12, hw - 0.06, 0.05 + 0.9 * uRot.x);
    float sx   = fract(hw * 5.7) < 0.5 ? -1.0 : 1.0;
    vec3  q    = vec3(p.x - sx * 8.7, p.y, cz + 6.3);
    float bound = length(q - vec3(0.0, 1.4, 0.0)) - 1.7;
    if (grow > 0.02) {
      if (bound < 0.4) addWatcher(d, q, watching(p.xz - q.xz, 16.0), (2.3 + 0.6 * fract(hw * 3.3)) * grow, hw);
      else d = min(d, bound);
    }

    // At the head of the stair, from the first.
    q     = vec3(p.x - 19.7, p.y - 5.5, z - 113.6);
    bound = length(q - vec3(0.0, 1.4, 0.0)) - 1.7;
    if (bound < 0.4)
      addWatcher(d, q, watching(p.xz - q.xz, 46.0), 2.7, 0.37);
    else
      d = min(d, bound);
    return d;
  }

  // --- II: THE RING ROAD -----------------------------------------------------------

  // The coil: one worm round the road, over it and under, thicker every lap,
  // and it is going somewhere. And the thing on the roofs, which is bigger
  // every lap and is going nowhere: asked through a box round its body and a
  // ball round all its eyes can reach.
  float broodRingRoad (vec3 p, float z, float d) {
    float taper = smoothstep(2.0, 30.0, z) * smoothstep(2.0, 30.0, Z2 - Z1 - z);
    float c     = sdCoil(vec2(p.x, p.y + 1.0), z, 10.4, 48.0, 0.75 + 1.55 * uRot.x, taper, 0.6 + gT * 0.035);
    pickT(d, c, M_COIL, gCoil);

    float L  = 18.0 + 13.0 * uRot.x;
    vec3  q  = vec3(p.x - COLOSSUS_X, p.y - COLOSSUS_Y, COLOSSUS_Z - z);
    float bb = min(sdBox(q - vec3(0.0, 5.3, 1.6), vec3(15.0, 14.7, 35.2)), length(q - vec3(0.0, 0.36 * L, 0.98 * L)) - 1.4 * L - 1.5);
    if (bb > 1.5) return min(d, bb);
    float sl = sdColossus(q, L, vec3(gRo.x - COLOSSUS_X, gRo.y - COLOSSUS_Y, COLOSSUS_Z - (gCamZ - Z1)));
    pickT(d, sl, M_SLUG, vec2(0.61, 1.0));
    pickT(d, gBulb, M_EYE, vec2(0.5, 7.0));
    return d;
  }

  // --- III: BLACKWATER QUAY --------------------------------------------------------

  // What stands up out of the sea, a stalk to a cell and taller with the tide;
  // and the arch, which comes out of the sea, goes over the way and goes down
  // through the sheds.
  float broodQuay (vec3 p, float z, float d) {
    float ci   = floor(z / CELL);
    float cz   = z - (ci + 0.5) * CELL;
    float h    = hash11(ci + 61.0);
    float grow = smoothstep(0.0, 0.3, uRot.x + 0.3 - 0.6 * fract(h * 3.7));
    if (grow > 0.0) {
      vec2  base = vec2(-15.0 - 15.0 * h, (fract(h * 9.1) - 0.5) * 5.0);
      float root = uRot.y - 8.0;
      float top  = uRot.y + (10.0 + 24.0 * fract(h * 5.3)) * grow;
      float st   = sdStalk(vec3(p.x, p.y, cz), base, root, top, (1.0 + 1.2 * h) * (0.5 + 0.5 * grow), min(0.16 * (top - root), 4.5), h);
      pickT(d, st, M_COIL, gCoil);
    }
    d = min(d, 0.5 * CELL - abs(cz) + 2.0);

    vec2  o    = vec2(p.x + 6.0, p.y + 5.0);
    float rad  = length(o);
    float tube = 2.3 + 1.3 * uRot.x;
    vec2  tag  = vec2((atan(o.y, o.x) * 26.0 + gT * 0.22) * 2.6 / tube, (rad - 26.0) / tube);
    pickT(d, (length(vec2(rad - 26.0, z - 146.0)) - tube * (1.0 + 0.05 * sin(tag.x))) * 0.9, M_COIL, tag);
    return d;
  }

  // --- IV: THE BROOD HALL ----------------------------------------------------------

  // A bay's clutch: where it lies in the hall's own frame, and in w its size (none: the bay is empty).
  vec4 clutchAt (float bi) {
    float h    = hash11(bi + 17.0);
    float side = fract(h * 5.3) < 0.5 ? -1.0 : 1.0;
    float here = step(0.42 - 0.4 * uRot.x, h) * step(0.5, bi) * step(bi, 22.5);
    return vec4(side * 5.2, 0.0, (bi + 0.5) * 6.0 + (fract(h * 9.7) - 0.5), here * (0.55 + 0.3 * fract(h * 3.1)) * (0.85 + 0.4 * uRot.x));
  }

  // A clutch in a bay, at the foot of the wall, and a slug to a cell, coming the other way.
  float broodHall (vec3 p, float z, float d) {
    float ax = abs(p.x);

    // The clutches keep to the walls' feet: from the middle of the bore they are this far at least.
    float reach = length(max(vec2(3.0 - ax, p.y - 2.8), 0.0));
    float bi    = floor(z / 6.0);
    vec4  c     = clutchAt(bi);
    float eggs  = 3.0 - abs(z - (bi + 0.5) * 6.0) + 1.0;
    if (c.w > 0.0 && reach >= 0.5) d = min(d, reach);
    if (c.w > 0.0 && reach < 0.5) {
      float s  = c.w;
      float sd = sign(c.x);
      vec3  q  = vec3(p.x - c.x, p.y, z - c.z);
      float e  = length(q - vec3(0.0, 0.8 * s, 0.0)) - s;
      // Laid together: the eggs are webbed where they touch.
      e = smin(e, length(q - vec3(sd * 0.75 * s, 1.75 * s, 0.55 * s)) - 0.68 * s, 0.18 * s);
      e = smin(e, length(q - vec3(-sd * 1.25 * s, 0.45 * s, -0.6 * s)) - 0.56 * s, 0.18 * s);
      pickT(d, e, M_GEL, vec2(fract(c.z * 0.37), s));
    }
    d = min(d, max(eggs, reach));

    // The slugs keep to one side of the way or the other.
    float crawl = z + gT * 0.12;
    float si    = floor(crawl / CELL);
    float sz    = crawl - (si + 0.5) * CELL;
    float h     = hash11(si + 83.0);
    float side  = h < 0.5 ? -1.0 : 1.0;
    float grow  = smoothstep(0.0, 0.2, uRot.x + 0.55 - fract(h * 4.1));
    float lane  = length(max(vec2(abs(p.x - side * 3.5) - 1.3, p.y - 2.2), 0.0));
    if (grow > 0.0 && lane >= 0.5) d = min(d, lane);
    if (grow > 0.0 && lane < 0.5) {
      float L = (1.4 + 0.8 * fract(h * 7.7)) * grow;
      // It is coming toward the walk: its head is at -z.
      float sl = sdSlug(vec3(p.x - side * 3.5, p.y, -sz), L, h);
      pickT(d, sl, M_SLUG, vec2(h, 0.0));
      pickT(d, gBulb, M_EYE, vec2(0.07, h));
    }
    return min(d, 0.5 * CELL - abs(sz) + 8.0);
  }

  // --- V: THE LONG SPAN ------------------------------------------------------------

  // What stands up from under the span either side of it, and what has got a
  // hold of each pylon.
  float broodSpan (vec3 p, float z, float d) {
    float ci   = floor(z / CELL);
    float cz   = z - (ci + 0.5) * CELL;
    float sx   = p.x < 0.0 ? -1.0 : 1.0;
    float h    = hash21(vec2(ci, sx + 3.0));
    float grow = smoothstep(0.0, 0.3, uRot.x + 0.25 - 0.6 * fract(h * 3.7));
    if (grow > 0.0) {
      vec2  base = vec2(sx * (12.5 + 8.0 * h), (fract(h * 9.1) - 0.5) * 5.0);
      float root = uRot.y - 8.0;
      float top  = (4.0 + 30.0 * fract(h * 5.3)) * grow;
      float st   = sdStalk(vec3(p.x, p.y, cz), base, root, top, (0.9 + 1.0 * h) * (0.5 + 0.5 * grow), min(0.16 * (top - root), 4.0), h + sx);
      pickT(d, st, M_COIL, gCoil);
    }
    if (abs(ci - 1.0) < 0.5 || abs(ci - 6.0) < 0.5) {
      float taper = smoothstep(-26.0, -6.0, p.y) * (1.0 - smoothstep(16.0, 40.0, p.y));
      float c     = sdCoil(vec2(p.x - (ci < 3.0 ? -9.0 : 9.0), cz), p.y, 2.2, 9.0, 0.55 + 0.6 * uRot.x, taper, gT * 0.05 + ci);
      pickT(d, c, M_COIL, gCoil);
    }
    // What stands on the other side of the span keeps to its side.
    return min(d, min(0.5 * CELL - abs(cz) + 2.0, abs(p.x) + 6.0));
  }

  // --- VI: THE MOURNING ------------------------------------------------------------

  // The congregation: four files a side between the stelae, a few of them at
  // first and then nearly every place filled, all of them facing what stands
  // over the city until the walk comes by.
  float broodMourning (vec3 p, float z, float d) {
    if (p.y > 3.6) return min(d, p.y - 3.2);
    float ax  = abs(p.x);
    float sx  = p.x < 0.0 ? -1.0 : 1.0;
    float col = clamp(floor((ax - 3.5) / 2.6), 0.0, 4.0);
    float lx  = ax - (3.5 + 2.6 * (col + 0.5));
    float wi  = floor(z / 2.8);
    float wz  = z - (wi + 0.5) * 2.8;
    float off = max(max(abs(lx) - 1.3, 6.0 - z), z - 162.0);
    if (off > 0.0) return min(d, off + 0.4);

    float h    = hash21(vec2(wi, (col + 2.0) * sx));
    float th   = 0.74 - 0.64 * uRot.x;
    // The middle file is where the stelae stand.
    float grow = smoothstep(th, th + 0.04, h) * step(0.5, abs(col - 2.0));
    if (grow > 0.02) {
      vec2 jit = (vec2(fract(h * 7.1), fract(h * 13.3)) - 0.5) * 0.9;
      vec3 q   = vec3(lx * sx - jit.x, p.y, wz - jit.y);
      addWatcher(d, q, watching(p.xz - q.xz, 6.0 + 12.0 * uRot.x), (2.25 + 0.7 * fract(h * 3.3)) * grow, h);
    }
    return min(d, min(1.3 - abs(lx), 1.4 - abs(wz)) + 0.4);
  }

  // The chapter's creatures, joined to what the chapter is built of. z is metres into its band.
  float sdBrood (vec3 p, float ch, float z, float d) {
    if (ch < 0.5)      return broodConcourse(p, z, d);
    else if (ch < 1.5) return broodRingRoad(p, z, d);
    else if (ch < 2.5) return broodQuay(p, z, d);
    else if (ch < 3.5) return broodHall(p, z, d);
    else if (ch < 4.5) return broodSpan(p, z, d);
    return broodMourning(p, z, d);
  }
`

// perf: map-side. A sample pays for at most one cell's creature, and only
// inside its bound: outside it the bound itself is the distance. A stalk is
// three sines and two lengths, a coil one atan, a watcher three primitives
// inside a 1.7 m ball; the thing on the roofs is two ellipsoids, a ball and four
// capsules behind one box and one ball, on one chapter. No loop runs past two
// turns.
