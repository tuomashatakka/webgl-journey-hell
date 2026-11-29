// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '@wjh/journey/definition'
import { staticUrl } from '@wjh/web/assetUrl'
import poster from '../../../assets/posters/liminal.jpg'
import { liminalPreviewFrag } from './preview'


const meta: JourneyMeta = {
  slug:     'liminal',
  title:    'THE LIMINAL JOURNEY',
  tagline:  'A descent through the abyss — watch 3 iterations and you will see.',
  tags:     [ 'raymarch', 'horror', 'CRT', 'audio' ],
  accent:   '#00ffaa',
  gradient: [ '#04110d', '#0a0410' ],
  poster:   staticUrl(poster),
  preview:  liminalPreviewFrag,
}

export default meta
