'use client'

import { useEffect, useState } from 'react'
import type { JourneyDefinition } from '@wjh/journey/definition'
import { loadJourney } from '✦/journeys/load'


/** The journey's definition once its chunk has arrived; null until then. */
export function useJourneyDefinition (slug: string): JourneyDefinition | null {
  const [ definition, setDefinition ] = useState<JourneyDefinition | null>(null)

  useEffect(() => {
    let live = true
    loadJourney(slug).then(d => {
      if (live)
        setDefinition(d)
    })
    return () => {
      live = false
    }
  }, [ slug ])

  return definition?.meta.slug === slug ? definition : null
}
