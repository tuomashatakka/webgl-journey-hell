// THE HOLLOW ORCHARD — twelve stages of a fungal descent, one raymarch.
//
// Single-pass via 𐕣/gl/shaderQuad, driven by createHollowOrchardSimulation in
// kinematics.ts. Written as GLSL ES 1.00 and converted to 3.00 by es300: constant
// loop bounds only, no switch, no dynamic array indexing, no bitwise ops.
//
// The shader owns *geometry and light, nothing else*. Pacing, palette, camera
// and the stage crossfade all arrive as uniforms, so — unlike app/journeys/liminal,
// which hand-mirrors its keyframe tables in GLSL — there is no table here to keep
// in sync. Everything below is a function of what the simulation already decided.
//
// Uniforms (packed; see kinematics.ts `uniforms()`):
//   uStage  (stageA, stageB, blend, localZ)
//   uWalk   (loopZ, loop, descent, rot)
//   uCam    (camX, eyeY, fall, stageLen)
//   uLook   (yaw, pitch, roll, bob)
//   uPulse  (breath, spore, wet, glow)
//   uBg / uKey / uTint — CPU-lerped palette
//
// The camera works in *floor-relative* space: the local floor is always y = 0 and
// the eye sits at uCam.y above it. Descent is sold by pitch, speed and palette
// rather than an absolute Y ramp — which is precisely what lets the CPU own the
// timeline without the shader duplicating it.

import { ATTENDANT_TORN } from '𐕣/glsl/attendant'
import { HASH21 } from '𐕣/glsl/hash'
import { foundationGlsl } from './glsl/foundation'
import { rootsGlsl } from './glsl/roots'
import { saplingsGlsl } from './glsl/saplings'
import { stagesGlsl } from './glsl/stages'
import { stagesDeepGlsl } from './glsl/stagesDeep'
import { lanternsGlsl } from './glsl/lanterns'
import { riftGlsl } from './glsl/rift'
import { dispatchGlsl } from './glsl/dispatch'
import { chunk } from '𐕣/glsl/chunk'
import { builds, withDefines } from '𐕣/glsl/program'
import type { QuadVariants } from '𐕣/gl/shaderQuad'
import { STAGE_COMPOST, STAGE_NURSERY } from './kinematics'
import { cameraRay } from '𐕣/glsl/camera'
import { march } from '𐕣/glsl/march'
import { WJH_EVALS } from '𐕣/glsl/evals'
import { PREMARCH } from '𐕣/glsl/premarch'


// Shading, camera and the folded-in post chain. Split from COMMON only so the
// preview below can pull in the noise helpers without any of the raymarch.
const SCENE = chunk('hollow-orchard/scene', `
  // Spore motes. Screen-space and additive — cheaper than geometry and it reads
  // better, because real spores are out of focus at every distance.
  vec3 spores(vec2 uv, float t) {
    vec3 acc = vec3(0.0);
    for (int i = 0; i < SPORE_LAYERS; i++) {
      float fi = float(i);
      if (fi > 4.0 + uHeavy * 7.0) break;
      float depth = 0.35 + fi * 0.22;
      vec2  g     = uv * (2.0 + fi * 1.6) + vec2(sin(t * 0.07 + fi) * 0.4, -t * 0.05 / depth);
      vec2  id    = floor(g);
      vec2  f     = fract(g) - 0.5;
      float rnd   = hash21(id + fi * 17.0);
      if (rnd < 0.62) continue;
      vec2  off   = vec2(sin(t * 0.6 + rnd * 30.0), cos(t * 0.5 + rnd * 21.0)) * 0.22;
      float m     = smoothstep(0.16, 0.0, length(f - off));
      acc += uTint * m * (0.5 / depth) * (0.4 + 0.6 * rnd);
    }
    return acc * uPulse.y;
  }

  vec3 shadeSurface(vec3 p, vec3 rd, vec3 n, float t, float mat, float wet, float glow) {
    vec3 keyDir = normalize(vec3(-0.45, 0.72, -0.30));

    // How much of THE ROOT LABYRINTH is on screen. Its root bark (mat 2.4) and
    // its lamp are keyed to this rather than to mat alone, because a crossfade
    // elsewhere (soil 2 into crust 4) sweeps mat through 2.4 as well.
    float lamp = stageOn(4.0);
    // And of FRUITING BODY, which is shaded as the inside of something alive.
    float gut  = stageOn(5.0);
    // MARROW GROVE is bone, and MYCELIAL FALL is lit from inside its filaments.
    float bone = stageOn(3.0);
    float web  = stageOn(10.0);
    // HOST is people grown into a wall of flesh.
    float host = stageOn(8.0);
    // THE BLOOM is the underside of a cap and the gills of a funnel.
    float gills = stageOn(7.0);
    // SPORE CATHEDRAL is gill flesh too: stems, skirts, and the fan vault of
    // gills under every funnel cap.
    float nave  = stageOn(2.0);
    // SEED VAULT is seed cases in a wall of flesh, and what is curled in them.
    float vault = stageOn(11.0);
    // THE HARVEST is fruiting bodies on cords in a torn shaft of earth.
    float harvest = stageOn(9.0);

#ifdef ROOTS
    // Standing water on its floor, and the crumbs of everything that is not.
    float pool = lamp * smoothstep(0.9, 1.0, wet) * step(1.5, mat);
    if (lamp > 0.0) {
      n = rootGrain(p, n, t * mix(1.0, 9.0, pool));
      n = normalize(n + 0.03 * pool * vec3(vnoise3(p * 5.0 + iTime * 0.4) - 0.5, 0.0, vnoise3(p * 5.0 - iTime * 0.3) - 0.5));
    }
#endif

    vec3 base;
    if (mat < 0.5) {                                                    // flesh / fungus
      base = uTint * 0.55 + vec3(0.10, 0.06, 0.05);
      // Gill flesh is a pale ochre, streaked down the plate, shadowed in the
      // trough between two gills (mat 0), dark at the free edge with the
      // spores it sheds (mat 0.4), and darker the deeper down the funnel.
      if (gills + nave > 0.0) {
        float u = mat / 0.4;
        vec3 gc = vec3(0.66, 0.52, 0.34) * (0.82 + 0.3 * vnoise3(p * vec3(2.5, 9.0, 2.5)));
        gc     *= (0.5 + 0.5 * smoothstep(0.0, 0.3, u)) * (0.3 + 0.7 * smoothstep(-13.0, -3.0, p.y));
        gc      = mix(gc, vec3(0.26, 0.15, 0.08), smoothstep(0.8, 1.0, u) * 0.85);
        base    = mix(base, gc, gills + nave);
      }
    }
    else if (mat < 1.5) {                                               // bark / bone, marrow at 1.3
      base = vec3(0.78, 0.74, 0.66);
      if (bone > 0.0) {
        // Grain running with the shaft, pores, a few cracks, and the stain the
        // loam has drawn up the foot of every trunk.
        float grain = vnoise3(p * vec3(15.0, 1.3, 15.0));
        float pore  = smoothstep(0.62, 0.9, vnoise3(p * 27.0));
        float crack = ridge(p * vec3(2.6, 0.5, 2.6) + 3.0);
        crack *= crack; crack *= crack; crack *= crack; crack *= crack;
        float foot  = smoothstep(1.6, 0.0, p.y + 0.9 * vnoise3(p * 1.7));
        vec3  aged  = base * vec3(1.0, 0.96, 0.86) * (0.84 + 0.3 * grain);
        aged       *= 1.0 - 0.3 * pore - 0.6 * crack;
        aged        = mix(aged, vec3(0.32, 0.25, 0.17) * (0.6 + 0.6 * grain), foot * 0.75);
        // The snapped end: spongy, dark red, a paler rind round it.
        vec3 marrow = vec3(0.34, 0.07, 0.05) * (0.45 + 1.1 * vnoise3(p * 34.0));
        aged        = mix(aged, marrow, smoothstep(1.05, 1.25, mat));
        base        = mix(base, aged, bone);
      }
      // Skin gone waxy and grey in the wall, bruised where it is pressed into
      // it, and the wall's own flesh grown back over its edges (mat 1.2).
      if (host > 0.0) {
        vec3 skin = vec3(0.60, 0.53, 0.50) * (0.8 + 0.35 * vnoise3(p * 6.0));
        skin      = mix(skin, vec3(0.42, 0.30, 0.40), smoothstep(0.55, 0.85, vnoise3(p * 2.3 + 5.0)) * 0.6);
        skin      = mix(skin, uTint * 0.55 + vec3(0.10, 0.06, 0.05), smoothstep(1.0, 1.2, mat));
        base      = mix(base, skin, host);
      }
      // A seed coat: leathery, brown going to violet, fibrous down the case,
      // darker in the sutures (mat 1.3) where it will split.
      if (vault > 0.0) {
        float fib  = vnoise3(p * vec3(22.0, 22.0, 2.2));
        vec3  coat = mix(vec3(0.50, 0.36, 0.24), vec3(0.44, 0.31, 0.36), vnoise3(p * 1.3 + 3.0)) * (0.7 + 0.5 * fib);
        coat       = mix(coat, vec3(0.13, 0.08, 0.08), smoothstep(1.1, 1.3, mat) * 0.8);
        base       = mix(base, coat, vault);
      }
#ifdef ROOTS
      // Stones in the earth (mat 1.3), and the cords the pods hang by.
      if (lamp > 0.0)
        base = mix(base, mat > 1.15 ? rootStone(p) : vec3(0.30, 0.21, 0.13), lamp);
#endif
      // The cords and the fibres across the gashes: dun, stringy.
      if (harvest > 0.0)
        base = mix(base, vec3(0.46, 0.38, 0.28) * (0.7 + 0.5 * vnoise3(p * vec3(30.0, 3.0, 30.0))), harvest);
    }
    else if (mat < 2.5) {                                               // soil, and root bark at 2.4
      base = vec3(0.20, 0.15, 0.11);
      // Bone meal trodden into the loam of the grove.
      if (bone > 0.0)
        base = mix(base, vec3(0.62, 0.58, 0.48), smoothstep(0.80, 0.86, vnoise3(p * vec3(11.0, 3.0, 11.0))) * bone * 0.7);
#ifdef ROOTS
      if (lamp > 0.0) {
        vec3 dug = mat < 2.2 ? rootEarth(p) : rootBark(p);
        base     = mix(base, dug * (1.0 - 0.75 * pool), lamp);
      }
#endif
      // The shaft is torn earth and tissue, its grain running down the shaft.
      if (harvest > 0.0)
        base = mix(base, vec3(0.25, 0.17, 0.11) * (0.65 + 0.6 * vnoise3(p * vec3(5.0, 5.0, 0.7))), harvest);
    }
    else if (mat < 3.5) {                                               // wet fruit
      base = uTint * 0.85 + vec3(0.12, 0.02, 0.04);
      // The thing in a seed case is pale and waxy, the blood showing through.
      if (vault > 0.0) {
        vec3 em = vec3(0.78, 0.62, 0.60) * (0.85 + 0.25 * vnoise3(p * 9.0));
        float vn = ridge(p * 5.0 + 2.0);
        vn *= vn; vn *= vn; vn *= vn;
        em   = mix(em, vec3(0.48, 0.16, 0.22), vn * 0.6);
        base = mix(base, em, vault);
      }
      // The harvest's fruit: an ochre peridium going to bruise, warted, and
      // the spore mass of a torn one (mat 3.3) olive-black and speckled.
      if (harvest > 0.0) {
        float wart  = smoothstep(0.58, 0.8, vnoise3(p * 14.0));
        vec3  skin  = mix(vec3(0.74, 0.50, 0.27), vec3(0.50, 0.26, 0.20), vnoise3(p * 2.1 + 9.0)) * (0.85 + 0.2 * vnoise3(p * 5.0));
        skin        = mix(skin, vec3(0.88, 0.78, 0.56), wart * 0.5);
        vec3  gleba = vec3(0.13, 0.11, 0.05) * (0.5 + vnoise3(p * 30.0));
        base        = mix(base, mix(skin, gleba, smoothstep(3.1, 3.3, mat)), harvest);
      }
    }
    else {                                                              // spore crust
      base = vec3(0.62, 0.66, 0.78);
      // A hypha is a wet tube, fibrous along its length and not chalk white.
      if (web > 0.0)
        base = mix(base, vec3(0.34, 0.40, 0.56) * (0.7 + 0.6 * vnoise3(p * vec3(19.0, 19.0, 2.5))), web);
    }

    // The saplings and the soil they stand in, alive in THE NURSERY and dead in
    // TRANSITION.
    float sapling = 0.0;
#ifdef SAPLINGS
    sapling = stageOn(1.0) + stageOn(6.0);
    if (mat < 1.5)      base = mix(base, saplingSkin(p, n, mat), sapling);
    else if (mat < 2.5) base = mix(base, saplingSoil(p), sapling);
#endif

    // Rot mottling, and gills where a cap is facing down.
    float mott = fbm3(p * 2.4);
    base *= mix(1.0, 0.55 + mott * 0.9, 0.35 + 0.5 * uWalk.w);
    if (mat < 0.5) {
      float gill = 0.5 + 0.5 * sin(atan(p.z, p.x) * 36.0);
      base *= mix(1.0, 0.72 + gill * 0.5, clamp(-n.y, 0.0, 1.0) * (1.0 - gills - nave - sapling));
      // Veins under the wall of the gut and of the host, dark and bruised.
      if (gut + host + vault > 0.0) {
        float vein = ridge(p * vec3(0.6, 0.6, 0.3) + 7.0);
        vein *= vein; vein *= vein; vein *= vein; vein *= vein;
        base  = mix(base, base * vec3(0.38, 0.22, 0.46), vein * (gut + host + vault) * 0.85);
      }
    }

    float ndl = clamp(dot(n, keyDir), 0.0, 1.0);
    float ao  = calcAO(p, n);
    // The key is dimmed to leave the lanterns room to be what lights a stage.
    // And further inside the gut, where there is no sky at all.
    // And in the web, where the light is what travels down the filaments.
    vec3  col = base * uKey * (0.08 + 0.55 * ndl) * ao * (1.0 - 0.45 * gut) * (1.0 - 0.5 * web);

    // THE ROOT LABYRINTH is a dug passage with no sky, so the key alone lights
    // only the floor. Light it from what you carry instead, falling off with
    // distance: held out to one side and low, so that whatever stands off the
    // wall is modelled by it. From the eye itself it flattened everything.
#ifdef ROOTS
    if (lamp > 0.0) {
      vec3  held = vec3(0.55, -0.45, 0.1) - rd * t;
      float far  = length(held);
      col += base * uKey * clamp(dot(n, held / far), 0.0, 1.0) * ao * lamp * 4.2 / (1.0 + 0.22 * far * far);
    }
#endif

    // The lanterns of both stages in the crossfade, and the glow of a lantern's
    // own body.
    vec3 ps = vec3(p.x - pathX(p.z), p.y, p.z);
    vec3 ll = lanternLight(ps, n, uStage.x);
    if (uStage.z >= 0.002)
      ll = mix(ll, lanternLight(ps, n, uStage.y), uStage.z);
    col += base * ll * ao * 3.2;
    if (gut > 0.0)
      col += uLantern * lanternGloss(ps, n, rd, 5.0) * wet * ao * gut * 4.0;
#ifdef ROOTS
    // Wet earth and bark take the pods as glints, and the water holds them
    // whole: their halo again, down the mirrored ray, as far as the vault.
    if (lamp > 0.0) {
      col += uLantern * lanternGloss(ps, n, rd, 4.0) * wet * ao * lamp * 0.5;
      if (pool > 0.0) {
        float graze = 1.0 - clamp(dot(n, -rd), 0.0, 1.0);
        float fr    = 0.03 + 0.97 * graze * graze * graze * graze * graze;
        vec3  up    = reflect(rd, n);
        vec3  halo  = lanternHalo(p, up, 7.0, 4.0, 0.05);
        // Squared, a pod stands in it as a shape and not as a tint. The vault
        // over it is its earth, where the mirrored ray would meet it.
        vec3  roof  = p + up * min(2.4 / max(up.y, 0.12), 7.0);
        col += (halo * halo * 0.5 + rootEarth(roof) * uKey * 0.8) * fr * pool;
      }
    }
#endif
    col += uLantern * max(glow - 1.0, 0.0) * 1.15;
    glow = min(glow, 1.0);
    // The packets passing down the hyphae, and the beads, lit from inside.
    if (web > 0.0 && mat > 2.5) {
      float pk = smoothstep(0.3, 1.0, glow);
      col += mix(uLantern, vec3(1.0), 0.35 * pk) * pk * web * (0.55 + 0.45 * clamp(dot(n, -rd), 0.0, 1.0)) * 1.5;
    }

    // Hemisphere ambient — the ground is dead, the air above it glows a little.
    col += base * mix(uBg * 0.5, uKey * 0.18, 0.5 + 0.5 * n.y) * ao;

    // Fake subsurface: how thick is the thing we just hit? Backlit translucency
    // is what makes fungus read as alive instead of as painted plastic. The light
    // build has none: it is a map copy of its own.
#ifndef LITE
    if (uHeavy > 0.5) {
      float thick = max(0.0, -mapScene(p - n * 0.4));
      float back  = pow(clamp(dot(rd, -keyDir) * 0.5 + 0.5, 0.0, 1.0), 3.0);
      col += uTint * exp(-thick * 3.5) * back * (0.35 + 0.55 * wet);
    }
#endif

    // Wet specular + rim.
    vec3  h    = normalize(keyDir - rd);
    float spec = pow(clamp(dot(n, h), 0.0, 1.0), mix(12.0, 64.0, wet));
    col += uKey * spec * wet * 0.6;
    col += uTint * pow(1.0 - clamp(dot(n, -rd), 0.0, 1.0), 3.0) * (0.18 + 0.5 * glow);

    // Mycelial filament tracery, heavy-effects only.
    // Thinned in the gut: over a whole wall of flesh it was a net, not a wall.
    // And gone from the gills, where it marbled every plate like lava.
#ifndef LITE
    if (uHeavy > 0.5)
      col += uTint * pow(ridge(p * 3.2 + vec3(0.0, 0.0, iTime * 0.06)), 6.0) * glow * 0.7 * (1.0 - 0.7 * gut) * (1.0 - gills - nave - sapling);
#endif

    // The breach: scorched lips, red heat in the fissures, and the red light from
    // below catching whatever faces down toward it.
    if (uRift.x > 0.001) {
      vec2  rc   = riftCrack(p);
      float beat = 0.55 + 0.45 * uRift.w;
      col *= 1.0 - 0.7 * rc.y;
      col += RIFT_RED * rc.x * (1.2 + 1.8 * uRift.w) * (0.4 + uRift.x);
      col += RIFT_RED * rc.y * 0.12 * beat * uRift.x;
      col += base * RIFT_RED * clamp(0.4 - 0.6 * n.y, 0.0, 1.0) * 0.4 * uRift.x * beat * ao;
    }

    return col;
  }

  // The attendant (docs/the-attendant.md): in the nave of THE SPORE CATHEDRAL.
  // One of him from the door, and another behind him for every five metres
  // walked, each further out into the trees; and none of them for the last of it.
  vec3 attendant(vec3 col, vec3 ro, vec3 rd, float den, float px, inout float reach) {
    float off = 146.0 - ro.z;
    if (stageOn(2.0) < 0.5 || off < 10.0 || off > 50.0) return col;
    float count = 1.0 + floor((50.0 - off) / 5.0);
    float torn  = smoothstep(14.0, 10.0, off);
    for (int i = 0; i < 8; i++) {
      float k = float(i);
      if (k >= count) break;
      float side = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
      float z    = 146.0 + k * 1.3;
      vec3  at   = vec3(pathX(z) + side * (0.8 + k * 0.55), -0.12, z);
      float far;
      float cover = attendantTorn(ro, rd, at, 1.0, reach, px, torn, floor(iTime * 12.0) + k, far);
      if (cover > 0.5) reach = far;
      col = attendantOver(col, uBg, den * 0.5, far, cover);
    }
    return col;
  }

  void main() {
    vec2 uv = (WJH_PRE_FRAGCOORD(gl_FragCoord.xy) - 0.5 * iResolution.xy) / iResolution.y;

    // Barrel distortion applied to the *ray*, not to a rendered image. Same lens
    // read as a CRT post pass, but there is no second pass here to sample from.
    // Scanlines and the RGB column split come free from #crt-overlay in CSS.
    float r2 = dot(uv, uv);
    uv *= 1.0 + r2 * (0.09 + 0.16 * uWalk.w + 0.22 * uRift.x);

    float fall  = uCam.z;
    float yaw   = uLook.x - uPointer.x * 0.42; // right = cross(fwd, Y) is -x facing +z: negative yaw turns right
    float pitch = uLook.y + uPointer.y * 0.26;

    // The camera rides the bent centreline, so its world x carries pathX. gRo is
    // deliberately the *straight-frame* position instead: lodAt() compares it
    // against points that mapScene has already unbent, and mixing the two frames
    // would fade displacement in and out with the turn rather than with distance.
    gRo     = vec3(uCam.x, uCam.y + uLook.w, uWalk.x);
    vec3 ro = gRo + vec3(pathX(uWalk.x), 0.0, 0.0);

    float roll = uLook.z;

    // Wider the harder you are falling.
    float focal = mix(1.05, 0.52, fall) * mix(1.0, 0.86, uWalk.w);
    // The screen runs the other way here (handed -1): right = cross(fwd, Y).
    ${cameraRay({ yaw: 'yaw', pitch: 'pitch', roll: 'roll', focal: 'focal', handed: -1, indent: 4 })}

    // --- march ---
    float d = 0.0;
    float shear   = uPath.x * uPath.y + uPath.z * uPath.w;
    float farGain = 2.0 / (sqrt(shear * shear + 4.0) + shear);
    bool  hit = false;
    // The ladder: it steps at under half the distance inside the displaced shell, so
    // it keeps more of its budget. Undershoot: fbm displacement breaks the
    // Lipschitz bound, and the route's shear inflates the estimate by up to ~1.6x
    // on top of that (see the note on PATH_A1 in kinematics.ts). 0.48 stays under
    // the reciprocal of both, and past the shell (shellStep) only the shear is
    // left, so the step is its reciprocal. The breach's writhing (riftWarp)
    // inflates it again by its amplitude.
    ${march({ map: 'mapScene', t0: '0.05', seed: { lipschitz: '2.1' }, steps: 'RM_STEPS', lod: 'lodShare(float(RM_STEPS), 0.7)', p: 'p', field: { declared: true }, eps: '0.0015 * t + 0.0012', hit: 'hit = true;', farFirst: true, step: 'shellStep(p, d, farGain) / (1.0 + 0.9 * uRift.y)', tMax: '120.0', indent: 4 })}

    // The floors of THE NURSERY, SPORE CATHEDRAL and TRANSITION run out to the far plane
    // between the stems, and a ray that grazes one past a stem's foot spends its
    // steps there and misses: a black notch cut out of the floor. Close enough,
    // it is the floor.
    if (!hit && t < 120.0 && d < 0.25 && stageOn(1.0) + stageOn(2.0) + stageOn(4.0) + stageOn(6.0) > 0.0) hit = true;

    vec3 col = uBg;
    if (hit) {
      vec3  p    = ro + rd * t;
      float mat  = gMat, wet = gWet, glow = gGlow;   // save before extra map() taps
#ifdef ROOTS
      gBarkHit = gBark;
#endif
      vec3  n    = calcNormal(p, t);
      col        = shadeSurface(p, rd, n, t, mat, wet, glow);
    }

    // Exponential fog into the stage's own colour, thickened by rot and by the
    // crossfade — every stage change arrives inside a wall of spores, which is
    // also what hides the geometry morph underneath it.
    // (Named xfade, not cross -- cross() is a GLSL builtin called above in this scope.)
    float xfade = sin(uStage.z * PI);
    // FRUITING BODY and HOST are closed tubes, and the march runs out of steps
    // down the bore before it runs out of tube: their air is thick enough that
    // the wall is already the dark by then, so the far end closes instead of
    // showing a hole.
    // MYCELIAL FALL has no walls to stop the eye, so its air does: the web
    // thins into the dark instead of standing sharp to the far plane.
    // The rows of THE NURSERY and TRANSITION go on for ever, and the march does
    // not: they are gone into the dark by the time it gives out between them.
    float web   = stageOn(10.0);
    float den   = 0.016 + 0.030 * uWalk.w + 0.05 * xfade + 0.02 * uPulse.z + 0.018 * stageOn(5.0) + 0.034 * stageOn(8.0) + 0.034 * web + 0.016 * (stageOn(1.0) + stageOn(6.0)) + 0.030 * stageOn(4.0);
    col = mix(uBg, col, exp(-t * den));
    float ends = hit ? t : 120.0;
    col = attendant(col, ro, rd, den, 1.0 / (focal * iResolution.y), ends);
    // And past where the march gives out there is more web, too fine to resolve.
    if (web > 0.0 && !hit) {
      float far = ridge(rd * 7.0 + vec3(0.0, 0.0, uWalk.x * 0.02));
      far *= far; far *= far; far *= far;
      col += uTint * far * 0.10 * web;
    }

    // Cheap wavelength split in the haze only — the one chromatic effect a
    // single pass can afford, since it needs no resampling of the scene.
    float haze = 1.0 - exp(-t * den);
    col += vec3(0.030, 0.0, -0.022) * haze * uWalk.w;

    // The lanterns' glow in the spore-laden air, thicker where the spores are.
    // Down THE ROOT LABYRINTH a ray out of steps is still in the passage: carried
    // on to the far plane it gathered every pod behind the bend, a teal hole.
    float T    = hit ? t : mix(120.0, t, stageOn(4.0));
    vec3  halo = lanternHalo(ro, rd, T, uStage.x, den);
    if (uStage.z >= 0.002)
      halo = mix(halo, lanternHalo(ro, rd, T, uStage.y, den), uStage.z);
    col += halo * (0.12 + 0.14 * uPulse.y);

    if (uRift.z > 0.001)
      col += riftShafts(ro, rd, T, den) * 0.85;

    col += spores(uv, iTime) * (0.6 + 0.8 * xfade);
    col += uTint * uPulse.w * 0.10 * (0.5 + 0.5 * sin(uPulse.x * TAU));   // glow pulse

    // --- what the shader hands the film ---
    //
    // The vignette, the bloom, the gamma, the sickness grade, the breathing and the
    // grain are the shared film's (look.ts, 𐕣/gl/filmPass): this shader hands it
    // linear light. Where the device has no float targets the scene is 8-bit and
    // encoded.
    if (uEncode > 0.5) col = postEncode(col);

    gl_FragColor = vec4(col, 1.0);
  }
`)

const CHUNKS = [
  WJH_EVALS,
  PREMARCH,
  chunk('hollow-orchard/foundation', foundationGlsl),
  chunk('hollow-orchard/rift', riftGlsl),
  chunk('hollow-orchard/saplings', saplingsGlsl),
  chunk('hollow-orchard/roots', rootsGlsl),
  chunk('hollow-orchard/stages', stagesGlsl),
  chunk('hollow-orchard/stages-deep', stagesDeepGlsl),
  chunk('hollow-orchard/lanterns', lanternsGlsl),
  chunk('hollow-orchard/dispatch', dispatchGlsl),
  ATTENDANT_TORN,
  SCENE,
]

// Heaviest first: the full build, then the light one a phone or a tier 0 GPU
// starts at. The light build marches 64 steps for 92, takes the normal in a
// loop and two occlusion taps for four, has no subsurface and no filament
// tracery (a map copy and a noise tap), two octaves of noise, five layers of
// spores and eight samples of the breach's shafts.
const FULL = [
  [ 'RM_STEPS', 92 ],
  [ 'AO_TAPS', 4 ],
  [ 'FBM_OCTAVES', 4 ],
  [ 'SPORE_LAYERS', 12 ],
  [ 'SHAFT_SAMPLES', 16 ],
] as const

const LITE = [
  [ 'RM_STEPS', 64 ],
  [ 'AO_TAPS', 2 ],
  [ 'FBM_OCTAVES', 2 ],
  [ 'SPORE_LAYERS', 5 ],
  [ 'SHAFT_SAMPLES', 8 ],
  [ 'LITE' ],
] as const

export const HOLLOW_ORCHARD_BUILDS = builds({ dialect: '300', stage: 'fragment', chunks: CHUNKS }, [ FULL, LITE ])

// One program per pair of stages (`STAGE_A`, `STAGE_B`: glsl/foundation), because
// the march inlines the map at every site and the twelve stages inlined twice
// each time were most of what the program was. The pair is what the frame says
// (`uStage`); the pair after it is handed to the driver while this one plays
// (𐕣/gl/shaderQuad). A stage is followed by the next one, and the last by
// itself, which is where the simulation's own pairs come from.
const pairKey = (a: number, b: number): string => `${a}.${b}`
const pairOf  = (a: number): string => pairKey(a, Math.min(a + 1, STAGE_COMPOST))

export const hollowOrchardVariants: QuadVariants = {
  first: pairOf(STAGE_NURSERY),
  pick (frame) {
    const uStage = frame.custom?.uStage
    if (!Array.isArray(uStage))
      return { now: pairOf(STAGE_NURSERY), ahead: []}
    return {
      now:   pairKey(uStage[0], uStage[1]),
      ahead: [ pairOf(uStage[0] >= STAGE_COMPOST ? STAGE_NURSERY : uStage[0] + 1) ],
    }
  },
  source: (build, key) => {
    const [ a, b ] = key.split('.')
    return withDefines(build, [[ 'STAGE_A', a ], [ 'STAGE_B', b ]])
  },
}
