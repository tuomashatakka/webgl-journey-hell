// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '@wjh/journey/definition'
import { staticUrl } from '@wjh/web/assetUrl'
import poster from '../../../assets/posters/skybridges.jpg'
import { skybridgesPreviewFrag } from './shader'

// The skybridges channel is the journey's own shader on a smaller budget, so
// this still loads it; a genuinely small preview is in docs/refactor-plan.md.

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
