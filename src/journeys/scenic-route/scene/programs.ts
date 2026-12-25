import { createProgramSet } from '𐕣/gl/program'
import { cockpitFrag, cockpitVert } from '../shader/cockpit'
import { depthFrag, meshVert, propFrag, propVert, seaFrag, seaVert, sweepVert, terrainFrag } from '../shader/world'
import { towerFrag, towerVert } from '../shader/towers'
import { cutFrag, cutVert } from '../shader/cutting'
import { deckFrag } from '../shader/viaduct'
import { barkFrag, leafDepthFrag, leafFrag, treeVert } from '../shader/trees'
import { fallsFrag, jawFrag, jawVert, mawFrag, railFrag, strandVert, tubeFrag, waterFrag } from '../shader/maw'
import { roadFrag } from '../shader/road'
import { postVert, skyDomeFrag, skyLutFrag, skyVert } from '../shader/sky'

/**
 * Every program the scene draws with, or null (and none of them left behind)
 * if any failed to build. They all go to the driver before any is waited on.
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
    propDepthP:  [ propVert, depthFrag, 'scenic propDepth' ],
    leafP:       [ treeVert, leafFrag, 'scenic leaf' ],
    barkP:       [ treeVert, barkFrag, 'scenic bark' ],
    leafDepthP:  [ treeVert, leafDepthFrag, 'scenic leafDepth' ],
    barkDepthP:  [ treeVert, depthFrag, 'scenic barkDepth' ],
    railP:       [ sweepVert, railFrag, 'scenic rail' ],
    cutP:        [ cutVert, cutFrag, 'scenic cut' ],
    cutDepthP:   [ cutVert, depthFrag, 'scenic cutDepth' ],
    deckP:       [ sweepVert, deckFrag, 'scenic deck' ],
    towerP:      [ towerVert, towerFrag, 'scenic tower' ],
    towerDepthP: [ towerVert, depthFrag, 'scenic towerDepth' ],
  })
}
