// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '@wjh/journey/definition'
import { staticUrl } from '@wjh/web/assetUrl'
import poster from '../../../assets/posters/hollow-orchard.jpg'
import { hollowOrchardPreviewFrag } from './preview'


const meta: JourneyMeta = {
  slug:     'hollow-orchard',
  title:    'THE HOLLOW ORCHARD',
  tagline:  'Something was planted down here. It finished growing, and it has been waiting for a body.',
  tags:     [ 'raymarch', 'body-horror', 'organic', 'audio', 'loop' ],
  accent:   '#d8a13a',
  gradient: [ '#2a1c07', '#150a1b' ],
  poster:   staticUrl(poster),
  preview:  hollowOrchardPreviewFrag,
}

export default meta
