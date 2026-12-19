// The one pixel reader. The two page functions here run inside the journey's
// page (page.evaluate serialises them), so they must stay self-contained: no
// imports, no closures over this module; everything they need is an argument.
// greyPlate is the node-side twin of the plate pixelStats publishes, for a frame
// that arrived as bytes.

import { CONFIG } from '𐕣/config/config'


export interface PixelStats {
  mean: number
  r:    number
  g:    number
  b:    number

  /** Fraction of pixels below luminance 4. */
  dark: number

  /** Fraction of pixels above luminance 250. */
  blown: number

  /** A side x side grey thumbnail, row by row, for frame-to-frame comparison. */
  plate: number[]
}

/** A raw canvas read: its size and the RGBA bytes as base64. */
export interface CanvasRead {
  width:  number
  height: number
  rgba:   string
}

export interface UvStats {
  hDetail: number
  vDetail: number
  ratio:   number
}

/** Mean luminance, clipping counts and a small plate of the canvas. Read with readPixels. */
export function pixelStats (side: number): PixelStats {
  const c = document.querySelector('canvas')!
  // A canvas hands back only the context it was created with, so asking for
  // 'webgl' on a WebGL2 journey returns null. Try the newer one first.
  const gl = (c.getContext('webgl2') || c.getContext('webgl'))!
  const w  = c.width,
    h      = c.height
  const px = new Uint8Array(w * h * 4)
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)

  let sum = 0,
    dark  = 0,
    blown = 0,
    rSum  = 0,
    gSum  = 0,
    bSum  = 0
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i],
      g     = px[i + 1],
      b     = px[i + 2]
    rSum += r; gSum += g; bSum += b

    const l = (r + g + b) / 3
    sum += l
    if (l < 4)
      dark++
    if (l > 250)
      blown++
  }

  const n   = w * h
  const out = new Uint8Array(side * side)
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const sx          = Math.floor(x * w / side),
        sy              = Math.floor(y * h / side)
      const i           = (sy * w + sx) * 4
      out[y * side + x] = (px[i] + px[i + 1] + px[i + 2]) / 3
    }
  return {
    mean:  sum / n,
    r:     rSum / n,
    g:     gSum / n,
    b:     bSum / n,
    dark:  dark / n,
    blown: blown / n,
    plate: Array.from(out),
  }
}

/**
 * The canvas's raw RGBA bytes, base64, bottom row first: what `probe --evals`
 * decodes into counts (R * 256 + G). Runs in the page.
 */

export function readCanvas (): CanvasRead {
  const c  = document.querySelector('canvas')!
  const gl = (c.getContext('webgl2') || c.getContext('webgl'))!
  const px = new Uint8Array(c.width * c.height * 4)
  gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, px)

  let text = ''
  for (let i = 0; i < px.length; i += 0x8000)
    text += String.fromCharCode(...px.subarray(i, i + 0x8000))
  return { width: c.width, height: c.height, rgba: btoa(text) }
}

/**
 * Local contrast in narrow horizontal and vertical bands. A healthy surface has
 * comparable detail on both axes; one projected onto the wrong plane smears into
 * stripes and one of the two collapses. The ratio is the tell.
 */
export function uvStats (): UvStats {
  const c  = document.querySelector('canvas')!
  const gl = (c.getContext('webgl2') || c.getContext('webgl'))!
  const w  = c.width,
    h      = c.height
  const px = new Uint8Array(w * h * 4)
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)

  const L = (x: number, y: number) => {
    const i = (y * w + x) * 4; return (px[i] + px[i + 1] + px[i + 2]) / 3
  }
  let hAcc = 0,
    vAcc   = 0,
    n      = 0
  for (let y = 2; y < h - 2; y += 2)
    for (let x = 2; x < w - 2; x += 2) {
      hAcc += Math.abs(L(x + 1, y) - L(x - 1, y))
      vAcc += Math.abs(L(x, y + 1) - L(x, y - 1))
      n++
    }
  return { hDetail: hAcc / n, vDetail: vAcc / n, ratio: hAcc / n / Math.max(vAcc / n, 1e-6) }
}

/**
 * The plate of an RGBA frame (rows top first), the same downsampling pixelStats
 * does on the canvas: nearest sample per cell, grey by the channel mean.
 */
export function greyPlate (rgba: Uint8Array, w: number, h: number): Uint8Array {
  const side = CONFIG.tools.plates.size
  const out  = new Uint8Array(side * side)
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const sx          = Math.floor(x * w / side),
        sy              = Math.floor(y * h / side)
      const i           = (sy * w + sx) * 4
      out[y * side + x] = (rgba[i] + rgba[i + 1] + rgba[i + 2]) / 3
    }
  return out
}
