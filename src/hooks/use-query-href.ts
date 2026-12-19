'use client'

// An in-app path with this page's query string on it, for a Link's href. Needs a
// Suspense boundary above it (useSearchParams): see components/QueryLink.

import { useSearchParams } from 'next/navigation'
import { withSearch } from '𐕣/web/query'


export function useQueryHref (path: string): string {
  return withSearch(path, useSearchParams().toString())
}
