// Δ — rebuild the asset files from ambientCG.
//
//   bun delta/build.mjs              # download (cached) and rebuild everything
//   bun delta/build.mjs --pages=1    # only these material pages; no skies
//   bun delta/build.mjs --size=256   # smaller material strips, for a quick test
//
// Needs `unzip` and ImageMagick (`convert`). Run with bun: it imports the table
// straight from manifest.ts, so the files, the GLSL defines and the asset page
// are all built from one list.
//
// Outputs, all committed:
//
//   materials/color.jpg   Color                                    one layer per 512 rows
//   materials/normal.jpg  NormalGL.r, NormalGL.g, Roughness
//   materials/detail.jpg  Displacement, AmbientOcclusion, Metalness
//   materials/*-<n>.jpg   the same for page n: MATERIALS_PER_PAGE layers a page,
//                         so adding a material never re-encodes the pages before it
//   materials/*.ktx2      each page again, as a KTX2 2D array (ETC1S, Basis Universal):
//                         the compressed path's files, transcoded to the GPU at load
//   skies/<asset>.jpg     the HDRI's tonemapped equirectangular, 2048x1024
//   urls.ts               generated static imports for all of the above
//
// The JPEGs are written with 4:4:4 chroma. 4:2:0 averages red and green over
// 2x2 blocks, and in a strip where red and green are *different data* (a normal's
// two axes, or displacement next to AO) that mixing is not a softening, it is
// one map bleeding into another along every edge.

import { execFileSync } from 'node:child_process'

import { existsSync } from 'node:fs'

import { mkdir, readdir, writeFile } from 'node:fs/promises'

import os from 'node:os'

import path from 'node:path'

import { fileURLToPath } from 'node:url'

import { MATERIALS, MATERIALS_PER_PAGE, MATERIAL_SIZE, SKIES, SKY_WIDTH } from './manifest'


const HERE  = path.dirname(fileURLToPath(import.meta.url))

const CACHE = process.env.TEXTURE_CACHE ?? path.join(os.tmpdir(), 'ambientcg-cache')

const size  = Number((/--size=(\d+)/).exec(process.argv.join(' '))?.[1] ?? MATERIAL_SIZE)

const pageCount = Math.ceil(MATERIALS.length / MATERIALS_PER_PAGE)

// --pages=1,2 rebuilds only those pages and leaves the skies alone.
const only = (/--pages=([\d,]+)/).exec(process.argv.join(' '))?.[1].split(',').map(Number)

const every = Array.from({ length: pageCount }, (_, p) => p)

const pages = only ?? every

const jpeg = [ '-sampling-factor', '4:4:4', '-strip', '-interlace', 'none' ]

// --- materials -------------------------------------------------------------

const work = path.join(CACHE, `_delta-${size}`)

await mkdir(work, { recursive: true })

await mkdir(path.join(HERE, 'materials'), { recursive: true })

for (const page of pages) {
  const strips = { color: [], normal: [], detail: []}
  const first  = page * MATERIALS_PER_PAGE
  for (const [ k, m ] of MATERIALS.slice(first, first + MATERIALS_PER_PAGE).entries()) {
    const i     = first + k
    const dir   = await fetchZip(m.asset, '1K-JPG', /Color\.jpg$/i)
    const color = await mapOf(dir, 'Color')
    const nrm   = await mapOf(dir, 'NormalGL')
    const rough = await mapOf(dir, 'Roughness')
    const disp  = await mapOf(dir, 'Displacement')
    const ao    = await mapOf(dir, 'AmbientOcclusion')
    const metal = await mapOf(dir, 'Metalness')
    if (!color || !nrm || !rough)
      throw new Error(`${m.asset}: missing Color/NormalGL/Roughness`)

    const geo  = `${size}x${size}!`
    const grey = (file, fallback) => file
      ? [ '(', file, '-resize', geo, '-colorspace', 'Gray', ')' ]
      : [ '(', '-size', `${size}x${size}`, `xc:${fallback}`, '-colorspace', 'Gray', ')' ]
    // `-channel` is a *setting* in ImageMagick 6 and outlives its parentheses, so
    // it is reset with +channel each time, or -combine writes one channel only.
    const channel = (file, c) => [ '(', file, '-resize', geo, '-channel', c, '-separate', '+channel', ')' ]

    const out = { color: path.join(work, `${i}-c.png`), normal: path.join(work, `${i}-n.png`), detail: path.join(work, `${i}-d.png`) }
    run('convert', [ color, '-resize', geo, out.color ])
    run('convert', [
      ...channel(nrm, 'R'), ...channel(nrm, 'G'), ...grey(rough, 'gray50'),
      '+channel', '-set', 'colorspace', 'sRGB', '-combine', '-type', 'TrueColor', out.normal,
    ])
    run('convert', [
      ...grey(disp, 'gray50'), ...grey(ao, 'white'), ...grey(metal, 'black'),
      '+channel', '-set', 'colorspace', 'sRGB', '-combine', '-type', 'TrueColor', out.detail,
    ])
    for (const key of Object.keys(strips))
      strips[key].push(out[key])

    const missing = [ !disp && 'displacement', !ao && 'AO', !metal && 'metalness' ].filter(Boolean)
    console.log(`  ${String(i).padStart(2)}  ${m.id.padEnd(11)} ${m.asset.padEnd(20)} ${missing.length ? `(no ${missing.join(', ')})` : ''}`)
  }

  const file = name => path.join(HERE, 'materials', page === 0 ? `${name}.jpg` : `${name}-${page}.jpg`)
  run('convert', [ ...strips.color, '-append', ...jpeg, '-quality', '84', file('color') ])

  // The other two strips are data, not pictures: a higher quality, no profile.
  run('convert', [ ...strips.normal, '-append', ...jpeg, '-quality', '90', file('normal') ])

  run('convert', [ ...strips.detail, '-append', ...jpeg, '-quality', '90', file('detail') ])

  // The same three strips as KTX2 2D arrays, one layer per material, encoded
  // from the JPEGs just written so the two formats hold the same pixels.
  await encodeKtx2(file('color'), { srgb: true, normal: false })
  await encodeKtx2(file('normal'), { srgb: false, normal: true })
  await encodeKtx2(file('detail'), { srgb: false, normal: false })
}

// --- skies -----------------------------------------------------------------

await mkdir(path.join(HERE, 'skies'), { recursive: true })

for (const sky of only ? [] : SKIES) {
  const dir = await fetchZip(sky.asset, '2K', /_TONEMAPPED\.jpg$/i)
  const src = (await readdir(dir)).find(f => (/_TONEMAPPED\.jpg$/i).test(f))
  if (!src)
    throw new Error(`${sky.asset}: no tonemapped JPEG in the 2K set`)
  run('convert', [
    path.join(dir, src), '-resize', `${SKY_WIDTH}x${SKY_WIDTH / 2}!`,
    ...jpeg, '-quality', '82', path.join(HERE, 'skies', `${sky.asset}.jpg`),
  ])
  console.log(`  sky ${sky.id.padEnd(9)} ${sky.asset}`)
}

const lines = [
  '// GENERATED by delta/build.mjs — do not edit.',
  '//',
  '// Static imports, so the bundler owns the URLs: Next emits each file under',
  '// _next/static/media with a content hash and the basePath already applied,',
  '// and bun\'s file loader does the same for the bare harness. An import',
  '// resolves to a string under bun and to StaticImageData under Next, which',
  '// is all `staticUrl` exists to paper over.',
  '',
  'import { staticUrl } from \'𑁦/web/assetUrl\'',
  ...every.flatMap(p => [ 'color', 'normal', 'detail' ].map(map =>
    `import ${map}Page${p} from './materials/${p === 0 ? map : `${map}-${p}`}.jpg'`)),
  ...every.flatMap(p => [ 'color', 'normal', 'detail' ].map(map =>
    `import ${map}Ktx2Page${p} from './materials/${p === 0 ? map : `${map}-${p}`}.ktx2'`)),
  ...SKIES.map(s => `import sky_${ident(s.asset)} from './skies/${s.asset}.jpg'`),
  '',
  '/** Each map\'s strip pages, in layer order. */',
  'export const MATERIAL_URLS = {',
  ...[ 'color', 'normal', 'detail' ].map(map =>
    `  ${`${map}:`.padEnd(7)} [ ${every.map(p => `staticUrl(${map}Page${p})`).join(', ')} ],`),
  '}',
  '',
  '/** The same pages as KTX2 (see delta/build.mjs), for the compressed path. */',
  'export const MATERIAL_KTX2_URLS = {',
  ...[ 'color', 'normal', 'detail' ].map(map =>
    `  ${`${map}:`.padEnd(7)} [ ${every.map(p => `staticUrl(${map}Ktx2Page${p})`).join(', ')} ],`),
  '}',
  '',
  '/** Sky URL by ambientCG asset id. */',
  'export const SKY_URLS: Readonly<Record<string, string>> = {',
  ...SKIES.map(s => `  ${`${s.asset}:`.padEnd(20)}staticUrl(sky_${ident(s.asset)}),`),
  '}',
  '',
]

await writeFile(path.join(HERE, 'urls.ts'), lines.join('\n'))

console.log('-> delta/{materials,skies}/*.jpg, delta/urls.ts')

// --- urls.ts ---------------------------------------------------------------

function ident (s) {
  return s.replace(/[^A-Za-z0-9]/g, '_')
}

function run (cmd, args) {
  return execFileSync(cmd, args, { stdio: [ 'ignore', 'pipe', 'inherit' ], maxBuffer: 1 << 30 })
}

/**
 * Encode a strip JPEG as a KTX2 2D array with the Basis Universal encoder
 * (ETC1S: colour and data alike, normal-map tuned for the normal strip, sRGB
 * transfer for colour). The runtime transcodes each layer to the GPU's block
 * format (src/packages/delta/compressed.ts), so the mip chain is generated here.
 *
 * The wasm is ktx2-encoder's (a dev dependency): its NodeBasisEncoder hands back
 * the initialised module, and the 2D-array encoder is driven from that module
 * directly, because the package's own entry only encodes single images.
 */
async function encodeKtx2 (jpg, { srgb, normal }) {
  const { NodeBasisEncoder } = await import('ktx2-encoder')
  const basis                = await new NodeBasisEncoder().init()

  const raw    = run('convert', [ jpg, '-depth', '8', 'rgba:-' ])
  const layers = raw.length / (size * size * 4)
  const enc    = new basis.BasisEncoder()
  try {
    enc.setTexType(1)
    enc.setCreateKTX2File(true)
    enc.setMipGen(true)
    enc.setYFlip(false)
    enc.setQualityLevel(128)
    // The v2.5 names, with the legacy ones as a fallback (ktx2-encoder's applyInputOptions does the same).
    if (normal) {
      if (enc.setNormalMapPreset)
        enc.setNormalMapPreset()
      else
        enc.setNormalMap()
    }
    if (srgb) {
      if (enc.setKTX2AndBasisSRGBTransferFunc)
        enc.setKTX2AndBasisSRGBTransferFunc(true)
      else
        enc.setKTX2SRGBTransferFunc(true)
    }

    for (let i = 0; i < layers; i++) {
      const slice = new Uint8Array(raw.buffer, raw.byteOffset + i * size * size * 4, size * size * 4)
      if (enc.setSliceSourceImage(i, new Uint8Array(slice), size, size, 0) === false)
        throw new Error(`${jpg}: layer ${i} was refused by the encoder`)
    }

    // Generous: ETC1S of a 14-layer strip is a few hundred KB; the encoder
    // reports 0 when the output is too small, which is checked below.
    const out = new Uint8Array(raw.length * 2 + 65536)
    const n   = enc.encode(out)
    if (n <= 0)
      throw new Error(`${jpg}: encode failed`)
    await writeFile(jpg.replace(/\.jpg$/, '.ktx2'), out.subarray(0, n))
    console.log(`  ktx2 ${path.basename(jpg).replace(/\.jpg$/, '.ktx2')}  ${(n / 1024).toFixed(0)} KB  (${layers} layers)`)
  }
  finally {
    enc.delete()
  }
}

async function fetchZip (asset, variant, test) {
  const dir = path.join(CACHE, `${asset}_${variant}`)
  if (existsSync(dir) && (await readdir(dir)).some(f => test.test(f)))
    return dir

  await mkdir(dir, { recursive: true })

  const zip = path.join(dir, `${asset}.zip`)
  // /get answers with a redirect to the CDN; fetch follows it.
  const res = await fetch(`https://ambientcg.com/get?file=${asset}_${variant}.zip`)
  if (!res.ok)
    throw new Error(`${asset}: HTTP ${res.status}`)
  await writeFile(zip, Buffer.from(await res.arrayBuffer()))
  run('unzip', [ '-o', '-q', zip, '-d', dir ])
  return dir
}

async function mapOf (dir, suffix) {
  const hit = (await readdir(dir)).find(f => f.toLowerCase().endsWith(`_${suffix.toLowerCase()}.jpg`))
  return hit ? path.join(dir, hit) : null
}
