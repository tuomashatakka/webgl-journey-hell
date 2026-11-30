# Δ — the asset library

`src/packages/delta` is a package (`𑁦/delta/<module>`) holding
every surface and sky the journeys borrow from the real world: twenty-five CC0
material sets and ten HDRI skies from [ambientCG](https://ambientcg.com), packed
for WebGL2.

* **Every map is used.** Each material set ships colour, displacement, normal,
  roughness, ambient occlusion and (for metals) metalness; `bun src/packages/delta/build.mjs`
  downloads them and packs three 512-px strips — colour; normal.xy + roughness;
  displacement + AO + metalness — one layer per material, uploaded as three
  `TEXTURE_2D_ARRAY`s.
* **Strips come in pages** of `MATERIALS_PER_PAGE` (14) layers: `color.jpg`,
  `color-1.jpg`, and so on, stacked by the loader into one array in layer
  order. A material is appended to the table (its index is its layer, so the
  table is append-only), and `bun src/packages/delta/build.mjs --pages=1`
  rebuilds only the page it lands on, so the pages before it keep their bytes
  and nothing already shaded with them moves.
* **A phone gets half-size layers.** Each layer is uploaded at its tier's
  `materialSize` (`CONFIG.quality.tiers`: 256 at tier 0, 512 otherwise): a
  quarter of the memory, about 26 MB for all three arrays instead of 100. A
  frozen `?t=` frame uploads the full size unless `?tier=` says otherwise. `𑁦/delta/glsl` samples all of them: normal mapping on a
  derivative-built tangent frame, GGX on the roughness, parallax occlusion on
  the displacement, AO on indirect light only, metalness into the Fresnel.
* **Skies are the HDRIs' tonemapped equirectangulars**, 2048×1024 JPEG, a tenth
  the size of the EXR and decoded natively; the highlight range is lifted back
  approximately in the shader, and irradiance comes from the mip chain. Each
  sky records where its sun is in the photograph, so a journey's light comes
  from where the picture says it does.
* **Strips are decoded off the main thread.** Each page is fetched and decoded
  by `createImageBitmap` with colour conversion and premultiplication off, so its
  texels are the JPEG's own bytes; each layer is then cropped out by source rect
  and uploaded with `texSubImage3D`. A browser that cannot give the crop the size
  asked for (a tier-0 layer is half the strip's edge) goes through a 2D canvas and
  `getImageData` instead, as before. On the bare harness (SwiftShader, loop-line
  at `?t=20&tier=2`) the main thread spent about 410 ms in `getImageData`,
  `drawImage` and `texImage3D` before, and about 190 ms in `texSubImage3D` now;
  long-task time over the load went from 1.8 s to 1.3 s. The probe rows of the
  five journeys that sample the library are unchanged.
* **The files are static imports** (`src/packages/delta/urls.ts`, generated), so the bundler
  owns them: Next emits them hashed under `_next/static/media` with the basePath
  applied; bun's file loader does the same for the bare harness.
* **Loading is asynchronous and renderers cannot wait**, so every loader returns
  a one-texel placeholder at once and swaps the real texture in. A renderer may
  implement `ready()`; the frozen `?t=` path does not raise
  `data-journey-ready` until it is true, so no screenshot is of a placeholder.

The second page: worn asphalt (the scenic route's carriageway), rusted plate
(the loop line's overbridges, shed frames and turnback deck; the stairwell's
late machines), slotted walkway grating (the stairwell's weather bridge, the
foundry's machine-hall floors), a pool mosaic (the stillwater service's basin
floor), gloss gelcoat, fan cobbles, rough grass and pitted sand (the scenic
route's heath, turf and beach; the stillwater seabed), weathered planks (the
loop line's roof tanks, stillwater's benches), riveted plate (the loop line's
tunnel rings, the foundry's brake run) and veined marble.

`/assets` shows the lot: every material as a lit sphere you can strip down to any
one map, every sky as a slow pan, on one shared canvas.
