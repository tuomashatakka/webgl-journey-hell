// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '@wjh/journey/definition'
import { staticUrl } from '@wjh/web/assetUrl'
import poster from '../../../assets/posters/switchback.jpg'
import { switchbackPreviewFrag } from './preview'


const meta: JourneyMeta = {
  slug:     'switchback',
  title:    'THE SWITCHBACK',
  tagline:  'The cart is a gravity machine and the brakes are only at the platform. Six rooms, and it comes back round.',
  tags:     [ 'raymarch', 'dreamcore', 'mine cart', 'coaster', 'simulated', 'loop' ],
  accent:   '#ff9ec4',
  gradient: [ '#f3b9c8', '#221226' ],
  poster:   staticUrl(poster),
  preview:  switchbackPreviewFrag,
}

export default meta
