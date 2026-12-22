// Stages 6 to 12: the transition, and the six setpieces of the abyss. The
// first six are glsl/stages.ts.

export const stagesDeepGlsl = `#if STAGE_HAS(6)
  // 6 · TRANSITION — the nursery again, with the floor coming apart.
  float sdTransition(vec3 p) {
    float open = smoothstep(0.0, 1.0, uStage.w / max(uCam.w, 1.0));

    // Floor with a hole that widens as the stage runs out.
    float hole  = length(vec2(p.x, repS(p.z, 60.0))) - open * 14.0;
    float floorD = smax(p.y + fbm3(p * 0.5) * 0.3, -hole, 0.6);
    float d = floorD;
    gMat = 2.0; gWet = 0.3; gGlow = 0.0;

    // The nursery's saplings, dead: fewer the further the floor has opened, and
    // none over the hole, where they went down with the ground they stood in:
    // out there a ray owes them nothing, not even the bounds of their cells.
    if (p.y > 4.2) {
      d = min(d, p.y - 3.4);
    } else if (hole > 0.5) {
      vec2 sap = sdSaplings(p, p.y, 1.0, max(open * 0.8, smoothstep(2.5, 0.5, hole) * 1.2));
      if (sap.x < d) { d = sap.x; gMat = sap.y; gWet = 0.1; gGlow = 0.0; }
    }

    // The shaft wall you are about to drop past. Displaced so it reads as torn
    // earth rather than as a poured concrete pipe.
    float shaft = abs(length(vec2(p.x, repS(p.z, 60.0))) - 15.0) - 1.0
                - rotDisp(p * 0.5, 0.42) * 2.4;
    shaft = max(shaft, -p.y - 2.0);
    if (shaft < d) { d = shaft; gMat = 2.0; gWet = 0.4; gGlow = 0.1; }

    // Roots torn loose from the rim, hanging into the opening: one to a sector
    // of the hole, out of its edge and down, thinning to the tip.
    if (p.y < 0.8 && open > 0.02) {
      vec2  o   = vec2(p.x, repS(p.z, 60.0));
      float af  = atan(o.y, o.x) / TAU * 36.0;
      float rh  = hash11(floor(af) + 5.0);
      float len = mix(0.8, 3.6, rh * rh) * min(open * 3.0, 1.0);
      float u   = clamp((0.1 - p.y) / len, 0.0, 1.0);
      float arc = (fract(af) - 0.5) * TAU / 36.0 * length(o) - 0.12 * sin(p.y * 2.3 + rh * 20.0);
      float in_ = hole + 0.25 + 0.5 * u * (1.0 - u) - 0.5 * (1.0 - u) * (1.0 - u);
      float dangle = max(length(vec2(arc, in_)) - mix(0.09, 0.012, u), max(p.y - 0.1, 0.1 - len - p.y)) * 0.8;
      if (dangle < d) { d = dangle; gMat = 2.0; gWet = 0.3; gGlow = 0.05; }
    }
    return d;
  }
#endif

#if STAGE_HAS(7)
  // 7 · THE BLOOM — one enormous cap overhead, and under it the gilled funnel
  // you fall into.
  //
  // Both are authored round one throat every BLOOM_CELL down z, in polar
  // coordinates about it (angle, radius), so the gills radiate from the throat
  // and run down into it. A gill is a plate in the SDF: a family of them is
  // the arc distance to the nearest of n planes through the axis, which is a
  // true distance across the plate, and the plate stands gh proud of the
  // surface it grows from. Short gills fill in between the long ones as the
  // gap opens outward, the way they do under any cap. The funnel's rim lies
  // under the aisle, so the carve that keeps the camera clear never cuts a
  // trench in it; the old floor sat 0.6 under the eye and was a groove.
  const float BLOOM_CELL = 46.0;   // metres down z between throats
  const float BLOOM_RIM  = 2.3;    // the funnel's rim, below the floor line
  const float BLOOM_DROP = 8.5;    // how far the funnel falls to the throat
  const float BLOOM_FALL = 5.5;    // the e-folding radius of that fall
  const float BLOOM_GUL  = 5.0;    // the gullet: a last, steep drop at the throat
  const float BLOOM_GULW = 1.4;    // over this many metres

  // The plates of all three families: long from r0, the second from 6 out
  // and the third from 11, each rising out of the surface over its first
  // 2 m instead of starting as a cut block. x: distance to the nearest
  // plate, y: the long gills' height there, which shading measures against.
  vec2 bloomGills(float a, float r, float hy, float r0, float w) {
    float gh = mix(0.10, 0.55, smoothstep(r0, 14.0, r)) * (1.0 + 0.12 * sin(r * 1.7)) * w;
    float th = 0.03 + 0.004 * r;
    float h2 = gh * 0.8 * smoothstep(6.0, 8.0, r);
    float h3 = gh * 0.6 * smoothstep(11.0, 13.0, r);
    float g1 = gillPlate(gillFamily(a, r, 48.0, 0.0), hy, th,        max(gh, 0.01));
    float g2 = gillPlate(gillFamily(a, r, 48.0, 0.5), hy, th * 0.85, max(h2, 0.01));
    float g3 = gillPlate(gillFamily(a, r, 96.0, 0.5), hy, th * 0.7,  max(h3, 0.01));
    g2 = max(g2, 6.0 - r);
    g3 = max(g3, 11.0 - r);
    return vec2(min(g1, min(g2, g3)), gh);
  }

  float sdBloom(vec3 p) {
    vec3  q    = p;
    q.z        = repS(q.z, BLOOM_CELL);
    float r    = length(q.xz);
    float a    = atan(q.z, q.x);
    // The gills wander a little as they run out, so no two are ruled lines.
    float aw   = a + 0.012 * sin(r * 0.55);
    float open = 3.0 + uWalk.z * 9.0;
    float rIn  = open * 0.55;                         // the throat
    // Everything that depends on the angle dies out toward the edge of the
    // cell, where the next throat's frame takes over: its gills point
    // elsewhere, and kept to the edge they met in a ruled seam.
    float w    = smoothstep(BLOOM_CELL * 0.5, BLOOM_CELL * 0.5 - 3.5, abs(q.z));

    // The funnel: a surface falling ever more steeply, then over the lip of
    // the gullet, its distance divided by its own slope.
    float ex   = exp(-r / BLOOM_FALL);
    float eg   = exp(-max(r - rIn, 0.0) / BLOOM_GULW);
    float fy   = -BLOOM_RIM - BLOOM_DROP * ex - BLOOM_GUL * eg + 0.18 * w * sin(a * 5.0 + r * 0.4);
    float sl   = BLOOM_DROP / BLOOM_FALL * ex + BLOOM_GUL / BLOOM_GULW * eg;
    float hy   = (q.y - fy) / sqrt(1.0 + sl * sl);
    vec2  g    = bloomGills(aw, r, hy, rIn, w);
    float fun  = smin(hy, g.x, 0.05);
    fun        = smax(fun, rIn - r, 0.6);             // the throat itself
    float d    = fun;
    // mat runs 0 in the trough between two gills to 0.4 at a gill's edge.
    gMat = 0.4 * clamp(hy / max(g.y, 0.01), 0.0, 1.0);
    gWet = 0.35; gGlow = 0.12;

    // The cap overhead: a dome wide enough that the whole fall is under it,
    // a hole where the throat is, and its gills hung in the skin of its
    // underside, 0.9 deep.
    vec3  c    = q - vec3(0.0, 7.5, 0.0);
    float dome = sdEllipsoid(c, vec3(26.0, 7.5, 26.0));
    float holl = sdEllipsoid(c - vec3(0.0, -2.6, 0.0), vec3(22.4, 6.0, 22.4));
    float cap  = smax(dome, -holl, 1.2);
    float skin = max(dome, -holl - 0.9);
    cap        = min(cap, max(gillFamily(aw, r, 96.0, 0.0) - 0.06 * w, skin));
    cap        = smax(cap, open - r, 0.8);
    cap       += 0.25 * w * sin(a * 7.0 + r * 0.3) * smoothstep(16.0, 24.0, r);   // a torn margin
    if (cap < d) { d = cap; gMat = 0.2; gWet = 0.25; gGlow = 0.2; }
    return d;
  }
#endif

#if STAGE_HAS(8)
  // 8 · HOST — bodies grown into the wall of the shaft.
  //
  // A shaft of flesh with people grown flat into it, lying in the wall the way
  // a fossil lies in rock: face to the lumen, the legs going under first, the
  // edges of every body taken back into the wall. Authored in the wall's own
  // frame (arc, height off the wall, z), as FRUITING BODY is, so a body rides
  // the wall wherever it breathes. One per cell of 8 sectors by HOST_CELL,
  // staggered, on 72 % of cells, each turned its own way round the shaft and
  // kept inside its cell, so no cell edge slices one.
  const float HOST_R    = 5.5;    // the shaft's radius
  const float HOST_CELL = 4.6;    // metres down z between bodies in a sector
  const float HOST_BODY = 1.15;   // a body's scale: a little over life size

  // One limb: two capsules, the joint between them.
  float sdLimb(vec3 q, vec3 a, vec3 b, vec3 c, float ra, float rc) {
    return min(sdCapsule(q, a, b, ra), sdCapsule(q, b, c, rc));
  }

  // A body lying on its back in the plane h = 0, head toward +u. Each arm
  // takes its own pose (s: 0 at the side, 0.5 out, 1 reaching past the head).
  float sdHostBody(vec3 q, float sL, float sR) {
    float s  = q.y < 0.0 ? sL : sR;
    vec3  m  = vec3(q.x, abs(q.y), q.z);
    float hd = sdEllipsoid(q - vec3(1.08, 0.0, 0.0), vec3(0.125, 0.085, 0.105));
    float nk = sdCapsule(q, vec3(0.84, 0.0, -0.03), vec3(0.98, 0.0, -0.01), 0.052);
    float ch = sdEllipsoid(q - vec3(0.56, 0.0, -0.03), vec3(0.25, 0.18, 0.11));
    float pv = sdEllipsoid(q - vec3(0.14, 0.0, -0.04), vec3(0.22, 0.155, 0.09));
    float lg = sdLimb(m, vec3(-0.02, 0.09, -0.04), vec3(-0.68, 0.11, -0.03), vec3(-1.32, 0.12, -0.07), 0.078, 0.052);
    vec3  el = s < 0.33 ? vec3(0.42, 0.27, -0.02) : (s < 0.66 ? vec3(0.66, 0.5, -0.02) : vec3(1.02, 0.31, -0.01));
    vec3  hn = s < 0.33 ? vec3(0.13, 0.25, -0.03) : (s < 0.66 ? vec3(0.62, 0.8, -0.04)  : vec3(1.34, 0.28, -0.03));
    float am = sdLimb(m, vec3(0.73, 0.19, -0.02), el, hn, 0.052, 0.042);
    float d  = smin(ch, pv, 0.12);
    d = smin(d, nk, 0.06);
    d = smin(d, hd, 0.05);
    d = smin(d, lg, 0.07);
    return smin(d, am, 0.05);
  }

  float sdHost(vec3 p) {
    vec2  o   = p.xy - vec2(0.0, 1.5);
    float r   = length(o);
    float a   = atan(o.y, o.x);
    float rad = HOST_R + breathe(p) * 1.6;
    float h   = rad - r;                                // height off the wall, into the lumen
    float d   = h - rotDisp(p * 0.8, 0.22) * 0.7;
    gMat = 0.0; gWet = 0.7; gGlow = 0.2;
    if (h > 1.0) return min(d, h - 0.45);               // the bodies stand under 0.45 proud

    // The cell: a sector of the shaft, staggered down z sector by sector.
    // Sector edges fall on the seam of the atan, so no body is cut by it.
    float af  = a / TAU * 8.0;
    float ka  = floor(af);
    float zs  = p.z - ka * 1.7;
    float kz  = floor(zs / HOST_CELL);
    float h1  = hash21(vec2(ka, kz) + 61.0);
    float edg = min((0.5 - abs(af - ka - 0.5)) * TAU / 8.0 * r, (0.5 - abs(zs / HOST_CELL - kz - 0.5)) * HOST_CELL);
    // A neighbour's body is kept 0.15 inside its own cell and stands under
    // 0.45 proud, so it is no nearer than either.
    float nb  = max(edg + 0.12, h - 0.45);
    if (h1 < 0.28) return min(d, nb);

    float h2  = hash21(vec2(kz, ka) + 13.0);
    float h3  = fract(h1 * 37.7 + h2 * 11.3);
    // Turned mostly round the shaft, either way about, and leaning down it.
    float th  = (h2 < 0.5 ? 0.0 : PI) + (fract(h2 * 7.9) - 0.5) * 1.0;
    vec2  c   = vec2(cos(th), sin(th));
    vec2  l   = vec2((a - (ka + 0.5) * TAU / 8.0) * r - (h3 - 0.5) * 0.2,
                     zs - (kz + 0.5) * HOST_CELL - (fract(h3 * 5.1) - 0.5) * 0.2);
    vec3  q   = vec3(dot(l, c), dot(l, vec2(-c.y, c.x)), 0.0) / HOST_BODY;
    // How far it has come out of the wall (measured off the wall's own
    // swellings, or they bury it), and the legs going back in.
    float em  = mix(0.3, 1.0, fract(h1 * 13.3));
    q.z       = d / HOST_BODY - mix(-0.03, 0.12, em) + 0.16 * smoothstep(0.1, -1.3, q.x);
    float bnd = length(q - vec3(-0.08, 0.0, 0.0)) - 1.6;
    float fig = (bnd > 0.3 ? bnd : sdHostBody(q, fract(h3 * 3.7), fract(h3 * 9.1))) * HOST_BODY;
    fig      -= rotDisp(p * 2.1, 0.22) * 0.05;          // the skin is not smooth either

    // Under the wall's membrane where it meets the wall: gMat 1 is the body,
    // up to 1.2 where the flesh has grown back over it.
    float cover = smoothstep(0.1, -0.02, d - fig);
    if (fig < d + 0.03) { gMat = 1.0 + 0.2 * cover; gWet = 0.5 + 0.4 * cover; gGlow = 0.12 + 0.25 * uPulse.x; }
    d = smin(d, fig, 0.12);
    return min(d, nb);
  }
#endif

#if STAGE_HAS(9)
  // 9 · THE HARVEST — fruiting bodies hung on cords in a torn shaft.
  //
  // The shaft is a wall of earth and flesh round an axis 2 up, displaced, and
  // torn: long gashes run down it, cut back HARV_GASH into the wall, with
  // ragged lips and fibres still strung across them. The fruit hangs from its
  // roof, one per cell of HARV_CX by HARV_CZ on 70 % of cells, the cell's hash
  // and its repetition on the same grid. A fruiting body is a pear of a
  // peridium tapering into the neck its cord grew from; the ripe ones have torn
  // at the foot and show the dark spore mass inside, some carry a bud higher on
  // the cord, and the rest drip. Over the walked line a body hangs clear of the
  // aisle, so the carve never takes a bite out of one.
  const float HARV_R    = 7.0;    // the shaft's radius, centred 2 up
  const float HARV_CX   = 2.4;    // a fruit's cell across the shaft
  const float HARV_CZ   = 3.2;    // and down it
  const float HARV_SECT = 7.0;    // sectors round the wall a gash can open in
  const float HARV_TEAR = 9.0;    // metres of wall down z per gash cell
  const float HARV_GASH = 0.7;    // how far back into the wall a gash is cut

  // One fruiting body, local to its centre, s its scale. x: the distance,
  // y: the material (3 the peridium, 3.3 the spore mass of a torn one).
  vec2 sdFruitBody(vec3 o, float s, bool open) {
    vec3  r    = vec3(0.40, 0.56, 0.40) * s;
    float k    = clamp(o.y / r.y, -1.0, 1.0);
    float body = sdEllipsoid(o, r * vec3(1.0 - 0.2 * k, 1.0, 1.0 - 0.2 * k));
    float neck = sdCapsule(o, vec3(0.0, 0.35 * r.y, 0.0), vec3(0.0, 1.3 * r.y, 0.0), 0.07 * s);
    float a    = atan(o.z, o.x);
    float rho  = length(o.xz);
    // Six lobes down the body, faded out toward the axis and up the neck.
    float d    = smin(body, neck, 0.22 * s)
               - 0.03 * s * cos(6.0 * a) * min(rho / (0.25 * s), 1.0) * smoothstep(0.6, -0.2, k);
    if (!open) return vec2(d, 3.0);

    // Ripe: the peridium is a rind, torn below the waist into five lobes along
    // tears that widen to the foot, and the foot itself is gone.
    float rind = abs(d + 0.035 * s) - 0.035 * s;
    float u    = clamp(-o.y / r.y, 0.0, 1.0);
    float tear = 0.34 * s * u * u - 0.02 * s - gillFamily(a + 0.3, rho, 5.0, 0.0);
    rind       = smax(rind, max(tear, -o.y - 0.78 * r.y), 0.02 * s);
    float mass = sdEllipsoid(o - vec3(0.0, -0.12 * r.y, 0.0), r * 0.74);
    return mass < rind ? vec2(mass, 3.3) : vec2(rind, 3.0);
  }

  float sdHarvest(vec3 p) {
    vec2  o    = p.xy - vec2(0.0, 2.0);
    float rr   = length(o);
    float wall = HARV_R - rotDisp(p * 0.45, 0.40) * 2.2 - rr;   // off the wall, into the lumen
    float d    = wall;
    gMat = 2.0; gWet = 0.4; gGlow = 0.1;

    // The gashes, in the wall's own frame: a lens down z in each cell of a
    // sector, its line wandering and its lips ragged, on 55 % of cells.
    float af = atan(o.y, o.x) / TAU * HARV_SECT;
    float ka = floor(af);
    float zt = p.z - ka * 3.7;
    float kz = floor(zt / HARV_TEAR);
    float ht = hash21(vec2(ka, kz) + 61.0);
    if (ht > 0.45 && wall < 1.2) {
      float zc = zt - (kz + 0.5) * HARV_TEAR;
      float zz = zc / (0.42 * HARV_TEAR);
      // Slanted across the shaft and wandering, so no lip runs straight down it.
      float u  = (af - ka - 0.5 - 0.1 * (fract(ht * 7.1) - 0.5)) * TAU / HARV_SECT * HARV_R
               + (fract(ht * 3.3) - 0.5) * 0.36 * zc
               + 0.3 * sin(p.z * 0.7 + ht * 20.0) + 0.1 * sin(p.z * 2.1 + ht * 7.0);
      // The lens closes at its tips, and past them the field stands off the
      // line by more than the blend, or the blend leaves a ridge down it.
      float ls = max(1.0 - zz * zz, 0.0);
      float w  = ls * (mix(0.35, 0.8, fract(ht * 13.3)) + 0.12 * (vnoise3(p * 2.5) - 0.5) * lodAt(p));
      float g  = abs(u) - w + 0.4 * (1.0 - ls);
      d = smax(wall, min(-g, wall + HARV_GASH), 0.3);
      // A few fibres still strung across it, each at its own slant, depth and
      // gauge, a little behind the lips.
      float fk  = floor(p.z / 1.1 + 0.5);
      float fh  = hash21(vec2(fk, ka) + 5.0);
      float fz  = p.z - (fk + 0.3 * (fract(fh * 9.7) - 0.5)) * 1.1 - 0.35 * (fract(fh * 4.3) - 0.5) * u;
      float fib = max(length(vec2(fz, wall + 0.2 + 0.4 * fract(fh * 6.1))) - mix(0.012, 0.035, fract(fh * 2.9)),
                      abs(u) - w - 0.1) * 0.85;
      if (fh > 0.62 && fib < d) { d = fib; gMat = 1.0; gWet = 0.6; }
    }

    // The fruit: one cell of the grid. Jitter, sway and the widest body keep it
    // 0.2 inside the cell across and 0.3 along, so a neighbour's is no nearer
    // than that past the cell's edge. Nothing hangs lower than 0.2 down, and
    // over the walked line nothing lower than 2.6, while what hangs beside it
    // keeps 1.6 off it (both further by the breach's warp): down the corridor the march takes long steps.
    float cx = floor(p.x / HARV_CX + 0.5);
    float cz = floor(p.z / HARV_CZ + 0.5);
    vec3  q  = vec3(p.x - cx * HARV_CX, p.y, p.z - cz * HARV_CZ);
    float nb = max(min(0.5 * HARV_CX - abs(q.x) + 0.2, 0.5 * HARV_CZ - abs(q.z) + 0.3),
                   max(-0.2 - p.y, min(2.6 + 0.6 * uRift.y - p.y, 1.4 + uRift.y - abs(p.x - trackX(p.z)))));
    float h1 = hash21(vec2(cx, cz) + 7.0);
    float fx = cx * HARV_CX;
    if (h1 < 0.3 || abs(fx) > 5.6) return min(d, nb);

    float s   = mix(0.75, 1.3, fract(h1 * 11.7));
    vec2  jit = (vec2(fract(h1 * 7.3), fract(h1 * 3.9)) - 0.5) * vec2(0.4, 1.0);
    float top = 2.0 + sqrt(HARV_R * HARV_R - fx * fx) - 0.6;   // where its cord is rooted
    // Over the walked line it hangs clear of the aisle, and clear of it by the
    // breach's writhing too (it moves the fruit, not the aisle); to the side,
    // down to the walker's knees.
    float lane = abs(fx + jit.x - trackX(cz * HARV_CZ + jit.y));
    float low  = (lane < 2.3 + uRift.y ? 3.2 + 0.6 * uRift.y : 0.4) + 0.6 * s;
    float yc   = mix(low, max(top - 1.3 - 0.6 * s, low), fract(h1 * 5.3));
    float ph   = iTime * 0.5 + h1 * 6.2;
    vec3  c    = vec3(jit.x + 0.1 * sin(ph), yc, jit.y + 0.1 * cos(ph * 0.8));
    vec3  neck = c + vec3(0.0, 0.7 * s, 0.0);
    float cord = sdCapsule(q, vec3(jit.x, top + 1.0, jit.y), neck, 0.03);
    if (cord < d) { d = cord; gMat = 1.0; gWet = 0.2; gGlow = 0.0; }

    float h2  = fract(h1 * 29.3);
    float bnd = length(q - c) - 1.15 * s;
    float bud = h2 < 0.33 ? length(q - mix(c, vec3(jit.x, top, jit.y), 0.45)) - 0.5 * s : 1e4;
    if (bnd > 0.3 && bud > 0.3) return min(d, max(nb, min(bnd, bud)));

    bool  open = h2 > 0.55;
    vec2  f    = sdFruitBody(q - c, s, open);
    // A bud higher on the cord on a third of them, and a thread of exudate
    // under each one that has not torn.
    if (h2 < 0.33) {
      vec3 b  = mix(c, vec3(jit.x, top, jit.y), 0.45) + vec3(0.14 * s, -0.05, 0.0);
      vec2 fb = sdFruitBody(q - b, 0.38 * s, false);
      if (fb.x < f.x) f = fb;
    }
    f.x -= breathe(p) * 0.08;
    if (!open) {
      float foot = c.y - 0.55 * s;
      float len  = mix(0.12, 0.45, fract(h1 * 17.9));
      float drip = min(sdVertCone(vec3(q.x - c.x, foot - q.y, q.z - c.z), len, 0.035 * s, 0.006),
                       sdSphere(q - vec3(c.x, foot - len - 0.02, c.z), 0.03 * s));
      if (drip < f.x) f = vec2(drip, 3.0);
    }
    if (f.x < d) {
      d     = f.x;
      gMat  = f.y;
      gWet  = f.y > 3.2 ? 0.5 : 0.95;
      gGlow = f.y > 3.2 ? 0.55 + 0.3 * uPulse.x : 0.2 + 0.25 * h1;
    }
    return min(d, nb);
  }
#endif

#if STAGE_HAS(10)
  // 10 · MYCELIAL FALL — no floor, no walls: filament space.
  //
  // One family of hyphae: strands running down the axis the caller left out, on
  // a lattice of pitch s across it. The lattice is bent before it is repeated,
  // so no strand is straight and no two bend alike; 30 % of it never grew; each
  // strand has its own gauge, a few are cords, and all of them swell where a
  // packet of what the orchard feeds on is passing down them. A cell with no
  // strand returns the bound to its neighbours' strands, not a large number,
  // so the march neither oversteps nor crawls.
  float sdHypha(vec2 uv, float along, vec2 s, float r0, float seed, out float pulse) {
    uv += vec2(sin(along * 0.31 + uv.y * 0.7 + seed), cos(along * 0.27 + uv.x * 0.6 + seed * 1.7)) * 0.42
        + vec2(cos(along * 0.93 + seed * 3.1), sin(along * 1.07 + uv.x * 1.3)) * 0.10;
    vec2  id = floor(uv / s + 0.5);
    vec2  q  = uv - id * s;
    float h  = hash21(id + seed);
    pulse    = 0.0;
    if (h < 0.3) return min(s.x - abs(q.x), s.y - abs(q.y)) - r0 * 4.2;
    float g  = fract(h * 7.13);
    float ph = fract(along * 0.07 - iTime * (0.25 + 0.3 * g) + g * 5.0);
    pulse    = smoothstep(0.10, 0.0, abs(ph - 0.5));
    float r  = r0 * (g > 0.86 ? 2.4 : mix(0.45, 1.3, g))
             * (1.0 + 0.22 * sin(along * 1.7 + h * 31.0) + 0.5 * pulse);
    return length(q) - r;
  }

  float sdMycelialFall(vec3 p) {
    gMat = 4.0; gWet = 0.15;

    // Three hyphal families, each on its own lattice and its own heading.
    float pa, pb, pc;
    float da = sdHypha(vec2(p.x, p.y - 1.0), p.z, vec2(2.6), 0.050, 1.3, pa);

    vec3 b = p;
    b.xz *= rot(0.7);
    float db = sdHypha(b.xz, b.y, vec2(3.1), 0.042, 4.7, pb);

    vec3 c = p;
    c.xy *= rot(-0.5);
    float dc = sdHypha(c.yz, c.x, vec2(2.2, 4.4), 0.055, 8.9, pc);

    // Where two meet they fuse rather than cross.
    float d  = smin(da, smin(db, dc, 0.12), 0.12);
    float pl = da < min(db, dc) ? pa : (db < dc ? pb : pc);
    gGlow    = 0.22 + 0.78 * pl;

    // Beads of exudate hung in the web, on under half the lattice.
    vec3  ni = floor(vec3(p.x, p.y - 1.0, p.z) / vec3(2.6, 2.2, 4.4) + 0.5);
    vec3  n  = vec3(p.x, p.y - 1.0, p.z) - ni * vec3(2.6, 2.2, 4.4);
    float nh = hash31(ni + 3.7);
    float nr = nh < 0.45 ? mix(0.07, 0.2, fract(nh * 9.7)) : -0.4;
    n       -= (vec3(fract(nh * 5.3), fract(nh * 11.1), fract(nh * 17.9)) - 0.5) * 0.7;
    n.y     *= 0.85;
    float bead = length(n) - nr;
    if (bead < d) { gMat = 3.0; gWet = 1.0; gGlow = 0.75; }
    return smin(d, bead, 0.16);
  }
#endif

#if STAGE_HAS(11)
  // 11 · SEED VAULT — chambered pods, each with something curled inside.
  //
  // A shaft whose wall is a honeycomb of locules, the way the inside of a seed
  // capsule is: septa stand up between the chambers and every chamber holds
  // one seed case, sunk in it to a third of its depth. Authored in the wall's
  // own frame (arc, height off the wall, z), as HOST is, one case per cell of
  // VAULT_SECT sectors by VAULT_CELL, staggered, on 88 % of cells. A case is
  // an ovoid down the shaft with six sutures raised along it; most have split
  // along the suture that faces the lumen, and through the split there is
  // what it was growing: curled on itself, a head bigger than the body, tail
  // tucked round under it. The wall is carved out under every split case, so
  // the hollow reads as a hollow and not as a lid on the wall.
  const float VAULT_R    = 4.6;    // the shaft's radius, centred 1.6 up
  const float VAULT_SECT = 10.0;   // sectors round the shaft
  const float VAULT_CELL = 3.4;    // metres down z between cases in a sector

  // The thing inside: an arc of body in the (x, z) plane, thickening from the
  // tail to the neck, and the head at the thick end.
  float sdCurled(vec3 q, float hs) {
    float rc  = 0.36;
    float ang = clamp(atan(q.z, q.x), -hs, hs);
    vec2  on  = rc * vec2(cos(ang), sin(ang));
    float tf  = (ang + hs) / (2.0 * hs);
    float bod = length(vec3(q.x - on.x, q.y * 1.25, q.z - on.y)) - mix(0.06, 0.2, tf);
    vec2  hp  = (rc - 0.06) * vec2(cos(hs + 0.25), sin(hs + 0.25));
    float hd  = sdEllipsoid(q - vec3(hp.x, 0.04, hp.y), vec3(0.28, 0.23, 0.26));
    return smin(bod, hd, 0.08);
  }

  float sdSeedVault(vec3 p) {
    vec2  o   = p.xy - vec2(0.0, 1.6);
    float r   = length(o);
    float a   = atan(o.y, o.x);
    float h   = VAULT_R + breathe(p) * 0.8 - r;           // height off the wall, into the lumen
    float d   = h - rotDisp(p * 0.6, 0.30) * 0.5;
    gMat = 0.0; gWet = 0.45; gGlow = 0.08;
    if (h > 1.4) return min(d, h - 1.0);                  // nothing stands 1.0 proud

    // The cell. Sector edges fall on the seam of the atan.
    float af  = a / TAU * VAULT_SECT;
    float ka  = floor(af);
    float zs  = p.z - ka * 1.3;
    float kz  = floor(zs / VAULT_CELL);
    float h1  = hash21(vec2(ka, kz) + 23.0);
    float eu  = (0.5 - abs(af - ka - 0.5)) * TAU / VAULT_SECT * r;
    float ev  = (0.5 - abs(zs / VAULT_CELL - kz - 0.5)) * VAULT_CELL;
    float edg = min(eu, ev);
    // The septa: the wall stands up between the chambers.
    d -= 0.3 * smoothstep(0.4, 0.0, edg);
    d *= 0.8;
    if (h1 < 0.12) return d;

    float h2  = hash21(vec2(kz, ka) + 41.0);
    float h3  = fract(h1 * 29.3 + h2 * 13.7);
    float sc  = mix(0.82, 1.0, h2);
    vec3  rr  = vec3(0.92, 0.72, 1.28) * sc;
    float c0  = 0.12 * sc;                                // how proud of the wall it sits
    vec3  q   = vec3((a - (ka + 0.5) * TAU / VAULT_SECT) * r,
                     h - c0,
                     zs - (kz + 0.5) * VAULT_CELL);
    // A neighbour's case is inside its own cell, so no nearer than the edge.
    float nb  = edg + 0.25;
    float bnd = length(q) - 1.45 * sc;
    if (bnd > 0.3) return min(d, max(nb, bnd));

    // The case: an ovoid, fuller at one end, six sutures raised along it.
    float sa  = atan(q.x / rr.x, q.y / rr.y);
    float sut = 1.0 - abs(sin(3.0 * sa));
    sut *= sut; sut *= sut; sut *= sut;
    float e   = sdEllipsoid(q, rr * vec3(1.0 + 0.08 * q.z, 1.0 + 0.08 * q.z, 1.0)) - 0.045 * sut;
    float shell = abs(e + 0.05) - 0.05;
    // Split along the suture facing the lumen, a lens that gapes widest at the
    // middle, on 70 % of the cases.
    bool  open  = h3 > 0.3;
    float cav   = e + 0.1;                                // the hollow inside
    if (open) {
      float zz  = q.z / rr.z;
      float gap = mix(0.28, 0.52, fract(h3 * 7.3)) * sc * max(1.0 - zz * zz, 0.0) - abs(q.x);
      shell     = smax(shell, min(gap, q.y - 0.05), 0.04);
      d         = smax(d, -cav, 0.06);                    // and the wall under it is hollow too
    }
    float m = 1.0;
    if (shell < d) { m = 1.0 + 0.3 * sut; }
    d = smin(d, shell, 0.06);
    gMat = shell < d + 0.04 ? m : 0.0;
    gWet = shell < d + 0.04 ? 0.25 : 0.45;

    // What it was growing, lying on the floor of the hollow, turned its own way.
    if (open) {
      vec3  w  = q - vec3(0.0, -0.22 * sc, 0.0);
      float th = fract(h2 * 17.1) * TAU;
      w.xz    *= rot(th);
      float em = sdCurled(w / sc, mix(1.9, 2.5, fract(h3 * 3.1))) * sc
               - breathe(p) * 0.06;
      if (em < d) { gMat = 3.0; gWet = 0.95; gGlow = 0.25 + 0.35 * fract(h1 * 11.0) + 0.2 * uPulse.x; }
      d = min(d, em);
    }
    return min(d, nb);
  }
#endif

#if STAGE_HAS(12)
  // 12 · COMPOST — everything softened back into sludge.
  float sdCompost(vec3 p) {
    float d = p.y + 2.0
            + fbm3(p * 0.35 + vec3(0.0, 0.0, iTime * 0.02)) * 2.6
            + fbm3(p * 1.4) * 0.5;
    gMat = 2.0; gWet = 0.8; gGlow = 0.0;

    // Half-dissolved lumps of everything you already walked through.
    vec3 q = p;
    q.x = repS(q.x, 5.0);
    q.z = repS(q.z, 5.0);
    float lump = sdEllipsoid(q - vec3(0.0, -1.2, 0.0), vec3(1.4, 0.7, 1.1));
    lump -= fbm3(p * 0.9) * 0.6;
    d = smin(d, lump, 1.2);
    return d;
  }
#endif

`
