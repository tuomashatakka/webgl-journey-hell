// The journey, declared once: its page and the bare harness both run this.

import { staticUrl } from '𑁦/web/assetUrl'
import skybridgesEnv from '../../../assets/textures/skybridges-env.png'
import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { SKYBRIDGES_SPEED, SKYBRIDGES_TIMELINE } from './kinematics'
import { skybridgesFrag, skybridgesLastResort, skybridgesLighter, skybridgesPreviewFrag, skybridgesProbe } from './shader'
import meta from './meta'


const skybridges = defineJourney({
  meta,
  render: raymarch(skybridgesFrag, {
    hdr:        false,
    envMapUrl:  staticUrl(skybridgesEnv),
    lite:       [ ...skybridgesLighter, skybridgesPreviewFrag, ...skybridgesLastResort ],
    mobileFrom: 0,
    probe:      skybridgesProbe,
  }),
  timeline: SKYBRIDGES_TIMELINE,
  clock:    SKYBRIDGES_SPEED,
})

export default skybridges
