// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '𐕣/journey/definition'
import { staticUrl } from '𐕣/web/assetUrl'
import poster from '../../../assets/posters/skybridges.jpg'
import { skybridgesPreviewFrag } from './preview'


const meta: JourneyMeta = {
  slug:     'skybridges',
  title:    'SKYBRIDGES',
  tagline:  'Sprint for your life as the glass bridge cracks apart at the clouds\' height.',
  tags:     [ 'raymarch', 'glass', 'vertigo' ],
  accent:   '#9fd8ff',
  gradient: [ '#dbe6f2', '#aebfce' ],
  poster:   staticUrl(poster),
  preview:  skybridgesPreviewFrag,
}

export default meta
