'use client'

// Fullscreen is the picture alone: the chrome is faded out and the cursor is
// hidden. Moving the pointer wakes them for a moment (CONFIG.ui.fullscreenWakeMs
// after it last moved), and a pointer resting on a piece of chrome keeps them
// awake, so a control does not fade out from under the hand that is reaching
// for it.

import { useEffect, useState } from 'react'
import { CONFIG } from '𐕣/config/config'


/** Whether the chrome is awake: always, out of fullscreen; for a moment after the pointer moves, in it. */
export default function useChromeWake (fullscreen: boolean): boolean {
  const [ awake, setAwake ] = useState(false)

  useEffect(() => {
    if (!fullscreen)
      return undefined

    let timer: ReturnType<typeof setTimeout> | undefined
    const sleep = () => setAwake(false)
    const wake  = (e: PointerEvent) => {
      setAwake(true)
      clearTimeout(timer)

      const onChrome = e.target instanceof Element && e.target.closest('.hud') !== null
      if (!onChrome)
        timer = setTimeout(sleep, CONFIG.ui.fullscreenWakeMs)
    }
    window.addEventListener('pointermove', wake)
    window.addEventListener('pointerdown', wake)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('pointerdown', wake)
      setAwake(false)
    }
  }, [ fullscreen ])

  return !fullscreen || awake
}
