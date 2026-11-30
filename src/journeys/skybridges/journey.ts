// The journey, declared once: its page and the bare harness both run this.

import { staticUrl } from '𑁦/web/assetUrl'
import skybridgesEnv from '../../../assets/textures/skybridges-env.png'
import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { SKYBRIDGES_SPEED, SKYBRIDGES_TIMELINE } from './kinematics'
import { skybridgesFrag, skybridgesLastResort, skybridgesLighter, skybridgesPreviewLite, skybridgesProbe } from './shader'
import { skybridgesEnding } from './ending'
import { skybridgesLook } from './look'
import meta from './meta'


const skybridges = defineJourney({
  meta,
  render: raymarch(skybridgesFrag, {
    envMapUrl:  staticUrl(skybridgesEnv),
    lite:       [ ...skybridgesLighter, skybridgesPreviewLite, ...skybridgesLastResort ],
    mobileFrom: 0,
    probe:      skybridgesProbe,
    effects:    [ skybridgesEnding ],
    look:       skybridgesLook,
  }),
  timeline: SKYBRIDGES_TIMELINE,
  clock:    SKYBRIDGES_SPEED,
})

export default skybridges
