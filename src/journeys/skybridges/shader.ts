// SKYBRIDGES — a first-person sprint across glass skybridges between glass
// supertalls, a cloud sea a hundred metres down; the deck breaks under every
// step, the towers crack as the run passes, and at the end of the second lap
// the city goes. Nine sections, each its own place. See
// docs/journeys/skybridges.md for the full design.
//
// Single-pass raymarch via 𑁦/gl/shaderQuad. The builds are GLSL ES 3.00 (es300,
// 𑁦/glsl/dialect, applied to each assembled source) except the index's preview,
// which stays ES 1.00 because the index compiles it as it is. Every build writes
// linear light; the film's look (look.ts) is the tone curve, the gamma and the
// vignette. Uniforms: iResolution, iTime, uPointer, uHeavy (the view carries on
// through glass), uEnv (equirect env), uEnvLoaded, uEncode.

import { es300 } from '𑁦/glsl/dialect'
import { atmosphereGlsl } from './glsl/atmosphere'
import { blastGlsl } from './glsl/blast'
import { cameraGlsl } from './glsl/camera'
import { cracksGlsl } from './glsl/cracks'
import { foundationGlsl } from './glsl/foundation'
import { materialsGlsl } from './glsl/materials'
import { structuresGlsl } from './glsl/structures'
import { SKYBRIDGES_BLAST_T, SKYBRIDGES_LOOP_Z, SKYBRIDGES_SPEED } from './kinematics'


const TIMELINE = { speed: SKYBRIDGES_SPEED, loopZ: SKYBRIDGES_LOOP_Z, blastT: SKYBRIDGES_BLAST_T }

const COMMON = foundationGlsl(TIMELINE) + blastGlsl + atmosphereGlsl + cracksGlsl + structuresGlsl + materialsGlsl + cameraGlsl

// The index's channel: the same scene, finished by its own main (ES 1.00).
const INDEX_COMMON = foundationGlsl(TIMELINE, true) + blastGlsl + atmosphereGlsl + cracksGlsl + structuresGlsl +
  materialsGlsl + cameraGlsl

// The route page: env map bound, see-through glass when heavy effects are on.
export const skybridgesFrag = es300(`
#define RM_STEPS 88
#define MAX_DIST 170.0
#define STEP_K 0.85
#define FBM_OCTAVES 3
#define SEETHRU_STEPS 32
#define SEETHRU_DIST 60.0
${COMMON}`)

// The lighter builds, heaviest first: a phone takes the first its compiler
// will link. Phone compilers unroll every loop and inline every call, and an
// Adreno that runs the index channel happily would not link the full build
// with the detonation in it. Each step down drops one thing:
//   lite   48 steps to 130 m, two octaves, no blast crazing;
//   min    the index channel's budgets;
//   glass  no crazing and no burning floors;
//   plain  no pressure-wave wall, glare or afterimage, the cloud as reflections see it.
// The last resort after these is the index channel itself, with no ending.
const SMALL = `
#define RM_STEPS 52
#define MAX_DIST 120.0
#define STEP_K 0.85
#define FBM_OCTAVES 2
#define SEETHRU_STEPS 8
#define SEETHRU_DIST 20.0
#define LITE`

const skybridgesLiteFrag = es300(`
#define RM_STEPS 48
#define MAX_DIST 130.0
#define STEP_K 0.85
#define FBM_OCTAVES 2
#define SEETHRU_STEPS 16
#define SEETHRU_DIST 40.0
#define LITE
${COMMON}`)

export const skybridgesLighter = [
  skybridgesLiteFrag,
  es300(`${SMALL}\n${COMMON}`),
  es300(`${SMALL}\n#define PLAIN_GLASS\n${COMMON}`),
  es300(`${SMALL}\n#define PLAIN_GLASS\n#define PLAIN_BLAST\n${COMMON}`),
] as const

// The index's channel: fewer steps, coarser noise, no env map, and no ending —
// the channel loops on the run itself. ES 1.00, as the index compiles it, and
// finished by its own main, because the index draws it with no film.
const PREVIEW_DEFINES = `
#define RM_STEPS 52
#define MAX_DIST 120.0
#define STEP_K 0.85
#define FBM_OCTAVES 2
#define SEETHRU_STEPS 8
#define SEETHRU_DIST 20.0
#define NO_BLAST`

export const skybridgesPreviewFrag = `${PREVIEW_DEFINES}
#define INDEX_FINISH
${INDEX_COMMON}`

// The same channel as one of the journey's own builds: linear light for the
// film, ES 3.00. Phones reach it only after the lighter builds fail to link.
export const skybridgesPreviewLite = es300(`${PREVIEW_DEFINES}
${COMMON}`)

// Past the index channel: the same, on smaller and smaller budgets. Nothing
// should ever get here; if a phone does, its screen still shows the run, and a
// failure that reaches the end of these says the trouble is not size.
const lastResort = (steps: number, octaves: number) => es300(`
#define RM_STEPS ${steps}
#define MAX_DIST 90.0
#define STEP_K 0.9
#define FBM_OCTAVES ${octaves}
#define SEETHRU_STEPS 1
#define SEETHRU_DIST 1.0
#define NO_BLAST
${COMMON}`)

export const skybridgesLastResort = [ lastResort(28, 1), lastResort(12, 1) ] as const

// For ?diag=1 only: the smallest build with whole stages stubbed out, to find
// which one a driver rejects when it will link none of the above and says
// nothing about why. "flat" is a trivial ES 1.00 shader, to show the probe
// works. The stubs are defines, so they are spliced in ahead of the body.
const probe = (stubs: string) => `${lastResort(12, 1)}`.replace('#define NO_BLAST', `#define NO_BLAST${stubs}`)

export const skybridgesProbe = [
  [ 'flat', 'precision mediump float;\nvoid main () { gl_FragColor = vec4(1.0); }' ],
  [ 'base', probe('') ],
  [ '-sky', probe('\n#define STUB_SKY') ],
  [ '-shade', probe('\n#define STUB_SHADE') ],
  [ '-map', probe('\n#define STUB_MAP') ],
  [ '-shade-sky', probe('\n#define STUB_SHADE\n#define STUB_SKY') ],
  [ '-all', probe('\n#define STUB_SHADE\n#define STUB_SKY\n#define STUB_MAP') ],
  [ '-view', probe('\n#define PROBE_NO_VIEW') ],
  [ '-crack', probe('\n#define PROBE_NO_CRACK') ],
  [ '-storm', probe('\n#define PROBE_NO_STORM') ],
  [ '-three', probe('\n#define PROBE_NO_VIEW\n#define PROBE_NO_CRACK\n#define PROBE_NO_STORM') ],
] as const
