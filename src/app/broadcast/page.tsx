// The late broadcast: every journey, one night, in the running order of
// CONFIG.broadcast. `?p=3` starts at the third programme; `?t=` holds an
// instant of the programme on air, as on a journey's own page.

import { Suspense } from 'react'
import { CONFIG } from '𑁦/config/config'
import Broadcast from '✦/components/Broadcast'
import { JourneyPending } from '✦/components/JourneyShell'
import { journeyMeta } from '✦/journeys/catalog'


export default function BroadcastPage () {
  // The broadcast reads the query (useSearchParams), which the prerender cannot;
  // until then the page is the loading bar of the programme it opens on.
  const meta = journeyMeta(CONFIG.broadcast.programmes[0].slug)!
  return <Suspense fallback={ <JourneyPending meta={ meta } /> }>
    <Broadcast />
  </Suspense>
}
