'use client'

// The debug query parameters of this page (packages/web/debugParams), read with
// Next's useSearchParams and parsed once per distinct query string. The journey
// runtime and the broadcast read them here; the engine gets them from the
// runtime, never from the URL. Needs a Suspense boundary above it: the static
// prerender has no query string, and the boundary's fallback is what it shows.

import { useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { readDebugParams } from '𐕣/web/debugParams'
import type { DebugParams } from '𐕣/web/debugParams'


export function useDebugParams (): DebugParams {
  const search = useSearchParams().toString()
  return useMemo(() => readDebugParams(search), [ search ])
}
