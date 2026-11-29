// Compares two probe outputs (`wjh probe <slug> --json`) row by row: the label,
// the luminance statistics and every uniform, per instant. Prints each row that
// differs and exits 1 when any does. The probe-diff job in CI runs it on the
// merge-base's render against HEAD's, on the same browser in the same job.
//
//   bun tools/probe-diff.ts base.json head.json

import { readFileSync } from 'node:fs'


const [ basePath, headPath ] = process.argv.slice(2)

if (!basePath || !headPath) {
  console.error('usage: bun tools/probe-diff.ts <base.json> <head.json>')
  process.exit(2)
}

const base = JSON.parse(readFileSync(basePath, 'utf8')) as Row[]
const head = JSON.parse(readFileSync(headPath, 'utf8')) as Row[]

let changed = 0
const instants = [ ...new Set([ ...base.map(r => r.t), ...head.map(r => r.t) ]) ].sort((a, b) => a - b)
for (const t of instants) {
  const was = base.find(r => r.t === t)
  const now = head.find(r => r.t === t)
  const why = rowDiff(was, now)
  if (!why.length)
    continue
  changed += 1
  console.log(`  t=${String(t).padStart(6)}  ${why.join('  ')}`)
}

console.log(changed ? `${changed} of ${instants.length} instants changed` : `all ${instants.length} instants identical`)
process.exit(changed ? 1 : 0)

interface Row {
  t:         number
  label:     string
  mean:      number
  dark:      number
  blown:     number
  uniforms?: Record<string, unknown>
}

function rowDiff (was: Row | undefined, now: Row | undefined): string[] {
  if (!was || !now)
    return [ was ? 'only in base' : 'only in head' ]

  const why: string[] = []
  if (was.label !== now.label)
    why.push(`label "${was.label}" -> "${now.label}"`)
  for (const k of [ 'mean', 'dark', 'blown' ] as const)
    if (was[k] !== now[k])
      why.push(`${k} ${was[k]} -> ${now[k]}`)

  const keys  = [ ...new Set([ ...Object.keys(was.uniforms ?? {}), ...Object.keys(now.uniforms ?? {}) ]) ]
  const moved = keys.filter(k => JSON.stringify(was.uniforms?.[k]) !== JSON.stringify(now.uniforms?.[k]))
  if (moved.length)
    why.push(`uniforms ${moved.join(',')}`)
  return why
}
