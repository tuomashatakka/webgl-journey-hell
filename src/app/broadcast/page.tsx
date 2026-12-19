// The late broadcast: every journey, one night, in the running order of
// CONFIG.broadcast. `?p=3` starts at the third programme; `?t=` holds an
// instant of the programme on air, as on a journey's own page.

import { Suspense } from 'react'
import { CONFIG } from '𐕣/config/config'
import Broadcast from '𐔆/components/Broadcast'
import { JourneyPending } from '𐔆/components/JourneyShell'
import { journeyMeta } from '𐔆/journeys/catalog'


export default function BroadcastPage () {
  // The broadcast reads the query (useSearchParams), which the prerender cannot;
  // until then the page is the loading bar of the programme it opens on.
  const meta = journeyMeta(CONFIG.broadcast.programmes[0])!
  return <Suspense fallback={ <JourneyPending meta={ meta } /> }>
    <Broadcast />
  </Suspense>
}
