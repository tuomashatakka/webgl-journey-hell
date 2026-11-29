// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '@wjh/journey/definition'
import { staticUrl } from '@wjh/web/assetUrl'
import poster from '../../../assets/posters/stairwell.jpg'
import { stairwellPreviewFrag } from './preview'


const meta: JourneyMeta = {
  slug:     'stairwell',
  title:    'THE STAIRWELL',
  tagline:  'Six industrial horizons rupture further every time the stairs return.',
  tags:     [ 'raymarch', 'industrial', 'volumetric', 'loop', 'audio' ],
  accent:   '#9ed9ff',
  gradient: [ '#142835', '#190a28' ],
  poster:   staticUrl(poster),
  preview:  stairwellPreviewFrag,
}

export default meta
