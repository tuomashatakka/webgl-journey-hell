import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { num, str } from '../args'
import type { Cli } from '../args'
import type { Command } from '../command'
import { instants, slugOf } from '../journey'
import { withSession } from '../session'

/**
 * A contact sheet: many instants, one image. Each tile is labelled with its
 * time and section, so "does every section read as itself" is one glance.
 */
export const contact: Command = {
  name:    'contact',
  summary: 'many instants in one labelled image: the cheap way to look',
  usage:   'wjh contact <slug> [--at=10,40 | --from= --to= --step=10] [--cols=4] [--out=/tmp/<slug>-contact.jpg]',
  run,
}

interface Tile {
  t:     number
  label: string
  data:  string
}

type ComposeSheetProps = { tiles: Tile[], cols: number }

async function run (cli: Cli): Promise<void> {
  const slug     = slugOf(cli.args[0])
  const { opts } = cli
  const times    = str(opts.at)
    ? String(opts.at).split(',')
      .map(Number)
    : instants(num(opts.from, 0), num(opts.to, 60), num(opts.step, 10))
  const cols      = num(opts.cols, 4)

  const tiles: Tile[] = []
  await withSession(opts, async ({ page, seek }) => {
    for (const t of times) {
      const dbg  = await seek(slug, t)
      const data = await page.evaluate(() => document.querySelector('canvas')!.toDataURL('image/png'))
      tiles.push({ t, label: dbg.label, data })
      console.log(`  t=${String(t).padStart(7)}  ${dbg.label}`)
    }

    const sheet = await page.evaluate(composeSheet, { tiles, cols })
    const out   = str(opts.out) ?? `/tmp/${slug}-contact.jpg`
    await mkdir(path.dirname(out), { recursive: true })
    await writeFile(out, Buffer.from(sheet.split(',')[1], 'base64'))
    console.log(`-> ${out}`)
  })
}

/** Runs in the page: lays the tiles out in a grid with their labels, as a JPEG data URL. */
async function composeSheet ({ tiles, cols }: ComposeSheetProps): Promise<string> {
  const imgs = await Promise.all(tiles.map(tile => new Promise<HTMLImageElement>(res => {
    const im  = new Image()
    im.onload = () => res(im)
    im.src    = tile.data
  })))
  const w  = imgs[0].width,
    h      = imgs[0].height,
    rows   = Math.ceil(imgs.length / cols)
  const c  = document.createElement('canvas')
  c.width  = cols * w + (cols + 1) * 2
  c.height = rows * h + (rows + 1) * 2

  const g     = c.getContext('2d')!
  g.fillStyle = '#111'
  g.fillRect(0, 0, c.width, c.height)
  imgs.forEach((im, i) => {
    const x = 2 + i % cols * (w + 2),
      y     = 2 + Math.floor(i / cols) * (h + 2)
    g.drawImage(im, x, y)

    const text  = `${tiles[i].t}s  ${tiles[i].label}`
    g.font      = `${Math.max(9, Math.round(h / 16))}px monospace`
    g.fillStyle = 'rgba(0,0,0,0.6)'
    g.fillRect(x, y + h - Math.round(h / 11), w, Math.round(h / 11))
    g.fillStyle = '#fff'
    g.fillText(text, x + 4, y + h - Math.round(h / 40))
  })
  return c.toDataURL('image/jpeg', 0.82)
}
