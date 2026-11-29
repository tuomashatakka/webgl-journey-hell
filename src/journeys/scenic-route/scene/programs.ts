import { createProgramSet } from '@wjh/gl/program'
import { blurFrag, brightFrag, compositeFrag } from '../shader/post'
import { cockpitFrag, cockpitVert } from '../shader/cockpit'
import { depthFrag, meshVert, propDepthFrag, propFrag, propVert, seaFrag, seaVert, sweepVert, terrainFrag } from '../shader/world'
import { towerFrag, towerVert } from '../shader/towers'
import { cutFrag, cutVert } from '../shader/cutting'
import { fallsFrag, jawFrag, jawVert, mawFrag, railFrag, roadFrag, strandVert, tubeFrag, waterFrag } from '../shader/maw'
import { postVert, skyDomeFrag, skyLutFrag, skyVert } from '../shader/sky'

/**
 * Every program the scene draws with, or null (and none of them left behind)
 * if any failed to build. All 25 go to the driver before any is waited on.
 */
export function createPrograms (gl: WebGL2RenderingContext) {
  return createProgramSet(gl, {
    skyLutP:     [ postVert, skyLutFrag, 'scenic skyLut' ],
    skyDomeP:    [ skyVert, skyDomeFrag, 'scenic skyDome' ],
    roadP:       [ sweepVert, roadFrag, 'scenic road' ],
    roadDepthP:  [ sweepVert, depthFrag, 'scenic roadDepth' ],
    terrainP:    [ meshVert, terrainFrag, 'scenic terrain' ],
    meshDepthP:  [ meshVert, depthFrag, 'scenic meshDepth' ],
    seaP:        [ seaVert, seaFrag, 'scenic sea' ],
    mawP:        [ sweepVert, mawFrag, 'scenic maw' ],
    jawP:        [ jawVert, jawFrag, 'scenic jaw' ],
    jawDepthP:   [ jawVert, depthFrag, 'scenic jawDepth' ],
    strandP:     [ strandVert, jawFrag, 'scenic strand' ],
    fallsP:      [ meshVert, fallsFrag, 'scenic falls' ],
    tubeP:       [ sweepVert, tubeFrag, 'scenic tube' ],
    waterP:      [ sweepVert, waterFrag, 'scenic water' ],
    cockpitP:    [ cockpitVert, cockpitFrag, 'scenic cockpit' ],
    propP:       [ propVert, propFrag, 'scenic prop' ],
    propDepthP:  [ propVert, propDepthFrag, 'scenic propDepth' ],
    railP:       [ sweepVert, railFrag, 'scenic rail' ],
    cutP:        [ cutVert, cutFrag, 'scenic cut' ],
    cutDepthP:   [ cutVert, depthFrag, 'scenic cutDepth' ],
    towerP:      [ towerVert, towerFrag, 'scenic tower' ],
    towerDepthP: [ towerVert, depthFrag, 'scenic towerDepth' ],
    brightP:     [ postVert, brightFrag, 'scenic bright' ],
    blurP:       [ postVert, blurFrag, 'scenic blur' ],
    compP:       [ postVert, compositeFrag, 'scenic comp' ],
  })
}
