'use client'

// The gear + the settings panel, wired to the global SettingsProvider. Reused
// by the index's footer and by every journey's toolbar.

import { Settings as SettingsIcon } from 'lucide-react'
import { useSettingsDialog } from '✦/hooks/use-settings-dialog'
import { useSettings } from './SettingsProvider'
import SettingsView from './SettingsView'
import ToolbarButton from './ToolbarButton'


type SettingsButtonProps = { side?: 'top' | 'bottom'; align?: 'start' | 'center' | 'end' }

export default function SettingsButton ({ side, align }: SettingsButtonProps) {
  const { settings, setSettings } = useSettings()
  const { isOpen, open, close }   = useSettingsDialog()

  return <>
    <ToolbarButton
      id="settings-btn"
      label="Graphics and controls"
      side={ side }
      align={ align }
      icon={ <SettingsIcon aria-hidden size={ 18 } strokeWidth={ 1.75 } /> }
      onClick={ open } />

    <SettingsView
      isOpen={ isOpen }
      settings={ settings }
      onClose={ close }
      onChange={ setSettings } />
  </>
}
