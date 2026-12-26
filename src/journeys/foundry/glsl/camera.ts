import { cameraRay } from '𐕣/glsl/camera'
import { march } from '𐕣/glsl/march'


// Each step of the march gathers the air: steam, leaks and fume, then moves on.
// The light build gathers none of it: the air is the lamps' glow alone.
const ADVANCE = `
      float stepL = d * STEP_K;
#ifndef LITE
      if (uHeavy > 0.5 && oblivion() < 0.5 && p.y < CEIL_MAX) {
        float zc = cyc(p.z);
        float sec = secIndexAt(zc);
        vec2 pr = secProfile(sec) * (1.0 - decay() * 0.18);
        float w = min(stepL, 1.2);
        steam += steamAt(p, zc, pr.x, pr.y, sec) * w;
        leak += leakAt(p, pr.x) * w;
        fume += fumeAt(p, zc) * w;
      }
#endif
      dist += stepL;`

export const cameraGlsl = /* glsl */`
  // ============================ CAMERA =====================================

  /** One lamp's glow in the air along the ray, in closed form (Macklin's single scattering). */
  float glowOf(vec3 ro, vec3 rd, vec3 lp, float tmax) {
    vec3 o = ro - lp;
    float b = dot(rd, o);
    float h = sqrt(max(dot(o, o) - b * b, 1e-4));
    return (atan((tmax + b) / h) - atan(b / h)) / h;
  }

  /**
   * A high-bay's beam in the haze: the ray's stretch through the cylinder that
   * holds the cone under the lens at lp, below the lens and short of tmax,
   * integrated at eight midpoints. The beam's own profile (highBayBeam) over
   * the inverse square, so the cone is bright under the lamp and fades out
   * toward the floor, and its edge is where the floor's pool ends.
   */
  float coneOf(vec3 ro, vec3 rd, vec3 lp, float tmax) {
    vec2 o = ro.xz - lp.xz;
    float a = dot(rd.xz, rd.xz);
    float b = dot(o, rd.xz);
    float c = dot(o, o) - HB_R * HB_R;
    float t0 = 0.0, t1 = tmax;
    if (a > 1e-5) {
      float disc = b * b - a * c;
      if (disc < 0.0) return 0.0;
      float sq = sqrt(disc);
      t0 = max((-b - sq) / a, 0.0);
      t1 = min((-b + sq) / a, tmax);
    } else if (c > 0.0) return 0.0;
    if (abs(rd.y) > 1e-5) {
      float tl = (lp.y - ro.y) / rd.y;
      if (rd.y > 0.0) t1 = min(t1, tl);
      else t0 = max(t0, tl);
    } else if (ro.y > lp.y) return 0.0;
    if (t1 <= t0) return 0.0;
    float dt = (t1 - t0) * 0.125;
    float s = 0.0;
    for (int i = 0; i < 8; i++) {
      vec3 q = ro + rd * (t0 + (float(i) + 0.5) * dt) - lp;
      float r2 = dot(q, q);
      s += highBayBeam(-q.y * inversesqrt(max(r2, 1e-4))) / (1.0 + r2 * 0.05);
    }
    return s * dt;
  }

  /** The glow of hall sec's lamps, five of them from world z0 on; a high-bay's beam as well. */
  vec3 hallGlow(vec3 ro, vec3 rd, float tmax, float sec, float z0) {
    vec2 pr = secProfile(sec) * (1.0 - decay() * 0.18);
    float sp = secLampSpacing(sec);
    float band = floor(z0 / sp);
    bool highBay = abs(sec - 2.0) < 0.5;
    float g = 0.0;
    for (int k = 0; k < 5; k++) {
      float bi = band + float(k);
      float lz = (bi + 0.5) * sp;
      if (abs(secIndexAt(cyc(lz)) - sec) > 0.5 || lampDead(bi)) continue;
      vec3 lp = lampAt(bi, sec, pr.x, pr.y);
      float lit = glowOf(ro, rd, lp, tmax);
      if (highBay) lit += coneOf(ro, rd, lp, tmax) * HB_HAZE;
      g += lit * smoothstep(0.15, 0.75, deployStation(lz));
    }
    return lampRadiance(sec) * g;
  }

  /**
   * Red light leaking through the split plate, as the air carries it: sheets
   * off the cracks in the walls and up out of the floor. From the second lap.
   */
  float leakAt(vec3 p, float W) {
    float dv = decayVis();
    if (dv < 0.12) return 0.0;
    // The crack field's own veins, taken wide: the light fans out of a split.
    vec3 w = vec3((p.x < 0.0 ? -1.0 : 1.0) * W, p.y, p.z);
    float vw = sin(w.x * 3.5 + cos(w.z * 4.5)) * cos(w.z * 3.1 + sin(w.y * 4.0));
    float vf = sin(p.x * 3.5 + cos(p.z * 4.5)) * cos(p.z * 3.1);
    float wall = smoothstep(0.1, 0.0, abs(vw)) * exp(-max(W - abs(p.x), 0.0) * 0.8);
    float flo = smoothstep(0.1, 0.0, abs(vf)) * exp(-max(p.y, 0.0) * 0.6);
    float blot = smoothstep(0.3, 0.75, sin(p.x * 0.35) * cos(p.z * 0.45) * 0.5 + 0.3 + dv * 0.4);
    float shafts = 0.55 + 0.45 * sin(p.y * 2.3 + p.z * 1.7 + iTime * 0.8) * sin(p.z * 3.1 - iTime * 0.5);
    return (wall + flo) * blot * shafts * dv;
  }

  /**
   * Fume off the bath, rising out of the casting pit in slow columns: dense on
   * the metal, thinning to nothing a few metres up. Lit from underneath.
   */
  float fumeAt(vec3 p, float zc) {
    float h = p.y - MELT_Y;
    float dz = abs(cycd(zc - SPAN_MID));
    if (h > 7.0 || dz > SPAN_HALF + 2.0) return 0.0;
    float wisp = vnoise(vec2(p.x * 0.55 + p.z * 0.31, h * 0.45 - iTime * 0.6 + p.z * 0.17));
    return exp(-max(h, 0.0) * 1.1) * (0.15 + wisp * wisp * 1.6) * (1.0 - smoothstep(SPAN_HALF - 1.5, SPAN_HALF + 2.0, dz));
  }

  // The attendant (docs/the-attendant.md): past the doorway at the end of the
  // hall, in the light of the next one. He is gone before it is reached, and
  // when it has been walked through he is past the doorway after that: out of
  // the long run, the coolant tier and the gearworks.
  vec3 attendant(vec3 col, vec3 ro, vec3 rd, vec3 air, float den, float px, inout float reach) {
    float zc  = cyc(ro.z);
    float sec = secIndexAt(zc);
    if (riding() > 0.5 || sec < 1.5 || sec > 4.5) return col;
    float off = (sec + 1.0) * SEC_LEN + 2.5 - zc;
    if (off < 6.5) return col;
    float far;
    float cover = attendantTorn(ro, rd, vec3(1.35, 0.0, ro.z + off), 1.0, reach, px, smoothstep(9.5, 6.5, off), floor(iTime * 12.0), far);
    if (cover > 0.5) reach = far;
    return attendantOver(col, air, den, far, cover);
  }

  void main() {
    vec2 uv = (WJH_PRE_FRAGCOORD(gl_FragCoord.xy) - 0.5 * iResolution.xy) / iResolution.y;
    float dec = decayVis();

    // A glitch surge every time the lap turns over — the one moment the loop
    // admits to being a loop.
    float wrap = step(0.5, uWalk.y) * exp(-walkZ() * 0.45);

    // --- lens: barrel distortion that tightens as the lap decays -------------
    float r2 = dot(uv, uv);
    uv += uv * r2 * (0.030 + 0.34 * dec + 0.5 * wrap);

    // --- torn scanlines: whole slices of the world shift sideways -----------
    float tear = dec * 0.30 + wrap;
    if (tear > 0.02) {
      float bandY = floor(uv.y * 26.0 + iTime * 31.0);
      if (hash11(bandY * 0.137 + 3.0) < tear * 0.30)
        uv.x += (hash11(bandY * 1.71) - 0.5) * tear * 0.10;
    }

    // The camera is whatever the simulation is doing to you. Riding the cage it
    // is carried by the car, with the shake read off its jerk and the offcuts
    // hammering its floor; on foot it is the gait. None of it is a function of
    // iTime. Riding the shaft, the head comes up past what the simulation's
    // brace puts it at: you look out through the gate's bars and up the
    // hoistway, the rings and the lamps streaming away overhead, and the faster
    // they go the further up you look. Only the last fall looks down, into it.
    vec3 ro = vec3(uGait.y + uSim.x * 0.018, uGait.x + uSim.y * 0.018, walkZ());
    float shaftLook = riding() * (1.0 - oblivion()) * (0.22 + 0.12 * weightless() + 0.38 * smoothstep(3.0, 18.0, -uCage.y));
    float fallLook = oblivion() * 0.35 - shaftLook;
    float yaw = uGait.z + uPointer.x * 0.75 + uSim.x * 0.008;
    float pitch = max(uGait.w + uPointer.y * 0.50 - fallLook, -1.25);
    float roll = uWalk.w + uSim.x * 0.02;

    // The fall widens the lens; nothing sells speed like the frame opening up.
    float fov = 1.20 - 0.16 * weightless()
      - oblivion() * 0.13 * smoothstep(8.0, 44.0, abs(uCage.y));
    ${cameraRay({ yaw: 'yaw', pitch: 'pitch', roll: 'roll', focal: 'fov', rgt: 'right', up: 'upv', tilt: true, indent: 4 })}

    // The march gathers the air on the way: steam off the flanges, the red
    // the cracks let through and the fume off the bath. That is the costliest
    // thing in the march, so it is heavy-only: with heavy effects off the air
    // is the lamps' glow alone.
    float hit = -1.0;
    float steam = 0.0, leak = 0.0, fume = 0.0;
    vec3 p = ro;
    ${march({ map: 'mapScene', t: 'dist', t0: '0.0', seed: {}, steps: 'RM_STEPS', lod: 'lodSteps(float(RM_STEPS))', p: 'p', pDeclared: true, eps: '0.0016 * dist + 0.0008', hit: 'hit = 1.0;', advance: ADVANCE, tMax: 'MAX_DIST', indent: 4 })}

    // A ray skimming the bath can spend every step creeping along it and never
    // arrive. The bath is flat to a few centimetres, so one that runs out over
    // the pit is put on it: the far side of the pool, not a hole in it.
    if (hit < 0.0 && rd.y < 0.0 && oblivion() < 0.5) {
      float tm = (MELT_Y - ro.y) / rd.y;
      vec3 pm = ro + rd * tm;
      if (tm < MAX_DIST && abs(cycd(cyc(pm.z) - SPAN_MID)) < SPAN_HALF && abs(pm.x) < 7.8) {
        p = pm; dist = tm; hit = 1.0;
        mapScene(p);
      }
    }

    // Derivatives of the hit for the texture lookups, taken here where every
    // pixel of the quad still runs the same code.
    vec3 dpx = dFdx(p), dpy = dFdy(p);

    float zc = cyc(p.z);
    float dzl = cycd(zc - LIFT_Z);
    float sa, sb, st, stf;
    secBlend(zc, sa, sb, st, stf);
    vec2 pr = mix(secProfile(sa), secProfile(sb), st);
    float squeeze = 1.0 - decay() * 0.18;

    // Background: the halls have no sky, only the melt burning under the last
    // one and the cold nothing of a shaft that runs out of lamps.
    vec3 col = lin(vec3(0.012, 0.010, 0.014))
      + vec3(0.6, 0.1, 0.01) * pow(max(-rd.y, 0.0), 2.0)
        * (1.0 - smoothstep(SPAN_HALF, SPAN_HALF + 20.0, abs(cycd(zc - SPAN_MID))));
    if (oblivion() > 0.5)
      col = vec3(0.00006) + vec3(0.7, 0.05, 0.004) * pow(max(-rd.y, 0.0), 3.0);

    if (hit > 0.0) {
      vec3 n = calcNormal(p);
      if (oblivion() > 0.5) {
        // The far frame fades into the red the pit gives off, not into black, or
        // the rings close the fall in like a tunnel and shut the glow out.
        col = mix(shadeOblivion(p, n, rd, dzl, dpx, dpy), col + vec3(0.0003, 0.00005, 0.00005), 1.0 - exp(-dist * 0.085));
      } else {
        // Two taps of the field out along the normal: how shut in the point is.
        // The decay shortens the field's step inside the halls, so undo that or
        // the whole lap darkens with it. The taps overwrite the hit's material,
        // which the shading still needs.
        float m0 = gMat, w0 = gWear, g0 = gGlow;
        float dv = decayVis();
        float k = dv > 0.05 && p.y < CEIL_MAX ? mix(1.0, 0.60, min(1.0, dv * 1.2)) : 1.0;
        float o1 = mapScene(p + n * 0.10) / k;
#ifdef LITE
        float occ = clamp(1.0 - 2.4 * max(0.10 - o1, 0.0), 0.4, 1.0);   // the light build takes the one tap
#else
        float o2 = mapScene(p + n * 0.35) / k;
        float occ = clamp(1.0 - 2.4 * (max(0.10 - o1, 0.0) + 0.5 * max(0.35 - o2, 0.0)), 0.4, 1.0);
#endif
        gMat = m0; gWear = w0; gGlow = g0;
        col = shadeSurface(p, n, rd, zc, dzl, pr.x * squeeze, pr.y * squeeze, sa, occ, dpx, dpy);
        float fogDen = mix(0.038, 0.022, riding()) + dec * 0.012;
        col = mix(col, lin(mix(vec3(0.030, 0.026, 0.030), vec3(0.045, 0.016, 0.012), dec)), 1.0 - exp(-dist * fogDen));
      }
    }

    // --- the air: lamp glow, steam, the leaks --------------------------------
    if (oblivion() < 0.5) {
      col = attendant(col, ro, rd, lin(vec3(0.030, 0.026, 0.030)), 0.038 + dec * 0.012, 1.0 / (fov * iResolution.y), dist);
      float zc0 = cyc(ro.z);
      float a0 = secIndexAt(zc0);
      float start = ro.z - (zc0 - a0 * SEC_LEN);
      float sp = secLampSpacing(a0);
      vec3 glow = hallGlow(ro, rd, dist, a0, ro.z - sp) + hallGlow(ro, rd, dist, mod(a0 + 1.0, SEC_COUNT), start + SEC_LEN);
      col += glow * 0.005 * (1.0 + dec * 0.6);
      // The long run's windows, from inside it and through the doorway before it.
      if (a0 > 0.5 && a0 < 2.5) col += bayShafts(ro, rd, dist, start + (2.0 - a0) * SEC_LEN);
      // The shaft's lamps in the air, once the eye is up the shaft.
      float dz0 = cycd(zc0 - LIFT_Z);
      if (abs(dz0) < SHAFT_R && ro.y > 4.0) {
        float b0 = floor(ro.y / 9.0);
        float g = 0.0;
        for (int k = 0; k < 5; k++) {
          float bi = b0 - 3.0 + float(k);
          vec3 lp = shaftLampAt(bi);
          if (bi < 0.0 || lp.y > uFall.z) continue;
          g += glowOf(ro, rd, vec3(lp.x, lp.y, ro.z - dz0 + lp.z), dist);
        }
        col += lin(vec3(1.00, 0.80, 0.58)) * g * 0.02;
      }
      vec3 steamCol = hallAmbient(a0) * 3.0 + lampRadiance(a0) * 0.04;
      col = mix(col, steamCol, 1.0 - exp(-steam * 1.4));
      col = mix(col, vec3(0.9, 0.20, 0.03), (1.0 - exp(-fume * 0.12)) * 0.45);
      // Saturating: by the fourth lap the air is red, never a red wall.
      col += vec3(1.0, 0.08, 0.02) * (1.0 - exp(-leak * leakI() * 0.9)) * 1.1;
    }

    // --- spark shower off the guide rails while the shoes are biting --------
    if (spark() > 0.01) {
      int layers = uHeavy > 0.5 ? SPARK_LAYERS : SPARK_LAYERS_LIGHT;
      for (int s = 0; s < SPARK_LAYERS; s++) {
        if (s >= layers) break;
        float fi = float(s);
        float seed = hash11(fi * 13.7 + floor(iTime * 22.0));
        vec3 sp = vec3(sign(seed - 0.5) * 1.90,
                       cageY() + 0.2 + fract(seed * 7.3) * 2.4,
                       walkZ() + cycd(LIFT_Z - walkZ()) + (fract(seed * 3.1) - 0.5) * 1.6);
        vec3 to = sp - ro;
        float along = dot(to, rd);
        if (along > 0.0) {
          float perp = length(to - rd * along);
          col += vec3(4.0, 1.9, 0.5) * exp(-perp * perp * 900.0) * exp(-along * 0.10) * spark() * 2.2;
        }
      }
    }

    // --- what stays of the grade: linear light, before the tone curve ------
    // Free fall desaturates and cools, and the brake flash blows the highlights
    // out. The tone curve, the decay and oblivion grades, the gamma, the
    // vignette and the grain are the film's (look.ts); the lens split and the
    // scanlines are display effects on the finished picture (look.ts).
    float wl = weightless();
    col = mix(col, vec3(postLuma(col)), wl * 0.30);
    col *= mix(vec3(1.0), vec3(0.86, 0.92, 1.10), wl);
    col += vec3(1.0, 0.6, 0.3) * spark() * 0.02;

    // Where the device has no float targets the scene is 8-bit and encoded.
    if (uEncode > 0.5) col = postEncode(col);
    fragColor = vec4(col, 1.0);
  }
`
