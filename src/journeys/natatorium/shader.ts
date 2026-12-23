// THE NATATORIUM — a flooded pool building, carved out of solid rock.
//
// Single pass via 𐕣/gl/shaderQuad, driven by createNatatoriumSimulation in
// route.ts. Written as GLSL ES 1.00 and converted to 3.00 by es300: constant loop
// bounds only, no switch, no dynamic array indexing, no bitwise ops.
//
// The shader holds NO route table. Every frame the CPU uploads the affine
// transform carrying a point from the camera's current section into each of the
// three resident sections (prev, current, next). This loops over them, applies
// each transform, evaluates one generic sectionAir(), unions with `min`, and
// negates to get the concrete. Turn #500 costs exactly what turn #1 did.
//
// SDF discipline, because this is where this design would die:
//   `min` (union) and `max` (clip) are provably conservative — inside a union,
//   min under-estimates the distance to the boundary, which is the safe
//   direction for a sphere trace. `smin` is NOT: it returns up to k/4 below its
//   inputs, so negating a smoothed union OVER-estimates and a grazing ray at a
//   door jamb punches through the wall. Corners get rounded via sdRoundBox
//   (exact outside, conservative inside) instead — which is also what real
//   tiled pool halls have, since coved corners are what you can mop.
//   Tiles, grout, mildew, caustics: shading only, never the SDF.
//
// Uniforms (see route.ts `uniforms()`), three slots each:
//   uSecA[i] (cos, sin, tx, tz)          inverse xz transform into slot i
//   uSecB[i] (ty, halfW, ceilH, len)
//   uSecC[i] (slope, type, grime, lampPitch)
//   uSecD[i] (deploy 0..1 of this section's entry, aisleY, sectionId, -)
//   uCam     (camX, camY, camZ, yaw)     camera in the CURRENT section's frame
//   uLook    (pitch, roll, above, depth)
//   uWave    (waterY-local, lap, dist, curType)

import { foundationGlsl } from './glsl/foundation'
import { routeGlsl } from './glsl/route'
import { fittingsGlsl } from './glsl/fittings'
import { waterSurfacesGlsl } from './glsl/waterSurfaces'
import { propsGlsl } from './glsl/props'
import { dressingGlsl } from './glsl/dressing'
import { wellGlsl, wellLightGlsl } from './glsl/well'
import { chunk } from '𐕣/glsl/chunk'
import { builds } from '𐕣/glsl/program'
import { cameraRay } from '𐕣/glsl/camera'
import { march } from '𐕣/glsl/march'
import { ATTENDANT_TORN } from '𐕣/glsl/attendant'
import { WJH_EVALS } from '𐕣/glsl/evals'
import { PREMARCH } from '𐕣/glsl/premarch'


// What the first bounce off the water does where its ray lands: what it hit, as
// far as the medium it went through (`haze`, `loss` a metre) lets it be seen.
const REFLECT_HIT = `
      vec3  q  = p + r * rt;
      // The reflected ray has travelled to the water and then on again, and the
      // tile it lands on is that far away however near the surface is.
      float keep = gDist;
      gDist = keep + rt;
      vec3 sc = shadeFace(q, calcNormal(q, rt), r);
      gDist = keep;
      return mix(haze, sc, exp(-rt * loss));`

// Camera, march, water split and the inline post chain.
const SCENE = chunk('natatorium/scene', `
  vec3 shadeFace(vec3 p, vec3 n, vec3 rd) {
    vec4 A, B, C, A2, B2, C2; vec3 q; float w;
    resolveSlot(p, A, B, C, A2, B2, C2, q, w);

    // Into the owning room's coordinates: the point, the normal and the view ray
    // together. Carrying only some of them across is worse than carrying none,
    // because then the errors stop being a uniform offset.
    vec3 nq  = dirToLocal(n, A);
    vec3 rdq = dirToLocal(rd, A);

    // ...and then into the SHEARED frame, which is the one the geometry was
    // actually built in. On the two ramped sections that is the difference
    // between tile that follows the floor and tile that slides underneath it;
    // everywhere else the shear is zero and the two frames are identical. The
    // flood is flat in world so it picks up the same shear on the way in, and the
    // normal picks up the inverse transpose, which for a shear is one subtract.
    float zc  = clamp(q.z, 0.0, B.w);
    vec3  qs  = vec3(q.x, q.y + C.x * zc, q.z);
    vec3  ns  = normalize(vec3(nq.x, nq.y, nq.z - C.x * nq.y));
    float wy  = waterYIn(B) + C.x * zc;
    float dec = decay();

    vec3 alb, nn; float rough;
    // The raw rooms are below the tile line: same outs, poured concrete.
    if (C.y > 4.5) concreteSurface(qs, ns, wy, C.z, alb, nn, rough);
    else           tileSurface(qs, ns, wy, C.z, alb, nn, rough);
    dressSurface(qs, ns, wy, B, C, alb, nn, rough);

    // Was it the building, or something standing in it? One extra evaluation of
    // the fittings, at the hit point only. The march never reads gMat, so the
    // material costs a pixel rather than ninety-six steps -- and re-deriving it
    // from the geometry instead would mean writing every fitting out twice.
    // A fitting can stand in a neighbour's air (mapAir), and then the room
    // that owns the point is not the room that owns the fitting: ask the
    // runner-up before calling it the building.
    float pd = sectionProps(qs, B, C, uSecD[1]);
    vec3  qp = qs;
    vec4  Bp = B;
    float wp = wy;
    if (pd >= 0.035 || gMat < 0.5) {
      vec3 q2  = toLocal(p, A2, B2.x);
      vec3 qs2 = vec3(q2.x, q2.y + C2.x * clamp(q2.z, 0.0, B2.w), q2.z);
      pd = sectionProps(qs2, B2, C2, uSecD[1]);
      qp = qs2;
      Bp = B2;
      wp = waterYIn(B2) + qs2.y - q2.y;
    }
    if (pd < 0.035 && gMat > 0.5) {
      propSurface(qp, gMat, dec, wp, Bp, alb, rough);
      nn = ns;
      crackGlow = 0.0;
    }

    vec3 c = stripLight(qs, nn, alb, rough, rdq, B, C);

    // In the throat of a doorway, light the surface as both rooms and mix. The
    // tile frame is NOT mixed -- coordinates from two rigid frames average into a
    // point in neither, and the grid would ghost -- but light is just a number,
    // and crossing it over is what stops the threshold reading as a line ruled
    // across the floor.
    if (w > 0.004) {
      vec3  q2  = toLocal(p, A2, B2.x);
      float zc2 = clamp(q2.z, 0.0, B2.w);
      vec3  qs2 = vec3(q2.x, q2.y + C2.x * zc2, q2.z);
      c = mix(c, stripLight(qs2, dirToLocal(n, A2), alb, rough, dirToLocal(rd, A2), B2, C2), w);
    }

    c += alb * 0.06;

    // THE DIVING WELL's own lamps are under water with what they light. They are
    // level, so they are asked in the room's frame and not the sheared one.
    if (isWell(B, C)) {
      c += wellLight(q, normalize(vec3(nn.xy, nn.z + C.x * nn.y)), alb, B);
      vec2 lens = wellLens(q, B);
      c = mix(c, vec3(0.80, 1.00, 0.95) * lens.y, lens.x);
    }

    // Caustics stay in WORLD on purpose. The water is one flat plane through the
    // entire building and depth below it is the only quantity that has to be
    // right; projecting the pattern in each room's own frame would make it swim
    // sideways every time you crossed a join.
    if (p.y < waterY()) c += alb * causticAt(p) * 0.9;
    if (ns.y < -0.6) c += vec3(0.95, 0.99, 1.0) * lampWarm(C) * ceilPanel(qs, B, C) * 3.2;

    // INSIDE A BREAK IN THE SHELL: past the nominal face plane, in the recess a
    // missing tile left behind. Whatever is behind this building is lit, and it
    // is not lit white. This is what the red rays come out of -- the surface half
    // of it; crackShafts does the air.
    // Depth first. What you see through a missing tile is a dark hole; the red
    // is what is at the BACK of it, so it falls off with how far in the surface
    // you are looking at actually is. Emitting a flat value over the whole recess
    // was the difference between a lit break and a red sticker.
    // A hole is DARK first. Almost all of what you can see of one is its own
    // unlit side walls, and only the very back of it is the source -- so the two
    // ramps are deliberately disjoint, the shadow reaching full a centimetre in
    // and the emission not starting until the far end. Overlapping them lit the
    // whole recess evenly, and a recess lit evenly across its whole depth is not
    // a hole, it is a red tile: flat, frontal and exactly tile-shaped, which is
    // precisely what it looked like.
    float face  = min(min(B.y - abs(qs.x), qs.y), B.z - qs.y);

    // THE GRAND HALL is lit from its windows as well: a cool fill that grows
    // toward the clerestory, and the glass itself. A window's reveal is not a
    // break in the shell, so it is neither darkened nor lit red as one.
    if (abs(C.y - 2.0) < 0.5) {
      c += alb * vec3(0.46, 0.56, 0.64) * (0.05 + 0.06 * clamp(qs.y / B.z, 0.0, 1.0));
      float gl = vaultGlass(qs, B, dec);
      if (gl > -0.5) {
        face      = 0.0;
        crackGlow = 0.0;
        if (gl > 0.5) c = c * 0.30 + vec3(0.62, 0.74, 0.82) * (gl - 1.0) * 3.0;
      }
    }
    c *= 1.0 - 0.94 * smoothstep(-0.005, -0.055, face);
    c += vec3(1.00, 0.09, 0.02) * smoothstep(-0.155, -0.225, face) * (0.35 + 2.6 * dec);

    // ...and what it falls on. Suppressed inside the recess itself, where the
    // neighbours are on the other side of a wall and the surface is already the
    // source rather than something the source is lighting.
    // The raw rooms only hole their side walls, so only those can spill.
    if (face > -0.02 && dec > 0.12 && (C.y < 4.5 || abs(ns.x) > 0.7)) {
      vec2  suv; float ssz, ssl;
      if (abs(ns.y) > 0.7)      { suv = qs.xz; ssz = TILE_F; ssl = ns.y > 0.0 ? SALT_FLR : SALT_CEIL; }
      else if (abs(ns.x) > 0.7) { suv = qs.zy; ssz = TILE_W; ssl = SALT_WALL; }
      else                      { suv = qs.xy; ssz = TILE_W; ssl = 5.5; }
      c += vec3(1.00, 0.13, 0.04) * holeSpill(suv, ssz, ssl, dec)
         * smoothstep(0.12, 0.55, dec) * 0.22 * (1.0 - lodFade(ssz * 0.5));
    }

    // ...and the same oxblood out of the hairlines, once they are deep enough to
    // have reached anything. Same tint foundry rots its grade toward, and the
    // only warm thing in a building lit entirely by dying fluorescents.
    c += vec3(1.00, 0.17, 0.06) * crackGlow * 3.0;
    return c;
  }

  // First bounce off the water. A short secondary march rather than an analytic
  // box exit: the camera is often near a boundary between wildly different
  // sections (a 1.6m corridor mouth opening into an 18m hall), and a single
  // box is simply the wrong shape there. 20 steps against exact box SDFs covers
  // plenty of distance, and the reflection is the whole look of a pool.
  //
  // The light build has no second march and no second shading: the reflection is
  // the haze, lifted toward the lamps and the ceiling as the ray turns up.
  #ifdef LITE
  vec3 reflectShade(vec3 p, vec3 r, vec3 haze, float loss) {
    return haze * (0.55 + 1.5 * smoothstep(0.0, 0.6, r.y));
  }
  #else
  vec3 reflectShade(vec3 p, vec3 r, vec3 haze, float loss) {
    ${march({ map: 'mapScene', ro: 'p', rd: 'r', t: 'rt', t0: '0.06', steps: '20', eps: '0.004 * (1.0 + rt * 0.02)', hit: REFLECT_HIT, exit: false, step: 'd * 0.95', tMax: '45.0', indent: 4 })}
    return haze;
  }
  #endif

  // The attendant (docs/the-attendant.md): in THE DIVING WELL, and only in the
  // mirror overhead, standing on the floor before the tower. There is nobody on
  // the floor. p and r are the mirrored ray, in the camera's frame.
  vec3 attendantMirrored(vec3 col, vec3 p, vec3 r) {
    for (int i = 0; i < 3; i++) {
      if (!isWell(uSecB[i], uSecC[i])) continue;
      vec3  o  = toLocal(p, uSecA[i], uSecB[i].x);
      vec3  at = vec3(0.7, -uSecC[i].x * 12.0, 12.0);
      float far;
      float cover = attendantTorn(o, dirToLocal(r, uSecA[i]), at, 1.0, 26.0, 2.0 / iResolution.y, 0.0, 0.0, far);
      col = attendantOver(col, DEEP, 0.03, far, cover);
    }
    return col;
  }

  // The water seen from under it. Inside Snell's window (48.6 degrees off
  // straight up) the ray is bent out into the room and finds what is there;
  // outside it the surface is a perfect mirror, and what it holds is the floor.
  // One march either way, along whichever way the ray went, and none at all
  // once the water between has swallowed it.
  vec3 surfaceBelow(vec3 ro, vec3 rd, float tW) {
    if (tW > 26.0) return DEEP;
    vec3  wp = ro + rd * tW;
    vec3  wn = -waterNormal(wp.xz, iTime);
    vec3  up = refract(rd, wn, 1.333);
    vec3  rr = reflect(rd, wn);
    // A steep ripple can throw the mirrored ray back up through the surface.
    rr.y = min(rr.y, -0.02);
    if (dot(up, up) < 0.5) {
      // The mirror holds the lamps' light in the water as well as the floor.
      float down = min(14.0, max(wp.y + 2.0, 0.1) / -rr.y);
      return attendantMirrored(reflectShade(wp, rr, DEEP, 0.115) + wellWater(wp, rr, 0.0, down), wp, rr);
    }
    float fres = 0.02 + 0.98 * pow(clamp(1.0 - up.y, 0.0, 1.0), 5.0);
    return mix(reflectShade(wp, up, HAZE, 0.035) * (1.0 + causticAt(wp) * 0.4), DEEP, fres);
  }

  // Six taps along the primary ray, each projected up to the surface along the
  // light and evaluated with the SAME caustic function, weighted by forward
  // scattering. Marching real shafts is not affordable; this is.
  vec3 lightShafts(vec3 ro, vec3 rd, float t) {
    if (uHeavy < 0.5) return vec3(0.0);
    float phase = pow(max(dot(rd, LDIR), 0.0), 8.0);
    if (phase < 0.002) return vec3(0.0);
    float acc = 0.0;
    for (int k = 0; k < 6; k++) {
      vec3 sp = ro + rd * (t * (float(k) + 0.5) / 6.0);
      float dep = waterY() - sp.y;
      vec2 cp = (sp + LDIR * (dep / LDIR.y)).xz;
      acc += caustic(cp, iTime * 0.6) * exp(-max(dep, 0.0) * 0.22);
    }
    return vec3(0.55, 0.85, 0.92) * acc * (1.0 / 6.0) * phase * 0.9;
  }

  // Red light bleeding out of the breaks, accumulated along the primary ray.
  // Deliberately the same six-tap shape as lightShafts above, so this is one
  // more instance of a pattern the file already has rather than a new mechanism.
  //
  // Each tap is weighted by how close it is to a surface. That proximity term is
  // what makes the glow hug the cracked walls and pool in the corners, instead
  // of hanging in the middle of the room like coloured fog.
  vec3 crackShafts(vec3 ro, vec3 rd, float tMax) {
    float dec = decay();
    if (dec < 0.12) return vec3(0.0);

    // Six taps along the primary ray, hugging whatever surface is nearest.
    //
    // This deliberately does NOT ask the tile lattice where the holes are, and
    // that is the whole design note. It did, and the result was not shafts: the
    // last tap of every ray landed in the same tile cell as its neighbours, the
    // per-cell answer is constant across a tile face, and what appeared on screen
    // was a flat tile-shaped red rectangle -- a quantised field projected through
    // a pinhole draws the quantisation, not the light. A volumetric term has to
    // be continuous in space or it will draw its own lattice.
    //
    // So: a smooth field, gated on proximity to concrete, which is where the
    // holes are and where the glow belongs. The surface half of the effect knows
    // about individual holes; the air half only has to know it is near a wall.
    float acc = 0.0;
    for (int k = 0; k < CRACK_TAPS; k++) {
      vec3  sp   = ro + rd * (tMax * (float(k) + 0.35) / float(CRACK_TAPS));
      float prox = exp(-max(mapScene(sp), 0.0) * 1.9);
      float v    = sin(sp.x * 2.3 + cos(sp.z * 1.7) * 1.4)
                 * cos(sp.z * 2.1 + sin(sp.y * 1.9) * 1.2);
      acc += smoothstep(0.25, 0.95, abs(v)) * prox;
    }
    return vec3(1.00, 0.15, 0.05) * acc * (1.0 / float(CRACK_TAPS)) * (0.10 + 0.55 * dec);
  }

  void main() {
    vec2 uv = (WJH_PRE_FRAGCOORD(gl_FragCoord.xy) - 0.5 * iResolution.xy) / iResolution.y;

    float yaw   = uCam.w - uPointer.x * 0.45; // right = cross(fwd, Y): negative yaw turns toward the pointer
    float pitch = uLook.x + uPointer.y * 0.28;
    float roll  = uLook.y;

    // The camera lives in the current section's own frame, which is why nothing
    // here ever grows: local z runs 0..len and resets at every section.
    vec3 ro = vec3(uCam.x, uCam.y, uCam.z);

    // The screen runs the other way here (handed -1): right = cross(fwd, Y).
    ${cameraRay({ yaw: 'yaw', pitch: 'pitch', roll: 'roll', focal: '1.05', handed: -1, indent: 4 })}

    // Exact box SDFs, so the step factor can sit near 1.0 — the fbm-displaced
    // journeys in this repo have to undershoot to 0.55-0.72, this one does not.
    // The cone-widening epsilon terminates grazing rays earlier and can only
    // ever end the march sooner, never overshoot it.
    //
    // Under water the ray ends at the surface: what is past it is not straight
    // on (surfaceBelow), so there is nothing out there for these steps to find.
    float above  = uLook.z;                 // 1 = head above water, 0 = under
    bool  camWet = above < 0.5;
    float tW     = waterHit(ro, rd);
    float tFar   = camWet && tW > 0.0 ? min(tW, 70.0) : 70.0;
    bool  hit = false;
    gDist = 0.0;
    ${march({ map: 'mapScene', t0: '0.05', seed: {}, steps: 'MARCH_STEPS', lod: 'lodSteps(float(MARCH_STEPS))', p: 'p', eps: '0.0025 * (1.0 + t * 0.012)', hit: 'hit = true;', step: 'd * 0.95', tMax: 'tFar', indent: 4 })}

    // Humid haze above, and the real thing below: wavelength-dependent
    // absorption. Red dies first, which is most of why underwater reads as
    // underwater at all.
    vec3 hazeCol = vec3(0.070, 0.088, 0.095);
    vec3 deepCol = vec3(0.030, 0.085, 0.105);
    vec3 murk    = vec3(0.34, 0.15, 0.11);

    vec3  col = hazeCol;
    float tEnd = min(t, tFar);

    if (hit) {
      vec3 p = ro + rd * t;
      vec3 n = calcNormal(p, t);
      gDist = t;
      col = shadeFace(p, n, rd) * calcAO(p, n);
    }

    bool  crosses = tW > 0.0 && (!hit || tW < t);

    float wet0 = 0.0;   // the stretch of the ray that is in the water
    float wet1 = tEnd;
    if (!camWet) {
      wet0 = crosses ? tW : tEnd;
      // --- above the surface ---
      col = mix(hazeCol, col, exp(-tEnd * 0.030));

      if (crosses) {
        vec3 wp = ro + rd * tW;
        vec3 wn = waterNormal(wp.xz, iTime);

        // Everything beyond the surface is seen through the water, and water
        // is not grey: Beer-Lambert per channel, red dying over a metre or two
        // and blue carrying, with a floor on the absorption so that even the
        // ankle-deep shallow end reads as chlorinated rather than as glass.
        // The ripple bends the floor's light about too, brighter where the
        // surface is lensing it down and darker in the troughs.
        float wpath = hit ? max(t - tW, 0.0) : 40.0;
        vec3  wtr   = exp(-(wpath + 0.18) * vec3(0.62, 0.17, 0.12));
        vec3 under  = hit ? col : deepCol;
        under *= 1.0 + (wn.x * 0.9 - wn.z * 0.7) * 6.0 * exp(-wpath * 0.6);
        under  = under * wtr + vec3(0.020, 0.085, 0.100) * (1.0 - wtr);
        under += vec3(0.35, 0.62, 0.68) * causticAt(wp) * 0.25;
        under += shoal(rd, max(t - tW, 0.0), 0.55);

        vec3 rr   = reflect(rd, wn);
        vec3 refl = reflectShade(wp, rr, HAZE, 0.035);

        // Schlick: near-mirror at the far end of the pool, glassy underfoot.
        float cosT = clamp(dot(wn, -rd), 0.0, 1.0);
        float fres = 0.02 + 0.98 * pow(1.0 - cosT, 5.0);

        // Scum dulls the reflection where it sits, which is what makes the rest
        // of the surface read as water. It must stay LIGHTER than the water it
        // floats on -- a dark film reads as a hole in the pool, not as a skin on
        // it, and that is exactly how it read at first: a black amoeba lying flat
        // across THE SHALLOW END with a hard edge.
        float film = surfaceFilm(wp.xz, decay());
        fres *= 1.0 - film * 0.55;

        col = mix(under, refl, fres);
        col = mix(col, vec3(0.19, 0.22, 0.17) * (0.55 + causticAt(wp) * 0.55), film * 0.45);

        // Where the water meets anything -- a wall, a column, a rope float --
        // the meniscus climbs it and catches a thin line of light, and a hand's
        // width of shadow and scum collects against it. One map evaluation per
        // water pixel, which is what the contact line is worth.
        float wc = mapScene(wp);
        col *= 0.55 + 0.45 * smoothstep(0.0, 0.22, wc);
        col += vec3(0.30, 0.34, 0.32) * (1.0 - smoothstep(0.0, 0.035, wc)) * exp(-tW * 0.05);
        col = mix(hazeCol, col, exp(-tW * 0.030));
      }
    }
    else {
      // --- submerged ---
      if (crosses) col = surfaceBelow(ro, rd, tW);
      col = mix(deepCol, col, exp(-tEnd * 0.115));
      col *= exp(-tEnd * murk * 0.26);
      col += deepCol * 0.35;                       // in-scattered ambient, not just darkness
      col += lightShafts(ro, rd, tEnd);
      col += motes(rd, tEnd);
      col += shoal(rd, tEnd, 1.0);
    }

    col += wellWater(ro, rd, wet0, wet1);
    col += lampGlow(ro, rd, tEnd) * (camWet ? 0.55 : 1.0);

    // Above and below the surface both: the red is the one thing in here that
    // does not care whether your head is under.
    col += crackShafts(ro, rd, tEnd);

    // stairwell's flicker trick: the cheapest convincing fluorescent buzz. It is
    // the scene's own light, so it stays here; the finishing is the film's.
    float age = clamp(uWave.y * 0.12, 0.0, 0.45);
    // The tick wrapped before it is hashed: sin() of an hour's ticks stops varying.
    col *= 1.0 - age * 0.5 * step(0.96, hash21(vec2(mod(floor(iTime * 14.0), 1009.0), 7.0)));

    // The vignette, the bloom, the Reinhard shoulder, the grade and the grain are
    // the shared film's (look.ts, 𐕣/gl/filmPass), which takes linear light. Where
    // the device has no float targets the scene is 8-bit and encoded.
    if (uEncode > 0.5) col = postEncode(col);

    gl_FragColor = vec4(col, 1.0);
  }
`)

/**
 * The builds, heaviest first: the full one, then the light one, which a phone or
 * a GPU fit only for tier 0 starts at and anything that will not link the full
 * one falls to (`LITE`, foundation.ts: 64 march steps, three occlusion taps, a
 * reflection that is the haze rather than a second march and a second shading,
 * three red-glow taps, and one copy of the map for the normal).
 */
export const NATATORIUM_BUILDS = builds({
  dialect: '300',
  stage:   'fragment',
  chunks:  [
    WJH_EVALS,
    PREMARCH,
    chunk('natatorium/foundation', foundationGlsl),
    chunk('natatorium/route', routeGlsl),
    chunk('natatorium/well', wellGlsl),
    chunk('natatorium/fittings', fittingsGlsl),
    chunk('natatorium/waterSurfaces', waterSurfacesGlsl),
    chunk('natatorium/well light', wellLightGlsl),
    chunk('natatorium/props', propsGlsl),
    chunk('natatorium/dressing', dressingGlsl),
    ATTENDANT_TORN,
    SCENE,
  ],
}, [[], [[ 'LITE' ]]])
