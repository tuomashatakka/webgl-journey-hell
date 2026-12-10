import { normalLoop, normalTetra, occlusion } from '𐕣/glsl/march'


export const fittingsGlsl = `  // --- the fittings ---------------------------------------------------------
  //
  // Dispatched on the section's type, mirroring foundry's secFeature(): an
  // if-chain on a float, because GLSL ES 1.00 has no switch and cannot index an
  // array with anything but a loop counter.
  //
  // Everything repeats through latt()/lattN(), so a row of forty lockers costs
  // one rounded box and a lane of rope floats costs one sphere.
  //
  // Each family opens by declaring how far it reaches in off the surface it
  // hangs on, and hands back that bound when the point is clear of it. Without
  // this every step of a march across a twenty-two metre pool evaluates a lane
  // rope it is nowhere near, and the wide rooms — the ones with the most open
  // air to cross — pay the most. It is worth roughly half the frame.
  //
  // The distance used has to be per-AXIS, which is the part that is easy to get
  // wrong: the obvious -air is the distance to the nearest face of the shell
  // counting floor and ceiling, so in a room 4.2 high it never exceeds 2.1, and
  // a bound written against it for something reaching 3.2 in off a side wall can
  // never clear no matter how far away you stand. Wall fittings are bounded on
  // hx, ceiling fittings on hy, and a fitting in a corner on the max of the two
  // — max, because outside a box the distance is at least the largest of the
  // per-axis overshoots, which makes it both correct and the tightest of the
  // cheap options.
  // THE LOCKER ROW's doors in cell kk of a bank, both tiers. A door is hinged
  // on its cell's lower edge at the bank's face and swings out toward the
  // cell's upper edge, so an open one never leaves its own cell along the
  // bank; the caller asks for its own cell and the nearer neighbour, and
  // that is every door the point can be nearest to. A shut door is the face.
  float lockerDoors(float kk, float zr, float u, float y, float side, float n) {
    if (abs(kk) > n) return 1e5;
    vec2  r = vec2(u - LOCK_D, zr - kk * LOCK_P + LOCK_P * 0.5 - 0.01);
    float d = 1e5;
    for (int i = 0; i < 2; i++) {
      float tier = float(i);
      float a    = lockerSwing(kk, side, tier);
      if (a > 0.0) {
        vec2  dir = vec2(sin(a), cos(a));
        float al  = dot(r, dir) - 0.185;
        float ac  = r.x * dir.y - r.y * dir.x;
        float ty  = tier < 0.5 ? 0.58 : 0.5 * (LOCK_SPLIT + 1.87);
        d = min(d, sdBox(vec3(ac, y - ty, al), vec3(0.011, 0.41, 0.185)));
      }
    }
    return d;
  }

  float sectionProps(vec3 qs, vec4 B, vec4 C, vec4 D) {
    float W = B.y;
    float H = B.z;
    float t = C.y;
    float d = 1e5;

    float hx = W - abs(qs.x);   // to the nearer side wall
    float hy = H - qs.y;        // to the ceiling

    // The flood in this section's own frame, held off the floor and the ceiling
    // so what floats on it still reads once the building is full.
    float wy  = clamp(uWave.x - B.x, 0.35, H - 0.5);
    float dec = decay();
    gMat = MAT_TILE;

    // WHAT MOVED IN. Every room gets this, because the flood reaches every room:
    // a skirt of weed on the walls at the waterline, thickening with the lap.
    // Bounded on a slab of its own, so crossing the middle of a twenty-two metre
    // pool costs one max and one branch.
    // Scaled to the room, and hard. A frond sized for a sixteen-metre hall is a
    // green scaffold pole lying across a 1.8m service corridor -- the same
    // absolute size that reads as weed in THE CISTERN blocks THE DRAIN outright.
    float gs = clamp(min(W, H) * 0.28, 0.22, 0.75);
    float gb = max(abs(qs.y - wy) - gs, hx - gs * 0.85);
    if (gb < BOUND_SLACK) {
      float lz = latt(qs.z, 0.62);
      float gh = hash21(vec2(floor(qs.z / 0.62), sign(qs.x) * 3.0) + 7.7);
      float gr = (0.016 + 0.020 * gh) * gs * 1.4 * smoothstep(0.04, 0.60, dec);
      vec3  gp = vec3(abs(qs.x) - (W - 0.03), qs.y - wy + (gh - 0.5) * 0.22 * gs, lz);
      PUT(sdSeg(gp, vec3(0.0), gs * vec3(-0.50 - gh * 0.40, -0.42 - gh * 0.70, (gh - 0.5) * 0.6), gr), MAT_LEAF)
      PUT(sdSeg(gp, vec3(0.0), gs * vec3(-0.26 - gh * 0.30,  0.36 + gh * 0.40, (0.5 - gh) * 0.7), gr * 0.8), MAT_LEAF)
    }
    else d = gb;

    if (t < 0.5) {
      // Ropes sit in a thin slab at the waterline and span the room; the ladder
      // hugs the wall, and the platform reaches 3.2 in — but only in the one
      // hall tall enough to have one, so the shallow rooms are not made to pay
      // for it. Branching on H is free here: it is a uniform.
      float reach = H > 8.0 ? 3.25 : 1.35;
      float bt = min(abs(qs.y - wy) - 0.12, hx - reach);
      if (bt > BOUND_SLACK) return min(d, bt);
      // TILE — the swimming halls.
      // Lane ropes, bobbing on the flood. Offset half a lane off centre so the
      // aisle does not have to eat one whole rope to let you through.
      float bob   = sin(qs.z * 0.7 + iTime * 0.9) * 0.03;
      float lanes = floor(max(W - 2.0, 0.0) / 2.4);
      PUT(sdSphere(vec3(lattN(qs.x - 1.2, 2.4, lanes),
                        qs.y - wy - bob, latt(qs.z, 0.36)), 0.075), MAT_FLOAT)

      // A wall ladder: two stringers 0.44 apart, rungs every 0.30.
      vec3 lp = vec3(abs(qs.x) - (W - 0.18), qs.y - 1.1, qs.z - B.w * 0.32);
      PUT(sdCapsuleY(vec3(lp.x, lp.y, abs(lp.z) - 0.22), 1.1, 0.045), MAT_METAL)
      PUT(sdCapsuleZ(vec3(lp.x, lattN(lp.y, 0.30, 3.0), lp.z), 0.22, 0.030), MAT_METAL)

      // Poolside planters. The only green this building ever had on purpose, and
      // the reason sdSeg exists: three aimed capsules out of a pot is the
      // cheapest thing that still reads as a plant from across a pool.
      vec3 pl = vec3(abs(qs.x) - (W - 0.52), qs.y, latt(qs.z, 7.5));
      PUT(sdRoundBox(vec3(pl.x, pl.y - 0.25, pl.z), vec3(0.28, 0.25, 0.28), 0.06), MAT_PAINT)
      vec3 pb = vec3(pl.x, pl.y - 0.46, pl.z);
      PUT(min(min(sdSeg(pb, vec3(0.0), vec3(-0.58, 0.66, 0.16), 0.042),
                  sdSeg(pb, vec3(0.0), vec3(-0.16, 0.98, -0.38), 0.042)),
              sdSeg(pb, vec3(0.0), vec3(0.14, 0.82, 0.48), 0.042)), MAT_LEAF)

      // The deep room gets a dive platform. Among the tiled halls only THE
      // DIVING WELL is this tall, so the height is the test.
      if (H > 8.0) {
        vec3 dp = vec3(abs(qs.x) - (W - 1.5), qs.y - H * 0.55, qs.z - B.w * 0.70);
        PUT(sdRoundBox(dp, vec3(1.5, 0.10, 1.1), 0.05), MAT_CONC)
        PUT(sdCapsuleY(vec3(dp.x, qs.y - H * 0.275, dp.z), H * 0.275, 0.13), MAT_CONC)
      }
    }
    else if (t < 1.5) {
      // Conduit runs the ceiling corner, so it is bounded on both axes at once.
      float bt = max(hx - 0.34, hy - 0.62);
      if (bt > BOUND_SLACK) return min(d, bt);

      // GUTTER — the service runs. Three conduits along the ceiling, and a
      // junction box dropped off them every few metres.
      vec3 cp = vec3(abs(qs.x) - (W - 0.22), qs.y - (H - 0.30), qs.z);
      PUT(sdCapsuleZ(vec3(cp.x, lattN(cp.y, 0.26, 1.0), 0.0), 1e4, 0.055), MAT_METAL)
      PUT(sdRoundBox(vec3(cp.x, cp.y + 0.55, latt(qs.z, 4.2)),
                     vec3(0.12, 0.20, 0.26), 0.03), MAT_PAINT)
    }
    else if (t < 2.5) {
      // The columns hug the walls; the flume swings far out into the room, so
      // it gets its own bounding sphere rather than dragging the columns' bound
      // out to meet it.
      vec3  fc = vec3(qs.x - (W - 5.0), qs.y - H * 0.62, qs.z - B.w * 0.5);
      float bt = min(hx - 2.50, length(fc) - 5.2);
      if (bt > BOUND_SLACK) return min(d, bt);

      // VAULT — THE GRAND HALL. Columns down both sides, and the flume.
      // Each column carries the rib over it: a plinth, a torus at the foot, a
      // shaft, a necking and a capital whose top is buried in the rib where
      // the rib's soffit crosses the column line.
      float R  = vaultRadius(B);
      float cx = W - 1.7;
      float ct = H - R + sqrt((R - VAULT_RIB) * (R - VAULT_RIB) - cx * cx);
      vec3  cp = vec3(abs(qs.x) - cx, qs.y, latt(qs.z, VAULT_BAY));
      float cl = sdCylY(cp - vec3(0.0, ct * 0.5, 0.0), ct * 0.5, 0.48);
      cl = min(cl, sdRoundBox(cp - vec3(0.0, 0.30, 0.0), vec3(0.68, 0.30, 0.68), 0.04));
      cl = min(cl, sdTorus((cp - vec3(0.0, 0.68, 0.0)).xzy, 0.50, 0.09));
      cl = min(cl, sdTorus((cp - vec3(0.0, ct - 0.78, 0.0)).xzy, 0.48, 0.06));
      cl = min(cl, sdRoundBox(cp - vec3(0.0, ct - 0.34, 0.0), vec3(0.62, 0.20, 0.62), 0.05));
      cl = min(cl, sdRoundBox(cp - vec3(0.0, ct - 0.02, 0.0), vec3(0.74, 0.14, 0.74), 0.02));
      PUT(cl, MAT_CONC)

      // Planters between the columns, on the scale of the room they stand in.
      vec3 vp = vec3(abs(qs.x) - (W - 0.80), qs.y, latt(qs.z - 3.0, 6.0));
      PUT(sdRoundBox(vec3(vp.x, vp.y - 0.36, vp.z), vec3(0.42, 0.36, 0.42), 0.07), MAT_PAINT)
      vec3 vb = vec3(vp.x, vp.y - 0.66, vp.z);
      PUT(min(min(sdSeg(vb, vec3(0.0), vec3(-0.86, 0.92, 0.24), 0.055),
                  sdSeg(vb, vec3(0.0), vec3(-0.22, 1.44, -0.56), 0.055)),
              sdSeg(vb, vec3(0.0), vec3(0.20, 1.20, 0.70), 0.055)), MAT_LEAF)

      // The waterslide: a quarter of a torus swooping from high on one wall down
      // toward the water. A swept tube is not an exact SDF and is not worth the
      // step factor; a clipped torus is exact, and reads as a flume.
      vec3  fp    = vec3(qs.x - (W - 5.0), qs.y - H * 0.62, qs.z - B.w * 0.5);
      float flume = sdTorus(fp.yzx, 4.2, 0.80);
      flume = max(flume, fp.y);    // the descending half
      flume = max(flume, -fp.z);   // ...and only the near quarter of it
      PUT(flume, MAT_PAINT)
      PUT(sdCapsuleY(vec3(fp.x, qs.y - H * 0.31, fp.z - 4.2), H * 0.31, 0.16), MAT_METAL)
    }
    else if (t < 3.5) {
      float bt = max(hx - LOCK_REACH, qs.y - 2.16);
      if (bt > BOUND_SLACK) return min(d, bt);

      // LOCKER — a bank of two-tier steel lockers down each wall, a whole
      // number of doors centred on the room and ending clear of the doorways'
      // erode, on a recessed kick plinth under a
      // top sloped back to the wall so nothing can be left on it. Doors hang
      // open here and there, more every lap, and each open one shows the
      // empty locker behind it. A slatted bench on two steel frames stands in
      // front of each bank every LOCK_BENCH.
      float u  = hx;
      float zr = qs.z - B.w * 0.5;
      float lb = max(u - LOCK_D - LOCK_P, qs.y - 2.16);
      if (lb < BOUND_SLACK) {
        float n    = floor((B.w * 0.5 - 1.7) / LOCK_P - 0.5);
        float side = sign(qs.x);
        float k    = floor(zr / LOCK_P + 0.5);
        float cz   = zr - k * LOCK_P;
        float bank = max(max(abs(u - LOCK_D * 0.5) - LOCK_D * 0.5, abs(qs.y - 1.075) - 1.075),
                         abs(zr) - (n + 0.5) * LOCK_P);
        bank = max(bank, (qs.y - 2.15 + 0.56 * u) * 0.8725);
        bank = max(bank, -max(LOCK_D - 0.05 - u, qs.y - 0.14));
        if (abs(k) <= n) {
          for (int i = 0; i < 2; i++) {
            float tier = float(i);
            if (lockerSwing(k, side, tier) > 0.0) {
              float ty = tier < 0.5 ? 0.58 : 0.5 * (LOCK_SPLIT + 1.87);
              bank = max(bank, -sdBox(vec3(u - 0.255, qs.y - ty, cz), vec3(0.235, 0.40, 0.18)));
            }
          }
        }
        PUT(bank, MAT_LOCKER)
        PUT(min(lockerDoors(k, zr, u, qs.y, side, n),
                lockerDoors(k + (cz > 0.0 ? 1.0 : -1.0), zr, u, qs.y, side, n)), MAT_LOCKER)
      }
      else d = min(d, lb);

      float bu = u - 0.98;
      float zb = latt(zr, LOCK_BENCH);
      float bb = max(abs(bu) - 0.20, qs.y - 0.47);
      if (bb < BOUND_SLACK) {
        PUT(sdRoundBox(vec3(lattN(bu, 0.12, 1.0), qs.y - 0.43, zb), vec3(0.046, 0.016, 1.0), 0.008), MAT_WOOD)
        float fr = sdBox(vec3(bu, qs.y - 0.205, abs(zb) - 0.80), vec3(0.16, 0.205, 0.018));
        fr = max(fr, -sdBox(vec3(bu, qs.y - 0.20, 0.0), vec3(0.125, 0.165, 1.0)));
        PUT(fr, MAT_METAL)
        PUT(sdCapsuleZ(vec3(bu, qs.y - 0.10, zb), 0.80, 0.016), MAT_METAL)
      }
      else d = min(d, bb);
    }
    else if (t < 4.5) {
      float bt = hx - PLANT_REACH;
      if (bt > BOUND_SLACK) return min(d, bt);

      // PLANT — the filter hall under the pools. Down each side, on one line
      // PLANT_OFF out of the wall, a bay of PLANT_BAY holds a sand filter and
      // the pump that feeds it, and a header runs over both under the slab on
      // hangers. Everything stands on a concrete pad; the flood is over the
      // pumps from the first lap, so what reads above it is the filters' heads,
      // the risers and the valve wheels, and the drowned sets through the water.
      vec3 pp = vec3(abs(qs.x) - (W - 0.30), qs.y, qs.z);
      PUT(sdCapsuleZ(vec3(pp.x, lattN(pp.y - 1.9, 0.42, 3.0), 0.0), 1e4, 0.085), MAT_METAL)

      float px = abs(qs.x) - (W - PLANT_OFF);
      float lz = latt(qs.z, PLANT_BAY);
      float hy0 = H - 0.50;

      // The header, its flanges every 4 m and a hanger every 2 m.
      vec3 hp = vec3(px, qs.y - hy0, 0.0);
      PUT(sdCapsuleZ(hp, 1e4, 0.15), MAT_METAL)
      PUT(sdTorus(vec3(hp.xy, latt(qs.z, 4.0)), 0.15, 0.032), MAT_METAL)
      PUT(sdCapsuleY(vec3(px, qs.y - (H - 0.25), latt(qs.z + 1.0, 2.0)), 0.25, 0.022), MAT_METAL)

      // The sand filter: a vessel with dished heads on a pad, a girth flange
      // where the top head is bolted on, a manway on the crown and its outlet
      // straight up into the header.
      vec3  fp = vec3(px, qs.y - 1.55, lz + 1.9);
      float fb = max(max(abs(fp.x), abs(fp.z)) - 1.1, fp.y - 1.6);
      if (fb < BOUND_SLACK) {
        PUT(sdRoundBox(vec3(fp.x, qs.y - 0.14, fp.z), vec3(1.05, 0.14, 1.05), 0.03), MAT_CONC)
        PUT(sdCapsuleY(fp, 0.55, 0.90), MAT_VESSEL)
        PUT(sdTorus(vec3(fp.x, fp.z, fp.y - 0.55), 0.91, 0.04), MAT_VESSEL)
        PUT(sdCylY(fp - vec3(0.0, 1.42, 0.0), 0.08, 0.24), MAT_VESSEL)
      }
      else d = min(d, fb);
      PUT(sdCapsuleY(vec3(fp.x, qs.y - (hy0 + 3.0) * 0.5, fp.z), (hy0 - 3.0) * 0.5, 0.10), MAT_METAL)

      // The pump set: a motor on a bedframe, coupled to a volute with its
      // suction coming in at the eye and turning down into the sump, and its
      // discharge rising past a gate valve to the header. The valve's wheel
      // faces the aisle on a stem.
      vec3  mp = vec3(px, qs.y - 0.84, lz - 1.9);
      float mb = max(max(abs(mp.x) - 0.65, abs(mp.z) - 1.40), mp.y - 0.62);
      if (mb < BOUND_SLACK) {
        PUT(sdRoundBox(vec3(mp.x, qs.y - 0.25, mp.z), vec3(0.55, 0.25, 1.25), 0.03), MAT_CONC)
        PUT(sdRoundBox(vec3(mp.x, qs.y - 0.55, mp.z), vec3(0.34, 0.05, 1.00), 0.01), MAT_PAINT)
        PUT(sdCylY(vec3(mp.x, mp.z + 0.42, mp.y), 0.42, 0.30), MAT_PAINT)
        PUT(sdCylY(vec3(mp.x, mp.z + 0.90, mp.y), 0.07, 0.25), MAT_PAINT)
        PUT(sdRoundBox(mp - vec3(0.0, 0.0, 0.10), vec3(0.15, 0.15, 0.12), 0.03), MAT_PAINT)
        PUT(sdCylY(vec3(mp.x, mp.z - 0.42, mp.y - 0.04), 0.13, 0.40), MAT_PAINT)
        PUT(sdSeg(mp, vec3(0.0, 0.0, 0.50), vec3(0.0, 0.0, 1.05), 0.11), MAT_METAL)
        PUT(sdSeg(mp, vec3(0.0, 0.0, 1.05), vec3(0.0, -1.1, 1.05), 0.11), MAT_METAL)
      }
      else d = min(d, mb);
      vec3 rp = vec3(mp.x, qs.y, mp.z - 0.42);
      PUT(sdCapsuleY(vec3(rp.x, qs.y - (hy0 + 1.24) * 0.5, rp.z), (hy0 - 1.24) * 0.5, 0.10), MAT_METAL)
      PUT(sdCylY(rp - vec3(0.0, 1.90, 0.0), 0.13, 0.16), MAT_PAINT)
      PUT(sdSeg(rp, vec3(0.0, 1.90, 0.0), vec3(-0.40, 1.90, 0.0), 0.025), MAT_METAL)
      PUT(sdTorus(vec3(rp.z, rp.y - 1.90, rp.x + 0.40), 0.19, 0.022), MAT_METAL)
    }
    else {
      // RAW — bare concrete. The big room gets columns, the tight ones a rail.
      if (W > 6.0) {
        // THE CISTERN: a hall of columns under groined brick vaults. The column
        // lines are offset half a bay from the walked line (a column on it would
        // be bored through by the aisle and left as a stump in the air) and the
        // outermost line falls on the side walls, where it stands as a half
        // column carrying the vault's last bay.
        float vs = H - CIST_RX - 0.12;

        // The vault: two barrels per bay, one each way, the air their union and
        // the brick everything above both. Every bit of it is above the
        // springing line, so below that line the springing line is the bound.
        // The barrel across the 6 m bays is stilted (scaled along z) to crown at
        // the same height; scaling by less than one only shortens the steps.
        float vb = vs - qs.y;
        if (vb > BOUND_SLACK) d = min(d, vb);
        else {
          float vx = latt(qs.x + CIST_PX * 0.5, CIST_PX);
          float vz = latt(qs.z + CIST_PZ * 0.5, CIST_PZ);
          float vy = max(qs.y - vs, 0.0);
          float a1 = length(vec2(vx, vy)) - CIST_RX;
          float a2 = length(vec2(vz * (CIST_RX / CIST_RZ), vy)) - CIST_RX;
          PUT(-min(a1, a2), MAT_BRICK)
        }

        // The columns: a square plinth, a torus at the foot of the shaft, a
        // shaft with a little taper, an astragal, a basket capital that
        // widens to the impost block the groins land on.
        vec3  c  = vec3(latt(qs.x, CIST_PX), qs.y, latt(qs.z, CIST_PZ));
        float cb = max(abs(c.x), abs(c.z)) - 0.68;
        if (cb > BOUND_SLACK) return min(d, cb);

        float sr = 0.42 - 0.03 * clamp(qs.y / vs, 0.0, 1.0);
        float cl = sdCylY(c - vec3(0.0, vs * 0.5, 0.0), vs * 0.5, sr);
        cl = min(cl, sdRoundBox(c - vec3(0.0, 0.21, 0.0), vec3(0.62, 0.21, 0.62), 0.03));
        cl = min(cl, sdTorus((c - vec3(0.0, 0.50, 0.0)).xzy, 0.44, 0.08));
        cl = min(cl, sdTorus((c - vec3(0.0, vs - 0.80, 0.0)).xzy, 0.41, 0.045));

        // The basket: half width 0.40 at its neck to 0.56 under the impost,
        // a slope of 0.3, so the field is held down by its 1.05 Lipschitz.
        float ky = clamp((qs.y - (vs - 0.76)) / 0.52, 0.0, 1.0);
        float kw = 0.40 + 0.16 * ky;
        cl = min(cl, sdRoundBox(c - vec3(0.0, vs - 0.48, 0.0), vec3(kw, 0.27, kw), 0.08) * 0.95);
        cl = min(cl, sdRoundBox(c - vec3(0.0, vs - 0.11, 0.0), vec3(0.64, 0.11, 0.64), 0.02));
        PUT(cl, MAT_STONE)
      }
      else {
        float bt = hx - 0.25;
        if (bt > BOUND_SLACK) return min(d, bt);

        vec3 rp = vec3(abs(qs.x) - (W - 0.16), qs.y - 1.02, qs.z);
        PUT(sdCapsuleZ(vec3(rp.x, rp.y, 0.0), 1e4, 0.045), MAT_METAL)
        PUT(sdCapsuleY(vec3(rp.x, qs.y - 0.51, latt(qs.z, 2.4)), 0.51, 0.035), MAT_METAL)
      }
    }

    return d;
  }

  // What one section stands in its rooms, the join blocks aside (they belong
  // to the shell: mapAir). The aisle is applied by mapAir, across every
  // resident section at once.
  float sectionSolid(vec3 q, vec3 qs, vec4 B, vec4 C, vec4 D) {
    float pr = sectionProps(qs, B, C, D);

    // Clear of everything this section owns. Tested before the erode, which can
    // only push the fittings further away, so the bail is conservative.
    if (pr > 0.75) return pr;

    // foundry's FEAT_ERODE: additively push the fittings away as they near a
    // doorway. Additive rather than a fade, because f + c erodes a shape while
    // staying Lipschitz, whereas a fade would leave a ghost with no surface for
    // the march to stop against.
    float endFade = smoothstep(0.0, 1.6, min(q.z, B.w - q.z));
    return pr + (1.0 - endFade) * 3.0;
  }

  // Union of the resident air volumes, less the union of what stands in them.
  // Negative inside the walkable space.
  //
  // The fittings are a union of their own, not each room's clip of its own
  // air. Clipped room by room, a neighbour's air erased whatever of a room
  // stood inside it: where THE LOCKER ROW runs through THE GRAND HALL the
  // hall's columns ended in mid-air at the locker row's ceiling height, and
  // the lockers were gone wherever the hall's air reached. A fitting is now
  // whole wherever its own room's box is, whichever room's air it stands in.
  // Each room's solid lives inside its own box (max with a), so the box is a
  // bound on it: a room more than BOUND_SLACK off is handed back as that bound.
  // Every resident aisle is bored through the union, so a fitting from the
  // next room cannot stand where the camera walks.
  //
  // The join blocks stay a clip of their own room's air. They are the shell
  // assembling itself, flush in its walls at rest, and only a room you are
  // INSIDE can put them between you and its shell: if a >= 0 the clip could
  // only raise a. Seen from a neighbour's air they would be slabs of wall
  // hanging in it.
  float mapAir(vec3 p) {
    float rooms = 1e5;            // large POSITIVE: starting at 0 is the classic bug
    float solid = 1e5;
    float aisle = 1e5;
    for (int i = 0; i < 3; i++) {
      vec3  qs;
      vec3  q = toLocal(p, uSecA[i], uSecB[i].x);
      float a = sectionAir(q, uSecB[i], uSecC[i], qs);

      // The same sqrt(1+s*s) the shell is divided by. Everything built in the
      // sheared frame inherits the sheared metric; on THE RISER's 23% grade
      // that is 2.5%, and 2.5% the over-estimating way is a hole in a wall.
      float sInv = inversesqrt(1.0 + uSecC[i].x * uSecC[i].x);
      float ai   = max(aisleAt(qs, uSecB[i], uSecD[i]) * sInv, a);
      aisle = min(aisle, ai);

      float s = a;
      if (a < BOUND_SLACK) s = max(sectionSolid(q, qs, uSecB[i], uSecC[i], uSecD[i]) * sInv, a);
      solid = min(solid, s);

      if (a < 0.0) a = max(a, -max(joinBlocks(qs, uSecB[i], uSecD[i], -a) * sInv, -ai));
      rooms = min(rooms, a);
    }
    return max(rooms, -max(solid, -aisle));
  }

  // The concrete. Positive in the air, which is where the march lives.
  float mapScene(vec3 p) {
    EVAL_TICK
    return -mapAir(p);
  }

  // Which resident section owns this point, and the point in THAT section's own
  // frame. Deliberately not folded into mapAir: the march calls that ~96 times
  // per pixel and needs only the minimum, while shading needs the winner twice
  // (the primary hit, and the hit behind the water reflection).
  //
  // Everything downstream used to read uSecB[1] / uSecC[1] — the section the
  // CAMERA is in — and evaluate it against p in the camera's frame. So the room
  // on the far side of a doorway was lit with this room's width, ceiling height
  // and lamp pitch, with its lamp rows running along the wrong axis; and the
  // instant the slot window rotated, that whole far room snapped. The README
  // states the rule for the camera ("every per-section quantity goes through the
  // corner blend, not just position"); this is that rule applied to shading.
  // Returns the runner-up as well, because in a doorway the two answers can be
  // wildly different — a 1.4m service corridor lights its walls from 1.3m away,
  // the 16m hall it opens into lights the same wall from across a swimming pool
  // — and switching between them on a hard argmin puts a visible seam down the
  // middle of every threshold. w is how much of the runner-up to mix in: a
  // half at a dead tie, nothing once the two rooms have separated by a metre.
  void resolveSlot(vec3 p,
                   out vec4 A,  out vec4 B,  out vec4 C,
                   out vec4 A2, out vec4 B2, out vec4 C2,
                   out vec3 q,  out float w) {
    float best   = 1e5;
    float second = 1e5;

    // Seeded from the current slot only so the compiler sees them assigned; the
    // loop below always overwrites, since every distance beats 1e5.
    A = uSecA[1]; B = uSecB[1]; C = uSecC[1]; q = p;
    A2 = A; B2 = B; C2 = C;

    for (int i = 0; i < 3; i++) {
      vec3  qsi;
      vec3  qi = toLocal(p, uSecA[i], uSecB[i].x);
      float d  = sectionAir(qi, uSecB[i], uSecC[i], qsi);
      if (d < best) {
        second = best;
        A2 = A; B2 = B; C2 = C;
        best   = d;
        A = uSecA[i]; B = uSecB[i]; C = uSecC[i]; q = qi;
      }
      else if (d < second) {
        second = d;
        A2 = uSecA[i]; B2 = uSecB[i]; C2 = uSecC[i];
      }
    }

    w = 0.5 - 0.5 * smoothstep(0.0, 1.1, second - best);
  }

  // 4-tap tetrahedron rather than 6-tap central differences: mapScene evaluates
  // three transformed boxes, so a third fewer taps is a real saving per pixel.
  // The light build takes the same four taps in a loop: one copy of the map.
  #ifdef LITE
  ${normalLoop({ name: 'calcNormal', map: 'mapScene', eps: '(0.0015 + 0.0016 * t)', indent: 4 })}
  #else
  ${normalTetra({ map: 'mapScene', eps: '(0.0015 + 0.0016 * t)', indent: 4 })}
  #endif

  ${occlusion({ map: 'mapScene', taps: 'AO_TAPS', first: '0.04', spacing: 'AO_SPACING', falloff: '0.72', gain: 'AO_GAIN' })}

`
