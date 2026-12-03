export const stagesGlsl = `  // --- the twelve stages: the first six; glsl/stagesDeep.ts has the rest --
  // Each returns a distance and leaves gMat / gWet / gGlow describing the surface.

#if STAGE_HAS(1)
  // 1 · THE NURSERY — rows of pale saplings under a low ceiling.
  float sdNursery(vec3 p) {
    float lod = lodAt(p);
    float d   = p.y;
    if (lod > 0.02)
      d += fbm3(vec3(p.x, 0.0, p.z) * 0.55) * 0.35 * lod;
    gMat = 2.0; gWet = 0.15; gGlow = 0.0;

    vec3 q     = p;
    vec2 cell  = floor((p.xz + 1.5) / 3.0);
    q.x        = repS(q.x, 3.0);
    q.z        = repS(q.z, 3.0);
    float rnd  = hash21(cell);
    float hgt  = mix(2.2, 4.4, rnd);
    float lean = (rnd - 0.5) * 0.55;
    q.xz      += vec2(lean, lean * 0.6) * q.y;

    float trunk = sdVertCone(q, hgt, 0.16, 0.045);
    // Fur only on the sick upper half, only nearby, and only with heavy effects —
    // this is the densest stage in the journey and an fbm tap here costs real frames.
    if (uHeavy > 0.5 && lod > 0.02)
      trunk -= rotDisp(p * 0.9, 0.10) * smoothstep(1.2, 2.4, p.y) * (0.4 + uWalk.w) * lod;
    if (trunk < d) { d = trunk; gMat = 1.0; gWet = 0.1; gGlow = 0.0; }

    // A sick little cap on roughly a third of them.
    if (rnd > 0.62) {
      float cap = sdCap(q - vec3(0.0, hgt, 0.0), mix(0.28, 0.5, rnd), 0.22);
      if (cap < d) { d = cap; gMat = 0.0; gWet = 0.45; gGlow = 0.25 + 0.5 * uWalk.w; }
    }

    // Sagging ceiling. Keep the displacement gentle: this term is min'd into the
    // scene distance, so a gradient over 1 makes it a distance *over*estimate and
    // the march steps straight past the trunks, shredding them into fragments.
    float ceil = 6.2 - p.y;
    if (lod > 0.02)
      ceil += fbm3(p * 0.4) * 0.9 * lod;
    if (ceil < d) { d = ceil; gMat = 2.0; gWet = 0.2; gGlow = 0.0; }
    return d;
  }
#endif

#if STAGE_HAS(2)
  // 2 · SPORE CATHEDRAL — a nave of stems under funnel caps.
  //
  // One stem per NAVE_BAY, in two rows half a bay either side of the walked
  // line, so the route runs down a nave between them rather than through the
  // columns: on the axis the aisle bored every one into a waisted stump. Each
  // stem holds up a funnel cap, a cap turned up into a vase, and its gills run
  // out from the stem and up the underside as plates in the SDF, so every bay
  // is a fan vault and the rims of the two rows nearly meet over the nave.
  // Authored round the stem in polar coordinates, as THE BLOOM is. Every
  // feature is kept inside its own bay, so one bay is all a point evaluates.
  const float NAVE_BAY   = 11.0;   // metres between stems, down z and across
  const float NAVE_GILLS = 40.0;   // long gills per cap, as many short between

  float sdSporeCathedral(vec3 p) {
    float d = p.y + fbm3(vec3(p.x, 0.0, p.z) * 0.4) * 0.25;
    gMat = 2.0; gWet = 0.2; gGlow = 0.0;

    vec2  cell = vec2(floor(p.x / NAVE_BAY), floor((p.z + 0.5 * NAVE_BAY) / NAVE_BAY));
    vec3  q    = vec3(p.x - (cell.x + 0.5) * NAVE_BAY, p.y, repS(p.z, NAVE_BAY));
    float rnd  = hash21(cell + 7.7);
    float rn2  = hash21(cell + 19.3);
    float rn3  = fract(rnd * 37.1 + rn2 * 5.3);

    // The stem: jittered in its bay, wandering a little as it climbs.
    vec2  jit = vec2(rn2 - 0.5, rn3 - 0.5) * vec2(0.6, 1.6);
    vec2  o   = q.xz - jit - 0.15 * vec2(sin(p.y * 0.40 + rnd * 6.0), cos(p.y * 0.33 + rn2 * 6.0));
    float r   = length(o);
    float a   = atan(o.y, o.x);

    float y0  = mix(6.5, 8.5, rnd);                    // where the funnel starts
    float rise = mix(2.6, 3.4, rn2);                   // and how far it climbs to the rim
    float R   = min(mix(4.6, 5.2, rn3), 5.3 - max(abs(jit.x), abs(jit.y)));

    // Thick at the foot, a bulb where it comes out of the ground, fluted
    // along its length and flaring into the cap at the top.
    float py  = max(p.y, 0.0);
    float fl  = smoothstep(y0 - 2.5, y0 + 0.3, py);
    float rs  = mix(0.42, 0.58, rn2) + 0.16 * (1.0 - smoothstep(0.0, y0, py)) + 0.45 * exp(-py * 1.6)
              + 0.6 * fl * fl
              + 0.035 * abs(sin(a * 8.0));
    float stem = max((r - rs) * 0.8, p.y - y0 - 0.5);
    stem       = smin(stem, d + 0.4, 1.0);             // rooted into the floor

    // The ring: a ragged skirt torn off the cap when it opened, hanging, at
    // its own height on each stem; a quarter of them have shed it.
    float ya  = y0 * mix(0.48, 0.66, fract(rn3 * 13.1)) + (rnd > 0.75 ? 40.0 : 0.0);
    vec2  sv  = vec2(r - 0.55, p.y - ya);
    vec2  se  = vec2(0.65, -0.8 + 0.12 * sin(a * 6.0 + rnd * 9.0));
    float skirt = length(sv - se * clamp(dot(sv, se) / dot(se, se), 0.0, 1.0)) - 0.035;
    stem = smin(stem, skirt, 0.08);
    if (stem < d) { d = stem; gMat = 0.2; gWet = 0.3; gGlow = 0.3; }

    // The cap, from well below it only a bound: nothing of it hangs further
    // than half a metre under y0.
    float cap = y0 - 0.5 - p.y;
    if (cap < 1.0) {
      float s   = r / R;
      float tk  = mix(0.32, 0.10, min(s, 1.0));
      float fy  = y0 + rise * s * s - 0.45 * smoothstep(0.78, 1.0, s);  // the margin turns down
      float sl  = 2.0 * rise * r / (R * R) + 0.6;
      float Rm  = R * (1.0 + 0.035 * sin(a * 7.0 + rnd * 6.0));
      float lip = smax((abs(p.y - fy - tk) - tk) / sqrt(1.0 + sl * sl), r - Rm, 0.1);

      // Gills hung under it, measured down from the underside. They shrink
      // away with distance rather than shimmer into a moire.
      float hy  = fy - p.y;
      float far = 1.0 - smoothstep(30.0, 50.0, length(p - gRo));
      float gh  = 0.6 * smoothstep(0.08, 0.3, s) * smoothstep(1.0, 0.8, s) * far + 0.001;
      float th  = 0.035 + 0.01 * r;
      float g   = gillPlate(gillFamily(a, r, NAVE_GILLS, 0.0), hy, th, gh);
      float g2  = gillPlate(gillFamily(a, r, NAVE_GILLS, 0.5), hy, th * 0.8, gh * 0.7);
      g = min(g, max(g2, 0.45 * R - r));
      g = max(g * 0.8, max(r - Rm, p.y - fy - tk));
      cap = min(lip, g);
      if (cap < d) {
        gWet  = 0.3;
        gMat  = g < lip ? 0.4 * clamp(hy / gh, 0.0, 1.0) : (p.y < fy + tk ? 0.0 : 0.2);
        gGlow = 0.25;
      }
      d = smin(d, cap, 0.35);                         // the stem flares into it
    }
    return d;
  }
#endif

#if STAGE_HAS(3)
  // 3 · MARROW GROVE — long bones stood on end, knuckled at every joint.
  //
  // A trunk is a stack of bones: a shaft that waists between joints and swells
  // into a pair of condyles at each one, with the cartilage line cut between
  // them. One per 4.5 unit cell, jittered off the grid and moved out of the
  // walked line, so the aisle never carves one into a stump hanging in the air.
  // One in five broke off low, on a slant, and shows its marrow (mat 1.3).
  float sdMarrowGrove(vec3 p) {
    // Dark loam under the bone, not more bone: a white floor under white trunks
    // blew the whole grove out to one flat cream.
    float d = p.y + fbm3(vec3(p.x, 0.0, p.z) * 0.7) * 0.2;
    gMat = 2.0; gWet = 0.25; gGlow = 0.0;

    vec3 q    = p;
    vec2 cell = floor((p.xz + 2.25) / 4.5);
    q.x       = repS(q.x, 4.5);
    q.z       = repS(q.z, 4.5);
    float rnd = hash21(cell + 3.1);
    float rn2 = hash21(cell + 17.7);
    float rn3 = fract(rnd * 41.3 + rn2 * 7.9);

    // Off the grid, then clear of the aisle: 1.75 from the walked line.
    float ox  = (rn2 - 0.5) * 0.8;
    float dx0 = cell.x * 4.5 - trackX(cell.y * 4.5);
    float dx  = dx0 + ox;
    if (abs(dx) < 1.75) ox = (dx0 < 0.0 ? -1.75 : 1.75) - dx0;
    q.x -= ox;
    q.z -= (rn3 - 0.5) * 1.3;
    q.xz -= vec2(rn2 - 0.5, rn3 - 0.5) * 0.09 * p.y;   // each one leans its own way

    q.xz *= rot(q.y * (0.06 + rnd * 0.09) + rnd * 6.0);   // slow twist up the trunk

    float seg   = mix(2.3, 3.3, rnd);                // one bone of the stack
    float jy    = repS(q.y - rn2 * seg, seg);        // height off the nearest joint
    float aj    = abs(jy);
    float r     = mix(0.17, 0.24, rn2) + 0.09 * smoothstep(0.75, 0.15, aj);
    float trunk = length(q.xz) - r;
    float knob  = length(vec3(abs(q.x) - 0.15, jy * 1.25, q.z)) - (0.21 + 0.06 * rn2);
    trunk       = smin(trunk, knob, 0.14);
    trunk      += 0.035 * smoothstep(0.10, 0.0, aj);  // the joint itself

    float top   = mix(7.0, 12.0, rnd);
    float snap  = 0.0;
    if (rn3 > 0.8) {                                  // broken off low, on a slant
      top   = mix(1.1, 3.2, rn2) + q.x * 0.9 + 0.05 * sin(q.z * 9.0 + q.x * 7.0);
      snap  = 1.0;
    }
    float cut   = p.y - top;
    snap       *= step(trunk, cut);
    trunk       = max(trunk, cut);
    trunk       = max(trunk, -p.y - 0.2);
    trunk       = smin(trunk, d + 0.5, 0.9);        // flare into the floor

    if (trunk < d) { d = trunk; gMat = 1.0 + 0.3 * snap; gWet = 0.02 + 0.5 * snap; gGlow = 0.0; }

    // Fallen litter: a long bone with its two heads on most cells, lying
    // whichever way it fell, and on some a cage of ribs standing out of the loam.
    vec3 l    = p;
    l.x       = repS(l.x, 4.5);
    l.z       = repS(l.z + 2.2, 4.5);
    vec2 lc   = floor(vec2(p.x + 2.25, p.z + 4.45) / 4.5);
    float lr  = hash21(lc + 29.3);
    l.x      += 1.15;
    l.xz     *= rot(lr * 6.28);
    if (lr < 0.68) {
      float len  = mix(0.55, 0.95, fract(lr * 13.7));
      vec3  e    = vec3(len, 0.0, 0.0);
      float bone = sdCapsule(l, vec3(0.0, 0.10, 0.0) - e, vec3(0.0, 0.12, 0.0) + e, 0.065);
      vec3  hd   = vec3(abs(l.x) - len, l.y - 0.12, abs(l.z) - 0.06);
      bone       = smin(bone, length(hd) - 0.105, 0.07);
      if (bone < d) { d = bone; gMat = 1.0; gWet = 0.05; gGlow = 0.0; }
    } else {
      float cx  = l.x - 0.34 * clamp(floor(l.x / 0.34 + 0.5), -2.0, 2.0);
      float rib = length(vec2(length(l.zy - vec2(0.0, -0.1)) - 0.62 + 0.05 * abs(l.x), cx)) - 0.04;
      rib     = smin(rib, sdCapsule(l, vec3(-0.85, 0.5, 0.0), vec3(0.85, 0.5, 0.0), 0.06), 0.05);
      if (rib < d) { d = rib; gMat = 1.0; gWet = 0.05; gGlow = 0.0; }
    }
    return d;
  }
#endif

#if STAGE_HAS(4)
  // 4 · THE ROOT LABYRINTH — a passage dug through earth, braided shut.
  //
  // Three strands twisting about one axis that runs down z: the braid that
  // roots make when they follow the same crack. The 2D distance to a strand is
  // an overestimate on a helix, so it is divided by the helix's slope; far from
  // the bundle the bound alone is returned, which keeps nine strands cheap.
  float sdBraid(vec2 xy, float z, vec2 axis, float r, float k, float rad, float ph) {
    vec2  o     = xy - axis;
    float bound = length(o) - r - rad * 1.3;
    if (bound > 0.35) return bound;
    float d = 1e4;
    for (int i = 0; i < 3; i++) {
      float a = z * k + ph + float(i) * 2.0944;
      d = min(d, length(o - r * vec2(cos(a), sin(a))) - rad * (1.0 + 0.3 * sin(z * 0.7 + a)));
    }
    return d / sqrt(1.0 + r * r * k * k);
  }

#endif

  // Half-width and height of the passage at z. The lanterns hang from it too.
  vec2 rootArch(float z) {
    return vec2(1.75 + 0.35 * sin(z * 0.19) + 0.22 * sin(z * 0.071 + 1.3),
                2.55 + 0.30 * sin(z * 0.13 + 0.4));
  }

#if STAGE_HAS(4)
  float sdRootLabyrinth(vec3 p) {
    float lod = lodAt(p);

    // The passage is centred on the line actually walked. It used to wander on
    // its own sine, half a sway out of phase with the camera, which put the eye
    // inside the earth for most of the section and showed nothing but the bore
    // of the aisle with the roots wound round it.
    vec3 q = vec3(p.x - trackX(p.z), p.y, p.z);

    // A low dug arch that pinches and swells, with a trodden floor at y = 0.
    vec2  wh   = rootArch(p.z);
    float w    = wh.x;
    float h    = wh.y;
    vec2  e    = abs(vec2(q.x, q.y - 0.5 * h + 0.4)) - vec2(w - 0.8, 0.5 * h + 0.4 - 0.8);
    float arch = 0.8 - length(max(e, 0.0)) - min(max(e.x, e.y), 0.0);
    if (lod > 0.02)
      arch += (fbm3(p * vec3(0.9, 1.6, 0.9)) - 0.45) * 0.5 * lod
            - rotDisp(p * 1.1, 0.14) * (0.3 + 0.5 * uWalk.w) * lod;
    float floorD = q.y;
    if (lod > 0.02)
      floorD += fbm3(vec3(p.x, 0.0, p.z) * 0.8) * 0.12 * lod;
    float room = min(arch, floorD);

    // Braids along both shoulders and down the crown of the ceiling.
    float roots = sdBraid(q.xy, p.z, vec2(-w + 0.3, h - 0.6), 0.16, 0.9, 0.075, 0.0);
    roots = min(roots, sdBraid(q.xy, p.z, vec2(w - 0.3, h - 0.7), 0.14, 1.1, 0.065, 1.7));
    roots = min(roots, sdBraid(q.xy, p.z, vec2(0.35 * sin(p.z * 0.09), h - 0.1), 0.22, 0.7, 0.09, 3.1));

    // Roots thrown across the vault from shoulder to shoulder, sagging, one
    // every few metres. Kept above the aisle: lower, it cut them into stubs that
    // floated in the passage like sausages.
    float cz  = floor(p.z / 7.5);
    float rr  = hash11(cz * 7.13 + 2.0);
    float ux  = clamp(q.x / w, -1.0, 1.0);
    float y0  = h - 0.25 - 0.3 * rr - 0.25 * (1.0 - ux * ux);
    vec2  rc  = vec2(q.y - y0, p.z - (cz + 0.5) * 7.5 - q.x * (rr - 0.5) * 0.8);
    float spn = (length(rc) - (0.09 + 0.06 * rr) * (1.0 + 0.6 * ux * ux)) / 1.4;
    roots = min(roots, spn);

    // Rootlets hanging from the ceiling, retracting with distance so they fade
    // rather than pop at the edge of the detail range.
    if (lod > 0.02 && q.y > h - 2.0) {
      vec2  hc  = floor(vec2(q.x / 0.55, p.z / 0.6));
      vec2  hl  = vec2(mod(q.x, 0.55) - 0.275, mod(p.z, 0.6) - 0.3);
      float hr  = hash21(hc + 31.0);
      float len = mix(0.25, 1.5, hr * hr) * lod;
      float top = h + 0.1;
      vec2  off = (vec2(hash21(hc + 3.0), hash21(hc + 9.0)) - 0.5) * 0.2
                + vec2(sin(q.y * 3.0 + hr * 6.0), 0.0) * 0.03;
      float yy  = clamp((top - q.y) / max(len, 0.01), 0.0, 1.0);
      float rl  = length(hl - off) - mix(0.022, 0.005, yy);
      rl = max(rl, top - len - q.y);
      if (hr > 0.35) roots = min(roots, rl);
    }

    float d = smin(room, roots, 0.18);
    gMat = 2.0; gWet = 0.35; gGlow = 0.0;
    if (roots < room) { gMat = 2.4; gWet = 0.55; gGlow = 0.1; }
    return d;
  }
#endif

  // 5 · FRUITING BODY — a tube of wet muscle that breathes.
  //
  // A gut, and you are what is in it. The lumen is centred on the walked line,
  // as THE ROOT LABYRINTH is: on its own sine the aisle bored a second, smooth
  // pipe through the wall wherever the two disagreed. Everything is authored in
  // the tube's own coordinates (angle, depth under the wall, z), so the folds,
  // the sphincters and the polyps all ride the wall wherever it goes.
  const float GUT_RING = 9.0;   // metres between sphincters
  const float GUT_R    = 3.1;   // the relaxed lumen

  // Its axis at z, shared with the nodules that grow on its wall.
  vec2 fruitingAxis(float z) {
    return vec2(trackX(z), 1.25 + sin(z * 0.037) * 0.2);
  }

  // x: the lumen's radius at z, folds aside. y: how far into a sphincter, 0..1.
  // The rings clench one after the other, a wave that runs the way you are
  // carried. The ring's index only changes where its profile has died to zero.
  vec2 fruitingBore(float z) {
    float k  = floor(z / GUT_RING);
    float zr = (z - (k + 0.5) * GUT_RING) / 0.9;
    float in_ = exp(-zr * zr);
    float sq = 0.5 + 0.5 * sin(iTime * 0.9 - k * 1.1);
    return vec2(GUT_R - in_ * (0.4 + 0.4 * sq), in_);
  }

#if STAGE_HAS(5)
  float sdFruitingBody(vec3 p) {
    vec2  o    = p.xy - fruitingAxis(p.z);
    float r    = length(o);
    float a    = atan(o.y, o.x);
    vec2  bore = fruitingBore(p.z);

    // Rugae: nine pillows of muscle round the lumen with a sharp crease between
    // each pair, wandering as they run, drawn tighter where a ring clenches.
    // Nine half-waves, so abs(sin) meets itself across the seam of the atan.
    float fold = abs(sin(a * 4.5 + p.z * 0.11 + 0.7 * sin(p.z * 0.29)));
    float w    = bore.x + breathe(p) - fold * (0.22 + 0.12 * bore.y) - r;   // depth under the wall

    // The fibre of the muscle, stretched along the tube. Only near the wall: a
    // ray down the middle of the lumen takes the bound instead, and that is
    // where the march spends its steps.
    float lod  = lodAt(p);
    float disp = 0.16 * lod;
    if (w < 1.0 && lod > 0.02)
      disp = rotDisp(p * vec3(1.3, 1.3, 0.6), 0.16) * lod;
    float d = w - disp;
    gMat = 0.0; gWet = 1.0; gGlow = 0.15 + 0.5 * uPulse.x;

    // Polyps: one to a cell of (sector, z), on most cells, never the sector
    // underfoot. Each is a stalk and a bulb with a puckered mouth, built in the
    // wall's frame (arc, height, z) and kept well inside its cell, so no cell
    // edge can slice one: they used to sit on the sector boundary, and every
    // one of them was half a sphere.
    float af = (a + PI * 0.5) / TAU * 6.0 + 0.5;
    float ka = floor(af);
    float kz = floor(p.z / 3.0);
    float h1 = hash21(vec2(ka, kz) + 41.0);
    if (h1 > 0.42 && abs(ka) > 0.5 && w < 2.0) {
      float h2  = hash21(vec2(kz, ka) + 17.0);
      float sz  = mix(0.8, 1.5, fract(h2 * 7.3));
      float ac  = (ka + (h2 - 0.5) * 0.45) / 6.0 * TAU - PI * 0.5;
      float zc  = (kz + 0.5 + (h1 - 0.71) * 0.5) * 3.0;
      vec3  l   = vec3((a - ac) * r, w, p.z - zc);
      // They lean the way the tube swallows, and sway.
      l.x      -= (h2 - 0.5) * 0.5 * w;
      l.z      -= (0.2 + 0.15 * sin(iTime * 0.8 + h1 * 20.0)) * w;
      float hg  = 0.55 * sz;
      float rb  = 0.2 * sz * (1.0 + 0.12 * sin(iTime * 1.1 + h2 * 30.0));
      float stalk = sdCapsule(l, vec3(0.0, -0.15, 0.0), vec3(0.0, hg, 0.0), 0.085 * sz);
      float bulb  = length(l - vec3(0.0, hg, 0.0)) - rb;
      float mouth = length(l - vec3(0.0, hg + rb, 0.0)) - rb * 0.6;
      float polyp = smax(smin(stalk, bulb, 0.12 * sz), -mouth, 0.05);
      if (polyp < d + 0.08) { gMat = 3.0; gGlow = 0.5; }
      d = smin(d, polyp, 0.3);
    }
    return d;
  }
#endif

`
