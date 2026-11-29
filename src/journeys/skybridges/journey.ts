// The journey, declared once: its page and the bare harness both run this.

import { staticUrl } from '@wjh/web/assetUrl'
import skybridgesEnv from '../../../assets/textures/skybridges-env.png'
import { defineJourney, shaderRenderer } from '@wjh/journey/definition'
import { getSkybridgesMarks, getSkybridgesSectionName } from './kinematics'
import { skybridgesFrag, skybridgesLastResort, skybridgesLighter, skybridgesPreviewFrag, skybridgesProbe } from './shader'
import meta from './meta'


const skybridges = defineJourney({
  meta,
  renderer: shaderRenderer(skybridgesFrag, {
    envMapUrl:  staticUrl(skybridgesEnv),
    lite:       [ ...skybridgesLighter, skybridgesPreviewFrag, ...skybridgesLastResort ],
    mobileFrom: 0,
    probe:      skybridgesProbe,
  }),
  marksAt:       getSkybridgesMarks,
  sectionNameAt: getSkybridgesSectionName,
})

export default skybridges
