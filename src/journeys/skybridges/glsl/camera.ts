// The runner's head, and main(): set the per-pixel state, place the eye, march,
// light, and then what the air and the event do to the picture.

export const cameraGlsl = /* glsl */`
  float wrapPi(float a) { return a - 2.0 * PI * floor((a + PI) / (2.0 * PI)); }

  float camLateral(float z) {
    return sin(gTm * 2.6) * 0.06 + win(z, 360.0, 372.0, 408.0, 420.0) * sin(gTm * 1.3) * 0.25;
  }

  /** Specks drifting across the screen, at most one per cell: snow, sparks, glass, ash. */
  float specks(vec2 uv, float scale, vec2 vel, float seed, float size) {
    vec2 g = uv * scale + vel * gTm;
    vec2 cell = floor(g);
    float h = hash21(cell + seed);
    vec2 o = (vec2(h, fract(h * 31.7)) - 0.5) * 0.6;
    return step(0.55, fract(h * 13.3)) * smoothstep(size, 0.0, length(fract(g) - 0.5 - o));
  }

  void main() {
    gTm = mod(iTime, 1000.0);
    gZ = playerZ();
    gZL = mod(gZ, LOOP_Z);
    gCamH = turnHeading(gZ);
    gDamage = damageAt(iTime);
    gCamW = routeW(gZ);
    setupBlast();
    setupLight();

    vec2 uv = (gl_FragCoord.xy - 0.5 * iResolution.xy) / iResolution.y;
    float z = gZL;

    // The shockfront reaches the runner: one shove, then a hard ring-down.
    float hitE = gE - gArrive;
    float shove = exp(-hitE * hitE * 60.0);
    float ringDown = hitE > 0.0 ? exp(-hitE * 3.0) * sin(hitE * 70.0) : 0.0;
    uv += vec2(shove * 0.06 + ringDown * 0.012, ringDown * 0.018 - shove * 0.03);

    // --- the head ---
    float air = clamp(win(z, 224.0, 226.0, 238.0, 241.0) + win(z, 247.0, 249.0, 304.0, 308.0), 0.0, 1.0);
    float stride = gTm * 2.8;
    float bob = (abs(sin(stride * PI)) - 0.64) * 0.07 * (1.0 - air);
    float jolt = exp(-fract(stride) * 14.0) * 0.012 * (1.0 - air) * (0.3 + gDamage);
    vec3 ro = vec3(camLateral(z), pathY(gZ) + bob, gZ);

    // Glances: down at the cracking deck, back at the collapse — none while
    // jumping, riding or falling, and none once the sky has gone up.
    float blastOn = smoothstep(0.2, 1.0, gE) * (1.0 - smoothstep(64.0, 72.0, gE));
    float quiet = (1.0 - win(z, 214.0, 220.0, 336.0, 342.0)) * (1.0 - blastOn);
    float c1 = fract(iTime / 13.0 + 0.35);
    float back = (smoothstep(0.0, 0.05, c1) - smoothstep(0.13, 0.2, c1)) * quiet;
    float c2 = fract(iTime / 9.0);
    float down = (smoothstep(0.0, 0.06, c2) - smoothstep(0.16, 0.24, c2)) * quiet * (1.0 - back);

    float pathYaw = turnHeading(gZ + LOOKAHEAD) - gCamH;
    float blastYaw = blastOn * clamp(wrapPi(atan(gBlastDir.x, gBlastDir.z) - pathYaw) * 0.85, -1.1, 1.1);
    float yaw = pathYaw - 2.6 * back + blastYaw + uPointer.x * 0.45;
    float pitch = -0.07 - 0.55 * down - 0.2 * back
      - 0.45 * win(z, 222.0, 226.0, 236.0, 241.0)     // the jump: watch the landing
      - 0.40 * win(z, 246.0, 249.0, 256.0, 262.0)     // onto the train
      - 0.85 * win(z, 286.0, 290.0, 300.0, 304.0)     // off the end
      + 0.30 * win(z, 300.0, 304.0, 312.0, 324.0)     // caught: up the curve
      + 0.12 * win(z, 120.0, 132.0, 168.0, 180.0)     // the climb
      + blastOn * (0.06 + 0.2 * smoothstep(4.0, 30.0, gE))
      + jolt + uPointer.y * 0.3;
    float roll = 0.16 * win(z, 420.0, 432.0, 468.0, 480.0) + 0.3 * win(z, 288.0, 292.0, 300.0, 306.0)
      + 0.03 * sin(gTm * 2.1) * win(z, 258.0, 262.0, 284.0, 288.0)
      + shove * 0.10 + ringDown * 0.04;               // the wave takes the runner off their feet

    vec3 fwd = normalize(vec3(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch)));
    vec3 r0 = normalize(cross(vec3(0.0, 1.0, 0.0), fwd));
    vec3 u0 = cross(fwd, r0);
    vec3 rgt = r0 * cos(roll) - u0 * sin(roll);
    vec3 upv = u0 * cos(roll) + r0 * sin(roll);
    vec3 rd = normalize(uv.x * rgt + uv.y * upv + 1.25 * fwd);
    vec3 rdW = toWorld(rd);
    #if defined(PROBE_NO_VIEW)
    gViewCloud = vec4(0.0);
    gViewWall = vec4(0.0);
    gWallT = 1e9;
    #elif defined(PLAIN_BLAST)
    gViewCloud = mushroomLite(rdW);
    gViewWall = vec4(0.0);
    gWallT = 1e9;
    #else
    gViewCloud = mushroom(rdW);
    gViewWall = shockWall(rdW, ro.y);
    #endif

    // --- the march ---
    float t = 0.0, hit = 0.0;
    for (int i = 0; i < RM_STEPS; i++) {
      if (float(i) >= lodSteps(float(RM_STEPS))) break;
      float d = map(ro + rd * t);
      if (d < 0.0012 * t + 0.0015) { hit = 1.0; break; }
      t += d * STEP_K;
      if (t > MAX_DIST) break;
    }

    vec3 col;
    float onTrain = hit * step(abs(gMat - M_TRAIN), 0.5);
    float onTube = hit * max(step(abs(gMat - M_FROST), 0.5), step(5.5, gInfo.x) * step(abs(gMat - M_STEEL), 0.5));
    if (hit > 0.5) {
      vec3 p = ro + rd * t;
      col = shade(p, rd, t);
      // Below the cloud tops there is only cloud.
      vec3 cloud = 0.9 * (mix(gHorizon, gZenith, 0.35) * 0.8 + gSunCol * 0.04);
      col = mix(col, cloud, smoothstep(SEA_Y + 5.0, SEA_Y - 25.0, p.y));
      col = mix(col, fogCol(rd), 1.0 - exp(-t * gHaze));
      // The pressure wave in front of whatever this is: it swallows towers whole.
      if (gWallT < t) col = mix(col, gViewWall.rgb, gViewWall.a);
    } else {
      col = sky(rd, ro.y, 1.0);
      t = MAX_DIST * 4.0;
    }

    // Behind the wave: the air is the city, ground up. Near things stay
    // legible; anything past a few tens of metres goes into the dust.
    #ifndef PROBE_NO_STORM
    if (hitE > 0.0) {
      float storm = smoothstep(0.0, 0.35, hitE) * (0.35 + 0.65 * exp(-hitE / 10.0));
      vec3 dust = vec3(0.40, 0.32, 0.25) * (mix(gHorizon, gZenith, 0.4) + 0.08)
        + gBlastCol * vec3(1.0, 0.5, 0.25) * 0.004;
      float churn = 0.7 + 0.6 * fbm(uv * 2.4 + vec2(-hitE * 0.9, hitE * 0.2));
      col = mix(col, dust * churn, storm * (1.0 - exp(-t * 0.025)));
    }
    #endif

    // --- the air ---
    vec3 amb = mix(gHorizon, gZenith, 0.5);
    float snow = specks(uv, 14.0, vec2(0.35, -0.9), 1.0, 0.12) + specks(uv, 26.0, vec2(0.5, -1.4), 2.0, 0.1) * 0.7;
    // The tube is sealed: no snow in it, only out of its open ends (the frost has its own, outside).
    snow *= 1.0 - win(z, 361.0, 363.0, 417.0, 419.0) * max(onTube, hit * step(t, 6.0));
    col = mix(col, vec3(0.9, 0.93, 1.0) * (amb + 0.2), clamp(snow, 0.0, 1.0) * gFrost * 0.8);
    // Sparks from the wheels, thrown back past the cars: streaks out from the
    // vanishing point (polar cells are long along the radius), never over the roof.
    vec2 sv = uv - vec2(0.0, 0.03);
    vec2 pol = vec2(atan(sv.y, sv.x) * 7.0, log(length(sv) + 1e-3) * 1.1);
    float sparks = specks(pol, 5.0, vec2(0.0, 2.6), 4.0, 0.2) * smoothstep(-0.12, -0.42, uv.y) * (1.0 - onTrain)
      * step(0.7, hash21(floor(pol * 5.0 + vec2(0.0, 2.6) * gTm) + floor(gTm * 6.0)));
    col += vec3(1.0, 0.55, 0.15) * 2.5 * sparks * win(z, 260.0, 264.0, 284.0, 288.0);
    if (hitE > 0.0) {
      float glass = specks(uv, 22.0, vec2(0.1, -0.25), 5.0, 0.06) * step(0.6, fract(hash21(floor(uv * 22.0)) + gTm * 7.0));
      col += vec3(1.6) * glass * (1.0 - smoothstep(6.0, 14.0, hitE));
    }
    float ash = specks(uv, 18.0, vec2(0.15, -0.12), 9.0, 0.09) + specks(uv, 31.0, vec2(0.08, -0.2), 7.0, 0.07);
    col *= 1.0 - 0.6 * clamp(ash, 0.0, 1.0) * smoothstep(14.0, 24.0, gE);

    // --- the fireball through the lens ---
    // Glare and a streak where the fireball is on screen, scattered in the eye
    // whether or not a tower is in the way, and the burn it left where it was
    // the instant it went off: a dark blot fixed on the retina that the head
    // turns away from but cannot leave behind.
    #ifndef PLAIN_BLAST
    if (gE > 0.0) {
      float fz = dot(gBlastDir, fwd);
      vec3 fire = mix(vec3(1.0, 0.92, 0.8), vec3(1.0, 0.5, 0.2), smoothstep(0.5, 6.0, gE));
      float gl = 3.0 * blastFlash(gE) + 0.7 * exp(-gE / 3.0) + 0.12 * exp(-gE / 25.0);
      if (fz > 0.05) {
        vec2 sp = vec2(dot(gBlastDir, rgt), dot(gBlastDir, upv)) * 1.25 / fz;
        vec2 dd = uv - sp;
        float halo = 0.012 / (dot(dd, dd) + 0.012);
        float streak = exp(-abs(dd.y) * 120.0) * exp(-abs(dd.x) * 2.5);
        col += fire * gl * (halo * 0.5 + streak * 0.8);
      }
    }
    #endif

    // --- the picture: linear light, which the film finishes (look.ts) ---
    // The scene's own exposure, and the shove of the shockfront.
    col *= gExposure * 0.8 * (1.0 + shove * 2.0);
    // The index's channel is drawn with no film: it is finished here, as it always was.
    #ifdef INDEX_FINISH
    col = pow(max(aces(col), 0.0), vec3(1.0 / 2.2));
    #endif
    // The ending, in linear light and before the tone curve. Its mixes were
    // once in display space: the white-out goes to a linear value the tone
    // curve maps to white (aces(40) is 1), and the seam to one that lands where
    // the display-space mix did (aces(1) is 0.8, about 0.9 encoded).
    #ifndef PLAIN_BLAST
    if (gE > 0.0) {
      // The eyes coming back: no colour at first, and the afterimage.
      float blind = exp(-gE / 3.0);
      col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))) * vec3(1.04, 1.0, 0.94), blind * 0.85);
      float a0 = wrapPi(atan(gBlastDir.x, gBlastDir.z) - pathYaw - uPointer.x * 0.45);
      vec2 burnAt = vec2(tan(clamp(a0, -1.2, 1.2)) * 1.25, 0.02);
      vec2 db = uv - burnAt;
      float burn = exp(-dot(db, db) / 0.003) * smoothstep(0.25, 1.0, gE) * exp(-gE / 9.0) * step(abs(a0), 0.9);
      col *= 1.0 - burn * vec3(0.55, 0.75, 0.45);
    }
    #endif
    col = mix(col, vec3(40.0), blastFlash(gE) * 0.97);
    // The crown dissolves into light across the seam (from the second lap: the first starts in the dawn).
    float seam = smoothstep(522.0, 540.0, z) + (1.0 - smoothstep(0.0, 9.0, z)) * step(LOOP_Z, gZ);
    col = mix(col, vec3(1.0, 0.98, 0.95), clamp(seam, 0.0, 1.0) * 0.55);
    #ifdef INDEX_FINISH
    col *= 1.0 - 0.25 * dot(uv, uv);
    #else
    // Where the device has no float targets the scene is 8-bit and encoded.
    if (uEncode > 0.5) col = postEncode(col);
    #endif
    gl_FragColor = vec4(col, 1.0);
  }
`
