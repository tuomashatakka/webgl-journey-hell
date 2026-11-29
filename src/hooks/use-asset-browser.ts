import { useState } from 'react'
import type { MAP_MODES } from '𑁦/delta/browserShader'
import { useAssetCanvas } from './use-asset-canvas'


type ModeId = typeof MAP_MODES[number]['id']

/** The asset page's two choices (the map shown, the sky it is lit by) and the one canvas they drive. */
export function useAssetBrowser () {
  const [ mode, setMode ]       = useState<ModeId>('lit')
  const [ light, setLight ]     = useState<string>('DAY')
  const { canvasRef, register } = useAssetCanvas(mode, light)

  return { mode, setMode, light, setLight, canvasRef, register }
}
