// THE STAIRWELL — six open industrial landscapes on one descending stair.
//
// GLSL ES 3.00, on WebGL2: the scene is shaded from the Δ library — every map
// of every ambientCG set, triplanar, under the act's own photographed sky — and
// the acts are joined in *space*, not in time.
//
// ---------------------------------------------------------------------------
// Seams, not crossfades
// ---------------------------------------------------------------------------
//
// The first version handed one act to the next by mixing their distance fields
// over the closing half of each act and hiding the morph behind a veil of fog.
// A mixed distance field is a blob that is neither place, and the veil meant
// half of every act was spent in soup.
//
// Now every act ends in a wall: a dam, a cliff face, a bulkhead — two hundred
// metres across and fifty high — with the stair running through a portal in
// it. The next act is *there*, beyond the wall, in its own coordinates shifted
// to meet the stair, and you see it framed in the far mouth of the tunnel long
// before you reach it. Everything that differs between two acts is decided by
// which side of the wall a ray ends on:
//
//   * a ray that hits geometry past the seam is shaded with the next act's
//     sun, sky light and air; one that hits before it, with this act's;
//   * a ray that escapes takes the next act's sky only if it crossed the seam
//     plane *below the top of the wall* — through the portal — and this act's
//     otherwise, so the sky above the wall is never split;
//   * the air is integrated in two pieces, this act's up to the seam and the
//     next act's beyond it.
//
// The stair itself is continuous across the seam: rise and run differ per act,
// so the slope is blended through the tunnel and the rail height is its
// integral, in closed form — a smoothstep integrates to u³ − u⁴/2 — which
// makes the landing exact at any z and the camera's height C¹ across the
// switch of coordinate systems. The CPU changes act when the camera passes the
// middle of the tunnel; at that instant the old act's coordinates and the new
// one's describe the same point, so nothing on screen moves.
//
// The Protean Weather Bridge's cloud volume is technically inspired by Nimitz's
// Protean Clouds (Shadertoy 3l23Rh, CC BY-NC-SA 3.0) but does not copy its
// field, constants, camera or palette. Fog is after Inigo Quilez's "Better Fog"
// (sun inscattering and extinction kept separate). Soft shadows are iq's
// penumbra estimate along the shadow ray.

import { ATTENDANT_TORN } from '𐕣/glsl/attendant'
import { chunk } from '𐕣/glsl/chunk'
import { SATURATE } from '𐕣/glsl/color'
import { HASH11, HASH12 } from '𐕣/glsl/hash'
import { LOD } from '𐕣/glsl/lod'
import { POST_ENCODE, POST_LUMA } from '𐕣/glsl/post'
import { builds } from '𐕣/glsl/program'
import { ROT, SD_BOX } from '𐕣/glsl/sdf'
import { EQUIRECT_UV, MATERIAL_GLSL, SAMPLE_TRIPLANAR_GRAD, SHADE_AMBIENT, SHADE_BRDF, SKY_IRRADIANCE, SKY_RADIANCE, SKY_TEXEL } from '𐕣/delta/glsl'
import { STAIRWELL_UNIFORMS } from './uniforms'
import { helpersGlsl, inputsGlsl, stateGlsl } from './glsl/foundation'
import { shapeGlsl } from './glsl/shape'
import { actsGlsl } from './glsl/acts'
import { coolingGlsl } from './glsl/cooling'
import { quarryGlsl } from './glsl/quarry'
import { wallsGlsl } from './glsl/walls'
import { detailGlsl } from './glsl/detail'
import { skyAndMaterialsGlsl } from './glsl/skyAndMaterials'
import { WJH_EVALS } from '𐕣/glsl/evals'
import { PREMARCH } from '𐕣/glsl/premarch'


const STAIRWELL_BASE = {
  dialect:   '300',
  stage:     'fragment',
  precision: 'highp',
  uniforms:  STAIRWELL_UNIFORMS,
  chunks:    [
    WJH_EVALS,
    PREMARCH,
    MATERIAL_GLSL, SAMPLE_TRIPLANAR_GRAD, SHADE_BRDF, SHADE_AMBIENT, EQUIRECT_UV, SKY_TEXEL, SKY_RADIANCE, SKY_IRRADIANCE,
    chunk('stairwell/inputs', inputsGlsl),
    LOD,
    chunk('stairwell/state', stateGlsl),
    SATURATE, HASH11, HASH12, ROT, SD_BOX,
    chunk('stairwell/helpers', helpersGlsl),
    chunk('stairwell/shape', shapeGlsl),
    chunk('stairwell/cooling', coolingGlsl),
    chunk('stairwell/quarry', quarryGlsl),
    chunk('stairwell/walls', wallsGlsl),
    chunk('stairwell/acts', actsGlsl),
    POST_LUMA, POST_ENCODE, ATTENDANT_TORN,
    chunk('stairwell/detail', detailGlsl),
    chunk('stairwell/skyAndMaterials', skyAndMaterialsGlsl),
  ],
} as const

// The builds, heaviest first. The full build is the one the journey has always
// drawn; the light one (phones, and `?tier=0`) takes shorter marches, a shorter
// soft shadow, two AO taps and a shorter cloud deck, and nothing else changes.
// The numbers are defines, so each build is the same source (perf: docs/journeys/stairwell.md).
export const STAIRWELL_BUILDS = builds(STAIRWELL_BASE, [
  [[ 'MAX_STEPS', 120 ], [ 'SHADOW_STEPS', 40 ], [ 'AO_TAPS', 4 ], [ 'CLOUD_STEPS', 56 ]],
  [[ 'MAX_STEPS', 80 ], [ 'SHADOW_STEPS', 16 ], [ 'AO_TAPS', 2 ], [ 'CLOUD_STEPS', 24 ]],
])
