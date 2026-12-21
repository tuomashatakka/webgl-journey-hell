// The leaves: four sprays on one texture, rasterised once on the CPU.
//
// A spray is a twig with side twigs and pointed leaves along them. Its texels
// are (tone, normal x, normal y, coverage): the shader brings the colour, so one
// atlas is every species in every season. The mips are made here, not by the
// driver: averaging alpha thins a spray away with distance, so each level's alpha
// is scaled until as much of it passes the cut as at the top.

import { mulberry32 } from '𐕣/math/rng'
import { clamp, clamp01 } from '𐕣/math/scalar'


/** Texels along an edge of the atlas: two by two sprays. */
const ATLAS_SIZE = 512
const TILE       = ATLAS_SIZE / 2

/** The last mip: under four texels a spray, two sprays would bleed into each other. */
const COARSEST = 8

/** The alpha a leaf is cut at: `LEAF_CUT` in the shader is this number. */
export const LEAF_CUT = 0.5

export interface Mip {
  size: number;
  data: Uint8Array;
}

interface Leaf {
  x:      number;
  y:      number;
  angle:  number;
  length: number;
  width:  number;
  tone:   number;
  tilt:   number;
}

/** A leaf laid on the tile: pointed at both ends, folded along the midrib. Its edge is one texel soft. */
function stamp (data: Uint8Array, ox: number, oy: number, l: Leaf): void {
  const c = Math.cos(l.angle)
  const s = Math.sin(l.angle)
  const r = l.length / 2 + 2
  for (let y = Math.max(1, Math.floor(l.y - r)); y < Math.min(TILE - 1, l.y + r); y++)
    for (let x = Math.max(1, Math.floor(l.x - r)); x < Math.min(TILE - 1, l.x + r); x++) {
      const dx    = x + 0.5 - l.x
      const dy    = y + 0.5 - l.y
      const along = (dx * c + dy * s) / (l.length / 2)
      const off   = dy * c - dx * s
      const half  = l.width / 2 * (1 - along * along) * (1 - 0.25 * along)
      const cover = Math.abs(along) < 1 ? clamp01(half - Math.abs(off) + 0.5) : 0
      if (cover <= 0)
        continue

      const o    = ((oy + y) * ATLAS_SIZE + ox + x) * 4
      const rib  = clamp01(1 - Math.abs(off) / 1.2) * 0.16
      const vein = 0.05 * Math.sin((along * l.length / 2 - Math.abs(off)) * 1.1)
      const fold = clamp(off / Math.max(half, 1), -1, 1) * 0.45
      const put  = [ clamp01(l.tone + rib + vein), 0.5 + 0.5 * (-s * fold + c * l.tilt), 0.5 + 0.5 * (c * fold + s * l.tilt) ]
      for (let k = 0; k < 3; k++)
        data[o + k] += (put[k] * 255 - data[o + k]) * cover
      data[o + 3] = Math.max(data[o + 3], cover * 255)
    }
}

/** One spray: side twigs off a main one, leaves alternate along all of them, the far ones laid first. */
function spray (data: Uint8Array, ox: number, oy: number, seed: number): void {
  const rng            = mulberry32(seed)
  const leaves: Leaf[] = []
  const twig           = (x: number, y: number, angle: number, length: number) => {
    const n = Math.round(length / 6)
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const a = angle + (i % 2 ? 1 : -1) * (0.95 - 0.5 * t) + (rng() - 0.5) * 0.7
      const l = (20 + 11 * rng()) * (1 - 0.3 * t)
      leaves.push({
        x:      x + Math.cos(angle) * length * t + Math.cos(a) * l * 0.5,
        y:      y + Math.sin(angle) * length * t + Math.sin(a) * l * 0.5,
        angle:  a,
        length: l,
        width:  l * (0.48 + 0.16 * rng()),
        tone:   0.25 + 0.55 * rng(),
        tilt:   (rng() - 0.5) * 0.9,
      })
    }
  }
  const mid  = TILE / 2
  const arms = 10
  for (let k = 0; k < arms; k++) {
    const a = (k + 0.6 * rng()) / arms * Math.PI * 2
    twig(mid + Math.cos(a) * 10, mid + Math.sin(a) * 10, a + (rng() - 0.5) * 0.5, TILE * (0.24 + 0.13 * rng()))
  }
  leaves.sort((p, q) => p.tone - q.tone)
  for (const l of leaves)
    stamp(data, ox, oy, l)
}

/** Share of the level whose alpha, times `gain`, passes the cut. */
function coverage (data: Uint8Array, gain: number): number {
  let n = 0
  for (let o = 3; o < data.length; o += 4)
    n += data[o] * gain >= LEAF_CUT * 255 ? 1 : 0
  return n / (data.length / 4)
}

/** Half the size: colour weighted by alpha, so the empty texels do not darken an edge. */
function halve ({ size, data }: Mip): Mip {
  const half = size / 2
  const out  = new Uint8Array(half * half * 4)
  for (let y = 0; y < half; y++)
    for (let x = 0; x < half; x++) {
      const sum = [ 0, 0, 0 ]
      let alpha = 0
      for (const [ i, j ] of [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ]]) {
        const o = ((y * 2 + j) * size + x * 2 + i) * 4
        const a = data[o + 3] + 0.01
        for (let k = 0; k < 3; k++)
          sum[k] += data[o + k] * a
        alpha += a
      }

      const o = (y * half + x) * 4
      for (let k = 0; k < 3; k++)
        out[o + k] = Math.round(sum[k] / alpha)
      out[o + 3] = Math.round(alpha / 4)
    }
  return { size: half, data: out }
}

/** The gain on a level's alpha at which it covers `want`, by bisection. */
function coveringGain (data: Uint8Array, want: number): number {
  let lo = 0.25
  let hi = 8
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2
    if (coverage(data, mid) < want)
      lo = mid
    else
      hi = mid
  }
  return hi
}

/** The atlas with every mip, largest first. */
export function buildLeafAtlas (): Mip[] {
  const data = new Uint8Array(ATLAS_SIZE * ATLAS_SIZE * 4)
  for (let o = 0; o < data.length; o += 4)
    data.set([ 128, 128, 128, 0 ], o)
  for (let k = 0; k < 4; k++)
    spray(data, k % 2 * TILE, (k >> 1) * TILE, 71 + k * 13)

  const want   = coverage(data, 1)
  const levels = [{ size: ATLAS_SIZE, data }]
  // Each level from the unscaled one above it: a gain on a gain would run away.
  for (let raw: Mip = levels[0]; raw.size > COARSEST;) {
    raw = halve(raw)

    const gain   = coveringGain(raw.data, want)
    const scaled = raw.data.slice()
    for (let o = 3; o < scaled.length; o += 4)
      scaled[o] = Math.min(255, scaled[o] * gain)
    levels.push({ size: raw.size, data: scaled })
  }
  return levels
}
