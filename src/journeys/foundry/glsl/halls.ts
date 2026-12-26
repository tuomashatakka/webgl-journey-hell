export const hallsGlsl = `  // ============================ GEOMETRY ===================================

  // The hall: floor plate, side walls, ceiling, and the structural ribs at the
  // band's cadence. Positive inside.
  float mapHall(vec3 p, float zc, float W, float H, float sec, out float wear) {
    // The furnace floor is cut away over the melt; the folding span crosses it.
    float hole = sdBox(vec3(p.x, p.y, cycd(zc - SPAN_MID)), vec3(60.0, 60.0, SPAN_HALF));
    float floorD = max(p.y, -hole);

    // Ribs bite into the walls and ceiling only — a rib across the floor would
    // be a trip hazard you can feel through the gait.
    float wall = W - abs(p.x);
    if (abs(sec - 2.0) < 0.5) wall = bayWall(wall, p.y, zc, H);
    float shell = min(wall, H - p.y);
    float rsp = secRibSpacing(sec);
    float rz = abs(mod(p.z + rsp * 0.5, rsp) - rsp * 0.5);
    shell -= smoothstep(0.30, 0.0, rz) * 0.26;

    wear = fbm(vec2(p.x * 1.3 + p.y * 2.1, p.z * 0.55));
    return min(shell, floorD);
  }

  // Caged wall lamps, staggered left/right at the hall's cadence. They are
  // placed in world z rather than loop-local z, so no lamp is ever cut in half
  // by the seam — they strike as they come into view, and they start failing as
  // the lap decays.
  float mapLamps(vec3 p, float W, float H, float sec, out float glow) {
    float sp = secLampSpacing(sec);
    float band = floor(p.z / sp);
    float dead = step(hash11(band * 3.17 + 11.0), decayVis() * 0.38);
    float dep = deployStation((band + 0.5) * sp);
    vec3 lp = p - lampAt(band, sec, W, H);
    // Striking: the filament comes up unevenly over the first metres of sight.
    float strike = smoothstep(0.15, 0.75, dep) *
      (0.75 + 0.25 * step(0.35, hash11(band * 7.7 + floor(iTime * 11.0)) + dep));
    if (abs(sec - 2.0) < 0.5) {
      // A high-bay: a spun reflector open underneath, its gear box on top and a
      // drop rod up to the bridge. Only the lens under the bowl is lit.
      vec2 rq = vec2(length(lp.xz), lp.y);
      float bowl = max((rq.x + 0.73 * rq.y - 0.36) * 0.81, abs(rq.y - 0.15) - 0.15);
      float gear = sdCylY(lp - vec3(0.0, 0.38, 0.0), 0.13, 0.09);
      float rod = sdCylY(lp - vec3(0.0, 0.80, 0.0), 0.022, 0.36);
      glow = (1.0 - dead) * strike * (1.0 - smoothstep(0.0, 0.02, lp.y)) * step(rq.x, 0.33);
      return min(bowl, min(gear, rod));
    }
    float bulb = sdCylX(lp, 0.17, 0.14);
    // Cage bars over the bulb, so the light throws a striped shadow pattern.
    float bars = abs(mod(atan(lp.z, lp.y) * 3.0 / PI + 0.5, 1.0) - 0.5) - 0.16;
    glow = (1.0 - dead) * strike *
      (1.0 - smoothstep(0.0, 0.02, max(bulb, -bars - 0.4)));
    return bulb;
  }

  // --- hall 0: LOADING BAY -------------------------------------------------
  // Recessed landing doors every 12 m, alternating walls, their leaves rolling
  // aside as you come up on them.
  float mapLandings(vec3 p, float zc, float W, float H, out float mat) {
    mat = 5.0;
    float st = floor(zc / 12.0);
    float lz = zc - (st + 0.5) * 12.0;
    float side = mod(st, 2.0) * 2.0 - 1.0;
    float dep = deployStation((st + 0.5) * 12.0);

    // Wall-local frame: x is depth out of the wall, y is height, z is along.
    vec3 lp = vec3((p.x - side * W) * -side, p.y, lz);
    float frame = sdBox(lp - vec3(-0.10, 1.05, 0.0), vec3(0.22, 1.30, 0.95));
    float hole = sdBox(lp - vec3(-0.40, 1.00, 0.0), vec3(0.60, 1.05, 0.70));
    float d = max(frame, -hole);

    // The leaf itself, sliding into the jamb.
    float leaf = sdBox(lp - vec3(-0.30, 1.00, dep * 1.34), vec3(0.06, 1.00, 0.66));
    return min(d, leaf);
  }

  // --- hall 1: PISTON GALLERY ----------------------------------------------
  // A crank press out of each wall at every 6 m station: a spoked flywheel and
  // a crank disc on one shaft through a pedestal bearing, a connecting rod from
  // the crank pin to a crosshead running in guides, and the ram out of the
  // crosshead with a platen on its end. The rod really is the rod: the
  // crosshead stands at the exact slider-crank displacement of the pin
  // (pistonExtension in physics.ts, at this press's own radius and rod), so
  // the pin, the rod and the crosshead stay joined at every angle. Each
  // station runs 1.7 rad behind the last, so the gallery pulses as a wave, and
  // the whole press drives out of the wall as you come into range.
  float mapPistons(vec3 p, float zc, float W, float H, out float mat) {
    mat = 11.0;
    float st = floor(zc / 6.0);
    float dep = deployStation((st + 0.5) * 6.0);
    // Wall-local, both walls folded onto one: x out of the wall (the stowed
    // press hides behind it), y from the shaft's height, z along the hall.
    vec3 q = vec3(W - abs(p.x) + (1.0 - dep) * 2.0, p.y - 1.55, zc - (st + 0.5) * 6.0);
    float bound = sdBox(q - vec3(0.98, -0.56, -0.20), vec3(0.98, 1.0, 0.50));
    if (bound > 0.3) return bound;

    // The press: crank radius CR, rod CL, shaft at x = 0.45.
    const float CR = 0.26;
    const float CL = 0.80;
    float th = uMech.x + st * 1.7;
    float sn = CR * sin(th);
    float ext = CR * cos(th) + sqrt(CL * CL - sn * sn);
    vec2 pin = vec2(0.45 + CR * cos(th), sn);
    float xh = 0.45 + ext;   // the crosshead's centre

    // The cast frame: a pedestal bearing on a sole plate, a web to the bed,
    // the bed under the guides on a leg, and the guide posts and cheek.
    float frame = min(sdBox(q - vec3(0.45, -0.80, -0.26), vec3(0.16, 0.75, 0.09)),
                      sdBox(q - vec3(0.45, -1.52, -0.26), vec3(0.26, 0.03, 0.18)));
    frame = min(frame, sdCylZ(q - vec3(0.45, 0.0, -0.26), 0.11, 0.09));
    frame = min(frame, sdBox(q - vec3(0.45, -0.55, -0.10), vec3(0.12, 0.10, 0.14)));
    frame = min(frame, sdBox(q - vec3(0.96, -0.55, 0.04), vec3(0.66, 0.10, 0.07)));
    frame = min(frame, sdBox(q - vec3(1.55, -1.05, 0.04), vec3(0.07, 0.45, 0.07)));
    frame = min(frame, sdBox(vec3(abs(q.x - 1.25) - 0.37, q.y + 0.30, q.z - 0.04), vec3(0.03, 0.15, 0.05)));
    frame = min(frame, sdBox(q - vec3(1.25, 0.0, 0.135), vec3(0.40, 0.17, 0.015)));

    // The flywheel: a heavy rim on six tapered spokes and a hub, turning with
    // the crank, outboard of the bearing.
    vec3 f = q - vec3(0.45, 0.0, -0.50);
    float r = length(f.xy);
    float ang = atan(f.y, f.x) - th;
    float sa = 2.0 * PI / 6.0;
    float fa = (fract(ang / sa + 0.5) - 0.5) * sa;
    float spoke = max(max(abs(r * sin(fa)) - mix(0.035, 0.022, r / 0.42), r - 0.40), abs(f.z) - 0.025);
    float wheel = min(max(abs(r - 0.38) - 0.05, abs(f.z) - 0.06), spoke);
    wheel = min(wheel, sdCylZ(f, 0.09, 0.08));
    frame = min(frame, wheel);

    // The bright work: the shaft, the crank disc, the pin, the guide bars,
    // the crosshead and the ram.
    float shaft = sdCylZ(q - vec3(0.45, 0.0, -0.31), 0.06, 0.31);
    float disc = sdCylZ(q - vec3(0.45, 0.0, -0.08), 0.32, 0.035);
    float crankPin = sdCylZ(q - vec3(pin, -0.01), 0.045, 0.07);
    float guides = sdBox(vec3(q.x - 1.25, abs(q.y) - 0.125, q.z - 0.04), vec3(0.40, 0.025, 0.08));
    float head = sdBox(q - vec3(xh, 0.0, 0.04), vec3(0.09, 0.10, 0.08));
    float ram = sdCylX(q - vec3(xh + 0.21, 0.0, 0.04), 0.05, 0.12);
    float bright = min(min(shaft, disc), min(crankPin, min(guides, min(head, ram))));

    // The connecting rod, in the plane in front of the disc: a bar from the
    // pin to the crosshead with a boss at each end.
    vec3 cq = q - vec3(0.0, 0.0, 0.04);
    vec2 ab = vec2(xh, 0.0) - pin;
    vec2 ap = cq.xy - pin;
    float tt = clamp(dot(ap, ab) / dot(ab, ab), 0.0, 1.0);
    float bar = max(length(ap - ab * tt) - 0.04, abs(cq.z) - 0.03);
    float rod = min(bar, min(sdCylZ(cq - vec3(pin, 0.0), 0.08, 0.04), sdCylZ(cq - vec3(xh, 0.0, 0.0), 0.06, 0.045)));

    // The platen, in hazard paint: what you do not want to be in front of.
    float platen = sdBox(q - vec3(xh + 0.37, 0.0, 0.04), vec3(0.04, 0.24, 0.24));

    float d = frame;
    if (bright < d) { d = bright; mat = 3.0; }
    if (rod < d) { d = rod; mat = 5.0; }
    if (platen < d) { d = platen; mat = 1.0; }
    return d;
  }

  // --- hall 2: THE LONG RUN ------------------------------------------------
  // Nearly empty and far too big: a crane hall with nothing left to lift. A
  // stanchion stands proud of each wall every 9 m, carrying a plate girder
  // runway with the crane rail on top, and a roof truss spans the hall halfway
  // between the stations. At each station an overhead crane lowers itself out
  // of the roof onto the rails: a box girder between two end carriages on
  // their wheels, a hoist hung under the girder with its chain (swinging,
  // because your own footfalls shake it) down to a hook block, and a high-bay
  // under the girder (mapLamps).

  /**
   * A Pratt roof truss across the hall at tz along it: a top chord under the
   * slab, a bottom chord LR_TRUSS_D under it, a post every 1.5 m and in each
   * panel a diagonal falling toward the middle. Below the bottom chord only a
   * bound is answered.
   */
  const float LR_TRUSS_D = 0.88;
  float roofTruss(float x, float y, float tz, float H) {
    float yt = H - 0.16;
    float yb = yt - LR_TRUSS_D;
    float bound = max(yb - 0.10 - y, abs(tz) - 0.10);
    if (bound > 0.3) return bound;
    float ym = y - (yt + yb) * 0.5;
    float chords = sdBox2(vec2(abs(ym) - LR_TRUSS_D * 0.5, tz), vec2(0.075, 0.09));
    float ax = abs(x);
    float post = sdBox2(vec2(ax - 1.5 * floor(ax / 1.5 + 0.5), ym), vec2(0.045, LR_TRUSS_D * 0.5));
    vec2 a = vec2(ax - 1.5 * floor(ax / 1.5) - 0.75, ym) + vec2(0.75, LR_TRUSS_D * 0.5);
    vec2 ab = vec2(1.5, LR_TRUSS_D);
    float diag = length(a - ab * clamp(dot(a, ab) / dot(ab, ab), 0.0, 1.0)) - 0.04;
    return min(chords, max(min(post, diag), abs(tz) - 0.06));
  }

  float mapLongRun(vec3 p, float zc, float W, float H, out float mat) {
    mat = 5.0;
    float st = floor(zc / 9.0);
    float lz = zc - (st + 0.5) * 9.0;
    float side = mod(st, 2.0) * 2.0 - 1.0;
    float dep = deployStation((st + 0.5) * 9.0);

    // The crane, stowed up in the roof until called: everything is measured
    // from yr, the wheels' tread, which lands on the rail's head (H - 1.10).
    float drop = (1.0 - dep) * 3.2;
    float yr = H - 1.10 + drop;
    vec3 q = vec3(p.x, p.y - yr, lz);
    float xh = side * W * 0.45;   // the hoist, and the chain under it

    // The chain: a capsule from the hoist's drum to the hook block, laid along
    // the pendulum; the block and its hook hang square to the chain.
    float ca = uMech.w;
    float len = 2.4 * dep;
    vec2 dn = vec2(sin(ca), -cos(ca));
    vec3 ap = q - vec3(xh, -0.42, 0.0);
    float tt = clamp(dot(ap.xy, dn) / max(len, 1e-3), 0.0, 1.0) * len;
    float d = length(ap - vec3(dn * tt, 0.0)) - 0.035;
    vec3 hb = ap - vec3(dn * len, 0.0);
    hb = vec3(dot(hb.xy, vec2(-dn.y, dn.x)), -dot(hb.xy, dn), hb.z);
    float hook = sdTorusX(hb - vec3(0.0, -0.52, 0.0), 0.13, 0.04);
    if (hook < d) d = hook;
    float block = sdBox(hb - vec3(0.0, -0.18, 0.0), vec3(0.10, 0.18, 0.15));
    if (block < d) { d = block; mat = 1.0; }

    // The crane itself lies inside |lz| < 1.85 and 0.7 of y = yr + 0.2.
    float craneB = max(abs(lz) - 1.85, abs(q.y - 0.2) - 0.7);
    if (craneB > 0.3) {
      d = min(d, craneB);
    } else {
      float xe = W - 0.45;   // over the rails
      float girder = min(sdBox(q - vec3(0.0, 0.55, 0.0), vec3(xe - 0.18, 0.30, 0.24)),
                         sdBox(q - vec3(0.0, 0.25, 0.0), vec3(xe - 0.18, 0.025, 0.32)));
      vec3 e = vec3(abs(q.x) - xe, q.y, q.z);
      float ends = sdBox(e - vec3(0.0, 0.40, 0.0), vec3(0.20, 0.17, 1.60));
      vec3 h = q - vec3(xh, 0.0, 0.0);
      float hoist = min(sdBox(h - vec3(0.0, 0.16, 0.0), vec3(0.42, 0.06, 0.36)),
                        sdCylX(h - vec3(0.0, -0.18, 0.0), 0.24, 0.38));
      hoist = min(hoist, sdCylX(h - vec3(side * 0.62, -0.14, 0.0), 0.16, 0.22));
      float yellow = min(girder, min(ends, hoist));
      if (yellow < d) { d = yellow; mat = 11.3; }
      float wheels = sdCylX(vec3(e.x, q.y - 0.20, abs(q.z) - 1.22), 0.20, 0.07);
      if (wheels < d) { d = wheels; mat = 5.0; }
    }

    // The roof trusses, halfway between the stations from the first to the
    // last: at 9, 18 and 27 m into the hall.
    float local = zc - SEC_LEN * floor(zc / SEC_LEN);
    float truss = max(roofTruss(p.x, p.y, zc - 9.0 * floor(zc / 9.0 + 0.5), H), abs(local - 18.0) - 9.5);
    if (truss < d) { d = truss; mat = 11.0; }

    // The steelwork along the walls, folded onto one wall: u is the depth out
    // of it. It runs over the first three stations and ends on a stanchion: the
    // fourth is in the funnel, where the walls lean in. All of it lies inside
    // u < 0.79 and run < 0, so well clear of that one bound answers for the lot.
    float u = W - abs(p.x);
    float run = abs(local - 13.5) - 9.34;
    float bound = max(u - 0.79, run);
    if (bound > 0.3) return min(d, bound);
    float yc = H - 1.66;   // the runway's centre line; the rail's head is at H - 1.10
    vec2 g = vec2(u - 0.45, p.y - yc);
    float girder = min(sdBox2(vec2(g.x, abs(g.y) - 0.40), vec2(0.22, 0.04)), sdBox2(g, vec2(0.03, 0.40)));
    float rail = max(sdBox2(g - vec2(0.0, 0.50), vec2(0.04, 0.06)), run);
    vec2 c = vec2(u - 0.45, lz);
    float col = min(sdBox2(vec2(abs(c.x) - 0.23, c.y), vec2(0.025, 0.22)), sdBox2(c, vec2(0.23, 0.02)));
    col = min(max(col, p.y - (yc - 0.44)), sdBox(vec3(c.x, p.y - 0.02, c.y), vec3(0.34, 0.02, 0.32)));
    if (rail < d) { d = rail; mat = 5.0; }
    float frame = min(max(girder, run), col);
    if (frame < d) { d = frame; mat = 11.0; }
    return d;
  }

  // --- hall 3: COOLANT TIER ------------------------------------------------
  // Pipe bundles chased along all four corners; the hall is choked with
  // plumbing, and the valve wheels swing out and start turning as you arrive.
  float mapCoolant(vec3 p, float zc, float W, float H, out float mat) {
    mat = 3.0;
    // Folding by abs() puts the sample in one corner's frame, so a single
    // length() is the exact distance to all four pipe runs at once.
    vec2 q = abs(vec2(p.x, p.y - H * 0.5)) - vec2(W - 0.42, H * 0.5 - 0.42);
    float pipe = length(q) - 0.24;
    float bundle = length(abs(q) - 0.34) - 0.13;

    float st = floor(zc / 6.0);
    float lz = zc - (st + 0.5) * 6.0;
    float dep = deployStation((st + 0.5) * 6.0);
    vec3 vp = vec3(W - abs(p.x) - (1.0 - dep) * 0.85, p.y - 1.35, lz);
    vp.yz = rot(uMech.x * 0.35 * dep + st) * vp.yz;
    float wheel = sdTorusX(vp - vec3(-0.14, 0.0, 0.0), 0.42 * dep, 0.06);

    return min(min(pipe, bundle), wheel);
  }

  // --- hall 4: GEARWORKS ---------------------------------------------------
  // A gear train stands out of each wall at every 12 m station: two 18-tooth
  // wheels side by side and a 10-tooth pinion driving the first from above,
  // each on its shaft out of a pillow block on a cast bedplate. The wheels
  // drive out of the wall and spin up to the integrated flywheel rate as you
  // come level with them; a guard rail keeps the walkway off them.

  /** A 2D section extruded half-width h along x. */
  float extrudeX(float d2, float x, float h) {
    vec2 w = vec2(d2, abs(x) - h);
    return min(max(w.x, w.y), 0.0) + length(max(w, 0.0));
  }

  /**
   * A spur gear on the x axis, turned to angle ang: N teeth on pitch radius Rp
   * (module 2 Rp / N, full-depth teeth, a 0.15 face half-width). The bare
   * teeth go to 'rim'; the painted ring, the hub and the arms (or a plain web
   * when arms is 0) are the return. Outside its tip cylinder only that cylinder is answered.
   */
  float spurGear(vec3 a, float ang, float N, float Rp, float arms, out float rim) {
    float m = 2.0 * Rp / N;
    float Rt = Rp + m;
    float r = length(a.yz);
    rim = 1e3;
    if (r - Rt > 0.25) return max(r - Rt, abs(a.x) - 0.21);
    float Rr = Rp - 1.25 * m;
    float Ri = Rr - m;
    float sect = 2.0 * PI / N;
    float fl = (fract(ang / sect + 0.5) - 0.5) * sect;
    vec2 q = r * vec2(cos(fl), sin(fl));
    // A tapered tooth: 0.30 of the pitch wide at the root, 0.17 at the tip.
    float hw = Rp * sect * mix(0.30, 0.17, clamp((q.x - Rr) / (Rt - Rr), 0.0, 1.0));
    float tooth = max(abs(q.y) - hw, q.x - Rt) * 0.8;
    rim = extrudeX(max(tooth, Rr - 0.02 - q.x), a.x, 0.15);
    float ring = extrudeX(max(r - Rr, Ri - r), a.x, 0.15);
    float hub = min(ring, extrudeX(r - 0.13 - 0.12 * Rp, a.x, 0.21));
    if (arms < 0.5) return min(hub, extrudeX(r - Ri - 0.02, a.x, 0.07));
    float sa = 2.0 * PI / arms;
    float fa = (fract(ang / sa + 0.5) - 0.5) * sa;
    vec2 k = r * vec2(cos(fa), sin(fa));
    float arm = max(abs(k.y) - mix(0.11, 0.075, clamp(r / Ri, 0.0, 1.0)), r - Ri - 0.04);
    return min(hub, extrudeX(arm, a.x, 0.06));
  }

  float mapGearworks(vec3 p, float zc, float W, float H, out float mat) {
    mat = 12.0;
    float u = W - abs(p.x);   // depth out of the wall, both walls folded onto one

    // The guard rail, 1.95 m out: a top and a mid rail on posts every 2.45 m,
    // from 1.5 m inside the bulkhead to the funnel, where the walls close in.
    float local = zc - 4.0 * SEC_LEN;
    float run = abs(local - 13.75) - 12.25;
    float ug = u - 1.95;
    float rails = min(length(vec2(ug, p.y - 1.05)) - 0.03, length(vec2(ug, p.y - 0.55)) - 0.022);
    float pz = local - 1.5 - 2.45 * floor((local - 1.5) / 2.45 + 0.5);
    float post = max(length(vec2(ug, pz)) - 0.03, p.y - 1.05);
    float d = max(min(rails, post), run - 0.05);
    // Everything else lies within 0.9 m of the wall.
    if (u > 1.2) return min(d, u - 0.9);

    float st = floor(zc / 12.0);
    float dir = mod(st, 2.0) < 0.5 ? 1.0 : -1.0;
    float dep = deployStation((st + 0.5) * 12.0);
    // Wall-local: x out of the wall, y up, z along (mirrored every other station).
    vec3 w = vec3(u, p.y, (zc - (st + 0.5) * 12.0) * dir);

    // The bedplate, a cast iron frame on the wall behind the train.
    vec3 bp = w - vec3(0.0, 2.55, -0.7);
    float plate = sdBox(bp - vec3(0.03, 0.0, 0.0), vec3(0.03, 2.35, 4.25));
    float border = max(sdBox(bp - vec3(0.06, 0.0, 0.0), vec3(0.06, 2.35, 4.25)),
                       -sdBox(bp, vec3(0.2, 2.23, 4.13)));
    float frame = min(plate, border);

    // Three shafts: wheel A, wheel B meshing with it, pinion C over A at 60 deg.
    vec2 cA = vec2(2.3, -1.62);
    vec2 cB = vec2(2.3, 1.62);
    vec2 cC = vec2(3.56, -3.802);
    float blocks = min(sdBox(w - vec3(0.22, cA), vec3(0.14, 0.24, 0.24)),
                   min(sdBox(w - vec3(0.22, cB), vec3(0.14, 0.24, 0.24)),
                       sdBox(w - vec3(0.22, cC), vec3(0.14, 0.18, 0.18)))) - 0.02;

    // What turns drives out of the wall and spins up as the station deploys.
    vec3 m = w + vec3((1.0 - dep) * 1.3, 0.0, 0.0);
    float spin = uMech.x * dep;
    vec3 a = m - vec3(0.55, cA);
    vec3 b = m - vec3(0.55, cB);
    vec3 c = m - vec3(0.55, cC);
    float shafts = min(min(sdCylX(a - vec3(-0.15, 0.0, 0.0), 0.10, 0.40),
                           sdCylX(b - vec3(-0.15, 0.0, 0.0), 0.10, 0.40)),
                       sdCylX(c - vec3(-0.15, 0.0, 0.0), 0.08, 0.40));
    float caps = min(min(sdCylX(a - vec3(0.27, 0.0, 0.0), 0.14, 0.04),
                         sdCylX(b - vec3(0.27, 0.0, 0.0), 0.14, 0.04)),
                     sdCylX(c - vec3(0.27, 0.0, 0.0), 0.11, 0.04));
    // Phased so the teeth mesh at both contacts: B a half tooth behind A,
    // C a sixth of a tooth on, turning 1.8 times as fast.
    float sb = 2.0 * PI / 18.0;
    float rimA, rimB, rimC;
    float gA = spurGear(a, atan(a.z, a.y) + spin, 18.0, 1.62, 6.0, rimA);
    float gB = spurGear(b, atan(b.z, b.y) - spin + 0.5 * sb, 18.0, 1.62, 6.0, rimB);
    float gC = spurGear(c, atan(c.z, c.y) - spin * 1.8 + PI / 30.0, 10.0, 0.90, 0.0, rimC);
    float body = min(blocks, min(gA, min(gB, gC)));
    float bright = min(min(rimA, rimB), min(rimC, caps));
    float steel = min(frame, shafts);

    if (body < d) { d = body; mat = 11.0; }
    if (steel < d) { d = steel; mat = 5.0; }
    if (bright < d) { d = bright; mat = 3.0; }
    return d;
  }

  // --- hall 5: BRAKE RUN ---------------------------------------------------
  // The narrowest hall. Guide rails run its whole length at shoulder height and
  // the shoe housings clamp onto them, one bank at a time, as you walk up.
  float mapBrakeRun(vec3 p, float zc, float W, float H, out float mat) {
    mat = 5.0;
    float rail = sdBox2(vec2(abs(p.x) - (W - 0.30), p.y - 1.75), vec2(0.30, 0.13));
    float st = floor(zc / 3.0);
    float lz = zc - (st + 0.5) * 3.0;
    float dep = deployStation((st + 0.5) * 3.0);
    vec3 hp = vec3(abs(p.x) - (W - 0.42) - (1.0 - dep) * 0.42, p.y - 1.75, lz);
    float housing = sdBox(hp, vec3(0.34, 0.32, 0.50));
    float bolt = sdCylX(vec3(hp.x, hp.y, abs(hp.z) - 0.38), 0.07, 0.40);
    return min(rail, min(housing, bolt));
  }

  // --- hall 6: FURNACE FLOOR -----------------------------------------------
  // Molten tap channels run the walls behind hoods that slide back as you pass,
  // and a kerb marks the lip where the plate stops and the folding span begins.
  float mapFurnace(vec3 p, float zc, float W, float H, out float mat) {
    mat = 8.0;
    float st = floor(zc / 9.0);
    float dep = deployStation((st + 0.5) * 9.0);
    float channel = sdBox2(vec2(abs(p.x) - (W - 0.12), p.y - 1.15), vec2(0.16, 0.30));
    float hood = sdBox2(vec2(abs(p.x) - (W - 0.34), p.y - 1.70 + (1.0 - dep) * 0.52),
                        vec2(0.38, 0.10));
    float kerb = sdBox(vec3(p.x, p.y - 0.13, abs(cycd(zc - SPAN_MID)) - SPAN_HALF),
                       vec3(W, 0.13, 0.20));
    if (hood < channel) { channel = hood; mat = 0.0; }
    if (kerb < channel) { channel = kerb; mat = 1.0; }
    return channel;
  }

  /** Dispatch a sample to one hall's signature machinery. */
  float secFeature(float i, vec3 p, float zc, float W, float H, out float mat) {
    if (i < 0.5) return mapLandings(p, zc, W, H, mat);
    if (i < 1.5) return mapPistons(p, zc, W, H, mat);
    if (i < 2.5) return mapLongRun(p, zc, W, H, mat);
    if (i < 3.5) return mapCoolant(p, zc, W, H, mat);
    if (i < 4.5) return mapGearworks(p, zc, W, H, mat);
    if (i < 5.5) return mapBrakeRun(p, zc, W, H, mat);
    return mapFurnace(p, zc, W, H, mat);
  }

  // --- every boundary, made physical ---------------------------------------
  // A bulkhead portal stands on each of the seven joins. It is the same frame
  // every time, sized to the profile the cross-fade has already funnelled the
  // corridor down to — so walking the lap is a walk through seven identical
  // doorways, and the seam from the last hall to the first is one of them. Each
  // one is shut when you first see it and rolls its shutter up as you approach.
  // The leaf comes back apart, with the height up it (lift), for its own material.
  float mapPortal(vec3 p, float zc, float W, float H, out float leaf, out float lift) {
    float nearest = floor(zc / SEC_LEN + 0.5) * SEC_LEN;
    float dz = zc - nearest;
    float dep = deployStation(nearest);

    float slab = sdBox(vec3(p.x, p.y - H * 0.5, dz), vec3(W + 1.2, H * 0.5 + 1.2, 0.36));
    float hole = sdBox(vec3(p.x, p.y - H * 0.5 - 0.10, dz), vec3(W - 0.16, H * 0.5 - 0.06, 1.0));
    float frame = max(slab, -hole);

    // The roller shutter, corrugated, riding up into the lintel.
    float sy = p.y - dep * (H + 0.2);
    float corr = abs(mod(sy + 0.09, 0.18) - 0.09) - 0.055;
    leaf = sdBox(vec3(p.x, sy - H * 0.5, dz), vec3(W - 0.18, H * 0.5, 0.05 + corr * 0.2));
    lift = sy;

    // A shallow threshold plate you can see (and feel) yourself step over.
    float sill = sdBox(vec3(p.x, p.y - 0.03, dz), vec3(W, 0.03, 0.30));
    return min(frame, sill);
  }

`
