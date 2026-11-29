// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '@wjh/journey/definition'
import { staticUrl } from '@wjh/web/assetUrl'
import poster from '../../../assets/posters/loop-line.jpg'
import { loopLinePreviewFrag } from './preview'


const meta: JourneyMeta = {
  slug:     'loop-line',
  title:    'THE LOOP LINE',
  tagline:  'Six stations on a circle line with no terminus. It comes round more broken every time, and the timetable has no last train.',
  tags:     [ 'geometry', 'rasterized', 'transit', 'dreamcore', 'simulated', 'loop' ],
  accent:   '#b39dff',
  gradient: [ '#cfc4ff', '#0d0b14' ],
  poster:   staticUrl(poster),
  preview:  loopLinePreviewFrag,
}

export default meta
