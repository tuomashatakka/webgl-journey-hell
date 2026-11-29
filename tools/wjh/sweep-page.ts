// The sweep's page: one self-contained HTML file, inline SVG and CSS, no script.
//
// Every channel is one row of a single SVG, so the section bands can be drawn
// once, full height, behind all of them. A column of the plot keeps the min and
// max of the samples it covers (the envelope), so a one-step spike survives the
// downsampling and the file stays small whatever the duration.

import { CONFIG } from '𑁦/config/config'
import type { ContinuityKind, Verdict } from '𑁦/journey/continuity'


const CSS = `
body{font:13px/1.4 system-ui,sans-serif;margin:16px;color:#222;background:#fff}
h1{font-size:16px;margin:0 0 4px}
.dim,p{color:#555}
p{margin:2px 0 10px;max-width:900px}
ul.jumps{margin:0 0 10px;padding-left:18px}
li.jump{color:#c62828}
svg{display:block;max-width:100%;height:auto;font-family:ui-monospace,Menlo,monospace}
.band-0{fill:#f4f2ec}
.band-1{fill:#e8e5da}
.section{font-size:10px;fill:#666}
.lap{stroke:#444;stroke-width:1;stroke-dasharray:3 3}
.signal{stroke:#000;stroke-width:1.5}
.signal-label{font-size:10px;fill:#000}
.worst{stroke:#c62828;stroke-width:2}
.l-ok,.l-info{font-size:11px;fill:#222}
.l-step{font-size:11px;fill:#888}
.l-jump{font-size:11px;fill:#c62828;font-weight:bold}
.note-ok,.note-info,.note-step{font-size:10px;fill:#666}
.note-jump{font-size:10px;fill:#c62828;font-weight:bold}
.c-ok,.c-jump,.c-step,.c-info{fill-opacity:.28;stroke-width:.8}
.tick{font-size:10px;fill:#666}
`

const COLOUR: Record<Status, string> = {
  ok:   '#2f6f8f',
  jump: '#c62828',
  step: '#8a8a8a',
  info: '#6b7f3a',
}

/** A row's status: judged ('ok', 'jump', 'step'), or 'info' for a mark, which is shown but not judged. */
type Status = Verdict | 'info'

export interface PageRow {
  label:  string
  status: Status
  kind:   ContinuityKind | null
  min:    number
  max:    number

  /** The worst per-step change over the median; null when unbounded. */
  ratio:  number
  worstT: number | null

  /** The window's samples, values[j] at time from + (j + 1) * dt. */
  values: number[]
}

/** A stretch of one section of one lap, in seconds. */
export interface PageBand {
  t0:      number
  t1:      number
  section: number
  loop:    number
}

export interface PageInput {
  slug:    string
  from:    number
  to:      number
  dt:      number
  steps:   number
  rows:    PageRow[]
  bands:   PageBand[]
  loops:   number[]
  signalT: number | null
}

export function renderPage (page: PageInput): string {
  const { plotWidth: pw, rowHeight: rh, labelWidth: pl, noteWidth } = CONFIG.tools.sweep
  const header                                                      = 20
  const footer                                                      = 22
  const width                                                       = pl + pw + noteWidth
  const height                                                      = header + page.rows.length * rh + footer
  const x                                                           = (t: number): number => pl + (t - page.from) / (page.to - page.from) * pw
  const jumps                                                       = page.rows.filter(r => r.status === 'jump')

  const svg: string[] = []
  svg.push(...bands(page, x, header, height - footer))
  svg.push(...page.loops.map(t => `<line class="lap" x1="${x(t).toFixed(1)}" x2="${x(t).toFixed(1)}" y1="${header}" y2="${height - footer}"/>`))
  if (page.signalT !== null)
    svg.push(`<line class="signal" x1="${x(page.signalT).toFixed(1)}" x2="${x(page.signalT).toFixed(1)}" y1="0" y2="${height - footer}"/>`,
             `<text class="signal-label" x="${(x(page.signalT) + 3).toFixed(1)}" y="${header - 6}">signal lost</text>`)

  page.rows.forEach((row, i) => {
    svg.push(...rowSvg(row, header + i * rh, x))
  })
  svg.push(...axis(page, x, height - footer))

  return [
    '<!doctype html>',
    '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>sweep ${esc(page.slug)}</title>`,
    `<style>${CSS}</style></head><body>`,
    `<h1>${esc(page.slug)} <span class="dim">sweep ${page.from}–${page.to} s at dt ${page.dt.toFixed(5)} (${page.steps} steps)</span></h1>`,
    `<p>${page.rows.length} channels, ${jumps.length} jump${jumps.length === 1 ? '' : 's'}. Each row is the channel's envelope per column (min to max), scaled to its own range. Bands alternate per section of a lap, labelled with its index; dashed lines mark a lap boundary, the solid line the start of signal loss.</p>`,
    jumps.length ? `<ul class="jumps">${jumps.map(j => `<li class="jump">${esc(j.label)}: ${fmt(j.ratio)} the median step, worst at ${(j.worstT ?? 0).toFixed(2)} s</li>`).join('')}</ul>` : '',
    `<svg viewBox="0 0 ${width} ${height}" width="${width}" role="img" aria-label="${esc(page.slug)} channels over time">`,
    ...svg,
    '</svg>',
    '</body></html>',
    '',
  ].join('\n')
}

function bands (page: PageInput, x: (t: number) => number, top: number, bottom: number): string[] {
  return page.bands.flatMap((b, i) => {
    const x0    = x(Math.max(b.t0, page.from))
    const x1    = x(Math.min(b.t1, page.to))
    const label = page.loops.length > 1 ? `${b.loop}.${b.section}` : `${b.section}`
    const out   = [ `<rect class="band-${i % 2}" x="${x0.toFixed(1)}" y="${top}" width="${Math.max(0, x1 - x0).toFixed(1)}" height="${bottom - top}"/>` ]
    if (x1 - x0 > 16)
      out.push(`<text class="section" x="${(x0 + 3).toFixed(1)}" y="${top - 6}">${esc(label)}</text>`)
    return out
  })
}

function rowSvg (row: PageRow, top: number, x: (t: number) => number): string[] {
  const { plotWidth: pw, rowHeight: rh, labelWidth: pl } = CONFIG.tools.sweep
  const colour                                           = COLOUR[row.status]
  const mid                                              = top + rh / 2
  const span                                             = row.max - row.min
  const y                                                = (v: number): number => top + 4 + (1 - (span > 0 ? (v - row.min) / span : 0.5)) * (rh - 8)
  const out: string[]                                    = []

  const d = span > 0 ? envelope(row.values, pw, y, pl) : `M${pl},${mid.toFixed(1)}L${pl + pw},${mid.toFixed(1)}`
  out.push(`<path class="c-${row.status}" d="${d}" stroke="${colour}" fill="${colour}"/>`)
  out.push(`<text class="l-${row.status}" x="${pl - 8}" y="${(mid + 4).toFixed(1)}" text-anchor="end">${esc(row.label)}</text>`)
  out.push(`<text class="note-${row.status}" x="${pl + pw + 10}" y="${(mid + 4).toFixed(1)}">${note(row)}</text>`)

  if (row.status === 'jump' && row.worstT !== null) {
    const wx = x(row.worstT).toFixed(1)
    out.push(`<line class="worst" x1="${wx}" x2="${wx}" y1="${top + 1}" y2="${top + rh - 1}"/>`)
  }
  return out
}

/**
 * The envelope of a series over `pw` columns starting at x = `left`: the max
 * along the top, the min back along the bottom. Each column covers its share
 * of the samples, never fewer than one, so every sample is in some column.
 */
function envelope (values: number[], pw: number, y: (v: number) => number, left: number): string {
  const n               = values.length
  const upper: string[] = []
  const lower: string[] = []
  for (let c = 0; c < pw; c++) {
    const i0 = Math.floor(c * n / pw)
    const i1 = Math.max(i0 + 1, Math.floor((c + 1) * n / pw))
    let lo = Infinity
    let hi = -Infinity
    for (let i = i0; i < i1 && i < n; i++) {
      lo = Math.min(lo, values[i])
      hi = Math.max(hi, values[i])
    }
    upper.push(`${c + left},${y(hi).toFixed(1)}`)
    lower.push(`${c + left},${y(lo).toFixed(1)}`)
  }
  return `M${upper.join('L')}L${lower.reverse().join('L')}Z`
}

function note (row: PageRow): string {
  if (row.status === 'info')
    return 'info'
  if (row.status === 'step')
    return 'step, not judged'

  const kind = row.kind === 'C0' ? ' (C0)' : ''
  if (row.status === 'jump')
    return `jump ${fmt(row.ratio)}${kind} at ${(row.worstT ?? 0).toFixed(2)} s`
  return `ok, ${fmt(row.ratio)}${kind}`
}

function axis (page: PageInput, x: (t: number) => number, y: number): string[] {
  const span          = page.to - page.from
  const raw           = span / 8
  const mag           = 10 ** Math.floor(Math.log10(raw))
  const step          = [ 1, 2, 5, 10 ].map(m => m * mag).find(s => s >= raw) ?? raw
  const out: string[] = []
  for (let t = Math.ceil(page.from / step) * step; t <= page.to + 1e-9; t += step)
    out.push(`<text class="tick" x="${x(t).toFixed(1)}" y="${y + 14}" text-anchor="middle">${+t.toFixed(3)} s</text>`)
  return out
}

const fmt = (r: number): string => r === Infinity || !Number.isFinite(r) ? 'unbounded' : `${r.toFixed(r < 10 ? 1 : 0)}x`

const esc = (s: string): string => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
