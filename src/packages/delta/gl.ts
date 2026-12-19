// Δ/gl — getting the library onto a WebGL2 context.
//
// Loading is asynchronous and a renderer cannot wait for it, so every loader
// here returns immediately with a one-texel placeholder that is safe to sample
// (mid grey, flat, half rough, no relief) and swaps the real texture in when
// the image has decoded. `ready` is what the shell's frozen `?t=` path holds on
// (JourneyRenderer.ready), so a screenshot is never taken of the placeholder.
//
// Each map is shipped as strip pages (manifest MATERIALS_PER_PAGE layers each),
// stacked here into one array in layer order. A tier-0 device gets every layer
// at half its edge, a quarter of the memory: twenty-five layers of three maps
// at 512² are about a hundred megabytes on a phone with two gigabytes.
//
// A strip page is decoded off the main thread: `createImageBitmap` with the
// colour conversion and premultiplication turned off, so its texels are the
// JPEG's own bytes, then one cropped bitmap per layer (a source rect of the
// page), each uploaded with texSubImage3D and closed. texImage3D will slice an
// <img> by UNPACK_IMAGE_HEIGHT, but how faithfully browsers do that varies and a
// wrong slice is a garbled array rather than an error, so the layer is cut out
// explicitly. Where the bitmap path is missing or does not give the size asked
// for, the strips go through a 2D canvas and getImageData instead: the one path
// that is well trodden everywhere, and JPEG has no alpha for it to premultiply.

import { CONFIG } from '𐕣/config/config'
import { detectDevice } from '𐕣/quality/device'
import type { DebugParams } from '𐕣/web/debugParams'
import { MATERIALS, MATERIAL_SIZE, skyAsset } from './manifest'
import { MATERIAL_KTX2_URLS, MATERIAL_URLS, SKY_URLS } from './urls'
import { blockFormat, transcodeArray } from './compressed'
import type { BlockFormat, TranscodedArray } from './compressed'
import { transcodeInWorker } from './transcodeWorker'
import type { GlProgram } from '𐕣/gl/program'


const ANISO = 0x84FE

/** The options that keep a bitmap's texels the file's own bytes. */
const RAW: ImageBitmapOptions = { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }

type StripType = { data: Uint8Array; layers: number }

/** Where the compressed pages are transcoded: in a worker, on the main thread, or not at all. */
type Ktx2Mode = NonNullable<DebugParams['ktx2']>

export interface MaterialArrays {

  /** sRGB colour. */
  readonly color: WebGLTexture;

  /** Normal (GL convention) in RG, roughness in B. */
  readonly normal: WebGLTexture;

  /** Displacement in R, ambient occlusion in G, metalness in B. */
  readonly detail: WebGLTexture;
  readonly ready:  boolean;

  /**
   * Bind the three arrays to `unit`, `unit + 1`, `unit + 2`. Given a program, point
   * its uMatColor, uMatNormal and uMatDetail samplers at those units too.
   */
  bindSamplers(gl: WebGL2RenderingContext, unit: number, prog?: Pick<GlProgram, 'uniform1i'>): void;
  dispose(gl: WebGL2RenderingContext): void;
}

export interface SkyTexture {
  readonly id:       string;
  readonly texture:  WebGLTexture;
  readonly exposure: number;
  readonly ready:    boolean;
  bind(gl: WebGL2RenderingContext, unit: number): void;
  dispose(gl: WebGL2RenderingContext): void;
}

async function decode (url: string): Promise<HTMLImageElement> {
  const img    = new Image()
  img.decoding = 'async'
  img.src      = url
  await img.decode()
  return img
}

/**
 * The edge one layer is uploaded at: the tier's (CONFIG.quality.tiers), and
 * the full strip under `?t=` unless `?tier=` says otherwise, so a frozen frame
 * is the same pixels on a phone and on a desktop.
 */
function layerSize (d: DebugParams): number {
  return CONFIG.quality.tiers[d.tier ?? (d.t === null ? detectDevice().tier : 2)].materialSize
}

/** A strip page's pixels, every layer `size` wide. */
function pixels (img: HTMLImageElement, size: number): Uint8Array {
  const canvas  = document.createElement('canvas')
  canvas.width  = size
  canvas.height = Math.round(img.naturalHeight * size / img.naturalWidth)

  const ctx                 = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)

  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
}

/** A map's pages, decoded and stacked: one buffer of every layer in order. */
async function stack (urls: readonly string[], size: number): Promise<{ data: Uint8Array; layers: number }> {
  const pages  = (await Promise.all(urls.map(decode))).map(img => pixels(img, size))
  const layers = Math.min(MATERIALS.length, pages.reduce((n, p) => n + p.length / (size * size * 4), 0))
  const data   = new Uint8Array(layers * size * size * 4)
  let at       = 0
  for (const p of pages) {
    const take = Math.min(p.length, data.length - at)
    data.set(p.subarray(0, take), at)
    at += take
  }
  return { data, layers }
}

function anisotropy (gl: WebGL2RenderingContext): number {
  const ext = gl.getExtension('EXT_texture_filter_anisotropic')
  return ext ? Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number) : 1
}
// TEXTURE_MAX_ANISOTROPY_EXT

function placeholderArray (
  gl: WebGL2RenderingContext, internal: number, texel: number[],
): WebGLTexture {
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex)
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, internal, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
                new Uint8Array(texel))
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  return tex
}


function uploadArray (
  gl: WebGL2RenderingContext, internal: number, strip: StripType, size: number, aniso: number,
): WebGLTexture {
  const tex = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, internal, size, size, strip.layers, 0,
                gl.RGBA, gl.UNSIGNED_BYTE, strip.data)
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT)
  if (aniso > 1)
    gl.texParameterf(gl.TEXTURE_2D_ARRAY, ANISO, aniso)
  return tex
}

/**
 * A map's pages, decoded off the main thread and uploaded one cropped layer at
 * a time. Throws, after deleting its texture, when the browser cannot give a
 * layer the size asked for; the caller then takes the canvas path.
 */
async function uploadBitmaps (
  gl: WebGL2RenderingContext, internal: number, urls: readonly string[], size: number, aniso: number,
): Promise<WebGLTexture> {
  const pages = await Promise.all(urls.map(async url => createImageBitmap(await (await fetch(url)).blob(), RAW)))
  const tex   = gl.createTexture()!
  try {
    const edge   = pages[0].width
    const counts = pages.map(p => Math.round(p.height / edge))
    const layers = Math.min(MATERIALS.length, counts.reduce((a, b) => a + b, 0))
    const resize = size === edge ? {} : { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' as const }

    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, internal, size, size, layers, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)

    let z = 0
    for (const [ p, page ] of pages.entries())
      for (let i = 0; i < counts[p] && z < layers; i++, z++) {
        const layer = await createImageBitmap(page, 0, i * edge, edge, edge, { ...RAW, ...resize })
        if (layer.width !== size || layer.height !== size) {
          layer.close()
          throw new Error(`Δ: bitmap crop is ${layer.width}px, wanted ${size}px`)
        }
        gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, z, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, layer)
        layer.close()
      }
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL)
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT)
    if (aniso > 1)
      gl.texParameterf(gl.TEXTURE_2D_ARRAY, ANISO, aniso)
    return tex
  }
  catch (err) {
    gl.deleteTexture(tex)
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL)
    throw err
  }
  finally {
    for (const page of pages)
      page.close()
  }
}

/**
 * Every level of a transcoded map as one compressed texture array. The levels
 * come with the file's own mip chain, so nothing is generated here.
 */
function uploadCompressed (
  gl: WebGL2RenderingContext, block: BlockFormat, array: TranscodedArray, size: number, aniso: number,
): WebGLTexture {
  const tex = gl.createTexture()!
  try {
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex)
    array.levels.forEach((data, level) => {
      const edge = Math.max(1, size >> level)
      gl.compressedTexImage3D(gl.TEXTURE_2D_ARRAY, level, block.internal, edge, edge, array.layers, 0, data)
    })
  }
  catch (err) {
    gl.deleteTexture(tex)
    throw err
  }
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, array.levels.length > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT)
  if (aniso > 1)
    gl.texParameterf(gl.TEXTURE_2D_ARRAY, ANISO, aniso)
  return tex
}

/**
 * One map as a texture array, by the first path that works: the KTX2 pages
 * transcoded to this GPU's block format (when the mode allows it: in a worker,
 * or on the main thread for ?ktx2=main), then the decoded JPEG strips off the
 * main thread, then the canvas.
 */
async function loadArray (
  gl: WebGL2RenderingContext, map: 'color' | 'normal' | 'detail', internal: number, size: number, aniso: number, ktx2: Ktx2Mode,
): Promise<WebGLTexture> {
  // The KTX2 pages are MATERIAL_SIZE: a half-size tier has none, so it is not fetched.
  if (ktx2 !== 'off' && size === MATERIAL_SIZE) {
    const block = blockFormat(gl, map === 'color' ? 'colour' : 'data')
    try {
      const transcode = ktx2 === 'main' ? transcodeArray : transcodeInWorker
      const array     = block && await transcode(MATERIAL_KTX2_URLS[map], size, block.target)
      if (block && array)
        return uploadCompressed(gl, block, array, size, aniso)
    }
    catch (err) {
      console.warn(`[Δ] ${map}: compressed pages unavailable, using the JPEG strips`, err)
    }
  }

  const urls = MATERIAL_URLS[map]
  try {
    return await uploadBitmaps(gl, internal, urls, size, aniso)
  }
  catch (err) {
    console.warn('[Δ] bitmap strips unavailable, decoding through a canvas', err)
    return uploadArray(gl, internal, await stack(urls, size), size, aniso)
  }
}

/** Start loading the material library. Returns at once with safe placeholders. `debug` sets the layer size (see layerSize). */
export function createMaterialArrays (gl: WebGL2RenderingContext, debug: DebugParams): MaterialArrays {
  const tex = {
    color:  placeholderArray(gl, gl.SRGB8_ALPHA8, [ 128, 124, 118, 255 ]),
    normal: placeholderArray(gl, gl.RGBA8, [ 128, 128, 140, 255 ]),
    detail: placeholderArray(gl, gl.RGBA8, [ 128, 255, 0, 255 ]),
  }
  let ready    = false
  let disposed = false

  const aniso = anisotropy(gl)
  const size  = layerSize(debug)
  const ktx2  = debug.ktx2 ?? (CONFIG.quality.compressedMaterials ? 'worker' : 'off')
  Promise.all([
    loadArray(gl, 'color', gl.SRGB8_ALPHA8, size, aniso, ktx2),
    loadArray(gl, 'normal', gl.RGBA8, size, aniso, ktx2),
    loadArray(gl, 'detail', gl.RGBA8, size, aniso, ktx2),
  ])
    .then(([ color, normal, detail ]) => {
      if (disposed || gl.isContextLost()) {
        for (const t of [ color, normal, detail ])
          gl.deleteTexture(t)
        return
      }

      gl.deleteTexture(tex.color)
      gl.deleteTexture(tex.normal)
      gl.deleteTexture(tex.detail)
      Object.assign(tex, { color, normal, detail })
      ready = true
    })
    .catch(err => {
      console.error('[Δ] material strips failed to load; keeping placeholders', err)
      // Nothing better is coming, so do not hold a frozen frame forever.
      ready = true
    })

  return {
    get color () {
      return tex.color
    },
    get normal () {
      return tex.normal
    },
    get detail () {
      return tex.detail
    },
    get ready () {
      return ready
    },
    bindSamplers (g, unit, prog) {
      g.activeTexture(g.TEXTURE0 + unit)
      g.bindTexture(g.TEXTURE_2D_ARRAY, tex.color)
      g.activeTexture(g.TEXTURE0 + unit + 1)
      g.bindTexture(g.TEXTURE_2D_ARRAY, tex.normal)
      g.activeTexture(g.TEXTURE0 + unit + 2)
      g.bindTexture(g.TEXTURE_2D_ARRAY, tex.detail)
      if (prog) {
        prog.uniform1i('uMatColor', unit)
        prog.uniform1i('uMatNormal', unit + 1)
        prog.uniform1i('uMatDetail', unit + 2)
      }
    },
    dispose (g) {
      disposed = true
      g.deleteTexture(tex.color)
      g.deleteTexture(tex.normal)
      g.deleteTexture(tex.detail)
    },
  }
}

/**
 * One equirectangular sky, mipmapped. The mip chain is the cheap irradiance
 * map: sampling a high LOD along a normal is a blurred hemisphere, which is
 * what an overcast sky lights a wall with. REPEAT across, CLAMP down the poles.
 */
export function createSkyTexture (gl: WebGL2RenderingContext, id: string): SkyTexture {
  const asset  = skyAsset(id)
  let texture  = gl.createTexture()!
  let ready    = false
  let disposed = false

  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
                new Uint8Array([ 90, 96, 110, 255 ]))

  decode(SKY_URLS[asset.asset])
    .then(img => {
      if (disposed || gl.isContextLost())
        return

      const next = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, next)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.deleteTexture(texture)
      texture = next
      ready   = true
    })
    .catch(err => {
      console.error(`[Δ] sky ${id} failed to load`, err)
      ready = true
    })

  return {
    id,
    exposure: asset.exposure,
    get texture () {
      return texture
    },
    get ready () {
      return ready
    },
    bind (g, unit) {
      g.activeTexture(g.TEXTURE0 + unit)
      g.bindTexture(g.TEXTURE_2D, texture)
    },
    dispose (g) {
      disposed = true
      g.deleteTexture(texture)
    },
  }
}
