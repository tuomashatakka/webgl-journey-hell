export const propsGlsl = `  // --- the props ------------------------------------------------------------
  //
  // The materials of everything sectionProps() puts in a room, read off gMat at
  // the hit point.

  // Anything that is not the building. The same if-chain shape as the fittings
  // themselves, because it has to answer in the same order they were built in.
  void propSurface(vec3 qs, float mat, float dec, float wy, vec4 B, out vec3 alb, out float rough) {
    // Mottle, smooth: a hash of whole cells drew its own cubes on anything flat.
    float n1 = vnoise(vec2(qs.x + qs.z * 0.71, qs.y + (qs.z - qs.x) * 0.37) * 5.0);
    if (mat < 1.5) {
      // Lane rope floats: red, white and blue in RUNS. The run is what makes a
      // line of spheres read as a lane rope instead of as beads on a string.
      float k = fract(floor(qs.z / 1.35) * 0.37 + floor(qs.x) * 0.11);
      alb = k < 0.34 ? vec3(0.58, 0.09, 0.07)
          : (k < 0.67 ? vec3(0.82, 0.83, 0.82) : vec3(0.09, 0.20, 0.52));
      // Each float is moulded with ribs, and they are all slightly sun-bleached
      // by a different amount.
      float rib = 0.82 + 0.18 * abs(sin(qs.z * 52.0));
      alb  *= rib * (0.80 + 0.35 * hash21(vec2(floor(qs.z / 0.36), 3.0)));
      alb   = mix(alb, vec3(0.20, 0.26, 0.16), smoothstep(0.25, 0.85, dec) * 0.45);
      rough = 0.30;
    }
    else if (mat < 2.5) {
      // Galvanised steel, going over to rust as the laps pile up.
      alb   = mix(vec3(0.42, 0.44, 0.46), vec3(0.36, 0.16, 0.07),
                  smoothstep(0.08, 0.70, dec) * (0.35 + 0.65 * n1));
      rough = 0.20;
    }
    else if (mat < 3.5) {
      // Municipal enamel. There is precisely one colour this is ever painted.
      alb   = vec3(0.29, 0.41, 0.35) * (0.78 + 0.42 * n1);
      alb   = mix(alb, vec3(0.30, 0.14, 0.07), smoothstep(0.3, 0.9, dec) * n1 * 0.5);
      rough = 0.28;
    }
    else if (mat < 4.5) {
      // Green. Dark, matte, and the only hue in the building that is not either
      // fluorescent white or rust. Kept genuinely dark: a lamp two metres away in
      // a service corridor puts 2.4x on this, and anything brighter comes back as
      // moulded plastic rather than as something growing.
      alb   = vec3(0.045, 0.098, 0.042) * (0.55 + 0.95 * n1);
      rough = 0.80;
    }
    else if (mat < 5.5) {
      // Cast concrete: the lift joint every pour left, the grain of the
      // shuttering boards it was poured against, and a dark wet foot where the
      // silt has climbed it. Faded to its mean with distance like the grout.
      float lf   = lodFade(0.03);
      float lift = (1.0 - smoothstep(0.008, 0.022, abs(latt(qs.y, 1.2)))) * (1.0 - lf);
      float grn  = vnoise(vec2((qs.x + qs.z) * 2.2, qs.y * 14.0));
      alb   = vec3(0.40, 0.40, 0.38) * (0.85 + 0.30 * n1) * (0.90 + 0.18 * mix(grn, 0.5, lf));
      alb  *= 1.0 - lift * 0.45;
      alb   = mix(alb, vec3(0.20, 0.21, 0.17), smoothstep(0.9, 0.0, qs.y) * (0.35 + 0.4 * dec));
      rough = 0.74;
    }
    else if (mat < 6.5) {
      // The cistern's columns: a pale limestone with a vein through it, each
      // column its own cut of the bed, the drums of the shaft set every 1.1 m
      // with a dark bed joint, the waterline's calcite crust and a silt-dark
      // foot that climbs higher as the building goes.
      float lf  = lodFade(0.025);
      vec2  cc  = floor(vec2(qs.x / CIST_PX + 0.5, qs.z / CIST_PZ + 0.5));
      float ch  = hash21(cc + 17.0);
      float vn  = vnoise(vec2((qs.x + qs.z) * 3.1 + ch * 40.0, qs.y * 1.3));
      float vein = (1.0 - smoothstep(0.0, 0.035, abs(vn - 0.5))) * (1.0 - lf);
      float drum = (1.0 - smoothstep(0.006, 0.016, abs(latt(qs.y + ch * 0.4, 1.1)))) * (1.0 - lf);
      alb  = mix(vec3(0.50, 0.48, 0.43), vec3(0.58, 0.55, 0.50), ch) * (0.88 + 0.22 * n1);
      alb *= 1.0 - vein * 0.28 - drum * 0.45;
      alb  = mix(alb, vec3(0.62, 0.62, 0.56), (1.0 - smoothstep(0.0, 0.10, abs(qs.y - wy))) * 0.55);
      alb  = mix(alb, vec3(0.16, 0.17, 0.13), smoothstep(1.4 + dec, 0.0, qs.y) * (0.45 + 0.35 * dec));
      alb  = mix(alb, alb * vec3(0.55, 0.72, 0.52), smoothstep(0.3, 0.8, vnoise(qs.xz * 2.0 + qs.y * 1.7)) * smoothstep(wy, wy - 1.2, qs.y) * 0.5);
      rough = 0.55;
    }
    else if (mat < 7.5) {
      // The cistern's vault: brick laid in courses along each barrel, read off
      // whichever of the two barrels this point is on (the nearer one), with
      // the courses running round the arch. Lime mortar, a lime bloom bleeding
      // out of it down the groins, and the bricks each their own firing.
      float vs = B.z - CIST_RX - 0.12;
      float vx = latt(qs.x + CIST_PX * 0.5, CIST_PX);
      float vz = latt(qs.z + CIST_PZ * 0.5, CIST_PZ) * (CIST_RX / CIST_RZ);
      float vy = max(qs.y - vs, 0.0) + 1e-4;
      float r1 = length(vec2(vx, vy));
      float r2 = length(vec2(vz, vy));
      vec2  bu = r1 < r2 ? vec2(qs.z, atan(vx, vy) * CIST_RX) : vec2(qs.x, atan(vz, vy) * CIST_RX);
      float cy = floor(bu.y / 0.075);
      bu.x += 0.125 * mod(cy, 2.0);
      vec2  bf = vec2(fract(bu.x / 0.25) * 0.25, fract(bu.y / 0.075) * 0.075);
      float be = min(min(bf.x, 0.25 - bf.x), min(bf.y, 0.075 - bf.y));
      float lf = lodFade(0.012);
      float mo = (1.0 - smoothstep(0.004, 0.010, be)) * (1.0 - lf);
      float bh = hash21(vec2(floor(bu.x / 0.25), cy) + 5.3);
      alb  = mix(vec3(0.36, 0.16, 0.10), vec3(0.50, 0.27, 0.17), mix(bh, 0.5, lf)) * (0.85 + 0.25 * n1);
      alb  = mix(alb, vec3(0.52, 0.50, 0.44), mo * 0.8);
      float groin = 1.0 - smoothstep(0.0, 0.35, abs(r1 - r2));
      float bloom = smoothstep(0.35, 0.75, vnoise(qs.xz * 0.9 + qs.y)) * (0.25 + 0.55 * dec);
      alb  = mix(alb, vec3(0.62, 0.62, 0.56), max(bloom, groin * 0.35) * 0.55);
      rough = mix(0.70, 0.45, mo);
    }
    else if (mat < 8.5) {
      // The plant room's sand filters: steel in a faded municipal blue-grey,
      // each vessel its own repaint, the plate seams welded round the shell,
      // rust weeping from the girth flange and the manway down the dished head
      // and the shell, a lime crust at the waterline and the silt-dark below it.
      float lf = lodFade(0.02);
      vec2  fc = vec2(floor(qs.z / PLANT_BAY), sign(qs.x));
      float vh = hash21(fc + 23.0);
      float u  = atan(qs.x - sign(qs.x) * (B.y - PLANT_OFF), latt(qs.z, PLANT_BAY) + 1.9) * 0.9;
      float sm = (1.0 - smoothstep(0.004, 0.012, abs(latt(qs.y - 0.05, 0.75)))) * (1.0 - lf);
      float mot = vnoise(vec2(u * 3.0, qs.y * 2.2) + vh * 31.0);
      alb  = mix(vec3(0.20, 0.29, 0.36), vec3(0.27, 0.34, 0.38), vh) * (0.86 + 0.20 * mot);
      alb *= 1.0 - sm * 0.35;
      float run = smoothstep(0.55, 0.85, vnoise(vec2(u * 9.0, qs.y * 0.6 + vh * 13.0)))
                * smoothstep(0.6, 2.2, qs.y) * smoothstep(2.25, 2.05, qs.y);
      alb  = mix(alb, vec3(0.34, 0.15, 0.06), clamp(run * (0.35 + 0.65 * dec), 0.0, 1.0));
      alb  = mix(alb, vec3(0.58, 0.58, 0.52), (1.0 - smoothstep(0.0, 0.09, abs(qs.y - wy))) * 0.5);
      alb  = mix(alb, vec3(0.13, 0.14, 0.11), smoothstep(wy, wy - 0.6, qs.y) * (0.45 + 0.35 * dec));
      rough = mix(0.42, 0.70, smoothstep(0.2, 0.8, dec) * mot);
    }
    else if (mat < 9.5) {
      // THE LOCKER ROW's lockers: stoved enamel on sheet steel, a column of
      // two doors its own colour (mostly the municipal grey-green, a few
      // repainted blue or ochre), each door with its louvres top and bottom,
      // a number plate, a lock and the seams round it. Rust comes out of the
      // seams and the louvres and climbs from the foot, the flood leaves its
      // line, and an open locker is dark inside.
      float u   = B.y - abs(qs.x);
      float zr  = qs.z - B.w * 0.5;
      float k   = floor(zr / LOCK_P + 0.5);
      float cz  = zr - k * LOCK_P;
      float ch  = hash21(vec2(k, sign(qs.x) * 3.0) + 9.1);
      float lf  = lodFade(0.012);
      float mot = vnoise(vec2(qs.z * 6.0, qs.y * 9.0) + ch * 17.0);
      alb = ch < 0.12 ? vec3(0.17, 0.25, 0.37) : (ch < 0.20 ? vec3(0.47, 0.34, 0.14) : vec3(0.27, 0.37, 0.34));
      alb *= (0.90 + 0.16 * fract(ch * 13.7)) * (0.92 + 0.12 * mot);
      rough = 0.34;
      float tier = qs.y < LOCK_SPLIT ? 0.0 : 1.0;
      float ty   = qs.y - (tier < 0.5 ? 0.58 : 0.5 * (LOCK_SPLIT + 1.87));
      float rust = 0.0;
      if (abs(u - LOCK_D) < 0.006 && abs(ty) < 0.43) {
        // The face of a shut door, in door coordinates: dz across from the
        // hinge side, ty up from the door's middle.
        float dz   = cz;
        float seam = max(1.0 - smoothstep(0.003, 0.007, LOCK_P * 0.5 - abs(dz)),
                         1.0 - smoothstep(0.003, 0.007, 0.43 - abs(ty)));
        float lv   = step(abs(dz), 0.10) * step(0.24, abs(ty)) * step(abs(ty), 0.36)
                   * (1.0 - smoothstep(0.004, 0.008, abs(latt(abs(ty), 0.03))));
        float lock = 1.0 - smoothstep(0.014, 0.018, length(vec2(dz - 0.14, ty - 0.02)));
        float key  = step(abs(dz - 0.14), 0.002) * step(abs(ty - 0.02), 0.008);
        float pl   = step(abs(dz), 0.04) * step(abs(ty - 0.17), 0.018);
        float dig  = pl * step(0.55, vnoise(vec2(dz * 160.0, ty * 60.0) + k * 3.0)) * step(abs(dz), 0.025);
        alb  = mix(alb, vec3(0.03, 0.035, 0.035), mix(max(seam, lv), 0.06, lf));
        alb  = mix(alb, vec3(0.56, 0.50, 0.34) * (1.0 - 0.8 * dig), pl * (1.0 - lf));
        alb  = mix(alb, vec3(0.62, 0.63, 0.62) * (1.0 - key * 0.9), lock * (1.0 - lf));
        rough = mix(rough, 0.18, lock);
        rust = max(seam, lv) * smoothstep(0.3, 0.7, mot + dec * 0.6);
      }
      else if (u < 0.012) {
        // The back of a bank, seen from a neighbouring room's air where the
        // wall it stood against is not: a flat panel in a duller coat.
        alb   = mix(alb, vec3(0.30, 0.31, 0.29), 0.45);
        rough = 0.48;
      }
      else if (u < LOCK_D - 0.012 && qs.y > 0.15 && qs.y < 1.86 && abs(zr) < B.w * 0.5 - 1.85) {
        // Inside an open locker: unpainted, in the dark.
        alb *= 0.32;
        rough = 0.6;
      }
      // Dents and scratches through to the primer, more of them every lap.
      float scr = smoothstep(0.78, 0.84, vnoise(vec2(qs.z * 40.0 + qs.y * 9.0, qs.y * 3.0) + ch * 5.0));
      alb  = mix(alb, vec3(0.42, 0.40, 0.36), scr * (0.3 + 0.5 * dec) * (1.0 - lf));
      rust = max(rust, smoothstep(0.35 + 0.9 * dec, 0.0, qs.y) * smoothstep(0.35, 0.65, mot));
      rust = clamp(rust * (0.35 + 0.75 * dec), 0.0, 1.0);
      alb  = mix(alb, vec3(0.30, 0.13, 0.05) * (0.8 + 0.4 * mot), rust);
      rough = mix(rough, 0.80, rust);
      alb  = mix(alb, vec3(0.36, 0.36, 0.30), (1.0 - smoothstep(0.0, 0.05, abs(qs.y - wy - 0.03))) * 0.45);
      alb  = mix(alb, alb * vec3(0.55, 0.62, 0.52), smoothstep(wy, wy - 0.4, qs.y) * (0.4 + 0.4 * dec));
    }
    else if (mat < 10.5) {
      // The bench slats: teak gone grey on top where it dried and dark where
      // it is waterlogged, the grain running down each slat.
      float lf  = lodFade(0.01);
      float sh  = hash21(vec2(floor((B.y - abs(qs.x) - 0.92) / 0.12), floor(qs.z / LOCK_BENCH)) + 3.3);
      float grn = vnoise(vec2(qs.z * 2.4 + sh * 30.0, (qs.x + qs.y) * 70.0));
      alb  = mix(vec3(0.33, 0.20, 0.11), vec3(0.42, 0.28, 0.16), sh) * (0.80 + 0.30 * mix(grn, 0.5, lf));
      alb  = mix(alb, vec3(0.40, 0.38, 0.34), smoothstep(0.2, 0.9, dec) * 0.45);
      alb  = mix(alb, alb * vec3(0.45, 0.42, 0.38), smoothstep(wy + 0.06, wy - 0.06, qs.y));
      rough = 0.66;
    }
    else {
      // The springboards: aluminium planks under a blue grit coat, worn through
      // down the middle where forty years of feet went, bare at the edges.
      vec3  sb = sunkBoard(qs);
      float x  = qs.x < 0.0 ? abs(qs.x - WELL_BX) - 1.3 : sb.x;
      float z  = qs.x < 0.0 ? qs.z : sb.z;
      float gt = mix(hash21(floor(vec2(x, z) * 160.0)), 0.5, lodFade(0.008));
      float wr = smoothstep(0.60, 0.95, vnoise(vec2(x * 22.0, z * 2.6)) + 0.35 * exp(-x * x * 90.0));
      float ed = smoothstep(0.215, 0.225, abs(x));
      alb   = vec3(0.13, 0.30, 0.44) * (0.75 + 0.5 * gt);
      alb   = mix(alb, vec3(0.50, 0.53, 0.54), max(ed, wr * 0.75));
      alb   = mix(alb, vec3(0.20, 0.26, 0.16), smoothstep(0.2, 0.9, dec) * 0.4);
      rough = mix(0.70, 0.28, max(ed, wr));
    }
  }
`
