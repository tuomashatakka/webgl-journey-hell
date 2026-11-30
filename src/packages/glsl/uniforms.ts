// A journey's uniforms, declared once.
//
//   const BLOCK = uniformBlock({ uCam: vec4(), uSecA: vec4(3), uSeam: audio(float()) })
//
//   BLOCK.glsl                      // 'uniform vec4 uCam;\nuniform vec4 uSecA[3];\n', interpolated into the shader
//   const u: Uniforms<typeof BLOCK> = BLOCK.create()   // what the simulation fills, in place, every frame
//
// One object declares both sides, so the shader and the simulation cannot
// drift: a misspelt key or a short vector is a tsc error, and a uniform the
// shader declares is one the simulation emits. Values stay plain
// `number | number[]` (a Float32Array would serialise as an object in the probe
// JSON), and the schema's key order is the emit order. A key only the
// soundtrack reads carries an `audio` tag: it is emitted and never declared.

const WIDTH = { float: 1, vec2: 2, vec3: 3, vec4: 4 }

type Kind = keyof typeof WIDTH

export interface Field<K extends Kind = Kind, N extends number = number> {
  kind:  K;
  count: N;
  audio: boolean;
}

type Tuple2 = [ number, number ]
type Tuple3 = [ number, number, number ]
type Tuple4 = [ number, number, number, number ]

/** The value a field holds: a scalar, a vector of exactly its width, or a flat array for a run of them. */
type Value<F extends Field> =
  F extends Field<'float'> ? number
  : F extends Field<'vec2', 1> ? Tuple2
  : F extends Field<'vec3', 1> ? Tuple3
  : F extends Field<'vec4', 1> ? Tuple4
  : number[]

export interface UniformBlock<S extends Record<string, Field>> {
  readonly schema: S;

  /** The declarations, one per line, in schema order; the audio-only keys are left out. */
  readonly glsl: string;

  /** A zeroed set of values in schema order, to be allocated once and filled in place. */
  create(): Uniforms<UniformBlock<S>>;
}

/** What a simulation fills for a block. */
export type Uniforms<B> = B extends UniformBlock<infer S> ? {[K in keyof S]: Value<S[K]> } : never

export const float = (): Field<'float', 1> => ({ kind: 'float', count: 1, audio: false })

export function vec2<N extends number = 1> (count?: N): Field<'vec2', N> {
  return { kind: 'vec2', count: count ?? 1 as N, audio: false }
}

export function vec3<N extends number = 1> (count?: N): Field<'vec3', N> {
  return { kind: 'vec3', count: count ?? 1 as N, audio: false }
}

export function vec4<N extends number = 1> (count?: N): Field<'vec4', N> {
  return { kind: 'vec4', count: count ?? 1 as N, audio: false }
}

/** A key only the soundtrack reads: emitted with the others, declared by no shader. */
export function audio<F extends Field> (field: F): F {
  return { ...field, audio: true }
}

function declaration (name: string, field: Field): string {
  return `uniform ${field.kind} ${name}${field.count > 1 ? `[${field.count}]` : ''};`
}

export function uniformBlock<S extends Record<string, Field>> (schema: S): UniformBlock<S> {
  const names = Object.keys(schema)
  return {
    schema,
    glsl: names.filter(name => !schema[name].audio).map(name => declaration(name, schema[name]))
      .join('\n'),

    create () {
      const out: Record<string, number | number[]> = {}
      for (const name of names) {
        const { kind, count } = schema[name]
        out[name]             = kind === 'float' ? 0 : Array.from({ length: WIDTH[kind] * count }, () => 0)
      }
      return out as Uniforms<UniformBlock<S>>
    },
  }
}

// Filling a vector in place: no array is made per frame.

export function set2 (out: number[], x: number, y: number): void {
  out[0] = x
  out[1] = y
}

export function set3 (out: number[], x: number, y: number, z: number): void {
  out[0] = x
  out[1] = y
  out[2] = z
}

export function set4 (out: number[], x: number, y: number, z: number, w: number): void {
  out[0] = x
  out[1] = y
  out[2] = z
  out[3] = w
}

/** `src`'s first three components into `out`. */
export function copy3 (out: number[], src: readonly number[]): void {
  set3(out, src[0], src[1], src[2])
}
