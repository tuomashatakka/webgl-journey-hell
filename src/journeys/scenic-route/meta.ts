// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '@wjh/journey/definition'
import { staticUrl } from '@wjh/web/assetUrl'
import poster from '../../../assets/posters/scenic-route.jpg'
import { scenicRoutePreviewFrag } from './preview'


const meta: JourneyMeta = {
  slug:     'scenic-route',
  title:    'THE SCENIC ROUTE',
  tagline:  'Seven miles of the prettiest road in the county. It goes off the cliff at the end, and something down there has its mouth open.',
  tags:     [ 'geometry', 'rasterized', 'driving', 'coaster', 'sea', 'body-horror', 'simulated', 'loop' ],
  accent:   '#ffb054',
  gradient: [ '#f2c27a', '#061a26' ],
  poster:   staticUrl(poster),
  preview:  scenicRoutePreviewFrag,
}

export default meta
