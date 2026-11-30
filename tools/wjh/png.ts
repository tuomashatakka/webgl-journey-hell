// A PNG writer for the one thing the tools draw themselves: a heatmap.

import { deflateSync } from 'node:zlib'


const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++)
    c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1
  return c >>> 0
})

function crc32 (bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const b of bytes)
    c = TABLE[(c ^ b) & 0xff] ^ c >>> 8
  return (c ^ 0xffffffff) >>> 0
}

function chunkOf (type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  out.set(data, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

/** An 8-bit RGB image, rows top first, three bytes a pixel. */
export function encodePng (width: number, height: number, rgb: Uint8Array): Buffer {
  const stride = width * 3 + 1
  const raw    = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++)
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * stride + 1)

  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head[8] = 8
  head[9] = 2
  return Buffer.concat([
    Buffer.from([ 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a ]),
    chunkOf('IHDR', head),
    chunkOf('IDAT', deflateSync(raw)),
    chunkOf('IEND', new Uint8Array()),
  ])
}
