// Δ/compressed — the material library as KTX2, transcoded to the GPU's own
// block format.
//
// delta/build.mjs encodes each strip page as a KTX2 2D array (ETC1S, mips built
// in). Here every layer of every level is transcoded (basis/transcoder.ts) into
// the first block format the GPU reports for its map: colour to BC1 sRGB, ETC2
// sRGB or ASTC; the data maps to BC7, ETC2 RGBA or ASTC. gl.ts uploads the result.
// A GPU with none of them, or a layer that is not full size (tier 0 is half), is
// answered with null, and the caller keeps the decoded JPEG path.
//
// The transcode runs in a worker (compressed.worker.ts) so the main thread only
// uploads: the worker runs transcodeArray itself and returns each level as a
// transferred buffer. Where no worker can be made, or it fails, the same
// transcodeArray runs on the main thread, and the bytes are the same either way.

import { MATERIALS } from './manifest'
import { TARGET, transcoder } from './basis/transcoder'
import { staticUrl } from '𑁦/web/assetUrl'
import { workerJobs } from '𑁦/web/workerJobs'


/** The block formats each map may be transcoded to, best first. */
const CHOICES: Record<MapKind, readonly Choice[]> = {
  colour: [
    { ext: 'WEBGL_compressed_texture_s3tc_srgb', target: TARGET.BC1, internal: 0x8C4D },
    { ext: 'WEBGL_compressed_texture_etc', target: TARGET.ETC1, internal: 0x9275 },
    { ext: 'WEBGL_compressed_texture_astc', target: TARGET.ASTC_4x4, internal: 0x93D0 },
  ],
  data: [
    { ext: 'EXT_texture_compression_bptc', target: TARGET.BC7_M5, internal: 0x8E8C },
    { ext: 'WEBGL_compressed_texture_etc', target: TARGET.ETC2, internal: 0x9278 },
    { ext: 'WEBGL_compressed_texture_astc', target: TARGET.ASTC_4x4, internal: 0x93B0 },
  ],
}

/** The performance measure of each transcode's synchronous work: what it costs the thread it runs on. */
const TRANSCODE_MEASURE = 'Δ ktx2 transcode'

/** The transcode, on the worker: one job per map, answered by its levels. */
const transcodeOnWorker = workerJobs<TranscodeJob, TranscodeReply>(() => new Worker(new URL('./compressed.worker.ts', import.meta.url), { type: 'module' }))

/** Colour is sRGB; the data maps are linear. */
export type MapKind = 'colour' | 'data'

export interface BlockFormat {

  /** The transcoder's target id. */
  readonly target: number;

  /** The WebGL internal format the transcoded blocks are uploaded as. */
  readonly internal: number;
}

/** One map's transcoded levels: `levels[m]` is every layer's level m, concatenated in layer order. */
export interface TranscodedArray {
  readonly layers: number;
  readonly levels: Uint8Array[];
}

/** One map's pages into one block format. */
export interface TranscodeJob {
  readonly urls:   readonly string[];
  readonly size:   number;
  readonly target: number;
}

/** The levels, or null for a page that is not `size` square; `error` when the transcode failed. */
export interface TranscodeReply {
  readonly id:     number;
  readonly array:  TranscodedArray | null;
  readonly error?: string;
}

interface Choice extends BlockFormat {
  readonly ext: string;
}

/**
 * The first block format this context has. Asking for an extension is what
 * enables it, so the format is usable as soon as this returns. Colour takes an
 * sRGB format; the data maps take a linear one. The internal formats are the
 * ones the extensions name: BC1 and ETC2 sRGB (COMPRESSED_SRGB_
 * S3TC_DXT1_EXT, COMPRESSED_SRGB8_ETC2), BC7 and ETC2 EAC RGBA, and ASTC 4x4.
 */
export function blockFormat (gl: WebGL2RenderingContext, kind: MapKind): BlockFormat | null {
  for (const c of CHOICES[kind])
    if (gl.getExtension(c.ext))
      return c
  return null
}

/**
 * Fetch and transcode a map's KTX2 pages into `target`, in layer order, capped at
 * the table's material count. Returns null for a page that is not `size` square.
 * Throws on a corrupt file. Runs wherever it is called: the worker or the main thread.
 */
export async function transcodeArray (urls: readonly string[], size: number, target: number): Promise<TranscodedArray | null> {
  const basis                  = await transcoder()
  const levels: Uint8Array[][] = []
  let layers                   = 0

  for (const url of urls) {
    if (layers >= MATERIALS.length)
      break

    const bytes = new Uint8Array(await (await fetch(staticUrl(url))).arrayBuffer())
    const start = performance.now()
    const file  = new basis.KTX2File(bytes)
    try {
      if (!file.isValid())
        throw new Error(`Δ: ${url} is not a valid KTX2 file`)
      if (file.getWidth() !== size || file.getHeight() !== size)
        return null
      if (!file.startTranscoding())
        throw new Error(`Δ: ${url}: startTranscoding failed`)

      const n = Math.min(file.getLayers() || 1, MATERIALS.length - layers)
      for (let level = 0; level < file.getLevels(); level++) {
        levels[level] ??= []
        for (let layer = 0; layer < n; layer++) {
          const dst = new Uint8Array(file.getImageTranscodedSizeInBytes(level, layer, 0, target))
          if (!file.transcodeImage(dst, level, layer, 0, target, 0, -1, -1))
            throw new Error(`Δ: ${url}: level ${level} layer ${layer} did not transcode`)
          levels[level].push(dst)
        }
      }
      layers += n
    }
    finally {
      file.close()
      file.delete()
      performance.measure(TRANSCODE_MEASURE, { start, end: performance.now() })
    }
  }

  return { layers, levels: levels.map(join) }
}

/**
 * transcodeArray, on a worker when one can be made: the same pages and block
 * format, the levels returned as transferred buffers. A worker that cannot start,
 * or fails, hands the transcode back to this thread, so the answer does not
 * depend on where it ran.
 */
export async function transcodeInWorker (urls: readonly string[], size: number, target: number): Promise<TranscodedArray | null> {
  try {
    const reply = await transcodeOnWorker({ urls, size, target })
    return reply.array
  }
  catch (err) {
    console.warn('[Δ] transcode worker unavailable, transcoding on the main thread', err)
    return transcodeArray(urls, size, target)
  }
}

function join (chunks: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0))
  let at    = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.byteLength
  }
  return out
}
