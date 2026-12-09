// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '𑁦/journey/definition'
import { staticUrl } from '𑁦/web/assetUrl'
import poster from '../../../assets/posters/veilbreak.jpg'
import { veilbreakPreview } from './preview'


const meta: JourneyMeta = {
  slug:     'veilbreak',
  title:    'THE VEILBREAK',
  tagline:  'A scaffold from wjh new: replace this line.',
  tags:     [ 'raymarch' ],
  accent:   '#9fd8ff',
  gradient: [ '#000000', '#111111' ],
  poster:   staticUrl(poster),
  preview:  veilbreakPreview,
}

export default meta
