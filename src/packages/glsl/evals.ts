// Scene evaluations per pixel, counted by the shader itself.
//
// The number that decides what a raymarcher costs is how many times a pixel
// asks the scene for its distance: it is the same on every machine, which a
// frame time is not (docs/tooling.md). A journey puts `EVAL_TICK` first in each
// function that evaluates its scene (the map), and lists `WJH_EVALS` among its
// chunks. With nothing defined the tick is an empty macro and the program is
// the one it was. `withEvals` turns a program into its counting twin: it
// defines WJH_EVALS, so every tick adds one to `gEvals`, and replaces the
// picture with the count, R * 256 + G, in the first two channels of the scene
// target (`wjh probe --evals`, tools/wjh/commands/probe.ts, reads it back raw,
// before the effects and the film).

import { chunk } from './chunk'


/** What a program needs to be counted: `gEvals` and the `EVAL_TICK` statement. */
export const WJH_EVALS = chunk('evals/evals', /* glsl */`
#ifdef WJH_EVALS
highp float gEvals = 0.0;
#define EVAL_TICK gEvals += 1.0;
#else
#define EVAL_TICK
#endif
`)

const MAIN   = /\bvoid\s+main\s*\(/
const OUTPUT = /\bout\s+(?:highp\s+|mediump\s+)?vec4\s+(\w+)\s*;/

/**
 * The counting twin of a fragment source that lists `WJH_EVALS`, or the source
 * as it is where it has no tick or no `main`. `main` becomes `wjhMain`, and a
 * new `main` runs it and writes the count.
 */
export function withEvals (source: string): string {
  if (!source.includes('EVAL_TICK') || !MAIN.test(source))
    return source

  const out    = OUTPUT.exec(source)?.[1] ?? 'gl_FragColor'
  const lines  = source.split('\n')
  const first  = lines[0].startsWith('#version') ? 1 : 0
  const header = lines.slice(0, first)
  const body   = lines.slice(first).join('\n')
    .replace(MAIN, 'void wjhMain(')
  return [
    ...header,
    '#define WJH_EVALS',
    body,
    'void main() {',
    '  wjhMain();',
    '#ifdef WJH_PREMARCH',
    // The coarse pass of the pre-march keeps its seed in R and counts in float, in G.
    `  ${out} = vec4(${out}.x, gEvals, 0.0, 1.0);`,
    '#else',
    `  ${out} = vec4(floor(gEvals / 256.0) / 255.0, mod(gEvals, 256.0) / 255.0, 0.0, 1.0);`,
    '#endif',
    '}',
    '',
  ].join('\n')
}
