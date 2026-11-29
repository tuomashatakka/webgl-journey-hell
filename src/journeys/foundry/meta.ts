// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '@wjh/journey/definition'
import { staticUrl } from '@wjh/web/assetUrl'
import poster from '../../../assets/posters/foundry.jpg'
import { foundryPreviewFrag } from './preview'


const meta: JourneyMeta = {
  slug:     'foundry',
  title:    'THE FOUNDRY',
  tagline:  'Walk the seven halls. The seventh runs back into the first, a little more wrong each time.',
  tags:     [ 'raymarch', 'industrial', 'rigid-body', 'simulated', 'loop' ],
  accent:   '#ff8a3d',
  gradient: [ '#241206', '#0a0708' ],
  poster:   staticUrl(poster),
  preview:  foundryPreviewFrag,
}

export default meta
