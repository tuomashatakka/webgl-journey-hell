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

/** How far a receding surface may stretch the step: the slope the extrapolation is held under (four clear radii). */
const RELAX_SLOPE = '0.5'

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

  /**
   * In place of `step`: the auto-relaxed step. The value is the part of the
   * field that is a clear radius (what `step` would multiply it by). See
   * `relaxHead`.
   */
  relax?: string;

  /** The far plane; tested after the step, or before it with `farFirst`. */
  tMax:      string;
  farFirst?: boolean;

  /** After the loop, `if (when) then`: the rescue for a ray that ran out of steps. */
  rescue?: { when: string, then: string };

  /**
   * The primary march of a raymarcher with a pre-march (𐕣/glsl/premarch, which
   * the program lists; needs `t0`): the ray starts at the coarse pass's seed
   * (`WJH_T0`), and the coarse build (`WJH_PREMARCH`) marches this ray's cone
   * instead and writes where it is proven safe. `lipschitz` is how much faster
   * than a distance the field may grow, as spelled (the reciprocal of the
   * undershoot its own step needs; default 1.0, a field that never reports
   * more than the distance). See `seedBlock`.
   */
  seed?: { lipschitz?: string };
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

/**
 * The coarse pass's march, in place of the loop (`WJH_PREMARCH`): a sphere trace
 * along the centre ray of a cell of pixels that stops where it can no longer
 * promise that every ray of the cell's cone is as clear as it is, and writes
 * that `t` (R; the evaluations it took go in G, under WJH_EVALS).
 *
 * Why the seed is conservative. Let `a` be the cone's angle: the largest angle
 * between the centre ray and a ray of the cell (half the diagonal of the cell,
 * from the derivatives of `rd`). A ray of the cone, `s` along it, is at most
 * `a * s` from the centre ray's point at `s`. At a sample `t_i` the field says
 * `d_i`, and the ball of radius `r = d_i / lipschitz` around the sample is
 * empty (the field is `lipschitz`-Lipschitz). The coarse ray advances by
 * `k * r` (`k` = `uSeedCell.z`, under 1), so a cone ray at the end of that step
 * is within `a * (t_i + k * r) + k * r` of the sample, and it is `eps` clear of
 * everything while that is at most `r - eps`: which is the test, with the
 * safety `uSeedCell.y` on the cone and `eps` (the full march's own hit
 * distance, at `t_i`): `r * (1 - k * (1 + a)) >= safety * (a * t_i + eps)`.
 * Each step that passes therefore clears its stretch of the whole cone. Where
 * the test fails the march stops at `t_i`, and for every `s <= t_i` every ray of
 * the cone is in empty space with no hit within `eps` of it, so the full march
 * could not have stopped before `t_i`: starting it there skips only steps it
 * would have taken through air. A surface that leans away needs no term of its
 * own: the clearance along the ray shrinks at the rate it leans, which fails
 * the test sooner by that rate. A ray that never fails (it escaped, or ran out
 * of steps) is seeded where it got to, a stretch that is just as clear.
 */
function seedBlock (o: MarchOptions): string[] {
  const { map, mapArgs = '', ro = 'ro', rd = 'rd', t = 't' } = o
  const { name, type, dist }                                 = fieldOf(o)
  const in1                                                  = pad(o.tab ?? 2)
  const at                                                   = ro ? `${ro} + ${rd} * ${t}` : `${rd} * ${t}`
  const steps                                                = o.steps
  return [
    '#ifdef WJH_PREMARCH',
    `float wjhCone = 0.5 * length(vec2(length(dFdx(${rd})), length(dFdy(${rd}))));`,
    `for (int j = 0; j < ${steps}; j++) {`,
    `${in1}${type} ${name} = ${map}(${at}${mapArgs});`,
    `${in1}float wjhD = ${dist} / ${o.seed?.lipschitz ?? '1.0'};`,
    `${in1}if (wjhD * (1.0 - uSeedCell.z * (1.0 + wjhCone)) < uSeedCell.y * (wjhCone * ${t} + ${o.eps})) break;`,
    `${in1}${t} += uSeedCell.z * wjhD;`,
    `${in1}if (${t} > ${o.tMax}) break;`,
    '}',
    `gl_FragColor = vec4(min(${t}, ${o.tMax}), 0.0, 0.0, 1.0);`,
    'return;',
    '#endif',
  ]
}

/**
 * The auto-relaxed march (after Balint and Valasek, 2018): the step that lands
 * where the next clear ball would just touch this one, if the surface goes on
 * as the last two samples say. The slope `m` is how fast the clear radius `d`
 * changes along the ray (-1 head on, 0 alongside, above it receding), so the
 * step is `2 d / (1 - m)`: the plain march's head on, twice it along a wall,
 * which is where a plain march spends its budget.
 *
 * Nothing is taken on trust. Where two balls in a row do not overlap the stretch
 * between them was not proven clear, so the ray goes back to the edge of the
 * first and steps plainly from there. Every ray therefore walks through
 * overlapping empty balls, exactly what the plain march promises, and a field
 * that jumps (an early-out bound) costs a step rather than a surface. A plain
 * step is never taken back, so a ray that starts inside something hits it.
 *
 * Not for a march whose steps carry something (`onStep`): the samples are not
 * evenly spaced, and some are taken back.
 */
function relaxHead (o: MarchOptions, dist: string): string[] {
  const { t = 't', relax } = o
  const [ in1, in2 ]       = [ pad(o.tab ?? 2), pad(2 * (o.tab ?? 2)) ]
  return [
    `${in1}float wjhD = ${dist} * ${relax};`,
    `${in1}if (wjhS > wjhR + max(wjhD, 0.0)) {`,
    `${in2}${t} += wjhR - wjhS;`,
    `${in2}wjhS = wjhR;`,
    `${in2}wjhM = -1.0;`,
    `${in2}continue;`,
    `${in1}}`,
  ]
}

/** The relaxed march's step, and its far plane: past it by what has been proven clear, not by what was guessed. */
function relaxStep (o: MarchOptions): string[] {
  const { t = 't' } = o
  const in1         = pad(o.tab ?? 2)
  return [
    `${in1}if (wjhS > 0.0) wjhM = mix(wjhM, clamp((wjhD - wjhR) / wjhS, -1.0, ${RELAX_SLOPE}), 0.5);`,
    `${in1}wjhR = wjhD;`,
    `${in1}wjhS = 2.0 * wjhD / (1.0 - wjhM);`,
    `${in1}if (${t} + wjhR > ${o.tMax}) { ${t} += wjhR; break; }`,
    `${in1}${t} += wjhS;`,
  ]
}

/** The plain march's step (or the site's own `advance`), with the far plane before or after it. */
function plainStep (o: MarchOptions): string[] {
  const { t = 't', tab = 2 } = o
  const far                  = `${pad(tab)}if (${t} > ${o.tMax}) break;`
  const step                 = o.advance ? nest(o.advance, 1, tab) : [ `${pad(tab)}${t} += ${o.step};` ]
  return o.farFirst ? [ far, ...step ] : [ ...step, far ]
}

/** Everything up to the hit test: the start, the loop's head, its breaks, the position and the evaluation. */
function loopHead (o: MarchOptions): string[] {
  const { map, mapArgs = '', ro = 'ro', rd = 'rd', t = 't', p } = o
  const { name, type, declared }                                = fieldOf(o)
  const in1                                                     = pad(o.tab ?? 2)
  const at                                                      = ro ? `${ro} + ${rd} * ${t}` : `${rd} * ${t}`
  return [
    ...when(o.t0, v => [ `float ${t} = ${o.seed ? `WJH_T0(${v})` : v};` ]),
    ...o.seed ? seedBlock(o) : [],
    ...when(o.relax, () => [ 'float wjhR = 0.0, wjhS = 0.0, wjhM = -1.0;' ]),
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
  return lay([
    ...loopHead(o),
    ...when(o.relax, () => relaxHead(o, fieldOf(o).dist)),
    ...when(o.onStep, v => nest(v, 1, tab)),
    ...hitTest(o, fieldOf(o).dist),
    ...when(o.beforeStep, v => nest(v, 1, tab)),
    ...o.relax ? relaxStep(o) : plainStep(o),
    '}',
    ...when(o.rescue, r => [ `if (${r.when}) ${r.then}` ]),
  ], o)
}
