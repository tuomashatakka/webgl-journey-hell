// Δ/basis — the Basis Universal transcoder that turns a KTX2 layer into a GPU
// block format. The two files beside this one are the emscripten build from
// three.js r187 (examples/jsm/libs/basis, MIT, Copyright three.js authors),
// copied unchanged; they are the transcoder only, not the encoder.
//
// The glue is shipped as text (basis_transcoder.js.txt) and evaluated here, not
// imported. Its Node branch calls require('fs'), which a browser bundle cannot
// resolve, and it is written as a classic script (`var BASIS`), which a module
// import does not see. Evaluated, the Node branch is never reached in a browser
// and `BASIS` is the factory. Nothing here touches the DOM or React.

import transcoderGlue from './basis_transcoder.js.txt'
import transcoderWasm from './basis_transcoder.wasm'
import { staticUrl } from '𐕣/web/assetUrl'


/** The transcoder's target ids, as basis_transcoder.js numbers them (three's KTX2Loader.TranscoderFormat). */
export const TARGET = {
  ETC1:     0,
  ETC2:     1,
  BC1:      2,
  BC3:      3,
  BC7_M5:   7,
  ASTC_4x4: 10,
} as const

let loading: Promise<BasisModule> | null = null

interface KTX2File {
  isValid(): boolean;
  getWidth(): number;
  getHeight(): number;
  getLayers(): number;
  getLevels(): number;
  getFaces(): number;
  startTranscoding(): boolean;
  getImageTranscodedSizeInBytes(level: number, layer: number, face: number, target: number): number;
  transcodeImage(dst: Uint8Array, level: number, layer: number, face: number, target: number, decodeFlags: number, channel0: number, channel1: number): boolean;
  close(): void;
  delete(): void;
}

interface BasisModule {
  initializeBasis(): void;
  KTX2File: new (bytes: Uint8Array) => KTX2File;
}

type BasisFactory = (module: object) => void

/**
 * The transcoder, instantiated once from the glue and the wasm the bundler
 * emitted. Resolves when the module is ready; a second call returns the same one.
 */
export function transcoder (): Promise<BasisModule> {
  loading ??= Promise.all([
    fetch(staticUrl(transcoderGlue)).then(res => res.text()),
    fetch(staticUrl(transcoderWasm)).then(res => res.arrayBuffer()),
  ]).then(([ glue, wasmBinary ]) => new Promise<BasisModule>((resolve, reject) => {
    // The glue's last expression is its `var BASIS`, so the factory is its return value.
    const BASIS = new Function(`${glue}\nreturn BASIS`)() as BasisFactory
    // Emscripten adds initializeBasis to this object once its runtime is up.
    const module: Partial<BasisModule> & { wasmBinary: ArrayBuffer; onRuntimeInitialized: () => void; onAbort: (what: unknown) => void } = {
      wasmBinary,
      onRuntimeInitialized () {
        module.initializeBasis?.()
        resolve(module as BasisModule)
      },
      onAbort (what: unknown) {
        reject(new Error(`Δ: basis transcoder aborted: ${String(what)}`))
      },
    }
    BASIS(module)
  }))
  return loading
}
