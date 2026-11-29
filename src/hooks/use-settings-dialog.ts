import { useState } from 'react'


/** Whether the settings panel is open. */
export function useSettingsDialog () {
  const [ isOpen, setIsOpen ] = useState(false)

  return { isOpen, open: () => setIsOpen(true), close: () => setIsOpen(false) }
}
