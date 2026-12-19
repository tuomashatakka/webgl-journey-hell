import type { NextConfig } from 'next'
import { CONFIG } from './src/packages/config/config'


const { basePath } = CONFIG.site

const nextConfig: NextConfig = {
  basePath,
  env:             { NEXT_PUBLIC_BASE_PATH: basePath },
  output:          'export',
  reactStrictMode: true,

  // Dev-only overlay, and it sits in the bottom-left corner — which is exactly
  // where tools/shoot-posters.mjs and `journey.mjs shot --hud=0` are trying to
  // capture a clean plate of the running route. Off, so a poster is the picture
  // and nothing else.
  devIndicators: false,

  // Static export (output: 'export') ships no server to run the default image
  // optimizer, so next/image throws at runtime. Emit images unoptimized to make
  // next/image compatible with the export.
  images: { unoptimized: true },

  // Δ's compressed path imports the Basis transcoder's wasm and the KTX2 strip
  // pages as URLs (src/packages/delta/basis, delta/urls.ts), emitted like images;
  // so is a recording a soundtrack plays (src/packages/audio/pinned.ts).
  turbopack: {
    rules: {
      '*.wasm':   { type: 'asset' },
      '*.ktx2':   { type: 'asset' },
      '*.js.txt': { type: 'asset' },
      '*.mp3':    { type: 'asset' },
    },
  },
}

export default nextConfig
