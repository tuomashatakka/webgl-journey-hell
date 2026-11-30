// The journey, declared once: its page and the bare harness both run this.

import { staticUrl } from '𑁦/web/assetUrl'
import skybridgesEnv from '../../../assets/textures/skybridges-env.png'
import { defineJourney } from '𑁦/journey/definition'
import { raymarch } from '𑁦/journey/render'
import { SKYBRIDGES_SPEED, SKYBRIDGES_TIMELINE } from './kinematics'
import { SKYBRIDGES_BUILDS, skybridgesProbe } from './shader'
import { skybridgesEnding } from './ending'
import { skybridgesLook } from './look'
import meta from './meta'


const skybridges = defineJourney({
  meta,
  render: raymarch(SKYBRIDGES_BUILDS[0], {
    envMapUrl:  staticUrl(skybridgesEnv),
    lite:       SKYBRIDGES_BUILDS.slice(1),
    mobileFrom: 0,
    probe:      skybridgesProbe,
    effects:    [ skybridgesEnding ],
    look:       skybridgesLook,
  }),
  timeline: SKYBRIDGES_TIMELINE,
  clock:    SKYBRIDGES_SPEED,
})

export default skybridges
