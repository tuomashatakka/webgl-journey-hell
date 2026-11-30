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

  /** Where the ray starts, and the most steps (a number, or a define's name). */
  t0:    string;
  steps: number | string;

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

/** The lines `make` gives for a value that is there, none for one that is not. */
function when<T> (value: T | undefined | false | '', make: (v: T) => string[]): string[] {
  return value ? make(value) : []
}

/** `n` spaces. */
const pad = (n: number): string => ' '.repeat(n)

/** Lines to text: the first as it is, the rest behind the margin. */
function lay (lines: readonly string[], { indent = 2 }: Layout): string {
  return lines.map((l, i) => i === 0 || l === '' ? l : pad(indent) + l).join('\n')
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

/** A caller's block, dedented and pushed `depth` levels in. */
function nest (text: string, depth: number, tab: number): string[] {
  return dedent(text).map(l => l ? pad(depth * tab) + l : l)
}

/** `, params` where there are any. */
const more = (params: string): string => params ? `, ${params}` : ''

/** A 0..1 clamp: `clamp`, or the name of a saturate. */
const clamped = (fn: string, value: string): string => fn === 'clamp' ? `clamp(${value}, 0.0, 1.0)` : `${fn}(${value})`

/** A surface normal from four taps on a tetrahedron (Iñigo Quílez's): vec3 name(vec3 p, float t). */
export function normalTetra ({ name = 'calcNormal', map, p = 'p', eps, params = 'float t', mapArgs = '', read = '', unitWeights = false, ...layout }: NormalOptions): string {
  const tab  = layout.tab ?? 2
  const taps = [ 'xyy', 'yyx', 'yxy', 'xxx' ]
  const at   = unitWeights ? 'k' : 'e'
  const call = (s: string) => `${at}.${s} * ${map}(${p} + ${at}.${s}${unitWeights ? ' * e' : ''}${mapArgs})${read}`
  return lay([
    `vec3 ${name}(vec3 ${p}${more(params)}) {`,
    ...unitWeights
      ? [ `${pad(tab)}float e = ${eps};`, `${pad(tab)}vec2  k = vec2(1.0, -1.0);` ]
      : [ `${pad(tab)}vec2 e = vec2(1.0, -1.0) * ${eps};` ],
    `${pad(tab)}return normalize(`,
    ...taps.map((s, i) => `${pad(2 * tab)}${call(s)}${i < 3 ? ' +' : ');'}`),
    '}',
  ], layout)
}

/**
 * The same normal with its four taps in a loop: written out they are four
 * inlined copies of the map, and a driver that links the loop will not link
 * the copies (skybridges, on an Adreno 722).
 */
export function normalLoop ({ name = 'normalAt', map, p = 'p', eps, params = 'float t', ...layout }: NormalOptions): string {
  const tab = layout.tab ?? 2
  const s   = (n: number) => pad(n * tab)
  return lay([
    `vec3 ${name}(vec3 ${p}${more(params)}) {`,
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
  const tab = layout.tab ?? 2
  const s   = (n: number) => pad(n * tab)
  return lay([
    `float ${name}(vec3 ${p}, vec3 n${more(params)}) {`,
    `${s(1)}float occ = 0.0, sca = 1.0;`,
    `${s(1)}for (int i = 0; i < ${taps}; i++) {`,
    `${s(2)}float h = ${first} + ${spacing} * float(i);`,
    `${s(2)}occ += (h - ${map}(${p} + n * h${mapArgs})${read}) * sca;`,
    `${s(2)}sca *= ${falloff};`,
    `${s(1)}}`,
    `${s(1)}return ${clamped(clamp, `1.0 - ${gain} * occ${tail}`)};`,
    '}',
  ], layout)
}

/** iq's soft shadow: the closest the ray came to anything, over the distance it had gone. */
export function softShadow (o: ShadowOptions): string {
  const { name = 'softShadow', map, params = 'vec3 ro, vec3 rd', ro = 'ro', rd = 'rd', mapArgs = '', read = '', clamp = 'clamp' } = o
  const tab                                                                                                                       = o.tab ?? 2
  const s                                                                                                                         = (n: number) => pad(n * tab)
  const brk                                                                                                                       = (cond: string, then = '') => `${s(2)}if (${cond}) ${then ? `{ ${then} break; }` : 'break;'}`
  return lay([
    `float ${name}(${params}) {`,
    `${s(1)}float res = 1.0;`,
    `${s(1)}float t = ${o.t0};`,
    `${s(1)}for (int i = 0; i < ${o.steps}; i++) {`,
    ...when(o.cap, c => [ brk(c) ]),
    ...when(o.lod, c => [ brk(`float(i) >= ${c}`, o.lodBreak) ]),
    ...when(o.before, c => [ brk(c) ]),
    `${s(2)}float h = ${map}(${ro} + ${rd} * t${mapArgs})${read};`,
    ...when(o.hard, c => [ `${s(2)}if (${c}) return 0.0;` ]),
    `${s(2)}res = min(res, ${o.k} * h / t);`,
    `${s(2)}t += clamp(h, ${o.hmin}, ${o.hmax});`,
    ...when(o.after, c => [ brk(c) ]),
    `${s(1)}}`,
    `${s(1)}return ${clamped(clamp, 'res')};`,
    '}',
  ], o)
}

/** `if (dist < eps)` and what it does: a bare break, one line, or a block. */
function hitTest (o: MarchOptions, dist: string): string[] {
  const tab  = o.tab ?? 2
  const test = `${pad(tab)}if (${dist} < ${o.eps})`
  const body = dedent(o.hit ?? '')
  const exit = o.exit === false ? [] : [ 'break;' ]
  if (!body.length)
    return [ `${test} break;` ]
  if (body.length === 1)
    return [ `${test} { ${[ body[0], ...exit ].join(' ')} }` ]
  return [ `${test} {`, ...[ ...body, ...exit ].map(l => pad(2 * tab) + l), `${pad(tab)}}` ]
}

/** The field's variable and the scalar distance read off it. */
function fieldOf (o: MarchOptions) {
  const { name = 'd', type = 'float', declared = false, dist = name } = o.field ?? {}
  return { name, type, declared, dist }
}

/** Everything up to the hit test: the start, the loop's head, its breaks, the position and the evaluation. */
function loopHead (o: MarchOptions): string[] {
  const { map, mapArgs = '', ro = 'ro', rd = 'rd', t = 't', p } = o
  const { name, type, declared }                                = fieldOf(o)
  const in1                                                     = pad(o.tab ?? 2)
  const at                                                      = ro ? `${ro} + ${rd} * ${t}` : `${rd} * ${t}`
  return [
    ...when(o.t0, v => [ `float ${t} = ${v};` ]),
    `for (int i = 0; i < ${o.steps}; i++) {`,
    ...when(o.cap, c => [ `${in1}if (${c}) break;` ]),
    ...when(o.lod, c => [ `${in1}if (float(i) >= ${c}) ${o.lodBreak ? `{ ${o.lodBreak} break; }` : 'break;'}` ]),
    ...when(p, v => [ `${in1}${o.pDeclared ? '' : 'vec3 '}${v} = ${at};` ]),
    `${in1}${declared ? '' : `${type} `}${name} = ${map}(${p ?? at}${mapArgs});`,
  ]
}

/**
 * The sphere-tracing loop every raymarcher has, with each journey's numbers as
 * parameters: where it starts, how many steps, how close is a hit (a fixed
 * distance or a cone that widens with range), how far each step goes, how far
 * is too far. It emits the loop (and, where the site wants it, `float t = t0;`
 * before it and a rescue after); what the hit means and what the site declares
 * around it stay the site's.
 */
export function march (o: MarchOptions): string {
  const tab = o.tab ?? 2
  const t   = o.t ?? 't'
  const far = `${pad(tab)}if (${t} > ${o.tMax}) break;`
  return lay([
    ...loopHead(o),
    ...when(o.onStep, v => nest(v, 1, tab)),
    ...hitTest(o, fieldOf(o).dist),
    ...when(o.beforeStep, v => nest(v, 1, tab)),
    ...o.farFirst ? [ far ] : [],
    ...o.advance ? nest(o.advance, 1, tab) : [ `${pad(tab)}${t} += ${o.step};` ],
    ...o.farFirst ? [] : [ far ],
    '}',
    ...when(o.rescue, r => [ `if (${r.when}) ${r.then}` ]),
  ], o)
}
