'use client'

// A Next Link that carries this page's query string (hooks/use-query-href). It
// reads the query, so it sits under a Suspense boundary whose fallback is the
// plain Link: the prerendered HTML is the same link, without the query.

import Link from 'next/link'
import { useQueryHref } from '✦/hooks/use-query-href'


type QueryLinkProps = Omit<React.ComponentProps<typeof Link>, 'href'> & { href: string }

export default function QueryLink ({ href, ...rest }: QueryLinkProps) {
  return <Link href={ useQueryHref(href) } { ...rest } />
}
