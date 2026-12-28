import { normalLoop, normalTetra, occlusion } from '𐕣/glsl/march'


// The stage functions in the order of their ids. A program is built for one
// pair of stages (STAGE_A, STAGE_B: `foundation`), so the march carries the two
// bodies it is crossfading and not the twelve it might: this is the selection.
const STAGE_SDF = [
  'sdNursery', 'sdSporeCathedral', 'sdMarrowGrove', 'sdRootLabyrinth', 'sdFruitingBody', 'sdTransition',
  'sdBloom', 'sdHost', 'sdHarvest', 'sdMycelialFall', 'sdSeedVault', 'sdCompost',
]

export const dispatchGlsl = `  // --- dispatch ------------------------------------------------------------
${select('A')}
${select('B')}

${withLanterns('A')}

${withLanterns('B')}

  // Crossfading two SDFs is a *morph*, not a union — which for fungus is the
  // correct artifact rather than a bug. Where it does misbehave it is buried
  // under the spore surge that peaks at exactly the same moment (see main).
  // The cleared aisle, as a capsule swept along the walked line: a vertical
  // stadium in (x, y), infinite in z, wobbling so it reads as eaten rather than
  // bored. Everything inside it is removed from the scene, which is the only
  // reason the camera can be promised a clear run — twelve stages all grow
  // something at the centre of their repeated cell, and that centre is the line
  // the camera walks.
  float aisleSD(vec3 p) {
    float r = uAisle.y + 0.20 * sin(p.z * 0.23) + 0.12 * sin(p.z * 0.61 + 1.1);
    // THE ROOT LABYRINTH is dug on this line already. What clears the camera
    // there is narrower and stops short of the floor: whole, it cut the roots
    // of the vault into stubs and dug a smooth trench down the passage.
#ifdef ROOTS
    float dug = stageOn(4.0);
    r *= 1.0 - 0.4 * dug;
#endif
    vec2  q = vec2(p.x - trackX(p.z), p.y - uAisle.z);
    q.y     = max(0.0, abs(q.y) - uAisle.w);
#ifdef ROOTS
    return smax(length(q) - r, mix(-4.0, 0.45, dug) - p.y, 0.1);
#else
    return length(q) - r;
#endif
  }

  float mapScene(vec3 p) {
    EVAL_TICK
    // Bend first: every SDF below sees the straight world it was authored in.
    p.x -= pathX(p.z);

    // The breach writhes the world, but not the aisle carved through it.
    vec3 pa = p;
    if (uRift.y > 0.001) p = riftWarp(p);

    float dA = stageWithLanternsA(p);
    float d  = dA;

    if (uStage.z >= 0.002) {                  // uniform branch: coherent across the frame
      float mA = gMat, wA = gWet, gA = gGlow;
      float dB = stageWithLanternsB(p);
      gMat  = mix(mA, gMat,  uStage.z);
      gWet  = mix(wA, gWet,  uStage.z);
      gGlow = mix(gA, gGlow, uStage.z);
      d     = mix(dA, dB, uStage.z);
    }

    // Then carve. smax rather than max so the aisle blends into what it cut
    // instead of leaving a machined lip along its whole length.
    return smax(d, -aisleSD(pa), 0.35);
  }

  // How far the march may step from a point where the field says d. Inside the
  // shell (the eye's 30 units) the field is displaced, fbm breaks its Lipschitz
  // bound, and so it steps at 0.48 of it. A step whose whole ball lies outside
  // the shell crosses only the route's shear, which inflates the field by at most
  // (sqrt(s^2 + 4) + s) / 2 for the steepest slope s the route has: farGain is
  // the reciprocal, from uPath, and is the step's share of d out there.
  // THE NURSERY keeps every slope of its field under 1.1 (its ceiling divided by
  // its own), so inside the shell too the shear is nearly all there is. THE ROOT
  // LABYRINTH divides its roots by theirs and displaces only the earth.
  float stepShare(float farGain) {
#if STAGE_HAS(1)
    return mix(0.48, 0.9 * farGain, stageOn(1.0));
#elif defined(ROOTS)
    return mix(0.48, 0.62, stageOn(4.0));
#else
    return 0.48;
#endif
  }
  float shellStep(vec3 p, float d, float farGain) {
    float far = d * farGain;
    vec3  o   = vec3(p.x - pathX(p.z), p.y, p.z) - gRo;
    return length(o) - far > SHELL_FAR + WARP_SLACK ? far : d * stepShare(farGain);
  }

  // The light build takes the normal in a loop: one inlined map where four would be.
#ifdef LITE
  ${normalLoop({ name: 'calcNormal', map: 'mapScene', eps: '(0.0009 + 0.0012 * t)' })}
#else
  ${normalTetra({ map: 'mapScene', eps: '(0.0009 + 0.0012 * t)' })}
#endif

  ${occlusion({ map: 'mapScene', taps: 'AO_TAPS', first: '0.02', spacing: '0.14', falloff: '0.72', gain: '1.6' })}
`

/** `#define STAGE_SD_<side> <the function of that stage>`, by the preprocessor. */
function select (side: 'A' | 'B'): string {
  return `${STAGE_SDF.map((name, i) => `#${i ? 'elif' : 'if'} STAGE_${side} == ${i + 1}\n#define STAGE_SD_${side} ${name}`).join('\n')}\n#endif`
}

/**
 * A stage with its lanterns grown into it. A lantern's emitting body carries
 * gGlow above 1 (1 + its power), which shading reads as emission. The lanterns
 * keep the stage's id as the uniform it is: with the id a constant the compiler
 * folds the cell arithmetic differently and a few pixels move by one level.
 */
function withLanterns (side: 'A' | 'B'): string {
  return `  float stageWithLanterns${side}(vec3 p) {
    float d = STAGE_SD_${side}(p);
    vec2  l = sdLantern(p, uStage.${side === 'A' ? 'x' : 'y'});
    if (l.x < d) {
      if (l.y > 0.5) { gMat = 0.0; gWet = 0.8; gGlow = 1.0 + gLanternPower; }
      else           { gMat = 1.0; gWet = 0.2; gGlow = 0.0; }
    }
    return smin(d, l.x, 0.05);
  }`
}
