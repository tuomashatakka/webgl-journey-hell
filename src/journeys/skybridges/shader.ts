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

import { chunk } from '𑁦/glsl/chunk'
import { builds, program } from '𑁦/glsl/program'
import type { Define } from '𑁦/glsl/program'
import { atmosphereGlsl } from './glsl/atmosphere'
import { blastGlsl } from './glsl/blast'
import { cameraGlsl } from './glsl/camera'
import { cracksGlsl } from './glsl/cracks'
import { foundationGlsl } from './glsl/foundation'
import { materialsGlsl } from './glsl/materials'
import { structuresGlsl } from './glsl/structures'
import { SKYBRIDGES_BLAST_T, SKYBRIDGES_LOOP_Z, SKYBRIDGES_SPEED } from './kinematics'
import { WJH_EVALS } from '𑁦/glsl/evals'


const TIMELINE = { speed: SKYBRIDGES_SPEED, loopZ: SKYBRIDGES_LOOP_Z, blastT: SKYBRIDGES_BLAST_T }

const COMMON = chunk('skybridges/scene', foundationGlsl(TIMELINE) + blastGlsl + atmosphereGlsl + cracksGlsl + structuresGlsl +
  materialsGlsl + cameraGlsl, [ WJH_EVALS ])

// The index's channel: the same scene, finished by its own main (ES 1.00).
const INDEX_COMMON = chunk('skybridges/scene:index', foundationGlsl(TIMELINE, true) + blastGlsl + atmosphereGlsl + cracksGlsl +
  structuresGlsl + materialsGlsl + cameraGlsl, [ WJH_EVALS ])

// The builds, heaviest first: the route page's (env map bound, see-through
// glass when heavy effects are on), then the lighter ones, of which a phone
// takes the first its compiler will link. Phone compilers unroll every loop
// and inline every call, and an Adreno that runs the index channel happily
// would not link the full build with the detonation in it. Each step down drops
// one thing:
//   lite   48 steps to 130 m, two octaves, no blast crazing;
//   min    the index channel's budgets;
//   glass  no crazing and no burning floors;
//   plain  no pressure-wave wall, glare or afterimage, the cloud as reflections see it.
// Then the index channel itself as one of the journey's own builds (linear
// light for the film; no ending), and past it the same on smaller and smaller
// budgets, which nothing should ever reach: if a phone does, its screen still
// shows the run, and a failure that reaches the end says the trouble is not size.
const INDEX_BUDGET = budget(52, '120.0', '0.85', 2, 8, '20.0')
const SMALL        = [ ...INDEX_BUDGET, [ 'LITE' ]] as Define[]

export const SKYBRIDGES_BUILDS = builds({ dialect: '300', stage: 'fragment', chunks: [ COMMON ]}, [
  budget(88, '170.0', '0.85', 3, 32, '60.0'),
  [ ...budget(48, '130.0', '0.85', 2, 16, '40.0'), [ 'LITE' ]],
  SMALL,
  [ ...SMALL, [ 'PLAIN_GLASS' ]],
  [ ...SMALL, [ 'PLAIN_GLASS' ], [ 'PLAIN_BLAST' ]],
  [ ...INDEX_BUDGET, [ 'NO_BLAST' ]],
  lastResort(28),
  lastResort(12),
])

// The index's channel: fewer steps, coarser noise, no env map, and no ending —
// the channel loops on the run itself. ES 1.00, as the index compiles it, and
// finished by its own main, because the index draws it with no film.
export const skybridgesPreviewFrag = program({
  dialect: '100',
  stage:   'fragment',
  defines: [ ...INDEX_BUDGET, [ 'NO_BLAST' ], [ 'INDEX_FINISH' ]],
  chunks:  [ INDEX_COMMON ],
})

// For ?diag=1 only: the smallest build with whole stages stubbed out, to find
// which one a driver rejects when it will link none of the above and says
// nothing about why. "flat" is a trivial ES 1.00 shader, to show the probe
// works. The stubs are defines.
const probe = (...stubs: string[]) => program({
  dialect: '300',
  stage:   'fragment',
  defines: [ ...lastResort(12), ...stubs.map((s): Define => [ s ]) ],
  chunks:  [ COMMON ],
})

export const skybridgesProbe = [
  [ 'flat', 'precision mediump float;\nvoid main () { gl_FragColor = vec4(1.0); }' ],
  [ 'base', probe() ],
  [ '-sky', probe('STUB_SKY') ],
  [ '-shade', probe('STUB_SHADE') ],
  [ '-map', probe('STUB_MAP') ],
  [ '-shade-sky', probe('STUB_SHADE', 'STUB_SKY') ],
  [ '-all', probe('STUB_SHADE', 'STUB_SKY', 'STUB_MAP') ],
  [ '-view', probe('PROBE_NO_VIEW') ],
  [ '-crack', probe('PROBE_NO_CRACK') ],
  [ '-storm', probe('PROBE_NO_STORM') ],
  [ '-three', probe('PROBE_NO_VIEW', 'PROBE_NO_CRACK', 'PROBE_NO_STORM') ],
] as const

/** The march and fog budgets of one rung of the ladder. */
function budget (steps: number, dist: string, k: string, octaves: number, seethruSteps: number, seethruDist: string): Define[] {
  return [
    [ 'RM_STEPS', steps ],
    [ 'MAX_DIST', dist ],
    [ 'STEP_K', k ],
    [ 'FBM_OCTAVES', octaves ],
    [ 'SEETHRU_STEPS', seethruSteps ],
    [ 'SEETHRU_DIST', seethruDist ],
  ]
}

/** The index budgets cut to the bone, with no ending. */
function lastResort (steps: number): Define[] {
  return [ ...budget(steps, '90.0', '0.9', 1, 1, '1.0'), [ 'NO_BLAST' ]]
}
