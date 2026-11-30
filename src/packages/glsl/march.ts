// The raymarch kit: the functions every raymarched journey writes around its
// own distance field, as generators. GLSL ES 1.00 has no function pointers, so
// each takes the name of the journey's map function and emits a copy for it,
// as `valueNoise2('hash21')` does for a hash. Numbers and expressions are
// passed as the strings they are spelled with, so a generated function is the
// journey's own, byte for byte or token for token (tools/shader-digest.ts and
// the probe hold them to that).
//
// The output starts at its first keyword; later lines are indented by `indent`
// spaces (the margin the template puts the call at, default 2) and nest by
// `tab` (default 2). An expression that is a sum or a quotient is parenthesised
// by whoever passes it where it is multiplied:
//
//   ${normalTetra({ map: 'mapScene', eps: '(0.0015 + 0.0016 * t)' })}
//
// Caller text that spans lines (a hook, a hit) is dedented and re-indented to
// the loop body.

/** Where a generator's text goes, and how it nests. */
interface Layout {

  /** Spaces before every line but the first (default 2). */
  indent?: number;

  /** Spaces per nesting level (default 2). */
  tab?: number;
}

export interface NormalOptions extends Layout {

  /** The function's name (default calcNormal). */
  name?: string;

  /** The distance function. */
  map: string;

  /** The position parameter's name (default p). */
  p?: string;

  /** The finite-difference step as spelled, after `vec2(1.0, -1.0) *`; parenthesise a sum. */
  eps: string;

  /** The parameters after the position (default `float t`, the hit distance, which `eps` may use). */
  params?: string;

  /** Arguments after the position in every call of `map`, with their comma (` , x` as ', x'). */
  mapArgs?: string;

  /** What is read off a call's result (`.x` for a vec2 map). */
  read?: string;

  /**
   * The step as one float with unit-length weights (`k.xyy * map(p + k.xyy * e)`,
   * which is not the same rounding as weights of length e).
   */
  unitWeights?: boolean;
}

export interface OcclusionOptions extends Layout {

  /** The function's name (default calcAO). */
  name?: string;

  /** The distance function. */
  map: string;

  /** The position parameter's name (default p). */
  p?: string;

  /** Samples along the normal (a number, or a define's name), and where the first one is. */
  taps:  number | string;
  first: string;

  /** Spacing between samples, how fast each counts for less, and the result's gain. */
  spacing: string;
  falloff: string;
  gain:    string;

  /** Multiplied onto the sum after the gain (` * (5.0 / float(AO_STEPS))`). */
  tail?: string;

  /** Parameters after the normal, and arguments after the position in each call of `map`. */
  params?:  string;
  mapArgs?: string;

  /** What is read off a call's result. */
  read?: string;

  /** `clamp` (the default) or the name of a one-argument saturate. */
  clamp?: string;
}

export interface ShadowOptions extends Layout {

  /** The function's name (default softShadow). */
  name?: string;

  /** The distance function. */
  map: string;

  /** The parameters, with the ray's origin and direction first (default `vec3 ro, vec3 rd`). */
  params?: string;

  /** The origin's and the direction's names in `params` (defaults ro and rd). */
  ro?: string;
  rd?: string;

  /** Arguments after the position in each call of `map`, and what is read off the result. */
  mapArgs?: string;
  read?:    string;

  /** Where the ray starts, and the most steps. */
  t0:    string;
  steps: number;

  /** The penumbra's sharpness, as spelled. */
  k: string;

  /** The smallest and the largest step. */
  hmin: string;
  hmax: string;

  /** Leaves the loop before it samples (`t > maxd`). */
  before?: string;

  /** Returns 0 outright when the field says this (`h < 0.003`). */
  hard?: string;

  /** Leaves the loop after stepping (`res < 0.02 || t > 70.0`). */
  after?: string;

  /** An early break on the heavy switch or the quality ladder, as `march` has them. */
  cap?:      string;
  lod?:      string;
  lodBreak?: string;

  /** `clamp` (the default) or the name of a one-argument saturate. */
  clamp?: string;
}

export interface MarchOptions extends Layout {

  /** The distance function and what follows the position in each call (', 0.0'). */
  map:      string;
  mapArgs?: string;

  /** The ray: its origin (empty for a ray from the origin), direction and the distance walked. */
  ro?: string;
  rd?: string;
  t?:  string;

  /** The start: declares `float t = t0;` before the loop. Omit where the site declares it. */
  t0?: string;

  /** The loop's bound as spelled ('110', 'RM_STEPS'). */
  steps: string;

  /** Heavy-only cap (`uHeavy < 0.5 && i >= 50`) and the quality ladder (`lodSteps(110.0)`); `lodBreak` runs before that break. */
  cap?:      string;
  lod?:      string;
  lodBreak?: string;

  /** The position as a variable (`p`), declared in the loop unless `declared` says it already is. */
  p?:         string;
  pDeclared?: boolean;

  /** What the field returns: its variable, its type, whether the site declared it, and the scalar distance read off it. */
  field?: { name?: string, type?: string, declared?: boolean, dist?: string };

  /** Statements after the evaluation, before the hit test (the steam and the god rays). */
  onStep?: string;

  /** The hit threshold as spelled. */
  eps: string;

  /** Statements when it hits; the loop then breaks unless `exit` is false. */
  hit?:  string;
  exit?: boolean;

  /** Statements between the hit test and the step. */
  beforeStep?: string;

  /** The step as `t += step`, or the statements that advance `t` themselves. */
  step?:    string;
  advance?: string;

  /** The far plane; tested after the step, or before it with `farFirst`. */
  tMax:      string;
  farFirst?: boolean;

  /** After the loop, `if (when) then`: the rescue for a ray that ran out of steps. */
  rescue?: { when: string, then: string };
}

const SPACE = ' '

/** Lines to text: the first as it is, the rest behind the margin. */
function lay (lines: readonly string[], { indent = 2 }: Layout): string {
  const margin = SPACE.repeat(indent)
  return lines.map((l, i) => i === 0 || l === '' ? l : margin + l).join('\n')
}

/** A caller's block as lines with its common indent removed and blank ends dropped. */
function dedent (text: string): string[] {
  const lines = text.split('\n')
  while (lines.length && !lines[0].trim())
    lines.shift()
  while (lines.length && !lines[lines.length - 1].trim())
    lines.pop()

  const least = Math.min(...lines.filter(l => l.trim()).map(l => l.length - l.trimStart().length))
  return lines.map(l => l.slice(Number.isFinite(least) ? least : 0).trimEnd())
}

/** Lines pushed `depth` levels in. */
function nest (lines: readonly string[], depth: number, unit = 2): string[] {
  return lines.map(l => l ? SPACE.repeat(depth * unit) + l : l)
}

/** A surface normal from four taps on a tetrahedron (Iñigo Quílez's): vec3 name(vec3 p, float t). */
export function normalTetra ({ name = 'calcNormal', map, p = 'p', eps, params = 'float t', mapArgs = '', read = '', unitWeights = false, ...layout }: NormalOptions): string {
  const u = layout.tab ?? 2
  const [ a, b, c, d ] = [ 'xyy', 'yyx', 'yxy', 'xxx' ]
  const call = (off: string) => `${map}(${p} + ${off}${mapArgs})${read}`
  const head = `vec3 ${name}(vec3 ${p}${params ? `, ${params}` : ''}) {`
  if (unitWeights)
    return lay([
      head,
      `${SPACE.repeat(u)}float e = ${eps};`,
      `${SPACE.repeat(u)}vec2  k = vec2(1.0, -1.0);`,
      `${SPACE.repeat(u)}return normalize(`,
      ...[ a, b, c, d ].map((s, i) => `${SPACE.repeat(2 * u)}k.${s} * ${call(`k.${s} * e`)}${i < 3 ? ' +' : ');'}`),
      '}',
    ], layout)
  return lay([
    head,
    `${SPACE.repeat(u)}vec2 e = vec2(1.0, -1.0) * ${eps};`,
    `${SPACE.repeat(u)}return normalize(`,
    ...[ a, b, c, d ].map((s, i) => `${SPACE.repeat(2 * u)}e.${s} * ${call(`e.${s}`)}${i < 3 ? ' +' : ');'}`),
    '}',
  ], layout)
}

/**
 * The same normal with its four taps in a loop: written out they are four
 * inlined copies of the map, and a driver that links the loop will not link
 * the copies (skybridges, on an Adreno 722).
 */
export function normalLoop ({ name = 'normalAt', map, p = 'p', eps, params = 'float t', ...layout }: NormalOptions): string {
  const u = layout.tab ?? 2
  const s = (n: number) => SPACE.repeat(n * u)
  return lay([
    `vec3 ${name}(vec3 ${p}${params ? `, ${params}` : ''}) {`,
    `${s(1)}float e = ${eps};`,
    `${s(1)}vec3 n = vec3(0.0);`,
    `${s(1)}for (int i = 0; i < 4; i++) {`,
    `${s(2)}vec3 k = i == 0 ? vec3(1.0, -1.0, -1.0) : i == 1 ? vec3(-1.0, -1.0, 1.0) : i == 2 ? vec3(-1.0, 1.0, -1.0) : vec3(1.0);`,
    `${s(2)}n += k * ${map}(${p} + k * e);`,
    `${s(1)}}`,
    `${s(1)}return normalize(n);`,
    '}',
  ], layout)
}

/** Ambient occlusion from `taps` distance samples along the normal: float name(vec3 p, vec3 n). */
export function occlusion ({ name = 'calcAO', map, p = 'p', taps, first, spacing, falloff, gain, tail = '', params = '', mapArgs = '', read = '', clamp = 'clamp', ...layout }: OcclusionOptions): string {
  const u = layout.tab ?? 2
  const s = (n: number) => SPACE.repeat(n * u)
  return lay([
    `float ${name}(vec3 ${p}, vec3 n${params ? `, ${params}` : ''}) {`,
    `${s(1)}float occ = 0.0, sca = 1.0;`,
    `${s(1)}for (int i = 0; i < ${taps}; i++) {`,
    `${s(2)}float h = ${first} + ${spacing} * float(i);`,
    `${s(2)}occ += (h - ${map}(${p} + n * h${mapArgs})${read}) * sca;`,
    `${s(2)}sca *= ${falloff};`,
    `${s(1)}}`,
    clamp === 'clamp' ? `${s(1)}return clamp(1.0 - ${gain} * occ${tail}, 0.0, 1.0);` : `${s(1)}return ${clamp}(1.0 - ${gain} * occ${tail});`,
    '}',
  ], layout)
}

/** iq's soft shadow: the closest the ray came to anything, over the distance it had gone. */
export function softShadow ({ name = 'softShadow', map, params = 'vec3 ro, vec3 rd', ro = 'ro', rd = 'rd', mapArgs = '', read = '', t0, steps, k, hmin, hmax, before, hard, after, cap, lod, lodBreak = '', clamp = 'clamp', ...layout }: ShadowOptions): string {
  const u    = layout.tab ?? 2
  const s    = (n: number) => SPACE.repeat(n * u)
  const brk  = (cond: string, then = '') => `${s(2)}if (${cond}) ${then ? `{ ${then} break; }` : 'break;'}`
  const lines = [
    `float ${name}(${params}) {`,
    `${s(1)}float res = 1.0;`,
    `${s(1)}float t = ${t0};`,
    `${s(1)}for (int i = 0; i < ${steps}; i++) {`,
    ...cap ? [ brk(cap) ] : [],
    ...lod ? [ brk(`float(i) >= ${lod}`, lodBreak) ] : [],
    ...before ? [ brk(before) ] : [],
    `${s(2)}float h = ${map}(${ro} + ${rd} * t${mapArgs})${read};`,
    ...hard ? [ `${s(2)}if (${hard}) return 0.0;` ] : [],
    `${s(2)}res = min(res, ${k} * h / t);`,
    `${s(2)}t += clamp(h, ${hmin}, ${hmax});`,
    ...after ? [ brk(after) ] : [],
    `${s(1)}}`,
    clamp === 'clamp' ? `${s(1)}return clamp(res, 0.0, 1.0);` : `${s(1)}return ${clamp}(res);`,
    '}',
  ]
  return lay(lines, layout)
}

/**
 * The sphere-tracing loop every raymarcher has, with each journey's numbers as
 * parameters: where it starts, how many steps, how close is a hit (a fixed
 * distance or a cone that widens with range), how far each step goes, how far
 * is too far. It emits the loop (and, where the site wants it, `float t = t0;`
 * before it and a rescue after); what the hit means and what the site declares
 * around it stay the site's.
 */
export function march ({ map, mapArgs = '', ro = 'ro', rd = 'rd', t = 't', t0, steps, cap, lod, lodBreak = '', p, pDeclared = false, field = {}, onStep, eps, hit = '', exit = true, beforeStep, step, advance, tMax, farFirst = false, rescue, ...layout }: MarchOptions): string {
  const u = layout.tab ?? 2
  const { name = 'd', type = 'float', declared = false, dist = name } = field
  const at  = ro ? `${ro} + ${rd} * ${t}` : `${rd} * ${t}`
  const in1 = SPACE.repeat(u)
  const far = `${in1}if (${t} > ${tMax}) break;`

  const hitLines = hit.trim() ? dedent(hit) : []
  const test     = `if (${dist} < ${eps})`
  const hitTest  = !hitLines.length ? [ `${in1}${test} break;` ]
    : hitLines.length === 1 ? [ `${in1}${test} { ${hitLines[0]}${exit ? ' break;' : ''} }` ]
      : [ `${in1}${test} {`, ...nest([ ...hitLines, ...exit ? [ 'break;' ] : [] ], 2, u), `${in1}}` ]

  return lay([
    ...t0 === undefined ? [] : [ `float ${t} = ${t0};` ],
    `for (int i = 0; i < ${steps}; i++) {`,
    ...cap ? [ `${in1}if (${cap}) break;` ] : [],
    ...lod ? [ `${in1}if (float(i) >= ${lod}) ${lodBreak ? `{ ${lodBreak} break; }` : 'break;'}` ] : [],
    ...p ? [ `${in1}${pDeclared ? '' : 'vec3 '}${p} = ${at};` ] : [],
    `${in1}${declared ? '' : `${type} `}${name} = ${map}(${p ?? at}${mapArgs});`,
    ...onStep ? nest(dedent(onStep), 1, u) : [],
    ...hitTest,
    ...beforeStep ? nest(dedent(beforeStep), 1, u) : [],
    ...farFirst ? [ far ] : [],
    ...advance ? nest(dedent(advance), 1, u) : [ `${in1}${t} += ${step};` ],
    ...farFirst ? [] : [ far ],
    '}',
    ...rescue ? [ `if (${rescue.when}) ${rescue.then}` ] : [],
  ], layout)
}
