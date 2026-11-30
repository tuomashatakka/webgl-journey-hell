'use client'

// router.push that carries this page's query string to the page it goes to, so
// ?debug=1&tier=0 set on the index is still set in the journey it opens. Needs a
// Suspense boundary above it (useSearchParams).

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { withSearch } from '𑁦/web/query'


export function useQueryNavigate (): (path: string) => void {
  const router = useRouter()
  const search = useSearchParams().toString()
  return useCallback((path: string) => router.push(withSearch(path, search)), [ router, search ])
}
