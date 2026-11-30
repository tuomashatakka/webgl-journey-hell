'use client'

// A journey's page by slug: the loading bar at once (it is in the prerendered
// HTML), the shell as soon as the journey's own chunk has arrived.

import { Suspense } from 'react'
import { journeyMeta } from '✦/journeys/catalog'
import { useJourneyDefinition } from '✦/hooks/use-journey-definition'
import JourneyShell, { JourneyPending } from './JourneyShell'


type JourneyRouteProps = { slug: string }

export default function JourneyRoute ({ slug }: JourneyRouteProps) {
  const meta       = journeyMeta(slug)
  const definition = useJourneyDefinition(slug)
  if (!meta)
    return null
  if (!definition)
    return <JourneyPending meta={ meta } />

  // The shell reads the query (useSearchParams), which the static prerender
  // cannot: the boundary's fallback is the same loading bar.
  return <Suspense fallback={ <JourneyPending meta={ meta } /> }>
    <JourneyShell definition={ definition } />
  </Suspense>
}
