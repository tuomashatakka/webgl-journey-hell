import { useState } from 'react'


/** Whether the ?debug=1 panel is expanded; it starts open. */
export function useDebugPanel () {
  const [ open, setOpen ] = useState(true)

  return { open, toggle: () => setOpen(v => !v) }
}
