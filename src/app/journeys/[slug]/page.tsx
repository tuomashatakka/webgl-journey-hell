// Every journey's route: one page, prerendered once per journey in the
// catalog. The page carries the journey's metadata; its code is loaded by the
// client (components/JourneyRoute), so each journey is its own chunk.

import JourneyRoute from '✦/components/JourneyRoute'
import { JOURNEYS } from '✦/journeys/catalog'


/** A slug the catalog does not list is a 404, not a page built on request. */
export const dynamicParams = false

type JourneyPageProps = { params: Promise<{ slug: string }> }

export function generateStaticParams () {
  return JOURNEYS.map(j => ({ slug: j.slug }))
}

export default async function JourneyPage ({ params }: JourneyPageProps) {
  const { slug } = await params
  return <JourneyRoute slug={ slug } />
}
