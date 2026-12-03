// `?graph=`, read as the overlay means it.
//
//   ?graph=1               the overlay, every channel that fits
//   ?graph=uCam,uWalk      only channels whose label starts with one of these
//                          (component labels as the sweep writes them: uCam.x,
//                          uSecA[3]; the marks are mark.section and so on)
//   ?graph=0 / absent      off
//
// The raw value is what DebugParams carries; this reads it.

const OFF: GraphFilter = { enabled: false, prefixes: null }

export interface GraphFilter {

  /** Whether the overlay is on at all. */
  enabled: boolean;

  /** Label prefixes a channel must start with, or null for every channel. */
  prefixes: string[] | null;
}

export function graphFilter (raw: string | null): GraphFilter {
  if (raw === null || raw === '0' || raw === 'false')
    return OFF

  if (raw === '' || raw === '1')
    return { enabled: true, prefixes: null }

  const prefixes = raw.split(',').map(p => p.trim())
    .filter(p => p.length > 0)
  return { enabled: true, prefixes: prefixes.length > 0 ? prefixes : null }
}

/** Whether a channel's label is shown under the filter. */
export function shownBy (filter: GraphFilter, label: string): boolean {
  return filter.prefixes === null || filter.prefixes.some(p => label.startsWith(p))
}
