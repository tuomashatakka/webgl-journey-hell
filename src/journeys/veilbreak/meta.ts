// What the index and the title card know about this journey: light, so the
// index can list every journey without loading any of them.

import type { JourneyMeta } from '𐕣/journey/definition'
import { staticUrl } from '𐕣/web/assetUrl'
import poster from '../../../assets/posters/veilbreak.jpg'
import { veilbreakPreview } from './preview'


const meta: JourneyMeta = {
  slug:     'veilbreak',
  title:    'THE VEILBREAK',
  tagline:  'The sky over the city tore, and what came through is still growing. Three times down the same road while it all turns to black water, and the thing on the horizon has been walking too.',
  tags:     [ 'raymarch', 'horror', 'body-horror', 'city', 'volumetric', 'simulated', 'audio', 'loop' ],
  accent:   '#ff4458',
  gradient: [ '#2b0912', '#07060d' ],
  poster:   staticUrl(poster),
  preview:  veilbreakPreview,
}

export default meta

// perf: what the index loads of this journey: this object, the poster's URL and
// the preview's source (12 KB). The journey's own shader is not imported here.
