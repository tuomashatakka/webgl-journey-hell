// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '@wjh/journey/definition'
import { staticUrl } from '@wjh/web/assetUrl'
import poster from '../../../assets/posters/natatorium.jpg'
import { previewGlsl } from './glsl/preview'


const meta: JourneyMeta = {
  slug:     'natatorium',
  title:    'THE NATATORIUM',
  tagline:  'The pool has been filling for a long time, and the route only goes downhill.',
  tags:     [ 'raymarch', 'poolrooms', 'liminal', 'water', 'audio' ],
  accent:   '#67d5e0',
  gradient: [ '#9fd0dc', '#2c5866' ],
  poster:   staticUrl(poster),
  preview:  previewGlsl,
}

export default meta
