// The journey, declared once: its page and the bare harness both run this.

import { staticUrl } from '𑁦/web/assetUrl'
import skybridgesEnv from '../../../assets/textures/skybridges-env.png'
import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { getSkybridgesMarks, getSkybridgesSectionName } from './kinematics'
import { skybridgesFrag, skybridgesLastResort, skybridgesLighter, skybridgesPreviewLite, skybridgesProbe } from './shader'
import { skybridgesFalloff, skybridgesLook } from './look'
import meta from './meta'


const skybridges = defineJourney({
  meta,
  render: raymarch(skybridgesFrag, {
    envMapUrl:  staticUrl(skybridgesEnv),
    lite:       [ ...skybridgesLighter, skybridgesPreviewLite, ...skybridgesLastResort ],
    mobileFrom: 0,
    probe:      skybridgesProbe,
    effects:    [ skybridgesFalloff ],
    look:       skybridgesLook,
  }),
  marksAt:       getSkybridgesMarks,
  sectionNameAt: getSkybridgesSectionName,
})

export default skybridges
