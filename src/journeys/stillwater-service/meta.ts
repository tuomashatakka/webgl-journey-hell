// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '@wjh/journey/definition'
import { staticUrl } from '@wjh/web/assetUrl'
import poster from '../../../assets/posters/stillwater-service.jpg'
import { stillwaterPreview } from './preview'


const meta: JourneyMeta = {
  slug:     'stillwater-service',
  title:    'THE STILLWATER SERVICE',
  tagline:  'One water slide through six rooms standing in a sea that fades out in every direction. Each time round the building is less sure of its shape.',
  tags:     [ 'geometry', 'rasterized', 'water slide', 'poolrooms', 'backrooms', 'sea', 'loop' ],
  accent:   '#86d5c3',
  gradient: [ '#9ed9c4', '#142e3b' ],
  poster:   staticUrl(poster),
  preview:  stillwaterPreview,
}

export default meta
