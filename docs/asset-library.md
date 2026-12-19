# Δ — the asset library

`src/packages/delta` is a package (`𐕣/delta/<module>`) holding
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
  frozen `?t=` frame uploads the full size unless `?tier=` says otherwise. `𐕣/delta/glsl` samples all of them: normal mapping on a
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
* **The strips are also KTX2, for the GPU to transcode** (`src/packages/delta/compressed.ts`,
  behind `CONFIG.quality.compressedMaterials`, which is **off**). `build.mjs`
  encodes every page from its JPEG as a KTX2 2D array with the Basis Universal
  encoder (ETC1S for all three maps, normal-map tuned for the normal strip, sRGB
  for colour; mips built in). At load each layer of each level is transcoded
  (`basis/transcoder.ts`, three.js r187's transcoder, MIT) to the first block
  format the GPU reports: colour to BC1 sRGB, ETC2 sRGB or ASTC 4x4; the data
  maps to BC7, ETC2 RGBA or ASTC 4x4. Only full-size layers take it: tier 0 keeps
  the 256-px JPEG path, since there is no 256-px KTX2.
  * **Measured** (25 layers, 512², all three maps). Download: 7.15 MB of JPEG strips
    against 3.04 MB of KTX2 (colour 0.98, normal 1.16, detail 0.90). GPU memory
    with mips: about 105 MB as RGBA8 against 21.8 MB as block formats (the
    `compressedTexImage3D` bytes at loop-line, tier 2). Tier 0 is 19.7 MB base-level
    on the JPEG path, unchanged. Main thread on SwiftShader, loop-line at tier 2:
    the JPEG path spends 85 to 95 ms in `texSubImage3D`; the compressed path spends
    about 130 ms transcoding the six pages on the main thread and 25 ms in
    `compressedTexImage3D`.
  * **The transcode runs in a worker** (`compressed.worker.ts`, started by
    `transcodeWorker.ts` on `𐕣/web/workerJobs`). A worker must not be started from a
    module its own entry imports: `compressed.ts` is imported by the worker, so the
    worker is started from `transcodeWorker.ts` instead, and with the worker in
    `compressed.ts` the Turbopack build stops in its compile stage (it did, and
    the split is what fixed it). The worker runs the same `transcodeArray` the main thread
    would, and returns each level as a transferred buffer, so the main thread only
    uploads. Where the worker cannot start or fails, the transcode runs on the main
    thread, and a failed worker is not tried again. Its bytes, and so its frames,
    are the main thread's: `?ktx2=worker` against `?ktx2=main` is byte-identical in
    decoded RGBA (loop-line at t = 4, 44 and 84, 320×200). Main-thread time, loop-line
    at t = 4, headless Chromium on SwiftShader, five fresh loads each (the
    `Δ ktx2 transcode` performance measure, which is the synchronous work of a
    transcode): worker 0 ms; main thread a median of 196 ms (156 to 336 ms), six
    pages. The URL asks for `?ktx2=worker|main|0`, or the flag is taken from
    `CONFIG.quality.compressedMaterials` (`off` by default). The static build is
    the same: loop-line at t = 4 with the worker has no main-thread transcode and a
    canvas identical to `?ktx2=main`'s (the JPEG path differs).
  * **Visual change, small but present.** Probe mean luminance moves by at most 0.9
    of 255 per instant, and rows change in loop-line (10 of 16), stairwell (13),
    foundry (16), scenic-route (5) and stillwater-service (6). Contact sheets of
    loop-line, stairwell and foundry differ by an RMSE of 0.009, 0.010 and 0.022
    (0 to 1 scale): the same frames, with brick and tile slightly crisper and
    contrastier in the compressed set.
  * **Why it is off.** The encoder runs in this container and every format was
    checked in Chromium on SwiftShader, which exposes all of them, so the
    fallbacks were exercised only by forcing an error. No real GPU or phone has
    run it, and turning it on changes every probe baseline. Turn it on after a
    device check: the flag is the only switch. A GPU with no matching block format
    takes the JPEG path by itself.
  * **UASTC was rejected for the data maps.** A UASTC normal page is 4.5 MB
    (4.5 MB even with Zstd), more than the 1.8 MB JPEG it replaces; ETC1S with the
    normal-map preset is 0.68 MB, so the normals are ETC1S. The frames compared
    above are all ETC1S; UASTC normals were not rendered.
  * **Why the glue is text.** `basis/basis_transcoder.js.txt` is the emscripten
    glue, shipped as an asset and evaluated, not imported: its Node branch calls
    `require('fs')`, which a browser bundle cannot resolve, and it is a classic
    script (`var BASIS`), not a module. The wasm is an asset too. Both are
    `type: 'asset'` rules in `next.config.ts` and `--loader` entries in the bare
    harness (`tools/harness/serve.mjs`). The encoder is `ktx2-encoder` 0.6.0, a dev
    dependency with npm provenance; the build reads its wasm through its own
    `NodeBasisEncoder`.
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
