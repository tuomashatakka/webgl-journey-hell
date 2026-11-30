// The query string a page carries to the next one: every in-app navigation
// keeps it (docs/tooling.md, "Debug parameters"), so a query set once stays on.

/** `path` with the query `search` appended, with or without its leading `?`. `path` has no query of its own. */
export function withSearch (path: string, search: string): string {
  const query = search.replace(/^\?/, '')
  return query ? `${path}?${query}` : path
}
