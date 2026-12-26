// THE FOUNDRY — a lift drop into a machine hall that never ends.
//
// Companion piece to THE LIMINAL JOURNEY: the same endlessly repeating
// first-person traversal, but the corridors are machinery and the motion is not
// authored. Every moving thing in this shader is positioned by uniforms produced
// by the rigid-body integrator in physics.ts — the falling cage, six tumbling
// debris bodies loose in it, the walker's gait (head height on a leg spring,
// lateral sway, roll and yaw all read off footfalls), the exact slider-crank
// piston extension, and two pendulums swung by the cage's acceleration and by
// your own footsteps. The shader draws state; it does not invent motion.
//
// Single-pass raymarch on WebGL 2 / GLSL ES 3.00 (renderer.ts binds the Δ
// material arrays). Uniforms beyond the shared set:
//   uWalk    = (cyclicZ, smoothLoop, decay, headRoll)
//   uGait    = (eyeY, swayX, headYaw, headPitch)
//   uRide    = (riding, shutterClosed, gateOpen, phaseSeconds)
//   uCage    = (floorY, velocity, acceleration, mode)
//   uSim     = (shakeX, shakeY, brakeSpark, cableIntact)
//   uMech    = (crankAngle, pistonExtension, cageHookAngle, hallChainAngle)
//   uDebris  = 6 x (cageX, worldY, cageZ, halfExtentScale)
//   uDebrisQ = 6 x orientation quaternion
//   uFold0/1 = fold coordinate of the 8 folding-span cubes
//
// THE LAP. It opens inside the cage, part-way down a 128 m hoist shaft, with the
// cable already gone: free fall, then the emergency shoes on the guide rails,
// then a governed shudder onto the landing and the gate rattling up. From there
// it is a walk through seven 36 m halls (loading bay, piston gallery, long run,
// coolant tier, gearworks, brake run, furnace floor) laid end to end, and
// everything is keyed off mod(z, CYCLE) — so the seventh hall runs straight back
// into the first with no seam, no fade and no teleport. Every boundary, the wrap
// included, is handled by exactly one rule (see secBlend): the last TRANS metres
// funnel the corridor profile into the next hall's proportions, the last
// FEAT_FADE metres erode this hall's machinery away while the next hall's
// already stands beyond the doorway, and a bulkhead portal is bolted across the
// join. The lap ends where it began, back in the cage, and the shutter coming
// down over its open faces is the only thing that is ever cut away from.
//
// NOTHING IS SIMPLY THERE. Every mechanism drives itself into place as it comes
// into view — rams telescope out of the wall, gears rise in their recesses and
// spin up, valve wheels swing out, shoe housings clamp onto the rails, hoist
// beams lower on their hangers, bulkhead shutters roll up, lamps strike. They
// all run on one closed-form damped hinge (deployAt) evaluated against distance
// to the walker, so they overshoot and ring down instead of easing.
//
// TEXTURE AND LIGHT. Every surface is a Δ scan (delta/: brick, shuttered and
// spalled concrete, subway tile, corrugated sheet, weathered steel, hazard
// paint, timber), sampled triplanar and lit through a GGX BRDF by the nearest
// lamps, the way the loop line lights its bays — with each lamp's glow in the
// air in closed form, steam blowing off the pipe flanges, and the halls
// cluttered with crates, drums and hydraulic power packs between the machines.
// On top of the scans every surface is dressed analytically in the shading
// (riveted plate up the shaft, peeling dado paint, kick bands, grime, soot,
// oil, walkway lines, riveted ribs, a slag crust on the melt) and darkened by
// two taps of occlusion along the normal; see docs/journeys/foundry.md.
//
// THE DECAY. Each completed lap leaves the foundry a little less sure of itself:
// the corridor snakes and breathes, the walls close in, lamps fail, the lens
// barrels, whole scanlines tear sideways and the grade rots toward oxblood.
// Same road, one level deeper, worse every time round — and from the second
// lap the cracks bleed red light into the air.

import { ATTENDANT_TORN } from '𐕣/glsl/attendant'
import { chunk } from '𐕣/glsl/chunk'
import { builds } from '𐕣/glsl/program'
import { foundationGlsl } from './glsl/foundation'
import { decayGlsl } from './glsl/decay'
import { bayLightGlsl, bayOpeningsGlsl } from './glsl/bays'
import { hallsGlsl } from './glsl/halls'
import { shaftGlsl } from './glsl/shaft'
import { oblivionGlsl } from './glsl/oblivion'
import { propsGlsl } from './glsl/props'
import { MATERIAL_GLSL, SAMPLE_TRIPLANAR_GRAD, SHADE_AMBIENT, SHADE_BRDF } from '𐕣/delta/glsl'
import { shadingGlsl } from './glsl/shading'
import { cameraGlsl } from './glsl/camera'
import { WJH_EVALS } from '𐕣/glsl/evals'
import { PREMARCH } from '𐕣/glsl/premarch'


const COMMON = [
  WJH_EVALS,
  PREMARCH,
  chunk('foundry/foundation', foundationGlsl),
  MATERIAL_GLSL,
  SAMPLE_TRIPLANAR_GRAD,
  SHADE_BRDF,
  SHADE_AMBIENT,
  chunk('foundry/decay', decayGlsl),
  chunk('foundry/bay-openings', bayOpeningsGlsl),
  chunk('foundry/halls', hallsGlsl),
  chunk('foundry/shaft', shaftGlsl),
  chunk('foundry/props', propsGlsl),
  chunk('foundry/oblivion', oblivionGlsl),
  chunk('foundry/shading', shadingGlsl),
  ATTENDANT_TORN,
  chunk('foundry/camera', cameraGlsl),
]

// Heaviest first: the full build, then the light one a phone or a tier 0 GPU
// starts at (journey.ts). The light build marches 72 steps, gathers no steam,
// leaks or fume, takes the normal in a loop and one tap of occlusion, three
// fetches of the Δ material for nine, two spark layers (five with heavy) and
// three octaves of noise.
const FULL = [
  [ 'RM_STEPS', 96 ],
  [ 'MAX_DIST', '90.0' ],
  [ 'STEP_K', '0.72' ],
  [ 'FBM_OCTAVES', 4 ],
  [ 'SPARK_LAYERS', 14 ],
  [ 'SPARK_LAYERS_LIGHT', 5 ],
] as const

const LITE = [
  [ 'RM_STEPS', 72 ],
  [ 'MAX_DIST', '90.0' ],
  [ 'STEP_K', '0.72' ],
  [ 'FBM_OCTAVES', 3 ],
  [ 'SPARK_LAYERS', 5 ],
  [ 'SPARK_LAYERS_LIGHT', 2 ],
  [ 'LITE' ],
] as const

export const FOUNDRY_BUILDS = builds({ dialect: '300', stage: 'fragment', chunks: COMMON }, [ FULL, LITE ])

// perf: expensive. 96 raymarch steps x (hall + deployed machinery + props +
// portal + shaft + cage + 6 quaternion-rotated debris boxes + 8 folding cubes),
// the steam and the leaks gathered along the way, then nine texture reads for
// the triplanar Δ material at the hit. The bounding-sphere rejects, the ceiling
// test that skips the whole corridor while you are up the shaft, and the
// shaft/span distance gates keep the common case near the cost of the corridor
// alone. One draw call, three texture arrays, no render targets.
