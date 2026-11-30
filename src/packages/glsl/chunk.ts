// A piece of GLSL that knows what it needs: the unit `𑁦/glsl/program` assembles.
//
//   export const HASH21 = chunk('hash/hash21', `float hash21 (vec2 p) { ... }`)
//   export const POST   = chunk('post/post', `...postGrain (...) uses hash21...`, [ HASH21 ])
//
// `toString()` is the source, so `${HASH21}` interpolates byte for byte into a
// template that has not moved to program() yet. Pulled into a program, a chunk
// brings its dependencies in front of it, each id once.

/** 'any' is valid in GLSL ES 1.00 and 3.00; '300' only in 3.00 (a `texelFetch`, an `in`, a `layout`). */
export type Dialect = 'any' | '300'

export interface Chunk {

  /** The dedup key: 'hash/hash21', 'march/normal:mapScene'. Two chunks with one id must have one source. */
  readonly id:   string;
  readonly deps: readonly Chunk[];

  /** Emitted verbatim. */
  readonly source:  string;
  readonly dialect: Dialect;
  toString(): string;
}

export function chunk (id: string, source: string, deps: readonly Chunk[] = [], dialect: Dialect = 'any'): Chunk {
  return { id, deps, source, dialect, toString: () => source }
}
