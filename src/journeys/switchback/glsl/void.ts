export const voidFrameGlsl = `  // ---- the void: a space frame hung in nothing -----------------------------
  //
  // Tube and coupler, as a contractor would put it up if the job had no
  // ground under it: standards, ledgers and transoms on one grid of nodes, a
  // sleeve on every tube where it meets a node, a St Andrew's cross in every
  // other plane of standards, and the work-lamps on drop rods off the transoms
  // over the line. A node in six carries a sodium lamp, a few of them still
  // alight, and they are what tells the dark how big it is.

  const float VOID_X  = 6.0;    // standards across the line
  const float VOID_Y  = 6.0;    // lifts
  const float VOID_Z  = 8.0;    // bays along it: divides PHASE_WRAP and the lamp pitch
  const float VOID_Y0 = 5.6;    // a lift over the cart; the one below is at -0.4
  const float VOID_TUBE  = 0.075;
  const float VOID_BRACE = 0.055;
  const float VOID_BULB  = 0.15;
  const float VOID_DROP  = 0.34; // how far under its node a lamp hangs
  const float VOID_REACH = 2.9;  // and how far its light goes: inside its own bay

  /** Where a point is in its bay, the node at the centre. */
  vec3 voidCell(vec3 q) {
    return vec3(latt(q.x, VOID_X), latt(q.y - VOID_Y0 + 0.5 * VOID_Y, VOID_Y),
                latt(phaseAt(q.z) + 0.5 * VOID_Z, VOID_Z));
  }

  /**
   * The lamp under the point's node, if it has one: 0 none, 0.5 a dead one,
   * 1 alight. b is the point less the bulb's centre. Fewer are alight on every
   * lap; the bulbs stay. One answer, read by the frame, the glass and the light,
   * and a lamp's reach (VOID_REACH) is inside its own bay, so no bay has to ask
   * its neighbour.
   */
  float voidBeacon(vec3 q, out vec3 b) {
    vec3 g  = voidCell(q);
    vec3 id = floor((vec3(q.x, q.y - VOID_Y0, phaseAt(q.z)) + 0.5 * vec3(0.0, VOID_Y, VOID_Z))
                    / vec3(VOID_X, VOID_Y, VOID_Z));
    b = g + vec3(0.0, VOID_DROP, 0.0);
    // Not on the nodes either side of the line: the work-lamps light those.
    if (abs(q.x - g.x) < 4.0) return 0.0;
    float h = hash21(id.xz + id.y * 17.31);
    if (h > 0.17) return 0.0;
    return h < 0.17 * (1.0 - uAtm.y * 0.6) ? 1.0 : 0.5;
  }

  /**
   * THE SCAFFOLD VOID: the frame, and the trestle the track crosses it on.
   * Every member is exact in its own bay and the frame is the same in every bay,
   * so the fold is exact. The braces fold twice more (lattAbs), which is exact
   * for a cross: it is its own mirror image about both axes of its panel.
   */
  float scaffoldProps(vec3 q, float grime) {
    float zp = phaseAt(q.z);
    float bz = latt(zp, BENT_PITCH);

    float leg = sdBox(vec3(abs(q.x) - 1.05, q.y + 15.0, bz), vec3(0.14, 15.0, 0.14));
    float cap = sdBox(vec3(q.x, q.y + 0.62, bz), vec3(1.25, 0.13, 0.15));

    // Diagonal bracing as a box in a sheared coordinate. A shear is not an
    // isometry, so the box's distance is over-stated by exactly the shear's own
    // Lipschitz constant — sqrt(1 + 0.42^2) — and dividing it out is the same
    // correction the bend gets, for the same reason.
    float sx = abs(q.x) + q.y * 0.42;
    float diag = sdBox(vec3(sx - 1.05, q.y + 3.2, bz), vec3(0.09, 3.0, 0.10)) / 1.0846;

    vec3 g = voidCell(q);
    float r = VOID_TUBE + grime * 0.015;
    float tubes = min(min(length(g.xz), length(g.xy)), length(g.yz)) - r;
    // The couplers: a sleeve on each tube either side of the node.
    vec3 a = abs(g);
    float sleeve = min(min(max(length(g.xy) - r * 1.6, a.z - 0.20),
                           max(length(g.yz) - r * 1.6, a.x - 0.20)),
                           max(length(g.xz) - r * 1.6, a.y - 0.20));
    float frame = min(tubes, sleeve);

    // The crosses, in every other plane of standards away from the line. A
    // plane without one is at least a bay from the next that has one.
    float kx = floor(abs(q.x) / VOID_X);
    float gx = latt(abs(q.x), VOID_X);
    float brace = VOID_X - abs(gx);
    if (mod(kx, 2.0) > 0.5) {
      vec2 pnl = vec2(lattAbs(q.y - VOID_Y0, VOID_Y), lattAbs(zp, VOID_Z));
      vec2 dir = vec2(0.6, 0.8);
      float along = clamp(dot(pnl, dir), 0.0, 5.0);
      brace = length(vec2(gx, length(pnl - dir * along))) - VOID_BRACE;
    }

    // The lamps under the nodes: a holder and a globe.
    vec3 b;
    float lamp = 1e5;
    if (voidBeacon(q, b) > 0.25)
      lamp = min(length(b) - VOID_BULB,
                 sdBox(b - vec3(0.0, 0.5 * VOID_DROP, 0.0), vec3(0.03, 0.5 * VOID_DROP, 0.03)));

    // The work-lamps over the line: a flood on a rod off every other transom.
    float lz = latt(zp, 16.0);
    float flood = min(sdRoundBox(vec3(q.x, q.y - 3.52, lz), vec3(0.22, 0.08, 0.16), 0.03),
                      sdBox(vec3(q.x, q.y - 4.58, lz), vec3(0.022, 1.0, 0.022)));

    return min(min(min(leg, cap), min(diag, frame)), min(min(brace, lamp), flood));
  }

`

export const voidGlsl = `  // ---- the void's steel ----------------------------------------------------
  //
  // The frame is galvanised tube gone dull, a tone to each length, rust
  // weeping from every coupler and running down the standards, and dirtier the
  // further down it hangs. The trestle is painted, oxide red, and has been out
  // in the dark longer. The lamps are sodium.

  /** The colour of a low-pressure sodium lamp, which is the only colour out here. */
  vec3 voidSodium() { return vec3(1.00, 0.58, 0.20); }

  vec3 scaffoldProp(vec3 q, vec3 n, Room r, float toLamp, out float rough, out vec3 emit) {
    float zp = phaseAt(q.z);

    // The work-lamps: a flood in a grey housing, its glass on the underside.
    if (toLamp < 0.36 && q.y > 3.35) {
      rough = 0.35;
      if (n.y < -0.6 && q.y < 3.46) {
        emit = lampTint(r.type) * 5.0 * r.lit;
        return vec3(0.90, 0.86, 0.74);
      }
      return vec3(0.20, 0.21, 0.22);
    }

    // The trestle the line is carried on.
    if (abs(q.x) < 1.45 && q.y < -0.46) {
      rough = 0.62;
      vec2 uv = vec2(abs(n.x) > 0.6 ? zp : q.x, q.y);
      float flake = smoothstep(0.52, 0.70, fbm(uv * 3.1 + 7.0));
      vec3 c = mix(vec3(0.33, 0.12, 0.08), vec3(0.18, 0.09, 0.06), fbm(uv * 0.7));
      c = mix(c, vec3(0.24, 0.15, 0.10), flake * (0.5 + r.grime * 0.5));
      return c * mix(1.0, 0.55, smoothstep(-2.0, -14.0, q.y));
    }

    // A lamp under a node: the globe, and the holder it hangs on.
    vec3 b;
    float on = voidBeacon(q, b);
    if (on > 0.25 && length(b) < VOID_BULB + 0.02) {
      rough = 0.2;
      emit = voidSodium() * (on > 0.75 ? 16.0 * r.lit : 0.0);
      return vec3(0.42, 0.34, 0.24);
    }

    // The frame. Which member this is, by which axis it runs along, so every
    // length has its own tone and its own coupler.
    vec3 g  = voidCell(q);
    vec3 a  = abs(g);
    vec3 id = floor((vec3(q.x, q.y - VOID_Y0, zp) + 0.5 * vec3(0.0, VOID_Y, VOID_Z))
                    / vec3(VOID_X, VOID_Y, VOID_Z));
    float along = a.y > max(a.x, a.z) ? g.y : (a.x > a.z ? g.x : g.z);
    float tone  = hash21(id.xz + id.y * 7.3 + (a.y > max(a.x, a.z) ? 0.0 : (a.x > a.z ? 31.0 : 63.0)));
    vec2  uv    = vec2(along * 1.7, tone * 5.0 + dot(n, vec3(0.7, 1.3, 0.9)));

    rough = mix(0.38, 0.62, tone);
    vec3 zinc = mix(vec3(0.34, 0.35, 0.36), vec3(0.47, 0.47, 0.46), tone);
    zinc *= 0.82 + 0.30 * fbm(uv * vec2(2.0, 6.0) + tone * 13.0);

    // Rust: at the couplers, where water sits, and run down the standards from
    // them; more of it on every lap and in a dirtier room.
    float joint = smoothstep(0.45, 0.15, length(g));
    float weep = a.y > max(a.x, a.z) && g.y < 0.0
               ? smoothstep(-2.6, -0.1, g.y) * smoothstep(0.50, 0.60, fbm(vec2(atan(g.z, g.x) * 3.0, tone * 9.0)))
               : 0.0;
    float rust = clamp(joint * 0.8 + weep * 0.7 + smoothstep(0.60, 0.80, fbm(uv * 1.3 + 3.1)) * 0.6, 0.0, 1.0)
               * (0.35 + r.grime * 0.55 + uAtm.y * 0.25);
    vec3 c = mix(zinc, mix(vec3(0.36, 0.16, 0.07), vec3(0.20, 0.10, 0.06), fbm(uv * 4.0)), rust);
    rough = mix(rough, 0.85, rust);

    // Further down is further from anyone who ever cleaned it.
    return c * mix(1.0, 0.6, smoothstep(0.0, -18.0, q.y));
  }

`
